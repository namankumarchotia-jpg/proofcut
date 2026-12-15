// Batch 97 — four quality options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// Wired additively into server.ts quality-plan (batch97 field);
// wiring assertions below cover the advisory adapter + server pin.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH97_QUALITY_SPECS,
  planDugongTailFlukeReveal,
  planAyeAyeFingerTapReveal,
  planManateeWhiskerBrushReveal,
  planPikaHaystackDashReveal,
} from './batch97Options';
import {
  batch97QualityAdvisoryLines,
  planBatch97QualityForRun,
} from './batch97QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const AYE_AYE = {
  buyerDetail: STAKE,
  captionText: 'stall aye-aye finger tap reveal, rent 5000 paid',
  onScreenCaption: 'stall aye-aye finger tap reveal, rent 5000 paid',
  ayeAyeFingerTapReveals: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, ayeAyeSource: 'creator_owned',
};
const MANATEE = {
  buyerDetail: STAKE,
  captionText: 'stall manatee whisker brush showing',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  manateeWhiskerBrushReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, manateeSource: 'creator_owned',
};
const PIKA = {
  buyerDetail: STAKE,
  captionText: 'stall pika haystack dash showing',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  pikaHaystackDashReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, pikaSource: 'creator_owned',
};
const DUGONG = {
  buyerDetail: STAKE,
  captionText: 'stall dugong tail fluke, rent 5000 paid',
  onScreenCaption: 'stall dugong tail fluke, rent 5000 paid',
  dugongTailFlukes: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, dugongSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  ayeAye: AYE_AYE, manatee: MANATEE, pika: PIKA, dugong: DUGONG,
};

