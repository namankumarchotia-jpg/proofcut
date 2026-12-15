// Batch 60 track B — four batch59 hunt options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// server.ts carries the additive batch60 quality-plan field.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH60_QUALITY_SPECS,
  planGreenhouseVentCrankOpenReveal,
  planWashingMachineDoorSwingReveal,
  planUmbrellaCanopyPopOpenReveal,
  planToolboxLatchFlipReveal,
} from './batch60Options';
import {
  batch60QualityAdvisoryLines,
  planBatch60QualityForRun,
} from './batch60QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const WASHING_MACHINE = {
  buyerDetail: STAKE,
  captionText: 'stall washing-machine, rent 5000 paid',
  onScreenCaption: 'stall washing-machine, rent 5000 paid',
  washingMachineDoorSwings: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, washingMachineSource: 'creator_owned',
};
const UMBRELLA = {
  buyerDetail: STAKE,
  captionText: 'stall umbrella canopy popping',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  umbrellaCanopyPopOpens: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, umbrellaSource: 'creator_owned',
};
const TOOLBOX = {
  buyerDetail: STAKE,
  captionText: 'stall toolbox latch flipping',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  toolboxLatchFlips: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, toolboxSource: 'creator_owned',
};
const GREENHOUSE = {
  buyerDetail: STAKE,
  captionText: 'stall greenhouse, rent 5000 paid',
  onScreenCaption: 'stall greenhouse, rent 5000 paid',
  greenhouseVentCrankOpens: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, greenhouseSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  washingMachine: WASHING_MACHINE, umbrella: UMBRELLA, toolbox: TOOLBOX, greenhouse: GREENHOUSE,
};

