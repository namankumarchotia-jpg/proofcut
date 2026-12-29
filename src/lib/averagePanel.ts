/**
 * Batch 14 lane A: fixed average-measurement panel (8 cells).
 *
 * Why: Naman's target moved from a single best reel to an AVERAGE of
 * 8-9/10. The live trajectory so far is n=1 finance runs only
 * (IMPLEMENTATION_RAPID_LIST.md: B9/B10 5.8, B11/B12 live 6.2 with
 * hook 3 / voice 7 / originality 4 / sound 6 / sound-off 8 / night 9;
 * B13 no live score, quota spent). One finance cell cannot measure an
 * average across niches/formats, and a best-single number hides the
 * worst quartile. This panel fixes 8 cells so averages are comparable
 * run over run.
 *
 * Honesty rules (binding):
 * - The DRY score here is a deterministic audit-based PROXY. It is NOT
 *   a live critique, NOT a stranger-judge score, and must never be
 *   reported as one. Every report carries DRY_PROXY_LABEL.
 * - No live/Gemini call is made anywhere in this file. The live panel
 *   is a SPEC (LIVE_PANEL_SPEC) for quota days; running it is a
 *   separate, explicitly approved step.
 * - Buyer-detail fixtures are TEST-SUPPLIED inventions for measurement,
 *   labelled as such on every cell. They are not any real buyer's
 *   detail, figures, or story, and must never ship in a buyer reel.
 * - Overall arithmetic mirrors the live critique (mean of the six
 *   sub-scores, cf. critiqueRules.evaluateStrangerCritique) so the
 *   shape is comparable; the inputs are not the judge's inputs.
 * - Batch 20 proxy v3 wires the B14-B19 machinery the fixtures were
 *   blind to (caption grammar gate, stake intake binding, first-3s /
 *   failure floor, B18/B19 render geometry + safe zones, sound-plan
 *   ducking read, stock licence-record honesty, quota honesty as
 *   disclosure). Every v3 adjustment is a PENALTY or a disclosed
 *   zero: passing a floor/gate earns no bonus, so v3 <= v2 on every
 *   dimension of every cell by construction. Movement v2->v3 is
 *   recalibration (measurement catching up), not reel change.
 * - Batch 26 proxy v4 wires the B21-B25 machinery the fixtures were
 *   blind to (script audit gate payoff/coherence, figure provenance,
 *   caption-grammar selection confidence, audio-hook / first-frame
 *   audit presence, approval-audit completeness, mode availability,
 *   niche stake read). Same rule as v3: every v4 adjustment is a
 *   PENALTY or a disclosed zero, so v4 <= v3 on every dimension of
 *   every cell by construction; absent signals fail closed.
 *   Movement v3->v4 is recalibration, not reel change.
 * - Night is the weakest dry proxy: no frames are rendered here, so it
 *   only reads declared bright-visual share. A core average excluding
 *   night is reported alongside, because live night 9 / sound-off 8
 *   can flatter the mean while hook/originality sit at 3-4.
 */
import {
  auditHookStack,
  captionReadabilityAudit,
  coverGridCropViolations,
  fourMistakeHookDiagnostic,
  openLoopAudit,
  safeZoneViolations,
} from './brainRules';
import { measureRenderGeometry } from './assBuilder';
import {
  auditCaptionGate,
  selectCaptionGrammarWithProvenance,
} from './captionGrammar';
import { auditDuckingPlan, auditSoundPlan } from './soundPlanAudit';
import { auditRapidStackGeometry } from './rapidStackGeometryAudit';
import { guardedStrictNight } from './batch30Wiring';
import { assessStakeIntake } from './stakeIntake';
import { captionIsSharp, lintCaption } from './captionLint';
import { auditFirstSecondStake } from './firstSecondStake';
import { scoreFundamentals } from './fundamentalsJudge';
import {
  HOOK_TOURNAMENT_WEIGHTS,
  generateStakeHookCandidates,
  scoreSpecificStake,
} from './hookTournament';
import { buyerDetailUsed, lintOriginality, lineStance } from './originalityLint';
import {
  auditFailureFloor,
  auditFirstThreeSeconds,
  auditHookScene1Binding,
  type FloorVisualKind,
} from './failureFloor';
import { auditStanceDensity } from './stanceRepair';
import { rapidListVariantConfig } from './rapidListFormat';
import {
  auditVoiceAuthenticityProxy,
  buildVoiceDirection,
} from './voiceDirection';
import { auditScriptGate } from './scriptAuditGate';
import { approvalAudits } from './batch25Wiring';
import { panelNicheStakeRead } from './nicheGenerality';
import { scriptHashForLines } from './humanVoice';
import type { ReelScene } from '../types/studio';

import { CLEARANCE_CLAIM_SOURCE } from './proofCard';

// Batch 54 owner fix (batch53 hunt #7): PANEL_TARGET, dimensions,
// cells/fixtures, calibration anchors and the live-panel spec were
// runtime-mutable (the 8-9 target could be lowered in-process and
// fixture detail rewritten). All are deep-frozen; validate/summarise
// are null-safe, forged scores outside finite 0-10 read unmeasured
// (never averaged), and unsafe cell text/ids are flagged/withheld.
// The panel remains a dry proxy / live spec — judge untouched.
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
const unsafeText = (text: string): boolean =>
  INVISIBLE.test(text) || INJECTION.test(text) || GUARANTEE.test(text)
  || CLEARANCE.test(text) || sensitiveHit(text);

function deepFreeze<T>(v: T): T {
  if (v && typeof v === 'object') {
    for (const child of Object.values(v as Record<string, unknown>)) deepFreeze(child);
    Object.freeze(v);
  }
  return v;
}
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const validScore = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 10;
const safeCellId = (v: unknown): string =>
  typeof v === 'string' && /^[a-z0-9][a-z0-9-]{0,59}$/.test(v) ? v : 'withheld-cell';

export const PANEL_VERSION = 'average-panel-v1-2026-12-14';
/**
 * Dry scoring version (batch 16A): fixtures/panel version unchanged,
 * but the proxy now reads the five signals it was blind to in B15
 * (hook binding, stance density, voice-direction proxy, caption
 * gate with visual metadata, sourcing rung/licence states). Dry
 * numbers before/after this version are NOT comparable as reel
 * movement — recalibration only. See CALIBRATION_ANCHORS_B16.
 */
export const DRY_SCORING_VERSION = 'dry-proxy-v4-2026-12-14-batch26';
/** Batch-20 proxy v3, kept scored side-by-side for comparison. */
export const DRY_SCORING_VERSION_V3 = 'dry-proxy-v3-2026-12-14-batch20';
/** Previous scoring version, kept scored side-by-side for comparison. */
export const DRY_SCORING_VERSION_V2 = 'dry-proxy-v2-2026-12-14-batch16';
export const PANEL_TARGET = Object.freeze({ low: 8, high: 9 } as const);

export const DRY_PROXY_LABEL =
  'DRY PROXY — deterministic audit-based estimate over fixture scene sets. ' +
  'This is NOT a live critique score and NOT comparable as a judge verdict; ' +
  'only the live panel (LIVE_PANEL_SPEC) measures the 8-9/10 average target.';

export const LIVE_PANEL_LABEL =
  'LIVE PANEL — stranger-critique sub-scores from real runs of the fixed ' +
  'fixtures. Incomplete cells are reported incomplete, never scored zero ' +
  'and never replaced by the dry proxy.';

// ---------------------------------------------------------------------------
// Dimensions: same six the live critique reports.
// ---------------------------------------------------------------------------

export type PanelDimension =
  | 'hook'
  | 'voice'
  | 'originality'
  | 'sound'
  | 'soundOff'
  | 'night';

export const PANEL_DIMENSIONS: readonly PanelDimension[] = Object.freeze([
  'hook',
  'voice',
  'originality',
  'sound',
  'soundOff',
  'night',
] as const);

export interface PanelDimensionSpec {
  id: PanelDimension;
  label: string;
  /** Field name on the live critique (RawStrangerScores), for mapping. */
  liveField: string;
  /** What the dry proxy actually reads — and what it cannot see. */
  dryReads: string;
}

export const PANEL_DIMENSION_SPECS: Record<PanelDimension, PanelDimensionSpec> = deepFreeze({
  hook: {
    id: 'hook',
    label: 'Hook (2s)',
    liveField: 'hook2SecScore',
    dryReads:
      'First-second triple-stake channels, four-mistake diagnostic, specific-stake score, hook-stack issues, creator/premise-verified scene-1 share, batch-16 hook scene-1 binding audit, PLUS v3 stake-intake binding (B17-B19: non-binding detail penalised, binding earns no bonus) and first-3s motion check, PLUS v4 script-gate payoff verdict, first-frame hook-text read, and niche stake resolution. Cannot see the rendered frame one.',
  },
  voice: {
    id: 'voice',
    label: 'Voice authenticity',
    liveField: 'voiceAuthenticityScore',
    dryReads:
      'Declared voice mode (human take vs TTS, TTS capped), verdict-stance share min-capped by batch-15 stance-density audit (verdict ratio + two-signal strong share), buyer-detail use, line tightness, PLUS voiceDirection authenticity proxy as a TTS-only penalty (it audits the direction plan we generate and saturates 90-100, so it never earns a bonus; human takes are not scored by a TTS direction proxy), PLUS v4 script dry rubric disclosed at delta 0 (overlaps stance/hook reads; never a bonus). Cannot hear the take; STT drift is a live-only read.',
  },
  originality: {
    id: 'originality',
    label: 'Originality vs slop',
    liveField: 'originalityVsSlopScore',
    dryReads:
      'Originality lint discounted hard (B12: lint 8.2 but judge originality 4 with stock visuals), creator/proof/premise-verified share, stock share penalty, PLUS sourcing rung states (licence-unknown / placeholder / premise-partial shares penalised; every rung state disclosed per scene), PLUS v4 script-visual coherence visual-flagged share, figure provenance (untraced/weak figures), and approval-audit completeness + mode availability disclosed at delta 0 (components priced once; modes are production routes, not per-reel quality).',
  },
  sound: {
    id: 'sound',
    label: 'Sound & feeling',
    liveField: 'audioMatchScore',
    dryReads:
      'Fundamentals sound score (BGM/SFX flags + cue coverage), no-BGM cap, PLUS v3 sound-plan read: ducking unmeasured under a present bed penalised, BPM unmeasured and SFX plan-only disclosed, PLUS v4 audio-hook audit presence (no rendered mix in a fixture = unmeasured, fail-closed small). Cannot hear mix or LUFS.',
  },
  soundOff: {
    id: 'soundOff',
    label: 'Sound-off readability',
    liveField: 'soundOffReadabilityScore',
    dryReads:
      'Caption sharpness share, coverage, captionLint gate flags, reading-rate issues, title at frame one, PLUS v3 caption GRAMMAR gate (B14 auditCaptionGate per scene: alignment, sound-off completeness, wrap, chars/sec) and B18/B19 measured layout geometry vs safe zones (ass_layout, not pixels; passing earns no bonus), PLUS v4 caption-grammar selection confidence (default-fallback grammar penalised; explicit selection earns no bonus).',
  },
  night: {
    id: 'night',
    label: 'Night comfort',
    liveField: 'nightComfortScore',
    dryReads:
      'Declared bright-visual share only, plus v3 designed-card share disclosed (bright-surface risk, no luminance read). No frames exist dry, so glare/contrast are unmeasured; treat as a risk flag, not a score.',
  },
});

export type DimensionScores = Record<PanelDimension, number | null>;

// ---------------------------------------------------------------------------
// Fixture scene sets ("current typical" per cell).
// ---------------------------------------------------------------------------

export type PanelVisualKind =
  | 'creator'
  | 'stock'
  | 'premise_verified'
  | 'premise_partial'
  | 'proof_card'
  | 'text_card'
  | 'placeholder'
  | 'meme_unknown_licence';

export interface PanelSceneFixture {
  voiceoverLine: string;
  onScreenCaption: string;
  visualDescription: string;
  visualKind: PanelVisualKind;
  /** Declared bright frame (night-risk proxy input; not frame-measured). */
  brightVisual: boolean;
  soundCue: string;
  durationSec: number;
}

export type PanelVoiceMode = 'human_take' | 'tts';

export interface FixtureReel {
  hook: string;
  voiceMode: PanelVoiceMode;
  hasBgm: boolean;
  /** SFX planned in the script; rendered SFX is a live-only fact (B13). */
  sfxPlanned: boolean;
  scenes: PanelSceneFixture[];
  /**
   * Declared structural point count for figure provenance (the
   * production rapidList config equivalent). Sampled fixtures carry
   * it from the run record; authored fixtures leave it unset and the
   * collector parses an explicit count from the format string only,
   * disclosed — never inferred from scene count.
   */
  declaredPointCount?: number;
  /**
   * Why this fixture looks the way it does, citing the batch evidence
   * it mirrors. A fixture change is a panel-version change.
   */
  weaknessBasis: string[];
}

export interface PanelCell {
  id: string;
  label: string;
  topic: string;
  format: string;
  niche: string;
  /** TEST-SUPPLIED fixture detail — invented, never a real buyer. */
  buyerDetailFixture: string;
  buyerDetailProvenance: 'test-supplied fixture (invented for measurement; not a real buyer)';
  /** Per-dimension focus: what 8+ would have to look like in this cell. */
  expectedDimensions: Record<PanelDimension, string>;
  currentTypical: FixtureReel;
}

function s(
  voiceoverLine: string,
  onScreenCaption: string,
  visualDescription: string,
  visualKind: PanelVisualKind = 'stock',
  brightVisual = false,
  soundCue = '',
  durationSec = 3
): PanelSceneFixture {
  return {
    voiceoverLine,
    onScreenCaption,
    visualDescription,
    visualKind,
    brightVisual,
    soundCue,
    durationSec,
  };
}

function expected(
  overrides: Partial<Record<PanelDimension, string>>
): Record<PanelDimension, string> {
  return {
    hook: 'Frame one carries a specific stake in spoken line, on-screen text, and visual at once — not a generic numbered promise.',
    voice: 'Sounds like the buyer, not a template: verdicts in their words, detail used, no stock phrasing.',
    originality: 'Creator/proof/premise-verified material carries the point; stock, if any, is not the evidence.',
    sound: 'BGM present and ducked under voice, cues land on beats, no cold start.',
    soundOff: 'Muted viewer gets promise, points, and payoff from captions alone, inside reading rate.',
    night: 'No glare frames or harsh white cards at night brightness; captions stay readable.',
    ...overrides,
  };
}

const PROVENANCE =
  'test-supplied fixture (invented for measurement; not a real buyer)' as const;

/**
 * The fixed panel. "Current typical" fixtures deliberately mirror the
 * known weaknesses, they are not aspirational scripts:
 * - hook 3 across B9/B10/B11-B12: generic numbered hook, stake absent
 *   from frame one, premise footage weak (B11 relevance 0.6 presenter
 *   clip; B13 raised the partial floor to 0.65, so that clip would now
 *   reject to hook card).
 * - originality 2 (B9/B10) -> 4 (B11/B12) only with proof card +
 *   premise clip; creator material 0/6 in every live run.
 * - stance verdicts 3/5 live twice (B11/B12, B13 notes).
 * - sound 7 (B9/B10) -> 6 (B11/B12) because BGM sourcing failed
 *   (B13 diagnosis); SFX plan-only.
 * - sound-off 8 and night 9 are the strong dimensions live.
 * Non-finance cells have NO live evidence yet — that is the point of
 * the panel. Their fixtures extrapolate the same failure shape
 * (stock visuals, no creator material, detail not in the hook) and
 * are labelled extrapolation, not measurement.
 */
