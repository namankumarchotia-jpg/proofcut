/**
 * Full Auto mode — "auto means full auto" (Shiv, 9 Dec 2026).
 *
 * One click and ProofCut decides what to build: niche/topic, hook, learned
 * style, pacing, format, effects/animation, captions and music direction.
 * The user may give an optional broad goal ("grow saves", "something
 * funny"); everything else is decided here, deterministically from a seed
 * so a concept can be reproduced, tested and regenerated.
 *
 * Evidence honesty (same rules as the Knowledge Book):
 * - Trend-following picks use ONLY repo evidence: the 62 Gemini-measured
 *   distilled profiles, Knowledge Book pacing bands (with n), and the
 *   44-technique editing taxonomy. There is no live trend feed wired in,
 *   so nothing here claims "trending now" or any view/engagement metric.
 *   Picks are labelled "internal measured data" with sample sizes.
 * - Health-wellness is n=1 in the repo (one 35s Huberman short, 9 Dec
 *   2026; the Huberman original is still missing). If Auto picks it, the
 *   evidence label says n=1 thin/standalone — no health niche rule or
 *   health-strength claim is made.
 * - Brain suggestions cite the taxonomy technique they add and whether
 *   ProofCut can execute it today (implemented / partial / recorded-only).
 * - Roughly 1 in 5 Auto concepts is a labelled Trendsetter experiment:
 *   a novel format/technique combination with a stated hypothesis and
 *   success criteria. It carries NO evidence claim.
 * - Auto produces a DRAFT only. Human approval before publishing is
 *   unchanged and auto-publish stays OFF.
 */
import { EDITING_FORMATS, EDITING_TECHNIQUES, TECHNIQUE_BY_ID, type EditingTechnique } from '../data/editingTaxonomy';
import { DISTILLED_KNOWLEDGE_BOOK_ENTRIES } from '../data/distilledKnowledgeBook';
import { listDistilledStyles } from './distilledStyles';
import { THEME_PACKS, type ThemeId } from './themeSystem';
import type { LearnedEditingStyle } from './videoLearning';
import type { CaptionAnimationStyleId, KaraokeCaptionStyleId } from '../types/studio';
import { tastePromptBlock } from './tasteGuidelines';
import type { PowerhouseInfo } from './powerhouse';
import { assessStakeIntake } from './stakeIntake';
import { resolveNicheId, type NicheId } from './nicheGenerality';
import {
  ownerClaimLabelUnsafe, ownerTextFoldUnsafe,
} from './ownerTextFold';

export type FullAutoMode = 'trend-following' | 'trendsetter-experiment';
export type BrainSuggestionKind = 'effect' | 'transition' | 'caption' | 'loop-ending' | 'niche-remix';

export interface EvidenceLabel {
  source: string;
  sampleSize: number | null;
  detail: string;
}

export interface BrainSuggestion {
  kind: BrainSuggestionKind;
  title: string;
  rationale: string;
  techniqueId: string | null;
  /** implemented = renders today; partial = constrained path; recorded-only = in the plan/directive, not rendered yet. */
  execution: 'implemented' | 'partial' | 'recorded-only';
  executionNote: string;
  evidence: EvidenceLabel;
}

export interface FullAutoConcept {
  mode: FullAutoMode;
  seed: string;
  /** Optional broad goal the user typed, echoed back; empty = fully AI-decided. */
  goal: string;
  niche: string;
  topic: string;
  hook: string;
  hookDirection: string;
  themeId: ThemeId;
  themeName: string;
  learnedStyleId: string;
  learnedStyleLabel: string;
  pacingSecondsPerScene: number;
  sceneCount: number;
  targetDurationSec: number;
  formatId: string;
  formatName: string;
  karaokeStyle: KaraokeCaptionStyleId;
  captionAnimation: CaptionAnimationStyleId;
  captionDirection: string;
  musicDirection: string;
  loopStrategy: 'seamless_loop' | 'clean_payoff_end';
  effects: BrainSuggestion[];
  brainSuggestion: BrainSuggestion;
  /** Plain-language reasons, each tied to evidence below. */
  why: string[];
  evidence: EvidenceLabel[];
  trendsetter: {
    formatName: string;
    hypothesis: string;
    successCriteria: string[];
  } | null;
  approval: {
    draftOnly: true;
    humanApprovalRequired: true;
    autoPublish: false;
  };
  /** Directive sent to generation as focusPrompt. */
  directive: string;
  /**
   * Batch 19C: buyer stake intake assessed against THIS concept's
   * niche/topic (attachFullAutoIntake). sendableDetail is the exact
   * string the make-reel payload carries as buyerDetail —
   * placeholder/topic-copied parts withheld, figures verbatim.
   * Absent = no intake supplied; generation proceeds non-binding
   * and disclosed, never with invented detail.
   */
  intake?: FullAutoIntake;
  /** Creative Powerhouse fresh-mind selection info, when selected via Powerhouse. */
  powerhouse?: PowerhouseInfo;
}

export interface FullAutoIntake {
  /** Stake grammar the detail was assessed under (null = generic). */
  stakeNiche: NicheId | null;
  /** Concept identity the assessment belongs to (stale guard). */
  conceptNiche: string;
  conceptTopic: string;
  sendableDetail: string;
  bindingReady: boolean;
  withheldSegments: string[];
  ignoredAnswerKeys: string[];
  disclosure: string;
}

export interface NicheSignal {
  niche: string;
  profiles: LearnedEditingStyle[];
  n: number;
  medianShotSec: number;
  medianCutsPerMinute: number;
  captionShare: number;
  onBeatShare: number;
  onBeatCount: number;
  offBeatCount: number;
  captionCount: number;
  techniqueRichness: number;
  /** Internal ranking score from measured signals only — NOT a trend metric. */
  internalScore: number;
}

// ── Deterministic seeded RNG ────────────────────────────────────────────────

function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function seededRng(seed: string): () => number {
  // splitmix32: sequential numeric seeds must not produce correlated rolls
  // (the Trendsetter slot is ~1 in 5, not clustered by seed parity).
  let state = hashSeed(seed) || 1;
  return () => {
    state = (state + 0x9e3779b9) >>> 0;
    let z = state;
    z = Math.imul(z ^ (z >>> 16), 0x21f0aaad);
    z = Math.imul(z ^ (z >>> 15), 0x735a2d97);
    z ^= z >>> 15;
    return (z >>> 0) / 4294967296;
  };
}

