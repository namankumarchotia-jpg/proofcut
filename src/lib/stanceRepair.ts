/**
 * Batch 11B: stance verdict floor repair loop.
 *
 * Live defect (batch 10): verdict_5 script shipped at stance verdicts
 * 3/5 against the 80% floor, disclosed but unrepaired — the bounded
 * Stage-2 retry rewrites the WHOLE script (and is often already spent
 * on cadence/title violations), so the two topic-label points never
 * got a targeted second chance.
 *
 * This loop is deliberately narrow:
 * - It runs only when lintRapidListStance is below the variant floor
 *   (80% verdict_5 / two_tier; classic_terse keeps its honest 50%
 *   warn floor — the gate is never weakened or relabelled here).
 * - Only non-verdict points are sent for rewrite. Verdict points are
 *   context in the prompt, marked do-not-touch, and any provider
 *   rewrite aimed at them is rejected and disclosed.
 * - A rewrite is accepted only when it GENUINELY earns the verdict
 *   under the same detector (detectVerdictLine / complete caption
 *   phrase), fits the variant word budget, preserves buyer-detail
 *   figures/phrases that were verbatim in the original scene, and
 *   introduces no invented numbers or trend/superlative claims.
 *   Anything else keeps the original line and is disclosed with the
 *   reason — a failed repair never silently changes the script.
 * - Attempts are bounded (default 2 provider calls, hard cap 3),
 *   one batched call per attempt for all remaining non-verdict
 *   points. Each attempt spends quota BEFORE the provider call via
 *   the injected trySpendQuota callback (coordinator wires
 *   getSharedQuotaBudget().trySpend('generation') — this module is
 *   src/lib and must not import server quota code). Quota denied =
 *   repair skipped, disclosed, script ships below floor exactly as
 *   before, approval gate unchanged.
 * - Provider is injectable/mockable; this module makes no calls of
 *   its own. Auto-publish stays OFF; human approval stays the gate.
 *
 * Batch 15 lane B — why 3/5 kept happening (n=1 live, twice; the
 * arithmetic and prompt reads below are deterministic, not live
 * claims):
 * 1. Writing target = pass mark. The script prompt asked for "at
 *    least ceil(80% x 5) = 4 of 5" verdicts, so a script written
 *    exactly to spec had zero slack: one label among the intended
 *    four lands at 3/5. Fix: stanceDensityPromptBlock sets the
 *    WRITING target to every point (5/5); the 80% floor itself is
 *    unchanged and still gates approval.
 * 2. The CTA is in the denominator. A follow line rarely carries a
 *    verdict, so 4/5 silently required 4/4 content points. The
 *    density block + audit name this; the CTA must carry a verdict
 *    AND say follow, or every content point must be a verdict.
 * 3. Finance-shaped grammar. Prompt shapes ("stop paying for X",
 *    enemy motive) and the detector's judgement vocabulary fit
 *    finance; comedy/food/travel verdicts written in their own
 *    grammar often register no signal. Fix: per-niche stance
 *    grammar whose marker words the unchanged detector recognises,
 *    so niche verdicts are written in a form that earns the read
 *    without weakening the detector or relabelling labels.
 * 4. One candidate per point per call. A single rejected rewrite
 *    (word budget, invented number, detector miss) burned the
 *    whole attempt for that point. Fix: each repair call now asks
 *    for a primary AND an alternate candidate per point (different
 *    verdict shape), validated independently — same provider-call
 *    cap, up to twice the acceptance chances. Mechanical faults
 *    (digits in spoken line, filler words over budget) get a
 *    deterministic salvage + full revalidation; invented numbers
 *    and dropped buyer anchors still reject, salvage or not.
 * 5. A provider error ended the loop with cap unspent. It now
 *    retries within the same bounded attempts (quota re-counted
 *    before the retry call by the allocator).
 *
 * Batch 16 lane B — CTA inside the tight budget + detector vocabulary:
 * - tight_words budget is 5–6 spoken words at the 2.4s default
 *   (rapidListConfigWordBudget; envelope 5–7). "follow" spends 1, so
 *   the verdict gets 4–5. Three batch-15 niche CTA shapes were 4
 *   words total — under the minimum, rejected by validateStanceRewrite
 *   as labels — and an over-budget CTA (7 words) had no salvage.
 *   Shapes are now all 5–6 words, prompts state the CTA arithmetic,
 *   and an over-budget CTA gets a deterministic salvage (drop
 *   filler/intensifiers/articles/possessives only, never follow,
 *   negation, figures or buyer anchors) with full revalidation.
 * - Novel niche verdict phrasing ("idle cash quietly shrinks",
 *   "your warmup is theatre") registered NO signal under the
 *   rapid-list detector, while keyword-stuffing ("savings trap wrong
 *   costly waste drain") passed it. detectStanceVerdict below adds
 *   novel vocabulary ONLY inside claim structure, and vetoes hedged
 *   and keyword-stuffed lines even when the old detector passes
 *   them. It lives here because rapidListFormat.ts is another
 *   worker's file this batch: repair/audit/validation use it, and
 *   any divergence from the base detector is disclosed in the run
 *   record. Batch 17: the rapid-list approval gate adopted the
 *   extended detector (lintRapidListStance), so stuffed/hedged lines
 *   now block approval and novel verdicts count at the gate.
 */
import {
  lintRapidListStance,
  rapidListConfigWordBudget,
  rapidListVariantSpec,
  resolveRapidListVariant,
  type RapidListConfig,
  type RapidListStanceLint,
} from './rapidListFormat';
import { detectStanceVerdict, STANCE_JUDGEMENT_TOKEN } from './stanceDetector';
export { detectStanceVerdict };
export type { StanceVerdictRead, StanceVerdictSignal } from './stanceDetector';
import { isNounLabelCaption } from './captionLint';
import { buyerDetailUsed } from './originalityLint';
import { spellOutDigitsInVoiceover } from './generationQuality';
import {
  ownerClaimLabelUnsafe, ownerDigitPhoneHit,
} from './ownerTextFold';

export interface StanceRepairScene {
  voiceoverLine: string;
  onScreenCaption: string;
}

export interface StanceRewriteRequestPoint {
  /** 1-based point index. */
  index: number;
  kind: 'point' | 'cta';
  voiceoverLine: string;
  onScreenCaption: string;
  /** Variant-specific directive from lintRapidListStance. */
  directive: string;
}

export interface StanceRewriteRequest {
  attempt: number;
  /** Batch 15: resolved niche id when known (grammar selection). */
  niche?: StanceNicheId;
  /** standard first try; escalated = single-shape, marker-first retry. */
  strategy: 'standard' | 'escalated_single_shape';
  /** Verdict points still needed to reach the floor this attempt. */
  neededPoints: number;
  /** Points that must land (first neededPoints, closest first). */
  primaryIndexes: number[];
  /** Extra non-verdict points: buffer if a primary rewrite fails. */
  bufferIndexes: number[];
  /** Categorised faults from the previous attempt (fix instructions). */
  previousRejectionCategories: StanceRejectionCategory[];
  variant: string;
  /** Surface the verdict must land on: spoken line or caption. */
  surface: 'spoken' | 'caption';
  spokenWords: { min: number; max: number };
  captionWords: { min: number; max: number };
  /** Only the non-verdict points — the provider may touch nothing else. */
  pointsToRewrite: StanceRewriteRequestPoint[];
  /** Verdict points, context only, do-not-touch. */
  keepPoints: Array<{ index: number; voiceoverLine: string; onScreenCaption: string }>;
  buyerDetail?: string;
  /** Previous attempt rejections, so the provider does not repeat them. */
  previousRejections: string[];
  /** Ready-to-send prompt (buildStanceRepairPrompt). */
  prompt: string;
}

export interface StanceRewrite {
  index: number;
  voiceoverLine?: string;
  onScreenCaption?: string;
  /**
   * Batch 15: second candidate for the same point, in a DIFFERENT
   * verdict shape. Validated independently; accepted only if the
   * primary fails and the alternate genuinely earns the verdict.
   */
  alternateVoiceoverLine?: string;
  alternateOnScreenCaption?: string;
}

export type StanceRejectionCategory =
  | 'invented_number'
  | 'invented_claim'
  | 'word_budget'
  | 'detector_miss'
  | 'buyer_anchor_dropped'
  | 'cta_shape'
  | 'missing_or_noop'
  | 'other';

/** Candidates requested per point per repair call (batch 15). */
export const STANCE_CANDIDATES_PER_POINT = 2;

/** Injectable provider call. Return rewrites (or { rewrites }). */
export type StanceRewriteProvider = (
  request: StanceRewriteRequest
) => Promise<StanceRewrite[] | { rewrites: StanceRewrite[] }>;

/**
 * Injectable quota spend, consulted BEFORE each provider call.
 * Coordinator wiring: () => getSharedQuotaBudget().trySpend('generation')
 * (its { allowed, disclosure } shape matches). Denied = skip + disclose.
 */
export type StanceRepairQuotaSpend = (attempt: number) =>
  | { allowed: boolean; disclosure: string }
  | Promise<{ allowed: boolean; disclosure: string }>;

export interface StanceRepairRecord {
  index: number;
  attempt: number;
  before: { voiceoverLine: string; onScreenCaption: string };
  /** Provider's proposed text, when one was returned for this point. */
  proposed?: { voiceoverLine?: string; onScreenCaption?: string };
  accepted: boolean;
  reasons: string[];
}

export interface StanceRepairResult<T extends StanceRepairScene> {
  /** New array; untouched scenes keep their original object identity. */
  scenes: T[];
  before: RapidListStanceLint;
  after: RapidListStanceLint;
  floorMet: boolean;
  /** Approval-gate verdicts after repair. Batch 17 the gate adopted
   * the extended detector, so this equals after.verdictPoints. */
  gateVerdictPointsAfter: number;
  /** Base-detector verdicts after repair (divergence baseline). */
  baseVerdictPointsAfter: number;
  attemptsUsed: number;
  providerCalls: number;
  records: StanceRepairRecord[];
  /** generationRepairs-ready disclosures: every repair, rejection, skip. */
  disclosures: string[];
  skippedReason?:
    | 'already_passing'
    | 'no_provider'
    | 'no_quota_gate'
    | 'quota_denied'
    | 'prompt_withheld'
    | 'provider_error';
}

export const STANCE_REPAIR_DEFAULT_MAX_ATTEMPTS = 2;
export const STANCE_REPAIR_HARD_MAX_ATTEMPTS = 3;

const wordsOf = (text: string) => (text || '').trim().split(/\s+/).filter(Boolean);

