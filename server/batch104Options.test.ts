// Batch 104 — four quality options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// Wired additively into server.ts quality-plan (batch104 field);
// wiring assertions below cover the advisory adapter + server pin.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH104_QUALITY_SPECS,
  planGerenukNeckStretchReveal,
  planOnagerEarFlickReveal,
  planPuduForestStepReveal,
  planSerowCliffStepReveal,
} from './batch104Options';
import {
  batch104QualityAdvisoryLines,
  planBatch104QualityForRun,
} from './batch104QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const ONAGER = {
  buyerDetail: STAKE,
  captionText: 'stall onager ear flick reveal, rent 5000 paid',
  onScreenCaption: 'stall onager ear flick reveal, rent 5000 paid',
  onagerEarFlickReveals: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, onagerSource: 'creator_owned',
};
const PUDU = {
  buyerDetail: STAKE,
  captionText: 'stall pudu forest step showing',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  puduForestStepReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, puduSource: 'creator_owned',
};
const SEROW = {
  buyerDetail: STAKE,
  captionText: 'stall serow cliff step showing',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  serowCliffStepReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, serowSource: 'creator_owned',
};
const GERENUK = {
  buyerDetail: STAKE,
  captionText: 'stall gerenuk neck stretch, rent 5000 paid',
  onScreenCaption: 'stall gerenuk neck stretch, rent 5000 paid',
  gerenukNeckStretchReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, gerenukSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  onager: ONAGER, pudu: PUDU, serow: SEROW, gerenuk: GERENUK,
};

