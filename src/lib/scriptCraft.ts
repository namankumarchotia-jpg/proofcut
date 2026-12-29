/**
 * Script writing craft (batch 22 lane D, 14 Dec 2026).
 *
 * Why: dry panel v3 sits at 4.8 with hook ~2.5 and originality ~2 as
 * the binding dimensions, and the live best is 6.2 against an 8-9
 * average target. The existing machinery audits pieces of a script
 * after generation (hookTournament picks a first second, brainRules
 * audits joins/open loops, stanceDetector reads verdicts,
 * originalityLint flags stock phrases) but nothing owned the whole
 * script as writing: hook formula choice per niche, the five-line
 * core, causality across beats, retention beats every 3-5s, whether
 * the hook promise is actually paid by the final beat, anti-generic
 * voice, spoken-line craft for TTS, and a bounded dry repair loop
 * that fixes what can be fixed deterministically before any provider
 * call is spent.
 *
 * This module extends, never duplicates:
 *   - hookTournament.generateStakeHookCandidates (stake-bound hooks)
 *   - nicheGenerality.detectNicheStake / resolveNicheId (stake grammar)
 *   - brainRules.classifyBeatJoin / causalityChainAudit /
 *     fiveLineStoryCoreAudit / fourMistakeHookDiagnostic
 *   - stanceDetector.detectStanceVerdict (verdict/hedge/stuffing read)
 *   - originalityLint.lintOriginality / concreteAnchors /
 *     spellFiguresForVoice / buyerDetailClause
 *   - captionGrammar.captionNumbers (digit + spelled figure values)
 *
 * Honesty rules, same as the rest of the tree:
 *   - No figure, outcome or scene is ever invented. Hook formulas bind
 *     ONLY to buyer-detail tokens; without binding detail they return
 *     needs_buyer_input with the exact ask, never a plausible number.
 *   - Scores here are a dry craft rubric (hook/retention/payoff/voice),
 *     labelled as such. They are not the judge, not the dry panel, and
 *     not a retention prediction. Nothing here touches averagePanel.
 *   - Repairs are deterministic, bounded, itemised in a change log,
 *     and every repaired draft still needs human approval.
 *     Auto-publish stays OFF.
 *   - Dry only: no provider calls. Quota design is exported as data
 *     (SCRIPT_CRAFT_QUOTA_DESIGN) for the coordinator to wire.
 */
import {
  causalityChainAudit,
  classifyBeatJoin,
  fiveLineStoryCoreAudit,
  fourMistakeHookDiagnostic,
  type BeatJoin,
  type BrainIssue,
  type FiveLineStoryCore,
  type ScriptStructure,
} from './brainRules';
import { captionNumbers } from './captionGrammar';
import { generateStakeHookCandidates } from './hookTournament';
import {
  detectNicheStake,
  getNicheProfile,
  resolveNicheId,
  type NicheId,
  type NicheStakeRead,
} from './nicheGenerality';
import {
  buyerDetailClause,
  concreteAnchors,
  lintOriginality,
  spellFiguresForVoice,
} from './originalityLint';
import { stripBracketPlaceholders, CLEARANCE_CLAIM_SOURCE } from './proofCard';
import { detectStanceVerdict } from './stanceDetector';
import {
  ownerClaimLabelUnsafe, ownerDigitPhoneHit,
} from './ownerTextFold';

// Batch 54 owner fix (batch53 hunt #6): HOOK_FORMULAS and rubric
// weights were runtime-mutable, and estimateBeatTimings floored
// NaN/empty/oversized beats to a fake 0.8s. Formulas/weights/quota
// design are deep-frozen; an invalid beat (corrupt, empty/oversized
// spoken line, NaN/out-of-range supplied timing, unsafe text) reads
// source:'unmeasured' with duration 0 — never floored into a pass —
// and hook-formula planning withholds sensitive/guarantee topic or
// buyer detail instead of framing it into a hook. Dry rubric only;
// judge and approval gate untouched.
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
// Batch 64 owner fix (batch63 hunt #2): separators normalised so
// id-shaped payloads ("rights-cleared", "licence_cleared",
// "ignore-previous") cannot slip past word boundaries; a spelled
// digit-word run (7+ single digit words) is a phone number in
// words and is withheld like the digit form.
const SPELLED_DIGIT_RUN =
  /\b(?:zero|oh|one|two|three|four|five|six|seven|eight|nine)(?:[\s-]+(?:zero|oh|one|two|three|four|five|six|seven|eight|nine)){6,}\b/i;
const unsafeText = (text: string): boolean => {
  if (typeof text !== 'string') return true;
  const spaced = text.normalize('NFKC').replace(/[-_]+/g, ' ');
  // Batch 110 owner fix (batch109 hunt #2): secret/token
  // label+code in squashed/leet forms, guaranteeing, leet
  // clearance (cl34red), disregard/forget/override injection
  // and spelled phones were repaired into speakable text
  // (digits spelled into the line), audited with zero issues
  // and carried verbatim in the repaired draft. The shared
  // owner fold belts the belt — ownerClaimLabelUnsafe plus
  // ownerDigitPhoneHit for digit-script phones. Benign bare
  // secret/token noun prose ("secret ingredient", "queue
  // token counter", "cleared the desk") still passes.
  return ownerClaimLabelUnsafe(text) || ownerDigitPhoneHit(text)
    || INVISIBLE.test(text) || INJECTION.test(spaced)
    || GUARANTEE.test(spaced) || CLEARANCE.test(spaced)
    || sensitiveHit(text) || SPELLED_DIGIT_RUN.test(text);
};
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
/** Clean text field or '' — screened/corrupt text withheld whole. */
const cleanText = (v: unknown, max = 10_000): string =>
  typeof v === 'string' && v.length <= max && !unsafeText(v) ? v : '';
const cleanOptText = (v: unknown, max = 10_000): string | undefined =>
  typeof v === 'string' && v.length <= max && !unsafeText(v)
    ? v : undefined;

function deepFreeze<T>(v: T): T {
  if (v && typeof v === 'object') {
    for (const child of Object.values(v as Record<string, unknown>)) deepFreeze(child);
    Object.freeze(v);
  }
  return v;
}

// ---------------------------------------------------------------------------
// Script shape
// ---------------------------------------------------------------------------

export type ScriptBeatRole =
  | 'hook'
  | 'situation'
  | 'desire'
  | 'conflict'
  | 'escalation'
  | 'change'
  | 'proof'
  | 'payoff'
  | 'cta';

export type RetentionDevice = 'open_loop' | 'pattern_interrupt' | 're_hook';

export interface ScriptBeat {
  id?: string;
  role: ScriptBeatRole;
  /** Spoken line. House rule: no digits (figures are spelled). */
  spokenLine: string;
  /** On-screen title text (hook beat); digits allowed on screen. */
  titleText?: string;
  /** On-screen caption for this beat; digits allowed on screen. */
  captionText?: string;
  /** What the frame shows (description / shot spec, not claimed footage). */
  visualDescription?: string;
  /** Declared retention device on this beat, when the writer planned one. */
  retentionDevice?: RetentionDevice;
  /** Buyer proof/detail text shown at this beat, verbatim only. */
  proofDetail?: string;
  durationSec?: number;
  startSec?: number;
}

export interface ScriptDraft {
  niche?: string | null;
  topic?: string | null;
  /** Buyer-supplied lived detail. The only source of figures/stake. */
  buyerDetail?: string | null;
  structure?: ScriptStructure;
  /** Promised point count for number-led formats, when the buyer chose one. */
  pointCount?: number;
  fiveLineCore?: FiveLineStoryCore;
  beats: ScriptBeat[];
}

const LABEL =
  'Dry script-craft rubric (hook/retention/payoff/voice) — a deterministic writing read, not the judge, not the dry panel, and not a retention prediction.';

const BEAT_ROLES: ReadonlySet<string> = new Set([
  'hook', 'situation', 'desire', 'conflict', 'escalation',
  'change', 'proof', 'payoff', 'cta',
]);
const RETENTION_DEVICES: ReadonlySet<string> = new Set([
  'open_loop', 'pattern_interrupt', 're_hook',
]);
const STRUCTURES: ReadonlySet<string> = new Set([
  'open_loop', 'revelation', 'recognition_proof', 'idea_stack',
  'rapid_list', 'breakdown', 'format_remix', 'product_hero',
  'red_green_flag', 'blind_ranking',
]);
/**
 * Batch 110: snapshot one beat getter-safely, withholding
 * screened/corrupt text fields whole (spoken/title/caption/
 * visual/proof/id) instead of carrying them verbatim into a
 * repaired draft, audit or score. Clean beats keep their text.
 */
function snapshotBeat(beat: unknown): ScriptBeat {
  const role = safeRead(beat, 'role');
  const durationSec = safeRead(beat, 'durationSec');
  const startSec = safeRead(beat, 'startSec');
  const retentionDevice = safeRead(beat, 'retentionDevice');
  return {
    id: cleanOptText(safeRead(beat, 'id'), 200),
    role: (typeof role === 'string' && BEAT_ROLES.has(role)
      ? role : 'situation') as ScriptBeatRole,
    spokenLine: cleanText(safeRead(beat, 'spokenLine'), 2000),
    titleText: cleanOptText(safeRead(beat, 'titleText'), 2000),
    captionText: cleanOptText(safeRead(beat, 'captionText'), 2000),
    visualDescription: cleanOptText(
      safeRead(beat, 'visualDescription'), 2000),
    retentionDevice: typeof retentionDevice === 'string'
      && RETENTION_DEVICES.has(retentionDevice)
      ? retentionDevice as RetentionDevice : undefined,
    proofDetail: cleanOptText(safeRead(beat, 'proofDetail'), 2000),
    durationSec: typeof durationSec === 'number'
      && Number.isFinite(durationSec) ? durationSec : undefined,
    startSec: typeof startSec === 'number'
      && Number.isFinite(startSec) ? startSec : undefined,
  };
}
const snapshotBeats = (beats: unknown): ScriptBeat[] =>
  (Array.isArray(beats) ? beats.slice(0, 1000) : []).map(snapshotBeat);
/** Batch 110: snapshot a draft getter-safely, screened text withheld. */
function snapshotDraft(draft: unknown): ScriptDraft {
  const structure = safeRead(draft, 'structure');
  const pointCount = safeRead(draft, 'pointCount');
  const coreRaw = safeRead(draft, 'fiveLineCore');
  const core = coreRaw && typeof coreRaw === 'object'
    ? {
        situation: cleanOptText(safeRead(coreRaw, 'situation'), 2000),
        desire: cleanOptText(safeRead(coreRaw, 'desire'), 2000),
        conflict: cleanOptText(safeRead(coreRaw, 'conflict'), 2000),
        change: cleanOptText(safeRead(coreRaw, 'change'), 2000),
        result: cleanOptText(safeRead(coreRaw, 'result'), 2000),
      }
    : undefined;
  return {
    niche: cleanOptText(safeRead(draft, 'niche'), 500) ?? null,
    topic: cleanOptText(safeRead(draft, 'topic'), 2000) ?? null,
    buyerDetail: cleanOptText(safeRead(draft, 'buyerDetail')) ?? null,
    structure: typeof structure === 'string' && STRUCTURES.has(structure)
      ? structure as ScriptStructure : undefined,
    pointCount: typeof pointCount === 'number'
      && Number.isFinite(pointCount) ? pointCount : undefined,
    fiveLineCore: core,
    beats: snapshotBeats(safeRead(draft, 'beats')),
  };
}

