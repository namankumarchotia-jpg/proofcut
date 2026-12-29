// Batch 79 — four batch78 hunt options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// Not wired into server.ts here (local only); wiring assertions
// below cover the advisory adapter directly.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH79_QUALITY_SPECS,
  planDuneCrestSandfallReveal,
  planMonsoonDrainSwirlReveal,
  planBaobabShadowSweepReveal,
  planIceCaveDripEchoReveal,
} from './batch79Options';
import {
  batch79QualityAdvisoryLines,
  planBatch79QualityForRun,
} from './batch79QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const MONSOON = {
  buyerDetail: STAKE,
  captionText: 'stall monsoon swirl, rent 5000 paid',
  onScreenCaption: 'stall monsoon swirl, rent 5000 paid',
  monsoonDrainSwirls: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, monsoonSource: 'creator_owned',
};
const BAOBAB = {
  buyerDetail: STAKE,
  captionText: 'stall baobab shadow sweep showing',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  baobabShadowSweeps: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, baobabSource: 'creator_owned',
};
const ICECAVE = {
  buyerDetail: STAKE,
  captionText: 'stall ice cave showing',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  iceCaveDripEchoes: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, iceCaveSource: 'creator_owned',
};
const DUNE = {
  buyerDetail: STAKE,
  captionText: 'stall dune crest, rent 5000 paid',
  onScreenCaption: 'stall dune crest, rent 5000 paid',
  duneCrestSandfalls: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, duneSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  monsoon: MONSOON, baobab: BAOBAB, icecave: ICECAVE, dune: DUNE,
};

