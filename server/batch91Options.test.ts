// Batch 91 — four batch90 hunt options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// Not wired into server.ts here (local only); wiring assertions
// below cover the advisory adapter directly.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH91_QUALITY_SPECS,
  planServalEarSwivelReveal,
  planTarsierEyeShineReveal,
  planOcelotSpotPatternReveal,
  planKinkajouTailCurlReveal,
} from './batch91Options';
import {
  batch91QualityAdvisoryLines,
  planBatch91QualityForRun,
} from './batch91QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const TARSIER = {
  buyerDetail: STAKE,
  captionText: 'stall tarsier eye shine reveal, rent 5000 paid',
  onScreenCaption: 'stall tarsier eye shine reveal, rent 5000 paid',
  tarsierEyeShineReveals: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, tarsierSource: 'creator_owned',
};
const OCELOT = {
  buyerDetail: STAKE,
  captionText: 'stall ocelot spot pattern showing',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  ocelotSpotPatternReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, ocelotSource: 'creator_owned',
};
const KINKAJOU = {
  buyerDetail: STAKE,
  captionText: 'stall kinkajou tail curl showing',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  kinkajouTailCurlReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, kinkajouSource: 'creator_owned',
};
const SERVAL = {
  buyerDetail: STAKE,
  captionText: 'stall serval ear swivel, rent 5000 paid',
  onScreenCaption: 'stall serval ear swivel, rent 5000 paid',
  servalEarSwivels: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, servalSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  tarsier: TARSIER, ocelot: OCELOT, kinkajou: KINKAJOU, serval: SERVAL,
};

