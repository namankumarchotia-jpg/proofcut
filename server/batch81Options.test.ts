// Batch 81 — four batch80 hunt options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// Not wired into server.ts here (local only); wiring assertions
// below cover the advisory adapter directly.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH81_QUALITY_SPECS,
  planFernFrondUnfurlReveal,
  planOtterRiverSlideReveal,
  planHeronMarshStrikeReveal,
  planWillowCatkinOpenReveal,
} from './batch81Options';
import {
  batch81QualityAdvisoryLines,
  planBatch81QualityForRun,
} from './batch81QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const OTTER = {
  buyerDetail: STAKE,
  captionText: 'stall otter river slide, rent 5000 paid',
  onScreenCaption: 'stall otter river slide, rent 5000 paid',
  otterRiverSlides: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, otterSource: 'creator_owned',
};
const HERON = {
  buyerDetail: STAKE,
  captionText: 'stall heron marsh strike showing',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  heronMarshStrikes: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, heronSource: 'creator_owned',
};
const WILLOW = {
  buyerDetail: STAKE,
  captionText: 'stall willow catkin showing',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  willowCatkinOpens: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, willowSource: 'creator_owned',
};
const FERN = {
  buyerDetail: STAKE,
  captionText: 'stall fern frond, rent 5000 paid',
  onScreenCaption: 'stall fern frond, rent 5000 paid',
  fernFrondUnfurls: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, fernSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  otter: OTTER, heron: HERON, willow: WILLOW, fern: FERN,
};

