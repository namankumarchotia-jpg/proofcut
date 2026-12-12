/**
 * Coherence lint — deterministic pass/fail checks, not a score (Round 12, DIAGNOSIS_R12.md §2.3.4).
 *
 * Before this module, no instrument measured whether a caption fits its picture:
 * Eyes scored "real footage" not "relevant footage", the Stranger Critique has no such
 * axis, and the frozen Round 4 rubric has none either. A failure with no sensor looked
 * like success (8.2 VERIFIED). Each rule below is pass/fail with a reason, stored per
 * scene. This respects D4 ("never invent a number"): no numeric coherence figure is
 * ever shown; the tag-overlap count is a count of matched nouns, shown as a count,
 * never as a score.
 *
 * Rules:
 *   L1 — caption/voice line for scene k starts and ends inside scene k's time window.
 *   L2 — at least one of the scene's concreteNouns appears in the chosen asset's tags
 *        or in Eyes' description of the frame.
 *   L3 — asset mood tag/description is compatible with the recipe mood.
 *   L4 — caption style, transition and effect on this scene all belong to the recipe's
 *        allow-lists.
 *   L5 — music is inside the recipe's energy/BPM range.
 *   L6 — asset verified on disk (Issue 1's verifyAsset).
 *   T1 — the transitions into and out of a scene fit inside its duration.
 *   C1 — on-screen text is authored short text, never a copy of the voiceover,
 *        and the voiceover contains no digits (PR-A generation quality).
 *
 * Fallback ladder (per scene): next candidate → one re-query using the nouns plus a
 * metaphor map → text card (the caption itself as kinetic typography on a plain
 * background, in the recipe's caption style). A text card is an honest result;
 * irrelevant stock is not. The rung used is recorded on the scene.
 */
import type {
  CaptionAnimationStyleId,
  KenBurnsPreset,
  SceneTransitionType,
} from '../types/studio';
import {
  CAPTION_STYLE_MOODS,
  MOOD_TAG_WORDS,
  RECIPE_BEAT_SNAP_TOLERANCE_SEC,
  RECIPE_LINE_PAUSE_SEC,
  RECIPE_MAX_SCENE_SEC,
  RECIPE_MIN_SCENE_SEC,
  type ReelRecipe,
} from './reelRecipe';
import { checkCaptionVoiceMismatch } from './generationQuality';

export type CoherenceLintRuleId = 'L1' | 'L2' | 'L3' | 'L4' | 'L5' | 'L6' | 'T1' | 'C1';

export interface CoherenceLintResult {
  rule: CoherenceLintRuleId;
  passed: boolean;
  reason: string;
}

export interface SceneCoherenceLint {
  sceneNumber: number;
  results: CoherenceLintResult[];
  passed: boolean;
  fallbackRung?: 'candidate' | 'requery' | 'text_card';
}

export interface CoherenceLintReport {
  scenes: SceneCoherenceLint[];
  allPassed: boolean;
  failedRules: Array<{ sceneNumber: number; rule: CoherenceLintRuleId; reason: string }>;
  checkedAt: string;
}

const words = (text: string): string[] => text.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];

const sameWord = (a: string, b: string): boolean =>
  a === b || a === `${b}s` || b === `${a}s` || a === `${b}es` || b === `${a}es`;

/**
 * The one noun matcher used by candidate ranking and lint L2. Whole words only
 * ("fund" does not match "refund"); simple s/es plurals match; a multi-word noun
 * must appear as consecutive words. Each text is matched on its own.
 */
export function matchNouns(nouns: string[], texts: string[]): string[] {
  const haystacks = texts.map(words);
  return nouns
    .map((n) => n.toLowerCase().trim())
    .filter((n) => {
      const needle = words(n);
      return (
        needle.length > 0 &&
        haystacks.some((h) => h.some((_, i) => needle.every((w, j) => h[i + j] !== undefined && sameWord(h[i + j], w))))
      );
    });
}

export interface RankedCandidate<T> {
  candidate: T;
  overlapCount: number;
  matchedNouns: string[];
}

/**
 * Ranks footage candidates cheaply first: overlap between the scene's concrete nouns
 * and each hit's tags (Pixabay returns tags per hit). Only the chosen one then gets
 * an Eyes vision call. Stable order on ties (the search order is kept).
 */
