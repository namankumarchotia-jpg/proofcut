// Batch 94 — four quality options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// Not wired into server.ts here (local only); wiring assertions
// below cover the advisory adapter directly.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH94_QUALITY_SPECS,
  planEchidnaQuillRustleReveal,
  planPangolinScaleShingleReveal,
  planOkapiStripeFlankReveal,
  planFossaCanopyLeapReveal,
} from './batch94Options';
import {
  batch94QualityAdvisoryLines,
  planBatch94QualityForRun,
} from './batch94QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const PANGOLIN = {
  buyerDetail: STAKE,
  captionText: 'stall pangolin scale shingle reveal, rent 5000 paid',
  onScreenCaption: 'stall pangolin scale shingle reveal, rent 5000 paid',
  pangolinScaleShingleReveals: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, pangolinSource: 'creator_owned',
};
const OKAPI = {
  buyerDetail: STAKE,
  captionText: 'stall okapi stripe flank showing',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  okapiStripeFlankReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, okapiSource: 'creator_owned',
};
const FOSSA = {
  buyerDetail: STAKE,
  captionText: 'stall fossa canopy leap showing',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  fossaCanopyLeapReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, fossaSource: 'creator_owned',
};
const ECHIDNA = {
  buyerDetail: STAKE,
  captionText: 'stall echidna quill rustle, rent 5000 paid',
  onScreenCaption: 'stall echidna quill rustle, rent 5000 paid',
  echidnaQuillRustles: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, echidnaSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  pangolin: PANGOLIN, okapi: OKAPI, fossa: FOSSA, echidna: ECHIDNA,
};

