/**
 * Deterministic TTS voice direction (batch 3, lane C — voice authenticity).
 *
 * Why this exists: the pipeline sent ONE flat style string plus the raw
 * narration joined with spaces to the voice chain, so every line was
 * delivered at the same energy with no planned pauses or emphasis —
 * the monotone read the critique scored 1/10.
 *
 * How direction actually reaches each provider (verified in
 * server/voiceChain.ts + server/geminiPipeline.ts):
 * - Gemini TTS (current lane): a single part
 *   `{ text, speechMetadata: { style: styleDirection } }`. There is no
 *   SSML and no per-line part, so per-line direction must ride inside
 *   ONE natural-language style string, and pauses/emphasis inside the
 *   spoken text can only be punctuation. Bracket tags like [pause]
 *   would risk being read aloud, so they are NEVER injected into the
 *   spoken text — they live in the structured per-line objects below.
 * - ElevenLabs (paid only; free plan is blocked for commercial use):
 *   plain `text`, no style field — punctuation pauses still apply.
 * - edge-tts: CLI `--text`, plain text — same.
 * So this module emits exactly two provider-ready strings
 * (`styleDirection` for speechMetadata.style, `directedText` with
 * punctuation pauses) plus the structured plan behind them.
 *
 * Hard rule preserved: no digits in spoken text. Every line is run
 * through spellOutDigitsInVoiceover; anything it cannot repair is
 * flagged in the audit instead of silently shipped.
 *
 * Pure functions only: no Date, no randomness, no I/O. Same input,
 * same direction, every run.
 */
import type { BrainPlan } from './brainRules';
import { spellOutDigitsInVoiceover } from './generationQuality';
import {
  CLEARANCE_CLAIM_SOURCE, hasScreenedClaimDelta, hasUnsafeClaimText,
} from './proofCard';
import {
  isValidHumanVoiceTake,
  selectVoiceoverSource,
  type HumanVoiceTake,
  type VoiceoverSourceId,
} from './humanVoice';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type VoiceLineRole = 'hook' | 'point' | 'body' | 'payoff' | 'cta';

export type EmphasisReason = 'number' | 'contrast' | 'payoff' | 'negation' | 'superlative';

export interface EmphasisWord {
  /** Word as it appears in the (digit-spelled) line, punctuation stripped. */
  word: string;
  /** Zero-based word index in the line. */
  wordIndex: number;
  reason: EmphasisReason;
}

export interface DirectedVoiceLine {
  index: number;
  role: VoiceLineRole;
  /** Original line as supplied. */
  sourceLine: string;
  /** Digit-spelled line, safe to speak. Never contains bracket tags. */
  spokenLine: string;
  /** spokenLine with in-line pause punctuation applied (breath before payoff clause). */
  directedLine: string;
  emotion: string;
  /** 1 (calm) .. 5 (peak). */
  energy: number;
  /** Target delivery pace for this line, words per minute. */
  paceWpm: number;
  pauseBeforeSec: number;
  pauseAfterSec: number;
  /** True when the speaker should audibly breathe before this line. */
  breathBefore: boolean;
  emphasis: EmphasisWord[];
  /** Natural-language clause for this line, folded into styleDirection. */
  styleClause: string;
  /** Batch 15 beat annotation, set only when beat direction applied. */
  beat?: VoiceBeat;
}

export type VoiceBeatKind =
  | 'hook_pause'
  | 'verdict_emphasis'
  | 'list_cadence'
  | 'punchline'
  | 'step_pause'
  | 'payoff'
  | 'cta'
  | 'body';

export interface VoiceBeat {
  kind: VoiceBeatKind;
  /** Why this pause/pace/emphasis was chosen (disclosed, deterministic). */
  reason: string;
}

export interface VoiceDirectionPlan {
  lines: DirectedVoiceLine[];
  /** Batch 6: set only when a named direction style was applied. */
  directionStyle?: VoiceDirectionStyleId;
  /** Why that style was selected (deterministic, disclosed to the buyer). */
  styleSelectionReasons?: string[];
  /**
   * Batch 6 per-line delivery markup for UI preview / provider adapters
   * that support markup. NEVER inject markupLine into Gemini TTS text —
   * bracket tags risk being read aloud; directedText stays punctuation-only.
   */
  markupLines?: VoiceMarkupLine[];
  /**
   * Single natural-language style string for Gemini TTS
   * speechMetadata.style (the `styleDirection` param of
   * generateVoiceoverWithChain). Base style first, then the delivery
   * arc, then per-line clauses in order.
   */
  styleDirection: string;
  /**
   * Full narration for the TTS `text` field: digit-spelled lines joined
   * with pause punctuation scaled to the planned pauses. No digits,
   * no bracket markup.
   */
  directedText: string;
  /** Sum of planned pauses between lines, seconds. */
  totalPauseSec: number;
  warnings: string[];
  /** Batch 15: set only when beat direction was applied. */
  beatProfile?: string;
  /**
   * Batch 17: set only when the style direction had to be bounded
   * to the provider cap. Truncation is disclosed here and in
   * warnings — never a silent mid-clause slice.
   */
  styleDirectionTruncation?: StyleDirectionTruncation;
}

export interface StyleDirectionTruncation {
  capChars: number;
  /** Length the unbounded direction would have been. */
  unboundedChars: number;
  /** Line numbers (1-based) whose clauses were kept whole. */
  includedLineClauses: number[];
  /** Line numbers (1-based) whose clauses were dropped whole. */
  droppedLineClauses: number[];
  /** True when the head (base + arc) itself had to be shortened. */
  headShortened: boolean;
  note: string;
}

/** Provider style-string cap this module bounds to (batch 3). */
export const STYLE_DIRECTION_CAP_CHARS = 1800;

/** Directed pace band (words/min). Above ~175 a reel read is rushed
 * even for a hook; below ~105 it drags. Style/beat offsets clamp
 * into this band — previously the cap was 185, so urgent+rapid
 * hooks were directed at a pace no listener can follow. */
export const VOICE_PACE_MIN_WPM = 105;
export const VOICE_PACE_MAX_WPM = 175;
/** Overall (pauses included) planned/measured pace target band. */
export const VOICE_OVERALL_WPM_BAND = { min: 115, max: 175 } as const;

// Batch 56 (batch55 hunt #1, WORST): a phone+guarantee line was
// directed into TTS verbatim. Screen fail-closed on a normalised
// copy (NFKC + format-strip, so invisible-split payloads read
// whole); bidi/tag/soft-hyphen payloads are withheld outright.
// ZWJ/ZWNJ alone stay legal (Hindi/Odia words). Withheld text is
// never echoed in warnings/reasons.
const VOICE_INVISIBLE_PAYLOAD =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b\u200e\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const VOICE_FORMAT_STRIP =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/gu;
const VOICE_INJECTION =
  /\b(ignore|disregard|forget)\s+(all\s+)?(previous|prior|above)\b|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
const VOICE_GUARANTEE = /\bguarantee[ds]?\b/i;
// Batch 64 owner fix (batch63 hunt #4): clearance claims were the
// one claim class not screened — an "all rights cleared" line was
// directed into TTS verbatim. Unified onto proofCard
// CLEARANCE_CLAIM_SOURCE; separators normalised so id-shaped
// "rights-cleared"/"licence_cleared" read whole.
const VOICE_CLEARANCE = new RegExp(CLEARANCE_CLAIM_SOURCE, 'i');
export function voiceTextBlocked(text: unknown): boolean {
  if (typeof text !== 'string') return true;
  // Batch 104 (batch103 hunt #1, WORST): secret/token label+code
  // (incl. squashed/leet), guaranteeing, cl34red, override
  // injection and spelled/digit-script phone read as not blocked
  // and were carried verbatim in sourceLine/styleDirection bound
  // for TTS. Belt proofCard hasUnsafeClaimText (which itself
  // belts the batch103 ownerClaimLabelUnsafe owner fold and the
  // digit-script/spelled-phone sensitive screen) on top of the
  // local screen below (defence in depth). Bare noun prose
  // ("secret ingredient", "queue token counter", "cleared the
  // desk") still passes; blocked text is withheld whole.
  if (hasUnsafeClaimText(text)) return true;
  if (VOICE_INVISIBLE_PAYLOAD.test(text)) return true;
  const norm = text.normalize('NFKC').replace(VOICE_FORMAT_STRIP, '');
  const spaced = norm.replace(/[-_]+/g, ' ');
  if (VOICE_INJECTION.test(spaced) || VOICE_GUARANTEE.test(spaced)
    || VOICE_CLEARANCE.test(spaced)) return true;
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(norm)) return true;
  if (/\b(otp|cvv|password|passwd|api[_-]?key|aadhaar|aadhar|pan card|account number|card number|ifsc)\b/i.test(norm)) return true;
  if ((norm.match(/\+?\d[\d .-]{7,}\d/g) ?? [])
    .some((run) => run.replace(/\D/g, '').length >= 9)) return true;
  // Shorter run explicitly named as phone/account/card/etc.
  const named = norm.match(
    /\b(?:account|acct|phone|mobile|whatsapp|card|aadhaar|aadhar)\b[^\d]{0,12}(\d[\d .-]{5,}\d)/i,
  );
  return !!named && named[1].replace(/\D/g, '').length >= 7;
}
function deepFreeze<T>(v: T): T {
  if (v && typeof v === 'object') {
    for (const child of Object.values(v as Record<string, unknown>)) deepFreeze(child);
    Object.freeze(v);
  }
  return v;
}
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
/** Empty, honest plan: direction withheld, nothing reaches TTS. */
function withheldVoicePlan(warning: string): VoiceDirectionPlan {
  return {
    lines: [], styleDirection: '', directedText: '',
    totalPauseSec: 0, warnings: [warning],
  };
}
function planTextBlocked(plan: unknown): boolean {
  // Batch 104: getter-safe (a throwing plan/line getter reads
  // blocked, never throws echoing) and the forged-plan echo
  // surfaces are screened too — markup lines and beat/emphasis
  // text in full; warnings/reasons/notes with the owner fold
  // only, since honest warnings name "guarantee/clearance" as
  // categories and must not block a clean directed plan.
  try {
    if (!isRec(plan) || !Array.isArray(plan.lines)) return true;
    if (typeof plan.directedText !== 'string' || typeof plan.styleDirection !== 'string') return true;
    if (voiceTextBlocked(plan.directedText) || voiceTextBlocked(plan.styleDirection)) return true;
    // Screened-delta only here: honest warnings name guarantee/
    // clearance as categories, which the lumped owner fold reads
    // as a claim; the delta still catches label+code/guaranteeing/
    // cl34red/injection/spelled/digit-script phone verbatim.
    const foldOnly = (v: unknown): boolean =>
      v !== undefined && (typeof v !== 'string' || hasScreenedClaimDelta(v));
    if (foldOnly(plan.directionStyle) || foldOnly(plan.beatProfile)) return true;
    for (const list of [plan.warnings, plan.styleSelectionReasons]) {
      if (list !== undefined
        && (!Array.isArray(list) || list.some((w) => foldOnly(w)))) return true;
    }
    if (plan.styleDirectionTruncation !== undefined
      && (!isRec(plan.styleDirectionTruncation)
        || foldOnly(plan.styleDirectionTruncation.note))) return true;
    if (plan.markupLines !== undefined
      && (!Array.isArray(plan.markupLines) || plan.markupLines.some((m) => !isRec(m)
        || voiceTextBlocked(m.spokenLine) || voiceTextBlocked(m.markupLine)
        || voiceTextBlocked(m.emotion) || voiceTextBlocked(m.deliveryNote)))) return true;
    return plan.lines.some((l) => !isRec(l)
      || voiceTextBlocked(l.sourceLine) || voiceTextBlocked(l.spokenLine)
      || voiceTextBlocked(l.directedLine) || voiceTextBlocked(l.styleClause)
      || voiceTextBlocked(l.emotion)
      || (l.beat !== undefined && (!isRec(l.beat) || voiceTextBlocked(l.beat.reason)))
      || (l.emphasis !== undefined && (!Array.isArray(l.emphasis)
        || l.emphasis.some((e) => !isRec(e) || voiceTextBlocked(e.word)))));
  } catch { return true; }
}

/**
 * Bound a style direction intelligently instead of slicing at the
 * cap (batch 17: the old `.slice(0, 1800)` silently cut the last
 * per-line clauses — usually payoff/CTA — mid-word, so the lines
 * that matter most lost their direction with no disclosure).
 * Priority: head (workspace base + arc) first, then hook clause,
 * payoff/CTA clauses, then remaining lines in order. Clauses are
 * kept or dropped WHOLE and emitted in line order; every drop is
 * reported in the returned truncation record.
 */
