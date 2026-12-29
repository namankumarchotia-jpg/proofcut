// Batch 54 track B — four batch53 hunt options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// server.ts wiring is the parent's step, not asserted here.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH54_QUALITY_SPECS,
  planCurtainRingSlideReveal,
  planGarageDoorRumbleRise,
  planLunchboxClaspFlipOpen,
  planToolboxDrawerRattleOpen,
} from './batch54Options';
import {
  batch54QualityAdvisoryLines,
  planBatch54QualityForRun,
} from './batch54QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const TOOLBOX = {
  buyerDetail: STAKE,
  captionText: 'stall toolbox, rent 5000 paid',
  onScreenCaption: 'stall toolbox, rent 5000 paid',
  toolboxDrawerOpens: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, toolboxSource: 'creator_owned',
};
const CURTAIN = {
  buyerDetail: STAKE,
  captionText: 'stall curtain rings sliding',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  curtainRingSlides: 1, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, curtainSource: 'creator_owned',
};
const LUNCHBOX = {
  buyerDetail: STAKE,
  captionText: 'stall lunchbox clasp flipping',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  lunchboxClaspFlips: 1, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, lunchboxSource: 'creator_owned',
};
const GARAGE = {
  buyerDetail: STAKE,
  captionText: 'stall garage, rent 5000 paid',
  onScreenCaption: 'stall garage, rent 5000 paid',
  garageDoorRises: 1, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, garageSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  toolbox: TOOLBOX, curtain: CURTAIN, lunchbox: LUNCHBOX, garage: GARAGE,
};

describe('batch54 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH54_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'toolbox-drawer-rattle-open', 'curtain-ring-slide-reveal',
      'lunchbox-clasp-flip-open', 'garage-door-rumble-rise',
    ]);
    for (const s of BATCH54_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch54 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planToolboxDrawerRattleOpen(TOOLBOX);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall toolbox, rent 5000 paid');
    const b = planCurtainRingSlideReveal(CURTAIN);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall curtain rings sliding');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['stt', 'critique']);
    const c = planLunchboxClaspFlipOpen(LUNCHBOX);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall lunchbox clasp flipping');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planGarageDoorRumbleRise(GARAGE);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall garage, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planToolboxDrawerRattleOpen({ ...TOOLBOX, toolboxSource: 'stock' }).verdict)
      .toBe('block');
    const r = planGarageDoorRumbleRise({
      ...GARAGE, garageSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planCurtainRingSlideReveal({
      ...CURTAIN, curtainSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planLunchboxClaspFlipOpen({ ...LUNCHBOX, lunchboxSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch54 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planToolboxDrawerRattleOpen({ ...TOOLBOX, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planToolboxDrawerRattleOpen({
      ...TOOLBOX, captionText: 'stall toolbox 9999 paid',
      onScreenCaption: 'stall toolbox 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planCurtainRingSlideReveal({
      ...CURTAIN, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planGarageDoorRumbleRise({
      ...GARAGE, captionText: 'stall garage ９９９９ paid',
      onScreenCaption: 'stall garage ９９９９ paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planLunchboxClaspFlipOpen({
      ...LUNCHBOX, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planCurtainRingSlideReveal({
      ...CURTAIN, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planToolboxDrawerRattleOpen({ ...TOOLBOX, onScreenCaption: 'stall toolbox' }).verdict).toBe('block');
    expect(planToolboxDrawerRattleOpen({ ...TOOLBOX, toolboxDrawerOpens: 3 }).verdict).toBe('block');
    expect(planToolboxDrawerRattleOpen({ ...TOOLBOX, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planToolboxDrawerRattleOpen({ ...TOOLBOX, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planToolboxDrawerRattleOpen({ ...TOOLBOX, addressVisible: undefined }).verdict).toBe('block');
    expect(planCurtainRingSlideReveal({ ...CURTAIN, curtainRingSlides: 2 }).verdict).toBe('block');
    expect(planCurtainRingSlideReveal({ ...CURTAIN, facesVisible: undefined }).verdict).toBe('block');
    expect(planCurtainRingSlideReveal({ ...CURTAIN, numberPlateVisible: true }).verdict).toBe('block');
    expect(planCurtainRingSlideReveal({ ...CURTAIN, addressVisible: undefined }).verdict).toBe('block');
    expect(planCurtainRingSlideReveal({ ...CURTAIN, payoffLine: CURTAIN.captionText, onScreenCaption: CURTAIN.captionText }).verdict).toBe('block');
    expect(planLunchboxClaspFlipOpen({ ...LUNCHBOX, facesVisible: undefined }).verdict).toBe('block');
    expect(planLunchboxClaspFlipOpen({ ...LUNCHBOX, numberPlateVisible: true }).verdict).toBe('block');
    expect(planLunchboxClaspFlipOpen({ ...LUNCHBOX, addressVisible: undefined }).verdict).toBe('block');
    expect(planLunchboxClaspFlipOpen({ ...LUNCHBOX, lunchboxClaspFlips: 2 }).verdict).toBe('block');
    expect(planLunchboxClaspFlipOpen({ ...LUNCHBOX, payoffLine: LUNCHBOX.captionText, onScreenCaption: LUNCHBOX.captionText }).verdict).toBe('block');
    expect(planGarageDoorRumbleRise({ ...GARAGE, garageDoorRises: 2 }).verdict).toBe('block');
    expect(planGarageDoorRumbleRise({ ...GARAGE, numberPlateVisible: true }).verdict).toBe('block');
    expect(planGarageDoorRumbleRise({ ...GARAGE, takes: 3 }).verdict).toBe('block');
    expect(planGarageDoorRumbleRise({ ...GARAGE, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planToolboxDrawerRattleOpen({
      ...TOOLBOX, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planGarageDoorRumbleRise({
      ...GARAGE, buyerDetail: 'stall garage rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planToolboxDrawerRattleOpen({
      ...TOOLBOX, captionText: '[stall toolbox]',
      onScreenCaption: '[stall toolbox]',
    }).verdict).toBe('block');
    expect(planGarageDoorRumbleRise({
      ...GARAGE, captionText: 'stall\u200b garage, rent 5000 paid',
      onScreenCaption: 'stall\u200b garage, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planToolboxDrawerRattleOpen(bad).verdict).toBe('block');
      expect(planCurtainRingSlideReveal(bad).verdict).toBe('block');
      expect(planLunchboxClaspFlipOpen(bad).verdict).toBe('block');
      expect(planGarageDoorRumbleRise(bad).verdict).toBe('block');
    }
  });
});

describe('batch54 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch54QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'toolbox_drawer_rattle_open', 'curtain_ring_slide_reveal',
      'lunchbox_clasp_flip_open', 'garage_door_rumble_rise',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch54QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch54 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch54QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch54QualityForRun(RUN, {
      ...CTX,
      toolbox: {
        ...TOOLBOX, buyerDetail: 'stall toolbox 9999 paid',
        captionText: 'stall toolbox 9999 paid',
        onScreenCaption: 'stall toolbox 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch54QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch54QualityForRun(run,
        { toolbox: 'junk', garage: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch54QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch54QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch54QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('batch54 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch54Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch54QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch54QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
  });
});