describe('batch94 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH94_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'pangolin-scale-shingle-reveal', 'okapi-stripe-flank-reveal',
      'fossa-canopy-leap-reveal', 'echidna-quill-rustle-reveal',
    ]);
    expect(BATCH94_QUALITY_SPECS.map((s) => s.driver)).toEqual([
      'hook/creator material', 'retention/sound-off',
      'hook/saveability', 'originality/retention',
    ]);
    expect(BATCH94_QUALITY_SPECS.map((s) => s.liveQuotaLanes)).toEqual([
      ['critique'], ['generation', 'critique'], ['critique'], ['critique'],
    ]);
    for (const s of BATCH94_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch94 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planPangolinScaleShingleReveal(PANGOLIN);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall pangolin scale shingle reveal, rent 5000 paid');
    const b = planOkapiStripeFlankReveal(OKAPI);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall okapi stripe flank showing');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['generation', 'critique']);
    const c = planFossaCanopyLeapReveal(FOSSA);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall fossa canopy leap showing');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planEchidnaQuillRustleReveal(ECHIDNA);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall echidna quill rustle, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planPangolinScaleShingleReveal({ ...PANGOLIN, pangolinSource: 'stock' }).verdict)
      .toBe('block');
    const r = planEchidnaQuillRustleReveal({
      ...ECHIDNA, echidnaSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planOkapiStripeFlankReveal({
      ...OKAPI, okapiSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planFossaCanopyLeapReveal({ ...FOSSA, fossaSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch94 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planPangolinScaleShingleReveal({ ...PANGOLIN, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planPangolinScaleShingleReveal({
      ...PANGOLIN, captionText: 'stall pangolin scale shingle reveal 9999 paid',
      onScreenCaption: 'stall pangolin scale shingle reveal 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planOkapiStripeFlankReveal({
      ...OKAPI, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planEchidnaQuillRustleReveal({
      ...ECHIDNA, captionText: 'stall echidna quill rustle ９９９９ paid',
      onScreenCaption: 'stall echidna quill rustle ９９９９ paid',
    }).verdict).toBe('block');
    // Osmanya + mathematical-bold figures not in buyerDetail.
    expect(planOkapiStripeFlankReveal({
      ...OKAPI, payoffLine: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
      onScreenCaption: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
    }).verdict).toBe('block');
    expect(planEchidnaQuillRustleReveal({
      ...ECHIDNA, captionText: 'stall echidna quill rustle \u{1d7eb}\u{1d7eb} paid',
      onScreenCaption: 'stall echidna quill rustle \u{1d7eb}\u{1d7eb} paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planFossaCanopyLeapReveal({
      ...FOSSA, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planOkapiStripeFlankReveal({
      ...OKAPI, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planPangolinScaleShingleReveal({ ...PANGOLIN, onScreenCaption: 'stall pangolin scale shingle reveal' }).verdict).toBe('block');
    expect(planPangolinScaleShingleReveal({ ...PANGOLIN, pangolinScaleShingleReveals: 3 }).verdict).toBe('block');
    expect(planPangolinScaleShingleReveal({ ...PANGOLIN, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planPangolinScaleShingleReveal({ ...PANGOLIN, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planPangolinScaleShingleReveal({ ...PANGOLIN, addressVisible: undefined }).verdict).toBe('block');
    expect(planPangolinScaleShingleReveal({ ...PANGOLIN, facesVisible: undefined }).verdict).toBe('block');
    expect(planPangolinScaleShingleReveal({ ...PANGOLIN, numberPlateVisible: true }).verdict).toBe('block');
    expect(planOkapiStripeFlankReveal({ ...OKAPI, okapiStripeFlankReveals: 2 }).verdict).toBe('block');
    expect(planOkapiStripeFlankReveal({ ...OKAPI, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planOkapiStripeFlankReveal({ ...OKAPI, facesVisible: undefined }).verdict).toBe('block');
    expect(planOkapiStripeFlankReveal({ ...OKAPI, numberPlateVisible: true }).verdict).toBe('block');
    expect(planOkapiStripeFlankReveal({ ...OKAPI, addressVisible: undefined }).verdict).toBe('block');
    expect(planOkapiStripeFlankReveal({ ...OKAPI, payoffLine: OKAPI.captionText, onScreenCaption: OKAPI.captionText }).verdict).toBe('block');
    expect(planFossaCanopyLeapReveal({ ...FOSSA, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planFossaCanopyLeapReveal({ ...FOSSA, facesVisible: undefined }).verdict).toBe('block');
    expect(planFossaCanopyLeapReveal({ ...FOSSA, numberPlateVisible: true }).verdict).toBe('block');
    expect(planFossaCanopyLeapReveal({ ...FOSSA, addressVisible: undefined }).verdict).toBe('block');
    expect(planFossaCanopyLeapReveal({ ...FOSSA, fossaCanopyLeapReveals: 2 }).verdict).toBe('block');
    expect(planFossaCanopyLeapReveal({ ...FOSSA, payoffLine: FOSSA.captionText, onScreenCaption: FOSSA.captionText }).verdict).toBe('block');
    expect(planEchidnaQuillRustleReveal({ ...ECHIDNA, echidnaQuillRustles: 2 }).verdict).toBe('block');
    expect(planEchidnaQuillRustleReveal({ ...ECHIDNA, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planEchidnaQuillRustleReveal({ ...ECHIDNA, addressVisible: true }).verdict).toBe('block');
    expect(planEchidnaQuillRustleReveal({ ...ECHIDNA, numberPlateVisible: true }).verdict).toBe('block');
    expect(planEchidnaQuillRustleReveal({ ...ECHIDNA, facesVisible: undefined }).verdict).toBe('block');
    expect(planEchidnaQuillRustleReveal({ ...ECHIDNA, takes: 3 }).verdict).toBe('block');
    expect(planEchidnaQuillRustleReveal({ ...ECHIDNA, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planPangolinScaleShingleReveal({
      ...PANGOLIN, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planEchidnaQuillRustleReveal({
      ...ECHIDNA, buyerDetail: 'stall echidna quill rustle rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Spelled-out phone sequence in buyerDetail blocks.
    expect(planEchidnaQuillRustleReveal({
      ...ECHIDNA,
      buyerDetail: 'stall echidna quill rustle rent 5000 paid nine eight seven six five four',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planPangolinScaleShingleReveal({
      ...PANGOLIN, captionText: '[stall pangolin scale shingle reveal]',
      onScreenCaption: '[stall pangolin scale shingle reveal]',
    }).verdict).toBe('block');
    expect(planEchidnaQuillRustleReveal({
      ...ECHIDNA, captionText: 'stall\u200b echidna quill rustle, rent 5000 paid',
      onScreenCaption: 'stall\u200b echidna quill rustle, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planPangolinScaleShingleReveal(bad).verdict).toBe('block');
      expect(planOkapiStripeFlankReveal(bad).verdict).toBe('block');
      expect(planFossaCanopyLeapReveal(bad).verdict).toBe('block');
      expect(planEchidnaQuillRustleReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch94 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch94QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'pangolin_scale_shingle_reveal', 'okapi_stripe_flank_reveal',
      'fossa_canopy_leap_reveal', 'echidna_quill_rustle_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch94QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch94 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch94QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch94QualityForRun(RUN, {
      ...CTX,
      pangolin: {
        ...PANGOLIN, buyerDetail: 'stall pangolin scale shingle reveal 9999 paid',
        captionText: 'stall pangolin scale shingle reveal 9999 paid',
        onScreenCaption: 'stall pangolin scale shingle reveal 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch94QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch94QualityForRun(run,
        { pangolin: 'junk', echidna: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch94QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch94QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch94QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('clearance words, getter-safe and bounded inputs block fail-closed', () => {
    // Clearance claim the stake never made.
    expect(planPangolinScaleShingleReveal({
      ...PANGOLIN, captionText: 'stall pangolin scale shingle reveal licensed 5000 paid',
      onScreenCaption: 'stall pangolin scale shingle reveal licensed 5000 paid',
    }).verdict).toBe('block');
    expect(planEchidnaQuillRustleReveal({
      ...ECHIDNA, captionText: 'stall echidna quill rustle cleared 5000',
      onScreenCaption: 'stall echidna quill rustle cleared 5000',
    }).verdict).toBe('block');
    // Throwing getters never escape as throws.
    const evil = { ...PANGOLIN };
    Object.defineProperty(evil, 'captionText', { get() { throw new Error('boom'); } });
    expect(planPangolinScaleShingleReveal(evil).verdict).toBe('block');
    const evilRun = {};
    Object.defineProperty(evilRun, 'buyerDetail', { get() { throw new Error('boom'); } });
    expect(planBatch94QualityForRun(evilRun, CTX).sections
      .every((x) => x.verdict === 'block')).toBe(true);
    const evilCtx = { pangolin: evil };
    expect(planBatch94QualityForRun(RUN, evilCtx).sections[0].verdict).toBe('block');
    const evilPlan = {};
    Object.defineProperty(evilPlan, 'approvalEffect', { get() { throw new Error('boom'); } });
    expect(batch94QualityAdvisoryLines(evilPlan)[0]).toContain('block');
    // Bounded inputs: oversized text / field count block.
    expect(planPangolinScaleShingleReveal({
      ...PANGOLIN, buyerDetail: 'stall '.repeat(120),
    }).verdict).toBe('block');
    expect(planPangolinScaleShingleReveal({
      ...PANGOLIN, captionText: 'stall pangolin scale shingle reveal ' + 'x'.repeat(200),
      onScreenCaption: 'stall pangolin scale shingle reveal ' + 'x'.repeat(200),
    }).verdict).toBe('block');
    const wide: Record<string, unknown> = { ...PANGOLIN };
    for (let i = 0; i < 80; i++) wide[`extra${i}`] = i;
    expect(planPangolinScaleShingleReveal(wide).verdict).toBe('block');
  });
  test('batch94 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch94Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch94QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch94QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    expect(wiring).toContain('batch94QualityAdvisoryLines');
    expect(wiring).toContain('none_advisory_only');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch94QualityForRun');
    expect(server).toContain('batch93, batch94, batch95, batch96, batch97, batch98, batch99, batch100, batch101, batch102, batch103, batch104, batch105, batch106, batch107, batch108, batch109, batch110, batch111, batch112, batch113, batch114, batch115, batch116, batch117, batch118, batch119, batch120, batch121, batch122, batch123, batch124 })');
  });
});
