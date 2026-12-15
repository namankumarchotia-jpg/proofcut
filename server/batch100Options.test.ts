// Batch 100 — four quality options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// Wired additively into server.ts quality-plan (batch100 field);
// wiring assertions below cover the advisory adapter + server pin.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH100_QUALITY_SPECS,
  planChevrotainStepEmergeReveal,
  planJerboaLeapBounceReveal,
  planFossaTreeDescentReveal,
  planKaguCrestRaiseReveal,
} from './batch100Options';
import {
  batch100QualityAdvisoryLines,
  planBatch100QualityForRun,
} from './batch100QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const JERBOA = {
  buyerDetail: STAKE,
  captionText: 'stall jerboa leap bounce reveal, rent 5000 paid',
  onScreenCaption: 'stall jerboa leap bounce reveal, rent 5000 paid',
  jerboaLeapBounceReveals: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, jerboaSource: 'creator_owned',
};
const FOSSA = {
  buyerDetail: STAKE,
  captionText: 'stall fossa tree descent showing',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  fossaTreeDescentReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, fossaSource: 'creator_owned',
};
const KAGU = {
  buyerDetail: STAKE,
  captionText: 'stall kagu crest raise showing',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  kaguCrestRaiseReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, kaguSource: 'creator_owned',
};
const CHEVROTAIN = {
  buyerDetail: STAKE,
  captionText: 'stall chevrotain step emerge, rent 5000 paid',
  onScreenCaption: 'stall chevrotain step emerge, rent 5000 paid',
  chevrotainStepEmergeReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, chevrotainSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  jerboa: JERBOA, fossa: FOSSA, kagu: KAGU, chevrotain: CHEVROTAIN,
};

