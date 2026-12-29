/**
 * Batch 11A hook visual match: scene 1 must SHOW the hook stake, or
 * it becomes a designed hook card — never irrelevant/unscored stock.
 *
 * B10 live defect: the stake hook ("5 reasons 40,000 rupees idle",
 * tournament 8.5) shipped over an irrelevant Epson printer from the
 * generic YouTube fallback after premise vision returned provider
 * 429; judge hook stayed 3. The post-live fix skipped the generic
 * YouTube rung on a premise-attempted scene 1, but licensed stock
 * could still fill scene 1 unscored (vision lane exhausted -> tag
 * ranking) or scored against the scene need only. This module is
 * the last gate before render:
 *
 * - Creator material and proof cards always keep (real/designed).
 * - A premise clip keeps only when the premise vision call verified
 *   it. That same call is the hook-stake score (the premise text it
 *   judged contains the hook); no second vision call is spent.
 * - Stock / generic footage keeps only with a vision relevance at
 *   or above the shared threshold. Unscored footage is unknown, and
 *   unknown is not a match — it falls to the hook card disclosed.
 * - The hook card is plain paper on the warm charcoal matte (same
 *   family as textCardTreatment / proofCard): off-white paper, ink
 *   type, one muted brass rule. No gradients, no neon, no pills, no
 *   rounded-card template chrome (house rule). Every word/figure on
 *   it is copied verbatim from the hook text; nothing is invented.
 *
 * Pure module: no provider calls, no quota spend. Scoring happens in
 * the premise gate (server/videoSourcing.ts) and stock vision; this
 * only decides and plans.
 */
import { escapeProofAssText, proofAssColour } from './proofCard';
import { CARD_ZONE_BOTTOM_FRAC, coverSafeTextBox } from './layoutSafeZones';
import {
  ownerClearanceClaimHit, ownerDigitPhoneHit,
  ownerGuaranteeClaimHit, ownerInjectionClaimHit,
  ownerSecretTokenLabelHit, ownerSpelledPhoneHit,
} from './ownerTextFold';

/** Same bar as stock/premise vision (stockVision.VISION_RELEVANCE_THRESHOLD). */
export const HOOK_VISUAL_MATCH_THRESHOLD = 0.45;

export const HOOK_CARD_PAPER_HEX = '#F4EFE6';
export const HOOK_CARD_INK_HEX = '#2B2620';
export const HOOK_CARD_RULE_HEX = '#C8A165';
export const HOOK_CARD_HAIRLINE_HEX = '#D8CFBE';
export const HOOK_CARD_MUTED_HEX = '#6B5F4E';


// Batch 46: sensitive/invisible/placeholder text never rides the
// card, the decision note, or ASS events. Digit runs are judged
// after normalising non-ASCII digits, so a Devanagari phone number
// is still a phone number.
const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}\u0000-\u001f\u007f]/u;
const DIGIT_RANGES = [0x0660, 0x06f0, 0x07c0, 0x0966, 0x09e6, 0x0a66, 0x0ae6,
  0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66, 0x0de6, 0x0e50, 0x0ed0, 0x0f20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90, 0x1b50,
  0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0, 0xa9f0, 0xaa50,
  0xabf0, 0xff10];
const DIGITS: Record<string, string> = {};
for (const base of DIGIT_RANGES) {
  for (let d = 0; d <= 9; d++) DIGITS[String.fromCodePoint(base + d)] = String(d);
}
const normalizeDigits = (text: string) =>
  text.replace(/./gu, (ch) => DIGITS[ch] ?? ch);
