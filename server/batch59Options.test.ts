// Batch 59 track B — four batch58 hunt options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// server.ts carries the additive batch59 quality-plan field.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH59_QUALITY_SPECS,
  planDrawbridgeChainLiftReveal,
  planElevatorDoorPartReveal,
  planEscalatorStepEmergeReveal,
  planVelcroStrapPeelApartReveal,
} from './batch59Options';
import {
  batch59QualityAdvisoryLines,
  planBatch59QualityForRun,
} from './batch59QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const ELEVATOR = {
  buyerDetail: STAKE,
  captionText: 'stall elevator, rent 5000 paid',
  onScreenCaption: 'stall elevator, rent 5000 paid',
  elevatorDoorParts: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, elevatorSource: 'creator_owned',
};
const ESCALATOR = {
  buyerDetail: STAKE,
  captionText: 'stall escalator step emerging',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  escalatorStepEmerges: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, escalatorSource: 'creator_owned',
};
const VELCRO = {
  buyerDetail: STAKE,
  captionText: 'stall velcro strap peeling',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  velcroStrapPeelAparts: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, velcroSource: 'creator_owned',
};
const DRAWBRIDGE = {
  buyerDetail: STAKE,
  captionText: 'stall drawbridge, rent 5000 paid',
  onScreenCaption: 'stall drawbridge, rent 5000 paid',
  drawbridgeChainLifts: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, drawbridgeSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  elevator: ELEVATOR, escalator: ESCALATOR, velcro: VELCRO, drawbridge: DRAWBRIDGE,
};

