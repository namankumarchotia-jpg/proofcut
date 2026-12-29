// Batch 52 part C — four batch51 hunt options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes (server.ts read is
// read-only assertion); nothing approves/posts.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH52_QUALITY_SPECS,
  planKettleLidSteamBurst,
  planEnvelopeFlapLiftReveal,
  planDrawerSlideProofPull,
  planUmbrellaCanopyPopOpen,
} from './batch52Options';
import {
  batch52QualityAdvisoryLines,
  planBatch52QualityForRun,
} from './batch52QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const ENVELOPE = {
  buyerDetail: STAKE,
  captionText: 'stall envelope, rent 5000 paid',
  onScreenCaption: 'stall envelope, rent 5000 paid',
  envelopeFlapLifts: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, envelopeSource: 'creator_owned',
};
const KETTLE = {
  buyerDetail: STAKE,
  captionText: 'stall kettle pulling aside',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  kettleLidLifts: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false,
  takes: 2, durationSec: 7, kettleSource: 'creator_owned',
};
const UMBRELLA = {
  buyerDetail: STAKE,
  captionText: 'stall umbrella teeth parting',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  umbrellaPops: 1, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, umbrellaSource: 'creator_owned',
};
const DRAWER = {
  buyerDetail: STAKE,
  captionText: 'stall drawer, rent 5000 paid',
  onScreenCaption: 'stall drawer, rent 5000 paid',
  drawerSlides: 1, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, drawerSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  envelope: ENVELOPE, kettle: KETTLE, umbrella: UMBRELLA, drawer: DRAWER,
};

