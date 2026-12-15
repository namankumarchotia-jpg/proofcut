/**
 * Saved-Instagram integration, mining sweep 2026-12-15
 * (TECHNIQUE_BACKLOG.md "Saved-Instagram mining 2026-12-15",
 * @__dead_deeds__ saved). Local advisory lint/gates/plans only:
 * providerCalls 0, publishes false, approvalEffect 'none' on
 * every result — nothing here approves, publishes, clears a
 * licence, or weakens an existing gate. Parent wires this into
 * quality-plan / Knowledge Book / geminiPipeline.
 *
 * Top 5: desire hook audit, emotion-first shot plan, authority
 * ladder line-two proof tagging, own-winners pattern plan/gate,
 * tonal pads/drones in key (extends bgmScorecard). Extras:
 * Story Diamond audit, three-move attention arc, word-trigger
 * effect mapping, humanizer phrase pass, outlier-ratio mining.
 *
 * Evidence honesty: every technique is n=1 (one saved reel);
 * thresholds are disclosed working hypotheses, not validated
 * constants. Figures come only from buyerDetail / caller data —
 * a figure in hook/proof text that is not in buyerDetail blocks
 * (fail) and is never "fixed" by inventing a source. Licence
 * notes are carried verbatim and never cleared here
 * (licenceCleared is always false). User overrides are preserved
 * and flagged, never silently dropped.
 *
 * Screened text: caller text that could be echoed is read
 * through the ownerTextFold conventions (same screen as
 * techniqueIntegration20261215). Screened/sensitive text fails
 * closed: a generic withheld issue, never the text itself.
 * Getter-safe: throwing accessors read corrupt, never throw.
 */
import {
  ownerClaimLabelUnsafe,
  ownerDigitPhoneHit,
  ownerTextFoldUnsafe,
} from './ownerTextFold';
import { bgmScorecard, type BgmEnergy, type Density }
  from './techniqueIntegration20261215';

export interface SavedIgIssue {
  code: string;
  severity: 'fail' | 'warn';
  message: string;
}

const fail = (code: string, message: string): SavedIgIssue =>
  ({ code, severity: 'fail', message });
const warn = (code: string, message: string): SavedIgIssue =>
  ({ code, severity: 'warn', message });

/** Advisory envelope stamped on every result. */
export interface SavedIgAdvisory {
  advisoryOnly: true;
  approvalEffect: 'none';
  providerCalls: 0;
  publishes: false;
}
const ADVISORY: SavedIgAdvisory = Object.freeze({
  advisoryOnly: true, approvalEffect: 'none',
  providerCalls: 0, publishes: false,
} as const);

export const SAVED_IG_20261215_EVIDENCE =
  'n=1 per technique (saved-Instagram mining 15 Dec 2026); thresholds are working hypotheses, not validated constants';

export type SavedIgTechniqueId =
  | 'desire_hook' | 'emotion_first_shots' | 'authority_ladder'
  | 'own_winners_pattern' | 'tonal_pads_in_key'
  | 'story_diamond' | 'three_move_attention_arc'
  | 'word_trigger_effects' | 'humanizer_phrase_pass'
  | 'outlier_ratio_mining';

export const SAVED_INSTAGRAM_TECHNIQUES: ReadonlyArray<{
  id: SavedIgTechniqueId; name: string; sourceHandle: string;
  evidence: 'n=1';
}> = Object.freeze([
  { id: 'desire_hook', name: 'Desire hook: outcome + character + timeframe', sourceHandle: '@kallawaymarketing', evidence: 'n=1' },
  { id: 'emotion_first_shots', name: 'Emotion-first shot selection', sourceHandle: '@edits.by_arshad', evidence: 'n=1' },
  { id: 'authority_ladder', name: 'Authority ladder in line two', sourceHandle: '@kallawaymarketing', evidence: 'n=1' },
  { id: 'own_winners_pattern', name: 'Own-winners pattern skill', sourceHandle: '@aansh.ai', evidence: 'n=1' },
  { id: 'tonal_pads_in_key', name: 'Tonal pads/drones in key', sourceHandle: '@multiply.sound', evidence: 'n=1' },
  { id: 'story_diamond', name: 'Story Diamond four-transfer audit', sourceHandle: '@kallawaymarketing', evidence: 'n=1' },
  { id: 'three_move_attention_arc', name: 'Three-move attention arc', sourceHandle: '@nicscaleai', evidence: 'n=1' },
  { id: 'word_trigger_effects', name: 'Word-trigger effect mapping', sourceHandle: '@aansh.ai', evidence: 'n=1' },
  { id: 'humanizer_phrase_pass', name: 'Humanizer stock-phrase pass', sourceHandle: '@buildwithai.club', evidence: 'n=1' },
  { id: 'outlier_ratio_mining', name: 'Outlier-ratio mining', sourceHandle: '@buildwithai.club', evidence: 'n=1' },
] as const);

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Getter-safe snapshot; a throwing accessor reads corrupt. */
function snap(src: unknown, keys: readonly string[]):
  Record<string, unknown> | null {
  try {
    if (!isRec(src)) return null;
    const out: Record<string, unknown> = {};
    for (const k of keys) out[k] = src[k];
    return out;
  } catch {
    return null;
  }
}

/** Getter-safe bounded array copy; corrupt/unbounded reads null. */
function snapArray(src: unknown, max: number): unknown[] | null {
  try {
    if (!Array.isArray(src) || src.length > max) return null;
    const out: unknown[] = [];
    for (let i = 0; i < src.length; i += 1) out.push(src[i]);
    return out;
  } catch {
    return null;
  }
}

const finiteIn = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;

/** True when caller text must be withheld, never echoed. */
export function savedIgTextWithheld(text: unknown): boolean {
  if (typeof text !== 'string') return true;
  if (!text) return false;
  return ownerTextFoldUnsafe(text)
    || ownerClaimLabelUnsafe(text)
    || ownerDigitPhoneHit(text);
}

function cleanOptionalText(
  v: unknown, max: number, label: string, issues: SavedIgIssue[],
): string {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string' || v.length > max
    || savedIgTextWithheld(v)) {
    issues.push(fail('saved_ig_text_withheld',
      `${label} withheld — sensitive/guarantee/injection or corrupt text is never echoed or used to steer; rewrite it. Advisory only, approval gate unchanged.`));
    return '';
  }
  return v;
}

/**
 * Licence note: carried verbatim when benign, withheld generic
 * when screened, and NEVER cleared by this module.
 */
function licenceCarry(
  v: unknown, issues: SavedIgIssue[],
): { licenceNote: string; licenceCleared: false } {
  return {
    licenceNote: cleanOptionalText(v, 500, 'Licence note', issues),
    licenceCleared: false,
  };
}

// ---------------------------------------------------------------------------
// Invented-figure guard: figures only from buyerDetail.
// Canonicalises 10k / 1.5 lakh / 2 crore / 7.9M / ₹1,000 / 30%
// and simple number words, then set-compares values.
// ---------------------------------------------------------------------------

