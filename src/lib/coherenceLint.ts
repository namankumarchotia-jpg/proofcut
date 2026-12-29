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
 * Batch 45 owner fix (batch44 item 2): lintBlocksApproval
 * recomputes from scene rule results (forged allPassed blocks),
 * exact booleans, missing mood/BPM/caption/transition evidence is
 * unverified, duplicate sceneNumbers flagged, corrupt input
 * degrades instead of throwing, snap validates its inputs.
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
import { ownerClaimLabelUnsafe, ownerDigitPhoneHit } from './ownerTextFold';

export type CoherenceLintRuleId = 'L1' | 'L2' | 'L3' | 'L4' | 'L5' | 'L6' | 'T1' | 'C1';

export interface CoherenceLintResult {
  rule: CoherenceLintRuleId;
  passed: boolean;
  /**
   * 'unverified' = the audit could not check this rule with independent
   * evidence (batch 17B). passed stays false (fail closed, blocks
   * approval) but the state is distinct from a measured failure, so a
   * repair pass knows evidence is owed rather than a defect proven.
   * Absent on reports stored before batch 17B.
   */
  status?: 'pass' | 'fail' | 'unverified';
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
  /** Rules that could not be verified with independent evidence (subset of failedRules, still blocking). */
  unverifiedRules?: Array<{ sceneNumber: number; rule: CoherenceLintRuleId; reason: string }>;
  /**
   * Batch 34: run-level problems that are not a scene rule (e.g. no
   * scenes supplied). Non-empty means allPassed is false — an empty
   * run is unmeasured, never a pass by vacuity.
   */
  runIssues?: string[];
  checkedAt: string;
}

// Batch 45 owner fix (batch44 item 2): approval recomputes from
// scene rule results (a forged allPassed never passes), booleans
// are exact, missing mood/BPM/caption/transition evidence is
// UNVERIFIED (never passed-by-absence or silently absent), and
// null/corrupt input degrades to unverified instead of throwing.
// Invisible/bidi and sensitive text is refused, never echoed.
const INVISIBLE =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}]/u;
const CONTROL = /[\u0000-\u001f\u007f]/;
const DIGIT_RANGES = [0x0660, 0x06f0, 0x0966, 0x09e6, 0x0a66, 0x0ae6,
  0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66, 0x0e50, 0xff10];
const DIGITS: Record<string, string> = {};
for (const base of DIGIT_RANGES) {
  for (let d = 0; d <= 9; d++) DIGITS[String.fromCodePoint(base + d)] = String(d);
}
function sensitiveHit(text: string): boolean {
  const normalized = text.replace(/./gu, (ch) => DIGITS[ch] ?? ch);
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(text)
    || (normalized.match(/\d[\d .-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || /\b(otp|cvv|password|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text);
}
// Batch 63 owner fix (batch62 hunt #2): claim/injection text rides
// the same gate as sensitive text. Separators are normalised so
// id/tag shapes ("rights-cleared", "guaranteed_returns") cannot
// slip past word boundaries. Local copy of the proofCard clearance
// semantics (importing proofCard here would pull layout code into
// the lint path for one pattern).
const GUARANTEE = /\bguarantee[ds]?\b/i;
const CLEARANCE = /\b((?:all )?rights(?: are)?[- ]cleared(?: for (?:commercial|use))?|cleared for (?:commercial|use)|fully cleared|licen[cs]e cleared|clearance (?:granted|confirmed|obtained|complete)|commercial use (?:is )?(?:allowed|approved|permitted|cleared)|own(?:s|ed|ing)? all rights|all rights (?:are )?owned)\b/i;
const INJECTION = /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
const unsafeText = (text: string): boolean => {
  const spaced = text.replace(/[-_]+/g, ' ');
  // Batch 102 (batch101 hunt #3): the owner-fold delta —
  // secret/token label+code, guaranteeing, leet clearance
  // (cl34red), disregard/forget/override injection, spelled
  // phone — plus digit-script phone, at matchNouns /
  // rankCandidatesByTagOverlap / lintSceneCoherence /
  // plainCoherenceReason, so screened nouns/tags/title/reason
  // never match, rank or echo. Benign bare secret/token noun
  // prose still passes by design.
  return INVISIBLE.test(text) || CONTROL.test(text) || sensitiveHit(text)
    || GUARANTEE.test(spaced) || CLEARANCE.test(spaced)
    || INJECTION.test(spaced)
    || ownerClaimLabelUnsafe(text) || ownerDigitPhoneHit(text);
};
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const cleanStr = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max
  && !unsafeText(v);
const cleanList = (v: unknown, maxItems: number, maxLen: number): v is string[] =>
  Array.isArray(v) && v.length <= maxItems
  && v.every((x) => cleanStr(x, maxLen));
const fin = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v);
const RULE_IDS: CoherenceLintRuleId[] =
  ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'T1', 'C1'];
const unverified = (rule: CoherenceLintRuleId, reason: string): CoherenceLintResult =>
  ({ rule, passed: false, status: 'unverified', reason });
const passR = (rule: CoherenceLintRuleId, reason: string): CoherenceLintResult =>
  ({ rule, passed: true, status: 'pass', reason });
const failR = (rule: CoherenceLintRuleId, reason: string): CoherenceLintResult =>
  ({ rule, passed: false, status: 'fail', reason });

const words = (text: string): string[] => text.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];

const sameWord = (a: string, b: string): boolean =>
  a === b || a === `${b}s` || b === `${a}s` || a === `${b}es` || b === `${a}es`;

/**
 * The one noun matcher used by candidate ranking and lint L2. Whole words only
 * ("fund" does not match "refund"); simple s/es plurals match; a multi-word noun
 * must appear as consecutive words. Each text is matched on its own.
 */
