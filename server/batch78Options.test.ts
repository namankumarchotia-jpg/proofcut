// Batch 78 — four batch77 hunt options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// The additive batch78 quality-plan field is wired into
// server.ts; enumerating wiring-string tests cover that tail.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH78_QUALITY_SPECS,
  planBasaltColumnOrganReveal,
  planKelpForestLightShaftReveal,
  planGlacierMoulinDropReveal,
  planFireflyMeadowPulseReveal,
} from './batch78Options';
import {
  batch78QualityAdvisoryLines,
  planBatch78QualityForRun,
} from './batch78QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const KELP = {
  buyerDetail: STAKE,
  captionText: 'stall kelp shaft, rent 5000 paid',
  onScreenCaption: 'stall kelp shaft, rent 5000 paid',
  kelpLightShafts: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, kelpSource: 'creator_owned',
};
const GLACIER = {
  buyerDetail: STAKE,
  captionText: 'stall glacier moulin drop showing',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  glacierMoulinDrops: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, glacierSource: 'creator_owned',
};
const MEADOW = {
  buyerDetail: STAKE,
  captionText: 'stall firefly meadow showing',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  fireflyMeadowPulses: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, meadowSource: 'creator_owned',
};
const BASALT = {
  buyerDetail: STAKE,
  captionText: 'stall basalt organ, rent 5000 paid',
  onScreenCaption: 'stall basalt organ, rent 5000 paid',
  basaltColumnOrgans: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, basaltSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  kelp: KELP, glacier: GLACIER, meadow: MEADOW, basalt: BASALT,
};

