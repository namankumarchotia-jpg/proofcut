// Batch 69 track B — four batch69 hunt options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// server.ts carries the additive batch69 quality-plan field.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH69_QUALITY_SPECS,
  planMetronomeTempoLockReveal,
  planWindmillSailTurnReveal,
  planSourdoughScoreOpenReveal,
  planTidePoolRefillReveal,
} from './batch69Options';
import {
  batch69QualityAdvisoryLines,
  planBatch69QualityForRun,
} from './batch69QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const WINDMILL = {
  buyerDetail: STAKE,
  captionText: 'stall windmill sail, rent 5000 paid',
  onScreenCaption: 'stall windmill sail, rent 5000 paid',
  windmillSailTurns: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, windmillSource: 'creator_owned',
};
const SOURDOUGH = {
  buyerDetail: STAKE,
  captionText: 'stall sourdough score opening',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  sourdoughScoreOpens: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, sourdoughSource: 'creator_owned',
};
const TIDEPOOL = {
  buyerDetail: STAKE,
  captionText: 'stall tide pool refilling',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  tidePoolRefills: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, tidePoolSource: 'creator_owned',
};
const METRONOME = {
  buyerDetail: STAKE,
  captionText: 'stall metronome, rent 5000 paid',
  onScreenCaption: 'stall metronome, rent 5000 paid',
  metronomeTempoLocks: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, metronomeSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  windmill: WINDMILL, sourdough: SOURDOUGH, tidePool: TIDEPOOL, metronome: METRONOME,
};