const NUMBER_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7,
  eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60,
  ninety: 90, hundred: 100, thousand: 1000,
};
const MULTIPLIERS: Record<string, number> = {
  k: 1e3, thousand: 1e3, lakh: 1e5, lac: 1e5, m: 1e6,
  million: 1e6, crore: 1e7, cr: 1e7, billion: 1e9, bn: 1e9,
};

/** Canonical numeric values mentioned in text (caller text only). */
export function savedIgFiguresIn(text: string): number[] {
  if (typeof text !== 'string' || text.length > 5000) return [];
  const out: number[] = [];
  const re = /(\d[\d,]*(?:\.\d+)?)\s*(k|thousand|lakh|lac|m|million|crore|cr|billion|bn)?\b/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const base = Number(m[1].replace(/,/g, ''));
    if (!Number.isFinite(base)) continue;
    const mult = m[2] ? MULTIPLIERS[m[2].toLowerCase()] : 1;
    out.push(Math.round(base * mult * 100) / 100);
  }
  for (const w of text.toLowerCase().split(/[^a-z]+/)) {
    if (w in NUMBER_WORDS) out.push(NUMBER_WORDS[w]);
  }
  return out;
}

/**
 * Figures in `text` with no matching value in `buyerDetail`.
 * Empty buyerDetail means every figure in text is unbacked.
 */
export function savedIgInventedFigures(
  text: string, buyerDetail: string,
): number[] {
  const allowed = new Set(savedIgFiguresIn(buyerDetail ?? ''));
  return [...new Set(savedIgFiguresIn(text ?? ''))]
    .filter((v) => !allowed.has(v));
}

function inventedFigureIssues(
  text: string, buyerDetail: string, label: string,
  issues: SavedIgIssue[],
): number[] {
  if (!text) return [];
  const invented = savedIgInventedFigures(text, buyerDetail);
  if (invented.length > 0) {
    issues.push(fail('saved_ig_invented_figure',
      `${label} carries figure(s) ${invented.join(', ')} with no match in buyer-supplied detail — blocked. Figures come only from buyerDetail; supply the real figure there or cut it, never invent one.`));
  }
  return invented;
}

// ---------------------------------------------------------------------------
// 1. Desire hook audit (@kallawaymarketing, n=1)
// ---------------------------------------------------------------------------

const TIMEFRAME_RE =
  /\b(in|within|over|after|by)\s+(\d+|one|two|three|four|five|six|seven|eight|nine|ten|fourteen|fifteen|twenty|thirty|sixty|ninety)\s*(day|week|month|year|hour)s?\b|\b\d+\s*[- ]?(day|week|month|year)\b/i;
