import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  assessHookOriginality,
  assessMaterialFirstHook,
} from './hookOriginalityGate';
import {
  applyStakeTitleCapShortening,
  ensureSpecificStakeHookCandidates,
  resolveEmittedHook,
  runHookTournament,
  type HookCandidate,
} from './hookTournament';
import { lintOriginality } from './originalityLint';
import { auditScriptGate, type ScriptGateScene } from './scriptAuditGate';

// 19 Dec 2026 panel fixtures: hook 3/3, originality 3/2.
const PANEL_FINANCE_HOOK = '5 ways 40,000 rupees trap';
const PANEL_FITNESS_HOOK = '5 squat ruining gains';
// 20 Dec 2026 panel fixtures: survived the 19 Dec single-rescue gate
// (traced figure / stance word / mechanism word each rescued alone).
const PANEL20_FINANCE_HOOK = '5 reasons 40,000 rupees rot';
const PANEL20_FITNESS_HOOK = '5 ways 30 squats go wrong';
const FINANCE_DETAIL = 'my 40,000 rupees sat in a savings account earning nothing';
const FITNESS_DETAIL = 'I do 30 squats every morning and my knees ache';

describe('hookOriginalityGate — panel hooks fail the generic gate', () => {
  it('19 Dec panel hooks are generic', () => {
    const a = assessHookOriginality({ hook: PANEL_FINANCE_HOOK });
    assert.equal(a.generic, true);
    assert.equal(a.form, 'generic_list');
    assert.equal(a.stanceSpecific, false);
    const b = assessHookOriginality({ hook: PANEL_FITNESS_HOOK });
    assert.equal(b.generic, true);
    assert.equal(b.form, 'numbered_harm');
  });

  it('20 Dec panel hooks FAIL even with the figure traced to buyer detail', () => {
    const fin = assessHookOriginality({
      hook: PANEL20_FINANCE_HOOK,
      buyerDetail: FINANCE_DETAIL,
    });
    assert.equal(fin.generic, true);
    assert.equal(fin.form, 'generic_list');
    assert.equal(fin.buyerTracedStake, true); // figure traced — still not enough
    assert.equal(fin.mechanismSpecific, false); // "rot" is a harm verb, not a mechanism
    assert.equal(fin.stanceSpecific, false);
    assert.deepEqual(fin.rescues, []);
    // Evidence never echoes the buyer detail.
    assert.doesNotMatch(fin.evidence, /savings account earning/);

    const fit = assessHookOriginality({
      hook: PANEL20_FITNESS_HOOK,
      buyerDetail: FITNESS_DETAIL,
    });
    assert.equal(fit.generic, true);
    assert.equal(fit.buyerTracedStake, true);
    assert.equal(fit.mechanismSpecific, false); // "go wrong" is not a mechanism
    assert.deepEqual(fit.rescues, []);
  });

  it('stance words alone do not rescue a numbered form', () => {
    for (const hook of [
      '5 mistakes I stopped making with rent',
      '5 ways banks count on you doing nothing',
      '5 reasons I kept 40,000 rupees idle',
    ]) {
      const a = assessHookOriginality({ hook, buyerDetail: FINANCE_DETAIL });
      assert.equal(a.generic, true, hook);
    }
  });

  it('mechanism word alone does not rescue (bare label, no causal verb / no stake)', () => {
    // Bare topic label + harm verb, even with a traced figure.
    assert.equal(
      assessHookOriginality({
        hook: '5 ways inflation eats my 40,000 rupees',
        buyerDetail: FINANCE_DETAIL,
      }).generic,
      true,
    );
    // Specific mechanism (process + causal verb) but no traced stake.
    const mechOnly = assessHookOriginality({
      hook: '5 ways inflation outruns your savings',
    });
    assert.equal(mechOnly.mechanismSpecific, true);
    assert.equal(mechOnly.buyerTracedStake, false);
    assert.equal(mechOnly.generic, true);
    // Mechanism + untraced figure (buyer supplied a different figure).
    assert.equal(
      assessHookOriginality({
        hook: '5 ways inflation outruns my 99,000 rupees',
        buyerDetail: FINANCE_DETAIL,
      }).generic,
      true,
    );
  });

  it('traced stake alone does not rescue; spoken-line figure does not count', () => {
    assert.equal(
      assessHookOriginality({
        hook: '5 reasons 40,000 sit idle',
        buyerDetail: FINANCE_DETAIL,
      }).generic,
      true,
    );
    // Both halves must be in the hook itself, not the spoken line.
    const spokenOnly = assessHookOriginality({
      hook: PANEL20_FINANCE_HOOK,
      spoken: 'Inflation outruns my forty thousand rupees every year.',
      buyerDetail: FINANCE_DETAIL,
    });
    assert.equal(spokenOnly.generic, true);
    assert.equal(spokenOnly.mechanismSpecific, false);
  });

  it('coincidental figure value is not a traced stake', () => {
    // "30" is the buyer's age in the detail, not their squats.
    const a = assessHookOriginality({
      hook: '5 ways knee valgus collapses my 30 squats',
      buyerDetail: 'I am 30 and my knees cave when I squat',
    });
    assert.equal(a.mechanismSpecific, true);
    assert.equal(a.buyerTracedStake, false);
    assert.equal(a.generic, true);
  });

  it('bracket placeholder figure earns no rescue', () => {
    const a = assessHookOriginality({
      hook: '5 ways inflation outruns my [40,000] rupees',
      buyerDetail: FINANCE_DETAIL,
    });
    assert.equal(a.buyerTracedStake, false);
    assert.equal(a.generic, true);
  });

  it('narrow exception: specific mechanism + buyer-traced stake in hook passes', () => {
    const fin = assessHookOriginality({
      hook: '5 ways inflation outruns my 40,000 rupees',
      buyerDetail: FINANCE_DETAIL,
    });
    assert.equal(fin.generic, false);
    assert.equal(fin.mechanismSpecific, true);
    assert.equal(fin.buyerTracedStake, true);
    assert.equal(fin.stanceSpecific, true);
    assert.equal(fin.rescues.length, 2);

    const fit = assessHookOriginality({
      hook: '5 ways knee valgus collapses my 30 squats',
      buyerDetail: FITNESS_DETAIL,
    });
    assert.equal(fit.generic, false);
    assert.equal(fit.rescues.length, 2);
  });

  it('non-generic specific hooks still pass (no list shape to rescue)', () => {
    for (const hook of [
      'Stop calling savings safe',
      'I kept 40,000 idle and lost value',
      'Rent hike vs bank interest',
      'Inflation outruns my 40,000 rupees',
      'My knees cave on squat thirty',
    ]) {
      const a = assessHookOriginality({ hook, buyerDetail: FINANCE_DETAIL });
      assert.equal(a.form, null, hook);
      assert.equal(a.generic, false, hook);
    }
  });
});

