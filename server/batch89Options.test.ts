// Batch 89 — four batch89 hunt options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// Not wired into server.ts here (local only); wiring assertions
// below cover the advisory adapter directly.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH89_QUALITY_SPECS,
  planMarmotWhistleStandReveal,
  planOtterSlideSplashReveal,
  planBaobabPodDropReveal,
  planHornbillCasqueTapReveal,
} from './batch89Options';
import {
  batch89QualityAdvisoryLines,
  planBatch89QualityForRun,
} from './batch89QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const KINGFISHER = {
  buyerDetail: STAKE,
  captionText: 'stall otter slide splash, rent 5000 paid',
  onScreenCaption: 'stall otter slide splash, rent 5000 paid',
  otterSlideSplashes: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, otterSource: 'creator_owned',
};
const SNOWDROP = {
  buyerDetail: STAKE,
  captionText: 'stall baobab pod drop showing',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  baobabPodDropReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, baobabSource: 'creator_owned',
};
const TIDEPOOL = {
  buyerDetail: STAKE,
  captionText: 'stall hornbill casque tap showing',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  hornbillCasqueTapReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, hornbillSource: 'creator_owned',
};
const PINECONE = {
  buyerDetail: STAKE,
  captionText: 'stall marmot whistle stand, rent 5000 paid',
  onScreenCaption: 'stall marmot whistle stand, rent 5000 paid',
  marmotWhistleStands: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, marmotSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  otter: KINGFISHER, baobab: SNOWDROP, hornbill: TIDEPOOL, marmot: PINECONE,
};

