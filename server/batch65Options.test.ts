// Batch 65 track B — four batch64 hunt options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// server.ts carries the additive batch65 quality-plan field.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH65_QUALITY_SPECS,
  planGlacierCrevasseBridgeCrossReveal,
  planHarbourCraneHookLiftReveal,
  planTheatreFlyTowerDropReveal,
  planApiaryFrameLiftReveal,
} from './batch65Options';
import {
  batch65QualityAdvisoryLines,
  planBatch65QualityForRun,
} from './batch65QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const HARBOURCRANE = {
  buyerDetail: STAKE,
  captionText: 'stall harbour crane hook, rent 5000 paid',
  onScreenCaption: 'stall harbour crane hook, rent 5000 paid',
  harbourCraneHookLifts: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, harbourCraneSource: 'creator_owned',
};
const THEATREFLYTOWER = {
  buyerDetail: STAKE,
  captionText: 'stall theatre fly tower backdrop dropping',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  theatreFlyTowerDrops: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, theatreFlyTowerSource: 'creator_owned',
};
const APIARY = {
  buyerDetail: STAKE,
  captionText: 'stall apiary frame lifting',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  apiaryFrameLifts: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, apiarySource: 'creator_owned',
};
const GLACIER = {
  buyerDetail: STAKE,
  captionText: 'stall glacier crevasse bridge, rent 5000 paid',
  onScreenCaption: 'stall glacier crevasse bridge, rent 5000 paid',
  glacierCrevasseBridgeCrossings: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, glacierSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  harbourCrane: HARBOURCRANE, theatreFlyTower: THEATREFLYTOWER, apiary: APIARY, glacier: GLACIER,
};