describe('batch59 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH59_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'elevator-door-part-reveal', 'escalator-step-emerge-reveal',
      'velcro-strap-peel-apart-reveal', 'drawbridge-chain-lift-reveal',
    ]);
    for (const s of BATCH59_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch59 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planElevatorDoorPartReveal(ELEVATOR);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall elevator, rent 5000 paid');
    const b = planEscalatorStepEmergeReveal(ESCALATOR);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall escalator step emerging');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['stt', 'critique']);
    const c = planVelcroStrapPeelApartReveal(VELCRO);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall velcro strap peeling');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planDrawbridgeChainLiftReveal(DRAWBRIDGE);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall drawbridge, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planElevatorDoorPartReveal({ ...ELEVATOR, elevatorSource: 'stock' }).verdict)
      .toBe('block');
    const r = planDrawbridgeChainLiftReveal({
      ...DRAWBRIDGE, drawbridgeSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planEscalatorStepEmergeReveal({
      ...ESCALATOR, escalatorSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planVelcroStrapPeelApartReveal({ ...VELCRO, velcroSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch59 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planElevatorDoorPartReveal({ ...ELEVATOR, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planElevatorDoorPartReveal({
      ...ELEVATOR, captionText: 'stall elevator 9999 paid',
      onScreenCaption: 'stall elevator 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planEscalatorStepEmergeReveal({
      ...ESCALATOR, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planDrawbridgeChainLiftReveal({
      ...DRAWBRIDGE, captionText: 'stall drawbridge ９９９９ paid',
      onScreenCaption: 'stall drawbridge ９９９９ paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planVelcroStrapPeelApartReveal({
      ...VELCRO, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planEscalatorStepEmergeReveal({
      ...ESCALATOR, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planElevatorDoorPartReveal({ ...ELEVATOR, onScreenCaption: 'stall elevator' }).verdict).toBe('block');
    expect(planElevatorDoorPartReveal({ ...ELEVATOR, elevatorDoorParts: 3 }).verdict).toBe('block');
    expect(planElevatorDoorPartReveal({ ...ELEVATOR, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planElevatorDoorPartReveal({ ...ELEVATOR, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planElevatorDoorPartReveal({ ...ELEVATOR, addressVisible: undefined }).verdict).toBe('block');
    expect(planElevatorDoorPartReveal({ ...ELEVATOR, facesVisible: undefined }).verdict).toBe('block');
    expect(planElevatorDoorPartReveal({ ...ELEVATOR, numberPlateVisible: true }).verdict).toBe('block');
    expect(planEscalatorStepEmergeReveal({ ...ESCALATOR, escalatorStepEmerges: 2 }).verdict).toBe('block');
    expect(planEscalatorStepEmergeReveal({ ...ESCALATOR, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planEscalatorStepEmergeReveal({ ...ESCALATOR, facesVisible: undefined }).verdict).toBe('block');
    expect(planEscalatorStepEmergeReveal({ ...ESCALATOR, numberPlateVisible: true }).verdict).toBe('block');
    expect(planEscalatorStepEmergeReveal({ ...ESCALATOR, addressVisible: undefined }).verdict).toBe('block');
    expect(planEscalatorStepEmergeReveal({ ...ESCALATOR, payoffLine: ESCALATOR.captionText, onScreenCaption: ESCALATOR.captionText }).verdict).toBe('block');
    expect(planVelcroStrapPeelApartReveal({ ...VELCRO, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planVelcroStrapPeelApartReveal({ ...VELCRO, facesVisible: undefined }).verdict).toBe('block');
    expect(planVelcroStrapPeelApartReveal({ ...VELCRO, numberPlateVisible: true }).verdict).toBe('block');
    expect(planVelcroStrapPeelApartReveal({ ...VELCRO, addressVisible: undefined }).verdict).toBe('block');
    expect(planVelcroStrapPeelApartReveal({ ...VELCRO, velcroStrapPeelAparts: 2 }).verdict).toBe('block');
    expect(planVelcroStrapPeelApartReveal({ ...VELCRO, payoffLine: VELCRO.captionText, onScreenCaption: VELCRO.captionText }).verdict).toBe('block');
    expect(planDrawbridgeChainLiftReveal({ ...DRAWBRIDGE, drawbridgeChainLifts: 2 }).verdict).toBe('block');
    expect(planDrawbridgeChainLiftReveal({ ...DRAWBRIDGE, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planDrawbridgeChainLiftReveal({ ...DRAWBRIDGE, addressVisible: true }).verdict).toBe('block');
    expect(planDrawbridgeChainLiftReveal({ ...DRAWBRIDGE, numberPlateVisible: true }).verdict).toBe('block');
    expect(planDrawbridgeChainLiftReveal({ ...DRAWBRIDGE, facesVisible: undefined }).verdict).toBe('block');
    expect(planDrawbridgeChainLiftReveal({ ...DRAWBRIDGE, takes: 3 }).verdict).toBe('block');
    expect(planDrawbridgeChainLiftReveal({ ...DRAWBRIDGE, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planElevatorDoorPartReveal({
      ...ELEVATOR, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planDrawbridgeChainLiftReveal({
      ...DRAWBRIDGE, buyerDetail: 'stall drawbridge rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planElevatorDoorPartReveal({
      ...ELEVATOR, captionText: '[stall elevator]',
      onScreenCaption: '[stall elevator]',
    }).verdict).toBe('block');
    expect(planDrawbridgeChainLiftReveal({
      ...DRAWBRIDGE, captionText: 'stall\u200b drawbridge, rent 5000 paid',
      onScreenCaption: 'stall\u200b drawbridge, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planElevatorDoorPartReveal(bad).verdict).toBe('block');
      expect(planEscalatorStepEmergeReveal(bad).verdict).toBe('block');
      expect(planVelcroStrapPeelApartReveal(bad).verdict).toBe('block');
      expect(planDrawbridgeChainLiftReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch59 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch59QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'elevator_door_part_reveal', 'escalator_step_emerge_reveal',
      'velcro_strap_peel_apart_reveal', 'drawbridge_chain_lift_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch59QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch59 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch59QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch59QualityForRun(RUN, {
      ...CTX,
      elevator: {
        ...ELEVATOR, buyerDetail: 'stall elevator 9999 paid',
        captionText: 'stall elevator 9999 paid',
        onScreenCaption: 'stall elevator 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch59QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch59QualityForRun(run,
        { elevator: 'junk', drawbridge: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch59QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch59QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch59QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('batch59 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch59Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch59QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch59QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch59QualityForRun');
    expect(server).toContain('batch59');
  });
});
