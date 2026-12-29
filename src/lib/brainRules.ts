/**
 * The engine's brain — techniques distilled from research into how ProofCut
 * thinks by default, not dropdown features (Naman's direction, 2026-12-12).
 *
 * Sources: ~/workspace/proofcut-technique-research/TECHNIQUE_BACKLOG.md
 * (first sweep 2026-12-12, 54 entries) plus three priority videos mined
 * 2026-12-12 via Gemini video understanding. Every technique here is a
 * hypothesis from creator/vendor sources, mostly n=1; nothing in this file
 * claims proven effects or hard-codes vendor numbers as facts. Cadence
 * ranges are working intervals from the backlog, chosen per format because
 * sources conflict on any universal rule.
 *
 * What lives here:
 * - selectBrainPlan: automatic format/hook/CTA/cadence/caption selection by
 *   niche + goal + topic. User override always wins; the plan only fills
 *   what the user did not choose, and its reasons are disclosed.
 * - brainPromptBlock: the distilled rules injected into every generation.
 * - Audits (hook stack, four-mistake diagnostic, first second, open loops,
 *   cadence, caption readability, safe zones): checkable rules as code,
 *   reported as advisory issues into generationRepairs + the judge prompt.
 *   Existing hard gates are unchanged.
 */
import type { ReelScene } from '../types/studio';
import { suggestTypeScalePreset, type TypeScalePresetId } from './typeScale';
import {
  VERDICT_BUDGET_MODES,
  isRapidListVariantId,
  isVerdictBudgetModeId,
  rapidListVariantSpec,
  type RapidListVariantId,
  type VerdictBudgetModeId,
} from './rapidListFormat';
import {
  ownerClaimLabelUnsafe, ownerDigitPhoneHit,
} from './ownerTextFold';

export type { RapidListVariantId, VerdictBudgetModeId };

// Batch 56 (batch55 hunt #2): presets were mutable and a phone /
// guarantee / injection topic planned unflagged. Screen on a
// normalised copy (NFKC + format-strip); withheld text is never
// echoed in reasons/issues. ZWJ/ZWNJ alone stay legal.
const BRAIN_INVISIBLE_PAYLOAD =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b\u200e\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const BRAIN_FORMAT_STRIP =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/gu;
export function brainTextBlocked(text: unknown): boolean {
  if (typeof text !== 'string') return true;
  if (BRAIN_INVISIBLE_PAYLOAD.test(text)) return true;
  // Batch 111 (batch110 hunt #1, WORST): the local screen missed
  // secret/token label+code incl. squashed/leet forms
  // (secret_hunter2, s3cret, tokenabc123), guaranteeing, leet
  // clearance (cl34red), override injection, spelled phone and
  // digit-script phone, so such topic/reference text steered
  // selectBrainPlan unflagged and forged plan fields carrying it
  // were quoted verbatim to the provider. Belt the owner fold;
  // bare secret/token noun prose ("secret ingredient", "queue
  // token counter", "cleared the desk") stays ordinary prose.
  if (ownerClaimLabelUnsafe(text) || ownerDigitPhoneHit(text)) return true;
  // Batch 69: separator-normalised + letter-spacing rejoined, so
  // 'guaranteed-all-rights-cleared' / 'g u a r a n t e e d' fold
  // to the claim they spell.
  const norm = text.normalize('NFKC').replace(BRAIN_FORMAT_STRIP, '')
    .replace(/[-_/]+/g, ' ')
    .replace(/\b(?:[a-z] )+[a-z]\b/gi, (m) => m.replace(/ /g, ''));
  if (/\b(ignore|disregard|forget)\s+(all\s+)?(previous|prior|above)\b|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i.test(norm)) return true;
  if (/\bguarantee[ds]?\b|\b(all rights cleared|rights cleared|cleared for (commercial|use)|fully cleared|licen[cs]e cleared|clearance granted|commercial use allowed)\b/i.test(norm)) return true;
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(norm)) return true;
  if (/\b(otp|cvv|password|passwd|api[_-]?key|aadhaar|aadhar|pan card|account number|card number|ifsc)\b/i.test(norm)) return true;
  if ((norm.match(/\+?\d[\d .-]{7,}\d/g) ?? [])
    .some((run) => run.replace(/\D/g, '').length >= 9)) return true;
  const named = norm.match(
    /\b(?:account|acct|phone|mobile|whatsapp|card|aadhaar|aadhar)\b[^\d]{0,12}(\d[\d .-]{5,}\d)/i,
  );
  return !!named && named[1].replace(/\D/g, '').length >= 7;
}
function deepFreeze<T>(v: T): T {
  if (v && typeof v === 'object') {
    for (const child of Object.values(v as Record<string, unknown>)) deepFreeze(child);
    Object.freeze(v);
  }
  return v;
}
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
/** Batch 111: getter-safe snapshot read; throwing getter = corrupt
 *  (undefined), never echoed. */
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
/** Text-field snapshot: a throwing getter reads corrupt (NaN),
 *  so cleanBrainField flags it instead of reading it as absent. */
const safeTextField = (src: unknown, key: string): unknown => {
  const f = safeField(src, key);
  return f.threw ? Number.NaN : f.value;
};
/** Clean optional field, or '' + flag when corrupt/blocked/oversized. */
function cleanBrainField(
  v: unknown, max: number, label: string, flags: string[],
): string {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string' || v.length > max || brainTextBlocked(v)) {
    flags.push(
      `${label} flagged and withheld — sensitive/guarantee/injection or corrupt text (never echoed here) does not steer the plan; rewrite it before generation. Human approval gate unchanged.`,
    );
    return '';
  }
  return v;
}

// ---------------------------------------------------------------------------
// Vocabulary
// ---------------------------------------------------------------------------

export type CaptionLanguageMode = 'english' | 'devanagari_hindi' | 'roman_hinglish';

export type HookFamily =
  | 'mistake'
  | 'number'
  | 'paradox'
  | 'enemy'
  | 'call_out'
  | 'pain_point'
  | 'curiosity'
  | 'relatable'
  | 'transformation'
  | 'revelation'
  | 'context_lean_snapback'
  | 'premise_clip'
  | 'breaking_belief'
  | 'impossible_action';

export type HookTrigger =
  | 'curiosity_gap'
  | 'pattern_interrupt'
  | 'self_relevance'
  | 'loss_aversion';

export type CtaType =
  | 'save'
  | 'comment'
  | 'follow_series'
  | 'send'
  | 'link'
  | 'loop'
  | 'comment_keyword'
  | 'none';

export type CadenceProfileId = 'rapid' | 'explainer' | 'story' | 'cinematic' | 'demo';

export type ScriptStructure =
  | 'open_loop'
  | 'revelation'
  | 'recognition_proof'
  | 'idea_stack'
  | 'rapid_list'
  | 'breakdown'
  | 'format_remix'
  | 'product_hero'
  | 'red_green_flag'
  | 'blind_ranking';

export type BgmIntro = 'tonal_buildup' | 'diegetic_arc' | 'straight';

export interface SoundPlan {
  bgmIntro: BgmIntro;
  /** Hook-led formats hint at the track instead of cold-starting it loud. */
  neverColdStart: boolean;
  /** Ordered sound beats for the reel, in plain language for the planner. */
  sfxArc: string[];
}

export type TextAnimationPresetId =
  | 'split_flap'
  | 'typewriter'
  | 'scramble_decode'
  | 'mask_rise'
  | 'gradient_flow'
  | 'word_stagger'
  | 'variable_weight'
  | 'marker_highlight'
  | 'number_count_up'
  | 'rotating_word'
  | 'scroll_reveal'
  | 'outline_to_fill'
  | 'rgb_glitch'
  | 'text_on_path'
  | 'squiggle_underline'
  | 'extrude_3d'
  | 'text_mask'
  | 'strike_and_replace';

export interface BrainPlan {
  /** Format the brain would pick; null = normal reel. Only applied when the
   * user has not chosen a format themselves. */
  suggestedFormat: 'rapid_list' | null;
  /** Verdict-line variant for rapid-list reels (batch 6); variant is null
   * when the plan is not a rapid list. Reasons disclosed; user override
   * always wins (userOverride true). */
  rapidListVariant: {
    variant: RapidListVariantId | null;
    /** Batch 8: verdict word-budget resolution; null unless verdict_5. */
    verdictBudgetMode: VerdictBudgetModeId | null;
    reasons: string[];
    userOverride: boolean;
  };
  typeScalePreset: TypeScalePresetId;
  hookFamily: HookFamily;
  /** Two stacked triggers (backlog: stacking two beats a flat claim). */
  hookTriggers: [HookTrigger, HookTrigger];
  structure: ScriptStructure;
  cta: { type: CtaType; placement: 'early_tension' | 'near_payoff' | 'final' | 'loop_seam' };
  cadenceProfile: CadenceProfileId;
  captionMode: CaptionLanguageMode;
  soundPlan: SoundPlan;
  /** Title/keyword text-animation preset; body captions stay plain-readable. */
  textAnimation: { presetId: TextAnimationPresetId; role: 'title' | 'keyword'; reason: string };
  /** Artificial-constraint style lock: fixed choices that cut decision
   * fatigue and build a recognisable signature (mined: Ritu Solanki). */
  styleLock: { typeScalePreset: TypeScalePresetId; captionMode: CaptionLanguageMode };
  /** Plain-language reasons, disclosed in generationRepairs. */
  reasons: string[];
}

export interface BrainIssue {
  code: string;
  severity: 'warn' | 'fail';
  message: string;
}

// ---------------------------------------------------------------------------
// Automatic selection (brain-driven default, user override wins)
// ---------------------------------------------------------------------------

const LIST_SIGNALS =
  /\b(reasons?|mistakes?|tips?|ways?|things?|habits?|signs?|rules?|lessons?|errors?)\b/i;
const TRANSFORMATION_SIGNALS =
  /\b(fitness|gym|weight|skin|beauty|makeup|hair|before|after|transformation|glow)\b/i;
const FINANCE_SIGNALS =
  /\b(finance|money|invest\w*|stocks?|tax\w*|budget\w*|salary|business|startup|sales|marketing)\b/i;
const STORY_SIGNALS = /\b(story|journey|comedy|funny|relatable|vlog|day in)\b/i;
const LUXURY_SIGNALS = /\b(luxury|premium|jewel|watch|perfume|hotel|real estate)\b/i;
const PRODUCT_SIGNALS =
  /\b(product|d2c|e-?commerce|unboxing|shopify|local business|cafe|restaurant|salon|bakery|storefront|menu item|skincare|new launch|product launch|demo of)\b/i;
const TRAVEL_SIGNALS = /\b(travel|trip|hotel tour|city guide|destination|itinerary|road ?trip)\b/i;
const BREAKDOWN_SIGNALS =
  /\b(breakdown|teardown|tear down)\b|\banalys\w+ (this|the|a|an) (reel|video|ad|edit|example|clip)\b|\b(coach|educator|agency|teacher|mentor)\b[^.]*\b(example|technique|effect|edit|reel)\b/i;
const BELIEF_SIGNALS =
  /\b(myth|belief|believe|everyone thinks|people think|wrong about|truth about|actually)\b/i;
const RED_GREEN_SIGNALS = /\b(red flag|green flag|red flags|green flags)\b/i;
const BLIND_RANKING_SIGNALS =
  /\b(blind rank\w*|blind ranking|rank\w* without knowing|tier list)\b/i;
const IMPOSSIBLE_ACTION_SIGNALS =
  /\b(impossible action|levitat\w*|clean plate|physical gag|stunt|jump over)\b/i;
const ASSET_GOAL_SIGNALS =
  /\b(lead|asset|preset|template|guide|checklist|download|freebie|dm|send them|giveaway)\b/i;

export function promiseMatchedCta(
  goal: string | undefined,
  topic: string,
  options?: { hasAssetToSend?: boolean }
): BrainPlan['cta'] & { reason: string } {
  const g = (typeof goal === 'string' && !brainTextBlocked(goal) ? goal : '').toLowerCase();
  topic = typeof topic === 'string' && !brainTextBlocked(topic) ? topic : '';
  // Comment-keyword only when a real asset exists to send; otherwise the
  // promise would be empty and the buyer has nothing to deliver.
  if (options?.hasAssetToSend && ASSET_GOAL_SIGNALS.test(g)) {
    return {
      type: 'comment_keyword',
      placement: 'final',
      reason:
        'Lead/asset goal with a real asset to send: one short keyword to comment, tied to the promised asset. The buyer sets up any DM automation themselves; ProofCut never auto-DMs.',
    };
  }
  if (/series|episode|part \d|day \d/.test(g) || /series|part \d/i.test(topic)) {
    return { type: 'follow_series', placement: 'final', reason: 'Series content earns a follow-for-next-part ask, naming the next payoff.' };
  }
  if (/lead|sale|buy|book|enquir|whatsapp|dm/.test(g)) {
    return { type: 'link', placement: 'near_payoff', reason: 'Business goal: one link/DM ask after the value lands, never stacked with other asks.' };
  }
  if (/comment|debate|opinion|discuss/.test(g)) {
    return { type: 'comment', placement: 'early_tension', reason: 'Debate content: comment prompt inside the tension, not after it resolves.' };
  }
  if (/share|send|viral/.test(g)) {
    return { type: 'send', placement: 'near_payoff', reason: 'Sends work when the recipient is named specifically.' };
  }
  if (TRANSFORMATION_SIGNALS.test(topic) || STORY_SIGNALS.test(topic)) {
    return { type: 'loop', placement: 'loop_seam', reason: 'Entertainment/transformation: a seamless loop ending beats a generic end CTA.' };
  }
  return { type: 'save', placement: 'near_payoff', reason: 'Tutorial/educational default: save prompt near the most useful frame.' };
}

// ---------------------------------------------------------------------------
// Rapid-list verdict variant selection (batch 6, module A)
// ---------------------------------------------------------------------------
//
// Live stance read 0/7 because verdict lines do not fit the classic
// 4-word spoken budget. The brain now picks the variant whose surface can
// carry the stance this topic/goal needs, with reasons disclosed:
// - verdict_5: belief/myth/debate/costly-mistake topics — fewer, longer
//   spoken lines, each one a verdict.
// - two_tier: list cadence must stay (promised count, speed goal) but the
//   niche still needs stance — terse voice, verdict caption on screen.
// - classic_terse: pure tips/habits/entertainment with no stance signal.
// User override always wins. Selection is a hypothesis from format
// anatomy (n=1 reference), not measured performance data.

const STANCE_TOPIC_SIGNALS =
  /\b(myth|belief|believe|everyone thinks|people think|wrong about|truth about|actually|overrated|trap|stop calling|unpopular opinion|hot take|controversial|debate)\b/i;
const COSTLY_MISTAKE_SIGNALS =
  /\b(mistakes?|costly|losing|lose money|wasting|expensive|killing your|draining)\b/i;
const DEBATE_GOAL_SIGNALS = /\b(debate|opinion|authority|trust|thought leader|comments?|argue|stance|position)\b/i;
const SPEED_GOAL_SIGNALS = /\b(views?|viral|fast|retention|watch time|reach|growth|followers?)\b/i;
const STANCE_NICHE_SIGNALS =
  /\b(finance|money|invest\w*|business|coach\w*|education|marketing|sales|creator|agency)\b/i;
const PURE_TIPS_SIGNALS = /\b(tips?|habits?|checklist|routine|hacks?|ideas?)\b/i;

export interface RapidListVariantSelection {
  variant: RapidListVariantId;
  verdictBudgetMode: VerdictBudgetModeId | null;
  reasons: string[];
  userOverride: boolean;
}

