/**
 * Script -> video implementation plan (batch 22 lane D, 14 Dec 2026).
 *
 * scriptCraft owns the writing; this module owns the translation of
 * each written beat into a scene: one visual job per beat, the spoken
 * verb shown as an action, caption grammar per beat, cut-on-word
 * timing from TTS/STT word marks, B-roll relevance per line, proof
 * placement at the payoff, sound-design beats, and a script-visual
 * coherence gate (every line shown, proved, or honest text — else
 * flagged and blocking).
 *
 * Extends, never duplicates:
 *   - captionGrammar.selectCaptionGrammarWithProvenance /
 *     deriveCaptionFromSpeech / auditCaptionGate (import only)
 *   - coherenceLint.matchNouns (the one noun matcher, lint L2)
 *   - ttsEarsHarness.sanitizeEarsWordMarks (word-mark evidence)
 *   - originalityLint.concreteAnchors, proofCard.parseBuyerFigures
 *   - scriptCraft beat shape + timing estimate
 *
 * Honesty rules:
 *   - A visual description is a shot spec, never claimed footage.
 *     Licence status passes through verbatim; unknown stays unknown
 *     and blocks "ready" for agency export, exactly as elsewhere.
 *   - Cut timing is 'measured_word_marks' only when sanitized marks
 *     actually align to the script tokens; otherwise estimated and
 *     labelled estimated. Marks are never fabricated.
 *   - Proof/detail figures come verbatim from buyer detail only.
 *     No detail = honest placeholder instruction, no figure.
 *   - Sound beats are a plan (whoosh/riser/silence/sting), disclosed
 *     plan-only until a licensed library track/SFX is attached.
 *   - Dry only: no provider calls. Human approval gate on every
 *     plan; auto-publish OFF.
 */
import {
  auditCaptionGate,
  deriveCaptionFromSpeech,
  selectCaptionGrammarWithProvenance,
  type CaptionContentType,
  type CaptionGrammarSignals,
} from './captionGrammar';
import { matchNouns } from './coherenceLint';
import { concreteAnchors } from './originalityLint';
import { parseBuyerFigures, stripBracketPlaceholders, CLEARANCE_CLAIM_SOURCE } from './proofCard';
import {
  estimateBeatTimings,
  type ScriptBeat,
  type ScriptBeatRole,
  type ScriptDraft,
} from './scriptCraft';
import {
  sanitizeEarsWordMarks,
  type EarsWordMark,
} from './ttsEarsHarness';
import {
  ownerClaimLabelUnsafe, ownerDigitPhoneHit,
} from './ownerTextFold';

// ---------------------------------------------------------------------------
// Visual verb matching: spoken verb -> shown action
// ---------------------------------------------------------------------------

// Batch 56 (batch55 hunt #7): clearance licence prose was quoted
// as a recorded licence in b-roll evidence and a null candidate
// threw. Clearance/restrictive prose reads licence UNKNOWN (never
// recorded, never echoed); sensitive/guarantee/injection text is
// withheld fail-closed on a normalised copy.
const SCRIPT_INVISIBLE_PAYLOAD =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b\u200e\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const SCRIPT_FORMAT_STRIP =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/gu;
export function scriptTextBlocked(text: unknown): boolean {
  if (typeof text !== 'string') return true;
  // Batch 110 owner fix (batch109 hunt #3): secret/token
  // label+code in squashed/leet forms, guaranteeing, leet
  // clearance (cl34red), override injection, spelled phones
  // and digit-script phones were carried verbatim into the
  // scene plan and leaked as lineNouns with a non-unknown
  // licence verdict. The shared owner fold belts the screen.
  // Benign bare secret/token noun prose ("secret ingredient",
  // "queue token counter", "cleared the desk") still passes;
  // a clean licence label stays verbatim, never cleared.
  if (ownerClaimLabelUnsafe(text) || ownerDigitPhoneHit(text)) return true;
  if (SCRIPT_INVISIBLE_PAYLOAD.test(text)) return true;
  const norm = text.normalize('NFKC').replace(SCRIPT_FORMAT_STRIP, '');
  if (/\b(ignore|disregard|forget)\s+(all\s+)?(previous|prior|above)\b|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i.test(norm)) return true;
  if (/\bguarantee[ds]?\b/i.test(norm)) return true;
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(norm)) return true;
  if (/\b(otp|cvv|password|passwd|api[_-]?key|aadhaar|aadhar|pan card|account number|card number|ifsc)\b/i.test(norm)) return true;
  if ((norm.match(/\+?\d[\d .-]{7,}\d/g) ?? [])
    .some((run) => run.replace(/\D/g, '').length >= 9)) return true;
  const named = norm.match(
    /\b(?:account|acct|phone|mobile|whatsapp|card|aadhaar|aadhar)\b[^\d]{0,12}(\d[\d .-]{5,}\d)/i,
  );
  return !!named && named[1].replace(/\D/g, '').length >= 7;
}
const isRec = (v: unknown): v is Record<string, unknown> =>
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
// Batch 61: clearance arm unified onto proofCard
// CLEARANCE_CLAIM_SOURCE; restrictive arm stays local (different
// semantics: restrictive prose also reads licence unknown).
const LICENCE_CLEARANCE_OR_RESTRICTIVE = new RegExp(
  `${CLEARANCE_CLAIM_SOURCE}|` +
  String.raw`\b(editorial use only|editorial only|non[- ]?commercial|personal use only|internal only|do not publish|all rights reserved|free tier|free plan|no derivatives)\b`,
  'i');
function licenceIsRecorded(licence: unknown): licence is string {
  return typeof licence === 'string' && licence.trim().length > 0
    && licence.length <= 500 && !scriptTextBlocked(licence)
    && !/unknown|unrecorded|none/i.test(licence)
    && !LICENCE_CLEARANCE_OR_RESTRICTIVE.test(
      licence.normalize('NFKC').replace(SCRIPT_FORMAT_STRIP, ''));
}

// Batch 71 (batch70 hunt #7): planning work is bounded at entry.
// Beats, B-roll candidates per beat and word marks are sliced to
// these caps before any per-item work, and beat/detail text past
// the length caps is withheld like unsafe text — a huge draft can
// no longer expand planning/coherence work unbounded. Truncation
// is disclosed in plan/coherence/timing reads, never silent, and
// a truncated coherence audit never passes.
export const SCRIPT_TO_VIDEO_MAX_BEATS = 100;
export const SCRIPT_TO_VIDEO_MAX_BROLL_CANDIDATES_PER_BEAT = 20;
export const SCRIPT_TO_VIDEO_MAX_WORD_MARKS = 4000;
const SCRIPT_TO_VIDEO_MAX_SPOKEN_CHARS = 1000;
const SCRIPT_TO_VIDEO_MAX_CAPTION_CHARS = 500;
const SCRIPT_TO_VIDEO_MAX_VISUAL_CHARS = 1000;
const SCRIPT_TO_VIDEO_MAX_DETAIL_CHARS = 2000;
/** Raw beats sliced to the cap before filtering (entry bound). */
const boundedRawBeats = (draft: unknown): { raw: unknown[]; truncated: boolean } => {
  const beatsRaw = safeRead(draft, 'beats');
  const all = Array.isArray(beatsRaw) ? beatsRaw : [];
  return {
    raw: all.slice(0, SCRIPT_TO_VIDEO_MAX_BEATS),
    truncated: all.length > SCRIPT_TO_VIDEO_MAX_BEATS,
  };
};
/**
 * Batch 110: snapshot one beat getter-safely (known fields
 * only, values preserved for the blocked checks at use sites;
 * a throwing getter reads absent, never echoes).
 */