describe('batch91 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH91_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'tarsier-eye-shine-reveal', 'ocelot-spot-pattern-reveal',
      'kinkajou-tail-curl-reveal', 'serval-ear-swivel-reveal',
    ]);
    expect(BATCH91_QUALITY_SPECS.map((s) => s.driver)).toEqual([
      'hook/creator material', 'retention/sound-off',
      'hook/saveability', 'originality/retention',
    ]);
    expect(BATCH91_QUALITY_SPECS.map((s) => s.liveQuotaLanes)).toEqual([
      ['critique'], ['generation', 'critique'], ['critique'], ['critique'],
    ]);
    for (const s of BATCH91_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch91 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planTarsierEyeShineReveal(TARSIER);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall tarsier eye shine reveal, rent 5000 paid');
    const b = planOcelotSpotPatternReveal(OCELOT);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall ocelot spot pattern showing');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['generation', 'critique']);
    const c = planKinkajouTailCurlReveal(KINKAJOU);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall kinkajou tail curl showing');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planServalEarSwivelReveal(SERVAL);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall serval ear swivel, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planTarsierEyeShineReveal({ ...TARSIER, tarsierSource: 'stock' }).verdict)
      .toBe('block');
    const r = planServalEarSwivelReveal({
      ...SERVAL, servalSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planOcelotSpotPatternReveal({
      ...OCELOT, ocelotSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planKinkajouTailCurlReveal({ ...KINKAJOU, kinkajouSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch91 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planTarsierEyeShineReveal({ ...TARSIER, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planTarsierEyeShineReveal({
      ...TARSIER, captionText: 'stall tarsier eye shine reveal 9999 paid',
      onScreenCaption: 'stall tarsier eye shine reveal 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planOcelotSpotPatternReveal({
      ...OCELOT, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planServalEarSwivelReveal({
      ...SERVAL, captionText: 'stall serval ear swivel ９９９９ paid',
      onScreenCaption: 'stall serval ear swivel ９９９９ paid',
    }).verdict).toBe('block');
    // Osmanya + mathematical-bold figures not in buyerDetail.
    expect(planOcelotSpotPatternReveal({
      ...OCELOT, payoffLine: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
      onScreenCaption: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
    }).verdict).toBe('block');
    expect(planServalEarSwivelReveal({
      ...SERVAL, captionText: 'stall serval ear swivel \u{1d7eb}\u{1d7eb} paid',
      onScreenCaption: 'stall serval ear swivel \u{1d7eb}\u{1d7eb} paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planKinkajouTailCurlReveal({
      ...KINKAJOU, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planOcelotSpotPatternReveal({
      ...OCELOT, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planTarsierEyeShineReveal({ ...TARSIER, onScreenCaption: 'stall tarsier eye shine reveal' }).verdict).toBe('block');
    expect(planTarsierEyeShineReveal({ ...TARSIER, tarsierEyeShineReveals: 3 }).verdict).toBe('block');
    expect(planTarsierEyeShineReveal({ ...TARSIER, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planTarsierEyeShineReveal({ ...TARSIER, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planTarsierEyeShineReveal({ ...TARSIER, addressVisible: undefined }).verdict).toBe('block');
    expect(planTarsierEyeShineReveal({ ...TARSIER, facesVisible: undefined }).verdict).toBe('block');
    expect(planTarsierEyeShineReveal({ ...TARSIER, numberPlateVisible: true }).verdict).toBe('block');
    expect(planOcelotSpotPatternReveal({ ...OCELOT, ocelotSpotPatternReveals: 2 }).verdict).toBe('block');
    expect(planOcelotSpotPatternReveal({ ...OCELOT, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planOcelotSpotPatternReveal({ ...OCELOT, facesVisible: undefined }).verdict).toBe('block');
    expect(planOcelotSpotPatternReveal({ ...OCELOT, numberPlateVisible: true }).verdict).toBe('block');
    expect(planOcelotSpotPatternReveal({ ...OCELOT, addressVisible: undefined }).verdict).toBe('block');
    expect(planOcelotSpotPatternReveal({ ...OCELOT, payoffLine: OCELOT.captionText, onScreenCaption: OCELOT.captionText }).verdict).toBe('block');
    expect(planKinkajouTailCurlReveal({ ...KINKAJOU, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planKinkajouTailCurlReveal({ ...KINKAJOU, facesVisible: undefined }).verdict).toBe('block');
    expect(planKinkajouTailCurlReveal({ ...KINKAJOU, numberPlateVisible: true }).verdict).toBe('block');
    expect(planKinkajouTailCurlReveal({ ...KINKAJOU, addressVisible: undefined }).verdict).toBe('block');
    expect(planKinkajouTailCurlReveal({ ...KINKAJOU, kinkajouTailCurlReveals: 2 }).verdict).toBe('block');
    expect(planKinkajouTailCurlReveal({ ...KINKAJOU, payoffLine: KINKAJOU.captionText, onScreenCaption: KINKAJOU.captionText }).verdict).toBe('block');
    expect(planServalEarSwivelReveal({ ...SERVAL, servalEarSwivels: 2 }).verdict).toBe('block');
    expect(planServalEarSwivelReveal({ ...SERVAL, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planServalEarSwivelReveal({ ...SERVAL, addressVisible: true }).verdict).toBe('block');
    expect(planServalEarSwivelReveal({ ...SERVAL, numberPlateVisible: true }).verdict).toBe('block');
    expect(planServalEarSwivelReveal({ ...SERVAL, facesVisible: undefined }).verdict).toBe('block');
    expect(planServalEarSwivelReveal({ ...SERVAL, takes: 3 }).verdict).toBe('block');
    expect(planServalEarSwivelReveal({ ...SERVAL, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planTarsierEyeShineReveal({
      ...TARSIER, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planServalEarSwivelReveal({
      ...SERVAL, buyerDetail: 'stall serval ear swivel rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Spelled-out phone sequence in buyerDetail blocks.
    expect(planServalEarSwivelReveal({
      ...SERVAL,
      buyerDetail: 'stall serval ear swivel rent 5000 paid nine eight seven six five four',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planTarsierEyeShineReveal({
      ...TARSIER, captionText: '[stall tarsier eye shine reveal]',
      onScreenCaption: '[stall tarsier eye shine reveal]',
    }).verdict).toBe('block');
    expect(planServalEarSwivelReveal({
      ...SERVAL, captionText: 'stall\u200b serval ear swivel, rent 5000 paid',
      onScreenCaption: 'stall\u200b serval ear swivel, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planTarsierEyeShineReveal(bad).verdict).toBe('block');
      expect(planOcelotSpotPatternReveal(bad).verdict).toBe('block');
      expect(planKinkajouTailCurlReveal(bad).verdict).toBe('block');
      expect(planServalEarSwivelReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch91 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch91QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'tarsier_eye_shine_reveal', 'ocelot_spot_pattern_reveal',
      'kinkajou_tail_curl_reveal', 'serval_ear_swivel_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch91QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch91 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch91QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch91QualityForRun(RUN, {
      ...CTX,
      tarsier: {
        ...TARSIER, buyerDetail: 'stall tarsier eye shine reveal 9999 paid',
        captionText: 'stall tarsier eye shine reveal 9999 paid',
        onScreenCaption: 'stall tarsier eye shine reveal 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch91QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch91QualityForRun(run,
        { tarsier: 'junk', serval: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch91QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch91QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch91QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('clearance words, getter-safe and bounded inputs block fail-closed', () => {
    // Clearance claim the stake never made.
    expect(planTarsierEyeShineReveal({
      ...TARSIER, captionText: 'stall tarsier eye shine reveal licensed 5000 paid',
      onScreenCaption: 'stall tarsier eye shine reveal licensed 5000 paid',
    }).verdict).toBe('block');
    expect(planServalEarSwivelReveal({
      ...SERVAL, captionText: 'stall serval ear swivel cleared 5000',
      onScreenCaption: 'stall serval ear swivel cleared 5000',
    }).verdict).toBe('block');
    // Throwing getters never escape as throws.
    const evil = { ...TARSIER };
    Object.defineProperty(evil, 'captionText', { get() { throw new Error('boom'); } });
    expect(planTarsierEyeShineReveal(evil).verdict).toBe('block');
    const evilRun = {};
    Object.defineProperty(evilRun, 'buyerDetail', { get() { throw new Error('boom'); } });
    expect(planBatch91QualityForRun(evilRun, CTX).sections
      .every((x) => x.verdict === 'block')).toBe(true);
    const evilCtx = { tarsier: evil };
    expect(planBatch91QualityForRun(RUN, evilCtx).sections[0].verdict).toBe('block');
    const evilPlan = {};
    Object.defineProperty(evilPlan, 'approvalEffect', { get() { throw new Error('boom'); } });
    expect(batch91QualityAdvisoryLines(evilPlan)[0]).toContain('block');
    // Bounded inputs: oversized text / field count block.
    expect(planTarsierEyeShineReveal({
      ...TARSIER, buyerDetail: 'stall '.repeat(120),
    }).verdict).toBe('block');
    expect(planTarsierEyeShineReveal({
      ...TARSIER, captionText: 'stall tarsier eye shine reveal ' + 'x'.repeat(200),
      onScreenCaption: 'stall tarsier eye shine reveal ' + 'x'.repeat(200),
    }).verdict).toBe('block');
    const wide: Record<string, unknown> = { ...TARSIER };
    for (let i = 0; i < 80; i++) wide[`extra${i}`] = i;
    expect(planTarsierEyeShineReveal(wide).verdict).toBe('block');
  });
  test('batch91 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch91Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch91QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch91QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    expect(wiring).toContain('batch91QualityAdvisoryLines');
    expect(wiring).toContain('none_advisory_only');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch91QualityForRun');
    expect(server).toContain('batch90, batch91, batch92, batch93, batch94, batch95, batch96, batch97, batch98, batch99, batch100, batch101, batch102, batch103, batch104, batch105, batch106, batch107, batch108, batch109, batch110, batch111, batch112, batch113, batch114, batch115, batch116, batch117, batch118, batch119, batch120, batch121, batch122, batch123, batch124 })');
  });
});
