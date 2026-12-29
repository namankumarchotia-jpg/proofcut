// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { buildPostingPackage, guardHashtags, planCoverVariants } from './postingPackage';
import { computeProofSummary } from './proofStats';
import { lintCreatorCaption, normalizeAndLintCaption, guardCaptionRepair } from './captionRules';
import { resolveModelRate, calculateStageCost, checkCostLimits } from './costCalculator';
import { planBeatSyncCut } from './beatSyncCut';
import { ffmpegColor, relativeLuminance } from './textCardTreatment';
import { auditRapidStackGeometry } from './rapidStackGeometryAudit';
import { creatorPlaceholderPreviewState } from './sceneCardPreview';
import {
  strictPostingPackage, strictProofEvidence, strictCaption, strictCaptionRepair,
  strictStageCost, strictCostGate, strictFfmpegColor, strictBeatPlan,
  strictTextCardBeats, strictRapidGeometry, strictPlaceholderFit,
} from './batch32Options';

describe('batch32 postingPackage', () => {
  test('batch33/35: defects fixed at source (frame times dropped at source batch35)', () => {
    const pkg = buildPostingPackage({ stakeText: '', niche: '', nicheHashtags: [] });
    expect(pkg.hookVariants).toHaveLength(0);
    expect(pkg.coverVariants).toHaveLength(0);
    expect(pkg.captionDraft).toBe('');
    expect(planCoverVariants({ stakeText: 'rent ate raise', niche: 'f', nicheHashtags: [] }, [], [NaN, -5, 9999])).toEqual([]);
    expect(guardHashtags(['#viral2026', '#fyp!', '#trending_now', '#viral\u200d'], ['viral2026', 'fyp!', 'trending_now', 'viral\u200d']).accepted).toHaveLength(0);
  });
  test('strict blocks empty/trend/corrupt, passes real stake with framing warning', () => {
    expect(strictPostingPackage({ stakeText: '', niche: '', nicheHashtags: [] }).verdict).toBe('block');
    expect(strictPostingPackage({ stakeText: 'my rent rose again', niche: 'finance', nicheHashtags: ['viral2026'] }).verdict).toBe('block');
    expect(strictPostingPackage({ stakeText: 'my rent rose again', niche: 'finance', nicheHashtags: ['finance'] }, { frameTimesSec: [NaN] }).verdict).toBe('block');
    expect(strictPostingPackage({ stakeText: 'my rent rose again', niche: 'finance', nicheHashtags: ['finance'] }, { frameTimesSec: [99], reelDurationSec: 30 }).verdict).toBe('block');
    const ok = strictPostingPackage({ stakeText: 'my rent rose again', niche: 'finance', nicheHashtags: ['finance'] }, { frameTimesSec: [0.5], reelDurationSec: 30 });
    expect(ok.verdict).toBe('warn');
    expect(ok.value?.autoPublishEnabled).toBe(false);
  });
});

describe('batch32 proofStats', () => {
  const row = { id: 'a', creatorId: 'c', title: 't', format: 'reel', postedDate: '2026-12-01', source: 'creator_manual_entry', views: 100.5, reach: 50, saves: 10, shares: 5, likes: 20, avgWatchTimeSec: 999, skipRatePct: 10, followerDelta: 1.5 } as never;
  test('batch33: 15 copies of one fractional row = n=1, insufficient, no pattern', () => {
    const s = computeProofSummary({ followers: 100 } as never, Array(15).fill(row));
    expect(s.sampleSize).toBe(1);
    expect(s.sufficiency).toBe('insufficient');
    expect(s.canClaimPattern).toBe(false);
    expect(s.totalViews).toBeNull();
  });
  test('strict blocks duplicates/fractions, paired rates only', () => {
    expect(strictProofEvidence({ followers: 100 }, Array(15).fill(row)).verdict).toBe('block');
    const clean = (id: string, reach: number | null, saves: number | null) => ({ id, creatorId: 'c', title: id, format: 'reel', postedDate: '2026-12-01', source: 'creator_manual_entry', views: 100, reach, saves, shares: 1, likes: 2, avgWatchTimeSec: 5, skipRatePct: 10, followerDelta: 0 });
    const ok = strictProofEvidence({ followers: 100 }, [clean('a', 100, 10), clean('b', null, 900)]);
    expect(ok.value?.pairedRates.savesPerReachPct).toBe(10);
    expect(ok.warnings.join(' ')).toContain('mixes denominators');
  });
});

