// Batch 74 — four batch73 hunt options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// Coordinator wires the additive batch74 quality-plan field into
// server.ts separately; this file does not assert that wiring yet.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH74_QUALITY_SPECS,
  planGranaryChutePourReveal,
  planCanalLockGateReveal,
  planObservatoryDomeOpenReveal,
  planTidepoolStarfishReveal,
} from './batch74Options';
import {
  batch74QualityAdvisoryLines,
  planBatch74QualityForRun,
} from './batch74QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const CANAL = {
  buyerDetail: STAKE,
  captionText: 'stall canal, rent 5000 paid',
  onScreenCaption: 'stall canal, rent 5000 paid',
  canalLockGateOpens: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, canalSource: 'creator_owned',
};
const OBSERVATORY = {
  buyerDetail: STAKE,
  captionText: 'stall observatory dome opening',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  observatoryDomeOpens: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, observatorySource: 'creator_owned',
};
const TIDEPOOL = {
  buyerDetail: STAKE,
  captionText: 'stall tidepool starfish showing',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  tidepoolStarfishReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, tidepoolSource: 'creator_owned',
};
const GRANARY = {
  buyerDetail: STAKE,
  captionText: 'stall granary chute, rent 5000 paid',
  onScreenCaption: 'stall granary chute, rent 5000 paid',
  granaryChutePours: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, granarySource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  canal: CANAL, observatory: OBSERVATORY, tidepool: TIDEPOOL, granary: GRANARY,
};

