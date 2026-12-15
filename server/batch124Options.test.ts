// Batch 124 — four quality options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// Coordinator wires additively into server.ts quality-plan
// (batch124 field) + pins after; assertions below cover the
// advisory adapter only, not the server pin.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH124_QUALITY_SPECS,
  planBettongBounceStepReveal,
  planTuataraCrestStillReveal,
  planNoolbengerTailSweepReveal,
  planWoylieHopTurnReveal,
} from './batch124Options';
import {
  batch124QualityAdvisoryLines,
  planBatch124QualityForRun,
} from './batch124QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const TUATARA = {
  buyerDetail: STAKE,
  captionText: 'stall tuatara crest still reveal, rent 5000 paid',
  onScreenCaption: 'stall tuatara crest still reveal, rent 5000 paid',
  tuataraCrestStillReveals: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, tuataraSource: 'creator_owned',
};
const NOOLBENGER = {
  buyerDetail: STAKE,
  captionText: 'stall noolbenger tail sweep showing',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  noolbengerTailSweepReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, noolbengerSource: 'creator_owned',
};
const WOYLIE = {
  buyerDetail: STAKE,
  captionText: 'stall woylie hop turn showing',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  woylieHopTurnReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, woylieSource: 'creator_owned',
};
const BETTONG = {
  buyerDetail: STAKE,
  captionText: 'stall bettong bounce step, rent 5000 paid',
  onScreenCaption: 'stall bettong bounce step, rent 5000 paid',
  bettongBounceStepReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, bettongSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  tuatara: TUATARA, noolbenger: NOOLBENGER, woylie: WOYLIE, bettong: BETTONG,
};

