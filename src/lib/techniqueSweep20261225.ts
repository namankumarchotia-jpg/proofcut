/**
 * Technique sweep 2026-12-25 integration (TECHNIQUE_BACKLOG.md;
 * high-priority subset, 19 entries merged to 18 audits). Advisory
 * audits + prompt rules only: providerCalls 0, publishes false,
 * human approval unchanged, nothing clears a licence or weakens an
 * existing gate. Creator techniques n=1; YouTube entries were
 * title/description/chapter-based, NOT watched; readings peer-reviewed
 * or official guidance in other contexts, transfer to reels is a
 * hypothesis; thresholds are working hypotheses. Figures only from
 * caller/buyerDetail; never fabricate alerts, amounts or results.
 */
import { techniqueTextWithheld } from './techniqueIntegration20261215';

export interface SweepIssue { code: string; severity: 'fail' | 'warn'; message: string }
const fail = (code: string, message: string): SweepIssue => ({ code, severity: 'fail', message });
const warn = (code: string, message: string): SweepIssue => ({ code, severity: 'warn', message });
export const SWEEP_20261225_EVIDENCE =
  'n=1 per creator technique (25 Dec 2026 sweep: Instagram gaming/dance/street-food/cleaning; YouTube ASMR/unboxing/documentary/animation title/description/chapter-based, not watched); readings intelligibility/loudness/accessibility/memory peer-reviewed or official guidance in lab/broadcast/multimedia contexts, transfer to reels is a hypothesis; thresholds are working hypotheses; creator/vendor numbers are claims';
export const SWEEP_20261225_ADVISORY = Object.freeze({
  advisoryOnly: true, approvalEffect: 'none', providerCalls: 0, publishes: false,
} as const);

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
function snap(src: unknown, keys: readonly string[]): Record<string, unknown> | null {
  if (!isRec(src)) return null;
  const out: Record<string, unknown> = {};
  try { for (const k of keys) out[k] = src[k]; } catch { return null; }
  return out;
}
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
function cleanText(v: unknown, max: number, label: string, issues: SweepIssue[]): string {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string' || v.length > max || techniqueTextWithheld(v)) {
    issues.push(fail('sweep25_text_withheld',
      `${label} withheld — sensitive/guarantee/injection or corrupt text is never echoed or used to steer; rewrite it. Human approval gate unchanged.`));
    return '';
  }
  return v;
}
const hasText = (v: unknown): v is string =>
  typeof v === 'string' && v.trim().length > 0 && !techniqueTextWithheld(v);

// IG @nachojerma420: facecam constant, gameplay variable
export function reactionAnchorAudit(input: {
  facecamLocked?: boolean; cutsOnReactionPeak?: boolean; scoredByExpressionFirst?: boolean;
  footageOwnedOrLicensed?: boolean; presentedAsOwn?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['facecamLocked', 'cutsOnReactionPeak', 'scoredByExpressionFirst', 'footageOwnedOrLicensed', 'presentedAsOwn']);
  if (!s) return { issues: [fail('sweep25_corrupt', 'Reaction-anchor input corrupt — withheld.')] };
  if (s.facecamLocked !== true) issues.push(warn('anchor_facecam_moves',
    'Lock facecam position/size across cuts; gameplay is the variable, face is continuity (n=1).'));
  if (s.cutsOnReactionPeak !== true) issues.push(warn('anchor_cut_on_outcome',
    'Cut on reaction peak, not game outcome (n=1).'));
  if (s.scoredByExpressionFirst !== true) issues.push(warn('anchor_scored_by_gameplay',
    'Score candidate moments by expression intensity/change first, gameplay event second (n=1).'));
  if (s.footageOwnedOrLicensed !== true) issues.push(fail('anchor_licence_unrecorded',
    'Fan-compilation footage is licence-unknown, source recorded; only auto-apply to footage buyer owns or has rights to (n=1).'));
  if (s.presentedAsOwn === true && s.footageOwnedOrLicensed !== true)
    issues.push(fail('anchor_false_ownership', 'Never present sourced compilation footage as buyer own (n=1).'));
  return { issues };
}

