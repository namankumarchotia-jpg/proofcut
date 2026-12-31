/**
 * Generation quality guards (PR-A, from the 8 Dec 2026 live reel
 * "Index Funds: The Slow Engine": 17.7s, 4 scenes at 4.6–5.2s despite a
 * learned Vivian Tu style of ~2.8s/shot, Stranger Critique 5.2/10 FAIL,
 * coherence lint L1 FAIL on Scene 4, vision FAILED on every provider).
 *
 * Root causes this module fixes deterministically — no extra LLM call:
 *  1. Learned pacing was prompt text only. Stage 2 hardcoded "4 tight
 *     scenes (total 16–26s)", durations were INTEGERs clamped 3–8s, and
 *     the voice re-time then set final lengths from long voice lines.
 *     Here pacing becomes a plan (scene count + per-scene seconds + a
 *     voice word budget) enforced on the draft BEFORE visual sourcing
 *     and TTS, so the spoken lines themselves fit the learned cut rate.
 *  2. A lint failure blocked approval with no repair attempt. Safe,
 *     deterministic failures (L1 timing, L4 recipe craft, T1 transition
 *     fit, C1 caption/voice) are repaired once and re-linted; failures
 *     that cannot be fixed without inventing evidence (L2/L3/L5/L6)
 *     stay blocking with their reason.
 *  3. Caption/voice rules were prompt-only: on-screen text could copy
 *     the voiceover and voiceover could contain digits. Both are now
 *     detected and repaired (digits spelled out, copied caption replaced
 *     from the scene's concrete nouns) or flagged via lint rule C1.
 *  4. Vision failing on every provider surfaced as FAILED noise. It now
 *     degrades to the honest label "vision unavailable — skipped" and
 *     never invents a visual score.
 *
 * Hard rules preserved: never auto-post (human approval gate untouched),
 * voiceover != on-screen text, no digits in voiceover, captions are
 * never read aloud, no invented metrics, free providers first.
 */
import type { ReelScene } from '../types/studio';
import type { CoherenceLintReport } from './coherenceLint';
import { CAPTION_STYLE_MOODS, type ReelRecipe } from './reelRecipe';
import { getTransitionDurationSec } from './editingEffects';
import { sharpestPhrase } from './captionLint';
import {
  CLEARANCE_CLAIM_SOURCE, hasSensitiveIdentifier,
  hasUnsafeClaimText, stripInvisibleControls,
} from './proofCard';
import {
  ownerClaimLabelUnsafe, ownerDigitScriptPhoneHit,
} from './ownerTextFold';

/** Existing pipeline clamp for learned pacing (Studio + applyLearnedStyleToRecipe). */
export const PACING_MIN_SCENE_SEC = 1.5;
export const PACING_MAX_SCENE_SEC = 8.5;
/** Target reel length when a learned style drives pacing. */
export const PACING_TARGET_TOTAL_SEC = 24;
export const PACING_TOTAL_RANGE_SEC: readonly [number, number] = Object.freeze([20, 30]);
export const PACING_MIN_SCENES = 3;
export const PACING_MAX_SCENES = 12;
/**
 * Spoken words that fit one scene at a natural pace. This is a planning
 * budget, not a measured metric: ~2.4 words/sec keeps a 2.8s scene to
 * ~7 spoken words so TTS does not stretch the cut back to ~5s.
 */
export const VOICE_WORDS_PER_SEC = 2.4;

export const VISION_SKIPPED_LABEL = 'vision unavailable — skipped';

const round2 = (n: number): number => Math.round(n * 100) / 100;
const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));
const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
export const wordTokens = (text: string): string[] =>
  str(text).toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
const wordsOf = (text: string): string[] => str(text).trim().split(/\s+/).filter(Boolean);

