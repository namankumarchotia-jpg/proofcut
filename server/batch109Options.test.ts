// Batch 109 — four quality options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// Wired additively into server.ts quality-plan (batch109 field);
// wiring assertions below cover the advisory adapter + server pin.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH109_QUALITY_SPECS,
  planDibblerTailFlickReveal,
  planTenrecSpineBristleReveal,
  planDesmanTrunkDipReveal,
  planHirolaHornTurnReveal,
} from './batch109Options';
import {
  batch109QualityAdvisoryLines,
  planBatch109QualityForRun,
} from './batch109QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const TENREC = {
  buyerDetail: STAKE,
  captionText: 'stall tenrec spine bristle reveal, rent 5000 paid',
  onScreenCaption: 'stall tenrec spine bristle reveal, rent 5000 paid',
  tenrecSpineBristleReveals: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, tenrecSource: 'creator_owned',
};
const DESMAN = {
  buyerDetail: STAKE,
  captionText: 'stall desman trunk dip showing',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  desmanTrunkDipReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, desmanSource: 'creator_owned',
};
const HIROLA = {
  buyerDetail: STAKE,
  captionText: 'stall hirola horn turn showing',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  hirolaHornTurnReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, hirolaSource: 'creator_owned',
};
const DIBBLER = {
  buyerDetail: STAKE,
  captionText: 'stall dibbler tail flick, rent 5000 paid',
  onScreenCaption: 'stall dibbler tail flick, rent 5000 paid',
  dibblerTailFlickReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, dibblerSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  tenrec: TENREC, desman: DESMAN, hirola: HIROLA, dibbler: DIBBLER,
};

