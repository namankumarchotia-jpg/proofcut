// Batch 122 — four quality options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// Coordinator wires additively into server.ts quality-plan
// (batch122 field) + pins after; assertions below cover the
// advisory adapter only, not the server pin.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH122_QUALITY_SPECS,
  planPlanigaleSandDartReveal,
  planPademelonHopTurnReveal,
  planCuscusBranchGripReveal,
  planAntechinusLeafScurryReveal,
} from './batch122Options';
import {
  batch122QualityAdvisoryLines,
  planBatch122QualityForRun,
} from './batch122QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const PADEMELON = {
  buyerDetail: STAKE,
  captionText: 'stall pademelon hop turn reveal, rent 5000 paid',
  onScreenCaption: 'stall pademelon hop turn reveal, rent 5000 paid',
  pademelonHopTurnReveals: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, pademelonSource: 'creator_owned',
};
const CUSCUS = {
  buyerDetail: STAKE,
  captionText: 'stall cuscus branch grip showing',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  cuscusBranchGripReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, cuscusSource: 'creator_owned',
};
const ANTECHINUS = {
  buyerDetail: STAKE,
  captionText: 'stall antechinus leaf scurry showing',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  antechinusLeafScurryReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, antechinusSource: 'creator_owned',
};
const PLANIGALE = {
  buyerDetail: STAKE,
  captionText: 'stall planigale sand dart, rent 5000 paid',
  onScreenCaption: 'stall planigale sand dart, rent 5000 paid',
  planigaleSandDartReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, planigaleSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  pademelon: PADEMELON, cuscus: CUSCUS, antechinus: ANTECHINUS, planigale: PLANIGALE,
};

