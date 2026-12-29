/**
 * Hook tournament (batch 3, lane D, 12 Dec 2026).
 *
 * Why: critique scored the hook 2/10. A single generated hook is a coin
 * flip; a tournament forces 3+ candidates from different families to
 * compete as complete first-second units (title text + first spoken line +
 * first visual), scored with the brain's own audits, and the winner is
 * picked with disclosed reasoning while losers keep a why-they-lost note
 * the repair pass can learn from.
 *
 * Scoring reuses existing modules directly — no cycle risk: brainRules
 * imports only typeScale, hookScore and creativeEngine import only types /
 * nothing, originalityLint imports nothing. None import this file.
 *   - brainRules.auditHookStack        (spoken + title + visual channels)
 *   - brainRules.fourMistakeHookDiagnostic (delay/confusion/irrelevance/disinterest)
 *   - brainRules.firstSecondChecklist  (greeting / title at zero / motion)
 *   - hookScore.computeHookScore       (synthetic 1-scene first-3s read)
 *   - creativeEngine.hookTriggers      (two-trigger stack)
 *   - originalityLint.lintOriginality  (stock phrases / specificity / stance)
 *
 * Deterministic throughout, including tie-breaks. Scores are heuristic
 * craft reads, not retention predictions. Nothing here invents numbers or
 * claims; candidates carrying placeholders stay placeholder-marked.
 *
 * Batch 6 reweighting (module D). Evidence, honestly sized: the hook
 * sub-score moved 2 -> 3 between the batch-4 and batch-5 live critiques
 * after the tournament landed and winners were disclosed (n = one live
 * reel per batch — directional, not proof). What that supports: keeping
 * the tournament and its disclosed reasoning. What it does NOT prove:
 * any particular component weight. The shift below — originality
 * 3.0 -> 2.2, first-second 1.0 -> 1.6, four-mistake 1.5 -> 1.7, plus a
 * new 1.0 premise/visual-match term (funded by hook stack, hook score
 * and triggers) — is a reasoned bet that first-second clarity and a
 * visual that actually shows the premise are what a 3/10 hook is still
 * missing, not a measured result. The premise_clip family exists in the
 * brain (brainRules) but has never been live-proven; it therefore earns
 * its visual-match term ONLY when a sourced clip is attached to the
 * candidate, and an unsourced premise_clip candidate is scored as the
 * promise it is, not the clip it lacks.
 *
 * Batch 9 rebalance (reasoned bet, n=small — one B7 live field plus the
 * batch 6/7 judge hook stuck at 4). B7: the generic numbered hook
 * "5 reasons your bank savings lose to inflation." scored 8.4 and beat
 * the fresher specific-stake hooks "Stop holding cash in a zero-yield
 * account." (7.7) and "I kept 40,000 idle and lost value." (7.3), and
 * the judge still scored hook 4 ("seen a hundred times"). The generic
 * hook won on FORM: "your" passed four-mistake irrelevance and stacked
 * self-relevance + loss triggers, while the imperative/first-person
 * stake hooks earned neither, and originality (6.2 vs 7.6 lint) was
 * worth only ~0.3 after weighting. Fix: a new specificStake component
 * (1.7, the joint-heaviest term) funded by trimming the form
 * components (hookStack, fourMistake, firstSecond, hookScore,
 * triggers). A numbered promise alone earns no stake credit — the
 * count is form, not stake — while a concrete amount, a first-person
 * or imperative position, and a named cost do. Numbered hooks CAN earn
 * full stake credit by naming the stake ("5 reasons 40,000 sits idle"); the format is not banned, it just stops winning on shape alone.
 * This weighting is a bet from n=small evidence, not a measured
 * retention effect; the live judge hook score is the test.
 *
 * Batch 10 (lane A): B9 proved the rebalance cannot pick what the field
 * does not offer — both live fields were thin (2 candidates in the long
 * run) and the winner stayed generic numbered, hook 3. So generation is
 * now asked for >=5 candidates with at least 2 specific-stake candidates
 * built from the buyer detail when one is supplied, and
 * ensureSpecificStakeHookCandidates deterministically injects
 * stake candidate(s) derived ONLY from that detail (its amount / object
 * / cost words, never invented) when the returned field still lacks
 * stake. Injected candidates compete in the same tournament under the
 * same freshness/quality/title-cap eligibility — injection puts a stake
 * hook in the field, it does not crown it.
 */
import {
  auditHookStack,
  firstSecondChecklist,
  fourMistakeHookDiagnostic,
  type BrainIssue,
  type HookFamily,
} from './brainRules';
import { computeHookScore } from './hookScore';
import { hookTriggers, type HookTrigger } from './creativeEngine';
import {
  buyerDetailClause,
  lintOriginality,
  spellFiguresForVoice,
  type OriginalityResult,
} from './originalityLint';
import {
  HOOK_TITLE_MAX_CHARS,
  hookTitleDisplayLength,
  shortenHookTitleWithStake,
} from './hookGuard';
import {
  detectNicheStake,
  resolveNicheId,
  type NicheId,
  type NicheStakeRead,
} from './nicheGenerality';
import {
  ambiguousFigureTokens,
  hasBracketPlaceholder,
  hasSpacedMinusBefore,
  isAmbiguousGroupedNumber,
  isValidCommaGrouping,
  parseBuyerFigures,
  stripBracketPlaceholders,
  CLEARANCE_CLAIM_SOURCE,
} from './proofCard';
import type { ReelScene } from '../types/studio';
import { ownerClaimLabelUnsafe, ownerDigitPhoneHit } from './ownerTextFold';
import {
  assessHookOriginality,
  type HookOriginalityAssessment,
} from './hookOriginalityGate';

// Batch 54 owner fix (batch53 hunt #2): a guaranteed hook with a phone
// spoken line and a "licence cleared" premise clip scored eligible
// 6.1, and HOOK_TOURNAMENT_WEIGHTS was runtime-mutable. Weights are
// frozen; sensitive/injection/guarantee/clearance/invisible candidate
// text (incl. premise-clip licence prose, which is never evidence of
// clearance) makes the candidate ineligible before ranking, with the
// unsafe text withheld rather than echoed. Scoring is null-safe on
// forged candidates. Judge/approval gate untouched.
const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\u{E0000}-\u{E007F}]/u;
const INJECTION = /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
const GUARANTEE = /\bguarantee[ds]?\b/i;
// Batch 61: unified onto proofCard CLEARANCE_CLAIM_SOURCE (single source).
const CLEARANCE = new RegExp(CLEARANCE_CLAIM_SOURCE, 'i');
const DIGIT_RANGES = [0x0660, 0x06f0, 0x0966, 0x09e6, 0x0a66, 0x0ae6,
  0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66, 0x0de6, 0x0e50, 0x0ed0, 0x0f20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90, 0x1b50,
  0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0, 0xa9f0, 0xaa50,
  0xabf0, 0xff10];
