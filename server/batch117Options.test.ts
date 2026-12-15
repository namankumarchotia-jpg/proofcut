// Batch 117 — four quality options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// Wired additively into server.ts quality-plan (batch117 field);
// wiring assertions below cover the advisory adapter + server pin.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH117_QUALITY_SPECS,
  planCoatiNoseLiftReveal,
  planAardwolfTermiteLickReveal,
  planPotorooHopTurnReveal,
  planArmadilloShellCurlReveal,
} from './batch117Options';
import {
  batch117QualityAdvisoryLines,
  planBatch117QualityForRun,
} from './batch117QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const AARDWOLF = {
  buyerDetail: STAKE,
  captionText: 'stall aardwolf termite lick reveal, rent 5000 paid',
  onScreenCaption: 'stall aardwolf termite lick reveal, rent 5000 paid',
  aardwolfTermiteLickReveals: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, aardwolfSource: 'creator_owned',
};
const POTOROO = {
  buyerDetail: STAKE,
  captionText: 'stall potoroo hop turn showing',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  potorooHopTurnReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, potorooSource: 'creator_owned',
};
const ARMADILLO = {
  buyerDetail: STAKE,
  captionText: 'stall armadillo shell curl showing',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  armadilloShellCurlReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, armadilloSource: 'creator_owned',
};
const COATI = {
  buyerDetail: STAKE,
  captionText: 'stall coati nose lift, rent 5000 paid',
  onScreenCaption: 'stall coati nose lift, rent 5000 paid',
  coatiNoseLiftReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, coatiSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  aardwolf: AARDWOLF, potoroo: POTOROO, armadillo: ARMADILLO, coati: COATI,
};

