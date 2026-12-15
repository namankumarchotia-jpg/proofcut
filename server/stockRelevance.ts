/**
 * Stock relevance + licence partitioning for scene sourcing
 * (live-test fix, 12 Dec 2026).
 *
 * Defects this fixes:
 * - Relevance was concrete-noun tag overlap with a >0 threshold, so a
 *   double-bass player filled a "cash fingers" scene (matched the
 *   generic noun "fingers") and a tapir filled a "face camera" scene
 *   (matched "face"). One generic noun is not relevance.
 * - CC-BY-NC assets were sourced into a reel and only blocked at
 *   agency export. Candidates are now partitioned by licence at
 *   ranking time (see licenceRules.licenceUsableForMode).
 *
 * Method: deterministic semantic fields. Each concept (money, time,
 * camera, fitness, …) has core members — near-synonyms that can stand
 * in for each other visually (cash ≈ coins ≈ banknotes) — and related
 * members from the same field (finance, budget, calculator). A
 * candidate passes when it shows a specific scene noun exactly, a core
 * synonym of a scene concept, several related field terms, or a
 * combination adding up past the threshold. Generic nouns (face, hand,
 * person…) score low and can never pass a candidate on their own.
 * Below threshold the scene falls through to the next query, then the
 * YouTube rung, then the labelled text card — never irrelevant stock.
 *
 * This is tag/title semantics, not vision verification; it does not
 * claim the picture was seen. The human approval gate remains.
 *
 * Batch 11B (vision lane exhausted): live B10 shipped generic stock
 * on scenes 3–4 because, with vision spent, ANY tag-threshold pass
 * shipped unseen — including related-field-only matches ("finance
 * budget calculator" for a savings scene) that say nothing about
 * what the picture shows. Two floors now exist:
 * - STOCK_RELEVANCE_THRESHOLD (unchanged): tag pass; candidate may
 *   be vision-checked, and vision remains the relevance judge.
 * - The unverified floor (StockRelevance.unverifiedFloor): stricter
 *   evidence required to ship on tags ALONE when vision is spent,
 *   disabled or returns no scores. Exact specific noun, or a core
 *   synonym with corroboration, and no foreign-concept dominance.
 *   Related-field-only / keyword-only / generic-only evidence never
 *   ships unseen; the scene falls through to the next query, the
 *   YouTube rung, then the designed text/proof-card fallback,
 *   disclosed. Scores are never inflated to clear either floor —
 *   the evidence decomposition below is the audit trail.
 */
import { extractVisualSearchKeywords } from '../src/lib/mediaSourcing';
import {
  hasNoDerivativesTerm,
  hasNonCommercialTerm,
  isLicenceUnknown,
  licenceUsableForMode,
  type LicenceUseMode,
} from '../src/lib/licenceRules';
import { isScreenedText, safeScreenedText } from './ffmpegAnalysis';

export interface SceneVisualNeed {
  concreteNouns?: string[];
  visualDescription?: string;
  onScreenCaption?: string;
  voiceoverLine?: string;
}

export interface StockCandidateLike {
  title?: string;
  tags?: string[];
  licence?: string;
}

/** Minimum relevance score for a stock candidate to fill a scene. */
export const STOCK_RELEVANCE_THRESHOLD = 6;
/**
 * Batch 83 owner fix (batch82 hunt #4) disclosed bounds: rank
 * candidates <=64, decide entries <=64, candidate title <=300
 * chars / tags <=20, scene nouns <=12, need text <=500 chars.
 * Screened/corrupt text is dropped or withheld, never echoed;
 * decideStockShipOrFallback validates ranked relevance shape,
 * score range and anchor/floor consistency plus the visionState
 * enum before anything ships (a forged score-999 entry ships
 * nothing). Licence labels stay verbatim when clean, never
 * cleared here; the human approval gate remains.
 */
export const STOCK_MAX_RANK_CANDIDATES = 64;
export const STOCK_MAX_TITLE_CHARS = 300;
export const STOCK_MAX_TAGS = 20;
export const STOCK_MAX_NOUNS = 12;
export const STOCK_MAX_SCORE = 200;

function pick83<T extends object>(params: T, keys: string[]): T | null {
  try {
    if (!params || typeof params !== 'object' || Array.isArray(params)) return null;
    const out: Record<string, unknown> = {};
    for (const key of keys) out[key] = (params as Record<string, unknown>)[key];
    return out as T;
  } catch { return null; }
}
function snapArr83(raw: unknown): unknown[] | null {
  try { return Array.isArray(raw) ? raw.slice() : null; } catch { return null; }
}
/** Bounded unscreened text, or '' when corrupt/screened. */
function cleanText83(v: unknown, max: number): string {
  if (typeof v !== 'string' || v.length > max || isScreenedText(v)) return '';
  return v.replace(/\s+/g, ' ').trim();
}
interface NeedSnap {
  concreteNouns: string[];
  visualDescription: string;
  onScreenCaption: string;
  voiceoverLine: string;
}
function snapNeed83(need: SceneVisualNeed): NeedSnap {
  const snap = pick83(need, ['concreteNouns', 'visualDescription', 'onScreenCaption', 'voiceoverLine']);
  if (!snap) {
    return { concreteNouns: [], visualDescription: '', onScreenCaption: '', voiceoverLine: '' };
  }
  const rawNouns = snapArr83(snap.concreteNouns) ?? [];
  return {
    concreteNouns: rawNouns.slice(0, STOCK_MAX_NOUNS)
      .map((n) => cleanText83(n, 60)).filter(Boolean),
    visualDescription: cleanText83(snap.visualDescription ?? '', 500),
    onScreenCaption: cleanText83(snap.onScreenCaption ?? '', 500),
    voiceoverLine: cleanText83(snap.voiceoverLine ?? '', 500),
  };
}
interface CandidateSnap { title: string; tags: string[]; licence: string }
function snapCandidate83(candidate: StockCandidateLike): CandidateSnap | null {
  const snap = pick83(candidate, ['title', 'tags', 'licence']);
  if (!snap) return null;
  const rawTags = snapArr83(snap.tags) ?? [];
  return {
    title: cleanText83(snap.title ?? '', STOCK_MAX_TITLE_CHARS),
    tags: rawTags.slice(0, STOCK_MAX_TAGS)
      .map((t) => cleanText83(t, 80)).filter(Boolean),
    licence: typeof snap.licence === 'string' && snap.licence.length <= 300
      ? snap.licence : '',
  };
}

