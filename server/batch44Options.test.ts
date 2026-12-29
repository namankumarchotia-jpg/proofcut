// Batch 44 — four batch43 hunt options built dry + quality-plan
// advisory wiring. Pure/dry only: no provider, network, ledger or
// filesystem writes (server.ts read is read-only assertion);
// nothing approves/posts.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH44_QUALITY_SPECS,
  planChalkBoardEraseRewrite,
  planUmbrellaOpenRainCheck,
  planWeighingScaleNeedleSettle,
  planZipBagOpenCloseCheck,
} from './batch44Options';
import {
  batch44QualityAdvisoryLines,
  planBatch44QualityForRun,
} from './batch44QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const SCALE = {
  buyerDetail: STAKE,
  captionText: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  itemPlacements: 1, otherLabelsNonSensitiveDeclared: true,
  facesVisible: false,
  takes: 2, durationSec: 5, scaleSource: 'creator_owned',
};
const UMBRELLA = {
  buyerDetail: STAKE,
  captionText: 'stall doorway open again',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  openCloseCycles: 1, handsOnlyDeclared: true, faceVisible: false,
  addressVisible: false, numberPlateVisible: false,
  takes: 1, durationSec: 8, umbrellaSource: 'creator_owned',
};
const BOARD = {
  buyerDetail: STAKE,
  wrongLine: 'rent 3000 rupees stall',
  correctedLine: 'rent 5000 rupees stall',
  captionText: 'rent 5000 rupees stall',
  otherBoardTextNonSensitiveDeclared: true, customerNamesVisible: false,
  takes: 2, durationSec: 7, boardSource: 'creator_owned',
};
const BAG = {
  buyerDetail: STAKE,
  captionText: 'stall bag packed again',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  zipCycles: 1, contentsNonSensitiveDeclared: true,
  otherPeopleVisible: false, documentsOnCamera: false,
  takes: 2, durationSec: 6, bagSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  weighingScale: SCALE, umbrellaRain: UMBRELLA,
  chalkBoard: BOARD, zipBag: BAG,
};