describe('batch65 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH65_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'harbour-crane-hook-lift-reveal', 'theatre-fly-tower-drop-reveal',
      'apiary-frame-lift-reveal', 'glacier-crevasse-bridge-cross-reveal',
    ]);
    for (const s of BATCH65_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch65 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planHarbourCraneHookLiftReveal(HARBOURCRANE);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall harbour crane hook, rent 5000 paid');
    const b = planTheatreFlyTowerDropReveal(THEATREFLYTOWER);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall theatre fly tower backdrop dropping');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['stt', 'critique']);
    const c = planApiaryFrameLiftReveal(APIARY);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall apiary frame lifting');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planGlacierCrevasseBridgeCrossReveal(GLACIER);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall glacier crevasse bridge, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planHarbourCraneHookLiftReveal({ ...HARBOURCRANE, harbourCraneSource: 'stock' }).verdict)
      .toBe('block');
    const r = planGlacierCrevasseBridgeCrossReveal({
      ...GLACIER, glacierSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planTheatreFlyTowerDropReveal({
      ...THEATREFLYTOWER, theatreFlyTowerSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planApiaryFrameLiftReveal({ ...APIARY, apiarySource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch65 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planHarbourCraneHookLiftReveal({ ...HARBOURCRANE, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planHarbourCraneHookLiftReveal({
      ...HARBOURCRANE, captionText: 'stall harbour crane hook 9999 paid',
      onScreenCaption: 'stall harbour crane hook 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planTheatreFlyTowerDropReveal({
      ...THEATREFLYTOWER, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planGlacierCrevasseBridgeCrossReveal({
      ...GLACIER, captionText: 'stall glacier crevasse bridge ９９９９ paid',
      onScreenCaption: 'stall glacier crevasse bridge ９９９９ paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planApiaryFrameLiftReveal({
      ...APIARY, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planTheatreFlyTowerDropReveal({
      ...THEATREFLYTOWER, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planHarbourCraneHookLiftReveal({ ...HARBOURCRANE, onScreenCaption: 'stall harbour crane hook' }).verdict).toBe('block');
    expect(planHarbourCraneHookLiftReveal({ ...HARBOURCRANE, harbourCraneHookLifts: 3 }).verdict).toBe('block');
    expect(planHarbourCraneHookLiftReveal({ ...HARBOURCRANE, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planHarbourCraneHookLiftReveal({ ...HARBOURCRANE, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planHarbourCraneHookLiftReveal({ ...HARBOURCRANE, addressVisible: undefined }).verdict).toBe('block');
    expect(planHarbourCraneHookLiftReveal({ ...HARBOURCRANE, facesVisible: undefined }).verdict).toBe('block');
    expect(planHarbourCraneHookLiftReveal({ ...HARBOURCRANE, numberPlateVisible: true }).verdict).toBe('block');
    expect(planTheatreFlyTowerDropReveal({ ...THEATREFLYTOWER, theatreFlyTowerDrops: 2 }).verdict).toBe('block');
    expect(planTheatreFlyTowerDropReveal({ ...THEATREFLYTOWER, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planTheatreFlyTowerDropReveal({ ...THEATREFLYTOWER, facesVisible: undefined }).verdict).toBe('block');
    expect(planTheatreFlyTowerDropReveal({ ...THEATREFLYTOWER, numberPlateVisible: true }).verdict).toBe('block');
    expect(planTheatreFlyTowerDropReveal({ ...THEATREFLYTOWER, addressVisible: undefined }).verdict).toBe('block');
    expect(planTheatreFlyTowerDropReveal({ ...THEATREFLYTOWER, payoffLine: THEATREFLYTOWER.captionText, onScreenCaption: THEATREFLYTOWER.captionText }).verdict).toBe('block');
    expect(planApiaryFrameLiftReveal({ ...APIARY, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planApiaryFrameLiftReveal({ ...APIARY, facesVisible: undefined }).verdict).toBe('block');
    expect(planApiaryFrameLiftReveal({ ...APIARY, numberPlateVisible: true }).verdict).toBe('block');
    expect(planApiaryFrameLiftReveal({ ...APIARY, addressVisible: undefined }).verdict).toBe('block');
    expect(planApiaryFrameLiftReveal({ ...APIARY, apiaryFrameLifts: 2 }).verdict).toBe('block');
    expect(planApiaryFrameLiftReveal({ ...APIARY, payoffLine: APIARY.captionText, onScreenCaption: APIARY.captionText }).verdict).toBe('block');
    expect(planGlacierCrevasseBridgeCrossReveal({ ...GLACIER, glacierCrevasseBridgeCrossings: 2 }).verdict).toBe('block');
    expect(planGlacierCrevasseBridgeCrossReveal({ ...GLACIER, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planGlacierCrevasseBridgeCrossReveal({ ...GLACIER, addressVisible: true }).verdict).toBe('block');
    expect(planGlacierCrevasseBridgeCrossReveal({ ...GLACIER, numberPlateVisible: true }).verdict).toBe('block');
    expect(planGlacierCrevasseBridgeCrossReveal({ ...GLACIER, facesVisible: undefined }).verdict).toBe('block');
    expect(planGlacierCrevasseBridgeCrossReveal({ ...GLACIER, takes: 3 }).verdict).toBe('block');
    expect(planGlacierCrevasseBridgeCrossReveal({ ...GLACIER, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planHarbourCraneHookLiftReveal({
      ...HARBOURCRANE, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planGlacierCrevasseBridgeCrossReveal({
      ...GLACIER, buyerDetail: 'stall glacier crevasse bridge rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planHarbourCraneHookLiftReveal({
      ...HARBOURCRANE, captionText: '[stall harbour crane hook]',
      onScreenCaption: '[stall harbour crane hook]',
    }).verdict).toBe('block');
    expect(planGlacierCrevasseBridgeCrossReveal({
      ...GLACIER, captionText: 'stall\u200b glacier crevasse bridge, rent 5000 paid',
      onScreenCaption: 'stall\u200b glacier crevasse bridge, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planHarbourCraneHookLiftReveal(bad).verdict).toBe('block');
      expect(planTheatreFlyTowerDropReveal(bad).verdict).toBe('block');
      expect(planApiaryFrameLiftReveal(bad).verdict).toBe('block');
      expect(planGlacierCrevasseBridgeCrossReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch65 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch65QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'harbour_crane_hook_lift_reveal', 'theatre_fly_tower_drop_reveal',
      'apiary_frame_lift_reveal', 'glacier_crevasse_bridge_cross_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch65QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch65 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch65QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch65QualityForRun(RUN, {
      ...CTX,
      harbourCrane: {
        ...HARBOURCRANE, buyerDetail: 'stall harbour crane hook 9999 paid',
        captionText: 'stall harbour crane hook 9999 paid',
        onScreenCaption: 'stall harbour crane hook 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch65QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch65QualityForRun(run,
        { harbourCrane: 'junk', glacier: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch65QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch65QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch65QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('batch65 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch65Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch65QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch65QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch65QualityForRun');
    expect(server).toContain('batch65');
  });
});
