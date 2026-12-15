// Batch 61 track B — four batch60 hunt options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// server.ts carries the additive batch61 quality-plan field.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH61_QUALITY_SPECS,
  planProjectorScreenPullDownReveal,
  planPostboxSlotFlapLiftReveal,
  planCaravanAwningCrankOutReveal,
  planKilnDoorBrickSlideReveal,
} from './batch61Options';
import {
  batch61QualityAdvisoryLines,
  planBatch61QualityForRun,
} from './batch61QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const POSTBOX = {
  buyerDetail: STAKE,
  captionText: 'stall postbox, rent 5000 paid',
  onScreenCaption: 'stall postbox, rent 5000 paid',
  postboxSlotFlapLifts: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, postboxSource: 'creator_owned',
};
const CARAVAN = {
  buyerDetail: STAKE,
  captionText: 'stall caravan awning cranking',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  caravanAwningCrankOuts: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, caravanSource: 'creator_owned',
};
const KILN = {
  buyerDetail: STAKE,
  captionText: 'stall kiln door brick sliding',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  kilnDoorBrickSlides: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, kilnSource: 'creator_owned',
};
const PROJECTOR = {
  buyerDetail: STAKE,
  captionText: 'stall projector, rent 5000 paid',
  onScreenCaption: 'stall projector, rent 5000 paid',
  projectorScreenPullDowns: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, projectorSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  postbox: POSTBOX, caravan: CARAVAN, kiln: KILN, projector: PROJECTOR,
};