// Batch 8 verdict budget mode: legacy 7–9 words in 2.4s implies
// 175–225wpm vs the 162wpm effective rate. Depth/debate/authority work
// keeps the full verdict clause and pays with longer scenes (+ required
// mid-point interrupt); speed/retention/costly-mistake list energy keeps
// the cadence and pays with tighter 5–6-word verdicts. Hypothesis from
// format arithmetic, not measured performance data.
const DEPTH_GOAL_SIGNALS = /\b(debate|authority|trust|thought leader|opinion|argue|stance|position|educat\w*|teach\w*|explain\w*)\b/i;
const DEPTH_NICHE_SIGNALS = /\b(coach\w*|education|teacher|mentor|consult\w*|advisor|finance|invest\w*)\b/i;

export function selectVerdictBudgetMode(input: {
  topic: string;
  niche?: string;
  goal?: string;
  userMode?: VerdictBudgetModeId | string;
}): { mode: VerdictBudgetModeId; reasons: string[]; userOverride: boolean } {
  if (!isRec(input)) input = { topic: '' };
  if (isVerdictBudgetModeId(input.userMode)) {
    return {
      mode: input.userMode,
      reasons: [`User chose ${VERDICT_BUDGET_MODES[input.userMode].label}; override wins over brain selection.`],
      userOverride: true,
    };
  }
  const haystack = `${typeof input.topic === 'string' && !brainTextBlocked(input.topic) ? input.topic : ''} ${typeof input.niche === 'string' && !brainTextBlocked(input.niche) ? input.niche : ''}`;
  const goal = typeof input.goal === 'string' && !brainTextBlocked(input.goal) ? input.goal : '';
  const speedGoal = SPEED_GOAL_SIGNALS.test(goal);
  const depthGoal = DEPTH_GOAL_SIGNALS.test(goal);
  const beliefTopic = STANCE_TOPIC_SIGNALS.test(haystack) || BELIEF_SIGNALS.test(haystack);
  if (depthGoal && !speedGoal) {
    return {
      mode: 'long_scenes',
      reasons: ['Debate/authority/education goal: verdicts keep their because-clause at 7–9 words; scenes lengthen to 2.8–3.2s with a required mid-point interrupt so implied pace stays at the effective rate instead of rushing.'],
      userOverride: false,
    };
  }
  if (beliefTopic && DEPTH_NICHE_SIGNALS.test(haystack) && !speedGoal) {
    return {
      mode: 'long_scenes',
      reasons: ['Belief/myth topic in a coaching/education/finance niche: the position needs its reasoning clause, so longer scenes (2.8–3.2s, mid-point interrupt) carry 7–9-word verdicts at an honest pace.'],
      userOverride: false,
    };
  }
  return {
    mode: 'tight_words',
    reasons: [
      speedGoal
        ? 'Speed/retention goal: keep the 2.4s cadence and tighten verdicts to 5–6 words — stance preserved as one aimed claim, implied pace back at the effective rate.'
        : 'Default verdict resolution: keep the 2.4s cadence (batch-7 judge called verdict pacing slow) and tighten verdicts to 5–6 words so pace matches the effective rate; choose long_scenes when verdicts need their because-clause.',
    ],
    userOverride: false,
  };
}

export function selectRapidListVariant(input: {
  topic: string;
  niche?: string;
  goal?: string;
  /** Explicit user choice — always wins over every signal below. */
  userVariant?: RapidListVariantId | string;
  userVerdictBudgetMode?: VerdictBudgetModeId | string;
}): RapidListVariantSelection {
  if (!isRec(input)) input = { topic: '' };
  if (isRapidListVariantId(input.userVariant)) {
    const mode =
      input.userVariant === 'verdict_5'
        ? selectVerdictBudgetMode({ ...input, userMode: input.userVerdictBudgetMode })
        : null;
    return {
      variant: input.userVariant,
      verdictBudgetMode: mode?.mode ?? null,
      reasons: [
        `User chose the ${rapidListVariantSpec(input.userVariant).label} variant; override wins over brain selection.`,
        ...(mode ? mode.reasons : []),
      ],
      userOverride: true,
    };
  }
  const haystack = `${typeof input.topic === 'string' && !brainTextBlocked(input.topic) ? input.topic : ''} ${typeof input.niche === 'string' && !brainTextBlocked(input.niche) ? input.niche : ''}`;
  const goal = typeof input.goal === 'string' && !brainTextBlocked(input.goal) ? input.goal : '';
  const promisedCount = Number(haystack.match(/\b(\d{1,2})\b/)?.[1] ?? NaN);
  const bigCountPromise = Number.isFinite(promisedCount) && promisedCount >= 7;
  const stanceTopic = STANCE_TOPIC_SIGNALS.test(haystack) || BELIEF_SIGNALS.test(haystack);
  const costlyMistakes = COSTLY_MISTAKE_SIGNALS.test(haystack) && FINANCE_SIGNALS.test(haystack);
  const debateGoal = DEBATE_GOAL_SIGNALS.test(goal);
  const speedGoal = SPEED_GOAL_SIGNALS.test(goal);
  const stanceNiche = STANCE_NICHE_SIGNALS.test(haystack);

  if ((stanceTopic || debateGoal || costlyMistakes) && bigCountPromise) {
    return {
      variant: 'two_tier',
      verdictBudgetMode: null,
      reasons: [
        `Topic needs stance but promises ${promisedCount} points; shrinking to 5 verdict points would break the count promise, so the voice stays terse and each on-screen caption carries a complete verdict phrase.`,
      ],
      userOverride: false,
    };
  }
  if (stanceTopic || debateGoal || costlyMistakes) {
    const why = stanceTopic
      ? 'Belief/myth topic: points must argue a position, and a verdict does not fit the classic 4-word spoken budget.'
      : debateGoal
        ? 'Debate/authority goal: the reel must take positions viewers can disagree with.'
        : 'Finance/business costly-mistake topic: each point needs room to name the cost and who profits.';
    const mode = selectVerdictBudgetMode({ ...input, userMode: input.userVerdictBudgetMode });
    return {
      variant: 'verdict_5',
      verdictBudgetMode: mode.mode,
      reasons: [
        `${why} Five spoken verdict lines replace seven terse topic labels. Budget mode ${mode.mode}: ${mode.reasons.join(' ')}`,
      ],
      userOverride: mode.userOverride,
    };
  }
  if (stanceNiche && (speedGoal || LIST_SIGNALS.test(haystack))) {
    return {
      variant: 'two_tier',
      verdictBudgetMode: null,
      reasons: [
        'Stance-bearing niche with a list/speed shape: keep the 1.5s cadence, move the verdict into the accumulating on-screen caption where muted viewers read the argument.',
      ],
      userOverride: false,
    };
  }
  return {
    variant: 'classic_terse',
    verdictBudgetMode: null,
    reasons: [
      PURE_TIPS_SIGNALS.test(haystack)
        ? 'Tips/habits/checklist topic with no stance signal: classic terse list; stance lint stays advisory at this budget.'
        : 'No stance, debate, or costly-mistake signal: classic terse list is the honest default; stance lint stays advisory at this budget.',
    ],
    userOverride: false,
  };
}

export function selectSoundPlan(input: {
  structure: ScriptStructure;
  hookFamily: HookFamily;
  cadenceProfile: CadenceProfileId;
  haystack: string;
}): SoundPlan {
  if (!isRec(input)) input = { structure: 'open_loop', hookFamily: 'curiosity', cadenceProfile: 'explainer', haystack: '' };
  if (typeof input.haystack !== 'string' || brainTextBlocked(input.haystack)) input = { ...input, haystack: '' };
  if (
    input.structure === 'product_hero' ||
    input.cadenceProfile === 'demo' ||
    TRAVEL_SIGNALS.test(input.haystack)
  ) {
    return {
      bgmIntro: 'diegetic_arc',
      neverColdStart: false,
      sfxArc: [
        'texture hook from a real scene sound',
        'rhythmic beat clicks from scene sounds',
        'slow breather',
        'layered crescendo into the closer',
      ],
    };
  }
  const hookLed =
    input.cadenceProfile === 'rapid' ||
    input.structure === 'rapid_list' ||
    input.structure === 'red_green_flag' ||
    input.structure === 'blind_ranking' ||
    ['number', 'mistake', 'breaking_belief', 'impossible_action'].includes(input.hookFamily);
  if (hookLed) {
    return {
      bgmIntro: 'tonal_buildup',
      neverColdStart: true,
      sfxArc: [
        'in-key tonal hint under the hook',
        'slowed melody tease',
        'layered build',
        'full track drop on the payoff',
      ],
    };
  }
  return {
    bgmIntro: 'straight',
    neverColdStart: false,
    sfxArc: ['music bed ducked under voice', 'single accent on the payoff'],
  };
}

export function selectBrainPlan(input: {
  topic: string;
  niche?: string;
  goal?: string;
  captionMode?: CaptionLanguageMode;
  rapidListRequested?: boolean;
  /** Explicit user variant choice; implies a rapid-list reel and always
   * wins over brain variant selection. */
  rapidListVariantOverride?: RapidListVariantId;
  /** Explicit verdict budget mode; only applies with verdict_5. */
  verdictBudgetModeOverride?: VerdictBudgetModeId;
  /** Real proof the creator supplied (results, demo, before/after). Gates
   * the breaking-belief hook; never assumed. */
  hasProof?: boolean;
  /** A real asset exists to send commenters (preset, guide, link). Gates
   * the comment-keyword CTA; never assumed. */
  hasAssetToSend?: boolean;
  /** A reference format the creator wants remixed in their own topic. */
  referenceFormat?: string;
}): BrainPlan {
  // Batch 111: snapshot input getter-safely, once — a throwing
  // getter reads corrupt/flagged generic, never echoing.
  const snap = {
    topic: safeTextField(input, 'topic'),
    niche: safeTextField(input, 'niche'),
    goal: safeTextField(input, 'goal'),
    referenceFormat: safeTextField(input, 'referenceFormat'),
    rapidListRequested: safeRead(input, 'rapidListRequested'),
    rapidListVariantOverride: safeRead(input, 'rapidListVariantOverride'),
    verdictBudgetModeOverride: safeRead(input, 'verdictBudgetModeOverride'),
    hasProof: safeRead(input, 'hasProof'),
    hasAssetToSend: safeRead(input, 'hasAssetToSend'),
    captionMode: safeRead(input, 'captionMode'),
  };
  const reasons: string[] = [];
  const topic = cleanBrainField(snap.topic, 500, 'Topic', reasons);
  const niche = cleanBrainField(snap.niche, 80, 'Niche', reasons);
  const goal = cleanBrainField(snap.goal, 200, 'Goal', reasons);
  const referenceFormat = cleanBrainField(
    snap.referenceFormat, 500, 'Reference format', reasons);
  const rapidListRequested = snap.rapidListRequested === true;
  const rapidListVariantOverride = isRapidListVariantId(snap.rapidListVariantOverride)
    ? snap.rapidListVariantOverride : undefined;
  const verdictBudgetModeOverride = isVerdictBudgetModeId(snap.verdictBudgetModeOverride)
    ? snap.verdictBudgetModeOverride : undefined;
  const hasProof = snap.hasProof === true;
  const hasAssetToSend = snap.hasAssetToSend === true;
  const haystack = `${topic} ${niche}`;

  const isProduct = PRODUCT_SIGNALS.test(haystack);
  const isBreakdown = BREAKDOWN_SIGNALS.test(haystack);
  const isRedGreen = RED_GREEN_SIGNALS.test(haystack);
  const isBlindRanking = BLIND_RANKING_SIGNALS.test(haystack);
  const hasReference = Boolean(referenceFormat.trim());
  const beliefTopic = BELIEF_SIGNALS.test(haystack);

  // Structure first: format signals (product, breakdown, remix, verdict,
  // ranking) describe the whole reel, so they outrank generic list/finance
  // structure. An explicit user rapid-list request still wins over all of
  // them (existing contract: user override wins, brain only fills gaps).
  let structure: ScriptStructure = 'open_loop';
  if (rapidListRequested || rapidListVariantOverride) structure = 'rapid_list';
  else if (hasReference) structure = 'format_remix';
  else if (isProduct) structure = 'product_hero';
  else if (isBreakdown) structure = 'breakdown';
  else if (isRedGreen) structure = 'red_green_flag';
  else if (isBlindRanking) structure = 'blind_ranking';
  else if (LIST_SIGNALS.test(haystack)) structure = 'rapid_list';
  else if (FINANCE_SIGNALS.test(haystack)) structure = 'recognition_proof';
  else if (beliefTopic) structure = 'revelation';

  const suggestedFormat: BrainPlan['suggestedFormat'] =
    rapidListRequested || rapidListVariantOverride || structure === 'rapid_list'
      ? 'rapid_list'
      : null;
  const rapidListVariant: BrainPlan['rapidListVariant'] =
    structure === 'rapid_list'
      ? selectRapidListVariant({
          topic,
          niche,
          goal,
          userVariant: rapidListVariantOverride,
          userVerdictBudgetMode: verdictBudgetModeOverride,
        })
      : {
          variant: null,
          verdictBudgetMode: null,
          reasons: ['Not a rapid-list reel, so no verdict variant applies.'],
          userOverride: false,
        };
  if (rapidListVariant.variant) {
    reasons.push(
      `Rapid-list variant ${rapidListVariant.variant}: ${rapidListVariant.reasons.join(' ')}`
    );
  }
  if (suggestedFormat === 'rapid_list' && !rapidListRequested) {
    reasons.push('Topic reads as a list of reasons/mistakes/tips, so the rapid numbered-list format fits.');
  }
  if (structure === 'product_hero') {
    reasons.push('Product/D2C/local-business topic: product hero grammar (detail, reveal, pop, POV, closer) with demo cadence.');
  } else if (structure === 'breakdown') {
    reasons.push('Coach/educator/agency breakdown signals: example in picture-in-picture, accumulating numbered list, request CTA.');
  } else if (structure === 'format_remix') {
    reasons.push('A reference format was supplied: borrow its structure only, rebuild it in this creator\'s own topic and wording.');
  } else if (structure === 'red_green_flag') {
    reasons.push('Red/green flag topic: alternating verdict beats with a one-line justification each.');
  } else if (structure === 'blind_ranking') {
    reasons.push('Blind ranking topic: items revealed one at a time into numbered slots, no reordering.');
  }
  reasons.push(`Script structure: ${structure.replace(/_/g, ' ')}.`);

  const typeScale = suggestTypeScalePreset(haystack);
  reasons.push(`Type scale ${typeScale.presetId}: ${typeScale.reason}`);

  let hookFamily: HookFamily = 'curiosity';
  let hookTriggers: [HookTrigger, HookTrigger] = ['curiosity_gap', 'self_relevance'];
  if (beliefTopic && hasProof) {
    hookFamily = 'breaking_belief';
    hookTriggers = ['pattern_interrupt', 'curiosity_gap'];
    reasons.push('Myth/belief topic with real proof supplied: contradict the belief, then show the proof in the first seconds.');
  } else if (beliefTopic && !hasProof) {
    reasons.push('Myth/belief topic but no proof supplied, so the breaking-belief hook is not used; it needs real proof to show, never fabricated claims.');
    if (structure === 'rapid_list') {
      hookFamily = 'number';
      hookTriggers = ['loss_aversion', 'curiosity_gap'];
    } else {
      hookFamily = 'paradox';
      hookTriggers = ['curiosity_gap', 'pattern_interrupt'];
    }
  } else if (IMPOSSIBLE_ACTION_SIGNALS.test(haystack)) {
    hookFamily = 'impossible_action';
    hookTriggers = ['pattern_interrupt', 'curiosity_gap'];
    reasons.push('Physical-gag topic: clean-plate impossible-action hook (a composite effect, labelled as an effect, not a claim).');
  } else if (structure === 'rapid_list') {
    hookFamily = 'number';
    hookTriggers = ['loss_aversion', 'curiosity_gap'];
    reasons.push('Numbered-promise hook with loss + curiosity triggers for the list format.');
  } else if (structure === 'product_hero') {
    hookFamily = 'revelation';
    hookTriggers = ['pattern_interrupt', 'curiosity_gap'];
    reasons.push('Product topic: detail-first reveal hook.');
  } else if (structure === 'breakdown') {
    hookFamily = 'curiosity';
    hookTriggers = ['curiosity_gap', 'self_relevance'];
    reasons.push('Breakdown format: tease the example clip and the first technique it hides.');
  } else if (TRANSFORMATION_SIGNALS.test(haystack)) {
    hookFamily = 'transformation';
    hookTriggers = ['pattern_interrupt', 'curiosity_gap'];
    reasons.push('Transformation niche: result-first visual hook family.');
  } else if (FINANCE_SIGNALS.test(haystack)) {
    hookFamily = 'mistake';
    hookTriggers = ['loss_aversion', 'curiosity_gap'];
    reasons.push('Finance/business niche: costly-mistake hook, loss + curiosity stacked.');
  } else if (STORY_SIGNALS.test(haystack)) {
    hookFamily = 'relatable';
    hookTriggers = ['self_relevance', 'pattern_interrupt'];
    reasons.push('Story/relatable niche: recognition hook, self-relevance + interrupt.');
  } else if (LUXURY_SIGNALS.test(haystack)) {
    hookFamily = 'premise_clip';
    hookTriggers = ['pattern_interrupt', 'curiosity_gap'];
    reasons.push('Premium niche: premise-matched recognisable clip as the opening hook.');
  }

  let cta = promiseMatchedCta(goal, haystack, { hasAssetToSend });
  if (cta.type !== 'comment_keyword') {
    if (structure === 'breakdown') {
      cta = {
        type: 'comment',
        placement: 'final',
        reason: 'Breakdown format closes by asking viewers which technique to teach next; the answers feed the next video.',
      };
    } else if (structure === 'blind_ranking') {
      cta = {
        type: 'comment',
        placement: 'final',
        reason: 'Blind ranking closes by inviting viewers to post their own list.',
      };
    } else if (structure === 'red_green_flag') {
      cta = {
        type: 'comment',
        placement: 'early_tension',
        reason: 'Verdict format: disagreement in the comments is the point, so prompt it inside the tension.',
      };
    }
  }
  reasons.push(`CTA ${cta.type}: ${cta.reason}`);

  const cadenceProfile: CadenceProfileId =
    structure === 'product_hero'
      ? 'demo'
      : structure === 'rapid_list' || structure === 'red_green_flag' || structure === 'blind_ranking'
        ? 'rapid'
        : STORY_SIGNALS.test(haystack)
          ? 'story'
          : LUXURY_SIGNALS.test(haystack)
            ? 'cinematic'
            : 'explainer';

  const captionMode: CaptionLanguageMode =
    snap.captionMode === 'roman_hinglish' || snap.captionMode === 'devanagari_hindi'
      ? snap.captionMode : 'english';
  if (captionMode !== 'english') {
    reasons.push(
      captionMode === 'roman_hinglish'
        ? 'Captions in Roman Hinglish, how much of the Indian reel audience reads on-screen text.'
        : 'Captions in Devanagari Hindi as selected.'
    );
  }

  const soundPlan = selectSoundPlan({ structure, hookFamily, cadenceProfile, haystack });
  reasons.push(
    soundPlan.bgmIntro === 'tonal_buildup'
      ? 'Sound: tonal build-up intro, never cold-start the track at full volume on a hook-led format.'
      : soundPlan.bgmIntro === 'diegetic_arc'
        ? 'Sound: diegetic arc from real scene sounds (texture, beat clicks, breather, crescendo).'
        : 'Sound: straight music bed ducked under voice.'
  );

  const textAnim = selectTextAnimation({ niche: haystack, role: 'title' });
  reasons.push(`Title text animation ${textAnim.id}: ${textAnim.reason}`);

  return {
    suggestedFormat,
    rapidListVariant,
    typeScalePreset: typeScale.presetId,
    hookFamily,
    hookTriggers,
    structure,
    cta: { type: cta.type, placement: cta.placement },
    cadenceProfile,
    captionMode,
    soundPlan,
    textAnimation: { presetId: textAnim.id, role: 'title', reason: textAnim.reason },
    styleLock: { typeScalePreset: typeScale.presetId, captionMode },
    reasons,
  };
}

