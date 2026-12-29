// Batch 75 — four batch74 hunt options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// Coordinator wires the additive batch75 quality-plan field into
// server.ts separately; this file does not assert that wiring yet.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH75_QUALITY_SPECS,
  planPotteryKilnOpenReveal,
  planWindmillSailTurnReveal,
  planGreenhouseMistClearReveal,
  planIcebergCalveSplashReveal,
} from './batch75Options';
import {
  batch75QualityAdvisoryLines,
  planBatch75QualityForRun,
} from './batch75QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const WINDMILL = {
  buyerDetail: STAKE,
  captionText: 'stall windmill, rent 5000 paid',
  onScreenCaption: 'stall windmill, rent 5000 paid',
  windmillSailTurns: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, windmillSource: 'creator_owned',
};
const GREENHOUSE = {
  buyerDetail: STAKE,
  captionText: 'stall greenhouse mist clearing',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  greenhouseMistClears: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, greenhouseSource: 'creator_owned',
};
const ICEBERG = {
  buyerDetail: STAKE,
  captionText: 'stall iceberg calve splash showing',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  icebergCalveSplashes: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, icebergSource: 'creator_owned',
};
const POTTERY = {
  buyerDetail: STAKE,
  captionText: 'stall pottery kiln, rent 5000 paid',
  onScreenCaption: 'stall pottery kiln, rent 5000 paid',
  potteryKilnOpens: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, potterySource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  windmill: WINDMILL, greenhouse: GREENHOUSE, iceberg: ICEBERG, pottery: POTTERY,
};

