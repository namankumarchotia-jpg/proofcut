// Batch 85 — four batch84 hunt options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// Not wired into server.ts here (local only); wiring assertions
// below cover the advisory adapter directly.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH85_QUALITY_SPECS,
  planCaveSwiftExitReveal,
  planBadgerSettEmergeReveal,
  planLynxSnowTrailReveal,
  planOrchidBeeArriveReveal,
} from './batch85Options';
import {
  batch85QualityAdvisoryLines,
  planBatch85QualityForRun,
} from './batch85QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const BADGER = {
  buyerDetail: STAKE,
  captionText: 'stall badger sett emerge, rent 5000 paid',
  onScreenCaption: 'stall badger sett emerge, rent 5000 paid',
  badgerSettEmerges: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, badgerSource: 'creator_owned',
};
const LYNX = {
  buyerDetail: STAKE,
  captionText: 'stall lynx snow trail showing',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  lynxSnowTrailReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, lynxSource: 'creator_owned',
};
const ORCHID = {
  buyerDetail: STAKE,
  captionText: 'stall orchid bee showing',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  orchidBeeArrives: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, orchidSource: 'creator_owned',
};
const CAVESWIFT = {
  buyerDetail: STAKE,
  captionText: 'stall cave swift, rent 5000 paid',
  onScreenCaption: 'stall cave swift, rent 5000 paid',
  caveSwiftExits: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, caveSwiftSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  badger: BADGER, lynx: LYNX, orchid: ORCHID, caveSwift: CAVESWIFT,
};

