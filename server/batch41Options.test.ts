// Batch 41 — four batch40 hunt options built dry + quality-plan
// advisory wiring. Pure/dry only: no provider, network, ledger or
// filesystem writes (source reads only); nothing approves/posts.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  BATCH41_QUALITY_SPECS,
  planDoorstepOneStepDemo,
  planPaperAnswerFoldOpen,
  planPriceTagCoverReveal,
  planShelfScanThreeSeconds,
} from './batch41Options';
import {
  batch41QualityAdvisoryLines,
  planBatch41QualityForRun,
} from './batch41QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const TAG = {
  buyerDetail: STAKE,
  question: 'what does the stall rent tag say?',
  questionSource: 'real_comment',
  priceTag: 'rent tag 5000 rupees',
  captionText: 'rent tag 5000 rupees',
  sensitiveDetailsCropped: true,
  takes: 2,
  durationSec: 6,
  tagSource: 'creator_owned',
};
const SHELF = {
  buyerDetail: STAKE,
  shelfDetail: 'stall shelf with rent receipt 5000',
  captionText: 'stall shelf with rent receipt 5000',
  takes: 2,
  durationSec: 3,
  customerFacesVisible: false,
  documentsOnCamera: false,
  footageSource: 'creator_owned',
};
const PAPER = {
  buyerDetail: STAKE,
  question: 'did the stall cover rent?',
  answer: 'stall earned 3000 rupees after rent',
  handwritingLegibleDeclared: true,
  takes: 1,
  durationSec: 5,
  paperSource: 'creator_owned',
};
const DOOR = {
  buyerDetail: STAKE,
  step: 'place the stall cash box by the door',
  captionText: 'place the stall cash box by the door',
  stepCount: 1,
  takes: 2,
  durationSec: 8,
  faceVisible: false,
  documentsOnCamera: false,
  addressDetailsVisible: false,
  footageSource: 'creator_owned',
};
const RUN = { hook: 'generated hook with 99999 rupees', buyerDetail: STAKE, scenes: [] };
const CTX = {
  priceTagReveal: TAG, shelfScan: SHELF,
  paperAnswer: PAPER, doorstepDemo: DOOR,
};

