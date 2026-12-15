// Batch 106 — four quality options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// Wired additively into server.ts quality-plan (batch106 field);
// wiring assertions below cover the advisory adapter + server pin.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH106_QUALITY_SPECS,
  planAnoaForestStepReveal,
  planGharialSnoutSweepReveal,
  planProboscisNoseSwayReveal,
  planBabirusaTuskCurveReveal,
} from './batch106Options';
import {
  batch106QualityAdvisoryLines,
  planBatch106QualityForRun,
} from './batch106QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const GHARIAL = {
  buyerDetail: STAKE,
  captionText: 'stall gharial snout sweep reveal, rent 5000 paid',
  onScreenCaption: 'stall gharial snout sweep reveal, rent 5000 paid',
  gharialSnoutSweepReveals: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, gharialSource: 'creator_owned',
};
const PROBOSCIS = {
  buyerDetail: STAKE,
  captionText: 'stall proboscis nose sway showing',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  proboscisNoseSwayReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, proboscisSource: 'creator_owned',
};
const BABIRUSA = {
  buyerDetail: STAKE,
  captionText: 'stall babirusa tusk curve showing',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  babirusaTuskCurveReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, babirusaSource: 'creator_owned',
};
const ANOA = {
  buyerDetail: STAKE,
  captionText: 'stall anoa forest step, rent 5000 paid',
  onScreenCaption: 'stall anoa forest step, rent 5000 paid',
  anoaForestStepReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, anoaSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  gharial: GHARIAL, proboscis: PROBOSCIS, babirusa: BABIRUSA, anoa: ANOA,
};