/* ------------------------------------------------------------------ */
/* Tokenising / stemming                                               */
/* ------------------------------------------------------------------ */

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with',
  'by', 'from', 'as', 'is', 'are', 'was', 'were', 'be', 'this', 'that', 'it', 'its',
  'into', 'over', 'under', 'through', 'during', 'scene', 'shot', 'clip', 'frame',
  'close', 'closeup', 'wide', 'medium', 'angle', 'view', 'shows', 'showing',
  'looking', 'someone', 'cinematic', 'vertical', 'background', 'visual', 'footage',
  'your', 'you', 'their', 'they', 'them', 'his', 'her', 'our', 'we', 'i',
]);

/** Light, symmetric stemming: both sides stem the same way. */
function addSilentE(stem: string): string {
  // saving→save, rising→rise, making→make; but holding→hold,
  // waiting→wait, spending→spend (no silent e to restore).
  return /^[^aeiou]*[aeiou][^aeiouwyx]$/.test(stem) && stem.length <= 5
    ? `${stem}e`
    : stem;
}

export function stemToken(token: string): string {
  if (typeof token !== 'string' || token.length > 80) return '';
  let t = token.toLowerCase();
  if (t.length > 4 && t.endsWith('ies')) t = `${t.slice(0, -3)}y`;
  else if (t.length > 5 && t.endsWith('ing')) {
    t = t.slice(0, -3);
    if (/(.)\1$/.test(t) && !/[aeiou]/.test(t[t.length - 1])) t = t.slice(0, -1);
    else t = addSilentE(t);
  } else if (t.length > 4 && t.endsWith('ed')) t = addSilentE(t.slice(0, -2));
  else if (t.length > 4 && /(s|x|z|ch|sh)es$/.test(t)) t = t.slice(0, -2);
  else if (t.length > 3 && t.endsWith('s') && !/(ss|us)$/.test(t)) t = t.slice(0, -1);
  return t;
}

export function relevanceTokens(text: string): string[] {
  const clean = cleanText83(text, 2000);
  if (!clean) return [];
  return (clean.toLowerCase().match(/[a-z0-9]+/g) ?? [])
    .filter((t) => t.length >= 3 && t.length <= 40 && !STOP_WORDS.has(t) && !/^\d+$/.test(t))
    .slice(0, 100)
    .map(stemToken);
}

/**
 * Generic visual nouns: present in half of all stock photography, so
 * matching one proves almost nothing (the tapir/double-bass defect).
 */
const GENERIC_TERMS = new Set(
  [
    'face', 'hand', 'finger', 'person', 'people', 'man', 'woman', 'human', 'body',
    'eye', 'smile', 'head', 'arm', 'leg', 'hair', 'skin', 'portrait', 'life',
    'day', 'night', 'light', 'background', 'closeup', 'view', 'thing', 'stuff',
    'place', 'area', 'part', 'side', 'top', 'bottom', 'front', 'back',
  ].map(stemToken)
);

export const isGenericVisualTerm = (term: string): boolean =>
  typeof term === 'string' && GENERIC_TERMS.has(stemToken(term));

/* ------------------------------------------------------------------ */
/* Semantic concepts                                                   */
/* ------------------------------------------------------------------ */

interface ConceptDef {
  id: string;
  /** Near-synonyms: visually interchangeable with the scene noun. */
  core: string[];
  /** Same field, not interchangeable alone; several together count. */
  related: string[];
  /** Terms used to expand the provider search query. */
  searchTerms: string[];
  /** Generic concepts never trigger the disjoint-concept penalty. */
  generic?: boolean;
}