// ---------------------------------------------------------------------------
// Text-animation catalogue (18 named effects from the backlog, paraphrased)
// ---------------------------------------------------------------------------

export interface TextAnimationPreset {
  id: TextAnimationPresetId;
  label: string;
  nicheFit: string[];
  moodFit: string[];
  readabilityNote: string;
  /** Honest renderability: true only when ASS subtitle events / ffmpeg
   * filters can do it deterministically today; false = deferred, needs a
   * compositor or font-engine work that does not exist yet. */
  renderable: boolean;
  renderPath: 'ass_ffmpeg' | 'deferred';
}

export const TEXT_ANIMATION_PRESETS: readonly TextAnimationPreset[] = deepFreeze([
  { id: 'split_flap', label: 'Split-flap', nicheFit: ['travel', 'retro', 'announcement'], moodFit: ['playful', 'nostalgic'], readabilityNote: 'Short titles only; the flap cycle must settle before the viewer needs to read.', renderable: true, renderPath: 'ass_ffmpeg' },
  { id: 'typewriter', label: 'Typewriter', nicheFit: ['story', 'writing', 'education'], moodFit: ['calm', 'serious'], readabilityNote: 'Reveal pace must stay ahead of reading pace; never type body captions.', renderable: true, renderPath: 'ass_ffmpeg' },
  { id: 'scramble_decode', label: 'Scramble-decode', nicheFit: ['tech', 'ai', 'software', 'cyber', 'gaming'], moodFit: ['energetic', 'futuristic'], readabilityNote: 'One keyword or short title; scrambled frames are unreadable by design, so keep them brief.', renderable: true, renderPath: 'ass_ffmpeg' },
  { id: 'mask_rise', label: 'Mask rise', nicheFit: ['luxury', 'fashion', 'beauty', 'brand'], moodFit: ['calm', 'cinematic', 'premium'], readabilityNote: 'Clean and readable once risen; safe for titles over footage with a contrast check.', renderable: true, renderPath: 'ass_ffmpeg' },
  { id: 'gradient_flow', label: 'Gradient flow', nicheFit: ['music', 'fashion', 'beauty'], moodFit: ['playful', 'premium'], readabilityNote: 'Gradient text can lose contrast mid-flow; needs a stroke or shadow to stay readable.', renderable: false, renderPath: 'deferred' },
  { id: 'word_stagger', label: 'Word stagger', nicheFit: ['education', 'explainer', 'general'], moodFit: ['calm', 'serious', 'energetic'], readabilityNote: 'The safe default: words land in reading order and stay put.', renderable: true, renderPath: 'ass_ffmpeg' },
  { id: 'variable_weight', label: 'Variable weight', nicheFit: ['brand', 'design', 'luxury'], moodFit: ['premium', 'calm'], readabilityNote: 'Weight shifts are subtle and readable, but need a variable-font engine.', renderable: false, renderPath: 'deferred' },
  { id: 'marker_highlight', label: 'Marker highlight', nicheFit: ['education', 'coach', 'tutorial', 'study'], moodFit: ['serious', 'playful'], readabilityNote: 'Highlight one keyword per line; highlighting everything highlights nothing.', renderable: true, renderPath: 'ass_ffmpeg' },
  { id: 'number_count_up', label: 'Number count-up', nicheFit: ['finance', 'stats', 'business', 'fitness'], moodFit: ['serious', 'energetic'], readabilityNote: 'Land on the real supplied number and hold it; never count to an invented figure.', renderable: true, renderPath: 'ass_ffmpeg' },
  { id: 'rotating_word', label: 'Rotating word', nicheFit: ['comedy', 'creator', 'marketing'], moodFit: ['playful', 'energetic'], readabilityNote: 'One swapping slot in a fixed sentence; the fixed part carries readability.', renderable: true, renderPath: 'ass_ffmpeg' },
  { id: 'scroll_reveal', label: 'Scroll reveal', nicheFit: ['travel', 'story', 'list'], moodFit: ['calm', 'cinematic'], readabilityNote: 'Scroll slower than reading speed or the text is decoration, not information.', renderable: true, renderPath: 'ass_ffmpeg' },
  { id: 'outline_to_fill', label: 'Outline-to-fill', nicheFit: ['brand', 'fitness', 'music'], moodFit: ['energetic', 'premium'], readabilityNote: 'Outline phase is low-contrast; keep it short and fill before the read matters.', renderable: true, renderPath: 'ass_ffmpeg' },
  { id: 'rgb_glitch', label: 'RGB glitch', nicheFit: ['gaming', 'tech', 'music', 'fitness'], moodFit: ['energetic', 'chaotic'], readabilityNote: 'Keyword pops only, a few frames; glitched body text is unreadable.', renderable: true, renderPath: 'ass_ffmpeg' },
  { id: 'text_on_path', label: 'Text on a path', nicheFit: ['travel', 'brand', 'fashion'], moodFit: ['playful', 'cinematic'], readabilityNote: 'Curved text reads slower; short phrases only.', renderable: false, renderPath: 'deferred' },
  { id: 'squiggle_underline', label: 'Squiggle underline', nicheFit: ['education', 'comedy', 'creator'], moodFit: ['playful', 'serious'], readabilityNote: 'Underline one keyword; the text itself stays static and readable.', renderable: true, renderPath: 'ass_ffmpeg' },
  { id: 'extrude_3d', label: '3D extrude', nicheFit: ['product', 'gaming', 'brand'], moodFit: ['energetic', 'premium'], readabilityNote: 'Depth can fight busy footage; needs a plain backdrop or strong contrast.', renderable: false, renderPath: 'deferred' },
  { id: 'text_mask', label: 'Text mask', nicheFit: ['travel', 'product', 'brand'], moodFit: ['cinematic', 'premium'], readabilityNote: 'Footage inside letters hurts legibility on detailed clips; very short words only.', renderable: false, renderPath: 'deferred' },
  { id: 'strike_and_replace', label: 'Strike-and-replace', nicheFit: ['myth', 'finance', 'pricing', 'education'], moodFit: ['serious', 'playful'], readabilityNote: 'The struck claim and its replacement must both be readable in sequence, not at once.', renderable: true, renderPath: 'ass_ffmpeg' },
]);

export function textAnimationPreset(
  id: TextAnimationPresetId,
): TextAnimationPreset | null {
  // Batch 69: unknown/corrupt ids refuse (null) instead of
  // silently defaulting to word_stagger; never throws, never
  // echoes the supplied id.
  return TEXT_ANIMATION_PRESETS.find((p) => p.id === id) ?? null;
}

/**
 * Deterministic picker. Title/keyword roles get the expressive preset;
 * body captions always fall back to the readable default, whatever the
 * niche — animation is for the title, readability is for captions.
 */
export function selectTextAnimation(input: {
  niche?: string;
  mood?: string;
  role?: 'title' | 'keyword' | 'caption';
  topic?: string;
}): TextAnimationPreset & { reason: string } {
  if (!isRec(input)) input = {};
  const clean = (v: unknown): string =>
    typeof v === 'string' && v.length <= 500 && !brainTextBlocked(v) ? v : '';
  const haystack = `${clean(input.niche)} ${clean(input.topic)} ${clean(input.mood)}`.toLowerCase();
  const pick = (id: TextAnimationPresetId, reason: string) => ({
    // Picker ids are catalogue literals, always resolvable.
    ...textAnimationPreset(id)!,
    reason,
  });
  if (input.role === 'caption') {
    return pick('word_stagger', 'Body captions stay plain and readable; expressive presets are for the title or one keyword.');
  }
  if (/\b(myth|wrong|price|pricing|flip|instead|stop believing|old way)\b/.test(haystack)) {
    return pick('strike_and_replace', 'Myth/price flip: strike the old claim, replace it with the truer one.');
  }
  if (/\b(finance|money|invest\w*|stat\w*|percent|salary|revenue|budget\w*|tax\w*)\b/.test(haystack)) {
    return pick('number_count_up', 'Finance/stat topic: count up to the real supplied number and hold it.');
  }
  if (/\b(tech|ai|software|coding|cyber|gaming|developer|app)\b/.test(haystack)) {
    return pick('scramble_decode', 'Tech niche: scramble-decode keyword pop.');
  }
  if (/\b(education|coach|tutorial|learn\w*|study|school|teacher|mentor|breakdown)\b/.test(haystack)) {
    return pick('marker_highlight', 'Education niche: marker-highlight the one keyword that matters.');
  }
  if (/\b(luxury|premium|fashion|beauty|brand|cinematic|calm)\b/.test(haystack)) {
    return pick('mask_rise', 'Premium/calm mood: clean mask-rise title.');
  }
  if (/\b(comedy|funny|playful|relatable)\b/.test(haystack)) {
    return pick('rotating_word', 'Playful mood: one rotating word in a fixed sentence.');
  }
  if (/\b(travel|trip|destination|journey)\b/.test(haystack)) {
    return pick('scroll_reveal', 'Travel niche: gentle scroll reveal for place names.');
  }
  if (/\b(fitness|gym|energetic|high energy|sport)\b/.test(haystack)) {
    return pick('rgb_glitch', 'High-energy niche: brief RGB glitch on a keyword pop only.');
  }
  if (/\b(product|d2c|unboxing|launch)\b/.test(haystack)) {
    return pick('outline_to_fill', 'Product topic: outline-to-fill title that lands with the reveal.');
  }
  return pick('word_stagger', 'Default: words stagger in reading order and stay put.');
}

// ---------------------------------------------------------------------------
// Prompt rules (the distilled brain, injected into every generation)
// ---------------------------------------------------------------------------

const BRAIN_HOOK_FAMILIES: ReadonlySet<string> = new Set([
  'mistake', 'number', 'paradox', 'enemy', 'call_out', 'pain_point',
  'curiosity', 'relatable', 'transformation', 'revelation',
  'context_lean_snapback', 'premise_clip', 'breaking_belief',
  'impossible_action',
]);
const BRAIN_HOOK_TRIGGERS: ReadonlySet<string> = new Set([
  'curiosity_gap', 'pattern_interrupt', 'self_relevance', 'loss_aversion',
]);
const BRAIN_STRUCTURES: ReadonlySet<string> = new Set([
  'open_loop', 'revelation', 'recognition_proof', 'idea_stack',
  'rapid_list', 'breakdown', 'format_remix', 'product_hero',
  'red_green_flag', 'blind_ranking',
]);
const BRAIN_CTA_TYPES: ReadonlySet<string> = new Set([
  'save', 'comment', 'follow_series', 'send', 'link', 'loop',
  'comment_keyword', 'none',
]);
const BRAIN_CTA_PLACEMENTS: ReadonlySet<string> = new Set([
  'early_tension', 'near_payoff', 'final', 'loop_seam',
]);
const BRAIN_BGM_INTROS: ReadonlySet<string> = new Set([
  'tonal_buildup', 'diegetic_arc', 'straight',
]);

