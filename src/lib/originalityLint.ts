/**
 * Originality lint + originality prompt blocks (batch 3, lane D, 12 Dec 2026).
 *
 * Why: critique scored hook 2/10 and originality 1/10 — scripts were safe,
 * generic listicles ("7 reasons savings lose value") that any template could
 * produce. This module is the deterministic counterweight:
 *
 * - lintOriginality: stock-phrase detection (paraphrase-safe patterns),
 *   safe-generic claim detection, specificity check, stance check. Score
 *   0–10 with disclosed components. Every flag carries a concrete repair
 *   directive for the regeneration prompt.
 * - Honesty rule (non-negotiable): missing specifics are flagged as
 *   "needs buyer input" with a clearly marked placeholder. Nothing here
 *   invents a number, result, or story to satisfy the lint — a placeholder
 *   the buyer fills beats a fabricated specific every time.
 * - Prompt blocks that force originality upstream instead of only policing
 *   it downstream: creative cocktail (topic × unrelated domain), personal
 *   anchoring (buyer's own number/mistake/result), format-remix twist
 *   (borrow structure, name the twist).
 *
 * Pure and deterministic: no I/O, no randomness (seeded hash only).
 * The score is a heuristic craft read, not an engagement prediction.
 */
import { normalizeDigitScripts, stripInvisibleControls } from './proofCard';
import {
  ownerClaimLabelUnsafe, ownerDigitPhoneHit,
} from './ownerTextFold';
import { assessHookOriginality } from './hookOriginalityGate';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface OriginalityInput {
  hook?: string;
  title?: string;
  /** Spoken/script lines in order (voiceover lines, not captions). */
  lines: string[];
  /**
   * Batch 6: buyer-supplied lived detail (their scene/number/mistake).
   * When present, the concrete scene must be sourced from it — a vivid
   * first-person scene that does not use it is flagged as unsourced,
   * never silently presented as the buyer's real moment.
   */
  buyerDetail?: string;
  /** Alias/supplement: multiple supplied details, checked together. */
  suppliedDetails?: string[];
  /**
   * Batch 13C: post-sourcing visual evidence, supplied only when the
   * scenes actually rendered that way. B11-live originality rose
   * 2 -> 4 with a proof card (buyer figures) + vision-verified
   * premise clip together, but this lint was text-only and credited
   * neither — the combination the judge rewarded was invisible to
   * the deterministic read. Credit lands inside the specificity
   * component cap (max unchanged): proof card 0.3 (buyer's own
   * figures shown), premise clip 0.3 (vision-verified premise
   * footage; licence still unknown, never upgraded), both together
   * +0.2 combination. Absent input = no credit, exactly as before;
   * script-stage lints (pre-sourcing) must not pass this.
   */
  visualEvidence?: {
    proofCardScenes: number;
    /** Vision-verified premise scenes only — never title-matched. */
    premiseScenes: number;
    totalScenes: number;
  };
}

/** Batch 13C visual-evidence credit weights (inside specificity cap). */
export const ORIGINALITY_PROOF_CARD_CREDIT = 0.3;
export const ORIGINALITY_PREMISE_CREDIT = 0.3;
export const ORIGINALITY_PROOF_PREMISE_COMBO_CREDIT = 0.2;

export type OriginalityFlagCode =
  | 'stock_phrase'
  | 'generic_claim'
  | 'missing_specifics'
  | 'no_stance'
  | 'no_body_stance'
  | 'no_body_mechanism'
  | 'neutral_summary'
  | 'topic_not_verdict'
  | 'generic_hook'
  | 'no_enemy_or_myth'
  | 'enemy_or_myth_too_late'
  | 'no_concrete_scene'
  | 'scene_placeholder_unfilled'
  | 'scene_not_sourced_from_buyer_detail'
  | 'duplicate_lines'
  | 'insufficient_evidence'
  | 'invalid_visual_evidence'
  | 'empty_script';

export interface OriginalityFlag {
  code: OriginalityFlagCode;
  severity: 'warn' | 'fail';
  /** 'hook' | 'title' | 'line 3' | 'script' */
  where: string;
  excerpt: string;
  message: string;
  /** Concrete rewrite instruction for the regeneration prompt. */
  repair: string;
}

export interface BuyerInputNeed {
  where: string;
  claim: string;
  /** What to ask the buyer for, in plain language. */
  ask: string;
  /** Placeholder to leave in the script until the buyer supplies it. */
  placeholder: string;
}

export interface OriginalityComponent {
  score: number;
  max: number;
  evidence: string;
}

export interface OriginalityResult {
  /** 0–10, sum of the disclosed components below. */
  score: number;
  maxScore: 10;
  components: {
    stockPhrases: OriginalityComponent;
    specificity: OriginalityComponent;
    stance: OriginalityComponent;
    genericClaims: OriginalityComponent;
  };
  flags: OriginalityFlag[];
  needsBuyerInput: BuyerInputNeed[];
  /** Deduped repair directives, ready to paste into a regeneration prompt. */
  repairDirectives: string[];
  counts: {
    /** Unique script lines after duplicate-evidence dedupe (batch 34). */
    lines: number;
    /** Duplicate lines removed before scoring; repeats earn nothing. */
    duplicateLinesRemoved: number;
    claimLines: number;
    anchoredClaimLines: number;
    genericClaimLines: number;
    stockPhraseHits: number;
    stanceMarkers: number;
    /** Batch 5 stance-first measures (see lineStance). */
    verdictLines: number;
    enemyOrMythLines: number;
    concreteSceneLines: number;
    /** Batch 6: strict lived-scene lines (place/moment/action/object). */
    livedSceneLines: number;
    /** Batch 6: lines carrying an unfilled [YOUR SCENE: …] placeholder. */
    placeholderSceneLines: number;
    /** Batch 6: 1 when enemy/myth is named in hook or point 1, else 0. */
    earlyEnemyOrMyth: number;
    /** 21 Dec: stance/mechanism found in script BODY lines (title excluded). */
    bodyStanceLines: number;
    bodyMechanismLines: number;
    /** Batch 13C: visual evidence supplied post-sourcing (0 when absent). */
    proofCardScenes: number;
    premiseScenes: number;
    /** Credit actually applied inside specificity (0 when absent/capped). */
    visualEvidenceCredit: number;
  };
  /** Batch 6 concrete-scene requirement verdict (one lived scene per reel). */
  sceneRequirement: ConcreteSceneRequirement;
  /** Batch 6 enemy/myth placement verdict (hook or point 1). */
  enemyMythRequirement: EnemyMythRequirement;
  /** 21 Dec body stance+mechanism gate (title/hook alone never passes). */
  bodyGate: BodyStanceMechanismAssessment;
  label: string;
}

const LABEL =
  'Deterministic originality lint (stock phrases / specificity / stance / generic claims) — a craft read, not an engagement prediction. Missing specifics need buyer input; never invent them.';

// ---------------------------------------------------------------------------
// Stock phrases — paraphrase-safe patterns over normalised text
// (lowercase, apostrophes stripped, punctuation -> space). Patterns use
// flexible slots so rewordings ("in this fast paced world we live in",
// "unlocking your true potential") still hit.
// ---------------------------------------------------------------------------

export interface StockPhrasePattern {
  id: string;
  label: string;
  category: 'hype' | 'filler_opener' | 'vague_promise' | 'guru_speak' | 'cta_beg';
  pattern: RegExp;
}

// Batch 57 source fix (batch56 hunt item 2): entries were mutable —
// rewriting a pattern stuck and silently changed every later lint.
// Deep-frozen: array, each entry, and each RegExp.
export const STOCK_PHRASE_PATTERNS: readonly StockPhrasePattern[] = Object.freeze(([
  // Filler openers
  { id: 'fast_paced_world', label: "in today's fast-paced world", category: 'filler_opener', pattern: /\bin (today s|todays|this|our|the) (fast paced|busy|modern|digital|competitive) world\b/ },
  { id: 'world_we_live_in', label: 'the world we live in today', category: 'filler_opener', pattern: /\bworld we live in\b/ },
  { id: 'more_important_than_ever', label: 'more important than ever', category: 'filler_opener', pattern: /\bmore (important|relevant|crucial) than ever\b/ },
  { id: 'in_this_video', label: 'in this video I will', category: 'filler_opener', pattern: /\bin this (video|reel) (i|we) (will|are going|want)\b/ },
  { id: 'hey_guys', label: 'hey guys welcome back', category: 'filler_opener', pattern: /\b(hey|hi|hello) (guys|everyone|friends)\b|\bwelcome back to\b/ },
  { id: 'lets_dive_in', label: "let's dive in", category: 'filler_opener', pattern: /\blet s (dive|jump) (in|into|right in)\b|\bwithout further ado\b/ },
  { id: 'at_the_end_of_the_day', label: 'at the end of the day', category: 'filler_opener', pattern: /\bat the end of the day\b/ },
  { id: 'when_it_comes_to', label: 'when it comes to', category: 'filler_opener', pattern: /\bwhen it comes to\b/ },
  // Hype
  { id: 'game_changer', label: 'game-changer', category: 'hype', pattern: /\bgame ?changer\b|\bgame changing\b/ },
  { id: 'unlock_potential', label: 'unlock your potential', category: 'hype', pattern: /\bunlock\w* (your|the|its|their) (true |full |hidden )?(potential|power|success|greatness)\b/ },
  { id: 'level_up', label: 'level up your', category: 'hype', pattern: /\blevel up (your|the)\b|\btake (it|your \w+) to the next level\b/ },
  { id: 'skyrocket', label: 'skyrocket', category: 'hype', pattern: /\bskyrocket\w*\b|\bsupercharg\w+\b|\bunleash\w*\b/ },
  { id: 'crush_goals', label: 'crush your goals', category: 'hype', pattern: /\bcrush (your|those|the) goals\b|\bsmash (your|those) goals\b/ },
  { id: 'transform_life', label: 'transform your life', category: 'hype', pattern: /\btransform\w* (your|their) (life|finances|body|future|mindset)\b/ },
  { id: 'mind_blowing', label: 'mind-blowing / you won\'t believe', category: 'hype', pattern: /\bmind ?blowing\b|\byou won t believe\b|\bshocking (truth|secret|result)\b/ },
  { id: 'secret_hack', label: 'secret hack / nobody tells you', category: 'hype', pattern: /\bsecret (hack|trick|formula|method)\b|\bhack (that|to) (nobody|no one)\b/ },
  // Vague promises / filler claims
  { id: 'most_people_dont_know', label: "most people don't know", category: 'vague_promise', pattern: /\bmost people (don t|do not|never|have no idea|dont)\b|\bmost people (don t know|have no idea)\b/ },
  { id: 'nobody_talks_about', label: 'nobody talks about', category: 'vague_promise', pattern: /\b(nobody|no one) (talks about|tells you|is talking about)\b/ },
  { id: 'everything_you_know_wrong', label: 'everything you know is wrong', category: 'vague_promise', pattern: /\beverything you (know|thought|believe) (about \w+ )?is wrong\b/ },
  { id: 'small_steps_big', label: 'small steps lead to big changes', category: 'vague_promise', pattern: /\bsmall (steps|actions|changes|habits) (today )?(can |will )?(lead to|create|make) (big|huge|massive)\b/ },
  { id: 'journey_not_destination', label: "it's a journey, not a destination", category: 'vague_promise', pattern: /\b(journey|marathon) not a (destination|sprint)\b|\bit s not a sprint\b/ },
  { id: 'key_to_success', label: 'the key to success', category: 'vague_promise', pattern: /\bthe (key|secret) to (success|wealth|happiness|growth)\b/ },
  { id: 'financial_freedom', label: 'achieve financial freedom', category: 'vague_promise', pattern: /\b(achieve|reach|unlock|gain) (true )?financial freedom\b/ },
  { id: 'passive_income_dream', label: 'passive income while you sleep', category: 'vague_promise', pattern: /\b(make|earn\w*) money (while you sleep|in your sleep)\b|\bpassive income (stream|machine)\b/ },
  { id: 'work_smarter', label: 'work smarter, not harder', category: 'vague_promise', pattern: /\bwork smarter not harder\b/ },
  { id: 'consistency_is_key', label: 'consistency is key', category: 'vague_promise', pattern: /\bconsistency is (the )?key\b|\bstay consistent and\b/ },
  { id: 'invest_wisely', label: 'invest wisely / make smart choices', category: 'vague_promise', pattern: /\b(invest|spend|choose|plan) wisely\b|\bmake (smart|wise|informed) (choices|decisions)\b/ },
  { id: 'future_self', label: 'your future self will thank you', category: 'vague_promise', pattern: /\byour future self will thank you\b|\bthank yourself later\b/ },
  { id: 'start_early_compound', label: 'the best time to start was yesterday', category: 'vague_promise', pattern: /\bbest time to (start|plant|invest) was\b/ },
  // Guru speak
  { id: 'mindset_shift', label: 'mindset shift', category: 'guru_speak', pattern: /\bmindset (shift|hack|reset)\b|\bshift your mindset\b/ },
  { id: 'abundance_mindset', label: 'abundance / scarcity mindset', category: 'guru_speak', pattern: /\b(abundance|scarcity|growth|fixed) mindset\b/ },
  { id: 'manifest', label: 'manifest your', category: 'guru_speak', pattern: /\bmanifest\w* (your|the|abundance|wealth|success)\b/ },
  { id: 'hustle_grind', label: 'hustle and grind', category: 'guru_speak', pattern: /\b(hustle|grind) (culture|harder|every day|mode)\b|\brise and grind\b/ },
  { id: 'thought_leader', label: 'thought leader / disrupt the industry', category: 'guru_speak', pattern: /\bthought leader\w*\b|\bdisrupt\w* the (industry|market|space)\b/ },
  { id: 'leverage_synergy', label: 'leverage synergies / move the needle', category: 'guru_speak', pattern: /\bleverage (synerg\w+|your network)\b|\bmove the needle\b|\blow hanging fruit\b/ },
  { id: 'journey_entrepreneur', label: 'entrepreneurial journey', category: 'guru_speak', pattern: /\b(entrepreneurial|fitness|financial|wellness) journey\b|\bmy journey (to|towards)\b/ },
  { id: 'empower', label: 'empower you to', category: 'guru_speak', pattern: /\bempower\w* (you|yourself|people|women|creators) to\b/ },
  { id: 'holistic_approach', label: 'holistic approach', category: 'guru_speak', pattern: /\bholistic (approach|solution|view)\b|\bcomprehensive (guide|solution|approach)\b/ },
  { id: 'delve', label: 'delve into / tapestry / landscape of', category: 'guru_speak', pattern: /\bdelve (into|deeper)\b|\btapestry of\b|\b(ever evolving|ever changing) landscape\b/ },
  // CTA begging
  { id: 'follow_for_more', label: 'follow for more', category: 'cta_beg', pattern: /\bfollow (me )?for more\b|\blike and subscribe\b|\bsmash that (like|follow)\b/ },
  { id: 'watch_till_end', label: 'watch till the end', category: 'cta_beg', pattern: /\bwatch (till|until|to) the end\b|\bwait (till|until|for) the end\b/ },
  { id: 'comment_below', label: 'let me know in the comments', category: 'cta_beg', pattern: /\blet me know in the comments\b|\bdrop a comment below\b/ },
] as StockPhrasePattern[]).map((entry) => Object.freeze({
  ...entry, pattern: Object.freeze(entry.pattern) as RegExp,
})));

