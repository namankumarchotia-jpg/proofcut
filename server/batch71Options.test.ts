// Batch 71 part C — four batch71 hunt options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// server.ts carries the additive batch71 quality-plan field.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH71_QUALITY_SPECS,
  planAccordionBellowsExpandReveal,
  planRevolvingDoorPanelTurnReveal,
  planElevatorDoorPartReveal,
  planGarageDoorPanelLiftReveal,
} from './batch71Options';
import {
  batch71QualityAdvisoryLines,
  planBatch71QualityForRun,
} from './batch71QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const REVOLVINGDOOR = {
  buyerDetail: STAKE,
  captionText: 'stall revolving door, rent 5000 paid',
  onScreenCaption: 'stall revolving door, rent 5000 paid',
  revolvingDoorPanelTurns: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, revolvingDoorSource: 'creator_owned',
};
const ELEVATOR = {
  buyerDetail: STAKE,
  captionText: 'stall elevator doors parting',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  elevatorDoorsPart: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, elevatorSource: 'creator_owned',
};
const GARAGEDOOR = {
  buyerDetail: STAKE,
  captionText: 'stall garage door panel lifting',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  garageDoorPanelLifts: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, garageDoorSource: 'creator_owned',
};
const ACCORDION = {
  buyerDetail: STAKE,
  captionText: 'stall accordion bellows, rent 5000 paid',
  onScreenCaption: 'stall accordion bellows, rent 5000 paid',
  accordionBellowsExpands: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, accordionSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  revolvingDoor: REVOLVINGDOOR, elevator: ELEVATOR, garageDoor: GARAGEDOOR, accordion: ACCORDION,
};