describe('batch85 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH85_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'badger-sett-emerge-reveal', 'lynx-snow-trail-reveal',
      'orchid-bee-arrive-reveal', 'cave-swift-exit-reveal',
    ]);
    for (const s of BATCH85_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch85 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planBadgerSettEmergeReveal(BADGER);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall badger sett emerge, rent 5000 paid');
    const b = planLynxSnowTrailReveal(LYNX);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall lynx snow trail showing');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['stt', 'critique']);
    const c = planOrchidBeeArriveReveal(ORCHID);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall orchid bee showing');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planCaveSwiftExitReveal(CAVESWIFT);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall cave swift, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planBadgerSettEmergeReveal({ ...BADGER, badgerSource: 'stock' }).verdict)
      .toBe('block');
    const r = planCaveSwiftExitReveal({
      ...CAVESWIFT, caveSwiftSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planLynxSnowTrailReveal({
      ...LYNX, lynxSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planOrchidBeeArriveReveal({ ...ORCHID, orchidSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch85 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planBadgerSettEmergeReveal({ ...BADGER, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planBadgerSettEmergeReveal({
      ...BADGER, captionText: 'stall badger sett emerge 9999 paid',
      onScreenCaption: 'stall badger sett emerge 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planLynxSnowTrailReveal({
      ...LYNX, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planCaveSwiftExitReveal({
      ...CAVESWIFT, captionText: 'stall cave swift ９９９９ paid',
      onScreenCaption: 'stall cave swift ９９９９ paid',
    }).verdict).toBe('block');
    // Osmanya + mathematical-bold figures not in buyerDetail.
    expect(planLynxSnowTrailReveal({
      ...LYNX, payoffLine: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
      onScreenCaption: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
    }).verdict).toBe('block');
    expect(planCaveSwiftExitReveal({
      ...CAVESWIFT, captionText: 'stall cave swift \u{1d7eb}\u{1d7eb} paid',
      onScreenCaption: 'stall cave swift \u{1d7eb}\u{1d7eb} paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planOrchidBeeArriveReveal({
      ...ORCHID, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planLynxSnowTrailReveal({
      ...LYNX, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planBadgerSettEmergeReveal({ ...BADGER, onScreenCaption: 'stall badger sett emerge' }).verdict).toBe('block');
    expect(planBadgerSettEmergeReveal({ ...BADGER, badgerSettEmerges: 3 }).verdict).toBe('block');
    expect(planBadgerSettEmergeReveal({ ...BADGER, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planBadgerSettEmergeReveal({ ...BADGER, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planBadgerSettEmergeReveal({ ...BADGER, addressVisible: undefined }).verdict).toBe('block');
    expect(planBadgerSettEmergeReveal({ ...BADGER, facesVisible: undefined }).verdict).toBe('block');
    expect(planBadgerSettEmergeReveal({ ...BADGER, numberPlateVisible: true }).verdict).toBe('block');
    expect(planLynxSnowTrailReveal({ ...LYNX, lynxSnowTrailReveals: 2 }).verdict).toBe('block');
    expect(planLynxSnowTrailReveal({ ...LYNX, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planLynxSnowTrailReveal({ ...LYNX, facesVisible: undefined }).verdict).toBe('block');
    expect(planLynxSnowTrailReveal({ ...LYNX, numberPlateVisible: true }).verdict).toBe('block');
    expect(planLynxSnowTrailReveal({ ...LYNX, addressVisible: undefined }).verdict).toBe('block');
    expect(planLynxSnowTrailReveal({ ...LYNX, payoffLine: LYNX.captionText, onScreenCaption: LYNX.captionText }).verdict).toBe('block');
    expect(planOrchidBeeArriveReveal({ ...ORCHID, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planOrchidBeeArriveReveal({ ...ORCHID, facesVisible: undefined }).verdict).toBe('block');
    expect(planOrchidBeeArriveReveal({ ...ORCHID, numberPlateVisible: true }).verdict).toBe('block');
    expect(planOrchidBeeArriveReveal({ ...ORCHID, addressVisible: undefined }).verdict).toBe('block');
    expect(planOrchidBeeArriveReveal({ ...ORCHID, orchidBeeArrives: 2 }).verdict).toBe('block');
    expect(planOrchidBeeArriveReveal({ ...ORCHID, payoffLine: ORCHID.captionText, onScreenCaption: ORCHID.captionText }).verdict).toBe('block');
    expect(planCaveSwiftExitReveal({ ...CAVESWIFT, caveSwiftExits: 2 }).verdict).toBe('block');
    expect(planCaveSwiftExitReveal({ ...CAVESWIFT, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planCaveSwiftExitReveal({ ...CAVESWIFT, addressVisible: true }).verdict).toBe('block');
    expect(planCaveSwiftExitReveal({ ...CAVESWIFT, numberPlateVisible: true }).verdict).toBe('block');
    expect(planCaveSwiftExitReveal({ ...CAVESWIFT, facesVisible: undefined }).verdict).toBe('block');
    expect(planCaveSwiftExitReveal({ ...CAVESWIFT, takes: 3 }).verdict).toBe('block');
    expect(planCaveSwiftExitReveal({ ...CAVESWIFT, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planBadgerSettEmergeReveal({
      ...BADGER, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planCaveSwiftExitReveal({
      ...CAVESWIFT, buyerDetail: 'stall cave swift rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Spelled-out phone sequence in buyerDetail blocks.
    expect(planCaveSwiftExitReveal({
      ...CAVESWIFT,
      buyerDetail: 'stall cave swift rent 5000 paid nine eight seven six five four',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planBadgerSettEmergeReveal({
      ...BADGER, captionText: '[stall badger sett emerge]',
      onScreenCaption: '[stall badger sett emerge]',
    }).verdict).toBe('block');
    expect(planCaveSwiftExitReveal({
      ...CAVESWIFT, captionText: 'stall\u200b cave swift, rent 5000 paid',
      onScreenCaption: 'stall\u200b cave swift, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planBadgerSettEmergeReveal(bad).verdict).toBe('block');
      expect(planLynxSnowTrailReveal(bad).verdict).toBe('block');
      expect(planOrchidBeeArriveReveal(bad).verdict).toBe('block');
      expect(planCaveSwiftExitReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch85 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch85QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'badger_sett_emerge_reveal', 'lynx_snow_trail_reveal',
      'orchid_bee_arrive_reveal', 'cave_swift_exit_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch85QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch85 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch85QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch85QualityForRun(RUN, {
      ...CTX,
      badger: {
        ...BADGER, buyerDetail: 'stall badger sett emerge 9999 paid',
        captionText: 'stall badger sett emerge 9999 paid',
        onScreenCaption: 'stall badger sett emerge 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch85QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch85QualityForRun(run,
        { badger: 'junk', caveSwift: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch85QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch85QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch85QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('clearance words, getter-safe and bounded inputs block fail-closed', () => {
    // Clearance claim the stake never made.
    expect(planBadgerSettEmergeReveal({
      ...BADGER, captionText: 'stall badger sett emerge licensed 5000 paid',
      onScreenCaption: 'stall badger sett emerge licensed 5000 paid',
    }).verdict).toBe('block');
    expect(planCaveSwiftExitReveal({
      ...CAVESWIFT, captionText: 'stall cave swift cleared 5000',
      onScreenCaption: 'stall cave swift cleared 5000',
    }).verdict).toBe('block');
    // Throwing getters never escape as throws.
    const evil = { ...BADGER };
    Object.defineProperty(evil, 'captionText', { get() { throw new Error('boom'); } });
    expect(planBadgerSettEmergeReveal(evil).verdict).toBe('block');
    const evilRun = {};
    Object.defineProperty(evilRun, 'buyerDetail', { get() { throw new Error('boom'); } });
    expect(planBatch85QualityForRun(evilRun, CTX).sections
      .every((x) => x.verdict === 'block')).toBe(true);
    const evilCtx = { badger: evil };
    expect(planBatch85QualityForRun(RUN, evilCtx).sections[0].verdict).toBe('block');
    const evilPlan = {};
    Object.defineProperty(evilPlan, 'approvalEffect', { get() { throw new Error('boom'); } });
    expect(batch85QualityAdvisoryLines(evilPlan)[0]).toContain('block');
    // Bounded inputs: oversized text / field count block.
    expect(planBadgerSettEmergeReveal({
      ...BADGER, buyerDetail: 'stall '.repeat(120),
    }).verdict).toBe('block');
    expect(planBadgerSettEmergeReveal({
      ...BADGER, captionText: 'stall badger sett emerge ' + 'x'.repeat(200),
      onScreenCaption: 'stall badger sett emerge ' + 'x'.repeat(200),
    }).verdict).toBe('block');
    const wide: Record<string, unknown> = { ...BADGER };
    for (let i = 0; i < 80; i++) wide[`extra${i}`] = i;
    expect(planBadgerSettEmergeReveal(wide).verdict).toBe('block');
  });
  test('batch85 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch85Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch85QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch85QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    expect(wiring).toContain('batch85QualityAdvisoryLines');
    expect(wiring).toContain('none_advisory_only');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch85QualityForRun');
    expect(server).toContain('batch84, batch85, batch86, batch87, batch88, batch89, batch90, batch91, batch92, batch93, batch94, batch95, batch96, batch97, batch98, batch99, batch100, batch101, batch102, batch103, batch104, batch105, batch106, batch107, batch108, batch109, batch110, batch111, batch112, batch113, batch114, batch115, batch116, batch117, batch118, batch119, batch120, batch121, batch122, batch123, batch124 })');
  });
});