describe('batch81 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH81_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'otter-river-slide-reveal', 'heron-marsh-strike-reveal',
      'willow-catkin-open-reveal', 'fern-frond-unfurl-reveal',
    ]);
    for (const s of BATCH81_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch81 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planOtterRiverSlideReveal(OTTER);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall otter river slide, rent 5000 paid');
    const b = planHeronMarshStrikeReveal(HERON);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall heron marsh strike showing');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['stt', 'critique']);
    const c = planWillowCatkinOpenReveal(WILLOW);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall willow catkin showing');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planFernFrondUnfurlReveal(FERN);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall fern frond, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planOtterRiverSlideReveal({ ...OTTER, otterSource: 'stock' }).verdict)
      .toBe('block');
    const r = planFernFrondUnfurlReveal({
      ...FERN, fernSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planHeronMarshStrikeReveal({
      ...HERON, heronSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planWillowCatkinOpenReveal({ ...WILLOW, willowSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch81 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planOtterRiverSlideReveal({ ...OTTER, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planOtterRiverSlideReveal({
      ...OTTER, captionText: 'stall otter river slide 9999 paid',
      onScreenCaption: 'stall otter river slide 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planHeronMarshStrikeReveal({
      ...HERON, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planFernFrondUnfurlReveal({
      ...FERN, captionText: 'stall fern frond ９９９９ paid',
      onScreenCaption: 'stall fern frond ９９９９ paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planWillowCatkinOpenReveal({
      ...WILLOW, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planHeronMarshStrikeReveal({
      ...HERON, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planOtterRiverSlideReveal({ ...OTTER, onScreenCaption: 'stall otter river slide' }).verdict).toBe('block');
    expect(planOtterRiverSlideReveal({ ...OTTER, otterRiverSlides: 3 }).verdict).toBe('block');
    expect(planOtterRiverSlideReveal({ ...OTTER, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planOtterRiverSlideReveal({ ...OTTER, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planOtterRiverSlideReveal({ ...OTTER, addressVisible: undefined }).verdict).toBe('block');
    expect(planOtterRiverSlideReveal({ ...OTTER, facesVisible: undefined }).verdict).toBe('block');
    expect(planOtterRiverSlideReveal({ ...OTTER, numberPlateVisible: true }).verdict).toBe('block');
    expect(planHeronMarshStrikeReveal({ ...HERON, heronMarshStrikes: 2 }).verdict).toBe('block');
    expect(planHeronMarshStrikeReveal({ ...HERON, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planHeronMarshStrikeReveal({ ...HERON, facesVisible: undefined }).verdict).toBe('block');
    expect(planHeronMarshStrikeReveal({ ...HERON, numberPlateVisible: true }).verdict).toBe('block');
    expect(planHeronMarshStrikeReveal({ ...HERON, addressVisible: undefined }).verdict).toBe('block');
    expect(planHeronMarshStrikeReveal({ ...HERON, payoffLine: HERON.captionText, onScreenCaption: HERON.captionText }).verdict).toBe('block');
    expect(planWillowCatkinOpenReveal({ ...WILLOW, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planWillowCatkinOpenReveal({ ...WILLOW, facesVisible: undefined }).verdict).toBe('block');
    expect(planWillowCatkinOpenReveal({ ...WILLOW, numberPlateVisible: true }).verdict).toBe('block');
    expect(planWillowCatkinOpenReveal({ ...WILLOW, addressVisible: undefined }).verdict).toBe('block');
    expect(planWillowCatkinOpenReveal({ ...WILLOW, willowCatkinOpens: 2 }).verdict).toBe('block');
    expect(planWillowCatkinOpenReveal({ ...WILLOW, payoffLine: WILLOW.captionText, onScreenCaption: WILLOW.captionText }).verdict).toBe('block');
    expect(planFernFrondUnfurlReveal({ ...FERN, fernFrondUnfurls: 2 }).verdict).toBe('block');
    expect(planFernFrondUnfurlReveal({ ...FERN, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planFernFrondUnfurlReveal({ ...FERN, addressVisible: true }).verdict).toBe('block');
    expect(planFernFrondUnfurlReveal({ ...FERN, numberPlateVisible: true }).verdict).toBe('block');
    expect(planFernFrondUnfurlReveal({ ...FERN, facesVisible: undefined }).verdict).toBe('block');
    expect(planFernFrondUnfurlReveal({ ...FERN, takes: 3 }).verdict).toBe('block');
    expect(planFernFrondUnfurlReveal({ ...FERN, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planOtterRiverSlideReveal({
      ...OTTER, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planFernFrondUnfurlReveal({
      ...FERN, buyerDetail: 'stall fern frond rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planOtterRiverSlideReveal({
      ...OTTER, captionText: '[stall otter river slide]',
      onScreenCaption: '[stall otter river slide]',
    }).verdict).toBe('block');
    expect(planFernFrondUnfurlReveal({
      ...FERN, captionText: 'stall\u200b fern frond, rent 5000 paid',
      onScreenCaption: 'stall\u200b fern frond, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planOtterRiverSlideReveal(bad).verdict).toBe('block');
      expect(planHeronMarshStrikeReveal(bad).verdict).toBe('block');
      expect(planWillowCatkinOpenReveal(bad).verdict).toBe('block');
      expect(planFernFrondUnfurlReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch81 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch81QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'otter_river_slide_reveal', 'heron_marsh_strike_reveal',
      'willow_catkin_open_reveal', 'fern_frond_unfurl_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch81QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch81 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch81QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch81QualityForRun(RUN, {
      ...CTX,
      otter: {
        ...OTTER, buyerDetail: 'stall otter river slide 9999 paid',
        captionText: 'stall otter river slide 9999 paid',
        onScreenCaption: 'stall otter river slide 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch81QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch81QualityForRun(run,
        { otter: 'junk', fern: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch81QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch81QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch81QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('clearance words, getter-safe and bounded inputs block fail-closed', () => {
    // Clearance claim the stake never made.
    expect(planOtterRiverSlideReveal({
      ...OTTER, captionText: 'stall otter river slide licensed 5000 paid',
      onScreenCaption: 'stall otter river slide licensed 5000 paid',
    }).verdict).toBe('block');
    expect(planFernFrondUnfurlReveal({
      ...FERN, captionText: 'stall fern frond cleared 5000',
      onScreenCaption: 'stall fern frond cleared 5000',
    }).verdict).toBe('block');
    // Throwing getters never escape as throws.
    const evil = { ...OTTER };
    Object.defineProperty(evil, 'captionText', { get() { throw new Error('boom'); } });
    expect(planOtterRiverSlideReveal(evil).verdict).toBe('block');
    const evilRun = {};
    Object.defineProperty(evilRun, 'buyerDetail', { get() { throw new Error('boom'); } });
    expect(planBatch81QualityForRun(evilRun, CTX).sections
      .every((x) => x.verdict === 'block')).toBe(true);
    const evilCtx = { otter: evil };
    expect(planBatch81QualityForRun(RUN, evilCtx).sections[0].verdict).toBe('block');
    const evilPlan = {};
    Object.defineProperty(evilPlan, 'approvalEffect', { get() { throw new Error('boom'); } });
    expect(batch81QualityAdvisoryLines(evilPlan)[0]).toContain('block');
    // Bounded inputs: oversized text / field count block.
    expect(planOtterRiverSlideReveal({
      ...OTTER, buyerDetail: 'stall '.repeat(120),
    }).verdict).toBe('block');
    expect(planOtterRiverSlideReveal({
      ...OTTER, captionText: 'stall otter river slide ' + 'x'.repeat(200),
      onScreenCaption: 'stall otter river slide ' + 'x'.repeat(200),
    }).verdict).toBe('block');
    const wide: Record<string, unknown> = { ...OTTER };
    for (let i = 0; i < 80; i++) wide[`extra${i}`] = i;
    expect(planOtterRiverSlideReveal(wide).verdict).toBe('block');
  });
  test('batch81 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch81Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch81QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch81QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    expect(wiring).toContain('batch81QualityAdvisoryLines');
    expect(wiring).toContain('none_advisory_only');
  });
});