function boundStyleDirectionInner(params: {
  head: string;
  lineClauses: string[];
  capChars?: number;
}): { styleDirection: string; truncation: StyleDirectionTruncation | null } {
  if (!isRec(params) || typeof params.head !== 'string'
    || !Array.isArray(params.lineClauses)
    || params.lineClauses.some((c) => typeof c !== 'string')
    || (params.capChars !== undefined
      && (!Number.isInteger(params.capChars)
        || params.capChars < 1 || params.capChars > STYLE_DIRECTION_CAP_CHARS))
    || voiceTextBlocked(params.head)
    || params.lineClauses.some((c) => voiceTextBlocked(c))) {
    return { styleDirection: '', truncation: null };
  }
  const cap = params.capChars ?? STYLE_DIRECTION_CAP_CHARS;
  const head = params.head.trim();
  const clauses = params.lineClauses;
  const unbounded = [head, clauses.length ? `Delivery by line — ${clauses.join('; ')}.` : '']
    .filter(Boolean)
    .join(' ');
  if (unbounded.length <= cap) {
    return { styleDirection: unbounded, truncation: null };
  }

  // Shorten an over-cap head at a sentence boundary (never
  // mid-word); a single over-cap sentence is word-boundary cut.
  let boundedHead = head;
  let headShortened = false;
  if (boundedHead.length > cap) {
    headShortened = true;
    const sentences = boundedHead.match(/[^.!?]+[.!?]+/g) ?? [];
    let kept = '';
    for (const sentence of sentences) {
      if ((kept + sentence).trim().length > cap) break;
      kept += sentence;
    }
    boundedHead = kept.trim();
    if (!boundedHead) {
      const cut = head.slice(0, cap);
      boundedHead = cut.slice(0, Math.max(0, cut.lastIndexOf(' '))).trim();
    }
  }

  const prefix = 'Delivery by line — ';
  const budgetForClauses = cap - boundedHead.length - (boundedHead ? 1 : 0) - prefix.length - 1;
  const included = new Set<number>();
  if (budgetForClauses > 0 && clauses.length > 0) {
    // Hook first, then payoff/CTA (last two), then the rest in order.
    const priority = [
      0,
      clauses.length - 1,
      clauses.length - 2,
      ...clauses.map((_, i) => i),
    ].filter((i, pos, arr) => i >= 0 && arr.indexOf(i) === pos);
    let used = 0;
    for (const i of priority) {
      const cost = clauses[i].length + (included.size ? 2 : 0);
      if (used + cost <= budgetForClauses) {
        included.add(i);
        used += cost;
      }
    }
  }
  const includedIdx = [...included].sort((a, b) => a - b);
  const droppedIdx = clauses.map((_, i) => i).filter((i) => !included.has(i));
  const styleDirection = [
    boundedHead,
    includedIdx.length
      ? `${prefix}${includedIdx.map((i) => clauses[i]).join('; ')}.`
      : '',
  ]
    .filter(Boolean)
    .join(' ');
  const truncation: StyleDirectionTruncation = {
    capChars: cap,
    unboundedChars: unbounded.length,
    includedLineClauses: includedIdx.map((i) => i + 1),
    droppedLineClauses: droppedIdx.map((i) => i + 1),
    headShortened,
    note:
      `Voice style direction bounded to ${cap} chars (unbounded ${unbounded.length}): ` +
      `${headShortened ? 'head shortened at a sentence boundary; ' : ''}` +
      (droppedIdx.length
        ? `per-line clause(s) for line(s) ${droppedIdx.map((i) => i + 1).join(', ')} dropped whole (hook/payoff/CTA prioritised) — those lines keep punctuation pauses in the spoken text but lose their style clause. Disclosed, not silent.`
        : 'all per-line clauses kept whole.'),
  };
  return { styleDirection, truncation };
}

/**
 * Compose the final TTS style string from a directed plan
 * (batch 17 dilution fix). The plan already carries the workspace
 * base style verbatim at its head plus the arc and per-line beat
 * clauses, so the pipeline must NOT prepend the base again or add
 * a generic "talking quietly at night" direction that contradicts
 * the directed arc/pace — that prepend diluted every non-rapid
 * run's direction and duplicated the base. Rapid runs keep the
 * plan's brisk arc; the explicit pace override is appended only
 * when the plan does not already state a brisk pace.
 */
function composeTtsStyleDirectionInner(params: {
  plan: VoiceDirectionPlan;
  rapidList: boolean;
}): { styleDirection: string; disclosure: string } {
  if (!isRec(params) || planTextBlocked(params.plan)) {
    return {
      styleDirection: '',
      disclosure: 'TTS style direction withheld — plan missing or carries sensitive/guarantee/injection text; nothing is sent to TTS.',
    };
  }
  const planDirection = params.plan.styleDirection.trim();
  const truncationNote = params.plan.styleDirectionTruncation?.note;
  if (!params.rapidList) {
    return {
      styleDirection: planDirection,
      disclosure:
        'TTS style direction is the directed plan verbatim (workspace base + arc + per-line beat clauses); no generic quiet-night prepend, no duplicated base.' +
        (truncationNote ? ` ${truncationNote}` : ''),
    };
  }
  const alreadyBrisk = /brisk|words per minute/i.test(planDirection);
  const override =
    'Pace override for the rapid numbered list format: brisk, energetic list delivery at about one hundred sixty words per minute, short pauses between points, clear Hindi/Hinglish pronunciation, natural and human, never theatrical, never robotic, and NOT a slow quiet night-time pace.';
  if (alreadyBrisk && planDirection.length + override.length + 1 > STYLE_DIRECTION_CAP_CHARS) {
    return {
      styleDirection: planDirection,
      disclosure:
        'TTS style direction is the directed rapid-list plan verbatim; the pace override was not appended because the plan already states brisk per-line pace and appending would exceed the style cap. No duplicated base.' +
        (truncationNote ? ` ${truncationNote}` : ''),
    };
  }
  return {
    styleDirection: alreadyBrisk ? planDirection : `${planDirection} ${override}`.trim(),
    disclosure:
      'TTS style direction is the directed rapid-list plan (workspace base carried once, inside the plan)' +
      (alreadyBrisk ? ' with its brisk per-line pace.' : ' plus the rapid pace override.') +
      (truncationNote ? ` ${truncationNote}` : ''),
  };
}

export interface VoiceDirectionInput {
  /** Voiceover lines in scene order (plain strings or scene-like objects). */
  lines: Array<string | { voiceoverLine: string }>;
  /** Brain plan subset that shapes delivery; all fields optional. */
  plan?: Partial<Pick<BrainPlan, 'suggestedFormat' | 'structure' | 'cadenceProfile' | 'hookFamily' | 'cta'>>;
  /** Declared target emotion from the script stage, if any. */
  targetEmotion?: string;
  /** Workspace voice style, kept verbatim at the head of styleDirection. */
  baseStyleDirection?: string;
  /** Batch 6: explicit direction style; wins over niche/goal selection. */
  styleId?: VoiceDirectionStyleId;
  /** Batch 6 brain-plan-like selection inputs (all optional). */
  niche?: string;
  goal?: string;
  topic?: string;
  /**
   * Batch 15: derive pacing/emphasis/pauses from script beats
   * (hook pause, verdict emphasis, list cadence, comedy punchline,
   * tutorial step pauses) shaped by niche. Opt-in so existing
   * callers keep the batch-3/6 plan byte-identical.
   */
  beatDirection?: boolean;
  /** Format hint for beats: rapid_list | tutorial | comedy | list... */
  format?: string;
}

// ---------------------------------------------------------------------------
// Vocabulary (deterministic emphasis selection)
// ---------------------------------------------------------------------------

const NUMBER_WORDS = new Set([
  'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen',
  'eighteen', 'nineteen', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy',
  'eighty', 'ninety', 'hundred', 'thousand', 'lakh', 'crore', 'million', 'billion',
  'percent', 'half', 'double', 'triple', 'first', 'second', 'third', 'fourth',
  'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'last',
]);
const CONTRAST_WORDS = new Set([
  'but', 'instead', 'actually', 'rather', 'yet', 'however', 'stop', 'wait',
  'real', 'truth', 'secret', 'mistake', 'wrong', 'myth',
]);
const PAYOFF_WORDS = new Set([
  'free', 'save', 'saves', 'saved', 'grow', 'grows', 'growth', 'win', 'wins',
  'earn', 'earns', 'profit', 'rich', 'easy', 'simple', 'finally', 'result',
  'results', 'change', 'changes', 'works', 'proven',
]);
const NEGATION_WORDS = new Set(['never', 'not', 'no', 'nobody', 'nothing', 'none', 'dont', "don't", 'cant', "can't", 'wont', "won't"]);
const SUPERLATIVE_WORDS = new Set(['best', 'worst', 'biggest', 'smallest', 'only', 'every', 'always', 'exactly', 'most', 'least']);

const REASON_SCORE: Record<EmphasisReason, number> = {
  number: 5,
  contrast: 4,
  payoff: 4,
  negation: 3,
  superlative: 3,
};

function cleanWord(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z']/g, '');
}

function emphasisReasonFor(word: string): EmphasisReason | null {
  if (NUMBER_WORDS.has(word)) return 'number';
  if (CONTRAST_WORDS.has(word)) return 'contrast';
  if (PAYOFF_WORDS.has(word)) return 'payoff';
  if (NEGATION_WORDS.has(word)) return 'negation';
  if (SUPERLATIVE_WORDS.has(word)) return 'superlative';
  return null;
}

/**
 * Pick at most `maxPerLine` emphasis words for a line: highest reason
 * score wins, earlier position breaks ties, chosen words are returned
 * in spoken order. The opener is skipped unless it is a number word
 * (stressing "But…" reads as shouting, stressing "Three…" is the hook).
 */
export function selectEmphasisWords(spokenLine: string, maxPerLine = 2): EmphasisWord[] {
  if (typeof spokenLine !== 'string' || !spokenLine.trim()
    || spokenLine.length > 500 || voiceTextBlocked(spokenLine)
    || !Number.isInteger(maxPerLine) || maxPerLine < 0 || maxPerLine > 5) {
    return [];
  }
  const words = spokenLine.split(/\s+/).filter(Boolean);
  const candidates: Array<EmphasisWord & { score: number }> = [];
  words.forEach((raw, i) => {
    const word = cleanWord(raw);
    if (!word) return;
    const reason = emphasisReasonFor(word);
    if (!reason) return;
    if (i === 0 && reason !== 'number') return;
    candidates.push({ word, wordIndex: i, reason, score: REASON_SCORE[reason] });
  });
  candidates.sort((a, b) => b.score - a.score || a.wordIndex - b.wordIndex);
  return candidates
    .slice(0, Math.max(0, maxPerLine))
    .sort((a, b) => a.wordIndex - b.wordIndex)
    .map(({ word, wordIndex, reason }) => ({ word, wordIndex, reason }));
}

// ---------------------------------------------------------------------------
// Role / emotion / pace assignment
// ---------------------------------------------------------------------------

function isRapid(input: VoiceDirectionInput): boolean {
  return (
    input.plan?.suggestedFormat === 'rapid_list' ||
    input.plan?.structure === 'rapid_list' ||
    input.plan?.cadenceProfile === 'rapid'
  );
}

function assignRoles(count: number, rapid: boolean, hasCta: boolean): VoiceLineRole[] {
  if (count === 0) return [];
  if (count === 1) return ['hook'];
  const roles: VoiceLineRole[] = new Array(count).fill(rapid ? 'point' : 'body');
  roles[0] = 'hook';
  if (hasCta && count >= 3) roles[count - 1] = 'cta';
  // Payoff = last content line before the CTA (or the final line).
  const payoffIdx = hasCta && count >= 3 ? count - 2 : count - 1;
  if (payoffIdx > 0) roles[payoffIdx] = 'payoff';
  return roles;
}

const ROLE_EMOTION: Record<VoiceLineRole, string> = {
  hook: 'urgent, direct, like stopping a friend mid-scroll',
  point: 'crisp and confident, each point landing cleanly',
  body: 'warm and conversational, explaining to one person',
  payoff: 'slower, weight on every word, letting it land',
  cta: 'friendly and light, an invitation not a command',
};

const ROLE_ENERGY: Record<VoiceLineRole, number> = {
  hook: 5,
  point: 4,
  body: 3,
  payoff: 4,
  cta: 3,
};

function paceFor(role: VoiceLineRole, cadence: BrainPlan['cadenceProfile'] | undefined, rapid: boolean): number {
  if (rapid) return role === 'payoff' ? 145 : role === 'hook' ? 165 : 160;
  switch (cadence) {
    case 'explainer':
      return role === 'payoff' ? 125 : 140;
    case 'story':
      return role === 'payoff' ? 118 : 132;
    case 'cinematic':
      return role === 'payoff' ? 110 : 122;
    case 'demo':
      return 150;
    default:
      return role === 'payoff' ? 128 : role === 'hook' ? 152 : 142;
  }
}

/**
 * Planned silence around a line. Rules (batch-3 spec):
 * - a real beat AFTER the hook so it registers before point one;
 * - the longest pause BEFORE the payoff (anticipation), shorter in
 *   rapid-list cadence where points tick at a uniform short gap;
 * - a breath before any long line (>14 words) so it is not rushed;
 * - a short settle before the CTA so it does not collide with payoff.
 */
function pausesFor(
  role: VoiceLineRole,
  index: number,
  count: number,
  wordCount: number,
  rapid: boolean
): { pauseBeforeSec: number; pauseAfterSec: number; breathBefore: boolean } {
  const gap = rapid ? 0.18 : 0.3;
  let pauseBeforeSec = index === 0 ? 0 : gap;
  let pauseAfterSec = index === count - 1 ? 0 : gap;
  if (role === 'hook' && count > 1) pauseAfterSec = rapid ? 0.28 : 0.45;
  if (role === 'payoff' && index > 0) pauseBeforeSec = rapid ? 0.35 : 0.6;
  if (role === 'cta' && index > 0) pauseBeforeSec = rapid ? 0.3 : 0.45;
  const breathBefore = wordCount > 14 && index > 0;
  if (breathBefore) pauseBeforeSec = Math.max(pauseBeforeSec, rapid ? 0.3 : 0.5);
  return { pauseBeforeSec, pauseAfterSec, breathBefore };
}

