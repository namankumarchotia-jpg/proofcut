// Batch 64 track B — four batch63 hunt options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// server.ts carries the additive batch64 quality-plan field.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH64_QUALITY_SPECS,
  planFerrisWheelCabinSwingReveal,
  planTideChartUnrollReveal,
  planMarionetteCrossbarLiftReveal,
  planSeedTrayDomeLiftReveal,
} from './batch64Options';
import {
  batch64QualityAdvisoryLines,
  planBatch64QualityForRun,
} from './batch64QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const TIDECHART = {
  buyerDetail: STAKE,
  captionText: 'stall tide chart, rent 5000 paid',
  onScreenCaption: 'stall tide chart, rent 5000 paid',
  tideChartUnrolls: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, tideChartSource: 'creator_owned',
};
const MARIONETTE = {
  buyerDetail: STAKE,
  captionText: 'stall marionette crossbar lifting',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  marionetteCrossbarLifts: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, marionetteSource: 'creator_owned',
};
const SEEDTRAY = {
  buyerDetail: STAKE,
  captionText: 'stall seed tray dome lifting',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  seedTrayDomeLifts: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, seedTraySource: 'creator_owned',
};
const FERRISWHEEL = {
  buyerDetail: STAKE,
  captionText: 'stall ferris wheel cabin, rent 5000 paid',
  onScreenCaption: 'stall ferris wheel cabin, rent 5000 paid',
  ferrisWheelCabinSwings: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, ferrisWheelSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  tideChart: TIDECHART, marionette: MARIONETTE, seedTray: SEEDTRAY, ferrisWheel: FERRISWHEEL,
};

