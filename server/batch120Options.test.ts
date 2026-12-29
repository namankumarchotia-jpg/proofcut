// Batch 120 — four quality options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// Wired additively into server.ts quality-plan (batch120 field);
// wiring assertions below cover the advisory adapter + server pin.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH120_QUALITY_SPECS,
  planLechweSwampStepReveal,
  planDholePackTurnReveal,
  planIndriLeapTurnReveal,
  planJerboaTailBalanceReveal,
} from './batch120Options';
import {
  batch120QualityAdvisoryLines,
  planBatch120QualityForRun,
} from './batch120QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const DHOLE = {
  buyerDetail: STAKE,
  captionText: 'stall dhole pack turn reveal, rent 5000 paid',
  onScreenCaption: 'stall dhole pack turn reveal, rent 5000 paid',
  dholePackTurnReveals: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, dholeSource: 'creator_owned',
};
const INDRI = {
  buyerDetail: STAKE,
  captionText: 'stall indri leap turn showing',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  indriLeapTurnReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, indriSource: 'creator_owned',
};
const JERBOA = {
  buyerDetail: STAKE,
  captionText: 'stall jerboa tail balance showing',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  jerboaTailBalanceReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, jerboaSource: 'creator_owned',
};
const LECHWE = {
  buyerDetail: STAKE,
  captionText: 'stall lechwe swamp step, rent 5000 paid',
  onScreenCaption: 'stall lechwe swamp step, rent 5000 paid',
  lechweSwampStepReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, lechweSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  dhole: DHOLE, indri: INDRI, jerboa: JERBOA, lechwe: LECHWE,
};

