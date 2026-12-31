import type {
  BrandKit,
  KaraokeCaptionStyleId,
  PostOutcome,
  ReelRun,
  SavedReelReference,
  SceneRetentionPoint,
  ScheduledPostItem,
} from '../types/studio';
import { sanitizeUntrustedText } from './inboxTriage';
import { buildApprovalAssets } from './studioUx';
import { correctRunDisclosure } from './humanVoice';
import {
  alignedKaraokeWordTimings,
  type AlignedKaraokeResult,
  type EarsTranscript,
} from './ttsEarsHarness';
import type { AssetProvenance } from '../types/studio';
import {
  ownerClearanceClaimHit, ownerDigitPhoneHit,
  ownerGuaranteeClaimHit, ownerInjectionClaimHit,
  ownerSecretTokenLabelHit, ownerSpelledPhoneHit,
} from './ownerTextFold';


// Batch 49A owner fix (batch48 hunt item 3): sensitive text is
// withheld, forged scores/licences never pass, style tables are
// frozen, corrupt numbers fail closed instead of reading as $0/NaN.
const INVISIBLE_RE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}]/u;
const DIGIT_RANGES = [0x0660,0x06f0,0x07c0,0x0966,0x09e6,0x0a66,0x0ae6,0x0b66,0x0be6,0x0c66,0x0ce6,0x0d66,0x0de6,0x0e50,0x0ed0,0x0f20,0x1040,0x1090,0x17e0,0x1810,0x1946,0x19d0,0x1a80,0x1a90,0x1b50,0x1bb0,0x1c40,0x1c50,0xa620,0xa8d0,0xa900,0xa9d0,0xa9f0,0xaa50,0xabf0,0xff10,0x104a0,0x11066,0x110f0,0x11136,0x111d0,0x112f0,0x11450,0x114d0,0x11650,0x116c0,0x11730,0x118e0,0x11950,0x11c50,0x11d50,0x11da0,0x11f50,0x16a60,0x16ac0,0x16b50,0x1e140,0x1e2f0];
const DIGITS: Record<string,string> = {};
for (const base of DIGIT_RANGES) for (let d=0;d<=9;d++) DIGITS[String.fromCodePoint(base+d)]=String(d);
'⁰¹²³⁴⁵⁶⁷⁸⁹'.split('').forEach((ch,i)=>{DIGITS[ch]=String(i);});
'₀₁₂₃₄₅₆₇₈₉'.split('').forEach((ch,i)=>{DIGITS[ch]=String(i);});
// Batch 74 (batch73 hunt #2): spelled/dotted/leet phone forms and
// guarantee/clearance claims screen in copy (safeText/topics/
// hashtags); licence labels stay verbatim but read unknown.
const DESKTOP_GUARANTEE = /guarantee[ds]?|gu[a4]r[a4]nt[e3]{2}[ds]?|g9arantee[ds]?/i;
const DESKTOP_CLEARANCE = /all rights c[l1]eared|rights[-\s]c[l1]eared|rights[-\s]clear\b|clearance granted|clearance (?:confirmed|approved)|c[l1]eared for (?:commercial|use|release)|fully c[l1]eared|licen[cs]e c[l1]eared|c[l1]eared licen[cs]e|rights clearance/i;
const desktopClaimHit = (text: string): boolean =>
  DESKTOP_GUARANTEE.test(text) || DESKTOP_CLEARANCE.test(text);
