// Batch 108 — four quality options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// Wired additively into server.ts quality-plan (batch108 field);
// wiring assertions below cover the advisory adapter + server pin.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH108_QUALITY_SPECS,
  planWombatBurrowTurnReveal,
  planFossaShoulderProwlReveal,
  planBilbyEarTwitchReveal,
  planBandicootNoseSniffReveal,
} from './batch108Options';
import {
  batch108QualityAdvisoryLines,
  planBatch108QualityForRun,
} from './batch108QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const FOSSA = {
  buyerDetail: STAKE,
  captionText: 'stall fossa shoulder prowl reveal, rent 5000 paid',
  onScreenCaption: 'stall fossa shoulder prowl reveal, rent 5000 paid',
  fossaShoulderProwlReveals: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, fossaSource: 'creator_owned',
};
const BILBY = {
  buyerDetail: STAKE,
  captionText: 'stall bilby ear twitch showing',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  bilbyEarTwitchReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, bilbySource: 'creator_owned',
};
const BANDICOOT = {
  buyerDetail: STAKE,
  captionText: 'stall bandicoot nose sniff showing',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  bandicootNoseSniffReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, bandicootSource: 'creator_owned',
};
const WOMBAT = {
  buyerDetail: STAKE,
  captionText: 'stall wombat burrow turn, rent 5000 paid',
  onScreenCaption: 'stall wombat burrow turn, rent 5000 paid',
  wombatBurrowTurnReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, wombatSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  fossa: FOSSA, bilby: BILBY, bandicoot: BANDICOOT, wombat: WOMBAT,
};

