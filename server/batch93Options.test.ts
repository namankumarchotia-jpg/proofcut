// Batch 93 — four quality options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// Not wired into server.ts here (local only); wiring assertions
// below cover the advisory adapter directly.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH93_QUALITY_SPECS,
  planAardvarkSnoutSniffReveal,
  planMeerkatSentryScanReveal,
  planCaracalEarTuftReveal,
  planBinturongTailGripReveal,
} from './batch93Options';
import {
  batch93QualityAdvisoryLines,
  planBatch93QualityForRun,
} from './batch93QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const MEERKAT = {
  buyerDetail: STAKE,
  captionText: 'stall meerkat sentry scan reveal, rent 5000 paid',
  onScreenCaption: 'stall meerkat sentry scan reveal, rent 5000 paid',
  meerkatSentryScanReveals: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, meerkatSource: 'creator_owned',
};
const CARACAL = {
  buyerDetail: STAKE,
  captionText: 'stall caracal ear tuft showing',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  caracalEarTuftReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, caracalSource: 'creator_owned',
};
const BINTURONG = {
  buyerDetail: STAKE,
  captionText: 'stall binturong tail grip showing',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  binturongTailGripReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, binturongSource: 'creator_owned',
};
const AARDVARK = {
  buyerDetail: STAKE,
  captionText: 'stall aardvark snout sniff, rent 5000 paid',
  onScreenCaption: 'stall aardvark snout sniff, rent 5000 paid',
  aardvarkSnoutSniffs: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, aardvarkSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  meerkat: MEERKAT, caracal: CARACAL, binturong: BINTURONG, aardvark: AARDVARK,
};

