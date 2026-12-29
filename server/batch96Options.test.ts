// Batch 96 — four quality options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// Wired additively into server.ts quality-plan (batch96 field);
// wiring assertions below cover the advisory adapter + server pin.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH96_QUALITY_SPECS,
  planThornyDevilSpineShuffleReveal,
  planWombatBurrowEmergeReveal,
  planPlatypusBillSweepReveal,
  planSugarGliderGlideReveal,
} from './batch96Options';
import {
  batch96QualityAdvisoryLines,
  planBatch96QualityForRun,
} from './batch96QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const WOMBAT = {
  buyerDetail: STAKE,
  captionText: 'stall wombat burrow emerge reveal, rent 5000 paid',
  onScreenCaption: 'stall wombat burrow emerge reveal, rent 5000 paid',
  wombatBurrowEmergeReveals: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, wombatSource: 'creator_owned',
};
const PLATYPUS = {
  buyerDetail: STAKE,
  captionText: 'stall platypus bill sweep showing',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  platypusBillSweepReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, platypusSource: 'creator_owned',
};
const SUGAR_GLIDER = {
  buyerDetail: STAKE,
  captionText: 'stall sugar glider glide showing',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  sugarGliderGlideReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, sugarGliderSource: 'creator_owned',
};
const THORNY_DEVIL = {
  buyerDetail: STAKE,
  captionText: 'stall thorny devil spine shuffle, rent 5000 paid',
  onScreenCaption: 'stall thorny devil spine shuffle, rent 5000 paid',
  thornyDevilSpineShuffles: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, thornyDevilSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  wombat: WOMBAT, platypus: PLATYPUS, sugarGlider: SUGAR_GLIDER, thornyDevil: THORNY_DEVIL,
};

