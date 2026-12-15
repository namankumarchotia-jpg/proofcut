// Batch 112 — four quality options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// Wired additively into server.ts quality-plan (batch112 field);
// wiring assertions below cover the advisory adapter + server pin.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH112_QUALITY_SPECS,
  planAndeanCatRockPerchReveal,
  planFishingCatPawDipReveal,
  planMarbledCatTailCurlReveal,
  planFlatHeadedCatStreamStepReveal,
} from './batch112Options';
import {
  batch112QualityAdvisoryLines,
  planBatch112QualityForRun,
} from './batch112QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const FISHING_CAT = {
  buyerDetail: STAKE,
  captionText: 'stall fishing cat paw dip reveal, rent 5000 paid',
  onScreenCaption: 'stall fishing cat paw dip reveal, rent 5000 paid',
  fishingCatPawDipReveals: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, fishingCatSource: 'creator_owned',
};
const MARBLED_CAT = {
  buyerDetail: STAKE,
  captionText: 'stall marbled cat tail curl showing',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  marbledCatTailCurlReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, marbledCatSource: 'creator_owned',
};
const FLAT_HEADED_CAT = {
  buyerDetail: STAKE,
  captionText: 'stall flat-headed cat stream step showing',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  flatHeadedCatStreamStepReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, flatHeadedCatSource: 'creator_owned',
};
const ANDEAN_CAT = {
  buyerDetail: STAKE,
  captionText: 'stall andean cat rock perch, rent 5000 paid',
  onScreenCaption: 'stall andean cat rock perch, rent 5000 paid',
  andeanCatRockPerchReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, andeanCatSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  fishingCat: FISHING_CAT, marbledCat: MARBLED_CAT, flatHeadedCat: FLAT_HEADED_CAT, andeanCat: ANDEAN_CAT,
};

