// Batch 77 — four batch76 hunt options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// The additive batch77 quality-plan field is wired into
// server.ts; enumerating wiring-string tests cover that tail.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH77_QUALITY_SPECS,
  planMyceliumNetworkGlowReveal,
  planDesertRainLilyBloomReveal,
  planCoralSpawnNightReveal,
  planPeatBogSundewCloseReveal,
} from './batch77Options';
import {
  batch77QualityAdvisoryLines,
  planBatch77QualityForRun,
} from './batch77QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const DESERT = {
  buyerDetail: STAKE,
  captionText: 'stall desert lily, rent 5000 paid',
  onScreenCaption: 'stall desert lily, rent 5000 paid',
  desertRainLilyBlooms: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, desertSource: 'creator_owned',
};
const CORAL = {
  buyerDetail: STAKE,
  captionText: 'stall coral spawn showing',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  coralSpawnReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, coralSource: 'creator_owned',
};
const BOG = {
  buyerDetail: STAKE,
  captionText: 'stall peat bog sundew showing',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  peatBogSundewCloses: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, bogSource: 'creator_owned',
};
const MYCELIUM = {
  buyerDetail: STAKE,
  captionText: 'stall mycelium glow, rent 5000 paid',
  onScreenCaption: 'stall mycelium glow, rent 5000 paid',
  myceliumNetworkGlows: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, myceliumSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  desert: DESERT, coral: CORAL, bog: BOG, mycelium: MYCELIUM,
};