// Batch 71A owner fix (batch70 hunt #2): a phone number was
// spelled into the spoken line keeping guarantee/clearance
// text, guarantee captions and NaN durations survived repair,
// and phone lines survived pacing — all unbounded. Screening
// folds NFKC, invisible controls and separator/spaced-letter
// evasions; unsafe scene text is withheld (blanked, flagged),
// NaN/corrupt durations read unmeasured (0), counts/lengths
// are bounded. Bare licence data (e.g. "CC BY-NC") is not a
// clearance claim and stays verbatim, never cleared.
const INVISIBLE_B71 = /[\u0000-\u001f\u007f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const CLAIM_B71 = new RegExp(`\\bguarantee[ds]?\\b|${CLEARANCE_CLAIM_SOURCE}`, 'i');
const INJECTION_B71 = /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool call)\s*>/i;
function unsafeSceneTextB71(v: unknown, max: number): boolean {
  if (typeof v !== 'string' || v.length > max) return true;
  // Batch 104 (batch103 hunt #2): guaranteeing, cl34red and
  // disregard/forget/override injection survived repair verbatim
  // in voice/caption/visual fields (the local claim/injection
  // patterns only read guarantee[ds]/plain clearance/ignore).
  // Belt proofCard hasUnsafeClaimText (which itself belts the
  // batch103 ownerClaimLabelUnsafe owner fold); its currency-
  // anchored figure exemption is deliberately preserved (no
  // lumped digit-phone belt here). Bare noun prose still passes.
  if (hasUnsafeClaimText(v)) return true;
  if (INVISIBLE_B71.test(v.replace(/\t/g, ''))) return true;
  const folded = stripInvisibleControls(v.normalize('NFKC'))
    .replace(/[-_/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\b(?:[a-z] )+[a-z]\b/gi, (m) => m.replace(/ /g, ''));
  if (hasSensitiveIdentifier(v) || CLAIM_B71.test(folded) || INJECTION_B71.test(folded)
    || /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || /\b(otp|cvv|password|passwd|aadhaar|aadhar|pan card|account number|card number|api key)\b/i.test(folded)
    || /\b(secret|token|api key)\b\s*[:=]\s*\S+/i.test(folded)) return true;
  for (const m of folded.matchAll(/\d[\d .()-]{7,}\d/g)) {
    if (m[0].replace(/\D/g, '').length < 9) continue;
    const before = folded.slice(Math.max(0, m.index - 24), m.index);
    const after = folded.slice(m.index + m[0].length, m.index + m[0].length + 16);
    const currencyAnchored = /[₹$€£]\s?$|\b(rs|inr|usd|eur|gbp)\s?$/i.test(before)
      || /^\s?(rupees?|dollars?|lakh|crore|thousand|million|billion)\b/i.test(after);
    if (currencyAnchored && !/\b(account|phone|mobile|whatsapp|call|card|aadhaar|aadhar|otp|cvv|password|upi)\b/i.test(before)) continue;
    return true;
  }
  return false;
}
const MAX_SCENES_B71 = 100;
// Batch 104: nested/extra scene fields (proofCard/hookCard/
// creatorPlaceholder/coherenceLint/candidateLog, forged extras)
// rode the spread verbatim. Deep-screen prose strings with the
// full scene screen; id-shaped keys (visualAssetId, candidate
// ids, timestamp ids) with the owner fold only, so a legit asset
// id carrying a long digit run is not read as a phone while a
// secret/token label+code id still drops. Bounded walk: over-
// deep/over-wide structures drop whole, never scanned unbounded.
function deepUnsafeSceneValue(v: unknown, key: string, depth: number): boolean {
  if (typeof v === 'string') {
    return /id$/i.test(key)
      ? ownerClaimLabelUnsafe(v) || ownerDigitScriptPhoneHit(v)
      : unsafeSceneTextB71(v, 2000);
  }
  if (v === null || typeof v === 'number' || typeof v === 'boolean'
    || v === undefined) return false;
  if (depth > 6) return true;
  if (Array.isArray(v)) {
    return v.length > 50
      || v.some((item) => deepUnsafeSceneValue(item, key, depth + 1));
  }
  if (isRecord(v)) {
    const entries = Object.entries(v);
    return entries.length > 50
      || entries.some(([k, item]) => deepUnsafeSceneValue(item, k, depth + 1));
  }
  return true;
}
/** Copy with unsafe text withheld and corrupt timing unmeasured. */
function sanitiseSceneB71<T extends ReelScene>(sc: T, index: number): {
  scene: T; withheld: boolean; durationBad: boolean;
} {
  const next: Record<string, unknown> = { ...(sc as Record<string, unknown>) };
  let withheld = false;
  const fields: Array<[string, number, boolean]> = [
    ['voiceoverLine', 2000, true], ['onScreenCaption', 1000, true],
    ['visualDescription', 1000, true], ['soundCue', 500, false],
    ['safeZoneNote', 500, false],
  ];
  for (const [field, max, required] of fields) {
    if (next[field] === undefined && !required) continue;
    if (unsafeSceneTextB71(next[field], max)) { next[field] = ''; withheld = true; }
  }
  if (next.concreteNouns !== undefined) {
    if (!Array.isArray(next.concreteNouns)) { next.concreteNouns = []; withheld = true; }
    else {
      const nouns = next.concreteNouns.slice(0, 20)
        .filter((n) => typeof n === 'string' && !unsafeSceneTextB71(n, 200));
      if (nouns.length !== next.concreteNouns.length) withheld = true;
      next.concreteNouns = nouns;
    }
  }
  const durationBad = typeof next.durationSec !== 'number'
    || !Number.isFinite(next.durationSec) || next.durationSec <= 0 || next.durationSec > 600;
  if (durationBad) next.durationSec = 0;
  if (!Number.isInteger(next.sceneNumber)
    || (next.sceneNumber as number) < 1 || (next.sceneNumber as number) > 1000) {
    next.sceneNumber = index + 1;
  }
  for (const field of ['voiceLineStartSec', 'voiceLineEndSec', 'sourceStartSec',
    'captionOffsetSec', 'punchInAtSec', 'beatCount']) {
    if (next[field] !== undefined && next[field] !== null
      && (typeof next[field] !== 'number' || !Number.isFinite(next[field]))) {
      next[field] = undefined;
    }
  }
  // Batch 104: every remaining field (known nested plans/logs
  // and forged extras alike) is deep-screened; a field carrying
  // screened text drops whole, disclosed via `withheld`.
  const handled = new Set([
    'voiceoverLine', 'onScreenCaption', 'visualDescription',
    'soundCue', 'safeZoneNote', 'concreteNouns', 'durationSec',
    'sceneNumber', 'voiceLineStartSec', 'voiceLineEndSec',
    'sourceStartSec', 'captionOffsetSec', 'punchInAtSec', 'beatCount',
  ]);
  for (const key of Object.keys(next)) {
    if (handled.has(key) || next[key] === undefined) continue;
    if (deepUnsafeSceneValue(next[key], key, 0)) {
      next[key] = undefined;
      withheld = true;
    }
  }
  return { scene: next as T, withheld, durationBad };
}

export interface PacingPlan {
  /** Learned average shot length, clamped to 1.5–8.5s. */
  perSceneSec: number;
  /** Scenes needed to land near the target total at that cut rate. */
  targetSceneCount: number;
  /** targetSceneCount × perSceneSec. */
  targetTotalSec: number;
  /** True when targetTotalSec lands inside 20–30s. */
  totalInRange: boolean;
  /** Max spoken words per scene so the voice fits the cut. */
  maxVoiceWordsPerScene: number;
  sourceAvgShotLengthSec: number;
  /** Supplied-script mode: caller lines own scene count/durations.
   * Validator recomputes totals/bounds; never a learned-style claim. */
  suppliedScript?: boolean;
}

/**
 * Turns a learned style's measured avgShotLengthSec (or an explicit
 * targetPacingSec) into an enforceable plan. Returns null for missing /
 * non-finite input so unstyled runs keep their existing behaviour.
 */
export function planLearnedPacing(
  avgShotLengthSec: number | null | undefined
): PacingPlan | null {
  if (
    typeof avgShotLengthSec !== 'number' ||
    !Number.isFinite(avgShotLengthSec) ||
    avgShotLengthSec <= 0
  ) {
    return null;
  }
  const perSceneSec = round2(clamp(avgShotLengthSec, PACING_MIN_SCENE_SEC, PACING_MAX_SCENE_SEC));
  const targetSceneCount = clamp(
    Math.round(PACING_TARGET_TOTAL_SEC / perSceneSec),
    PACING_MIN_SCENES,
    PACING_MAX_SCENES
  );
  const targetTotalSec = round2(targetSceneCount * perSceneSec);
  return {
    perSceneSec,
    targetSceneCount,
    targetTotalSec,
    totalInRange:
      targetTotalSec >= PACING_TOTAL_RANGE_SEC[0] && targetTotalSec <= PACING_TOTAL_RANGE_SEC[1],
    maxVoiceWordsPerScene: Math.max(4, Math.round(perSceneSec * VOICE_WORDS_PER_SEC)),
    sourceAvgShotLengthSec: avgShotLengthSec,
  };
}

/** Stage 2 instruction block that replaces the hardcoded 4-scene rule. */
/** Cross-niche medium pacing band (Knowledge Book kb-distilled-medium-hardcut):
 * mean 2.84s/shot, range 2.5–3.6s, measured across n=9 user-picked videos
 * (8 Dec 2026; several long-form sources, so it is a starting default for
 * unstyled runs, not a per-niche rule). */
export const DEFAULT_PACING_BAND = Object.freeze({
  avgShotLengthSec: 2.84,
  rangeSec: Object.freeze([2.5, 3.6]) as readonly [number, number],
  sampleSize: 9,
  citation:
    'cross-niche medium pacing band, mean 2.84s/shot (range 2.5–3.6s), n=9 measured videos (Knowledge Book kb-distilled-medium-hardcut; several long-form sources)',
});

export type PacingPlanSource = 'learned_style' | 'explicit_target' | 'default_medium_band' | 'rapid_list_format' | 'supplied_script';

/** Always returns a plan: learned style > explicit target > cited default
 * band. Unstyled runs no longer fall back to hardcoded 4 scenes. */
function resolvePacingPlanInner(params: {
  learnedAvgShotLengthSec?: number | null;
  targetPacingSec?: number | null;
}): { plan: PacingPlan; source: PacingPlanSource; citation: string } {
  const safeParams = isRecord(params) ? params : {};
  const learned = planLearnedPacing(safeParams.learnedAvgShotLengthSec as number | null);
  if (learned) {
    return { plan: learned, source: 'learned_style', citation: 'learned style measured avgShotLengthSec' };
  }
  const target = planLearnedPacing(safeParams.targetPacingSec as number | null);
  if (target) {
    return { plan: target, source: 'explicit_target', citation: 'explicit target pacing chosen in Studio' };
  }
  return {
    plan: planLearnedPacing(DEFAULT_PACING_BAND.avgShotLengthSec)!,
    source: 'default_medium_band',
    citation: DEFAULT_PACING_BAND.citation,
  };
}

/**
 * Batch 55: a pacing plan is only trusted when it recomputes to a
 * plan this codebase actually produces — learned/default pacing
 * (planLearnedPacing) or a rapid-list format plan (classic/two-tier
 * 1.2–1.6s × 5–12 points, split ceiling 7; verdict 2.2–2.6s or
 * 2.8–3.2s × 5–8 points, split ceiling 10). A hand-forged plan
 * (e.g. 100s/scene, zero voice-word budget, inconsistent total)
 * is rejected instead of passing acceptance or hanging enforcement.
 * Reasons are static field descriptions; supplied values are never
 * echoed back.
 */
function validatePacingPlanInner(plan: PacingPlan): {
  valid: boolean;
  reasons: string[];
} {
  const reasons: string[] = [];
  if (!isRecord(plan)) return { valid: false, reasons: ['plan is missing or corrupt'] };
  const { perSceneSec, targetSceneCount, targetTotalSec, totalInRange, maxVoiceWordsPerScene, sourceAvgShotLengthSec } =
    plan as Record<string, unknown>;
  const finite = (v: unknown): v is number =>
    typeof v === 'number' && Number.isFinite(v);
  if (!finite(perSceneSec) || perSceneSec <= 0) reasons.push('perSceneSec is not a finite positive number');
  if (!Number.isInteger(targetSceneCount)) reasons.push('targetSceneCount is not an integer');
  if (!finite(targetTotalSec) || targetTotalSec <= 0) reasons.push('targetTotalSec is not a finite positive number');
  if (typeof totalInRange !== 'boolean') reasons.push('totalInRange is not a boolean');
  if (!Number.isInteger(maxVoiceWordsPerScene) || (maxVoiceWordsPerScene as number) < 1) {
    reasons.push('maxVoiceWordsPerScene is not a positive integer voice-word budget');
  }
  if (!finite(sourceAvgShotLengthSec) || sourceAvgShotLengthSec <= 0) {
    reasons.push('sourceAvgShotLengthSec is not a finite positive number');
  }
  if (reasons.length > 0) return { valid: false, reasons };

  const per = perSceneSec as number;
  const count = targetSceneCount as number;
  const total = targetTotalSec as number;
  const maxWords = maxVoiceWordsPerScene as number;
  if (Math.abs(total - round2(count * per)) > 0.011) {
    reasons.push('targetTotalSec does not recompute from targetSceneCount × perSceneSec');
  }
  const expectedInRange =
    total >= PACING_TOTAL_RANGE_SEC[0] && total <= PACING_TOTAL_RANGE_SEC[1];
  if (totalInRange !== expectedInRange) {
    reasons.push('totalInRange does not recompute from targetTotalSec');
  }
  const learnedCount = clamp(
    Math.round(PACING_TARGET_TOTAL_SEC / per),
    PACING_MIN_SCENES,
    PACING_MAX_SCENES
  );
  const isLearned =
    per >= PACING_MIN_SCENE_SEC &&
    per <= PACING_MAX_SCENE_SEC &&
    count === learnedCount &&
    maxWords === Math.max(4, Math.round(per * VOICE_WORDS_PER_SEC));
  const isRapidClassic =
    per >= 1.2 && per <= 1.6 && count >= 5 && count <= 12 && maxWords === 7;
  const isRapidVerdict =
    ((per >= 2.2 && per <= 2.6) || (per >= 2.8 && per <= 3.2)) &&
    count >= 5 &&
    count <= 8 &&
    maxWords === 10;
  const isSuppliedScript =
    (plan as Record<string, unknown>).suppliedScript === true &&
    per >= 1.5 && per <= 12 && count >= 1 && count <= 12;
  if (!isLearned && !isRapidClassic && !isRapidVerdict && !isSuppliedScript) {
    reasons.push(
      'plan does not recompute to a learned, default-band, rapid-list, or supplied-script pacing plan'
    );
  }
  return { valid: reasons.length === 0, reasons };
}

function buildPacingPromptSectionInner(plan: PacingPlan): string {
  if (!validatePacingPlan(plan).valid) {
    return 'PACING PLAN withheld: the supplied pacing plan is invalid and was rejected — do not invent pacing numbers; human approval is still required.';
  }
  return [
    `PACING PLAN (learned style, enforced after generation — do not fight it):`,
    `- Produce exactly ${plan.targetSceneCount} scenes of about ${plan.perSceneSec}s each (total ~${plan.targetTotalSec}s).`,
    `- Each voiceoverLine is at most ${plan.maxVoiceWordsPerScene} words, so the spoken line fits its ${plan.perSceneSec}s cut. Short lines, one idea per scene.`,
    `- durationSec for every scene is ${plan.perSceneSec}.`,
  ].join('\n');
}

// ── Caption / voiceover guard ─────────────────────────────────────────────

const ONES = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
  'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen',
  'seventeen', 'eighteen', 'nineteen',
];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

