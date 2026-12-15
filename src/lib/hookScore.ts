import type {
  ClipEyesAndEarsReport,
  HookScore,
  HookScoreReason,
  ReelScene,
  RetentionPointRead,
  RetentionRead,
  ThumbnailOption,
} from '../types/studio';
import { hasUnsafeClaimText } from './proofCard';
import {
  ownerClaimLabelUnsafe, ownerDigitPhoneHit,
} from './ownerTextFold';

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'that',
  'with',
  'this',
  'are',
  'was',
  'were',
  'you',
  'your',
  'from',
  'into',
  'have',
  'just',
  'about',
  'not',
  'but',
  'its',
  'who',
  'what',
  'when',
  'why',
  'how',
]);

const GENERIC_SLOP_OPENERS = [
  'hey guys welcome back',
  'welcome back to my',
  'in todays video',
  "in today's video",
  'follow for more',
  'watch until the end',
  'wait till the end',
  'subscribe for more',
  'unlock your potential',
];

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

const INVISIBLE_RE =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}]/gu;
const INVISIBLE_TEST_RE =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}]/u;
const PLACEHOLDER_RE = /\[.*\]|placeholder|lorem|todo/i;

// Non-ASCII decimal digits normalise to ASCII so a Devanagari hook
// figure is the same figure as its ASCII rendering on screen.
const DIGIT_RANGES = [
  0x0660, 0x06f0, 0x07c0, 0x0966, 0x09e6, 0x0a66, 0x0ae6, 0x0b66, 0x0be6,
  0x0c66, 0x0ce6, 0x0d66, 0x0de6, 0x0e50, 0x0ed0, 0x0f20, 0x1040, 0x1090,
  0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90, 0x1b50, 0x1bb0, 0x1c40,
  0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0, 0xa9f0, 0xaa50, 0xabf0, 0xff10,
];
const DIGIT_MAP: Record<string, string> = {};
for (const base of DIGIT_RANGES) {
  for (let d = 0; d <= 9; d++) {
    DIGIT_MAP[String.fromCodePoint(base + d)] = String(d);
  }
}
'⁰¹²³⁴⁵⁶⁷⁸⁹'.split('').forEach((ch, i) => { DIGIT_MAP[ch] = String(i); });
'₀₁₂₃₄₅₆₇₈₉'.split('').forEach((ch, i) => { DIGIT_MAP[ch] = String(i); });
const normalizeDigits = (s: string): string =>
  s.replace(/./gu, (ch) => DIGIT_MAP[ch] ?? ch);

/**
 * Sensitive identifier patterns (email, phone-length digit runs in any
 * digit script, credential keywords). Hook/caption/voice text carrying
 * one blocks scoring and is never echoed in summaries or evidence.
 */
export function hookTextSensitive(text: unknown): boolean {
  if (typeof text !== 'string') return false;
  // Batch 103 (batch102 hunt #4): the owner-fold delta — secret/
  // token label+code incl. squashed/leet, guaranteeing, cl34red,
  // disregard/forget/override injection, spelled phone — plus
  // digit-script phone. Such hook/caption/voice text scores
  // unmeasured at 0, truncates to no overlay and yields no
  // thumbnail blueprint. Bare noun prose ("secret ingredient",
  // "queue token counter", "cleared the desk") stays clean.
  if (ownerClaimLabelUnsafe(text) || ownerDigitPhoneHit(text)) {
    return true;
  }
  return (
    /[\w.+-]+@[\w-]+\.[\w.]+/.test(text) ||
    (normalizeDigits(text).match(/\d[\d -]{7,}\d/g) ?? []).some(
      (run) => run.replace(/\D/g, '').length >= 9,
    ) ||
    /\b(otp|cvv|password|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text)
  );
}

const unsafeHookText = (
  text: unknown,
  max: number,
  placeholder = true,
): boolean =>
  typeof text === 'string' &&
  text.length > 0 &&
  (text.length > max ||
    INVISIBLE_TEST_RE.test(text) ||
    (placeholder && PLACEHOLDER_RE.test(text)) ||
    hookTextSensitive(text) ||
    // Batch 60 (batch59 follow-up): a guarantee/injection/
    // clearance hook previously scored and echoed verbatim in
    // evidence (only the thumbnail overlay withheld it). Claim
    // prose is unsafe hook/caption/voice/frame text everywhere
    // this screen runs — computeHookScore, overlap, thumbnail
    // blueprint, retention, forged-score consistency.
    // Batch 103: owner-fold delta belted directly too, so the
    // screen holds even if the proofCard belt ever narrows.
    hasUnsafeClaimText(text) ||
    ownerClaimLabelUnsafe(text));

/** Digit figures (sign and % kept, commas stripped, scripts folded). */
function hookFigures(text: string): string[] {
  const normalized = normalizeDigits(text).replace(/\u2212/g, '-');
  return [...normalized.matchAll(/(?<![\p{L}\p{N}])-?\d[\d,]*(?:\.\d+)?%?/gu)].map(
    (m) => m[0].replace(/,/g, ''),
  );
}

/**
 * Batch 34: Unicode-aware normalisation. The ASCII-only tokeniser
 * stripped Hindi/Odia hooks entirely and reported a verbatim hook
 * "absent". Letters/marks/numbers in any script now tokenise;
 * invisible/bidi characters are stripped on both sides so token
 * matching cannot be laundered with them. Latin diacritics fold
 * (café = cafe); Devanagari vowel signs (marks) are preserved.
 */
