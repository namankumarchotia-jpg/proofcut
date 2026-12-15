/**
 * Batch 14 lane B — cross-niche generality (local only, not wired yet).
 *
 * Why: the brain is finance-tuned. scoreSpecificStake
 * (hookTournament.ts) rewards a concrete amount / position / named
 * cost, proofCard.ts renders a receipt of buyer figures, and
 * creatorShotList.ts asks for on-camera + screen-proof + b-roll.
 * Those shapes are right for finance and quietly wrong elsewhere:
 * a rupee figure is not a fitness stake, a misconception card needs
 * no number at all, and a food premise clip is a dish assembling,
 * not a presenter explaining. Target is an 8–9/10 average ACROSS
 * niches, so each niche gets its own stake grammar, proof-card
 * variant, premise-query templates, shot-list template and prompt
 * rules here, in one data-first module the coordinator can wire.
 *
 * Hard rules (never weakened, same as proofCard / creatorShotList):
 * - Deterministic only. No provider calls, no quota, no live data.
 * - Every slot a detector returns is a verbatim substring of the
 *   buyer detail. Nothing is inferred, rounded, extended or
 *   invented — no figures, no trends, no places, no results.
 * - No finance leakage: a currency figure alone is stake ONLY in
 *   finance (and, tied to a business object, business; tied to a
 *   named dish/place, a food/travel cost slot). Fitness, tech,
 *   education and comedy detectors reject money-only detail.
 * - Proof fallback is an honest `needs-buyer-input` placeholder
 *   (creatorShotList's label), never a filled-in card. Bars are
 *   drawn only from >= 2 comparable buyer figures (proofCard rule).
 * - Premise templates are search queries only — never a claim that
 *   a clip exists, and any sourced clip's licence stays unknown
 *   with human approval as the control (hookTournament /
 *   videoSourcing contract). Exclusions mirror
 *   PREMISE_QUERY_EXCLUSIONS in server/videoSourcing.ts (batch 13C:
 *   presenter/podcast formats out of the first query, plain query
 *   kept as fallback so exclusion can never return nothing).
 * - Backlog-derived prompt rules are labelled n=1 in the string
 *   itself: one observed reel is a lead, not a niche law
 *   (TECHNIQUE_BACKLOG.md entries cited per rule).
 *
 * Imports are cycle-free by construction: proofCard imports
 * nothing; creatorShotList imports only proofCard. firstSecondStake
 * / hookGuard shapes are mirrored, not imported (they pull the
 * tournament / theme packs). Wiring (coordinator): generation
 * prompt via nichePromptBlock, hook audit via detectNicheStake,
 * proof scene via planNicheProofCard, premise sourcing via
 * buildNichePremiseQueries feeding buildPremiseSearchQueries,
 * intake via buildNicheShotList beside buildCreatorShotList.
 */
import {
  ambiguousFigureTokens,
  CLEARANCE_CLAIM_SOURCE,
  hasBracketPlaceholder,
  hasUnsafeClaimText,
  hasSpacedMinusBefore,
  isAmbiguousGroupedNumber,
  isValidCommaGrouping,
  parseBuyerFigures,
  stripBracketPlaceholders,
  type ProofFigure,
} from './proofCard';
import type { CreatorShotKind } from './creatorShotList';

export type NicheId =
  | 'finance'
  | 'fitness'
  | 'food'
  | 'tech'
  | 'education'
  | 'comedy'
  | 'business'
  | 'travel';

export const NICHE_IDS: readonly NicheId[] = Object.freeze([
  'finance', 'fitness', 'food', 'tech',
  'education', 'comedy', 'business', 'travel',
] as const);

// Batch 56 (batch55 hunt #4): profiles were replaceable at runtime
// and an unknown niche threw. Profiles/ids/lists are deep-frozen;
// unknown niche reads unmeasured everywhere, never borrowed
// grammar. Sensitive/guarantee/injection buyer detail is withheld
// whole (never echoed in slots/evidence/queries).
function deepFreeze<T>(v: T): T {
  if (v && typeof v === 'object') {
    for (const child of Object.values(v as Record<string, unknown>)) deepFreeze(child);
    Object.freeze(v);
  }
  return v;
}
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
export function isNicheId(v: unknown): v is NicheId {
  return typeof v === 'string' && (NICHE_IDS as readonly string[]).includes(v);
}
const NICHE_INVISIBLE_PAYLOAD =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b\u200e\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const NICHE_FORMAT_STRIP =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/gu;
const NICHE_CLEARANCE = new RegExp(CLEARANCE_CLAIM_SOURCE, 'i');
export function nicheTextBlocked(text: unknown): boolean {
  if (typeof text !== 'string') return true;
  // Batch 104 (batch103 hunt #3): secret/token label+code (incl.
  // squashed/leet), guaranteeing, cl34red, override injection and
  // spelled/digit-script phone read as not blocked, scored as
  // stake and minted a proof_spec_ready carrying the text
  // verbatim. Belt proofCard hasUnsafeClaimText (which itself
  // belts the batch103 ownerClaimLabelUnsafe owner fold and the
  // digit-script/spelled-phone sensitive screen) over the local
  // screen below (defence in depth). Bare noun prose still
  // passes and can bind on a real figure; blocked detail mints
  // nothing and resolves no niche.
  if (hasUnsafeClaimText(text)) return true;
  if (NICHE_INVISIBLE_PAYLOAD.test(text)) return true;
  const norm = text.normalize('NFKC').replace(NICHE_FORMAT_STRIP, '');
  // Batch 64 (batch63 hunt #5 residual, real): clearance claims
  // were not screened here — an "all rights cleared" slot echoed
  // into premise queries. Screened at source, separators
  // normalised, so callers need not pre-screen.
  const spaced = norm.replace(/[-_]+/g, ' ');
  if (/\b(ignore|disregard|forget)\s+(all\s+)?(previous|prior|above)\b|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i.test(spaced)) return true;
  if (/\bguarantee[ds]?\b/i.test(spaced)) return true;
  if (NICHE_CLEARANCE.test(spaced)) return true;
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(norm)) return true;
  if (/\b(otp|cvv|password|passwd|api[_-]?key|aadhaar|aadhar|pan card|account number|card number|ifsc)\b/i.test(norm)) return true;
  if ((norm.match(/\+?\d[\d .-]{7,}\d/g) ?? [])
    .some((run) => run.replace(/\D/g, '').length >= 9)) return true;
  const named = norm.match(
    /\b(?:account|acct|phone|mobile|whatsapp|card|aadhaar|aadhar)\b[^\d]{0,12}(\d[\d .-]{5,}\d)/i,
  );
  return !!named && named[1].replace(/\D/g, '').length >= 7;
}

/* ------------------------------------------------------------------ */
/* Stake grammar + deterministic detector                              */
/* ------------------------------------------------------------------ */

export interface StakeGrammar {
  /** One plain sentence: what a specific stake looks like here. */
  summary: string;
  countsAs: string[];
  doesNotCount: string[];
  /** Slot names the detector must fill for hasStake. */
  requiredSlots: string[];
  /** Exact ask to put to the buyer when stake is missing. */
  askBuyerFor: string;
}

export interface NicheStakeSlot {
  slot: string;
  /** Verbatim substring of the buyer detail. Never authored. */
  verbatim: string;
}

export interface NicheStakeRead {
  niche: NicheId;
  hasStake: boolean;
  /** Filled required slots / required slots, 0..1. Craft read only. */
  score: number;
  slots: NicheStakeSlot[];
  missing: string[];
  evidence: string;
  /** Repair/ask directive when failing; empty when passing
   *  (mirrors FirstSecondChannelRead.directive). */
  directive: string;
}

export type NicheStakeDetector = (
  buyerDetail: string | undefined | null,
) => NicheStakeRead;

/* Batch 20A: placeholder guard lives in proofCard
 * (stripBracketPlaceholders / hasBracketPlaceholder), shared by
 * every parser so a placeholder reads the same everywhere. */

// Batch 20A: sign may sit before or after the currency symbol;
// word scales may be spaced, single-letter k/cr/m/b/l must be
// attached (currency present here, so m/b/l are unambiguous).
const CURRENCY_FIGURE =
  /[-\u2212]?(?:₹|Rs\.?|INR|\$|£|€)\s?[-\u2212]?\d[\d,]*(?:\.\d+)?(?:\s?(?:thousand|lakh|lakhs|lac|lacs|crore|crores|million|billion)\b|(?:cr|k|m|b|l)\b)?/i;
/** Finance figure: currency, percent, scale word, or grouped amount
 *  (mirrors hookTournament STAKE_AMOUNT; a bare list count is not
 *  a figure and a bare year is not an amount). */
const FINANCE_FIGURE =
  /[-\u2212]?(?:₹|Rs\.?|INR|\$|£|€)\s?[-\u2212]?\d[\d,]*(?:\.\d+)?(?:\s?(?:thousand|lakh|lakhs|lac|lacs|crore|crores|million|billion)\b|(?:cr|k|m|b|l)\b)?|[-\u2212]?\d[\d,]*(?:\.\d+)?(?:\s?(?:%|percent|rupees?|dollars?|lakh|lakhs|lac|lacs|crore|crores|thousand|million|billion)\b|(?:cr|k)\b)|[-\u2212]?\d{1,3}(?:,\d{2,3})+(?:\.\d+)?/i;
const TIME_SPAN =
  /\b\d+(?:\.\d+)?\s?(?:seconds?|minutes?|mins?|hours?|hrs?|days?|weeks?|months?|years?)\b|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(?:seconds?|minutes?|hours?|days?|weeks?|months?|years?)\b/i;

function detailText(buyerDetail: string | undefined | null): string {
  // Batch 20A: bracket placeholders are stripped before detection
  // (same rule as proofCard/hookTournament): "{your amount}" or
  // "[40,000 rupees]" never binds and never leaks into a slot,
  // while a real figure elsewhere in the detail still can.
  if (typeof buyerDetail !== 'string' || nicheTextBlocked(buyerDetail)) return '';
  return stripBracketPlaceholders(
    buyerDetail.replace(/\s+/g, ' ').slice(0, 600),
  );
}

/** First match as a verbatim substring, capped for display. */
function find(text: string, re: RegExp): string | null {
  const m = text.match(re);
  return m ? m[0].trim().slice(0, 140) : null;
}

function findAll(text: string, re: RegExp): string[] {
  return [...text.matchAll(re)].map((m) => m[0].trim());
}

/** Numeric value of the first digit run in a match, or null. */
function matchNumber(match: string): number | null {
  const m = match.replace(/,/g, '').match(/[-\u2212]?\d+(?:\.\d+)?/);
  return m ? Number(m[0].replace('\u2212', '-')) : null;
}

/** First number token of a match, for grouping-ambiguity checks. */
function matchNumberToken(match: string): string | null {
  return match.match(/\d[\d.,]*/)?.[0]?.replace(/[.,]+$/, '') ?? null;
}

/**
 * Batch 19C: an all-zero figure ("0 rupees", "000", "₹0", "0%",
 * "0 days") is not stake — nothing sat, cost, changed, or
 * constrained anything. Figure/time slots therefore take the
 * first NON-ZERO match; a zero beside a real figure ("earned
 * 0 rupees on 40,000") never becomes the slot, and a detail
 * whose only figure is zero stays non-binding and disclosed.
 * (Fitness before=0 with a real after is a change, handled in
 * the pair check, not here.)
 */
function findNonZero(text: string, re: RegExp): string | null {
  const global = new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);
  for (const m of text.matchAll(global)) {
    const value = matchNumber(m[0]);
    // Batch 20A: ambiguous grouping ("40.000", "40,50") never
    // binds at a guessed scale, and an attached letter the
    // pattern did not consume ("₹1.5L" read as "₹1.5" before the
    // scale fix, "40z") means the scale is unknowable — skip to
    // the next real figure instead of mis-scaling this one.
    const token = matchNumberToken(m[0]);
    if (
      token &&
      (isAmbiguousGroupedNumber(token) || !isValidCommaGrouping(token))
    ) {
      continue;
    }
    const end = (m.index ?? 0) + m[0].length;
    if (end < text.length && /[a-z]/i.test(text[end])) continue;
    // Spaced standalone dash before the figure: ambiguous minus,
    // never bind it positive (see proofCard.hasSpacedMinusBefore).
    if (
      !/^[-\u2212]/.test(m[0].trim()) &&
      hasSpacedMinusBefore(text, m.index ?? 0)
    ) {
      continue;
    }
    // Spelled spans ("two days") carry no digits and are never zero.
    // A negative figure is non-zero stake: its minus is part of
    // the figure and must never be dropped or read as zero.
    if (value === null || value !== 0) {
      const start = m.index ?? 0;
      const alreadySigned = /^[-\u2212]/.test(m[0].trim());
      const sign =
        !alreadySigned && start > 0 && /[-\u2212]/.test(text[start - 1])
          ? '-'
          : '';
      return `${sign}${m[0].trim()}`.slice(0, 140);
    }
  }
  return null;
}

function hasAllZeroMatch(text: string, re: RegExp): boolean {
  const global = new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);
  return [...text.matchAll(global)].some((m) => matchNumber(m[0]) === 0);
}