describe('batch78 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH78_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'kelp-forest-light-shaft-reveal', 'glacier-moulin-drop-reveal',
      'firefly-meadow-pulse-reveal', 'basalt-column-organ-reveal',
    ]);
    for (const s of BATCH78_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch78 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planKelpForestLightShaftReveal(KELP);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall kelp shaft, rent 5000 paid');
    const b = planGlacierMoulinDropReveal(GLACIER);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall glacier moulin drop showing');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['stt', 'critique']);
    const c = planFireflyMeadowPulseReveal(MEADOW);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall firefly meadow showing');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planBasaltColumnOrganReveal(BASALT);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall basalt organ, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planKelpForestLightShaftReveal({ ...KELP, kelpSource: 'stock' }).verdict)
      .toBe('block');
    const r = planBasaltColumnOrganReveal({
      ...BASALT, basaltSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planGlacierMoulinDropReveal({
      ...GLACIER, glacierSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planFireflyMeadowPulseReveal({ ...MEADOW, meadowSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch78 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planKelpForestLightShaftReveal({ ...KELP, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planKelpForestLightShaftReveal({
      ...KELP, captionText: 'stall kelp shaft 9999 paid',
      onScreenCaption: 'stall kelp shaft 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planGlacierMoulinDropReveal({
      ...GLACIER, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planBasaltColumnOrganReveal({
      ...BASALT, captionText: 'stall basalt organ ９９９９ paid',
      onScreenCaption: 'stall basalt organ ９９９９ paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planFireflyMeadowPulseReveal({
      ...MEADOW, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planGlacierMoulinDropReveal({
      ...GLACIER, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planKelpForestLightShaftReveal({ ...KELP, onScreenCaption: 'stall kelp shaft' }).verdict).toBe('block');
    expect(planKelpForestLightShaftReveal({ ...KELP, kelpLightShafts: 3 }).verdict).toBe('block');
    expect(planKelpForestLightShaftReveal({ ...KELP, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planKelpForestLightShaftReveal({ ...KELP, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planKelpForestLightShaftReveal({ ...KELP, addressVisible: undefined }).verdict).toBe('block');
    expect(planKelpForestLightShaftReveal({ ...KELP, facesVisible: undefined }).verdict).toBe('block');
    expect(planKelpForestLightShaftReveal({ ...KELP, numberPlateVisible: true }).verdict).toBe('block');
    expect(planGlacierMoulinDropReveal({ ...GLACIER, glacierMoulinDrops: 2 }).verdict).toBe('block');
    expect(planGlacierMoulinDropReveal({ ...GLACIER, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planGlacierMoulinDropReveal({ ...GLACIER, facesVisible: undefined }).verdict).toBe('block');
    expect(planGlacierMoulinDropReveal({ ...GLACIER, numberPlateVisible: true }).verdict).toBe('block');
    expect(planGlacierMoulinDropReveal({ ...GLACIER, addressVisible: undefined }).verdict).toBe('block');
    expect(planGlacierMoulinDropReveal({ ...GLACIER, payoffLine: GLACIER.captionText, onScreenCaption: GLACIER.captionText }).verdict).toBe('block');
    expect(planFireflyMeadowPulseReveal({ ...MEADOW, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planFireflyMeadowPulseReveal({ ...MEADOW, facesVisible: undefined }).verdict).toBe('block');
    expect(planFireflyMeadowPulseReveal({ ...MEADOW, numberPlateVisible: true }).verdict).toBe('block');
    expect(planFireflyMeadowPulseReveal({ ...MEADOW, addressVisible: undefined }).verdict).toBe('block');
    expect(planFireflyMeadowPulseReveal({ ...MEADOW, fireflyMeadowPulses: 2 }).verdict).toBe('block');
    expect(planFireflyMeadowPulseReveal({ ...MEADOW, payoffLine: MEADOW.captionText, onScreenCaption: MEADOW.captionText }).verdict).toBe('block');
    expect(planBasaltColumnOrganReveal({ ...BASALT, basaltColumnOrgans: 2 }).verdict).toBe('block');
    expect(planBasaltColumnOrganReveal({ ...BASALT, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planBasaltColumnOrganReveal({ ...BASALT, addressVisible: true }).verdict).toBe('block');
    expect(planBasaltColumnOrganReveal({ ...BASALT, numberPlateVisible: true }).verdict).toBe('block');
    expect(planBasaltColumnOrganReveal({ ...BASALT, facesVisible: undefined }).verdict).toBe('block');
    expect(planBasaltColumnOrganReveal({ ...BASALT, takes: 3 }).verdict).toBe('block');
    expect(planBasaltColumnOrganReveal({ ...BASALT, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planKelpForestLightShaftReveal({
      ...KELP, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planBasaltColumnOrganReveal({
      ...BASALT, buyerDetail: 'stall basalt organ rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planKelpForestLightShaftReveal({
      ...KELP, captionText: '[stall kelp shaft]',
      onScreenCaption: '[stall kelp shaft]',
    }).verdict).toBe('block');
    expect(planBasaltColumnOrganReveal({
      ...BASALT, captionText: 'stall\u200b basalt root, rent 5000 paid',
      onScreenCaption: 'stall\u200b basalt root, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planKelpForestLightShaftReveal(bad).verdict).toBe('block');
      expect(planGlacierMoulinDropReveal(bad).verdict).toBe('block');
      expect(planFireflyMeadowPulseReveal(bad).verdict).toBe('block');
      expect(planBasaltColumnOrganReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch78 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch78QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'kelp_forest_light_shaft_reveal', 'glacier_moulin_drop_reveal',
      'firefly_meadow_pulse_reveal', 'basalt_column_organ_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch78QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch78 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch78QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch78QualityForRun(RUN, {
      ...CTX,
      kelp: {
        ...KELP, buyerDetail: 'stall kelp shaft 9999 paid',
        captionText: 'stall kelp shaft 9999 paid',
        onScreenCaption: 'stall kelp shaft 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch78QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch78QualityForRun(run,
        { kelp: 'junk', basalt: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch78QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch78QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch78QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('clearance words, getter-safe and bounded inputs block fail-closed', () => {
    // Clearance claim the stake never made.
    expect(planKelpForestLightShaftReveal({
      ...KELP, captionText: 'stall kelp shaft licensed 5000 paid',
      onScreenCaption: 'stall kelp shaft licensed 5000 paid',
    }).verdict).toBe('block');
    expect(planBasaltColumnOrganReveal({
      ...BASALT, captionText: 'stall basalt organ cleared 5000',
      onScreenCaption: 'stall basalt organ cleared 5000',
    }).verdict).toBe('block');
    // Throwing getters never escape as throws.
    const evil = { ...KELP };
    Object.defineProperty(evil, 'captionText', { get() { throw new Error('boom'); } });
    expect(planKelpForestLightShaftReveal(evil).verdict).toBe('block');
    const evilRun = {};
    Object.defineProperty(evilRun, 'buyerDetail', { get() { throw new Error('boom'); } });
    expect(planBatch78QualityForRun(evilRun, CTX).sections
      .every((x) => x.verdict === 'block')).toBe(true);
    const evilCtx = { kelp: evil };
    expect(planBatch78QualityForRun(RUN, evilCtx).sections[0].verdict).toBe('block');
    const evilPlan = {};
    Object.defineProperty(evilPlan, 'approvalEffect', { get() { throw new Error('boom'); } });
    expect(batch78QualityAdvisoryLines(evilPlan)[0]).toContain('block');
    // Bounded inputs: oversized text / field count block.
    expect(planKelpForestLightShaftReveal({
      ...KELP, buyerDetail: 'stall '.repeat(120),
    }).verdict).toBe('block');
    expect(planKelpForestLightShaftReveal({
      ...KELP, captionText: 'stall kelp shaft ' + 'x'.repeat(200),
      onScreenCaption: 'stall kelp shaft ' + 'x'.repeat(200),
    }).verdict).toBe('block');
    const wide: Record<string, unknown> = { ...KELP };
    for (let i = 0; i < 80; i++) wide[`extra${i}`] = i;
    expect(planKelpForestLightShaftReveal(wide).verdict).toBe('block');
  });
  test('batch78 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch78Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch78QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch78QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    expect(wiring).toContain('batch78QualityAdvisoryLines');
    expect(wiring).toContain('none_advisory_only');
  });
});
