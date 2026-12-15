// Batch 95 — four quality options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// Wired additively into server.ts quality-plan (batch95 field);
// wiring assertions below cover the advisory adapter + server pin.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH95_QUALITY_SPECS,
  planBandicootNoseTwitchReveal,
  planNumbatTongueFlickReveal,
  planQuollSpotFlankReveal,
  planBilbyEarSwivelReveal,
} from './batch95Options';
import {
  batch95QualityAdvisoryLines,
  planBatch95QualityForRun,
} from './batch95QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const NUMBAT = {
  buyerDetail: STAKE,
  captionText: 'stall numbat tongue flick reveal, rent 5000 paid',
  onScreenCaption: 'stall numbat tongue flick reveal, rent 5000 paid',
  numbatTongueFlickReveals: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, numbatSource: 'creator_owned',
};
const QUOLL = {
  buyerDetail: STAKE,
  captionText: 'stall quoll spot flank showing',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  quollSpotFlankReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, quollSource: 'creator_owned',
};
const BILBY = {
  buyerDetail: STAKE,
  captionText: 'stall bilby ear swivel showing',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  bilbyEarSwivelReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, bilbySource: 'creator_owned',
};
const BANDICOOT = {
  buyerDetail: STAKE,
  captionText: 'stall bandicoot nose twitch, rent 5000 paid',
  onScreenCaption: 'stall bandicoot nose twitch, rent 5000 paid',
  bandicootNoseTwitches: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, bandicootSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  numbat: NUMBAT, quoll: QUOLL, bilby: BILBY, bandicoot: BANDICOOT,
};

