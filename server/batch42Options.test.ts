// Batch 42 — four batch41 hunt options built dry + quality-plan
// advisory wiring. Pure/dry only: no provider, network, ledger or
// filesystem writes (source reads only); nothing approves/posts.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  BATCH42_QUALITY_SPECS,
  planLedgerPageTurnProof,
  planMenuBoardPointAndRead,
  planQueueTokenNumberCall,
  planRepairBenchBeforeAfterHands,
} from './batch42Options';
import {
  batch42QualityAdvisoryLines,
  planBatch42QualityForRun,
} from './batch42QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const LEDGER = {
  buyerDetail: STAKE,
  ledgerLine: 'rent 5000 rupees paid',
  captionText: 'rent 5000 rupees paid',
  customerNamesVisible: false,
  otherAccountFiguresVisible: false,
  takes: 2, durationSec: 6, ledgerSource: 'creator_owned',
};
const TOKEN = {
  buyerDetail: STAKE,
  question: 'what did the stall earn?',
  questionSource: 'real_comment',
  tokenCard: 'stall earned 3000 rupees',
  captionText: 'stall earned 3000 rupees',
  sensitiveDetailsCropped: true,
  takes: 2, durationSec: 5, tokenSource: 'creator_owned',
};
const REPAIR = {
  buyerDetail: STAKE,
  repairStep: 'tighten the stall hinge by hand',
  stepCount: 1,
  resultCaption: 'stall earned 3000 rupees',
  captionText: 'stall earned 3000 rupees',
  handsOnlyDeclared: true, faceVisible: false, documentsOnCamera: false,
  takes: 1, durationSec: 8, footageSource: 'creator_owned',
};
const BOARD = {
  buyerDetail: STAKE,
  boardLine: 'stall thali 3000 rupees',
  captionText: 'rent was 5000 rupees',
  otherBoardTextNonSensitiveDeclared: true,
  takes: 2, durationSec: 7, boardSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  ledgerPageTurn: LEDGER, queueToken: TOKEN,
  repairBench: REPAIR, menuBoard: BOARD,
};

describe('batch42 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH42_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'ledger-page-turn-proof', 'queue-token-number-call',
      'repair-bench-before-after-hands', 'menu-board-point-and-read',
    ]);
    for (const s of BATCH42_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch42 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planLedgerPageTurnProof(LEDGER);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('rent 5000 rupees paid');
    const b = planQueueTokenNumberCall(TOKEN);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const c = planRepairBenchBeforeAfterHands(REPAIR);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('tighten the stall hinge by hand');
    const d = planMenuBoardPointAndRead(BOARD);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall thali 3000 rupees');
    expect(d.value?.spec.liveQuotaLanes).toEqual(['stt', 'critique']);
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planLedgerPageTurnProof({ ...LEDGER, ledgerSource: 'stock' }).verdict)
      .toBe('block');
    const r = planMenuBoardPointAndRead({
      ...BOARD, boardSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planRepairBenchBeforeAfterHands({
      ...REPAIR, footageSource: 'stock', licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
  });
});

