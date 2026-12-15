// Batch 98 — four quality options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// Wired additively into server.ts quality-plan (batch98 field);
// wiring assertions below cover the advisory adapter + server pin.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH98_QUALITY_SPECS,
  planSolenodonSnoutProbeReveal,
  planSaolaHornGlintReveal,
  planVaquitaSurfaceRollReveal,
  planMarkhorHornSpiralReveal,
} from './batch98Options';
import {
  batch98QualityAdvisoryLines,
  planBatch98QualityForRun,
} from './batch98QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const SAOLA = {
  buyerDetail: STAKE,
  captionText: 'stall saola horn glint reveal, rent 5000 paid',
  onScreenCaption: 'stall saola horn glint reveal, rent 5000 paid',
  saolaHornGlintReveals: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, saolaSource: 'creator_owned',
};
const VAQUITA = {
  buyerDetail: STAKE,
  captionText: 'stall vaquita surface roll showing',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  vaquitaSurfaceRollReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, vaquitaSource: 'creator_owned',
};
const MARKHOR = {
  buyerDetail: STAKE,
  captionText: 'stall markhor horn spiral showing',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  markhorHornSpiralReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, markhorSource: 'creator_owned',
};
const SOLENODON = {
  buyerDetail: STAKE,
  captionText: 'stall solenodon snout probe, rent 5000 paid',
  onScreenCaption: 'stall solenodon snout probe, rent 5000 paid',
  solenodonSnoutProbes: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, solenodonSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  saola: SAOLA, vaquita: VAQUITA, markhor: MARKHOR, solenodon: SOLENODON,
};