export const STOCK_CONCEPTS: ConceptDef[] = [
  {
    id: 'money',
    core: ['money', 'cash', 'coin', 'currency', 'banknote', 'wallet', 'piggy', 'paycheck', 'wage', 'salary', 'rupee', 'dollar', 'banking'],
    related: ['finance', 'financial', 'budget', 'saving', 'spend', 'price', 'cost', 'expensive', 'cheap', 'debt', 'loan', 'credit', 'payment', 'tax', 'inflation', 'wealth', 'rich', 'poor', 'broke', 'afford', 'bill', 'rent', 'calculator', 'income', 'bank'],
    searchTerms: ['money', 'cash', 'coins', 'currency'],
  },
  {
    id: 'time',
    core: ['clock', 'watch', 'calendar', 'timer', 'alarm', 'hourglass', 'time'],
    related: ['deadline', 'schedule', 'wait', 'waiting', 'late', 'early', 'hour', 'minute', 'year', 'morning', 'evening', 'age', 'old', 'slow'],
    searchTerms: ['clock', 'time', 'calendar', 'hourglass'],
  },
  {
    id: 'growth_chart',
    core: ['chart', 'graph', 'growth', 'rise', 'rising', 'upward', 'trend', 'arrow'],
    related: ['profit', 'investment', 'invest', 'stock', 'market', 'return', 'compound', 'interest', 'progress', 'increase', 'success', 'data', 'analytics'],
    searchTerms: ['growth chart', 'graph rising', 'stock chart'],
  },
  {
    id: 'camera_media',
    core: ['camera', 'lens', 'webcam', 'selfie', 'photograph', 'photo'],
    related: ['filming', 'video', 'recording', 'creator', 'smartphone', 'phone', 'screen', 'social', 'media', 'instagram', 'youtube', 'studio', 'tripod', 'microphone'],
    searchTerms: ['camera', 'lens', 'webcam', 'selfie'],
  },
  {
    id: 'person_face',
    core: ['face', 'portrait', 'person', 'man', 'woman', 'people', 'human'],
    related: ['smile', 'expression', 'eye', 'looking', 'head', 'hair'],
    searchTerms: ['portrait', 'face', 'person'],
    generic: true,
  },
  {
    id: 'body_hands',
    core: ['hand', 'finger', 'grip', 'holding', 'touch'],
    related: ['arm', 'body', 'skin', 'palm'],
    searchTerms: ['hands', 'holding'],
    generic: true,
  },
  {
    id: 'food',
    core: ['food', 'meal', 'dish', 'breakfast', 'lunch', 'dinner', 'coffee', 'fruit', 'vegetable'],
    related: ['eating', 'kitchen', 'cooking', 'restaurant', 'hungry', 'recipe', 'tea', 'plate', 'chef'],
    searchTerms: ['food', 'meal', 'kitchen', 'cooking'],
  },
  {
    id: 'fitness',
    core: ['gym', 'workout', 'exercise', 'dumbbell', 'fitness', 'yoga', 'running', 'muscle'],
    related: ['training', 'sport', 'athlete', 'weight', 'health', 'strong', 'stretch', 'marathon'],
    searchTerms: ['gym workout', 'exercise', 'fitness training'],
  },
  {
    id: 'travel',
    core: ['travel', 'trip', 'journey', 'flight', 'airplane', 'airport', 'hotel', 'luggage', 'vacation'],
    related: ['beach', 'mountain', 'road', 'train', 'map', 'tourist', 'adventure', 'passport'],
    searchTerms: ['travel', 'journey', 'airport', 'hotel'],
  },
  {
    id: 'nature_animal',
    core: ['animal', 'dog', 'cat', 'bird', 'fish', 'wildlife', 'elephant', 'tiger', 'forest', 'tree', 'nature'],
    related: ['leaf', 'plant', 'garden', 'river', 'ocean', 'sea', 'water', 'green', 'zoo', 'pet'],
    searchTerms: ['nature', 'forest', 'animal', 'wildlife'],
  },
  {
    id: 'music',
    core: ['music', 'guitar', 'piano', 'bass', 'drum', 'violin', 'instrument', 'concert', 'song'],
    related: ['singing', 'musician', 'orchestra', 'stage', 'performance', 'headphone', 'audio'],
    searchTerms: ['music', 'guitar', 'concert', 'instrument'],
  },
  {
    id: 'tech',
    core: ['computer', 'laptop', 'keyboard', 'software', 'code', 'coding', 'server', 'app'],
    related: ['data', 'internet', 'technology', 'screen', 'phone', 'artificial', 'intelligence', 'automation', 'digital', 'circuit'],
    searchTerms: ['computer', 'laptop', 'technology', 'keyboard'],
  },
  {
    id: 'robot_ai',
    core: ['robot', 'android', 'automation', 'chatbot'],
    related: ['artificial', 'intelligence', 'machine', 'algorithm', 'data', 'computer'],
    searchTerms: ['robot', 'automation', 'artificial intelligence'],
  },
  {
    id: 'work_office',
    core: ['office', 'desk', 'meeting', 'business', 'job', 'career', 'employee', 'boss'],
    related: ['work', 'team', 'document', 'paperwork', 'email', 'laptop', 'deadline', 'interview', 'resume'],
    searchTerms: ['office', 'desk', 'business meeting', 'workplace'],
  },
  {
    id: 'home',
    core: ['home', 'house', 'apartment', 'bedroom', 'living', 'landlord', 'keys', 'door'],
    related: ['family', 'kitchen', 'room', 'rent', 'building', 'property', 'furniture', 'sofa'],
    searchTerms: ['home', 'apartment', 'living room', 'house'],
  },
  {
    id: 'education',
    core: ['school', 'student', 'study', 'book', 'classroom', 'exam', 'teacher', 'library'],
    related: ['reading', 'learn', 'learning', 'knowledge', 'education', 'notebook', 'pencil', 'university', 'college'],
    searchTerms: ['study', 'student', 'books', 'classroom'],
  },
  {
    id: 'health',
    core: ['health', 'doctor', 'hospital', 'medicine', 'headache', 'sleep', 'stress', 'therapy'],
    related: ['pain', 'tired', 'mental', 'wellness', 'clinic', 'patient', 'rest', 'meditation'],
    searchTerms: ['health', 'doctor', 'sleep', 'wellness'],
  },
  {
    id: 'weather_environment',
    core: ['rain', 'storm', 'snow', 'sunny', 'climate', 'pollution', 'heat', 'winter', 'summer'],
    related: ['weather', 'environment', 'water', 'river', 'ocean', 'sky', 'cloud', 'sun', 'cold'],
    searchTerms: ['rain', 'storm', 'weather', 'climate'],
  },
  {
    id: 'transport_city',
    core: ['car', 'bus', 'train', 'traffic', 'bicycle', 'bike', 'motorcycle', 'vehicle'],
    related: ['road', 'driving', 'city', 'street', 'urban', 'bridge', 'station'],
    searchTerms: ['city traffic', 'car', 'train', 'street'],
  },
  {
    id: 'shopping_retail',
    core: ['shop', 'store', 'shopping', 'customer', 'retail', 'product', 'sale', 'discount'],
    related: ['market', 'brand', 'fashion', 'clothes', 'clothing', 'bag', 'checkout', 'mall'],
    searchTerms: ['shopping', 'store', 'retail', 'customer'],
  },
  {
    id: 'beauty_fashion',
    core: ['fashion', 'clothes', 'dress', 'makeup', 'beauty', 'style', 'salon', 'model'],
    related: ['hair', 'clothing', 'outfit', 'cosmetic', 'mirror'],
    searchTerms: ['fashion', 'style', 'beauty', 'makeup'],
  },
];