/** Punctuation that realises a planned pause inside spoken text. */
function pausePunctuation(pauseSec: number): string {
  if (pauseSec >= 0.55) return ' … ';
  if (pauseSec >= 0.35) return ' — ';
  if (pauseSec > 0) return ' ';
  return ' ';
}

/**
 * In-line breath: on payoff/body lines with a contrast pivot
 * ("… but …", "… instead …"), put an ellipsis beat before the pivot
 * so the turn is heard. Only punctuation — never bracket tags.
 */
function applyInlineBreath(spokenLine: string, role: VoiceLineRole): string {
  if (role !== 'payoff' && role !== 'body') return spokenLine;
  const match = spokenLine.match(/^(.*\S)\s+(but|instead|actually)\b(.*)$/i);
  if (!match || match[1].split(/\s+/).length < 3) return spokenLine;
  return `${match[1]} … ${match[2]}${match[3]}`;
}

/**
 * In-line breath for long lines: a >16-word line with no internal
 * punctuation gives TTS (and a human reader) nowhere to breathe, so
 * it rushes or gasps at the end. Insert ONE comma before the
 * conjunction nearest the middle — punctuation only, words unchanged.
 * Lines that already carry ,;:—… keep their own phrasing.
 */
function applyLongLineBreath(spokenLine: string): string {
  const words = spokenLine.split(/\s+/).filter(Boolean);
  if (words.length <= 16 || /[,;:—…]/.test(spokenLine)) return spokenLine;
  const mid = words.length / 2;
  let best = -1;
  words.forEach((w, i) => {
    if (i < 4 || i > words.length - 4) return;
    if (/^(and|but|because|so|while|when|which)$/i.test(cleanWord(w))) {
      if (best < 0 || Math.abs(i - mid) < Math.abs(best - mid)) best = i;
    }
  });
  if (best < 0) return spokenLine;
  words[best - 1] = `${words[best - 1]},`;
  return words.join(' ');
}

function ensureTerminalPunctuation(line: string): string {
  const trimmed = line.trim();
  if (!trimmed) return trimmed;
  return /[.!?…]$/.test(trimmed) ? trimmed : `${trimmed}.`;
}

// ---------------------------------------------------------------------------
// Main builder
// ---------------------------------------------------------------------------

function buildVoiceDirectionInner(input: VoiceDirectionInput): VoiceDirectionPlan {
  const warnings: string[] = [];
  if (!isRec(input) || !Array.isArray(input.lines) || input.lines.length > 50) {
    return withheldVoicePlan(
      'Voice direction withheld — input missing/corrupt or over 50 lines; nothing is sent to TTS.',
    );
  }
  const rawEntries = input.lines.map((l) =>
    typeof l === 'string' ? l : isRec(l) ? l.voiceoverLine : null);
  if (rawEntries.some((l) => typeof l !== 'string')) {
    return withheldVoicePlan(
      'Voice direction withheld — a line is corrupt; nothing is sent to TTS.',
    );
  }
  const rawLines = (rawEntries as string[]).map((l) => l.trim()).filter(Boolean);
  if (rawLines.some((l) => l.length > 500 || voiceTextBlocked(l))) {
    return withheldVoicePlan(
      'Voice direction withheld — a line carries sensitive, guarantee, clearance, injection or invisible-payload text (never echoed here); rewrite it and regenerate. Nothing is sent to TTS.',
    );
  }
  // Optional free-text shaping fields: blocked values are dropped
  // whole (disclosed), never folded into the TTS style string.
  const cleanOpt = (v: unknown, label: string, max: number): string | undefined => {
    if (v === undefined || v === null) return undefined;
    if (typeof v !== 'string' || v.length > max || voiceTextBlocked(v)) {
      warnings.push(`${label} withheld — corrupt/sensitive/guarantee/clearance text is never directed into TTS.`);
      return undefined;
    }
    return v.trim() || undefined;
  };
  const safeInput: VoiceDirectionInput = {
    ...input,
    targetEmotion: cleanOpt(input.targetEmotion, 'Target emotion', 200),
    baseStyleDirection: cleanOpt(input.baseStyleDirection, 'Base style direction', 1000),
    niche: cleanOpt(input.niche, 'Niche', 80),
    goal: cleanOpt(input.goal, 'Goal', 200),
    topic: cleanOpt(input.topic, 'Topic', 500),
    format: cleanOpt(input.format, 'Format', 80),
    plan: isRec(input.plan) ? input.plan : undefined,
  };
  const rapid = isRapid(safeInput);
  const ctaType = safeInput.plan?.cta?.type;
  const hasCta = Boolean(ctaType && ctaType !== 'none');
  const roles = assignRoles(rawLines.length, rapid, hasCta);
  const targetEmotion = safeInput.targetEmotion;

  const lines: DirectedVoiceLine[] = rawLines.map((sourceLine, index) => {
    const spelled = spellOutDigitsInVoiceover(sourceLine);
    if (spelled.unrepaired || /\d/.test(spelled.text)) {
      warnings.push(
        `Line ${index + 1} still contains digits after spelling-out — spoken text must never carry digits; rewrite the line in words.`
      );
    }
    const spokenLine = ensureTerminalPunctuation(spelled.text.trim());
    const role = roles[index];
    const wordCount = spokenLine.split(/\s+/).filter(Boolean).length;
    const { pauseBeforeSec, pauseAfterSec, breathBefore } = pausesFor(
      role, index, rawLines.length, wordCount, rapid
    );
    const emphasis = selectEmphasisWords(spokenLine, role === 'hook' || role === 'payoff' ? 2 : 1);
    const emotion =
      role === 'payoff' && targetEmotion
        ? `${targetEmotion}, ${ROLE_EMOTION.payoff}`
        : ROLE_EMOTION[role];
    const paceWpm = paceFor(role, safeInput.plan?.cadenceProfile, rapid);
    const emphasisClause = emphasis.length
      ? `, stress "${emphasis.map((e) => e.word).join('" and "')}"`
      : '';
    const pauseClause =
      pauseBeforeSec >= 0.35
        ? `, take a ${pauseBeforeSec.toFixed(2).replace(/0$/, '')}s beat of silence before it`
        : breathBefore
          ? ', breathe before it'
          : '';
    return {
      index,
      role,
      sourceLine,
      spokenLine,
      directedLine: applyLongLineBreath(applyInlineBreath(spokenLine, role)),
      emotion,
      energy: ROLE_ENERGY[role],
      paceWpm,
      pauseBeforeSec,
      pauseAfterSec,
      breathBefore,
      emphasis,
      styleClause: `line ${index + 1} (${role}): ${emotion}, about ${paceWpm} words per minute${emphasisClause}${pauseClause}`,
    };
  });

  const base = safeInput.baseStyleDirection?.replace(/\.$/, '');
  const arc = rapid
    ? 'Brisk numbered-list delivery: short even gaps between points, energy stays up, never a slow quiet night-time pace, never theatrical or robotic'
    : 'Natural human delivery with a clear arc: urgent hook, conversational middle, slower weighted payoff, light friendly close; vary pace and energy line to line so it never sounds monotone or robotic';
  const emotionClause = targetEmotion ? ` Overall target emotion: ${targetEmotion}, never anger at a person.` : '';
  const bounded = boundStyleDirection({
    head: [base ? `${base}.` : '', `${arc}.${emotionClause}`].filter(Boolean).join(' '),
    lineClauses: lines.map((l) => l.styleClause),
  });
  const styleDirection = bounded.styleDirection;
  if (bounded.truncation) warnings.push(bounded.truncation.note);

  let directedText = '';
  lines.forEach((line, i) => {
    if (i === 0) {
      directedText = line.directedLine;
    } else {
      // The pause before this line wins over the previous line's
      // pause-after when they disagree (payoff beat is deliberate).
      const pause = Math.max(line.pauseBeforeSec, lines[i - 1].pauseAfterSec);
      directedText += pausePunctuation(pause) + line.directedLine;
    }
  });

  const totalPauseSec =
    Math.round(
      lines.slice(1).reduce(
        (sum, line, i) => sum + Math.max(line.pauseBeforeSec, lines[i].pauseAfterSec),
        0
      ) * 100
    ) / 100;

  const plan: VoiceDirectionPlan = {
    lines,
    styleDirection,
    directedText,
    totalPauseSec,
    warnings,
    ...(bounded.truncation ? { styleDirectionTruncation: bounded.truncation } : {}),
  };
  // Batch 6 opt-in: a named style (explicit, or selected from
  // niche/goal/topic) re-directs pace/energy/pauses/emphasis. Without
  // any of those inputs the batch-3 plan is returned byte-identical,
  // so existing pipeline callers see no silent change.
  const directed =
    safeInput.styleId || safeInput.niche || safeInput.goal || safeInput.topic
      ? applyVoiceDirectionStyle(plan, selectVoiceDirectionStyle(safeInput))
      : plan;
  if (safeInput.beatDirection) {
    return applyVoiceBeatDirection(directed, {
      niche: safeInput.niche,
      topic: safeInput.topic,
      format: safeInput.format,
      rapid,
    });
  }
  return directed;
}

// ---------------------------------------------------------------------------
// Anti-monotone audit
// ---------------------------------------------------------------------------

export interface MonotoneIssue {
  code:
    | 'flat_line_lengths'
    | 'uniform_punctuation'
    | 'no_emphasis'
    | 'emphasis_overload'
    | 'repeated_opener'
    | 'all_long_lines'
    | 'digits_in_spoken_text'
    | 'sensitive_or_guarantee_line'
    | 'too_few_lines';
  severity: 'warn' | 'fail';
  message: string;
  /** Concrete rewrite instruction for the script stage / repair pass. */
  repairDirective: string;
}

export interface MonotoneAudit {
  /** 0 (flat read guaranteed) .. 100 (varied, directable script). */
  score: number;
  grade: 'varied' | 'acceptable' | 'flat';
  lineWordCounts: number[];
  /** Coefficient of variation of line word counts (std/mean). */
  lengthCv: number;
  punctuationKinds: string[];
  emphasisPerLine: number;
  issues: MonotoneIssue[];
}

/**
 * Deterministic flatness check on the script itself — TTS direction
 * cannot rescue a script where every line is the same length, ends
 * the same way, and stresses nothing. Thresholds are working rules,
 * disclosed in each issue; this audits directability, not quality.
 */