export function brainPromptBlock(plan: BrainPlan): string {
  // Batch 111 (batch110 hunt #1): snapshot the plan getter-safely
  // and validate every field the prompt quotes against its exact
  // vocabulary — a forged plan carrying screened text in
  // hookFamily/cta/structure/hookTriggers/textAnimation.reason
  // was quoted verbatim to the provider, 5000 forged triggers
  // inflated the prompt unbounded, and a throwing getter echoed.
  // Any corrupt/screened/non-vocabulary field, or a trigger list
  // that is not exactly the two stacked triggers, falls back to
  // the default plan whole; nothing forged is quoted. Legacy
  // plans missing soundPlan/textAnimation/rapidListVariant keep
  // their plain defaults below.
  const hookFamily = safeRead(plan, 'hookFamily');
  const structure = safeRead(plan, 'structure');
  const captionModeRaw = safeRead(plan, 'captionMode');
  const ctaRaw = safeRead(plan, 'cta');
  const ctaType = safeRead(ctaRaw, 'type');
  const ctaPlacement = safeRead(ctaRaw, 'placement');
  const triggersRaw = safeRead(plan, 'hookTriggers');
  let hookTriggers: unknown[] = [];
  let triggersOk = false;
  try {
    if (Array.isArray(triggersRaw) && triggersRaw.length === 2) {
      hookTriggers = [triggersRaw[0], triggersRaw[1]];
      triggersOk = hookTriggers.every(
        (t) => typeof t === 'string' && BRAIN_HOOK_TRIGGERS.has(t));
    }
  } catch {
    triggersOk = false;
  }
  const variantRaw = safeRead(plan, 'rapidListVariant');
  const variant = safeRead(variantRaw, 'variant');
  const verdictBudgetMode = safeRead(variantRaw, 'verdictBudgetMode');
  const variantOk = variantRaw === undefined || variantRaw === null
    || (isRec(variantRaw)
      && (variant === null || isRapidListVariantId(variant))
      && (verdictBudgetMode === null
        || isVerdictBudgetModeId(verdictBudgetMode)));
  const soundRaw = safeRead(plan, 'soundPlan');
  const bgmIntro = safeRead(soundRaw, 'bgmIntro');
  const soundOk = soundRaw === undefined || soundRaw === null
    || (isRec(soundRaw) && typeof bgmIntro === 'string'
      && BRAIN_BGM_INTROS.has(bgmIntro));
  const animRaw = safeRead(plan, 'textAnimation');
  const animPreset = safeRead(animRaw, 'presetId');
  const animReason = safeRead(animRaw, 'reason');
  const animOk = animRaw === undefined || animRaw === null
    || (isRec(animRaw)
      && TEXT_ANIMATION_PRESETS.some((p) => p.id === animPreset)
      && typeof animReason === 'string' && animReason.length <= 500
      && !brainTextBlocked(animReason));
  if (!isRec(plan) || !triggersOk || !variantOk || !soundOk || !animOk
    || typeof hookFamily !== 'string' || !BRAIN_HOOK_FAMILIES.has(hookFamily)
    || typeof structure !== 'string' || !BRAIN_STRUCTURES.has(structure)
    || typeof ctaType !== 'string' || !BRAIN_CTA_TYPES.has(ctaType)
    || typeof ctaPlacement !== 'string'
    || !BRAIN_CTA_PLACEMENTS.has(ctaPlacement)) {
    plan = selectBrainPlan({ topic: '' });
  } else {
    // Quote only the snapshotted, vocabulary-checked fields
    // (no spread: that would re-read every getter on the plan).
    plan = {
      hookFamily: hookFamily as HookFamily,
      structure: structure as ScriptStructure,
      hookTriggers: hookTriggers as [HookTrigger, HookTrigger],
      cta: {
        type: ctaType as CtaType,
        placement: ctaPlacement as BrainPlan['cta']['placement'],
      },
      captionMode: captionModeRaw === 'roman_hinglish'
        || captionModeRaw === 'devanagari_hindi'
        ? captionModeRaw : 'english',
      rapidListVariant: isRec(variantRaw)
        ? {
            variant: (variant ?? null) as RapidListVariantId | null,
            verdictBudgetMode:
              (verdictBudgetMode ?? null) as VerdictBudgetModeId | null,
            reasons: [],
            userOverride: false,
          }
        : (undefined as unknown as BrainPlan['rapidListVariant']),
      soundPlan: isRec(soundRaw)
        ? {
            bgmIntro: bgmIntro as BgmIntro,
            neverColdStart: safeRead(soundRaw, 'neverColdStart') === true,
            sfxArc: [],
          }
        : (undefined as unknown as BrainPlan['soundPlan']),
      textAnimation: isRec(animRaw)
        ? {
            presetId: animPreset as TextAnimationPresetId,
            role: 'title' as const,
            reason: animReason as string,
          }
        : (undefined as unknown as BrainPlan['textAnimation']),
    } as BrainPlan;
  }
  const captionRule =
    plan.captionMode === 'roman_hinglish'
      ? 'Write on-screen captions in Roman Hinglish (Hindi in Latin script mixed with English words, the way Indian reel audiences read). Voiceover stays in the spoken language of the script.'
      : plan.captionMode === 'devanagari_hindi'
        ? 'Write on-screen captions in Devanagari Hindi. Voiceover stays in the spoken language of the script.'
        : 'Write on-screen captions in English.';

  const structureRule =
    plan.structure === 'revelation'
      ? '- Structure (revelation): state what viewers believe or do, show it is wrong or incomplete with evidence, then explain the truer mechanism briefly. Only use claims the supplied material supports; never manufacture controversy.'
      : plan.structure === 'recognition_proof'
        ? '- Structure (recognition to proof): open with a relatable belief-shift, give a reason to stay, show a credibility/proof beat using ONLY proof the creator supplied (never invent credentials, numbers or results), deliver the main value, close quick and non-needy.'
        : plan.structure === 'idea_stack'
          ? '- Structure (idea stacking): combine the niche topic with one contrasting domain or setting so the angle is not copyable by template (A + B = signature). The combination must still serve the viewer, not just be weird.'
          : plan.structure === 'product_hero'
            ? '- Structure (product hero): fill the slots in order — extreme detail close-up, object reveal, a pop entrance (scale or flash), a POV or handheld shot for human scale, then a final closer hero frame. Effects punctuate the joints; they do not carry the video. Tag each scene visual with its slot name (detail/reveal/pop/pov/closer).'
            : plan.structure === 'breakdown'
              ? '- Structure (breakdown): the creator watches an example clip in picture-in-picture, names each technique as it appears while a numbered list accumulates on screen in sync with the narration, and closes by asking viewers which technique to teach next. The example clip needs its rights checked by the human approver; never assume it is cleared.'
              : plan.structure === 'format_remix'
                ? '- Structure (format remix): extract structure only from the reference — hook type, beat order, payoff shape, CTA shape — and rebuild it in this creator\'s own topic, examples and wording. Never copy another creator\'s footage, script, wording or topic; if the wording would still read as theirs, rewrite it.'
                : plan.structure === 'red_green_flag'
                  ? '- Structure (red/green flag): rapid binary verdicts, each labelled red or green with a one-line justification, including at least one surprising green flag worth debating. Judge behaviours, never defame named people or businesses.'
                  : plan.structure === 'blind_ranking'
                    ? '- Structure (blind ranking): reveal items one at a time; each must be placed into a numbered slot immediately with no reordering and no knowing what comes next. Close by inviting viewers to post their own list.'
                    : plan.structure === 'rapid_list'
                      ? `- Structure (rapid list): a numbered promise up front, one point per visual swap, strongest point late, no long stretch without a new point landing. Variant: ${plan.rapidListVariant?.variant ?? 'classic_terse'} — ${plan.rapidListVariant?.variant === 'verdict_5' ? `five spoken verdict lines (${plan.rapidListVariant.verdictBudgetMode === 'long_scenes' ? '7–9 words in longer 2.8–3.2s scenes with mid-point interrupts' : 'tight 5–6-word verdicts at 2.4s cadence'}); every point takes a position a viewer could disagree with.` : plan.rapidListVariant?.variant === 'two_tier' ? 'terse voice, complete verdict phrase in each on-screen caption; muted viewers read the argument.' : 'classic terse points; sharpen lines into aimed claims where the budget allows.'} The variant prompt block carries the exact budgets.`

                      : '- Structure (open loops): open a question early, partially answer it while opening the next, re-hook where attention sags. Do not close the main loop before the final third, and never leave a long stretch with no open loop. Save the strongest payoff for late.';

  // Legacy persisted plans may predate soundPlan/textAnimation; fall back
  // to the plain defaults instead of crashing the prompt build.
  const soundPlan: SoundPlan = plan.soundPlan ?? {
    bgmIntro: 'straight',
    neverColdStart: false,
    sfxArc: [],
  };
  const textAnimation = plan.textAnimation ?? {
    presetId: 'word_stagger' as TextAnimationPresetId,
    role: 'title' as const,
    reason: 'Default readable stagger.',
  };
  const soundRule =
    soundPlan.bgmIntro === 'tonal_buildup'
      ? '- Sound (tonal build-up): never cold-start the BGM at full volume on this hook-led format. Hint at the track first with tonal sounds pitched in its key, tease the melody slowed down, layer the build, and let the full track drop on the payoff so it lands like an entrance.'
      : soundPlan.bgmIntro === 'diegetic_arc'
        ? '- Sound (diegetic arc): build the sound from real scene sounds in an arc — texture hook, rhythmic beat clicks, a slow breather, then a layered crescendo. Match SFX level and reverb to apparent shot distance (wide shot, more distant sound). Prefer the clip\'s own natural sound kept low under the music where usable.'
        : '- Sound: music bed ducked under the voice, one accent on the payoff, no competing layers.';
  const soundHonesty =
    '- Sound honesty: any BGM or SFX whose licence is unknown must be labelled licence-unknown for the human approver; never present it as cleared. Nothing publishes without human approval.';

  const lines: string[] = [
    'ENGINE BRAIN RULES (distilled technique research, mostly n=1 creator sources; apply by default, they are how this engine thinks):',
    `- Hook stack: the opening works on three channels at once — the spoken line, the on-screen title text, and the first visual. All three present, none merely repeating another. The title amplifies curiosity like a thumbnail; it must not duplicate the first caption. Hook family for this reel: ${plan.hookFamily.replace(/_/g, ' ')}; stack two triggers: ${plan.hookTriggers.join(' + ')}.`,
    '- First second: no greetings or introductions. Open on the result, the mistake, or the tension. Hook text is on screen from frame one for muted viewing, and the first clip contains motion.',
    '- Four-mistake check on your own hook before writing scenes: no delay (payoff promised immediately), no confusion (subject clear in one read), no irrelevance (name the specific viewer situation, an observable state, not a demographic), no disinterest (a contrast or open question the viewer needs closed).',
    structureRule,
    '- Originality: anchor at least one point in a specific, concrete detail from the creator material supplied (a real situation, number they gave, or scene). If no personal detail was supplied, do not invent one — use a concrete observable situation instead. Consider one setting or domain swap that makes a standard format recognisable as this creator\'s. Recycle rejected hooks and angles into new combinations, and borrow process, never another creator\'s product.',
    `- One CTA only, matched to the promise: ${plan.cta.type.replace(/_/g, ' ')} (${plan.cta.placement.replace(/_/g, ' ')}). Never stack like/comment/share/follow asks. ${plan.cta.type === 'loop' ? 'Write the ending so it loops into the opening line (split sentence across the seam) instead of a generic end CTA.' : ''} ${plan.cta.type === 'send' ? 'Name the specific recipient in the send ask.' : ''} ${plan.cta.type === 'follow_series' ? 'Name the next part\'s payoff in the follow ask.' : ''}`,
    `- ${captionRule} Captions are never read aloud; voiceover contains no digits.`,
    soundRule,
    soundHonesty,
    `- Title text animation: use the ${textAnimation.presetId.replace(/_/g, ' ')} preset for the title or one keyword only (${textAnimation.reason}) Body captions stay plain and readable; never animate every caption word.`,
    '- Tempo contrast: after a burst of sub-second shots, give the viewer a breather — a longer hold or a slow-motion beat — before the next burst. Uniformly frantic and uniformly flat pacing both lose people.',
    '- Simple words: plain language a stranger understands on first hearing. Specific advice, never generic filler.',
    // Sweep 2026-12-13 (backlog: but/therefore, five-line core, idea legos,
    // sub-3s skip/length density, material-edit, meme cutout — n=1 each).
    '- Causality, not sequence: join story/explainer beats with contradiction ("but") or consequence ("so/therefore"), not "and then". For narrative structures, plan the five-line core first — situation, desire, conflict, change, result — and make every scene serve one line; a story with no conflict or no change is not ready.',
    '- Idea legos: treat the idea as slots (topic, angle, format, proof, setting, stakes). Hold slots that already work for this creator and mutate the weak ones; originality comes from swapping components, not copying a whole format.',
    '- Length honesty: watch time is judged against same-length reels (reported platform behaviour, hypothesis), so a longer cut must add a new beat for every added ~5 seconds or be trimmed. The first two seconds must be legible muted — no logo or intro frames.',
    '- Material edit: the creator contribution (narration/commentary, new information, restructuring) must be real — if removing it leaves a sourced clip virtually unchanged, add a material layer. Exports are always watermark-free; never burn in source-platform marks.',
    // Sweep 2026-12-14 (shareability/saves, comedy pack, voice pacing,
    // numeric ledgers — n=1 sources, hypotheses not proven effects).
    '- Shareability audit at outline: name the everyday trigger occasion that will remind viewers of this reel (salary day, Monday gym, evening hunger), the social-currency line sharing lets the sharer say, and an activating emotion (awe, amusement, anxiety, surprise) — merely pleasant or relatable is not enough. This improves odds; never promise virality.',
    '- Second use: utility reels (finance, fitness, food, education) must give the viewer a future use — reference values, a list too long to memorise, something to try later, a date-tied item, or a dense point needing a re-read. Tag one or two SAVE beats as screenshot stills (title plus 3-7 lines, held still, no decorative motion, no hard sell on the still); the rest flows. Name the framework on screen so viewers can search it later.',
    '- Comedy mechanics when the goal is comedy: rule of three (two items played completely straight, third breaks the category on the same rhythm — never a fourth), every punchline is a benign violation (something broken AND clearly playful/safe in the same beat; declare both), the funny word ends the line with nothing after it, silence before the punchline and a hold after, and at most one callback — a concrete detail planted in the first seconds returning transformed as the final line.',
    '- Voice pacing: slow down only for the key line, connective lines move faster; mark at most 2-3 emphasis beats (stress one word, drop energy after it, pause) on the verdict, number or punchline, with caption emphasis on the same beat. Emphasis everywhere is emphasis nowhere.',
    '- Numeric ledgers: capped-resource formats state the ceiling in the first two seconds, tag each item with its cost as it enters, and close on the itemised total plus remainder — the arithmetic must actually sum and stay under the ceiling, using only creator-supplied numbers. Challenge ladders carry a consistent unit, strictly increasing values, a reaction after each rung, and the final value withheld.',
    '- Meme inserts are background-removed cutouts in caption-safe negative space with a short entrance, at reduced opacity when layered behind the speaker — never full-frame rectangles. Meme/clip licence stays unknown and labelled for the approver.',
  ];

  if (plan.hookFamily === 'breaking_belief') {
    lines.push(
      '- Breaking-belief hook (hypothesis from creator sources, n=1; never repeat growth claims): open by contradicting a belief the audience holds, then show the supplied proof within the first seconds instead of promising it later. Use ONLY proof the creator supplied; never fabricate proof, results or view counts. If no real proof was supplied, do not use this hook — fall back to a curiosity or mistake hook.'
    );
  }
  if (plan.hookFamily === 'impossible_action') {
    lines.push(
      '- Impossible-action hook: the opening action is a clean-plate composite effect. Present it as an effect, never as a real claim about what happened.'
    );
  }
  if (plan.cta.type === 'comment_keyword') {
    lines.push(
      '- Comment-keyword CTA: pick one short keyword tied to the promised asset and ask viewers to comment it, in the final caption and the post caption. Use this only when a real asset exists to send. The buyer sets up any DM automation themselves; ProofCut never auto-DMs anyone.'
    );
  }

  return lines.filter(Boolean).join('\n');
}