describe('batch71 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH71_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'revolving-door-panel-turn-reveal', 'elevator-door-part-reveal',
      'garage-door-panel-lift-reveal', 'accordion-bellows-expand-reveal',
    ]);
    for (const s of BATCH71_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch71 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planRevolvingDoorPanelTurnReveal(REVOLVINGDOOR);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall revolving door, rent 5000 paid');
    const b = planElevatorDoorPartReveal(ELEVATOR);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall elevator doors parting');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['stt', 'critique']);
    const c = planGarageDoorPanelLiftReveal(GARAGEDOOR);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall garage door panel lifting');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planAccordionBellowsExpandReveal(ACCORDION);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall accordion bellows, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planRevolvingDoorPanelTurnReveal({ ...REVOLVINGDOOR, revolvingDoorSource: 'stock' }).verdict)
      .toBe('block');
    const r = planAccordionBellowsExpandReveal({
      ...ACCORDION, accordionSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planElevatorDoorPartReveal({
      ...ELEVATOR, elevatorSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planGarageDoorPanelLiftReveal({ ...GARAGEDOOR, garageDoorSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch71 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planRevolvingDoorPanelTurnReveal({ ...REVOLVINGDOOR, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planRevolvingDoorPanelTurnReveal({
      ...REVOLVINGDOOR, captionText: 'stall revolving door 9999 paid',
      onScreenCaption: 'stall revolving door 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planElevatorDoorPartReveal({
      ...ELEVATOR, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planAccordionBellowsExpandReveal({
      ...ACCORDION, captionText: 'stall accordion bellows ９９９９ paid',
      onScreenCaption: 'stall accordion bellows ９９９９ paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planGarageDoorPanelLiftReveal({
      ...GARAGEDOOR, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planElevatorDoorPartReveal({
      ...ELEVATOR, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planRevolvingDoorPanelTurnReveal({ ...REVOLVINGDOOR, onScreenCaption: 'stall revolving door' }).verdict).toBe('block');
    expect(planRevolvingDoorPanelTurnReveal({ ...REVOLVINGDOOR, revolvingDoorPanelTurns: 3 }).verdict).toBe('block');
    expect(planRevolvingDoorPanelTurnReveal({ ...REVOLVINGDOOR, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planRevolvingDoorPanelTurnReveal({ ...REVOLVINGDOOR, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planRevolvingDoorPanelTurnReveal({ ...REVOLVINGDOOR, addressVisible: undefined }).verdict).toBe('block');
    expect(planRevolvingDoorPanelTurnReveal({ ...REVOLVINGDOOR, facesVisible: undefined }).verdict).toBe('block');
    expect(planRevolvingDoorPanelTurnReveal({ ...REVOLVINGDOOR, numberPlateVisible: true }).verdict).toBe('block');
    expect(planElevatorDoorPartReveal({ ...ELEVATOR, elevatorDoorsPart: 2 }).verdict).toBe('block');
    expect(planElevatorDoorPartReveal({ ...ELEVATOR, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planElevatorDoorPartReveal({ ...ELEVATOR, facesVisible: undefined }).verdict).toBe('block');
    expect(planElevatorDoorPartReveal({ ...ELEVATOR, numberPlateVisible: true }).verdict).toBe('block');
    expect(planElevatorDoorPartReveal({ ...ELEVATOR, addressVisible: undefined }).verdict).toBe('block');
    expect(planElevatorDoorPartReveal({ ...ELEVATOR, payoffLine: ELEVATOR.captionText, onScreenCaption: ELEVATOR.captionText }).verdict).toBe('block');
    expect(planGarageDoorPanelLiftReveal({ ...GARAGEDOOR, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planGarageDoorPanelLiftReveal({ ...GARAGEDOOR, facesVisible: undefined }).verdict).toBe('block');
    expect(planGarageDoorPanelLiftReveal({ ...GARAGEDOOR, numberPlateVisible: true }).verdict).toBe('block');
    expect(planGarageDoorPanelLiftReveal({ ...GARAGEDOOR, addressVisible: undefined }).verdict).toBe('block');
    expect(planGarageDoorPanelLiftReveal({ ...GARAGEDOOR, garageDoorPanelLifts: 2 }).verdict).toBe('block');
    expect(planGarageDoorPanelLiftReveal({ ...GARAGEDOOR, payoffLine: GARAGEDOOR.captionText, onScreenCaption: GARAGEDOOR.captionText }).verdict).toBe('block');
    expect(planAccordionBellowsExpandReveal({ ...ACCORDION, accordionBellowsExpands: 2 }).verdict).toBe('block');
    expect(planAccordionBellowsExpandReveal({ ...ACCORDION, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planAccordionBellowsExpandReveal({ ...ACCORDION, addressVisible: true }).verdict).toBe('block');
    expect(planAccordionBellowsExpandReveal({ ...ACCORDION, numberPlateVisible: true }).verdict).toBe('block');
    expect(planAccordionBellowsExpandReveal({ ...ACCORDION, facesVisible: undefined }).verdict).toBe('block');
    expect(planAccordionBellowsExpandReveal({ ...ACCORDION, takes: 3 }).verdict).toBe('block');
    expect(planAccordionBellowsExpandReveal({ ...ACCORDION, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planRevolvingDoorPanelTurnReveal({
      ...REVOLVINGDOOR, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planAccordionBellowsExpandReveal({
      ...ACCORDION, buyerDetail: 'stall accordion bellows rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planRevolvingDoorPanelTurnReveal({
      ...REVOLVINGDOOR, captionText: '[stall revolving door]',
      onScreenCaption: '[stall revolving door]',
    }).verdict).toBe('block');
    expect(planAccordionBellowsExpandReveal({
      ...ACCORDION, captionText: 'stall\u200b accordion bellows, rent 5000 paid',
      onScreenCaption: 'stall\u200b accordion bellows, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planRevolvingDoorPanelTurnReveal(bad).verdict).toBe('block');
      expect(planElevatorDoorPartReveal(bad).verdict).toBe('block');
      expect(planGarageDoorPanelLiftReveal(bad).verdict).toBe('block');
      expect(planAccordionBellowsExpandReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch71 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch71QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'revolving_door_panel_turn_reveal', 'elevator_door_part_reveal',
      'garage_door_panel_lift_reveal', 'accordion_bellows_expand_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch71QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch71 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch71QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch71QualityForRun(RUN, {
      ...CTX,
      revolvingDoor: {
        ...REVOLVINGDOOR, buyerDetail: 'stall revolving door 9999 paid',
        captionText: 'stall revolving door 9999 paid',
        onScreenCaption: 'stall revolving door 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch71QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch71QualityForRun(run,
        { revolvingDoor: 'junk', accordion: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch71QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch71QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch71QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('batch71 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch71Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch71QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch71QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch71QualityForRun');
    expect(server).toContain('batch71');
  });
});
