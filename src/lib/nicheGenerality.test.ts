import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  NICHE_IDS,
  NICHE_PREMISE_BASE_EXCLUSIONS,
  NICHE_PROFILES,
  NICHE_PROFILE_LIST,
  NICHE_PROMPT_RULES,
  NICHE_PROMPT_RULE_STRINGS,
  NICHE_SHOT_LIST_BUDGET_SEC,
  buildNichePremiseQueries,
  buildNicheShotList,
  detectNicheStake,
  getNicheProfile,
  nichePromptBlock,
  planNicheProofCard,
  resolveNicheId,
  type NicheId,
} from './nicheGenerality';

// Batch 14 lane B — cross-niche generality. Pure tests only: no
// provider calls, no quota, no live run. Fixture details below are
// buyer-supplied detail for the detectors; the module itself must
// never invent a figure, result, place or trend.

const POSITIVE: Record<NicheId, string> = {
  finance: 'I kept ₹40,000 idle in my savings account for a year and earned nothing',
  fitness: 'I went from 3 pull-ups to 9 pull-ups in eight weeks',
  food: 'My dosa stays crispy for 20 minutes with no oil',
  tech: 'I used to rename caption files by hand every evening, now a script does the whole folder',
  education:
    'Most students think fractions get bigger when the denominator grows, but actually a bigger denominator means smaller pieces',
  comedy:
    'I pretended the TV remote was a phone and took a full fake call from my landlord while my mother watched',
  business: 'Our cafe paid ₹18,000 for ads and got three orders from them',
  travel: 'In Kasol with only two days and the last bus leaving before dark, we still walked to the river',
};

const NEGATIVE: Record<NicheId, string> = {
  finance: 'Save money and invest wisely for a secure future',
  fitness: 'Get fit and stay healthy with these simple workout tips',
  food: 'Try this tasty recipe everyone at home will love',
  tech: 'This amazing AI tool will change everything, you must try it',
  education: 'Learn fractions easily with these simple study tips',
  comedy: 'Funny jokes that will make everyone laugh out loud',
  business: 'Grow your business fast with social media tips',
  travel: 'Beautiful places you must visit once in your life',
};

describe('batch14b niche profiles cover exactly the eight niches', () => {
  it('profile list matches NICHE_IDS with complete parts per niche', () => {
    assert.deepEqual(NICHE_PROFILE_LIST.map((p) => p.id), [...NICHE_IDS]);
    for (const profile of NICHE_PROFILE_LIST) {
      assert.ok(profile.stakeGrammar.summary.length > 20, profile.id);
      assert.ok(profile.stakeGrammar.countsAs.length >= 2, profile.id);
      assert.ok(profile.stakeGrammar.doesNotCount.length >= 2, profile.id);
      assert.ok(profile.proof.fields.length >= 2, profile.id);
      assert.ok(profile.premiseTemplates.length >= 3, profile.id);
      assert.ok(profile.shotList.takes.length >= 2, profile.id);
      assert.ok(profile.promptRules.length >= 4, profile.id);
      assert.match(profile.licenceNote, /licence/i, profile.id);
    }
  });

  it('each niche has a distinct proof layout kind', () => {
    const kinds = NICHE_PROFILE_LIST.map((p) => p.proof.layoutKind);
    assert.equal(new Set(kinds).size, NICHE_IDS.length);
    assert.equal(NICHE_PROFILES.fitness.proof.layoutKind, 'progress_bars');
    assert.equal(NICHE_PROFILES.food.proof.layoutKind, 'split_build_steps');
    assert.equal(NICHE_PROFILES.tech.proof.layoutKind, 'screen_demo_focus');
    assert.equal(NICHE_PROFILES.education.proof.layoutKind, 'misconception_card');
    assert.equal(NICHE_PROFILES.travel.proof.layoutKind, 'route_cost_card');
  });
});