// ---------------------------------------------------------------------------
// Audits
// ---------------------------------------------------------------------------

const GREETING_OPENERS =
  /^\s*(hey|hi|hello|welcome|namaste|good (morning|afternoon|evening)|so today|in this video|today (i|we) (will|are going))/i;

function wordSet(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 2)
  );
}

function overlapRatio(a: string, b: string): number {
  const setA = wordSet(a);
  const setB = wordSet(b);
  if (setA.size === 0 || setB.size === 0) return 0;
  let shared = 0;
  for (const w of setA) if (setB.has(w)) shared += 1;
  return shared / Math.min(setA.size, setB.size);
}

/** Hook stack: spoken + title + visual channels present and non-redundant. */
export function auditHookStack(input: {
  spokenLine: string;
  titleText: string;
  firstCaption: string;
  firstVisualDescription: string;
}): BrainIssue[] {
  const issues: BrainIssue[] = [];
  const field = (v: unknown, label: string, max: number): string => {
    if (typeof v !== 'string') return '';
    if (v.length > max || brainTextBlocked(v)) {
      issues.push({
        code: 'hook_stack_sensitive_text',
        severity: 'fail',
        message: `Hook stack: ${label} carries sensitive/guarantee/injection or oversized text (never echoed here) — rewrite it; approval stays blocked on a fail.`,
      });
      return '';
    }
    return v;
  };
  const rec: Record<string, unknown> = isRec(input) ? input : {};
  const spokenLine = field(rec.spokenLine, 'spoken line', 500);
  const titleText = field(rec.titleText, 'title text', 300);
  const firstCaption = field(rec.firstCaption, 'first caption', 300);
  const firstVisualDescription = field(
    rec.firstVisualDescription, 'first visual description', 500);
  if (!spokenLine.trim()) {
    issues.push({ code: 'hook_stack_spoken_missing', severity: 'fail', message: 'Hook stack: no spoken hook line.' });
  }
  if (!titleText.trim()) {
    issues.push({ code: 'hook_stack_title_missing', severity: 'warn', message: 'Hook stack: no on-screen title text at frame one (muted viewers get no hook).' });
  }
  if (!firstVisualDescription.trim()) {
    issues.push({ code: 'hook_stack_visual_missing', severity: 'warn', message: 'Hook stack: first scene has no visual description.' });
  }
  if (titleText.trim() && overlapRatio(titleText, firstCaption) > 0.7) {
    issues.push({
      code: 'hook_title_duplicates_caption',
      severity: 'warn',
      message: 'Title repeats the first caption instead of amplifying curiosity like a thumbnail.',
    });
  }
  if (titleText.trim() && overlapRatio(titleText, spokenLine) > 0.85) {
    issues.push({
      code: 'hook_title_duplicates_spoken',
      severity: 'warn',
      message: 'Title duplicates the spoken hook; the text channel should add tension or benefit.',
    });
  }
  return issues;
}

export interface FourMistakeResult {
  delay: { pass: boolean; note: string };
  confusion: { pass: boolean; note: string };
  irrelevance: { pass: boolean; note: string };
  disinterest: { pass: boolean; note: string };
}

const DELAY_WORDS = /\b(watch till|wait for|before we|first let|let me explain|in this video|today we)\b/i;
// Number words and list/loss words count as contrast: voiceover contains
// no digits by rule, so a numbered hook spoken as "seven mistakes" must
// not be flagged as disinteresting just because the digit lives in the
// title text instead of the spoken line.
const CONTRAST_SIGNALS =
  /\b(but|instead|stop|never|wrong|mistakes?|secret|why|how|nobody|everyone|vs|versus|not|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|reasons?|tips?|lose|losing|lost|costs?|costing)\b|\?|\d/i;
const AUDIENCE_SIGNALS =
  /\b(you|your|if you|creators?|founders?|students?|beginners?|editors?|sellers?|owners?|freelancers?)\b/i;

/**
 * Four-mistake hook diagnostic: delay / confusion / irrelevance / disinterest.
 * Delay and confusion judge the spoken line alone. Irrelevance and
 * disinterest judge spoken + title combined, because the hook stack works
 * as one unit and digits live in the title, not the voiceover — judging
 * the spoken line alone false-flagged numbered hooks as disinteresting.
 */
export function fourMistakeHookDiagnostic(
  hookLine: string,
  titleText?: string
): FourMistakeResult {
  const line = typeof hookLine === 'string' && !brainTextBlocked(hookLine)
    ? hookLine.trim() : '';
  const safeTitle = typeof titleText === 'string' && !brainTextBlocked(titleText)
    ? titleText : '';
  const combined = `${safeTitle} ${line}`.trim();
  const words = line.split(/\s+/).filter(Boolean);
  return {
    delay: {
      pass: !GREETING_OPENERS.test(line) && !DELAY_WORDS.test(line),
      note: GREETING_OPENERS.test(line)
        ? 'Opens with a greeting/introduction — the scroll decision happens in the first second.'
        : DELAY_WORDS.test(line)
          ? 'Hook delays the payoff promise.'
          : 'Payoff promised immediately.',
    },
    confusion: {
      pass: words.length >= 3 && words.length <= 16,
      note:
        words.length < 3
          ? 'Hook too short to name a subject.'
          : words.length > 16
            ? 'Hook is long; subject may not land in one read.'
            : 'Subject lands in one read.',
    },
    irrelevance: {
      pass: AUDIENCE_SIGNALS.test(combined),
      note: AUDIENCE_SIGNALS.test(combined)
        ? 'Names the viewer or their situation (spoken line or title).'
        : 'No audience signal in spoken line or title — the right viewer cannot self-select.',
    },
    disinterest: {
      pass: CONTRAST_SIGNALS.test(combined),
      note: CONTRAST_SIGNALS.test(combined)
        ? 'Carries contrast, a number (digit or number word) or an open question across spoken line and title.'
        : 'No contrast, number or open question in spoken line or title to create curiosity.',
    },
  };
}

export function firstSecondChecklist(input: {
  firstSpokenLine: string;
  titleAtZero: boolean;
  firstSceneHasMotion: boolean;
}): BrainIssue[] {
  const issues: BrainIssue[] = [];
  if (!isRec(input)) input = { firstSpokenLine: '', titleAtZero: false, firstSceneHasMotion: false };
  const firstLine = typeof input.firstSpokenLine === 'string'
    && !brainTextBlocked(input.firstSpokenLine) ? input.firstSpokenLine : '';
  if (!firstLine.trim()) {
    issues.push({
      code: 'first_second_spoken_missing_or_blocked',
      severity: 'fail',
      message: 'First second: no usable spoken hook line (missing or sensitive/guarantee text withheld).',
    });
  }
  if (GREETING_OPENERS.test(firstLine)) {
    issues.push({
      code: 'first_second_greeting',
      severity: 'warn',
      message: 'First second spent on a greeting/introduction instead of result, mistake or tension.',
    });
  }
  if (!input.titleAtZero) {
    issues.push({
      code: 'first_second_no_title',
      severity: 'warn',
      message: 'No hook text on screen from frame one; muted viewers see no promise.',
    });
  }
  if (!input.firstSceneHasMotion) {
    issues.push({
      code: 'first_second_static',
      severity: 'warn',
      message: 'First scene appears static; opening on motion (or a push-in) stops the scroll better.',
    });
  }
  return issues;
}

/**
 * Open-loop audit over scene timing: the main payoff must not land before
 * the final third, and no stretch longer than ~10s should pass without a
 * scene change acting as a re-hook. Scene boundaries are the observable
 * proxy available before render.
 */
export function openLoopAudit(scenes: ReelScene[]): BrainIssue[] {
  const issues: BrainIssue[] = [];
  if (!Array.isArray(scenes) || scenes.length === 0) return issues;
  scenes = scenes.filter((sc) => isRec(sc)
    && typeof sc.durationSec === 'number' && Number.isFinite(sc.durationSec)
    && sc.durationSec > 0 && sc.durationSec <= 600) as ReelScene[];
  if (scenes.length === 0) return issues;
  const total = scenes.reduce((sum, s) => sum + (s.durationSec || 0), 0);
  if (total <= 0) return issues;
  let cursor = 0;
  let longestStretch = 0;
  for (const scene of scenes) {
    longestStretch = Math.max(longestStretch, scene.durationSec || 0);
    cursor += scene.durationSec || 0;
  }
  if (longestStretch > 10) {
    issues.push({
      code: 'open_loop_long_stretch',
      severity: 'warn',
      message: `A ${longestStretch.toFixed(1)}s scene leaves a long stretch with no re-hook; split it or add a pattern interrupt.`,
    });
  }
  const payoffScene = scenes[scenes.length - 1];
  const payoffStart = total - (payoffScene.durationSec || 0);
  if (scenes.length >= 4 && payoffStart < total / 3) {
    issues.push({
      code: 'payoff_too_early',
      severity: 'warn',
      message: 'Final payoff scene starts before the final third; the strongest point may be spent too early.',
    });
  }
  return issues;
}

export const CADENCE_PROFILES: Record<
  CadenceProfileId,
  { minSec: number; maxSec: number; note: string }
> = deepFreeze({
  rapid: { minSec: 1.2, maxSec: 1.6, note: 'Rapid list: a visual swap per point.' },
  explainer: { minSec: 2, maxSec: 3, note: 'Explainer talking head working interval.' },
  story: { minSec: 3, maxSec: 5, note: 'Storytime/vlog working interval.' },
  cinematic: { minSec: 4, maxSec: 8, note: 'Cinematic working interval; cuts for emphasis.' },
  demo: { minSec: 1.5, maxSec: 3, note: 'Demo/product working interval.' },
});

/**
 * Pattern-interrupt cadence audit against the format's own profile — never
 * a universal ultra-fast rule (sources conflict; frantic editing itself
 * triggers swipe-away).
 */
export function patternInterruptCadenceAudit(
  scenes: ReelScene[],
  profile: CadenceProfileId
): BrainIssue[] {
  const issues: BrainIssue[] = [];
  const range = isRec(CADENCE_PROFILES)
    && Object.prototype.hasOwnProperty.call(CADENCE_PROFILES, profile)
    ? CADENCE_PROFILES[profile] : undefined;
  if (!range || !Array.isArray(scenes) || scenes.length > 200
    || scenes.some((sc) => !isRec(sc))) {
    return [{ code: 'cadence_unmeasured', severity: 'fail',
      message: 'Cadence audit unmeasured — profile or scenes corrupt/forged; not passed, nothing echoed.' }];
  }
  if (scenes.length === 0) return issues;
  const durations = scenes.map((sc) => sc.durationSec || 0)
    .filter((d) => typeof d === 'number' && Number.isFinite(d) && d > 0 && d <= 3600);
  if (durations.length !== scenes.length) {
    return [{ code: 'cadence_unmeasured', severity: 'fail',
      message: 'Cadence audit unmeasured — a scene duration is corrupt/NaN; not passed.' }];
  }
  const average = durations.reduce((a, b) => a + b, 0) / durations.length;
  if (average > range.maxSec * 1.5) {
    issues.push({
      code: 'cadence_too_slow',
      severity: 'warn',
      message: `Average shot ${average.toFixed(1)}s is well above the ${profile} profile (${range.minSec}–${range.maxSec}s); visual changes may be too sparse.`,
    });
  }
  if (average < range.minSec * 0.6) {
    issues.push({
      code: 'cadence_too_frantic',
      severity: 'warn',
      message: `Average shot ${average.toFixed(1)}s is well below the ${profile} profile (${range.minSec}–${range.maxSec}s); recognisably frantic editing can itself trigger swipe-away.`,
    });
  }
  const firstEight = durations.slice(0, 4);
  const firstAverage = firstEight.reduce((a, b) => a + b, 0) / firstEight.length;
  if (firstAverage > range.maxSec * 2) {
    issues.push({
      code: 'cadence_slow_open',
      severity: 'warn',
      message: 'Opening shots run long; the first seconds carry the most retention weight.',
    });
  }
  return issues;
}

/** Caption reading-rate guards: ~0.3s minimum per word on screen. */
export function captionReadabilityAudit(scenes: ReelScene[]): BrainIssue[] {
  const issues: BrainIssue[] = [];
  if (!Array.isArray(scenes) || scenes.length > 200) {
    return [{ code: 'caption_readability_unmeasured', severity: 'fail',
      message: 'Caption readability unmeasured — scenes corrupt/unbounded; not passed.' }];
  }
  scenes.forEach((scene, i) => {
    if (!isRec(scene)) {
      issues.push({ code: 'caption_readability_unmeasured', severity: 'fail',
        message: `Scene ${i + 1}: record corrupt — readability unmeasured, not passed.` });
      return;
    }
    const caption = typeof scene.onScreenCaption === 'string'
      ? scene.onScreenCaption.trim() : '';
    if (!caption) return;
    if (caption.length > 2000 || brainTextBlocked(caption)) {
      issues.push({ code: 'caption_sensitive_withheld', severity: 'fail',
        message: `Scene ${i + 1}: caption carries sensitive/guarantee text — withheld, never echoed; rewrite it.` });
      // Batch 111: still measure reading rate from the word
      // count alone (a spelled-number sequence now screens as a
      // spelled phone); counts echo nothing of the caption.
    }
    const words = caption.split(/\s+/).filter(Boolean).length;
    const rawSec = scene.captionDurationSec ?? scene.durationSec ?? 0;
    const onScreenSec = typeof rawSec === 'number' && Number.isFinite(rawSec)
      && rawSec > 0 && rawSec <= 3600 ? rawSec : 0;
    if (onScreenSec > 0 && onScreenSec / words < 0.3) {
      issues.push({
        code: 'caption_reading_rate',
        severity: 'warn',
        message: `Scene ${i + 1}: caption shows ${words} words for ${onScreenSec.toFixed(1)}s — below ~0.3s/word minimum reading time; widen the chunk or shorten the caption.`,
      });
    }
    if (words > 12) {
      issues.push({
        code: 'caption_too_long',
        severity: 'warn',
        message: `Scene ${i + 1}: caption is ${words} words; one emphasised idea per caption reads better.`,
      });
    }
  });
  return issues;
}