describe('batch97 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH97_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'aye-aye-finger-tap-reveal', 'manatee-whisker-brush-reveal',
      'pika-haystack-dash-reveal', 'dugong-tail-fluke-reveal',
    ]);
    expect(BATCH97_QUALITY_SPECS.map((s) => s.driver)).toEqual([
      'hook/creator material', 'retention/sound-off',
      'hook/saveability', 'originality/retention',
    ]);
    expect(BATCH97_QUALITY_SPECS.map((s) => s.liveQuotaLanes)).toEqual([
      ['critique'], ['generation', 'critique'], ['critique'], ['critique'],
    ]);
    for (const s of BATCH97_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch97 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planAyeAyeFingerTapReveal(AYE_AYE);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall aye-aye finger tap reveal, rent 5000 paid');
    const b = planManateeWhiskerBrushReveal(MANATEE);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall manatee whisker brush showing');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['generation', 'critique']);
    const c = planPikaHaystackDashReveal(PIKA);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall pika haystack dash showing');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planDugongTailFlukeReveal(DUGONG);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall dugong tail fluke, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planAyeAyeFingerTapReveal({ ...AYE_AYE, ayeAyeSource: 'stock' }).verdict)
      .toBe('block');
    const r = planDugongTailFlukeReveal({
      ...DUGONG, dugongSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planManateeWhiskerBrushReveal({
      ...MANATEE, manateeSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planPikaHaystackDashReveal({ ...PIKA, pikaSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch97 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planAyeAyeFingerTapReveal({ ...AYE_AYE, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planAyeAyeFingerTapReveal({
      ...AYE_AYE, captionText: 'stall aye-aye finger tap reveal 9999 paid',
      onScreenCaption: 'stall aye-aye finger tap reveal 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planManateeWhiskerBrushReveal({
      ...MANATEE, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planDugongTailFlukeReveal({
      ...DUGONG, captionText: 'stall dugong tail fluke ９９９９ paid',
      onScreenCaption: 'stall dugong tail fluke ９９９９ paid',
    }).verdict).toBe('block');
    // Osmanya + mathematical-bold figures not in buyerDetail.
    expect(planManateeWhiskerBrushReveal({
      ...MANATEE, payoffLine: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
      onScreenCaption: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
    }).verdict).toBe('block');
    expect(planDugongTailFlukeReveal({
      ...DUGONG, captionText: 'stall dugong tail fluke \u{1d7eb}\u{1d7eb} paid',
      onScreenCaption: 'stall dugong tail fluke \u{1d7eb}\u{1d7eb} paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planPikaHaystackDashReveal({
      ...PIKA, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planManateeWhiskerBrushReveal({
      ...MANATEE, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planAyeAyeFingerTapReveal({ ...AYE_AYE, onScreenCaption: 'stall aye-aye finger tap reveal' }).verdict).toBe('block');
    expect(planAyeAyeFingerTapReveal({ ...AYE_AYE, ayeAyeFingerTapReveals: 3 }).verdict).toBe('block');
    expect(planAyeAyeFingerTapReveal({ ...AYE_AYE, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planAyeAyeFingerTapReveal({ ...AYE_AYE, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planAyeAyeFingerTapReveal({ ...AYE_AYE, addressVisible: undefined }).verdict).toBe('block');
    expect(planAyeAyeFingerTapReveal({ ...AYE_AYE, facesVisible: undefined }).verdict).toBe('block');
    expect(planAyeAyeFingerTapReveal({ ...AYE_AYE, numberPlateVisible: true }).verdict).toBe('block');
    expect(planManateeWhiskerBrushReveal({ ...MANATEE, manateeWhiskerBrushReveals: 2 }).verdict).toBe('block');
    expect(planManateeWhiskerBrushReveal({ ...MANATEE, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planManateeWhiskerBrushReveal({ ...MANATEE, facesVisible: undefined }).verdict).toBe('block');
    expect(planManateeWhiskerBrushReveal({ ...MANATEE, numberPlateVisible: true }).verdict).toBe('block');
    expect(planManateeWhiskerBrushReveal({ ...MANATEE, addressVisible: undefined }).verdict).toBe('block');
    expect(planManateeWhiskerBrushReveal({ ...MANATEE, payoffLine: MANATEE.captionText, onScreenCaption: MANATEE.captionText }).verdict).toBe('block');
    expect(planPikaHaystackDashReveal({ ...PIKA, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planPikaHaystackDashReveal({ ...PIKA, facesVisible: undefined }).verdict).toBe('block');
    expect(planPikaHaystackDashReveal({ ...PIKA, numberPlateVisible: true }).verdict).toBe('block');
    expect(planPikaHaystackDashReveal({ ...PIKA, addressVisible: undefined }).verdict).toBe('block');
    expect(planPikaHaystackDashReveal({ ...PIKA, pikaHaystackDashReveals: 2 }).verdict).toBe('block');
    expect(planPikaHaystackDashReveal({ ...PIKA, payoffLine: PIKA.captionText, onScreenCaption: PIKA.captionText }).verdict).toBe('block');
    expect(planDugongTailFlukeReveal({ ...DUGONG, dugongTailFlukes: 2 }).verdict).toBe('block');
    expect(planDugongTailFlukeReveal({ ...DUGONG, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planDugongTailFlukeReveal({ ...DUGONG, addressVisible: true }).verdict).toBe('block');
    expect(planDugongTailFlukeReveal({ ...DUGONG, numberPlateVisible: true }).verdict).toBe('block');
    expect(planDugongTailFlukeReveal({ ...DUGONG, facesVisible: undefined }).verdict).toBe('block');
    expect(planDugongTailFlukeReveal({ ...DUGONG, takes: 3 }).verdict).toBe('block');
    expect(planDugongTailFlukeReveal({ ...DUGONG, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planAyeAyeFingerTapReveal({
      ...AYE_AYE, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planDugongTailFlukeReveal({
      ...DUGONG, buyerDetail: 'stall dugong tail fluke rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Spelled-out phone sequence in buyerDetail blocks.
    expect(planDugongTailFlukeReveal({
      ...DUGONG,
      buyerDetail: 'stall dugong tail fluke rent 5000 paid nine eight seven six five four',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planAyeAyeFingerTapReveal({
      ...AYE_AYE, captionText: '[stall aye-aye finger tap reveal]',
      onScreenCaption: '[stall aye-aye finger tap reveal]',
    }).verdict).toBe('block');
    expect(planDugongTailFlukeReveal({
      ...DUGONG, captionText: 'stall\u200b dugong tail fluke, rent 5000 paid',
      onScreenCaption: 'stall\u200b dugong tail fluke, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planAyeAyeFingerTapReveal(bad).verdict).toBe('block');
      expect(planManateeWhiskerBrushReveal(bad).verdict).toBe('block');
      expect(planPikaHaystackDashReveal(bad).verdict).toBe('block');
      expect(planDugongTailFlukeReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch97 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch97QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'aye_aye_finger_tap_reveal', 'manatee_whisker_brush_reveal',
      'pika_haystack_dash_reveal', 'dugong_tail_fluke_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch97QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch97 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch97QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch97QualityForRun(RUN, {
      ...CTX,
      ayeAye: {
        ...AYE_AYE, buyerDetail: 'stall aye-aye finger tap reveal 9999 paid',
        captionText: 'stall aye-aye finger tap reveal 9999 paid',
        onScreenCaption: 'stall aye-aye finger tap reveal 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch97QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch97QualityForRun(run,
        { ayeAye: 'junk', dugong: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch97QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch97QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch97QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('clearance words, getter-safe and bounded inputs block fail-closed', () => {
    // Clearance claim the stake never made.
    expect(planAyeAyeFingerTapReveal({
      ...AYE_AYE, captionText: 'stall aye-aye finger tap reveal licensed 5000 paid',
      onScreenCaption: 'stall aye-aye finger tap reveal licensed 5000 paid',
    }).verdict).toBe('block');
    expect(planDugongTailFlukeReveal({
      ...DUGONG, captionText: 'stall dugong tail fluke cleared 5000',
      onScreenCaption: 'stall dugong tail fluke cleared 5000',
    }).verdict).toBe('block');
    // Throwing getters never escape as throws.
    const evil = { ...AYE_AYE };
    Object.defineProperty(evil, 'captionText', { get() { throw new Error('boom'); } });
    expect(planAyeAyeFingerTapReveal(evil).verdict).toBe('block');
    const evilRun = {};
    Object.defineProperty(evilRun, 'buyerDetail', { get() { throw new Error('boom'); } });
    expect(planBatch97QualityForRun(evilRun, CTX).sections
      .every((x) => x.verdict === 'block')).toBe(true);
    const evilCtx = { ayeAye: evil };
    expect(planBatch97QualityForRun(RUN, evilCtx).sections[0].verdict).toBe('block');
    const evilPlan = {};
    Object.defineProperty(evilPlan, 'approvalEffect', { get() { throw new Error('boom'); } });
    expect(batch97QualityAdvisoryLines(evilPlan)[0]).toContain('block');
    // Bounded inputs: oversized text / field count block.
    expect(planAyeAyeFingerTapReveal({
      ...AYE_AYE, buyerDetail: 'stall '.repeat(120),
    }).verdict).toBe('block');
    expect(planAyeAyeFingerTapReveal({
      ...AYE_AYE, captionText: 'stall aye-aye finger tap reveal ' + 'x'.repeat(200),
      onScreenCaption: 'stall aye-aye finger tap reveal ' + 'x'.repeat(200),
    }).verdict).toBe('block');
    const wide: Record<string, unknown> = { ...AYE_AYE };
    for (let i = 0; i < 80; i++) wide[`extra${i}`] = i;
    expect(planAyeAyeFingerTapReveal(wide).verdict).toBe('block');
  });
  test('batch97 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch97Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch97QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch97QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    expect(wiring).toContain('batch97QualityAdvisoryLines');
    expect(wiring).toContain('none_advisory_only');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch97QualityForRun');
    expect(server).toContain('batch96, batch97, batch98, batch99, batch100, batch101, batch102, batch103, batch104, batch105, batch106, batch107, batch108, batch109, batch110, batch111, batch112, batch113, batch114, batch115, batch116, batch117, batch118, batch119, batch120, batch121, batch122, batch123, batch124 })');
  });
});