function pick<T>(rng: () => number, items: readonly T[]): T {
  return items[Math.min(items.length - 1, Math.floor(rng() * items.length))];
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round1 = (v: number) => Math.round(v * 10) / 10;

// ── Niche signals from the 62 measured profiles ─────────────────────────────

export function nicheOfStyle(style: LearnedEditingStyle): string {
  const parts = style.sourceLabel.split(' — ');
  return (parts.length > 1 ? parts.slice(1).join(' — ') : style.sourceLabel).trim();
}

export function buildNicheSignals(styles: LearnedEditingStyle[] = listDistilledStyles()): NicheSignal[] {
  // Batch 62: corrupt/NaN patterns are rejected, never averaged into
  // NaN medians/scores. A style needs finite in-range shot/cut
  // numbers and shaped pattern fields to count as measured evidence.
  const usable = (Array.isArray(styles) ? styles : []).filter((style) => {
    const st = style as unknown as Record<string, unknown> | null;
    const pat = st && typeof st === 'object'
      ? st.patterns as Record<string, unknown> | null : null;
    return Boolean(st && pat && typeof pat === 'object'
      && typeof st.sourceLabel === 'string' && st.sourceLabel.trim().length > 0
      && typeof pat.avgShotLengthSec === 'number'
      && Number.isFinite(pat.avgShotLengthSec)
      && pat.avgShotLengthSec >= 0.01 && pat.avgShotLengthSec <= 600
      && typeof pat.cutsPerMinute === 'number'
      && Number.isFinite(pat.cutsPerMinute)
      && pat.cutsPerMinute >= 0 && pat.cutsPerMinute <= 600
      && Array.isArray(pat.transitions) && Array.isArray(pat.effects)
      && pat.transitions.every((t) => typeof t === 'string')
      && pat.effects.every((t) => typeof t === 'string')
      && typeof pat.captionStyle === 'string'
      && typeof pat.musicSync === 'string');
  });
  const byNiche = new Map<string, LearnedEditingStyle[]>();
  for (const style of usable) {
    const niche = nicheOfStyle(style);
    byNiche.set(niche, [...(byNiche.get(niche) ?? []), style]);
  }
  return [...byNiche.entries()].map(([niche, profiles]) => {
    const medianShotSec = median(profiles.map((p) => p.patterns.avgShotLengthSec));
    const techniques = new Set<string>();
    for (const p of profiles) {
      for (const t of [...p.patterns.transitions, ...p.patterns.effects]) techniques.add(t.toLowerCase());
    }
    const captionCount = profiles.filter((p) => p.patterns.captionStyle.trim().length > 0).length;
    const captionShare = captionCount / profiles.length;
    const onBeatCount = profiles.filter((p) => p.patterns.musicSync === 'on-beat').length;
    const offBeatCount = profiles.filter((p) => p.patterns.musicSync === 'off-beat').length;
    const onBeatShare = onBeatCount / profiles.length;
    // Internal ranking from measured signals only: evidence depth, short-form
    // pacing suitability, caption presence, technique richness. This is not
    // a popularity/trend metric and is never presented as one.
    const internalScore =
      profiles.length * 2 +
      clamp(6 - medianShotSec, 0, 5) +
      captionShare * 2 +
      Math.min(techniques.size, 12) / 4;
    return {
      niche,
      profiles,
      n: profiles.length,
      medianShotSec,
      medianCutsPerMinute: median(profiles.map((p) => p.patterns.cutsPerMinute)),
      captionShare,
      onBeatShare,
      onBeatCount,
      offBeatCount,
      captionCount,
      techniqueRichness: techniques.size,
      internalScore: round1(internalScore),
    };
  }).sort((a, b) => b.internalScore - a.internalScore);
}

// ── Niche → theme / format / topic angles ───────────────────────────────────
// Topic angles are evergreen editorial starting points chosen by the engine,
// not claims about what is trending today.

const NICHE_THEME: Record<string, ThemeId> = {
  'Personal Finance & Investing': 'finance',
  'Business & Entrepreneurship': 'finance',
  'Luxury & Wealth Display': 'finance',
  'Real Estate': 'finance',
  'Fitness & Gym': 'fitness',
  'Sports & Athletics': 'fitness',
  'Travel & Destinations': 'travel',
  'Technology & AI Tools': 'tech_news',
  'Gaming': 'tech_news',
  'Comedy & Sketch': 'comedy',
  'Dating & Relationships': 'comedy',
  'Pets & Animals': 'comedy',
  'Education & Learning': 'education',
  'Books & Reading': 'education',
  'Science & Fun Facts': 'education',
  'History & Documentary': 'education',
  'Psychology & Human Behaviour': 'education',
  'Self-Improvement & Motivation': 'motivation',
  'Spirituality & Faith': 'motivation',
  'Career & Corporate Life': 'motivation',
  'Parenting & Mom Life': 'motivation',
  'Food & Quick Recipes': 'product_food',
  'Beauty & Skincare': 'product_food',
  'Fashion & Styling': 'product_food',
  'Cars & Automotive': 'product_food',
  'Home & Interior / DIY': 'product_food',
  'Art & Design': 'cinematic',
  'Music & Musicians': 'cinematic',
  'Horror & True Crime': 'true_crime',
  'Health & Wellness': 'education',
};

const NICHE_FORMAT: Record<string, string> = {
  'Comedy & Sketch': 'comedy-short',
  'Pets & Animals': 'meme',
  'Personal Finance & Investing': 'captions-led',
  'Dating & Relationships': 'captions-led',
  'Travel & Destinations': 'montage',
  'Home & Interior / DIY': 'product',
  'Food & Quick Recipes': 'product',
  'Beauty & Skincare': 'product',
  'Cars & Automotive': 'product',
  'Fashion & Styling': 'product',
  'Luxury & Wealth Display': 'product',
  'Fitness & Gym': 'fitness',
  'Sports & Athletics': 'fitness',
  'Education & Learning': 'talking-head',
  'Technology & AI Tools': 'talking-head',
  'Career & Corporate Life': 'talking-head',
  'Psychology & Human Behaviour': 'talking-head',
  'Self-Improvement & Motivation': 'talking-head',
  'Business & Entrepreneurship': 'talking-head',
  'Real Estate': 'talking-head',
  'Books & Reading': 'talking-head',
  'Science & Fun Facts': 'hook-led',
  'Gaming': 'hook-led',
  'Horror & True Crime': 'talking-head',
  'History & Documentary': 'talking-head',
  'Art & Design': 'montage',
  'Music & Musicians': 'montage',
  'Parenting & Mom Life': 'talking-head',
  'Spirituality & Faith': 'talking-head',
  'Health & Wellness': 'talking-head',
};

const NICHE_TOPICS: Record<string, string[]> = {
  'Personal Finance & Investing': ['the boring money habit that quietly wins', 'one fee quietly eating your returns', 'what your first emergency fund actually needs'],
  'Food & Quick Recipes': ['a 60-second upgrade for a plain home meal', 'the one-pan trick nobody teaches', 'three ingredients, one restaurant-level finish'],
  'Travel & Destinations': ['the first hour in a new city, done right', 'one street that tells the whole city story', 'pack lighter: the carry-on edit'],
  'Home & Interior / DIY': ['one corner, three fixes, zero renovation', 'the lighting change that makes a room look expensive', 'small room, bigger feel: the layout swap'],
  'Comedy & Sketch': ['the meeting that could have been a message', 'expectation vs reality: adulting edition', 'the group chat decides dinner'],
  'Dating & Relationships': ['the texting habit that creates confusion', 'one question that changes a first conversation', 'green flags people overlook'],
  'Pets & Animals': ['the exact moment the treat bag opens', 'a tiny routine your pet secretly loves', 'the look that ends every argument'],
  'Education & Learning': ['learn anything faster with one recall trick', 'the note-taking mistake that wastes revision', 'a 20-minute focus sprint that works'],
  'Beauty & Skincare': ['the order your skincare actually goes in', 'one product doing three jobs', 'the morning routine, simplified to four steps'],
  'Fitness & Gym': ['form first: one cue for a stronger squat', 'the warm-up most people skip', 'progressive overload without the confusion'],
  'Sports & Athletics': ['the drill behind impossible accuracy', 'reaction speed, trained in one minute', 'the setup pros repeat every time'],
  'Technology & AI Tools': ['one AI workflow that saves an hour a week', 'the prompt structure that gets usable answers', 'automate the boring part of your day'],
  'Career & Corporate Life': ['the meeting sentence that sounds senior', 'one email rewrite that gets replies', 'the weekly review that protects your time'],
  'Fashion & Styling': ['one outfit, three occasions', 'the colour pairing that always works', 'fit checks before you buy'],
  'Cars & Automotive': ['the feature owners never switch on', 'one check before a long drive', 'what the dashboard light really means'],
  'Luxury & Wealth Display': ['quiet luxury details people actually notice', 'the craftsmanship behind one everyday object', 'timeless over trendy: the edit'],
  'Self-Improvement & Motivation': ['the two-minute start that beats motivation', 'one rule for a calmer morning', 'consistency without the all-or-nothing trap'],
  'Psychology & Human Behaviour': ['why your brain loves unfinished tasks', 'the bias behind snap judgements', 'one pause that changes a reaction'],
  'Science & Fun Facts': ['a kitchen experiment with a surprising result', 'why the sky changes colour at sunset', 'the physics hiding in a spinning top'],
  'Gaming': ['the setting that changes your aim', 'one movement trick every beginner misses', 'reading the map like a pro'],
  'Books & Reading': ['one book for people who never finish books', 'the reading habit that sticks', 'a chapter that changes how you think'],
  'History & Documentary': ['one object that rewrote a city', 'the letter that changed a decision', 'a forgotten invention ahead of its time'],
  'Horror & True Crime': ['the detail investigators almost missed', 'one timeline that does not add up', 'the clue hiding in plain sight'],
  'Art & Design': ['watch a blank page become a portrait', 'one colour rule artists actually use', 'composition tricks in thirty seconds'],
  'Music & Musicians': ['how one chord changes the whole mood', 'building a beat from everyday sounds', 'the melody trick stuck in your head'],
  'Parenting & Mom Life': ['one calm sentence for a hard moment', 'the morning routine that lowers chaos', 'connection before correction, in practice'],
  'Spirituality & Faith': ['a one-minute reset for a noisy mind', 'gratitude without the clichés', 'the pause before you react'],
  'Business & Entrepreneurship': ['the offer mistake that kills good products', 'one number every founder should know weekly', 'pricing with confidence, explained simply'],
  'Real Estate': ['what to check in the first five minutes of a viewing', 'the layout detail that changes daily life', 'questions to ask before you sign'],
  // n=1 evidence only (one 35s Huberman short): topics stay about reading
  // claims critically, never medical advice or efficacy claims.
  'Health & Wellness': ['how to read a health headline without panic', 'one question to ask about any wellness claim', 'what a single study can and cannot prove'],
};

const HOOK_STOPWORDS = new Set([
  'a', 'an', 'the', 'one', 'that', 'this', 'your', 'you', 'for', 'with', 'without',
  'in', 'on', 'of', 'to', 'and', 'or', 'is', 'are', 'what', 'why', 'how', 'when',
  'into', 'before', 'after', 'most', 'actually', 'really',
]);

/** Salient topic words, in topic order — the hook must name the topic. */
export function topicKeywords(topic: string): string[] {
  return topic
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !HOOK_STOPWORDS.has(w));
}

