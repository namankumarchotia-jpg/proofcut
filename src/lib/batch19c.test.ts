import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  assessStakeIntake,
  isTopicCopy,
} from './stakeIntake';
import {
  buildNicheShotList,
  detectNicheStake,
  resolveNicheId,
  type NicheId,
} from './nicheGenerality';
import {
  attachFullAutoIntake,
  chooseFullAutoConcept,
  fullAutoMakeReelPayload,
  stakeNicheForFullAutoLabel,
  type FullAutoConcept,
} from './fullAuto';
import { buildCreatorShotList } from './creatorShotList';
import { planCreatorLaneAssignments } from './creatorVisualLane';

// Batch 19C — FullAuto/shot-list intake wiring + detector scope
// gaps + adversarial problem hunt. Dry fixtures only; no live
// run, no quota, judge/gates unchanged, auto-publish OFF.

function conceptWith(niche: string, topic: string): FullAutoConcept {
  return { ...chooseFullAutoConcept({ seed: 42 }), niche, topic };
}

describe('batch19c FullAuto intake wiring', () => {
  it('sendableDetail reaches the payload verbatim, figures intact', () => {
    const concept = conceptWith(
      'Personal Finance & Investing',
      'one fee quietly eating your returns',
    );
    const attached = attachFullAutoIntake(concept, {
      answers: {
        figure: '40,000 rupees',
        named_cost_or_object:
          'kept in a savings account for a year and earned 1,600 rupees interest',
      },
    });
    assert.equal(attached.intake?.bindingReady, true, attached.intake?.disclosure);
    const payload = fullAutoMakeReelPayload(attached);
    assert.match(payload.buyerDetail ?? '', /40,000 rupees/);
    assert.match(payload.buyerDetail ?? '', /1,600 rupees interest/);
    assert.equal(payload.buyerDetail, attached.intake?.sendableDetail);
    assert.ok(!('autoPublish' in payload));
  });

  it('placeholder and topic-copy segments are withheld from the payload', () => {
    const topic = 'Why home dosa batter fails in winter';
    const concept = conceptWith('Food & Quick Recipes', topic);
    const attached = attachFullAutoIntake(concept, {
      answers: {
        named_dish: topic,
        time_cost_or_texture_outcome: 'sat 14 hours and barely rose',
      },
    });
    const payload = fullAutoMakeReelPayload(attached);
    assert.doesNotMatch(payload.buyerDetail ?? '', /Why home dosa/);
    assert.match(payload.buyerDetail ?? '', /sat 14 hours/);
    assert.ok(attached.intake?.withheldSegments.includes('The actual dish'));
    // Not a silent fallback: the disclosure rides in why[].
    assert.match(attached.why.join(' '), /Your stake detail:/);
    assert.match(attached.why.join(' '), /Withheld/);
  });

  it('no intake = no buyerDetail; stale intake for another concept is dropped', () => {
    const concept = conceptWith('Travel & Destinations', 'pack lighter: the carry-on edit');
    assert.equal(fullAutoMakeReelPayload(concept).buyerDetail, undefined);
    const attached = attachFullAutoIntake(concept, {
      answers: { named_place: 'Kasol', constraint: 'two days cost 3,400 rupees total' },
    });
    assert.match(fullAutoMakeReelPayload(attached).buyerDetail ?? '', /3,400 rupees/);
    // Same intake object transplanted onto a different concept
    // (regenerate race / stale state) must not contaminate it.
    const other = { ...conceptWith('Comedy & Sketch', 'the group chat decides dinner'), intake: attached.intake };
    assert.equal(fullAutoMakeReelPayload(other).buyerDetail, undefined);
  });

  it('distilled labels map to stake grammars only where honest', () => {
    assert.equal(stakeNicheForFullAutoLabel('Personal Finance & Investing'), 'finance');
    assert.equal(stakeNicheForFullAutoLabel('Business & Entrepreneurship'), 'business');
    assert.equal(stakeNicheForFullAutoLabel('Technology & AI Tools'), 'tech');
    assert.equal(stakeNicheForFullAutoLabel('Travel & Destinations'), 'travel');
    assert.equal(stakeNicheForFullAutoLabel('Beauty & Skincare'), null);
    assert.equal(stakeNicheForFullAutoLabel('Health & Wellness'), null);
    // Generic-label concept still carries sendable detail, binding not claimed.
    const concept = conceptWith('Beauty & Skincare', 'the order your skincare actually goes in');
    const attached = attachFullAutoIntake(concept, {
      answers: { stake: 'my clinic bill was 2,500 rupees for one sitting' },
    });
    assert.match(fullAutoMakeReelPayload(attached).buyerDetail ?? '', /2,500 rupees/);
    assert.equal(attached.intake?.bindingReady, false);
  });

  it('cross-niche stale answers are ignored and disclosed in FullAuto too', () => {
    const concept = conceptWith('Fitness & Gym', 'form first: one cue for a stronger squat');
    const attached = attachFullAutoIntake(concept, {
      answers: {
        measurable_before_after: 'from 3 pull-ups to 12 pull-ups',
        figure: '999,999 rupees',
      },
    });
    assert.deepEqual(attached.intake?.ignoredAnswerKeys, ['figure']);
    assert.doesNotMatch(fullAutoMakeReelPayload(attached).buyerDetail ?? '', /999,999/);
  });

  it('panel renders intake fields and attaches on build; ids cannot collide with Studio', () => {
    const panel = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/FullAutoPanel.tsx'),
      'utf8',
    );
    assert.match(panel, /<StakeIntakeFields/);
    assert.match(panel, /attachFullAutoIntake\(concept/);
    assert.match(panel, /idPrefix="full-auto-"/);
    assert.match(panel, /stakeAnswersByNiche/);
    assert.match(panel, /stakeExtraByNiche/);
    const studio = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/StudioView.tsx'),
      'utf8',
    );
    // Batch 20B: shot list reads the selected run's persisted buyerDetail,
    // never current intake (cross-run figure leak).
    assert.match(studio, /runBuyerDetail=\{selectedRun\.buyerDetail/);
    assert.doesNotMatch(studio, /stakeIntake=\{stakeIntake\}/);
  });
});

