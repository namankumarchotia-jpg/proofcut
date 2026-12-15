// Batch 44 part C — pinned owner defects + strict guards + quality.
// In-memory only; no real ledger/store/data file touched, no
// provider calls.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { matchTrendSound, planTrendSoundCut } from '../src/lib/trendSoundMatch';
import {
  lintBlocksApproval, lintRunCoherence, lintSceneCoherence,
} from '../src/lib/coherenceLint';
import { createRecipe } from '../src/lib/reelRecipe';
import { auditSoundPlan, auditDuckingPlan } from '../src/lib/soundPlanAudit';
import { findClips, scoreCompleteness } from '../src/lib/clipFinder';
import { matchSentenceVisual, scoreCandidate } from '../src/lib/stockSemanticMatch';
import { detectStanceVerdict } from '../src/lib/stanceDetector';
import { auditSeams, seamPlan } from '../src/lib/seamLint';
import {
  BATCH44_HUNT_QUALITY_SPECS, BATCH44_OWNER_FIXES,
  planCurtainOpenWindowLight, planKettleSteamWhistleCut,
  planPadlockClickOpenCheck, planTapeMeasurePullLock,
  strictClipFinder, strictCoherenceApproval, strictCoherenceScene,
  strictDuckingPlan, strictSeamPlan, strictSoundPlanAudit,
  strictStanceVerdict, strictStockMatch, strictTrendSoundMatch,
} from './batch44HuntOptions';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const PADDED_LICENCE = `CC BY 4.0 ${' '.repeat(190)}non-commercial do not sell`;
const TRACK = {
  id: 't1', title: 'calm finance bed', lane: 'licensed_library',
  licence: 'CC BY 4.0', moodTags: ['calm'], nicheTags: ['finance'], bpm: 90,
};
const SCENE = {
  sceneNumber: 1, sceneStartSec: 0, sceneEndSec: 2.61,
  voiceLineStartSec: 0.1, voiceLineEndSec: 2.4,
  voiceTimingSource: 'measured_stt', voiceScriptMatch: 'matched',
  concreteNouns: ['phone', 'savings'], assetTags: ['phone', 'person'],
  eyesDescription: 'a close-up of a phone on a desk',
  assetMoodTag: 'finance', captionStyle: 'split_flap',
  transitionIn: 'crossfade', kenBurnsPreset: 'pan_left_to_right',
  musicBpm: 92, assetVerified: true, isTextCard: false,
  recipe: createRecipe('serious_explainer', 'auto', 'test'),
  onScreenCaption: 'rent paid stall', voiceoverLine: 'I paid rent for the stall',
  transitionDurationSec: 0.2, nextTransitionDurationSec: 0.2,
};
const SEG = (i: number, text: string) =>
  ({ startSec: i * 10, endSec: i * 10 + 10, text });
const SEGS = [
  SEG(0, 'I paid 5000 rupees rent and lost money at the stall.'),
  SEG(1, 'Then the stall earned 3000 rupees finally.'),
  SEG(2, 'So now the lesson works for every client.'),
  SEG(3, 'Never waste rent money again, that is why.'),
];