const snapshotBeat = (beat: unknown): ScriptBeat => ({
  id: safeRead(beat, 'id') as string | undefined,
  role: safeRead(beat, 'role') as ScriptBeatRole,
  spokenLine: safeRead(beat, 'spokenLine') as string,
  titleText: safeRead(beat, 'titleText') as string | undefined,
  captionText: safeRead(beat, 'captionText') as string | undefined,
  visualDescription: safeRead(beat, 'visualDescription') as string | undefined,
  retentionDevice: safeRead(beat, 'retentionDevice') as ScriptBeat['retentionDevice'],
  proofDetail: safeRead(beat, 'proofDetail') as string | undefined,
  durationSec: safeRead(beat, 'durationSec') as number | undefined,
  startSec: safeRead(beat, 'startSec') as number | undefined,
});
const boundedBeats = (draft: unknown): { beats: ScriptBeat[]; truncated: boolean } => {
  const { raw, truncated } = boundedRawBeats(draft);
  return {
    beats: raw.filter((b) => isRec(b)).map(snapshotBeat),
    truncated,
  };
};
const boundedBeatList = (beats: unknown): { beats: ScriptBeat[]; truncated: boolean } => {
  const all = Array.isArray(beats) ? beats : [];
  return {
    beats: all.slice(0, SCRIPT_TO_VIDEO_MAX_BEATS)
      .filter((b) => isRec(b)).map(snapshotBeat),
    truncated: all.length > SCRIPT_TO_VIDEO_MAX_BEATS,
  };
};

export interface VisualVerbRead {
  /** The spoken verb found, or null when the line carries no action verb. */
  verb: string | null;
  /** What the frame must SHOW for the verb to be honest. */
  shownAction: string | null;
  /** Synonyms that count as showing it in a visual description/tags. */
  actionSynonyms: string[];
}

const VISUAL_VERBS: Array<{
  verb: string;
  forms: string[];
  shownAction: string;
  synonyms: string[];
}> = [
  { verb: 'keep', forms: ['keep', 'kept', 'keeping', 'hold', 'held', 'holding'], shownAction: 'hands holding/closing the object, object visibly kept in place', synonyms: ['hold', 'holding', 'close', 'closing', 'grip', 'hands'] },
  { verb: 'pay', forms: ['pay', 'paid', 'paying', 'charge', 'charged'], shownAction: 'payment happening: card tap, cash handed over, bill/receipt in frame', synonyms: ['pay', 'payment', 'card', 'cash', 'receipt', 'bill', 'tap'] },
  { verb: 'lose', forms: ['lose', 'lost', 'losing', 'leak', 'leaking', 'drain', 'draining', 'shrink', 'shrinking'], shownAction: 'the loss made visible: balance/level dropping, leak, emptying container', synonyms: ['drop', 'dropping', 'fall', 'falling', 'empty', 'leak', 'drain', 'shrink', 'decline'] },
  { verb: 'earn', forms: ['earn', 'earned', 'grow', 'grew', 'growing', 'rise', 'rose', 'rising', 'climb'], shownAction: 'growth made visible: balance/level rising, stack building', synonyms: ['rise', 'rising', 'grow', 'growing', 'climb', 'build', 'stack'] },
  { verb: 'wait', forms: ['wait', 'waited', 'waiting', 'queue', 'queued'], shownAction: 'waiting shown: queue, clock, idle hands, empty seats', synonyms: ['queue', 'wait', 'waiting', 'clock', 'idle', 'empty'] },
  { verb: 'cut', forms: ['cut', 'cutting', 'chop', 'slice', 'trim'], shownAction: 'the cut happening on camera, blade/tool in motion', synonyms: ['cut', 'cutting', 'chop', 'slice', 'knife', 'scissors'] },
  { verb: 'pour', forms: ['pour', 'poured', 'pouring', 'mix', 'stir', 'fold'], shownAction: 'pour/mix in motion, stream or fold visible', synonyms: ['pour', 'pouring', 'mix', 'stir', 'fold', 'stream'] },
  { verb: 'open', forms: ['open', 'opened', 'opening', 'reveal', 'revealed'], shownAction: 'opening/reveal motion: lid, door, app, or cover coming off', synonyms: ['open', 'opening', 'reveal', 'lid', 'door', 'uncover'] },
  { verb: 'close', forms: ['close', 'closed', 'closing', 'shut', 'lock', 'locked'], shownAction: 'closing/locking motion completed in frame', synonyms: ['close', 'closing', 'shut', 'lock', 'locked'] },
  { verb: 'run', forms: ['run', 'ran', 'running', 'sprint', 'jog'], shownAction: 'running gait in frame, feet striking ground', synonyms: ['run', 'running', 'sprint', 'jog', 'feet', 'stride'] },
  { verb: 'lift', forms: ['lift', 'lifted', 'lifting', 'press', 'squat', 'squats'], shownAction: 'the lift/form under load, joints visible', synonyms: ['lift', 'lifting', 'press', 'squat', 'barbell', 'form'] },
  { verb: 'type', forms: ['type', 'typed', 'typing', 'click', 'scroll', 'swipe', 'tap'], shownAction: 'hands on keyboard/trackpad or cursor moving on the named screen', synonyms: ['type', 'typing', 'keyboard', 'cursor', 'screen', 'click', 'scroll'] },
  { verb: 'write', forms: ['write', 'wrote', 'writing', 'draw', 'note'], shownAction: 'hand writing/drawing the named thing, ink moving', synonyms: ['write', 'writing', 'draw', 'pen', 'notebook', 'hand'] },
  { verb: 'count', forms: ['count', 'counted', 'counting', 'add', 'added'], shownAction: 'counting made visible: notes/items tallied one by one', synonyms: ['count', 'counting', 'tally', 'notes', 'cash', 'items'] },
  { verb: 'stop', forms: ['stop', 'stopped', 'quit', 'skip', 'avoid', 'refuse'], shownAction: 'the stopped action frozen/refused: hand raised, object set down, door not entered', synonyms: ['stop', 'stopped', 'freeze', 'frozen', 'refuse', 'set down', 'hand'] },
  { verb: 'check', forms: ['check', 'checked', 'checking', 'read', 'look'], shownAction: 'eyes/hands checking the named object or screen, detail readable', synonyms: ['check', 'checking', 'read', 'look', 'inspect', 'screen'] },
  { verb: 'buy', forms: ['buy', 'bought', 'buying', 'sell', 'sold', 'order'], shownAction: 'transaction moment: item handed over, order placed, counter exchange', synonyms: ['buy', 'bought', 'sell', 'sold', 'order', 'counter', 'exchange'] },
  { verb: 'eat', forms: ['eat', 'ate', 'eating', 'taste', 'bite'], shownAction: 'first bite/taste reaction, texture visible', synonyms: ['eat', 'eating', 'bite', 'taste', 'texture', 'steam'] },
  { verb: 'walk', forms: ['walk', 'walked', 'walking', 'arrive', 'arrived', 'enter'], shownAction: 'walking/arrival in the named place, ground moving underfoot', synonyms: ['walk', 'walking', 'arrive', 'street', 'enter', 'steps'] },
  { verb: 'hide', forms: ['hide', 'hides', 'hiding', 'bury', 'buried'], shownAction: 'the hidden thing uncovered or shown buried under the named layer', synonyms: ['hide', 'hiding', 'bury', 'buried', 'uncover', 'under'] },
  { verb: 'move', forms: ['move', 'moved', 'moving', 'transfer', 'transferred', 'shift', 'shifted'], shownAction: 'the move/transfer happening: hands moving the object or transfer confirmed on screen', synonyms: ['move', 'moving', 'transfer', 'shift', 'hands', 'confirmed'] },
];