export const AVERAGE_PANEL_CELLS: readonly PanelCell[] = deepFreeze([
  {
    id: 'finance-verdict',
    label: 'Finance verdict',
    topic: 'Idle savings losing to inflation',
    format: 'verdict_5 rapid list (tight_words)',
    niche: 'personal finance',
    buyerDetailFixture:
      'TEST-SUPPLIED: kept 40,000 rupees in a savings account for a year and earned 1,600 rupees interest while prices rose faster.',
    buyerDetailProvenance: PROVENANCE,
    expectedDimensions: expected({
      hook: 'The 40,000 / 1,600 stake is in frame one (spoken, text, visual), not discovered at scene 3.',
      originality: 'Proof card with the buyer figures plus creator or vision-verified premise footage; presenter stock does not count.',
    }),
    currentTypical: {
      hook: '5 reasons your cash is dying',
      voiceMode: 'human_take',
      hasBgm: false,
      sfxPlanned: true,
      weaknessBasis: [
        'Mirrors B11/B12 live run: same generic numbered hook shape, hook 3.',
        'Scene 1 premise_partial presenter clip (B11 relevance 0.6; would reject under the B13 0.65 partial floor).',
        'Creator material 0/6, proof card 1/6, stance below the 80% floor — as live (3/5 verdicts).',
        'hasBgm false: B13 diagnosed B11-live sound 6 as no-BGM (sourcing failed).',
      ],
      scenes: [
        s('Five reasons your cash is dying', '5 reasons your cash is dying', 'presenter in a studio pointing at an inflation chart slide', 'premise_partial', false, '', 2.4),
        s('Your savings account feels safe but it is not', 'safe is not the same as growing', 'stock footage of a piggy bank on a desk', 'stock', false, 'soft whoosh on the cut', 3),
        s('I kept forty thousand rupees parked for a year', '₹40,000 parked for a year', 'proof card showing 40,000 kept and 1,600 earned', 'proof_card', false, 'paper tap', 3.2),
        s('It earned sixteen hundred while prices climbed faster', 'earned ₹1,600, prices climbed faster', 'stock grocery aisle with rising price tags', 'stock', true, '', 3),
        s('Inflation is a tax nobody votes for', 'inflation taxes you quietly', 'text card with the verdict line', 'text_card', false, 'low thud', 2.8),
        s('Move idle cash or watch it shrink', 'idle cash shrinks — move it', 'stock phone banking app close-up, hand scrolling', 'stock', false, '', 2.6),
      ],
    },
  },
  {
    id: 'fitness-list',
    label: 'Fitness list',
    topic: 'Squat form mistakes for beginners',
    format: 'mistake list, 5 points',
    niche: 'fitness coaching',
    buyerDetailFixture:
      'TEST-SUPPLIED: coach filmed 30 beginner squats in one week and 22 had knees caving in before depth.',
    buyerDetailProvenance: PROVENANCE,
    expectedDimensions: expected({
      hook: 'A real beginner squat failing on camera in frame one, with the 22-of-30 stake in text.',
      originality: 'Creator form footage is the evidence; stock gym b-roll cannot show the buyer\u2019s cue working.',
    }),
    currentTypical: {
      hook: '3 squat mistakes killing your progress',
      voiceMode: 'human_take',
      hasBgm: true,
      sfxPlanned: true,
      weaknessBasis: [
        'Extrapolation (no live fitness run): generic numbered hook, stock gym visuals, creator form footage absent — the 0/6 creator pattern.',
        'Captions partly noun labels, the batch-4 caption failure shape.',
      ],
      scenes: [
        s('Three squat mistakes killing your progress', '3 squat mistakes', 'stock gym wide shot, people training in background', 'stock', true, 'gym ambience swell', 2.4),
        s('Your knees cave in before you reach depth', 'knees cave first', 'stock barbell squat side view', 'stock', false, '', 3),
        s('I filmed thirty beginners and twenty two did this', '22 of 30 beginners did this', 'stock coach watching a client squat', 'stock', false, 'whistle chirp', 3.2),
        s('Heels lift and the weight shifts forward', 'heels · balance · depth', 'stock close-up of lifting shoes', 'stock', false, '', 2.8),
        s('Brace first, then sit between your heels', 'brace, then sit back', 'text card with the cue', 'text_card', false, 'soft whoosh on the cut', 3),
        s('Film one set and check your knees', 'film one set, check knees', 'stock phone on a tripod in a gym', 'stock', true, '', 2.6),
      ],
    },
  },
  {
    id: 'food',
    label: 'Food',
    topic: 'Why home dosa batter fails in winter',
    format: 'single-tip explainer list',
    niche: 'home cooking',
    buyerDetailFixture:
      'TEST-SUPPLIED: batter sat 14 hours in a cold kitchen and barely rose; the same batter doubled in 7 hours near the stove.',
    buyerDetailProvenance: PROVENANCE,
    expectedDimensions: expected({
      hook: 'Flat batter vs doubled batter side by side in frame one, hours named.',
      originality: 'Creator kitchen, hands, and their own batter bowl; stock overhead shots are decoration, not proof.',
      sound: 'Real kitchen sounds (sizzle, ladle) under voice, not only a music bed.',
    }),
    currentTypical: {
      hook: 'Why your dosa batter never rises',
      voiceMode: 'tts',
      hasBgm: true,
      sfxPlanned: true,
      weaknessBasis: [
        'Extrapolation: TTS voice, stock kitchen overheads, no creator hands/bowl — originality ceiling shape.',
        'Buyer detail present mid-script only, absent from the hook.',
      ],
      scenes: [
        s('Why your dosa batter never rises', 'why batter never rises', 'stock overhead of batter bowl on a counter', 'stock', true, '', 2.4),
        s('Cold kitchens slow fermentation to a crawl', 'cold kitchen, slow batter', 'stock winter kitchen window with steam', 'stock', true, 'soft whoosh on the cut', 3),
        s('Mine sat fourteen hours and barely moved', '14 hours, barely rose', 'stock clock on a kitchen wall', 'stock', false, 'clock tick', 3.2),
        s('Near the stove it doubled in seven hours', 'near stove: doubled in 7 hours', 'stock pot steaming on a stove', 'stock', true, '', 3),
        s('Warmth is an ingredient, not a detail', 'warmth is an ingredient', 'text card with the verdict line', 'text_card', false, '', 2.8),
        s('Move the bowl before you blame the rice', 'move the bowl first', 'stock hands carrying a bowl', 'stock', false, 'bowl set down', 2.6),
      ],
    },
  },
  {
    id: 'tech-demo',
    label: 'Tech demo',
    topic: 'Spreadsheet cleanup feature demo',
    format: 'screen demo, problem -> fix',
    niche: 'saas / productivity tools',
    buyerDetailFixture:
      'TEST-SUPPLIED: a 4,000-row sheet with duplicate emails took 2 hours to clean by hand and 40 seconds with the feature.',
    buyerDetailProvenance: PROVENANCE,
    expectedDimensions: expected({
      hook: 'The messy 4,000-row sheet on screen in frame one, timer visible.',
      originality: 'Real screen capture of the buyer\u2019s product doing the work; stock laptops prove nothing.',
    }),
    currentTypical: {
      hook: 'Clean your spreadsheet in seconds',
      voiceMode: 'tts',
      hasBgm: true,
      sfxPlanned: false,
      weaknessBasis: [
        'Extrapolation: no screen proof supplied (placeholder/text), stock laptop visuals — the creator-material 0/6 pattern in demo form.',
        'Feature-list hook with no named cost in frame one.',
      ],
      scenes: [
        s('Clean your spreadsheet in seconds', 'clean sheets in seconds', 'stock laptop on a desk with a spreadsheet open', 'stock', true, '', 2.4),
        s('Duplicate emails break every campaign you send', 'duplicates break campaigns', 'stock office worker rubbing forehead', 'stock', false, '', 3),
        s('Four thousand rows took two hours by hand', '4,000 rows, 2 hours by hand', 'placeholder card asking for screen recording', 'placeholder', false, '', 3.2),
        s('The dedupe pass finished in forty seconds', '40 seconds with dedupe', 'text card with the result line', 'text_card', false, 'soft whoosh on the cut', 3),
        s('Manual cleanup is rent you pay every week', 'manual cleanup is weekly rent', 'stock calendar pages flipping', 'stock', true, '', 2.8),
        s('Try it on your messiest sheet first', 'try your messiest sheet', 'stock hand clicking a mouse', 'stock', false, '', 2.6),
      ],
    },
  },
  {
    id: 'education',
    label: 'Education',
    topic: 'Compound interest explained with one example',
    format: 'concept explainer, worked example',
    niche: 'education / exam prep',
    buyerDetailFixture:
      'TEST-SUPPLIED: students guessed 10 years of doubling money takes 10 years; the worked example shows about 7 years at 10 percent.',
    buyerDetailProvenance: PROVENANCE,
    expectedDimensions: expected({
      hook: 'The wrong guess named in frame one ("you think 10 years — it is 7").',
      soundOff: 'The worked numbers readable muted, one step per caption, inside reading rate.',
    }),
    currentTypical: {
      hook: 'Compound interest, explained simply',
      voiceMode: 'human_take',
      hasBgm: true,
      sfxPlanned: false,
      weaknessBasis: [
        'Extrapolation: topic-not-verdict hook, presenter/slide stock, long captions — sound-off risk shape.',
        'Stance mostly neutral summary, the originality-lint neutral_summary pattern.',
      ],
      scenes: [
        s('Compound interest, explained simply today', 'compound interest explained', 'stock presenter in front of a whiteboard', 'stock', true, '', 2.6),
        s('Interest earns interest, and that changes everything over time', 'interest earns interest and changes everything over time', 'stock calculator and notebook on a desk', 'stock', false, '', 3.4),
        s('Most students guess doubling takes ten years', 'students guess 10 years', 'stock classroom students raising hands', 'stock', true, 'soft whoosh on the cut', 3),
        s('At ten percent it takes about seven years', 'at 10% it takes ~7 years', 'text card with the worked example', 'text_card', false, '', 3.2),
        s('Starting early matters more than starting big', 'early beats big', 'stock seedling growing time-lapse', 'stock', true, '', 2.8),
        s('Save this for your next revision session', 'save for revision', 'stock student highlighting notes', 'stock', false, '', 2.6),
      ],
    },
  },
  {
    id: 'comedy',
    label: 'Comedy',
    topic: 'Group chat planning a trip that never happens',
    format: 'relatable sketch, callback ending',
    niche: 'comedy / relatable',
    buyerDetailFixture:
      'TEST-SUPPLIED: the group chat has 214 unread messages about a Goa trip planned since 2023; nobody has booked anything.',
    buyerDetailProvenance: PROVENANCE,
    expectedDimensions: expected({
      hook: 'The 214-unread-messages screenshot (creator-supplied, names hidden) in frame one.',
      voice: 'Creator timing and delivery carry the joke; TTS flattens punchlines.',
      originality: 'Creator face/reaction and their real chat; meme templates are licence-unknown and generic.',
    }),
    currentTypical: {
      hook: 'POV: the group trip chat',
      voiceMode: 'tts',
      hasBgm: true,
      sfxPlanned: true,
      weaknessBasis: [
        'Extrapolation: TTS timing, meme-template visuals (licence unknown), no creator face — expected weakest cell.',
        'Specific stake (214 messages, since 2023) buried mid-script, absent from frame one.',
      ],
      scenes: [
        s('POV, the group trip chat opens again', 'the trip chat again', 'meme template of a phone buzzing on a table', 'meme_unknown_licence', false, 'phone buzz', 2.2),
        s('Someone says Goa, everyone says lets go', 'someone says Goa', 'stock friends laughing at a cafe table', 'stock', true, '', 2.8),
        s('Two hundred fourteen unread messages since twenty twenty three', '214 unread, since 2023', 'stock phone chat screen close-up', 'stock', false, 'notification pops', 3.2),
        s('Nobody has booked a single ticket yet', 'zero tickets booked', 'meme template of an empty calendar', 'meme_unknown_licence', false, '', 2.8),
        s('The trip is a chat, not a plan', 'the trip is just a chat', 'text card with the punchline', 'text_card', false, 'record scratch', 2.6),
        s('Send this to your group chat planner', 'send to your planner', 'stock group of friends pointing at camera', 'stock', true, '', 2.6),
      ],
    },
  },
  {
    id: 'business',
    label: 'Business',
    topic: 'Why discounting destroys a small cafe margin',
    format: 'verdict list for owners',
    niche: 'small business / cafe owners',
    buyerDetailFixture:
      'TEST-SUPPLIED: a 20 percent discount week lifted orders 9 percent but cut weekly profit from 18,000 to 11,500 rupees.',
    buyerDetailProvenance: PROVENANCE,
    expectedDimensions: expected({
      hook: 'Profit 18,000 -> 11,500 in frame one, owner\u2019s own till/receipt visual.',
      originality: 'Buyer\u2019s cafe, till, and receipt proof; stock cafe interiors are interchangeable.',
    }),
    currentTypical: {
      hook: 'Discounts are killing your cafe',
      voiceMode: 'tts',
      hasBgm: true,
      sfxPlanned: false,
      weaknessBasis: [
        'Extrapolation: verdict hook but no stake figure in frame one, stock cafe visuals, TTS voice.',
        'Proof figures exist in the fixture detail but no proof card renders them.',
      ],
      scenes: [
        s('Discounts are killing your cafe slowly', 'discounts kill cafes', 'stock cafe interior with empty tables', 'stock', true, '', 2.4),
        s('A discount week feels busy and looks successful', 'busy is not profitable', 'stock barista pouring latte art', 'stock', true, 'cafe ambience', 3),
        s('Orders rose nine percent that week', 'orders up 9%', 'stock queue at a cafe counter', 'stock', false, '', 2.8),
        s('Profit fell from eighteen thousand to eleven five', 'profit ₹18,000 → ₹11,500', 'stock calculator beside a receipt', 'stock', false, '', 3.2),
        s('You bought revenue and sold margin', 'bought revenue, sold margin', 'text card with the verdict line', 'text_card', false, 'soft whoosh on the cut', 2.8),
        s('Raise value before you cut price again', 'raise value, not discounts', 'stock cafe owner flipping open sign', 'stock', true, '', 2.6),
      ],
    },
  },
  {
    id: 'travel',
    label: 'Travel',
    topic: 'Two days in Kasol on a small budget',
    format: 'itinerary list with costs',
    niche: 'travel / budget trips',
    buyerDetailFixture:
      'TEST-SUPPLIED: two days cost 3,400 rupees total including a 600-rupee dorm bed; the riverside cafe meal was 220 rupees.',
    buyerDetailProvenance: PROVENANCE,
    expectedDimensions: expected({
      hook: 'Total cost 3,400 for two days in frame one over creator footage of the place.',
      night: 'Bright sky/drone frames graded down for night viewing; captions backed, not white-on-sky.',
    }),
    currentTypical: {
      hook: 'Kasol in two days, full guide',
      voiceMode: 'tts',
      hasBgm: true,
      sfxPlanned: true,
      weaknessBasis: [
        'Extrapolation: stock drone/landscape visuals, noun-label captions, bright frames — night/sound-off risk shape.',
        'Cost stake buried mid-script; hook is a guide promise with no figure.',
      ],
      scenes: [
        s('Kasol in two days, the full guide', 'Kasol · 2 days · guide', 'stock drone shot over a mountain river town', 'stock', true, 'wind swell', 2.4),
        s('Stay near the river and walk everywhere', 'river · dorm · cafes', 'stock riverside path with pine trees', 'stock', true, '', 3),
        s('My dorm bed cost six hundred rupees a night', 'dorm bed ₹600/night', 'stock hostel bunk beds', 'stock', false, 'soft whoosh on the cut', 3),
        s('The riverside meal was two hundred twenty rupees', 'riverside meal ₹220', 'stock thali on a wooden table', 'stock', true, '', 3),
        s('Two days totalled thirty four hundred rupees', '2 days = ₹3,400 total', 'text card with the cost total', 'text_card', false, 'paper tap', 3),
        s('Save this before your mountain trip', 'save for your trip', 'stock traveller with backpack at a viewpoint', 'stock', true, '', 2.6),
      ],
    },
  },
]);

/** Completeness check: every cell must carry every panel field. */
export function validatePanelCells(
  cells: readonly PanelCell[] = AVERAGE_PANEL_CELLS
): string[] {
  const issues: string[] = [];
  // Batch 54: forged/partial cells report problems, never throw,
  // and unsafe text is flagged without being echoed.
  if (!Array.isArray(cells)) return ['panel cells must be an array of 8 cells'];
  if (cells.length !== 8) issues.push(`panel must have 8 cells, has ${cells.length}`);
  const seen = new Set<string>();
  const text = (v: unknown): string => (typeof v === 'string' ? v : '');
  for (const rawCell of cells) {
    const cell = (isRec(rawCell) ? rawCell : {}) as Partial<PanelCell>;
    const id = safeCellId(cell.id);
    if (id === 'withheld-cell') issues.push('cell id missing/corrupt/unsafe — withheld');
    if (seen.has(id)) issues.push(`duplicate cell id ${id}`);
    seen.add(id);
    for (const field of ['topic', 'format', 'niche', 'buyerDetailFixture'] as const) {
      if (!text(cell[field]).trim()) issues.push(`${id}: missing ${field}`);
      else if (unsafeText(text(cell[field]))) {
        issues.push(`${id}: ${field} carries sensitive/guarantee/injection/clearance/invisible text — withheld`);
      }
    }
    if (!text(cell.buyerDetailFixture).includes('TEST-SUPPLIED')) {
      issues.push(`${id}: buyer detail fixture is not labelled TEST-SUPPLIED`);
    }
    if (cell.buyerDetailProvenance !== PROVENANCE) {
      issues.push(`${id}: buyer detail provenance label missing`);
    }
    const expectedDims: Record<string, unknown> = isRec(cell.expectedDimensions) ? cell.expectedDimensions : {};
    for (const dim of PANEL_DIMENSIONS) {
      if (!text(expectedDims[dim]).trim()) {
        issues.push(`${id}: missing expected dimension ${dim}`);
      }
    }
    const fixture = (isRec(cell.currentTypical) ? cell.currentTypical : {}) as Partial<FixtureReel>;
    if (!text(fixture.hook).trim()) issues.push(`${id}: fixture hook missing`);
    else if (unsafeText(text(fixture.hook))) {
      issues.push(`${id}: fixture hook carries sensitive/guarantee/injection/clearance/invisible text — withheld`);
    }
    const scenes = Array.isArray(fixture.scenes) ? fixture.scenes : [];
    if (scenes.length < 4) {
      issues.push(`${id}: fixture has ${scenes.length} scenes (<4)`);
    }
    if (!Array.isArray(fixture.weaknessBasis) || fixture.weaknessBasis.length === 0) {
      issues.push(`${id}: fixture weakness basis not cited`);
    }
    scenes.forEach((rawScene, i) => {
      const scene = (isRec(rawScene) ? rawScene : {}) as Partial<PanelSceneFixture>;
      if (!text(scene.voiceoverLine).trim() || !text(scene.onScreenCaption).trim()) {
        issues.push(`${id} scene ${i + 1}: empty voiceover or caption`);
      } else if (unsafeText(text(scene.voiceoverLine)) || unsafeText(text(scene.onScreenCaption))) {
        issues.push(`${id} scene ${i + 1}: voiceover/caption carries sensitive/guarantee/injection/clearance/invisible text — withheld`);
      }
    });
  }
  return issues;
}

// ---------------------------------------------------------------------------
// Per-cell voice fixture binding (20 Dec panel fix).
//
// The 20 Dec fitness cell heard the finance human take under a squat
// script: one fixture take served every cell and nothing bound audio
// to script. Each cell's fixture script now carries its script hash
// (normalized voiceover lines), and a take assignment is valid only
// when the take's declared bound hash equals that cell's hash. The
// same takeId across two cells is valid ONLY when their script
// hashes match. A human_take cell with no matching take must run
// the disclosed TTS fixture path or block with a clear reason --
// a human voice is never fabricated from another cell's audio.
// ---------------------------------------------------------------------------

export interface PanelCellVoiceFixture {
  cellId: string;
  voiceMode: PanelVoiceMode;
  /** Hash of the cell fixture's normalized voiceover lines. */
  scriptHash: string;
  lineCount: number;
}

export function panelCellVoiceFixture(cell: PanelCell): PanelCellVoiceFixture {
  const lines = (cell?.currentTypical?.scenes ?? []).map((sc) => sc.voiceoverLine);
  return {
    cellId: cell?.id ?? 'withheld-cell',
    voiceMode: cell?.currentTypical?.voiceMode === 'tts' ? 'tts' : 'human_take',
    scriptHash: scriptHashForLines(lines),
    lineCount: lines.length,
  };
}

export interface PanelVoiceAssignment {
  /** 'tts' = disclosed synthetic fixture path for this cell. */
  voiceMode: PanelVoiceMode;
  /** Identity of the human take file/record assigned to the cell. */
  takeId?: string;
  /** Script hash the take declares it was recorded to. */
  boundScriptHash?: string;
}

/**
 * Validate per-cell voice assignments against fixture script
 * hashes. Returns disclosed problems; empty = every cell's audio
 * is bound to its own script (human take matched, or TTS fixture).
 */