describe('batch93 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH93_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'meerkat-sentry-scan-reveal', 'caracal-ear-tuft-reveal',
      'binturong-tail-grip-reveal', 'aardvark-snout-sniff-reveal',
    ]);
    expect(BATCH93_QUALITY_SPECS.map((s) => s.driver)).toEqual([
      'hook/creator material', 'retention/sound-off',
      'hook/saveability', 'originality/retention',
    ]);
    expect(BATCH93_QUALITY_SPECS.map((s) => s.liveQuotaLanes)).toEqual([
      ['critique'], ['generation', 'critique'], ['critique'], ['critique'],
    ]);
    for (const s of BATCH93_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch93 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planMeerkatSentryScanReveal(MEERKAT);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall meerkat sentry scan reveal, rent 5000 paid');
    const b = planCaracalEarTuftReveal(CARACAL);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall caracal ear tuft showing');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['generation', 'critique']);
    const c = planBinturongTailGripReveal(BINTURONG);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall binturong tail grip showing');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planAardvarkSnoutSniffReveal(AARDVARK);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall aardvark snout sniff, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planMeerkatSentryScanReveal({ ...MEERKAT, meerkatSource: 'stock' }).verdict)
      .toBe('block');
    const r = planAardvarkSnoutSniffReveal({
      ...AARDVARK, aardvarkSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planCaracalEarTuftReveal({
      ...CARACAL, caracalSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planBinturongTailGripReveal({ ...BINTURONG, binturongSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch93 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planMeerkatSentryScanReveal({ ...MEERKAT, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planMeerkatSentryScanReveal({
      ...MEERKAT, captionText: 'stall meerkat sentry scan reveal 9999 paid',
      onScreenCaption: 'stall meerkat sentry scan reveal 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planCaracalEarTuftReveal({
      ...CARACAL, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planAardvarkSnoutSniffReveal({
      ...AARDVARK, captionText: 'stall aardvark snout sniff ９９９９ paid',
      onScreenCaption: 'stall aardvark snout sniff ９９９９ paid',
    }).verdict).toBe('block');
    // Osmanya + mathematical-bold figures not in buyerDetail.
    expect(planCaracalEarTuftReveal({
      ...CARACAL, payoffLine: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
      onScreenCaption: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
    }).verdict).toBe('block');
    expect(planAardvarkSnoutSniffReveal({
      ...AARDVARK, captionText: 'stall aardvark snout sniff \u{1d7eb}\u{1d7eb} paid',
      onScreenCaption: 'stall aardvark snout sniff \u{1d7eb}\u{1d7eb} paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planBinturongTailGripReveal({
      ...BINTURONG, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planCaracalEarTuftReveal({
      ...CARACAL, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planMeerkatSentryScanReveal({ ...MEERKAT, onScreenCaption: 'stall meerkat sentry scan reveal' }).verdict).toBe('block');
    expect(planMeerkatSentryScanReveal({ ...MEERKAT, meerkatSentryScanReveals: 3 }).verdict).toBe('block');
    expect(planMeerkatSentryScanReveal({ ...MEERKAT, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planMeerkatSentryScanReveal({ ...MEERKAT, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planMeerkatSentryScanReveal({ ...MEERKAT, addressVisible: undefined }).verdict).toBe('block');
    expect(planMeerkatSentryScanReveal({ ...MEERKAT, facesVisible: undefined }).verdict).toBe('block');
    expect(planMeerkatSentryScanReveal({ ...MEERKAT, numberPlateVisible: true }).verdict).toBe('block');
    expect(planCaracalEarTuftReveal({ ...CARACAL, caracalEarTuftReveals: 2 }).verdict).toBe('block');
    expect(planCaracalEarTuftReveal({ ...CARACAL, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planCaracalEarTuftReveal({ ...CARACAL, facesVisible: undefined }).verdict).toBe('block');
    expect(planCaracalEarTuftReveal({ ...CARACAL, numberPlateVisible: true }).verdict).toBe('block');
    expect(planCaracalEarTuftReveal({ ...CARACAL, addressVisible: undefined }).verdict).toBe('block');
    expect(planCaracalEarTuftReveal({ ...CARACAL, payoffLine: CARACAL.captionText, onScreenCaption: CARACAL.captionText }).verdict).toBe('block');
    expect(planBinturongTailGripReveal({ ...BINTURONG, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planBinturongTailGripReveal({ ...BINTURONG, facesVisible: undefined }).verdict).toBe('block');
    expect(planBinturongTailGripReveal({ ...BINTURONG, numberPlateVisible: true }).verdict).toBe('block');
    expect(planBinturongTailGripReveal({ ...BINTURONG, addressVisible: undefined }).verdict).toBe('block');
    expect(planBinturongTailGripReveal({ ...BINTURONG, binturongTailGripReveals: 2 }).verdict).toBe('block');
    expect(planBinturongTailGripReveal({ ...BINTURONG, payoffLine: BINTURONG.captionText, onScreenCaption: BINTURONG.captionText }).verdict).toBe('block');
    expect(planAardvarkSnoutSniffReveal({ ...AARDVARK, aardvarkSnoutSniffs: 2 }).verdict).toBe('block');
    expect(planAardvarkSnoutSniffReveal({ ...AARDVARK, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planAardvarkSnoutSniffReveal({ ...AARDVARK, addressVisible: true }).verdict).toBe('block');
    expect(planAardvarkSnoutSniffReveal({ ...AARDVARK, numberPlateVisible: true }).verdict).toBe('block');
    expect(planAardvarkSnoutSniffReveal({ ...AARDVARK, facesVisible: undefined }).verdict).toBe('block');
    expect(planAardvarkSnoutSniffReveal({ ...AARDVARK, takes: 3 }).verdict).toBe('block');
    expect(planAardvarkSnoutSniffReveal({ ...AARDVARK, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planMeerkatSentryScanReveal({
      ...MEERKAT, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planAardvarkSnoutSniffReveal({
      ...AARDVARK, buyerDetail: 'stall aardvark snout sniff rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Spelled-out phone sequence in buyerDetail blocks.
    expect(planAardvarkSnoutSniffReveal({
      ...AARDVARK,
      buyerDetail: 'stall aardvark snout sniff rent 5000 paid nine eight seven six five four',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planMeerkatSentryScanReveal({
      ...MEERKAT, captionText: '[stall meerkat sentry scan reveal]',
      onScreenCaption: '[stall meerkat sentry scan reveal]',
    }).verdict).toBe('block');
    expect(planAardvarkSnoutSniffReveal({
      ...AARDVARK, captionText: 'stall\u200b aardvark snout sniff, rent 5000 paid',
      onScreenCaption: 'stall\u200b aardvark snout sniff, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planMeerkatSentryScanReveal(bad).verdict).toBe('block');
      expect(planCaracalEarTuftReveal(bad).verdict).toBe('block');
      expect(planBinturongTailGripReveal(bad).verdict).toBe('block');
      expect(planAardvarkSnoutSniffReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch93 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch93QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'meerkat_sentry_scan_reveal', 'caracal_ear_tuft_reveal',
      'binturong_tail_grip_reveal', 'aardvark_snout_sniff_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch93QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch93 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch93QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch93QualityForRun(RUN, {
      ...CTX,
      meerkat: {
        ...MEERKAT, buyerDetail: 'stall meerkat sentry scan reveal 9999 paid',
        captionText: 'stall meerkat sentry scan reveal 9999 paid',
        onScreenCaption: 'stall meerkat sentry scan reveal 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch93QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch93QualityForRun(run,
        { meerkat: 'junk', aardvark: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch93QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch93QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch93QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('clearance words, getter-safe and bounded inputs block fail-closed', () => {
    // Clearance claim the stake never made.
    expect(planMeerkatSentryScanReveal({
      ...MEERKAT, captionText: 'stall meerkat sentry scan reveal licensed 5000 paid',
      onScreenCaption: 'stall meerkat sentry scan reveal licensed 5000 paid',
    }).verdict).toBe('block');
    expect(planAardvarkSnoutSniffReveal({
      ...AARDVARK, captionText: 'stall aardvark snout sniff cleared 5000',
      onScreenCaption: 'stall aardvark snout sniff cleared 5000',
    }).verdict).toBe('block');
    // Throwing getters never escape as throws.
    const evil = { ...MEERKAT };
    Object.defineProperty(evil, 'captionText', { get() { throw new Error('boom'); } });
    expect(planMeerkatSentryScanReveal(evil).verdict).toBe('block');
    const evilRun = {};
    Object.defineProperty(evilRun, 'buyerDetail', { get() { throw new Error('boom'); } });
    expect(planBatch93QualityForRun(evilRun, CTX).sections
      .every((x) => x.verdict === 'block')).toBe(true);
    const evilCtx = { meerkat: evil };
    expect(planBatch93QualityForRun(RUN, evilCtx).sections[0].verdict).toBe('block');
    const evilPlan = {};
    Object.defineProperty(evilPlan, 'approvalEffect', { get() { throw new Error('boom'); } });
    expect(batch93QualityAdvisoryLines(evilPlan)[0]).toContain('block');
    // Bounded inputs: oversized text / field count block.
    expect(planMeerkatSentryScanReveal({
      ...MEERKAT, buyerDetail: 'stall '.repeat(120),
    }).verdict).toBe('block');
    expect(planMeerkatSentryScanReveal({
      ...MEERKAT, captionText: 'stall meerkat sentry scan reveal ' + 'x'.repeat(200),
      onScreenCaption: 'stall meerkat sentry scan reveal ' + 'x'.repeat(200),
    }).verdict).toBe('block');
    const wide: Record<string, unknown> = { ...MEERKAT };
    for (let i = 0; i < 80; i++) wide[`extra${i}`] = i;
    expect(planMeerkatSentryScanReveal(wide).verdict).toBe('block');
  });
  test('batch93 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch93Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch93QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch93QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    expect(wiring).toContain('batch93QualityAdvisoryLines');
    expect(wiring).toContain('none_advisory_only');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch93QualityForRun');
    expect(server).toContain('batch92, batch93, batch94, batch95, batch96, batch97, batch98, batch99, batch100, batch101, batch102, batch103, batch104, batch105, batch106, batch107, batch108, batch109, batch110, batch111, batch112, batch113, batch114, batch115, batch116, batch117, batch118, batch119, batch120, batch121, batch122, batch123, batch124 })');
  });
});
