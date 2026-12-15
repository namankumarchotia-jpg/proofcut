// Batch 66 track B — four batch65 hunt options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// server.ts carries the additive batch66 quality-plan field.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH66_QUALITY_SPECS,
  planWaterwheelSluiceOpenReveal,
  planSundialGnomonShadowSweepReveal,
  planTideMillWheelTurnReveal,
  planHotAirBalloonBurnerFlareReveal,
} from './batch66Options';
import {
  batch66QualityAdvisoryLines,
  planBatch66QualityForRun,
} from './batch66QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const SUNDIAL = {
  buyerDetail: STAKE,
  captionText: 'stall sundial gnomon shadow, rent 5000 paid',
  onScreenCaption: 'stall sundial gnomon shadow, rent 5000 paid',
  sundialGnomonShadowSweeps: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, sundialSource: 'creator_owned',
};
const TIDEMILL = {
  buyerDetail: STAKE,
  captionText: 'stall tide mill wheel turning',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  tideMillWheelTurns: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, tideMillSource: 'creator_owned',
};
const HOTAIRBALLOON = {
  buyerDetail: STAKE,
  captionText: 'stall hot air balloon burner flareing',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  hotAirBalloonBurnerFlares: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, hotAirBalloonSource: 'creator_owned',
};
const WATERWHEEL = {
  buyerDetail: STAKE,
  captionText: 'stall waterwheel sluice, rent 5000 paid',
  onScreenCaption: 'stall waterwheel sluice, rent 5000 paid',
  waterwheelSluiceOpenings: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, waterwheelSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  sundial: SUNDIAL, tideMill: TIDEMILL, hotAirBalloon: HOTAIRBALLOON, waterwheel: WATERWHEEL,
};

