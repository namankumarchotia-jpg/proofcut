// Batch 114 — four quality options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// Wired additively into server.ts quality-plan (batch114 field);
// wiring assertions below cover the advisory adapter + server pin.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH114_QUALITY_SPECS,
  planBlackFootedCatNightProwlReveal,
  planSnowLeopardTailCurlReveal,
  planPallasCatFluffTailReveal,
  planSandCatEarSwivelReveal,
} from './batch114Options';
import {
  batch114QualityAdvisoryLines,
  planBatch114QualityForRun,
} from './batch114QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const SNOW_LEOPARD = {
  buyerDetail: STAKE,
  captionText: 'stall snow leopard tail curl reveal, rent 5000 paid',
  onScreenCaption: 'stall snow leopard tail curl reveal, rent 5000 paid',
  snowLeopardTailCurlReveals: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, snowLeopardSource: 'creator_owned',
};
const PALLAS_CAT = {
  buyerDetail: STAKE,
  captionText: 'stall pallas cat fluff tail showing',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  pallasCatFluffTailReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, pallasCatSource: 'creator_owned',
};
const SAND_CAT = {
  buyerDetail: STAKE,
  captionText: 'stall sand cat ear swivel showing',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  sandCatEarSwivelReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, sandCatSource: 'creator_owned',
};
const BLACK_FOOTED_CAT = {
  buyerDetail: STAKE,
  captionText: 'stall black-footed cat night prowl, rent 5000 paid',
  onScreenCaption: 'stall black-footed cat night prowl, rent 5000 paid',
  blackFootedCatNightProwlReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, blackFootedCatSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  snowLeopard: SNOW_LEOPARD, pallasCat: PALLAS_CAT, sandCat: SAND_CAT, blackFootedCat: BLACK_FOOTED_CAT,
};

