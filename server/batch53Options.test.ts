// Batch 53 part C — four batch52 hunt options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes (server.ts read is
// read-only assertion); nothing approves/posts.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH53_QUALITY_SPECS,
  planBlindCordPullReveal,
  planJarLidTwistPop,
  planCabinetDoorSwingReveal,
  planSuitcaseLatchSnapOpen,
} from './batch53Options';
import {
  batch53QualityAdvisoryLines,
  planBatch53QualityForRun,
} from './batch53QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const JAR = {
  buyerDetail: STAKE,
  captionText: 'stall jar, rent 5000 paid',
  onScreenCaption: 'stall jar, rent 5000 paid',
  jarLidTwists: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, jarSource: 'creator_owned',
};
const BLIND = {
  buyerDetail: STAKE,
  captionText: 'stall blind cord pulling',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  blindCordPulls: 1, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, blindSource: 'creator_owned',
};
const SUITCASE = {
  buyerDetail: STAKE,
  captionText: 'stall suitcase latch snapping',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  suitcaseLatchSnaps: 1, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, suitcaseSource: 'creator_owned',
};
const CABINET = {
  buyerDetail: STAKE,
  captionText: 'stall cabinet, rent 5000 paid',
  onScreenCaption: 'stall cabinet, rent 5000 paid',
  cabinetDoorSwings: 1, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, cabinetSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  jar: JAR, blind: BLIND, suitcase: SUITCASE, cabinet: CABINET,
};

