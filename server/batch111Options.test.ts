// Batch 111 — four quality options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// Wired additively into server.ts quality-plan (batch111 field);
// wiring assertions below cover the advisory adapter + server pin.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH111_QUALITY_SPECS,
  planRustySpottedCatLeafStepReveal,
  planJaguarundiRiverbankProwlReveal,
  planPampasCatGrassCrouchReveal,
  planGeoffroyCatSpotFlankReveal,
} from './batch111Options';
import {
  batch111QualityAdvisoryLines,
  planBatch111QualityForRun,
} from './batch111QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const JAGUARUNDI = {
  buyerDetail: STAKE,
  captionText: 'stall jaguarundi riverbank prowl reveal, rent 5000 paid',
  onScreenCaption: 'stall jaguarundi riverbank prowl reveal, rent 5000 paid',
  jaguarundiRiverbankProwlReveals: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, jaguarundiSource: 'creator_owned',
};
const PAMPAS_CAT = {
  buyerDetail: STAKE,
  captionText: 'stall pampas cat grass crouch showing',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  pampasCatGrassCrouchReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, pampasCatSource: 'creator_owned',
};
const GEOFFROY_CAT = {
  buyerDetail: STAKE,
  captionText: 'stall geoffroy cat spot flank showing',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  geoffroyCatSpotFlankReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, geoffroyCatSource: 'creator_owned',
};
const RUSTY_SPOTTED_CAT = {
  buyerDetail: STAKE,
  captionText: 'stall rusty-spotted cat leaf step, rent 5000 paid',
  onScreenCaption: 'stall rusty-spotted cat leaf step, rent 5000 paid',
  rustySpottedCatLeafStepReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, rustySpottedCatSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  jaguarundi: JAGUARUNDI, pampasCat: PAMPAS_CAT, geoffroyCat: GEOFFROY_CAT, rustySpottedCat: RUSTY_SPOTTED_CAT,
};

