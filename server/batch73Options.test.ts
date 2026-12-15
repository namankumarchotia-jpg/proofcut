// Batch 73 part B — four batch72 hunt options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// server.ts carries the additive batch73 quality-plan field.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH73_QUALITY_SPECS,
  planLighthouseLampRotateReveal,
  planDrawbridgeChainHoistReveal,
  planFunicularCarClimbReveal,
  planAqueductArchFlowReveal,
} from './batch73Options';
import {
  batch73QualityAdvisoryLines,
  planBatch73QualityForRun,
} from './batch73QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const DRAWBRIDGE = {
  buyerDetail: STAKE,
  captionText: 'stall drawbridge, rent 5000 paid',
  onScreenCaption: 'stall drawbridge, rent 5000 paid',
  drawbridgeChainHoists: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, drawbridgeSource: 'creator_owned',
};
const FUNICULAR = {
  buyerDetail: STAKE,
  captionText: 'stall funicular car climbing',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  funicularCarClimbs: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, funicularSource: 'creator_owned',
};
const AQUEDUCT = {
  buyerDetail: STAKE,
  captionText: 'stall aqueduct arch flowing',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  aqueductArchFlows: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, aqueductSource: 'creator_owned',
};
const LIGHTHOUSE = {
  buyerDetail: STAKE,
  captionText: 'stall lighthouse lamp, rent 5000 paid',
  onScreenCaption: 'stall lighthouse lamp, rent 5000 paid',
  lighthouseLampRotates: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, lighthouseSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  drawbridge: DRAWBRIDGE, funicular: FUNICULAR, aqueduct: AQUEDUCT, lighthouse: LIGHTHOUSE,
};

