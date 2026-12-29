// Batch 39 — four batch38 hunt options built dry + quality-plan
// advisory wiring. Pure/dry only: no provider, network, ledger or
// filesystem writes (source reads only); nothing approves/posts.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  BATCH39_QUALITY_SPECS,
  planObjectionCaptionFirst,
  planQuietThenNormalVoice,
  planSilentReceiptZoom,
  planTwoHandDemoLoop,
} from './batch39Options';
import {
  batch39QualityAdvisoryLines,
  planBatch39QualityForRun,
} from './batch39QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const RECEIPT = {
  buyerDetail: STAKE,
  proofDetail: 'rent receipt 5000 rupees paid',
  captionText: 'rent receipt 5000 rupees paid',
  sensitiveDetailsCropped: true,
  proofSource: 'creator_owned',
  holdSec: 2,
};
const OBJECTION = {
  buyerDetail: STAKE,
  objection: 'rent eats everything, why bother?',
  captionText: 'rent eats everything, why bother?',
  objectionSource: 'real_comment',
  answer: 'stall earned 3000 rupees after rent',
};
const DEMO = {
  buyerDetail: STAKE,
  action: 'hands fold the stall ledger shut then reopen it',
  takes: 2,
  durationSec: 9,
  handsVisible: 'both',
  faceVisible: false,
  documentsOnCamera: false,
  firstFrameDescription: 'hands hold stall ledger open flat',
  lastFrameDescription: 'hands return stall ledger open flat',
  footageSource: 'creator_owned',
};
const VOICE = {
  buyerDetail: STAKE,
  hookLine: 'listen, rent nearly closed the stall',
  payoffLine: 'stall earned 3000 rupees after rent',
  voiceSource: 'creator_take',
  sameTake: true,
  quietLevelDbfs: -30,
  normalLevelDbfs: -16,
};
const RUN = { hook: 'generated hook with 99999 rupees', buyerDetail: STAKE, scenes: [] };
const CTX = {
  receiptZoom: RECEIPT, objectionCaption: OBJECTION,
  twoHandDemo: DEMO, quietVoice: VOICE,
};

describe('batch39 specs envelope', () => {
  test('4 hunt ids, advisory envelope, gate on, no publish/spend', () => {
    expect(BATCH39_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'silent-receipt-zoom', 'objection-caption-first',
      'two-hand-demo-loop', 'quiet-then-normal-voice',
    ]);
    for (const s of BATCH39_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.autoPublish).toBe(false);
      expect(s.publishes).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
    }
  });
  test('stake is buyerDetail only in every planner', () => {
    const hookOnly = { hook: STAKE };
    expect(planSilentReceiptZoom({ ...RECEIPT, ...hookOnly, buyerDetail: undefined }).verdict).toBe('block');
    expect(planObjectionCaptionFirst({ ...OBJECTION, ...hookOnly, buyerDetail: undefined }).verdict).toBe('block');
    expect(planTwoHandDemoLoop({ ...DEMO, ...hookOnly, buyerDetail: undefined }).verdict).toBe('block');
    expect(planQuietThenNormalVoice({ ...VOICE, ...hookOnly, buyerDetail: undefined }).verdict).toBe('block');
    expect(planSilentReceiptZoom({ ...RECEIPT, buyerDetail: '[insert stake]' }).verdict).toBe('block');
    expect(planQuietThenNormalVoice(null).verdict).toBe('block');
    expect(planTwoHandDemoLoop('junk').verdict).toBe('block');
  });
  test('invented figures block in digits, spelled, and unicode scripts', () => {
    // ASCII invented
    expect(planSilentReceiptZoom({ ...RECEIPT, proofDetail: 'rent receipt 9000 rupees paid', captionText: 'rent receipt 9000 rupees paid' }).verdict).toBe('block');
    // Odia digits ୯୯୯୯ = 9999, Devanagari ९९९९, fullwidth ９９９９
    expect(planSilentReceiptZoom({ ...RECEIPT, proofDetail: 'rent receipt ୯୯୯୯ rupees paid', captionText: 'rent receipt ୯୯୯୯ rupees paid' }).verdict).toBe('block');
    expect(planObjectionCaptionFirst({ ...OBJECTION, answer: 'stall earned ९९९९ rupees after rent' }).verdict).toBe('block');
    expect(planTwoHandDemoLoop({ ...DEMO, action: 'hands count ９９９９ rupees at the stall' }).verdict).toBe('block');
    // Spelled invented
    expect(planQuietThenNormalVoice({ ...VOICE, payoffLine: 'stall earned five thousand rupees' }).verdict).toBe('block');
    expect(planObjectionCaptionFirst({ ...OBJECTION, answer: 'stall rent is guaranteed covered' }).verdict).toBe('block');
    // Unicode figure that IS in buyerDetail passes the figure gate
    expect(planSilentReceiptZoom({ ...RECEIPT, proofDetail: 'rent receipt ୫୦୦୦ rupees paid', captionText: 'rent receipt ୫୦୦୦ rupees paid' }).verdict).toBe('pass');
  });
});