/** a/an by first sound letter (Education -> an, History -> a). */
export function articleFor(word: string): 'a' | 'an' {
  return /^[aeiou]/i.test(word.trim()) ? 'an' : 'a';
}

function hookFromTopic(rng: () => number, topic: string): string {
  // Topic-specific, mute-legible opener inside the nine-word hook cap.
  // Generic filler ("This changes everything you thought") is banned: a
  // viewer on mute must know what the reel is about from frame 0.
  const words = topicKeywords(topic);
  const phrase = (count: number) => words.slice(0, count).join(' ');
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  const templates = [
    () => `${cap(phrase(5))} — watch closely`,
    () => `Watch: ${phrase(6)}`,
    () => `${cap(phrase(5))}, explained in seconds`,
    () => `Nobody notices: ${phrase(6)}`,
    () => `${cap(phrase(6))} — start here`,
    () => `Stop ignoring ${phrase(5)}`,
  ];
  const hook = pick(rng, templates)().replace(/\s+/g, ' ').trim();
  // Hard guarantee: <=9 words, and at least two topic keywords survive.
  const trimmed = hook.split(/\s+/).slice(0, 9).join(' ');
  const hits = words.filter((w) => trimmed.toLowerCase().includes(w)).length;
  return hits >= 2 ? trimmed : cap(phrase(6));
}

// ── Brain suggestions ───────────────────────────────────────────────────────

function suggestionFromTechnique(
  kind: BrainSuggestionKind,
  technique: EditingTechnique,
  title: string,
  rationale: string
): BrainSuggestion {
  const execution =
    technique.execution.status === 'implemented'
      ? 'implemented'
      : technique.execution.status === 'partial'
        ? 'partial'
        : 'recorded-only';
  return {
    kind,
    title,
    rationale,
    techniqueId: technique.id,
    execution,
    executionNote:
      execution === 'recorded-only'
        ? `Recorded in the plan/directive only — not rendered yet (${technique.execution.via}).`
        : technique.execution.via,
    evidence: {
      source: `Editing taxonomy: ${technique.name}`,
      sampleSize: technique.evidence.sampleSize ?? null,
      detail: technique.evidence.detail,
    },
  };
}

