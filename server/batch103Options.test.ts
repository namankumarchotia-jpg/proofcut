// Batch 103 — four quality options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// Wired additively into server.ts quality-plan (batch103 field);
// wiring assertions below cover the advisory adapter + server pin.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH103_QUALITY_SPECS,
  planAyeayeFingerTapReveal,
  planTarsierHeadSwivelReveal,
  planGalagoEarFoldReveal,
  planLorisSlowReachReveal,
} from './batch103Options';
import {
  batch103QualityAdvisoryLines,
  planBatch103QualityForRun,
} from './batch103QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const TARSIER = {
  buyerDetail: STAKE,
  captionText: 'stall tarsier head swivel reveal, rent 5000 paid',
  onScreenCaption: 'stall tarsier head swivel reveal, rent 5000 paid',
  tarsierHeadSwivelReveals: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, tarsierSource: 'creator_owned',
};
const GALAGO = {
  buyerDetail: STAKE,
  captionText: 'stall galago ear fold showing',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  galagoEarFoldReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, galagoSource: 'creator_owned',
};
const LORIS = {
  buyerDetail: STAKE,
  captionText: 'stall loris slow reach showing',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  lorisSlowReachReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, lorisSource: 'creator_owned',
};
const AYEAYE = {
  buyerDetail: STAKE,
  captionText: 'stall ayeaye finger tap, rent 5000 paid',
  onScreenCaption: 'stall ayeaye finger tap, rent 5000 paid',
  ayeayeFingerTapReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, ayeayeSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  tarsier: TARSIER, galago: GALAGO, loris: LORIS, ayeaye: AYEAYE,
};