interface PreparedConcept {
  def: ConceptDef;
  core: Set<string>;
  related: Set<string>;
}

const CONCEPTS: PreparedConcept[] = STOCK_CONCEPTS.map((def) => ({
  def,
  core: new Set(def.core.map(stemToken)),
  related: new Set(def.related.map(stemToken)),
}));

/* ------------------------------------------------------------------ */
/* Relevance scoring                                                   */
/* ------------------------------------------------------------------ */

/** Strongest evidence anchoring a candidate to the scene. */
export type StockAnchorKind =
  | 'exact_noun'
  | 'core_synonym'
  | 'related_field'
  | 'keyword'
  | 'generic_only'
  | 'none';

export interface StockUnverifiedFloor {
  /** May ship on tag evidence alone (vision spent/unavailable). */
  passes: boolean;
  reason: string;
}

export interface StockRelevance {
  score: number;
  passesThreshold: boolean;
  /** Scene terms (nouns/keywords) found in the candidate, stemmed. */
  matchedTerms: string[];
  /** Concept ids both sides share. */
  matchedConcepts: string[];
  reason: string;
  /* Batch 11B evidence decomposition (audit trail, never faked). */
  anchor: StockAnchorKind;
  exactSpecificNouns: string[];
  coreSynonymTerms: string[];
  relatedTerms: string[];
  keywordTerms: string[];
  genericTerms: string[];
  /** Foreign core concepts the candidate shows that the scene lacks. */
  disjointConcepts: string[];
  /** Share of specific scene nouns covered exactly or by core synonym. */
  nounCoverage: number;
  unverifiedFloor: StockUnverifiedFloor;
}

function sceneTermSets(need: NeedSnap): {
  nounTokens: string[];
  keywordTokens: string[];
} {
  const nounTokens = Array.from(
    new Set(need.concreteNouns.flatMap((n) => relevanceTokens(n)))
  ).slice(0, 24);
  const keywordTokens = Array.from(
    new Set([
      ...relevanceTokens(need.visualDescription),
      ...relevanceTokens(need.onScreenCaption),
      ...relevanceTokens(need.voiceoverLine),
    ])
  ).filter((t) => !nounTokens.includes(t)).slice(0, 40);
  return { nounTokens, keywordTokens };
}

/**
 * Score one candidate against a scene's visual need. See module header
 * for the method; the threshold is the gate, the score only ranks.
 */