// IG @aloisnlclips: donation alert mid-match interrupt
export function donationAlertInterruptAudit(input: {
  alertDuringHighFocus?: boolean; alertGraphicVisible?: boolean; cutOnDividedAttention?: boolean;
  alertFabricated?: boolean; amountFromSource?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['alertDuringHighFocus', 'alertGraphicVisible', 'cutOnDividedAttention', 'alertFabricated', 'amountFromSource']);
  if (!s) return { issues: [fail('sweep25_corrupt', 'Donation-alert input corrupt — withheld.')] };
  if (s.alertFabricated === true) issues.push(fail('alert_fabricated',
    'Never fabricate alerts or amounts in generated overlays (n=1).'));
  if (s.alertDuringHighFocus !== true) issues.push(warn('alert_no_collision',
    'Select alert interrupting a high-focus task; collision is the tension (n=1).'));
  if (s.alertGraphicVisible !== true) issues.push(warn('alert_graphic_hidden',
    'Keep alert graphic (and source amount, if any) visible (n=1).'));
  if (s.amountFromSource !== true && s.alertGraphicVisible === true)
    issues.push(warn('alert_amount_unsourced', 'Amount shown must come from the source clip/buyer, never invented (n=1).'));
  if (s.cutOnDividedAttention !== true) issues.push(warn('alert_no_divided_beat',
    'Cut on the divided-attention beat (n=1).'));
  return { issues };
}

// IG @jeamyblessed: character-select colour-light identity
export function characterSelectColourAudit(input: {
  looks?: Array<{ colour?: string; lightingColour?: string; labelColour?: string }>;
  voteOptions?: string[]; voteByColour?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['looks', 'voteOptions', 'voteByColour']);
  if (!s) return { issues: [fail('sweep25_corrupt', 'Character-select input corrupt — withheld.')] };
  const looks = Array.isArray(s.looks) ? s.looks.filter(isRec) : [];
  const norm = (v: unknown) => (hasText(v) ? v.trim().toLowerCase() : '');
  if (looks.some((l) => !norm(l.colour) || norm(l.lightingColour) !== norm(l.colour) || norm(l.labelColour) !== norm(l.colour)))
    issues.push(warn('look_colour_mismatch',
      'Each look bound to one colour across lighting/grade, label chip and vote option (n=1).'));
  const colours = looks.map((l) => norm(l.colour)).filter(Boolean);
  if (new Set(colours).size !== colours.length) issues.push(warn('look_colour_duplicate',
    'Focal colours must distinguish segments muted and at thumbnail size (n=1).'));
  const votes = Array.isArray(s.voteOptions) ? s.voteOptions.filter(hasText).map((v) => v.trim().toLowerCase()) : [];
  if (s.voteByColour === true && colours.some((c) => !votes.includes(c)))
    issues.push(warn('look_vote_mismatch', 'Colour markers, segment order and vote options must match (n=1).'));
  return { issues };
}

// IG @megafoodie66: bare-hand spectacle beat + safety gate
export function bareHandSpectacleAudit(input: {
  constraintCloseUp?: boolean; placement?: string; naturalSoundForward?: boolean;
  instructsImitation?: boolean; presentedAsObservedSkill?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['constraintCloseUp', 'placement', 'naturalSoundForward', 'instructsImitation', 'presentedAsObservedSkill']);
  if (!s) return { issues: [fail('sweep25_corrupt', 'Bare-hand spectacle input corrupt — withheld.')] };
  if (s.instructsImitation === true) issues.push(fail('spectacle_unsafe_imitation',
    'Safety gate: never instruct buyers/viewers to imitate unsafe handling (heat/sharp/weight); observed skill only (n=1).'));
  if (s.presentedAsObservedSkill !== true) issues.push(warn('spectacle_not_observed_framing',
    'Present as observed skill, not a how-to (n=1).'));
  if (s.constraintCloseUp !== true) issues.push(warn('spectacle_no_constraint',
    'Score close-ups where hands work against an obvious constraint (n=1).'));
  if (s.placement !== 'hook' && s.placement !== 'rehook') issues.push(warn('spectacle_placement',
    'Strongest spectacle beat as hook or mid-reel rehook (n=1).'));
  if (s.naturalSoundForward !== true) issues.push(warn('spectacle_sound_buried',
    'Natural sound forward on the spectacle beat (n=1).'));
  return { issues };
}