export function rankCandidatesByTagOverlap<T extends { id: string; tags?: string[]; title?: string }>(
  candidates: T[],
  concreteNouns: string[]
): RankedCandidate<T>[] {
  const ranked = candidates.map((candidate, index) => {
    const matchedNouns = matchNouns(concreteNouns, [...(candidate.tags ?? []), candidate.title ?? '']);
    return { candidate, overlapCount: matchedNouns.length, matchedNouns, index };
  });
  ranked.sort((a, b) => b.overlapCount - a.overlapCount || a.index - b.index);
  return ranked.map(({ candidate, overlapCount, matchedNouns }) => ({
    candidate,
    overlapCount,
    matchedNouns,
  }));
}

export interface VoiceLineTiming {
  text: string;
  startSec: number;
  endSec: number;
  /** True when apportioned from the measured total; false when from measured STT lines. */
  estimated: boolean;
}

/**
 * Derives per-line spoken durations from the MEASURED total voice audio duration:
 * each line gets its word share of the measured total, minus a fixed pause allowance
 * between lines. The result is an estimate — it is labelled estimated everywhere it
 * is stored — because this app's STT returns line-level timestamps, not word timings,
 * and per-line TTS calls were not used (4x voice-chain calls, per-line loudness
 * normalisation drift). The post-generation L1 lint then verifies the derived windows
 * against the real STT transcript lines; a mismatch fails the lint instead of passing
 * silently.
 */
export function deriveVoiceLineDurations(
  lines: Array<{ text: string }>,
  totalAudioDurationSec: number
): { timings: VoiceLineTiming[]; voiceTimingSource: 'estimated_from_measured_total' } | null {
  if (!lines || lines.length === 0) return null;
  if (!Number.isFinite(totalAudioDurationSec) || totalAudioDurationSec <= 0) return null;
  const wordCounts = lines.map((l) => (l.text.trim().match(/\S+/g) ?? []).length);
  const totalWords = wordCounts.reduce((a, b) => a + b, 0);
  const pausesSec = (lines.length - 1) * RECIPE_LINE_PAUSE_SEC;
  const speechSec = Math.max(0.5, totalAudioDurationSec - pausesSec);
  let cursor = 0;
  const timings: VoiceLineTiming[] = lines.map((l, i) => {
    const share = totalWords > 0 ? wordCounts[i] / totalWords : 1 / lines.length;
    const dur = Math.max(0.8, Math.round(speechSec * share * 100) / 100);
    const startSec = Math.round(cursor * 100) / 100;
    const endSec = Math.round((cursor + dur) * 100) / 100;
    cursor = endSec + RECIPE_LINE_PAUSE_SEC;
    return { text: l.text, startSec, endSec, estimated: true };
  });
  return { timings, voiceTimingSource: 'estimated_from_measured_total' };
}

/**
 * Gap-only beat snap (Round 7 Sound-spec rule, restated): nudge a cut to the nearest
 * beat only when the beat lies inside a pause/sentence gap — never inside a speech
 * window — and within the tolerance. If no beat qualifies, the cut stays on the
 * sentence boundary. Speech is never moved.
 */
export function snapCutToBeatGap(
  cutSec: number,
  beatTimestampsSec: number[],
  speechWindows: Array<{ startSec: number; endSec: number }>,
  toleranceSec: number = RECIPE_BEAT_SNAP_TOLERANCE_SEC
): { snappedSec: number; snapped: boolean; beatSec?: number } {
  if (!Array.isArray(beatTimestampsSec) || beatTimestampsSec.length === 0) {
    return { snappedSec: cutSec, snapped: false };
  }
  const inSpeech = (t: number): boolean =>
    speechWindows.some((w) => t >= w.startSec - 0.05 && t <= w.endSec + 0.05);
  const candidates = beatTimestampsSec
    .filter((b) => Math.abs(b - cutSec) <= toleranceSec)
    .sort((a, b) => Math.abs(a - cutSec) - Math.abs(b - cutSec));
  for (const beat of candidates) {
    if (!inSpeech(beat)) {
      return { snappedSec: Math.round(beat * 100) / 100, snapped: true, beatSec: beat };
    }
  }
  return { snappedSec: cutSec, snapped: false };
}