describe('batch95 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH95_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'numbat-tongue-flick-reveal', 'quoll-spot-flank-reveal',
      'bilby-ear-swivel-reveal', 'bandicoot-nose-twitch-reveal',
    ]);
    expect(BATCH95_QUALITY_SPECS.map((s) => s.driver)).toEqual([
      'hook/creator material', 'retention/sound-off',
      'hook/saveability', 'originality/retention',
    ]);
    expect(BATCH95_QUALITY_SPECS.map((s) => s.liveQuotaLanes)).toEqual([
      ['critique'], ['generation', 'critique'], ['critique'], ['critique'],
    ]);
    for (const s of BATCH95_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch95 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planNumbatTongueFlickReveal(NUMBAT);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall numbat tongue flick reveal, rent 5000 paid');
    const b = planQuollSpotFlankReveal(QUOLL);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall quoll spot flank showing');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['generation', 'critique']);
    const c = planBilbyEarSwivelReveal(BILBY);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall bilby ear swivel showing');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planBandicootNoseTwitchReveal(BANDICOOT);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall bandicoot nose twitch, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planNumbatTongueFlickReveal({ ...NUMBAT, numbatSource: 'stock' }).verdict)
      .toBe('block');
    const r = planBandicootNoseTwitchReveal({
      ...BANDICOOT, bandicootSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planQuollSpotFlankReveal({
      ...QUOLL, quollSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planBilbyEarSwivelReveal({ ...BILBY, bilbySource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch95 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planNumbatTongueFlickReveal({ ...NUMBAT, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planNumbatTongueFlickReveal({
      ...NUMBAT, captionText: 'stall numbat tongue flick reveal 9999 paid',
      onScreenCaption: 'stall numbat tongue flick reveal 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planQuollSpotFlankReveal({
      ...QUOLL, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planBandicootNoseTwitchReveal({
      ...BANDICOOT, captionText: 'stall bandicoot nose twitch ９９９９ paid',
      onScreenCaption: 'stall bandicoot nose twitch ９９９９ paid',
    }).verdict).toBe('block');
    // Osmanya + mathematical-bold figures not in buyerDetail.
    expect(planQuollSpotFlankReveal({
      ...QUOLL, payoffLine: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
      onScreenCaption: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
    }).verdict).toBe('block');
    expect(planBandicootNoseTwitchReveal({
      ...BANDICOOT, captionText: 'stall bandicoot nose twitch \u{1d7eb}\u{1d7eb} paid',
      onScreenCaption: 'stall bandicoot nose twitch \u{1d7eb}\u{1d7eb} paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planBilbyEarSwivelReveal({
      ...BILBY, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planQuollSpotFlankReveal({
      ...QUOLL, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planNumbatTongueFlickReveal({ ...NUMBAT, onScreenCaption: 'stall numbat tongue flick reveal' }).verdict).toBe('block');
    expect(planNumbatTongueFlickReveal({ ...NUMBAT, numbatTongueFlickReveals: 3 }).verdict).toBe('block');
    expect(planNumbatTongueFlickReveal({ ...NUMBAT, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planNumbatTongueFlickReveal({ ...NUMBAT, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planNumbatTongueFlickReveal({ ...NUMBAT, addressVisible: undefined }).verdict).toBe('block');
    expect(planNumbatTongueFlickReveal({ ...NUMBAT, facesVisible: undefined }).verdict).toBe('block');
    expect(planNumbatTongueFlickReveal({ ...NUMBAT, numberPlateVisible: true }).verdict).toBe('block');
    expect(planQuollSpotFlankReveal({ ...QUOLL, quollSpotFlankReveals: 2 }).verdict).toBe('block');
    expect(planQuollSpotFlankReveal({ ...QUOLL, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planQuollSpotFlankReveal({ ...QUOLL, facesVisible: undefined }).verdict).toBe('block');
    expect(planQuollSpotFlankReveal({ ...QUOLL, numberPlateVisible: true }).verdict).toBe('block');
    expect(planQuollSpotFlankReveal({ ...QUOLL, addressVisible: undefined }).verdict).toBe('block');
    expect(planQuollSpotFlankReveal({ ...QUOLL, payoffLine: QUOLL.captionText, onScreenCaption: QUOLL.captionText }).verdict).toBe('block');
    expect(planBilbyEarSwivelReveal({ ...BILBY, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planBilbyEarSwivelReveal({ ...BILBY, facesVisible: undefined }).verdict).toBe('block');
    expect(planBilbyEarSwivelReveal({ ...BILBY, numberPlateVisible: true }).verdict).toBe('block');
    expect(planBilbyEarSwivelReveal({ ...BILBY, addressVisible: undefined }).verdict).toBe('block');
    expect(planBilbyEarSwivelReveal({ ...BILBY, bilbyEarSwivelReveals: 2 }).verdict).toBe('block');
    expect(planBilbyEarSwivelReveal({ ...BILBY, payoffLine: BILBY.captionText, onScreenCaption: BILBY.captionText }).verdict).toBe('block');
    expect(planBandicootNoseTwitchReveal({ ...BANDICOOT, bandicootNoseTwitches: 2 }).verdict).toBe('block');
    expect(planBandicootNoseTwitchReveal({ ...BANDICOOT, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planBandicootNoseTwitchReveal({ ...BANDICOOT, addressVisible: true }).verdict).toBe('block');
    expect(planBandicootNoseTwitchReveal({ ...BANDICOOT, numberPlateVisible: true }).verdict).toBe('block');
    expect(planBandicootNoseTwitchReveal({ ...BANDICOOT, facesVisible: undefined }).verdict).toBe('block');
    expect(planBandicootNoseTwitchReveal({ ...BANDICOOT, takes: 3 }).verdict).toBe('block');
    expect(planBandicootNoseTwitchReveal({ ...BANDICOOT, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planNumbatTongueFlickReveal({
      ...NUMBAT, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planBandicootNoseTwitchReveal({
      ...BANDICOOT, buyerDetail: 'stall bandicoot nose twitch rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Spelled-out phone sequence in buyerDetail blocks.
    expect(planBandicootNoseTwitchReveal({
      ...BANDICOOT,
      buyerDetail: 'stall bandicoot nose twitch rent 5000 paid nine eight seven six five four',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planNumbatTongueFlickReveal({
      ...NUMBAT, captionText: '[stall numbat tongue flick reveal]',
      onScreenCaption: '[stall numbat tongue flick reveal]',
    }).verdict).toBe('block');
    expect(planBandicootNoseTwitchReveal({
      ...BANDICOOT, captionText: 'stall\u200b bandicoot nose twitch, rent 5000 paid',
      onScreenCaption: 'stall\u200b bandicoot nose twitch, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planNumbatTongueFlickReveal(bad).verdict).toBe('block');
      expect(planQuollSpotFlankReveal(bad).verdict).toBe('block');
      expect(planBilbyEarSwivelReveal(bad).verdict).toBe('block');
      expect(planBandicootNoseTwitchReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch95 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch95QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'numbat_tongue_flick_reveal', 'quoll_spot_flank_reveal',
      'bilby_ear_swivel_reveal', 'bandicoot_nose_twitch_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch95QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch95 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch95QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch95QualityForRun(RUN, {
      ...CTX,
      numbat: {
        ...NUMBAT, buyerDetail: 'stall numbat tongue flick reveal 9999 paid',
        captionText: 'stall numbat tongue flick reveal 9999 paid',
        onScreenCaption: 'stall numbat tongue flick reveal 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch95QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch95QualityForRun(run,
        { numbat: 'junk', bandicoot: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch95QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch95QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch95QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('clearance words, getter-safe and bounded inputs block fail-closed', () => {
    // Clearance claim the stake never made.
    expect(planNumbatTongueFlickReveal({
      ...NUMBAT, captionText: 'stall numbat tongue flick reveal licensed 5000 paid',
      onScreenCaption: 'stall numbat tongue flick reveal licensed 5000 paid',
    }).verdict).toBe('block');
    expect(planBandicootNoseTwitchReveal({
      ...BANDICOOT, captionText: 'stall bandicoot nose twitch cleared 5000',
      onScreenCaption: 'stall bandicoot nose twitch cleared 5000',
    }).verdict).toBe('block');
    // Throwing getters never escape as throws.
    const evil = { ...NUMBAT };
    Object.defineProperty(evil, 'captionText', { get() { throw new Error('boom'); } });
    expect(planNumbatTongueFlickReveal(evil).verdict).toBe('block');
    const evilRun = {};
    Object.defineProperty(evilRun, 'buyerDetail', { get() { throw new Error('boom'); } });
    expect(planBatch95QualityForRun(evilRun, CTX).sections
      .every((x) => x.verdict === 'block')).toBe(true);
    const evilCtx = { numbat: evil };
    expect(planBatch95QualityForRun(RUN, evilCtx).sections[0].verdict).toBe('block');
    const evilPlan = {};
    Object.defineProperty(evilPlan, 'approvalEffect', { get() { throw new Error('boom'); } });
    expect(batch95QualityAdvisoryLines(evilPlan)[0]).toContain('block');
    // Bounded inputs: oversized text / field count block.
    expect(planNumbatTongueFlickReveal({
      ...NUMBAT, buyerDetail: 'stall '.repeat(120),
    }).verdict).toBe('block');
    expect(planNumbatTongueFlickReveal({
      ...NUMBAT, captionText: 'stall numbat tongue flick reveal ' + 'x'.repeat(200),
      onScreenCaption: 'stall numbat tongue flick reveal ' + 'x'.repeat(200),
    }).verdict).toBe('block');
    const wide: Record<string, unknown> = { ...NUMBAT };
    for (let i = 0; i < 80; i++) wide[`extra${i}`] = i;
    expect(planNumbatTongueFlickReveal(wide).verdict).toBe('block');
  });
  test('batch95 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch95Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch95QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch95QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    expect(wiring).toContain('batch95QualityAdvisoryLines');
    expect(wiring).toContain('none_advisory_only');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch95QualityForRun');
    expect(server).toContain('batch94, batch95, batch96, batch97, batch98, batch99, batch100, batch101, batch102, batch103, batch104, batch105, batch106, batch107, batch108, batch109, batch110, batch111, batch112, batch113, batch114, batch115, batch116, batch117, batch118, batch119, batch120, batch121, batch122, batch123, batch124 })');
  });
});
