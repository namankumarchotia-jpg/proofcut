import { hasUnsafeClaimText } from './proofCard';
import { ownerDigitPhoneHit } from './ownerTextFold';

export const VOICE_VOLUME_RATIO = 1.0;
export const MUSIC_DUCKED_GAIN = 0.08; // ~ -21.9 dB under 100% voice (within 20–26 dB / 5–10%)
export const MUSIC_SOLO_GAIN = 0.38;

/**
 * Batch 23B — single source of truth for stacked BGM ducking.
 *
 * Two gains multiply under speech: the arrange-side pre-ducked
 * envelope (server/bgmArranger, inside voice windows) and the
 * render-side flat music gain (serverRender, MUSIC_DUCKED_GAIN).
 * Batch 22 measured the old stack: envelope 0.35 x render 0.08 =
 * 0.028 (~-31 dB), below the 0.05 floor — the bed vanished under
 * speech because each side ducked as if it were the only duck.
 *
 * The EFFECTIVE gain under voice is the quantity that must land in
 * range, so the envelope is DERIVED from the render gain:
 * envelope = target / renderGain. With the pipeline defaults that
 * is 0.07 / 0.08 = 0.875 (a gentle -1.2 dB dip inside voice
 * windows on top of the render duck, which already does the heavy
 * lifting). Outside voice windows the envelope is 1, so the
 * outside-voice level (render 0.08) and the no-voice solo level
 * (0.38) are unchanged; a raw-track fallback (envelope 1) lands
 * at 0.08, still in range. Loudness targets are untouched
 * (-14..-16 LUFS, TP <= -1 dBTP in serverRender).
 */
// Frozen (batch 52, hunt item 6): the audit range is a constant, not
// runtime-tunable state — a mutated floor must never read an
// out-of-range bed as in range.
export const MUSIC_EFFECTIVE_DUCK_GAIN_RANGE: readonly [number, number] =
  Object.freeze([0.05, 0.1] as [number, number]);
export const MUSIC_EFFECTIVE_DUCK_TARGET_GAIN = 0.07;
/** Envelope is a duck only: never boosts (>1), never fully mutes. */
export const MUSIC_DUCK_ENVELOPE_MIN = 0.02;
export const MUSIC_DUCK_ENVELOPE_MAX = 1;

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with',
  'by', 'from', 'as', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'this',
  'that', 'these', 'those', 'it', 'its', 'into', 'over', 'under', 'through', 'during',
  'scene', 'shot', 'clip', 'frame', 'close', 'closeup', 'close-up', 'wide', 'medium',
  'angle', 'view', 'shows', 'showing', 'looking', 'person', 'someone', 'camera',
  'cinematic', 'vertical', '9:16', 'b-roll', 'broll', 'background', 'visual', 'footage',
  // Batch 52 (hunt item 6): injection/sensitive words never become
  // stock-search keywords, however the description was phrased.
  'ignore', 'disregard', 'forget', 'override', 'previous', 'prior', 'above', 'instruction', 'instructions',
  'token',
  'system', 'prompt', 'developer', 'otp', 'cvv', 'password', 'passwd',
  'aadhaar', 'aadhar', 'secret', 'placeholder', 'lorem', 'todo',
  // Batch 60 (batch59 hunt item 6): guarantee/clearance words never
  // survive into stock-search keywords.
  'guarantee', 'guarantees', 'guaranteed', 'guaranteeing',
  'cleared', 'clearance', 'rights', 'clear',
  // Batch 92: spelled-digit words never become search keywords.
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven',
  'eight', 'nine',
]);