describe('hookOriginalityGate — tournament cannot select a generic winner', () => {
  const candidate = (id: string, text: string): HookCandidate => ({
    id,
    text,
    family: 'number',
    firstSpokenLine: 'Five points about this topic today.',
    firstVisualDescription: 'Hand tears a receipt in close-up, camera pushes in.',
  });

  it('20 Dec panel hooks are eliminated before ranking, disclosed, even traced', () => {
    const t = runHookTournament(
      [
        candidate('panel20-finance', PANEL20_FINANCE_HOOK),
        candidate('panel20-fitness', PANEL20_FITNESS_HOOK),
        candidate('stance-variant', '5 mistakes I stopped making with rent'),
        candidate('specific', 'Stop calling savings safe'),
      ],
      { buyerDetail: `${FINANCE_DETAIL}. ${FITNESS_DETAIL}` },
    );
    assert.equal(t.winner.candidate.id, 'specific');
    assert.equal(t.winner.genericHook.generic, false);
    for (const id of ['panel20-finance', 'panel20-fitness', 'stance-variant']) {
      const scored = t.ranked.find((r) => r.candidate.id === id)!;
      assert.equal(scored.eligibility.eligible, false, id);
      assert.equal(scored.genericHook.generic, true, id);
      const loser = t.losers.find((l) => l.scored.candidate.id === id)!;
      assert.match(loser.whyLost, /Generic hook eliminated before ranking/);
    }
    assert.match(t.reasoning, /generic hook can never be the tournament winner/);
  });

  it('all-generic field throws instead of crowning a generic winner', () => {
    assert.throws(
      () =>
        runHookTournament(
          [
            candidate('a', PANEL20_FINANCE_HOOK),
            candidate('b', PANEL20_FITNESS_HOOK),
          ],
          { buyerDetail: `${FINANCE_DETAIL}. ${FITNESS_DETAIL}` },
        ),
      /no freshness-eligible candidate/,
    );
  });

  it('traced-figure-only numbered hook cannot win; narrow-exception hook can', () => {
    assert.throws(
      () =>
        runHookTournament([candidate('stake', '5 reasons 40,000 sit idle')], {
          buyerDetail: FINANCE_DETAIL,
        }),
      /no freshness-eligible candidate/,
    );
    const t = runHookTournament(
      [candidate('exception', '5 ways inflation outruns my 40,000 rupees')],
      { buyerDetail: FINANCE_DETAIL },
    );
    assert.equal(t.winner.candidate.id, 'exception');
    assert.equal(t.winner.genericHook.generic, false);
    assert.equal(t.winner.genericHook.rescues.length, 2);
  });

  it('non-generic specific hook wins a field of numbered hooks', () => {
    const t = runHookTournament(
      [
        candidate('num', PANEL20_FINANCE_HOOK),
        candidate('specific', 'I kept 40,000 idle and lost value'),
      ],
      { buyerDetail: FINANCE_DETAIL },
    );
    assert.equal(t.winner.candidate.id, 'specific');
  });
});