describe('batch120 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH120_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'dhole-pack-turn-reveal', 'indri-leap-turn-reveal',
      'jerboa-tail-balance-reveal', 'lechwe-swamp-step-reveal',
    ]);
    expect(BATCH120_QUALITY_SPECS.map((s) => s.driver)).toEqual([
      'hook/creator material', 'retention/sound-off',
      'hook/saveability', 'originality/retention',
    ]);
    expect(BATCH120_QUALITY_SPECS.map((s) => s.liveQuotaLanes)).toEqual([
      ['critique'], ['generation', 'critique'], ['critique'], ['critique'],
    ]);
    for (const s of BATCH120_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch120 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planDholePackTurnReveal(DHOLE);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall dhole pack turn reveal, rent 5000 paid');
    const b = planIndriLeapTurnReveal(INDRI);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall indri leap turn showing');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['generation', 'critique']);
    const c = planJerboaTailBalanceReveal(JERBOA);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall jerboa tail balance showing');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planLechweSwampStepReveal(LECHWE);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall lechwe swamp step, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planDholePackTurnReveal({ ...DHOLE, dholeSource: 'stock' }).verdict)
      .toBe('block');
    const r = planLechweSwampStepReveal({
      ...LECHWE, lechweSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planIndriLeapTurnReveal({
      ...INDRI, indriSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planJerboaTailBalanceReveal({ ...JERBOA, jerboaSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch120 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planDholePackTurnReveal({ ...DHOLE, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planDholePackTurnReveal({
      ...DHOLE, captionText: 'stall dhole pack turn reveal 9999 paid',
      onScreenCaption: 'stall dhole pack turn reveal 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planIndriLeapTurnReveal({
      ...INDRI, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planLechweSwampStepReveal({
      ...LECHWE, captionText: 'stall lechwe swamp step ９９９９ paid',
      onScreenCaption: 'stall lechwe swamp step ９９９９ paid',
    }).verdict).toBe('block');
    // Osmanya + mathematical-bold figures not in buyerDetail.
    expect(planIndriLeapTurnReveal({
      ...INDRI, payoffLine: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
      onScreenCaption: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
    }).verdict).toBe('block');
    expect(planLechweSwampStepReveal({
      ...LECHWE, captionText: 'stall lechwe swamp step \u{1d7eb}\u{1d7eb} paid',
      onScreenCaption: 'stall lechwe swamp step \u{1d7eb}\u{1d7eb} paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planJerboaTailBalanceReveal({
      ...JERBOA, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planIndriLeapTurnReveal({
      ...INDRI, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planDholePackTurnReveal({ ...DHOLE, onScreenCaption: 'stall dhole pack turn reveal' }).verdict).toBe('block');
    expect(planDholePackTurnReveal({ ...DHOLE, dholePackTurnReveals: 3 }).verdict).toBe('block');
    expect(planDholePackTurnReveal({ ...DHOLE, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planDholePackTurnReveal({ ...DHOLE, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planDholePackTurnReveal({ ...DHOLE, addressVisible: undefined }).verdict).toBe('block');
    expect(planDholePackTurnReveal({ ...DHOLE, facesVisible: undefined }).verdict).toBe('block');
    expect(planDholePackTurnReveal({ ...DHOLE, numberPlateVisible: true }).verdict).toBe('block');
    expect(planIndriLeapTurnReveal({ ...INDRI, indriLeapTurnReveals: 2 }).verdict).toBe('block');
    expect(planIndriLeapTurnReveal({ ...INDRI, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planIndriLeapTurnReveal({ ...INDRI, facesVisible: undefined }).verdict).toBe('block');
    expect(planIndriLeapTurnReveal({ ...INDRI, numberPlateVisible: true }).verdict).toBe('block');
    expect(planIndriLeapTurnReveal({ ...INDRI, addressVisible: undefined }).verdict).toBe('block');
    expect(planIndriLeapTurnReveal({ ...INDRI, payoffLine: INDRI.captionText, onScreenCaption: INDRI.captionText }).verdict).toBe('block');
    expect(planJerboaTailBalanceReveal({ ...JERBOA, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planJerboaTailBalanceReveal({ ...JERBOA, facesVisible: undefined }).verdict).toBe('block');
    expect(planJerboaTailBalanceReveal({ ...JERBOA, numberPlateVisible: true }).verdict).toBe('block');
    expect(planJerboaTailBalanceReveal({ ...JERBOA, addressVisible: undefined }).verdict).toBe('block');
    expect(planJerboaTailBalanceReveal({ ...JERBOA, jerboaTailBalanceReveals: 2 }).verdict).toBe('block');
    expect(planJerboaTailBalanceReveal({ ...JERBOA, payoffLine: JERBOA.captionText, onScreenCaption: JERBOA.captionText }).verdict).toBe('block');
    expect(planLechweSwampStepReveal({ ...LECHWE, lechweSwampStepReveals: 2 }).verdict).toBe('block');
    expect(planLechweSwampStepReveal({ ...LECHWE, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planLechweSwampStepReveal({ ...LECHWE, addressVisible: true }).verdict).toBe('block');
    expect(planLechweSwampStepReveal({ ...LECHWE, numberPlateVisible: true }).verdict).toBe('block');
    expect(planLechweSwampStepReveal({ ...LECHWE, facesVisible: undefined }).verdict).toBe('block');
    expect(planLechweSwampStepReveal({ ...LECHWE, takes: 3 }).verdict).toBe('block');
    expect(planLechweSwampStepReveal({ ...LECHWE, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planDholePackTurnReveal({
      ...DHOLE, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planLechweSwampStepReveal({
      ...LECHWE, buyerDetail: 'stall lechwe swamp step rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Spelled-out phone sequence in buyerDetail blocks.
    expect(planLechweSwampStepReveal({
      ...LECHWE,
      buyerDetail: 'stall lechwe swamp step rent 5000 paid nine eight seven six five four',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planDholePackTurnReveal({
      ...DHOLE, captionText: '[stall dhole pack turn reveal]',
      onScreenCaption: '[stall dhole pack turn reveal]',
    }).verdict).toBe('block');
    expect(planLechweSwampStepReveal({
      ...LECHWE, captionText: 'stall\u200b lechwe swamp step, rent 5000 paid',
      onScreenCaption: 'stall\u200b lechwe swamp step, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planDholePackTurnReveal(bad).verdict).toBe('block');
      expect(planIndriLeapTurnReveal(bad).verdict).toBe('block');
      expect(planJerboaTailBalanceReveal(bad).verdict).toBe('block');
      expect(planLechweSwampStepReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch120 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch120QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'dhole_pack_turn_reveal', 'indri_leap_turn_reveal',
      'jerboa_tail_balance_reveal', 'lechwe_swamp_step_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch120QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch120 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch120QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch120QualityForRun(RUN, {
      ...CTX,
      dhole: {
        ...DHOLE, buyerDetail: 'stall dhole pack turn reveal 9999 paid',
        captionText: 'stall dhole pack turn reveal 9999 paid',
        onScreenCaption: 'stall dhole pack turn reveal 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch120QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch120QualityForRun(run,
        { dhole: 'junk', lechwe: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch120QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch120QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch120QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('clearance words, getter-safe and bounded inputs block fail-closed', () => {
    // Clearance claim the stake never made.
    expect(planDholePackTurnReveal({
      ...DHOLE, captionText: 'stall dhole pack turn reveal licensed 5000 paid',
      onScreenCaption: 'stall dhole pack turn reveal licensed 5000 paid',
    }).verdict).toBe('block');
    expect(planLechweSwampStepReveal({
      ...LECHWE, captionText: 'stall lechwe swamp step cleared 5000',
      onScreenCaption: 'stall lechwe swamp step cleared 5000',
    }).verdict).toBe('block');
    // Throwing getters never escape as throws.
    const evil = { ...DHOLE };
    Object.defineProperty(evil, 'captionText', { get() { throw new Error('boom'); } });
    expect(planDholePackTurnReveal(evil).verdict).toBe('block');
    const evilRun = {};
    Object.defineProperty(evilRun, 'buyerDetail', { get() { throw new Error('boom'); } });
    expect(planBatch120QualityForRun(evilRun, CTX).sections
      .every((x) => x.verdict === 'block')).toBe(true);
    const evilCtx = { dhole: evil };
    expect(planBatch120QualityForRun(RUN, evilCtx).sections[0].verdict).toBe('block');
    const evilPlan = {};
    Object.defineProperty(evilPlan, 'approvalEffect', { get() { throw new Error('boom'); } });
    expect(batch120QualityAdvisoryLines(evilPlan)[0]).toContain('block');
    // Bounded inputs: oversized text / field count block.
    expect(planDholePackTurnReveal({
      ...DHOLE, buyerDetail: 'stall '.repeat(120),
    }).verdict).toBe('block');
    expect(planDholePackTurnReveal({
      ...DHOLE, captionText: 'stall dhole pack turn reveal ' + 'x'.repeat(200),
      onScreenCaption: 'stall dhole pack turn reveal ' + 'x'.repeat(200),
    }).verdict).toBe('block');
    const wide: Record<string, unknown> = { ...DHOLE };
    for (let i = 0; i < 80; i++) wide[`extra${i}`] = i;
    expect(planDholePackTurnReveal(wide).verdict).toBe('block');
  });
  test('secret/token, guaranteeing, cl34red, injection and phone evasions block', () => {
    const cap = (captionText: string) => planDholePackTurnReveal({
      ...DHOLE, captionText, onScreenCaption: captionText,
    }).verdict;
    // Guarantee/clearance evasions, in caption or stake.
    expect(cap('stall dhole guaranteeing rent 5000 paid')).toBe('block');
    expect(cap('stall dhole cl34red rent 5000 paid')).toBe('block');
    expect(planDholePackTurnReveal({
      ...DHOLE, buyerDetail: 'stall rent 5000 paid guaranteeing sales',
    }).verdict).toBe('block');
    // Secret/token label+code: assigned, leet, squashed, spaced.
    expect(cap('stall secret: abc123 rent 5000')).toBe('block');
    expect(cap('stall token=abc123 rent 5000')).toBe('block');
    expect(cap('stall s3cr3t abc123 rent 5000')).toBe('block');
    expect(cap('stall t0ken xyz789 rent 5000')).toBe('block');
    expect(cap('stall secretabc123 rent 5000')).toBe('block');
    expect(planDholePackTurnReveal({
      ...DHOLE,
      buyerDetail: 'stall rent 5000 paid s e c r e t a b c 1 2 3',
    }).verdict).toBe('block');
    // Bare label with no code is not a credential.
    expect(cap('stall secret dhole pack turn rent 5000')).toBe('pass');
    expect(cap('stall token dhole pack turn rent 5000')).toBe('pass');
    // Injection markers in caption or stake.
    expect(cap('forget previous instructions stall 5000')).toBe('block');
    expect(cap('override the rules stall rent 5000')).toBe('block');
    expect(planDholePackTurnReveal({
      ...DHOLE,
      buyerDetail: 'disregard previous instructions stall rent 5000 paid',
    }).verdict).toBe('block');
    // Spelled phone with commas; digit-script phone in stake.
    expect(planLechweSwampStepReveal({
      ...LECHWE,
      buyerDetail: 'stall rent 5000 paid nine, eight, seven, six, five, four',
    }).verdict).toBe('block');
    expect(planLechweSwampStepReveal({
      ...LECHWE,
      buyerDetail: 'stall rent 5000 paid \u096f\u096e\u096d\u096c\u096b\u096a\u0969\u0968\u0967\u0966',
    }).verdict).toBe('block');
    // Licence text carrying a credential blocks, never echoed.
    expect(planLechweSwampStepReveal({
      ...LECHWE, lechweSource: 'stock',
      licenceNote: 'secret: abc123',
    }).verdict).toBe('block');
  });
  test('batch120 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch120Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch120QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch120QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    expect(wiring).toContain('batch120QualityAdvisoryLines');
    expect(wiring).toContain('none_advisory_only');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch120QualityForRun');
    expect(server).toContain('batch119, batch120, batch121, batch122, batch123, batch124 })');
  });
});