describe('batch98 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH98_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'saola-horn-glint-reveal', 'vaquita-surface-roll-reveal',
      'markhor-horn-spiral-reveal', 'solenodon-snout-probe-reveal',
    ]);
    expect(BATCH98_QUALITY_SPECS.map((s) => s.driver)).toEqual([
      'hook/creator material', 'retention/sound-off',
      'hook/saveability', 'originality/retention',
    ]);
    expect(BATCH98_QUALITY_SPECS.map((s) => s.liveQuotaLanes)).toEqual([
      ['critique'], ['generation', 'critique'], ['critique'], ['critique'],
    ]);
    for (const s of BATCH98_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch98 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planSaolaHornGlintReveal(SAOLA);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall saola horn glint reveal, rent 5000 paid');
    const b = planVaquitaSurfaceRollReveal(VAQUITA);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall vaquita surface roll showing');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['generation', 'critique']);
    const c = planMarkhorHornSpiralReveal(MARKHOR);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall markhor horn spiral showing');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planSolenodonSnoutProbeReveal(SOLENODON);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall solenodon snout probe, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planSaolaHornGlintReveal({ ...SAOLA, saolaSource: 'stock' }).verdict)
      .toBe('block');
    const r = planSolenodonSnoutProbeReveal({
      ...SOLENODON, solenodonSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planVaquitaSurfaceRollReveal({
      ...VAQUITA, vaquitaSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planMarkhorHornSpiralReveal({ ...MARKHOR, markhorSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch98 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planSaolaHornGlintReveal({ ...SAOLA, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planSaolaHornGlintReveal({
      ...SAOLA, captionText: 'stall saola horn glint reveal 9999 paid',
      onScreenCaption: 'stall saola horn glint reveal 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planVaquitaSurfaceRollReveal({
      ...VAQUITA, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planSolenodonSnoutProbeReveal({
      ...SOLENODON, captionText: 'stall solenodon snout probe ９９９９ paid',
      onScreenCaption: 'stall solenodon snout probe ９９９９ paid',
    }).verdict).toBe('block');
    // Osmanya + mathematical-bold figures not in buyerDetail.
    expect(planVaquitaSurfaceRollReveal({
      ...VAQUITA, payoffLine: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
      onScreenCaption: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
    }).verdict).toBe('block');
    expect(planSolenodonSnoutProbeReveal({
      ...SOLENODON, captionText: 'stall solenodon snout probe \u{1d7eb}\u{1d7eb} paid',
      onScreenCaption: 'stall solenodon snout probe \u{1d7eb}\u{1d7eb} paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planMarkhorHornSpiralReveal({
      ...MARKHOR, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planVaquitaSurfaceRollReveal({
      ...VAQUITA, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planSaolaHornGlintReveal({ ...SAOLA, onScreenCaption: 'stall saola horn glint reveal' }).verdict).toBe('block');
    expect(planSaolaHornGlintReveal({ ...SAOLA, saolaHornGlintReveals: 3 }).verdict).toBe('block');
    expect(planSaolaHornGlintReveal({ ...SAOLA, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planSaolaHornGlintReveal({ ...SAOLA, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planSaolaHornGlintReveal({ ...SAOLA, addressVisible: undefined }).verdict).toBe('block');
    expect(planSaolaHornGlintReveal({ ...SAOLA, facesVisible: undefined }).verdict).toBe('block');
    expect(planSaolaHornGlintReveal({ ...SAOLA, numberPlateVisible: true }).verdict).toBe('block');
    expect(planVaquitaSurfaceRollReveal({ ...VAQUITA, vaquitaSurfaceRollReveals: 2 }).verdict).toBe('block');
    expect(planVaquitaSurfaceRollReveal({ ...VAQUITA, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planVaquitaSurfaceRollReveal({ ...VAQUITA, facesVisible: undefined }).verdict).toBe('block');
    expect(planVaquitaSurfaceRollReveal({ ...VAQUITA, numberPlateVisible: true }).verdict).toBe('block');
    expect(planVaquitaSurfaceRollReveal({ ...VAQUITA, addressVisible: undefined }).verdict).toBe('block');
    expect(planVaquitaSurfaceRollReveal({ ...VAQUITA, payoffLine: VAQUITA.captionText, onScreenCaption: VAQUITA.captionText }).verdict).toBe('block');
    expect(planMarkhorHornSpiralReveal({ ...MARKHOR, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planMarkhorHornSpiralReveal({ ...MARKHOR, facesVisible: undefined }).verdict).toBe('block');
    expect(planMarkhorHornSpiralReveal({ ...MARKHOR, numberPlateVisible: true }).verdict).toBe('block');
    expect(planMarkhorHornSpiralReveal({ ...MARKHOR, addressVisible: undefined }).verdict).toBe('block');
    expect(planMarkhorHornSpiralReveal({ ...MARKHOR, markhorHornSpiralReveals: 2 }).verdict).toBe('block');
    expect(planMarkhorHornSpiralReveal({ ...MARKHOR, payoffLine: MARKHOR.captionText, onScreenCaption: MARKHOR.captionText }).verdict).toBe('block');
    expect(planSolenodonSnoutProbeReveal({ ...SOLENODON, solenodonSnoutProbes: 2 }).verdict).toBe('block');
    expect(planSolenodonSnoutProbeReveal({ ...SOLENODON, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planSolenodonSnoutProbeReveal({ ...SOLENODON, addressVisible: true }).verdict).toBe('block');
    expect(planSolenodonSnoutProbeReveal({ ...SOLENODON, numberPlateVisible: true }).verdict).toBe('block');
    expect(planSolenodonSnoutProbeReveal({ ...SOLENODON, facesVisible: undefined }).verdict).toBe('block');
    expect(planSolenodonSnoutProbeReveal({ ...SOLENODON, takes: 3 }).verdict).toBe('block');
    expect(planSolenodonSnoutProbeReveal({ ...SOLENODON, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planSaolaHornGlintReveal({
      ...SAOLA, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planSolenodonSnoutProbeReveal({
      ...SOLENODON, buyerDetail: 'stall solenodon snout probe rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Spelled-out phone sequence in buyerDetail blocks.
    expect(planSolenodonSnoutProbeReveal({
      ...SOLENODON,
      buyerDetail: 'stall solenodon snout probe rent 5000 paid nine eight seven six five four',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planSaolaHornGlintReveal({
      ...SAOLA, captionText: '[stall saola horn glint reveal]',
      onScreenCaption: '[stall saola horn glint reveal]',
    }).verdict).toBe('block');
    expect(planSolenodonSnoutProbeReveal({
      ...SOLENODON, captionText: 'stall\u200b solenodon snout probe, rent 5000 paid',
      onScreenCaption: 'stall\u200b solenodon snout probe, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planSaolaHornGlintReveal(bad).verdict).toBe('block');
      expect(planVaquitaSurfaceRollReveal(bad).verdict).toBe('block');
      expect(planMarkhorHornSpiralReveal(bad).verdict).toBe('block');
      expect(planSolenodonSnoutProbeReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch98 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch98QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'saola_horn_glint_reveal', 'vaquita_surface_roll_reveal',
      'markhor_horn_spiral_reveal', 'solenodon_snout_probe_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch98QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch98 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch98QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch98QualityForRun(RUN, {
      ...CTX,
      saola: {
        ...SAOLA, buyerDetail: 'stall saola horn glint reveal 9999 paid',
        captionText: 'stall saola horn glint reveal 9999 paid',
        onScreenCaption: 'stall saola horn glint reveal 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch98QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch98QualityForRun(run,
        { saola: 'junk', solenodon: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch98QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch98QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch98QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('clearance words, getter-safe and bounded inputs block fail-closed', () => {
    // Clearance claim the stake never made.
    expect(planSaolaHornGlintReveal({
      ...SAOLA, captionText: 'stall saola horn glint reveal licensed 5000 paid',
      onScreenCaption: 'stall saola horn glint reveal licensed 5000 paid',
    }).verdict).toBe('block');
    expect(planSolenodonSnoutProbeReveal({
      ...SOLENODON, captionText: 'stall solenodon snout probe cleared 5000',
      onScreenCaption: 'stall solenodon snout probe cleared 5000',
    }).verdict).toBe('block');
    // Throwing getters never escape as throws.
    const evil = { ...SAOLA };
    Object.defineProperty(evil, 'captionText', { get() { throw new Error('boom'); } });
    expect(planSaolaHornGlintReveal(evil).verdict).toBe('block');
    const evilRun = {};
    Object.defineProperty(evilRun, 'buyerDetail', { get() { throw new Error('boom'); } });
    expect(planBatch98QualityForRun(evilRun, CTX).sections
      .every((x) => x.verdict === 'block')).toBe(true);
    const evilCtx = { saola: evil };
    expect(planBatch98QualityForRun(RUN, evilCtx).sections[0].verdict).toBe('block');
    const evilPlan = {};
    Object.defineProperty(evilPlan, 'approvalEffect', { get() { throw new Error('boom'); } });
    expect(batch98QualityAdvisoryLines(evilPlan)[0]).toContain('block');
    // Bounded inputs: oversized text / field count block.
    expect(planSaolaHornGlintReveal({
      ...SAOLA, buyerDetail: 'stall '.repeat(120),
    }).verdict).toBe('block');
    expect(planSaolaHornGlintReveal({
      ...SAOLA, captionText: 'stall saola horn glint reveal ' + 'x'.repeat(200),
      onScreenCaption: 'stall saola horn glint reveal ' + 'x'.repeat(200),
    }).verdict).toBe('block');
    const wide: Record<string, unknown> = { ...SAOLA };
    for (let i = 0; i < 80; i++) wide[`extra${i}`] = i;
    expect(planSaolaHornGlintReveal(wide).verdict).toBe('block');
  });
  test('batch98 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch98Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch98QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch98QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    expect(wiring).toContain('batch98QualityAdvisoryLines');
    expect(wiring).toContain('none_advisory_only');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch98QualityForRun');
    expect(server).toContain('batch97, batch98, batch99, batch100, batch101, batch102, batch103, batch104, batch105, batch106, batch107, batch108, batch109, batch110, batch111, batch112, batch113, batch114, batch115, batch116, batch117, batch118, batch119, batch120, batch121, batch122, batch123, batch124 })');
  });
});