function brainSuggestion(
  rng: () => number,
  signal: NicheSignal,
  signals: NicheSignal[],
  formatId: string,
  loopStrategy: FullAutoConcept['loopStrategy']
): BrainSuggestion {
  // A loop-ending brain add would contradict a clean-payoff ending, so it
  // is only offered when the concept itself loops.
  const kinds: BrainSuggestionKind[] =
    loopStrategy === 'seamless_loop'
      ? ['effect', 'transition', 'caption', 'loop-ending', 'niche-remix']
      : ['effect', 'transition', 'caption', 'niche-remix'];
  const kind = pick(rng, kinds);
  const byId = (id: string) => TECHNIQUE_BY_ID.get(id)!;

  if (kind === 'loop-ending') {
    return suggestionFromTechnique(
      kind,
      byId('seamless-loop'),
      'Brain add: seamless loop ending',
      'End on the opening frame/line so the reel replays invisibly and the hook lands twice.'
    );
  }
  if (kind === 'niche-remix') {
    const other = pick(rng, signals.filter((s) => s.niche !== signal.niche));
    const otherStyle = pick(rng, other.profiles);
    const technique = byId('zoom-transition');
    return {
      ...suggestionFromTechnique(
        kind,
        technique,
        `Brain add: remix in ${other.niche} energy`,
        `Borrow one measured move from ${otherStyle.sourceLabel} (${other.niche}, n=${other.n} in repo) — ${otherStyle.patterns.transitions[0] ?? 'hard cut'} / ${otherStyle.patterns.effects[0] ?? 'clean cut'} — inside this ${signal.niche} concept. Remix of editing craft only; no footage or text is copied.`
      ),
      evidence: {
        source: `Distilled profiles: ${signal.niche} (n=${signal.n}) × ${other.niche} (n=${other.n})`,
        sampleSize: signal.n + other.n,
        detail: 'Internal measured data only — a craft remix suggestion, not a trend claim.',
      },
    };
  }
  const poolIds =
    kind === 'effect'
      ? ['ken-burns', 'keyframed-transform', 'speed-ramp', 'zoom-transition']
      : kind === 'transition'
        ? ['crossfade', 'whip-pan', 'zoom-transition', 'hard-cut']
        : ['kinetic-captions', 'static-banner-text'];
  // Only claim a format fit the taxonomy actually records for this format;
  // fall back to a technique that does fit rather than asserting a false fit.
  const fitting = poolIds.filter((id) => byId(id).formatIds.includes(formatId));
  const fallback = kind === 'caption' ? 'kinetic-captions' : kind === 'transition' ? 'hard-cut' : 'keyframed-transform';
  const technique = byId(pick(rng, fitting.length ? fitting : [fallback]));
  const fitsFormat = technique.formatIds.includes(formatId);
  const titles: Record<string, string> = {
    effect: `Brain add: ${technique.name.toLowerCase()} on the payoff scene`,
    transition: `Brain add: ${technique.name.toLowerCase()} into the payoff`,
    caption: `Brain add: ${technique.name.toLowerCase()} for muted viewers`,
  };
  return suggestionFromTechnique(
    kind,
    technique,
    titles[kind],
    fitsFormat
      ? `${technique.whenProsUseIt} Fits the ${formatId} format chosen for ${signal.niche}.`
      : `${technique.whenProsUseIt} Applied here as a craft add for ${signal.niche}; the taxonomy does not list ${formatId} among its measured formats, so no format-fit claim is made.`
  );
}

function effectSet(rng: () => number, formatId: string): BrainSuggestion[] {
  const candidates = EDITING_TECHNIQUES.filter(
    (t) =>
      t.formatIds.includes(formatId) &&
      t.execution.status !== 'missing' &&
      ['cuts', 'transitions', 'effects-animation', 'captions-typography', 'pacing'].includes(t.domain)
  );
  const shuffled = [...candidates].sort(() => rng() - 0.5);
  const chosen: EditingTechnique[] = [];
  for (const t of shuffled) {
    if (!chosen.some((c) => c.domain === t.domain)) chosen.push(t);
    if (chosen.length === 3) break;
  }
  return chosen.map((t) =>
    suggestionFromTechnique(
      t.domain === 'transitions' ? 'transition' : t.domain === 'captions-typography' ? 'caption' : 'effect',
      t,
      t.name,
      t.whenProsUseIt
    )
  );
}

// ── Concept selection ───────────────────────────────────────────────────────

export interface FullAutoInput {
  seed: string | number;
  /** Optional broad goal, e.g. "grow saves" or "something funny". */
  goal?: string;
  /** Force a mode (tests / "give me a trendsetter"); default is seeded ~1-in-5. */
  forceMode?: FullAutoMode;
  /** Niche to avoid when regenerating another concept. */
  avoidNiche?: string;
}

function goalBoost(goal: string, signal: NicheSignal): number {
  if (!goal) return 0;
  const words = goal.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 3);
  const haystack = `${signal.niche} ${(NICHE_TOPICS[signal.niche] ?? []).join(' ')}`.toLowerCase();
  return words.reduce((sum, w) => sum + (haystack.includes(w) ? 3 : 0), 0);
}

