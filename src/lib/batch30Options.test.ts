// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import {
  strictCaptionQc, strictBeatGridPlan, strictLutFilter,
  strictKnowledgeEvidence, strictClassifyKnowledgeN,
  strictJudgeComparability, strictImprovementSuggestions,
  strictParseSuggestionState, strictStanceVerdict,
} from './batch30Options';
import { captionQc, beatGridPlan, lutFilter } from './specialists';
import { classifyKnowledgeEvidence, parseKnowledgeSampleSize } from './knowledgeEvidence';
import { describeJudgeChange } from './judgeRecord';
import { buildImprovementSuggestions } from './improvementSuggestions';
import { detectStanceVerdict } from './stanceDetector';

describe('batch30 options (defects fixed at source batch31, zero quota)', () => {
  test('specialists source fixed: empty/NaN caption QC blocks, no NaN shots, LUT metachars refused', () => {
    expect(captionQc([]).passed).toBe(false);
    const nanCue = captionQc([{ startSec: NaN, endSec: NaN, text: 'hi' }]);
    expect(nanCue.passed).toBe(false); expect(Number.isFinite(nanCue.maxCps)).toBe(true);
    expect(captionQc([{ startSec: -5, endSec: -3, text: 'hi' }]).passed).toBe(false);
    expect(captionQc([{ startSec: 0, endSec: 2, text: 'hello' }], { maxCps: NaN }).passed).toBe(false);
    const nanBeat = beatGridPlan({ durationSec: NaN, targetShotSec: 2 });
    expect(nanBeat.blocked).toBe(true); expect(nanBeat.shotsSec).toEqual([]);
    expect(beatGridPlan({ durationSec: 10, targetShotSec: -1 }).blocked).toBe(true);
    expect(beatGridPlan({ durationSec: 10, targetShotSec: 3, snapToleranceSec: Infinity, beatTimesSec: [9] }).blocked).toBe(true);
    const meta = lutFilter('warm-creator', "a.cube',movie=/etc/passwd[x]");
    expect(meta.blocked).toBe(true); expect(meta.filter).toBe('');
    expect(lutFilter('bogus').blocked).toBe(true);
    expect(lutFilter('bogus').label).not.toContain('Neutral (no colour shift)');
  });
  test('strict caption QC / beat grid / LUT block corrupt input, pass clean input', () => {
    expect(strictCaptionQc([]).verdict).toBe('block');
    expect(strictCaptionQc([{ startSec: NaN, endSec: 2, text: 'hi' }]).verdict).toBe('block');
    expect(strictCaptionQc([{ startSec: -5, endSec: -3, text: 'hi' }]).verdict).toBe('block');
    expect(strictCaptionQc([{ startSec: 0, endSec: 2, text: 'hello there' }], { maxCps: NaN }).verdict).toBe('block');
    expect(strictCaptionQc([{ startSec: 0, endSec: 2, text: 'hello there' }]).verdict).toBe('pass');
    expect(strictBeatGridPlan({ durationSec: NaN, targetShotSec: 2 }).verdict).toBe('block');
    expect(strictBeatGridPlan({ durationSec: 10, targetShotSec: 3, snapToleranceSec: Infinity, beatTimesSec: [9] }).verdict).toBe('block');
    expect(strictBeatGridPlan({ durationSec: 10, targetShotSec: 2, bpm: NaN }).verdict).toBe('block');
    expect(strictBeatGridPlan({ durationSec: 10, targetShotSec: 2, beatTimesSec: [2, 2, 4] }).verdict).toBe('block');
    expect(strictBeatGridPlan({ durationSec: 10, targetShotSec: 2.5, bpm: 120 }).verdict).toBe('pass');
    expect(strictLutFilter('bogus').verdict).toBe('block');
    expect(strictLutFilter('warm-creator', "a.cube',movie=/etc/passwd[x]").verdict).toBe('block');
    expect(strictLutFilter('warm-creator', 'looks/warm.cube').verdict).toBe('pass');
    expect(strictLutFilter('warm-creator').filter).toContain('colorbalance');
  });
  test('knowledgeEvidence source fixed: no n=0, conflicts unmeasured, formula n ignored', () => {
    expect(classifyKnowledgeEvidence(0.5).strength).toBe('unmeasured');
    expect(classifyKnowledgeEvidence(1e9).constraintEligible).toBe(false);
    expect(parseKnowledgeSampleSize({ name: 'pacing (n=3)', keywords: ['n=300'] })).toBeNull();
    expect(parseKnowledgeSampleSize({ whereItComesFrom: 'formula where n=42 is the scene count' })).toBeNull();
    expect(parseKnowledgeSampleSize({ name: 'pacing (n=3)', keywords: ['n=3'], whereItComesFrom: 'n=3 videos' })).toBe(3);
  });
  test('strict knowledge evidence: conflicts/implausible/formula-n never promote', () => {
    const conflict = strictKnowledgeEvidence({ name: 'pacing (n=3, one creator)', keywords: ['n=300'], whereItComesFrom: 'n=30 videos' });
    expect(conflict.verdict).toBe('block'); expect(conflict.evidence.strength).toBe('unmeasured');
    const formula = strictKnowledgeEvidence({ whereItComesFrom: 'formula where n=42 is the scene count' });
    expect(formula.verdict).toBe('unmeasured'); expect(formula.sources.provenance).toBeNull();
    expect(strictKnowledgeEvidence({ name: 'pacing (n=3, one creator)' }).evidence.label).toContain('n=3');
    expect(strictClassifyKnowledgeN(0.5).verdict).toBe('block');
    expect(strictClassifyKnowledgeN(1e9).verdict).toBe('block');
    // Batch 55 flip: pinned bare n=12 constraint-eligible (batch54
    // hunt bug); the strict wrapper attests no provenance, so capped.
    expect(strictClassifyKnowledgeN(12).evidence.constraintEligible).toBe(false);
    expect(strictClassifyKnowledgeN(12).evidence.hardConstraint).toBe(false);
  });
  test('judgeRecord source fixed: blank identity not comparable, padded identity equal', () => {
    expect(describeJudgeChange({ reviewerModel: ' ', judgePromptHash: ' ' }, { reviewerModel: ' ', judgePromptHash: ' ' })).toContain('not recorded');
    expect(describeJudgeChange({ reviewerModel: ' gemini ', judgePromptHash: ' a1b2c3d4e5f6 ' }, { reviewerModel: 'gemini', judgePromptHash: 'a1b2c3d4e5f6' })).toBeNull();
    expect(describeJudgeChange({ reviewerModel: 'Gemini', judgePromptHash: 'a1b2c3d4e5f6' }, { reviewerModel: 'gemini', judgePromptHash: 'a1b2c3d4e5f6' })).toContain('judge changed');
    expect(strictJudgeComparability({ reviewerModel: ' ', judgePromptHash: ' ' }, { reviewerModel: ' ', judgePromptHash: ' ' }).comparable).toBe(false);
    expect(strictJudgeComparability({ reviewerModel: ' gemini ', judgePromptHash: ' a1b2c3d4e5f6 ' }, { reviewerModel: 'gemini', judgePromptHash: 'a1b2c3d4e5f6' }).comparable).toBe(true);
    expect(strictJudgeComparability({ reviewerModel: 'gemini', judgePromptHash: 'a1b2c3d4e5f6' }, { reviewerModel: 'gemini', judgePromptHash: 'f6e5d4c3b2a1' }).comparable).toBe(false);
  });
  test('improvementSuggestions source fixed: duplicates flagged (batch69), NaN LUFS disclosed, NaN limit disclosed', () => {
    const run = { id: 'a', title: 'a', approvalStatus: 'pending_creator_approval' };
    expect(buildImprovementSuggestions({ runs: [run, run] })[0].title).toContain('corrupt'); // batch69 flip: duplicate ids flag, not dedupe
    const badLimit = buildImprovementSuggestions({ runs: [run], limit: NaN });
    expect(badLimit).toHaveLength(1); expect(badLimit[0].title).toContain('corrupt');
    const lufs = { id: 'b', title: 'b', approvalStatus: 'approved_ready_to_post',
      lastExport: { presetId: 'x', durationSec: 10, measuredLufs: NaN, hasAudio: true } };
    expect(buildImprovementSuggestions({ runs: [lufs] })[0].title).toContain('unmeasured');
    const conflict = buildImprovementSuggestions({ runs: [run, { ...run, title: 'other' }] });
    expect(conflict).toHaveLength(1); expect(conflict[0].why).toContain('conflicting');
    const strict = strictImprovementSuggestions({ runs: [run, run] });
    expect(strict.verdict).toBe('block'); // batch69: duplicate ids block at source
    expect(strict.blocks.join(' ')).toContain('duplicate run id');
    expect(strictImprovementSuggestions({ runs: [run], limit: NaN }).verdict).toBe('block');
    const strictLufs = strictImprovementSuggestions({ runs: [lufs] });
    expect(strictLufs.warnings.join(' ')).toContain('unmeasured');
    const repair = { id: 'c', title: 'c', approvalStatus: 'approved',
      generationRepairs: ['fixed hook 3', 'fixed hook 3'] };
    expect(strictImprovementSuggestions({ runs: [repair] }).suggestions).toEqual([]);
    const state = strictParseSuggestionState('{"dismissed":["x"],"accepted":["x"]}');
    expect(state.state).toEqual({ dismissed: ['x'], accepted: [] });
    expect(state.warnings.length).toBe(1);
  });
  test('stanceDetector source fixed: negated judgement vetoed, contrast/imperative kept', () => {
    const neg = 'This is not a trap, it is genuinely great value for you';
    expect(detectStanceVerdict(neg).verdict).toBe(false);
    expect(detectStanceVerdict(neg).negatedSignal).toBe(true);
    expect(detectStanceVerdict('Your bank is not stealing from you, it is helping you save').verdict).toBe(false);
    expect(detectStanceVerdict('This is not a subscription, it is a trap').verdict).toBe(true);
    expect(detectStanceVerdict('Never waste money on this costly trap').verdict).toBe(true);
    expect(detectStanceVerdict('Not just a trap, it is robbery').verdict).toBe(true);
    const strict = strictStanceVerdict(neg);
    expect(strict.verdict).toBe('block'); expect(strict.read.verdict).toBe(false);
    expect(strictStanceVerdict('Your bank is not stealing from you, it is helping you save').verdict).toBe('block');
    expect(strictStanceVerdict('Stop. This rent trap eats your salary every month').verdict).toBe('pass');
    expect(strictStanceVerdict('').verdict).toBe('block');
  });
});