describe('batch44 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH44_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'weighing-scale-needle-settle', 'umbrella-open-rain-check',
      'chalk-board-erase-rewrite', 'zip-bag-open-close-check',
    ]);
    for (const s of BATCH44_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch44 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planWeighingScaleNeedleSettle(SCALE);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const b = planUmbrellaOpenRainCheck(UMBRELLA);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall doorway open again');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    const c = planChalkBoardEraseRewrite(BOARD);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('rent 3000 rupees stall');
    const d = planZipBagOpenCloseCheck(BAG);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall bag packed again');
    expect(d.value?.spec.liveQuotaLanes).toEqual(['stt', 'critique']);
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planWeighingScaleNeedleSettle({ ...SCALE, scaleSource: 'stock' }).verdict)
      .toBe('block');
    const r = planZipBagOpenCloseCheck({
      ...BAG, bagSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planChalkBoardEraseRewrite({
      ...BOARD, boardSource: 'stock', licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planUmbrellaOpenRainCheck({ ...UMBRELLA, umbrellaSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch44 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planWeighingScaleNeedleSettle({ ...SCALE, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planWeighingScaleNeedleSettle({
      ...SCALE, captionText: 'stall earned 9999 rupees',
      onScreenCaption: 'stall earned 9999 rupees',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planChalkBoardEraseRewrite({
      ...BOARD, correctedLine: 'rent ९९९९ rupees stall',
      captionText: 'rent ९९९९ rupees stall',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planWeighingScaleNeedleSettle({
      ...SCALE, captionText: 'stall earned ９９９９ rupees',
      onScreenCaption: 'stall earned ９９９９ rupees',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planZipBagOpenCloseCheck({
      ...BAG, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planUmbrellaOpenRainCheck({
      ...UMBRELLA, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planWeighingScaleNeedleSettle({ ...SCALE, onScreenCaption: 'stall earned' }).verdict).toBe('block');
    expect(planWeighingScaleNeedleSettle({ ...SCALE, itemPlacements: 3 }).verdict).toBe('block');
    expect(planWeighingScaleNeedleSettle({ ...SCALE, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planWeighingScaleNeedleSettle({ ...SCALE, facesVisible: true }).verdict).toBe('block');
    expect(planUmbrellaOpenRainCheck({ ...UMBRELLA, addressVisible: undefined }).verdict).toBe('block');
    expect(planUmbrellaOpenRainCheck({ ...UMBRELLA, numberPlateVisible: true }).verdict).toBe('block');
    expect(planUmbrellaOpenRainCheck({ ...UMBRELLA, handsOnlyDeclared: undefined }).verdict).toBe('block');
    expect(planUmbrellaOpenRainCheck({ ...UMBRELLA, openCloseCycles: 2 }).verdict).toBe('block');
    expect(planChalkBoardEraseRewrite({ ...BOARD, correctedLine: BOARD.wrongLine, captionText: BOARD.wrongLine }).verdict).toBe('block');
    expect(planChalkBoardEraseRewrite({ ...BOARD, otherBoardTextNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planChalkBoardEraseRewrite({ ...BOARD, customerNamesVisible: true }).verdict).toBe('block');
    expect(planZipBagOpenCloseCheck({ ...BAG, zipCycles: 2 }).verdict).toBe('block');
    expect(planZipBagOpenCloseCheck({ ...BAG, contentsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planZipBagOpenCloseCheck({ ...BAG, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planZipBagOpenCloseCheck({ ...BAG, takes: 3 }).verdict).toBe('block');
    expect(planZipBagOpenCloseCheck({ ...BAG, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planWeighingScaleNeedleSettle({
      ...SCALE, captionText: 'account number 3000 stall',
      onScreenCaption: 'account number 3000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planZipBagOpenCloseCheck({
      ...BAG, buyerDetail: 'stall earned 3000 rupees, otp 123456',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planWeighingScaleNeedleSettle(bad).verdict).toBe('block');
      expect(planUmbrellaOpenRainCheck(bad).verdict).toBe('block');
      expect(planChalkBoardEraseRewrite(bad).verdict).toBe('block');
      expect(planZipBagOpenCloseCheck(bad).verdict).toBe('block');
    }
  });
});

describe('batch44 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch44QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'weighing_scale_needle_settle', 'umbrella_open_rain_check',
      'chalk_board_erase_rewrite', 'zip_bag_open_close_check',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch44QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch44 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch44QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch44QualityForRun(RUN, {
      ...CTX,
      weighingScale: {
        ...SCALE, buyerDetail: 'stall earned 9999 rupees',
        captionText: 'stall earned 9999 rupees',
        onScreenCaption: 'stall earned 9999 rupees',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch44QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch44QualityForRun(run, { weighingScale: 'junk', zipBag: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch44QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch44QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch44QualityAdvisoryLines({ approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('server.ts quality-plan wires batch44 additively, read-only', () => {
    const src = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(src).toContain("from './server/batch44QualityWiring'");
    expect(src).toContain('planBatch44QualityForRun(');
    expect(src).toContain('res.json({ ...plan, savedInstagram, batch38, batch39, batch40, batch41, batch42, batch43, batch44, batch45, batch46, batch47, batch48, batch49, batch50, batch51, batch52, batch53, batch54, batch55, batch56, batch57, batch58, batch59, batch60, batch61, batch62, batch63, batch64, batch65, batch66, batch67, batch68, batch69, batch70, batch71, batch72, batch73, batch74, batch75, batch76, batch77, batch78, batch79, batch80, batch81, batch82, batch83, batch84, batch85, batch86, batch87, batch88, batch89, batch90, batch91, batch92, batch93, batch94, batch95, batch96, batch97, batch98, batch99, batch100, batch101, batch102, batch103, batch104, batch105, batch106, batch107, batch108, batch109, batch110, batch111, batch112, batch113, batch114, batch115, batch116, batch117, batch118, batch119, batch120, batch121, batch122, batch123, batch124 })');
    const route = src.slice(src.indexOf("/quality-plan'"), src.indexOf('/hook-select'));
    expect(route).not.toContain('saveCreatorWorkspace');
  });
});
