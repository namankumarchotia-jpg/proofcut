// Batch 62 track C — four batch61 hunt options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// server.ts carries the additive batch62 quality-plan field.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH62_QUALITY_SPECS,
  planCanalLockPaddleWindReveal,
  planTidepoolSluiceGateLiftReveal,
  planWindmillBrakeLeverPullReveal,
  planObservatoryDomeShutterSlideReveal,
} from './batch62Options';
import {
  batch62QualityAdvisoryLines,
  planBatch62QualityForRun,
} from './batch62QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const TIDEPOOL = {
  buyerDetail: STAKE,
  captionText: 'stall tidepool, rent 5000 paid',
  onScreenCaption: 'stall tidepool, rent 5000 paid',
  tidepoolSluiceGateLifts: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, tidepoolSource: 'creator_owned',
};
const WINDMILL = {
  buyerDetail: STAKE,
  captionText: 'stall windmill brake lever pulling',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  windmillBrakeLeverPulls: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, windmillSource: 'creator_owned',
};
const OBSERVATORY = {
  buyerDetail: STAKE,
  captionText: 'stall observatory dome shutter sliding',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  observatoryDomeShutterSlides: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, observatorySource: 'creator_owned',
};
const CANALLOCK = {
  buyerDetail: STAKE,
  captionText: 'stall canal lock, rent 5000 paid',
  onScreenCaption: 'stall canal lock, rent 5000 paid',
  canalLockPaddleWinds: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, canalLockSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  tidepool: TIDEPOOL, windmill: WINDMILL, observatory: OBSERVATORY, canalLock: CANALLOCK,
};

