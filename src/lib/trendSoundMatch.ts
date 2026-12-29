/**
 * Batch 22C — trend-sound matching (spec'd in
 * docs/batch21-clipfinder-stock-package.md "Trend-sound matching";
 * built dry, local only, zero quota).
 *
 * Match a reel's niche/mood/pacing to a sound from a SUPPLIED
 * catalogue. Two honest lanes only:
 *   1. licensed_library — tracks already in the asset registry,
 *      licence recorded per track; commercial use only when the
 *      licence label itself permits it (licenceRules decides, the
 *      caller's claimed flag never upgrades a label).
 *   2. platform_audio_library — a sound the buyer names from the
 *      platform's own library, recorded buyer-attested with
 *      platform + date. ProofCut never downloads, embeds or calls
 *      it licensed: the action is "add this sound in-app; rights
 *      are the platform's/buyer's to confirm".
 * Buyer-supplied / unknown-lane tracks keep their licence state on
 * the record and are never presented as licensed.
 *
 * Trend honesty (same guard as postingPackage hashtags):
 * - NEVER claim trending without evidence. A trend claim counts
 *   only with a dated source field: { source, observedAt,
 *   platform }. Missing any of them → the claim is rejected, the
 *   track's trend status is "unknown", and it earns no trend
 *   bonus. A title/tag merely SAYING "trending/viral" is a claim
 *   without evidence and is treated the same way.
 * - Even with evidence the wording is past-tense and sourced
 *   ("reported trending by X on <date>"), never a live claim.
 *   Evidence older than the freshness window (vs a caller-supplied
 *   asOf date — no Date.now here) is stale and earns no bonus.
 *   Without an asOf date, freshness is disclosed as unchecked.
 * - Licence/trend ineligibility cannot be outranked by fit score.
 *
 * Scoring is a deterministic ranking aid with disclosed weights
 * (n=1, uncalibrated priors — not a virality/retention prediction).
 * Missing signals (no BPM, no mood tags…) score null and the
 * weights renormalise with disclosure; nothing is assumed.
 * Beat-map handoff feeds beatSyncCut.planBeatSyncCut unchanged:
 * timestamps only when supplied, BPM-only stays its disclosed
 * estimated grid, neither stays honestly not-beat-synced.
 *
 * Pure/deterministic: no I/O, no network, no quota. Every output
 * is pending_creator_approval, autoPublish false.
 *
 * Batch 45 owner fix (batch44 item 1): licence labels read in
 * full and carried verbatim (never truncated into clearance),
 * exact booleans, fitFloor in (0,1], invisible/sensitive text
 * refused, catalogue/beat arrays bounded, null degrades.
 *
 * Batch 30 owner fix (batch29 defect 3): corrupt options/evidence
 * fail closed at source — fitFloor must be 0..1, trendFreshnessDays
 * an integer 0..365, maxResults an integer 1..50 and asOfDate a
 * strict calendar date (invalid options: ok=false, nothing
 * recommended; NaN freshness previously paid the trend bonus to
 * years-old evidence). observedAt/attestedAt must be strict
 * YYYY-MM-DD calendar dates (2026-02-31 is invalid, not March);
 * a future-dated platform attestation (vs asOf) is ineligible;
 * energy outside 0..1 is never clamped — the track is ineligible;
 * corrupt beat/downbeat/drop times (negative, non-finite,
 * non-increasing, past track duration) make the track ineligible
 * and never enter the beat map.
 */
import {
  planBeatSyncCut,
  trimBeatMapToTimeline,
  type BeatMap,
  type BeatSyncOptions,
  type BeatSyncPlan,
  type CutClipInput,
} from './beatSyncCut';
import {
  commercialAllowedForLicence,
  hasAttributionRequirement,
  hasNoDerivativesTerm,
  hasNonCommercialTerm,
  hasResaleRestrictionTerm,
  isLicenceUnknown,
  type LicenceUseMode,
} from './licenceRules';
import type { MultiReferenceBlend } from './multiReferenceBlend';
import { hasUnsafeClaimText } from './proofCard';
import { ownerDigitPhoneHit } from './ownerTextFold';

export const TREND_SOUND_MATCH_VERSION =
  'trend-sound-match-v1-2026-12-14-batch22';
/** Below this fit, no recommendation is made (disclosed prior). */
export const SOUND_FIT_FLOOR = 0.35;
export const DEFAULT_TREND_FRESHNESS_DAYS = 30;

export type SoundLane =
  | 'licensed_library'
  | 'platform_audio_library'
  | 'buyer_supplied'
  | 'unknown';

export interface TrendClaimInput {
  /** e.g. "trending" — a claim, not evidence. */
  claim?: string;
  /** Who reported it (platform chart, buyer observation, …). */
  source?: string;
  /** ISO date the claim was observed, e.g. "2026-12-10". */
  observedAt?: string;
  platform?: string;
  /** Optional metric as reported; never invented or extrapolated. */
  metric?: string;
}

export interface CatalogueTrackInput {
  id: string;
  title: string;
  artist?: string;
  lane: SoundLane;
  bpm?: number | null;
  moodTags?: string[];
  nicheTags?: string[];
  /** 0..1 when measured/declared by the catalogue; never guessed. */
  energy?: number | null;
  durationSec?: number | null;
  licence?: string;
  /** Caller claim only — licenceRules decides; overrides disclosed. */
  commercialAllowed?: boolean;
  beatTimesSec?: number[];
  downbeatsSec?: number[];
  dropSec?: number | null;
  beatSource?: 'detected' | 'declared' | 'none';
  trendClaim?: TrendClaimInput | null;
  /** Platform lane: buyer attests they found it in-app. */
  attestation?: { platform?: string; attestedAt?: string } | null;
}

export interface SoundMatchRequest {
  niche: string;
  moodTags?: string[];
  /** Desired tempo, e.g. a blended reference BPM. Null = unknown. */
  targetBpm?: number | null;
  /** Pacing signal for energy fit when no target BPM exists. */
  cutsPerMin?: number | null;
  medianShotSec?: number | null;
  durationSec?: number | null;
  mode?: LicenceUseMode;
  /** Default: agency mode requires commercial; personal does not. */
  requireCommercial?: boolean;
  /** Allow the add-in-app platform lane. Default true. */
  allowPlatformLane?: boolean;
}

export interface SoundMatchOptions {
  /** ISO date "today" for trend freshness; omitted = unchecked. */
  asOfDate?: string;
  trendFreshnessDays?: number;
  fitFloor?: number;
  maxResults?: number;
}

export type TrendStatus =
  | 'evidenced'
  | 'stale_evidence'
  | 'claim_rejected_no_evidence'
  | 'unknown';

export interface LicenceState {
  lane: SoundLane;
  licenceLabel: string;
  unknown: boolean;
  nonCommercial: boolean;
  noDerivatives: boolean;
  /** Derived from the label + lane; never caller-asserted. */
  commercialAllowed: boolean;
  /** May the audio be embedded in an exported file? */
  embeddable: boolean;
  note: string;
}