describe('batch108 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH108_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'fossa-shoulder-prowl-reveal', 'bilby-ear-twitch-reveal',
      'bandicoot-nose-sniff-reveal', 'wombat-burrow-turn-reveal',
    ]);
    expect(BATCH108_QUALITY_SPECS.map((s) => s.driver)).toEqual([
      'hook/creator material', 'retention/sound-off',
      'hook/saveability', 'originality/retention',
    ]);
    expect(BATCH108_QUALITY_SPECS.map((s) => s.liveQuotaLanes)).toEqual([
      ['critique'], ['generation', 'critique'], ['critique'], ['critique'],
    ]);
    for (const s of BATCH108_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch108 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planFossaShoulderProwlReveal(FOSSA);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall fossa shoulder prowl reveal, rent 5000 paid');
    const b = planBilbyEarTwitchReveal(BILBY);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall bilby ear twitch showing');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['generation', 'critique']);
    const c = planBandicootNoseSniffReveal(BANDICOOT);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall bandicoot nose sniff showing');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planWombatBurrowTurnReveal(WOMBAT);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall wombat burrow turn, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planFossaShoulderProwlReveal({ ...FOSSA, fossaSource: 'stock' }).verdict)
      .toBe('block');
    const r = planWombatBurrowTurnReveal({
      ...WOMBAT, wombatSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planBilbyEarTwitchReveal({
      ...BILBY, bilbySource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planBandicootNoseSniffReveal({ ...BANDICOOT, bandicootSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch108 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planFossaShoulderProwlReveal({ ...FOSSA, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planFossaShoulderProwlReveal({
      ...FOSSA, captionText: 'stall fossa shoulder prowl reveal 9999 paid',
      onScreenCaption: 'stall fossa shoulder prowl reveal 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planBilbyEarTwitchReveal({
      ...BILBY, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planWombatBurrowTurnReveal({
      ...WOMBAT, captionText: 'stall wombat burrow turn ９９９９ paid',
      onScreenCaption: 'stall wombat burrow turn ９９９９ paid',
    }).verdict).toBe('block');
    // Osmanya + mathematical-bold figures not in buyerDetail.
    expect(planBilbyEarTwitchReveal({
      ...BILBY, payoffLine: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
      onScreenCaption: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
    }).verdict).toBe('block');
    expect(planWombatBurrowTurnReveal({
      ...WOMBAT, captionText: 'stall wombat burrow turn \u{1d7eb}\u{1d7eb} paid',
      onScreenCaption: 'stall wombat burrow turn \u{1d7eb}\u{1d7eb} paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planBandicootNoseSniffReveal({
      ...BANDICOOT, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planBilbyEarTwitchReveal({
      ...BILBY, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planFossaShoulderProwlReveal({ ...FOSSA, onScreenCaption: 'stall fossa shoulder prowl reveal' }).verdict).toBe('block');
    expect(planFossaShoulderProwlReveal({ ...FOSSA, fossaShoulderProwlReveals: 3 }).verdict).toBe('block');
    expect(planFossaShoulderProwlReveal({ ...FOSSA, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planFossaShoulderProwlReveal({ ...FOSSA, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planFossaShoulderProwlReveal({ ...FOSSA, addressVisible: undefined }).verdict).toBe('block');
    expect(planFossaShoulderProwlReveal({ ...FOSSA, facesVisible: undefined }).verdict).toBe('block');
    expect(planFossaShoulderProwlReveal({ ...FOSSA, numberPlateVisible: true }).verdict).toBe('block');
    expect(planBilbyEarTwitchReveal({ ...BILBY, bilbyEarTwitchReveals: 2 }).verdict).toBe('block');
    expect(planBilbyEarTwitchReveal({ ...BILBY, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planBilbyEarTwitchReveal({ ...BILBY, facesVisible: undefined }).verdict).toBe('block');
    expect(planBilbyEarTwitchReveal({ ...BILBY, numberPlateVisible: true }).verdict).toBe('block');
    expect(planBilbyEarTwitchReveal({ ...BILBY, addressVisible: undefined }).verdict).toBe('block');
    expect(planBilbyEarTwitchReveal({ ...BILBY, payoffLine: BILBY.captionText, onScreenCaption: BILBY.captionText }).verdict).toBe('block');
    expect(planBandicootNoseSniffReveal({ ...BANDICOOT, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planBandicootNoseSniffReveal({ ...BANDICOOT, facesVisible: undefined }).verdict).toBe('block');
    expect(planBandicootNoseSniffReveal({ ...BANDICOOT, numberPlateVisible: true }).verdict).toBe('block');
    expect(planBandicootNoseSniffReveal({ ...BANDICOOT, addressVisible: undefined }).verdict).toBe('block');
    expect(planBandicootNoseSniffReveal({ ...BANDICOOT, bandicootNoseSniffReveals: 2 }).verdict).toBe('block');
    expect(planBandicootNoseSniffReveal({ ...BANDICOOT, payoffLine: BANDICOOT.captionText, onScreenCaption: BANDICOOT.captionText }).verdict).toBe('block');
    expect(planWombatBurrowTurnReveal({ ...WOMBAT, wombatBurrowTurnReveals: 2 }).verdict).toBe('block');
    expect(planWombatBurrowTurnReveal({ ...WOMBAT, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planWombatBurrowTurnReveal({ ...WOMBAT, addressVisible: true }).verdict).toBe('block');
    expect(planWombatBurrowTurnReveal({ ...WOMBAT, numberPlateVisible: true }).verdict).toBe('block');
    expect(planWombatBurrowTurnReveal({ ...WOMBAT, facesVisible: undefined }).verdict).toBe('block');
    expect(planWombatBurrowTurnReveal({ ...WOMBAT, takes: 3 }).verdict).toBe('block');
    expect(planWombatBurrowTurnReveal({ ...WOMBAT, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planFossaShoulderProwlReveal({
      ...FOSSA, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planWombatBurrowTurnReveal({
      ...WOMBAT, buyerDetail: 'stall wombat burrow turn rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Spelled-out phone sequence in buyerDetail blocks.
    expect(planWombatBurrowTurnReveal({
      ...WOMBAT,
      buyerDetail: 'stall wombat burrow turn rent 5000 paid nine eight seven six five four',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planFossaShoulderProwlReveal({
      ...FOSSA, captionText: '[stall fossa shoulder prowl reveal]',
      onScreenCaption: '[stall fossa shoulder prowl reveal]',
    }).verdict).toBe('block');
    expect(planWombatBurrowTurnReveal({
      ...WOMBAT, captionText: 'stall\u200b wombat burrow turn, rent 5000 paid',
      onScreenCaption: 'stall\u200b wombat burrow turn, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planFossaShoulderProwlReveal(bad).verdict).toBe('block');
      expect(planBilbyEarTwitchReveal(bad).verdict).toBe('block');
      expect(planBandicootNoseSniffReveal(bad).verdict).toBe('block');
      expect(planWombatBurrowTurnReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch108 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch108QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'fossa_shoulder_prowl_reveal', 'bilby_ear_twitch_reveal',
      'bandicoot_nose_sniff_reveal', 'wombat_burrow_turn_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch108QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch108 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch108QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch108QualityForRun(RUN, {
      ...CTX,
      fossa: {
        ...FOSSA, buyerDetail: 'stall fossa shoulder prowl reveal 9999 paid',
        captionText: 'stall fossa shoulder prowl reveal 9999 paid',
        onScreenCaption: 'stall fossa shoulder prowl reveal 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch108QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch108QualityForRun(run,
        { fossa: 'junk', wombat: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch108QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch108QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch108QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('clearance words, getter-safe and bounded inputs block fail-closed', () => {
    // Clearance claim the stake never made.
    expect(planFossaShoulderProwlReveal({
      ...FOSSA, captionText: 'stall fossa shoulder prowl reveal licensed 5000 paid',
      onScreenCaption: 'stall fossa shoulder prowl reveal licensed 5000 paid',
    }).verdict).toBe('block');
    expect(planWombatBurrowTurnReveal({
      ...WOMBAT, captionText: 'stall wombat burrow turn cleared 5000',
      onScreenCaption: 'stall wombat burrow turn cleared 5000',
    }).verdict).toBe('block');
    // Throwing getters never escape as throws.
    const evil = { ...FOSSA };
    Object.defineProperty(evil, 'captionText', { get() { throw new Error('boom'); } });
    expect(planFossaShoulderProwlReveal(evil).verdict).toBe('block');
    const evilRun = {};
    Object.defineProperty(evilRun, 'buyerDetail', { get() { throw new Error('boom'); } });
    expect(planBatch108QualityForRun(evilRun, CTX).sections
      .every((x) => x.verdict === 'block')).toBe(true);
    const evilCtx = { fossa: evil };
    expect(planBatch108QualityForRun(RUN, evilCtx).sections[0].verdict).toBe('block');
    const evilPlan = {};
    Object.defineProperty(evilPlan, 'approvalEffect', { get() { throw new Error('boom'); } });
    expect(batch108QualityAdvisoryLines(evilPlan)[0]).toContain('block');
    // Bounded inputs: oversized text / field count block.
    expect(planFossaShoulderProwlReveal({
      ...FOSSA, buyerDetail: 'stall '.repeat(120),
    }).verdict).toBe('block');
    expect(planFossaShoulderProwlReveal({
      ...FOSSA, captionText: 'stall fossa shoulder prowl reveal ' + 'x'.repeat(200),
      onScreenCaption: 'stall fossa shoulder prowl reveal ' + 'x'.repeat(200),
    }).verdict).toBe('block');
    const wide: Record<string, unknown> = { ...FOSSA };
    for (let i = 0; i < 80; i++) wide[`extra${i}`] = i;
    expect(planFossaShoulderProwlReveal(wide).verdict).toBe('block');
  });
  test('batch108 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch108Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch108QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch108QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    expect(wiring).toContain('batch108QualityAdvisoryLines');
    expect(wiring).toContain('none_advisory_only');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch108QualityForRun');
    expect(server).toContain('batch107, batch108, batch109, batch110, batch111, batch112, batch113, batch114, batch115, batch116, batch117, batch118, batch119, batch120, batch121, batch122, batch123, batch124 })');
  });
});
