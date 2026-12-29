/**
 * Batch 21F — per-sentence stock semantic match (Pictory-style, dry).
 *
 * Ranks supplied stock/asset candidate metadata against one sentence.
 * No network, no provider call, no embedding generation: vectors are
 * used only when the caller supplies them for BOTH sides, otherwise
 * the score renormalises over keyword/noun coverage and says so.
 *
 * Ladder enforcement (non-negotiable): creator > premise > proof >
 * stock > text. A lower rung NEVER beats a higher rung that clears
 * its floor, however high it scores — relevance does not outrank
 * originality. Below the relevance floor there is NO stock pick; the
 * result falls to the text rung with the reason disclosed, rather
 * than dressing a sentence in irrelevant footage.
 *
 * Licence honesty: licence is recorded per pick from the candidate
 * metadata verbatim; unknown / NC / ND labels are ineligible for
 * commercial (agency) use via licenceRules and are never upgraded.
 * A pick's commercialAllowed is derived, never asserted by the caller.
 *
 * Batch 30 owner fix (batch29 defect 2): identity/evidence corruption
 * fails closed at source — duplicate candidate ids are ALL ineligible
 * (the pick is resolved from the scored candidate object itself,
 * never an id map that keeps the last duplicate, so title/source/
 * licence cannot come from different assets); non-finite/zero
 * embeddings make cosine null and the candidate ineligible (never
 * NaN relevance); stockFloor outside 0..1 or an unknown mode blocks
 * every pick; a stopword-only "concrete noun" never matches
 * vacuously (it counts missing and blocks the match); empty
 * id/title/source, unknown rung and non-string tags are ineligible.
 */
import { commercialAllowedForLicence, isLicenceUnknown, licenceUsableForMode } from './licenceRules';
import { hasUnsafeClaimText } from './proofCard';
import { ownerDigitPhoneHit } from './ownerTextFold';

export const STOCK_MATCH_VERSION = 'stock-semantic-match-v1-2026-12-14-batch21';

export type VisualRung = 'creator' | 'premise' | 'proof' | 'stock' | 'text';

/** Ladder order, best first. Lower index wins when its floor clears. */
export const LADDER_ORDER: VisualRung[] =
  Object.freeze(['creator', 'premise', 'proof', 'stock', 'text']) as VisualRung[];

/** Default relevance floor for stock (0..1). Below = no stock. */
export const STOCK_RELEVANCE_FLOOR = 0.45;
/** Floors for higher rungs: creator/premise/proof need only be on-topic at all. */
export const RUNG_FLOORS: Record<Exclude<VisualRung, 'text'>, number> = Object.freeze({
  creator: 0.25,
  premise: 0.3,
  proof: 0.3,
  stock: STOCK_RELEVANCE_FLOOR,
});

/** Disclosed scoring weights. Without vectors, embedding weight is
 * redistributed proportionally and `embeddingUsed` is false. */
export const STOCK_WEIGHTS = Object.freeze(
  { embedding: 0.5, nounCoverage: 0.35, keyword: 0.15 }) as
  Readonly<{ embedding: number; nounCoverage: number; keyword: number }>;
/** Foreign-concept penalty: per foreign tag, capped. */
export const FOREIGN_TAG_PENALTY = 0.06;
export const FOREIGN_PENALTY_CAP = 0.3;

export interface SentenceNeed {
  sentence: string;
  /** Concrete nouns the visual must show (caller-supplied). */
  concreteNouns?: string[];
  /** Caller-supplied embedding; never generated here. */
  embedding?: number[];
}

export interface VisualCandidate {
  id: string;
  title: string;
  rung: Exclude<VisualRung, 'text'>;
  tags: string[];
  description?: string;
  /** Verbatim licence label from the source; absent = licence unknown. */
  licence?: string;
  source: string;
  embedding?: number[];
}

export interface CandidateScore {
  candidateId: string;
  rung: Exclude<VisualRung, 'text'>;
  /** 0..1 after foreign-concept penalty. */
  relevance: number;
  embeddingCosine: number | null;
  embeddingUsed: boolean;
  nounCoverage: number;
  matchedNouns: string[];
  missingNouns: string[];
  keywordOverlap: number;
  foreignTags: string[];
  foreignPenalty: number;
  licence: string;
  commercialAllowed: boolean;
  eligible: boolean;
  ineligibleReason?: string;
  clearsFloor: boolean;
  /** Batch 45: sentence script the tokeniser only partly reads
   * (Indic) — relevance disclosed as limited, not silent. */
  unmeasured?: boolean;
}