describe('batch44 hunt: pinned owner defects (evidence)', () => {
  test('trendSoundMatch licence tail, string lane, floor 0 fixed at source (batch45)', () => {
    expect(PADDED_LICENCE.length).toBeGreaterThan(200);
    const r = matchTrendSound(
      { niche: 'finance', moodTags: ['calm'] },
      [{ ...TRACK, licence: PADDED_LICENCE } as never],
      { asOfDate: '2026-12-14' });
    expect(r.recommendation).toBeNull();
    expect(r.ineligible[0]?.licenceState.commercialAllowed).toBe(false);
    expect(r.ineligible[0]?.licenceState.licenceLabel).toBe(PADDED_LICENCE.trim());
    const platform = matchTrendSound(
      { niche: 'finance', mode: 'personal', requireCommercial: false, allowPlatformLane: 'false' } as never,
      [{ id: 'p1', title: 'finance calm', lane: 'platform_audio_library', nicheTags: ['finance'], attestation: { platform: 'IG', attestedAt: '2026-12-01' } } as never],
      { asOfDate: '2026-12-14' });
    expect(platform.ok).toBe(false);
    expect(platform.recommendation).toBeNull();
    const zero = matchTrendSound({ niche: 'finance' },
      [{ ...TRACK, id: 't2', nicheTags: ['cooking'] } as never], { fitFloor: 0 });
    expect(zero.ok).toBe(false);
    expect(zero.recommendation).toBeNull();
    expect(planTrendSoundCut(null as never, []).autoPublish).toBe(false);
  });
  test('coherenceLint forged allPassed blocks; string bools fail (batch45)', () => {
    expect(lintBlocksApproval({
      allPassed: true, scenes: [],
      failedRules: [{ sceneNumber: 1, rule: 'L6', reason: 'x' }],
      checkedAt: '2026-12-14T00:00:00Z',
    } as never)).toBe(true);
    expect(lintBlocksApproval({ allPassed: 'yes' } as never)).toBe(true);
    const s = lintSceneCoherence({
      ...SCENE, isTextCard: 'yes', assetVerified: 'yes',
      assetMoodTag: undefined, musicBpm: null,
      onScreenCaption: undefined, voiceoverLine: undefined,
      transitionDurationSec: undefined, nextTransitionDurationSec: undefined,
    } as never);
    expect(s.passed).toBe(false);
    expect(s.results.find((r) => r.rule === 'L6')?.passed).toBe(false);
    expect(s.results.find((r) => r.rule === 'L5')?.status).toBe('unverified');
    expect(s.results.find((r) => r.rule === 'C1')?.status).toBe('unverified');
    expect(s.results.find((r) => r.rule === 'T1')?.status).toBe('unverified');
  });
  test('soundPlanAudit restrictive notes fail agency; null degrades (batch45)', () => {
    const base = {
      hasBgm: true, hasVoice: true, bpm: 80, mood: 'calm',
      duckGain: 0.07, sceneCount: 3, soundCueCount: 3, sfxArcCount: 2,
      bgmLicenceUse: 'agency',
    };
    for (const note of ['CC BY, do not sell', 'licence expired',
      'all rights reserved', 'personal use only', 'CC BY-ND no derivatives']) {
      const r = auditSoundPlan({ ...base, bgmLicenceNote: note } as never);
      expect(r.pass).toBe(false);
      expect(r.licenceNote).toBe(note);
      expect(r.licenceCleared).toBe(false);
    }
    expect(auditSoundPlan({ ...base, mood: 'banana', bgmLicenceNote: 'CC0' } as never).pass).toBe(false);
    expect(auditSoundPlan(null as never).pass).toBe(false);
    expect(auditDuckingPlan(null as never).verdict).toBe('fail');
  });
  test('clipFinder phone refused at source; completeness degrades (batch45 fix)', () => {
    const r = findClips([
      SEG(0, 'I paid 5000 rupees rent and lost money, call 9876543210 now.'),
      ...SEGS.slice(1),
    ]);
    expect(r.candidates).toEqual([]);
    expect(JSON.stringify(r)).not.toContain('9876543210');
    expect(r.inputProblems.join(' ')).toContain('sensitive');
    expect(scoreCompleteness(
      [{ text: 'hello world this setup' } as never, null as never]).score).toBe(0);
  });
  test('stockSemanticMatch floor>0, credential refused, case dup, embed mismatch (batch45 fix)', () => {
    const r = matchSentenceVisual(
      { sentence: 'stall counter rent morning' },
      [{ id: 's1', title: 'ocean waves sunset', rung: 'stock', tags: ['ocean'], licence: 'CC0', source: 'https://user:pass@example.com/x' }],
      { stockFloor: 0 });
    expect(r.pick).toBeNull();
    expect(JSON.stringify(r)).not.toContain('user:pass@');
    const dup = matchSentenceVisual(
      { sentence: 'stall counter' },
      [{ id: 'A1', title: 'stall counter', rung: 'stock', tags: ['stall', 'counter'], licence: 'CC0', source: 'x' },
       { id: 'a1', title: 'stall counter', rung: 'stock', tags: ['stall', 'counter'], licence: 'CC BY-NC', source: 'y' }]);
    expect(dup.pick).toBeNull();
    expect(dup.ranked.every((x) => !x.eligible)).toBe(true);
    const mismatch = scoreCandidate(
      { sentence: 'stall counter', embedding: [1, 0] },
      { id: 's2', title: 'stall counter', rung: 'stock', tags: ['stall', 'counter'], licence: 'CC0', source: 'x', embedding: [1, 0, 0] });
    expect(mismatch.eligible).toBe(false);
    expect(mismatch.clearsFloor).toBe(false);
    expect(mismatch.embeddingUsed).toBe(false);
  });
  test('stanceDetector Hindi read; negation vetoed; placeholder refused (batch45 fix)', () => {
    const hindi = detectStanceVerdict('यह किराया एक जाल है और तुम्हारा पैसा खा रहा है');
    expect(hindi.verdict).toBe(true);
    expect(hindi.completePhrase).toBe(true);
    expect(detectStanceVerdict('This is not in any way shape or form a trap for your money').verdict).toBe(false);
    expect(detectStanceVerdict('Your bank isn’t stealing from you at all').verdict).toBe(false);
    const ph = detectStanceVerdict('[your stall] rent is a trap that drains you');
    expect(ph.verdict).toBe(false);
    expect(ph.completePhrase).toBe(false);
    expect(ph.unmeasured).toBe(true);
  });
  test('seamLint Hindi negated cover, bidi redacted, voice number degrades (batch45 fix)', () => {
    const plans = seamPlan([
      { durationSec: 2, visualSourceType: 'talking_head', voiceoverLine: 'a b c', soundCue: 'b-roll nahi hai, overlap mat karo' },
      { durationSec: 2, visualSourceType: 'talking_head', voiceoverLine: 'd e f' },
    ]);
    expect(plans[0].type).toBe('jl_overlap_broll');
    const issues = auditSeams([
      { durationSec: 2, visualSourceType: 'talking_head' },
      { durationSec: 2, visualSourceType: 'banana\u202e9876543210' },
    ]);
    expect(issues[0].kind).toBe('unmeasured_seam');
    expect(JSON.stringify(issues)).not.toContain('9876543210');
    expect(seamPlan([
      { durationSec: 2, visualSourceType: 'talking_head', voiceoverLine: 42 },
      { durationSec: 2, visualSourceType: 'talking_head', voiceoverLine: 'hi there' },
    ] as never)[0].type).toBe('needs_review');
    expect(auditSeams([])[0].kind).toBe('unmeasured_seam');
    expect(seamPlan([])[0].type).toBe('needs_review');
  });
});