export function panelVoiceFixtureProblems(
  assignments: Readonly<Record<string, PanelVoiceAssignment>>,
  cells: readonly PanelCell[] = AVERAGE_PANEL_CELLS
): string[] {
  const problems: string[] = [];
  const takeOwner = new Map<string, { cellId: string; scriptHash: string }>();
  for (const cell of cells) {
    const fixture = panelCellVoiceFixture(cell);
    const a = assignments?.[cell.id];
    if (!a) {
      problems.push(
        `${cell.id}: no voice assignment -- cell blocks until a take bound to ${fixture.scriptHash} ` +
          'is supplied or the disclosed TTS fixture path is chosen.'
      );
      continue;
    }
    if (a.voiceMode === 'tts') continue; // disclosed synthetic, bound by construction
    if (a.voiceMode !== 'human_take') {
      problems.push(`${cell.id}: voice assignment mode corrupt -- cell blocks fail-closed.`);
      continue;
    }
    if (!a.takeId || !a.boundScriptHash) {
      problems.push(
        `${cell.id}: human_take assignment declares no takeId/script hash -- unbound audio blocks ` +
          'fail-closed; supply a take recorded to this cell script or use the disclosed TTS fixture path.'
      );
      continue;
    }
    if (a.boundScriptHash !== fixture.scriptHash) {
      problems.push(
        `${cell.id}: take ${a.takeId} is bound to ${a.boundScriptHash} but this cell script hashes to ` +
          `${fixture.scriptHash} -- mismatched take blocks this cell; use a take recorded to this ` +
          'script or the disclosed TTS fixture path. Do not reuse another cell take.'
      );
    }
    const prior = takeOwner.get(a.takeId);
    if (prior && prior.scriptHash !== fixture.scriptHash) {
      problems.push(
        `${cell.id}: take ${a.takeId} is already assigned to ${prior.cellId} under a different script ` +
          `hash (${prior.scriptHash} vs ${fixture.scriptHash}) -- one take must not serve two cells ` +
          'unless their script hashes match.'
      );
    } else if (!prior) {
      takeOwner.set(a.takeId, { cellId: cell.id, scriptHash: fixture.scriptHash });
    }
  }
  return problems;
}

// ---------------------------------------------------------------------------
// Dry scoring: collect audit inputs, then a disclosed proxy formula.
// ---------------------------------------------------------------------------

export interface DryAuditInputs {
  firstSecondChannelsPassed: number; // 0..3
  firstSecondFailing: string[];
  fourMistakePassed: number; // 0..4
  hookStackIssueCount: number;
  /** scoreSpecificStake / its max weight, 0..1. */
  hookStakeNorm: number;
  originalityLintScore: number; // 0..10, text lint only
  stanceVerdictShare: number; // 0..1
  buyerDetailUsed: boolean;
  captionSharpShare: number; // 0..1
  captionCoverage: number; // 0..1
  captionFlagCount: number;
  captionReadabilityIssueCount: number;
  titleAtZero: boolean;
  /** Fundamentals sound score, null when unmeasured (no flags/cues). */
  fundamentalsSound: number | null;
  fundamentalsCaptions: number | null;
  hasBgm: boolean;
  sfxPlanned: boolean;
  voiceMode: PanelVoiceMode;
  avgWordsPerLine: number;
  creatorShare: number;
  proofCardShare: number;
  premiseVerifiedShare: number;
  stockShare: number;
  brightShare: number;
  sceneCount: number;
  /** Collected for evidence; not mapped into a dimension (no honest map). */
  openLoopIssueCount: number;
  /* Batch 16A wired signals (were panel-blind in B15). */
  /** B15 hook scene-1 binding audit: all three channels bound. */
  hookBindingBound: boolean;
  /** Bound channels 0..3 (spoken/caption/visual). */
  hookBindingChannelsBound: number;
  hookBindingUnbound: string[];
  /** Fallback kind when unbound ('hook_card' | 'needs_buyer_stake' | 'none_needed'). */
  hookBindingFallback: string;
  /** B15 stance-density verdict ratio over points (excl. hook scene). */
  stanceDensityVerdictRatio: number;
  /** Two-signal strong verdict share over points. */
  stanceDensityStrongRatio: number;
  stanceDensityFloorMet: boolean;
  stanceDensityDisclosure: string;
  /**
   * voiceDirection authenticity proxy 0..100, TTS cells only.
   * Null for human takes (a TTS direction proxy must not score a
   * person) — null earns neither bonus nor penalty.
   */
  voiceProxyScore: number | null;
  voiceProxyIssueCount: number;
  voiceProxyDisclosure: string;
  /** Caption gate blocking-code count (object-label etc.). */
  captionGateBlockingCount: number;
  captionGateFlagCodes: string[];
  /** Per-scene sourcing rung + licence state, disclosed verbatim. */
  sourcingRungStates: string[];
  /** Meme/premise licence-unknown share (stock fixture licence is
   *  unrecorded and disclosed as such, penalised via stockShare). */
  sourcingLicenceUnknownShare: number;
  sourcingPlaceholderShare: number;
  sourcingPremisePartialShare: number;
  /* Batch 20 proxy-v3 signals (B14-B19 machinery). Optional only so
   * hand-built test inputs still typecheck: ABSENT means UNMEASURED
   * and scoring fails closed (unmeasured penalty, disclosed), the
   * B17 floor rule. collectDryAuditInputs always populates them. */
  /** B14 caption grammar gate (auditCaptionGate per scene). */
  captionGrammarType?: string;
  captionGrammarBlockingShare?: number; // scenes with >=1 blocking reason
  captionGrammarWarningShare?: number;
  captionGrammarAlignmentMean?: number;
  captionGrammarBlockingReasons?: string[];
  /** B17-B19 stake intake (assessStakeIntake on the fixture detail,
   *  TEST-SUPPLIED label stripped — the label is panel bookkeeping,
   *  not buyer text) + B16 stake-hook generator cross-check. */
  intakeStatus?: string;
  intakeBindingReady?: boolean;
  intakeMissingSlots?: string[];
  intakeSendable?: boolean;
  stakeHookGeneratorBinding?: string;
  /** B14 first-3-seconds audit with B18/B19 measured geometry. */
  firstThreeProxyScore?: number;
  firstThreeFailingChecks?: string[];
  firstThreeMotionPass?: boolean;
  /** B18 measureRenderGeometry (ass_layout, not pixels) + B19 zones. */
  geometrySource?: string;
  geometryCoverSafe?: boolean;
  geometryCaptionZoneViolationCount?: number;
  /** B14/B17/B18 failure floor (honest unknowns: LUFS/duck absent). */
  floorFailingGuarantees?: string[];
  floorCatastrophicGuarantees?: string[];
  floorNote?: string;
  /** Sound-plan audit: ducking/BPM are unmeasured in fixtures. */
  soundPlanPass?: boolean;
  soundPlanIssueCount?: number;
  soundCueShare?: number;
  soundDuckMeasured?: boolean;
  soundBpmMeasured?: boolean;
  /** Originality lint flags + stock licence-record honesty. */
  originalityFlagCodes?: string[];
  /** Stock share whose licence is NOT recorded in the fixture. */
  stockLicenceUnrecordedShare?: number;
  /** Designed-card share (text/proof/placeholder): bright-surface
   *  risk disclosed for night, not scored (no luminance read). */
  designedCardShare?: number;
  /** B18/B19 quota honesty: dry panel spends 0 calls; live estimate
   *  and lane needs disclosed. Quota is not a quality dimension. */
  quotaDryCallsSpent?: number;
  quotaLiveCallsEstimate?: number;
  quotaLanesNeeded?: string[];
  quotaDisclosure?: string;
  /* Batch 22B problem-hunt reads (penalty-or-disclosed-zero). */
  /** Grammar selection provenance; default_fallback is disclosed. */
  captionGrammarSelection?: string;
  /** Rapid-stack geometry for list-shaped cells; null = not list-shaped. */
  rapidGeometryVerdict?: 'pass' | 'fail' | null;
  rapidGeometryDisclosure?: string;
  rapidVisibleRowCap?: number | null;
  rapidGlyphStressOverflowCount?: number;
  /** Night luminance: fixtures carry no frame samples = unmeasured. */
  nightLuminanceMeasured?: boolean;
  nightLuminanceDisclosure?: string;
  /** Planned-ducking stack read; fixtures record no gains = unmeasured. */
  soundDuckingDisclosure?: string;
  /* Batch 26 proxy-v4 signals (B21-B25 machinery). Optional only so
   * hand-built test inputs still typecheck: ABSENT means UNMEASURED
   * and scoring fails closed (disclosed penalty), never a pass.
   * collectDryAuditInputs always populates them. */
  /** B23/B25 script audit gate, recomputed over fixture scenes. */
  scriptGateAgencyPassed?: boolean;
  scriptPayoffVerdict?: string; // 'paid' | 'partial' | 'unpaid'
  /** Coherence flagged shares by cause; only visual is priced in v4
   *  (caption-gate flags already priced via grammar gate, invented
   *  figures via figure provenance — B20-4 priced once). */
  scriptCoherenceVisualFlaggedShare?: number;
  scriptCoherenceCaptionFlaggedShare?: number;
  scriptCoherenceFigureFlaggedShare?: number;
  /** Dry craft rubric total /10 — disclosed, never scored/bonus. */
  scriptRubricTotal?: number;
  scriptGateBlockedCount?: number;
  scriptGateDisclosure?: string;
  /** B24c/B25 figure provenance over hook/spoken/caption lines. */
  figureVerdict?: string; // 'pass' | 'warn' | 'block'
  figureUntracedCount?: number;
  figureWeakCount?: number;
  figureTracedCount?: number;
  figureStructuralCount?: number;
  figureProblems?: string[];
  /** Structural point count declared (fixture/run/format), null = none. */
  figurePointCountDeclared?: number | null;
  figurePointCountSource?: string;
  /** B22 caption-grammar selection confidence. */
  captionGrammarConfidence?: 'explicit' | 'default_fallback';
  /** B24a/B25 approval audits presence (fixture evidence only). */
  audioHookVerdict?: string; // pass | warn | fail | unmeasured
  firstFrameVerdict?: string;
  firstFrameHookTextStatus?: string;
  /** Approval reads measured / total (script gate, figures, audio,
   *  first-frame hook text, caption grammar). Completeness itself
   *  is disclosed at delta 0: components are priced once each. */
  approvalMeasuredCount?: number;
  approvalTotalCount?: number;
  approvalAuditDisclosure?: string;
  /** B21/B22 modes: fixture carries no mode entry (authored) or no
   *  mode-origin field (sampled run record). Availability is a
   *  production route, not per-reel quality: disclosed delta 0. */
  modeEntryPresent?: boolean;
  modeAvailabilityDisclosure?: string;
  /** B14 niche stake read over the fixture detail. */
  nicheResolvedId?: string | null;
  nicheStakeHasStake?: boolean | null;
  nicheStakeMissing?: string[];
  nicheStakeDisclosure?: string;
}

function toReelScenes(fixture: FixtureReel): ReelScene[] {
  return fixture.scenes.map((scene, i) => ({
    sceneNumber: i + 1,
    durationSec: scene.durationSec,
    visualSourceType:
      scene.visualKind === 'creator'
        ? 'creator_original'
        : scene.visualKind === 'proof_card'
          ? 'proof_card'
          : scene.visualKind === 'text_card' || scene.visualKind === 'placeholder'
            ? 'text_card'
            : scene.visualKind === 'meme_unknown_licence'
              ? 'third_party_reference'
              : 'licensed_stock',
    visualDescription: scene.visualDescription,
    onScreenCaption: scene.onScreenCaption,
    voiceoverLine: scene.voiceoverLine,
    soundCue: scene.soundCue,
    safeZoneNote: '',
    fallbackRung:
      scene.visualKind === 'creator'
        ? 'creator'
        : scene.visualKind === 'proof_card'
          ? 'proof_card'
          : scene.visualKind === 'premise_verified' ||
              scene.visualKind === 'premise_partial'
            ? 'premise_youtube'
            : scene.visualKind === 'text_card' || scene.visualKind === 'placeholder'
              ? 'text_card'
              : 'candidate',
  })) as ReelScene[];
}

// Batch 67 owner fix (batch66 hunt #4): collect/score/format threw
// on null/empty/forged input. All three now fail closed unmeasured
// (no throw, no echoed forged text, no invented score). The dry
// proxy formula and fixtures are unchanged — canonical panel
// numbers do not move.
const dryNum = (v: unknown, lo: number, hi: number): boolean =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
// Owner boilerplate legitimately says "guarantee" (failure-floor
// guarantee names); audit-input strings are screened for sensitive/
// injection/invisible text, not for that vocabulary.
const dryUnsafe = (t: string): boolean =>
  INVISIBLE.test(t) || INJECTION.test(t) || sensitiveHit(t);
const dryStrList = (v: unknown): boolean =>
  Array.isArray(v) && v.length <= 200
  && v.every((x) => typeof x === 'string' && x.length <= 2000 && !dryUnsafe(x));
function dryAuditInputsValid(input: unknown): input is DryAuditInputs {
  if (!isRec(input)) return false;
  const i = input as Record<string, unknown>;
  const nums: Array<[string, number, number]> = [
    ['firstSecondChannelsPassed', 0, 3], ['fourMistakePassed', 0, 4],
    ['hookStackIssueCount', 0, 1000], ['hookStakeNorm', 0, 1],
    ['originalityLintScore', 0, 10], ['stanceVerdictShare', 0, 1],
    ['captionSharpShare', 0, 1], ['captionCoverage', 0, 1],
    ['captionFlagCount', 0, 1000], ['captionReadabilityIssueCount', 0, 1000],
    ['avgWordsPerLine', 0, 1000], ['creatorShare', 0, 1],
    ['proofCardShare', 0, 1], ['premiseVerifiedShare', 0, 1],
    ['stockShare', 0, 1], ['brightShare', 0, 1], ['sceneCount', 1, 1000],
    ['openLoopIssueCount', 0, 1000], ['hookBindingChannelsBound', 0, 3],
    ['stanceDensityVerdictRatio', 0, 1], ['stanceDensityStrongRatio', 0, 1],
    ['voiceProxyIssueCount', 0, 1000], ['captionGateBlockingCount', 0, 1000],
    ['sourcingLicenceUnknownShare', 0, 1], ['sourcingPlaceholderShare', 0, 1],
    ['sourcingPremisePartialShare', 0, 1],
  ];
  if (!nums.every(([k, lo, hi]) => dryNum(i[k], lo, hi))) return false;
  const bools = ['buyerDetailUsed', 'titleAtZero', 'hasBgm', 'sfxPlanned',
    'hookBindingBound', 'stanceDensityFloorMet'];
  if (!bools.every((k) => typeof i[k] === 'boolean')) return false;
  if (i.voiceMode !== 'human_take' && i.voiceMode !== 'tts') return false;
  for (const k of ['fundamentalsSound', 'fundamentalsCaptions', 'voiceProxyScore']) {
    if (i[k] !== null && !dryNum(i[k], 0, k === 'voiceProxyScore' ? 100 : 10)) return false;
  }
  for (const k of ['firstSecondFailing', 'hookBindingUnbound',
    'captionGateFlagCodes', 'sourcingRungStates']) {
    if (!dryStrList(i[k])) return false;
  }
  for (const k of ['hookBindingFallback', 'stanceDensityDisclosure',
    'voiceProxyDisclosure']) {
    if (typeof i[k] !== 'string' || (i[k] as string).length > 4000
      || dryUnsafe(i[k] as string)) return false;
  }
  // Optional v3/v4 signals: absent = unmeasured (priced in formula);
  // present-but-corrupt/unsafe = forged input, fail closed.
  for (const [k, v] of Object.entries(i)) {
    if (v === undefined) continue;
    if (typeof v === 'number' && !Number.isFinite(v)) return false;
    if (typeof v === 'string' && (v.length > 4000 || dryUnsafe(v))) return false;
    if (Array.isArray(v) && !dryStrList(v)
      && !v.every((x) => typeof x === 'number' && Number.isFinite(x))) return false;
  }
  return true;
}
function unmeasuredDryScore(): DryCellScore {
  const dimensions = Object.fromEntries(
    PANEL_DIMENSIONS.map((d) => [d, null])) as DimensionScores;
  return {
    dimensions, overall: null, coreExcludingNight: null,
    v2Dimensions: dimensions, v2Overall: null,
    v3Dimensions: dimensions, v3Overall: null,
    v3Adjustments: [], v4Adjustments: [],
    evidence: Object.fromEntries(PANEL_DIMENSIONS.map((d) => [
      d, 'dry audit input corrupt/forged — unmeasured, never scored or echoed',
    ])) as Record<PanelDimension, string>,
  };
}
function unmeasuredDryInputs(): DryAuditInputs {
  return {
    firstSecondChannelsPassed: 0, firstSecondFailing: [],
    fourMistakePassed: 0, hookStackIssueCount: 0, hookStakeNorm: 0,
    originalityLintScore: 0, stanceVerdictShare: 0, buyerDetailUsed: false,
    captionSharpShare: 0, captionCoverage: 0, captionFlagCount: 0,
    captionReadabilityIssueCount: 0, titleAtZero: false,
    fundamentalsSound: null, fundamentalsCaptions: null,
    hasBgm: false, sfxPlanned: false, voiceMode: 'tts',
    avgWordsPerLine: 0, creatorShare: 0, proofCardShare: 0,
    premiseVerifiedShare: 0, stockShare: 0, brightShare: 0,
    sceneCount: 0, openLoopIssueCount: 0, hookBindingBound: false,
    hookBindingChannelsBound: 0, hookBindingUnbound: [],
    hookBindingFallback: 'none_needed',
    stanceDensityVerdictRatio: 0, stanceDensityStrongRatio: 0,
    stanceDensityFloorMet: false,
    stanceDensityDisclosure: 'unmeasured: corrupt panel cell/fixture',
    voiceProxyScore: null, voiceProxyIssueCount: 0,
    voiceProxyDisclosure: 'unmeasured: corrupt panel cell/fixture',
    captionGateBlockingCount: 0, captionGateFlagCodes: [],
    sourcingRungStates: [], sourcingLicenceUnknownShare: 0,
    sourcingPlaceholderShare: 0, sourcingPremisePartialShare: 0,
  };
}