describe('batch109 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH109_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'tenrec-spine-bristle-reveal', 'desman-trunk-dip-reveal',
      'hirola-horn-turn-reveal', 'dibbler-tail-flick-reveal',
    ]);
    expect(BATCH109_QUALITY_SPECS.map((s) => s.driver)).toEqual([
      'hook/creator material', 'retention/sound-off',
      'hook/saveability', 'originality/retention',
    ]);
    expect(BATCH109_QUALITY_SPECS.map((s) => s.liveQuotaLanes)).toEqual([
      ['critique'], ['generation', 'critique'], ['critique'], ['critique'],
    ]);
    for (const s of BATCH109_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch109 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planTenrecSpineBristleReveal(TENREC);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall tenrec spine bristle reveal, rent 5000 paid');
    const b = planDesmanTrunkDipReveal(DESMAN);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall desman trunk dip showing');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['generation', 'critique']);
    const c = planHirolaHornTurnReveal(HIROLA);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall hirola horn turn showing');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planDibblerTailFlickReveal(DIBBLER);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall dibbler tail flick, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planTenrecSpineBristleReveal({ ...TENREC, tenrecSource: 'stock' }).verdict)
      .toBe('block');
    const r = planDibblerTailFlickReveal({
      ...DIBBLER, dibblerSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planDesmanTrunkDipReveal({
      ...DESMAN, desmanSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planHirolaHornTurnReveal({ ...HIROLA, hirolaSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch109 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planTenrecSpineBristleReveal({ ...TENREC, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planTenrecSpineBristleReveal({
      ...TENREC, captionText: 'stall tenrec spine bristle reveal 9999 paid',
      onScreenCaption: 'stall tenrec spine bristle reveal 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planDesmanTrunkDipReveal({
      ...DESMAN, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planDibblerTailFlickReveal({
      ...DIBBLER, captionText: 'stall dibbler tail flick ９９９９ paid',
      onScreenCaption: 'stall dibbler tail flick ９９９９ paid',
    }).verdict).toBe('block');
    // Osmanya + mathematical-bold figures not in buyerDetail.
    expect(planDesmanTrunkDipReveal({
      ...DESMAN, payoffLine: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
      onScreenCaption: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
    }).verdict).toBe('block');
    expect(planDibblerTailFlickReveal({
      ...DIBBLER, captionText: 'stall dibbler tail flick \u{1d7eb}\u{1d7eb} paid',
      onScreenCaption: 'stall dibbler tail flick \u{1d7eb}\u{1d7eb} paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planHirolaHornTurnReveal({
      ...HIROLA, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planDesmanTrunkDipReveal({
      ...DESMAN, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planTenrecSpineBristleReveal({ ...TENREC, onScreenCaption: 'stall tenrec spine bristle reveal' }).verdict).toBe('block');
    expect(planTenrecSpineBristleReveal({ ...TENREC, tenrecSpineBristleReveals: 3 }).verdict).toBe('block');
    expect(planTenrecSpineBristleReveal({ ...TENREC, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planTenrecSpineBristleReveal({ ...TENREC, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planTenrecSpineBristleReveal({ ...TENREC, addressVisible: undefined }).verdict).toBe('block');
    expect(planTenrecSpineBristleReveal({ ...TENREC, facesVisible: undefined }).verdict).toBe('block');
    expect(planTenrecSpineBristleReveal({ ...TENREC, numberPlateVisible: true }).verdict).toBe('block');
    expect(planDesmanTrunkDipReveal({ ...DESMAN, desmanTrunkDipReveals: 2 }).verdict).toBe('block');
    expect(planDesmanTrunkDipReveal({ ...DESMAN, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planDesmanTrunkDipReveal({ ...DESMAN, facesVisible: undefined }).verdict).toBe('block');
    expect(planDesmanTrunkDipReveal({ ...DESMAN, numberPlateVisible: true }).verdict).toBe('block');
    expect(planDesmanTrunkDipReveal({ ...DESMAN, addressVisible: undefined }).verdict).toBe('block');
    expect(planDesmanTrunkDipReveal({ ...DESMAN, payoffLine: DESMAN.captionText, onScreenCaption: DESMAN.captionText }).verdict).toBe('block');
    expect(planHirolaHornTurnReveal({ ...HIROLA, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planHirolaHornTurnReveal({ ...HIROLA, facesVisible: undefined }).verdict).toBe('block');
    expect(planHirolaHornTurnReveal({ ...HIROLA, numberPlateVisible: true }).verdict).toBe('block');
    expect(planHirolaHornTurnReveal({ ...HIROLA, addressVisible: undefined }).verdict).toBe('block');
    expect(planHirolaHornTurnReveal({ ...HIROLA, hirolaHornTurnReveals: 2 }).verdict).toBe('block');
    expect(planHirolaHornTurnReveal({ ...HIROLA, payoffLine: HIROLA.captionText, onScreenCaption: HIROLA.captionText }).verdict).toBe('block');
    expect(planDibblerTailFlickReveal({ ...DIBBLER, dibblerTailFlickReveals: 2 }).verdict).toBe('block');
    expect(planDibblerTailFlickReveal({ ...DIBBLER, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planDibblerTailFlickReveal({ ...DIBBLER, addressVisible: true }).verdict).toBe('block');
    expect(planDibblerTailFlickReveal({ ...DIBBLER, numberPlateVisible: true }).verdict).toBe('block');
    expect(planDibblerTailFlickReveal({ ...DIBBLER, facesVisible: undefined }).verdict).toBe('block');
    expect(planDibblerTailFlickReveal({ ...DIBBLER, takes: 3 }).verdict).toBe('block');
    expect(planDibblerTailFlickReveal({ ...DIBBLER, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planTenrecSpineBristleReveal({
      ...TENREC, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planDibblerTailFlickReveal({
      ...DIBBLER, buyerDetail: 'stall dibbler tail flick rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Spelled-out phone sequence in buyerDetail blocks.
    expect(planDibblerTailFlickReveal({
      ...DIBBLER,
      buyerDetail: 'stall dibbler tail flick rent 5000 paid nine eight seven six five four',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planTenrecSpineBristleReveal({
      ...TENREC, captionText: '[stall tenrec spine bristle reveal]',
      onScreenCaption: '[stall tenrec spine bristle reveal]',
    }).verdict).toBe('block');
    expect(planDibblerTailFlickReveal({
      ...DIBBLER, captionText: 'stall\u200b dibbler tail flick, rent 5000 paid',
      onScreenCaption: 'stall\u200b dibbler tail flick, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planTenrecSpineBristleReveal(bad).verdict).toBe('block');
      expect(planDesmanTrunkDipReveal(bad).verdict).toBe('block');
      expect(planHirolaHornTurnReveal(bad).verdict).toBe('block');
      expect(planDibblerTailFlickReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch109 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch109QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'tenrec_spine_bristle_reveal', 'desman_trunk_dip_reveal',
      'hirola_horn_turn_reveal', 'dibbler_tail_flick_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch109QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch109 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch109QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch109QualityForRun(RUN, {
      ...CTX,
      tenrec: {
        ...TENREC, buyerDetail: 'stall tenrec spine bristle reveal 9999 paid',
        captionText: 'stall tenrec spine bristle reveal 9999 paid',
        onScreenCaption: 'stall tenrec spine bristle reveal 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch109QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch109QualityForRun(run,
        { tenrec: 'junk', dibbler: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch109QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch109QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch109QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('clearance words, getter-safe and bounded inputs block fail-closed', () => {
    // Clearance claim the stake never made.
    expect(planTenrecSpineBristleReveal({
      ...TENREC, captionText: 'stall tenrec spine bristle reveal licensed 5000 paid',
      onScreenCaption: 'stall tenrec spine bristle reveal licensed 5000 paid',
    }).verdict).toBe('block');
    expect(planDibblerTailFlickReveal({
      ...DIBBLER, captionText: 'stall dibbler tail flick cleared 5000',
      onScreenCaption: 'stall dibbler tail flick cleared 5000',
    }).verdict).toBe('block');
    // Throwing getters never escape as throws.
    const evil = { ...TENREC };
    Object.defineProperty(evil, 'captionText', { get() { throw new Error('boom'); } });
    expect(planTenrecSpineBristleReveal(evil).verdict).toBe('block');
    const evilRun = {};
    Object.defineProperty(evilRun, 'buyerDetail', { get() { throw new Error('boom'); } });
    expect(planBatch109QualityForRun(evilRun, CTX).sections
      .every((x) => x.verdict === 'block')).toBe(true);
    const evilCtx = { tenrec: evil };
    expect(planBatch109QualityForRun(RUN, evilCtx).sections[0].verdict).toBe('block');
    const evilPlan = {};
    Object.defineProperty(evilPlan, 'approvalEffect', { get() { throw new Error('boom'); } });
    expect(batch109QualityAdvisoryLines(evilPlan)[0]).toContain('block');
    // Bounded inputs: oversized text / field count block.
    expect(planTenrecSpineBristleReveal({
      ...TENREC, buyerDetail: 'stall '.repeat(120),
    }).verdict).toBe('block');
    expect(planTenrecSpineBristleReveal({
      ...TENREC, captionText: 'stall tenrec spine bristle reveal ' + 'x'.repeat(200),
      onScreenCaption: 'stall tenrec spine bristle reveal ' + 'x'.repeat(200),
    }).verdict).toBe('block');
    const wide: Record<string, unknown> = { ...TENREC };
    for (let i = 0; i < 80; i++) wide[`extra${i}`] = i;
    expect(planTenrecSpineBristleReveal(wide).verdict).toBe('block');
  });
  test('batch109 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch109Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch109QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch109QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    expect(wiring).toContain('batch109QualityAdvisoryLines');
    expect(wiring).toContain('none_advisory_only');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch109QualityForRun');
    expect(server).toContain('batch108, batch109, batch110, batch111, batch112, batch113, batch114, batch115, batch116, batch117, batch118, batch119, batch120, batch121, batch122, batch123, batch124 })');
  });
});