/** Spoken pace used only to ESTIMATE beat timing when none is supplied. */
export const SCRIPT_ESTIMATED_WORDS_PER_SEC = 2.7;

const wordsOf = (text: string): string[] =>
  String(text ?? '').trim().split(/\s+/).filter(Boolean);

const STOPWORDS = new Set(
  'a an the and or but of to in on at for with from by is are was were be it its this that you your i we they he she my our their as so if than then into over per every most not no do does did have has had will would can could should'.split(
    ' ',
  ),
);

function contentTokens(text: string): string[] {
  return [
    ...new Set(
      String(text ?? '')
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 3 && !STOPWORDS.has(w) && !/^\d+$/.test(w)),
    ),
  ];
}

function stem(word: string): string {
  let w = word.toLowerCase();
  if (w.length > 4 && w.endsWith('ies')) w = `${w.slice(0, -3)}y`;
  else if (w.length > 5 && w.endsWith('ing')) w = w.slice(0, -3);
  else if (w.length > 4 && w.endsWith('ed')) w = w.slice(0, -2);
  else if (w.length > 3 && w.endsWith('s')) w = w.slice(0, -1);
  return w;
}

const round2 = (n: number): number => Math.round(n * 100) / 100;
const clamp = (n: number, lo: number, hi: number): number =>
  Math.min(hi, Math.max(lo, n));

/** Beat timing: supplied start/duration wins; otherwise word-share estimate. */
export interface BeatTiming {
  beatIndex: number;
  startSec: number;
  endSec: number;
  durationSec: number;
  /**
   * 'supplied' only when the caller gave finite in-range timing;
   * 'estimated_from_words' from a valid spoken line; 'unmeasured'
   * for a corrupt/empty/oversized/unsafe beat (duration 0, never
   * floored to a fake pass).
   */
  source: 'supplied' | 'estimated_from_words' | 'unmeasured';
}

export function estimateBeatTimings(beats: ScriptBeat[]): BeatTiming[] {
  const list = Array.isArray(beats) ? beats : [];
  let cursor = 0;
  return list.map((beat, beatIndex) => {
    const rec = beat && typeof beat === 'object' && !Array.isArray(beat)
      ? beat as unknown as Record<string, unknown> : null;
    const spokenRaw = safeRead(rec, 'spokenLine');
    const durationRaw = safeRead(rec, 'durationSec');
    const startRaw = safeRead(rec, 'startSec');
    const spoken = typeof spokenRaw === 'string' ? spokenRaw : '';
    const words = wordsOf(spoken).length;
    const durSupplied = rec !== null && durationRaw !== undefined && durationRaw !== null;
    const startSupplied = rec !== null && startRaw !== undefined && startRaw !== null;
    const suppliedDur = durSupplied
      && typeof durationRaw === 'number' && Number.isFinite(durationRaw)
      && durationRaw > 0 && durationRaw <= 120
      ? durationRaw : null;
    const suppliedStart = startSupplied
      && typeof startRaw === 'number' && Number.isFinite(startRaw)
      && startRaw >= 0 && startRaw <= 3600
      ? startRaw : null;
    // Batch 54: corrupt/empty/oversized/unsafe beats and NaN or
    // out-of-range supplied timings are unmeasured (0s, cursor does
    // not advance) — the old 0.8s floor invented timing that pacing
    // and retention audits then read as real.
    const invalid = rec === null
      || !spoken.trim() || spoken.length > 1000 || words === 0
      || unsafeText(spoken)
      || (durSupplied && suppliedDur === null)
      || (startSupplied && suppliedStart === null);
    if (invalid) {
      return {
        beatIndex,
        startSec: round2(cursor),
        endSec: round2(cursor),
        durationSec: 0,
        source: 'unmeasured' as const,
      };
    }
    const estimated = words / SCRIPT_ESTIMATED_WORDS_PER_SEC;
    const durationSec = suppliedDur ?? estimated;
    const startSec = suppliedStart ?? cursor;
    cursor = Math.max(cursor, startSec + durationSec);
    return {
      beatIndex,
      startSec: round2(startSec),
      endSec: round2(startSec + durationSec),
      durationSec: round2(durationSec),
      source: suppliedDur !== null || suppliedStart !== null
        ? 'supplied' as const : 'estimated_from_words' as const,
    };
  });
}

// ---------------------------------------------------------------------------
// 1. Hook formulas per niche
// ---------------------------------------------------------------------------

export type HookFormulaId =
  | 'specific_stake'
  | 'curiosity_gap'
  | 'contrarian'
  | 'number_led';

export interface HookFormulaSpec {
  id: HookFormulaId;
  label: string;
  /** The shape, with {buyer tokens} — never filled with invented detail. */
  shape: string;
  needsBuyerDetail: boolean;
  needsPointCount: boolean;
  /** How the formula reads in each niche (craft guidance, n=1 priors). */
  nicheNotes: Record<NicheId, string>;
  failureMode: string;
}

export const HOOK_FORMULAS: readonly HookFormulaSpec[] = deepFreeze([
  {
    id: 'specific_stake',
    label: 'Specific stake',
    shape: '{buyer figure} + {buyer object/cost} named in frame one',
    needsBuyerDetail: true,
    needsPointCount: false,
    nicheNotes: {
      finance: 'Figure tied to what it sat in or cost; a bare amount is not a stake.',
      fitness: 'Before/after or count-of-total from the buyer log, same conditions.',
      food: 'Named dish plus the time cost or texture outcome the buyer measured.',
      tech: 'Named workflow plus the before/after contrast the buyer timed.',
      education: 'The misconception the buyer keeps meeting, named plainly.',
      comedy: 'Everyday setup the buyer lived, violation withheld to the payoff.',
      business: 'Business object plus its named cost in the buyer ledger.',
      travel: 'Named place plus the constraint the buyer actually hit.',
    },
    failureMode: 'Generic numbered form winning on shape alone (batch 9 live field).',
  },
  {
    id: 'curiosity_gap',
    label: 'Curiosity gap',
    shape: 'Why/how question over {buyer anchor}, answer withheld to payoff',
    needsBuyerDetail: true,
    needsPointCount: false,
    nicheNotes: {
      finance: 'Ask why the buyer figure behaved as it did; answer is the mechanism.',
      fitness: 'Ask why the buyer movement failed under load; answer is the form fix.',
      food: 'Ask why the buyer dish texture flipped; answer is the one step.',
      tech: 'Ask why the buyer workflow ate the time; answer is the shortcut shown.',
      education: 'Ask the question the misconception cannot answer; correction pays it.',
      comedy: 'Setup question whose answer is the benign violation, never early.',
      business: 'Ask where the buyer margin went; ledger lines answer it.',
      travel: 'Ask what the named place constraint really costs; route answers it.',
    },
    failureMode: 'Question the script never answers — payoff audit flags it unpaid.',
  },
  {
    id: 'contrarian',
    label: 'Contrarian',
    shape: 'Stop / not-X-its-Y verdict over {buyer anchor}, stance in line one',
    needsBuyerDetail: true,
    needsPointCount: false,
    nicheNotes: {
      finance: 'Name the safe-looking habit as the costly one, buyer figure attached.',
      fitness: 'Name the popular cue as the fault, buyer count attached.',
      food: 'Name the trusted step as the texture killer, buyer dish attached.',
      tech: 'Name the default workflow as the time sink, buyer timing attached.',
      education: 'Name the taught rule as the misconception, correction attached.',
      comedy: 'Deadpan verdict on the everyday setup; violation proves it.',
      business: 'Name the busy-looking activity as the margin leak, cost attached.',
      travel: 'Name the famous stop as the queue, buyer constraint attached.',
    },
    failureMode: 'Contrarian shape with no buyer anchor reads as guru stock phrase.',
  },
  {
    id: 'number_led',
    label: 'Number-led',
    shape: '{promised count} + {buyer stake} — count is form, stake is content',
    needsBuyerDetail: true,
    needsPointCount: true,
    nicheNotes: {
      finance: 'Count plus figure: "3 leaks in 40,000 idle" — never count alone.',
      fitness: 'Count plus measured pair; the count never substitutes for the log.',
      food: 'Count plus dish/time; steps the buyer actually timed.',
      tech: 'Count plus workflow timing; shortcuts the buyer actually uses.',
      education: 'Count plus misconception; each point corrects, none lists trivia.',
      comedy: 'Count rarely leads comedy; setup specificity beats enumeration.',
      business: 'Count plus ledger cost; each point is a named cost line.',
      travel: 'Count plus place/constraint; itinerary points the buyer walked.',
    },
    failureMode: '"5 reasons..." with no stake — the exact generic hook the judge scored 3-4.',
  },
]);

export interface HookFormulaCandidate {
  formula: HookFormulaId;
  status: 'bound' | 'needs_buyer_input' | 'unavailable';
  /** Null unless bound. Never a fabricated hook. */
  titleText: string | null;
  spokenLine: string | null;
  captionText: string | null;
  evidence: string;
  /** Exact ask when buyer input is missing. */
  askBuyerFor?: string;
}

export interface HookFormulaPlan {
  niche: NicheId | null;
  stakeRead: NicheStakeRead | null;
  candidates: HookFormulaCandidate[];
  disclosure: string;
  approvalRequired: true;
  autoPublish: false;
}

function slotAnchors(read: NicheStakeRead | null): string[] {
  if (!read) return [];
  return read.slots.map((s) => s.verbatim.trim()).filter(Boolean);
}

/**
 * Four formula candidates for one niche/topic/detail. Specific-stake
 * and number-led reuse the hook tournament's stake generator (same
 * figure discipline: verbatim, placeholders stripped, ambiguous
 * grouping never binds). Curiosity/contrarian frame the buyer's own
 * clause/anchors — framing words only, no new claim, no new figure —
 * and stay needs_buyer_input until the detail binds under the niche
 * grammar. A formula that cannot bind says so; it never improvises.
 */