export function collectDryAuditInputs(
  cell: PanelCell,
  fixture: FixtureReel = (cell as PanelCell | null)?.currentTypical as FixtureReel
): DryAuditInputs {
  // Forged/partial cell or fixture: unmeasured inputs, never a throw.
  const sceneOk = (sc: unknown): boolean => isRec(sc)
    && typeof sc.voiceoverLine === 'string' && typeof sc.onScreenCaption === 'string'
    && typeof sc.visualDescription === 'string'
    && dryNum(sc.durationSec, 0.01, 3600)
    && typeof sc.visualKind === 'string'
    && !unsafeText(sc.voiceoverLine as string)
    && !unsafeText(sc.onScreenCaption as string);
  if (!isRec(cell) || safeCellId(cell.id) === 'withheld-cell'
    || typeof cell.label !== 'string' || unsafeText(cell.label)
    || typeof cell.niche !== 'string' || typeof cell.topic !== 'string'
    || typeof cell.format !== 'string'
    || typeof cell.buyerDetailFixture !== 'string'
    || unsafeText(cell.buyerDetailFixture)
    || !isRec(fixture) || typeof fixture.hook !== 'string'
    || unsafeText(fixture.hook)
    || (fixture.voiceMode !== 'human_take' && fixture.voiceMode !== 'tts')
    || typeof fixture.hasBgm !== 'boolean'
    || typeof fixture.sfxPlanned !== 'boolean'
    || !Array.isArray(fixture.scenes) || fixture.scenes.length === 0
    || fixture.scenes.length > 200 || !fixture.scenes.every(sceneOk)) {
    return unmeasuredDryInputs();
  }
  try {
    return collectDryAuditInputsInner(cell, fixture);
  } catch {
    return unmeasuredDryInputs();
  }
}

function collectDryAuditInputsInner(
  cell: PanelCell,
  fixture: FixtureReel
): DryAuditInputs {
  const scenes = toReelScenes(fixture);
  const first = fixture.scenes[0];
  const lines = fixture.scenes.map((scene) => scene.voiceoverLine);

  const tripleStake = auditFirstSecondStake({
    hook: fixture.hook,
    scene: {
      voiceoverLine: first.voiceoverLine,
      onScreenCaption: first.onScreenCaption,
      visualDescription: first.visualDescription,
    },
    visualKind: first.visualKind === 'text_card' ? 'hook_card' : 'footage',
    buyerDetail: cell.buyerDetailFixture,
  });
  const four = fourMistakeHookDiagnostic(first.voiceoverLine, fixture.hook);
  const stake = scoreSpecificStake({
    id: cell.id,
    text: fixture.hook,
    family: 'panel',
    firstSpokenLine: first.voiceoverLine,
    firstVisualDescription: first.visualDescription,
  });
  const proofCardScenes = fixture.scenes.filter(
    (scene) => scene.visualKind === 'proof_card'
  ).length;
  const premiseVerifiedScenes = fixture.scenes.filter(
    (scene) => scene.visualKind === 'premise_verified'
  ).length;
  const originality = lintOriginality({
    hook: fixture.hook,
    title: fixture.hook,
    lines,
    buyerDetail: cell.buyerDetailFixture,
    visualEvidence: {
      proofCardScenes,
      premiseScenes: premiseVerifiedScenes,
      totalScenes: fixture.scenes.length,
    },
  });
  const fundamentals = scoreFundamentals({
    scenes,
    title: fixture.hook,
    hasBgm: fixture.hasBgm,
    hasSfx: fixture.sfxPlanned,
  });
  const share = (kind: PanelVisualKind) =>
    fixture.scenes.filter((scene) => scene.visualKind === kind).length /
    fixture.scenes.length;

  /* Batch 16A: the five signals the B15 panel was blind to. */
  const floorKind: Record<PanelVisualKind, FloorVisualKind> = {
    creator: 'creator',
    stock: 'stock',
    premise_verified: 'premise',
    premise_partial: 'premise',
    proof_card: 'proof',
    text_card: 'text_card',
    placeholder: 'placeholder',
    meme_unknown_licence: 'stock',
  };
  const binding = auditHookScene1Binding({
    hook: fixture.hook,
    niche: cell.niche,
    buyerDetail: cell.buyerDetailFixture,
    scene1: {
      voiceoverLine: first.voiceoverLine,
      onScreenCaption: first.onScreenCaption,
      visualDescription: first.visualDescription,
      visualKind: floorKind[first.visualKind],
    },
  });
  // Stance density over the points (hook scene excluded; last point
  // is the CTA in the audit's denominator, as live verdict_5).
  const stanceDensity = auditStanceDensity({
    config: rapidListVariantConfig('verdict_5', {
      pointCount: Math.max(2, fixture.scenes.length - 1),
    }),
    scenes: fixture.scenes.slice(1),
    niche: cell.niche,
  });
  // Voice proxy: TTS cells only. The proxy audits the direction plan
  // this engine generates (beat direction on), so it saturates; it is
  // wired penalty-only in scoring and never scores a human take.
  const voiceProxy =
    fixture.voiceMode === 'tts'
      ? auditVoiceAuthenticityProxy(
          buildVoiceDirection({
            lines,
            niche: cell.niche,
            topic: cell.topic,
            format: cell.format,
            beatDirection: true,
          })
        )
      : null;
  // Caption gate WITH visual metadata: without it the object-label
  // class (batch-14 root cause) is invisible to the panel.
  const captionGateFlags = fixture.scenes
    .map((scene, i) =>
      lintCaption({
        sceneNumber: i + 1,
        onScreenCaption: scene.onScreenCaption,
        voiceoverLine: scene.voiceoverLine,
        visualDescription: scene.visualDescription,
      })
    )
    .filter((flag): flag is NonNullable<typeof flag> => flag !== null);
  const CAPTION_BLOCKING = new Set([
    'object_label_caption',
    'placeholder_caption',
    'truncated_caption',
    'empty_caption',
    'caption_voiceover_mismatch',
    'caption_overflow',
  ]);
  // Sourcing rung states: every scene's rung + licence state stated;
  // licence-unknown is disclosed and penalised, never upgraded.
  const rungState = (kind: PanelVisualKind): string =>
    kind === 'creator'
      ? 'creator (owned take)'
      : kind === 'proof_card'
        ? 'proof_card (designed, buyer figures verbatim)'
        : kind === 'text_card'
          ? 'text_card (designed fallback)'
          : kind === 'premise_verified'
            ? 'premise_youtube vision-verified (licence unknown, disclosed)'
            : kind === 'premise_partial'
              ? 'premise_youtube partial (below B13 0.65 floor; licence unknown, disclosed)'
              : kind === 'meme_unknown_licence'
                ? 'meme template (licence unknown, disclosed)'
                : kind === 'placeholder'
                  ? 'placeholder (material missing, disclosed)'
                  : 'stock (fixture-declared; licence not recorded in fixture)';
  const sourcingRungStates = fixture.scenes.map(
    (scene, i) => `scene ${i + 1}: ${rungState(scene.visualKind)}`
  );

  /* Batch 20 proxy v3: wire B14-B19 machinery (penalty/disclosure
   * only in scoring; see CALIBRATION_ANCHORS_B20). */
  // B14 caption grammar gate per scene (stricter than captionLint:
  // alignment floor, sound-off completeness, safe-zone wrap, cps).
  const grammarSelection = selectCaptionGrammarWithProvenance({
    niche: cell.niche,
    format: cell.format,
    topic: cell.topic,
    hasVoiceover: true,
  });
  const grammar = grammarSelection.grammar;
  const grammarGates = fixture.scenes.map((scene) =>
    auditCaptionGate({
      caption: scene.onScreenCaption,
      voiceoverLine: scene.voiceoverLine,
      visualDescription: scene.visualDescription,
      durationSec: scene.durationSec,
      grammar,
    })
  );
  // B17-B19 intake: strip only the panel's TEST-SUPPLIED label; the
  // remaining text is assessed exactly as a buyer detail would be.
  const fixtureDetail = cell.buyerDetailFixture.replace(/^TEST-SUPPLIED:\s*/, '');
  const intake = assessStakeIntake({
    niche: cell.niche,
    topic: cell.topic,
    buyerDetail: fixtureDetail,
  });
  const stakeGen = generateStakeHookCandidates({
    niche: cell.niche,
    buyerDetail: fixtureDetail,
  });
  // B18/B19 geometry: real renderer layout measurement over the
  // fixture scenes (standard caption mode; rapid-list stack geometry
  // is NOT measured here — disclosed gap, batch-21 problem list).
  const geometry = measureRenderGeometry({ run: { scenes } });
  const coverViolations = coverGridCropViolations(geometry.coverBoxes);
  const captionZoneViolations = geometry.captionBox
    ? safeZoneViolations(geometry.captionBox, 'all')
    : ['caption geometry unmeasured (no caption box)'];
  const floorScenes = fixture.scenes.map((scene) => ({
    durationSec: scene.durationSec,
    visualKind: floorKind[scene.visualKind],
    caption: scene.onScreenCaption,
  }));
  const scene1 = {
    voiceoverLine: first.voiceoverLine,
    onScreenCaption: first.onScreenCaption,
    visualDescription: first.visualDescription,
    visualKind: floorKind[first.visualKind],
  };
  const firstThree = auditFirstThreeSeconds({
    niche: cell.niche,
    topic: cell.topic,
    buyerDetail: fixtureDetail,
    hook: fixture.hook,
    scene1,
    scenes: floorScenes,
    coverBoxes: geometry.coverBoxes,
    captionBox: geometry.captionBox ?? undefined,
    geometrySource: geometry.source,
  });
  // Failure floor with honest unknowns: no LUFS, no duck gain, no
  // BPM exist for a fixture — those guarantees fail as UNMEASURED,
  // exactly as B17/B18 require, and are disclosed, not assumed.
  const soundCueCount = fixture.scenes.filter((scene) =>
    scene.soundCue.trim()
  ).length;
  const floor = auditFailureFloor({
    niche: cell.niche,
    topic: cell.topic,
    buyerDetail: fixtureDetail,
    hook: fixture.hook,
    scene1,
    scenes: floorScenes,
    bgm: { present: fixture.hasBgm, hasVoice: true },
    stance: {
      verdictLines: stanceDensity.verdictPoints,
      totalLines: Math.max(1, stanceDensity.totalPoints),
      disclosed: true,
    },
    durationSec: fixture.scenes.reduce((sum, scene) => sum + scene.durationSec, 0),
    soundCueCount,
  });
  const soundPlan = auditSoundPlan({
    hasBgm: fixture.hasBgm,
    hasVoice: true,
    sceneCount: fixture.scenes.length,
    soundCueCount,
    sfxArcCount: fixture.sfxPlanned ? 1 : 0,
  });
  const quotaLanesNeeded = [
    'generation',
    'critique',
    'vision',
    'stt',
    ...(fixture.voiceMode === 'tts' ? ['tts'] : []),
  ];
  // Batch 22B: rapid-stack geometry for list-shaped cells (the
  // stack those shapes actually render; standard-mode geometry
  // above never measured it). Labels = fixture captions, disclosed
  // construction; hard failures/safe violations are priced in
  // scoring, visible-row cap + glyph stress disclosed at delta 0.
  const isListShaped = grammar.type === 'list_verdict';
  const rapidGeometry = isListShaped
    ? auditRapidStackGeometry({
        titleText: fixture.hook,
        labels: fixture.scenes.map((scene) => scene.onScreenCaption),
      })
    : null;
  // Batch 22B: night luminance — fixtures carry no frame samples,
  // so this is unmeasured by construction and says so; declared
  // brightShare stays the (weak) v2 input, not upgraded.
  // Batch 30: strict night audit with expected-scene completeness.
  // Declared-only samples read unmeasured (never pass); corrupt
  // fixture durations block instead of passing with a null share.
  const nightStrict = guardedStrictNight(
    fixture.scenes.map((scene, i) => ({
      sceneNumber: i + 1,
      durationSec: scene.durationSec,
      source: 'declared_only' as const,
    })),
    fixture.scenes.map((_, i) => i + 1),
  );
  const nightLuminance = {
    measured: nightStrict.audit?.measured ?? false,
    disclosure:
      nightStrict.audit?.disclosure ??
      `night check ${nightStrict.verdict.toUpperCase()} dry: ${nightStrict.issues.join(' ')}`,
  };
  // Batch 22B: planned-ducking stack — fixtures record no render
  // gain or arrange envelope, so depth is unmeasured (the existing
  // -0.3 ducking-unmeasured penalty stands, not double-charged).
  const duckingPlan = auditDuckingPlan({
    hasBgm: fixture.hasBgm,
    hasVoice: true,
  });

  /* Batch 26 proxy v4: wire B21-B25 machinery (penalty/disclosure
   * only in scoring; see CALIBRATION_ANCHORS_B26). */
  // Structural point count: fixture/run declaration wins; otherwise
  // an explicit count in the format string only (verdict_5, "5
  // points"). Never inferred from scene count — that would launder
  // a numbered hook the format never declared.
  const formatPointCount =
    /verdict_(\d+)/.exec(cell.format)?.[1] ??
    /(\d+)\s+points\b/.exec(cell.format)?.[1];
  const declaredPointCount =
    fixture.declaredPointCount ??
    (formatPointCount ? Number(formatPointCount) : undefined);
  const pointCountSource =
    fixture.declaredPointCount !== undefined
      ? 'declared on fixture/run record (rapidList config equivalent)'
      : formatPointCount
        ? `explicit count in format string "${cell.format}"`
        : 'none declared (numbered-hook figures are untraced, fail-closed)';
  // Script audit gate recomputed over the fixture scenes exactly as
  // approval recomputes it over a run (persisted summaries are never
  // trusted). ReelScene shape carries visualSourceType/fallbackRung
  // so designed cards read as honest text, as in production.
  const scriptGate = auditScriptGate(
    {
      hook: fixture.hook,
      scenes,
      buyerDetail: fixtureDetail,
      niche: cell.niche,
      topic: cell.topic,
      pointCount: declaredPointCount,
    },
    'agency'
  );
  const coherenceLines = scriptGate.coherence.lines;
  const flaggedShare = (re: RegExp) =>
    coherenceLines.length
      ? coherenceLines.filter(
          (line) => line.coverage === 'flagged' && re.test(line.evidence)
        ).length / coherenceLines.length
      : 0;
  const coherenceCaptionShare = flaggedShare(/caption gate blocks/);
  const coherenceFigureShare = flaggedShare(/figure\(s\) .* absent from buyer detail/);
  const coherenceFlaggedShare = coherenceLines.length
    ? coherenceLines.filter((line) => line.coverage === 'flagged').length /
      coherenceLines.length
    : 0;
  const coherenceVisualShare = Math.max(
    0,
    coherenceFlaggedShare - coherenceCaptionShare - coherenceFigureShare
  );
  // Approval audits presence: a fixture carries hook text only — no
  // rendered audio samples, no frame-0 rect/colours/flags. The read
  // therefore measures hook text and reports the rest unmeasured,
  // exactly as batch-25 approval does without evidence. Nothing is
  // fabricated to complete the audit.
  const approval = approvalAudits({ hook: fixture.hook }, 'agency');
  const firstFrameHookText = approval.firstFrame.subchecks.find(
    (check) => check.name === 'hook_text'
  );
  const approvalReads: Array<[string, boolean]> = [
    ['script gate (recomputed)', true],
    ['figure provenance', true],
    ['caption grammar gate', true],
    ['audio-hook', approval.audio.verdict !== 'unmeasured'],
    ['first-frame hook text', (firstFrameHookText?.status ?? 'unmeasured') !== 'unmeasured'],
    ['first-frame safe-band/contrast/face', false],
  ];
  const approvalMeasured = approvalReads.filter(([, measured]) => measured).length;
  const nicheRead = panelNicheStakeRead({
    niche: cell.niche,
    topic: cell.topic,
    buyerDetail: fixtureDetail,
  });

  return {
    firstSecondChannelsPassed: tripleStake.channels.filter((c) => c.pass).length,
    firstSecondFailing: tripleStake.failing,
    fourMistakePassed: [four.delay, four.confusion, four.irrelevance, four.disinterest]
      .filter((d) => d.pass).length,
    hookStackIssueCount: auditHookStack({
      spokenLine: first.voiceoverLine,
      titleText: fixture.hook,
      firstCaption: first.onScreenCaption,
      firstVisualDescription: first.visualDescription,
    }).length,
    hookStakeNorm: Math.min(1, stake.score / HOOK_TOURNAMENT_WEIGHTS.specificStake),
    originalityLintScore: originality.score,
    stanceVerdictShare:
      lines.filter((line) => lineStance(line).verdict).length / lines.length,
    buyerDetailUsed: buyerDetailUsed(cell.buyerDetailFixture, [
      fixture.hook,
      ...lines,
      ...fixture.scenes.map((scene) => scene.onScreenCaption),
    ]).used,
    captionSharpShare:
      fixture.scenes.filter((scene) => captionIsSharp(scene.onScreenCaption)).length /
      fixture.scenes.length,
    captionCoverage:
      fixture.scenes.filter((scene) => scene.onScreenCaption.trim()).length /
      fixture.scenes.length,
    captionFlagCount: captionGateFlags.length,
    captionReadabilityIssueCount: captionReadabilityAudit(scenes).length,
    titleAtZero: fixture.hook.trim().length > 0,
    fundamentalsSound: fundamentals.scores.sound,
    fundamentalsCaptions: fundamentals.scores.captions,
    hasBgm: fixture.hasBgm,
    sfxPlanned: fixture.sfxPlanned,
    voiceMode: fixture.voiceMode,
    avgWordsPerLine:
      lines.reduce((sum, line) => sum + line.split(/\s+/).filter(Boolean).length, 0) /
      lines.length,
    creatorShare: share('creator'),
    proofCardShare: share('proof_card'),
    premiseVerifiedShare: share('premise_verified'),
    stockShare: share('stock') + share('meme_unknown_licence'),
    brightShare:
      fixture.scenes.filter((scene) => scene.brightVisual).length /
      fixture.scenes.length,
    sceneCount: fixture.scenes.length,
    openLoopIssueCount: openLoopAudit(scenes).length,
    hookBindingBound: binding.bound,
    hookBindingChannelsBound: binding.channels.filter((c) => c.bound).length,
    hookBindingUnbound: [...binding.unbound],
    hookBindingFallback: binding.fallback.kind,
    stanceDensityVerdictRatio:
      stanceDensity.totalPoints > 0
        ? stanceDensity.verdictPoints / stanceDensity.totalPoints
        : 0,
    stanceDensityStrongRatio:
      stanceDensity.totalPoints > 0
        ? stanceDensity.strongPoints / stanceDensity.totalPoints
        : 0,
    stanceDensityFloorMet: stanceDensity.floorMet,
    stanceDensityDisclosure: stanceDensity.disclosure,
    voiceProxyScore: voiceProxy ? voiceProxy.score : null,
    voiceProxyIssueCount: voiceProxy ? voiceProxy.issues.length : 0,
    voiceProxyDisclosure: voiceProxy
      ? voiceProxy.disclosure
      : 'Human take: TTS voice-direction proxy not applicable and not scored.',
    captionGateBlockingCount: captionGateFlags.filter((flag) =>
      CAPTION_BLOCKING.has(flag.code)
    ).length,
    captionGateFlagCodes: captionGateFlags.map((flag) => flag.code),
    sourcingRungStates,
    sourcingLicenceUnknownShare:
      share('meme_unknown_licence') +
      share('premise_verified') +
      share('premise_partial'),
    sourcingPlaceholderShare: share('placeholder'),
    sourcingPremisePartialShare: share('premise_partial'),
    captionGrammarType: grammar.type,
    captionGrammarBlockingShare:
      grammarGates.filter((gate) => gate.blocking.length > 0).length /
      grammarGates.length,
    captionGrammarWarningShare:
      grammarGates.filter((gate) => gate.warnings.length > 0).length /
      grammarGates.length,
    captionGrammarAlignmentMean:
      grammarGates.reduce((sum, gate) => sum + gate.alignmentScore, 0) /
      grammarGates.length,
    captionGrammarBlockingReasons: grammarGates.flatMap((gate) => gate.blocking),
    intakeStatus: intake.status,
    intakeBindingReady: intake.bindingReady,
    intakeMissingSlots: [...intake.missingSlots],
    intakeSendable: intake.sendableDetail.trim().length > 0,
    stakeHookGeneratorBinding: stakeGen.binding,
    firstThreeProxyScore: firstThree.proxyScore,
    firstThreeFailingChecks: firstThree.checks
      .filter((check) => !check.pass)
      .map((check) => check.id),
    firstThreeMotionPass:
      firstThree.checks.find((check) => check.id === 'motion_first_scene')
        ?.pass ?? false,
    geometrySource: `${geometry.source} (standard caption mode; rapid-list stack not measured)`,
    geometryCoverSafe: coverViolations.length === 0,
    geometryCaptionZoneViolationCount: captionZoneViolations.length,
    floorFailingGuarantees: [...floor.failing],
    floorCatastrophicGuarantees: [...floor.catastrophic],
    floorNote: floor.note,
    soundPlanPass: soundPlan.pass,
    soundPlanIssueCount: soundPlan.issues.length,
    soundCueShare: soundCueCount / fixture.scenes.length,
    soundDuckMeasured: false,
    soundBpmMeasured: false,
    originalityFlagCodes: originality.flags.map((flag) => flag.code),
    stockLicenceUnrecordedShare: share('stock'),
    designedCardShare:
      share('text_card') + share('proof_card') + share('placeholder'),
    quotaDryCallsSpent: 0,
    quotaLiveCallsEstimate: LIVE_PANEL_SPEC.quotaPerCell.totalCalls,
    quotaLanesNeeded,
    quotaDisclosure:
      'Dry panel spends 0 provider calls. A live cell estimates ' +
      `${LIVE_PANEL_SPEC.quotaPerCell.totalCalls} calls across lanes ` +
      `${quotaLanesNeeded.join('/')}; B19 lane caps (generation 6, critique 3, ` +
      'vision 2, stt 2, tts 2, setup 1, video_learning 1, sweep_ml 1; reserve 2 ' +
      'protected-only) mean denial = disclosed no-call, never a silent pass. ' +
      'Quota risk is disclosed here and scored nowhere: it gates whether ' +
      'repairs/vision run, it is not fixture quality.',
    captionGrammarSelection: grammarSelection.disclosure,
    rapidGeometryVerdict: rapidGeometry ? rapidGeometry.verdict : null,
    rapidGeometryDisclosure: rapidGeometry
      ? rapidGeometry.disclosure
      : 'not a list-shaped cell; rapid-stack geometry not applicable (standard caption geometry above)',
    rapidVisibleRowCap: rapidGeometry ? rapidGeometry.visibleRowCap : null,
    rapidGlyphStressOverflowCount: rapidGeometry
      ? rapidGeometry.glyphStressOverflowLabels.length
      : 0,
    nightLuminanceMeasured: nightLuminance.measured,
    nightLuminanceDisclosure: nightLuminance.disclosure,
    soundDuckingDisclosure: duckingPlan.disclosure,
    scriptGateAgencyPassed: scriptGate.agencyPassed,
    scriptPayoffVerdict: scriptGate.record.payoff.verdict,
    scriptCoherenceVisualFlaggedShare: coherenceVisualShare,
    scriptCoherenceCaptionFlaggedShare: coherenceCaptionShare,
    scriptCoherenceFigureFlaggedShare: coherenceFigureShare,
    scriptRubricTotal: scriptGate.record.rubric.total,
    scriptGateBlockedCount: scriptGate.blockedReasons.length,
    scriptGateDisclosure:
      `script gate recomputed over fixture scenes (agency semantics): ` +
      `${scriptGate.agencyPassed ? 'passed' : `BLOCKED (${scriptGate.blockedReasons.length} reason(s))`}; ` +
      `payoff ${scriptGate.record.payoff.verdict}; coherence flagged ` +
      `${Math.round(coherenceFlaggedShare * 100)}% of beats (visual ` +
      `${Math.round(coherenceVisualShare * 100)}%, caption-gate ` +
      `${Math.round(coherenceCaptionShare * 100)}%, invented-figure ` +
      `${Math.round(coherenceFigureShare * 100)}%); dry rubric ` +
      `${scriptGate.record.rubric.total}/10 disclosed, never scored`,
    figureVerdict: scriptGate.record.figures.verdict,
    figureUntracedCount: scriptGate.record.figures.untraced,
    figureWeakCount: scriptGate.record.figures.weak,
    figureTracedCount: scriptGate.record.figures.traced,
    figureStructuralCount: scriptGate.record.figures.structural,
    figureProblems: [...scriptGate.record.figures.problems],
    figurePointCountDeclared: declaredPointCount ?? null,
    figurePointCountSource: pointCountSource,
    captionGrammarConfidence: grammarSelection.confidence,
    audioHookVerdict: approval.audio.verdict,
    firstFrameVerdict: approval.firstFrame.verdict,
    firstFrameHookTextStatus: firstFrameHookText?.status ?? 'unmeasured',
    approvalMeasuredCount: approvalMeasured,
    approvalTotalCount: approvalReads.length,
    approvalAuditDisclosure:
      `approval-audit completeness ${approvalMeasured}/${approvalReads.length} reads measured on fixture evidence ` +
      `(${approvalReads.map(([name, measured]) => `${name}: ${measured ? 'measured' : 'UNMEASURED'}`).join('; ')}); ` +
      `audio-hook ${approval.audio.verdict}, first-frame ${approval.firstFrame.verdict} ` +
      `(hook text ${firstFrameHookText?.status ?? 'unmeasured'}, safe-band/contrast/face unmeasured — no frame evidence in fixture). ` +
      'Completeness disclosed at delta 0: each component is priced once, completeness is not double-charged.',
    modeEntryPresent: false,
    modeAvailabilityDisclosure:
      'mode availability (reference/template/clipfinder): no mode entry on this fixture ' +
      '(authored fixture, or sampled run record with no mode-origin field) — no copy-audit, ' +
      'template-licence or clip-candidate read exists to price. Modes are production routes, ' +
      'not per-reel quality: absence earns no credit and is not penalised as if reference-copy ' +
      'risk existed. Disclosed delta 0.',
    nicheResolvedId: nicheRead.nicheId,
    nicheStakeHasStake: nicheRead.hasStake,
    nicheStakeMissing: nicheRead.missing,
    nicheStakeDisclosure: nicheRead.disclosure,
  };
}

