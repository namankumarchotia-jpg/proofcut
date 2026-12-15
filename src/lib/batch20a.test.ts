import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ambiguousFigureTokens,
  decideProofCard,
  parseBuyerFigures,
  planProofCard,
  stripBracketPlaceholders,
} from './proofCard';
import {
  ensureSpecificStakeHookCandidates,
  generateStakeHookCandidates,
  isSpecificStakeCandidate,
  scoreSpecificStake,
  type HookCandidate,
} from './hookTournament';
import { detectNicheStake, planNicheProofCard } from './nicheGenerality';
import { assessStakeIntake, buildStakeIntakePlan } from './stakeIntake';

// Batch 20A — proofCard/hookTournament parsers: minus signs,
// bracket placeholders, scale-suffix binding vs full-digits
// guidance, fitness loose-pair trust, 40.000 grouping ambiguity.
// Dry fixtures only; judge/gates unchanged, licence honesty, n=1.

const candidate = (text: string): HookCandidate => ({
  id: 'x',
  text,
  family: 'call_out',
  firstSpokenLine: text,
  firstVisualDescription: 'close-up',
});

describe('batch20a minus signs never invert stake', () => {
  it('proof card parses negative figures as negative, display verbatim', () => {
    const figures = parseBuyerFigures(
      'balance -40,000 rupees, rent 10,000 rupees',
    );
    assert.equal(figures[0].value, -40000);
    assert.equal(figures[0].display, '-40,000 rupees');
    assert.equal(figures[1].value, 10000);
    for (const detail of [
      '₹-40,000 in savings',
      '-₹40,000 in savings',
      '−40,000 rupees in savings',
      '-40k rupees in savings',
      '-2.5% returns',
    ]) {
      const [figure] = parseBuyerFigures(detail);
      assert.ok(figure && figure.value < 0, detail);
      assert.match(figure.display, /[-−]/, detail);
    }
  });

  it('spaced standalone dash never binds positive (ambiguous minus)', () => {
    assert.deepEqual(parseBuyerFigures('balance - 40,000 rupees'), []);
    const read = detectNicheStake(
      'finance',
      'balance - 40,000 rupees in savings account earned nothing',
    );
    assert.equal(read.hasStake, false);
    const gen = generateStakeHookCandidates({
      niche: 'finance',
      buyerDetail:
        'balance - 40,000 rupees in savings account earned nothing',
    });
    assert.equal(gen.binding, 'non_binding');
  });

  it('range hyphens are not minus signs', () => {
    const figures = parseBuyerFigures('rent 40,000-50,000 rupees');
    assert.deepEqual(
      figures.map((f) => f.value),
      [40000, 50000],
    );
  });

  it('negative comparable group gets lines only, never a bar', () => {
    const plan = planProofCard('savings -40,000 rupees, rent 10,000 rupees');
    assert.ok(plan);
    assert.equal(plan.comparable, false);
    assert.ok(plan.lines.every((l) => l.barFrac === null));
    assert.match(plan.note, /negative figure is shown as a line only/);
  });

  it('hook winner keeps the minus in title, caption and spoken line', () => {
    const gen = generateStakeHookCandidates({
      niche: 'finance',
      buyerDetail: '-40,000 rupees in savings account earned nothing',
    });
    assert.equal(gen.binding, 'bound');
    assert.ok(gen.candidates.length > 0);
    for (const c of gen.candidates) {
      assert.match(c.text, /-40,000/);
      assert.match(c.firstCaption ?? '', /-40,000/);
      assert.match(c.firstSpokenLine, /minus forty thousand/i);
    }
    const ensured = ensureSpecificStakeHookCandidates([], {
      buyerDetail: '-40,000 rupees in savings account earned nothing',
    });
    assert.ok(
      ensured.injected.some((c) => c.text.includes('-40,000')),
      ensured.note,
    );
    assert.ok(
      ensured.injected.every((c) =>
        /minus forty thousand/i.test(c.firstSpokenLine),
      ),
    );
  });
});