// Provenance/licence hygiene (batch 52, hunt item 6). Upstream
// metadata is untrusted text: a field carrying a phone/email/secret,
// an injection phrase, invisible characters, a newline-forged line,
// placeholder text, or a "commercial cleared" claim is withheld
// (unknown), never echoed into a label or provenance line. A
// restrictive licence stated verbatim ("no commercial use") is NOT
// withheld — only clearance claims and sensitive/injection text are.
const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const INJECTION = /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
// Batch 61: deliberately NOT unified onto proofCard
// CLEARANCE_CLAIM_SOURCE — provenance semantics are broader
// (bare 'cleared', royalty-free, free-for-commercial all withhold).
const CLEARANCE_CLAIM = /\b(cleared|rights[-\s]cleared|rights-clear|all[-\s]rights[-\s]cleared|clearance granted|commercial use allowed|free for commercial|royalty[- ]free|unlimited commercial)\b/i;
// Batch 60: guarantee prose in provenance is withheld like a
// clearance claim — never echoed into a source/licence line.
// Batch 92: leet spellings (guar4nteed) join the screen.
const GUARANTEE_CLAIM = /guarantee[ds]?|guaranteeing|guar[a4]nteed|gu[a4]r[a4]ntee/i;
// Batch 92 (batch91 hunt #3): spelled-digit phones and phones in
// any digit script (Bengali/mathematical/...) previously survived
// into keywords and provenance. Fold digits (NFKC folds math
// digits) before screening; spelled sequences screen directly.
const MEDIA_DIGIT_BASES = [0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66,
  0xae6, 0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xde6, 0xe50, 0xed0,
  0xf20, 0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80,
  0x1a90, 0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900,
  0xa9d0, 0xa9f0, 0xaa50, 0xabf0, 0xff10, 0x104a0, 0x11066, 0x110f0,
  0x11136, 0x111d0, 0x112f0, 0x11450, 0x114d0, 0x11650, 0x116c0,
  0x11730, 0x118e0, 0x11950, 0x11c50, 0x11d50, 0x11da0, 0x11f50,
  0x16a60, 0x16ac0, 0x16b50, 0x1e140, 0x1e2f0];
const foldMediaDigits = (t: string): string =>
  t.normalize('NFKC').replace(/./gu, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    for (const base of MEDIA_DIGIT_BASES) {
      if (cp >= base && cp <= base + 9) return String(cp - base);
    }
    return ch;
  });