export interface StockMatchResult {
  version: string;
  sentence: string;
  /** Winning rung. 'text' means no visual cleared its floor. */
  rung: VisualRung;
  pick: { candidateId: string; title: string; licence: string; commercialAllowed: boolean; source: string } | null;
  ranked: CandidateScore[];
  /** One line per rung: what happened there and why. */
  ladderTrace: string[];
  fallbackReason?: string;
  notes: string[];
}

const STOPWORDS = new Set(
  'the a an and or but if then so to of in on at for with is are was were be been it its this that these those i you he she we they my your our their me him her us them as by from not no do does did have has had will would can could should just very really'.split(' '),
);
const GENERIC_TAGS = new Set(['video', 'hd', '4k', 'footage', 'clip', 'stock', 'background', 'slow', 'motion', 'closeup', 'close', 'up', 'shot', 'scene']);

/* Batch 45 (batch44 hunt item 5) source guards: stockFloor must be
 * >0; credential/sensitive/invisible source, title, description,
 * tags or licence make a candidate ineligible and are never echoed
 * in a pick; duplicate ids normalise case/padding; embedding
 * dimension mismatch is ineligible (never renormalised to keyword
 * relevance); Indic sentences/nouns tokenise (Unicode) and disclose
 * limited measurement instead of tokenising to nothing; candidates,
 * embeddings, tags and field lengths are bounded. */
const INVISIBLE_STOCK = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb]/u;
// Batch 73 owner fix 4: fold digit scripts and dotted separators
// in the sensitive screen — a Devanagari-phone title was picked
// and a dotted phone returned as candidate id. Guarantee/clearance
// prose is corrupt in match fields and withheld from licence
// reasons (licence verbatim, never cleared; CC0-style labels are
// licenceRules' call, not this screen's).
const DIGIT_BASES = [0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66, 0xae6,
  0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xde6, 0xe50, 0xed0, 0xf20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90,
  0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0,
  0xa9f0, 0xaa50, 0xabf0, 0xff10, 0x104a0, 0x11066, 0x110f0, 0x11136,
  0x111d0, 0x112f0, 0x11450, 0x114d0, 0x11650, 0x116c0, 0x11730,
  0x118e0, 0x11950, 0x11c50, 0x11d50, 0x11da0, 0x11f50, 0x16a60,
  0x16ac0, 0x16b50, 0x1e140, 0x1e2f0];
const foldDigits = (t: string): string =>
  t.normalize('NFKC').replace(/./gu, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    for (const base of DIGIT_BASES) {
      if (cp >= base && cp <= base + 9) return String(cp - base);
    }
    return ch;
  });
const GUARANTEE_OR_CLEARANCE =
  /\bguarantee[ds]?\b|guar[a4]nteed|\b(all rights cleared|rights[- ]clear(ed)?|clearance( granted)?|cleared for (commercial|use)|fully cleared|licen[cs]e cleared)\b/i;