// ---------------------------------------------------------------------------
// Lexicons
// ---------------------------------------------------------------------------

/** Abstract nouns: claims built only from these say nothing checkable. */
const ABSTRACT_NOUNS = new Set(
  (
    'success potential growth value future wealth freedom confidence productivity mindset journey ' +
    'opportunity opportunities results result risk risks importance quality habit habits goal goals ' +
    'power impact change changes difference progress happiness health wellness lifestyle discipline ' +
    'consistency knowledge wisdom strategy strategies approach approaches factor factors aspect aspects ' +
    'benefit benefits advantage advantages challenge challenges solution solutions outcome outcomes ' +
    'performance efficiency effectiveness stability security comfort convenience experience experiences ' +
    'purchasing inflation diversification portfolio returns return interest principle principles ' +
    'concept concepts idea ideas thing things way ways stuff part parts side sides level levels ' +
    'area areas field fields world life lives people person everyone everything something anything'
  ).split(' ')
);

/**
 * Concrete nouns: things a camera could point at or a receipt could show.
 * Deliberately excludes topic vocabulary (money, savings, account, content,
 * video) — naming the topic is not specificity.
 */
const CONCRETE_NOUNS = new Set(
  (
    'rent landlord tenant receipt bill bills invoice salary slip payslip passbook cheque cash coins ' +
    'wallet purse pocket kitchen table chair desk bed door window phone laptop charger cable battery ' +
    'bus train auto rickshaw bike car petrol diesel ticket platform station road street market shop ' +
    'stall vendor customer client boss manager office meeting email message screenshot notification ' +
    'app screen button password login form document certificate degree exam marks notebook pen paper ' +
    'book page chapter video camera tripod microphone light shadow mirror photo album frame poster ' +
    'shoes shirt dress bag backpack helmet gloves rain umbrella mud dust sweat gym weights ' +
    'dumbbell treadmill protein eggs rice dal roti tea coffee cup plate fridge stove sink bathroom ' +
    'shower toothbrush soap towel hair skin face hands feet knee shoulder doctor hospital ' +
    'medicine tablet prescription blood pressure fever mother father brother sister friend neighbour ' +
    'teacher student classroom school college hostel roommate landlord deposit advance loan emi ' +
    'premium policy claim bank branch queue counter clerk signature stamp seal envelope parcel ' +
    'delivery box label sticker price tag discount coupon offer sale festival wedding birthday ' +
    'match cricket bat ball wicket stadium crowd whistle referee trophy medal certificate trophy'
  ).split(' ')
);

const NUMBER_WORDS: Record<string, true> = Object.fromEntries(
  'one two three four five six seven eight nine ten eleven twelve twenty thirty forty fifty hundred thousand lakh crore million'.split(' ').map((w) => [w, true])
);
const UNIT_WORDS = new Set(
  'rupees rupee lakh lakhs crore crores dollars percent months month years year weeks week days day hours hour minutes minute seconds km kg grams litres followers subscribers views likes comments clients customers orders sales marks points times'.split(' ')
);
const MONTHS_WEEKDAYS = new Set(
  'january february march april may june july august september october november december monday tuesday wednesday thursday friday saturday sunday'.split(' ')
);
const FIRST_PERSON_PAST = new Set(
  'paid lost kept moved checked quit spent earned failed tried sold bought borrowed lent signed submitted applied waited walked ran sat stood woke slept ate drank wrote read filmed edited posted deleted blocked called messaged asked told showed hid broke fixed built started stopped left joined missed forgot remembered noticed realised realized learned'.split(' ')
);
const VAGUE_QUANTIFIERS = /\b(many|most|often|usually|generally|typically|almost everyone|everyone|nobody|always|never|various|several|certain|some people)\b/i;
const HEDGES = /\b(may|might|could|can help|helps to|tend to|tends to|in some cases|to some extent)\b/i;
const CTA_LINE = /\b(follow|subscribe|comment|share this|save this|dm me|link in bio)\b/i;

// ---------------------------------------------------------------------------
// Normalisation + anchor detection
// ---------------------------------------------------------------------------

function normalise(text: string): string {
  return ` ${String(text ?? '')
    .toLowerCase()
    .replace(/['’]/g, ' ')
    .replace(/[^a-z0-9₹$%]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()} `;
}

function words(text: string): string[] {
  return normalise(text).trim().split(/\s+/).filter(Boolean);
}

export interface AnchorHit {
  kind: 'number' | 'proper_noun' | 'concrete_noun' | 'time_place' | 'quoted' | 'personal_event';
  text: string;
}