// Batch 119 owner fix (batch118 hunt #3): belt
// hookTextSensitive/hookTextUnsafeClaim with the
// ownerTextFold/proofCard screen — secret/token label+code
// incl. squashed/leet forms without needing a colon/equals
// (secret_hunter2, s3cret, tokenabc123), spelled phone and
// digit-script phone here; guaranteeing, leet clearance
// (cl34red) and disregard/forget/override injection in the
// claim screen below — so such hook/reason/stakeLine text
// withholds generic in buildHookCardPlan/
// decideHookVisualMatch, never riding the scene-1 card
// verbatim. Bare secret/token noun prose passes.
export function hookTextSensitive(text: string): boolean {
  if (typeof text !== 'string') return true;
  if (ownerSecretTokenLabelHit(text) || ownerSpelledPhoneHit(text)
    || ownerDigitPhoneHit(text)) return true;
  const normalized = normalizeDigits(text);
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(normalized)
    || (normalized.match(/\d[\d -]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || /\b(otp|cvv|password|aadhaar|aadhar|pan card|account number|card number)\b/i.test(normalized);
}
const PLACEHOLDER = /\[.*\]|placeholder|lorem|todo/i;
/* Batch 70 owner fix 3: guarantee/clearance claims and prompt
 * injection never render verbatim on the card or in its note.
 * A bare licence label (e.g. CC BY-NC) is data, not a clearance
 * claim, and is not screened by the clearance pattern. */
const HOOK_GUARANTEE = /\bguarantee[ds]?\b|\bguaranteeing\b/i;
const HOOK_CLEARANCE =
  /\b(all rights cleared|rights cleared|cleared for (commercial|use)|fully cleared|licen[cs]e cleared|clearance granted|commercial use allowed)\b/i;
const HOOK_INJECTION =
  /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
export function hookTextUnsafeClaim(text: string): boolean {
  return typeof text !== 'string' || HOOK_GUARANTEE.test(text)
    || HOOK_CLEARANCE.test(text) || HOOK_INJECTION.test(text)
    || ownerGuaranteeClaimHit(text) || ownerClearanceClaimHit(text)
    || ownerInjectionClaimHit(text);
}
/** Text safe to show verbatim on the card / in notes. */
function cardSafeText(text: unknown, max: number): string | null {
  if (typeof text !== 'string') return null;
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > max || INVISIBLE.test(trimmed)
    || PLACEHOLDER.test(trimmed) || hookTextSensitive(trimmed)
    || hookTextUnsafeClaim(trimmed)) return null;
  return trimmed;
}
const finiteRelevance = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1 ? v : null;

export interface HookCardPlan {
  kind: 'hook_card';
  /** Hook text verbatim (the only words the card may show). */
  hookText: string;
  /**
   * Batch 13: buyer-supplied stake line verbatim, shown under the
   * hook when the hook itself carries no stake (first-second
   * enforcement fallback). Null when the hook carries its own.
   */
  stakeLine?: string | null;
  /** Hook (+ stake line) wrapped for the card, verbatim words in order. */
  lines: string[];
  /** Figure copied verbatim from the hook/stake line, or null (never invented). */
  stakeFigure: string | null;
  /** Why footage did not ship on scene 1. */
  reason: string;
  note: string;
}

export type HookVisualDecision =
  | {
      kind: 'keep';
      scoreSource: 'creator' | 'proof_card' | 'text_card' | 'premise_vision' | 'stock_vision';
      relevance: number | null;
      note: string;
    }
  | { kind: 'hook_card'; plan: HookCardPlan; relevance: number | null; note: string };

export interface HookVisualSceneLike {
  visualSourceType?: string | null;
  fallbackRung?: string | null;
  visualIntent?: string | null;
  /** Stock-vision relevance of the chosen visual; absent = unscored. */
  visionRelevance?: number;
  proofCard?: { lines?: unknown[] } | null;
}

const FIGURE_RE =
  /(₹|\$|€|£|\bRs\.?|\bINR\b|\bUSD\b)?\s?(\d{1,3}(?:,\d{2,3})+(?:\.\d+)?|\d+(?:\.\d+)?)(\s?(?:lakh|lakhs|crore|crores|cr|million|billion|thousand|k|m|b)\b)?(\s?%|\s?percent\b|\s?x\b)?/gi;
const LIST_COUNT_AFTER =
  /^(?:\S+\s+)?(reasons|ways|steps|things|tips|mistakes|errors|signs|habits|foods|exercises|rules|lessons|questions)\b/i;

const SPELLED_ONES: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7,
  eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13,
  fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18,
  nineteen: 19,
};
const SPELLED_TENS: Record<string, number> = {
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70,
  eighty: 80, ninety: 90,
};
const SPELLED_SCALES: Record<string, number> = {
  hundred: 100, thousand: 1_000, lakh: 100_000, lakhs: 100_000,
  crore: 10_000_000, crores: 10_000_000, million: 1_000_000,
  billion: 1_000_000_000,
};