// IG @messnomoore_: dirty-water proof beat
export function dirtyWaterProofAudit(input: {
  hasBeforeAfter?: boolean; wasteBeatCount?: number; firstWasteEarly?: boolean;
  clearContainerWaste?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['hasBeforeAfter', 'wasteBeatCount', 'firstWasteEarly', 'clearContainerWaste']);
  if (!s) return { issues: [fail('sweep25_corrupt', 'Dirty-water input corrupt — withheld.')] };
  if (!num(s.wasteBeatCount) || s.wasteBeatCount < 1) issues.push(warn('cleaning_no_waste_proof',
    'Cleaning/restoration needs a waste reveal (dirty water, dustbin, lint) as proof beat (n=1).'));
  if (num(s.wasteBeatCount) && s.wasteBeatCount >= 1 && s.firstWasteEarly !== true)
    issues.push(warn('waste_proof_late', 'First dump early as hook, repeat per stage as progress meter (n=1).'));
  if (s.clearContainerWaste !== true) issues.push(warn('waste_not_visible',
    'Prefer clear-container waste shots so volume/colour reads (n=1).'));
  return { issues };
}

// IG @hello_daisy001: grout-grid progress
export function groutGridProgressAudit(input: {
  lockedFrame?: boolean; finishedAndUnfinishedVisible?: boolean; monotonicGrowth?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['lockedFrame', 'finishedAndUnfinishedVisible', 'monotonicGrowth']);
  if (!s) return { issues: [fail('sweep25_corrupt', 'Grout-grid input corrupt — withheld.')] };
  if (s.lockedFrame !== true) issues.push(warn('grid_frame_moves',
    'Locked top-down frame for grid/sectioned tasks (n=1).'));
  if (s.finishedAndUnfinishedVisible !== true) issues.push(warn('grid_remainder_hidden',
    'Crop must show finished and unfinished sections together; grid is the progress bar (n=1).'));
  if (s.monotonicGrowth !== true) issues.push(warn('grid_progress_unreadable',
    'Sequence sections so completed region grows monotonically (n=1).'));
  return { issues };
}

// YT Ozley ASMR (title/description only, not watched): rhythmic trigger grid
export function rhythmicAsmrGridAudit(input: {
  triggerTimesMs?: number[]; competingBgmOrVoice?: boolean; mutedEquivalent?: boolean;
  deliberateVariation?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['triggerTimesMs', 'competingBgmOrVoice', 'mutedEquivalent', 'deliberateVariation']);
  if (!s) return { issues: [fail('sweep25_corrupt', 'ASMR grid input corrupt — withheld.')] };
  const t = (Array.isArray(s.triggerTimesMs) ? s.triggerTimesMs.filter(num) : []).slice().sort((a, b) => a - b);
  if (t.length >= 3) {
    const gaps = t.slice(1).map((v, i) => v - t[i]);
    const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
    // Working hypothesis: most gaps within 25% of mean pulse.
    const off = gaps.filter((g) => mean > 0 && Math.abs(g - mean) / mean > 0.25).length;
    if (off > 1) issues.push(warn('asmr_trigger_irregular',
      'Schedule diegetic triggers on a regular pulse grid; sound pattern itself carries retention (n=1, title/description only).'));
  }
  if (s.competingBgmOrVoice === true) issues.push(warn('asmr_competing_layer',
    'No BGM/voice layer competing with triggers in ASMR mode (n=1).'));
  if (s.mutedEquivalent !== true) issues.push(warn('asmr_no_muted_equivalent',
    'Muted equivalent required: close-up action + caption naming the sound (n=1).'));
  if (s.deliberateVariation !== true) issues.push(warn('asmr_no_variation',
    'One deliberate variation/pause before payoff (n=1).'));
  return { issues };
}

// YT Insider Art (title/description only, not watched): foley substitution
export function foleySubstitutionAudit(input: {
  actions?: Array<{ contactVisible?: boolean; syncedSound?: boolean; proxyTexture?: string; licenceRecorded?: boolean }>;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['actions']);
  if (!s) return { issues: [fail('sweep25_corrupt', 'Foley input corrupt — withheld.')] };
  const a = Array.isArray(s.actions) ? s.actions.filter(isRec) : [];
  if (a.some((x) => x.contactVisible === true && x.syncedSound !== true))
    issues.push(warn('foley_contact_silent',
      'Visible contact action with no synced sound in satisfying/product scene (n=1, title/description only).'));
  if (a.some((x) => x.syncedSound === true && !hasText(x.proxyTexture)))
    issues.push(warn('foley_no_texture_match',
      'Proxy chosen for texture (crunch/squelch/thud/scrape), timed to contact frame, not generic library hit (n=1).'));
  if (a.some((x) => x.licenceRecorded !== true)) issues.push(fail('foley_licence_unrecorded',
    'Licence/source recorded per proxy sound (n=1).'));
  return { issues };
}