describe('batch41 specs envelope', () => {
  test('4 hunt ids, advisory envelope, gate on, no publish/spend', () => {
    expect(BATCH41_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'price-tag-cover-reveal', 'shelf-scan-three-seconds',
      'paper-answer-fold-open', 'doorstep-one-step-demo',
    ]);
    for (const s of BATCH41_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.autoPublish).toBe(false);
      expect(s.publishes).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
    }
  });
  test('stake is buyerDetail only in every planner', () => {
    const hookOnly = { hook: STAKE, buyerDetail: undefined };
    expect(planPriceTagCoverReveal({ ...TAG, ...hookOnly }).verdict).toBe('block');
    expect(planShelfScanThreeSeconds({ ...SHELF, ...hookOnly }).verdict).toBe('block');
    expect(planPaperAnswerFoldOpen({ ...PAPER, ...hookOnly }).verdict).toBe('block');
    expect(planDoorstepOneStepDemo({ ...DOOR, ...hookOnly }).verdict).toBe('block');
    expect(planPriceTagCoverReveal({ ...TAG, buyerDetail: '[insert stake]' }).verdict).toBe('block');
    expect(planPaperAnswerFoldOpen(null).verdict).toBe('block');
    expect(planDoorstepOneStepDemo('junk').verdict).toBe('block');
  });
  test('invented figures block in digits, spelled, and unicode scripts', () => {
    expect(planPriceTagCoverReveal({
      ...TAG, priceTag: 'rent tag 9000 rupees', captionText: 'rent tag 9000 rupees',
    }).verdict).toBe('block');
    // Odia ୯୯୯୯ / Devanagari ९९९९ / fullwidth ９９９９ = 9999
    expect(planPriceTagCoverReveal({
      ...TAG, priceTag: 'rent tag ୯୯୯୯ rupees', captionText: 'rent tag ୯୯୯୯ rupees',
    }).verdict).toBe('block');
    expect(planShelfScanThreeSeconds({
      ...SHELF,
      shelfDetail: 'stall shelf with rent receipt ९९९९',
      captionText: 'stall shelf with rent receipt ९९९९',
    }).verdict).toBe('block');
    expect(planPaperAnswerFoldOpen({
      ...PAPER, answer: 'stall earned ９９９９ rupees after rent',
    }).verdict).toBe('block');
    expect(planPaperAnswerFoldOpen({
      ...PAPER, answer: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    expect(planDoorstepOneStepDemo({
      ...DOOR,
      step: 'stall rent is guaranteed covered daily',
      captionText: 'stall rent is guaranteed covered daily',
    }).verdict).toBe('block');
    // Unicode figure that IS in buyerDetail passes the figure gate
    expect(planPriceTagCoverReveal({
      ...TAG, priceTag: 'rent tag ୫୦୦୦ rupees', captionText: 'rent tag ୫୦୦୦ rupees',
    }).verdict).toBe('pass');
  });
  test('creator-material ask ceiling: >2 takes or >10s blocks everywhere', () => {
    expect(planPriceTagCoverReveal({ ...TAG, takes: 3 }).verdict).toBe('block');
    expect(planShelfScanThreeSeconds({ ...SHELF, durationSec: 11 }).verdict).toBe('block');
    expect(planPaperAnswerFoldOpen({ ...PAPER, takes: 0 }).verdict).toBe('block');
    expect(planDoorstepOneStepDemo({ ...DOOR, durationSec: Number.NaN }).verdict).toBe('block');
  });
});

describe('batch41 price-tag cover reveal', () => {
  test('pass: caption verbatim, stake verbatim in steps', () => {
    const r = planPriceTagCoverReveal(TAG);
    expect(r.verdict).toBe('pass');
    expect(r.value?.captionText).toBe(TAG.priceTag);
    expect(r.value?.steps.join(' ')).toContain(STAKE);
    expect(r.value?.licenceVerbatim).toBeNull();
  });
  test('blocks: figureless tag, paraphrase, assertion, uncropped, sensitive, bad source', () => {
    expect(planPriceTagCoverReveal({
      ...TAG, priceTag: 'rent tag paid in full', captionText: 'rent tag paid in full',
    }).verdict).toBe('block');
    expect(planPriceTagCoverReveal({ ...TAG, captionText: 'rent was paid' }).verdict).toBe('block');
    expect(planPriceTagCoverReveal({
      ...TAG, question: 'the stall rent tag says this',
    }).verdict).toBe('block');
    expect(planPriceTagCoverReveal({ ...TAG, questionSource: 'audience' }).verdict).toBe('block');
    expect(planPriceTagCoverReveal({ ...TAG, sensitiveDetailsCropped: undefined }).verdict).toBe('block');
    expect(planPriceTagCoverReveal({
      ...TAG, priceTag: 'account number 5000 rent', captionText: 'account number 5000 rent',
    }).verdict).toBe('block');
    expect(planPriceTagCoverReveal({ ...TAG, tagSource: 'found_online' }).verdict).toBe('block');
  });
  test('licence: stock needs it verbatim; creator-supplied question warns', () => {
    expect(planPriceTagCoverReveal({ ...TAG, tagSource: 'stock' }).verdict).toBe('block');
    const r = planPriceTagCoverReveal({
      ...TAG, tagSource: 'stock',
      licenceNote: 'Editorial only — all rights reserved',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('Editorial only — all rights reserved');
    expect(r.warnings.join(' ')).toContain('NOT cleared');
    const q = planPriceTagCoverReveal({ ...TAG, questionSource: 'creator_supplied_declared' });
    expect(q.verdict).toBe('warn');
    expect(q.warnings.join(' ')).toContain('creator-supplied');
  });
});

describe('batch41 shelf scan three seconds', () => {
  test('pass: caption mirrors detail verbatim, stake in steps', () => {
    const r = planShelfScanThreeSeconds(SHELF);
    expect(r.verdict).toBe('pass');
    expect(r.value?.captionText).toBe(SHELF.shelfDetail);
    expect(r.value?.steps.join(' ')).toContain(STAKE);
  });
  test('blocks: paraphrase, unstaked detail, faces/docs undeclared, bad source', () => {
    expect(planShelfScanThreeSeconds({ ...SHELF, captionText: 'our shelf today' }).verdict).toBe('block');
    expect(planShelfScanThreeSeconds({
      ...SHELF, shelfDetail: 'bright colourful jars in a row',
      captionText: 'bright colourful jars in a row',
    }).verdict).toBe('block');
    expect(planShelfScanThreeSeconds({ ...SHELF, customerFacesVisible: undefined }).verdict).toBe('block');
    expect(planShelfScanThreeSeconds({ ...SHELF, documentsOnCamera: true }).verdict).toBe('block');
    expect(planShelfScanThreeSeconds({ ...SHELF, footageSource: 'borrowed' }).verdict).toBe('block');
  });
  test('stock footage needs licence verbatim and warns not creator material', () => {
    expect(planShelfScanThreeSeconds({ ...SHELF, footageSource: 'stock' }).verdict).toBe('block');
    const r = planShelfScanThreeSeconds({
      ...SHELF, footageSource: 'stock', licenceNote: 'Pexels licence as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('Pexels licence as supplied');
    expect(r.warnings.join(' ')).toContain('not creator material');
  });
});

describe('batch41 paper answer fold-open', () => {
  test('pass: unfold to supplied answer, legibility declared not measured', () => {
    const r = planPaperAnswerFoldOpen(PAPER);
    expect(r.verdict).toBe('pass');
    expect(r.value?.steps.join(' ')).toContain(STAKE);
    expect(r.value?.steps.join(' ')).toContain('not measured dry');
  });
  test('blocks: assertion, repeat answer, unstaked answer, undeclared legibility, stock paper', () => {
    expect(planPaperAnswerFoldOpen({
      ...PAPER, question: 'the stall covered rent',
    }).verdict).toBe('block');
    expect(planPaperAnswerFoldOpen({ ...PAPER, answer: PAPER.question }).verdict).toBe('block');
    expect(planPaperAnswerFoldOpen({
      ...PAPER, answer: 'just keep going daily now',
    }).verdict).toBe('block');
    expect(planPaperAnswerFoldOpen({ ...PAPER, handwritingLegibleDeclared: undefined }).verdict).toBe('block');
    expect(planPaperAnswerFoldOpen({
      ...PAPER, paperSource: 'stock', licenceNote: 'stock paper licence as supplied',
    }).verdict).toBe('block');
  });
  test('restrictive licenceNote carried verbatim and warns', () => {
    const r = planPaperAnswerFoldOpen({
      ...PAPER, licenceNote: 'No commercial use — as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('No commercial use — as supplied');
    expect(r.warnings.join(' ')).toContain('NOT cleared');
  });
});

describe('batch41 doorstep one-step demo', () => {
  test('pass: caption verbatim, declared absences, stake in steps', () => {
    const r = planDoorstepOneStepDemo(DOOR);
    expect(r.verdict).toBe('pass');
    expect(r.value?.captionText).toBe(DOOR.step);
    expect(r.value?.steps.join(' ')).toContain(STAKE);
  });
  test('blocks: second step, paraphrase, unstaked step, face/docs/address undeclared', () => {
    expect(planDoorstepOneStepDemo({ ...DOOR, stepCount: 2 }).verdict).toBe('block');
    expect(planDoorstepOneStepDemo({ ...DOOR, stepCount: undefined }).verdict).toBe('block');
    expect(planDoorstepOneStepDemo({ ...DOOR, captionText: 'cash box by door' }).verdict).toBe('block');
    expect(planDoorstepOneStepDemo({
      ...DOOR, step: 'wave at the camera and smile',
      captionText: 'wave at the camera and smile',
    }).verdict).toBe('block');
    expect(planDoorstepOneStepDemo({ ...DOOR, faceVisible: undefined }).verdict).toBe('block');
    expect(planDoorstepOneStepDemo({ ...DOOR, documentsOnCamera: true }).verdict).toBe('block');
    expect(planDoorstepOneStepDemo({ ...DOOR, addressDetailsVisible: undefined }).verdict).toBe('block');
  });
  test('stock footage needs licence verbatim and warns', () => {
    expect(planDoorstepOneStepDemo({ ...DOOR, footageSource: 'stock' }).verdict).toBe('block');
    const r = planDoorstepOneStepDemo({
      ...DOOR, footageSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
  });
});

describe('batch41 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch41QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'price_tag_cover_reveal', 'shelf_scan_three_seconds',
      'paper_answer_fold_open', 'doorstep_one_step_demo',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch41QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch41 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch41QualityForRun({ ...RUN, buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch41QualityForRun(RUN, {
      ...CTX,
      priceTagReveal: {
        ...TAG, buyerDetail: 'paid 9999 rupees rent',
        priceTag: 'rent tag 9999 rupees', captionText: 'rent tag 9999 rupees',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch41QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch41QualityForRun(run, { priceTagReveal: 'junk', doorstepDemo: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch41QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch41QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch41QualityAdvisoryLines({ approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('server.ts quality-plan wires batch41 additively, read-only', () => {
    const src = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(src).toContain("from './server/batch41QualityWiring'");
    expect(src).toContain('planBatch41QualityForRun(');
    expect(src).toContain('res.json({ ...plan, savedInstagram, batch38, batch39, batch40, batch41, batch42, batch43, batch44, batch45, batch46, batch47, batch48, batch49, batch50, batch51, batch52, batch53, batch54, batch55, batch56, batch57, batch58, batch59, batch60, batch61, batch62, batch63, batch64, batch65, batch66, batch67, batch68, batch69, batch70, batch71, batch72, batch73, batch74, batch75, batch76, batch77, batch78, batch79, batch80, batch81, batch82, batch83, batch84, batch85, batch86, batch87, batch88, batch89, batch90, batch91, batch92, batch93, batch94, batch95, batch96, batch97, batch98, batch99, batch100, batch101, batch102, batch103, batch104, batch105, batch106, batch107, batch108, batch109, batch110, batch111, batch112, batch113, batch114, batch115, batch116, batch117, batch118, batch119, batch120, batch121, batch122, batch123, batch124 })');
    const route = src.slice(src.indexOf("/quality-plan'"), src.indexOf('/hook-select'));
    expect(route).not.toContain('saveCreatorWorkspace');
  });
});