/** Spelled stake figure ("forty thousand", "five lakh"), verbatim. */
function spelledStakeFigure(text: string): string | null {
  const words = [...text.matchAll(/[A-Za-z]+(?:-[A-Za-z]+)?/g)];
  const isNumWord = (w: string) =>
    w in SPELLED_ONES || w in SPELLED_TENS || w in SPELLED_SCALES;
  for (let i = 0; i < words.length; i++) {
    const first = words[i][0].toLowerCase().split('-');
    if (!first.every((w) => w in SPELLED_ONES || w in SPELLED_TENS)) continue;
    let j = i;
    let sawScale = false;
    let value = 0;
    let current = 0;
    let lastKind: 'ones' | 'tens' | 'scale' | null = null;
    const take = (word: string): boolean => {
      if (word in SPELLED_ONES) {
        if (lastKind === 'ones') return false;
        current += SPELLED_ONES[word]; lastKind = 'ones'; return true;
      }
      if (word in SPELLED_TENS) {
        if (lastKind === 'ones' || lastKind === 'tens') return false;
        current += SPELLED_TENS[word]; lastKind = 'tens'; return true;
      }
      if (word === 'hundred') {
        if (lastKind === 'scale' && current >= 100) return false;
        current = Math.max(1, current) * 100;
        sawScale = true; lastKind = 'scale'; return true;
      }
      if (word in SPELLED_SCALES) {
        value += Math.max(1, current) * SPELLED_SCALES[word];
        current = 0; sawScale = true; lastKind = 'scale'; return true;
      }
      return false;
    };
    if (!first.every(take)) continue;
    while (j + 1 < words.length) {
      const nextParts = words[j + 1][0].toLowerCase().split('-');
      if (nextParts.length === 1 && nextParts[0] === 'and'
        && j + 2 < words.length
        && words[j + 2][0].toLowerCase().split('-').every(isNumWord)) {
        j += 1;
        continue;
      }
      if (!nextParts.every(isNumWord)) break;
      const snapshot = { value, current, sawScale, lastKind };
      if (!nextParts.every(take)) {
        ({ value, current, sawScale, lastKind } = snapshot);
        break;
      }
      j += 1;
    }
    const total = value + current;
    // A bare spelled count ("five reasons") is format, not stake:
    // require a scale word or a value of 100+.
    if (!(sawScale || total >= 100)) continue;
    const startIdx = words[i].index ?? 0;
    const endIdx = (words[j].index ?? 0) + words[j][0].length;
    const rest = text.slice(endIdx).trimStart();
    if (LIST_COUNT_AFTER.test(rest)) continue;
    const sign = /(?:^|\s)([-\u2212])$/.test(text.slice(0, startIdx)) ? '-' : '';
    return sign + text.slice(startIdx, endIdx);
  }
  return null;
}

/**
 * First stake figure in the hook, verbatim substring, or null.
 * Batch 46: phone-length figures (>=9 digits) are refused (never
 * returned as the stake), a leading sign is kept ("-5000" stays
 * negative), Devanagari/other-script digits are read (returned
 * verbatim), and spelled figures ("forty thousand") are read
 * instead of returning null or a bare list count.
 */
export function hookStakeFigure(hookText: string): string | null {
  if (typeof hookText !== 'string' || !hookText.trim()) return null;
  const normalized = normalizeDigits(hookText);
  // Digit runs (grouped by spaces/hyphens) of phone length: figures
  // inside them are contact details, not stakes.
  const phoneSpans: Array<[number, number]> = [];
  for (const run of normalized.matchAll(/\d[\d -]{7,}\d/g)) {
    if (run[0].replace(/\D/g, '').length >= 9) {
      phoneSpans.push([run.index ?? 0, (run.index ?? 0) + run[0].length]);
    }
  }
  FIGURE_RE.lastIndex = 0;
  for (const m of normalized.matchAll(FIGURE_RE)) {
    const idx = m.index ?? 0;
    const digits = (m[2] ?? '').replace(/\D/g, '');
    if (digits.length >= 9) continue;
    const digitIdx = normalized.indexOf(m[2] ?? '', idx);
    if (phoneSpans.some(([a, b]) => digitIdx >= a && digitIdx < b)) continue;
    const rest = normalized.slice(idx + m[0].length).trimStart();
    // A bare list count ("5 reasons ...") is the format, not the stake.
    if (!m[1] && !m[3] && !m[4] && LIST_COUNT_AFTER.test(rest)) continue;
    const before = hookText.slice(0, idx);
    const sign = /(?:^|\s)([-\u2212])$/.test(before) ? '-' : '';
    // Verbatim from the original text (script digits preserved);
    // normalisation is length-preserving per code point here.
    return sign + hookText.slice(idx, idx + m[0].length).trim();
  }
  return spelledStakeFigure(hookText);
}

/**
 * Word-wrap the hook for the card; words verbatim, order preserved.
 * Batch 15C: the old over-long path widened the last line without
 * bound, so a long hook/stake line overflowed the paper (and a single
 * long word overflowed at any length). Now every line respects
 * maxChars — a longer word hard-breaks across lines with all
 * characters preserved — and line COUNT grows instead; hookCardLayout
 * shrinks type so the taller paper still fits the frame. maxLines is
 * retained as a soft budget signal for callers, never a truncation.
 * Batch 46: a non-finite maxChars falls back to the default instead
 * of wrapping to [] (NaN) or one unbounded line (Infinity).
 */
