// Batch 105 — four quality options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// Wired additively into server.ts quality-plan (batch105 field);
// wiring assertions below cover the advisory adapter + server pin.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH105_QUALITY_SPECS,
  planSpringbokPronkLeapReveal,
  planDikdikScentMarkReveal,
  planKlipspringerRockHopReveal,
  planSitatungaSwampStepReveal,
} from './batch105Options';
import {
  batch105QualityAdvisoryLines,
  planBatch105QualityForRun,
} from './batch105QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const DIKDIK = {
  buyerDetail: STAKE,
  captionText: 'stall dikdik scent mark reveal, rent 5000 paid',
  onScreenCaption: 'stall dikdik scent mark reveal, rent 5000 paid',
  dikdikScentMarkReveals: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, dikdikSource: 'creator_owned',
};
const KLIPSPRINGER = {
  buyerDetail: STAKE,
  captionText: 'stall klipspringer rock hop showing',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  klipspringerRockHopReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, klipspringerSource: 'creator_owned',
};
const SITATUNGA = {
  buyerDetail: STAKE,
  captionText: 'stall sitatunga swamp step showing',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  sitatungaSwampStepReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, sitatungaSource: 'creator_owned',
};
const SPRINGBOK = {
  buyerDetail: STAKE,
  captionText: 'stall springbok pronk leap, rent 5000 paid',
  onScreenCaption: 'stall springbok pronk leap, rent 5000 paid',
  springbokPronkLeapReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, springbokSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  dikdik: DIKDIK, klipspringer: KLIPSPRINGER, sitatunga: SITATUNGA, springbok: SPRINGBOK,
};

