// Batch 38 worker D — five new dry quality options + quality-plan
// advisory wiring. Pure/dry only: no provider, network, ledger or
// filesystem writes (source reads only); nothing approves/posts.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  BATCH38_QUALITY_SPECS,
  planCommentQuestionColdOpen,
  planEndCardLoopBack,
  planLocalLanguageCaptionDualTrack,
  planSilentFirstFramePoster,
  planTwoNumberTensionHook,
} from './batch38Options';
import {
  batch38QualityAdvisoryLines,
  planBatch38QualityForRun,
} from './batch38QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const COMMENTS = [
  'how did 5000 rupees rent not sink you?',
  'what changed after the stall month?',
];
const RUN = {
  hook: 'generated hook with 99999 rupees',
  buyerDetail: STAKE,
  scenes: [
    { durationSec: 3, onScreenCaption: '5000 rupees rent, 3000 rupees earned', voiceoverLine: 'x' },
    { durationSec: 5, onScreenCaption: 'the stall ledger changed', voiceoverLine: 'y' },
    { durationSec: 1.5, onScreenCaption: 'rent still due monthly', voiceoverLine: 'z' },
  ],
};
const CTX = {
  suppliedComments: COMMENTS,
  chosenCommentIndex: 1,
  commentAnswerScene: 3,
  poster: {
    frameDescription: 'creator at the stall counter holding the rent book',
    posterCaption: '5000 rupees rent due',
    frameSource: 'creator_owned',
  },
  dualTrack: {
    languageTag: 'or',
    translationSource: 'creator_supplied',
    pairs: [
      { primary: 'rent was 5000 rupees', local: 'bhada 5000 tanka thila' },
      { primary: 'stall earned 3000 rupees', local: 'dokana 3000 tanka dela' },
      { primary: 'ledger changed everything', local: 'khata sabu badalei dela' },
    ],
  },
};

describe('batch38 specs envelope', () => {
  test('5 new ids, advisory envelope, gate on, no publish/spend', () => {
    expect(BATCH38_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'comment-question-cold-open', 'two-number-tension-hook',
      'silent-first-frame-poster', 'local-language-caption-dual-track',
      'end-card-loop-back',
    ]);
    for (const s of BATCH38_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.autoPublish).toBe(false);
      expect(s.publishes).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
    }
  });
  test('stake is buyerDetail only in every planner', () => {
    const hookOnly = { hook: STAKE };
    expect(planCommentQuestionColdOpen({ ...hookOnly, suppliedComments: COMMENTS, chosenIndex: 1, answerScene: 3 }).verdict).toBe('block');
    expect(planTwoNumberTensionHook({ ...hookOnly, hookLine: '5000 vs 3000' }).verdict).toBe('block');
    expect(planSilentFirstFramePoster({ ...hookOnly, ...CTX.poster }).verdict).toBe('block');
    expect(planLocalLanguageCaptionDualTrack({ ...hookOnly, ...CTX.dualTrack }).verdict).toBe('block');
    expect(planEndCardLoopBack({ ...hookOnly, openingCaption: 'rent due', endCardText: 'rent again', holdSec: 1 }).verdict).toBe('block');
    expect(planTwoNumberTensionHook({ buyerDetail: '[insert stake]', hookLine: '5000 vs 3000' }).verdict).toBe('block');
    expect(planTwoNumberTensionHook(null).verdict).toBe('block');
  });
});

describe('batch38 comment-question cold open', () => {
  test('passes quoting supplied comment verbatim, no commenter invented', () => {
    const out = planCommentQuestionColdOpen({
      buyerDetail: STAKE, suppliedComments: COMMENTS, chosenIndex: 1, answerScene: 3,
    });
    expect(out.verdict).toBe('pass');
    expect(out.value?.quotedComment).toBe(COMMENTS[0]);
    expect(out.value?.steps.join(' ')).toContain('no commenter name/handle');
  });
  test('blocks lone/dup/non-question/invented-figure/early-answer', () => {
    const base = { buyerDetail: STAKE, suppliedComments: COMMENTS, chosenIndex: 1, answerScene: 3 };
    expect(planCommentQuestionColdOpen({ ...base, suppliedComments: [COMMENTS[0]] }).verdict).toBe('block');
    expect(planCommentQuestionColdOpen({ ...base, suppliedComments: [COMMENTS[0], COMMENTS[0]] }).verdict).toBe('block');
    expect(planCommentQuestionColdOpen({ ...base, suppliedComments: ['nice video', COMMENTS[1]], chosenIndex: 1 }).verdict).toBe('block');
    expect(planCommentQuestionColdOpen({ ...base, suppliedComments: ['how did 99999 rupees rent not sink you?', COMMENTS[1]] }).verdict).toBe('block');
    expect(planCommentQuestionColdOpen({ ...base, suppliedComments: ['how did ९९९९९ rupees rent not sink you?', COMMENTS[1]] }).verdict).toBe('block');
    expect(planCommentQuestionColdOpen({ ...base, chosenIndex: 3 }).verdict).toBe('block');
    expect(planCommentQuestionColdOpen({ ...base, answerScene: 2 }).verdict).toBe('block');
  });
});