describe('batch104 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH104_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'onager-ear-flick-reveal', 'pudu-forest-step-reveal',
      'serow-cliff-step-reveal', 'gerenuk-neck-stretch-reveal',
    ]);
    expect(BATCH104_QUALITY_SPECS.map((s) => s.driver)).toEqual([
      'hook/creator material', 'retention/sound-off',
      'hook/saveability', 'originality/retention',
    ]);
    expect(BATCH104_QUALITY_SPECS.map((s) => s.liveQuotaLanes)).toEqual([
      ['critique'], ['generation', 'critique'], ['critique'], ['critique'],
    ]);
    for (const s of BATCH104_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch104 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planOnagerEarFlickReveal(ONAGER);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall onager ear flick reveal, rent 5000 paid');
    const b = planPuduForestStepReveal(PUDU);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall pudu forest step showing');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['generation', 'critique']);
    const c = planSerowCliffStepReveal(SEROW);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall serow cliff step showing');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planGerenukNeckStretchReveal(GERENUK);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall gerenuk neck stretch, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planOnagerEarFlickReveal({ ...ONAGER, onagerSource: 'stock' }).verdict)
      .toBe('block');
    const r = planGerenukNeckStretchReveal({
      ...GERENUK, gerenukSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planPuduForestStepReveal({
      ...PUDU, puduSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planSerowCliffStepReveal({ ...SEROW, serowSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch104 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planOnagerEarFlickReveal({ ...ONAGER, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planOnagerEarFlickReveal({
      ...ONAGER, captionText: 'stall onager ear flick reveal 9999 paid',
      onScreenCaption: 'stall onager ear flick reveal 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planPuduForestStepReveal({
      ...PUDU, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planGerenukNeckStretchReveal({
      ...GERENUK, captionText: 'stall gerenuk neck stretch ９９９９ paid',
      onScreenCaption: 'stall gerenuk neck stretch ９９９９ paid',
    }).verdict).toBe('block');
    // Osmanya + mathematical-bold figures not in buyerDetail.
    expect(planPuduForestStepReveal({
      ...PUDU, payoffLine: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
      onScreenCaption: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
    }).verdict).toBe('block');
    expect(planGerenukNeckStretchReveal({
      ...GERENUK, captionText: 'stall gerenuk neck stretch \u{1d7eb}\u{1d7eb} paid',
      onScreenCaption: 'stall gerenuk neck stretch \u{1d7eb}\u{1d7eb} paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planSerowCliffStepReveal({
      ...SEROW, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planPuduForestStepReveal({
      ...PUDU, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planOnagerEarFlickReveal({ ...ONAGER, onScreenCaption: 'stall onager ear flick reveal' }).verdict).toBe('block');
    expect(planOnagerEarFlickReveal({ ...ONAGER, onagerEarFlickReveals: 3 }).verdict).toBe('block');
    expect(planOnagerEarFlickReveal({ ...ONAGER, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planOnagerEarFlickReveal({ ...ONAGER, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planOnagerEarFlickReveal({ ...ONAGER, addressVisible: undefined }).verdict).toBe('block');
    expect(planOnagerEarFlickReveal({ ...ONAGER, facesVisible: undefined }).verdict).toBe('block');
    expect(planOnagerEarFlickReveal({ ...ONAGER, numberPlateVisible: true }).verdict).toBe('block');
    expect(planPuduForestStepReveal({ ...PUDU, puduForestStepReveals: 2 }).verdict).toBe('block');
    expect(planPuduForestStepReveal({ ...PUDU, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planPuduForestStepReveal({ ...PUDU, facesVisible: undefined }).verdict).toBe('block');
    expect(planPuduForestStepReveal({ ...PUDU, numberPlateVisible: true }).verdict).toBe('block');
    expect(planPuduForestStepReveal({ ...PUDU, addressVisible: undefined }).verdict).toBe('block');
    expect(planPuduForestStepReveal({ ...PUDU, payoffLine: PUDU.captionText, onScreenCaption: PUDU.captionText }).verdict).toBe('block');
    expect(planSerowCliffStepReveal({ ...SEROW, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planSerowCliffStepReveal({ ...SEROW, facesVisible: undefined }).verdict).toBe('block');
    expect(planSerowCliffStepReveal({ ...SEROW, numberPlateVisible: true }).verdict).toBe('block');
    expect(planSerowCliffStepReveal({ ...SEROW, addressVisible: undefined }).verdict).toBe('block');
    expect(planSerowCliffStepReveal({ ...SEROW, serowCliffStepReveals: 2 }).verdict).toBe('block');
    expect(planSerowCliffStepReveal({ ...SEROW, payoffLine: SEROW.captionText, onScreenCaption: SEROW.captionText }).verdict).toBe('block');
    expect(planGerenukNeckStretchReveal({ ...GERENUK, gerenukNeckStretchReveals: 2 }).verdict).toBe('block');
    expect(planGerenukNeckStretchReveal({ ...GERENUK, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planGerenukNeckStretchReveal({ ...GERENUK, addressVisible: true }).verdict).toBe('block');
    expect(planGerenukNeckStretchReveal({ ...GERENUK, numberPlateVisible: true }).verdict).toBe('block');
    expect(planGerenukNeckStretchReveal({ ...GERENUK, facesVisible: undefined }).verdict).toBe('block');
    expect(planGerenukNeckStretchReveal({ ...GERENUK, takes: 3 }).verdict).toBe('block');
    expect(planGerenukNeckStretchReveal({ ...GERENUK, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planOnagerEarFlickReveal({
      ...ONAGER, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planGerenukNeckStretchReveal({
      ...GERENUK, buyerDetail: 'stall gerenuk neck stretch rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Spelled-out phone sequence in buyerDetail blocks.
    expect(planGerenukNeckStretchReveal({
      ...GERENUK,
      buyerDetail: 'stall gerenuk neck stretch rent 5000 paid nine eight seven six five four',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planOnagerEarFlickReveal({
      ...ONAGER, captionText: '[stall onager ear flick reveal]',
      onScreenCaption: '[stall onager ear flick reveal]',
    }).verdict).toBe('block');
    expect(planGerenukNeckStretchReveal({
      ...GERENUK, captionText: 'stall\u200b gerenuk neck stretch, rent 5000 paid',
      onScreenCaption: 'stall\u200b gerenuk neck stretch, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planOnagerEarFlickReveal(bad).verdict).toBe('block');
      expect(planPuduForestStepReveal(bad).verdict).toBe('block');
      expect(planSerowCliffStepReveal(bad).verdict).toBe('block');
      expect(planGerenukNeckStretchReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch104 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch104QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'onager_ear_flick_reveal', 'pudu_forest_step_reveal',
      'serow_cliff_step_reveal', 'gerenuk_neck_stretch_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch104QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch104 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch104QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch104QualityForRun(RUN, {
      ...CTX,
      onager: {
        ...ONAGER, buyerDetail: 'stall onager ear flick reveal 9999 paid',
        captionText: 'stall onager ear flick reveal 9999 paid',
        onScreenCaption: 'stall onager ear flick reveal 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch104QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch104QualityForRun(run,
        { onager: 'junk', gerenuk: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch104QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch104QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch104QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('clearance words, getter-safe and bounded inputs block fail-closed', () => {
    // Clearance claim the stake never made.
    expect(planOnagerEarFlickReveal({
      ...ONAGER, captionText: 'stall onager ear flick reveal licensed 5000 paid',
      onScreenCaption: 'stall onager ear flick reveal licensed 5000 paid',
    }).verdict).toBe('block');
    expect(planGerenukNeckStretchReveal({
      ...GERENUK, captionText: 'stall gerenuk neck stretch cleared 5000',
      onScreenCaption: 'stall gerenuk neck stretch cleared 5000',
    }).verdict).toBe('block');
    // Throwing getters never escape as throws.
    const evil = { ...ONAGER };
    Object.defineProperty(evil, 'captionText', { get() { throw new Error('boom'); } });
    expect(planOnagerEarFlickReveal(evil).verdict).toBe('block');
    const evilRun = {};
    Object.defineProperty(evilRun, 'buyerDetail', { get() { throw new Error('boom'); } });
    expect(planBatch104QualityForRun(evilRun, CTX).sections
      .every((x) => x.verdict === 'block')).toBe(true);
    const evilCtx = { onager: evil };
    expect(planBatch104QualityForRun(RUN, evilCtx).sections[0].verdict).toBe('block');
    const evilPlan = {};
    Object.defineProperty(evilPlan, 'approvalEffect', { get() { throw new Error('boom'); } });
    expect(batch104QualityAdvisoryLines(evilPlan)[0]).toContain('block');
    // Bounded inputs: oversized text / field count block.
    expect(planOnagerEarFlickReveal({
      ...ONAGER, buyerDetail: 'stall '.repeat(120),
    }).verdict).toBe('block');
    expect(planOnagerEarFlickReveal({
      ...ONAGER, captionText: 'stall onager ear flick reveal ' + 'x'.repeat(200),
      onScreenCaption: 'stall onager ear flick reveal ' + 'x'.repeat(200),
    }).verdict).toBe('block');
    const wide: Record<string, unknown> = { ...ONAGER };
    for (let i = 0; i < 80; i++) wide[`extra${i}`] = i;
    expect(planOnagerEarFlickReveal(wide).verdict).toBe('block');
  });
  test('batch104 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch104Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch104QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch104QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    expect(wiring).toContain('batch104QualityAdvisoryLines');
    expect(wiring).toContain('none_advisory_only');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch104QualityForRun');
    expect(server).toContain('batch103, batch104, batch105, batch106, batch107, batch108, batch109, batch110, batch111, batch112, batch113, batch114, batch115, batch116, batch117, batch118, batch119, batch120, batch121, batch122, batch123, batch124 })');
  });
});
