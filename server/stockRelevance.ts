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
 */
import { extractVisualSearchKeywords } from '../src/lib/mediaSourcing';
import {
  hasNoDerivativesTerm,
  hasNonCommercialTerm,
  isLicenceUnknown,
  licenceUsableForMode,
  type LicenceUseMode,
} from '../src/lib/licenceRules';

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
  return ((text || '').toLowerCase().match(/[a-z0-9]+/g) ?? [])
    .filter((t) => t.length >= 3 && !STOP_WORDS.has(t) && !/^\d+$/.test(t))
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
  GENERIC_TERMS.has(stemToken(term));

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

export interface StockRelevance {
  score: number;
  passesThreshold: boolean;
  /** Scene terms (nouns/keywords) found in the candidate, stemmed. */
  matchedTerms: string[];
  /** Concept ids both sides share. */
  matchedConcepts: string[];
  reason: string;
}

function sceneTermSets(need: SceneVisualNeed): {
  nounTokens: string[];
  keywordTokens: string[];
} {
  const nounTokens = Array.from(
    new Set((need.concreteNouns ?? []).flatMap((n) => relevanceTokens(n)))
  );
  const keywordTokens = Array.from(
    new Set([
      ...relevanceTokens(need.visualDescription ?? ''),
      ...relevanceTokens(need.onScreenCaption ?? ''),
      ...relevanceTokens(need.voiceoverLine ?? ''),
    ])
  ).filter((t) => !nounTokens.includes(t));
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
  const { nounTokens, keywordTokens } = sceneTermSets(need);
  const candidateTokens = new Set([
    ...relevanceTokens(candidate.title ?? ''),
    ...(candidate.tags ?? []).flatMap((t) => relevanceTokens(t)),
  ]);

  const matchedTerms: string[] = [];
  let score = 0;
  let exactSpecific = 0;
  for (const noun of nounTokens) {
    if (!candidateTokens.has(noun)) continue;
    matchedTerms.push(noun);
    if (GENERIC_TERMS.has(noun)) {
      score += 2;
    } else {
      score += 6;
      exactSpecific += 1;
    }
  }
  let keywordPoints = 0;
  for (const kw of keywordTokens) {
    if (!candidateTokens.has(kw) || GENERIC_TERMS.has(kw)) continue;
    matchedTerms.push(kw);
    keywordPoints = Math.min(4, keywordPoints + 2);
  }
  score += keywordPoints;

  const matchedConcepts: string[] = [];
  let coreSynonymConcepts = 0;
  const disjointCoreConcepts: string[] = [];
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
    // Strong scene concept: a specific (non-generic) concrete noun in
    // the field. Weak: only generic nouns or caption keywords.
    const strong =
      sceneCore.some((t) => !GENERIC_TERMS.has(t)) ||
      sceneRelated.some((t) => !GENERIC_TERMS.has(t));
    const coreSynonyms = candCore.filter((t) => !matchedTerms.includes(t));
    const relatedSynonyms = candRelated.filter((t) => !matchedTerms.includes(t));
    if (coreSynonyms.length > 0) {
      coreSynonymConcepts += 1;
      score += strong ? 6 : 3 + Math.min(1, coreSynonyms.length - 1);
      matchedTerms.push(...coreSynonyms);
    } else if (relatedSynonyms.length > 0) {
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

  // A candidate whose strong concepts are all foreign to the scene,
  // with no exact specific noun and no core synonym, is the
  // double-bass/tapir shape: penalise it below any generic-only match.
  if (exactSpecific === 0 && coreSynonymConcepts === 0 && disjointCoreConcepts.length > 0) {
    score -= 2;
  }

  const passesThreshold = score >= STOCK_RELEVANCE_THRESHOLD;
  return {
    score,
    passesThreshold,
    matchedTerms: Array.from(new Set(matchedTerms)),
    matchedConcepts,
    reason: passesThreshold
      ? `relevance ${score} ≥ ${STOCK_RELEVANCE_THRESHOLD} (matched ${matchedTerms.join(', ') || 'concept'})`
      : `relevance ${score} < ${STOCK_RELEVANCE_THRESHOLD} — below threshold, fall through`,
  };
}

export interface RankedStockCandidate<T extends StockCandidateLike> {
  candidate: T;
  relevance: StockRelevance;
}

/** Rank candidates by relevance score, stable on ties. */
export function rankStockCandidates<T extends StockCandidateLike>(
  candidates: T[],
  need: SceneVisualNeed
): RankedStockCandidate<T>[] {
  return candidates
    .map((candidate, index) => ({
      candidate,
      relevance: scoreStockCandidateRelevance(candidate, need),
      index,
    }))
    .sort((a, b) => b.relevance.score - a.relevance.score || a.index - b.index)
    .map(({ candidate, relevance }) => ({ candidate, relevance }));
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
  for (const candidate of candidates) {
    if (licenceUsableForMode(candidate.licence, mode)) {
      usable.push(candidate);
      continue;
    }
    const licence = candidate.licence || 'licence unknown';
    const reason = hasNonCommercialTerm(licence)
      ? `licence "${licence}" is non-commercial (NC) — not usable for agency/commercial export`
      : hasNoDerivativesTerm(licence)
        ? `licence "${licence}" forbids derivatives (ND) — not usable for agency/commercial export`
        : isLicenceUnknown(licence)
          ? `licence unknown — not usable for agency/commercial export`
          : `licence "${licence}" does not permit commercial use`;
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
  const queries: string[] = [];
  const push = (q: string): void => {
    const clean = q.trim().replace(/\s+/g, ' ');
    if (clean && !queries.some((x) => x.toLowerCase() === clean.toLowerCase())) {
      queries.push(clean);
    }
  };

  const nouns = (need.concreteNouns ?? []).map((n) => n.trim().toLowerCase()).filter(Boolean);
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
  if (need.visualDescription?.trim()) push(keywordQuery(need.visualDescription));
  const spoken = `${need.onScreenCaption ?? ''} ${need.voiceoverLine ?? ''}`.trim();
  if (spoken) push(keywordQuery(spoken));

  if (queries.length === 0) {
    push(extractVisualSearchKeywords('', reelTitle));
  }
  return queries.slice(0, 4);
}
