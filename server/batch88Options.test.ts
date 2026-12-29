// Batch 88 — four batch87 hunt options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// Not wired into server.ts here (local only); wiring assertions
// below cover the advisory adapter directly.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH88_QUALITY_SPECS,
  planPineconeScaleSpreadReveal,
  planKingfisherDiveSplashReveal,
  planSnowdropBellNodReveal,
  planTidepoolAnemoneOpenReveal,
} from './batch88Options';
import {
  batch88QualityAdvisoryLines,
  planBatch88QualityForRun,
} from './batch88QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const KINGFISHER = {
  buyerDetail: STAKE,
  captionText: 'stall kingfisher dive splash, rent 5000 paid',
  onScreenCaption: 'stall kingfisher dive splash, rent 5000 paid',
  kingfisherDiveSplashes: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, kingfisherSource: 'creator_owned',
};
const SNOWDROP = {
  buyerDetail: STAKE,
  captionText: 'stall snowdrop bell nod showing',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  snowdropBellNodReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, snowdropSource: 'creator_owned',
};
const TIDEPOOL = {
  buyerDetail: STAKE,
  captionText: 'stall tidepool anemone open showing',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  tidepoolAnemoneOpenReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, tidepoolSource: 'creator_owned',
};
const PINECONE = {
  buyerDetail: STAKE,
  captionText: 'stall pinecone scale spread, rent 5000 paid',
  onScreenCaption: 'stall pinecone scale spread, rent 5000 paid',
  pineconeScaleSpreads: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, pineconeSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  kingfisher: KINGFISHER, snowdrop: SNOWDROP, tidepool: TIDEPOOL, pinecone: PINECONE,
};