describe('batch105 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH105_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'dikdik-scent-mark-reveal', 'klipspringer-rock-hop-reveal',
      'sitatunga-swamp-step-reveal', 'springbok-pronk-leap-reveal',
    ]);
    expect(BATCH105_QUALITY_SPECS.map((s) => s.driver)).toEqual([
      'hook/creator material', 'retention/sound-off',
      'hook/saveability', 'originality/retention',
    ]);
    expect(BATCH105_QUALITY_SPECS.map((s) => s.liveQuotaLanes)).toEqual([
      ['critique'], ['generation', 'critique'], ['critique'], ['critique'],
    ]);
    for (const s of BATCH105_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch105 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planDikdikScentMarkReveal(DIKDIK);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall dikdik scent mark reveal, rent 5000 paid');
    const b = planKlipspringerRockHopReveal(KLIPSPRINGER);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall klipspringer rock hop showing');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['generation', 'critique']);
    const c = planSitatungaSwampStepReveal(SITATUNGA);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall sitatunga swamp step showing');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planSpringbokPronkLeapReveal(SPRINGBOK);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall springbok pronk leap, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planDikdikScentMarkReveal({ ...DIKDIK, dikdikSource: 'stock' }).verdict)
      .toBe('block');
    const r = planSpringbokPronkLeapReveal({
      ...SPRINGBOK, springbokSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planKlipspringerRockHopReveal({
      ...KLIPSPRINGER, klipspringerSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planSitatungaSwampStepReveal({ ...SITATUNGA, sitatungaSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch105 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planDikdikScentMarkReveal({ ...DIKDIK, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planDikdikScentMarkReveal({
      ...DIKDIK, captionText: 'stall dikdik scent mark reveal 9999 paid',
      onScreenCaption: 'stall dikdik scent mark reveal 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planKlipspringerRockHopReveal({
      ...KLIPSPRINGER, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planSpringbokPronkLeapReveal({
      ...SPRINGBOK, captionText: 'stall springbok pronk leap ９９９９ paid',
      onScreenCaption: 'stall springbok pronk leap ９９９９ paid',
    }).verdict).toBe('block');
    // Osmanya + mathematical-bold figures not in buyerDetail.
    expect(planKlipspringerRockHopReveal({
      ...KLIPSPRINGER, payoffLine: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
      onScreenCaption: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
    }).verdict).toBe('block');
    expect(planSpringbokPronkLeapReveal({
      ...SPRINGBOK, captionText: 'stall springbok pronk leap \u{1d7eb}\u{1d7eb} paid',
      onScreenCaption: 'stall springbok pronk leap \u{1d7eb}\u{1d7eb} paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planSitatungaSwampStepReveal({
      ...SITATUNGA, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planKlipspringerRockHopReveal({
      ...KLIPSPRINGER, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planDikdikScentMarkReveal({ ...DIKDIK, onScreenCaption: 'stall dikdik scent mark reveal' }).verdict).toBe('block');
    expect(planDikdikScentMarkReveal({ ...DIKDIK, dikdikScentMarkReveals: 3 }).verdict).toBe('block');
    expect(planDikdikScentMarkReveal({ ...DIKDIK, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planDikdikScentMarkReveal({ ...DIKDIK, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planDikdikScentMarkReveal({ ...DIKDIK, addressVisible: undefined }).verdict).toBe('block');
    expect(planDikdikScentMarkReveal({ ...DIKDIK, facesVisible: undefined }).verdict).toBe('block');
    expect(planDikdikScentMarkReveal({ ...DIKDIK, numberPlateVisible: true }).verdict).toBe('block');
    expect(planKlipspringerRockHopReveal({ ...KLIPSPRINGER, klipspringerRockHopReveals: 2 }).verdict).toBe('block');
    expect(planKlipspringerRockHopReveal({ ...KLIPSPRINGER, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planKlipspringerRockHopReveal({ ...KLIPSPRINGER, facesVisible: undefined }).verdict).toBe('block');
    expect(planKlipspringerRockHopReveal({ ...KLIPSPRINGER, numberPlateVisible: true }).verdict).toBe('block');
    expect(planKlipspringerRockHopReveal({ ...KLIPSPRINGER, addressVisible: undefined }).verdict).toBe('block');
    expect(planKlipspringerRockHopReveal({ ...KLIPSPRINGER, payoffLine: KLIPSPRINGER.captionText, onScreenCaption: KLIPSPRINGER.captionText }).verdict).toBe('block');
    expect(planSitatungaSwampStepReveal({ ...SITATUNGA, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planSitatungaSwampStepReveal({ ...SITATUNGA, facesVisible: undefined }).verdict).toBe('block');
    expect(planSitatungaSwampStepReveal({ ...SITATUNGA, numberPlateVisible: true }).verdict).toBe('block');
    expect(planSitatungaSwampStepReveal({ ...SITATUNGA, addressVisible: undefined }).verdict).toBe('block');
    expect(planSitatungaSwampStepReveal({ ...SITATUNGA, sitatungaSwampStepReveals: 2 }).verdict).toBe('block');
    expect(planSitatungaSwampStepReveal({ ...SITATUNGA, payoffLine: SITATUNGA.captionText, onScreenCaption: SITATUNGA.captionText }).verdict).toBe('block');
    expect(planSpringbokPronkLeapReveal({ ...SPRINGBOK, springbokPronkLeapReveals: 2 }).verdict).toBe('block');
    expect(planSpringbokPronkLeapReveal({ ...SPRINGBOK, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planSpringbokPronkLeapReveal({ ...SPRINGBOK, addressVisible: true }).verdict).toBe('block');
    expect(planSpringbokPronkLeapReveal({ ...SPRINGBOK, numberPlateVisible: true }).verdict).toBe('block');
    expect(planSpringbokPronkLeapReveal({ ...SPRINGBOK, facesVisible: undefined }).verdict).toBe('block');
    expect(planSpringbokPronkLeapReveal({ ...SPRINGBOK, takes: 3 }).verdict).toBe('block');
    expect(planSpringbokPronkLeapReveal({ ...SPRINGBOK, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planDikdikScentMarkReveal({
      ...DIKDIK, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planSpringbokPronkLeapReveal({
      ...SPRINGBOK, buyerDetail: 'stall springbok pronk leap rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Spelled-out phone sequence in buyerDetail blocks.
    expect(planSpringbokPronkLeapReveal({
      ...SPRINGBOK,
      buyerDetail: 'stall springbok pronk leap rent 5000 paid nine eight seven six five four',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planDikdikScentMarkReveal({
      ...DIKDIK, captionText: '[stall dikdik scent mark reveal]',
      onScreenCaption: '[stall dikdik scent mark reveal]',
    }).verdict).toBe('block');
    expect(planSpringbokPronkLeapReveal({
      ...SPRINGBOK, captionText: 'stall\u200b springbok pronk leap, rent 5000 paid',
      onScreenCaption: 'stall\u200b springbok pronk leap, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planDikdikScentMarkReveal(bad).verdict).toBe('block');
      expect(planKlipspringerRockHopReveal(bad).verdict).toBe('block');
      expect(planSitatungaSwampStepReveal(bad).verdict).toBe('block');
      expect(planSpringbokPronkLeapReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch105 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch105QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'dikdik_scent_mark_reveal', 'klipspringer_rock_hop_reveal',
      'sitatunga_swamp_step_reveal', 'springbok_pronk_leap_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch105QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch105 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch105QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch105QualityForRun(RUN, {
      ...CTX,
      dikdik: {
        ...DIKDIK, buyerDetail: 'stall dikdik scent mark reveal 9999 paid',
        captionText: 'stall dikdik scent mark reveal 9999 paid',
        onScreenCaption: 'stall dikdik scent mark reveal 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch105QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch105QualityForRun(run,
        { dikdik: 'junk', springbok: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch105QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch105QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch105QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('clearance words, getter-safe and bounded inputs block fail-closed', () => {
    // Clearance claim the stake never made.
    expect(planDikdikScentMarkReveal({
      ...DIKDIK, captionText: 'stall dikdik scent mark reveal licensed 5000 paid',
      onScreenCaption: 'stall dikdik scent mark reveal licensed 5000 paid',
    }).verdict).toBe('block');
    expect(planSpringbokPronkLeapReveal({
      ...SPRINGBOK, captionText: 'stall springbok pronk leap cleared 5000',
      onScreenCaption: 'stall springbok pronk leap cleared 5000',
    }).verdict).toBe('block');
    // Throwing getters never escape as throws.
    const evil = { ...DIKDIK };
    Object.defineProperty(evil, 'captionText', { get() { throw new Error('boom'); } });
    expect(planDikdikScentMarkReveal(evil).verdict).toBe('block');
    const evilRun = {};
    Object.defineProperty(evilRun, 'buyerDetail', { get() { throw new Error('boom'); } });
    expect(planBatch105QualityForRun(evilRun, CTX).sections
      .every((x) => x.verdict === 'block')).toBe(true);
    const evilCtx = { dikdik: evil };
    expect(planBatch105QualityForRun(RUN, evilCtx).sections[0].verdict).toBe('block');
    const evilPlan = {};
    Object.defineProperty(evilPlan, 'approvalEffect', { get() { throw new Error('boom'); } });
    expect(batch105QualityAdvisoryLines(evilPlan)[0]).toContain('block');
    // Bounded inputs: oversized text / field count block.
    expect(planDikdikScentMarkReveal({
      ...DIKDIK, buyerDetail: 'stall '.repeat(120),
    }).verdict).toBe('block');
    expect(planDikdikScentMarkReveal({
      ...DIKDIK, captionText: 'stall dikdik scent mark reveal ' + 'x'.repeat(200),
      onScreenCaption: 'stall dikdik scent mark reveal ' + 'x'.repeat(200),
    }).verdict).toBe('block');
    const wide: Record<string, unknown> = { ...DIKDIK };
    for (let i = 0; i < 80; i++) wide[`extra${i}`] = i;
    expect(planDikdikScentMarkReveal(wide).verdict).toBe('block');
  });
  test('batch105 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch105Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch105QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch105QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    expect(wiring).toContain('batch105QualityAdvisoryLines');
    expect(wiring).toContain('none_advisory_only');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch105QualityForRun');
    expect(server).toContain('batch104, batch105, batch106, batch107, batch108, batch109, batch110, batch111, batch112, batch113, batch114, batch115, batch116, batch117, batch118, batch119, batch120, batch121, batch122, batch123, batch124 })');
  });
});