/**
 * Re-times scenes to the voice: each scene's duration comes from its spoken line's
 * timing window (measured total apportioned by words, or measured STT lines), never
 * from the beat grid. Cuts are then snapped to the beat grid only inside gaps.
 * Returns the re-timed scenes plus the per-line timings used.
 */
export function retimeScenesToVoice<T extends { durationSec: number; voiceoverLine: string }>(
  scenes: T[],
  voiceLineTimings: VoiceLineTiming[],
  beatTimestampsSec: number[],
  /** Floor for the last scene / untimed scenes. Rapid-list runs pass their
   * per-point seconds so fast points are not stretched to the 2.0s recipe
   * minimum; default preserves existing behaviour. */
  minSceneSec: number = RECIPE_MIN_SCENE_SEC
): {
  scenes: (T & { voiceLineStartSec: number; voiceLineEndSec: number })[];
  cutsSnapped: number;
} {
  const speechWindows = voiceLineTimings.map((t) => ({ startSec: t.startSec, endSec: t.endSec }));
  let cursor = 0;
  let cutsSnapped = 0;
  const out = scenes.map((sc, i) => {
    const timing = voiceLineTimings[i];
    // A scene always starts at the previous cut, so scenes tile the timeline:
    // a snapped cut or a speech lead-in moves time between scenes, never drops it.
    const startSec = cursor;
    const nextTiming = voiceLineTimings[i + 1];
    let endSec: number;
    if (timing) {
      // Voice wins: the scene ends where the next line starts. No maximum is
      // applied, so speech is never cut. Only the last scene has a minimum.
      endSec = nextTiming ? nextTiming.startSec : Math.max(timing.endSec, startSec + minSceneSec);
    } else {
      endSec = startSec + Math.max(minSceneSec, Math.min(RECIPE_MAX_SCENE_SEC, sc.durationSec || 4));
    }
    // Gap-only beat snap on real cuts (the end of the reel is not a cut).
    if (i < scenes.length - 1) {
      const snap = snapCutToBeatGap(endSec, beatTimestampsSec, speechWindows);
      if (snap.snapped) {
        endSec = snap.snappedSec;
        cutsSnapped += 1;
      }
    }
    const durationSec = Math.round((endSec - startSec) * 100) / 100;
    cursor = endSec;
    return {
      ...sc,
      durationSec,
      voiceLineStartSec: timing ? timing.startSec : startSec,
      voiceLineEndSec: timing ? timing.endSec : endSec,
    };
  });
  return { scenes: out, cutsSnapped };
}

export interface LintSceneInput {
  sceneNumber: number;
  sceneStartSec: number;
  sceneEndSec: number;
  voiceLineStartSec?: number;
  voiceLineEndSec?: number;
  voiceTimingSource?: 'estimated_from_measured_total' | 'measured_stt' | 'none';
  concreteNouns: string[];
  assetTags: string[];
  eyesDescription?: string;
  assetMoodTag?: string;
  captionStyle: CaptionAnimationStyleId;
  transitionIn?: SceneTransitionType;
  kenBurnsPreset?: KenBurnsPreset;
  musicBpm?: number | null;
  assetVerified: boolean;
  isTextCard: boolean;
  recipe: ReelRecipe;
  /** False only when the reel has no voice track at all (text-led). */
  hasVoiceTrack?: boolean;
  /** True when the line was edited after the voice audio was generated. */
  voiceStale?: boolean;
  /** Length of the transition into this scene; omitted for the first scene. Enables T1. */
  transitionDurationSec?: number;
  /** Length of the transition into the next scene, if any. */
  nextTransitionDurationSec?: number;
  /** On-screen text + spoken line for rule C1; omitted by older callers. */
  onScreenCaption?: string;
  voiceoverLine?: string;
}