function cardinal(n: number): string | null {
  if (!Number.isInteger(n) || n < 0 || n > 999_999_999) return null;
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : '');
  if (n < 1000) return `${ONES[Math.floor(n / 100)]} hundred${n % 100 ? ` ${cardinal(n % 100)}` : ''}`;
  if (n < 1_000_000) {
    return `${cardinal(Math.floor(n / 1000))} thousand${n % 1000 ? ` ${cardinal(n % 1000)}` : ''}`;
  }
  return `${cardinal(Math.floor(n / 1_000_000))} million${n % 1_000_000 ? ` ${cardinal(n % 1_000_000)}` : ''}`;
}

const ORDINAL_LAST_WORD: Record<string, string> = {
  one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth',
  nine: 'ninth', twelve: 'twelfth', twenty: 'twentieth', thirty: 'thirtieth',
  forty: 'fortieth', fifty: 'fiftieth', sixty: 'sixtieth', seventy: 'seventieth',
  eighty: 'eightieth', ninety: 'ninetieth',
};

/** Ordinal word for any cardinal the speller supports ("22nd" → "twenty-second"). */
function ordinal(n: number): string | null {
  const base = cardinal(n);
  if (!base) return null;
  const parts = base.split(/([\s-])/);
  const last = parts[parts.length - 1];
  parts[parts.length - 1] = ORDINAL_LAST_WORD[last] ?? `${last}th`;
  return parts.join('');
}

