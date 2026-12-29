/**
 * Batch 21F — long-form clip finder (Descript/Opus-style, dry).
 *
 * Input is a transcript (segments with start/end/text/speaker) plus
 * optional face boxes. Output is ranked 30–60s candidate moments for
 * HUMAN approval. Nothing here posts, publishes, downloads or calls a
 * provider: no network, no quota. Deterministic scoring with disclosed
 * weights — the score is a ranking aid (n=1, uncalibrated against real
 * retention), never a virality prediction.
 *
 * Honesty rules:
 * - Windows start/end ONLY on sentence boundaries. A sentence split
 *   across transcript segments is rejoined before windowing, so a
 *   segment boundary mid-sentence can never become a clip cut.
 * - A trailing fragment with no terminal punctuation is incomplete and
 *   is excluded, disclosed in `notes` — never silently clipped.
 * - Sentence timings inside a multi-sentence segment are apportioned
 *   by character length and labelled estimated.
 * - No face boxes = centre crop, labelled as such. Face-track keyframes
 *   are a plan from supplied boxes, not a detection claim.
 * - Source rights are NOT verified here; every candidate carries that
 *   disclosure and `autoPublishEnabled: false`.
 */
import { CAPTION_CENTER_Y_FRAC, COVER_BAND, TEXT_SAFE_INSETS } from './layoutSafeZones';
import { ownerClaimLabelUnsafe } from './ownerTextFold';

export interface TranscriptSegment {
  startSec: number;
  endSec: number;
  text: string;
  speaker?: string;
}

/** Face box in source-frame fractions (0..1), as supplied by a detector. */
export interface FaceBox {
  tSec: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ClipSentence {
  startSec: number;
  endSec: number;
  text: string;
  speaker?: string;
  /** True when timing was apportioned inside a segment, not measured. */
  timingEstimated: boolean;
}

export const CLIP_FINDER_VERSION = 'clip-finder-v1-2026-12-14-batch21';

/** Disclosed hook weights (sum 1). Ranking aid only, n=1 uncalibrated. */
export const HOOK_WEIGHTS = Object.freeze({
  specificStake: 0.3,
  contrarian: 0.2,
  storyTurn: 0.2,
  question: 0.15,
  number: 0.15,
}) as Readonly<Record<'specificStake' | 'contrarian' | 'storyTurn' | 'question' | 'number', number>>;

/** Disclosed total-score weights (sum 1). */
export const CLIP_TOTAL_WEIGHTS = Object.freeze(
  { hook: 0.55, completeness: 0.3, durationFit: 0.15 }) as
  Readonly<Record<'hook' | 'completeness' | 'durationFit', number>>;

export interface HookBreakdown {
  specificStake: number;
  question: number;
  contrarian: number;
  number: number;
  storyTurn: number;
  /** 0..100 weighted sum using HOOK_WEIGHTS. */
  score: number;
  evidence: string[];
  /**
   * Batch 35: true when the line is mostly a script the marker
   * lists do not read (not ASCII/Hindi) — score is then a floor,
   * not a measurement, and must not rank as if measured.
   */
  unmeasured?: boolean;
}

const NUMBER_WORDS =
  /\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|hundred|thousand|lakh|crore|million|billion|first|second|third)\b/i;
const MONEY_OR_UNIT =
  /(₹|\$|€|£|\brs\.?\b|\brupees?\b|\bdollars?\b|%|\bpercent\b|\bkg\b|\bkm\b|\bhours?\b|\bdays?\b|\bmonths?\b|\byears?\b)/i;
const CONSEQUENCE =
  /\b(lost|lose|losing|paid|pay|spent|spend|earned|earn|made|quit|fired|failed|fail|broke|debt|rent|salary|client|clients|job|business|weight|followers|views|sales|profit|revenue)\b/i;
const CONTRARIAN =
  /\b(stop|never|nobody tells|no one tells|myth|wrong|actually|everyone (thinks|says|believes)|the truth|lie|lying|don't|do not|isn't|aren't|overrated|useless|waste)\b/i;
const STORY_TURN =
  /\b(then|suddenly|until|turned|changed|realised|realized|but then|one day|that night|after that|finally|instead)\b/i;
const QUESTION_START =
  /^(why|how|what|when|where|who|which|can|could|should|would|do|does|did|is|are|have|has)\b/i;
// Batch 35 (batch34 hunt): Hindi hook markers + Unicode digits. The
// ASCII-only regexes scored a Hindi hook 15/100 as if measured.
const HINDI_NUMBER_WORDS = /(एक|दो|तीन|चार|पाँच|पांच|छह|सात|आठ|नौ|दस|बीस|तीस|चालीस|पचास|सौ|हज़ार|हजार|लाख|करोड़)/;
const HINDI_MONEY_OR_UNIT = /(रुपये|रुपया|प्रतिशत|किलो|घंटे|दिन|महीने|महीना|साल|वर्ष)/;
const HINDI_CONSEQUENCE = /(खोए|खोया|खोई|दिया|दिए|कमाया|कमाए|किराया|वेतन|नौकरी|ग्राहक|बिक्री|मुनाफ़ा|मुनाफा|कर्ज़|कर्ज|बचत|खर्च)/;
const HINDI_FIRST_PERSON = /(मैंने|मैं|मेरा|मेरी|हमने|हम|हमारा)/;
const HINDI_CONTRARIAN = /(रुको|कभी नहीं|कोई नहीं बताता|गलत|सच यह है|झूठ|मत करो|बंद करो)/;
const HINDI_STORY_TURN = /(फिर|अचानक|जब तक|बदल गया|बदल दिया|एक दिन|उस रात|उसके बाद|आख़िर|आखिर|इसके बजाय)/;
const HINDI_QUESTION_START = /^(क्यों|कैसे|क्या|कब|कहाँ|कहां|कौन|कितना|कितने)/;
const INVISIBLE_CLIP = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufe00-\ufe0f\ufeff\uffa0]/;
/* Batch 45 (batch44 hunt item 4) source guards: sensitive
 * identifiers in transcript text/speaker are refused before any
 * candidate is built (a phone number became hookLine/transcriptText
 * verbatim); assembled sentences and the incomplete tail are checked
 * too, so a number split across segments cannot reassemble into a
 * candidate or a note; window search is bounded by sentence density
 * (evaluations + sentences-per-window caps, disclosed), not just the
 * 5000-segment cap — 1200 tiny segments previously ran unbounded. */
