// Batch 37 child B — StudioView micro-takes feed, pipeline quality
// assembly, five new dry quality options. Pure/dry only: no
// provider, network, ledger or filesystem writes (source reads only).
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  assemblePipelineQualityAdvisory,
  sanitizeAdvisoryLine,
} from './batch37QualityAssembly';
import {
  BATCH37_QUALITY_SPECS,
  planCaptionEchoLadder,
  planCounterfactualProofSwap,
  planHandsOnlyProofTake,
  planHookObjectionOpen,
  planPauseBeforePayoffVoice,
} from './batch37Options';
import { extractMicroTakesFromQualityPlan } from '../src/lib/microTakesFeed';

const RUN = {
  hook: 'lost 5000 rupees on rent',
  buyerDetail: 'lost 5000 rupees on rent every month',
  scenes: [
    { durationSec: 3, onScreenCaption: 'lost 5000 rupees rent', voiceoverLine: 'I lost 5000 rupees on rent', fallbackRung: 'hook_card' },
    { durationSec: 5, onScreenCaption: 'savings earned nothing', voiceoverLine: 'my savings earned nothing', fallbackRung: 'proof_card' },
    { durationSec: 4, onScreenCaption: 'now rent is covered', voiceoverLine: 'now the rent is covered', fallbackRung: 'candidate' },
  ],
  brain: { plan: { soundPlan: { bgmIntro: 'tonal_buildup' } } },
  duckingEnvelope: { voiceWindows: [{ startSec: 0, endSec: 10 }], envelopeGain: 0.14, renderGain: 0.5 },
  musicTrack: { assetId: 'music-1', licence: 'Pixabay Content Licence', bpm: 120 },
};
const LIC = { licenceNote: 'Pixabay Content Licence', commercialAllowed: true };

describe('batch37 pipeline quality assembly (advisory, dry)', () => {
  test('full snapshot: 5 section lines + envelope line, none/0/false', () => {
    const out = assemblePipelineQualityAdvisory({
      run: RUN, context: { priorHooks: ['my morning routine'], bgmLicence: LIC },
    });
    expect(out.approvalEffect).toBe('none_advisory_only');
    expect(out.providerCalls).toBe(0);
    expect(out.publishes).toBe(false);
    expect(out.plan?.sections).toHaveLength(5);
    expect(out.lines).toHaveLength(6);
    expect(out.lines.slice(0, 5).every((l) => l.startsWith('Batch36 quality'))).toBe(true);
    expect(out.lines[5]).toContain('approvalEffect none');
    expect(out.lines[5]).toContain('0 provider calls');
  });

  test('stake = buyerDetail only: hook figure never substituted', () => {
    const out = assemblePipelineQualityAdvisory({
      run: { ...RUN, buyerDetail: undefined }, context: { bgmLicence: LIC },
    });
    const q1 = out.plan?.sections.find((s) => s.id === 'first_three_seconds');
    const q2 = out.plan?.sections.find((s) => s.id === 'originality_second_use');
    expect(q1?.verdict).toBe('block');
    expect(q2?.verdict).toBe('block');
    expect(out.lines.join(' ')).toContain('never substituted');
  });

  test('corrupt snapshot fails closed per section, never throws/passes', () => {
    for (const run of [null, 42, {}, { scenes: 'nope' },
      { ...RUN, scenes: [{ durationSec: Number.NaN, onScreenCaption: 'x' }] }]) {
      const out = assemblePipelineQualityAdvisory({ run });
      expect(out.lines.length).toBeGreaterThan(0);
      expect(out.approvalEffect).toBe('none_advisory_only');
      expect(out.providerCalls).toBe(0);
      expect(out.plan?.sections.some((s) => s.verdict === 'block')).toBe(true);
    }
  });

  test('restrictive licence carried verbatim, never cleared', () => {
    const out = assemblePipelineQualityAdvisory({
      run: RUN,
      context: { bgmLicence: { licenceNote: 'All rights reserved — no commercial use', commercialAllowed: false } },
    });
    const q5 = out.plan?.sections.find((s) => s.id === 'voice_duck_rehearsal');
    expect(JSON.stringify(q5)).toContain('All rights reserved');
    expect(out.lines.join(' ')).not.toMatch(/licence cleared|commercial use allowed/i);
  });

  test('advisory lines strip bidi/invisible and are bounded', () => {
    expect(sanitizeAdvisoryLine('a\u202eb\u200bc')).toBe('abc');
    expect(sanitizeAdvisoryLine('x'.repeat(900)).length).toBeLessThanOrEqual(600);
    expect(sanitizeAdvisoryLine(42)).toBe('');
  });

  test('geminiPipeline wires assembly into generationRepairs pre-Stage-4', () => {
    const src = readFileSync(path.join(process.cwd(), 'server/geminiPipeline.ts'), 'utf8');
    expect(src).toContain("from './batch37QualityAssembly'");
    expect(src).toContain('assemblePipelineQualityAdvisory({');
    expect(src).toContain('buyerDetail: persistedBuyerDetail');
    expect(src).toContain('generationRepairs.push(...qualityAdvisory.lines)');
    // Before the Stage 4 critique prompt, so budget-stopped and
    // completed records both carry the advisory lines.
    expect(src.indexOf('assemblePipelineQualityAdvisory({'))
      .toBeLessThan(src.indexOf('STAGE 4: Measurable Technical Checks'));
  });
});