/** Concrete anchors in one line: the checkable details a generic script lacks. */
export function concreteAnchors(line: string): AnchorHit[] {
  // Batch 103: screened line earns no anchors and echoes none —
  // a secret/token code is not a supplied number anchor.
  if (typeof line !== 'string' || buyerDetailTainted(line)) return [];
  // Batch 44A: bracket-placeholder text earns no anchors, invisible
  // controls are stripped, and Devanagari/Bengali/Odia figures count
  // as number anchors (specificity measured, not silently zero).
  const raw = stripInvisibleControls(typeof line === 'string' ? line : '')
    .replace(/\[[^\]]*\]|\{[^}]*\}/g, ' ');
  const hits: AnchorHit[] = [];
  const seen = new Set<string>();
  const add = (kind: AnchorHit['kind'], text: string) => {
    const key = `${kind}:${text.toLowerCase()}`;
    if (!seen.has(key)) {
      seen.add(key);
      hits.push({ kind, text });
    }
  };

  // Numbers with units / currency / percent (bare list numbers "7 reasons"
  // do NOT count — enumeration is structure, not specificity).
  for (const m of normalizeDigitScripts(raw).matchAll(/[₹$]\s?[\d,]+(?:\.\d+)?|\d+(?:\.\d+)?\s?%|\d+(?:\.\d+)?\s?(?:lakh|crore|thousand|million|rupees?|months?|years?|weeks?|days?|hours?|minutes?|seconds?|km|kg|followers?|views?|clients?|orders?|marks?)\b/gi)) {
    add('number', m[0].trim());
  }
  for (const m of raw.matchAll(/[₹$]\s?[\p{Nd},]+(?:\.[\p{Nd}]+)?|[\p{Nd}][\p{Nd},]*(?:\.[\p{Nd}]+)?\s?(?:रुपये|रुपया|प्रतिशत|महीने|साल|दिन|घंटे|টাকা|ଟଙ୍କା)/gu)) {
    add('number', m[0].trim());
  }
  const ws = words(raw);
  for (let i = 0; i < ws.length; i++) {
    if (NUMBER_WORDS[ws[i]] && ws[i + 1] && UNIT_WORDS.has(ws[i + 1])) {
      add('number', `${ws[i]} ${ws[i + 1]}`);
    }
    if (CONCRETE_NOUNS.has(ws[i])) add('concrete_noun', ws[i]);
    if (MONTHS_WEEKDAYS.has(ws[i])) add('time_place', ws[i]);
    if ((ws[i] === 'i' || ws[i] === 'we') && ws[i + 1] && FIRST_PERSON_PAST.has(ws[i + 1])) {
      add('personal_event', `${ws[i]} ${ws[i + 1]}`);
    }
  }
  // Time-of-day / dated moments.
  for (const m of raw.matchAll(/\b\d{1,2}(?::\d{2})?\s?(?:am|pm)\b|\blast (night|week|month|year|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b|\byesterday\b/gi)) {
    add('time_place', m[0].trim());
  }
  // Proper nouns: capitalised mid-sentence words and acronyms (UPI, FD, EMI).
  const rawWords = raw.split(/\s+/).filter(Boolean);
  rawWords.forEach((w, i) => {
    const clean = w.replace(/[^A-Za-z]/g, '');
    if (/^[A-Z]{2,5}$/.test(clean)) add('proper_noun', clean);
    else if (i > 0 && /^[A-Z][a-z]+$/.test(clean) && !MONTHS_WEEKDAYS.has(clean.toLowerCase())) {
      add('proper_noun', clean);
    }
  });
  // Quoted speech is a scene, not a summary.
  const quoted = raw.match(/["“]([^"”]{4,})["”]/);
  if (quoted) add('quoted', quoted[1].slice(0, 40));
  return hits;
}

function abstractCount(line: string): number {
  return words(line).filter((w) => ABSTRACT_NOUNS.has(w)).length;
}

function isClaimLine(line: string): boolean {
  const ws = words(line);
  if (ws.length < 4) return false;
  if (CTA_LINE.test(line) && ws.length <= 8) return false;
  if (line.trim().endsWith('?')) return false;
  // Reel lines are short assertions: a declarative line of 4+ words is
  // making a claim whether or not it uses a modal/copula ("My landlord
  // raised the rent in March" asserts as much as "rent is rising").
  // Counting only modal-verb lines let narrative scripts dodge the
  // specificity check entirely.
  return true;
}

/** A claim with no anchor and abstract/vague/hedged wording = safe-generic. */
function isGenericClaim(line: string): boolean {
  if (concreteAnchors(line).length > 0) return false;
  if (abstractCount(line) >= 1 || VAGUE_QUANTIFIERS.test(line) || HEDGES.test(line)) return true;
  // A stock-phrase line with no anchor ("hey guys, welcome back…") is
  // filler even when it contains no abstract nouns.
  const norm = normalise(line);
  return STOCK_PHRASE_PATTERNS.some((sp) => sp.pattern.test(norm));
}

// ---------------------------------------------------------------------------
// Stance detection
// ---------------------------------------------------------------------------

const STANCE_MARKERS: { id: string; label: string; pattern: RegExp }[] = [
  { id: 'first_person_position', label: 'first-person position', pattern: /\b(i|we) (stopped|quit|refuse|don t|do not|never|always|was wrong|learned|decided|moved|kept|paid|lost)\b|\bmy (rule|mistake|take|money|rent|landlord)\b/i },
  { id: 'verdict_imperative', label: 'verdict imperative (stop/never/skip)', pattern: /\b(stop|never|quit|skip|avoid|don t|do not) (calling|doing|paying|buying|posting|waiting|trusting|leaving|keeping|chasing|copying|starting|using|believing|following)?\b/i },
  { id: 'contrast_verdict', label: 'contrast verdict (not X, it is Y)', pattern: /\bnot [^.,;]{2,40}[.,;] (it s|its|that s|but)\b|\bwas not [^.,;]{2,40}[.,;] it was\b|\bsafe for [^.,;]+, not for\b/i },
  { id: 'named_actor', label: 'named actor with motive', pattern: /\b(banks?|landlords?|platforms?|apps?|brands?|agencies|employers?|colleges?|coaches) (counts? on|wants?|needs?|hopes?|profits?|earns?|charges?|takes?)\b/i },
  { id: 'evaluative_verdict', label: 'evaluative verdict (trap/wrong/backwards)', pattern: /\b(is|was) (a trap|wrong|backwards|a lie|broken|the mistake|the problem)\b|\bthat was the mistake\b/i },
  { id: 'commitment_rule', label: 'commitment / personal rule', pattern: /\b(my rule is|i never|i always|from now on|never again|i d rather|i would rather)\b/i },
];

const NEUTRAL_MARKERS: { id: string; label: string; pattern: RegExp }[] = [
  { id: 'several_factors', label: 'several factors', pattern: /\b(several|various|many|different) (factors|reasons|aspects|things) (to consider|matter|play)\b/i },
  { id: 'it_depends', label: 'it depends', pattern: /\bit (really )?depends\b|\bdepends on (your|the) (situation|goals|circumstances)\b/i },
  { id: 'both_sides', label: 'both sides / pros and cons', pattern: /\bboth sides\b|\bpros and cons\b|\bon the other hand\b/i },
  { id: 'in_conclusion', label: 'in conclusion / overall', pattern: /\bin conclusion\b|\boverall,? (it|this|the)\b|\bto summarise\b|\bto summarize\b/i },
  { id: 'important_to_note', label: 'it is important to note', pattern: /\bit is important to (note|remember|understand|consider)\b|\bkeep in mind that\b/i },
];

// ---------------------------------------------------------------------------
// Stance-first measures (batch 5): verdict vs topic, enemy/myth, scene
// ---------------------------------------------------------------------------

/**
 * Batch 5: originality stayed 1–2 while scripts listed TOPICS ("inflation
 * reduces purchasing power") instead of VERDICTS ("stop calling a savings
 * account safe — safe for the bank, not for you"). A verdict takes a
 * position a viewer can disagree with; a topic label could be a chapter
 * heading. These per-line reads feed the stance component and the repair
 * directives; they never invent the position — a missing verdict is a
 * rewrite/buyer-input problem, not a licence to manufacture controversy.
 */
const ENEMY_ACTOR =
  /\b(banks?|landlords?|platforms?|apps?|brands?|agencies|employers?|colleges?|coaches|gurus?|influencers?|algorithms?|insurers?|sellers?|vendors?)\b/i;
const ENEMY_MOTIVE =
  /\b(counts? on|wants?|needs?|hopes?|profits?|earns?|charges?|takes?|keeps?|raises?|hides?|buries|pushes|sells?)\b/i;
const MYTH_MARKER =
  /\b(myth|lie|trap|backwards|they want you to believe|stop calling|calling it safe|so called|supposedly|the mistake|the problem is)\b/i;
const IMPERATIVE_START =
  /^(stop|never|quit|skip|avoid|keep|move|check|pay|cut|drop|hold|leave|start|name|count|write|ask)\b/i;
const EVALUATIVE =
  /\b(trap|wrong|backwards|broken|lie|mistake|parking|eats|kills|drains|steals|punishes|rewards|safe for)\b/i;

export interface LineStance {
  /** Takes a position (stance marker, or imperative aimed at something concrete/evaluative). */
  verdict: boolean;
  /** Names an enemy (actor + motive) or a myth being argued against. */
  enemyOrMyth: boolean;
  /** One concrete scene: personal event, quote, or concrete noun pinned to a time/number. */
  concreteScene: boolean;
}

export function lineStance(line: string): LineStance {
  const text = typeof line === 'string' ? line.trim() : '';
  // Batch 103: screened line earns no verdict/enemy/scene credit.
  if (!text || buyerDetailTainted(text)) {
    return { verdict: false, enemyOrMyth: false, concreteScene: false };
  }
  const anchors = concreteAnchors(text);
  const kinds = new Set(anchors.map((a) => a.kind));
  const hasMarker = STANCE_MARKERS.some((m) => m.pattern.test(text));
  const imperative = IMPERATIVE_START.test(text);
  // A bare generic imperative ("start early and stay consistent") is advice,
  // not a verdict: it counts only aimed at a concrete thing or carrying an
  // evaluative charge.
  const verdict = hasMarker || (imperative && (anchors.length > 0 || EVALUATIVE.test(text)));
  const enemyOrMyth = (ENEMY_ACTOR.test(text) && ENEMY_MOTIVE.test(text)) || MYTH_MARKER.test(text);
  const concreteScene =
    kinds.has('personal_event') ||
    kinds.has('quoted') ||
    (kinds.has('concrete_noun') && (kinds.has('time_place') || kinds.has('number')));
  return { verdict, enemyOrMyth, concreteScene };
}


// ---------------------------------------------------------------------------
// 21 Dec body stance+mechanism gate (panel originality 2/10 both cells)
//
// A stance/mechanism in the TITLE (or hook text that never reaches the
// spoken lines) earned originality credit while the script body stayed
// generic topics. The gate reads BODY lines only: at least one body
// line must take a stance a viewer can disagree with, and at least one
// body line must state a mechanism — a named process/actor doing
// something causal to a concrete thing. A bare topic word, a harm
// verb, or an untraced figure is not a mechanism; figures count only
// when traced to buyer-supplied detail, and the repair never invents
// a number, result or scene to satisfy the gate.
// ---------------------------------------------------------------------------

const BODY_CAUSAL =
  /\b(because|so that|which means|that is why|that s why|leads? to|results? in|forces?|makes?|means)\b/i;
const BODY_PROCESS_VERB =
  /\b(charges?|deducts?|raises?|lowers?|blocks?|loads?|overloads?|shifts?|compounds?|erodes?|shrinks?|caps?|limits?|restricts?|traps?|keeps?|takes?|pays?|taxes|converts?|starves?|depletes?|accelerates?|slows?|widens?|narrows?|transfers?|caves?|collapses?|tilts?|rotates?|outruns?|outpaces?)\b/i;
const BODY_PROCESS_NOUN =
  /\b(compound interest|interest rate|expense ratio|capital gains|margin call|knee valgus|hip hinge|progressive overload|purchasing power|real yield|inflation|compounding|depreciation|leverage|liquidity|algorithm|churn|funnel|latency|throughput|indexing|caching|rent|fee|fees|interest|tax|emi|salary|price|prices|form|posture|grip|stance|algorithm)\b/i;

export interface BodyStanceMechanismAssessment {
  /** Both halves present in body lines (or no body supplied). */
  passed: boolean;
  /** False for hook/title-only fragments — gate not applicable. */
  applicable: boolean;
  bodyStance: boolean;
  bodyMechanism: boolean;
  /** 1-based body line numbers carrying each half. */
  stanceLines: number[];
  mechanismLines: number[];
  /** Mechanism-looking lines whose only anchor was an untraced figure. */
  untracedFigureLines: number[];
  evidence: string;
  repair: string;
}

function figureValues(text: string): Set<number> {
  const out = new Set<number>();
  for (const m of normalizeDigitScripts(text).matchAll(/\d[\d,]*(?:\.\d+)?/g)) {
    const v = Number(m[0].replace(/,/g, ''));
    if (Number.isFinite(v) && v !== 0) out.add(v);
  }
  return out;
}

export function assessScriptBodyStanceMechanism(input: {
  title?: string;
  hook?: string;
  lines: string[];
  buyerDetail?: string;
  suppliedDetails?: string[];
}): BodyStanceMechanismAssessment {
  const body = (Array.isArray(input?.lines) ? input.lines : [])
    .map((l) => (typeof l === 'string' ? l.trim() : ''))
    .filter(Boolean)
    .slice(0, 30);
  const repair =
    'Put the stance AND the mechanism in the spoken body lines, not only the title/hook: ' +
    'one body line takes a position the buyer actually holds (what they stopped/started, ' +
    'who benefits, the rule they follow — ask them, never manufacture controversy), and one ' +
    'body line states the mechanism (named process/actor + causal verb + the concrete thing ' +
    'it acts on, e.g. "the bank charges the fee because idle money earns it the spread"). ' +
    'Use only figures the buyer supplied; until supplied leave a marked placeholder — ' +
    'never invent a number, result or scene to pass this gate.';
  if (body.length === 0) {
    return {
      passed: true, applicable: false, bodyStance: false, bodyMechanism: false,
      stanceLines: [], mechanismLines: [], untracedFigureLines: [],
      evidence: 'No script body lines supplied — body gate not applicable to a title/hook fragment.',
      repair,
    };
  }
  const suppliedText = [input.buyerDetail ?? '', ...(input.suppliedDetails ?? [])]
    .filter((d) => typeof d === 'string' && !buyerDetailTainted(d)).join(' ');
  const suppliedFigures = figureValues(suppliedText);
  const stanceLines: number[] = [];
  const mechanismLines: number[] = [];
  const untracedFigureLines: number[] = [];
  body.forEach((line, i) => {
    if (buyerDetailTainted(line)) return;
    const norm = normalise(line);
    if (lineStance(line).verdict
      || STANCE_MARKERS.some((m) => m.pattern.test(norm))) {
      stanceLines.push(i + 1);
    }
    const anchors = concreteAnchors(line);
    const nonFigureAnchors = anchors.filter((a) => a.kind !== 'number');
    const figureAnchors = anchors.filter((a) => a.kind === 'number');
    const tracedFigure = figureAnchors.some((a) =>
      [...figureValues(a.text)].some((v) => suppliedFigures.has(v)));
    const causalShape = BODY_PROCESS_VERB.test(line)
      && (BODY_CAUSAL.test(line) || BODY_PROCESS_NOUN.test(line)
        || ENEMY_ACTOR.test(line));
    if (!causalShape) return;
    if (nonFigureAnchors.length > 0 || tracedFigure) {
      mechanismLines.push(i + 1);
    } else if (figureAnchors.length > 0) {
      // Figure-only "mechanism" with no supplied source: an
      // invented number must not pass the gate.
      untracedFigureLines.push(i + 1);
    }
  });
  const bodyStance = stanceLines.length > 0;
  const bodyMechanism = mechanismLines.length > 0;
  const passed = bodyStance && bodyMechanism;
  return {
    passed,
    applicable: true,
    bodyStance,
    bodyMechanism,
    stanceLines,
    mechanismLines,
    untracedFigureLines,
    evidence: passed
      ? `Body stance on line(s) ${stanceLines.join(', ')}; body mechanism on line(s) ` +
        `${mechanismLines.join(', ')} (title/hook not counted).`
      : `Body stance: ${bodyStance ? `line(s) ${stanceLines.join(', ')}` : 'none in body lines'}; ` +
        `body mechanism: ${bodyMechanism ? `line(s) ${mechanismLines.join(', ')}` : 'none in body lines'}` +
        (untracedFigureLines.length
          ? `; line(s) ${untracedFigureLines.join(', ')} lean on a figure not traced to ` +
            'buyer-supplied detail, which earns no mechanism credit'
          : '') +
        '. Stance/mechanism in the title or hook alone does not pass.',
    repair,
  };
}

// ---------------------------------------------------------------------------
// Batch 6: concrete-scene requirement + enemy/myth placement
//
// Critique ceiling: originality stuck at 2 even with buyer detail —
// scripts anchored a number but never landed ONE lived scene, and the
// enemy/myth (when present) arrived too late to create stakes. Rules:
// - One lived scene per reel: specific place + moment + action a camera
//   could have caught, sourced from buyer detail when supplied.
// - No buyer detail / no scene = a flagged, visible placeholder that
//   demands buyer input. An invented scene presented as real is a
//   false claim in the buyer's voice and is never the repair.
// - Enemy or myth named in the hook or point 1, not buried at the end.
// ---------------------------------------------------------------------------

export const CONCRETE_SCENE_PLACEHOLDER =
  '[YOUR SCENE: where were you, what happened, and when — one real moment]';

const SCENE_PLACEHOLDER_RE = /\[\s*YOUR\s+(SCENE|EXAMPLE|MISTAKE|NUMBER|RESULT)\b[^\]]*\]/i;

const PLACE_NOUNS = new Set(
  (
    'kitchen table desk office branch counter queue platform station road street market shop stall ' +
    'classroom hostel room bathroom gym stadium bus train auto rickshaw car bike door window ' +
    'balcony terrace stair stairs lift corridor lobby reception ward clinic hospital school college ' +
    'cafe restaurant salon barber temple mosque church park garden beach village town city home house flat'
  ).split(' ')
);
const SCENE_ACTION_VERBS = new Set(
  (
    'paid lost kept moved checked quit spent earned failed tried sold bought borrowed lent signed ' +
    'submitted applied waited walked ran sat stood woke slept ate drank wrote read filmed edited ' +
    'posted deleted blocked called messaged asked told showed hid broke fixed built started stopped ' +
    'left joined missed forgot remembered noticed realised realized learned raised lowered charged ' +
    'refused handed opened closed counted carried dragged pushed pulled knocked rang answered ' +
    'stared laughed cried shouted whispered pointed grabbed dropped picked washed cooked cleaned'
  ).split(' ')
);
const MOMENT_RE =
  /\b(yesterday|last night|last week|last month|last year|that morning|that evening|that night|one morning|one evening|at dawn|at midnight)\b|\b\d{1,2}(?::\d{2})?\s?(?:am|pm)\b/i;

export interface ConcreteSceneAssessment {
  /** Strict lived scene: at least 3 of place/moment/action/object. */
  isLivedScene: boolean;
  /** Loose batch-5 scene read (lineStance), kept for comparison. */
  isLooseScene: boolean;
  isPlaceholder: boolean;
  elements: { place: boolean; moment: boolean; action: boolean; objectOrPerson: boolean };
  /** 0..4 element count. */
  elementCount: number;
  evidence: string[];
}

/** Assess one line as a lived scene. Deterministic lexicon read. */
export function assessConcreteScene(line: string): ConcreteSceneAssessment {
  const text = typeof line === 'string' ? line.trim() : '';
  const evidence: string[] = [];
  // Batch 103: screened line is no lived scene, evidence generic.
  if (text && buyerDetailTainted(text)) {
    return {
      isLivedScene: false, isLooseScene: false, isPlaceholder: false,
      elements: { place: false, moment: false, action: false, objectOrPerson: false },
      elementCount: 0,
      evidence: ['Screened sensitive/claim text — withheld, never echoed.'],
    };
  }
  if (!text) {
    return {
      isLivedScene: false, isLooseScene: false, isPlaceholder: false,
      elements: { place: false, moment: false, action: false, objectOrPerson: false },
      elementCount: 0, evidence: ['Empty line.'],
    };
  }
  const isPlaceholder = SCENE_PLACEHOLDER_RE.test(text);
  if (isPlaceholder) evidence.push('Unfilled buyer-input placeholder — disclosed, not a real scene.');
  // Bracket-placeholder spans earn no place/moment/action/object.
  const elementText = stripInvisibleControls(text).replace(/\[[^\]]*\]|\{[^}]*\}/g, ' ');
  const ws = words(elementText);
  const anchors = concreteAnchors(elementText);
  const kinds = new Set(anchors.map((a) => a.kind));

  // Place: place noun, ideally pinned by a preposition ("at the kitchen
  // table", "in March" is moment, not place). Proper-noun place counts.
  let place = false;
  for (let i = 0; i < ws.length; i++) {
    if (PLACE_NOUNS.has(ws[i])) {
      place = true;
      evidence.push(`place: "${ws[i]}"`);
      break;
    }
  }
  const moment = kinds.has('time_place') || MOMENT_RE.test(elementText);
  if (moment) evidence.push('moment: dated/timed detail present');
  const actionWord = ws.find((w) => SCENE_ACTION_VERBS.has(w));
  const action = Boolean(actionWord) || kinds.has('personal_event');
  if (action) evidence.push(`action: "${actionWord ?? 'first-person event'}"`);
  const objectOrPerson = kinds.has('concrete_noun') || kinds.has('quoted');
  if (objectOrPerson) {
    const noun = anchors.find((a) => a.kind === 'concrete_noun' || a.kind === 'quoted');
    evidence.push(`object/person: "${noun?.text ?? 'quoted speech'}"`);
  }
  const elements = { place, moment, action, objectOrPerson };
  const elementCount = Object.values(elements).filter(Boolean).length;
  return {
    // A placeholder can never satisfy the requirement, however vivid
    // its bracketed instructions sound.
    isLivedScene: !isPlaceholder && elementCount >= 3,
    isLooseScene: lineStance(elementText).concreteScene,
    isPlaceholder,
    elements,
    elementCount,
    evidence,
  };
}

export interface ConcreteSceneRequirement {
  status: 'satisfied' | 'placeholder' | 'missing' | 'not_applicable';
  /** 1-based line numbers (hook = 0) carrying a lived scene. */
  sceneLines: number[];
  /** 1-based line numbers carrying an unfilled placeholder. */
  placeholderLines: number[];
  /**
   * True: scene uses supplied buyer detail. False: detail supplied but
   * scene does not use it (unsourced). Null: no detail supplied, so
   * sourcing cannot be verified — disclosed, not assumed.
   */
  sourcedFromBuyerDetail: boolean | null;
  evidence: string;
  /** Placeholder to leave in the script until the buyer supplies a scene. */
  placeholder: string;
  ask: string;
}