describe('batch79 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH79_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'monsoon-drain-swirl-reveal', 'baobab-shadow-sweep-reveal',
      'ice-cave-drip-echo-reveal', 'dune-crest-sandfall-reveal',
    ]);
    for (const s of BATCH79_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch79 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planMonsoonDrainSwirlReveal(MONSOON);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall monsoon swirl, rent 5000 paid');
    const b = planBaobabShadowSweepReveal(BAOBAB);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall baobab shadow sweep showing');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['stt', 'critique']);
    const c = planIceCaveDripEchoReveal(ICECAVE);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall ice cave showing');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planDuneCrestSandfallReveal(DUNE);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall dune crest, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planMonsoonDrainSwirlReveal({ ...MONSOON, monsoonSource: 'stock' }).verdict)
      .toBe('block');
    const r = planDuneCrestSandfallReveal({
      ...DUNE, duneSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planBaobabShadowSweepReveal({
      ...BAOBAB, baobabSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planIceCaveDripEchoReveal({ ...ICECAVE, iceCaveSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch79 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planMonsoonDrainSwirlReveal({ ...MONSOON, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planMonsoonDrainSwirlReveal({
      ...MONSOON, captionText: 'stall monsoon swirl 9999 paid',
      onScreenCaption: 'stall monsoon swirl 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planBaobabShadowSweepReveal({
      ...BAOBAB, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planDuneCrestSandfallReveal({
      ...DUNE, captionText: 'stall dune crest ９９９９ paid',
      onScreenCaption: 'stall dune crest ９９９９ paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planIceCaveDripEchoReveal({
      ...ICECAVE, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planBaobabShadowSweepReveal({
      ...BAOBAB, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planMonsoonDrainSwirlReveal({ ...MONSOON, onScreenCaption: 'stall monsoon swirl' }).verdict).toBe('block');
    expect(planMonsoonDrainSwirlReveal({ ...MONSOON, monsoonDrainSwirls: 3 }).verdict).toBe('block');
    expect(planMonsoonDrainSwirlReveal({ ...MONSOON, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planMonsoonDrainSwirlReveal({ ...MONSOON, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planMonsoonDrainSwirlReveal({ ...MONSOON, addressVisible: undefined }).verdict).toBe('block');
    expect(planMonsoonDrainSwirlReveal({ ...MONSOON, facesVisible: undefined }).verdict).toBe('block');
    expect(planMonsoonDrainSwirlReveal({ ...MONSOON, numberPlateVisible: true }).verdict).toBe('block');
    expect(planBaobabShadowSweepReveal({ ...BAOBAB, baobabShadowSweeps: 2 }).verdict).toBe('block');
    expect(planBaobabShadowSweepReveal({ ...BAOBAB, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planBaobabShadowSweepReveal({ ...BAOBAB, facesVisible: undefined }).verdict).toBe('block');
    expect(planBaobabShadowSweepReveal({ ...BAOBAB, numberPlateVisible: true }).verdict).toBe('block');
    expect(planBaobabShadowSweepReveal({ ...BAOBAB, addressVisible: undefined }).verdict).toBe('block');
    expect(planBaobabShadowSweepReveal({ ...BAOBAB, payoffLine: BAOBAB.captionText, onScreenCaption: BAOBAB.captionText }).verdict).toBe('block');
    expect(planIceCaveDripEchoReveal({ ...ICECAVE, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planIceCaveDripEchoReveal({ ...ICECAVE, facesVisible: undefined }).verdict).toBe('block');
    expect(planIceCaveDripEchoReveal({ ...ICECAVE, numberPlateVisible: true }).verdict).toBe('block');
    expect(planIceCaveDripEchoReveal({ ...ICECAVE, addressVisible: undefined }).verdict).toBe('block');
    expect(planIceCaveDripEchoReveal({ ...ICECAVE, iceCaveDripEchoes: 2 }).verdict).toBe('block');
    expect(planIceCaveDripEchoReveal({ ...ICECAVE, payoffLine: ICECAVE.captionText, onScreenCaption: ICECAVE.captionText }).verdict).toBe('block');
    expect(planDuneCrestSandfallReveal({ ...DUNE, duneCrestSandfalls: 2 }).verdict).toBe('block');
    expect(planDuneCrestSandfallReveal({ ...DUNE, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planDuneCrestSandfallReveal({ ...DUNE, addressVisible: true }).verdict).toBe('block');
    expect(planDuneCrestSandfallReveal({ ...DUNE, numberPlateVisible: true }).verdict).toBe('block');
    expect(planDuneCrestSandfallReveal({ ...DUNE, facesVisible: undefined }).verdict).toBe('block');
    expect(planDuneCrestSandfallReveal({ ...DUNE, takes: 3 }).verdict).toBe('block');
    expect(planDuneCrestSandfallReveal({ ...DUNE, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planMonsoonDrainSwirlReveal({
      ...MONSOON, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planDuneCrestSandfallReveal({
      ...DUNE, buyerDetail: 'stall dune crest rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planMonsoonDrainSwirlReveal({
      ...MONSOON, captionText: '[stall monsoon swirl]',
      onScreenCaption: '[stall monsoon swirl]',
    }).verdict).toBe('block');
    expect(planDuneCrestSandfallReveal({
      ...DUNE, captionText: 'stall\u200b dune crest, rent 5000 paid',
      onScreenCaption: 'stall\u200b dune crest, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planMonsoonDrainSwirlReveal(bad).verdict).toBe('block');
      expect(planBaobabShadowSweepReveal(bad).verdict).toBe('block');
      expect(planIceCaveDripEchoReveal(bad).verdict).toBe('block');
      expect(planDuneCrestSandfallReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch79 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch79QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'monsoon_drain_swirl_reveal', 'baobab_shadow_sweep_reveal',
      'ice_cave_drip_echo_reveal', 'dune_crest_sandfall_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch79QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch79 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch79QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch79QualityForRun(RUN, {
      ...CTX,
      monsoon: {
        ...MONSOON, buyerDetail: 'stall monsoon swirl 9999 paid',
        captionText: 'stall monsoon swirl 9999 paid',
        onScreenCaption: 'stall monsoon swirl 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch79QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch79QualityForRun(run,
        { monsoon: 'junk', dune: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch79QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch79QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch79QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('clearance words, getter-safe and bounded inputs block fail-closed', () => {
    // Clearance claim the stake never made.
    expect(planMonsoonDrainSwirlReveal({
      ...MONSOON, captionText: 'stall monsoon swirl licensed 5000 paid',
      onScreenCaption: 'stall monsoon swirl licensed 5000 paid',
    }).verdict).toBe('block');
    expect(planDuneCrestSandfallReveal({
      ...DUNE, captionText: 'stall dune crest cleared 5000',
      onScreenCaption: 'stall dune crest cleared 5000',
    }).verdict).toBe('block');
    // Throwing getters never escape as throws.
    const evil = { ...MONSOON };
    Object.defineProperty(evil, 'captionText', { get() { throw new Error('boom'); } });
    expect(planMonsoonDrainSwirlReveal(evil).verdict).toBe('block');
    const evilRun = {};
    Object.defineProperty(evilRun, 'buyerDetail', { get() { throw new Error('boom'); } });
    expect(planBatch79QualityForRun(evilRun, CTX).sections
      .every((x) => x.verdict === 'block')).toBe(true);
    const evilCtx = { monsoon: evil };
    expect(planBatch79QualityForRun(RUN, evilCtx).sections[0].verdict).toBe('block');
    const evilPlan = {};
    Object.defineProperty(evilPlan, 'approvalEffect', { get() { throw new Error('boom'); } });
    expect(batch79QualityAdvisoryLines(evilPlan)[0]).toContain('block');
    // Bounded inputs: oversized text / field count block.
    expect(planMonsoonDrainSwirlReveal({
      ...MONSOON, buyerDetail: 'stall '.repeat(120),
    }).verdict).toBe('block');
    expect(planMonsoonDrainSwirlReveal({
      ...MONSOON, captionText: 'stall monsoon swirl ' + 'x'.repeat(200),
      onScreenCaption: 'stall monsoon swirl ' + 'x'.repeat(200),
    }).verdict).toBe('block');
    const wide: Record<string, unknown> = { ...MONSOON };
    for (let i = 0; i < 80; i++) wide[`extra${i}`] = i;
    expect(planMonsoonDrainSwirlReveal(wide).verdict).toBe('block');
  });
  test('batch79 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch79Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch79QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch79QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    expect(wiring).toContain('batch79QualityAdvisoryLines');
    expect(wiring).toContain('none_advisory_only');
  });
});