// YT McKay C (title/description/chapters only, not watched):
// proof-first opening + problem→solution demo (merged)
export function reviewProofFirstAudit(input: {
  firstScene?: string; fadeInOpening?: boolean; logoIntro?: boolean;
  namedProblem?: boolean; solvesOnCamera?: boolean; limitationBeat?: boolean; specListOnly?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['firstScene', 'fadeInOpening', 'logoIntro', 'namedProblem', 'solvesOnCamera', 'limitationBeat', 'specListOnly']);
  if (!s) return { issues: [fail('sweep25_corrupt', 'Review input corrupt — withheld.')] };
  if (s.firstScene !== 'product-proof' && s.firstScene !== 'demo') issues.push(warn('review_no_proof_first',
    'First scene is product doing its job; packaging/unboxing only after proof (n=1, chapters only, creator claim).'));
  if (s.fadeInOpening === true || s.logoIntro === true) issues.push(warn('review_slow_opening',
    'No cinematic fade or logo intro in review mode (n=1, creator claim).'));
  if (s.namedProblem !== true || s.solvesOnCamera !== true) issues.push(warn('review_no_problem_solution',
    'Named viewer problem solved on camera in a real setting, not a feature list (n=1, chapters only).'));
  if (s.specListOnly === true) issues.push(warn('review_spec_list', 'Spec-list script with no problem/solution pair (n=1).'));
  if (s.limitationBeat !== true) issues.push(warn('review_no_limitation',
    'One honest limitation beat before verdict (n=1).'));
  return { issues };
}

// YT Documentary Film Academy (chapters only, not watched): six plot points
export function documentarySixPlotAudit(input: {
  beats?: string[]; inventedEvents?: boolean; reconstructedBeatLabelled?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['beats', 'inventedEvents', 'reconstructedBeatLabelled']);
  if (!s) return { issues: [fail('sweep25_corrupt', 'Documentary spine input corrupt — withheld.')] };
  const beats = Array.isArray(s.beats) ? s.beats.filter(hasText) : [];
  for (const need of ['opening', 'inciting-incident', 'act-break-1', 'midpoint', 'act-break-2', 'climax-resolution'])
    if (!beats.includes(need)) issues.push(warn(`doc_missing_${need.replace(/-/g, '_')}`,
      `Mini-doc spine missing ${need} (opening/inciting/act-break/midpoint/act-break/climax) (n=1, chapters only).`));
  if (s.inventedEvents === true) issues.push(fail('doc_invented_events',
    'Order existing footage; never invent events for real-subject material (n=1).'));
  if (s.reconstructedBeatLabelled === false) issues.push(warn('doc_reconstruction_unlabelled',
    'Truth gate: label any reconstructed beat (n=1).'));
  return { issues };
}

// YT Standard Story Company (description only, not watched): ending-first
export function endingFirstAudit(input: {
  endingLockedFirst?: boolean; beatsServeEnding?: boolean[]; entryPointLatestParseable?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['endingLockedFirst', 'beatsServeEnding', 'entryPointLatestParseable']);
  if (!s) return { issues: [fail('sweep25_corrupt', 'Ending-first input corrupt — withheld.')] };
  if (s.endingLockedFirst !== true) issues.push(warn('story_ending_not_first',
    'Lock payoff/ending first, build backwards (n=1, description only).'));
  const b = Array.isArray(s.beatsServeEnding) ? s.beatsServeEnding : [];
  if (b.some((x) => x !== true)) issues.push(warn('story_beat_not_serving_ending',
    'Cut beats that do not make the ending land better (n=1).'));
  if (s.entryPointLatestParseable !== true) issues.push(warn('story_entry_too_early',
    'Start as late as possible: latest opening moment that still parses (n=1).'));
  return { issues };
}