const round1 = (value: number) => Math.round(value * 10) / 10;
const clampScore = (value: number) => round1(Math.min(10, Math.max(1, value)));

export interface DryV3Adjustment {
  signal: string;
  dimension: PanelDimension;
  /** Always <= 0: v3 never inflates v2 (anchor B20-1). */
  delta: number;
  reason: string;
}

export interface DryCellScore {
  dimensions: DimensionScores;
  /** v2 dimensions/overall, scored side-by-side (comparison only). */
  v2Dimensions?: DimensionScores;
  v2Overall?: number | null;
  /** Signal-by-signal v3 penalties; empty deltas are disclosed zeros. */
  v3Adjustments?: DryV3Adjustment[];
  /** v3 dimensions/overall, scored side-by-side (comparison only). */
  v3Dimensions?: DimensionScores;
  v3Overall?: number | null;
  /** Signal-by-signal v4 penalties; empty deltas are disclosed zeros. */
  v4Adjustments?: DryV3Adjustment[];
  /** Mean of the six dimensions; null when any dimension is unmeasured. */
  overall: number | null;
  /** Mean excluding night (reported alongside, never instead). */
  coreExcludingNight: number | null;
  evidence: Record<PanelDimension, string>;
}

/**
 * Disclosed proxy formulas. Calibration anchors (not fitted claims):
 * finance fixture should land in the neighbourhood of the B11/B12
 * live shape (hook ~3, originality ~4, sound ~6, sound-off ~8) —
 * if a formula change moves it far from that shape, the formula, not
 * the reel, is what changed. Dry ceiling is ~8.3 on hook even with
 * every audit green: audits are necessary, not sufficient, for 8-9.
 *
 * Batch 16A calibration anchors (CALIBRATION_ANCHORS_B16, binding):
 * 1. Finance dry overall must stay <= 6.2, the B11/B12 live overall
 *    (n=1) — the proxy must never flatter the one cell with live
 *    evidence. B15 dry finance was 5.6; recalibration may move it
 *    down, never up past the anchor.
 * 2. Generic-hook fixtures earn ZERO binding credit: all 8 current
 *    cells are 0/3 channels bound (B15 audit), so the binding term
 *    adds 0 everywhere and the unbound cap (3.2, live generic hook
 *    = 3 across B9-B12) only removes form-only inflation (tech-demo
 *    hook 3.9 in B15 was exactly that inflation).
 * 3. Voice proxy is penalty-only, TTS-only: it audits the direction
 *    plan this engine generates and saturates 90-100 on fixtures, so
 *    a bonus would be self-congratulation. Human takes: null, no
 *    adjustment (live voice 7 was a person, not a direction plan).
 * 4. Stance term is min(old lineStance share, B15 stance-density
 *    verdict ratio): both reads must agree before stance earns
 *    voice credit, so recalibration cannot inflate voice on any
 *    fixture (finance density 2/5, 0 strong, floor missed — matching
 *    live stance 3/5 twice).
 * 5. Caption gate reads visual metadata: object-label/placeholder/
 *    truncation/mismatch blocking codes cost extra. Sound-off dry
 *    may fall below live 8 — the gate sees fixture captions the
 *    judge never rendered; below-live is honest, above would not be.
 * 6. Sourcing: licence-unknown/placeholder/premise-partial shares
 *    only subtract. Disclosure itself earns nothing — stating a
 *    licence is unknown does not make the material more original.
 */
export const CALIBRATION_ANCHORS_B16 = deepFreeze({
  financeDryOverallMax: 6.2,
  financeLiveOverallB11B12: 6.2,
  genericHookBindingCredit: 0,
  unboundHookCap: 3.2,
  partiallyBoundHookCap: 5.5,
  voiceProxyBonusMax: 0,
  label:
    'Batch 16A dry-proxy calibration anchors (n=1 live finance evidence; ' +
    'recalibration may move dry numbers down, never past these anchors).',
} as const);
/** Batch-16 proxy v2 formula, frozen for side-by-side comparison. */
export function scoreDryFromAuditsV2(input: DryAuditInputs): DryCellScore {
  if (!dryAuditInputsValid(input)) return unmeasuredDryScore();
  // Base 2.6: the live judge gave a clear-but-generic numbered promise
  // hook 3 (B9-B12), not 1 — stake absence caps the hook, it does not
  // zero it. Channels/stake/creator material are what lift it past 5.
  const hookRaw =
    2.6 +
    0.95 * input.firstSecondChannelsPassed +
    0.22 * input.fourMistakePassed +
    1.1 * input.hookStakeNorm +
    0.9 * input.creatorShare +
    0.5 * input.premiseVerifiedShare -
    0.35 * input.hookStackIssueCount +
    // Binding credit only for channels that actually bind (anchor 2):
    // generic fixtures at 0/3 earn exactly 0 here.
    0.9 * (input.hookBindingChannelsBound / 3);
  const hook = clampScore(
    Math.min(
      hookRaw,
      input.hookBindingBound
        ? 10
        : input.hookBindingChannelsBound > 0
          ? CALIBRATION_ANCHORS_B16.partiallyBoundHookCap
          : CALIBRATION_ANCHORS_B16.unboundHookCap
    )
  );

  const tightBonus = input.avgWordsPerLine <= 9 ? 0.5 : 0;
  // Stance term (anchor 4): min of old lineStance share and B15
  // stance-density verdict ratio — both reads must agree — plus a
  // small two-signal strong bonus (0 on all current fixtures).
  const stanceBlend = Math.min(
    input.stanceVerdictShare,
    input.stanceDensityVerdictRatio
  );
  const strongBonus = 0.4 * input.stanceDensityStrongRatio;
  // Voice proxy penalty-only, TTS-only (anchor 3): score 100 = no
  // penalty, never a bonus; capped at -1.0.
  const voiceProxyPenalty =
    input.voiceMode === 'tts' && input.voiceProxyScore !== null
      ? -Math.min(1, Math.max(0, (100 - input.voiceProxyScore) / 50))
      : 0;
  const voiceRaw =
    input.voiceMode === 'human_take'
      ? 4 + 2 * stanceBlend + strongBonus + (input.buyerDetailUsed ? 1 : 0) + tightBonus
      : 2.2 +
        1.8 * stanceBlend +
        strongBonus +
        (input.buyerDetailUsed ? 0.8 : 0) +
        tightBonus +
        voiceProxyPenalty;
  // TTS cap: live voice only reached 6-7 with a human take (B9-B12);
  // a dry proxy must not award TTS what the judge gave a person.
  const voice = clampScore(
    input.voiceMode === 'tts' ? Math.min(voiceRaw, 5.5) : voiceRaw
  );

  const originality = clampScore(
    0.55 * input.originalityLintScore +
      2.2 * input.creatorShare +
      0.8 * input.proofCardShare +
      0.6 * input.premiseVerifiedShare -
      1.2 * input.stockShare -
      // Sourcing rung penalties (anchor 6): disclosure earns nothing.
      0.6 * input.sourcingLicenceUnknownShare -
      0.8 * input.sourcingPlaceholderShare -
      0.5 * input.sourcingPremisePartialShare
  );

  const sound =
    input.fundamentalsSound === null
      ? null
      : clampScore(
          Math.min(
            0.65 * input.fundamentalsSound + 1.9,
            input.hasBgm ? 9 : 6.5 // no-BGM structural cap (B13 diagnosis)
          )
        );

  const soundOff = clampScore(
    2 +
      4 * input.captionSharpShare +
      2 * input.captionCoverage +
      (input.titleAtZero ? 0.8 : 0) -
      0.5 * input.captionFlagCount -
      // Blocking caption-gate codes cost extra (anchor 5).
      0.4 * input.captionGateBlockingCount -
      0.7 * input.captionReadabilityIssueCount
  );

  const night = clampScore(9.2 - 2.8 * input.brightShare);

  const dimensions: DimensionScores = {
    hook,
    voice,
    originality,
    sound,
    soundOff,
    night,
  };
  const measured = PANEL_DIMENSIONS.map((dim) => dimensions[dim]);
  const overall = measured.some((value) => value === null)
    ? null
    : round1(
        measured.reduce((sum: number, value) => sum + (value as number), 0) /
          measured.length
      );
  const core = PANEL_DIMENSIONS.filter((dim) => dim !== 'night').map(
    (dim) => dimensions[dim]
  );
  const coreExcludingNight = core.some((value) => value === null)
    ? null
    : round1(
        core.reduce((sum: number, value) => sum + (value as number), 0) / core.length
      );

  return {
    dimensions,
    overall,
    coreExcludingNight,
    evidence: {
      hook: `triple-stake ${input.firstSecondChannelsPassed}/3 channels (failing: ${input.firstSecondFailing.join(', ') || 'none'}), four-mistake ${input.fourMistakePassed}/4, stake norm ${input.hookStakeNorm.toFixed(2)}, hook-stack issues ${input.hookStackIssueCount}, scene-1 binding ${input.hookBindingChannelsBound}/3 channels bound${input.hookBindingBound ? '' : ` (unbound: ${input.hookBindingUnbound.join(', ')}; fallback ${input.hookBindingFallback}; hook capped, no binding credit)`}`,
      voice: `${input.voiceMode}, verdict-stance share ${input.stanceVerdictShare.toFixed(2)}, stance-density verdict ratio ${input.stanceDensityVerdictRatio.toFixed(2)} (strong ${input.stanceDensityStrongRatio.toFixed(2)}, floor ${input.stanceDensityFloorMet ? 'met' : 'MISSED'}), voice proxy ${input.voiceProxyScore === null ? 'n/a (human take, not scored)' : `${input.voiceProxyScore}/100 penalty-only, ${input.voiceProxyIssueCount} issue(s)`}, buyer detail used: ${input.buyerDetailUsed}, avg ${input.avgWordsPerLine.toFixed(1)} words/line`,
      originality: `lint ${input.originalityLintScore}/10 discounted x0.55, creator share ${input.creatorShare.toFixed(2)}, proof ${input.proofCardShare.toFixed(2)}, premise-verified ${input.premiseVerifiedShare.toFixed(2)}, stock share ${input.stockShare.toFixed(2)}, licence-unknown share ${input.sourcingLicenceUnknownShare.toFixed(2)}, placeholder share ${input.sourcingPlaceholderShare.toFixed(2)}, premise-partial share ${input.sourcingPremisePartialShare.toFixed(2)}; rungs: ${input.sourcingRungStates.join('; ')}`,
      sound:
        input.fundamentalsSound === null
          ? 'unmeasured: no BGM/SFX flags or cues supplied'
          : `fundamentals sound ${input.fundamentalsSound}/10, BGM ${input.hasBgm ? 'present' : 'ABSENT (capped 6.5)'}, SFX ${input.sfxPlanned ? 'planned only' : 'not planned'}`,
      soundOff: `sharp captions ${Math.round(input.captionSharpShare * 100)}%, coverage ${Math.round(input.captionCoverage * 100)}%, caption gate flags ${input.captionFlagCount} (${input.captionGateFlagCodes.join(', ') || 'none'}; blocking ${input.captionGateBlockingCount}), reading-rate issues ${input.captionReadabilityIssueCount}`,
      night: `bright-visual share ${input.brightShare.toFixed(2)} (declared, not frame-measured — weakest proxy)`,
    },
  };
}