describe('batch62 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH62_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'tidepool-sluice-gate-lift-reveal', 'windmill-brake-lever-pull-reveal',
      'observatory-dome-shutter-slide-reveal', 'canal-lock-paddle-wind-reveal',
    ]);
    for (const s of BATCH62_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch62 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planTidepoolSluiceGateLiftReveal(TIDEPOOL);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall tidepool, rent 5000 paid');
    const b = planWindmillBrakeLeverPullReveal(WINDMILL);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall windmill brake lever pulling');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['stt', 'critique']);
    const c = planObservatoryDomeShutterSlideReveal(OBSERVATORY);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall observatory dome shutter sliding');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planCanalLockPaddleWindReveal(CANALLOCK);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall canal lock, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planTidepoolSluiceGateLiftReveal({ ...TIDEPOOL, tidepoolSource: 'stock' }).verdict)
      .toBe('block');
    const r = planCanalLockPaddleWindReveal({
      ...CANALLOCK, canalLockSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planWindmillBrakeLeverPullReveal({
      ...WINDMILL, windmillSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planObservatoryDomeShutterSlideReveal({ ...OBSERVATORY, observatorySource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch62 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planTidepoolSluiceGateLiftReveal({ ...TIDEPOOL, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planTidepoolSluiceGateLiftReveal({
      ...TIDEPOOL, captionText: 'stall tidepool 9999 paid',
      onScreenCaption: 'stall tidepool 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planWindmillBrakeLeverPullReveal({
      ...WINDMILL, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planCanalLockPaddleWindReveal({
      ...CANALLOCK, captionText: 'stall canal lock ９９９９ paid',
      onScreenCaption: 'stall canal lock ９９９９ paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planObservatoryDomeShutterSlideReveal({
      ...OBSERVATORY, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planWindmillBrakeLeverPullReveal({
      ...WINDMILL, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planTidepoolSluiceGateLiftReveal({ ...TIDEPOOL, onScreenCaption: 'stall tidepool' }).verdict).toBe('block');
    expect(planTidepoolSluiceGateLiftReveal({ ...TIDEPOOL, tidepoolSluiceGateLifts: 3 }).verdict).toBe('block');
    expect(planTidepoolSluiceGateLiftReveal({ ...TIDEPOOL, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planTidepoolSluiceGateLiftReveal({ ...TIDEPOOL, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planTidepoolSluiceGateLiftReveal({ ...TIDEPOOL, addressVisible: undefined }).verdict).toBe('block');
    expect(planTidepoolSluiceGateLiftReveal({ ...TIDEPOOL, facesVisible: undefined }).verdict).toBe('block');
    expect(planTidepoolSluiceGateLiftReveal({ ...TIDEPOOL, numberPlateVisible: true }).verdict).toBe('block');
    expect(planWindmillBrakeLeverPullReveal({ ...WINDMILL, windmillBrakeLeverPulls: 2 }).verdict).toBe('block');
    expect(planWindmillBrakeLeverPullReveal({ ...WINDMILL, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planWindmillBrakeLeverPullReveal({ ...WINDMILL, facesVisible: undefined }).verdict).toBe('block');
    expect(planWindmillBrakeLeverPullReveal({ ...WINDMILL, numberPlateVisible: true }).verdict).toBe('block');
    expect(planWindmillBrakeLeverPullReveal({ ...WINDMILL, addressVisible: undefined }).verdict).toBe('block');
    expect(planWindmillBrakeLeverPullReveal({ ...WINDMILL, payoffLine: WINDMILL.captionText, onScreenCaption: WINDMILL.captionText }).verdict).toBe('block');
    expect(planObservatoryDomeShutterSlideReveal({ ...OBSERVATORY, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planObservatoryDomeShutterSlideReveal({ ...OBSERVATORY, facesVisible: undefined }).verdict).toBe('block');
    expect(planObservatoryDomeShutterSlideReveal({ ...OBSERVATORY, numberPlateVisible: true }).verdict).toBe('block');
    expect(planObservatoryDomeShutterSlideReveal({ ...OBSERVATORY, addressVisible: undefined }).verdict).toBe('block');
    expect(planObservatoryDomeShutterSlideReveal({ ...OBSERVATORY, observatoryDomeShutterSlides: 2 }).verdict).toBe('block');
    expect(planObservatoryDomeShutterSlideReveal({ ...OBSERVATORY, payoffLine: OBSERVATORY.captionText, onScreenCaption: OBSERVATORY.captionText }).verdict).toBe('block');
    expect(planCanalLockPaddleWindReveal({ ...CANALLOCK, canalLockPaddleWinds: 2 }).verdict).toBe('block');
    expect(planCanalLockPaddleWindReveal({ ...CANALLOCK, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planCanalLockPaddleWindReveal({ ...CANALLOCK, addressVisible: true }).verdict).toBe('block');
    expect(planCanalLockPaddleWindReveal({ ...CANALLOCK, numberPlateVisible: true }).verdict).toBe('block');
    expect(planCanalLockPaddleWindReveal({ ...CANALLOCK, facesVisible: undefined }).verdict).toBe('block');
    expect(planCanalLockPaddleWindReveal({ ...CANALLOCK, takes: 3 }).verdict).toBe('block');
    expect(planCanalLockPaddleWindReveal({ ...CANALLOCK, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planTidepoolSluiceGateLiftReveal({
      ...TIDEPOOL, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planCanalLockPaddleWindReveal({
      ...CANALLOCK, buyerDetail: 'stall canal lock rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planTidepoolSluiceGateLiftReveal({
      ...TIDEPOOL, captionText: '[stall tidepool]',
      onScreenCaption: '[stall tidepool]',
    }).verdict).toBe('block');
    expect(planCanalLockPaddleWindReveal({
      ...CANALLOCK, captionText: 'stall\u200b canal lock, rent 5000 paid',
      onScreenCaption: 'stall\u200b canal lock, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planTidepoolSluiceGateLiftReveal(bad).verdict).toBe('block');
      expect(planWindmillBrakeLeverPullReveal(bad).verdict).toBe('block');
      expect(planObservatoryDomeShutterSlideReveal(bad).verdict).toBe('block');
      expect(planCanalLockPaddleWindReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch62 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch62QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'tidepool_sluice_gate_lift_reveal', 'windmill_brake_lever_pull_reveal',
      'observatory_dome_shutter_slide_reveal', 'canal_lock_paddle_wind_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch62QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch62 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch62QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch62QualityForRun(RUN, {
      ...CTX,
      tidepool: {
        ...TIDEPOOL, buyerDetail: 'stall tidepool 9999 paid',
        captionText: 'stall tidepool 9999 paid',
        onScreenCaption: 'stall tidepool 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch62QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch62QualityForRun(run,
        { tidepool: 'junk', canalLock: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch62QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch62QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch62QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('batch62 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch62Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch62QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch62QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch62QualityForRun');
    expect(server).toContain('batch62');
  });
});
