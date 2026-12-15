// Batch 92 — four quality options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// Not wired into server.ts here (local only); wiring assertions
// below cover the advisory adapter directly.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH92_QUALITY_SPECS,
  planEchidnaSpineShuffleReveal,
  planQuokkaGrinHopReveal,
  planPangolinScaleCurlReveal,
  planNarwhalTuskSpiralReveal,
} from './batch92Options';
import {
  batch92QualityAdvisoryLines,
  planBatch92QualityForRun,
} from './batch92QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const QUOKKA = {
  buyerDetail: STAKE,
  captionText: 'stall quokka grin hop reveal, rent 5000 paid',
  onScreenCaption: 'stall quokka grin hop reveal, rent 5000 paid',
  quokkaGrinHopReveals: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, quokkaSource: 'creator_owned',
};
const PANGOLIN = {
  buyerDetail: STAKE,
  captionText: 'stall pangolin scale curl showing',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  pangolinScaleCurlReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, pangolinSource: 'creator_owned',
};
const NARWHAL = {
  buyerDetail: STAKE,
  captionText: 'stall narwhal tusk spiral showing',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  narwhalTuskSpiralReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, narwhalSource: 'creator_owned',
};
const ECHIDNA = {
  buyerDetail: STAKE,
  captionText: 'stall echidna spine shuffle, rent 5000 paid',
  onScreenCaption: 'stall echidna spine shuffle, rent 5000 paid',
  echidnaSpineShuffles: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, echidnaSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  quokka: QUOKKA, pangolin: PANGOLIN, narwhal: NARWHAL, echidna: ECHIDNA,
};

