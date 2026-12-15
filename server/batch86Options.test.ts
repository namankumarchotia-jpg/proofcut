// Batch 86 — four batch85 hunt options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// Not wired into server.ts here (local only); wiring assertions
// below cover the advisory adapter directly.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH86_QUALITY_SPECS,
  planPangolinScaleUnfurlReveal,
  planAxolotlGillFlutterReveal,
  planQuokkaDawnGrazeReveal,
  planNarwhalIceLeadReveal,
} from './batch86Options';
import {
  batch86QualityAdvisoryLines,
  planBatch86QualityForRun,
} from './batch86QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const AXOLOTL = {
  buyerDetail: STAKE,
  captionText: 'stall axolotl gill flutter, rent 5000 paid',
  onScreenCaption: 'stall axolotl gill flutter, rent 5000 paid',
  axolotlGillFlutters: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, axolotlSource: 'creator_owned',
};
const QUOKKA = {
  buyerDetail: STAKE,
  captionText: 'stall quokka dawn graze showing',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  quokkaDawnGrazeReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, quokkaSource: 'creator_owned',
};
const NARWHAL = {
  buyerDetail: STAKE,
  captionText: 'stall narwhal ice lead showing',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  narwhalIceLeadReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, narwhalSource: 'creator_owned',
};
const PANGOLIN = {
  buyerDetail: STAKE,
  captionText: 'stall pangolin scale unfurl, rent 5000 paid',
  onScreenCaption: 'stall pangolin scale unfurl, rent 5000 paid',
  pangolinScaleUnfurls: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, pangolinSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  axolotl: AXOLOTL, quokka: QUOKKA, narwhal: NARWHAL, pangolin: PANGOLIN,
};

