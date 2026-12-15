// Batch 107 — four quality options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// Wired additively into server.ts quality-plan (batch107 field);
// wiring assertions below cover the advisory adapter + server pin.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH107_QUALITY_SPECS,
  planKakapoNightBoomReveal,
  planMarkhorSpiralHornReveal,
  planSaolaStripeFaceReveal,
  planVaquitaDorsalRiseReveal,
} from './batch107Options';
import {
  batch107QualityAdvisoryLines,
  planBatch107QualityForRun,
} from './batch107QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const MARKHOR = {
  buyerDetail: STAKE,
  captionText: 'stall markhor spiral horn reveal, rent 5000 paid',
  onScreenCaption: 'stall markhor spiral horn reveal, rent 5000 paid',
  markhorSpiralHornReveals: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, markhorSource: 'creator_owned',
};
const SAOLA = {
  buyerDetail: STAKE,
  captionText: 'stall saola stripe face showing',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  saolaStripeFaceReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, saolaSource: 'creator_owned',
};
const VAQUITA = {
  buyerDetail: STAKE,
  captionText: 'stall vaquita dorsal rise showing',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  vaquitaDorsalRiseReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, vaquitaSource: 'creator_owned',
};
const KAKAPO = {
  buyerDetail: STAKE,
  captionText: 'stall kakapo night boom, rent 5000 paid',
  onScreenCaption: 'stall kakapo night boom, rent 5000 paid',
  kakapoNightBoomReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, kakapoSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  markhor: MARKHOR, saola: SAOLA, vaquita: VAQUITA, kakapo: KAKAPO,
};