describe('batch20a bracket placeholders never bind or leak', () => {
  it('proof card strips placeholders and binds the real figure beside them', () => {
    for (const detail of [
      '{your amount} rupees, rent 12,000 rupees paid',
      '[amount] rupees, rent 12,000 rupees paid',
      '[40,000 rupees] in savings, rent 12,000 rupees paid',
      '<40,000> rupees, rent 12,000 rupees paid',
    ]) {
      const figures = parseBuyerFigures(detail);
      assert.deepEqual(
        figures.map((f) => f.value),
        [12000],
        detail,
      );
      const plan = planProofCard(detail);
      assert.ok(plan, detail);
      assert.doesNotMatch(plan.lines.map((l) => `${l.label} ${l.display}`).join(' '), /your amount|\[|\{|</);
      assert.doesNotMatch(plan.sourceText, /your amount|\[40,000/);
      assert.match(plan.note, /placeholder text was stripped/);
    }
    assert.deepEqual(parseBuyerFigures('[amount] rupees in savings'), []);
    const decision = decideProofCard({
      buyerDetail: '{your amount} rupees in savings',
      scenes: [{}],
      coveredSceneIndexes: new Set(),
    });
    assert.equal(decision.kind, 'fallback');
    if (decision.kind === 'fallback') {
      assert.equal(decision.reason, 'placeholder_only');
    }
  });

  it('hook generation/ensure: placeholder in detail never reaches a candidate', () => {
    const gen = generateStakeHookCandidates({
      niche: 'finance',
      buyerDetail:
        '{your amount} rupees in savings account, rent 12,000 rupees paid',
    });
    assert.equal(gen.binding, 'bound');
    for (const c of gen.candidates) {
      assert.doesNotMatch(
        `${c.text} ${c.firstSpokenLine} ${c.firstCaption ?? ''}`,
        /your amount|\{|\[/,
      );
      assert.match(c.text, /12,000/);
    }
    assert.match(gen.disclosure, /placeholder text was stripped/);

    const placeholderOnly = generateStakeHookCandidates({
      niche: 'finance',
      buyerDetail: '[40,000 rupees] in savings account earned nothing',
    });
    assert.equal(placeholderOnly.binding, 'non_binding');
    assert.equal(placeholderOnly.candidates.length, 0);

    const ensured = ensureSpecificStakeHookCandidates([], {
      buyerDetail: '{your amount} rupees in savings earned nothing',
    });
    for (const c of ensured.injected) {
      assert.doesNotMatch(
        `${c.text} ${c.firstSpokenLine}`,
        /your amount|\{|\[/,
      );
    }
    assert.match(ensured.note, /placeholder text was stripped/);
  });

  it('bracketed figures earn no stake credit; marked placeholder stays disclosed', () => {
    assert.equal(scoreSpecificStake(candidate('[40,000] in savings')).score, 0);
    assert.equal(
      scoreSpecificStake(candidate('{your amount} in savings')).score,
      0,
    );
    assert.equal(
      isSpecificStakeCandidate(candidate('[amount] rupees in savings')),
      false,
    );
    const marked = scoreSpecificStake(candidate('[YOUR NUMBER] in savings'));
    assert.ok(marked.score > 0);
    assert.match(marked.evidence, /unfilled/);
  });

  it('stripBracketPlaceholders covers bracket shapes, keeps real words', () => {
    assert.equal(
      stripBracketPlaceholders('{your amount} rupees [40,000] <amount> ____ rent'),
      'rupees rent',
    );
    assert.equal(
      stripBracketPlaceholders('40,000 rupees in savings'),
      '40,000 rupees in savings',
    );
  });
});

describe('batch20a scale shorthand binds exactly and is disclosed', () => {
  it('₹40k equals 40,000 exactly in proof, detector and hook', () => {
    const [shorthand] = parseBuyerFigures('kept ₹40k in savings');
    const [full] = parseBuyerFigures('kept 40,000 rupees in savings');
    assert.equal(shorthand.value, 40000);
    assert.equal(shorthand.value, full.value);
    assert.equal(parseBuyerFigures('kept 1.5 lakh rupees')[0].value, 150000);
    assert.equal(parseBuyerFigures('kept ₹1.5L in savings')[0].value, 150000);
    assert.equal(parseBuyerFigures('kept 2cr rupees')[0].value, 20000000);
    assert.equal(parseBuyerFigures('kept 40 thousand rupees')[0].value, 40000);

    const read = detectNicheStake(
      'finance',
      '₹40k in savings account earned nothing',
    );
    assert.equal(read.hasStake, true);
    assert.equal(read.slots[0].verbatim, '₹40k');

    const gen = generateStakeHookCandidates({
      niche: 'finance',
      buyerDetail: '₹40k in savings account earned nothing',
    });
    assert.equal(gen.binding, 'bound');
    assert.match(gen.candidates[0].text, /₹40k/);
    assert.match(gen.candidates[0].firstSpokenLine, /forty thousand rupees/i);
    assert.doesNotMatch(gen.candidates[0].firstSpokenLine, /rupeesk|fortyk/);
    assert.match(
      gen.disclosure,
      /Scale shorthand "₹40k" binds at its exact scale \(40,000\)/,
    );
  });

  it('ambiguous single-letter suffixes never mis-scale', () => {
    // No currency: 1.5L could be litres, 400 m is metres — neither
    // binds unscaled (1.5 / 400) nor scaled (150,000 / 400,000,000).
    assert.deepEqual(parseBuyerFigures('kept 1.5L rupees in savings'), []);
    assert.deepEqual(parseBuyerFigures('ran 400 m today'), []);
    assert.deepEqual(parseBuyerFigures('kept 400 k rupees'), []);
    const read = detectNicheStake(
      'finance',
      '1.5L rupees in savings account earned nothing',
    );
    assert.equal(read.hasStake, false);
    const gen = generateStakeHookCandidates({
      niche: 'finance',
      buyerDetail: '₹1.5L in savings account earned nothing',
    });
    assert.equal(gen.binding, 'bound');
    assert.match(
      gen.candidates[0].firstSpokenLine,
      /one hundred fifty thousand rupees/i,
    );
  });

  it('intake guidance and parser agree on shorthand', () => {
    const plan = buildStakeIntakePlan({ niche: 'finance' });
    assert.match(plan.fields[0].goodAnswerLooksLike, /full digits/);
    assert.match(plan.fields[0].goodAnswerLooksLike, /shorthand binds at its exact scale/);
    assert.doesNotMatch(plan.fields[0].goodAnswerLooksLike, /\d/);
    const assessed = assessStakeIntake({
      niche: 'finance',
      answers: { figure: '₹40k', named_cost_or_object: 'savings account' },
    });
    assert.equal(assessed.bindingReady, true, assessed.disclosure);
    assert.match(assessed.disclosure, /exact scale \(40,000\)/);
  });
});

describe('batch20a fitness loose pairs need corroboration', () => {
  it('different units or one marker do not bind as before/after', () => {
    for (const detail of [
      'now 80 kg and 10 reps today',
      'my brother 65 kg, I am 80 kg now',
      '80 kg and 72 kg now',
      'from 80 kg to 10 reps',
      'started 30 minutes, now 80 kg',
    ]) {
      const read = detectNicheStake('fitness', detail);
      assert.equal(read.hasStake, false, detail);
      const gen = generateStakeHookCandidates({
        niche: 'fitness',
        buyerDetail: detail,
      });
      assert.equal(gen.binding, 'non_binding', detail);
      assert.equal(gen.candidates.length, 0, detail);
    }
  });

  it('same unit with before/after markers binds, slots ordered', () => {
    for (const [detail, before, after] of [
      ['started 80 kg, now 72 kg', '80 kg', '72 kg'],
      ['80 kg before, 72 kg after', '80 kg', '72 kg'],
      ['now 72 kg, before 80 kg', '80 kg', '72 kg'],
      ['started 80 kgs, now 72 kilograms', '80 kgs', '72 kilograms'],
      ['started at 5 reps, now 12 reps', '5 reps', '12 reps'],
    ] as const) {
      const read = detectNicheStake('fitness', detail);
      assert.equal(read.hasStake, true, detail);
      assert.equal(
        read.slots.find((s) => s.slot === 'before')?.verbatim,
        before,
        detail,
      );
      assert.equal(
        read.slots.find((s) => s.slot === 'after')?.verbatim,
        after,
        detail,
      );
    }
    const gen = generateStakeHookCandidates({
      niche: 'fitness',
      buyerDetail: 'started 80 kg, now 72 kg',
    });
    assert.equal(gen.binding, 'bound');
    assert.match(gen.candidates[0].text, /80 kg to 72 kg/);
  });

  it('explicit pair/delta shapes still bind (regression)', () => {
    for (const detail of [
      'from 3 pull-ups to 12 pull-ups in 8 weeks',
      'from 80 to 72 kg',
      'lost 8 kg in 90 days',
      'first pull-up after 6 months',
    ]) {
      assert.equal(detectNicheStake('fitness', detail).hasStake, true, detail);
    }
  });
});

describe('batch20a 40.000 grouping ambiguity never mis-scales', () => {
  it('proof/detector/hook refuse ambiguous grouping, disclose rewrite', () => {
    assert.deepEqual(parseBuyerFigures('kept ₹40.000 in savings'), []);
    assert.deepEqual(parseBuyerFigures('savings 40.000 rupees'), []);
    assert.deepEqual(parseBuyerFigures('40.000 users joined'), []);
    assert.deepEqual(parseBuyerFigures('kept 1.234.567 rupees'), []);
    assert.deepEqual(parseBuyerFigures('kept 40,50 rupees'), []);
    assert.deepEqual(ambiguousFigureTokens('₹40.000 in savings'), ['40.000']);

    const decision = decideProofCard({
      buyerDetail: '₹40.000 in savings account',
      scenes: [{}],
      coveredSceneIndexes: new Set(),
    });
    assert.equal(decision.kind, 'fallback');
    if (decision.kind === 'fallback') {
      assert.match(decision.note, /ambiguous grouping/);
      assert.match(decision.note, /40,000 or 40/);
    }

    const read = detectNicheStake(
      'finance',
      '₹40.000 in savings account earned nothing',
    );
    assert.equal(read.hasStake, false);
    assert.match(read.evidence, /Ambiguous figure\(s\) \(40\.000\) do not bind/);

    const gen = generateStakeHookCandidates({
      niche: 'finance',
      buyerDetail: '₹40.000 in savings account earned nothing',
    });
    assert.equal(gen.binding, 'non_binding');
    assert.match(gen.disclosure, /Ambiguous figure\(s\) \(40\.000\)/);

    const ensured = ensureSpecificStakeHookCandidates([], {
      buyerDetail: '₹40.000 in savings account earned nothing',
    });
    for (const c of ensured.injected) {
      assert.doesNotMatch(c.text, /40\.000|40,000/);
      assert.doesNotMatch(c.firstSpokenLine, /forty point/i);
    }
    assert.equal(scoreSpecificStake(candidate('₹40.000 in savings')).score, 0);
  });

  it('ambiguous figure beside a real one: real binds, ambiguous disclosed', () => {
    const figures = parseBuyerFigures(
      'rent 12,000 rupees, fee 40.000 rupees',
    );
    assert.deepEqual(
      figures.map((f) => f.value),
      [12000],
    );
    const plan = planProofCard('rent 12,000 rupees, fee 40.000 rupees');
    assert.ok(plan);
    assert.match(plan.note, /Ambiguous figure\(s\) not shown \(40\.000\)/);
    const assessed = assessStakeIntake({
      niche: 'finance',
      answers: { figure: '₹40.000', named_cost_or_object: 'savings account' },
    });
    assert.equal(assessed.bindingReady, false);
    assert.match(assessed.validationErrors.join(' '), /ambiguous dot-grouping/);
  });

  it('unambiguous decimals and valid grouping still bind (regression)', () => {
    assert.equal(parseBuyerFigures('kept 40.00 rupees')[0].value, 40);
    assert.equal(parseBuyerFigures('rate 2.5% returns')[0].value, 2.5);
    assert.equal(parseBuyerFigures('kept 40,000.50 rupees')[0].value, 40000.5);
    assert.equal(parseBuyerFigures('kept 1,00,000 rupees')[0].value, 100000);
    assert.equal(parseBuyerFigures('kept 1,000,000 rupees')[0].value, 1000000);
  });
});

describe('batch20a normal figures still bind everywhere (regression)', () => {
  it('finance detail binds proof, detector, hook and intake', () => {
    const detail =
      'I kept ₹40,000 idle in my savings account for a year and earned nothing';
    assert.equal(parseBuyerFigures(detail)[0].value, 40000);
    assert.equal(detectNicheStake('finance', detail).hasStake, true);
    const gen = generateStakeHookCandidates({
      niche: 'finance',
      buyerDetail: detail,
    });
    assert.equal(gen.binding, 'bound');
    assert.match(gen.candidates[0].text, /40,000/);
    const assessed = assessStakeIntake({
      niche: 'finance',
      answers: {
        figure: '40,000 rupees',
        named_cost_or_object: 'savings account',
      },
    });
    assert.equal(assessed.bindingReady, true, assessed.disclosure);
  });

  it('all-zero figures still never bind', () => {
    assert.deepEqual(parseBuyerFigures('earned 0 rupees'), []);
    const gen = generateStakeHookCandidates({
      niche: 'finance',
      buyerDetail: '0 rupees in savings account earned nothing',
    });
    assert.equal(gen.binding, 'non_binding');
    const ensured = ensureSpecificStakeHookCandidates([], {
      buyerDetail: '0 rupees in savings account earned nothing',
    });
    assert.ok(ensured.injected.every((c) => !/^0\b/.test(c.text)));
  });

  it('niche proof card keeps minus and withholds bars', () => {
    const plan = planNicheProofCard('fitness', 'from -5 kg to 5 kg');
    assert.equal(plan.kind, 'proof_spec_ready');
    if (plan.kind === 'proof_spec_ready') {
      assert.equal(plan.figures[0].value, -5);
      assert.equal(plan.figures[0].display, '-5 kg');
      assert.ok(plan.figures.every((f) => f.barFrac === null));
    }
  });
});
