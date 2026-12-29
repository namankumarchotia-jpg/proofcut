import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  assessStakeIntake,
  buildStakeIntakePlan,
  composeElicitedBuyerDetail,
  isTopicCopy,
  STAKE_DETAIL_MAX_CHARS,
} from './stakeIntake';
import { NICHE_IDS } from './nicheGenerality';

// Batch 18C — structured per-field stake intake UI + adversarial
// intake fixes. Dry fixtures only; no live run, no quota, judge and
// gates unchanged, auto-publish OFF.

const ELICITED: Record<string, Record<string, string>> = {
  finance: {
    figure: '40,000 rupees',
    named_cost_or_object:
      'kept in a savings account for a year and earned 1,600 rupees interest while prices rose faster',
  },
  fitness: {
    measurable_before_after:
      'coach filmed 30 beginner squats in one week and 22 had knees caving in before depth',
  },
  food: {
    named_dish: 'dosa batter',
    time_cost_or_texture_outcome:
      'sat 14 hours in a cold kitchen and barely rose; the same batter doubled in 7 hours near the stove',
  },
  tech: {
    named_workflow: 'spreadsheet cleanup',
    before_after_contrast:
      'a 4,000-row sheet with duplicate emails took 2 hours to clean by hand and 40 seconds with the feature',
  },
  education: {
    misconception: 'doubling money takes 10 years',
    correction: 'about 7 years at 10 percent',
  },
  comedy: {
    everyday_setup: 'the whatsapp group',
    benign_violation:
      'pretended the Goa trip was booked while 214 unread messages sat there since 2023 and nobody has booked anything',
  },
  business: {
    business_object: 'cafe',
    named_cost:
      'a 20 percent discount week lifted orders 9 percent but cut weekly profit from 18,000 to 11,500 rupees',
  },
  travel: {
    named_place: 'Kasol',
    constraint:
      'two days cost 3,400 rupees total including a 600-rupee dorm bed; the riverside cafe meal was 220 rupees',
  },
};

describe('batch18c structured field plans (8 niches)', () => {
  it('every niche field says what a good answer looks like, no copyable figure', () => {
    for (const niche of NICHE_IDS) {
      const plan = buildStakeIntakePlan({ niche });
      assert.equal(plan.niche, niche);
      assert.ok(plan.fields.length >= 2, niche);
      for (const field of plan.fields) {
        assert.match(field.goodAnswerLooksLike, /^Good answer:/, `${niche}/${field.key}`);
        assert.ok(field.prompt.length > 10, `${niche}/${field.key} prompt`);
        assert.ok(field.placeholderShape.length > 0, `${niche}/${field.key} shape`);
        // Guidance carries criteria and bracket shapes only — never a
        // real figure/place a buyer could copy as their own detail.
        assert.doesNotMatch(field.goodAnswerLooksLike, /\d/, `${niche}/${field.key}`);
      }
    }
    const generic = buildStakeIntakePlan({ niche: 'underwater basket weaving' });
    assert.equal(generic.niche, null);
    assert.match(generic.fields[0].goodAnswerLooksLike, /^Good answer:/);
  });

  it('elicited answers bind 8/8 and every required field reads present', () => {
    for (const niche of NICHE_IDS) {
      const a = assessStakeIntake({ niche, answers: ELICITED[niche] });
      assert.equal(a.bindingReady, true, `${niche}: ${a.disclosure}`);
      assert.equal(a.sendableDetail, a.detail, niche);
      assert.deepEqual(a.withheldSegments, [], niche);
      for (const f of a.fieldAssessments) {
        if (f.requiredForBinding) {
          assert.equal(f.status, 'present', `${niche}/${f.key}: ${f.note}`);
        }
      }
    }
  });

  it('vague, empty and optional fields are labelled, never upgraded', () => {
    const vague = assessStakeIntake({
      niche: 'finance',
      answers: { figure: 'a lot of money', named_cost_or_object: 'kept somewhere' },
    });
    assert.equal(vague.bindingReady, false);
    assert.ok(
      vague.fieldAssessments.every((f) => f.status === 'typed_not_binding'),
    );
    assert.match(vague.disclosure, /non-binding disclosed/);
    // Vague buyer words are still the buyer's: sent verbatim, not withheld.
    assert.match(vague.sendableDetail, /a lot of money/);

    const empty = assessStakeIntake({ niche: 'fitness', answers: {} });
    assert.equal(
      empty.fieldAssessments.find((f) => f.key === 'measurable_before_after')?.status,
      'empty',
    );
    assert.equal(
      empty.fieldAssessments.find((f) => f.key === 'timeframe')?.status,
      'optional_empty',
    );
    assert.equal(empty.sendableDetail, '');
  });

  it('blank fields covered by binding free text say so', () => {
    const a = assessStakeIntake({
      niche: 'finance',
      buyerDetail:
        'I kept 40,000 rupees in a savings account for a year and earned 1,600 rupees interest.',
      answers: {},
    });
    assert.equal(a.bindingReady, true, a.disclosure);
    assert.ok(a.fieldAssessments.every((f) => f.status === 'covered_elsewhere'));
  });
});