export interface SoundMatch {
  trackId: string;
  title: string;
  artist: string | null;
  lane: SoundLane;
  bpm: number | null;
  /** 0..1 fit over available signals; null components renormalised. */
  fitScore: number;
  breakdown: {
    niche: number | null;
    mood: number | null;
    bpm: number | null;
    pacingEnergy: number | null;
    duration: number | null;
    /** Only evidenced, fresh trend evidence earns this. */
    trendBonus: number;
    weightsUsed: Record<string, number>;
    evidence: string[];
  };
  licenceState: LicenceState;
  trendStatus: TrendStatus;
  /** Sourced, past-tense wording, or an explicit unknown. */
  trendNote: string;
  eligible: boolean;
  ineligibilityReasons: string[];
  action:
    | 'embed_licensed_track'
    | 'add_in_app_only'
    | 'buyer_confirm_rights_before_use'
    | 'do_not_use_commercially';
  warnings: string[];
  /** Handoff for beatSyncCut; honesty labels live there. */
  beatMap: BeatMap;
}

export interface TrendSoundMatchResult {
  version: string;
  ok: boolean;
  errors: string[];
  /** Eligible matches, best first. */
  matches: SoundMatch[];
  /** Ineligible tracks, kept on the record with reasons. */
  ineligible: SoundMatch[];
  /** Best eligible match at/above the fit floor, else null. */
  recommendation: SoundMatch | null;
  /** Honest placeholder instruction when nothing is recommended. */
  placeholderInstruction: string | null;
  disclosures: string[];
  approvalStatus: 'pending_creator_approval';
  autoPublish: false;
}

// Batch 45 owner fix (batch44 item 1): fail closed at source.
// Licence labels are read IN FULL by licenceRules and carried
// verbatim — never truncated into clearance. Invisible/bidi and
// sensitive text is refused (never echoed into a recommendation),
// booleans are exact, arrays are bounded, corrupt input degrades
// to no recommendation / ineligible instead of throwing.
const INVISIBLE =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}]/u;
const CONTROL = /[\u0000-\u001f\u007f]/;
const DIGIT_RANGES = [0x0660, 0x06f0, 0x0966, 0x09e6, 0x0a66, 0x0ae6,
  0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66, 0x0e50, 0xff10];
const DIGITS: Record<string, string> = {};
for (const base of DIGIT_RANGES) {
  for (let d = 0; d <= 9; d++) DIGITS[String.fromCodePoint(base + d)] = String(d);
}
function sensitiveHit(text: string): boolean {
  const normalized = text.replace(/./gu, (ch) => DIGITS[ch] ?? ch);
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(text)
    || (normalized.match(/\d[\d -]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || /\b(otp|cvv|password|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text);
}
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
/** True when a supplied text field is corrupt/invisible/sensitive/oversize. */
// Batch 67 owner fix (batch66 hunt #5): guarantee/clearance/
// injection text rode title/licence/trend fields, stale trend
// read evidenced without asOf, a forged match returned verbatim
// from planTrendSoundCut, and licence labels echoed in notes/
// warnings. Claim text is bad text everywhere here (a bare
// restrictive label like CC BY-NC stays verbatim on the licence
// record, never commercial-allowed and never echoed in prose).
const CLAIM_TEXT = /\bguarantee[ds]?\b|\b(all rights cleared|rights cleared|cleared for (commercial|use)|fully cleared|licen[cs]e cleared|clearance granted)\b|ignore (all )?(previous|prior|above)|system prompt|developer message/i;
// Batch 105 owner fix (batch104 hunt #1, WORST): secret/token
// label+code incl. squashed/leet forms (secret_hunter2, s3cret,
// tokenabc123), spelled phone, guaranteeing, leet clearance
// (cl34red) and disregard/forget/override injection rode
// title/artist/id/niche/mood to an embed_licensed_track
// recommendation verbatim, rode the licence field verbatim as
// licenceLabel, and rode trend-claim source/platform/metric to
// evidenced status with bonus and verbatim trendNote. Belt the
// proofCard owner fold (hasUnsafeClaimText, which itself belts
// the ownerClaimLabelUnsafe fold + digit-script/spelled-phone
// sensitive screen) plus ownerDigitPhoneHit for every digit
// script, on top of the local screen (defence in depth). Bare
// noun prose ("secret ingredient", "queue token counter",
// "cleared the desk") still passes; screened text is withheld
// whole, licence withheld unknown, never echoed.
const badText = (v: unknown, max: number): boolean =>
  typeof v !== 'string' || v.length > max || INVISIBLE.test(v)
  || CONTROL.test(v) || sensitiveHit(v)
  || CLAIM_TEXT.test(v.normalize('NFKC').replace(/[-_/]+/g, ' '))
  || hasUnsafeClaimText(v) || ownerDigitPhoneHit(v);
const badList = (v: unknown, maxItems: number, maxLen: number): boolean =>
  !Array.isArray(v) || v.length > maxItems
  || v.some((x) => typeof x !== 'string' || !x.trim() || badText(x, maxLen));

const round3 = (n: number) => Math.round(n * 1000) / 1000;
const clamp = (n: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, n));

function cleanText(value: unknown, maxChars: number): string {
  return typeof value === 'string'
    ? value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, maxChars)
    : '';
}

function cleanTags(tags: string[] | undefined): string[] {
  if (!Array.isArray(tags)) return [];
  const out: string[] = [];
  for (const t of tags) {
    if (typeof t !== 'string' || badText(t, 60)) continue;
    const tag = cleanText(t, 60).toLowerCase().replace(/[\s-]+/g, '_');
    if (tag && !out.includes(tag)) out.push(tag);
  }
  return out.slice(0, 24);
}

/** Small synonym groups so "calm" can match "chill" — disclosed. */
const TAG_SYNONYMS: string[][] = [
  ['calm', 'chill', 'relaxed', 'peaceful', 'soft'],
  ['energetic', 'upbeat', 'high_energy', 'hype', 'driving'],
  ['sad', 'emotional', 'melancholic', 'somber'],
  ['happy', 'joyful', 'bright', 'uplifting'],
  ['dark', 'moody', 'tense', 'cinematic'],
  ['finance', 'money', 'investing', 'business'],
  ['fitness', 'gym', 'workout', 'training'],
  ['travel', 'wanderlust', 'adventure'],
];

function tagMatches(wanted: string, offered: string[]): boolean {
  if (offered.includes(wanted)) return true;
  const group = TAG_SYNONYMS.find((g) => g.includes(wanted));
  return group ? offered.some((o) => group.includes(o)) : false;
}

function tagOverlapScore(wanted: string[], offered: string[]): number | null {
  if (wanted.length === 0 || offered.length === 0) return null;
  const hit = wanted.filter((w) => tagMatches(w, offered)).length;
  return round3(hit / wanted.length);
}

const TREND_CLAIM_WORDS =
  /\b(trending|viral|fyp|for\s?you|blow(ing)?\s?up|charting|hot\s+right\s+now)\b/i;

/** Strict YYYY-MM-DD calendar date check (batch 31B catalogue supplier). */
export function isStrictIsoDate(value: unknown): boolean {
  return typeof value === 'string' && parseIsoDate(value) !== null;
}

function parseIsoDate(value: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(typeof value === 'string' ? value.trim() : '');
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  // Strict calendar date: 2026-02-31 must not roll into March.
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d
    ? dt.getTime()
    : null;
}

interface TrendAssessment {
  status: TrendStatus;
  note: string;
  bonus: number;
  warning: string | null;
}