describe('batch61 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH61_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'postbox-slot-flap-lift-reveal', 'caravan-awning-crank-out-reveal',
      'kiln-door-brick-slide-reveal', 'projector-screen-pull-down-reveal',
    ]);
    for (const s of BATCH61_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch61 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planPostboxSlotFlapLiftReveal(POSTBOX);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall postbox, rent 5000 paid');
    const b = planCaravanAwningCrankOutReveal(CARAVAN);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall caravan awning cranking');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['stt', 'critique']);
    const c = planKilnDoorBrickSlideReveal(KILN);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall kiln door brick sliding');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planProjectorScreenPullDownReveal(PROJECTOR);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall projector, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planPostboxSlotFlapLiftReveal({ ...POSTBOX, postboxSource: 'stock' }).verdict)
      .toBe('block');
    const r = planProjectorScreenPullDownReveal({
      ...PROJECTOR, projectorSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planCaravanAwningCrankOutReveal({
      ...CARAVAN, caravanSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planKilnDoorBrickSlideReveal({ ...KILN, kilnSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch61 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planPostboxSlotFlapLiftReveal({ ...POSTBOX, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planPostboxSlotFlapLiftReveal({
      ...POSTBOX, captionText: 'stall postbox 9999 paid',
      onScreenCaption: 'stall postbox 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planCaravanAwningCrankOutReveal({
      ...CARAVAN, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planProjectorScreenPullDownReveal({
      ...PROJECTOR, captionText: 'stall projector ９９９９ paid',
      onScreenCaption: 'stall projector ９９９９ paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planKilnDoorBrickSlideReveal({
      ...KILN, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planCaravanAwningCrankOutReveal({
      ...CARAVAN, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planPostboxSlotFlapLiftReveal({ ...POSTBOX, onScreenCaption: 'stall postbox' }).verdict).toBe('block');
    expect(planPostboxSlotFlapLiftReveal({ ...POSTBOX, postboxSlotFlapLifts: 3 }).verdict).toBe('block');
    expect(planPostboxSlotFlapLiftReveal({ ...POSTBOX, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planPostboxSlotFlapLiftReveal({ ...POSTBOX, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planPostboxSlotFlapLiftReveal({ ...POSTBOX, addressVisible: undefined }).verdict).toBe('block');
    expect(planPostboxSlotFlapLiftReveal({ ...POSTBOX, facesVisible: undefined }).verdict).toBe('block');
    expect(planPostboxSlotFlapLiftReveal({ ...POSTBOX, numberPlateVisible: true }).verdict).toBe('block');
    expect(planCaravanAwningCrankOutReveal({ ...CARAVAN, caravanAwningCrankOuts: 2 }).verdict).toBe('block');
    expect(planCaravanAwningCrankOutReveal({ ...CARAVAN, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planCaravanAwningCrankOutReveal({ ...CARAVAN, facesVisible: undefined }).verdict).toBe('block');
    expect(planCaravanAwningCrankOutReveal({ ...CARAVAN, numberPlateVisible: true }).verdict).toBe('block');
    expect(planCaravanAwningCrankOutReveal({ ...CARAVAN, addressVisible: undefined }).verdict).toBe('block');
    expect(planCaravanAwningCrankOutReveal({ ...CARAVAN, payoffLine: CARAVAN.captionText, onScreenCaption: CARAVAN.captionText }).verdict).toBe('block');
    expect(planKilnDoorBrickSlideReveal({ ...KILN, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planKilnDoorBrickSlideReveal({ ...KILN, facesVisible: undefined }).verdict).toBe('block');
    expect(planKilnDoorBrickSlideReveal({ ...KILN, numberPlateVisible: true }).verdict).toBe('block');
    expect(planKilnDoorBrickSlideReveal({ ...KILN, addressVisible: undefined }).verdict).toBe('block');
    expect(planKilnDoorBrickSlideReveal({ ...KILN, kilnDoorBrickSlides: 2 }).verdict).toBe('block');
    expect(planKilnDoorBrickSlideReveal({ ...KILN, payoffLine: KILN.captionText, onScreenCaption: KILN.captionText }).verdict).toBe('block');
    expect(planProjectorScreenPullDownReveal({ ...PROJECTOR, projectorScreenPullDowns: 2 }).verdict).toBe('block');
    expect(planProjectorScreenPullDownReveal({ ...PROJECTOR, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planProjectorScreenPullDownReveal({ ...PROJECTOR, addressVisible: true }).verdict).toBe('block');
    expect(planProjectorScreenPullDownReveal({ ...PROJECTOR, numberPlateVisible: true }).verdict).toBe('block');
    expect(planProjectorScreenPullDownReveal({ ...PROJECTOR, facesVisible: undefined }).verdict).toBe('block');
    expect(planProjectorScreenPullDownReveal({ ...PROJECTOR, takes: 3 }).verdict).toBe('block');
    expect(planProjectorScreenPullDownReveal({ ...PROJECTOR, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planPostboxSlotFlapLiftReveal({
      ...POSTBOX, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planProjectorScreenPullDownReveal({
      ...PROJECTOR, buyerDetail: 'stall projector rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planPostboxSlotFlapLiftReveal({
      ...POSTBOX, captionText: '[stall postbox]',
      onScreenCaption: '[stall postbox]',
    }).verdict).toBe('block');
    expect(planProjectorScreenPullDownReveal({
      ...PROJECTOR, captionText: 'stall\u200b projector, rent 5000 paid',
      onScreenCaption: 'stall\u200b projector, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planPostboxSlotFlapLiftReveal(bad).verdict).toBe('block');
      expect(planCaravanAwningCrankOutReveal(bad).verdict).toBe('block');
      expect(planKilnDoorBrickSlideReveal(bad).verdict).toBe('block');
      expect(planProjectorScreenPullDownReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch61 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch61QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'postbox_slot_flap_lift_reveal', 'caravan_awning_crank_out_reveal',
      'kiln_door_brick_slide_reveal', 'projector_screen_pull_down_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch61QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch61 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch61QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch61QualityForRun(RUN, {
      ...CTX,
      postbox: {
        ...POSTBOX, buyerDetail: 'stall postbox 9999 paid',
        captionText: 'stall postbox 9999 paid',
        onScreenCaption: 'stall postbox 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch61QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch61QualityForRun(run,
        { postbox: 'junk', projector: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch61QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch61QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch61QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('batch61 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch61Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch61QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch61QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch61QualityForRun');
    expect(server).toContain('batch61');
  });
});