describe('batch64 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH64_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'tide-chart-unroll-reveal', 'marionette-crossbar-lift-reveal',
      'seed-tray-dome-lift-reveal', 'ferris-wheel-cabin-swing-reveal',
    ]);
    for (const s of BATCH64_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch64 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planTideChartUnrollReveal(TIDECHART);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall tide chart, rent 5000 paid');
    const b = planMarionetteCrossbarLiftReveal(MARIONETTE);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall marionette crossbar lifting');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['stt', 'critique']);
    const c = planSeedTrayDomeLiftReveal(SEEDTRAY);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall seed tray dome lifting');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planFerrisWheelCabinSwingReveal(FERRISWHEEL);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall ferris wheel cabin, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planTideChartUnrollReveal({ ...TIDECHART, tideChartSource: 'stock' }).verdict)
      .toBe('block');
    const r = planFerrisWheelCabinSwingReveal({
      ...FERRISWHEEL, ferrisWheelSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planMarionetteCrossbarLiftReveal({
      ...MARIONETTE, marionetteSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planSeedTrayDomeLiftReveal({ ...SEEDTRAY, seedTraySource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch64 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planTideChartUnrollReveal({ ...TIDECHART, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planTideChartUnrollReveal({
      ...TIDECHART, captionText: 'stall tide chart 9999 paid',
      onScreenCaption: 'stall tide chart 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planMarionetteCrossbarLiftReveal({
      ...MARIONETTE, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planFerrisWheelCabinSwingReveal({
      ...FERRISWHEEL, captionText: 'stall ferris wheel cabin ９９９９ paid',
      onScreenCaption: 'stall ferris wheel cabin ９９９９ paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planSeedTrayDomeLiftReveal({
      ...SEEDTRAY, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planMarionetteCrossbarLiftReveal({
      ...MARIONETTE, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planTideChartUnrollReveal({ ...TIDECHART, onScreenCaption: 'stall tide chart' }).verdict).toBe('block');
    expect(planTideChartUnrollReveal({ ...TIDECHART, tideChartUnrolls: 3 }).verdict).toBe('block');
    expect(planTideChartUnrollReveal({ ...TIDECHART, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planTideChartUnrollReveal({ ...TIDECHART, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planTideChartUnrollReveal({ ...TIDECHART, addressVisible: undefined }).verdict).toBe('block');
    expect(planTideChartUnrollReveal({ ...TIDECHART, facesVisible: undefined }).verdict).toBe('block');
    expect(planTideChartUnrollReveal({ ...TIDECHART, numberPlateVisible: true }).verdict).toBe('block');
    expect(planMarionetteCrossbarLiftReveal({ ...MARIONETTE, marionetteCrossbarLifts: 2 }).verdict).toBe('block');
    expect(planMarionetteCrossbarLiftReveal({ ...MARIONETTE, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planMarionetteCrossbarLiftReveal({ ...MARIONETTE, facesVisible: undefined }).verdict).toBe('block');
    expect(planMarionetteCrossbarLiftReveal({ ...MARIONETTE, numberPlateVisible: true }).verdict).toBe('block');
    expect(planMarionetteCrossbarLiftReveal({ ...MARIONETTE, addressVisible: undefined }).verdict).toBe('block');
    expect(planMarionetteCrossbarLiftReveal({ ...MARIONETTE, payoffLine: MARIONETTE.captionText, onScreenCaption: MARIONETTE.captionText }).verdict).toBe('block');
    expect(planSeedTrayDomeLiftReveal({ ...SEEDTRAY, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planSeedTrayDomeLiftReveal({ ...SEEDTRAY, facesVisible: undefined }).verdict).toBe('block');
    expect(planSeedTrayDomeLiftReveal({ ...SEEDTRAY, numberPlateVisible: true }).verdict).toBe('block');
    expect(planSeedTrayDomeLiftReveal({ ...SEEDTRAY, addressVisible: undefined }).verdict).toBe('block');
    expect(planSeedTrayDomeLiftReveal({ ...SEEDTRAY, seedTrayDomeLifts: 2 }).verdict).toBe('block');
    expect(planSeedTrayDomeLiftReveal({ ...SEEDTRAY, payoffLine: SEEDTRAY.captionText, onScreenCaption: SEEDTRAY.captionText }).verdict).toBe('block');
    expect(planFerrisWheelCabinSwingReveal({ ...FERRISWHEEL, ferrisWheelCabinSwings: 2 }).verdict).toBe('block');
    expect(planFerrisWheelCabinSwingReveal({ ...FERRISWHEEL, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planFerrisWheelCabinSwingReveal({ ...FERRISWHEEL, addressVisible: true }).verdict).toBe('block');
    expect(planFerrisWheelCabinSwingReveal({ ...FERRISWHEEL, numberPlateVisible: true }).verdict).toBe('block');
    expect(planFerrisWheelCabinSwingReveal({ ...FERRISWHEEL, facesVisible: undefined }).verdict).toBe('block');
    expect(planFerrisWheelCabinSwingReveal({ ...FERRISWHEEL, takes: 3 }).verdict).toBe('block');
    expect(planFerrisWheelCabinSwingReveal({ ...FERRISWHEEL, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planTideChartUnrollReveal({
      ...TIDECHART, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planFerrisWheelCabinSwingReveal({
      ...FERRISWHEEL, buyerDetail: 'stall ferris wheel cabin rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planTideChartUnrollReveal({
      ...TIDECHART, captionText: '[stall tide chart]',
      onScreenCaption: '[stall tide chart]',
    }).verdict).toBe('block');
    expect(planFerrisWheelCabinSwingReveal({
      ...FERRISWHEEL, captionText: 'stall\u200b ferris wheel cabin, rent 5000 paid',
      onScreenCaption: 'stall\u200b ferris wheel cabin, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planTideChartUnrollReveal(bad).verdict).toBe('block');
      expect(planMarionetteCrossbarLiftReveal(bad).verdict).toBe('block');
      expect(planSeedTrayDomeLiftReveal(bad).verdict).toBe('block');
      expect(planFerrisWheelCabinSwingReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch64 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch64QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'tide_chart_unroll_reveal', 'marionette_crossbar_lift_reveal',
      'seed_tray_dome_lift_reveal', 'ferris_wheel_cabin_swing_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch64QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch64 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch64QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch64QualityForRun(RUN, {
      ...CTX,
      tideChart: {
        ...TIDECHART, buyerDetail: 'stall tide chart 9999 paid',
        captionText: 'stall tide chart 9999 paid',
        onScreenCaption: 'stall tide chart 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch64QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch64QualityForRun(run,
        { tideChart: 'junk', ferrisWheel: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch64QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch64QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch64QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('batch64 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch64Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch64QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch64QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch64QualityForRun');
    expect(server).toContain('batch64');
  });
});