describe('batch86 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH86_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'axolotl-gill-flutter-reveal', 'quokka-dawn-graze-reveal',
      'narwhal-ice-lead-reveal', 'pangolin-scale-unfurl-reveal',
    ]);
    for (const s of BATCH86_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch86 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planAxolotlGillFlutterReveal(AXOLOTL);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall axolotl gill flutter, rent 5000 paid');
    const b = planQuokkaDawnGrazeReveal(QUOKKA);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall quokka dawn graze showing');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['stt', 'critique']);
    const c = planNarwhalIceLeadReveal(NARWHAL);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall narwhal ice lead showing');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planPangolinScaleUnfurlReveal(PANGOLIN);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall pangolin scale unfurl, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planAxolotlGillFlutterReveal({ ...AXOLOTL, axolotlSource: 'stock' }).verdict)
      .toBe('block');
    const r = planPangolinScaleUnfurlReveal({
      ...PANGOLIN, pangolinSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planQuokkaDawnGrazeReveal({
      ...QUOKKA, quokkaSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planNarwhalIceLeadReveal({ ...NARWHAL, narwhalSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch86 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planAxolotlGillFlutterReveal({ ...AXOLOTL, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planAxolotlGillFlutterReveal({
      ...AXOLOTL, captionText: 'stall axolotl gill flutter 9999 paid',
      onScreenCaption: 'stall axolotl gill flutter 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planQuokkaDawnGrazeReveal({
      ...QUOKKA, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planPangolinScaleUnfurlReveal({
      ...PANGOLIN, captionText: 'stall pangolin scale unfurl ９９９９ paid',
      onScreenCaption: 'stall pangolin scale unfurl ９９９９ paid',
    }).verdict).toBe('block');
    // Osmanya + mathematical-bold figures not in buyerDetail.
    expect(planQuokkaDawnGrazeReveal({
      ...QUOKKA, payoffLine: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
      onScreenCaption: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
    }).verdict).toBe('block');
    expect(planPangolinScaleUnfurlReveal({
      ...PANGOLIN, captionText: 'stall pangolin scale unfurl \u{1d7eb}\u{1d7eb} paid',
      onScreenCaption: 'stall pangolin scale unfurl \u{1d7eb}\u{1d7eb} paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planNarwhalIceLeadReveal({
      ...NARWHAL, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planQuokkaDawnGrazeReveal({
      ...QUOKKA, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planAxolotlGillFlutterReveal({ ...AXOLOTL, onScreenCaption: 'stall axolotl gill flutter' }).verdict).toBe('block');
    expect(planAxolotlGillFlutterReveal({ ...AXOLOTL, axolotlGillFlutters: 3 }).verdict).toBe('block');
    expect(planAxolotlGillFlutterReveal({ ...AXOLOTL, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planAxolotlGillFlutterReveal({ ...AXOLOTL, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planAxolotlGillFlutterReveal({ ...AXOLOTL, addressVisible: undefined }).verdict).toBe('block');
    expect(planAxolotlGillFlutterReveal({ ...AXOLOTL, facesVisible: undefined }).verdict).toBe('block');
    expect(planAxolotlGillFlutterReveal({ ...AXOLOTL, numberPlateVisible: true }).verdict).toBe('block');
    expect(planQuokkaDawnGrazeReveal({ ...QUOKKA, quokkaDawnGrazeReveals: 2 }).verdict).toBe('block');
    expect(planQuokkaDawnGrazeReveal({ ...QUOKKA, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planQuokkaDawnGrazeReveal({ ...QUOKKA, facesVisible: undefined }).verdict).toBe('block');
    expect(planQuokkaDawnGrazeReveal({ ...QUOKKA, numberPlateVisible: true }).verdict).toBe('block');
    expect(planQuokkaDawnGrazeReveal({ ...QUOKKA, addressVisible: undefined }).verdict).toBe('block');
    expect(planQuokkaDawnGrazeReveal({ ...QUOKKA, payoffLine: QUOKKA.captionText, onScreenCaption: QUOKKA.captionText }).verdict).toBe('block');
    expect(planNarwhalIceLeadReveal({ ...NARWHAL, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planNarwhalIceLeadReveal({ ...NARWHAL, facesVisible: undefined }).verdict).toBe('block');
    expect(planNarwhalIceLeadReveal({ ...NARWHAL, numberPlateVisible: true }).verdict).toBe('block');
    expect(planNarwhalIceLeadReveal({ ...NARWHAL, addressVisible: undefined }).verdict).toBe('block');
    expect(planNarwhalIceLeadReveal({ ...NARWHAL, narwhalIceLeadReveals: 2 }).verdict).toBe('block');
    expect(planNarwhalIceLeadReveal({ ...NARWHAL, payoffLine: NARWHAL.captionText, onScreenCaption: NARWHAL.captionText }).verdict).toBe('block');
    expect(planPangolinScaleUnfurlReveal({ ...PANGOLIN, pangolinScaleUnfurls: 2 }).verdict).toBe('block');
    expect(planPangolinScaleUnfurlReveal({ ...PANGOLIN, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planPangolinScaleUnfurlReveal({ ...PANGOLIN, addressVisible: true }).verdict).toBe('block');
    expect(planPangolinScaleUnfurlReveal({ ...PANGOLIN, numberPlateVisible: true }).verdict).toBe('block');
    expect(planPangolinScaleUnfurlReveal({ ...PANGOLIN, facesVisible: undefined }).verdict).toBe('block');
    expect(planPangolinScaleUnfurlReveal({ ...PANGOLIN, takes: 3 }).verdict).toBe('block');
    expect(planPangolinScaleUnfurlReveal({ ...PANGOLIN, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planAxolotlGillFlutterReveal({
      ...AXOLOTL, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planPangolinScaleUnfurlReveal({
      ...PANGOLIN, buyerDetail: 'stall pangolin scale unfurl rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Spelled-out phone sequence in buyerDetail blocks.
    expect(planPangolinScaleUnfurlReveal({
      ...PANGOLIN,
      buyerDetail: 'stall pangolin scale unfurl rent 5000 paid nine eight seven six five four',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planAxolotlGillFlutterReveal({
      ...AXOLOTL, captionText: '[stall axolotl gill flutter]',
      onScreenCaption: '[stall axolotl gill flutter]',
    }).verdict).toBe('block');
    expect(planPangolinScaleUnfurlReveal({
      ...PANGOLIN, captionText: 'stall\u200b pangolin scale unfurl, rent 5000 paid',
      onScreenCaption: 'stall\u200b pangolin scale unfurl, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planAxolotlGillFlutterReveal(bad).verdict).toBe('block');
      expect(planQuokkaDawnGrazeReveal(bad).verdict).toBe('block');
      expect(planNarwhalIceLeadReveal(bad).verdict).toBe('block');
      expect(planPangolinScaleUnfurlReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch86 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch86QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'axolotl_gill_flutter_reveal', 'quokka_dawn_graze_reveal',
      'narwhal_ice_lead_reveal', 'pangolin_scale_unfurl_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch86QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch86 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch86QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch86QualityForRun(RUN, {
      ...CTX,
      axolotl: {
        ...AXOLOTL, buyerDetail: 'stall axolotl gill flutter 9999 paid',
        captionText: 'stall axolotl gill flutter 9999 paid',
        onScreenCaption: 'stall axolotl gill flutter 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch86QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch86QualityForRun(run,
        { axolotl: 'junk', pangolin: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch86QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch86QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch86QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('clearance words, getter-safe and bounded inputs block fail-closed', () => {
    // Clearance claim the stake never made.
    expect(planAxolotlGillFlutterReveal({
      ...AXOLOTL, captionText: 'stall axolotl gill flutter licensed 5000 paid',
      onScreenCaption: 'stall axolotl gill flutter licensed 5000 paid',
    }).verdict).toBe('block');
    expect(planPangolinScaleUnfurlReveal({
      ...PANGOLIN, captionText: 'stall pangolin scale unfurl cleared 5000',
      onScreenCaption: 'stall pangolin scale unfurl cleared 5000',
    }).verdict).toBe('block');
    // Throwing getters never escape as throws.
    const evil = { ...AXOLOTL };
    Object.defineProperty(evil, 'captionText', { get() { throw new Error('boom'); } });
    expect(planAxolotlGillFlutterReveal(evil).verdict).toBe('block');
    const evilRun = {};
    Object.defineProperty(evilRun, 'buyerDetail', { get() { throw new Error('boom'); } });
    expect(planBatch86QualityForRun(evilRun, CTX).sections
      .every((x) => x.verdict === 'block')).toBe(true);
    const evilCtx = { axolotl: evil };
    expect(planBatch86QualityForRun(RUN, evilCtx).sections[0].verdict).toBe('block');
    const evilPlan = {};
    Object.defineProperty(evilPlan, 'approvalEffect', { get() { throw new Error('boom'); } });
    expect(batch86QualityAdvisoryLines(evilPlan)[0]).toContain('block');
    // Bounded inputs: oversized text / field count block.
    expect(planAxolotlGillFlutterReveal({
      ...AXOLOTL, buyerDetail: 'stall '.repeat(120),
    }).verdict).toBe('block');
    expect(planAxolotlGillFlutterReveal({
      ...AXOLOTL, captionText: 'stall axolotl gill flutter ' + 'x'.repeat(200),
      onScreenCaption: 'stall axolotl gill flutter ' + 'x'.repeat(200),
    }).verdict).toBe('block');
    const wide: Record<string, unknown> = { ...AXOLOTL };
    for (let i = 0; i < 80; i++) wide[`extra${i}`] = i;
    expect(planAxolotlGillFlutterReveal(wide).verdict).toBe('block');
  });
  test('batch86 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch86Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch86QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch86QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    expect(wiring).toContain('batch86QualityAdvisoryLines');
    expect(wiring).toContain('none_advisory_only');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch86QualityForRun');
    expect(server).toContain('batch85, batch86, batch87, batch88, batch89, batch90, batch91, batch92, batch93, batch94, batch95, batch96, batch97, batch98, batch99, batch100, batch101, batch102, batch103, batch104, batch105, batch106, batch107, batch108, batch109, batch110, batch111, batch112, batch113, batch114, batch115, batch116, batch117, batch118, batch119, batch120, batch121, batch122, batch123, batch124 })');
  });
});
