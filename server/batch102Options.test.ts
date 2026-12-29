// Batch 102 — four quality options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// Wired additively into server.ts quality-plan (batch102 field);
// wiring assertions below cover the advisory adapter + server pin.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH102_QUALITY_SPECS,
  planCacomixtleRingtailCurlReveal,
  planMargayTailBalanceReveal,
  planTamanduaClawHookReveal,
  planOlmGillWaveReveal,
} from './batch102Options';
import {
  batch102QualityAdvisoryLines,
  planBatch102QualityForRun,
} from './batch102QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const MARGAY = {
  buyerDetail: STAKE,
  captionText: 'stall margay tail balance reveal, rent 5000 paid',
  onScreenCaption: 'stall margay tail balance reveal, rent 5000 paid',
  margayTailBalanceReveals: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, margaySource: 'creator_owned',
};
const TAMANDUA = {
  buyerDetail: STAKE,
  captionText: 'stall tamandua claw hook showing',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  tamanduaClawHookReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, tamanduaSource: 'creator_owned',
};
const OLM = {
  buyerDetail: STAKE,
  captionText: 'stall olm gill wave showing',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  olmGillWaveReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, olmSource: 'creator_owned',
};
const CACOMIXTLE = {
  buyerDetail: STAKE,
  captionText: 'stall cacomixtle ringtail curl, rent 5000 paid',
  onScreenCaption: 'stall cacomixtle ringtail curl, rent 5000 paid',
  cacomixtleRingtailCurlReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, cacomixtleSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  margay: MARGAY, tamandua: TAMANDUA, olm: OLM, cacomixtle: CACOMIXTLE,
};