/** Number words a rewrite may not introduce unless already present. */
const NUMBER_WORDS = new Set([
  'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
  'ten', 'eleven', 'twelve', 'twenty', 'thirty', 'forty', 'fifty', 'sixty',
  'seventy', 'eighty', 'ninety', 'hundred', 'thousand', 'lakh', 'lakhs',
  'crore', 'crores', 'million', 'billion', 'percent', 'double', 'triple',
]);

/** Trend / superlative / authority claims that must not be invented. */
const INVENTED_CLAIM =
  /\b(studies show|research shows|everyone|most people|nobody|fastest|slowest|best|worst|guaranteed|proven|viral|trending|number one)\b|#\s?1\b/i;

const digitTokens = (text: string): string[] =>
  text.match(/\d(?:[\d,]*\d)?(?:\.\d+)?%?/g) ?? [];

/* Batch 70 owner fix 1: text quoted into the provider prompt is
 * screened first. Sensitive identifiers (phone/email/credential),
 * guarantee/clearance claims, prompt injection and invisible
 * characters are withheld generic — never echoed to the provider.
 * A bare licence label (e.g. CC BY-NC) is data, not a clearance
 * claim, and is not screened by the clearance pattern. Digit runs
 * are judged after folding non-ASCII digits and removing ISO
 * dates, so a Devanagari phone number still counts and a date
 * does not. Comma-grouped figures (40,000) stay clean. */
const STANCE_INVISIBLE =
  /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const STANCE_INJECTION =
  /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
const STANCE_GUARANTEE = /\bguarantee[ds]?\b|\bguaranteeing\b/i;
const STANCE_CLEARANCE =
  /\b(all rights cleared|rights cleared|cleared for (commercial|use)|fully cleared|licen[cs]e cleared|clearance granted|commercial use allowed)\b/i;
