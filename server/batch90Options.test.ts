// Batch 90 — four batch89 hunt options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// Not wired into server.ts here (local only); wiring assertions
// below cover the advisory adapter directly.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH90_QUALITY_SPECS,
  planSaigaNoseLiftReveal,
  planFennecEarSwivelReveal,
  planOkapiStripeStepReveal,
  planKakapoBoomCallReveal,
} from './batch90Options';
import {
  batch90QualityAdvisoryLines,
  planBatch90QualityForRun,
} from './batch90QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const OTTER = {
  buyerDetail: STAKE,
  captionText: 'stall fennec ear swivel, rent 5000 paid',
  onScreenCaption: 'stall fennec ear swivel, rent 5000 paid',
  fennecEarSwivels: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, fennecSource: 'creator_owned',
};
const BAOBAB = {
  buyerDetail: STAKE,
  captionText: 'stall okapi stripe step showing',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  okapiStripeStepReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, okapiSource: 'creator_owned',
};
const HORNBILL = {
  buyerDetail: STAKE,
  captionText: 'stall kakapo boom call showing',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  kakapoBoomCallReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, kakapoSource: 'creator_owned',
};
const MARMOT = {
  buyerDetail: STAKE,
  captionText: 'stall saiga nose lift, rent 5000 paid',
  onScreenCaption: 'stall saiga nose lift, rent 5000 paid',
  saigaNoseLifts: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, saigaSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  fennec: OTTER, okapi: BAOBAB, kakapo: HORNBILL, saiga: MARMOT,
};

