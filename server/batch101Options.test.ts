// Batch 101 — four quality options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// Wired additively into server.ts quality-plan (batch101 field);
// wiring assertions below cover the advisory adapter + server pin.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH101_QUALITY_SPECS,
  planKiwiProbePeckReveal,
  planAxolotlGillFanReveal,
  planQuetzalTailStreamerReveal,
  planBinturongTailCurlReveal,
} from './batch101Options';
import {
  batch101QualityAdvisoryLines,
  planBatch101QualityForRun,
} from './batch101QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const AXOLOTL = {
  buyerDetail: STAKE,
  captionText: 'stall axolotl gill fan reveal, rent 5000 paid',
  onScreenCaption: 'stall axolotl gill fan reveal, rent 5000 paid',
  axolotlGillFanReveals: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, axolotlSource: 'creator_owned',
};
const QUETZAL = {
  buyerDetail: STAKE,
  captionText: 'stall quetzal tail streamer showing',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  quetzalTailStreamerReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, quetzalSource: 'creator_owned',
};
const BINTURONG = {
  buyerDetail: STAKE,
  captionText: 'stall binturong tail curl showing',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  binturongTailCurlReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, binturongSource: 'creator_owned',
};
const KIWI = {
  buyerDetail: STAKE,
  captionText: 'stall kiwi probe peck, rent 5000 paid',
  onScreenCaption: 'stall kiwi probe peck, rent 5000 paid',
  kiwiProbePeckReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, kiwiSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  axolotl: AXOLOTL, quetzal: QUETZAL, binturong: BINTURONG, kiwi: KIWI,
};