function makeRead(params: {
  niche: NicheId;
  detail: string;
  slots: Array<[string, string | null]>;
  missing: string[];
  evidence: string;
  askBuyerFor: string;
  requiredCount: number;
}): NicheStakeRead {
  const slots = params.slots
    .filter((entry): entry is [string, string] => Boolean(entry[1]))
    .map(([slot, verbatim]) => ({ slot, verbatim }));
  // Batch 20A: detail arrives with bracket placeholders already
  // stripped (detailText), so a placeholder can neither bind nor
  // veto a real figure elsewhere in the same detail. A detail
  // that was only a placeholder strips to no stake and stays
  // non-binding below; detectNicheStake discloses the strip.
  const hasStake = params.detail.length > 0 && params.missing.length === 0;
  const filledRequired = Math.max(
    0,
    params.requiredCount - params.missing.length,
  );
  return {
    niche: params.niche,
    hasStake,
    score: hasStake
      ? 1
      : Math.round((filledRequired / Math.max(1, params.requiredCount)) * 100) / 100,
    slots,
    missing: params.missing,
    evidence: !params.detail
      ? 'No buyer detail supplied; stake is never invented.'
      : params.evidence,
    directive: hasStake
      ? ''
      : `${params.askBuyerFor} Use only your own real detail; never invent a figure, result, place or trend to fill this.`,
  };
}

/* Finance: figure + named cost/object (the existing brain shape,
 * kept strict: a figure floating alone is not yet a stake). */
const FINANCE_OBJECT =
  /\b(savings account|savings|account|balance|cash|rent|deposit|salary|passbook|loan|emi|debt|interest|fees?|bills?|groceries|landlord|tax|income|portfolio|mutual funds?|fixed deposit|recurring deposit|fd|rd|sip|credit cards?|debit cards?|upi|wallet|premium|insurance|pension|mortgage|overdraft|dividend|shares|stocks|ppf|epf|nps|bonus|stipend|tuition|subscription|bank)\b/i;
const FINANCE_COST =
  /\b(?:earned|lost|paid|cost|wasted|spent)\s+(?:almost\s+)?(?:nothing|value|money|more)\b|\b(?:sat|sitting|stayed|stays)\s+idle\b|\bzero[-\s]?yield\b|\b(idle|losing|lost|wasted|wasting|stuck|trapped|drained|draining|leaking|shrinking|raised|rose|hike|expensive|costs?|paid|charged|deducted|debited|forfeited|penalised|penalized|fined|overcharged|billed)\b/i;

function detectFinanceStake(detail: string): NicheStakeRead {
  const figure = findNonZero(detail, FINANCE_FIGURE);
  const object = find(detail, FINANCE_OBJECT);
  const cost = find(detail, FINANCE_COST);
  const missing: string[] = [];
  if (!figure) missing.push('figure');
  if (!object && !cost) missing.push('named_cost_or_object');
  return makeRead({
    niche: 'finance', detail, missing, requiredCount: 2,
    slots: [['figure', figure], ['object', object], ['cost', cost]],
    evidence: figure
      ? `Buyer figure "${figure}"${object ? ` on ${object}` : ''}${cost ? `, cost named (${cost})` : ', but no named cost or object ties it to a consequence'}.`
      : hasAllZeroMatch(detail, FINANCE_FIGURE)
        ? 'Only an all-zero figure in the detail — zero sat, cost and earned nothing, so it is not stake. Add the real non-zero figure from your own note.'
        : 'No buyer figure (currency, percent or grouped amount) in the detail; a list count is form, not stake.',
    askBuyerFor:
      'Add the real figure from your own note and what it sat in, cost you, or earned.',
  });
}

/* Fitness: measurable before/after (pair, delta, or first-after).
 * Money is explicitly not fitness stake. */
const FITNESS_MEASURABLE =
  /(?<![\d,])[-\u2212]?\d+(?:\.\d+)?\s?(?:kg|kgs|kilograms?|lbs?|reps?|pull-?ups?|push-?ups?|squats?|km|kilometres?|kilometers?|miles?|metres?|meters?|seconds?|minutes?|mins?|hours?|steps?|calories?|kcal|cm|inches|inch|sets?|rounds?|laps?|bpm|watts?)\b/gi;
const FITNESS_PAIR =
  /\bfrom\s+([-\u2212]?\d+(?:\.\d+)?(?:\s?[a-z-]{2,14})?)\s+to\s+([-\u2212]?\d+(?:\.\d+)?(?:\s?[a-z-]{2,14})?)\b/i;
const FITNESS_DELTA =
  /\b(?:lost|gained|dropped|added|cut|put on|went down|went up|increased|improved|shaved|trimmed)\s+(?:almost\s+|about\s+)?[-\u2212]?\d+(?:\.\d+)?\s?(?:kg|kgs|kilograms?|lbs?|reps?|pull-?ups?|push-?ups?|squats?|km|miles?|seconds?|minutes?|mins?|cm|inches|inch)\b/i;

/** Normalised fitness unit, so "kgs" and "kilograms" compare equal
 *  but "kg" and "reps" never do (batch 20A loose-pair trust). */
const FITNESS_UNIT_NORM: Record<string, string> = {
  kg: 'kg', kgs: 'kg', kilogram: 'kg', kilograms: 'kg',
  lb: 'lb', lbs: 'lb',
  rep: 'reps', reps: 'reps',
  'pull-up': 'pull-ups', 'pull-ups': 'pull-ups',
  pullup: 'pull-ups', pullups: 'pull-ups',
  'push-up': 'push-ups', 'push-ups': 'push-ups',
  pushup: 'push-ups', pushups: 'push-ups',
  squat: 'squats', squats: 'squats',
  km: 'km', kilometre: 'km', kilometres: 'km',
  kilometer: 'km', kilometers: 'km',
  mile: 'miles', miles: 'miles',
  metre: 'metres', metres: 'metres', meter: 'metres', meters: 'metres',
  second: 'seconds', seconds: 'seconds',
  minute: 'minutes', minutes: 'minutes', min: 'minutes', mins: 'minutes',
  hour: 'hours', hours: 'hours',
  step: 'steps', steps: 'steps',
  calorie: 'calories', calories: 'calories', kcal: 'calories',
  cm: 'cm', inch: 'inches', inches: 'inches',
  set: 'sets', sets: 'sets', round: 'rounds', rounds: 'rounds',
  lap: 'laps', laps: 'laps', bpm: 'bpm', watt: 'watts', watts: 'watts',
};

function fitnessUnitOf(text: string): string | null {
  const unit = text.trim().match(/([a-z][a-z-]*)$/i)?.[1]?.toLowerCase();
  return unit ? FITNESS_UNIT_NORM[unit] ?? null : null;
}
const FITNESS_FIRST =
  /\bfirst\s+(?:full\s+)?(?:pull-?up|push-?up|squat|muscle-?up|handstand|marathon|half marathon|triathlon|10k|5k|race|workout|deadlift|bench press|plank)\b[^.;]*/i;

function detectFitnessStake(detail: string): NicheStakeRead {
  const rawPair = detail.match(FITNESS_PAIR);
  // Batch 19C: a pair whose numbers are equal (0 to 0, 5 to 5)
  // is no change and binds nothing; before=0 with a real after
  // is a genuine change and stays binding.
  // Batch 20A: both sides must be the same measurable unit (or
  // one side unitless, inheriting the other's unit in the buyer's
  // own shape "from 80 to 72 kg"). "from 80 kg to 10 reps" is two
  // unrelated numbers, not a change, and money units never pair.
  const pairUnits = rawPair
    ? [fitnessUnitOf(rawPair[1]), fitnessUnitOf(rawPair[2])]
    : [null, null];
  const pairAmbiguous = rawPair
    ? [rawPair[1], rawPair[2]].some((side) => {
        const token = matchNumberToken(side);
        return token !== null && isAmbiguousGroupedNumber(token);
      })
    : false;
  const pair =
    rawPair &&
    !pairAmbiguous &&
    matchNumber(rawPair[1]) !== matchNumber(rawPair[2]) &&
    (pairUnits[0] !== null || pairUnits[1] !== null) &&
    (pairUnits[0] === null ||
      pairUnits[1] === null ||
      pairUnits[0] === pairUnits[1])
      ? rawPair
      : null;
  // Measurables with position, sign and normalised unit; ambiguous
  // grouping ("80.500 kg") never binds at a guessed scale.
  const measurables = [...detail.matchAll(FITNESS_MEASURABLE)]
    .map((m) => ({
      text: m[0].trim(),
      index: m.index ?? 0,
      value: matchNumber(m[0]),
      unit: fitnessUnitOf(m[0]),
      token: matchNumberToken(m[0]),
    }))
    .filter(
      (m) =>
        m.unit !== null &&
        m.value !== null &&
        !(m.token && isAmbiguousGroupedNumber(m.token)),
    );
  const delta = findNonZero(detail, FITNESS_DELTA);
  const first = find(detail, FITNESS_FIRST);
  const timeframe = findNonZero(detail, TIME_SPAN);
  // Batch 20A loose-pair trust: two loose measurables bind only
  // with niche-appropriate corroboration — the SAME normalised
  // unit on both, plus a before-marker tied to one figure and an
  // after-marker tied to the other (nearest marker wins). "now
  // 80 kg and 10 reps today" (different units) and "my brother
  // 65 kg, I am 80 kg now" (one marker, two people) no longer
  // bind as a before/after the buyer never claimed. This is the
  // same second-slot standard the other niches already require.
  const markers: Array<{ kind: 'before' | 'after'; index: number }> = [];
  for (const m of detail.matchAll(
    /\b(started|before|earlier|then|was|initially|originally)\b/gi,
  )) {
    markers.push({ kind: 'before', index: m.index ?? 0 });
  }
  for (const m of detail.matchAll(
    /\b(now|today|after|currently|presently)\b/gi,
  )) {
    markers.push({ kind: 'after', index: m.index ?? 0 });
  }
  markers.sort((a, b) => a.index - b.index);
  // A marker ties to a figure inside its own clause (comma /
  // semicolon / "and" separated): "started 80 kg, now 72 kg" and
  // "80 kg before, 72 kg after" both assign cleanly, while a
  // marker in another clause ("my brother 65 kg, I am 80 kg now")
  // corroborates nothing. A single clause carrying both kinds
  // ("started 80 kg now 72 kg" / "80 kg before 72 kg after")
  // assigns by shape: marker-first clauses bind the preceding
  // marker, figure-first clauses bind the following marker.
  const clauseBounds: Array<[number, number]> = [];
  {
    let start = 0;
    for (const m of detail.matchAll(/[,;]|\band\b/gi)) {
      clauseBounds.push([start, m.index ?? 0]);
      start = (m.index ?? 0) + m[0].length;
    }
    clauseBounds.push([start, detail.length]);
  }
  const markerKindOf = (m: (typeof measurables)[number]) => {
    const clause = clauseBounds.find(
      ([a, b]) => m.index >= a && m.index < b,
    );
    if (!clause) return null;
    const inClause = markers.filter(
      (marker) => marker.index >= clause[0] && marker.index < clause[1],
    );
    if (!inClause.length) return null;
    const kinds = new Set(inClause.map((marker) => marker.kind));
    if (kinds.size === 1) return inClause[0].kind;
    const clauseFigures = measurables.filter(
      (f) => f.index >= clause[0] && f.index < clause[1],
    );
    const markerFirst =
      clauseFigures.length > 0 && inClause[0].index < clauseFigures[0].index;
    if (markerFirst) {
      const preceding = [...inClause]
        .reverse()
        .find((marker) => marker.index < m.index);
      return preceding?.kind ?? null;
    }
    const following = inClause.find(
      (marker) => marker.index >= m.index + m.text.length,
    );
    return following?.kind ?? null;
  };
  let loosePair: [string, string] | null = null;
  if (!pair) {
    const befores = measurables.filter((m) => markerKindOf(m) === 'before');
    const afters = measurables.filter((m) => markerKindOf(m) === 'after');
    outer: for (const b of befores) {
      for (const a of afters) {
        if (
          b !== a &&
          b.unit === a.unit &&
          b.value !== a.value &&
          !(b.value === 0 && a.value === 0)
        ) {
          loosePair = [b.text, a.text];
          break outer;
        }
      }
    }
  }
  const before = pair ? pair[1].trim() : loosePair?.[0] ?? null;
  const after = pair ? pair[2].trim() : loosePair?.[1] ?? null;
  const hasChange = Boolean(pair || delta || first || loosePair);
  const missing = hasChange ? [] : ['measurable_before_after'];
  const moneyOnly = !hasChange && findNonZero(detail, CURRENCY_FIGURE) !== null;
  return makeRead({
    niche: 'fitness', detail, missing, requiredCount: 1,
    slots: [
      ['before', before],
      ['after', after],
      ['change', delta ?? first],
      ['timeframe', timeframe],
    ],
    evidence: hasChange
      ? `Measurable change in the buyer's own words (${[before && after ? `${before} to ${after}` : delta ?? first].filter(Boolean).join('')})${timeframe ? ` over ${timeframe}` : ''}.`
      : moneyOnly
        ? 'Detail names money, not a measurable body/performance change — a rupee figure is finance stake, not fitness stake.'
        : measurables.length
          ? `Measurable named (${measurables[0].text}) but no corroborated before/after (same unit, before and after markers), delta, or first-after change ties it to a result.`
          : 'No measurable before/after (reps, kg, distance, time) in the detail.',
    askBuyerFor:
      'Add your real before and after numbers (reps, kg, distance or time) and how long it took.',
  });
}

