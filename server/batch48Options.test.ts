// Batch 48 part B — four batch47 hunt options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes (server.ts read is
// read-only assertion); nothing approves/posts.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH48_QUALITY_SPECS,
  planClockHandsSpinPayoff,
  planKeyHookDoorOpen,
  planShutterRollUpOpen,
  planUmbrellaOpenRainCheck,
} from './batch48Options';
import {
  batch48QualityAdvisoryLines,
  planBatch48QualityForRun,
} from './batch48QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const DOOR = {
  buyerDetail: STAKE,
  captionText: 'stall door, rent 5000 paid',
  onScreenCaption: 'stall door, rent 5000 paid',
  keyTurns: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, doorSource: 'creator_owned',
};
const UMBRELLA = {
  buyerDetail: STAKE,
  captionText: 'stall umbrella opening',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  umbrellaOpens: 1, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, umbrellaSource: 'creator_owned',
};
const CLOCK = {
  buyerDetail: STAKE,
  captionText: 'stall clock hands spinning',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  clockSpins: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false,
  takes: 2, durationSec: 7, clockSource: 'creator_owned',
};
const SHUTTER = {
  buyerDetail: STAKE,
  captionText: 'stall shutter, rent 5000 paid',
  onScreenCaption: 'stall shutter, rent 5000 paid',
  shutterRolls: 1, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, shutterSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  door: DOOR, umbrella: UMBRELLA, clock: CLOCK, shutter: SHUTTER,
};

describe('batch48 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH48_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'key-hook-door-open', 'umbrella-open-rain-check',
      'clock-hands-spin-payoff', 'shutter-roll-up-open',
    ]);
    for (const s of BATCH48_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch48 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planKeyHookDoorOpen(DOOR);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall door, rent 5000 paid');
    const b = planUmbrellaOpenRainCheck(UMBRELLA);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall umbrella opening');
    expect(b.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const c = planClockHandsSpinPayoff(CLOCK);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall clock hands spinning');
    expect(c.value?.spec.liveQuotaLanes).toEqual(['stt', 'critique']);
    const d = planShutterRollUpOpen(SHUTTER);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall shutter, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planKeyHookDoorOpen({ ...DOOR, doorSource: 'stock' }).verdict)
      .toBe('block');
    const r = planShutterRollUpOpen({
      ...SHUTTER, shutterSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planClockHandsSpinPayoff({
      ...CLOCK, clockSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planUmbrellaOpenRainCheck({ ...UMBRELLA, umbrellaSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch48 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planKeyHookDoorOpen({ ...DOOR, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planKeyHookDoorOpen({
      ...DOOR, captionText: 'stall door 9999 paid',
      onScreenCaption: 'stall door 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planClockHandsSpinPayoff({
      ...CLOCK, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planShutterRollUpOpen({
      ...SHUTTER, captionText: 'stall shutter ９９９９ paid',
      onScreenCaption: 'stall shutter ９９９９ paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planUmbrellaOpenRainCheck({
      ...UMBRELLA, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planClockHandsSpinPayoff({
      ...CLOCK, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planKeyHookDoorOpen({ ...DOOR, onScreenCaption: 'stall door' }).verdict).toBe('block');
    expect(planKeyHookDoorOpen({ ...DOOR, keyTurns: 3 }).verdict).toBe('block');
    expect(planKeyHookDoorOpen({ ...DOOR, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planKeyHookDoorOpen({ ...DOOR, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planKeyHookDoorOpen({ ...DOOR, addressVisible: undefined }).verdict).toBe('block');
    expect(planUmbrellaOpenRainCheck({ ...UMBRELLA, facesVisible: undefined }).verdict).toBe('block');
    expect(planUmbrellaOpenRainCheck({ ...UMBRELLA, numberPlateVisible: true }).verdict).toBe('block');
    expect(planUmbrellaOpenRainCheck({ ...UMBRELLA, addressVisible: undefined }).verdict).toBe('block');
    expect(planUmbrellaOpenRainCheck({ ...UMBRELLA, umbrellaOpens: 2 }).verdict).toBe('block');
    expect(planUmbrellaOpenRainCheck({ ...UMBRELLA, payoffLine: UMBRELLA.captionText, onScreenCaption: UMBRELLA.captionText }).verdict).toBe('block');
    expect(planClockHandsSpinPayoff({ ...CLOCK, clockSpins: 2 }).verdict).toBe('block');
    expect(planClockHandsSpinPayoff({ ...CLOCK, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planClockHandsSpinPayoff({ ...CLOCK, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planShutterRollUpOpen({ ...SHUTTER, shutterRolls: 2 }).verdict).toBe('block');
    expect(planShutterRollUpOpen({ ...SHUTTER, numberPlateVisible: true }).verdict).toBe('block');
    expect(planShutterRollUpOpen({ ...SHUTTER, takes: 3 }).verdict).toBe('block');
    expect(planShutterRollUpOpen({ ...SHUTTER, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planKeyHookDoorOpen({
      ...DOOR, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planShutterRollUpOpen({
      ...SHUTTER, buyerDetail: 'stall shutter rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planKeyHookDoorOpen(bad).verdict).toBe('block');
      expect(planUmbrellaOpenRainCheck(bad).verdict).toBe('block');
      expect(planClockHandsSpinPayoff(bad).verdict).toBe('block');
      expect(planShutterRollUpOpen(bad).verdict).toBe('block');
    }
  });
});

describe('batch48 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch48QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'key_hook_door_open', 'umbrella_open_rain_check',
      'clock_hands_spin_payoff', 'shutter_roll_up_open',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch48QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch48 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch48QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch48QualityForRun(RUN, {
      ...CTX,
      door: {
        ...DOOR, buyerDetail: 'stall door 9999 paid',
        captionText: 'stall door 9999 paid',
        onScreenCaption: 'stall door 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch48QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch48QualityForRun(run,
        { door: 'junk', shutter: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch48QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch48QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch48QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('batch48 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch48Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch48QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch48QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
  });
  test('server.ts quality-plan wires batch48 additively, read-only', () => {
    const src = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(src).toContain("from './server/batch48QualityWiring'");
    expect(src).toContain('planBatch48QualityForRun(');
    expect(src).toContain(
      'res.json({ ...plan, savedInstagram, batch38, batch39, batch40, batch41, batch42, batch43, batch44, batch45, batch46, batch47, batch48, batch49, batch50, batch51, batch52, batch53, batch54, batch55, batch56, batch57, batch58, batch59, batch60, batch61, batch62, batch63, batch64, batch65, batch66, batch67, batch68, batch69, batch70, batch71, batch72, batch73, batch74, batch75, batch76, batch77, batch78, batch79, batch80, batch81, batch82, batch83, batch84, batch85, batch86, batch87, batch88, batch89, batch90, batch91, batch92, batch93, batch94, batch95, batch96, batch97, batch98, batch99, batch100, batch101, batch102, batch103, batch104, batch105, batch106, batch107, batch108, batch109, batch110, batch111, batch112, batch113, batch114, batch115, batch116, batch117, batch118, batch119, batch120, batch121, batch122, batch123, batch124 })');
    const route = src.slice(src.indexOf("/quality-plan'"), src.indexOf('/hook-select'));
    expect(route).not.toContain('saveCreatorWorkspace');
  });
});
