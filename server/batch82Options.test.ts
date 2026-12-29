// Batch 82 — four batch81 hunt options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// Not wired into server.ts here (local only); wiring assertions
// below cover the advisory adapter directly.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH82_QUALITY_SPECS,
  planCoralPolypOpenReveal,
  planMangrovePropaguleDropReveal,
  planGlacierCalvingFrontReveal,
  planLichenCrustSpreadReveal,
} from './batch82Options';
import {
  batch82QualityAdvisoryLines,
  planBatch82QualityForRun,
} from './batch82QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const MANGROVE = {
  buyerDetail: STAKE,
  captionText: 'stall mangrove propagule drop, rent 5000 paid',
  onScreenCaption: 'stall mangrove propagule drop, rent 5000 paid',
  mangrovePropaguleDrops: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, mangroveSource: 'creator_owned',
};
const GLACIER = {
  buyerDetail: STAKE,
  captionText: 'stall glacier calving front showing',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  glacierCalvingFronts: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, glacierSource: 'creator_owned',
};
const LICHEN = {
  buyerDetail: STAKE,
  captionText: 'stall lichen crust showing',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  lichenCrustSpreads: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, lichenSource: 'creator_owned',
};
const CORAL = {
  buyerDetail: STAKE,
  captionText: 'stall coral polyp, rent 5000 paid',
  onScreenCaption: 'stall coral polyp, rent 5000 paid',
  coralPolypOpens: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, coralSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  mangrove: MANGROVE, glacier: GLACIER, lichen: LICHEN, coral: CORAL,
};

