// Batch 76 — four batch75 hunt options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// Coordinator wires the additive batch76 quality-plan field into
// server.ts separately; this file does not assert that wiring yet.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH76_QUALITY_SPECS,
  planMangroveRootTideReveal,
  planSaltPanCrystalFormReveal,
  planBambooShootSproutReveal,
  planStepwellWaterRiseReveal,
} from './batch76Options';
import {
  batch76QualityAdvisoryLines,
  planBatch76QualityForRun,
} from './batch76QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const SALT_PAN = {
  buyerDetail: STAKE,
  captionText: 'stall salt pan, rent 5000 paid',
  onScreenCaption: 'stall salt pan, rent 5000 paid',
  saltPanCrystalsForm: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, saltPanSource: 'creator_owned',
};
const BAMBOO = {
  buyerDetail: STAKE,
  captionText: 'stall bamboo shoot sprouting',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  bambooShootSprouts: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, bambooSource: 'creator_owned',
};
const STEPWELL = {
  buyerDetail: STAKE,
  captionText: 'stall stepwell water rise showing',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  stepwellWaterRises: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, stepwellSource: 'creator_owned',
};
const MANGROVE = {
  buyerDetail: STAKE,
  captionText: 'stall mangrove root, rent 5000 paid',
  onScreenCaption: 'stall mangrove root, rent 5000 paid',
  mangroveRootTideReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, mangroveSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  saltPan: SALT_PAN, bamboo: BAMBOO, stepwell: STEPWELL, mangrove: MANGROVE,
};