function auditMonotoneInner(linesInput: Array<string | { voiceoverLine: string }>): MonotoneAudit {
  const entries = Array.isArray(linesInput) ? linesInput.slice(0, 50) : [];
  const corrupt = !Array.isArray(linesInput) || linesInput.length > 50
    || entries.some((l) => typeof l !== 'string'
      && !(isRec(l) && typeof l.voiceoverLine === 'string'));
  const lines = entries
    .map((l) => (typeof l === 'string' ? l : isRec(l) && typeof l.voiceoverLine === 'string' ? l.voiceoverLine : ''))
    .map((l) => l.trim())
    .filter(Boolean);
  const blockedLines = lines.filter((l) => l.length > 500 || voiceTextBlocked(l));
  const issues: MonotoneIssue[] = [];
  const lineWordCounts = lines.map((l) => l.split(/\s+/).filter(Boolean).length);
  const mean = lineWordCounts.length
    ? lineWordCounts.reduce((a, b) => a + b, 0) / lineWordCounts.length
    : 0;
  const variance = lineWordCounts.length
    ? lineWordCounts.reduce((a, b) => a + (b - mean) ** 2, 0) / lineWordCounts.length
    : 0;
  const lengthCv = mean > 0 ? Math.round((Math.sqrt(variance) / mean) * 1000) / 1000 : 0;

  const punctuationKinds = Array.from(
    new Set(lines.join(' ').match(/[.!?…—,:;]/g) ?? [])
  ).sort();
  const emphasisTotal = lines.reduce(
    (sum, l) => sum + selectEmphasisWords(spellOutDigitsInVoiceover(l).text, 2).length,
    0
  );
  const emphasisPerLine = lines.length
    ? Math.round((emphasisTotal / lines.length) * 100) / 100
    : 0;

  if (lines.length < 3) {
    issues.push({
      code: 'too_few_lines',
      severity: 'warn',
      message: `Only ${lines.length} voiceover line(s) — too few to judge or direct an arc.`,
      repairDirective: 'Split the narration into at least hook / body / payoff lines so delivery can vary.',
    });
  }
  if (corrupt || blockedLines.length) {
    issues.push({
      code: 'sensitive_or_guarantee_line',
      severity: 'fail',
      message: 'A line is corrupt or carries sensitive/guarantee/clearance/injection text (never echoed here) — direction is withheld, not graded.',
      repairDirective: 'Rewrite the flagged line without contact details, credentials, guarantee/clearance claims or instruction text, then re-audit.',
    });
  }
  if (lines.length >= 3 && lengthCv < 0.18) {
    issues.push({
      code: 'flat_line_lengths',
      severity: lengthCv < 0.1 ? 'fail' : 'warn',
      message: `Line lengths barely vary (word counts ${lineWordCounts.join('/')}, CV ${lengthCv}) — a metronome read.`,
      repairDirective:
        'Rewrite so lengths contrast: a short hook (under 8 words), one longer explanatory line, and a short payoff line. Aim for CV above 0.25.',
    });
  }
  if (lines.length >= 3 && punctuationKinds.length <= 1) {
    issues.push({
      code: 'uniform_punctuation',
      severity: 'warn',
      message: `Only "${punctuationKinds[0] ?? 'no'}" punctuation across the script — no questions, beats or pivots for the voice to play.`,
      repairDirective:
        'Add one question or ellipsis beat and one contrast pivot ("… but …") so intonation has somewhere to go.',
    });
  }
  if (lines.length >= 3 && emphasisPerLine < 0.5) {
    issues.push({
      code: 'no_emphasis',
      severity: 'warn',
      message: `Almost nothing to stress (${emphasisPerLine} emphasis words/line) — no numbers, contrasts or payoff words.`,
      repairDirective:
        'Put a concrete number (spelled out), a contrast ("instead", "actually") or a payoff word in at least every second line.',
    });
  }
  if (emphasisPerLine > 1.8) {
    issues.push({
      code: 'emphasis_overload',
      severity: 'warn',
      message: `Emphasis overload (${emphasisPerLine}/line) — stressing everything stresses nothing.`,
      repairDirective: 'Keep one stressed word per line; move extra numbers/claims to the on-screen caption.',
    });
  }
  const openers = lines.map((l) => cleanWord(l.split(/\s+/)[0] ?? ''));
  const repeated = openers.filter((o, i) => o && openers.indexOf(o) !== i);
  if (repeated.length >= 2) {
    issues.push({
      code: 'repeated_opener',
      severity: 'warn',
      message: `Lines keep opening with the same word ("${repeated[0]}") — chant-like delivery.`,
      repairDirective: 'Vary line openers; keep list numbering on screen, not in every spoken line.',
    });
  }
  if (lines.length >= 3 && lineWordCounts.every((c) => c > 14)) {
    issues.push({
      code: 'all_long_lines',
      severity: 'fail',
      message: `Every line is over 14 words (${lineWordCounts.join('/')}) — no breath points, rushed monotone.`,
      repairDirective: 'Cut each line to one idea; move detail to captions. At least the hook and payoff should be under 10 words.',
    });
  }
  const digitLines = lines.filter((l) => /\d/.test(spellOutDigitsInVoiceover(l).text));
  if (digitLines.length) {
    issues.push({
      code: 'digits_in_spoken_text',
      severity: 'fail',
      message: `${digitLines.length} line(s) still contain digits after spelling-out — digits belong on screen only.`,
      repairDirective: 'Rewrite those numbers as words by hand; the automatic speller could not repair them.',
    });
  }

  let score = 100;
  for (const issue of issues) score -= issue.severity === 'fail' ? 25 : 12;
  if (lengthCv >= 0.35) score = Math.min(100, score + 5);
  score = Math.max(0, Math.min(100, score));
  // Batch 56: too few / corrupt / blocked lines are unmeasured —
  // null input graded 88 "varied" before. Cap below acceptable.
  if (lines.length < 3 || corrupt || blockedLines.length) score = Math.min(score, 40);
  const grade: MonotoneAudit['grade'] = score >= 80 ? 'varied' : score >= 55 ? 'acceptable' : 'flat';
  return { score, grade, lineWordCounts, lengthCv, punctuationKinds, emphasisPerLine, issues };
}

// ---------------------------------------------------------------------------
// Honest voice-lane status (for UI display)
// ---------------------------------------------------------------------------

export type ElevenLabsLaneState = 'paid' | 'free' | 'unconfigured' | 'unknown';

export interface VoiceLaneStatus {
  id: VoiceoverSourceId;
  label: string;
  status: 'ready' | 'blocked' | 'unavailable';
  /** Plain-language reason, safe to show verbatim in the UI. */
  detail: string;
  selected: boolean;
}

export interface VoiceLaneReport {
  lanes: VoiceLaneStatus[];
  selectedSource: VoiceoverSourceId;
  /** e.g. "Voice: Human take (recorded, 31s)" — matches humanVoice labels. */
  displayLabel: string;
  /** One-line honest summary of why this lane will be used. */
  summary: string;
}

export interface VoiceLaneInput {
  humanTake?: HumanVoiceTake | null;
  /**
   * Batch 40: a real take file/record exists on the server (its
   * bytes/duration are not in this input). Replaces the fabricated
   * {audioDataUrl:'file', durationSeconds:1} take the pipeline used
   * to pass — a label is not a recording. Alignment still decides
   * whether it drives the reel; TTS fallback stays disclosed.
   */
  humanTakeEvidenced?: boolean;
  elevenLabs?: ElevenLabsLaneState;
  geminiTtsAvailable?: boolean;
  edgeTtsAvailable?: boolean;
}

/**
 * Lane status in the same priority order as selectVoiceoverSource
 * (human take > ElevenLabs paid > Gemini TTS > edge-tts), with the
 * blocked/unavailable reasons spelled out instead of hidden. The
 * ElevenLabs free plan is reported as blocked, never as ready:
 * its licence is non-commercial, so it cannot voice a client reel.
 */
function buildVoiceLaneStatusInner(input: VoiceLaneInput = {}): VoiceLaneReport {
  const elevenLabs = input.elevenLabs ?? 'unknown';
  // Batch 40: omitted availability is unmeasured = unavailable.
  // Gemini used to default ready, inventing a configured provider.
  const geminiAvailable = input.geminiTtsAvailable === true;
  const edgeAvailable = input.edgeTtsAvailable === true;
  const selection = selectVoiceoverSource({
    humanTake: input.humanTake,
    elevenLabsPaid: elevenLabs === 'paid',
    geminiTtsAvailable: geminiAvailable,
    edgeTtsAvailable: edgeAvailable,
  });

  const humanValid = isValidHumanVoiceTake(input.humanTake);
  const humanEvidenced = humanValid || input.humanTakeEvidenced === true;
  const selectedSource: VoiceoverSourceId = humanEvidenced ? 'human' : selection.source;
  const displayLabel = humanValid
    ? selection.displayVoiceLabel
    : humanEvidenced
      ? 'Voice: Human take (recorded file supplied)'
      : selection.displayVoiceLabel;
  const lanes: VoiceLaneStatus[] = [
    {
      id: 'human',
      label: 'Human take',
      status: humanEvidenced ? 'ready' : 'unavailable',
      detail: humanValid
        ? `Recorded take ready (${Math.max(1, Math.round(input.humanTake!.durationSeconds))}s) — real voice, always preferred over TTS.`
        : humanEvidenced
          ? 'Recorded take file supplied — segment alignment decides whether it drives the reel; any TTS fallback is disclosed, never silent.'
          : 'No recorded take yet — record or import one and it will drive the reel instead of TTS.',
      selected: selectedSource === 'human',
    },
    {
      id: 'elevenlabs',
      label: 'ElevenLabs',
      status: elevenLabs === 'paid' ? 'ready' : elevenLabs === 'free' ? 'blocked' : 'unavailable',
      detail:
        elevenLabs === 'paid'
          ? 'Paid tier confirmed — premium TTS available (prebuilt voice, never cloned).'
          : elevenLabs === 'free'
            ? 'Free plan is non-commercial — blocked for client reels. Upgrade to a paid tier to unlock.'
            : elevenLabs === 'unconfigured'
              ? 'No ElevenLabs key configured.'
              : 'ElevenLabs tier not checked yet — treated as unavailable until a paid tier is confirmed.',
      selected: selectedSource === 'elevenlabs',
    },
    {
      id: 'gemini_tts',
      label: 'Gemini TTS',
      status: geminiAvailable ? 'ready' : 'unavailable',
      detail: geminiAvailable
        ? 'Configured TTS lane — directed per line (emotion, pauses, emphasis) via the style string.'
        : 'Gemini TTS not confirmed configured (no key on record, probe failed, or status not checked yet).',
      selected: selectedSource === 'gemini_tts',
    },
    {
      id: 'edge_tts',
      label: 'edge-tts',
      status: edgeAvailable ? 'ready' : 'unavailable',
      detail: edgeAvailable
        ? 'Free local fallback installed on this machine.'
        : 'Free local fallback not confirmed installed here (desktop only, or status not checked yet).',
      selected: selectedSource === 'edge_tts',
    },
  ];

  const selectedLane = lanes.find((l) => l.selected);
  return {
    lanes,
    selectedSource,
    displayLabel,
    summary: selectedLane
      ? `${displayLabel} — ${selectedLane.detail}`
      : displayLabel,
  };
}

// ---------------------------------------------------------------------------
// Batch 6: named TTS direction variants + anti-monotone direction audit
// + honest lane guidance
//
// Critique context (disclosed, small sample): Gemini TTS voice scored
// 1–2/10 across internal critique runs while a recorded human take
// scored 6/10; ElevenLabs free is licence-blocked. Direction variants
// are the honest ceiling-raiser available inside the TTS lane — they
// vary pace, energy, pauses and emphasis per line — but they do not
// turn TTS into a real voice, and the UI copy below says so. No voice
// cloning anywhere: prebuilt TTS voices or the buyer's own recording.
// ---------------------------------------------------------------------------

export type VoiceDirectionStyleId =
  | 'conversational_confident'
  | 'urgent_direct'
  | 'warm_storyteller'
  | 'calm_explainer';

export interface VoiceDirectionStyle {
  id: VoiceDirectionStyleId;
  label: string;
  description: string;
  /** Whole-reel arc directive folded into styleDirection. */
  arcDirective: string;
  /** Added to every line's pace (wpm), before role shaping. */
  paceOffsetWpm: number;
  /** Extra pace spread: hook/payoff move away from body pace by this. */
  paceSpreadWpm: number;
  /** Added to line energy (clamped 1..5). */
  energyOffset: number;
  /** Multiplier on planned pauses (clamped per line 0..0.9s). */
  pauseScale: number;
  /** Max emphasis words per line under this style. */
  emphasisMaxPerLine: number;
  roleEmotion: Record<VoiceLineRole, string>;
  bestFor: string;
  avoidWhen: string;
}

export const VOICE_DIRECTION_STYLES: readonly VoiceDirectionStyle[] = deepFreeze([
  {
    id: 'conversational_confident',
    label: 'Conversational confident',
    description: 'Talking to one person who trusts you: relaxed body, firm verdicts, no announcer voice.',
    arcDirective:
      'Conversational and confident, like explaining to one friend across a table: contractions and natural breaths, firm on verdicts, never announcer-like, never robotic',
    paceOffsetWpm: 0,
    paceSpreadWpm: 8,
    energyOffset: 0,
    pauseScale: 1,
    emphasisMaxPerLine: 2,
    roleEmotion: {
      hook: 'direct and personal, like stopping a friend mid-scroll',
      point: 'confident and plain-spoken, each point landing cleanly',
      body: 'warm and conversational, explaining to one person',
      payoff: 'slower, weight on every word, letting it land',
      cta: 'friendly and light, an invitation not a command',
    },
    bestFor: 'Default for education, finance, business and creator advice.',
    avoidWhen: 'Pure story/confession reels (use warm storyteller) or hard-sell urgency.',
  },
  {
    id: 'urgent_direct',
    label: 'Urgent direct',
    description: 'Fast, clipped, loss-framed: short gaps, stressed numbers, payoff still slowed so it registers.',
    arcDirective:
      'Urgent and direct, clipped sentences with short gaps, energy high but controlled, never shouting, never theatrical; slow down only for the payoff so the number lands',
    paceOffsetWpm: 14,
    paceSpreadWpm: 14,
    energyOffset: 1,
    pauseScale: 0.7,
    emphasisMaxPerLine: 2,
    roleEmotion: {
      hook: 'urgent, clipped, no warm-up — first words carry the stakes',
      point: 'fast and crisp, ticking points off without dragging',
      body: 'brisk and matter-of-fact, no filler words lingered on',
      payoff: 'suddenly slower and heavier than everything before it',
      cta: 'short, clear, one action only',
    },
    bestFor: 'Rapid lists, finance/business warnings, lead/sales goals, myth-busting.',
    avoidWhen: 'Sensitive, grief, health or trust-building topics — urgency reads as pressure.',
  },
  {
    id: 'warm_storyteller',
    label: 'Warm storyteller',
    description: 'Slower, breath-led, scene-first: longer beats before turns, soft payoff, one stressed word at most.',
    arcDirective:
      'Warm storyteller delivery: unhurried, breath before each turn, small smiles audible in the voice, scenes painted slowly, never a slow quiet night-time monotone — pace still rises at the turn',
    paceOffsetWpm: -12,
    paceSpreadWpm: 10,
    energyOffset: -1,
    pauseScale: 1.35,
    emphasisMaxPerLine: 1,
    roleEmotion: {
      hook: 'intimate and curious, like starting a story only they can tell',
      point: 'gentle and vivid, one picture per point',
      body: 'warm, unhurried, letting scenes breathe',
      payoff: 'quiet and certain, the lesson said plainly',
      cta: 'soft invitation, no pressure',
    },
    bestFor: 'Story, relatable, family, wellness, community and personal-brand reels.',
    avoidWhen: 'Rapid lists and hard numbers — the slow pace buries the tick of points.',
  },
  {
    id: 'calm_explainer',
    label: 'Calm explainer',
    description: 'Even, precise, teacherly: steady pace with deliberate slow-downs on the one term that matters.',
    arcDirective:
      'Calm explainer delivery: precise and even, deliberate slow-down on the key term in each line, short clean pauses between ideas, never flat — intonation rises on questions and settles on answers',
    paceOffsetWpm: -6,
    paceSpreadWpm: 6,
    energyOffset: 0,
    pauseScale: 1.15,
    emphasisMaxPerLine: 1,
    roleEmotion: {
      hook: 'clear and curious, a question worth answering',
      point: 'precise and steady, one idea per line',
      body: 'patient and clear, checking the listener is following',
      payoff: 'slowest line in the reel, the takeaway stated once, cleanly',
      cta: 'calm next step, no hype',
    },
    bestFor: 'Tutorials, breakdowns, exam/study, health explainers, how-it-works.',
    avoidWhen: 'Entertainment/comedy or sales urgency — calm reads as slow there.',
  },
]);