describe('batch42 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planLedgerPageTurnProof({ ...LEDGER, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planLedgerPageTurnProof({
      ...LEDGER, ledgerLine: 'rent 9999 rupees paid', captionText: 'rent 9999 rupees paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planLedgerPageTurnProof({
      ...LEDGER, ledgerLine: 'rent ९९९९ rupees', captionText: 'rent ९९९९ rupees',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planMenuBoardPointAndRead({
      ...BOARD, captionText: 'earned five thousand rupees',
    }).verdict).toBe('block');
    expect(planQueueTokenNumberCall({
      ...TOKEN, tokenCard: 'stall earned 7000 rupees', captionText: 'stall earned 7000 rupees',
    }).verdict).toBe('block');
    expect(planRepairBenchBeforeAfterHands({
      ...REPAIR, resultCaption: 'stall earned 3000 rupees guaranteed',
      captionText: 'stall earned 3000 rupees guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planLedgerPageTurnProof({ ...LEDGER, captionText: 'rent paid' }).verdict).toBe('block');
    expect(planLedgerPageTurnProof({ ...LEDGER, customerNamesVisible: undefined }).verdict).toBe('block');
    expect(planLedgerPageTurnProof({ ...LEDGER, otherAccountFiguresVisible: true }).verdict).toBe('block');
    expect(planQueueTokenNumberCall({ ...TOKEN, question: 'stall earnings' }).verdict).toBe('block');
    expect(planQueueTokenNumberCall({ ...TOKEN, questionSource: 'invented' }).verdict).toBe('block');
    expect(planQueueTokenNumberCall({
      ...TOKEN, tokenCard: 'stall token card', captionText: 'stall token card',
    }).verdict).toBe('block');
    expect(planRepairBenchBeforeAfterHands({ ...REPAIR, stepCount: 3 }).verdict).toBe('block');
    expect(planRepairBenchBeforeAfterHands({ ...REPAIR, faceVisible: undefined }).verdict).toBe('block');
    expect(planRepairBenchBeforeAfterHands({ ...REPAIR, handsOnlyDeclared: undefined }).verdict).toBe('block');
    expect(planMenuBoardPointAndRead({ ...BOARD, otherBoardTextNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planMenuBoardPointAndRead({ ...BOARD, takes: 3 }).verdict).toBe('block');
    expect(planMenuBoardPointAndRead({ ...BOARD, durationSec: 11 }).verdict).toBe('block');
    expect(planLedgerPageTurnProof({
      ...LEDGER, ledgerLine: 'account number 5000 rent', captionText: 'account number 5000 rent',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planLedgerPageTurnProof(bad).verdict).toBe('block');
      expect(planQueueTokenNumberCall(bad).verdict).toBe('block');
      expect(planRepairBenchBeforeAfterHands(bad).verdict).toBe('block');
      expect(planMenuBoardPointAndRead(bad).verdict).toBe('block');
    }
  });
});

describe('batch42 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch42QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'ledger_page_turn_proof', 'queue_token_number_call',
      'repair_bench_before_after_hands', 'menu_board_point_and_read',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch42QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch42 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch42QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch42QualityForRun(RUN, {
      ...CTX,
      ledgerPageTurn: {
        ...LEDGER, buyerDetail: 'paid 9999 rupees rent',
        ledgerLine: 'rent 9999 rupees paid', captionText: 'rent 9999 rupees paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch42QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch42QualityForRun(run, { ledgerPageTurn: 'junk', menuBoard: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch42QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch42QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch42QualityAdvisoryLines({ approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('server.ts quality-plan wires batch42 additively, read-only', () => {
    const src = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(src).toContain("from './server/batch42QualityWiring'");
    expect(src).toContain('planBatch42QualityForRun(');
    expect(src).toContain('res.json({ ...plan, savedInstagram, batch38, batch39, batch40, batch41, batch42, batch43, batch44, batch45, batch46, batch47, batch48, batch49, batch50, batch51, batch52, batch53, batch54, batch55, batch56, batch57, batch58, batch59, batch60, batch61, batch62, batch63, batch64, batch65, batch66, batch67, batch68, batch69, batch70, batch71, batch72, batch73, batch74, batch75, batch76, batch77, batch78, batch79, batch80, batch81, batch82, batch83, batch84, batch85, batch86, batch87, batch88, batch89, batch90, batch91, batch92, batch93, batch94, batch95, batch96, batch97, batch98, batch99, batch100, batch101, batch102, batch103, batch104, batch105, batch106, batch107, batch108, batch109, batch110, batch111, batch112, batch113, batch114, batch115, batch116, batch117, batch118, batch119, batch120, batch121, batch122, batch123, batch124 })');
    const route = src.slice(src.indexOf("/quality-plan'"), src.indexOf('/hook-select'));
    expect(route).not.toContain('saveCreatorWorkspace');
  });
});