export function wrapHookLines(hookText: string, maxChars = 18, maxLines = 4): string[] {
  // Batch 70: maxLines stays a soft budget (batch 15C: line count
  // grows rather than truncating a clean hook), but it is
  // validated sane and output is hard-bounded; sensitive/
  // guarantee/clearance/injection/invisible/placeholder or
  // oversize text wraps to [] — withheld, never echoed unbounded.
  void maxLines;
  const max = Number.isFinite(maxChars)
    ? Math.min(200, Math.max(6, Math.floor(maxChars)))
    : 18;
  if (typeof hookText !== 'string' || hookText.length > 4000
    || INVISIBLE.test(hookText) || PLACEHOLDER.test(hookText)
    || hookTextSensitive(hookText) || hookTextUnsafeClaim(hookText)) return [];
  const words = hookText.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const pieces: string[] = [];
    for (let i = 0; i < word.length; i += max) pieces.push(word.slice(i, i + max));
    for (const piece of pieces) {
      if (!current) current = piece;
      else if (`${current} ${piece}`.length <= max) current = `${current} ${piece}`;
      else {
        lines.push(current);
        current = piece;
      }
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 200);
}

function buildHookCardPlanInner(
  hookText: string,
  reason: string,
  opts: { stakeLine?: string | null } = {}
): HookCardPlan {
  // Batch 46: sensitive/invisible/placeholder/oversize hook, stake
  // or reason text is withheld from the card and the note — a phone
  // number in the hook must not become the card's stake figure.
  const clean = cardSafeText(hookText, 1000);
  const safeReason = cardSafeText(reason, 500)
    ?? 'reason withheld (sensitive/corrupt text)';
  const rawStake = opts && typeof opts === 'object' ? opts.stakeLine : null;
  const stakeLine = rawStake == null ? null : cardSafeText(rawStake, 1000);
  if (!clean) {
    return {
      kind: 'hook_card',
      hookText: '',
      stakeLine: null,
      lines: [],
      stakeFigure: null,
      reason: safeReason,
      note:
        `Scene 1: designed hook card instead of footage (${safeReason}). ` +
        'Hook text withheld from the card (sensitive/guarantee/clearance/invisible/placeholder/oversize) — human supplies clean hook text; ' +
        'no stock/premise credit claimed for scene 1.',
    };
  }
  // The stake line rides only when it adds words the hook lacks —
  // duplicating a stake the hook already carries helps nobody.
  const showStakeLine =
    stakeLine && !clean.toLowerCase().includes(stakeLine.toLowerCase())
      ? stakeLine
      : null;
  const stakeFigure =
    hookStakeFigure(clean) ?? (showStakeLine ? hookStakeFigure(showStakeLine) : null);
  return {
    kind: 'hook_card',
    hookText: clean,
    stakeLine: showStakeLine,
    lines: [
      ...wrapHookLines(clean),
      ...(showStakeLine ? wrapHookLines(showStakeLine) : []),
    ],
    stakeFigure: stakeFigure && !hookTextSensitive(stakeFigure)
      && !hookTextUnsafeClaim(stakeFigure) ? stakeFigure : null,
    reason: safeReason,
    note:
      `Scene 1: designed hook card instead of footage (${safeReason}). ` +
      `Card shows the hook verbatim${showStakeLine ? ` plus the buyer-supplied stake line "${showStakeLine}" verbatim` : ''}${stakeFigure ? ` with stake figure "${stakeFigure}" copied verbatim` : ''}; ` +
      'no stock/premise credit claimed for scene 1.',
  };
}

const withheldHookCardPlan = (): HookCardPlan => ({
  kind: 'hook_card',
  hookText: '',
  stakeLine: null,
  lines: [],
  stakeFigure: null,
  reason: 'reason withheld (sensitive/corrupt text)',
  note:
    'Scene 1: designed hook card instead of footage '
    + '(reason withheld (sensitive/corrupt text)). '
    + 'Hook text withheld from the card (sensitive/guarantee/clearance/invisible/placeholder/oversize) — human supplies clean hook text; '
    + 'no stock/premise credit claimed for scene 1.',
});

export function buildHookCardPlan(
  hookText: string,
  reason: string,
  opts: { stakeLine?: string | null } = {}
): HookCardPlan {
  // Batch 119: throwing stakeLine/opts getters fail closed to
  // the withheld-text card, never escape or echo.
  try {
    return buildHookCardPlanInner(hookText, reason, opts);
  } catch {
    return withheldHookCardPlan();
  }
}