// YT Joshua Craigie (chapters only, not watched): motion-design principles
export function motionDesignPrinciplesAudit(input: {
  linearEasingEntrance?: boolean; anticipation?: boolean; arcPaths?: boolean;
  followThrough?: boolean; secondaryLayers?: number;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['linearEasingEntrance', 'anticipation', 'arcPaths', 'followThrough', 'secondaryLayers']);
  if (!s) return { issues: [fail('sweep25_corrupt', 'Motion-design input corrupt — withheld.')] };
  if (s.linearEasingEntrance === true) issues.push(warn('motion_linear_easing',
    'No linear easing on entrances; timing/spacing + easing carry mass (n=1, chapters only).'));
  if (s.anticipation !== true) issues.push(warn('motion_no_anticipation', 'Anticipation dip before large moves (n=1).'));
  if (s.arcPaths !== true) issues.push(warn('motion_straight_slide', 'Arc paths instead of straight slides for object motion (n=1).'));
  if (s.followThrough !== true) issues.push(warn('motion_no_follow_through', 'Follow-through settle after stops (n=1).'));
  if (num(s.secondaryLayers) && s.secondaryLayers > 1) issues.push(warn('motion_secondary_overload',
    'One secondary motion layer max (n=1).'));
  return { issues };
}

// YT Devon House Creative (description only, not watched): constant micro-movement
export function constantMicroMovementAudit(input: {
  staticHoldSec?: number; idleMotion?: boolean; reducedMotionRespected?: boolean;
  vestibularBudgetOk?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['staticHoldSec', 'idleMotion', 'reducedMotionRespected', 'vestibularBudgetOk']);
  if (!s) return { issues: [fail('sweep25_corrupt', 'Micro-movement input corrupt — withheld.')] };
  if (num(s.staticHoldSec) && s.staticHoldSec > 1.5 && s.idleMotion !== true)
    issues.push(warn('explainer_static_hold',
      'Static explainer hold >~1.5s: add subtle idle motion (drift/breathing/ambient) (n=1, description only, creator claim).'));
  if (s.reducedMotionRespected !== true) issues.push(warn('micro_motion_no_reduced_override',
    'Reduced-motion override respected (n=1).'));
  if (s.vestibularBudgetOk !== true) issues.push(warn('micro_motion_vestibular',
    'Keep idle motion inside vestibular-motion budget (n=1).'));
  return { issues };
}

// Readings Brouwer et al 2022: lyrical BGM masking
export function lyricalBgmMaskingAudit(input: {
  bgmVocalFlag?: string; overlapsNarration?: boolean; instrumentalStemAvailable?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['bgmVocalFlag', 'overlapsNarration', 'instrumentalStemAvailable']);
  if (!s) return { issues: [fail('sweep25_corrupt', 'Lyrical-BGM input corrupt — withheld.')] };
  if (!hasText(s.bgmVocalFlag)) issues.push(warn('bgm_vocal_flag_missing',
    'BGM metadata needs vocal flag: none / meaningless-or-foreign / intelligible-lyrics (transfer hypothesis).'));
  if (s.bgmVocalFlag === 'intelligible-lyrics' && s.overlapsNarration === true)
    issues.push(warn('bgm_lyrics_mask_speech',
      'Intelligible-lyric BGM under narration masks speech at any duck level — instrumental stem or confine lyrics to speech-free beats (3 experiments, transfer hypothesis; user override preserved).'));
  return { issues };
}

// Readings EBU R 128 Supplement 4: loudness-to-dialogue ratio ceiling
export function loudnessDialogueRatioAudit(input: {
  programmeLufs?: number; dialogueLufs?: number;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['programmeLufs', 'dialogueLufs']);
  if (!s) return { issues: [fail('sweep25_corrupt', 'LDR input corrupt — withheld.')] };
  if (!num(s.programmeLufs) || !num(s.dialogueLufs)) {
    issues.push(warn('ldr_not_measured',
      'Export QA: speech-gated dialogue loudness alongside integrated LUFS; LDR = programme minus dialogue (EBU guidance, transfer hypothesis).'));
    return { issues };
  }
  if (s.programmeLufs - s.dialogueLufs > 5) issues.push(warn('ldr_ceiling_exceeded',
    'LDR above 5 LU: normalisation will bury dialogue — tame non-speech peaks, do not just raise dialogue (starting hypothesis from cinema guidance, tune on reels).'));
  return { issues };
}