/**
 * Spells digits out for the voiceover ("₹500" → "five hundred rupees",
 * "12.5%" → "twelve point five percent"). On-screen text may keep digits;
 * the spoken line never may. Unspellable digit strings are left in place
 * and reported so the C1 lint can flag them instead of guessing.
 */
export function spellOutDigitsInVoiceover(text: string): {
  text: string;
  changed: boolean;
  unrepaired: boolean;
} {
  // Batch 71A: unsafe/unbounded lines are withheld whole —
  // a phone number is never spelled into the spoken line and
  // guarantee/clearance/injection text never survives.
  if (unsafeSceneTextB71(text, 2000)) {
    return { text: '', changed: typeof text === 'string' && text.length > 0, unrepaired: true };
  }
  let out = str(text);
  const before = out;
  // Indian units stay attached to the amount: "₹5 lakh" is "five lakh
  // rupees", never "five rupees lakh". Same for "Rs 5 crore" / "Rs. 500".
  out = out.replace(
    /(?:₹|Rs\.?)\s*([\d,]+(?:\.\d+)?)(?:\s+(lakh|crore|thousand))?\b/gi,
    (_m, num: string, unit?: string) => {
      const spelled = spellNumber(num);
      if (!spelled) return _m;
      return unit ? `${spelled} ${unit.toLowerCase()} rupees` : `${spelled} rupees`;
    }
  );
  out = out.replace(/\$\s*([\d,]+(?:\.\d+)?)/g, (_m, num: string) => {
    const spelled = spellNumber(num);
    return spelled ? `${spelled} dollars` : _m;
  });
  out = out.replace(/([\d,]+(?:\.\d+)?)\s*%/g, (_m, num: string) => {
    const spelled = spellNumber(num);
    return spelled ? `${spelled} percent` : _m;
  });
  out = out.replace(/\b(\d+)(?:st|nd|rd|th)\b/gi, (m, num: string) => ordinal(Number(num)) ?? m);
  // Multiplier shorthand: "10x" is spoken "ten times", not left as digits.
  out = out.replace(/\b([\d,]+(?:\.\d+)?)x\b/gi, (m, num: string) => {
    const spelled = spellNumber(num);
    return spelled ? `${spelled} times` : m;
  });
  out = out.replace(/\b\d[\d,]*(?:\.\d+)?\b/g, (m) => spellNumber(m) ?? m);
  if (out.length > 4000 || unsafeSceneTextB71(out, 4000)) {
    return { text: '', changed: true, unrepaired: true };
  }
  return { text: out, changed: out !== before, unrepaired: /\d/.test(out) };
}

function spellNumber(raw: string): string | null {
  const cleaned = raw.replace(/,/g, '');
  const [intPart, fracPart] = cleaned.split('.');
  const whole = cardinal(Number(intPart));
  if (whole === null) return null;
  if (!fracPart) return whole;
  const frac = fracPart.split('').map((d) => ONES[Number(d)]).join(' ');
  return `${whole} point ${frac}`;
}

export type CaptionVoiceIssueKind = 'caption_copies_voiceover' | 'digits_in_voiceover';

export interface CaptionVoiceIssue {
  kind: CaptionVoiceIssueKind;
  reason: string;
}

/**
 * Detects the two hard-rule breaks: on-screen text that is (nearly) the
 * voiceover line read back, and digits in the spoken line. Sharing a
 * keyword or two is fine — a copy means the caption covers most of the
 * voice line (or vice versa).
 */
export function checkCaptionVoiceMismatch(
  onScreenCaption: string,
  voiceoverLine: string
): CaptionVoiceIssue[] {
  const issues: CaptionVoiceIssue[] = [];
  if (/\d/.test(str(voiceoverLine))) {
    issues.push({
      kind: 'digits_in_voiceover',
      // Never echo the supplied line: it may carry phone/sensitive
      // text, and the issue kind already tells the approver enough.
      reason:
        'Voiceover contains digits — spoken lines spell numbers out; digits belong on screen only. (Line withheld from this note.)',
    });
  }
  const caption = wordTokens(onScreenCaption);
  const voice = wordTokens(voiceoverLine);
  if (caption.length >= 3 && voice.length >= 3) {
    const voiceSet = new Set(voice);
    const captionSet = new Set(caption);
    const captionInVoice = caption.filter((w) => voiceSet.has(w)).length / caption.length;
    const voiceInCaption = voice.filter((w) => captionSet.has(w)).length / voice.length;
    const lengthRatio = Math.min(caption.length, voice.length) / Math.max(caption.length, voice.length);
    // Partial copy: a 4+ word caption whose content words mostly come from
    // the voice line is the spoken line read back with words dropped, even
    // when it is much shorter than the line (the old 0.85/length-ratio test
    // let "treat index funds like casino" pass). Short authored labels
    // (<=3 words, incl. noun captions) sharing a keyword stay allowed.
    const stopwords = new Set(['a', 'an', 'the', 'and', 'or', 'of', 'to', 'in', 'on', 'for', 'with', 'your', 'you', 'it', 'is', 'are', 'not', 'no']);
    const captionContent = caption.filter((w) => !stopwords.has(w));
    const contentMatched = captionContent.filter((w) => voiceSet.has(w)).length;
    const partialCopy =
      caption.length >= 4 &&
      captionContent.length >= 3 &&
      contentMatched >= 3 &&
      contentMatched / captionContent.length >= 0.6;
    if (partialCopy || ((captionInVoice >= 0.85 || voiceInCaption >= 0.85) && lengthRatio >= 0.6)) {
      issues.push({
        kind: 'caption_copies_voiceover',
        reason:
          'On-screen text copies the voiceover line — captions are authored short text, never the spoken line read back. (Text withheld from this note.)',
      });
    }
  }
  return issues;
}

/**
 * Batch 7: replacement caption from the spoken line's sharpest complete
 * phrase, or null. The old concrete-noun fallback CREATED the noun
 * labels ("passbook · table") the judge penalises, so it is gone: when
 * no sharp phrase passes the caption/voice mismatch check, callers flag
 * for rewrite instead of inventing a label.
 */
function sharpCaptionReplacement(scene: Pick<ReelScene, 'concreteNouns' | 'voiceoverLine'>): string | null {
  const sharp = sharpestPhrase(str(scene.voiceoverLine));
  if (sharp && checkCaptionVoiceMismatch(sharp, str(scene.voiceoverLine)).length === 0) return sharp;
  return null;
}

export interface SceneRepairNote {
  sceneNumber: number;
  action: string;
}

/**
 * Repairs caption/voice breaks deterministically, before TTS so the
 * audio matches the repaired text. Anything it cannot repair safely is
 * returned in `flags` (and will fail lint C1) rather than papered over.
 */
