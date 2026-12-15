// Batch 63 track B — four batch62 hunt options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// server.ts carries the additive batch63 quality-plan field.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH63_QUALITY_SPECS,
  planGreenhouseMistValveReveal,
  planLighthouseLensRotateReveal,
  planSourdoughScoreSlashReveal,
  planViolinBridgeStandReveal,
} from './batch63Options';
import {
  batch63QualityAdvisoryLines,
  planBatch63QualityForRun,
} from './batch63QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const LIGHTHOUSE = {
  buyerDetail: STAKE,
  captionText: 'stall lighthouse lens, rent 5000 paid',
  onScreenCaption: 'stall lighthouse lens, rent 5000 paid',
  lighthouseLensRotates: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, lighthouseSource: 'creator_owned',
};
const SOURDOUGH = {
  buyerDetail: STAKE,
  captionText: 'stall sourdough score slashing',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  sourdoughScoreSlashes: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, sourdoughSource: 'creator_owned',
};
const VIOLIN = {
  buyerDetail: STAKE,
  captionText: 'stall violin bridge standing',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  violinBridgeStands: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, violinSource: 'creator_owned',
};
const GREENHOUSE = {
  buyerDetail: STAKE,
  captionText: 'stall greenhouse mist, rent 5000 paid',
  onScreenCaption: 'stall greenhouse mist, rent 5000 paid',
  greenhouseMistValveTurns: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, greenhouseSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  lighthouse: LIGHTHOUSE, sourdough: SOURDOUGH, violin: VIOLIN, greenhouse: GREENHOUSE,
};