describe('batch18c adversarial intake fixes', () => {
  it('topic paste is withheld and non-binding; short stake tokens are exempt', () => {
    const topic = 'Why home dosa batter fails in winter';
    assert.equal(isTopicCopy(topic, topic), true);
    assert.equal(isTopicCopy('dosa batter', topic), false);
    assert.equal(isTopicCopy('Kasol', 'Two days in Kasol on a small budget'), false);
    const a = assessStakeIntake({
      niche: 'food',
      topic,
      answers: {
        named_dish: topic,
        time_cost_or_texture_outcome: 'sat 14 hours and barely rose',
      },
    });
    assert.equal(a.bindingReady, false);
    assert.equal(
      a.fieldAssessments.find((f) => f.key === 'named_dish')?.status,
      'topic_copy',
    );
    assert.doesNotMatch(a.sendableDetail, /Why home dosa/);
    assert.match(a.sendableDetail, /sat 14 hours/);
    assert.ok(a.withheldSegments.includes('The actual dish'));
  });

  it('bracket and blank-rule placeholders are withheld segment by segment', () => {
    const a = assessStakeIntake({
      niche: 'travel',
      answers: { named_place: '[Kasol]', constraint: 'two days cost 3,400 rupees' },
    });
    assert.equal(a.bindingReady, false);
    assert.equal(
      a.fieldAssessments.find((f) => f.key === 'named_place')?.status,
      'placeholder',
    );
    assert.doesNotMatch(a.sendableDetail, /\[Kasol\]/);
    assert.match(a.sendableDetail, /3,400 rupees/);

    const blanks = assessStakeIntake({
      niche: 'finance',
      buyerDetail: '____ rupees in a savings account',
      answers: ELICITED.finance,
    });
    assert.doesNotMatch(blanks.sendableDetail, /____/);
    assert.ok(blanks.withheldSegments.includes('extra detail'));
    // The valid elicited detail still binds on what is actually sent.
    assert.equal(blanks.bindingReady, true, blanks.disclosure);
  });

  it('stale answers from another niche are ignored and disclosed, all niches', () => {
    for (const niche of NICHE_IDS) {
      const a = assessStakeIntake({
        niche,
        answers: { ...ELICITED[niche], stale_other_niche_key: '999,999 rupees' },
      });
      assert.deepEqual(a.ignoredAnswerKeys, ['stale_other_niche_key'], niche);
      assert.doesNotMatch(a.detail, /999,999/, niche);
      assert.match(a.disclosure, /ignored/, niche);
    }
    assert.equal(
      composeElicitedBuyerDetail('food', {
        figure: '40,000 rupees',
        named_dish: 'dosa batter',
        time_cost_or_texture_outcome: 'sat 14 hours and barely rose',
      }),
      'dosa batter sat 14 hours and barely rose.',
    );
  });

  it('duplicate free-text and elicited detail is sent once', () => {
    const a = assessStakeIntake({
      niche: 'finance',
      buyerDetail:
        '40,000 rupees kept in a savings account and earned 1,600 rupees.',
      answers: {
        figure: '40,000 rupees',
        named_cost_or_object:
          'kept in a savings account and earned 1,600 rupees',
      },
    });
    assert.equal(a.deduplicated, true);
    assert.equal((a.sendableDetail.match(/40,000/g) ?? []).length, 1);
    assert.match(a.disclosure, /sent once/);
  });

  it('over-length detail is withheld whole, never silently truncated', () => {
    const long = `40,000 rupees in a savings account earned 1,600 rupees. ${'more detail '.repeat(60)}`;
    assert.ok(long.length > STAKE_DETAIL_MAX_CHARS);
    const a = assessStakeIntake({ niche: 'finance', buyerDetail: long });
    assert.equal(a.sendableDetail, '');
    assert.equal(a.bindingReady, false);
    assert.match(a.validationErrors.join(' '), /withheld whole/);
  });

  it('buyer-typed framing is not doubled; stray punctuation is cleaned', () => {
    assert.equal(
      composeElicitedBuyerDetail('education', {
        misconception: 'Most students think doubling money takes 10 years',
        correction: 'actually about 7 years at 10 percent',
      }),
      'Most students think doubling money takes 10 years; actually about 7 years at 10 percent.',
    );
    assert.equal(
      composeElicitedBuyerDetail('travel', {
        named_place: 'In Kasol!',
        constraint: 'two days cost 3,400 rupees?',
      }),
      'In Kasol, two days cost 3,400 rupees.',
    );
  });

  it('unrecognised workspace niche falls back to topic resolution', () => {
    assert.equal(
      buildStakeIntakePlan({
        niche: 'creator',
        topic: 'Home cooking: why dosa batter fails in winter',
      }).niche,
      'food',
    );
    // A recognised workspace niche still wins over the topic.
    assert.equal(
      buildStakeIntakePlan({
        niche: 'personal finance',
        topic: 'Why home dosa batter fails in winter',
      }).niche,
      'finance',
    );
  });

  // Batch 20A reconciliation: scale shorthand binds at exact scale with
  // disclosure (40k = 40,000); guidance still says full digits are clearest.
  it('shorthand figures bind at exact scale with disclosure; guidance prefers full digits', () => {
    const a = assessStakeIntake({
      niche: 'finance',
      answers: {
        figure: '40k rupees',
        named_cost_or_object: 'kept in a savings account and earned 1.6k',
      },
    });
    assert.equal(a.bindingReady, true);
    const plan = buildStakeIntakePlan({ niche: 'finance' });
    assert.match(plan.fields[0].goodAnswerLooksLike, /full digits/);
  });
});