describe('hookOriginalityGate — originality lint flag', () => {
  it('lint flags panel hooks as generic_hook fail, traced figure included', () => {
    for (const [hook, buyerDetail] of [
      [PANEL_FINANCE_HOOK, undefined],
      [PANEL_FITNESS_HOOK, undefined],
      [PANEL20_FINANCE_HOOK, FINANCE_DETAIL],
      [PANEL20_FITNESS_HOOK, FITNESS_DETAIL],
    ] as const) {
      const r = lintOriginality({
        hook,
        lines: ['Point one about the topic here.'],
        buyerDetail,
      });
      const flag = r.flags.find((f) => f.code === 'generic_hook');
      assert.ok(flag, hook);
      assert.equal(flag.severity, 'fail');
      assert.ok(r.repairDirectives.some((d) => /specific mechanism/.test(d)));
    }
  });

  it('lint does not flag narrow-exception or non-generic specific hooks', () => {
    for (const hook of [
      '5 ways inflation outruns my 40,000 rupees',
      'Stop calling savings safe',
    ]) {
      const r = lintOriginality({
        hook,
        lines: ['My savings sat idle while prices rose around me.'],
        buyerDetail: FINANCE_DETAIL,
      });
      assert.equal(r.flags.some((f) => f.code === 'generic_hook'), false, hook);
    }
  });
});

