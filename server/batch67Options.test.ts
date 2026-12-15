// Batch 67 track B — four batch67 hunt options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// server.ts carries the additive batch67 quality-plan field.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH67_QUALITY_SPECS,
  planTidepoolStarfishUnfoldReveal,
  planLighthouseLampRotationReveal,
  planFerrisWheelGondolaCrestReveal,
  planDrawbridgeCounterweightLiftReveal,
} from './batch67Options';
import {
  batch67QualityAdvisoryLines,
  planBatch67QualityForRun,
} from './batch67QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const LIGHTHOUSE = {
  buyerDetail: STAKE,
  captionText: 'stall lighthouse lamp, rent 5000 paid',
  onScreenCaption: 'stall lighthouse lamp, rent 5000 paid',
  lighthouseLampRotations: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, lighthouseSource: 'creator_owned',
};
const FERRISWHEEL = {
  buyerDetail: STAKE,
  captionText: 'stall ferris wheel gondola cresting',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  ferrisWheelGondolaCrests: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, ferrisWheelSource: 'creator_owned',
};
const DRAWBRIDGE = {
  buyerDetail: STAKE,
  captionText: 'stall drawbridge counterweight lifting',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  drawbridgeCounterweightLifts: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, drawbridgeSource: 'creator_owned',
};
const TIDEPOOL = {
  buyerDetail: STAKE,
  captionText: 'stall tidepool starfish, rent 5000 paid',
  onScreenCaption: 'stall tidepool starfish, rent 5000 paid',
  tidepoolStarfishUnfoldings: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, tidepoolSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  lighthouse: LIGHTHOUSE, ferrisWheel: FERRISWHEEL, drawbridge: DRAWBRIDGE, tidepool: TIDEPOOL,
};