const CHARACTER_RE =
  /\b(if you'?re|for|every|any)\s+(a\s+|an\s+)?(founder|coach|creator|freelancer|student|mom|dad|parent|shop ?owner|business owner|salaried|employee|beginner|seller|agency|consultant|teacher|developer|designer|marketer|trader|investor|gym ?goer|new mom|working mom)s?\b/i;
const INFO_TEASE_RE =
  /\b(secret|nobody (tells|talks)|no one (tells|talks)|you won'?t believe|they don'?t want you to know|hidden trick|one trick|stop scrolling)\b/i;

export interface DesireHookResult extends SavedIgAdvisory {
  ok: boolean;
  present: { outcome: boolean; character: boolean; timeframe: boolean };
  missing: Array<'outcome' | 'character' | 'timeframe'>;
  inventedFigures: number[];
  issues: SavedIgIssue[];
}

export function desireHookAudit(input: {
  hookText?: string;
  outcome?: string;
  character?: string;
  timeframe?: string;
  /** Only source of figures allowed in the hook. */
  buyerDetail?: string;
}): DesireHookResult {
  const issues: SavedIgIssue[] = [];
  const s = snap(input, ['hookText', 'outcome', 'character',
    'timeframe', 'buyerDetail']);
  if (!s) {
    return { ...ADVISORY, ok: false,
      present: { outcome: false, character: false, timeframe: false },
      missing: ['outcome', 'character', 'timeframe'],
      inventedFigures: [],
      issues: [fail('desire_hook_unmeasured',
        'Desire hook unmeasured — input corrupt/forged; not passed, nothing echoed.')] };
  }
  const hook = cleanOptionalText(s.hookText, 1000, 'Hook text', issues);
  const outcome = cleanOptionalText(s.outcome, 500, 'Outcome', issues);
  const character = cleanOptionalText(s.character, 300, 'Character', issues);
  const timeframe = cleanOptionalText(s.timeframe, 300, 'Timeframe', issues);
  const buyerDetail = cleanOptionalText(s.buyerDetail, 2000,
    'Buyer detail', issues);

  const present = {
    outcome: Boolean(outcome.trim()),
    character: Boolean(character.trim()) || CHARACTER_RE.test(hook),
    timeframe: Boolean(timeframe.trim()) || TIMEFRAME_RE.test(hook),
  };
  const missing = (Object.keys(present) as Array<keyof typeof present>)
    .filter((k) => !present[k]);
  for (const k of missing) {
    issues.push(warn(`desire_hook_missing_${k}`,
      `Desire hook has no ${k} — lead with the viewer's desired end state tied to a relatable character and a timeframe, filled from buyerDetail only.`));
  }
  if (hook && INFO_TEASE_RE.test(hook) && !present.outcome) {
    issues.push(warn('desire_hook_info_tease',
      'Hook teases secret information instead of naming the desired outcome — the desire-hook hypothesis is that outcome-first attracts buyers over freebie-seekers (n=1).'));
  }
  const inventedFigures = [
    ...inventedFigureIssues(hook, buyerDetail, 'Hook', issues),
    ...inventedFigureIssues(
      `${outcome} ${timeframe}`, buyerDetail, 'Outcome/timeframe', issues),
  ];
  const ok = missing.length === 0
    && !issues.some((i) => i.severity === 'fail');
  return { ...ADVISORY, ok, present, missing,
    inventedFigures: [...new Set(inventedFigures)], issues };
}

// ---------------------------------------------------------------------------
// 2. Emotion-first shot plan (@edits.by_arshad, n=1)
// ---------------------------------------------------------------------------

/** Minimum hold (sec) for an emotional beat, by intensity. */
export const EMOTION_MIN_HOLD_SEC = Object.freeze({
  high: 2.5, medium: 1.8, low: 1.0,
} as const);

export interface EmotionBeatPlan {
  beat: number;
  targetEmotion: string;
  minHoldSec: number;
  holdSec: number | null;
  /** BGM duck-to-silence for natural sound on this beat. */
  duckToSilence: boolean;
  userOverridePreserved: boolean;
}

export interface EmotionShotPlan extends SavedIgAdvisory {
  beats: EmotionBeatPlan[];
  issues: SavedIgIssue[];
}

export function emotionFirstShotPlan(input: {
  beats: Array<{
    targetEmotion?: string;
    /** 0..1 caller-rated emotional intensity. */
    intensity?: number;
    holdSec?: number;
    naturalSoundAvailable?: boolean;
    /** User explicitly wants duck-to-silence kept / not kept. */
    requestedDuckToSilence?: boolean;
  }>;
}): EmotionShotPlan {
  const issues: SavedIgIssue[] = [];
  const s = snap(input, ['beats']);
  const raw = s ? snapArray(s.beats, 100) : null;
  if (!raw || raw.length === 0) {
    return { ...ADVISORY, beats: [],
      issues: [fail('emotion_plan_unmeasured',
        'Emotion-first shot plan unmeasured — beats corrupt/empty/unbounded; no plan claimed.')] };
  }
  const beats: EmotionBeatPlan[] = [];
  raw.forEach((entry, i) => {
    const b = snap(entry, ['targetEmotion', 'intensity', 'holdSec',
      'naturalSoundAvailable', 'requestedDuckToSilence']);
    if (!b || (b.intensity !== undefined && !finiteIn(b.intensity, 0, 1))
      || (b.holdSec !== undefined && !finiteIn(b.holdSec, 0.05, 3600))
      || (b.naturalSoundAvailable !== undefined
        && typeof b.naturalSoundAvailable !== 'boolean')
      || (b.requestedDuckToSilence !== undefined
        && typeof b.requestedDuckToSilence !== 'boolean')) {
      issues.push(fail('emotion_beat_unmeasured',
        `Beat ${i + 1} unmeasured — intensity/hold/flags corrupt; beat not planned, nothing echoed.`));
      return;
    }
    const emotion = cleanOptionalText(b.targetEmotion, 120,
      `Beat ${i + 1} target emotion`, issues).trim().toLowerCase();
    if (!emotion) {
      issues.push(warn('emotion_beat_untagged',
        `Beat ${i + 1} has no target emotion — ask scene emotion, character feeling and audience feeling before choosing wide vs close-up.`));
    }
    const intensity = typeof b.intensity === 'number' ? b.intensity : null;
    if (intensity === null) {
      issues.push(warn('emotion_intensity_unmeasured',
        `Beat ${i + 1} intensity unmeasured — minimum hold uses the medium floor and is shown as unmeasured, not assumed.`));
    }
    const minHoldSec = intensity === null ? EMOTION_MIN_HOLD_SEC.medium
      : intensity >= 0.75 ? EMOTION_MIN_HOLD_SEC.high
      : intensity >= 0.45 ? EMOTION_MIN_HOLD_SEC.medium
      : EMOTION_MIN_HOLD_SEC.low;
    const holdSec = typeof b.holdSec === 'number' ? b.holdSec : null;
    if (holdSec !== null && holdSec < minHoldSec) {
      issues.push(warn('emotion_beat_hold_too_short',
        `Beat ${i + 1} holds ${holdSec}s, under the ${minHoldSec}s minimum for its emotional intensity — hold the feeling longer before cutting.`));
    }
    const recommendedDuck = intensity !== null && intensity >= 0.8
      && b.naturalSoundAvailable === true;
    let duckToSilence = recommendedDuck;
    let userOverridePreserved = false;
    if (typeof b.requestedDuckToSilence === 'boolean') {
      duckToSilence = b.requestedDuckToSilence;
      userOverridePreserved = duckToSilence !== recommendedDuck;
      if (userOverridePreserved) {
        issues.push(warn('emotion_duck_override_preserved',
          `Beat ${i + 1}: user duck-to-silence choice kept over the recommendation — override preserved, flagged not silent.`));
      }
    } else if (intensity !== null && intensity >= 0.8
      && b.naturalSoundAvailable !== true) {
      issues.push(warn('emotion_duck_unavailable',
        `Beat ${i + 1} is peak-emotion but no natural sound is marked available — duck-to-silence cannot be planned on a guess; supply the natural-sound flag.`));
    }
    beats.push({ beat: i + 1, targetEmotion: emotion, minHoldSec,
      holdSec, duckToSilence, userOverridePreserved });
  });
  return { ...ADVISORY, beats, issues };
}

// ---------------------------------------------------------------------------
// 3. Authority ladder line-two proof (@kallawaymarketing, n=1)
// ---------------------------------------------------------------------------

export type AuthorityProofType =
  | 'demonstrated' | 'owned' | 'borrowed' | 'none';
const PROOF_RANK: Record<AuthorityProofType, number> =
  { demonstrated: 3, owned: 2, borrowed: 1, none: 0 };

export interface AuthorityLadderResult extends SavedIgAdvisory {
  proofType: AuthorityProofType;
  /** Strongest proof the buyer actually supplied, if known. */
  strongestAvailable: AuthorityProofType;
  borrowedOnly: boolean;
  inventedFigures: number[];
  issues: SavedIgIssue[];
}

export function authorityLadderAudit(input: {
  lineTwo?: string;
  proofType?: AuthorityProofType;
  /** Buyer-supplied proof availability; never inferred as results. */
  available?: { demonstrated?: boolean; owned?: boolean; borrowed?: boolean };
  buyerDetail?: string;
}): AuthorityLadderResult {
  const issues: SavedIgIssue[] = [];
  const s = snap(input, ['lineTwo', 'proofType', 'available',
    'buyerDetail']);
  if (!s) {
    return { ...ADVISORY, proofType: 'none',
      strongestAvailable: 'none', borrowedOnly: false,
      inventedFigures: [],
      issues: [fail('authority_unmeasured',
        'Authority ladder unmeasured — input corrupt/forged; proof not claimed.')] };
  }
  const lineTwo = cleanOptionalText(s.lineTwo, 1000, 'Line two', issues);
  const buyerDetail = cleanOptionalText(s.buyerDetail, 2000,
    'Buyer detail', issues);
  const avail = snap(s.available, ['demonstrated', 'owned', 'borrowed']);
  if (s.available !== undefined && s.available !== null
    && (!avail || ['demonstrated', 'owned', 'borrowed'].some((k) =>
      avail[k] !== undefined && typeof avail[k] !== 'boolean'))) {
    issues.push(fail('authority_unmeasured',
      'Authority availability corrupt — strongest proof not claimed.'));
  }
  const strongestAvailable: AuthorityProofType =
    avail?.demonstrated === true ? 'demonstrated'
    : avail?.owned === true ? 'owned'
    : avail?.borrowed === true ? 'borrowed' : 'none';

  let proofType: AuthorityProofType = 'none';
  if (s.proofType !== undefined && s.proofType !== null) {
    if (s.proofType === 'demonstrated' || s.proofType === 'owned'
      || s.proofType === 'borrowed' || s.proofType === 'none') {
      proofType = s.proofType;
    } else {
      issues.push(fail('authority_proof_type_invalid',
        'Proof type withheld — not a known ladder rung; tagged none, value never echoed.'));
    }
  } else if (lineTwo) {
    if (/\b(client|student|customer|member)s?\b.*\b(got|reached|hit|made|grew|lost|won|achieved)\b/i.test(lineTwo)) {
      proofType = 'demonstrated';
    } else if (/\b(i|we)\b.*\b(did|built|grew|made|reached|hit|ran|tested)\b/i.test(lineTwo)) {
      proofType = 'owned';
    } else if (/\b(study|research|report|survey|according to|data shows)\b/i.test(lineTwo)) {
      proofType = 'borrowed';
    }
  }

  if (proofType === 'none') {
    issues.push(warn('authority_no_proof',
      'Line two carries no tagged proof — prove the hook: demonstrated results for others, else own results, else a cited third party. Never invent a result to fill the rung.'));
  }
  const borrowedOnly = proofType === 'borrowed'
    && strongestAvailable === 'borrowed';
  if (proofType === 'borrowed') {
    issues.push(warn('authority_borrowed_only',
      borrowedOnly
        ? 'Borrowed-only proof: a cited third party is the strongest rung supplied — reads derivative; flag it in approval and ask the buyer for demonstrated/owned proof.'
        : 'Line two leans on borrowed proof while a stronger rung is supplied — prefer demonstrated over owned over borrowed.'));
  }
  if (PROOF_RANK[proofType] > 0
    && PROOF_RANK[strongestAvailable] > PROOF_RANK[proofType]) {
    issues.push(warn('authority_stronger_available',
      `Stronger proof (${strongestAvailable}) is supplied but line two uses ${proofType} — climb the ladder: demonstrated > owned > borrowed.`));
  }
  if (PROOF_RANK[proofType] > PROOF_RANK[strongestAvailable]
    && s.available !== undefined && s.available !== null) {
    issues.push(fail('authority_proof_not_supplied',
      `Line two claims ${proofType} proof the buyer did not supply — blocked; proof is buyer-supplied only, never invented.`));
  }
  const inventedFigures =
    inventedFigureIssues(lineTwo, buyerDetail, 'Line two', issues);
  return { ...ADVISORY, proofType, strongestAvailable, borrowedOnly,
    inventedFigures, issues };
}

// ---------------------------------------------------------------------------
// 4. Own-winners pattern plan/gate (@aansh.ai, n=1)
// ---------------------------------------------------------------------------

export const OWN_WINNERS_PATTERN_CARD_FIELDS = Object.freeze([
  'hookPattern', 'storyStructure', 'visualAnimation', 'pacing',
  'captionStyle', 'cta',
] as const);

export interface OwnWinnersPlan extends SavedIgAdvisory {
  /** Buyer reels actually used, views-descending. */
  selected: Array<{ views: number; licenceNote: string;
    licenceCleared: false }>;
  /** Explicit sample label, e.g. "n=5 buyer reels". */
  sampleLabel: string;
  patternCardFields: string[];
  /** Extraction is a later provider/human step; not done here. */
  extractionStatus: 'planned_not_run';
  issues: SavedIgIssue[];
}

export function ownWinnersPatternPlan(input: {
  reels: Array<{
    views: number;
    /** Only the buyer's own reels may be distilled. */
    owner: 'buyer' | 'other';
    licenceNote?: string;
  }>;
  topN?: number;
}): OwnWinnersPlan {
  const issues: SavedIgIssue[] = [];
  const s = snap(input, ['reels', 'topN']);
  const raw = s ? snapArray(s.reels, 200) : null;
  const topN = s && s.topN !== undefined ? s.topN : 5;
  if (!raw || !finiteIn(topN, 1, 20) || !Number.isInteger(topN)) {
    return { ...ADVISORY, selected: [], sampleLabel: 'n=0 buyer reels',
      patternCardFields: [...OWN_WINNERS_PATTERN_CARD_FIELDS],
      extractionStatus: 'planned_not_run',
      issues: [fail('own_winners_unmeasured',
        'Own-winners plan unmeasured — reels/topN corrupt or unbounded; no pattern claimed.')] };
  }
  const buyer: OwnWinnersPlan['selected'] = [];
  let othersExcluded = 0;
  raw.forEach((entry, i) => {
    const r = snap(entry, ['views', 'owner', 'licenceNote']);
    if (!r || !finiteIn(r.views, 0, 1e12)
      || (r.owner !== 'buyer' && r.owner !== 'other')) {
      issues.push(fail('own_winners_reel_unmeasured',
        `Reel ${i + 1} unmeasured — views/owner corrupt; excluded, nothing echoed.`));
      return;
    }
    if (r.owner === 'other') {
      othersExcluded += 1;
      return;
    }
    buyer.push({ views: r.views, ...licenceCarry(r.licenceNote, issues) });
  });
  if (othersExcluded > 0) {
    issues.push(warn('own_winners_others_excluded',
      `${othersExcluded} non-buyer reel(s) excluded — distill the buyer's own winners only; other creators' reels are never copied into a pattern skill.`));
  }
  buyer.sort((a, b) => b.views - a.views);
  const selected = buyer.slice(0, topN as number);
  if (selected.length === 0) {
    issues.push(fail('own_winners_none',
      'No buyer-owned reels supplied — pattern skill cannot be planned from other people\'s material.'));
  } else if (selected.length < 3) {
    issues.push(warn('own_winners_thin_sample',
      `Only n=${selected.length} buyer reel(s) — a pattern from under 3 winners is anecdote; label n wherever the card is used.`));
  }
  return { ...ADVISORY, selected,
    sampleLabel: `n=${selected.length} buyer reels`,
    patternCardFields: [...OWN_WINNERS_PATTERN_CARD_FIELDS],
    extractionStatus: 'planned_not_run', issues };
}

// ---------------------------------------------------------------------------
// 5. Tonal pads/drones in key (@multiply.sound, n=1)
//    Extends bgmScorecard: key match + pad under hook.
// ---------------------------------------------------------------------------

const NOTE_PC: Record<string, number> = {
  c: 0, 'b#': 0, 'c#': 1, db: 1, d: 2, 'd#': 3, eb: 3, e: 4,
  fb: 4, 'e#': 5, f: 5, 'f#': 6, gb: 6, g: 7, 'g#': 8, ab: 8,
  a: 9, 'a#': 10, bb: 10, b: 11, cb: 11,
};

/** Parse "A minor" / "C# major" / "Am" / "F#m" to pitch class+mode. */
export function savedIgParseKey(
  key: unknown,
): { pitchClass: number; mode: 'major' | 'minor' } | null {
  if (typeof key !== 'string' || key.length > 40) return null;
  const m = key.trim().toLowerCase()
    .match(/^([a-g](?:#|b)?)\s*(major|minor|maj|min|m)?$/);
  if (!m || !(m[1] in NOTE_PC)) return null;
  const mode = m[2] === 'minor' || m[2] === 'min' || m[2] === 'm'
    ? 'minor' : 'major';
  return { pitchClass: NOTE_PC[m[1]], mode };
}

export interface TonalPadResult extends SavedIgAdvisory {
  verdict: 'in_key' | 'relative' | 'warn' | 'mismatch' | 'unmeasured';
  padUnderHook: boolean;
  userOverridePreserved: boolean;
  licenceNote: string;
  licenceCleared: false;
  issues: SavedIgIssue[];
}

export function tonalPadKeyCheck(input: {
  songKey?: string;
  padKey?: string;
  sfxKeys?: string[];
  padUnderHookPlanned?: boolean;
  /** User explicitly wants / refuses a pad under the hook. */
  requestedPadUnderHook?: boolean;
  licenceNote?: string;
  /** Optional bgmScorecard fields; its issues are merged in. */
  scorecard?: {
    hasVoiceover: boolean;
    vocal: 'none' | 'lyrics' | 'vocal_chops' | 'unknown';
    bpm?: number; energy?: BgmEnergy;
    scriptDensity?: Density; trackDensity?: Density;
  };
}): TonalPadResult {
  const issues: SavedIgIssue[] = [];
  const s = snap(input, ['songKey', 'padKey', 'sfxKeys',
    'padUnderHookPlanned', 'requestedPadUnderHook', 'licenceNote',
    'scorecard']);
  const licence = s ? licenceCarry(s.licenceNote, issues)
    : { licenceNote: '', licenceCleared: false as const };
  if (!s || (s.padUnderHookPlanned !== undefined
      && typeof s.padUnderHookPlanned !== 'boolean')
    || (s.requestedPadUnderHook !== undefined
      && typeof s.requestedPadUnderHook !== 'boolean')) {
    return { ...ADVISORY, verdict: 'unmeasured', padUnderHook: false,
      userOverridePreserved: false, ...licence,
      issues: [...issues, fail('tonal_pad_unmeasured',
        'Tonal pad check unmeasured — input corrupt/forged; key match not claimed.')] };
  }
  // Screen key labels before parsing so screened text never echoes.
  cleanOptionalText(s.songKey, 40, 'Song key', issues);
  cleanOptionalText(s.padKey, 40, 'Pad key', issues);
  const song = savedIgParseKey(s.songKey);
  const pad = savedIgParseKey(s.padKey);

  let padUnderHook = s.padUnderHookPlanned === true;
  let userOverridePreserved = false;
  if (typeof s.requestedPadUnderHook === 'boolean') {
    userOverridePreserved =
      s.requestedPadUnderHook !== padUnderHook;
    padUnderHook = s.requestedPadUnderHook;
    if (userOverridePreserved) {
      issues.push(warn('tonal_pad_override_preserved',
        'User pad-under-hook choice kept over the plan — override preserved, flagged not silent.'));
    }
  } else if (!padUnderHook) {
    issues.push(warn('tonal_pad_not_under_hook',
      'No pad/drone planned under the hook — an in-key pad sets the emotion before the licensed song enters on the beat.'));
  }

  if (s.scorecard !== undefined && s.scorecard !== null) {
    const sc = snap(s.scorecard, ['hasVoiceover', 'vocal', 'bpm',
      'energy', 'scriptDensity', 'trackDensity']);
    if (!sc) {
      issues.push(fail('tonal_pad_scorecard_unmeasured',
        'BGM scorecard fields corrupt — scorecard not merged, track not accepted on missing data.'));
    } else {
      issues.push(...bgmScorecard(sc as never).issues);
    }
  }

  if (!song || !pad) {
    issues.push(fail('tonal_pad_key_unmeasured',
      'Song/pad key unmeasured or unparseable — fail closed; in-key pad not claimed on a guess. Detect the key or supply it.'));
    return { ...ADVISORY, verdict: 'unmeasured', padUnderHook,
      userOverridePreserved, ...licence, issues };
  }
  const relPc = song.mode === 'major'
    ? (song.pitchClass + 9) % 12 : (song.pitchClass + 3) % 12;
  let verdict: TonalPadResult['verdict'];
  if (pad.pitchClass === song.pitchClass && pad.mode === song.mode) {
    verdict = 'in_key';
  } else if (pad.pitchClass === relPc && pad.mode !== song.mode) {
    verdict = 'relative';
    issues.push(warn('tonal_pad_relative_key',
      'Pad is in the relative major/minor — same notes, different centre; audition under the hook before accepting.'));
  } else if (pad.pitchClass === (song.pitchClass + 7) % 12) {
    verdict = 'warn';
    issues.push(warn('tonal_pad_dominant_key',
      'Pad sits a fifth from the song key — can blend as a drone but pulls tonal centre; audition, prefer exact/relative key.'));
  } else {
    verdict = 'mismatch';
    issues.push(fail('tonal_pad_key_mismatch',
      'Pad/drone key does not match the song key (exact, relative or fifth) — out-of-key layers clash; re-pitch the pad into key. Licence of pad/song is not cleared here.'));
  }
  const sfxRaw = s.sfxKeys === undefined ? []
    : snapArray(s.sfxKeys, 50);
  if (sfxRaw === null) {
    issues.push(fail('tonal_sfx_unmeasured',
      'SFX key list corrupt/unbounded — SFX key match not claimed.'));
  } else {
    sfxRaw.forEach((k, i) => {
      cleanOptionalText(k, 40, `SFX ${i + 1} key`, issues);
      const parsed = savedIgParseKey(k);
      if (!parsed) {
        issues.push(warn('tonal_sfx_key_unmeasured',
          `SFX ${i + 1} key unmeasured — keep every SFX in key so layers blend; supply its key.`));
      } else if (parsed.pitchClass !== song.pitchClass
        && parsed.pitchClass !== relPc) {
        issues.push(warn('tonal_sfx_out_of_key',
          `SFX ${i + 1} is out of the song key — re-pitch it in key or cut it.`));
      }
    });
  }
  return { ...ADVISORY, verdict, padUnderHook,
    userOverridePreserved, ...licence, issues };
}

// ---------------------------------------------------------------------------
// Extra: Story Diamond four-transfer audit (@kallawaymarketing)
// ---------------------------------------------------------------------------

export type StoryTransfer = 'value' | 'emotion' | 'curiosity' | 'proof';

export interface StoryDiamondResult extends SavedIgAdvisory {
  present: Record<StoryTransfer, boolean>;
  presentCount: number;
  missing: StoryTransfer[];
  issues: SavedIgIssue[];
}

export function storyDiamondAudit(input: {
  /** Presence flag, or a beat citation string, per transfer. */
  transfers: Partial<Record<StoryTransfer, boolean | string>>;
  goal?: string;
}): StoryDiamondResult {
  const issues: SavedIgIssue[] = [];
  const s = snap(input, ['transfers', 'goal']);
  const t = s ? snap(s.transfers,
    ['value', 'emotion', 'curiosity', 'proof']) : null;
  const goal = s ? cleanOptionalText(s.goal, 500, 'Goal', issues) : '';
  const present: Record<StoryTransfer, boolean> =
    { value: false, emotion: false, curiosity: false, proof: false };
  if (!s || !t) {
    return { ...ADVISORY, present, presentCount: 0,
      missing: ['value', 'emotion', 'curiosity', 'proof'],
      issues: [...issues, fail('story_diamond_unmeasured',
        'Story Diamond unmeasured — transfers corrupt/forged; not passed.')] };
  }
  const salesGoal = /sale|sell|lead|client|conversion|buy|signup|sign-up/i
    .test(goal);
  for (const k of Object.keys(present) as StoryTransfer[]) {
    const v = t[k];
    if (typeof v === 'boolean') {
      present[k] = v;
    } else if (typeof v === 'string' && v.trim()) {
      // Beat citation: screened citations are withheld and do
      // not count as evidence of the transfer.
      present[k] = !savedIgTextWithheld(v) && v.length <= 500;
      if (!present[k]) {
        issues.push(fail('story_diamond_citation_withheld',
          `${k} beat citation withheld — sensitive/guarantee/injection or oversized text never counts as transfer evidence; rewrite it.`));
      }
    } else if (v !== undefined && v !== null && v !== '') {
      issues.push(fail('story_diamond_unmeasured',
        `${k} transfer field corrupt — counted missing, value never echoed.`));
    }
  }
  const missing = (Object.keys(present) as StoryTransfer[])
    .filter((k) => !present[k]);
  for (const k of missing) {
    const hard = salesGoal && (k === 'proof' || k === 'curiosity');
    issues.push((hard ? fail : warn)(`story_diamond_missing_${k}`,
      `Story Diamond missing ${k} transfer${hard ? ' on a sales-goal reel — flagged before render' : ''} — conversion stories activate value, emotion, curiosity and proof (n=1 hypothesis).`));
  }
  return { ...ADVISORY, present,
    presentCount: 4 - missing.length, missing, issues };
}

// ---------------------------------------------------------------------------
// Extra: Three-move attention arc (@nicscaleai, n=1)
// ---------------------------------------------------------------------------

export interface AttentionArcResult extends SavedIgAdvisory {
  moves: { startHigh: boolean; spike: boolean; stack: boolean };
  issues: SavedIgIssue[];
}

export function threeMoveAttentionArcCheck(input: {
  beats: Array<{ attention: number; atSec?: number }>;
  durationSec?: number;
}): AttentionArcResult {
  const issues: SavedIgIssue[] = [];
  const s = snap(input, ['beats', 'durationSec']);
  const raw = s ? snapArray(s.beats, 100) : null;
  const none = { startHigh: false, spike: false, stack: false };
  if (!raw || raw.length < 3
    || (s && s.durationSec !== undefined
      && !finiteIn(s.durationSec, 1, 3600))) {
    return { ...ADVISORY, moves: none,
      issues: [fail('attention_arc_unmeasured',
        'Attention arc unmeasured — beats/duration corrupt or under 3 beats; arc not claimed.')] };
  }
  const attention: number[] = [];
  for (const entry of raw) {
    const b = snap(entry, ['attention', 'atSec']);
    if (!b || !finiteIn(b.attention, 0, 1)
      || (b.atSec !== undefined && !finiteIn(b.atSec, 0, 3600))) {
      return { ...ADVISORY, moves: none,
        issues: [fail('attention_arc_unmeasured',
          'Attention arc unmeasured — a beat attention value is corrupt/NaN; arc not claimed.')] };
    }
    attention.push(b.attention);
  }
  const sub30 = typeof s?.durationSec === 'number'
    && s.durationSec < 30;
  const startFloor = sub30 ? 0.75 : 0.7;
  const startHigh = attention[0] >= startFloor;
  if (!startHigh) {
    issues.push(warn('attention_arc_slow_ramp',
      `Opening beat attention ${attention[0]} is under the ${startFloor} start-high floor${sub30 ? ' for sub-30s reels' : ''} — no slow ramp; front-load the strongest beat.`));
  }
  const spikeWindow = Math.max(2, Math.ceil(attention.length * 0.4));
  const spikePeak = Math.max(...attention.slice(0, spikeWindow));
  const spike = spikePeak > attention[0] && spikePeak >= 0.85;
  if (!spike) {
    issues.push(warn('attention_arc_no_spike',
      'No early spike above the opening — move two spikes higher than the start instead of one mid climax.'));
  }
  const spikeIdx = attention.indexOf(spikePeak);
  const stacked = attention.slice(spikeIdx + 1)
    .filter((a) => a >= 0.6).length;
  const stack = stacked >= 2;
  if (!stack) {
    issues.push(warn('attention_arc_no_stack',
      'Fewer than two stacked payoffs after the spike — move three stacks smaller payoffs rather than letting attention decay.'));
  }
  return { ...ADVISORY, moves: { startHigh, spike, stack }, issues };
}

// ---------------------------------------------------------------------------
// Extra: Word-trigger effect mapping (@aansh.ai, n=1)
// ---------------------------------------------------------------------------

export interface WordTriggerResult extends SavedIgAdvisory {
  mapped: Array<{ word: string; atSec: number; effect: string }>;
  effectCap: number;
  issues: SavedIgIssue[];
}

export function wordTriggerEffectMap(input: {
  triggers: Array<{ word: string; atSec: number; effect: string }>;
  durationSec: number;
  /** User ration override; preserved and flagged if looser. */
  maxEffects?: number;
}): WordTriggerResult {
  const issues: SavedIgIssue[] = [];
  const s = snap(input, ['triggers', 'durationSec', 'maxEffects']);
  const raw = s ? snapArray(s.triggers, 100) : null;
  if (!raw || !s || !finiteIn(s.durationSec, 1, 3600)
    || (s.maxEffects !== undefined
      && (!finiteIn(s.maxEffects, 0, 50)
        || !Number.isInteger(s.maxEffects)))) {
    return { ...ADVISORY, mapped: [], effectCap: 0,
      issues: [fail('word_trigger_unmeasured',
        'Word-trigger map unmeasured — triggers/duration corrupt; no effects mapped.')] };
  }
  const defaultCap = Math.min(5,
    Math.max(1, Math.ceil((s.durationSec as number) / 10)));
  const effectCap = typeof s.maxEffects === 'number'
    ? s.maxEffects : defaultCap;
  if (effectCap > defaultCap) {
    issues.push(warn('word_trigger_cap_override_preserved',
      `User effect cap ${effectCap} kept over the rationed default ${defaultCap} — override preserved, flagged not silent.`));
  }
  const mapped: WordTriggerResult['mapped'] = [];
  const seen = new Set<string>();
  raw.forEach((entry, i) => {
    const t = snap(entry, ['word', 'atSec', 'effect']);
    if (!t || !finiteIn(t.atSec, 0, s.durationSec as number)) {
      issues.push(fail('word_trigger_unmeasured',
        `Trigger ${i + 1} unmeasured — timestamp corrupt/out of reel; not mapped.`));
      return;
    }
    const word = cleanOptionalText(t.word, 80,
      `Trigger ${i + 1} word`, issues).trim();
    const effect = cleanOptionalText(t.effect, 120,
      `Trigger ${i + 1} effect`, issues).trim();
    if (!word || !effect) return;
    const key = `${word.toLowerCase()}|${effect.toLowerCase()}`;
    if (seen.has(key)) {
      issues.push(warn('word_trigger_duplicate',
        `Trigger "${word}" repeats the same effect — one word, one effect; vary or cut the repeat.`));
      return;
    }
    seen.add(key);
    mapped.push({ word, atSec: t.atSec, effect });
  });
  mapped.sort((a, b) => a.atSec - b.atSec);
  for (let i = 1; i < mapped.length; i += 1) {
    if (mapped[i].atSec - mapped[i - 1].atSec < 1.5) {
      issues.push(warn('word_trigger_crowded',
        `Effects at ${mapped[i - 1].atSec}s and ${mapped[i].atSec}s land under 1.5s apart — ration effects so each trigger reads.`));
    }
  }
  if (mapped.length > effectCap) {
    issues.push(warn('word_trigger_over_ration',
      `${mapped.length} trigger effects over the cap of ${effectCap} for a ${s.durationSec}s reel — keep the strongest trigger words, cut the rest.`));
  }
  return { ...ADVISORY, mapped, effectCap, issues };
}

// ---------------------------------------------------------------------------
// Extra: Humanizer stock-phrase pass (@buildwithai.club, n=1)
// ---------------------------------------------------------------------------

export const HUMANIZER_STOCK_PHRASES = Object.freeze([
  "in today's fast-paced world", 'delve', 'dive deep',
  'game-changer', 'game changer', 'unlock the power',
  'elevate your', "it's important to note", 'it is important to note',
  'cutting-edge', 'revolutionize', 'revolutionise', 'seamless',
  'robust', 'tapestry', 'ever-evolving', 'landscape of',
  'when it comes to', 'at the end of the day', 'furthermore',
  'moreover', 'in conclusion', 'look no further', 'supercharge',
  'harness the power', 'take it to the next level', 'synergy',
  'leverage the power', 'world of possibilities',
] as const);

export interface HumanizerResult extends SavedIgAdvisory {
  findings: Array<{ phrase: string; index: number }>;
  /** Always false: buyer words are never auto-replaced. */
  autoReplaced: false;
  issues: SavedIgIssue[];
}

export function humanizerPhrasePass(input: {
  text?: string;
}): HumanizerResult {
  const issues: SavedIgIssue[] = [];
  const s = snap(input, ['text']);
  if (!s || typeof s.text !== 'string' || s.text.length > 5000) {
    return { ...ADVISORY, findings: [], autoReplaced: false,
      issues: [fail('humanizer_unmeasured',
        'Humanizer pass unmeasured — text corrupt/oversized; nothing scanned or echoed.')] };
  }
  if (savedIgTextWithheld(s.text)) {
    // Screened-safe: no scan, no echo, no findings leaked.
    return { ...ADVISORY, findings: [], autoReplaced: false,
      issues: [fail('humanizer_text_withheld',
        'Text withheld — sensitive/guarantee/injection text is never scanned or echoed here; rewrite it first.')] };
  }
  const lower = s.text.toLowerCase();
  const findings: HumanizerResult['findings'] = [];
  for (const phrase of HUMANIZER_STOCK_PHRASES) {
    let from = 0;
    for (;;) {
      const idx = lower.indexOf(phrase, from);
      if (idx < 0) break;
      findings.push({ phrase, index: idx });
      from = idx + phrase.length;
    }
  }
  findings.sort((a, b) => a.index - b.index);
  if (findings.length > 0) {
    issues.push(warn('humanizer_stock_phrases',
      `${findings.length} AI-stock phrase(s) flagged (${[...new Set(findings.map((f) => f.phrase))].join('; ')}) — rewrite in the buyer's own words. Flagged only: never auto-replaced, buyer text unchanged.`));
  }
  return { ...ADVISORY, findings, autoReplaced: false, issues };
}

// ---------------------------------------------------------------------------
// Extra: Outlier-ratio mining plan (@buildwithai.club, n=1)
// ---------------------------------------------------------------------------

export interface OutlierRatioPlan extends SavedIgAdvisory {
  ranked: Array<{
    views: number;
    /** Baseline median the ratio is computed against, disclosed. */
    baselineMedianViews: number;
    ratio: number;
    outlier: boolean;
  }>;
  /** Human-readable baseline disclosure for approval. */
  baselineDisclosure: string;
  issues: SavedIgIssue[];
}

export function outlierRatioMiningPlan(input: {
  reels: Array<{
    views: number;
    accountMedianViews?: number;
    accountHandle?: string;
  }>;
  /** Shared baseline when per-account medians are absent. */
  baselineMedianViews?: number;
}): OutlierRatioPlan {
  const issues: SavedIgIssue[] = [];
  const s = snap(input, ['reels', 'baselineMedianViews']);
  const raw = s ? snapArray(s.reels, 200) : null;
  if (!raw || (s && s.baselineMedianViews !== undefined
      && !finiteIn(s.baselineMedianViews, 1, 1e12))) {
    return { ...ADVISORY, ranked: [],
      baselineDisclosure: 'baseline unmeasured',
      issues: [fail('outlier_ratio_unmeasured',
        'Outlier-ratio plan unmeasured — reels/baseline corrupt; ratios not claimed.')] };
  }
  const ranked: OutlierRatioPlan['ranked'] = [];
  raw.forEach((entry, i) => {
    const r = snap(entry, ['views', 'accountMedianViews',
      'accountHandle']);
    if (!r || !finiteIn(r.views, 0, 1e12)) {
      issues.push(fail('outlier_reel_unmeasured',
        `Reel ${i + 1} unmeasured — views corrupt; excluded from ranking.`));
      return;
    }
    cleanOptionalText(r.accountHandle, 120,
      `Reel ${i + 1} account handle`, issues);
    const baseline = finiteIn(r.accountMedianViews, 1, 1e12)
      ? r.accountMedianViews
      : finiteIn(s?.baselineMedianViews, 1, 1e12)
        ? s.baselineMedianViews : null;
    if (baseline === null) {
      issues.push(fail('outlier_baseline_missing',
        `Reel ${i + 1} has no account-median baseline — ratio fails closed rather than ranking on raw views; supply the median.`));
      return;
    }
    const ratio = Math.round((r.views / baseline) * 100) / 100;
    ranked.push({ views: r.views, baselineMedianViews: baseline,
      ratio, outlier: ratio >= 3 });
  });
  ranked.sort((a, b) => b.ratio - a.ratio);
  const baselines = [...new Set(ranked.map((r) => r.baselineMedianViews))];
  return { ...ADVISORY, ranked,
    baselineDisclosure: ranked.length === 0
      ? 'baseline unmeasured'
      : `ratios = views / account median baseline (${baselines.join(', ')} views, caller-supplied); breakdown covers hook/format/visual structure only, no copying`,
    issues };
}

// ---------------------------------------------------------------------------
// Auto-select by niche/goal + prompt block. User override kept.
// ---------------------------------------------------------------------------

const TECHNIQUE_RULES: Record<SavedIgTechniqueId, string> = {
  desire_hook:
    'Desire hook: outcome + relatable character + timeframe from buyerDetail only; invented figures block; no info-tease opener.',
  emotion_first_shots:
    'Emotion-first shots: tag target emotion per beat, minimum hold on emotional beats, duck BGM to silence for natural sound at peak emotion.',
  authority_ladder:
    'Authority ladder line two: demonstrated > owned > borrowed; borrowed-only flagged; proof buyer-supplied only, never invented.',
  own_winners_pattern:
    'Own-winners pattern: distill the buyer\'s own top reels by views into a pattern card (hook/story/visual/pacing/caption/CTA), n labelled, no copying others.',
  tonal_pads_in_key:
    'Tonal pads in key: pad/drone matched to song key under the hook, SFX in key, song enters on the beat; licence never cleared here.',
  story_diamond:
    'Story Diamond: value + emotion + curiosity + proof transfers all present; missing proof/curiosity flagged on sales-goal reels.',
  three_move_attention_arc:
    'Three-move attention arc: start high, spike early, stack smaller payoffs; no slow ramp, especially sub-30s.',
  word_trigger_effects:
    'Word-trigger effects: one spoken trigger word, one effect/card; ration effects per reel and space them out.',
  humanizer_phrase_pass:
    'Humanizer pass: flag AI-stock phrases for a human rewrite; never auto-replace buyer words.',
  outlier_ratio_mining:
    'Outlier-ratio mining: rank references by views vs account median with the baseline disclosed; structure breakdown only, no copying.',
};

export interface SavedIgPromptSelection extends SavedIgAdvisory {
  techniques: SavedIgTechniqueId[];
  source: 'user_override' | 'auto';
  rules: string[];
  evidenceLabel: string;
  issues: SavedIgIssue[];
}

export function selectSavedInstagramPromptRules(input: {
  niche?: string;
  goal?: string;
  buyerDetail?: string;
  userOverrideTechniques?: SavedIgTechniqueId[];
}): SavedIgPromptSelection {
  const issues: SavedIgIssue[] = [];
  const s = snap(input, ['niche', 'goal', 'buyerDetail',
    'userOverrideTechniques']);
  if (!s) {
    return { ...ADVISORY, techniques: [], source: 'auto', rules: [],
      evidenceLabel: SAVED_IG_20261215_EVIDENCE,
      issues: [fail('saved_ig_prompt_unmeasured',
        'Saved-Instagram prompt selection unmeasured — input corrupt/forged; no rules claimed, nothing echoed.')] };
  }
  const niche = cleanOptionalText(s.niche, 200, 'Niche', issues);
  const goal = cleanOptionalText(s.goal, 500, 'Goal', issues);
  const buyerDetail = cleanOptionalText(s.buyerDetail, 2000,
    'Buyer detail', issues);

  let techniques: SavedIgTechniqueId[] = [];
  let source: 'user_override' | 'auto' = 'auto';
  if (s.userOverrideTechniques !== undefined
    && s.userOverrideTechniques !== null) {
    const raw = snapArray(s.userOverrideTechniques, 10);
    const valid: SavedIgTechniqueId[] = [];
    if (raw) {
      for (const id of raw) {
        if (typeof id === 'string'
          && Object.prototype.hasOwnProperty.call(TECHNIQUE_RULES, id)
          && !valid.includes(id as SavedIgTechniqueId)) {
          valid.push(id as SavedIgTechniqueId);
        } else {
          issues.push(fail('saved_ig_override_invalid',
            'A technique override id was withheld — unknown or screened; never echoed.'));
        }
      }
    }
    if (valid.length > 0) {
      // User override preserved verbatim (order included), even
      // where auto-selection would pick differently.
      techniques = valid;
      source = 'user_override';
    } else {
      issues.push(fail('saved_ig_override_invalid',
        'Technique override unusable — auto-selection used instead.'));
    }
  }
  if (source === 'auto') {
    const hay = `${niche} ${goal}`.toLowerCase();
    const pick = (id: SavedIgTechniqueId) => {
      if (!techniques.includes(id)) techniques.push(id);
    };
    if (/coach|consult|business|agency|sales|sell|lead|client|founder|marketing/.test(hay)) {
      pick('desire_hook'); pick('authority_ladder');
      pick('story_diamond');
    }
    if (/cinematic|film|story|emotion|travel|wedding|documentary|vlog/.test(hay)) {
      pick('emotion_first_shots'); pick('tonal_pads_in_key');
    }
    if (/growth|analytics|views|viral|trend|reference|competitor/.test(hay)) {
      pick('own_winners_pattern'); pick('outlier_ratio_mining');
    }
    if (/script|caption|talking|education|explain|tutorial/.test(hay)) {
      pick('humanizer_phrase_pass'); pick('word_trigger_effects');
    }
    if (/music|sound|song|audio/.test(hay)) pick('tonal_pads_in_key');
    if (/short|hook|retention|pacing|fast/.test(hay)) {
      pick('three_move_attention_arc');
    }
    if (techniques.length === 0) {
      // Core defaults: hook + script hygiene for any niche.
      pick('desire_hook'); pick('humanizer_phrase_pass');
    }
  }

  const rules = techniques.map((id) => TECHNIQUE_RULES[id]);
  if (buyerDetail) {
    rules.push(`Buyer-supplied detail (only figures/proof allowed): ${buyerDetail}`);
  } else {
    rules.push('No buyer figures/proof supplied — keep the reel figure-free or ask; never invent amounts, results or timelines.');
  }
  rules.push(`Evidence: ${SAVED_IG_20261215_EVIDENCE}. Advisory only; human approval gate unchanged; nothing auto-publishes; no licence is cleared here.`);
  return { ...ADVISORY, techniques, source, rules,
    evidenceLabel: SAVED_IG_20261215_EVIDENCE, issues };
}

/** Prompt block for generation: selected rules, n=1 labelled. */
export function savedInstagramPromptBlock(input: {
  niche?: string; goal?: string; buyerDetail?: string;
  userOverrideTechniques?: SavedIgTechniqueId[];
}): string {
  const sel = selectSavedInstagramPromptRules(input);
  return [
    `Saved-Instagram techniques (${sel.techniques.join(', ') || 'none'}; ${sel.source}; ${sel.evidenceLabel}):`,
    ...sel.rules.map((r) => `- ${r}`),
  ].join('\n');
}
