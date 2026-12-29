// Batch 50 part C — four batch49 hunt options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes (server.ts read is
// read-only assertion); nothing approves/posts.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH50_QUALITY_SPECS,
  planWindowBlindTiltOpen,
  planEnvelopeSealTearOpen,
  planToolboxLatchFlipOpen,
  planDrawerSlideOutProof,
} from './batch50Options';
import {
  batch50QualityAdvisoryLines,
  planBatch50QualityForRun,
} from './batch50QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const ENVELOPE = {
  buyerDetail: STAKE,
  captionText: 'stall envelope, rent 5000 paid',
  onScreenCaption: 'stall envelope, rent 5000 paid',
  envelopeTears: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, envelopeSource: 'creator_owned',
};
const DRAWER = {
  buyerDetail: STAKE,
  captionText: 'stall drawer opening',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  drawerSlides: 1, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, drawerSource: 'creator_owned',
};
const BLIND = {
  buyerDetail: STAKE,
  captionText: 'stall window blind tilting',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  blindTilts: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false,
  takes: 2, durationSec: 7, blindSource: 'creator_owned',
};
const TOOLBOX = {
  buyerDetail: STAKE,
  captionText: 'stall toolbox, rent 5000 paid',
  onScreenCaption: 'stall toolbox, rent 5000 paid',
  toolboxOpens: 1, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, toolboxSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  envelope: ENVELOPE, drawer: DRAWER, blind: BLIND, toolbox: TOOLBOX,
};

describe('batch50 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH50_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'envelope-seal-tear-open', 'drawer-slide-out-proof',
      'window-blind-tilt-open', 'toolbox-latch-flip-open',
    ]);
    for (const s of BATCH50_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch50 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planEnvelopeSealTearOpen(ENVELOPE);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall envelope, rent 5000 paid');
    const b = planDrawerSlideOutProof(DRAWER);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall drawer opening');
    expect(b.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const c = planWindowBlindTiltOpen(BLIND);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall window blind tilting');
    expect(c.value?.spec.liveQuotaLanes).toEqual(['stt', 'critique']);
    const d = planToolboxLatchFlipOpen(TOOLBOX);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall toolbox, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planEnvelopeSealTearOpen({ ...ENVELOPE, envelopeSource: 'stock' }).verdict)
      .toBe('block');
    const r = planToolboxLatchFlipOpen({
      ...TOOLBOX, toolboxSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planWindowBlindTiltOpen({
      ...BLIND, blindSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planDrawerSlideOutProof({ ...DRAWER, drawerSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch50 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planEnvelopeSealTearOpen({ ...ENVELOPE, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planEnvelopeSealTearOpen({
      ...ENVELOPE, captionText: 'stall envelope 9999 paid',
      onScreenCaption: 'stall envelope 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planWindowBlindTiltOpen({
      ...BLIND, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planToolboxLatchFlipOpen({
      ...TOOLBOX, captionText: 'stall toolbox ９９９９ paid',
      onScreenCaption: 'stall toolbox ９９９９ paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planDrawerSlideOutProof({
      ...DRAWER, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planWindowBlindTiltOpen({
      ...BLIND, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planEnvelopeSealTearOpen({ ...ENVELOPE, onScreenCaption: 'stall envelope' }).verdict).toBe('block');
    expect(planEnvelopeSealTearOpen({ ...ENVELOPE, envelopeTears: 3 }).verdict).toBe('block');
    expect(planEnvelopeSealTearOpen({ ...ENVELOPE, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planEnvelopeSealTearOpen({ ...ENVELOPE, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planEnvelopeSealTearOpen({ ...ENVELOPE, addressVisible: undefined }).verdict).toBe('block');
    expect(planDrawerSlideOutProof({ ...DRAWER, facesVisible: undefined }).verdict).toBe('block');
    expect(planDrawerSlideOutProof({ ...DRAWER, numberPlateVisible: true }).verdict).toBe('block');
    expect(planDrawerSlideOutProof({ ...DRAWER, addressVisible: undefined }).verdict).toBe('block');
    expect(planDrawerSlideOutProof({ ...DRAWER, drawerSlides: 2 }).verdict).toBe('block');
    expect(planDrawerSlideOutProof({ ...DRAWER, payoffLine: DRAWER.captionText, onScreenCaption: DRAWER.captionText }).verdict).toBe('block');
    expect(planWindowBlindTiltOpen({ ...BLIND, blindTilts: 2 }).verdict).toBe('block');
    expect(planWindowBlindTiltOpen({ ...BLIND, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planWindowBlindTiltOpen({ ...BLIND, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planToolboxLatchFlipOpen({ ...TOOLBOX, toolboxOpens: 2 }).verdict).toBe('block');
    expect(planToolboxLatchFlipOpen({ ...TOOLBOX, numberPlateVisible: true }).verdict).toBe('block');
    expect(planToolboxLatchFlipOpen({ ...TOOLBOX, takes: 3 }).verdict).toBe('block');
    expect(planToolboxLatchFlipOpen({ ...TOOLBOX, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planEnvelopeSealTearOpen({
      ...ENVELOPE, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planToolboxLatchFlipOpen({
      ...TOOLBOX, buyerDetail: 'stall toolbox rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planEnvelopeSealTearOpen(bad).verdict).toBe('block');
      expect(planDrawerSlideOutProof(bad).verdict).toBe('block');
      expect(planWindowBlindTiltOpen(bad).verdict).toBe('block');
      expect(planToolboxLatchFlipOpen(bad).verdict).toBe('block');
    }
  });
});

describe('batch50 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch50QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'envelope_seal_tear_open', 'drawer_slide_out_proof',
      'window_blind_tilt_open', 'toolbox_latch_flip_open',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch50QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch50 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch50QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch50QualityForRun(RUN, {
      ...CTX,
      envelope: {
        ...ENVELOPE, buyerDetail: 'stall envelope 9999 paid',
        captionText: 'stall envelope 9999 paid',
        onScreenCaption: 'stall envelope 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch50QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch50QualityForRun(run,
        { envelope: 'junk', toolbox: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch50QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch50QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch50QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('batch50 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch50Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch50QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch50QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
  });
  test('server.ts quality-plan wires batch50 additively, read-only', () => {
    const src = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(src).toContain("from './server/batch50QualityWiring'");
    expect(src).toContain('planBatch50QualityForRun(');
    expect(src).toContain(
      'res.json({ ...plan, savedInstagram, batch38, batch39, batch40, batch41, batch42, batch43, batch44, batch45, batch46, batch47, batch48, batch49, batch50, batch51, batch52, batch53, batch54, batch55, batch56, batch57, batch58, batch59, batch60, batch61, batch62, batch63, batch64, batch65, batch66, batch67, batch68, batch69, batch70, batch71, batch72, batch73, batch74, batch75, batch76, batch77, batch78, batch79, batch80, batch81, batch82, batch83, batch84, batch85, batch86, batch87, batch88, batch89, batch90, batch91, batch92, batch93, batch94, batch95, batch96, batch97, batch98, batch99, batch100, batch101, batch102, batch103, batch104, batch105, batch106, batch107, batch108, batch109, batch110, batch111, batch112, batch113, batch114, batch115, batch116, batch117, batch118, batch119, batch120, batch121, batch122, batch123, batch124 })');
    const route = src.slice(src.indexOf("/quality-plan'"), src.indexOf('/hook-select'));
    expect(route).not.toContain('saveCreatorWorkspace');
  });
});