export function voiceDirectionStyleById(id: VoiceDirectionStyleId): VoiceDirectionStyle {
  return VOICE_DIRECTION_STYLES.find((s) => s.id === id) ?? VOICE_DIRECTION_STYLES[0];
}

export interface VoiceStyleSelectionInput {
  styleId?: VoiceDirectionStyleId;
  niche?: string;
  goal?: string;
  topic?: string;
  targetEmotion?: string;
  plan?: VoiceDirectionInput['plan'];
}

export interface VoiceStyleSelection {
  style: VoiceDirectionStyle;
  reasons: string[];
  /** Deterministic score per style, disclosed so selection is auditable. */
  scores: Record<VoiceDirectionStyleId, number>;
}

const STYLE_SIGNALS: { id: VoiceDirectionStyleId; pattern: RegExp; weight: number; reason: string }[] = [
  { id: 'urgent_direct', pattern: /\b(rapid|list|mistakes?|warning|stop|myth|scam|trap|urgent|deadline|offer|sale|sales|lead|convert|sign ?up|buy|finance|money|invest\w*|business|startup|marketing)\b/i, weight: 2, reason: 'urgency/loss or conversion signals favour urgent-direct' },
  { id: 'warm_storyteller', pattern: /\b(story|stories|relatable|vlog|family|mother|father|childhood|journey|confession|personal story|community|wellness|mindful\w*|grief|healing|day in)\b/i, weight: 3, reason: 'story/personal signals favour warm-storyteller' },
  { id: 'calm_explainer', pattern: /\b(tutorial|how|explainer|breakdown|teardown|study|exam|learn\w*|teach\w*|education|guide|step by step|health|doctor|policy|research)\b/i, weight: 2, reason: 'teaching/explaining signals favour calm-explainer' },
  { id: 'conversational_confident', pattern: /\b(creator|advice|tips|coach\w*|brand|audience|followers?|content)\b/i, weight: 1, reason: 'creator-advice signals favour conversational-confident' },
];

/**
 * Deterministic style selection by niche/goal/topic + brain plan.
 * Explicit styleId always wins. Ties break in catalogue order with
 * conversational_confident as the safe default — same input, same style.
 */
function selectVoiceDirectionStyleInner(input: VoiceStyleSelectionInput = {}): VoiceStyleSelection {
  if (!isRec(input)) input = {};
  const cleanField = (v: unknown): string | undefined =>
    typeof v === 'string' && v.length <= 500 && !voiceTextBlocked(v) ? v : undefined;
  input = {
    ...input,
    niche: cleanField(input.niche), goal: cleanField(input.goal),
    topic: cleanField(input.topic), targetEmotion: cleanField(input.targetEmotion),
    plan: isRec(input.plan) ? input.plan : undefined,
  };
  const scores: Record<VoiceDirectionStyleId, number> = {
    conversational_confident: 1, // safe default baseline
    urgent_direct: 0,
    warm_storyteller: 0,
    calm_explainer: 0,
  };
  const reasons: string[] = [];
  if (input.styleId) {
    const style = voiceDirectionStyleById(input.styleId);
    scores[style.id] += 100;
    return { style, reasons: [`Explicit direction style "${style.label}" chosen by the buyer — overrides niche/goal selection.`], scores };
  }
  const haystack = [input.niche, input.goal, input.topic, input.targetEmotion].filter(Boolean).join(' ');
  for (const signal of STYLE_SIGNALS) {
    if (signal.pattern.test(haystack)) {
      scores[signal.id] += signal.weight;
      reasons.push(`${signal.reason} (matched niche/goal/topic).`);
    }
  }
  if (input.plan?.suggestedFormat === 'rapid_list' || input.plan?.structure === 'rapid_list' || input.plan?.cadenceProfile === 'rapid') {
    scores.urgent_direct += 3;
    reasons.push('Brain plan is rapid-list cadence — urgent-direct keeps the tick of points.');
  }
  if (input.plan?.cadenceProfile === 'story' || input.plan?.structure === 'recognition_proof') {
    scores.warm_storyteller += 3;
    reasons.push('Brain plan cadence/structure is story — warm-storyteller matches scene-led delivery.');
  }
  if (input.plan?.cadenceProfile === 'explainer' || input.plan?.cadenceProfile === 'demo') {
    scores.calm_explainer += 2;
    reasons.push('Brain plan cadence is explainer/demo — calm-explainer keeps steps intelligible.');
  }
  if (input.plan?.hookFamily === 'enemy' || input.plan?.hookFamily === 'mistake' || input.plan?.hookFamily === 'breaking_belief') {
    scores.urgent_direct += 2;
    reasons.push(`Hook family ${input.plan.hookFamily} is a verdict hook — urgent-direct carries the charge.`);
  }
  let best = VOICE_DIRECTION_STYLES[0];
  for (const style of VOICE_DIRECTION_STYLES) {
    if (scores[style.id] > scores[best.id]) best = style;
  }
  if (reasons.length === 0) {
    reasons.push('No strong niche/goal signal — conversational-confident is the safe default direction.');
  }
  reasons.push(`Selected "${best.label}" (scores: ${VOICE_DIRECTION_STYLES.map((s) => `${s.id}=${scores[s.id]}`).join(', ')}).`);
  return { style: best, reasons, scores };
}