describe('batch92 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH92_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'quokka-grin-hop-reveal', 'pangolin-scale-curl-reveal',
      'narwhal-tusk-spiral-reveal', 'echidna-spine-shuffle-reveal',
    ]);
    expect(BATCH92_QUALITY_SPECS.map((s) => s.driver)).toEqual([
      'hook/creator material', 'retention/sound-off',
      'hook/saveability', 'originality/retention',
    ]);
    expect(BATCH92_QUALITY_SPECS.map((s) => s.liveQuotaLanes)).toEqual([
      ['critique'], ['generation', 'critique'], ['critique'], ['critique'],
    ]);
    for (const s of BATCH92_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch92 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planQuokkaGrinHopReveal(QUOKKA);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall quokka grin hop reveal, rent 5000 paid');
    const b = planPangolinScaleCurlReveal(PANGOLIN);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall pangolin scale curl showing');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['generation', 'critique']);
    const c = planNarwhalTuskSpiralReveal(NARWHAL);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall narwhal tusk spiral showing');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planEchidnaSpineShuffleReveal(ECHIDNA);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall echidna spine shuffle, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planQuokkaGrinHopReveal({ ...QUOKKA, quokkaSource: 'stock' }).verdict)
      .toBe('block');
    const r = planEchidnaSpineShuffleReveal({
      ...ECHIDNA, echidnaSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planPangolinScaleCurlReveal({
      ...PANGOLIN, pangolinSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planNarwhalTuskSpiralReveal({ ...NARWHAL, narwhalSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch92 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planQuokkaGrinHopReveal({ ...QUOKKA, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planQuokkaGrinHopReveal({
      ...QUOKKA, captionText: 'stall quokka grin hop reveal 9999 paid',
      onScreenCaption: 'stall quokka grin hop reveal 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planPangolinScaleCurlReveal({
      ...PANGOLIN, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planEchidnaSpineShuffleReveal({
      ...ECHIDNA, captionText: 'stall echidna spine shuffle ９９９９ paid',
      onScreenCaption: 'stall echidna spine shuffle ９９９９ paid',
    }).verdict).toBe('block');
    // Osmanya + mathematical-bold figures not in buyerDetail.
    expect(planPangolinScaleCurlReveal({
      ...PANGOLIN, payoffLine: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
      onScreenCaption: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
    }).verdict).toBe('block');
    expect(planEchidnaSpineShuffleReveal({
      ...ECHIDNA, captionText: 'stall echidna spine shuffle \u{1d7eb}\u{1d7eb} paid',
      onScreenCaption: 'stall echidna spine shuffle \u{1d7eb}\u{1d7eb} paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planNarwhalTuskSpiralReveal({
      ...NARWHAL, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planPangolinScaleCurlReveal({
      ...PANGOLIN, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planQuokkaGrinHopReveal({ ...QUOKKA, onScreenCaption: 'stall quokka grin hop reveal' }).verdict).toBe('block');
    expect(planQuokkaGrinHopReveal({ ...QUOKKA, quokkaGrinHopReveals: 3 }).verdict).toBe('block');
    expect(planQuokkaGrinHopReveal({ ...QUOKKA, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planQuokkaGrinHopReveal({ ...QUOKKA, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planQuokkaGrinHopReveal({ ...QUOKKA, addressVisible: undefined }).verdict).toBe('block');
    expect(planQuokkaGrinHopReveal({ ...QUOKKA, facesVisible: undefined }).verdict).toBe('block');
    expect(planQuokkaGrinHopReveal({ ...QUOKKA, numberPlateVisible: true }).verdict).toBe('block');
    expect(planPangolinScaleCurlReveal({ ...PANGOLIN, pangolinScaleCurlReveals: 2 }).verdict).toBe('block');
    expect(planPangolinScaleCurlReveal({ ...PANGOLIN, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planPangolinScaleCurlReveal({ ...PANGOLIN, facesVisible: undefined }).verdict).toBe('block');
    expect(planPangolinScaleCurlReveal({ ...PANGOLIN, numberPlateVisible: true }).verdict).toBe('block');
    expect(planPangolinScaleCurlReveal({ ...PANGOLIN, addressVisible: undefined }).verdict).toBe('block');
    expect(planPangolinScaleCurlReveal({ ...PANGOLIN, payoffLine: PANGOLIN.captionText, onScreenCaption: PANGOLIN.captionText }).verdict).toBe('block');
    expect(planNarwhalTuskSpiralReveal({ ...NARWHAL, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planNarwhalTuskSpiralReveal({ ...NARWHAL, facesVisible: undefined }).verdict).toBe('block');
    expect(planNarwhalTuskSpiralReveal({ ...NARWHAL, numberPlateVisible: true }).verdict).toBe('block');
    expect(planNarwhalTuskSpiralReveal({ ...NARWHAL, addressVisible: undefined }).verdict).toBe('block');
    expect(planNarwhalTuskSpiralReveal({ ...NARWHAL, narwhalTuskSpiralReveals: 2 }).verdict).toBe('block');
    expect(planNarwhalTuskSpiralReveal({ ...NARWHAL, payoffLine: NARWHAL.captionText, onScreenCaption: NARWHAL.captionText }).verdict).toBe('block');
    expect(planEchidnaSpineShuffleReveal({ ...ECHIDNA, echidnaSpineShuffles: 2 }).verdict).toBe('block');
    expect(planEchidnaSpineShuffleReveal({ ...ECHIDNA, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planEchidnaSpineShuffleReveal({ ...ECHIDNA, addressVisible: true }).verdict).toBe('block');
    expect(planEchidnaSpineShuffleReveal({ ...ECHIDNA, numberPlateVisible: true }).verdict).toBe('block');
    expect(planEchidnaSpineShuffleReveal({ ...ECHIDNA, facesVisible: undefined }).verdict).toBe('block');
    expect(planEchidnaSpineShuffleReveal({ ...ECHIDNA, takes: 3 }).verdict).toBe('block');
    expect(planEchidnaSpineShuffleReveal({ ...ECHIDNA, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planQuokkaGrinHopReveal({
      ...QUOKKA, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planEchidnaSpineShuffleReveal({
      ...ECHIDNA, buyerDetail: 'stall echidna spine shuffle rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Spelled-out phone sequence in buyerDetail blocks.
    expect(planEchidnaSpineShuffleReveal({
      ...ECHIDNA,
      buyerDetail: 'stall echidna spine shuffle rent 5000 paid nine eight seven six five four',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planQuokkaGrinHopReveal({
      ...QUOKKA, captionText: '[stall quokka grin hop reveal]',
      onScreenCaption: '[stall quokka grin hop reveal]',
    }).verdict).toBe('block');
    expect(planEchidnaSpineShuffleReveal({
      ...ECHIDNA, captionText: 'stall\u200b echidna spine shuffle, rent 5000 paid',
      onScreenCaption: 'stall\u200b echidna spine shuffle, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planQuokkaGrinHopReveal(bad).verdict).toBe('block');
      expect(planPangolinScaleCurlReveal(bad).verdict).toBe('block');
      expect(planNarwhalTuskSpiralReveal(bad).verdict).toBe('block');
      expect(planEchidnaSpineShuffleReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch92 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch92QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'quokka_grin_hop_reveal', 'pangolin_scale_curl_reveal',
      'narwhal_tusk_spiral_reveal', 'echidna_spine_shuffle_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch92QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch92 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch92QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch92QualityForRun(RUN, {
      ...CTX,
      quokka: {
        ...QUOKKA, buyerDetail: 'stall quokka grin hop reveal 9999 paid',
        captionText: 'stall quokka grin hop reveal 9999 paid',
        onScreenCaption: 'stall quokka grin hop reveal 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch92QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch92QualityForRun(run,
        { quokka: 'junk', echidna: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch92QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch92QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch92QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('clearance words, getter-safe and bounded inputs block fail-closed', () => {
    // Clearance claim the stake never made.
    expect(planQuokkaGrinHopReveal({
      ...QUOKKA, captionText: 'stall quokka grin hop reveal licensed 5000 paid',
      onScreenCaption: 'stall quokka grin hop reveal licensed 5000 paid',
    }).verdict).toBe('block');
    expect(planEchidnaSpineShuffleReveal({
      ...ECHIDNA, captionText: 'stall echidna spine shuffle cleared 5000',
      onScreenCaption: 'stall echidna spine shuffle cleared 5000',
    }).verdict).toBe('block');
    // Throwing getters never escape as throws.
    const evil = { ...QUOKKA };
    Object.defineProperty(evil, 'captionText', { get() { throw new Error('boom'); } });
    expect(planQuokkaGrinHopReveal(evil).verdict).toBe('block');
    const evilRun = {};
    Object.defineProperty(evilRun, 'buyerDetail', { get() { throw new Error('boom'); } });
    expect(planBatch92QualityForRun(evilRun, CTX).sections
      .every((x) => x.verdict === 'block')).toBe(true);
    const evilCtx = { quokka: evil };
    expect(planBatch92QualityForRun(RUN, evilCtx).sections[0].verdict).toBe('block');
    const evilPlan = {};
    Object.defineProperty(evilPlan, 'approvalEffect', { get() { throw new Error('boom'); } });
    expect(batch92QualityAdvisoryLines(evilPlan)[0]).toContain('block');
    // Bounded inputs: oversized text / field count block.
    expect(planQuokkaGrinHopReveal({
      ...QUOKKA, buyerDetail: 'stall '.repeat(120),
    }).verdict).toBe('block');
    expect(planQuokkaGrinHopReveal({
      ...QUOKKA, captionText: 'stall quokka grin hop reveal ' + 'x'.repeat(200),
      onScreenCaption: 'stall quokka grin hop reveal ' + 'x'.repeat(200),
    }).verdict).toBe('block');
    const wide: Record<string, unknown> = { ...QUOKKA };
    for (let i = 0; i < 80; i++) wide[`extra${i}`] = i;
    expect(planQuokkaGrinHopReveal(wide).verdict).toBe('block');
  });
  test('batch92 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch92Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch92QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch92QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    expect(wiring).toContain('batch92QualityAdvisoryLines');
    expect(wiring).toContain('none_advisory_only');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch92QualityForRun');
    expect(server).toContain('batch91, batch92, batch93, batch94, batch95, batch96, batch97, batch98, batch99, batch100, batch101, batch102, batch103, batch104, batch105, batch106, batch107, batch108, batch109, batch110, batch111, batch112, batch113, batch114, batch115, batch116, batch117, batch118, batch119, batch120, batch121, batch122, batch123, batch124 })');
  });
});