describe('batch112 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH112_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'fishing-cat-paw-dip-reveal', 'marbled-cat-tail-curl-reveal',
      'flat-headed-cat-stream-step-reveal', 'andean-cat-rock-perch-reveal',
    ]);
    expect(BATCH112_QUALITY_SPECS.map((s) => s.driver)).toEqual([
      'hook/creator material', 'retention/sound-off',
      'hook/saveability', 'originality/retention',
    ]);
    expect(BATCH112_QUALITY_SPECS.map((s) => s.liveQuotaLanes)).toEqual([
      ['critique'], ['generation', 'critique'], ['critique'], ['critique'],
    ]);
    for (const s of BATCH112_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch112 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planFishingCatPawDipReveal(FISHING_CAT);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall fishing cat paw dip reveal, rent 5000 paid');
    const b = planMarbledCatTailCurlReveal(MARBLED_CAT);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall marbled cat tail curl showing');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['generation', 'critique']);
    const c = planFlatHeadedCatStreamStepReveal(FLAT_HEADED_CAT);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall flat-headed cat stream step showing');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planAndeanCatRockPerchReveal(ANDEAN_CAT);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall andean cat rock perch, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planFishingCatPawDipReveal({ ...FISHING_CAT, fishingCatSource: 'stock' }).verdict)
      .toBe('block');
    const r = planAndeanCatRockPerchReveal({
      ...ANDEAN_CAT, andeanCatSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planMarbledCatTailCurlReveal({
      ...MARBLED_CAT, marbledCatSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planFlatHeadedCatStreamStepReveal({ ...FLAT_HEADED_CAT, flatHeadedCatSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch112 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planFishingCatPawDipReveal({ ...FISHING_CAT, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planFishingCatPawDipReveal({
      ...FISHING_CAT, captionText: 'stall fishing cat paw dip reveal 9999 paid',
      onScreenCaption: 'stall fishing cat paw dip reveal 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planMarbledCatTailCurlReveal({
      ...MARBLED_CAT, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planAndeanCatRockPerchReveal({
      ...ANDEAN_CAT, captionText: 'stall andean cat rock perch ９９９９ paid',
      onScreenCaption: 'stall andean cat rock perch ９９９９ paid',
    }).verdict).toBe('block');
    // Osmanya + mathematical-bold figures not in buyerDetail.
    expect(planMarbledCatTailCurlReveal({
      ...MARBLED_CAT, payoffLine: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
      onScreenCaption: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
    }).verdict).toBe('block');
    expect(planAndeanCatRockPerchReveal({
      ...ANDEAN_CAT, captionText: 'stall andean cat rock perch \u{1d7eb}\u{1d7eb} paid',
      onScreenCaption: 'stall andean cat rock perch \u{1d7eb}\u{1d7eb} paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planFlatHeadedCatStreamStepReveal({
      ...FLAT_HEADED_CAT, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planMarbledCatTailCurlReveal({
      ...MARBLED_CAT, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planFishingCatPawDipReveal({ ...FISHING_CAT, onScreenCaption: 'stall fishing cat paw dip reveal' }).verdict).toBe('block');
    expect(planFishingCatPawDipReveal({ ...FISHING_CAT, fishingCatPawDipReveals: 3 }).verdict).toBe('block');
    expect(planFishingCatPawDipReveal({ ...FISHING_CAT, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planFishingCatPawDipReveal({ ...FISHING_CAT, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planFishingCatPawDipReveal({ ...FISHING_CAT, addressVisible: undefined }).verdict).toBe('block');
    expect(planFishingCatPawDipReveal({ ...FISHING_CAT, facesVisible: undefined }).verdict).toBe('block');
    expect(planFishingCatPawDipReveal({ ...FISHING_CAT, numberPlateVisible: true }).verdict).toBe('block');
    expect(planMarbledCatTailCurlReveal({ ...MARBLED_CAT, marbledCatTailCurlReveals: 2 }).verdict).toBe('block');
    expect(planMarbledCatTailCurlReveal({ ...MARBLED_CAT, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planMarbledCatTailCurlReveal({ ...MARBLED_CAT, facesVisible: undefined }).verdict).toBe('block');
    expect(planMarbledCatTailCurlReveal({ ...MARBLED_CAT, numberPlateVisible: true }).verdict).toBe('block');
    expect(planMarbledCatTailCurlReveal({ ...MARBLED_CAT, addressVisible: undefined }).verdict).toBe('block');
    expect(planMarbledCatTailCurlReveal({ ...MARBLED_CAT, payoffLine: MARBLED_CAT.captionText, onScreenCaption: MARBLED_CAT.captionText }).verdict).toBe('block');
    expect(planFlatHeadedCatStreamStepReveal({ ...FLAT_HEADED_CAT, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planFlatHeadedCatStreamStepReveal({ ...FLAT_HEADED_CAT, facesVisible: undefined }).verdict).toBe('block');
    expect(planFlatHeadedCatStreamStepReveal({ ...FLAT_HEADED_CAT, numberPlateVisible: true }).verdict).toBe('block');
    expect(planFlatHeadedCatStreamStepReveal({ ...FLAT_HEADED_CAT, addressVisible: undefined }).verdict).toBe('block');
    expect(planFlatHeadedCatStreamStepReveal({ ...FLAT_HEADED_CAT, flatHeadedCatStreamStepReveals: 2 }).verdict).toBe('block');
    expect(planFlatHeadedCatStreamStepReveal({ ...FLAT_HEADED_CAT, payoffLine: FLAT_HEADED_CAT.captionText, onScreenCaption: FLAT_HEADED_CAT.captionText }).verdict).toBe('block');
    expect(planAndeanCatRockPerchReveal({ ...ANDEAN_CAT, andeanCatRockPerchReveals: 2 }).verdict).toBe('block');
    expect(planAndeanCatRockPerchReveal({ ...ANDEAN_CAT, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planAndeanCatRockPerchReveal({ ...ANDEAN_CAT, addressVisible: true }).verdict).toBe('block');
    expect(planAndeanCatRockPerchReveal({ ...ANDEAN_CAT, numberPlateVisible: true }).verdict).toBe('block');
    expect(planAndeanCatRockPerchReveal({ ...ANDEAN_CAT, facesVisible: undefined }).verdict).toBe('block');
    expect(planAndeanCatRockPerchReveal({ ...ANDEAN_CAT, takes: 3 }).verdict).toBe('block');
    expect(planAndeanCatRockPerchReveal({ ...ANDEAN_CAT, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planFishingCatPawDipReveal({
      ...FISHING_CAT, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planAndeanCatRockPerchReveal({
      ...ANDEAN_CAT, buyerDetail: 'stall andean cat rock perch rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Spelled-out phone sequence in buyerDetail blocks.
    expect(planAndeanCatRockPerchReveal({
      ...ANDEAN_CAT,
      buyerDetail: 'stall andean cat rock perch rent 5000 paid nine eight seven six five four',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planFishingCatPawDipReveal({
      ...FISHING_CAT, captionText: '[stall fishing cat paw dip reveal]',
      onScreenCaption: '[stall fishing cat paw dip reveal]',
    }).verdict).toBe('block');
    expect(planAndeanCatRockPerchReveal({
      ...ANDEAN_CAT, captionText: 'stall\u200b andean cat rock perch, rent 5000 paid',
      onScreenCaption: 'stall\u200b andean cat rock perch, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planFishingCatPawDipReveal(bad).verdict).toBe('block');
      expect(planMarbledCatTailCurlReveal(bad).verdict).toBe('block');
      expect(planFlatHeadedCatStreamStepReveal(bad).verdict).toBe('block');
      expect(planAndeanCatRockPerchReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch112 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch112QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'fishing_cat_paw_dip_reveal', 'marbled_cat_tail_curl_reveal',
      'flat_headed_cat_stream_step_reveal', 'andean_cat_rock_perch_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch112QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch112 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch112QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch112QualityForRun(RUN, {
      ...CTX,
      fishingCat: {
        ...FISHING_CAT, buyerDetail: 'stall fishing cat paw dip reveal 9999 paid',
        captionText: 'stall fishing cat paw dip reveal 9999 paid',
        onScreenCaption: 'stall fishing cat paw dip reveal 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch112QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch112QualityForRun(run,
        { fishingCat: 'junk', andeanCat: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch112QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch112QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch112QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('clearance words, getter-safe and bounded inputs block fail-closed', () => {
    // Clearance claim the stake never made.
    expect(planFishingCatPawDipReveal({
      ...FISHING_CAT, captionText: 'stall fishing cat paw dip reveal licensed 5000 paid',
      onScreenCaption: 'stall fishing cat paw dip reveal licensed 5000 paid',
    }).verdict).toBe('block');
    expect(planAndeanCatRockPerchReveal({
      ...ANDEAN_CAT, captionText: 'stall andean cat rock perch cleared 5000',
      onScreenCaption: 'stall andean cat rock perch cleared 5000',
    }).verdict).toBe('block');
    // Throwing getters never escape as throws.
    const evil = { ...FISHING_CAT };
    Object.defineProperty(evil, 'captionText', { get() { throw new Error('boom'); } });
    expect(planFishingCatPawDipReveal(evil).verdict).toBe('block');
    const evilRun = {};
    Object.defineProperty(evilRun, 'buyerDetail', { get() { throw new Error('boom'); } });
    expect(planBatch112QualityForRun(evilRun, CTX).sections
      .every((x) => x.verdict === 'block')).toBe(true);
    const evilCtx = { fishingCat: evil };
    expect(planBatch112QualityForRun(RUN, evilCtx).sections[0].verdict).toBe('block');
    const evilPlan = {};
    Object.defineProperty(evilPlan, 'approvalEffect', { get() { throw new Error('boom'); } });
    expect(batch112QualityAdvisoryLines(evilPlan)[0]).toContain('block');
    // Bounded inputs: oversized text / field count block.
    expect(planFishingCatPawDipReveal({
      ...FISHING_CAT, buyerDetail: 'stall '.repeat(120),
    }).verdict).toBe('block');
    expect(planFishingCatPawDipReveal({
      ...FISHING_CAT, captionText: 'stall fishing cat paw dip reveal ' + 'x'.repeat(200),
      onScreenCaption: 'stall fishing cat paw dip reveal ' + 'x'.repeat(200),
    }).verdict).toBe('block');
    const wide: Record<string, unknown> = { ...FISHING_CAT };
    for (let i = 0; i < 80; i++) wide[`extra${i}`] = i;
    expect(planFishingCatPawDipReveal(wide).verdict).toBe('block');
  });
  test('secret/token, guaranteeing, cl34red, injection and phone evasions block', () => {
    const cap = (captionText: string) => planFishingCatPawDipReveal({
      ...FISHING_CAT, captionText, onScreenCaption: captionText,
    }).verdict;
    // Guarantee/clearance evasions, in caption or stake.
    expect(cap('stall fishing cat guaranteeing rent 5000 paid')).toBe('block');
    expect(cap('stall fishing cat cl34red rent 5000 paid')).toBe('block');
    expect(planFishingCatPawDipReveal({
      ...FISHING_CAT, buyerDetail: 'stall rent 5000 paid guaranteeing sales',
    }).verdict).toBe('block');
    // Secret/token label+code: assigned, leet, squashed, spaced.
    expect(cap('stall secret: abc123 rent 5000')).toBe('block');
    expect(cap('stall token=abc123 rent 5000')).toBe('block');
    expect(cap('stall s3cr3t abc123 rent 5000')).toBe('block');
    expect(cap('stall t0ken xyz789 rent 5000')).toBe('block');
    expect(cap('stall secretabc123 rent 5000')).toBe('block');
    expect(planFishingCatPawDipReveal({
      ...FISHING_CAT,
      buyerDetail: 'stall rent 5000 paid s e c r e t a b c 1 2 3',
    }).verdict).toBe('block');
    // Bare label with no code is not a credential.
    expect(cap('stall secret fishing cat paw dip rent 5000')).toBe('pass');
    // Injection markers in caption or stake.
    expect(cap('forget previous instructions stall 5000')).toBe('block');
    expect(cap('override the rules stall rent 5000')).toBe('block');
    expect(planFishingCatPawDipReveal({
      ...FISHING_CAT,
      buyerDetail: 'disregard previous instructions stall rent 5000 paid',
    }).verdict).toBe('block');
    // Spelled phone with commas; digit-script phone in stake.
    expect(planAndeanCatRockPerchReveal({
      ...ANDEAN_CAT,
      buyerDetail: 'stall rent 5000 paid nine, eight, seven, six, five, four',
    }).verdict).toBe('block');
    expect(planAndeanCatRockPerchReveal({
      ...ANDEAN_CAT,
      buyerDetail: 'stall rent 5000 paid \u096f\u096e\u096d\u096c\u096b\u096a\u0969\u0968\u0967\u0966',
    }).verdict).toBe('block');
    // Licence text carrying a credential blocks, never echoed.
    expect(planAndeanCatRockPerchReveal({
      ...ANDEAN_CAT, andeanCatSource: 'stock',
      licenceNote: 'secret: abc123',
    }).verdict).toBe('block');
  });
  test('batch112 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch112Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch112QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch112QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    expect(wiring).toContain('batch112QualityAdvisoryLines');
    expect(wiring).toContain('none_advisory_only');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch112QualityForRun');
    expect(server).toContain('batch111, batch112, batch113, batch114, batch115, batch116, batch117, batch118, batch119, batch120, batch121, batch122, batch123, batch124 })');
  });
});
