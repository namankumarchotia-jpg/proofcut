// Batch 40 — four batch39 hunt options built dry + quality-plan
// advisory wiring. Pure/dry only: no provider, network, ledger or
// filesystem writes (source reads only); nothing approves/posts.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  BATCH40_QUALITY_SPECS,
  planBeforeYouPayPause,
  planHandCountChecklist,
  planOneObjectOneClaim,
  planReceiptReadAloud,
} from './batch40Options';
import {
  batch40QualityAdvisoryLines,
  planBatch40QualityForRun,
} from './batch40QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const READ = {
  buyerDetail: STAKE,
  receiptDetail: 'rent receipt 5000 rupees paid',
  captionText: 'rent receipt 5000 rupees paid',
  sensitiveDetailsCropped: true,
  takes: 1,
  durationSec: 4,
  voiceSource: 'creator_take',
  proofSource: 'creator_owned',
};
const COUNT = {
  buyerDetail: STAKE,
  checklistSteps: ['check the rent receipt', 'count stall earnings', 'write the balance down'],
  captions: ['check the rent receipt', 'count stall earnings', 'write the balance down'],
  takes: 2,
  durationSec: 10,
  faceVisible: false,
  documentsOnCamera: false,
  footageSource: 'creator_owned',
};
const OBJECT = {
  buyerDetail: STAKE,
  object: 'the stall cash box',
  claim: 'stall earned 3000 rupees after rent',
  proofDetail: 'rent receipt 5000 rupees paid',
  objectCount: 1,
  sensitiveDetailsCropped: true,
  objectSource: 'creator_owned',
};
const PAUSE = {
  buyerDetail: STAKE,
  question: 'before you pay rent, check what?',
  questionSource: 'real_comment',
  pauseSec: 1,
  answer: 'stall earned 3000 rupees after rent',
  endCardText: 'before you pay rent, check what?',
};
const RUN = { hook: 'generated hook with 99999 rupees', buyerDetail: STAKE, scenes: [] };
const CTX = {
  receiptReadAloud: READ, handCount: COUNT,
  oneObject: OBJECT, beforeYouPay: PAUSE,
};

describe('batch40 specs envelope', () => {
  test('4 hunt ids, advisory envelope, gate on, no publish/spend', () => {
    expect(BATCH40_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'receipt-read-aloud', 'hand-count-checklist',
      'one-object-one-claim', 'before-you-pay-pause',
    ]);
    for (const s of BATCH40_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.autoPublish).toBe(false);
      expect(s.publishes).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
    }
  });
  test('stake is buyerDetail only in every planner', () => {
    const hookOnly = { hook: STAKE, buyerDetail: undefined };
    expect(planReceiptReadAloud({ ...READ, ...hookOnly }).verdict).toBe('block');
    expect(planHandCountChecklist({ ...COUNT, ...hookOnly }).verdict).toBe('block');
    expect(planOneObjectOneClaim({ ...OBJECT, ...hookOnly }).verdict).toBe('block');
    expect(planBeforeYouPayPause({ ...PAUSE, ...hookOnly }).verdict).toBe('block');
    expect(planReceiptReadAloud({ ...READ, buyerDetail: '[insert stake]' }).verdict).toBe('block');
    expect(planBeforeYouPayPause(null).verdict).toBe('block');
    expect(planHandCountChecklist('junk').verdict).toBe('block');
  });
  test('invented figures block in digits, spelled, and unicode scripts', () => {
    expect(planReceiptReadAloud({
      ...READ, receiptDetail: 'rent receipt 9000 rupees paid',
      captionText: 'rent receipt 9000 rupees paid',
    }).verdict).toBe('block');
    // Odia ୯୯୯୯ / Devanagari ९९९९ / fullwidth ９９９９ = 9999
    expect(planReceiptReadAloud({
      ...READ, receiptDetail: 'rent receipt ୯୯୯୯ rupees paid',
      captionText: 'rent receipt ୯୯୯୯ rupees paid',
    }).verdict).toBe('block');
    expect(planHandCountChecklist({
      ...COUNT,
      checklistSteps: ['check rent ९९९९ receipt', 'count stall earnings'],
      captions: ['check rent ९९९९ receipt', 'count stall earnings'],
    }).verdict).toBe('block');
    expect(planOneObjectOneClaim({ ...OBJECT, claim: 'stall earned ９９９９ rupees after rent' }).verdict).toBe('block');
    expect(planBeforeYouPayPause({ ...PAUSE, answer: 'stall earned five thousand rupees' }).verdict).toBe('block');
    expect(planBeforeYouPayPause({ ...PAUSE, answer: 'stall rent is guaranteed covered' }).verdict).toBe('block');
    // Unicode figure that IS in buyerDetail passes the figure gate
    expect(planReceiptReadAloud({
      ...READ, receiptDetail: 'rent receipt ୫୦୦୦ rupees paid',
      captionText: 'rent receipt ୫୦୦୦ rupees paid',
    }).verdict).toBe('pass');
  });
});