describe('batch66 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH66_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'sundial-gnomon-shadow-sweep-reveal', 'tide-mill-wheel-turn-reveal',
      'hot-air-balloon-burner-flare-reveal', 'waterwheel-sluice-open-reveal',
    ]);
    for (const s of BATCH66_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch66 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planSundialGnomonShadowSweepReveal(SUNDIAL);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall sundial gnomon shadow, rent 5000 paid');
    const b = planTideMillWheelTurnReveal(TIDEMILL);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall tide mill wheel turning');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['stt', 'critique']);
    const c = planHotAirBalloonBurnerFlareReveal(HOTAIRBALLOON);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall hot air balloon burner flareing');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planWaterwheelSluiceOpenReveal(WATERWHEEL);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall waterwheel sluice, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planSundialGnomonShadowSweepReveal({ ...SUNDIAL, sundialSource: 'stock' }).verdict)
      .toBe('block');
    const r = planWaterwheelSluiceOpenReveal({
      ...WATERWHEEL, waterwheelSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planTideMillWheelTurnReveal({
      ...TIDEMILL, tideMillSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planHotAirBalloonBurnerFlareReveal({ ...HOTAIRBALLOON, hotAirBalloonSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch66 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planSundialGnomonShadowSweepReveal({ ...SUNDIAL, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planSundialGnomonShadowSweepReveal({
      ...SUNDIAL, captionText: 'stall sundial gnomon shadow 9999 paid',
      onScreenCaption: 'stall sundial gnomon shadow 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planTideMillWheelTurnReveal({
      ...TIDEMILL, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planWaterwheelSluiceOpenReveal({
      ...WATERWHEEL, captionText: 'stall waterwheel sluice ９９９９ paid',
      onScreenCaption: 'stall waterwheel sluice ９９９９ paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planHotAirBalloonBurnerFlareReveal({
      ...HOTAIRBALLOON, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planTideMillWheelTurnReveal({
      ...TIDEMILL, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planSundialGnomonShadowSweepReveal({ ...SUNDIAL, onScreenCaption: 'stall sundial gnomon shadow' }).verdict).toBe('block');
    expect(planSundialGnomonShadowSweepReveal({ ...SUNDIAL, sundialGnomonShadowSweeps: 3 }).verdict).toBe('block');
    expect(planSundialGnomonShadowSweepReveal({ ...SUNDIAL, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planSundialGnomonShadowSweepReveal({ ...SUNDIAL, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planSundialGnomonShadowSweepReveal({ ...SUNDIAL, addressVisible: undefined }).verdict).toBe('block');
    expect(planSundialGnomonShadowSweepReveal({ ...SUNDIAL, facesVisible: undefined }).verdict).toBe('block');
    expect(planSundialGnomonShadowSweepReveal({ ...SUNDIAL, numberPlateVisible: true }).verdict).toBe('block');
    expect(planTideMillWheelTurnReveal({ ...TIDEMILL, tideMillWheelTurns: 2 }).verdict).toBe('block');
    expect(planTideMillWheelTurnReveal({ ...TIDEMILL, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planTideMillWheelTurnReveal({ ...TIDEMILL, facesVisible: undefined }).verdict).toBe('block');
    expect(planTideMillWheelTurnReveal({ ...TIDEMILL, numberPlateVisible: true }).verdict).toBe('block');
    expect(planTideMillWheelTurnReveal({ ...TIDEMILL, addressVisible: undefined }).verdict).toBe('block');
    expect(planTideMillWheelTurnReveal({ ...TIDEMILL, payoffLine: TIDEMILL.captionText, onScreenCaption: TIDEMILL.captionText }).verdict).toBe('block');
    expect(planHotAirBalloonBurnerFlareReveal({ ...HOTAIRBALLOON, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planHotAirBalloonBurnerFlareReveal({ ...HOTAIRBALLOON, facesVisible: undefined }).verdict).toBe('block');
    expect(planHotAirBalloonBurnerFlareReveal({ ...HOTAIRBALLOON, numberPlateVisible: true }).verdict).toBe('block');
    expect(planHotAirBalloonBurnerFlareReveal({ ...HOTAIRBALLOON, addressVisible: undefined }).verdict).toBe('block');
    expect(planHotAirBalloonBurnerFlareReveal({ ...HOTAIRBALLOON, hotAirBalloonBurnerFlares: 2 }).verdict).toBe('block');
    expect(planHotAirBalloonBurnerFlareReveal({ ...HOTAIRBALLOON, payoffLine: HOTAIRBALLOON.captionText, onScreenCaption: HOTAIRBALLOON.captionText }).verdict).toBe('block');
    expect(planWaterwheelSluiceOpenReveal({ ...WATERWHEEL, waterwheelSluiceOpenings: 2 }).verdict).toBe('block');
    expect(planWaterwheelSluiceOpenReveal({ ...WATERWHEEL, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planWaterwheelSluiceOpenReveal({ ...WATERWHEEL, addressVisible: true }).verdict).toBe('block');
    expect(planWaterwheelSluiceOpenReveal({ ...WATERWHEEL, numberPlateVisible: true }).verdict).toBe('block');
    expect(planWaterwheelSluiceOpenReveal({ ...WATERWHEEL, facesVisible: undefined }).verdict).toBe('block');
    expect(planWaterwheelSluiceOpenReveal({ ...WATERWHEEL, takes: 3 }).verdict).toBe('block');
    expect(planWaterwheelSluiceOpenReveal({ ...WATERWHEEL, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planSundialGnomonShadowSweepReveal({
      ...SUNDIAL, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planWaterwheelSluiceOpenReveal({
      ...WATERWHEEL, buyerDetail: 'stall waterwheel sluice rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planSundialGnomonShadowSweepReveal({
      ...SUNDIAL, captionText: '[stall sundial gnomon shadow]',
      onScreenCaption: '[stall sundial gnomon shadow]',
    }).verdict).toBe('block');
    expect(planWaterwheelSluiceOpenReveal({
      ...WATERWHEEL, captionText: 'stall\u200b waterwheel sluice, rent 5000 paid',
      onScreenCaption: 'stall\u200b waterwheel sluice, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planSundialGnomonShadowSweepReveal(bad).verdict).toBe('block');
      expect(planTideMillWheelTurnReveal(bad).verdict).toBe('block');
      expect(planHotAirBalloonBurnerFlareReveal(bad).verdict).toBe('block');
      expect(planWaterwheelSluiceOpenReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch66 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch66QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'sundial_gnomon_shadow_sweep_reveal', 'tide_mill_wheel_turn_reveal',
      'hot_air_balloon_burner_flare_reveal', 'waterwheel_sluice_open_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch66QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch66 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch66QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch66QualityForRun(RUN, {
      ...CTX,
      sundial: {
        ...SUNDIAL, buyerDetail: 'stall sundial gnomon shadow 9999 paid',
        captionText: 'stall sundial gnomon shadow 9999 paid',
        onScreenCaption: 'stall sundial gnomon shadow 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch66QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch66QualityForRun(run,
        { sundial: 'junk', waterwheel: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch66QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch66QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch66QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('batch66 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch66Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch66QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch66QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch66QualityForRun');
    expect(server).toContain('batch66');
  });
});