describe('batch38 two-number tension hook', () => {
  test('passes with both supplied figures, no derived claim', () => {
    const out = planTwoNumberTensionHook({
      buyerDetail: STAKE, hookLine: '5000 rupees rent, 3000 rupees earned',
    });
    expect(out.verdict).toBe('pass');
    expect(out.value?.figures).toEqual(['5000', '3000']);
    expect(out.value?.steps.join(' ')).toContain('no computed difference');
  });
  test('blocks one-figure, invented, spelled, guarantee, single-figure stake', () => {
    expect(planTwoNumberTensionHook({ buyerDetail: STAKE, hookLine: '5000 rupees rent due' }).verdict).toBe('block');
    expect(planTwoNumberTensionHook({ buyerDetail: STAKE, hookLine: '5000 rent, 99999 earned' }).verdict).toBe('block');
    expect(planTwoNumberTensionHook({ buyerDetail: STAKE, hookLine: '5000 rent, 3000 earned, double guaranteed' }).verdict).toBe('block');
    expect(planTwoNumberTensionHook({ buyerDetail: 'paid 5000 rupees rent', hookLine: '5000 rent due' }).verdict).toBe('block');
  });
});

describe('batch38 silent first-frame poster', () => {
  test('passes creator frame; stock licence verbatim + restrictive warn', () => {
    expect(planSilentFirstFramePoster({ buyerDetail: STAKE, ...CTX.poster }).verdict).toBe('pass');
    const stock = planSilentFirstFramePoster({
      buyerDetail: STAKE, ...CTX.poster, frameSource: 'stock',
      licenceNote: 'All rights reserved — no commercial use',
    });
    expect(stock.verdict).toBe('warn');
    expect(stock.value?.licenceVerbatim).toBe('All rights reserved — no commercial use');
    expect(stock.value?.steps.join(' ')).toContain('not cleared');
  });
  test('blocks long caption, no stake echo, undeclared/stock-no-licence, invented figure', () => {
    const base = { buyerDetail: STAKE, ...CTX.poster };
    expect(planSilentFirstFramePoster({ ...base, posterCaption: 'this rent story will change everything today' }).verdict).toBe('block');
    expect(planSilentFirstFramePoster({ ...base, posterCaption: 'watch this now' }).verdict).toBe('block');
    expect(planSilentFirstFramePoster({ ...base, frameSource: 'unknown' }).verdict).toBe('block');
    expect(planSilentFirstFramePoster({ ...base, frameSource: 'stock' }).verdict).toBe('block');
    expect(planSilentFirstFramePoster({ ...base, posterCaption: '99999 rupees rent' }).verdict).toBe('block');
    expect(planSilentFirstFramePoster({ ...base, frameDescription: 'frame\u202eflip' }).verdict).toBe('block');
  });
});

describe('batch38 local-language dual track', () => {
  test('passes supplied pairs with figure parity; machine declared warns', () => {
    expect(planLocalLanguageCaptionDualTrack({ buyerDetail: STAKE, ...CTX.dualTrack }).verdict).toBe('pass');
    const mt = planLocalLanguageCaptionDualTrack({
      buyerDetail: STAKE, ...CTX.dualTrack, translationSource: 'machine_declared',
    });
    expect(mt.verdict).toBe('warn');
    expect(mt.warnings.join(' ')).toContain('machine translation declared');
  });
  test('blocks parity break, copied track, undeclared source, bad tag, invented figure', () => {
    const base = { buyerDetail: STAKE, ...CTX.dualTrack };
    const pairs = CTX.dualTrack.pairs.map((p) => ({ ...p }));
    pairs[0].local = 'bhada 99999 tanka thila';
    expect(planLocalLanguageCaptionDualTrack({ ...base, pairs }).verdict).toBe('block');
    const copied = CTX.dualTrack.pairs.map((p) => ({ primary: p.primary, local: p.primary }));
    expect(planLocalLanguageCaptionDualTrack({ ...base, pairs: copied }).verdict).toBe('block');
    expect(planLocalLanguageCaptionDualTrack({ ...base, translationSource: 'auto' }).verdict).toBe('block');
    expect(planLocalLanguageCaptionDualTrack({ ...base, languageTag: 'Odia language!' }).verdict).toBe('block');
    expect(planLocalLanguageCaptionDualTrack({ ...base, pairs: pairs.slice(0, 2) }).verdict).toBe('block');
  });
});