describe('batch75 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH75_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'windmill-sail-turn-reveal', 'greenhouse-mist-clear-reveal',
      'iceberg-calve-splash-reveal', 'pottery-kiln-open-reveal',
    ]);
    for (const s of BATCH75_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch75 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planWindmillSailTurnReveal(WINDMILL);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall windmill, rent 5000 paid');
    const b = planGreenhouseMistClearReveal(GREENHOUSE);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall greenhouse mist clearing');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['stt', 'critique']);
    const c = planIcebergCalveSplashReveal(ICEBERG);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall iceberg calve splash showing');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planPotteryKilnOpenReveal(POTTERY);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall pottery kiln, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planWindmillSailTurnReveal({ ...WINDMILL, windmillSource: 'stock' }).verdict)
      .toBe('block');
    const r = planPotteryKilnOpenReveal({
      ...POTTERY, potterySource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planGreenhouseMistClearReveal({
      ...GREENHOUSE, greenhouseSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planIcebergCalveSplashReveal({ ...ICEBERG, icebergSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch75 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planWindmillSailTurnReveal({ ...WINDMILL, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planWindmillSailTurnReveal({
      ...WINDMILL, captionText: 'stall windmill 9999 paid',
      onScreenCaption: 'stall windmill 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planGreenhouseMistClearReveal({
      ...GREENHOUSE, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planPotteryKilnOpenReveal({
      ...POTTERY, captionText: 'stall pottery kiln ９９９９ paid',
      onScreenCaption: 'stall pottery kiln ９９９９ paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planIcebergCalveSplashReveal({
      ...ICEBERG, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planGreenhouseMistClearReveal({
      ...GREENHOUSE, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planWindmillSailTurnReveal({ ...WINDMILL, onScreenCaption: 'stall windmill' }).verdict).toBe('block');
    expect(planWindmillSailTurnReveal({ ...WINDMILL, windmillSailTurns: 3 }).verdict).toBe('block');
    expect(planWindmillSailTurnReveal({ ...WINDMILL, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planWindmillSailTurnReveal({ ...WINDMILL, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planWindmillSailTurnReveal({ ...WINDMILL, addressVisible: undefined }).verdict).toBe('block');
    expect(planWindmillSailTurnReveal({ ...WINDMILL, facesVisible: undefined }).verdict).toBe('block');
    expect(planWindmillSailTurnReveal({ ...WINDMILL, numberPlateVisible: true }).verdict).toBe('block');
    expect(planGreenhouseMistClearReveal({ ...GREENHOUSE, greenhouseMistClears: 2 }).verdict).toBe('block');
    expect(planGreenhouseMistClearReveal({ ...GREENHOUSE, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planGreenhouseMistClearReveal({ ...GREENHOUSE, facesVisible: undefined }).verdict).toBe('block');
    expect(planGreenhouseMistClearReveal({ ...GREENHOUSE, numberPlateVisible: true }).verdict).toBe('block');
    expect(planGreenhouseMistClearReveal({ ...GREENHOUSE, addressVisible: undefined }).verdict).toBe('block');
    expect(planGreenhouseMistClearReveal({ ...GREENHOUSE, payoffLine: GREENHOUSE.captionText, onScreenCaption: GREENHOUSE.captionText }).verdict).toBe('block');
    expect(planIcebergCalveSplashReveal({ ...ICEBERG, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planIcebergCalveSplashReveal({ ...ICEBERG, facesVisible: undefined }).verdict).toBe('block');
    expect(planIcebergCalveSplashReveal({ ...ICEBERG, numberPlateVisible: true }).verdict).toBe('block');
    expect(planIcebergCalveSplashReveal({ ...ICEBERG, addressVisible: undefined }).verdict).toBe('block');
    expect(planIcebergCalveSplashReveal({ ...ICEBERG, icebergCalveSplashes: 2 }).verdict).toBe('block');
    expect(planIcebergCalveSplashReveal({ ...ICEBERG, payoffLine: ICEBERG.captionText, onScreenCaption: ICEBERG.captionText }).verdict).toBe('block');
    expect(planPotteryKilnOpenReveal({ ...POTTERY, potteryKilnOpens: 2 }).verdict).toBe('block');
    expect(planPotteryKilnOpenReveal({ ...POTTERY, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planPotteryKilnOpenReveal({ ...POTTERY, addressVisible: true }).verdict).toBe('block');
    expect(planPotteryKilnOpenReveal({ ...POTTERY, numberPlateVisible: true }).verdict).toBe('block');
    expect(planPotteryKilnOpenReveal({ ...POTTERY, facesVisible: undefined }).verdict).toBe('block');
    expect(planPotteryKilnOpenReveal({ ...POTTERY, takes: 3 }).verdict).toBe('block');
    expect(planPotteryKilnOpenReveal({ ...POTTERY, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planWindmillSailTurnReveal({
      ...WINDMILL, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planPotteryKilnOpenReveal({
      ...POTTERY, buyerDetail: 'stall pottery kiln rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planWindmillSailTurnReveal({
      ...WINDMILL, captionText: '[stall windmill]',
      onScreenCaption: '[stall windmill]',
    }).verdict).toBe('block');
    expect(planPotteryKilnOpenReveal({
      ...POTTERY, captionText: 'stall\u200b pottery kiln, rent 5000 paid',
      onScreenCaption: 'stall\u200b pottery kiln, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planWindmillSailTurnReveal(bad).verdict).toBe('block');
      expect(planGreenhouseMistClearReveal(bad).verdict).toBe('block');
      expect(planIcebergCalveSplashReveal(bad).verdict).toBe('block');
      expect(planPotteryKilnOpenReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch75 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch75QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'windmill_sail_turn_reveal', 'greenhouse_mist_clear_reveal',
      'iceberg_calve_splash_reveal', 'pottery_kiln_open_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch75QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch75 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch75QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch75QualityForRun(RUN, {
      ...CTX,
      windmill: {
        ...WINDMILL, buyerDetail: 'stall windmill 9999 paid',
        captionText: 'stall windmill 9999 paid',
        onScreenCaption: 'stall windmill 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch75QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch75QualityForRun(run,
        { windmill: 'junk', pottery: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch75QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch75QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch75QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('clearance words, getter-safe and bounded inputs block fail-closed', () => {
    // Clearance claim the stake never made.
    expect(planWindmillSailTurnReveal({
      ...WINDMILL, captionText: 'stall windmill licensed 5000 paid',
      onScreenCaption: 'stall windmill licensed 5000 paid',
    }).verdict).toBe('block');
    expect(planPotteryKilnOpenReveal({
      ...POTTERY, captionText: 'stall pottery kiln cleared 5000',
      onScreenCaption: 'stall pottery kiln cleared 5000',
    }).verdict).toBe('block');
    // Throwing getters never escape as throws.
    const evil = { ...WINDMILL };
    Object.defineProperty(evil, 'captionText', { get() { throw new Error('boom'); } });
    expect(planWindmillSailTurnReveal(evil).verdict).toBe('block');
    const evilRun = {};
    Object.defineProperty(evilRun, 'buyerDetail', { get() { throw new Error('boom'); } });
    expect(planBatch75QualityForRun(evilRun, CTX).sections
      .every((x) => x.verdict === 'block')).toBe(true);
    const evilCtx = { windmill: evil };
    expect(planBatch75QualityForRun(RUN, evilCtx).sections[0].verdict).toBe('block');
    const evilPlan = {};
    Object.defineProperty(evilPlan, 'approvalEffect', { get() { throw new Error('boom'); } });
    expect(batch75QualityAdvisoryLines(evilPlan)[0]).toContain('block');
    // Bounded inputs: oversized text / field count block.
    expect(planWindmillSailTurnReveal({
      ...WINDMILL, buyerDetail: 'stall '.repeat(120),
    }).verdict).toBe('block');
    expect(planWindmillSailTurnReveal({
      ...WINDMILL, captionText: 'stall windmill ' + 'x'.repeat(200),
      onScreenCaption: 'stall windmill ' + 'x'.repeat(200),
    }).verdict).toBe('block');
    const wide: Record<string, unknown> = { ...WINDMILL };
    for (let i = 0; i < 80; i++) wide[`extra${i}`] = i;
    expect(planWindmillSailTurnReveal(wide).verdict).toBe('block');
  });
  test('batch75 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch75Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch75QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch75QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    expect(wiring).toContain('batch75QualityAdvisoryLines');
    expect(wiring).toContain('none_advisory_only');
  });
});