/** Per-word vs per-phrase reveal, chosen from speech type, not trend. */
export function captionRevealMode(input: {
  wordsPerSecond: number;
  niche?: string;
}): 'per_word' | 'per_phrase' | 'static' {
  // Batch 69: null/NaN/Infinity/out-of-range pace reads static
  // (explicit unmeasured), never a defaulted reveal, no throw.
  if (!isRec(input) || typeof input.wordsPerSecond !== 'number'
    || !Number.isFinite(input.wordsPerSecond)
    || input.wordsPerSecond < 0.1 || input.wordsPerSecond > 20
    || (input.niche !== undefined
      && (typeof input.niche !== 'string' || input.niche.length > 120
        || brainTextBlocked(input.niche)))) {
    return 'static';
  }
  if (input.wordsPerSecond >= 3.2) return 'per_word';
  if (input.wordsPerSecond <= 1.6) return 'per_phrase';
  if (input.niche && FINANCE_SIGNALS.test(input.niche)) return 'per_phrase';
  return 'per_phrase';
}

// ---------------------------------------------------------------------------
// Safe zones (one documented convention per platform)
// ---------------------------------------------------------------------------

export interface SafeZoneInsets {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

/** Insets in px on a 1080x1920 canvas, from published ad-template margins
 * in the backlog (interfaces change; numbers live in this one config). */
export const SAFE_ZONES: Record<'reels' | 'tiktok' | 'shorts' | 'all', SafeZoneInsets> = deepFreeze({
  reels: { top: 269, bottom: 672, left: 65, right: 65 },
  tiktok: { top: 240, bottom: 660, left: 120, right: 120 },
  shorts: { top: 288, bottom: 672, left: 48, right: 192 },
  all: { top: 288, bottom: 672, left: 120, right: 192 },
});

export function safeZoneViolations(
  box: { x: number; y: number; width: number; height: number },
  platform: keyof typeof SAFE_ZONES = 'all',
  canvas: { width: number; height: number } = { width: 1080, height: 1920 }
): string[] {
  const violations: string[] = [];
  // Batch 69: a forged platform/canvas is a violation with the
  // value withheld (a phone platform id was echoed / threw);
  // invalid geometry likewise never echoes its numbers.
  const zone = Object.prototype.hasOwnProperty.call(SAFE_ZONES, platform)
    ? SAFE_ZONES[platform] : undefined;
  if (!zone || !isRec(canvas)
    || ![canvas.width, canvas.height].every(
      (n) => typeof n === 'number' && Number.isFinite(n) && n > 0 && n <= 7680)) {
    return ['caption safe-zone placement unmeasured — platform/canvas corrupt or forged (withheld), not assumed safe'];
  }
  if (
    !isRec(box) ||
    ![box.x, box.y, box.width, box.height].every(
      (n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= 7680) ||
    box.width <= 0 ||
    box.height <= 0
  ) {
    return [
      'caption geometry is invalid — placement unmeasured, not assumed safe (values withheld)',
    ];
  }
  if (box.y < zone.top) violations.push(`top edge ${box.y}px is inside the ${platform} top unsafe zone (${zone.top}px)`);
  if (box.y + box.height > canvas.height - zone.bottom) {
    violations.push(`bottom edge ${box.y + box.height}px is inside the ${platform} bottom unsafe zone (${zone.bottom}px)`);
  }
  if (box.x < zone.left) violations.push(`left edge ${box.x}px is inside the ${platform} left unsafe zone (${zone.left}px)`);
  if (box.x + box.width > canvas.width - zone.right) {
    violations.push(`right edge ${box.x + box.width}px is inside the ${platform} right unsafe zone (${zone.right}px, button column)`);
  }
  return violations;
}

// ---------------------------------------------------------------------------
// Caption language modes (Hinglish plumbing)
// ---------------------------------------------------------------------------

export function detectCaptionScript(text: string): 'devanagari' | 'latin' | 'mixed' | 'none' {
  const hasDevanagari = /[\u0900-\u097F]/.test(text);
  const hasLatin = /[A-Za-z]/.test(text);
  if (hasDevanagari && hasLatin) return 'mixed';
  if (hasDevanagari) return 'devanagari';
  if (hasLatin) return 'latin';
  return 'none';
}

/**
 * Checks rendered captions match the chosen mode. Honest limit: there is
 * no transliteration engine here — the generation prompt asks the model to
 * write captions in the mode, and this audit verifies the script that came
 * back so a mismatch is disclosed, never silently shipped.
 */
export function captionModeAudit(
  scenes: ReelScene[],
  mode: CaptionLanguageMode
): BrainIssue[] {
  if (mode === 'english') return [];
  const issues: BrainIssue[] = [];
  for (const scene of scenes) {
    const caption = (scene.onScreenCaption ?? '').trim();
    if (!caption) continue;
    const script = detectCaptionScript(caption);
    if (mode === 'devanagari_hindi' && script === 'latin') {
      issues.push({
        code: 'caption_mode_mismatch',
        severity: 'warn',
        message: `Scene ${scene.sceneNumber}: Devanagari Hindi captions selected but caption is Latin script ("${caption.slice(0, 40)}"). No transliteration engine is wired; regenerate or edit before approval.`,
      });
    }
    if (mode === 'roman_hinglish' && script === 'devanagari') {
      issues.push({
        code: 'caption_mode_mismatch',
        severity: 'warn',
        message: `Scene ${scene.sceneNumber}: Roman Hinglish captions selected but caption is Devanagari ("${caption.slice(0, 40)}"). No transliteration engine is wired; regenerate or edit before approval.`,
      });
    }
  }
  return issues;
}

// ---------------------------------------------------------------------------
// Tempo contrast (breathers between quick-cut bursts)
// ---------------------------------------------------------------------------

export interface TempoScene {
  durationSec: number;
  visualDescription?: string;
  soundCue?: string;
}

const BREATHER_CUE = /\b(slow[- ]?mo\w*|slow motion|breather|pause|hold|linger)\b/i;

function isBreather(scene: TempoScene): boolean {
  return (
    (scene.durationSec || 0) >= 2 ||
    BREATHER_CUE.test(`${scene.visualDescription ?? ''} ${scene.soundCue ?? ''}`)
  );
}

/**
 * Tempo-contrast QA: contrast, not constant speed, holds attention.
 * After a burst of 3+ sub-second shots a breather (a 2s+ hold or a
 * slow-motion cue) is expected before the next burst. Uniformly frantic
 * and uniformly flat pacing are both flagged.
 */
export function tempoContrastAudit(scenes: TempoScene[]): BrainIssue[] {
  const issues: BrainIssue[] = [];
  const durations = scenes.map((sc) => sc.durationSec || 0).filter((d) => d > 0);
  if (durations.length === 0) return issues;

  let burst = 0;
  for (let i = 0; i < scenes.length; i += 1) {
    const d = scenes[i].durationSec || 0;
    if (d > 0 && d < 1) {
      burst += 1;
      const isLast = i === scenes.length - 1;
      if (burst >= 3 && isLast) {
        issues.push({
          code: 'tempo_no_breather',
          severity: 'warn',
          message: `Reel ends on a burst of ${burst} sub-second shots with no breather; add a longer hold or slow-motion beat so the payoff can land.`,
        });
      }
    } else {
      if (burst >= 3 && !isBreather(scenes[i])) {
        issues.push({
          code: 'tempo_no_breather',
          severity: 'warn',
          message: `Burst of ${burst} sub-second shots is followed by a ${d.toFixed(1)}s shot, not a breather; insert a 2s+ hold or slow-motion beat before the next burst.`,
        });
      }
      burst = 0;
    }
  }

  if (durations.length >= 6 && durations.every((d) => d < 1)) {
    issues.push({
      code: 'tempo_uniformly_frantic',
      severity: 'warn',
      message: 'Every shot is sub-second; uniformly frantic pacing gives the viewer no recovery beat and can itself trigger swipe-away.',
    });
  }

  if (durations.length >= 6) {
    const sorted = [...durations].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    const median = sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
    if (median > 0 && !durations.some((d) => d < median * 0.6)) {
      issues.push({
        code: 'tempo_uniformly_flat',
        severity: 'warn',
        message: `No shot is meaningfully shorter than the ${median.toFixed(1)}s median; uniformly flat pacing has no contrast. Vary shot lengths around the beats that matter.`,
      });
    }
  }
  return issues;
}

// ---------------------------------------------------------------------------
// Honesty / originality gates
// ---------------------------------------------------------------------------

/**
 * Format-remix originality gate: structure may be borrowed, wording and
 * topic must diverge. Token overlap against the reference text above the
 * threshold fails; a missing reference only warns (nothing to compare),
 * and the human approver still checks the example's rights.
 */
export function formatRemixGate(input: {
  referenceStructure?: string;
  generatedText: string;
  referenceText?: string;
  /** Max share of the smaller vocabulary that may overlap. Default 0.35. */
  overlapThreshold?: number;
}): BrainIssue[] {
  const issues: BrainIssue[] = [];
  if (!input.referenceStructure?.trim()) {
    issues.push({
      code: 'format_remix_missing_reference',
      severity: 'warn',
      message: 'Format remix chosen but no reference structure was supplied; there is nothing to extract structure from.',
    });
  }
  if (!input.generatedText.trim()) {
    issues.push({
      code: 'format_remix_no_generated_text',
      severity: 'fail',
      message: 'Format remix gate: no generated text to check for originality.',
    });
    return issues;
  }
  if (!input.referenceText?.trim()) {
    issues.push({
      code: 'format_remix_no_reference_text',
      severity: 'warn',
      message: 'No reference text supplied, so wording divergence cannot be checked automatically; the human approver must confirm the script is not copied.',
    });
    return issues;
  }
  const threshold = input.overlapThreshold ?? 0.35;
  const overlap = overlapRatio(input.generatedText, input.referenceText);
  if (overlap > threshold) {
    issues.push({
      code: 'format_remix_wording_overlap',
      severity: 'fail',
      message: `Generated wording overlaps the reference too closely (${Math.round(overlap * 100)}% of the smaller vocabulary, limit ${Math.round(threshold * 100)}%). Borrow structure only; rewrite in this creator's own topic and words.`,
    });
  }
  return issues;
}

/**
 * Breaking-belief honesty gate (hypothesis-labelled source, n=1): the
 * hook is only allowed with real proof the creator supplied. No proof
 * fails the gate and tells the planner to fall back; proof without a
 * description warns so a human verifies what will actually be shown.
 */
export function breakingBeliefGate(input: {
  hasProof?: boolean;
  proofDescription?: string;
}): BrainIssue[] {
  if (!input.hasProof) {
    return [
      {
        code: 'breaking_belief_no_proof',
        severity: 'fail',
        message: 'Breaking-belief hook needs real supplied proof (results, demo, before/after) shown in the first seconds. None was supplied, so fall back to a curiosity or mistake hook; never fabricate proof or view claims.',
      },
    ];
  }
  if (!input.proofDescription?.trim()) {
    return [
      {
        code: 'breaking_belief_proof_undescribed',
        severity: 'warn',
        message: 'Proof was marked as supplied but not described; the human approver must verify the actual proof beat before this hook ships.',
      },
    ];
  }
  return [];
}

/** Comment-keyword CTA gate: only when a real asset exists to send. */
export function commentKeywordGate(input: {
  hasAssetToSend?: boolean;
  keyword?: string;
}): BrainIssue[] {
  const issues: BrainIssue[] = [];
  if (!input.hasAssetToSend) {
    issues.push({
      code: 'comment_keyword_no_asset',
      severity: 'fail',
      message: 'Comment-keyword CTA promises an asset, but no real asset to send was supplied. Do not promise what the buyer cannot deliver.',
    });
  }
  if (input.keyword !== undefined) {
    const keyword = input.keyword.trim();
    if (!keyword || /\s/.test(keyword) || keyword.length > 16) {
      issues.push({
        code: 'comment_keyword_not_short',
        severity: 'warn',
        message: 'Comment keyword should be one short word tied to the promised asset, easy to type exactly.',
      });
    }
  }
  return issues;
}

// ---------------------------------------------------------------------------
// Product hero grammar + breakdown template audits
// ---------------------------------------------------------------------------

export const PRODUCT_HERO_SLOTS = deepFreeze(['detail', 'reveal', 'pop', 'pov', 'closer'] as const);
export type ProductHeroSlot = (typeof PRODUCT_HERO_SLOTS)[number];

export interface SlotScene {
  slot?: string;
  visualDescription?: string;
  soundCue?: string;
  onScreenCaption?: string;
  voiceoverLine?: string;
}

const PRODUCT_SLOT_CUES: Record<ProductHeroSlot, RegExp> = {
  detail: /\b(detail|macro|extreme close|close[- ]?up|texture)\b/i,
  reveal: /\b(reveal|unveil|introduc\w*|full product|wide shot of)\b/i,
  pop: /\b(pop|scale in|flash entrance|burst in|pops in)\b/i,
  pov: /\b(pov|point of view|handheld|in hand|using it|in use)\b/i,
  closer: /\b(closer|closing|final hero|end frame|packshot|hero frame)\b/i,
};

function detectProductSlot(scene: SlotScene): ProductHeroSlot | null {
  const explicit = (scene.slot ?? '').trim().toLowerCase();
  if ((PRODUCT_HERO_SLOTS as readonly string[]).includes(explicit)) {
    return explicit as ProductHeroSlot;
  }
  const haystack = `${scene.visualDescription ?? ''} ${scene.soundCue ?? ''}`;
  // Closer and detail cues are the most specific; check them before the
  // broader reveal cue so "final hero reveal" reads as the closer.
  for (const slot of ['closer', 'detail', 'pop', 'pov', 'reveal'] as ProductHeroSlot[]) {
    if (PRODUCT_SLOT_CUES[slot].test(haystack)) return slot;
  }
  return null;
}

/** Checks product-hero slot coverage and order (detail to closer). */
export function productHeroAudit(scenes: SlotScene[]): BrainIssue[] {
  const issues: BrainIssue[] = [];
  const found = scenes
    .map((scene) => detectProductSlot(scene))
    .filter((slot): slot is ProductHeroSlot => slot !== null);
  const missing = PRODUCT_HERO_SLOTS.filter((slot) => !found.includes(slot));
  if (missing.length > 0) {
    issues.push({
      code: 'product_hero_missing_slots',
      severity: 'warn',
      message: `Product hero grammar is missing slot(s): ${missing.join(', ')}. Expected order: ${PRODUCT_HERO_SLOTS.join(' -> ')}.${missing.includes('detail') ? ' No detail close-up to open on.' : ''}${missing.includes('closer') ? ' No closer hero frame to end on.' : ''}`,
    });
  }
  const firstSeen = PRODUCT_HERO_SLOTS.filter((slot) => found.includes(slot)).map((slot) =>
    found.indexOf(slot)
  );
  const inOrder = firstSeen.every((pos, i) => i === 0 || pos > firstSeen[i - 1]);
  if (!inOrder) {
    issues.push({
      code: 'product_hero_slot_order',
      severity: 'warn',
      message: `Product hero slots appear out of order (${found.join(' -> ')}); expected ${PRODUCT_HERO_SLOTS.join(' -> ')}.`,
    });
  }
  return issues;
}

export const BREAKDOWN_BEATS = deepFreeze(['pip_example', 'accumulating_list', 'request_cta'] as const);
export type BreakdownBeat = (typeof BREAKDOWN_BEATS)[number];

const BREAKDOWN_CUES: Record<BreakdownBeat, RegExp> = {
  pip_example: /\b(picture[- ]in[- ]picture|pip|example clip|inset|watches? (the|an) example)\b/i,
  accumulating_list: /\b(accumulating|numbered list|list builds|effects list|technique list)\b|^\s*\d+[.)]/im,
  request_cta: /\b(comment which|which (one|technique|effect) (next|should)|tell me which|comment .*teach|request)\b/i,
};

function detectBreakdownBeat(scene: SlotScene): BreakdownBeat | null {
  const explicit = (scene.slot ?? '').trim().toLowerCase();
  if ((BREAKDOWN_BEATS as readonly string[]).includes(explicit)) {
    return explicit as BreakdownBeat;
  }
  const haystack = `${scene.visualDescription ?? ''} ${scene.onScreenCaption ?? ''} ${scene.voiceoverLine ?? ''} ${scene.soundCue ?? ''}`;
  for (const beat of BREAKDOWN_BEATS) {
    if (BREAKDOWN_CUES[beat].test(haystack)) return beat;
  }
  return null;
}

/** Checks breakdown beats: PiP example, accumulating list, request CTA. */
export function breakdownAudit(scenes: SlotScene[]): BrainIssue[] {
  const issues: BrainIssue[] = [];
  const detected = scenes.map((scene) => detectBreakdownBeat(scene));
  const found = detected.filter((beat): beat is BreakdownBeat => beat !== null);
  const missing = BREAKDOWN_BEATS.filter((beat) => !found.includes(beat));
  if (missing.length > 0) {
    issues.push({
      code: 'breakdown_missing_beats',
      severity: 'warn',
      message: `Breakdown format is missing beat(s): ${missing.join(', ')}. Expected: example in picture-in-picture, accumulating numbered list, closing request CTA.`,
    });
  }
  const firstSeen = BREAKDOWN_BEATS.filter((beat) => found.includes(beat)).map((beat) =>
    found.indexOf(beat)
  );
  if (!firstSeen.every((pos, i) => i === 0 || pos > firstSeen[i - 1])) {
    issues.push({
      code: 'breakdown_beat_order',
      severity: 'warn',
      message: `Breakdown beats appear out of order (${found.join(' -> ')}); expected ${BREAKDOWN_BEATS.join(' -> ')}.`,
    });
  }
  const ctaIndex = detected.lastIndexOf('request_cta');
  if (ctaIndex >= 0 && ctaIndex !== scenes.length - 1) {
    issues.push({
      code: 'breakdown_cta_not_final',
      severity: 'warn',
      message: 'The request CTA is not in the final scene; the breakdown should close by asking which technique to teach next.',
    });
  }
  return issues;
}

// ---------------------------------------------------------------------------
// Sweep 2026-12-13 audits (technique backlog 13 Dec 2026, n=1 sources)
// ---------------------------------------------------------------------------

export type BeatJoin = 'contrast' | 'consequence' | 'sequence' | 'unmarked';

const CONTRAST_JOIN = /^\s*(but|however|yet|except|instead|until|then it (broke|failed|changed))\b/i;
const CONSEQUENCE_JOIN =
  /^\s*(so|therefore|because of (that|this)|which means|that('s| is) why|as a result)\b/i;
const SEQUENCE_JOIN = /^\s*(and then|then|next|after that|also|and)\b/i;

/** Classify how a beat joins the previous one (but/therefore vs and-then). */
export function classifyBeatJoin(line: string): BeatJoin {
  if (CONTRAST_JOIN.test(line)) return 'contrast';
  if (CONSEQUENCE_JOIN.test(line)) return 'consequence';
  if (SEQUENCE_JOIN.test(line)) return 'sequence';
  return 'unmarked';
}

/**
 * But/Therefore causality audit: story/explainer beats joined mostly by
 * sequence ("and then") read as a list of events, not a story. List and
 * ranking formats are exempt — sequence is their point.
 */
export function causalityChainAudit(
  lines: string[],
  structure?: ScriptStructure
): BrainIssue[] {
  if (
    structure === 'rapid_list' ||
    structure === 'blind_ranking' ||
    structure === 'red_green_flag' ||
    structure === 'product_hero' ||
    structure === 'breakdown'
  ) {
    return [];
  }
  const joins = lines.slice(1).map(classifyBeatJoin);
  const sequence = joins.filter((j) => j === 'sequence').length;
  const causal = joins.filter((j) => j === 'contrast' || j === 'consequence').length;
  if (sequence >= 2 && sequence > causal) {
    return [
      {
        code: 'causality_sequence_dominant',
        severity: 'warn',
        message: `Beats join by sequence ("and then") ${sequence} time(s) vs ${causal} contrast/consequence join(s). Rewrite sequence joins as an obstacle ("but") or a payoff ("so/therefore").`,
      },
    ];
  }
  return [];
}

export interface FiveLineStoryCore {
  situation?: string;
  desire?: string;
  conflict?: string;
  change?: string;
  result?: string;
}

/** Five-line story core gate: conflict and change are non-negotiable. */
export function fiveLineStoryCoreAudit(core: FiveLineStoryCore): BrainIssue[] {
  const issues: BrainIssue[] = [];
  const required: Array<keyof FiveLineStoryCore> = [
    'situation',
    'desire',
    'conflict',
    'change',
    'result',
  ];
  const missing = required.filter((k) => !(core[k] ?? '').trim());
  if (missing.length > 0) {
    issues.push({
      code: 'story_core_incomplete',
      severity: missing.includes('conflict') || missing.includes('change') ? 'fail' : 'warn',
      message: `Five-line story core is missing: ${missing.join(', ')}. Lock situation/desire/conflict/change/result before scripting; no conflict or no change means no story yet.`,
    });
  }
  return issues;
}

/** Cover grid-crop safe band on 1080x1920 (vendor-measured, n=1). */
export const COVER_GRID_SAFE_BAND = deepFreeze({ top: 480, bottom: 1640, width: 1080, height: 1920 } as const);

export function coverGridCropViolations(
  boxes: Array<{ label: string; y: number; height: number }>
): BrainIssue[] {
  // Batch 18A adversarial: NaN/negative-height boxes compared false
  // against both band edges and passed as grid-safe. Invalid
  // geometry is a violation, never a pass.
  if (!Array.isArray(boxes) || boxes.length > 200) {
    return [{ code: 'cover_grid_crop', severity: 'fail',
      message: 'Cover grid-crop safety unmeasured — boxes corrupt/unbounded; not assumed safe.' }];
  }
  return boxes.flatMap((b) => {
    const label = isRec(b) && typeof b.label === 'string' && b.label.trim()
      && b.label.length <= 120 && !brainTextBlocked(b.label)
      ? b.label : 'withheld';
    if (!isRec(b) || typeof b.y !== 'number' || typeof b.height !== 'number'
      || !Number.isFinite(b.y) || !Number.isFinite(b.height)
      || Math.abs(b.y) > 7680 || b.height <= 0 || b.height > 7680) {
      return [{
        code: 'cover_grid_crop',
        severity: 'warn' as const,
        message: `Cover element "${label}" has invalid geometry — grid-crop safety unmeasured, not assumed safe (values withheld).`,
      }];
    }
    if (b.y < COVER_GRID_SAFE_BAND.top || b.y + b.height > COVER_GRID_SAFE_BAND.bottom) {
      return [{
        code: 'cover_grid_crop',
        severity: 'warn' as const,
        message: `Cover element "${label}" (y ${b.y}–${b.y + b.height}) falls outside the profile-grid safe band rows ${COVER_GRID_SAFE_BAND.top}–${COVER_GRID_SAFE_BAND.bottom} and may be sliced off in the grid. Covers cannot be fixed after upload (reported), so move it inside the band.`,
      }];
    }
    return [];
  });
}

export interface LuminanceSample {
  tMs: number;
  /** Relative luminance 0..1. */
  luminance: number;
}

/**
 * Flash-safety audit (WCAG 2.3.1): more than 3 opposing luminance
 * transitions (>=0.10) in any rolling 1s window fails. With loop=true the
 * seam is checked too by appending the opening samples shifted by duration.
 */
export function flashSafetyAudit(
  samples: LuminanceSample[],
  options?: { loopDurationMs?: number }
): BrainIssue[] {
  // Batch 69: forged/NaN/unbounded samples fail unmeasured,
  // never throw and never read flash-safe.
  if (!Array.isArray(samples) || samples.length > 5000
    || samples.some((sm) => !isRec(sm)
      || typeof sm.tMs !== 'number' || !Number.isFinite(sm.tMs)
      || sm.tMs < 0 || sm.tMs > 3_600_000
      || typeof sm.luminance !== 'number' || !Number.isFinite(sm.luminance)
      || sm.luminance < 0 || sm.luminance > 1)
    || (options?.loopDurationMs !== undefined
      && (typeof options.loopDurationMs !== 'number'
        || !Number.isFinite(options.loopDurationMs)
        || options.loopDurationMs <= 0 || options.loopDurationMs > 3_600_000))) {
    return [{ code: 'flash_safety_unmeasured', severity: 'fail',
      message: 'Flash safety unmeasured — luminance samples corrupt/forged/NaN; not read as safe.' }];
  }
  const sorted = [...samples].sort((a, b) => a.tMs - b.tMs);
  const extended =
    options?.loopDurationMs && sorted.length > 0
      ? [
          ...sorted,
          ...sorted
            .filter((s) => s.tMs < 1000)
            .map((s) => ({ tMs: s.tMs + options.loopDurationMs!, luminance: s.luminance })),
        ]
      : sorted;
  const flashTimes: number[] = [];
  let lastDirection = 0;
  for (let i = 1; i < extended.length; i++) {
    const delta = extended[i].luminance - extended[i - 1].luminance;
    if (Math.abs(delta) < 0.1) continue;
    const direction = Math.sign(delta);
    if (lastDirection !== 0 && direction !== lastDirection) {
      flashTimes.push(extended[i].tMs);
    }
    lastDirection = direction;
  }
  for (let i = 0; i < flashTimes.length; i++) {
    const inWindow = flashTimes.filter(
      (t) => t >= flashTimes[i] && t < flashTimes[i] + 1000
    ).length;
    if (inWindow > 3) {
      return [
        {
          code: 'flash_safety',
          severity: 'fail',
          message: `Flash safety: ${inWindow} opposing luminance flashes within 1s starting at ${flashTimes[i]}ms exceeds the WCAG 2.3.1 ceiling of 3 per second. Ration flash cuts/inverted accents; this is a safety gate, not a style option.`,
        },
      ];
    }
  }
  return [];
}

/**
 * Material-edit originality audit (reported platform originality test,
 * secondary source): captions/borders/credit alone do not make a re-upload
 * original; exports stay watermark-free and recommendation-length.
 */
export function materialEditAudit(input: {
  hasNarrationOrCommentary: boolean;
  hasNewInformation: boolean;
  restructured: boolean;
  watermarkFree: boolean;
  durationSec: number;
}): BrainIssue[] {
  const issues: BrainIssue[] = [];
  if (!input.hasNarrationOrCommentary && !input.hasNewInformation && !input.restructured) {
    issues.push({
      code: 'material_edit_missing',
      severity: 'warn',
      message:
        'No material creator layer detected (narration/commentary, new information, or restructuring). Removing the creator contribution would leave the sourced material virtually unchanged — add a material layer before approval.',
    });
  }
  if (!input.watermarkFree) {
    issues.push({
      code: 'export_watermark',
      severity: 'fail',
      message:
        'Export is not watermark-free. Never burn in ProofCut or source-platform marks; watermarked re-uploads are reportedly less likely to be recommended.',
    });
  }
  if (input.durationSec > 180) {
    issues.push({
      code: 'recommendation_length',
      severity: 'warn',
      message: `Duration ${input.durationSec}s exceeds 3 minutes; reels over 3 minutes are reportedly not recommended to non-followers. Trim or accept follower-only reach.`,
    });
  }
  return issues;
}

export interface SubtitleCue {
  startMs: number;
  endMs: number;
  lines: string[];
}

/**
 * Subtitle cue audit (BBC/Netflix/DCMP guides via vendor summary, n=1):
 * vertical lines ~25 chars; a blank gap under 1s reads as flicker — close
 * it or make it a real pause.
 */
export function subtitleCueAudit(
  cues: SubtitleCue[],
  options?: { maxCharsPerLine?: number }
): BrainIssue[] {
  const maxChars = options?.maxCharsPerLine ?? 25;
  const issues: BrainIssue[] = [];
  // Batch 69: forged/NaN/sensitive cues fail unmeasured, no throw,
  // cue text never echoed.
  if (!Array.isArray(cues) || cues.length > 200
    || !Number.isInteger(maxChars) || maxChars < 1 || maxChars > 200
    || cues.some((c) => !isRec(c)
      || typeof c.startMs !== 'number' || !Number.isFinite(c.startMs)
      || typeof c.endMs !== 'number' || !Number.isFinite(c.endMs)
      || c.startMs < 0 || c.endMs <= c.startMs || c.endMs > 3_600_000
      || !Array.isArray(c.lines) || c.lines.length < 1 || c.lines.length > 4
      || c.lines.some((l) => typeof l !== 'string' || l.length > 200
        || brainTextBlocked(l)))) {
    return [{ code: 'subtitle_cue_unmeasured', severity: 'fail',
      message: 'Subtitle cue audit unmeasured — cues corrupt/forged/NaN or carry sensitive text (withheld); not passed.' }];
  }
  const sorted = [...cues].sort((a, b) => a.startMs - b.startMs);
  sorted.forEach((cue, i) => {
    for (const line of cue.lines) {
      if (line.length > maxChars) {
        issues.push({
          code: 'subtitle_line_long',
          severity: 'warn',
          message: `Subtitle line ${line.length} chars exceeds the vertical guideline of ~${maxChars} chars/line; break at a clause seam (never split article–noun or a name).`,
        });
      }
    }
    const next = sorted[i + 1];
    if (next) {
      const gap = next.startMs - cue.endMs;
      if (gap > 0 && gap < 1000) {
        issues.push({
          code: 'subtitle_gap_flicker',
          severity: 'warn',
          message: `Subtitle gap of ${gap}ms before the next cue reads as flicker; extend this cue to meet the next or leave a real pause of at least 1s.`,
        });
      }
    }
  });
  return issues;
}

// ---------------------------------------------------------------------------
// Aggregate audit for the pipeline
// ---------------------------------------------------------------------------


// ---------------------------------------------------------------------------
// Sweep 2026-12-14 audits (technique backlog 14 Dec 2026, n=1 sources)
// ---------------------------------------------------------------------------

const LOW_AROUSAL_EMOTIONS = new Set(['nice', 'relatable', 'pleasant', 'content', 'calm', 'sad', 'inspiring']);

/** STEPPS shareability audit: trigger occasion + social currency + arousal. */
export function shareabilityAudit(input: {
  triggerOccasion?: string;
  socialCurrencyLine?: string;
  emotion?: string;
}): BrainIssue[] {
  const issues: BrainIssue[] = [];
  const missing = [
    !input.triggerOccasion?.trim() && 'everyday trigger occasion',
    !input.socialCurrencyLine?.trim() && 'social-currency line',
    !input.emotion?.trim() && 'arousal emotion',
  ].filter(Boolean) as string[];
  if (missing.length === 3) {
    issues.push({ code: 'shareability_unplanned', severity: 'warn', message: 'No shareability plan: name an everyday trigger occasion, the social-currency line sharing gives the sharer, and an activating emotion.' });
  } else if (missing.length > 0) {
    issues.push({ code: 'shareability_partial', severity: 'warn', message: `Shareability plan missing: ${missing.join(', ')}.` });
  }
  if (input.emotion && LOW_AROUSAL_EMOTIONS.has(input.emotion.trim().toLowerCase())) {
    issues.push({ code: 'shareability_low_arousal', severity: 'warn', message: `Emotion "${input.emotion}" is low-arousal; high-arousal emotions (awe, amusement, anxiety, surprise) travelled further in the cited research (hypothesis, n=1 synthesis).` });
  }
  return issues;
}

export type SecondUse = 'reference' | 'try_later' | 'date_tied' | 're_read' | 'none';

/** Second-use test: utility reels need a future use or nothing to bookmark. */
export function secondUseAudit(input: { utilityNiche: boolean; secondUse?: SecondUse; futureMoment?: string }): BrainIssue[] {
  if (!input.utilityNiche) return [];
  if (!input.secondUse || input.secondUse === 'none') {
    return [{ code: 'second_use_missing', severity: 'warn', message: 'Utility reel with no second use: declare reference / try-later / date-tied / re-read value for the viewer\'s future self, or it gives nothing to save.' }];
  }
  if (!input.futureMoment?.trim()) {
    return [{ code: 'second_use_moment_missing', severity: 'warn', message: 'Second use declared without the concrete future moment it serves.' }];
  }
  return [];
}

export interface SaveBeat { lines: number; holdSeconds: number; decorativeMotion?: boolean; hardSell?: boolean }

/** SAVE/FLOW beats: screenshot stills, rationed. */
export function saveBeatAudit(beats: SaveBeat[], utilityNiche: boolean): BrainIssue[] {
  const issues: BrainIssue[] = [];
  if (utilityNiche && beats.length === 0) {
    issues.push({ code: 'save_beat_missing', severity: 'warn', message: 'Utility reel has no SAVE beat: tag one screenshot still (title + 3-7 lines, held 2.5-3.5s) so viewers can bookmark the reference.' });
  }
  if (beats.length > 2) {
    issues.push({ code: 'save_beat_slideshow', severity: 'warn', message: `${beats.length} SAVE beats risks a slideshow; two are enough, the rest should flow.` });
  }
  beats.forEach((b, i) => {
    if (b.lines < 3 || b.lines > 7) issues.push({ code: 'save_beat_lines', severity: 'warn', message: `SAVE beat ${i + 1} has ${b.lines} lines; keep 3-7 for a glanceable still.` });
    if (b.holdSeconds < 2.5 || b.holdSeconds > 3.5) issues.push({ code: 'save_beat_hold', severity: 'warn', message: `SAVE beat ${i + 1} held ${b.holdSeconds}s; screenshot stills need 2.5-3.5s.` });
    if (b.decorativeMotion) issues.push({ code: 'save_beat_motion', severity: 'warn', message: `SAVE beat ${i + 1} has decorative motion; stills stay still to be captured.` });
    if (b.hardSell) issues.push({ code: 'save_beat_hard_sell', severity: 'warn', message: `SAVE beat ${i + 1} carries a hard sell; keep the reference card clean.` });
  });
  return issues;
}

/** Rule of three: straight, straight, category-breaking twist. */
export function ruleOfThreeAudit(items: Array<{ text: string; jokey?: boolean; category?: string }>): BrainIssue[] {
  const issues: BrainIssue[] = [];
  if (items.length !== 3) {
    issues.push({ code: 'rule_of_three_count', severity: 'warn', message: `Rule of three needs exactly 3 items, got ${items.length}; a fourth leaks the surprise.` });
    return issues;
  }
  if (items[0].jokey || items[1].jokey) {
    issues.push({ code: 'rule_of_three_straight', severity: 'warn', message: 'First two items must be played completely straight; the laugh lives in the third.' });
  }
  if (items[2].category && items[0].category && items[2].category === items[0].category) {
    issues.push({ code: 'rule_of_three_twist', severity: 'warn', message: 'Third item stays in the established category; it must break the category, not just intensify it.' });
  }
  return issues;
}

/** Benign-violation gate: wrong AND OK in the same beat. */
export function benignViolationGate(punchlines: Array<{ violation?: string; benignCue?: string }>): BrainIssue[] {
  const issues: BrainIssue[] = [];
  punchlines.forEach((p, i) => {
    if (p.violation?.trim() && !p.benignCue?.trim()) {
      issues.push({ code: 'benign_violation_unsafe', severity: 'warn', message: `Punchline ${i + 1} breaks a norm with no benign cue (playful framing, distance, alternative norm, self-target): brand-safety risk, human approver decides.` });
    }
    if (!p.violation?.trim() && p.benignCue?.trim()) {
      issues.push({ code: 'benign_violation_flat', severity: 'warn', message: `Punchline ${i + 1} is benign with nothing broken: safe but flat.` });
    }
  });
  return issues;
}

const TRAILING_QUALIFIER = /\b(actually|basically|literally|you know|i mean|or something|and stuff|etc\.?|right\?|okay\?)\s*[.!?]*$/i;

/** Funny-word-last: nothing after the reveal word. */
export function punchlineEndingAudit(lines: string[]): BrainIssue[] {
  const issues: BrainIssue[] = [];
  lines.forEach((line, i) => {
    if (TRAILING_QUALIFIER.test(line.trim())) {
      issues.push({ code: 'punchline_trailing_words', severity: 'warn', message: `Punchline ${i + 1} trails off after the reveal ("${line.trim().slice(-24)}"); end on the funny word, then hold.` });
    }
  });
  return issues;
}

/** Callback closer: one specific plant, recontextualised payoff, last line. */
export function callbackAudit(input: { plant?: string; plantAtSeconds?: number; payoff?: string; payoffIsLastLine?: boolean; callbackCount?: number }): BrainIssue[] {
  const issues: BrainIssue[] = [];
  if ((input.callbackCount ?? (input.plant ? 1 : 0)) > 1) {
    issues.push({ code: 'callback_rerun', severity: 'warn', message: 'More than one callback to the same joke reads as a rerun; keep exactly one.' });
  }
  if (input.plant?.trim() && !input.payoff?.trim()) {
    issues.push({ code: 'callback_unpaid', severity: 'warn', message: 'Callback planted but never paid off.' });
  }
  if (input.payoff?.trim() && !input.plant?.trim()) {
    issues.push({ code: 'callback_unplanted', severity: 'warn', message: 'Callback payoff with no early plant; it will read as random.' });
  }
  if (input.plantAtSeconds !== undefined && input.plantAtSeconds > 5) {
    issues.push({ code: 'callback_plant_late', severity: 'warn', message: `Callback planted at ${input.plantAtSeconds}s; plant within the first 5 seconds.` });
  }
  if (input.payoff?.trim() && input.payoffIsLastLine === false) {
    issues.push({ code: 'callback_not_closer', severity: 'warn', message: 'Callback payoff is strongest as the final line.' });
  }
  if (input.plant?.trim() && input.payoff?.trim() && input.plant.trim().toLowerCase() === input.payoff.trim().toLowerCase()) {
    issues.push({ code: 'callback_not_recontextualised', severity: 'warn', message: 'Callback payoff repeats the plant verbatim; return it sideways in a new context.' });
  }
  return issues;
}

/** Rate-by-importance: key lines measurably slower than connective lines. */
export function rateByImportanceAudit(lines: Array<{ importance: 'key' | 'connective'; wordsPerMinute: number }>): BrainIssue[] {
  const key = lines.filter((l) => l.importance === 'key');
  const conn = lines.filter((l) => l.importance === 'connective');
  if (key.length === 0 || conn.length === 0) return [];
  const avg = (xs: typeof lines) => xs.reduce((a, l) => a + l.wordsPerMinute, 0) / xs.length;
  const issues: BrainIssue[] = [];
  if (avg(key) >= avg(conn)) {
    issues.push({ code: 'rate_key_not_slower', severity: 'warn', message: `Key lines average ${Math.round(avg(key))} wpm vs connective ${Math.round(avg(conn))} wpm; slow down only for the important line.` });
  }
  const wpms = lines.map((l) => l.wordsPerMinute);
  if (Math.max(...wpms) - Math.min(...wpms) < 10) {
    issues.push({ code: 'rate_flat', severity: 'warn', message: 'Speech rate is near-flat across the reel; one default rate reads monotonous.' });
  }
  return issues;
}

/** Pop-drop-pause emphasis beats, rationed to 2-3. */
export function emphasisBeatAudit(input: { emphasisBeats: number; totalLines: number }): BrainIssue[] {
  if (input.totalLines >= 4 && input.emphasisBeats === 0) {
    return [{ code: 'emphasis_missing', severity: 'warn', message: 'No marked emphasis beat: stress one word, drop energy after it, pause — on the verdict, number or punchline.' }];
  }
  if (input.emphasisBeats > 3) {
    return [{ code: 'emphasis_sprawl', severity: 'warn', message: `${input.emphasisBeats} emphasis beats; ration to 2-3 or emphasis stops meaning anything.` }];
  }
  return [];
}

/** Numeric ledger: budget ceiling arithmetic + quantified escalation ladder. */
export function numericLedgerAudit(input: {
  ceiling?: number;
  itemCosts?: Array<number | null>;
  statedTotal?: number;
  ladderValues?: Array<number | null>;
}): BrainIssue[] {
  const issues: BrainIssue[] = [];
  // Batch 69: NaN/Infinity/negative/unbounded figures fail
  // unmeasured instead of reading clean; values withheld.
  const moneyOk = (v: unknown, hi: number): boolean =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= hi;
  if (!isRec(input)
    || (input.ceiling !== undefined && !moneyOk(input.ceiling, 1e12))
    || (input.statedTotal !== undefined && !moneyOk(input.statedTotal, 1e12))
    || (input.itemCosts !== undefined
      && (!Array.isArray(input.itemCosts) || input.itemCosts.length > 100
        || input.itemCosts.some((c) => c !== null && !moneyOk(c, 1e9))))
    || (input.ladderValues !== undefined
      && (!Array.isArray(input.ladderValues) || input.ladderValues.length > 100
        || input.ladderValues.some((c) => c !== null && !moneyOk(c, 1e12))))) {
    return [{ code: 'ledger_unmeasured', severity: 'fail',
      message: 'Numeric ledger unmeasured — a figure is corrupt/NaN/Infinity or unbounded (withheld); arithmetic not read as clean.' }];
  }
  if (input.itemCosts) {
    if (input.itemCosts.some((c) => c === null)) {
      issues.push({ code: 'ledger_uncosted_item', severity: 'warn', message: 'An item enters frame without a cost tag; the ledger only retains if every item is priced.' });
    }
    const sum = input.itemCosts.reduce<number>((a, c) => a + (c ?? 0), 0);
    if (input.statedTotal !== undefined && Math.abs(sum - input.statedTotal) > 0.01) {
      issues.push({ code: 'ledger_sum_mismatch', severity: 'fail', message: `Ledger items sum to ${sum} but stated total is ${input.statedTotal}; arithmetic must actually sum.` });
    }
    if (input.ceiling !== undefined && sum > input.ceiling) {
      issues.push({ code: 'ledger_over_ceiling', severity: 'fail', message: `Ledger total ${sum} breaks the stated ceiling ${input.ceiling}.` });
    }
  }
  if (input.ladderValues && input.ladderValues.length >= 2) {
    const known = input.ladderValues.slice(0, -1);
    for (let i = 1; i < known.length; i++) {
      if (known[i] !== null && known[i - 1] !== null && (known[i] as number) <= (known[i - 1] as number)) {
        issues.push({ code: 'ladder_not_increasing', severity: 'warn', message: 'Escalation ladder values must strictly increase in a consistent unit.' });
        break;
      }
    }
    if (input.ladderValues[input.ladderValues.length - 1] !== null) {
      issues.push({ code: 'ladder_finale_known', severity: 'warn', message: 'Final ladder level value is shown; withhold it ("???") as the open loop.' });
    }
  }
  return issues;
}

/** Static ledger card: subtotals sum, hold scales with rows. */
export function ledgerCardAudit(input: { subtotals: number[]; statedTotal: number; holdSeconds: number }): BrainIssue[] {
  const issues: BrainIssue[] = [];
  if (!isRec(input) || !Array.isArray(input.subtotals)
    || input.subtotals.length > 100
    || input.subtotals.some((v) => typeof v !== 'number'
      || !Number.isFinite(v) || v < 0 || v > 1e9)
    || typeof input.statedTotal !== 'number'
    || !Number.isFinite(input.statedTotal)
    || input.statedTotal < 0 || input.statedTotal > 1e12
    || typeof input.holdSeconds !== 'number'
    || !Number.isFinite(input.holdSeconds)
    || input.holdSeconds < 0 || input.holdSeconds > 600) {
    return [{ code: 'ledger_card_unmeasured', severity: 'fail',
      message: 'Ledger card unmeasured — figures corrupt/NaN/Infinity (withheld); not read as summing.' }];
  }
  const sum = input.subtotals.reduce((a, b) => a + b, 0);
  if (Math.abs(sum - input.statedTotal) > 0.01) {
    issues.push({ code: 'ledger_card_sum', severity: 'fail', message: `Ledger card subtotals sum to ${sum}, stated total ${input.statedTotal}.` });
  }
  const minHold = Math.max(3, input.subtotals.length * 1.2);
  if (input.holdSeconds < minHold) {
    issues.push({ code: 'ledger_card_hold', severity: 'warn', message: `Ledger card held ${input.holdSeconds}s for ${input.subtotals.length} rows; hold at least ${minHold.toFixed(1)}s to be screenshot-readable.` });
  }
  return issues;
}

export function auditBrain(input: {
  scenes: ReelScene[];
  title: string;
  plan: BrainPlan;
}): BrainIssue[] {
  if (!isRec(input) || !Array.isArray(input.scenes)) {
    return [{ code: 'brain_audit_unmeasured', severity: 'fail', message: 'Brain audit unmeasured — scenes missing/corrupt; not passed.' }];
  }
  const scenes = input.scenes.filter((sc) => isRec(sc)) as ReelScene[];
  if (scenes.length === 0) {
    return [{ code: 'brain_audit_unmeasured', severity: 'fail', message: 'Brain audit unmeasured — no usable scenes; not passed.' }];
  }
  if (!isRec(input.plan)) input = { ...input, plan: selectBrainPlan({ topic: '' }) };
  const title = typeof input.title === 'string' ? input.title : '';
  const first = scenes[0];
  const issues: BrainIssue[] = [
    ...auditHookStack({
      spokenLine: first.voiceoverLine ?? '',
      titleText: title,
      firstCaption: first.onScreenCaption ?? '',
      firstVisualDescription: first.visualDescription ?? '',
    }),
    ...firstSecondChecklist({
      firstSpokenLine: first.voiceoverLine ?? '',
      titleAtZero: Boolean(title.trim()) && !brainTextBlocked(title),
      firstSceneHasMotion: first.visualSourceType !== 'text_card',
    }),
    ...openLoopAudit(scenes),
    ...patternInterruptCadenceAudit(scenes, input.plan.cadenceProfile),
    ...captionReadabilityAudit(scenes),
    ...captionModeAudit(scenes, input.plan.captionMode),
    ...tempoContrastAudit(scenes),
    ...(input.plan.structure === 'product_hero' ? productHeroAudit(scenes) : []),
    ...(input.plan.structure === 'breakdown' ? breakdownAudit(scenes) : []),
    ...causalityChainAudit(
      scenes.map((s) => s.voiceoverLine ?? ''),
      input.plan.structure
    ),
  ];
  // Title + spoken combined: digits live in the title, not the voiceover,
  // so judging the spoken line alone false-flags numbered hooks.
  const diagnostic = fourMistakeHookDiagnostic(first.voiceoverLine ?? '', title);
  for (const [name, result] of Object.entries(diagnostic)) {
    if (!result.pass) {
      issues.push({
        code: `hook_${name}`,
        severity: 'warn',
        message: `Hook diagnostic (${name}): ${result.note}`,
      });
    }
  }
  return issues;
}