// Readings W3C WAI WCAG 1.2.5: eyes-closed script lint
export function eyesClosedScriptAudit(input: {
  lines?: string[]; sightOnlyFacts?: string[];
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['lines', 'sightOnlyFacts']);
  if (!s) return { issues: [fail('sweep25_corrupt', 'Eyes-closed input corrupt — withheld.')] };
  const lines = Array.isArray(s.lines) ? s.lines.filter(hasText) : [];
  // Deixis pointing at an unnamed visual, no noun antecedent in line.
  const deictic = /\b(this|here|like so|watch what happens|look at this)\b/i;
  if (lines.some((l) => deictic.test(l) && l.split(/\s+/).length <= 6))
    issues.push(warn('script_sight_deixis',
      'Sight-dependent deixis with no noun antecedent — name object/action/result in spoken line (W3C guidance, transfer hypothesis).'));
  const sight = Array.isArray(s.sightOnlyFacts) ? s.sightOnlyFacts.filter(hasText) : [];
  if (sight.length > 0) issues.push(warn('script_sight_only_facts',
    'On-screen text/numbers/results never enter narration — integrate into script or list as description-track worklist (transfer hypothesis).'));
  return { issues };
}

// Readings Szpunar et al 2013: interpolated retrieval beat
export function interpolatedRetrievalAudit(input: {
  retrievalBeats?: number; holdSec?: number; answerVisibleDuringHold?: boolean;
  answerableFromEarlier?: boolean; entertainmentFormat?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['retrievalBeats', 'holdSec', 'answerVisibleDuringHold', 'answerableFromEarlier', 'entertainmentFormat']);
  if (!s) return { issues: [fail('sweep25_corrupt', 'Retrieval input corrupt — withheld.')] };
  if (num(s.retrievalBeats) && s.retrievalBeats > 1) issues.push(warn('retrieval_too_many',
    'Cap one interpolated retrieval beat per reel (2 experiments n=80, transfer hypothesis).'));
  if (num(s.retrievalBeats) && s.retrievalBeats >= 1) {
    if (!num(s.holdSec) || s.holdSec < 1.5 || s.holdSec > 2.5) issues.push(warn('retrieval_hold_off',
      'Recall prompt hold ~1.5–2.5s, answer withheld (transfer hypothesis).'));
    if (s.answerVisibleDuringHold === true) issues.push(warn('retrieval_answer_visible',
      'Answer must not be visible during hold; fold it into next item intro (transfer hypothesis).'));
    if (s.answerableFromEarlier !== true) issues.push(warn('retrieval_not_recall',
      'Question answerable only from earlier in reel — recall, not prediction (transfer hypothesis).'));
    if (s.entertainmentFormat === true) issues.push(warn('retrieval_entertainment',
      'Block retrieval beat in entertainment formats (transfer hypothesis).'));
  }
  return { issues };
}

// Readings Alpizar et al 2020: synchronised signalling cue
export function synchronisedSignallingAudit(input: {
  denseVisualHoldSec?: number; activeHighlight?: boolean; simultaneousHighlights?: number;
  highlightSyncedToClaim?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['denseVisualHoldSec', 'activeHighlight', 'simultaneousHighlights', 'highlightSyncedToClaim']);
  if (!s) return { issues: [fail('sweep25_corrupt', 'Signalling input corrupt — withheld.')] };
  if (num(s.denseVisualHoldSec) && s.denseVisualHoldSec > 3 && s.activeHighlight !== true)
    issues.push(warn('signalling_no_cue',
      'Dense visual >3s under narration needs one active highlight on the element being named (meta-analysis d=0.38, transfer hypothesis).'));
  if (num(s.simultaneousHighlights) && s.simultaneousHighlights > 1)
    issues.push(warn('signalling_competing_cues', 'Two simultaneous highlights compete; release previous as next claim starts (transfer hypothesis).'));
  if (s.activeHighlight === true && s.highlightSyncedToClaim !== true)
    issues.push(warn('signalling_unsynced', 'Highlight synced to claim word timestamps (transfer hypothesis).'));
  return { issues };
}

