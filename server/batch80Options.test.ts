// Batch 80 — four batch79 hunt options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// Not wired into server.ts here (local only); wiring assertions
// below cover the advisory adapter directly.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH80_QUALITY_SPECS,
  planCanyonEchoDuskReveal,
  planKelpForestSwayReveal,
  planSaltFlatMirageReveal,
  planGlacierMeltStreamReveal,
} from './batch80Options';
import {
  batch80QualityAdvisoryLines,
  planBatch80QualityForRun,
} from './batch80QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const KELP = {
  buyerDetail: STAKE,
  captionText: 'stall kelp forest sway, rent 5000 paid',
  onScreenCaption: 'stall kelp forest sway, rent 5000 paid',
  kelpForestSways: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, kelpSource: 'creator_owned',
};
const SALTFLAT = {
  buyerDetail: STAKE,
  captionText: 'stall salt flat mirage showing',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  saltFlatMirages: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, saltFlatSource: 'creator_owned',
};
const GLACIER = {
  buyerDetail: STAKE,
  captionText: 'stall glacier melt showing',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  glacierMeltStreams: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, glacierSource: 'creator_owned',
};
const CANYON = {
  buyerDetail: STAKE,
  captionText: 'stall canyon echo, rent 5000 paid',
  onScreenCaption: 'stall canyon echo, rent 5000 paid',
  canyonEchoDusks: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, canyonSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  kelp: KELP, saltflat: SALTFLAT, glacier: GLACIER, canyon: CANYON,
};