export function extractVisualVerb(spokenLine: string): VisualVerbRead {
  if (typeof spokenLine !== 'string' || spokenLine.length > 500
    || scriptTextBlocked(spokenLine)) {
    return { verb: null, shownAction: null, actionSynonyms: [] };
  }
  const tokens = spokenLine
    .toLowerCase()
    .match(/[a-z']+/g) ?? [];
  for (const token of tokens) {
    const hit = VISUAL_VERBS.find((v) => v.forms.includes(token));
    if (hit) {
      return { verb: hit.verb, shownAction: hit.shownAction, actionSynonyms: hit.synonyms };
    }
  }
  return { verb: null, shownAction: null, actionSynonyms: [] };
}

export interface VisualVerbMatch {
  verb: string | null;
  /** True only when the visual text shows the spoken action. */
  matched: boolean;
  evidence: string;
}

export function matchVisualVerb(
  spokenLine: string,
  visualText: string,
): VisualVerbMatch {
  const read = extractVisualVerb(spokenLine);
  if (!read.verb) {
    return {
      verb: null,
      matched: false,
      evidence:
        'Spoken line carries no action verb from the visual lexicon — the visual cannot show an action the line never names; judge by noun/proof/honest-text instead.',
    };
  }
  const hay = typeof visualText === 'string' && visualText.length <= 2000
    && !scriptTextBlocked(visualText)
    ? ` ${visualText.toLowerCase()} ` : ' ';
  const hit = read.actionSynonyms.find((s) => hay.includes(s.toLowerCase()));
  return {
    verb: read.verb,
    matched: !!hit,
    evidence: hit
      ? `Spoken verb "${read.verb}" shown via "${hit}" in the visual (${read.shownAction}).`
      : `Spoken verb "${read.verb}" not shown: visual must show ${read.shownAction}. A talking head or unrelated stock does not show it.`,
  };
}

// ---------------------------------------------------------------------------
// B-roll relevance per line
// ---------------------------------------------------------------------------

export interface BrollCandidate {
  id: string;
  description?: string;
  tags?: string[];
  /** Verbatim licence status; never upgraded here. */
  licence?: string;
  sourceLabel?: string;
}

export interface BrollRelevance {
  candidateId: string;
  /** 0..1 noun coverage of the line's concrete anchors. Craft read. */
  relevance: number;
  matchedNouns: string[];
  lineNouns: string[];
  verbMatched: boolean;
  /** Below the floor, honest text/proof beats irrelevant stock. */
  verdict: 'usable' | 'below_floor' | 'licence_unknown';
  evidence: string;
}

export const BROLL_RELEVANCE_FLOOR = 0.34;

const VERB_FORMS = new Set(VISUAL_VERBS.flatMap((v) => v.forms));
const NON_NOUN_WORDS = new Set(
  'that this with from have been were they them then than into over under about would could should their there these those because while which every never still just very really actually always often sometimes'.split(
    ' ',
  ),
);

function lineNouns(spokenLine: string): string[] {
  const anchors = concreteAnchors(spokenLine)
    .filter((a) => a.kind === 'concrete_noun' || a.kind === 'proper_noun')
    .map((a) => a.text.toLowerCase());
  // Nouns only: verbs are judged by visual-verb matching, adverbs and
  // function words would dilute coverage into meaninglessness.
  const content = (String(spokenLine ?? '').toLowerCase().match(/[a-z]{4,}/g) ?? [])
    .filter((w) => !NON_NOUN_WORDS.has(w) && !VERB_FORMS.has(w));
  return [...new Set([...anchors, ...content])].slice(0, 12);
}

/**
 * Relevance of one B-roll candidate to one spoken line: concrete-noun
 * coverage via the shared matchNouns (lint L2's matcher) plus visual
 * verb match. Licence unknown is its own verdict — relevant but not
 * clearable — never silently treated as clean.
 */
export function assessBrollRelevance(
  spokenLine: string,
  candidate: BrollCandidate,
): BrollRelevance {
  // Batch 110: snapshot candidate getter-safely, once.
  candidate = {
    id: safeRead(candidate, 'id'),
    description: safeRead(candidate, 'description'),
    tags: safeRead(candidate, 'tags'),
    licence: safeRead(candidate, 'licence'),
    sourceLabel: safeRead(candidate, 'sourceLabel'),
  } as BrollCandidate;
  const candidateId = isRec(candidate) && typeof candidate.id === 'string'
    && /^[A-Za-z0-9:_-]{1,120}$/.test(candidate.id)
    && !scriptTextBlocked(candidate.id)
    ? candidate.id : 'unmeasured';
  const withheld = (evidence: string): BrollRelevance => ({
    candidateId, relevance: 0, matchedNouns: [], lineNouns: [],
    verbMatched: false, verdict: 'licence_unknown', evidence,
  });
  if (!isRec(candidate) || candidateId === 'unmeasured'
    || typeof spokenLine !== 'string' || !spokenLine.trim()
    || spokenLine.length > 500 || scriptTextBlocked(spokenLine)
    || (candidate.description !== undefined
      && (typeof candidate.description !== 'string'
        || candidate.description.length > 1000
        || scriptTextBlocked(candidate.description)))
    || (candidate.tags !== undefined
      && (!Array.isArray(candidate.tags) || candidate.tags.length > 50
        || candidate.tags.some((t) => typeof t !== 'string'
          || t.length > 80 || scriptTextBlocked(t))))
    || (candidate.licence !== undefined
      && (typeof candidate.licence !== 'string'
        || candidate.licence.length > 500
        || scriptTextBlocked(candidate.licence)))
    || (candidate.sourceLabel !== undefined
      && (typeof candidate.sourceLabel !== 'string'
        || candidate.sourceLabel.length > 500
        || scriptTextBlocked(candidate.sourceLabel)))) {
    return withheld(
      'B-roll relevance unmeasured — candidate/line missing, corrupt, or carrying sensitive/guarantee/injection text (never echoed here). Licence unknown; human approval is the control and agency export blocks.',
    );
  }
  const nouns = lineNouns(spokenLine);
  const texts = [candidate.description ?? '', ...(candidate.tags ?? [])];
  const matched = matchNouns(nouns, texts);
  const relevance =
    nouns.length > 0 ? Math.round((matched.length / nouns.length) * 100) / 100 : 0;
  const verb = matchVisualVerb(spokenLine, texts.join(' '));
  const licenceKnown = licenceIsRecorded(candidate.licence);
  const usable = relevance >= BROLL_RELEVANCE_FLOOR || (verb.matched && matched.length >= 1);
  return {
    candidateId,
    relevance,
    matchedNouns: matched,
    lineNouns: nouns,
    verbMatched: verb.matched,
    verdict: !usable ? 'below_floor' : licenceKnown ? 'usable' : 'licence_unknown',
    evidence:
      `Noun coverage ${matched.length}/${nouns.length} (${matched.join(', ') || 'none'}); ` +
      `${verb.evidence} ` +
      (licenceKnown
        ? `Licence recorded verbatim: "${candidate.licence}".`
        : 'Licence unknown/unrecorded — clearance or restrictive prose is not a recorded licence; relevance does not clear rights, human approval is the control and agency export blocks.'),
  };
}

// ---------------------------------------------------------------------------
// Cut-on-word timing from TTS/STT word marks
// ---------------------------------------------------------------------------

export interface BeatCutTiming {
  beatIndex: number;
  startSec: number;
  endSec: number;
  /** Cut into this beat lands on its first spoken word. */
  cutInSec: number;
  source: 'measured_word_marks' | 'estimated_from_words';
  evidence: string;
}

export interface CutTimingPlan {
  beats: BeatCutTiming[];
  /** Share of script tokens aligned to marks; null when no marks. */
  alignmentShare: number | null;
  disclosure: string;
}

const normToken = (t: string): string =>
  t.toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * Map beats to word-mark spans by sequential token alignment. Marks
 * count as measured evidence only when at least half the script
 * tokens align in order; otherwise the whole plan falls back to
 * word-share estimates, labelled estimated — a partial alignment is
 * disclosed, never dressed as measured timing.
 */
export function planCutOnWordTiming(
  beats: ScriptBeat[],
  wordMarks?: EarsWordMark[] | unknown,
): CutTimingPlan {
  // Batch 71: beats and word marks bounded at entry (marks sliced
  // before sanitising, so sanitising never walks a huge array).
  const allBeats = Array.isArray(beats) ? beats : [];
  const list = allBeats.slice(0, SCRIPT_TO_VIDEO_MAX_BEATS)
    .map((b) => snapshotBeat(b));
  const beatsTruncated = allBeats.length > SCRIPT_TO_VIDEO_MAX_BEATS;
  const marksTruncated = Array.isArray(wordMarks)
    && wordMarks.length > SCRIPT_TO_VIDEO_MAX_WORD_MARKS;
  const marks = sanitizeEarsWordMarks(
    Array.isArray(wordMarks)
      ? wordMarks.slice(0, SCRIPT_TO_VIDEO_MAX_WORD_MARKS)
      : wordMarks,
  );
  const truncationNote = [
    beatsTruncated
      ? `Beats past the ${SCRIPT_TO_VIDEO_MAX_BEATS}-beat cap were not timed.`
      : '',
    marksTruncated
      ? `Word marks past the ${SCRIPT_TO_VIDEO_MAX_WORD_MARKS}-mark cap were not inspected.`
      : '',
  ].filter(Boolean).join(' ');
  const estimated = estimateBeatTimings(list);
  const fallback = (disclosure: string, alignmentShare: number | null): CutTimingPlan => ({
    beats: estimated.map((t) => ({
      beatIndex: t.beatIndex,
      startSec: t.startSec,
      endSec: t.endSec,
      cutInSec: t.startSec,
      source: 'estimated_from_words' as const,
      evidence: 'Word-share estimate; no aligned word marks — cut timing is a prior, not measured audio.',
    })),
    alignmentShare,
    disclosure: truncationNote ? `${disclosure} ${truncationNote}` : disclosure,
  });

  if (!marks || marks.length === 0) {
    return fallback(
      'Cut timing estimated from word share: no TTS/STT word marks supplied. Supply sanitized marks for cut-on-word timing; estimates are never labelled measured.',
      null,
    );
  }

  const scriptTokens: Array<{ token: string; beatIndex: number }> = [];
  list.forEach((beat, beatIndex) => {
    // Batch 71: oversized spoken lines contribute no tokens (they
    // are withheld upstream), and tokenisation stops at the mark cap.
    const line = typeof beat?.spokenLine === 'string'
      && beat.spokenLine.length <= SCRIPT_TO_VIDEO_MAX_SPOKEN_CHARS
      && !scriptTextBlocked(beat.spokenLine)
      ? beat.spokenLine : '';
    for (const raw of line.split(/\s+/)) {
      if (scriptTokens.length >= SCRIPT_TO_VIDEO_MAX_WORD_MARKS) break;
      const token = normToken(raw);
      if (token) scriptTokens.push({ token, beatIndex });
    }
  });
  if (scriptTokens.length === 0) {
    return fallback('Cut timing estimated: script carries no spoken tokens to align.', 0);
  }

  // Sequential alignment: walk marks and script together, allowing
  // small skips on either side (STT drops/merges words).
  const beatFirstMark = new Map<number, EarsWordMark>();
  const beatLastMark = new Map<number, EarsWordMark>();
  let aligned = 0;
  let mi = 0;
  for (const { token, beatIndex } of scriptTokens) {
    let found = -1;
    for (let look = 0; look < 4 && mi + look < marks.length; look++) {
      if (normToken(marks[mi + look].word) === token) {
        found = mi + look;
        break;
      }
    }
    if (found >= 0) {
      aligned++;
      if (!beatFirstMark.has(beatIndex)) beatFirstMark.set(beatIndex, marks[found]);
      beatLastMark.set(beatIndex, marks[found]);
      mi = found + 1;
    }
  }
  const alignmentShare = Math.round((aligned / scriptTokens.length) * 100) / 100;
  if (alignmentShare < 0.5) {
    return fallback(
      `Cut timing estimated: word marks aligned to only ${Math.round(alignmentShare * 100)}% of script tokens (floor 50%) — marks may belong to a different take; not used as measured evidence.`,
      alignmentShare,
    );
  }

  const beatsOut: BeatCutTiming[] = list.map((beat, beatIndex) => {
    const first = beatFirstMark.get(beatIndex);
    const last = beatLastMark.get(beatIndex);
    const est = estimated[beatIndex];
    if (!first || !last) {
      return {
        beatIndex,
        startSec: est.startSec,
        endSec: est.endSec,
        cutInSec: est.startSec,
        source: 'estimated_from_words' as const,
        evidence: `Beat ${beatIndex + 1} tokens did not align to marks; estimate used for this beat and disclosed.`,
      };
    }
    return {
      beatIndex,
      startSec: first.startSec,
      endSec: last.endSec,
      cutInSec: first.startSec,
      source: 'measured_word_marks' as const,
      evidence: `Cut lands on first spoken word "${first.word}" at ${first.startSec}s (sanitized TTS/STT marks, ${Math.round(alignmentShare * 100)}% script alignment).`,
    };
  });
  return {
    beats: beatsOut,
    alignmentShare,
    disclosure:
      `Cut-on-word timing from sanitized word marks (${Math.round(alignmentShare * 100)}% of script tokens aligned in order). ` +
      'Beats without aligned tokens stay estimated and say so per beat.'
      + (truncationNote ? ` ${truncationNote}` : ''),
  };
}

// ---------------------------------------------------------------------------
// Proof/detail placement at the payoff beat
// ---------------------------------------------------------------------------

export interface ProofPlacement {
  /** Beat that carries proof/detail; null when no payoff beat exists. */
  beatIndex: number | null;
  kind: 'buyer_figure' | 'buyer_detail' | 'honest_placeholder' | 'none';
  /** Verbatim buyer text to show; placeholder instruction when absent. */
  onFrameText: string;
  figures: string[];
  evidence: string;
}

export function placeProofDetail(draft: ScriptDraft): ProofPlacement {
  const { beats, truncated: beatsTruncated } = boundedBeats(draft);
  const truncationNote = beatsTruncated
    ? ` Beats past the ${SCRIPT_TO_VIDEO_MAX_BEATS}-beat cap were not inspected for proof placement.`
    : '';
  let payoffIdx = -1;
  for (let i = beats.length - 1; i >= 0; i--) {
    if (beats[i].role === 'payoff' || beats[i].role === 'proof') {
      payoffIdx = i;
      break;
    }
  }
  if (payoffIdx < 0) {
    return {
      beatIndex: null,
      kind: 'none',
      onFrameText: '',
      figures: [],
      evidence: 'No payoff/proof beat exists to carry proof — add one in the final third before planning visuals.' + truncationNote,
    };
  }
  const buyerDetailRaw = safeRead(draft, 'buyerDetail');
  const rawDetail = typeof buyerDetailRaw === 'string'
    && buyerDetailRaw.length <= SCRIPT_TO_VIDEO_MAX_DETAIL_CHARS
    ? buyerDetailRaw : '';
  const detail = scriptTextBlocked(rawDetail)
    ? '' : stripBracketPlaceholders(rawDetail).trim();
  const figures = parseBuyerFigures(detail).map((f) => f.display);
  if (figures.length > 0) {
    return {
      beatIndex: payoffIdx,
      kind: 'buyer_figure',
      onFrameText: figures.slice(0, 4).join(' · '),
      figures,
      evidence: `Buyer figure(s) ${figures.join(', ')} copied verbatim from buyer detail onto payoff beat ${payoffIdx + 1} (proof card / detail close-up). No figure reformatted or invented.${truncationNote}`,
    };
  }
  if (detail) {
    return {
      beatIndex: payoffIdx,
      kind: 'buyer_detail',
      onFrameText: detail.slice(0, 120),
      figures: [],
      evidence: `Buyer detail (no parseable figure) shown verbatim at payoff beat ${payoffIdx + 1}; detail text only, no number added.${truncationNote}`,
    };
  }
  return {
    beatIndex: payoffIdx,
    kind: 'honest_placeholder',
    onFrameText:
      'NEEDS YOUR DETAIL — add the real figure or detail from your note. No figure was invented for this frame.',
    figures: [],
    evidence: `No buyer detail supplied: payoff beat ${payoffIdx + 1} carries the honest needs-buyer-input placeholder with shot instruction, never a fabricated proof.${truncationNote}`,
  };
}

// ---------------------------------------------------------------------------
// Sound-design beats
// ---------------------------------------------------------------------------

export type SoundBeatKind =
  | 'whoosh'
  | 'riser'
  | 'silence_before_payoff'
  | 'sting_on_payoff'
  | 'duck_under_voice';

export interface SoundDesignBeat {
  beatIndex: number;
  atSec: number;
  kind: SoundBeatKind;
  durationSec: number;
  reason: string;
  /** Plan-only until a licensed SFX/bed is attached; never claimed heard. */
  status: 'plan_only_licence_required';
}

export function planSoundDesignBeats(
  beats: ScriptBeat[],
  timings?: BeatCutTiming[],
): SoundDesignBeat[] {
  const { beats: list } = boundedBeatList(beats);
  const estimated = estimateBeatTimings(list);
  const startOf = (i: number): number => {
    const supplied = Array.isArray(timings)
      ? safeRead(timings[i], 'startSec') : undefined;
    return typeof supplied === 'number' && Number.isFinite(supplied)
      ? supplied : estimated[i]?.startSec ?? 0;
  };
  const out: SoundDesignBeat[] = [];

  list.forEach((beat, i) => {
    if (beat.retentionDevice === 'pattern_interrupt' && i > 0) {
      out.push({
        beatIndex: i,
        atSec: startOf(i),
        kind: 'whoosh',
        durationSec: 0.25,
        reason: 'Whoosh on the pattern-interrupt cut only — whooshing every cut is noise, not design.',
        status: 'plan_only_licence_required',
      });
    }
    if (beat.role === 'escalation' || beat.role === 'conflict') {
      out.push({
        beatIndex: i,
        atSec: startOf(i),
        kind: 'riser',
        durationSec: Math.min(1.5, estimated[i]?.durationSec ?? 1),
        reason: 'Riser under escalation/conflict, resolving into the next beat — tension the picture alone does not carry.',
        status: 'plan_only_licence_required',
      });
    }
  });

  let payoffIdx = -1;
  for (let i = list.length - 1; i >= 0; i--) {
    if (list[i].role === 'payoff' || list[i].role === 'proof') {
      payoffIdx = i;
      break;
    }
  }
  if (payoffIdx > 0) {
    out.push({
      beatIndex: payoffIdx,
      atSec: Math.max(0, Math.round((startOf(payoffIdx) - 0.4) * 100) / 100),
      kind: 'silence_before_payoff',
      durationSec: 0.4,
      reason: 'Silence (bed ducked out) for 0.4s before the payoff line — the gap makes the landing audible.',
      status: 'plan_only_licence_required',
    });
    out.push({
      beatIndex: payoffIdx,
      atSec: startOf(payoffIdx),
      kind: 'sting_on_payoff',
      durationSec: 0.5,
      reason: 'Short sting on the payoff/proof reveal, under the voice, never over the figure being read.',
      status: 'plan_only_licence_required',
    });
  }
  if (list.length > 0) {
    out.push({
      beatIndex: 0,
      atSec: 0,
      kind: 'duck_under_voice',
      durationSec: estimated[estimated.length - 1]?.endSec ?? 0,
      reason: 'Music bed ducked under voice for the whole reel (existing ducking audit owns the gain read); never cold-start at full volume on a hook-led format.',
      status: 'plan_only_licence_required',
    });
  }
  return out.sort((a, b) => a.atSec - b.atSec);
}

// ---------------------------------------------------------------------------
// Scene-per-beat plan + script-visual coherence gate
// ---------------------------------------------------------------------------

export type VisualJob =
  | 'show_stake'
  | 'show_situation'
  | 'show_desire'
  | 'show_obstacle'
  | 'show_escalation'
  | 'show_change'
  | 'show_proof'
  | 'show_payoff'
  | 'show_next_step';

const ROLE_JOB: Record<ScriptBeatRole, { job: VisualJob; instruction: string; ladder: string[] }> = {
  hook: {
    job: 'show_stake',
    instruction: 'Frame one shows the stake/premise already moving; title at t=0. A presenter explaining is not the stake.',
    ladder: ['creator_original', 'premise_clip', 'proof_card', 'honest_text'],
  },
  situation: {
    job: 'show_situation',
    instruction: 'Show the named place/object as it is, concrete noun in frame.',
    ladder: ['creator_original', 'premise_clip', 'stock_relevant', 'honest_text'],
  },
  desire: {
    job: 'show_desire',
    instruction: 'Show the wanted end state or its object, not a mood board.',
    ladder: ['creator_original', 'premise_clip', 'stock_relevant', 'honest_text'],
  },
  conflict: {
    job: 'show_obstacle',
    instruction: 'Show the obstacle/cost itself (queue, bill, empty seats, failed form), not a reaction to it.',
    ladder: ['creator_original', 'premise_clip', 'proof_card', 'honest_text'],
  },
  escalation: {
    job: 'show_escalation',
    instruction: 'Scale change or closer detail than the previous beat; same shot tighter is not escalation.',
    ladder: ['creator_original', 'premise_clip', 'stock_relevant', 'honest_text'],
  },
  change: {
    job: 'show_change',
    instruction: 'Show the decision/action happening — hands doing the new thing.',
    ladder: ['creator_original', 'premise_clip', 'stock_relevant', 'honest_text'],
  },
  proof: {
    job: 'show_proof',
    instruction: 'Buyer detail/figure verbatim, readable, held long enough to read (proof card or detail close-up).',
    ladder: ['proof_card', 'creator_original', 'honest_text'],
  },
  payoff: {
    job: 'show_payoff',
    instruction: 'Result/detail lands here: proof visible while the payoff line is spoken, silence just before, sting on it.',
    ladder: ['proof_card', 'creator_original', 'premise_clip', 'honest_text'],
  },
  cta: {
    job: 'show_next_step',
    instruction: 'Show the exact next step object (save icon context, profile, checklist) — one ask only.',
    ladder: ['honest_text', 'creator_original'],
  },
};

export interface ScenePlan {
  beatIndex: number;
  role: ScriptBeatRole;
  visualJob: VisualJob;
  /** Shot spec for this beat. A spec, never claimed footage. */
  shotInstruction: string;
  sourceLadder: string[];
  spokenLine: string;
  visualVerb: VisualVerbRead;
  caption: {
    text: string | null;
    grammarType: CaptionContentType;
    grammarDisclosure: string;
    source: 'supplied' | 'derived_from_speech' | 'title_only' | 'none';
    blocking: string[];
    warnings: string[];
  };
  timing: BeatCutTiming;
  broll: BrollRelevance[];
  proof: ProofPlacement | null;
  licenceNote: string;
}

export interface ScriptToVideoPlan {
  scenes: ScenePlan[];
  soundBeats: SoundDesignBeat[];
  proofPlacement: ProofPlacement;
  cutTiming: CutTimingPlan;
  disclosure: string;
  approvalRequired: true;
  autoPublish: false;
}

export function planScriptToVideo(input: {
  draft: ScriptDraft;
  captionSignals?: CaptionGrammarSignals;
  wordMarks?: EarsWordMark[] | unknown;
  /** B-roll candidates per beat index, when sourcing already ran. */
  brollByBeat?: Record<number, BrollCandidate[]>;
}): ScriptToVideoPlan {
  // Batch 110: snapshot input/draft getter-safely, once.
  const draftRaw = safeRead(input, 'draft');
  const captionSignalsRaw = safeRead(input, 'captionSignals');
  const wordMarksRaw = safeRead(input, 'wordMarks');
  const brollByBeatRaw = safeRead(input, 'brollByBeat');
  const draft = (isRec(draftRaw) ? {
    niche: safeRead(draftRaw, 'niche'),
    topic: safeRead(draftRaw, 'topic'),
    buyerDetail: safeRead(draftRaw, 'buyerDetail'),
    structure: safeRead(draftRaw, 'structure'),
    pointCount: safeRead(draftRaw, 'pointCount'),
    beats: safeRead(draftRaw, 'beats'),
  } : {}) as ScriptDraft;
  // Batch 71/110: beats sliced/snapshotted at entry; oversized
  // or screened beat text withheld like unsafe text instead of
  // expanding caption/coherence work or leaking verbatim.
  const { beats: rawBeats, truncated: beatsTruncated } = boundedBeats(draft);
  const beats = rawBeats
    .map((b) => ({
      ...b,
      id: typeof b.id === 'string' && !scriptTextBlocked(b.id)
        ? b.id : undefined,
      spokenLine: typeof b.spokenLine === 'string'
        && b.spokenLine.length <= SCRIPT_TO_VIDEO_MAX_SPOKEN_CHARS
        && !scriptTextBlocked(b.spokenLine)
        ? b.spokenLine : '',
      captionText: typeof b.captionText === 'string'
        && b.captionText.length <= SCRIPT_TO_VIDEO_MAX_CAPTION_CHARS
        && !scriptTextBlocked(b.captionText)
        ? b.captionText : undefined,
      titleText: typeof b.titleText === 'string'
        && b.titleText.length <= SCRIPT_TO_VIDEO_MAX_CAPTION_CHARS
        && !scriptTextBlocked(b.titleText)
        ? b.titleText : undefined,
      visualDescription: typeof b.visualDescription === 'string'
        && b.visualDescription.length <= SCRIPT_TO_VIDEO_MAX_VISUAL_CHARS
        && !scriptTextBlocked(b.visualDescription) ? b.visualDescription : '',
      proofDetail: typeof b.proofDetail === 'string'
        && b.proofDetail.length <= SCRIPT_TO_VIDEO_MAX_CAPTION_CHARS
        && !scriptTextBlocked(b.proofDetail) ? b.proofDetail : undefined,
    })) as ScriptBeat[];
  const boundedSignalText = (v: unknown): string | undefined =>
    typeof v === 'string' && v.length <= 200 && !scriptTextBlocked(v) ? v : undefined;
  const captionSignals = captionSignalsRaw
    && typeof captionSignalsRaw === 'object'
    ? {
        niche: boundedSignalText(safeRead(captionSignalsRaw, 'niche')),
        format: boundedSignalText(safeRead(captionSignalsRaw, 'format')),
        goal: boundedSignalText(safeRead(captionSignalsRaw, 'goal')),
        topic: boundedSignalText(safeRead(captionSignalsRaw, 'topic')),
        isRapidList: safeRead(captionSignalsRaw, 'isRapidList') === true,
        hasVoiceover: safeRead(captionSignalsRaw, 'hasVoiceover') === true,
      }
    : undefined;
  const selection = selectCaptionGrammarWithProvenance(
    captionSignals ?? {
      niche: boundedSignalText(draft?.niche),
      topic: boundedSignalText(draft?.topic),
      isRapidList: draft?.structure === 'rapid_list',
      hasVoiceover: beats.some((b) => b.spokenLine.trim()),
    },
  );
  const grammar = selection.grammar;
  const cutTiming = planCutOnWordTiming(beats, wordMarksRaw);
  const proofPlacement = placeProofDetail(draft);

  const scenes: ScenePlan[] = beats.map((beat, beatIndex) => {
    const roleSpec = ROLE_JOB[beat.role] ?? ROLE_JOB.situation;
    const verb = extractVisualVerb(beat.spokenLine);
    const suppliedCaption = (beat.captionText ?? '').trim();
    const beatDuration = cutTiming.beats[beatIndex]
      ? cutTiming.beats[beatIndex].endSec - cutTiming.beats[beatIndex].startSec
      : undefined;
    const gateFor = (caption: string) =>
      auditCaptionGate({
        caption,
        voiceoverLine: beat.spokenLine,
        visualDescription: beat.visualDescription,
        durationSec: beatDuration,
        grammar,
      });
    // A hook caption that merely repeats the title is a noun label
    // under speech grammars; the title carries the stake, the caption
    // must carry the spoken line. Derive instead, disclosed.
    const captionIsTitleRepeat =
      beat.role === 'hook' &&
      suppliedCaption &&
      suppliedCaption === (beat.titleText ?? '').trim();
    let captionText: string | null = captionIsTitleRepeat ? null : suppliedCaption || null;
    let captionSource: ScenePlan['caption']['source'] = captionText
      ? 'supplied'
      : grammar.source === 'title_only'
        ? 'title_only'
        : 'none';
    let gate = captionText ? gateFor(captionText) : null;
    const planWarnings: string[] = [];
    if (captionIsTitleRepeat) {
      planWarnings.push(
        'supplied hook caption repeats the title (noun label under this grammar); caption derived from the spoken line instead, title keeps the stake',
      );
    }
    if (!captionText || (gate && gate.blocking.length > 0)) {
      const derived = deriveCaptionFromSpeech(beat.spokenLine, grammar);
      if (derived) {
        const derivedGate = gateFor(derived.caption);
        if (!gate || derivedGate.blocking.length < gate.blocking.length) {
          if (captionText && gate && gate.blocking.length > 0) {
            planWarnings.push(
              `supplied caption blocks (${gate.blocking.join('; ')}); plan caption derived from speech — apply it or rewrite, the supplied caption does not ship`,
            );
          }
          captionText = derived.caption;
          captionSource = 'derived_from_speech';
          gate = derivedGate;
        }
      }
    }
    // Batch 71: candidates per beat capped at entry — only the
    // first capped slice is assessed, however many were supplied.
    const candidatesRaw = brollByBeatRaw
      && typeof brollByBeatRaw === 'object'
      ? safeRead(brollByBeatRaw, String(beatIndex)) : undefined;
    const candidates = (Array.isArray(candidatesRaw)
      ? candidatesRaw : [])
      .slice(0, SCRIPT_TO_VIDEO_MAX_BROLL_CANDIDATES_PER_BEAT);
    return {
      beatIndex,
      role: beat.role,
      visualJob: roleSpec.job,
      shotInstruction:
        `${roleSpec.instruction}` +
        (verb.shownAction
          ? ` Spoken verb "${verb.verb}" must be shown: ${verb.shownAction}.`
          : ' Line carries no action verb; show its concrete noun or use honest text.'),
      sourceLadder: roleSpec.ladder,
      spokenLine: beat.spokenLine,
      visualVerb: verb,
      caption: {
        text: captionText,
        grammarType: grammar.type,
        grammarDisclosure: selection.disclosure,
        source: captionSource,
        blocking: gate?.blocking ?? (captionText ? [] : ['no caption derived or supplied for this beat']),
        warnings: [...planWarnings, ...(gate?.warnings ?? [])],
      },
      timing: cutTiming.beats[beatIndex],
      broll: candidates.map((c) => assessBrollRelevance(beat.spokenLine, c)),
      proof: proofPlacement.beatIndex === beatIndex ? proofPlacement : null,
      licenceNote:
        'Shot spec only — no footage claimed, no licence implied. Sourced clips keep their verbatim licence status; unknown blocks agency export and needs human approval.',
    };
  });

  return {
    scenes,
    soundBeats: planSoundDesignBeats(beats, cutTiming.beats),
    proofPlacement,
    cutTiming,
    disclosure:
      `Script->video plan: ${scenes.length} scene(s), one visual job per beat; caption grammar ${grammar.type} (${selection.matchedRule}); ` +
      `${cutTiming.disclosure} ${proofPlacement.evidence} Sound beats are plan-only until licensed SFX/bed attached. Human approval required, auto-publish OFF.`
      + (beatsTruncated
        ? ` Beats past the ${SCRIPT_TO_VIDEO_MAX_BEATS}-beat cap were not planned — split the draft; truncated beats are unmeasured, not covered.`
        : ''),
    approvalRequired: true,
    autoPublish: false,
  };
}

// ---------------------------------------------------------------------------
// Script-visual coherence audit gate
// ---------------------------------------------------------------------------

export type LineCoverage = 'shown' | 'proved' | 'honest_text' | 'flagged';

export interface LineCoherenceRead {
  beatIndex: number;
  coverage: LineCoverage;
  evidence: string;
}

export interface ScriptVisualCoherence {
  lines: LineCoherenceRead[];
  /** Gate: true only when no line is flagged. Approval still required. */
  passed: boolean;
  blocking: string[];
  disclosure: string;
  approvalRequired: true;
  autoPublish: false;
}

/**
 * Every spoken line must be shown (visual verb + noun match in the
 * supplied visual/B-roll), proved (proof detail on that beat), or
 * honest text (declared text card / honest placeholder). Anything
 * else — unrelated stock, missing visual, caption naming objects,
 * figure on screen that the buyer never supplied — is flagged and
 * blocks. This gate never weakens coherenceLint L1-L6; it is the
 * script-stage read before sourcing/render evidence exists.
 */
export function auditScriptVisualCoherence(input: {
  draft: ScriptDraft;
  plan?: ScriptToVideoPlan;
  /** Supplied visual text per beat (description + tags), when sourced. */
  visualByBeat?: Record<number, string>;
  /** Beats declared as honest text cards. */
  honestTextBeats?: number[];
}): ScriptVisualCoherence {
  // Batch 110: snapshot input/draft getter-safely, once.
  const draftRaw = safeRead(input, 'draft');
  const planRaw = safeRead(input, 'plan');
  const visualByBeatRaw = safeRead(input, 'visualByBeat');
  const honestTextRaw = safeRead(input, 'honestTextBeats');
  const draft = (isRec(draftRaw) ? {
    niche: safeRead(draftRaw, 'niche'),
    topic: safeRead(draftRaw, 'topic'),
    buyerDetail: safeRead(draftRaw, 'buyerDetail'),
    structure: safeRead(draftRaw, 'structure'),
    pointCount: safeRead(draftRaw, 'pointCount'),
    beats: safeRead(draftRaw, 'beats'),
  } : {}) as ScriptDraft;
  // Batch 71: beats bounded at entry; a truncated audit blocks —
  // uninspected beats are unmeasured, never covered by a pass.
  const { beats, truncated: beatsTruncated } = boundedBeats(draft);
  const plan = (planRaw && typeof planRaw === 'object'
    && Array.isArray(safeRead(planRaw, 'scenes'))
    ? planRaw : planScriptToVideo({ draft })) as ScriptToVideoPlan;
  const honestText = new Set(
    (Array.isArray(honestTextRaw) ? honestTextRaw : [])
      .slice(0, SCRIPT_TO_VIDEO_MAX_BEATS * 10)
      .filter((n) => Number.isInteger(n) && n >= 0
        && n < SCRIPT_TO_VIDEO_MAX_BEATS));
  const rawDetail = typeof draft.buyerDetail === 'string'
    && draft.buyerDetail.length <= SCRIPT_TO_VIDEO_MAX_DETAIL_CHARS
    ? draft.buyerDetail : '';
  const detailFigures = new Set(
    scriptTextBlocked(rawDetail) ? []
      : parseBuyerFigures(stripBracketPlaceholders(rawDetail)).map((f) => f.value),
  );

  const lines: LineCoherenceRead[] = beats.map((beat, beatIndex) => {
    const sceneRaw = plan.scenes[beatIndex];
    const scene = sceneRaw && typeof sceneRaw === 'object' ? {
      caption: {
        blocking: safeRead(safeRead(sceneRaw, 'caption'), 'blocking'),
        source: safeRead(safeRead(sceneRaw, 'caption'), 'source'),
      },
      proof: safeRead(sceneRaw, 'proof'),
      broll: safeRead(sceneRaw, 'broll'),
      shotInstruction: safeRead(sceneRaw, 'shotInstruction'),
    } as unknown as ScenePlan : undefined;
    const suppliedVisual = visualByBeatRaw
      && typeof visualByBeatRaw === 'object'
      ? safeRead(visualByBeatRaw, String(beatIndex)) : undefined;
    const rawVisual = suppliedVisual ?? beat.visualDescription ?? '';
    const visualText = typeof rawVisual === 'string'
      && rawVisual.length <= SCRIPT_TO_VIDEO_MAX_VISUAL_CHARS
      && !scriptTextBlocked(rawVisual) ? rawVisual : '';
    const captionBlocking = (Array.isArray(scene?.caption.blocking)
      ? scene.caption.blocking : [])
      .slice(0, SCRIPT_TO_VIDEO_MAX_BROLL_CANDIDATES_PER_BEAT)
      .map((b) => typeof b === 'string' && b.length <= 500
        && !scriptTextBlocked(b) ? b : 'caption blocking withheld');

    if (typeof beat.spokenLine !== 'string' || !beat.spokenLine.trim()
      || beat.spokenLine.length > SCRIPT_TO_VIDEO_MAX_SPOKEN_CHARS
      || scriptTextBlocked(beat.spokenLine)
      || [beat.captionText, beat.titleText, beat.proofDetail]
        .some((t) => typeof t === 'string' && t.trim()
          && (t.length > SCRIPT_TO_VIDEO_MAX_CAPTION_CHARS
            || scriptTextBlocked(t)))) {
      return {
        beatIndex,
        coverage: 'flagged' as const,
        evidence: `Beat ${beatIndex + 1} withheld — spoken/on-screen text missing or carrying sensitive/guarantee/injection text (never echoed here); rewrite it.`,
      };
    }
    // Invented-figure guard: a figure on screen the buyer never gave.
    const onScreen = `${beat.captionText ?? ''} ${beat.titleText ?? ''} ${beat.proofDetail ?? ''}`;
    const screenFigures = parseBuyerFigures(onScreen).map((f) => f.value);
    const invented = screenFigures.filter((v) => !detailFigures.has(v));
    // A promised count (number-led) is form, not a proof figure.
    const countOnly =
      invented.length === 1 && draft?.pointCount === invented[0];
    if (invented.length > 0 && !countOnly) {
      return {
        beatIndex,
        coverage: 'flagged' as const,
        evidence: `Beat ${beatIndex + 1} shows figure(s) ${invented.join(', ')} absent from buyer detail — invented figures block, however relevant the visual.`,
      };
    }
    if (captionBlocking.length > 0 && scene?.caption.source !== 'title_only') {
      return {
        beatIndex,
        coverage: 'flagged' as const,
        evidence: `Beat ${beatIndex + 1} caption gate blocks: ${captionBlocking.join('; ')}`,
      };
    }
    const proofKind = safeRead(scene?.proof, 'kind');
    const proofEvidence = safeRead(scene?.proof, 'evidence');
    if (scene?.proof && proofKind !== 'honest_placeholder') {
      return {
        beatIndex,
        coverage: 'proved' as const,
        evidence: `Beat ${beatIndex + 1} proved: ${typeof proofEvidence === 'string' && proofEvidence.length <= 1000 && !scriptTextBlocked(proofEvidence) ? proofEvidence : 'proof evidence withheld'}`,
      };
    }
    // A planned placeholder is an instruction, not a frame: it covers
    // the line only when actually declared/applied as honest text.
    const placeholderApplied = /needs your detail|needs-buyer-input/i.test(
      `${beat.captionText ?? ''} ${visualText}`,
    );
    if (honestText.has(beatIndex) || placeholderApplied) {
      return {
        beatIndex,
        coverage: 'honest_text' as const,
        evidence: `Beat ${beatIndex + 1} honest text: declared text card / applied needs-buyer-input placeholder carries the line; no footage pretends to show it.`,
      };
    }
    const verbMatch = matchVisualVerb(beat.spokenLine, visualText);
    const nouns = lineNouns(beat.spokenLine);
    const matchedNouns = matchNouns(nouns, [visualText]);
    const brollUsable = (Array.isArray(scene?.broll) ? scene.broll : [])
      .slice(0, SCRIPT_TO_VIDEO_MAX_BROLL_CANDIDATES_PER_BEAT)
      .some((b) => safeRead(b, 'verdict') === 'usable');
    if (visualText.trim() && (verbMatch.matched || matchedNouns.length >= 2 || brollUsable)) {
      return {
        beatIndex,
        coverage: 'shown' as const,
        evidence: `Beat ${beatIndex + 1} shown: ${verbMatch.evidence} Nouns matched: ${matchedNouns.join(', ') || 'none'}${brollUsable ? '; B-roll candidate usable with recorded licence' : ''}.`,
      };
    }
    return {
      beatIndex,
      coverage: 'flagged' as const,
      evidence: visualText.trim()
        ? `Beat ${beatIndex + 1} visual does not show the line: ${verbMatch.evidence} Nouns matched ${matchedNouns.length}/${nouns.length}. Re-source, prove it, or declare honest text.`
        : `Beat ${beatIndex + 1} has no visual, proof, or honest-text declaration — a line with nothing showing it. Shot spec: ${typeof scene?.shotInstruction === 'string' && scene.shotInstruction.length <= 1000 && !scriptTextBlocked(scene.shotInstruction) ? scene.shotInstruction : 'none'}`,
    };
  });

  const blocking = lines
    .filter((l) => l.coverage === 'flagged')
    .map((l) => l.evidence);
  if (beatsTruncated) {
    blocking.push(
      `Draft beats past the ${SCRIPT_TO_VIDEO_MAX_BEATS}-beat cap were not audited — unmeasured beats block a coherence pass; split the draft.`,
    );
  }
  return {
    lines,
    passed: blocking.length === 0 && lines.length > 0,
    blocking,
    disclosure:
      `Script-visual coherence: ${lines.filter((l) => l.coverage !== 'flagged').length}/${lines.length} lines shown/proved/honest-text; ` +
      `${blocking.length} flagged and blocking. Passing this gate is not approval — human approval remains the gate, auto-publish OFF.`
      + (beatsTruncated
        ? ` Beats past the ${SCRIPT_TO_VIDEO_MAX_BEATS}-beat cap are unmeasured and blocking.`
        : ''),
    approvalRequired: true,
    autoPublish: false,
  };
}

export const SCRIPT_TO_VIDEO_QUOTA_DESIGN = {
  dryCalls: 0,
  planning:
    'Scene/caption/cut/sound planning is deterministic (0 calls). Caption grammar and noun matching reuse existing modules.',
  visionVerify:
    'Optional eyes verification of sourced visuals stays on the existing vision lane (reserve-before-attempt, denial disclosed); this plan never spends it implicitly.',
  sourcing:
    'B-roll relevance is scored dry from tags/descriptions already returned by sourcing; no extra search calls are made here.',
} as const;

export function scriptToVideoPromptBlock(): string {
  return [
    'SCRIPT -> VIDEO — EVERY LINE SHOWN, PROVED, OR HONEST TEXT:',
    '- One visual job per beat: hook shows stake, conflict shows obstacle, change shows the action, payoff shows proof/result. A presenter explaining is none of these.',
    '- Show the spoken verb: if the line says kept/paid/lost/waited, the frame shows holding/paying/losing/waiting. Unrelated stock is flagged, not shipped.',
    '- Captions come from the spoken line under the selected caption grammar, never from objects in the picture.',
    '- Cuts land on the first spoken word of the next beat when word marks exist; estimated timing is labelled estimated.',
    '- Proof/detail sits at the payoff beat, buyer figures verbatim. No detail = honest needs-buyer-input frame, never an invented proof.',
    '- Sound: whoosh only on pattern interrupts, riser under escalation, silence before payoff, sting on payoff, bed ducked under voice. Plan-only until licensed audio attaches.',
  ].join('\n');
}