describe('batch96 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH96_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'wombat-burrow-emerge-reveal', 'platypus-bill-sweep-reveal',
      'sugar-glider-glide-reveal', 'thorny-devil-spine-shuffle-reveal',
    ]);
    expect(BATCH96_QUALITY_SPECS.map((s) => s.driver)).toEqual([
      'hook/creator material', 'retention/sound-off',
      'hook/saveability', 'originality/retention',
    ]);
    expect(BATCH96_QUALITY_SPECS.map((s) => s.liveQuotaLanes)).toEqual([
      ['critique'], ['generation', 'critique'], ['critique'], ['critique'],
    ]);
    for (const s of BATCH96_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch96 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planWombatBurrowEmergeReveal(WOMBAT);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall wombat burrow emerge reveal, rent 5000 paid');
    const b = planPlatypusBillSweepReveal(PLATYPUS);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall platypus bill sweep showing');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['generation', 'critique']);
    const c = planSugarGliderGlideReveal(SUGAR_GLIDER);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall sugar glider glide showing');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planThornyDevilSpineShuffleReveal(THORNY_DEVIL);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall thorny devil spine shuffle, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planWombatBurrowEmergeReveal({ ...WOMBAT, wombatSource: 'stock' }).verdict)
      .toBe('block');
    const r = planThornyDevilSpineShuffleReveal({
      ...THORNY_DEVIL, thornyDevilSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planPlatypusBillSweepReveal({
      ...PLATYPUS, platypusSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planSugarGliderGlideReveal({ ...SUGAR_GLIDER, sugarGliderSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch96 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planWombatBurrowEmergeReveal({ ...WOMBAT, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planWombatBurrowEmergeReveal({
      ...WOMBAT, captionText: 'stall wombat burrow emerge reveal 9999 paid',
      onScreenCaption: 'stall wombat burrow emerge reveal 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planPlatypusBillSweepReveal({
      ...PLATYPUS, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planThornyDevilSpineShuffleReveal({
      ...THORNY_DEVIL, captionText: 'stall thorny devil spine shuffle ９９９９ paid',
      onScreenCaption: 'stall thorny devil spine shuffle ９９９９ paid',
    }).verdict).toBe('block');
    // Osmanya + mathematical-bold figures not in buyerDetail.
    expect(planPlatypusBillSweepReveal({
      ...PLATYPUS, payoffLine: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
      onScreenCaption: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
    }).verdict).toBe('block');
    expect(planThornyDevilSpineShuffleReveal({
      ...THORNY_DEVIL, captionText: 'stall thorny devil spine shuffle \u{1d7eb}\u{1d7eb} paid',
      onScreenCaption: 'stall thorny devil spine shuffle \u{1d7eb}\u{1d7eb} paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planSugarGliderGlideReveal({
      ...SUGAR_GLIDER, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planPlatypusBillSweepReveal({
      ...PLATYPUS, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planWombatBurrowEmergeReveal({ ...WOMBAT, onScreenCaption: 'stall wombat burrow emerge reveal' }).verdict).toBe('block');
    expect(planWombatBurrowEmergeReveal({ ...WOMBAT, wombatBurrowEmergeReveals: 3 }).verdict).toBe('block');
    expect(planWombatBurrowEmergeReveal({ ...WOMBAT, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planWombatBurrowEmergeReveal({ ...WOMBAT, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planWombatBurrowEmergeReveal({ ...WOMBAT, addressVisible: undefined }).verdict).toBe('block');
    expect(planWombatBurrowEmergeReveal({ ...WOMBAT, facesVisible: undefined }).verdict).toBe('block');
    expect(planWombatBurrowEmergeReveal({ ...WOMBAT, numberPlateVisible: true }).verdict).toBe('block');
    expect(planPlatypusBillSweepReveal({ ...PLATYPUS, platypusBillSweepReveals: 2 }).verdict).toBe('block');
    expect(planPlatypusBillSweepReveal({ ...PLATYPUS, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planPlatypusBillSweepReveal({ ...PLATYPUS, facesVisible: undefined }).verdict).toBe('block');
    expect(planPlatypusBillSweepReveal({ ...PLATYPUS, numberPlateVisible: true }).verdict).toBe('block');
    expect(planPlatypusBillSweepReveal({ ...PLATYPUS, addressVisible: undefined }).verdict).toBe('block');
    expect(planPlatypusBillSweepReveal({ ...PLATYPUS, payoffLine: PLATYPUS.captionText, onScreenCaption: PLATYPUS.captionText }).verdict).toBe('block');
    expect(planSugarGliderGlideReveal({ ...SUGAR_GLIDER, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planSugarGliderGlideReveal({ ...SUGAR_GLIDER, facesVisible: undefined }).verdict).toBe('block');
    expect(planSugarGliderGlideReveal({ ...SUGAR_GLIDER, numberPlateVisible: true }).verdict).toBe('block');
    expect(planSugarGliderGlideReveal({ ...SUGAR_GLIDER, addressVisible: undefined }).verdict).toBe('block');
    expect(planSugarGliderGlideReveal({ ...SUGAR_GLIDER, sugarGliderGlideReveals: 2 }).verdict).toBe('block');
    expect(planSugarGliderGlideReveal({ ...SUGAR_GLIDER, payoffLine: SUGAR_GLIDER.captionText, onScreenCaption: SUGAR_GLIDER.captionText }).verdict).toBe('block');
    expect(planThornyDevilSpineShuffleReveal({ ...THORNY_DEVIL, thornyDevilSpineShuffles: 2 }).verdict).toBe('block');
    expect(planThornyDevilSpineShuffleReveal({ ...THORNY_DEVIL, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planThornyDevilSpineShuffleReveal({ ...THORNY_DEVIL, addressVisible: true }).verdict).toBe('block');
    expect(planThornyDevilSpineShuffleReveal({ ...THORNY_DEVIL, numberPlateVisible: true }).verdict).toBe('block');
    expect(planThornyDevilSpineShuffleReveal({ ...THORNY_DEVIL, facesVisible: undefined }).verdict).toBe('block');
    expect(planThornyDevilSpineShuffleReveal({ ...THORNY_DEVIL, takes: 3 }).verdict).toBe('block');
    expect(planThornyDevilSpineShuffleReveal({ ...THORNY_DEVIL, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planWombatBurrowEmergeReveal({
      ...WOMBAT, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planThornyDevilSpineShuffleReveal({
      ...THORNY_DEVIL, buyerDetail: 'stall thorny devil spine shuffle rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Spelled-out phone sequence in buyerDetail blocks.
    expect(planThornyDevilSpineShuffleReveal({
      ...THORNY_DEVIL,
      buyerDetail: 'stall thorny devil spine shuffle rent 5000 paid nine eight seven six five four',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planWombatBurrowEmergeReveal({
      ...WOMBAT, captionText: '[stall wombat burrow emerge reveal]',
      onScreenCaption: '[stall wombat burrow emerge reveal]',
    }).verdict).toBe('block');
    expect(planThornyDevilSpineShuffleReveal({
      ...THORNY_DEVIL, captionText: 'stall\u200b thorny devil spine shuffle, rent 5000 paid',
      onScreenCaption: 'stall\u200b thorny devil spine shuffle, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planWombatBurrowEmergeReveal(bad).verdict).toBe('block');
      expect(planPlatypusBillSweepReveal(bad).verdict).toBe('block');
      expect(planSugarGliderGlideReveal(bad).verdict).toBe('block');
      expect(planThornyDevilSpineShuffleReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch96 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch96QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'wombat_burrow_emerge_reveal', 'platypus_bill_sweep_reveal',
      'sugar_glider_glide_reveal', 'thorny_devil_spine_shuffle_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch96QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch96 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch96QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch96QualityForRun(RUN, {
      ...CTX,
      wombat: {
        ...WOMBAT, buyerDetail: 'stall wombat burrow emerge reveal 9999 paid',
        captionText: 'stall wombat burrow emerge reveal 9999 paid',
        onScreenCaption: 'stall wombat burrow emerge reveal 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch96QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch96QualityForRun(run,
        { wombat: 'junk', thornyDevil: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch96QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch96QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch96QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('clearance words, getter-safe and bounded inputs block fail-closed', () => {
    // Clearance claim the stake never made.
    expect(planWombatBurrowEmergeReveal({
      ...WOMBAT, captionText: 'stall wombat burrow emerge reveal licensed 5000 paid',
      onScreenCaption: 'stall wombat burrow emerge reveal licensed 5000 paid',
    }).verdict).toBe('block');
    expect(planThornyDevilSpineShuffleReveal({
      ...THORNY_DEVIL, captionText: 'stall thorny devil spine shuffle cleared 5000',
      onScreenCaption: 'stall thorny devil spine shuffle cleared 5000',
    }).verdict).toBe('block');
    // Throwing getters never escape as throws.
    const evil = { ...WOMBAT };
    Object.defineProperty(evil, 'captionText', { get() { throw new Error('boom'); } });
    expect(planWombatBurrowEmergeReveal(evil).verdict).toBe('block');
    const evilRun = {};
    Object.defineProperty(evilRun, 'buyerDetail', { get() { throw new Error('boom'); } });
    expect(planBatch96QualityForRun(evilRun, CTX).sections
      .every((x) => x.verdict === 'block')).toBe(true);
    const evilCtx = { wombat: evil };
    expect(planBatch96QualityForRun(RUN, evilCtx).sections[0].verdict).toBe('block');
    const evilPlan = {};
    Object.defineProperty(evilPlan, 'approvalEffect', { get() { throw new Error('boom'); } });
    expect(batch96QualityAdvisoryLines(evilPlan)[0]).toContain('block');
    // Bounded inputs: oversized text / field count block.
    expect(planWombatBurrowEmergeReveal({
      ...WOMBAT, buyerDetail: 'stall '.repeat(120),
    }).verdict).toBe('block');
    expect(planWombatBurrowEmergeReveal({
      ...WOMBAT, captionText: 'stall wombat burrow emerge reveal ' + 'x'.repeat(200),
      onScreenCaption: 'stall wombat burrow emerge reveal ' + 'x'.repeat(200),
    }).verdict).toBe('block');
    const wide: Record<string, unknown> = { ...WOMBAT };
    for (let i = 0; i < 80; i++) wide[`extra${i}`] = i;
    expect(planWombatBurrowEmergeReveal(wide).verdict).toBe('block');
  });
  test('batch96 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch96Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch96QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch96QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    expect(wiring).toContain('batch96QualityAdvisoryLines');
    expect(wiring).toContain('none_advisory_only');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch96QualityForRun');
    expect(server).toContain('batch95, batch96, batch97, batch98, batch99, batch100, batch101, batch102, batch103, batch104, batch105, batch106, batch107, batch108, batch109, batch110, batch111, batch112, batch113, batch114, batch115, batch116, batch117, batch118, batch119, batch120, batch121, batch122, batch123, batch124 })');
  });
});