describe('batch44 hunt: strict guards fail closed', () => {
  test('trend guard blocks truncation/string-lane/floor0/bidi, passes clean', () => {
    const req = { niche: 'finance', moodTags: ['calm'] };
    const opts = { asOfDate: '2026-12-14' };
    expect(strictTrendSoundMatch(req, [{ ...TRACK, licence: PADDED_LICENCE }], opts).verdict).toBe('block');
    expect(strictTrendSoundMatch(
      { ...req, mode: 'personal', requireCommercial: false, allowPlatformLane: 'false' },
      [TRACK], opts).verdict).toBe('block');
    expect(strictTrendSoundMatch(req, [TRACK], { ...opts, fitFloor: 0 }).verdict).toBe('block');
    expect(strictTrendSoundMatch(req,
      [{ ...TRACK, title: 'finance \u202e9876543210' }], opts).verdict).toBe('block');
    expect(strictTrendSoundMatch(req, [TRACK, { ...TRACK, id: 'T1' }], opts).verdict).toBe('block');
    expect(strictTrendSoundMatch(req, [TRACK], {}).verdict).toBe('block');
    const ok = strictTrendSoundMatch(req, [TRACK], opts);
    expect(ok.verdict).toBe('warn');
    expect(ok.value?.result.recommendation?.action).toBe('embed_licensed_track');
    expect(ok.value?.result.autoPublish).toBe(false);
  });
  test('coherence guards block forged/string/missing-evidence, pass clean', () => {
    expect(strictCoherenceApproval({
      allPassed: true, scenes: [],
      failedRules: [{ sceneNumber: 1, rule: 'L6', reason: 'x' }],
      checkedAt: '2026-12-14T00:00:00Z',
    }).verdict).toBe('block');
    expect(strictCoherenceApproval({ allPassed: 'yes' }).verdict).toBe('block');
    expect(strictCoherenceApproval(null).verdict).toBe('block');
    const clean = lintRunCoherence([SCENE as never]);
    const okClean = strictCoherenceApproval(clean);
    expect(okClean.verdict).toBe('pass');
    expect(okClean.value?.blocks).toBe(false);
    const dirty = lintRunCoherence([{ ...SCENE, assetVerified: false } as never]);
    const okDirty = strictCoherenceApproval(dirty);
    expect(okDirty.value?.blocks).toBe(true);
    expect(strictCoherenceScene({ ...SCENE, isTextCard: 'yes' }).verdict).toBe('block');
    expect(strictCoherenceScene({ ...SCENE, assetMoodTag: undefined }).verdict).toBe('block');
    expect(strictCoherenceScene({ ...SCENE, musicBpm: null }).verdict).toBe('block');
    expect(strictCoherenceScene({ ...SCENE, onScreenCaption: undefined }).verdict).toBe('block');
    expect(strictCoherenceScene(null).verdict).toBe('block');
    expect(strictCoherenceScene(SCENE).verdict).toBe('pass');
  });
  test('sound guard blocks restrictive/garbage-mood/null, passes clean', () => {
    const base = {
      hasBgm: true, hasVoice: true, bpm: 80, mood: 'calm',
      duckGain: 0.07, sceneCount: 3, soundCueCount: 3, sfxArcCount: 2,
      bgmLicenceUse: 'agency', bgmLicenceNote: 'CC BY 4.0',
    };
    for (const note of ['CC BY, do not sell', 'licence expired',
      'all rights reserved', 'personal use only', 'CC BY-ND no derivatives']) {
      expect(strictSoundPlanAudit({ ...base, bgmLicenceNote: note }).verdict).toBe('block');
    }
    expect(strictSoundPlanAudit({ ...base, mood: 'banana' }).verdict).toBe('block');
    expect(strictSoundPlanAudit({ ...base, bgmLicenceUse: undefined }).verdict).toBe('block');
    expect(strictSoundPlanAudit(null).verdict).toBe('block');
    expect(strictDuckingPlan(null).verdict).toBe('block');
    const ok = strictSoundPlanAudit(base);
    expect(ok.verdict).toBe('warn');
    expect(ok.value?.audit.pass).toBe(true);
    expect(ok.value?.audit.licenceCleared).toBe(false);
  });
  test('clip guard blocks sensitive/dense/null, passes clean', () => {
    expect(strictClipFinder([
      SEG(0, 'I paid 5000 rupees rent, call 9876543210 now.'), ...SEGS.slice(1),
    ]).verdict).toBe('block');
    expect(strictClipFinder(Array.from({ length: 301 }, (_, i) => SEG(i, 'Stall rent paid.'))).verdict).toBe('block');
    expect(strictClipFinder([
      { startSec: 0, endSec: 0.01, text: 'Stall rent paid.' },
    ]).verdict).toBe('block');
    expect(strictClipFinder(null).verdict).toBe('block');
    const ok = strictClipFinder(SEGS);
    expect(ok.verdict).toBe('warn');
    expect(ok.value?.result.candidates.length).toBeGreaterThan(0);
    expect(ok.value?.result.autoPublishEnabled).toBe(false);
  });
  test('stock guard blocks floor0/credential/case-dup/mismatch, passes clean', () => {
    const cand = {
      id: 's1', title: 'stall counter morning', rung: 'stock',
      tags: ['stall', 'counter'], licence: 'CC0', source: 'catalogue-1',
    };
    const need = { sentence: 'stall counter rent morning', concreteNouns: ['stall', 'counter'] };
    expect(strictStockMatch(need, [cand], { stockFloor: 0 }).verdict).toBe('block');
    expect(strictStockMatch(need,
      [{ ...cand, source: 'https://user:pass@example.com/x' }]).verdict).toBe('block');
    expect(strictStockMatch(need,
      [{ ...cand, id: 'A1' }, { ...cand, id: 'a1', licence: 'CC BY-NC' }]).verdict).toBe('block');
    expect(strictStockMatch({ ...need, embedding: [1, 0] },
      [{ ...cand, embedding: [1, 0, 0] }]).verdict).toBe('block');
    expect(strictStockMatch(null, [cand]).verdict).toBe('block');
    const ok = strictStockMatch(need, [cand]);
    expect(ok.verdict).toBe('warn');
    expect(ok.value?.result.pick?.candidateId).toBe('s1');
  });
  test('stance guard blocks Hindi/negated/placeholder/sensitive, passes clean', () => {
    expect(strictStanceVerdict('यह किराया एक जाल है और तुम्हारा पैसा खा रहा है').verdict).toBe('block');
    // Batch45 owner fix: negation now vetoed at source, so the guard
    // passes the (correct) no-verdict read with a warning instead of
    // blocking an opposite-stance pass.
    const longNeg = strictStanceVerdict('This is not in any way shape or form a trap for your money');
    expect(longNeg.verdict).toBe('warn');
    expect(longNeg.value?.read.verdict).toBe(false);
    expect(longNeg.value?.read.negatedSignal).toBe(true);
    const curly = strictStanceVerdict('Your bank isn’t stealing from you at all');
    expect(curly.verdict).toBe('warn');
    expect(curly.value?.read.verdict).toBe(false);
    expect(strictStanceVerdict('[your stall] rent is a trap that drains you').verdict).toBe('block');
    expect(strictStanceVerdict('Stop paying 9876543210, this rent trap drains you').verdict).toBe('block');
    expect(strictStanceVerdict(null).verdict).toBe('block');
    const ok = strictStanceVerdict('This rent trap drains your stall money');
    expect(ok.verdict).toBe('pass');
    expect(ok.value?.read.verdict).toBe(true);
  });
  test('seam guard blocks Hindi-negation/bidi/number/empty, passes clean', () => {
    const th = (extra: Record<string, unknown> = {}) => ({
      durationSec: 2, visualSourceType: 'talking_head',
      voiceoverLine: 'stall rent paid', ...extra,
    });
    expect(strictSeamPlan([
      th({ soundCue: 'b-roll nahi hai, overlap mat karo' }), th(),
    ]).verdict).toBe('block');
    expect(strictSeamPlan([th(), th({ visualSourceType: 'banana\u202e9876543210' })]).verdict).toBe('block');
    expect(strictSeamPlan([th({ voiceoverLine: 42 }), th()]).verdict).toBe('block');
    expect(strictSeamPlan([]).verdict).toBe('block');
    expect(strictSeamPlan([th()]).verdict).toBe('block');
    const ok = strictSeamPlan([th(), th()]);
    expect(ok.verdict).toBe('warn');
    expect(ok.value?.plans[0].type).toBe('jl_overlap_broll');
  });
});