describe('batch14b stake detectors: positive and negative per niche', () => {
  for (const niche of NICHE_IDS) {
    it(`${niche}: buyer detail with real stake passes, slots verbatim`, () => {
      const read = detectNicheStake(niche, POSITIVE[niche]);
      assert.equal(read.hasStake, true, read.evidence);
      assert.equal(read.score, 1);
      assert.deepEqual(read.missing, []);
      assert.equal(read.directive, '');
      assert.ok(read.slots.length >= 1);
      for (const slot of read.slots) {
        assert.ok(
          POSITIVE[niche].includes(slot.verbatim),
          `${niche} slot ${slot.slot} not verbatim: "${slot.verbatim}"`,
        );
      }
      // Profile-bound detector agrees with the dispatch function.
      assert.equal(NICHE_PROFILES[niche].detectStake(POSITIVE[niche]).hasStake, true);
    });

    it(`${niche}: generic detail fails with a named missing slot and an ask`, () => {
      const read = detectNicheStake(niche, NEGATIVE[niche]);
      assert.equal(read.hasStake, false, read.evidence);
      assert.ok(read.missing.length >= 1, niche);
      assert.match(read.directive, /never invent/i);
      assert.ok(read.score < 1);
    });
  }

  it('empty and placeholder detail never pass in any niche', () => {
    for (const niche of NICHE_IDS) {
      assert.equal(detectNicheStake(niche, '').hasStake, false, niche);
      assert.equal(detectNicheStake(niche, undefined).hasStake, false, niche);
      const placeholder = detectNicheStake(niche, 'I saved [your number] doing this');
      assert.equal(placeholder.hasStake, false, niche);
      assert.deepEqual(placeholder.slots, [], niche);
    }
  });

  it('finance figure alone is not stake without a named cost or object', () => {
    const read = detectNicheStake('finance', '₹40,000');
    assert.equal(read.hasStake, false);
    assert.ok(read.missing.includes('named_cost_or_object'));
  });

  it('fitness current number alone is not before/after stake', () => {
    const read = detectNicheStake('fitness', 'I can do 9 pull-ups at the gym');
    assert.equal(read.hasStake, false);
    assert.ok(read.missing.includes('measurable_before_after'));
  });

  it('comedy violation with a real victim is rejected as not benign', () => {
    const read = detectNicheStake(
      'comedy',
      'I hid my roommate\'s exam admit card and he got hurt rushing to find it',
    );
    assert.equal(read.hasStake, false);
    assert.match(read.evidence, /not benign/i);
  });

  it('travel lowercase place is missed honestly, not guessed', () => {
    const read = detectNicheStake('travel', 'in kasol with only two days to spare');
    assert.equal(read.hasStake, false);
    assert.ok(read.missing.includes('named_place'));
    assert.match(read.evidence, /capitalise/i);
  });
});

describe('batch14b no finance assumptions leak across niches', () => {
  const RUPEE_ONLY = 'I spent ₹2,000 on a gym membership last month';

  it('fitness detector rejects rupee-only detail as stake', () => {
    const read = detectNicheStake('fitness', RUPEE_ONLY);
    assert.equal(read.hasStake, false);
    assert.match(read.evidence, /not fitness stake/i);
  });

  it('money-only detail fails tech, education, comedy and travel too', () => {
    const money = 'I paid ₹5,000 for this and it was totally worth it';
    for (const niche of ['tech', 'education', 'comedy', 'travel'] as NicheId[]) {
      assert.equal(detectNicheStake(niche, money).hasStake, false, niche);
    }
  });

  it('personal savings detail is finance stake, not business stake', () => {
    assert.equal(detectNicheStake('finance', POSITIVE.finance).hasStake, true);
    assert.equal(detectNicheStake('business', POSITIVE.finance).hasStake, false);
  });

  it('fitness proof card filters currency figures out entirely', () => {
    const plan = planNicheProofCard(
      'fitness',
      'I went from 3 pull-ups to 9 pull-ups in eight weeks after paying ₹2,000 for coaching',
    );
    assert.equal(plan.kind, 'proof_spec_ready');
    if (plan.kind === 'proof_spec_ready') {
      assert.ok(plan.figures.length >= 2);
      assert.ok(plan.figures.every((f) => !f.display.includes('₹')));
      assert.ok(plan.figures.every((f) => f.unitKey !== 'inr'));
    }
  });

  it('unknown topics resolve to null, never to the finance grammar', () => {
    assert.equal(resolveNicheId('underwater basket weaving'), null);
    assert.equal(getNicheProfile(''), null);
    assert.equal(resolveNicheId('gym workout plan'), 'fitness');
    assert.equal(resolveNicheId('cafe customers and orders'), 'business');
    assert.equal(resolveNicheId('finance'), 'finance');
  });
});