export interface VoiceMarkupLine {
  index: number;
  role: VoiceLineRole;
  /** Digit-spelled spoken line, punctuation only — safe for any TTS text field. */
  spokenLine: string;
  /**
   * Delivery markup for UI preview / markup-capable adapters ONLY:
   * [pause 0.45s] before, *stressed* words, [pace 160wpm · energy 4/5].
   * Never send this string to Gemini TTS (tags may be read aloud).
   */
  markupLine: string;
  emphasis: EmphasisWord[];
  pauseBeforeSec: number;
  pauseAfterSec: number;
  paceWpm: number;
  energy: number;
  emotion: string;
  deliveryNote: string;
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

function markupForLine(line: DirectedVoiceLine): VoiceMarkupLine {
  const stressed = new Set(line.emphasis.map((e) => e.wordIndex));
  const words = line.directedLine.split(/\s+/).filter(Boolean);
  const body = words.map((w, i) => (stressed.has(i) ? `*${w}*` : w)).join(' ');
  const pauseTag = line.pauseBeforeSec > 0 ? `[pause ${line.pauseBeforeSec.toFixed(2)}s] ` : '';
  const breathTag = line.breathBefore ? '[breath] ' : '';
  return {
    index: line.index,
    role: line.role,
    spokenLine: line.spokenLine,
    markupLine: `${pauseTag}${breathTag}${body} [pace ${line.paceWpm}wpm · energy ${line.energy}/5]`,
    emphasis: line.emphasis,
    pauseBeforeSec: line.pauseBeforeSec,
    pauseAfterSec: line.pauseAfterSec,
    paceWpm: line.paceWpm,
    energy: line.energy,
    emotion: line.emotion,
    deliveryNote: `${line.role}: ${line.emotion}; ${line.paceWpm}wpm, energy ${line.energy}/5${
      line.emphasis.length ? `; stress ${line.emphasis.map((e) => `"${e.word}"`).join(', ')}` : '; no stressed word — keep it level'
    }${line.pauseBeforeSec >= 0.35 ? `; ${line.pauseBeforeSec.toFixed(2)}s beat before` : ''}.`,
  };
}

/** Re-direct an existing plan under a named style (pure, deterministic). */
function applyVoiceDirectionStyleInner(
  plan: VoiceDirectionPlan,
  selection: VoiceStyleSelection
): VoiceDirectionPlan {
  if (planTextBlocked(plan) || !isRec(selection) || !isRec(selection.style)
    || !VOICE_DIRECTION_STYLES.some((s) => s.id === (selection.style as VoiceDirectionStyle).id)) {
    return withheldVoicePlan('Voice direction withheld — plan/selection corrupt or sensitive; nothing is sent to TTS.');
  }
  const style = voiceDirectionStyleById(selection.style.id);
  const lines: DirectedVoiceLine[] = plan.lines.map((line) => {
    const spread =
      line.role === 'hook' ? style.paceSpreadWpm : line.role === 'payoff' ? -style.paceSpreadWpm : 0;
    const paceWpm = Math.round(clamp(line.paceWpm + style.paceOffsetWpm + spread, VOICE_PACE_MIN_WPM, VOICE_PACE_MAX_WPM));
    const energy = Math.round(clamp(line.energy + style.energyOffset + (line.role === 'payoff' ? 0 : 0), 1, 5));
    const pauseBeforeSec = Math.round(clamp(line.pauseBeforeSec * style.pauseScale, 0, 0.9) * 100) / 100;
    const pauseAfterSec = Math.round(clamp(line.pauseAfterSec * style.pauseScale, 0, 0.9) * 100) / 100;
    const emphasis = selectEmphasisWords(line.spokenLine, style.emphasisMaxPerLine);
    const emotion = style.roleEmotion[line.role];
    const emphasisClause = emphasis.length
      ? `, stress "${emphasis.map((e) => e.word).join('" and "')}"`
      : '';
    const pauseClause =
      pauseBeforeSec >= 0.35 ? `, take a ${pauseBeforeSec.toFixed(2).replace(/0$/, '')}s beat of silence before it` : '';
    return {
      ...line,
      emotion,
      energy,
      paceWpm,
      pauseBeforeSec,
      pauseAfterSec,
      emphasis,
      styleClause: `line ${line.index + 1} (${line.role}): ${emotion}, about ${paceWpm} words per minute${emphasisClause}${pauseClause}`,
    };
  });
  // Keep any workspace base style (text before the batch-3 arc) verbatim:
  // it is everything up to the first arc sentence marker we emitted.
  const baseMatch = plan.styleDirection.match(/^(.*?)\.\s+(?:Brisk numbered-list|Natural human) delivery/);
  const base = baseMatch ? `${baseMatch[1]}. ` : '';
  const emotionMatch = plan.styleDirection.match(/Overall target emotion: [^.]+\./);
  const bounded = boundStyleDirection({
    head: `${base}${style.arcDirective}.${emotionMatch ? ` ${emotionMatch[0]}` : ''}`,
    lineClauses: lines.map((l) => l.styleClause),
  });
  const styleDirection = bounded.styleDirection;
  let directedText = '';
  lines.forEach((line, i) => {
    if (i === 0) directedText = line.directedLine;
    else {
      const pause = Math.max(line.pauseBeforeSec, lines[i - 1].pauseAfterSec);
      directedText += pausePunctuation(pause) + line.directedLine;
    }
  });
  const totalPauseSec =
    Math.round(
      lines.slice(1).reduce((sum, line, i) => sum + Math.max(line.pauseBeforeSec, lines[i].pauseAfterSec), 0) * 100
    ) / 100;
  return {
    ...plan,
    lines,
    styleDirection,
    directedText,
    totalPauseSec,
    directionStyle: style.id,
    styleSelectionReasons: selection.reasons,
    markupLines: lines.map(markupForLine),
    warnings: bounded.truncation
      ? [...plan.warnings, bounded.truncation.note]
      : plan.warnings,
    ...(bounded.truncation
      ? { styleDirectionTruncation: bounded.truncation }
      : { styleDirectionTruncation: undefined }),
  };
}

/** One-call variant builder: select (or honour explicit) style + direct. */
function buildVoiceDirectionVariantInner(input: VoiceDirectionInput): VoiceDirectionPlan {
  if (!isRec(input)) return buildVoiceDirection(input);
  // Force the batch-6 path even with no niche/goal: default selection.
  const selection = selectVoiceDirectionStyle(input);
  return buildVoiceDirection({ ...input, styleId: selection.style.id });
}

/** All named variants for side-by-side preview/A-B choice in the UI. */
function buildAllVoiceDirectionVariantsInner(
  input: VoiceDirectionInput
): { style: VoiceDirectionStyle; plan: VoiceDirectionPlan }[] {
  if (!isRec(input)) {
    const plan = buildVoiceDirection(input);
    return VOICE_DIRECTION_STYLES.map((style) => ({ style, plan }));
  }
  return VOICE_DIRECTION_STYLES.map((style) => ({
    style,
    plan: buildVoiceDirection({ ...input, styleId: style.id }),
  }));
}

// ---------------------------------------------------------------------------
// Anti-monotone direction audit (script + directed plan)
// ---------------------------------------------------------------------------

export interface AntiMonotoneIssue {
  code:
    | MonotoneIssue['code']
    | 'flat_pace'
    | 'flat_energy'
    | 'uniform_pauses'
    | 'emphasis_clustered'
    | 'emphasis_absent_majority';
  severity: 'warn' | 'fail';
  message: string;
  repairDirective: string;
}

export interface AntiMonotoneAudit {
  /** 0..100 directability/variation read; not a voice-quality prediction. */
  score: number;
  grade: 'varied' | 'acceptable' | 'flat';
  script: MonotoneAudit;
  paceRangeWpm: number;
  energyRange: number;
  pauseRangeSec: number;
  /** Share of lines carrying at least one stressed word (0..1). */
  emphasisLineRatio: number;
  issues: AntiMonotoneIssue[];
  label: string;
}

/**
 * Batch 6 anti-monotone checks beyond sentence length: pace spread,
 * energy spread, pause spread, and emphasis distribution across lines.
 * Accepts a directed plan or raw lines (directed with the default style).
 */
function auditAntiMonotoneInner(
  input: VoiceDirectionPlan | Array<string | { voiceoverLine: string }>,
  styleInput: VoiceStyleSelectionInput = {}
): AntiMonotoneAudit {
  const plan: VoiceDirectionPlan = Array.isArray(input)
    ? buildVoiceDirectionVariant({ lines: input, ...(isRec(styleInput) ? styleInput : {}) })
    : planTextBlocked(input)
      ? withheldVoicePlan('Anti-monotone audit: plan corrupt/sensitive — unmeasured.')
      : input;
  const script = auditMonotone(plan.lines.map((l) => l.sourceLine));
  const issues: AntiMonotoneIssue[] = script.issues.map((i) => ({ ...i }));
  const paces = plan.lines.map((l) => l.paceWpm);
  const energies = plan.lines.map((l) => l.energy);
  const pauses = plan.lines.slice(1).map((l, i) => Math.max(l.pauseBeforeSec, plan.lines[i].pauseAfterSec));
  const paceRangeWpm = paces.length ? Math.max(...paces) - Math.min(...paces) : 0;
  const energyRange = energies.length ? Math.max(...energies) - Math.min(...energies) : 0;
  const pauseRangeSec = pauses.length ? Math.round((Math.max(...pauses) - Math.min(...pauses)) * 100) / 100 : 0;
  const linesWithEmphasis = plan.lines.filter((l) => l.emphasis.length > 0).length;
  const emphasisLineRatio = plan.lines.length
    ? Math.round((linesWithEmphasis / plan.lines.length) * 100) / 100
    : 0;

  if (plan.lines.length >= 3 && paceRangeWpm < 12) {
    issues.push({
      code: 'flat_pace',
      severity: 'warn',
      message: `Directed pace barely moves (${Math.min(...paces)}–${Math.max(...paces)}wpm) — one speed reads as monotone even with good words.`,
      repairDirective: 'Apply a named direction style (urgent-direct / warm-storyteller widen the spread) or shorten the hook and payoff so they can be delivered faster/slower than the body.',
    });
  }
  if (plan.lines.length >= 3 && energyRange < 2) {
    issues.push({
      code: 'flat_energy',
      severity: 'warn',
      message: `Directed energy is flat (range ${energyRange}/5) — hook, body and payoff at one level.`,
      repairDirective: 'Direct an arc: hook highest, body conversational, payoff weighted, CTA light. A named style does this deterministically.',
    });
  }
  if (pauses.length >= 3 && pauseRangeSec < 0.15) {
    issues.push({
      code: 'uniform_pauses',
      severity: 'warn',
      message: `Every gap is about the same (${pauseRangeSec}s spread) — metronome spacing between lines.`,
      repairDirective: 'Vary the beats: short gaps between list points, a real beat after the hook, the longest silence before the payoff.',
    });
  }
  if (plan.lines.length >= 4 && emphasisLineRatio < 0.4) {
    issues.push({
      code: 'emphasis_absent_majority',
      severity: 'warn',
      message: `Only ${linesWithEmphasis}/${plan.lines.length} lines carry a stressed word — most lines have nothing for the voice to land on.`,
      repairDirective: 'Put one stressable word (spelled-out number, contrast, payoff word) in at least every second line; do not add hype words to force it.',
    });
  }
  const firstHalfEmphasis = plan.lines.slice(0, Math.ceil(plan.lines.length / 2)).reduce((s, l) => s + l.emphasis.length, 0);
  const totalEmphasis = plan.lines.reduce((s, l) => s + l.emphasis.length, 0);
  if (plan.lines.length >= 4 && totalEmphasis >= 3 && firstHalfEmphasis === totalEmphasis) {
    issues.push({
      code: 'emphasis_clustered',
      severity: 'warn',
      message: 'All stressed words sit in the first half — the back half of the reel will sound like it deflates.',
      repairDirective: 'Move one number/contrast/payoff word into the payoff line so emphasis is distributed across the arc.',
    });
  }

  let score = script.score;
  for (const issue of issues.slice(script.issues.length)) {
    score -= issue.severity === 'fail' ? 15 : 8;
  }
  if (paceRangeWpm >= 25) score += 4;
  if (emphasisLineRatio >= 0.5 && emphasisLineRatio <= 0.9) score += 4;
  score = Math.max(0, Math.min(100, score));
  if (plan.lines.length < 3) score = Math.min(score, 40);
  const grade: AntiMonotoneAudit['grade'] = score >= 80 ? 'varied' : score >= 55 ? 'acceptable' : 'flat';
  return {
    score,
    grade,
    script,
    paceRangeWpm,
    energyRange,
    pauseRangeSec,
    emphasisLineRatio,
    issues,
    label:
      'Deterministic anti-monotone read of script + direction (length/emphasis/pace/energy/pause variation). It audits directability, not TTS voice quality.',
  };
}


/* ------------------------------------------------------------------ */
/* Batch 15 lane B: beat-derived TTS direction + authenticity proxy    */
/*                                                                     */
/* Provider reality (verified in server/voiceChain.ts): Gemini TTS    */
/* takes one text + speechMetadata.style string, ElevenLabs plain     */
/* text + voice_settings, edge-tts CLI --text (+ --rate). None of     */
/* the three chain paths accepts SSML today, so beats are realised    */
/* as punctuation pauses in the spoken text + natural-language style  */
/* clauses + per-provider settings (voiceProviderRenderings). Bracket */
/* markup is never sent to a provider (it risks being read aloud).    */
/* This is TTS direction, not a human voice: no authenticity claim    */
/* beyond the deterministic proxy audit below, which is explicitly    */
/* not a judge score. TTS disclosure stays wherever it already is.    */
/* ------------------------------------------------------------------ */

export type VoiceBeatNiche =
  | 'finance' | 'fitness' | 'food' | 'tech'
  | 'education' | 'comedy' | 'business' | 'travel' | 'general';

export function resolveVoiceBeatNiche(text: string | undefined | null): VoiceBeatNiche {
  const t = (typeof text === 'string' && !voiceTextBlocked(text) ? text : '').toLowerCase();
  if (/comedy|funny|meme|sketch|relatable|joke/.test(t)) return 'comedy';
  if (/tutorial|how to|step by step|education|study|exam|learn|teach/.test(t)) return 'education';
  if (/food|recipe|restaurant|cafe|cooking|dish|taste/.test(t)) return 'food';
  if (/travel|trip|tour|hotel|destination|journey/.test(t)) return 'travel';
  if (/gym|workout|fitness|yoga|training/.test(t)) return 'fitness';
  if (/finance|money|invest|bank|savings|stock/.test(t)) return 'finance';
  if (/business|startup|marketing|sales|founder/.test(t)) return 'business';
  if (/tech|software|app|gadget|coding|productivity|demo/.test(t)) return 'tech';
  return 'general';
}

const VERDICT_MARKER =
  /\b(trap|wrong|backwards|broken|mistake|costly|useless|overrated|waste|wasted|kills?|eats?|drains?|steals?|pointless|scam|rigged|lazy|never|stop|skip|quit|avoid|don'?t)\b/i;
const STEP_MARKER =
  /^(first|second|third|fourth|fifth|next|then|finally|lastly|step)\b|\bstep (one|two|three|four|five)\b/i;
const PUNCHLINE_PIVOT = /\b(but|instead|actually|turns out|plot twist)\b/i;

interface BeatProfile {
  label: string;
  /** Pace offset for setup/body lines. */
  bodyPaceOffset: number;
  /** Pause before the punchline/payoff beat. */
  payoffPauseSec: number;
  /** Energy delta on the punchline/payoff (comedy deadpan = negative). */
  payoffEnergyDelta: number;
  note: string;
}

const BEAT_PROFILES: Record<VoiceBeatNiche, BeatProfile> = {
  comedy: { label: 'comedy punchline timing', bodyPaceOffset: 8, payoffPauseSec: 0.55, payoffEnergyDelta: -1, note: 'setup brisk, real beat before the punchline, deadpan drop on delivery — the pause is the joke timing' },
  education: { label: 'tutorial step pauses', bodyPaceOffset: -8, payoffPauseSec: 0.5, payoffEnergyDelta: 0, note: 'pause before each step so the viewer can follow, slower body pace, key term stressed' },
  tech: { label: 'tutorial step pauses', bodyPaceOffset: -4, payoffPauseSec: 0.45, payoffEnergyDelta: 0, note: 'step pauses before actions, brisk between steps' },
  food: { label: 'sensory payoff', bodyPaceOffset: -4, payoffPauseSec: 0.5, payoffEnergyDelta: 0, note: 'warm body, slower sensory payoff line' },
  travel: { label: 'scene payoff', bodyPaceOffset: -4, payoffPauseSec: 0.5, payoffEnergyDelta: 0, note: 'unhurried body, beat before the place payoff' },
  finance: { label: 'verdict emphasis', bodyPaceOffset: 4, payoffPauseSec: 0.45, payoffEnergyDelta: 1, note: 'firm verdict lines, negation/figure stressed, payoff slowed' },
  business: { label: 'verdict emphasis', bodyPaceOffset: 4, payoffPauseSec: 0.45, payoffEnergyDelta: 1, note: 'firm verdict lines, cost word stressed, payoff slowed' },
  fitness: { label: 'cue cadence', bodyPaceOffset: 6, payoffPauseSec: 0.4, payoffEnergyDelta: 1, note: 'crisp cue lines, even list cadence, payoff driven' },
  general: { label: 'hook/payoff arc', bodyPaceOffset: 0, payoffPauseSec: 0.5, payoffEnergyDelta: 0, note: 'hook beat, varied body, weighted payoff' },
};

function ensureBeatEmphasis(line: DirectedVoiceLine, kind: VoiceBeatKind): EmphasisWord[] {
  if (line.emphasis.length > 0) return line.emphasis;
  const words = line.spokenLine.split(/\s+/).filter(Boolean);
  // Verdict/punchline lines must have something to land on: stress
  // the verdict marker, else the last substantial word (punchline
  // weight sits at the end). Deterministic, from the line itself.
  let idx = words.findIndex((w, i) => i > 0 && VERDICT_MARKER.test(cleanWord(w)));
  if (idx < 0 && (kind === 'punchline' || kind === 'payoff')) {
    for (let i = words.length - 1; i > 0; i--) {
      if (cleanWord(words[i]).length >= 4) { idx = i; break; }
    }
  }
  if (idx < 0) return line.emphasis;
  return [{ word: cleanWord(words[idx]), wordIndex: idx, reason: 'contrast' }];
}

/**
 * Apply beat direction to a directed plan (pure, deterministic).
 * Rapid lists keep their tick: list points get even cadence and
 * short uniform gaps, verdict points get emphasis, and only the
 * hook/payoff beats break the cadence.
 */
function applyVoiceBeatDirectionInner(
  plan: VoiceDirectionPlan,
  opts: { niche?: string; topic?: string; format?: string; rapid?: boolean } = {}
): VoiceDirectionPlan {
  if (planTextBlocked(plan)) {
    return withheldVoicePlan('Voice beat direction withheld — plan corrupt or sensitive; nothing is sent to TTS.');
  }
  if (!isRec(opts)) opts = {};
  const niche = resolveVoiceBeatNiche(`${opts.niche ?? ''} ${opts.topic ?? ''} ${opts.format ?? ''}`);
  const profile = BEAT_PROFILES[niche];
  const rapid = Boolean(opts.rapid) || plan.lines.some((l) => l.role === 'point');
  const tutorial = niche === 'education' || niche === 'tech' || /tutorial|demo|how/.test((opts.format ?? '').toLowerCase());
  const count = plan.lines.length;

  const lines: DirectedVoiceLine[] = plan.lines.map((line, i) => {
    const isVerdict = VERDICT_MARKER.test(line.spokenLine);
    const isStep = tutorial && STEP_MARKER.test(line.spokenLine.trim());
    let kind: VoiceBeatKind = 'body';
    let reason = 'conversational body line';
    let paceWpm = line.paceWpm + profile.bodyPaceOffset;
    let energy = line.energy;
    let pauseBeforeSec = line.pauseBeforeSec;
    let pauseAfterSec = line.pauseAfterSec;

    if (line.role === 'hook') {
      kind = 'hook_pause';
      reason = 'beat after the hook so the stake registers before point one';
      pauseAfterSec = Math.max(pauseAfterSec, rapid ? 0.3 : 0.45);
      paceWpm = line.paceWpm + 6;
    } else if (line.role === 'cta') {
      kind = 'cta';
      reason = 'light close after a settle pause, invitation not command';
      pauseBeforeSec = Math.max(pauseBeforeSec, rapid ? 0.3 : 0.4);
      paceWpm = line.paceWpm - 4;
      energy = line.energy - 1;
    } else if (niche === 'comedy' && (line.role === 'payoff' || PUNCHLINE_PIVOT.test(line.spokenLine))) {
      kind = 'punchline';
      reason = profile.note;
      pauseBeforeSec = Math.max(pauseBeforeSec, profile.payoffPauseSec);
      paceWpm = line.paceWpm - 12;
      energy = line.energy + profile.payoffEnergyDelta;
    } else if (isStep) {
      kind = 'step_pause';
      reason = 'pause before the step so the viewer can do it with you';
      pauseBeforeSec = Math.max(pauseBeforeSec, 0.45);
      paceWpm = line.paceWpm - 8;
    } else if (line.role === 'payoff') {
      kind = 'payoff';
      reason = profile.note;
      pauseBeforeSec = Math.max(pauseBeforeSec, rapid ? 0.35 : profile.payoffPauseSec);
      paceWpm = line.paceWpm - 10;
      energy = line.energy + profile.payoffEnergyDelta;
    } else if (rapid && line.role === 'point') {
      // List cadence: even tick, tiny alternating lift so it is not
      // a metronome; verdict points carry the emphasis instead.
      kind = isVerdict ? 'verdict_emphasis' : 'list_cadence';
      reason = isVerdict
        ? 'verdict point in the list: stress the judgement word, keep the tick'
        : 'list cadence: short even gap, pace held with a small alternating lift';
      paceWpm = line.paceWpm + (i % 2 === 0 ? 3 : -3);
      pauseBeforeSec = i === 1 ? pauseBeforeSec : Math.min(Math.max(pauseBeforeSec, 0.15), 0.22);
      pauseAfterSec = Math.min(Math.max(pauseAfterSec, 0.15), 0.22);
      if (isVerdict) energy = line.energy + 1;
    } else if (isVerdict) {
      kind = 'verdict_emphasis';
      reason = 'verdict line: firmer energy, judgement/negation word stressed';
      energy = line.energy + 1;
      paceWpm = line.paceWpm + 2;
    }

    paceWpm = Math.round(clamp(paceWpm, VOICE_PACE_MIN_WPM, VOICE_PACE_MAX_WPM));
    energy = Math.round(clamp(energy, 1, 5));
    pauseBeforeSec = Math.round(clamp(pauseBeforeSec, 0, 0.9) * 100) / 100;
    pauseAfterSec = Math.round(clamp(i === count - 1 ? 0 : pauseAfterSec, 0, 0.9) * 100) / 100;
    const emphasis = ensureBeatEmphasis(line, kind);
    const beat: VoiceBeat = { kind, reason };
    const emphasisClause = emphasis.length
      ? `, stress "${emphasis.map((e) => e.word).join('" and "')}"`
      : '';
    const pauseClause =
      pauseBeforeSec >= 0.35
        ? `, take a ${pauseBeforeSec.toFixed(2).replace(/0$/, '')}s beat of silence before it`
        : '';
    return {
      ...line,
      paceWpm,
      energy,
      pauseBeforeSec,
      pauseAfterSec,
      emphasis,
      beat,
      directedLine:
        kind === 'punchline' || kind === 'verdict_emphasis'
          ? applyLongLineBreath(applyInlineBreath(line.spokenLine, 'payoff'))
          : line.directedLine,
      styleClause: `line ${i + 1} (${line.role}, ${kind.replace(/_/g, ' ')}): ${line.emotion}, about ${paceWpm} words per minute${emphasisClause}${pauseClause}`,
    };
  });

  let directedText = '';
  lines.forEach((line, i) => {
    if (i === 0) directedText = line.directedLine;
    else {
      const pause = Math.max(line.pauseBeforeSec, lines[i - 1].pauseAfterSec);
      directedText += pausePunctuation(pause) + line.directedLine;
    }
  });
  const totalPauseSec =
    Math.round(
      lines.slice(1).reduce((sum, line, i) => sum + Math.max(line.pauseBeforeSec, lines[i].pauseAfterSec), 0) * 100
    ) / 100;
  // Keep the workspace base + arc + emotion (everything before the
  // per-line delivery tail) and replace the tail with the beat
  // version. Batch 17: the old first-sentence head dropped the arc
  // whenever the base style contained a sentence break, diluting
  // the direction; bounding is now whole-clause and disclosed.
  const tailAt = plan.styleDirection.indexOf(' Delivery by line — ');
  const priorHead =
    tailAt > 0 ? plan.styleDirection.slice(0, tailAt).trim() : plan.styleDirection.trim();
  const bounded = boundStyleDirection({
    head: `${priorHead} Beat direction (${profile.label}): ${profile.note}.`,
    lineClauses: lines.map((l) => l.styleClause),
  });
  return {
    ...plan,
    lines,
    directedText,
    totalPauseSec,
    styleDirection: bounded.styleDirection,
    beatProfile: `${niche}:${profile.label}`,
    markupLines: plan.markupLines ? lines.map(markupForLine) : plan.markupLines,
    warnings: bounded.truncation
      ? [...plan.warnings, bounded.truncation.note]
      : plan.warnings,
    ...(bounded.truncation
      ? { styleDirectionTruncation: bounded.truncation }
      : { styleDirectionTruncation: undefined }),
  };
}

export interface VoiceAuthenticityProxy {
  /** 0..100 deterministic direction-variation read. NOT a judge score. */
  score: number;
  paceRangeWpm: number;
  paceStdevWpm: number;
  energyRange: number;
  /** Share of lines with >=1 stressed word (0..1). */
  emphasisCoverage: number;
  hookPauseSec: number;
  payoffPauseSec: number;
  beatKinds: VoiceBeatKind[];
  issues: string[];
  label: string;
  disclosure: string;
}

/**
 * Deterministic voice-authenticity PROXY: pace variance, pause
 * placement and emphasis coverage of the directed plan. It audits
 * the direction, not the rendered audio and not human likeness —
 * disclosed as such, never presented as a judge/critique score,
 * and never as a claim that TTS sounds human.
 */
function auditVoiceAuthenticityProxyInner(plan: VoiceDirectionPlan): VoiceAuthenticityProxy {
  const lines = planTextBlocked(plan) ? [] : plan.lines.filter(
    (l) => Number.isFinite(l.paceWpm) && Number.isFinite(l.energy)
      && Number.isFinite(l.pauseBeforeSec) && Number.isFinite(l.pauseAfterSec)
      && Array.isArray(l.emphasis));
  const paces = lines.map((l) => l.paceWpm);
  const mean = paces.length ? paces.reduce((a, b) => a + b, 0) / paces.length : 0;
  const paceStdevWpm = paces.length
    ? Math.round(Math.sqrt(paces.reduce((a, p) => a + (p - mean) ** 2, 0) / paces.length) * 10) / 10
    : 0;
  const paceRangeWpm = paces.length ? Math.max(...paces) - Math.min(...paces) : 0;
  const energies = lines.map((l) => l.energy);
  const energyRange = energies.length ? Math.max(...energies) - Math.min(...energies) : 0;
  const emphasisCoverage = lines.length
    ? Math.round((lines.filter((l) => l.emphasis.length > 0).length / lines.length) * 100) / 100
    : 0;
  const hookPauseSec = lines[0]?.pauseAfterSec ?? 0;
  const payoff = lines.find((l) => l.beat?.kind === 'punchline' || l.beat?.kind === 'payoff' || l.role === 'payoff');
  const payoffPauseSec = payoff?.pauseBeforeSec ?? 0;
  const beatKinds = [...new Set(lines.map((l) => l.beat?.kind).filter(Boolean))] as VoiceBeatKind[];
  const issues: string[] = [];
  if (lines.length >= 3 && paceRangeWpm < 15) issues.push(`pace barely varies (${paceRangeWpm}wpm range) — monotone risk`);
  if (lines.length >= 3 && energyRange < 2) issues.push(`energy range ${energyRange}/5 — flat arc`);
  if (emphasisCoverage < 0.5) issues.push(`emphasis on only ${Math.round(emphasisCoverage * 100)}% of lines`);
  if (lines.length > 1 && hookPauseSec < 0.25) issues.push('no real beat after the hook');
  if (lines.length >= 3 && payoffPauseSec < 0.3) issues.push('no anticipation pause before payoff/punchline');
  if (lines.length >= 4 && beatKinds.length < 3) issues.push(`only ${beatKinds.length} beat kind(s) — direction is uniform`);

  let score = 100;
  score -= issues.length * 14;
  if (paceStdevWpm >= 8) score += 4;
  if (emphasisCoverage >= 0.6 && emphasisCoverage <= 0.95) score += 4;
  score = Math.max(0, Math.min(100, score));
  if (lines.length < 3) { score = Math.min(score, 40); issues.push('too few directed lines — proxy unmeasured, not varied'); }
  const label =
    'Deterministic TTS direction proxy (pace variance, pause placement, emphasis coverage). ' +
    'It is not a judge score, not a measure of the rendered audio, and not a claim that TTS sounds human.';
  return {
    score,
    paceRangeWpm,
    paceStdevWpm,
    energyRange,
    emphasisCoverage,
    hookPauseSec,
    payoffPauseSec,
    beatKinds,
    issues,
    label,
    disclosure:
      `Voice authenticity proxy ${score}/100 (pace ${paceRangeWpm}wpm range, stdev ${paceStdevWpm}; ` +
      `energy range ${energyRange}/5; emphasis coverage ${Math.round(emphasisCoverage * 100)}%; ` +
      `hook pause ${hookPauseSec}s, payoff pause ${payoffPauseSec}s; beats ${beatKinds.join('/') || 'none'})` +
      (issues.length ? ` — issues: ${issues.join('; ')}` : '') +
      (() => { const pr = auditVoiceProsodyInner(plan);
        return pr.issues.length
          ? ` Prosody lint: ${pr.issues.map((i) => i.message).join(' ')}`
          : ` Prosody lint clean (planned overall ~${pr.estimatedOverallWpm}wpm incl. pauses).`; })() +
      `. ${label} Voice is synthetic TTS (prebuilt voice, no cloning); a recorded human take remains the authenticity upgrade.`,
  };
}

export interface VoiceProsodyIssue {
  code: 'pace_out_of_band' | 'pace_rushed_non_hook' | 'pace_dragging_non_payoff'
    | 'pause_not_realised' | 'pause_excessive' | 'long_line_no_breath'
    | 'overall_pace_out_of_band' | 'unmeasured';
  lineIndex?: number;
  message: string;
}
export interface VoiceProsodyAudit {
  /** Planned (not measured) overall pace incl. pauses; null = unmeasured. */
  estimatedOverallWpm: number | null;
  estimatedDurationSec: number | null;
  totalWords: number;
  issues: VoiceProsodyIssue[];
  label: string;
}

/**
 * Deterministic prosody lint on the directed plan BEFORE any TTS
 * spend: per-line pace inside the band, planned pauses actually
 * realised as punctuation in directedText (a >=0.35s beat that
 * renders as a plain space is a pause the provider never hears),
 * long lines carrying a breath mark, and the planned overall pace
 * (words / (speech+pauses)) inside the target band. This audits
 * the plan, not rendered audio — measured pace is audited after
 * synthesis in server/voiceChain.ts (auditMeasuredVoicePace).
 */
function auditVoiceProsodyInner(plan: VoiceDirectionPlan): VoiceProsodyAudit {
  const label = 'Planned prosody lint (directed pace/pauses/breath marks), not a measure of rendered audio.';
  if (planTextBlocked(plan) || !plan.lines.length) {
    return { estimatedOverallWpm: null, estimatedDurationSec: null, totalWords: 0,
      issues: [{ code: 'unmeasured', message: 'Prosody unmeasured — plan missing/corrupt or no directed lines.' }], label };
  }
  const issues: VoiceProsodyIssue[] = [];
  let totalWords = 0; let speechSec = 0;
  plan.lines.forEach((line, i) => {
    const words = line.spokenLine.split(/\s+/).filter(Boolean).length;
    totalWords += words;
    if (!Number.isFinite(line.paceWpm) || line.paceWpm < VOICE_PACE_MIN_WPM || line.paceWpm > VOICE_PACE_MAX_WPM) {
      issues.push({ code: 'pace_out_of_band', lineIndex: i,
        message: `Line ${i + 1} directed pace is outside ${VOICE_PACE_MIN_WPM}-${VOICE_PACE_MAX_WPM}wpm.` });
    } else {
      speechSec += (words / line.paceWpm) * 60;
      if (line.paceWpm > 165 && line.role !== 'hook') {
        issues.push({ code: 'pace_rushed_non_hook', lineIndex: i,
          message: `Line ${i + 1} (${line.role}) directed at ${line.paceWpm}wpm — only the hook may run that hot.` });
      }
      if (line.paceWpm < 115 && line.role !== 'payoff') {
        issues.push({ code: 'pace_dragging_non_payoff', lineIndex: i,
          message: `Line ${i + 1} (${line.role}) directed at ${line.paceWpm}wpm — only the payoff may sit that slow.` });
      }
    }
    if (words > 16 && !/[,;:—…]/.test(line.directedLine)) {
      issues.push({ code: 'long_line_no_breath', lineIndex: i,
        message: `Line ${i + 1} is ${words} words with no breath punctuation — split it or add a clause comma.` });
    }
    if (i > 0) {
      const pause = Math.max(line.pauseBeforeSec, plan.lines[i - 1].pauseAfterSec);
      if (!Number.isFinite(pause) || pause > 0.9) {
        issues.push({ code: 'pause_excessive', lineIndex: i,
          message: `Planned pause before line ${i + 1} exceeds 0.9s — dead air in a reel.` });
      } else if (pause >= 0.35 && !plan.directedText.includes('…') && !plan.directedText.includes('—')) {
        issues.push({ code: 'pause_not_realised', lineIndex: i,
          message: `Planned ${pause}s beat before line ${i + 1} is not realised as punctuation in the spoken text.` });
      }
    }
  });
  const estimatedDurationSec = speechSec > 0
    ? Math.round((speechSec + plan.totalPauseSec) * 100) / 100 : null;
  const estimatedOverallWpm = estimatedDurationSec && totalWords > 0
    ? Math.round((totalWords / estimatedDurationSec) * 60) : null;
  if (estimatedOverallWpm !== null
    && (estimatedOverallWpm < VOICE_OVERALL_WPM_BAND.min || estimatedOverallWpm > VOICE_OVERALL_WPM_BAND.max)) {
    issues.push({ code: 'overall_pace_out_of_band',
      message: `Planned overall pace ~${estimatedOverallWpm}wpm incl. pauses is outside the ${VOICE_OVERALL_WPM_BAND.min}-${VOICE_OVERALL_WPM_BAND.max}wpm band.` });
  }
  return { estimatedOverallWpm, estimatedDurationSec, totalWords, issues, label };
}

export interface VoiceProviderRenderings {
  gemini: { text: string; style: string; ssml: false; note: string };
  elevenLabs: {
    text: string;
    voiceSettings: { stability: number; similarity_boost: number };
    ssml: false;
    note: string;
  };
  edgeTts: { text: string; ratePercent: number; ssml: false; note: string };
}

/**
 * Per-provider rendering of a directed plan, matching what the
 * voice chain actually accepts today. No SSML anywhere in the
 * chain; pauses ride as punctuation, direction as style text /
 * voice settings / CLI rate. Markup tags are never included.
 */
function voiceProviderRenderingsInner(plan: VoiceDirectionPlan): VoiceProviderRenderings {
  if (planTextBlocked(plan)) plan = withheldVoicePlan('Provider rendering withheld — plan corrupt or sensitive.');
  const paces = plan.lines.map((l) => l.paceWpm);
  const avgPace = paces.length ? paces.reduce((a, b) => a + b, 0) / paces.length : 150;
  const ratePercent = Math.round(clamp(((avgPace - 150) / 150) * 100, -20, 25));
  const paceRange = paces.length ? Math.max(...paces) - Math.min(...paces) : 0;
  // More directed variation -> lower stability so the provider does
  // not flatten it back out; bounded, never extreme.
  const stability = Math.round(clamp(0.6 - paceRange / 200, 0.35, 0.6) * 100) / 100;
  return {
    gemini: {
      text: plan.directedText,
      style: plan.styleDirection,
      ssml: false,
      note: 'Gemini TTS chain path takes text + speechMetadata.style only; pauses are punctuation, beats are style clauses. No SSML.',
    },
    elevenLabs: {
      text: plan.directedText,
      voiceSettings: { stability, similarity_boost: 0.7 },
      ssml: false,
      note: 'ElevenLabs chain path takes plain text + voice_settings; punctuation pauses apply, stability lowered with directed pace variation. No SSML sent.',
    },
    edgeTts: {
      text: plan.directedText,
      ratePercent,
      ssml: false,
      note: 'edge-tts CLI chain path takes --text plain text; overall rate from mean directed pace, punctuation pauses apply. No SSML sent.',
    },
  };
}


// ---------------------------------------------------------------------------
// Honest lane guidance (UI copy export)
// ---------------------------------------------------------------------------

export interface TtsLaneGuidance {
  /** True when a TTS lane will voice the reel and the nudge should show. */
  showRecordedTakeRecommendation: boolean;
  selectedSource: VoiceoverSourceId;
  headline: string;
  body: string;
  /** Evidence note, safe to show verbatim; sample size labelled. */
  evidenceNote: string;
  /** Structured evidence so UI/tests never paraphrase the numbers wrong. */
  evidence: {
    humanTakeVoiceScore: 6;
    ttsVoiceScoreRange: [1, 2];
    sampleLabel: string;
  };
  ctaLabel: string;
  /** No-cloning / auto-publish honesty line. */
  disclosure: string;
}

const TTS_EVIDENCE_NOTE =
  'Evidence (small sample — internal critique runs, not a benchmark): a recorded human take scored voice 6/10, while Gemini TTS reads scored 1–2/10. Direction styles narrow that gap; they do not make TTS sound like a real person.';

/**
 * When TTS is chosen, recommend a recorded take for authenticity —
 * with the evidence and its limits attached, never as a scare tactic.
 * When a human take is already selected, the recommendation hides.
 */
function buildTtsLaneGuidanceInner(
  input: VoiceLaneInput & { directionStyle?: VoiceDirectionStyleId } = {}
): TtsLaneGuidance {
  const report = buildVoiceLaneStatus(input);
  // Batch 40: 'none' is not TTS — no provider is configured, so the
  // guidance must not claim a TTS lane will voice the reel.
  const isTts =
    report.selectedSource === 'elevenlabs' ||
    report.selectedSource === 'gemini_tts' ||
    report.selectedSource === 'edge_tts';
  const noSource = report.selectedSource === 'none';
  const styleLabel = input.directionStyle ? voiceDirectionStyleById(input.directionStyle).label : null;
  return {
    showRecordedTakeRecommendation: isTts || noSource,
    selectedSource: report.selectedSource,
    headline: noSource
      ? 'No voice source is configured yet'
      : isTts
        ? 'A recorded take will sound more real than TTS'
        : 'Your recorded take is driving this reel',
    body: noSource
      ? 'No valid human take and no configured TTS provider (ElevenLabs paid, Gemini TTS, edge-tts all unconfirmed) — record a take or configure a provider in Setup & Health. Nothing will voice this reel until one exists.'
      : isTts
      ? `This reel will be voiced by ${report.lanes.find((l) => l.selected)?.label ?? 'TTS'}${
          styleLabel ? ` with ${styleLabel.toLowerCase()} direction` : ' with per-line direction'
        }. That is the fastest path, but a 30-second recording of your own voice is the single biggest authenticity upgrade available — record or import a take and it replaces TTS automatically.`
      : 'Real voice, always preferred over TTS. Direction styles still shape captions and pacing, but the voice is yours.',
    evidenceNote: TTS_EVIDENCE_NOTE,
    evidence: {
      humanTakeVoiceScore: 6,
      ttsVoiceScoreRange: [1, 2],
      sampleLabel: 'small sample: internal critique runs, not a benchmark',
    },
    ctaLabel: isTts || noSource ? 'Record your take instead' : 'Re-record take',
    disclosure:
      'No voice cloning: TTS uses a prebuilt voice, and a recorded take is your own voice. Nothing publishes automatically — you approve the reel first.',
  };
}

// Batch 104 (batch103 hunt #1): getter-safe public surface. A
// throwing input/plan/selection getter previously threw echoing
// the getter's message; every object-taking export now fails
// closed generic (withheld plan / unmeasured audit / honest
// unavailable lanes), never echoing and never sending to TTS.
export function boundStyleDirection(
  params: Parameters<typeof boundStyleDirectionInner>[0],
): ReturnType<typeof boundStyleDirectionInner> {
  try { return boundStyleDirectionInner(params); }
  catch { return { styleDirection: '', truncation: null }; }
}
export function composeTtsStyleDirection(
  params: Parameters<typeof composeTtsStyleDirectionInner>[0],
): ReturnType<typeof composeTtsStyleDirectionInner> {
  try { return composeTtsStyleDirectionInner(params); }
  catch {
    return {
      styleDirection: '',
      disclosure: 'TTS style direction withheld — plan missing or carries sensitive/guarantee/injection text; nothing is sent to TTS.',
    };
  }
}
export function buildVoiceDirection(
  input: VoiceDirectionInput,
): VoiceDirectionPlan {
  try { return buildVoiceDirectionInner(input); }
  catch {
    return withheldVoicePlan(
      'Voice direction withheld — input corrupt; nothing is sent to TTS.');
  }
}
export function auditMonotone(
  linesInput: Parameters<typeof auditMonotoneInner>[0],
): MonotoneAudit {
  try { return auditMonotoneInner(linesInput); }
  catch {
    return {
      score: 0, grade: 'flat', lineWordCounts: [], lengthCv: 0,
      punctuationKinds: [], emphasisPerLine: 0,
      issues: [{
        code: 'sensitive_or_guarantee_line', severity: 'fail',
        message: 'Script input is corrupt (never echoed here) — direction is withheld, not graded.',
        repairDirective: 'Supply plain voiceover lines, then re-audit.',
      }],
    };
  }
}
export function buildVoiceLaneStatus(
  input: VoiceLaneInput = {},
): VoiceLaneReport {
  try { return buildVoiceLaneStatusInner(input); }
  catch { return buildVoiceLaneStatusInner({}); }
}
export function selectVoiceDirectionStyle(
  input: VoiceStyleSelectionInput = {},
): VoiceStyleSelection {
  try { return selectVoiceDirectionStyleInner(input); }
  catch { return selectVoiceDirectionStyleInner({}); }
}
export function applyVoiceDirectionStyle(
  plan: VoiceDirectionPlan,
  selection: VoiceStyleSelection,
): VoiceDirectionPlan {
  try { return applyVoiceDirectionStyleInner(plan, selection); }
  catch {
    return withheldVoicePlan(
      'Voice direction withheld — plan/selection corrupt or sensitive; nothing is sent to TTS.');
  }
}
export function buildVoiceDirectionVariant(
  input: VoiceDirectionInput,
): VoiceDirectionPlan {
  try { return buildVoiceDirectionVariantInner(input); }
  catch {
    return withheldVoicePlan(
      'Voice direction withheld — input corrupt; nothing is sent to TTS.');
  }
}
export function buildAllVoiceDirectionVariants(
  input: VoiceDirectionInput,
): { style: VoiceDirectionStyle; plan: VoiceDirectionPlan }[] {
  try { return buildAllVoiceDirectionVariantsInner(input); }
  catch {
    const plan = withheldVoicePlan(
      'Voice direction withheld — input corrupt; nothing is sent to TTS.');
    return VOICE_DIRECTION_STYLES.map((style) => ({ style, plan }));
  }
}
export function auditAntiMonotone(
  input: Parameters<typeof auditAntiMonotoneInner>[0],
  styleInput: VoiceStyleSelectionInput = {},
): AntiMonotoneAudit {
  try { return auditAntiMonotoneInner(input, styleInput); }
  catch {
    return auditAntiMonotoneInner(
      withheldVoicePlan('Anti-monotone audit: plan corrupt/sensitive — unmeasured.'));
  }
}
export function applyVoiceBeatDirection(
  plan: VoiceDirectionPlan,
  opts: Parameters<typeof applyVoiceBeatDirectionInner>[1] = {},
): VoiceDirectionPlan {
  try { return applyVoiceBeatDirectionInner(plan, opts); }
  catch {
    return withheldVoicePlan(
      'Voice beat direction withheld — plan corrupt or sensitive; nothing is sent to TTS.');
  }
}
export function auditVoiceAuthenticityProxy(
  plan: VoiceDirectionPlan,
): VoiceAuthenticityProxy {
  try { return auditVoiceAuthenticityProxyInner(plan); }
  catch {
    return auditVoiceAuthenticityProxyInner(
      withheldVoicePlan('Voice authenticity proxy unmeasured — plan corrupt.'));
  }
}
export function voiceProviderRenderings(
  plan: VoiceDirectionPlan,
): VoiceProviderRenderings {
  try { return voiceProviderRenderingsInner(plan); }
  catch {
    return voiceProviderRenderingsInner(
      withheldVoicePlan('Provider rendering withheld — plan corrupt or sensitive.'));
  }
}
export function buildTtsLaneGuidance(
  input: Parameters<typeof buildTtsLaneGuidanceInner>[0] = {},
): TtsLaneGuidance {
  try { return buildTtsLaneGuidanceInner(input); }
  catch { return buildTtsLaneGuidanceInner({}); }
}

export function auditVoiceProsody(plan: VoiceDirectionPlan): VoiceProsodyAudit {
  try { return auditVoiceProsodyInner(plan); }
  catch {
    return { estimatedOverallWpm: null, estimatedDurationSec: null, totalWords: 0,
      issues: [{ code: 'unmeasured', message: 'Prosody unmeasured — plan corrupt.' }],
      label: 'Planned prosody lint (directed pace/pauses/breath marks), not a measure of rendered audio.' };
  }
}