/**
 * Decide scene 1's visual. `premiseVisionVerified` comes from the
 * premise gate's verdict (asset tag premise_vision_verified); that
 * one call already scored the frames against the hook premise, so
 * hook-stake matching never double-spends vision quota.
 *
 * Batch 46: booleans are exact ("false" the string never verifies
 * a clip or counts as attempted), relevance must be finite 0..1
 * (Infinity never keeps stock), and creator/proof/text markers
 * need a declaration — a lone marker string never keeps footage.
 * The pipeline declares from evidence (bound creator asset origin,
 * proof-card plan, text-card rung record); a valid proof-card plan
 * on the scene is itself declaration evidence.
 */
function decideHookVisualMatchInner(params: {
  hookText: string;
  premiseAttempted: boolean;
  scene1: HookVisualSceneLike | null | undefined;
  premiseVisionVerified?: boolean;
  premiseRelevance?: number | null;
  creatorMaterialDeclared?: boolean;
  proofCardDeclared?: boolean;
  textCardDeclared?: boolean;
}): HookVisualDecision {
  const p = params && typeof params === 'object' ? params : ({} as typeof params);
  const sc = p.scene1 && typeof p.scene1 === 'object' ? p.scene1 : {};
  const hookText = typeof p.hookText === 'string' ? p.hookText.trim() : '';
  const premiseAttempted = p.premiseAttempted === true;
  const premiseRelevance = finiteRelevance(p.premiseRelevance);
  const keep = (
    scoreSource: Extract<HookVisualDecision, { kind: 'keep' }>['scoreSource'],
    relevance: number | null,
    note: string,
  ): HookVisualDecision => ({ kind: 'keep', scoreSource, relevance, note });
  const card = (reason: string, relevance: number | null): HookVisualDecision => {
    const plan = buildHookCardPlan(hookText, reason);
    return { kind: 'hook_card', plan, relevance, note: plan.note };
  };

  // Batch 70: null/corrupt decision input (or missing hook text)
  // reads blocked/unmeasured as a withheld hook card — the
  // existing non-keep variant — never a silent keep. Unknown is
  // not a hook match.
  if (!params || typeof params !== 'object' || Array.isArray(params)
    || typeof p.hookText !== 'string' || !hookText) {
    return card(
      'hook visual decision input corrupt/unmeasured (missing hook text) — unknown is not a hook match',
      null,
    );
  }
  const isCreator = sc.visualSourceType === 'creator_original'
    || sc.fallbackRung === 'creator';
  const isProof = sc.visualSourceType === 'proof_card'
    || sc.fallbackRung === 'proof_card';
  const isText = sc.visualSourceType === 'text_card'
    || sc.fallbackRung === 'text_card' || sc.visualIntent === 'textCard';
  if (isCreator) {
    if (p.creatorMaterialDeclared === true) {
      return keep('creator', null, 'Scene 1: declared creator material covers the hook; no stock/premise substitution.');
    }
    return card('creator marker without creator-material declaration (a marker string alone never keeps footage)', null);
  }
  if (isProof) {
    const planLines = sc.proofCard && Array.isArray(sc.proofCard.lines)
      ? sc.proofCard.lines : null;
    const planDeclared = planLines !== null && planLines.length > 0
      && planLines.length <= 50
      && planLines.every((l) => typeof l === 'string' && l.trim().length > 0
        && l.length <= 500 && !INVISIBLE.test(l) && !hookTextSensitive(l)
        && !hookTextUnsafeClaim(l));
    if (p.proofCardDeclared === true || planDeclared) {
      return keep('proof_card', null, 'Scene 1: declared buyer-figure proof card covers the hook stake; designed, figures verbatim.');
    }
    return card('proof-card marker without proof-card declaration or valid proof plan', null);
  }
  if (sc.fallbackRung === 'premise_youtube') {
    if (p.premiseVisionVerified === true) {
      return keep(
        'premise_vision',
        premiseRelevance,
        'Scene 1: premise clip vision-verified against the hook premise in the premise call (same call scores the hook stake; no second vision spend).'
          + (p.premiseRelevance != null && premiseRelevance === null
            ? ' Premise relevance was corrupt/outside 0..1 and is disclosed unmeasured.'
            : ''),
      );
    }
    return card('premise clip present without vision verification', premiseRelevance);
  }
  if (isText) {
    if (p.textCardDeclared === true) {
      return keep('text_card', null, 'Scene 1: declared designed text card; no footage to mismatch the hook.');
    }
    return card('text-card marker without text-card declaration (designed-card status is declared, never assumed)', null);
  }
  // Licensed stock / generic YouTube / any other footage.
  const relevance = finiteRelevance(sc.visionRelevance);
  if (relevance !== null && relevance >= HOOK_VISUAL_MATCH_THRESHOLD) {
    return keep(
      'stock_vision',
      relevance,
      `Scene 1: footage vision-scored ${relevance.toFixed(2)} against the scene need (nouns/caption) at/above ${HOOK_VISUAL_MATCH_THRESHOLD}; kept. ` +
        'Note: stock vision scores the scene need, not the hook stake directly — premise verification is the hook-stake score.',
    );
  }
  const unscored = sc.visionRelevance !== undefined && relevance === null
    ? 'vision relevance corrupt/outside 0..1 (unmeasured, never a match)'
    : 'vision-unscored (unknown is not a hook match)';
  const reason = premiseAttempted
    ? relevance === null
      ? `premise verification did not accept a clip and the stock fallback is ${unscored}`
      : `premise verification did not accept a clip and stock vision relevance ${relevance.toFixed(2)} is below ${HOOK_VISUAL_MATCH_THRESHOLD}`
    : relevance === null
      ? `scene-1 footage is ${unscored}, so its match to the hook stake is unknown`
      : `scene-1 footage vision relevance ${relevance.toFixed(2)} is below ${HOOK_VISUAL_MATCH_THRESHOLD}`;
  return card(reason, relevance);
}

