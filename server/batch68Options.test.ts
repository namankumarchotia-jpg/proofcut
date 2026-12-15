// Batch 68 track B — four batch68 hunt options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// server.ts carries the additive batch68 quality-plan field.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH68_QUALITY_SPECS,
  planPotteryWheelCentreReveal,
  planCarouselHorsePoleRiseReveal,
  planClockPendulumSwingReveal,
  planLoomShuttlePassReveal,
} from './batch68Options';
import {
  batch68QualityAdvisoryLines,
  planBatch68QualityForRun,
} from './batch68QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const CAROUSEL = {
  buyerDetail: STAKE,
  captionText: 'stall carousel horse, rent 5000 paid',
  onScreenCaption: 'stall carousel horse, rent 5000 paid',
  carouselHorsePoleRises: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, carouselSource: 'creator_owned',
};
const CLOCK = {
  buyerDetail: STAKE,
  captionText: 'stall clock pendulum swinging',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  clockPendulumSwings: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, clockSource: 'creator_owned',
};
const LOOM = {
  buyerDetail: STAKE,
  captionText: 'stall loom shuttle passing',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  loomShuttlePasses: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, loomSource: 'creator_owned',
};
const POTTERY = {
  buyerDetail: STAKE,
  captionText: 'stall pottery wheel, rent 5000 paid',
  onScreenCaption: 'stall pottery wheel, rent 5000 paid',
  potteryWheelCentres: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, potterySource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  carousel: CAROUSEL, clock: CLOCK, loom: LOOM, pottery: POTTERY,
};