describe('batch73 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH73_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'drawbridge-chain-hoist-reveal', 'funicular-car-climb-reveal',
      'aqueduct-arch-flow-reveal', 'lighthouse-lamp-rotate-reveal',
    ]);
    for (const s of BATCH73_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch73 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planDrawbridgeChainHoistReveal(DRAWBRIDGE);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall drawbridge, rent 5000 paid');
    const b = planFunicularCarClimbReveal(FUNICULAR);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall funicular car climbing');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['stt', 'critique']);
    const c = planAqueductArchFlowReveal(AQUEDUCT);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall aqueduct arch flowing');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planLighthouseLampRotateReveal(LIGHTHOUSE);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall lighthouse lamp, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planDrawbridgeChainHoistReveal({ ...DRAWBRIDGE, drawbridgeSource: 'stock' }).verdict)
      .toBe('block');
    const r = planLighthouseLampRotateReveal({
      ...LIGHTHOUSE, lighthouseSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planFunicularCarClimbReveal({
      ...FUNICULAR, funicularSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planAqueductArchFlowReveal({ ...AQUEDUCT, aqueductSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch73 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planDrawbridgeChainHoistReveal({ ...DRAWBRIDGE, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planDrawbridgeChainHoistReveal({
      ...DRAWBRIDGE, captionText: 'stall drawbridge 9999 paid',
      onScreenCaption: 'stall drawbridge 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planFunicularCarClimbReveal({
      ...FUNICULAR, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planLighthouseLampRotateReveal({
      ...LIGHTHOUSE, captionText: 'stall lighthouse lamp ９９９９ paid',
      onScreenCaption: 'stall lighthouse lamp ９９９９ paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planAqueductArchFlowReveal({
      ...AQUEDUCT, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planFunicularCarClimbReveal({
      ...FUNICULAR, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planDrawbridgeChainHoistReveal({ ...DRAWBRIDGE, onScreenCaption: 'stall drawbridge' }).verdict).toBe('block');
    expect(planDrawbridgeChainHoistReveal({ ...DRAWBRIDGE, drawbridgeChainHoists: 3 }).verdict).toBe('block');
    expect(planDrawbridgeChainHoistReveal({ ...DRAWBRIDGE, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planDrawbridgeChainHoistReveal({ ...DRAWBRIDGE, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planDrawbridgeChainHoistReveal({ ...DRAWBRIDGE, addressVisible: undefined }).verdict).toBe('block');
    expect(planDrawbridgeChainHoistReveal({ ...DRAWBRIDGE, facesVisible: undefined }).verdict).toBe('block');
    expect(planDrawbridgeChainHoistReveal({ ...DRAWBRIDGE, numberPlateVisible: true }).verdict).toBe('block');
    expect(planFunicularCarClimbReveal({ ...FUNICULAR, funicularCarClimbs: 2 }).verdict).toBe('block');
    expect(planFunicularCarClimbReveal({ ...FUNICULAR, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planFunicularCarClimbReveal({ ...FUNICULAR, facesVisible: undefined }).verdict).toBe('block');
    expect(planFunicularCarClimbReveal({ ...FUNICULAR, numberPlateVisible: true }).verdict).toBe('block');
    expect(planFunicularCarClimbReveal({ ...FUNICULAR, addressVisible: undefined }).verdict).toBe('block');
    expect(planFunicularCarClimbReveal({ ...FUNICULAR, payoffLine: FUNICULAR.captionText, onScreenCaption: FUNICULAR.captionText }).verdict).toBe('block');
    expect(planAqueductArchFlowReveal({ ...AQUEDUCT, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planAqueductArchFlowReveal({ ...AQUEDUCT, facesVisible: undefined }).verdict).toBe('block');
    expect(planAqueductArchFlowReveal({ ...AQUEDUCT, numberPlateVisible: true }).verdict).toBe('block');
    expect(planAqueductArchFlowReveal({ ...AQUEDUCT, addressVisible: undefined }).verdict).toBe('block');
    expect(planAqueductArchFlowReveal({ ...AQUEDUCT, aqueductArchFlows: 2 }).verdict).toBe('block');
    expect(planAqueductArchFlowReveal({ ...AQUEDUCT, payoffLine: AQUEDUCT.captionText, onScreenCaption: AQUEDUCT.captionText }).verdict).toBe('block');
    expect(planLighthouseLampRotateReveal({ ...LIGHTHOUSE, lighthouseLampRotates: 2 }).verdict).toBe('block');
    expect(planLighthouseLampRotateReveal({ ...LIGHTHOUSE, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planLighthouseLampRotateReveal({ ...LIGHTHOUSE, addressVisible: true }).verdict).toBe('block');
    expect(planLighthouseLampRotateReveal({ ...LIGHTHOUSE, numberPlateVisible: true }).verdict).toBe('block');
    expect(planLighthouseLampRotateReveal({ ...LIGHTHOUSE, facesVisible: undefined }).verdict).toBe('block');
    expect(planLighthouseLampRotateReveal({ ...LIGHTHOUSE, takes: 3 }).verdict).toBe('block');
    expect(planLighthouseLampRotateReveal({ ...LIGHTHOUSE, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planDrawbridgeChainHoistReveal({
      ...DRAWBRIDGE, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planLighthouseLampRotateReveal({
      ...LIGHTHOUSE, buyerDetail: 'stall lighthouse lamp rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planDrawbridgeChainHoistReveal({
      ...DRAWBRIDGE, captionText: '[stall drawbridge]',
      onScreenCaption: '[stall drawbridge]',
    }).verdict).toBe('block');
    expect(planLighthouseLampRotateReveal({
      ...LIGHTHOUSE, captionText: 'stall\u200b lighthouse lamp, rent 5000 paid',
      onScreenCaption: 'stall\u200b lighthouse lamp, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planDrawbridgeChainHoistReveal(bad).verdict).toBe('block');
      expect(planFunicularCarClimbReveal(bad).verdict).toBe('block');
      expect(planAqueductArchFlowReveal(bad).verdict).toBe('block');
      expect(planLighthouseLampRotateReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch73 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch73QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'drawbridge_chain_hoist_reveal', 'funicular_car_climb_reveal',
      'aqueduct_arch_flow_reveal', 'lighthouse_lamp_rotate_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch73QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch73 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch73QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch73QualityForRun(RUN, {
      ...CTX,
      drawbridge: {
        ...DRAWBRIDGE, buyerDetail: 'stall drawbridge 9999 paid',
        captionText: 'stall drawbridge 9999 paid',
        onScreenCaption: 'stall drawbridge 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch73QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch73QualityForRun(run,
        { drawbridge: 'junk', lighthouse: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch73QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch73QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch73QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('batch73 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch73Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch73QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch73QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch73QualityForRun');
    expect(server).toContain('batch73');
  });
});
