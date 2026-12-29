// Batch 110 — four quality options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// Wired additively into server.ts quality-plan (batch110 field);
// wiring assertions below cover the advisory adapter + server pin.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH110_QUALITY_SPECS,
  planBayCatRiverbankStepReveal,
  planOncillaSpotFlankReveal,
  planKodkodForestStepReveal,
  planColocoloGrassCrouchReveal,
} from './batch110Options';
import {
  batch110QualityAdvisoryLines,
  planBatch110QualityForRun,
} from './batch110QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const ONCILLA = {
  buyerDetail: STAKE,
  captionText: 'stall oncilla spot flank reveal, rent 5000 paid',
  onScreenCaption: 'stall oncilla spot flank reveal, rent 5000 paid',
  oncillaSpotFlankReveals: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, oncillaSource: 'creator_owned',
};
const KODKOD = {
  buyerDetail: STAKE,
  captionText: 'stall kodkod forest step showing',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  kodkodForestStepReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, kodkodSource: 'creator_owned',
};
const COLOCOLO = {
  buyerDetail: STAKE,
  captionText: 'stall colocolo grass crouch showing',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  colocoloGrassCrouchReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, colocoloSource: 'creator_owned',
};
const BAYCAT = {
  buyerDetail: STAKE,
  captionText: 'stall bay cat riverbank step, rent 5000 paid',
  onScreenCaption: 'stall bay cat riverbank step, rent 5000 paid',
  bayCatRiverbankStepReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, bayCatSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  oncilla: ONCILLA, kodkod: KODKOD, colocolo: COLOCOLO, bayCat: BAYCAT,
};