const DIGITS: Record<string, string> = {};
for (const base of DIGIT_RANGES) {
  for (let d = 0; d <= 9; d++) DIGITS[String.fromCodePoint(base + d)] = String(d);
}
'⁰¹²³⁴⁵⁶⁷⁸⁹'.split('').forEach((ch, i) => { DIGITS[ch] = String(i); });
'₀₁₂₃₄₅₆₇₈₉'.split('').forEach((ch, i) => { DIGITS[ch] = String(i); });
const normalizeDigits = (s: string) => s.replace(/./gu, (ch) => DIGITS[ch] ?? ch);
function sensitiveHit(text: string): boolean {
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(text)
    || (normalizeDigits(text).match(/\d[\d .-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || /\b(otp|cvv|password|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text);
}
// Batch 109 owner fix (batch108 hunt #2): the screened set scored
// eligible, won verbatim and was quoted in the prompt block —
// secret/token label+code squashed/leet (secret_hunter2, s3cret,
// tokenabc123), guaranteeing, cl34red, disregard/forget/override
// injection, spelled/digit-script phone. Belt the shared owner
// fold on top of the local screen (defence-in-depth); benign bare
// secret/token noun prose ("secret ingredient", "queue token
// counter", "cleared the desk") still passes. Screened candidate
// text/spoken/visual/topic/buyerDetail is ineligible and withheld
// from scoring, winner selection and hookTournamentPromptBlock.
const unsafeText = (text: string): boolean =>
  INVISIBLE.test(text) || INJECTION.test(text) || GUARANTEE.test(text)
  || CLEARANCE.test(text) || sensitiveHit(text)
  || ownerClaimLabelUnsafe(text) || ownerDigitPhoneHit(text);

/**
 * Batch 109: getter-safe snapshot read. A throwing candidate/params
 * getter fails closed generic — its error (which may echo screened
 * text) never propagates. Returns undefined on throw/absent.
 */
const safeField = (
  src: unknown, key: string,
): { value: unknown; threw: boolean } => {
  try {
    return {
      value: src && typeof src === 'object'
        ? (src as Record<string, unknown>)[key] : undefined,
      threw: false,
    };
  } catch {
    return { value: undefined, threw: true };
  }
};
const safeRead = (src: unknown, key: string): unknown =>
  safeField(src, key).value;

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface HookCandidate {
  id: string;
  /** On-screen title / hook text at frame one (the thumbnail channel). */
  text: string;
  /** Brain hook family, e.g. 'curiosity', 'number', 'mistake'. */
  family: HookFamily | string;
  /** First spoken line (voiceover contains no digits by house rule). */
  firstSpokenLine: string;
  /** First visual description (what frame one actually shows). */
  firstVisualDescription: string;
  /** First on-screen caption, if different from the title text. */
  firstCaption?: string;
  /** Search query for a premise clip; a query only, never a claimed clip. */
  premiseVisualQuery?: string;
  /**
   * A clip actually sourced for frame one (batch 6). Present only when
   * sourcing really attached one — never set speculatively. `match` is
   * the sourcer's read of whether the clip shows the hook's premise;
   * `licence` is recorded verbatim when known and never upgraded (a
   * missing licence is disclosed as not recorded, not assumed clean).
   */
  premiseClip?: {
    clipDescription: string;
    match: 'premise' | 'partial' | 'none';
    licence?: string;
    sourceLabel?: string;
  };
}

/**
 * Component maxima; sums to 10. Pinned by tests — change deliberately.
 * Batch 9: specificStake 1.7 funded by form trims (hookStack 1.3->1.0,
 * fourMistake 1.7->1.3, firstSecond 1.6->1.3, hookScore 1.2->0.8,
 * triggers 1.0->0.7). Originality and visualMatch unchanged.
 */
export const HOOK_TOURNAMENT_WEIGHTS = Object.freeze({
  hookStack: 1.0,
  fourMistake: 1.3,
  firstSecond: 1.3,
  hookScore: 0.8,
  originality: 2.2,
  triggers: 0.7,
  visualMatch: 1.0,
  specificStake: 1.7,
} as const);

export interface HookComponent {
  score: number;
  max: number;
  evidence: string;
}

export interface HookCandidateEligibility {
  eligible: boolean;
  /** Guard reason when ineligible; disclosed, never silently dropped. */
  reason?: string;
}

export interface ScoredHookCandidate {
  candidate: HookCandidate;
  /** Batch 7: freshness/quality eligibility decided BEFORE ranking. */
  eligibility: HookCandidateEligibility;
  /** 0–10, sum of disclosed components. */
  total: number;
  components: {
    hookStack: HookComponent;
    fourMistake: HookComponent;
    firstSecond: HookComponent;
    hookScore: HookComponent;
    originality: HookComponent;
    triggers: HookComponent;
    /** Premise/visual match (batch 6): does frame one show the premise? */
    visualMatch: HookComponent;
    /** Specific stake (batch 9): amount / position / named cost vs generic form. */
    specificStake: HookComponent;
  };
  triggers: HookTrigger[];
  stackIssues: BrainIssue[];
  fourMistake: ReturnType<typeof fourMistakeHookDiagnostic>;
  firstSecondIssues: BrainIssue[];
  originality: OriginalityResult;
  /** 19 Dec panel gate: generic list/numbered-harm form read. */
  genericHook: HookOriginalityAssessment;
  /** Plain-language strengths, strongest first. */
  strengths: string[];
  /** Plain-language weaknesses, worst first. */
  weaknesses: string[];
}

export interface HookTournamentResult {
  winner: ScoredHookCandidate;
  /** All candidates, best first (winner is ranked[0]). */
  ranked: ScoredHookCandidate[];
  /** Losers with why they lost to the winner. */
  losers: { scored: ScoredHookCandidate; whyLost: string }[];
  /** Disclosed reasoning for the pick, including any tie-break used. */
  reasoning: string;
  /** Set when fewer than 3 candidates were supplied. */
  warning?: string;
  label: string;
}

const LABEL =
  'Deterministic hook tournament (brain audits + hook score + originality lint) — a craft read, not a retention prediction.';

// Motion verbs for the first-second checklist: the checklist wants a boolean
// "first scene has motion"; candidates only carry a description, so motion
// is inferred from verbs and disclosed as an inference in the evidence.
const MOTION_VERBS =
  /\b(push|zoom|pan|tilt|walk|run|pour|open|close|tear|cut|spin|type|typing|scroll|swipe|lift|drop|shake|wave|point|hand|hands|raise|lower|slide|flip|count|write|draw|stir|chop|fold|unfold|enter|exit|approach|reveal|flash|blink|move|moving|motion|close-up|close up)\b/i;

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

const strField = (v: unknown): string => (typeof v === 'string' ? v : '');

/**
 * Batch 54: coerce a forged/provider candidate into a safe shape.
 * Unsafe or corrupt fields are withheld ('[withheld]') and reported
 * as eligibility problems — the candidate can still be disclosed in
 * `ranked`, but it can never win and its unsafe text never echoes.
 */
function sanitizeCandidate(raw: unknown): { candidate: HookCandidate; problems: string[] } {
  const problems: string[] = [];
  const src = (raw && typeof raw === 'object' && !Array.isArray(raw)
    ? raw : {}) as Record<string, unknown>;
  if (src !== raw) problems.push('candidate is not an object');
  const field = (name: string, max: number, required: boolean): string => {
    // Batch 109: snapshot getter-safely; a throwing getter is a
    // corrupt field, withheld generic, never echoing its error.
    const { value: v, threw } = safeField(src, name);
    if (threw) {
      problems.push(`${name} is missing/corrupt/oversized`);
      return '[withheld]';
    }
    if (v === undefined && !required) return '';
    // Empty channels stay empty (brain audits penalise them; internal
    // stake probes legitimately pass an empty spoken/visual channel).
    // Completeness is an eligibility question in scoreHookCandidate.
    if (typeof v !== 'string' || v.length > max) {
      problems.push(`${name} is missing/corrupt/oversized`);
      return '[withheld]';
    }
    if (unsafeText(v)) {
      problems.push(`${name} carries sensitive/injection/guarantee/clearance/invisible text — withheld`);
      return '[withheld]';
    }
    return v;
  };
  const candidate: HookCandidate = {
    id: field('id', 80, true),
    text: field('text', 300, true),
    family: field('family', 60, true),
    firstSpokenLine: field('firstSpokenLine', 500, true),
    firstVisualDescription: field('firstVisualDescription', 500, true),
  };
  const caption = field('firstCaption', 300, false);
  if (caption) candidate.firstCaption = caption;
  const query = field('premiseVisualQuery', 300, false);
  if (query) candidate.premiseVisualQuery = query;
  const premiseClipRead = safeField(src, 'premiseClip');
  if (premiseClipRead.threw) {
    problems.push('premiseClip is corrupt or carries sensitive/clearance text — clip claim withheld, licence never treated as cleared');
  } else if (premiseClipRead.value !== undefined) {
    const clip = premiseClipRead.value as Record<string, unknown> | null;
    // Batch 109: snapshot clip fields getter-safely, once.
    const clipDescription = safeRead(clip, 'clipDescription');
    const clipMatch = safeRead(clip, 'match');
    const clipLicence = safeRead(clip, 'licence');
    const clipSourceLabel = safeRead(clip, 'sourceLabel');
    if (!clip || typeof clip !== 'object' || Array.isArray(clip)
      || typeof clipDescription !== 'string' || !clipDescription.trim()
      || clipDescription.length > 500 || unsafeText(clipDescription)
      || !['premise', 'partial', 'none'].includes(clipMatch as string)
      || (clipLicence !== undefined
        && (typeof clipLicence !== 'string' || clipLicence.length > 500 || unsafeText(clipLicence)))
      || (clipSourceLabel !== undefined
        && (typeof clipSourceLabel !== 'string' || clipSourceLabel.length > 200 || unsafeText(clipSourceLabel)))) {
      problems.push('premiseClip is corrupt or carries sensitive/clearance text — clip claim withheld, licence never treated as cleared');
    } else {
      candidate.premiseClip = {
        clipDescription,
        match: clipMatch as 'premise' | 'partial' | 'none',
        ...(clipLicence !== undefined ? { licence: clipLicence as string } : {}),
        ...(clipSourceLabel !== undefined ? { sourceLabel: clipSourceLabel as string } : {}),
      };
    }
  }
  return { candidate, problems };
}

function syntheticScene(c: HookCandidate): ReelScene {
  return {
    sceneNumber: 1,
    durationSec: 2.5,
    visualSourceType: 'creator_original',
    visualDescription: c.firstVisualDescription,
    onScreenCaption: (c.firstCaption ?? c.text).trim(),
    voiceoverLine: c.firstSpokenLine.trim(),
    soundCue: '',
    safeZoneNote: '',
  };
}

// ---------------------------------------------------------------------------
// Scoring one candidate as a first-second unit
// ---------------------------------------------------------------------------

/**
 * Premise/visual match 0–1.0 (batch 6). Does frame one SHOW the premise?
 * - premise_clip candidate WITH a sourced premise-matching clip: 1.0 —
 *   the explicit term the family exists for. Other families with a
 *   sourced premise clip: 0.9 after rounding (real visual, family not built on it).
 * - Sourced clip that only partially shows the premise: 0.6 / 0.5 after rounding.
 * - Sourced clip that does not show the premise: 0.1 — a real clip of
 *   the wrong thing is worse than an honest description.
 * - premise_clip with NO sourced clip: 0.2. The family promises a
 *   recognisable premise clip; unsourced, that promise is unkept and
 *   must not be credited as if the clip existed.
 * - No clip, other families: description-based, capped at 0.6 (motion
 *   0.3 + concrete detail 0.2 + premise-word overlap 0.1) so a described
 *   visual can compete but never equal a sourced premise clip.
 * Licence, when supplied, is quoted verbatim; when absent the evidence
 * says not recorded — this component never implies a clip is licensed.
 */
export function scoreVisualMatch(
  candidate: HookCandidate,
  ctx?: { text?: string; spoken?: string; visual?: string; hasMotion?: boolean }
): HookComponent {
  const max = HOOK_TOURNAMENT_WEIGHTS.visualMatch;
  // Batch 54: null-safe on forged candidates; an unsafe clip/licence
  // claim earns no sourced-clip credit and its text is never echoed.
  const { candidate: safe, problems } = sanitizeCandidate(candidate);
  if (problems.length) {
    return {
      score: 0, max,
      evidence: 'Candidate corrupt or carries sensitive/guarantee/clearance text — no visual-match credit, text withheld.',
    };
  }
  const family = safe.family;
  const clip = safe.premiseClip;
  if (clip && clip.clipDescription.trim()) {
    const licenceNote = clip.licence
      ? `licence recorded as ${clip.licence}`
      : 'licence not recorded — do not treat as licensed';
    const sourceNote = clip.sourceLabel ? ` via ${clip.sourceLabel}` : '';
    const base =
      clip.match === 'premise'
        ? family === 'premise_clip'
          ? 1.0
          : 0.85
        : clip.match === 'partial'
          ? family === 'premise_clip'
            ? 0.55
            : 0.45
          : 0.1;
    return {
      score: round1(base),
      max,
      evidence:
        `Sourced clip${sourceNote} "${clip.clipDescription.trim().slice(0, 80)}" ` +
        `${clip.match === 'premise' ? 'shows the premise' : clip.match === 'partial' ? 'partially shows the premise' : 'does not show the premise'} ` +
        `(${licenceNote}).`,
    };
  }
  if (family === 'premise_clip') {
    return {
      score: 0.2,
      max,
      evidence:
        'premise_clip family but no sourced clip attached — the recognisable premise clip is promised, not present, so visual match is barely credited.',
    };
  }
  // Batch 109: ctx snapshot getter-safely; non-string ctx text
  // falls back to the sanitized candidate channels.
  const ctxVisual = safeRead(ctx, 'visual');
  const ctxText = safeRead(ctx, 'text');
  const ctxSpoken = safeRead(ctx, 'spoken');
  const ctxMotion = safeRead(ctx, 'hasMotion');
  const cleanCtx = (v: unknown): v is string =>
    typeof v === 'string' && !unsafeText(v);
  const visual = (cleanCtx(ctxVisual)
    ? ctxVisual : safe.firstVisualDescription ?? '').trim();
  const hasMotion = typeof ctxMotion === 'boolean'
    ? ctxMotion : MOTION_VERBS.test(visual);
  const premiseWords = new Set(
    `${cleanCtx(ctxText) ? ctxText : safe.text ?? ''} ${cleanCtx(ctxSpoken) ? ctxSpoken : safe.firstSpokenLine ?? ''}`
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 3)
  );
  const visualWords = new Set(visual.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean));
  const overlap = [...premiseWords].filter((w) => visualWords.has(w)).length;
  let score = 0;
  const bits: string[] = [];
  if (hasMotion) { score += 0.3; bits.push('motion in frame one'); }
  if (visual.length >= 40) { score += 0.2; bits.push('concrete visual detail'); }
  if (overlap > 0) { score += 0.1; bits.push(`visual names premise word(s) (${overlap} shared)`); }
  return {
    score: round1(Math.min(0.6, score)),
    max,
    evidence:
      bits.length > 0
        ? `Described visual only (no sourced clip): ${bits.join(', ')}; capped below a sourced premise clip.`
        : 'Described visual only (no sourced clip), no motion/concrete premise detail detected.',
  };
}

/**
 * Specific stake 0–1.7 (batch 9, reasoned bet n=small — see header).
 * Does the hook name a concrete stake a stranger can picture, or only
 * a form? Three disclosed markers over title + spoken line:
 *   +0.7 concrete amount/figure (40,000, ₹500, 6% — a list count like
 *        "5 reasons" is NOT an amount and earns nothing here; a marked
 *        [YOUR NUMBER] placeholder earns it too, disclosed as unfilled);
 *   +0.5 position: first-person lived stake ("I kept…") or imperative
 *        aimed at the viewer's habit ("Stop holding…");
 *   +0.5 named cost: lose/idle/zero-yield/cost/waste/drain…
 * A generic numbered promise with none of these scores 0 here however
 * clean its form; a numbered hook naming the stake scores like any
 * other. Markers are specificity signals, not verified claims — a
 * number's truth is the buyer-detail/approval gate's job, and the
 * evidence says so.
 */
const STAKE_AMOUNT =
  /(\d{1,3}(?:,\d{2,3})+|\d+(?:\.\d+)?\s*(?:%|percent|thousand|lakh|lakhs|lac|lacs|crore|crores|rupees?|dollars?)|\d+(?:\.\d+)?(?:k|cr)\b|[₹$£€]\s*[-\u2212]?\d|\[your number)/i;

/**
 * Batch 20A: text a stake-amount read may see. Bracket
 * placeholders are stripped (a bracketed figure "[40,000]" or
 * "{your amount}" earns no concrete-amount credit and cannot
 * bind), except the disclosed marked placeholder "[YOUR NUMBER…]"
 * which keeps its unfilled-placeholder credit. Ambiguous
 * dot-grouping ("40.000" = 40 or 40,000) earns no amount credit
 * either — the scale is unknowable until rewritten in full digits.
 */
function stakeAmountText(text: string): string {
  let cleaned = text.replace(/\[your number[^\]]*\]/gi, ' [your number] ');
  cleaned = stripBracketPlaceholders(
    cleaned.replace(/\[your number\]/gi, '\u0001'),
  ).replace(/\u0001/g, '[your number]');
  for (const token of ambiguousFigureTokens(cleaned)) {
    cleaned = cleaned.split(token).join(' ');
  }
  return cleaned;
}
const STAKE_POSITION =
  /^\s*(stop|never|quit|skip|don'?t|do not)\b|\b(i|we)\s+(kept|lost|paid|spent|wasted|tried|learned|noticed|held|left|put|moved|earned|made|quit|stopped)\b|\bmy\s+\w+\s+(sat|stayed|lost|earned|paid|cost)\b/i;
const STAKE_COST =
  /\b(lose|loses|losing|lost|idle|zero[-\s]?yield|costs?|costing|waste|wasting|drain|draining|leak|leaking|shrinks?|shrinking|eats?|eating|burns?|burning|trapped|stuck)\b/i;
const GENERIC_NUMBERED_FORM =
  /^\s*(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(reasons?|tips?|mistakes?|ways?|things?|habits?|signs?|secrets?)\b/i;

export function scoreSpecificStake(candidate: HookCandidate): HookComponent {
  const max = HOOK_TOURNAMENT_WEIGHTS.specificStake;
  // Batch 54: null-safe; unsafe candidate text earns no stake credit.
  const { candidate: safe, problems } = sanitizeCandidate(candidate);
  if (problems.length) {
    return { score: 0, max, evidence: 'Candidate corrupt or carries sensitive/guarantee/clearance text — no stake credit, text withheld.' };
  }
  const text = `${safe.text ?? ''} ${safe.firstSpokenLine ?? ''}`.trim();
  const amountText = stakeAmountText(text);
  const bits: string[] = [];
  let score = 0;
  if (STAKE_AMOUNT.test(amountText)) {
    score += 0.7;
    bits.push(
      /\[your number/i.test(text)
        ? 'marked [YOUR NUMBER] placeholder (specific once the buyer fills it, unfilled now)'
        : 'concrete amount/figure named (specificity marker, not a verified claim)'
    );
  }
  const hasPosition =
    STAKE_POSITION.test((safe.text ?? '').trim()) ||
    STAKE_POSITION.test((safe.firstSpokenLine ?? '').trim());
  if (hasPosition) {
    score += 0.5;
    bits.push('first-person or imperative position');
  }
  if (STAKE_COST.test(text)) {
    score += 0.5;
    bits.push('named cost/loss');
  }
  const genericForm = GENERIC_NUMBERED_FORM.test((safe.text ?? '').trim());
  // Generic numbered form discount: "N reasons…" is the most-seen shape
  // on the platform (B7 judge hook 4). It is discounted, not banned —
  // a concrete amount cancels the discount, because then the number in
  // the title is a stake, not just a count.
  const formDiscount = genericForm && !STAKE_AMOUNT.test(amountText) ? 0.3 : 0;
  return {
    score: round1(Math.max(0, Math.min(max, score - formDiscount))),
    max,
    evidence:
      bits.length > 0
        ? `Specific stake: ${bits.join(', ')}${formDiscount ? '; generic numbered form discounted (no concrete amount to cancel it)' : genericForm ? ' — numbered form, but the stake is named, not just counted' : ''}.`
        : genericForm
          ? 'Generic numbered form with no concrete amount, position, or named cost — the count is form, not stake (B7 judge: "seen a hundred times").'
          : 'No concrete amount, first-person/imperative position, or named cost detected — stake is abstract.',
  };
}

/**
 * Batch 10: is this candidate a specific-stake candidate for FIELD
 * composition (not scoring)? A concrete amount, or position + named cost
 * (specificStake >= 1.0), counts. A generic numbered promise with only a
 * cost verb ("5 reasons your savings lose", stake 0.2 after the form
 * discount) does not — that is exactly the B9 winner shape this guards.
 */
export function isSpecificStakeCandidate(candidate: HookCandidate): boolean {
  const { candidate: safe, problems } = sanitizeCandidate(candidate);
  if (problems.length) return false;
  const text = `${safe.text ?? ''} ${safe.firstSpokenLine ?? ''}`;
  return (
    STAKE_AMOUNT.test(stakeAmountText(text)) ||
    scoreSpecificStake(candidate).score >= 1.0
  );
}

// Concrete objects a buyer detail can name. Only words actually present
// in the detail are ever used; this list only recognises them.
const STAKE_OBJECTS = [
  'savings', 'account', 'balance', 'cash', 'rent', 'deposit', 'salary',
  'passbook', 'phone', 'laptop', 'car', 'bike', 'fees', 'fee', 'loan',
  'emi', 'bills', 'bill', 'groceries', 'landlord', 'shop', 'business',
  'customers', 'followers', 'subscribers', 'views', 'weight', 'muscle',
  'debt', 'tax', 'income', 'profit', 'revenue', 'marks', 'exam',
];
// Cost phrases/words as the buyer might write them, longest first so a
// verb phrase ("earned nothing") wins over its single-word tail.
const STAKE_COST_PHRASES: readonly RegExp[] = [
  /\b(earned|lost|paid|cost|wasted|spent)\s+(?:almost\s+)?(?:nothing|value|money|more)\b/i,
  /\b(?:sat|sitting|stayed|stays)\s+idle\b/i,
  /\bzero[-\s]?yield\b/i,
  /\b(idle|losing|lost|wasted|wasting|stuck|trapped|drained|draining|leaking|shrinking|raised|rose|hike|expensive|costs?|paid)\b/i,
];
// Batch 20A: sign before/after currency, word scales spaced,
// single-letter k/cr attached, m/b/l attached only with currency.
// Matches are validated in extractBuyerStakeTokens (ambiguous
// grouping, attached unknown suffix, all-zero never bind).
const STAKE_AMOUNT_TOKEN =
  /[-\u2212]?(?:₹|\bRs\.?|\bINR\b|\$|£|€)\s?[-\u2212]?\d[\d,]*(?:\.\d+)?(?:\s?(?:thousand|lakh|lakhs|lac|lacs|crore|crores|million|billion)\b|(?:cr|k|m|b|l)\b)?|[-\u2212]?\d[\d,]*(?:\.\d+)?(?:\s?(?:%|percent|rupees?|dollars?|thousand|lakh|lakhs|lac|lacs|crore|crores|million|billion)\b|(?:cr|k)\b)|[-\u2212]?\d{1,3}(?:,\d{2,3})+(?:\.\d+)?|\b\d{4,}\b/gi;

interface BuyerStakeTokens {
  amount: string | null;
  object: string | null;
  cost: string | null;
}

/**
 * Extracts the amount / object / cost the BUYER actually wrote. Every
 * returned token is a verbatim slice of the detail (lower-cased object /
 * cost only); nothing is inferred, rounded, or extended. A bare 4-digit
 * year is not an amount.
 */
function extractBuyerStakeTokens(detail: string): BuyerStakeTokens {
  // Bracket placeholders stripped first: "{your amount}" /
  // "[40,000 rupees]" can neither bind as the amount nor leak
  // into the injected title or spoken line.
  const d = stripBracketPlaceholders(detail.replace(/\s+/g, ' '));
  let amount: string | null = null;
  let amountMatch: RegExpExecArray | null = null;
  STAKE_AMOUNT_TOKEN.lastIndex = 0;
  let candidate: RegExpExecArray | null;
  while ((candidate = STAKE_AMOUNT_TOKEN.exec(d)) !== null) {
    const raw = candidate[0].trim();
    const token = raw.match(/\d[\d.,]*/)?.[0]?.replace(/[.,]+$/, '') ?? '';
    const bareYear =
      /^\d{4}$/.test(raw) && Number(raw) >= 1900 && Number(raw) <= 2099;
    const numeric = Number(token.replace(/,/g, ''));
    const attachedLetter = /[a-z]/i.test(d[candidate.index + candidate[0].length] ?? '');
    if (
      bareYear ||
      !token ||
      numeric === 0 ||
      isAmbiguousGroupedNumber(token) ||
      !isValidCommaGrouping(token) ||
      attachedLetter ||
      (!/^[-\u2212]/.test(raw) &&
        hasSpacedMinusBefore(d, candidate.index))
    ) {
      continue;
    }
    amountMatch = candidate;
    amount = raw.replace(/\s+/g, ' ');
    break;
  }
  const lower = ` ${d.toLowerCase()} `;
  let object: string | null = null;
  let objectAt = Infinity;
  for (const word of STAKE_OBJECTS) {
    const at = lower.indexOf(` ${word} `) >= 0 ? lower.indexOf(` ${word} `)
      : lower.indexOf(` ${word},`) >= 0 ? lower.indexOf(` ${word},`)
      : lower.indexOf(` ${word}.`);
    if (at >= 0 && at < objectAt) { object = word; objectAt = at; }
  }
  // "₹4,000 rent" shape: the word right after the amount is the object
  // even when it is outside the lexicon (still the buyer's own word).
  if (!object && amountMatch && amount) {
    const after = d.slice((amountMatch.index ?? 0) + amountMatch[0].length).trim();
    const next = after.match(/^([a-z][a-z-]{2,})/i)?.[1]?.toLowerCase();
    const notObject = new Set(['in', 'for', 'and', 'the', 'was', 'were', 'sat', 'stayed', 'earned', 'lost', 'paid', 'rupees', 'dollars', 'percent', 'thousand', 'lakh', 'crore', 'every', 'per', 'a', 'an', 'my', 'our', 'to', 'of', 'on', 'at', 'with', 'from']);
    if (next && !notObject.has(next)) object = next;
  }
  let cost: string | null = null;
  for (const pattern of STAKE_COST_PHRASES) {
    const m = d.match(pattern);
    if (m) { cost = m[0].toLowerCase().replace(/\s+/g, ' '); break; }
  }
  return { amount, object, cost };
}

function capitalise(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * Batch 20A voice honesty: scale shorthand expands at its exact
 * scale before spelling ("40k" -> 40000 -> "forty thousand",
 * never "fortyk" / "forty rupeesk"), and a minus is spoken as
 * "minus", never dropped or left as a bare hyphen. m/b/l expand
 * only with a currency symbol (otherwise metres/litres). The
 * on-frame figure stays the buyer's verbatim shorthand; only the
 * spoken line expands, and disclosures say so.
 */
function expandShorthandForVoice(text: string): string {
  const scaled = text
    .replace(
      /([₹$£€])\s?([-\u2212]?\d+(?:\.\d+)?)(l|m|b)\b/gi,
      (_m, cur: string, num: string, unit: string) => {
        const mult = { l: 1e5, m: 1e6, b: 1e9 }[unit.toLowerCase()] ?? 1;
        return `${cur}${Math.round(Number(num.replace('\u2212', '-')) * mult)}`;
      },
    )
    .replace(
      /([-\u2212]?\d+(?:\.\d+)?)(k|cr)\b/gi,
      (_m, num: string, unit: string) => {
        const mult = unit.toLowerCase() === 'cr' ? 1e7 : 1e3;
        return String(Math.round(Number(num.replace('\u2212', '-')) * mult));
      },
    );
  return scaled;
}

function spellForVoice(text: string): string {
  return spellFiguresForVoice(expandShorthandForVoice(text))
    .replace(/([₹$£€])\s*[-\u2212]\s*(?=[a-z])/gi, '$1 minus ')
    .replace(/(^|\s)[-\u2212]\s*(?=[a-z])/g, '$1minus ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Disclosure fragments for placeholder/ambiguous/shorthand reads. */
export function figureHonestyNotes(detail: string): string {
  // Batch 63: notes quote figure tokens from the detail, so an
  // unsafe detail is withheld whole rather than quoted in part.
  if (typeof detail !== 'string' || unsafeText(detail)) {
    return 'Buyer detail carried sensitive, claim, injection or invisible text and was withheld; no figure from it was bound or shown.';
  }
  const notes: string[] = [];
  if (hasBracketPlaceholder(detail)) {
    notes.push(
      'Bracket placeholder text was stripped before parsing and never bound or shown; only buyer words outside the brackets were used.',
    );
  }
  const ambiguous = ambiguousFigureTokens(detail);
  if (ambiguous.length) {
    notes.push(
      `Ambiguous figure(s) (${ambiguous.join(', ')}) did not bind: dot-grouping could mean two scales 1000x apart, so they must be rewritten in full digits (for example 40,000 or 40).`,
    );
  }
  const shorthand = parseBuyerFigures(detail).filter((f) =>
    /(?:\d(?:k|cr)\b|\d\s?(?:lakh|lakhs|lac|lacs|crore|crores|thousand|million|billion)\b|[₹$£€]\s?[-\u2212]?\d+(?:\.\d+)?(?:l|m|b)\b)/i.test(
      f.display,
    ),
  );
  for (const f of shorthand) {
    notes.push(
      `Scale shorthand "${f.display}" binds at its exact scale (${f.value.toLocaleString('en-IN')}); full digits are clearer and the spoken line expands it exactly.`,
    );
  }
  return notes.join(' ');
}

export interface EnsureSpecificStakeResult {
  candidates: HookCandidate[];
  /** Candidates injected by this call (empty when the field already had stake). */
  injected: HookCandidate[];
  /** Disclosed reasoning, for the run record. */
  note: string;
}

/**
 * Batch 10 deterministic field repair: when fewer than `minStakeCandidates`
 * (default 2) candidates in the field carry a specific stake, inject
 * candidate(s) built only from the buyer detail's own amount / object /
 * cost tokens, each title within `maxTitleChars` (default 28). When
 * `pointCount` is set (rapid list), injected titles keep the numbered
 * promise inside the cap, so a winning injected hook cannot break the
 * format's numbered-promise lint; if no honest numbered title fits the
 * cap, nothing is injected rather than shipping an off-format title.
 *
 * Honesty bounds: no buyer detail, or a detail with no extractable
 * amount/object/cost, injects nothing (a placeholder is the prompt's
 * job, not a fabricated stake). Framing words are limited to the
 * numbered promise ("5 reasons"), "my", and "in"; every content token
 * is the buyer's. The spoken line is the buyer's own clause with
 * figures spelled out, windowed to <=9 words around the figure.
 * Injected candidates still face tournament eligibility (freshness,
 * quality, title cap) — this only guarantees they are IN the field.
 */
export function ensureSpecificStakeHookCandidates(
  candidates: HookCandidate[],
  options: {
    buyerDetail?: string;
    maxTitleChars?: number;
    pointCount?: number;
    minStakeCandidates?: number;
    /**
     * Batch 16A: when a niche is supplied, deterministic niche
     * stake-hook generation (generateStakeHookCandidates) runs first
     * so injected candidates bind scene 1 without hook-card fallback
     * across all 8 niches, not only finance-shaped amount/object/cost.
     * Without a niche the batch-10 behaviour is unchanged.
     */
    niche?: string | null;
    topic?: string | null;
  } = {}
): EnsureSpecificStakeResult {
  // Batch 109: snapshot options/elements getter-safely.
  options = {
    buyerDetail: safeRead(options, 'buyerDetail') as string | undefined,
    maxTitleChars: safeRead(options, 'maxTitleChars') as number | undefined,
    pointCount: safeRead(options, 'pointCount') as number | undefined,
    minStakeCandidates: safeRead(options, 'minStakeCandidates') as number | undefined,
    niche: safeRead(options, 'niche') as string | null | undefined,
    topic: safeRead(options, 'topic') as string | null | undefined,
  };
  const field = Array.isArray(candidates)
    ? candidates.map((_, i) => safeRead(candidates, String(i)) as HookCandidate)
    : [];
  const minStake = Math.max(1, options.minStakeCandidates ?? 2);
  const cap = Math.max(8, options.maxTitleChars ?? 28);
  // 21 Dec 2026 panel root cause: the generic script hook
  // ("5 ways 40k savings trap you") counted as a specific-stake
  // candidate because it carries a figure, so the field read as
  // already-stakeful and nothing was injected — then the tournament
  // eliminated the generic hook, the one specific candidate was
  // over the title cap, and the pipeline kept the generic script
  // hook. A generic-eliminated candidate can never satisfy the
  // field: only NON-generic stake candidates count here.
  const stakeCount = field.filter((c) => {
    if (!isSpecificStakeCandidate(c)) return false;
    const text = safeRead(c, 'text');
    return !assessHookOriginality({
      hook: typeof text === 'string' ? text : '',
      buyerDetail: typeof options.buyerDetail === 'string'
        ? options.buyerDetail : undefined,
    }).generic;
  }).length;
  if (stakeCount >= minStake) {
    return {
      candidates: field,
      injected: [],
      note: `Hook field already carries ${stakeCount} specific-stake candidate(s); no injection.`,
    };
  }
  const rawDetail = typeof options.buyerDetail === 'string'
    ? options.buyerDetail.trim() : '';
  // Batch 63: an unsafe buyer detail injects nothing — its tokens
  // must not ride into injected candidates or the disclosed note.
  if (rawDetail && unsafeText(rawDetail)) {
    return {
      candidates: field,
      injected: [],
      note: `Hook field has ${stakeCount} specific-stake candidate(s); the buyer detail carried sensitive, claim, injection or invisible text and was withheld, so nothing was injected (a stake is never invented).`,
    };
  }
  const detail = stripBracketPlaceholders(rawDetail);
  const honestyNotes = figureHonestyNotes(rawDetail);
  if (!detail) {
    return {
      candidates: field,
      injected: [],
      note:
        `Hook field has ${stakeCount} specific-stake candidate(s) but ${rawDetail ? 'the buyer detail was only placeholder text' : 'no buyer detail was supplied'}; nothing injected (a stake is never invented).` +
        (honestyNotes ? ` ${honestyNotes}` : ''),
    };
  }
  let generationNote = '';
  if (options.niche || options.topic) {
    const generated = generateStakeHookCandidates({
      niche: options.niche,
      topic: options.topic,
      buyerDetail: rawDetail,
      maxTitleChars: cap,
      pointCount: options.pointCount,
      maxCandidates: minStake - stakeCount,
    });
    if (generated.binding === 'bound' && generated.candidates.length > 0) {
      const existing = new Set(field.map((c) => { const t = safeRead(c, 'text'); return typeof t === 'string' ? t.trim().toLowerCase() : ''; }));
      const injected = generated.candidates.filter(
        (c) => !existing.has(c.text.trim().toLowerCase()),
      );
      if (injected.length > 0) {
        return {
          candidates: [...field, ...injected],
          injected,
          note:
            `Hook field had ${stakeCount} specific-stake candidate(s) (< ${minStake}); ` +
            generated.disclosure +
            ' Injected candidates still face freshness/quality/title-cap eligibility in the tournament.',
        };
      }
    }
    // Non-binding generation is disclosed, then the batch-10
    // amount/object/cost path still gets its chance below.
    generationNote = generated.disclosure + ' ';
  }
  const { amount, object, cost } = extractBuyerStakeTokens(detail);
  if (!amount && !(object && cost)) {
    return {
      candidates: field,
      injected: [],
      note:
        generationNote +
        `Hook field has ${stakeCount} specific-stake candidate(s); buyer detail carries no extractable amount or object+cost, so nothing was injected rather than inventing a stake.` +
        (honestyNotes && !generationNote ? ` ${honestyNotes}` : ''),
    };
  }
  const n = options.pointCount;
  // Cost variants are still only the buyer's words: the full phrase and
  // the phrase without a hedge ("earned almost nothing" -> "earned
  // nothing") so an honest title can fit the cap.
  const costVariants = cost
    ? [...new Set([cost.replace(/\balmost\s+/, ''), cost])]
    : [];
  const titles: string[] = [];
  const push = (t: string | null | undefined) => {
    if (!t) return;
    const title = t.replace(/\s+/g, ' ').trim();
    if (title.length <= cap && title.split(' ').length <= 9 && !titles.includes(title)) {
      titles.push(title);
    }
  };
  if (n) {
    // Numbered promise + stake inside the cap, shortest honest shapes
    // first. "reasons" before "ways" (format framing), amount before
    // object (the amount is the sharpest stake). 20 Dec: these are
    // only usable if they pass the generic gate (specific mechanism
    // + buyer-traced stake in the hook) — numbered+stake alone is
    // generic-eliminated, so non-numbered stake shapes follow as the
    // honest fallback instead of injecting doomed candidates.
    for (const c of costVariants) {
      if (amount) push(`${n} reasons ${amount} ${c}`);
      if (object) push(`${n} reasons my ${object} ${c}`);
      if (amount) push(`${n} ways ${amount} ${c}`);
      if (object) push(`${n} ways my ${object} ${c}`);
    }
    if (amount && object) push(`${n} reasons ${amount} in ${object}`);
    if (amount && object) push(`${n} reasons my ${amount} ${object}`);
    if (amount && !object) push(`${n} reasons ${amount} up close`);
  }
  {
    // Amount-led shapes first: an object-only title can read as no
    // specific stake, the buyer's amount is the sharpest stake.
    if (cost === 'paid' && amount && object) push(`${amount} for ${object}`);
    for (const c of costVariants) {
      if (amount) push(`${amount} ${c}`);
    }
    if (amount && object) push(`${amount} in my ${object}`);
    if (amount && object && costVariants[0]) push(`${amount} ${object}, ${costVariants[0]}`);
    if (amount && !object && !cost) push(`My ${amount}, up close`);
    for (const c of costVariants) {
      if (object) push(`My ${object} ${c}`);
    }
    if (object && costVariants[0]) push(`${capitalise(object)} ${costVariants[0]}`);
  }
  const existing = new Set(field.map((c) => { const t = safeRead(c, 'text'); return typeof t === 'string' ? t.trim().toLowerCase() : ''; }));
  const usable = titles.filter(
    (t) =>
      !existing.has(t.toLowerCase()) &&
      !assessHookOriginality({ hook: t, buyerDetail: detail }).generic,
  );
  if (usable.length === 0) {
    return {
      candidates: field,
      injected: [],
      note: generationNote + `Hook field has ${stakeCount} specific-stake candidate(s); no honest buyer-detail stake title fits ${cap} chars${n ? ' with the numbered promise' : ''}, so nothing was injected.`,
    };
  }
  // Spoken line: buyer's own clause, figures spelled, <=9 words windowed
  // around the spelled figure so the stake is spoken, not just titled.
  // Ambiguous grouping tokens are removed from the spoken clause
  // too: "40.000" must not be voiced at a guessed scale.
  let clauseDetail = detail;
  for (const token of ambiguousFigureTokens(detail)) {
    clauseDetail = clauseDetail.split(token).join(' ');
  }
  const clauseWords = spellForVoice(buyerDetailClause(clauseDetail))
    .replace(/[.!?]+$/, '')
    .split(/\s+/)
    .filter(Boolean);
  let spokenWords = clauseWords.slice(0, 9);
  if (clauseWords.length > 9) {
    const figAt = clauseWords.findIndex((w) =>
      /^(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|lakh|crore|rupees|dollars|percent)$/i.test(w.replace(/[^a-z]/gi, ''))
    );
    const start = figAt > 8 ? Math.max(0, Math.min(figAt - 2, clauseWords.length - 9)) : 0;
    spokenWords = clauseWords.slice(start, start + 9);
  }
  const spoken = spokenWords.length
    ? `${capitalise(spokenWords.join(' ').replace(/^[,;:]+\s*/, ''))}.`
    : 'This is my real number.';
  const needed = minStake - stakeCount;
  const families = ['call_out', 'mistake'];
  const injected: HookCandidate[] = usable.slice(0, needed).map((title, i) => ({
    id: `stake-from-buyer-detail-${i + 1}`,
    text: title,
    family: families[i % families.length],
    firstSpokenLine: spoken,
    firstVisualDescription: object
      ? `Hand points at the ${object} in close-up, camera pushes in on the figure.`
      : 'Hand points at the figure on screen in close-up, camera pushes in.',
    premiseVisualQuery: [object, cost].filter(Boolean).join(' ') || undefined,
  }));
  const tokens = [
    amount ? `amount "${amount}"` : null,
    object ? `object "${object}"` : null,
    cost ? `cost "${cost}"` : null,
  ].filter(Boolean).join(', ');
  return {
    candidates: [...field, ...injected],
    injected,
    note:
      `Hook field had ${stakeCount} specific-stake candidate(s) (< ${minStake}); injected ${injected.length} deterministic stake candidate(s) ` +
      `derived only from the buyer detail (${tokens}): ${injected.map((c) => `"${c.text}"`).join(', ')}. ` +
      'No amount, object, or cost was invented; injected candidates still face freshness/quality/title-cap eligibility in the tournament.' +
      (n && injected.some((c) => !GENERIC_NUMBERED_FORM.test(c.text))
        ? ' Numbered promise dropped for injected title(s): a numbered hook carrying only the stake is generic-eliminated (20 Dec gate — specific mechanism + buyer-traced stake required in the hook), so a non-numbered specific stake title was injected instead of a doomed numbered one.'
        : '') +
      (honestyNotes && !generationNote ? ` ${honestyNotes}` : ''),
  };
}

export interface StakeTitleCapShortening {
  candidateId: string;
  original: string;
  shortened: string;
  droppedWords: string[];
}

export interface StakeTitleCapResult {
  candidates: HookCandidate[];
  shortenings: StakeTitleCapShortening[];
  /** Disclosed reasoning for the run record ('' when nothing changed). */
  note: string;
}

/**
 * Batch 13A — shorten-with-stake before eligibility. Live stake
 * candidates at 29–31 chars were disqualified by the 28-char title
 * cap on mechanics alone and a weaker generic hook won. Now an
 * over-cap SPECIFIC-STAKE candidate is deterministically shortened
 * (filler dropped, stake figure + numbered promise preserved verbatim)
 * before the eligibility guard runs; it is disqualified only if still
 * over cap after shortening. The cap is unchanged and no gate is
 * weakened:
 * - non-stake over-cap candidates are NOT shortened into eligibility —
 *   they face the cap exactly as before (disqualified, disclosed);
 * - a candidate whose figure is not the buyer detail's figure
 *   verbatim or at exact scale (40k = 40,000) is not shortened
 *   either (shortening must never launder a figure the buyer did
 *   not supply);
 * - the shortened text replaces the candidate text (and a firstCaption
 *   that merely repeated it) so scoring, the winner swap, and the
 *   on-screen title all carry the in-cap text — disclosed in `note`.
 */
export function applyStakeTitleCapShortening(
  candidates: HookCandidate[],
  options: { maxTitleChars?: number; buyerDetail?: string } = {}
): StakeTitleCapResult {
  // Batch 109: snapshot options/elements/fields getter-safely.
  options = {
    maxTitleChars: safeRead(options, 'maxTitleChars') as number | undefined,
    buyerDetail: safeRead(options, 'buyerDetail') as string | undefined,
  };
  const cap = options.maxTitleChars ?? HOOK_TITLE_MAX_CHARS;
  // Batch 63: unsafe detail/candidate text is never quoted in the
  // shortening note and never shortened into eligibility.
  const buyerAmount = typeof options.buyerDetail === 'string'
    && options.buyerDetail && !unsafeText(options.buyerDetail)
    ? extractBuyerStakeTokens(options.buyerDetail).amount
    : null;
  const shortenings: StakeTitleCapShortening[] = [];
  const skipped: string[] = [];
  const list = Array.isArray(candidates) ? candidates : [];
  const out = list.map((_, index) => {
    const candidate = safeRead(list, String(index)) as HookCandidate;
    const rawText = safeRead(candidate, 'text');
    const text = (typeof rawText === 'string' ? rawText : '')
      .replace(/\s+/g, ' ').trim();
    if (!text || hookTitleDisplayLength(text) <= cap) return candidate;
    const rawId = safeRead(candidate, 'id');
    if (unsafeText(text) || unsafeText(typeof rawId === 'string' ? rawId : '')) {
      skipped.push('an over-cap candidate carrying sensitive/claim text (withheld, not quoted)');
      return candidate;
    }
    if (!isSpecificStakeCandidate(candidate)) return candidate;
    // Figure-bearing candidate + buyer detail: only the buyer's own
    // figure earns the rewrite — verbatim, or at its exact scale
    // (21 Dec 2026 panel: "Why 40k is losing value daily" at 29
    // chars was refused shortening because "40k" is not the buyer
    // detail's "40,000 rupees" verbatim, though 40k IS 40,000 at
    // exact scale — the same normalisation the generic gate's
    // buyer-traced stake already applies. A different value, or a
    // guessed scale, still earns nothing.)
    const figureBearing = STAKE_AMOUNT.test(stakeAmountText(text));
    const figureValues = (s: string): number[] =>
      [...s.matchAll(/(\d[\d,]*(?:\.\d+)?)\s*(thousand|lakh|lakhs|lac|lacs|crore|crores|million|billion|k|cr)?\b/gi)]
        .map((m) => {
          const scale = (m[2] ?? '').toLowerCase();
          const mult = scale === 'k' || scale === 'thousand' ? 1e3
            : scale.startsWith('lakh') || scale.startsWith('lac') ? 1e5
            : scale.startsWith('crore') || scale === 'cr' ? 1e7
            : scale === 'million' ? 1e6
            : scale === 'billion' ? 1e9
            : 1;
          return Number(m[1].replace(/,/g, '')) * mult;
        })
        .filter((v) => Number.isFinite(v) && v > 0);
    const buyerValues = buyerAmount ? figureValues(buyerAmount) : [];
    const figureIsBuyers = !buyerAmount
      || text.includes(buyerAmount)
      || figureValues(text).some((v) =>
        buyerValues.some((b) => Math.abs(v - b) <= 1e-9 * Math.max(1, b)));
    if (buyerAmount && figureBearing && !figureIsBuyers) {
      skipped.push(
        `"${text}" (figure is not the buyer detail's "${buyerAmount}" verbatim or at exact scale)`
      );
      return candidate;
    }
    const shortened = shortenHookTitleWithStake(text, cap);
    if (!shortened.fits || !shortened.changed) {
      skipped.push(
        `"${text}" (still ${shortened.text.length} chars after shorten-with-stake; cap ${cap} stands)`
      );
      return candidate;
    }
    // Belt and braces: every figure token of the original (bar the
    // leading list count) must survive verbatim, and a numbered
    // promise must still be a numbered promise.
    const figures = text
      .replace(/^\s*(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(?:reasons?|tips?|mistakes?|ways?|things?|habits?|signs?|secrets?)\b/i, '')
      .match(new RegExp(STAKE_AMOUNT_TOKEN.source, 'gi')) ?? [];
    const promiseKept =
      !GENERIC_NUMBERED_FORM.test(text) || GENERIC_NUMBERED_FORM.test(shortened.text);
    if (!promiseKept || figures.some((f) => !shortened.text.includes(f.trim()))) {
      skipped.push(`"${text}" (shortening would not preserve stake/promise verbatim)`);
      return candidate;
    }
    // Batch 109: spreading a getter candidate can throw echoing;
    // a corrupt candidate is returned unshortened, generic skip.
    let spread: HookCandidate;
    try {
      spread = { ...candidate };
    } catch {
      skipped.push('an over-cap candidate carrying sensitive/claim text (withheld, not quoted)');
      return candidate;
    }
    const rawCaption = safeRead(candidate, 'firstCaption');
    shortenings.push({
      candidateId: typeof rawId === 'string' ? rawId : '',
      original: text,
      shortened: shortened.text,
      droppedWords: shortened.droppedWords,
    });
    return {
      ...spread,
      text: shortened.text,
      ...(typeof rawCaption === 'string' && rawCaption.trim() === text
        ? { firstCaption: shortened.text }
        : {}),
    };
  });
  const parts: string[] = [];
  if (shortenings.length > 0) {
    parts.push(
      `Hook title cap shorten-with-stake (cap ${cap} unchanged, applied before eligibility): ` +
        shortenings
          .map(
            (s) =>
              `"${s.original}" (${s.original.length} chars) -> "${s.shortened}" (${s.shortened.length} chars; dropped ${s.droppedWords.join(', ') || 'nothing'}; stake figure and numbered promise preserved verbatim)`
          )
          .join('; ') +
        '. Shortened candidates still face freshness/quality/title-cap eligibility.'
    );
  }
  if (skipped.length > 0) {
    parts.push(
      `Hook title cap: specific-stake candidate(s) not shortened and still subject to disqualification: ${skipped.join('; ')}.`
    );
  }
  return { candidates: out, shortenings, note: parts.join(' ') };
}

/**
 * 21 Dec 2026 panel: when the tournament cannot crown a winner
 * (every candidate ineligible) the pipeline kept the script hook —
 * which was the generic numbered hook the tournament had just
 * eliminated. Generation must never EMIT that hook. This picks the
 * best non-generic candidate already in the field (in-cap first,
 * then specific-stake), or null when the field holds none — the
 * caller then ships a disclosed placeholder / needs-buyer-input
 * hook, never the generic template and never an invented figure.
 */
export function pickNonGenericHookFallback(
  candidates: HookCandidate[],
  options: { buyerDetail?: string; maxTitleChars?: number } = {},
): HookCandidate | null {
  const cap = options.maxTitleChars ?? HOOK_TITLE_MAX_CHARS;
  const list = Array.isArray(candidates) ? candidates : [];
  const usable = list
    .map((_, i) => safeRead(list, String(i)) as HookCandidate)
    .filter((c) => {
      const text = safeRead(c, 'text');
      if (typeof text !== 'string' || !text.trim() || unsafeText(text)) return false;
      return !assessHookOriginality({
        hook: text,
        buyerDetail: typeof options.buyerDetail === 'string'
          ? options.buyerDetail : undefined,
      }).generic;
    });
  if (usable.length === 0) return null;
  const rank = (c: HookCandidate): number => {
    const text = String(safeRead(c, 'text') ?? '');
    return (hookTitleDisplayLength(text) <= cap ? 2 : 0)
      + (isSpecificStakeCandidate(c) ? 1 : 0);
  };
  return usable.reduce((best, c) => (rank(c) > rank(best) ? c : best), usable[0]);
}

/**
 * The hook generation may emit when no tournament winner exists:
 * a non-generic script hook stays; a generic one is replaced by
 * the best non-generic field candidate, or by a disclosed
 * placeholder when the field holds none (needs buyer input —
 * never an invented mechanism/figure, never the generic template).
 */
export function resolveEmittedHook(input: {
  scriptHook: string;
  candidates: HookCandidate[];
  buyerDetail?: string;
  maxTitleChars?: number;
}): { hook: string; replaced: boolean; note: string } {
  const scriptHook = typeof input?.scriptHook === 'string' ? input.scriptHook.trim() : '';
  const generic = assessHookOriginality({
    hook: scriptHook,
    buyerDetail: typeof input?.buyerDetail === 'string' ? input.buyerDetail : undefined,
  }).generic;
  if (scriptHook && !generic) {
    return { hook: scriptHook, replaced: false, note: '' };
  }
  const fallback = pickNonGenericHookFallback(input?.candidates ?? [], {
    buyerDetail: input?.buyerDetail,
    maxTitleChars: input?.maxTitleChars,
  });
  if (fallback) {
    return {
      hook: fallback.text,
      replaced: true,
      note: `Generic script hook "${scriptHook}" was eliminated and not emitted; non-generic field candidate "${fallback.text}" ships instead (disclosed deterministic fallback, no mechanism or figure invented).`,
    };
  }
  return {
    hook: '[YOUR NUMBER]',
    replaced: true,
    note: `Generic script hook "${scriptHook}" was eliminated and not emitted; no non-generic candidate exists in the field, so a disclosed placeholder hook ships — buyer detail is needed for a specific hook, nothing was invented. Approval stays gated.`,
  };
}

export function scoreHookCandidate(
  candidate: HookCandidate,
  eligibility: HookCandidateEligibility = { eligible: true },
  context: { buyerDetail?: string; suppliedDetails?: string[] } = {}
): ScoredHookCandidate {
  // Batch 54: intrinsic eligibility — sensitive/guarantee/clearance/
  // corrupt candidates are ineligible however the caller voted, and a
  // forged eligibility object never reads as eligible.
  const { candidate: safe, problems } = sanitizeCandidate(candidate);
  for (const name of ['id', 'text', 'family', 'firstSpokenLine', 'firstVisualDescription'] as const) {
    if (!safe[name].trim()) problems.push(`${name} is empty — incomplete first-second unit`);
  }
  // Batch 109: snapshot the caller eligibility getter-safely.
  const callerEligible = safeRead(eligibility, 'eligible') === true;
  const rawCallerReason = safeRead(eligibility, 'reason');
  const callerReason = typeof rawCallerReason === 'string'
    && !unsafeText(rawCallerReason) ? rawCallerReason : undefined;
  // 19 Dec panel gate, tightened 20 Dec: a generic list/numbered-
  // harm hook is eliminated BEFORE ranking even with stance words,
  // a buyer-traced figure, or a mechanism word — each alone was the
  // loophole ("5 reasons 40,000 rupees rot", "5 ways 30 squats go
  // wrong"). Only BOTH a specific mechanism (named process + causal
  // verb) AND a buyer-traced stake, in the hook title itself, carry
  // the numbered form. It can never be the tournament winner
  // otherwise, however well-formed. Scores below are still computed
  // for disclosed comparison; eligibility is what bars selection.
  const genericHook = assessHookOriginality({
    hook: safe.text,
    spoken: safe.firstSpokenLine,
    buyerDetail: typeof context?.buyerDetail === 'string' ? context.buyerDetail : undefined,
    suppliedDetails: Array.isArray(context?.suppliedDetails)
      ? context.suppliedDetails : undefined,
  });
  const mergedEligibility: HookCandidateEligibility = problems.length
    ? { eligible: false, reason: `Disqualified before ranking: ${problems.join('; ')}.` }
    : genericHook.generic
      ? {
          eligible: false,
          // Keep the caller guard's reason too (e.g. title cap) —
          // generic elimination must not hide a second disqualifier.
          reason:
            `Generic hook eliminated before ranking: ${genericHook.evidence}` +
            (!callerEligible && callerReason
              ? ` Also disqualified: ${callerReason}`
              : ''),
        }
      : callerEligible
        ? { eligible: true }
        : { eligible: false, reason: callerReason ?? 'ineligible (caller guard)' };
  const text = (safe.text ?? '').trim();
  const spoken = (safe.firstSpokenLine ?? '').trim();
  const visual = (safe.firstVisualDescription ?? '').trim();
  const caption = (safe.firstCaption ?? '').trim();

  // Hook stack 0–1.0 (batch 9 trim): three channels present, none merely repeating another.
  const stackIssues = auditHookStack({
    spokenLine: spoken,
    titleText: text,
    firstCaption: caption,
    firstVisualDescription: visual,
  });
  const stackPenalty = stackIssues.reduce(
    (sum, i) => sum + (i.severity === 'fail' ? 0.8 : 0.4),
    0
  );
  const hookStack: HookComponent = {
    score: round1(Math.max(0, HOOK_TOURNAMENT_WEIGHTS.hookStack - stackPenalty)),
    max: HOOK_TOURNAMENT_WEIGHTS.hookStack,
    evidence:
      stackIssues.length === 0
        ? 'Spoken line, title text, and first visual all present and non-redundant.'
        : stackIssues.map((i) => i.message).join(' '),
  };

  // Four-mistake diagnostic 0–1.3 (batch 9 trim from 1.7 to fund
  // specificStake): max/4 per pass (spoken + title
  // combined for irrelevance/disinterest, per brainRules).
  const fourMistake = fourMistakeHookDiagnostic(spoken, text);
  const passes = Object.values(fourMistake).filter((r) => r.pass).length;
  const fourMistakeComp: HookComponent = {
    score: round1(passes * (HOOK_TOURNAMENT_WEIGHTS.fourMistake / 4)),
    max: HOOK_TOURNAMENT_WEIGHTS.fourMistake,
    evidence: (Object.entries(fourMistake) as [string, { pass: boolean; note: string }][])
      .map(([k, r]) => `${k}: ${r.pass ? 'pass' : 'FAIL'} (${r.note})`)
      .join(' '),
  };

  // First second 0–1.3 (batch 9 trim from 1.6 to fund specificStake).
  const hasMotion = MOTION_VERBS.test(visual);
  const firstSecondIssues = firstSecondChecklist({
    firstSpokenLine: spoken,
    titleAtZero: text.length > 0,
    firstSceneHasMotion: hasMotion,
  });
  const firstSecond: HookComponent = {
    score: round1(
      Math.max(0, HOOK_TOURNAMENT_WEIGHTS.firstSecond - firstSecondIssues.length * 0.44)
    ),
    max: HOOK_TOURNAMENT_WEIGHTS.firstSecond,
    evidence:
      firstSecondIssues.length === 0
        ? `No greeting, title at frame one, motion inferred from visual description ("${visual.slice(0, 60)}").`
        : `${firstSecondIssues.map((i) => i.message).join(' ')} (Motion inferred from description verbs: ${hasMotion ? 'yes' : 'no'}.)`,
  };

  // Existing hook score 0–0.8 (batch 9 trim from 1.2) (computeHookScore 0–10 scaled), synthetic scene.
  const hs = computeHookScore({ hook: text, scenes: [syntheticScene(safe)] });
  const hookScoreComp: HookComponent = {
    score: round1(hs.score * (HOOK_TOURNAMENT_WEIGHTS.hookScore / 10)),
    max: HOOK_TOURNAMENT_WEIGHTS.hookScore,
    evidence: `computeHookScore ${hs.score}/10 on a synthetic 2.5s opening scene (${hs.reasons
      .map((r) => `${r.label} ${r.points}/${r.maxPoints}`)
      .join(', ')}).`,
  };

  // Originality 0–2.2 (lintOriginality 0–10 scaled) over title + spoken
  // line. Still the heaviest single component — form audits alone let a
  // well-formed generic hook ("7 reasons…") beat a specific one — but
  // batch 6 trims it from 3.0: at 3.0 a specific-but-confusing hook could
  // outscore a clear one, and clarity is the scarcer quality at 3/10.
  const originality = lintOriginality({
    title: text, hook: spoken, lines: [],
    buyerDetail: typeof context?.buyerDetail === 'string' ? context.buyerDetail : undefined,
    suppliedDetails: Array.isArray(context?.suppliedDetails)
      ? context.suppliedDetails : undefined,
  });
  const originalityComp: HookComponent = {
    score: round1(originality.score * (HOOK_TOURNAMENT_WEIGHTS.originality / 10)),
    max: HOOK_TOURNAMENT_WEIGHTS.originality,
    evidence: `Originality lint ${originality.score}/10 (stock ${originality.components.stockPhrases.score}/2.5, specificity ${originality.components.specificity.score}/3, stance ${originality.components.stance.score}/2.5, generic ${originality.components.genericClaims.score}/2).`,
  };

  // Trigger stack 0–0.7 (batch 9 trim from 1.0): strongest hooks stack
  // two (creativeEngine priors). Trimmed because "your + lose" stacking
  // was exactly how the generic B7 hook outscored specific-stake hooks.
  const triggers = hookTriggers(`${text} ${spoken}`);
  const triggersComp: HookComponent = {
    score:
      triggers.length >= 2
        ? HOOK_TOURNAMENT_WEIGHTS.triggers
        : triggers.length === 1
          ? round1(HOOK_TOURNAMENT_WEIGHTS.triggers / 2)
          : 0,
    max: HOOK_TOURNAMENT_WEIGHTS.triggers,
    evidence:
      triggers.length === 0
        ? 'No hook triggers detected (curiosity / interrupt / self-relevance / loss).'
        : `Triggers: ${triggers.join(' + ')}${triggers.length < 2 ? ' — strongest hooks stack two.' : ''}.`,
  };

  const visualMatch = scoreVisualMatch(candidate, { text, spoken, visual, hasMotion });
  const specificStake = scoreSpecificStake(candidate);

  const components = {
    hookStack,
    fourMistake: fourMistakeComp,
    firstSecond,
    hookScore: hookScoreComp,
    originality: originalityComp,
    triggers: triggersComp,
    visualMatch,
    specificStake,
  };
  const total = round1(
    Math.max(
      0,
      Math.min(
        10,
        Object.values(components).reduce((sum, c) => sum + c.score, 0)
      )
    )
  );

  const strengths: string[] = [];
  const weaknesses: string[] = [];
  const ratio = (c: HookComponent) => (c.max > 0 ? c.score / c.max : 0);
  const named: [string, HookComponent][] = [
    ['hook stack', hookStack],
    ['four-mistake check', fourMistakeComp],
    ['first second', firstSecond],
    ['first-3s hook score', hookScoreComp],
    ['originality', originalityComp],
    ['trigger stack', triggersComp],
    ['premise/visual match', visualMatch],
    ['specific stake', specificStake],
  ];
  for (const [name, comp] of [...named].sort((a, b) => ratio(b[1]) - ratio(a[1]))) {
    if (ratio(comp) >= 0.85) strengths.push(`${name} ${comp.score}/${comp.max}`);
  }
  for (const [name, comp] of [...named].sort((a, b) => ratio(a[1]) - ratio(b[1]))) {
    if (ratio(comp) <= 0.5) weaknesses.push(`${name} ${comp.score}/${comp.max}`);
  }
  for (const flag of originality.flags) {
    if (flag.code === 'stock_phrase') weaknesses.push(`stock phrase in ${flag.where}`);
  }
  if (genericHook.generic) {
    weaknesses.push('generic hook form — eliminated before ranking (stance/figure/mechanism alone do not rescue; needs specific mechanism + buyer-traced stake in the hook)');
  }

  return {
    candidate: safe,
    eligibility: mergedEligibility,
    total,
    components,
    triggers,
    stackIssues,
    fourMistake,
    firstSecondIssues,
    originality,
    genericHook,
    strengths,
    weaknesses: [...new Set(weaknesses)],
  };
}

// ---------------------------------------------------------------------------
// Tournament
// ---------------------------------------------------------------------------

/**
 * Deterministic ranking: total desc, then first-second clarity
 * (firstSecond + fourMistake) desc, then premise/visual match desc, then
 * originality desc, then fewer stock-phrase hits, then shorter spoken
 * line (lands faster), then candidate id lexicographically, then input
 * order. Batch 6 puts clarity/visual ahead of originality on ties for
 * the same reason as the reweighting. Returns the comparator result
 * plus which rung decided, for disclosed reasoning.
 */
function compareScored(
  a: { scored: ScoredHookCandidate; index: number },
  b: { scored: ScoredHookCandidate; index: number }
): { order: number; decidedBy: string } {
  const sa = a.scored;
  const sb = b.scored;
  if (sa.total !== sb.total) return { order: sb.total - sa.total, decidedBy: 'total score' };
  const clarityA = sa.components.firstSecond.score + sa.components.fourMistake.score;
  const clarityB = sb.components.firstSecond.score + sb.components.fourMistake.score;
  if (clarityA !== clarityB) return { order: clarityB - clarityA, decidedBy: 'first-second clarity (tie-break)' };
  const va = sa.components.visualMatch.score;
  const vb = sb.components.visualMatch.score;
  if (va !== vb) return { order: vb - va, decidedBy: 'premise/visual match (tie-break)' };
  const sta = sa.components.specificStake.score;
  const stb = sb.components.specificStake.score;
  if (sta !== stb) return { order: stb - sta, decidedBy: 'specific stake (tie-break)' };
  const oa = sa.components.originality.score;
  const ob = sb.components.originality.score;
  if (oa !== ob) return { order: ob - oa, decidedBy: 'originality component (tie-break)' };
  const stockA = sa.originality.counts.stockPhraseHits;
  const stockB = sb.originality.counts.stockPhraseHits;
  if (stockA !== stockB) return { order: stockA - stockB, decidedBy: 'fewer stock phrases (tie-break)' };
  const wordsA = sa.candidate.firstSpokenLine.trim().split(/\s+/).filter(Boolean).length;
  const wordsB = sb.candidate.firstSpokenLine.trim().split(/\s+/).filter(Boolean).length;
  if (wordsA !== wordsB) return { order: wordsA - wordsB, decidedBy: 'shorter spoken line (tie-break)' };
  if (sa.candidate.id !== sb.candidate.id) {
    return { order: sa.candidate.id < sb.candidate.id ? -1 : 1, decidedBy: 'candidate id (tie-break)' };
  }
  return { order: a.index - b.index, decidedBy: 'input order (tie-break)' };
}

function componentGaps(winner: ScoredHookCandidate, loser: ScoredHookCandidate): string[] {
  const names: [string, keyof ScoredHookCandidate['components']][] = [
    ['hook stack', 'hookStack'],
    ['four-mistake check', 'fourMistake'],
    ['first second', 'firstSecond'],
    ['first-3s hook score', 'hookScore'],
    ['originality', 'originality'],
    ['trigger stack', 'triggers'],
    ['premise/visual match', 'visualMatch'],
    ['specific stake', 'specificStake'],
  ];
  return names
    .map(([name, key]) => ({
      name,
      gap: round1(winner.components[key].score - loser.components[key].score),
    }))
    .filter((g) => g.gap > 0)
    .sort((a, b) => b.gap - a.gap)
    .map((g) => `${g.name} (−${g.gap})`);
}

export function runHookTournament(
  candidates: HookCandidate[],
  options: {
    /**
     * Batch 7 freshness-by-construction: the caller supplies the same
     * freshness/quality guard used for the script hook. It is evaluated
     * for every candidate before ranking; ineligible candidates remain
     * disclosed in `ranked`/`losers` but can never become winner.
     */
    eligibility?: (candidate: HookCandidate) => HookCandidateEligibility;
    /** Buyer detail for the generic-hook gate's figure tracing. */
    buyerDetail?: string;
    suppliedDetails?: string[];
  } = {}
): HookTournamentResult {
  const list = Array.isArray(candidates) ? candidates : [];
  if (list.length === 0) {
    throw new Error('Hook tournament needs at least one candidate; generate 3+ from different families.');
  }
  // Batch 109: snapshot options/elements getter-safely — a throwing
  // element/options getter becomes a corrupt ineligible candidate,
  // never an echoing throw. (The no-eligible-candidate throw below
  // quotes only sanitized candidate text, '[withheld]' when unsafe.)
  const eligibilityFn = safeRead(options, 'eligibility');
  const scored = list.map((_, index) => {
    const candidate = safeRead(list, String(index)) as HookCandidate;
    let eligibility: HookCandidateEligibility = { eligible: true };
    if (typeof eligibilityFn === 'function') {
      try {
        eligibility = (eligibilityFn as NonNullable<
          typeof options.eligibility>)(candidate);
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        eligibility = {
          eligible: false,
          // Batch 54: guard errors may echo candidate text — never relay unsafe text.
          reason: msg && !unsafeText(msg) ? msg : 'freshness/quality guard rejected candidate',
        };
      }
    }
    return {
      scored: scoreHookCandidate(candidate, eligibility, {
        buyerDetail: typeof safeRead(options, 'buyerDetail') === 'string'
          ? (safeRead(options, 'buyerDetail') as string) : undefined,
        suppliedDetails: Array.isArray(safeRead(options, 'suppliedDetails'))
          ? (safeRead(options, 'suppliedDetails') as string[]) : undefined,
      }),
      index,
    };
  });
  if (!scored.some((s) => s.scored.eligibility.eligible)) {
    const reasons = scored
      .map((s) => `"${s.scored.candidate.text}": ${s.scored.eligibility.reason ?? 'ineligible'}`)
      .join('; ');
    throw new Error(`Hook tournament has no freshness-eligible candidate (${reasons}).`);
  }
  const sorted = [...scored].sort((a, b) => {
    if (a.scored.eligibility.eligible !== b.scored.eligibility.eligible) {
      return a.scored.eligibility.eligible ? -1 : 1;
    }
    return compareScored(a, b).order;
  });
  const ranked = sorted.map((s) => s.scored);
  const winner = ranked[0];

  const losers = ranked.slice(1).map((loser) => {
    const gaps = componentGaps(winner, loser);
    const fails = (Object.entries(loser.fourMistake) as [string, { pass: boolean }][])
      .filter(([, r]) => !r.pass)
      .map(([k]) => k);
    const parts = [
      ...(!loser.eligibility.eligible
        ? [loser.genericHook.generic
            ? (loser.eligibility.reason ?? `Eliminated before ranking as a generic hook: ${loser.genericHook.evidence}`)
            : `Disqualified before ranking by freshness/quality guard: ${loser.eligibility.reason ?? 'ineligible'}.`]
        : []),
      `Scored ${loser.total}/10 vs winner ${winner.total}/10.`,
      gaps.length > 0 ? `Lost ground on: ${gaps.join(', ')}.` : 'No component gap — decided on tie-break.',
      fails.length > 0 ? `Four-mistake failures: ${fails.join(', ')}.` : '',
      loser.weaknesses.length > 0 ? `Weaknesses: ${loser.weaknesses.join('; ')}.` : '',
    ].filter(Boolean);
    return { scored: loser, whyLost: parts.join(' ') };
  });

  let reasoning: string;
  if (ranked.length === 1) {
    reasoning = `Only one candidate supplied ("${winner.candidate.text}", ${winner.candidate.family} family, ${winner.total}/10) — no tournament ran. Generate 3+ candidates from different families so the pick is earned, not defaulted.`;
  } else {
    const runnerUp = ranked[1];
    const { decidedBy } = compareScored(sorted[0], sorted[1]);
    const gaps = componentGaps(winner, runnerUp);
    reasoning = [
      `Winner: "${winner.candidate.text}" (${winner.candidate.family} family) at ${winner.total}/10, ahead of "${runnerUp.candidate.text}" (${runnerUp.candidate.family}) at ${runnerUp.total}/10 — decided by ${decidedBy}.`,
      winner.strengths.length > 0 ? `Strengths: ${winner.strengths.join(', ')}.` : '',
      gaps.length > 0 ? `Where it beat the runner-up: ${gaps.join(', ')}.` : '',
      winner.weaknesses.length > 0
        ? `Still weak on: ${winner.weaknesses.join('; ')} — repair before shipping, the tournament picks the best candidate, not a finished hook.`
        : 'No component at or below half marks.',
    ]
      .filter(Boolean)
      .join(' ');
  }

  const disqualified = ranked.filter((r) => !r.eligibility.eligible);
  if (disqualified.length > 0) {
    const genericEliminated = disqualified.filter((r) => r.genericHook.generic);
    reasoning += ` Eliminated before ranking: ${disqualified
      .map((r) => `"${r.candidate.text}" (${r.genericHook.generic ? 'generic hook — stance/figure/mechanism alone insufficient (needs specific mechanism + buyer-traced stake in hook)' : r.eligibility.reason ?? 'ineligible'})`)
      .join('; ')}.${genericEliminated.length ? ' A generic hook can never be the tournament winner.' : ''}`;
  }

  return {
    winner,
    ranked,
    losers,
    reasoning,
    ...(list.length < 3
      ? { warning: `Tournament ran with ${list.length} candidate(s); 3+ from different families is the standard — a thin field makes the winner a default, not a pick.` }
      : {}),
    label: LABEL,
  };
}

/**
 * Prompt block for generating tournament candidates: different families,
 * complete first-second units, honesty rules. Coordinator wires the output
 * into runHookTournament.
 *
 * Batch 10: count floor is 5 (B9's thin 2-candidate field made the winner
 * a default) and at least 2 candidates must be specific-stake candidates.
 * When the buyer supplied a detail, those stake candidates are built from
 * its amount / object / cost verbatim — the detail is quoted in the prompt
 * so the provider uses the buyer's stake instead of a generic shape.
 */
export function hookTournamentPromptBlock(input: {
  topic: string;
  count?: number;
  families?: string[];
  /**
   * Batch 9: hard character cap for candidate `text` (rapid-list hook
   * title, 28). Candidates over the cap are disqualified pre-tournament,
   * so the prompt must generate inside it — a specific stake in ≤28
   * chars ("40,000 idle, losing value"), not a sentence.
   */
  maxTitleChars?: number;
  /**
   * Batch 9: rapid-list point count. When set, candidates keep the
   * numbered promise AND name the specific stake inside the cap, so the
   * winner can satisfy the format lint and the stake scoring at once.
   */
  pointCount?: number;
  /**
   * Batch 10: the buyer's own supplied detail (their number / mistake /
   * example). When present, at least 2 candidates must be specific-stake
   * candidates built from its amount / object / cost, verbatim.
   */
  buyerDetail?: string;
}): string {
  // Batch 63 owner fix (batch62 hunt #1): the prompt builder echoed a
  // phone/guarantee topic, buyerDetail and family verbatim into the
  // generation prompt even though candidate scoring withholds them.
  // Screen every free-text input with the same unsafeText gate at
  // source: unsafe topic/detail is withheld whole (never redacted
  // into a usable-looking stake), unsafe families are dropped, and
  // the withholding is disclosed in the prompt so the provider uses
  // a marked placeholder instead of inventing a replacement.
  // Batch 109: snapshot params getter-safely (throwing getter =
  // absent/withheld, never echoing).
  const src = (input && typeof input === 'object' ? input : {}) as typeof input;
  const rawTopicValue = safeRead(src, 'topic');
  const rawTopic = typeof rawTopicValue === 'string' ? rawTopicValue.trim() : '';
  const topicWithheld = rawTopic.length > 300 || unsafeText(rawTopic);
  const topic = !topicWithheld && rawTopic ? rawTopic : 'the topic';
  // Batch 10 floor: a thin field makes the winner a default, not a pick
  // (B9 long run: 2 candidates, generic winner, hook 3).
  const rawCount = safeRead(src, 'count');
  const count = Number.isInteger(rawCount)
    ? Math.min(20, Math.max(5, rawCount as number)) : 5;
  const familyPool = ['curiosity', 'mistake', 'paradox', 'call_out', 'pain_point', 'enemy', 'number'];
  const rawFamiliesValue = safeRead(src, 'families');
  const rawFamilies = Array.isArray(rawFamiliesValue)
    ? rawFamiliesValue.slice(0, 20).map((_, i) => safeRead(rawFamiliesValue, String(i)))
    : [];
  const families = [...new Set(rawFamilies.filter(
    (f): f is string => typeof f === 'string' && f.trim().length > 0
      && f.length <= 60 && !unsafeText(f),
  ).map((f) => f.trim()))];
  const familyWithheld = families.length !== rawFamilies.filter(Boolean).length;
  for (const f of familyPool) {
    if (families.length >= count) break;
    if (!families.includes(f)) families.push(f);
  }
  const rawDetailValue = safeRead(src, 'buyerDetail');
  const rawDetail = typeof rawDetailValue === 'string' ? rawDetailValue.trim() : '';
  const detailWithheld = rawDetail.length > 0 && unsafeText(rawDetail);
  const buyerDetail = detailWithheld ? '' : rawDetail.slice(0, 600);
  const rawMaxTitleChars = safeRead(src, 'maxTitleChars');
  const maxTitleChars = Number.isInteger(rawMaxTitleChars)
    && (rawMaxTitleChars as number) >= 10 && (rawMaxTitleChars as number) <= 200
    ? rawMaxTitleChars as number : undefined;
  const rawPointCount = safeRead(src, 'pointCount');
  const pointCount = Number.isInteger(rawPointCount)
    && (rawPointCount as number) >= 1 && (rawPointCount as number) <= 50
    ? rawPointCount as number : undefined;
  const withheld = [
    topicWithheld && rawTopic ? 'topic' : null,
    detailWithheld ? 'buyer detail' : null,
    familyWithheld ? 'hook family' : null,
  ].filter(Boolean);
  const titleRule = maxTitleChars
    ? `text (on-screen title at frame one, HARD maximum ${maxTitleChars} characters including spaces — count them; over-cap candidates are disqualified before ranking, so cut adjectives, never the specific stake; thumbnail-style, not a copy of the spoken line)`
    : 'text (on-screen title at frame one, thumbnail-style, not a copy of the spoken line)';
  return [
    `HOOK TOURNAMENT — GENERATE ${count} CANDIDATES FOR: ${topic}`,
    ...(withheld.length
      ? [`- WITHHELD INPUT: the supplied ${withheld.join(' and ')} carried sensitive, claim, injection or invisible text and was not included in this prompt. Do not guess or reconstruct it; use a marked placeholder ([YOUR NUMBER: …]) where a stake is needed.`]
      : []),
    `- Each candidate uses a DIFFERENT hook family (${families.slice(0, count).join(', ')}). Same family with new wording is one candidate, not ${count}.`,
    `- Each candidate is a complete first-second unit with four fields: ${titleRule}, family, firstSpokenLine (≤9 words, no digits, payoff promised immediately, no greeting), firstVisualDescription (what frame one shows, already moving — result, mistake, or tension, never a logo or talking-head intro), premiseVisualQuery (YouTube search words for a clip that literally shows the premise; a query only — never claim a clip exists).`,
    ...(buyerDetail
      ? [
          `- BUYER DETAIL (the buyer's own real stake — use it, do not embellish it): "${buyerDetail}"`,
          `- AT LEAST 2 of the ${count} candidates MUST be specific-stake candidates built from that buyer detail: name its amount, object, or cost verbatim in the title text (one amount-led, one object/cost-led, different families). Never invent, round, or extend the buyer's figure, and never add a cost or result the detail does not state. A field of generic numbered hooks with the buyer detail unused will be repaired deterministically and scored down.`,
        ]
      : [
          `- AT LEAST 2 of the ${count} candidates MUST be specific-stake candidates: a concrete amount, a named object, or a named cost a stranger can picture (one amount/object-led, one cost-led, different families) — not ${count} variations of a generic numbered promise. ${detailWithheld ? 'The buyer detail was withheld (see above), so' : 'No buyer detail was supplied, so'} a stake number must be a marked placeholder ([YOUR NUMBER: …]), never an invented figure.`,
        ]),
    ...(pointCount
      ? [
          `- Numbered-list format: a candidate keeping the numbered promise with the number ${pointCount} is ELIMINATED before ranking unless its title itself carries BOTH a specific mechanism (named process + causal verb — not a topic label or harm verb like "rot"/"go wrong") AND the buyer-traced stake (buyer figure + its unit/object) inside the character cap. Naming the stake, a stance, or a mechanism word alone does not rescue it ("${pointCount} reasons [amount] rot" is generic and eliminated); if both halves cannot fit honestly, write a non-numbered specific hook instead of padding the list shape.`,
        ]
      : []),
    '- Stack two triggers per hook (curiosity gap, pattern interrupt, self-relevance, loss aversion) and pass the four-mistake check: no delay, no confusion, no irrelevance (name the viewer situation), no disinterest (contrast or open question).',
    '- Specific beats generic: a named object, place, moment, or the buyer\'s own detail outranks a number list. A numbered hook needs BOTH a specific mechanism and the buyer-traced stake in the title itself, not just a count, a stance, or a figure.',
    '- GENERIC HOOKS ARE ELIMINATED BEFORE RANKING: a list/numbered-harm shape ("5 reasons 40,000 rupees rot", "5 ways 30 squats go wrong") can never win this tournament, even with stance words, a buyer-traced figure, or a mechanism word — each alone is insufficient. The only numbered exception carries BOTH a specific mechanism (named process + causal verb) AND the buyer-traced stake (buyer figure + unit/object) in the title itself; otherwise write a non-numbered specific hook (first-person position, named enemy with motive, contrast verdict).',
    '- MATERIAL-FIRST HOOK: frame one must show sourced material (creator clip, premise clip, stock, or the buyer\'s proof) whenever any exists — describe that material in firstVisualDescription, never a text card over available footage. A text-card hook is a disclosed fallback only when no sourced material exists.',
    '- Honesty: never invent a number, result, or story for a hook. If the strongest hook needs the buyer\'s detail, write it with a marked placeholder ([YOUR NUMBER: …]) so the buyer fills it — a placeholder hook can win the tournament; a fabricated one must not ship.',
    '- The first visual must SHOW the premise in frame one, not decorate it. Only claim the premise_clip family when a real sourced clip of the premise exists; a described visual is scored as a description, never as a clip.',
    '- No stock phrases ("most people don\'t know", "game-changer", "unlock your potential", "in today\'s fast-paced world"), no hype, no follow-begging. Sharp, real stance, vivid, honest.',
  ].join('\n');
}

/* ------------------------------------------------------------------ */
/* Batch 16A: deterministic stake-hook generation per niche            */
/* ------------------------------------------------------------------ */
//
// B15 binding audit: 0/8 dry panel cells bound scene 1 — every hook
// was generic, so every cell fell back to the hook card. The card is
// an honest fallback, not a hook. This generator builds tournament
// candidates whose stake is traceable in ALL THREE scene-1 channels
// (spoken spelled figure / caption figure / visual description naming
// the stake) so they bind WITHOUT the card fallback, using only the
// buyer detail's own tokens under the batch-14 niche stake grammar
// (nicheGenerality.detectNicheStake, read-only here).
//
// Honesty bounds (binding):
// - Every figure in a generated title is a verbatim substring of the
//   buyer detail (checked mechanically before a candidate is kept);
//   a unit word may be dropped to fit the cap, a figure never altered,
//   rounded, or invented. Framing words are limited to a disclosed
//   set (in / to / after / actually / of / colon shapes).
// - Generic numbered form without a stake is rejected, as is any
//   title with neither a buyer figure nor a niche stake slot.
// - Vague or absent detail returns NO candidates and a disclosed
//   non-binding result with the niche ask — nothing is invented to
//   fill the hook (the hook card / buyer ask remains the fallback).
// - The visual is a described shot spec + premise query, NOT a
//   sourced clip: no premiseClip is attached and no licence is
//   claimed. Binding here is description-level traceability (the
//   B15 audit's disclosed read); the rendered frame still needs
//   creator material or vision verification in sourcing.
// - Self-check below mirrors the B15 binding semantics (figure
//   traceable, or niche slots present, per channel) because importing
//   failureFloor here would cycle (failureFloor -> firstSecondStake
//   -> this file). auditHookScene1Binding remains the authority and
//   batch16a tests verify generated candidates against it directly.

export interface StakeHookGenerationResult {
  /** Bound candidates (empty when non-binding). */
  candidates: HookCandidate[];
  niche: NicheId | null;
  stakeRead: NicheStakeRead | null;
  binding: 'bound' | 'non_binding';
  /** Titles considered and rejected, with reasons (disclosed). */
  rejected: Array<{ text: string; reason: string }>;
  disclosure: string;
}

const STAKE_FRAMING_WORDS = new Set([
  'in', 'to', 'after', 'actually', 'of', 'the', 'my', 'for', 'near',
]);

function verbatimFigures(detail: string): string[] {
  // Batch 20A: same figure discipline as proofCard — placeholders
  // stripped, minus kept, ambiguous grouping and all-zero never
  // bind, scale shorthand only at exact scale (m/b/l need currency).
  const text = stripBracketPlaceholders(detail);
  const found =
    text.match(
      /[-\u2212]?(?:₹|\bRs\.?|\bINR\b|\$|£|€)\s?[-\u2212]?\d[\d,]*(?:\.\d+)?(?:\s?(?:thousand|lakh|lakhs|lac|lacs|crore|crores|million|billion)\b|(?:cr|k|m|b|l)\b)?|[-\u2212]?\d[\d,]*(?:\.\d+)?(?:\s?(?:%|percent|rupees?|dollars?|seconds?|minutes?|mins?|hours?|hrs?|days?|weeks?|months?|years?|kg|reps?|pull-?ups?|push-?ups?|squats?|km|steps?|thousand|lakh|lakhs|lac|lacs|crore|crores|million|billion)\b|(?:cr|k)\b)|[-\u2212]?\d{1,3}(?:,\d{2,3})+(?:\.\d+)?/gi,
    ) ?? [];
  return [...new Set(found.map((f) => f.trim()))].filter((f) => {
    const bareYear = /^\d{4}$/.test(f) && Number(f) >= 1900 && Number(f) <= 2099;
    if (bareYear) return false;
    const token = f.match(/\d[\d.,]*/)?.[0]?.replace(/[.,]+$/, '') ?? '';
    if (!token || Number(token.replace(/,/g, '')) === 0) return false;
    if (isAmbiguousGroupedNumber(token) || !isValidCommaGrouping(token)) {
      return false;
    }
    // Attached letter the pattern did not consume ("1.5L" without
    // currency read as "1.5") means the scale is unknowable.
    const at = text.indexOf(f);
    const after = at >= 0 ? text[at + f.length] : undefined;
    if (after && /[a-z]/i.test(after)) return false;
    if (at >= 0 && !/^[-\u2212]/.test(f) && hasSpacedMinusBefore(text, at)) {
      return false;
    }
    return true;
  });
}

/** Figure with a trailing unit word dropped ("40,000 rupees" -> "40,000"). */
function shortFigure(figure: string): string {
  return figure.replace(/\s+(rupees?|dollars?|percent)$/i, '').trim();
}

function slotMap(read: NicheStakeRead): Map<string, string> {
  return new Map(read.slots.map((s) => [s.slot, s.verbatim]));
}

/**
 * Title variants per niche, built only from slot/figure tokens the
 * buyer wrote. Order is deterministic: sharpest stake first.
 */
function stakeTitleVariants(
  niche: NicheId,
  detail: string,
  read: NicheStakeRead,
): string[] {
  const slots = slotMap(read);
  const figures = verbatimFigures(detail);
  const titles: string[] = [];
  const push = (t: string | null | undefined) => {
    if (!t) return;
    const title = t.replace(/\s+/g, ' ').trim();
    if (title && !titles.includes(title)) titles.push(title);
  };

  if (niche === 'finance') {
    const figure = slots.get('figure') ?? figures[0];
    const object = slots.get('object');
    const cost = slots.get('cost');
    if (figure && object) {
      push(`${shortFigure(figure)} in ${object}`);
      push(`${figure} in ${object}`);
      push(`${object}: ${shortFigure(figure)}`);
    }
    if (figure && cost) {
      // Assembly guard: a cost word far from the figure in the detail
      // ("40,000 ... prices rose") must not be glued onto the figure
      // ("40,000 rose" would be a claim the buyer never made).
      const figAt = detail.toLowerCase().indexOf(shortFigure(figure).toLowerCase());
      const costAt = detail.toLowerCase().indexOf(cost.toLowerCase());
      if (figAt >= 0 && costAt >= 0 && Math.abs(costAt - figAt) <= 48) {
        push(`${shortFigure(figure)} ${cost}`);
      }
    }
    if (figure && figures[1]) {
      push(`${shortFigure(figure)} to ${shortFigure(figures[1])}`);
    }
  } else if (niche === 'fitness') {
    const before = slots.get('before');
    const after = slots.get('after');
    const change = slots.get('change');
    const timeframe = slots.get('timeframe');
    if (before && after) {
      push(`${before} to ${after}`);
      if (timeframe) push(`${before} to ${after} in ${timeframe}`);
    }
    // Count-of-total shape ("filmed 30 beginner squats ... 22 had
    // knees caving"): a genuine measurable stake the B14 detector
    // does not slot (it wants before/after). Tokens are verbatim;
    // the part/total relation is the buyer's own sentence shape.
    const count = detail.match(
      /(\d+)\s+(?:\w+\s+)?(squats?|reps?|pull-?ups?|push-?ups?|beginners?|clients?|sets?)\b[^.;]*?\b(\d+)\s+(?:had|were|did|failed|caved)\b/i,
    );
    if (count) {
      push(`${count[3]} of ${count[1]} ${count[2]}`);
      if (timeframe) push(`${count[3]} of ${count[1]} ${count[2]} in ${timeframe}`);
    }
    if (change) push(change.length <= 28 ? change : null);
  } else if (niche === 'food') {
    const dish = slots.get('dish');
    const texture = slots.get('texture_or_outcome');
    const time = slots.get('time');
    const cost = slots.get('cost');
    if (dish && time) {
      push(`${dish} after ${time}`);
      push(`${dish}: ${time}`);
    }
    if (dish && texture) push(`${texture} ${dish}`);
    if (dish && cost) push(`${dish} for ${cost}`);
  } else if (niche === 'tech') {
    const workflow = slots.get('workflow');
    const times = figures.filter((f) =>
      /(seconds?|minutes?|mins?|hours?|hrs?)$/i.test(f),
    );
    if (workflow && times.length >= 2) {
      push(`${workflow}: ${times[0]} to ${times[times.length - 1]}`);
      push(`${workflow} in ${times[times.length - 1]}`);
    } else if (workflow && times.length === 1) {
      push(`${workflow} in ${times[0]}`);
    }
    if (workflow && figures[0] && !times.includes(figures[0])) {
      push(`${workflow}: ${figures[0]}`);
    }
  } else if (niche === 'education') {
    const times = figures.filter((f) =>
      /(years?|months?|weeks?|days?|%|percent)$/i.test(f),
    );
    if (times.length >= 2) {
      push(`${times[0]}? actually ${times[1]}`);
      push(`${times[0]} to ${times[1]}`);
    } else if (figures.length >= 2) {
      push(`${figures[0]}? actually ${figures[1]}`);
    }
  } else if (niche === 'comedy') {
    const setup = slots.get('setup');
    const violation = slots.get('violation');
    if (setup && violation) {
      const words = violation.split(/\s+/).filter(Boolean);
      // Setup + the buyer's violation words, longest prefix that fits
      // is chosen by the cap filter; variants shrink deterministically.
      for (let take = Math.min(words.length, 5); take >= 1; take--) {
        push(`${setup} ${words.slice(0, take).join(' ')}`);
      }
      if (/\bjoke\b/i.test(detail)) push(`${setup} pretended it was a joke`);
    }
  } else if (niche === 'business') {
    const object = slots.get('business_object');
    const namedCost = slots.get('named_cost');
    if (figures.length >= 2) {
      // Assembly guard: label the figure pair with the buyer's word
      // that actually governs it ("profit from 18,000 to 11,500"),
      // not the first business object elsewhere in the detail
      // ("orders 18,000 to 11,500" would be a false claim).
      const pair = detail.match(
        /([a-z][a-z-]{2,})\s+(?:from\s+)?([-\u2212]?\d[\d,]*(?:\.\d+)?)\s+to\s+([-\u2212]?\d[\d,]*(?:\.\d+)?)/i,
      );
      const label =
        pair && !/^(from|to|in|for|and|the|was|were)$/i.test(pair[1])
          ? pair[1].toLowerCase()
          : object;
      if (label) {
        push(
          `${label} ${shortFigure(figures[figures.length - 2])} to ${shortFigure(figures[figures.length - 1])}`,
        );
      }
    }
    // Word-boundary guard: the detector's currency pattern can match
    // inside a word ("rs 9" inside "orders 9 percent"); a slot that
    // is not a word-boundary substring of the detail is not verbatim.
    const namedCostVerbatim =
      namedCost &&
      new RegExp(
        `\\b${namedCost.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`,
        'i',
      ).test(detail);
    if (object && namedCost && namedCostVerbatim && !/^\d/.test(namedCost)) {
      push(`${object}: ${namedCost}`);
    }
    // Single-figure variant only for a grouped/currency figure — a
    // bare percent ("orders: 20") is a fragment, not a stake title.
    const grouped = figures.find((f) => /\d,\d|[₹$£€]/.test(f));
    if (object && grouped) push(`${object}: ${shortFigure(grouped)}`);
  } else if (niche === 'travel') {
    const place = slots.get('place');
    const constraint = slots.get('constraint');
    if (place && constraint) {
      // "two days in Kasol" reads as place+constraint to the niche
      // detector (place needs its preposition); "Kasol: two days"
      // does not bind under the B15 audit, so it is not generated.
      push(`${constraint} in ${place}`);
      push(`${place}: ${constraint}`);
      if (figures[0] && !constraint.includes(figures[0])) {
        push(`${place} for ${shortFigure(figures[0])}`);
      }
      if (figures.length >= 2) {
        push(`${place}: ${figures[0]}, ${shortFigure(figures[figures.length - 1])}`);
      }
    }
  }
  return titles;
}

/** Every figure token in the title must appear verbatim in the detail. */
function titleFiguresVerbatim(title: string, detail: string): boolean {
  // A leading list count ("5 reasons ...") is format, not a buyer
  // figure, so it is exempt from the verbatim check; every other
  // figure must be the buyer's own.
  const body = title.replace(
    /^\s*\d+\s+(?:reasons?|tips?|mistakes?|ways?|things?|habits?|signs?|secrets?)\b/i,
    '',
  );
  const tokens = body.match(/[-\u2212]?\d[\d,]*(?:\.\d+)?/g) ?? [];
  const hay = detail.replace(/,/g, '').replace(/\u2212/g, '-');
  // A minus in the title must be the buyer's minus: "-40,000"
  // does not verify against a detail that only says "40,000".
  return tokens.every((t) =>
    hay.includes(t.replace(/,/g, '').replace(/\u2212/g, '-')),
  );
}

function titleHasStake(
  title: string,
  niche: NicheId,
  detail: string,
  read?: NicheStakeRead,
): boolean {
  if (/\d/.test(title) && titleFiguresVerbatim(title, detail)) return true;
  // Two niche slots verbatim in the title is stake even when spelled
  // ("Kasol: two days" — place + constraint, no digit for the
  // detector's place pattern to anchor on).
  if (read) {
    const lower = title.toLowerCase();
    const hits = read.slots.filter((slot) =>
      lower.includes(slot.verbatim.toLowerCase()),
    ).length;
    if (hits >= 2) return true;
  }
  // Figure-free niches (comedy/food texture): the title itself must
  // read as niche stake under the unchanged B14 detector.
  return detectNicheStake(niche, title).hasStake;
}

/**
 * Generate stake-hook candidates that bind scene 1 without the hook
 * card. Deterministic; no provider call. See header honesty bounds.
 */
export function generateStakeHookCandidates(options: {
  /** Niche id or free-text niche/topic to resolve the grammar from. */
  niche?: string | null;
  topic?: string | null;
  buyerDetail?: string | null;
  maxTitleChars?: number;
  /** Rapid-list point count: numbered promise must also fit, or the
   *  result is honestly non-binding (never silently off-format). */
  pointCount?: number;
  maxCandidates?: number;
}): StakeHookGenerationResult {
  // Batch 109: snapshot options getter-safely.
  options = {
    niche: safeRead(options, 'niche') as string | null | undefined,
    topic: safeRead(options, 'topic') as string | null | undefined,
    buyerDetail: safeRead(options, 'buyerDetail') as string | null | undefined,
    maxTitleChars: safeRead(options, 'maxTitleChars') as number | undefined,
    pointCount: safeRead(options, 'pointCount') as number | undefined,
    maxCandidates: safeRead(options, 'maxCandidates') as number | undefined,
  };
  const cap = Math.max(8, options.maxTitleChars ?? HOOK_TITLE_MAX_CHARS);
  const rawDetail = (typeof options.buyerDetail === 'string'
    ? options.buyerDetail : '').replace(/\s+/g, ' ').trim();
  const rejected: StakeHookGenerationResult['rejected'] = [];
  // Batch 63: unsafe detail/topic/niche generates nothing and is
  // never echoed through stakeRead evidence or rejected titles.
  const unsafeInput = [rawDetail, options.niche, options.topic]
    .some((v) => typeof v === 'string' && v.trim() && unsafeText(v));
  if (unsafeInput) {
    return {
      candidates: [],
      niche: null,
      stakeRead: null,
      binding: 'non_binding',
      rejected,
      disclosure:
        'Stake-hook generation: non-binding — the supplied detail, topic or niche carried sensitive, claim, injection or invisible text and was withheld; no stake hook was invented from it. The hook-card fallback / buyer ask remains.',
    };
  }
  // Batch 20A: titles are built only from detail outside bracket
  // placeholders; the raw detail still goes to the detector so
  // its evidence discloses the strip.
  const detail = stripBracketPlaceholders(rawDetail);
  const honestyNotes = figureHonestyNotes(rawDetail);
  const niche = resolveNicheId(options.niche ?? options.topic ?? null);

  if (!niche) {
    return {
      candidates: [],
      niche: null,
      stakeRead: null,
      binding: 'non_binding',
      rejected,
      disclosure:
        'Stake-hook generation: non-binding — niche could not be resolved, so no niche stake grammar was borrowed and no hook was invented. Supply the niche and the buyer detail; the hook-card fallback / buyer ask remains.',
    };
  }
  const stakeRead = detectNicheStake(niche, rawDetail);
  if (!detail) {
    return {
      candidates: [],
      niche,
      stakeRead,
      binding: 'non_binding',
      rejected,
      disclosure:
        `Stake-hook generation (${niche}): non-binding — ${rawDetail ? 'buyer detail was only placeholder text' : 'no buyer detail supplied'}, so no stake hook was invented. ${stakeRead.directive}` +
        (honestyNotes ? ` ${honestyNotes}` : ''),
    };
  }

  const variants = stakeTitleVariants(niche, detail, stakeRead);
  // Fitness count-of-total is the one shape generated without the
  // detector slotting it (see stakeTitleVariants); every other niche
  // must pass the unchanged detector before generation.
  const countShape = niche === 'fitness' && variants.some((v) => /\d+ of \d+/.test(v));
  // Business figure-pair ("cafe profit 18,000 to 11,500 rupees"): the
  // B14 detector's named-cost slot only accepts symbol-led currency
  // or named operational costs, so a verbatim before/after figure
  // pair on a business object reads missing. That pair IS the named
  // cost in the buyer's words; generation proceeds and discloses it.
  const businessFigurePair =
    niche === 'business' &&
    slotMap(stakeRead).has('business_object') &&
    verbatimFigures(detail).length >= 2;
  if (!stakeRead.hasStake && !countShape && !businessFigurePair) {
    return {
      candidates: [],
      niche,
      stakeRead,
      binding: 'non_binding',
      rejected,
      disclosure:
        `Stake-hook generation (${niche}): non-binding — buyer detail carries no ${niche} stake under the niche grammar (missing ${stakeRead.missing.join(', ') || 'stake'}; ${stakeRead.evidence}) ` +
        `No figure or outcome was invented. ${stakeRead.directive}` +
        (honestyNotes ? ` ${honestyNotes}` : ''),
    };
  }

  const families = ['call_out', 'mistake', 'paradox'];
  const candidates: HookCandidate[] = [];
  const maxCandidates = Math.max(1, options.maxCandidates ?? 3);

  for (const variant of variants) {
    if (candidates.length >= maxCandidates) break;
    const titlesToTry = options.pointCount
      ? [`${options.pointCount} reasons ${variant}`, variant]
      : [variant];
    let accepted: string | null = null;
    for (const title of titlesToTry) {
      if (hookTitleDisplayLength(title) > cap) {
        rejected.push({
          text: title,
          reason: `${hookTitleDisplayLength(title)} chars over the ${cap}-char cap`,
        });
        continue;
      }
      if (GENERIC_NUMBERED_FORM.test(title) && !titleHasStake(title, niche, detail, stakeRead)) {
        rejected.push({
          text: title,
          reason: 'generic numbered form with no buyer stake — rejected',
        });
        continue;
      }
      if (!titleHasStake(title, niche, detail, stakeRead)) {
        rejected.push({
          text: title,
          reason: `no buyer figure or ${niche} stake slot in title — rejected as generic`,
        });
        continue;
      }
      if (/\b(the|a|an|in|to|of|for|after|near)$/i.test(title.trim())) {
        rejected.push({
          text: title,
          reason: 'title ends mid-phrase (fragment) — rejected',
        });
        continue;
      }
      if (!titleFiguresVerbatim(title, detail)) {
        rejected.push({
          text: title,
          reason: 'figure not verbatim in buyer detail — rejected, never invented',
        });
        continue;
      }
      // B15 audit semantics: the hook ITSELF must carry stake
      // (figure, or niche detector stake in the title) or no channel
      // can bind to it, however stakeful the channels are.
      const hookItselfStake =
        /\d/.test(title.replace(/^\s*\d+\s+\w+\b/, '')) ||
        detectNicheStake(niche, title).hasStake;
      if (!hookItselfStake) {
        rejected.push({
          text: title,
          reason: `hook itself carries no detected ${niche} stake — channels cannot bind to it`,
        });
        continue;
      }
      // 20 Dec gate: a numbered title carrying only the stake is
      // generic-eliminated in the tournament; never generate a
      // doomed candidate. The non-numbered variant is tried next
      // and, if accepted, the dropped numbered promise is disclosed
      // in the result — a specific hook beats a generic list shape.
      if (
        assessHookOriginality({ hook: title, buyerDetail: detail }).generic
      ) {
        rejected.push({
          text: title,
          reason:
            'generic numbered form — stance/figure/mechanism alone insufficient (needs specific mechanism + buyer-traced stake in hook) — rejected',
        });
        continue;
      }
      accepted = title;
      break;
    }
    if (!accepted) continue;
    if (candidates.some((c) => c.text.toLowerCase() === accepted!.toLowerCase())) {
      continue;
    }
    // Spoken: title with figures spelled (house rule: no digits in
    // voiceover), punctuation flattened, <=9 words by construction
    // (titles are <=28 chars). Caption carries the figure verbatim.
    const spokenCore = spellForVoice(accepted)
      .replace(/[:?,]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const firstSpokenLine = `${capitalise(spokenCore)}.`;
    if (/\d/.test(firstSpokenLine)) {
      rejected.push({
        text: accepted,
        reason: 'spoken line still carries digits after spelling — rejected',
      });
      continue;
    }
    const stakeWords = accepted
      // Strip title punctuation but never the comma inside a figure
      // ("3,400" must stay "3,400" or the visual channel cannot bind).
      .replace(/[:?]/g, ' ')
      .replace(/(?<!\d),|,(?!\d)/g, ' ')
      .split(/\s+/)
      .filter((w) => w && !STAKE_FRAMING_WORDS.has(w.toLowerCase()))
      .join(' ');
    candidates.push({
      id: `stake-hook-${niche}-${candidates.length + 1}`,
      text: accepted,
      family: families[candidates.length % families.length],
      firstSpokenLine,
      firstCaption: accepted,
      // Shot spec naming the stake (description-level binding,
      // disclosed in the result); not a sourced clip, no licence.
      firstVisualDescription:
        `Close-up pushes in on ${stakeWords} in frame one, stake visible as it is named.`,
      premiseVisualQuery: stakeWords,
    });
  }

  if (candidates.length === 0) {
    return {
      candidates: [],
      niche,
      stakeRead,
      binding: 'non_binding',
      rejected,
      disclosure:
        `Stake-hook generation (${niche}): non-binding — buyer stake exists (${stakeRead.evidence}) but no honest title binds it inside ${cap} chars` +
        `${options.pointCount ? ` with the ${options.pointCount}-point numbered promise` : ''}; rejected: ${rejected.map((r) => `"${r.text}" (${r.reason})`).join('; ') || 'none'}. ` +
        'Nothing was invented or shipped off-format; the hook-card fallback carrying the buyer stake verbatim remains.' +
        (honestyNotes ? ` ${honestyNotes}` : ''),
    };
  }
  return {
    candidates,
    niche,
    stakeRead,
    binding: 'bound',
    rejected,
    disclosure:
      `Stake-hook generation (${niche}): ${candidates.length} candidate(s) bind scene 1 without hook-card fallback at description level — ` +
      `spoken line spells the buyer figure, caption carries it verbatim, visual description names the stake (${candidates.map((c) => `"${c.text}"`).join(', ')}). ` +
      'Every figure is verbatim from the buyer detail; generic hooks were rejected' +
      (options.pointCount &&
      candidates.some((c) => !GENERIC_NUMBERED_FORM.test(c.text))
        ? '; numbered promise dropped where the numbered title was generic (20 Dec gate), non-numbered specific stake title shipped instead'
        : '') +
      `${rejected.length ? ` (${rejected.map((r) => `"${r.text}": ${r.reason}`).join('; ')})` : ''}. ` +
      'Visual is a described shot spec + premise query, not a sourced clip and no licence is claimed — rendered frame still needs creator material or vision verification; human approval gate unchanged, auto-publish OFF.' +
      (honestyNotes ? ` ${honestyNotes}` : ''),
  };
}