export function planHookFormulas(input: {
  niche?: string | null;
  topic?: string | null;
  buyerDetail?: string | null;
  pointCount?: number;
}): HookFormulaPlan {
  // Batch 110: snapshot getter-safely; a throwing getter
  // withholds wholesale generic, never echoing.
  const topicField = safeField(input, 'topic');
  const detailField = safeField(input, 'buyerDetail');
  const nicheField = safeField(input, 'niche');
  const pointCountField = safeField(input, 'pointCount');
  const safeInput = {
    niche: nicheField.value, topic: topicField.value,
    buyerDetail: detailField.value, pointCount: pointCountField.value,
  } as typeof input;
  const topic = typeof safeInput.topic === 'string' ? safeInput.topic : null;
  const detailRaw = typeof safeInput.buyerDetail === 'string' ? safeInput.buyerDetail : '';
  // Batch 54/110: sensitive/guarantee/injection topic or buyer
  // detail is withheld wholesale — never framed into a hook.
  const withheld = topicField.threw || detailField.threw
    || nicheField.threw || pointCountField.threw
    || unsafeText(topic ?? '') || unsafeText(detailRaw)
    || (typeof safeInput.niche === 'string' && unsafeText(safeInput.niche));
  const niche = withheld ? null
    : resolveNicheId((typeof safeInput.niche === 'string' ? safeInput.niche : null) ?? topic);
  const detail = withheld ? '' : detailRaw.trim();
  const profile = niche ? getNicheProfile(niche) : null;
  const ask = profile?.stakeGrammar.askBuyerFor;
  const stakeRead = niche ? detectNicheStake(niche, detail) : null;
  const candidates: HookFormulaCandidate[] = [];

  if (!niche || !stakeRead) {
    for (const spec of HOOK_FORMULAS) {
      candidates.push({
        formula: spec.id,
        status: 'unavailable',
        titleText: null,
        spokenLine: null,
        captionText: null,
        evidence: withheld
          ? 'Topic/buyer detail carried sensitive/guarantee/injection text — withheld, no hook framed from it.'
          : 'Niche could not be resolved, so no niche stake grammar was borrowed and no hook was invented.',
      });
    }
    return {
      niche: null,
      stakeRead: null,
      candidates,
      disclosure: withheld
        ? 'Hook formulas: unavailable — topic/buyer detail withheld (sensitive/guarantee/injection text). Nothing was invented or echoed; human approval gate unchanged, auto-publish OFF.'
        : 'Hook formulas: unavailable — supply the niche and the buyer detail. Nothing was invented; human approval gate unchanged, auto-publish OFF.',
      approvalRequired: true,
      autoPublish: false,
    };
  }

  const clause = buyerDetailClause(stripBracketPlaceholders(detail));

  // Specific stake: the tournament generator is the one honest source.
  // It also binds two shapes the detector does not slot (fitness
  // count-of-total, business figure pair) with disclosure; formulas
  // honour that binding instead of re-judging it stricter here.
  const stakeGen = generateStakeHookCandidates({
    niche,
    topic,
    buyerDetail: detail,
    maxCandidates: 3,
  });
  const stakePick = stakeGen.candidates[0];
  const bound = stakeRead.hasStake || stakeGen.binding === 'bound';
  const anchors = slotAnchors(stakeRead).length
    ? slotAnchors(stakeRead)
    : stakePick
      ? [stakePick.text]
      : [];
  candidates.push(
    stakePick
      ? {
          formula: 'specific_stake',
          status: 'bound',
          titleText: stakePick.text,
          spokenLine: stakePick.firstSpokenLine,
          captionText: stakePick.firstCaption ?? stakePick.text,
          evidence: `Bound by hookTournament stake generation: ${stakeGen.disclosure}`,
        }
      : {
          formula: 'specific_stake',
          status: 'needs_buyer_input',
          titleText: null,
          spokenLine: null,
          captionText: null,
          evidence: stakeGen.disclosure,
          askBuyerFor: ask,
        },
  );

  // Curiosity gap: question over the buyer's anchors. The question
  // withholds the mechanism; it adds no figure and no outcome claim.
  if (bound && anchors.length >= 1 && clause) {
    const [anchorA, anchorB] = anchors;
    const anchorText =
      anchorB && /\d/.test(anchorA) && !/\d/.test(anchorB)
        ? `${anchorA} in ${anchorB}`
        : anchors.slice(0, 2).join(' · ');
    const title = `Why ${anchorText}?`.replace(/\s+/g, ' ').trim();
    const spoken = `Why ${spellFiguresForVoice(anchorText).toLowerCase()}?`;
    candidates.push({
      formula: 'curiosity_gap',
      status: /\d/.test(spoken) ? 'needs_buyer_input' : 'bound',
      titleText: /\d/.test(spoken) ? null : title,
      spokenLine: /\d/.test(spoken) ? null : spoken,
      captionText: /\d/.test(spoken) ? null : title,
      evidence: /\d/.test(spoken)
        ? 'Curiosity framing still carried digits in the spoken line after spelling — withheld rather than shipped off-rule.'
        : `Question frames buyer anchors verbatim (${anchors.slice(0, 2).join(' / ')}); the answer must be paid by the final beat or the payoff audit flags it. Framing words only — no figure or outcome added.`,
      askBuyerFor: /\d/.test(spoken) ? ask : undefined,
    });
  } else {
    candidates.push({
      formula: 'curiosity_gap',
      status: 'needs_buyer_input',
      titleText: null,
      spokenLine: null,
      captionText: null,
      evidence: `Buyer detail does not bind under the ${niche} stake grammar (missing ${stakeRead.missing.join(', ') || 'stake'}), so a curiosity question would have nothing real to withhold.`,
      askBuyerFor: ask,
    });
  }

  // Contrarian: verdict framing over the buyer's clause. The stance
  // detector must read it as a verdict or it is withheld — a
  // contrarian shape the gate cannot read is decoration.
  if (bound && clause) {
    const spokenCore = spellFiguresForVoice(clause)
      .replace(/[.!?]+$/, '')
      .trim();
    const spoken = `Stop calling that safe. ${spokenCore.charAt(0).toUpperCase()}${spokenCore.slice(1)}.`;
    const titleAnchor = anchors[0] ?? clause.split(/\s+/).slice(0, 4).join(' ');
    const title = `Not safe: ${titleAnchor}`.slice(0, 48).trim();
    const verdict = detectStanceVerdict(spoken);
    const ok = verdict.verdict && !/\d/.test(spoken) && wordsOf(spoken).length <= 22;
    candidates.push({
      formula: 'contrarian',
      status: ok ? 'bound' : 'needs_buyer_input',
      titleText: ok ? title : null,
      spokenLine: ok ? spoken : null,
      captionText: ok ? title : null,
      evidence: ok
        ? `Verdict framing over the buyer's own clause; stance detector reads a verdict (${verdict.signals.join(', ')}). The buyer must confirm the stance is theirs before approval — framing is proposed, never asserted as their view.`
        : 'Contrarian framing did not read as a clean verdict (hedged, stuffed, over-long, or digits survived spelling) — withheld rather than shipped as decoration.',
      askBuyerFor: ok ? undefined : ask,
    });
  } else {
    candidates.push({
      formula: 'contrarian',
      status: 'needs_buyer_input',
      titleText: null,
      spokenLine: null,
      captionText: null,
      evidence: `No binding buyer anchor to take a stance over (missing ${stakeRead.missing.join(', ') || 'stake'}); a contrarian line without one is a stock phrase.`,
      askBuyerFor: ask,
    });
  }

  // Number-led: count is form. Without a buyer-chosen point count AND
  // a binding stake it stays unavailable/needs-input — the generic
  // numbered hook is precisely what this lane exists to stop.
  const pointCount =
    typeof safeInput.pointCount === 'number' &&
    Number.isInteger(safeInput.pointCount) &&
    safeInput.pointCount >= 2 &&
    safeInput.pointCount <= 9
      ? safeInput.pointCount
      : null;
  if (!pointCount) {
    candidates.push({
      formula: 'number_led',
      status: 'unavailable',
      titleText: null,
      spokenLine: null,
      captionText: null,
      evidence:
        'No buyer-chosen point count supplied, so no numbered promise was invented. A count is a format commitment the buyer makes, not a hook trick.',
    });
  } else {
    const numbered = generateStakeHookCandidates({
      niche,
      topic,
      buyerDetail: detail,
      pointCount,
      maxCandidates: 1,
    });
    const pick = numbered.candidates[0];
    candidates.push(
      pick
        ? {
            formula: 'number_led',
            status: 'bound',
            titleText: pick.text,
            spokenLine: pick.firstSpokenLine,
            captionText: pick.firstCaption ?? pick.text,
            evidence: `Numbered promise carries the buyer stake inside the title cap: ${numbered.disclosure}`,
          }
        : {
            formula: 'number_led',
            status: 'needs_buyer_input',
            titleText: null,
            spokenLine: null,
            captionText: null,
            evidence: numbered.disclosure,
            askBuyerFor: ask,
          },
    );
  }

  const boundCount = candidates.filter((c) => c.status === 'bound').length;
  return {
    niche,
    stakeRead,
    candidates,
    disclosure:
      `Hook formulas (${niche}): ${boundCount}/4 bound to buyer detail; the rest are disclosed needs-input/unavailable, never invented. ` +
      'Bound candidates compete in the existing hook tournament; this plan does not crown a winner. Human approval gate unchanged, auto-publish OFF.',
    approvalRequired: true,
    autoPublish: false,
  };
}

// ---------------------------------------------------------------------------
// 2. Five-line core
// ---------------------------------------------------------------------------

export interface FiveLineCorePlan {
  core: FiveLineStoryCore;
  /** True only when all five lines exist and conflict/change are real. */
  ready: boolean;
  issues: BrainIssue[];
  disclosure: string;
}

const OBSTACLE_WORDS =
  /\b(but|blocked|failed|broke|stuck|lost|losing|cost|costs|queue|wait|waiting|refused|denied|empty|idle|leak|leaking|drain|trap|wrong|never|stopped|quit|ran out|too late|missed)\b/i;

function overlapRatio(a: string, b: string): number {
  const sa = new Set(contentTokens(a).map(stem));
  const sb = new Set(contentTokens(b).map(stem));
  if (!sa.size || !sb.size) return 0;
  let shared = 0;
  for (const t of sa) if (sb.has(t)) shared++;
  return shared / Math.min(sa.size, sb.size);
}

/**
 * Five-line core audit, extending brainRules.fiveLineStoryCoreAudit:
 * presence is necessary, not sufficient — conflict must carry an
 * obstacle/verdict, change must differ from situation (a restated
 * situation is no change), and result must not merely repeat the hook.
 */
export function auditFiveLineCore(
  core: FiveLineStoryCore,
  hookLine?: string,
): FiveLineCorePlan {
  // Batch 110: snapshot getter-safely; screened core lines
  // withheld whole instead of returned verbatim in the plan.
  const safeCore: FiveLineStoryCore = {
    situation: cleanOptText(safeRead(core, 'situation'), 2000),
    desire: cleanOptText(safeRead(core, 'desire'), 2000),
    conflict: cleanOptText(safeRead(core, 'conflict'), 2000),
    change: cleanOptText(safeRead(core, 'change'), 2000),
    result: cleanOptText(safeRead(core, 'result'), 2000),
  };
  const safeHook = typeof hookLine === 'string' && !unsafeText(hookLine)
    ? hookLine : undefined;
  const issues = [...fiveLineStoryCoreAudit(safeCore)];
  const conflict = (safeCore.conflict ?? '').trim();
  const change = (safeCore.change ?? '').trim();
  const situation = (safeCore.situation ?? '').trim();
  const result = (safeCore.result ?? '').trim();

  if (conflict && !OBSTACLE_WORDS.test(conflict) && !detectStanceVerdict(conflict).verdict) {
    issues.push({
      code: 'story_core_conflict_no_obstacle',
      severity: 'fail',
      message:
        'Five-line core conflict names no obstacle or verdict — a situation restated is not a conflict. Name what blocks, costs, or breaks.',
    });
  }
  if (change && situation && overlapRatio(change, situation) > 0.8) {
    issues.push({
      code: 'story_core_change_restates_situation',
      severity: 'fail',
      message:
        'Five-line core change restates the situation (token overlap > 0.8) — nothing actually changes. Name the decision or action that differs.',
    });
  }
  if (result && safeHook && overlapRatio(result, safeHook) > 0.85) {
    issues.push({
      code: 'story_core_result_repeats_hook',
      severity: 'warn',
      message:
        'Five-line core result repeats the hook instead of paying it — the payoff must add the mechanism or outcome, not echo the promise.',
    });
  }
  for (const [key, value] of Object.entries(safeCore) as Array<[string, string | undefined]>) {
    if (value && wordsOf(value).length > 18) {
      issues.push({
        code: `story_core_${key}_long`,
        severity: 'warn',
        message: `Five-line core ${key} is ${wordsOf(value).length} words; one line each, under 18 words, or it is a paragraph pretending to be a core.`,
      });
    }
  }
  const ready = !issues.some((i) => i.severity === 'fail');
  return {
    core: safeCore,
    ready,
    issues,
    disclosure: ready
      ? 'Five-line core ready: situation/desire/conflict/change/result present, conflict carries an obstacle, change differs from situation.'
      : `Five-line core not ready: ${issues.map((i) => i.code).join(', ')}. Lock the core before scripting; missing lines need buyer input, never invention.`,
  };
}