describe('batch18c Studio wiring', () => {
  const studio = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/StudioView.tsx'),
    'utf8',
  );
  const fields = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/StakeIntakeFields.tsx'),
    'utf8',
  );

  it('Studio renders structured fields and sends the assessed detail', () => {
    assert.match(studio, /<StakeIntakeFields/);
    // Generate + rework payloads both carry sendableDetail, never raw text.
    assert.equal(
      (studio.match(/buyerDetail: stakeIntake\.sendableDetail/g) ?? []).length,
      2,
    );
    assert.doesNotMatch(studio, /buyerDetail: buyerDetail\.trim\(\)/);
    // Answers are namespaced per niche and reset on workspace change.
    assert.match(studio, /stakeAnswersByNiche/);
    assert.match(studio, /stakeWorkspaceRef/);
  });

  it('fields are labelled, described, capped, and plainly designed', () => {
    assert.match(fields, /htmlFor=\{inputId\}/);
    assert.match(fields, /aria-describedby/);
    assert.match(fields, /goodAnswerLooksLike/);
    assert.match(fields, /maxLength=\{240\}/);
    assert.match(fields, /role="status"/);
    assert.match(fields, /needed for a binding hook/);
    // No AI-template look: no gradients, neon, pills, rounded cards.
    assert.doesNotMatch(fields, /gradient|rounded|shadow|pill/i);
  });

  it('live-panel runbook exists with headline numbers and stop rules', () => {
    const runbook = fs.readFileSync(
      path.resolve(process.cwd(), 'docs/LIVE_PANEL_RUNBOOK.md'),
      'utf8',
    );
    assert.match(runbook, /2 cells per quota day/);
    assert.match(runbook, /10:12/);
    assert.match(runbook, /11:18/);
    assert.match(runbook, /worst quartile/i);
    assert.match(runbook, /never scored zero/i);
    assert.match(runbook, /auto-publish OFF/i);
  });
});