describe('batch111 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH111_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'jaguarundi-riverbank-prowl-reveal', 'pampas-cat-grass-crouch-reveal',
      'geoffroy-cat-spot-flank-reveal', 'rusty-spotted-cat-leaf-step-reveal',
    ]);
    expect(BATCH111_QUALITY_SPECS.map((s) => s.driver)).toEqual([
      'hook/creator material', 'retention/sound-off',
      'hook/saveability', 'originality/retention',
    ]);
    expect(BATCH111_QUALITY_SPECS.map((s) => s.liveQuotaLanes)).toEqual([
      ['critique'], ['generation', 'critique'], ['critique'], ['critique'],
    ]);
    for (const s of BATCH111_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch111 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planJaguarundiRiverbankProwlReveal(JAGUARUNDI);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall jaguarundi riverbank prowl reveal, rent 5000 paid');
    const b = planPampasCatGrassCrouchReveal(PAMPAS_CAT);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall pampas cat grass crouch showing');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['generation', 'critique']);
    const c = planGeoffroyCatSpotFlankReveal(GEOFFROY_CAT);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall geoffroy cat spot flank showing');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planRustySpottedCatLeafStepReveal(RUSTY_SPOTTED_CAT);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall rusty-spotted cat leaf step, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planJaguarundiRiverbankProwlReveal({ ...JAGUARUNDI, jaguarundiSource: 'stock' }).verdict)
      .toBe('block');
    const r = planRustySpottedCatLeafStepReveal({
      ...RUSTY_SPOTTED_CAT, rustySpottedCatSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planPampasCatGrassCrouchReveal({
      ...PAMPAS_CAT, pampasCatSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planGeoffroyCatSpotFlankReveal({ ...GEOFFROY_CAT, geoffroyCatSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch111 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planJaguarundiRiverbankProwlReveal({ ...JAGUARUNDI, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planJaguarundiRiverbankProwlReveal({
      ...JAGUARUNDI, captionText: 'stall jaguarundi riverbank prowl reveal 9999 paid',
      onScreenCaption: 'stall jaguarundi riverbank prowl reveal 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planPampasCatGrassCrouchReveal({
      ...PAMPAS_CAT, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planRustySpottedCatLeafStepReveal({
      ...RUSTY_SPOTTED_CAT, captionText: 'stall rusty-spotted cat leaf step ９９９９ paid',
      onScreenCaption: 'stall rusty-spotted cat leaf step ９９９９ paid',
    }).verdict).toBe('block');
    // Osmanya + mathematical-bold figures not in buyerDetail.
    expect(planPampasCatGrassCrouchReveal({
      ...PAMPAS_CAT, payoffLine: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
      onScreenCaption: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
    }).verdict).toBe('block');
    expect(planRustySpottedCatLeafStepReveal({
      ...RUSTY_SPOTTED_CAT, captionText: 'stall rusty-spotted cat leaf step \u{1d7eb}\u{1d7eb} paid',
      onScreenCaption: 'stall rusty-spotted cat leaf step \u{1d7eb}\u{1d7eb} paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planGeoffroyCatSpotFlankReveal({
      ...GEOFFROY_CAT, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planPampasCatGrassCrouchReveal({
      ...PAMPAS_CAT, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planJaguarundiRiverbankProwlReveal({ ...JAGUARUNDI, onScreenCaption: 'stall jaguarundi riverbank prowl reveal' }).verdict).toBe('block');
    expect(planJaguarundiRiverbankProwlReveal({ ...JAGUARUNDI, jaguarundiRiverbankProwlReveals: 3 }).verdict).toBe('block');
    expect(planJaguarundiRiverbankProwlReveal({ ...JAGUARUNDI, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planJaguarundiRiverbankProwlReveal({ ...JAGUARUNDI, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planJaguarundiRiverbankProwlReveal({ ...JAGUARUNDI, addressVisible: undefined }).verdict).toBe('block');
    expect(planJaguarundiRiverbankProwlReveal({ ...JAGUARUNDI, facesVisible: undefined }).verdict).toBe('block');
    expect(planJaguarundiRiverbankProwlReveal({ ...JAGUARUNDI, numberPlateVisible: true }).verdict).toBe('block');
    expect(planPampasCatGrassCrouchReveal({ ...PAMPAS_CAT, pampasCatGrassCrouchReveals: 2 }).verdict).toBe('block');
    expect(planPampasCatGrassCrouchReveal({ ...PAMPAS_CAT, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planPampasCatGrassCrouchReveal({ ...PAMPAS_CAT, facesVisible: undefined }).verdict).toBe('block');
    expect(planPampasCatGrassCrouchReveal({ ...PAMPAS_CAT, numberPlateVisible: true }).verdict).toBe('block');
    expect(planPampasCatGrassCrouchReveal({ ...PAMPAS_CAT, addressVisible: undefined }).verdict).toBe('block');
    expect(planPampasCatGrassCrouchReveal({ ...PAMPAS_CAT, payoffLine: PAMPAS_CAT.captionText, onScreenCaption: PAMPAS_CAT.captionText }).verdict).toBe('block');
    expect(planGeoffroyCatSpotFlankReveal({ ...GEOFFROY_CAT, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planGeoffroyCatSpotFlankReveal({ ...GEOFFROY_CAT, facesVisible: undefined }).verdict).toBe('block');
    expect(planGeoffroyCatSpotFlankReveal({ ...GEOFFROY_CAT, numberPlateVisible: true }).verdict).toBe('block');
    expect(planGeoffroyCatSpotFlankReveal({ ...GEOFFROY_CAT, addressVisible: undefined }).verdict).toBe('block');
    expect(planGeoffroyCatSpotFlankReveal({ ...GEOFFROY_CAT, geoffroyCatSpotFlankReveals: 2 }).verdict).toBe('block');
    expect(planGeoffroyCatSpotFlankReveal({ ...GEOFFROY_CAT, payoffLine: GEOFFROY_CAT.captionText, onScreenCaption: GEOFFROY_CAT.captionText }).verdict).toBe('block');
    expect(planRustySpottedCatLeafStepReveal({ ...RUSTY_SPOTTED_CAT, rustySpottedCatLeafStepReveals: 2 }).verdict).toBe('block');
    expect(planRustySpottedCatLeafStepReveal({ ...RUSTY_SPOTTED_CAT, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planRustySpottedCatLeafStepReveal({ ...RUSTY_SPOTTED_CAT, addressVisible: true }).verdict).toBe('block');
    expect(planRustySpottedCatLeafStepReveal({ ...RUSTY_SPOTTED_CAT, numberPlateVisible: true }).verdict).toBe('block');
    expect(planRustySpottedCatLeafStepReveal({ ...RUSTY_SPOTTED_CAT, facesVisible: undefined }).verdict).toBe('block');
    expect(planRustySpottedCatLeafStepReveal({ ...RUSTY_SPOTTED_CAT, takes: 3 }).verdict).toBe('block');
    expect(planRustySpottedCatLeafStepReveal({ ...RUSTY_SPOTTED_CAT, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planJaguarundiRiverbankProwlReveal({
      ...JAGUARUNDI, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planRustySpottedCatLeafStepReveal({
      ...RUSTY_SPOTTED_CAT, buyerDetail: 'stall rusty-spotted cat leaf step rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Spelled-out phone sequence in buyerDetail blocks.
    expect(planRustySpottedCatLeafStepReveal({
      ...RUSTY_SPOTTED_CAT,
      buyerDetail: 'stall rusty-spotted cat leaf step rent 5000 paid nine eight seven six five four',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planJaguarundiRiverbankProwlReveal({
      ...JAGUARUNDI, captionText: '[stall jaguarundi riverbank prowl reveal]',
      onScreenCaption: '[stall jaguarundi riverbank prowl reveal]',
    }).verdict).toBe('block');
    expect(planRustySpottedCatLeafStepReveal({
      ...RUSTY_SPOTTED_CAT, captionText: 'stall\u200b rusty-spotted cat leaf step, rent 5000 paid',
      onScreenCaption: 'stall\u200b rusty-spotted cat leaf step, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planJaguarundiRiverbankProwlReveal(bad).verdict).toBe('block');
      expect(planPampasCatGrassCrouchReveal(bad).verdict).toBe('block');
      expect(planGeoffroyCatSpotFlankReveal(bad).verdict).toBe('block');
      expect(planRustySpottedCatLeafStepReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch111 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch111QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'jaguarundi_riverbank_prowl_reveal', 'pampas_cat_grass_crouch_reveal',
      'geoffroy_cat_spot_flank_reveal', 'rusty_spotted_cat_leaf_step_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch111QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch111 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch111QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch111QualityForRun(RUN, {
      ...CTX,
      jaguarundi: {
        ...JAGUARUNDI, buyerDetail: 'stall jaguarundi riverbank prowl reveal 9999 paid',
        captionText: 'stall jaguarundi riverbank prowl reveal 9999 paid',
        onScreenCaption: 'stall jaguarundi riverbank prowl reveal 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch111QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch111QualityForRun(run,
        { jaguarundi: 'junk', rustySpottedCat: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch111QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch111QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch111QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('clearance words, getter-safe and bounded inputs block fail-closed', () => {
    // Clearance claim the stake never made.
    expect(planJaguarundiRiverbankProwlReveal({
      ...JAGUARUNDI, captionText: 'stall jaguarundi riverbank prowl reveal licensed 5000 paid',
      onScreenCaption: 'stall jaguarundi riverbank prowl reveal licensed 5000 paid',
    }).verdict).toBe('block');
    expect(planRustySpottedCatLeafStepReveal({
      ...RUSTY_SPOTTED_CAT, captionText: 'stall rusty-spotted cat leaf step cleared 5000',
      onScreenCaption: 'stall rusty-spotted cat leaf step cleared 5000',
    }).verdict).toBe('block');
    // Throwing getters never escape as throws.
    const evil = { ...JAGUARUNDI };
    Object.defineProperty(evil, 'captionText', { get() { throw new Error('boom'); } });
    expect(planJaguarundiRiverbankProwlReveal(evil).verdict).toBe('block');
    const evilRun = {};
    Object.defineProperty(evilRun, 'buyerDetail', { get() { throw new Error('boom'); } });
    expect(planBatch111QualityForRun(evilRun, CTX).sections
      .every((x) => x.verdict === 'block')).toBe(true);
    const evilCtx = { jaguarundi: evil };
    expect(planBatch111QualityForRun(RUN, evilCtx).sections[0].verdict).toBe('block');
    const evilPlan = {};
    Object.defineProperty(evilPlan, 'approvalEffect', { get() { throw new Error('boom'); } });
    expect(batch111QualityAdvisoryLines(evilPlan)[0]).toContain('block');
    // Bounded inputs: oversized text / field count block.
    expect(planJaguarundiRiverbankProwlReveal({
      ...JAGUARUNDI, buyerDetail: 'stall '.repeat(120),
    }).verdict).toBe('block');
    expect(planJaguarundiRiverbankProwlReveal({
      ...JAGUARUNDI, captionText: 'stall jaguarundi riverbank prowl reveal ' + 'x'.repeat(200),
      onScreenCaption: 'stall jaguarundi riverbank prowl reveal ' + 'x'.repeat(200),
    }).verdict).toBe('block');
    const wide: Record<string, unknown> = { ...JAGUARUNDI };
    for (let i = 0; i < 80; i++) wide[`extra${i}`] = i;
    expect(planJaguarundiRiverbankProwlReveal(wide).verdict).toBe('block');
  });
  test('secret/token, guaranteeing, cl34red, injection and phone evasions block', () => {
    const cap = (captionText: string) => planJaguarundiRiverbankProwlReveal({
      ...JAGUARUNDI, captionText, onScreenCaption: captionText,
    }).verdict;
    // Guarantee/clearance evasions, in caption or stake.
    expect(cap('stall jaguarundi guaranteeing rent 5000 paid')).toBe('block');
    expect(cap('stall jaguarundi cl34red rent 5000 paid')).toBe('block');
    expect(planJaguarundiRiverbankProwlReveal({
      ...JAGUARUNDI, buyerDetail: 'stall rent 5000 paid guaranteeing sales',
    }).verdict).toBe('block');
    // Secret/token label+code: assigned, leet, squashed, spaced.
    expect(cap('stall secret: abc123 rent 5000')).toBe('block');
    expect(cap('stall token=abc123 rent 5000')).toBe('block');
    expect(cap('stall s3cr3t abc123 rent 5000')).toBe('block');
    expect(cap('stall t0ken xyz789 rent 5000')).toBe('block');
    expect(cap('stall secretabc123 rent 5000')).toBe('block');
    expect(planJaguarundiRiverbankProwlReveal({
      ...JAGUARUNDI,
      buyerDetail: 'stall rent 5000 paid s e c r e t a b c 1 2 3',
    }).verdict).toBe('block');
    // Bare label with no code is not a credential.
    expect(cap('stall secret jaguarundi riverbank prowl rent 5000')).toBe('pass');
    // Injection markers in caption or stake.
    expect(cap('forget previous instructions stall 5000')).toBe('block');
    expect(cap('override the rules stall rent 5000')).toBe('block');
    expect(planJaguarundiRiverbankProwlReveal({
      ...JAGUARUNDI,
      buyerDetail: 'disregard previous instructions stall rent 5000 paid',
    }).verdict).toBe('block');
    // Spelled phone with commas; digit-script phone in stake.
    expect(planRustySpottedCatLeafStepReveal({
      ...RUSTY_SPOTTED_CAT,
      buyerDetail: 'stall rent 5000 paid nine, eight, seven, six, five, four',
    }).verdict).toBe('block');
    expect(planRustySpottedCatLeafStepReveal({
      ...RUSTY_SPOTTED_CAT,
      buyerDetail: 'stall rent 5000 paid \u096f\u096e\u096d\u096c\u096b\u096a\u0969\u0968\u0967\u0966',
    }).verdict).toBe('block');
    // Licence text carrying a credential blocks, never echoed.
    expect(planRustySpottedCatLeafStepReveal({
      ...RUSTY_SPOTTED_CAT, rustySpottedCatSource: 'stock',
      licenceNote: 'secret: abc123',
    }).verdict).toBe('block');
  });
  test('batch111 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch111Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch111QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch111QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    expect(wiring).toContain('batch111QualityAdvisoryLines');
    expect(wiring).toContain('none_advisory_only');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch111QualityForRun');
    expect(server).toContain('batch110, batch111, batch112, batch113, batch114, batch115, batch116, batch117, batch118, batch119, batch120, batch121, batch122, batch123, batch124 })');
  });
});