/**
 * Batch 20 calibration anchors (binding, n=1 live evidence):
 * B20-1 No inflation by construction: v3 = v2 + penalties only, so
 *   every v3 dimension <= its v2 dimension on every cell. Passing a
 *   gate/floor earns 0 — floors are minimums, not quality.
 * B20-2 Finance anchor: live tight_words overall 6.2 (hook 3, voice
 *   7, originality 4, sound 6, sound-off 8, night 9). Finance v3
 *   overall must stay <= 6.2 and no finance dimension may exceed its
 *   live counterpart without justification; none does (penalties).
 * B20-3 In-app average 4.2-4.5 is NOT the panel anchor: it mixes
 *   app defaults (rapid-list/premise/detail off, TTS, 55-60s shape,
 *   B14 divergence note) across unrecorded topics. The panel is 8
 *   fixed tight fixtures; a panel average above 4.5 does not claim
 *   the app average moved.
 * B20-4 Each B14-B19 signal is priced ONCE. Overlaps already priced
 *   in v2 (triple-stake/binding cap, captionLint flags, cue coverage
 *   in fundamentals, stance min-cap, lint score) are disclosed at
 *   delta 0, never double-charged.
 * B20-5 Unmeasured fails closed, small: absent duck/BPM/geometry/
 *   intake reads pay a disclosed unmeasured penalty, never a pass —
 *   but unmeasured is not measured-bad, so penalties are capped
 *   well below the measured-failure caps already in v2.
 */
export const CALIBRATION_ANCHORS_B20 = deepFreeze({
  financeLiveOverall: 6.2,
  financeLiveDimensions: {
    hook: 3, voice: 7, originality: 4, sound: 6, soundOff: 8, night: 9,
  },
  inAppAverageRange: [4.2, 4.5],
  v3NeverExceedsV2: true,
  label:
    'Batch 20 dry-proxy-v3 anchors (n=1 live finance; penalty-only ' +
    'wiring of B14-B19 machinery; movement vs v2 is recalibration).',
} as const);

/**
 * Proxy v3: v2 dimensions minus disclosed B14-B19 penalties.
 * Signal map (priced once each):
 * - caption grammar gate blocking/warning scene share -> soundOff
 * - intake not binding-ready (stake cannot reach frame one even via
 *   the B16 generator) -> hook
 * - first-3s static scene 1 (motion check) -> hook; cover/caption
 *   geometry violations -> soundOff; other first-3s failures are
 *   triple-stake/stake-legibility already priced in v2 (delta 0)
 * - failure-floor non-duplicative guarantees (captions present,
 *   pure-black, duration, stance disclosure) -> mapped dimension;
 *   scene-1-stake/no-BGM/loudness-unmeasured disclosed at delta 0
 *   (already capped in v2 / unmeasured, not measured-bad)
 * - sound-plan ducking unmeasured with BGM present -> sound
 *   (cue coverage already in fundamentals; SFX plan-only disclosed)
 * - stock licence unrecorded in fixture -> originality
 * - quota honesty, originality flags, designed-card night risk,
 *   alignment mean: disclosed, delta 0 (not quality / already in
 *   lint score / no luminance read)
 */
/** Batch-20 proxy v3 formula, frozen for side-by-side comparison. */
export function scoreDryFromAuditsV3(input: DryAuditInputs): DryCellScore {
  if (!dryAuditInputsValid(input)) return unmeasuredDryScore();
  const v2 = scoreDryFromAuditsV2(input);
  const adjustments: DryV3Adjustment[] = [];
  const add = (
    signal: string,
    dimension: PanelDimension,
    delta: number,
    reason: string
  ) => adjustments.push({ signal, dimension, delta: Math.round(delta * 100) / 100, reason });

  // Caption grammar gate (B14). Absent read = unmeasured, fail closed.
  const grammarBlocking = input.captionGrammarBlockingShare ?? 1;
  const grammarWarning = input.captionGrammarWarningShare ?? 0;
  add('caption_grammar_gate', 'soundOff',
    -(0.9 * grammarBlocking + 0.15 * grammarWarning),
    input.captionGrammarBlockingShare === undefined
      ? 'caption grammar gate unmeasured — fail-closed penalty'
      : `${input.captionGrammarType} gate blocking on ${Math.round(grammarBlocking * 100)}% of scenes, warnings ${Math.round(grammarWarning * 100)}%, alignment mean ${(input.captionGrammarAlignmentMean ?? 0).toFixed(2)} (alignment disclosed, priced inside gate only)`);

  // Stake intake binding (B17-B19) + generator cross-check.
  const intakeReady = input.intakeBindingReady ?? false;
  add('stake_intake_binding', 'hook', intakeReady ? 0 : -0.25,
    input.intakeBindingReady === undefined
      ? 'intake binding unmeasured — fail-closed penalty'
      : intakeReady
        ? `intake ${input.intakeStatus}, generator ${input.stakeHookGeneratorBinding}: stake CAN bind, but fixture hook itself is still generic (v2 cap stands, no bonus)`
        : `intake ${input.intakeStatus} (missing: ${(input.intakeMissingSlots ?? []).join(', ') || 'slots'}), generator ${input.stakeHookGeneratorBinding}: stake cannot reach frame one even via B16 generation`);

  // First-3s motion + B18/B19 geometry.
  const motionPass = input.firstThreeMotionPass ?? false;
  add('first_three_motion', 'hook', motionPass ? 0 : -0.2,
    `first-3s proxy ${input.firstThreeProxyScore ?? 'unmeasured'}/10, failing: ${(input.firstThreeFailingChecks ?? ['unmeasured']).join(', ') || 'none'}; triple-stake/stake-legibility failures already priced in v2 (delta 0), static scene 1 priced here`);
  const coverSafe = input.geometryCoverSafe ?? false;
  const zoneViolations = input.geometryCaptionZoneViolationCount ?? 1;
  add('layout_safe_zone_geometry', 'soundOff',
    -(coverSafe ? 0 : 0.5) - Math.min(0.5, 0.25 * zoneViolations),
    `geometry ${input.geometrySource ?? 'unmeasured — fail-closed'}; cover ${coverSafe ? 'inside grid band' : 'OUTSIDE/unmeasured'}, caption zone violations ${zoneViolations}; passing B19 zones earns no bonus`);

  // Batch 22B rapid-stack geometry: hard failure priced, pass earns
  // 0, absent read fails closed small. Visible-row cap and glyph
  // stress are disclosed in the reason at delta 0 (construction
  // assumption: fixture captions as labels).
  const rapidVerdict = input.rapidGeometryVerdict;
  add('rapid_stack_geometry', 'soundOff',
    rapidVerdict === 'fail' ? -0.5 : rapidVerdict === undefined ? -0.25 : 0,
    rapidVerdict === undefined
      ? 'rapid-stack geometry unmeasured — fail-closed penalty'
      : `${input.rapidGeometryDisclosure ?? 'rapid geometry read present'}; visible-row cap ${input.rapidVisibleRowCap ?? 'n/a'}, glyph-stress overflow labels ${input.rapidGlyphStressOverflowCount ?? 0} (disclosed, delta 0)`);

  // Failure floor: only non-duplicative guarantees priced.
  const floorFailing = input.floorFailingGuarantees ?? ['unmeasured'];
  const floorMap: Array<[string, PanelDimension, number]> = [
    ['captions_present', 'soundOff', -0.5],
    ['no_pure_black_long_scenes', 'night', -0.5],
    ['duration_band', 'voice', -0.3],
    ['stance_disclosed', 'voice', -0.3],
  ];
  let floorPriced = 0;
  for (const [id, dim, delta] of floorMap) {
    if (floorFailing.includes(id)) {
      add(`failure_floor:${id}`, dim, delta, `floor guarantee ${id} failing`);
      floorPriced += 1;
    }
  }
  add('failure_floor_disclosed', 'hook', 0,
    `floor failing: ${floorFailing.join(', ') || 'none'} (catastrophic: ${(input.floorCatastrophicGuarantees ?? []).join(', ') || 'none'}); scene-1-stake/no-BGM already capped in v2, loudness unmeasured disclosed not charged; ${floorPriced} non-duplicative guarantee(s) priced above`);

  // Sound plan: ducking unmeasured under a present bed.
  const duckPenalty = input.hasBgm && !(input.soundDuckMeasured ?? false) ? -0.3 : 0;
  add('sound_plan_ducking', 'sound', duckPenalty,
    `sound plan ${input.soundPlanPass ? 'pass' : `FAIL (${input.soundPlanIssueCount ?? '?'} issue(s))`}, cues on ${Math.round((input.soundCueShare ?? 0) * 100)}% of scenes (already in fundamentals, delta 0), ducking ${input.soundDuckMeasured ? 'measured' : 'UNMEASURED'} (${input.soundDuckingDisclosure ?? 'planned-ducking stack unmeasured'}), BPM ${input.soundBpmMeasured ? 'measured' : 'unmeasured (disclosed, delta 0)'}, SFX ${input.sfxPlanned ? 'plan-only, never credited as heard' : 'not planned'}`);

  // Stock licence-record honesty.
  const stockUnrecorded = input.stockLicenceUnrecordedShare ?? input.stockShare;
  add('stock_licence_unrecorded', 'originality', -0.3 * stockUnrecorded,
    `stock share ${stockUnrecorded.toFixed(2)} has no licence recorded in the fixture (rung states disclose it; disclosure earns nothing); originality flags ${(input.originalityFlagCodes ?? []).join(', ') || 'none'} already inside lint score (delta 0)`);

  // Disclosed zeros: quota + night card risk.
  add('quota_honesty', 'sound', 0,
    input.quotaDisclosure ?? 'quota read unmeasured; disclosed, never scored');
  add('night_designed_cards', 'night', 0,
    `designed-card share ${(input.designedCardShare ?? 0).toFixed(2)} (text/proof/placeholder) is a bright-surface risk; ${input.nightLuminanceDisclosure ?? 'night luminance unmeasured'}; bright share stays author-declared — disclosed, not scored, night remains weakest proxy`);

  const dimensions = { ...v2.dimensions };
  for (const adj of adjustments) {
    const current = dimensions[adj.dimension];
    if (current !== null && adj.delta !== 0) {
      dimensions[adj.dimension] = clampScore(current + adj.delta);
    }
  }
  const measured = PANEL_DIMENSIONS.map((dim) => dimensions[dim]);
  const overall = measured.some((value) => value === null)
    ? null
    : round1(measured.reduce((sum: number, v) => sum + (v as number), 0) / measured.length);
  const core = PANEL_DIMENSIONS.filter((dim) => dim !== 'night').map((dim) => dimensions[dim]);
  const coreExcludingNight = core.some((value) => value === null)
    ? null
    : round1(core.reduce((sum: number, v) => sum + (v as number), 0) / core.length);
  const v3Note = (dim: PanelDimension) =>
    adjustments
      .filter((adj) => adj.dimension === dim)
      .map((adj) => `[v3 ${adj.signal} ${adj.delta > 0 ? '+' : ''}${adj.delta.toFixed(2)}: ${adj.reason}]`)
      .join(' ');
  return {
    dimensions,
    overall,
    coreExcludingNight,
    v2Dimensions: v2.dimensions,
    v2Overall: v2.overall,
    v3Adjustments: adjustments,
    evidence: Object.fromEntries(
      PANEL_DIMENSIONS.map((dim) => [dim, `${v2.evidence[dim]} ${v3Note(dim)}`])
    ) as Record<PanelDimension, string>,
  };
}

/**
 * Batch 26 calibration anchors (binding, n=1 live evidence):
 * B26-1 No inflation by construction: v4 = v3 + penalties only, so
 *   every v4 dimension <= its v3 dimension on every cell, and v4 <=
 *   v2 transitively. Passing a gate/audit earns 0.
 * B26-2 Finance anchor unchanged: live overall 6.2 (hook 3, voice 7,
 *   originality 4, sound 6, sound-off 8, night 9). Finance v4 must
 *   stay <= 6.2 overall and at/below every live dimension.
 * B26-3 Each B21-B25 signal priced ONCE. Overlaps already priced
 *   (caption-gate coherence flags via grammar gate, invented-figure
 *   coherence flags via figure provenance, niche stake via intake
 *   binding, script rubric via stance/hook reads, approval
 *   completeness via its components, mode availability as a
 *   production route) are disclosed at delta 0, never double-charged
 *   and never credited.
 * B26-4 Unmeasured fails closed, small (B20-5): absent audio/frame
 *   evidence and absent hand-built-input signals pay a disclosed
 *   unmeasured penalty capped below measured-failure prices.
 * B26-5 Fixtures never claim live measurement: script/figure/
 *   grammar/niche reads are deterministic audits over fixture text;
 *   audio-hook and first-frame frame evidence do not exist in a
 *   fixture and read unmeasured, not pass.
 */
export const CALIBRATION_ANCHORS_B26 = deepFreeze({
  financeLiveOverall: 6.2,
  financeLiveDimensions: {
    hook: 3, voice: 7, originality: 4, sound: 6, soundOff: 8, night: 9,
  },
  v4NeverExceedsV3: true,
  label:
    'Batch 26 dry-proxy-v4 anchors (n=1 live finance; penalty-only ' +
    'wiring of B21-B25 machinery; movement vs v3 is recalibration).',
} as const);

/**
 * Proxy v4: v3 dimensions minus disclosed B21-B25 penalties.
 * Signal map (priced once each):
 * - script-gate payoff unpaid/partial -> hook (promise kept or not)
 * - script-visual coherence visual-flagged share -> originality
 *   (caption-gate / invented-figure flagged shares disclosed delta 0)
 * - figure provenance untraced/weak counts -> originality
 * - caption-grammar default-fallback selection -> soundOff
 *   (grammar blocking share itself already priced in v3)
 * - audio-hook audit verdict/presence -> sound
 * - first-frame hook-text read -> hook (safe-band/contrast/face
 *   unmeasured disclosed in approval completeness, delta 0)
 * - niche unresolved -> hook; resolved stake read disclosed delta 0
 *   (intake binding already prices stake reachability)
 * - script rubric, approval-audit completeness, mode availability:
 *   disclosed delta 0 (see B26-3)
 */
export function scoreDryFromAudits(input: DryAuditInputs): DryCellScore {
  if (!dryAuditInputsValid(input)) return unmeasuredDryScore();
  const v3 = scoreDryFromAuditsV3(input);
  const adjustments: DryV3Adjustment[] = [];
  const add = (
    signal: string,
    dimension: PanelDimension,
    delta: number,
    reason: string
  ) => adjustments.push({ signal, dimension, delta: Math.round(delta * 100) / 100, reason });

  // Script audit gate: payoff verdict priced; rubric disclosed.
  const payoff = input.scriptPayoffVerdict;
  add('script_gate_payoff', 'hook',
    payoff === undefined ? -0.25 : payoff === 'unpaid' ? -0.3 : payoff === 'partial' ? -0.15 : 0,
    payoff === undefined
      ? 'script audit gate unmeasured — fail-closed penalty'
      : `script gate ${input.scriptGateAgencyPassed ? 'agency-passed' : `agency-BLOCKED (${input.scriptGateBlockedCount ?? '?'} reason(s))`}, payoff ${payoff} (hook promise ${payoff === 'paid' ? 'paid in full, no bonus' : 'not paid in full'}); ${input.scriptGateDisclosure ?? ''}`);
  add('script_rubric_disclosed', 'voice', 0,
    input.scriptRubricTotal === undefined
      ? 'script dry rubric unmeasured; disclosed, never scored'
      : `script dry rubric ${input.scriptRubricTotal}/10 disclosed at delta 0: uncalibrated writing read overlapping stance/hook terms already priced — a bonus would be self-congratulation, a penalty would double-charge`);

  // Script-visual coherence: visual-flagged share priced once.
  const visualFlagged = input.scriptCoherenceVisualFlaggedShare;
  add('script_coherence_visual', 'originality',
    visualFlagged === undefined ? -0.3 : -0.6 * visualFlagged,
    visualFlagged === undefined
      ? 'script-visual coherence unmeasured — fail-closed penalty'
      : `coherence visual-flagged ${Math.round(visualFlagged * 100)}% of beats (spoken claim not shown/proved/honest-text); caption-gate flagged ${Math.round((input.scriptCoherenceCaptionFlaggedShare ?? 0) * 100)}% already priced via grammar gate and invented-figure flagged ${Math.round((input.scriptCoherenceFigureFlaggedShare ?? 0) * 100)}% via figure provenance (delta 0 here, priced once)`);

  // Figure provenance: untraced/ambiguous priced, weak small.
  const untraced = input.figureUntracedCount;
  const weak = input.figureWeakCount ?? 0;
  add('figure_provenance', 'originality',
    untraced === undefined
      ? -0.3
      : -(Math.min(0.6, 0.3 * untraced) + Math.min(0.2, 0.1 * weak)),
    untraced === undefined
      ? 'figure provenance unmeasured — fail-closed penalty'
      : `figure provenance ${input.figureVerdict}: traced ${input.figureTracedCount ?? 0}, structural ${input.figureStructuralCount ?? 0} (point count ${input.figurePointCountDeclared ?? 'none'} — ${input.figurePointCountSource ?? 'source undisclosed'}), weak ${weak}, untraced/ambiguous ${untraced}${(input.figureProblems ?? []).length ? `; ${(input.figureProblems ?? []).join(' | ')}` : ''}; traced figures earn no bonus`);

  // Caption grammar selection confidence (blocking share priced v3).
  const grammarConfidence = input.captionGrammarConfidence;
  add('caption_grammar_selection', 'soundOff',
    grammarConfidence === 'explicit' ? 0 : -0.2,
    grammarConfidence === undefined
      ? 'caption grammar selection confidence unmeasured — fail-closed penalty'
      : grammarConfidence === 'explicit'
        ? `caption grammar ${input.captionGrammarType} explicitly selected (${input.captionGrammarSelection ?? 'provenance disclosed'}); blocking share already priced in v3, explicit selection earns no bonus`
        : `caption grammar ${input.captionGrammarType} inherited by DEFAULT FALLBACK (${input.captionGrammarSelection ?? 'no signal matched'}) — budgets may not fit this content type`);

  // Audio-hook audit presence/verdict.
  const audioHook = input.audioHookVerdict;
  add('audio_hook_audit', 'sound',
    audioHook === 'pass' ? 0 : audioHook === 'warn' ? -0.15 : audioHook === 'fail' ? -0.4 : -0.2,
    audioHook === undefined
      ? 'audio-hook audit unmeasured — fail-closed penalty'
      : audioHook === 'unmeasured'
        ? 'audio-hook audit UNMEASURED: fixture carries no rendered mix/onset evidence (dead air, first word, BGM masking unread) — fail-closed small, never a pass; distinct from v3 ducking-unmeasured read'
        : `audio-hook audit ${audioHook} on supplied evidence; pass earns no bonus`);

  // First-frame hook-text read (frame evidence disclosed elsewhere).
  const hookText = input.firstFrameHookTextStatus;
  add('first_frame_hook_text', 'hook',
    hookText === 'pass' ? 0 : hookText === 'warn' ? -0.15 : hookText === 'fail' ? -0.4 : -0.2,
    hookText === undefined
      ? 'first-frame audit unmeasured — fail-closed penalty'
      : `first-frame audit ${input.firstFrameVerdict ?? 'unmeasured'}, hook-text read ${hookText} (frame-0 glance budget over fixture hook text); safe-band/contrast/face unmeasured in fixture, disclosed in approval completeness at delta 0 (geometry already priced in v3, face/action absence in creator/binding reads)`);

  // Niche stake read: unresolved fails closed; resolved disclosed.
  add('niche_stake_read', 'hook',
    input.nicheResolvedId === undefined || input.nicheResolvedId === null ? -0.2 : 0,
    input.nicheResolvedId === undefined
      ? 'niche stake read unmeasured — fail-closed penalty'
      : `${input.nicheStakeDisclosure ?? 'niche read present'}; stake reachability already priced via intake binding in v3 (delta 0 when resolved, priced once)`);

  // Disclosed zeros: approval completeness + mode availability.
  add('approval_audit_completeness', 'originality', 0,
    input.approvalAuditDisclosure ??
      'approval-audit completeness unmeasured; disclosed, components priced once, never double-charged');
  add('mode_availability', 'originality', 0,
    input.modeAvailabilityDisclosure ??
      'mode availability unmeasured; disclosed delta 0 (production route, not per-reel quality)');

  const dimensions = { ...v3.dimensions };
  for (const adj of adjustments) {
    const current = dimensions[adj.dimension];
    if (current !== null && adj.delta !== 0) {
      dimensions[adj.dimension] = clampScore(current + adj.delta);
    }
  }
  const measured = PANEL_DIMENSIONS.map((dim) => dimensions[dim]);
  const overall = measured.some((value) => value === null)
    ? null
    : round1(measured.reduce((sum: number, v) => sum + (v as number), 0) / measured.length);
  const core = PANEL_DIMENSIONS.filter((dim) => dim !== 'night').map((dim) => dimensions[dim]);
  const coreExcludingNight = core.some((value) => value === null)
    ? null
    : round1(core.reduce((sum: number, v) => sum + (v as number), 0) / core.length);
  const v4Note = (dim: PanelDimension) =>
    adjustments
      .filter((adj) => adj.dimension === dim)
      .map((adj) => `[v4 ${adj.signal} ${adj.delta > 0 ? '+' : ''}${adj.delta.toFixed(2)}: ${adj.reason}]`)
      .join(' ');
  return {
    dimensions,
    overall,
    coreExcludingNight,
    v2Dimensions: v3.v2Dimensions,
    v2Overall: v3.v2Overall,
    v3Adjustments: v3.v3Adjustments,
    v3Dimensions: v3.dimensions,
    v3Overall: v3.overall,
    v4Adjustments: adjustments,
    evidence: Object.fromEntries(
      PANEL_DIMENSIONS.map((dim) => [dim, `${v3.evidence[dim]} ${v4Note(dim)}`])
    ) as Record<PanelDimension, string>,
  };
}