const stockSensitiveHit = (text: string): boolean => {
  const folded = foldDigits(text);
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
  || (folded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
    .some((run) => run.replace(/\D/g, '').length >= 9)
  || /\b(otp|cvv|password|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text);
};
const CREDENTIAL_URL = /^[a-z][a-z0-9+.-]*:\/\/[^/\s@]+@/i;
const INDIC_SCRIPT = /[\u0900-\u097f\u0b00-\u0b7f\u0980-\u09ff]/;
// Batch 105 owner fix (batch104 hunt #2): secret/token label+code
// incl. squashed/leet forms (secret_hunter2, s3cret,
// tokenabc123), spelled phone, guaranteeing, leet clearance
// (cl34red) and disregard/forget/override injection rode
// candidate id/title/source/description/tags and sentence/noun
// to a stock pick verbatim with commercialAllowed true, and the
// licence field echoed them (incl. digit-script phone) verbatim
// in ranked licence. Belt the proofCard owner fold
// (hasUnsafeClaimText) plus ownerDigitPhoneHit for every digit
// script on top of the local screen (defence in depth). Bare
// noun prose ("secret ingredient", "queue token counter",
// "cleared the desk") still passes; screened candidates are
// ineligible, never echoed, never commercialAllowed true, and
// a screened licence withholds as licence unknown.
const cleanField = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max
  && !INVISIBLE_STOCK.test(v) && !stockSensitiveHit(v)
  && !GUARANTEE_OR_CLEARANCE.test(v)
  && !hasUnsafeClaimText(v) && !ownerDigitPhoneHit(v);

function tokens(text: string): string[] {
  if (typeof text !== 'string') return [];
  return (text.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? []).filter((w) =>
    /^[a-z0-9]+$/.test(w) ? w.length > 2 && !STOPWORDS.has(w) : w.length >= 2);
}

function stem(word: string): string {
  return /^[a-z]+$/.test(word) ? word.replace(/(ing|edly|ed|es|s)$/, '') : word;
}

export function cosineSimilarity(a: number[], b: number[]): number | null {
  try {
    return cosineSimilarityInner(a, b);
  } catch {
    return null;
  }
}
function cosineSimilarityInner(a: number[], b: number[]): number | null {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length === 0 || a.length > 2048 || a.length !== b.length) return null;
  if (!a.every((x) => typeof x === 'number' && Number.isFinite(x)) ||
      !b.every((x) => typeof x === 'number' && Number.isFinite(x))) return null;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (na === 0 || nb === 0 || !Number.isFinite(dot)) return null;
  const cos = dot / (Math.sqrt(na) * Math.sqrt(nb));
  return Number.isFinite(cos) ? cos : null;
}