describe('batch19c shot-list intake wiring', () => {
  const scenes = [
    { voiceoverLine: 'hook line', visualDescription: 'face to camera' },
    { voiceoverLine: 'my account balance tells the story', visualDescription: 'bank app screen' },
  ];

  it('intake sendableDetail figures reach takes and placeholders verbatim', () => {
    const intake = assessStakeIntake({
      niche: 'finance',
      answers: {
        figure: '40,000 rupees',
        named_cost_or_object: 'kept in a savings account and earned 1,600 rupees',
      },
    });
    const list = buildCreatorShotList({ scenes, stakeIntake: intake });
    const all = JSON.stringify(list);
    assert.match(all, /40,000/);
    assert.match(list.takes.find((t) => t.kind === 'screen_proof')?.filmWhat ?? '', /40,000/);
    assert.match(
      list.placeholderScenes.find((p) => p.kind === 'screen_proof')?.onFrameText ?? '',
      /40,000/,
    );
  });

  it('withheld placeholder/topic-copy text never reaches the shot list', () => {
    const topic = 'Why home dosa batter fails in winter';
    const intake = assessStakeIntake({
      niche: 'food',
      topic,
      answers: {
        named_dish: '[secret dish 40,000 rupees]',
        time_cost_or_texture_outcome: topic,
      },
    });
    assert.equal(intake.sendableDetail, '');
    const list = buildCreatorShotList({
      scenes,
      // Even if a caller also passes raw detail, intake wins.
      buyerDetail: '[40,000 rupees] in a savings account',
      stakeIntake: intake,
    });
    const all = JSON.stringify(list);
    assert.doesNotMatch(all, /40,000/);
    assert.doesNotMatch(all, /secret dish/);
    assert.match(list.note, /withheld as placeholder\/topic-copy/);
  });

  it('raw placeholder figures are stripped even without intake (privacy)', () => {
    const list = buildCreatorShotList({
      scenes,
      buyerDetail: '[40,000 rupees] in a savings account, {your amount} more',
    });
    assert.doesNotMatch(JSON.stringify(list), /40,000/);
    const real = buildCreatorShotList({
      scenes,
      buyerDetail: '40,000 rupees in a savings account',
    });
    assert.match(JSON.stringify(real), /40,000/);
  });

  it('lane planner forwards intake to the shot list', () => {
    const intake = assessStakeIntake({
      niche: 'finance',
      answers: {
        figure: '40,000 rupees',
        named_cost_or_object: 'kept in a savings account and earned 1,600 rupees',
      },
    });
    const plan = planCreatorLaneAssignments({
      materials: [],
      scenes: scenes.map((s) => ({ ...s, durationSec: 3 })),
      stakeIntake: intake,
    });
    assert.match(JSON.stringify(plan.shotList), /40,000/);
    assert.match(plan.placeholderNote ?? '', /40,000/);
  });

  it('niche shot list does not fill stake from an all-zero figure', () => {
    assert.equal(buildNicheShotList('finance', '0 rupees in a savings account').stakeFilled, false);
    assert.equal(
      buildNicheShotList('finance', '40,000 rupees in a savings account earned 1,600 rupees').stakeFilled,
      true,
    );
  });
});