describe('batch82 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH82_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'mangrove-propagule-drop-reveal', 'glacier-calving-front-reveal',
      'lichen-crust-spread-reveal', 'coral-polyp-open-reveal',
    ]);
    for (const s of BATCH82_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch82 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planMangrovePropaguleDropReveal(MANGROVE);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall mangrove propagule drop, rent 5000 paid');
    const b = planGlacierCalvingFrontReveal(GLACIER);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall glacier calving front showing');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['stt', 'critique']);
    const c = planLichenCrustSpreadReveal(LICHEN);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall lichen crust showing');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planCoralPolypOpenReveal(CORAL);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall coral polyp, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planMangrovePropaguleDropReveal({ ...MANGROVE, mangroveSource: 'stock' }).verdict)
      .toBe('block');
    const r = planCoralPolypOpenReveal({
      ...CORAL, coralSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planGlacierCalvingFrontReveal({
      ...GLACIER, glacierSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planLichenCrustSpreadReveal({ ...LICHEN, lichenSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch82 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planMangrovePropaguleDropReveal({ ...MANGROVE, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planMangrovePropaguleDropReveal({
      ...MANGROVE, captionText: 'stall mangrove propagule drop 9999 paid',
      onScreenCaption: 'stall mangrove propagule drop 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planGlacierCalvingFrontReveal({
      ...GLACIER, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planCoralPolypOpenReveal({
      ...CORAL, captionText: 'stall coral polyp ９９９９ paid',
      onScreenCaption: 'stall coral polyp ９９９９ paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planLichenCrustSpreadReveal({
      ...LICHEN, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planGlacierCalvingFrontReveal({
      ...GLACIER, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planMangrovePropaguleDropReveal({ ...MANGROVE, onScreenCaption: 'stall mangrove propagule drop' }).verdict).toBe('block');
    expect(planMangrovePropaguleDropReveal({ ...MANGROVE, mangrovePropaguleDrops: 3 }).verdict).toBe('block');
    expect(planMangrovePropaguleDropReveal({ ...MANGROVE, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planMangrovePropaguleDropReveal({ ...MANGROVE, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planMangrovePropaguleDropReveal({ ...MANGROVE, addressVisible: undefined }).verdict).toBe('block');
    expect(planMangrovePropaguleDropReveal({ ...MANGROVE, facesVisible: undefined }).verdict).toBe('block');
    expect(planMangrovePropaguleDropReveal({ ...MANGROVE, numberPlateVisible: true }).verdict).toBe('block');
    expect(planGlacierCalvingFrontReveal({ ...GLACIER, glacierCalvingFronts: 2 }).verdict).toBe('block');
    expect(planGlacierCalvingFrontReveal({ ...GLACIER, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planGlacierCalvingFrontReveal({ ...GLACIER, facesVisible: undefined }).verdict).toBe('block');
    expect(planGlacierCalvingFrontReveal({ ...GLACIER, numberPlateVisible: true }).verdict).toBe('block');
    expect(planGlacierCalvingFrontReveal({ ...GLACIER, addressVisible: undefined }).verdict).toBe('block');
    expect(planGlacierCalvingFrontReveal({ ...GLACIER, payoffLine: GLACIER.captionText, onScreenCaption: GLACIER.captionText }).verdict).toBe('block');
    expect(planLichenCrustSpreadReveal({ ...LICHEN, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planLichenCrustSpreadReveal({ ...LICHEN, facesVisible: undefined }).verdict).toBe('block');
    expect(planLichenCrustSpreadReveal({ ...LICHEN, numberPlateVisible: true }).verdict).toBe('block');
    expect(planLichenCrustSpreadReveal({ ...LICHEN, addressVisible: undefined }).verdict).toBe('block');
    expect(planLichenCrustSpreadReveal({ ...LICHEN, lichenCrustSpreads: 2 }).verdict).toBe('block');
    expect(planLichenCrustSpreadReveal({ ...LICHEN, payoffLine: LICHEN.captionText, onScreenCaption: LICHEN.captionText }).verdict).toBe('block');
    expect(planCoralPolypOpenReveal({ ...CORAL, coralPolypOpens: 2 }).verdict).toBe('block');
    expect(planCoralPolypOpenReveal({ ...CORAL, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planCoralPolypOpenReveal({ ...CORAL, addressVisible: true }).verdict).toBe('block');
    expect(planCoralPolypOpenReveal({ ...CORAL, numberPlateVisible: true }).verdict).toBe('block');
    expect(planCoralPolypOpenReveal({ ...CORAL, facesVisible: undefined }).verdict).toBe('block');
    expect(planCoralPolypOpenReveal({ ...CORAL, takes: 3 }).verdict).toBe('block');
    expect(planCoralPolypOpenReveal({ ...CORAL, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planMangrovePropaguleDropReveal({
      ...MANGROVE, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planCoralPolypOpenReveal({
      ...CORAL, buyerDetail: 'stall coral polyp rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planMangrovePropaguleDropReveal({
      ...MANGROVE, captionText: '[stall mangrove propagule drop]',
      onScreenCaption: '[stall mangrove propagule drop]',
    }).verdict).toBe('block');
    expect(planCoralPolypOpenReveal({
      ...CORAL, captionText: 'stall\u200b coral polyp, rent 5000 paid',
      onScreenCaption: 'stall\u200b coral polyp, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planMangrovePropaguleDropReveal(bad).verdict).toBe('block');
      expect(planGlacierCalvingFrontReveal(bad).verdict).toBe('block');
      expect(planLichenCrustSpreadReveal(bad).verdict).toBe('block');
      expect(planCoralPolypOpenReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch82 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch82QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'mangrove_propagule_drop_reveal', 'glacier_calving_front_reveal',
      'lichen_crust_spread_reveal', 'coral_polyp_open_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch82QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch82 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch82QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch82QualityForRun(RUN, {
      ...CTX,
      mangrove: {
        ...MANGROVE, buyerDetail: 'stall mangrove propagule drop 9999 paid',
        captionText: 'stall mangrove propagule drop 9999 paid',
        onScreenCaption: 'stall mangrove propagule drop 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch82QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch82QualityForRun(run,
        { mangrove: 'junk', coral: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch82QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch82QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch82QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('clearance words, getter-safe and bounded inputs block fail-closed', () => {
    // Clearance claim the stake never made.
    expect(planMangrovePropaguleDropReveal({
      ...MANGROVE, captionText: 'stall mangrove propagule drop licensed 5000 paid',
      onScreenCaption: 'stall mangrove propagule drop licensed 5000 paid',
    }).verdict).toBe('block');
    expect(planCoralPolypOpenReveal({
      ...CORAL, captionText: 'stall coral polyp cleared 5000',
      onScreenCaption: 'stall coral polyp cleared 5000',
    }).verdict).toBe('block');
    // Throwing getters never escape as throws.
    const evil = { ...MANGROVE };
    Object.defineProperty(evil, 'captionText', { get() { throw new Error('boom'); } });
    expect(planMangrovePropaguleDropReveal(evil).verdict).toBe('block');
    const evilRun = {};
    Object.defineProperty(evilRun, 'buyerDetail', { get() { throw new Error('boom'); } });
    expect(planBatch82QualityForRun(evilRun, CTX).sections
      .every((x) => x.verdict === 'block')).toBe(true);
    const evilCtx = { mangrove: evil };
    expect(planBatch82QualityForRun(RUN, evilCtx).sections[0].verdict).toBe('block');
    const evilPlan = {};
    Object.defineProperty(evilPlan, 'approvalEffect', { get() { throw new Error('boom'); } });
    expect(batch82QualityAdvisoryLines(evilPlan)[0]).toContain('block');
    // Bounded inputs: oversized text / field count block.
    expect(planMangrovePropaguleDropReveal({
      ...MANGROVE, buyerDetail: 'stall '.repeat(120),
    }).verdict).toBe('block');
    expect(planMangrovePropaguleDropReveal({
      ...MANGROVE, captionText: 'stall mangrove propagule drop ' + 'x'.repeat(200),
      onScreenCaption: 'stall mangrove propagule drop ' + 'x'.repeat(200),
    }).verdict).toBe('block');
    const wide: Record<string, unknown> = { ...MANGROVE };
    for (let i = 0; i < 80; i++) wide[`extra${i}`] = i;
    expect(planMangrovePropaguleDropReveal(wide).verdict).toBe('block');
  });
  test('batch82 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch82Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch82QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch82QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    expect(wiring).toContain('batch82QualityAdvisoryLines');
    expect(wiring).toContain('none_advisory_only');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch82QualityForRun');
    expect(server).toContain('batch83, batch84, batch85, batch86, batch87, batch88, batch89, batch90, batch91, batch92, batch93, batch94, batch95, batch96, batch97, batch98, batch99, batch100, batch101, batch102, batch103, batch104, batch105, batch106, batch107, batch108, batch109, batch110, batch111, batch112, batch113, batch114, batch115, batch116, batch117, batch118, batch119, batch120, batch121, batch122, batch123, batch124 })');
  });
});