describe('batch100 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH100_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'jerboa-leap-bounce-reveal', 'fossa-tree-descent-reveal',
      'kagu-crest-raise-reveal', 'chevrotain-step-emerge-reveal',
    ]);
    expect(BATCH100_QUALITY_SPECS.map((s) => s.driver)).toEqual([
      'hook/creator material', 'retention/sound-off',
      'hook/saveability', 'originality/retention',
    ]);
    expect(BATCH100_QUALITY_SPECS.map((s) => s.liveQuotaLanes)).toEqual([
      ['critique'], ['generation', 'critique'], ['critique'], ['critique'],
    ]);
    for (const s of BATCH100_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch100 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planJerboaLeapBounceReveal(JERBOA);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall jerboa leap bounce reveal, rent 5000 paid');
    const b = planFossaTreeDescentReveal(FOSSA);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall fossa tree descent showing');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['generation', 'critique']);
    const c = planKaguCrestRaiseReveal(KAGU);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall kagu crest raise showing');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planChevrotainStepEmergeReveal(CHEVROTAIN);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall chevrotain step emerge, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planJerboaLeapBounceReveal({ ...JERBOA, jerboaSource: 'stock' }).verdict)
      .toBe('block');
    const r = planChevrotainStepEmergeReveal({
      ...CHEVROTAIN, chevrotainSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planFossaTreeDescentReveal({
      ...FOSSA, fossaSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planKaguCrestRaiseReveal({ ...KAGU, kaguSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch100 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planJerboaLeapBounceReveal({ ...JERBOA, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planJerboaLeapBounceReveal({
      ...JERBOA, captionText: 'stall jerboa leap bounce reveal 9999 paid',
      onScreenCaption: 'stall jerboa leap bounce reveal 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planFossaTreeDescentReveal({
      ...FOSSA, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planChevrotainStepEmergeReveal({
      ...CHEVROTAIN, captionText: 'stall chevrotain step emerge ９９９９ paid',
      onScreenCaption: 'stall chevrotain step emerge ９９９９ paid',
    }).verdict).toBe('block');
    // Osmanya + mathematical-bold figures not in buyerDetail.
    expect(planFossaTreeDescentReveal({
      ...FOSSA, payoffLine: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
      onScreenCaption: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
    }).verdict).toBe('block');
    expect(planChevrotainStepEmergeReveal({
      ...CHEVROTAIN, captionText: 'stall chevrotain step emerge \u{1d7eb}\u{1d7eb} paid',
      onScreenCaption: 'stall chevrotain step emerge \u{1d7eb}\u{1d7eb} paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planKaguCrestRaiseReveal({
      ...KAGU, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planFossaTreeDescentReveal({
      ...FOSSA, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planJerboaLeapBounceReveal({ ...JERBOA, onScreenCaption: 'stall jerboa leap bounce reveal' }).verdict).toBe('block');
    expect(planJerboaLeapBounceReveal({ ...JERBOA, jerboaLeapBounceReveals: 3 }).verdict).toBe('block');
    expect(planJerboaLeapBounceReveal({ ...JERBOA, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planJerboaLeapBounceReveal({ ...JERBOA, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planJerboaLeapBounceReveal({ ...JERBOA, addressVisible: undefined }).verdict).toBe('block');
    expect(planJerboaLeapBounceReveal({ ...JERBOA, facesVisible: undefined }).verdict).toBe('block');
    expect(planJerboaLeapBounceReveal({ ...JERBOA, numberPlateVisible: true }).verdict).toBe('block');
    expect(planFossaTreeDescentReveal({ ...FOSSA, fossaTreeDescentReveals: 2 }).verdict).toBe('block');
    expect(planFossaTreeDescentReveal({ ...FOSSA, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planFossaTreeDescentReveal({ ...FOSSA, facesVisible: undefined }).verdict).toBe('block');
    expect(planFossaTreeDescentReveal({ ...FOSSA, numberPlateVisible: true }).verdict).toBe('block');
    expect(planFossaTreeDescentReveal({ ...FOSSA, addressVisible: undefined }).verdict).toBe('block');
    expect(planFossaTreeDescentReveal({ ...FOSSA, payoffLine: FOSSA.captionText, onScreenCaption: FOSSA.captionText }).verdict).toBe('block');
    expect(planKaguCrestRaiseReveal({ ...KAGU, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planKaguCrestRaiseReveal({ ...KAGU, facesVisible: undefined }).verdict).toBe('block');
    expect(planKaguCrestRaiseReveal({ ...KAGU, numberPlateVisible: true }).verdict).toBe('block');
    expect(planKaguCrestRaiseReveal({ ...KAGU, addressVisible: undefined }).verdict).toBe('block');
    expect(planKaguCrestRaiseReveal({ ...KAGU, kaguCrestRaiseReveals: 2 }).verdict).toBe('block');
    expect(planKaguCrestRaiseReveal({ ...KAGU, payoffLine: KAGU.captionText, onScreenCaption: KAGU.captionText }).verdict).toBe('block');
    expect(planChevrotainStepEmergeReveal({ ...CHEVROTAIN, chevrotainStepEmergeReveals: 2 }).verdict).toBe('block');
    expect(planChevrotainStepEmergeReveal({ ...CHEVROTAIN, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planChevrotainStepEmergeReveal({ ...CHEVROTAIN, addressVisible: true }).verdict).toBe('block');
    expect(planChevrotainStepEmergeReveal({ ...CHEVROTAIN, numberPlateVisible: true }).verdict).toBe('block');
    expect(planChevrotainStepEmergeReveal({ ...CHEVROTAIN, facesVisible: undefined }).verdict).toBe('block');
    expect(planChevrotainStepEmergeReveal({ ...CHEVROTAIN, takes: 3 }).verdict).toBe('block');
    expect(planChevrotainStepEmergeReveal({ ...CHEVROTAIN, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planJerboaLeapBounceReveal({
      ...JERBOA, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planChevrotainStepEmergeReveal({
      ...CHEVROTAIN, buyerDetail: 'stall chevrotain step emerge rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Spelled-out phone sequence in buyerDetail blocks.
    expect(planChevrotainStepEmergeReveal({
      ...CHEVROTAIN,
      buyerDetail: 'stall chevrotain step emerge rent 5000 paid nine eight seven six five four',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planJerboaLeapBounceReveal({
      ...JERBOA, captionText: '[stall jerboa leap bounce reveal]',
      onScreenCaption: '[stall jerboa leap bounce reveal]',
    }).verdict).toBe('block');
    expect(planChevrotainStepEmergeReveal({
      ...CHEVROTAIN, captionText: 'stall\u200b chevrotain step emerge, rent 5000 paid',
      onScreenCaption: 'stall\u200b chevrotain step emerge, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planJerboaLeapBounceReveal(bad).verdict).toBe('block');
      expect(planFossaTreeDescentReveal(bad).verdict).toBe('block');
      expect(planKaguCrestRaiseReveal(bad).verdict).toBe('block');
      expect(planChevrotainStepEmergeReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch100 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch100QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'jerboa_leap_bounce_reveal', 'fossa_tree_descent_reveal',
      'kagu_crest_raise_reveal', 'chevrotain_step_emerge_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch100QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch100 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch100QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch100QualityForRun(RUN, {
      ...CTX,
      jerboa: {
        ...JERBOA, buyerDetail: 'stall jerboa leap bounce reveal 9999 paid',
        captionText: 'stall jerboa leap bounce reveal 9999 paid',
        onScreenCaption: 'stall jerboa leap bounce reveal 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch100QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch100QualityForRun(run,
        { jerboa: 'junk', chevrotain: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch100QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch100QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch100QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('clearance words, getter-safe and bounded inputs block fail-closed', () => {
    // Clearance claim the stake never made.
    expect(planJerboaLeapBounceReveal({
      ...JERBOA, captionText: 'stall jerboa leap bounce reveal licensed 5000 paid',
      onScreenCaption: 'stall jerboa leap bounce reveal licensed 5000 paid',
    }).verdict).toBe('block');
    expect(planChevrotainStepEmergeReveal({
      ...CHEVROTAIN, captionText: 'stall chevrotain step emerge cleared 5000',
      onScreenCaption: 'stall chevrotain step emerge cleared 5000',
    }).verdict).toBe('block');
    // Throwing getters never escape as throws.
    const evil = { ...JERBOA };
    Object.defineProperty(evil, 'captionText', { get() { throw new Error('boom'); } });
    expect(planJerboaLeapBounceReveal(evil).verdict).toBe('block');
    const evilRun = {};
    Object.defineProperty(evilRun, 'buyerDetail', { get() { throw new Error('boom'); } });
    expect(planBatch100QualityForRun(evilRun, CTX).sections
      .every((x) => x.verdict === 'block')).toBe(true);
    const evilCtx = { jerboa: evil };
    expect(planBatch100QualityForRun(RUN, evilCtx).sections[0].verdict).toBe('block');
    const evilPlan = {};
    Object.defineProperty(evilPlan, 'approvalEffect', { get() { throw new Error('boom'); } });
    expect(batch100QualityAdvisoryLines(evilPlan)[0]).toContain('block');
    // Bounded inputs: oversized text / field count block.
    expect(planJerboaLeapBounceReveal({
      ...JERBOA, buyerDetail: 'stall '.repeat(120),
    }).verdict).toBe('block');
    expect(planJerboaLeapBounceReveal({
      ...JERBOA, captionText: 'stall jerboa leap bounce reveal ' + 'x'.repeat(200),
      onScreenCaption: 'stall jerboa leap bounce reveal ' + 'x'.repeat(200),
    }).verdict).toBe('block');
    const wide: Record<string, unknown> = { ...JERBOA };
    for (let i = 0; i < 80; i++) wide[`extra${i}`] = i;
    expect(planJerboaLeapBounceReveal(wide).verdict).toBe('block');
  });
  test('batch100 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch100Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch100QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch100QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    expect(wiring).toContain('batch100QualityAdvisoryLines');
    expect(wiring).toContain('none_advisory_only');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch100QualityForRun');
    expect(server).toContain('batch99, batch100, batch101, batch102, batch103, batch104, batch105, batch106, batch107, batch108, batch109, batch110, batch111, batch112, batch113, batch114, batch115, batch116, batch117, batch118, batch119, batch120, batch121, batch122, batch123, batch124 })');
  });
});