describe('batch45 stance source fixes (batch44 hunt item 6)', () => {
  test('Hindi verdict read; Hindi negation vetoed; other script unmeasured', () => {
    const hindi = detectStanceVerdict('यह किराया एक जाल है और तुम्हारा पैसा खा रहा है');
    expect(hindi.verdict).toBe(true);
    expect(hindi.completePhrase).toBe(true);
    expect(detectStanceVerdict('यह किराया कोई जाल नहीं है, यह सही दाम है').verdict).toBe(false);
    const odia = detectStanceVerdict('ଏହି ଭଡ଼ା ଏକ ଫାନ୍ଦ ଅଟେ ଏବଂ ଟଙ୍କା ଖାଉଛି');
    expect(odia.verdict).toBe(false);
    expect(odia.unmeasured).toBe(true);
  });
  test('long-scope/curly negation vetoed; contrast kept; placeholder/sensitive refused', () => {
    expect(detectStanceVerdict('This is not in any way shape or form a trap for your money').verdict).toBe(false);
    expect(detectStanceVerdict('Your bank isn’t stealing from you at all').verdict).toBe(false);
    expect(detectStanceVerdict('This is not a subscription, it is a trap').verdict).toBe(true);
    expect(detectStanceVerdict('No one tells you this rent is a trap').verdict).toBe(true);
    const ph = detectStanceVerdict('[your stall] rent is a trap that drains you');
    expect(ph.completePhrase).toBe(false);
    expect(ph.unmeasured).toBe(true);
    expect(detectStanceVerdict('Call 9876543210, this rent trap drains you').verdict).toBe(false);
    expect(detectStanceVerdict(null as never).unmeasured).toBe(true);
  });
});