describe('hookOriginalityGate — material-first hook', () => {
  const textCard = { visualSourceType: 'text_card', fallbackRung: 'text_card' };
  const stock = {
    visualSourceType: 'licensed_stock',
    fallbackRung: 'candidate',
    visualAssetId: 'wikimedia-123',
  };

  it('scene 1 stock/premise/creator material passes', () => {
    assert.equal(assessMaterialFirstHook([stock, textCard]).status, 'material');
    assert.equal(
      assessMaterialFirstHook([{ fallbackRung: 'premise_youtube' }]).sceneOneSource,
      'premise',
    );
    assert.equal(
      assessMaterialFirstHook([{ visualSourceType: 'creator_original' }])
        .sceneOneSource,
      'creator',
    );
  });

  it('text-card hook while material exists later blocks agency', () => {
    const a = assessMaterialFirstHook([textCard, stock, textCard]);
    assert.equal(a.status, 'text_card_despite_material');
    assert.equal(a.blockAgency, true);
    assert.equal(a.materialAvailableLater, true);
  });

  it('text-card hook with no material anywhere is disclosed fallback + warning', () => {
    const a = assessMaterialFirstHook([textCard, textCard]);
    assert.equal(a.status, 'text_card_fallback');
    assert.equal(a.blockAgency, false);
    assert.match(a.warning ?? '', /disclosed fallback/);
  });

  it('unknown scene-1 source is unmeasured, never a pass', () => {
    const a = assessMaterialFirstHook([{ visualSourceType: 'mystery' }, stock]);
    assert.equal(a.status, 'unmeasured');
    assert.match(a.warning ?? '', /unmeasured/);
  });
});

describe('hookOriginalityGate — script audit gate agency semantics', () => {
  const scene = (
    n: number,
    line: string,
    visual: Partial<ScriptGateScene>,
  ): ScriptGateScene => ({
    sceneNumber: n,
    voiceoverLine: line,
    onScreenCaption: line,
    visualDescription: 'close-up of the subject, camera pushes in',
    durationSec: 3,
    ...visual,
  });
  const lines = [
    'Stop calling a savings account safe for you.',
    'Prices rose while the balance sat still.',
    'Move the idle cash where it earns something.',
  ];

  it('generic panel hook blocks agency, warns personal', () => {
    const scenes = lines.map((l, i) =>
      scene(i + 1, l, { visualSourceType: 'licensed_stock', fallbackRung: 'candidate', visualAssetId: `a${i}` }),
    );
    const agency = auditScriptGate({ hook: PANEL_FINANCE_HOOK, scenes }, 'agency');
    assert.equal(agency.agencyPassed, false);
    assert.ok(agency.blockedReasons.some((r) => /Generic hook/.test(r)));
    const personal = auditScriptGate({ hook: PANEL_FINANCE_HOOK, scenes }, 'personal');
    assert.equal(personal.blockedReasons.some((r) => /Generic hook/.test(r)), false);
    assert.ok(personal.warnings.some((r) => /Generic hook/.test(r)));
  });

  it('20 Dec panel hooks block agency even with buyer-traced figures', () => {
    const scenes = lines.map((l, i) =>
      scene(i + 1, l, { visualSourceType: 'licensed_stock', fallbackRung: 'candidate', visualAssetId: `a${i}` }),
    );
    for (const [hook, buyerDetail] of [
      [PANEL20_FINANCE_HOOK, FINANCE_DETAIL],
      [PANEL20_FITNESS_HOOK, FITNESS_DETAIL],
      ['5 mistakes I stopped making with rent', FINANCE_DETAIL],
    ] as const) {
      const agency = auditScriptGate({ hook, scenes, buyerDetail }, 'agency');
      assert.equal(agency.agencyPassed, false, hook);
      assert.ok(
        agency.blockedReasons.some((r) => /Generic hook/.test(r)),
        hook,
      );
    }
    // Non-generic specific hook is not generic-blocked.
    const ok = auditScriptGate(
      { hook: 'Stop calling savings safe', scenes, buyerDetail: FINANCE_DETAIL },
      'agency',
    );
    assert.equal(ok.blockedReasons.some((r) => /Generic hook/.test(r)), false);
  });

  it('text-card scene 1 with stock later blocks agency (material-first)', () => {
    const scenes = [
      scene(1, lines[0], { visualSourceType: 'text_card', fallbackRung: 'text_card' }),
      scene(2, lines[1], { visualSourceType: 'licensed_stock', fallbackRung: 'candidate', visualAssetId: 's2' }),
      scene(3, lines[2], { visualSourceType: 'licensed_stock', fallbackRung: 'candidate', visualAssetId: 's3' }),
    ];
    const agency = auditScriptGate(
      { hook: 'Stop calling savings safe', scenes },
      'agency',
    );
    assert.ok(agency.blockedReasons.some((r) => /Material-first hook/.test(r)));
  });

  it('text-card hook with no material anywhere warns, does not block on material', () => {
    const scenes = lines.map((l, i) =>
      scene(i + 1, l, { visualSourceType: 'text_card', fallbackRung: 'text_card' }),
    );
    const agency = auditScriptGate(
      { hook: 'Stop calling savings safe', scenes },
      'agency',
    );
    assert.equal(
      agency.blockedReasons.some((r) => /Material-first hook/.test(r)),
      false,
    );
    assert.ok(agency.warnings.some((r) => /Material-first hook:.*disclosed fallback/.test(r)));
  });
});