describe('batch37 StudioView micro-takes feed', () => {
  const planWith = (section: unknown, envelope: Record<string, unknown> = {}) => ({
    approvalEffect: 'none_advisory_only', providerCalls: 0, publishes: false,
    sections: [section], ...envelope,
  });
  const goodSection = {
    id: 'creator_micro_takes', verdict: 'warn', reasons: [], warnings: [],
    value: { takes: [
      { sceneIndex: 1, line: 'my savings earned nothing', maxSec: 4, framing: 'desk' },
      { sceneIndex: 0, line: 'I lost 5000 rupees on rent', maxSec: 3, framing: 'face' },
    ], totalMaxSec: 7 },
  };

  test('valid plan extracts sorted takes', () => {
    const out = extractMicroTakesFromQualityPlan(planWith(goodSection), 3);
    expect(out.reason).toBeNull();
    expect(out.takes?.map((t) => t.sceneIndex)).toEqual([0, 1]);
  });

  test('blocked/corrupt/out-of-range/non-advisory all withhold with reason', () => {
    const cases: Array<[unknown, unknown]> = [
      [planWith({ ...goodSection, verdict: 'block', value: null, reasons: ['no scenes'] }), 3],
      [planWith(goodSection, { approvalEffect: 'approved' }), 3],
      [planWith(goodSection, { providerCalls: 1 }), 3],
      [planWith({ ...goodSection, value: { takes: [{ sceneIndex: 9, line: 'x', maxSec: 3, framing: 'desk' }] } }), 3],
      [planWith({ ...goodSection, value: { takes: [
        { sceneIndex: 0, line: 'x', maxSec: 3, framing: 'desk' },
        { sceneIndex: 0, line: 'y', maxSec: 3, framing: 'desk' },
      ] } }), 3],
      [planWith({ ...goodSection, value: { takes: [{ sceneIndex: 0, line: 'x\u202e', maxSec: 3, framing: 'desk' }] } }), 3],
      [planWith({ ...goodSection, value: { takes: [{ sceneIndex: 0, line: 'x', maxSec: Number.NaN, framing: 'desk' }] } }), 3],
      [null, 3], [planWith(goodSection), 0], [planWith(goodSection), Number.NaN],
      [{ approvalEffect: 'none_advisory_only', providerCalls: 0, publishes: false, sections: [] }, 3],
    ];
    for (const [plan, count] of cases) {
      const out = extractMicroTakesFromQualityPlan(plan, count);
      expect(out.takes).toBeNull();
      expect(out.reason).toBeTruthy();
    }
  });

  test('StudioView feeds microTakes prop via explicit-click quality-plan', () => {
    const src = readFileSync(
      path.join(process.cwd(), 'src/components/StudioView.tsx'), 'utf8');
    expect(src).toContain('microTakes={microTakes}');
    expect(src).toContain('/quality-plan');
    expect(src).toContain('extractMicroTakesFromQualityPlan(plan, sceneCount)');
    expect(src).toContain('handleLoadMicroTakes');
    // Signature-keyed: stale takes for another run/copy never show.
    expect(src).toContain('microTakesFeed?.signature === microTakesSignature');
  });
});