describe('batch74 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH74_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'canal-lock-gate-reveal', 'observatory-dome-open-reveal',
      'tidepool-starfish-reveal', 'granary-chute-pour-reveal',
    ]);
    for (const s of BATCH74_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch74 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planCanalLockGateReveal(CANAL);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall canal, rent 5000 paid');
    const b = planObservatoryDomeOpenReveal(OBSERVATORY);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall observatory dome opening');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['stt', 'critique']);
    const c = planTidepoolStarfishReveal(TIDEPOOL);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall tidepool starfish showing');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planGranaryChutePourReveal(GRANARY);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall granary chute, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planCanalLockGateReveal({ ...CANAL, canalSource: 'stock' }).verdict)
      .toBe('block');
    const r = planGranaryChutePourReveal({
      ...GRANARY, granarySource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planObservatoryDomeOpenReveal({
      ...OBSERVATORY, observatorySource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planTidepoolStarfishReveal({ ...TIDEPOOL, tidepoolSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch74 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planCanalLockGateReveal({ ...CANAL, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planCanalLockGateReveal({
      ...CANAL, captionText: 'stall canal 9999 paid',
      onScreenCaption: 'stall canal 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planObservatoryDomeOpenReveal({
      ...OBSERVATORY, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planGranaryChutePourReveal({
      ...GRANARY, captionText: 'stall granary chute ９９９９ paid',
      onScreenCaption: 'stall granary chute ９９９９ paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planTidepoolStarfishReveal({
      ...TIDEPOOL, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planObservatoryDomeOpenReveal({
      ...OBSERVATORY, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planCanalLockGateReveal({ ...CANAL, onScreenCaption: 'stall canal' }).verdict).toBe('block');
    expect(planCanalLockGateReveal({ ...CANAL, canalLockGateOpens: 3 }).verdict).toBe('block');
    expect(planCanalLockGateReveal({ ...CANAL, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planCanalLockGateReveal({ ...CANAL, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planCanalLockGateReveal({ ...CANAL, addressVisible: undefined }).verdict).toBe('block');
    expect(planCanalLockGateReveal({ ...CANAL, facesVisible: undefined }).verdict).toBe('block');
    expect(planCanalLockGateReveal({ ...CANAL, numberPlateVisible: true }).verdict).toBe('block');
    expect(planObservatoryDomeOpenReveal({ ...OBSERVATORY, observatoryDomeOpens: 2 }).verdict).toBe('block');
    expect(planObservatoryDomeOpenReveal({ ...OBSERVATORY, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planObservatoryDomeOpenReveal({ ...OBSERVATORY, facesVisible: undefined }).verdict).toBe('block');
    expect(planObservatoryDomeOpenReveal({ ...OBSERVATORY, numberPlateVisible: true }).verdict).toBe('block');
    expect(planObservatoryDomeOpenReveal({ ...OBSERVATORY, addressVisible: undefined }).verdict).toBe('block');
    expect(planObservatoryDomeOpenReveal({ ...OBSERVATORY, payoffLine: OBSERVATORY.captionText, onScreenCaption: OBSERVATORY.captionText }).verdict).toBe('block');
    expect(planTidepoolStarfishReveal({ ...TIDEPOOL, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planTidepoolStarfishReveal({ ...TIDEPOOL, facesVisible: undefined }).verdict).toBe('block');
    expect(planTidepoolStarfishReveal({ ...TIDEPOOL, numberPlateVisible: true }).verdict).toBe('block');
    expect(planTidepoolStarfishReveal({ ...TIDEPOOL, addressVisible: undefined }).verdict).toBe('block');
    expect(planTidepoolStarfishReveal({ ...TIDEPOOL, tidepoolStarfishReveals: 2 }).verdict).toBe('block');
    expect(planTidepoolStarfishReveal({ ...TIDEPOOL, payoffLine: TIDEPOOL.captionText, onScreenCaption: TIDEPOOL.captionText }).verdict).toBe('block');
    expect(planGranaryChutePourReveal({ ...GRANARY, granaryChutePours: 2 }).verdict).toBe('block');
    expect(planGranaryChutePourReveal({ ...GRANARY, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planGranaryChutePourReveal({ ...GRANARY, addressVisible: true }).verdict).toBe('block');
    expect(planGranaryChutePourReveal({ ...GRANARY, numberPlateVisible: true }).verdict).toBe('block');
    expect(planGranaryChutePourReveal({ ...GRANARY, facesVisible: undefined }).verdict).toBe('block');
    expect(planGranaryChutePourReveal({ ...GRANARY, takes: 3 }).verdict).toBe('block');
    expect(planGranaryChutePourReveal({ ...GRANARY, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planCanalLockGateReveal({
      ...CANAL, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planGranaryChutePourReveal({
      ...GRANARY, buyerDetail: 'stall granary chute rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planCanalLockGateReveal({
      ...CANAL, captionText: '[stall canal]',
      onScreenCaption: '[stall canal]',
    }).verdict).toBe('block');
    expect(planGranaryChutePourReveal({
      ...GRANARY, captionText: 'stall\u200b granary chute, rent 5000 paid',
      onScreenCaption: 'stall\u200b granary chute, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planCanalLockGateReveal(bad).verdict).toBe('block');
      expect(planObservatoryDomeOpenReveal(bad).verdict).toBe('block');
      expect(planTidepoolStarfishReveal(bad).verdict).toBe('block');
      expect(planGranaryChutePourReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch74 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch74QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'canal_lock_gate_reveal', 'observatory_dome_open_reveal',
      'tidepool_starfish_reveal', 'granary_chute_pour_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch74QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch74 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch74QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch74QualityForRun(RUN, {
      ...CTX,
      canal: {
        ...CANAL, buyerDetail: 'stall canal 9999 paid',
        captionText: 'stall canal 9999 paid',
        onScreenCaption: 'stall canal 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch74QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch74QualityForRun(run,
        { canal: 'junk', granary: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch74QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch74QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch74QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('clearance words, getter-safe and bounded inputs block fail-closed', () => {
    // Clearance claim the stake never made.
    expect(planCanalLockGateReveal({
      ...CANAL, captionText: 'stall canal licensed 5000 paid',
      onScreenCaption: 'stall canal licensed 5000 paid',
    }).verdict).toBe('block');
    expect(planGranaryChutePourReveal({
      ...GRANARY, captionText: 'stall granary chute cleared 5000',
      onScreenCaption: 'stall granary chute cleared 5000',
    }).verdict).toBe('block');
    // Throwing getters never escape as throws.
    const evil = { ...CANAL };
    Object.defineProperty(evil, 'captionText', { get() { throw new Error('boom'); } });
    expect(planCanalLockGateReveal(evil).verdict).toBe('block');
    const evilRun = {};
    Object.defineProperty(evilRun, 'buyerDetail', { get() { throw new Error('boom'); } });
    expect(planBatch74QualityForRun(evilRun, CTX).sections
      .every((x) => x.verdict === 'block')).toBe(true);
    const evilCtx = { canal: evil };
    expect(planBatch74QualityForRun(RUN, evilCtx).sections[0].verdict).toBe('block');
    const evilPlan = {};
    Object.defineProperty(evilPlan, 'approvalEffect', { get() { throw new Error('boom'); } });
    expect(batch74QualityAdvisoryLines(evilPlan)[0]).toContain('block');
    // Bounded inputs: oversized text / field count block.
    expect(planCanalLockGateReveal({
      ...CANAL, buyerDetail: 'stall '.repeat(120),
    }).verdict).toBe('block');
    expect(planCanalLockGateReveal({
      ...CANAL, captionText: 'stall canal ' + 'x'.repeat(200),
      onScreenCaption: 'stall canal ' + 'x'.repeat(200),
    }).verdict).toBe('block');
    const wide: Record<string, unknown> = { ...CANAL };
    for (let i = 0; i < 80; i++) wide[`extra${i}`] = i;
    expect(planCanalLockGateReveal(wide).verdict).toBe('block');
  });
  test('batch74 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch74Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch74QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch74QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    expect(wiring).toContain('batch74QualityAdvisoryLines');
    expect(wiring).toContain('none_advisory_only');
  });
});