describe('batch44 hunt: owner fixes + new quality options', () => {
  test('7 owner fixes ranked worst-first (trendSoundMatch first)', () => {
    expect(BATCH44_OWNER_FIXES).toHaveLength(7);
    expect(BATCH44_OWNER_FIXES[0]).toContain('trendSoundMatch');
    expect(BATCH44_OWNER_FIXES[6]).toContain('seamLint');
  });
  test('4 new specs, advisory envelope', () => {
    expect(BATCH44_HUNT_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'tape-measure-pull-lock', 'padlock-click-open-check',
      'kettle-steam-whistle-cut', 'curtain-open-window-light',
    ]);
    for (const s of BATCH44_HUNT_QUALITY_SPECS) {
      expect(s.providerCalls).toBe(0);
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
  test('planners pass on supplied stake, block invented/sensitive/hook-stake', () => {
    expect(planTapeMeasurePullLock({
      buyerDetail: STAKE, captionText: 'stall shelf, rent 5000 paid',
    }).verdict).toBe('pass');
    expect(planPadlockClickOpenCheck({
      buyerDetail: STAKE, captionText: 'stall shutter locked',
      payoffLine: 'stall earned 3000 rupees',
    }).verdict).toBe('pass');
    expect(planKettleSteamWhistleCut({
      buyerDetail: STAKE, captionText: 'stall kettle steam',
      payoffLine: 'stall earned 3000 rupees',
    }).verdict).toBe('pass');
    expect(planCurtainOpenWindowLight({
      buyerDetail: STAKE, captionText: 'stall window, rent 5000 paid',
    }).verdict).toBe('pass');
    expect(planTapeMeasurePullLock({
      buyerDetail: STAKE, captionText: 'stall shelf ९९९९ cm',
    }).verdict).toBe('block');
    expect(planPadlockClickOpenCheck({
      buyerDetail: STAKE, captionText: 'stall shutter locked',
      payoffLine: 'stall earned five thousand guaranteed',
    }).verdict).toBe('block');
    expect(planKettleSteamWhistleCut({
      hook: STAKE, captionText: 'stall kettle steam',
      payoffLine: 'stall earned 3000 rupees',
    }).verdict).toBe('block');
    expect(planCurtainOpenWindowLight({
      buyerDetail: STAKE, captionText: 'call 9876543210 stall',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planTapeMeasurePullLock(bad).verdict).toBe('block');
      expect(planPadlockClickOpenCheck(bad).verdict).toBe('block');
      expect(planKettleSteamWhistleCut(bad).verdict).toBe('block');
      expect(planCurtainOpenWindowLight(bad).verdict).toBe('block');
    }
  });
});