describe('batch77 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH77_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'desert-rain-lily-bloom-reveal', 'coral-spawn-night-reveal',
      'peat-bog-sundew-close-reveal', 'mycelium-network-glow-reveal',
    ]);
    for (const s of BATCH77_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch77 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planDesertRainLilyBloomReveal(DESERT);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall desert lily, rent 5000 paid');
    const b = planCoralSpawnNightReveal(CORAL);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall coral spawn showing');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['stt', 'critique']);
    const c = planPeatBogSundewCloseReveal(BOG);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall peat bog sundew showing');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planMyceliumNetworkGlowReveal(MYCELIUM);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall mycelium glow, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planDesertRainLilyBloomReveal({ ...DESERT, desertSource: 'stock' }).verdict)
      .toBe('block');
    const r = planMyceliumNetworkGlowReveal({
      ...MYCELIUM, myceliumSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planCoralSpawnNightReveal({
      ...CORAL, coralSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planPeatBogSundewCloseReveal({ ...BOG, bogSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch77 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planDesertRainLilyBloomReveal({ ...DESERT, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planDesertRainLilyBloomReveal({
      ...DESERT, captionText: 'stall desert lily 9999 paid',
      onScreenCaption: 'stall desert lily 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planCoralSpawnNightReveal({
      ...CORAL, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planMyceliumNetworkGlowReveal({
      ...MYCELIUM, captionText: 'stall mycelium glow ９９９９ paid',
      onScreenCaption: 'stall mycelium glow ９９９９ paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planPeatBogSundewCloseReveal({
      ...BOG, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planCoralSpawnNightReveal({
      ...CORAL, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planDesertRainLilyBloomReveal({ ...DESERT, onScreenCaption: 'stall desert lily' }).verdict).toBe('block');
    expect(planDesertRainLilyBloomReveal({ ...DESERT, desertRainLilyBlooms: 3 }).verdict).toBe('block');
    expect(planDesertRainLilyBloomReveal({ ...DESERT, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planDesertRainLilyBloomReveal({ ...DESERT, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planDesertRainLilyBloomReveal({ ...DESERT, addressVisible: undefined }).verdict).toBe('block');
    expect(planDesertRainLilyBloomReveal({ ...DESERT, facesVisible: undefined }).verdict).toBe('block');
    expect(planDesertRainLilyBloomReveal({ ...DESERT, numberPlateVisible: true }).verdict).toBe('block');
    expect(planCoralSpawnNightReveal({ ...CORAL, coralSpawnReveals: 2 }).verdict).toBe('block');
    expect(planCoralSpawnNightReveal({ ...CORAL, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planCoralSpawnNightReveal({ ...CORAL, facesVisible: undefined }).verdict).toBe('block');
    expect(planCoralSpawnNightReveal({ ...CORAL, numberPlateVisible: true }).verdict).toBe('block');
    expect(planCoralSpawnNightReveal({ ...CORAL, addressVisible: undefined }).verdict).toBe('block');
    expect(planCoralSpawnNightReveal({ ...CORAL, payoffLine: CORAL.captionText, onScreenCaption: CORAL.captionText }).verdict).toBe('block');
    expect(planPeatBogSundewCloseReveal({ ...BOG, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planPeatBogSundewCloseReveal({ ...BOG, facesVisible: undefined }).verdict).toBe('block');
    expect(planPeatBogSundewCloseReveal({ ...BOG, numberPlateVisible: true }).verdict).toBe('block');
    expect(planPeatBogSundewCloseReveal({ ...BOG, addressVisible: undefined }).verdict).toBe('block');
    expect(planPeatBogSundewCloseReveal({ ...BOG, peatBogSundewCloses: 2 }).verdict).toBe('block');
    expect(planPeatBogSundewCloseReveal({ ...BOG, payoffLine: BOG.captionText, onScreenCaption: BOG.captionText }).verdict).toBe('block');
    expect(planMyceliumNetworkGlowReveal({ ...MYCELIUM, myceliumNetworkGlows: 2 }).verdict).toBe('block');
    expect(planMyceliumNetworkGlowReveal({ ...MYCELIUM, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planMyceliumNetworkGlowReveal({ ...MYCELIUM, addressVisible: true }).verdict).toBe('block');
    expect(planMyceliumNetworkGlowReveal({ ...MYCELIUM, numberPlateVisible: true }).verdict).toBe('block');
    expect(planMyceliumNetworkGlowReveal({ ...MYCELIUM, facesVisible: undefined }).verdict).toBe('block');
    expect(planMyceliumNetworkGlowReveal({ ...MYCELIUM, takes: 3 }).verdict).toBe('block');
    expect(planMyceliumNetworkGlowReveal({ ...MYCELIUM, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planDesertRainLilyBloomReveal({
      ...DESERT, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planMyceliumNetworkGlowReveal({
      ...MYCELIUM, buyerDetail: 'stall mycelium glow rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planDesertRainLilyBloomReveal({
      ...DESERT, captionText: '[stall desert lily]',
      onScreenCaption: '[stall desert lily]',
    }).verdict).toBe('block');
    expect(planMyceliumNetworkGlowReveal({
      ...MYCELIUM, captionText: 'stall\u200b mycelium root, rent 5000 paid',
      onScreenCaption: 'stall\u200b mycelium root, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planDesertRainLilyBloomReveal(bad).verdict).toBe('block');
      expect(planCoralSpawnNightReveal(bad).verdict).toBe('block');
      expect(planPeatBogSundewCloseReveal(bad).verdict).toBe('block');
      expect(planMyceliumNetworkGlowReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch77 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch77QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'desert_rain_lily_bloom_reveal', 'coral_spawn_night_reveal',
      'peat_bog_sundew_close_reveal', 'mycelium_network_glow_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch77QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch77 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch77QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch77QualityForRun(RUN, {
      ...CTX,
      desert: {
        ...DESERT, buyerDetail: 'stall desert lily 9999 paid',
        captionText: 'stall desert lily 9999 paid',
        onScreenCaption: 'stall desert lily 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch77QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch77QualityForRun(run,
        { desert: 'junk', mycelium: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch77QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch77QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch77QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('clearance words, getter-safe and bounded inputs block fail-closed', () => {
    // Clearance claim the stake never made.
    expect(planDesertRainLilyBloomReveal({
      ...DESERT, captionText: 'stall desert lily licensed 5000 paid',
      onScreenCaption: 'stall desert lily licensed 5000 paid',
    }).verdict).toBe('block');
    expect(planMyceliumNetworkGlowReveal({
      ...MYCELIUM, captionText: 'stall mycelium glow cleared 5000',
      onScreenCaption: 'stall mycelium glow cleared 5000',
    }).verdict).toBe('block');
    // Throwing getters never escape as throws.
    const evil = { ...DESERT };
    Object.defineProperty(evil, 'captionText', { get() { throw new Error('boom'); } });
    expect(planDesertRainLilyBloomReveal(evil).verdict).toBe('block');
    const evilRun = {};
    Object.defineProperty(evilRun, 'buyerDetail', { get() { throw new Error('boom'); } });
    expect(planBatch77QualityForRun(evilRun, CTX).sections
      .every((x) => x.verdict === 'block')).toBe(true);
    const evilCtx = { desert: evil };
    expect(planBatch77QualityForRun(RUN, evilCtx).sections[0].verdict).toBe('block');
    const evilPlan = {};
    Object.defineProperty(evilPlan, 'approvalEffect', { get() { throw new Error('boom'); } });
    expect(batch77QualityAdvisoryLines(evilPlan)[0]).toContain('block');
    // Bounded inputs: oversized text / field count block.
    expect(planDesertRainLilyBloomReveal({
      ...DESERT, buyerDetail: 'stall '.repeat(120),
    }).verdict).toBe('block');
    expect(planDesertRainLilyBloomReveal({
      ...DESERT, captionText: 'stall desert lily ' + 'x'.repeat(200),
      onScreenCaption: 'stall desert lily ' + 'x'.repeat(200),
    }).verdict).toBe('block');
    const wide: Record<string, unknown> = { ...DESERT };
    for (let i = 0; i < 80; i++) wide[`extra${i}`] = i;
    expect(planDesertRainLilyBloomReveal(wide).verdict).toBe('block');
  });
  test('batch77 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch77Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch77QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch77QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    expect(wiring).toContain('batch77QualityAdvisoryLines');
    expect(wiring).toContain('none_advisory_only');
  });
});