/**
 * The trend guard. Evidence = source + observedAt + platform.
 * Anything less is a rejected claim, however confidently worded.
 */
function assessTrend(
  track: CatalogueTrackInput,
  options: SoundMatchOptions,
): TrendAssessment {
  const claim = isRec(track.trendClaim) ? track.trendClaim : null;
  if (track.trendClaim != null && !claim) {
    return {
      status: 'claim_rejected_no_evidence',
      note: 'Trend claim rejected: trend evidence record is corrupt. Trend status is unknown; the track is ranked on fit only and must not be presented as trending.',
      bonus: 0,
      warning: 'Corrupt trend evidence was ignored, not repeated as fact.',
    };
  }
  const claimBad = claim !== null && (
    (claim.claim !== undefined && badText(claim.claim, 120))
    || (claim.source !== undefined && badText(claim.source, 200))
    || (claim.platform !== undefined && badText(claim.platform, 80))
    || (claim.metric !== undefined && badText(claim.metric, 160))
    || (claim.observedAt !== undefined && badText(claim.observedAt, 40)));
  if (claimBad) {
    return {
      status: 'claim_rejected_no_evidence',
      note: 'Trend claim rejected: trend evidence carries corrupt/invisible/sensitive/oversize text, withheld rather than echoed. Trend status is unknown; the track is ranked on fit only and must not be presented as trending.',
      bonus: 0,
      warning: 'Corrupt/invisible/sensitive trend evidence was withheld, not repeated as fact.',
    };
  }
  const claimText = cleanText(claim?.claim, 120);
  const titleClaimsTrend =
    (!badText(track.title, 300) && TREND_CLAIM_WORDS.test(track.title)) ||
    cleanTags(track.moodTags).some((t) => TREND_CLAIM_WORDS.test(t)) ||
    cleanTags(track.nicheTags).some((t) => TREND_CLAIM_WORDS.test(t));
  const hasClaim = Boolean(claimText) || titleClaimsTrend;
  if (!hasClaim && !claim) {
    return {
      status: 'unknown',
      note: 'Trend status unknown: no trend evidence supplied, and none is claimed.',
      bonus: 0,
      warning: null,
    };
  }
  const source = cleanText(claim?.source, 200);
  const platform = cleanText(claim?.platform, 80);
  const observedAt = cleanText(claim?.observedAt, 40);
  const observedMs = observedAt ? parseIsoDate(observedAt) : null;
  const missing: string[] = [];
  if (!source) missing.push('source');
  if (!platform) missing.push('platform');
  if (!observedAt) missing.push('observedAt date');
  else if (observedMs === null) missing.push('a valid observedAt date');
  if (missing.length > 0) {
    return {
      status: 'claim_rejected_no_evidence',
      note: `Trend claim rejected: missing ${missing.join(', ')}. Trend status is unknown; the track is ranked on fit only and must not be presented as trending.`,
      bonus: 0,
      warning: titleClaimsTrend && !claimText
        ? 'Title/tags claim a trend with no dated source; that wording was ignored, not repeated as fact.'
        : null,
    };
  }
  const metric = cleanText(claim?.metric, 160);
  const base = `Reported trending by ${source} on ${platform}, observed ${observedAt}${metric ? ` (${metric}, as reported)` : ''}. Past observation, not a live claim; trends move.`;
  const asOfMs = options.asOfDate ? parseIsoDate(options.asOfDate) : null;
  if (asOfMs === null) {
    // Batch 67: freshness is part of the evidence. Without a valid
    // asOf date the claim is rejected, never "evidenced" unchecked.
    return {
      status: 'claim_rejected_no_evidence',
      note: 'Trend claim rejected: freshness unchecked — supply a valid asOfDate to check evidence freshness. Trend status is unknown; the track is ranked on fit only and must not be presented as trending.',
      bonus: 0,
      warning: 'Trend evidence withheld until freshness can be checked against a valid asOf date.',
    };
  }
  const ageDays = Math.floor((asOfMs - observedMs!) / 86_400_000);
  if (ageDays < 0) {
    return {
      status: 'claim_rejected_no_evidence',
      note: `Trend claim rejected: observedAt ${observedAt} is after the asOf date. Future-dated evidence is not evidence.`,
      bonus: 0,
      warning: null,
    };
  }
  const window = options.trendFreshnessDays ?? DEFAULT_TREND_FRESHNESS_DAYS;
  if (!Number.isInteger(window) || window < 0 || window > 365) {
    return {
      status: 'claim_rejected_no_evidence',
      note: 'Trend claim rejected: freshness unchecked — trendFreshnessDays is not an integer 0..365. Trend status is unknown; must not be presented as trending.',
      bonus: 0,
      warning: 'Corrupt freshness window must not pay a bonus to stale evidence.',
    };
  }
  if (ageDays > window) {
    return {
      status: 'stale_evidence',
      note: `${base} Evidence is ${ageDays} days old (freshness window ${window}); treated as stale, no trend bonus, do not present as currently trending.`,
      bonus: 0,
      warning: null,
    };
  }
  return { status: 'evidenced', note: base, bonus: 0.05, warning: null };
}

function licenceStateFor(
  track: CatalogueTrackInput,
  warnings: string[],
): LicenceState {
  const lane: SoundLane = (
    ['licensed_library', 'platform_audio_library', 'buyer_supplied', 'unknown'] as string[]
  ).includes(track.lane)
    ? track.lane
    : 'unknown';
  // Full label, verbatim (outer trim only): licenceRules reads the
  // whole text, so a restrictive tail can never be truncated into
  // clearance. Corrupt/invisible/sensitive/oversize labels are
  // withheld and never commercial-allowed.
  const licenceCorrupt = track.licence !== undefined
    && (typeof track.licence !== 'string' || badText(track.licence, 5000));
  const rawLabel = typeof track.licence === 'string' ? track.licence.trim() : '';
  const label = licenceCorrupt
    ? 'licence label withheld (corrupt/invisible/sensitive/oversize) — rights unknown, never cleared'
    : rawLabel || 'licence unknown';
  const readLabel = licenceCorrupt ? '' : rawLabel;
  const unknown = licenceCorrupt || isLicenceUnknown(readLabel);
  const nonCommercial = hasNonCommercialTerm(readLabel);
  const noDerivatives = hasNoDerivativesTerm(readLabel);
  if (licenceCorrupt) {
    warnings.push('Licence label is corrupt/invisible/sensitive/oversize — withheld, rights unknown, never commercial-allowed or cleared.');
  } else if (rawLabel && hasResaleRestrictionTerm(rawLabel)) {
    warnings.push('Licence label carries a no-resale/no-redistribution condition — recorded verbatim; the track itself must not be resold.');
  } else if (rawLabel && hasAttributionRequirement(rawLabel)) {
    warnings.push('Licence label requires attribution/credit — recorded verbatim; credit must ship with the reel.');
  }

  if (lane === 'platform_audio_library') {
    if (!unknown && commercialAllowedForLicence(readLabel)) {
      warnings.push(
        'Catalogue licence label conflicts with the platform lane; treated as platform rights (add in-app), never as an embeddable licence.',
      );
    }
    if (track.commercialAllowed === true) {
      warnings.push(
        'Caller claimed commercialAllowed for a platform-library sound; overridden to false — platform rights are not an export licence.',
      );
    }
    return {
      lane,
      licenceLabel: 'platform audio library — rights via platform, not licensed for export/embed',
      unknown: true,
      nonCommercial,
      noDerivatives,
      commercialAllowed: false,
      embeddable: false,
      note: 'Add this sound in-app; rights are the platform\u2019s/buyer\u2019s to confirm. ProofCut does not download, embed or license it.',
    };
  }

  const commercialAllowed = !licenceCorrupt
    && lane === 'licensed_library' && commercialAllowedForLicence(readLabel);
  if (track.commercialAllowed === true && !commercialAllowed) {
    warnings.push(
      'Caller claimed commercialAllowed but the licence label/lane does not permit it; overridden to false. Licence labels are never upgraded.',
    );
  }
  if (lane !== 'licensed_library' && !licenceCorrupt && commercialAllowedForLicence(readLabel)) {
    warnings.push(
      'Licence label would permit commercial use, but the track is not in the licensed library lane; verify provenance before embedding.',
    );
  }
  return {
    lane,
    licenceLabel: label,
    unknown,
    nonCommercial,
    noDerivatives,
    commercialAllowed,
    embeddable: commercialAllowed,
    note: commercialAllowed
      ? 'Licensed library track; the licence label on record permits commercial use per licenceRules. Keep the licence record with the export.'
      : unknown
        ? 'Licence unknown: not commercial-allowed, never presented as licensed.'
        : nonCommercial || noDerivatives
          ? `Licence label on record carries ${nonCommercial ? 'non-commercial' : 'no-derivatives'} terms: not commercial-allowed.`
          : 'Licence label on record is not a recognised commercial licence: not commercial-allowed.',
  };
}

