// Batch 84 — four batch83 hunt options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// Not wired into server.ts here (local only); wiring assertions
// below cover the advisory adapter directly.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH84_QUALITY_SPECS,
  planSnowmeltRillSparkleReveal,
  planPuffinBurrowEmergeReveal,
  planRedwoodCanopyMistReveal,
  planFoxgloveBellOpenReveal,
} from './batch84Options';
import {
  batch84QualityAdvisoryLines,
  planBatch84QualityForRun,
} from './batch84QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const PUFFIN = {
  buyerDetail: STAKE,
  captionText: 'stall puffin burrow emerge, rent 5000 paid',
  onScreenCaption: 'stall puffin burrow emerge, rent 5000 paid',
  puffinBurrowEmerges: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, puffinSource: 'creator_owned',
};
const REDWOOD = {
  buyerDetail: STAKE,
  captionText: 'stall redwood canopy mist showing',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  redwoodCanopyMistReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, redwoodSource: 'creator_owned',
};
const FOXGLOVE = {
  buyerDetail: STAKE,
  captionText: 'stall foxglove bell showing',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  foxgloveBellOpens: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, foxgloveSource: 'creator_owned',
};
const SNOWMELT = {
  buyerDetail: STAKE,
  captionText: 'stall snowmelt rill, rent 5000 paid',
  onScreenCaption: 'stall snowmelt rill, rent 5000 paid',
  snowmeltRillSparkles: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, snowmeltSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  puffin: PUFFIN, redwood: REDWOOD, foxglove: FOXGLOVE, snowmelt: SNOWMELT,
};