describe('batch60 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH60_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'washing-machine-door-swing-reveal', 'umbrella-canopy-pop-open-reveal',
      'toolbox-latch-flip-reveal', 'greenhouse-vent-crank-open-reveal',
    ]);
    for (const s of BATCH60_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch60 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planWashingMachineDoorSwingReveal(WASHING_MACHINE);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall washing-machine, rent 5000 paid');
    const b = planUmbrellaCanopyPopOpenReveal(UMBRELLA);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall umbrella canopy popping');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['stt', 'critique']);
    const c = planToolboxLatchFlipReveal(TOOLBOX);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall toolbox latch flipping');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planGreenhouseVentCrankOpenReveal(GREENHOUSE);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall greenhouse, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planWashingMachineDoorSwingReveal({ ...WASHING_MACHINE, washingMachineSource: 'stock' }).verdict)
      .toBe('block');
    const r = planGreenhouseVentCrankOpenReveal({
      ...GREENHOUSE, greenhouseSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planUmbrellaCanopyPopOpenReveal({
      ...UMBRELLA, umbrellaSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planToolboxLatchFlipReveal({ ...TOOLBOX, toolboxSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch60 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planWashingMachineDoorSwingReveal({ ...WASHING_MACHINE, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planWashingMachineDoorSwingReveal({
      ...WASHING_MACHINE, captionText: 'stall washing-machine 9999 paid',
      onScreenCaption: 'stall washing-machine 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planUmbrellaCanopyPopOpenReveal({
      ...UMBRELLA, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planGreenhouseVentCrankOpenReveal({
      ...GREENHOUSE, captionText: 'stall greenhouse ９９９９ paid',
      onScreenCaption: 'stall greenhouse ９９９９ paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planToolboxLatchFlipReveal({
      ...TOOLBOX, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planUmbrellaCanopyPopOpenReveal({
      ...UMBRELLA, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planWashingMachineDoorSwingReveal({ ...WASHING_MACHINE, onScreenCaption: 'stall washing-machine' }).verdict).toBe('block');
    expect(planWashingMachineDoorSwingReveal({ ...WASHING_MACHINE, washingMachineDoorSwings: 3 }).verdict).toBe('block');
    expect(planWashingMachineDoorSwingReveal({ ...WASHING_MACHINE, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planWashingMachineDoorSwingReveal({ ...WASHING_MACHINE, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planWashingMachineDoorSwingReveal({ ...WASHING_MACHINE, addressVisible: undefined }).verdict).toBe('block');
    expect(planWashingMachineDoorSwingReveal({ ...WASHING_MACHINE, facesVisible: undefined }).verdict).toBe('block');
    expect(planWashingMachineDoorSwingReveal({ ...WASHING_MACHINE, numberPlateVisible: true }).verdict).toBe('block');
    expect(planUmbrellaCanopyPopOpenReveal({ ...UMBRELLA, umbrellaCanopyPopOpens: 2 }).verdict).toBe('block');
    expect(planUmbrellaCanopyPopOpenReveal({ ...UMBRELLA, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planUmbrellaCanopyPopOpenReveal({ ...UMBRELLA, facesVisible: undefined }).verdict).toBe('block');
    expect(planUmbrellaCanopyPopOpenReveal({ ...UMBRELLA, numberPlateVisible: true }).verdict).toBe('block');
    expect(planUmbrellaCanopyPopOpenReveal({ ...UMBRELLA, addressVisible: undefined }).verdict).toBe('block');
    expect(planUmbrellaCanopyPopOpenReveal({ ...UMBRELLA, payoffLine: UMBRELLA.captionText, onScreenCaption: UMBRELLA.captionText }).verdict).toBe('block');
    expect(planToolboxLatchFlipReveal({ ...TOOLBOX, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planToolboxLatchFlipReveal({ ...TOOLBOX, facesVisible: undefined }).verdict).toBe('block');
    expect(planToolboxLatchFlipReveal({ ...TOOLBOX, numberPlateVisible: true }).verdict).toBe('block');
    expect(planToolboxLatchFlipReveal({ ...TOOLBOX, addressVisible: undefined }).verdict).toBe('block');
    expect(planToolboxLatchFlipReveal({ ...TOOLBOX, toolboxLatchFlips: 2 }).verdict).toBe('block');
    expect(planToolboxLatchFlipReveal({ ...TOOLBOX, payoffLine: TOOLBOX.captionText, onScreenCaption: TOOLBOX.captionText }).verdict).toBe('block');
    expect(planGreenhouseVentCrankOpenReveal({ ...GREENHOUSE, greenhouseVentCrankOpens: 2 }).verdict).toBe('block');
    expect(planGreenhouseVentCrankOpenReveal({ ...GREENHOUSE, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planGreenhouseVentCrankOpenReveal({ ...GREENHOUSE, addressVisible: true }).verdict).toBe('block');
    expect(planGreenhouseVentCrankOpenReveal({ ...GREENHOUSE, numberPlateVisible: true }).verdict).toBe('block');
    expect(planGreenhouseVentCrankOpenReveal({ ...GREENHOUSE, facesVisible: undefined }).verdict).toBe('block');
    expect(planGreenhouseVentCrankOpenReveal({ ...GREENHOUSE, takes: 3 }).verdict).toBe('block');
    expect(planGreenhouseVentCrankOpenReveal({ ...GREENHOUSE, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planWashingMachineDoorSwingReveal({
      ...WASHING_MACHINE, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planGreenhouseVentCrankOpenReveal({
      ...GREENHOUSE, buyerDetail: 'stall greenhouse rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planWashingMachineDoorSwingReveal({
      ...WASHING_MACHINE, captionText: '[stall washing-machine]',
      onScreenCaption: '[stall washing-machine]',
    }).verdict).toBe('block');
    expect(planGreenhouseVentCrankOpenReveal({
      ...GREENHOUSE, captionText: 'stall\u200b greenhouse, rent 5000 paid',
      onScreenCaption: 'stall\u200b greenhouse, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planWashingMachineDoorSwingReveal(bad).verdict).toBe('block');
      expect(planUmbrellaCanopyPopOpenReveal(bad).verdict).toBe('block');
      expect(planToolboxLatchFlipReveal(bad).verdict).toBe('block');
      expect(planGreenhouseVentCrankOpenReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch60 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch60QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'washing_machine_door_swing_reveal', 'umbrella_canopy_pop_open_reveal',
      'toolbox_latch_flip_reveal', 'greenhouse_vent_crank_open_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch60QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch60 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch60QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch60QualityForRun(RUN, {
      ...CTX,
      washingMachine: {
        ...WASHING_MACHINE, buyerDetail: 'stall washing-machine 9999 paid',
        captionText: 'stall washing-machine 9999 paid',
        onScreenCaption: 'stall washing-machine 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch60QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch60QualityForRun(run,
        { washingMachine: 'junk', greenhouse: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch60QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch60QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch60QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('batch60 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch60Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch60QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch60QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch60QualityForRun');
    expect(server).toContain('batch60');
  });
});
