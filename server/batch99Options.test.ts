// Batch 99 — four quality options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// Wired additively into server.ts quality-plan (batch99 field);
// wiring assertions below cover the advisory adapter + server pin.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH99_QUALITY_SPECS,
  planHoatzinClawClimbReveal,
  planIndriSongLeapReveal,
  planSifakaSidewaysHopReveal,
  planTakaheFernStepReveal,
} from './batch99Options';
import {
  batch99QualityAdvisoryLines,
  planBatch99QualityForRun,
} from './batch99QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const INDRI = {
  buyerDetail: STAKE,
  captionText: 'stall indri song leap reveal, rent 5000 paid',
  onScreenCaption: 'stall indri song leap reveal, rent 5000 paid',
  indriSongLeapReveals: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, indriSource: 'creator_owned',
};
const SIFAKA = {
  buyerDetail: STAKE,
  captionText: 'stall sifaka sideways hop showing',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  sifakaSidewaysHopReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, sifakaSource: 'creator_owned',
};
const TAKAHE = {
  buyerDetail: STAKE,
  captionText: 'stall takahe fern step showing',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  takaheFernStepReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, takaheSource: 'creator_owned',
};
const HOATZIN = {
  buyerDetail: STAKE,
  captionText: 'stall hoatzin claw climb, rent 5000 paid',
  onScreenCaption: 'stall hoatzin claw climb, rent 5000 paid',
  hoatzinClawClimbReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, hoatzinSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  indri: INDRI, sifaka: SIFAKA, takahe: TAKAHE, hoatzin: HOATZIN,
};