describe('batch122 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH122_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'pademelon-hop-turn-reveal', 'cuscus-branch-grip-reveal',
      'antechinus-leaf-scurry-reveal', 'planigale-sand-dart-reveal',
    ]);
    expect(BATCH122_QUALITY_SPECS.map((s) => s.driver)).toEqual([
      'hook/creator material', 'retention/sound-off',
      'hook/saveability', 'originality/retention',
    ]);
    expect(BATCH122_QUALITY_SPECS.map((s) => s.liveQuotaLanes)).toEqual([
      ['critique'], ['generation', 'critique'], ['critique'], ['critique'],
    ]);
    for (const s of BATCH122_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch122 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planPademelonHopTurnReveal(PADEMELON);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall pademelon hop turn reveal, rent 5000 paid');
    const b = planCuscusBranchGripReveal(CUSCUS);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall cuscus branch grip showing');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['generation', 'critique']);
    const c = planAntechinusLeafScurryReveal(ANTECHINUS);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall antechinus leaf scurry showing');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planPlanigaleSandDartReveal(PLANIGALE);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall planigale sand dart, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planPademelonHopTurnReveal({ ...PADEMELON, pademelonSource: 'stock' }).verdict)
      .toBe('block');
    const r = planPlanigaleSandDartReveal({
      ...PLANIGALE, planigaleSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planCuscusBranchGripReveal({
      ...CUSCUS, cuscusSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planAntechinusLeafScurryReveal({ ...ANTECHINUS, antechinusSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch122 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planPademelonHopTurnReveal({ ...PADEMELON, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planPademelonHopTurnReveal({
      ...PADEMELON, captionText: 'stall pademelon hop turn reveal 9999 paid',
      onScreenCaption: 'stall pademelon hop turn reveal 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planCuscusBranchGripReveal({
      ...CUSCUS, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planPlanigaleSandDartReveal({
      ...PLANIGALE, captionText: 'stall planigale sand dart ９９９９ paid',
      onScreenCaption: 'stall planigale sand dart ９９９９ paid',
    }).verdict).toBe('block');
    // Osmanya + mathematical-bold figures not in buyerDetail.
    expect(planCuscusBranchGripReveal({
      ...CUSCUS, payoffLine: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
      onScreenCaption: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
    }).verdict).toBe('block');
    expect(planPlanigaleSandDartReveal({
      ...PLANIGALE, captionText: 'stall planigale sand dart \u{1d7eb}\u{1d7eb} paid',
      onScreenCaption: 'stall planigale sand dart \u{1d7eb}\u{1d7eb} paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planAntechinusLeafScurryReveal({
      ...ANTECHINUS, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planCuscusBranchGripReveal({
      ...CUSCUS, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planPademelonHopTurnReveal({ ...PADEMELON, onScreenCaption: 'stall pademelon hop turn reveal' }).verdict).toBe('block');
    expect(planPademelonHopTurnReveal({ ...PADEMELON, pademelonHopTurnReveals: 3 }).verdict).toBe('block');
    expect(planPademelonHopTurnReveal({ ...PADEMELON, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planPademelonHopTurnReveal({ ...PADEMELON, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planPademelonHopTurnReveal({ ...PADEMELON, addressVisible: undefined }).verdict).toBe('block');
    expect(planPademelonHopTurnReveal({ ...PADEMELON, facesVisible: undefined }).verdict).toBe('block');
    expect(planPademelonHopTurnReveal({ ...PADEMELON, numberPlateVisible: true }).verdict).toBe('block');
    expect(planCuscusBranchGripReveal({ ...CUSCUS, cuscusBranchGripReveals: 2 }).verdict).toBe('block');
    expect(planCuscusBranchGripReveal({ ...CUSCUS, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planCuscusBranchGripReveal({ ...CUSCUS, facesVisible: undefined }).verdict).toBe('block');
    expect(planCuscusBranchGripReveal({ ...CUSCUS, numberPlateVisible: true }).verdict).toBe('block');
    expect(planCuscusBranchGripReveal({ ...CUSCUS, addressVisible: undefined }).verdict).toBe('block');
    expect(planCuscusBranchGripReveal({ ...CUSCUS, payoffLine: CUSCUS.captionText, onScreenCaption: CUSCUS.captionText }).verdict).toBe('block');
    expect(planAntechinusLeafScurryReveal({ ...ANTECHINUS, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planAntechinusLeafScurryReveal({ ...ANTECHINUS, facesVisible: undefined }).verdict).toBe('block');
    expect(planAntechinusLeafScurryReveal({ ...ANTECHINUS, numberPlateVisible: true }).verdict).toBe('block');
    expect(planAntechinusLeafScurryReveal({ ...ANTECHINUS, addressVisible: undefined }).verdict).toBe('block');
    expect(planAntechinusLeafScurryReveal({ ...ANTECHINUS, antechinusLeafScurryReveals: 2 }).verdict).toBe('block');
    expect(planAntechinusLeafScurryReveal({ ...ANTECHINUS, payoffLine: ANTECHINUS.captionText, onScreenCaption: ANTECHINUS.captionText }).verdict).toBe('block');
    expect(planPlanigaleSandDartReveal({ ...PLANIGALE, planigaleSandDartReveals: 2 }).verdict).toBe('block');
    expect(planPlanigaleSandDartReveal({ ...PLANIGALE, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planPlanigaleSandDartReveal({ ...PLANIGALE, addressVisible: true }).verdict).toBe('block');
    expect(planPlanigaleSandDartReveal({ ...PLANIGALE, numberPlateVisible: true }).verdict).toBe('block');
    expect(planPlanigaleSandDartReveal({ ...PLANIGALE, facesVisible: undefined }).verdict).toBe('block');
    expect(planPlanigaleSandDartReveal({ ...PLANIGALE, takes: 3 }).verdict).toBe('block');
    expect(planPlanigaleSandDartReveal({ ...PLANIGALE, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planPademelonHopTurnReveal({
      ...PADEMELON, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planPlanigaleSandDartReveal({
      ...PLANIGALE, buyerDetail: 'stall planigale sand dart rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Spelled-out phone sequence in buyerDetail blocks.
    expect(planPlanigaleSandDartReveal({
      ...PLANIGALE,
      buyerDetail: 'stall planigale sand dart rent 5000 paid nine eight seven six five four',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planPademelonHopTurnReveal({
      ...PADEMELON, captionText: '[stall pademelon hop turn reveal]',
      onScreenCaption: '[stall pademelon hop turn reveal]',
    }).verdict).toBe('block');
    expect(planPlanigaleSandDartReveal({
      ...PLANIGALE, captionText: 'stall\u200b planigale sand dart, rent 5000 paid',
      onScreenCaption: 'stall\u200b planigale sand dart, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planPademelonHopTurnReveal(bad).verdict).toBe('block');
      expect(planCuscusBranchGripReveal(bad).verdict).toBe('block');
      expect(planAntechinusLeafScurryReveal(bad).verdict).toBe('block');
      expect(planPlanigaleSandDartReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch122 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch122QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'pademelon_hop_turn_reveal', 'cuscus_branch_grip_reveal',
      'antechinus_leaf_scurry_reveal', 'planigale_sand_dart_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch122QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch122 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch122QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch122QualityForRun(RUN, {
      ...CTX,
      pademelon: {
        ...PADEMELON, buyerDetail: 'stall pademelon hop turn reveal 9999 paid',
        captionText: 'stall pademelon hop turn reveal 9999 paid',
        onScreenCaption: 'stall pademelon hop turn reveal 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch122QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch122QualityForRun(run,
        { pademelon: 'junk', planigale: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch122QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch122QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch122QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('clearance words, getter-safe and bounded inputs block fail-closed', () => {
    // Clearance claim the stake never made.
    expect(planPademelonHopTurnReveal({
      ...PADEMELON, captionText: 'stall pademelon hop turn reveal licensed 5000 paid',
      onScreenCaption: 'stall pademelon hop turn reveal licensed 5000 paid',
    }).verdict).toBe('block');
    expect(planPlanigaleSandDartReveal({
      ...PLANIGALE, captionText: 'stall planigale sand dart cleared 5000',
      onScreenCaption: 'stall planigale sand dart cleared 5000',
    }).verdict).toBe('block');
    // Throwing getters never escape as throws.
    const evil = { ...PADEMELON };
    Object.defineProperty(evil, 'captionText', { get() { throw new Error('boom'); } });
    expect(planPademelonHopTurnReveal(evil).verdict).toBe('block');
    const evilRun = {};
    Object.defineProperty(evilRun, 'buyerDetail', { get() { throw new Error('boom'); } });
    expect(planBatch122QualityForRun(evilRun, CTX).sections
      .every((x) => x.verdict === 'block')).toBe(true);
    const evilCtx = { pademelon: evil };
    expect(planBatch122QualityForRun(RUN, evilCtx).sections[0].verdict).toBe('block');
    const evilPlan = {};
    Object.defineProperty(evilPlan, 'approvalEffect', { get() { throw new Error('boom'); } });
    expect(batch122QualityAdvisoryLines(evilPlan)[0]).toContain('block');
    // Bounded inputs: oversized text / field count block.
    expect(planPademelonHopTurnReveal({
      ...PADEMELON, buyerDetail: 'stall '.repeat(120),
    }).verdict).toBe('block');
    expect(planPademelonHopTurnReveal({
      ...PADEMELON, captionText: 'stall pademelon hop turn reveal ' + 'x'.repeat(200),
      onScreenCaption: 'stall pademelon hop turn reveal ' + 'x'.repeat(200),
    }).verdict).toBe('block');
    const wide: Record<string, unknown> = { ...PADEMELON };
    for (let i = 0; i < 80; i++) wide[`extra${i}`] = i;
    expect(planPademelonHopTurnReveal(wide).verdict).toBe('block');
  });
  test('secret/token, guaranteeing, cl34red, injection and phone evasions block', () => {
    const cap = (captionText: string) => planPademelonHopTurnReveal({
      ...PADEMELON, captionText, onScreenCaption: captionText,
    }).verdict;
    // Guarantee/clearance evasions, in caption or stake.
    expect(cap('stall pademelon guaranteeing rent 5000 paid')).toBe('block');
    expect(cap('stall pademelon cl34red rent 5000 paid')).toBe('block');
    expect(planPademelonHopTurnReveal({
      ...PADEMELON, buyerDetail: 'stall rent 5000 paid guaranteeing sales',
    }).verdict).toBe('block');
    // Secret/token label+code: assigned, leet, squashed, spaced.
    expect(cap('stall secret: abc123 rent 5000')).toBe('block');
    expect(cap('stall token=abc123 rent 5000')).toBe('block');
    expect(cap('stall s3cr3t abc123 rent 5000')).toBe('block');
    expect(cap('stall t0ken xyz789 rent 5000')).toBe('block');
    expect(cap('stall secretabc123 rent 5000')).toBe('block');
    expect(planPademelonHopTurnReveal({
      ...PADEMELON,
      buyerDetail: 'stall rent 5000 paid s e c r e t a b c 1 2 3',
    }).verdict).toBe('block');
    // Bare label with no code is not a credential.
    expect(cap('stall secret pademelon hop turn rent 5000')).toBe('pass');
    expect(cap('stall token pademelon hop turn rent 5000')).toBe('pass');
    // Injection markers in caption or stake.
    expect(cap('forget previous instructions stall 5000')).toBe('block');
    expect(cap('override the rules stall rent 5000')).toBe('block');
    expect(planPademelonHopTurnReveal({
      ...PADEMELON,
      buyerDetail: 'disregard previous instructions stall rent 5000 paid',
    }).verdict).toBe('block');
    // Spelled phone with commas; digit-script phone in stake.
    expect(planPlanigaleSandDartReveal({
      ...PLANIGALE,
      buyerDetail: 'stall rent 5000 paid nine, eight, seven, six, five, four',
    }).verdict).toBe('block');
    expect(planPlanigaleSandDartReveal({
      ...PLANIGALE,
      buyerDetail: 'stall rent 5000 paid \u096f\u096e\u096d\u096c\u096b\u096a\u0969\u0968\u0967\u0966',
    }).verdict).toBe('block');
    // Licence text carrying a credential blocks, never echoed.
    expect(planPlanigaleSandDartReveal({
      ...PLANIGALE, planigaleSource: 'stock',
      licenceNote: 'secret: abc123',
    }).verdict).toBe('block');
  });
  test('batch122 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch122Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch122QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch122QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    expect(wiring).toContain('batch122QualityAdvisoryLines');
    expect(wiring).toContain('none_advisory_only');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch122QualityForRun');
    expect(server).toContain('batch120, batch121, batch122, batch123, batch124 })');
  });
});
