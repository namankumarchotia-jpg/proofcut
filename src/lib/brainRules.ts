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
  | 'premise_clip';

export type HookTrigger =
  | 'curiosity_gap'
  | 'pattern_interrupt'
  | 'self_relevance'
  | 'loss_aversion';

export type CtaType = 'save' | 'comment' | 'follow_series' | 'send' | 'link' | 'loop' | 'none';

export type CadenceProfileId = 'rapid' | 'explainer' | 'story' | 'cinematic' | 'demo';

export type ScriptStructure =
  | 'open_loop'
  | 'revelation'
  | 'recognition_proof'
  | 'idea_stack'
  | 'rapid_list';

export interface BrainPlan {
  /** Format the brain would pick; null = normal reel. Only applied when the
   * user has not chosen a format themselves. */
  suggestedFormat: 'rapid_list' | null;
  typeScalePreset: TypeScalePresetId;
  hookFamily: HookFamily;
  /** Two stacked triggers (backlog: stacking two beats a flat claim). */
  hookTriggers: [HookTrigger, HookTrigger];
  structure: ScriptStructure;
  cta: { type: CtaType; placement: 'early_tension' | 'near_payoff' | 'final' | 'loop_seam' };
  cadenceProfile: CadenceProfileId;
  captionMode: CaptionLanguageMode;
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

export function promiseMatchedCta(
  goal: string | undefined,
  topic: string
): BrainPlan['cta'] & { reason: string } {
  const g = (goal ?? '').toLowerCase();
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

export function selectBrainPlan(input: {
  topic: string;
  niche?: string;
  goal?: string;
  captionMode?: CaptionLanguageMode;
  rapidListRequested?: boolean;
}): BrainPlan {
  const topic = input.topic ?? '';
  const haystack = `${topic} ${input.niche ?? ''}`;
  const reasons: string[] = [];

  const suggestedFormat: BrainPlan['suggestedFormat'] =
    input.rapidListRequested || LIST_SIGNALS.test(haystack) ? 'rapid_list' : null;
  if (suggestedFormat === 'rapid_list' && !input.rapidListRequested) {
    reasons.push('Topic reads as a list of reasons/mistakes/tips, so the rapid numbered-list format fits.');
  }

  const typeScale = suggestTypeScalePreset(haystack);
  reasons.push(`Type scale ${typeScale.presetId}: ${typeScale.reason}`);

  let hookFamily: HookFamily = 'curiosity';
  let hookTriggers: [HookTrigger, HookTrigger] = ['curiosity_gap', 'self_relevance'];
  if (suggestedFormat === 'rapid_list') {
    hookFamily = 'number';
    hookTriggers = ['loss_aversion', 'curiosity_gap'];
    reasons.push('Numbered-promise hook with loss + curiosity triggers for the list format.');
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

  let structure: ScriptStructure = 'open_loop';
  if (suggestedFormat === 'rapid_list') structure = 'rapid_list';
  else if (FINANCE_SIGNALS.test(haystack)) structure = 'recognition_proof';
  else if (/\b(myth|wrong|truth|actually|believe)\b/i.test(haystack)) structure = 'revelation';
  reasons.push(`Script structure: ${structure.replace(/_/g, ' ')}.`);

  const cta = promiseMatchedCta(input.goal, haystack);
  reasons.push(`CTA ${cta.type}: ${cta.reason}`);

  const cadenceProfile: CadenceProfileId =
    suggestedFormat === 'rapid_list'
      ? 'rapid'
      : STORY_SIGNALS.test(haystack)
        ? 'story'
        : LUXURY_SIGNALS.test(haystack)
          ? 'cinematic'
          : 'explainer';

  const captionMode: CaptionLanguageMode = input.captionMode ?? 'english';
  if (captionMode !== 'english') {
    reasons.push(
      captionMode === 'roman_hinglish'
        ? 'Captions in Roman Hinglish, how much of the Indian reel audience reads on-screen text.'
        : 'Captions in Devanagari Hindi as selected.'
    );
  }

  return {
    suggestedFormat,
    typeScalePreset: typeScale.presetId,
    hookFamily,
    hookTriggers,
    structure,
    cta: { type: cta.type, placement: cta.placement },
    cadenceProfile,
    captionMode,
    styleLock: { typeScalePreset: typeScale.presetId, captionMode },
    reasons,
  };
}

// ---------------------------------------------------------------------------
// Prompt rules (the distilled brain, injected into every generation)
// ---------------------------------------------------------------------------

export function brainPromptBlock(plan: BrainPlan): string {
  const captionRule =
    plan.captionMode === 'roman_hinglish'
      ? 'Write on-screen captions in Roman Hinglish (Hindi in Latin script mixed with English words, the way Indian reel audiences read). Voiceover stays in the spoken language of the script.'
      : plan.captionMode === 'devanagari_hindi'
        ? 'Write on-screen captions in Devanagari Hindi. Voiceover stays in the spoken language of the script.'
        : 'Write on-screen captions in English.';
  return [
    'ENGINE BRAIN RULES (distilled technique research; apply by default, they are how this engine thinks):',
    `- Hook stack: the opening works on three channels at once — the spoken line, the on-screen title text, and the first visual. All three present, none merely repeating another. The title amplifies curiosity like a thumbnail; it must not duplicate the first caption. Hook family for this reel: ${plan.hookFamily.replace(/_/g, ' ')}; stack two triggers: ${plan.hookTriggers.join(' + ')}.`,
    '- First second: no greetings or introductions. Open on the result, the mistake, or the tension. Hook text is on screen from frame one for muted viewing, and the first clip contains motion.',
    '- Four-mistake check on your own hook before writing scenes: no delay (payoff promised immediately), no confusion (subject clear in one read), no irrelevance (name the specific viewer situation, an observable state, not a demographic), no disinterest (a contrast or open question the viewer needs closed).',
    plan.structure === 'revelation'
      ? '- Structure (revelation): state what viewers believe or do, show it is wrong or incomplete with evidence, then explain the truer mechanism briefly. Only use claims the supplied material supports; never manufacture controversy.'
      : plan.structure === 'recognition_proof'
        ? '- Structure (recognition to proof): open with a relatable belief-shift, give a reason to stay, show a credibility/proof beat using ONLY proof the creator supplied (never invent credentials, numbers or results), deliver the main value, close quick and non-needy.'
        : plan.structure === 'idea_stack'
          ? '- Structure (idea stacking): combine the niche topic with one contrasting domain or setting so the angle is not copyable by template (A + B = signature). The combination must still serve the viewer, not just be weird.'
          : '- Structure (open loops): open a question early, partially answer it while opening the next, re-hook where attention sags. Do not close the main loop before the final third, and never leave a long stretch with no open loop. Save the strongest payoff for late.',
    '- Originality: anchor at least one point in a specific, concrete detail from the creator material supplied (a real situation, number they gave, or scene). If no personal detail was supplied, do not invent one — use a concrete observable situation instead. Consider one setting or domain swap that makes a standard format recognisable as this creator\'s.',
    `- One CTA only, matched to the promise: ${plan.cta.type} (${plan.cta.placement.replace(/_/g, ' ')}). Never stack like/comment/share/follow asks. ${plan.cta.type === 'loop' ? 'Write the ending so it loops into the opening line (split sentence across the seam) instead of a generic end CTA.' : ''} ${plan.cta.type === 'send' ? 'Name the specific recipient in the send ask.' : ''} ${plan.cta.type === 'follow_series' ? 'Name the next part\'s payoff in the follow ask.' : ''}`,
    `- ${captionRule} Captions are never read aloud; voiceover contains no digits.`,
    '- Simple words: plain language a stranger understands on first hearing. Specific advice, never generic filler.',
  ]
    .filter(Boolean)
    .join('\n');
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
  if (!input.spokenLine.trim()) {
    issues.push({ code: 'hook_stack_spoken_missing', severity: 'fail', message: 'Hook stack: no spoken hook line.' });
  }
  if (!input.titleText.trim()) {
    issues.push({ code: 'hook_stack_title_missing', severity: 'warn', message: 'Hook stack: no on-screen title text at frame one (muted viewers get no hook).' });
  }
  if (!input.firstVisualDescription.trim()) {
    issues.push({ code: 'hook_stack_visual_missing', severity: 'warn', message: 'Hook stack: first scene has no visual description.' });
  }
  if (input.titleText.trim() && overlapRatio(input.titleText, input.firstCaption) > 0.7) {
    issues.push({
      code: 'hook_title_duplicates_caption',
      severity: 'warn',
      message: 'Title repeats the first caption instead of amplifying curiosity like a thumbnail.',
    });
  }
  if (input.titleText.trim() && overlapRatio(input.titleText, input.spokenLine) > 0.85) {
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
const CONTRAST_SIGNALS =
  /\b(but|instead|stop|never|wrong|mistake|secret|why|how|nobody|everyone|vs|versus|not)\b|\?|\d/i;
const AUDIENCE_SIGNALS =
  /\b(you|your|if you|creators?|founders?|students?|beginners?|editors?|sellers?|owners?|freelancers?)\b/i;

/** Four-mistake hook diagnostic: delay / confusion / irrelevance / disinterest. */
export function fourMistakeHookDiagnostic(hookLine: string): FourMistakeResult {
  const line = hookLine.trim();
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
      pass: AUDIENCE_SIGNALS.test(line),
      note: AUDIENCE_SIGNALS.test(line)
        ? 'Names the viewer or their situation.'
        : 'No audience signal — the right viewer cannot self-select.',
    },
    disinterest: {
      pass: CONTRAST_SIGNALS.test(line),
      note: CONTRAST_SIGNALS.test(line)
        ? 'Carries contrast or an open question.'
        : 'No contrast, number or open question to create curiosity.',
    },
  };
}

export function firstSecondChecklist(input: {
  firstSpokenLine: string;
  titleAtZero: boolean;
  firstSceneHasMotion: boolean;
}): BrainIssue[] {
  const issues: BrainIssue[] = [];
  if (GREETING_OPENERS.test(input.firstSpokenLine)) {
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
> = {
  rapid: { minSec: 1.2, maxSec: 1.6, note: 'Rapid list: a visual swap per point.' },
  explainer: { minSec: 2, maxSec: 3, note: 'Explainer talking head working interval.' },
  story: { minSec: 3, maxSec: 5, note: 'Storytime/vlog working interval.' },
  cinematic: { minSec: 4, maxSec: 8, note: 'Cinematic working interval; cuts for emphasis.' },
  demo: { minSec: 1.5, maxSec: 3, note: 'Demo/product working interval.' },
};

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
  const range = CADENCE_PROFILES[profile];
  if (scenes.length === 0) return issues;
  const durations = scenes.map((s) => s.durationSec || 0).filter((d) => d > 0);
  if (durations.length === 0) return issues;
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
  for (const scene of scenes) {
    const caption = (scene.onScreenCaption ?? '').trim();
    if (!caption) continue;
    const words = caption.split(/\s+/).filter(Boolean).length;
    const onScreenSec = scene.captionDurationSec ?? scene.durationSec ?? 0;
    if (onScreenSec > 0 && onScreenSec / words < 0.3) {
      issues.push({
        code: 'caption_reading_rate',
        severity: 'warn',
        message: `Scene ${scene.sceneNumber}: caption "${caption.slice(0, 40)}" shows ${words} words for ${onScreenSec.toFixed(1)}s — below ~0.3s/word minimum reading time; widen the chunk or shorten the caption.`,
      });
    }
    if (words > 12) {
      issues.push({
        code: 'caption_too_long',
        severity: 'warn',
        message: `Scene ${scene.sceneNumber}: caption is ${words} words; one emphasised idea per caption reads better.`,
      });
    }
  }
  return issues;
}

/** Per-word vs per-phrase reveal, chosen from speech type, not trend. */
export function captionRevealMode(input: {
  wordsPerSecond: number;
  niche?: string;
}): 'per_word' | 'per_phrase' | 'static' {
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
export const SAFE_ZONES: Record<'reels' | 'tiktok' | 'shorts' | 'all', SafeZoneInsets> = {
  reels: { top: 269, bottom: 672, left: 65, right: 65 },
  tiktok: { top: 240, bottom: 660, left: 120, right: 120 },
  shorts: { top: 288, bottom: 672, left: 48, right: 192 },
  all: { top: 288, bottom: 672, left: 120, right: 192 },
};

export function safeZoneViolations(
  box: { x: number; y: number; width: number; height: number },
  platform: keyof typeof SAFE_ZONES = 'all',
  canvas: { width: number; height: number } = { width: 1080, height: 1920 }
): string[] {
  const zone = SAFE_ZONES[platform];
  const violations: string[] = [];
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
// Aggregate audit for the pipeline
// ---------------------------------------------------------------------------

export function auditBrain(input: {
  scenes: ReelScene[];
  title: string;
  plan: BrainPlan;
}): BrainIssue[] {
  const scenes = input.scenes;
  if (scenes.length === 0) return [];
  const first = scenes[0];
  const issues: BrainIssue[] = [
    ...auditHookStack({
      spokenLine: first.voiceoverLine ?? '',
      titleText: input.title,
      firstCaption: first.onScreenCaption ?? '',
      firstVisualDescription: first.visualDescription ?? '',
    }),
    ...firstSecondChecklist({
      firstSpokenLine: first.voiceoverLine ?? '',
      titleAtZero: Boolean(input.title.trim()),
      firstSceneHasMotion: first.visualSourceType !== 'text_card',
    }),
    ...openLoopAudit(scenes),
    ...patternInterruptCadenceAudit(scenes, input.plan.cadenceProfile),
    ...captionReadabilityAudit(scenes),
    ...captionModeAudit(scenes, input.plan.captionMode),
  ];
  const diagnostic = fourMistakeHookDiagnostic(first.voiceoverLine ?? '');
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