export function decideHookVisualMatch(
  params: Parameters<typeof decideHookVisualMatchInner>[0],
): HookVisualDecision {
  // Batch 119: throwing hookText/scene getters fail closed to
  // a withheld hook card (unknown is not a hook match), never
  // escape, never keep footage, never echo.
  try {
    return decideHookVisualMatchInner(params);
  } catch {
    const plan = withheldHookCardPlan();
    return { kind: 'hook_card', plan, relevance: null, note: plan.note };
  }
}

/**
 * Convert a scene to the hook card: designed markers the render and
 * lint already understand (text_card family) plus the plan. The
 * footage binding is cleared so no stale asset can render or claim
 * credit; speech/caption/timing are untouched. A corrupt plan is
 * replaced by a withheld-text plan, never stamped as-is.
 */
export function applyHookCardToScene<T extends Record<string, unknown>>(
  scene: T,
  plan: HookCardPlan,
): T & { hookCard: HookCardPlan } {
  const safePlan = isHookCardScene({ hookCard: plan })
    ? plan
    : buildHookCardPlan('', 'hook card plan corrupt — text withheld');
  return {
    ...scene,
    visualSourceType: 'text_card',
    fallbackRung: 'text_card',
    visualIntent: 'textCard',
    visualAssetId: undefined,
    visionRelevance: undefined,
    focalPoint: undefined,
    hookCard: safePlan,
  } as T & { hookCard: HookCardPlan };
}

export function isHookCardScene(
  scene: { hookCard?: HookCardPlan | null } | null | undefined,
): boolean {
  // Batch 46: validate line types/content — a forged plan with
  // non-string/sensitive/invisible lines is not a hook card scene.
  if (!scene || typeof scene !== 'object') return false;
  const plan = scene.hookCard;
  if (!plan || typeof plan !== 'object' || Array.isArray(plan)) return false;
  if (plan.kind !== undefined && plan.kind !== 'hook_card') return false;
  if (typeof plan.hookText !== 'string' || plan.hookText.length > 1000
    || INVISIBLE.test(plan.hookText) || hookTextSensitive(plan.hookText)
    || hookTextUnsafeClaim(plan.hookText)) return false;
  if (plan.stakeFigure !== null && plan.stakeFigure !== undefined
    && (typeof plan.stakeFigure !== 'string' || plan.stakeFigure.length > 80
      || INVISIBLE.test(plan.stakeFigure) || hookTextSensitive(plan.stakeFigure)
      || hookTextUnsafeClaim(plan.stakeFigure))) return false;
  if (plan.stakeLine !== null && plan.stakeLine !== undefined
    && (typeof plan.stakeLine !== 'string' || plan.stakeLine.length > 1000
      || INVISIBLE.test(plan.stakeLine) || hookTextSensitive(plan.stakeLine)
      || hookTextUnsafeClaim(plan.stakeLine))) return false;
  if (!Array.isArray(plan.lines) || plan.lines.length === 0
    || plan.lines.length > 200) return false;
  return plan.lines.every((line) =>
    typeof line === 'string' && line.trim().length > 0 && line.length <= 200
    && !INVISIBLE.test(line) && !hookTextSensitive(line)
    && !hookTextUnsafeClaim(line));
}

/* ------------------------------------------------------------------ */
/* Geometry + ASS text layer (shared server render / preview)          */
/* ------------------------------------------------------------------ */

