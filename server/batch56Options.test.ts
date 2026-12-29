// Batch 56 track B — four batch56 hunt options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// server.ts wiring is the parent's step, not asserted here.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH56_QUALITY_SPECS,
  planGreenhouseDoorCreakOpen,
  planKettleSpoutSteamWhistle,
  planUmbrellaRibSnapOpen,
  planTypewriterCarriageReturnDing,
} from './batch56Options';
import {
  batch56QualityAdvisoryLines,
  planBatch56QualityForRun,
} from './batch56QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const KETTLE = {
  buyerDetail: STAKE,
  captionText: 'stall kettle, rent 5000 paid',
  onScreenCaption: 'stall kettle, rent 5000 paid',
  kettleSteamWhistles: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, kettleSource: 'creator_owned',
};
const UMBRELLA = {
  buyerDetail: STAKE,
  captionText: 'stall umbrella rib snapping',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  umbrellaSnapOpens: 1, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, umbrellaSource: 'creator_owned',
};
const TYPEWRITER = {
  buyerDetail: STAKE,
  captionText: 'stall typewriter carriage returning',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  typewriterCarriageReturns: 1, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, typewriterSource: 'creator_owned',
};
const GREENHOUSE = {
  buyerDetail: STAKE,
  captionText: 'stall greenhouse, rent 5000 paid',
  onScreenCaption: 'stall greenhouse, rent 5000 paid',
  greenhouseDoorCreakOpens: 1, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, greenhouseSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  kettle: KETTLE, umbrella: UMBRELLA, typewriter: TYPEWRITER, greenhouse: GREENHOUSE,
};

describe('batch56 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH56_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'kettle-spout-steam-whistle', 'umbrella-rib-snap-open',
      'typewriter-carriage-return-ding', 'greenhouse-door-creak-open',
    ]);
    for (const s of BATCH56_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch56 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planKettleSpoutSteamWhistle(KETTLE);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall kettle, rent 5000 paid');
    const b = planUmbrellaRibSnapOpen(UMBRELLA);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall umbrella rib snapping');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['stt', 'critique']);
    const c = planTypewriterCarriageReturnDing(TYPEWRITER);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall typewriter carriage returning');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planGreenhouseDoorCreakOpen(GREENHOUSE);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall greenhouse, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planKettleSpoutSteamWhistle({ ...KETTLE, kettleSource: 'stock' }).verdict)
      .toBe('block');
    const r = planGreenhouseDoorCreakOpen({
      ...GREENHOUSE, greenhouseSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planUmbrellaRibSnapOpen({
      ...UMBRELLA, umbrellaSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planTypewriterCarriageReturnDing({ ...TYPEWRITER, typewriterSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch56 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planKettleSpoutSteamWhistle({ ...KETTLE, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planKettleSpoutSteamWhistle({
      ...KETTLE, captionText: 'stall kettle 9999 paid',
      onScreenCaption: 'stall kettle 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planUmbrellaRibSnapOpen({
      ...UMBRELLA, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planGreenhouseDoorCreakOpen({
      ...GREENHOUSE, captionText: 'stall greenhouse ９９９９ paid',
      onScreenCaption: 'stall greenhouse ９９９９ paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planTypewriterCarriageReturnDing({
      ...TYPEWRITER, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planUmbrellaRibSnapOpen({
      ...UMBRELLA, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planKettleSpoutSteamWhistle({ ...KETTLE, onScreenCaption: 'stall kettle' }).verdict).toBe('block');
    expect(planKettleSpoutSteamWhistle({ ...KETTLE, kettleSteamWhistles: 3 }).verdict).toBe('block');
    expect(planKettleSpoutSteamWhistle({ ...KETTLE, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planKettleSpoutSteamWhistle({ ...KETTLE, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planKettleSpoutSteamWhistle({ ...KETTLE, addressVisible: undefined }).verdict).toBe('block');
    expect(planUmbrellaRibSnapOpen({ ...UMBRELLA, umbrellaSnapOpens: 2 }).verdict).toBe('block');
    expect(planUmbrellaRibSnapOpen({ ...UMBRELLA, facesVisible: undefined }).verdict).toBe('block');
    expect(planUmbrellaRibSnapOpen({ ...UMBRELLA, numberPlateVisible: true }).verdict).toBe('block');
    expect(planUmbrellaRibSnapOpen({ ...UMBRELLA, addressVisible: undefined }).verdict).toBe('block');
    expect(planUmbrellaRibSnapOpen({ ...UMBRELLA, payoffLine: UMBRELLA.captionText, onScreenCaption: UMBRELLA.captionText }).verdict).toBe('block');
    expect(planTypewriterCarriageReturnDing({ ...TYPEWRITER, facesVisible: undefined }).verdict).toBe('block');
    expect(planTypewriterCarriageReturnDing({ ...TYPEWRITER, numberPlateVisible: true }).verdict).toBe('block');
    expect(planTypewriterCarriageReturnDing({ ...TYPEWRITER, addressVisible: undefined }).verdict).toBe('block');
    expect(planTypewriterCarriageReturnDing({ ...TYPEWRITER, typewriterCarriageReturns: 2 }).verdict).toBe('block');
    expect(planTypewriterCarriageReturnDing({ ...TYPEWRITER, payoffLine: TYPEWRITER.captionText, onScreenCaption: TYPEWRITER.captionText }).verdict).toBe('block');
    expect(planGreenhouseDoorCreakOpen({ ...GREENHOUSE, greenhouseDoorCreakOpens: 2 }).verdict).toBe('block');
    expect(planGreenhouseDoorCreakOpen({ ...GREENHOUSE, numberPlateVisible: true }).verdict).toBe('block');
    expect(planGreenhouseDoorCreakOpen({ ...GREENHOUSE, takes: 3 }).verdict).toBe('block');
    expect(planGreenhouseDoorCreakOpen({ ...GREENHOUSE, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planKettleSpoutSteamWhistle({
      ...KETTLE, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planGreenhouseDoorCreakOpen({
      ...GREENHOUSE, buyerDetail: 'stall greenhouse rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planKettleSpoutSteamWhistle({
      ...KETTLE, captionText: '[stall kettle]',
      onScreenCaption: '[stall kettle]',
    }).verdict).toBe('block');
    expect(planGreenhouseDoorCreakOpen({
      ...GREENHOUSE, captionText: 'stall\u200b greenhouse, rent 5000 paid',
      onScreenCaption: 'stall\u200b greenhouse, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planKettleSpoutSteamWhistle(bad).verdict).toBe('block');
      expect(planUmbrellaRibSnapOpen(bad).verdict).toBe('block');
      expect(planTypewriterCarriageReturnDing(bad).verdict).toBe('block');
      expect(planGreenhouseDoorCreakOpen(bad).verdict).toBe('block');
    }
  });
});

describe('batch56 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch56QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'kettle_spout_steam_whistle', 'umbrella_rib_snap_open',
      'typewriter_carriage_return_ding', 'greenhouse_door_creak_open',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch56QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch56 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch56QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch56QualityForRun(RUN, {
      ...CTX,
      kettle: {
        ...KETTLE, buyerDetail: 'stall kettle 9999 paid',
        captionText: 'stall kettle 9999 paid',
        onScreenCaption: 'stall kettle 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch56QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch56QualityForRun(run,
        { kettle: 'junk', greenhouse: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch56QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch56QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch56QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('batch56 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch56Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch56QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch56QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
  });
});