describe('batch102 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH102_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'margay-tail-balance-reveal', 'tamandua-claw-hook-reveal',
      'olm-gill-wave-reveal', 'cacomixtle-ringtail-curl-reveal',
    ]);
    expect(BATCH102_QUALITY_SPECS.map((s) => s.driver)).toEqual([
      'hook/creator material', 'retention/sound-off',
      'hook/saveability', 'originality/retention',
    ]);
    expect(BATCH102_QUALITY_SPECS.map((s) => s.liveQuotaLanes)).toEqual([
      ['critique'], ['generation', 'critique'], ['critique'], ['critique'],
    ]);
    for (const s of BATCH102_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch102 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planMargayTailBalanceReveal(MARGAY);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall margay tail balance reveal, rent 5000 paid');
    const b = planTamanduaClawHookReveal(TAMANDUA);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall tamandua claw hook showing');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['generation', 'critique']);
    const c = planOlmGillWaveReveal(OLM);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall olm gill wave showing');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planCacomixtleRingtailCurlReveal(CACOMIXTLE);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall cacomixtle ringtail curl, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planMargayTailBalanceReveal({ ...MARGAY, margaySource: 'stock' }).verdict)
      .toBe('block');
    const r = planCacomixtleRingtailCurlReveal({
      ...CACOMIXTLE, cacomixtleSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planTamanduaClawHookReveal({
      ...TAMANDUA, tamanduaSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planOlmGillWaveReveal({ ...OLM, olmSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch102 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planMargayTailBalanceReveal({ ...MARGAY, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planMargayTailBalanceReveal({
      ...MARGAY, captionText: 'stall margay tail balance reveal 9999 paid',
      onScreenCaption: 'stall margay tail balance reveal 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planTamanduaClawHookReveal({
      ...TAMANDUA, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planCacomixtleRingtailCurlReveal({
      ...CACOMIXTLE, captionText: 'stall cacomixtle ringtail curl ９９９９ paid',
      onScreenCaption: 'stall cacomixtle ringtail curl ９９９９ paid',
    }).verdict).toBe('block');
    // Osmanya + mathematical-bold figures not in buyerDetail.
    expect(planTamanduaClawHookReveal({
      ...TAMANDUA, payoffLine: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
      onScreenCaption: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
    }).verdict).toBe('block');
    expect(planCacomixtleRingtailCurlReveal({
      ...CACOMIXTLE, captionText: 'stall cacomixtle ringtail curl \u{1d7eb}\u{1d7eb} paid',
      onScreenCaption: 'stall cacomixtle ringtail curl \u{1d7eb}\u{1d7eb} paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planOlmGillWaveReveal({
      ...OLM, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planTamanduaClawHookReveal({
      ...TAMANDUA, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planMargayTailBalanceReveal({ ...MARGAY, onScreenCaption: 'stall margay tail balance reveal' }).verdict).toBe('block');
    expect(planMargayTailBalanceReveal({ ...MARGAY, margayTailBalanceReveals: 3 }).verdict).toBe('block');
    expect(planMargayTailBalanceReveal({ ...MARGAY, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planMargayTailBalanceReveal({ ...MARGAY, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planMargayTailBalanceReveal({ ...MARGAY, addressVisible: undefined }).verdict).toBe('block');
    expect(planMargayTailBalanceReveal({ ...MARGAY, facesVisible: undefined }).verdict).toBe('block');
    expect(planMargayTailBalanceReveal({ ...MARGAY, numberPlateVisible: true }).verdict).toBe('block');
    expect(planTamanduaClawHookReveal({ ...TAMANDUA, tamanduaClawHookReveals: 2 }).verdict).toBe('block');
    expect(planTamanduaClawHookReveal({ ...TAMANDUA, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planTamanduaClawHookReveal({ ...TAMANDUA, facesVisible: undefined }).verdict).toBe('block');
    expect(planTamanduaClawHookReveal({ ...TAMANDUA, numberPlateVisible: true }).verdict).toBe('block');
    expect(planTamanduaClawHookReveal({ ...TAMANDUA, addressVisible: undefined }).verdict).toBe('block');
    expect(planTamanduaClawHookReveal({ ...TAMANDUA, payoffLine: TAMANDUA.captionText, onScreenCaption: TAMANDUA.captionText }).verdict).toBe('block');
    expect(planOlmGillWaveReveal({ ...OLM, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planOlmGillWaveReveal({ ...OLM, facesVisible: undefined }).verdict).toBe('block');
    expect(planOlmGillWaveReveal({ ...OLM, numberPlateVisible: true }).verdict).toBe('block');
    expect(planOlmGillWaveReveal({ ...OLM, addressVisible: undefined }).verdict).toBe('block');
    expect(planOlmGillWaveReveal({ ...OLM, olmGillWaveReveals: 2 }).verdict).toBe('block');
    expect(planOlmGillWaveReveal({ ...OLM, payoffLine: OLM.captionText, onScreenCaption: OLM.captionText }).verdict).toBe('block');
    expect(planCacomixtleRingtailCurlReveal({ ...CACOMIXTLE, cacomixtleRingtailCurlReveals: 2 }).verdict).toBe('block');
    expect(planCacomixtleRingtailCurlReveal({ ...CACOMIXTLE, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planCacomixtleRingtailCurlReveal({ ...CACOMIXTLE, addressVisible: true }).verdict).toBe('block');
    expect(planCacomixtleRingtailCurlReveal({ ...CACOMIXTLE, numberPlateVisible: true }).verdict).toBe('block');
    expect(planCacomixtleRingtailCurlReveal({ ...CACOMIXTLE, facesVisible: undefined }).verdict).toBe('block');
    expect(planCacomixtleRingtailCurlReveal({ ...CACOMIXTLE, takes: 3 }).verdict).toBe('block');
    expect(planCacomixtleRingtailCurlReveal({ ...CACOMIXTLE, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planMargayTailBalanceReveal({
      ...MARGAY, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planCacomixtleRingtailCurlReveal({
      ...CACOMIXTLE, buyerDetail: 'stall cacomixtle ringtail curl rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Spelled-out phone sequence in buyerDetail blocks.
    expect(planCacomixtleRingtailCurlReveal({
      ...CACOMIXTLE,
      buyerDetail: 'stall cacomixtle ringtail curl rent 5000 paid nine eight seven six five four',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planMargayTailBalanceReveal({
      ...MARGAY, captionText: '[stall margay tail balance reveal]',
      onScreenCaption: '[stall margay tail balance reveal]',
    }).verdict).toBe('block');
    expect(planCacomixtleRingtailCurlReveal({
      ...CACOMIXTLE, captionText: 'stall\u200b cacomixtle ringtail curl, rent 5000 paid',
      onScreenCaption: 'stall\u200b cacomixtle ringtail curl, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planMargayTailBalanceReveal(bad).verdict).toBe('block');
      expect(planTamanduaClawHookReveal(bad).verdict).toBe('block');
      expect(planOlmGillWaveReveal(bad).verdict).toBe('block');
      expect(planCacomixtleRingtailCurlReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch102 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch102QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'margay_tail_balance_reveal', 'tamandua_claw_hook_reveal',
      'olm_gill_wave_reveal', 'cacomixtle_ringtail_curl_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch102QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch102 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch102QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch102QualityForRun(RUN, {
      ...CTX,
      margay: {
        ...MARGAY, buyerDetail: 'stall margay tail balance reveal 9999 paid',
        captionText: 'stall margay tail balance reveal 9999 paid',
        onScreenCaption: 'stall margay tail balance reveal 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch102QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch102QualityForRun(run,
        { margay: 'junk', cacomixtle: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch102QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch102QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch102QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('clearance words, getter-safe and bounded inputs block fail-closed', () => {
    // Clearance claim the stake never made.
    expect(planMargayTailBalanceReveal({
      ...MARGAY, captionText: 'stall margay tail balance reveal licensed 5000 paid',
      onScreenCaption: 'stall margay tail balance reveal licensed 5000 paid',
    }).verdict).toBe('block');
    expect(planCacomixtleRingtailCurlReveal({
      ...CACOMIXTLE, captionText: 'stall cacomixtle ringtail curl cleared 5000',
      onScreenCaption: 'stall cacomixtle ringtail curl cleared 5000',
    }).verdict).toBe('block');
    // Throwing getters never escape as throws.
    const evil = { ...MARGAY };
    Object.defineProperty(evil, 'captionText', { get() { throw new Error('boom'); } });
    expect(planMargayTailBalanceReveal(evil).verdict).toBe('block');
    const evilRun = {};
    Object.defineProperty(evilRun, 'buyerDetail', { get() { throw new Error('boom'); } });
    expect(planBatch102QualityForRun(evilRun, CTX).sections
      .every((x) => x.verdict === 'block')).toBe(true);
    const evilCtx = { margay: evil };
    expect(planBatch102QualityForRun(RUN, evilCtx).sections[0].verdict).toBe('block');
    const evilPlan = {};
    Object.defineProperty(evilPlan, 'approvalEffect', { get() { throw new Error('boom'); } });
    expect(batch102QualityAdvisoryLines(evilPlan)[0]).toContain('block');
    // Bounded inputs: oversized text / field count block.
    expect(planMargayTailBalanceReveal({
      ...MARGAY, buyerDetail: 'stall '.repeat(120),
    }).verdict).toBe('block');
    expect(planMargayTailBalanceReveal({
      ...MARGAY, captionText: 'stall margay tail balance reveal ' + 'x'.repeat(200),
      onScreenCaption: 'stall margay tail balance reveal ' + 'x'.repeat(200),
    }).verdict).toBe('block');
    const wide: Record<string, unknown> = { ...MARGAY };
    for (let i = 0; i < 80; i++) wide[`extra${i}`] = i;
    expect(planMargayTailBalanceReveal(wide).verdict).toBe('block');
  });
  test('batch102 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch102Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch102QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch102QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    expect(wiring).toContain('batch102QualityAdvisoryLines');
    expect(wiring).toContain('none_advisory_only');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch102QualityForRun');
    expect(server).toContain('batch101, batch102, batch103, batch104, batch105, batch106, batch107, batch108, batch109, batch110, batch111, batch112, batch113, batch114, batch115, batch116, batch117, batch118, batch119, batch120, batch121, batch122, batch123, batch124 })');
  });
});