const DIGIT_RANGES_CLIP = [0x0660, 0x06f0, 0x0966, 0x09e6, 0x0a66, 0x0ae6,
  0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66, 0x0e50, 0xff10];
const DIGITS_CLIP: Record<string, string> = {};
for (const base of DIGIT_RANGES_CLIP) {
  for (let d = 0; d <= 9; d++) DIGITS_CLIP[String.fromCodePoint(base + d)] = String(d);
}
export function clipSensitiveHit(text: string): boolean {
  // Batch 101 (batch100 hunt #4): the local screen missed
  // secret/token label+code, guaranteeing, leet clearance
  // (cl34red), disregard/forget/override injection and
  // spelled-out phone, so such transcript text scored measured
  // and minted a pending-approval candidate verbatim. The
  // owner-fold delta belts the screen at this seam (segment,
  // assembled-sentence, tail, speaker, hook-score and
  // completeness reads all route through it/clipClaimHit);
  // bare noun prose ("secret ingredient", "cleared the desk")
  // still passes. Non-string input is a hit, never a throw.
  if (typeof text !== 'string') return true;
  if (ownerClaimLabelUnsafe(text)) return true;
  const norm = text.replace(/./gu, (ch) => DIGITS_CLIP[ch] ?? ch);
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(text)
    || (norm.match(/\d[\d -]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || /\b(otp|cvv|password|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text);
}

/** Read one field getter-safely; a throwing getter is corrupt. */
function readClipField(
  obj: unknown, key: string,
): { value: unknown; corrupt: boolean } {
  try {
    if (!obj || typeof obj !== 'object') return { value: undefined, corrupt: false };
    return { value: (obj as Record<string, unknown>)[key], corrupt: false };
  } catch {
    return { value: undefined, corrupt: true };
  }
}
const PLACEHOLDER_CLIP = /\[.*\]|placeholder|lorem|todo/i;
// Batch 67 owner fix (batch66 hunt #3): guarantee/clearance/
// non-commercial transcript text became a pending-approval
// candidate verbatim and the incomplete-tail note echoed the
// fragment. Claim text is refused like sensitive text at segment,
// assembled-sentence, tail, hook-score and completeness reads;
// notes never echo it. Licence stays unknown, never cleared.
const CLAIM_CLIP = /\bguarantee[ds]?\b|\b(all rights cleared|rights cleared|cleared for (commercial|use)|fully cleared|licen[cs]e cleared|clearance granted)\b|\bcc[- ]by[- ](nc|nd)\b|\bnon[- ]?commercial\b|ignore (all )?(previous|prior|above)|system prompt/i;
const clipClaimHit = (text: string): boolean =>
  typeof text !== 'string' || ownerClaimLabelUnsafe(text)
  || CLAIM_CLIP.test(text.normalize('NFKC').replace(/[-_/]+/g, ' '));
export const CLIP_MAX_WINDOW_SENTENCES = 80;
export const CLIP_MAX_WINDOW_EVALUATIONS = 60_000;

/** Deterministic hook read of one line. Each component 0..1. */
export function scoreHookText(text: string): HookBreakdown {
  const t = typeof text === 'string' ? text.trim() : '';
  const evidence: string[] = [];
  if (!t || t.length > 2000 || INVISIBLE_CLIP.test(t)
    || PLACEHOLDER_CLIP.test(t) || clipSensitiveHit(t) || clipClaimHit(t)) {
    return { specificStake: 0, question: 0, contrarian: 0, number: 0, storyTurn: 0, score: 0, evidence: ['hook text empty/corrupt/invisible/placeholder/sensitive/guarantee-claim/oversize — unmeasured, never scored or echoed'], unmeasured: true };
  }
  const hasDigit = /\p{Nd}/u.test(t);
  const hasNumber = hasDigit || NUMBER_WORDS.test(t) || HINDI_NUMBER_WORDS.test(t);
  const number = hasDigit ? 1 : hasNumber ? 0.7 : 0;
  if (number > 0) evidence.push('number present');

  const quantified = hasNumber && (MONEY_OR_UNIT.test(t) || HINDI_MONEY_OR_UNIT.test(t));
  const consequence = CONSEQUENCE.test(t) || HINDI_CONSEQUENCE.test(t);
  const firstPersonConsequence =
    (/\b(i|we|my|our)\b/i.test(t) || HINDI_FIRST_PERSON.test(t)) && consequence;
  const specificStake = quantified ? 1 : firstPersonConsequence ? 0.8 : consequence ? 0.4 : 0;
  if (specificStake > 0) {
    evidence.push(quantified ? 'quantified stake' : firstPersonConsequence ? 'first-person consequence' : 'consequence named');
  }

  const question = t.includes('?') || t.includes('？') ? 1 : QUESTION_START.test(t) || HINDI_QUESTION_START.test(t) ? 0.6 : 0;
  if (question > 0) evidence.push('question shape');

  const contrarian = CONTRARIAN.test(t) || HINDI_CONTRARIAN.test(t) ? 1 : 0;
  if (contrarian > 0) evidence.push('contrarian marker');

  const storyTurn = STORY_TURN.test(t) || HINDI_STORY_TURN.test(t) ? 1 : 0;
  if (storyTurn > 0) evidence.push('story-turn marker');

  const score =
    100 *
    (HOOK_WEIGHTS.specificStake * specificStake +
      HOOK_WEIGHTS.question * question +
      HOOK_WEIGHTS.contrarian * contrarian +
      HOOK_WEIGHTS.number * number +
      HOOK_WEIGHTS.storyTurn * storyTurn);
  // Script honesty: mostly non-ASCII letters outside the Hindi
  // (Devanagari) markers above = ranking unmeasured, not low.
  const letters = [...t].filter((ch) => /\p{L}/u.test(ch));
  const readLetters = letters.filter((ch) => /[a-zA-Z\u0900-\u097f]/.test(ch)).length;
  const unmeasured = letters.length >= 4 && readLetters / letters.length < 0.5;
  if (unmeasured) evidence.push('script not read by hook markers — ranking unmeasured, not low');
  return { specificStake, question, contrarian, number, storyTurn, score: round1(score), evidence, ...(unmeasured ? { unmeasured: true } : {}) };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/**
 * Rejoin segments into sentences. A sentence ends at terminal
 * punctuation (. ! ? …); text spanning segment boundaries is one
 * sentence. Trailing text without terminal punctuation is returned as
 * `incompleteTail` and never windowed.
 */
export function sentencesFromSegments(segments: TranscriptSegment[]): {
  sentences: ClipSentence[];
  incompleteTail: string | null;
  /** Corrupt/overlapping segments rejected at source (batch 35). */
  rejectedSegments: string[];
} {
  const rejectedSegments: string[] = [];
  const valid: TranscriptSegment[] = [];
  const rawList = Array.isArray(segments) ? segments : [];
  if (!Array.isArray(segments)) rejectedSegments.push('segments was not an array — no clip is invented');
  // Batch 101: getter-safe segment snapshot — a throwing
  // text/window/speaker getter is rejected generic, never
  // throws echoing; rejected list bounded.
  let rawCount = 0;
  try { rawCount = rawList.length; } catch {
    rejectedSegments.push('segments was corrupt — no clip is invented');
  }
  if (rawCount > 5000) rejectedSegments.push(`segments has ${rawCount} entries, over the 5000 cap`);
  for (let i = 0; i < Math.min(rawCount, 5000); i++) {
    let seg: unknown;
    try { seg = rawList[i]; } catch {
      if (rejectedSegments.length < 100) {
        rejectedSegments.push(`segment ${i + 1} was corrupt — rejected, never echoed`);
      }
      continue;
    }
    const start = readClipField(seg, 'startSec');
    const end = readClipField(seg, 'endSec');
    const text = readClipField(seg, 'text');
    const speaker = readClipField(seg, 'speaker');
    if (start.corrupt || end.corrupt || text.corrupt || speaker.corrupt) {
      if (rejectedSegments.length < 100) {
        rejectedSegments.push(`segment ${i + 1} was corrupt — rejected, never echoed`);
      }
      continue;
    }
    const s = {
      startSec: start.value, endSec: end.value,
      text: text.value, speaker: speaker.value,
    } as TranscriptSegment;
    if (!seg || typeof seg !== 'object'
      || !Number.isFinite(s.startSec) || !Number.isFinite(s.endSec)
      || s.startSec < 0 || s.endSec <= s.startSec || s.endSec > 86400) {
      if (rejectedSegments.length < 100) {
        rejectedSegments.push(`segment ${i + 1} window is not finite ordered — rejected, no NaN candidate`);
      }
      continue;
    }
    const reject = (msg: string): void => {
      if (rejectedSegments.length < 100) rejectedSegments.push(msg);
    };
    if (typeof s.text !== 'string' || !s.text.trim() || s.text.length > 2000) {
      reject(`segment ${i + 1} text must be a non-empty string <=2000 chars — rejected`);
      continue;
    }
    if (INVISIBLE_CLIP.test(s.text)) {
      reject(`segment ${i + 1} text contains invisible/bidi characters — rejected`);
      continue;
    }
    if (clipSensitiveHit(s.text) || PLACEHOLDER_CLIP.test(s.text) || clipClaimHit(s.text)) {
      reject(`segment ${i + 1} text carries a sensitive identifier pattern, placeholder or unsafe claim/instruction pattern — refused before any candidate is built; redact first`);
      continue;
    }
    if (s.speaker !== undefined && s.speaker !== null
      && (typeof s.speaker !== 'string' || s.speaker.length > 120
        || INVISIBLE_CLIP.test(s.speaker) || clipSensitiveHit(s.speaker)
        || clipClaimHit(s.speaker))) {
      reject(`segment ${i + 1} speaker is corrupt/invisible/sensitive/oversize — rejected, never echoed`);
      continue;
    }
    valid.push(s);
  }
  valid.sort((a, b) => a.startSec - b.startSec);
  const sorted: TranscriptSegment[] = [];
  let prevEnd = -Infinity;
  for (const seg of valid) {
    if (seg.startSec < prevEnd - 0.001) {
      if (rejectedSegments.length < 100) rejectedSegments.push(`segment at ${seg.startSec}s overlaps the previous segment (ends ${prevEnd}s) — duplicate/overlapping speech rejected, not double-counted`);
      continue;
    }
    prevEnd = Math.max(prevEnd, seg.endSec);
    sorted.push(seg);
  }
  const sentences: ClipSentence[] = [];
  let pending = '';
  let pendingStart = 0;
  let pendingSpeaker: string | undefined;
  let pendingEstimated = false;

  for (const seg of sorted) {
    // Split this segment into sentence-sized pieces, keeping
    // punctuation. Abbreviation/decimal periods are protected first
    // ("Dr." / "Rs." / "3.5" are not sentence cuts — batch 35), and
    // the Hindi danda (।) is a terminal mark.
    const protectedText = seg.text
      .replace(/\b(Dr|Mr|Mrs|Ms|Rs|St|approx|etc)\./gi, '$1\uE000')
      .replace(/(\p{Nd})\.(\p{Nd})/gu, '$1\uE000$2');
    const pieces = (protectedText.match(/[^.!?…।]+[.!?…।]+["')\]]*\s*|[^.!?…।]+$/g) ?? [protectedText])
      .map((piece) => piece.replace(/\uE000/g, '.'));
    const totalChars = seg.text.length || 1;
    let charCursor = 0;
    for (const piece of pieces) {
      const pieceStartFrac = charCursor / totalChars;
      charCursor += piece.length;
      const pieceEndFrac = charCursor / totalChars;
      const pieceStart = seg.startSec + (seg.endSec - seg.startSec) * pieceStartFrac;
      const pieceEnd = seg.startSec + (seg.endSec - seg.startSec) * pieceEndFrac;
      if (!pending) {
        pendingStart = pieceStart;
        pendingSpeaker = seg.speaker;
        pendingEstimated = pieces.length > 1;
      } else {
        pendingEstimated = true; // spanned a segment boundary
      }
      pending += (pending && !pending.endsWith(' ') ? ' ' : '') + piece.trim();
      if (/[.!?…।]["')\]]*$/.test(piece.trim())) {
        const assembled = pending.trim();
        if (clipSensitiveHit(assembled) || INVISIBLE_CLIP.test(assembled)
          || clipClaimHit(assembled)) {
          // e.g. a phone number split across segments reassembles
          // here — refused, and the text is never echoed.
          if (rejectedSegments.length < 100) rejectedSegments.push('an assembled sentence carries a sensitive identifier pattern or unsafe claim/instruction pattern — refused before any candidate is built; redact first');
        } else {
          sentences.push({
            startSec: round1(pendingStart),
            endSec: round1(pieceEnd),
            text: assembled,
            speaker: pendingSpeaker,
            timingEstimated: pendingEstimated,
          });
        }
        pending = '';
        pendingSpeaker = undefined;
        pendingEstimated = false;
      }
    }
  }
  const tail = pending.trim();
  return {
    sentences,
    incompleteTail: !tail ? null
      : clipSensitiveHit(tail) || INVISIBLE_CLIP.test(tail) || clipClaimHit(tail)
        ? '[redacted sensitive/claim fragment]'
        : tail,
    rejectedSegments,
  };
}

const CONTINUATION_START = /^(and|but|so|because|then|also|which|that|it|this|they|he|she)\b/i;
const DANGLING_END = /\b(because|and|but|so|to|the|a|an|if|when|with|for)\.?$/i;
const PAYOFF = /\b(so|that's why|that is why|result|now|learned|lesson|finally|instead|works|worked|never again|in short)\b/i;
const HINDI_PAYOFF = /(इसलिए|अब|सीखा|आख़िर|आखिर|काम करता है|काम किया|फिर कभी नहीं)/;
const HINDI_CONTINUATION = /^(और|लेकिन|तो|क्योंकि|फिर भी)/;

export interface CompletenessBreakdown {
  /** 0..1 */
  score: number;
  setupOk: boolean;
  payoffOk: boolean;
  startsMidThought: boolean;
  endsDangling: boolean;
  notes: string[];
}

export function scoreCompleteness(window: ClipSentence[]): CompletenessBreakdown {
  const unmeasured: CompletenessBreakdown = {
    score: 0, setupOk: false, payoffOk: false, startsMidThought: false,
    endsDangling: false,
    notes: ['empty/corrupt/oversize/sensitive window — completeness unmeasured, never a throw'],
  };
  // Batch 101: getter-safe snapshot — a throwing text/speaker
  // getter reads unmeasured, never throws echoing.
  if (!Array.isArray(window)) return unmeasured;
  let count = 0;
  try { count = window.length; } catch { return unmeasured; }
  if (count === 0 || count > 2000) return unmeasured;
  const snap: ClipSentence[] = [];
  for (let i = 0; i < count; i++) {
    let w: unknown;
    try { w = window[i]; } catch { return unmeasured; }
    const text = readClipField(w, 'text');
    const speaker = readClipField(w, 'speaker');
    if (text.corrupt || speaker.corrupt || !w || typeof w !== 'object'
      || typeof text.value !== 'string' || !text.value.trim()
      || text.value.length > 4000
      || INVISIBLE_CLIP.test(text.value) || clipSensitiveHit(text.value)
      || clipClaimHit(text.value)
      || (speaker.value !== undefined && speaker.value !== null
        && (typeof speaker.value !== 'string' || speaker.value.length > 120
          || INVISIBLE_CLIP.test(speaker.value)
          || clipSensitiveHit(speaker.value)
          || clipClaimHit(speaker.value)))) {
      return unmeasured;
    }
    snap.push({
      startSec: 0, endSec: 0, text: text.value,
      speaker: speaker.value as string | undefined,
      timingEstimated: false,
    });
  }
  return completenessCore(
    snap[0], snap[snap.length - 1],
    new Set(snap.map((w) => w.speaker).filter(Boolean)).size);
}

/** Completeness from first/last/speaker-count only — findClips uses
 * this with a sliding speaker count so dense windows stay O(1). */
function completenessCore(
  first: ClipSentence, last: ClipSentence, speakerCount: number,
): CompletenessBreakdown {
  const notes: string[] = [];
  const startsMidThought = CONTINUATION_START.test(first.text) || HINDI_CONTINUATION.test(first.text.trim());
  if (startsMidThought) notes.push('opens on a continuation word — setup may live before the cut');
  const setupOk = !startsMidThought && first.text.split(/\s+/).length >= 4;
  if (!setupOk && !startsMidThought) notes.push('opening line too short to carry setup');
  const endsDangling = DANGLING_END.test(last.text);
  if (endsDangling) notes.push('ends on a dangling connector — payoff likely after the cut');
  const payoffOk = !endsDangling && (PAYOFF.test(last.text) || HINDI_PAYOFF.test(last.text) || /\p{Nd}/u.test(last.text) || last.text.includes('!'));
  if (!payoffOk && !endsDangling) notes.push('no explicit payoff marker in closing line');
  if (speakerCount > 1) notes.push(`spans ${speakerCount} speakers — check the exchange reads standalone`);
  const score =
    (setupOk ? 0.4 : startsMidThought ? 0.1 : 0.2) +
    (payoffOk ? 0.45 : endsDangling ? 0 : 0.2) +
    (speakerCount > 1 ? 0.05 : 0.15);
  return { score: Math.round(score * 100) / 100, setupOk, payoffOk, startsMidThought, endsDangling, notes };
}

export interface ReframeKeyframe {
  tSec: number;
  /** Crop left edge, source-frame fraction 0..1. */
  cropX: number;
  /** Crop width, source-frame fraction. */
  cropW: number;
}

export interface ReframePlan {
  outputWidth: 1080;
  outputHeight: 1920;
  mode: 'face_track_plan' | 'centre_crop_no_face_data';
  keyframes: ReframeKeyframe[];
  captionSafeZone: { x: number; right: number; centreY: number; coverBandTop: number; coverBandBottom: number };
  notes: string[];
}

/**
 * 9:16 reframe plan. With face boxes inside the window: smoothed
 * (EMA 0.4) face-centre tracking, crop clamped inside the source,
 * keyframe emitted on >2% crop movement or every 2s. Without: centre
 * crop, disclosed — never labelled face-tracked.
 */
export function planReframe(
  startSec: number,
  endSec: number,
  faceBoxes: FaceBox[] | undefined,
  sourceWidth = 1920,
  sourceHeight = 1080,
): ReframePlan {
  const notes: string[] = [];
  const dimsValid = Number.isInteger(sourceWidth) && Number.isInteger(sourceHeight)
    && sourceWidth >= 16 && sourceWidth <= 7680 && sourceHeight >= 16 && sourceHeight <= 7680;
  if (!dimsValid) notes.push('source dimensions are corrupt — crop maths unmeasured, centre crop only, never labelled face-tracked');
  const windowValid = Number.isFinite(startSec) && Number.isFinite(endSec) && endSec > startSec && startSec >= 0;
  if (!windowValid) notes.push('reframe window is not finite ordered — centre crop at 0s, unmeasured');
  const safeStart = windowValid ? startSec : 0;
  const safeEnd = windowValid ? endSec : 0;
  const cropW = dimsValid ? Math.min(1, (sourceHeight * (9 / 16)) / sourceWidth) : 9 / 16;
  const clampX = (centre: number) => Math.max(0, Math.min(1 - cropW, centre - cropW / 2));
  const rawBoxesAll = Array.isArray(faceBoxes) ? faceBoxes : [];
  // Batch 101: getter-safe box snapshot.
  let boxCount = 0;
  try { boxCount = rawBoxesAll.length; } catch {
    notes.push('faceBoxes was corrupt — centre crop only, never labelled face-tracked');
  }
  if (boxCount > 5000) {
    notes.push(`faceBoxes has ${boxCount} entries, over the 5000 cap — excess ignored, reframe bounded`);
  }
  const rawBoxes: FaceBox[] = [];
  for (let i = 0; i < Math.min(boxCount, 5000); i++) {
    let b: unknown;
    try { b = rawBoxesAll[i]; } catch { rawBoxes.push(null as never); continue; }
    const fields = ['tSec', 'x', 'y', 'w', 'h'].map((k) => readClipField(b, k));
    rawBoxes.push(fields.some((f) => f.corrupt) || !b || typeof b !== 'object'
      ? null as never
      : {
          tSec: fields[0].value as number, x: fields[1].value as number,
          y: fields[2].value as number, w: fields[3].value as number,
          h: fields[4].value as number,
        });
  }
  const validBoxes = rawBoxes.filter((b) => b && typeof b === 'object'
    && [b.tSec, b.x, b.y, b.w, b.h].every((v) => Number.isFinite(v))
    && b.x >= 0 && b.y >= 0 && b.w > 0 && b.h > 0 && b.x + b.w <= 1 && b.y + b.h <= 1);
  if (validBoxes.length !== rawBoxes.length) {
    notes.push(`${rawBoxes.length - validBoxes.length} corrupt/out-of-frame face box(es) rejected — not clamped into a face-track claim`);
  }
  const inWindow = (dimsValid && windowValid ? validBoxes : [])
    .filter((b) => b.tSec >= safeStart && b.tSec <= safeEnd)
    .sort((a, b) => a.tSec - b.tSec);
  const keyframes: ReframeKeyframe[] = [];

  if (inWindow.length === 0) {
    keyframes.push({ tSec: round1(safeStart), cropX: round3(clampX(0.5)), cropW: round3(cropW) });
    notes.push('no face boxes supplied for this window — centre crop, NOT face-tracked');
  } else {
    let smoothed: number | null = null;
    let lastEmitT = -Infinity;
    let lastEmitX = -Infinity;
    for (const box of inWindow) {
      const centre = box.x + box.w / 2;
      smoothed = smoothed === null ? centre : smoothed + 0.4 * (centre - smoothed);
      const cropX = clampX(smoothed);
      if (Math.abs(cropX - lastEmitX) > 0.02 || box.tSec - lastEmitT >= 2) {
        keyframes.push({ tSec: round1(box.tSec), cropX: round3(cropX), cropW: round3(cropW) });
        lastEmitT = box.tSec;
        lastEmitX = cropX;
      }
      const faceCentreY = box.y + box.h / 2;
      if (Math.abs(faceCentreY - CAPTION_CENTER_Y_FRAC) < 0.08) {
        notes.push('face centre sits near the caption band in at least one sample — reviewer should check caption/face overlap');
        break;
      }
    }
    notes.push(`face-track plan from ${inWindow.length} supplied box(es), EMA-smoothed; detector accuracy not verified here`);
  }

  return {
    outputWidth: 1080,
    outputHeight: 1920,
    mode: inWindow.length ? 'face_track_plan' : 'centre_crop_no_face_data',
    keyframes,
    captionSafeZone: {
      x: TEXT_SAFE_INSETS.left,
      right: 1080 - TEXT_SAFE_INSETS.right,
      centreY: Math.round(CAPTION_CENTER_Y_FRAC * 1920),
      coverBandTop: COVER_BAND.top,
      coverBandBottom: COVER_BAND.bottom,
    },
    notes,
  };
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

export interface ClipCandidate {
  id: string;
  startSec: number;
  endSec: number;
  durationSec: number;
  transcriptText: string;
  hookLine: string;
  hook: HookBreakdown;
  completeness: CompletenessBreakdown;
  durationFit: number;
  /** 0..100, CLIP_TOTAL_WEIGHTS. Ranking aid, n=1 uncalibrated. */
  totalScore: number;
  reframe: ReframePlan;
  status: 'pending_creator_approval';
  autoPublishEnabled: false;
  licenceNote: string;
}

export interface ClipFinderResult {
  version: string;
  candidates: ClipCandidate[];
  /** Windows suppressed by overlap dedupe, with the winner that beat them. */
  suppressed: { startSec: number; endSec: number; totalScore: number; suppressedBy: string }[];
  /** Corrupt input rejected at source; non-empty = do not approve. */
  inputProblems: string[];
  notes: string[];
  autoPublishEnabled: false;
}

export interface ClipFinderOptions {
  minSec?: number;
  maxSec?: number;
  maxCandidates?: number;
  faceBoxes?: FaceBox[];
  sourceWidth?: number;
  sourceHeight?: number;
}

/** Duration fit 0..1, peaking across 40–50s. */
function durationFit(durationSec: number, minSec: number, maxSec: number): number {
  if (durationSec >= 40 && durationSec <= 50) return 1;
  const dist = durationSec < 40 ? 40 - durationSec : durationSec - 50;
  return Math.max(0, 1 - dist / Math.max(1, maxSec - minSec));
}

export function findClips(segments: TranscriptSegment[], options: ClipFinderOptions = {}): ClipFinderResult {
  const rawOpts = (typeof options === 'object' && options !== null ? options : {}) as ClipFinderOptions;
  const inputProblems: string[] = [];
  if (rawOpts !== options) inputProblems.push('options was not an object');
  // Batch 101: getter-safe options snapshot — a throwing
  // minSec/faceBoxes getter fails closed generic, never
  // throws echoing and never mints a candidate.
  const optField = (key: string): unknown => {
    const r = readClipField(rawOpts, key);
    if (r.corrupt) inputProblems.push(`options.${key} was corrupt — withheld, no candidate minted`);
    return r.corrupt ? undefined : r.value;
  };
  const opts: ClipFinderOptions = {
    minSec: optField('minSec') as number | undefined,
    maxSec: optField('maxSec') as number | undefined,
    maxCandidates: optField('maxCandidates') as number | undefined,
    faceBoxes: optField('faceBoxes') as FaceBox[] | undefined,
    sourceWidth: optField('sourceWidth') as number | undefined,
    sourceHeight: optField('sourceHeight') as number | undefined,
  };
  const minSec = opts.minSec ?? 30;
  const maxSec = opts.maxSec ?? 60;
  const maxCandidates = opts.maxCandidates ?? 5;
  if (!Number.isFinite(minSec) || !Number.isFinite(maxSec) || minSec < 5 || maxSec > 180 || minSec >= maxSec) {
    inputProblems.push('minSec/maxSec must be finite with 5 <= min < max <= 180 — no window invented on corrupt bounds');
  }
  if (!Number.isInteger(maxCandidates) || maxCandidates < 1 || maxCandidates > 20) {
    inputProblems.push('maxCandidates must be an integer in 1..20');
  }
  for (const f of ['sourceWidth', 'sourceHeight'] as const) {
    const v = opts[f];
    if (v !== undefined && (!Number.isInteger(v) || v < 16 || v > 7680)) {
      inputProblems.push(`${f} must be an integer in 16..7680 — crop maths would go NaN`);
    }
  }
  let segmentCount = 0;
  let spanEnd = 0;
  if (Array.isArray(segments)) {
    try { segmentCount = segments.length; } catch {
      inputProblems.push('segments was corrupt — no clip invented');
    }
    for (let i = 0; i < Math.min(segmentCount, 5000); i++) {
      let seg: unknown;
      try { seg = segments[i]; } catch { continue; }
      const end = readClipField(seg, 'endSec');
      if (!end.corrupt && Number.isFinite(end.value)) {
        spanEnd = Math.max(spanEnd, end.value as number);
      }
    }
  }
  if (opts.faceBoxes !== undefined) {
    if (!Array.isArray(opts.faceBoxes)) inputProblems.push('faceBoxes must be an array');
    else {
      let faceCount = 0;
      try { faceCount = opts.faceBoxes.length; } catch {
        inputProblems.push('faceBoxes was corrupt — rejected, never labelled face-tracked');
      }
      if (faceCount > 5000) inputProblems.push(`faceBoxes has ${faceCount} entries, over the 5000 cap — reframe bounded`);
      else {
        for (let i = 0; i < faceCount && inputProblems.length < 100; i++) {
          let b: unknown;
          try { b = opts.faceBoxes[i]; } catch { b = null; }
          const fields = ['tSec', 'x', 'y', 'w', 'h']
            .map((k) => readClipField(b, k));
          const vals = fields.map((f) => f.value) as number[];
          if (!b || typeof b !== 'object' || fields.some((f) => f.corrupt)
            || !vals.every((v) => Number.isFinite(v))
            || vals[0] < 0 || vals[0] > spanEnd || vals[1] < 0 || vals[2] < 0
            || vals[3] <= 0 || vals[4] <= 0
            || vals[1] + vals[3] > 1 || vals[2] + vals[4] > 1) {
            inputProblems.push(`faceBox ${i + 1} is not a finite in-frame box inside the transcript — rejected, never labelled face-tracked`);
          }
        }
      }
    }
  }
  const { sentences, incompleteTail, rejectedSegments } = sentencesFromSegments(segments);
  inputProblems.push(...rejectedSegments);
  if (!Array.isArray(segments) || segmentCount === 0) {
    inputProblems.push('segments must be a non-empty array — no clip invented from nothing');
  }
  const notes: string[] = [
    'dry deterministic ranking (disclosed weights), n=1 uncalibrated — not a retention or virality prediction',
    'candidates are approval-gated drafts; nothing auto-posts',
    ...inputProblems.map((p) => `rejected corrupt input: ${p}`),
  ];
  if (inputProblems.length) {
    // Fail closed: corrupt/overlapping input yields NO candidate
    // pending approval (batch34: Infinity segment -> NaN candidate).
    return { version: CLIP_FINDER_VERSION, candidates: [], suppressed: [], inputProblems, notes, autoPublishEnabled: false };
  }
  if (incompleteTail) {
    notes.push('excluded incomplete trailing fragment (no terminal punctuation) — fragment withheld, never echoed');
  }
  if (sentences.some((s) => s.timingEstimated)) {
    notes.push('some sentence timings apportioned by character length inside segments — estimated, not measured');
  }

  type Scored = Omit<ClipCandidate, 'id' | 'reframe' | 'transcriptText' | 'hookLine'>
    & { startIdx: number; endIdx: number };
  const scored: Scored[] = [];
  // Bounded by sentence density (batch45): hook read cached per
  // start sentence, transcript text joined only for kept candidates,
  // and both sentences-per-window and total evaluations are capped
  // with disclosure — dense tiny-segment transcripts finish.
  const hookCache = new Map<number, HookBreakdown>();
  let evaluations = 0;
  let searchTruncated = false;
  outer:
  for (let i = 0; i < sentences.length; i++) {
    const speakerCounts = new Map<string, number>();
    for (let j = i; j < sentences.length; j++) {
      const sp = sentences[j].speaker;
      if (sp) speakerCounts.set(sp, (speakerCounts.get(sp) ?? 0) + 1);
      if (j - i + 1 > CLIP_MAX_WINDOW_SENTENCES) { searchTruncated = true; break; }
      const duration = sentences[j].endSec - sentences[i].startSec;
      if (duration > maxSec) break;
      if (duration < minSec) continue;
      if (++evaluations > CLIP_MAX_WINDOW_EVALUATIONS) {
        searchTruncated = true;
        break outer;
      }
      let hook = hookCache.get(i);
      if (!hook) { hook = scoreHookText(sentences[i].text); hookCache.set(i, hook); }
      const completeness = completenessCore(sentences[i], sentences[j], speakerCounts.size);
      const fit = durationFit(duration, minSec, maxSec);
      const total =
        100 *
        (CLIP_TOTAL_WEIGHTS.hook * (hook.score / 100) +
          CLIP_TOTAL_WEIGHTS.completeness * completeness.score +
          CLIP_TOTAL_WEIGHTS.durationFit * fit);
      scored.push({
        startIdx: i,
        endIdx: j,
        startSec: sentences[i].startSec,
        endSec: sentences[j].endSec,
        durationSec: round1(duration),
        hook,
        completeness,
        durationFit: Math.round(fit * 100) / 100,
        totalScore: round1(total),
        status: 'pending_creator_approval',
        autoPublishEnabled: false,
        licenceNote:
          'source rights not verified by clip finder — confirm the long-form source is the creator’s own or licensed before any use; licence unknown until then',
      });
    }
  }
  if (searchTruncated) {
    notes.push(
      `window search bounded by sentence density (max ${CLIP_MAX_WINDOW_SENTENCES} sentences/window, ` +
      `${CLIP_MAX_WINDOW_EVALUATIONS} evaluations) — ranking covers the searched windows only, split the transcript for a full read`);
  }
  if (scored.length === 0) {
    notes.push(`no complete-sentence window fits ${minSec}–${maxSec}s in this transcript`);
  }

  // Rank, then greedy non-max suppression: a window overlapping a kept
  // winner by >50% of the shorter window is suppressed (audited).
  scored.sort((a, b) => b.totalScore - a.totalScore || a.startSec - b.startSec);
  const kept: Scored[] = [];
  const suppressed: ClipFinderResult['suppressed'] = [];
  for (const cand of scored) {
    const winner = kept.find((k) => {
      const overlap = Math.max(0, Math.min(k.endSec, cand.endSec) - Math.max(k.startSec, cand.startSec));
      return overlap > 0.5 * Math.min(k.durationSec, cand.durationSec);
    });
    if (winner) {
      suppressed.push({
        startSec: cand.startSec,
        endSec: cand.endSec,
        totalScore: cand.totalScore,
        suppressedBy: `${winner.startSec}-${winner.endSec}s`,
      });
    } else if (kept.length < maxCandidates) {
      kept.push(cand);
    } else {
      suppressed.push({
        startSec: cand.startSec,
        endSec: cand.endSec,
        totalScore: cand.totalScore,
        suppressedBy: 'maxCandidates cap',
      });
    }
  }

  const candidates: ClipCandidate[] = kept.map((c, idx) => {
    const { startIdx, endIdx, ...rest } = c;
    const window = sentences.slice(startIdx, endIdx + 1);
    return {
      ...rest,
      transcriptText: window.map((s) => s.text).join(' '),
      hookLine: window[0].text,
      id: `clip-${idx + 1}-${Math.round(c.startSec)}s`,
      reframe: planReframe(c.startSec, c.endSec, opts.faceBoxes, opts.sourceWidth, opts.sourceHeight),
    };
  });
  if (candidates.some((c) => c.hook.unmeasured)) {
    notes.push('at least one candidate hook script is unmeasured by the marker lists — ranking for it is a floor, not a measurement');
  }
  return { version: CLIP_FINDER_VERSION, candidates, suppressed, inputProblems, notes, autoPublishEnabled: false };
}