describe('batch67 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH67_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'lighthouse-lamp-rotation-reveal', 'ferris-wheel-gondola-crest-reveal',
      'drawbridge-counterweight-lift-reveal', 'tidepool-starfish-unfold-reveal',
    ]);
    for (const s of BATCH67_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch67 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planLighthouseLampRotationReveal(LIGHTHOUSE);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall lighthouse lamp, rent 5000 paid');
    const b = planFerrisWheelGondolaCrestReveal(FERRISWHEEL);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall ferris wheel gondola cresting');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['stt', 'critique']);
    const c = planDrawbridgeCounterweightLiftReveal(DRAWBRIDGE);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall drawbridge counterweight lifting');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planTidepoolStarfishUnfoldReveal(TIDEPOOL);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall tidepool starfish, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planLighthouseLampRotationReveal({ ...LIGHTHOUSE, lighthouseSource: 'stock' }).verdict)
      .toBe('block');
    const r = planTidepoolStarfishUnfoldReveal({
      ...TIDEPOOL, tidepoolSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planFerrisWheelGondolaCrestReveal({
      ...FERRISWHEEL, ferrisWheelSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planDrawbridgeCounterweightLiftReveal({ ...DRAWBRIDGE, drawbridgeSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch67 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planLighthouseLampRotationReveal({ ...LIGHTHOUSE, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planLighthouseLampRotationReveal({
      ...LIGHTHOUSE, captionText: 'stall lighthouse lamp 9999 paid',
      onScreenCaption: 'stall lighthouse lamp 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planFerrisWheelGondolaCrestReveal({
      ...FERRISWHEEL, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planTidepoolStarfishUnfoldReveal({
      ...TIDEPOOL, captionText: 'stall tidepool starfish ９９９９ paid',
      onScreenCaption: 'stall tidepool starfish ９９９９ paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planDrawbridgeCounterweightLiftReveal({
      ...DRAWBRIDGE, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planFerrisWheelGondolaCrestReveal({
      ...FERRISWHEEL, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planLighthouseLampRotationReveal({ ...LIGHTHOUSE, onScreenCaption: 'stall lighthouse lamp' }).verdict).toBe('block');
    expect(planLighthouseLampRotationReveal({ ...LIGHTHOUSE, lighthouseLampRotations: 3 }).verdict).toBe('block');
    expect(planLighthouseLampRotationReveal({ ...LIGHTHOUSE, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planLighthouseLampRotationReveal({ ...LIGHTHOUSE, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planLighthouseLampRotationReveal({ ...LIGHTHOUSE, addressVisible: undefined }).verdict).toBe('block');
    expect(planLighthouseLampRotationReveal({ ...LIGHTHOUSE, facesVisible: undefined }).verdict).toBe('block');
    expect(planLighthouseLampRotationReveal({ ...LIGHTHOUSE, numberPlateVisible: true }).verdict).toBe('block');
    expect(planFerrisWheelGondolaCrestReveal({ ...FERRISWHEEL, ferrisWheelGondolaCrests: 2 }).verdict).toBe('block');
    expect(planFerrisWheelGondolaCrestReveal({ ...FERRISWHEEL, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planFerrisWheelGondolaCrestReveal({ ...FERRISWHEEL, facesVisible: undefined }).verdict).toBe('block');
    expect(planFerrisWheelGondolaCrestReveal({ ...FERRISWHEEL, numberPlateVisible: true }).verdict).toBe('block');
    expect(planFerrisWheelGondolaCrestReveal({ ...FERRISWHEEL, addressVisible: undefined }).verdict).toBe('block');
    expect(planFerrisWheelGondolaCrestReveal({ ...FERRISWHEEL, payoffLine: FERRISWHEEL.captionText, onScreenCaption: FERRISWHEEL.captionText }).verdict).toBe('block');
    expect(planDrawbridgeCounterweightLiftReveal({ ...DRAWBRIDGE, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planDrawbridgeCounterweightLiftReveal({ ...DRAWBRIDGE, facesVisible: undefined }).verdict).toBe('block');
    expect(planDrawbridgeCounterweightLiftReveal({ ...DRAWBRIDGE, numberPlateVisible: true }).verdict).toBe('block');
    expect(planDrawbridgeCounterweightLiftReveal({ ...DRAWBRIDGE, addressVisible: undefined }).verdict).toBe('block');
    expect(planDrawbridgeCounterweightLiftReveal({ ...DRAWBRIDGE, drawbridgeCounterweightLifts: 2 }).verdict).toBe('block');
    expect(planDrawbridgeCounterweightLiftReveal({ ...DRAWBRIDGE, payoffLine: DRAWBRIDGE.captionText, onScreenCaption: DRAWBRIDGE.captionText }).verdict).toBe('block');
    expect(planTidepoolStarfishUnfoldReveal({ ...TIDEPOOL, tidepoolStarfishUnfoldings: 2 }).verdict).toBe('block');
    expect(planTidepoolStarfishUnfoldReveal({ ...TIDEPOOL, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planTidepoolStarfishUnfoldReveal({ ...TIDEPOOL, addressVisible: true }).verdict).toBe('block');
    expect(planTidepoolStarfishUnfoldReveal({ ...TIDEPOOL, numberPlateVisible: true }).verdict).toBe('block');
    expect(planTidepoolStarfishUnfoldReveal({ ...TIDEPOOL, facesVisible: undefined }).verdict).toBe('block');
    expect(planTidepoolStarfishUnfoldReveal({ ...TIDEPOOL, takes: 3 }).verdict).toBe('block');
    expect(planTidepoolStarfishUnfoldReveal({ ...TIDEPOOL, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planLighthouseLampRotationReveal({
      ...LIGHTHOUSE, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planTidepoolStarfishUnfoldReveal({
      ...TIDEPOOL, buyerDetail: 'stall tidepool starfish rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planLighthouseLampRotationReveal({
      ...LIGHTHOUSE, captionText: '[stall lighthouse lamp]',
      onScreenCaption: '[stall lighthouse lamp]',
    }).verdict).toBe('block');
    expect(planTidepoolStarfishUnfoldReveal({
      ...TIDEPOOL, captionText: 'stall\u200b tidepool starfish, rent 5000 paid',
      onScreenCaption: 'stall\u200b tidepool starfish, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planLighthouseLampRotationReveal(bad).verdict).toBe('block');
      expect(planFerrisWheelGondolaCrestReveal(bad).verdict).toBe('block');
      expect(planDrawbridgeCounterweightLiftReveal(bad).verdict).toBe('block');
      expect(planTidepoolStarfishUnfoldReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch67 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch67QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'lighthouse_lamp_rotation_reveal', 'ferris_wheel_gondola_crest_reveal',
      'drawbridge_counterweight_lift_reveal', 'tidepool_starfish_unfold_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch67QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch67 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch67QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch67QualityForRun(RUN, {
      ...CTX,
      lighthouse: {
        ...LIGHTHOUSE, buyerDetail: 'stall lighthouse lamp 9999 paid',
        captionText: 'stall lighthouse lamp 9999 paid',
        onScreenCaption: 'stall lighthouse lamp 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch67QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch67QualityForRun(run,
        { lighthouse: 'junk', tidepool: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch67QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch67QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch67QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('batch67 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch67Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch67QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch67QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch67QualityForRun');
    expect(server).toContain('batch67');
  });
});