describe('batch89 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH89_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'otter-slide-splash-reveal', 'baobab-pod-drop-reveal',
      'hornbill-casque-tap-reveal', 'marmot-whistle-stand-reveal',
    ]);
    expect(BATCH89_QUALITY_SPECS.map((s) => s.driver)).toEqual([
      'hook/creator material', 'retention/sound-off',
      'hook/saveability', 'originality/retention',
    ]);
    expect(BATCH89_QUALITY_SPECS.map((s) => s.liveQuotaLanes)).toEqual([
      ['critique'], ['generation', 'critique'], ['critique'], ['critique'],
    ]);
    for (const s of BATCH89_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch89 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planOtterSlideSplashReveal(KINGFISHER);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall otter slide splash, rent 5000 paid');
    const b = planBaobabPodDropReveal(SNOWDROP);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall baobab pod drop showing');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['generation', 'critique']);
    const c = planHornbillCasqueTapReveal(TIDEPOOL);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall hornbill casque tap showing');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planMarmotWhistleStandReveal(PINECONE);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall marmot whistle stand, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planOtterSlideSplashReveal({ ...KINGFISHER, otterSource: 'stock' }).verdict)
      .toBe('block');
    const r = planMarmotWhistleStandReveal({
      ...PINECONE, marmotSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planBaobabPodDropReveal({
      ...SNOWDROP, baobabSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planHornbillCasqueTapReveal({ ...TIDEPOOL, hornbillSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch89 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planOtterSlideSplashReveal({ ...KINGFISHER, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planOtterSlideSplashReveal({
      ...KINGFISHER, captionText: 'stall otter slide splash 9999 paid',
      onScreenCaption: 'stall otter slide splash 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planBaobabPodDropReveal({
      ...SNOWDROP, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planMarmotWhistleStandReveal({
      ...PINECONE, captionText: 'stall marmot whistle stand ９９９９ paid',
      onScreenCaption: 'stall marmot whistle stand ９９９９ paid',
    }).verdict).toBe('block');
    // Osmanya + mathematical-bold figures not in buyerDetail.
    expect(planBaobabPodDropReveal({
      ...SNOWDROP, payoffLine: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
      onScreenCaption: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
    }).verdict).toBe('block');
    expect(planMarmotWhistleStandReveal({
      ...PINECONE, captionText: 'stall marmot whistle stand \u{1d7eb}\u{1d7eb} paid',
      onScreenCaption: 'stall marmot whistle stand \u{1d7eb}\u{1d7eb} paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planHornbillCasqueTapReveal({
      ...TIDEPOOL, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planBaobabPodDropReveal({
      ...SNOWDROP, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planOtterSlideSplashReveal({ ...KINGFISHER, onScreenCaption: 'stall otter slide splash' }).verdict).toBe('block');
    expect(planOtterSlideSplashReveal({ ...KINGFISHER, otterSlideSplashes: 3 }).verdict).toBe('block');
    expect(planOtterSlideSplashReveal({ ...KINGFISHER, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planOtterSlideSplashReveal({ ...KINGFISHER, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planOtterSlideSplashReveal({ ...KINGFISHER, addressVisible: undefined }).verdict).toBe('block');
    expect(planOtterSlideSplashReveal({ ...KINGFISHER, facesVisible: undefined }).verdict).toBe('block');
    expect(planOtterSlideSplashReveal({ ...KINGFISHER, numberPlateVisible: true }).verdict).toBe('block');
    expect(planBaobabPodDropReveal({ ...SNOWDROP, baobabPodDropReveals: 2 }).verdict).toBe('block');
    expect(planBaobabPodDropReveal({ ...SNOWDROP, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planBaobabPodDropReveal({ ...SNOWDROP, facesVisible: undefined }).verdict).toBe('block');
    expect(planBaobabPodDropReveal({ ...SNOWDROP, numberPlateVisible: true }).verdict).toBe('block');
    expect(planBaobabPodDropReveal({ ...SNOWDROP, addressVisible: undefined }).verdict).toBe('block');
    expect(planBaobabPodDropReveal({ ...SNOWDROP, payoffLine: SNOWDROP.captionText, onScreenCaption: SNOWDROP.captionText }).verdict).toBe('block');
    expect(planHornbillCasqueTapReveal({ ...TIDEPOOL, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planHornbillCasqueTapReveal({ ...TIDEPOOL, facesVisible: undefined }).verdict).toBe('block');
    expect(planHornbillCasqueTapReveal({ ...TIDEPOOL, numberPlateVisible: true }).verdict).toBe('block');
    expect(planHornbillCasqueTapReveal({ ...TIDEPOOL, addressVisible: undefined }).verdict).toBe('block');
    expect(planHornbillCasqueTapReveal({ ...TIDEPOOL, hornbillCasqueTapReveals: 2 }).verdict).toBe('block');
    expect(planHornbillCasqueTapReveal({ ...TIDEPOOL, payoffLine: TIDEPOOL.captionText, onScreenCaption: TIDEPOOL.captionText }).verdict).toBe('block');
    expect(planMarmotWhistleStandReveal({ ...PINECONE, marmotWhistleStands: 2 }).verdict).toBe('block');
    expect(planMarmotWhistleStandReveal({ ...PINECONE, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planMarmotWhistleStandReveal({ ...PINECONE, addressVisible: true }).verdict).toBe('block');
    expect(planMarmotWhistleStandReveal({ ...PINECONE, numberPlateVisible: true }).verdict).toBe('block');
    expect(planMarmotWhistleStandReveal({ ...PINECONE, facesVisible: undefined }).verdict).toBe('block');
    expect(planMarmotWhistleStandReveal({ ...PINECONE, takes: 3 }).verdict).toBe('block');
    expect(planMarmotWhistleStandReveal({ ...PINECONE, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planOtterSlideSplashReveal({
      ...KINGFISHER, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planMarmotWhistleStandReveal({
      ...PINECONE, buyerDetail: 'stall marmot whistle stand rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Spelled-out phone sequence in buyerDetail blocks.
    expect(planMarmotWhistleStandReveal({
      ...PINECONE,
      buyerDetail: 'stall marmot whistle stand rent 5000 paid nine eight seven six five four',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planOtterSlideSplashReveal({
      ...KINGFISHER, captionText: '[stall otter slide splash]',
      onScreenCaption: '[stall otter slide splash]',
    }).verdict).toBe('block');
    expect(planMarmotWhistleStandReveal({
      ...PINECONE, captionText: 'stall\u200b marmot whistle stand, rent 5000 paid',
      onScreenCaption: 'stall\u200b marmot whistle stand, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planOtterSlideSplashReveal(bad).verdict).toBe('block');
      expect(planBaobabPodDropReveal(bad).verdict).toBe('block');
      expect(planHornbillCasqueTapReveal(bad).verdict).toBe('block');
      expect(planMarmotWhistleStandReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch89 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch89QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'otter_slide_splash_reveal', 'baobab_pod_drop_reveal',
      'hornbill_casque_tap_reveal', 'marmot_whistle_stand_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch89QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch89 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch89QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch89QualityForRun(RUN, {
      ...CTX,
      otter: {
        ...KINGFISHER, buyerDetail: 'stall otter slide splash 9999 paid',
        captionText: 'stall otter slide splash 9999 paid',
        onScreenCaption: 'stall otter slide splash 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch89QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch89QualityForRun(run,
        { otter: 'junk', marmot: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch89QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch89QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch89QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('clearance words, getter-safe and bounded inputs block fail-closed', () => {
    // Clearance claim the stake never made.
    expect(planOtterSlideSplashReveal({
      ...KINGFISHER, captionText: 'stall otter slide splash licensed 5000 paid',
      onScreenCaption: 'stall otter slide splash licensed 5000 paid',
    }).verdict).toBe('block');
    expect(planMarmotWhistleStandReveal({
      ...PINECONE, captionText: 'stall marmot whistle stand cleared 5000',
      onScreenCaption: 'stall marmot whistle stand cleared 5000',
    }).verdict).toBe('block');
    // Throwing getters never escape as throws.
    const evil = { ...KINGFISHER };
    Object.defineProperty(evil, 'captionText', { get() { throw new Error('boom'); } });
    expect(planOtterSlideSplashReveal(evil).verdict).toBe('block');
    const evilRun = {};
    Object.defineProperty(evilRun, 'buyerDetail', { get() { throw new Error('boom'); } });
    expect(planBatch89QualityForRun(evilRun, CTX).sections
      .every((x) => x.verdict === 'block')).toBe(true);
    const evilCtx = { otter: evil };
    expect(planBatch89QualityForRun(RUN, evilCtx).sections[0].verdict).toBe('block');
    const evilPlan = {};
    Object.defineProperty(evilPlan, 'approvalEffect', { get() { throw new Error('boom'); } });
    expect(batch89QualityAdvisoryLines(evilPlan)[0]).toContain('block');
    // Bounded inputs: oversized text / field count block.
    expect(planOtterSlideSplashReveal({
      ...KINGFISHER, buyerDetail: 'stall '.repeat(120),
    }).verdict).toBe('block');
    expect(planOtterSlideSplashReveal({
      ...KINGFISHER, captionText: 'stall otter slide splash ' + 'x'.repeat(200),
      onScreenCaption: 'stall otter slide splash ' + 'x'.repeat(200),
    }).verdict).toBe('block');
    const wide: Record<string, unknown> = { ...KINGFISHER };
    for (let i = 0; i < 80; i++) wide[`extra${i}`] = i;
    expect(planOtterSlideSplashReveal(wide).verdict).toBe('block');
  });
  test('batch89 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch89Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch89QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch89QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    expect(wiring).toContain('batch89QualityAdvisoryLines');
    expect(wiring).toContain('none_advisory_only');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch89QualityForRun');
    expect(server).toContain('batch88, batch89, batch90, batch91, batch92, batch93, batch94, batch95, batch96, batch97, batch98, batch99, batch100, batch101, batch102, batch103, batch104, batch105, batch106, batch107, batch108, batch109, batch110, batch111, batch112, batch113, batch114, batch115, batch116, batch117, batch118, batch119, batch120, batch121, batch122, batch123, batch124 })');
  });
});
