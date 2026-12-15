// Batch 43 — four batch42 hunt options built dry + quality-plan
// advisory wiring. Pure/dry only: no provider, network, ledger or
// filesystem writes; nothing approves/posts. (server.ts additive
// wiring is the parent's step, not asserted here.)
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import {
  BATCH43_QUALITY_SPECS,
  planCounterBellRingProof,
  planKeyInLockTurnDemo,
  planNotebookCrossOutRewrite,
  planTapOpenCloseWaterCheck,
} from './batch43Options';
import {
  batch43QualityAdvisoryLines,
  planBatch43QualityForRun,
} from './batch43QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const BELL = {
  buyerDetail: STAKE,
  captionText: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  ringCount: 1, otherCustomersVisible: false, facesVisible: false,
  takes: 2, durationSec: 5, counterSource: 'creator_owned',
};
const KEY = {
  buyerDetail: STAKE,
  endStateCaption: 'stall door open, rent 5000 paid',
  captionText: 'stall door open, rent 5000 paid',
  turnCount: 1, handsOnlyDeclared: true, faceVisible: false,
  addressVisible: false, numberPlateVisible: false,
  takes: 1, durationSec: 8, lockSource: 'creator_owned',
};
const NOTE = {
  buyerDetail: STAKE,
  wrongLine: 'rent 3000 rupees stall',
  correctedLine: 'rent 5000 rupees stall',
  captionText: 'rent 5000 rupees stall',
  otherPageTextNonSensitiveDeclared: true, customerNamesVisible: false,
  takes: 2, durationSec: 7, notebookSource: 'creator_owned',
};
const TAP = {
  buyerDetail: STAKE,
  captionText: 'stall tap running again',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  tapCycles: 1, otherPeopleVisible: false, documentsOnCamera: false,
  takes: 2, durationSec: 6, tapSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = { counterBell: BELL, keyLock: KEY, notebook: NOTE, tapWater: TAP };

describe('batch43 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH43_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'counter-bell-ring-proof', 'key-in-lock-turn-demo',
      'notebook-cross-out-rewrite', 'tap-open-close-water-check',
    ]);
    for (const s of BATCH43_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch43 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planCounterBellRingProof(BELL);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const b = planKeyInLockTurnDemo(KEY);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall door open, rent 5000 paid');
    const c = planNotebookCrossOutRewrite(NOTE);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('rent 3000 rupees stall');
    const d = planTapOpenCloseWaterCheck(TAP);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall tap running again');
    expect(d.value?.spec.liveQuotaLanes).toEqual(['stt', 'critique']);
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planCounterBellRingProof({ ...BELL, counterSource: 'stock' }).verdict)
      .toBe('block');
    const r = planTapOpenCloseWaterCheck({
      ...TAP, tapSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planNotebookCrossOutRewrite({
      ...NOTE, notebookSource: 'stock', licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
  });
});

describe('batch43 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planCounterBellRingProof({ ...BELL, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planCounterBellRingProof({
      ...BELL, captionText: 'stall earned 9999 rupees',
      onScreenCaption: 'stall earned 9999 rupees',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planNotebookCrossOutRewrite({
      ...NOTE, correctedLine: 'rent ९९९९ rupees stall',
      captionText: 'rent ९९९९ rupees stall',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planTapOpenCloseWaterCheck({
      ...TAP, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planKeyInLockTurnDemo({
      ...KEY, endStateCaption: 'stall rent 5000 guaranteed',
      captionText: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planCounterBellRingProof({ ...BELL, onScreenCaption: 'stall earned' }).verdict).toBe('block');
    expect(planCounterBellRingProof({ ...BELL, ringCount: 3 }).verdict).toBe('block');
    expect(planCounterBellRingProof({ ...BELL, otherCustomersVisible: undefined }).verdict).toBe('block');
    expect(planCounterBellRingProof({ ...BELL, facesVisible: true }).verdict).toBe('block');
    expect(planKeyInLockTurnDemo({ ...KEY, addressVisible: undefined }).verdict).toBe('block');
    expect(planKeyInLockTurnDemo({ ...KEY, numberPlateVisible: true }).verdict).toBe('block');
    expect(planKeyInLockTurnDemo({ ...KEY, handsOnlyDeclared: undefined }).verdict).toBe('block');
    expect(planNotebookCrossOutRewrite({ ...NOTE, correctedLine: NOTE.wrongLine, captionText: NOTE.wrongLine }).verdict).toBe('block');
    expect(planNotebookCrossOutRewrite({ ...NOTE, otherPageTextNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planTapOpenCloseWaterCheck({ ...TAP, tapCycles: 2 }).verdict).toBe('block');
    expect(planTapOpenCloseWaterCheck({ ...TAP, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planTapOpenCloseWaterCheck({ ...TAP, takes: 3 }).verdict).toBe('block');
    expect(planTapOpenCloseWaterCheck({ ...TAP, durationSec: 11 }).verdict).toBe('block');
    expect(planCounterBellRingProof({
      ...BELL, captionText: 'account number 3000 stall',
      onScreenCaption: 'account number 3000 stall',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planCounterBellRingProof(bad).verdict).toBe('block');
      expect(planKeyInLockTurnDemo(bad).verdict).toBe('block');
      expect(planNotebookCrossOutRewrite(bad).verdict).toBe('block');
      expect(planTapOpenCloseWaterCheck(bad).verdict).toBe('block');
    }
  });
});

describe('batch43 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch43QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'counter_bell_ring_proof', 'key_in_lock_turn_demo',
      'notebook_cross_out_rewrite', 'tap_open_close_water_check',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch43QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch43 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch43QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch43QualityForRun(RUN, {
      ...CTX,
      counterBell: {
        ...BELL, buyerDetail: 'stall earned 9999 rupees',
        captionText: 'stall earned 9999 rupees',
        onScreenCaption: 'stall earned 9999 rupees',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch43QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch43QualityForRun(run, { counterBell: 'junk', tapWater: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch43QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch43QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch43QualityAdvisoryLines({ approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
});