describe('batch14b proof-card variants and honest fallback', () => {
  for (const niche of NICHE_IDS) {
    it(`${niche}: generic detail yields honest placeholder with no figure on frame`, () => {
      const plan = planNicheProofCard(niche, NEGATIVE[niche]);
      assert.equal(plan.kind, 'honest_placeholder');
      if (plan.kind === 'honest_placeholder') {
        assert.equal(plan.label, 'needs-buyer-input');
        assert.equal(plan.layoutKind, NICHE_PROFILES[niche].proof.layoutKind);
        assert.doesNotMatch(plan.onFrameText, /\d/);
        assert.doesNotMatch(plan.onFrameText, /₹|\$|%|lakh|crore/i);
        assert.match(plan.note, /Nothing was invented/i);
        assert.ok(plan.missing.length >= 1);
      }
    });

    it(`${niche}: real stake yields a ready spec with verbatim fields`, () => {
      const plan = planNicheProofCard(niche, POSITIVE[niche]);
      assert.equal(plan.kind, 'proof_spec_ready', JSON.stringify(plan));
      if (plan.kind === 'proof_spec_ready') {
        for (const field of plan.fields) {
          assert.ok(POSITIVE[niche].includes(field.verbatim), `${niche}:${field.slot}`);
        }
        for (const figure of plan.figures) {
          assert.ok(POSITIVE[niche].includes(figure.display), `${niche}:${figure.display}`);
          if (figure.barFrac != null) {
            assert.ok(figure.barFrac > 0 && figure.barFrac <= 1);
          }
        }
      }
    });
  }

  it('fitness progress bars come only from the comparable buyer pair', () => {
    const plan = planNicheProofCard('fitness', POSITIVE.fitness);
    assert.equal(plan.kind, 'proof_spec_ready');
    if (plan.kind === 'proof_spec_ready') {
      assert.equal(plan.comparable, true);
      const barred = plan.figures.filter((f) => f.barFrac != null);
      assert.equal(barred.length, 2);
      assert.ok(Math.max(...barred.map((f) => f.barFrac!)) === 1);
    }
  });

  it('education and comedy cards carry clauses, never figures', () => {
    for (const niche of ['education', 'comedy'] as NicheId[]) {
      const plan = planNicheProofCard(niche, POSITIVE[niche]);
      assert.equal(plan.kind, 'proof_spec_ready');
      if (plan.kind === 'proof_spec_ready') {
        assert.deepEqual(plan.figures, [], niche);
        assert.equal(plan.comparable, false, niche);
        assert.match(plan.note, /no bars/i, niche);
      }
    }
  });

  it('single comparable figure gets no bar (proofCard rule holds)', () => {
    const plan = planNicheProofCard(
      'business',
      'Our cafe pays rent that rose again this year and tables stay empty',
    );
    assert.equal(plan.kind, 'proof_spec_ready');
    if (plan.kind === 'proof_spec_ready') {
      assert.equal(plan.comparable, false);
      assert.ok(plan.figures.every((f) => f.barFrac === null));
    }
  });
});

describe('batch14b premise query templates with exclusions', () => {
  const SLOTS: Record<NicheId, Record<string, string>> = {
    finance: { object: 'passbook', cost: 'idle savings' },
    fitness: { movement: 'pull up', setting: 'gym bar' },
    food: { dish: 'dosa', texture: 'crispy' },
    tech: { workflow: 'captions', tool: 'editor' },
    education: { concept: 'fractions', object: 'pizza slices' },
    comedy: { situation: 'landlord call', prop: 'tv remote' },
    business: { business: 'cafe', object: 'empty tables' },
    travel: { place: 'Kasol', constraintObject: 'bus' },
  };

  for (const niche of NICHE_IDS) {
    it(`${niche}: exclusion-first query, plain fallback, no unfilled slots`, () => {
      const queries = buildNichePremiseQueries(niche, SLOTS[niche]);
      assert.ok(queries.length >= 2, niche);
      assert.ok(queries.length <= 5, niche);
      // First query carries the presenter/podcast exclusions.
      for (const term of NICHE_PREMISE_BASE_EXCLUSIONS.split(' ')) {
        assert.ok(queries[0].includes(term), `${niche} missing ${term}`);
      }
      assert.ok(queries[0].includes('-podcast'));
      // Plain fallback survives so exclusion can never return nothing.
      assert.doesNotMatch(queries[1], /-podcast/);
      for (const q of queries) {
        assert.doesNotMatch(q, /[{}]/, `${niche}: ${q}`);
      }
      assert.equal(new Set(queries).size, queries.length, niche);
    });
  }

  it('missing slots yield no queries rather than invented slot words', () => {
    for (const niche of NICHE_IDS) {
      assert.deepEqual(buildNichePremiseQueries(niche, {}), [], niche);
    }
  });

  it('comedy premise exclusions block stand-up/special/prank formats', () => {
    const queries = buildNichePremiseQueries('comedy', SLOTS.comedy);
    assert.ok(queries[0].includes('-standup'));
    assert.ok(queries[0].includes('-special'));
    assert.match(NICHE_PROFILES.comedy.licenceNote, /licence-unknown/i);
  });
});