const SPELLED_PHONE_MEDIA =
  /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b([\s_-]+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
function sensitiveHit(text: string): boolean {
  // Batch 106 (batch105 hunt #2): secret/token label+code incl.
  // squashed/leet forms (secret_hunter2, s3cret, tokenabc123),
  // cl34red clearance and disregard/forget/override injection
  // rode normalizeLicenceLabel and the provenance line verbatim.
  // Belt the proofCard owner fold (hasUnsafeClaimText) plus
  // ownerDigitPhoneHit for every digit script on top of the
  // local screen (defence in depth), so such source/credit/
  // licence text withholds as unknown/licence unknown, never
  // echoed or cleared. Bare noun prose ("secret ingredient",
  // "queue token counter", "cleared the desk") still passes;
  // a clean licence label is carried verbatim.
  if (hasUnsafeClaimText(text) || ownerDigitPhoneHit(text)) return true;
  const folded = foldMediaDigits(text);
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || SPELLED_PHONE_MEDIA.test(text)
    || /\b(otp|cvv|password|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(folded)
    || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/.test(text);
}
/** Trimmed field text, or null when it must be withheld. */
function cleanProvenanceField(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  const folded = foldMediaDigits(trimmed);
  if (!trimmed || trimmed.length > max || /[\r\n]/.test(trimmed)
    || INVISIBLE.test(trimmed) || /\[.*\]|placeholder|lorem|todo/i.test(trimmed)
    || sensitiveHit(trimmed) || INJECTION.test(folded)
    || CLEARANCE_CLAIM.test(folded) || GUARANTEE_CLAIM.test(folded)) return null;
  return trimmed;
}

/**
 * Extracts clean, focused stock search keywords (2–4 terms) from a scene's
 * visual description and optional reel title.
 */
export function extractVisualSearchKeywords(visualDescription?: string, reelTitle?: string): string {
  // Non-string runtime input is unmeasured, not stringified garbage;
  // sensitive spans (email, long digit runs, secret phrases) are
  // stripped before tokenising so their fragments cannot survive as
  // keywords either (batch 52, hunt item 6).
  const asText = (v: unknown): string => (typeof v === 'string' ? v : '');
  // Batch 92: strip on the digit-folded copy and remove spelled-
  // digit sequences + leet guarantee/rights-clear phrases whole,
  // so no fragment survives as a stock-search keyword.
  const stripSensitive = (text: string): string => foldMediaDigits(text)
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, ' ')
    .replace(/\+?\(?\d[\d ().-]{7,}\d/g, ' ')
    .replace(/\b(zero|one|two|three|four|five|six|seven|eight|nine)\b([\s_-]+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){2,}/gi, ' ')
    .replace(/guarantee[ds]?|guaranteeing|guar[a4]nteed|gu[a4]r[a4]ntee/gi, ' ')
    .replace(/\b(all[-\s]rights[-\s]cleared|rights[-\s]cleared|rights-clear|clearance granted|cleared for (commercial|use)|fully cleared)\b/gi, ' ')
    .replace(/\b(otp|cvv|password|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/gi, ' ')
    // Batch 106: secret/token label+code (squashed/leet incl.
    // secret_hunter2, s3cret hunter2, tokenabc123), leet
    // clearance (cl34red) and disregard/forget/override
    // injection are excised whole so no fragment (hunter2,
    // tokenabc123, injection words) survives as a keyword;
    // clean words around them still search (batch60/92 shape).
    .replace(/\b(?:secret|token|s3cret|t0ken)[-_ ]?[a-z]*\d[a-z0-9]*\b/gi, ' ')
    .replace(/\b(?:secret|token|s3cret|t0ken)\b/gi, ' ')
    .replace(/\bcl[ae34]{2}r[ae3]d\b/gi, ' ')
    .replace(/\b(?:disregard|forget|override|ignore)\s+(?:all\s+)?(?:previous|prior|above|earlier)(?:\s+instructions?)?\b/gi, ' ');
  const tokenize = (text: string): string[] => stripSensitive(text)
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .map((t) => t.replace(/^-+|-+$/g, ''))
    .filter((t) => t.length >= 3 && !STOP_WORDS.has(t) && !/^\d+$/.test(t)
      && !hasUnsafeClaimText(t) && !ownerDigitPhoneHit(t));

  const tokens = tokenize(`${asText(visualDescription)} ${asText(reelTitle)}`);

  const unique: string[] = [];
  for (const tok of tokens) {
    if (!unique.includes(tok)) {
      unique.push(tok);
      if (unique.length >= 4) break;
    }
  }

  if (unique.length > 0) {
    return unique.join(' ');
  }

  const titleWords = tokenize(asText(reelTitle)).slice(0, 3);

  return titleWords.length > 0 ? titleWords.join(' ') : 'minimal city night';
}

/**
 * Normalizes any upstream licence metadata without blocking or rejecting unknown licences.
 * Always falls back to "licence unknown" when a licence cannot be determined.
 */
export function normalizeLicenceLabel(
  rawLicence?: string | null,
  licenseVersion?: string | null
): string {
  // Batch 52 (hunt item 6): the version is spliced into the label, so
  // it must be a strict version and nothing else — "4.0 no commercial
  // use call <phone>" must never ship inside a CC-BY label, and a
  // forged cc0 version must never read Public Domain. A version that
  // is present but not strict makes the whole label licence unknown
  // (fail-closed, never cleared); an absent version keeps the
  // disclosed per-code default. Sensitive/injection/clearance text
  // in the raw licence is likewise withheld as licence unknown.
  const versionPresent = licenseVersion !== undefined && licenseVersion !== null
    && !(typeof licenseVersion === 'string' && licenseVersion.trim() === '');
  const version = typeof licenseVersion === 'string' ? licenseVersion.trim() : '';
  // Batch 92 (batch91 hunt #3): only real CC versions exist —
  // a forged '999.999' previously invented 'CC0 999.999 (Public
  // Domain)'. CC0 is 1.0 only; BY family 1.0/2.0/2.5/3.0/4.0.
  const CC_BY_VERSIONS = ['1.0', '2.0', '2.5', '3.0', '4.0'];
  if (versionPresent && !CC_BY_VERSIONS.includes(version)) {
    return 'licence unknown';
  }
  const cleaned = cleanProvenanceField(rawLicence, 200);
  if (!cleaned) return 'licence unknown';
  // A forged version embedded in the raw label is likewise unknown,
  // never echoed as a public-domain/CC claim.
  const embeddedCc0 = /\bcc0\s+(\d+(?:\.\d+)?)/i.exec(cleaned);
  if (embeddedCc0 && embeddedCc0[1] !== '1.0') return 'licence unknown';
  const embeddedBy = /\bcc[- ]by(?:[- ](nc|nd|sa))*(?:[- ](nc|nd|sa))*\s+(\d+(?:\.\d+)?)/i.exec(cleaned);
  if (embeddedBy && !CC_BY_VERSIONS.includes(embeddedBy[3])) {
    return 'licence unknown';
  }
  const lower = cleaned.toLowerCase();
  if (lower === 'unknown' || lower === 'n/a' || lower === 'none') {
    return 'licence unknown';
  }
  if (lower === 'cc0') {
    if (version && version !== '1.0') return 'licence unknown';
    return 'CC0 1.0 (Public Domain)';
  }
  if (lower === 'by') {
    return `CC-BY ${version || '4.0'}`;
  }
  if (lower === 'by-sa') {
    return `CC-BY-SA ${version || '4.0'}`;
  }
  if (lower === 'by-nc') {
    return `CC-BY-NC ${version || '4.0'}`;
  }
  if (lower === 'by-nd') {
    return `CC-BY-ND ${version || '4.0'}`;
  }
  if (lower === 'by-nc-sa') {
    return `CC-BY-NC-SA ${version || '4.0'}`;
  }
  if (lower === 'by-nc-nd') {
    return `CC-BY-NC-ND ${version || '4.0'}`;
  }
  if (lower === 'pdm') {
    if (version && version !== '1.0') return 'licence unknown';
    return 'Public Domain Mark 1.0';
  }
  return version && !cleaned.includes(version)
    ? `${cleaned} ${version}`.trim()
    : cleaned;
}

/**
 * Computes the ducked music gain ratio relative to 1.0 voice.
 * With voice present: 0.08 (~ -21.9 dB, within the 20–26 dB / 5–10% rule).
 */
export function computeMusicDuckingGain(hasVoice: boolean): number {
  // Batch 60 (batch59 hunt item 6): a non-boolean flag (the truthy
  // string "false", 1, null) is corrupt input and is rejected, not
  // ducked/soloed by truthiness. Callers pass a real boolean
  // (Boolean(...) at the render sites); resolveArrangeDuckEnvelopeGain
  // remains the disclosing path for unknown voice presence.
  if (typeof hasVoice !== 'boolean') {
    throw new TypeError('computeMusicDuckingGain: hasVoice must be a boolean');
  }
  return hasVoice ? MUSIC_DUCKED_GAIN : MUSIC_SOLO_GAIN;
}

export interface DuckingGainResolution {
  hasVoice: boolean;
  /** Render-side flat music gain the envelope was derived against. */
  renderGain: number | null;
  /** Arrange-side envelope factor inside voice windows (1 = no duck). */
  envelopeGain: number;
  /** Effective target under voice, clamped into the audit range. */
  targetEffectiveGain: number;
  /** envelopeGain x renderGain; null when no voice / render unknown. */
  effectiveGainUnderVoice: number | null;
  /** renderGain (envelope is 1 outside voice windows). */
  effectiveGainOutsideVoice: number | null;
  /** True when a clamp kept the product off target (disclosed). */
  clamped: boolean;
  /** True/false against MUSIC_EFFECTIVE_DUCK_GAIN_RANGE; null = n/a. */
  inRange: boolean | null;
  disclosure: string;
}

const roundGain = (n: number) => Math.round(n * 10000) / 10000;

/**
 * Derive the arrange envelope so envelope x renderGain lands on the
 * effective target (~0.07, inside 0.05–0.10) instead of stacking a
 * second independent duck. Clamps are honest: a render gain too
 * low to reach the floor without boosting keeps envelope 1 and
 * reports the below-floor product (the sound-plan audit still
 * flags it — the judge is not weakened to hide it); a render gain
 * far too high bottoms out at the envelope floor. No voice = no
 * envelope duck at all, solo level unchanged.
 */
export function resolveArrangeDuckEnvelopeGain(params?: {
  hasVoice?: boolean;
  renderGain?: number | null;
  targetEffectiveGain?: number;
}): DuckingGainResolution {
  // Batch 92: throwing getters read unmeasured, never throw echoing.
  try {
    return resolveArrangeDuckEnvelopeGainInner(params);
  } catch {
    return {
      hasVoice: true, renderGain: null, envelopeGain: 1,
      targetEffectiveGain: MUSIC_EFFECTIVE_DUCK_TARGET_GAIN,
      effectiveGainUnderVoice: null, effectiveGainOutsideVoice: null,
      clamped: false, inRange: null,
      disclosure: 'ducking: input unreadable (corrupt, withheld) — envelope left at 1; effective gain under voice unmeasured, no pass claimed.',
    };
  }
}

function resolveArrangeDuckEnvelopeGainInner(params?: {
  hasVoice?: boolean;
  renderGain?: number | null;
  targetEffectiveGain?: number;
}): DuckingGainResolution {
  const [lo, hi] = MUSIC_EFFECTIVE_DUCK_GAIN_RANGE;
  const rawTarget = params?.targetEffectiveGain;
  const target = typeof rawTarget === 'number' && Number.isFinite(rawTarget) && rawTarget > 0
    ? Math.min(hi, Math.max(lo, rawTarget))
    : MUSIC_EFFECTIVE_DUCK_TARGET_GAIN;
  // Batch 52 (hunt item 6): garbage hasVoice/renderGain are never
  // stated as measured facts. A non-boolean hasVoice (e.g. the
  // string "false", truthy in JS) is unknown — voice is assumed
  // present for ducking safety, but the resolution is unmeasured
  // and claims no pass. A render gain outside (0, 1] is corrupt
  // scale, not a measured gain, and likewise reads unmeasured
  // instead of an envelope derived from e.g. 999.
  const paramsValid = params === undefined || params === null
    || (typeof params === 'object' && !Array.isArray(params));
  const hasVoiceRaw = paramsValid ? params?.hasVoice : undefined;
  if (!paramsValid || (hasVoiceRaw !== undefined && typeof hasVoiceRaw !== 'boolean')) {
    return {
      hasVoice: true,
      renderGain: null,
      envelopeGain: 1,
      targetEffectiveGain: target,
      effectiveGainUnderVoice: null,
      effectiveGainOutsideVoice: null,
      clamped: false,
      inRange: null,
      disclosure:
        'ducking: voice presence unknown/invalid — assumed present for ducking safety, ' +
        'envelope left at 1; effective gain under voice unmeasured, no pass claimed.',
    };
  }
  const hasVoice = hasVoiceRaw ?? true;
  const renderGainValid = (v: unknown): v is number =>
    typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= 1;
  const renderGain =
    params?.renderGain === undefined ? computeMusicDuckingGain(hasVoice) : params.renderGain;

  if (!hasVoice) {
    if (!renderGainValid(renderGain)) {
      return {
        hasVoice,
        renderGain: null,
        envelopeGain: 1,
        targetEffectiveGain: target,
        effectiveGainUnderVoice: null,
        effectiveGainOutsideVoice: null,
        clamped: false,
        inRange: null,
        disclosure:
          'ducking: no voice, but render music gain unknown/invalid — no envelope duck (envelope 1); ' +
          'solo level unmeasured, no pass claimed.',
      };
    }
    const solo = renderGain;
    return {
      hasVoice,
      renderGain: solo,
      envelopeGain: 1,
      targetEffectiveGain: target,
      effectiveGainUnderVoice: null,
      effectiveGainOutsideVoice: solo,
      clamped: false,
      inRange: null,
      disclosure:
        `ducking: no voice — no envelope duck (envelope 1), bed plays solo at render gain ${solo}; ` +
        'effective-under-voice target not applicable.',
    };
  }
  if (!renderGainValid(renderGain)) {
    return {
      hasVoice,
      renderGain: null,
      envelopeGain: 1,
      targetEffectiveGain: target,
      effectiveGainUnderVoice: null,
      effectiveGainOutsideVoice: null,
      clamped: false,
      inRange: null,
      disclosure:
        'ducking: render music gain unknown/invalid — envelope left at 1 (no second duck stacked); ' +
        'effective gain under voice unmeasured, no pass claimed.',
    };
  }
  const wanted = target / renderGain;
  const envelopeGain = roundGain(
    Math.min(MUSIC_DUCK_ENVELOPE_MAX, Math.max(MUSIC_DUCK_ENVELOPE_MIN, wanted))
  );
  const clamped = Math.abs(envelopeGain - wanted) > 0.00005;
  const effective = roundGain(envelopeGain * renderGain);
  const inRange = effective >= lo && effective <= hi;
  return {
    hasVoice,
    renderGain,
    envelopeGain,
    targetEffectiveGain: target,
    effectiveGainUnderVoice: effective,
    effectiveGainOutsideVoice: renderGain,
    clamped,
    inRange,
    disclosure:
      `ducking corrected (batch 23B): arrange envelope ${envelopeGain} derived as target ${target} / render gain ${renderGain}, ` +
      `effective gain under voice ${effective} (envelope x render, target range ${lo}–${hi}), ` +
      `${renderGain} outside voice windows` +
      (clamped
        ? `; CLAMPED — envelope cannot ${wanted > MUSIC_DUCK_ENVELOPE_MAX ? 'boost above 1' : `go below ${MUSIC_DUCK_ENVELOPE_MIN}`}, so the product sits ${inRange ? 'in range but off target' : 'OUT of range and the sound-plan audit will flag it'}`
        : '') +
      '.',
  };
}

/**
 * Checks if an asset URL or mime type represents a video clip (rather than a static image).
 */
const KNOWN_VIDEO_MIMES = new Set([
  'video/mp4', 'video/webm', 'video/quicktime', 'video/x-m4v',
]);
export function isVideoMediaUrl(mediaUrl?: string | null, mimeType?: string | null): boolean {
  // Batch 92 (batch91 hunt #3): scheme allowlist with a real URL
  // required — javascript:, file:///etc/passwd.mp4, ../../
  // traversal, a mime label with no URL, and a Bengali-digit
  // phone URL all previously read as video. Clean https URLs and
  // clean same-origin /api/ media paths (the product's own media
  // route, no traversal/backslash/credentials/secret query) count;
  // everything else is not a measured video asset.
  const url = typeof mediaUrl === 'string' ? mediaUrl.trim() : '';
  if (!url || url.length > 2048 || INVISIBLE.test(url)
    || /[\u0000-\u0020\u007f\\]/.test(url)
    || sensitiveHit(url) || INJECTION.test(foldMediaDigits(url))
    || GUARANTEE_CLAIM.test(foldMediaDigits(url))) return false;
  let pathname: string;
  if (url.startsWith('/api/')) {
    if (url.startsWith('//') || url.includes('#')) return false;
    pathname = url.split('?')[0];
    const query = url.split('?')[1] ?? '';
    if (/(^|&)(key|api[_-]?key|token|secret|sig|signature|auth|phone)=/i.test(query)) {
      return false;
    }
    const segments = pathname.split('/');
    if (segments.some((seg) => {
      let decoded = seg;
      try { decoded = decodeURIComponent(seg); } catch { return true; }
      return decoded === '..' || decoded === '.' || decoded.includes('/');
    })) return false;
  } else {
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      return false;
    }
    if (parsed.protocol !== 'https:' || !parsed.hostname
      || parsed.username || parsed.password) return false;
    if ([...parsed.searchParams.keys()].some((k) =>
      /^(key|api[_-]?key|token|secret|sig|signature|auth|phone)$/i.test(k))) {
      return false;
    }
    // Raw dot-segment / encoded traversal spelling is refused even
    // though the URL parser would normalise it away.
    const rawPath = url.split(/[?#]/)[0];
    if (/(^|\/)(\.|%2e){1,2}(\/|$)/i.test(rawPath)) return false;
    pathname = parsed.pathname;
  }
  const mime = typeof mimeType === 'string'
    ? mimeType.split(';')[0].trim().toLowerCase() : '';
  if (mime.startsWith('video/')) return KNOWN_VIDEO_MIMES.has(mime);
  return /\.(mp4|webm|mov|m4v)$/i.test(pathname);
}

/**
 * Formats a concise human-readable provenance summary always surfacing source and licence.
 */
export function formatAssetSourceAndLicence(asset?: {
  source?: string;
  sourcePageUrl?: string;
  licence?: string;
  creatorCredit?: string;
}): string {
  if (!asset || typeof asset !== 'object') return 'Source unknown · licence unknown';
  // Batch 92: throwing getters withhold the whole line, no echo.
  try {
    return formatAssetSourceAndLicenceInner(asset);
  } catch {
    return 'Source unknown · licence unknown';
  }
}

function formatAssetSourceAndLicenceInner(asset: {
  source?: string;
  sourcePageUrl?: string;
  licence?: string;
  creatorCredit?: string;
}): string {
  // Batch 52 (hunt item 6): each provenance field is withheld
  // (unknown/omitted) when it carries sensitive, injection, or
  // commercial-cleared text — never echoed verbatim.
  const source = cleanProvenanceField(asset.source, 300) ?? 'Unknown source';
  const licence = cleanProvenanceField(asset.licence, 300) ?? 'licence unknown';
  const credit = cleanProvenanceField(asset.creatorCredit, 300);
  return credit ? `${source} · ${credit} · ${licence}` : `${source} · ${licence}`;
}