export function scoreCandidate(
  need: SentenceNeed,
  candidate: VisualCandidate,
  mode: 'personal' | 'agency' = 'agency',
): CandidateScore {
  // Batch 73: getter candidate/need fails closed, never throws.
  try {
    return scoreCandidateInner(need, candidate, mode);
  } catch {
    return {
      candidateId: '[redacted candidate id]',
      rung: 'stock',
      relevance: 0,
      embeddingCosine: null,
      embeddingUsed: false,
      nounCoverage: 0,
      matchedNouns: [],
      missingNouns: [],
      keywordOverlap: 0,
      foreignTags: [],
      foreignPenalty: 0,
      licence: 'licence unknown',
      commercialAllowed: false,
      eligible: false,
      ineligibleReason:
        'corrupt candidate/need record: unreadable (getter) input — ineligible, no pick may be approved from it',
      clearsFloor: false,
    };
  }
}
function scoreCandidateInner(
  need: SentenceNeed,
  candidate: VisualCandidate,
  mode: 'personal' | 'agency' = 'agency',
): CandidateScore {
  const corrupt: string[] = [];
  if (mode !== 'personal' && mode !== 'agency') corrupt.push('mode is not personal/agency — licence eligibility undecidable');
  if (!cleanField(need?.sentence, 500)) corrupt.push('sentence is empty/corrupt/invisible/sensitive/oversize — nothing to match against, never echoed');
  if (!cleanField(candidate?.id, 160)) corrupt.push('candidate id is missing/corrupt/invisible/sensitive/oversize — licence record untraceable');
  if (!cleanField(candidate?.title, 300)) corrupt.push('candidate title is missing/corrupt/invisible/sensitive/oversize');
  if (!cleanField(candidate?.source, 500)) corrupt.push('candidate source is missing/corrupt/invisible/sensitive/oversize — provenance unrecorded');
  else if (CREDENTIAL_URL.test(candidate.source.trim())) {
    corrupt.push('candidate source is a credential URL — provenance refused, credentials never echoed in a pick');
  }
  if (candidate?.description !== undefined && candidate.description !== null
    && !cleanField(candidate.description, 500)) {
    corrupt.push('candidate description is corrupt/invisible/sensitive/oversize');
  }
  const licenceScreened = candidate?.licence !== undefined
    && candidate.licence !== null
    && (typeof candidate.licence !== 'string' || candidate.licence.length > 200
      || INVISIBLE_STOCK.test(candidate.licence)
      || stockSensitiveHit(candidate.licence)
      || hasUnsafeClaimText(candidate.licence)
      || ownerDigitPhoneHit(candidate.licence));
  if (licenceScreened) {
    corrupt.push('candidate licence label is corrupt/invisible/sensitive/over 200 chars — rights unmeasured, never truncated into clearance');
  }
  if (!(['creator', 'premise', 'proof', 'stock'] as string[]).includes(candidate?.rung)) {
    corrupt.push('rung is not creator/premise/proof/stock — ladder position undecidable');
  }
  const tagsOk = Array.isArray(candidate?.tags) && candidate.tags.length <= 50
    && candidate.tags.every((t) => cleanField(t, 80));
  if (!tagsOk) corrupt.push('candidate tags are not a bounded clean string array (<=50 tags, <=80 chars, no invisible/sensitive)');
  const embeddingCorrupt = (label: string, v: number[] | undefined): boolean => {
    if (v === undefined) return false;
    if (!Array.isArray(v) || v.length === 0 || v.length > 2048 || !v.every((x) => typeof x === 'number' && Number.isFinite(x)) || v.every((x) => x === 0)) {
      corrupt.push(`${label} embedding is empty/non-finite/all-zero/oversize — cosine is undefined, not relevance`);
      return true;
    }
    return false;
  };
  const needEmbedBad = embeddingCorrupt('sentence', need?.embedding);
  const candEmbedBad = embeddingCorrupt('candidate', candidate?.embedding);
  if (!needEmbedBad && !candEmbedBad && need?.embedding !== undefined
    && candidate?.embedding !== undefined
    && need.embedding.length !== candidate.embedding.length) {
    corrupt.push('embedding dimension mismatch — candidate ineligible, never renormalised to keyword relevance');
  }
  if (need?.concreteNouns !== undefined
    && (!Array.isArray(need.concreteNouns) || need.concreteNouns.length > 20
      || need.concreteNouns.some((n) => !cleanField(n, 80)))) {
    corrupt.push('concreteNouns are corrupt/invisible/sensitive/oversize — noun coverage unmeasured');
  }
  const sentenceTokens = new Set(tokens(cleanField(need?.sentence, 500) ? need.sentence : '').map(stem));
  const safeTags = tagsOk ? candidate.tags : [];
  const candidateText = [
    cleanField(candidate?.title, 300) ? candidate.title : '',
    cleanField(candidate?.description, 500) ? candidate.description : '',
    ...safeTags,
  ].join(' ');
  const candidateTokens = new Set(tokens(candidateText).map(stem));

  const nouns = [...new Set((Array.isArray(need?.concreteNouns) ? need.concreteNouns : [])
    .filter((n): n is string => cleanField(n, 80))
    .map((n) => n.toLowerCase().trim()).filter(Boolean))];
  // A noun with no content token ("the") must never match vacuously
  // via every() over zero tokens; it counts as missing.
  const matchedNouns = nouns.filter((n) => {
    const ts = tokens(n);
    return ts.length > 0 && ts.every((t) => candidateTokens.has(stem(t)));
  });
  const missingNouns = nouns.filter((n) => !matchedNouns.includes(n));
  const nounCoverage = nouns.length ? matchedNouns.length / nouns.length : 0;

  const overlap = [...sentenceTokens].filter((t) => candidateTokens.has(t)).length;
  const keywordOverlap = sentenceTokens.size ? overlap / sentenceTokens.size : 0;

  const cosine =
    need?.embedding && candidate?.embedding ? cosineSimilarity(need.embedding, candidate.embedding) : null;
  const embeddingUsed = cosine !== null;
  // Cosine -1..1 -> 0..1 relevance component.
  const embeddingComponent = embeddingUsed ? (cosine + 1) / 2 : 0;

  let relevance: number;
  if (embeddingUsed) {
    relevance =
      STOCK_WEIGHTS.embedding * embeddingComponent +
      STOCK_WEIGHTS.nounCoverage * nounCoverage +
      STOCK_WEIGHTS.keyword * keywordOverlap;
  } else if (nouns.length) {
    const denom = STOCK_WEIGHTS.nounCoverage + STOCK_WEIGHTS.keyword;
    relevance = (STOCK_WEIGHTS.nounCoverage * nounCoverage + STOCK_WEIGHTS.keyword * keywordOverlap) / denom;
  } else {
    relevance = keywordOverlap;
  }

  // Foreign concepts: candidate tags sharing no token with the sentence
  // or its nouns. Generic production tags don't count.
  const nounTokens = new Set(nouns.flatMap((n) => tokens(n).map(stem)));
  const foreignTags = safeTags.filter((tag) => {
    const tagTokens = tokens(tag).filter((t) => !GENERIC_TAGS.has(t));
    if (tagTokens.length === 0) return false;
    return tagTokens.every((t) => !sentenceTokens.has(stem(t)) && !nounTokens.has(stem(t)));
  });
  const foreignPenalty = Math.min(FOREIGN_PENALTY_CAP, FOREIGN_TAG_PENALTY * foreignTags.length);
  relevance = Math.max(0, Math.min(1, relevance - foreignPenalty));

  // Batch 73: guarantee/clearance licence prose is withheld from
  // ranked reasons/trace/pick — never echoed as a rights fact.
  // Batch 105: a screened licence (incl. digit-script phone)
  // withholds as licence unknown — never echoed in ranked,
  // trace, reasons or pick, and corrupt[] above keeps
  // commercialAllowed false.
  const licence = licenceScreened
    ? (typeof candidate?.licence === 'string'
        && GUARANTEE_OR_CLEARANCE.test(candidate.licence)
        ? 'licence withheld — guarantee/clearance claim, never cleared here'
        : 'licence unknown')
    : isLicenceUnknown(candidate?.licence)
      ? 'licence unknown'
      : candidate.licence!.trim();
  const commercialAllowed = corrupt.length === 0 && commercialAllowedForLicence(candidate?.licence);
  const licenceEligible = corrupt.length === 0 && licenceUsableForMode(candidate?.licence, mode);
  const eligible = licenceEligible;
  const floor = RUNG_FLOORS[candidate?.rung] ?? Number.POSITIVE_INFINITY;

  return {
    candidateId: cleanField(candidate?.id, 160) ? candidate.id : '[redacted candidate id]',
    rung: candidate?.rung as Exclude<VisualRung, 'text'>,
    relevance: Math.round(relevance * 1000) / 1000,
    embeddingCosine: cosine === null ? null : Math.round(cosine * 1000) / 1000,
    embeddingUsed,
    nounCoverage: Math.round(nounCoverage * 1000) / 1000,
    matchedNouns,
    missingNouns,
    keywordOverlap: Math.round(keywordOverlap * 1000) / 1000,
    foreignTags,
    foreignPenalty: Math.round(foreignPenalty * 1000) / 1000,
    licence,
    commercialAllowed,
    eligible,
    ineligibleReason: eligible
      ? undefined
      : corrupt.length
        ? `corrupt candidate/need record: ${corrupt.join('; ')} — ineligible, no pick may be approved from it`
        : `licence "${licence}" not usable for ${mode} use — ineligible regardless of relevance`,
    clearsFloor: eligible && relevance >= floor,
    ...(typeof need?.sentence === 'string' && INDIC_SCRIPT.test(need.sentence)
      ? { unmeasured: true } : {}),
  };
}