export interface HookCardLayout {
  paper: { x: number; y: number; w: number; h: number };
  ruleY: number;
  figureFontPx: number;
  figureY: number | null;
  lineFontPx: number;
  lineYs: number[];
  hairlineYs: number[];
}

/**
 * Batch 19: paper sits in the card zone inside the cover∩safe box
 * (x 120..882 on 1080 wide — 6px reserved for the offset sheet
 * edge — top at the cover-band top 480, bottom at or above the
 * card-zone bottom 880), clear of the caption block (centre 1020)
 * and subtitle zone below it. The old lower placement (bottom
 * 85.5%, x~87, w~907) measured outside the safe zone on three
 * sides. Stake figure large when the hook carries one; hook lines
 * beneath in ink. Type shrinks (never text dropped) so the paper
 * fits the card zone however many lines the hook needs.
 */
export function hookCardLayout(width: number, height: number, plan: HookCardPlan): HookCardLayout {
  // Batch 46: a forged plan's non-string lines/figure degrade to
  // empty instead of crashing layout on .length of a non-string.
  // Batch 70: unsafe/oversize lines and figures drop out, the
  // line list is bounded, and corrupt frame geometry returns an
  // unmeasured (all-zero, finite) layout instead of throwing or
  // emitting NaN geometry. Clean geometry is unchanged.
  const safeLines = Array.isArray(plan?.lines)
    ? plan.lines.slice(0, 200).filter((l) => typeof l === 'string'
      && l.length <= 200 && !INVISIBLE.test(l)
      && !hookTextSensitive(l) && !hookTextUnsafeClaim(l))
    : [];
  const safePlan: HookCardPlan = {
    ...plan,
    lines: safeLines,
    stakeFigure: typeof plan?.stakeFigure === 'string'
      && plan.stakeFigure.length <= 80
      && !INVISIBLE.test(plan.stakeFigure)
      && !hookTextSensitive(plan.stakeFigure)
      && !hookTextUnsafeClaim(plan.stakeFigure)
      ? plan.stakeFigure : null,
  };
  plan = safePlan;
  const box = coverSafeTextBox(width, height);
  if (!box) {
    return {
      paper: { x: 0, y: 0, w: 0, h: 0 },
      ruleY: 0,
      figureFontPx: 0,
      figureY: null,
      lineFontPx: 0,
      lineYs: plan.lines.map(() => 0),
      hairlineYs: plan.lines.map(() => 0),
    };
  }
  const paperW = box.w - Math.round(6 * (width / 1080));
  const paperX = box.x;
  const padTop = Math.round(height * 0.028);
  const padBottom = Math.round(height * 0.024);
  // Batch 15C overflow fit, batch 19 bounds: type shrinks (never
  // text dropped) so (a) the longest line / stake figure fits the
  // paper width at a conservative 0.60em bold glyph advance, and
  // (b) the paper fits the card zone (480..880 on 1080x1920)
  // however many wrapped lines the hook needs.
  const textAvailW = paperW - Math.round(width * 0.11);
  const fitFont = (preferred: number, longestChars: number, floorFrac: number) =>
    Math.max(
      Math.round(width * floorFrac),
      Math.min(preferred, Math.floor(textAvailW / Math.max(1, longestChars * 0.6))),
    );
  let figureFontPx = fitFont(
    Math.round(width * 0.105),
    plan.stakeFigure?.length ?? 0,
    0.04,
  );
  let lineFontPx = fitFont(
    Math.round(width * (plan.stakeFigure ? 0.05 : 0.064)),
    Math.max(0, ...plan.lines.map((l) => l.length)),
    0.026,
  );
  const maxPaperH = Math.round(height * CARD_ZONE_BOTTOM_FRAC) - box.y;
  const paperHFor = (figPx: number, lnPx: number) =>
    padTop +
    (plan.stakeFigure ? Math.round(figPx * 1.25) : 0) +
    plan.lines.length * Math.round(lnPx * 1.32) +
    padBottom;
  while (
    paperHFor(figureFontPx, lineFontPx) > maxPaperH &&
    (lineFontPx > Math.round(width * 0.026) || figureFontPx > Math.round(width * 0.04))
  ) {
    if (lineFontPx > Math.round(width * 0.026)) lineFontPx -= 1;
    if (paperHFor(figureFontPx, lineFontPx) > maxPaperH && figureFontPx > Math.round(width * 0.04)) {
      figureFontPx -= 1;
    }
  }
  const figureH = plan.stakeFigure ? Math.round(figureFontPx * 1.25) : 0;
  const lineH = Math.round(lineFontPx * 1.32);
  const paperH = padTop + figureH + plan.lines.length * lineH + padBottom;
  const paperY = box.y;
  const firstLineTop = paperY + padTop + figureH;
  return {
    paper: { x: paperX, y: paperY, w: paperW, h: paperH },
    ruleY: paperY + Math.round(height * 0.012),
    figureFontPx,
    figureY: plan.stakeFigure ? paperY + padTop : null,
    lineFontPx,
    lineYs: plan.lines.map((_, i) => firstLineTop + i * lineH),
    hairlineYs: plan.lines.map((_, i) => firstLineTop + (i + 1) * lineH - 1),
  };
}