describe('batch52 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH52_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'envelope-flap-lift-reveal', 'kettle-lid-steam-burst',
      'umbrella-canopy-pop-open', 'drawer-slide-proof-pull',
    ]);
    for (const s of BATCH52_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch52 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planEnvelopeFlapLiftReveal(ENVELOPE);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall envelope, rent 5000 paid');
    const b = planKettleLidSteamBurst(KETTLE);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall kettle pulling aside');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['stt', 'critique']);
    const c = planUmbrellaCanopyPopOpen(UMBRELLA);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall umbrella teeth parting');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planDrawerSlideProofPull(DRAWER);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall drawer, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planEnvelopeFlapLiftReveal({ ...ENVELOPE, envelopeSource: 'stock' }).verdict)
      .toBe('block');
    const r = planDrawerSlideProofPull({
      ...DRAWER, drawerSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planKettleLidSteamBurst({
      ...KETTLE, kettleSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planUmbrellaCanopyPopOpen({ ...UMBRELLA, umbrellaSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch52 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planEnvelopeFlapLiftReveal({ ...ENVELOPE, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planEnvelopeFlapLiftReveal({
      ...ENVELOPE, captionText: 'stall envelope 9999 paid',
      onScreenCaption: 'stall envelope 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planKettleLidSteamBurst({
      ...KETTLE, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planDrawerSlideProofPull({
      ...DRAWER, captionText: 'stall drawer ９９９９ paid',
      onScreenCaption: 'stall drawer ９９９９ paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planUmbrellaCanopyPopOpen({
      ...UMBRELLA, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planKettleLidSteamBurst({
      ...KETTLE, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planEnvelopeFlapLiftReveal({ ...ENVELOPE, onScreenCaption: 'stall envelope' }).verdict).toBe('block');
    expect(planEnvelopeFlapLiftReveal({ ...ENVELOPE, envelopeFlapLifts: 3 }).verdict).toBe('block');
    expect(planEnvelopeFlapLiftReveal({ ...ENVELOPE, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planEnvelopeFlapLiftReveal({ ...ENVELOPE, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planEnvelopeFlapLiftReveal({ ...ENVELOPE, addressVisible: undefined }).verdict).toBe('block');
    expect(planKettleLidSteamBurst({ ...KETTLE, kettleLidLifts: 2 }).verdict).toBe('block');
    expect(planKettleLidSteamBurst({ ...KETTLE, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planKettleLidSteamBurst({ ...KETTLE, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planKettleLidSteamBurst({ ...KETTLE, payoffLine: KETTLE.captionText, onScreenCaption: KETTLE.captionText }).verdict).toBe('block');
    expect(planUmbrellaCanopyPopOpen({ ...UMBRELLA, facesVisible: undefined }).verdict).toBe('block');
    expect(planUmbrellaCanopyPopOpen({ ...UMBRELLA, numberPlateVisible: true }).verdict).toBe('block');
    expect(planUmbrellaCanopyPopOpen({ ...UMBRELLA, addressVisible: undefined }).verdict).toBe('block');
    expect(planUmbrellaCanopyPopOpen({ ...UMBRELLA, umbrellaPops: 2 }).verdict).toBe('block');
    expect(planUmbrellaCanopyPopOpen({ ...UMBRELLA, payoffLine: UMBRELLA.captionText, onScreenCaption: UMBRELLA.captionText }).verdict).toBe('block');
    expect(planDrawerSlideProofPull({ ...DRAWER, drawerSlides: 2 }).verdict).toBe('block');
    expect(planDrawerSlideProofPull({ ...DRAWER, numberPlateVisible: true }).verdict).toBe('block');
    expect(planDrawerSlideProofPull({ ...DRAWER, takes: 3 }).verdict).toBe('block');
    expect(planDrawerSlideProofPull({ ...DRAWER, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planEnvelopeFlapLiftReveal({
      ...ENVELOPE, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planDrawerSlideProofPull({
      ...DRAWER, buyerDetail: 'stall drawer rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planEnvelopeFlapLiftReveal({
      ...ENVELOPE, captionText: '[stall envelope]',
      onScreenCaption: '[stall envelope]',
    }).verdict).toBe('block');
    expect(planDrawerSlideProofPull({
      ...DRAWER, captionText: 'stall\u200b drawer, rent 5000 paid',
      onScreenCaption: 'stall\u200b drawer, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planEnvelopeFlapLiftReveal(bad).verdict).toBe('block');
      expect(planKettleLidSteamBurst(bad).verdict).toBe('block');
      expect(planUmbrellaCanopyPopOpen(bad).verdict).toBe('block');
      expect(planDrawerSlideProofPull(bad).verdict).toBe('block');
    }
  });
});

describe('batch52 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch52QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'envelope_flap_lift_reveal', 'kettle_lid_steam_burst',
      'umbrella_canopy_pop_open', 'drawer_slide_proof_pull',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch52QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch52 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch52QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch52QualityForRun(RUN, {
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
    expect(planBatch52QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch52QualityForRun(run,
        { envelope: 'junk', drawer: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch52QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch52QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch52QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('batch52 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch52Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch52QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch52QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
  });
  test('server.ts quality-plan wires batch52 additively, read-only', () => {
    const src = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(src).toContain("from './server/batch52QualityWiring'");
    expect(src).toContain('planBatch52QualityForRun(');
    expect(src).toContain(
      'res.json({ ...plan, savedInstagram, batch38, batch39, batch40, batch41, batch42, batch43, batch44, batch45, batch46, batch47, batch48, batch49, batch50, batch51, batch52, batch53, batch54, batch55, batch56, batch57, batch58, batch59, batch60, batch61, batch62, batch63, batch64, batch65, batch66, batch67, batch68, batch69, batch70, batch71, batch72, batch73, batch74, batch75, batch76, batch77, batch78, batch79, batch80, batch81, batch82, batch83, batch84, batch85, batch86, batch87, batch88, batch89, batch90, batch91, batch92, batch93, batch94, batch95, batch96, batch97, batch98, batch99, batch100, batch101, batch102, batch103, batch104, batch105, batch106, batch107, batch108, batch109, batch110, batch111, batch112, batch113, batch114, batch115, batch116, batch117, batch118, batch119, batch120, batch121, batch122, batch123, batch124 })');
    const route = src.slice(src.indexOf("/quality-plan'"), src.indexOf('/hook-select'));
    expect(route).not.toContain('saveCreatorWorkspace');
  });
});
