// Batch 55 track C — four batch54 hunt options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// server.ts wiring is the parent's step, not asserted here.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH55_QUALITY_SPECS,
  planAquariumLidLiftReveal,
  planMicrowaveDoorPopOpen,
  planTentFlapPeelBackReveal,
  planVinylNeedleDropReveal,
} from './batch55Options';
import {
  batch55QualityAdvisoryLines,
  planBatch55QualityForRun,
} from './batch55QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const MICROWAVE = {
  buyerDetail: STAKE,
  captionText: 'stall microwave, rent 5000 paid',
  onScreenCaption: 'stall microwave, rent 5000 paid',
  microwaveDoorPops: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, microwaveSource: 'creator_owned',
};
const TENT = {
  buyerDetail: STAKE,
  captionText: 'stall tent flap peeling',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  tentFlapPeels: 1, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, tentSource: 'creator_owned',
};
const VINYL = {
  buyerDetail: STAKE,
  captionText: 'stall vinyl needle dropping',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  vinylNeedleDrops: 1, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, vinylSource: 'creator_owned',
};
const AQUARIUM = {
  buyerDetail: STAKE,
  captionText: 'stall aquarium, rent 5000 paid',
  onScreenCaption: 'stall aquarium, rent 5000 paid',
  aquariumLidLifts: 1, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, aquariumSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  microwave: MICROWAVE, tent: TENT, vinyl: VINYL, aquarium: AQUARIUM,
};

describe('batch55 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH55_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'microwave-door-pop-open', 'tent-flap-peel-back-reveal',
      'vinyl-needle-drop-reveal', 'aquarium-lid-lift-reveal',
    ]);
    for (const s of BATCH55_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch55 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planMicrowaveDoorPopOpen(MICROWAVE);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall microwave, rent 5000 paid');
    const b = planTentFlapPeelBackReveal(TENT);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall tent flap peeling');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['stt', 'critique']);
    const c = planVinylNeedleDropReveal(VINYL);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall vinyl needle dropping');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planAquariumLidLiftReveal(AQUARIUM);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall aquarium, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planMicrowaveDoorPopOpen({ ...MICROWAVE, microwaveSource: 'stock' }).verdict)
      .toBe('block');
    const r = planAquariumLidLiftReveal({
      ...AQUARIUM, aquariumSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planTentFlapPeelBackReveal({
      ...TENT, tentSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planVinylNeedleDropReveal({ ...VINYL, vinylSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch55 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planMicrowaveDoorPopOpen({ ...MICROWAVE, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planMicrowaveDoorPopOpen({
      ...MICROWAVE, captionText: 'stall microwave 9999 paid',
      onScreenCaption: 'stall microwave 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planTentFlapPeelBackReveal({
      ...TENT, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planAquariumLidLiftReveal({
      ...AQUARIUM, captionText: 'stall aquarium ９９９９ paid',
      onScreenCaption: 'stall aquarium ９９９９ paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planVinylNeedleDropReveal({
      ...VINYL, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planTentFlapPeelBackReveal({
      ...TENT, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planMicrowaveDoorPopOpen({ ...MICROWAVE, onScreenCaption: 'stall microwave' }).verdict).toBe('block');
    expect(planMicrowaveDoorPopOpen({ ...MICROWAVE, microwaveDoorPops: 3 }).verdict).toBe('block');
    expect(planMicrowaveDoorPopOpen({ ...MICROWAVE, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planMicrowaveDoorPopOpen({ ...MICROWAVE, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planMicrowaveDoorPopOpen({ ...MICROWAVE, addressVisible: undefined }).verdict).toBe('block');
    expect(planTentFlapPeelBackReveal({ ...TENT, tentFlapPeels: 2 }).verdict).toBe('block');
    expect(planTentFlapPeelBackReveal({ ...TENT, facesVisible: undefined }).verdict).toBe('block');
    expect(planTentFlapPeelBackReveal({ ...TENT, numberPlateVisible: true }).verdict).toBe('block');
    expect(planTentFlapPeelBackReveal({ ...TENT, addressVisible: undefined }).verdict).toBe('block');
    expect(planTentFlapPeelBackReveal({ ...TENT, payoffLine: TENT.captionText, onScreenCaption: TENT.captionText }).verdict).toBe('block');
    expect(planVinylNeedleDropReveal({ ...VINYL, facesVisible: undefined }).verdict).toBe('block');
    expect(planVinylNeedleDropReveal({ ...VINYL, numberPlateVisible: true }).verdict).toBe('block');
    expect(planVinylNeedleDropReveal({ ...VINYL, addressVisible: undefined }).verdict).toBe('block');
    expect(planVinylNeedleDropReveal({ ...VINYL, vinylNeedleDrops: 2 }).verdict).toBe('block');
    expect(planVinylNeedleDropReveal({ ...VINYL, payoffLine: VINYL.captionText, onScreenCaption: VINYL.captionText }).verdict).toBe('block');
    expect(planAquariumLidLiftReveal({ ...AQUARIUM, aquariumLidLifts: 2 }).verdict).toBe('block');
    expect(planAquariumLidLiftReveal({ ...AQUARIUM, numberPlateVisible: true }).verdict).toBe('block');
    expect(planAquariumLidLiftReveal({ ...AQUARIUM, takes: 3 }).verdict).toBe('block');
    expect(planAquariumLidLiftReveal({ ...AQUARIUM, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planMicrowaveDoorPopOpen({
      ...MICROWAVE, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planAquariumLidLiftReveal({
      ...AQUARIUM, buyerDetail: 'stall aquarium rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planMicrowaveDoorPopOpen({
      ...MICROWAVE, captionText: '[stall microwave]',
      onScreenCaption: '[stall microwave]',
    }).verdict).toBe('block');
    expect(planAquariumLidLiftReveal({
      ...AQUARIUM, captionText: 'stall\u200b aquarium, rent 5000 paid',
      onScreenCaption: 'stall\u200b aquarium, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planMicrowaveDoorPopOpen(bad).verdict).toBe('block');
      expect(planTentFlapPeelBackReveal(bad).verdict).toBe('block');
      expect(planVinylNeedleDropReveal(bad).verdict).toBe('block');
      expect(planAquariumLidLiftReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch55 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch55QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'microwave_door_pop_open', 'tent_flap_peel_back_reveal',
      'vinyl_needle_drop_reveal', 'aquarium_lid_lift_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch55QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch55 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch55QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch55QualityForRun(RUN, {
      ...CTX,
      microwave: {
        ...MICROWAVE, buyerDetail: 'stall microwave 9999 paid',
        captionText: 'stall microwave 9999 paid',
        onScreenCaption: 'stall microwave 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch55QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch55QualityForRun(run,
        { microwave: 'junk', aquarium: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch55QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch55QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch55QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('batch55 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch55Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch55QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch55QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
  });
});