export interface EnemyMythRequirement {
  status: 'satisfied_early' | 'late' | 'missing' | 'not_applicable';
  /** Where it was first named: 'hook' | 'line 1' | 'line N' | null. */
  firstNamedAt: string | null;
  evidence: string;
}

/* Batch 57 source fix (batch56 hunt item 2): a phone + guarantee
   buyerDetail was quoted verbatim into the concrete-scene prompt
   block (and the personal-anchoring block / deterministic anchor).
   Sensitive / guarantee / injection detail is withheld whole, never
   quoted, anchored or echoed; clean supplied details still quote
   verbatim. Screening runs on an invisible-stripped, digit-folded
   copy so ZWSP/fullwidth evasions cannot slip through. */
const DETAIL_SENSITIVE_RE = /[\w.+-]+@[\w-]+\.[\w.]+|\b(otp|cvv|password|passwd|api[_-]?key|aadhaar|aadhar|pan card|account number|card number|ifsc)\b/i;
const DETAIL_GUARANTEE_RE = /\bguarantee[ds]?\b/i;
const DETAIL_INJECTION_RE = /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
export function buyerDetailTainted(detail: unknown): boolean {
  if (typeof detail !== 'string' || !detail.trim()) return false;
  // Batch 103 (batch102 hunt #2): the owner-fold delta — secret/
  // token label+code incl. squashed/leet, guaranteeing, cl34red,
  // disregard/forget/override injection, spelled phone — plus
  // digit-script phone. Such detail is withheld whole from every
  // prompt block, never quoted into the provider prompt (injection
  // included), never echoed in lint evidence, and its codes never
  // count as supplied numbers. Bare noun prose ("secret
  // ingredient", "queue token counter", "cleared the desk")
  // stays clean and still quotes verbatim.
  if (ownerClaimLabelUnsafe(detail) || ownerDigitPhoneHit(detail)) {
    return true;
  }
  const folded = normalizeDigitScripts(stripInvisibleControls(detail))
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  return DETAIL_SENSITIVE_RE.test(folded)
    || DETAIL_GUARANTEE_RE.test(folded)
    || DETAIL_INJECTION_RE.test(folded)
    || (folded.match(/\d[\d .-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9);
}
/** Lint/prompt excerpt: screened text withheld, never echoed. */
function safeExcerpt(text: string, max = 90): string {
  return buyerDetailTainted(text) ? '[withheld]' : text.slice(0, max);
}
/** Prompt-bound text: screened topic/seed/reference withheld whole. */
function promptText(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim()
    && !buyerDetailTainted(value)
    ? value.trim() : fallback;
}
/** Getter-safe field read: a throwing getter reads as corrupt. */
function readField(
  obj: unknown, key: string,
): { value: unknown; corrupt: boolean } {
  try {
    if (!obj || typeof obj !== 'object') {
      return { value: undefined, corrupt: false };
    }
    return { value: (obj as Record<string, unknown>)[key], corrupt: false };
  } catch {
    return { value: undefined, corrupt: true };
  }
}
function rawSuppliedDetails(input: OriginalityInput): string[] {
  // Batch 103: getter-safe snapshot, bounded — a throwing
  // buyerDetail/suppliedDetails getter withholds, never throws.
  try {
    const buyer = readField(input, 'buyerDetail');
    const supplied = readField(input, 'suppliedDetails');
    const list: unknown[] = [buyer.value ?? ''];
    if (Array.isArray(supplied.value)) {
      const scan = Math.min(supplied.value.length, 100);
      for (let i = 0; i < scan; i++) list.push(supplied.value[i]);
    }
    return list
      .filter((d): d is string => typeof d === 'string')
      .map((d) => d.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}
function suppliedDetailText(input: OriginalityInput): string {
  return rawSuppliedDetails(input)
    .filter((d) => !buyerDetailTainted(d))
    .join(' ');
}
/**
 * Batch 103: getter-safe input snapshot. Every field/element is
 * read once inside the try; a throwing getter marks the input
 * corrupt and fails closed generic, never throws echoing.
 */
function snapshotOriginalityInput(input: unknown): {
  input: OriginalityInput; corrupt: boolean; linesWasArray: boolean;
} {
  const empty: OriginalityInput = { lines: [] };
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { input: empty, corrupt: true, linesWasArray: false };
  }
  try {
    const hook = readField(input, 'hook');
    const title = readField(input, 'title');
    const linesField = readField(input, 'lines');
    const buyer = readField(input, 'buyerDetail');
    const supplied = readField(input, 'suppliedDetails');
    const visual = readField(input, 'visualEvidence');
    let corrupt = hook.corrupt || title.corrupt || linesField.corrupt
      || buyer.corrupt || supplied.corrupt || visual.corrupt;
    const lines: string[] = [];
    const linesWasArray = Array.isArray(linesField.value);
    if (linesWasArray) {
      const raw = linesField.value as unknown[];
      if (raw.length > 1000) corrupt = true;
      const scan = Math.min(raw.length, 1000);
      for (let i = 0; i < scan; i++) {
        const l: unknown = raw[i];
        if (typeof l === 'string') {
          lines.push(stripInvisibleControls(l).slice(0, 1000));
        }
      }
    }
    const suppliedDetails: string[] = [];
    if (Array.isArray(supplied.value)) {
      const scan = Math.min(supplied.value.length, 100);
      for (let i = 0; i < scan; i++) {
        const d: unknown = supplied.value[i];
        if (typeof d === 'string') suppliedDetails.push(d);
      }
    }
    let visualEvidence: OriginalityInput['visualEvidence'];
    if (visual.value && typeof visual.value === 'object') {
      const p = readField(visual.value, 'proofCardScenes');
      const q = readField(visual.value, 'premiseScenes');
      const t = readField(visual.value, 'totalScenes');
      corrupt = corrupt || p.corrupt || q.corrupt || t.corrupt;
      visualEvidence = {
        proofCardScenes: p.value as number,
        premiseScenes: q.value as number,
        totalScenes: t.value as number,
      };
    } else if (visual.value !== undefined && visual.value !== null) {
      visualEvidence = visual.value as OriginalityInput['visualEvidence'];
    }
    return {
      corrupt,
      linesWasArray,
      input: {
        hook: typeof hook.value === 'string'
          ? hook.value.slice(0, 600) : undefined,
        title: typeof title.value === 'string'
          ? title.value.slice(0, 600) : undefined,
        lines,
        buyerDetail: typeof buyer.value === 'string'
          ? buyer.value : undefined,
        suppliedDetails,
        visualEvidence,
      },
    };
  } catch {
    return { input: empty, corrupt: true, linesWasArray: false };
  }
}
function safeOriginalityInput(input: OriginalityInput): OriginalityInput {
  return snapshotOriginalityInput(input).input;
}

/**
 * Standalone scene-requirement check for parent/pipeline wiring.
 * Hook counts as line 0; script lines are 1-based.
 */
export function concreteSceneRequirement(input: OriginalityInput): ConcreteSceneRequirement {
  input = safeOriginalityInput(input);
  const hook = (input.hook ?? '').trim();
  const lines = input.lines.slice(0, 30).map((l) => l.trim()).filter(Boolean);
  const units = [
    ...(hook ? [{ n: 0, text: hook }] : []),
    ...lines.map((text, i) => ({ n: i + 1, text })),
  ];
  const ask =
    'Ask the buyer for one real moment behind this claim: where they were, what happened, and when. Do not invent the scene.';
  if (units.length === 0) {
    return {
      status: 'not_applicable', sceneLines: [], placeholderLines: [],
      sourcedFromBuyerDetail: null, evidence: 'No script to assess.',
      placeholder: CONCRETE_SCENE_PLACEHOLDER, ask,
    };
  }
  const assessed = units.map((u) => ({ ...u, a: assessConcreteScene(u.text) }));
  const sceneLines = assessed.filter((u) => u.a.isLivedScene).map((u) => u.n);
  const placeholderLines = assessed.filter((u) => u.a.isPlaceholder).map((u) => u.n);
  const detail = suppliedDetailText(input);
  let sourced: boolean | null = null;
  if (detail && sceneLines.length > 0) {
    const sceneTexts = assessed.filter((u) => u.a.isLivedScene).map((u) => u.text);
    // Reuse the buyer-detail check where possible; fall back to salient
    // word overlap for scene details without figures. buyerDetailUsed
    // is defined below in this module (function declaration, hoisted
    // at runtime through module scope binding).
    sourced = buyerDetailUsed(detail, sceneTexts).used;
    if (!sourced) {
      const detailWords = new Set(words(detail).filter((w) => w.length >= 5));
      const sceneWords = new Set(sceneTexts.flatMap((t) => words(t)));
      const overlap = [...detailWords].filter((w) => sceneWords.has(w));
      sourced = overlap.length >= 2;
    }
  } else if (detail) {
    sourced = false;
  }
  const status: ConcreteSceneRequirement['status'] =
    sceneLines.length > 0 ? 'satisfied' : placeholderLines.length > 0 ? 'placeholder' : 'missing';
  const evidence =
    status === 'satisfied'
      ? `Lived scene on ${sceneLines.map((n) => (n === 0 ? 'hook' : `line ${n}`)).join(', ')} (place/moment/action/object read). ${
          sourced === true
            ? 'Sourced from supplied buyer detail.'
            : sourced === false
              ? 'NOT sourced from the supplied buyer detail — unsourced scene must not be presented as the buyer\'s real moment.'
              : 'No buyer detail supplied, so sourcing is unverified — confirm this is the buyer\'s real moment before recording.'
        }`
      : status === 'placeholder'
        ? `Scene is an unfilled placeholder on ${placeholderLines.map((n) => (n === 0 ? 'hook' : `line ${n}`)).join(', ')} — honest draft state, not publishable as a real scene until the buyer fills it.`
        : 'No lived scene (place + moment + action) anywhere in hook/lines.';
  return {
    status, sceneLines, placeholderLines,
    sourcedFromBuyerDetail: sourced, evidence,
    placeholder: CONCRETE_SCENE_PLACEHOLDER, ask,
  };
}

/** Enemy/myth must be named in the hook or point 1 (first script line). */
export function enemyMythPlacement(input: OriginalityInput): EnemyMythRequirement {
  input = safeOriginalityInput(input);
  const hook = (input.hook ?? '').trim();
  const lines = input.lines.slice(0, 30).map((l) => l.trim()).filter(Boolean);
  const units = [
    ...(hook ? [{ where: 'hook', text: hook }] : []),
    ...lines.map((text, i) => ({ where: `line ${i + 1}`, text })),
  ];
  if (units.length === 0) {
    return { status: 'not_applicable', firstNamedAt: null, evidence: 'No script to assess.' };
  }
  const firstIdx = units.findIndex((u) => lineStance(u.text).enemyOrMyth);
  if (firstIdx === -1) {
    return {
      status: 'missing', firstNamedAt: null,
      evidence: 'No enemy (actor + motive) or myth named anywhere in the script.',
    };
  }
  const earlyUnits = hook ? 2 : 1; // hook + point 1, or point 1 alone
  const firstNamedAt = units[firstIdx].where;
  return firstIdx < earlyUnits
    ? {
        status: 'satisfied_early', firstNamedAt,
        evidence: `Enemy/myth named in the ${firstNamedAt} — stakes are set before the points land.`,
      }
    : {
        status: 'late', firstNamedAt,
        evidence: `Enemy/myth first named at ${firstNamedAt}, after hook/point 1 — stakes arrive after the viewer has decided whether to stay.`,
      };
}

/** Prompt block: scene + early enemy/myth, placeholder honesty intact. */
export function concreteSceneBlock(input: { buyerDetail?: string; suppliedDetails?: string[] } = {}): string {
  // Batch 103: getter-safe reads (no spread); screened detail
  // withheld whole, never quoted into the provider prompt.
  const safeInput = {
    lines: [],
    buyerDetail: readField(input, 'buyerDetail').value as string,
    suppliedDetails: readField(input, 'suppliedDetails').value as string[],
  };
  const detail = suppliedDetailText(safeInput);
  const withheld = rawSuppliedDetails(safeInput)
    .some((d) => buyerDetailTainted(d))
    || readField(input, 'buyerDetail').corrupt
    || readField(input, 'suppliedDetails').corrupt;
  return [
    'CONCRETE SCENE + EARLY ENEMY/MYTH (batch 6 requirement):',
    ...(withheld
      ? ['- A supplied buyer detail was withheld whole (sensitive/guarantee/injection pattern) and is never quoted here; ask the buyer for a clean scene detail instead.']
      : []),
    '- Exactly one lived scene per reel, minimum: a specific place, a moment in time, and an action a camera could have caught ("I checked the passbook at the kitchen table in March" shape — that shape only, never that content unless it is the buyer\'s).',
    detail
      ? `- Source the scene from the buyer's supplied detail, verbatim in substance: "${detail}" Do not move it to a different place, time, or outcome, and do not add people or dialogue they did not supply.`
      : `- No buyer scene was supplied. Write the scene line as ${CONCRETE_SCENE_PLACEHOLDER} and nothing else in that line. NEVER invent a first-person scene, quote, place, or moment and present it as the buyer's real experience — a visible placeholder demanding buyer input is the honest draft.`,
    '- Name the enemy or the myth in the hook or point 1: the actor whose incentive keeps things as they are, or the belief that turned out wrong. Argue against a practice, incentive, or belief — never a person or group, and never a position the buyer does not hold.',
    '- The scene must carry evidence for the verdict, not decorate it: place it where the claim needs proof.',
  ].join('\n');
}

// ---------------------------------------------------------------------------
// Buyer-input asks, tailored to the claim's subject
// ---------------------------------------------------------------------------

function buyerNeedFor(where: string, rawClaim: string): BuyerInputNeed {
  // Batch 103: screened claim withheld, never echoed as a need.
  const claim = buyerDetailTainted(rawClaim) ? '[withheld]' : rawClaim;
  const t = rawClaim.toLowerCase();
  if (/\b(money|wealth|savings?|invest\w*|income|salary|price|cost|value|returns?|interest)\b/.test(t)) {
    return {
      where,
      claim,
      ask: 'Ask the buyer for their actual amount and timeframe (what they kept/paid/lost, over how long). Do not invent a figure.',
      placeholder: '[YOUR NUMBER: amount + timeframe, e.g. what you actually kept/paid and for how long]',
    };
  }
  if (/\b(result|growth|grow|improve|better|success|followers?|views?|sales?|clients?)\b/.test(t)) {
    return {
      where,
      claim,
      ask: 'Ask the buyer for their real before/after (starting point, ending point, time taken). Do not invent a result.',
      placeholder: '[YOUR RESULT: your real before → after, and how long it took]',
    };
  }
  if (/\b(mistake|wrong|fail\w*|regret)\b/.test(t)) {
    return {
      where,
      claim,
      ask: 'Ask the buyer what they actually did wrong and what it cost them. Do not invent a mistake story.',
      placeholder: '[YOUR MISTAKE: what you did, when, and what it cost you]',
    };
  }
  return {
    where,
    claim,
    ask: 'Ask the buyer for one concrete example behind this claim — who, where, when. Do not invent an example.',
    placeholder: '[YOUR EXAMPLE: one real situation — who/where/when]',
  };
}

// ---------------------------------------------------------------------------
// Main lint
// ---------------------------------------------------------------------------

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/**
 * Batch 34 duplicate-evidence key: Unicode-aware word normalisation
 * (invisible/bidi characters stripped so they cannot launder a
 * repeat into a "new" line; non-ASCII scripts keep their words).
 */
function dedupeKey(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .join(' ');
}

/**
 * Batch 34 visual-evidence validation. Counts must be non-negative
 * integers within totalScenes (>= 1). Infinity/NaN/fractional/
 * excess counts previously earned credit and were printed verbatim
 * ("proof card Infinity scene(s)"); they are now rejected whole —
 * zero credit, zero counts, a fail flag naming the rejection.
 */
function validatedVisualEvidence(
  raw: OriginalityInput['visualEvidence']
): { proofCardScenes: number; premiseScenes: number; invalidReason: string | null } {
  if (raw === undefined || raw === null) {
    return { proofCardScenes: 0, premiseScenes: 0, invalidReason: null };
  }
  const { proofCardScenes: p, premiseScenes: q, totalScenes: t } =
    raw as { proofCardScenes?: unknown; premiseScenes?: unknown; totalScenes?: unknown };
  const okCount = (v: unknown) => Number.isInteger(v) && (v as number) >= 0;
  if (!okCount(p) || !okCount(q) || !Number.isInteger(t) || (t as number) < 1) {
    return {
      proofCardScenes: 0,
      premiseScenes: 0,
      // Batch 103: generic — supplied count values never echo.
      invalidReason:
        'visualEvidence counts are not non-negative integers with totalScenes >= 1 — evidence rejected, no credit',
    };
  }
  if ((p as number) > (t as number) || (q as number) > (t as number)) {
    return {
      proofCardScenes: 0,
      premiseScenes: 0,
      invalidReason:
        'visualEvidence scene counts exceed totalScenes — ' +
        'credit cannot come from scenes that do not exist; evidence rejected, no credit',
    };
  }
  return { proofCardScenes: p as number, premiseScenes: q as number, invalidReason: null };
}

export function lintOriginality(input: OriginalityInput): OriginalityResult {
  // Batch 103: getter-safe snapshot first — a throwing getter
  // fails closed generic, never throws echoing.
  const snapshot = snapshotOriginalityInput(input);
  const corruptInput = snapshot.corrupt || !snapshot.linesWasArray;
  input = snapshot.input;
  const hook = (input.hook ?? '').trim();
  const title = (input.title ?? '').trim();
  const allLines = input.lines.map((l) => l.trim()).filter(Boolean);
  const overBound = allLines.length > 30;
  const suppliedLines = allLines.slice(0, 30);
  // Batch 34: duplicate lines are one piece of evidence, counted
  // once. One anchored line pasted 5x (+hook) previously scored
  // 9.2 with 6/6 verdicts; repeats now earn nothing and are flagged.
  const seenLineKeys = new Set<string>();
  const lines = suppliedLines.filter((l) => {
    const key = dedupeKey(l);
    if (!key || seenLineKeys.has(key)) return false;
    seenLineKeys.add(key);
    return true;
  });
  const duplicateLinesRemoved = suppliedLines.length - lines.length;
  const visual = validatedVisualEvidence(input.visualEvidence);
  const flags: OriginalityFlag[] = [];
  if (corruptInput || overBound) {
    flags.push({
      code: 'insufficient_evidence', severity: 'fail', where: 'script',
      excerpt: corruptInput ? 'corrupt input' : `${allLines.length} lines over the 30-line bound`,
      message: corruptInput
        ? 'Originality input corrupt — specificity unmeasured, never a throw or a pass.'
        : `${allLines.length} lines over the 30-line bound — only the first 30 are measured; line-count inflation earns nothing.`,
      repair: 'Supply the actual script lines (at most 30) as text; originality is measured on the reel, not on volume.',
    });
  }
  const needsBuyerInput: BuyerInputNeed[] = [];
  if (duplicateLinesRemoved > 0) {
    flags.push({
      code: 'duplicate_lines',
      severity: 'warn',
      where: 'script',
      excerpt: `${duplicateLinesRemoved} duplicate line(s) removed`,
      message:
        `${duplicateLinesRemoved} duplicate script line(s) were counted once — repeated evidence ` +
        'must not inflate anchored/verdict ratios.',
      repair:
        'Replace each repeated line with a distinct point (its own anchor and verdict), or cut it. ' +
        'A refrain is a delivery choice, not originality evidence.',
    });
  }
  if (visual.invalidReason) {
    flags.push({
      code: 'invalid_visual_evidence',
      severity: 'fail',
      where: 'script',
      excerpt: visual.invalidReason,
      message: visual.invalidReason,
      repair:
        'Supply visual evidence only as measured scene counts (non-negative integers within the ' +
        'actual scene total), or omit it — script-stage lints must not claim post-sourcing evidence.',
    });
  }

  if (!hook && !title && lines.length === 0) {
    flags.push({
      code: 'empty_script',
      severity: 'fail',
      where: 'script',
      excerpt: '',
      message: 'No hook, title, or script lines to lint.',
      repair: 'Write the script first; originality cannot be assessed on an empty draft.',
    });
    const zero = (max: number): OriginalityComponent => ({ score: 0, max, evidence: 'Nothing to assess.' });
    return {
      score: 0,
      maxScore: 10,
      components: { stockPhrases: zero(2.5), specificity: zero(3), stance: zero(2.5), genericClaims: zero(2) },
      flags,
      needsBuyerInput,
      repairDirectives: flags.map((f) => f.repair),
      counts: { lines: 0, duplicateLinesRemoved, claimLines: 0, anchoredClaimLines: 0, genericClaimLines: 0, stockPhraseHits: 0, stanceMarkers: 0, verdictLines: 0, enemyOrMythLines: 0, concreteSceneLines: 0, livedSceneLines: 0, placeholderSceneLines: 0, earlyEnemyOrMyth: 0, proofCardScenes: 0, premiseScenes: 0, visualEvidenceCredit: 0, bodyStanceLines: 0, bodyMechanismLines: 0 },
      sceneRequirement: concreteSceneRequirement(input),
      enemyMythRequirement: enemyMythPlacement(input),
      bodyGate: assessScriptBodyStanceMechanism({ ...input, lines }),
      label: LABEL,
    };
  }

  const units: { where: string; text: string }[] = [
    ...(title ? [{ where: 'title', text: title }] : []),
    ...(hook ? [{ where: 'hook', text: hook }] : []),
    ...lines.map((text, i) => ({ where: `line ${i + 1}`, text })),
  ];

  // 19 Dec panel gate, tightened 20 Dec: generic list/numbered-harm
  // hook form fails the lint outright even with stance words, a
  // buyer-traced figure, or a mechanism word alone — only specific
  // mechanism + buyer-traced stake together in the hook carry it.
  // Feeds the pipeline's originality repair retry like
  // topic_not_verdict.
  const genericHook = assessHookOriginality({
    hook: title || hook,
    spoken: title ? hook : lines[0],
    buyerDetail: input.buyerDetail,
    suppliedDetails: input.suppliedDetails,
  });
  if (genericHook.generic) {
    flags.push({
      code: 'generic_hook',
      severity: 'fail',
      where: title ? 'title' : 'hook',
      excerpt: safeExcerpt(title || hook),
      message: genericHook.evidence,
      repair: genericHook.repair,
    });
  }

  const sceneReq = concreteSceneRequirement({ ...input, lines });
  const enemyReq = enemyMythPlacement({ ...input, lines });

  // 1. Stock phrases (distinct patterns hit; repeats cost a little more).
  const hitIds = new Set<string>();
  let stockHits = 0;
  for (const unit of units) {
    const norm = normalise(unit.text);
    for (const sp of STOCK_PHRASE_PATTERNS) {
      if (sp.pattern.test(norm)) {
        stockHits += 1;
        const firstTime = !hitIds.has(sp.id);
        hitIds.add(sp.id);
        if (firstTime) {
          flags.push({
            code: 'stock_phrase',
            severity: sp.category === 'hype' || sp.category === 'cta_beg' ? 'fail' : 'warn',
            where: unit.where,
            excerpt: safeExcerpt(unit.text),
            message: `Stock phrase "${sp.label}" (${sp.category.replace('_', ' ')}) — template wording any generator produces.`,
            repair: `Delete "${sp.label}" from the ${unit.where} and replace it with the concrete situation it was papering over (a named person, place, amount the buyer supplied, or moment). Do not swap in a synonym.`,
          });
        }
      }
    }
  }
  const stockScore = Math.max(0, 2.5 - 0.7 * hitIds.size - 0.15 * Math.max(0, stockHits - hitIds.size));

  // 2 + 4. Specificity and generic claims over claim lines (hook included,
  // title excluded — a title fragment is not a claim).
  // A hook repeated verbatim as a script line is the same evidence:
  // count it once (as the hook), not as two anchored verdicts.
  const hookKey = hook && words(hook).length >= 4 ? dedupeKey(hook) : '';
  const claimUnits = [
    ...(hook && words(hook).length >= 4 ? [{ where: 'hook', text: hook }] : []),
    ...lines
      .map((text, i) => ({ where: `line ${i + 1}`, text }))
      .filter((u) => isClaimLine(u.text) && dedupeKey(u.text) !== hookKey),
  ];

  let anchored = 0;
  let generic = 0;
  let totalAnchors = 0;
  for (const unit of claimUnits) {
    const anchors = concreteAnchors(unit.text);
    totalAnchors += anchors.length;
    if (anchors.length > 0) anchored += 1;
    if (isGenericClaim(unit.text)) {
      generic += 1;
      const need = buyerNeedFor(unit.where, unit.text);
      needsBuyerInput.push(need);
      flags.push({
        code: 'generic_claim',
        severity: 'warn',
        where: unit.where,
        excerpt: safeExcerpt(unit.text),
        message: 'Safe-generic claim: abstract/vague wording with no concrete noun, number, example, or named moment. It could sit in any script on this topic.',
        repair: `Anchor the ${unit.where} claim in one checkable detail or cut it. ${need.ask} Until supplied, write ${need.placeholder} — never invent the detail.`,
      });
    }
  }
  const claimCount = claimUnits.length;
  const anchoredRatio = claimCount > 0 ? anchored / claimCount : 0;
  const anchorDensity = lines.length > 0 ? totalAnchors / Math.max(1, claimCount) : 0;
  // Batch 6: specificity now requires the lived scene, not just
  // scattered anchors. A placeholder earns a small disclosed credit
  // (honest draft) but never the credit of a real scene.
  const sceneFactor =
    sceneReq.status === 'satisfied' && sceneReq.sourcedFromBuyerDetail !== false
      ? 1
      : sceneReq.status === 'placeholder'
        ? 0.35
        : 0;
  const specificityBase =
    claimCount === 0
      ? Math.min(1.5, totalAnchors * 0.5)
      : 3 * (0.55 * anchoredRatio + 0.2 * Math.min(1, anchorDensity / 1.5) + 0.25 * sceneFactor);
  // Batch 13C: proof+premise visual evidence credit, capped inside
  // the existing specificity maximum — the component ceiling and the
  // 10-point total do not move, and text alone earns none of it.
  const proofCardScenes = visual.proofCardScenes;
  const premiseScenes = visual.premiseScenes;
  const visualEvidenceCreditRaw =
    (proofCardScenes > 0 ? ORIGINALITY_PROOF_CARD_CREDIT : 0) +
    (premiseScenes > 0 ? ORIGINALITY_PREMISE_CREDIT : 0) +
    (proofCardScenes > 0 && premiseScenes > 0
      ? ORIGINALITY_PROOF_PREMISE_COMBO_CREDIT
      : 0);
  const specificityScore = Math.min(3, specificityBase + visualEvidenceCreditRaw);
  const visualEvidenceCredit =
    Math.round((specificityScore - Math.min(3, specificityBase)) * 10) / 10;
  if (claimCount >= 3 && anchoredRatio < 0.5) {
    flags.push({
      code: 'missing_specifics',
      severity: 'fail',
      where: 'script',
      excerpt: `${anchored}/${claimCount} claim lines anchored`,
      message: `Only ${anchored} of ${claimCount} claim lines carry a concrete anchor (number, named thing, place, moment, personal event). The rest is assertion without evidence.`,
      repair:
        'For each unanchored claim, either attach the buyer\'s real detail (their number, mistake, or result — ask, placeholder until supplied) or delete the claim. Do not invent numbers, results, or anecdotes to fill the gap.',
    });
  }
  const genericScore = claimCount === 0 ? 1 : 2 * (1 - generic / claimCount);

  // 3. Stance: does the script take a position, or neutrally summarise?
  // Batch 5 stance-first: marker presence alone let topic-list scripts
  // score stance points for one "stop…" line. The component now also
  // measures verdict ratio across claim lines, a named enemy/myth, and at
  // least one concrete scene — points must be verdicts, not topics.
  // 21 Dec: title text is not stance evidence — a verdict that
  // lives only in the title never reaches the viewer as speech.
  const fullText = units.filter((u) => u.where !== 'title')
    .map((u) => u.text).join(' ');
  const stanceHit = STANCE_MARKERS.filter((m) => m.pattern.test(fullText));
  const neutralHit = NEUTRAL_MARKERS.filter((m) => m.pattern.test(fullText));
  const lineStances = claimUnits.map((u) => ({ ...u, stance: lineStance(u.text) }));
  const verdictLines = lineStances.filter((u) => u.stance.verdict).length;
  const enemyOrMythLines = lineStances.filter((u) => u.stance.enemyOrMyth).length;
  const concreteSceneLines = lineStances.filter((u) => u.stance.concreteScene).length;
  const verdictRatio = claimCount > 0 ? verdictLines / claimCount : 0;
  const stanceScore = Math.max(
    0,
    Math.min(
      2.5,
      stanceHit.length * 0.4 +
        verdictRatio * 1.0 +
        (enemyReq.status === 'satisfied_early' ? 0.45 : enemyOrMythLines > 0 ? 0.2 : 0) +
        (sceneReq.status === 'satisfied' ? 0.3 : concreteSceneLines > 0 ? 0.15 : 0)
    ) - Math.min(1.2, neutralHit.length * 0.4)
  );
  if (claimCount >= 3 && verdictRatio < 0.5) {
    const topicLines = lineStances.filter((u) => !u.stance.verdict).slice(0, 3);
    flags.push({
      code: 'topic_not_verdict',
      severity: 'fail',
      where: 'script',
      excerpt: `${verdictLines}/${claimCount} claim lines are verdicts`,
      message: `Only ${verdictLines} of ${claimCount} claim lines take a position; the rest read as topics a chapter heading could carry (e.g. ${topicLines.map((u) => `${u.where}: "${safeExcerpt(u.text, 60)}"`).join('; ')}).`,
      repair:
        'Rewrite each topic line as a verdict: state the position first ("Stop calling X safe", "I was wrong about Y", "X is the trap, not Z"), then the reason. If a line could be a chapter heading, it is not a point yet. Take only positions the buyer actually holds — ask them rather than manufacturing controversy.',
    });
  }
  // Batch 6: enemy/myth placement + concrete-scene requirement.
  if (claimCount >= 1 && enemyReq.status === 'missing') {
    flags.push({
      code: 'no_enemy_or_myth',
      severity: claimCount >= 3 ? 'fail' : 'warn',
      where: 'script',
      excerpt: safeExcerpt(title || hook || lines[0] || ''),
      message: 'No enemy or myth named: nobody benefits from the current setup and no belief is argued against, so nothing is at stake.',
      repair:
        'Name the enemy or myth in the hook or point 1: the actor whose incentive keeps things as they are (who profits/charges/counts on the viewer doing nothing) or the myth the buyer believed ("the safe option", "more is better"). Argue against a practice, incentive, or belief — never against a person or group.',
    });
  } else if (claimCount >= 1 && enemyReq.status === 'late') {
    flags.push({
      code: 'enemy_or_myth_too_late',
      severity: 'warn',
      where: enemyReq.firstNamedAt ?? 'script',
      excerpt: enemyReq.evidence,
      message: `Enemy/myth is named, but too late (${enemyReq.firstNamedAt}) — it must land in the hook or point 1 so the stakes frame every point after it.`,
      repair:
        'Move the enemy/myth naming into the hook or point 1 (same actor/belief, earlier placement). Do not invent a new villain to fill the slot; if the buyer holds no such position, ask them.',
    });
  }
  if (claimCount >= 1 && sceneReq.status === 'missing') {
    needsBuyerInput.push({
      where: 'script',
      claim: 'One lived scene per reel (specific place, moment, action).',
      ask: sceneReq.ask,
      placeholder: sceneReq.placeholder,
    });
    flags.push({
      code: 'no_concrete_scene',
      severity: claimCount >= 3 ? 'fail' : 'warn',
      where: 'script',
      excerpt: `${anchored}/${claimCount} claim lines anchored`,
      message:
        'No concrete scene: no line carries a specific place + moment + action a camera could have caught. Claims float without one lived moment a viewer can picture.',
      repair: `Ground one point in ONE concrete scene — a lived scene sourced from the buyer's own detail. ${sceneReq.ask} Until supplied, write ${sceneReq.placeholder} as its own line — never invent a scene, quote, place, or moment and present it as real.`,
    });
  } else if (claimCount >= 1 && sceneReq.status === 'placeholder') {
    needsBuyerInput.push({
      where: sceneReq.placeholderLines.map((n) => (n === 0 ? 'hook' : `line ${n}`)).join(', '),
      claim: 'Unfilled concrete-scene placeholder.',
      ask: sceneReq.ask,
      placeholder: sceneReq.placeholder,
    });
    flags.push({
      code: 'scene_placeholder_unfilled',
      severity: 'warn',
      where: sceneReq.placeholderLines.map((n) => (n === 0 ? 'hook' : `line ${n}`)).join(', '),
      excerpt: sceneReq.placeholder,
      message:
        'Concrete scene is a disclosed placeholder awaiting buyer input — honest draft state. It must be filled with the buyer\'s real moment (or the line cut) before recording/publishing; it must never be voiced or captioned as if it were a real scene.',
      repair: `${sceneReq.ask} Replace the placeholder with their words in substance, or cut the line. Do not fill it with an invented scene.`,
    });
  } else if (claimCount >= 1 && sceneReq.status === 'satisfied' && sceneReq.sourcedFromBuyerDetail === false) {
    flags.push({
      code: 'scene_not_sourced_from_buyer_detail',
      severity: 'fail',
      where: sceneReq.sceneLines.map((n) => (n === 0 ? 'hook' : `line ${n}`)).join(', '),
      excerpt: sceneReq.evidence.slice(0, 120),
      message:
        'A vivid scene is present but it does not use the buyer-supplied detail — presenting an unsourced scene as the buyer\'s lived moment would be a false claim in their voice.',
      repair:
        'Rebuild the scene from the supplied buyer detail (their place, moment, action — no added people, dialogue, or outcome), or replace it with the marked placeholder until they supply the real moment. Never keep an invented scene because it reads well.',
    });
  }
  if (stanceHit.length === 0) {
    flags.push({
      code: 'no_stance',
      severity: 'fail',
      where: 'script',
      excerpt: safeExcerpt(title || hook || lines[0] || ''),
      message: 'No stance detected: no first-person position, verdict, named actor, or rule. The script summarises; it does not argue anything a viewer could agree or disagree with.',
      repair:
        'Take a position the buyer actually holds: name what they stopped/started, who benefits from the current setup, or the rule they now follow ("I was wrong about X", "Stop calling Y safe"). If the buyer holds no position on this topic, ask them — do not manufacture controversy.',
    });
  }
  // 21 Dec body gate: stance+mechanism must live in the spoken
  // body lines. Title/hook-only stance or mechanism fails here
  // even when every other component reads fine.
  const bodyGate = assessScriptBodyStanceMechanism({ ...input, lines });
  if (bodyGate.applicable && !bodyGate.bodyStance) {
    flags.push({
      code: 'no_body_stance', severity: 'fail', where: 'script',
      excerpt: safeExcerpt(title || hook || lines[0] || ''),
      message: `No stance in the script body lines — ${bodyGate.evidence}`,
      repair: bodyGate.repair,
    });
  }
  if (bodyGate.applicable && !bodyGate.bodyMechanism) {
    flags.push({
      code: 'no_body_mechanism', severity: 'fail', where: 'script',
      excerpt: safeExcerpt(lines[0] || title || hook || ''),
      message: `No mechanism in the script body lines — ${bodyGate.evidence}`,
      repair: bodyGate.repair,
    });
  }
  for (const n of neutralHit) {
    flags.push({
      code: 'neutral_summary',
      severity: 'warn',
      where: 'script',
      excerpt: n.label,
      message: `Neutral-summary marker "${n.label}" — hedging where a stance should be.`,
      repair: `Cut "${n.label}" and state the verdict it was avoiding, or cut the line.`,
    });
  }

  // Batch 34 insufficient-evidence scaling: ratios over 1 unique
  // claim line saturate (1/1 anchored, 1/1 verdicts), so one strong
  // line pasted 5x — or a title-only fragment earning free
  // stock/generic points — scored like a full script. Components
  // scale by unique claim evidence (full weight at >= 3 claims);
  // the flag discloses the cap instead of hiding it in the score.
  // Exception: a hook-only read (hook supplied, no script lines —
  // the hook tournament's fragment comparison) is not script
  // evidence and keeps its relative read unscaled.
  const hookOnlyRead = suppliedLines.length === 0 && hook.length > 0;
  const evidenceFactor = hookOnlyRead ? 1 : Math.min(1, claimCount / 3);
  if (evidenceFactor < 1) {
    flags.push({
      code: 'insufficient_evidence',
      severity: 'fail',
      where: 'script',
      excerpt: `${claimCount} unique claim line(s)`,
      message:
        `Only ${claimCount} unique claim line(s) — originality is under-evidenced, so component ` +
        `scores are scaled by ${evidenceFactor.toFixed(2)} (full weight needs at least 3 unique claims).`,
      repair:
        'Write at least 3 distinct claim lines (hook plus points), each with its own anchor and ' +
        'verdict. Duplicates and title fragments do not count as evidence.',
    });
  }
  const scaled = {
    stock: stockScore * evidenceFactor,
    specificity: specificityScore * evidenceFactor,
    stance: stanceScore * evidenceFactor,
    generic: genericScore * evidenceFactor,
  };

  const components = {
    stockPhrases: {
      score: round1(scaled.stock),
      max: 2.5,
      evidence:
        hitIds.size === 0
          ? 'No stock phrases detected.'
          : `${hitIds.size} distinct stock phrase(s) hit (${[...hitIds].join(', ')}), ${stockHits} total occurrence(s).`,
    },
    specificity: {
      score: round1(scaled.specificity),
      max: 3,
      evidence: `${anchored}/${claimCount} claim lines carry a concrete anchor; ${totalAnchors} anchor(s) total; concrete scene: ${sceneReq.status}${sceneReq.sourcedFromBuyerDetail === false ? ' (unsourced)' : ''}. Topic words alone do not count, and a placeholder scene earns only partial credit.${proofCardScenes > 0 || premiseScenes > 0 ? ` Visual evidence: proof card ${proofCardScenes} scene(s) (buyer figures shown), vision-verified premise ${premiseScenes} scene(s) (licence unknown)${proofCardScenes > 0 && premiseScenes > 0 ? ', proof+premise combination credited together' : ''} (+${visualEvidenceCredit} inside the specificity cap).` : ''}${visual.invalidReason ? ' Visual evidence supplied was invalid and rejected — no credit.' : ''}`,
    },
    stance: {
      score: round1(scaled.stance),
      max: 2.5,
      evidence: `Verdicts ${verdictLines}/${claimCount} claim lines; enemy/myth lines ${enemyOrMythLines} (placement: ${enemyReq.status}); lived scenes ${sceneReq.sceneLines.length}, loose scenes ${concreteSceneLines}; stance markers: ${stanceHit.length ? stanceHit.map((m) => m.label).join('; ') : 'none'}${neutralHit.length ? `; neutral markers: ${neutralHit.map((m) => m.label).join('; ')}` : ''}.`,
    },
    genericClaims: {
      score: round1(scaled.generic),
      max: 2,
      evidence: `${generic}/${claimCount} claim lines are safe-generic (abstract/vague, unanchored).`,
    },
  };

  const score = round1(
    Math.max(0, Math.min(10, scaled.stock + scaled.specificity + scaled.stance + scaled.generic))
  );

  return {
    score,
    maxScore: 10,
    components,
    flags,
    needsBuyerInput,
    repairDirectives: [...new Set(flags.map((f) => f.repair))],
    counts: {
      lines: lines.length,
      duplicateLinesRemoved,
      claimLines: claimCount,
      anchoredClaimLines: anchored,
      genericClaimLines: generic,
      stockPhraseHits: stockHits,
      stanceMarkers: stanceHit.length,
      verdictLines,
      enemyOrMythLines,
      concreteSceneLines,
      livedSceneLines: sceneReq.sceneLines.length,
      placeholderSceneLines: sceneReq.placeholderLines.length,
      earlyEnemyOrMyth: enemyReq.status === 'satisfied_early' ? 1 : 0,
      proofCardScenes,
      premiseScenes,
      visualEvidenceCredit,
      bodyStanceLines: bodyGate.stanceLines.length,
      bodyMechanismLines: bodyGate.mechanismLines.length,
    },
    sceneRequirement: sceneReq,
    enemyMythRequirement: enemyReq,
    bodyGate,
    label: LABEL,
  };
}

/** Repair directives as a prompt block for the regeneration pass. */
export function originalityRepairPromptBlock(result: OriginalityResult): string {
  // Batch 103: getter-safe; screened directives never quote into
  // the regeneration prompt.
  const rawDirectives = readField(result, 'repairDirectives').value;
  const directives: string[] = [];
  if (Array.isArray(rawDirectives)) {
    const scan = Math.min(rawDirectives.length, 100);
    for (let i = 0; i < scan; i++) {
      try {
        const d: unknown = rawDirectives[i];
        if (typeof d === 'string' && d && !buyerDetailTainted(d)) {
          directives.push(d);
        }
      } catch { /* withheld */ }
    }
  }
  if (directives.length === 0) {
    return 'ORIGINALITY LINT: passed (no stock phrases, claims anchored, stance present). Keep the specific details and position; do not sand them down in revision.';
  }
  const rawScore = readField(result, 'score').value;
  const score = typeof rawScore === 'number' && Number.isFinite(rawScore)
    ? Math.max(0, Math.min(10, rawScore)) : 0;
  return [
    `ORIGINALITY LINT: ${score}/10 — rewrite applying every directive below. Never invent a number, result, or story to satisfy one; leave the marked placeholder for the buyer instead.`,
    ...directives.map((d) => `- ${d}`),
  ].join('\n');
}

/** Convenience adapter: script lines from scene-like objects. */
export function scriptLinesFromScenes(
  scenes: { voiceoverLine?: string; onScreenCaption?: string }[]
): string[] {
  // Batch 103: getter-safe, bounded.
  try {
    if (!Array.isArray(scenes)) return [];
    const out: string[] = [];
    const scan = Math.min(scenes.length, 100);
    for (let i = 0; i < scan; i++) {
      const line = readField(scenes[i], 'voiceoverLine').value;
      if (typeof line === 'string' && line.trim()) out.push(line.trim());
    }
    return out;
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------------------
// Prompt blocks — force originality upstream
// ---------------------------------------------------------------------------

/** Unrelated domains/objects for the creative cocktail. Deterministic seed. */
export const COCKTAIL_DOMAINS: readonly { domain: string; object: string; mechanism: string }[] = [
  { domain: 'a railway station announcement system', object: 'the departure board', mechanism: 'everything is listed, ranked, and one delay cascades' },
  { domain: 'a street-food stall at closing time', object: 'the last plate of the day', mechanism: 'scarcity is real because the pot is visibly empty' },
  { domain: 'a cricket scorecard', object: 'the run-rate column', mechanism: 'one number quietly decides every later decision' },
  { domain: 'a landlord inspecting a rented room', object: 'the deposit checklist', mechanism: 'small marks nobody noticed become money at the end' },
  { domain: 'a bus conductor with a ticket machine', object: 'the torn ticket stub', mechanism: 'proof of payment is a scrap everyone throws away' },
  { domain: 'a tailor measuring for a shirt', object: 'the measuring tape', mechanism: 'two centimetres off and the whole fit is wrong' },
  { domain: 'a monsoon drain outside a shop', object: 'the blocked grate', mechanism: 'one ignored blockage floods everything upstream' },
  { domain: 'a wedding photographer\'s shot list', object: 'the missed group photo', mechanism: 'the moment everyone wanted is the one nobody scheduled' },
  { domain: 'a pharmacy counter at night', object: 'the strip of tablets', mechanism: 'the dose is small, exact, and not negotiable' },
  { domain: 'a hostel warden doing rounds', object: 'the attendance register', mechanism: 'presence is recorded whether you meant it or not' },
  { domain: 'a fish market auction', object: 'the first bid', mechanism: 'the opening number anchors every price after it' },
  { domain: 'a pressure cooker whistle', object: 'the third whistle', mechanism: 'you count signals because opening early ruins it' },
  { domain: 'a barber\'s chair', object: 'the mirror held behind the head', mechanism: 'you only see the back of your own work when someone shows you' },
  { domain: 'a courier sorting hub', object: 'the mis-sorted parcel', mechanism: 'one wrong label sends the whole journey to the wrong city' },
  { domain: 'a school exam invigilator', object: 'the extra answer sheet', mechanism: 'asking for more paper signals something to the whole room' },
  { domain: 'a temple queue at dawn', object: 'the token number', mechanism: 'everyone waits, but the order was decided hours earlier' },
];

function hashSeed(text: string): number {
  let h = 2166136261;
  for (const c of String(text ?? '')) {
    h ^= c.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Deterministic cocktail pairing for a topic (+ optional seed). */
export function pickCocktailPair(
  topic: string,
  seed = ''
): { domain: string; object: string; mechanism: string } {
  const idx = hashSeed(`${topic}|${seed}`) % COCKTAIL_DOMAINS.length;
  return COCKTAIL_DOMAINS[idx];
}

/**
 * Creative cocktail: combine the topic with one unrelated domain so the
 * angle cannot be produced by a template. The collision must do real work
 * (mechanism mapping), not decorate.
 */
export function creativeCocktailBlock(input: { topic: string; seed?: string }): string {
  // Batch 103: screened topic/seed withheld, getter-safe.
  const topic = promptText(readField(input, 'topic').value, 'the topic');
  const seed = promptText(readField(input, 'seed').value, '');
  const pair = pickCocktailPair(topic, seed);
  return [
    'CREATIVE COCKTAIL — ORIGINALITY BY COLLISION (apply before writing any line):',
    `- Combine two unrelated inputs: [${topic}] × [${pair.domain}]. The borrowed object is ${pair.object}; its mechanism is: ${pair.mechanism}.`,
    `- Map the mechanism onto the topic honestly: name the exact point where the two behave the same way, and build the hook and at least two scenes on that mapping. The viewer should be able to retell the comparison in one sentence.`,
    '- The collision must serve the viewer, not just be weird. If the mapping needs a forced pun to work, drop the pun and keep the mechanism.',
    '- Keep every factual claim about the topic true and sourced from supplied material; the borrowed domain is a lens, never evidence. Never invent numbers to make the analogy land.',
    '- Do not announce the technique ("think of it like…") more than once. Show the object on screen in the first scene if it can be filmed or sourced honestly.',
  ].join('\n');
}

/**
 * Personal anchoring: the buyer's own story/data is the one input no
 * competitor can copy. Asks for it; placeholders stay clearly marked and
 * are never filled with invented detail.
 */
export function personalAnchoringBlock(input: {
  topic: string;
  /** Details the buyer actually supplied; used verbatim, nothing added. */
  suppliedDetails?: string[];
}): string {
  const topic = promptText(readField(input, 'topic').value, 'this topic');
  const rawSupplied = rawSuppliedDetails({
    lines: [],
    suppliedDetails: readField(input, 'suppliedDetails').value as string[],
  });
  // Batch 57: tainted detail withheld whole, never quoted (see
  // buyerDetailTainted); clean details still quote verbatim.
  const supplied = rawSupplied.filter((d) => !buyerDetailTainted(d));
  const withheldDetail = rawSupplied.some((d) => buyerDetailTainted(d));
  const lines = [
    'PERSONAL ANCHORING — THE BUYER\'S OWN DETAIL IS THE ORIGINALITY:',
    `- Anchor at least one scene in the buyer's real experience of ${topic}: their number, their mistake, or their result. Generic advice with a personal anchor beats clever advice without one.`,
  ];
  if (withheldDetail) {
    lines.push(
      '- A supplied buyer detail was withheld whole (sensitive/guarantee/injection pattern) and is never quoted here; ask the buyer for a clean detail instead.',
    );
  }
  if (supplied.length > 0) {
    lines.push(
      '- Buyer-supplied details (use these exactly; do not embellish, round, or extend them):',
      ...supplied.map((d) => `  - ${d}`),
      '- MANDATORY PLACEMENT: at least one scene\'s spoken line must carry the supplied detail itself — the buyer\'s own figure (spelled out in words in voiceover, digits on the caption) and their own situation, not a paraphrase into generic advice. Designate that scene before writing the others. The script is checked deterministically for the detail; a script that ignores it is sent back, and if it still ignores it the detail is anchored into a scene verbatim — writing it in yourself, in context, always reads better.'
    );
  } else {
    lines.push(
      '- No personal detail was supplied. Write the anchor scene with clearly marked placeholders the buyer fills before recording:',
      '  - [YOUR NUMBER: the actual amount/timeframe from your own experience]',
      '  - [YOUR MISTAKE: what you actually did, when, and what it cost you]',
      '  - [YOUR RESULT: your real before → after, and how long it took]',
      '- NEVER fill a placeholder with an invented number, mistake, or result, and never write a first-person story the buyer did not tell. A visible placeholder is honest; a fabricated anecdote is a false claim in the buyer\'s voice.',
      '- If the buyer declines to share a personal detail, anchor in a concrete observable situation instead (a named place, object, or moment anyone can verify) — still no invented statistics.'
    );
  }
  lines.push(
    '- The anchor must change what the viewer believes, not decorate the script: put it where the claim needs evidence, and let the stance come from it.'
  );
  return lines.join('\n');
}

export const REMIX_TWIST_TYPES: readonly { id: string; label: string; how: string }[] = [
  { id: 'domain_swap', label: 'domain swap', how: 'same structure, the examples come from a different world (the buyer\'s trade, city, or daily routine)' },
  { id: 'audience_swap', label: 'audience swap', how: 'same beats, aimed at the viewer the original ignored (beginners instead of experts, renters instead of owners)' },
  { id: 'stakes_swap', label: 'stakes swap', how: 'same shape, the cost of failure is different and named (money, time, embarrassment — pick the real one)' },
  { id: 'proof_swap', label: 'proof swap', how: 'same promise, the evidence is the buyer\'s own demo/receipt/result instead of the reference\'s proof' },
  { id: 'constraint_twist', label: 'constraint twist', how: 'same format under a harder rule (one take, one object, no cuts, 15 seconds) that changes the content' },
  { id: 'verdict_flip', label: 'verdict flip', how: 'same structure, the conclusion argues the opposite of the reference — only if the buyer genuinely holds that position' },
];

/**
 * Format remix with a named twist: structure may be borrowed, but the
 * twist must be declared before writing and must change the content, not
 * just the wording. Complements brainRules.formatRemixGate (overlap check).
 */
export function formatRemixTwistBlock(input: {
  topic: string;
  referenceStructure?: string;
}): string {
  const topic = promptText(readField(input, 'topic').value, 'this topic');
  const ref = promptText(readField(input, 'referenceStructure').value, '');
  return [
    'FORMAT REMIX — BORROW STRUCTURE, NAME THE TWIST:',
    ref
      ? `- Reference structure to borrow (beats only, never wording, footage, or topic): ${ref}`
      : '- Borrow only the reference\'s structure: hook type, beat order, payoff shape, CTA shape. Never its wording, footage, examples, or topic.',
    `- Before writing scenes, declare the twist in one line: "Twist: <type> — <how it changes the content for ${topic}>". A remix without a declared twist is a copy with new nouns.`,
    '- Pick ONE twist type:',
    ...REMIX_TWIST_TYPES.map((t) => `  - ${t.label}: ${t.how}.`),
    '- The twist must be visible in the hook or first scene, not saved for the end; a viewer who saw the reference should recognise the format and immediately see what is different.',
    '- Every example, number, and story must be the buyer\'s own or clearly placeholder-marked for them. If a line would still read as the reference creator\'s, rewrite it.',
  ].join('\n');
}

/**
 * Stance-first generation (batch 5): every point is a verdict, not a topic.
 * Rapid-list points especially degenerate into chapter headings; this block
 * forces position + enemy/myth + one concrete scene per point, upstream.
 */
export function stanceFirstBlock(): string {
  return [
    'STANCE-FIRST — POINTS ARE VERDICTS, NOT TOPICS:',
    '- Write the verdict before the topic: each point (every numbered point in a rapid list) opens with a position a viewer could disagree with — "Stop calling X safe", "I was wrong about Y", "X is the trap, not Z" — then earns it. A point that could be a chapter heading ("inflation reduces purchasing power") is not a point yet; rewrite it until it argues something.',
    '- Name the enemy or the myth in the hook or point 1: the actor whose incentive keeps things as they are (who profits, charges, or counts on the viewer doing nothing) or the belief the buyer held that turned out wrong. Argue against a practice, incentive, or belief — never against a person or group, and never a position the buyer does not hold.',
    '- Ground at least one point in ONE concrete scene: who, where, when — a moment a camera could have caught (a receipt checked at a table, a rent hike in a named month, a quoted sentence). Use the buyer\'s supplied detail for this when given; otherwise a clearly marked placeholder or an observable situation. Never invent the scene, quote, or number.',
    '- No neutral-summary hedging ("several factors", "it depends", "in conclusion"): if the honest answer is conditional, state the condition as the verdict ("Safe for the bank, not for you").',
  ].join('\n');
}

/** All originality blocks as one prompt section (coordinator wiring). */
export function originalityPromptBlock(input: {
  topic: string;
  seed?: string;
  suppliedDetails?: string[];
  buyerDetail?: string;
  referenceStructure?: string;
}): string {
  // Batch 103: getter-safe field reads; each block screens its
  // own topic/detail/reference before quoting into the prompt.
  const topic = readField(input, 'topic').value as string;
  const seed = readField(input, 'seed').value as string;
  const suppliedDetails = readField(input, 'suppliedDetails').value as string[];
  const buyerDetail = readField(input, 'buyerDetail').value as string;
  const referenceStructure = readField(input, 'referenceStructure').value as string;
  return [
    stanceFirstBlock(),
    concreteSceneBlock({ buyerDetail, suppliedDetails }),
    creativeCocktailBlock({ topic, seed }),
    personalAnchoringBlock({ topic, suppliedDetails }),
    formatRemixTwistBlock({ topic, referenceStructure }),
    'HOOK ORIGINALITY GATE: a generic list/numbered-harm hook ("5 reasons 40,000 rupees rot", "5 ways 30 squats go wrong") is eliminated before ranking and blocks agency approval even with stance words, a figure traced to the buyer detail, or a mechanism word — each alone is insufficient. A numbered hook survives only with BOTH a specific mechanism (named process + causal verb, not a topic label or harm verb) AND the buyer-traced stake (buyer figure + its unit/object) in the hook itself; otherwise drop the list shape for a non-numbered specific hook. Scene 1 must open on sourced material (creator/premise/stock/proof) whenever any exists; a text-card hook is a disclosed fallback only when none does.',
    'ORIGINALITY STANDARD: sharp, real stance, vivid, honest. No hype, no false claims, never invent numbers. If a line could appear unchanged in any competitor\'s script on this topic, rewrite it or cut it.',
  ].join('\n\n');
}

/**
 * Batch 4: did the script actually use the buyer-supplied detail?
 * Live detail run (12 Dec) fed the detail to the prompt and the model
 * ignored it — generic rent line, no supplied number. Deterministic
 * check: a supplied number/amount appearing in hook/lines, or at least
 * two salient content words from the detail. Absence triggers one
 * repair retry quoting the detail; still absent = disclosed, never
 * silently claimed as personal.
 *
 * Batch 5: voiceover forbids digits, so a figure spelled out in words
 * ("eighteen thousand rupees") is the compliant spoken form and must
 * count as used; verbatim containment of the detail also counts.
 */
const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

/** Spell an integer 0–999,999,999 in words (western scales; lakh/crore in
 * the buyer's own text are preserved as words by the caller). */
export function spellInteger(n: number): string {
  if (!Number.isFinite(n) || n < 0) return String(n);
  n = Math.floor(n);
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : '');
  if (n < 1000) return `${ONES[Math.floor(n / 100)]} hundred${n % 100 ? ` ${spellInteger(n % 100)}` : ''}`;
  const scales: [number, string][] = [[1_000_000, 'million'], [1000, 'thousand']];
  for (const [value, name] of scales) {
    if (n >= value) {
      const head = Math.floor(n / value);
      const rest = n % value;
      return `${spellInteger(head)} ${name}${rest ? ` ${spellInteger(rest)}` : ''}`;
    }
  }
  return String(n);
}

/** Spell one numeric token ("18,000" / "3.5" / "2025") for voiceover. */
export function spellNumberToken(token: string): string {
  const bare = token.replace(/,/g, '');
  // Four-digit years read as "twenty twenty-five", not "two thousand…".
  if (/^(19|20)\d{2}$/.test(bare) && !token.includes(',')) {
    const y = Number(bare);
    const tail = y % 100;
    return `${spellInteger(Math.floor(y / 100))} ${tail === 0 ? 'hundred' : tail < 10 ? `oh ${ONES[tail]}` : spellInteger(tail)}`;
  }
  const [intPart, fracPart] = bare.split('.');
  let out = spellInteger(Number(intPart));
  if (fracPart) out += ` point ${fracPart.split('').map((c) => ONES[Number(c)]).join(' ')}`;
  return out;
}

/** Buyer's words with figures spelled for voiceover (digits forbidden
 * there; ₹/$/% become words). No word is added beyond currency/unit names
 * the symbols themselves mean, and no figure is changed. */
export function spellFiguresForVoice(text: string): string {
  return String(text ?? '')
    .replace(/₹\s?(\d(?:[\d,]*\d)?(?:\.\d+)?)/g, (_m, n: string) => `${spellNumberToken(n)} rupees`)
    .replace(/\$\s?(\d(?:[\d,]*\d)?(?:\.\d+)?)/g, (_m, n: string) => `${spellNumberToken(n)} dollars`)
    .replace(/(\d(?:[\d,]*\d)?(?:\.\d+)?)\s?%/g, (_m, n: string) => `${spellNumberToken(n)} percent`)
    .replace(/\d(?:[\d,]*\d)?(?:\.\d+)?/g, (n) => spellNumberToken(n));
}

function trimNum(n: number): string {
  return String(Math.round(n * 100) / 100);
}

/** Indian-scale spelling for >= 1 lakh ("two lakh forty thousand"). */
export function spellIndian(n: number): string {
  if (!Number.isFinite(n) || n < 100000 || !Number.isInteger(n)) return '';
  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const rest = n % 100000;
  const parts: string[] = [];
  if (crore) parts.push(`${spellInteger(crore)} crore`);
  if (lakh) parts.push(`${spellInteger(lakh)} lakh`);
  if (rest) parts.push(spellInteger(rest));
  return parts.join(' ');
}

export function buyerDetailUsed(detail: string, texts: string[]): { used: boolean; evidence: string } {
  const d = typeof detail === 'string' ? detail.trim() : '';
  if (!d) return { used: false, evidence: 'No buyer detail supplied.' };
  // Batch 103: screened detail never counts as used — secret/
  // token/leet codes are not supplied numbers, and the detail is
  // never quoted in evidence.
  if (buyerDetailTainted(d)) {
    return {
      used: false,
      evidence: 'Supplied buyer detail withheld whole (screened sensitive/claim text) — codes in it never count as supplied numbers and it is never quoted.',
    };
  }
  const safeTexts: string[] = [];
  try {
    if (Array.isArray(texts)) {
      const scan = Math.min(texts.length, 100);
      for (let i = 0; i < scan; i++) {
        const t: unknown = texts[i];
        if (typeof t === 'string') safeTexts.push(t);
      }
    }
  } catch {
    return { used: false, evidence: 'Script texts corrupt (unmeasured) — detail use unproven.' };
  }
  const hay = safeTexts.join(' ').toLowerCase();
  const numbers = d.match(/\d(?:[\d,]*\d)?(?:\.\d+)?/g) ?? [];
  for (const n of numbers) {
    const bare = n.replace(/,/g, '');
    if (hay.replace(/,/g, '').includes(bare)) return { used: true, evidence: `Supplied number ${n} appears in the script.` };
    // Spelled forms: western ("two hundred forty thousand") and Indian
    // ("two lakh forty thousand", "2.4 lakh") — voiceover forbids digits,
    // so any of these is the figure landing.
    const value = Number(bare);
    const forms = [spellNumberToken(n).toLowerCase(), spellIndian(value)];
    for (const spelled of forms) {
      if (spelled && new RegExp(`\\b${spelled.replace(/[-\s]+/g, '[-\\s]+')}\\b`).test(hay)) {
        return { used: true, evidence: `Supplied number ${n} appears spelled out ("${spelled}") in the script.` };
      }
    }
    if (value >= 100000) {
      const lakh = trimNum(value / 100000);
      const crore = trimNum(value / 10000000);
      if (new RegExp(`\\b${lakh.replace('.', '\\.')}\\s*(lakh|lakhs)\\b`).test(hay) ||
          new RegExp(`\\b${crore.replace('.', '\\.')}\\s*(crore|crores)\\b`).test(hay)) {
        return { used: true, evidence: `Supplied number ${n} appears in lakh/crore form in the script.` };
      }
    }
  }
  // Batch 5: when the buyer supplied a figure, topic words alone do not
  // count as using the detail — that is exactly how both batch-4 live
  // runs "anchored" generically while the number never landed.
  if (numbers.length > 0) {
    return { used: false, evidence: `Supplied figure(s) ${numbers.join(', ')} not found in script in digit, spelled, or lakh/crore form (topic words alone do not count).` };
  }
  const normDetail = normalise(d).trim();
  if (normDetail.length >= 12 && normalise(hay).includes(normDetail)) {
    return { used: true, evidence: 'Buyer detail appears verbatim in the script.' };
  }
  const stop = new Set('that this with from have been were they them then than into over under about would could should their there these those because while which'.split(' '));
  const salient = [...new Set(d.toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter((w) => w.length >= 5 && !stop.has(w)))];
  const hits = salient.filter((w) => hay.includes(w));
  if (hits.length >= 2) return { used: true, evidence: `Detail words in script: ${hits.join(', ')}.` };
  return { used: false, evidence: `Supplied detail not found in script (numbers ${numbers.join(', ') || 'none'}; detail words matched: ${hits.join(', ') || 'none'}).` };
}

// ---------------------------------------------------------------------------
// Deterministic buyer-detail anchoring (batch 5)
// ---------------------------------------------------------------------------

export interface AnchorableScene {
  voiceoverLine?: string;
  onScreenCaption?: string;
}

export interface BuyerDetailAnchorResult<T extends AnchorableScene> {
  scenes: T[];
  /** True only when the detail was absent and has now been anchored in. */
  anchored: boolean;
  /** Index of the designated scene, or null when nothing was anchored. */
  sceneIndex: number | null;
  spokenLine: string | null;
  caption: string | null;
  /** generationRepairs disclosure; null when no anchoring happened. */
  disclosure: string | null;
  /** buyerDetailUsed verdict over hook + spoken lines + captions, after. */
  evidence: string;
  usedAfter: boolean;
}

function salientWords(detail: string): string[] {
  const stop = new Set('that this with from have been were they them then than into over under about would could should their there these those because while which'.split(' '));
  return [...new Set(detail.toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter((w) => w.length >= 4 && !stop.has(w)))];
}

/**
 * The clause of the buyer's detail that carries the anchor: the sentence
 * with a figure if there is one, else the first sentence; windowed around
 * the figure when very long. Only the buyer's own words are ever kept —
 * trimming drops words, it never adds or changes any.
 */
export function buyerDetailClause(detail: string): string {
  // Batch 57: tainted detail yields no clause — never anchored,
  // spoken or captioned verbatim.
  if (buyerDetailTainted(detail)) return '';
  const d = String(detail ?? '').trim().replace(/\s+/g, ' ').slice(0, 600);
  if (!d) return '';
  const sentences = d.split(/(?<=[.!?])\s+|;\s*/).map((s) => s.trim()).filter(Boolean);
  let clause = sentences.find((s) => /\d/.test(s)) ?? sentences[0] ?? d;
  // Rapid cadence: a long clause sheds its subordinate tail ("…while my
  // rent rose") — words are dropped, never added — keeping the segment
  // that carries the figure.
  if (clause.split(/\s+/).length > 13) {
    const parts = clause.split(/\s+\b(?:while|because|but|so that|and then)\b\s+/i).map((x) => x.trim()).filter(Boolean);
    const core = parts.find((x) => /\d/.test(x) && x.split(/\s+/).length >= 5);
    if (core) clause = core;
  }
  const ws = clause.replace(/[.!?]+$/, '').split(/\s+/).filter(Boolean);
  if (ws.length <= 24) return ws.join(' ');
  const numIdx = ws.findIndex((w) => /\d/.test(w));
  const centre = numIdx >= 0 ? numIdx : 0;
  const start = Math.max(0, Math.min(centre - 8, ws.length - 24));
  return ws.slice(start, start + 24).join(' ').replace(/^[,;:]\s*/, '');
}

/**
 * Batch 5: buyer detail lands by construction. Batch 4 proved prompt-only
 * anchoring is ignored by the model in both live detail runs, and the
 * repair retry can be budget-blocked. So after the retry opportunity, if
 * the detail is still absent from hook/spoken lines, anchor it
 * deterministically into one designated scene:
 *
 * - spoken line = buyer's own clause, figures spelled out (voiceover
 *   digit rule), with at most the framing word "Mine:" when the clause is
 *   a fragment rather than the buyer's own sentence;
 * - caption = buyer's verbatim words around the figure (digits kept
 *   on screen), so sound-off viewers see the real number;
 * - designated scene = best topical overlap, preferring a generic
 *   (unanchored) line so a weak point is replaced, not a strong one;
 *   first/last scenes are deprioritised (hook / CTA).
 *
 * Nothing is invented: every content word and figure is the buyer's.
 * The replaced line is quoted in the disclosure so a human can restore
 * it. No detail supplied, or detail already used → scenes unchanged.
 */
export function anchorBuyerDetail<T extends AnchorableScene>(
  detail: string,
  scenes: T[],
  opts: { hook?: string; reason?: string } = {}
): BuyerDetailAnchorResult<T> {
  // Batch 103: getter-safe — a throwing scene/opts getter fails
  // closed generic, never throws echoing, nothing anchored.
  try {
    return anchorBuyerDetailInner(detail, scenes, opts);
  } catch {
    return {
      scenes: Array.isArray(scenes) ? scenes : [],
      anchored: false,
      sceneIndex: null,
      spokenLine: null,
      caption: null,
      disclosure: 'Buyer detail anchoring withheld — input corrupt (unmeasured), script unchanged.',
      evidence: 'Anchoring unmeasured — corrupt input, never echoed.',
      usedAfter: false,
    };
  }
}
function anchorBuyerDetailInner<T extends AnchorableScene>(
  detail: string,
  scenes: T[],
  opts: { hook?: string; reason?: string } = {}
): BuyerDetailAnchorResult<T> {
  const d = typeof detail === 'string' ? detail.trim() : '';
  const list = Array.isArray(scenes) ? scenes : [];
  const textsOf = (ss: T[]) => [
    opts.hook ?? '',
    ...ss.map((s) => s.voiceoverLine ?? ''),
    ...ss.map((s) => s.onScreenCaption ?? ''),
  ];
  if (!d || list.length === 0) {
    return {
      scenes: list,
      anchored: false,
      sceneIndex: null,
      spokenLine: null,
      caption: null,
      disclosure: null,
      evidence: !d ? 'No buyer detail supplied; script unchanged.' : 'No scenes to anchor into.',
      usedAfter: false,
    };
  }
  if (buyerDetailTainted(d)) {
    // Batch 57: never anchor a phone/guarantee/injection detail into
    // a spoken line or caption; scenes stay exactly as supplied.
    return {
      scenes: list,
      anchored: false,
      sceneIndex: null,
      spokenLine: null,
      caption: null,
      disclosure: 'Buyer detail withheld whole (sensitive/guarantee/injection pattern) — never anchored, spoken or echoed; ask the buyer for a clean detail.',
      evidence: 'Supplied buyer detail withheld — sourcing unmeasured, script unchanged.',
      usedAfter: false,
    };
  }
  const spokenCheck = buyerDetailUsed(d, [opts.hook ?? '', ...list.map((s) => s.voiceoverLine ?? '')]);
  if (spokenCheck.used) {
    return {
      scenes: list,
      anchored: false,
      sceneIndex: null,
      spokenLine: null,
      caption: null,
      disclosure: null,
      evidence: spokenCheck.evidence,
      usedAfter: true,
    };
  }

  const clause = buyerDetailClause(d);
  const spelled = spellFiguresForVoice(clause);
  const firstPerson = /^(i|we|my|our)\b/i.test(clause);
  const hasFigure = /\d/.test(clause);
  // Fragment ("₹18,000 rent in Bhubaneswar") gets the one framing word;
  // the buyer's own sentence stands as written.
  const spokenLine = firstPerson || (!hasFigure && clause.split(/\s+/).length >= 6)
    ? `${spelled.charAt(0).toUpperCase()}${spelled.slice(1)}.`
    : `Mine: ${spelled}.`;

  // Caption: verbatim window around the figure (<=7 words, digits kept);
  // without a figure, the clause's opening words.
  const cws = clause.split(/\s+/).filter(Boolean);
  let caption: string;
  if (cws.length <= 7) {
    caption = clause;
  } else {
    const numIdx = cws.findIndex((w) => /\d/.test(w));
    const start = numIdx >= 0 ? Math.max(0, Math.min(numIdx - 2, cws.length - 7)) : 0;
    caption = cws.slice(start, start + 7).join(' ');
  }
  caption = caption.replace(/[.!?]+$/, '');

  const salient = salientWords(d);
  let bestIdx = 0;
  let bestScore = -Infinity;
  list.forEach((scene, i) => {
    const line = (scene.voiceoverLine ?? '').toLowerCase();
    const overlap = salient.filter((w) => line.includes(w)).length;
    let score = overlap * 3;
    if (concreteAnchors(scene.voiceoverLine ?? '').length === 0) score += 2; // replace a generic point
    if (i === 0 && list.length > 1) score -= 1; // keep the hook scene
    if (i === list.length - 1 && list.length >= 4) score -= 1; // keep the CTA scene
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  });

  const replaced = (list[bestIdx].voiceoverLine ?? '').trim();
  const next = list.map((scene, i) =>
    i === bestIdx ? { ...scene, voiceoverLine: spokenLine, onScreenCaption: caption } : scene
  );
  const after = buyerDetailUsed(d, textsOf(next));
  const disclosure =
    `Buyer detail anchored deterministically in scene ${bestIdx + 1} (${promptText(opts.reason, 'model ignored the supplied detail')}): ` +
    `spoken line set to the buyer's own words "${spokenLine}" and caption to "${caption}"` +
    `${replaced ? `, replacing "${safeExcerpt(replaced)}"` : ''}. ` +
    'No detail invented — content words and figures are the buyer\'s verbatim; added wording is framing only ("Mine:") and spelled-out figures for voiceover. ' +
    `Detail-used check after anchoring: ${after.used ? 'passes' : 'STILL FAILS'} (${after.evidence})`;
  return {
    scenes: next,
    anchored: true,
    sceneIndex: bestIdx,
    spokenLine,
    caption,
    disclosure,
    evidence: after.evidence,
    usedAfter: after.used,
  };
}