describe('batch84 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH84_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'puffin-burrow-emerge-reveal', 'redwood-canopy-mist-reveal',
      'foxglove-bell-open-reveal', 'snowmelt-rill-sparkle-reveal',
    ]);
    for (const s of BATCH84_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch84 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planPuffinBurrowEmergeReveal(PUFFIN);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall puffin burrow emerge, rent 5000 paid');
    const b = planRedwoodCanopyMistReveal(REDWOOD);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall redwood canopy mist showing');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['stt', 'critique']);
    const c = planFoxgloveBellOpenReveal(FOXGLOVE);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall foxglove bell showing');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planSnowmeltRillSparkleReveal(SNOWMELT);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall snowmelt rill, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planPuffinBurrowEmergeReveal({ ...PUFFIN, puffinSource: 'stock' }).verdict)
      .toBe('block');
    const r = planSnowmeltRillSparkleReveal({
      ...SNOWMELT, snowmeltSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planRedwoodCanopyMistReveal({
      ...REDWOOD, redwoodSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planFoxgloveBellOpenReveal({ ...FOXGLOVE, foxgloveSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch84 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planPuffinBurrowEmergeReveal({ ...PUFFIN, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planPuffinBurrowEmergeReveal({
      ...PUFFIN, captionText: 'stall puffin burrow emerge 9999 paid',
      onScreenCaption: 'stall puffin burrow emerge 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planRedwoodCanopyMistReveal({
      ...REDWOOD, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planSnowmeltRillSparkleReveal({
      ...SNOWMELT, captionText: 'stall snowmelt rill ９９９９ paid',
      onScreenCaption: 'stall snowmelt rill ９９９９ paid',
    }).verdict).toBe('block');
    // Osmanya + mathematical-bold figures not in buyerDetail.
    expect(planRedwoodCanopyMistReveal({
      ...REDWOOD, payoffLine: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
      onScreenCaption: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
    }).verdict).toBe('block');
    expect(planSnowmeltRillSparkleReveal({
      ...SNOWMELT, captionText: 'stall snowmelt rill \u{1d7eb}\u{1d7eb} paid',
      onScreenCaption: 'stall snowmelt rill \u{1d7eb}\u{1d7eb} paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planFoxgloveBellOpenReveal({
      ...FOXGLOVE, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planRedwoodCanopyMistReveal({
      ...REDWOOD, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planPuffinBurrowEmergeReveal({ ...PUFFIN, onScreenCaption: 'stall puffin burrow emerge' }).verdict).toBe('block');
    expect(planPuffinBurrowEmergeReveal({ ...PUFFIN, puffinBurrowEmerges: 3 }).verdict).toBe('block');
    expect(planPuffinBurrowEmergeReveal({ ...PUFFIN, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planPuffinBurrowEmergeReveal({ ...PUFFIN, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planPuffinBurrowEmergeReveal({ ...PUFFIN, addressVisible: undefined }).verdict).toBe('block');
    expect(planPuffinBurrowEmergeReveal({ ...PUFFIN, facesVisible: undefined }).verdict).toBe('block');
    expect(planPuffinBurrowEmergeReveal({ ...PUFFIN, numberPlateVisible: true }).verdict).toBe('block');
    expect(planRedwoodCanopyMistReveal({ ...REDWOOD, redwoodCanopyMistReveals: 2 }).verdict).toBe('block');
    expect(planRedwoodCanopyMistReveal({ ...REDWOOD, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planRedwoodCanopyMistReveal({ ...REDWOOD, facesVisible: undefined }).verdict).toBe('block');
    expect(planRedwoodCanopyMistReveal({ ...REDWOOD, numberPlateVisible: true }).verdict).toBe('block');
    expect(planRedwoodCanopyMistReveal({ ...REDWOOD, addressVisible: undefined }).verdict).toBe('block');
    expect(planRedwoodCanopyMistReveal({ ...REDWOOD, payoffLine: REDWOOD.captionText, onScreenCaption: REDWOOD.captionText }).verdict).toBe('block');
    expect(planFoxgloveBellOpenReveal({ ...FOXGLOVE, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planFoxgloveBellOpenReveal({ ...FOXGLOVE, facesVisible: undefined }).verdict).toBe('block');
    expect(planFoxgloveBellOpenReveal({ ...FOXGLOVE, numberPlateVisible: true }).verdict).toBe('block');
    expect(planFoxgloveBellOpenReveal({ ...FOXGLOVE, addressVisible: undefined }).verdict).toBe('block');
    expect(planFoxgloveBellOpenReveal({ ...FOXGLOVE, foxgloveBellOpens: 2 }).verdict).toBe('block');
    expect(planFoxgloveBellOpenReveal({ ...FOXGLOVE, payoffLine: FOXGLOVE.captionText, onScreenCaption: FOXGLOVE.captionText }).verdict).toBe('block');
    expect(planSnowmeltRillSparkleReveal({ ...SNOWMELT, snowmeltRillSparkles: 2 }).verdict).toBe('block');
    expect(planSnowmeltRillSparkleReveal({ ...SNOWMELT, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planSnowmeltRillSparkleReveal({ ...SNOWMELT, addressVisible: true }).verdict).toBe('block');
    expect(planSnowmeltRillSparkleReveal({ ...SNOWMELT, numberPlateVisible: true }).verdict).toBe('block');
    expect(planSnowmeltRillSparkleReveal({ ...SNOWMELT, facesVisible: undefined }).verdict).toBe('block');
    expect(planSnowmeltRillSparkleReveal({ ...SNOWMELT, takes: 3 }).verdict).toBe('block');
    expect(planSnowmeltRillSparkleReveal({ ...SNOWMELT, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planPuffinBurrowEmergeReveal({
      ...PUFFIN, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planSnowmeltRillSparkleReveal({
      ...SNOWMELT, buyerDetail: 'stall snowmelt rill rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Spelled-out phone sequence in buyerDetail blocks.
    expect(planSnowmeltRillSparkleReveal({
      ...SNOWMELT,
      buyerDetail: 'stall snowmelt rill rent 5000 paid nine eight seven six five four',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planPuffinBurrowEmergeReveal({
      ...PUFFIN, captionText: '[stall puffin burrow emerge]',
      onScreenCaption: '[stall puffin burrow emerge]',
    }).verdict).toBe('block');
    expect(planSnowmeltRillSparkleReveal({
      ...SNOWMELT, captionText: 'stall\u200b snowmelt rill, rent 5000 paid',
      onScreenCaption: 'stall\u200b snowmelt rill, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planPuffinBurrowEmergeReveal(bad).verdict).toBe('block');
      expect(planRedwoodCanopyMistReveal(bad).verdict).toBe('block');
      expect(planFoxgloveBellOpenReveal(bad).verdict).toBe('block');
      expect(planSnowmeltRillSparkleReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch84 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch84QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'puffin_burrow_emerge_reveal', 'redwood_canopy_mist_reveal',
      'foxglove_bell_open_reveal', 'snowmelt_rill_sparkle_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch84QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch84 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch84QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch84QualityForRun(RUN, {
      ...CTX,
      puffin: {
        ...PUFFIN, buyerDetail: 'stall puffin burrow emerge 9999 paid',
        captionText: 'stall puffin burrow emerge 9999 paid',
        onScreenCaption: 'stall puffin burrow emerge 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch84QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch84QualityForRun(run,
        { puffin: 'junk', snowmelt: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch84QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch84QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch84QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('clearance words, getter-safe and bounded inputs block fail-closed', () => {
    // Clearance claim the stake never made.
    expect(planPuffinBurrowEmergeReveal({
      ...PUFFIN, captionText: 'stall puffin burrow emerge licensed 5000 paid',
      onScreenCaption: 'stall puffin burrow emerge licensed 5000 paid',
    }).verdict).toBe('block');
    expect(planSnowmeltRillSparkleReveal({
      ...SNOWMELT, captionText: 'stall snowmelt rill cleared 5000',
      onScreenCaption: 'stall snowmelt rill cleared 5000',
    }).verdict).toBe('block');
    // Throwing getters never escape as throws.
    const evil = { ...PUFFIN };
    Object.defineProperty(evil, 'captionText', { get() { throw new Error('boom'); } });
    expect(planPuffinBurrowEmergeReveal(evil).verdict).toBe('block');
    const evilRun = {};
    Object.defineProperty(evilRun, 'buyerDetail', { get() { throw new Error('boom'); } });
    expect(planBatch84QualityForRun(evilRun, CTX).sections
      .every((x) => x.verdict === 'block')).toBe(true);
    const evilCtx = { puffin: evil };
    expect(planBatch84QualityForRun(RUN, evilCtx).sections[0].verdict).toBe('block');
    const evilPlan = {};
    Object.defineProperty(evilPlan, 'approvalEffect', { get() { throw new Error('boom'); } });
    expect(batch84QualityAdvisoryLines(evilPlan)[0]).toContain('block');
    // Bounded inputs: oversized text / field count block.
    expect(planPuffinBurrowEmergeReveal({
      ...PUFFIN, buyerDetail: 'stall '.repeat(120),
    }).verdict).toBe('block');
    expect(planPuffinBurrowEmergeReveal({
      ...PUFFIN, captionText: 'stall puffin burrow emerge ' + 'x'.repeat(200),
      onScreenCaption: 'stall puffin burrow emerge ' + 'x'.repeat(200),
    }).verdict).toBe('block');
    const wide: Record<string, unknown> = { ...PUFFIN };
    for (let i = 0; i < 80; i++) wide[`extra${i}`] = i;
    expect(planPuffinBurrowEmergeReveal(wide).verdict).toBe('block');
  });
  test('batch84 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch84Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch84QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch84QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    expect(wiring).toContain('batch84QualityAdvisoryLines');
    expect(wiring).toContain('none_advisory_only');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch84QualityForRun');
    expect(server).toContain('batch83, batch84, batch85, batch86, batch87, batch88, batch89, batch90, batch91, batch92, batch93, batch94, batch95, batch96, batch97, batch98, batch99, batch100, batch101, batch102, batch103, batch104, batch105, batch106, batch107, batch108, batch109, batch110, batch111, batch112, batch113, batch114, batch115, batch116, batch117, batch118, batch119, batch120, batch121, batch122, batch123, batch124 })');
  });
});
