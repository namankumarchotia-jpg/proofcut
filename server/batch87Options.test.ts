// Batch 87 — four batch86 hunt options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// Not wired into server.ts here (local only); wiring assertions
// below cover the advisory adapter directly.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH87_QUALITY_SPECS,
  planBirchCatkinFallReveal,
  planFireflyLanternGlowReveal,
  planMonsoonPuddleRippleReveal,
  planOspreyNestReturnReveal,
} from './batch87Options';
import {
  batch87QualityAdvisoryLines,
  planBatch87QualityForRun,
} from './batch87QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const FIREFLY = {
  buyerDetail: STAKE,
  captionText: 'stall firefly lantern glow, rent 5000 paid',
  onScreenCaption: 'stall firefly lantern glow, rent 5000 paid',
  fireflyLanternGlows: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, fireflySource: 'creator_owned',
};
const MONSOON = {
  buyerDetail: STAKE,
  captionText: 'stall monsoon puddle ripple showing',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  monsoonPuddleRippleReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, monsoonSource: 'creator_owned',
};
const OSPREY = {
  buyerDetail: STAKE,
  captionText: 'stall osprey nest return showing',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  ospreyNestReturnReveals: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, ospreySource: 'creator_owned',
};
const BIRCH = {
  buyerDetail: STAKE,
  captionText: 'stall birch catkin fall, rent 5000 paid',
  onScreenCaption: 'stall birch catkin fall, rent 5000 paid',
  birchCatkinFalls: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, birchSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  firefly: FIREFLY, monsoon: MONSOON, osprey: OSPREY, birch: BIRCH,
};