// ---------------------------------------------------------------------------
// Panel statistics (shared by dry proxy and live reporting).
// ---------------------------------------------------------------------------

export interface PanelScoreEntry {
  cellId: string;
  overall: number | null;
  dimensions: DimensionScores;
}

export interface PanelStats {
  completeCells: number;
  incompleteCellIds: string[];
  /** Mean overall over complete cells; null when none complete. */
  average: number | null;
  /** Worst quartile: ceil(n/4) lowest complete cells (n=8 -> worst 2). */
  worstQuartile: { count: number; cellIds: string[]; average: number | null };
  perDimensionAverages: Record<
    PanelDimension,
    { average: number | null; measuredCells: number }
  >;
  /** Dimensions ranked weakest-first by average, with gap to target low. */
  weakestLinks: Array<{
    dimension: PanelDimension;
    average: number | null;
    gapToTargetLow: number | null;
    /** Cells scoring under 5 on this dimension (the drag, named). */
    cellsUnder5: string[];
  }>;
  /** Cells ranked weakest-first by overall (complete cells only). */
  cellsWeakestFirst: Array<{ cellId: string; overall: number }>;
  gapToTargetLow: number | null;
}

export function mean(values: readonly number[]): number | null {
  // Batch 54: forged scores outside finite 0-10 read unmeasured,
  // never averaged into a panel number.
  if (!Array.isArray(values) || values.length === 0
    || values.some((v) => !validScore(v))) return null;
  return round1(values.reduce((sum, value) => sum + value, 0) / values.length);
}

/** Worst-quartile average: ceil(n/4) lowest values (8 cells -> worst 2). */
export function worstQuartileAverage(values: readonly number[]): {
  count: number;
  average: number | null;
} {
  if (!Array.isArray(values) || values.length === 0
    || values.some((v) => !validScore(v))) return { count: 0, average: null };
  const sorted = [...values].sort((a, b) => a - b);
  const count = Math.max(1, Math.ceil(sorted.length / 4));
  return { count, average: mean(sorted.slice(0, count)) };
}

export function summarisePanelScores(
  rawEntries: readonly PanelScoreEntry[]
): PanelStats {
  // Batch 54: forged entries (overall/dimensions outside finite
  // 0-10, unsafe ids) read incomplete/unmeasured, never averaged.
  const entries: PanelScoreEntry[] = (Array.isArray(rawEntries) ? rawEntries : [])
    .map((raw) => {
      const entry = (isRec(raw) ? raw : {}) as Partial<PanelScoreEntry>;
      const dims: Record<string, unknown> = isRec(entry.dimensions) ? entry.dimensions : {};
      return {
        cellId: safeCellId(entry.cellId),
        overall: validScore(entry.overall) ? entry.overall : null,
        dimensions: Object.fromEntries(
          PANEL_DIMENSIONS.map((dim) => [
            dim, validScore(dims[dim]) ? dims[dim] : null,
          ]),
        ) as DimensionScores,
      };
    });
  // Batch 67 owner fix (batch66 hunt #4): 8 copies of one cell
  // read as a complete 10/10 panel. Distinct cells only: a
  // duplicated cellId is corrupt and reads incomplete, entries
  // are de-duplicated before any average, and a complete cell
  // needs every dimension measured with an overall consistent
  // with them (forged overall alone never completes a cell).
  const idCounts = new Map<string, number>();
  for (const e of entries) idCounts.set(e.cellId, (idCounts.get(e.cellId) ?? 0) + 1);
  const distinctEntries = [...new Map(entries.map((e) => [e.cellId, e])).values()]
    .map((e) => {
      const dims = PANEL_DIMENSIONS.map((d) => e.dimensions[d]);
      const consistent = e.overall !== null
        && dims.every((v) => v !== null)
        && Math.abs(e.overall
          - dims.reduce((a: number, v) => a + (v as number), 0) / dims.length) <= 1.5;
      return (idCounts.get(e.cellId) ?? 0) > 1 || !consistent
        ? { ...e, overall: null } : e;
    });
  entries.length = 0;
  entries.push(...distinctEntries);
  const complete = entries.filter(
    (entry): entry is PanelScoreEntry & { overall: number } =>
      entry.overall !== null
  );
  const average = mean(complete.map((entry) => entry.overall));
  const worst = worstQuartileAverage(complete.map((entry) => entry.overall));
  const cellsWeakestFirst = complete
    .map((entry) => ({ cellId: entry.cellId, overall: entry.overall }))
    .sort((a, b) => a.overall - b.overall);

  const perDimensionAverages = Object.fromEntries(
    PANEL_DIMENSIONS.map((dim) => {
      const values = entries
        .map((entry) => entry.dimensions[dim])
        .filter((value): value is number => value !== null);
      return [dim, { average: mean(values), measuredCells: values.length }];
    })
  ) as PanelStats['perDimensionAverages'];

  const weakestLinks = PANEL_DIMENSIONS.map((dim) => {
    const dimAverage = perDimensionAverages[dim].average;
    return {
      dimension: dim,
      average: dimAverage,
      gapToTargetLow:
        dimAverage === null ? null : round1(PANEL_TARGET.low - dimAverage),
      cellsUnder5: entries
        .filter((entry) => {
          const value = entry.dimensions[dim];
          return value !== null && value < 5;
        })
        .map((entry) => entry.cellId),
    };
  }).sort(
    (a, b) => (a.average ?? Number.POSITIVE_INFINITY) - (b.average ?? Number.POSITIVE_INFINITY)
  );

  return {
    completeCells: complete.length,
    incompleteCellIds: entries
      .filter((entry) => entry.overall === null)
      .map((entry) => entry.cellId),
    average,
    worstQuartile: {
      count: worst.count,
      cellIds: cellsWeakestFirst.slice(0, worst.count).map((cell) => cell.cellId),
      average: worst.average,
    },
    perDimensionAverages,
    weakestLinks,
    cellsWeakestFirst,
    gapToTargetLow: average === null ? null : round1(PANEL_TARGET.low - average),
  };
}

// ---------------------------------------------------------------------------
// Dry panel run + report.
// ---------------------------------------------------------------------------

export interface DryPanelCellResult {
  cellId: string;
  label: string;
  voiceMode: PanelVoiceMode;
  auditInputs: DryAuditInputs;
  score: DryCellScore;
}

export interface DryPanelReport {
  kind: 'dry_proxy';
  isLive: false;
  panelVersion: string;
  /** Batch 16A dry scoring version; cross-version movement is recalibration. */
  dryScoringVersion: string;
  label: string;
  cells: DryPanelCellResult[];
  stats: PanelStats;
  coreExcludingNightAverage: number | null;
}

export function runDryPanel(
  cells: readonly PanelCell[] = AVERAGE_PANEL_CELLS
): DryPanelReport {
  // Batch 54: forged/partial cells produce an empty unmeasured
  // report, never a partial average over the surviving cells.
  const cellShapeOk = (cell: unknown): cell is PanelCell =>
    isRec(cell) && safeCellId(cell.id) !== 'withheld-cell'
    && typeof cell.label === 'string' && !unsafeText(cell.label)
    && isRec(cell.currentTypical)
    && typeof cell.currentTypical.hook === 'string'
    && Array.isArray(cell.currentTypical.scenes)
    && cell.currentTypical.scenes.length > 0;
  const safeCells = Array.isArray(cells) && cells.length > 0
    && cells.every(cellShapeOk)
    && new Set(cells.map((c) => (c as PanelCell).id)).size === cells.length
    ? cells : [];
  const results = safeCells.map((cell) => {
    const auditInputs = collectDryAuditInputs(cell);
    return {
      cellId: cell.id,
      label: cell.label,
      voiceMode: cell.currentTypical.voiceMode,
      auditInputs,
      score: scoreDryFromAudits(auditInputs),
    };
  });
  return {
    kind: 'dry_proxy',
    isLive: false,
    panelVersion: PANEL_VERSION,
    dryScoringVersion: DRY_SCORING_VERSION,
    label: DRY_PROXY_LABEL,
    cells: results,
    stats: summarisePanelScores(
      results.map((result) => ({
        cellId: result.cellId,
        overall: result.score.overall,
        dimensions: result.score.dimensions,
      }))
    ),
    coreExcludingNightAverage: mean(
      results
        .map((result) => result.score.coreExcludingNight)
        .filter((value): value is number => value !== null)
    ),
  };
}

/**
 * Batch 20 adversarial problem hunt over panel/audits, ranked for
 * batch 21. Each item was observed on the current fixtures/audits,
 * not hypothesised; severity = damage to measurement honesty first,
 * reel quality second.
 */
export const BATCH20_PROBLEM_HUNT: readonly string[] = deepFreeze([
  '1. Fixture gaming / repair invisibility: fixtures are hand-written clean-ish scripts; real runs pass through caption/stance/first-second repair loops, so a fixture caption the grammar gate BLOCKS (7/8 cells) would in production be repaired or disclosed — v3 prices the unrepaired state. Conversely fixtures never suffer provider truncation, STT drift, or sourcing failure, so dry scores flatter real-run failure modes the audits cannot see. Fix: panel v2 fixtures sampled from real run records (incl. failures), not authored.',
  '2. Caption grammar mis-selection: fitness-list selects talking_head_finance grammar (selectCaptionGrammar has no fitness/coaching pattern; "mistake list" misses the list regex), so its gate read uses finance budgets. Any niche outside the regex set silently inherits finance grammar — audit blind spot in production too, not just panel. Related: travel_cinematic is title_only, so noun-label captions that block in every other grammar pass travel untouched (verified batch 20: breaking all travel captions to noun labels does not raise its blocking share).',
  '3. Geometry self-certification: v3 geometry is measureRenderGeometry in STANDARD caption mode for all cells; rapid-list stack geometry (finance/fitness/business shapes) is unmeasured, and ass_layout boxes are renderer inputs, not pixels — B19 zones pass by construction. A layout regression in rapid mode or real glyph overflow would not move this panel.',
  '4. Night is author-declared: brightVisual flags are fixture assertions; designed cards (proof/text) are unflagged bright surfaces and no luminance is read. Night 8.0 avg is the least-measured dimension and still lifts every overall ~0.5 over core — core-ex-night must stay the headline companion.',
  '5. Sound credits plan fiction in v2 base: fundamentals awards +3 for sfxPlanned although rendered SFX do not exist (plan text only), and BGM presence is credited with ducking/BPM/LUFS all unmeasured. v3 charges only -0.3 ducking-unmeasured to avoid breaking the finance anchor; the base formula still over-credits planned sound for BGM cells (sound 6.8 dry vs no live BGM-cell evidence).',
  '6. Intake binding is detail-shape, not hook quality: 4/8 fixture details bind (finance/fitness/tech/business) yet every fixture hook is generic and capped — binding-ready earns 0 by design, so panel cannot distinguish "machinery ready, script unused" from "machinery absent" in the score, only in evidence text. Live proof (generated stake hook shipped) is the missing read.',
  '7. Dimension caps compress the top: unbound hook cap 3.2, TTS voice cap 5.5, no-BGM sound cap 6.5, clamp floor 1.0 — originality/hook cells pile near caps/floors, so real improvement inside a capped band (e.g. hook 2.0->3.0 quality) may not move the proxy, and comedy/education hook 1.9 is penalty-stacked (intake+motion) on an already-capped base. Movement <0.3/cell is noise, as live.',
  '8. Double-count residue: captionLint flags (v2) and grammar gate (v3) overlap on object-label/fragment captions; stock share is charged in v2 (x1.2) and again licence-unrecorded (x0.3) in v3. Both overlaps are disclosed and bounded, but a cleaner v4 would price each caption/stock defect once from a single audit.',
  '9. Quota cannot be scored: B18/B19 denial honesty changes whether vision/repairs/TTS run, hence live quality, but any per-cell quota penalty in a dry fixture score would be invented. Panel reports quota as disclosure only; the live panel must record actual lane spend/denials per cell or quota effects stay invisible.',
  '10. n=1 anchor fragility: all calibration rests on one finance live run (6.2) plus in-app average 4.2-4.5 of unknown composition. Seven cells have zero live evidence; their v3 penalties assume finance-shaped failure. First live panel (2 cells/day, runbook) outranks any further proxy tuning.',
]);

const fmt = (value: number | null) => (value === null ? '  n/a' : value.toFixed(1).padStart(5));

export function formatDryPanelReport(report: DryPanelReport): string {
  // Forged/null report: static DRY unmeasured text, never a throw
  // and never an echo of forged cell/label text.
  const r = report as unknown;
  const cellOk = (c: unknown): boolean => isRec(c)
    && safeCellId(c.cellId) !== 'withheld-cell'
    && (c.voiceMode === 'human_take' || c.voiceMode === 'tts')
    && isRec(c.score) && isRec(c.score.dimensions)
    && PANEL_DIMENSIONS.every((d) => {
      const v = (c.score as Record<string, unknown>).dimensions as Record<string, unknown>;
      return v[d] === null || validScore(v[d]);
    })
    && isRec(c.auditInputs);
  if (!isRec(r) || r.kind !== 'dry_proxy' || r.isLive !== false
    || typeof r.panelVersion !== 'string'
    || !/^[a-z0-9][a-z0-9-]{0,80}$/.test(r.panelVersion)
    || typeof r.dryScoringVersion !== 'string'
    || !/^[a-z0-9][a-z0-9-]{0,80}$/.test(r.dryScoringVersion)
    || typeof r.label !== 'string' || !Array.isArray(r.cells)
    || r.cells.length > 16 || !r.cells.every(cellOk)
    || new Set(r.cells.map((c) => (c as Record<string, unknown>).cellId)).size !== r.cells.length
    || !isRec(r.stats)) {
    return 'Average panel — DRY run unmeasured: report corrupt/forged, no score quoted. '
      + DRY_PROXY_LABEL;
  }
  try {
    return formatDryPanelReportInner(report);
  } catch {
    return 'Average panel — DRY run unmeasured: report corrupt/forged, no score quoted. '
      + DRY_PROXY_LABEL;
  }
}