describe('batch38 end-card loop-back', () => {
  const base = {
    buyerDetail: STAKE,
    openingCaption: '5000 rupees rent, 3000 rupees earned',
    endCardText: 'rent still due monthly',
    holdSec: 1.5,
  };
  test('passes echoing opening word within hold bound', () => {
    const out = planEndCardLoopBack(base);
    expect(out.verdict).toBe('pass');
    expect(out.value?.echoedWords).toContain('rent');
  });
  test('blocks no echo, copied hook, hold out of range, invented figure', () => {
    expect(planEndCardLoopBack({ ...base, endCardText: 'thanks for watching' }).verdict).toBe('block');
    expect(planEndCardLoopBack({ ...base, endCardText: base.openingCaption }).verdict).toBe('block');
    expect(planEndCardLoopBack({ ...base, holdSec: 0.5 }).verdict).toBe('block');
    expect(planEndCardLoopBack({ ...base, holdSec: Number.NaN }).verdict).toBe('block');
    expect(planEndCardLoopBack({ ...base, endCardText: 'rent 99999 due' }).verdict).toBe('block');
  });
});

describe('batch38 quality-plan wiring (advisory, dry)', () => {
  test('full context: 5 sections pass, envelope none/0/false, 6 lines', () => {
    const plan = planBatch38QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections).toHaveLength(5);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass', 'pass']);
    const lines = batch38QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(6);
    expect(lines.slice(0, 5).every((l) => l.startsWith('Batch38 quality'))).toBe(true);
    expect(lines[5]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch38QualityForRun({ ...RUN, buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('absent context blocks supplied-only sections, derives honest ones', () => {
    const plan = planBatch38QualityForRun(RUN, {});
    const byId = Object.fromEntries(plan.sections.map((s) => [s.id, s.verdict]));
    expect(byId.comment_question_cold_open).toBe('block');
    expect(byId.silent_first_frame_poster).toBe('block');
    expect(byId.local_language_caption_dual_track).toBe('block');
    expect(byId.two_number_tension_hook).toBe('pass'); // scene-1 caption figures gated vs buyerDetail
    expect(byId.end_card_loop_back).toBe('pass'); // last caption echoes rent, 1.5s hold
  });
  test('corrupt run/context fail closed per section, never throws', () => {
    for (const run of [null, 42, {}, { scenes: 'nope' },
      { ...RUN, scenes: [{ durationSec: Number.NaN, onScreenCaption: 'x' }] }]) {
      const plan = planBatch38QualityForRun(run, { poster: 'junk', dualTrack: 7 } as never);
      expect(plan.sections).toHaveLength(5);
      expect(plan.sections.some((s) => s.verdict === 'block')).toBe(true);
      expect(batch38QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch38QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch38QualityAdvisoryLines({ approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('server.ts quality-plan wires batch38 additively, read-only', () => {
    const src = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(src).toContain("from './server/batch38QualityWiring'");
    expect(src).toContain('planBatch38QualityForRun(');
    expect(src).toContain('res.json({ ...plan, savedInstagram, batch38, batch39, batch40, batch41, batch42, batch43, batch44, batch45, batch46, batch47, batch48, batch49, batch50, batch51, batch52, batch53, batch54, batch55, batch56, batch57, batch58, batch59, batch60, batch61, batch62, batch63, batch64, batch65, batch66, batch67, batch68, batch69, batch70, batch71, batch72, batch73, batch74, batch75, batch76, batch77, batch78, batch79, batch80, batch81, batch82, batch83, batch84, batch85, batch86, batch87, batch88, batch89, batch90, batch91, batch92, batch93, batch94, batch95, batch96, batch97, batch98, batch99, batch100, batch101, batch102, batch103, batch104, batch105, batch106, batch107, batch108, batch109, batch110, batch111, batch112, batch113, batch114, batch115, batch116, batch117, batch118, batch119, batch120, batch121, batch122, batch123, batch124 })');
    const route = src.slice(src.indexOf("/quality-plan'"), src.indexOf('/hook-select'));
    expect(route).not.toContain('saveCreatorWorkspace');
  });
});