describe('batch88 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH88_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'kingfisher-dive-splash-reveal', 'snowdrop-bell-nod-reveal',
      'tidepool-anemone-open-reveal', 'pinecone-scale-spread-reveal',
    ]);
    expect(BATCH88_QUALITY_SPECS.map((s) => s.driver)).toEqual([
      'hook/creator material', 'retention/sound-off',
      'hook/saveability', 'originality/retention',
    ]);
    expect(BATCH88_QUALITY_SPECS.map((s) => s.liveQuotaLanes)).toEqual([
      ['critique'], ['generation', 'critique'], ['critique'], ['critique'],
    ]);
    for (const s of BATCH88_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch88 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planKingfisherDiveSplashReveal(KINGFISHER);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall kingfisher dive splash, rent 5000 paid');
    const b = planSnowdropBellNodReveal(SNOWDROP);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall snowdrop bell nod showing');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['generation', 'critique']);
    const c = planTidepoolAnemoneOpenReveal(TIDEPOOL);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall tidepool anemone open showing');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planPineconeScaleSpreadReveal(PINECONE);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall pinecone scale spread, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planKingfisherDiveSplashReveal({ ...KINGFISHER, kingfisherSource: 'stock' }).verdict)
      .toBe('block');
    const r = planPineconeScaleSpreadReveal({
      ...PINECONE, pineconeSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planSnowdropBellNodReveal({
      ...SNOWDROP, snowdropSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planTidepoolAnemoneOpenReveal({ ...TIDEPOOL, tidepoolSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch88 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planKingfisherDiveSplashReveal({ ...KINGFISHER, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planKingfisherDiveSplashReveal({
      ...KINGFISHER, captionText: 'stall kingfisher dive splash 9999 paid',
      onScreenCaption: 'stall kingfisher dive splash 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planSnowdropBellNodReveal({
      ...SNOWDROP, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planPineconeScaleSpreadReveal({
      ...PINECONE, captionText: 'stall pinecone scale spread ９９９９ paid',
      onScreenCaption: 'stall pinecone scale spread ９９９９ paid',
    }).verdict).toBe('block');
    // Osmanya + mathematical-bold figures not in buyerDetail.
    expect(planSnowdropBellNodReveal({
      ...SNOWDROP, payoffLine: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
      onScreenCaption: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
    }).verdict).toBe('block');
    expect(planPineconeScaleSpreadReveal({
      ...PINECONE, captionText: 'stall pinecone scale spread \u{1d7eb}\u{1d7eb} paid',
      onScreenCaption: 'stall pinecone scale spread \u{1d7eb}\u{1d7eb} paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planTidepoolAnemoneOpenReveal({
      ...TIDEPOOL, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planSnowdropBellNodReveal({
      ...SNOWDROP, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planKingfisherDiveSplashReveal({ ...KINGFISHER, onScreenCaption: 'stall kingfisher dive splash' }).verdict).toBe('block');
    expect(planKingfisherDiveSplashReveal({ ...KINGFISHER, kingfisherDiveSplashes: 3 }).verdict).toBe('block');
    expect(planKingfisherDiveSplashReveal({ ...KINGFISHER, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planKingfisherDiveSplashReveal({ ...KINGFISHER, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planKingfisherDiveSplashReveal({ ...KINGFISHER, addressVisible: undefined }).verdict).toBe('block');
    expect(planKingfisherDiveSplashReveal({ ...KINGFISHER, facesVisible: undefined }).verdict).toBe('block');
    expect(planKingfisherDiveSplashReveal({ ...KINGFISHER, numberPlateVisible: true }).verdict).toBe('block');
    expect(planSnowdropBellNodReveal({ ...SNOWDROP, snowdropBellNodReveals: 2 }).verdict).toBe('block');
    expect(planSnowdropBellNodReveal({ ...SNOWDROP, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planSnowdropBellNodReveal({ ...SNOWDROP, facesVisible: undefined }).verdict).toBe('block');
    expect(planSnowdropBellNodReveal({ ...SNOWDROP, numberPlateVisible: true }).verdict).toBe('block');
    expect(planSnowdropBellNodReveal({ ...SNOWDROP, addressVisible: undefined }).verdict).toBe('block');
    expect(planSnowdropBellNodReveal({ ...SNOWDROP, payoffLine: SNOWDROP.captionText, onScreenCaption: SNOWDROP.captionText }).verdict).toBe('block');
    expect(planTidepoolAnemoneOpenReveal({ ...TIDEPOOL, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planTidepoolAnemoneOpenReveal({ ...TIDEPOOL, facesVisible: undefined }).verdict).toBe('block');
    expect(planTidepoolAnemoneOpenReveal({ ...TIDEPOOL, numberPlateVisible: true }).verdict).toBe('block');
    expect(planTidepoolAnemoneOpenReveal({ ...TIDEPOOL, addressVisible: undefined }).verdict).toBe('block');
    expect(planTidepoolAnemoneOpenReveal({ ...TIDEPOOL, tidepoolAnemoneOpenReveals: 2 }).verdict).toBe('block');
    expect(planTidepoolAnemoneOpenReveal({ ...TIDEPOOL, payoffLine: TIDEPOOL.captionText, onScreenCaption: TIDEPOOL.captionText }).verdict).toBe('block');
    expect(planPineconeScaleSpreadReveal({ ...PINECONE, pineconeScaleSpreads: 2 }).verdict).toBe('block');
    expect(planPineconeScaleSpreadReveal({ ...PINECONE, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planPineconeScaleSpreadReveal({ ...PINECONE, addressVisible: true }).verdict).toBe('block');
    expect(planPineconeScaleSpreadReveal({ ...PINECONE, numberPlateVisible: true }).verdict).toBe('block');
    expect(planPineconeScaleSpreadReveal({ ...PINECONE, facesVisible: undefined }).verdict).toBe('block');
    expect(planPineconeScaleSpreadReveal({ ...PINECONE, takes: 3 }).verdict).toBe('block');
    expect(planPineconeScaleSpreadReveal({ ...PINECONE, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planKingfisherDiveSplashReveal({
      ...KINGFISHER, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planPineconeScaleSpreadReveal({
      ...PINECONE, buyerDetail: 'stall pinecone scale spread rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Spelled-out phone sequence in buyerDetail blocks.
    expect(planPineconeScaleSpreadReveal({
      ...PINECONE,
      buyerDetail: 'stall pinecone scale spread rent 5000 paid nine eight seven six five four',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planKingfisherDiveSplashReveal({
      ...KINGFISHER, captionText: '[stall kingfisher dive splash]',
      onScreenCaption: '[stall kingfisher dive splash]',
    }).verdict).toBe('block');
    expect(planPineconeScaleSpreadReveal({
      ...PINECONE, captionText: 'stall\u200b pinecone scale spread, rent 5000 paid',
      onScreenCaption: 'stall\u200b pinecone scale spread, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planKingfisherDiveSplashReveal(bad).verdict).toBe('block');
      expect(planSnowdropBellNodReveal(bad).verdict).toBe('block');
      expect(planTidepoolAnemoneOpenReveal(bad).verdict).toBe('block');
      expect(planPineconeScaleSpreadReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch88 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch88QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'kingfisher_dive_splash_reveal', 'snowdrop_bell_nod_reveal',
      'tidepool_anemone_open_reveal', 'pinecone_scale_spread_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch88QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch88 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch88QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch88QualityForRun(RUN, {
      ...CTX,
      kingfisher: {
        ...KINGFISHER, buyerDetail: 'stall kingfisher dive splash 9999 paid',
        captionText: 'stall kingfisher dive splash 9999 paid',
        onScreenCaption: 'stall kingfisher dive splash 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch88QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch88QualityForRun(run,
        { kingfisher: 'junk', pinecone: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch88QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch88QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch88QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('clearance words, getter-safe and bounded inputs block fail-closed', () => {
    // Clearance claim the stake never made.
    expect(planKingfisherDiveSplashReveal({
      ...KINGFISHER, captionText: 'stall kingfisher dive splash licensed 5000 paid',
      onScreenCaption: 'stall kingfisher dive splash licensed 5000 paid',
    }).verdict).toBe('block');
    expect(planPineconeScaleSpreadReveal({
      ...PINECONE, captionText: 'stall pinecone scale spread cleared 5000',
      onScreenCaption: 'stall pinecone scale spread cleared 5000',
    }).verdict).toBe('block');
    // Throwing getters never escape as throws.
    const evil = { ...KINGFISHER };
    Object.defineProperty(evil, 'captionText', { get() { throw new Error('boom'); } });
    expect(planKingfisherDiveSplashReveal(evil).verdict).toBe('block');
    const evilRun = {};
    Object.defineProperty(evilRun, 'buyerDetail', { get() { throw new Error('boom'); } });
    expect(planBatch88QualityForRun(evilRun, CTX).sections
      .every((x) => x.verdict === 'block')).toBe(true);
    const evilCtx = { kingfisher: evil };
    expect(planBatch88QualityForRun(RUN, evilCtx).sections[0].verdict).toBe('block');
    const evilPlan = {};
    Object.defineProperty(evilPlan, 'approvalEffect', { get() { throw new Error('boom'); } });
    expect(batch88QualityAdvisoryLines(evilPlan)[0]).toContain('block');
    // Bounded inputs: oversized text / field count block.
    expect(planKingfisherDiveSplashReveal({
      ...KINGFISHER, buyerDetail: 'stall '.repeat(120),
    }).verdict).toBe('block');
    expect(planKingfisherDiveSplashReveal({
      ...KINGFISHER, captionText: 'stall kingfisher dive splash ' + 'x'.repeat(200),
      onScreenCaption: 'stall kingfisher dive splash ' + 'x'.repeat(200),
    }).verdict).toBe('block');
    const wide: Record<string, unknown> = { ...KINGFISHER };
    for (let i = 0; i < 80; i++) wide[`extra${i}`] = i;
    expect(planKingfisherDiveSplashReveal(wide).verdict).toBe('block');
  });
  test('batch88 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch88Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch88QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch88QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    expect(wiring).toContain('batch88QualityAdvisoryLines');
    expect(wiring).toContain('none_advisory_only');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch88QualityForRun');
    expect(server).toContain('batch87, batch88, batch89, batch90, batch91, batch92, batch93, batch94, batch95, batch96, batch97, batch98, batch99, batch100, batch101, batch102, batch103, batch104, batch105, batch106, batch107, batch108, batch109, batch110, batch111, batch112, batch113, batch114, batch115, batch116, batch117, batch118, batch119, batch120, batch121, batch122, batch123, batch124 })');
  });
});