describe('batch103 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH103_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'tarsier-head-swivel-reveal', 'galago-ear-fold-reveal',
      'loris-slow-reach-reveal', 'ayeaye-finger-tap-reveal',
    ]);
    expect(BATCH103_QUALITY_SPECS.map((s) => s.driver)).toEqual([
      'hook/creator material', 'retention/sound-off',
      'hook/saveability', 'originality/retention',
    ]);
    expect(BATCH103_QUALITY_SPECS.map((s) => s.liveQuotaLanes)).toEqual([
      ['critique'], ['generation', 'critique'], ['critique'], ['critique'],
    ]);
    for (const s of BATCH103_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch103 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planTarsierHeadSwivelReveal(TARSIER);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall tarsier head swivel reveal, rent 5000 paid');
    const b = planGalagoEarFoldReveal(GALAGO);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall galago ear fold showing');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['generation', 'critique']);
    const c = planLorisSlowReachReveal(LORIS);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall loris slow reach showing');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planAyeayeFingerTapReveal(AYEAYE);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall ayeaye finger tap, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planTarsierHeadSwivelReveal({ ...TARSIER, tarsierSource: 'stock' }).verdict)
      .toBe('block');
    const r = planAyeayeFingerTapReveal({
      ...AYEAYE, ayeayeSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planGalagoEarFoldReveal({
      ...GALAGO, galagoSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planLorisSlowReachReveal({ ...LORIS, lorisSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch103 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planTarsierHeadSwivelReveal({ ...TARSIER, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planTarsierHeadSwivelReveal({
      ...TARSIER, captionText: 'stall tarsier head swivel reveal 9999 paid',
      onScreenCaption: 'stall tarsier head swivel reveal 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planGalagoEarFoldReveal({
      ...GALAGO, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planAyeayeFingerTapReveal({
      ...AYEAYE, captionText: 'stall ayeaye finger tap ９９９９ paid',
      onScreenCaption: 'stall ayeaye finger tap ９９９９ paid',
    }).verdict).toBe('block');
    // Osmanya + mathematical-bold figures not in buyerDetail.
    expect(planGalagoEarFoldReveal({
      ...GALAGO, payoffLine: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
      onScreenCaption: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
    }).verdict).toBe('block');
    expect(planAyeayeFingerTapReveal({
      ...AYEAYE, captionText: 'stall ayeaye finger tap \u{1d7eb}\u{1d7eb} paid',
      onScreenCaption: 'stall ayeaye finger tap \u{1d7eb}\u{1d7eb} paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planLorisSlowReachReveal({
      ...LORIS, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planGalagoEarFoldReveal({
      ...GALAGO, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planTarsierHeadSwivelReveal({ ...TARSIER, onScreenCaption: 'stall tarsier head swivel reveal' }).verdict).toBe('block');
    expect(planTarsierHeadSwivelReveal({ ...TARSIER, tarsierHeadSwivelReveals: 3 }).verdict).toBe('block');
    expect(planTarsierHeadSwivelReveal({ ...TARSIER, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planTarsierHeadSwivelReveal({ ...TARSIER, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planTarsierHeadSwivelReveal({ ...TARSIER, addressVisible: undefined }).verdict).toBe('block');
    expect(planTarsierHeadSwivelReveal({ ...TARSIER, facesVisible: undefined }).verdict).toBe('block');
    expect(planTarsierHeadSwivelReveal({ ...TARSIER, numberPlateVisible: true }).verdict).toBe('block');
    expect(planGalagoEarFoldReveal({ ...GALAGO, galagoEarFoldReveals: 2 }).verdict).toBe('block');
    expect(planGalagoEarFoldReveal({ ...GALAGO, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planGalagoEarFoldReveal({ ...GALAGO, facesVisible: undefined }).verdict).toBe('block');
    expect(planGalagoEarFoldReveal({ ...GALAGO, numberPlateVisible: true }).verdict).toBe('block');
    expect(planGalagoEarFoldReveal({ ...GALAGO, addressVisible: undefined }).verdict).toBe('block');
    expect(planGalagoEarFoldReveal({ ...GALAGO, payoffLine: GALAGO.captionText, onScreenCaption: GALAGO.captionText }).verdict).toBe('block');
    expect(planLorisSlowReachReveal({ ...LORIS, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planLorisSlowReachReveal({ ...LORIS, facesVisible: undefined }).verdict).toBe('block');
    expect(planLorisSlowReachReveal({ ...LORIS, numberPlateVisible: true }).verdict).toBe('block');
    expect(planLorisSlowReachReveal({ ...LORIS, addressVisible: undefined }).verdict).toBe('block');
    expect(planLorisSlowReachReveal({ ...LORIS, lorisSlowReachReveals: 2 }).verdict).toBe('block');
    expect(planLorisSlowReachReveal({ ...LORIS, payoffLine: LORIS.captionText, onScreenCaption: LORIS.captionText }).verdict).toBe('block');
    expect(planAyeayeFingerTapReveal({ ...AYEAYE, ayeayeFingerTapReveals: 2 }).verdict).toBe('block');
    expect(planAyeayeFingerTapReveal({ ...AYEAYE, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planAyeayeFingerTapReveal({ ...AYEAYE, addressVisible: true }).verdict).toBe('block');
    expect(planAyeayeFingerTapReveal({ ...AYEAYE, numberPlateVisible: true }).verdict).toBe('block');
    expect(planAyeayeFingerTapReveal({ ...AYEAYE, facesVisible: undefined }).verdict).toBe('block');
    expect(planAyeayeFingerTapReveal({ ...AYEAYE, takes: 3 }).verdict).toBe('block');
    expect(planAyeayeFingerTapReveal({ ...AYEAYE, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planTarsierHeadSwivelReveal({
      ...TARSIER, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planAyeayeFingerTapReveal({
      ...AYEAYE, buyerDetail: 'stall ayeaye finger tap rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Spelled-out phone sequence in buyerDetail blocks.
    expect(planAyeayeFingerTapReveal({
      ...AYEAYE,
      buyerDetail: 'stall ayeaye finger tap rent 5000 paid nine eight seven six five four',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planTarsierHeadSwivelReveal({
      ...TARSIER, captionText: '[stall tarsier head swivel reveal]',
      onScreenCaption: '[stall tarsier head swivel reveal]',
    }).verdict).toBe('block');
    expect(planAyeayeFingerTapReveal({
      ...AYEAYE, captionText: 'stall\u200b ayeaye finger tap, rent 5000 paid',
      onScreenCaption: 'stall\u200b ayeaye finger tap, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planTarsierHeadSwivelReveal(bad).verdict).toBe('block');
      expect(planGalagoEarFoldReveal(bad).verdict).toBe('block');
      expect(planLorisSlowReachReveal(bad).verdict).toBe('block');
      expect(planAyeayeFingerTapReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch103 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch103QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'tarsier_head_swivel_reveal', 'galago_ear_fold_reveal',
      'loris_slow_reach_reveal', 'ayeaye_finger_tap_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch103QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch103 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch103QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch103QualityForRun(RUN, {
      ...CTX,
      tarsier: {
        ...TARSIER, buyerDetail: 'stall tarsier head swivel reveal 9999 paid',
        captionText: 'stall tarsier head swivel reveal 9999 paid',
        onScreenCaption: 'stall tarsier head swivel reveal 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch103QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch103QualityForRun(run,
        { tarsier: 'junk', ayeaye: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch103QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch103QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch103QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('clearance words, getter-safe and bounded inputs block fail-closed', () => {
    // Clearance claim the stake never made.
    expect(planTarsierHeadSwivelReveal({
      ...TARSIER, captionText: 'stall tarsier head swivel reveal licensed 5000 paid',
      onScreenCaption: 'stall tarsier head swivel reveal licensed 5000 paid',
    }).verdict).toBe('block');
    expect(planAyeayeFingerTapReveal({
      ...AYEAYE, captionText: 'stall ayeaye finger tap cleared 5000',
      onScreenCaption: 'stall ayeaye finger tap cleared 5000',
    }).verdict).toBe('block');
    // Throwing getters never escape as throws.
    const evil = { ...TARSIER };
    Object.defineProperty(evil, 'captionText', { get() { throw new Error('boom'); } });
    expect(planTarsierHeadSwivelReveal(evil).verdict).toBe('block');
    const evilRun = {};
    Object.defineProperty(evilRun, 'buyerDetail', { get() { throw new Error('boom'); } });
    expect(planBatch103QualityForRun(evilRun, CTX).sections
      .every((x) => x.verdict === 'block')).toBe(true);
    const evilCtx = { tarsier: evil };
    expect(planBatch103QualityForRun(RUN, evilCtx).sections[0].verdict).toBe('block');
    const evilPlan = {};
    Object.defineProperty(evilPlan, 'approvalEffect', { get() { throw new Error('boom'); } });
    expect(batch103QualityAdvisoryLines(evilPlan)[0]).toContain('block');
    // Bounded inputs: oversized text / field count block.
    expect(planTarsierHeadSwivelReveal({
      ...TARSIER, buyerDetail: 'stall '.repeat(120),
    }).verdict).toBe('block');
    expect(planTarsierHeadSwivelReveal({
      ...TARSIER, captionText: 'stall tarsier head swivel reveal ' + 'x'.repeat(200),
      onScreenCaption: 'stall tarsier head swivel reveal ' + 'x'.repeat(200),
    }).verdict).toBe('block');
    const wide: Record<string, unknown> = { ...TARSIER };
    for (let i = 0; i < 80; i++) wide[`extra${i}`] = i;
    expect(planTarsierHeadSwivelReveal(wide).verdict).toBe('block');
  });
  test('batch103 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch103Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch103QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch103QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    expect(wiring).toContain('batch103QualityAdvisoryLines');
    expect(wiring).toContain('none_advisory_only');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch103QualityForRun');
    expect(server).toContain('batch102, batch103, batch104, batch105, batch106, batch107, batch108, batch109, batch110, batch111, batch112, batch113, batch114, batch115, batch116, batch117, batch118, batch119, batch120, batch121, batch122, batch123, batch124 })');
  });
});