describe('batch40 receipt read aloud', () => {
  test('pass: caption verbatim, stake verbatim in steps', () => {
    const r = planReceiptReadAloud(READ);
    expect(r.verdict).toBe('pass');
    expect(r.value?.captionText).toBe(READ.receiptDetail);
    expect(r.value?.steps.join(' ')).toContain(STAKE);
    expect(r.value?.licenceVerbatim).toBeNull();
  });
  test('blocks: paraphrase, uncropped, sensitive, spliced, bad duration/source', () => {
    expect(planReceiptReadAloud({ ...READ, captionText: 'rent was paid' }).verdict).toBe('block');
    expect(planReceiptReadAloud({ ...READ, sensitiveDetailsCropped: undefined }).verdict).toBe('block');
    expect(planReceiptReadAloud({
      ...READ, receiptDetail: 'account number 5000 rent paid',
      captionText: 'account number 5000 rent paid',
    }).verdict).toBe('block');
    expect(planReceiptReadAloud({ ...READ, takes: 2 }).verdict).toBe('block');
    expect(planReceiptReadAloud({ ...READ, durationSec: Number.NaN }).verdict).toBe('block');
    expect(planReceiptReadAloud({ ...READ, durationSec: 20 }).verdict).toBe('block');
    expect(planReceiptReadAloud({ ...READ, voiceSource: 'ai_voice' }).verdict).toBe('block');
    expect(planReceiptReadAloud({ ...READ, proofSource: 'found_online' }).verdict).toBe('block');
  });
  test('licence: stock/TTS need it verbatim; both together block', () => {
    expect(planReceiptReadAloud({ ...READ, proofSource: 'stock' }).verdict).toBe('block');
    const r = planReceiptReadAloud({
      ...READ, proofSource: 'stock',
      licenceNote: 'Editorial only — all rights reserved',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('Editorial only — all rights reserved');
    expect(r.warnings.join(' ')).toContain('NOT cleared');
    expect(planReceiptReadAloud({
      ...READ, voiceSource: 'tts_declared', proofSource: 'stock',
      licenceNote: 'one note for both',
    }).verdict).toBe('block');
    const tts = planReceiptReadAloud({
      ...READ, voiceSource: 'tts_declared', licenceNote: 'Vendor TTS terms as supplied',
    });
    expect(tts.verdict).toBe('warn');
    expect(tts.warnings.join(' ')).toContain('label required');
  });
});

describe('batch40 hand-count checklist', () => {
  test('pass: captions mirror steps verbatim', () => {
    const r = planHandCountChecklist(COUNT);
    expect(r.verdict).toBe('pass');
    expect(r.value?.captions).toEqual(COUNT.checklistSteps);
    expect(r.value?.steps.join(' ')).toContain(STAKE);
  });
  test('blocks: repeat steps, paraphrased caption, over ask, face/docs undeclared', () => {
    expect(planHandCountChecklist({
      ...COUNT, checklistSteps: ['same step here', 'same step here'],
      captions: ['same step here', 'same step here'],
    }).verdict).toBe('block');
    expect(planHandCountChecklist({
      ...COUNT, captions: ['check receipt', 'count earnings', 'write balance'],
    }).verdict).toBe('block');
    expect(planHandCountChecklist({ ...COUNT, takes: 4 }).verdict).toBe('block');
    expect(planHandCountChecklist({ ...COUNT, durationSec: 13 }).verdict).toBe('block');
    expect(planHandCountChecklist({ ...COUNT, faceVisible: undefined }).verdict).toBe('block');
    expect(planHandCountChecklist({ ...COUNT, documentsOnCamera: true }).verdict).toBe('block');
    expect(planHandCountChecklist({
      ...COUNT, checklistSteps: ['only one step'], captions: ['only one step'],
    }).verdict).toBe('block');
  });
  test('stock footage needs licence verbatim and warns not creator material', () => {
    expect(planHandCountChecklist({ ...COUNT, footageSource: 'stock' }).verdict).toBe('block');
    const r = planHandCountChecklist({
      ...COUNT, footageSource: 'stock', licenceNote: 'Pexels licence as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('Pexels licence as supplied');
    expect(r.warnings.join(' ')).toContain('not creator material');
  });
});

describe('batch40 one object one claim', () => {
  test('pass: object, claim, proof in order, stake verbatim', () => {
    const r = planOneObjectOneClaim(OBJECT);
    expect(r.verdict).toBe('pass');
    expect(r.value?.steps.join(' ')).toContain(STAKE);
  });
  test('blocks: second object, unstaked claim, repeat claim, uncropped', () => {
    expect(planOneObjectOneClaim({ ...OBJECT, objectCount: 2 }).verdict).toBe('block');
    expect(planOneObjectOneClaim({ ...OBJECT, objectCount: undefined }).verdict).toBe('block');
    expect(planOneObjectOneClaim({ ...OBJECT, claim: 'best quality in town today' }).verdict).toBe('block');
    expect(planOneObjectOneClaim({ ...OBJECT, claim: OBJECT.proofDetail }).verdict).toBe('block');
    expect(planOneObjectOneClaim({ ...OBJECT, sensitiveDetailsCropped: false }).verdict).toBe('block');
    expect(planOneObjectOneClaim({ ...OBJECT, objectSource: 'borrowed' }).verdict).toBe('block');
  });
  test('stock object needs licence verbatim and warns', () => {
    expect(planOneObjectOneClaim({ ...OBJECT, objectSource: 'stock' }).verdict).toBe('block');
    const r = planOneObjectOneClaim({
      ...OBJECT, objectSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
  });
});

describe('batch40 before-you-pay pause', () => {
  test('pass: declared pause, end card verbatim', () => {
    const r = planBeforeYouPayPause(PAUSE);
    expect(r.verdict).toBe('pass');
    expect(r.value?.steps.join(' ')).toContain('1s declared');
    expect(r.value?.steps.join(' ')).toContain('not measured dry');
  });
  test('creator-supplied question warns, never as audience quote', () => {
    const r = planBeforeYouPayPause({ ...PAUSE, questionSource: 'creator_supplied_declared' });
    expect(r.verdict).toBe('warn');
    expect(r.warnings.join(' ')).toContain('creator-supplied');
  });
  test('blocks: assertion, undeclared source, bad pause, reworded end card', () => {
    expect(planBeforeYouPayPause({
      ...PAUSE, question: 'check this before rent', endCardText: 'check this before rent',
    }).verdict).toBe('block');
    expect(planBeforeYouPayPause({ ...PAUSE, questionSource: 'audience' }).verdict).toBe('block');
    expect(planBeforeYouPayPause({ ...PAUSE, pauseSec: 0.2 }).verdict).toBe('block');
    expect(planBeforeYouPayPause({ ...PAUSE, pauseSec: Number.POSITIVE_INFINITY }).verdict).toBe('block');
    expect(planBeforeYouPayPause({ ...PAUSE, endCardText: 'check what before rent?' }).verdict).toBe('block');
    expect(planBeforeYouPayPause({ ...PAUSE, answer: PAUSE.question }).verdict).toBe('block');
    expect(planBeforeYouPayPause({ ...PAUSE, answer: 'just keep going daily' }).verdict).toBe('block');
  });
});

describe('batch40 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch40QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'receipt_read_aloud', 'hand_count_checklist',
      'one_object_one_claim', 'before_you_pay_pause',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch40QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch40 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch40QualityForRun({ ...RUN, buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch40QualityForRun(RUN, {
      ...CTX,
      receiptReadAloud: {
        ...READ, buyerDetail: 'paid 9999 rupees rent',
        receiptDetail: 'rent receipt 9999 rupees paid',
        captionText: 'rent receipt 9999 rupees paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch40QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch40QualityForRun(run, { receiptReadAloud: 'junk', beforeYouPay: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch40QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch40QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch40QualityAdvisoryLines({ approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('server.ts quality-plan wires batch40 additively, read-only', () => {
    const src = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(src).toContain("from './server/batch40QualityWiring'");
    expect(src).toContain('planBatch40QualityForRun(');
    expect(src).toContain('res.json({ ...plan, savedInstagram, batch38, batch39, batch40, batch41, batch42, batch43, batch44, batch45, batch46, batch47, batch48, batch49, batch50, batch51, batch52, batch53, batch54, batch55, batch56, batch57, batch58, batch59, batch60, batch61, batch62, batch63, batch64, batch65, batch66, batch67, batch68, batch69, batch70, batch71, batch72, batch73, batch74, batch75, batch76, batch77, batch78, batch79, batch80, batch81, batch82, batch83, batch84, batch85, batch86, batch87, batch88, batch89, batch90, batch91, batch92, batch93, batch94, batch95, batch96, batch97, batch98, batch99, batch100, batch101, batch102, batch103, batch104, batch105, batch106, batch107, batch108, batch109, batch110, batch111, batch112, batch113, batch114, batch115, batch116, batch117, batch118, batch119, batch120, batch121, batch122, batch123, batch124 })');
    const route = src.slice(src.indexOf("/quality-plan'"), src.indexOf('/hook-select'));
    expect(route).not.toContain('saveCreatorWorkspace');
  });
});
