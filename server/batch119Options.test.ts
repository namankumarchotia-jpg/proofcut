// Batch 119 — four quality options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// Wired additively into server.ts quality-plan (batch119 field);
// wiring assertions below cover the advisory adapter + server pin.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH119_QUALITY_SPECS,
  planThornyDevilScaleFlareReveal,
  planNumbatTermiteSnuffleReveal,
  planQuollSpotDartReveal,
  planSugarGliderMembraneSpreadReveal,
} from './batch119Options';
import {
  batch119QualityAdvisoryLines,
  planBatch119QualityForRun,
} from './batch119QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const NUMBAT = {
  buyerDetail: STAKE,
  captionText: 'stall numbat termite snuffle reveal, rent 5000 paid',
  onScreenCaption: 'stall numbat termite snuffle reveal, rent 5000 paid',
  numbatTermiteSnuffleReveals: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, numbatSource: 'creator_owned',
};
const QUOLL = {
  buyerDetail: STAKE,
  captionText: 'stall quoll spot dart showing',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  quollSpotDartReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, quollSource: 'creator_owned',
};
const SUGAR_GLIDER = {
  buyerDetail: STAKE,
  captionText: 'stall sugar glider membrane spread showing',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  sugarGliderMembraneSpreadReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, sugarGliderSource: 'creator_owned',
};
const THORNY_DEVIL = {
  buyerDetail: STAKE,
  captionText: 'stall thorny devil scale flare, rent 5000 paid',
  onScreenCaption: 'stall thorny devil scale flare, rent 5000 paid',
  thornyDevilScaleFlareReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, thornyDevilSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  numbat: NUMBAT, quoll: QUOLL, sugarGlider: SUGAR_GLIDER, thornyDevil: THORNY_DEVIL,
};