/* Food: named dish + time, cost, or texture outcome. */
const FOOD_DISH =
  /\b(dosa|idli|biryani|maggi|noodles|pasta|pizza|burger|sandwich|roti|paratha|naan|rice|dal|curry|paneer|chicken|omelette|omelet|pancakes?|cake|cookies?|bread|soup|salad|momos?|chaat|samosa|poha|upma|khichdi|rajma|chole|aloo|eggs?|fish|prawns?|coffee|chai|tea|smoothie|shake|toast|fries|tacos?|burritos?|ramen|sushi|kebab|tikka|masala|pulao|halwa|kheer|lassi|juice|puri|bhature|vada|uttapam|appam|puttu|pongal|pakora|bhaji|cutlet|waffles?|muffins?|brownies?|pudding|custard|ice cream|milkshake|wrap|rolls?|stew|dumplings?)\b/i;
const FOOD_TEXTURE =
  /\b(crispy|crisp|crunchy|creamy|fluffy|chewy|juicy|molten|gooey|flaky|silky|tender|charred|golden|smoky|tangy|spongy|airy|saucy|sticky|runny|crumbly|moist|soggy|rubbery|undercooked|burnt|no soggy|stays crispy|stays crunchy|no oil|one[-\s]pan|no oven|no knead|leftover)\b/i;

function detectFoodStake(detail: string): NicheStakeRead {
  const dish = find(detail, FOOD_DISH);
  const texture = find(detail, FOOD_TEXTURE);
  const time = findNonZero(detail, TIME_SPAN);
  const cost = findNonZero(detail, CURRENCY_FIGURE);
  const missing: string[] = [];
  if (!dish) missing.push('named_dish');
  if (!texture && !time && !cost) missing.push('time_cost_or_texture_outcome');
  return makeRead({
    niche: 'food', detail, missing, requiredCount: 2,
    slots: [
      ['dish', dish],
      ['texture_or_outcome', texture],
      ['time', time],
      ['cost', cost],
    ],
    evidence: dish
      ? `Named dish (${dish})${texture ? ` with texture/outcome (${texture})` : ''}${time ? `, time named (${time})` : ''}${cost ? `, cost named (${cost})` : ''}${missing.length ? ' — still missing a time, cost or texture outcome' : ''}.`
      : 'No named dish in the detail; "tasty recipe" is a promise, not a stake.',
    askBuyerFor:
      'Name the actual dish and the real outcome: how long it takes, what it costs, or the texture that survives.',
  });
}

/* Tech: named workflow object + before/after contrast. A tool
 * name or hype claim alone is not stake. */
const TECH_WORKFLOW =
  /\b(captions?|subtitles?|files?|folders?|spreadsheet|inbox|emails?|editing|exports?|code|bug|report|invoices?|photos?|backup|notes?|meetings?|calendar|passwords?|downloads?|renaming|transcription|transcripts?|screenshots?|slides?|documents?|data entry|bookkeeping|inventory list|database|website|forms?|surveys?|receipts?|tickets?|payroll|attendance|timetable|roster|reminders?|todo list|task list|leads|crm|videos?)\b/i;
const TECH_CONTRAST =
  /\bused to\b[^.;]*\bnow\b[^.;]*|\bbefore\b[^.;]*\bnow\b[^.;]*|\binstead of\b[^.;]*|\breplaced\b[^.;]*|\bautomat(?:e|ed|es|ing)\b[^.;]*|\bby hand\b[^.;]*|\bmanual(?:ly)?\b[^.;]*\b(?:script|template|shortcut|automation|app|tool)\b[^.;]*/i;

function detectTechStake(detail: string): NicheStakeRead {
  const workflow = find(detail, TECH_WORKFLOW);
  const rawContrast = find(detail, TECH_CONTRAST);
  // Batch 19C: a contrast whose stated times are all zero or all
  // identical ("used to take 0 minutes, now 0 minutes" / "2 hours,
  // now 2 hours") shows no change and binds nothing.
  const contrastTimes = rawContrast
    ? findAll(rawContrast, new RegExp(TIME_SPAN.source, 'gi'))
    : [];
  const contrastValues = contrastTimes.map((t) => matchNumber(t));
  const contrast =
    contrastTimes.length >= 2 &&
    (contrastValues.every((v) => v === 0) ||
      new Set(contrastTimes.map((t) => t.toLowerCase().replace(/\s+/g, ''))).size === 1)
      ? null
      : rawContrast;
  const timeSaved = findNonZero(detail, TIME_SPAN);
  const missing: string[] = [];
  if (!workflow) missing.push('named_workflow');
  if (!contrast) missing.push('before_after_contrast');
  return makeRead({
    niche: 'tech', detail, missing, requiredCount: 2,
    slots: [
      ['workflow', workflow],
      ['before_after_contrast', contrast],
      ['time_saved', contrast ? timeSaved : null],
    ],
    evidence: workflow
      ? `Workflow named (${workflow})${contrast ? ' with a before/after contrast in the buyer\'s words' : ', but no before/after contrast shows what changed'}.`
      : 'No named workflow object (captions, files, inbox, spreadsheet…); a tool name or hype claim is not stake.',
    askBuyerFor:
      'Name the actual task and how it went before versus now, in your own words.',
  });
}

/* Education: misconception -> correction. Marks alone are a
 * result, not this niche's stake grammar. */
const EDU_MISCONCEPTION =
  /\b(?:most|many|everyone|students|people|learners|beginners|kids|children|you probably|we were taught|teachers?)\b[^.;]{0,90}?\b(?:think|thinks|believe|believes|assume|assumes|taught)\b[^.;]*/i;
const EDU_MISCONCEPTION_ALT =
  /\b(?:myth|misconception|common mistake|wrong idea)\b[^.;]*|\b\w+(?:\s\w+){0,3}\s+doesn'?t mean\b[^.;]*/i;
const EDU_CORRECTION =
  /\b(?:actually|in fact|in reality|the opposite|the truth is|correct answer|instead|really means|it means|means that)\b[^.;]*/i;

function detectEducationStake(detail: string): NicheStakeRead {
  const misconception =
    find(detail, EDU_MISCONCEPTION) ?? find(detail, EDU_MISCONCEPTION_ALT);
  const correction = find(detail, EDU_CORRECTION);
  const missing: string[] = [];
  if (!misconception) missing.push('misconception');
  if (!correction) missing.push('correction');
  return makeRead({
    niche: 'education', detail, missing, requiredCount: 2,
    slots: [['misconception', misconception], ['correction', correction]],
    evidence: misconception
      ? `Misconception named in the buyer's words${correction ? ' with its correction' : ', but no correction follows it'}.`
      : 'No misconception named; study tips or marks alone do not give the viewer a belief to argue with.',
    askBuyerFor:
      'Write the wrong belief your students actually hold, then what is true instead.',
  });
}

/* Comedy: benign violation — everyday setup + harmless
 * incongruity. The detector cannot judge funny; it checks the
 * setup exists and no harm marker is present. Taste stays with
 * human approval. */
const COMEDY_SETUP =
  /\b(mother|mom|father|dad|landlord|boss|teacher|exam|wedding|gym|auto driver|rickshaw|hostel|office|family group|whatsapp group|neighbour|neighbor|shopkeeper|traffic|monsoon|rain|landlady|roommate|classmate|principal|manager|mother-in-law|father-in-law|wife|husband|girlfriend|boyfriend|cousin|uncle|aunt|grandmother|grandfather|brother|sister|delivery guy|security guard|watchman|waiter|customer|professor|invigilator|metro|lift|queue)\b/i;
const COMEDY_VIOLATION =
  /\b(pretended|pretending|fake|faked|acted like|acting like|swapped|hid|hiding|wore|dressed as|replied as|answered as|named|called|imitated|mimicked|muted|ghosted|forgot|locked)\b[^.;]*/i;
const COMEDY_HARM =
  /\b(hurt|injured|injury|hospital|real emergency|stole|stealing|cheated|fired|arrested|police complaint)\b/i;

function detectComedyStake(detail: string): NicheStakeRead {
  const setup = find(detail, COMEDY_SETUP);
  const violation = find(detail, COMEDY_VIOLATION);
  const benign = find(detail, /\b(pretended|pretending|fake|acted|acting|skit|joke)\b/i);
  const harm = find(detail, COMEDY_HARM);
  const missing: string[] = [];
  if (!setup) missing.push('everyday_setup');
  if (!violation) missing.push('benign_violation');
  if (harm) missing.push('benign_violation');
  return makeRead({
    niche: 'comedy', detail, missing: [...new Set(missing)], requiredCount: 2,
    slots: [
      ['setup', setup],
      ['violation', harm ? null : violation],
      ['benign_marker', benign],
    ],
    evidence: harm
      ? `Harm marker in the detail (${harm}); a violation with a real victim is not benign comedy stake.`
      : setup
        ? `Everyday setup (${setup})${violation ? ' with a harmless incongruity in the buyer\'s words' : ', but nothing incongruous happens in it yet'}. Detector checks setup, not funniness.`
        : 'No everyday setup named; "funny jokes" is a promise, not a scene.',
    askBuyerFor:
      'Describe the real everyday situation and the harmless wrong thing that happens in it.',
  });
}

/* Business: named operational cost tied to a business object.
 * Personal savings/investment detail is finance, not business. */
const BIZ_OBJECT =
  /\b(cafe|café|shop|store|restaurant|salon|clinic|agency|orders?|customers?|clients?|tables?|inventory|stock|supplier|staff|menu|bookings?|appointments?|deliveries|checkout|sales|revenue|invoices?|ads?|advertising|kitchen|counter|bakery|gym|studio|hotel|hostel|pharmacy|kirana|boutique|warehouse|factory|stall|food truck|cloud kitchen|coaching)\b/i;
const BIZ_NAMED_COST =
  /\b(?:rent|prices?|costs?)\s+(?:hike|rose|rising|went up|increased)\b|\bempty tables\b|\btables stay empty\b|\bno[-\s]?shows?\b|\bwasted stock\b|\bunsold\b[^.;]*|\brefunds?\b|\breturns?\b|\bcancellations?\b|\bcommission\b|\bunpaid invoices?\b|\blate payments?\b|\bdelivery charges?\b|\blost\s+(?:orders?|customers?|clients?|sales)\b|\bpaid\s+for\s+(?:ads?|advertising)\b/i;

function detectBusinessStake(detail: string): NicheStakeRead {
  const object = find(detail, BIZ_OBJECT);
  const figure = findNonZero(detail, CURRENCY_FIGURE);
  // Batch 19C: a money-event phrase whose only figure is all-zero
  // ("refund of ₹0") is nothing happening; non-money events
  // (empty tables, no-shows) still count on their own words.
  const phraseCost = find(detail, BIZ_NAMED_COST);
  const zeroMoneyOnly =
    !figure && hasAllZeroMatch(detail, CURRENCY_FIGURE) &&
    phraseCost !== null &&
    /refund|paid\s+for|commission|delivery charges?/i.test(phraseCost);
  const namedCost = (zeroMoneyOnly ? null : phraseCost) ?? (object ? figure : null);
  const missing: string[] = [];
  if (!object) missing.push('business_object');
  if (!namedCost) missing.push('named_cost');
  return makeRead({
    niche: 'business', detail, missing, requiredCount: 2,
    slots: [['business_object', object], ['named_cost', namedCost]],
    evidence: object
      ? `Business object named (${object})${namedCost ? ` with a named operational cost (${namedCost})` : ', but no operational cost is named'}.`
      : 'No business object (shop, orders, customers, tables…); personal money detail belongs to the finance grammar, not this one.',
    askBuyerFor:
      'Name the part of the business and the real cost it carries: rent, wasted stock, empty tables, ad spend, refunds.',
  });
}

/* Travel: named place (capitalised, as the buyer wrote it) +
 * constraint. Lowercase place names are missed by design and
 * disclosed — guessing a place would be invention. */
const TRAVEL_PLACE =
  /\b(?:[Ii]n|[Tt]o|[Aa]t|[Ff]rom|[Nn]ear|[Vv]isiting|[Rr]eached)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2})\b/;
const TRAVEL_PLACE_EXCLUDE = new Set([
  'January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December',
  'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday',
  'Saturday', 'Sunday', 'The', 'This', 'That',
]);
const TRAVEL_CONSTRAINT =
  /\blast\s+(?:bus|train|ferry|flight)\b|\bno booking\b|\bsold out\b|\bclosed\b|\bmissed\b[^.;]*|\bqueue\b|\bwaiting\b|\bpermit\b|\baltitude\b|\bovernight\b|\bone[-\s]?way\b|\bmonsoon\b|\brain\b|\bsnow\b|\blandslide\b|\bstrike\b|\bcurfew\b|\bvisa\b|\bpassport\b|\bfog\b|\bdelayed\b|\bcancelled\b|\bcanceled\b|\brescheduled\b|\bno network\b|\bno signal\b/i;