function repairCaptionVoiceScenesInner<T extends ReelScene>(scenes: T[]): {
  scenes: T[];
  repairs: SceneRepairNote[];
  flags: SceneRepairNote[];
} {
  const repairs: SceneRepairNote[] = [];
  const flags: SceneRepairNote[] = [];
  if (!Array.isArray(scenes)) {
    return {
      scenes: [],
      repairs,
      flags: [{ sceneNumber: 0, action: 'Scene list was missing or corrupt; nothing was repaired.' }],
    };
  }
  if (scenes.length > MAX_SCENES_B71) {
    return {
      scenes: [],
      repairs,
      flags: [{ sceneNumber: 0, action: 'Scene list was unbounded; withheld whole, nothing was repaired.' }],
    };
  }
  const records = scenes.filter(isRecord) as T[];
  if (records.length !== scenes.length) {
    flags.push({ sceneNumber: 0, action: 'Corrupt scene entries were dropped; nothing was invented for them.' });
  }
  const out = records.map((raw, index) => {
    const clean = sanitiseSceneB71(raw, index);
    const sc = clean.scene;
    if (clean.withheld) {
      flags.push({
        sceneNumber: sc.sceneNumber,
        action: 'Scene text was unsafe or unbounded and was withheld blank. (Text withheld from this note.)',
      });
    }
    if (clean.durationBad) {
      flags.push({
        sceneNumber: sc.sceneNumber,
        action: 'Scene duration was missing or corrupt; read unmeasured (0s), never preserved.',
      });
    }
    let next = sc;
    const spelled = spellOutDigitsInVoiceover(sc.voiceoverLine);
    if (spelled.changed) {
      next = { ...next, voiceoverLine: spelled.text };
      repairs.push({
        sceneNumber: sc.sceneNumber,
        action: 'Spelled digits out in the voiceover. (Line withheld from this note.)',
      });
    }
    if (spelled.unrepaired) {
      flags.push({
        sceneNumber: sc.sceneNumber,
        action:
          'Voiceover still contains digits that could not be spelled out safely. (Line withheld from this note.)',
      });
    }
    const copy = checkCaptionVoiceMismatch(next.onScreenCaption, next.voiceoverLine).find(
      (i) => i.kind === 'caption_copies_voiceover'
    );
    if (copy) {
      const replacement = sharpCaptionReplacement(next);
      if (replacement && replacement !== next.onScreenCaption) {
        repairs.push({
          sceneNumber: sc.sceneNumber,
          action:
            'On-screen text copied the voiceover; replaced with a sharpest-phrase caption. (Text withheld from this note.)',
        });
        next = { ...next, onScreenCaption: replacement };
      } else {
        flags.push({
          sceneNumber: sc.sceneNumber,
          action:
            'On-screen text copies the voiceover and no sharp complete phrase could be extracted without copying the voiceover. (Text withheld from this note.)',
        });
      }
    }
    return next;
  });
  return { scenes: out, repairs, flags };
}

// ── Pacing enforcement ────────────────────────────────────────────────────

/** Splits words into `parts` balanced chunks (sizes differ by at most 1). */
function chunkWords(words: string[], parts: number): string[] {
  const chunks: string[] = [];
  let cursor = 0;
  for (let i = 0; i < parts; i++) {
    const size = Math.ceil((words.length - cursor) / (parts - i));
    chunks.push(words.slice(cursor, cursor + size).join(' '));
    cursor += size;
  }
  return chunks.filter(Boolean);
}

/**
 * Splits one scene into `parts` sub-scenes: the voice line and the
 * authored caption are both divided, so no sub-scene reads its caption
 * aloud. A caption too short to divide falls back to a sharp-phrase replacement or keeps the authored caption, flagged downstream.
 */
function splitScene<T extends ReelScene>(scene: T, parts: number): T[] {
  const voiceChunks = chunkWords(wordsOf(scene.voiceoverLine), parts);
  const captionChunks = chunkWords(wordsOf(scene.onScreenCaption), parts);
  return voiceChunks.map((voiceoverLine, i) => ({
    ...scene,
    voiceoverLine,
    onScreenCaption:
      captionChunks[i] && captionChunks[i] !== voiceoverLine
        ? captionChunks[i]
        : sharpCaptionReplacement(scene) ?? captionChunks[i] ?? str(scene.onScreenCaption),
    // Split parts need their own visuals; only the first keeps a picked asset.
    visualAssetId: i === 0 ? scene.visualAssetId : undefined,
  }));
}

/**
 * Enforces the pacing plan on draft scenes (before visual sourcing/TTS):
 * over-long voice lines are split, scene count is moved toward the
 * target by splitting/merging, and every duration is set to the learned
 * per-scene seconds. Speech integrity wins over the total: scenes are
 * never merged into a line too long to speak inside its cut.
 */