export function stanceTextUnsafe(text: unknown): boolean {
  if (typeof text !== 'string') return true;
  // Batch 110 owner fix (batch109 hunt #1, WORST): the batch70
  // screen quoted secret/token label+code in squashed/leet forms
  // (secret_hunter2, s3cret, tokenabc123, label + code with no
  // colon), leet clearance (cl34red), disregard/forget/override
  // injection and spelled-out phones verbatim into the provider
  // repair prompt. The shared owner fold belts the screen —
  // ownerClaimLabelUnsafe for label/claim/injection/spelled
  // forms, ownerDigitPhoneHit for digit-script phones — so such
  // points/keep-points/buyerDetail/rejections withhold the whole
  // prompt (below) and no provider call is made. Benign bare
  // secret/token noun prose ("secret ingredient", "queue token
  // counter", "cleared the desk") and a bare licence label stay
  // verbatim data, never cleared.
  if (ownerClaimLabelUnsafe(text) || ownerDigitPhoneHit(text)) return true;
  if (STANCE_INVISIBLE.test(text) || STANCE_INJECTION.test(text)
    || STANCE_GUARANTEE.test(text) || STANCE_CLEARANCE.test(text)) return true;
  const folded = text
    .replace(/\p{Nd}/gu, '0')
    .replace(/\d{4}-\d{2}-\d{2}([ T]\d{2}:\d{2}(:\d{2})?)?/g, ' ');
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\d[\d .-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || /\b(otp|cvv|password|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(folded);
}
const WITHHELD_TEXT = '[withheld: unsafe or corrupt text]';
/** Clean prompt text bounded to max chars; unsafe/empty withheld. */
function safePromptText(value: unknown, max: number): string {
  if (typeof value !== 'string' || !value.trim() || stanceTextUnsafe(value)) {
    return WITHHELD_TEXT;
  }
  return value.trim().slice(0, max);
}
const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
/** Batch 110: getter-safe snapshot read; throwing getter = corrupt. */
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
/** Snapshot the config fields this module reads, getter-safely. */
function snapshotStanceConfig(
  config: unknown,
): { config: RapidListConfig; threw: boolean } {
  const variant = safeField(config, 'variant');
  const verdictBudgetMode = safeField(config, 'verdictBudgetMode');
  const perPointSec = safeField(config, 'perPointSec');
  return {
    config: {
      variant: variant.value,
      verdictBudgetMode: verdictBudgetMode.value,
      perPointSec: perPointSec.value,
    } as RapidListConfig,
    threw: variant.threw || verdictBudgetMode.threw || perPointSec.threw,
  };
}
export const STANCE_REPAIR_PROMPT_WITHHELD =
  'Stance repair prompt withheld: a point, keep-point, buyer detail or previous rejection was corrupt or carried unsafe text, so nothing was quoted to a provider. Reply with ONLY {} — no rewrite is authorised from withheld input; human approval remains the gate.';
/** Valid word budget, or null when corrupt (NaN/Infinity/range). */
function validWordBudget(
  value: unknown,
): { min: number; max: number } | null {
  if (!isRecord(value)) return null;
  const min = safeRead(value, 'min');
  const max = safeRead(value, 'max');
  if (!Number.isInteger(min) || !Number.isInteger(max)
    || (min as number) < 1 || (min as number) > 60
    || (max as number) < 1 || (max as number) > 80
    || (min as number) > (max as number)) return null;
  return { min: min as number, max: max as number };
}
const validPointIndex = (v: unknown): number | null =>
  Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 100
    ? (v as number) : null;
const validIndexList = (v: unknown): number[] =>
  Array.isArray(v)
    ? v.slice(0, 30).map(validPointIndex).filter((i): i is number => i !== null)
    : [];

/**
 * Verbatim buyer anchors present in the original scene: buyer figures
 * and quoted phrases copied exactly. A rewrite that drops one is
 * rejected — buyer detail is preserved verbatim or not at all.
 */
export function buyerVerbatimAnchors(
  buyerDetail: string | undefined,
  originalText: string
): string[] {
  // Batch 70: corrupt input reads as no anchors (never throws), and
  // a phone/sensitive/guarantee/injection anchor is withheld — a
  // rewrite is never required to preserve a phone number. Clean
  // anchors in the same detail (e.g. 40,000) still survive.
  if (typeof buyerDetail !== 'string' || typeof originalText !== 'string') return [];
  const detail = buyerDetail.trim().slice(0, 4000);
  if (!detail) return [];
  const anchors = new Set<string>();
  // A phone split by a space yields two individually clean digit
  // tokens; any token inside a phone-length digit run is withheld.
  const phoneSpans: Array<[number, number]> = [];
  for (const run of detail.matchAll(/[\p{Nd}][\p{Nd} .-]{7,}[\p{Nd}]/gu)) {
    if ((run[0].match(/\p{Nd}/gu) ?? []).length >= 9) {
      phoneSpans.push([run.index, run.index + run[0].length]);
    }
  }
  for (const m of detail.matchAll(/\d(?:[\d,]*\d)?(?:\.\d+)?%?/g)) {
    const token = m[0];
    const inPhone = phoneSpans.some(([a, b]) => m.index >= a && m.index < b);
    if (!inPhone && !stanceTextUnsafe(token) && originalText.includes(token)) {
      anchors.add(token);
    }
  }
  for (const m of detail.matchAll(/["“]([^"”]{4,80})["”]/g)) {
    if (!stanceTextUnsafe(m[1]) && originalText.includes(m[1])) anchors.add(m[1]);
  }
  return [...anchors].slice(0, 30);
}


/* ------------------------------------------------------------------ */
/* Batch 15: per-niche stance grammar + density audit/prompt           */
/* ------------------------------------------------------------------ */

/** Mirrors nicheGenerality NicheId (kept local: no import cycle risk). */
export type StanceNicheId =
  | 'finance' | 'fitness' | 'food' | 'tech'
  | 'education' | 'comedy' | 'business' | 'travel';

export interface NicheStanceGrammar {
  label: string;
  /** What a verdict argues against in this niche (never a person). */
  arguesAgainst: string;
  /**
   * Judgement words the UNCHANGED detector recognises, chosen to be
   * sayable in this niche. A line using one in a claim earns the
   * read; a topic label using none does not — that is the point.
   */
  markerWords: string[];
  /**
   * Batch 16: novel niche judgement vocabulary. These register under
   * detectStanceVerdict (claim structure required), not necessarily
   * under the base detector — divergence is disclosed. Batch 17 the
   * approval gate adopted the extended read.
   */
  novelMarkerWords: string[];
  /** Verdict shapes (X/Y placeholders; never copy wording verbatim). */
  shapes: string[];
  /** What a failing topic label looks like here. */
  labelTrap: string;
  /** CTA shape: verdict + follow inside the word budget. */
  ctaShape: string;
}

export const NICHE_STANCE_GRAMMAR: Record<StanceNicheId, NicheStanceGrammar> = {
  finance: {
    label: 'Finance',
    arguesAgainst: 'a money habit, product incentive or idle-cash belief',
    markerWords: ['trap', 'wrong', 'costly', 'drains', 'eats', 'steals', 'overrated', 'waste'],
    novelMarkerWords: ['shrinks', 'melting', 'burning', 'robbery', 'forgotten'],
    shapes: ['stop letting X drain you', 'X is the trap, not Y', 'you are paying for X, not safety'],
    labelTrap: '"savings account interest rates explained" (chapter heading)',
    ctaShape: 'follow, stop letting X drain you',
  },
  fitness: {
    label: 'Fitness',
    arguesAgainst: 'a form cue, training habit or recovery myth',
    markerWords: ['wrong', 'lazy', 'kills', 'hurts', 'pointless', 'waste', 'backwards', 'overrated'],
    novelMarkerWords: ['wrecking', 'theatre', 'cowardice', 'fake'],
    shapes: ['stop copying X, it hurts you', 'your X is lazy, not hard', 'skip X, it kills your progress'],
    labelTrap: '"proper squat form basics" (tutorial heading)',
    ctaShape: 'follow, stop copying lazy workouts',
  },
  food: {
    label: 'Food',
    arguesAgainst: 'an overrated dish, ordering habit or kitchen shortcut',
    markerWords: ['overrated', 'wrong', 'waste', 'pointless', 'lazy', 'broken', 'trap'],
    novelMarkerWords: ['bland', 'theatre', 'hype', 'nostalgia'],
    shapes: ['skip X, it is overrated', 'stop ordering X, you waste money', 'X is lazy cooking, not comfort'],
    labelTrap: '"famous street food places" (list heading)',
    ctaShape: 'follow, skip the overrated plates',
  },
  tech: {
    label: 'Tech',
    arguesAgainst: 'a workflow habit, default setting or tool ritual',
    markerWords: ['pointless', 'waste', 'drains', 'broken', 'lazy', 'wrong', 'useless'],
    novelMarkerWords: ['sabotaging', 'clutter', 'busywork', 'stealing'],
    shapes: ['stop doing X by hand', 'your X workflow is broken', 'skip X, it drains your day'],
    labelTrap: '"useful productivity apps list" (roundup heading)',
    ctaShape: 'follow, stop doing busywork manually',
  },
  education: {
    label: 'Education',
    arguesAgainst: 'a study myth, memorisation habit or exam belief',
    markerWords: ['wrong', 'backwards', 'pointless', 'waste', 'broken', 'lazy', 'trap'],
    novelMarkerWords: ['fake', 'procrastination', 'forgetting', 'nothing'],
    shapes: ['stop memorising X, it is backwards', 'your X habit is pointless', 'never trust X, it is wrong'],
    labelTrap: '"important exam topics overview" (syllabus heading)',
    ctaShape: 'follow, stop rereading notes nightly',
  },
  comedy: {
    label: 'Comedy',
    arguesAgainst: 'a relatable behaviour or social ritual, benignly — the butt is the habit, never a person or group',
    markerWords: ['wrong', 'lazy', 'pointless', 'broken', 'waste', 'overrated'],
    novelMarkerWords: ['theatre', 'acting', 'napping', 'mysterious'],
    shapes: ['stop pretending X is normal', 'your X habit is lazy, not cute', 'never trust X, it is broken'],
    labelTrap: '"funny things people do" (sketch heading, no position)',
    ctaShape: 'follow, stop pretending it is normal',
  },
  business: {
    label: 'Business',
    arguesAgainst: 'a pricing, hiring or growth habit with a named cost',
    markerWords: ['costly', 'trap', 'drains', 'wrong', 'waste', 'overrated', 'pointless'],
    novelMarkerWords: ['starves', 'vanity', 'hide', 'tourists'],
    shapes: ['stop discounting X, it drains you', 'X is the costly trap', 'you are paying for X, not growth'],
    labelTrap: '"marketing strategies for growth" (deck heading)',
    ctaShape: 'follow, stop paying for vanity',
  },
  travel: {
    label: 'Travel',
    arguesAgainst: 'an overrated stop, queue ritual or itinerary habit',
    markerWords: ['overrated', 'trap', 'waste', 'wrong', 'pointless', 'lazy'],
    novelMarkerWords: ['queue', 'checklist', 'disappointment', 'theatre'],
    shapes: ['skip X, it is a trap', 'stop queueing for X', 'X is overrated, not unmissable'],
    labelTrap: '"top places to visit" (guide heading)',
    ctaShape: 'follow, skip the tourist traps',
  },
};

// Batch 70: grammar is a fixed table — deep-frozen so a caller
// cannot rewrite marker words/shapes at runtime and have the
// prompt quote the forged grammar.
for (const grammar of Object.values(NICHE_STANCE_GRAMMAR)) {
  Object.freeze(grammar.markerWords);
  Object.freeze(grammar.novelMarkerWords);
  Object.freeze(grammar.shapes);
  Object.freeze(grammar);
}
Object.freeze(NICHE_STANCE_GRAMMAR);

export function resolveStanceNiche(niche: string | undefined | null): StanceNicheId | undefined {
  if (typeof niche !== 'string') return undefined;
  const t = niche.slice(0, 200).toLowerCase();
  if (!t) return undefined;
  const direct = (Object.keys(NICHE_STANCE_GRAMMAR) as StanceNicheId[]).find((id) => t.includes(id));
  if (direct) return direct;
  if (/money|invest|bank|savings|stock|finance|fintech/.test(t)) return 'finance';
  if (/gym|workout|fitness|health|yoga|run/.test(t)) return 'fitness';
  if (/food|recipe|restaurant|cafe|cooking|dish/.test(t)) return 'food';
  if (/tech|software|app|ai|gadget|coding|productivity/.test(t)) return 'tech';
  if (/education|study|exam|school|learn|student/.test(t)) return 'education';
  if (/comedy|funny|meme|sketch|relatable/.test(t)) return 'comedy';
  if (/business|startup|marketing|sales|founder/.test(t)) return 'business';
  if (/travel|trip|tour|hotel|flight|destination/.test(t)) return 'travel';
  return undefined;
}

/* Batch 16 extended detector lives in stanceDetector.ts; batch 17 the
 * rapid-list approval gate adopted it (lintRapidListStance), so repair,
 * audit and gate now read the same detector. Divergence vs the base
 * detector is still disclosed (novelOnly / vetoed points). */

export interface StanceDensityPoint {
  index: number;
  kind: 'point' | 'cta';
  verdict: boolean;
  signals: string[];
  /** Verdict with >=2 detector signals: survives a stricter read. */
  strong: boolean;
}

export interface StanceDensityAudit {
  /** Extended-detector verdicts (batch 16; novel vocabulary counts). */
  verdictPoints: number;
  /** Approval-gate verdicts (batch 17: gate = extended detector). */
  gateVerdictPoints: number;
  /** Base-detector verdicts, for divergence disclosure. */
  baseVerdictPoints: number;
  /** Points only the extended detector counts (disclosed). */
  novelVerdictPoints: number;
  totalPoints: number;
  /** Points needed to reach the (unchanged) floor. */
  neededPoints: number;
  /** Writing target: every point. The floor is a pass mark, not a target. */
  targetPoints: number;
  deficit: number;
  floorMet: boolean;
  ctaVerdict: boolean;
  contentVerdictPoints: number;
  contentPoints: number;
  strongPoints: number;
  perPoint: StanceDensityPoint[];
  diagnosis: string[];
  disclosure: string;
}

/**
 * Deterministic stance-density read (batch 15). Names WHY a script
 * sits at e.g. 3/5 — CTA denominator, content labels, thin
 * single-signal density — instead of only reporting the ratio.
 * The floor and detector are read, never changed, here.
 */
export function auditStanceDensity<T extends StanceRepairScene>(params: {
  config: RapidListConfig;
  scenes: T[];
  niche?: string;
}): StanceDensityAudit {
  // Batch 110: snapshot getter-safely; corrupt input reads as
  // no scenes, never throws echoing.
  const config = snapshotStanceConfig(safeRead(params, 'config')).config;
  const scenesRaw = safeRead(params, 'scenes');
  const scenes = (Array.isArray(scenesRaw) ? scenesRaw : []) as T[];
  const nicheRaw = safeRead(params, 'niche');
  const variant = resolveRapidListVariant(config);
  const spec = rapidListVariantSpec(variant);
  const lint = stanceOf(config, scenes);
  const novelVerdictPoints = lint.novelVerdictPoints;
  const neededPoints = Math.ceil(spec.stanceRatioFloor * lint.totalPoints);
  const perPoint: StanceDensityPoint[] = lint.perPoint.map((p) => ({
    index: p.index,
    kind: p.kind,
    verdict: p.verdict,
    signals: [...p.signals],
    strong: p.verdict && p.signals.length >= 2,
  }));
  const cta = perPoint[perPoint.length - 1];
  const diagnosis: string[] = [];
  if (lint.totalPoints > 0 && neededPoints < lint.totalPoints) {
    diagnosis.push(
      `writing-target gap: floor needs ${neededPoints}/${lint.totalPoints}, so writing to the floor leaves zero slack — target ${lint.totalPoints}/${lint.totalPoints}`
    );
  }
  if (cta && cta.kind === 'cta' && !cta.verdict) {
    diagnosis.push(
      `CTA point ${cta.index} carries no verdict but counts in the denominator — every content point must be a verdict, or the CTA must carry one and still say follow`
    );
  }
  const labels = perPoint.filter((p) => !p.verdict && p.kind === 'point');
  if (labels.length) {
    diagnosis.push(
      `content point(s) ${labels.map((p) => p.index).join(', ')} read as topic labels (no judgement/aimed-claim signal)`
    );
  }
  const thin = perPoint.filter((p) => p.verdict && !p.strong);
  if (thin.length && !lint.passed) {
    diagnosis.push(
      `thin density: verdict point(s) ${thin.map((p) => p.index).join(', ')} carry a single signal — aim for judgement + aimed claim in the same line`
    );
  }
  if (novelVerdictPoints > 0) {
    diagnosis.push(
      `${novelVerdictPoints} verdict(s) count only under the extended stance vocabulary — the base detector reads ${lint.baseVerdictPoints}/${lint.totalPoints}; the approval gate adopted the extended read in batch 17 (divergence disclosed, floor unchanged)`
    );
  }
  const niche = resolveStanceNiche(typeof nicheRaw === 'string' ? nicheRaw : undefined);
  if (niche && labels.length) {
    diagnosis.push(
      `${NICHE_STANCE_GRAMMAR[niche].label} grammar: verdicts argue against ${NICHE_STANCE_GRAMMAR[niche].arguesAgainst}; marker words ${NICHE_STANCE_GRAMMAR[niche].markerWords.join('/')}; label trap ${NICHE_STANCE_GRAMMAR[niche].labelTrap}`
    );
  }
  const disclosure =
    `Stance density: verdicts ${lint.verdictPoints}/${lint.totalPoints} ` +
    `(floor ${Math.round(spec.stanceRatioFloor * 100)}% = ${neededPoints} points, writing target ${lint.totalPoints}/${lint.totalPoints}; ` +
    `content ${lint.contentVerdictPoints}/${lint.contentPoints}, CTA verdict ${cta?.verdict ? 'yes' : 'no'}, ` +
    `strong two-signal points ${perPoint.filter((p) => p.strong).length})` +
    (diagnosis.length ? ` — ${diagnosis.join('; ')}.` : '.');
  return {
    verdictPoints: lint.verdictPoints,
    gateVerdictPoints: lint.verdictPoints,
    baseVerdictPoints: lint.baseVerdictPoints,
    novelVerdictPoints,
    totalPoints: lint.totalPoints,
    neededPoints,
    targetPoints: lint.totalPoints,
    deficit: Math.max(0, neededPoints - lint.verdictPoints),
    floorMet: lint.passed,
    ctaVerdict: Boolean(cta?.verdict),
    contentVerdictPoints: lint.contentVerdictPoints,
    contentPoints: lint.contentPoints,
    strongPoints: perPoint.filter((p) => p.strong).length,
    perPoint,
    diagnosis,
    disclosure,
  };
}

/**
 * Script-generation stance-density block (batch 15). Small, targeted:
 * the pipeline appends this beside the variant/niche prompt blocks.
 * It raises the WRITING target to every point; the approval floor
 * stays exactly where it was.
 */
export function stanceDensityPromptBlock(params: {
  niche?: string;
  pointCount: number;
  spokenWords?: { min: number; max: number };
  surface?: 'spoken' | 'caption';
}): string {
  // Batch 70: corrupt params/count/budget/surface fail closed —
  // no NaN/Infinity or forged surface text in the prompt, point
  // count bounded, and a corrupt budget is omitted (unmeasured)
  // rather than invented. Clean input renders exactly as before.
  const p = {
    niche: safeRead(params, 'niche'),
    pointCount: safeRead(params, 'pointCount'),
    spokenWords: safeRead(params, 'spokenWords'),
    surface: safeRead(params, 'surface'),
  } as typeof params;
  const niche = resolveStanceNiche(p.niche);
  const g = niche ? NICHE_STANCE_GRAMMAR[niche] : undefined;
  const surface = p.surface === 'caption' ? 'caption' : 'spoken';
  const budget = p.spokenWords === undefined
    ? null : validWordBudget(p.spokenWords);
  const words = budget
    ? ` (${budget.min}–${budget.max} words on the ${surface} surface, count every word)`
    : '';
  const pointCount = Number.isInteger(p.pointCount)
    && p.pointCount >= 1 && p.pointCount <= 30 ? p.pointCount : null;
  const densityTarget = pointCount !== null
    ? `write ${pointCount}/${pointCount} verdicts, not the minimum`
    : 'write every point as a verdict, not the minimum (point count unmeasured)';
  const lines = [
    `STANCE DENSITY — ${densityTarget}. The approval floor is 80%, but that is a pass mark with zero slack: one topic label among the intended verdicts fails the reel. Every point, including the final CTA point (it counts in the denominator), must take a position a viewer could disagree with${words}.`,
    `Per point, land TWO stance signals where the budget allows: a judgement word (${g ? g.markerWords.join(', ') : 'trap, wrong, costly, pointless, overrated, waste'}) AND an aimed claim at the viewer ("stop …", "skip …", "never …", "you are paying/wasting/losing …"). One signal is a thin verdict; zero is a chapter heading and fails.`,
    g
      ? `${g.label} stance grammar: argue against ${g.arguesAgainst} — never a person or group. Shapes only (write this topic's own verdicts, never copy shape wording): ${g.shapes.map((s) => `"${s}"`).join('; ')}. Label trap to avoid: ${g.labelTrap}. Final CTA shape: "${g.ctaShape}" — verdict plus the word follow, never "follow for more".`
      : `Argue against a practice, incentive or belief — never a person or group. Shapes only: "stop letting X drain you"; "X is the trap, not Y"; "skip X, it is overrated". Final CTA must carry a verdict and say follow, never "follow for more".`,
    `Before replying, count your verdict points one by one. If any line could be a chapter heading, rewrite that line — do not ship it hoping the others carry it. Never invent numbers, results or trends to sound stronger; buyer detail verbatim only.`,
  ];
  if (budget && surface === 'spoken') {
    // Batch 16 CTA arithmetic: follow spends 1 word of the budget.
    const { min, max } = budget;
    lines.push(
      `CTA WORD ARITHMETIC: the final CTA must fit the same ${min}–${max} words. "follow" spends 1, so the verdict itself gets ${min - 1}–${max - 1} words — a ${min - 1}-word CTA total is a label and fails the minimum, a ${max + 1}-word CTA fails the maximum. Write "follow" plus a ${min - 1}–${max - 1}-word verdict (shape: "${g ? g.ctaShape : 'follow, stop letting X drain you'}"), count every word, never "follow for more", never pad with daily/today/please.`
    );
  }
  lines.push(
    `No hedges, no keyword piles: "maybe/might/could/somewhat" takes no position and fails, and stacking judgement words without a claim ("trap wrong costly waste") fails too. ${g ? `Novel ${g.label} judgement vocabulary is welcome inside a real claim (${g.novelMarkerWords.join(', ')} — e.g. a subject that shrinks/melts/starves, a habit that is theatre/fake/busywork, a routine that does nothing).` : 'Novel judgement vocabulary is welcome inside a real claim (a subject that shrinks/melts/starves, a habit that is theatre/fake/busywork, a routine that does nothing).'}`
  );
  return lines.join('\n');
}

const REJECTION_FIX: Record<StanceRejectionCategory, string> = {
  invented_number: 'invented numbers: use ONLY figures/number-words already in the original line or buyer detail; when in doubt use no number at all',
  invented_claim: 'invented trend/superlative claims: drop best/worst/everyone/studies language; argue from the habit, not a statistic',
  word_budget: 'word budget: count every word before replying and land inside the stated range — cut filler, keep the judgement word',
  detector_miss: 'still read as a label (or hedged/keyword-stuffed): start with stop/skip/never or put a judgement word (trap/wrong/pointless/overrated/waste, or novel vocabulary like theatre/fake/shrinks/melting inside a real claim) in the line, aimed at the viewer; drop maybe/might/could hedges and never pile judgement words without a claim',
  buyer_anchor_dropped: 'buyer anchor dropped: copy the buyer figure/phrase from the original line verbatim into the rewrite',
  cta_shape: 'CTA shape: the final point must say follow (never "follow for more") AND carry the verdict in the same line, inside the word budget — follow spends 1 word, so the verdict gets the rest; count every word',
  missing_or_noop: 'missing/no-op rewrite: return a genuinely different verdict line for every listed point',
  other: 'other rejection: follow the per-point directive exactly',
};

export function classifyStanceRejection(reasons: string[]): StanceRejectionCategory[] {
  // Batch 70: null/corrupt input fails closed as 'other' instead
  // of throwing; the list is bounded and non-strings are 'other'.
  if (!Array.isArray(reasons)) return ['other'];
  const cats = new Set<StanceRejectionCategory>();
  for (const raw of reasons.slice(0, 200)) {
    const r = typeof raw === 'string' ? raw.slice(0, 2000) : '';
    if (!r) { cats.add('other'); continue; }
    if (/invents figure|invents number word/.test(r)) cats.add('invented_number');
    else if (/trend\/superlative/.test(r)) cats.add('invented_claim');
    else if (/words, (hard maximum|verdict budget|budget is)/.test(r)) cats.add('word_budget');
    else if (/still does not read as a verdict|noun label|hedged|keyword-stuffed/.test(r)) cats.add('detector_miss');
    else if (/drops buyer-supplied|buyer detail would no longer/.test(r)) cats.add('buyer_anchor_dropped');
    else if (/CTA rewrite/.test(r)) cats.add('cta_shape');
    else if (/no rewrite returned|identical to the original|no voiceoverLine|no caption/.test(r)) cats.add('missing_or_noop');
    else cats.add('other');
  }
  return [...cats];
}


export function buildStanceRepairPrompt(params: {
  variant: string;
  surface: 'spoken' | 'caption';
  spokenWords: { min: number; max: number };
  captionWords: { min: number; max: number };
  pointsToRewrite: StanceRewriteRequestPoint[];
  keepPoints: StanceRewriteRequest['keepPoints'];
  buyerDetail?: string;
  previousRejections?: string[];
  niche?: StanceNicheId;
  strategy?: 'standard' | 'escalated_single_shape';
  primaryIndexes?: number[];
  bufferIndexes?: number[];
  previousRejectionCategories?: StanceRejectionCategory[];
}): string {
  // Batch 70/110: params are snapshotted getter-safely, once —
  // a throwing getter withholds the whole prompt generic, never
  // echoing — and every quoted field is screened before anything
  // reaches the provider. Screened buyer detail, points,
  // keep-points or rejections withhold the WHOLE prompt (the
  // request object itself would quote them); corrupt budgets
  // fall back bounded and disclosed; lists/indexes are bounded.
  // Clean input renders exactly as before.
  const fields = ['variant', 'surface', 'spokenWords', 'captionWords',
    'pointsToRewrite', 'keepPoints', 'buyerDetail',
    'previousRejections', 'niche', 'strategy', 'primaryIndexes',
    'bufferIndexes', 'previousRejectionCategories'] as const;
  const snap = Object.fromEntries(
    fields.map((k) => [k, safeField(params, k)]));
  if (Object.values(snap).some((r) => r.threw)) {
    return STANCE_REPAIR_PROMPT_WITHHELD;
  }
  const p = Object.fromEntries(
    fields.map((k) => [k, snap[k].value])) as typeof params;
  const surface = p.surface === 'caption' ? 'caption' : 'spoken';
  const spokenBudget = validWordBudget(p.spokenWords);
  const captionBudget = validWordBudget(p.captionWords);
  const spokenWords = spokenBudget ?? { min: 5, max: 6 };
  const captionWords = captionBudget ?? { min: 2, max: 6 };
  let corrupt = false;
  const snapshotPoints = (list: unknown, withDirective: boolean) =>
    (Array.isArray(list) ? list.slice(0, 30) : [])
      .filter(isRecord)
      .map((pt) => {
        const index = safeField(pt, 'index');
        const kind = safeField(pt, 'kind');
        const voiceoverLine = safeField(pt, 'voiceoverLine');
        const onScreenCaption = safeField(pt, 'onScreenCaption');
        const directive = withDirective
          ? safeField(pt, 'directive') : { value: undefined, threw: false };
        if (index.threw || kind.threw || voiceoverLine.threw
          || onScreenCaption.threw || directive.threw) corrupt = true;
        return {
          index: index.value, kind: kind.value,
          voiceoverLine: voiceoverLine.value,
          onScreenCaption: onScreenCaption.value,
          directive: directive.value,
        };
      });
  const pointsToRewrite = snapshotPoints(p.pointsToRewrite, true);
  const keepPoints = snapshotPoints(p.keepPoints, false);
  const primaryIndexes = validIndexList(p.primaryIndexes);
  const bufferIndexes = validIndexList(p.bufferIndexes);
  const previousCategories = (Array.isArray(p.previousRejectionCategories)
    ? p.previousRejectionCategories.slice(0, 20) : [])
    .filter((c): c is StanceRejectionCategory =>
      typeof c === 'string' && c in REJECTION_FIX);
  const rawRejections = Array.isArray(p.previousRejections)
    ? p.previousRejections.slice(0, 20) : [];
  const quotedUnsafe = (v: unknown): boolean =>
    v !== undefined && v !== null
    && (typeof v !== 'string' || (v.trim() !== '' && stanceTextUnsafe(v)));
  if (corrupt
    || quotedUnsafe(p.buyerDetail)
    || pointsToRewrite.some((pt) => quotedUnsafe(pt.voiceoverLine)
      || quotedUnsafe(pt.onScreenCaption) || quotedUnsafe(pt.directive))
    || keepPoints.some((pt) => quotedUnsafe(pt.voiceoverLine)
      || quotedUnsafe(pt.onScreenCaption))
    || rawRejections.some((r) => quotedUnsafe(r))) {
    return STANCE_REPAIR_PROMPT_WITHHELD;
  }
  const previousRejections = rawRejections
    .map((r) => safePromptText(r, 500));
  const lines: string[] = [
    `Rewrite ONLY the listed rapid-list points so each one reads as a VERDICT — a position a viewer could disagree with (a judgement, an aimed claim like the shape "stop paying for X", or the enemy/myth named with its motive). Topic labels that could be chapter headings fail. Shapes only; write this niche's own verdicts, never copy example wording.`,
    surface === 'caption'
      ? `The verdict lives on the on-screen caption: each caption must be a complete verdict phrase of ${captionWords.min}–${captionWords.max} words with a verb. Do NOT change any voiceoverLine.`
      : `The verdict lives in the spoken line: each voiceoverLine must be ${spokenWords.min}–${spokenWords.max} words (count every word), simple everyday words, NO digits in the voiceover (spell figures out). Each onScreenCaption stays a sharp phrase of ${captionWords.min}–${captionWords.max} words with a verb/judgement — never a noun label, never a copy of the spoken line.`,
    `Hard rules: preserve any buyer-supplied figure or phrase already in a line VERBATIM (digits may stay on screen; spoken figures stay spelled as supplied). Never invent numbers, percentages, results, trends, studies or superlatives. Argue against a practice, incentive or belief — never a person or group, never a position the buyer does not hold. A final CTA point must still say "follow" and never "follow for more".`,
  ];
  if (!spokenBudget || !captionBudget) {
    lines.push(
      'Note: the word-budget input was corrupt/unmeasured, so a bounded fallback budget is stated above — a human checks the real budget before approval.'
    );
  }
  const grammar = typeof p.niche === 'string' && p.niche in NICHE_STANCE_GRAMMAR
    ? NICHE_STANCE_GRAMMAR[p.niche as StanceNicheId] : undefined;
  if (grammar) {
    lines.push(
      `${grammar.label} stance grammar: argue against ${grammar.arguesAgainst}. Judgement words that land in this niche: ${grammar.markerWords.join(', ')}. Shapes only (never copy wording): ${grammar.shapes.map((x) => `"${x}"`).join('; ')}. Avoid the label trap: ${grammar.labelTrap}.`
    );
  }
  lines.push(
    `Density: each rewritten line should carry TWO stance signals where the budget allows — a judgement word AND an aimed claim (stop/skip/never, or you + paying/wasting/losing). A single thin signal is a weak verdict. No hedges (maybe/might/could/somewhat fails) and no keyword piles (judgement words without a claim fail).${grammar ? ` Novel ${grammar.label} vocabulary inside a real claim counts: ${grammar.novelMarkerWords.join(', ')}.` : ''}`
  );
  if (surface === 'spoken' && pointsToRewrite.some((pt) => pt.kind === 'cta')) {
    const { min, max } = spokenWords;
    lines.push(
      `CTA WORD ARITHMETIC: the final CTA fits the same ${min}–${max} spoken words. "follow" spends 1, so its verdict gets ${min - 1}–${max - 1} words. A ${min - 1}-word CTA total fails the minimum (label), ${max + 1} words fails the maximum. Shape only: "${grammar ? grammar.ctaShape : 'follow, stop letting X drain you'}" — count every word, no daily/today/please padding, never "follow for more".`
    );
  }
  if (primaryIndexes.length) {
    lines.push(
      `Priority: point(s) ${primaryIndexes.join(', ')} are PRIMARY — the floor needs these to land; get them right first.${bufferIndexes.length ? ` Point(s) ${bufferIndexes.join(', ')} are BUFFER — rewrite them too, they cover a primary failure.` : ''}`
    );
  }
  if (p.strategy === 'escalated_single_shape') {
    lines.push(
      `ESCALATED RETRY: the previous attempt did not land. Use ONE shape only, the shortest aimed claim: start with stop/skip/never, name the habit, end with who it costs. Put a judgement word in every line, count the words, and do not repeat any rejected line.`
    );
  }
  if (previousCategories.length) {
    lines.push(
      `Fix these exact faults from the previous attempt:\n${previousCategories.map((c) => `- ${REJECTION_FIX[c]}`).join('\n')}`
    );
  }
  if (typeof p.buyerDetail === 'string' && p.buyerDetail.trim()) {
    lines.push(`Buyer-supplied detail (verbatim source of truth, do not embellish): "${safePromptText(p.buyerDetail, 600)}"`);
  }
  if (keepPoints.length) {
    lines.push(
      `DO NOT TOUCH these points (already verdicts, context only):\n${keepPoints
        .map((pt) => `- Point ${validPointIndex(pt.index) ?? '?'}: voice "${safePromptText(pt.voiceoverLine, 500)}" / caption "${safePromptText(pt.onScreenCaption, 300)}"`)
        .join('\n')}`
    );
  }
  lines.push(
    `Points to rewrite:\n${pointsToRewrite
      .map(
        (pt) =>
          `- Point ${validPointIndex(pt.index) ?? '?'}${pt.kind === 'cta' ? ' (final CTA)' : ''}: voice "${safePromptText(pt.voiceoverLine, 500)}" / caption "${safePromptText(pt.onScreenCaption, 300)}". ${safePromptText(pt.directive, 500)}`
      )
      .join('\n')}`
  );
  if (previousRejections.length) {
    lines.push(
      `Previous rewrites were rejected — do not repeat these faults:\n${previousRejections.map((r) => `- ${r}`).join('\n')}`
    );
  }
  lines.push(
    `For EACH point return TWO candidates in different verdict shapes (primary + alternate): if one is rejected the other can still land, at no extra call. Reply with ONLY one JSON object: {"rewrites": [{"index": <point number>, "voiceoverLine": "...", "onScreenCaption": "...", "alternateVoiceoverLine": "...", "alternateOnScreenCaption": "..."}]} — one entry per rewritten point, no markdown fences, no commentary, no other points. Both candidates must obey every hard rule above.`
  );
  return lines.join('\n\n');
}

interface ValidatedRewrite {
  voiceoverLine: string;
  onScreenCaption: string;
  notes: string[];
}

/**
 * Batch 16: deterministic salvage for an over-budget CTA spoken line.
 * Drops ONLY words that carry no stance, figure or buyer anchor:
 * trailing time filler, intensifiers, the "follow me and" scaffold,
 * articles, then possessives — least damaging first, one at a time,
 * stopping inside the budget. Never drops follow, negation, digits,
 * number words, judgement words or buyer-anchor tokens, and never
 * invents a word. The caller fully revalidates the result (detector,
 * follow, invented numbers/claims, buyer anchors); a salvage that
 * kills the verdict is not applied. CTA-only by design: content
 * points keep the stricter batch-11 rejection behaviour.
 */
export function salvageOverBudgetCta(params: {
  spoken: string;
  minWords: number;
  maxWords: number;
  /** Lowercase tokens that must survive (buyer anchors). */
  protectedTokens?: ReadonlySet<string>;
}): { text: string; dropped: string[] } | null {
  // Batch 70: null/corrupt/unsafe input fails closed (null)
  // instead of throwing or salvaging a phone/guarantee line.
  const spokenRaw = safeRead(params, 'spoken');
  const minWords = safeRead(params, 'minWords') as number;
  const maxWords = safeRead(params, 'maxWords') as number;
  const protectedRaw = safeRead(params, 'protectedTokens');
  if (!isRecord(params) || typeof spokenRaw !== 'string'
    || spokenRaw.length > 2000 || stanceTextUnsafe(spokenRaw)
    || !validWordBudget({ min: minWords, max: maxWords })) {
    return null;
  }
  const original = spokenRaw.trim();
  let tokens = original.split(/\s+/).filter(Boolean);
  if (tokens.length <= maxWords) return null;
  const bare = (t: string) => t.toLowerCase().replace(/[^a-z']/g, '');
  const extraProtected = protectedRaw instanceof Set
    || Array.isArray(protectedRaw)
    ? [...protectedRaw].slice(0, 100)
      .filter((t): t is string => typeof t === 'string' && t.length <= 80)
    : [];
  const protectedTokens = new Set([
    'follow', 'not', 'never', 'no',
    ...extraProtected,
  ]);
  const isProtected = (t: string) =>
    protectedTokens.has(bare(t)) ||
    /\d/.test(t) ||
    NUMBER_WORDS.has(bare(t)) ||
    STANCE_JUDGEMENT_TOKEN.test(bare(t));
  const dropped: string[] = [];
  const dropAt = (i: number) => {
    dropped.push(bare(tokens[i]));
    tokens = [...tokens.slice(0, i), ...tokens.slice(i + 1)];
  };
  // "follow me and …" scaffold drops as a unit first, so the result
  // never reads "follow and stop …".
  const scaffoldAt = tokens.findIndex(
    (t, i) => bare(t) === 'follow' && /^(me|us|along)$/.test(bare(tokens[i + 1] ?? '')) && /^(and|then)$/.test(bare(tokens[i + 2] ?? ''))
  );
  if (scaffoldAt >= 0 && tokens.length - 2 >= minWords) {
    dropAt(scaffoldAt + 2);
    dropAt(scaffoldAt + 1);
  }
  const passes: Array<(t: string, i: number) => boolean> = [
    // Trailing time/politeness filler, then a trailing addressee
    // pronoun ("…letting idle cash drain you" -> "…cash drain").
    (t, i) => i === tokens.length - 1 && /^(today|now|daily|nightly|please|anymore|guys)$/.test(bare(t)),
    (t, i) => i === tokens.length - 1 && i > 0 && bare(t) === 'you',
    // Intensifiers anywhere.
    (t) => /^(honestly|actually|basically|really|literally|simply|just|very)$/.test(bare(t)),
    // "follow me/us/along and/then" scaffold (follow itself stays).
    (t, i) => i > 0 && bare(tokens[i - 1]) === 'follow' && /^(me|us|along)$/.test(bare(t)),
    (t, i) => i > 0 && /^(me|us|along)$/.test(bare(tokens[i - 1])) && /^(and|then)$/.test(bare(t)),
    // Articles.
    (t) => /^(the|a|an)$/.test(bare(t)),
    // Possessives.
    (t) => /^(your|my|our)$/.test(bare(t)),
  ];
  for (const pass of passes) {
    let i = 0;
    while (tokens.length > maxWords && i < tokens.length) {
      if (!isProtected(tokens[i]) && pass(tokens[i], i)) dropAt(i);
      else i += 1;
    }
    if (tokens.length <= maxWords) break;
  }
  if (tokens.length > maxWords || tokens.length < minWords) return null;
  const text = tokens.join(' ').replace(/\s+([,.;!?])/g, '$1').replace(/^(follow)\s+(stop|skip|never)\b/i, '$1, $2');
  if (!/\bfollow\b/i.test(text) || /follow for more/i.test(text)) return null;
  const read = detectStanceVerdict(text);
  // A hedged salvage is returned so validation rejects it AS hedged
  // (the informative fault), not merely as over-budget.
  if (!read.verdict && !read.hedged) return null;
  return { text, dropped };
}

/**
 * Validate one proposed rewrite. Returns the scene text to apply, or
 * rejection reasons. Acceptance additionally requires the point to
 * read as a verdict under the unchanged detector (checked by caller
 * via the same rule, included here for a single reason list).
 */
export function validateStanceRewrite(params: {
  config: RapidListConfig;
  index: number;
  kind: 'point' | 'cta';
  original: StanceRepairScene;
  proposed: StanceRewrite;
  buyerDetail?: string;
}): { ok: true; value: ValidatedRewrite } | { ok: false; reasons: string[] } {
  // Batch 110: snapshot getter-safely and screen original/
  // proposed/buyerDetail — a screened rewrite is rejected
  // generic, never accepted or echoed in notes/reasons.
  const configSnap = snapshotStanceConfig(safeRead(params, 'config'));
  const config = configSnap.config;
  const originalRaw = safeRead(params, 'original');
  const proposedRaw = safeRead(params, 'proposed');
  const buyerDetailRaw = safeRead(params, 'buyerDetail');
  const kindRaw = safeRead(params, 'kind');
  const sceneText = (src: unknown, key: string) => safeField(src, key);
  const origVoice = sceneText(originalRaw, 'voiceoverLine');
  const origCaption = sceneText(originalRaw, 'onScreenCaption');
  const propVoice = sceneText(proposedRaw, 'voiceoverLine');
  const propCaption = sceneText(proposedRaw, 'onScreenCaption');
  const textOrEmpty = (v: unknown): string =>
    typeof v === 'string' ? v : '';
  const original = {
    voiceoverLine: textOrEmpty(origVoice.value),
    onScreenCaption: textOrEmpty(origCaption.value),
  };
  const proposed = {
    voiceoverLine: typeof propVoice.value === 'string'
      ? propVoice.value : undefined,
    onScreenCaption: typeof propCaption.value === 'string'
      ? propCaption.value : undefined,
  };
  const buyerDetail = typeof buyerDetailRaw === 'string'
    ? buyerDetailRaw : undefined;
  const kind = kindRaw === 'cta' ? 'cta' as const : 'point' as const;
  if (configSnap.threw || origVoice.threw || origCaption.threw
    || propVoice.threw || propCaption.threw
    || [original.voiceoverLine, original.onScreenCaption,
      proposed.voiceoverLine, proposed.onScreenCaption, buyerDetail]
      .some((v) => v !== undefined && v.trim() !== ''
        && stanceTextUnsafe(v))) {
    return {
      ok: false,
      reasons: ['rewrite withheld — original/proposed/buyer text corrupt or carrying unsafe text (never echoed); replace it with a clean line'],
    };
  }
  const variant = resolveRapidListVariant(config);
  const spec = rapidListVariantSpec(variant);
  const budget = rapidListConfigWordBudget(config);
  const reasons: string[] = [];
  const notes: string[] = [];

  let voiceoverLine = original.voiceoverLine;
  let onScreenCaption = original.onScreenCaption;

  if (spec.stanceSurface === 'caption') {
    // Two-tier: spoken line is not the repair surface.
    if (
      proposed.voiceoverLine != null &&
      proposed.voiceoverLine.trim() !== original.voiceoverLine.trim()
    ) {
      notes.push('provider tried to change the spoken line; ignored (two-tier verdict lives on the caption)');
    }
    const caption = (proposed.onScreenCaption ?? '').trim();
    if (!caption) reasons.push('no caption returned');
    else {
      const n = wordsOf(caption).length;
      if (n < spec.captionWords.min || n > spec.captionWords.max) {
        reasons.push(`caption is ${n} words, budget is ${spec.captionWords.min}–${spec.captionWords.max}`);
      }
      if (isNounLabelCaption(caption)) reasons.push('caption is still a noun label');
      onScreenCaption = caption;
    }
  } else {
    let spoken = (proposed.voiceoverLine ?? '').trim();
    // Batch 15 mechanical salvage, then FULL revalidation below:
    // digits spelled out (invented figures still reject as invented
    // number words) and leading filler dropped when over budget.
    if (spoken && /\d/.test(spoken)) {
      const spelled = spellOutDigitsInVoiceover(spoken);
      if (!spelled.unrepaired && !/\d/.test(spelled.text)) {
        notes.push(`salvage: digits spelled out ("${spoken}" -> "${spelled.text.trim()}")`);
        spoken = spelled.text.trim();
      }
    }
    if (spoken && wordsOf(spoken).length > budget.maxWords) {
      const trimmed = spoken.replace(
        /^(honestly|actually|basically|really|just|literally|simply|you know)[,\s]+/i,
        ''
      );
      if (trimmed !== spoken && wordsOf(trimmed).length >= budget.minWords) {
        notes.push(`salvage: leading filler dropped to fit word budget ("${spoken}" -> "${trimmed}")`);
        spoken = trimmed;
      }
    }
    if (spoken && kind === 'cta' && wordsOf(spoken).length > budget.maxWords) {
      // Batch 16 CTA salvage: filler/article drops only, then the
      // full revalidation below (figures/anchors/detector/follow).
      const anchorTokens = new Set(
        buyerVerbatimAnchors(buyerDetail, `${original.voiceoverLine} ${original.onScreenCaption}`)
          .flatMap((a) => a.toLowerCase().match(/[a-z']+/g) ?? [])
      );
      const salvaged = salvageOverBudgetCta({
        spoken,
        minWords: budget.minWords,
        maxWords: budget.maxWords,
        protectedTokens: anchorTokens,
      });
      if (salvaged) {
        notes.push(
          `salvage: over-budget CTA trimmed inside ${budget.minWords}–${budget.maxWords} words by dropping ${salvaged.dropped.join('/')} ("${spoken}" -> "${salvaged.text}"); no figure or anchor touched`
        );
        spoken = salvaged.text;
      }
    }
    if (!spoken) reasons.push('no voiceoverLine returned');
    else {
      const n = wordsOf(spoken).length;
      if (n > budget.maxWords) {
        reasons.push(`spoken line is ${n} words, hard maximum is ${budget.maxWords}`);
      }
      if (variant === 'verdict_5' && n < budget.minWords) {
        reasons.push(
          kind === 'cta'
            ? `spoken line is ${n} words, verdict budget is ${budget.minWords}–${budget.maxWords} (CTA arithmetic: follow spends 1 word, the verdict needs ${budget.minWords - 1}–${budget.maxWords - 1} more — shorter is a label)`
            : `spoken line is ${n} words, verdict budget is ${budget.minWords}–${budget.maxWords} (shorter is a label)`
        );
      }
      if (/\d/.test(spoken)) reasons.push('spoken line contains digits (voiceover spells figures out)');
      voiceoverLine = spoken;
    }
    if (proposed.onScreenCaption != null) {
      const caption = proposed.onScreenCaption.trim();
      const n = wordsOf(caption).length;
      if (caption && n >= spec.captionWords.min && n <= spec.captionWords.max && !isNounLabelCaption(caption)) {
        onScreenCaption = caption;
      } else if (caption && caption !== original.onScreenCaption.trim()) {
        notes.push(
          `proposed caption "${caption}" rejected (${n} words / noun-label check); original caption kept`
        );
      }
    }
  }

  const combined = `${voiceoverLine} ${onScreenCaption}`;
  const originalCombined = `${original.voiceoverLine} ${original.onScreenCaption}`;
  if (combined.trim() === originalCombined.trim()) {
    reasons.push('rewrite is identical to the original (no-op)');
  }
  if (/\[[^\]]+\]/.test(combined)) reasons.push('rewrite contains a placeholder bracket');

  // Buyer detail verbatim: anchors already in the scene must survive.
  for (const anchor of buyerVerbatimAnchors(buyerDetail, originalCombined)) {
    if (!combined.includes(anchor)) {
      reasons.push(`drops buyer-supplied "${anchor}" that was verbatim in the original scene`);
    }
  }

  // No invented numbers: digit tokens and number words must already
  // exist in the original scene or the buyer detail.
  const allowedDigits = new Set([
    ...digitTokens(originalCombined),
    ...digitTokens(buyerDetail ?? ''),
  ]);
  for (const token of digitTokens(combined)) {
    if (!allowedDigits.has(token)) reasons.push(`invents figure "${token}" (not in the scene or buyer detail)`);
  }
  const allowedWords = new Set(
    `${originalCombined} ${buyerDetail ?? ''}`.toLowerCase().match(/[a-z']+/g) ?? []
  );
  // Batch 16: spelling an allowed figure out is mechanical, not
  // invention — "40,000" in buyer detail allows "forty thousand" in
  // the spoken line (the digit-spelling salvage creates exactly
  // that). Only spelled forms of allowed digit tokens are added.
  for (const token of allowedDigits) {
    const spelled = spellOutDigitsInVoiceover(token);
    if (!spelled.unrepaired) {
      for (const w of spelled.text.toLowerCase().match(/[a-z']+/g) ?? []) allowedWords.add(w);
    }
  }
  for (const word of combined.toLowerCase().match(/[a-z']+/g) ?? []) {
    if (NUMBER_WORDS.has(word) && !allowedWords.has(word)) {
      reasons.push(`invents number word "${word}" (not in the scene or buyer detail)`);
    }
  }
  const claim = combined.match(INVENTED_CLAIM)?.[0];
  if (claim && !originalCombined.toLowerCase().includes(claim.toLowerCase())) {
    reasons.push(`invents trend/superlative claim "${claim}"`);
  }

  if (kind === 'cta') {
    if (!/\bfollow\b/i.test(combined)) reasons.push('CTA rewrite no longer says "follow"');
    if (/follow for more/i.test(combined)) reasons.push('CTA rewrite says the banned "follow for more"');
  }

  // Genuinely earn it: extended detector (batch 16 — novel vocabulary
  // in claim structure counts; hedges and keyword-stuffing veto even
  // when the gate detector would pass them), same surface, no
  // relabelling. Novel-only acceptance is noted, never hidden: the
  // rapid-list gate still reads the old way until it adopts this.
  if (reasons.length === 0) {
    const surfaceText = spec.stanceSurface === 'caption' ? onScreenCaption : voiceoverLine;
    const read = detectStanceVerdict(surfaceText);
    if (read.hedged) {
      reasons.push('line is hedged (maybe/might/could/somewhat) — a hedge takes no position and never counts as a verdict');
    } else if (read.keywordStuffed) {
      reasons.push('line is keyword-stuffed (judgement words piled up with no claim) — stacking markers is not a stance');
    } else if (spec.stanceSurface === 'caption') {
      if (!read.verdict || !read.completePhrase) {
        reasons.push('caption still does not read as a complete verdict phrase under the stance detector');
      } else if (read.novelOnly) {
        notes.push('verdict counts under extended stance vocabulary only; base detector does not count it — approval gate adopted the extended detector in batch 17 (divergence disclosed)');
      }
    } else if (!read.verdict) {
      reasons.push('spoken line still does not read as a verdict under the stance detector');
    } else if (read.novelOnly) {
      notes.push('verdict counts under extended stance vocabulary only; base detector does not count it — approval gate adopted the extended detector in batch 17 (divergence disclosed)');
    }
  }

  return reasons.length
    ? { ok: false, reasons: [...reasons, ...notes] }
    : { ok: true, value: { voiceoverLine, onScreenCaption, notes } };
}

/**
 * The approval-gate stance read. Batch 17: lintRapidListStance itself
 * uses the extended detector, so repair/audit/gate share one read —
 * a novel-but-real verdict is not rewritten into marker-speak and a
 * hedged/stuffed line is treated as a label everywhere. Divergence
 * vs the base detector rides on the lint result.
 */
function stanceOf<T extends StanceRepairScene>(config: RapidListConfig, scenes: T[]): RapidListStanceLint {
  const snapConfig = snapshotStanceConfig(config).config;
  const list = Array.isArray(scenes) ? scenes : [];
  return lintRapidListStance({
    variant: resolveRapidListVariant(snapConfig),
    verdictBudgetMode: snapConfig.verdictBudgetMode,
    points: list.map((sc, i) => ({
      index: i + 1,
      kind: i === list.length - 1 ? ('cta' as const) : ('point' as const),
      spokenLine: typeof safeRead(sc, 'voiceoverLine') === 'string'
        ? safeRead(sc, 'voiceoverLine') as string : '',
      label: typeof safeRead(sc, 'onScreenCaption') === 'string'
        ? safeRead(sc, 'onScreenCaption') as string : '',
    })),
  });
}

/**
 * Bounded targeted repair loop. See module header. The caller applies
 * result.scenes and pushes result.disclosures into generationRepairs;
 * the final stance read (result.after) is what the run record judges.
 */
export async function repairStanceFloor<T extends StanceRepairScene>(params: {
  config: RapidListConfig;
  scenes: T[];
  buyerDetail?: string;
  provider?: StanceRewriteProvider | null;
  trySpendQuota?: StanceRepairQuotaSpend;
  maxAttempts?: number;
  /** Batch 15: niche id or free text, for stance-grammar selection. */
  niche?: string;
}): Promise<StanceRepairResult<T>> {
  // Batch 110: snapshot params/scenes getter-safely, once.
  const configSnap = snapshotStanceConfig(safeRead(params, 'config'));
  const config = configSnap.config;
  const scenesRaw = safeRead(params, 'scenes');
  const buyerDetailRaw = safeRead(params, 'buyerDetail');
  const buyerDetail = typeof buyerDetailRaw === 'string'
    ? buyerDetailRaw : undefined;
  const providerRaw = safeRead(params, 'provider');
  const provider = typeof providerRaw === 'function'
    ? providerRaw as StanceRewriteProvider : null;
  const quotaRaw = safeRead(params, 'trySpendQuota');
  const trySpendQuota = typeof quotaRaw === 'function'
    ? quotaRaw as StanceRepairQuotaSpend : null;
  const maxAttemptsRaw = safeRead(params, 'maxAttempts');
  const nicheRaw = safeRead(params, 'niche');
  const nicheText = typeof nicheRaw === 'string' ? nicheRaw : undefined;
  let inputCorrupt = configSnap.threw
    || (buyerDetailRaw !== undefined && buyerDetailRaw !== null
      && typeof buyerDetailRaw !== 'string');
  // Scene references are kept (untouched scenes keep identity);
  // only their text is snapshotted for screening.
  const sceneTexts = (Array.isArray(scenesRaw) ? scenesRaw : [])
    .map((sc) => {
      const voice = safeField(sc, 'voiceoverLine');
      const caption = safeField(sc, 'onScreenCaption');
      if (voice.threw || caption.threw || !isRecord(sc)
        || typeof voice.value !== 'string'
        || typeof caption.value !== 'string') inputCorrupt = true;
      return {
        voiceoverLine: typeof voice.value === 'string' ? voice.value : '',
        onScreenCaption: typeof caption.value === 'string'
          ? caption.value : '',
      };
    });
  const sceneCopies = (Array.isArray(scenesRaw)
    ? [...scenesRaw] : []) as T[];
  const variant = resolveRapidListVariant(config);
  const spec = rapidListVariantSpec(variant);
  const budget = rapidListConfigWordBudget(config);
  const maxAttempts = Math.max(
    1,
    Math.min(STANCE_REPAIR_HARD_MAX_ATTEMPTS, Math.floor(
      typeof maxAttemptsRaw === 'number' && Number.isFinite(maxAttemptsRaw)
        ? maxAttemptsRaw : STANCE_REPAIR_DEFAULT_MAX_ATTEMPTS))
  );
  let scenes = sceneCopies;
  const before = stanceOf(config, scenes);
  const disclosures: string[] = [];
  const records: StanceRepairRecord[] = [];
  let attemptsUsed = 0;
  let providerCalls = 0;

  let divergenceDisclosed = false;
  const finish = (skippedReason?: StanceRepairResult<T>['skippedReason']): StanceRepairResult<T> => {
    const after = stanceOf(config, scenes);
    if (!divergenceDisclosed && (after.novelVerdictPoints > 0 || after.vetoedPoints > 0)) {
      divergenceDisclosed = true;
      disclosures.push(after.detectorDivergence);
    }
    return {
      scenes,
      before,
      after,
      floorMet: after.passed,
      gateVerdictPointsAfter: after.verdictPoints,
      baseVerdictPointsAfter: after.baseVerdictPoints,
      attemptsUsed,
      providerCalls,
      records,
      disclosures,
      ...(skippedReason ? { skippedReason } : {}),
    };
  };

  if (before.passed || scenes.length === 0) {
    return finish('already_passing');
  }
  const floorNote = `Stance repair: verdicts ${before.verdictPoints}/${before.totalPoints} below the ${Math.round(spec.stanceRatioFloor * 100)}% floor (${spec.label})`;
  // Batch 110 (WORST): screened/corrupt scene or buyer text
  // withholds the prompt whole — no provider call, no quota
  // spend, nothing quoted in the request object or disclosures.
  if (inputCorrupt
    || sceneTexts.some((sc) => stanceTextUnsafe(sc.voiceoverLine)
      || stanceTextUnsafe(sc.onScreenCaption))
    || (buyerDetail !== undefined && buyerDetail.trim() !== ''
      && stanceTextUnsafe(buyerDetail))) {
    disclosures.push(
      `${floorNote}; repair prompt withheld — scene/buyer text corrupt or carrying unsafe text, withheld generic and never quoted to a provider. No provider call or quota spend; script ships below floor disclosed, approval gate unchanged.`);
    return finish('prompt_withheld');
  }
  if (!provider) {
    disclosures.push(`${floorNote}; no rewrite provider supplied, repair skipped — script ships below floor as before, disclosed, approval gate unchanged.`);
    return finish('no_provider');
  }
  if (!trySpendQuota) {
    // Batch 13: aligned with first-second repair — a provider call
    // without budget accounting could draw the protected critique
    // reserve or spend a slot allocation reserved elsewhere. No
    // gate, no call; below floor ships disclosed, gate unchanged.
    disclosures.push(
      `${floorNote}; no quota gate supplied by caller — repair NOT attempted (unaccounted provider calls are not allowed under repair allocation). Script ships below floor as before, disclosed; approval gate unchanged.`
    );
    return finish('no_quota_gate');
  }

  const buyerUsedBefore = buyerDetail?.trim()
    ? buyerDetailUsed(buyerDetail, scenes.flatMap((s) => [s.voiceoverLine, s.onScreenCaption])).used
    : null;
  let previousRejections: string[] = [];
  let previousCategories: StanceRejectionCategory[] = [];
  const niche = resolveStanceNiche(nicheText);
  // Batch 15 density diagnosis in the run record: why below floor
  // (CTA denominator / labels / thin density), not just the ratio.
  disclosures.push(auditStanceDensity({ config, scenes, niche: nicheText }).disclosure);

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const current = stanceOf(config, scenes);
    if (current.passed) break;
    const nonVerdict = current.perPoint.filter((p) => !p.verdict);
    if (!nonVerdict.length) break;

    const directiveFor = (index: number) =>
      current.repairDirectives.find((d) => d.startsWith(`Point ${index}:`)) ??
      `Point ${index}: rewrite as a verdict.`;
    // Batch 15 priority: content points before the CTA (follow +
    // verdict in one short line is the hardest rewrite), closest
    // first (a caption already reading as a verdict, or a partial
    // signal, is nearer to landing). Primary = the points the
    // floor needs; the rest are buffer in the same call.
    const neededPoints = Math.max(
      1,
      Math.ceil(spec.stanceRatioFloor * current.totalPoints) - current.verdictPoints
    );
    const prioritised = [...nonVerdict].sort((a, b) => {
      const score = (p: typeof a) =>
        (p.kind === 'cta' ? 0 : 4) + (p.captionVerdict ? 2 : 0) + p.signals.length;
      return score(b) - score(a) || a.index - b.index;
    });
    const primaryIndexes = prioritised.slice(0, neededPoints).map((p) => p.index);
    const bufferIndexes = prioritised.slice(neededPoints).map((p) => p.index);
    const strategy: StanceRewriteRequest['strategy'] =
      attempt > 1 ? 'escalated_single_shape' : 'standard';
    const pointsToRewrite: StanceRewriteRequestPoint[] = prioritised.map((p) => ({
      index: p.index,
      kind: p.kind,
      voiceoverLine: scenes[p.index - 1].voiceoverLine,
      onScreenCaption: scenes[p.index - 1].onScreenCaption,
      directive: directiveFor(p.index),
    }));
    const keepPoints = current.perPoint
      .filter((p) => p.verdict)
      .map((p) => ({
        index: p.index,
        voiceoverLine: scenes[p.index - 1].voiceoverLine,
        onScreenCaption: scenes[p.index - 1].onScreenCaption,
      }));
    const request: StanceRewriteRequest = {
      attempt,
      niche,
      strategy,
      neededPoints,
      primaryIndexes,
      bufferIndexes,
      previousRejectionCategories: previousCategories,
      variant,
      surface: spec.stanceSurface,
      spokenWords: { min: budget.minWords, max: budget.maxWords },
      captionWords: { ...spec.captionWords },
      pointsToRewrite,
      keepPoints,
      buyerDetail: buyerDetail?.trim() || undefined,
      previousRejections,
      prompt: buildStanceRepairPrompt({
        variant,
        surface: spec.stanceSurface,
        spokenWords: { min: budget.minWords, max: budget.maxWords },
        captionWords: spec.captionWords,
        pointsToRewrite,
        keepPoints,
        buyerDetail,
        previousRejections,
        niche,
        strategy,
        primaryIndexes,
        bufferIndexes,
        previousRejectionCategories: previousCategories,
      }),
    };

    // Batch 110: a withheld prompt (screened previous
    // rejections/directives) spends no quota and calls no
    // provider — the request object is never sent.
    if (request.prompt === STANCE_REPAIR_PROMPT_WITHHELD) {
      disclosures.push(
        `${floorNote}; repair prompt withheld on attempt ${attempt} — unsafe/corrupt text withheld generic, never quoted to a provider. No provider call or quota spend; approval gate unchanged.`);
      return finish('prompt_withheld');
    }
    {
      let spend: { allowed: boolean; disclosure: string };
      try {
        const rawSpend = await trySpendQuota(attempt);
        const allowed = safeRead(rawSpend, 'allowed') === true;
        const disclosureRaw = safeRead(rawSpend, 'disclosure');
        spend = {
          allowed,
          disclosure: typeof disclosureRaw === 'string'
            && !stanceTextUnsafe(disclosureRaw)
            ? disclosureRaw.slice(0, 300) : 'quota read withheld',
        };
      } catch {
        spend = { allowed: false, disclosure: 'quota gate error withheld' };
      }
      if (!spend.allowed) {
        disclosures.push(
          `${floorNote}; repair skipped on attempt ${attempt} — generation lane exhausted (${spend.disclosure}). Script ships below floor as before, disclosed; gate unchanged.`
        );
        return finish('quota_denied');
      }
      disclosures.push(`Stance repair attempt ${attempt}: quota counted before provider call (${spend.disclosure}).`);
    }

    attemptsUsed = attempt;
    providerCalls += 1;
    let rewrites: StanceRewrite[];
    try {
      const raw = await provider(request);
      const rawRewrites = Array.isArray(raw) ? raw : safeRead(raw, 'rewrites');
      if (!Array.isArray(rawRewrites)) throw new Error('provider returned no rewrites array');
      rewrites = rawRewrites.slice(0, 100).map((rw) => ({
        index: safeRead(rw, 'index') as number,
        voiceoverLine: typeof safeRead(rw, 'voiceoverLine') === 'string'
          ? safeRead(rw, 'voiceoverLine') as string : undefined,
        onScreenCaption: typeof safeRead(rw, 'onScreenCaption') === 'string'
          ? safeRead(rw, 'onScreenCaption') as string : undefined,
        alternateVoiceoverLine:
          typeof safeRead(rw, 'alternateVoiceoverLine') === 'string'
            ? safeRead(rw, 'alternateVoiceoverLine') as string : undefined,
        alternateOnScreenCaption:
          typeof safeRead(rw, 'alternateOnScreenCaption') === 'string'
            ? safeRead(rw, 'alternateOnScreenCaption') as string : undefined,
      }));
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message.slice(0, 160) : 'error';
      const msg = stanceTextUnsafe(rawMsg) ? 'provider error withheld' : rawMsg;
      if (attempt < maxAttempts && !/429|RESOURCE_EXHAUSTED|quota/i.test(msg)) {
        // Batch 15: a transient provider error must not waste the
        // remaining bounded attempt(s); quota is re-counted by the
        // allocator before the retry call. Quota/429 errors never
        // retry — that would burn the lane it just exhausted.
        disclosures.push(
          `${floorNote}; repair provider failed on attempt ${attempt} (${msg}) — retrying within the bounded attempts, original lines kept so far.`
        );
        previousRejections = [`attempt ${attempt}: provider error (${msg})`];
        previousCategories = ['other'];
        continue;
      }
      disclosures.push(
        `${floorNote}; repair provider failed on attempt ${attempt} (${msg}) — original lines kept, script ships below floor as before, disclosed; gate unchanged.`
      );
      return finish('provider_error');
    }

    const allowedIndexes = new Set(nonVerdict.map((p) => p.index));
    const seen = new Set<number>();
    const attemptRejections: string[] = [];
    let acceptedThisAttempt = 0;
    for (const rewrite of rewrites) {
      const index = Math.round(Number(rewrite?.index));
      const originalScene = scenes[index - 1];
      if (!Number.isFinite(index) || !originalScene || !allowedIndexes.has(index) || seen.has(index)) {
        const reason = !originalScene
          ? `provider returned rewrite for unknown point ${Number.isInteger(index) && Math.abs(index) <= 1000 ? index : '(withheld)'}; rejected`
          : seen.has(index)
            ? `provider returned duplicate rewrite for point ${index}; duplicate rejected`
            : `provider tried to rewrite point ${index}, which already reads as a verdict; rejected (only non-verdict points may change)`;
        disclosures.push(`Stance repair attempt ${attempt}: ${reason}.`);
        attemptRejections.push(reason);
        continue;
      }
      seen.add(index);
      const kind = index === scenes.length ? ('cta' as const) : ('point' as const);
      let validated = validateStanceRewrite({
        config,
        index,
        kind,
        original: originalScene,
        proposed: rewrite,
        buyerDetail,
      });
      // Batch 15: alternate candidate, validated independently with
      // every hard rule (invented numbers / buyer anchors included).
      if (
        !validated.ok &&
        (rewrite.alternateVoiceoverLine?.trim() || rewrite.alternateOnScreenCaption?.trim())
      ) {
        const alt = validateStanceRewrite({
          config,
          index,
          kind,
          original: originalScene,
          proposed: {
            index,
            voiceoverLine: rewrite.alternateVoiceoverLine,
            onScreenCaption: rewrite.alternateOnScreenCaption,
          },
          buyerDetail,
        });
        if (alt.ok) {
          validated = {
            ok: true,
            value: {
              ...alt.value,
              notes: [
                `alternate candidate accepted after primary rejected (${validated.reasons.join('; ')})`,
                ...alt.value.notes,
              ],
            },
          };
        } else {
          validated = {
            ok: false,
            reasons: [
              ...validated.reasons.map((r) => `primary: ${r}`),
              ...alt.reasons.map((r) => `alternate: ${r}`),
            ],
          };
        }
      }
      if (!validated.ok) {
        records.push({
          index,
          attempt,
          before: { voiceoverLine: originalScene.voiceoverLine, onScreenCaption: originalScene.onScreenCaption },
          proposed: {
            voiceoverLine: rewrite.voiceoverLine
              && !stanceTextUnsafe(rewrite.voiceoverLine)
              ? rewrite.voiceoverLine : WITHHELD_TEXT,
            onScreenCaption: rewrite.onScreenCaption
              && !stanceTextUnsafe(rewrite.onScreenCaption)
              ? rewrite.onScreenCaption : WITHHELD_TEXT,
          },
          accepted: false,
          reasons: validated.reasons,
        });
        const reason = `point ${index} rewrite rejected: ${validated.reasons.join('; ')}`;
        disclosures.push(`Stance repair attempt ${attempt}: ${reason}; original line kept.`);
        attemptRejections.push(reason);
        continue;
      }
      // Global buyer-detail guard: a scene-local pass must not lose
      // the detail from the script as a whole (spelled figures etc.).
      const candidateScenes = scenes.map((sc, i) => {
        if (i !== index - 1) return sc;
        let copy: Record<string, unknown> = {};
        try { copy = { ...(sc as Record<string, unknown>) }; } catch { copy = {}; }
        return {
          ...copy,
          voiceoverLine: validated.value.voiceoverLine,
          onScreenCaption: validated.value.onScreenCaption,
        } as T;
      });
      if (
        buyerUsedBefore &&
        !buyerDetailUsed(buyerDetail!, candidateScenes.flatMap((s) => [s.voiceoverLine, s.onScreenCaption])).used
      ) {
        const reason = `point ${index} rewrite rejected: buyer detail would no longer appear in the script`;
        records.push({
          index,
          attempt,
          before: { voiceoverLine: originalScene.voiceoverLine, onScreenCaption: originalScene.onScreenCaption },
          proposed: {
            voiceoverLine: rewrite.voiceoverLine
              && !stanceTextUnsafe(rewrite.voiceoverLine)
              ? rewrite.voiceoverLine : WITHHELD_TEXT,
            onScreenCaption: rewrite.onScreenCaption
              && !stanceTextUnsafe(rewrite.onScreenCaption)
              ? rewrite.onScreenCaption : WITHHELD_TEXT,
          },
          accepted: false,
          reasons: [reason],
        });
        disclosures.push(`Stance repair attempt ${attempt}: ${reason}; original line kept.`);
        attemptRejections.push(reason);
        continue;
      }
      scenes = candidateScenes;
      acceptedThisAttempt += 1;
      records.push({
        index,
        attempt,
        before: { voiceoverLine: originalScene.voiceoverLine, onScreenCaption: originalScene.onScreenCaption },
        proposed: {
            voiceoverLine: rewrite.voiceoverLine
              && !stanceTextUnsafe(rewrite.voiceoverLine)
              ? rewrite.voiceoverLine : WITHHELD_TEXT,
            onScreenCaption: rewrite.onScreenCaption
              && !stanceTextUnsafe(rewrite.onScreenCaption)
              ? rewrite.onScreenCaption : WITHHELD_TEXT,
          },
        accepted: true,
        reasons: validated.value.notes,
      });
      disclosures.push(
        `Stance repair attempt ${attempt}: point ${index} rewritten and re-linted as a verdict — voice "${originalScene.voiceoverLine}" -> "${validated.value.voiceoverLine}", caption "${originalScene.onScreenCaption}" -> "${validated.value.onScreenCaption}"${validated.value.notes.length ? ` (${validated.value.notes.join('; ')})` : ''}.`
      );
    }
    for (const p of nonVerdict) {
      if (!seen.has(p.index)) {
        disclosures.push(`Stance repair attempt ${attempt}: provider returned no rewrite for non-verdict point ${p.index}; original line kept.`);
        attemptRejections.push(`point ${p.index}: no rewrite returned`);
      }
    }
    previousRejections = attemptRejections;
    previousCategories = classifyStanceRejection(attemptRejections);
    const now = stanceOf(config, scenes);
    disclosures.push(
      `Stance repair attempt ${attempt} re-lint: verdicts ${now.verdictPoints}/${now.totalPoints} (${Math.round(now.ratio * 100)}%, floor ${Math.round(spec.stanceRatioFloor * 100)}%)${now.passed ? ' — floor met' : ' — still below floor'}; ${acceptedThisAttempt} rewrite(s) accepted.`
    );
    if (now.passed) break;
  }

  const after = stanceOf(config, scenes);
  if (!after.passed) {
    disclosures.push(
      `${floorNote}; after ${attemptsUsed} bounded repair attempt(s) verdicts are ${after.verdictPoints}/${after.totalPoints} — still below floor. Script ships disclosed as before; stance gate unchanged, approval still gated.`
    );
  }
  return finish();
}