function formatDryPanelReportInner(report: DryPanelReport): string {
  const lines: string[] = [];
  lines.push(
    `Average panel — DRY run (${report.panelVersion}, scoring ${report.dryScoringVersion})`
  );
  lines.push(report.label);
  lines.push(
    'Buyer-detail fixtures are test-supplied inventions, not real buyers. ' +
      'Voice mode is fixed per cell (human take vs TTS) and labelled.'
  );
  lines.push('');
  lines.push(
    'cell              voice       hook voice orig sound s-off night | overall core-ex-night'
  );
  for (const cell of report.cells) {
    const d = cell.score.dimensions;
    lines.push(
      `${cell.cellId.padEnd(17)} ${cell.voiceMode.padEnd(11)} ${fmt(d.hook)} ${fmt(d.voice)} ${fmt(d.originality)} ${fmt(d.sound)} ${fmt(d.soundOff)} ${fmt(d.night)} | ${fmt(cell.score.overall)} ${fmt(cell.score.coreExcludingNight)}`
    );
  }
  const stats = report.stats;
  lines.push('');
  lines.push(
    `Panel average (dry proxy): ${stats.average ?? 'n/a'} / 10 over ${stats.completeCells} complete cells` +
      (stats.incompleteCellIds.length
        ? `; incomplete: ${stats.incompleteCellIds.join(', ')}`
        : '')
  );
  lines.push(
    `Core average excluding night (dry proxy): ${report.coreExcludingNightAverage ?? 'n/a'} / 10`
  );
  lines.push(
    `Worst quartile (worst ${stats.worstQuartile.count}): ${stats.worstQuartile.average ?? 'n/a'} / 10 — ${stats.worstQuartile.cellIds.join(', ') || 'none'}`
  );
  lines.push(
    `Target average ${PANEL_TARGET.low}-${PANEL_TARGET.high}/10; dry gap to ${PANEL_TARGET.low}: ${stats.gapToTargetLow ?? 'n/a'} (live panel decides, not this proxy)`
  );
  lines.push('');
  lines.push('Per-dimension averages (dry proxy), weakest first:');
  for (const link of stats.weakestLinks) {
    lines.push(
      `  ${PANEL_DIMENSION_SPECS[link.dimension].label.padEnd(24)} ${link.average ?? 'n/a'}  gap to ${PANEL_TARGET.low}: ${link.gapToTargetLow ?? 'n/a'}` +
        (link.cellsUnder5.length
          ? `  under 5: ${link.cellsUnder5.join(', ')}`
          : '')
    );
  }
  lines.push('');
  lines.push('Cells weakest first (dry proxy):');
  for (const cell of stats.cellsWeakestFirst) {
    lines.push(`  ${cell.cellId.padEnd(17)} ${cell.overall.toFixed(1)}`);
  }
  lines.push('');
  lines.push('Batch-16 wired signals (dry audit reads, not judge scores):');
  const boundCells = report.cells.filter((c) => c.auditInputs.hookBindingBound);
  lines.push(
    `  hook scene-1 binding: ${boundCells.length}/${report.cells.length} cells bound` +
      (boundCells.length < report.cells.length
        ? ' — unbound cells earn no binding credit and hook is capped (generic hook, live hook 3 anchor); fallback disclosed per cell below'
        : '')
  );
  for (const cell of report.cells) {
    const a = cell.auditInputs;
    lines.push(
      `  ${cell.cellId.padEnd(17)} binding ${a.hookBindingChannelsBound}/3 (${a.hookBindingBound ? 'bound' : `unbound ${a.hookBindingUnbound.join('/')}, fallback ${a.hookBindingFallback}`}), ` +
        `stance-density ${(a.stanceDensityVerdictRatio * 100).toFixed(0)}% verdicts (strong ${(a.stanceDensityStrongRatio * 100).toFixed(0)}%, floor ${a.stanceDensityFloorMet ? 'met' : 'missed'}), ` +
        `voice proxy ${a.voiceProxyScore === null ? 'n/a human' : `${a.voiceProxyScore}/100 penalty-only`}, ` +
        `caption gate ${a.captionFlagCount} flag(s)/${a.captionGateBlockingCount} blocking, ` +
        `licence-unknown share ${a.sourcingLicenceUnknownShare.toFixed(2)}`
    );
  }
  lines.push(
    `  calibration: finance dry must stay <= ${CALIBRATION_ANCHORS_B16.financeDryOverallMax} (B11/B12 live, n=1); ` +
      'movement vs B15 dry (5.0 avg / 4.4 core / 4.6 worst quartile, finance 5.6) is measurement recalibration, not reel change.'
  );
  // Batch 20 proxy v3: v2 side-by-side + signal-by-signal movement.
  const v2Entries = report.cells.map((cell) => ({
    cellId: cell.cellId,
    overall: cell.score.v2Overall ?? null,
    dimensions: cell.score.v2Dimensions ?? cell.score.dimensions,
  }));
  const v2Stats = summarisePanelScores(v2Entries);
  const v3Entries = report.cells.map((cell) => ({
    cellId: cell.cellId,
    overall: cell.score.v3Overall ?? null,
    dimensions: cell.score.v3Dimensions ?? cell.score.dimensions,
  }));
  const v3Stats = summarisePanelScores(v3Entries);
  const coreOf = (dims: DimensionScores | undefined) => {
    if (!dims) return null;
    const vals = PANEL_DIMENSIONS.filter((d) => d !== 'night').map((d) => dims[d]);
    return vals.some((v) => v === null)
      ? null
      : round1(vals.reduce((s: number, v) => s + (v as number), 0) / vals.length);
  };
  const v3Core = mean(
    report.cells.map((cell) => coreOf(cell.score.v3Dimensions)).filter((v): v is number => v !== null)
  );
  const v2Core = mean(
    report.cells.map((cell) => {
      const dims = cell.score.v2Dimensions;
      if (!dims) return null;
      const vals = PANEL_DIMENSIONS.filter((d) => d !== 'night').map((d) => dims[d]);
      return vals.some((v) => v === null)
        ? null
        : round1(vals.reduce((s: number, v) => s + (v as number), 0) / vals.length);
    }).filter((v): v is number => v !== null)
  );
  lines.push('');
  lines.push(
    `Batch-20 proxy v3 vs v2 (${DRY_SCORING_VERSION_V2}), same fixtures: ` +
      `avg ${v2Stats.average ?? 'n/a'} -> ${v3Stats.average ?? 'n/a'}, ` +
      `core ex-night ${v2Core ?? 'n/a'} -> ${v3Core ?? 'n/a'}, ` +
      `worst quartile ${v2Stats.worstQuartile.average ?? 'n/a'} -> ${v3Stats.worstQuartile.average ?? 'n/a'}. ` +
      'Penalty-only wiring: no cell or dimension inflated; movement is recalibration (B14-B19 machinery now read), not reel change.'
  );
  lines.push(
    'Per-dimension v2 -> v3: ' +
      PANEL_DIMENSIONS.map(
        (dim) =>
          `${dim} ${v2Stats.perDimensionAverages[dim].average ?? 'n/a'} -> ${v3Stats.perDimensionAverages[dim].average ?? 'n/a'}`
      ).join(', ')
  );
  for (const cell of report.cells) {
    const priced = (cell.score.v3Adjustments ?? []).filter((adj) => adj.delta !== 0);
    lines.push(
      `  ${cell.cellId.padEnd(17)} overall v2 ${cell.score.v2Overall ?? 'n/a'} -> v3 ${cell.score.v3Overall ?? 'n/a'}; ` +
        (priced.length
          ? priced
              .map((adj) => `${adj.signal} ${adj.dimension} ${adj.delta.toFixed(2)}`)
              .join('; ')
          : 'no priced v3 penalty')
    );
    const a = cell.auditInputs;
    lines.push(
      `  ${''.padEnd(17)} grammar ${a.captionGrammarType} blocking ${Math.round((a.captionGrammarBlockingShare ?? 0) * 100)}% scenes, ` +
        `intake ${a.intakeStatus} (generator ${a.stakeHookGeneratorBinding}), first-3s ${a.firstThreeProxyScore}/10 failing ${(a.firstThreeFailingChecks ?? []).join('/') || 'none'}, ` +
        `geometry cover ${a.geometryCoverSafe ? 'safe' : 'UNSAFE'} zone-violations ${a.geometryCaptionZoneViolationCount}, ` +
        `floor failing ${(a.floorFailingGuarantees ?? []).join('/') || 'none'}, sound-plan ${a.soundPlanPass ? 'pass' : 'FAIL'} duck/BPM unmeasured, quota dry 0 calls (live est. ${a.quotaLiveCallsEstimate}, lanes ${(a.quotaLanesNeeded ?? []).join('/')})`
    );
  }
  lines.push(
    `  anchors: finance v3 overall ${report.cells[0]?.score.v3Overall ?? 'n/a'} <= live ${CALIBRATION_ANCHORS_B20.financeLiveOverall} (hook/voice/orig/sound/s-off/night live 3/7/4/6/8/9, n=1); ` +
      'in-app average 4.2-4.5 is a different population (app defaults, unrecorded topics) and is not claimed to have moved.'
  );
  // Batch 26 proxy v4: v3 side-by-side + signal-by-signal movement.
  lines.push('');
  lines.push(
    `Batch-26 proxy v4 vs v3 (${DRY_SCORING_VERSION_V3}), same fixtures: ` +
      `avg ${v3Stats.average ?? 'n/a'} -> ${stats.average ?? 'n/a'}, ` +
      `core ex-night ${v3Core ?? 'n/a'} -> ${report.coreExcludingNightAverage ?? 'n/a'}, ` +
      `worst quartile ${v3Stats.worstQuartile.average ?? 'n/a'} -> ${stats.worstQuartile.average ?? 'n/a'}. ` +
      'Penalty-only wiring of B21-B25 machinery (script gate, figure provenance, caption-grammar selection, ' +
      'audio-hook/first-frame presence, approval completeness, mode availability, niche stake): ' +
      'no cell or dimension inflated; movement is recalibration, not reel change. ' +
      'Fixtures claim no live measurement: audio/frame evidence is unmeasured, not pass.'
  );
  lines.push(
    'Per-dimension v3 -> v4: ' +
      PANEL_DIMENSIONS.map(
        (dim) =>
          `${dim} ${v3Stats.perDimensionAverages[dim].average ?? 'n/a'} -> ${stats.perDimensionAverages[dim].average ?? 'n/a'}`
      ).join(', ')
  );
  for (const cell of report.cells) {
    const priced = (cell.score.v4Adjustments ?? []).filter((adj) => adj.delta !== 0);
    lines.push(
      `  ${cell.cellId.padEnd(17)} overall v3 ${cell.score.v3Overall ?? 'n/a'} -> v4 ${cell.score.overall ?? 'n/a'}; ` +
        (priced.length
          ? priced
              .map((adj) => `${adj.signal} ${adj.dimension} ${adj.delta.toFixed(2)}`)
              .join('; ')
          : 'no priced v4 penalty')
    );
    const a = cell.auditInputs;
    lines.push(
      `  ${''.padEnd(17)} script gate ${a.scriptGateAgencyPassed ? 'passed' : `BLOCKED (${a.scriptGateBlockedCount} reasons)`} payoff ${a.scriptPayoffVerdict} rubric ${a.scriptRubricTotal}/10 disclosed, ` +
        `coherence visual-flagged ${Math.round((a.scriptCoherenceVisualFlaggedShare ?? 0) * 100)}%, figures ${a.figureVerdict} (untraced ${a.figureUntracedCount}, weak ${a.figureWeakCount}, structural ${a.figureStructuralCount}), ` +
        `grammar selection ${a.captionGrammarConfidence}, audio-hook ${a.audioHookVerdict}, first-frame ${a.firstFrameVerdict} (hook text ${a.firstFrameHookTextStatus}), ` +
        `approval completeness ${a.approvalMeasuredCount}/${a.approvalTotalCount}, mode entry ${a.modeEntryPresent ? 'present' : 'absent (disclosed delta 0)'}, ` +
        `niche ${a.nicheResolvedId ?? 'UNRESOLVED'} stake ${a.nicheStakeHasStake === null || a.nicheStakeHasStake === undefined ? 'unmeasured' : a.nicheStakeHasStake ? 'present' : `missing ${(a.nicheStakeMissing ?? []).join('/')}`}`
    );
  }
  lines.push(
    `  anchors: finance v4 overall ${report.cells[0]?.score.overall ?? 'n/a'} <= live ${CALIBRATION_ANCHORS_B26.financeLiveOverall} and every finance dimension at/below its live counterpart (3/7/4/6/8/9, n=1); ` +
      'v4 <= v3 every dimension by construction (penalty-only).'
  );
  lines.push('');
  lines.push('Batch-20 problem hunt, ranked for batch 21 (adversarial, observed on fixtures/audits):');
  for (const problem of BATCH20_PROBLEM_HUNT) lines.push(`  ${problem}`);
  lines.push('');
  lines.push(
    'Next step is the LIVE panel on fresh quota days (see LIVE_PANEL_SPEC): ' +
      '2 cells/day x ~7-8 calls, 4 days, reserve untouched (docs/LIVE_PANEL_RUNBOOK.md). No live score is claimed here.'
  );
  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// Live panel spec: quota, rotation, comparability, reporting.
// ---------------------------------------------------------------------------

export const LIVE_PANEL_SPEC = deepFreeze({
  panelVersion: PANEL_VERSION,
  label: LIVE_PANEL_LABEL,
  target: PANEL_TARGET,
  quotaPerCell: {
    totalCalls: 8,
    breakdown: [
      { stage: 'grounding', calls: 1, note: 'stage-1 grounding (estimate; B18 runbook)' },
      { stage: 'generation', calls: 1, note: 'script generation for the fixed fixture topic/detail' },
      { stage: 'tts', calls: 1, note: 'TTS cells only; human-take cells ~7 total (estimate)' },
      { stage: 'critique', calls: 1, note: 'stranger critique producing the six sub-scores' },
      { stage: 'stt', calls: 1, note: 'ears/STT transcript read of the rendered voice' },
      { stage: 'premiseVision', calls: 1, note: 'premise/hook visual verification (quota-first, B11)' },
      { stage: 'eyesVision', calls: 1, note: 'eyes frame review (estimate)' },
      { stage: 'stockVision', calls: 1, note: 'stock relevance vision (estimate)' },
    ],
    repairs:
      'Repair calls (stance / first-second / originality) are NOT in the 8. They may only spend the day slack below, under the existing allocation caps (B13: stance 2 / first-second 1 / originality 1, reserves protected); every repair grant/skip is recorded per cell. A cell that needs more than the slack finishes disclosed, not by raiding the reserve.',
  },
  quotaDay: {
    sharedDailyCap: 20,
    protectedReserve: 2,
    usableForPanel: 16,
    slackForRepairsOrOneRetry: 2,
    cellsPerDay: 2,
    panelDays: 4,
    totalPanelCalls: 64,
    competingConsumers:
      'Technique sweep (~10:12 IST) and ML distillation (~11:18 IST) share the same 20/day ledger (B11-B13). Panel days run the panel FIRST, before those crons, or the crons are deferred that day — never let them eat the panel budget and then report a partial panel as an average.',
  },
  rotation: [
    {
      day: 1,
      cellIds: ['finance-verdict', 'fitness-list'],
      calls: 16,
      note: 'Finance first: it is the only cell with a live baseline (B11/B12 6.2) to sanity-check the day.',
    },
    {
      day: 2,
      cellIds: ['food', 'tech-demo'],
      calls: 16,
      note: 'Same engine build as day 1. If the engine changes between days, the panel is invalid and restarts — do not average across builds.',
    },
    { day: 3, cellIds: ['education', 'comedy'], calls: 16, note: 'Same build; reserve untouched.' },
    { day: 4, cellIds: ['business', 'travel'], calls: 16, note: 'Same build; reserve untouched.' },
  ],
  comparabilityRules: [
    'Same panel version, same 8 fixtures: topic, format, buyer-detail fixture (test-supplied, labelled in every run record), and expected dimensions unchanged.',
    'Voice mode fixed per cell as fixtured (human take vs TTS labelled in the table). A human-take variant of a TTS cell is a NEW panel version, never pooled with this one.',
    'Same provider/model and critique prompt for all 8 cells; record model, ledger spend per cell, and repair grants/skips.',
    'Creator material: supply the same shot-list takes per cell across panel versions, or record creator share per cell (0/6 in all runs to date) — a cell that gains creator footage is a changed input, disclosed, not a silent improvement.',
    'A failed/incomplete cell (timeout, 429, missing critique) is rerun as the SAME cell on the next quota day. It is never scored zero, never replaced by its dry proxy, and the panel average is not reported until all 8 cells complete (a partial average may be shown only labelled partial with n stated).',
    'n=1 per cell per panel: script variance confounds (B12 note). Movement under ~0.5 on a cell is noise until repeated; the panel average and worst quartile are the headline, not any single cell.',
    'Licence honesty unchanged: premise/meme/stock shares recorded per cell; licence-unknown material never upgraded by a good score.',
    'Human approval gate stays on; nothing auto-publishes; panel reels are measurement artefacts, not buyer deliverables.',
  ],
  reportingFormat: [
    'Headline: panel average (live, n=8) and worst-quartile average (worst 2 cells), each vs the 8-9 target and vs the previous panel version.',
    'Per-cell table: cell | voice mode | hook voice originality sound sound-off night | overall | creator share | ledger calls. Same column order as the dry report.',
    'Per-dimension averages weakest-first with gap to 8 and cells under 5 named — the weakest link is the next batch\u2019s brief.',
    'Core average excluding night alongside the headline (night/sound-off strength must not mask hook/originality).',
    'Disclosures: incomplete/rerun cells, repair spend, 429s, licence-unknown shares, test-supplied detail label.',
  ],
} as const);

/** Sanity: rotation covers every cell exactly once within the quota day. */
export function validateLivePanelSpec(
  cells: readonly PanelCell[] = AVERAGE_PANEL_CELLS
): string[] {
  const issues: string[] = [];
  const rotated = LIVE_PANEL_SPEC.rotation.flatMap((day) => [...day.cellIds]);
  if (!Array.isArray(cells) || cells.length === 0) {
    issues.push('panel cells missing — live rotation cannot be validated');
  }
  const cellIds = (Array.isArray(cells) ? cells : [])
    .map((cell) => safeCellId(isRec(cell) ? cell.id : undefined));
  for (const id of cellIds) {
    if (rotated.filter((rotatedId) => rotatedId === id).length !== 1) {
      issues.push(`cell ${id} must appear exactly once in the live rotation`);
    }
  }
  for (const day of LIVE_PANEL_SPEC.rotation) {
    const calls = day.cellIds.length * LIVE_PANEL_SPEC.quotaPerCell.totalCalls;
    if (calls !== day.calls) {
      issues.push(`day ${day.day}: rotation calls ${day.calls} != ${calls} computed`);
    }
    if (
      calls + LIVE_PANEL_SPEC.quotaDay.slackForRepairsOrOneRetry >
      LIVE_PANEL_SPEC.quotaDay.sharedDailyCap - LIVE_PANEL_SPEC.quotaDay.protectedReserve
    ) {
      issues.push(`day ${day.day}: panel + slack exceeds cap minus reserve`);
    }
  }
  const breakdownTotal = LIVE_PANEL_SPEC.quotaPerCell.breakdown.reduce(
    (sum, stage) => sum + stage.calls,
    0
  );
  if (breakdownTotal !== LIVE_PANEL_SPEC.quotaPerCell.totalCalls) {
    issues.push('quota-per-cell breakdown does not sum to totalCalls');
  }
  return issues;
}