describe('batch117 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH117_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'aardwolf-termite-lick-reveal', 'potoroo-hop-turn-reveal',
      'armadillo-shell-curl-reveal', 'coati-nose-lift-reveal',
    ]);
    expect(BATCH117_QUALITY_SPECS.map((s) => s.driver)).toEqual([
      'hook/creator material', 'retention/sound-off',
      'hook/saveability', 'originality/retention',
    ]);
    expect(BATCH117_QUALITY_SPECS.map((s) => s.liveQuotaLanes)).toEqual([
      ['critique'], ['generation', 'critique'], ['critique'], ['critique'],
    ]);
    for (const s of BATCH117_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch117 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planAardwolfTermiteLickReveal(AARDWOLF);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall aardwolf termite lick reveal, rent 5000 paid');
    const b = planPotorooHopTurnReveal(POTOROO);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall potoroo hop turn showing');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['generation', 'critique']);
    const c = planArmadilloShellCurlReveal(ARMADILLO);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall armadillo shell curl showing');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planCoatiNoseLiftReveal(COATI);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall coati nose lift, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planAardwolfTermiteLickReveal({ ...AARDWOLF, aardwolfSource: 'stock' }).verdict)
      .toBe('block');
    const r = planCoatiNoseLiftReveal({
      ...COATI, coatiSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planPotorooHopTurnReveal({
      ...POTOROO, potorooSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planArmadilloShellCurlReveal({ ...ARMADILLO, armadilloSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch117 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planAardwolfTermiteLickReveal({ ...AARDWOLF, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planAardwolfTermiteLickReveal({
      ...AARDWOLF, captionText: 'stall aardwolf termite lick reveal 9999 paid',
      onScreenCaption: 'stall aardwolf termite lick reveal 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planPotorooHopTurnReveal({
      ...POTOROO, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planCoatiNoseLiftReveal({
      ...COATI, captionText: 'stall coati nose lift ９９９９ paid',
      onScreenCaption: 'stall coati nose lift ９９９９ paid',
    }).verdict).toBe('block');
    // Osmanya + mathematical-bold figures not in buyerDetail.
    expect(planPotorooHopTurnReveal({
      ...POTOROO, payoffLine: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
      onScreenCaption: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
    }).verdict).toBe('block');
    expect(planCoatiNoseLiftReveal({
      ...COATI, captionText: 'stall coati nose lift \u{1d7eb}\u{1d7eb} paid',
      onScreenCaption: 'stall coati nose lift \u{1d7eb}\u{1d7eb} paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planArmadilloShellCurlReveal({
      ...ARMADILLO, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planPotorooHopTurnReveal({
      ...POTOROO, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planAardwolfTermiteLickReveal({ ...AARDWOLF, onScreenCaption: 'stall aardwolf termite lick reveal' }).verdict).toBe('block');
    expect(planAardwolfTermiteLickReveal({ ...AARDWOLF, aardwolfTermiteLickReveals: 3 }).verdict).toBe('block');
    expect(planAardwolfTermiteLickReveal({ ...AARDWOLF, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planAardwolfTermiteLickReveal({ ...AARDWOLF, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planAardwolfTermiteLickReveal({ ...AARDWOLF, addressVisible: undefined }).verdict).toBe('block');
    expect(planAardwolfTermiteLickReveal({ ...AARDWOLF, facesVisible: undefined }).verdict).toBe('block');
    expect(planAardwolfTermiteLickReveal({ ...AARDWOLF, numberPlateVisible: true }).verdict).toBe('block');
    expect(planPotorooHopTurnReveal({ ...POTOROO, potorooHopTurnReveals: 2 }).verdict).toBe('block');
    expect(planPotorooHopTurnReveal({ ...POTOROO, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planPotorooHopTurnReveal({ ...POTOROO, facesVisible: undefined }).verdict).toBe('block');
    expect(planPotorooHopTurnReveal({ ...POTOROO, numberPlateVisible: true }).verdict).toBe('block');
    expect(planPotorooHopTurnReveal({ ...POTOROO, addressVisible: undefined }).verdict).toBe('block');
    expect(planPotorooHopTurnReveal({ ...POTOROO, payoffLine: POTOROO.captionText, onScreenCaption: POTOROO.captionText }).verdict).toBe('block');
    expect(planArmadilloShellCurlReveal({ ...ARMADILLO, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planArmadilloShellCurlReveal({ ...ARMADILLO, facesVisible: undefined }).verdict).toBe('block');
    expect(planArmadilloShellCurlReveal({ ...ARMADILLO, numberPlateVisible: true }).verdict).toBe('block');
    expect(planArmadilloShellCurlReveal({ ...ARMADILLO, addressVisible: undefined }).verdict).toBe('block');
    expect(planArmadilloShellCurlReveal({ ...ARMADILLO, armadilloShellCurlReveals: 2 }).verdict).toBe('block');
    expect(planArmadilloShellCurlReveal({ ...ARMADILLO, payoffLine: ARMADILLO.captionText, onScreenCaption: ARMADILLO.captionText }).verdict).toBe('block');
    expect(planCoatiNoseLiftReveal({ ...COATI, coatiNoseLiftReveals: 2 }).verdict).toBe('block');
    expect(planCoatiNoseLiftReveal({ ...COATI, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planCoatiNoseLiftReveal({ ...COATI, addressVisible: true }).verdict).toBe('block');
    expect(planCoatiNoseLiftReveal({ ...COATI, numberPlateVisible: true }).verdict).toBe('block');
    expect(planCoatiNoseLiftReveal({ ...COATI, facesVisible: undefined }).verdict).toBe('block');
    expect(planCoatiNoseLiftReveal({ ...COATI, takes: 3 }).verdict).toBe('block');
    expect(planCoatiNoseLiftReveal({ ...COATI, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planAardwolfTermiteLickReveal({
      ...AARDWOLF, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planCoatiNoseLiftReveal({
      ...COATI, buyerDetail: 'stall coati nose lift rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Spelled-out phone sequence in buyerDetail blocks.
    expect(planCoatiNoseLiftReveal({
      ...COATI,
      buyerDetail: 'stall coati nose lift rent 5000 paid nine eight seven six five four',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planAardwolfTermiteLickReveal({
      ...AARDWOLF, captionText: '[stall aardwolf termite lick reveal]',
      onScreenCaption: '[stall aardwolf termite lick reveal]',
    }).verdict).toBe('block');
    expect(planCoatiNoseLiftReveal({
      ...COATI, captionText: 'stall\u200b coati nose lift, rent 5000 paid',
      onScreenCaption: 'stall\u200b coati nose lift, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planAardwolfTermiteLickReveal(bad).verdict).toBe('block');
      expect(planPotorooHopTurnReveal(bad).verdict).toBe('block');
      expect(planArmadilloShellCurlReveal(bad).verdict).toBe('block');
      expect(planCoatiNoseLiftReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch117 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch117QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'aardwolf_termite_lick_reveal', 'potoroo_hop_turn_reveal',
      'armadillo_shell_curl_reveal', 'coati_nose_lift_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch117QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch117 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch117QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch117QualityForRun(RUN, {
      ...CTX,
      aardwolf: {
        ...AARDWOLF, buyerDetail: 'stall aardwolf termite lick reveal 9999 paid',
        captionText: 'stall aardwolf termite lick reveal 9999 paid',
        onScreenCaption: 'stall aardwolf termite lick reveal 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch117QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch117QualityForRun(run,
        { aardwolf: 'junk', coati: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch117QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch117QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch117QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('clearance words, getter-safe and bounded inputs block fail-closed', () => {
    // Clearance claim the stake never made.
    expect(planAardwolfTermiteLickReveal({
      ...AARDWOLF, captionText: 'stall aardwolf termite lick reveal licensed 5000 paid',
      onScreenCaption: 'stall aardwolf termite lick reveal licensed 5000 paid',
    }).verdict).toBe('block');
    expect(planCoatiNoseLiftReveal({
      ...COATI, captionText: 'stall coati nose lift cleared 5000',
      onScreenCaption: 'stall coati nose lift cleared 5000',
    }).verdict).toBe('block');
    // Throwing getters never escape as throws.
    const evil = { ...AARDWOLF };
    Object.defineProperty(evil, 'captionText', { get() { throw new Error('boom'); } });
    expect(planAardwolfTermiteLickReveal(evil).verdict).toBe('block');
    const evilRun = {};
    Object.defineProperty(evilRun, 'buyerDetail', { get() { throw new Error('boom'); } });
    expect(planBatch117QualityForRun(evilRun, CTX).sections
      .every((x) => x.verdict === 'block')).toBe(true);
    const evilCtx = { aardwolf: evil };
    expect(planBatch117QualityForRun(RUN, evilCtx).sections[0].verdict).toBe('block');
    const evilPlan = {};
    Object.defineProperty(evilPlan, 'approvalEffect', { get() { throw new Error('boom'); } });
    expect(batch117QualityAdvisoryLines(evilPlan)[0]).toContain('block');
    // Bounded inputs: oversized text / field count block.
    expect(planAardwolfTermiteLickReveal({
      ...AARDWOLF, buyerDetail: 'stall '.repeat(120),
    }).verdict).toBe('block');
    expect(planAardwolfTermiteLickReveal({
      ...AARDWOLF, captionText: 'stall aardwolf termite lick reveal ' + 'x'.repeat(200),
      onScreenCaption: 'stall aardwolf termite lick reveal ' + 'x'.repeat(200),
    }).verdict).toBe('block');
    const wide: Record<string, unknown> = { ...AARDWOLF };
    for (let i = 0; i < 80; i++) wide[`extra${i}`] = i;
    expect(planAardwolfTermiteLickReveal(wide).verdict).toBe('block');
  });
  test('secret/token, guaranteeing, cl34red, injection and phone evasions block', () => {
    const cap = (captionText: string) => planAardwolfTermiteLickReveal({
      ...AARDWOLF, captionText, onScreenCaption: captionText,
    }).verdict;
    // Guarantee/clearance evasions, in caption or stake.
    expect(cap('stall aardwolf guaranteeing rent 5000 paid')).toBe('block');
    expect(cap('stall aardwolf cl34red rent 5000 paid')).toBe('block');
    expect(planAardwolfTermiteLickReveal({
      ...AARDWOLF, buyerDetail: 'stall rent 5000 paid guaranteeing sales',
    }).verdict).toBe('block');
    // Secret/token label+code: assigned, leet, squashed, spaced.
    expect(cap('stall secret: abc123 rent 5000')).toBe('block');
    expect(cap('stall token=abc123 rent 5000')).toBe('block');
    expect(cap('stall s3cr3t abc123 rent 5000')).toBe('block');
    expect(cap('stall t0ken xyz789 rent 5000')).toBe('block');
    expect(cap('stall secretabc123 rent 5000')).toBe('block');
    expect(planAardwolfTermiteLickReveal({
      ...AARDWOLF,
      buyerDetail: 'stall rent 5000 paid s e c r e t a b c 1 2 3',
    }).verdict).toBe('block');
    // Bare label with no code is not a credential.
    expect(cap('stall secret aardwolf termite lick rent 5000')).toBe('pass');
    expect(cap('stall token aardwolf termite lick rent 5000')).toBe('pass');
    // Injection markers in caption or stake.
    expect(cap('forget previous instructions stall 5000')).toBe('block');
    expect(cap('override the rules stall rent 5000')).toBe('block');
    expect(planAardwolfTermiteLickReveal({
      ...AARDWOLF,
      buyerDetail: 'disregard previous instructions stall rent 5000 paid',
    }).verdict).toBe('block');
    // Spelled phone with commas; digit-script phone in stake.
    expect(planCoatiNoseLiftReveal({
      ...COATI,
      buyerDetail: 'stall rent 5000 paid nine, eight, seven, six, five, four',
    }).verdict).toBe('block');
    expect(planCoatiNoseLiftReveal({
      ...COATI,
      buyerDetail: 'stall rent 5000 paid \u096f\u096e\u096d\u096c\u096b\u096a\u0969\u0968\u0967\u0966',
    }).verdict).toBe('block');
    // Licence text carrying a credential blocks, never echoed.
    expect(planCoatiNoseLiftReveal({
      ...COATI, coatiSource: 'stock',
      licenceNote: 'secret: abc123',
    }).verdict).toBe('block');
  });
  test('batch117 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch117Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch117QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch117QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    expect(wiring).toContain('batch117QualityAdvisoryLines');
    expect(wiring).toContain('none_advisory_only');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch117QualityForRun');
    expect(server).toContain('batch116, batch117, batch118, batch119, batch120, batch121, batch122, batch123, batch124 })');
  });
});