describe('batch110 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH110_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'oncilla-spot-flank-reveal', 'kodkod-forest-step-reveal',
      'colocolo-grass-crouch-reveal', 'bay-cat-riverbank-step-reveal',
    ]);
    expect(BATCH110_QUALITY_SPECS.map((s) => s.driver)).toEqual([
      'hook/creator material', 'retention/sound-off',
      'hook/saveability', 'originality/retention',
    ]);
    expect(BATCH110_QUALITY_SPECS.map((s) => s.liveQuotaLanes)).toEqual([
      ['critique'], ['generation', 'critique'], ['critique'], ['critique'],
    ]);
    for (const s of BATCH110_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch110 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planOncillaSpotFlankReveal(ONCILLA);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall oncilla spot flank reveal, rent 5000 paid');
    const b = planKodkodForestStepReveal(KODKOD);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall kodkod forest step showing');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['generation', 'critique']);
    const c = planColocoloGrassCrouchReveal(COLOCOLO);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall colocolo grass crouch showing');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planBayCatRiverbankStepReveal(BAYCAT);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall bay cat riverbank step, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planOncillaSpotFlankReveal({ ...ONCILLA, oncillaSource: 'stock' }).verdict)
      .toBe('block');
    const r = planBayCatRiverbankStepReveal({
      ...BAYCAT, bayCatSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planKodkodForestStepReveal({
      ...KODKOD, kodkodSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planColocoloGrassCrouchReveal({ ...COLOCOLO, colocoloSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch110 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planOncillaSpotFlankReveal({ ...ONCILLA, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planOncillaSpotFlankReveal({
      ...ONCILLA, captionText: 'stall oncilla spot flank reveal 9999 paid',
      onScreenCaption: 'stall oncilla spot flank reveal 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planKodkodForestStepReveal({
      ...KODKOD, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planBayCatRiverbankStepReveal({
      ...BAYCAT, captionText: 'stall bay cat riverbank step ９９９９ paid',
      onScreenCaption: 'stall bay cat riverbank step ９９９９ paid',
    }).verdict).toBe('block');
    // Osmanya + mathematical-bold figures not in buyerDetail.
    expect(planKodkodForestStepReveal({
      ...KODKOD, payoffLine: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
      onScreenCaption: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
    }).verdict).toBe('block');
    expect(planBayCatRiverbankStepReveal({
      ...BAYCAT, captionText: 'stall bay cat riverbank step \u{1d7eb}\u{1d7eb} paid',
      onScreenCaption: 'stall bay cat riverbank step \u{1d7eb}\u{1d7eb} paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planColocoloGrassCrouchReveal({
      ...COLOCOLO, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planKodkodForestStepReveal({
      ...KODKOD, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planOncillaSpotFlankReveal({ ...ONCILLA, onScreenCaption: 'stall oncilla spot flank reveal' }).verdict).toBe('block');
    expect(planOncillaSpotFlankReveal({ ...ONCILLA, oncillaSpotFlankReveals: 3 }).verdict).toBe('block');
    expect(planOncillaSpotFlankReveal({ ...ONCILLA, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planOncillaSpotFlankReveal({ ...ONCILLA, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planOncillaSpotFlankReveal({ ...ONCILLA, addressVisible: undefined }).verdict).toBe('block');
    expect(planOncillaSpotFlankReveal({ ...ONCILLA, facesVisible: undefined }).verdict).toBe('block');
    expect(planOncillaSpotFlankReveal({ ...ONCILLA, numberPlateVisible: true }).verdict).toBe('block');
    expect(planKodkodForestStepReveal({ ...KODKOD, kodkodForestStepReveals: 2 }).verdict).toBe('block');
    expect(planKodkodForestStepReveal({ ...KODKOD, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planKodkodForestStepReveal({ ...KODKOD, facesVisible: undefined }).verdict).toBe('block');
    expect(planKodkodForestStepReveal({ ...KODKOD, numberPlateVisible: true }).verdict).toBe('block');
    expect(planKodkodForestStepReveal({ ...KODKOD, addressVisible: undefined }).verdict).toBe('block');
    expect(planKodkodForestStepReveal({ ...KODKOD, payoffLine: KODKOD.captionText, onScreenCaption: KODKOD.captionText }).verdict).toBe('block');
    expect(planColocoloGrassCrouchReveal({ ...COLOCOLO, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planColocoloGrassCrouchReveal({ ...COLOCOLO, facesVisible: undefined }).verdict).toBe('block');
    expect(planColocoloGrassCrouchReveal({ ...COLOCOLO, numberPlateVisible: true }).verdict).toBe('block');
    expect(planColocoloGrassCrouchReveal({ ...COLOCOLO, addressVisible: undefined }).verdict).toBe('block');
    expect(planColocoloGrassCrouchReveal({ ...COLOCOLO, colocoloGrassCrouchReveals: 2 }).verdict).toBe('block');
    expect(planColocoloGrassCrouchReveal({ ...COLOCOLO, payoffLine: COLOCOLO.captionText, onScreenCaption: COLOCOLO.captionText }).verdict).toBe('block');
    expect(planBayCatRiverbankStepReveal({ ...BAYCAT, bayCatRiverbankStepReveals: 2 }).verdict).toBe('block');
    expect(planBayCatRiverbankStepReveal({ ...BAYCAT, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planBayCatRiverbankStepReveal({ ...BAYCAT, addressVisible: true }).verdict).toBe('block');
    expect(planBayCatRiverbankStepReveal({ ...BAYCAT, numberPlateVisible: true }).verdict).toBe('block');
    expect(planBayCatRiverbankStepReveal({ ...BAYCAT, facesVisible: undefined }).verdict).toBe('block');
    expect(planBayCatRiverbankStepReveal({ ...BAYCAT, takes: 3 }).verdict).toBe('block');
    expect(planBayCatRiverbankStepReveal({ ...BAYCAT, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planOncillaSpotFlankReveal({
      ...ONCILLA, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planBayCatRiverbankStepReveal({
      ...BAYCAT, buyerDetail: 'stall bay cat riverbank step rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Spelled-out phone sequence in buyerDetail blocks.
    expect(planBayCatRiverbankStepReveal({
      ...BAYCAT,
      buyerDetail: 'stall bay cat riverbank step rent 5000 paid nine eight seven six five four',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planOncillaSpotFlankReveal({
      ...ONCILLA, captionText: '[stall oncilla spot flank reveal]',
      onScreenCaption: '[stall oncilla spot flank reveal]',
    }).verdict).toBe('block');
    expect(planBayCatRiverbankStepReveal({
      ...BAYCAT, captionText: 'stall\u200b bay cat riverbank step, rent 5000 paid',
      onScreenCaption: 'stall\u200b bay cat riverbank step, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planOncillaSpotFlankReveal(bad).verdict).toBe('block');
      expect(planKodkodForestStepReveal(bad).verdict).toBe('block');
      expect(planColocoloGrassCrouchReveal(bad).verdict).toBe('block');
      expect(planBayCatRiverbankStepReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch110 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch110QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'oncilla_spot_flank_reveal', 'kodkod_forest_step_reveal',
      'colocolo_grass_crouch_reveal', 'bay_cat_riverbank_step_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch110QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch110 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch110QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch110QualityForRun(RUN, {
      ...CTX,
      oncilla: {
        ...ONCILLA, buyerDetail: 'stall oncilla spot flank reveal 9999 paid',
        captionText: 'stall oncilla spot flank reveal 9999 paid',
        onScreenCaption: 'stall oncilla spot flank reveal 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch110QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch110QualityForRun(run,
        { oncilla: 'junk', bayCat: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch110QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch110QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch110QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('clearance words, getter-safe and bounded inputs block fail-closed', () => {
    // Clearance claim the stake never made.
    expect(planOncillaSpotFlankReveal({
      ...ONCILLA, captionText: 'stall oncilla spot flank reveal licensed 5000 paid',
      onScreenCaption: 'stall oncilla spot flank reveal licensed 5000 paid',
    }).verdict).toBe('block');
    expect(planBayCatRiverbankStepReveal({
      ...BAYCAT, captionText: 'stall bay cat riverbank step cleared 5000',
      onScreenCaption: 'stall bay cat riverbank step cleared 5000',
    }).verdict).toBe('block');
    // Throwing getters never escape as throws.
    const evil = { ...ONCILLA };
    Object.defineProperty(evil, 'captionText', { get() { throw new Error('boom'); } });
    expect(planOncillaSpotFlankReveal(evil).verdict).toBe('block');
    const evilRun = {};
    Object.defineProperty(evilRun, 'buyerDetail', { get() { throw new Error('boom'); } });
    expect(planBatch110QualityForRun(evilRun, CTX).sections
      .every((x) => x.verdict === 'block')).toBe(true);
    const evilCtx = { oncilla: evil };
    expect(planBatch110QualityForRun(RUN, evilCtx).sections[0].verdict).toBe('block');
    const evilPlan = {};
    Object.defineProperty(evilPlan, 'approvalEffect', { get() { throw new Error('boom'); } });
    expect(batch110QualityAdvisoryLines(evilPlan)[0]).toContain('block');
    // Bounded inputs: oversized text / field count block.
    expect(planOncillaSpotFlankReveal({
      ...ONCILLA, buyerDetail: 'stall '.repeat(120),
    }).verdict).toBe('block');
    expect(planOncillaSpotFlankReveal({
      ...ONCILLA, captionText: 'stall oncilla spot flank reveal ' + 'x'.repeat(200),
      onScreenCaption: 'stall oncilla spot flank reveal ' + 'x'.repeat(200),
    }).verdict).toBe('block');
    const wide: Record<string, unknown> = { ...ONCILLA };
    for (let i = 0; i < 80; i++) wide[`extra${i}`] = i;
    expect(planOncillaSpotFlankReveal(wide).verdict).toBe('block');
  });
  test('batch110 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch110Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch110QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch110QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    expect(wiring).toContain('batch110QualityAdvisoryLines');
    expect(wiring).toContain('none_advisory_only');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch110QualityForRun');
    expect(server).toContain('batch109, batch110, batch111, batch112, batch113, batch114, batch115, batch116, batch117, batch118, batch119, batch120, batch121, batch122, batch123, batch124 })');
  });
});