function enforcePacingPlanInner<T extends ReelScene>(
  scenes: T[],
  plan: PacingPlan
): { scenes: T[]; repairs: string[] } {
  const repairs: string[] = [];
  if (!Array.isArray(scenes)) {
    return { scenes: [], repairs: ['Scene list was missing or corrupt; nothing was paced.'] };
  }
  if (scenes.length > MAX_SCENES_B71) {
    return { scenes: [], repairs: ['Scene list was unbounded; withheld whole, nothing was paced.'] };
  }
  // Batch 71A: sanitise before any return path, so even a
  // rejected plan never hands phone/guarantee lines or NaN
  // durations back. Withheld text/durations are disclosed.
  const records = scenes.filter(isRecord) as T[];
  if (records.length !== scenes.length) {
    repairs.push('Corrupt scene entries were dropped; nothing was invented for them.');
  }
  const safeScenes = records.map((raw, index) => {
    const clean = sanitiseSceneB71(raw, index);
    if (clean.withheld) {
      repairs.push(`Scene ${clean.scene.sceneNumber}: unsafe or unbounded text withheld blank before pacing. (Text withheld from this note.)`);
    }
    if (clean.durationBad) {
      repairs.push(`Scene ${clean.scene.sceneNumber}: duration was missing or corrupt; read unmeasured (0s) before pacing.`);
    }
    return clean.scene;
  });
  const planCheck = validatePacingPlan(plan);
  if (!planCheck.valid) {
    // Rejected, not applied: a zero/forged voice-word budget used to
    // divide by zero and hang or explode the split loop.
    return {
      scenes: safeScenes.map((sc) => ({ ...sc })),
      repairs: [
        ...repairs,
        `Pacing plan rejected (${planCheck.reasons.join('; ')}); scenes left unpaced — no pacing enforcement applied.`,
      ],
    };
  }
  let out: T[] = [];

  for (const sc of safeScenes) {
    const voiceWords = wordsOf(sc.voiceoverLine).length;
    if (voiceWords > plan.maxVoiceWordsPerScene) {
      const parts = Math.ceil(voiceWords / plan.maxVoiceWordsPerScene);
      out.push(...splitScene(sc, parts));
      repairs.push(
        `Scene ${sc.sceneNumber}: ${voiceWords}-word voice line split into ${parts} scenes so each fits the ${plan.perSceneSec}s learned cut (max ${plan.maxVoiceWordsPerScene} spoken words).`
      );
    } else {
      out.push(sc);
    }
  }

  // Too few scenes for the target total: split the longest speakable line.
  while (out.length < plan.targetSceneCount) {
    let idx = -1;
    let longest = 5; // need at least 6 words to split into two real lines
    out.forEach((sc, i) => {
      const n = wordsOf(sc.voiceoverLine).length;
      if (n > longest) {
        longest = n;
        idx = i;
      }
    });
    if (idx === -1) {
      repairs.push(
        `Pacing: ${out.length} scenes is below the ${plan.targetSceneCount}-scene target, but no voice line is long enough to split without inventing words; keeping ${out.length} scenes at ${plan.perSceneSec}s.`
      );
      break;
    }
    const [a, b] = splitScene(out[idx], 2);
    out = [...out.slice(0, idx), a, b, ...out.slice(idx + 1)];
    repairs.push(
      `Pacing: split a ${longest}-word voice line to reach the ${plan.targetSceneCount}-scene target for a ~${plan.targetTotalSec}s reel.`
    );
  }

  // Too many scenes: merge the shortest adjacent pair, only while the
  // merged line still fits its cut (with a little headroom).
  while (out.length > plan.targetSceneCount) {
    let idx = -1;
    let shortest = Infinity;
    for (let i = 0; i < out.length - 1; i++) {
      const combined =
        wordsOf(out[i].voiceoverLine).length + wordsOf(out[i + 1].voiceoverLine).length;
      if (combined < shortest) {
        shortest = combined;
        idx = i;
      }
    }
    if (idx === -1 || shortest > Math.ceil(plan.maxVoiceWordsPerScene * 1.4)) {
      repairs.push(
        `Pacing: ${out.length} scenes exceeds the ${plan.targetSceneCount}-scene target, but merging would force a ${shortest}-word line into a ${plan.perSceneSec}s cut; keeping ${out.length} scenes so speech is never squeezed.`
      );
      break;
    }
    const a = out[idx];
    const b = out[idx + 1];
    const merged: T = {
      ...a,
      voiceoverLine: `${str(a.voiceoverLine).trim()} ${str(b.voiceoverLine).trim()}`.trim(),
      onScreenCaption: a.onScreenCaption,
      concreteNouns: [...new Set([...(Array.isArray(a.concreteNouns) ? a.concreteNouns : []), ...(Array.isArray(b.concreteNouns) ? b.concreteNouns : [])])].slice(0, 4),
    };
    out = [...out.slice(0, idx), merged, ...out.slice(idx + 2)];
    repairs.push(
      `Pacing: merged two adjacent scenes (${shortest} spoken words) toward the ${plan.targetSceneCount}-scene target.`
    );
  }

  out = out.map((sc, i) => ({ ...sc, sceneNumber: i + 1, durationSec: plan.perSceneSec }));
  return { scenes: out, repairs };
}

// ── One deterministic lint-repair pass ────────────────────────────────────

export interface VoiceWindow {
  startSec: number;
  endSec: number;
}

/**
 * Repairs the lint failures that are safe to fix without an LLM call or
 * invented evidence, exactly once; the caller re-lints afterwards.
 *  - L1 (voice straddles a cut): re-tile scene durations from the voice
 *    windows (measured STT when available, else estimated windows).
 *  - L4 (craft outside the recipe): reset caption style / transition /
 *    Ken Burns to the recipe's own values.
 *  - T1 (transitions overlap): extend the scene to fit them.
 *  - C1 (caption copies voice / digits): same repair as pre-TTS, except
 *    digits after TTS cannot be re-spoken — those stay flagged.
 * L2/L3/L5/L6 are NOT repaired: faking a picture match, mood, BPM or
 * on-disk verification would invent evidence. They stay blocking.
 */
