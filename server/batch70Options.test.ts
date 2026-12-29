// Batch 70 track B — four batch69 hunt options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// server.ts carries the additive batch70 quality-plan field.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH70_QUALITY_SPECS,
  planFoldingBicycleFrameLockReveal,
  planCableCarGondolaDockReveal,
  planDrawbridgeCounterweightDropReveal,
  planEscalatorStepFlattenReveal,
} from './batch70Options';
import {
  batch70QualityAdvisoryLines,
  planBatch70QualityForRun,
} from './batch70QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const CABLECAR = {
  buyerDetail: STAKE,
  captionText: 'stall cable-car gondola, rent 5000 paid',
  onScreenCaption: 'stall cable-car gondola, rent 5000 paid',
  cableCarGondolaDocks: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, cableCarSource: 'creator_owned',
};
const DRAWBRIDGE = {
  buyerDetail: STAKE,
  captionText: 'stall drawbridge counterweight dropping',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  drawbridgeCounterweightDrops: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, drawbridgeSource: 'creator_owned',
};
const ESCALATOR = {
  buyerDetail: STAKE,
  captionText: 'stall escalator step flattening',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  escalatorStepFlattens: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, escalatorSource: 'creator_owned',
};
const FOLDINGBICYCLE = {
  buyerDetail: STAKE,
  captionText: 'stall folding bicycle, rent 5000 paid',
  onScreenCaption: 'stall folding bicycle, rent 5000 paid',
  foldingBicycleFrameLocks: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, foldingBicycleSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  cableCar: CABLECAR, drawbridge: DRAWBRIDGE, escalator: ESCALATOR, foldingBicycle: FOLDINGBICYCLE,
};