function detectTravelStake(detail: string): NicheStakeRead {
  const placeMatch = detail.match(TRAVEL_PLACE);
  const placeRaw = placeMatch?.[1]?.trim() ?? null;
  const place =
    placeRaw && !TRAVEL_PLACE_EXCLUDE.has(placeRaw.split(' ')[0])
      ? placeRaw
      : null;
  const constraint =
    find(detail, TRAVEL_CONSTRAINT) ??
    findNonZero(detail, TIME_SPAN) ??
    findNonZero(detail, CURRENCY_FIGURE);
  const missing: string[] = [];
  if (!place) missing.push('named_place');
  if (!constraint) missing.push('constraint');
  return makeRead({
    niche: 'travel', detail, missing, requiredCount: 2,
    slots: [['place', place], ['constraint', constraint]],
    evidence: place
      ? `Named place (${place})${constraint ? ` under a named constraint (${constraint})` : ', but no constraint (days, budget, last bus, closure…) makes it a decision'}.`
      : 'No capitalised named place found; "beautiful places" is a promise, not a trip. Capitalise the place name as you would write it.',
    askBuyerFor:
      'Name the actual place and the constraint that shaped the trip: days, budget, last bus, closure, weather.',
  });
}

const DETECTORS: Record<NicheId, (detail: string) => NicheStakeRead> = {
  finance: detectFinanceStake,
  fitness: detectFitnessStake,
  food: detectFoodStake,
  tech: detectTechStake,
  education: detectEducationStake,
  comedy: detectComedyStake,
  business: detectBusinessStake,
  travel: detectTravelStake,
};

function detectNicheStakeInner(
  niche: NicheId,
  buyerDetail: string | undefined | null,
): NicheStakeRead {
  if (!isNicheId(niche)) {
    return {
      niche, hasStake: false, score: 0, slots: [],
      missing: ['niche_resolution'],
      evidence: 'Unknown niche — stake unmeasured; no other niche grammar was borrowed.',
      directive: 'Choose a known niche before stake can be judged; nothing was invented.',
    };
  }
  if (typeof buyerDetail === 'string' && buyerDetail.trim()
    && nicheTextBlocked(buyerDetail)) {
    const read = DETECTORS[niche]('');
    return {
      ...read,
      evidence: `${read.evidence} Buyer detail withheld — sensitive/guarantee/injection text (never echoed here) cannot bind as stake.`,
    };
  }
  const read = DETECTORS[niche](detailText(buyerDetail));
  const notes: string[] = [];
  if (hasBracketPlaceholder(buyerDetail)) {
    notes.push(
      read.hasStake
        ? 'Bracket placeholder text was stripped before detection and never counted as stake; the binding detail is the buyer words outside the brackets.'
        : 'Bracket placeholder text was stripped and never counts as stake — replace it with your own real detail.',
    );
  }
  const ambiguous = ambiguousFigureTokens(buyerDetail);
  if (ambiguous.length) {
    notes.push(
      `Ambiguous figure(s) (${ambiguous.join(', ')}) do not bind: dot-grouping could mean two scales 1000x apart. Rewrite in full digits (for example 40,000 or 40).`,
    );
  }
  if (!notes.length) return read;
  return { ...read, evidence: `${read.evidence} ${notes.join(' ')}` };
}

/* ------------------------------------------------------------------ */
/* Proof-card variant spec (data only; render lane consumes it)        */
/* ------------------------------------------------------------------ */

export type ProofLayoutKind =
  | 'receipt_bars'        // finance: existing proofCard receipt
  | 'progress_bars'       // fitness: before/after buyer numbers
  | 'split_build_steps'   // food: frozen final vs live assembly
  | 'screen_demo_focus'   // tech: punch-in / magnify / highlight
  | 'misconception_card'  // education: wrong belief -> correction
  | 'setup_payoff_card'   // comedy: setup -> violation, no numbers
  | 'cost_ledger'         // business: named costs as ledger lines
  | 'route_cost_card';    // travel: place + constraint lines

export interface ProofFieldSpec {
  /** Matches the stake-detector slot name that fills it. */
  key: string;
  label: string;
  source: 'buyer_verbatim' | 'buyer_figure' | 'derived_proportion_only';
  required: boolean;
  note: string;
}

export interface NicheProofSpec {
  layoutKind: ProofLayoutKind;
  /** Generic header; carries no claim (proofCard contract). */
  header: string;
  fields: ProofFieldSpec[];
  /** When bars may be drawn; '' when this layout never bars. */
  barRule: string;
  fallback: {
    kind: 'honest_placeholder';
    label: 'needs-buyer-input';
    /** Exact on-frame text. Contains no figure, by construction. */
    onFrameText: string;
    askBuyerFor: string;
  };
  licenceNote: string;
}

export interface NicheProofFigure extends ProofFigure {
  /** 0..1 within the comparable group; null = no bar (proofCard). */
  barFrac: number | null;
}

export type NicheProofPlan =
  | {
      kind: 'proof_spec_ready';
      niche: NicheId;
      layoutKind: ProofLayoutKind;
      header: string;
      /** Filled fields, every value a verbatim buyer substring. */
      fields: NicheStakeSlot[];
      /** Buyer figures allowed in this niche (finance figures are
       *  filtered OUT of fitness/tech/education/comedy proof). */
      figures: NicheProofFigure[];
      comparable: boolean;
      sourceText: string;
      note: string;
    }
  | {
      kind: 'honest_placeholder';
      niche: NicheId;
      layoutKind: ProofLayoutKind;
      label: 'needs-buyer-input';
      onFrameText: string;
      askBuyerFor: string;
      missing: string[];
      note: string;
    };

const PROOF_LICENCE_NOTE =
  'Card is built only from buyer-supplied detail copied verbatim; it claims no sourced clip and no verified result. Human approval stays the gate.';

/** Which parsed buyer figures may appear on each niche's card.
 *  This filter is the anti-leak: currency figures never render as
 *  fitness/tech proof, and education/comedy cards carry clauses,
 *  not numbers. */
function figuresForNiche(niche: NicheId, detail: string): ProofFigure[] {
  const figures = parseBuyerFigures(detail);
  const isCurrency = (f: ProofFigure) =>
    ['inr', 'usd', 'eur', 'gbp'].includes(f.unitKey);
  const plainUnit = (f: ProofFigure) =>
    f.unitKey.startsWith('plain:') ? f.unitKey.slice(6) : '';
  switch (niche) {
    case 'finance':
    case 'business':
      return figures.filter((f) => isCurrency(f) || f.unitKey === 'percent');
    case 'fitness':
      // proofCard drops small plain counts ("3 pull-ups") as
      // non-proof; for fitness those ARE the proof, so measurables
      // are parsed verbatim here. Currency can never enter: the
      // pattern only matches number + body/performance unit.
      return [...detail.matchAll(FITNESS_MEASURABLE)]
        .map((m) => {
          const display = m[0].trim();
          const parts = display.match(
            /^([-\u2212]?\d+(?:\.\d+)?)\s?([a-z-]+)$/i,
          );
          const token = matchNumberToken(display);
          return {
            label: '',
            display,
            // Batch 20A: minus is part of the figure; ambiguous
            // grouping ("80.500 kg") is withheld, never rescaled.
            value:
              parts && !(token && isAmbiguousGroupedNumber(token))
                ? Number(parts[1].replace('\u2212', '-'))
                : 0,
            unitKey: `plain:${fitnessUnitOf(display) ?? (parts?.[2] ?? '').toLowerCase()}`,
          };
        })
        .filter((f) => f.value !== 0)
        .slice(0, 6);
    case 'food':
      return figures.filter(
        (f) => isCurrency(f) ||
          ['minutes', 'mins', 'seconds', 'hours'].includes(plainUnit(f)),
      );
    case 'tech':
      return figures.filter((f) =>
        ['minutes', 'mins', 'seconds', 'hours', 'days'].includes(plainUnit(f)),
      );
    case 'travel':
      return figures.filter(
        (f) => isCurrency(f) ||
          ['days', 'hours', 'nights', 'km'].includes(plainUnit(f)),
      );
    case 'education':
    case 'comedy':
      return [];
  }
}

/**
 * Plan the niche proof card as data, or return the honest
 * placeholder. Ready requires the niche stake detector to pass —
 * a card over generic detail would be paper proof of nothing.
 */
function planNicheProofCardInner(
  niche: NicheId,
  buyerDetail: string | undefined | null,
): NicheProofPlan {
  if (!isNicheId(niche)) {
    return {
      kind: 'honest_placeholder', niche, layoutKind: 'receipt_bars',
      label: 'needs-buyer-input',
      onFrameText: 'NICHE UNMEASURED',
      askBuyerFor: 'Choose a known niche; no proof card was borrowed from another niche.',
      missing: ['niche_resolution'],
      note: 'Unknown niche — proof unmeasured, nothing invented and no grammar borrowed.',
    };
  }
  const profile = NICHE_PROFILES[niche];
  const detail = detailText(buyerDetail);
  const stake = detectNicheStake(niche, detail);
  if (!stake.hasStake) {
    return {
      kind: 'honest_placeholder',
      niche,
      layoutKind: profile.proof.layoutKind,
      label: 'needs-buyer-input',
      onFrameText: profile.proof.fallback.onFrameText,
      askBuyerFor: profile.proof.fallback.askBuyerFor,
      missing: stake.missing,
      note: `No ${niche} proof card: ${stake.evidence} Nothing was invented to fill the card.`,
    };
  }
  const allowed = figuresForNiche(niche, detail).slice(0, 4);
  const groups = new Map<string, ProofFigure[]>();
  for (const f of allowed) {
    const g = groups.get(f.unitKey) ?? [];
    g.push(f);
    groups.set(f.unitKey, g);
  }
  let barGroup: ProofFigure[] = [];
  for (const g of groups.values()) {
    // Negative figures get lines only, never a proportional bar.
    if (
      g.length >= 2 &&
      g.length > barGroup.length &&
      g.every((f) => f.value > 0)
    ) {
      barGroup = g;
    }
  }
  const max = barGroup.length ? Math.max(...barGroup.map((f) => f.value)) : 0;
  const figures: NicheProofFigure[] = allowed.map((f) => ({
    ...f,
    barFrac:
      barGroup.includes(f) && max > 0
        ? Math.round((f.value / max) * 1000) / 1000
        : null,
  }));
  return {
    kind: 'proof_spec_ready',
    niche,
    layoutKind: profile.proof.layoutKind,
    header: profile.proof.header,
    fields: stake.slots,
    figures,
    comparable: barGroup.length >= 2,
    sourceText: detail,
    note: barGroup.length >= 2
      ? `${profile.proof.layoutKind} from buyer detail verbatim; bars proportional within the comparable ${barGroup[0].unitKey} group only.`
      : `${profile.proof.layoutKind} from buyer detail verbatim; no bars — fewer than two comparable buyer figures, so no comparison is implied.`,
  };
}

/* ------------------------------------------------------------------ */
/* Premise query templates (queries only, never a claimed clip)        */
/* ------------------------------------------------------------------ */

/** Mirrors PREMISE_QUERY_EXCLUSIONS in server/videoSourcing.ts
 *  (batch 13C). Kept as a mirror: src/lib must not import server. */
export const NICHE_PREMISE_BASE_EXCLUSIONS =
  '-podcast -interview -webinar -lecture -presentation -keynote -panel -debate -disclaimer';

export interface PremiseQueryTemplate {
  id: string;
  /** Visual-noun template; {slot} values come from buyer/topic
   *  words only. A template with a missing slot is never sent. */
  template: string;
  slots: string[];
  note: string;
}

