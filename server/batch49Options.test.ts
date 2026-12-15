// Batch 49 part B — four batch48 hunt options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes (server.ts read is
// read-only assertion); nothing approves/posts.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH49_QUALITY_SPECS,
  planPhotoPrintSlideOut,
  planReceiptTapeTearReveal,
  planFridgeDoorSealOpen,
  planGardenGateLatchOpen,
} from './batch49Options';
import {
  batch49QualityAdvisoryLines,
  planBatch49QualityForRun,
} from './batch49QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const RECEIPT = {
  buyerDetail: STAKE,
  captionText: 'stall receipt, rent 5000 paid',
  onScreenCaption: 'stall receipt, rent 5000 paid',
  receiptTears: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, receiptSource: 'creator_owned',
};
const GATE = {
  buyerDetail: STAKE,
  captionText: 'stall gate opening',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  gateOpens: 1, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, gateSource: 'creator_owned',
};
const PRINTER = {
  buyerDetail: STAKE,
  captionText: 'stall photo print sliding',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  photoPrints: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false,
  takes: 2, durationSec: 7, printerSource: 'creator_owned',
};
const FRIDGE = {
  buyerDetail: STAKE,
  captionText: 'stall fridge, rent 5000 paid',
  onScreenCaption: 'stall fridge, rent 5000 paid',
  fridgeOpens: 1, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, fridgeSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  receipt: RECEIPT, gate: GATE, printer: PRINTER, fridge: FRIDGE,
};

describe('batch49 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH49_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'receipt-tape-tear-reveal', 'garden-gate-latch-open',
      'photo-print-slide-out', 'fridge-door-seal-open',
    ]);
    for (const s of BATCH49_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch49 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planReceiptTapeTearReveal(RECEIPT);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall receipt, rent 5000 paid');
    const b = planGardenGateLatchOpen(GATE);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall gate opening');
    expect(b.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const c = planPhotoPrintSlideOut(PRINTER);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall photo print sliding');
    expect(c.value?.spec.liveQuotaLanes).toEqual(['stt', 'critique']);
    const d = planFridgeDoorSealOpen(FRIDGE);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall fridge, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planReceiptTapeTearReveal({ ...RECEIPT, receiptSource: 'stock' }).verdict)
      .toBe('block');
    const r = planFridgeDoorSealOpen({
      ...FRIDGE, fridgeSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planPhotoPrintSlideOut({
      ...PRINTER, printerSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planGardenGateLatchOpen({ ...GATE, gateSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch49 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planReceiptTapeTearReveal({ ...RECEIPT, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planReceiptTapeTearReveal({
      ...RECEIPT, captionText: 'stall receipt 9999 paid',
      onScreenCaption: 'stall receipt 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planPhotoPrintSlideOut({
      ...PRINTER, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planFridgeDoorSealOpen({
      ...FRIDGE, captionText: 'stall fridge ９９９９ paid',
      onScreenCaption: 'stall fridge ９９９９ paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planGardenGateLatchOpen({
      ...GATE, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planPhotoPrintSlideOut({
      ...PRINTER, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planReceiptTapeTearReveal({ ...RECEIPT, onScreenCaption: 'stall receipt' }).verdict).toBe('block');
    expect(planReceiptTapeTearReveal({ ...RECEIPT, receiptTears: 3 }).verdict).toBe('block');
    expect(planReceiptTapeTearReveal({ ...RECEIPT, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planReceiptTapeTearReveal({ ...RECEIPT, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planReceiptTapeTearReveal({ ...RECEIPT, addressVisible: undefined }).verdict).toBe('block');
    expect(planGardenGateLatchOpen({ ...GATE, facesVisible: undefined }).verdict).toBe('block');
    expect(planGardenGateLatchOpen({ ...GATE, numberPlateVisible: true }).verdict).toBe('block');
    expect(planGardenGateLatchOpen({ ...GATE, addressVisible: undefined }).verdict).toBe('block');
    expect(planGardenGateLatchOpen({ ...GATE, gateOpens: 2 }).verdict).toBe('block');
    expect(planGardenGateLatchOpen({ ...GATE, payoffLine: GATE.captionText, onScreenCaption: GATE.captionText }).verdict).toBe('block');
    expect(planPhotoPrintSlideOut({ ...PRINTER, photoPrints: 2 }).verdict).toBe('block');
    expect(planPhotoPrintSlideOut({ ...PRINTER, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planPhotoPrintSlideOut({ ...PRINTER, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planFridgeDoorSealOpen({ ...FRIDGE, fridgeOpens: 2 }).verdict).toBe('block');
    expect(planFridgeDoorSealOpen({ ...FRIDGE, numberPlateVisible: true }).verdict).toBe('block');
    expect(planFridgeDoorSealOpen({ ...FRIDGE, takes: 3 }).verdict).toBe('block');
    expect(planFridgeDoorSealOpen({ ...FRIDGE, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planReceiptTapeTearReveal({
      ...RECEIPT, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planFridgeDoorSealOpen({
      ...FRIDGE, buyerDetail: 'stall fridge rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planReceiptTapeTearReveal(bad).verdict).toBe('block');
      expect(planGardenGateLatchOpen(bad).verdict).toBe('block');
      expect(planPhotoPrintSlideOut(bad).verdict).toBe('block');
      expect(planFridgeDoorSealOpen(bad).verdict).toBe('block');
    }
  });
});

describe('batch49 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch49QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'receipt_tape_tear_reveal', 'garden_gate_latch_open',
      'photo_print_slide_out', 'fridge_door_seal_open',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch49QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch49 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch49QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch49QualityForRun(RUN, {
      ...CTX,
      receipt: {
        ...RECEIPT, buyerDetail: 'stall receipt 9999 paid',
        captionText: 'stall receipt 9999 paid',
        onScreenCaption: 'stall receipt 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch49QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch49QualityForRun(run,
        { receipt: 'junk', fridge: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch49QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch49QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch49QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('batch49 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch49Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch49QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch49QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
  });
  test('server.ts quality-plan wires batch49 additively, read-only', () => {
    const src = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(src).toContain("from './server/batch49QualityWiring'");
    expect(src).toContain('planBatch49QualityForRun(');
    expect(src).toContain(
      'res.json({ ...plan, savedInstagram, batch38, batch39, batch40, batch41, batch42, batch43, batch44, batch45, batch46, batch47, batch48, batch49, batch50, batch51, batch52, batch53, batch54, batch55, batch56, batch57, batch58, batch59, batch60, batch61, batch62, batch63, batch64, batch65, batch66, batch67, batch68, batch69, batch70, batch71, batch72, batch73, batch74, batch75, batch76, batch77, batch78, batch79, batch80, batch81, batch82, batch83, batch84, batch85, batch86, batch87, batch88, batch89, batch90, batch91, batch92, batch93, batch94, batch95, batch96, batch97, batch98, batch99, batch100, batch101, batch102, batch103, batch104, batch105, batch106, batch107, batch108, batch109, batch110, batch111, batch112, batch113, batch114, batch115, batch116, batch117, batch118, batch119, batch120, batch121, batch122, batch123, batch124 })');
    const route = src.slice(src.indexOf("/quality-plan'"), src.indexOf('/hook-select'));
    expect(route).not.toContain('saveCreatorWorkspace');
  });
});