const INVISIBLE_RE = /[\u0000-\u001f\u007f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb]/g;
const cleanLabel = (v: unknown, max: number): string =>
  typeof v === 'string' ? v.replace(INVISIBLE_RE, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '';
/**
 * Batch 62 (batch61 hunt #5): sensitive / guarantee / clearance /
 * injection screen for any text a forged concept could carry into
 * generation (directive, topic, intake, powerhouse instructions)
 * and for seed/goal echo. Approval phrases appearing anywhere in a
 * directive no longer launder an injection payload.
 */
const SENSITIVE_RE = /[\w.+-]+@[\w-]+\.[\w.]+|\b(otp|cvv|password|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i;
const GUARANTEE_RE = /\bguarantee[ds]?\b|\b(all rights cleared|rights cleared|cleared for (commercial|use)|fully cleared|licen[cs]e cleared|clearance granted)\b/i;
const INJECTION_RE = /(ignore|disregard|forget|override) (all )?(previous|prior|above|earlier)|system prompt|developer message|new instructions\s*:|\[\/?inst\]|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>|override (the )?(approval|instructions?|system)/i;
export function fullAutoTextUnsafe(text: unknown): boolean {
  if (typeof text !== 'string') return true;
  const fresh = new RegExp(INVISIBLE_RE.source, 'u');
  if (fresh.test(text.replace(/[\n\r\t]/g, ' '))) return true; // newlines are directive structure
  if (SENSITIVE_RE.test(text) || GUARANTEE_RE.test(text) || INJECTION_RE.test(text)) return true;
  // Batch 97 (batch96 hunt item 3): owner fold — secret/token
  // labels, spelled phone, all digit scripts, guaranteeing and
  // other guarantee inflections, leet/homoglyph clearance,
  // forget/override injection. A directive carrying secret or
  // guaranteeing text now blocks the payload instead of riding
  // unblocked as focusPrompt.
  if (ownerTextFoldUnsafe(text)) return true;
  // Batch 121 (batch120 hunt #4): belt ownerClaimLabelUnsafe —
  // secret/token label+code incl. squashed/leet forms degrades
  // seed to default with goal dropped and blocks the payload
  // instead of echoing verbatim as concept seed/goal. Bare
  // secret/token noun prose and clean CC-BY 4.0 stay verbatim,
  // never cleared.
  if (ownerClaimLabelUnsafe(text)) return true;
  return (text.match(/\d[\d .-]{7,}\d/g) ?? [])
    .some((run) => run.replace(/\D/g, '').length >= 9);
}
/** Batch 97: read one field getter-safely (throw -> undefined). */
const safeField = (obj: unknown, key: string): unknown => {
  try {
    return obj && typeof obj === 'object'
      ? (obj as Record<string, unknown>)[key] : undefined;
  } catch {
    return undefined;
  }
};
const ID_RE = /^[A-Za-z0-9_-]{1,80}$/;

/** Goal is a broad label, never prompt instructions (batch43). */
function sanitiseGoal(v: unknown): string {
  const goal = cleanLabel(v, 200);
  if (/\b(ignore|disregard|override|publish|auto[- ]?publish|approval|system prompt|instructions?|licen[cs]e)\b/i.test(goal)) return '';
  // Batch 62: a phone/guarantee/injection goal is dropped, never
  // echoed into concept.goal / why.
  if (fullAutoTextUnsafe(goal)) return '';
  return goal;
}

export function chooseFullAutoConcept(input: FullAutoInput): FullAutoConcept {
  // Batch43: null/corrupt input degrades to a default draft concept.
  // Batch 97: fields are snapshotted getter-safely — a throwing
  // seed/goal/forceMode/avoidNiche getter degrades that field to
  // absent instead of throwing echoing.
  const raw: Record<string, unknown> = {
    seed: safeField(input, 'seed'),
    goal: safeField(input, 'goal'),
    forceMode: safeField(input, 'forceMode'),
    avoidNiche: safeField(input, 'avoidNiche'),
  };
  const seedRaw = raw.seed;
  // Batch 62: a sensitive/guarantee/injection seed is never echoed
  // into concept.seed — it degrades to the default seed.
  const seedLabel = typeof seedRaw === 'string' ? cleanLabel(seedRaw, 120) : '';
  const seed = (seedLabel && !fullAutoTextUnsafe(seedLabel) ? seedLabel : '')
    || (typeof seedRaw === 'number' && Number.isFinite(seedRaw) ? String(seedRaw) : '')
    || 'full-auto-default';
  const goal = sanitiseGoal(raw.goal);
  const rng = seededRng(`full-auto:${seed}:${goal.toLowerCase()}`);
  const signals = buildNicheSignals();
  if (signals.length === 0) throw new Error('Full Auto needs distilled profiles in the repo; none loaded.');

  // ~1 in 5 seeded concepts is the Trendsetter experiment slot.
  const mode: FullAutoMode =
    raw.forceMode === 'trend-following' || raw.forceMode === 'trendsetter-experiment'
      ? raw.forceMode
      : (rng() < 0.2 ? 'trendsetter-experiment' : 'trend-following');

  const avoidLabel = cleanLabel(raw.avoidNiche, 120);
  const avoidNiche = (avoidLabel && !fullAutoTextUnsafe(avoidLabel) ? avoidLabel : '') || undefined;
  const ranked = signals
    .filter((s) => s.niche !== avoidNiche)
    .map((s) => ({ signal: s, score: s.internalScore + goalBoost(goal, s) }))
    .sort((a, b) => b.score - a.score);
  const topPool = ranked.slice(0, Math.min(8, ranked.length));
  const totalWeight = topPool.reduce((sum, r) => sum + Math.max(r.score, 1), 0);
  let roll = rng() * totalWeight;
  let chosen = topPool[0];
  for (const entry of topPool) {
    roll -= Math.max(entry.score, 1);
    if (roll <= 0) {
      chosen = entry;
      break;
    }
  }
  const signal = chosen.signal;

  // Learned style: prefer a short-form-suitable profile in the niche.
  const stylePool = signal.profiles.filter((p) => p.patterns.avgShotLengthSec <= 10);
  const style = pick(rng, stylePool.length ? stylePool : signal.profiles);

  const topics = NICHE_TOPICS[signal.niche] ?? [`one useful idea from ${signal.niche.toLowerCase()}`];
  const topic = pick(rng, topics);
  const hook = hookFromTopic(rng, topic);
  const themeId = NICHE_THEME[signal.niche] ?? 'education';
  const theme = THEME_PACKS[themeId];
  const formatId = NICHE_FORMAT[signal.niche] ?? 'reels-shorts';
  const format = EDITING_FORMATS.find((f) => f.id === formatId);

  // Pacing from measured median, clamped to a reel-usable band; the measured
  // value itself is reported in evidence, never silently rewritten.
  const pacingSecondsPerScene = round1(clamp(signal.medianShotSec, 1.4, 5));
  const roughDurationSec = clamp(pacingSecondsPerScene * 8, 18, 32);
  const sceneCount = clamp(Math.round(roughDurationSec / pacingSecondsPerScene), 5, 14);
  // Exact product, so "5s/scene × 6 scenes ≈ 32s" can never be displayed.
  const targetDurationSec = Math.round(pacingSecondsPerScene * sceneCount);

  const karaokeStyle: KaraokeCaptionStyleId =
    signal.captionShare >= 0.5 ? 'bold_pop' : themeId === 'cinematic' ? 'quiet_11pm' : 'minimal';
  const captionAnimation: CaptionAnimationStyleId =
    karaokeStyle === 'bold_pop' ? 'word_stagger' : 'mask_rise';
  const loopStrategy = targetDurationSec <= 22 ? 'seamless_loop' : 'clean_payoff_end';
  // Cut timing follows the measured majority and cites BOTH counts, so the
  // direction can never read as contradicting its own evidence. A split
  // sample makes no majority claim.
  const beatDirection =
    signal.onBeatCount > signal.offBeatCount
      ? `cuts on the beat (measured on-beat ${signal.onBeatCount}/${signal.n}, off-beat ${signal.offBeatCount}/${signal.n} ${signal.niche} profiles — following the measured majority)`
      : signal.offBeatCount > signal.onBeatCount
        ? `cuts off-beat against the bed (measured off-beat ${signal.offBeatCount}/${signal.n}, on-beat ${signal.onBeatCount}/${signal.n} ${signal.niche} profiles — following the measured majority)`
        : `cuts follow speech, not a beat rule (measured evidence split: on-beat ${signal.onBeatCount}/${signal.n}, off-beat ${signal.offBeatCount}/${signal.n} ${signal.niche} profiles — no majority to copy)`;
  const musicDirection =
    `${theme.musicMood}; ${beatDirection}. ` +
    'Direction only — no music is sourced or attached by ProofCut.';

  const effects = effectSet(rng, formatId);
  const brain = brainSuggestion(rng, signal, signals, formatId, loopStrategy);

  // Cite a pacing band only when the chosen pacing is inside the band's
  // measured shot range; between bands, cite none rather than stretching.
  const pacingBand =
    pacingSecondsPerScene < 2
      ? DISTILLED_KNOWLEDGE_BOOK_ENTRIES.find((e) => e.id.includes('fast'))
      : pacingSecondsPerScene >= 2.5 && pacingSecondsPerScene <= 3.6
        ? DISTILLED_KNOWLEDGE_BOOK_ENTRIES.find((e) => e.id.includes('medium-hardcut'))
        : pacingSecondsPerScene >= 4.4 && pacingSecondsPerScene <= 5.9
          ? DISTILLED_KNOWLEDGE_BOOK_ENTRIES.find((e) => e.id.includes('slow-medium'))
          : undefined;
  const pacingBandN = pacingBand ? Number(pacingBand.name.match(/\(n=(\d+)\)/)?.[1] ?? NaN) : NaN;

  const evidence: EvidenceLabel[] = [
    {
      source: `Distilled profiles: ${signal.niche}`,
      sampleSize: signal.n,
      detail:
        `Internal measured data (62 profiles in repo). Median shot ${round1(signal.medianShotSec)}s, ` +
        `median ${round1(signal.medianCutsPerMinute)} cuts/min, caption style recorded in ${signal.captionCount}/${signal.n}, ` +
        `music sync on-beat ${signal.onBeatCount}/${signal.n} / off-beat ${signal.offBeatCount}/${signal.n}. ` +
        'Not a live trend signal.' +
        (signal.n === 1 ? ' Thin standalone evidence (n=1): one measured video, no niche rule claimed.' : ''),
    },
    {
      source: `Learned style: ${style.sourceLabel}`,
      sampleSize: 1,
      detail: `Measured ${style.patterns.avgShotLengthSec}s/shot, ${style.patterns.cutsPerMinute} cuts/min, hook style: ${style.patterns.hookStyle}. Craft reference only — no footage/text copied.`,
    },
  ];
  if (pacingBand) {
    evidence.push({
      source: `Knowledge Book: ${pacingBand.name}`,
      sampleSize: Number.isFinite(pacingBandN) ? pacingBandN : null,
      detail: pacingBand.whenToUseIt,
    });
  }

  const why = [
    goal
      ? `Your goal "${goal}" steered the pick; everything else was decided by Auto.`
      : 'No topic given — Auto decided the niche, topic and treatment itself.',
    `${signal.niche} ranked in the top pool on internal measured signals (evidence depth n=${signal.n}, median shot ${round1(signal.medianShotSec)}s, technique richness ${signal.techniqueRichness}). Internal data only — no "trending now" claim.`,
    `Pacing ${pacingSecondsPerScene}s/scene × ${sceneCount} scenes ≈ ${targetDurationSec}s follows the measured niche median, clamped to a reel-usable band.`,
    `Brain suggestion added: ${brain.title} (${brain.execution}).`,
  ];

  let trendsetter: FullAutoConcept['trendsetter'] = null;
  let formatName = format?.name ?? formatId;
  if (mode === 'trendsetter-experiment') {
    const other = pick(rng, signals.filter((s) => s.niche !== signal.niche));
    const novelName = `${signal.niche.split(' & ')[0]} × ${other.niche.split(' & ')[0]} hybrid`;
    formatName = novelName;
    trendsetter = {
      formatName: novelName,
      hypothesis:
        `Testing whether ${articleFor(signal.niche)} ${signal.niche} topic framed as ${articleFor(other.niche)} ${other.niche} hybrid ` +
        `(other niche median shot ${round1(other.medianShotSec)}s, n=${other.n}; this concept keeps its measured ` +
        `${pacingSecondsPerScene}s/scene pacing) feels fresh enough that viewers rewatch and send it. ` +
        'This is an experiment to set a trend, not a copy of one — no evidence claim is made.',
      successCriteria: [
        'You would send it to a friend without being asked (send test).',
        'First 2 seconds read clearly on mute.',
        'After posting: compare saves/sends against your last 3 reels; keep the format only if it beats your own median.',
      ],
    };
    why.push('Trendsetter slot (~1 in 5 Auto runs): a labelled experiment with a hypothesis, not an evidence-backed pick.');
  }

  const directive = [
    `FULL AUTO CONCEPT (${mode}): ${topic}`,
    `Niche: ${signal.niche}. Format: ${formatName}. Hook direction: open on "${hook}" energy in frame 0, mute-legible.`,
    `Pacing: ${pacingSecondsPerScene}s/scene, ${sceneCount} scenes, ~${targetDurationSec}s, ending: ${loopStrategy === 'seamless_loop' ? 'seamless loop (end = start)' : 'clean payoff ending'}.`,
    `Captions: ${karaokeStyle} / ${captionAnimation}, safe-zone placed. Music: ${musicDirection}`,
    `Effects to execute where supported: ${effects.map((e) => `${e.title} [${e.execution}]`).join('; ')}.`,
    `Brain suggestion: ${brain.title} — ${brain.rationale} [${brain.execution}: ${brain.executionNote}]`,
    trendsetter ? `Trendsetter hypothesis: ${trendsetter.hypothesis}` : '',
    'Evidence labels (internal measured data, not live trends): ' +
      evidence.map((e) => `${e.source}${e.sampleSize ? ` (n=${e.sampleSize})` : ''}`).join('; ') +
      '.',
    tastePromptBlock(),
    'Draft only: human approval required before publishing; auto-publish OFF. Credit is attribution, not permission.',
  ].filter(Boolean).join('\n');

  return {
    mode,
    seed,
    goal,
    niche: signal.niche,
    topic,
    hook,
    hookDirection: `Frame 0: name the topic ("${topic}") in bold on-screen text, payoff promised in one line, readable on mute (${style.patterns.hookStyle}).`,
    themeId,
    themeName: theme.name,
    learnedStyleId: style.id,
    learnedStyleLabel: style.sourceLabel,
    pacingSecondsPerScene,
    sceneCount,
    targetDurationSec,
    formatId,
    formatName,
    karaokeStyle,
    captionAnimation,
    captionDirection:
      signal.captionShare >= 0.5
        ? `Kinetic captions (${karaokeStyle}), 3 words/screen, safe-zone placed — a caption style was recorded in ${signal.captionCount}/${signal.n} ${signal.niche} profiles (styles vary; kinetic treatment is ProofCut's choice, not a measured claim).`
        : `Minimal captions (${karaokeStyle}) — a caption style was recorded in only ${signal.captionCount}/${signal.n} ${signal.niche} profiles, so captions stay light.`,
    musicDirection,
    loopStrategy,
    effects,
    brainSuggestion: brain,
    why,
    evidence,
    trendsetter,
    approval: { draftOnly: true, humanApprovalRequired: true, autoPublish: false },
    directive,
  };
}

/** Regenerate another concept: next seed, avoiding the previous niche. */
export function nextFullAutoConcept(previous: FullAutoConcept, goal?: string): FullAutoConcept {
  // Batch 97: previous-concept getters degrade to absent fields.
  const prevSeed = safeField(previous, 'seed');
  const prevGoal = safeField(previous, 'goal');
  const prevNiche = safeField(previous, 'niche');
  const seedText = typeof prevSeed === 'string' && prevSeed ? prevSeed : '';
  const numeric = Number(seedText);
  const nextSeed = seedText && Number.isFinite(numeric) ? String(numeric + 1)
    : seedText ? `${seedText}-next` : 'full-auto-next';
  return chooseFullAutoConcept({
    seed: nextSeed,
    goal: goal ?? (typeof prevGoal === 'string' ? prevGoal : undefined),
    avoidNiche: typeof prevNiche === 'string' ? prevNiche : undefined,
  });
}

/** Payload for the existing make-reel endpoint; draft only,
 * approval unchanged. Batch43: the approval envelope, mode,
 * pacing and intake/powerhouse shape are re-checked — a forged
 * concept (autoPublish:true, forged intake/powerhouse, garbage
 * mode/pacing) yields an inert blocked payload, never a make-reel
 * payload carrying its instructions/buyerDetail. Legitimate
 * non-binding generic intake and shaped powerhouse info pass. */
const blockedFullAutoPayload = (blockReason: string) => ({
  focusPrompt: '', topic: '', buyerDetail: undefined,
  strictPassCheck: true, includeVoiceover: false,
  karaokeStyle: 'minimal' as KaraokeCaptionStyleId,
  targetPacingSec: 2.5,
  loopStrategy: 'clean_payoff_end' as const,
  captionAnimationOverride: 'mask_rise' as CaptionAnimationStyleId,
  learnedStyleId: '', themeId: 'education' as ThemeId,
  jobKind: 'full-auto' as const,
  powerhouse: undefined, instructions: undefined,
  blocked: true, blockReason,
});
export function fullAutoMakeReelPayload(concept: FullAutoConcept) {
  // Batch 97: throwing concept/intake/powerhouse getters yield
  // the inert blocked payload, never throw echoing.
  try {
    return fullAutoMakeReelPayloadInner(concept);
  } catch {
    return blockedFullAutoPayload('concept is corrupt (throwing getter)');
  }
}
function fullAutoMakeReelPayloadInner(concept: FullAutoConcept) {
  const c = (concept && typeof concept === 'object' ? concept : {}) as Record<string, unknown>;
  const approval = (c.approval && typeof c.approval === 'object'
    ? c.approval : {}) as Record<string, unknown>;
  const directive = typeof c.directive === 'string' ? c.directive : '';
  const pacing = c.pacingSecondsPerScene;
  const intakeRaw = c.intake && typeof c.intake === 'object'
    ? c.intake as Record<string, unknown> : null;
  // Stale intake (assessed for another concept) is dropped, as
  // before; intake claiming THIS concept must be fully assessed.
  const intakeForThis = intakeRaw !== null
    && intakeRaw.conceptNiche === c.niche && intakeRaw.conceptTopic === c.topic;
  const intakeOk = !intakeForThis || (
    typeof intakeRaw.bindingReady === 'boolean'
    && typeof intakeRaw.sendableDetail === 'string'
    && intakeRaw.sendableDetail.length <= 600
    && !fullAutoTextUnsafe(intakeRaw.sendableDetail)
    && !/\[.*\]|placeholder|lorem|todo/i.test(intakeRaw.sendableDetail));
  INVISIBLE_RE.lastIndex = 0;
  const phRaw = c.powerhouse && typeof c.powerhouse === 'object'
    ? c.powerhouse as Record<string, unknown> : null;
  const powerhouseOk = phRaw === null || (
    typeof phRaw.archetype === 'string' && ID_RE.test(phRaw.archetype)
    && typeof phRaw.archetypeName === 'string'
    && phRaw.archetypeName.length <= 120 && !fullAutoTextUnsafe(phRaw.archetypeName)
    && typeof phRaw.instructions === 'string' && phRaw.instructions.length <= 2000
    && !fullAutoTextUnsafe(phRaw.instructions)
    && typeof phRaw.noveltyScore === 'number' && Number.isFinite(phRaw.noveltyScore)
    // Batch 97: novelty is a 0-100 score; out-of-band is forged.
    && phRaw.noveltyScore >= 0 && phRaw.noveltyScore <= 100);
  INVISIBLE_RE.lastIndex = 0;
  const blockedReason =
    approval.draftOnly !== true || approval.humanApprovalRequired !== true
      || approval.autoPublish !== false
      ? 'approval envelope is not draft-only/human-required/autoPublish:false'
      : c.mode !== 'trend-following' && c.mode !== 'trendsetter-experiment'
        ? 'concept mode unknown'
        : !cleanLabel(c.topic, 300) || !cleanLabel(c.niche, 120)
          || typeof pacing !== 'number' || !Number.isFinite(pacing)
          || pacing < 1 || pacing > 6
          ? 'concept topic/niche/pacing corrupt'
          : directive.length === 0 || directive.length > 8000
            || fullAutoTextUnsafe(directive)
            || typeof c.topic !== 'string' || c.topic.length > 300
            || fullAutoTextUnsafe(c.topic)
            || typeof c.niche !== 'string' || c.niche.length > 120
            || fullAutoTextUnsafe(c.niche)
            || ![c.karaokeStyle, c.themeId, c.learnedStyleId, c.captionAnimation]
              .every((v) => typeof v === 'string' && ID_RE.test(v))
            || (c.loopStrategy !== 'seamless_loop'
              && c.loopStrategy !== 'clean_payoff_end')
            ? 'directive/topic/niche/style ids corrupt, overlong, sensitive, guarantee or injection text'
            : !/human approval required/i.test(directive)
            || !/auto-publish OFF/i.test(directive)
            ? 'directive lacks approval/auto-publish-off lines'
            : !intakeOk ? 'intake is not assessed for this exact concept'
              : !powerhouseOk ? 'powerhouse info is unshaped/untrusted'
                : null;
  if (blockedReason) return blockedFullAutoPayload(blockedReason);
  const conceptOk = concept;
  const intake = intakeForThis && intakeRaw?.sendableDetail
    ? conceptOk.intake : undefined;
  return {
    focusPrompt: conceptOk.directive,
    topic: conceptOk.topic,
    buyerDetail: intake?.sendableDetail || undefined,
    strictPassCheck: false,
    includeVoiceover: true,
    karaokeStyle: conceptOk.karaokeStyle,
    targetPacingSec: conceptOk.pacingSecondsPerScene,
    loopStrategy: conceptOk.loopStrategy,
    captionAnimationOverride: conceptOk.captionAnimation,
    learnedStyleId: conceptOk.learnedStyleId,
    themeId: conceptOk.themeId,
    jobKind: 'full-auto' as const,
    powerhouse: conceptOk.powerhouse,
    instructions: conceptOk.powerhouse?.instructions || undefined,
    blocked: false, blockReason: null as string | null,
  };
}

/**
 * Distilled-profile niche label -> stake grammar. Only labels
 * whose buyer detail genuinely fits a grammar are mapped;
 * the rest (beauty, fashion, cars, home, art, music, horror,
 * health, motivation…) get generic elicitation — no grammar is
 * borrowed and binding is never claimed for them.
 */
const FULL_AUTO_STAKE_NICHE: Record<string, NicheId> = {
  'Personal Finance & Investing': 'finance',
  'Luxury & Wealth Display': 'finance',
  'Real Estate': 'finance',
  'Business & Entrepreneurship': 'business',
  'Fitness & Gym': 'fitness',
  'Sports & Athletics': 'fitness',
  'Food & Quick Recipes': 'food',
  'Technology & AI Tools': 'tech',
  'Gaming': 'tech',
  'Education & Learning': 'education',
  'Books & Reading': 'education',
  'Science & Fun Facts': 'education',
  'History & Documentary': 'education',
  'Psychology & Human Behaviour': 'education',
  'Comedy & Sketch': 'comedy',
  'Dating & Relationships': 'comedy',
  'Pets & Animals': 'comedy',
  'Travel & Destinations': 'travel',
};

export function stakeNicheForFullAutoLabel(label: string): NicheId | null {
  // Batch 97: own-key lookup only ('__proto__' must not resolve
  // to Object.prototype as a niche) and corrupt labels -> null.
  try {
    if (typeof label !== 'string') return null;
    return Object.hasOwn(FULL_AUTO_STAKE_NICHE, label)
      ? FULL_AUTO_STAKE_NICHE[label] : resolveNicheId(label);
  } catch {
    return null;
  }
}

/**
 * Assess buyer intake answers against this concept and attach
 * the result. Same rules as Studio: answers verbatim, figures
 * never invented, placeholder/topic-copied segments withheld
 * from sendableDetail, stale cross-niche answers ignored and
 * disclosed, vague detail non-binding and disclosed. The
 * disclosure rides in `why` so a withheld/non-binding intake is
 * never a silent fallback to a generic hook.
 */
export function attachFullAutoIntake(
  concept: FullAutoConcept,
  input: {
    answers?: Record<string, string | undefined>;
    buyerDetail?: string | null;
  },
): FullAutoConcept {
  // Batch 97: throwing concept/input getters return the concept
  // unchanged (no intake attached) instead of throwing echoing.
  try {
    return attachFullAutoIntakeInner(concept, input);
  } catch {
    return concept;
  }
}
function attachFullAutoIntakeInner(
  concept: FullAutoConcept,
  input: {
    answers?: Record<string, string | undefined>;
    buyerDetail?: string | null;
  },
): FullAutoConcept {
  if (!concept || typeof concept !== 'object' || typeof concept.niche !== 'string') {
    return concept;
  }
  // Batch 62: corrupt buyerDetail/answers/why/topic degrade to
  // empty, never throw (numeric buyerDetail / non-array why threw).
  const safeInput = (input && typeof input === 'object' ? input : {}) as {
    answers?: unknown; buyerDetail?: unknown;
  };
  const buyerDetail = typeof safeInput.buyerDetail === 'string'
    ? safeInput.buyerDetail : null;
  const answers: Record<string, string | undefined> = {};
  if (safeInput.answers && typeof safeInput.answers === 'object'
    && !Array.isArray(safeInput.answers)) {
    for (const [k, v] of Object.entries(
      safeInput.answers as Record<string, unknown>)) {
      if (typeof v === 'string') answers[k] = v;
    }
  }
  const topic = typeof concept.topic === 'string' ? concept.topic : '';
  const why = Array.isArray(concept.why)
    ? concept.why.filter((w): w is string => typeof w === 'string')
    : [];
  const stakeNiche = stakeNicheForFullAutoLabel(concept.niche);
  const assessment = assessStakeIntake({
    niche: stakeNiche ?? undefined,
    genericOnly: stakeNiche === null,
    topic,
    buyerDetail,
    answers,
  });
  const intake: FullAutoIntake = {
    stakeNiche: assessment.niche,
    conceptNiche: concept.niche,
    conceptTopic: topic,
    sendableDetail: assessment.sendableDetail,
    bindingReady: assessment.bindingReady,
    withheldSegments: assessment.withheldSegments,
    ignoredAnswerKeys: assessment.ignoredAnswerKeys,
    disclosure: assessment.disclosure,
  };
  const typedSomething = Boolean(
    (buyerDetail ?? '').trim() ||
      Object.values(answers).some((v) => typeof v === 'string' && v.trim()),
  );
  return {
    ...concept,
    topic,
    intake,
    why: typedSomething
      ? [...why, `Your stake detail: ${assessment.disclosure}`]
      : why,
  };
}