describe('batch19c detector scope gaps', () => {
  const zeroCases: Array<[NicheId, string]> = [
    ['finance', '0 rupees kept in a savings account and earned nothing'],
    ['finance', '000 rupees in my savings account, rent due'],
    ['finance', '₹0 in savings account, fees paid'],
    ['finance', '0.00 rupees salary in account'],
    ['finance', '0 percent interest on my savings account balance'],
    ['business', 'cafe refund of ₹0 this week'],
    ['travel', 'In Kasol, 0 days cost 0 rupees total'],
    ['food', 'dosa sat 0 hours and barely rose'],
    ['fitness', 'from 0 reps to 0 reps in 0 weeks'],
    ['fitness', 'from 5 reps to 5 reps'],
    ['fitness', 'lost 0 kg in 3 weeks'],
    ['tech', 'spreadsheet cleanup used to take 0 minutes by hand, now 0 minutes'],
    ['tech', 'spreadsheet cleanup used to take 2 hours by hand, now 2 hours'],
  ];
  it('all-zero and no-change detail never binds', () => {
    for (const [niche, detail] of zeroCases) {
      const read = detectNicheStake(niche, detail);
      assert.equal(read.hasStake, false, `${niche}: ${detail} -> ${JSON.stringify(read.slots)}`);
    }
    const intake = assessStakeIntake({
      niche: 'finance',
      answers: {
        figure: '0 rupees',
        named_cost_or_object: 'kept in a savings account and earned nothing',
      },
    });
    assert.equal(intake.bindingReady, false);
    assert.match(intake.disclosure, /all-zero|non-binding/);
  });

  it('zero beside a real figure does not become the slot; before=0 change still binds', () => {
    const finance = detectNicheStake(
      'finance',
      'earned 0 rupees interest on 40,000 rupees in a savings account',
    );
    assert.equal(finance.hasStake, true);
    assert.match(finance.slots.find((s) => s.slot === 'figure')?.verbatim ?? '', /40,000/);
    assert.equal(
      detectNicheStake('fitness', 'from 0 pull-ups to 12 pull-ups in 8 weeks').hasStake,
      true,
    );
    // Spelled time spans are never zero and still count.
    assert.equal(detectNicheStake('food', 'dosa sat two hours and barely rose').hasStake, true);
    assert.equal(
      detectNicheStake('travel', 'In Kasol, two days cost 3,400 rupees total').hasStake,
      true,
    );
  });

  it('niche keyword gaps: obvious terms now detected, binding criteria unchanged', () => {
    const cases: Array<[NicheId, string]> = [
      ['finance', 'my UPI wallet had 40,000 rupees deducted'],
      ['finance', 'premium of 40,000 rupees for insurance'],
      ['finance', '40,000 rupees on my credit card bill'],
      ['fitness', 'ran from 3 miles to 6 miles'],
      ['fitness', 'first half marathon after 12 weeks of training'],
      ['food', 'puri went soggy on the plate'],
      ['food', 'uttapam batter sat 12 hours'],
      ['tech', 'payroll cleanup used to take 3 hours by hand, now 10 minutes'],
      ['tech', 'database replaced the sheet, used to take 2 hours now 5 minutes'],
      ['education', 'learners think doubling money takes 10 years; in reality about 7 years'],
      ['comedy', 'my mother-in-law pretended the wifi was down'],
      ['business', 'bakery returns cost 4,000 rupees a week'],
      ['business', 'cloud kitchen cancellations cost 9,000 rupees'],
      ['travel', 'In Manali, our flight was cancelled and fog delayed everything'],
    ];
    for (const [niche, detail] of cases) {
      assert.equal(detectNicheStake(niche, detail).hasStake, true, `${niche}: ${detail}`);
    }
    // Keyword alone still does not bind: second slot still required.
    assert.equal(detectNicheStake('finance', 'my UPI wallet').hasStake, false);
    assert.equal(detectNicheStake('food', 'puri').hasStake, false);
    assert.equal(detectNicheStake('business', 'bakery').hasStake, false);
  });

  it('resolveNicheId covers plurals and obvious labels', () => {
    assert.equal(resolveNicheId('Technology & AI Tools'), 'tech');
    assert.equal(resolveNicheId('recipes for dinner'), 'food');
    assert.equal(resolveNicheId('my workouts'), 'fitness');
    assert.equal(resolveNicheId('exams week'), 'education');
    assert.equal(resolveNicheId('road trips'), 'travel');
    assert.equal(resolveNicheId('startups in india'), 'business');
    assert.equal(resolveNicheId('credit card fees'), 'finance');
    assert.equal(resolveNicheId('mutual funds'), 'finance');
    assert.equal(resolveNicheId('underwater basket weaving'), null);
  });
});