export function sweep20261225PromptBlock(input: {
  niche?: string; goal?: string; buyerDetail?: string; userOverrideMode?: string;
}): string {
  const issues: SweepIssue[] = [];
  const s = snap(input ?? {}, ['niche', 'goal', 'buyerDetail', 'userOverrideMode']) ?? {};
  const niche = cleanText(s.niche, 120, 'Niche', issues).toLowerCase();
  const goal = cleanText(s.goal, 300, 'Goal', issues).toLowerCase();
  const buyerDetail = cleanText(s.buyerDetail, 1200, 'Buyer detail', issues);
  const hay = `${niche} ${goal}`;
  const rules: string[] = [
    'Audio: intelligible-lyric BGM never under narration at any duck level — instrumental stem or lyrics only in speech-free beats (transfer hypothesis, user override preserved); export QA reports loudness-to-dialogue ratio, warn above 5 LU, tame non-speech peaks (EBU guidance, transfer hypothesis).',
    'Accessibility/memory: eyes-closed script — name load-bearing visuals/results in spoken line, no bare this/here pointing (transfer hypothesis); dense chart/diagram/screen scenes get one synchronised highlight on the element being named (transfer hypothesis).',
    'Motion: no linear easing entrances, anticipation before large moves, arc paths, follow-through settle, one secondary layer max (n=1, chapters only); explainer scenes get subtle idle micro-movement, no static hold >~1.5s, reduced-motion respected (n=1).',
  ];
  if (/gaming|stream|clip|esport/.test(hay)) {
    rules.push('Stream clips: facecam locked, gameplay variable, score by expression first, cut on reaction peak (n=1); alert interrupting high-focus play is the interrupt, graphic visible, never fabricate alerts/amounts (n=1); licence-unknown footage never presented as buyer own.');
  }
  if (/dance|fashion|look|outfit|music performance/.test(hay)) {
    rules.push('Multi-look: each look one colour across lighting/grade, label chip and closing vote options; colours distinguishable muted (n=1).');
  }
  if (/food|vendor|street|restaurant|chaat/.test(hay)) {
    rules.push('Vendor spectacle: hands against obvious constraint close-up as hook/rehook, natural sound forward, observed skill only — never instruct imitation of unsafe handling (n=1).');
  }
  if (/clean|organisation|organization|restock|restoration|satisfying/.test(hay)) {
    rules.push('Cleaning: waste reveal (dirty water/dustbin/lint) is required proof, first dump early, repeat per stage (n=1); grid tasks locked frame with finished+unfinished visible, monotonic growth (n=1).');
  }
  if (/asmr|satisfying|sound|foley|sfx/.test(hay)) {
    rules.push('ASMR/sound: diegetic triggers on regular pulse grid, one variation before payoff, no competing BGM/voice, muted equivalent captioned (n=1, title/description only); foley proxy by texture timed to contact frame, licence per proxy (n=1).');
  }
  if (/review|product|unboxing|ecommerce|e-commerce/.test(hay)) {
    rules.push('Review: proof/demo first scene, no fade/logo/box-only opening, packaging after proof; named problem solved on camera + honest limitation before verdict, never spec list (n=1, chapters only, creator claim).');
  }
  if (/documentary|story|profile|mini-doc|narrative/.test(hay)) {
    rules.push('Mini-doc/story: six plot points (opening, inciting, act break, midpoint, act break, climax), order existing footage, never invent events, label reconstructions (n=1, chapters only); ending locked first, beats must serve ending, start as late as parseable (n=1).');
  }
  if (/education|explainer|learn|list|tutorial/.test(hay)) {
    rules.push('Education/list: optional one interpolated retrieval beat after second item — recall question, 1.5–2.5s answer-withheld hold, answer folded into next intro; not in entertainment formats (transfer hypothesis).');
  }
  if (buyerDetail) rules.push(`Buyer-supplied detail (only figures allowed): ${buyerDetail}`);
  else rules.push('No buyer figures supplied — keep figure-free or ask; never invent amounts, prices, doses, specs, offers or results.');
  for (const i of issues) rules.push(i.message);
  return [
    `Technique sweep 25 Dec 2026 (${SWEEP_20261225_EVIDENCE}):`,
    ...rules.map((r) => `- ${r}`),
    '- Human approval gate unchanged; nothing auto-publishes; licence unknown stays unknown.',
  ].join('\n');
}