describe('batch87 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH87_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'firefly-lantern-glow-reveal', 'monsoon-puddle-ripple-reveal',
      'osprey-nest-return-reveal', 'birch-catkin-fall-reveal',
    ]);
    expect(BATCH87_QUALITY_SPECS.map((s) => s.driver)).toEqual([
      'hook/creator material', 'retention/sound-off',
      'hook/saveability', 'originality/retention',
    ]);
    expect(BATCH87_QUALITY_SPECS.map((s) => s.liveQuotaLanes)).toEqual([
      ['critique'], ['generation', 'critique'], ['critique'], ['critique'],
    ]);
    for (const s of BATCH87_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch87 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planFireflyLanternGlowReveal(FIREFLY);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall firefly lantern glow, rent 5000 paid');
    const b = planMonsoonPuddleRippleReveal(MONSOON);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall monsoon puddle ripple showing');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['generation', 'critique']);
    const c = planOspreyNestReturnReveal(OSPREY);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall osprey nest return showing');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planBirchCatkinFallReveal(BIRCH);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall birch catkin fall, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planFireflyLanternGlowReveal({ ...FIREFLY, fireflySource: 'stock' }).verdict)
      .toBe('block');
    const r = planBirchCatkinFallReveal({
      ...BIRCH, birchSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planMonsoonPuddleRippleReveal({
      ...MONSOON, monsoonSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planOspreyNestReturnReveal({ ...OSPREY, ospreySource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch87 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planFireflyLanternGlowReveal({ ...FIREFLY, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planFireflyLanternGlowReveal({
      ...FIREFLY, captionText: 'stall firefly lantern glow 9999 paid',
      onScreenCaption: 'stall firefly lantern glow 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planMonsoonPuddleRippleReveal({
      ...MONSOON, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planBirchCatkinFallReveal({
      ...BIRCH, captionText: 'stall birch catkin fall ９９９９ paid',
      onScreenCaption: 'stall birch catkin fall ９９９９ paid',
    }).verdict).toBe('block');
    // Osmanya + mathematical-bold figures not in buyerDetail.
    expect(planMonsoonPuddleRippleReveal({
      ...MONSOON, payoffLine: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
      onScreenCaption: 'stall rent \u{104a9}\u{104a9}\u{104a9}\u{104a9} paid',
    }).verdict).toBe('block');
    expect(planBirchCatkinFallReveal({
      ...BIRCH, captionText: 'stall birch catkin fall \u{1d7eb}\u{1d7eb} paid',
      onScreenCaption: 'stall birch catkin fall \u{1d7eb}\u{1d7eb} paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planOspreyNestReturnReveal({
      ...OSPREY, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planMonsoonPuddleRippleReveal({
      ...MONSOON, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planFireflyLanternGlowReveal({ ...FIREFLY, onScreenCaption: 'stall firefly lantern glow' }).verdict).toBe('block');
    expect(planFireflyLanternGlowReveal({ ...FIREFLY, fireflyLanternGlows: 3 }).verdict).toBe('block');
    expect(planFireflyLanternGlowReveal({ ...FIREFLY, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planFireflyLanternGlowReveal({ ...FIREFLY, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planFireflyLanternGlowReveal({ ...FIREFLY, addressVisible: undefined }).verdict).toBe('block');
    expect(planFireflyLanternGlowReveal({ ...FIREFLY, facesVisible: undefined }).verdict).toBe('block');
    expect(planFireflyLanternGlowReveal({ ...FIREFLY, numberPlateVisible: true }).verdict).toBe('block');
    expect(planMonsoonPuddleRippleReveal({ ...MONSOON, monsoonPuddleRippleReveals: 2 }).verdict).toBe('block');
    expect(planMonsoonPuddleRippleReveal({ ...MONSOON, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planMonsoonPuddleRippleReveal({ ...MONSOON, facesVisible: undefined }).verdict).toBe('block');
    expect(planMonsoonPuddleRippleReveal({ ...MONSOON, numberPlateVisible: true }).verdict).toBe('block');
    expect(planMonsoonPuddleRippleReveal({ ...MONSOON, addressVisible: undefined }).verdict).toBe('block');
    expect(planMonsoonPuddleRippleReveal({ ...MONSOON, payoffLine: MONSOON.captionText, onScreenCaption: MONSOON.captionText }).verdict).toBe('block');
    expect(planOspreyNestReturnReveal({ ...OSPREY, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planOspreyNestReturnReveal({ ...OSPREY, facesVisible: undefined }).verdict).toBe('block');
    expect(planOspreyNestReturnReveal({ ...OSPREY, numberPlateVisible: true }).verdict).toBe('block');
    expect(planOspreyNestReturnReveal({ ...OSPREY, addressVisible: undefined }).verdict).toBe('block');
    expect(planOspreyNestReturnReveal({ ...OSPREY, ospreyNestReturnReveals: 2 }).verdict).toBe('block');
    expect(planOspreyNestReturnReveal({ ...OSPREY, payoffLine: OSPREY.captionText, onScreenCaption: OSPREY.captionText }).verdict).toBe('block');
    expect(planBirchCatkinFallReveal({ ...BIRCH, birchCatkinFalls: 2 }).verdict).toBe('block');
    expect(planBirchCatkinFallReveal({ ...BIRCH, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planBirchCatkinFallReveal({ ...BIRCH, addressVisible: true }).verdict).toBe('block');
    expect(planBirchCatkinFallReveal({ ...BIRCH, numberPlateVisible: true }).verdict).toBe('block');
    expect(planBirchCatkinFallReveal({ ...BIRCH, facesVisible: undefined }).verdict).toBe('block');
    expect(planBirchCatkinFallReveal({ ...BIRCH, takes: 3 }).verdict).toBe('block');
    expect(planBirchCatkinFallReveal({ ...BIRCH, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planFireflyLanternGlowReveal({
      ...FIREFLY, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planBirchCatkinFallReveal({
      ...BIRCH, buyerDetail: 'stall birch catkin fall rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Spelled-out phone sequence in buyerDetail blocks.
    expect(planBirchCatkinFallReveal({
      ...BIRCH,
      buyerDetail: 'stall birch catkin fall rent 5000 paid nine eight seven six five four',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planFireflyLanternGlowReveal({
      ...FIREFLY, captionText: '[stall firefly lantern glow]',
      onScreenCaption: '[stall firefly lantern glow]',
    }).verdict).toBe('block');
    expect(planBirchCatkinFallReveal({
      ...BIRCH, captionText: 'stall\u200b birch catkin fall, rent 5000 paid',
      onScreenCaption: 'stall\u200b birch catkin fall, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planFireflyLanternGlowReveal(bad).verdict).toBe('block');
      expect(planMonsoonPuddleRippleReveal(bad).verdict).toBe('block');
      expect(planOspreyNestReturnReveal(bad).verdict).toBe('block');
      expect(planBirchCatkinFallReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch87 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch87QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'firefly_lantern_glow_reveal', 'monsoon_puddle_ripple_reveal',
      'osprey_nest_return_reveal', 'birch_catkin_fall_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch87QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch87 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch87QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch87QualityForRun(RUN, {
      ...CTX,
      firefly: {
        ...FIREFLY, buyerDetail: 'stall firefly lantern glow 9999 paid',
        captionText: 'stall firefly lantern glow 9999 paid',
        onScreenCaption: 'stall firefly lantern glow 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch87QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch87QualityForRun(run,
        { firefly: 'junk', birch: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch87QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch87QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch87QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('clearance words, getter-safe and bounded inputs block fail-closed', () => {
    // Clearance claim the stake never made.
    expect(planFireflyLanternGlowReveal({
      ...FIREFLY, captionText: 'stall firefly lantern glow licensed 5000 paid',
      onScreenCaption: 'stall firefly lantern glow licensed 5000 paid',
    }).verdict).toBe('block');
    expect(planBirchCatkinFallReveal({
      ...BIRCH, captionText: 'stall birch catkin fall cleared 5000',
      onScreenCaption: 'stall birch catkin fall cleared 5000',
    }).verdict).toBe('block');
    // Throwing getters never escape as throws.
    const evil = { ...FIREFLY };
    Object.defineProperty(evil, 'captionText', { get() { throw new Error('boom'); } });
    expect(planFireflyLanternGlowReveal(evil).verdict).toBe('block');
    const evilRun = {};
    Object.defineProperty(evilRun, 'buyerDetail', { get() { throw new Error('boom'); } });
    expect(planBatch87QualityForRun(evilRun, CTX).sections
      .every((x) => x.verdict === 'block')).toBe(true);
    const evilCtx = { firefly: evil };
    expect(planBatch87QualityForRun(RUN, evilCtx).sections[0].verdict).toBe('block');
    const evilPlan = {};
    Object.defineProperty(evilPlan, 'approvalEffect', { get() { throw new Error('boom'); } });
    expect(batch87QualityAdvisoryLines(evilPlan)[0]).toContain('block');
    // Bounded inputs: oversized text / field count block.
    expect(planFireflyLanternGlowReveal({
      ...FIREFLY, buyerDetail: 'stall '.repeat(120),
    }).verdict).toBe('block');
    expect(planFireflyLanternGlowReveal({
      ...FIREFLY, captionText: 'stall firefly lantern glow ' + 'x'.repeat(200),
      onScreenCaption: 'stall firefly lantern glow ' + 'x'.repeat(200),
    }).verdict).toBe('block');
    const wide: Record<string, unknown> = { ...FIREFLY };
    for (let i = 0; i < 80; i++) wide[`extra${i}`] = i;
    expect(planFireflyLanternGlowReveal(wide).verdict).toBe('block');
  });
  test('batch87 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch87Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch87QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch87QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    expect(wiring).toContain('batch87QualityAdvisoryLines');
    expect(wiring).toContain('none_advisory_only');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch87QualityForRun');
    expect(server).toContain('batch86, batch87, batch88, batch89, batch90, batch91, batch92, batch93, batch94, batch95, batch96, batch97, batch98, batch99, batch100, batch101, batch102, batch103, batch104, batch105, batch106, batch107, batch108, batch109, batch110, batch111, batch112, batch113, batch114, batch115, batch116, batch117, batch118, batch119, batch120, batch121, batch122, batch123, batch124 })');
  });
});
