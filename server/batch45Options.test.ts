// Batch 45 — four batch44 hunt options built dry + quality-plan
// advisory wiring. Pure/dry only: no provider, network, ledger or
// filesystem writes (server.ts read is read-only assertion);
// nothing approves/posts.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH45_QUALITY_SPECS,
  planCurtainOpenWindowLight,
  planKettleSteamWhistleCut,
  planPadlockClickOpenCheck,
  planTapeMeasurePullLock,
} from './batch45Options';
import {
  batch45QualityAdvisoryLines,
  planBatch45QualityForRun,
} from './batch45QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const TAPE = {
  buyerDetail: STAKE,
  captionText: 'stall shelf, rent 5000 paid',
  onScreenCaption: 'stall shelf, rent 5000 paid',
  tapePulls: 1, otherLabelsNonSensitiveDeclared: true,
  facesVisible: false,
  takes: 2, durationSec: 5, tapeSource: 'creator_owned',
};
const LOCK = {
  buyerDetail: STAKE,
  captionText: 'stall shutter locked again',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  lockCycles: 1, handsOnlyDeclared: true, keysVisible: false,
  codeVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, lockSource: 'creator_owned',
};
const KETTLE = {
  buyerDetail: STAKE,
  captionText: 'stall kettle steam rising',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  whistleCuts: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false,
  takes: 2, durationSec: 7, kettleSource: 'creator_owned',
};
const CURTAIN = {
  buyerDetail: STAKE,
  captionText: 'stall window, rent 5000 paid',
  onScreenCaption: 'stall window, rent 5000 paid',
  curtainOpens: 1, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, curtainSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  tapeMeasure: TAPE, padlock: LOCK, kettle: KETTLE, curtain: CURTAIN,
};

describe('batch45 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH45_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'tape-measure-pull-lock', 'padlock-click-open-check',
      'kettle-steam-whistle-cut', 'curtain-open-window-light',
    ]);
    for (const s of BATCH45_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch45 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planTapeMeasurePullLock(TAPE);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall shelf, rent 5000 paid');
    const b = planPadlockClickOpenCheck(LOCK);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall shutter locked again');
    expect(b.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const c = planKettleSteamWhistleCut(KETTLE);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall kettle steam rising');
    expect(c.value?.spec.liveQuotaLanes).toEqual(['stt', 'critique']);
    const d = planCurtainOpenWindowLight(CURTAIN);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall window, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planTapeMeasurePullLock({ ...TAPE, tapeSource: 'stock' }).verdict)
      .toBe('block');
    const r = planCurtainOpenWindowLight({
      ...CURTAIN, curtainSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planKettleSteamWhistleCut({
      ...KETTLE, kettleSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planPadlockClickOpenCheck({ ...LOCK, lockSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch45 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planTapeMeasurePullLock({ ...TAPE, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planTapeMeasurePullLock({
      ...TAPE, captionText: 'stall shelf 9999 paid',
      onScreenCaption: 'stall shelf 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planKettleSteamWhistleCut({
      ...KETTLE, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planCurtainOpenWindowLight({
      ...CURTAIN, captionText: 'stall window ９９９９ paid',
      onScreenCaption: 'stall window ９９９９ paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planPadlockClickOpenCheck({
      ...LOCK, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planKettleSteamWhistleCut({
      ...KETTLE, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planTapeMeasurePullLock({ ...TAPE, onScreenCaption: 'stall shelf' }).verdict).toBe('block');
    expect(planTapeMeasurePullLock({ ...TAPE, tapePulls: 3 }).verdict).toBe('block');
    expect(planTapeMeasurePullLock({ ...TAPE, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planTapeMeasurePullLock({ ...TAPE, facesVisible: true }).verdict).toBe('block');
    expect(planPadlockClickOpenCheck({ ...LOCK, keysVisible: undefined }).verdict).toBe('block');
    expect(planPadlockClickOpenCheck({ ...LOCK, codeVisible: true }).verdict).toBe('block');
    expect(planPadlockClickOpenCheck({ ...LOCK, addressVisible: undefined }).verdict).toBe('block');
    expect(planPadlockClickOpenCheck({ ...LOCK, handsOnlyDeclared: undefined }).verdict).toBe('block');
    expect(planPadlockClickOpenCheck({ ...LOCK, lockCycles: 2 }).verdict).toBe('block');
    expect(planPadlockClickOpenCheck({ ...LOCK, payoffLine: LOCK.captionText, onScreenCaption: LOCK.captionText }).verdict).toBe('block');
    expect(planKettleSteamWhistleCut({ ...KETTLE, whistleCuts: 2 }).verdict).toBe('block');
    expect(planKettleSteamWhistleCut({ ...KETTLE, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planKettleSteamWhistleCut({ ...KETTLE, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planCurtainOpenWindowLight({ ...CURTAIN, curtainOpens: 2 }).verdict).toBe('block');
    expect(planCurtainOpenWindowLight({ ...CURTAIN, numberPlateVisible: true }).verdict).toBe('block');
    expect(planCurtainOpenWindowLight({ ...CURTAIN, takes: 3 }).verdict).toBe('block');
    expect(planCurtainOpenWindowLight({ ...CURTAIN, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planTapeMeasurePullLock({
      ...TAPE, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planCurtainOpenWindowLight({
      ...CURTAIN, buyerDetail: 'stall window rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planTapeMeasurePullLock(bad).verdict).toBe('block');
      expect(planPadlockClickOpenCheck(bad).verdict).toBe('block');
      expect(planKettleSteamWhistleCut(bad).verdict).toBe('block');
      expect(planCurtainOpenWindowLight(bad).verdict).toBe('block');
    }
  });
});

describe('batch45 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch45QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'tape_measure_pull_lock', 'padlock_click_open_check',
      'kettle_steam_whistle_cut', 'curtain_open_window_light',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch45QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch45 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch45QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch45QualityForRun(RUN, {
      ...CTX,
      tapeMeasure: {
        ...TAPE, buyerDetail: 'stall shelf 9999 paid',
        captionText: 'stall shelf 9999 paid',
        onScreenCaption: 'stall shelf 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch45QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch45QualityForRun(run,
        { tapeMeasure: 'junk', curtain: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch45QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch45QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch45QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('server.ts quality-plan wires batch45 additively, read-only', () => {
    const src = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(src).toContain("from './server/batch45QualityWiring'");
    expect(src).toContain('planBatch45QualityForRun(');
    expect(src).toContain(
      'res.json({ ...plan, savedInstagram, batch38, batch39, batch40, batch41, batch42, batch43, batch44, batch45, batch46, batch47, batch48, batch49, batch50, batch51, batch52, batch53, batch54, batch55, batch56, batch57, batch58, batch59, batch60, batch61, batch62, batch63, batch64, batch65, batch66, batch67, batch68, batch69, batch70, batch71, batch72, batch73, batch74, batch75, batch76, batch77, batch78, batch79, batch80, batch81, batch82, batch83, batch84, batch85, batch86, batch87, batch88, batch89, batch90, batch91, batch92, batch93, batch94, batch95, batch96, batch97, batch98, batch99, batch100, batch101, batch102, batch103, batch104, batch105, batch106, batch107, batch108, batch109, batch110, batch111, batch112, batch113, batch114, batch115, batch116, batch117, batch118, batch119, batch120, batch121, batch122, batch123, batch124 })');
    const route = src.slice(src.indexOf("/quality-plan'"), src.indexOf('/hook-select'));
    expect(route).not.toContain('saveCreatorWorkspace');
  });
});