describe('batch19c adversarial intake hunt', () => {
  const topic = 'Why home dosa batter fails in winter';

  it('topic-copy variants are caught: case, punctuation, zero-width, homoglyph, fullwidth', () => {
    assert.equal(isTopicCopy(topic.toUpperCase() + '!!!', topic), true);
    assert.equal(isTopicCopy('Why  home   dosa batter fails in winter.', topic), true);
    assert.equal(isTopicCopy('Why home dosa\u200bbatter fails in winter', topic), true);
    assert.equal(isTopicCopy('Why home dos\u0430 batter fails in winter', topic), true);
    assert.equal(isTopicCopy('Ｗｈｙ home dosa batter fails in winter', topic), true);
    assert.equal(isTopicCopy('dosa batter', topic), false);
  });

  it('placeholder shapes in braces/angles/parens are withheld; real parens are not', () => {
    for (const shape of ['{your amount} rupees', '<amount> rupees', '(your amount) rupees']) {
      const a = assessStakeIntake({
        niche: 'food',
        topic,
        answers: { named_dish: shape, time_cost_or_texture_outcome: 'sat 14 hours and barely rose' },
      });
      assert.doesNotMatch(a.sendableDetail, /amount/, shape);
      assert.ok(a.withheldSegments.includes('The actual dish'), shape);
    }
    const real = assessStakeIntake({
      niche: 'food',
      topic,
      answers: {
        named_dish: '(near the stove) dosa batter',
        time_cost_or_texture_outcome: 'sat 14 hours and barely rose',
      },
    });
    assert.equal(real.bindingReady, true, real.disclosure);
  });

  it('unicode digits and spelled figures stay non-binding with plain guidance', () => {
    const unicode = assessStakeIntake({
      niche: 'finance',
      answers: { figure: '४०,००० rupees', named_cost_or_object: 'savings account' },
    });
    assert.equal(unicode.bindingReady, false);
    assert.match(unicode.validationErrors.join(' '), /non-English digits/);
    // Buyer words are still sent verbatim, never transliterated.
    assert.match(unicode.sendableDetail, /४०,०००/);
    const spelled = assessStakeIntake({
      niche: 'finance',
      answers: { figure: 'forty thousand rupees', named_cost_or_object: 'savings account' },
    });
    assert.equal(spelled.bindingReady, false);
    assert.match(spelled.validationErrors.join(' '), /spelled out in words/);
  });

  it('a leading minus is part of the figure and is never dropped', () => {
    const a = assessStakeIntake({
      niche: 'finance',
      answers: { figure: '-40,000 rupees', named_cost_or_object: 'savings account' },
    });
    assert.equal(a.bindingReady, true, a.disclosure);
    assert.match(a.stakeRead?.slots[0]?.verbatim ?? '', /^-40,000/);
    assert.match(a.generation?.candidates[0]?.text ?? '', /-40,000/);
  });

  it('currency symbol variants bind verbatim; shorthand guidance unchanged', () => {
    for (const figure of ['$40,000', 'Rs 40,000', 'INR 40,000', '₹40,000']) {
      const a = assessStakeIntake({
        niche: 'finance',
        answers: { figure, named_cost_or_object: 'kept in a savings account' },
      });
      assert.equal(a.bindingReady, true, `${figure}: ${a.disclosure}`);
      assert.match(a.sendableDetail, new RegExp(figure.replace(/[$]/g, '\\$')));
    }
  });
});