describe('batch68 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH68_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'carousel-horse-pole-rise-reveal', 'clock-pendulum-swing-reveal',
      'loom-shuttle-pass-reveal', 'pottery-wheel-centre-reveal',
    ]);
    for (const s of BATCH68_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch68 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planCarouselHorsePoleRiseReveal(CAROUSEL);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall carousel horse, rent 5000 paid');
    const b = planClockPendulumSwingReveal(CLOCK);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall clock pendulum swinging');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['stt', 'critique']);
    const c = planLoomShuttlePassReveal(LOOM);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall loom shuttle passing');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planPotteryWheelCentreReveal(POTTERY);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall pottery wheel, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planCarouselHorsePoleRiseReveal({ ...CAROUSEL, carouselSource: 'stock' }).verdict)
      .toBe('block');
    const r = planPotteryWheelCentreReveal({
      ...POTTERY, potterySource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planClockPendulumSwingReveal({
      ...CLOCK, clockSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planLoomShuttlePassReveal({ ...LOOM, loomSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch68 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planCarouselHorsePoleRiseReveal({ ...CAROUSEL, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planCarouselHorsePoleRiseReveal({
      ...CAROUSEL, captionText: 'stall carousel horse 9999 paid',
      onScreenCaption: 'stall carousel horse 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planClockPendulumSwingReveal({
      ...CLOCK, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planPotteryWheelCentreReveal({
      ...POTTERY, captionText: 'stall pottery wheel ９９９９ paid',
      onScreenCaption: 'stall pottery wheel ９９９９ paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planLoomShuttlePassReveal({
      ...LOOM, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planClockPendulumSwingReveal({
      ...CLOCK, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planCarouselHorsePoleRiseReveal({ ...CAROUSEL, onScreenCaption: 'stall carousel horse' }).verdict).toBe('block');
    expect(planCarouselHorsePoleRiseReveal({ ...CAROUSEL, carouselHorsePoleRises: 3 }).verdict).toBe('block');
    expect(planCarouselHorsePoleRiseReveal({ ...CAROUSEL, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planCarouselHorsePoleRiseReveal({ ...CAROUSEL, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planCarouselHorsePoleRiseReveal({ ...CAROUSEL, addressVisible: undefined }).verdict).toBe('block');
    expect(planCarouselHorsePoleRiseReveal({ ...CAROUSEL, facesVisible: undefined }).verdict).toBe('block');
    expect(planCarouselHorsePoleRiseReveal({ ...CAROUSEL, numberPlateVisible: true }).verdict).toBe('block');
    expect(planClockPendulumSwingReveal({ ...CLOCK, clockPendulumSwings: 2 }).verdict).toBe('block');
    expect(planClockPendulumSwingReveal({ ...CLOCK, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planClockPendulumSwingReveal({ ...CLOCK, facesVisible: undefined }).verdict).toBe('block');
    expect(planClockPendulumSwingReveal({ ...CLOCK, numberPlateVisible: true }).verdict).toBe('block');
    expect(planClockPendulumSwingReveal({ ...CLOCK, addressVisible: undefined }).verdict).toBe('block');
    expect(planClockPendulumSwingReveal({ ...CLOCK, payoffLine: CLOCK.captionText, onScreenCaption: CLOCK.captionText }).verdict).toBe('block');
    expect(planLoomShuttlePassReveal({ ...LOOM, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planLoomShuttlePassReveal({ ...LOOM, facesVisible: undefined }).verdict).toBe('block');
    expect(planLoomShuttlePassReveal({ ...LOOM, numberPlateVisible: true }).verdict).toBe('block');
    expect(planLoomShuttlePassReveal({ ...LOOM, addressVisible: undefined }).verdict).toBe('block');
    expect(planLoomShuttlePassReveal({ ...LOOM, loomShuttlePasses: 2 }).verdict).toBe('block');
    expect(planLoomShuttlePassReveal({ ...LOOM, payoffLine: LOOM.captionText, onScreenCaption: LOOM.captionText }).verdict).toBe('block');
    expect(planPotteryWheelCentreReveal({ ...POTTERY, potteryWheelCentres: 2 }).verdict).toBe('block');
    expect(planPotteryWheelCentreReveal({ ...POTTERY, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planPotteryWheelCentreReveal({ ...POTTERY, addressVisible: true }).verdict).toBe('block');
    expect(planPotteryWheelCentreReveal({ ...POTTERY, numberPlateVisible: true }).verdict).toBe('block');
    expect(planPotteryWheelCentreReveal({ ...POTTERY, facesVisible: undefined }).verdict).toBe('block');
    expect(planPotteryWheelCentreReveal({ ...POTTERY, takes: 3 }).verdict).toBe('block');
    expect(planPotteryWheelCentreReveal({ ...POTTERY, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planCarouselHorsePoleRiseReveal({
      ...CAROUSEL, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planPotteryWheelCentreReveal({
      ...POTTERY, buyerDetail: 'stall pottery wheel rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planCarouselHorsePoleRiseReveal({
      ...CAROUSEL, captionText: '[stall carousel horse]',
      onScreenCaption: '[stall carousel horse]',
    }).verdict).toBe('block');
    expect(planPotteryWheelCentreReveal({
      ...POTTERY, captionText: 'stall\u200b pottery wheel, rent 5000 paid',
      onScreenCaption: 'stall\u200b pottery wheel, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planCarouselHorsePoleRiseReveal(bad).verdict).toBe('block');
      expect(planClockPendulumSwingReveal(bad).verdict).toBe('block');
      expect(planLoomShuttlePassReveal(bad).verdict).toBe('block');
      expect(planPotteryWheelCentreReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch68 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch68QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'carousel_horse_pole_rise_reveal', 'clock_pendulum_swing_reveal',
      'loom_shuttle_pass_reveal', 'pottery_wheel_centre_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch68QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch68 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch68QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch68QualityForRun(RUN, {
      ...CTX,
      carousel: {
        ...CAROUSEL, buyerDetail: 'stall carousel horse 9999 paid',
        captionText: 'stall carousel horse 9999 paid',
        onScreenCaption: 'stall carousel horse 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch68QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch68QualityForRun(run,
        { carousel: 'junk', pottery: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch68QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch68QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch68QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('batch68 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch68Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch68QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch68QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch68QualityForRun');
    expect(server).toContain('batch68');
  });
});