export function scoreStockCandidateRelevance(
  candidate: StockCandidateLike,
  need: SceneVisualNeed
): StockRelevance {
  const cand = snapCandidate83(candidate);
  if (!cand) {
    // Batch 83: getter/corrupt candidate fails closed at zero —
    // never a throw carrying screened text.
    return {
      score: 0, passesThreshold: false, matchedTerms: [],
      matchedConcepts: [], anchor: 'none', exactSpecificNouns: [],
      coreSynonymTerms: [], relatedTerms: [], keywordTerms: [],
      genericTerms: [], disjointConcepts: [], nounCoverage: 0,
      reason: `relevance 0 < ${STOCK_RELEVANCE_THRESHOLD} — candidate corrupt (withheld), fall through`,
      unverifiedFloor: {
        passes: false,
        reason: `relevance 0 below tag threshold ${STOCK_RELEVANCE_THRESHOLD}`,
      },
    };
  }
  const { nounTokens, keywordTokens } = sceneTermSets(snapNeed83(need));
  const candidateTokens = new Set([
    ...relevanceTokens(cand.title),
    ...cand.tags.flatMap((t) => relevanceTokens(t)),
  ]);

  const matchedTerms: string[] = [];
  const exactSpecificNouns: string[] = [];
  const genericTerms: string[] = [];
  const keywordTerms: string[] = [];
  const coreSynonymTerms: string[] = [];
  const relatedTerms: string[] = [];
  let score = 0;
  for (const noun of nounTokens) {
    if (!candidateTokens.has(noun)) continue;
    matchedTerms.push(noun);
    if (GENERIC_TERMS.has(noun)) {
      score += 2;
      genericTerms.push(noun);
    } else {
      score += 6;
      exactSpecificNouns.push(noun);
    }
  }
  let keywordPoints = 0;
  for (const kw of keywordTokens) {
    if (!candidateTokens.has(kw) || GENERIC_TERMS.has(kw)) continue;
    matchedTerms.push(kw);
    keywordTerms.push(kw);
    keywordPoints = Math.min(4, keywordPoints + 2);
  }
  score += keywordPoints;

  const matchedConcepts: string[] = [];
  let coreSynonymConcepts = 0;
  const disjointCoreConcepts: string[] = [];
  // Specific scene nouns covered by a candidate core synonym of one
  // of their concepts (exact coverage counted separately above).
  const synonymCoveredNouns = new Set<string>();
  for (const concept of CONCEPTS) {
    const sceneCore = nounTokens.filter((t) => concept.core.has(t));
    const sceneRelated = nounTokens.filter((t) => concept.related.has(t));
    const sceneKeyword = keywordTokens.filter(
      (t) => concept.core.has(t) || concept.related.has(t)
    );
    const sceneHas = sceneCore.length + sceneRelated.length + sceneKeyword.length > 0;
    const candCore = Array.from(candidateTokens).filter((t) => concept.core.has(t));
    const candRelated = Array.from(candidateTokens).filter((t) => concept.related.has(t));
    const candHas = candCore.length + candRelated.length > 0;
    if (!candHas) continue;
    if (!sceneHas) {
      if (candCore.length > 0 && !concept.def.generic) {
        disjointCoreConcepts.push(concept.def.id);
      }
      continue;
    }
    matchedConcepts.push(concept.def.id);
    // Related field terms matched via caption keywords are still
    // related-field evidence (anchor audit), even though their
    // points were already counted as keyword points.
    relatedTerms.push(...candRelated.filter((t) => keywordTerms.includes(t)));
    // Strong scene concept: a specific (non-generic) concrete noun in
    // the field. Weak: only generic nouns or caption keywords.
    const strong =
      sceneCore.some((t) => !GENERIC_TERMS.has(t)) ||
      sceneRelated.some((t) => !GENERIC_TERMS.has(t));
    const coreSynonyms = candCore.filter((t) => !matchedTerms.includes(t));
    const relatedSynonyms = candRelated.filter((t) => !matchedTerms.includes(t));
    if (coreSynonyms.length > 0) {
      coreSynonymConcepts += 1;
      coreSynonymTerms.push(...coreSynonyms);
      for (const noun of [...sceneCore, ...sceneRelated]) {
        if (!GENERIC_TERMS.has(noun)) synonymCoveredNouns.add(noun);
      }
      score += strong ? 6 : 3 + Math.min(1, coreSynonyms.length - 1);
      matchedTerms.push(...coreSynonyms);
      // Related terms alongside a core synonym are corroboration
      // evidence (recorded, no extra points — score stays honest).
      relatedTerms.push(...relatedSynonyms);
    } else if (relatedSynonyms.length > 0) {
      relatedTerms.push(...relatedSynonyms);
      score += strong
        ? 4 + Math.min(2, relatedSynonyms.length - 1)
        : 1 + Math.min(1, relatedSynonyms.length - 1);
      matchedTerms.push(...relatedSynonyms);
    } else {
      // Concept overlaps only through terms already counted exactly:
      // small coherence bonus, never enough on its own.
      score += 1;
    }
  }

  // Batch 11B ranking: noun coverage. A candidate covering every
  // specific scene noun (exact or core synonym) outranks one matching
  // a single noun of three — the single-noun match is how generic
  // stock filled multi-noun scenes. Bonus only; never a pass alone.
  const specificNouns = nounTokens.filter((t) => !GENERIC_TERMS.has(t));
  const coveredNouns = new Set([...exactSpecificNouns, ...synonymCoveredNouns]);
  const nounCoverage =
    specificNouns.length === 0
      ? 0
      : Math.round((coveredNouns.size / specificNouns.length) * 100) / 100;
  if (specificNouns.length > 1 && nounCoverage >= 1) score += 2;
  else if (specificNouns.length > 1 && nounCoverage >= 0.5) score += 1;

  // Foreign-concept penalty (batch 11B: now proportional, not only
  // for anchorless candidates). A candidate that also shows a whole
  // other subject (music, animals, office…) is showing that subject;
  // one exact noun does not erase it. Capped so a strong exact match
  // with one stray field still passes the tag threshold for vision.
  if (disjointCoreConcepts.length > 0) {
    score -= Math.min(6, 2 * disjointCoreConcepts.length);
  }

  const passesThreshold = score >= STOCK_RELEVANCE_THRESHOLD;
  const anchor: StockAnchorKind =
    exactSpecificNouns.length > 0
      ? 'exact_noun'
      : coreSynonymTerms.length > 0
        ? 'core_synonym'
        : relatedTerms.length > 0
          ? 'related_field'
          : keywordTerms.length > 0
            ? 'keyword'
            : genericTerms.length > 0
              ? 'generic_only'
              : 'none';

  // Unverified floor: evidence strong enough to ship unseen when the
  // vision lane is spent. Related-field / keyword / generic evidence
  // describes the topic, not the picture — it needs vision. A lone
  // core synonym ("paycheck" for salary) is one tag's say-so; it
  // needs corroboration (a second core term, a related term, or a
  // caption keyword) before it ships unseen.
  const corroborated =
    coreSynonymTerms.length >= 2 || relatedTerms.length > 0 || keywordTerms.length > 0;
  const foreignDominated =
    disjointCoreConcepts.length >= 2 ||
    (disjointCoreConcepts.length >= 1 && anchor !== 'exact_noun');
  const unverifiedFloor: StockUnverifiedFloor = !passesThreshold
    ? { passes: false, reason: `relevance ${score} below tag threshold ${STOCK_RELEVANCE_THRESHOLD}` }
    : foreignDominated
      ? {
          passes: false,
          reason: `candidate also shows foreign concept(s) ${disjointCoreConcepts.join(', ')} — tag evidence is not scene-specific enough to ship unseen`,
        }
      : anchor === 'exact_noun'
        ? {
            passes: true,
            reason: `exact specific noun(s) ${exactSpecificNouns.join(', ')} in candidate tags/title (coverage ${nounCoverage})`,
          }
        : anchor === 'core_synonym' && corroborated
          ? {
              passes: true,
              reason: `core synonym(s) ${coreSynonymTerms.join(', ')} corroborated by ${[...relatedTerms, ...keywordTerms].join(', ') || 'a second core term'}`,
            }
          : {
              passes: false,
              reason:
                anchor === 'core_synonym'
                  ? `lone core synonym ${coreSynonymTerms.join(', ')} with no corroboration — needs vision, will not ship unseen`
                  : `${anchor.replace('_', '-')} evidence only (${matchedTerms.join(', ') || 'none'}) — describes the topic, not the picture; needs vision, will not ship unseen`,
            };

  return {
    score,
    passesThreshold,
    matchedTerms: Array.from(new Set(matchedTerms)),
    matchedConcepts,
    reason: passesThreshold
      ? `relevance ${score} ≥ ${STOCK_RELEVANCE_THRESHOLD} (matched ${matchedTerms.join(', ') || 'concept'}; anchor ${anchor}; unverified floor ${unverifiedFloor.passes ? 'pass' : 'fail'})`
      : `relevance ${score} < ${STOCK_RELEVANCE_THRESHOLD} — below threshold, fall through`,
    anchor,
    exactSpecificNouns,
    coreSynonymTerms: Array.from(new Set(coreSynonymTerms)),
    relatedTerms: Array.from(new Set(relatedTerms)),
    keywordTerms,
    genericTerms,
    disjointConcepts: disjointCoreConcepts,
    nounCoverage,
    unverifiedFloor,
  };
}