describe('batch90 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH90_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'fennec-ear-swivel-reveal', 'okapi-stripe-step-reveal',
      'kakapo-boom-call-reveal', 'saiga-nose-lift-reveal',
    ]);
    expect(BATCH90_QUALITY_SPECS.map((s) => s.driver)).toEqual([
      'hook/creator material', 'retention/sound-off',
      'hook/saveability', 'originality/retention',
    ]);
    expect(BATCH90_QUALITY_SPECS.map((s) => s.liveQuotaLanes)).toEqual([
      ['critique'], ['generation', 'critique'], ['critique'], ['critique'],
    ]);
    for (const s of BATCH90_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch90 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planFennecEarSwivelReveal(OTTER);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall fennec ear swivel, rent 5000 paid');
    const b = planOkapiStripeStepReveal(BAOBAB);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall okapi stripe step showing');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['generation', 'critique']);
    const c = planKakapoBoomCallReveal(HORNBILL);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall kakapo boom call showing');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planSaigaNoseLiftReveal(MARMOT);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall saiga nose lift, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planFennecEarSwivelReveal({ ...OTTER, fennecSource: 'stock' }).verdict)
      .toBe('block');
    const r = planSaigaNoseLiftReveal({
      ...MARMOT, saigaSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planOkapiStripeStepReveal({
      ...BAOBAB, okapiSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planKakapoBoomCallReveal({ ...HORNBILL, kakapoSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch90 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planFennecEarSwivelReveal({ ...OTTER, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planFennecEarSwivelReveal({
      ...OTTER, captionText: 'stall fennec ear swivel 9999 paid',
      onScreenCaption: 'stall fennec ear swivel 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planOkapiStripeStepReveal({
      ...BAOBAB, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planSaigaNoseLiftReveal({
      ...MARMOT, captionText: 'stall saiga nose lift ９９９９ paid',
      onScreenCaption: 'stall saiga nose lift ９９９９ paid',
    }).verdict).toBe('block');
    // Osmanya + mathematical-bold figures not in buyerDetail.
    expect(planOkapiStripeStepReveal({
      ...BAOBAB, payoffLine: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
      onScreenCaption: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
    }).verdict).toBe('block');
    expect(planSaigaNoseLiftReveal({
      ...MARMOT, captionText: 'stall saiga nose lift \u{1d7eb}\u{1d7eb} paid',
      onScreenCaption: 'stall saiga nose lift \u{1d7eb}\u{1d7eb} paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planKakapoBoomCallReveal({
      ...HORNBILL, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planOkapiStripeStepReveal({
      ...BAOBAB, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planFennecEarSwivelReveal({ ...OTTER, onScreenCaption: 'stall fennec ear swivel' }).verdict).toBe('block');
    expect(planFennecEarSwivelReveal({ ...OTTER, fennecEarSwivels: 3 }).verdict).toBe('block');
    expect(planFennecEarSwivelReveal({ ...OTTER, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planFennecEarSwivelReveal({ ...OTTER, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planFennecEarSwivelReveal({ ...OTTER, addressVisible: undefined }).verdict).toBe('block');
    expect(planFennecEarSwivelReveal({ ...OTTER, facesVisible: undefined }).verdict).toBe('block');
    expect(planFennecEarSwivelReveal({ ...OTTER, numberPlateVisible: true }).verdict).toBe('block');
    expect(planOkapiStripeStepReveal({ ...BAOBAB, okapiStripeStepReveals: 2 }).verdict).toBe('block');
    expect(planOkapiStripeStepReveal({ ...BAOBAB, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planOkapiStripeStepReveal({ ...BAOBAB, facesVisible: undefined }).verdict).toBe('block');
    expect(planOkapiStripeStepReveal({ ...BAOBAB, numberPlateVisible: true }).verdict).toBe('block');
    expect(planOkapiStripeStepReveal({ ...BAOBAB, addressVisible: undefined }).verdict).toBe('block');
    expect(planOkapiStripeStepReveal({ ...BAOBAB, payoffLine: BAOBAB.captionText, onScreenCaption: BAOBAB.captionText }).verdict).toBe('block');
    expect(planKakapoBoomCallReveal({ ...HORNBILL, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planKakapoBoomCallReveal({ ...HORNBILL, facesVisible: undefined }).verdict).toBe('block');
    expect(planKakapoBoomCallReveal({ ...HORNBILL, numberPlateVisible: true }).verdict).toBe('block');
    expect(planKakapoBoomCallReveal({ ...HORNBILL, addressVisible: undefined }).verdict).toBe('block');
    expect(planKakapoBoomCallReveal({ ...HORNBILL, kakapoBoomCallReveals: 2 }).verdict).toBe('block');
    expect(planKakapoBoomCallReveal({ ...HORNBILL, payoffLine: HORNBILL.captionText, onScreenCaption: HORNBILL.captionText }).verdict).toBe('block');
    expect(planSaigaNoseLiftReveal({ ...MARMOT, saigaNoseLifts: 2 }).verdict).toBe('block');
    expect(planSaigaNoseLiftReveal({ ...MARMOT, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planSaigaNoseLiftReveal({ ...MARMOT, addressVisible: true }).verdict).toBe('block');
    expect(planSaigaNoseLiftReveal({ ...MARMOT, numberPlateVisible: true }).verdict).toBe('block');
    expect(planSaigaNoseLiftReveal({ ...MARMOT, facesVisible: undefined }).verdict).toBe('block');
    expect(planSaigaNoseLiftReveal({ ...MARMOT, takes: 3 }).verdict).toBe('block');
    expect(planSaigaNoseLiftReveal({ ...MARMOT, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planFennecEarSwivelReveal({
      ...OTTER, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planSaigaNoseLiftReveal({
      ...MARMOT, buyerDetail: 'stall saiga nose lift rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Spelled-out phone sequence in buyerDetail blocks.
    expect(planSaigaNoseLiftReveal({
      ...MARMOT,
      buyerDetail: 'stall saiga nose lift rent 5000 paid nine eight seven six five four',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planFennecEarSwivelReveal({
      ...OTTER, captionText: '[stall fennec ear swivel]',
      onScreenCaption: '[stall fennec ear swivel]',
    }).verdict).toBe('block');
    expect(planSaigaNoseLiftReveal({
      ...MARMOT, captionText: 'stall\u200b saiga nose lift, rent 5000 paid',
      onScreenCaption: 'stall\u200b saiga nose lift, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planFennecEarSwivelReveal(bad).verdict).toBe('block');
      expect(planOkapiStripeStepReveal(bad).verdict).toBe('block');
      expect(planKakapoBoomCallReveal(bad).verdict).toBe('block');
      expect(planSaigaNoseLiftReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch90 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch90QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'fennec_ear_swivel_reveal', 'okapi_stripe_step_reveal',
      'kakapo_boom_call_reveal', 'saiga_nose_lift_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch90QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch90 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch90QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch90QualityForRun(RUN, {
      ...CTX,
      fennec: {
        ...OTTER, buyerDetail: 'stall fennec ear swivel 9999 paid',
        captionText: 'stall fennec ear swivel 9999 paid',
        onScreenCaption: 'stall fennec ear swivel 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch90QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch90QualityForRun(run,
        { fennec: 'junk', saiga: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch90QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch90QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch90QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('clearance words, getter-safe and bounded inputs block fail-closed', () => {
    // Clearance claim the stake never made.
    expect(planFennecEarSwivelReveal({
      ...OTTER, captionText: 'stall fennec ear swivel licensed 5000 paid',
      onScreenCaption: 'stall fennec ear swivel licensed 5000 paid',
    }).verdict).toBe('block');
    expect(planSaigaNoseLiftReveal({
      ...MARMOT, captionText: 'stall saiga nose lift cleared 5000',
      onScreenCaption: 'stall saiga nose lift cleared 5000',
    }).verdict).toBe('block');
    // Throwing getters never escape as throws.
    const evil = { ...OTTER };
    Object.defineProperty(evil, 'captionText', { get() { throw new Error('boom'); } });
    expect(planFennecEarSwivelReveal(evil).verdict).toBe('block');
    const evilRun = {};
    Object.defineProperty(evilRun, 'buyerDetail', { get() { throw new Error('boom'); } });
    expect(planBatch90QualityForRun(evilRun, CTX).sections
      .every((x) => x.verdict === 'block')).toBe(true);
    const evilCtx = { fennec: evil };
    expect(planBatch90QualityForRun(RUN, evilCtx).sections[0].verdict).toBe('block');
    const evilPlan = {};
    Object.defineProperty(evilPlan, 'approvalEffect', { get() { throw new Error('boom'); } });
    expect(batch90QualityAdvisoryLines(evilPlan)[0]).toContain('block');
    // Bounded inputs: oversized text / field count block.
    expect(planFennecEarSwivelReveal({
      ...OTTER, buyerDetail: 'stall '.repeat(120),
    }).verdict).toBe('block');
    expect(planFennecEarSwivelReveal({
      ...OTTER, captionText: 'stall fennec ear swivel ' + 'x'.repeat(200),
      onScreenCaption: 'stall fennec ear swivel ' + 'x'.repeat(200),
    }).verdict).toBe('block');
    const wide: Record<string, unknown> = { ...OTTER };
    for (let i = 0; i < 80; i++) wide[`extra${i}`] = i;
    expect(planFennecEarSwivelReveal(wide).verdict).toBe('block');
  });
  test('batch90 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch90Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch90QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch90QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    expect(wiring).toContain('batch90QualityAdvisoryLines');
    expect(wiring).toContain('none_advisory_only');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch90QualityForRun');
    expect(server).toContain('batch89, batch90, batch91, batch92, batch93, batch94, batch95, batch96, batch97, batch98, batch99, batch100, batch101, batch102, batch103, batch104, batch105, batch106, batch107, batch108, batch109, batch110, batch111, batch112, batch113, batch114, batch115, batch116, batch117, batch118, batch119, batch120, batch121, batch122, batch123, batch124 })');
  });
});