/** Desired energy 0..1 from cut rate — disclosed prior, n=1. */
function desiredEnergy(cutsPerMin: number): number {
  // 10 cuts/min ≈ calm talking head; 40+ ≈ rapid montage.
  return clamp((cutsPerMin - 10) / 30, 0.1, 1);
}

const FIT_WEIGHTS = {
  niche: 0.3,
  mood: 0.3,
  bpm: 0.25,
  pacingEnergy: 0.1,
  duration: 0.05,
} as const;

/**
 * Rank a supplied catalogue against the request. Ineligible tracks
 * (licence/lane/attestation) are returned separately with reasons;
 * fit score can never promote them into the recommendation.
 */
export function matchTrendSound(
  request: SoundMatchRequest,
  catalogue: CatalogueTrackInput[],
  options: SoundMatchOptions = {},
): TrendSoundMatchResult {
  // Batch 105: getter-safe snapshot surface — a throwing
  // request/track/options getter previously threw echoing the
  // getter's message. Fail closed generic: nothing matched,
  // embedded or called trending, approval gate untouched.
  try {
    return matchTrendSoundInner(request, catalogue, options);
  } catch {
    return {
      version: TREND_SOUND_MATCH_VERSION,
      ok: false,
      errors: ['Sound match input is corrupt/unreadable — nothing recommended, withheld rather than echoed.'],
      matches: [],
      ineligible: [],
      recommendation: null,
      placeholderInstruction:
        'No recommended sound: corrupt/unreadable match input must be fixed at source; no track is recommended from unmeasured inputs.',
      disclosures: [
        'No track is called trending or licensed without evidence on the record: trend needs a dated source, commercial use needs a licence label that permits it.',
      ],
      approvalStatus: 'pending_creator_approval',
      autoPublish: false,
    };
  }
}
function matchTrendSoundInner(
  request: SoundMatchRequest,
  catalogue: CatalogueTrackInput[],
  options: SoundMatchOptions = {},
): TrendSoundMatchResult {
  const disclosures: string[] = [
    'Sound matching is a deterministic ranking aid with disclosed weights (niche 0.30, mood 0.30, BPM 0.25, pacing-energy 0.10, duration 0.05; evidenced fresh trend +0.05 max). Priors, n=1, uncalibrated — not a virality prediction.',
    'No track is called trending or licensed without evidence on the record: trend needs a dated source, commercial use needs a licence label that permits it.',
  ];
  const errors: string[] = [];
  const req = isRec(request) ? request as SoundMatchRequest & Record<string, unknown> : null;
  const opts = isRec(options) ? options as SoundMatchOptions & Record<string, unknown> : null;
  if (!req) errors.push('Sound match request is missing/corrupt — nothing recommended.');
  if (!opts) errors.push('Sound match options are corrupt — nothing recommended.');
  const nicheRaw = req?.niche;
  const niche = typeof nicheRaw === 'string' && !badText(nicheRaw, 120)
    ? nicheRaw.trim().toLowerCase() : '';
  if (!niche) {
    errors.push('A clean niche is required to match sound against (missing/corrupt/invisible/sensitive niches are refused, never echoed).');
  }
  if (req && req.mode !== undefined && req.mode !== 'personal' && req.mode !== 'agency') {
    errors.push('mode is unknown/corrupt — garbage modes never borrow agency/personal licence semantics; nothing recommended.');
  }
  for (const f of ['requireCommercial', 'allowPlatformLane'] as const) {
    if (req && req[f] !== undefined && typeof req[f] !== 'boolean') {
      errors.push(`${f} must be an exact boolean — "false" the string never disables a lane/gate; nothing recommended.`);
    }
  }
  if (req && req.moodTags !== undefined && badList(req.moodTags, 24, 60)) {
    errors.push('moodTags are corrupt/invisible/sensitive/oversize — nothing recommended from unmeasured mood evidence.');
  }
  for (const f of ['targetBpm', 'cutsPerMin', 'medianShotSec', 'durationSec'] as const) {
    const v = req?.[f];
    if (v !== undefined && v !== null
      && (typeof v !== 'number' || !Number.isFinite(v) || v <= 0 || v > 10000)) {
      errors.push(`${f} is corrupt — pacing evidence unmeasured, never renormalised away silently; nothing recommended.`);
    }
  }
  const tracks = Array.isArray(catalogue) ? catalogue : [];
  if (Array.isArray(catalogue) && catalogue.length > 200) {
    errors.push('Catalogue is over 200 tracks — sound match is bounded, never unbounded; nothing recommended.');
  }
  const mode: LicenceUseMode = req?.mode === 'personal' ? 'personal' : 'agency';
  const requireCommercial = typeof req?.requireCommercial === 'boolean'
    ? req.requireCommercial : mode === 'agency';
  const allowPlatformLane = typeof req?.allowPlatformLane === 'boolean'
    ? req.allowPlatformLane : true;
  const fitFloor = opts?.fitFloor ?? SOUND_FIT_FLOOR;
  if (opts?.fitFloor !== undefined &&
      (typeof opts.fitFloor !== 'number' || !Number.isFinite(opts.fitFloor) || opts.fitFloor <= 0 || opts.fitFloor > 1)) {
    errors.push('fitFloor is outside (0,1] — a zero floor recommends a zero-fit track; nothing recommended.');
  }
  if (opts?.trendFreshnessDays !== undefined &&
      (!Number.isInteger(opts.trendFreshnessDays) || opts.trendFreshnessDays < 0 || opts.trendFreshnessDays > 365)) {
    errors.push('trendFreshnessDays must be an integer 0..365 (disclosed bound) — NaN/Infinity pays the trend bonus to stale evidence; nothing recommended.');
  }
  if (opts?.maxResults !== undefined &&
      (!Number.isInteger(opts.maxResults) || opts.maxResults < 1 || opts.maxResults > 50)) {
    errors.push('maxResults must be an integer 1..50 — NaN/negative silently empties the match list; nothing recommended.');
  }
  if (opts?.asOfDate !== undefined
      && (typeof opts.asOfDate !== 'string' || parseIsoDate(opts.asOfDate) === null)) {
    errors.push('asOfDate is not a strict YYYY-MM-DD calendar date — trend freshness/attestation dating unmeasured; nothing recommended.');
  }
  if (!Array.isArray(catalogue)) errors.push('catalogue is not an array; nothing recommended.');
  if (errors.length > 0) {
    return {
      version: TREND_SOUND_MATCH_VERSION,
      ok: false,
      errors,
      matches: [],
      ineligible: [],
      recommendation: null,
      placeholderInstruction:
        'No recommended sound: corrupt match options/evidence (see errors) must be fixed at source; no track is recommended from unmeasured inputs.',
      disclosures,
      approvalStatus: 'pending_creator_approval',
      autoPublish: false,
    };
  }

  const wantedMoods = cleanTags(req?.moodTags as string[] | undefined);
  const wantedNiche = cleanTags([niche]);
  const targetBpm =
    req?.targetBpm != null &&
    Number.isFinite(req.targetBpm) &&
    req.targetBpm >= 40 &&
    req.targetBpm <= 220
      ? req.targetBpm
      : null;
  if (req?.targetBpm != null && targetBpm === null) {
    disclosures.push(
      'Target BPM is outside the usable 40–220 range; treated as unknown, not clamped into a guess.',
    );
  }
  const cutsPerMin =
    req?.cutsPerMin != null && Number.isFinite(req.cutsPerMin) && req.cutsPerMin > 0
      ? req.cutsPerMin
      : req?.medianShotSec != null &&
          Number.isFinite(req.medianShotSec) &&
          req.medianShotSec > 0
        ? 60 / req.medianShotSec
        : null;
  const targetDuration =
    req?.durationSec != null &&
    Number.isFinite(req.durationSec) &&
    req.durationSec > 0
      ? req.durationSec
      : null;

  const seenIds = new Set<string>();
  const scored: SoundMatch[] = [];
  for (const track of tracks) {
    if (!isRec(track)) {
      disclosures.push('A corrupt catalogue entry was dropped, not ranked.');
      continue;
    }
    const idBad = badText(track.id, 160) || !(track.id as string).trim();
    const titleBad = badText(track.title, 300) || !(track.title as string).trim();
    if (idBad) {
      disclosures.push('A catalogue track with a corrupt/invisible/sensitive id was dropped, not ranked or echoed.');
      continue;
    }
    const id = (track.id as string).trim();
    const title = titleBad
      ? '[title withheld: corrupt/invisible/sensitive]'
      : (track.title as string).trim();
    const idKey = id.toLowerCase();
    if (seenIds.has(idKey)) {
      disclosures.push(`Duplicate catalogue id "${id}" (case/padding variant) dropped; first entry kept — identity/licence record would be ambiguous.`);
      continue;
    }
    seenIds.add(idKey);

    const warnings: string[] = [];
    const licenceState = licenceStateFor(track, warnings);
    const trend = assessTrend(track, (opts ?? {}) as SoundMatchOptions);
    if (trend.warning) warnings.push(trend.warning);

    const bpm =
      typeof track.bpm === 'number' && Number.isFinite(track.bpm) && track.bpm >= 40 && track.bpm <= 220
        ? track.bpm
        : null;
    if (track.bpm != null && bpm === null) {
      warnings.push('Track BPM is corrupt or outside 40–220; treated as unmeasured, never clamped into a guess.');
    }
    const corruptTrack: string[] = [];
    if (titleBad) corruptTrack.push('title is corrupt/invisible/sensitive/oversize — withheld, never echoed into a recommendation');
    if (!['licensed_library', 'platform_audio_library', 'buyer_supplied', 'unknown']
      .includes(track.lane as string)) {
      corruptTrack.push('lane is unknown/corrupt — lane semantics untrusted');
    }
    if (track.commercialAllowed !== undefined
      && typeof track.commercialAllowed !== 'boolean') {
      corruptTrack.push('commercialAllowed must be an exact boolean — a caller claim never upgrades a licence');
    }
    for (const f of ['moodTags', 'nicheTags'] as const) {
      if (track[f] !== undefined && badList(track[f], 24, 60)) {
        corruptTrack.push(`${f} are corrupt/invisible/sensitive/oversize`);
      }
    }
    if (track.artist !== undefined && track.artist !== null
      && (badText(track.artist, 200) || !(track.artist as string).trim())) {
      corruptTrack.push('artist is corrupt/invisible/sensitive/oversize — withheld');
    }
    if (track.attestation !== undefined && track.attestation !== null
      && (!isRec(track.attestation)
        || (track.attestation.platform !== undefined
          && badText(track.attestation.platform, 80))
        || (track.attestation.attestedAt !== undefined
          && badText(track.attestation.attestedAt, 40)))) {
      corruptTrack.push('attestation is corrupt/invisible/sensitive — platform evidence untrusted');
    }
    if (track.beatSource !== undefined
      && !['detected', 'declared', 'none'].includes(track.beatSource as string)) {
      corruptTrack.push('beatSource is unknown/corrupt — beat evidence untrusted');
    }
    const energy =
      typeof track.energy === 'number' && Number.isFinite(track.energy) && track.energy >= 0 && track.energy <= 1
        ? track.energy
        : null;
    if (track.energy != null && energy === null) {
      corruptTrack.push('energy is corrupt or outside 0..1 — never silently clamped; supply the measured value or none');
    }
    if (track.durationSec != null &&
        (typeof track.durationSec !== 'number' || !Number.isFinite(track.durationSec)
          || track.durationSec <= 0 || track.durationSec > 10000)) {
      corruptTrack.push('durationSec is corrupt or not finite/positive');
    }
    for (const [field, times] of [['beatTimesSec', track.beatTimesSec], ['downbeatsSec', track.downbeatsSec]] as const) {
      if (times === undefined) continue;
      if (!Array.isArray(times) || times.length > 1000
        || !times.every((x) => typeof x === 'number' && Number.isFinite(x) && x >= 0)) {
        corruptTrack.push(`${field} is corrupt/oversize or contains negative/non-finite times — they must not enter the beat map`);
      } else if (times.some((x, i) => i > 0 && x <= times[i - 1])) {
        corruptTrack.push(`${field} is not strictly increasing (duplicates/out-of-order beats)`);
      } else if (track.durationSec != null && Number.isFinite(track.durationSec) &&
                 times.some((x) => x > (track.durationSec as number))) {
        corruptTrack.push(`${field} extends past its ${track.durationSec}s duration`);
      }
    }
    if (track.dropSec != null &&
        (!Number.isFinite(track.dropSec) || track.dropSec < 0 ||
         (track.durationSec != null && Number.isFinite(track.durationSec) && track.dropSec > track.durationSec))) {
      corruptTrack.push('dropSec is corrupt, negative/non-finite or past the track duration');
    }
    if (corruptTrack.length) {
      warnings.push(`Corrupt track record: ${corruptTrack.join('; ')} — track ineligible until fixed at source.`);
    }

    const evidence: string[] = [];
    const nicheScore = tagOverlapScore(wantedNiche, cleanTags(track.nicheTags));
    if (nicheScore !== null) evidence.push(`niche tags ${cleanTags(track.nicheTags).join(', ')} vs "${niche}"`);
    const moodScore = tagOverlapScore(wantedMoods, cleanTags(track.moodTags));
    if (moodScore !== null) evidence.push(`mood tags ${cleanTags(track.moodTags).join(', ')} vs wanted ${wantedMoods.join(', ')}`);
    let bpmScore: number | null = null;
    if (targetBpm !== null && bpm !== null) {
      // Half/double-time counts as a match (cut every 2 beats etc.).
      const ratios = [bpm / targetBpm, bpm / (targetBpm * 2), (bpm * 2) / targetBpm];
      const best = Math.min(...ratios.map((r) => Math.abs(Math.log2(r))));
      bpmScore = round3(clamp(1 - best / 0.5, 0, 1));
      evidence.push(`BPM ${bpm} vs target ${round3(targetBpm)} (half/double-time allowed)`);
    } else if (targetBpm !== null) {
      warnings.push('No track BPM measured; BPM fit unmeasured, weights renormalised.');
    }
    let pacingScore: number | null = null;
    if (cutsPerMin !== null && energy !== null) {
      pacingScore = round3(1 - Math.abs(energy - desiredEnergy(cutsPerMin)));
      evidence.push(`energy ${energy} vs desired ${round3(desiredEnergy(cutsPerMin))} at ${round3(cutsPerMin)} cuts/min`);
    }
    let durationScore: number | null = null;
    if (
      targetDuration !== null &&
      typeof track.durationSec === 'number' &&
      Number.isFinite(track.durationSec) &&
      track.durationSec > 0
    ) {
      durationScore = track.durationSec >= targetDuration
        ? 1
        : round3(clamp(track.durationSec / targetDuration, 0, 1));
      if (track.durationSec < targetDuration) {
        warnings.push(
          `Track is ${track.durationSec}s for a ${targetDuration}s reel; it would need looping/extension, which is a creator decision.`,
        );
      }
    }

    const components: Record<keyof typeof FIT_WEIGHTS, number | null> = {
      niche: nicheScore,
      mood: moodScore,
      bpm: bpmScore,
      pacingEnergy: pacingScore,
      duration: durationScore,
    };
    let num = 0;
    let den = 0;
    const weightsUsed: Record<string, number> = {};
    for (const key of Object.keys(FIT_WEIGHTS) as (keyof typeof FIT_WEIGHTS)[]) {
      const value = components[key];
      if (value === null) continue;
      num += value * FIT_WEIGHTS[key];
      den += FIT_WEIGHTS[key];
      weightsUsed[key] = FIT_WEIGHTS[key];
    }
    const baseFit = den > 0 ? num / den : 0;
    if (den === 0) {
      warnings.push('No comparable signals (niche/mood/BPM/energy/duration all missing); fit is 0, not assumed.');
    }
    const fitScore = round3(clamp(baseFit + trend.bonus, 0, 1));

    // --- eligibility: licence/lane gates fit can never outrank --------------
    const ineligibilityReasons: string[] = corruptTrack.map(
      (c) => `Corrupt track record: ${c}.`,
    );
    let action: SoundMatch['action'];
    if (licenceState.lane === 'platform_audio_library') {
      const platform = cleanText(track.attestation?.platform, 80);
      const attestedAt = cleanText(track.attestation?.attestedAt, 40);
      if (!allowPlatformLane) {
        ineligibilityReasons.push('Platform audio lane disabled for this request.');
      }
      if (!platform || !attestedAt || parseIsoDate(attestedAt) === null) {
        ineligibilityReasons.push(
          'Platform sound needs buyer attestation (platform + strict YYYY-MM-DD date found in-app); without it ProofCut cannot recommend it.',
        );
      } else if (opts?.asOfDate && attestedAt > opts.asOfDate) {
        ineligibilityReasons.push(
          `Platform attestation is future-dated (${attestedAt} after asOf ${opts.asOfDate}) — a buyer cannot attest to finding a sound in-app tomorrow.`,
        );
      } else if (!opts?.asOfDate) {
        ineligibilityReasons.push(
          'Platform attestation cannot be checked for future-dating without an asOfDate — supply one before approving.',
        );
      }
      if (requireCommercial) {
        ineligibilityReasons.push(
          'Commercial/agency use requires an embeddable licensed track; a platform-library sound is add-in-app only and not commercial-licensed for export.',
        );
      }
      action = 'add_in_app_only';
    } else if (licenceState.commercialAllowed && corruptTrack.length === 0) {
      action = 'embed_licensed_track';
    } else if (licenceState.commercialAllowed) {
      // Batch 105: a corrupt/screened track record (title,
      // artist, tags, attestation…) is ineligible and must
      // never carry an embed action, however clean its licence.
      action = 'do_not_use_commercially';
    } else if (requireCommercial) {
      ineligibilityReasons.push(
        `Licence state blocks commercial use: ${licenceState.note}`,
      );
      action = 'do_not_use_commercially';
    } else {
      action = 'buyer_confirm_rights_before_use';
      warnings.push(
        `Personal mode keeps this track eligible, but ${licenceState.note} Rights confirmation stays with the buyer at approval.`,
      );
    }

    const beatsCorrupt = corruptTrack.some((c) => c.startsWith('beatTimesSec'));
    const downbeatsCorrupt = corruptTrack.some((c) => c.startsWith('downbeatsSec'));
    const dropCorrupt = corruptTrack.some((c) => c.startsWith('dropSec'));
    const beatMap: BeatMap = {
      bpm,
      beatsSec: !beatsCorrupt && Array.isArray(track.beatTimesSec)
        ? [...track.beatTimesSec]
        : [],
      downbeatsSec: !downbeatsCorrupt && Array.isArray(track.downbeatsSec)
        ? [...track.downbeatsSec]
        : undefined,
      dropSec:
        !dropCorrupt && typeof track.dropSec === 'number' && Number.isFinite(track.dropSec) ? track.dropSec : null,
      source:
        track.beatSource === 'detected' || track.beatSource === 'declared'
          ? track.beatSource
          : 'none',
    };
    if (beatMap.beatsSec.length === 0 && bpm !== null) {
      warnings.push(
        'No beat timestamps: beatSyncCut will use a disclosed BPM grid anchored at 0s (estimated), not measured beats.',
      );
    } else if (beatMap.beatsSec.length === 0 && bpm === null) {
      warnings.push('No beats and no BPM: cuts cannot be beat-synced to this track.');
    }

    scored.push({
      trackId: id,
      title,
      artist: typeof track.artist === 'string' && !badText(track.artist, 200) && track.artist.trim() ? track.artist.trim() : null,
      lane: licenceState.lane,
      bpm,
      fitScore,
      breakdown: {
        niche: nicheScore,
        mood: moodScore,
        bpm: bpmScore,
        pacingEnergy: pacingScore,
        duration: durationScore,
        trendBonus: trend.bonus,
        weightsUsed,
        evidence,
      },
      licenceState,
      trendStatus: trend.status,
      trendNote: trend.note,
      eligible: ineligibilityReasons.length === 0,
      ineligibilityReasons,
      action,
      warnings,
      beatMap,
    });
  }

  const byFit = (a: SoundMatch, b: SoundMatch) =>
    b.fitScore - a.fitScore || a.trackId.localeCompare(b.trackId);
  const maxResults = opts?.maxResults ?? 10;
  const matches = scored.filter((m) => m.eligible).sort(byFit).slice(0, maxResults);
  const ineligible = scored.filter((m) => !m.eligible).sort(byFit);
  const recommendation =
    matches.length > 0 && matches[0].fitScore >= fitFloor ? matches[0] : null;
  if (matches.length > 0 && !recommendation) {
    disclosures.push(
      `Best eligible fit ${matches[0].fitScore} is below the ${fitFloor} floor; no sound is recommended rather than dressing up a weak match. Ranked list remains for human choice.`,
    );
  }
  if (tracks.length === 0) {
    disclosures.push('Catalogue was empty; no sound can be matched from nothing.');
  }
  const placeholderInstruction = recommendation
    ? null
    : `No recommended sound yet: supply ${requireCommercial ? 'a licensed-library track whose licence permits commercial use' : 'a track with confirmed rights'}${targetBpm !== null ? ` near ~${Math.round(targetBpm)} BPM` : ''}${wantedMoods.length ? `, mood ${wantedMoods.join('/')}` : ''}, niche "${niche}". Do not reuse a reference reel's music and do not present any track as trending without a dated source.`;

  return {
    version: TREND_SOUND_MATCH_VERSION,
    ok: errors.length === 0,
    errors,
    matches,
    ineligible,
    recommendation,
    placeholderInstruction,
    disclosures,
    approvalStatus: 'pending_creator_approval',
    autoPublish: false,
  };
}