describe('batch80 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH80_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'kelp-forest-sway-reveal', 'salt-flat-mirage-reveal',
      'glacier-melt-stream-reveal', 'canyon-echo-dusk-reveal',
    ]);
    for (const s of BATCH80_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch80 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planKelpForestSwayReveal(KELP);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall kelp forest sway, rent 5000 paid');
    const b = planSaltFlatMirageReveal(SALTFLAT);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall salt flat mirage showing');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['stt', 'critique']);
    const c = planGlacierMeltStreamReveal(GLACIER);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall glacier melt showing');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planCanyonEchoDuskReveal(CANYON);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall canyon echo, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planKelpForestSwayReveal({ ...KELP, kelpSource: 'stock' }).verdict)
      .toBe('block');
    const r = planCanyonEchoDuskReveal({
      ...CANYON, canyonSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planSaltFlatMirageReveal({
      ...SALTFLAT, saltFlatSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planGlacierMeltStreamReveal({ ...GLACIER, glacierSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch80 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planKelpForestSwayReveal({ ...KELP, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planKelpForestSwayReveal({
      ...KELP, captionText: 'stall kelp forest sway 9999 paid',
      onScreenCaption: 'stall kelp forest sway 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planSaltFlatMirageReveal({
      ...SALTFLAT, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planCanyonEchoDuskReveal({
      ...CANYON, captionText: 'stall canyon echo ９９９９ paid',
      onScreenCaption: 'stall canyon echo ９９９９ paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planGlacierMeltStreamReveal({
      ...GLACIER, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planSaltFlatMirageReveal({
      ...SALTFLAT, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planKelpForestSwayReveal({ ...KELP, onScreenCaption: 'stall kelp forest sway' }).verdict).toBe('block');
    expect(planKelpForestSwayReveal({ ...KELP, kelpForestSways: 3 }).verdict).toBe('block');
    expect(planKelpForestSwayReveal({ ...KELP, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planKelpForestSwayReveal({ ...KELP, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planKelpForestSwayReveal({ ...KELP, addressVisible: undefined }).verdict).toBe('block');
    expect(planKelpForestSwayReveal({ ...KELP, facesVisible: undefined }).verdict).toBe('block');
    expect(planKelpForestSwayReveal({ ...KELP, numberPlateVisible: true }).verdict).toBe('block');
    expect(planSaltFlatMirageReveal({ ...SALTFLAT, saltFlatMirages: 2 }).verdict).toBe('block');
    expect(planSaltFlatMirageReveal({ ...SALTFLAT, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planSaltFlatMirageReveal({ ...SALTFLAT, facesVisible: undefined }).verdict).toBe('block');
    expect(planSaltFlatMirageReveal({ ...SALTFLAT, numberPlateVisible: true }).verdict).toBe('block');
    expect(planSaltFlatMirageReveal({ ...SALTFLAT, addressVisible: undefined }).verdict).toBe('block');
    expect(planSaltFlatMirageReveal({ ...SALTFLAT, payoffLine: SALTFLAT.captionText, onScreenCaption: SALTFLAT.captionText }).verdict).toBe('block');
    expect(planGlacierMeltStreamReveal({ ...GLACIER, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planGlacierMeltStreamReveal({ ...GLACIER, facesVisible: undefined }).verdict).toBe('block');
    expect(planGlacierMeltStreamReveal({ ...GLACIER, numberPlateVisible: true }).verdict).toBe('block');
    expect(planGlacierMeltStreamReveal({ ...GLACIER, addressVisible: undefined }).verdict).toBe('block');
    expect(planGlacierMeltStreamReveal({ ...GLACIER, glacierMeltStreams: 2 }).verdict).toBe('block');
    expect(planGlacierMeltStreamReveal({ ...GLACIER, payoffLine: GLACIER.captionText, onScreenCaption: GLACIER.captionText }).verdict).toBe('block');
    expect(planCanyonEchoDuskReveal({ ...CANYON, canyonEchoDusks: 2 }).verdict).toBe('block');
    expect(planCanyonEchoDuskReveal({ ...CANYON, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planCanyonEchoDuskReveal({ ...CANYON, addressVisible: true }).verdict).toBe('block');
    expect(planCanyonEchoDuskReveal({ ...CANYON, numberPlateVisible: true }).verdict).toBe('block');
    expect(planCanyonEchoDuskReveal({ ...CANYON, facesVisible: undefined }).verdict).toBe('block');
    expect(planCanyonEchoDuskReveal({ ...CANYON, takes: 3 }).verdict).toBe('block');
    expect(planCanyonEchoDuskReveal({ ...CANYON, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planKelpForestSwayReveal({
      ...KELP, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planCanyonEchoDuskReveal({
      ...CANYON, buyerDetail: 'stall canyon echo rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planKelpForestSwayReveal({
      ...KELP, captionText: '[stall kelp forest sway]',
      onScreenCaption: '[stall kelp forest sway]',
    }).verdict).toBe('block');
    expect(planCanyonEchoDuskReveal({
      ...CANYON, captionText: 'stall\u200b canyon echo, rent 5000 paid',
      onScreenCaption: 'stall\u200b canyon echo, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planKelpForestSwayReveal(bad).verdict).toBe('block');
      expect(planSaltFlatMirageReveal(bad).verdict).toBe('block');
      expect(planGlacierMeltStreamReveal(bad).verdict).toBe('block');
      expect(planCanyonEchoDuskReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch80 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch80QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'kelp_forest_sway_reveal', 'salt_flat_mirage_reveal',
      'glacier_melt_stream_reveal', 'canyon_echo_dusk_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch80QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch80 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch80QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch80QualityForRun(RUN, {
      ...CTX,
      kelp: {
        ...KELP, buyerDetail: 'stall kelp forest sway 9999 paid',
        captionText: 'stall kelp forest sway 9999 paid',
        onScreenCaption: 'stall kelp forest sway 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch80QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch80QualityForRun(run,
        { kelp: 'junk', canyon: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch80QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch80QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch80QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('clearance words, getter-safe and bounded inputs block fail-closed', () => {
    // Clearance claim the stake never made.
    expect(planKelpForestSwayReveal({
      ...KELP, captionText: 'stall kelp forest sway licensed 5000 paid',
      onScreenCaption: 'stall kelp forest sway licensed 5000 paid',
    }).verdict).toBe('block');
    expect(planCanyonEchoDuskReveal({
      ...CANYON, captionText: 'stall canyon echo cleared 5000',
      onScreenCaption: 'stall canyon echo cleared 5000',
    }).verdict).toBe('block');
    // Throwing getters never escape as throws.
    const evil = { ...KELP };
    Object.defineProperty(evil, 'captionText', { get() { throw new Error('boom'); } });
    expect(planKelpForestSwayReveal(evil).verdict).toBe('block');
    const evilRun = {};
    Object.defineProperty(evilRun, 'buyerDetail', { get() { throw new Error('boom'); } });
    expect(planBatch80QualityForRun(evilRun, CTX).sections
      .every((x) => x.verdict === 'block')).toBe(true);
    const evilCtx = { kelp: evil };
    expect(planBatch80QualityForRun(RUN, evilCtx).sections[0].verdict).toBe('block');
    const evilPlan = {};
    Object.defineProperty(evilPlan, 'approvalEffect', { get() { throw new Error('boom'); } });
    expect(batch80QualityAdvisoryLines(evilPlan)[0]).toContain('block');
    // Bounded inputs: oversized text / field count block.
    expect(planKelpForestSwayReveal({
      ...KELP, buyerDetail: 'stall '.repeat(120),
    }).verdict).toBe('block');
    expect(planKelpForestSwayReveal({
      ...KELP, captionText: 'stall kelp forest sway ' + 'x'.repeat(200),
      onScreenCaption: 'stall kelp forest sway ' + 'x'.repeat(200),
    }).verdict).toBe('block');
    const wide: Record<string, unknown> = { ...KELP };
    for (let i = 0; i < 80; i++) wide[`extra${i}`] = i;
    expect(planKelpForestSwayReveal(wide).verdict).toBe('block');
  });
  test('batch80 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch80Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch80QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch80QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    expect(wiring).toContain('batch80QualityAdvisoryLines');
    expect(wiring).toContain('none_advisory_only');
  });
});