export interface RankedStockCandidate<T extends StockCandidateLike> {
  candidate: T;
  relevance: StockRelevance;
}

/**
 * Rank candidates for a scene. Batch 11B order: tag-threshold pass
 * first, then unverified-floor pass (shippable unseen), then score,
 * then noun coverage, stable on provider order. A related-field-only
 * candidate with a high score no longer outranks an exact-noun
 * candidate when vision is spent — score alone was the generic-stock
 * path.
 */
export function rankStockCandidates<T extends StockCandidateLike>(
  candidates: T[],
  need: SceneVisualNeed
): RankedStockCandidate<T>[] {
  // Batch 83: bounded pool (20000 ranked whole before); provider
  // pools are <=24, excess beyond the cap is not scored.
  const pool = (snapArr83(candidates) ?? []).slice(0, STOCK_MAX_RANK_CANDIDATES) as T[];
  return pool
    .map((candidate, index) => ({
      candidate,
      relevance: scoreStockCandidateRelevance(candidate, need),
      index,
    }))
    .sort(
      (a, b) =>
        Number(b.relevance.passesThreshold) - Number(a.relevance.passesThreshold) ||
        Number(b.relevance.unverifiedFloor.passes) -
          Number(a.relevance.unverifiedFloor.passes) ||
        b.relevance.score - a.relevance.score ||
        b.relevance.nounCoverage - a.relevance.nounCoverage ||
        a.index - b.index
    )
    .map(({ candidate, relevance }) => ({ candidate, relevance }));
}

export type StockVisionState = 'scored' | 'unavailable' | 'disabled' | 'not_run';

export interface StockShipDecision<T extends StockCandidateLike> {
  /** Candidates that may fill the scene, best first. */
  ship: Array<RankedStockCandidate<T>>;
  /** Tag-passing candidates held back by the unverified floor. */
  heldBack: Array<RankedStockCandidate<T>>;
  /** Designed fallback when nothing may ship; null when ship non-empty. */
  fallback: 'proof_card' | 'text_card' | null;
  note: string;
}

/**
 * Ship-or-fallback decision for one query's ranked candidates.
 * Vision scored: every tag-passing candidate may ship (vision
 * ranking/rejection is the caller's applyVisionRanking step).
 * Vision unavailable/disabled/not run (quota exhausted is the live
 * case): only unverified-floor passes may ship unseen; the rest are
 * held back and, if nothing ships, the scene takes the designed
 * fallback — proof card when buyer figures make one available for
 * this scene, otherwise the labelled text card — never irrelevant
 * stock. The note is disclosure-ready; scores are reported as
 * computed, never rounded up to a pass.
 */