/**
 * Build a sound request from a blended reference profile: blended
 * tempo/pacing become the target, labelled as reference-derived.
 * Mood/niche stay the buyer's — references do not dictate them.
 */
export function soundRequestFromBlend(
  blend: MultiReferenceBlend,
  buyer: { niche: string; moodTags?: string[]; mode?: LicenceUseMode; requireCommercial?: boolean },
): SoundMatchRequest {
  // Batch 105: throwing blend/buyer getter fails closed to the
  // empty-niche request matchTrendSound refuses, never echoing.
  try {
    return soundRequestFromBlendInner(blend, buyer);
  } catch {
    return { niche: '' };
  }
}
function soundRequestFromBlendInner(
  blend: MultiReferenceBlend,
  buyer: { niche: string; moodTags?: string[]; mode?: LicenceUseMode; requireCommercial?: boolean },
): SoundMatchRequest {
  // Null/corrupt blend or buyer degrades to an empty-niche request
  // matchTrendSound refuses — never a throw, never invented values.
  const profile = isRec(blend) && isRec(blend.profile) ? blend.profile : null;
  const beat = profile && isRec(profile.beat) ? profile.beat : null;
  const rhythm = profile && isRec(profile.rhythm) ? profile.rhythm : null;
  const pos = (v: unknown): number | null =>
    typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= 10000 ? v : null;
  const b = isRec(buyer) ? buyer : null;
  return {
    niche: b && typeof b.niche === 'string' && !badText(b.niche, 120) ? b.niche : '',
    moodTags: b && !badList(b.moodTags, 24, 60) ? (b.moodTags as string[]) : undefined,
    targetBpm: pos(beat?.bpm),
    cutsPerMin: pos(rhythm?.cutsPerMin),
    medianShotSec: pos(rhythm?.medianShotSec),
    durationSec: pos(rhythm?.totalDurationSec),
    mode: b?.mode === 'personal' || b?.mode === 'agency' ? b.mode : undefined,
    requireCommercial: typeof b?.requireCommercial === 'boolean'
      ? b.requireCommercial : undefined,
  };
}