function repairLintFailuresOnceInner<T extends ReelScene>(params: {
  scenes: T[];
  report: CoherenceLintReport;
  recipe: ReelRecipe;
  /** Aligned voice windows (STT lines preferred); null when unavailable. */
  voiceWindows?: VoiceWindow[] | null;
  /** True once TTS audio exists — voice text must not change after that. */
  voiceAlreadyRecorded: boolean;
}): { scenes: T[]; repairs: string[]; unrepaired: string[] } {
  const repairs: string[] = [];
  const unrepaired: string[] = [];
  if (!isRecord(params) || !Array.isArray(params.scenes)) {
    return {
      scenes: [],
      repairs,
      unrepaired: ['Lint repair input was missing or corrupt; nothing was repaired.'],
    };
  }
  const { report, recipe, voiceWindows, voiceAlreadyRecorded } = params;
  // Batch 104 (batch103 hunt #2): scenes were copied unsanitised,
  // so screened voice/caption/visual text shipped verbatim when
  // no lint rule had failed. Sanitise first, like pacing does;
  // withheld text is disclosed, never echoed.
  let scenes = params.scenes.filter(isRecord).map((raw, index) => {
    const clean = sanitiseSceneB71(raw as T, index);
    if (clean.withheld) {
      repairs.push(
        `Scene ${clean.scene.sceneNumber}: unsafe or unbounded text withheld blank before lint repair. (Text withheld from this note.)`);
    }
    if (clean.durationBad) {
      repairs.push(
        `Scene ${clean.scene.sceneNumber}: duration was missing or corrupt; read unmeasured (0s) before lint repair.`);
    }
    return clean.scene;
  }) as T[];
  const failedRules = isRecord(report) && Array.isArray(report.failedRules)
    ? report.failedRules.filter(
        (f) => isRecord(f) && typeof f.sceneNumber === 'number' && typeof f.rule === 'string'
      )
    : [];
  const recipeOk =
    isRecord(recipe) &&
    isRecord(recipe.caption) &&
    typeof recipe.caption.style === 'string' &&
    isRecord(recipe.edit) &&
    Array.isArray(recipe.edit.transitionSet) &&
    recipe.edit.transitionSet.length > 0 &&
    Array.isArray(recipe.edit.kenBurns) &&
    recipe.edit.kenBurns.length > 0;
  const failed = new Map<number, Set<string>>();
  for (const f of failedRules) {
    if (!failed.has(f.sceneNumber)) failed.set(f.sceneNumber, new Set());
    failed.get(f.sceneNumber)!.add(f.rule);
  }
  if (failed.size === 0) return { scenes, repairs, unrepaired };

  // L1 — re-tile durations from voice windows.
  const l1Scenes = [...failed.entries()].filter(([, r]) => r.has('L1')).map(([n]) => n);
  if (l1Scenes.length > 0) {
    const usableWindows =
      Array.isArray(voiceWindows) &&
      voiceWindows.every(
        (w) =>
          isRecord(w) &&
          typeof w.startSec === 'number' &&
          Number.isFinite(w.startSec) &&
          typeof w.endSec === 'number' &&
          Number.isFinite(w.endSec)
      )
        ? voiceWindows
        : null;
    const windows =
      usableWindows && usableWindows.length === scenes.length
        ? usableWindows
        : scenes.every(
              (s) =>
                typeof s.voiceLineStartSec === 'number' &&
                Number.isFinite(s.voiceLineStartSec) &&
                typeof s.voiceLineEndSec === 'number' &&
                Number.isFinite(s.voiceLineEndSec)
            )
          ? scenes.map((s) => ({ startSec: s.voiceLineStartSec!, endSec: s.voiceLineEndSec! }))
          : null;
    const stale = scenes.some((s) => failed.get(s.sceneNumber)?.has('L1') && s.voiceStale);
    if (windows && !stale) {
      let cursor = 0;
      let overlaps = false;
      const retiled = scenes.map((sc, i) => {
        const w = windows[i];
        if (w.startSec < cursor - 0.05) overlaps = true;
        const nextStart = windows[i + 1]?.startSec;
        const desiredEnd = nextStart ?? w.endSec + 0.3;
        const durationSec = round2(
          Math.max(PACING_MIN_SCENE_SEC, desiredEnd - cursor, w.endSec + 0.05 - cursor)
        );
        cursor = round2(cursor + durationSec);
        return { ...sc, durationSec, voiceLineStartSec: w.startSec, voiceLineEndSec: w.endSec };
      });
      if (overlaps) {
        unrepaired.push(
          `L1 on scene(s) ${l1Scenes.join(', ')}: voice windows overlap each other, so re-tiling cannot fix the straddle; regenerate the voice.`
        );
      } else {
        scenes = retiled;
        repairs.push(
          `L1 repaired once: scene durations re-tiled from the voice windows so every line sits inside its scene (scene(s) ${l1Scenes.join(', ')}).`
        );
      }
    } else {
      unrepaired.push(
        `L1 on scene(s) ${l1Scenes.join(', ')}: ${stale ? 'the voice line was edited after recording' : 'no voice-line timing is available'}, so timing cannot be repaired deterministically.`
      );
    }
  }

  // L4 / T1 / C1 per scene.
  scenes = scenes.map((sc, i) => {
    const rules = failed.get(sc.sceneNumber);
    if (!rules) return sc;
    let next = sc;
    if (rules.has('L4') && recipeOk) {
      const fixes: string[] = [];
      if (!CAPTION_STYLE_MOODS[next.captionAnimation ?? recipe.caption.style]?.includes(recipe.mood)) {
        next = { ...next, captionAnimation: recipe.caption.style };
        fixes.push(`caption style → ${recipe.caption.style}`);
      }
      if (next.transitionIn && !recipe.edit.transitionSet.includes(next.transitionIn)) {
        next = { ...next, transitionIn: recipe.edit.transitionSet[0] };
        fixes.push(`transition → ${recipe.edit.transitionSet[0]}`);
      }
      if (next.kenBurnsPreset && !recipe.edit.kenBurns.includes(next.kenBurnsPreset)) {
        next = { ...next, kenBurnsPreset: recipe.edit.kenBurns[0] };
        fixes.push(`Ken Burns → ${recipe.edit.kenBurns[0]}`);
      }
      if (fixes.length > 0) {
        repairs.push(`L4 repaired once on scene ${sc.sceneNumber}: ${fixes.join('; ')} (recipe values).`);
      }
    }
    if (rules.has('T1')) {
      let needed = 0;
      try {
        needed =
          (i > 0 && next.transitionIn ? getTransitionDurationSec(next.transitionIn) : 0) +
          (scenes[i + 1]?.transitionIn ? getTransitionDurationSec(scenes[i + 1].transitionIn!) : 0);
      } catch {
        unrepaired.push(
          `T1 on scene ${sc.sceneNumber}: transition type was unknown or corrupt, so timing cannot be repaired deterministically.`
        );
        needed = 0;
      }
      if (needed > next.durationSec) {
        repairs.push(
          `T1 repaired once on scene ${sc.sceneNumber}: duration ${next.durationSec}s → ${round2(needed)}s so its transitions fit.`
        );
        next = { ...next, durationSec: round2(needed) };
      }
    }
    if (rules.has('C1')) {
      const issues = checkCaptionVoiceMismatch(next.onScreenCaption, next.voiceoverLine);
      for (const issue of issues) {
        if (issue.kind === 'caption_copies_voiceover') {
          const replacement = sharpCaptionReplacement(next);
          if (replacement) {
            repairs.push(
              `C1 repaired once on scene ${sc.sceneNumber}: copied on-screen text replaced with a sharpest-phrase caption. (Text withheld from this note.)`
            );
            next = { ...next, onScreenCaption: replacement };
          } else {
            unrepaired.push(
              `C1 on scene ${sc.sceneNumber}: on-screen text copies the voiceover and no concrete nouns exist to author a replacement.`
            );
          }
        } else if (voiceAlreadyRecorded) {
          unrepaired.push(
            `C1 on scene ${sc.sceneNumber}: voiceover contains digits but the audio is already recorded; regenerate the voice with numbers spelled out.`
          );
        } else {
          const spelled = spellOutDigitsInVoiceover(next.voiceoverLine);
          if (spelled.changed && !spelled.unrepaired) {
            repairs.push(`C1 repaired once on scene ${sc.sceneNumber}: digits spelled out in the voiceover.`);
            next = { ...next, voiceoverLine: spelled.text };
          } else {
            unrepaired.push(`C1 on scene ${sc.sceneNumber}: digits in the voiceover could not be spelled out safely.`);
          }
        }
      }
    }
    if (rules.has('L4') && !recipeOk) {
      unrepaired.push(
        `L4 on scene ${sc.sceneNumber}: recipe was missing or corrupt, so craft values cannot be repaired deterministically.`
      );
    }
    for (const rule of ['L2', 'L3', 'L5', 'L6'] as const) {
      if (rules.has(rule)) {
        unrepaired.push(
          `${rule} on scene ${sc.sceneNumber}: not auto-repaired — fixing it deterministically would invent evidence (picture match, mood, BPM or on-disk verification).`
        );
      }
    }
    return next;
  });

  return { scenes, repairs, unrepaired };
}

// ── Vision degradation ────────────────────────────────────────────────────

/**
 * Honest one-line vision status. When no provider produced a real frame
 * observation the stage is "vision unavailable — skipped", never a
 * FAILED wall of provider errors, and no visual score is invented.
 */
const VISION_MODEL_NAME = /^[A-Za-z][A-Za-z0-9._/-]{0,79}$/;
function usableVisionModel(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const model = value.trim();
  if (!model || model === 'unavailable' || model === 'none') return null;
  // A model name is an identifier, not prose: anything with spaces,
  // a phone-length digit run, or clearance wording is forged text
  // and must never be echoed as the vision label.
  if (!VISION_MODEL_NAME.test(model)) return null;
  if (/\d{9,}/.test(model.replace(/[._/-]/g, ''))) return null;
  if (/cleared|own all rights/i.test(model)) return null;
  return model;
}

