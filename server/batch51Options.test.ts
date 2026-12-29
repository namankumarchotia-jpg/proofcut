// Batch 51 part C — four batch50 hunt options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes (server.ts read is
// read-only assertion); nothing approves/posts.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH51_QUALITY_SPECS,
  planCurtainRodPullAside,
  planLocketHingeSwingOpen,
  planBookCoverFlipReveal,
  planZipperTeethPartReveal,
} from './batch51Options';
import {
  batch51QualityAdvisoryLines,
  planBatch51QualityForRun,
} from './batch51QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const LOCKET = {
  buyerDetail: STAKE,
  captionText: 'stall locket, rent 5000 paid',
  onScreenCaption: 'stall locket, rent 5000 paid',
  locketSwings: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, locketSource: 'creator_owned',
};
const CURTAIN = {
  buyerDetail: STAKE,
  captionText: 'stall curtain pulling aside',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  curtainPulls: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false,
  takes: 2, durationSec: 7, curtainSource: 'creator_owned',
};
const ZIPPER = {
  buyerDetail: STAKE,
  captionText: 'stall zipper teeth parting',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  zipperParts: 1, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, zipperSource: 'creator_owned',
};
const BOOK = {
  buyerDetail: STAKE,
  captionText: 'stall book, rent 5000 paid',
  onScreenCaption: 'stall book, rent 5000 paid',
  bookCoverFlips: 1, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, bookSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  locket: LOCKET, curtain: CURTAIN, zipper: ZIPPER, book: BOOK,
};

describe('batch51 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH51_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'locket-hinge-swing-open', 'curtain-rod-pull-aside',
      'zipper-teeth-part-reveal', 'book-cover-flip-reveal',
    ]);
    for (const s of BATCH51_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch51 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planLocketHingeSwingOpen(LOCKET);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall locket, rent 5000 paid');
    const b = planCurtainRodPullAside(CURTAIN);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall curtain pulling aside');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['stt', 'critique']);
    const c = planZipperTeethPartReveal(ZIPPER);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall zipper teeth parting');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planBookCoverFlipReveal(BOOK);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall book, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planLocketHingeSwingOpen({ ...LOCKET, locketSource: 'stock' }).verdict)
      .toBe('block');
    const r = planBookCoverFlipReveal({
      ...BOOK, bookSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planCurtainRodPullAside({
      ...CURTAIN, curtainSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planZipperTeethPartReveal({ ...ZIPPER, zipperSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch51 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planLocketHingeSwingOpen({ ...LOCKET, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planLocketHingeSwingOpen({
      ...LOCKET, captionText: 'stall locket 9999 paid',
      onScreenCaption: 'stall locket 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planCurtainRodPullAside({
      ...CURTAIN, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planBookCoverFlipReveal({
      ...BOOK, captionText: 'stall book ９９９９ paid',
      onScreenCaption: 'stall book ９９９９ paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planZipperTeethPartReveal({
      ...ZIPPER, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planCurtainRodPullAside({
      ...CURTAIN, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planLocketHingeSwingOpen({ ...LOCKET, onScreenCaption: 'stall locket' }).verdict).toBe('block');
    expect(planLocketHingeSwingOpen({ ...LOCKET, locketSwings: 3 }).verdict).toBe('block');
    expect(planLocketHingeSwingOpen({ ...LOCKET, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planLocketHingeSwingOpen({ ...LOCKET, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planLocketHingeSwingOpen({ ...LOCKET, addressVisible: undefined }).verdict).toBe('block');
    expect(planCurtainRodPullAside({ ...CURTAIN, curtainPulls: 2 }).verdict).toBe('block');
    expect(planCurtainRodPullAside({ ...CURTAIN, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planCurtainRodPullAside({ ...CURTAIN, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planCurtainRodPullAside({ ...CURTAIN, payoffLine: CURTAIN.captionText, onScreenCaption: CURTAIN.captionText }).verdict).toBe('block');
    expect(planZipperTeethPartReveal({ ...ZIPPER, facesVisible: undefined }).verdict).toBe('block');
    expect(planZipperTeethPartReveal({ ...ZIPPER, numberPlateVisible: true }).verdict).toBe('block');
    expect(planZipperTeethPartReveal({ ...ZIPPER, addressVisible: undefined }).verdict).toBe('block');
    expect(planZipperTeethPartReveal({ ...ZIPPER, zipperParts: 2 }).verdict).toBe('block');
    expect(planZipperTeethPartReveal({ ...ZIPPER, payoffLine: ZIPPER.captionText, onScreenCaption: ZIPPER.captionText }).verdict).toBe('block');
    expect(planBookCoverFlipReveal({ ...BOOK, bookCoverFlips: 2 }).verdict).toBe('block');
    expect(planBookCoverFlipReveal({ ...BOOK, numberPlateVisible: true }).verdict).toBe('block');
    expect(planBookCoverFlipReveal({ ...BOOK, takes: 3 }).verdict).toBe('block');
    expect(planBookCoverFlipReveal({ ...BOOK, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planLocketHingeSwingOpen({
      ...LOCKET, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planBookCoverFlipReveal({
      ...BOOK, buyerDetail: 'stall book rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planLocketHingeSwingOpen({
      ...LOCKET, captionText: '[stall locket]',
      onScreenCaption: '[stall locket]',
    }).verdict).toBe('block');
    expect(planBookCoverFlipReveal({
      ...BOOK, captionText: 'stall\u200b book, rent 5000 paid',
      onScreenCaption: 'stall\u200b book, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planLocketHingeSwingOpen(bad).verdict).toBe('block');
      expect(planCurtainRodPullAside(bad).verdict).toBe('block');
      expect(planZipperTeethPartReveal(bad).verdict).toBe('block');
      expect(planBookCoverFlipReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch51 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch51QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'locket_hinge_swing_open', 'curtain_rod_pull_aside',
      'zipper_teeth_part_reveal', 'book_cover_flip_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch51QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch51 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch51QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch51QualityForRun(RUN, {
      ...CTX,
      locket: {
        ...LOCKET, buyerDetail: 'stall locket 9999 paid',
        captionText: 'stall locket 9999 paid',
        onScreenCaption: 'stall locket 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch51QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch51QualityForRun(run,
        { locket: 'junk', book: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch51QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch51QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch51QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('batch51 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch51Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch51QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch51QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
  });
  test('server.ts quality-plan wires batch51 additively, read-only', () => {
    const src = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(src).toContain("from './server/batch51QualityWiring'");
    expect(src).toContain('planBatch51QualityForRun(');
    expect(src).toContain(
      'res.json({ ...plan, savedInstagram, batch38, batch39, batch40, batch41, batch42, batch43, batch44, batch45, batch46, batch47, batch48, batch49, batch50, batch51, batch52, batch53, batch54, batch55, batch56, batch57, batch58, batch59, batch60, batch61, batch62, batch63, batch64, batch65, batch66, batch67, batch68, batch69, batch70, batch71, batch72, batch73, batch74, batch75, batch76, batch77, batch78, batch79, batch80, batch81, batch82, batch83, batch84, batch85, batch86, batch87, batch88, batch89, batch90, batch91, batch92, batch93, batch94, batch95, batch96, batch97, batch98, batch99, batch100, batch101, batch102, batch103, batch104, batch105, batch106, batch107, batch108, batch109, batch110, batch111, batch112, batch113, batch114, batch115, batch116, batch117, batch118, batch119, batch120, batch121, batch122, batch123, batch124 })');
    const route = src.slice(src.indexOf("/quality-plan'"), src.indexOf('/hook-select'));
    expect(route).not.toContain('saveCreatorWorkspace');
  });
});