describe('batch39 silent receipt zoom', () => {
  test('pass: caption verbatim, stake verbatim in steps', () => {
    const r = planSilentReceiptZoom(RECEIPT);
    expect(r.verdict).toBe('pass');
    expect(r.value?.captionText).toBe(RECEIPT.proofDetail);
    expect(r.value?.steps.join(' ')).toContain(STAKE);
    expect(r.value?.licenceVerbatim).toBeNull();
  });
  test('blocks: paraphrased caption, uncropped, sensitive, bad hold/source', () => {
    expect(planSilentReceiptZoom({ ...RECEIPT, captionText: 'rent was paid in full' }).verdict).toBe('block');
    expect(planSilentReceiptZoom({ ...RECEIPT, sensitiveDetailsCropped: undefined }).verdict).toBe('block');
    expect(planSilentReceiptZoom({ ...RECEIPT, proofDetail: 'account number 5000 rent paid', captionText: 'account number 5000 rent paid' }).verdict).toBe('block');
    expect(planSilentReceiptZoom({ ...RECEIPT, proofDetail: 'rent 5000 paid by a@b.example', captionText: 'rent 5000 paid by a@b.example' }).verdict).toBe('block');
    expect(planSilentReceiptZoom({ ...RECEIPT, holdSec: 0.5 }).verdict).toBe('block');
    expect(planSilentReceiptZoom({ ...RECEIPT, holdSec: Number.NaN }).verdict).toBe('block');
    expect(planSilentReceiptZoom({ ...RECEIPT, proofSource: 'found_online' }).verdict).toBe('block');
    expect(planSilentReceiptZoom({ ...RECEIPT, proofDetail: 'rent\u200breceipt 5000 paid', captionText: 'rent\u200breceipt 5000 paid' }).verdict).toBe('block');
  });
  test('licence: stock needs it, restrictive carried verbatim with warn', () => {
    expect(planSilentReceiptZoom({ ...RECEIPT, proofSource: 'stock' }).verdict).toBe('block');
    const r = planSilentReceiptZoom({
      ...RECEIPT, proofSource: 'stock',
      licenceNote: 'Editorial only — all rights reserved',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('Editorial only — all rights reserved');
    expect(r.warnings.join(' ')).toContain('NOT cleared');
  });
});

describe('batch39 objection caption first', () => {
  test('pass + paraphrase warns, never as verbatim quote', () => {
    expect(planObjectionCaptionFirst(OBJECTION).verdict).toBe('pass');
    const r = planObjectionCaptionFirst({ ...OBJECTION, objectionSource: 'creator_paraphrase_declared' });
    expect(r.verdict).toBe('warn');
    expect(r.warnings.join(' ')).toContain('paraphrase');
  });
  test('blocks: softened caption, undeclared source, echo answer, unstaked answer', () => {
    expect(planObjectionCaptionFirst({ ...OBJECTION, captionText: 'rent is a bit much?' }).verdict).toBe('block');
    expect(planObjectionCaptionFirst({ ...OBJECTION, objectionSource: 'audience' }).verdict).toBe('block');
    expect(planObjectionCaptionFirst({ ...OBJECTION, answer: OBJECTION.objection }).verdict).toBe('block');
    expect(planObjectionCaptionFirst({ ...OBJECTION, answer: 'just keep going daily' }).verdict).toBe('block');
    expect(planObjectionCaptionFirst({ ...OBJECTION, objection: '[real objection here]', captionText: '[real objection here]' }).verdict).toBe('block');
  });
});

describe('batch39 two-hand demo loop', () => {
  test('pass: loop echo words reported', () => {
    const r = planTwoHandDemoLoop(DEMO);
    expect(r.verdict).toBe('pass');
    expect(r.value?.loopEchoWords).toContain('ledger');
  });
  test('blocks: takes/duration over ask, face/docs undeclared, no loop echo', () => {
    expect(planTwoHandDemoLoop({ ...DEMO, takes: 3 }).verdict).toBe('block');
    expect(planTwoHandDemoLoop({ ...DEMO, takes: 1.5 }).verdict).toBe('block');
    expect(planTwoHandDemoLoop({ ...DEMO, durationSec: 11 }).verdict).toBe('block');
    expect(planTwoHandDemoLoop({ ...DEMO, durationSec: Number.POSITIVE_INFINITY }).verdict).toBe('block');
    expect(planTwoHandDemoLoop({ ...DEMO, handsVisible: 'left' }).verdict).toBe('block');
    expect(planTwoHandDemoLoop({ ...DEMO, faceVisible: undefined }).verdict).toBe('block');
    expect(planTwoHandDemoLoop({ ...DEMO, documentsOnCamera: true }).verdict).toBe('block');
    expect(planTwoHandDemoLoop({ ...DEMO, lastFrameDescription: 'empty counter, lights dimmed' }).verdict).toBe('block');
  });
  test('stock footage needs licence verbatim and warns not creator material', () => {
    expect(planTwoHandDemoLoop({ ...DEMO, footageSource: 'stock' }).verdict).toBe('block');
    const r = planTwoHandDemoLoop({ ...DEMO, footageSource: 'stock', licenceNote: 'Pexels licence as supplied' });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('Pexels licence as supplied');
    expect(r.warnings.join(' ')).toContain('not creator material');
  });
});

describe('batch39 quiet-then-normal voice', () => {
  test('pass: declared contrast reported, not measured', () => {
    const r = planQuietThenNormalVoice(VOICE);
    expect(r.verdict).toBe('pass');
    expect(r.value?.steps.join(' ')).toContain('+14dB');
    expect(r.value?.steps.join(' ')).toContain('not measured dry');
  });
  test('blocks: spliced take, flat/buried contrast, NaN levels, repeat payoff', () => {
    expect(planQuietThenNormalVoice({ ...VOICE, sameTake: false }).verdict).toBe('block');
    expect(planQuietThenNormalVoice({ ...VOICE, quietLevelDbfs: -18, normalLevelDbfs: -16 }).verdict).toBe('block');
    expect(planQuietThenNormalVoice({ ...VOICE, quietLevelDbfs: -44, normalLevelDbfs: -4 }).verdict).toBe('block');
    expect(planQuietThenNormalVoice({ ...VOICE, quietLevelDbfs: Number.NaN }).verdict).toBe('block');
    expect(planQuietThenNormalVoice({ ...VOICE, payoffLine: VOICE.hookLine }).verdict).toBe('block');
    expect(planQuietThenNormalVoice({ ...VOICE, voiceSource: 'ai_voice' }).verdict).toBe('block');
  });
  test('TTS needs licence verbatim and warns label required', () => {
    expect(planQuietThenNormalVoice({ ...VOICE, voiceSource: 'tts_declared', sameTake: undefined }).verdict).toBe('block');
    const r = planQuietThenNormalVoice({
      ...VOICE, voiceSource: 'tts_declared', sameTake: undefined,
      licenceNote: 'Vendor TTS terms as supplied, no commercial use',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('Vendor TTS terms as supplied, no commercial use');
    expect(r.warnings.join(' ')).toContain('NOT cleared');
  });
});

describe('batch39 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch39QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'silent_receipt_zoom', 'objection_caption_first',
      'two_hand_demo_loop', 'quiet_then_normal_voice',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch39QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch39 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch39QualityForRun({ ...RUN, buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch39QualityForRun(RUN, {
      ...CTX,
      receiptZoom: {
        ...RECEIPT, buyerDetail: 'paid 9999 rupees rent',
        proofDetail: 'rent receipt 9999 rupees paid',
        captionText: 'rent receipt 9999 rupees paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch39QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch39QualityForRun(run, { receiptZoom: 'junk', quietVoice: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch39QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch39QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch39QualityAdvisoryLines({ approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('server.ts quality-plan wires batch39 additively, read-only', () => {
    const src = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(src).toContain("from './server/batch39QualityWiring'");
    expect(src).toContain('planBatch39QualityForRun(');
    expect(src).toContain('res.json({ ...plan, savedInstagram, batch38, batch39, batch40, batch41, batch42, batch43, batch44, batch45, batch46, batch47, batch48, batch49, batch50, batch51, batch52, batch53, batch54, batch55, batch56, batch57, batch58, batch59, batch60, batch61, batch62, batch63, batch64, batch65, batch66, batch67, batch68, batch69, batch70, batch71, batch72, batch73, batch74, batch75, batch76, batch77, batch78, batch79, batch80, batch81, batch82, batch83, batch84, batch85, batch86, batch87, batch88, batch89, batch90, batch91, batch92, batch93, batch94, batch95, batch96, batch97, batch98, batch99, batch100, batch101, batch102, batch103, batch104, batch105, batch106, batch107, batch108, batch109, batch110, batch111, batch112, batch113, batch114, batch115, batch116, batch117, batch118, batch119, batch120, batch121, batch122, batch123, batch124 })');
    const route = src.slice(src.indexOf("/quality-plan'"), src.indexOf('/hook-select'));
    expect(route).not.toContain('saveCreatorWorkspace');
  });
});