describe('batch106 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH106_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'gharial-snout-sweep-reveal', 'proboscis-nose-sway-reveal',
      'babirusa-tusk-curve-reveal', 'anoa-forest-step-reveal',
    ]);
    expect(BATCH106_QUALITY_SPECS.map((s) => s.driver)).toEqual([
      'hook/creator material', 'retention/sound-off',
      'hook/saveability', 'originality/retention',
    ]);
    expect(BATCH106_QUALITY_SPECS.map((s) => s.liveQuotaLanes)).toEqual([
      ['critique'], ['generation', 'critique'], ['critique'], ['critique'],
    ]);
    for (const s of BATCH106_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch106 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planGharialSnoutSweepReveal(GHARIAL);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall gharial snout sweep reveal, rent 5000 paid');
    const b = planProboscisNoseSwayReveal(PROBOSCIS);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall proboscis nose sway showing');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['generation', 'critique']);
    const c = planBabirusaTuskCurveReveal(BABIRUSA);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall babirusa tusk curve showing');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planAnoaForestStepReveal(ANOA);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall anoa forest step, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planGharialSnoutSweepReveal({ ...GHARIAL, gharialSource: 'stock' }).verdict)
      .toBe('block');
    const r = planAnoaForestStepReveal({
      ...ANOA, anoaSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planProboscisNoseSwayReveal({
      ...PROBOSCIS, proboscisSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planBabirusaTuskCurveReveal({ ...BABIRUSA, babirusaSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch106 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planGharialSnoutSweepReveal({ ...GHARIAL, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planGharialSnoutSweepReveal({
      ...GHARIAL, captionText: 'stall gharial snout sweep reveal 9999 paid',
      onScreenCaption: 'stall gharial snout sweep reveal 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planProboscisNoseSwayReveal({
      ...PROBOSCIS, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planAnoaForestStepReveal({
      ...ANOA, captionText: 'stall anoa forest step ９９９９ paid',
      onScreenCaption: 'stall anoa forest step ９９９９ paid',
    }).verdict).toBe('block');
    // Osmanya + mathematical-bold figures not in buyerDetail.
    expect(planProboscisNoseSwayReveal({
      ...PROBOSCIS, payoffLine: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
      onScreenCaption: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
    }).verdict).toBe('block');
    expect(planAnoaForestStepReveal({
      ...ANOA, captionText: 'stall anoa forest step \u{1d7eb}\u{1d7eb} paid',
      onScreenCaption: 'stall anoa forest step \u{1d7eb}\u{1d7eb} paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planBabirusaTuskCurveReveal({
      ...BABIRUSA, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planProboscisNoseSwayReveal({
      ...PROBOSCIS, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planGharialSnoutSweepReveal({ ...GHARIAL, onScreenCaption: 'stall gharial snout sweep reveal' }).verdict).toBe('block');
    expect(planGharialSnoutSweepReveal({ ...GHARIAL, gharialSnoutSweepReveals: 3 }).verdict).toBe('block');
    expect(planGharialSnoutSweepReveal({ ...GHARIAL, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planGharialSnoutSweepReveal({ ...GHARIAL, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planGharialSnoutSweepReveal({ ...GHARIAL, addressVisible: undefined }).verdict).toBe('block');
    expect(planGharialSnoutSweepReveal({ ...GHARIAL, facesVisible: undefined }).verdict).toBe('block');
    expect(planGharialSnoutSweepReveal({ ...GHARIAL, numberPlateVisible: true }).verdict).toBe('block');
    expect(planProboscisNoseSwayReveal({ ...PROBOSCIS, proboscisNoseSwayReveals: 2 }).verdict).toBe('block');
    expect(planProboscisNoseSwayReveal({ ...PROBOSCIS, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planProboscisNoseSwayReveal({ ...PROBOSCIS, facesVisible: undefined }).verdict).toBe('block');
    expect(planProboscisNoseSwayReveal({ ...PROBOSCIS, numberPlateVisible: true }).verdict).toBe('block');
    expect(planProboscisNoseSwayReveal({ ...PROBOSCIS, addressVisible: undefined }).verdict).toBe('block');
    expect(planProboscisNoseSwayReveal({ ...PROBOSCIS, payoffLine: PROBOSCIS.captionText, onScreenCaption: PROBOSCIS.captionText }).verdict).toBe('block');
    expect(planBabirusaTuskCurveReveal({ ...BABIRUSA, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planBabirusaTuskCurveReveal({ ...BABIRUSA, facesVisible: undefined }).verdict).toBe('block');
    expect(planBabirusaTuskCurveReveal({ ...BABIRUSA, numberPlateVisible: true }).verdict).toBe('block');
    expect(planBabirusaTuskCurveReveal({ ...BABIRUSA, addressVisible: undefined }).verdict).toBe('block');
    expect(planBabirusaTuskCurveReveal({ ...BABIRUSA, babirusaTuskCurveReveals: 2 }).verdict).toBe('block');
    expect(planBabirusaTuskCurveReveal({ ...BABIRUSA, payoffLine: BABIRUSA.captionText, onScreenCaption: BABIRUSA.captionText }).verdict).toBe('block');
    expect(planAnoaForestStepReveal({ ...ANOA, anoaForestStepReveals: 2 }).verdict).toBe('block');
    expect(planAnoaForestStepReveal({ ...ANOA, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planAnoaForestStepReveal({ ...ANOA, addressVisible: true }).verdict).toBe('block');
    expect(planAnoaForestStepReveal({ ...ANOA, numberPlateVisible: true }).verdict).toBe('block');
    expect(planAnoaForestStepReveal({ ...ANOA, facesVisible: undefined }).verdict).toBe('block');
    expect(planAnoaForestStepReveal({ ...ANOA, takes: 3 }).verdict).toBe('block');
    expect(planAnoaForestStepReveal({ ...ANOA, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planGharialSnoutSweepReveal({
      ...GHARIAL, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planAnoaForestStepReveal({
      ...ANOA, buyerDetail: 'stall anoa forest step rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Spelled-out phone sequence in buyerDetail blocks.
    expect(planAnoaForestStepReveal({
      ...ANOA,
      buyerDetail: 'stall anoa forest step rent 5000 paid nine eight seven six five four',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planGharialSnoutSweepReveal({
      ...GHARIAL, captionText: '[stall gharial snout sweep reveal]',
      onScreenCaption: '[stall gharial snout sweep reveal]',
    }).verdict).toBe('block');
    expect(planAnoaForestStepReveal({
      ...ANOA, captionText: 'stall\u200b anoa forest step, rent 5000 paid',
      onScreenCaption: 'stall\u200b anoa forest step, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planGharialSnoutSweepReveal(bad).verdict).toBe('block');
      expect(planProboscisNoseSwayReveal(bad).verdict).toBe('block');
      expect(planBabirusaTuskCurveReveal(bad).verdict).toBe('block');
      expect(planAnoaForestStepReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch106 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch106QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'gharial_snout_sweep_reveal', 'proboscis_nose_sway_reveal',
      'babirusa_tusk_curve_reveal', 'anoa_forest_step_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch106QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch106 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch106QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch106QualityForRun(RUN, {
      ...CTX,
      gharial: {
        ...GHARIAL, buyerDetail: 'stall gharial snout sweep reveal 9999 paid',
        captionText: 'stall gharial snout sweep reveal 9999 paid',
        onScreenCaption: 'stall gharial snout sweep reveal 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch106QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch106QualityForRun(run,
        { gharial: 'junk', anoa: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch106QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch106QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch106QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('clearance words, getter-safe and bounded inputs block fail-closed', () => {
    // Clearance claim the stake never made.
    expect(planGharialSnoutSweepReveal({
      ...GHARIAL, captionText: 'stall gharial snout sweep reveal licensed 5000 paid',
      onScreenCaption: 'stall gharial snout sweep reveal licensed 5000 paid',
    }).verdict).toBe('block');
    expect(planAnoaForestStepReveal({
      ...ANOA, captionText: 'stall anoa forest step cleared 5000',
      onScreenCaption: 'stall anoa forest step cleared 5000',
    }).verdict).toBe('block');
    // Throwing getters never escape as throws.
    const evil = { ...GHARIAL };
    Object.defineProperty(evil, 'captionText', { get() { throw new Error('boom'); } });
    expect(planGharialSnoutSweepReveal(evil).verdict).toBe('block');
    const evilRun = {};
    Object.defineProperty(evilRun, 'buyerDetail', { get() { throw new Error('boom'); } });
    expect(planBatch106QualityForRun(evilRun, CTX).sections
      .every((x) => x.verdict === 'block')).toBe(true);
    const evilCtx = { gharial: evil };
    expect(planBatch106QualityForRun(RUN, evilCtx).sections[0].verdict).toBe('block');
    const evilPlan = {};
    Object.defineProperty(evilPlan, 'approvalEffect', { get() { throw new Error('boom'); } });
    expect(batch106QualityAdvisoryLines(evilPlan)[0]).toContain('block');
    // Bounded inputs: oversized text / field count block.
    expect(planGharialSnoutSweepReveal({
      ...GHARIAL, buyerDetail: 'stall '.repeat(120),
    }).verdict).toBe('block');
    expect(planGharialSnoutSweepReveal({
      ...GHARIAL, captionText: 'stall gharial snout sweep reveal ' + 'x'.repeat(200),
      onScreenCaption: 'stall gharial snout sweep reveal ' + 'x'.repeat(200),
    }).verdict).toBe('block');
    const wide: Record<string, unknown> = { ...GHARIAL };
    for (let i = 0; i < 80; i++) wide[`extra${i}`] = i;
    expect(planGharialSnoutSweepReveal(wide).verdict).toBe('block');
  });
  test('batch106 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch106Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch106QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch106QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    expect(wiring).toContain('batch106QualityAdvisoryLines');
    expect(wiring).toContain('none_advisory_only');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch106QualityForRun');
    expect(server).toContain('batch105, batch106, batch107, batch108, batch109, batch110, batch111, batch112, batch113, batch114, batch115, batch116, batch117, batch118, batch119, batch120, batch121, batch122, batch123, batch124 })');
  });
});