describe('batch101 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH101_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'axolotl-gill-fan-reveal', 'quetzal-tail-streamer-reveal',
      'binturong-tail-curl-reveal', 'kiwi-probe-peck-reveal',
    ]);
    expect(BATCH101_QUALITY_SPECS.map((s) => s.driver)).toEqual([
      'hook/creator material', 'retention/sound-off',
      'hook/saveability', 'originality/retention',
    ]);
    expect(BATCH101_QUALITY_SPECS.map((s) => s.liveQuotaLanes)).toEqual([
      ['critique'], ['generation', 'critique'], ['critique'], ['critique'],
    ]);
    for (const s of BATCH101_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch101 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planAxolotlGillFanReveal(AXOLOTL);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall axolotl gill fan reveal, rent 5000 paid');
    const b = planQuetzalTailStreamerReveal(QUETZAL);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall quetzal tail streamer showing');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['generation', 'critique']);
    const c = planBinturongTailCurlReveal(BINTURONG);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall binturong tail curl showing');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planKiwiProbePeckReveal(KIWI);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall kiwi probe peck, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planAxolotlGillFanReveal({ ...AXOLOTL, axolotlSource: 'stock' }).verdict)
      .toBe('block');
    const r = planKiwiProbePeckReveal({
      ...KIWI, kiwiSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planQuetzalTailStreamerReveal({
      ...QUETZAL, quetzalSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planBinturongTailCurlReveal({ ...BINTURONG, binturongSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch101 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planAxolotlGillFanReveal({ ...AXOLOTL, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planAxolotlGillFanReveal({
      ...AXOLOTL, captionText: 'stall axolotl gill fan reveal 9999 paid',
      onScreenCaption: 'stall axolotl gill fan reveal 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planQuetzalTailStreamerReveal({
      ...QUETZAL, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planKiwiProbePeckReveal({
      ...KIWI, captionText: 'stall kiwi probe peck ９９９９ paid',
      onScreenCaption: 'stall kiwi probe peck ９９９９ paid',
    }).verdict).toBe('block');
    // Osmanya + mathematical-bold figures not in buyerDetail.
    expect(planQuetzalTailStreamerReveal({
      ...QUETZAL, payoffLine: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
      onScreenCaption: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
    }).verdict).toBe('block');
    expect(planKiwiProbePeckReveal({
      ...KIWI, captionText: 'stall kiwi probe peck \u{1d7eb}\u{1d7eb} paid',
      onScreenCaption: 'stall kiwi probe peck \u{1d7eb}\u{1d7eb} paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planBinturongTailCurlReveal({
      ...BINTURONG, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planQuetzalTailStreamerReveal({
      ...QUETZAL, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planAxolotlGillFanReveal({ ...AXOLOTL, onScreenCaption: 'stall axolotl gill fan reveal' }).verdict).toBe('block');
    expect(planAxolotlGillFanReveal({ ...AXOLOTL, axolotlGillFanReveals: 3 }).verdict).toBe('block');
    expect(planAxolotlGillFanReveal({ ...AXOLOTL, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planAxolotlGillFanReveal({ ...AXOLOTL, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planAxolotlGillFanReveal({ ...AXOLOTL, addressVisible: undefined }).verdict).toBe('block');
    expect(planAxolotlGillFanReveal({ ...AXOLOTL, facesVisible: undefined }).verdict).toBe('block');
    expect(planAxolotlGillFanReveal({ ...AXOLOTL, numberPlateVisible: true }).verdict).toBe('block');
    expect(planQuetzalTailStreamerReveal({ ...QUETZAL, quetzalTailStreamerReveals: 2 }).verdict).toBe('block');
    expect(planQuetzalTailStreamerReveal({ ...QUETZAL, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planQuetzalTailStreamerReveal({ ...QUETZAL, facesVisible: undefined }).verdict).toBe('block');
    expect(planQuetzalTailStreamerReveal({ ...QUETZAL, numberPlateVisible: true }).verdict).toBe('block');
    expect(planQuetzalTailStreamerReveal({ ...QUETZAL, addressVisible: undefined }).verdict).toBe('block');
    expect(planQuetzalTailStreamerReveal({ ...QUETZAL, payoffLine: QUETZAL.captionText, onScreenCaption: QUETZAL.captionText }).verdict).toBe('block');
    expect(planBinturongTailCurlReveal({ ...BINTURONG, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planBinturongTailCurlReveal({ ...BINTURONG, facesVisible: undefined }).verdict).toBe('block');
    expect(planBinturongTailCurlReveal({ ...BINTURONG, numberPlateVisible: true }).verdict).toBe('block');
    expect(planBinturongTailCurlReveal({ ...BINTURONG, addressVisible: undefined }).verdict).toBe('block');
    expect(planBinturongTailCurlReveal({ ...BINTURONG, binturongTailCurlReveals: 2 }).verdict).toBe('block');
    expect(planBinturongTailCurlReveal({ ...BINTURONG, payoffLine: BINTURONG.captionText, onScreenCaption: BINTURONG.captionText }).verdict).toBe('block');
    expect(planKiwiProbePeckReveal({ ...KIWI, kiwiProbePeckReveals: 2 }).verdict).toBe('block');
    expect(planKiwiProbePeckReveal({ ...KIWI, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planKiwiProbePeckReveal({ ...KIWI, addressVisible: true }).verdict).toBe('block');
    expect(planKiwiProbePeckReveal({ ...KIWI, numberPlateVisible: true }).verdict).toBe('block');
    expect(planKiwiProbePeckReveal({ ...KIWI, facesVisible: undefined }).verdict).toBe('block');
    expect(planKiwiProbePeckReveal({ ...KIWI, takes: 3 }).verdict).toBe('block');
    expect(planKiwiProbePeckReveal({ ...KIWI, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planAxolotlGillFanReveal({
      ...AXOLOTL, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planKiwiProbePeckReveal({
      ...KIWI, buyerDetail: 'stall kiwi probe peck rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Spelled-out phone sequence in buyerDetail blocks.
    expect(planKiwiProbePeckReveal({
      ...KIWI,
      buyerDetail: 'stall kiwi probe peck rent 5000 paid nine eight seven six five four',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planAxolotlGillFanReveal({
      ...AXOLOTL, captionText: '[stall axolotl gill fan reveal]',
      onScreenCaption: '[stall axolotl gill fan reveal]',
    }).verdict).toBe('block');
    expect(planKiwiProbePeckReveal({
      ...KIWI, captionText: 'stall\u200b kiwi probe peck, rent 5000 paid',
      onScreenCaption: 'stall\u200b kiwi probe peck, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planAxolotlGillFanReveal(bad).verdict).toBe('block');
      expect(planQuetzalTailStreamerReveal(bad).verdict).toBe('block');
      expect(planBinturongTailCurlReveal(bad).verdict).toBe('block');
      expect(planKiwiProbePeckReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch101 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch101QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'axolotl_gill_fan_reveal', 'quetzal_tail_streamer_reveal',
      'binturong_tail_curl_reveal', 'kiwi_probe_peck_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch101QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch101 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch101QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch101QualityForRun(RUN, {
      ...CTX,
      axolotl: {
        ...AXOLOTL, buyerDetail: 'stall axolotl gill fan reveal 9999 paid',
        captionText: 'stall axolotl gill fan reveal 9999 paid',
        onScreenCaption: 'stall axolotl gill fan reveal 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch101QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch101QualityForRun(run,
        { axolotl: 'junk', kiwi: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch101QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch101QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch101QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('clearance words, getter-safe and bounded inputs block fail-closed', () => {
    // Clearance claim the stake never made.
    expect(planAxolotlGillFanReveal({
      ...AXOLOTL, captionText: 'stall axolotl gill fan reveal licensed 5000 paid',
      onScreenCaption: 'stall axolotl gill fan reveal licensed 5000 paid',
    }).verdict).toBe('block');
    expect(planKiwiProbePeckReveal({
      ...KIWI, captionText: 'stall kiwi probe peck cleared 5000',
      onScreenCaption: 'stall kiwi probe peck cleared 5000',
    }).verdict).toBe('block');
    // Throwing getters never escape as throws.
    const evil = { ...AXOLOTL };
    Object.defineProperty(evil, 'captionText', { get() { throw new Error('boom'); } });
    expect(planAxolotlGillFanReveal(evil).verdict).toBe('block');
    const evilRun = {};
    Object.defineProperty(evilRun, 'buyerDetail', { get() { throw new Error('boom'); } });
    expect(planBatch101QualityForRun(evilRun, CTX).sections
      .every((x) => x.verdict === 'block')).toBe(true);
    const evilCtx = { axolotl: evil };
    expect(planBatch101QualityForRun(RUN, evilCtx).sections[0].verdict).toBe('block');
    const evilPlan = {};
    Object.defineProperty(evilPlan, 'approvalEffect', { get() { throw new Error('boom'); } });
    expect(batch101QualityAdvisoryLines(evilPlan)[0]).toContain('block');
    // Bounded inputs: oversized text / field count block.
    expect(planAxolotlGillFanReveal({
      ...AXOLOTL, buyerDetail: 'stall '.repeat(120),
    }).verdict).toBe('block');
    expect(planAxolotlGillFanReveal({
      ...AXOLOTL, captionText: 'stall axolotl gill fan reveal ' + 'x'.repeat(200),
      onScreenCaption: 'stall axolotl gill fan reveal ' + 'x'.repeat(200),
    }).verdict).toBe('block');
    const wide: Record<string, unknown> = { ...AXOLOTL };
    for (let i = 0; i < 80; i++) wide[`extra${i}`] = i;
    expect(planAxolotlGillFanReveal(wide).verdict).toBe('block');
  });
  test('batch101 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch101Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch101QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch101QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    expect(wiring).toContain('batch101QualityAdvisoryLines');
    expect(wiring).toContain('none_advisory_only');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch101QualityForRun');
    expect(server).toContain('batch100, batch101, batch102, batch103, batch104, batch105, batch106, batch107, batch108, batch109, batch110, batch111, batch112, batch113, batch114, batch115, batch116, batch117, batch118, batch119, batch120, batch121, batch122, batch123, batch124 })');
  });
});