describe('batch76 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH76_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'salt-pan-crystal-form-reveal', 'bamboo-shoot-sprout-reveal',
      'stepwell-water-rise-reveal', 'mangrove-root-tide-reveal',
    ]);
    for (const s of BATCH76_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch76 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planSaltPanCrystalFormReveal(SALT_PAN);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall salt pan, rent 5000 paid');
    const b = planBambooShootSproutReveal(BAMBOO);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall bamboo shoot sprouting');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['stt', 'critique']);
    const c = planStepwellWaterRiseReveal(STEPWELL);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall stepwell water rise showing');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planMangroveRootTideReveal(MANGROVE);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall mangrove root, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planSaltPanCrystalFormReveal({ ...SALT_PAN, saltPanSource: 'stock' }).verdict)
      .toBe('block');
    const r = planMangroveRootTideReveal({
      ...MANGROVE, mangroveSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planBambooShootSproutReveal({
      ...BAMBOO, bambooSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planStepwellWaterRiseReveal({ ...STEPWELL, stepwellSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch76 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planSaltPanCrystalFormReveal({ ...SALT_PAN, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planSaltPanCrystalFormReveal({
      ...SALT_PAN, captionText: 'stall salt pan 9999 paid',
      onScreenCaption: 'stall salt pan 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planBambooShootSproutReveal({
      ...BAMBOO, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planMangroveRootTideReveal({
      ...MANGROVE, captionText: 'stall mangrove root ９９９９ paid',
      onScreenCaption: 'stall mangrove root ９９９９ paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planStepwellWaterRiseReveal({
      ...STEPWELL, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planBambooShootSproutReveal({
      ...BAMBOO, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planSaltPanCrystalFormReveal({ ...SALT_PAN, onScreenCaption: 'stall salt pan' }).verdict).toBe('block');
    expect(planSaltPanCrystalFormReveal({ ...SALT_PAN, saltPanCrystalsForm: 3 }).verdict).toBe('block');
    expect(planSaltPanCrystalFormReveal({ ...SALT_PAN, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planSaltPanCrystalFormReveal({ ...SALT_PAN, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planSaltPanCrystalFormReveal({ ...SALT_PAN, addressVisible: undefined }).verdict).toBe('block');
    expect(planSaltPanCrystalFormReveal({ ...SALT_PAN, facesVisible: undefined }).verdict).toBe('block');
    expect(planSaltPanCrystalFormReveal({ ...SALT_PAN, numberPlateVisible: true }).verdict).toBe('block');
    expect(planBambooShootSproutReveal({ ...BAMBOO, bambooShootSprouts: 2 }).verdict).toBe('block');
    expect(planBambooShootSproutReveal({ ...BAMBOO, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planBambooShootSproutReveal({ ...BAMBOO, facesVisible: undefined }).verdict).toBe('block');
    expect(planBambooShootSproutReveal({ ...BAMBOO, numberPlateVisible: true }).verdict).toBe('block');
    expect(planBambooShootSproutReveal({ ...BAMBOO, addressVisible: undefined }).verdict).toBe('block');
    expect(planBambooShootSproutReveal({ ...BAMBOO, payoffLine: BAMBOO.captionText, onScreenCaption: BAMBOO.captionText }).verdict).toBe('block');
    expect(planStepwellWaterRiseReveal({ ...STEPWELL, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planStepwellWaterRiseReveal({ ...STEPWELL, facesVisible: undefined }).verdict).toBe('block');
    expect(planStepwellWaterRiseReveal({ ...STEPWELL, numberPlateVisible: true }).verdict).toBe('block');
    expect(planStepwellWaterRiseReveal({ ...STEPWELL, addressVisible: undefined }).verdict).toBe('block');
    expect(planStepwellWaterRiseReveal({ ...STEPWELL, stepwellWaterRises: 2 }).verdict).toBe('block');
    expect(planStepwellWaterRiseReveal({ ...STEPWELL, payoffLine: STEPWELL.captionText, onScreenCaption: STEPWELL.captionText }).verdict).toBe('block');
    expect(planMangroveRootTideReveal({ ...MANGROVE, mangroveRootTideReveals: 2 }).verdict).toBe('block');
    expect(planMangroveRootTideReveal({ ...MANGROVE, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planMangroveRootTideReveal({ ...MANGROVE, addressVisible: true }).verdict).toBe('block');
    expect(planMangroveRootTideReveal({ ...MANGROVE, numberPlateVisible: true }).verdict).toBe('block');
    expect(planMangroveRootTideReveal({ ...MANGROVE, facesVisible: undefined }).verdict).toBe('block');
    expect(planMangroveRootTideReveal({ ...MANGROVE, takes: 3 }).verdict).toBe('block');
    expect(planMangroveRootTideReveal({ ...MANGROVE, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planSaltPanCrystalFormReveal({
      ...SALT_PAN, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planMangroveRootTideReveal({
      ...MANGROVE, buyerDetail: 'stall mangrove root rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planSaltPanCrystalFormReveal({
      ...SALT_PAN, captionText: '[stall salt pan]',
      onScreenCaption: '[stall salt pan]',
    }).verdict).toBe('block');
    expect(planMangroveRootTideReveal({
      ...MANGROVE, captionText: 'stall\u200b mangrove root, rent 5000 paid',
      onScreenCaption: 'stall\u200b mangrove root, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planSaltPanCrystalFormReveal(bad).verdict).toBe('block');
      expect(planBambooShootSproutReveal(bad).verdict).toBe('block');
      expect(planStepwellWaterRiseReveal(bad).verdict).toBe('block');
      expect(planMangroveRootTideReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch76 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch76QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'salt_pan_crystal_form_reveal', 'bamboo_shoot_sprout_reveal',
      'stepwell_water_rise_reveal', 'mangrove_root_tide_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch76QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch76 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch76QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch76QualityForRun(RUN, {
      ...CTX,
      saltPan: {
        ...SALT_PAN, buyerDetail: 'stall salt pan 9999 paid',
        captionText: 'stall salt pan 9999 paid',
        onScreenCaption: 'stall salt pan 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch76QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch76QualityForRun(run,
        { saltPan: 'junk', mangrove: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch76QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch76QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch76QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('clearance words, getter-safe and bounded inputs block fail-closed', () => {
    // Clearance claim the stake never made.
    expect(planSaltPanCrystalFormReveal({
      ...SALT_PAN, captionText: 'stall salt pan licensed 5000 paid',
      onScreenCaption: 'stall salt pan licensed 5000 paid',
    }).verdict).toBe('block');
    expect(planMangroveRootTideReveal({
      ...MANGROVE, captionText: 'stall mangrove root cleared 5000',
      onScreenCaption: 'stall mangrove root cleared 5000',
    }).verdict).toBe('block');
    // Throwing getters never escape as throws.
    const evil = { ...SALT_PAN };
    Object.defineProperty(evil, 'captionText', { get() { throw new Error('boom'); } });
    expect(planSaltPanCrystalFormReveal(evil).verdict).toBe('block');
    const evilRun = {};
    Object.defineProperty(evilRun, 'buyerDetail', { get() { throw new Error('boom'); } });
    expect(planBatch76QualityForRun(evilRun, CTX).sections
      .every((x) => x.verdict === 'block')).toBe(true);
    const evilCtx = { saltPan: evil };
    expect(planBatch76QualityForRun(RUN, evilCtx).sections[0].verdict).toBe('block');
    const evilPlan = {};
    Object.defineProperty(evilPlan, 'approvalEffect', { get() { throw new Error('boom'); } });
    expect(batch76QualityAdvisoryLines(evilPlan)[0]).toContain('block');
    // Bounded inputs: oversized text / field count block.
    expect(planSaltPanCrystalFormReveal({
      ...SALT_PAN, buyerDetail: 'stall '.repeat(120),
    }).verdict).toBe('block');
    expect(planSaltPanCrystalFormReveal({
      ...SALT_PAN, captionText: 'stall salt pan ' + 'x'.repeat(200),
      onScreenCaption: 'stall salt pan ' + 'x'.repeat(200),
    }).verdict).toBe('block');
    const wide: Record<string, unknown> = { ...SALT_PAN };
    for (let i = 0; i < 80; i++) wide[`extra${i}`] = i;
    expect(planSaltPanCrystalFormReveal(wide).verdict).toBe('block');
  });
  test('batch76 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch76Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch76QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch76QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    expect(wiring).toContain('batch76QualityAdvisoryLines');
    expect(wiring).toContain('none_advisory_only');
  });
});