describe('batch63 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH63_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'lighthouse-lens-rotate-reveal', 'sourdough-score-slash-reveal',
      'violin-bridge-stand-reveal', 'greenhouse-mist-valve-reveal',
    ]);
    for (const s of BATCH63_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch63 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planLighthouseLensRotateReveal(LIGHTHOUSE);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall lighthouse lens, rent 5000 paid');
    const b = planSourdoughScoreSlashReveal(SOURDOUGH);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall sourdough score slashing');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['stt', 'critique']);
    const c = planViolinBridgeStandReveal(VIOLIN);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall violin bridge standing');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planGreenhouseMistValveReveal(GREENHOUSE);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall greenhouse mist, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planLighthouseLensRotateReveal({ ...LIGHTHOUSE, lighthouseSource: 'stock' }).verdict)
      .toBe('block');
    const r = planGreenhouseMistValveReveal({
      ...GREENHOUSE, greenhouseSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planSourdoughScoreSlashReveal({
      ...SOURDOUGH, sourdoughSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planViolinBridgeStandReveal({ ...VIOLIN, violinSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch63 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planLighthouseLensRotateReveal({ ...LIGHTHOUSE, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planLighthouseLensRotateReveal({
      ...LIGHTHOUSE, captionText: 'stall lighthouse lens 9999 paid',
      onScreenCaption: 'stall lighthouse lens 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planSourdoughScoreSlashReveal({
      ...SOURDOUGH, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planGreenhouseMistValveReveal({
      ...GREENHOUSE, captionText: 'stall greenhouse mist ９９９９ paid',
      onScreenCaption: 'stall greenhouse mist ９９９９ paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planViolinBridgeStandReveal({
      ...VIOLIN, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planSourdoughScoreSlashReveal({
      ...SOURDOUGH, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planLighthouseLensRotateReveal({ ...LIGHTHOUSE, onScreenCaption: 'stall lighthouse lens' }).verdict).toBe('block');
    expect(planLighthouseLensRotateReveal({ ...LIGHTHOUSE, lighthouseLensRotates: 3 }).verdict).toBe('block');
    expect(planLighthouseLensRotateReveal({ ...LIGHTHOUSE, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planLighthouseLensRotateReveal({ ...LIGHTHOUSE, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planLighthouseLensRotateReveal({ ...LIGHTHOUSE, addressVisible: undefined }).verdict).toBe('block');
    expect(planLighthouseLensRotateReveal({ ...LIGHTHOUSE, facesVisible: undefined }).verdict).toBe('block');
    expect(planLighthouseLensRotateReveal({ ...LIGHTHOUSE, numberPlateVisible: true }).verdict).toBe('block');
    expect(planSourdoughScoreSlashReveal({ ...SOURDOUGH, sourdoughScoreSlashes: 2 }).verdict).toBe('block');
    expect(planSourdoughScoreSlashReveal({ ...SOURDOUGH, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planSourdoughScoreSlashReveal({ ...SOURDOUGH, facesVisible: undefined }).verdict).toBe('block');
    expect(planSourdoughScoreSlashReveal({ ...SOURDOUGH, numberPlateVisible: true }).verdict).toBe('block');
    expect(planSourdoughScoreSlashReveal({ ...SOURDOUGH, addressVisible: undefined }).verdict).toBe('block');
    expect(planSourdoughScoreSlashReveal({ ...SOURDOUGH, payoffLine: SOURDOUGH.captionText, onScreenCaption: SOURDOUGH.captionText }).verdict).toBe('block');
    expect(planViolinBridgeStandReveal({ ...VIOLIN, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planViolinBridgeStandReveal({ ...VIOLIN, facesVisible: undefined }).verdict).toBe('block');
    expect(planViolinBridgeStandReveal({ ...VIOLIN, numberPlateVisible: true }).verdict).toBe('block');
    expect(planViolinBridgeStandReveal({ ...VIOLIN, addressVisible: undefined }).verdict).toBe('block');
    expect(planViolinBridgeStandReveal({ ...VIOLIN, violinBridgeStands: 2 }).verdict).toBe('block');
    expect(planViolinBridgeStandReveal({ ...VIOLIN, payoffLine: VIOLIN.captionText, onScreenCaption: VIOLIN.captionText }).verdict).toBe('block');
    expect(planGreenhouseMistValveReveal({ ...GREENHOUSE, greenhouseMistValveTurns: 2 }).verdict).toBe('block');
    expect(planGreenhouseMistValveReveal({ ...GREENHOUSE, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planGreenhouseMistValveReveal({ ...GREENHOUSE, addressVisible: true }).verdict).toBe('block');
    expect(planGreenhouseMistValveReveal({ ...GREENHOUSE, numberPlateVisible: true }).verdict).toBe('block');
    expect(planGreenhouseMistValveReveal({ ...GREENHOUSE, facesVisible: undefined }).verdict).toBe('block');
    expect(planGreenhouseMistValveReveal({ ...GREENHOUSE, takes: 3 }).verdict).toBe('block');
    expect(planGreenhouseMistValveReveal({ ...GREENHOUSE, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planLighthouseLensRotateReveal({
      ...LIGHTHOUSE, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planGreenhouseMistValveReveal({
      ...GREENHOUSE, buyerDetail: 'stall greenhouse mist rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planLighthouseLensRotateReveal({
      ...LIGHTHOUSE, captionText: '[stall lighthouse lens]',
      onScreenCaption: '[stall lighthouse lens]',
    }).verdict).toBe('block');
    expect(planGreenhouseMistValveReveal({
      ...GREENHOUSE, captionText: 'stall\u200b greenhouse mist, rent 5000 paid',
      onScreenCaption: 'stall\u200b greenhouse mist, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planLighthouseLensRotateReveal(bad).verdict).toBe('block');
      expect(planSourdoughScoreSlashReveal(bad).verdict).toBe('block');
      expect(planViolinBridgeStandReveal(bad).verdict).toBe('block');
      expect(planGreenhouseMistValveReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch63 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch63QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'lighthouse_lens_rotate_reveal', 'sourdough_score_slash_reveal',
      'violin_bridge_stand_reveal', 'greenhouse_mist_valve_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch63QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch63 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch63QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch63QualityForRun(RUN, {
      ...CTX,
      lighthouse: {
        ...LIGHTHOUSE, buyerDetail: 'stall lighthouse lens 9999 paid',
        captionText: 'stall lighthouse lens 9999 paid',
        onScreenCaption: 'stall lighthouse lens 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch63QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch63QualityForRun(run,
        { lighthouse: 'junk', greenhouse: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch63QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch63QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch63QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('batch63 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch63Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch63QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch63QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch63QualityForRun');
    expect(server).toContain('batch63');
  });
});