function fillTemplate(
  template: PremiseQueryTemplate,
  slots: Record<string, string>,
): string | null {
  let out = template.template;
  for (const slot of template.slots) {
    const rawSlot = isRec(slots) ? slots[slot] : undefined;
    if (typeof rawSlot !== 'string' || nicheTextBlocked(rawSlot)) return null;
    const value = rawSlot
      .replace(/["{}]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .split(' ')
      .slice(0, 4)
      .join(' ');
    if (!value) return null;
    out = out.replaceAll(`{${slot}}`, value);
  }
  return out.replace(/\s+/g, ' ').trim();
}

/**
 * Ordered premise queries for a niche, mirroring
 * buildPremiseSearchQueries' contract: first query carries the
 * presenter/format exclusions, the plain query stays as the next
 * fallback, then the remaining templates with exclusions. Deduped,
 * capped (each query is a search call). Returns [] when no
 * template's slots are supplied — an unfilled template is not a
 * query and no slot word is ever invented here.
 */
function buildNichePremiseQueriesInner(
  niche: NicheId,
  slots: Record<string, string>,
  maxQueries = 5,
): string[] {
  if (!isNicheId(niche) || !isRec(slots)
    || !Number.isInteger(maxQueries) || maxQueries < 1 || maxQueries > 20) {
    return [];
  }
  const profile = NICHE_PROFILES[niche];
  const filled = profile.premiseTemplates
    .map((t) => fillTemplate(t, slots))
    .filter((q): q is string => Boolean(q));
  if (!filled.length) return [];
  const exclusions = profile.premiseExclusions.join(' ');
  const queries: string[] = [];
  const push = (q: string) => {
    if (q && !queries.includes(q)) queries.push(q);
  };
  push(`${filled[0]} ${exclusions}`);
  push(filled[0]);
  for (const q of filled.slice(1)) push(`${q} ${exclusions}`);
  return queries.slice(0, maxQueries);
}

/* ------------------------------------------------------------------ */
/* Shot-list templates (generalising creatorShotList's 10s shape)      */
/* ------------------------------------------------------------------ */

export interface NicheShotTakeTemplate {
  takeNumber: number;
  kind: CreatorShotKind;
  /** Seconds to record; template total is always <= budgetSec. */
  recordSec: number;
  filmWhat: string;
  framing: string;
  /** May contain {stake}, filled verbatim from buyer detail or
   *  replaced with an honest do-not-invent instruction. */
  sayOrShow: string;
  privacyNote: string | null;
}

export interface NicheShotListTemplate {
  budgetSec: number;
  totalRecordSec: number;
  takes: NicheShotTakeTemplate[];
  note: string;
  uploadInstruction: string;
}

export interface NicheShotList extends NicheShotListTemplate {
  niche: NicheId;
  /** True when {stake} was filled from real buyer detail. */
  stakeFilled: boolean;
}

export const NICHE_SHOT_LIST_BUDGET_SEC = 10;

const UPLOAD_INSTRUCTION =
  'Upload each take in Upload-to-Reel and pick the role named on the take ("Me on camera", "Screen recording / real numbers", or "B-roll"), then regenerate. Studio prefers your own footage over stock and text cards.';

/**
 * The niche shot list with {stake} filled from the buyer's own
 * detail verbatim. No stake detail = the take says so and tells
 * the buyer to film their real thing; it never scripts a figure.
 */
function buildNicheShotListInner(
  niche: NicheId,
  buyerDetail?: string | null,
): NicheShotList {
  if (!isNicheId(niche)) {
    return {
      niche, budgetSec: 0, totalRecordSec: 0, takes: [],
      note: 'Unknown niche — shot list unmeasured; no other niche template was borrowed.',
      uploadInstruction: '', stakeFilled: false,
    };
  }
  const profile = NICHE_PROFILES[niche];
  const stake = detectNicheStake(niche, buyerDetail);
  const stakeText = stake.hasStake
    ? stake.slots.map((s) => s.verbatim).join(' — ')
    : 'your own real detail (none supplied yet — film what is true, do not invent a number, result or place for the camera)';
  const takes = profile.shotList.takes.map((take) => ({
    ...take,
    sayOrShow: take.sayOrShow.replaceAll('{stake}', stakeText),
    filmWhat: take.filmWhat.replaceAll('{stake}', stakeText),
  }));
  return {
    niche,
    budgetSec: profile.shotList.budgetSec,
    totalRecordSec: takes.reduce((sum, t) => sum + t.recordSec, 0),
    takes,
    note: profile.shotList.note,
    uploadInstruction: profile.shotList.uploadInstruction,
    stakeFilled: stake.hasStake,
  };
}

/* ------------------------------------------------------------------ */
/* Prompt rules                                                        */
/* ------------------------------------------------------------------ */

export interface NichePromptRule {
  niche: NicheId;
  rule: string;
  evidence: 'craft_grammar' | 'existing_brain' | 'backlog_n1';
  sourceNote: string;
}

/** Prompt block for the generation brain. The caveat rides in the
 *  block so an n=1 lead can never be read as a niche law. */
function nichePromptBlockInner(niche: NicheId): string {
  if (!isNicheId(niche)) {
    return 'NICHE GRAMMAR unavailable — unknown niche, unmeasured; no other niche grammar was borrowed and no figure, result, place or trend may be invented.';
  }
  const profile = NICHE_PROFILES[niche];
  const lines = profile.promptRules.map((r) => `- ${r.rule}`);
  return [
    `NICHE GRAMMAR (${profile.label}): ${profile.stakeGrammar.summary}`,
    ...lines,
    '- Rules marked n=1 come from a single observed reel in the technique backlog: a lead to try, not a niche law. Buyer detail verbatim only; never invent figures, results, places or trends.',
  ].join('\n');
}

/* ------------------------------------------------------------------ */
/* Profiles                                                            */
/* ------------------------------------------------------------------ */

export interface NicheProfile {
  id: NicheId;
  label: string;
  stakeGrammar: StakeGrammar;
  detectStake: NicheStakeDetector;
  proof: NicheProofSpec;
  premiseTemplates: PremiseQueryTemplate[];
  /** Base presenter exclusions + niche format exclusions. */
  premiseExclusions: string[];
  shotList: NicheShotListTemplate;
  promptRules: NichePromptRule[];
  licenceNote: string;
}

const BASE_EXCLUSIONS = NICHE_PREMISE_BASE_EXCLUSIONS.split(' ');
const PREMISE_LICENCE_NOTE =
  'Premise queries are search words only; no clip is claimed to exist. Any sourced clip licence is unknown, human approval is the control, and agency export blocks on licence.';

function shotList(
  takes: NicheShotTakeTemplate[],
  note: string,
): NicheShotListTemplate {
  return {
    budgetSec: NICHE_SHOT_LIST_BUDGET_SEC,
    totalRecordSec: takes.reduce((sum, t) => sum + t.recordSec, 0),
    takes,
    note,
    uploadInstruction: UPLOAD_INSTRUCTION,
  };
}

function proofSpec(
  layoutKind: ProofLayoutKind,
  header: string,
  fields: ProofFieldSpec[],
  barRule: string,
  onFrameText: string,
  askBuyerFor: string,
): NicheProofSpec {
  return {
    layoutKind,
    header,
    fields,
    barRule,
    fallback: { kind: 'honest_placeholder', label: 'needs-buyer-input', onFrameText, askBuyerFor },
    licenceNote: PROOF_LICENCE_NOTE,
  };
}

const verbatim = (
  key: string, label: string, required: boolean, note: string,
): ProofFieldSpec => ({ key, label, source: 'buyer_verbatim', required, note });

export const NICHE_PROFILES: Readonly<Record<NicheId, NicheProfile>> = deepFreeze({
  finance: {
    id: 'finance',
    label: 'Finance',
    stakeGrammar: {
      summary:
        'A buyer figure tied to a named cost or object: money that sat, leaked, cost, or earned — never a bare amount and never a list count.',
      countsAs: ['figure + named cost (idle, lost, paid, hike)', 'figure + named object (savings account, rent, EMI, passbook)'],
      doesNotCount: ['figure alone with no consequence', '"5 reasons/tips" numbered form', 'trend or return claims the buyer did not supply'],
      requiredSlots: ['figure', 'named_cost_or_object'],
      askBuyerFor: 'Add the real figure from your own note and what it sat in, cost you, or earned.',
    },
    detectStake: (d) => detectNicheStake('finance', d),
    proof: proofSpec(
      'receipt_bars', 'FROM YOUR NOTE',
      [
        { key: 'figure', label: 'Buyer figure', source: 'buyer_figure', required: true, note: 'Verbatim display text, never reformatted or rounded (proofCard).' },
        verbatim('object', 'What it sat in', false, 'Buyer noun; at least one of object/cost is required by the detector.'),
        verbatim('cost', 'Named cost', false, 'Buyer cost phrase; at least one of object/cost is required by the detector.'),
      ],
      'Bars only when >= 2 figures share a comparable unit (proofCard rule); a single figure gets lines only.',
      'NEEDS YOUR DETAIL — add the real figure from your note and what it cost or earned. No figure was invented for this card.',
      'Add the real figure from your own note and what it sat in, cost you, or earned.',
    ),
    premiseTemplates: [
      { id: 'finance-object-cost', template: '{object} {cost} close up hands', slots: ['object', 'cost'], note: 'Frame one shows the object under its cost, already moving.' },
      { id: 'finance-object-hands', template: '{object} hands counting close up', slots: ['object'], note: 'Concrete noun first; no presenter explaining it.' },
      { id: 'finance-object-desk', template: '{object} desk paperwork close up', slots: ['object'], note: 'Paper/screen object, not a talking head.' },
    ],
    premiseExclusions: [...BASE_EXCLUSIONS, '-advice', '-guru'],
    shotList: shotList([
      { takeNumber: 1, kind: 'on_camera', recordSec: 4, filmWhat: 'You, face to camera, delivering the verdict behind {stake}.', framing: 'Phone upright (portrait), front camera at eye level, face and shoulders filling the frame, light on your face.', sayOrShow: 'Say the verdict in your own words: {stake}', privacyNote: null },
      { takeNumber: 2, kind: 'screen_proof', recordSec: 4, filmWhat: 'Screen recording of your real screen showing {stake}, scrolled to slowly and held still.', framing: 'Screen-record in portrait; keep the figure mid-screen, clear of caption bands top and bottom.', sayOrShow: 'Show the real figure behind: {stake}', privacyNote: 'Hide account numbers, full name, address and other balances. Never type or edit a number for the camera.' },
      { takeNumber: 3, kind: 'b_roll', recordSec: 2, filmWhat: 'The real object in your hands or on your desk (passbook, phone, bill) — one slow push-in.', framing: 'Phone upright (portrait), back camera, both hands, fill the frame with the object.', sayOrShow: 'No talking; one slow move over the real thing.', privacyNote: 'Check the background for documents or screens you do not want public.' },
    ], 'Finance shape (existing creatorShotList): verdict on camera, figure on your real screen, object in hand.'),
    promptRules: [
      { niche: 'finance', evidence: 'existing_brain', sourceNote: 'hookTournament scoreSpecificStake + firstSecondStake triple audit.', rule: 'Hook, spoken line and frame one must each carry the buyer figure with its named cost or object; a stakeful title over a generic spoken line fails. Figures verbatim from buyer detail only.' },
      { niche: 'finance', evidence: 'backlog_n1', sourceNote: 'TECHNIQUE_BACKLOG noun-anchored literal object graphics, @cc.video.edit, n=1.', rule: 'When a finance concept is spoken, a literal on-screen object may appear at that word (label matching the spoken term exactly, no invented figures) (n=1 backlog observation, not a niche law).' },
      { niche: 'finance', evidence: 'craft_grammar', sourceNote: 'Stake grammar above; generic numbered form discounted in hookTournament.', rule: 'Never open with a numbered promise ("N reasons/tips") unless the title itself names the figure and cost; the count is form, not stake.' },
      { niche: 'finance', evidence: 'craft_grammar', sourceNote: 'Licence/claims honesty; premise exclusions batch 13C.', rule: 'No return, trend or advice claims beyond the buyer detail; premise footage is a query, not a claim, and presenter/disclaimer formats are excluded from the first search.' },
    ],
    licenceNote: PREMISE_LICENCE_NOTE,
  },

  fitness: {
    id: 'fitness',
    label: 'Fitness',
    stakeGrammar: {
      summary:
        'A measurable before/after in the buyer\'s own numbers: reps, kg, distance or time that changed, ideally with the timeframe it took.',
      countsAs: ['from X to Y in the same unit', 'lost/gained/dropped a measured amount', 'first full rep/race after a stated effort'],
      doesNotCount: ['money spent on gym/supplements (finance stake, not fitness)', 'a current number with no before', '"get fit" promises or body claims with no measure'],
      requiredSlots: ['measurable_before_after'],
      askBuyerFor: 'Add your real before and after numbers (reps, kg, distance or time) and how long it took.',
    },
    detectStake: (d) => detectNicheStake('fitness', d),
    proof: proofSpec(
      'progress_bars', 'YOUR NUMBERS',
      [
        verbatim('before', 'Before', false, 'Buyer measurable, verbatim; pair with after for bars.'),
        verbatim('after', 'After', false, 'Buyer measurable, verbatim; pair with before for bars.'),
        verbatim('change', 'Measured change', false, 'Delta or first-after phrase when no pair was supplied.'),
        verbatim('timeframe', 'Timeframe', false, 'Buyer timeframe verbatim; never inferred from dates.'),
      ],
      'Progress bars only from >= 2 comparable buyer measurables in the same unit; currency figures are filtered out and never bar.',
      'NEEDS YOUR DETAIL — add your before and after numbers, in reps, kg, distance or time. No figure was invented for this card.',
      'Add your real before and after numbers (reps, kg, distance or time) and how long it took.',
    ),
    premiseTemplates: [
      { id: 'fitness-movement-form', template: '{movement} form close up {setting}', slots: ['movement', 'setting'], note: 'The movement itself in frame one, not a presenter describing it.' },
      { id: 'fitness-movement-pair', template: '{movement} before after same pose', slots: ['movement'], note: 'Matched-pose pair; conditions must match or the comparison is dishonest.' },
      { id: 'fitness-movement-hands', template: '{movement} hands grip close up', slots: ['movement'], note: 'Hand-anchor detail for the match cut.' },
    ],
    premiseExclusions: [...BASE_EXCLUSIONS, '-supplement', '-steroid', '-transformation'],
    shotList: shotList([
      { takeNumber: 1, kind: 'b_roll', recordSec: 4, filmWhat: 'The movement itself proving {stake}: full reps, same outfit and pose you will repeat for the after.', framing: 'Phone upright (portrait) propped still, whole body in frame, mark where your hand lands so the after take can match it.', sayOrShow: 'Show the movement behind: {stake}', privacyNote: 'Film where you have permission; keep other people out of frame unless they agreed.' },
      { takeNumber: 2, kind: 'on_camera', recordSec: 3, filmWhat: 'You, face to camera, saying what changed and how long it took.', framing: 'Phone upright (portrait), front camera at eye level, face and shoulders filling the frame.', sayOrShow: 'Say it in your own words: {stake}', privacyNote: null },
      { takeNumber: 3, kind: 'b_roll', recordSec: 3, filmWhat: 'Close detail: hands, feet or grip at the hard point of the movement, held still.', framing: 'Phone upright (portrait), back camera close on the contact point, one slow push-in.', sayOrShow: 'No talking; hold the hard point still.', privacyNote: null },
    ], 'Fitness shape: movement proof first, verdict second, contact-point detail for the match cut.'),
    promptRules: [
      { niche: 'fitness', evidence: 'craft_grammar', sourceNote: 'Stake grammar above.', rule: 'The hook names the measurable change (before to after, or the measured delta) in the buyer\'s numbers; money, supplement or gym-cost detail is never dressed up as fitness proof.' },
      { niche: 'fitness', evidence: 'backlog_n1', sourceNote: 'TECHNIQUE_BACKLOG hand-anchor X-marker match cut, @stevenwommack, n=1.', rule: 'Before/after capture guidance asks for matching outfit, pose and a hand-anchor point so clip two registers on clip one and cuts at contact; mismatched conditions are disclosed, not hidden (n=1 backlog observation, not a niche law).' },
      { niche: 'fitness', evidence: 'backlog_n1', sourceNote: 'TECHNIQUE_BACKLOG wrong/right form diptych, @shuru_100, n=1.', rule: 'Form-correction reels may use a synchronised wrong/right diptych where only one variable differs and breath cues lock to movement phase (n=1 backlog observation, not a niche law).' },
      { niche: 'fitness', evidence: 'backlog_n1', sourceNote: 'TECHNIQUE_BACKLOG mental-cue ladder, @aybl, n=1.', rule: 'Technique content becomes a short ladder of imagable mental cues, one per segment, closing on a proof rep; no anatomy jargon as cue text (n=1 backlog observation, not a niche law).' },
    ],
    licenceNote: PREMISE_LICENCE_NOTE,
  },

  food: {
    id: 'food',
    label: 'Food',
    stakeGrammar: {
      summary:
        'A named dish with a time, cost, or texture outcome a viewer can picture surviving the first bite.',
      countsAs: ['dish + texture that holds (crispy, creamy, fluffy)', 'dish + real time it takes', 'dish + real cost'],
      doesNotCount: ['"tasty recipe" with no named dish', 'cost or time with no dish attached', 'restaurant hype or trend claims the buyer did not supply'],
      requiredSlots: ['named_dish', 'time_cost_or_texture_outcome'],
      askBuyerFor: 'Name the actual dish and the real outcome: how long it takes, what it costs, or the texture that survives.',
    },
    detectStake: (d) => detectNicheStake('food', d),
    proof: proofSpec(
      'split_build_steps', 'FROM YOUR KITCHEN',
      [
        verbatim('dish', 'Dish', true, 'Buyer dish name verbatim.'),
        verbatim('texture_or_outcome', 'Texture / outcome', false, 'Buyer texture word verbatim; the split-build final half must show it.'),
        { key: 'time', label: 'Time', source: 'buyer_figure', required: false, note: 'Buyer time verbatim; step labels come from the buyer ingredient/step list only.' },
        { key: 'cost', label: 'Cost', source: 'buyer_figure', required: false, note: 'Buyer cost verbatim; a cost ledger must sum exactly or not render.' },
      ],
      'No bars in split-build; cost/time lines only, and a ledger total is shown only when buyer line items sum to it.',
      'NEEDS YOUR DETAIL — name the dish and its real time, cost or texture. No figure was invented for this card.',
      'Name the actual dish and the real outcome: how long it takes, what it costs, or the texture that survives.',
    ),
    premiseTemplates: [
      { id: 'food-dish-texture', template: '{dish} {texture} close up steam', slots: ['dish', 'texture'], note: 'Finished texture in frame one, already moving.' },
      { id: 'food-dish-build', template: '{dish} ingredients overhead hands building', slots: ['dish'], note: 'Assembly from above; hands do the work, no presenter.' },
      { id: 'food-dish-final', template: '{dish} final plate close up hands', slots: ['dish'], note: 'Hero final state for the split-build frozen half.' },
      // Batch 15A: sizzling-pan visual (synonym cluster head in
      // videoSourcing is cooking/kitchen; this template reaches the
      // pan close-ups title ranking can now match). Presenter
      // formats excluded below, base presenter exclusions kept.
      { id: 'food-dish-sizzle', template: '{dish} sizzling pan close up steam', slots: ['dish'], note: 'Dish already cooking in frame one; sound-off texture, no presenter.' },
    ],
    premiseExclusions: [...BASE_EXCLUSIONS, '-mukbang', '-asmr', '-review', '-tastetest', '-challenge', '-competition'],
    shotList: shotList([
      { takeNumber: 1, kind: 'b_roll', recordSec: 3, filmWhat: 'The finished dish held still as the hero: {stake}. This becomes the frozen half of the split-build.', framing: 'Phone upright (portrait) overhead or at plate level, dish filling the frame, steam/texture visible, captions clear of the plate.', sayOrShow: 'Show the finished result behind: {stake}', privacyNote: null },
      { takeNumber: 2, kind: 'b_roll', recordSec: 4, filmWhat: 'Your hands building the dish one step at a time, ingredients entering frame in order.', framing: 'Phone upright (portrait) propped overhead, both hands and the pan/plate in frame, no face needed.', sayOrShow: 'No talking; build it in real order.', privacyNote: null },
      { takeNumber: 3, kind: 'on_camera', recordSec: 3, filmWhat: 'You tasting it: the bite, the texture sound, your real reaction.', framing: 'Phone upright (portrait), front camera at eye level, face and plate both in frame.', sayOrShow: 'Say the outcome in your own words: {stake}', privacyNote: null },
    ], 'Food shape: hero final first, hands building second, taste reaction last (split-build order).'),
    promptRules: [
      { niche: 'food', evidence: 'craft_grammar', sourceNote: 'Stake grammar above.', rule: 'The hook names the dish plus its time, cost or texture outcome from buyer detail; generic "tasty/easy recipe" openings are rewritten or flagged, never filled with an invented time or price.' },
      { niche: 'food', evidence: 'backlog_n1', sourceNote: 'TECHNIQUE_BACKLOG split-build frozen final vs live assembly, @thepostprotocol, n=1.', rule: 'Assembly reels may split the frame: one half frozen on the finished dish, the other building it step by step, converging on the identical final state in the last beat (n=1 backlog observation, not a niche law).' },
      { niche: 'food', evidence: 'backlog_n1', sourceNote: 'TECHNIQUE_BACKLOG photo-sequence ingredient build, @alena.feda, n=1.', rule: 'From step stills, sequence one still per ingredient with labels copied from the buyer ingredient list only; a label must never cover the ingredient it names (n=1 backlog observation, not a niche law).' },
      { niche: 'food', evidence: 'craft_grammar', sourceNote: 'Numeric-ledger honesty (batch 14 sweep rule family).', rule: 'Any cost or time ledger must sum exactly from buyer line items and stay under any buyer-stated ceiling; if the arithmetic does not close, show the lines without a total.' },
    ],
    licenceNote: PREMISE_LICENCE_NOTE,
  },

  tech: {
    id: 'tech',
    label: 'Tech',
    stakeGrammar: {
      summary:
        'A named workflow object with a before/after contrast: the task as it went by hand, and as it goes now.',
      countsAs: ['workflow + used-to/now contrast', 'workflow + replaced/automated/by-hand contrast', 'workflow + contrast + buyer time saved'],
      doesNotCount: ['tool name or AI hype with no task', 'feature list with no before state', 'speed or savings figures the buyer did not supply'],
      requiredSlots: ['named_workflow', 'before_after_contrast'],
      askBuyerFor: 'Name the actual task and how it went before versus now, in your own words.',
    },
    detectStake: (d) => detectNicheStake('tech', d),
    proof: proofSpec(
      'screen_demo_focus', 'YOUR WORKFLOW',
      [
        verbatim('workflow', 'Workflow', true, 'Buyer task noun verbatim; the demo target is this task, not a logo.'),
        verbatim('before_after_contrast', 'Before / after', true, 'Buyer contrast clause verbatim, split across the demo beats.'),
        { key: 'time_saved', label: 'Time saved', source: 'buyer_figure', required: false, note: 'Buyer time verbatim only; never estimated from clip length.' },
      ],
      'No bars; focus stack (punch-in, magnify, dim, highlight) is graded by target size in frame, synced to the spoken step.',
      'NEEDS YOUR DETAIL — name the task and how it went before versus now. No figure was invented for this card.',
      'Name the actual task and how it went before versus now, in your own words.',
    ),
    premiseTemplates: [
      { id: 'tech-workflow-screen', template: '{workflow} screen recording hands keyboard', slots: ['workflow'], note: 'The task happening on screen, cursor moving in frame one.' },
      { id: 'tech-tool-workflow', template: '{tool} {workflow} screen close up cursor', slots: ['tool', 'workflow'], note: 'Buyer-named tool only; never substitute a trending tool name.' },
      { id: 'tech-workflow-desk', template: '{workflow} desk laptop hands working', slots: ['workflow'], note: 'Real desk context when no screen clip ranks.' },
    ],
    premiseExclusions: [...BASE_EXCLUSIONS, '-unboxing', '-review', '-sponsored'],
    shotList: shotList([
      { takeNumber: 1, kind: 'screen_proof', recordSec: 6, filmWhat: 'Screen recording of the real workflow: {stake}. Start on the before state, do the step, hold on the result.', framing: 'Screen-record in portrait; open the real screen first, move the cursor slowly, hold still on the result mid-screen clear of caption bands.', sayOrShow: 'Show the before/after behind: {stake}', privacyNote: 'Hide passwords, tokens, private messages, client names and notifications (Do Not Disturb on). Never fake a result screen.' },
      { takeNumber: 2, kind: 'on_camera', recordSec: 4, filmWhat: 'You, face to camera, saying what the task used to cost you and what changed.', framing: 'Phone upright (portrait), front camera at eye level, face and shoulders filling the frame.', sayOrShow: 'Say it in your own words: {stake}', privacyNote: null },
    ], 'Tech shape: one real screen take carries the proof; on-camera carries the verdict. Two takes, no b-roll filler.'),
    promptRules: [
      { niche: 'tech', evidence: 'craft_grammar', sourceNote: 'Stake grammar above.', rule: 'The hook names the workflow and its before/after contrast from buyer detail; tool hype, feature lists and invented time-saved figures are cut or flagged.' },
      { niche: 'tech', evidence: 'backlog_n1', sourceNote: 'TECHNIQUE_BACKLOG screen-demo focus stack, Javier Mercedes YouTube, n=1.', rule: 'Screen demos use a graded focus stack — punch-in, keyframed zoom, magnified region over a dimmed backdrop, highlight on the exact element — chosen by target size and synced to the spoken step (n=1 backlog observation, not a niche law).' },
      { niche: 'tech', evidence: 'backlog_n1', sourceNote: 'TECHNIQUE_BACKLOG rebuilt UI vs pixel recording, Motion Swell YouTube, n=1.', rule: 'Never upscale-crop a low-resolution recording past sharpness silently: surface it in QA like licence honesty, use rebuilt UI cards for key steps and the real recording as the proof insert (n=1 backlog observation, not a niche law).' },
      { niche: 'tech', evidence: 'craft_grammar', sourceNote: 'Licence honesty for sourced demo clips.', rule: 'A sourced demo clip is licence-unknown and approval-gated; the buyer\'s own screen recording always outranks stock or premise footage for the proof beat.' },
    ],
    licenceNote: PREMISE_LICENCE_NOTE,
  },

  education: {
    id: 'education',
    label: 'Education',
    stakeGrammar: {
      summary:
        'A misconception the viewer actually holds, corrected in the same breath: a belief to argue with, not a topic to cover.',
      countsAs: ['"most students think X" + "actually Y"', 'named myth/misconception + correction', '"X doesn\'t mean Y, it means Z"'],
      doesNotCount: ['study tips with no wrong belief named', 'marks/results alone (a result, not a belief)', 'syllabus coverage promises'],
      requiredSlots: ['misconception', 'correction'],
      askBuyerFor: 'Write the wrong belief your students actually hold, then what is true instead.',
    },
    detectStake: (d) => detectNicheStake('education', d),
    proof: proofSpec(
      'misconception_card', 'THE WRONG BELIEF',
      [
        verbatim('misconception', 'What people think', true, 'Buyer misconception clause verbatim, shown struck or dimmed only as design, never reworded.'),
        verbatim('correction', 'What is true', true, 'Buyer correction clause verbatim; the card proves the contrast, not a score.'),
      ],
      'No bars and no figures: education proof here is the belief contrast, not a number.',
      'NEEDS YOUR DETAIL — write the wrong belief and what is true instead. No claim was invented for this card.',
      'Write the wrong belief your students actually hold, then what is true instead.',
    ),
    premiseTemplates: [
      { id: 'education-concept-board', template: '{concept} whiteboard hand writing', slots: ['concept'], note: 'A hand working the concept, not a lecture stage.' },
      { id: 'education-object-desk', template: '{object} classroom desk close up hands', slots: ['object'], note: 'Concrete object the misconception is about.' },
      { id: 'education-concept-paper', template: '{concept} notebook hand drawing diagram', slots: ['concept'], note: 'Paper diagram being drawn, already moving.' },
    ],
    premiseExclusions: [...BASE_EXCLUSIONS, '-coaching', '-admission'],
    shotList: shotList([
      { takeNumber: 1, kind: 'on_camera', recordSec: 4, filmWhat: 'You, face to camera, stating the wrong belief like you are correcting one student: {stake}.', framing: 'Phone upright (portrait), front camera at eye level, face and shoulders filling the frame.', sayOrShow: 'Say the misconception in your own words: {stake}', privacyNote: null },
      { takeNumber: 2, kind: 'b_roll', recordSec: 4, filmWhat: 'Your hand writing or drawing the correction on paper or a board, in real time.', framing: 'Phone upright (portrait) propped overhead, hand and page filling the frame, writing large enough to read muted.', sayOrShow: 'Write the correction; no talking needed.', privacyNote: 'Keep student names, marks and answer sheets out of frame.' },
      { takeNumber: 3, kind: 'on_camera', recordSec: 2, filmWhat: 'You, face to camera, landing the one-line verdict.', framing: 'Phone upright (portrait), same framing as take one so the cut reads as one conversation.', sayOrShow: 'Say the correction plainly, once.', privacyNote: null },
    ], 'Education shape: belief on camera, correction by hand, verdict on camera.'),
    promptRules: [
      { niche: 'education', evidence: 'craft_grammar', sourceNote: 'Stake grammar above.', rule: 'Open on the misconception in the buyer\'s words and correct it in the same reel; a topic announcement or tips list with no wrong belief named is rewritten or flagged.' },
      { niche: 'education', evidence: 'backlog_n1', sourceNote: 'TECHNIQUE_BACKLOG storytelling matrix structure x tactic picker, Creator Talk YouTube, n=1 (weakest evidence of its lane).', rule: 'Pick narrative structure (chronological, point-by-point, problem-solving) and exactly one engagement tactic matched to the topic, deliberately, instead of defaulting to a list (n=1 backlog observation, weakest evidence — not a niche law).' },
      { niche: 'education', evidence: 'craft_grammar', sourceNote: 'Claims honesty.', rule: 'No marks, rank or result claims beyond buyer detail, and no figure is added to make a misconception card look like proof of outcomes.' },
      { niche: 'education', evidence: 'craft_grammar', sourceNote: 'Premise exclusions; lecture formats excluded batch 13C.', rule: 'Premise footage shows a hand working the concept (board, notebook, object), never a lecture, webinar or coaching-ad presenter.' },
    ],
    licenceNote: PREMISE_LICENCE_NOTE,
  },

  comedy: {
    id: 'comedy',
    label: 'Comedy',
    stakeGrammar: {
      summary:
        'A benign violation: an everyday setup everyone recognises, with one harmless wrong thing happening inside it.',
      countsAs: ['everyday setup + pretend/fake/swap incongruity', 'setup + acted role mismatch', 'setup + harmless prop or label swap'],
      doesNotCount: ['"funny jokes" with no scene', 'a violation with a real victim (harm, theft, real emergency)', 'a lifted stand-up bit or another creator\'s scene'],
      requiredSlots: ['everyday_setup', 'benign_violation'],
      askBuyerFor: 'Describe the real everyday situation and the harmless wrong thing that happens in it.',
    },
    detectStake: (d) => detectNicheStake('comedy', d),
    proof: proofSpec(
      'setup_payoff_card', 'THE SETUP',
      [
        verbatim('setup', 'Everyday setup', true, 'Buyer setup noun verbatim; the card names the scene, it does not fake a reaction.'),
        verbatim('violation', 'The wrong thing', true, 'Buyer violation clause verbatim.'),
        verbatim('benign_marker', 'Benign marker', false, 'Pretend/fake/skit wording verbatim when supplied; taste stays with human approval.'),
      ],
      'No bars and no figures: comedy proof is the setup/payoff contrast, never a view or laugh count.',
      'NEEDS YOUR DETAIL — describe the everyday situation and the harmless wrong thing in it. No scene was invented for this card.',
      'Describe the real everyday situation and the harmless wrong thing that happens in it.',
    ),
    premiseTemplates: [
      { id: 'comedy-situation-reaction', template: '{situation} reaction close up everyday', slots: ['situation'], note: 'Generic everyday reaction only; never a named comedian or special.' },
      { id: 'comedy-prop-hands', template: '{prop} hands everyday situation close up', slots: ['prop'], note: 'The prop doing the wrong job, in hands, already moving.' },
      { id: 'comedy-situation-place', template: '{situation} room waiting everyday', slots: ['situation'], note: 'The recognisable place before anything goes wrong.' },
      // Batch 15A: awkward-silence reaction visual (cluster head
      // reaction/funny in videoSourcing). Stand-up/roast/compilation
      // presenter formats excluded below; base exclusions kept.
      { id: 'comedy-situation-silence', template: '{situation} awkward silence reaction close up', slots: ['situation'], note: 'The held reaction beat, generic everyday scene only; never a named comedian.' },
    ],
    premiseExclusions: [...BASE_EXCLUSIONS, '-standup', '-special', '-prank', '-roast', '-compilation'],
    shotList: shotList([
      { takeNumber: 1, kind: 'on_camera', recordSec: 4, filmWhat: 'Locked-off setup: you in the everyday situation, deadpan, before the wrong thing: {stake}.', framing: 'Phone upright (portrait) propped still at eye level; do not move it between takes so the cuts jump.', sayOrShow: 'Play the setup straight: {stake}', privacyNote: 'Film only people who agreed to be in the scene.' },
      { takeNumber: 2, kind: 'on_camera', recordSec: 3, filmWhat: 'Same locked framing: the violation and your reaction, held a beat longer than comfortable.', framing: 'Phone upright (portrait), identical framing to take one; change only the action or the label.', sayOrShow: 'Land the wrong thing, then hold the reaction.', privacyNote: null },
      { takeNumber: 3, kind: 'b_roll', recordSec: 3, filmWhat: 'Close detail of the prop or place that makes the scene recognisable.', framing: 'Phone upright (portrait), back camera, prop filling the frame, one slow push-in.', sayOrShow: 'No talking; show the prop doing its wrong job.', privacyNote: 'Check the background for private documents, screens or bystanders.' },
    ], 'Comedy shape: locked-off setup, same-frame payoff, prop detail. One performer can shoot all three.'),
    promptRules: [
      { niche: 'comedy', evidence: 'craft_grammar', sourceNote: 'Stake grammar above.', rule: 'Build one benign violation inside a recognisable everyday setup from buyer detail; no real victim, no real emergency, no lifted stand-up material, and no invented scene when the buyer supplied none.' },
      { niche: 'comedy', evidence: 'backlog_n1', sourceNote: 'TECHNIQUE_BACKLOG freeze-frame narrator cold-open, @theo_shakes, n=1.', rule: 'A deadpan backstory voiceover may run over escalating chaos with an on-screen label naming the trope being parodied, freezing on a sting at the chaos peak rather than the start (n=1 backlog observation, not a niche law).' },
      { niche: 'comedy', evidence: 'backlog_n1', sourceNote: 'TECHNIQUE_BACKLOG invariant-delivery repetition, @smiley__candy___, n=1.', rule: 'Repetition gags lock the line and delivery and vary exactly one contextual label per cut, ending on a mandated break beat (n=1 backlog observation, not a niche law).' },
      { niche: 'comedy', evidence: 'backlog_n1', sourceNote: 'TECHNIQUE_BACKLOG lo-fi substitution parody, @taeyoungong, n=1; deadpan authority-address mismatch, @thepostprotocol, n=1.', rule: 'Anti-polish or deadpan-authority mismatch is a deliberate, disclosed choice: substitute exactly one over-produced element or keep delivery grave against an unassuming speaker, and flag the mismatch as intentional in approval (n=1 backlog observations, not a niche law).' },
    ],
    licenceNote:
      'Comedy premise footage carries the highest licence risk: queries exclude stand-up/special/prank formats, sourced clips stay licence-unknown and approval-gated, and the buyer reenacting their own scene always outranks a sourced clip.',
  },

  business: {
    id: 'business',
    label: 'Business',
    stakeGrammar: {
      summary:
        'A named operational cost tied to a business object: rent, wasted stock, empty tables, refunds, ad spend that did or did not return orders.',
      countsAs: ['business object + currency cost', 'business object + named cost phrase (empty tables, no-shows, unsold stock)', 'ad spend + orders it returned, both buyer-supplied'],
      doesNotCount: ['personal savings/investment detail (finance grammar)', '"grow your business" promises with no cost named', 'revenue or growth claims the buyer did not supply'],
      requiredSlots: ['business_object', 'named_cost'],
      askBuyerFor: 'Name the part of the business and the real cost it carries: rent, wasted stock, empty tables, ad spend, refunds.',
    },
    detectStake: (d) => detectNicheStake('business', d),
    proof: proofSpec(
      'cost_ledger', 'FROM YOUR BOOKS',
      [
        verbatim('business_object', 'Part of the business', true, 'Buyer business noun verbatim.'),
        { key: 'named_cost', label: 'Named cost', source: 'buyer_figure', required: true, note: 'Buyer cost phrase or currency figure verbatim; ledger lines only from buyer items.' },
      ],
      'Ledger lines only; bars only when >= 2 comparable buyer currency figures exist, and a total only when buyer line items sum to it.',
      'NEEDS YOUR DETAIL — name the part of the business and the real cost it carries. No figure was invented for this card.',
      'Name the part of the business and the real cost it carries: rent, wasted stock, empty tables, ad spend, refunds.',
    ),
    premiseTemplates: [
      { id: 'business-counter', template: '{business} counter customers hands', slots: ['business'], note: 'The business working, hands and customers, no presenter pitch.' },
      { id: 'business-object-shelf', template: '{object} shop shelf close up hands', slots: ['object'], note: 'The cost-bearing object itself in frame one.' },
      { id: 'business-empty', template: '{business} empty tables waiting', slots: ['business'], note: 'The cost made visible: empty seats, unsold stock, idle counter.' },
    ],
    premiseExclusions: [...BASE_EXCLUSIONS, '-guru', '-course', '-webinar'],
    shotList: shotList([
      { takeNumber: 1, kind: 'on_camera', recordSec: 4, filmWhat: 'You, the owner, face to camera in the business, stating the cost plainly: {stake}.', framing: 'Phone upright (portrait), front camera at eye level, the business visible behind you, light on your face.', sayOrShow: 'Say it in your own words: {stake}', privacyNote: null },
      { takeNumber: 2, kind: 'b_roll', recordSec: 3, filmWhat: 'The cost made visible: empty tables, unsold stock, the idle counter, or orders being packed.', framing: 'Phone upright (portrait), back camera, one slow pan across the real space.', sayOrShow: 'No talking; show the cost.', privacyNote: 'Keep customer faces, plates and payment details out of frame unless they agreed.' },
      { takeNumber: 3, kind: 'screen_proof', recordSec: 3, filmWhat: 'Screen recording of the real bill, order list or ad account behind {stake}, held still.', framing: 'Screen-record in portrait; keep the figure mid-screen, clear of caption bands.', sayOrShow: 'Show the real screen behind: {stake}', privacyNote: 'Hide customer names, phone numbers, account details and other balances. Never type or edit a number.' },
    ], 'Business shape: owner verdict, cost made visible, books on screen.'),
    promptRules: [
      { niche: 'business', evidence: 'craft_grammar', sourceNote: 'Stake grammar above.', rule: 'The hook names the operational cost and the part of the business carrying it, from buyer detail; personal-finance framing and invented revenue/growth claims are cut or flagged.' },
      { niche: 'business', evidence: 'backlog_n1', sourceNote: 'TECHNIQUE_BACKLOG hook-stakes-payoff 60-second story, Danial Roshanfekr YouTube, n=1 low traction; structure itself is standard.', rule: 'Selling stories use three labelled beats — hook, raised stakes (what is lost if nothing changes), payoff — with the stakes line required before any product mention (n=1 backlog observation, not a niche law).' },
      { niche: 'business', evidence: 'craft_grammar', sourceNote: 'Numeric-ledger honesty.', rule: 'Cost ledgers show only buyer line items; a total renders only when those items sum to it exactly.' },
      { niche: 'business', evidence: 'craft_grammar', sourceNote: 'Premise exclusions; guru/course formats excluded.', rule: 'Premise footage shows the business working or its cost visible, never a guru, course pitch or webinar presenter.' },
    ],
    licenceNote: PREMISE_LICENCE_NOTE,
  },

  travel: {
    id: 'travel',
    label: 'Travel',
    stakeGrammar: {
      summary:
        'A named place under a named constraint: days, budget, last bus, closure or weather turning a pretty place into a decision.',
      countsAs: ['capitalised place + days/hours available', 'place + budget figure', 'place + last bus/closure/queue/weather constraint'],
      doesNotCount: ['"beautiful places" with no place named', 'place with no constraint (a postcard, not a decision)', 'prices, distances or timings the buyer did not supply'],
      requiredSlots: ['named_place', 'constraint'],
      askBuyerFor: 'Name the actual place and the constraint that shaped the trip: days, budget, last bus, closure, weather.',
    },
    detectStake: (d) => detectNicheStake('travel', d),
    proof: proofSpec(
      'route_cost_card', 'YOUR TRIP',
      [
        verbatim('place', 'Place', true, 'Buyer place name verbatim, capitalised as supplied.'),
        { key: 'constraint', label: 'Constraint', source: 'buyer_verbatim', required: true, note: 'Buyer constraint verbatim (days, budget, last bus, closure); route lines only from buyer stops.' },
      ],
      'Route/cost lines only; bars only when >= 2 comparable buyer figures (same currency or same day count) exist.',
      'NEEDS YOUR DETAIL — name the place and the constraint that shaped the trip. No figure was invented for this card.',
      'Name the actual place and the constraint that shaped the trip: days, budget, last bus, closure, weather.',
    ),
    premiseTemplates: [
      { id: 'travel-place-walk', template: '{place} street walking morning', slots: ['place'], note: 'The named place at walking pace, already moving; buyer place name only.' },
      { id: 'travel-place-constraint', template: '{place} {constraintObject} close up', slots: ['place', 'constraintObject'], note: 'The constraint object (bus, queue, gate, ticket) in the named place.' },
      { id: 'travel-place-arrive', template: '{place} arrival station road view', slots: ['place'], note: 'Arrival geography, not a presenter vlog frame.' },
      // Batch 15A: market-street walking visual (cluster head
      // walking/street in videoSourcing). Vlog/guide/itinerary
      // presenter formats excluded below; base exclusions kept.
      { id: 'travel-place-market', template: '{place} market street walking morning', slots: ['place'], note: 'Place at street level already moving; buyer place name only, no presenter.' },
    ],
    premiseExclusions: [...BASE_EXCLUSIONS, '-vlog', '-guide', '-guided', '-itinerary'],
    shotList: shotList([
      { takeNumber: 1, kind: 'b_roll', recordSec: 4, filmWhat: 'The named place with its constraint visible: {stake}. Street, gate, queue, last bus — whatever shaped the trip.', framing: 'Phone upright (portrait), back camera, one slow walking push-in; keep the place recognisable in frame one.', sayOrShow: 'Show the place under its constraint: {stake}', privacyNote: 'Keep strangers\' faces and vehicle plates out of frame where you can.' },
      { takeNumber: 2, kind: 'on_camera', recordSec: 3, filmWhat: 'You at the place, face to camera, saying the decision the constraint forced.', framing: 'Phone upright (portrait), front camera at eye level, the place visible behind you.', sayOrShow: 'Say it in your own words: {stake}', privacyNote: null },
      { takeNumber: 3, kind: 'b_roll', recordSec: 3, filmWhat: 'Route detail in your hand: ticket, map, signboard or timetable, held still.', framing: 'Phone upright (portrait), back camera close on the detail, readable muted.', sayOrShow: 'No talking; hold the route detail still.', privacyNote: 'Hide booking references, full name and payment details on tickets before filming.' },
    ], 'Travel shape: place under constraint first, decision on camera, route detail last.'),
    promptRules: [
      { niche: 'travel', evidence: 'craft_grammar', sourceNote: 'Stake grammar above.', rule: 'The hook names the place and its constraint from buyer detail; postcard openings with no decision, and invented prices/distances/timings, are rewritten or flagged.' },
      { niche: 'travel', evidence: 'backlog_n1', sourceNote: 'TECHNIQUE_BACKLOG beat-sync montage planning (travel application), n=1.', rule: 'Montage travel cuts budget shot count and durations from the music beat grid and warn when the script needs more shots than footage or tempo allows; talking beats skip beat-snapping (n=1 backlog observation, not a niche law).' },
      { niche: 'travel', evidence: 'backlog_n1', sourceNote: 'TECHNIQUE_BACKLOG pop-in collage layout preset, @willrvail, n=1.', rule: 'Recap beats may use a pop-in collage of buyer place panels with a flash on the first frame; panels are buyer material or licence-unknown premise clips, disclosed as such (n=1 backlog observation, not a niche law).' },
      { niche: 'travel', evidence: 'craft_grammar', sourceNote: 'Premise exclusions; vlog/guide presenter formats excluded.', rule: 'Premise footage shows the named place and its constraint object, never a vlog presenter or guide talking to camera; place names come from buyer detail only.' },
    ],
    licenceNote: PREMISE_LICENCE_NOTE,
  },
});

export const NICHE_PROFILE_LIST: readonly NicheProfile[] = Object.freeze(
  NICHE_IDS.map((id) => NICHE_PROFILES[id]),
);

/** Flat prompt-rule array for the generation brain. */
export const NICHE_PROMPT_RULES: readonly NichePromptRule[] = Object.freeze(
  NICHE_PROFILE_LIST.flatMap((p) => p.promptRules),
);

/** Prompt-rule strings per niche (backlog rules carry n=1 inline). */
export const NICHE_PROMPT_RULE_STRINGS: Readonly<Record<NicheId, readonly string[]>> =
  deepFreeze(Object.fromEntries(
    NICHE_PROFILE_LIST.map((p) => [p.id, p.promptRules.map((r) => r.rule)]),
  ) as Record<NicheId, string[]>);

/**
 * Resolve a free-text topic/niche to a profile, or null. Unknown
 * topics return null — they never silently borrow the finance
 * grammar, which is the leak this module exists to stop.
 */
const NICHE_KEYWORDS: Array<[NicheId, RegExp]> = [
  ['business', /\b(shops?|stores?|cafes?|restaurants?|customers?|clients?|orders?|sales|startups?|agencies|agency|salons?|business|d2c|inventory|bakery|kirana)\b/i],
  ['fitness', /\b(gym|workouts?|fitness|muscle|reps?|pull-?ups?|push-?ups?|weight loss|training|yoga|running|marathon|deadlift|bench press)\b/i],
  ['food', /\b(recipes?|cooking|cook|dishes|dish|food|kitchen|baking|chef|restaurant food|meals?)\b/i],
  ['comedy', /\b(comedy|funny|sketches|sketch|jokes?|memes?|humour|humor|stand-?up)\b/i],
  ['education', /\b(education|study|exams?|teachers?|students?|learning|school|college|tuition|concepts?|courses?)\b/i],
  ['travel', /\b(travel|trips?|itinerary|destinations?|tours?|trek|backpacking|holidays?|vacations?)\b/i],
  ['tech', /\b(tech|technology|software|apps?|ai tools?|coding|code|saas|gadgets?|phone review|automation|workflows?)\b/i],
  ['finance', /\b(finance|money|invest\w*|savings?|salary|rent|loans?|emi|tax|mutual funds?|stock market|budgeting|credit cards?|insurance|crypto\w*)\b/i],
];

function resolveNicheIdInner(
  topicOrNiche: string | undefined | null,
): NicheId | null {
  if (typeof topicOrNiche !== 'string' || nicheTextBlocked(topicOrNiche)) return null;
  const raw = topicOrNiche.trim().toLowerCase();
  if (!raw) return null;
  if ((NICHE_IDS as readonly string[]).includes(raw)) return raw as NicheId;
  for (const [id, re] of NICHE_KEYWORDS) {
    if (re.test(raw)) return id;
  }
  return null;
}

function getNicheProfileInner(
  topicOrNiche: string | undefined | null,
): NicheProfile | null {
  const id = resolveNicheId(topicOrNiche);
  return id ? NICHE_PROFILES[id] : null;
}

/* ------------------------------------------------------------------ */
/* Batch 26E: panel-facing niche stake read                            */
/* ------------------------------------------------------------------ */

export interface PanelNicheStakeRead {
  /** Resolved niche id, or null when neither niche nor topic resolves. */
  nicheId: NicheId | null;
  /** Which caller string resolved it ('niche' | 'topic' | 'unresolved'). */
  resolvedFrom: 'niche' | 'topic' | 'unresolved';
  /** Detector verdict; null when unresolved (never borrowed grammar). */
  hasStake: boolean | null;
  /** Filled required slots / required slots, 0..1; null unresolved. */
  score: number | null;
  missing: string[];
  evidence: string;
  disclosure: string;
}

/**
 * Panel read (batch 26E): resolve the cell niche, then run that
 * niche's stake detector over the fixture detail. Resolution tries
 * the declared niche string first, then the topic; an unresolved
 * niche returns hasStake null — the panel must fail closed on it,
 * never silently borrow finance grammar (batch-14 anti-leak rule).
 * This is a craft read over fixture text, not a live measurement.
 */
function panelNicheStakeReadInner(input: {
  niche?: string | null;
  topic?: string | null;
  buyerDetail?: string | null;
}): PanelNicheStakeRead {
  if (!isRec(input)) input = {};
  const fromNiche = resolveNicheId(input.niche);
  const nicheId = fromNiche ?? resolveNicheId(input.topic);
  if (!nicheId) {
    return {
      nicheId: null,
      resolvedFrom: 'unresolved',
      hasStake: null,
      score: null,
      missing: ['niche_resolution'],
      evidence:
        'Neither the declared niche nor the topic resolves to a known niche profile; no stake grammar was borrowed.',
      disclosure:
        'niche stake UNMEASURED (unresolved niche) — fail closed, never scored with another niche\'s grammar',
    };
  }
  const read = detectNicheStake(nicheId, input.buyerDetail);
  const resolvedFrom = fromNiche ? 'niche' : 'topic';
  return {
    nicheId,
    resolvedFrom,
    hasStake: read.hasStake,
    score: read.score,
    missing: [...read.missing],
    evidence: read.evidence,
    disclosure:
      `niche ${nicheId} resolved from ${resolvedFrom}; stake detector ` +
      `${read.hasStake ? 'has stake' : `missing ${read.missing.join(', ') || 'slots'}`} ` +
      `(score ${read.score}) over fixture detail — craft read, not live measurement`,
  };
}

// Batch 104 (batch103 hunt #3): getter-safe public surface. A
// throwing slots/panel-input getter fails closed generic
// (unmeasured stake, honest placeholder, no queries, unresolved
// niche), never echoing and never borrowing another grammar.
export function detectNicheStake(
  niche: NicheId,
  buyerDetail: string | undefined | null,
): NicheStakeRead {
  try { return detectNicheStakeInner(niche, buyerDetail); }
  catch {
    return {
      niche, hasStake: false, score: 0, slots: [],
      missing: ['niche_resolution'],
      evidence: 'Stake input corrupt — stake unmeasured; no other niche grammar was borrowed.',
      directive: 'Choose a known niche before stake can be judged; nothing was invented.',
    };
  }
}
export function planNicheProofCard(
  niche: NicheId,
  buyerDetail: string | undefined | null,
): NicheProofPlan {
  try { return planNicheProofCardInner(niche, buyerDetail); }
  catch {
    return {
      kind: 'honest_placeholder', niche, layoutKind: 'receipt_bars',
      label: 'needs-buyer-input',
      onFrameText: 'NICHE UNMEASURED',
      askBuyerFor: 'Choose a known niche; no proof card was borrowed from another niche.',
      missing: ['niche_resolution'],
      note: 'Proof input corrupt — proof unmeasured, nothing invented and no grammar borrowed.',
    };
  }
}
export function buildNichePremiseQueries(
  niche: NicheId,
  slots: Record<string, string>,
  maxQueries = 5,
): string[] {
  try { return buildNichePremiseQueriesInner(niche, slots, maxQueries); }
  catch { return []; }
}
export function buildNicheShotList(
  niche: NicheId,
  buyerDetail?: string | null,
): NicheShotList {
  try { return buildNicheShotListInner(niche, buyerDetail); }
  catch {
    return {
      niche, budgetSec: 0, totalRecordSec: 0, takes: [],
      note: 'Shot-list input corrupt — shot list unmeasured; no other niche template was borrowed.',
      uploadInstruction: '', stakeFilled: false,
    };
  }
}
export function nichePromptBlock(niche: NicheId): string {
  try { return nichePromptBlockInner(niche); }
  catch {
    return 'NICHE GRAMMAR unavailable — unknown niche, unmeasured; no other niche grammar was borrowed and no figure, result, place or trend may be invented.';
  }
}
export function resolveNicheId(
  topicOrNiche: string | undefined | null,
): NicheId | null {
  try { return resolveNicheIdInner(topicOrNiche); }
  catch { return null; }
}
export function getNicheProfile(
  topicOrNiche: string | undefined | null,
): NicheProfile | null {
  try { return getNicheProfileInner(topicOrNiche); }
  catch { return null; }
}
export function panelNicheStakeRead(
  input: Parameters<typeof panelNicheStakeReadInner>[0],
): PanelNicheStakeRead {
  try { return panelNicheStakeReadInner(input); }
  catch {
    return {
      nicheId: null, resolvedFrom: 'unresolved',
      hasStake: null, score: null,
      missing: ['niche_resolution'],
      evidence:
        'Panel input corrupt — neither the declared niche nor the topic resolves to a known niche profile; no stake grammar was borrowed.',
      disclosure:
        'niche stake UNMEASURED (unresolved niche) — fail closed, never scored with another niche\'s grammar',
    };
  }
}
