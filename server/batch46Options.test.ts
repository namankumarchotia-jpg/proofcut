// Batch 46 — four batch45 hunt options built dry + quality-plan
// advisory wiring. Pure/dry only: no provider, network, ledger or
// filesystem writes (server.ts read is read-only assertion);
// nothing approves/posts.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH46_QUALITY_SPECS,
  planPlantWaterPourCheck,
  planBookPageFlipPayoff,
  planShoeLaceTieCheck,
  planMirrorWipeReveal,
} from './batch46Options';
import {
  batch46QualityAdvisoryLines,
  planBatch46QualityForRun,
} from './batch46QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const MIRROR = {
  buyerDetail: STAKE,
  captionText: 'stall mirror, rent 5000 paid',
  onScreenCaption: 'stall mirror, rent 5000 paid',
  mirrorWipes: 1, otherReflectionsNonSensitiveDeclared: true,
  otherFacesVisible: false,
  takes: 2, durationSec: 5, mirrorSource: 'creator_owned',
};
const SHOE = {
  buyerDetail: STAKE,
  captionText: 'stall shoes laced again',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  knotPulls: 1, handsOnlyDeclared: true, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, shoeSource: 'creator_owned',
};
const BOOK = {
  buyerDetail: STAKE,
  captionText: 'stall ledger page turning',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  pageFlips: 1, otherPageTextNonSensitiveDeclared: true,
  otherPeopleVisible: false,
  takes: 2, durationSec: 7, bookSource: 'creator_owned',
};
const PLANT = {
  buyerDetail: STAKE,
  captionText: 'stall plant, rent 5000 paid',
  onScreenCaption: 'stall plant, rent 5000 paid',
  waterPours: 1, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, plantSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  mirror: MIRROR, shoe: SHOE, book: BOOK, plant: PLANT,
};

describe('batch46 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH46_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'mirror-wipe-reveal', 'shoe-lace-tie-check',
      'book-page-flip-payoff', 'plant-water-pour-check',
    ]);
    for (const s of BATCH46_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch46 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planMirrorWipeReveal(MIRROR);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall mirror, rent 5000 paid');
    const b = planShoeLaceTieCheck(SHOE);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall shoes laced again');
    expect(b.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const c = planBookPageFlipPayoff(BOOK);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall ledger page turning');
    expect(c.value?.spec.liveQuotaLanes).toEqual(['stt', 'critique']);
    const d = planPlantWaterPourCheck(PLANT);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall plant, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planMirrorWipeReveal({ ...MIRROR, mirrorSource: 'stock' }).verdict)
      .toBe('block');
    const r = planPlantWaterPourCheck({
      ...PLANT, plantSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planBookPageFlipPayoff({
      ...BOOK, bookSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planShoeLaceTieCheck({ ...SHOE, shoeSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch46 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planMirrorWipeReveal({ ...MIRROR, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planMirrorWipeReveal({
      ...MIRROR, captionText: 'stall mirror 9999 paid',
      onScreenCaption: 'stall mirror 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planBookPageFlipPayoff({
      ...BOOK, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planPlantWaterPourCheck({
      ...PLANT, captionText: 'stall plant ９９９９ paid',
      onScreenCaption: 'stall plant ９９９９ paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planShoeLaceTieCheck({
      ...SHOE, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planBookPageFlipPayoff({
      ...BOOK, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planMirrorWipeReveal({ ...MIRROR, onScreenCaption: 'stall mirror' }).verdict).toBe('block');
    expect(planMirrorWipeReveal({ ...MIRROR, mirrorWipes: 3 }).verdict).toBe('block');
    expect(planMirrorWipeReveal({ ...MIRROR, otherReflectionsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planMirrorWipeReveal({ ...MIRROR, otherFacesVisible: true }).verdict).toBe('block');
    expect(planShoeLaceTieCheck({ ...SHOE, facesVisible: undefined }).verdict).toBe('block');
    expect(planShoeLaceTieCheck({ ...SHOE, numberPlateVisible: true }).verdict).toBe('block');
    expect(planShoeLaceTieCheck({ ...SHOE, addressVisible: undefined }).verdict).toBe('block');
    expect(planShoeLaceTieCheck({ ...SHOE, handsOnlyDeclared: undefined }).verdict).toBe('block');
    expect(planShoeLaceTieCheck({ ...SHOE, knotPulls: 2 }).verdict).toBe('block');
    expect(planShoeLaceTieCheck({ ...SHOE, payoffLine: SHOE.captionText, onScreenCaption: SHOE.captionText }).verdict).toBe('block');
    expect(planBookPageFlipPayoff({ ...BOOK, pageFlips: 2 }).verdict).toBe('block');
    expect(planBookPageFlipPayoff({ ...BOOK, otherPageTextNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planBookPageFlipPayoff({ ...BOOK, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planPlantWaterPourCheck({ ...PLANT, waterPours: 2 }).verdict).toBe('block');
    expect(planPlantWaterPourCheck({ ...PLANT, numberPlateVisible: true }).verdict).toBe('block');
    expect(planPlantWaterPourCheck({ ...PLANT, takes: 3 }).verdict).toBe('block');
    expect(planPlantWaterPourCheck({ ...PLANT, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planMirrorWipeReveal({
      ...MIRROR, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planPlantWaterPourCheck({
      ...PLANT, buyerDetail: 'stall plant rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planMirrorWipeReveal(bad).verdict).toBe('block');
      expect(planShoeLaceTieCheck(bad).verdict).toBe('block');
      expect(planBookPageFlipPayoff(bad).verdict).toBe('block');
      expect(planPlantWaterPourCheck(bad).verdict).toBe('block');
    }
  });
});

describe('batch46 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch46QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'mirror_wipe_reveal', 'shoe_lace_tie_check',
      'book_page_flip_payoff', 'plant_water_pour_check',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch46QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch46 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch46QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch46QualityForRun(RUN, {
      ...CTX,
      mirror: {
        ...MIRROR, buyerDetail: 'stall mirror 9999 paid',
        captionText: 'stall mirror 9999 paid',
        onScreenCaption: 'stall mirror 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch46QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch46QualityForRun(run,
        { mirror: 'junk', plant: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch46QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch46QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch46QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('batch46 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch46Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch46QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch46QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
  });
});