export function lintSceneCoherence(input: LintSceneInput): SceneCoherenceLint {
  const results: CoherenceLintResult[] = [];

  // L1 — caption/voice line starts and ends inside the scene's time window.
  if (input.isTextCard) {
    results.push({
      rule: 'L1',
      passed: true,
      reason: 'Text card — caption is the scene; no voice line to fit inside a window.',
    });
  } else if (input.hasVoiceTrack === false) {
    results.push({ rule: 'L1', passed: true, reason: 'Text-led reel: there is no voice track that could straddle a cut.' });
  } else if (input.voiceStale) {
    results.push({
      rule: 'L1',
      passed: false,
      reason: 'The voice line was edited after the audio was generated, so the audio no longer says this line. Regenerate the voice.',
    });
  } else if (input.voiceLineStartSec == null || input.voiceLineEndSec == null) {
    results.push({
      rule: 'L1',
      passed: false,
      reason: 'No voice-line timing available, so the line cannot be checked against the scene window.',
    });
  } else if (
    input.voiceLineStartSec >= input.sceneStartSec - 0.05 &&
    input.voiceLineEndSec <= input.sceneEndSec + 0.05
  ) {
    results.push({
      rule: 'L1',
      passed: true,
      reason: `Voice line ${input.voiceLineStartSec.toFixed(2)}s–${input.voiceLineEndSec.toFixed(2)}s sits inside scene window ${input.sceneStartSec.toFixed(2)}s–${input.sceneEndSec.toFixed(2)}s (${input.voiceTimingSource ?? 'estimated'}).`,
    });
  } else {
    results.push({
      rule: 'L1',
      passed: false,
      reason: `Voice line ${input.voiceLineStartSec.toFixed(2)}s–${input.voiceLineEndSec.toFixed(2)}s does not fit inside scene window ${input.sceneStartSec.toFixed(2)}s–${input.sceneEndSec.toFixed(2)}s — the caption/voice straddles a cut.`,
    });
  }

  // L2 — at least one concrete noun in the asset's tags or Eyes' frame description.
  if (input.isTextCard) {
    results.push({
      rule: 'L2',
      passed: true,
      reason: 'Text card — no footage to match against the nouns.',
    });
  } else {
    const matched = matchNouns(input.concreteNouns, [...input.assetTags, input.eyesDescription ?? '']);
    if (matched.length > 0) {
      results.push({
        rule: 'L2',
        passed: true,
        reason: `Matched noun(s) ${matched.map((m) => `"${m}"`).join(', ')} in the footage tags/description (${matched.length}/${input.concreteNouns.length} nouns).`,
      });
    } else {
      results.push({
        rule: 'L2',
        passed: false,
        reason: `No concrete noun (${input.concreteNouns.join(', ') || 'none recorded'}) appears in the footage tags or Eyes description — the picture does not illustrate the line.`,
      });
    }
  }

  // L3 — asset mood compatible with the recipe mood.
  if (input.isTextCard) {
    results.push({ rule: 'L3', passed: true, reason: 'Text card — no asset mood to check.' });
  } else if (!input.assetMoodTag) {
    results.push({
      rule: 'L3',
      passed: true,
      reason: 'No mood tag recorded for this asset, so mood compatibility cannot be checked (not counted as a failure).',
    });
  } else {
    const words = MOOD_TAG_WORDS[input.recipe.mood];
    const tag = input.assetMoodTag.toLowerCase();
    if (words.some((w) => tag.includes(w))) {
      results.push({
        rule: 'L3',
        passed: true,
        reason: `Asset mood "${input.assetMoodTag}" fits recipe mood "${input.recipe.mood}".`,
      });
    } else {
      results.push({
        rule: 'L3',
        passed: false,
        reason: `Asset mood "${input.assetMoodTag}" does not fit recipe mood "${input.recipe.mood}".`,
      });
    }
  }

  // L4 — caption style, transition and effect belong to the recipe's allow-lists.
  const l4Issues: string[] = [];
  if (!CAPTION_STYLE_MOODS[input.captionStyle]?.includes(input.recipe.mood)) {
    l4Issues.push(`caption style "${input.captionStyle}" is not tagged for mood "${input.recipe.mood}"`);
  }
  if (input.transitionIn && !input.recipe.edit.transitionSet.includes(input.transitionIn)) {
    l4Issues.push(`transition "${input.transitionIn}" is not in the recipe's transition set`);
  }
  if (input.kenBurnsPreset && !input.recipe.edit.kenBurns.includes(input.kenBurnsPreset)) {
    l4Issues.push(`Ken Burns preset "${input.kenBurnsPreset}" is not in the recipe's Ken Burns set`);
  }
  results.push(
    l4Issues.length === 0
      ? { rule: 'L4', passed: true, reason: 'Caption style, transition and Ken Burns preset all belong to the recipe.' }
      : { rule: 'L4', passed: false, reason: `Recipe mismatch: ${l4Issues.join('; ')}.` }
  );

  // L5 — music inside the recipe's BPM range.
  if (input.musicBpm == null) {
    results.push({
      rule: 'L5',
      passed: true,
      reason: 'No music BPM measured, so the music range cannot be checked (not counted as a failure).',
    });
  } else if (input.musicBpm >= input.recipe.music.bpmRange[0] && input.musicBpm <= input.recipe.music.bpmRange[1]) {
    results.push({
      rule: 'L5',
      passed: true,
      reason: `Music ${input.musicBpm} BPM is inside the recipe range ${input.recipe.music.bpmRange[0]}–${input.recipe.music.bpmRange[1]} BPM.`,
    });
  } else {
    results.push({
      rule: 'L5',
      passed: false,
      reason: `Music ${input.musicBpm} BPM is outside the recipe range ${input.recipe.music.bpmRange[0]}–${input.recipe.music.bpmRange[1]} BPM — re-pick the music.`,
    });
  }

  // L6 — asset verified on disk.
  if (input.isTextCard) {
    results.push({ rule: 'L6', passed: true, reason: 'Text card — no file to verify.' });
  } else if (input.assetVerified) {
    results.push({ rule: 'L6', passed: true, reason: 'Asset verified on disk (exists, non-zero size, decodable).' });
  } else {
    results.push({
      rule: 'L6',
      passed: false,
      reason: 'Asset was not verified on disk — the scene must not be treated as having a real visual.',
    });
  }

  // T1 — the transitions on this scene fit inside it. Uses the renderers' own lengths.
  if (input.transitionDurationSec != null || input.nextTransitionDurationSec != null) {
    const needed = (input.transitionDurationSec ?? 0) + (input.nextTransitionDurationSec ?? 0);
    const length = input.sceneEndSec - input.sceneStartSec;
    results.push({
      rule: 'T1',
      passed: length >= needed - 0.001,
      reason:
        length >= needed - 0.001
          ? `Transitions (${needed.toFixed(2)}s) fit inside the ${length.toFixed(2)}s scene.`
          : `Transitions need ${needed.toFixed(2)}s but the scene lasts ${length.toFixed(2)}s, so they overlap.`,
    });
  }

  // C1 — caption/voice hard rules (only when the caller supplies both texts).
  if (input.onScreenCaption != null && input.voiceoverLine != null) {
    const issues = checkCaptionVoiceMismatch(input.onScreenCaption, input.voiceoverLine);
    results.push(
      issues.length === 0
        ? {
            rule: 'C1',
            passed: true,
            reason: 'On-screen text is authored short text (not a copy of the voiceover) and the voiceover has no digits.',
          }
        : { rule: 'C1', passed: false, reason: issues.map((i) => i.reason).join(' ') }
    );
  }

  return {
    sceneNumber: input.sceneNumber,
    results,
    passed: results.every((r) => r.passed),
  };
}

export function lintRunCoherence(
  sceneInputs: LintSceneInput[]
): CoherenceLintReport {
  const scenes = sceneInputs.map((input) => lintSceneCoherence(input));
  const failedRules: CoherenceLintReport['failedRules'] = [];
  for (const scene of scenes) {
    for (const r of scene.results) {
      if (!r.passed) {
        failedRules.push({ sceneNumber: scene.sceneNumber, rule: r.rule, reason: r.reason });
      }
    }
  }
  return {
    scenes,
    allPassed: failedRules.length === 0,
    failedRules,
    checkedAt: new Date().toISOString(),
  };
}

/**
 * A run with any lint failure must not pass as ready. The approval gate
 * (canApproveReel) uses this; the run view shows the failing rules in plain text.
 */
export function lintBlocksApproval(report: CoherenceLintReport | undefined | null): boolean {
  // Fail closed, matching canApproveReel: no report = unchecked, not passed.
  if (!report) return true;
  return !report.allPassed;
}