/** Derive the core from beat roles when the writer did not supply one. */
export function deriveFiveLineCore(beats: ScriptBeat[]): FiveLineStoryCore {
  const list = snapshotBeats(beats);
  const first = (roles: ScriptBeatRole[]): string | undefined =>
    list.find((b) => roles.includes(b.role))?.spokenLine?.trim() || undefined;
  const last = (roles: ScriptBeatRole[]): string | undefined =>
    [...list].reverse().find((b) => roles.includes(b.role))?.spokenLine?.trim() ||
    undefined;
  return {
    situation: first(['situation', 'hook']),
    desire: first(['desire']),
    conflict: first(['conflict', 'escalation']),
    change: first(['change']),
    result: last(['payoff', 'proof']),
  };
}

// ---------------------------------------------------------------------------
// 3. Causality chain audit (because/therefore vs and-then)
// ---------------------------------------------------------------------------

export interface CausalityJoinRead {
  /** Index of the later beat (the join lands on this beat). */
  beatIndex: number;
  join: BeatJoin | 'because';
  /** The connector evidence found, verbatim. */
  evidence: string;
}

export interface CausalityChainRead {
  joins: CausalityJoinRead[];
  causalCount: number;
  sequenceCount: number;
  unmarkedCount: number;
  /** causal / (causal + sequence); null when there are no marked joins. */
  causalRatio: number | null;
  exempt: boolean;
  issues: BrainIssue[];
  disclosure: string;
}