describe('batch14b shot-list templates within the 10s budget', () => {
  for (const niche of NICHE_IDS) {
    it(`${niche}: template and built list total <= 10s with framing per take`, () => {
      const template = NICHE_PROFILES[niche].shotList;
      assert.equal(template.budgetSec, NICHE_SHOT_LIST_BUDGET_SEC);
      assert.ok(template.totalRecordSec <= 10, `${niche}: ${template.totalRecordSec}`);
      assert.equal(
        template.totalRecordSec,
        template.takes.reduce((sum, t) => sum + t.recordSec, 0),
      );
      for (const take of template.takes) {
        assert.ok(take.recordSec > 0, niche);
        assert.match(take.framing, /portrait/i, `${niche} take ${take.takeNumber}`);
        assert.ok(['on_camera', 'screen_proof', 'b_roll'].includes(take.kind));
        if (take.kind === 'screen_proof') {
          assert.ok(take.privacyNote, `${niche} screen take needs privacy note`);
        }
      }
      const built = buildNicheShotList(niche, POSITIVE[niche]);
      assert.ok(built.totalRecordSec <= 10, niche);
      assert.equal(built.stakeFilled, true, niche);
      assert.ok(
        built.takes.some((t) => POSITIVE[niche].split(' ').some(
          (w) => w.length > 4 && t.sayOrShow.includes(w),
        )),
        `${niche}: stake not carried into a take`,
      );
      for (const take of built.takes) assert.doesNotMatch(take.sayOrShow, /\{stake\}/);
    });
  }

  it('no buyer detail: shot list says so and scripts no figure', () => {
    for (const niche of NICHE_IDS) {
      const built = buildNicheShotList(niche);
      assert.equal(built.stakeFilled, false, niche);
      const text = built.takes.map((t) => `${t.filmWhat} ${t.sayOrShow}`).join(' ');
      assert.match(text, /do not invent/i, niche);
      assert.doesNotMatch(text, /₹|\d+\s?%/, niche);
      assert.ok(built.totalRecordSec <= 10, niche);
    }
  });

  it('fitness shot list asks for matched pose and hand anchor', () => {
    const text = NICHE_PROFILES.fitness.shotList.takes
      .map((t) => `${t.filmWhat} ${t.framing}`)
      .join(' ');
    assert.match(text, /same outfit and pose/i);
    assert.match(text, /hand lands/i);
  });

  it('food shot list follows split-build order: hero, build, taste', () => {
    const takes = NICHE_PROFILES.food.shotList.takes;
    assert.match(takes[0].filmWhat, /finished dish/i);
    assert.match(takes[1].filmWhat, /building/i);
    assert.match(takes[2].filmWhat, /tasting/i);
  });
});

describe('batch14b prompt rules with n=1 backlog labelling', () => {
  it('flat array and per-niche strings cover every niche', () => {
    assert.equal(
      NICHE_PROMPT_RULES.length,
      NICHE_PROFILE_LIST.reduce((sum, p) => sum + p.promptRules.length, 0),
    );
    for (const niche of NICHE_IDS) {
      assert.ok(NICHE_PROMPT_RULE_STRINGS[niche].length >= 4, niche);
      assert.ok(NICHE_PROMPT_RULES.some((r) => r.niche === niche), niche);
    }
  });

  it('every backlog-derived rule is labelled n=1 in its own string', () => {
    const backlog = NICHE_PROMPT_RULES.filter((r) => r.evidence === 'backlog_n1');
    assert.ok(backlog.length >= 8);
    for (const rule of backlog) {
      assert.match(rule.rule, /n=1/, `${rule.niche}: ${rule.rule}`);
      assert.match(rule.rule, /not a niche law/i, rule.niche);
      assert.match(rule.sourceNote, /TECHNIQUE_BACKLOG/, rule.niche);
    }
  });

  it('split-build, screen-demo focus stack and hand-anchor rules are present', () => {
    const all = NICHE_PROMPT_RULES.map((r) => r.rule).join('\n');
    assert.match(all, /split the frame/i); // food split-build
    assert.match(all, /focus stack/i); // tech screen-demo
    assert.match(all, /hand-anchor/i); // fitness match cut
    assert.ok(NICHE_PROMPT_RULE_STRINGS.food.some((r) => /split/i.test(r) && /n=1/.test(r)));
    assert.ok(NICHE_PROMPT_RULE_STRINGS.tech.some((r) => /focus stack/i.test(r) && /n=1/.test(r)));
    assert.ok(NICHE_PROMPT_RULE_STRINGS.fitness.some((r) => /hand-anchor/i.test(r) && /n=1/.test(r)));
  });

  it('no prompt rule invents a figure, trend or guaranteed outcome', () => {
    for (const rule of NICHE_PROMPT_RULES) {
      assert.doesNotMatch(rule.rule, /₹|\$\d|\d+\s?%/, `${rule.niche}: ${rule.rule}`);
      assert.doesNotMatch(rule.rule, /guarantee|viral|trending now/i, rule.niche);
    }
  });

  it('prompt block carries grammar, rules and the n=1 caveat', () => {
    for (const niche of NICHE_IDS) {
      const block = nichePromptBlock(niche);
      assert.match(block, /NICHE GRAMMAR/);
      assert.match(block, /n=1/);
      assert.match(block, /never invent/i);
      assert.ok(block.includes(NICHE_PROFILES[niche].stakeGrammar.summary));
    }
  });
});