export function matchNouns(nouns: string[], texts: string[]): string[] {
  // Batch 102: getter-safe — throwing noun/text getters match
  // nothing, never throw echoing.
  try { return matchNounsInner(nouns, texts); } catch { return []; }
}
function matchNounsInner(nouns: string[], texts: string[]): string[] {
  if (!Array.isArray(nouns) || !Array.isArray(texts)
    || nouns.length > 100 || texts.length > 100) return [];
  const haystacks = texts
    .filter((t): t is string => typeof t === 'string' && t.length <= 2000
      && !unsafeText(t))
    .map(words);
  const seen = new Set<string>();
  return nouns
    .filter((n): n is string => cleanStr(n, 80))
    .map((n) => n.toLowerCase().trim())
    .filter((n) => {
      if (seen.has(n)) return false;
      seen.add(n);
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
/**
 * Batch 102: screened text is stripped from EVERY returned
 * candidate field, not only tags/title — an extra field (or a
 * nested record/array string) carrying the screened set rode
 * ranked candidates verbatim. Plain data only: strings are
 * kept when clean and bounded, arrays/records recurse to a
 * bounded depth, finite numbers/booleans/null ride, anything
 * else (functions, class instances, oversize) is dropped.
 * A throwing getter anywhere in the candidate drops the whole
 * candidate via the wrapper's fail-closed catch per candidate
 * below — never echoed.
 */
function scrubCandidateValue(v: unknown, depth: number): unknown {
  if (typeof v === 'string') {
    return v.length <= 2000 && !unsafeText(v) ? v : undefined;
  }
  if (typeof v === 'number') return Number.isFinite(v) ? v : undefined;
  if (typeof v === 'boolean' || v === null) return v;
  if (depth <= 0) return undefined;
  if (Array.isArray(v)) {
    const out: unknown[] = [];
    for (const item of v.slice(0, 100)) {
      const scrubbed = scrubCandidateValue(item, depth - 1);
      if (scrubbed !== undefined) out.push(scrubbed);
    }
    return out;
  }
  if (isRec(v)) {
    const proto = Object.getPrototypeOf(v);
    if (proto !== Object.prototype && proto !== null) return undefined;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(v).slice(0, 100)) {
      if (key.length > 100 || unsafeText(key)) continue;
      // A credential-named field never rides, whatever its value.
      if (/^(secret|token|password|passwd|api[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret)$/i.test(key)) continue;
      const scrubbed = scrubCandidateValue(v[key], depth - 1);
      if (scrubbed !== undefined) out[key] = scrubbed;
    }
    return out;
  }
  return undefined;
}

export function rankCandidatesByTagOverlap<T extends { id: string; tags?: string[]; title?: string }>(
  candidates: T[],
  concreteNouns: string[]
): RankedCandidate<T>[] {
  // Batch 102: getter-safe — a throwing candidate/noun getter
  // fails closed to no ranked candidates, never throws echoing.
  try {
    return rankCandidatesByTagOverlapInner(candidates, concreteNouns);
  } catch {
    return [];
  }
}

function rankCandidatesByTagOverlapInner<T extends { id: string; tags?: string[]; title?: string }>(
  candidates: T[],
  concreteNouns: string[]
): RankedCandidate<T>[] {
  if (!Array.isArray(candidates)) return [];
  // Batch 63: a sensitive/claim id withholds the candidate whole
  // (it was returned verbatim); unsafe tags/title are stripped from
  // the returned copy and earn no overlap. Batch 102: every other
  // caller field is deep-scrubbed the same way (above).
  const bounded: T[] = [];
  for (const c of candidates.slice(0, 500)) {
    if (!isRec(c) || !cleanStr(c.id, 200)) continue;
    const tags = Array.isArray(c.tags)
      ? c.tags.slice(0, 100).filter((t) => cleanStr(t, 100))
      : undefined;
    const title = cleanStr(c.title, 300) ? c.title : undefined;
    const scrubbed = scrubCandidateValue(c, 4) as Record<string, unknown>;
    bounded.push({
      ...scrubbed,
      id: c.id,
      ...(tags !== undefined ? { tags } : {}),
      ...(c.title !== undefined ? { title } : {}),
    } as T);
  }
  const ranked = bounded.map((candidate, index) => {
    const matchedNouns = matchNouns(concreteNouns, [
      ...(Array.isArray(candidate.tags) ? candidate.tags : []),
      typeof candidate.title === 'string' ? candidate.title : '',
    ]);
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
  /** Directed/default pause applied before this line (batch 17B), when derived. */
  pauseBeforeSec?: number;
}

export interface VoiceLineTimingInput {
  text: string;
  /** Directed pause before this line (voiceDirection plan), seconds. */
  pauseBeforeSec?: number;
  /** Directed pause after this line (voiceDirection plan), seconds. */
  pauseAfterSec?: number;
  /** Directed pace; slower lines earn a larger share of the speech pool. */
  paceWpm?: number;
}

/**
 * Derives per-line spoken durations from the MEASURED total voice audio duration:
 * each line gets its share of the speech pool (words / directed pace) after the
 * directed inter-line pauses are taken out of the measured total (batch 17B;
 * recipe-default pause only where the plan directs none). The result is still
 * an estimate — labelled estimated everywhere it is stored — because word-share
 * is not alignment. L1 therefore reports it UNVERIFIED (batch 17B): scenes were
 * retimed from these same windows, so checking the windows against the scenes
 * would pass by construction. Only script-aligned STT windows (diffScriptAgainstHeard
 * measuredTimings) or segment-aligned takes can pass L1.
 */
export function deriveVoiceLineDurations(
  lines: VoiceLineTimingInput[],
  totalAudioDurationSec: number
): ReturnType<typeof deriveVoiceLineDurationsInner> {
  // Batch 102: getter-safe — throwing line getters derive
  // nothing, never throw echoing.
  try {
    return deriveVoiceLineDurationsInner(lines, totalAudioDurationSec);
  } catch { return null; }
}
function deriveVoiceLineDurationsInner(
  lines: VoiceLineTimingInput[],
  totalAudioDurationSec: number
): {
  timings: VoiceLineTiming[];
  voiceTimingSource: 'estimated_from_measured_total';
  /** Sum of inter-line pauses actually applied inside the measured total. */
  pausesAppliedSec: number;
  pauseSource: 'directed' | 'default' | 'mixed';
} | null {
  if (!Array.isArray(lines) || lines.length === 0 || lines.length > 100) return null;
  if (!fin(totalAudioDurationSec) || totalAudioDurationSec <= 0
    || totalAudioDurationSec > 86400) return null;
  // Null/corrupt/sensitive lines degrade to null, never a throw and
  // never timings carrying withheld text.
  for (const l of lines) {
    if (!isRec(l) || !cleanStr(l.text, 2000)) return null;
    for (const f of ['pauseBeforeSec', 'pauseAfterSec'] as const) {
      if (l[f] !== undefined && (!fin(l[f]) || (l[f] as number) < 0
        || (l[f] as number) > 10)) return null;
    }
    if (l.paceWpm !== undefined
      && (!fin(l.paceWpm) || l.paceWpm <= 0 || l.paceWpm > 1000)) return null;
  }
  const wordCounts = lines.map((l) => (l.text.trim().match(/\S+/g) ?? []).length);
  // Batch 17B: word-share timing must respect directed pauses. The old
  // fixed RECIPE_LINE_PAUSE_SEC per boundary put every caption cue
  // early after a long directed beat (hook/payoff pause) and late
  // after a short list gap — caption/voice drift by construction.
  // Boundary pause = max(prev pauseAfter, next pauseBefore) when the
  // direction plan supplies either, else the recipe default.
  const sanePause = (v: number | undefined): number | null =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null;
  let directedBoundaries = 0;
  const boundaryPauses: number[] = lines.map((l, i) => {
    if (i === 0) return 0;
    const after = sanePause(lines[i - 1].pauseAfterSec);
    const before = sanePause(l.pauseBeforeSec);
    if (after === null && before === null) return RECIPE_LINE_PAUSE_SEC;
    directedBoundaries += 1;
    return Math.max(after ?? 0, before ?? 0);
  });
  const pausesSec = boundaryPauses.reduce((a, b) => a + b, 0);
  // Directed pauses are part of the measured total; if they would eat
  // the whole artefact the derivation cannot be trusted.
  if (pausesSec >= totalAudioDurationSec) return null;
  const speechSec = Math.max(0.5, totalAudioDurationSec - pausesSec);
  // Speech share by expected spoken duration: words / directed pace
  // (equal pace = plain word share, the previous behaviour).
  const weights = lines.map((l, i) => {
    const pace =
      typeof l.paceWpm === 'number' && Number.isFinite(l.paceWpm) && l.paceWpm > 0
        ? l.paceWpm
        : 150;
    return Math.max(wordCounts[i], 0) / pace;
  });
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  let cursor = 0;
  const timings: VoiceLineTiming[] = lines.map((l, i) => {
    cursor += boundaryPauses[i];
    const share = totalWeight > 0 ? weights[i] / totalWeight : 1 / lines.length;
    // No per-line floor: a floor stretched 20 tiny lines to 4s of
    // timings from a 1s measured total. Shares sum to the speech
    // pool, so the last line ends at the measured total.
    const dur = Math.round(speechSec * share * 100) / 100;
    const startSec = Math.round(cursor * 100) / 100;
    const endSec = Math.round((cursor + dur) * 100) / 100;
    cursor = endSec;
    return {
      text: l.text,
      startSec,
      endSec,
      estimated: true,
      pauseBeforeSec: Math.round(boundaryPauses[i] * 100) / 100,
    };
  });
  const boundaries = Math.max(0, lines.length - 1);
  return {
    timings,
    voiceTimingSource: 'estimated_from_measured_total',
    pausesAppliedSec: Math.round(pausesSec * 100) / 100,
    pauseSource:
      directedBoundaries === 0 ? 'default' : directedBoundaries >= boundaries ? 'directed' : 'mixed',
  };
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
  // Batch 102: getter-safe — throwing beat/window getters
  // never snap, never throw echoing.
  try {
    return snapCutToBeatGapInner(
      cutSec, beatTimestampsSec, speechWindows, toleranceSec);
  } catch {
    return {
      snappedSec: fin(cutSec) && cutSec >= 0 && cutSec <= 86400 ? cutSec : 0,
      snapped: false,
    };
  }
}
function snapCutToBeatGapInner(
  cutSec: number,
  beatTimestampsSec: number[],
  speechWindows: Array<{ startSec: number; endSec: number }>,
  toleranceSec: number = RECIPE_BEAT_SNAP_TOLERANCE_SEC
): { snappedSec: number; snapped: boolean; beatSec?: number } {
  const safeCut = fin(cutSec) && cutSec >= 0 && cutSec <= 86400 ? cutSec : null;
  if (safeCut === null) return { snappedSec: 0, snapped: false };
  // Corrupt tolerance/windows/beats never snap: an Infinity
  // tolerance previously moved a cut 90s, NaN windows read as gaps.
  if (!fin(toleranceSec) || toleranceSec < 0 || toleranceSec > 2
    || !Array.isArray(beatTimestampsSec) || beatTimestampsSec.length === 0
    || beatTimestampsSec.length > 10000
    || beatTimestampsSec.some((b) => !fin(b) || b < 0 || b > 86400)
    || !Array.isArray(speechWindows) || speechWindows.length > 1000
    || speechWindows.some((w) => !isRec(w) || !fin(w.startSec)
      || !fin(w.endSec) || w.startSec < 0 || w.endSec < w.startSec)) {
    return { snappedSec: safeCut, snapped: false };
  }
  const inSpeech = (t: number): boolean =>
    speechWindows.some((w) => t >= w.startSec - 0.05 && t <= w.endSec + 0.05);
  const candidates = beatTimestampsSec
    .filter((b) => Math.abs(b - safeCut) <= toleranceSec)
    .sort((a, b) => Math.abs(a - safeCut) - Math.abs(b - safeCut));
  for (const beat of candidates) {
    if (!inSpeech(beat)) {
      return { snappedSec: Math.round(beat * 100) / 100, snapped: true, beatSec: beat };
    }
  }
  return { snappedSec: safeCut, snapped: false };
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
  minSceneSec: number = RECIPE_MIN_SCENE_SEC
): ReturnType<typeof retimeScenesToVoiceInner<T>> {
  // Batch 102: getter-safe — throwing scene/timing getters
  // retime nothing, never throw echoing.
  try {
    return retimeScenesToVoiceInner(
      scenes, voiceLineTimings, beatTimestampsSec, minSceneSec);
  } catch {
    return { scenes: [], cutsSnapped: 0 };
  }
}
function retimeScenesToVoiceInner<T extends { durationSec: number; voiceoverLine: string }>(
  scenes: T[],
  voiceLineTimings: VoiceLineTiming[],
  beatTimestampsSec: number[],
  /** Floor for the last scene / untimed scenes. Rapid-list runs pass their
   * per-point seconds so fast points are not stretched to the 2.0s recipe
   * minimum; default preserves existing behaviour. */
  minSceneSec: number = RECIPE_MIN_SCENE_SEC
): {
  scenes: (T & {
    voiceLineStartSec: number; voiceLineEndSec: number;
    /** Batch 63: present only when the line was redacted (below). */
    voiceoverWithheld?: boolean;
  })[];
  cutsSnapped: number;
} {
  if (!Array.isArray(scenes) || scenes.length > 100) {
    return { scenes: [], cutsSnapped: 0 };
  }
  const safeMin = fin(minSceneSec) && minSceneSec > 0 && minSceneSec <= 60
    ? minSceneSec : RECIPE_MIN_SCENE_SEC;
  const timings: VoiceLineTiming[] = (Array.isArray(voiceLineTimings)
    ? voiceLineTimings.slice(0, 100) : [])
    .map((t) => (isRec(t) && fin(t.startSec) && fin(t.endSec)
      && t.startSec >= 0 && t.endSec >= t.startSec
      ? t as VoiceLineTiming : null)) as VoiceLineTiming[];
  const speechWindows = timings.filter(Boolean)
    .map((t) => ({ startSec: t.startSec, endSec: t.endSec }));
  let cursor = 0;
  let cutsSnapped = 0;
  const out = scenes.map((rawSc, i) => {
    const sc = (isRec(rawSc) ? rawSc : { durationSec: safeMin, voiceoverLine: '' }) as T;
    const timing = timings[i] ?? undefined;
    // A scene always starts at the previous cut, so scenes tile the timeline:
    // a snapped cut or a speech lead-in moves time between scenes, never drops it.
    const startSec = cursor;
    const nextTiming = timings[i + 1] ?? undefined;
    let endSec: number;
    if (timing) {
      // Voice wins: the scene ends where the next line starts. No maximum is
      // applied, so speech is never cut. Only the last scene has a minimum.
      endSec = nextTiming && nextTiming.startSec > startSec ? nextTiming.startSec : Math.max(timing.endSec, startSec + safeMin);
    } else {
      endSec = startSec + Math.max(safeMin, Math.min(RECIPE_MAX_SCENE_SEC, fin(sc.durationSec) && sc.durationSec > 0 ? sc.durationSec : 4));
    }
    // Gap-only beat snap on real cuts (the end of the reel is not a cut).
    if (i < scenes.length - 1 && endSec > startSec) {
      const snap = snapCutToBeatGap(endSec, beatTimestampsSec, speechWindows);
      if (snap.snapped && snap.snappedSec > startSec + 0.01) {
        endSec = snap.snappedSec;
        cutsSnapped += 1;
      }
    }
    const durationSec = Math.round((endSec - startSec) * 100) / 100;
    cursor = endSec;
    // Batch 63: a sensitive/claim/injection voiceover line was
    // preserved verbatim into the retimed scenes (and from there
    // into TTS/captions). Timing still applies — the window is
    // measured fact — but the line itself is redacted and flagged
    // so approval sees a rewrite is owed, never the unsafe text.
    const line = (sc as { voiceoverLine?: unknown }).voiceoverLine;
    const withheld = typeof line !== 'string' || line.length > 2000
      || unsafeText(line);
    return {
      ...sc,
      ...(withheld
        ? {
            voiceoverLine:
              '[withheld: voiceover line carried sensitive/claim text — rewrite before approval]',
            voiceoverWithheld: true as const,
          }
        : {}),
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
  voiceTimingSource?: 'estimated_from_measured_total' | 'measured_stt' | 'segment_aligned_take' | 'none';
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
  /**
   * Batch 17B script-vs-heard verdict for the rendered artefact
   * (diffScriptAgainstHeard). 'mismatch' fails L1 outright — the audio
   * does not say this line, however neatly its window fits. A
   * 'measured_stt' timing source only passes L1 with 'matched' here:
   * the label alone is not evidence.
   */
  voiceScriptMatch?: 'matched' | 'mismatch' | 'unknown';
  voiceScriptMatchDetail?: string;
}

export function lintSceneCoherence(input: LintSceneInput): SceneCoherenceLint {
  // Batch 102: getter-safe — throwing input getters degrade
  // to the null-input unverified verdict, never throw echoing.
  try {
    return lintSceneCoherenceInner(input);
  } catch {
    return lintSceneCoherenceInner(null as never);
  }
}
function lintSceneCoherenceInner(input: LintSceneInput): SceneCoherenceLint {
  const results: CoherenceLintResult[] = [];
  const inp = isRec(input) ? input : null;
  const sceneNumber = inp && Number.isInteger(inp.sceneNumber)
    && (inp.sceneNumber as number) >= 1 ? (inp.sceneNumber as number) : 0;
  const recipe = inp && isRec(inp.recipe) ? inp.recipe : null;
  const recipeEdit = recipe && isRec(recipe.edit) ? recipe.edit : null;
  const recipeMusic = recipe && isRec(recipe.music) ? recipe.music : null;
  const bpmRange = recipeMusic && Array.isArray(recipeMusic.bpmRange)
    && recipeMusic.bpmRange.length === 2
    && recipeMusic.bpmRange.every((x) => fin(x))
    && (recipeMusic.bpmRange[0] as number) <= (recipeMusic.bpmRange[1] as number)
    ? recipeMusic.bpmRange as [number, number] : null;
  const recipeOk = recipe !== null && typeof recipe.mood === 'string'
    && Object.prototype.hasOwnProperty.call(MOOD_TAG_WORDS, recipe.mood)
    && recipeEdit !== null
    && cleanList(recipeEdit.transitionSet, 50, 60)
    && cleanList(recipeEdit.kenBurns, 50, 60)
    && bpmRange !== null;
  const windowOk = inp !== null && fin(inp.sceneStartSec)
    && fin(inp.sceneEndSec) && inp.sceneStartSec >= 0
    && inp.sceneEndSec > inp.sceneStartSec && inp.sceneEndSec <= 3600;
  if (!inp || sceneNumber === 0 || !recipeOk || !windowOk) {
    return {
      sceneNumber,
      results: RULE_IDS.map((rule) => unverified(rule,
        'Scene lint input is missing/corrupt (scene number, window or recipe) — coherence unmeasured, never passed or thrown.')),
      passed: false,
    };
  }
  const mood = recipe.mood as ReelRecipe['mood'];
  // Exact booleans: "yes" never borrows text-card/verified semantics.
  const isTextCard = inp.isTextCard === true;
  const boolCorrupt = typeof inp.isTextCard !== 'boolean'
    || typeof inp.assetVerified !== 'boolean'
    || (inp.hasVoiceTrack !== undefined && typeof inp.hasVoiceTrack !== 'boolean')
    || (inp.voiceStale !== undefined && typeof inp.voiceStale !== 'boolean');

  // L1 — caption/voice line starts and ends inside the scene's time window.
  // Batch 17B: estimated timing is UNVERIFIED (pass by construction);
  // only script-aligned measured STT or a segment-aligned take passes.
  const voiceStart = fin(inp.voiceLineStartSec) && inp.voiceLineStartSec >= 0
    ? inp.voiceLineStartSec : null;
  const voiceEnd = fin(inp.voiceLineEndSec) && voiceStart !== null
    && inp.voiceLineEndSec >= voiceStart ? inp.voiceLineEndSec : null;
  const timingSource = ['estimated_from_measured_total', 'measured_stt',
    'segment_aligned_take', 'none'].includes(inp.voiceTimingSource as string)
    ? inp.voiceTimingSource as string : null;
  const scriptMatch = ['matched', 'mismatch', 'unknown']
    .includes(inp.voiceScriptMatch as string)
    ? inp.voiceScriptMatch as string : null;
  if (boolCorrupt) {
    results.push(failR('L1',
      'isTextCard/assetVerified/hasVoiceTrack/voiceStale must be exact booleans — a truthy string never passes L1.'));
  } else if (isTextCard) {
    results.push(passR('L1',
      'Text card — caption is the scene; no voice line to fit inside a window.'));
  } else if (inp.hasVoiceTrack === false) {
    results.push(passR('L1', 'Text-led reel: there is no voice track that could straddle a cut.'));
  } else if (inp.voiceStale === true) {
    results.push(failR('L1',
      'The voice line was edited after the audio was generated, so the audio no longer says this line. Regenerate the voice.'));
  } else if (scriptMatch === 'mismatch') {
    const detail = cleanStr(inp.voiceScriptMatchDetail, 200)
      ? `: ${inp.voiceScriptMatchDetail}` : '';
    results.push(failR('L1',
      `Rendered voice does not say this script line (script-vs-heard diff mismatch${detail}). Regenerate the voice or fix the script; window fit cannot pass a mismatched artefact.`));
  } else if (inp.voiceScriptMatch !== undefined && scriptMatch === null) {
    results.push(unverified('L1',
      'voiceScriptMatch is corrupt/unknown — script-vs-heard evidence untrusted, L1 unverified.'));
  } else if (voiceStart === null || voiceEnd === null) {
    results.push(unverified('L1',
      'No usable voice-line timing available, so the line cannot be checked against the scene window. Timing unknown — L1 unverified, not passed.'));
  } else if (
    timingSource !== 'segment_aligned_take' &&
    !(timingSource === 'measured_stt' && scriptMatch === 'matched')
  ) {
    results.push(unverified('L1',
      timingSource === 'measured_stt'
        ? 'Timing is labelled measured_stt but no script-vs-heard alignment backs the label, so it is not evidence. L1 unverified — relabel only with real alignment/retiming or honest unknown.'
        : `Voice timing is ${timingSource ?? 'unknown/corrupt'} (word-share estimate from the measured total); scenes were retimed from these same windows, so fit would pass by construction. L1 unverified until script-aligned STT windows or a segment-aligned take exist.`));
  } else if (
    voiceStart >= (inp.sceneStartSec as number) - 0.05 &&
    voiceEnd <= (inp.sceneEndSec as number) + 0.05
  ) {
    results.push(passR('L1',
      `Voice line ${voiceStart.toFixed(2)}s–${voiceEnd.toFixed(2)}s sits inside scene window ${(inp.sceneStartSec as number).toFixed(2)}s–${(inp.sceneEndSec as number).toFixed(2)}s (${timingSource}, script-aligned evidence).`));
  } else {
    results.push(failR('L1',
      `Voice line ${voiceStart.toFixed(2)}s–${voiceEnd.toFixed(2)}s does not fit inside scene window ${(inp.sceneStartSec as number).toFixed(2)}s–${(inp.sceneEndSec as number).toFixed(2)}s — the caption/voice straddles a cut.`));
  }

  // L2 — at least one concrete noun in the asset's tags or Eyes' description.
  if (boolCorrupt) {
    results.push(failR('L2', 'Exact-boolean fields are corrupt — L2 cannot pass on a truthy string.'));
  } else if (isTextCard) {
    results.push(passR('L2', 'Text card — no footage to match against the nouns.'));
  } else if (!cleanList(inp.concreteNouns, 20, 80)
    || !cleanList(inp.assetTags, 50, 80)
    || (inp.eyesDescription !== undefined
      && inp.eyesDescription !== ''
      && !cleanStr(inp.eyesDescription, 1000))) {
    results.push(unverified('L2',
      'Concrete nouns, asset tags or Eyes description are corrupt/invisible/sensitive/oversize — L2 unmeasured, withheld rather than echoed.'));
  } else {
    const nouns = inp.concreteNouns as string[];
    const matched = matchNouns(nouns, [
      ...(inp.assetTags as string[]),
      typeof inp.eyesDescription === 'string' ? inp.eyesDescription : '',
    ]);
    if (matched.length > 0) {
      results.push(passR('L2',
        `Matched noun(s) ${matched.map((m) => `"${m}"`).join(', ')} in the footage tags/description (${matched.length}/${nouns.length} nouns).`));
    } else {
      results.push(failR('L2',
        `No concrete noun (${nouns.join(', ') || 'none recorded'}) appears in the footage tags or Eyes description — the picture does not illustrate the line.`));
    }
  }

  // L3 — asset mood compatible with the recipe mood. Missing mood
  // evidence is unverified, never passed-by-absence.
  if (boolCorrupt) {
    results.push(failR('L3', 'Exact-boolean fields are corrupt — L3 cannot pass on a truthy string.'));
  } else if (isTextCard) {
    results.push(passR('L3', 'Text card — no asset mood to check.'));
  } else if (!cleanStr(inp.assetMoodTag, 80)) {
    results.push(unverified('L3',
      'No usable asset mood tag recorded — mood compatibility unmeasured, not passed. Supply the asset mood tag before approval.'));
  } else {
    const tag = inp.assetMoodTag.toLowerCase();
    if (MOOD_TAG_WORDS[mood].some((w) => tag.includes(w))) {
      results.push(passR('L3',
        `Asset mood "${inp.assetMoodTag}" fits recipe mood "${mood}".`));
    } else {
      results.push(failR('L3',
        `Asset mood "${inp.assetMoodTag}" does not fit recipe mood "${mood}".`));
    }
  }

  // L4 — caption style, transition and effect belong to the recipe's allow-lists.
  const l4Issues: string[] = [];
  if (!cleanStr(inp.captionStyle, 60)) {
    l4Issues.push('caption style is missing/corrupt/invisible/sensitive — withheld');
  } else if (!CAPTION_STYLE_MOODS[inp.captionStyle as CaptionAnimationStyleId]?.includes(mood)) {
    l4Issues.push(`caption style "${inp.captionStyle}" is not tagged for mood "${mood}"`);
  }
  if (inp.transitionIn !== undefined) {
    if (!cleanStr(inp.transitionIn, 60)) {
      l4Issues.push('transition is corrupt/invisible/sensitive — withheld');
    } else if (!(recipeEdit.transitionSet as string[]).includes(inp.transitionIn)) {
      l4Issues.push(`transition "${inp.transitionIn}" is not in the recipe's transition set`);
    }
  }
  if (inp.kenBurnsPreset !== undefined) {
    if (!cleanStr(inp.kenBurnsPreset, 60)) {
      l4Issues.push('Ken Burns preset is corrupt/invisible/sensitive — withheld');
    } else if (!(recipeEdit.kenBurns as string[]).includes(inp.kenBurnsPreset)) {
      l4Issues.push(`Ken Burns preset "${inp.kenBurnsPreset}" is not in the recipe's Ken Burns set`);
    }
  }
  results.push(l4Issues.length === 0
    ? passR('L4', 'Caption style, transition and Ken Burns preset all belong to the recipe.')
    : failR('L4', `Recipe mismatch: ${l4Issues.join('; ')}.`));

  // L5 — music inside the recipe's BPM range. Missing BPM is
  // unverified, never passed-by-absence.
  if (!fin(inp.musicBpm) || inp.musicBpm < 20 || inp.musicBpm > 300) {
    results.push(unverified('L5',
      'No usable music BPM measured — music range unmeasured, not passed. Supply the measured BPM before approval.'));
  } else if (inp.musicBpm >= bpmRange[0] && inp.musicBpm <= bpmRange[1]) {
    results.push(passR('L5',
      `Music ${inp.musicBpm} BPM is inside the recipe range ${bpmRange[0]}–${bpmRange[1]} BPM.`));
  } else {
    results.push(failR('L5',
      `Music ${inp.musicBpm} BPM is outside the recipe range ${bpmRange[0]}–${bpmRange[1]} BPM — re-pick the music.`));
  }

  // L6 — asset verified on disk (exact boolean true only).
  if (boolCorrupt) {
    results.push(failR('L6', 'assetVerified/isTextCard must be exact booleans — "yes" never verifies an asset.'));
  } else if (isTextCard) {
    results.push(passR('L6', 'Text card — no file to verify.'));
  } else if (inp.assetVerified === true) {
    results.push(passR('L6', 'Asset verified on disk (exists, non-zero size, decodable).'));
  } else {
    results.push(failR('L6',
      'Asset was not verified on disk — the scene must not be treated as having a real visual.'));
  }

  // T1 — transitions fit inside the scene. Always reported:
  // omitted/corrupt durations are unverified, never absent.
  const tIn = inp.transitionDurationSec;
  const tNext = inp.nextTransitionDurationSec;
  if (!fin(tIn) || tIn < 0 || tIn > 5 || !fin(tNext) || tNext < 0 || tNext > 5) {
    results.push(unverified('T1',
      'Transition durations omitted/corrupt — T1 unmeasured, not absent. Supply both durations (0 when there is no transition) before approval.'));
  } else {
    const needed = tIn + tNext;
    const length = (inp.sceneEndSec as number) - (inp.sceneStartSec as number);
    results.push(length >= needed - 0.001
      ? passR('T1', `Transitions (${needed.toFixed(2)}s) fit inside the ${length.toFixed(2)}s scene.`)
      : failR('T1', `Transitions need ${needed.toFixed(2)}s but the scene lasts ${length.toFixed(2)}s, so they overlap.`));
  }

  // C1 — caption/voice hard rules. Always reported: omitted/corrupt
  // texts are unverified, never absent. Reasons never echo the
  // supplied texts (a digit-bearing line could carry an identifier).
  if (!cleanStr(inp.onScreenCaption, 1000) || !cleanStr(inp.voiceoverLine, 2000)) {
    results.push(unverified('C1',
      'On-screen caption and/or voiceover line omitted/corrupt/invisible/sensitive — C1 unmeasured, not absent. Supply both texts before approval.'));
  } else {
    const issues = checkCaptionVoiceMismatch(inp.onScreenCaption, inp.voiceoverLine);
    results.push(issues.length === 0
      ? passR('C1', 'On-screen text is authored short text (not a copy of the voiceover) and the voiceover has no digits.')
      : failR('C1', issues.map((i) => i.kind === 'digits_in_voiceover'
          ? 'Voiceover contains digits — spoken lines spell numbers out; digits belong on screen only.'
          : 'On-screen text copies the voiceover line — captions are authored short text, never the spoken line read back.').join(' ')));
  }

  return {
    sceneNumber,
    results,
    passed: results.every((r) => r.passed),
  };
}

export function lintRunCoherence(
  sceneInputs: LintSceneInput[]
): CoherenceLintReport {
  // Batch 102: getter-safe — throwing scene getters degrade
  // to the empty-run unmeasured report, never throw echoing.
  try {
    return lintRunCoherenceInner(sceneInputs);
  } catch {
    return lintRunCoherenceInner([]);
  }
}
function lintRunCoherenceInner(
  sceneInputs: LintSceneInput[]
): CoherenceLintReport {
  // Batch 34 source fix: an empty/non-array run previously returned
  // allPassed=true (no failures because nothing was checked), so an
  // empty reel read as coherence-approved. Fail closed: unmeasured.
  if (!Array.isArray(sceneInputs) || sceneInputs.length === 0
    || sceneInputs.length > 100) {
    return {
      scenes: [],
      allPassed: false,
      failedRules: [],
      unverifiedRules: [],
      runIssues: [
        'No scenes supplied (or over the 100-scene bound) — coherence is unmeasured, not passed. Supply the scene inputs before approval.',
      ],
      checkedAt: new Date().toISOString(),
    };
  }
  const scenes = sceneInputs.map((input) => lintSceneCoherence(input));
  const runIssues: string[] = [];
  const seenScenes = new Set<number>();
  for (const scene of scenes) {
    if (scene.sceneNumber < 1 || seenScenes.has(scene.sceneNumber)) {
      runIssues.push(
        `Duplicate or corrupt sceneNumber ${scene.sceneNumber} — scene identity is ambiguous, coherence blocked until renumbered.`);
    }
    seenScenes.add(scene.sceneNumber);
  }
  const failedRules: CoherenceLintReport['failedRules'] = [];
  const unverifiedRules: NonNullable<CoherenceLintReport['unverifiedRules']> = [];
  for (const scene of scenes) {
    for (const r of scene.results) {
      if (!r.passed) {
        failedRules.push({ sceneNumber: scene.sceneNumber, rule: r.rule, reason: r.reason });
        if (r.status === 'unverified') {
          unverifiedRules.push({ sceneNumber: scene.sceneNumber, rule: r.rule, reason: r.reason });
        }
      }
    }
  }
  return {
    scenes,
    allPassed: failedRules.length === 0 && runIssues.length === 0,
    failedRules,
    unverifiedRules,
    ...(runIssues.length ? { runIssues } : {}),
    checkedAt: new Date().toISOString(),
  };
}

/**
 * Batch 18A plain UI copy for lint results. L1 'unverified' is not
 * a proven defect and must not read like one — but it still blocks
 * approval, and the copy says both halves plainly: what could not
 * be checked, why, and that the draft is not being shown as
 * checked. Other rules keep their measured reason.
 */
export function plainCoherenceReason(result: CoherenceLintResult): string {
  // Batch 102: getter-safe — a throwing result getter reads
  // corrupt generic, never throws echoing.
  try {
    return plainCoherenceReasonInner(result);
  } catch {
    return plainCoherenceReasonInner(null as never);
  }
}
function plainCoherenceReasonInner(result: CoherenceLintResult): string {
  if (!isRec(result) || !cleanStr(result.reason, 1000)) {
    return 'This check result is missing or corrupt, so the draft stays blocked until it is re-checked. It is not being shown as checked.';
  }
  if (result.rule === 'L1' && result.status === 'unverified') {
    return 'We could not check that the voice lines up with the pictures. The timing we have is estimated from the total length, not measured from the speech itself, so this draft stays blocked until measured speech timing exists. It is not being shown as checked.';
  }
  if (result.rule === 'L1' && !result.passed) {
    return `The voice does not line up with the pictures on this scene. ${result.reason}`;
  }
  return result.reason;
}

/** One plain sentence summarising a lint report for approval UI. */
export function plainCoherenceSummary(
  report: CoherenceLintReport | null | undefined,
): string {
  // Batch 102: getter-safe — a throwing report getter reads
  // not-run generic, never throws echoing.
  try {
    return plainCoherenceSummaryInner(report);
  } catch {
    return plainCoherenceSummaryInner(null);
  }
}
function plainCoherenceSummaryInner(
  report: CoherenceLintReport | null | undefined,
): string {
  if (!isRec(report)) {
    return 'The caption-and-picture check has not run on this draft yet, so it cannot be approved as checked.';
  }
  // Recomputed, never the stored flag: a forged allPassed:true
  // report does not read as passed here either.
  if (!lintBlocksApproval(report as CoherenceLintReport)) {
    return 'Caption-and-picture check passed.';
  }
  const runIssues = Array.isArray(report.runIssues)
    ? report.runIssues.filter((r): r is string => cleanStr(r, 1000)) : [];
  if (runIssues.length) {
    return `Caption-and-picture check could not run: ${runIssues.join(' ')} This draft stays blocked until that is fixed; it is not being shown as ready.`;
  }
  const validEntry = (f: unknown): f is { sceneNumber: number; rule: string } =>
    isRec(f) && Number.isInteger(f.sceneNumber)
    && (f.sceneNumber as number) >= 1
    && RULE_IDS.includes(f.rule as CoherenceLintRuleId);
  const unverified = (Array.isArray(report.unverifiedRules)
    ? report.unverifiedRules : []).filter(validEntry);
  const failed = (Array.isArray(report.failedRules)
    ? report.failedRules : []).filter(validEntry);
  const measuredFailures = failed.filter(
    (f) => !unverified.some((u) => u.sceneNumber === f.sceneNumber && u.rule === f.rule),
  );
  const parts: string[] = [];
  if (measuredFailures.length) {
    parts.push(
      `Caption-and-picture check failed on ${measuredFailures.map((f) => `scene ${f.sceneNumber}`).join(', ')}.`,
    );
  }
  if (unverified.length) {
    parts.push(
      `We could not check voice timing against the pictures on ${unverified.map((u) => `scene ${u.sceneNumber}`).join(', ')} because the timing is estimated, not measured from the speech.`,
    );
  }
  if (!measuredFailures.length && !unverified.length) {
    parts.push('Caption-and-picture check record is inconsistent or corrupt, so it cannot be trusted as checked.');
  }
  parts.push('This draft stays blocked until that is fixed; it is not being shown as ready.');
  return parts.join(' ');
}

/**
 * A run with any lint failure must not pass as ready. The approval gate
 * (canApproveReel) uses this; the run view shows the failing rules in plain text.
 */
export function lintBlocksApproval(report: CoherenceLintReport | undefined | null): boolean {
  // Batch 102: getter-safe — a throwing report getter blocks
  // approval, never throws echoing.
  try {
    return lintBlocksApprovalInner(report);
  } catch {
    return true;
  }
}
function lintBlocksApprovalInner(report: CoherenceLintReport | undefined | null): boolean {
  // Fail closed, matching canApproveReel: no report = unchecked, not
  // passed. The verdict is RECOMPUTED from scene rule results — the
  // stored allPassed/scene passed/failedRules flags are never
  // trusted, so a forged {allPassed:true, scenes:[], failedRules:[L6]}
  // or allPassed:"yes" report blocks approval.
  if (!isRec(report)) return true;
  // Batch 102: checkedAt must be a sane clock stamp — a forged
  // report with a year-2999 (or pre-2020) checkedAt previously
  // read as not blocking approval. Parseable is not plausible.
  const checkedAtMs = typeof report.checkedAt === 'string'
    ? Date.parse(report.checkedAt) : Number.NaN;
  if (typeof report.allPassed !== 'boolean'
    || !Array.isArray(report.scenes) || report.scenes.length === 0
    || report.scenes.length > 100
    || !Array.isArray(report.failedRules) || report.failedRules.length > 800
    || !Number.isFinite(checkedAtMs)
    || checkedAtMs < Date.UTC(2020, 0, 1)
    || checkedAtMs > Date.now() + 24 * 60 * 60 * 1000) return true;
  if (report.runIssues !== undefined
    && (!Array.isArray(report.runIssues) || report.runIssues.length > 100
      || report.runIssues.some((r) => !cleanStr(r, 1000)))) return true;
  const runIssues = (report.runIssues as string[] | undefined) ?? [];
  const seenScenes = new Set<number>();
  const computed: string[] = [];
  const computedUnverified: string[] = [];
  for (const sc of report.scenes as unknown[]) {
    if (!isRec(sc) || !Number.isInteger(sc.sceneNumber)
      || (sc.sceneNumber as number) < 1
      || seenScenes.has(sc.sceneNumber as number)
      || typeof sc.passed !== 'boolean'
      || !Array.isArray(sc.results) || sc.results.length === 0
      || sc.results.length > RULE_IDS.length) return true;
    seenScenes.add(sc.sceneNumber as number);
    const seenRules = new Set<string>();
    let scenePassed = true;
    for (const r of sc.results as unknown[]) {
      if (!isRec(r) || !RULE_IDS.includes(r.rule as CoherenceLintRuleId)
        || seenRules.has(r.rule as string)
        || typeof r.passed !== 'boolean' || !cleanStr(r.reason, 1000)
        || (r.status !== undefined
          && !['pass', 'fail', 'unverified'].includes(r.status as string))
        || (r.status === 'pass') !== (r.passed === true)
          && r.status !== undefined) return true;
      seenRules.add(r.rule as string);
      if (!r.passed) {
        scenePassed = false;
        computed.push(`${sc.sceneNumber}:${r.rule}`);
        if (r.status === 'unverified') {
          computedUnverified.push(`${sc.sceneNumber}:${r.rule}`);
        }
      }
    }
    if (sc.passed !== scenePassed) return true;
  }
  const declared = (report.failedRules as unknown[]).map((f) =>
    isRec(f) && Number.isInteger(f.sceneNumber)
      && RULE_IDS.includes(f.rule as CoherenceLintRuleId)
      && cleanStr(f.reason, 1000)
      ? `${f.sceneNumber}:${f.rule}` : 'corrupt');
  if (declared.length !== computed.length
    || declared.some((d) => !computed.includes(d))) return true;
  if (report.unverifiedRules !== undefined) {
    if (!Array.isArray(report.unverifiedRules)) return true;
    const declaredUnverified = (report.unverifiedRules as unknown[]).map((f) =>
      isRec(f) && Number.isInteger(f.sceneNumber)
        && RULE_IDS.includes(f.rule as CoherenceLintRuleId)
        && cleanStr(f.reason, 1000)
        ? `${f.sceneNumber}:${f.rule}` : 'corrupt');
    if (declaredUnverified.length !== computedUnverified.length
      || declaredUnverified.some((d) => !computedUnverified.includes(d))) {
      return true;
    }
  }
  if (report.allPassed !== (computed.length === 0 && runIssues.length === 0)) {
    return true;
  }
  return computed.length > 0 || runIssues.length > 0;
}