function visionStatusLabelInner(report: {
  visionModelUsed?: string | null;
  frames?: Array<{ visionModel?: string }> | null;
}): string {
  if (!isRecord(report)) return VISION_SKIPPED_LABEL;
  const frames = Array.isArray(report.frames) ? report.frames : [];
  const hasRealFrame = frames.some(
    (f) => isRecord(f) && usableVisionModel(f.visionModel) !== null
  );
  const model = usableVisionModel(report.visionModelUsed);
  if (hasRealFrame && model) {
    return `vision: ${model}`;
  }
  return VISION_SKIPPED_LABEL;
}

export function isVisionSkipped(report: {
  visionModelUsed?: string | null;
  frames?: Array<{ visionModel?: string }> | null;
}): boolean {
  return visionStatusLabel(report) === VISION_SKIPPED_LABEL;
}

/**
 * Sell-ready acceptance check (#1): after voice re-timing, the average
 * scene length must land within ±25% of the learned per-scene seconds.
 * This is a measured check on the finished scenes, not a claim — when it
 * fails, the run says so instead of pretending the style was applied.
 */
export interface PacingAcceptance {
  passed: boolean;
  avgSceneSec: number;
  totalSec: number;
  sceneCount: number;
  toleranceSec: [number, number];
  note: string;
  /** Where the plan came from + citation, filled by the caller. */
  source?: PacingPlanSource;
  citation?: string;
}

function pacingAcceptanceInner(
  scenes: Array<{ durationSec: number }>,
  plan: PacingPlan
): PacingAcceptance {
  const safeScenes = Array.isArray(scenes) ? scenes : [];
  const durations = safeScenes.map((sc) =>
    isRecord(sc) && typeof sc.durationSec === 'number' && Number.isFinite(sc.durationSec)
      ? sc.durationSec
      : null
  );
  const validDurations = durations.filter((d): d is number => d !== null && d > 0);
  const totalSec = round2(validDurations.reduce((sum, d) => sum + d, 0));
  const avgSceneSec = validDurations.length
    ? round2(totalSec / validDurations.length)
    : 0;
  const planCheck = validatePacingPlan(plan);
  if (!planCheck.valid) {
    return {
      passed: false,
      avgSceneSec,
      totalSec,
      sceneCount: safeScenes.length,
      toleranceSec: [0, 0],
      note: `Pacing acceptance FAIL: the supplied pacing plan was rejected (${planCheck.reasons.join('; ')}), so pacing is unmeasured — a forged plan can never pass acceptance.`,
    };
  }
  const toleranceSec: [number, number] = [
    round2(plan.perSceneSec * 0.75),
    round2(plan.perSceneSec * 1.25),
  ];
  if (safeScenes.length === 0 || validDurations.length !== safeScenes.length) {
    return {
      passed: false,
      avgSceneSec,
      totalSec,
      sceneCount: safeScenes.length,
      toleranceSec,
      note: `Pacing acceptance FAIL: ${safeScenes.length} scene(s) with missing or corrupt durations, so pacing is unmeasured.`,
    };
  }
  const passed = avgSceneSec >= toleranceSec[0] && avgSceneSec <= toleranceSec[1];
  return {
    passed,
    avgSceneSec,
    totalSec,
    sceneCount: safeScenes.length,
    toleranceSec,
    note: passed
      ? `Pacing acceptance PASS: ${safeScenes.length} scenes averaging ${avgSceneSec}s (learned ${plan.perSceneSec}s/shot, ±25% = ${toleranceSec[0]}–${toleranceSec[1]}s), total ${totalSec}s.`
      : `Pacing acceptance FAIL: ${safeScenes.length} scenes averaging ${avgSceneSec}s vs learned ${plan.perSceneSec}s/shot (±25% = ${toleranceSec[0]}–${toleranceSec[1]}s), total ${totalSec}s — the learned style did not drive scene length on this run.`,
  };
}

// Batch 104 (batch103 hunt #2): getter-safe public surface. A
// throwing scene/params/plan getter previously threw echoing
// the getter's message; object-taking exports now fail closed
// generic (nothing repaired/paced, pacing unmeasured, vision
// skipped), never echoing screened text.
export function resolvePacingPlan(
  params: Parameters<typeof resolvePacingPlanInner>[0],
): ReturnType<typeof resolvePacingPlanInner> {
  try { return resolvePacingPlanInner(params); }
  catch { return resolvePacingPlanInner({}); }
}
export function validatePacingPlan(
  plan: PacingPlan,
): ReturnType<typeof validatePacingPlanInner> {
  try { return validatePacingPlanInner(plan); }
  catch { return { valid: false, reasons: ['plan is missing or corrupt'] }; }
}
export function buildPacingPromptSection(plan: PacingPlan): string {
  try { return buildPacingPromptSectionInner(plan); }
  catch {
    return 'PACING PLAN withheld: the supplied pacing plan is invalid and was rejected — do not invent pacing numbers; human approval is still required.';
  }
}
export function repairCaptionVoiceScenes<T extends ReelScene>(
  scenes: T[],
): ReturnType<typeof repairCaptionVoiceScenesInner<T>> {
  try { return repairCaptionVoiceScenesInner(scenes); }
  catch {
    return {
      scenes: [], repairs: [],
      flags: [{ sceneNumber: 0, action: 'Scene list was missing or corrupt; nothing was repaired.' }],
    };
  }
}
export function enforcePacingPlan<T extends ReelScene>(
  scenes: T[],
  plan: PacingPlan,
): ReturnType<typeof enforcePacingPlanInner<T>> {
  try { return enforcePacingPlanInner(scenes, plan); }
  catch {
    return { scenes: [], repairs: ['Scene list was missing or corrupt; nothing was paced.'] };
  }
}
export function repairLintFailuresOnce<T extends ReelScene>(
  params: Parameters<typeof repairLintFailuresOnceInner<T>>[0],
): ReturnType<typeof repairLintFailuresOnceInner<T>> {
  try { return repairLintFailuresOnceInner(params); }
  catch {
    return {
      scenes: [], repairs: [],
      unrepaired: ['Lint repair input was missing or corrupt; nothing was repaired.'],
    };
  }
}
export function visionStatusLabel(
  report: Parameters<typeof visionStatusLabelInner>[0],
): string {
  try { return visionStatusLabelInner(report); }
  catch { return VISION_SKIPPED_LABEL; }
}
export function pacingAcceptance(
  scenes: Parameters<typeof pacingAcceptanceInner>[0],
  plan: PacingPlan,
): PacingAcceptance {
  try { return pacingAcceptanceInner(scenes, plan); }
  catch {
    return {
      passed: false, avgSceneSec: 0, totalSec: 0, sceneCount: 0,
      toleranceSec: [0, 0],
      note: 'Pacing acceptance FAIL: pacing input was corrupt, so pacing is unmeasured.',
    };
  }
}