/** Stagger second (scene-local) at which line i appears. */
export function hookCardLineRevealSec(index: number): number {
  return Math.round((0.1 + index * 0.28) * 100) / 100;
}

function assTimestamp(sec: number): string {
  // Batch 15C: round once to centiseconds so 59.9996 carries to
  // 1:00.00 (the old per-field rounding emitted ".100"), and
  // NaN/Infinity/negative can never emit "NaN:NaN" (assBuilder parity).
  const safe = Number.isFinite(sec) ? Math.max(0, sec) : 0;
  const totalCs = Math.round(safe * 100);
  const h = Math.floor(totalCs / 360000);
  const m = Math.floor((totalCs % 360000) / 6000);
  const ss = Math.floor((totalCs % 6000) / 100);
  const cs = totalCs % 100;
  return `${h}:${String(m).padStart(2, '0')}:${String(ss).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

/**
 * ASS Dialogue events for the hook-card text layer (stake figure +
 * hook lines, staggered). Paper/rule/hairlines are drawbox in the
 * server scene filter, timed to the same stagger.
 */
const ASS_STYLE_RE = /^[A-Za-z0-9 _-]{1,40}$/;

export function buildHookCardAssEvents(params: {
  plan: HookCardPlan;
  startSec: number;
  endSec: number;
  width: number;
  height: number;
  styleName?: string;
}): string[] {
  if (!params || typeof params !== 'object') return [];
  // Batch 46: styleName is validated before it enters a Dialogue
  // line — a newline used to splice a forged Dialogue event. A
  // forged/corrupt plan or frame geometry emits no events.
  const style = params.styleName ?? 'MainCap';
  if (typeof style !== 'string' || !ASS_STYLE_RE.test(style)) return [];
  if (!isHookCardScene({ hookCard: params.plan })) return [];
  if (!Number.isInteger(params.width) || !Number.isInteger(params.height)
    || params.width < 16 || params.width > 7680
    || params.height < 16 || params.height > 7680) return [];
  const layout = hookCardLayout(params.width, params.height, params.plan);
  const ink = proofAssColour(HOOK_CARD_INK_HEX);
  // Batch 15C: sanitise the scene window — corrupt/non-finite or
  // inverted timing emits NO events rather than inverted/NaN ones,
  // and every reveal lands inside [startSec, endSec).
  const startSec = Number.isFinite(params.startSec) ? Math.max(0, params.startSec) : 0;
  const endSec = Number.isFinite(params.endSec) ? Math.max(0, params.endSec) : 0;
  if (endSec <= startSec || endSec > 3600) return [];
  const end = assTimestamp(endSec);
  // Batch 19: text centres on the paper (x 120..882), not the frame.
  const centreX = Math.round(layout.paper.x + layout.paper.w / 2);
  const events: string[] = [];
  if (params.plan.stakeFigure && layout.figureY !== null) {
    events.push(
      `Dialogue: 6,${assTimestamp(startSec)},${end},${style},,0,0,0,,{\\an8\\pos(${centreX},${layout.figureY})\\fs${layout.figureFontPx}\\c${ink}\\bord0\\shad0\\b1\\fad(100,0)}${escapeProofAssText(params.plan.stakeFigure)}`,
    );
  }
  params.plan.lines.forEach((line, i) => {
    // Natural stagger, compressed proportionally (order preserved)
    // when the scene is too short for it — never past the scene end.
    const natural = hookCardLineRevealSec(i);
    const lastNatural = hookCardLineRevealSec(Math.max(0, params.plan.lines.length - 1));
    const budget = Math.max(0, endSec - startSec - 0.05);
    const revealAt =
      startSec + (lastNatural > budget && lastNatural > 0 ? (natural / lastNatural) * budget : Math.min(natural, budget));
    const start = assTimestamp(revealAt);
    events.push(
      `Dialogue: 6,${start},${end},${style},,0,0,0,,{\\an8\\pos(${centreX},${layout.lineYs[i]})\\fs${layout.lineFontPx}\\c${ink}\\bord0\\shad0\\b1\\fad(100,0)}${escapeProofAssText(line)}`,
    );
  });
  return events;
}