describe('batch32 captionRules', () => {
  test('batch33: defects fixed at source', () => {
    expect(lintCreatorCaption('hello there friend #वायरल #ट्रेंडिंग').passed).toBe(false);
    expect(lintCreatorCaption('follow  for   more please').passed).toBe(false);
    expect(normalizeAndLintCaption('1', 'x' as never, 'L', 'my own words #one #two', { repair: false }).text).toBe('my own words #one #two');
    expect(guardCaptionRepair({ original: 'cash melts every', repaired: 'idle cash' }).caption).toBe('');
  });
  test('strict blocks evasions and fragment fallback, never rewrites user copy', () => {
    // Batch33: source repair now removes the evasive phrase, so repair
    // mode passes clean; user copy (repair:false) still blocks verbatim.
    const repaired = strictCaption({ id: '1', style: 'x' as never, label: 'L', text: 'follow, for more please' });
    expect(repaired.verdict).toBe('pass');
    expect(repaired.value?.text).not.toContain('follow');
    expect(strictCaption({ id: '1', style: 'x' as never, label: 'L', text: 'follow, for more please', repair: false }).verdict).toBe('block');
    expect(strictCaption({ id: '1', style: 'x' as never, label: 'L', text: 'my words #one #two', repair: false }).verdict).toBe('block');
    const disc = strictCaption({ id: '1', style: 'x' as never, label: 'L', text: 'word '.repeat(90) + 'not financial advice' });
    expect(disc.verdict).not.toBe('block');
    expect(disc.value?.text).toContain('not financial advice');
    expect((disc.value?.text.length ?? 999)).toBeLessThanOrEqual(420);
    expect(strictCaptionRepair({ original: 'cash melts every', repaired: 'idle cash' }).verdict).toBe('block');
    expect(strictCaptionRepair({ original: 'cash melts every month', repaired: 'idle cash' }).value).toBe('cash melts every month');
  });
});

describe('batch32 costCalculator', () => {
  test('batch33: defects fixed at source', () => {
    expect(resolveModelRate('openai/gpt-5-pro', 'openrouter' as never)).toMatchObject({ known: false, free: false });
    expect(calculateStageCost({ stage: 's', model: 'constructor', inputTokens: 1_000_000 }).costUsd).toBe(0);
    expect(checkCostLimits({ spentThisMonthUsd: 0, estimatedNextStepUsd: 0.1, limits: { maxPerReelUsd: 0, maxDailyUsd: 0.5, maxMonthlyUsd: 0 } }).allowed).toBe(false);
  });
  test('strict cost gate', () => {
    expect(strictStageCost({ stage: 's', model: 'openai/gpt-5-pro', provider: 'openrouter' as never }).verdict).toBe('block');
    expect(strictStageCost({ stage: 's', model: 'constructor' }).verdict).toBe('block');
    expect(strictStageCost({ stage: 's', model: 'gemini-3.5-flash', inputTokens: 1000 }).verdict).toBe('pass');
    expect(strictStageCost({ stage: 's', model: 'meta-llama/llama-3.3-70b-instruct:free', provider: 'openrouter' as never }).verdict).toBe('pass');
    expect(strictStageCost({ stage: 's', model: 'meta-llama/llama-3.3-70b-instruct:free' }).verdict).toBe('block');
    // Verified exact free seats pass at source; the same model on a
    // paid provider, and unknown models on a free-seat provider, block.
    expect(strictStageCost({ stage: 's', model: 'openai/gpt-oss-120b', provider: 'groq' as never }).verdict).toBe('pass');
    expect(strictStageCost({ stage: 's', model: 'openai/gpt-oss-120b', provider: 'openrouter' as never }).verdict).toBe('block');
    expect(strictStageCost({ stage: 's', model: 'llama-3.3-70b-versatile', provider: 'groq' as never }).verdict).toBe('block');
    expect(strictStageCost({ stage: 's', model: 'some/model:free', provider: 'openrouter' as never }).verdict).toBe('block');
    expect(strictStageCost({ stage: 's', model: 'openai/gpt-5-pro', provider: 'openrouter' as never, explicitFreeSeat: true }).verdict).toBe('warn');
    const lim = { maxPerReelUsd: 1, maxDailyUsd: 2, maxMonthlyUsd: 5 };
    expect(strictCostGate({ spentThisMonthUsd: 0, currentRunSpentUsd: 0, estimatedNextStepUsd: 0.1, limits: lim }).verdict).toBe('block');
    expect(strictCostGate({ spentTodayUsd: 100, spentThisMonthUsd: 1, currentRunSpentUsd: 0, estimatedNextStepUsd: 0.1, limits: lim }).verdict).toBe('block');
    expect(strictCostGate({ spentTodayUsd: 0.1, spentThisMonthUsd: 0.5, currentRunSpentUsd: 0.05, estimatedNextStepUsd: 0.1, limits: lim }).verdict).toBe('pass');
  });
});