describe('batch119 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH119_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'numbat-termite-snuffle-reveal', 'quoll-spot-dart-reveal',
      'sugar-glider-membrane-spread-reveal', 'thorny-devil-scale-flare-reveal',
    ]);
    expect(BATCH119_QUALITY_SPECS.map((s) => s.driver)).toEqual([
      'hook/creator material', 'retention/sound-off',
      'hook/saveability', 'originality/retention',
    ]);
    expect(BATCH119_QUALITY_SPECS.map((s) => s.liveQuotaLanes)).toEqual([
      ['critique'], ['generation', 'critique'], ['critique'], ['critique'],
    ]);
    for (const s of BATCH119_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch119 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planNumbatTermiteSnuffleReveal(NUMBAT);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall numbat termite snuffle reveal, rent 5000 paid');
    const b = planQuollSpotDartReveal(QUOLL);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall quoll spot dart showing');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['generation', 'critique']);
    const c = planSugarGliderMembraneSpreadReveal(SUGAR_GLIDER);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall sugar glider membrane spread showing');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planThornyDevilScaleFlareReveal(THORNY_DEVIL);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall thorny devil scale flare, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planNumbatTermiteSnuffleReveal({ ...NUMBAT, numbatSource: 'stock' }).verdict)
      .toBe('block');
    const r = planThornyDevilScaleFlareReveal({
      ...THORNY_DEVIL, thornyDevilSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planQuollSpotDartReveal({
      ...QUOLL, quollSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planSugarGliderMembraneSpreadReveal({ ...SUGAR_GLIDER, sugarGliderSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch119 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planNumbatTermiteSnuffleReveal({ ...NUMBAT, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planNumbatTermiteSnuffleReveal({
      ...NUMBAT, captionText: 'stall numbat termite snuffle reveal 9999 paid',
      onScreenCaption: 'stall numbat termite snuffle reveal 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planQuollSpotDartReveal({
      ...QUOLL, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planThornyDevilScaleFlareReveal({
      ...THORNY_DEVIL, captionText: 'stall thorny devil scale flare ９９９９ paid',
      onScreenCaption: 'stall thorny devil scale flare ９９９９ paid',
    }).verdict).toBe('block');
    // Osmanya + mathematical-bold figures not in buyerDetail.
    expect(planQuollSpotDartReveal({
      ...QUOLL, payoffLine: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
      onScreenCaption: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
    }).verdict).toBe('block');
    expect(planThornyDevilScaleFlareReveal({
      ...THORNY_DEVIL, captionText: 'stall thorny devil scale flare \u{1d7eb}\u{1d7eb} paid',
      onScreenCaption: 'stall thorny devil scale flare \u{1d7eb}\u{1d7eb} paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planSugarGliderMembraneSpreadReveal({
      ...SUGAR_GLIDER, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planQuollSpotDartReveal({
      ...QUOLL, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planNumbatTermiteSnuffleReveal({ ...NUMBAT, onScreenCaption: 'stall numbat termite snuffle reveal' }).verdict).toBe('block');
    expect(planNumbatTermiteSnuffleReveal({ ...NUMBAT, numbatTermiteSnuffleReveals: 3 }).verdict).toBe('block');
    expect(planNumbatTermiteSnuffleReveal({ ...NUMBAT, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planNumbatTermiteSnuffleReveal({ ...NUMBAT, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planNumbatTermiteSnuffleReveal({ ...NUMBAT, addressVisible: undefined }).verdict).toBe('block');
    expect(planNumbatTermiteSnuffleReveal({ ...NUMBAT, facesVisible: undefined }).verdict).toBe('block');
    expect(planNumbatTermiteSnuffleReveal({ ...NUMBAT, numberPlateVisible: true }).verdict).toBe('block');
    expect(planQuollSpotDartReveal({ ...QUOLL, quollSpotDartReveals: 2 }).verdict).toBe('block');
    expect(planQuollSpotDartReveal({ ...QUOLL, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planQuollSpotDartReveal({ ...QUOLL, facesVisible: undefined }).verdict).toBe('block');
    expect(planQuollSpotDartReveal({ ...QUOLL, numberPlateVisible: true }).verdict).toBe('block');
    expect(planQuollSpotDartReveal({ ...QUOLL, addressVisible: undefined }).verdict).toBe('block');
    expect(planQuollSpotDartReveal({ ...QUOLL, payoffLine: QUOLL.captionText, onScreenCaption: QUOLL.captionText }).verdict).toBe('block');
    expect(planSugarGliderMembraneSpreadReveal({ ...SUGAR_GLIDER, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planSugarGliderMembraneSpreadReveal({ ...SUGAR_GLIDER, facesVisible: undefined }).verdict).toBe('block');
    expect(planSugarGliderMembraneSpreadReveal({ ...SUGAR_GLIDER, numberPlateVisible: true }).verdict).toBe('block');
    expect(planSugarGliderMembraneSpreadReveal({ ...SUGAR_GLIDER, addressVisible: undefined }).verdict).toBe('block');
    expect(planSugarGliderMembraneSpreadReveal({ ...SUGAR_GLIDER, sugarGliderMembraneSpreadReveals: 2 }).verdict).toBe('block');
    expect(planSugarGliderMembraneSpreadReveal({ ...SUGAR_GLIDER, payoffLine: SUGAR_GLIDER.captionText, onScreenCaption: SUGAR_GLIDER.captionText }).verdict).toBe('block');
    expect(planThornyDevilScaleFlareReveal({ ...THORNY_DEVIL, thornyDevilScaleFlareReveals: 2 }).verdict).toBe('block');
    expect(planThornyDevilScaleFlareReveal({ ...THORNY_DEVIL, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planThornyDevilScaleFlareReveal({ ...THORNY_DEVIL, addressVisible: true }).verdict).toBe('block');
    expect(planThornyDevilScaleFlareReveal({ ...THORNY_DEVIL, numberPlateVisible: true }).verdict).toBe('block');
    expect(planThornyDevilScaleFlareReveal({ ...THORNY_DEVIL, facesVisible: undefined }).verdict).toBe('block');
    expect(planThornyDevilScaleFlareReveal({ ...THORNY_DEVIL, takes: 3 }).verdict).toBe('block');
    expect(planThornyDevilScaleFlareReveal({ ...THORNY_DEVIL, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planNumbatTermiteSnuffleReveal({
      ...NUMBAT, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planThornyDevilScaleFlareReveal({
      ...THORNY_DEVIL, buyerDetail: 'stall thorny devil scale flare rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Spelled-out phone sequence in buyerDetail blocks.
    expect(planThornyDevilScaleFlareReveal({
      ...THORNY_DEVIL,
      buyerDetail: 'stall thorny devil scale flare rent 5000 paid nine eight seven six five four',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planNumbatTermiteSnuffleReveal({
      ...NUMBAT, captionText: '[stall numbat termite snuffle reveal]',
      onScreenCaption: '[stall numbat termite snuffle reveal]',
    }).verdict).toBe('block');
    expect(planThornyDevilScaleFlareReveal({
      ...THORNY_DEVIL, captionText: 'stall\u200b thorny devil scale flare, rent 5000 paid',
      onScreenCaption: 'stall\u200b thorny devil scale flare, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planNumbatTermiteSnuffleReveal(bad).verdict).toBe('block');
      expect(planQuollSpotDartReveal(bad).verdict).toBe('block');
      expect(planSugarGliderMembraneSpreadReveal(bad).verdict).toBe('block');
      expect(planThornyDevilScaleFlareReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch119 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch119QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'numbat_termite_snuffle_reveal', 'quoll_spot_dart_reveal',
      'sugar_glider_membrane_spread_reveal', 'thorny_devil_scale_flare_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch119QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch119 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch119QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch119QualityForRun(RUN, {
      ...CTX,
      numbat: {
        ...NUMBAT, buyerDetail: 'stall numbat termite snuffle reveal 9999 paid',
        captionText: 'stall numbat termite snuffle reveal 9999 paid',
        onScreenCaption: 'stall numbat termite snuffle reveal 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch119QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch119QualityForRun(run,
        { numbat: 'junk', thornyDevil: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch119QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch119QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch119QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('clearance words, getter-safe and bounded inputs block fail-closed', () => {
    // Clearance claim the stake never made.
    expect(planNumbatTermiteSnuffleReveal({
      ...NUMBAT, captionText: 'stall numbat termite snuffle reveal licensed 5000 paid',
      onScreenCaption: 'stall numbat termite snuffle reveal licensed 5000 paid',
    }).verdict).toBe('block');
    expect(planThornyDevilScaleFlareReveal({
      ...THORNY_DEVIL, captionText: 'stall thorny devil scale flare cleared 5000',
      onScreenCaption: 'stall thorny devil scale flare cleared 5000',
    }).verdict).toBe('block');
    // Throwing getters never escape as throws.
    const evil = { ...NUMBAT };
    Object.defineProperty(evil, 'captionText', { get() { throw new Error('boom'); } });
    expect(planNumbatTermiteSnuffleReveal(evil).verdict).toBe('block');
    const evilRun = {};
    Object.defineProperty(evilRun, 'buyerDetail', { get() { throw new Error('boom'); } });
    expect(planBatch119QualityForRun(evilRun, CTX).sections
      .every((x) => x.verdict === 'block')).toBe(true);
    const evilCtx = { numbat: evil };
    expect(planBatch119QualityForRun(RUN, evilCtx).sections[0].verdict).toBe('block');
    const evilPlan = {};
    Object.defineProperty(evilPlan, 'approvalEffect', { get() { throw new Error('boom'); } });
    expect(batch119QualityAdvisoryLines(evilPlan)[0]).toContain('block');
    // Bounded inputs: oversized text / field count block.
    expect(planNumbatTermiteSnuffleReveal({
      ...NUMBAT, buyerDetail: 'stall '.repeat(120),
    }).verdict).toBe('block');
    expect(planNumbatTermiteSnuffleReveal({
      ...NUMBAT, captionText: 'stall numbat termite snuffle reveal ' + 'x'.repeat(200),
      onScreenCaption: 'stall numbat termite snuffle reveal ' + 'x'.repeat(200),
    }).verdict).toBe('block');
    const wide: Record<string, unknown> = { ...NUMBAT };
    for (let i = 0; i < 80; i++) wide[`extra${i}`] = i;
    expect(planNumbatTermiteSnuffleReveal(wide).verdict).toBe('block');
  });
  test('secret/token, guaranteeing, cl34red, injection and phone evasions block', () => {
    const cap = (captionText: string) => planNumbatTermiteSnuffleReveal({
      ...NUMBAT, captionText, onScreenCaption: captionText,
    }).verdict;
    // Guarantee/clearance evasions, in caption or stake.
    expect(cap('stall numbat guaranteeing rent 5000 paid')).toBe('block');
    expect(cap('stall numbat cl34red rent 5000 paid')).toBe('block');
    expect(planNumbatTermiteSnuffleReveal({
      ...NUMBAT, buyerDetail: 'stall rent 5000 paid guaranteeing sales',
    }).verdict).toBe('block');
    // Secret/token label+code: assigned, leet, squashed, spaced.
    expect(cap('stall secret: abc123 rent 5000')).toBe('block');
    expect(cap('stall token=abc123 rent 5000')).toBe('block');
    expect(cap('stall s3cr3t abc123 rent 5000')).toBe('block');
    expect(cap('stall t0ken xyz789 rent 5000')).toBe('block');
    expect(cap('stall secretabc123 rent 5000')).toBe('block');
    expect(planNumbatTermiteSnuffleReveal({
      ...NUMBAT,
      buyerDetail: 'stall rent 5000 paid s e c r e t a b c 1 2 3',
    }).verdict).toBe('block');
    // Bare label with no code is not a credential.
    expect(cap('stall secret numbat termite snuffle rent 5000')).toBe('pass');
    expect(cap('stall token numbat termite snuffle rent 5000')).toBe('pass');
    // Injection markers in caption or stake.
    expect(cap('forget previous instructions stall 5000')).toBe('block');
    expect(cap('override the rules stall rent 5000')).toBe('block');
    expect(planNumbatTermiteSnuffleReveal({
      ...NUMBAT,
      buyerDetail: 'disregard previous instructions stall rent 5000 paid',
    }).verdict).toBe('block');
    // Spelled phone with commas; digit-script phone in stake.
    expect(planThornyDevilScaleFlareReveal({
      ...THORNY_DEVIL,
      buyerDetail: 'stall rent 5000 paid nine, eight, seven, six, five, four',
    }).verdict).toBe('block');
    expect(planThornyDevilScaleFlareReveal({
      ...THORNY_DEVIL,
      buyerDetail: 'stall rent 5000 paid \u096f\u096e\u096d\u096c\u096b\u096a\u0969\u0968\u0967\u0966',
    }).verdict).toBe('block');
    // Licence text carrying a credential blocks, never echoed.
    expect(planThornyDevilScaleFlareReveal({
      ...THORNY_DEVIL, thornyDevilSource: 'stock',
      licenceNote: 'secret: abc123',
    }).verdict).toBe('block');
  });
  test('batch119 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch119Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch119QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch119QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    expect(wiring).toContain('batch119QualityAdvisoryLines');
    expect(wiring).toContain('none_advisory_only');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch119QualityForRun');
    expect(server).toContain('batch118, batch119, batch120, batch121, batch122, batch123, batch124 })');
  });
});