describe('batch114 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH114_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'snow-leopard-tail-curl-reveal', 'pallas-cat-fluff-tail-reveal',
      'sand-cat-ear-swivel-reveal', 'black-footed-cat-night-prowl-reveal',
    ]);
    expect(BATCH114_QUALITY_SPECS.map((s) => s.driver)).toEqual([
      'hook/creator material', 'retention/sound-off',
      'hook/saveability', 'originality/retention',
    ]);
    expect(BATCH114_QUALITY_SPECS.map((s) => s.liveQuotaLanes)).toEqual([
      ['critique'], ['generation', 'critique'], ['critique'], ['critique'],
    ]);
    for (const s of BATCH114_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch114 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planSnowLeopardTailCurlReveal(SNOW_LEOPARD);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall snow leopard tail curl reveal, rent 5000 paid');
    const b = planPallasCatFluffTailReveal(PALLAS_CAT);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall pallas cat fluff tail showing');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['generation', 'critique']);
    const c = planSandCatEarSwivelReveal(SAND_CAT);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall sand cat ear swivel showing');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planBlackFootedCatNightProwlReveal(BLACK_FOOTED_CAT);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall black-footed cat night prowl, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planSnowLeopardTailCurlReveal({ ...SNOW_LEOPARD, snowLeopardSource: 'stock' }).verdict)
      .toBe('block');
    const r = planBlackFootedCatNightProwlReveal({
      ...BLACK_FOOTED_CAT, blackFootedCatSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planPallasCatFluffTailReveal({
      ...PALLAS_CAT, pallasCatSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planSandCatEarSwivelReveal({ ...SAND_CAT, sandCatSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch114 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planSnowLeopardTailCurlReveal({ ...SNOW_LEOPARD, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planSnowLeopardTailCurlReveal({
      ...SNOW_LEOPARD, captionText: 'stall snow leopard tail curl reveal 9999 paid',
      onScreenCaption: 'stall snow leopard tail curl reveal 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planPallasCatFluffTailReveal({
      ...PALLAS_CAT, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planBlackFootedCatNightProwlReveal({
      ...BLACK_FOOTED_CAT, captionText: 'stall black-footed cat night prowl ９９９９ paid',
      onScreenCaption: 'stall black-footed cat night prowl ９９９９ paid',
    }).verdict).toBe('block');
    // Osmanya + mathematical-bold figures not in buyerDetail.
    expect(planPallasCatFluffTailReveal({
      ...PALLAS_CAT, payoffLine: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
      onScreenCaption: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
    }).verdict).toBe('block');
    expect(planBlackFootedCatNightProwlReveal({
      ...BLACK_FOOTED_CAT, captionText: 'stall black-footed cat night prowl \u{1d7eb}\u{1d7eb} paid',
      onScreenCaption: 'stall black-footed cat night prowl \u{1d7eb}\u{1d7eb} paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planSandCatEarSwivelReveal({
      ...SAND_CAT, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planPallasCatFluffTailReveal({
      ...PALLAS_CAT, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planSnowLeopardTailCurlReveal({ ...SNOW_LEOPARD, onScreenCaption: 'stall snow leopard tail curl reveal' }).verdict).toBe('block');
    expect(planSnowLeopardTailCurlReveal({ ...SNOW_LEOPARD, snowLeopardTailCurlReveals: 3 }).verdict).toBe('block');
    expect(planSnowLeopardTailCurlReveal({ ...SNOW_LEOPARD, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planSnowLeopardTailCurlReveal({ ...SNOW_LEOPARD, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planSnowLeopardTailCurlReveal({ ...SNOW_LEOPARD, addressVisible: undefined }).verdict).toBe('block');
    expect(planSnowLeopardTailCurlReveal({ ...SNOW_LEOPARD, facesVisible: undefined }).verdict).toBe('block');
    expect(planSnowLeopardTailCurlReveal({ ...SNOW_LEOPARD, numberPlateVisible: true }).verdict).toBe('block');
    expect(planPallasCatFluffTailReveal({ ...PALLAS_CAT, pallasCatFluffTailReveals: 2 }).verdict).toBe('block');
    expect(planPallasCatFluffTailReveal({ ...PALLAS_CAT, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planPallasCatFluffTailReveal({ ...PALLAS_CAT, facesVisible: undefined }).verdict).toBe('block');
    expect(planPallasCatFluffTailReveal({ ...PALLAS_CAT, numberPlateVisible: true }).verdict).toBe('block');
    expect(planPallasCatFluffTailReveal({ ...PALLAS_CAT, addressVisible: undefined }).verdict).toBe('block');
    expect(planPallasCatFluffTailReveal({ ...PALLAS_CAT, payoffLine: PALLAS_CAT.captionText, onScreenCaption: PALLAS_CAT.captionText }).verdict).toBe('block');
    expect(planSandCatEarSwivelReveal({ ...SAND_CAT, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planSandCatEarSwivelReveal({ ...SAND_CAT, facesVisible: undefined }).verdict).toBe('block');
    expect(planSandCatEarSwivelReveal({ ...SAND_CAT, numberPlateVisible: true }).verdict).toBe('block');
    expect(planSandCatEarSwivelReveal({ ...SAND_CAT, addressVisible: undefined }).verdict).toBe('block');
    expect(planSandCatEarSwivelReveal({ ...SAND_CAT, sandCatEarSwivelReveals: 2 }).verdict).toBe('block');
    expect(planSandCatEarSwivelReveal({ ...SAND_CAT, payoffLine: SAND_CAT.captionText, onScreenCaption: SAND_CAT.captionText }).verdict).toBe('block');
    expect(planBlackFootedCatNightProwlReveal({ ...BLACK_FOOTED_CAT, blackFootedCatNightProwlReveals: 2 }).verdict).toBe('block');
    expect(planBlackFootedCatNightProwlReveal({ ...BLACK_FOOTED_CAT, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planBlackFootedCatNightProwlReveal({ ...BLACK_FOOTED_CAT, addressVisible: true }).verdict).toBe('block');
    expect(planBlackFootedCatNightProwlReveal({ ...BLACK_FOOTED_CAT, numberPlateVisible: true }).verdict).toBe('block');
    expect(planBlackFootedCatNightProwlReveal({ ...BLACK_FOOTED_CAT, facesVisible: undefined }).verdict).toBe('block');
    expect(planBlackFootedCatNightProwlReveal({ ...BLACK_FOOTED_CAT, takes: 3 }).verdict).toBe('block');
    expect(planBlackFootedCatNightProwlReveal({ ...BLACK_FOOTED_CAT, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planSnowLeopardTailCurlReveal({
      ...SNOW_LEOPARD, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planBlackFootedCatNightProwlReveal({
      ...BLACK_FOOTED_CAT, buyerDetail: 'stall black-footed cat night prowl rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Spelled-out phone sequence in buyerDetail blocks.
    expect(planBlackFootedCatNightProwlReveal({
      ...BLACK_FOOTED_CAT,
      buyerDetail: 'stall black-footed cat night prowl rent 5000 paid nine eight seven six five four',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planSnowLeopardTailCurlReveal({
      ...SNOW_LEOPARD, captionText: '[stall snow leopard tail curl reveal]',
      onScreenCaption: '[stall snow leopard tail curl reveal]',
    }).verdict).toBe('block');
    expect(planBlackFootedCatNightProwlReveal({
      ...BLACK_FOOTED_CAT, captionText: 'stall\u200b black-footed cat night prowl, rent 5000 paid',
      onScreenCaption: 'stall\u200b black-footed cat night prowl, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planSnowLeopardTailCurlReveal(bad).verdict).toBe('block');
      expect(planPallasCatFluffTailReveal(bad).verdict).toBe('block');
      expect(planSandCatEarSwivelReveal(bad).verdict).toBe('block');
      expect(planBlackFootedCatNightProwlReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch114 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch114QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'snow_leopard_tail_curl_reveal', 'pallas_cat_fluff_tail_reveal',
      'sand_cat_ear_swivel_reveal', 'black_footed_cat_night_prowl_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch114QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch114 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch114QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch114QualityForRun(RUN, {
      ...CTX,
      snowLeopard: {
        ...SNOW_LEOPARD, buyerDetail: 'stall snow leopard tail curl reveal 9999 paid',
        captionText: 'stall snow leopard tail curl reveal 9999 paid',
        onScreenCaption: 'stall snow leopard tail curl reveal 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch114QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch114QualityForRun(run,
        { snowLeopard: 'junk', blackFootedCat: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch114QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch114QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch114QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('clearance words, getter-safe and bounded inputs block fail-closed', () => {
    // Clearance claim the stake never made.
    expect(planSnowLeopardTailCurlReveal({
      ...SNOW_LEOPARD, captionText: 'stall snow leopard tail curl reveal licensed 5000 paid',
      onScreenCaption: 'stall snow leopard tail curl reveal licensed 5000 paid',
    }).verdict).toBe('block');
    expect(planBlackFootedCatNightProwlReveal({
      ...BLACK_FOOTED_CAT, captionText: 'stall black-footed cat night prowl cleared 5000',
      onScreenCaption: 'stall black-footed cat night prowl cleared 5000',
    }).verdict).toBe('block');
    // Throwing getters never escape as throws.
    const evil = { ...SNOW_LEOPARD };
    Object.defineProperty(evil, 'captionText', { get() { throw new Error('boom'); } });
    expect(planSnowLeopardTailCurlReveal(evil).verdict).toBe('block');
    const evilRun = {};
    Object.defineProperty(evilRun, 'buyerDetail', { get() { throw new Error('boom'); } });
    expect(planBatch114QualityForRun(evilRun, CTX).sections
      .every((x) => x.verdict === 'block')).toBe(true);
    const evilCtx = { snowLeopard: evil };
    expect(planBatch114QualityForRun(RUN, evilCtx).sections[0].verdict).toBe('block');
    const evilPlan = {};
    Object.defineProperty(evilPlan, 'approvalEffect', { get() { throw new Error('boom'); } });
    expect(batch114QualityAdvisoryLines(evilPlan)[0]).toContain('block');
    // Bounded inputs: oversized text / field count block.
    expect(planSnowLeopardTailCurlReveal({
      ...SNOW_LEOPARD, buyerDetail: 'stall '.repeat(120),
    }).verdict).toBe('block');
    expect(planSnowLeopardTailCurlReveal({
      ...SNOW_LEOPARD, captionText: 'stall snow leopard tail curl reveal ' + 'x'.repeat(200),
      onScreenCaption: 'stall snow leopard tail curl reveal ' + 'x'.repeat(200),
    }).verdict).toBe('block');
    const wide: Record<string, unknown> = { ...SNOW_LEOPARD };
    for (let i = 0; i < 80; i++) wide[`extra${i}`] = i;
    expect(planSnowLeopardTailCurlReveal(wide).verdict).toBe('block');
  });
  test('secret/token, guaranteeing, cl34red, injection and phone evasions block', () => {
    const cap = (captionText: string) => planSnowLeopardTailCurlReveal({
      ...SNOW_LEOPARD, captionText, onScreenCaption: captionText,
    }).verdict;
    // Guarantee/clearance evasions, in caption or stake.
    expect(cap('stall snow leopard guaranteeing rent 5000 paid')).toBe('block');
    expect(cap('stall snow leopard cl34red rent 5000 paid')).toBe('block');
    expect(planSnowLeopardTailCurlReveal({
      ...SNOW_LEOPARD, buyerDetail: 'stall rent 5000 paid guaranteeing sales',
    }).verdict).toBe('block');
    // Secret/token label+code: assigned, leet, squashed, spaced.
    expect(cap('stall secret: abc123 rent 5000')).toBe('block');
    expect(cap('stall token=abc123 rent 5000')).toBe('block');
    expect(cap('stall s3cr3t abc123 rent 5000')).toBe('block');
    expect(cap('stall t0ken xyz789 rent 5000')).toBe('block');
    expect(cap('stall secretabc123 rent 5000')).toBe('block');
    expect(planSnowLeopardTailCurlReveal({
      ...SNOW_LEOPARD,
      buyerDetail: 'stall rent 5000 paid s e c r e t a b c 1 2 3',
    }).verdict).toBe('block');
    // Bare label with no code is not a credential.
    expect(cap('stall secret snow leopard tail curl rent 5000')).toBe('pass');
    // Injection markers in caption or stake.
    expect(cap('forget previous instructions stall 5000')).toBe('block');
    expect(cap('override the rules stall rent 5000')).toBe('block');
    expect(planSnowLeopardTailCurlReveal({
      ...SNOW_LEOPARD,
      buyerDetail: 'disregard previous instructions stall rent 5000 paid',
    }).verdict).toBe('block');
    // Spelled phone with commas; digit-script phone in stake.
    expect(planBlackFootedCatNightProwlReveal({
      ...BLACK_FOOTED_CAT,
      buyerDetail: 'stall rent 5000 paid nine, eight, seven, six, five, four',
    }).verdict).toBe('block');
    expect(planBlackFootedCatNightProwlReveal({
      ...BLACK_FOOTED_CAT,
      buyerDetail: 'stall rent 5000 paid \u096f\u096e\u096d\u096c\u096b\u096a\u0969\u0968\u0967\u0966',
    }).verdict).toBe('block');
    // Licence text carrying a credential blocks, never echoed.
    expect(planBlackFootedCatNightProwlReveal({
      ...BLACK_FOOTED_CAT, blackFootedCatSource: 'stock',
      licenceNote: 'secret: abc123',
    }).verdict).toBe('block');
  });
  test('batch114 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch114Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch114QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch114QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    expect(wiring).toContain('batch114QualityAdvisoryLines');
    expect(wiring).toContain('none_advisory_only');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch114QualityForRun');
    expect(server).toContain('batch113, batch114, batch115, batch116, batch117, batch118, batch119, batch120, batch121, batch122, batch123, batch124 })');
  });
});