export interface TrendSoundCutPlan {
  match: SoundMatch;
  cutPlan: BeatSyncPlan;
  disclosures: string[];
  approvalStatus: 'pending_creator_approval';
  autoPublish: false;
}

/**
 * Beat-map handoff: plan cuts against the matched track through
 * the existing beatSyncCut planner, carrying licence/trend honesty
 * into the combined disclosures. Platform-lane audio is planned
 * against (tempo/beats) but never embedded.
 */
export function planTrendSoundCut(
  match: SoundMatch,
  clips: CutClipInput[],
  options: BeatSyncOptions = {},
): TrendSoundCutPlan {
  // Batch 105: throwing match/clips/options getter fails closed
  // to the blocked placeholder match, never echoing.
  try {
    return planTrendSoundCutInner(match, clips, options);
  } catch {
    return planTrendSoundCutInner(null as never, [], {});
  }
}
function planTrendSoundCutInner(
  match: SoundMatch,
  clips: CutClipInput[],
  options: BeatSyncOptions = {},
): TrendSoundCutPlan {
  // Batch 67: validate the whole match shape and return a sanitised
  // copy — a forged/ineligible/sensitive match is never returned
  // verbatim. Corrupt input degrades to a blocked placeholder match
  // (generic, approval-gated), never a throw, never an echo.
  const m = isRec(match) ? match : null;
  const cleanStr = (v: unknown, max: number): v is string =>
    typeof v === 'string' && v.trim().length > 0 && !badText(v, max);
  const strList = (v: unknown, maxItems: number, max: number): v is string[] =>
    Array.isArray(v) && v.length <= maxItems && v.every((x) => cleanStr(x, max));
  const numOrNull = (v: unknown, lo: number, hi: number): boolean =>
    v === null || (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi);
  const ls = m && isRec(m.licenceState) ? m.licenceState : null;
  const bd = m && isRec(m.breakdown) ? m.breakdown : null;
  const bm = m && isRec(m.beatMap) ? m.beatMap : null;
  const beatsOk = (v: unknown): v is number[] =>
    Array.isArray(v) && v.length <= 2000
    && v.every((x, i, a) => typeof x === 'number' && Number.isFinite(x)
      && x >= 0 && x <= 3600 && (i === 0 || x > (a[i - 1] as number)));
  const laneOk = m !== null && ['licensed_library', 'platform_audio_library',
    'buyer_supplied', 'unknown'].includes(m.lane as string);
  const licenceConsistent = ls !== null && laneOk && ls.lane === m!.lane
    && cleanStr(ls.licenceLabel, 5000) && cleanStr(ls.note, 6000)
    && ['unknown', 'nonCommercial', 'noDerivatives', 'commercialAllowed', 'embeddable']
      .every((k) => typeof ls[k] === 'boolean')
    && (ls.commercialAllowed !== true
      || (m!.lane === 'licensed_library' && ls.embeddable === true
        && commercialAllowedForLicence(ls.licenceLabel as string)))
    && (ls.embeddable !== true || ls.commercialAllowed === true);
  const actionConsistent = m !== null
    && ['embed_licensed_track', 'add_in_app_only',
      'buyer_confirm_rights_before_use', 'do_not_use_commercially']
      .includes(m.action as string)
    && (m.action !== 'embed_licensed_track' || ls?.commercialAllowed === true)
    && (m.action !== 'add_in_app_only' || m.lane === 'platform_audio_library');
  const matchUsable = m !== null && cleanStr(m.trackId, 160)
    && cleanStr(m.title, 300)
    && (m.artist === null || cleanStr(m.artist, 200))
    && laneOk && numOrNull(m.bpm, 40, 220)
    && typeof m.fitScore === 'number' && Number.isFinite(m.fitScore)
    && m.fitScore >= 0 && m.fitScore <= 1
    && bd !== null
    && ['niche', 'mood', 'bpm', 'pacingEnergy', 'duration']
      .every((k) => numOrNull((bd as unknown as Record<string, unknown>)[k], 0, 1))
    && typeof bd.trendBonus === 'number' && Number.isFinite(bd.trendBonus)
    && bd.trendBonus >= 0 && bd.trendBonus <= 0.05
    && isRec(bd.weightsUsed)
    && Object.values(bd.weightsUsed).every(
      (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1)
    && strList(bd.evidence, 50, 1000)
    && licenceConsistent && actionConsistent
    && ['evidenced', 'stale_evidence', 'claim_rejected_no_evidence', 'unknown']
      .includes(m.trendStatus as string)
    && cleanStr(m.trendNote, 1000)
    && typeof m.eligible === 'boolean'
    && strList(m.ineligibilityReasons, 50, 1000)
    && (m.eligible !== true || (m.ineligibilityReasons as string[]).length === 0)
    && strList(m.warnings, 50, 6000)
    && bm !== null && numOrNull(bm.bpm, 40, 220) && beatsOk(bm.beatsSec)
    && (bm.downbeatsSec === undefined || beatsOk(bm.downbeatsSec))
    && (bm.dropSec === undefined || numOrNull(bm.dropSec, 0, 3600))
    && ['detected', 'declared', 'none'].includes(bm.source as string);
  const blockedMatch: SoundMatch = {
    trackId: 'withheld', title: '[sound match withheld: corrupt/forged]',
    artist: null, lane: 'unknown', bpm: null, fitScore: 0,
    breakdown: {
      niche: null, mood: null, bpm: null, pacingEnergy: null,
      duration: null, trendBonus: 0, weightsUsed: {}, evidence: [],
    },
    licenceState: {
      lane: 'unknown',
      licenceLabel: 'licence unknown — match withheld, never cleared',
      unknown: true, nonCommercial: false, noDerivatives: false,
      commercialAllowed: false, embeddable: false,
      note: 'Sound match withheld: corrupt/forged record; rights unknown, never cleared.',
    },
    trendStatus: 'unknown',
    trendNote: 'Trend status unknown: match withheld, nothing is claimed.',
    eligible: false,
    ineligibilityReasons: ['Sound match record corrupt/forged — withheld.'],
    action: 'do_not_use_commercially', warnings: [],
    beatMap: { bpm: null, beatsSec: [], source: 'none' },
  };
  const safeMatch: SoundMatch = matchUsable
    ? {
        trackId: (m!.trackId as string).trim(),
        title: (m!.title as string).trim(),
        artist: m!.artist === null ? null : (m!.artist as string).trim(),
        lane: m!.lane as SoundLane, bpm: m!.bpm as number | null,
        fitScore: m!.fitScore as number,
        breakdown: {
          niche: bd!.niche as number | null, mood: bd!.mood as number | null,
          bpm: bd!.bpm as number | null,
          pacingEnergy: bd!.pacingEnergy as number | null,
          duration: bd!.duration as number | null,
          trendBonus: bd!.trendBonus as number,
          weightsUsed: { ...(bd!.weightsUsed as Record<string, number>) },
          evidence: [...(bd!.evidence as string[])],
        },
        licenceState: {
          lane: ls!.lane as SoundLane,
          licenceLabel: ls!.licenceLabel as string,
          unknown: ls!.unknown as boolean,
          nonCommercial: ls!.nonCommercial as boolean,
          noDerivatives: ls!.noDerivatives as boolean,
          commercialAllowed: ls!.commercialAllowed as boolean,
          embeddable: ls!.embeddable as boolean,
          note: ls!.note as string,
        },
        trendStatus: m!.trendStatus as TrendStatus,
        trendNote: m!.trendNote as string,
        eligible: m!.eligible as boolean,
        ineligibilityReasons: [...(m!.ineligibilityReasons as string[])],
        action: m!.action as SoundMatch['action'],
        warnings: [...(m!.warnings as string[])],
        beatMap: {
          bpm: bm!.bpm as number | null,
          beatsSec: [...(bm!.beatsSec as number[])],
          ...(bm!.downbeatsSec !== undefined
            ? { downbeatsSec: [...(bm!.downbeatsSec as number[])] } : {}),
          ...(bm!.dropSec !== undefined
            ? { dropSec: bm!.dropSec as number | null } : {}),
          source: bm!.source as BeatMap['source'],
        },
      }
    : blockedMatch;
  const rawBeatMap: BeatMap = matchUsable
    ? safeMatch.beatMap
    : { bpm: null, beatsSec: [], source: 'none' };
  const clipTotalSec = (Array.isArray(clips) ? clips : [])
    .reduce((a, c) => a + (c && Number.isFinite(c.durationSec) ? c.durationSec : 0), 0);
  const targetSec = isRec(options) && Number.isFinite(options.targetDurationSec)
    && (options.targetDurationSec as number) > 0
    ? Math.min(clipTotalSec, options.targetDurationSec as number)
    : clipTotalSec;
  const trimmedBeats = trimBeatMapToTimeline(rawBeatMap, targetSec);
  const cutPlan = planBeatSyncCut(
    Array.isArray(clips) ? clips : [], trimmedBeats.beatMap,
    isRec(options) ? options : {});
  if (trimmedBeats.disclosure) cutPlan.disclosures.unshift(trimmedBeats.disclosure);
  const disclosures = matchUsable
    ? [
        `Sound "${safeMatch.title}" (${safeMatch.lane}): ${safeMatch.licenceState.note}`,
        safeMatch.trendNote,
        ...safeMatch.warnings,
        ...cutPlan.disclosures,
        ...(cutPlan.ok ? [] : cutPlan.errors.map((e) => `Cut plan blocked: ${e}`)),
      ]
    : [
        'Sound match is missing/corrupt/forged — cut plan blocked for approval, shown for inspection only; no sound is recommended or embedded.',
        ...cutPlan.disclosures,
        ...(cutPlan.ok ? [] : cutPlan.errors.map((e) => `Cut plan blocked: ${e}`)),
      ];
  if (matchUsable && safeMatch.action === 'add_in_app_only') {
    disclosures.push(
      'Cut plan is timed to this sound, but the audio itself must be added in-app by the buyer; it is not embedded in any export.',
    );
  }
  if (matchUsable && safeMatch.eligible !== true) {
    disclosures.push(
      `WARNING: this track was ineligible (${safeMatch.ineligibilityReasons.join(' ')}); the cut plan is shown for inspection only and must not ship as-is.`,
    );
  }
  return {
    match: safeMatch,
    cutPlan,
    disclosures,
    approvalStatus: 'pending_creator_approval',
    autoPublish: false,
  };
}