describe('batch37 five new quality options (dry)', () => {
  const stake = 'lost 5000 rupees on rent every month';

  test('specs: 5 new ids, advisory envelope, gate on, no publish', () => {
    expect(BATCH37_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'counterfactual-proof-swap', 'hook-objection-open',
      'hands-only-proof-take', 'caption-echo-ladder',
      'pause-before-payoff-voice',
    ]);
    for (const s of BATCH37_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.autoPublish).toBe(false);
      expect(s.publishes).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
    }
  });

  test('counterfactual-proof-swap: pass, identical/invented/hook-stake block', () => {
    expect(planCounterfactualProofSwap({
      buyerDetail: stake, before: 'rent ate my savings', after: 'rent is covered by 5000 set aside',
    }).verdict).toBe('pass');
    expect(planCounterfactualProofSwap({
      buyerDetail: stake, before: 'same', after: 'same',
    }).verdict).toBe('block');
    expect(planCounterfactualProofSwap({
      buyerDetail: stake, before: 'lost 9000', after: 'fine now',
    }).verdict).toBe('block');
    expect(planCounterfactualProofSwap({
      hook: stake, before: 'a b', after: 'c d',
    }).verdict).toBe('block');
  });

  test('hook-objection-open: pass, no-echo/early-answer/invented block', () => {
    expect(planHookObjectionOpen({
      buyerDetail: stake, objection: 'rent is always wasted money',
      hookLine: 'rent wasted? I lost 5000 proving it', answerScene: 3,
    }).verdict).toBe('pass');
    expect(planHookObjectionOpen({
      buyerDetail: stake, objection: 'rent is always wasted money',
      hookLine: 'morning routine secrets', answerScene: 3,
    }).verdict).toBe('block');
    expect(planHookObjectionOpen({
      buyerDetail: stake, objection: 'rent wasted',
      hookLine: 'rent wasted 5000', answerScene: 2,
    }).verdict).toBe('block');
    expect(planHookObjectionOpen({
      buyerDetail: stake, objection: 'rent wasted',
      hookLine: 'rent wasted 7777', answerScene: 3,
    }).verdict).toBe('block');
  });

  test('hands-only-proof-take: <=2 takes <=10s, sensitive object blocks', () => {
    const ok = planHandsOnlyProofTake({
      buyerDetail: stake, proofObject: 'rent receipt folder', action: 'open and flip through',
    });
    expect(ok.verdict).toBe('pass');
    expect(ok.value?.takes).toHaveLength(2);
    expect(ok.value!.takes.reduce((a, t) => a + t.seconds, 0)).toBeLessThanOrEqual(10);
    expect(planHandsOnlyProofTake({
      buyerDetail: stake, proofObject: 'bank statement', action: 'show',
    }).verdict).toBe('block');
    expect(planHandsOnlyProofTake({ buyerDetail: stake }).verdict).toBe('block');
  });

  test('caption-echo-ladder: echo pass, long/no-echo/invented block', () => {
    expect(planCaptionEchoLadder({
      buyerDetail: stake,
      pairs: [
        { caption: 'lost 5000 rent', spoken: 'I lost 5000 rupees on rent' },
        { caption: 'savings earned nothing', spoken: 'my savings earned nothing monthly' },
        { caption: 'rent covered now', spoken: 'now the rent is covered fully' },
      ],
    }).verdict).toBe('pass');
    expect(planCaptionEchoLadder({
      buyerDetail: stake,
      pairs: [
        { caption: 'one two three four five six seven eight', spoken: 'one two three' },
        { caption: 'savings nothing', spoken: 'savings earned nothing' },
        { caption: 'rent covered', spoken: 'rent is covered' },
      ],
    }).verdict).toBe('block');
    expect(planCaptionEchoLadder({
      buyerDetail: stake,
      pairs: [
        { caption: 'banana hammock', spoken: 'I lost rent money' },
        { caption: 'savings nothing', spoken: 'savings earned nothing' },
        { caption: 'rent covered', spoken: 'rent is covered' },
      ],
    }).verdict).toBe('block');
  });

  test('pause-before-payoff-voice: creator-only, pause band, figures', () => {
    expect(planPauseBeforePayoffVoice({
      buyerDetail: stake, voiceSource: 'creator_take',
      payoffLine: 'the 5000 now covers rent', pauseSec: 0.7,
    }).verdict).toBe('pass');
    for (const bad of [
      { voiceSource: 'cloned', payoffLine: 'the 5000 covers rent', pauseSec: 0.7 },
      { voiceSource: 'creator_take', payoffLine: 'the 5000 covers rent', pauseSec: 0.1 },
      { voiceSource: 'creator_take', payoffLine: 'the 5000 covers rent', pauseSec: Number.NaN },
      { voiceSource: 'creator_take', payoffLine: 'the 9000 covers rent', pauseSec: 0.7 },
    ]) {
      expect(planPauseBeforePayoffVoice({ buyerDetail: stake, ...bad }).verdict).toBe('block');
    }
  });

  test('placeholder/corrupt buyerDetail blocks every option', () => {
    for (const buyerDetail of ['[your detail]', '', 42, 'x\u202e']) {
      expect(planHandsOnlyProofTake({
        buyerDetail, proofObject: 'folder', action: 'open',
      }).verdict).toBe('block');
    }
  });
});