describe('batch70 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH70_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'cable-car-gondola-dock-reveal', 'drawbridge-counterweight-drop-reveal',
      'escalator-step-flatten-reveal', 'folding-bicycle-frame-lock-reveal',
    ]);
    for (const s of BATCH70_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch70 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planCableCarGondolaDockReveal(CABLECAR);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall cable-car gondola, rent 5000 paid');
    const b = planDrawbridgeCounterweightDropReveal(DRAWBRIDGE);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall drawbridge counterweight dropping');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['stt', 'critique']);
    const c = planEscalatorStepFlattenReveal(ESCALATOR);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall escalator step flattening');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planFoldingBicycleFrameLockReveal(FOLDINGBICYCLE);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall folding bicycle, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planCableCarGondolaDockReveal({ ...CABLECAR, cableCarSource: 'stock' }).verdict)
      .toBe('block');
    const r = planFoldingBicycleFrameLockReveal({
      ...FOLDINGBICYCLE, foldingBicycleSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planDrawbridgeCounterweightDropReveal({
      ...DRAWBRIDGE, drawbridgeSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planEscalatorStepFlattenReveal({ ...ESCALATOR, escalatorSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch70 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planCableCarGondolaDockReveal({ ...CABLECAR, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planCableCarGondolaDockReveal({
      ...CABLECAR, captionText: 'stall cable-car gondola 9999 paid',
      onScreenCaption: 'stall cable-car gondola 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planDrawbridgeCounterweightDropReveal({
      ...DRAWBRIDGE, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planFoldingBicycleFrameLockReveal({
      ...FOLDINGBICYCLE, captionText: 'stall folding bicycle ９９９９ paid',
      onScreenCaption: 'stall folding bicycle ９９９９ paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planEscalatorStepFlattenReveal({
      ...ESCALATOR, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planDrawbridgeCounterweightDropReveal({
      ...DRAWBRIDGE, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planCableCarGondolaDockReveal({ ...CABLECAR, onScreenCaption: 'stall cable-car gondola' }).verdict).toBe('block');
    expect(planCableCarGondolaDockReveal({ ...CABLECAR, cableCarGondolaDocks: 3 }).verdict).toBe('block');
    expect(planCableCarGondolaDockReveal({ ...CABLECAR, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planCableCarGondolaDockReveal({ ...CABLECAR, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planCableCarGondolaDockReveal({ ...CABLECAR, addressVisible: undefined }).verdict).toBe('block');
    expect(planCableCarGondolaDockReveal({ ...CABLECAR, facesVisible: undefined }).verdict).toBe('block');
    expect(planCableCarGondolaDockReveal({ ...CABLECAR, numberPlateVisible: true }).verdict).toBe('block');
    expect(planDrawbridgeCounterweightDropReveal({ ...DRAWBRIDGE, drawbridgeCounterweightDrops: 2 }).verdict).toBe('block');
    expect(planDrawbridgeCounterweightDropReveal({ ...DRAWBRIDGE, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planDrawbridgeCounterweightDropReveal({ ...DRAWBRIDGE, facesVisible: undefined }).verdict).toBe('block');
    expect(planDrawbridgeCounterweightDropReveal({ ...DRAWBRIDGE, numberPlateVisible: true }).verdict).toBe('block');
    expect(planDrawbridgeCounterweightDropReveal({ ...DRAWBRIDGE, addressVisible: undefined }).verdict).toBe('block');
    expect(planDrawbridgeCounterweightDropReveal({ ...DRAWBRIDGE, payoffLine: DRAWBRIDGE.captionText, onScreenCaption: DRAWBRIDGE.captionText }).verdict).toBe('block');
    expect(planEscalatorStepFlattenReveal({ ...ESCALATOR, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planEscalatorStepFlattenReveal({ ...ESCALATOR, facesVisible: undefined }).verdict).toBe('block');
    expect(planEscalatorStepFlattenReveal({ ...ESCALATOR, numberPlateVisible: true }).verdict).toBe('block');
    expect(planEscalatorStepFlattenReveal({ ...ESCALATOR, addressVisible: undefined }).verdict).toBe('block');
    expect(planEscalatorStepFlattenReveal({ ...ESCALATOR, escalatorStepFlattens: 2 }).verdict).toBe('block');
    expect(planEscalatorStepFlattenReveal({ ...ESCALATOR, payoffLine: ESCALATOR.captionText, onScreenCaption: ESCALATOR.captionText }).verdict).toBe('block');
    expect(planFoldingBicycleFrameLockReveal({ ...FOLDINGBICYCLE, foldingBicycleFrameLocks: 2 }).verdict).toBe('block');
    expect(planFoldingBicycleFrameLockReveal({ ...FOLDINGBICYCLE, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planFoldingBicycleFrameLockReveal({ ...FOLDINGBICYCLE, addressVisible: true }).verdict).toBe('block');
    expect(planFoldingBicycleFrameLockReveal({ ...FOLDINGBICYCLE, numberPlateVisible: true }).verdict).toBe('block');
    expect(planFoldingBicycleFrameLockReveal({ ...FOLDINGBICYCLE, facesVisible: undefined }).verdict).toBe('block');
    expect(planFoldingBicycleFrameLockReveal({ ...FOLDINGBICYCLE, takes: 3 }).verdict).toBe('block');
    expect(planFoldingBicycleFrameLockReveal({ ...FOLDINGBICYCLE, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planCableCarGondolaDockReveal({
      ...CABLECAR, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planFoldingBicycleFrameLockReveal({
      ...FOLDINGBICYCLE, buyerDetail: 'stall folding bicycle rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planCableCarGondolaDockReveal({
      ...CABLECAR, captionText: '[stall cable-car gondola]',
      onScreenCaption: '[stall cable-car gondola]',
    }).verdict).toBe('block');
    expect(planFoldingBicycleFrameLockReveal({
      ...FOLDINGBICYCLE, captionText: 'stall\u200b folding bicycle, rent 5000 paid',
      onScreenCaption: 'stall\u200b folding bicycle, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planCableCarGondolaDockReveal(bad).verdict).toBe('block');
      expect(planDrawbridgeCounterweightDropReveal(bad).verdict).toBe('block');
      expect(planEscalatorStepFlattenReveal(bad).verdict).toBe('block');
      expect(planFoldingBicycleFrameLockReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch70 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch70QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'cable_car_gondola_dock_reveal', 'drawbridge_counterweight_drop_reveal',
      'escalator_step_flatten_reveal', 'folding_bicycle_frame_lock_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch70QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch70 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch70QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch70QualityForRun(RUN, {
      ...CTX,
      cableCar: {
        ...CABLECAR, buyerDetail: 'stall cable-car gondola 9999 paid',
        captionText: 'stall cable-car gondola 9999 paid',
        onScreenCaption: 'stall cable-car gondola 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch70QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch70QualityForRun(run,
        { cableCar: 'junk', foldingBicycle: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch70QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch70QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch70QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('batch70 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch70Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch70QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch70QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch70QualityForRun');
    expect(server).toContain('batch70');
  });
});