function normalizeText(text: unknown): string {
  if (typeof text !== 'string') return '';
  return normalizeDigits(text)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(INVISIBLE_RE, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** One-line, quote-safe rendering of caller text inside evidence. */
function evidenceQuote(text: unknown, max = 96): string {
  // Sensitive/invisible/placeholder text is never echoed raw.
  if (unsafeHookText(text, 100000)) return '[withheld]';
  const clean = (typeof text === 'string' ? text : '')
    .replace(INVISIBLE_RE, '')
    .replace(/[\r\n"]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return clean.length > max ? `${clean.slice(0, max)}...` : clean;
}

const NEGATORS = new Set([
  'never', 'not', 'no', 'dont', 'cant', 'wont', 'isnt', 'arent', 'didnt',
  'doesnt', 'stop', 'avoid', 'without', 'nahi', 'mat',
  'नहीं', 'मत', 'ना', 'ନାହିଁ', 'ନୁହେଁ',
]);

/**
 * Batch 34: "Never buy this index fund" vs screen "Buy this index
 * fund" scored 9.0 / hook-appears on token overlap — the opposite
 * claim earned full hook credit. Negation must agree between the
 * hook and the first-3s text for any hook-presence credit.
 */
export function hookNegationMismatch(hook: string, first3Text: string): boolean {
  const hookNeg = normalizeText(hook).split(/\s+/).some((w) => NEGATORS.has(w));
  const textNeg = normalizeText(first3Text).split(/\s+/).some((w) => NEGATORS.has(w));
  return hookNeg !== textNeg;
}

type EyesFrame = ClipEyesAndEarsReport['frames'][number];
type EyesTranscriptLine = ClipEyesAndEarsReport['transcriptLines'][number];

/**
 * Batch 34: frame evidence must be measured — finite timestamp
 * inside the reel, a named vision model, a 0..10 thumbnail score.
 * Legacy credited a frame at -99s from an unnamed model and printed
 * "sampled frame confirms: invented", and "999/10" clarity claims.
 */
export function isUsableFrameEvidence(frame: unknown, totalDurationSec: number): frame is EyesFrame {
  // Batch 103: getter-safe, fail closed.
  try {
    return isUsableFrameEvidenceInner(frame, totalDurationSec);
  } catch {
    return false;
  }
}
function isUsableFrameEvidenceInner(frame: unknown, totalDurationSec: number): frame is EyesFrame {
  if (!frame || typeof frame !== 'object') return false;
  if (!Number.isFinite(totalDurationSec) || totalDurationSec <= 0) return false;
  const f = frame as Partial<EyesFrame>;
  return (
    typeof f.timestampSec === 'number' &&
    Number.isFinite(f.timestampSec) &&
    f.timestampSec >= 0 &&
    f.timestampSec <= totalDurationSec &&
    typeof f.visionModel === 'string' &&
    f.visionModel.trim().length > 0 &&
    f.visionModel.trim().toLowerCase() !== 'unavailable' &&
    !unsafeHookText(f.visionModel, 200, false) &&
    typeof f.thumbnailScore === 'number' &&
    Number.isFinite(f.thumbnailScore) &&
    f.thumbnailScore >= 0 &&
    f.thumbnailScore <= 10
  );
}

/** Transcript evidence: finite ordered window inside the reel. */
export function isUsableTranscriptLine(
  line: unknown,
  totalDurationSec: number
): line is EyesTranscriptLine {
  // Batch 103: getter-safe, fail closed. Screened transcript
  // text is never usable evidence.
  try {
    return isUsableTranscriptLineInner(line, totalDurationSec)
      && !unsafeHookText((line as Partial<EyesTranscriptLine>).text, 500);
  } catch {
    return false;
  }
}
function isUsableTranscriptLineInner(
  line: unknown,
  totalDurationSec: number
): line is EyesTranscriptLine {
  if (!line || typeof line !== 'object') return false;
  if (!Number.isFinite(totalDurationSec) || totalDurationSec <= 0) return false;
  const l = line as Partial<EyesTranscriptLine>;
  return (
    typeof l.text === 'string' &&
    l.text.trim().length > 0 &&
    typeof l.startSec === 'number' &&
    Number.isFinite(l.startSec) &&
    typeof l.endSec === 'number' &&
    Number.isFinite(l.endSec) &&
    l.startSec >= 0 &&
    l.endSec > l.startSec &&
    l.endSec <= totalDurationSec + 0.5
  );
}

function extractSignificantTokens(text: string): string[] {
  const tokens = normalizeText(text)
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
  return Array.from(new Set(tokens));
}

function countWords(text: unknown): number {
  return typeof text === 'string' ? text.trim().split(/\s+/).filter(Boolean).length : 0;
}

const sceneText = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

/**
 * Seconds of the first-3s window covered by the scene(s) whose
 * caption/voiceover actually carries hook terms. A hook-bearing
 * scene starting at 2.99s overlaps by 0.01s and must not earn full
 * first-3s credit (batch 33 guard, now measured at source).
 */
export function first3HookOverlapSec(hook: string, scenes: ReelScene[]): number {
  // Batch 103: getter-safe, fail closed to no overlap credit.
  try {
    return first3HookOverlapSecInner(hook, scenes);
  } catch {
    return 0;
  }
}
function first3HookOverlapSecInner(hook: string, scenes: ReelScene[]): number {
  if (typeof hook !== 'string' || unsafeHookText(hook, 300)) return 0;
  const hookWords = new Set(normalizeText(hook).split(/\s+/).filter(Boolean));
  if (
    hookWords.size === 0 ||
    !Array.isArray(scenes) ||
    scenes.length > 30 ||
    corruptDurationScenes(scenes).length > 0
  ) {
    return 0;
  }
  let cursor = 0;
  let best = 0;
  for (const scene of scenes) {
    const start = cursor;
    cursor += scene.durationSec;
    const overlap = Math.max(0, Math.min(cursor, 3) - start);
    if (overlap <= 0) continue;
    if (
      unsafeHookText(scene?.onScreenCaption, 500) ||
      unsafeHookText(scene?.voiceoverLine, 500)
    ) {
      continue;
    }
    // Distinct hook terms only: "rent rent" is one hook term, not two
    // hits earning full first-3s overlap.
    const hits = new Set(
      normalizeText(`${sceneText(scene.onScreenCaption)} ${sceneText(scene.voiceoverLine)}`)
        .split(/\s+/)
        .filter((w) => hookWords.has(w)),
    ).size;
    if (hits >= 2) best = Math.max(best, overlap);
  }
  return best;
}

/**
 * Batch 28 (defect 4): scene durations must be finite and positive
 * before any hook/retention/thumbnail timing maths runs. NaN/Infinity/
 * negative/zero durations previously scored as if measured (a -5s
 * scene 1 earned top pacing points and a "tight opening" retention
 * read). Corrupt timing reads unmeasured and fails closed instead.
 */
function corruptDurationScenes(scenes: ReelScene[]): ReelScene[] {
  if (!Array.isArray(scenes)) return [null as unknown as ReelScene];
  // Bounded: over 30 scenes or a scene over 60s is unmeasured timing,
  // not a reel this scorer silently walks.
  if (scenes.length > 30) return scenes.slice(30);
  return scenes.filter(
    (s) =>
      !s || typeof s !== 'object' ||
      typeof s.durationSec !== 'number' ||
      !Number.isFinite(s.durationSec) ||
      s.durationSec <= 0 ||
      s.durationSec > 60,
  );
}

function corruptDurationNote(scenes: ReelScene[]): string {
  // Batch 103: generic — corrupt scene values never echo.
  const bad = corruptDurationScenes(scenes);
  return bad
    .map((s) => {
      let n: unknown;
      try { n = s?.sceneNumber; } catch { n = undefined; }
      return `Scene ${Number.isInteger(n) ? n : '?'} duration is not finite and positive`;
    })
    .join('; ');
}

/**
 * Truncates the reel's hook line into a plain, readable thumbnail caption overlay (max ~6 words).
 * A corrupt maxWords (NaN/Infinity/<=0) falls back to the default 6 —
 * previously NaN silently erased the caption and -2 kept one word.
 */
export function truncateHookCaptionOverlay(hookText: string, maxWords = 6): string {
  // A sensitive/invisible/placeholder hook never becomes an overlay.
  // Batch 59 (batch58 hunt #7): guarantee/injection/clearance hooks
  // truncated into the overlay verbatim — withheld like sensitive.
  if (unsafeHookText(hookText, 300) || hasUnsafeClaimText(hookText)) return '';
  const limit =
    typeof maxWords === 'number' && Number.isFinite(maxWords) && maxWords >= 1
      ? Math.floor(maxWords)
      : 6;
  const words = (typeof hookText === 'string' ? hookText : '')
    .replace(INVISIBLE_RE, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return '';
  if (words.length <= limit) return words.join(' ');
  return words
    .slice(0, limit)
    .join(' ')
    .replace(/[,:;\-]+$/, '');
}

/**
 * Computes a deterministic 0-10 score for the first 3 seconds of a reel
 * strictly from actual hook text, scenes, transcript/voiceover lines, and sampled frames.
 * Separate from Stranger Critique's 2-second LLM score.
 */
export type ComputeHookScoreInput = {
  hook: string;
  scenes: ReelScene[];
  audioWavBase64?: string;
  eyesAndEars?: ClipEyesAndEarsReport;
};
export function computeHookScore(input: ComputeHookScoreInput): HookScore {
  // Batch 103: getter-safe — a throwing hook/scene/frame getter
  // scores unmeasured at 0 generic, never throws echoing and
  // never a plausible measured score.
  try {
    return computeHookScoreInner(input);
  } catch {
    const note = 'Unmeasured — hook score input corrupt (unmeasured). No hook points are earned from corrupt input.';
    const unmeasured = (
      factor: HookScoreReason['factor'],
      label: string,
      maxPoints: number,
    ): HookScoreReason => ({ factor, label, points: 0, maxPoints, evidence: note });
    return {
      score: 0,
      maxScore: 10,
      first3SecWindowSec: 3,
      hookAppearsInFirst3Sec: false,
      transcriptAvailable: false,
      screenSummary: 'Unmeasured — corrupt hook score input.',
      audioSummary: 'Unmeasured — corrupt hook score input.',
      pacingSummary: note,
      reasons: [
        unmeasured('on_screen', 'On screen (0–3s)', 2.5),
        unmeasured('spoken_audio', 'What is said (0–3s)', 2.5),
        unmeasured('hook_in_first_3s', 'Hook in first 3s', 3.0),
        unmeasured('pacing', 'Opening pacing', 2.0),
      ],
    };
  }
}
function computeHookScoreInner(input: ComputeHookScoreInput): HookScore {
  const unmeasuredScore = (note: string, summary: string): HookScore => {
    const unmeasured = (
      factor: HookScoreReason['factor'],
      label: string,
      maxPoints: number,
    ): HookScoreReason => ({ factor, label, points: 0, maxPoints, evidence: note });
    return {
      score: 0,
      maxScore: 10,
      first3SecWindowSec: 3,
      hookAppearsInFirst3Sec: false,
      transcriptAvailable: false,
      screenSummary: summary,
      audioSummary: summary,
      pacingSummary: note,
      reasons: [
        unmeasured('on_screen', 'On screen (0–3s)', 2.5),
        unmeasured('spoken_audio', 'What is said (0–3s)', 2.5),
        unmeasured('hook_in_first_3s', 'Hook in first 3s', 3.0),
        unmeasured('pacing', 'Opening pacing', 2.0),
      ],
    };
  };
  // Null/corrupt input degrades to an unmeasured score, never throws.
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return unmeasuredScore(
      'Unmeasured — hook score input missing/corrupt. No hook points are earned from unmeasured input.',
      'Unmeasured — corrupt hook score input.',
    );
  }
  const hook = typeof input.hook === 'string' ? input.hook.trim() : '';
  const scenes = Array.isArray(input.scenes) ? input.scenes : [];
  const eyesAndEars =
    input.eyesAndEars && typeof input.eyesAndEars === 'object'
      ? input.eyesAndEars
      : undefined;
  if (input.scenes !== undefined && !Array.isArray(input.scenes)) {
    return unmeasuredScore(
      'Unmeasured — scenes missing/corrupt. No hook points are earned from unmeasured timing.',
      'Unmeasured — corrupt scene timing.',
    );
  }

  // Fail closed on corrupt timing: score 0 with every factor unmeasured,
  // never a plausible mid-range score computed from NaN/Infinity/-5s.
  if (corruptDurationScenes(scenes).length > 0) {
    const note = `Unmeasured — corrupt scene timing (${corruptDurationNote(scenes)}). Fix the scene durations and re-score; no hook points are earned from unmeasured timing.`;
    return unmeasuredScore(note, 'Unmeasured — corrupt scene timing.');
  }

  // Sensitive/invisible/placeholder/oversize hook, caption or voice
  // text blocks scoring outright (a phone number previously scored
  // 9.7 and rode the summaries raw). Visual/sound metadata is checked
  // for sensitive/invisible content because evidence quotes it.
  const unsafeSceneText = scenes.some(
    (s) =>
      unsafeHookText(s?.onScreenCaption, 500) ||
      unsafeHookText(s?.voiceoverLine, 500) ||
      unsafeHookText(s?.visualDescription, 500, false) ||
      unsafeHookText(s?.soundCue, 500, false) ||
      (s?.onScreenCaption !== undefined && typeof s.onScreenCaption !== 'string') ||
      (s?.voiceoverLine !== undefined && typeof s.voiceoverLine !== 'string'),
  );
  if (unsafeHookText(hook, 300) || unsafeSceneText) {
    return unmeasuredScore(
      'Unmeasured — hook/caption/voice text is sensitive, guarantee/injection/clearance prose, invisible/bidi, placeholder, or oversize; withheld without echo. Redact it and re-score; no hook points are earned from withheld text.',
      'Unmeasured — sensitive/claim hook text withheld.',
    );
  }

  // Actual durations — legacy clamped sub-0.5s scenes to 0.5s,
  // shifting every later scene in the first-3s window.
  let cursor = 0;
  const timedScenes = scenes.map((scene) => {
    const startSec = cursor;
    const endSec = cursor + scene.durationSec;
    cursor = endSec;
    return { scene, startSec, endSec };
  });
  const totalDurationSec = cursor;

  // A scene only earns first-3s caption/spoken credit with at least
  // 0.5s inside the window — a caption starting at 2.99s is not a
  // first-3s hook, however exact its text.
  const first3Scenes = timedScenes.filter(
    (item) => Math.min(item.endSec, 3) - item.startSec >= 0.5
  );
  const firstScene = timedScenes[0];

  const screenLines = first3Scenes.map((item) => sceneText(item.scene.onScreenCaption)).filter(Boolean);
  const visualDescriptions = first3Scenes
    .map((item) => sceneText(item.scene.visualDescription))
    .filter(Boolean);

  // Bounded evidence: oversize frame/transcript lists earn no credit
  // (never walked unbounded), and sensitive/invisible frame or
  // transcript text is excluded, never quoted or credited.
  const framesRaw = Array.isArray(eyesAndEars?.frames) ? eyesAndEars.frames : [];
  const transcriptRaw = Array.isArray(eyesAndEars?.transcriptLines)
    ? eyesAndEars.transcriptLines
    : [];
  const eyesOversize = framesRaw.length > 100 || transcriptRaw.length > 200;
  const realFramesFirst3 = (framesRaw.length <= 100 ? framesRaw : []).filter(
    (f) =>
      isUsableFrameEvidence(f, totalDurationSec) &&
      f.timestampSec <= 3 &&
      !unsafeHookText(f.onScreenText, 500) &&
      !unsafeHookText(f.action, 500, false),
  );

  const observedFrameTexts = realFramesFirst3
    .map((f) => `${sceneText(f.onScreenText)} ${sceneText(f.action)}`.trim())
    .filter((t) => t.length > 0 && !t.toLowerCase().includes('unavailable'));

  const transcriptLinesFirst3 = (
    transcriptRaw.length <= 200 ? transcriptRaw : []
  ).filter(
    (ln) =>
      isUsableTranscriptLine(ln, totalDurationSec) &&
      ln.startSec < 3 &&
      !unsafeHookText(ln.text, 500),
  );
  const sceneVoiceLinesFirst3 = first3Scenes
    .map((item) => sceneText(item.scene.voiceoverLine))
    .filter(Boolean);

  const spokenTexts =
    transcriptLinesFirst3.length > 0
      ? transcriptLinesFirst3.map((ln) => ln.text.trim())
      : sceneVoiceLinesFirst3;
  const transcriptAvailable = spokenTexts.length > 0;

  const combinedScreenText = screenLines.join(' ');
  const combinedSpokenText = spokenTexts.join(' ');
  const combinedFirst3Raw = [combinedScreenText, combinedSpokenText, observedFrameTexts.join(' ')]
    .filter(Boolean)
    .join(' ');
  const normalizedCombined = normalizeText(combinedFirst3Raw);
  const normalizedHook = normalizeText(hook);
  const hookTokens = extractSignificantTokens(hook);
  const matchedTokens = hookTokens.filter((tok) =>
    normalizedCombined.split(/\s+/).includes(tok)
  );
  const overlapRatio = hookTokens.length > 0 ? matchedTokens.length / hookTokens.length : 0;
  const exactHookContained =
    normalizedHook.length >= 4 && normalizedCombined.includes(normalizedHook);
  // Opposite claim in the window is not the hook appearing, however
  // many content tokens overlap.
  const negationFlip =
    matchedTokens.length > 0 && !exactHookContained && hookNegationMismatch(hook, combinedFirst3Raw);
  // The hook figure itself must appear in first-3s caption/voice/
  // frame-on-screen/transcript text: "stall rent 5000" over "stall
  // rent 9999" is 4/5 token overlap but the stake figure never
  // appears, so it earns no hook-appears or full presence credit.
  const first3FigureText = [
    combinedScreenText,
    sceneVoiceLinesFirst3.join(' '),
    transcriptLinesFirst3.map((ln) => ln.text).join(' '),
    realFramesFirst3.map((f) => sceneText(f.onScreenText)).join(' '),
  ].join(' ');
  const shownFigures = hookFigures(first3FigureText);
  const missingFigures = hookFigures(hook).filter(
    (f) => !shownFigures.includes(f),
  );
  const figureMissing = missingFigures.length > 0;
  const hookAppearsInFirst3Sec =
    !negationFlip &&
    !figureMissing &&
    hookTokens.length > 0 &&
    (exactHookContained || overlapRatio >= 0.45 || matchedTokens.length >= Math.min(2, hookTokens.length));

  // 1. On screen in first 3s (0 - 2.5)
  let onScreenPoints = 0;
  let onScreenEvidence = '';
  if (first3Scenes.length === 0 || !combinedScreenText) {
    onScreenPoints = 0;
    onScreenEvidence =
      'No on-screen caption found in the first 3 seconds (muted viewers have nothing to read).';
  } else {
    const captionWords = countWords(combinedScreenText);
    // Specific detail must be visible to the viewer: a number on screen or
    // a real sampled frame. A long visual *description* (metadata the
    // viewer never sees) no longer earns the bonus.
    const hasSpecificDetail =
      /[\d₹%]/.test(combinedScreenText) || realFramesFirst3.length > 0;
    const isSlop = GENERIC_SLOP_OPENERS.some((phrase) =>
      normalizeText(combinedScreenText).includes(phrase)
    );

    if (negationFlip) {
      onScreenPoints = 0.6;
      onScreenEvidence = `On-screen caption ("${evidenceQuote(combinedScreenText, 72)}") asserts the opposite of the hook (negation mismatch) — no hook credit for a flipped claim.`;
    } else if (isSlop) {
      onScreenPoints = 0.6;
      onScreenEvidence = `On-screen caption ("${evidenceQuote(combinedScreenText, 72)}") uses a generic filler opener.`;
    } else {
      let pts = captionWords >= 3 && captionWords <= 11 ? 1.8 : captionWords <= 16 ? 1.3 : 0.8;
      if (hasSpecificDetail) pts += 0.7;
      onScreenPoints = Math.min(2.5, round1(pts));
      onScreenEvidence = `Screen shows "${evidenceQuote(combinedScreenText)}" (${captionWords} words)${
        realFramesFirst3.length > 0
          ? `; sampled frame confirms: ${evidenceQuote(realFramesFirst3[0].action, 80)}`
          : visualDescriptions[0]
          ? `; shot: ${evidenceQuote(visualDescriptions[0], 80)}`
          : ''
      }.`;
    }
  }

  // 2. Spoken audio / transcript in first 3s (0 - 2.5)
  let audioPoints = 0;
  let audioEvidence = '';
  if (!transcriptAvailable) {
    audioPoints = 0;
    audioEvidence =
      'Empty transcript in first 3 seconds — no spoken dialogue or voiceover transcript detected.';
  } else {
    const spokenWords = countWords(combinedSpokenText);
    const isSlopSpoken = GENERIC_SLOP_OPENERS.some((phrase) =>
      normalizeText(combinedSpokenText).includes(phrase)
    );
    if (negationFlip) {
      audioPoints = 0.6;
      audioEvidence = `Spoken line ("${evidenceQuote(combinedSpokenText, 72)}") asserts the opposite of the hook (negation mismatch) — no hook credit for a flipped claim.`;
    } else if (isSlopSpoken) {
      audioPoints = 0.6;
      audioEvidence = `Spoken line ("${evidenceQuote(combinedSpokenText, 72)}") starts with a generic cliché.`;
    } else if (spokenWords < 3) {
      audioPoints = 1.2;
      audioEvidence = `Short spoken opening ("${evidenceQuote(combinedSpokenText)}", ${spokenWords} words).`;
    } else if (spokenWords <= 9) {
      // Realistic speech: ~2.4 words/sec planning rate => ~7 words in 3s.
      // 24 words in 3s (8 wps) is not speakable and no longer earns full points.
      audioPoints = 2.5;
      audioEvidence = `Spoken in first 3s (${
        transcriptLinesFirst3.length > 0 ? 'STT transcript' : 'script voiceover'
      }): "${evidenceQuote(combinedSpokenText)}".`;
    } else if (spokenWords <= 14) {
      audioPoints = 1.7;
      audioEvidence = `Spoken opening is dense (${spokenWords} words in the first 3s, ~${(spokenWords / 3).toFixed(1)} words/sec) — may feel rushed: "${evidenceQuote(combinedSpokenText, 72)}".`;
    } else {
      audioPoints = 1.0;
      audioEvidence = `Spoken opening is far too dense (${spokenWords} words in the first 3s, ~${(spokenWords / 3).toFixed(1)} words/sec — not speakable at a natural pace): "${evidenceQuote(combinedSpokenText, 72)}".`;
    }
  }

  // 3. Hook line presence in first 3s (0 - 3.0)
  let hookPresencePoints = 0;
  let hookPresenceEvidence = '';
  if (!hook) {
    hookPresencePoints = 0;
    hookPresenceEvidence = 'No hook line set on this run.';
  } else if (negationFlip) {
    hookPresencePoints = 0;
    hookPresenceEvidence = `Negation mismatch: hook "${evidenceQuote(hook)}" and the first-3s screen/spoken text disagree on negation — the opposite claim is not the hook appearing.`;
  } else if (figureMissing) {
    hookPresencePoints = matchedTokens.length > 0 ? 1.0 : 0;
    hookPresenceEvidence = `Hook figure(s) ${missingFigures.join(', ')} absent from first-3s caption/voice/frame text — token overlap (${matchedTokens.length}/${hookTokens.length} key terms) never earns figure credit; the hook stake does not appear.`;
  } else if (exactHookContained || overlapRatio >= 0.6) {
    hookPresencePoints = 3.0;
    hookPresenceEvidence = `Hook line "${evidenceQuote(hook)}" appears directly in the first 3 seconds (${matchedTokens.length}/${hookTokens.length} key terms matched).`;
  } else if (hookAppearsInFirst3Sec) {
    hookPresencePoints = 2.2;
    hookPresenceEvidence = `Hook intent appears in the first 3 seconds (${matchedTokens.join(', ')}; ${matchedTokens.length}/${hookTokens.length} hook words matched).`;
  } else if (matchedTokens.length > 0) {
    hookPresencePoints = 1.0;
    hookPresenceEvidence = `Only partial keyword overlap (${matchedTokens.join(', ')}) with hook "${evidenceQuote(hook)}" in the first 3 seconds.`;
  } else {
    hookPresencePoints = 0;
    hookPresenceEvidence = `Hook line "${evidenceQuote(hook)}" is absent from the first 3 seconds of screen text and spoken transcript.`;
  }

  // 4. First-3s pacing (0 - 2.0)
  let pacingPoints = 0;
  let pacingEvidence = '';
  if (!firstScene) {
    pacingPoints = 0;
    pacingEvidence = 'No scenes present to measure opening pacing.';
  } else {
    const s1Dur = firstScene.scene.durationSec;
    const s1Words = countWords(firstScene.scene.onScreenCaption);
    const durPts = s1Dur <= 3.5 ? 1.4 : s1Dur <= 4.5 ? 1.0 : s1Dur <= 5.5 ? 0.6 : 0.3;
    // Boolean-exact: a truthy "false" string earns no pacing points.
    const scanPts =
      firstScene.scene.beatSynced === true || (scenes.length >= 2 && s1Words > 0 && s1Words <= 14)
        ? 0.6
        : s1Words > 0 && s1Words <= 18
        ? 0.3
        : 0;
    pacingPoints = Math.min(2.0, round1(durPts + scanPts));
    pacingEvidence = `Scene 1 runs ${s1Dur}s with ${s1Words} on-screen words${
      firstScene.scene.beatSynced === true ? ' (beat-synced cut)' : ''
    }${scenes.length > 1 ? ` before cutting to Scene 2` : ' (single-scene hold)'}.`;
  }

  const reasons: HookScoreReason[] = [
    {
      factor: 'on_screen',
      label: 'On screen (0–3s)',
      points: onScreenPoints,
      maxPoints: 2.5,
      evidence: onScreenEvidence,
    },
    {
      factor: 'spoken_audio',
      label: 'What is said (0–3s)',
      points: audioPoints,
      maxPoints: 2.5,
      evidence: audioEvidence,
    },
    {
      factor: 'hook_in_first_3s',
      label: 'Hook in first 3s',
      points: hookPresencePoints,
      maxPoints: 3.0,
      evidence: hookPresenceEvidence,
    },
    {
      factor: 'pacing',
      label: 'Opening pacing',
      points: pacingPoints,
      maxPoints: 2.0,
      evidence: pacingEvidence,
    },
  ];

  const total = Math.max(
    0,
    Math.min(10, round1(onScreenPoints + audioPoints + hookPresencePoints + pacingPoints))
  );

  return {
    score: total,
    maxScore: 10,
    first3SecWindowSec: 3,
    hookAppearsInFirst3Sec,
    transcriptAvailable,
    // Summaries describe, never echo raw caption/voice text.
    screenSummary: combinedScreenText
      ? `On-screen text in first 3 seconds (${countWords(combinedScreenText)} words across ${screenLines.length} caption(s))${eyesOversize ? '; oversize frame/transcript evidence ignored, unmeasured' : ''}.`
      : 'No on-screen text in first 3 seconds.',
    audioSummary: transcriptAvailable
      ? `Spoken text in first 3 seconds (${countWords(combinedSpokenText)} words, ${transcriptLinesFirst3.length > 0 ? 'STT transcript' : 'script voiceover'}).`
      : 'No spoken dialogue / empty transcript in first 3 seconds.',
    pacingSummary: pacingEvidence,
    reasons,
  };
}

/**
 * Produces the 3 deterministic thumbnail option specs captured from the reel's own timeline:
 * (a) First frame, (b) Best-contrast frame, (c) Hook moment frame.
 */
export type ThumbnailBlueprintRun = {
  hook: string;
  scenes: ReelScene[];
  eyesAndEars?: ClipEyesAndEarsReport;
};
export function buildThumbnailOptionsBlueprint(
  run: ThumbnailBlueprintRun,
): ThumbnailOption[] {
  // Batch 103: getter-safe — corrupt input yields no blueprint.
  try {
    return buildThumbnailOptionsBlueprintInner(run);
  } catch {
    return [];
  }
}
function buildThumbnailOptionsBlueprintInner(
  run: ThumbnailBlueprintRun,
): ThumbnailOption[] {
  // Null/corrupt run degrades to no blueprint, never throws.
  if (!run || typeof run !== 'object' || Array.isArray(run)) return [];
  const scenes = Array.isArray(run.scenes) ? run.scenes : [];
  // No frame timestamps from corrupt timing (NaN frame times previously).
  if (scenes.length === 0 || corruptDurationScenes(scenes).length > 0) return [];
  // Sensitive/invisible/placeholder hook or caption text withholds
  // the blueprint — it must never ride a thumbnail overlay.
  if (
    unsafeHookText(run.hook, 300) ||
    scenes.some(
      (sc) =>
        unsafeHookText(sc?.onScreenCaption, 500) ||
        unsafeHookText(sc?.voiceoverLine, 500),
    )
  ) {
    return [];
  }

  let cursor = 0;
  const timeline = scenes.map((scene) => {
    const startSec = cursor;
    const endSec = cursor + scene.durationSec;
    cursor = endSec;
    return { scene, startSec, endSec };
  });
  const totalDur = cursor;
  const clampTime = (t: number) => round2(Math.max(0, Math.min(totalDur, t)));
  const captionOverlay = truncateHookCaptionOverlay(
    sceneText(run.hook) || sceneText(scenes[0]?.onScreenCaption),
    6
  );

  const s1 = timeline[0];
  const firstFrameTime = clampTime(Math.min(0.2, s1.scene.durationSec * 0.15));

  const hookTarget = clampTime(
    Math.min(
      Math.max(0.9, s1.scene.durationSec * 0.45),
      Math.max(0.6, Math.min(2.6, totalDur - 0.5))
    )
  );
  const hookSeg =
    timeline.find((t) => hookTarget >= t.startSec && hookTarget < t.endSec) ?? s1;

  // Only measured frames (named model, in-reel timestamp, 0..10
  // score) can be the best-contrast pick; a corrupt recommended
  // index falls back to the best usable frame, never to NaN/999.
  const allFramesRaw = Array.isArray(run.eyesAndEars?.frames)
    ? run.eyesAndEars.frames
    : [];
  const allFrames = allFramesRaw.length <= 100 ? allFramesRaw : [];
  const validEyesFrames = allFrames.filter(
    (f) =>
      isUsableFrameEvidence(f, totalDur) &&
      !unsafeHookText(f.onScreenText, 500) &&
      !unsafeHookText(f.action, 500, false),
  );
  let bestContrastTime: number;
  let bestContrastReason: string;
  const contrastMeasured = validEyesFrames.length > 0;
  if (validEyesFrames.length > 0) {
    const recIdx = run.eyesAndEars?.recommendedThumbnailFrameIndex;
    const recommended =
      Number.isInteger(recIdx) && (recIdx as number) >= 0 && (recIdx as number) < allFrames.length
        ? allFrames[recIdx as number]
        : undefined;
    const rec =
      recommended && isUsableFrameEvidence(recommended, totalDur)
        ? recommended
        : [...validEyesFrames].sort((a, b) => b.thumbnailScore - a.thumbnailScore)[0];
    bestContrastTime = clampTime(Math.max(0.4, Math.min(totalDur - 0.25, rec.timestampSec)));
    bestContrastReason = `Highest clarity frame scored ${rec.thumbnailScore}/10 at ${bestContrastTime}s (${evidenceQuote(rec.action, 80)}).`;
  } else if (timeline.length >= 2) {
    const midIdx = Math.min(timeline.length - 1, Math.max(1, Math.floor(timeline.length / 2)));
    const midSeg = timeline[midIdx];
    bestContrastTime = clampTime(midSeg.startSec + midSeg.scene.durationSec * 0.45);
    // No sampled frame was measured: contrast is unmeasured, never
    // an invented luminance check or canvas scan.
    bestContrastReason = `Scene ${midSeg.scene.sceneNumber} mid-reel frame at ${bestContrastTime}s — contrast unmeasured (no sampled frame evidence); check by eye before picking.`;
  } else {
    bestContrastTime = clampTime(Math.min(totalDur - 0.25, Math.max(hookTarget + 0.7, totalDur * 0.72)));
    bestContrastReason = `Later Scene 1 frame at ${bestContrastTime}s — contrast unmeasured (no sampled frame evidence); check by eye before picking.`;
  }

  // Ensure the 3 frame timestamps stay visibly distinct when duration allows
  if (Math.abs(bestContrastTime - firstFrameTime) < 0.35 && totalDur > 1.5) {
    bestContrastTime = clampTime(Math.min(totalDur - 0.2, Math.max(hookTarget + 0.6, totalDur * 0.68)));
  }
  if (Math.abs(bestContrastTime - hookTarget) < 0.35 && totalDur > 2.2) {
    const altTime = timeline.length >= 2
      ? clampTime(timeline[timeline.length - 1].startSec + timeline[timeline.length - 1].scene.durationSec * 0.4)
      : clampTime(Math.min(totalDur - 0.15, hookTarget + 0.8));
    bestContrastTime = altTime;
  }
  const bestSeg =
    timeline.find((t) => bestContrastTime >= t.startSec && bestContrastTime < t.endSec) ??
    timeline[timeline.length - 1];
  if (!contrastMeasured) {
    bestContrastReason = `Scene ${bestSeg.scene.sceneNumber} frame at ${bestContrastTime}s — contrast unmeasured (no sampled frame evidence); check by eye before picking.`;
  }

  return [
    {
      id: 'first_frame',
      label: 'First Frame',
      frameTimeSec: firstFrameTime,
      sceneNumber: s1.scene.sceneNumber,
      captionOverlay,
      reason: `Opening frame from Scene ${s1.scene.sceneNumber} (${firstFrameTime}s) at scroll stop.`,
    },
    {
      id: 'best_contrast',
      label: contrastMeasured
        ? 'Best-Contrast Frame'
        : 'Mid-Reel Frame (contrast unmeasured)',
      frameTimeSec: bestContrastTime,
      sceneNumber: bestSeg.scene.sceneNumber,
      captionOverlay,
      reason: bestContrastReason,
    },
    {
      id: 'hook_moment',
      label: 'Hook Moment',
      frameTimeSec: hookTarget,
      sceneNumber: hookSeg.scene.sceneNumber,
      captionOverlay,
      reason: `Hook highlight at ${hookTarget}s in Scene ${hookSeg.scene.sceneNumber} while the opening line peaks.`,
    },
  ];
}

/**
 * Plain-language retention estimate from actual scene lengths, transitions, and hook timing.
 * Always clearly marked as an Estimate — NEVER claims real Instagram Insights.
 */
/**
 * A supplied hook-score object is only usable when it is internally
 * consistent with what computeHookScore actually emits (four factors,
 * points summing to the score, hook-appears agreeing with the
 * hook-presence points, clean summaries). A forged {score:9,
 * hookAppearsInFirst3Sec:true} stub is unmeasured, never low-risk.
 * Callers with the hook evidence should pass it as the third argument
 * so the score is recomputed and the supplied object ignored entirely.
 */
function isConsistentHookScore(value: unknown): value is HookScore {
  // Batch 103: getter-safe, fail closed.
  try {
    return isConsistentHookScoreInner(value);
  } catch {
    return false;
  }
}
function isConsistentHookScoreInner(value: unknown): value is HookScore {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const hs = value as HookScore;
  const factors: Array<[HookScoreReason['factor'], number]> = [
    ['on_screen', 2.5],
    ['spoken_audio', 2.5],
    ['hook_in_first_3s', 3.0],
    ['pacing', 2.0],
  ];
  if (
    !Number.isFinite(hs.score) || hs.score < 0 || hs.score > 10 ||
    hs.maxScore !== 10 || hs.first3SecWindowSec !== 3 ||
    typeof hs.hookAppearsInFirst3Sec !== 'boolean' ||
    typeof hs.transcriptAvailable !== 'boolean' ||
    !Array.isArray(hs.reasons) || hs.reasons.length !== factors.length
  ) {
    return false;
  }
  for (const summary of [hs.screenSummary, hs.audioSummary, hs.pacingSummary]) {
    if (
      typeof summary !== 'string' || summary.length === 0 ||
      summary.length > 1000 || unsafeHookText(summary, 1000, false)
    ) {
      return false;
    }
  }
  let sum = 0;
  for (const [i, [factor, maxPoints]] of factors.entries()) {
    const r = hs.reasons[i];
    if (
      !r || r.factor !== factor || r.maxPoints !== maxPoints ||
      typeof r.label !== 'string' || r.label.length === 0 ||
      !Number.isFinite(r.points) || r.points < 0 || r.points > maxPoints ||
      typeof r.evidence !== 'string' || r.evidence.length === 0 ||
      r.evidence.length > 1000 || unsafeHookText(r.evidence, 1000, false)
    ) {
      return false;
    }
    sum += r.points;
  }
  if (round1(sum) !== round1(hs.score)) return false;
  const hookPoints = hs.reasons[2].points;
  return hs.hookAppearsInFirst3Sec ? hookPoints >= 2.2 : hookPoints <= 1.0;
}

export function computeRetentionRead(
  scenes: ReelScene[],
  hookScore?: HookScore,
  hookEvidence?: { hook: string; eyesAndEars?: ClipEyesAndEarsReport },
): RetentionRead {
  // Batch 103: getter-safe — corrupt input is unmeasured/high
  // risk generic, never throws echoing.
  try {
    return computeRetentionReadInner(scenes, hookScore, hookEvidence);
  } catch {
    const note = 'Unmeasured — retention input corrupt (unmeasured). Retention cannot be estimated until scene timing is measured.';
    const pt = (stage: 'hook' | 'mid' | 'end', label: string): RetentionPointRead => ({
      stage, label, timeRangeSec: '0s–0s', risk: 'high', reason: note,
    });
    return {
      isEstimate: true,
      disclaimer:
        'Estimate based only on scene durations, transitions, and hook timing — NOT real Instagram Insights.',
      totalDurationSec: 0,
      points: [pt('hook', 'Hook (0–3s)'), pt('mid', 'Middle Hold'), pt('end', 'Closing Landing')],
      summary: `Estimate unavailable — ${note}`,
    };
  }
}
function computeRetentionReadInner(
  scenes: ReelScene[],
  hookScore?: HookScore,
  hookEvidence?: { hook: string; eyesAndEars?: ClipEyesAndEarsReport },
): RetentionRead {
  const safeScenes = Array.isArray(scenes) ? scenes : [];
  // Corrupt timing is unmeasured/high-risk, never a "tight opening":
  // a -10s scene 1 previously read low risk (batch 28, defect 4).
  if (safeScenes.length > 0 && corruptDurationScenes(safeScenes).length > 0) {
    const note = `Unmeasured — corrupt scene timing (${corruptDurationNote(safeScenes)}). Retention cannot be estimated until scene durations are finite and positive.`;
    const pt = (stage: 'hook' | 'mid' | 'end', label: string): RetentionPointRead => ({
      stage,
      label,
      timeRangeSec: '0s–0s',
      risk: 'high',
      reason: note,
    });
    return {
      isEstimate: true,
      disclaimer:
        'Estimate based only on scene durations, transitions, and hook timing — NOT real Instagram Insights.',
      totalDurationSec: 0,
      points: [pt('hook', 'Hook (0–3s)'), pt('mid', 'Middle Hold'), pt('end', 'Closing Landing')],
      summary: `Estimate unavailable — ${note}`,
    };
  }
  let cursor = 0;
  const segments = safeScenes.map((scene) => {
    const startSec = round1(cursor);
    const endSec = round1(cursor + scene.durationSec);
    cursor = endSec;
    return { scene, startSec, endSec };
  });
  const totalDurationSec = round1(cursor);

  if (segments.length === 0) {
    const emptyPt = (stage: 'hook' | 'mid' | 'end', label: string): RetentionPointRead => ({
      stage,
      label,
      timeRangeSec: '0s–0s',
      risk: 'high',
      reason: 'No scenes present yet to assess pacing or cut transitions.',
    });
    return {
      isEstimate: true,
      disclaimer:
        'Estimate based only on scene durations, transitions, and hook timing — NOT real Instagram Insights.',
      totalDurationSec: 0,
      points: [
        emptyPt('hook', 'Hook (0–3s)'),
        emptyPt('mid', 'Middle Hold'),
        emptyPt('end', 'Closing Landing'),
      ],
      summary: 'Estimate unavailable until scenes are drafted.',
    };
  }

  const s1 = segments[0];
  // A missing/corrupt hook score is unmeasured, never strong: legacy
  // defaulted no hook score to low risk and claimed the opening
  // "puts the hook on screen immediately" with no measurement.
  // Recompute from hook evidence when supplied — the supplied score
  // object is then ignored entirely, forged or stale. Without
  // evidence, only a fully self-consistent score object is usable,
  // and sensitive scene text makes the hook read unmeasured.
  const recomputed =
    hookEvidence && typeof hookEvidence === 'object' &&
    typeof hookEvidence.hook === 'string'
      ? computeHookScore({
          hook: hookEvidence.hook,
          scenes: safeScenes,
          eyesAndEars: hookEvidence.eyesAndEars,
        })
      : undefined;
  const sensitiveScenes = safeScenes.some(
    (s) =>
      unsafeHookText(s?.onScreenCaption, 500) ||
      unsafeHookText(s?.voiceoverLine, 500),
  );
  const hs = recomputed
    ? recomputed
    : !sensitiveScenes && isConsistentHookScore(hookScore)
      ? hookScore
      : undefined;
  const hookUnmeasured = !hs;
  const hookWeak = !hs || !hs.hookAppearsInFirst3Sec || hs.score < 5.5;
  const hookRisk: RetentionPointRead['risk'] =
    s1.scene.durationSec > 5 || (hookWeak && !hookUnmeasured)
      ? 'high'
      : hookUnmeasured
      ? 'moderate'
      : s1.scene.durationSec <= 3.5 && hs !== undefined && hs.score >= 7
      ? 'low'
      : 'moderate';
  const hookReason = hookUnmeasured
    ? `Hook presence unmeasured — no usable hook score supplied, so Scene 1 (${s1.scene.durationSec}s) cannot read low-risk. Score the hook before claiming it lands in the first 3 seconds.`
    : hookRisk === 'high'
      ? `Likely early swipe-away in Scene 1 (${s1.scene.durationSec}s): ${
          hs && !hs.hookAppearsInFirst3Sec
            ? 'hook line does not appear in the first 3 seconds'
            : `opening shot holds ${s1.scene.durationSec}s without a cut`
        }.`
      : hookRisk === 'moderate'
      ? `Scene 1 holds ${s1.scene.durationSec}s (${countWords(s1.scene.onScreenCaption)} screen words) — readable, though trimming under 3.5s tightens the first cut.`
      : `Tight Scene 1 opening (${s1.scene.durationSec}s) with the hook measured in the first 3 seconds (hook score ${hs?.score}/10).`;

  const hookPt: RetentionPointRead = {
    stage: 'hook',
    label: 'Hook (0–3s)',
    timeRangeSec: `0s–${Math.min(3, totalDurationSec)}s`,
    risk: hookRisk,
    reason: hookReason,
  };

  // Middle retention
  let midPt: RetentionPointRead;
  if (segments.length === 1) {
    midPt = {
      stage: 'mid',
      label: 'Mid Hold',
      timeRangeSec: `${round1(totalDurationSec * 0.35)}s–${round1(totalDurationSec * 0.75)}s`,
      risk: totalDurationSec > 5 ? 'high' : 'moderate',
      reason: `Single-scene structure (${totalDurationSec}s) has zero visual cuts; viewers may drift after 3.5s without a scene transition.`,
    };
  } else {
    const midSegments = segments.length > 2 ? segments.slice(1, -1) : [segments[1]];
    const slowestMid = [...midSegments].sort((a, b) => b.scene.durationSec - a.scene.durationSec)[0];
    const transitionStyle = slowestMid.scene.beatSynced === true
      ? 'beat-synced cut'
      : sceneText(slowestMid.scene.soundCue)
      ? `transition cue (${evidenceQuote(slowestMid.scene.soundCue, 40)})`
      : 'timed cut';
    const midRisk: RetentionPointRead['risk'] =
      slowestMid.scene.durationSec >= 6
        ? 'high'
        : slowestMid.scene.durationSec >= 4.5 && slowestMid.scene.beatSynced !== true
        ? 'moderate'
        : 'low';
    midPt = {
      stage: 'mid',
      label: 'Mid Hold',
      timeRangeSec: `${midSegments[0].startSec}s–${midSegments[midSegments.length - 1].endSec}s`,
      risk: midRisk,
      reason:
        midRisk === 'high'
          ? `Drop-off watchpoint at Scene ${slowestMid.scene.sceneNumber} (${slowestMid.scene.durationSec}s hold, ${countWords(slowestMid.scene.onScreenCaption)} words) — long stretch before next cut.`
          : midRisk === 'moderate'
          ? `Scene ${slowestMid.scene.sceneNumber} runs ${slowestMid.scene.durationSec}s (${transitionStyle}) — steady, trim 0.5–1s if pacing feels slow.`
          : `Clean mid-reel movement across ${midSegments.length} scene(s) capped at ${slowestMid.scene.durationSec}s via ${transitionStyle}.`,
    };
  }

  // Closing retention
  const lastSeg = segments[segments.length - 1];
  const endRisk: RetentionPointRead['risk'] =
    lastSeg.scene.durationSec >= 6
      ? 'high'
      : lastSeg.scene.durationSec >= 4.5
      ? 'moderate'
      : 'low';
  const endPt: RetentionPointRead = {
    stage: 'end',
    label: 'End Payoff',
    timeRangeSec: `${lastSeg.startSec}s–${lastSeg.endSec}s`,
    risk: endRisk,
    reason:
      endRisk === 'high'
        ? `Scene ${lastSeg.scene.sceneNumber} lingers for ${lastSeg.scene.durationSec}s at the end — viewers often swipe before the closing line finishes.`
        : endRisk === 'moderate'
        ? `Final Scene ${lastSeg.scene.sceneNumber} (${lastSeg.scene.durationSec}s) lands cleanly, though a tighter ending avoids trailing seconds.`
        : `Punchy close in Scene ${lastSeg.scene.sceneNumber} (${lastSeg.scene.durationSec}s) finishes before late drop-off sets in.`,
  };

  const highestRisk = [hookPt, midPt, endPt].find((p) => p.risk === 'high')
    ?? [hookPt, midPt, endPt].find((p) => p.risk === 'moderate')
    ?? hookPt;

  return {
    isEstimate: true,
    disclaimer:
      'Estimate based only on scene durations, transitions, and hook timing — NOT real Instagram Insights.',
    totalDurationSec,
    points: [hookPt, midPt, endPt],
    summary: `Estimate (${totalDurationSec}s across ${segments.length} scene(s)): main drop-off watchpoint is ${highestRisk.label} (${highestRisk.timeRangeSec}) — ${highestRisk.reason}`,
  };
}