describe('batch69 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH69_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'windmill-sail-turn-reveal', 'sourdough-score-open-reveal',
      'tide-pool-refill-reveal', 'metronome-tempo-lock-reveal',
    ]);
    for (const s of BATCH69_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch69 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planWindmillSailTurnReveal(WINDMILL);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall windmill sail, rent 5000 paid');
    const b = planSourdoughScoreOpenReveal(SOURDOUGH);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall sourdough score opening');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['stt', 'critique']);
    const c = planTidePoolRefillReveal(TIDEPOOL);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall tide pool refilling');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planMetronomeTempoLockReveal(METRONOME);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall metronome, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planWindmillSailTurnReveal({ ...WINDMILL, windmillSource: 'stock' }).verdict)
      .toBe('block');
    const r = planMetronomeTempoLockReveal({
      ...METRONOME, metronomeSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planSourdoughScoreOpenReveal({
      ...SOURDOUGH, sourdoughSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planTidePoolRefillReveal({ ...TIDEPOOL, tidePoolSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch69 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planWindmillSailTurnReveal({ ...WINDMILL, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planWindmillSailTurnReveal({
      ...WINDMILL, captionText: 'stall windmill sail 9999 paid',
      onScreenCaption: 'stall windmill sail 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planSourdoughScoreOpenReveal({
      ...SOURDOUGH, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planMetronomeTempoLockReveal({
      ...METRONOME, captionText: 'stall metronome ９９９９ paid',
      onScreenCaption: 'stall metronome ９９９９ paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planTidePoolRefillReveal({
      ...TIDEPOOL, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planSourdoughScoreOpenReveal({
      ...SOURDOUGH, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planWindmillSailTurnReveal({ ...WINDMILL, onScreenCaption: 'stall windmill sail' }).verdict).toBe('block');
    expect(planWindmillSailTurnReveal({ ...WINDMILL, windmillSailTurns: 3 }).verdict).toBe('block');
    expect(planWindmillSailTurnReveal({ ...WINDMILL, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planWindmillSailTurnReveal({ ...WINDMILL, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planWindmillSailTurnReveal({ ...WINDMILL, addressVisible: undefined }).verdict).toBe('block');
    expect(planWindmillSailTurnReveal({ ...WINDMILL, facesVisible: undefined }).verdict).toBe('block');
    expect(planWindmillSailTurnReveal({ ...WINDMILL, numberPlateVisible: true }).verdict).toBe('block');
    expect(planSourdoughScoreOpenReveal({ ...SOURDOUGH, sourdoughScoreOpens: 2 }).verdict).toBe('block');
    expect(planSourdoughScoreOpenReveal({ ...SOURDOUGH, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planSourdoughScoreOpenReveal({ ...SOURDOUGH, facesVisible: undefined }).verdict).toBe('block');
    expect(planSourdoughScoreOpenReveal({ ...SOURDOUGH, numberPlateVisible: true }).verdict).toBe('block');
    expect(planSourdoughScoreOpenReveal({ ...SOURDOUGH, addressVisible: undefined }).verdict).toBe('block');
    expect(planSourdoughScoreOpenReveal({ ...SOURDOUGH, payoffLine: SOURDOUGH.captionText, onScreenCaption: SOURDOUGH.captionText }).verdict).toBe('block');
    expect(planTidePoolRefillReveal({ ...TIDEPOOL, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planTidePoolRefillReveal({ ...TIDEPOOL, facesVisible: undefined }).verdict).toBe('block');
    expect(planTidePoolRefillReveal({ ...TIDEPOOL, numberPlateVisible: true }).verdict).toBe('block');
    expect(planTidePoolRefillReveal({ ...TIDEPOOL, addressVisible: undefined }).verdict).toBe('block');
    expect(planTidePoolRefillReveal({ ...TIDEPOOL, tidePoolRefills: 2 }).verdict).toBe('block');
    expect(planTidePoolRefillReveal({ ...TIDEPOOL, payoffLine: TIDEPOOL.captionText, onScreenCaption: TIDEPOOL.captionText }).verdict).toBe('block');
    expect(planMetronomeTempoLockReveal({ ...METRONOME, metronomeTempoLocks: 2 }).verdict).toBe('block');
    expect(planMetronomeTempoLockReveal({ ...METRONOME, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planMetronomeTempoLockReveal({ ...METRONOME, addressVisible: true }).verdict).toBe('block');
    expect(planMetronomeTempoLockReveal({ ...METRONOME, numberPlateVisible: true }).verdict).toBe('block');
    expect(planMetronomeTempoLockReveal({ ...METRONOME, facesVisible: undefined }).verdict).toBe('block');
    expect(planMetronomeTempoLockReveal({ ...METRONOME, takes: 3 }).verdict).toBe('block');
    expect(planMetronomeTempoLockReveal({ ...METRONOME, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planWindmillSailTurnReveal({
      ...WINDMILL, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planMetronomeTempoLockReveal({
      ...METRONOME, buyerDetail: 'stall metronome rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planWindmillSailTurnReveal({
      ...WINDMILL, captionText: '[stall windmill sail]',
      onScreenCaption: '[stall windmill sail]',
    }).verdict).toBe('block');
    expect(planMetronomeTempoLockReveal({
      ...METRONOME, captionText: 'stall\u200b metronome, rent 5000 paid',
      onScreenCaption: 'stall\u200b metronome, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planWindmillSailTurnReveal(bad).verdict).toBe('block');
      expect(planSourdoughScoreOpenReveal(bad).verdict).toBe('block');
      expect(planTidePoolRefillReveal(bad).verdict).toBe('block');
      expect(planMetronomeTempoLockReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch69 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch69QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'windmill_sail_turn_reveal', 'sourdough_score_open_reveal',
      'tide_pool_refill_reveal', 'metronome_tempo_lock_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch69QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch69 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch69QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch69QualityForRun(RUN, {
      ...CTX,
      windmill: {
        ...WINDMILL, buyerDetail: 'stall windmill sail 9999 paid',
        captionText: 'stall windmill sail 9999 paid',
        onScreenCaption: 'stall windmill sail 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch69QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch69QualityForRun(run,
        { windmill: 'junk', metronome: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch69QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch69QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch69QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('batch69 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch69Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch69QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch69QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch69QualityForRun');
    expect(server).toContain('batch69');
  });
});