describe('batch32 visual/timing geometry', () => {
  test('batch33: defects fixed at source', () => {
    const plan = planBeatSyncCut([{ id: 'a', durationSec: 20 }], { bpm: 1000, beatsSec: [3, 6, 9], source: 'garbage' } as never, { hookHoldSec: 6, maxShotSec: 4 });
    expect(plan.ok).toBe(false);
    expect(() => ffmpegColor('#fff;drawtext=text=pwned')).toThrow(/not #rrggbb/);
    expect(() => relativeLuminance('#zzzzzz')).toThrow(/not #rrggbb/);
    expect(auditRapidStackGeometry({ titleText: '', labels: [] }).verdict).toBe('fail');
    expect(auditRapidStackGeometry({ titleText: '', labels: [] }).measured).toBe(false);
    expect(auditRapidStackGeometry({ titleText: 't', labels: ['a'], frameW: NaN }).measured).toBe(false);
    expect(() => creatorPlaceholderPreviewState({ text: 'x'.repeat(500), width: 10, height: 10 })).toThrow(/overflow|preview floor/);
  });
  test('strict geometry guards', () => {
    expect(strictFfmpegColor('#fff;drawtext=x').verdict).toBe('block');
    expect(strictFfmpegColor('#C8A165').value).toBe('0xC8A165');
    expect(strictBeatPlan([{ id: 'a', durationSec: 20 }], { bpm: 1000, beatsSec: [3, 6], source: 'garbage' }, { hookHoldSec: 6, maxShotSec: 4 }).verdict).toBe('block');
    expect(strictBeatPlan([{ id: 'a', durationSec: 12 }], { bpm: null, beatsSec: [3, 6, 9], downbeatsSec: [4], source: 'detected' }).verdict).toBe('block');
    expect(strictBeatPlan([{ id: 'a', durationSec: 12 }], { bpm: null, beatsSec: [3, 6, 9], source: 'detected' }).verdict).toBe('pass');
    expect(strictTextCardBeats(NaN).verdict).toBe('block');
    expect(strictTextCardBeats(1e9).verdict).toBe('block');
    expect(strictTextCardBeats(4).verdict).toBe('pass');
    expect(strictRapidGeometry({ titleText: '', labels: [] }).verdict).toBe('block');
    expect(strictRapidGeometry({ titleText: 't', labels: ['a'], frameW: NaN }).verdict).toBe('block');
    expect(strictPlaceholderFit({ text: 'x'.repeat(500), width: 10, height: 10 }).verdict).toBe('block');
    expect(strictPlaceholderFit({ text: 'your clip here', width: 1080, height: 1920 }).verdict).toBe('pass');
  });
});