describe('batch107 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH107_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'markhor-spiral-horn-reveal', 'saola-stripe-face-reveal',
      'vaquita-dorsal-rise-reveal', 'kakapo-night-boom-reveal',
    ]);
    expect(BATCH107_QUALITY_SPECS.map((s) => s.driver)).toEqual([
      'hook/creator material', 'retention/sound-off',
      'hook/saveability', 'originality/retention',
    ]);
    expect(BATCH107_QUALITY_SPECS.map((s) => s.liveQuotaLanes)).toEqual([
      ['critique'], ['generation', 'critique'], ['critique'], ['critique'],
    ]);
    for (const s of BATCH107_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch107 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planMarkhorSpiralHornReveal(MARKHOR);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall markhor spiral horn reveal, rent 5000 paid');
    const b = planSaolaStripeFaceReveal(SAOLA);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall saola stripe face showing');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['generation', 'critique']);
    const c = planVaquitaDorsalRiseReveal(VAQUITA);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall vaquita dorsal rise showing');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planKakapoNightBoomReveal(KAKAPO);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall kakapo night boom, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planMarkhorSpiralHornReveal({ ...MARKHOR, markhorSource: 'stock' }).verdict)
      .toBe('block');
    const r = planKakapoNightBoomReveal({
      ...KAKAPO, kakapoSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planSaolaStripeFaceReveal({
      ...SAOLA, saolaSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planVaquitaDorsalRiseReveal({ ...VAQUITA, vaquitaSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch107 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planMarkhorSpiralHornReveal({ ...MARKHOR, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planMarkhorSpiralHornReveal({
      ...MARKHOR, captionText: 'stall markhor spiral horn reveal 9999 paid',
      onScreenCaption: 'stall markhor spiral horn reveal 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planSaolaStripeFaceReveal({
      ...SAOLA, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planKakapoNightBoomReveal({
      ...KAKAPO, captionText: 'stall kakapo night boom ９９９９ paid',
      onScreenCaption: 'stall kakapo night boom ９９９９ paid',
    }).verdict).toBe('block');
    // Osmanya + mathematical-bold figures not in buyerDetail.
    expect(planSaolaStripeFaceReveal({
      ...SAOLA, payoffLine: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
      onScreenCaption: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
    }).verdict).toBe('block');
    expect(planKakapoNightBoomReveal({
      ...KAKAPO, captionText: 'stall kakapo night boom \u{1d7eb}\u{1d7eb} paid',
      onScreenCaption: 'stall kakapo night boom \u{1d7eb}\u{1d7eb} paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planVaquitaDorsalRiseReveal({
      ...VAQUITA, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planSaolaStripeFaceReveal({
      ...SAOLA, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planMarkhorSpiralHornReveal({ ...MARKHOR, onScreenCaption: 'stall markhor spiral horn reveal' }).verdict).toBe('block');
    expect(planMarkhorSpiralHornReveal({ ...MARKHOR, markhorSpiralHornReveals: 3 }).verdict).toBe('block');
    expect(planMarkhorSpiralHornReveal({ ...MARKHOR, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planMarkhorSpiralHornReveal({ ...MARKHOR, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planMarkhorSpiralHornReveal({ ...MARKHOR, addressVisible: undefined }).verdict).toBe('block');
    expect(planMarkhorSpiralHornReveal({ ...MARKHOR, facesVisible: undefined }).verdict).toBe('block');
    expect(planMarkhorSpiralHornReveal({ ...MARKHOR, numberPlateVisible: true }).verdict).toBe('block');
    expect(planSaolaStripeFaceReveal({ ...SAOLA, saolaStripeFaceReveals: 2 }).verdict).toBe('block');
    expect(planSaolaStripeFaceReveal({ ...SAOLA, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planSaolaStripeFaceReveal({ ...SAOLA, facesVisible: undefined }).verdict).toBe('block');
    expect(planSaolaStripeFaceReveal({ ...SAOLA, numberPlateVisible: true }).verdict).toBe('block');
    expect(planSaolaStripeFaceReveal({ ...SAOLA, addressVisible: undefined }).verdict).toBe('block');
    expect(planSaolaStripeFaceReveal({ ...SAOLA, payoffLine: SAOLA.captionText, onScreenCaption: SAOLA.captionText }).verdict).toBe('block');
    expect(planVaquitaDorsalRiseReveal({ ...VAQUITA, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planVaquitaDorsalRiseReveal({ ...VAQUITA, facesVisible: undefined }).verdict).toBe('block');
    expect(planVaquitaDorsalRiseReveal({ ...VAQUITA, numberPlateVisible: true }).verdict).toBe('block');
    expect(planVaquitaDorsalRiseReveal({ ...VAQUITA, addressVisible: undefined }).verdict).toBe('block');
    expect(planVaquitaDorsalRiseReveal({ ...VAQUITA, vaquitaDorsalRiseReveals: 2 }).verdict).toBe('block');
    expect(planVaquitaDorsalRiseReveal({ ...VAQUITA, payoffLine: VAQUITA.captionText, onScreenCaption: VAQUITA.captionText }).verdict).toBe('block');
    expect(planKakapoNightBoomReveal({ ...KAKAPO, kakapoNightBoomReveals: 2 }).verdict).toBe('block');
    expect(planKakapoNightBoomReveal({ ...KAKAPO, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planKakapoNightBoomReveal({ ...KAKAPO, addressVisible: true }).verdict).toBe('block');
    expect(planKakapoNightBoomReveal({ ...KAKAPO, numberPlateVisible: true }).verdict).toBe('block');
    expect(planKakapoNightBoomReveal({ ...KAKAPO, facesVisible: undefined }).verdict).toBe('block');
    expect(planKakapoNightBoomReveal({ ...KAKAPO, takes: 3 }).verdict).toBe('block');
    expect(planKakapoNightBoomReveal({ ...KAKAPO, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planMarkhorSpiralHornReveal({
      ...MARKHOR, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planKakapoNightBoomReveal({
      ...KAKAPO, buyerDetail: 'stall kakapo night boom rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Spelled-out phone sequence in buyerDetail blocks.
    expect(planKakapoNightBoomReveal({
      ...KAKAPO,
      buyerDetail: 'stall kakapo night boom rent 5000 paid nine eight seven six five four',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planMarkhorSpiralHornReveal({
      ...MARKHOR, captionText: '[stall markhor spiral horn reveal]',
      onScreenCaption: '[stall markhor spiral horn reveal]',
    }).verdict).toBe('block');
    expect(planKakapoNightBoomReveal({
      ...KAKAPO, captionText: 'stall\u200b kakapo night boom, rent 5000 paid',
      onScreenCaption: 'stall\u200b kakapo night boom, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planMarkhorSpiralHornReveal(bad).verdict).toBe('block');
      expect(planSaolaStripeFaceReveal(bad).verdict).toBe('block');
      expect(planVaquitaDorsalRiseReveal(bad).verdict).toBe('block');
      expect(planKakapoNightBoomReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch107 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch107QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'markhor_spiral_horn_reveal', 'saola_stripe_face_reveal',
      'vaquita_dorsal_rise_reveal', 'kakapo_night_boom_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch107QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch107 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch107QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch107QualityForRun(RUN, {
      ...CTX,
      markhor: {
        ...MARKHOR, buyerDetail: 'stall markhor spiral horn reveal 9999 paid',
        captionText: 'stall markhor spiral horn reveal 9999 paid',
        onScreenCaption: 'stall markhor spiral horn reveal 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch107QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch107QualityForRun(run,
        { markhor: 'junk', kakapo: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch107QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch107QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch107QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('clearance words, getter-safe and bounded inputs block fail-closed', () => {
    // Clearance claim the stake never made.
    expect(planMarkhorSpiralHornReveal({
      ...MARKHOR, captionText: 'stall markhor spiral horn reveal licensed 5000 paid',
      onScreenCaption: 'stall markhor spiral horn reveal licensed 5000 paid',
    }).verdict).toBe('block');
    expect(planKakapoNightBoomReveal({
      ...KAKAPO, captionText: 'stall kakapo night boom cleared 5000',
      onScreenCaption: 'stall kakapo night boom cleared 5000',
    }).verdict).toBe('block');
    // Throwing getters never escape as throws.
    const evil = { ...MARKHOR };
    Object.defineProperty(evil, 'captionText', { get() { throw new Error('boom'); } });
    expect(planMarkhorSpiralHornReveal(evil).verdict).toBe('block');
    const evilRun = {};
    Object.defineProperty(evilRun, 'buyerDetail', { get() { throw new Error('boom'); } });
    expect(planBatch107QualityForRun(evilRun, CTX).sections
      .every((x) => x.verdict === 'block')).toBe(true);
    const evilCtx = { markhor: evil };
    expect(planBatch107QualityForRun(RUN, evilCtx).sections[0].verdict).toBe('block');
    const evilPlan = {};
    Object.defineProperty(evilPlan, 'approvalEffect', { get() { throw new Error('boom'); } });
    expect(batch107QualityAdvisoryLines(evilPlan)[0]).toContain('block');
    // Bounded inputs: oversized text / field count block.
    expect(planMarkhorSpiralHornReveal({
      ...MARKHOR, buyerDetail: 'stall '.repeat(120),
    }).verdict).toBe('block');
    expect(planMarkhorSpiralHornReveal({
      ...MARKHOR, captionText: 'stall markhor spiral horn reveal ' + 'x'.repeat(200),
      onScreenCaption: 'stall markhor spiral horn reveal ' + 'x'.repeat(200),
    }).verdict).toBe('block');
    const wide: Record<string, unknown> = { ...MARKHOR };
    for (let i = 0; i < 80; i++) wide[`extra${i}`] = i;
    expect(planMarkhorSpiralHornReveal(wide).verdict).toBe('block');
  });
  test('batch107 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch107Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch107QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch107QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    expect(wiring).toContain('batch107QualityAdvisoryLines');
    expect(wiring).toContain('none_advisory_only');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch107QualityForRun');
    expect(server).toContain('batch106, batch107, batch108, batch109, batch110, batch111, batch112, batch113, batch114, batch115, batch116, batch117, batch118, batch119, batch120, batch121, batch122, batch123, batch124 })');
  });
});