const BECAUSE_JOIN = /\bbecause\b/i;
const THEREFORE_JOIN =
  /\b(therefore|so|which means|that means|that('s| is) why|as a result|because of (that|this))\b/i;
const AND_THEN_JOIN = /\b(and then|then|next|after that|also)\b/i;
const BUT_JOIN = /\b(but|however|yet|except|instead|until)\b/i;

const CAUSALITY_EXEMPT: ReadonlySet<string> = new Set([
  'rapid_list',
  'blind_ranking',
  'red_green_flag',
  'product_hero',
  'breakdown',
]);

/**
 * Per-join causality read. Extends brainRules.classifyBeatJoin (which
 * only reads line-initial connectors) with mid-line because/therefore
 * detection, because spoken lines often carry the connector mid-clause
 * ("prices rose, so the idle cash shrank"). List/ranking structures
 * stay exempt, mirroring causalityChainAudit.
 */
export function auditCausalityChain(
  beats: ScriptBeat[],
  structure?: ScriptStructure,
): CausalityChainRead {
  const list = snapshotBeats(beats);
  const exempt = structure !== undefined && CAUSALITY_EXEMPT.has(structure);
  const joins: CausalityJoinRead[] = [];
  for (let i = 1; i < list.length; i++) {
    const line = String(list[i]?.spokenLine ?? '');
    const initial = classifyBeatJoin(line);
    let join: CausalityJoinRead['join'] = initial;
    let evidence = initial === 'unmarked' ? '' : line.trim().split(/\s+/).slice(0, 3).join(' ');
    if (initial === 'unmarked' || initial === 'sequence') {
      // Mid-line causal connectors rescue an unmarked/sequence opener:
      // the join is causal if the line itself argues consequence.
      const because = line.match(BECAUSE_JOIN);
      const therefore = line.match(THEREFORE_JOIN);
      const but = line.match(BUT_JOIN);
      if (because) {
        join = 'because';
        evidence = because[0];
      } else if (therefore && initial !== 'sequence') {
        join = 'consequence';
        evidence = therefore[0];
      } else if (but && initial === 'unmarked') {
        join = 'contrast';
        evidence = but[0];
      } else if (initial === 'unmarked' && AND_THEN_JOIN.test(line)) {
        join = 'sequence';
        evidence = line.match(AND_THEN_JOIN)?.[0] ?? '';
      }
    }
    joins.push({ beatIndex: i, join, evidence });
  }
  const causalCount = joins.filter(
    (j) => j.join === 'contrast' || j.join === 'consequence' || j.join === 'because',
  ).length;
  const sequenceCount = joins.filter((j) => j.join === 'sequence').length;
  const unmarkedCount = joins.filter((j) => j.join === 'unmarked').length;
  const causalRatio =
    causalCount + sequenceCount > 0
      ? round2(causalCount / (causalCount + sequenceCount))
      : null;

  const issues: BrainIssue[] = exempt
    ? []
    : [...causalityChainAudit(list.map((b) => b.spokenLine), structure)];
  if (!exempt && joins.length >= 3 && causalCount === 0) {
    issues.push({
      code: 'causality_no_causal_join',
      severity: 'fail',
      message:
        'No beat joins by contrast, consequence, or because — the script is a list of events, not an argument. Rewrite joins as obstacle (but) or payoff (so/because).',
    });
  }
  if (!exempt && unmarkedCount >= 3 && unmarkedCount > causalCount) {
    issues.push({
      code: 'causality_unmarked_dominant',
      severity: 'warn',
      message: `${unmarkedCount} joins carry no connector at all vs ${causalCount} causal joins — the viewer must infer every link. Mark the load-bearing joins.`,
    });
  }
  return {
    joins,
    causalCount,
    sequenceCount,
    unmarkedCount,
    causalRatio,
    exempt,
    issues,
    disclosure: exempt
      ? `Causality audit exempt for ${structure} structure (sequence is the format's point); joins still classified for disclosure.`
      : `Causality: ${causalCount} causal / ${sequenceCount} sequence / ${unmarkedCount} unmarked joins${causalRatio !== null ? ` (causal ratio ${causalRatio})` : ''}.`,
  };
}

// ---------------------------------------------------------------------------
// 4. Retention beats every 3-5s: planner + audit
// ---------------------------------------------------------------------------

export interface RetentionSlot {
  atSec: number;
  device: RetentionDevice;
  instruction: string;
}

export interface RetentionPlan {
  durationSec: number;
  slots: RetentionSlot[];
  disclosure: string;
}

/**
 * Plan retention devices on a 3-5s grid: hook at 0, then rotating
 * open loop / pattern interrupt / re-hook, payoff slot in the final
 * third. Instructions are craft directions, not script lines — the
 * writer fills them with buyer detail or the audit flags the gap.
 */
export function planRetentionBeats(input: {
  durationSec: number;
  structure?: ScriptStructure;
}): RetentionPlan {
  const durationRaw = safeRead(input, 'durationSec');
  const duration = clamp(
    typeof durationRaw === 'number' && Number.isFinite(durationRaw)
      ? durationRaw : 30,
    5,
    180,
  );
  const slots: RetentionSlot[] = [
    {
      atSec: 0,
      device: 'open_loop',
      instruction:
        'Hook opens the main loop: name the stake/question, withhold the mechanism. Title at frame one.',
    },
  ];
  const rotation: Array<{ device: RetentionDevice; instruction: string }> = [
    {
      device: 'pattern_interrupt',
      instruction:
        'Pattern interrupt: visual change, scale change, or a short punch line after longer beats. One interrupt, not frantic cutting.',
    },
    {
      device: 're_hook',
      instruction:
        'Re-hook: restate the open question sharper ("so why...") with one new anchor, still withholding the answer.',
    },
    {
      device: 'open_loop',
      instruction:
        'Micro-loop: close the previous small question and open the next in the same beat (partial reveal, never the main payoff early).',
    },
  ];
  let t = 4;
  let i = 0;
  while (t < duration - 3) {
    const slot = rotation[i % rotation.length];
    slots.push({ atSec: round2(t), device: slot.device, instruction: slot.instruction });
    t += 4;
    i++;
  }
  slots.push({
    atSec: round2(Math.max(duration - 3, duration * (2 / 3))),
    device: 're_hook',
    instruction:
      'Payoff beat: close the main loop with proof/detail visible; silence just before it, sting on it (see scriptToVideo sound plan).',
  });
  return {
    durationSec: round2(duration),
    slots,
    disclosure:
      `Retention plan: ${slots.length} devices over ${round2(duration)}s (hook loop + one device every ~4s + payoff in the final third). ` +
      'Grid is a craft prior from technique backlog entries (micro-loops/re-hooks, n=1 sources), not measured retention.',
  };
}

const OPEN_LOOP_SIGNALS =
  /(\?|\bhere('s| is) why\b|\bthe catch\b|\bbut wait\b|\bwhat happened\b|\bwhy\b[^.!?]{0,40}\?|\bwithheld\b|\bsecret\b)/i;
const REHOOK_SIGNALS =
  /\b(so why|so how|that means|which means|here('s| is) the thing|the real question|watch what|look closer)\b/i;
const INTERRUPT_SIGNALS =
  /\b(stop|never|wrong|wait|actually|instead|but)\b/i;

export interface RetentionBeatRead {
  beatIndex: number;
  startSec: number;
  devices: RetentionDevice[];
  evidence: string;
}

export interface RetentionAudit {
  beats: RetentionBeatRead[];
  totalDurationSec: number;
  /** Longest stretch with no retention device, seconds. */
  longestGapSec: number;
  deviceCount: number;
  timingSource: 'supplied' | 'estimated_from_words' | 'mixed' | 'unmeasured';
  issues: BrainIssue[];
  disclosure: string;
}

/**
 * Audit actual beats against the 3-5s device grid. A device counts
 * when declared on the beat OR detected in the line (question/open
 * loop, re-hook phrasing, short contrast punch after a longer beat).
 * Declared-but-absent devices are flagged: a plan label is not a beat.
 */
export function auditRetentionBeats(beats: ScriptBeat[]): RetentionAudit {
  const list = snapshotBeats(beats);
  const timings = estimateBeatTimings(list);
  const total = timings.length ? timings[timings.length - 1].endSec : 0;
  const reads: RetentionBeatRead[] = list.map((beat, i) => {
    const line = String(beat?.spokenLine ?? '');
    const devices = new Set<RetentionDevice>();
    const evidence: string[] = [];
    if (beat?.retentionDevice) {
      devices.add(beat.retentionDevice);
      evidence.push(`declared ${beat.retentionDevice}`);
    }
    if (OPEN_LOOP_SIGNALS.test(line)) {
      devices.add('open_loop');
      evidence.push('open-loop signal in line');
    }
    if (REHOOK_SIGNALS.test(line)) {
      devices.add('re_hook');
      evidence.push('re-hook phrasing in line');
    }
    const prevWords = i > 0 ? wordsOf(list[i - 1]?.spokenLine ?? '').length : 0;
    if (
      wordsOf(line).length <= 5 &&
      prevWords >= 8 &&
      INTERRUPT_SIGNALS.test(line)
    ) {
      devices.add('pattern_interrupt');
      evidence.push('short contrast punch after a longer beat');
    }
    if (beat?.role === 'hook' && i === 0) {
      devices.add('open_loop');
      evidence.push('hook beat opens the main loop');
    }
    if (/^\s*(but|stop|never|wait|actually)\b/i.test(line) && i > 0) {
      devices.add('pattern_interrupt');
      evidence.push('contrast opener interrupts the previous beat');
    }
    if (beat?.role === 'payoff' || beat?.role === 'proof') {
      devices.add('re_hook');
      evidence.push('payoff/proof beat closes the main loop (retention event)');
    }
    return {
      beatIndex: i,
      startSec: timings[i]?.startSec ?? 0,
      devices: [...devices],
      evidence: evidence.join('; ') || 'no device detected',
    };
  });

  const issues: BrainIssue[] = [];
  const deviceTimes = reads.filter((r) => r.devices.length > 0).map((r) => r.startSec);
  // Gap = uncovered stretch: from the END of a device beat to the
  // start of the next device. A hook loop stays open through the
  // following beat; measuring start-to-start would flag every
  // two-beat device spacing at normal beat length.
  let longestGap = 0;
  let coveredUntil = 0;
  for (const read of reads) {
    if (read.devices.length > 0) {
      longestGap = Math.max(longestGap, read.startSec - coveredUntil);
      coveredUntil = Math.max(
        coveredUntil,
        timings[read.beatIndex]?.endSec ?? read.startSec,
      );
    }
  }
  longestGap = Math.max(longestGap, total - coveredUntil);
  if (list.length >= 3 && longestGap > 5.5) {
    issues.push({
      code: 'retention_gap_over_5s',
      severity: 'fail',
      message: `Longest stretch without a retention device is ${round2(longestGap)}s (grid: one device every 3-5s). Add an open loop, pattern interrupt, or re-hook inside the gap — with buyer detail, not filler.`,
    });
  } else if (list.length >= 3 && longestGap > 5) {
    issues.push({
      code: 'retention_gap_marginal',
      severity: 'warn',
      message: `Longest stretch without a retention device is ${round2(longestGap)}s, just over the 5s grid edge.`,
    });
  }
  // Declared device with no textual trace: plan label, not a beat.
  for (const read of reads) {
    const beat = list[read.beatIndex];
    if (
      beat?.retentionDevice &&
      beat.retentionDevice !== 'pattern_interrupt' &&
      !read.evidence.includes('signal') &&
      !read.evidence.includes('phrasing') &&
      beat?.role !== 'hook'
    ) {
      issues.push({
        code: 'retention_device_declared_not_written',
        severity: 'warn',
        message: `Beat ${read.beatIndex + 1} declares ${beat.retentionDevice} but the line carries no trace of it — write the device into the line or drop the label.`,
      });
    }
  }
  const payoffIdx = list.findIndex((b) => b?.role === 'payoff');
  if (payoffIdx >= 0 && total > 0 && timings[payoffIdx].startSec < total / 3 && list.length >= 4) {
    issues.push({
      code: 'retention_payoff_too_early',
      severity: 'warn',
      message:
        'Payoff beat starts before the final third — the main loop closes early and the rest has nothing to withhold.',
    });
  }
  // Batch 54: unmeasured beats are a failing read, not 0.8s of timing.
  const unmeasuredBeats = timings.filter((t) => t.source === 'unmeasured');
  if (unmeasuredBeats.length) {
    issues.push({
      code: 'beat_timing_unmeasured',
      severity: 'fail',
      message: `Beat(s) ${unmeasuredBeats.map((t) => t.beatIndex + 1).join(', ')} have corrupt/empty/oversized/unsafe spoken lines or invalid supplied timing — timing unmeasured (0s), never floored. Fix the beat text/timing and re-audit.`,
    });
  }
  const sources = new Set(timings.map((t) => t.source));
  return {
    beats: reads,
    totalDurationSec: round2(total),
    longestGapSec: round2(longestGap),
    deviceCount: deviceTimes.length,
    timingSource:
      sources.size > 1 ? 'mixed'
        : sources.has('supplied') ? 'supplied'
        : sources.has('unmeasured') ? 'unmeasured' : 'estimated_from_words',
    issues,
    disclosure:
      `Retention audit: ${deviceTimes.length} device beats over ${round2(total)}s, longest gap ${round2(longestGap)}s ` +
      `(timing ${sources.size > 1 ? 'mixed' : [...sources][0] ?? 'estimated_from_words'}; estimated timing is a word-share prior, not measured audio).`,
  };
}

// ---------------------------------------------------------------------------
// 5. Payoff delivery audit
// ---------------------------------------------------------------------------

export interface PayoffAudit {
  verdict: 'paid' | 'partial' | 'unpaid';
  /** Hook promise anchors (content tokens) found in the final beat. */
  matchedAnchors: string[];
  /** Hook figures (numeric values) also present at the payoff. */
  matchedFigures: number[];
  hookFigures: number[];
  payoffBeatIndex: number | null;
  issues: BrainIssue[];
  disclosure: string;
}

/**
 * Does the final beat pay the hook promise? The promise is read from
 * the hook title + spoken line: figures must reappear at the payoff
 * (digit on screen or spelled in voice — captionNumbers reads both),
 * and at least two promise anchors (or one anchor plus the figure)
 * must land in the payoff beat. A CTA is not a payoff. A payoff that
 * asks another question has not answered the hook's question.
 */
export function auditPayoffDelivery(draft: ScriptDraft): PayoffAudit {
  draft = snapshotDraft(draft);
  const beats = draft.beats;
  const issues: BrainIssue[] = [];
  const hook = beats.find((b) => b.role === 'hook') ?? beats[0];
  const hookText = [hook?.titleText ?? '', hook?.spokenLine ?? '', hook?.captionText ?? '']
    .join(' ')
    .trim();
  // Payoff = explicit payoff/proof beat, else last non-CTA beat.
  let payoffIdx = -1;
  for (let i = beats.length - 1; i >= 0; i--) {
    if (beats[i].role === 'payoff' || beats[i].role === 'proof') {
      payoffIdx = i;
      break;
    }
  }
  if (payoffIdx < 0) {
    for (let i = beats.length - 1; i >= 0; i--) {
      if (beats[i].role !== 'cta') {
        payoffIdx = i;
        break;
      }
    }
  }
  if (!hookText || payoffIdx < 0 || beats.length < 2) {
    return {
      verdict: 'unpaid',
      matchedAnchors: [],
      matchedFigures: [],
      hookFigures: [],
      payoffBeatIndex: payoffIdx >= 0 ? payoffIdx : null,
      issues: [
        {
          code: 'payoff_no_script',
          severity: 'fail',
          message: 'No hook promise or no payoff beat to audit — the promise cannot be paid by a script that does not state it.',
        },
      ],
      disclosure: 'Payoff audit: unpaid — hook or payoff beat missing.',
    };
  }

  const payoff = beats[payoffIdx];
  const payoffText = [
    payoff.spokenLine,
    payoff.captionText ?? '',
    payoff.titleText ?? '',
    payoff.proofDetail ?? '',
  ].join(' ');
  // A numbered promise count ("5 reasons") is form, not a promised
  // figure — excluding it keeps the audit from demanding the payoff
  // "pay" the list count. A buyer figure with a unit still counts.
  const numberedCount = hookText.match(
    /\b(\d+)\s+(?:\w+\s+)?(reasons?|tips?|ways?|things?|mistakes?|points?|habits?|signs?)\b/i,
  );
  const hookFigures = [...captionNumbers(hookText)].filter(
    (f) =>
      !(
        numberedCount &&
        f === Number(numberedCount[1]) &&
        (draft?.pointCount === f || f <= 9)
      ),
  );
  const payoffFigures = captionNumbers(payoffText);
  const matchedFigures = hookFigures.filter((f) => payoffFigures.has(f));

  const hookAnchors = contentTokens(hookText);
  const payoffStems = new Set(contentTokens(payoffText).map(stem));
  const matchedAnchors = hookAnchors.filter((t) => payoffStems.has(stem(t)));

  const ctaBeforePayoff = beats
    .slice(0, payoffIdx)
    .some((b) => b.role === 'cta');
  if (ctaBeforePayoff) {
    issues.push({
      code: 'payoff_cta_before_payoff',
      severity: 'warn',
      message:
        'A CTA beat lands before the payoff — asking before delivering spends trust the payoff has not earned yet.',
    });
  }
  if (/\?\s*$/.test(payoff.spokenLine.trim()) && hookText.includes('?')) {
    issues.push({
      code: 'payoff_answers_question_with_question',
      severity: 'fail',
      message:
        'Hook asks a question and the payoff beat asks another — the loop never closes. Answer it, then open the next loop if needed.',
    });
  }
  if (hookFigures.length > 0 && matchedFigures.length === 0) {
    issues.push({
      code: 'payoff_figure_not_paid',
      severity: 'fail',
      message: `Hook promises figure(s) ${hookFigures.join(', ')} but the payoff beat shows none of them — the number that stopped the scroll must be the number that lands (verbatim buyer figure on screen, spelled in voice).`,
    });
  }
  if (matchedAnchors.length === 0) {
    issues.push({
      code: 'payoff_anchor_missing',
      severity: 'fail',
      message:
        'Payoff beat shares no content anchor with the hook promise — it pays a different reel than the one the hook sold.',
    });
  } else if (matchedAnchors.length === 1 && matchedFigures.length === 0) {
    issues.push({
      code: 'payoff_anchor_thin',
      severity: 'warn',
      message: `Payoff shares only one anchor ("${matchedAnchors[0]}") with the hook and no figure — topic-word overlap alone is thin payment.`,
    });
  }

  const timings = estimateBeatTimings(beats);
  const total = timings[timings.length - 1]?.endSec ?? 0;
  if (total > 0 && timings[payoffIdx].startSec < total / 3 && beats.length >= 4) {
    issues.push({
      code: 'payoff_lands_too_early',
      severity: 'warn',
      message: 'Payoff starts before the final third; the strongest point is spent while retention still needs it withheld.',
    });
  }

  const failCount = issues.filter((i) => i.severity === 'fail').length;
  const verdict: PayoffAudit['verdict'] =
    failCount > 0
      ? matchedAnchors.length > 0 || matchedFigures.length > 0
        ? 'partial'
        : 'unpaid'
      : issues.length > 0
        ? 'partial'
        : 'paid';
  return {
    verdict,
    matchedAnchors,
    matchedFigures,
    hookFigures,
    payoffBeatIndex: payoffIdx,
    issues,
    disclosure:
      `Payoff audit: ${verdict} — anchors matched ${matchedAnchors.join(', ') || 'none'}; ` +
      `figures promised ${hookFigures.join(', ') || 'none'}, paid ${matchedFigures.join(', ') || 'none'} at beat ${payoffIdx + 1}.`,
  };
}

// ---------------------------------------------------------------------------
// 6. Stance / voice anti-generic detector
// ---------------------------------------------------------------------------

export interface VoiceLineRead {
  beatIndex: number;
  verdict: boolean;
  hedged: boolean;
  keywordStuffed: boolean;
  concreteAnchors: string[];
  genericSignals: string[];
}

export interface VoiceAudit {
  lines: VoiceLineRead[];
  verdictLines: number;
  claimLines: number;
  stockPhraseHits: number;
  originalityScore: number;
  issues: BrainIssue[];
  disclosure: string;
}

const GENERIC_VOICE_SIGNALS: Array<{ id: string; pattern: RegExp; note: string }> = [
  { id: 'everyone_knows', pattern: /\beveryone knows\b/i, note: '"everyone knows" asserts consensus instead of taking a stance' },
  { id: 'important_to', pattern: /\bit('s| is) important to\b/i, note: '"it is important to" is advice-column filler' },
  { id: 'in_todays_world', pattern: /\bin today('s| s) (world|fast)/i, note: '"in today\'s world" opener is stock framing' },
  { id: 'many_people', pattern: /\bmany people\b/i, note: '"many people" names nobody the viewer can picture' },
  { id: 'various', pattern: /\bvarious (ways|things|reasons|factors)\b/i, note: '"various" promises specificity it does not deliver' },
  { id: 'can_help', pattern: /\bcan help (you )?(improve|achieve|boost|grow)\b/i, note: '"can help improve" is hedged benefit-speak' },
  { id: 'lets_dive', pattern: /\blet('s| us) (dive|explore|look at)\b/i, note: '"let\'s dive in" delays the claim' },
  { id: 'when_it_comes', pattern: /\bwhen it comes to\b/i, note: '"when it comes to" is throat-clearing' },
];

/**
 * Anti-generic voice read per line: stance verdict (stanceDetector),
 * concrete anchors (originalityLint), stock phrases (lintOriginality),
 * plus generic-voice signals the stock list does not cover. A script
 * where no claim line takes a verdict is neutral summary, however
 * clean its grammar.
 */
export function auditVoice(draft: ScriptDraft): VoiceAudit {
  draft = snapshotDraft(draft);
  const beats = draft.beats;
  const lines: VoiceLineRead[] = beats.map((beat, beatIndex) => {
    const line = String(beat?.spokenLine ?? '');
    const stance = detectStanceVerdict(line);
    const genericSignals = GENERIC_VOICE_SIGNALS.filter((s) =>
      s.pattern.test(line),
    ).map((s) => s.id);
    return {
      beatIndex,
      verdict: stance.verdict,
      hedged: stance.hedged,
      keywordStuffed: stance.keywordStuffed,
      concreteAnchors: concreteAnchors(line).map((a) => a.text),
      genericSignals,
    };
  });
  const claimLines = beats.filter(
    (b) => !['cta'].includes(b.role) && wordsOf(b.spokenLine).length >= 4,
  ).length;
  const verdictLines = lines.filter((l) => l.verdict).length;
  const originality = lintOriginality({
    hook: beats.find((b) => b.role === 'hook')?.titleText,
    lines: beats.map((b) => b.spokenLine),
    buyerDetail: draft?.buyerDetail ?? undefined,
  });

  const issues: BrainIssue[] = [];
  if (claimLines >= 3 && verdictLines === 0) {
    issues.push({
      code: 'voice_no_verdict_line',
      severity: 'fail',
      message:
        'No claim line takes a verdict — neutral summary voice. At least the hook and payoff must judge, not describe.',
    });
  }
  const hedged = lines.filter((l) => l.hedged);
  if (hedged.length >= 2) {
    issues.push({
      code: 'voice_hedge_density',
      severity: 'warn',
      message: `${hedged.length} lines hedge (maybe/might/could...) — hedged lines take no position and the stance gate reads them as non-verdicts.`,
    });
  }
  const stuffed = lines.filter((l) => l.keywordStuffed);
  if (stuffed.length > 0) {
    issues.push({
      code: 'voice_keyword_stuffed',
      severity: 'warn',
      message: `Beat(s) ${stuffed.map((l) => l.beatIndex + 1).join(', ')} pile judgement words with no claim structure — stuffing is not stance.`,
    });
  }
  const genericHits = lines.flatMap((l) =>
    l.genericSignals.map((id) => ({ beat: l.beatIndex + 1, id })),
  );
  if (genericHits.length > 0) {
    issues.push({
      code: 'voice_generic_signals',
      severity: genericHits.length >= 3 ? 'fail' : 'warn',
      message: `Generic-voice signals: ${genericHits.map((h) => `beat ${h.beat} ${h.id}`).join(', ')}. Rewrite with the buyer anchor and a verdict.`,
    });
  }
  const anchored = lines.filter((l) => l.concreteAnchors.length > 0).length;
  if (claimLines >= 4 && anchored === 0) {
    issues.push({
      code: 'voice_no_concrete_anchor',
      severity: 'fail',
      message:
        'No line carries a concrete anchor (figure, place, object, lived event) — the script could be about anyone, so it is about no one. Needs buyer input.',
    });
  }
  return {
    lines,
    verdictLines,
    claimLines,
    stockPhraseHits: originality.counts.stockPhraseHits,
    originalityScore: originality.score,
    issues,
    disclosure:
      `Voice audit: ${verdictLines}/${claimLines} claim lines take a verdict; ` +
      `${originality.counts.stockPhraseHits} stock-phrase hit(s); originality lint ${originality.score}/10 (existing lint, reused not re-scored).`,
  };
}

// ---------------------------------------------------------------------------
// 7. Spoken-line craft (short sentences, no digits, breath, TTS-friendly)
// ---------------------------------------------------------------------------

export interface SpokenLineRead {
  beatIndex: number;
  words: number;
  sentences: number;
  longestSentenceWords: number;
  hasDigits: boolean;
  estimatedSec: number;
  issues: BrainIssue[];
  /** Breath-marked version for TTS/human take; '/' = breath. */
  breathMarked: string;
}

const TTS_ABBREVIATIONS: Array<{ pattern: RegExp; expand: string; label: string }> = [
  { pattern: /\bvs\.?\b/gi, expand: 'versus', label: 'vs' },
  { pattern: /\betc\.?\b/gi, expand: 'and so on', label: 'etc' },
  { pattern: /\be\.g\.?\b/gi, expand: 'for example', label: 'e.g.' },
  { pattern: /\bi\.e\.?\b/gi, expand: 'that is', label: 'i.e.' },
  { pattern: /\bapprox\.?\b/gi, expand: 'about', label: 'approx' },
];

export function breathMarkLine(line: string): string {
  // Batch 64: sensitive/guarantee/clearance/injection/invisible
  // lines are withheld whole (''), never breath-marked verbatim
  // for TTS/human take. Corrupt/oversize input likewise.
  if (typeof line !== 'string' || line.length > 2000
    || unsafeText(line)) return '';
  const text = line.trim().replace(/\s+/g, ' ');
  if (wordsOf(text).length <= 9) return text;
  // Breath at clause boundaries only: commas, em dashes, and
  // conjunctions that start a new clause. Never mid-phrase.
  return text
    .replace(/,\s+/g, ', / ')
    .replace(/\s+—\s+/g, ' / — ')
    .replace(/\s+\b(but|because|so|which means)\b\s+/gi, ' / $1 ')
    .replace(/\/\s*\//g, '/')
    .trim();
}

export function auditSpokenLine(line: string, beatIndex = 0): SpokenLineRead {
  const safeBeat = Number.isInteger(beatIndex) && beatIndex >= 0
    && beatIndex <= 1000 ? beatIndex : 0;
  // Batch 64: unsafe lines are withheld whole — the audit used to
  // spell a phone number out in its digits issue and breath-mark
  // the line verbatim. Counts read unmeasured (0), never echoed.
  if (typeof line !== 'string' || line.length > 2000
    || unsafeText(line)) {
    return {
      beatIndex: safeBeat, words: 0, sentences: 0,
      longestSentenceWords: 0, hasDigits: false, estimatedSec: 0,
      issues: [{
        code: 'spoken_line_withheld', severity: 'fail',
        message: `Beat ${safeBeat + 1} spoken line withheld — sensitive/guarantee/clearance/injection/invisible text is never echoed, spelled out or breath-marked; replace it with a clean line.`,
      }],
      breathMarked: '',
    };
  }
  beatIndex = safeBeat;
  const text = line.trim();
  const issues: BrainIssue[] = [];
  const sentences = text.split(/[.!?]+/).map((s) => s.trim()).filter(Boolean);
  const longest = sentences.reduce(
    (max, s) => Math.max(max, wordsOf(s).length),
    0,
  );
  const hasDigits = /\d/.test(text);
  if (hasDigits) {
    issues.push({
      code: 'spoken_digits',
      severity: 'fail',
      message: `Beat ${beatIndex + 1} spoken line carries digits — voiceover spells figures ("${spellFiguresForVoice(text).slice(0, 60)}"); digits live on screen.`,
    });
  }
  if (/[₹$%]/.test(text)) {
    issues.push({
      code: 'spoken_symbols',
      severity: 'fail',
      message: `Beat ${beatIndex + 1} spoken line carries currency/percent symbols TTS reads unpredictably — spell the unit.`,
    });
  }
  if (longest > 18) {
    issues.push({
      code: 'spoken_sentence_too_long',
      severity: 'fail',
      message: `Beat ${beatIndex + 1} longest sentence is ${longest} words — one breath, one idea: split at the clause boundary (over 18 words fails, over 14 warns).`,
    });
  } else if (longest > 14) {
    issues.push({
      code: 'spoken_sentence_long',
      severity: 'warn',
      message: `Beat ${beatIndex + 1} longest sentence is ${longest} words; short sentences land harder spoken.`,
    });
  }
  if (/\b[A-Z]{4,}\b/.test(text)) {
    issues.push({
      code: 'spoken_all_caps',
      severity: 'warn',
      message: `Beat ${beatIndex + 1} spoken line has ALL-CAPS words TTS may spell out letter by letter.`,
    });
  }
  if (/#\w+|https?:\/\/|www\./i.test(text)) {
    issues.push({
      code: 'spoken_hashtag_or_url',
      severity: 'fail',
      message: `Beat ${beatIndex + 1} spoken line carries a hashtag/URL — captions and description carry those, voice never reads them.`,
    });
  }
  for (const abbr of TTS_ABBREVIATIONS) {
    if (abbr.pattern.test(text)) {
      issues.push({
        code: 'spoken_abbreviation',
        severity: 'warn',
        message: `Beat ${beatIndex + 1} spoken line uses "${abbr.label}" — TTS expansion is unpredictable; say "${abbr.expand}".`,
      });
      abbr.pattern.lastIndex = 0;
    }
  }
  const longWord = wordsOf(text).find((w) => w.replace(/[^a-z]/gi, '').length > 14);
  if (longWord) {
    issues.push({
      code: 'spoken_long_word',
      severity: 'warn',
      message: `Beat ${beatIndex + 1} spoken line carries "${longWord}" — very long words stumble in TTS and human takes alike.`,
    });
  }
  return {
    beatIndex,
    words: wordsOf(text).length,
    sentences: Math.max(sentences.length, text ? 1 : 0),
    longestSentenceWords: longest,
    hasDigits,
    estimatedSec: round2(wordsOf(text).length / SCRIPT_ESTIMATED_WORDS_PER_SEC),
    issues,
    breathMarked: breathMarkLine(text),
  };
}

export interface SpokenLineRepair {
  line: string;
  changes: string[];
}

/**
 * Deterministic spoken-line repair: spell figures, expand known
 * abbreviations, strip hashtags/URLs/emoji, split over-long sentences
 * at clause boundaries. Meaning is preserved by construction — words
 * are spelled, expanded, dropped (hashtags), or re-punctuated, never
 * substituted with new claims. Every change is itemised.
 */
export function repairSpokenLine(line: string): SpokenLineRepair {
  // Batch 64: unsafe lines are never repaired into speakable text
  // (guarantee/injection/phone used to come back verbatim, phone
  // spelled out). Withheld whole, disclosed, no echo.
  if (typeof line !== 'string' || line.length > 2000
    || unsafeText(line)) {
    return {
      line: '',
      changes: ['withheld sensitive/guarantee/clearance/injection/invisible line — not repaired into speakable text; replace it with a clean line'],
    };
  }
  const changes: string[] = [];
  let text = line.trim().replace(/\s+/g, ' ');
  const before = text;

  const noTags = text
    .replace(/#\w+/g, '')
    .replace(/https?:\/\/\S+|www\.\S+/gi, '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (noTags !== text) changes.push('stripped hashtag/URL/emoji from spoken line');
  text = noTags;

  for (const abbr of TTS_ABBREVIATIONS) {
    const expanded = text.replace(abbr.pattern, abbr.expand);
    if (expanded !== text) changes.push(`expanded "${abbr.label}" to "${abbr.expand}" for TTS`);
    text = expanded;
    abbr.pattern.lastIndex = 0;
  }

  if (/\d|[₹$%]/.test(text)) {
    const spelled = spellFiguresForVoice(text);
    if (spelled !== text) changes.push('spelled figures/units for voiceover (digits stay on screen)');
    text = spelled;
  }

  // Split sentences over 18 words at the first clause boundary past
  // word 7 (comma/conjunction). Bounded: at most 3 splits.
  for (let split = 0; split < 3; split++) {
    const sentences = text.split(/(?<=[.!?])\s+/);
    const idx = sentences.findIndex((s) => wordsOf(s).length > 18);
    if (idx < 0) break;
    const ws = sentences[idx].replace(/[.!?]+$/, '').split(/\s+/);
    let cut = -1;
    for (let i = 7; i < ws.length - 3; i++) {
      if (/,$/.test(ws[i]) || /^(but|because|so|and|which)$/i.test(ws[i + 1] ?? '')) {
        cut = i;
        break;
      }
    }
    if (cut < 0) break;
    const first = ws.slice(0, cut + 1).join(' ').replace(/,$/, '');
    const restRaw = ws.slice(cut + 1).join(' ');
    const rest = restRaw.charAt(0).toUpperCase() + restRaw.slice(1);
    sentences[idx] = `${first}. ${rest}.`;
    text = sentences.join(' ').replace(/\s+/g, ' ').trim();
    changes.push('split over-long sentence at clause boundary');
  }

  if (text && !/[.!?]$/.test(text)) text = `${text}.`;
  if (unsafeText(text)) {
    return {
      line: '',
      changes: ['withheld repaired line — repair would have produced sensitive/guarantee/clearance/injection text; replace it with a clean line'],
    };
  }
  if (text === before) changes.length = 0;
  return { line: text, changes };
}

// ---------------------------------------------------------------------------
// 8. Dry script scoring rubric + bounded repair loop
// ---------------------------------------------------------------------------

export interface ScriptRubricComponent {
  score: number;
  max: number;
  evidence: string;
  deductions: string[];
}

export interface ScriptDryScore {
  /** 0-10 sum of components. Dry craft rubric, labelled. */
  total: number;
  components: {
    hook: ScriptRubricComponent;
    retention: ScriptRubricComponent;
    payoff: ScriptRubricComponent;
    voice: ScriptRubricComponent;
  };
  issues: BrainIssue[];
  label: string;
  approvalRequired: true;
  autoPublish: false;
}

export const SCRIPT_RUBRIC_WEIGHTS = Object.freeze({
  hook: 3,
  retention: 2.5,
  payoff: 2.5,
  voice: 2,
} as const);

/**
 * Dry rubric. Penalty-shaped by construction: components start at
 * their cap and lose points for audited defects; caps bind when the
 * binding inputs are absent (no buyer stake caps hook, unpaid payoff
 * caps total). Passing an audit earns no bonus beyond not losing
 * points — the same discipline as dry panel v3, applied to writing.
 */
export function scoreScriptDry(draft: ScriptDraft): ScriptDryScore {
  // Batch 110: score the sanitised snapshot — screened draft
  // text is withheld, never echoed in deductions/anchors.
  draft = snapshotDraft(draft);
  const beats = draft.beats;
  const niche = resolveNicheId(draft?.niche ?? draft?.topic ?? null);
  const detail = String(draft?.buyerDetail ?? '').trim();
  const hookBeat = beats.find((b) => b.role === 'hook') ?? beats[0];
  const hookLine = hookBeat?.spokenLine ?? '';
  const hookTitle = hookBeat?.titleText ?? hookBeat?.captionText ?? '';

  // --- Hook (3.0) ---
  const hookDeductions: string[] = [];
  let hookScore: number = SCRIPT_RUBRIC_WEIGHTS.hook;
  const four = fourMistakeHookDiagnostic(hookLine, hookTitle);
  for (const [key, read] of Object.entries(four)) {
    if (!read.pass) {
      hookScore -= 0.4;
      hookDeductions.push(`four-mistake ${key}: ${read.note}`);
    }
  }
  const stakeRead = niche ? detectNicheStake(niche, detail) : null;
  // Binding honours the generator's disclosed exceptions (fitness
  // count-of-total, business figure pair) — the rubric must not cap
  // a hook the stake generator itself bound.
  const stakeBound =
    !!stakeRead?.hasStake ||
    (!!niche &&
      !!detail &&
      generateStakeHookCandidates({ niche, topic: draft?.topic, buyerDetail: detail })
        .binding ===
        'bound');
  const hookTextAll = `${hookTitle} ${hookLine}`;
  const hookCarriesStake =
    stakeBound &&
    (slotAnchors(stakeRead).some(
      (anchor) =>
        hookTextAll.toLowerCase().includes(anchor.toLowerCase()) ||
        (captionNumbers(anchor).size > 0 &&
          [...captionNumbers(anchor)].some((f) =>
            captionNumbers(hookTextAll).has(f),
          )),
    ) ||
      [...captionNumbers(detail)].some(
        (f) => f > 9 && captionNumbers(hookTextAll).has(f),
      ));
  if (!stakeBound) {
    hookScore = Math.min(hookScore, 1.2);
    hookDeductions.push(
      'hook capped at 1.2: no binding buyer stake (missing detail cannot be scored as specificity)',
    );
  } else if (!hookCarriesStake) {
    hookScore -= 0.8;
    hookDeductions.push(
      'buyer stake exists but the hook itself does not carry it — channels cannot bind to a stake the hook never names',
    );
  }
  if (!hookTitle.trim()) {
    hookScore -= 0.3;
    hookDeductions.push('no hook title text at frame one (muted viewers get no promise)');
  }
  hookScore = clamp(round2(hookScore), 0, SCRIPT_RUBRIC_WEIGHTS.hook);

  // --- Retention (2.5): device grid + causality ---
  const retention = auditRetentionBeats(beats);
  const causality = auditCausalityChain(beats, draft?.structure);
  const retentionDeductions: string[] = [];
  let retentionScore: number = SCRIPT_RUBRIC_WEIGHTS.retention;
  for (const issue of retention.issues) {
    retentionScore -= issue.severity === 'fail' ? 0.7 : 0.3;
    retentionDeductions.push(`${issue.code}: ${issue.message}`);
  }
  for (const issue of causality.issues) {
    retentionScore -= issue.severity === 'fail' ? 0.6 : 0.3;
    retentionDeductions.push(`${issue.code}: ${issue.message}`);
  }
  retentionScore = clamp(round2(retentionScore), 0, SCRIPT_RUBRIC_WEIGHTS.retention);

  // --- Payoff (2.5) ---
  const payoff = auditPayoffDelivery(draft);
  const payoffDeductions: string[] = [];
  let payoffScore: number =
    payoff.verdict === 'paid'
      ? SCRIPT_RUBRIC_WEIGHTS.payoff
      : payoff.verdict === 'partial'
        ? 1.2
        : 0.3;
  for (const issue of payoff.issues) {
    if (payoff.verdict === 'paid') payoffScore -= issue.severity === 'fail' ? 0.7 : 0.3;
    payoffDeductions.push(`${issue.code}: ${issue.message}`);
  }
  payoffScore = clamp(round2(payoffScore), 0, SCRIPT_RUBRIC_WEIGHTS.payoff);

  // --- Voice (2.0): anti-generic + spoken craft ---
  const voice = auditVoice(draft);
  const spokenReads = beats.map((b, i) => auditSpokenLine(b.spokenLine, i));
  const voiceDeductions: string[] = [];
  let voiceScore: number = SCRIPT_RUBRIC_WEIGHTS.voice;
  for (const issue of voice.issues) {
    voiceScore -= issue.severity === 'fail' ? 0.5 : 0.25;
    voiceDeductions.push(`${issue.code}: ${issue.message}`);
  }
  const spokenFails = spokenReads.flatMap((r) =>
    r.issues.filter((i) => i.severity === 'fail'),
  );
  const spokenWarns = spokenReads.flatMap((r) =>
    r.issues.filter((i) => i.severity === 'warn'),
  );
  voiceScore -= Math.min(0.6, spokenFails.length * 0.3);
  voiceScore -= Math.min(0.3, spokenWarns.length * 0.1);
  for (const issue of [...spokenFails, ...spokenWarns]) {
    voiceDeductions.push(`${issue.code}: ${issue.message}`);
  }
  voiceScore = clamp(round2(voiceScore), 0, SCRIPT_RUBRIC_WEIGHTS.voice);

  let total = round2(hookScore + retentionScore + payoffScore + voiceScore);
  const issues: BrainIssue[] = [
    ...retention.issues,
    ...causality.issues,
    ...payoff.issues,
    ...voice.issues,
    ...spokenReads.flatMap((r) => r.issues),
  ];
  // Unpaid payoff caps the total: a script that breaks its promise
  // cannot rubric-score as strong however clean the writing is.
  if (payoff.verdict === 'unpaid' && total > 5) {
    total = 5;
    issues.push({
      code: 'rubric_total_capped_unpaid_payoff',
      severity: 'fail',
      message: 'Dry rubric total capped at 5: hook promise unpaid at the final beat.',
    });
  }
  // Writing alone cannot certify a 9+ reel: creator material, rendered
  // visuals, sound, and live retention are outside this rubric.
  if (total > 9) {
    total = 9;
    issues.push({
      code: 'rubric_total_capped_no_live_evidence',
      severity: 'warn',
      message:
        'Dry rubric total capped at 9: script writing alone cannot certify above 9 without rendered/live evidence (uncalibrated rubric, n=1 priors).',
    });
  }

  return {
    total,
    components: {
      hook: {
        score: hookScore,
        max: SCRIPT_RUBRIC_WEIGHTS.hook,
        evidence: `Four-mistake ${Object.values(four).filter((r) => r.pass).length}/4 pass; stake ${stakeBound ? 'binds' : 'non-binding'}${hookCarriesStake ? ', carried by hook' : ''}.`,
        deductions: hookDeductions,
      },
      retention: {
        score: retentionScore,
        max: SCRIPT_RUBRIC_WEIGHTS.retention,
        evidence: `${retention.disclosure} ${causality.disclosure}`,
        deductions: retentionDeductions,
      },
      payoff: {
        score: payoffScore,
        max: SCRIPT_RUBRIC_WEIGHTS.payoff,
        evidence: payoff.disclosure,
        deductions: payoffDeductions,
      },
      voice: {
        score: voiceScore,
        max: SCRIPT_RUBRIC_WEIGHTS.voice,
        evidence: voice.disclosure,
        deductions: voiceDeductions,
      },
    },
    issues,
    label: LABEL,
    approvalRequired: true,
    autoPublish: false,
  };
}

export interface ScriptRepairChange {
  round: number;
  kind:
    | 'spoken_line'
    | 'hook_stake_binding'
    | 'join_connector'
    | 'payoff_proof_caption'
    | 'cta_reorder'
    | 'greeting_strip';
  beatIndex: number | null;
  before: string;
  after: string;
  reason: string;
}

export interface ScriptRepairResult {
  draft: ScriptDraft;
  before: ScriptDryScore;
  after: ScriptDryScore;
  roundsRun: number;
  changes: ScriptRepairChange[];
  /** Issues no deterministic repair can fix — buyer input or a provider/human rewrite. */
  remainingIssues: BrainIssue[];
  disclosure: string;
  approvalRequired: true;
  autoPublish: false;
}

const GREETING_PREFIX =
  /^\s*(hey|hi|hello|welcome|what'?s up)\b[^.!?]*[.!?]\s*/i;
const DELAY_PREFIX =
  /^\s*(in this video|today we|let me explain|before we start)\b[^.!?]*[.!?]\s*/i;

/**
 * Bounded deterministic repair loop. Each round applies only repairs
 * that cannot invent content:
 *   - spoken-line craft (spell figures, expand, split, strip tags)
 *   - greeting/delay opener strip on the hook beat
 *   - hook stake binding from planHookFormulas when detail binds and
 *     the hook does not carry it (original hook quoted in the log)
 *   - sequence join -> but/so ONLY when the line already contains an
 *     obstacle/consequence signal the connector merely names
 *   - payoff proof caption: buyer figure verbatim onto the payoff
 *     caption when the hook promised it and the payoff lacks it
 *   - CTA reorder after payoff
 * Stops on plateau, no changes, or maxRounds (clamped 1-5). Keeps the
 * best-scoring draft seen; a round that lowers the rubric is reverted
 * and disclosed. Remaining issues are returned, never papered over.
 */
export function repairScriptDry(
  draft: ScriptDraft,
  options: { maxRounds?: number } = {},
): ScriptRepairResult {
  const maxRoundsRaw = safeRead(options, 'maxRounds');
  const maxRounds = clamp(
    Number.isInteger(maxRoundsRaw) ? (maxRoundsRaw as number) : 3,
    1,
    5,
  );
  // Batch 110: snapshot/clone getter-safely with screened
  // topic/title/caption/visual/proof/spoken text withheld
  // whole — the JSON clone carried it verbatim (and a
  // throwing getter echoed). Clean drafts repair as before.
  const clone = (d: ScriptDraft): ScriptDraft => snapshotDraft(d);
  let current = clone(draft);
  const before = scoreScriptDry(current);
  let best = clone(current);
  let bestScore = before;
  const changes: ScriptRepairChange[] = [];
  let roundsRun = 0;
  let revertedNote = '';

  for (let round = 1; round <= maxRounds; round++) {
    roundsRun = round;
    const working = clone(best);
    const roundChanges: ScriptRepairChange[] = [];

    // Spoken-line craft + greeting strip.
    working.beats.forEach((beat, beatIndex) => {
      let line = beat.spokenLine ?? '';
      if (beat.role === 'hook' || beatIndex === 0) {
        const stripped = line.replace(GREETING_PREFIX, '').replace(DELAY_PREFIX, '');
        if (stripped !== line && stripped.trim()) {
          roundChanges.push({
            round,
            kind: 'greeting_strip',
            beatIndex,
            before: line,
            after: stripped.trim(),
            reason: 'Greeting/delay opener spends the first second; the scroll decision happens there.',
          });
          line = stripped.trim();
        }
      }
      const repaired = repairSpokenLine(line);
      if (repaired.line !== line && repaired.changes.length) {
        roundChanges.push({
          round,
          kind: 'spoken_line',
          beatIndex,
          before: line,
          after: repaired.line,
          reason: repaired.changes.join('; '),
        });
        line = repaired.line;
      }
      beat.spokenLine = line;
    });

    // Hook stake binding.
    const niche = resolveNicheId(working.niche ?? working.topic ?? null);
    const detail = String(working.buyerDetail ?? '').trim();
    const hookIdx = working.beats.findIndex((b) => b.role === 'hook');
    const hookBeat = working.beats[hookIdx >= 0 ? hookIdx : 0];
    if (niche && detail && hookBeat) {
      const read = detectNicheStake(niche, detail);
      const hookText = `${hookBeat.titleText ?? ''} ${hookBeat.spokenLine}`;
      const carries = slotAnchors(read).some(
        (a) =>
          hookText.toLowerCase().includes(a.toLowerCase()) ||
          [...captionNumbers(a)].some((f) => captionNumbers(hookText).has(f)),
      );
      if (read.hasStake && !carries) {
        const plan = planHookFormulas({
          niche,
          topic: working.topic,
          buyerDetail: detail,
          pointCount: working.pointCount,
        });
        const pick = plan.candidates.find(
          (c) => c.formula === 'specific_stake' && c.status === 'bound',
        );
        if (pick?.titleText && pick.spokenLine) {
          roundChanges.push({
            round,
            kind: 'hook_stake_binding',
            beatIndex: hookIdx >= 0 ? hookIdx : 0,
            before: `${hookBeat.titleText ?? ''} | ${hookBeat.spokenLine}`,
            after: `${pick.titleText} | ${pick.spokenLine}`,
            reason:
              'Hook did not carry the binding buyer stake; replaced with the stake-formula candidate built only from buyer tokens. Original quoted here for human restore.',
          });
          hookBeat.titleText = pick.titleText;
          hookBeat.spokenLine = pick.spokenLine;
          hookBeat.captionText = pick.captionText ?? pick.titleText;
        }
      }
    }

    // Sequence joins that already argue obstacle/consequence.
    const causality = auditCausalityChain(working.beats, working.structure);
    if (!causality.exempt) {
      for (const join of causality.joins) {
        if (join.join !== 'sequence') continue;
        const beat = working.beats[join.beatIndex];
        const line = beat.spokenLine;
        const hasObstacle = OBSTACLE_WORDS.test(line);
        const hasConsequence = /\b(so|therefore|means|because|lost|paid|earned|saved|dropped|rose|fell)\b/i.test(line);
        if (!hasObstacle && !hasConsequence) continue;
        const connector = hasObstacle ? 'But' : 'So';
        const after = line
          .replace(/^\s*(and then|then|next|after that|also|and)\b[,\s]*/i, `${connector} `)
          .replace(/\s+/g, ' ')
          .trim();
        if (after !== line) {
          roundChanges.push({
            round,
            kind: 'join_connector',
            beatIndex: join.beatIndex,
            before: line,
            after,
            reason: `Sequence join renamed to "${connector.toLowerCase()}" because the line already carries ${hasObstacle ? 'an obstacle' : 'a consequence'} signal — connector names the argument, adds no claim. Human confirms the logic holds.`,
          });
          beat.spokenLine = after.charAt(0).toUpperCase() + after.slice(1);
        }
      }
    }

    // Payoff proof caption + CTA reorder.
    const payoffAudit = auditPayoffDelivery(working);
    if (
      payoffAudit.payoffBeatIndex !== null &&
      payoffAudit.hookFigures.length > 0 &&
      payoffAudit.matchedFigures.length === 0 &&
      detail
    ) {
      const beat = working.beats[payoffAudit.payoffBeatIndex];
      // Verbatim figure text from the buyer detail only.
      const figureText = detail.match(
        /(?:₹|Rs\.?|\$|£|€)?\s?\d[\d,]*(?:\.\d+)?\s?(?:%|rupees?|dollars?|lakh|crore|thousand|months?|years?|days?|kg|km)?/i,
      )?.[0]?.trim();
      if (figureText && captionNumbers(figureText).size > 0) {
        const beforeCaption = beat.captionText ?? '';
        const afterCaption = beforeCaption
          ? `${beforeCaption} · ${figureText}`
          : figureText;
        roundChanges.push({
          round,
          kind: 'payoff_proof_caption',
          beatIndex: payoffAudit.payoffBeatIndex,
          before: beforeCaption || '(no caption)',
          after: afterCaption,
          reason:
            'Hook promised the buyer figure and the payoff caption lacked it; figure copied verbatim from buyer detail onto the payoff caption (on screen, not spoken).',
        });
        beat.captionText = afterCaption;
        beat.proofDetail = beat.proofDetail ?? detail;
      }
    }
    const ctaIdx = working.beats.findIndex((b) => b.role === 'cta');
    const payoffIdx = payoffAudit.payoffBeatIndex ?? -1;
    if (ctaIdx >= 0 && payoffIdx > ctaIdx) {
      const [cta] = working.beats.splice(ctaIdx, 1);
      working.beats.push(cta);
      roundChanges.push({
        round,
        kind: 'cta_reorder',
        beatIndex: ctaIdx,
        before: `CTA at beat ${ctaIdx + 1}, payoff at beat ${payoffIdx + 1}`,
        after: 'CTA moved after payoff',
        reason: 'Ask after delivery, never before it.',
      });
    }

    if (roundChanges.length === 0) {
      roundsRun = round - 1;
      break;
    }
    const scored = scoreScriptDry(working);
    if (scored.total < bestScore.total) {
      revertedNote = `Round ${round} repairs lowered the dry rubric (${bestScore.total} -> ${scored.total}) and were reverted; best draft kept.`;
      roundsRun = round - 1;
      break;
    }
    changes.push(...roundChanges);
    best = working;
    const plateau = scored.total === bestScore.total;
    bestScore = scored;
    if (plateau) break;
  }

  return {
    draft: best,
    before,
    after: bestScore,
    roundsRun,
    changes,
    remainingIssues: bestScore.issues,
    disclosure:
      `Dry repair loop: ${roundsRun} round(s), ${changes.length} disclosed change(s), rubric ${before.total} -> ${bestScore.total} (dry craft rubric only — not a judge or panel movement claim). ` +
      `${revertedNote ? `${revertedNote} ` : ''}` +
      `${bestScore.issues.length} issue(s) remain for buyer input or human/provider rewrite; none were papered over. Human approval required, auto-publish OFF.`,
    approvalRequired: true,
    autoPublish: false,
  };
}

// ---------------------------------------------------------------------------
// Prompt block + quota design (data for the coordinator; dry only here)
// ---------------------------------------------------------------------------

export const SCRIPT_CRAFT_QUOTA_DESIGN = Object.freeze({
  dryCalls: 0,
  generation:
    '1 generation call carries scriptWritingPromptBlock() + hook formula plan; no extra call for formulas/core/retention planning (all deterministic).',
  repair:
    'Dry repair loop runs first (0 calls). Only remainingIssues go to at most 1 provider repair call, bounded by the existing repair lane reserve; denial = ship dry-repaired draft to approval with issues disclosed, never retry-spam.',
  critique:
    'Dry rubric is not the critique lane and spends nothing; live critique quota unchanged.',
} as const);

export function scriptWritingPromptBlock(): string {
  return [
    'SCRIPT WRITING — WRITE THE ARGUMENT, NOT A LIST OF EVENTS:',
    '- Hook formula: specific stake (buyer figure + object/cost), curiosity gap (why-question over the buyer anchor), contrarian (verdict over the buyer anchor), or number-led (count PLUS stake). A count alone is generic form and fails.',
    '- Lock the five-line core first: situation / desire / conflict / change / result. Conflict names an obstacle; change differs from situation; result pays the hook, never repeats it.',
    '- Join beats by but / because / therefore. "And then" joins are sequence, not story (list formats exempt).',
    '- Retention device every 3-5 seconds: open loop, pattern interrupt, or re-hook. Main loop closes only at the payoff beat in the final third.',
    '- Payoff delivery: the figure and anchor the hook promises must land in the final beat (figure verbatim on screen, spelled in voice). A CTA is not a payoff; ask after delivery.',
    '- Voice: verdict lines, concrete anchors, no hedges, no stock phrases, no keyword stuffing. Neutral summary is a defect.',
    '- Spoken lines: short sentences (under 14 words), no digits or symbols in voiceover (spell figures), breath at clause boundaries, no hashtags/URLs/abbreviations read aloud.',
    '- Never invent a figure, outcome, or scene. Missing stake = needs-buyer-input placeholder with the exact ask.',
  ].join('\n');
}