const STOCK_ANCHORS = new Set([
  'exact_noun', 'core_synonym', 'related_field', 'keyword', 'generic_only', 'none',
]);
const STOCK_CONCEPT_IDS = new Set(STOCK_CONCEPTS.map((c) => c.id));
const STOCK_VISION_STATES = new Set(['scored', 'unavailable', 'disabled', 'not_run']);
function tokenList83(v: unknown, max: number): string[] | null {
  const arr = snapArr83(v);
  if (!arr || arr.length > max) return null;
  const out: string[] = [];
  for (const item of arr) {
    if (typeof item !== 'string' || !/^[a-z0-9_']{1,40}$/.test(item)) return null;
    out.push(item);
  }
  return out;
}
/**
 * Batch 83: a ranked entry ships only if its relevance is a
 * plausible scoreStockCandidateRelevance output — bounded score,
 * threshold consistency, anchor derived from its evidence arrays,
 * concept ids from the registry, and an unverified floor that
 * only passes on exact/corroborated-core evidence without
 * foreign dominance. Forged entries are dropped, never shipped.
 */
function validRanked83<T extends StockCandidateLike>(
  raw: unknown,
): RankedStockCandidate<T> | null {
  const entry = pick83(raw as Record<string, unknown>, ['candidate', 'relevance']);
  if (!entry || !entry.candidate || typeof entry.candidate !== 'object') return null;
  const candSnap = snapCandidate83(entry.candidate as StockCandidateLike);
  if (!candSnap) return null;
  const rel = pick83(entry.relevance as Record<string, unknown>, [
    'score', 'passesThreshold', 'matchedTerms', 'matchedConcepts', 'reason',
    'anchor', 'exactSpecificNouns', 'coreSynonymTerms', 'relatedTerms',
    'keywordTerms', 'genericTerms', 'disjointConcepts', 'nounCoverage',
    'unverifiedFloor',
  ]);
  if (!rel) return null;
  const floor = pick83(rel.unverifiedFloor as Record<string, unknown>, ['passes', 'reason']);
  if (!floor || typeof floor.passes !== 'boolean'
    || typeof floor.reason !== 'string' || floor.reason.length > 400
    || isScreenedText(floor.reason)) return null;
  if (typeof rel.score !== 'number' || !Number.isInteger(rel.score)
    || rel.score < -6 || rel.score > STOCK_MAX_SCORE
    || typeof rel.passesThreshold !== 'boolean'
    || rel.passesThreshold !== (rel.score >= STOCK_RELEVANCE_THRESHOLD)
    || typeof rel.anchor !== 'string' || !STOCK_ANCHORS.has(rel.anchor)
    || typeof rel.reason !== 'string' || rel.reason.length > 400
    || isScreenedText(rel.reason)
    || typeof rel.nounCoverage !== 'number'
    || !Number.isFinite(rel.nounCoverage)
    || rel.nounCoverage < 0 || rel.nounCoverage > 1) return null;
  const matchedTerms = tokenList83(rel.matchedTerms, 64);
  const exact = tokenList83(rel.exactSpecificNouns, 24);
  const core = tokenList83(rel.coreSynonymTerms, 64);
  const related = tokenList83(rel.relatedTerms, 64);
  const keyword = tokenList83(rel.keywordTerms, 40);
  const generic = tokenList83(rel.genericTerms, 24);
  const matchedConcepts = tokenList83(rel.matchedConcepts, 24);
  const disjoint = tokenList83(rel.disjointConcepts, 24);
  if (!matchedTerms || !exact || !core || !related || !keyword
    || !generic || !matchedConcepts || !disjoint) return null;
  if (!matchedConcepts.every((c) => STOCK_CONCEPT_IDS.has(c))
    || !disjoint.every((c) => STOCK_CONCEPT_IDS.has(c))) return null;
  const derivedAnchor = exact.length ? 'exact_noun'
    : core.length ? 'core_synonym'
    : related.length ? 'related_field'
    : keyword.length ? 'keyword'
    : generic.length ? 'generic_only' : 'none';
  if (derivedAnchor !== rel.anchor) return null;
  if (floor.passes) {
    const corroborated = core.length >= 2 || related.length > 0 || keyword.length > 0;
    const foreignDominated = disjoint.length >= 2
      || (disjoint.length >= 1 && rel.anchor !== 'exact_noun');
    if (!rel.passesThreshold || foreignDominated
      || !(rel.anchor === 'exact_noun'
        || (rel.anchor === 'core_synonym' && corroborated))) return null;
  }
  return {
    candidate: entry.candidate as T,
    relevance: {
      score: rel.score,
      passesThreshold: rel.passesThreshold,
      matchedTerms, matchedConcepts,
      reason: rel.reason,
      anchor: rel.anchor as StockAnchorKind,
      exactSpecificNouns: exact,
      coreSynonymTerms: core,
      relatedTerms: related,
      keywordTerms: keyword,
      genericTerms: generic,
      disjointConcepts: disjoint,
      nounCoverage: rel.nounCoverage,
      unverifiedFloor: { passes: floor.passes, reason: floor.reason },
    },
  };
}

export function decideStockShipOrFallback<T extends StockCandidateLike>(params: {
  ranked: Array<RankedStockCandidate<T>>;
  visionState: StockVisionState;
  proofCardAvailable?: boolean;
  /**
   * Batch 83: when the scene need is supplied (the real
   * stockMedia path), relevance is RE-DERIVED from candidate+need
   * and the supplied relevance is ignored — a forged entry can
   * only ship if the recomputed evidence actually passes.
   */
  need?: SceneVisualNeed;
}): StockShipDecision<T> {
  const snap = pick83(params, ['ranked', 'visionState', 'proofCardAvailable', 'need']);
  const proofCardAvailable = snap?.proofCardAvailable === true;
  const fallback = proofCardAvailable ? 'proof_card' : 'text_card';
  if (!snap || typeof snap.visionState !== 'string'
    || !STOCK_VISION_STATES.has(snap.visionState)) {
    return {
      ship: [], heldBack: [], fallback,
      note: 'vision state corrupt (withheld); nothing ships unseen — designed fallback instead of irrelevant stock',
    };
  }
  const rawRanked = (snapArr83(snap.ranked) ?? [])
    .slice(0, STOCK_MAX_RANK_CANDIDATES);
  const ranked = rawRanked
    .map((r) => {
      if (snap.need && typeof snap.need === 'object') {
        const entry = pick83(r as Record<string, unknown>, ['candidate']);
        if (!entry?.candidate || typeof entry.candidate !== 'object') return null;
        return validRanked83<T>({
          candidate: entry.candidate,
          relevance: scoreStockCandidateRelevance(
            entry.candidate as StockCandidateLike, snap.need),
        });
      }
      return validRanked83<T>(r);
    })
    .filter((r): r is RankedStockCandidate<T> => r !== null);
  const droppedForged = rawRanked.length - ranked.length;
  const forgedNote = droppedForged
    ? `; ${droppedForged} corrupt/forged ranked entr${droppedForged === 1 ? 'y' : 'ies'} dropped (withheld)`
    : '';
  const visionState = snap.visionState as StockVisionState;
  const tagPassing = ranked.filter((r) => r.relevance.passesThreshold);
  const bestTitle = (r: RankedStockCandidate<T>): string => {
    try {
      return safeScreenedText(
        (r.candidate as StockCandidateLike).title, 80, 'untitled');
    } catch { return 'untitled'; }
  };
  if (visionState === 'scored') {
    return {
      ship: tagPassing,
      heldBack: [],
      fallback: tagPassing.length ? null : fallback,
      note: (tagPassing.length
        ? `vision scored ${tagPassing.length} tag-passing candidate(s); vision relevance decides`
        : 'no tag-passing stock candidate; designed fallback instead of irrelevant stock')
        + forgedNote,
    };
  }
  const ship = tagPassing.filter((r) => r.relevance.unverifiedFloor.passes);
  const heldBack = tagPassing.filter((r) => !r.relevance.unverifiedFloor.passes);
  if (ship.length) {
    return {
      ship,
      heldBack,
      fallback: null,
      note:
        `vision ${visionState}; ${ship.length} candidate(s) clear the unverified floor on tag evidence alone ` +
        `(best "${bestTitle(ship[0])}" relevance ${ship[0].relevance.score}, anchor ${ship[0].relevance.anchor}; picture not seen, human approval remains)` +
        (heldBack.length
          ? `; ${heldBack.length} tag-passing candidate(s) held back below the unverified floor`
          : '') + forgedNote,
    };
  }
  return {
    ship: [],
    heldBack,
    fallback,
    note: (heldBack.length
      ? `vision ${visionState} and all ${heldBack.length} tag-passing candidate(s) are below the unverified floor ` +
        `(best "${bestTitle(heldBack[0])}" relevance ${heldBack[0].relevance.score}, anchor ${heldBack[0].relevance.anchor}: ${safeScreenedText(heldBack[0].relevance.unverifiedFloor.reason, 240, 'reason withheld')}); ` +
        `designed ${fallback === 'proof_card' ? 'proof card' : 'text card'} fallback instead of generic stock`
      : `vision ${visionState} and no stock candidate reached the tag threshold; designed ${fallback === 'proof_card' ? 'proof card' : 'text card'} fallback instead of irrelevant stock`)
      + forgedNote,
  };
}

/* ------------------------------------------------------------------ */
/* Licence partitioning at ranking time                                */
/* ------------------------------------------------------------------ */

export interface LicenceRejected<T extends StockCandidateLike> {
  candidate: T;
  reason: string;
}

/**
 * Split candidates into usable vs licence-rejected for the mode.
 * Agency/commercial rejects NC, ND, unknown and unrecognised licences
 * here, at sourcing time — not at export. Personal keeps everything
 * (warnings + attestation handle it later; see licenceRules).
 */
export function partitionCandidatesByLicence<T extends StockCandidateLike>(
  candidates: T[],
  mode: LicenceUseMode
): { usable: T[]; rejected: Array<LicenceRejected<T>> } {
  const usable: T[] = [];
  const rejected: Array<LicenceRejected<T>> = [];
  // Batch 83: bounded, getter-safe; a corrupt mode reads
  // agency-strict (licenceUsableForMode), licence text echoed
  // only bounded/screened — clean labels verbatim, never cleared.
  const pool = (snapArr83(candidates) ?? []).slice(0, 256) as T[];
  for (const candidate of pool) {
    const snap = snapCandidate83(candidate);
    if (!snap) {
      rejected.push({
        candidate,
        reason: 'candidate corrupt (withheld) — not usable for agency/commercial export',
      });
      continue;
    }
    if (licenceUsableForMode(snap.licence || undefined, mode)) {
      usable.push(candidate);
      continue;
    }
    const licence = snap.licence || 'licence unknown';
    const shown = safeScreenedText(licence, 120, '[withheld]');
    const reason = hasNonCommercialTerm(licence)
      ? `licence "${shown}" is non-commercial (NC) — not usable for agency/commercial export`
      : hasNoDerivativesTerm(licence)
        ? `licence "${shown}" forbids derivatives (ND) — not usable for agency/commercial export`
        : isLicenceUnknown(licence)
          ? `licence unknown — not usable for agency/commercial export`
          : `licence "${shown}" does not permit commercial use`;
    rejected.push({ candidate, reason });
  }
  return { usable, rejected };
}

/* ------------------------------------------------------------------ */
/* Scene query generation                                              */
/* ------------------------------------------------------------------ */

/**
 * Ordered provider queries for a scene, most specific first:
 * 1. the concrete nouns themselves;
 * 2. semantic expansion — specific nouns plus core synonyms of their
 *    concepts, generic nouns dropped ("cash fingers" → "cash money
 *    coins", not a search for fingers);
 * 3. visual-description keywords;
 * 4. caption/voiceover keywords (the reel title no longer pollutes
 *    every scene's query).
 * Later queries only run when earlier ones produced nothing usable
 * (licence-filtered or below the relevance threshold).
 */
export function buildSceneStockQueries(
  need: SceneVisualNeed,
  reelTitle = ''
): string[] {
  const needSnap = snapNeed83(need);
  const cleanReelTitle = cleanText83(reelTitle, 200);
  const queries: string[] = [];
  const push = (q: string): void => {
    const clean = q.trim().replace(/\s+/g, ' ');
    // Batch 83: bounded screened queries only — guarantee/phone
    // noun text never reaches a provider verbatim.
    if (clean && clean.length <= 160 && !isScreenedText(clean)
      && !queries.some((x) => x.toLowerCase() === clean.toLowerCase())) {
      queries.push(clean);
    }
  };

  const nouns = needSnap.concreteNouns
    .map((n) => n.toLowerCase())
    .filter((n) => /^[a-z0-9][a-z0-9 '-]*$/.test(n))
    .slice(0, 6);
  push(nouns.join(' '));

  const nounTokens = Array.from(new Set(nouns.flatMap((n) => relevanceTokens(n))));
  const expanded: string[] = [];
  for (const token of nounTokens) {
    if (GENERIC_TERMS.has(token)) continue;
    if (!expanded.includes(token)) expanded.push(token);
  }
  const expandedStems = new Set(expanded.map(stemToken));
  for (const token of nounTokens) {
    if (GENERIC_TERMS.has(token)) continue;
    for (const concept of CONCEPTS) {
      if (!concept.core.has(token) && !concept.related.has(token)) continue;
      for (const term of concept.def.searchTerms) {
        for (const word of term.split(/\s+/)) {
          const stem = stemToken(word);
          if (!expandedStems.has(stem) && expanded.length < 5) {
            expanded.push(word);
            expandedStems.add(stem);
          }
        }
      }
    }
  }
  if (expanded.length > 0) push(expanded.join(' '));

  const keywordQuery = (text: string): string => {
    const q = extractVisualSearchKeywords(text, '');
    return q === 'minimal city night' ? '' : q;
  };
  if (needSnap.visualDescription) push(keywordQuery(needSnap.visualDescription));
  const spoken = `${needSnap.onScreenCaption} ${needSnap.voiceoverLine}`.trim();
  if (spoken) push(keywordQuery(spoken));

  if (queries.length === 0) {
    push(extractVisualSearchKeywords('', cleanReelTitle));
  }
  return queries.slice(0, 4);
}