describe('hook generation path — 21 Dec 2026 panel finance fixture', () => {
  // Exact panel field: generic script hook + one specific candidate
  // 1 char over the title cap. Pre-fix: generic counted as stake
  // (no injection), "40k" refused shortening (not verbatim), the
  // tournament threw, and the pipeline kept the generic hook.
  const DETAIL =
    'I kept 40,000 rupees in a savings account for a year and earned 1,600 rupees interest while prices rose faster.';
  const field = (): HookCandidate[] => [
    {
      id: 'script-hook', text: '5 ways 40k savings trap you', family: 'number',
      firstSpokenLine: 'Stop leaving forty thousand rupees idle.',
      firstVisualDescription: 'Phone bank app in close-up, balance visible.',
    },
    {
      id: 'specific', text: 'Why 40k is losing value daily', family: 'curiosity',
      firstSpokenLine: 'Stop leaving forty thousand rupees idle.',
      firstVisualDescription: 'Phone bank app in close-up, balance visible.',
    },
  ];

  it('panel hook is generic; specific hooks pass', () => {
    assert.equal(
      assessHookOriginality({ hook: '5 ways 40k savings trap you', buyerDetail: DETAIL }).generic,
      true,
    );
    for (const hook of [
      'Why 40k is losing value daily',
      '40,000 in savings account',
      '22 of 30 cave knees',
      'Stop calling savings safe',
    ]) {
      assert.equal(assessHookOriginality({ hook, buyerDetail: DETAIL }).generic, false, hook);
    }
  });

  it('generic candidate does not satisfy the stake field — injection runs', () => {
    const ensured = ensureSpecificStakeHookCandidates(field(), {
      buyerDetail: DETAIL, maxTitleChars: 28, pointCount: 5,
      niche: 'Personal Finance & Investing',
      topic: 'Idle savings losing to inflation',
    });
    assert.ok(ensured.injected.length >= 1, ensured.note);
    assert.ok(ensured.injected.every(
      (c) => !assessHookOriginality({ hook: c.text, buyerDetail: DETAIL }).generic,
    ));
  });

  it('exact-scale figure (40k = 40,000) earns title-cap shortening', () => {
    const shortened = applyStakeTitleCapShortening(field(), {
      maxTitleChars: 28, buyerDetail: DETAIL,
    });
    const specific = shortened.candidates.find((c) => c.id === 'specific')!;
    assert.ok(specific.text.length <= 28, specific.text);
    assert.match(specific.text, /40k/);
    // A different value still earns nothing.
    const wrong = applyStakeTitleCapShortening(
      [{ ...field()[1], text: 'Why 99k is losing value daily' }],
      { maxTitleChars: 28, buyerDetail: DETAIL },
    );
    assert.equal(wrong.candidates[0].text, 'Why 99k is losing value daily');
    assert.match(wrong.note, /not shortened/);
  });

  it('tournament over the panel field crowns a specific hook, never the generic', () => {
    const ensured = ensureSpecificStakeHookCandidates(field(), {
      buyerDetail: DETAIL, maxTitleChars: 28, pointCount: 5,
      niche: 'Personal Finance & Investing',
      topic: 'Idle savings losing to inflation',
    });
    const shortened = applyStakeTitleCapShortening(ensured.candidates, {
      maxTitleChars: 28, buyerDetail: DETAIL,
    });
    const t = runHookTournament(shortened.candidates, {
      buyerDetail: DETAIL,
      eligibility: (c) => c.text.length > 28
        ? { eligible: false, reason: 'over title cap' }
        : { eligible: true },
    });
    assert.notEqual(t.winner.candidate.text, '5 ways 40k savings trap you');
    assert.equal(t.winner.genericHook.generic, false);
  });

  it('no eligible winner: emitted hook is specific or placeholder, never generic', () => {
    const withSpecific = resolveEmittedHook({
      scriptHook: '5 ways 40k savings trap you',
      candidates: field(), buyerDetail: DETAIL, maxTitleChars: 28,
    });
    assert.equal(withSpecific.replaced, true);
    assert.equal(withSpecific.hook, 'Why 40k is losing value daily');
    const placeholder = resolveEmittedHook({
      scriptHook: '5 ways 40k savings trap you',
      candidates: [field()[0]], buyerDetail: DETAIL, maxTitleChars: 28,
    });
    assert.equal(placeholder.hook, '[YOUR NUMBER]');
    assert.match(placeholder.note, /nothing was invented/);
    const kept = resolveEmittedHook({
      scriptHook: '22 of 30 cave knees', candidates: [], buyerDetail: DETAIL,
    });
    assert.deepEqual(kept, { hook: '22 of 30 cave knees', replaced: false, note: '' });
  });

  it('caption figure mismatch blocks agency, warns personal', () => {
    const scenes: ScriptGateScene[] = [
      {
        sceneNumber: 1, voiceoverLine: 'Twenty two of thirty fail.',
        onScreenCaption: 'two of thirty fail',
        visualDescription: 'beginner squat, knees caving, camera pushes in',
        durationSec: 2, visualSourceType: 'licensed_stock',
        fallbackRung: 'candidate', visualAssetId: 's1',
      },
      {
        sceneNumber: 2, voiceoverLine: 'Push your knees out now.',
        onScreenCaption: 'Push knees outwards',
        visualDescription: 'feet and knees close-up, camera pushes in',
        durationSec: 2, visualSourceType: 'licensed_stock',
        fallbackRung: 'candidate', visualAssetId: 's2',
      },
      {
        sceneNumber: 3, voiceoverLine: 'Follow, master your form.',
        onScreenCaption: 'Follow for better form',
        visualDescription: 'creator profile card close-up',
        durationSec: 2, visualSourceType: 'licensed_stock',
        fallbackRung: 'candidate', visualAssetId: 's3',
      },
    ];
    const agency = auditScriptGate(
      { hook: '22 of 30 cave knees', scenes, buyerDetail: FITNESS_DETAIL },
      'agency',
    );
    assert.equal(agency.agencyPassed, false);
    assert.ok(
      agency.blockedReasons.some((r) => /Caption figure mismatch/.test(r)),
      JSON.stringify(agency.blockedReasons),
    );
    const personal = auditScriptGate(
      { hook: '22 of 30 cave knees', scenes, buyerDetail: FITNESS_DETAIL },
      'personal',
    );
    assert.equal(
      personal.blockedReasons.some((r) => /Caption figure mismatch/.test(r)),
      false,
    );
    assert.ok(personal.warnings.some((r) => /Caption figure mismatch/.test(r)));
    // Faithful caption (digit form of the same values) does not block.
    const faithful = auditScriptGate(
      {
        hook: '22 of 30 cave knees',
        scenes: scenes.map((s, i) => i === 0
          ? { ...s, onScreenCaption: '22 of 30 fail' } : s),
        buyerDetail: FITNESS_DETAIL,
      },
      'agency',
    );
    assert.equal(
      faithful.blockedReasons.some((r) => /Caption figure mismatch/.test(r)),
      false,
    );
  });
});