const DESKTOP_SPELLED = /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b([\s,-]+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
const desktopLeetPhone = (norm: string): boolean =>
  (norm.match(/[+()0-9][0-9oOlI|zZeEaAsSbBgGq ().-]{7,}[0-9oOlI|zZeEaAsSbBgGq]/g) ?? [])
    .some((run)=>{
      const digits = run.replace(/\D/g,'').length;
      const leet = (run.match(/[oOlI|zZeEaAsSbBgGq]/g) ?? []).length;
      return digits>=6 && leet>=1 && leet<=3 && digits+leet>=9;
    });
// Batch 116 owner fix 3 (batch115 hunt #3): belt the older
// phone/email screen with the ownerTextFold/proofCard
// category screen — secret/token label+code incl.
// squashed/leet forms (secret_hunter2, s3cret,
// tokenabc123), leet clearance (cl34red),
// disregard/forget/override injection (guaranteeing and
// spelled/digit-script phone already withheld). Such
// topic/title/hook text is dropped generic in
// parseBatchTopicsInput and withheld in
// buildClipHandoverPack; topic cap and brand-kit/hashtag
// withholding kept. Bare secret/token noun prose, a clean
// CC-BY 4.0 label and bare secret NAMES stay stateable
// (names stripped before the belt; a name followed by a
// code carrying a digit is a value). Overlapping windows
// so stringified handover JSON past the fold's scan bound
// cannot hide screened text, while large clean JSON is
// not withheld for size alone.
const SECRET_NAME =
  /\b[A-Za-z][A-Za-z0-9]*(?:_[A-Za-z0-9]+)*_(?:API_KEY|API_TOKEN|ACCESS_TOKEN|AUTH_TOKEN|CLIENT_SECRET|SECRET|TOKEN|KEY)\b/g;
const SECRET_NAME_WITH_CODE =
  /\b[A-Za-z][A-Za-z0-9]*(?:_[A-Za-z0-9]+)*_(?:API_KEY|API_TOKEN|ACCESS_TOKEN|AUTH_TOKEN|CLIENT_SECRET|SECRET|TOKEN|KEY)\b\s*[:=]?\s*[A-Za-z]*\d/;
const ownerBeltWindowHit = (w: string): boolean =>
  ownerSecretTokenLabelHit(w) || ownerSpelledPhoneHit(w)
  || ownerDigitPhoneHit(w) || ownerGuaranteeClaimHit(w)
  || ownerInjectionClaimHit(w) || ownerClearanceClaimHit(w);
const ownerBeltHit = (text: string): boolean => {
  if (SECRET_NAME_WITH_CODE.test(text)) return true;
  const stripped = text.replace(SECRET_NAME, 'keyname');
  if (stripped.length <= 10000) return ownerBeltWindowHit(stripped);
  for (let i = 0; i < stripped.length; i += 7000) {
    if (ownerBeltWindowHit(stripped.slice(i, i + 8000))) return true;
  }
  return false;
};
function desktopSensitiveHitInner(text: unknown): boolean {
  if (typeof text !== 'string') return true;
  const normalized = text.normalize('NFKC')
    .replace(/./gu,(ch)=>DIGITS[ch]??ch);
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(normalized)
    || (normalized.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((r)=>r.replace(/\D/g,'').length>=9)
    || DESKTOP_SPELLED.test(normalized) || desktopLeetPhone(normalized)
    || /\b(otp|cvv|password|passwd|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text)
    || /\b(secret|token|api[_-]?key)\b\s*[:=]\s*\S+/i.test(text)
    || ownerBeltHit(text);
}
const cleanText = (v: unknown, max: number): v is string =>
  typeof v==='string' && v.trim().length>0 && v.length<=max && !INVISIBLE_RE.test(v);
const safeText = (v: unknown, max: number): v is string =>
  cleanText(v,max) && !desktopSensitiveHit(v) && !desktopClaimHit(v)
  && !/\[.*\]|placeholder|lorem|todo/i.test(v);
const fin = (v: unknown): v is number => typeof v==='number' && Number.isFinite(v);
const RESTRICTIVE_LICENCE = /non[-\s]?commercial|\bNC\b|do not sell|no[-\s]?derivatives|\bND\b|expired|all rights reserved|personal use only|licence unknown|license unknown/i;
// A guarantee/clearance licence label is a claim, not evidence:
// verbatim on the sheet, licence unknown, release blocked.
const licenceUnknownOf = (licence: unknown): boolean =>
  !cleanText(licence,300) || RESTRICTIVE_LICENCE.test(licence)
  || desktopClaimHit(licence) || /\b(cleared|clearance)\b/i.test(licence);
const credentialUrl = (v: unknown): boolean =>
  typeof v==='string' && /^[a-z][a-z0-9+.-]*:\/\/[^/@\s]+@/i.test(v);
const INJECTION_RE = /ignore (all )?(previous|prior|above)|system prompt|developer message/i;
const validScore = (v: unknown): v is number => fin(v) && v>=0 && v<=10;
function critiqueValid(c: unknown): boolean {
  if (!c || typeof c!=='object') return false;
  const r=c as Record<string,unknown>;
  if (!['PASS','FAIL'].includes(r.verdict as string)) return false;
  return ['overallScore','hook2SecScore','soundOffReadabilityScore','voiceAuthenticityScore','originalityVsSlopScore','audioMatchScore','nightComfortScore']
    .every((k)=>r[k]===undefined || validScore(r[k]));
}

export interface KaraokeStyleSpec {
  id: KaraokeCaptionStyleId;
  label: string;
  shortDesc: string;
  fontWeight: number;
  fontSizePx: number;
  lineHeightPx: number;
  uppercase: boolean;
  useHighlightBox: boolean;
  showSpokenSubtitle: boolean;
  inactiveAlpha: number;
}

export const KARAOKE_STYLES: Record<KaraokeCaptionStyleId, KaraokeStyleSpec> = {
  quiet_11pm: {
    id: 'quiet_11pm',
    label: 'Quiet 11 PM',
    shortDesc: 'Soft lowercase night-safe typography, subtle word reveal.',
    fontWeight: 600,
    fontSizePx: 32,
    lineHeightPx: 44,
    uppercase: false,
    useHighlightBox: false,
    showSpokenSubtitle: true,
    inactiveAlpha: 0.38,
  },
  bold_pop: {
    id: 'bold_pop',
    label: 'Bold Pop',
    shortDesc: 'High-contrast active word pill with punchy weight for scroll-stop hooks.',
    fontWeight: 800,
    fontSizePx: 36,
    lineHeightPx: 48,
    uppercase: true,
    useHighlightBox: true,
    showSpokenSubtitle: false,
    inactiveAlpha: 0.45,
  },
  minimal: {
    id: 'minimal',
    label: 'Minimal',
    shortDesc: 'Clean editorial single-weight subtitles with generous breathing room.',
    fontWeight: 500,
    fontSizePx: 28,
    lineHeightPx: 40,
    uppercase: false,
    useHighlightBox: false,
    showSpokenSubtitle: false,
    inactiveAlpha: 0.32,
  },
  hinglish: {
    id: 'hinglish',
    label: 'Hinglish',
    shortDesc: 'Warm conversational cadence with clear spoken-line reinforcement below.',
    fontWeight: 700,
    fontSizePx: 33,
    lineHeightPx: 45,
    uppercase: false,
    useHighlightBox: true,
    showSpokenSubtitle: true,
    inactiveAlpha: 0.42,
  },
};

// Frozen: a caller mutating a style spec must never re-time/re-style
// every later caption (batch48: KARAOKE_STYLES was shared-mutable).
for (const spec of Object.values(KARAOKE_STYLES)) Object.freeze(spec);
Object.freeze(KARAOKE_STYLES);
export const KARAOKE_STYLE_LIST: KaraokeStyleSpec[] = Object.freeze([
  KARAOKE_STYLES.quiet_11pm,
  KARAOKE_STYLES.bold_pop,
  KARAOKE_STYLES.minimal,
  KARAOKE_STYLES.hinglish,
]) as KaraokeStyleSpec[];

export interface TimedKaraokeWord {
  word: string;
  index: number;
  startSec: number;
  endSec: number;
}

/**
 * ESTIMATED word-by-word timing: character-weighted spread across the
 * given window. This is not alignment — it drifts whenever a directed
 * pause precedes the line or the voice pace varies. Prefer
 * computeKaraokeWordTimings with ears marks; use this only as the
 * labelled fallback when alignment is unknown.
 * Punctuation adds a brief natural breathing pause.
 */
function computeWordTimingsInner(
  onScreenText: string,
  durationSec: number,
  sceneStartSec = 0
): TimedKaraokeWord[] {
  if (!safeText(onScreenText, 500) || !fin(durationSec)
    || durationSec < 0.5 || durationSec > 600
    || !fin(sceneStartSec) || sceneStartSec < 0 || sceneStartSec > 3600) return [];
  const words = onScreenText.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const safeDuration = durationSec;

  const weights = words.map((w) => {
    const cleanLen = Math.max(2, w.replace(/[^a-zA-Z0-9\u0900-\u097F]/g, '').length);
    const pauseBonus = /[.!?—…]$/.test(w) ? 3.2 : /[,;:]$/.test(w) ? 1.6 : 0;
    return cleanLen + pauseBonus;
  });
  const totalWeight = weights.reduce((acc, v) => acc + v, 0) || 1;

  let cursor = sceneStartSec;
  return words.map((word, idx) => {
    const slice = (weights[idx] / totalWeight) * safeDuration;
    const startSec = Number(cursor.toFixed(3));
    const endSec = Number((idx === words.length - 1 ? sceneStartSec + safeDuration : cursor + slice).toFixed(3));
    cursor += slice;
    return { word, index: idx, startSec, endSec };
  });
}

export interface KaraokeWordTimings {
  timings: TimedKaraokeWord[];
  /** word_alignment/segment_window = measured marks; estimated_spread = fallback estimate, never claim sync. */
  source: 'word_alignment' | 'segment_window' | 'estimated_spread';
  alignedWords: number;
  interpolatedWords: number;
  reason: string;
}

/**
 * Batch 17B karaoke timing: alignment marks first (word marks exact,
 * segment marks anchor cues to the real heard speech window so a
 * directed pause shifts cues instead of captions starting at the cut),
 * character-weighted spread only as a disclosed estimate when the
 * caption cannot be aligned to heard speech.
 */
function computeKaraokeWordTimingsInner(input: {
  text: string;
  /** Fallback window (scene/caption window) for the estimated spread. */
  windowStartSec: number;
  windowDurationSec: number;
  transcript?: EarsTranscript | null;
}): KaraokeWordTimings {
  if (!input || typeof input !== 'object' || !safeText(input.text, 500)
    || !fin(input.windowStartSec) || input.windowStartSec < 0 || input.windowStartSec > 3600
    || !fin(input.windowDurationSec) || input.windowDurationSec < 0.5
    || input.windowDurationSec > 600) {
    return {
      timings: [], source: 'estimated_spread', alignedWords: 0,
      interpolatedWords: 0,
      reason: 'Karaoke timings withheld: caption text or timing window was not measured.',
    };
  }
  const aligned: AlignedKaraokeResult | null = input.transcript
    ? alignedKaraokeWordTimings({ text: input.text, transcript: input.transcript })
    : null;
  if (aligned?.timings && aligned.timings.every((t) => safeText(t.word, 100)
    && fin(t.startSec) && fin(t.endSec) && t.endSec >= t.startSec)) {
    return {
      timings: aligned.timings.map(({ word, index, startSec, endSec }) => ({
        word,
        index,
        startSec,
        endSec,
      })),
      source: aligned.source === 'word_alignment' ? 'word_alignment' : 'segment_window',
      alignedWords: aligned.matchedWords,
      interpolatedWords: aligned.interpolatedWords,
      reason: aligned.reason,
    };
  }
  return {
    timings: computeWordTimings(input.text, input.windowDurationSec, input.windowStartSec),
    source: 'estimated_spread',
    alignedWords: aligned?.matchedWords ?? 0,
    interpolatedWords: 0,
    reason: aligned
      ? `Estimated spread fallback: ${aligned.reason}`
      : 'Estimated spread fallback: no ears transcript supplied for alignment.',
  };
}

function createDefaultBrandKitInner(): BrandKit {
  return {
    backgroundHex: '#0D0D0D',
    textHex: '#FFFFFF',
    accentHex: '#E5E5E5',
    scrimOpacity: 0.58,
    fontFamily: 'Inter',
    safeZonePreset: 'instagram_reels_standard',
    defaultCaptionStyle: 'quiet_11pm',
    defaultMusicMood: 'cinematic',
    updatedAt: new Date().toISOString(),
  };
}

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const ALLOWED_FONTS: BrandKit['fontFamily'][] = ['Inter', 'JetBrains Mono', 'Georgia', 'Space Grotesk'];
const ALLOWED_SAFE_ZONES: BrandKit['safeZonePreset'][] = ['instagram_reels_standard', 'extra_margin_night'];
const ALLOWED_STYLES: KaraokeCaptionStyleId[] = ['quiet_11pm', 'bold_pop', 'minimal', 'hinglish'];
const ALLOWED_MOODS: BrandKit['defaultMusicMood'][] = ['phonk', 'cinematic', 'lo-fi', 'upbeat'];
Object.freeze(ALLOWED_FONTS); Object.freeze(ALLOWED_SAFE_ZONES);
Object.freeze(ALLOWED_STYLES); Object.freeze(ALLOWED_MOODS);

function sanitizeBrandKitInner(
  input: Partial<BrandKit> | undefined,
  fallbackInput: BrandKit = createDefaultBrandKit()
): BrandKit {
  // A forged fallback (nothex/EvilFont) is sanitized against the
  // defaults first — it never passes through untouched (batch48).
  const defaults = createDefaultBrandKit();
  const fb = (fallbackInput && typeof fallbackInput === 'object' ? fallbackInput : {}) as Partial<BrandKit>;
  const fallback: BrandKit = {
    backgroundHex: typeof fb.backgroundHex === 'string' && HEX_COLOR_RE.test(fb.backgroundHex.trim()) ? fb.backgroundHex.trim().toUpperCase() : defaults.backgroundHex,
    textHex: typeof fb.textHex === 'string' && HEX_COLOR_RE.test(fb.textHex.trim()) ? fb.textHex.trim().toUpperCase() : defaults.textHex,
    accentHex: typeof fb.accentHex === 'string' && HEX_COLOR_RE.test(fb.accentHex.trim()) ? fb.accentHex.trim().toUpperCase() : defaults.accentHex,
    scrimOpacity: fin(fb.scrimOpacity) ? Math.round(Math.max(0.35, Math.min(0.85, fb.scrimOpacity)) * 100) / 100 : defaults.scrimOpacity,
    fontFamily: ALLOWED_FONTS.includes(fb.fontFamily as BrandKit['fontFamily']) ? fb.fontFamily as BrandKit['fontFamily'] : defaults.fontFamily,
    safeZonePreset: ALLOWED_SAFE_ZONES.includes(fb.safeZonePreset as BrandKit['safeZonePreset']) ? fb.safeZonePreset as BrandKit['safeZonePreset'] : defaults.safeZonePreset,
    defaultCaptionStyle: ALLOWED_STYLES.includes(fb.defaultCaptionStyle as KaraokeCaptionStyleId) ? fb.defaultCaptionStyle as KaraokeCaptionStyleId : defaults.defaultCaptionStyle,
    defaultMusicMood: ALLOWED_MOODS.includes(fb.defaultMusicMood as BrandKit['defaultMusicMood']) ? fb.defaultMusicMood as BrandKit['defaultMusicMood'] : defaults.defaultMusicMood,
    updatedAt: defaults.updatedAt,
  };
  if (!input || typeof input !== 'object') input = {};
  const bg = typeof input?.backgroundHex === 'string' && HEX_COLOR_RE.test(input.backgroundHex.trim())
    ? input.backgroundHex.trim().toUpperCase()
    : fallback.backgroundHex;
  const txt = typeof input?.textHex === 'string' && HEX_COLOR_RE.test(input.textHex.trim())
    ? input.textHex.trim().toUpperCase()
    : fallback.textHex;
  const accent = typeof input?.accentHex === 'string' && HEX_COLOR_RE.test(input.accentHex.trim())
    ? input.accentHex.trim().toUpperCase()
    : fallback.accentHex;
  const scrimRaw = typeof input?.scrimOpacity === 'number' && Number.isFinite(input.scrimOpacity)
    ? input.scrimOpacity
    : fallback.scrimOpacity;
  const scrimOpacity = Math.round(Math.max(0.35, Math.min(0.85, scrimRaw)) * 100) / 100;

  const fontFamily = ALLOWED_FONTS.includes(input?.fontFamily as BrandKit['fontFamily'])
    ? (input!.fontFamily as BrandKit['fontFamily'])
    : fallback.fontFamily;
  const safeZonePreset = ALLOWED_SAFE_ZONES.includes(input?.safeZonePreset as BrandKit['safeZonePreset'])
    ? (input!.safeZonePreset as BrandKit['safeZonePreset'])
    : fallback.safeZonePreset;
  const defaultCaptionStyle = ALLOWED_STYLES.includes(input?.defaultCaptionStyle as KaraokeCaptionStyleId)
    ? (input!.defaultCaptionStyle as KaraokeCaptionStyleId)
    : fallback.defaultCaptionStyle;
  const defaultMusicMood = ALLOWED_MOODS.includes(input?.defaultMusicMood as BrandKit['defaultMusicMood'])
    ? (input!.defaultMusicMood as BrandKit['defaultMusicMood'])
    : fallback.defaultMusicMood;

  return {
    backgroundHex: bg,
    textHex: txt,
    accentHex: accent,
    scrimOpacity,
    fontFamily,
    safeZonePreset,
    defaultCaptionStyle,
    defaultMusicMood,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Strictly gates saved-reels style reference usage:
 * returns an empty string whenever savedReelsEnabled is false (OFF by default).
 */
function buildSavedReelsPromptContextInner(
  savedReelsEnabled: boolean,
  savedReels: SavedReelReference[]
): string {
  // Exact true only: "yes"/1 never toggles saved reels into the
  // prompt, and sensitive/instruction items are dropped whole.
  if (savedReelsEnabled !== true || !Array.isArray(savedReels)) return '';
  const usable = savedReels.filter((ref) => ref && typeof ref === 'object'
    && safeText(ref.title, 200) && safeText(ref.creatorHandle, 80)
    && safeText(ref.hookNote, 300) && safeText(ref.pacingNote, 300)
    && safeText(ref.whySaved, 300)
    && !INJECTION_RE.test(`${ref.title} ${ref.hookNote} ${ref.pacingNote} ${ref.whySaved}`));
  if (usable.length === 0) return '';
  const safeItems = usable.slice(0, 6).map((ref, idx) => {
    const title = sanitizeUntrustedText(ref.title).slice(0, 90);
    const handle = sanitizeUntrustedText(ref.creatorHandle).slice(0, 40);
    const hookNote = sanitizeUntrustedText(ref.hookNote).slice(0, 140);
    const pacingNote = sanitizeUntrustedText(ref.pacingNote).slice(0, 140);
    const whySaved = sanitizeUntrustedText(ref.whySaved).slice(0, 140);
    return `  ${idx + 1}. "${title}" (${handle}) | Hook rhythm: ${hookNote} | Pacing: ${pacingNote} | Why creator saved it: ${whySaved}`;
  });
  return [
    'CREATOR-ENABLED SAVED REELS STYLE REFERENCE (toggle is ON; use pacing/rhythm inspiration only — NEVER copy text or imitate another creator):',
    '<SAVED_REELS_REFERENCE>',
    ...safeItems,
    '</SAVED_REELS_REFERENCE>',
  ].join('\n');
}

/**
 * Computes an exact integer 9:16 crop box inside (srcW x srcH) centered on the creator's chosen subject focal point (0..1, 0..1).
 * Clamps safely so the crop rectangle never extends outside the frame.
 */
function computeReframeCropBoxInner(
  srcW: number,
  srcH: number,
  subjectXNorm: number,
  subjectYNorm: number
): { x: number; y: number; width: number; height: number } {
  // Corrupt frame/focal fails closed as a zero box (no crop), never
  // a NaN box, a 562M-px crop, or a silently centred garbage focal.
  if (!Number.isInteger(srcW) || !Number.isInteger(srcH)
    || srcW < 16 || srcW > 7680 || srcH < 16 || srcH > 7680
    || !fin(subjectXNorm) || subjectXNorm < 0 || subjectXNorm > 1
    || !fin(subjectYNorm) || subjectYNorm < 0 || subjectYNorm > 1) {
    return { x: 0, y: 0, width: 0, height: 0 };
  }
  const safeW = srcW;
  const safeH = srcH;
  const cx = subjectXNorm;
  const cy = subjectYNorm;

  const targetAspect = 9 / 16;
  const srcAspect = safeW / safeH;

  let cropW: number;
  let cropH: number;
  if (srcAspect > targetAspect) {
    cropH = safeH;
    cropW = Math.round(cropH * targetAspect);
  } else {
    cropW = safeW;
    cropH = Math.round(cropW / targetAspect);
  }

  // Ensure even dimensions for H.264/VP9 video encoders
  cropW = Math.max(2, cropW - (cropW % 2));
  cropH = Math.max(2, cropH - (cropH % 2));

  const desiredX = Math.round(cx * safeW - cropW / 2);
  const desiredY = Math.round(cy * safeH - cropH / 2);

  const x = Math.max(0, Math.min(safeW - cropW, desiredX));
  const y = Math.max(0, Math.min(safeH - cropH, desiredY));

  return { x, y, width: cropW, height: cropH };
}

/**
 * Deterministic per-scene retention curve ESTIMATE derived from Stranger Critique scores, scene duration, and beat-sync.
 * Explicitly an estimate from rubric + structure — NEVER real Instagram Insights data.
 */
function computeClipRetentionCurveInner(run: ReelRun): {
  isEstimate: true;
  releaseBarScore: number;
  meetsReleaseBar: boolean;
  estimatedCompletionPct: number;
  points: SceneRetentionPoint[];
} {
  const releaseBarScore = 7.2;
  const rawCritique = run && typeof run === 'object' ? run.critique : null;
  // Forged scores (99/10, NaN, garbage verdict) never meet the bar
  // and never inflate the estimate: invalid fields read as unmeasured.
  const critique = critiqueValid(rawCritique) ? rawCritique : null;
  const meetsReleaseBar = Boolean(
    critique && critique.verdict === 'PASS' && validScore(critique.overallScore)
    && critique.overallScore >= releaseBarScore
  );
  const scenes = run && Array.isArray(run.scenes) ? run.scenes : [];
  if (scenes.length === 0 || scenes.length > 100
    || scenes.some((sc) => !sc || typeof sc !== 'object'
      || !fin(sc.durationSec) || sc.durationSec <= 0 || sc.durationSec > 600
      || (sc.onScreenCaption !== undefined && sc.onScreenCaption !== null
        && !safeText(sc.onScreenCaption, 300)))) {
    return {
      isEstimate: true, releaseBarScore, meetsReleaseBar: false,
      estimatedCompletionPct: 0, points: [],
    };
  }
  const scoreOr = (v: unknown, dflt: number) => validScore(v) ? v : dflt;
  const hookScore = scoreOr(critique?.hook2SecScore, 6.0);
  const soundOffScore = scoreOr(critique?.soundOffReadabilityScore, 7.0);
  const voiceScore = scoreOr(critique?.voiceAuthenticityScore, 6.0);
  const origScore = scoreOr(critique?.originalityVsSlopScore, 6.0);
  const beatBonus = run.musicTrack?.beatSynced === true ? 3.5 : 0;

  let retention = 100;
  let cursorSec = 0;
  const points: SceneRetentionPoint[] = [];

  for (let i = 0; i < scenes.length; i++) {
    const sc = scenes[i];
    const startSec = Number(cursorSec.toFixed(2));
    const endSec = Number((cursorSec + sc.durationSec).toFixed(2));
    cursorSec += sc.durationSec;

    let drop = 0;
    let reason = '';

    if (i === 0) {
      const hookLoss = Math.max(8, (10 - hookScore) * 5.2 + (10 - soundOffScore) * 1.8);
      drop = Math.max(6, hookLoss - beatBonus * 0.5);
      reason =
        hookScore >= 7.5
          ? `Strong 0.0s hook (${hookScore}/10) keeps early night scrollers past 3s.`
          : `Hook score (${hookScore}/10) below 7.5 risks fast 2-second thumb skip.`;
    } else {
      const longScenePenalty = sc.durationSec > 6.5 ? (sc.durationSec - 6.5) * 4 : 0;
      const wordCount = typeof sc.onScreenCaption === 'string'
        ? sc.onScreenCaption.trim().split(/\s+/).filter(Boolean).length : 0;
      const denseCaptionPenalty = wordCount > 12 ? (wordCount - 12) * 1.4 : 0;
      const midLoss =
        Math.max(4, (10 - origScore) * 2.1 + (10 - voiceScore) * 1.5) +
        longScenePenalty +
        denseCaptionPenalty -
        beatBonus;
      drop = Math.max(3, midLoss);
      reason =
        sc.beatSynced === true
          ? `Beat-synced cut (${fin(sc.beatCount) ? sc.beatCount : 0} beats · ${sc.durationSec}s) holds pacing rhythm.`
          : sc.durationSec > 6.5
          ? `Long ${sc.durationSec}s hold without beat-sync risks mid-reel drop-off.`
          : `Timed cut (${sc.durationSec}s); retention depends on originality (${origScore}/10).`;
    }

    retention = Math.max(12, Math.round(retention - drop));
    const dropRisk: SceneRetentionPoint['dropRisk'] =
      drop >= 24 ? 'high' : drop >= 13 ? 'moderate' : 'low';

    points.push({
      sceneNumber: Number.isInteger(sc.sceneNumber) ? sc.sceneNumber : i + 1,
      startSec,
      endSec,
      estimatedRetentionPct: retention,
      dropRisk,
      reason,
    });
  }

  return {
    isEstimate: true,
    releaseBarScore,
    meetsReleaseBar,
    estimatedCompletionPct: points[points.length - 1]?.estimatedRetentionPct ?? 0,
    points,
  };
}

/**
 * Generates a curated single-hashtag chooser pack adhering strictly to @dead_deeds max-1-hashtag & zero-hype rules.
 */
function buildSafeHashtagPackInner(run: ReelRun, creatorHandle: string): {
  primaryRecommendedTag: string;
  optionalSinglePickAlternatives: string[];
  ruleNote: string;
} {
  const handleSlug = safeText(creatorHandle, 60)
    && /^@?[A-Za-z0-9_.]+$/.test(creatorHandle.trim())
    ? creatorHandle.replace(/^@/, '').replace(/[^a-zA-Z0-9_]/g, '').toLowerCase()
    : '';
  const validTag = (h: unknown): string | null => {
    if (!cleanText(h, 60) || desktopSensitiveHit(h) || desktopClaimHit(h)) return null;
    const slug = h.replace(/^#+/, '').trim().toLowerCase();
    if (!/^[a-z][a-z0-9_]*$/.test(slug)) return null;
    // Batch 74: #guaranteed / leet / spelled-phone tags never ship.
    if (/guarantee|gu[a4]r[a4]nt[e3]{2}|clearance|cleared/.test(slug)) return null;
    if (/(zero|one|two|three|four|five|six|seven|eight|nine){5,}/.test(slug)) return null;
    if (/(grind|hustle|motivation|viral|fyp|trending)/i.test(slug)) return null;
    return `#${slug}`;
  };
  const runTags = (run && Array.isArray(run.hashtags) ? run.hashtags.slice(0, 30) : [])
    .map(validTag).filter((t): t is string => t !== null);
  const candidates = Array.from(new Set([
    ...runTags,
    ...(handleSlug && !/^\d+$/.test(handleSlug) ? [`#${handleSlug}`] : []),
    '#latenightthoughts',
    '#quietnotes',
    '#midnightscroll',
  ]));
  return {
    primaryRecommendedTag: candidates[0] || '#quietnotes',
    optionalSinglePickAlternatives: candidates.slice(1, 4),
    ruleNote: 'Use at most 1 hashtag on Instagram (Voice DNA rule — never stack hashtags).',
  };
}

function buildClipHandoverPackInner(
  run: ReelRun,
  creatorHandle: string,
  brandKit: BrandKit,
  coverPngIncluded: boolean,
  materials: AssetProvenance[] = []
): Record<string, unknown> {
  const withheld: string[] = [];
  const safeOr = (v: unknown, max: number, field: string): string | null => {
    if (v === undefined || v === null) return null;
    if (safeText(v, max)) return v;
    withheld.push(field);
    return null;
  };
  const safeRun = (run && typeof run === 'object' ? run : {}) as ReelRun;
  // Batch 74: bound scenes BEFORE cut-time expansion (100k scenes
  // previously expanded); over-bound reads blocked/unmeasured.
  const rawScenes = Array.isArray(safeRun.scenes) ? safeRun.scenes : [];
  const scenesBounded = rawScenes.length > 100;
  const scenes = scenesBounded ? [] : rawScenes;
  if (scenesBounded) withheld.push('scenes (over 100-scene bound)');
  const captionOptions = Array.isArray(safeRun.captionOptions) ? safeRun.captionOptions : [];
  const hashtagPack = buildSafeHashtagPack(safeRun, creatorHandle);
  const retention = computeClipRetentionCurve(safeRun);
  const disclosure = correctRunDisclosure(safeRun as Parameters<typeof correctRunDisclosure>[0]);
  const beatCutTimesSec: number[] = [];
  let t = 0;
  let durationsMeasured = scenes.length > 0;
  for (const sc of scenes) {
    beatCutTimesSec.push(Number(t.toFixed(2)));
    if (fin(sc?.durationSec) && sc.durationSec > 0 && sc.durationSec <= 600) t += sc.durationSec;
    else durationsMeasured = false;
  }
  const critiqueOk = critiqueValid(safeRun.critique);
  if (safeRun.critique && !critiqueOk) withheld.push('critique (forged/corrupt scores)');
  const music = safeRun.musicTrack && typeof safeRun.musicTrack === 'object'
    ? safeRun.musicTrack : null;
  const musicLicenceUnknown = music ? licenceUnknownOf(music.licence) : false;
  if (musicLicenceUnknown) withheld.push('music licence (restrictive/unknown)');
  // Duplicate material ids: last-wins in the licence sheet would let
  // an NC twin hide behind a clean row. Dedupe keep-first, flag it.
  const materialsBounded = Array.isArray(materials) && materials.length > 500;
  if (materialsBounded) withheld.push('materials (over 500-row bound)');
  const rawMaterials = Array.isArray(materials) ? materials.slice(0, 500) : [];
  const seenMatIds = new Set<string>();
  let duplicateMaterials = false;
  const dedupedMaterials = rawMaterials.filter((m) => {
    if (!m || typeof m !== 'object' || !cleanText(m.id, 120)) { duplicateMaterials = true; return false; }
    if (seenMatIds.has(m.id)) { duplicateMaterials = true; return false; }
    seenMatIds.add(m.id);
    return true;
  });
  if (duplicateMaterials) withheld.push('duplicate/corrupt material rows');
  const missingSceneAsset = scenes.some((sc) => sc
    && typeof sc.visualAssetId === 'string' && sc.visualAssetId
    && !seenMatIds.has(sc.visualAssetId));
  if (missingSceneAsset) withheld.push('scene visual asset missing from licence sheet');
  const licenceSheet = buildApprovalAssets(
    { ...safeRun, scenes } as ReelRun, dedupedMaterials,
  ).map((a) => {
    const unknown = a.licenceUnknown || licenceUnknownOf(a.licence);
    if (unknown) withheld.push(`licence sheet: ${a.role} licence restrictive/unknown`);
    return {
      role: a.role,
      title: safeText(a.title, 300) ? a.title : 'Title withheld',
      licence: cleanText(a.licence, 300) ? a.licence : 'licence unknown',
      credit: a.credit && safeText(a.credit, 120) ? a.credit : null,
      sourceUrl: a.sourceUrl && cleanText(a.sourceUrl, 500)
        && !credentialUrl(a.sourceUrl) && !desktopSensitiveHit(a.sourceUrl)
        ? a.sourceUrl : null,
      licenceUnknown: unknown,
    };
  });
  const anyLicenceUnknown = musicLicenceUnknown
    || licenceSheet.some((a) => a.licenceUnknown);
  const releaseBlocked = disclosure.blocked || anyLicenceUnknown
    || missingSceneAsset || duplicateMaterials || scenesBounded
    || materialsBounded || !critiqueOk && Boolean(safeRun.critique);
  const sanitizedKit = sanitizeBrandKit(
    (safeRun.brandKitSnapshot ?? brandKit) as Partial<BrandKit>,
    createDefaultBrandKit(),
  );
  const karaokeStyle = ALLOWED_STYLES.includes(safeRun.karaokeStyle as KaraokeCaptionStyleId)
    ? safeRun.karaokeStyle : sanitizedKit.defaultCaptionStyle;
  const youtubeHandover = disclosure.youtubeHandover ?? safeRun.youtubeHandover ?? null;
  const youtubeSafe = youtubeHandover !== null
    && !desktopSensitiveHit(JSON.stringify(youtubeHandover) ?? '');
  if (youtubeHandover !== null && !youtubeSafe) withheld.push('youtubeShortsHandover');
  const disclosureSafe = (v: unknown) => v && typeof v === 'object'
    && !desktopSensitiveHit(JSON.stringify(v) ?? '') ? v : null;

  return {
    exportedAt: new Date().toISOString(),
    creatorHandle: safeOr(creatorHandle, 60, 'creatorHandle'),
    runId: safeOr(safeRun.id, 120, 'runId'),
    title: safeOr(safeRun.title, 300, 'title'),
    approvalStatus: cleanText(safeRun.approvalStatus, 60) ? safeRun.approvalStatus : 'unknown',
    releaseGateBar: '7.2/10 Stranger Critique required (auto-publish OFF)',
    critique: critiqueOk && safeRun.critique
      ? {
          verdict: safeRun.critique.verdict,
          overallScore: validScore(safeRun.critique.overallScore) ? safeRun.critique.overallScore : null,
          hook2SecScore: validScore(safeRun.critique.hook2SecScore) ? safeRun.critique.hook2SecScore : null,
          soundOffReadabilityScore: validScore(safeRun.critique.soundOffReadabilityScore) ? safeRun.critique.soundOffReadabilityScore : null,
          voiceAuthenticityScore: validScore(safeRun.critique.voiceAuthenticityScore) ? safeRun.critique.voiceAuthenticityScore : null,
          originalityVsSlopScore: validScore(safeRun.critique.originalityVsSlopScore) ? safeRun.critique.originalityVsSlopScore : null,
          audioMatchScore: validScore(safeRun.critique.audioMatchScore) ? safeRun.critique.audioMatchScore : null,
          nightComfortScore: validScore(safeRun.critique.nightComfortScore) ? safeRun.critique.nightComfortScore : null,
        }
      : null,
    retentionCurveEstimate: retention,
    captions: captionOptions.slice(0, 20).map((c) => ({
      style: safeOr(c?.label, 120, 'caption label'),
      text: safeOr(c?.text, 500, 'caption text'),
      lintPassed: c?.lintPassed === true,
      lintIssues: Array.isArray(c?.lintIssues)
        ? c.lintIssues.filter((i) => safeText(i, 300)) : [],
    })),
    selectedCaption: safeOr(safeRun.caption, 500, 'selectedCaption'),
    hashtagPack,
    musicAndBeatSync: music
      ? {
          title: safeOr(music.title, 300, 'music title'),
          creatorCredit: safeOr(music.creatorCredit, 120, 'music credit'),
          licence: cleanText(music.licence, 300) ? music.licence : 'licence unknown',
          licenceUnknown: musicLicenceUnknown,
          bpm: fin(music.bpm) && music.bpm > 0 && music.bpm <= 300 ? music.bpm : null,
          beatSynced: music.beatSynced === true,
          cutTimesSec: beatCutTimesSec,
        }
      : {
          note: safeOr(safeRun.audioTrackNote, 500, 'audioTrackNote'),
          licenceUnknown: false,
          cutTimesSec: beatCutTimesSec,
        },
    brandKitApplied: sanitizedKit,
    karaokeStyle,
    coverPngIncluded: coverPngIncluded === true,
    youtubeShortsHandover: youtubeSafe ? youtubeHandover : null,
    aiDisclosure: disclosureSafe(disclosure.aiDisclosure),
    voiceDisclosure: disclosureSafe(disclosure.voiceDisclosure),
    voiceDisclosureBlocked: disclosure.blocked,
    releaseBlocked,
    releaseBlockedReason: disclosure.blocked
      ? 'Voice source unrecognised/unlabelled — do not publish until the voice is identified and disclosed.'
      : anyLicenceUnknown
        ? 'A music/material licence is restrictive or unknown — do not publish commercially until the licence is verified.'
        : scenesBounded || materialsBounded
          ? 'Scene/material rows were over the handover bound and withheld — rebuild with a bounded run before publishing.'
          : missingSceneAsset || duplicateMaterials
          ? 'Licence sheet is incomplete (missing or duplicate material rows) — verify every asset licence before publishing.'
          : safeRun.critique && !critiqueOk
            ? 'Critique scores were corrupt/forged and withheld — re-run critique before release.'
            : null,
    licenceSheet,
    handoverWithheld: Array.from(new Set(withheld)),
    qa: {
      durationSec: durationsMeasured ? Math.round(t * 10) / 10 : 'not measured',
      sceneCount: rawScenes.length,
      resolution:
        safeRun.technicalChecks?.checks?.find((c) => c.id === 'vertical-9-16')?.measuredValue
        ?? 'not measured',
      loudness: safeRun.audioLoudness
        && fin(safeRun.audioLoudness.estimatedLufs)
        && fin(safeRun.audioLoudness.peakDb)
        ? {
            estimatedLufs: safeRun.audioLoudness.estimatedLufs,
            peakDb: safeRun.audioLoudness.peakDb,
            clippedSamples: fin(safeRun.audioLoudness.clippedSamples)
              ? safeRun.audioLoudness.clippedSamples : null,
          }
        : 'not measured',
      critique: critiqueOk && safeRun.critique
        ? { verdict: safeRun.critique.verdict, overallScore: safeRun.critique.overallScore }
        : null,
      coherenceLintPassed: typeof safeRun.coherenceLint?.allPassed === 'boolean'
        ? safeRun.coherenceLint.allPassed : null,
    },
  };
}

export interface LocalAnalyticsSummary {
  totalRuns: number;
  liveRunsCount: number;
  calibrationFixturesCount: number;
  passedCritiqueCount: number;
  failedCritiqueCount: number;
  passRatePct: number | null;
  avgCritiqueScore: number | null;
  totalSpentUsd: number;
  totalSpentInr: number;
  avgCostPerLiveRunUsd: number | null;
  scheduledCount: number;
  postedCount: number;
  loggedOutcomesCount: number;
  /** Runs whose cost/critique was corrupt and excluded, never $0. */
  invalidCostRunsCount: number;
  invalidCritiqueRunsCount: number;
  /** Future-dated runs rejected from live stats, never trended. */
  invalidDateRunsCount: number;
  critiqueTrend: Array<{
    runId: string;
    title: string;
    createdAt: string;
    score: number;
    verdict: 'PASS' | 'FAIL';
    costUsd: number;
  }>;
}

/**
 * Pure local analytics computed strictly from saved workspace runs, outcomes, and schedule items.
 * Never fabricates platform views/impressions.
 */
function computeLocalAnalyticsInner(
  runs: ReelRun[],
  outcomes: PostOutcome[],
  scheduledItems: ScheduledPostItem[]
): LocalAnalyticsSummary {
  const allRuns = (Array.isArray(runs) ? runs.slice(0, 10000) : [])
    .filter((r) => r && typeof r === 'object' && cleanText(r.id, 120));
  // Batch 74: a future createdAt (year-2999 run) is rejected from
  // live stats and counted, never trended as history. An
  // unparseable date keeps the prior withheld-date behaviour.
  const futureDated = (r: ReelRun): boolean => {
    if (typeof r.createdAt !== 'string') return false;
    const t = Date.parse(r.createdAt);
    return Number.isFinite(t) && t > Date.now() + 5 * 60_000;
  };
  const invalidDateRunsCount = allRuns.filter(futureDated).length;
  const datedRuns = allRuns.filter((r) => !futureDated(r));
  const liveRuns = datedRuns.filter((r) => r.id !== 'run-calibration-fail');
  const calibrationFixturesCount = datedRuns.length - liveRuns.length;

  // Garbage verdict / forged score is unmeasured, never passRate 0%.
  const critiquedLive = liveRuns.filter((r) => critiqueValid(r.critique)
    && validScore(r.critique!.overallScore));
  const invalidCritiqueRunsCount = liveRuns.filter((r) => r.critique
    && !critiqueValid(r.critique)).length;
  const passedCritiqueCount = critiquedLive.filter((r) => r.critique!.verdict === 'PASS').length;
  const failedCritiqueCount = critiquedLive.filter((r) => r.critique!.verdict === 'FAIL').length;
  const passRatePct =
    critiquedLive.length > 0 ? Math.round((passedCritiqueCount / critiquedLive.length) * 100) : null;
  const avgCritiqueScore =
    critiquedLive.length > 0
      ? Number((critiquedLive.reduce((acc, r) => acc + r.critique!.overallScore, 0)
          / critiquedLive.length).toFixed(2))
      : null;

  // NaN/negative/implausible cost (1e308) is excluded and counted,
  // never read as $0/-500 and never totalled to null/Infinity.
  const validCostUsd = (v: unknown) => v === undefined || v === null
    || (fin(v) && v >= 0 && v <= 1_000_000);
  const validCostInr = (v: unknown) => v === undefined || v === null
    || (fin(v) && v >= 0 && v <= 100_000_000);
  const invalidCostRunsCount = liveRuns.filter((r) =>
    !validCostUsd(r.totalCostUsd) || !validCostInr(r.totalCostInr)).length;
  const sumCost = (key: 'totalCostUsd' | 'totalCostInr') => liveRuns
    .reduce((acc, r) => acc + ((key === 'totalCostUsd'
      ? validCostUsd(r[key]) : validCostInr(r[key]))
      && fin(r[key]) ? r[key] as number : 0), 0);
  const totalSpentUsd = Number(sumCost('totalCostUsd').toFixed(6));
  const totalSpentInr = Number(sumCost('totalCostInr').toFixed(2));
  const avgCostPerLiveRunUsd =
    liveRuns.length > 0 ? Number((totalSpentUsd / liveRuns.length).toFixed(6)) : null;

  const critiqueTrend = [...critiquedLive]
    .reverse()
    .map((r) => ({
      runId: r.id,
      title: safeText(r.title, 300) ? r.title : 'Title withheld',
      createdAt: cleanText(r.createdAt, 60) && !desktopSensitiveHit(r.createdAt)
        ? r.createdAt : '',
      score: r.critique!.overallScore,
      verdict: r.critique!.verdict,
      costUsd: validCostUsd(r.totalCostUsd) && fin(r.totalCostUsd) ? r.totalCostUsd : 0,
    }));

  const sched = Array.isArray(scheduledItems) ? scheduledItems.slice(0, 10000) : [];
  const scheduledCount = sched.filter((x) => x?.status === 'manual_handover_scheduled').length;
  const postedCount =
    sched.filter((x) => x?.status === 'posted').length +
    liveRuns.filter((r) => r.approvalStatus === 'posted_manually').length;

  return {
    totalRuns: allRuns.length,
    liveRunsCount: liveRuns.length,
    calibrationFixturesCount,
    passedCritiqueCount,
    failedCritiqueCount,
    passRatePct,
    avgCritiqueScore,
    totalSpentUsd,
    totalSpentInr,
    avgCostPerLiveRunUsd,
    scheduledCount,
    postedCount,
    loggedOutcomesCount: Array.isArray(outcomes) ? Math.min(outcomes.length, 10000) : 0,
    invalidCostRunsCount,
    invalidCritiqueRunsCount,
    invalidDateRunsCount,
    critiqueTrend,
  };
}

function parseBatchTopicsInputInner(rawMultiline: string): string[] {
  if (typeof rawMultiline !== 'string' || rawMultiline.length > 10000) return [];
  return rawMultiline
    .split(/\r?\n/)
    .map((line) => line.replace(/^[-*•\d.)\s]+/, '').trim())
    .filter((line) => line.length >= 4 && line.length <= 200
      && !INVISIBLE_RE.test(line) && !desktopSensitiveHit(line)
      && !desktopClaimHit(line)
      && !INJECTION_RE.test(line) && !/\[.*\]|placeholder|lorem|todo/i.test(line))
    .slice(0, 20);
}

// Batch 74: getter/proxy input fails closed, never throws.
export function desktopSensitiveHit(...args: Parameters<typeof desktopSensitiveHitInner>): ReturnType<typeof desktopSensitiveHitInner> {
  try { return desktopSensitiveHitInner(...args); } catch { return true; }
}
export function computeWordTimings(...args: Parameters<typeof computeWordTimingsInner>): ReturnType<typeof computeWordTimingsInner> {
  try { return computeWordTimingsInner(...args); } catch { return []; }
}
export function computeKaraokeWordTimings(...args: Parameters<typeof computeKaraokeWordTimingsInner>): ReturnType<typeof computeKaraokeWordTimingsInner> {
  try { return computeKaraokeWordTimingsInner(...args); } catch { return { timings: [], source: 'estimated_spread', alignedWords: 0, interpolatedWords: 0, reason: 'Karaoke timings withheld: corrupt/unreadable input.' }; }
}
export function createDefaultBrandKit(...args: Parameters<typeof createDefaultBrandKitInner>): ReturnType<typeof createDefaultBrandKitInner> {
  try { return createDefaultBrandKitInner(...args); } catch { return { backgroundHex: '#0D0D0D', textHex: '#FFFFFF', accentHex: '#E5E5E5', scrimOpacity: 0.58, fontFamily: 'Inter', safeZonePreset: 'instagram_reels_standard', defaultCaptionStyle: 'quiet_11pm', defaultMusicMood: 'cinematic', updatedAt: new Date(0).toISOString() }; }
}
export function sanitizeBrandKit(...args: Parameters<typeof sanitizeBrandKitInner>): ReturnType<typeof sanitizeBrandKitInner> {
  try { return sanitizeBrandKitInner(...args); } catch { return createDefaultBrandKitInner(); }
}
export function buildSavedReelsPromptContext(...args: Parameters<typeof buildSavedReelsPromptContextInner>): ReturnType<typeof buildSavedReelsPromptContextInner> {
  try { return buildSavedReelsPromptContextInner(...args); } catch { return ''; }
}
export function computeReframeCropBox(...args: Parameters<typeof computeReframeCropBoxInner>): ReturnType<typeof computeReframeCropBoxInner> {
  try { return computeReframeCropBoxInner(...args); } catch { return { x: 0, y: 0, width: 0, height: 0 }; }
}
export function computeClipRetentionCurve(...args: Parameters<typeof computeClipRetentionCurveInner>): ReturnType<typeof computeClipRetentionCurveInner> {
  try { return computeClipRetentionCurveInner(...args); } catch { return { isEstimate: true, releaseBarScore: 7.2, meetsReleaseBar: false, estimatedCompletionPct: 0, points: [] }; }
}
export function buildSafeHashtagPack(...args: Parameters<typeof buildSafeHashtagPackInner>): ReturnType<typeof buildSafeHashtagPackInner> {
  try { return buildSafeHashtagPackInner(...args); } catch { return { primaryRecommendedTag: '#quietnotes', optionalSinglePickAlternatives: [], ruleNote: 'Use at most 1 hashtag on Instagram (Voice DNA rule — never stack hashtags).' }; }
}
export function buildClipHandoverPack(...args: Parameters<typeof buildClipHandoverPackInner>): ReturnType<typeof buildClipHandoverPackInner> {
  try { return buildClipHandoverPackInner(...args); } catch { return { releaseBlocked: true, releaseBlockedReason: 'Handover withheld — corrupt/unreadable input; do not publish from it.', licenceSheet: [], handoverWithheld: ['handover (corrupt/unreadable input)'], autoPublish: false }; }
}
export function computeLocalAnalytics(...args: Parameters<typeof computeLocalAnalyticsInner>): ReturnType<typeof computeLocalAnalyticsInner> {
  try { return computeLocalAnalyticsInner(...args); } catch { return { totalRuns: 0, liveRunsCount: 0, calibrationFixturesCount: 0, passedCritiqueCount: 0, failedCritiqueCount: 0, passRatePct: null, avgCritiqueScore: null, totalSpentUsd: 0, totalSpentInr: 0, avgCostPerLiveRunUsd: null, scheduledCount: 0, postedCount: 0, loggedOutcomesCount: 0, invalidCostRunsCount: 0, invalidCritiqueRunsCount: 0, invalidDateRunsCount: 0, critiqueTrend: [] }; }
}
export function parseBatchTopicsInput(...args: Parameters<typeof parseBatchTopicsInputInner>): ReturnType<typeof parseBatchTopicsInputInner> {
  try { return parseBatchTopicsInputInner(...args); } catch { return []; }
}