/**
 * Match one sentence against candidates, enforcing the ladder:
 * the highest rung with an eligible candidate clearing its floor wins;
 * within a rung, highest relevance wins. No rung clears -> text.
 */
export function matchSentenceVisual(
  need: SentenceNeed,
  candidates: VisualCandidate[],
  options: { mode?: 'personal' | 'agency'; stockFloor?: number } = {},
): StockMatchResult {
  // Batch 73: getter candidate/need/options fails closed to text.
  try {
    return matchSentenceVisualInner(need, candidates, options);
  } catch {
    return {
      version: STOCK_MATCH_VERSION,
      sentence: '[redacted sentence]',
      rung: 'text',
      pick: null,
      ranked: [],
      ladderTrace: [
        'text: fallback — match input corrupt (unreadable), no pick may be approved',
      ],
      fallbackReason:
        'match blocked (corrupt/unreadable input); fell to text rung, no pick may be approved',
      notes: [
        'dry match over supplied metadata only; no provider searched, no embedding generated',
        'blocked: corrupt/unreadable input — no pick may be approved',
      ],
    };
  }
}
function matchSentenceVisualInner(
  need: SentenceNeed,
  candidates: VisualCandidate[],
  options: { mode?: 'personal' | 'agency'; stockFloor?: number } = {},
): StockMatchResult {
  const opts = (typeof options === 'object' && options !== null ? options : {}) as
    { mode?: 'personal' | 'agency'; stockFloor?: number };
  const safeNeed: SentenceNeed = (typeof need === 'object' && need !== null)
    ? need : { sentence: '' };
  const mode = opts.mode ?? 'agency';
  const stockFloor = opts.stockFloor ?? STOCK_RELEVANCE_FLOOR;
  const list = Array.isArray(candidates) ? candidates : [];
  const blockers: string[] = [];
  if (opts !== options) blockers.push('options was not an object');
  if (!Array.isArray(candidates)) blockers.push('candidates is not an array');
  if (list.length > 100) blockers.push(`candidates has ${list.length} entries, over the 100 cap — match bounded, no pick from an unbounded list`);
  if (mode !== 'personal' && mode !== 'agency') blockers.push('mode is not personal/agency');
  if (typeof stockFloor !== 'number' || !Number.isFinite(stockFloor) || stockFloor <= 0 || stockFloor > 1) {
    blockers.push('stockFloor must be in (0,1] — a zero/negative floor picks relevance-0 irrelevant footage, NaN picks nothing silently');
  }
  if (!cleanField(safeNeed.sentence, 500)) {
    blockers.push('sentence is empty/corrupt/invisible/sensitive/oversize — nothing matched, nothing echoed');
  } else if (tokens(safeNeed.sentence).length === 0) {
    blockers.push('sentence has no content token the matcher can read — relevance unmeasured, no pick invented');
  }
  for (const noun of Array.isArray(safeNeed.concreteNouns) ? safeNeed.concreteNouns : []) {
    if (!cleanField(noun, 80) || tokens(noun).length === 0) {
      blockers.push('a concrete noun is corrupt/sensitive or has no content token (stopword/short only) — it would match every candidate vacuously; name the object the visual must show');
    }
  }
  const idKey = (id: unknown) =>
    typeof id === 'string' && id.trim() ? id.trim().toLowerCase() : null;
  const idCounts = new Map<string, number>();
  for (const c of list) {
    const key = idKey(c?.id);
    if (key) idCounts.set(key, (idCounts.get(key) ?? 0) + 1);
  }
  const duplicateIds = [...idCounts.entries()].filter(([, n]) => n > 1).map(([id]) => id);
  // Pair each score with its own candidate object: the pick's
  // title/source/licence always come from the scored asset itself.
  const pairs = (list.length > 100 ? [] : list).map((c) => {
    const s = scoreCandidate(safeNeed, c, mode);
    const key = idKey(c?.id);
    if (key && duplicateIds.includes(key)) {
      s.eligible = false;
      s.commercialAllowed = false;
      s.clearsFloor = false;
      s.ineligibleReason = 'duplicate candidate id (case/padding variant) — identity/licence record ambiguous across assets; all duplicates ineligible';
    }
    if (c?.rung === 'stock') s.clearsFloor = s.eligible && blockers.length === 0 && s.relevance >= stockFloor;
    else if (blockers.length) s.clearsFloor = false;
    return { candidate: c, score: s };
  });
  const rankedPairs = [...pairs].sort(
    (a, b) =>
      LADDER_ORDER.indexOf(a.score.rung) - LADDER_ORDER.indexOf(b.score.rung) ||
      b.score.relevance - a.score.relevance,
  );
  const ranked = rankedPairs.map((p) => p.score);
  const ladderTrace: string[] = [];
  const notes: string[] = [
    'dry match over supplied metadata only; no provider searched, no embedding generated',
    `ladder creator>premise>proof>stock>text; stock relevance floor ${typeof stockFloor === 'number' && Number.isFinite(stockFloor) ? stockFloor : 'invalid'}`,
    ...blockers.map((b) => `blocked: ${b} — no pick may be approved`),
    ...duplicateIds.map(() => 'duplicate candidate id (case/padding variant): all duplicates ineligible, licence records must not mix across assets'),
  ];
  if (!safeNeed.embedding) notes.push('no sentence embedding supplied — scored on noun/keyword coverage, weights renormalised');
  if (typeof safeNeed.sentence === 'string' && INDIC_SCRIPT.test(safeNeed.sentence)) {
    notes.push('sentence is Devanagari/Odia/Bengali script — token overlap only (no stemming/stopword read for this script), relevance disclosed as limited/unmeasured for this line');
  }
  const safeSentence = cleanField(safeNeed.sentence, 500)
    ? safeNeed.sentence : '[redacted sentence]';

  for (const rung of LADDER_ORDER.slice(0, 4) as Exclude<VisualRung, 'text'>[]) {
    const inRungPairs = rankedPairs.filter((p) => p.score.rung === rung);
    const inRung = inRungPairs.map((p) => p.score);
    if (inRung.length === 0) {
      ladderTrace.push(`${rung}: no candidates supplied`);
      continue;
    }
    const winnerPair = inRungPairs.find((p) => p.score.clearsFloor);
    if (winnerPair) {
      const winner = winnerPair.score;
      const cand = winnerPair.candidate;
      ladderTrace.push(
        `${rung}: pick "${cand.title}" relevance ${winner.relevance} (floor ${rung === 'stock' ? (typeof stockFloor === 'number' && Number.isFinite(stockFloor) ? stockFloor : 'invalid') : RUNG_FLOORS[rung]}), licence "${winner.licence}"`,
      );
      for (const lower of LADDER_ORDER.slice(LADDER_ORDER.indexOf(rung) + 1, 4)) {
        ladderTrace.push(`${lower}: not used — higher rung ${rung} cleared its floor (ladder enforcement)`);
      }
      return {
        version: STOCK_MATCH_VERSION,
        sentence: safeSentence,
        rung,
        pick: {
          candidateId: cand.id,
          title: cand.title,
          licence: winner.licence,
          commercialAllowed: winner.commercialAllowed,
          source: cand.source,
        },
        ranked,
        ladderTrace,
        notes,
      };
    }
    const best = inRung[0];
    ladderTrace.push(
      best.eligible
        ? `${rung}: best relevance ${best.relevance} below floor ${rung === 'stock' ? (typeof stockFloor === 'number' && Number.isFinite(stockFloor) ? stockFloor : 'invalid') : RUNG_FLOORS[rung]} — no pick from this rung`
        : `${rung}: candidates ineligible (${best.ineligibleReason})`,
    );
  }

  ladderTrace.push('text: fallback — text/proof card treatment, no irrelevant footage dressed onto the sentence');
  return {
    version: STOCK_MATCH_VERSION,
    sentence: safeSentence,
    rung: 'text',
    pick: null,
    ranked,
    ladderTrace,
    fallbackReason: blockers.length
      ? `match blocked (${blockers.join('; ')}); fell to text rung, no pick may be approved`
      : 'no candidate cleared its rung floor (or none eligible by licence); fell to text rung rather than using below-floor stock',
    notes,
  };
}

/** Batch form: one independent ladder decision per sentence. */
export function matchSentencesVisual(
  needs: SentenceNeed[],
  candidatesPerSentence: VisualCandidate[][],
  options: { mode?: 'personal' | 'agency'; stockFloor?: number } = {},
): StockMatchResult[] {
  try {
    if (!Array.isArray(needs)) return [];
    const perSentence = Array.isArray(candidatesPerSentence) ? candidatesPerSentence : [];
    const results = needs.slice(0, 200).map((need, i) =>
      matchSentenceVisual(need, perSentence[i] ?? [], options));
    // Batch 73: truncation past 200 sentences is disclosed on every
    // result, never silent — the remainder is unmeasured.
    if (needs.length > 200) {
      const note =
        `batch truncated: ${needs.length} sentences supplied, only the first 200 matched — ` +
        'the remainder is unmeasured, disclosed (split the batch to match them)';
      for (const r of results) r.notes.push(note);
    }
    return results;
  } catch {
    return [];
  }
}