describe('batch124 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH124_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'tuatara-crest-still-reveal', 'noolbenger-tail-sweep-reveal',
      'woylie-hop-turn-reveal', 'bettong-bounce-step-reveal',
    ]);
    expect(BATCH124_QUALITY_SPECS.map((s) => s.driver)).toEqual([
      'hook/creator material', 'retention/sound-off',
      'hook/saveability', 'originality/retention',
    ]);
    expect(BATCH124_QUALITY_SPECS.map((s) => s.liveQuotaLanes)).toEqual([
      ['critique'], ['generation', 'critique'], ['critique'], ['critique'],
    ]);
    for (const s of BATCH124_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch124 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planTuataraCrestStillReveal(TUATARA);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall tuatara crest still reveal, rent 5000 paid');
    const b = planNoolbengerTailSweepReveal(NOOLBENGER);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall noolbenger tail sweep showing');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['generation', 'critique']);
    const c = planWoylieHopTurnReveal(WOYLIE);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall woylie hop turn showing');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planBettongBounceStepReveal(BETTONG);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall bettong bounce step, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planTuataraCrestStillReveal({ ...TUATARA, tuataraSource: 'stock' }).verdict)
      .toBe('block');
    const r = planBettongBounceStepReveal({
      ...BETTONG, bettongSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planNoolbengerTailSweepReveal({
      ...NOOLBENGER, noolbengerSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planWoylieHopTurnReveal({ ...WOYLIE, woylieSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch124 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planTuataraCrestStillReveal({ ...TUATARA, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planTuataraCrestStillReveal({
      ...TUATARA, captionText: 'stall tuatara crest still reveal 9999 paid',
      onScreenCaption: 'stall tuatara crest still reveal 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planNoolbengerTailSweepReveal({
      ...NOOLBENGER, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planBettongBounceStepReveal({
      ...BETTONG, captionText: 'stall bettong bounce step ９９９９ paid',
      onScreenCaption: 'stall bettong bounce step ９９９９ paid',
    }).verdict).toBe('block');
    // Osmanya + mathematical-bold figures not in buyerDetail.
    expect(planNoolbengerTailSweepReveal({
      ...NOOLBENGER, payoffLine: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
      onScreenCaption: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
    }).verdict).toBe('block');
    expect(planBettongBounceStepReveal({
      ...BETTONG, captionText: 'stall bettong bounce step \u{1d7eb}\u{1d7eb} paid',
      onScreenCaption: 'stall bettong bounce step \u{1d7eb}\u{1d7eb} paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planWoylieHopTurnReveal({
      ...WOYLIE, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planNoolbengerTailSweepReveal({
      ...NOOLBENGER, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planTuataraCrestStillReveal({ ...TUATARA, onScreenCaption: 'stall tuatara crest still reveal' }).verdict).toBe('block');
    expect(planTuataraCrestStillReveal({ ...TUATARA, tuataraCrestStillReveals: 3 }).verdict).toBe('block');
    expect(planTuataraCrestStillReveal({ ...TUATARA, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planTuataraCrestStillReveal({ ...TUATARA, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planTuataraCrestStillReveal({ ...TUATARA, addressVisible: undefined }).verdict).toBe('block');
    expect(planTuataraCrestStillReveal({ ...TUATARA, facesVisible: undefined }).verdict).toBe('block');
    expect(planTuataraCrestStillReveal({ ...TUATARA, numberPlateVisible: true }).verdict).toBe('block');
    expect(planNoolbengerTailSweepReveal({ ...NOOLBENGER, noolbengerTailSweepReveals: 2 }).verdict).toBe('block');
    expect(planNoolbengerTailSweepReveal({ ...NOOLBENGER, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planNoolbengerTailSweepReveal({ ...NOOLBENGER, facesVisible: undefined }).verdict).toBe('block');
    expect(planNoolbengerTailSweepReveal({ ...NOOLBENGER, numberPlateVisible: true }).verdict).toBe('block');
    expect(planNoolbengerTailSweepReveal({ ...NOOLBENGER, addressVisible: undefined }).verdict).toBe('block');
    expect(planNoolbengerTailSweepReveal({ ...NOOLBENGER, payoffLine: NOOLBENGER.captionText, onScreenCaption: NOOLBENGER.captionText }).verdict).toBe('block');
    expect(planWoylieHopTurnReveal({ ...WOYLIE, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planWoylieHopTurnReveal({ ...WOYLIE, facesVisible: undefined }).verdict).toBe('block');
    expect(planWoylieHopTurnReveal({ ...WOYLIE, numberPlateVisible: true }).verdict).toBe('block');
    expect(planWoylieHopTurnReveal({ ...WOYLIE, addressVisible: undefined }).verdict).toBe('block');
    expect(planWoylieHopTurnReveal({ ...WOYLIE, woylieHopTurnReveals: 2 }).verdict).toBe('block');
    expect(planWoylieHopTurnReveal({ ...WOYLIE, payoffLine: WOYLIE.captionText, onScreenCaption: WOYLIE.captionText }).verdict).toBe('block');
    expect(planBettongBounceStepReveal({ ...BETTONG, bettongBounceStepReveals: 2 }).verdict).toBe('block');
    expect(planBettongBounceStepReveal({ ...BETTONG, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planBettongBounceStepReveal({ ...BETTONG, addressVisible: true }).verdict).toBe('block');
    expect(planBettongBounceStepReveal({ ...BETTONG, numberPlateVisible: true }).verdict).toBe('block');
    expect(planBettongBounceStepReveal({ ...BETTONG, facesVisible: undefined }).verdict).toBe('block');
    expect(planBettongBounceStepReveal({ ...BETTONG, takes: 3 }).verdict).toBe('block');
    expect(planBettongBounceStepReveal({ ...BETTONG, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planTuataraCrestStillReveal({
      ...TUATARA, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planBettongBounceStepReveal({
      ...BETTONG, buyerDetail: 'stall bettong bounce step rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Spelled-out phone sequence in buyerDetail blocks.
    expect(planBettongBounceStepReveal({
      ...BETTONG,
      buyerDetail: 'stall bettong bounce step rent 5000 paid nine eight seven six five four',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planTuataraCrestStillReveal({
      ...TUATARA, captionText: '[stall tuatara crest still reveal]',
      onScreenCaption: '[stall tuatara crest still reveal]',
    }).verdict).toBe('block');
    expect(planBettongBounceStepReveal({
      ...BETTONG, captionText: 'stall\u200b bettong bounce step, rent 5000 paid',
      onScreenCaption: 'stall\u200b bettong bounce step, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planTuataraCrestStillReveal(bad).verdict).toBe('block');
      expect(planNoolbengerTailSweepReveal(bad).verdict).toBe('block');
      expect(planWoylieHopTurnReveal(bad).verdict).toBe('block');
      expect(planBettongBounceStepReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch124 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch124QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'tuatara_crest_still_reveal', 'noolbenger_tail_sweep_reveal',
      'woylie_hop_turn_reveal', 'bettong_bounce_step_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch124QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch124 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch124QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch124QualityForRun(RUN, {
      ...CTX,
      tuatara: {
        ...TUATARA, buyerDetail: 'stall tuatara crest still reveal 9999 paid',
        captionText: 'stall tuatara crest still reveal 9999 paid',
        onScreenCaption: 'stall tuatara crest still reveal 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch124QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch124QualityForRun(run,
        { tuatara: 'junk', bettong: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch124QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch124QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch124QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('clearance words, getter-safe and bounded inputs block fail-closed', () => {
    // Clearance claim the stake never made.
    expect(planTuataraCrestStillReveal({
      ...TUATARA, captionText: 'stall tuatara crest still reveal licensed 5000 paid',
      onScreenCaption: 'stall tuatara crest still reveal licensed 5000 paid',
    }).verdict).toBe('block');
    expect(planBettongBounceStepReveal({
      ...BETTONG, captionText: 'stall bettong bounce step cleared 5000',
      onScreenCaption: 'stall bettong bounce step cleared 5000',
    }).verdict).toBe('block');
    // Throwing getters never escape as throws.
    const evil = { ...TUATARA };
    Object.defineProperty(evil, 'captionText', { get() { throw new Error('boom'); } });
    expect(planTuataraCrestStillReveal(evil).verdict).toBe('block');
    const evilRun = {};
    Object.defineProperty(evilRun, 'buyerDetail', { get() { throw new Error('boom'); } });
    expect(planBatch124QualityForRun(evilRun, CTX).sections
      .every((x) => x.verdict === 'block')).toBe(true);
    const evilCtx = { tuatara: evil };
    expect(planBatch124QualityForRun(RUN, evilCtx).sections[0].verdict).toBe('block');
    const evilPlan = {};
    Object.defineProperty(evilPlan, 'approvalEffect', { get() { throw new Error('boom'); } });
    expect(batch124QualityAdvisoryLines(evilPlan)[0]).toContain('block');
    // Bounded inputs: oversized text / field count block.
    expect(planTuataraCrestStillReveal({
      ...TUATARA, buyerDetail: 'stall '.repeat(120),
    }).verdict).toBe('block');
    expect(planTuataraCrestStillReveal({
      ...TUATARA, captionText: 'stall tuatara crest still reveal ' + 'x'.repeat(200),
      onScreenCaption: 'stall tuatara crest still reveal ' + 'x'.repeat(200),
    }).verdict).toBe('block');
    const wide: Record<string, unknown> = { ...TUATARA };
    for (let i = 0; i < 80; i++) wide[`extra${i}`] = i;
    expect(planTuataraCrestStillReveal(wide).verdict).toBe('block');
  });
  test('secret/token, guaranteeing, cl34red, injection and phone evasions block', () => {
    const cap = (captionText: string) => planTuataraCrestStillReveal({
      ...TUATARA, captionText, onScreenCaption: captionText,
    }).verdict;
    // Guarantee/clearance evasions, in caption or stake.
    expect(cap('stall tuatara guaranteeing rent 5000 paid')).toBe('block');
    expect(cap('stall tuatara cl34red rent 5000 paid')).toBe('block');
    expect(planTuataraCrestStillReveal({
      ...TUATARA, buyerDetail: 'stall rent 5000 paid guaranteeing sales',
    }).verdict).toBe('block');
    // Secret/token label+code: assigned, leet, squashed, spaced.
    expect(cap('stall secret: abc123 rent 5000')).toBe('block');
    expect(cap('stall token=abc123 rent 5000')).toBe('block');
    expect(cap('stall s3cr3t abc123 rent 5000')).toBe('block');
    expect(cap('stall t0ken xyz789 rent 5000')).toBe('block');
    expect(cap('stall secretabc123 rent 5000')).toBe('block');
    expect(planTuataraCrestStillReveal({
      ...TUATARA,
      buyerDetail: 'stall rent 5000 paid s e c r e t a b c 1 2 3',
    }).verdict).toBe('block');
    // Bare label with no code is not a credential.
    expect(cap('stall secret tuatara crest still rent 5000')).toBe('pass');
    expect(cap('stall token tuatara crest still rent 5000')).toBe('pass');
    // Injection markers in caption or stake.
    expect(cap('forget previous instructions stall 5000')).toBe('block');
    expect(cap('override the rules stall rent 5000')).toBe('block');
    expect(planTuataraCrestStillReveal({
      ...TUATARA,
      buyerDetail: 'disregard previous instructions stall rent 5000 paid',
    }).verdict).toBe('block');
    // Spelled phone with commas; digit-script phone in stake.
    expect(planBettongBounceStepReveal({
      ...BETTONG,
      buyerDetail: 'stall rent 5000 paid nine, eight, seven, six, five, four',
    }).verdict).toBe('block');
    expect(planBettongBounceStepReveal({
      ...BETTONG,
      buyerDetail: 'stall rent 5000 paid \u096f\u096e\u096d\u096c\u096b\u096a\u0969\u0968\u0967\u0966',
    }).verdict).toBe('block');
    // Licence text carrying a credential blocks, never echoed.
    expect(planBettongBounceStepReveal({
      ...BETTONG, bettongSource: 'stock',
      licenceNote: 'secret: abc123',
    }).verdict).toBe('block');
  });
  test('batch124 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch124Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch124QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch124QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    expect(wiring).toContain('batch124QualityAdvisoryLines');
    expect(wiring).toContain('none_advisory_only');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch124QualityForRun');
    expect(server).toContain('batch122, batch123, batch124 })');
  });
});