describe('batch53 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH53_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'jar-lid-twist-pop', 'blind-cord-pull-reveal',
      'suitcase-latch-snap-open', 'cabinet-door-swing-reveal',
    ]);
    for (const s of BATCH53_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch53 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planJarLidTwistPop(JAR);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall jar, rent 5000 paid');
    const b = planBlindCordPullReveal(BLIND);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall blind cord pulling');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['stt', 'critique']);
    const c = planSuitcaseLatchSnapOpen(SUITCASE);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall suitcase latch snapping');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planCabinetDoorSwingReveal(CABINET);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall cabinet, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planJarLidTwistPop({ ...JAR, jarSource: 'stock' }).verdict)
      .toBe('block');
    const r = planCabinetDoorSwingReveal({
      ...CABINET, cabinetSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planBlindCordPullReveal({
      ...BLIND, blindSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planSuitcaseLatchSnapOpen({ ...SUITCASE, suitcaseSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch53 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planJarLidTwistPop({ ...JAR, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planJarLidTwistPop({
      ...JAR, captionText: 'stall jar 9999 paid',
      onScreenCaption: 'stall jar 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planBlindCordPullReveal({
      ...BLIND, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planCabinetDoorSwingReveal({
      ...CABINET, captionText: 'stall cabinet ９９９９ paid',
      onScreenCaption: 'stall cabinet ９９９９ paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planSuitcaseLatchSnapOpen({
      ...SUITCASE, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planBlindCordPullReveal({
      ...BLIND, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planJarLidTwistPop({ ...JAR, onScreenCaption: 'stall jar' }).verdict).toBe('block');
    expect(planJarLidTwistPop({ ...JAR, jarLidTwists: 3 }).verdict).toBe('block');
    expect(planJarLidTwistPop({ ...JAR, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planJarLidTwistPop({ ...JAR, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planJarLidTwistPop({ ...JAR, addressVisible: undefined }).verdict).toBe('block');
    expect(planBlindCordPullReveal({ ...BLIND, blindCordPulls: 2 }).verdict).toBe('block');
    expect(planBlindCordPullReveal({ ...BLIND, facesVisible: undefined }).verdict).toBe('block');
    expect(planBlindCordPullReveal({ ...BLIND, numberPlateVisible: true }).verdict).toBe('block');
    expect(planBlindCordPullReveal({ ...BLIND, addressVisible: undefined }).verdict).toBe('block');
    expect(planBlindCordPullReveal({ ...BLIND, payoffLine: BLIND.captionText, onScreenCaption: BLIND.captionText }).verdict).toBe('block');
    expect(planSuitcaseLatchSnapOpen({ ...SUITCASE, facesVisible: undefined }).verdict).toBe('block');
    expect(planSuitcaseLatchSnapOpen({ ...SUITCASE, numberPlateVisible: true }).verdict).toBe('block');
    expect(planSuitcaseLatchSnapOpen({ ...SUITCASE, addressVisible: undefined }).verdict).toBe('block');
    expect(planSuitcaseLatchSnapOpen({ ...SUITCASE, suitcaseLatchSnaps: 2 }).verdict).toBe('block');
    expect(planSuitcaseLatchSnapOpen({ ...SUITCASE, payoffLine: SUITCASE.captionText, onScreenCaption: SUITCASE.captionText }).verdict).toBe('block');
    expect(planCabinetDoorSwingReveal({ ...CABINET, cabinetDoorSwings: 2 }).verdict).toBe('block');
    expect(planCabinetDoorSwingReveal({ ...CABINET, numberPlateVisible: true }).verdict).toBe('block');
    expect(planCabinetDoorSwingReveal({ ...CABINET, takes: 3 }).verdict).toBe('block');
    expect(planCabinetDoorSwingReveal({ ...CABINET, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planJarLidTwistPop({
      ...JAR, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planCabinetDoorSwingReveal({
      ...CABINET, buyerDetail: 'stall cabinet rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planJarLidTwistPop({
      ...JAR, captionText: '[stall jar]',
      onScreenCaption: '[stall jar]',
    }).verdict).toBe('block');
    expect(planCabinetDoorSwingReveal({
      ...CABINET, captionText: 'stall\u200b cabinet, rent 5000 paid',
      onScreenCaption: 'stall\u200b cabinet, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planJarLidTwistPop(bad).verdict).toBe('block');
      expect(planBlindCordPullReveal(bad).verdict).toBe('block');
      expect(planSuitcaseLatchSnapOpen(bad).verdict).toBe('block');
      expect(planCabinetDoorSwingReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch53 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch53QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'jar_lid_twist_pop', 'blind_cord_pull_reveal',
      'suitcase_latch_snap_open', 'cabinet_door_swing_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch53QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch53 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch53QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch53QualityForRun(RUN, {
      ...CTX,
      jar: {
        ...JAR, buyerDetail: 'stall jar 9999 paid',
        captionText: 'stall jar 9999 paid',
        onScreenCaption: 'stall jar 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch53QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch53QualityForRun(run,
        { jar: 'junk', cabinet: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch53QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch53QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch53QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('batch53 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch53Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch53QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch53QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
  });
  test('server.ts quality-plan wires batch53 additively, read-only', () => {
    const src = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(src).toContain("from './server/batch53QualityWiring'");
    expect(src).toContain('planBatch53QualityForRun(');
    expect(src).toContain(
      'res.json({ ...plan, savedInstagram, batch38, batch39, batch40, batch41, batch42, batch43, batch44, batch45, batch46, batch47, batch48, batch49, batch50, batch51, batch52, batch53, batch54, batch55, batch56, batch57, batch58, batch59, batch60, batch61, batch62, batch63, batch64, batch65, batch66, batch67, batch68, batch69, batch70, batch71, batch72, batch73, batch74, batch75, batch76, batch77, batch78, batch79, batch80, batch81, batch82, batch83, batch84, batch85, batch86, batch87, batch88, batch89, batch90, batch91, batch92, batch93, batch94, batch95, batch96, batch97, batch98, batch99, batch100, batch101, batch102, batch103, batch104, batch105, batch106, batch107, batch108, batch109, batch110, batch111, batch112, batch113, batch114, batch115, batch116, batch117, batch118, batch119, batch120, batch121, batch122, batch123, batch124 })');
    const route = src.slice(src.indexOf("/quality-plan'"), src.indexOf('/hook-select'));
    expect(route).not.toContain('saveCreatorWorkspace');
  });
});