describe('batch99 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH99_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'indri-song-leap-reveal', 'sifaka-sideways-hop-reveal',
      'takahe-fern-step-reveal', 'hoatzin-claw-climb-reveal',
    ]);
    expect(BATCH99_QUALITY_SPECS.map((s) => s.driver)).toEqual([
      'hook/creator material', 'retention/sound-off',
      'hook/saveability', 'originality/retention',
    ]);
    expect(BATCH99_QUALITY_SPECS.map((s) => s.liveQuotaLanes)).toEqual([
      ['critique'], ['generation', 'critique'], ['critique'], ['critique'],
    ]);
    for (const s of BATCH99_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch99 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planIndriSongLeapReveal(INDRI);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall indri song leap reveal, rent 5000 paid');
    const b = planSifakaSidewaysHopReveal(SIFAKA);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall sifaka sideways hop showing');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['generation', 'critique']);
    const c = planTakaheFernStepReveal(TAKAHE);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall takahe fern step showing');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planHoatzinClawClimbReveal(HOATZIN);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall hoatzin claw climb, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planIndriSongLeapReveal({ ...INDRI, indriSource: 'stock' }).verdict)
      .toBe('block');
    const r = planHoatzinClawClimbReveal({
      ...HOATZIN, hoatzinSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planSifakaSidewaysHopReveal({
      ...SIFAKA, sifakaSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planTakaheFernStepReveal({ ...TAKAHE, takaheSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch99 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planIndriSongLeapReveal({ ...INDRI, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planIndriSongLeapReveal({
      ...INDRI, captionText: 'stall indri song leap reveal 9999 paid',
      onScreenCaption: 'stall indri song leap reveal 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planSifakaSidewaysHopReveal({
      ...SIFAKA, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planHoatzinClawClimbReveal({
      ...HOATZIN, captionText: 'stall hoatzin claw climb ９９９９ paid',
      onScreenCaption: 'stall hoatzin claw climb ９９９９ paid',
    }).verdict).toBe('block');
    // Osmanya + mathematical-bold figures not in buyerDetail.
    expect(planSifakaSidewaysHopReveal({
      ...SIFAKA, payoffLine: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
      onScreenCaption: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
    }).verdict).toBe('block');
    expect(planHoatzinClawClimbReveal({
      ...HOATZIN, captionText: 'stall hoatzin claw climb \u{1d7eb}\u{1d7eb} paid',
      onScreenCaption: 'stall hoatzin claw climb \u{1d7eb}\u{1d7eb} paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planTakaheFernStepReveal({
      ...TAKAHE, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planSifakaSidewaysHopReveal({
      ...SIFAKA, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planIndriSongLeapReveal({ ...INDRI, onScreenCaption: 'stall indri song leap reveal' }).verdict).toBe('block');
    expect(planIndriSongLeapReveal({ ...INDRI, indriSongLeapReveals: 3 }).verdict).toBe('block');
    expect(planIndriSongLeapReveal({ ...INDRI, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planIndriSongLeapReveal({ ...INDRI, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planIndriSongLeapReveal({ ...INDRI, addressVisible: undefined }).verdict).toBe('block');
    expect(planIndriSongLeapReveal({ ...INDRI, facesVisible: undefined }).verdict).toBe('block');
    expect(planIndriSongLeapReveal({ ...INDRI, numberPlateVisible: true }).verdict).toBe('block');
    expect(planSifakaSidewaysHopReveal({ ...SIFAKA, sifakaSidewaysHopReveals: 2 }).verdict).toBe('block');
    expect(planSifakaSidewaysHopReveal({ ...SIFAKA, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planSifakaSidewaysHopReveal({ ...SIFAKA, facesVisible: undefined }).verdict).toBe('block');
    expect(planSifakaSidewaysHopReveal({ ...SIFAKA, numberPlateVisible: true }).verdict).toBe('block');
    expect(planSifakaSidewaysHopReveal({ ...SIFAKA, addressVisible: undefined }).verdict).toBe('block');
    expect(planSifakaSidewaysHopReveal({ ...SIFAKA, payoffLine: SIFAKA.captionText, onScreenCaption: SIFAKA.captionText }).verdict).toBe('block');
    expect(planTakaheFernStepReveal({ ...TAKAHE, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planTakaheFernStepReveal({ ...TAKAHE, facesVisible: undefined }).verdict).toBe('block');
    expect(planTakaheFernStepReveal({ ...TAKAHE, numberPlateVisible: true }).verdict).toBe('block');
    expect(planTakaheFernStepReveal({ ...TAKAHE, addressVisible: undefined }).verdict).toBe('block');
    expect(planTakaheFernStepReveal({ ...TAKAHE, takaheFernStepReveals: 2 }).verdict).toBe('block');
    expect(planTakaheFernStepReveal({ ...TAKAHE, payoffLine: TAKAHE.captionText, onScreenCaption: TAKAHE.captionText }).verdict).toBe('block');
    expect(planHoatzinClawClimbReveal({ ...HOATZIN, hoatzinClawClimbReveals: 2 }).verdict).toBe('block');
    expect(planHoatzinClawClimbReveal({ ...HOATZIN, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planHoatzinClawClimbReveal({ ...HOATZIN, addressVisible: true }).verdict).toBe('block');
    expect(planHoatzinClawClimbReveal({ ...HOATZIN, numberPlateVisible: true }).verdict).toBe('block');
    expect(planHoatzinClawClimbReveal({ ...HOATZIN, facesVisible: undefined }).verdict).toBe('block');
    expect(planHoatzinClawClimbReveal({ ...HOATZIN, takes: 3 }).verdict).toBe('block');
    expect(planHoatzinClawClimbReveal({ ...HOATZIN, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planIndriSongLeapReveal({
      ...INDRI, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planHoatzinClawClimbReveal({
      ...HOATZIN, buyerDetail: 'stall hoatzin claw climb rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Spelled-out phone sequence in buyerDetail blocks.
    expect(planHoatzinClawClimbReveal({
      ...HOATZIN,
      buyerDetail: 'stall hoatzin claw climb rent 5000 paid nine eight seven six five four',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planIndriSongLeapReveal({
      ...INDRI, captionText: '[stall indri song leap reveal]',
      onScreenCaption: '[stall indri song leap reveal]',
    }).verdict).toBe('block');
    expect(planHoatzinClawClimbReveal({
      ...HOATZIN, captionText: 'stall\u200b hoatzin claw climb, rent 5000 paid',
      onScreenCaption: 'stall\u200b hoatzin claw climb, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planIndriSongLeapReveal(bad).verdict).toBe('block');
      expect(planSifakaSidewaysHopReveal(bad).verdict).toBe('block');
      expect(planTakaheFernStepReveal(bad).verdict).toBe('block');
      expect(planHoatzinClawClimbReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch99 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch99QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'indri_song_leap_reveal', 'sifaka_sideways_hop_reveal',
      'takahe_fern_step_reveal', 'hoatzin_claw_climb_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch99QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch99 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch99QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch99QualityForRun(RUN, {
      ...CTX,
      indri: {
        ...INDRI, buyerDetail: 'stall indri song leap reveal 9999 paid',
        captionText: 'stall indri song leap reveal 9999 paid',
        onScreenCaption: 'stall indri song leap reveal 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch99QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch99QualityForRun(run,
        { indri: 'junk', hoatzin: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch99QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch99QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch99QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('clearance words, getter-safe and bounded inputs block fail-closed', () => {
    // Clearance claim the stake never made.
    expect(planIndriSongLeapReveal({
      ...INDRI, captionText: 'stall indri song leap reveal licensed 5000 paid',
      onScreenCaption: 'stall indri song leap reveal licensed 5000 paid',
    }).verdict).toBe('block');
    expect(planHoatzinClawClimbReveal({
      ...HOATZIN, captionText: 'stall hoatzin claw climb cleared 5000',
      onScreenCaption: 'stall hoatzin claw climb cleared 5000',
    }).verdict).toBe('block');
    // Throwing getters never escape as throws.
    const evil = { ...INDRI };
    Object.defineProperty(evil, 'captionText', { get() { throw new Error('boom'); } });
    expect(planIndriSongLeapReveal(evil).verdict).toBe('block');
    const evilRun = {};
    Object.defineProperty(evilRun, 'buyerDetail', { get() { throw new Error('boom'); } });
    expect(planBatch99QualityForRun(evilRun, CTX).sections
      .every((x) => x.verdict === 'block')).toBe(true);
    const evilCtx = { indri: evil };
    expect(planBatch99QualityForRun(RUN, evilCtx).sections[0].verdict).toBe('block');
    const evilPlan = {};
    Object.defineProperty(evilPlan, 'approvalEffect', { get() { throw new Error('boom'); } });
    expect(batch99QualityAdvisoryLines(evilPlan)[0]).toContain('block');
    // Bounded inputs: oversized text / field count block.
    expect(planIndriSongLeapReveal({
      ...INDRI, buyerDetail: 'stall '.repeat(120),
    }).verdict).toBe('block');
    expect(planIndriSongLeapReveal({
      ...INDRI, captionText: 'stall indri song leap reveal ' + 'x'.repeat(200),
      onScreenCaption: 'stall indri song leap reveal ' + 'x'.repeat(200),
    }).verdict).toBe('block');
    const wide: Record<string, unknown> = { ...INDRI };
    for (let i = 0; i < 80; i++) wide[`extra${i}`] = i;
    expect(planIndriSongLeapReveal(wide).verdict).toBe('block');
  });
  test('batch99 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch99Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch99QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch99QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    expect(wiring).toContain('batch99QualityAdvisoryLines');
    expect(wiring).toContain('none_advisory_only');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch99QualityForRun');
    expect(server).toContain('batch98, batch99, batch100, batch101, batch102, batch103, batch104, batch105, batch106, batch107, batch108, batch109, batch110, batch111, batch112, batch113, batch114, batch115, batch116, batch117, batch118, batch119, batch120, batch121, batch122, batch123, batch124 })');
  });
});
