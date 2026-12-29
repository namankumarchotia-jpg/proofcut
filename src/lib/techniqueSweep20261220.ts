/**
 * Technique sweep 2026-12-20 integration (TECHNIQUE_BACKLOG.md;
 * high-priority subset built here). Advisory audits + prompt
 * rules only: providerCalls 0, publishes false, human approval
 * gate unchanged, nothing clears a licence or weakens an
 * existing gate. Every technique is n=1 (one creator, one
 * vendor/secondary synthesis, or description-level YouTube)
 * except cliffhanger + caption-occlusion (peer-reviewed via
 * secondary summaries; transfer to short-form is a hypothesis);
 * thresholds are working hypotheses, not validated constants.
 * Shorts retro-link is a secondary summary of platform docs —
 * re-verify before relying. Figures only from caller/
 * buyerDetail — never invented here. Screened caller text is
 * withheld generically, never echoed.
 */
import { techniqueTextWithheld } from './techniqueIntegration20261215';

export interface SweepIssue { code: string; severity: 'fail' | 'warn'; message: string }
const fail = (code: string, message: string): SweepIssue => ({ code, severity: 'fail', message });
const warn = (code: string, message: string): SweepIssue => ({ code, severity: 'warn', message });
export const SWEEP_20261220_EVIDENCE =
  'n=1 per technique (20 Dec 2026 sweep: Instagram/YouTube fitness, food, education; readings cover-first-frame, series/cliffhanger, caption accessibility, colour/skin-tone) except cliffhanger and caption-occlusion (peer-reviewed via secondary summaries, transfer is a hypothesis); Shorts retro-link re-verify platform docs; thresholds are working hypotheses, not validated constants; vendor/creator numbers are hypotheses';
export const SWEEP_20261220_ADVISORY = Object.freeze({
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
    issues.push(fail('sweep20_text_withheld',
      `${label} withheld — sensitive/guarantee/injection or corrupt text is never echoed or used to steer; rewrite it. Human approval gate unchanged.`));
    return '';
  }
  return v;
}
const hasText = (v: unknown): v is string =>
  typeof v === 'string' && v.trim().length > 0 && !techniqueTextWithheld(v);
const textList = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter(hasText).map((t) => t.trim()) : [];
const lowerSet = (v: unknown): Set<string> =>
  new Set(textList(v).map((t) => t.toLowerCase()));

// --- IG: shape-name geometry + contact dots (@megsquats) ---
export function shapeGeometryAudit(input: {
  shapeName?: string; contactPoints?: string[]; cameraAngle?: string;
  progression?: string[]; verbalOnly?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['shapeName', 'contactPoints', 'cameraAngle', 'progression', 'verbalOnly']);
  if (!s) return { issues: [fail('sweep20_corrupt', 'Shape-geometry input corrupt — withheld.')] };
  if (!hasText(s.shapeName)) {
    issues.push(warn('shape_no_shape_name',
      'Form correction has no shape/letter name — name the correct body shape (arrow vs T) so it is checkable at a glance (n=1).'));
  }
  if (textList(s.contactPoints).length < 2) {
    issues.push(warn('shape_contact_points_missing',
      'Mark the contact/pressure points with dots — verbal cueing alone does not show where pressure goes (n=1).'));
  }
  const angle = String(s.cameraAngle ?? '').toLowerCase();
  if (hasText(s.shapeName) && !/overhead|top|above/.test(angle)) {
    issues.push(warn('shape_camera_not_overhead',
      'Shape cue needs an overhead/top-down clip — the shape is not visible from the side (n=1).'));
  }
  if (textList(s.progression).length < 2) {
    issues.push(warn('shape_no_progression',
      'Show a narrow-to-wide (or graded) progression, not only the end position (n=1).'));
  }
  if (s.verbalOnly === true) {
    issues.push(fail('shape_verbal_only_form_script',
      'Verbal-only form script — pair every form cue with the shape name and contact-point visual (n=1).'));
  }
  return { issues };
}

// --- IG: prior-poll inset verdict (@jenthompson132) ---
export function priorPollVerdictAudit(input: {
  variants?: string[]; voteResultPresent?: boolean; insetReplay?: boolean;
  verdicts?: string[]; winner?: string; labelsSupplied?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['variants', 'voteResultPresent', 'insetReplay', 'verdicts', 'winner', 'labelsSupplied']);
  if (!s) return { issues: [fail('sweep20_corrupt', 'Prior-poll input corrupt — withheld.')] };
  const variants = textList(s.variants);
  if (variants.length < 2) {
    issues.push(warn('poll_variants_missing',
      'Poll reel needs 2+ labelled variants in part A for the vote to mean anything (n=1).'));
  }
  if (s.voteResultPresent !== true || s.labelsSupplied !== true) {
    issues.push(fail('poll_verdict_before_vote',
      'Verdict reel cannot render before the vote result and variant labels are supplied — the audience vote is the open loop (n=1).'));
  }
  if (s.insetReplay !== true) {
    issues.push(warn('poll_no_inset_replay',
      'Replay the numbered variants as an inset in the verdict reel so voters recognise what they chose (n=1).'));
  }
  if (variants.length && textList(s.verdicts).length !== variants.length) {
    issues.push(warn('poll_verdict_count_mismatch',
      'One verdict per variant — every voted option gets critiqued, not only the winner (n=1).'));
  }
  if (!hasText(s.winner)) {
    issues.push(warn('poll_no_winner_named',
      'Name a winner at the end — a poll with no adjudication wastes the open loop (n=1).'));
  }
  return { issues };
}

// --- IG: wrong-pattern naming + setup checklist (@thescottishstrengthcoach) ---
export function wrongPatternChecklistAudit(input: {
  wrongPatternName?: string; faultyShown?: boolean; costStated?: boolean;
  steps?: Array<{ label?: string; onScreenCue?: boolean; performable?: boolean }>;
  fullCorrectRep?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['wrongPatternName', 'faultyShown', 'costStated', 'steps', 'fullCorrectRep']);
  if (!s) return { issues: [fail('sweep20_corrupt', 'Wrong-pattern input corrupt — withheld.')] };
  if (!hasText(s.wrongPatternName)) {
    issues.push(warn('form_fix_wrong_pattern_unnamed',
      'Name the wrong pattern as its own (wrong) exercise in the hook — unnamed errors do not stick (n=1).'));
  }
  if (s.faultyShown !== true) {
    issues.push(warn('form_fix_faulty_not_shown',
      'Show the faulty posture before fixing it — viewers must recognise themselves first (n=1).'));
  }
  if (s.costStated !== true) {
    issues.push(warn('form_fix_cost_missing',
      'State the cost of the wrong pattern before the checklist (n=1).'));
  }
  const steps = Array.isArray(s.steps) ? s.steps.filter(isRec) : [];
  if (steps.length < 2) {
    issues.push(warn('form_fix_steps_missing',
      'Ordered setup checklist needs 2+ numbered, performable steps (n=1).'));
  }
  steps.forEach((step, i) => {
    cleanText(step.label, 200, `Step ${i + 1} label`, issues);
    if (step.onScreenCue !== true || step.performable !== true) {
      issues.push(warn('form_fix_step_not_cued_or_performable',
        `Step ${i + 1} lacks an on-screen cue as performed, or is not performable in sequence — cue each step on screen while doing it (n=1).`));
    }
  });
  if (s.fullCorrectRep !== true) {
    issues.push(warn('form_fix_no_full_correct_rep',
      'End with one full correct rep — the checklist must assemble into the movement (n=1).'));
  }
  return { issues };
}

// --- IG: diegetic ASMR narration (@brothersasmrworld) ---
export function diegeticAsmrAudit(input: {
  bgmMuted?: boolean; voiceMuted?: boolean; processSounds?: string[];
  finishedFirstFrame?: boolean; finishedLastFrame?: boolean;
  cutsOnSoundEvents?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['bgmMuted', 'voiceMuted', 'processSounds',
    'finishedFirstFrame', 'finishedLastFrame', 'cutsOnSoundEvents']);
  if (!s) return { issues: [fail('sweep20_corrupt', 'Diegetic-ASMR input corrupt — withheld.')] };
  if (s.bgmMuted !== true || s.voiceMuted !== true) {
    issues.push(warn('diegetic_music_or_voice_present',
      'Diegetic-only mode mutes BGM and voice — process sound is the narration (n=1).'));
  }
  if (new Set(textList(s.processSounds).map((t) => t.toLowerCase())).size < 3) {
    issues.push(fail('diegetic_process_sounds_low',
      'Fewer than 3 distinct process sounds — cutting/mixing/sizzling-type variety is what carries a silent-speech reel (n=1 hypothesis).'));
  }
  if (s.finishedFirstFrame !== true || s.finishedLastFrame !== true) {
    issues.push(warn('diegetic_finished_frame_missing',
      'Finished dish at both ends (finished-rewind-finished) so the loop closes on the payoff (n=1).'));
  }
  if (s.cutsOnSoundEvents !== true) {
    issues.push(warn('diegetic_cuts_not_on_sound',
      'Cut on sound events, not arbitrary durations, in diegetic mode (n=1).'));
  }
  return { issues };
}

// --- IG: missing-equipment constraint hook (@akash_cookiess) ---
export function missingEquipmentHookAudit(input: {
  missingItem?: string; substituteVisible?: boolean;
  timeOrTempStamp?: string; methodGenuinelyRemoves?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['missingItem', 'substituteVisible', 'timeOrTempStamp', 'methodGenuinelyRemoves']);
  if (!s) return { issues: [fail('sweep20_corrupt', 'Missing-equipment input corrupt — withheld.')] };
  if (!hasText(s.missingItem)) {
    issues.push(warn('without_x_item_unnamed',
      'Name the missing item in the hook (without-X) or there is no constraint to sell (n=1).'));
  }
  if (s.substituteVisible !== true) {
    issues.push(fail('without_x_no_visible_substitute',
      'without-X claim with no visible substitute — show what replaces it on screen or the hook is dishonest (n=1).'));
  }
  if (!hasText(s.timeOrTempStamp)) {
    issues.push(warn('without_x_no_time_temp_stamp',
      'Add one time/temp stamp for the substitute method so it is reproducible (n=1).'));
  }
  if (s.methodGenuinelyRemoves !== true) {
    issues.push(fail('without_x_method_does_not_remove',
      'Method does not genuinely remove the item — without-X hooks only when the method truly eliminates it (n=1).'));
  }
  return { issues };
}

// --- IG: parallel A/B demo then derivation (@rhettallain) ---
export function abDemoDeriveAudit(input: {
  question?: string; simultaneousAB?: boolean; verdictBeforeDerivation?: boolean;
  demoLabels?: string[]; derivationLabels?: string[];
  demoValues?: string[]; derivationValues?: string[];
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['question', 'simultaneousAB', 'verdictBeforeDerivation',
    'demoLabels', 'derivationLabels', 'demoValues', 'derivationValues']);
  if (!s) return { issues: [fail('sweep20_corrupt', 'A/B-demo input corrupt — withheld.')] };
  if (!hasText(s.question)) {
    issues.push(warn('ab_demo_no_question',
      'Open with the which-is-bigger question before the demo (n=1).'));
  }
  if (s.simultaneousAB !== true) {
    issues.push(warn('ab_demo_not_simultaneous',
      'Run both conditions side-by-side simultaneously — sequential demos are not comparable (n=1).'));
  }
  if (s.verdictBeforeDerivation !== true) {
    issues.push(warn('ab_demo_verdict_after_derivation',
      'Answer seen first, derivation after — do not derive before the verdict lands (n=1).'));
  }
  const demoLabels = lowerSet(s.demoLabels);
  const newLabels = [...lowerSet(s.derivationLabels)].filter((l) => !demoLabels.has(l));
  const demoValues = lowerSet(s.demoValues);
  const newValues = [...lowerSet(s.derivationValues)].filter((v) => !demoValues.has(v));
  if (newLabels.length || newValues.length) {
    issues.push(fail('ab_demo_new_numbers_in_derivation',
      'Derivation introduces labels/values not in the demo — reuse the demo variables exactly or viewers cannot map board to bench (n=1).'));
  }
  return { issues };
}

// --- YT: anatomical tension-shift overlay (Andrew Kwong) ---
export function tensionShiftOverlayAudit(input: {
  tensionFrom?: string; tensionTo?: string; overlayMuscle?: string;
  guideAngleWrongDeg?: number; guideAngleRightDeg?: number;
  correctedTargetLit?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['tensionFrom', 'tensionTo', 'overlayMuscle',
    'guideAngleWrongDeg', 'guideAngleRightDeg', 'correctedTargetLit']);
  if (!s) return { issues: [fail('sweep20_corrupt', 'Tension-shift input corrupt — withheld.')] };
  const from = cleanText(s.tensionFrom, 120, 'Tension-from', issues).trim().toLowerCase();
  const to = cleanText(s.tensionTo, 120, 'Tension-to', issues).trim().toLowerCase();
  if (!from || !to || from === to) {
    issues.push(warn('tension_shift_fields_missing',
      'Fill tensionFrom and tensionTo with different muscles — the fix is where tension moves (n=1).'));
  }
  const overlay = cleanText(s.overlayMuscle, 120, 'Overlay muscle', issues).trim().toLowerCase();
  if (to && overlay !== to) {
    issues.push(fail('tension_overlay_muscle_mismatch',
      'Overlay muscle does not equal the named tension target — light the muscle the script names (n=1).'));
  }
  if (num(s.guideAngleWrongDeg) && num(s.guideAngleRightDeg)
    && Math.abs(s.guideAngleWrongDeg - s.guideAngleRightDeg) < 1) {
    issues.push(warn('tension_guide_angle_unchanged',
      'Posture guide angle is identical wrong vs right — the guide line must visibly move (n=1).'));
  }
  if (s.correctedTargetLit !== true) {
    issues.push(warn('tension_target_not_lit',
      'Light the corrected target muscle in the fix half (n=1).'));
  }
  return { issues };
}

// --- YT: silent setup-phase micro-pairs (Andrew Kwong) ---
export function silentSetupMicroPairsAudit(input: {
  pairs?: Array<{
    wrongSec?: number; rightSec?: number;
    cameraSame?: boolean; contactGlow?: boolean;
  }>;
  narrationPresent?: boolean; markersPresent?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['pairs', 'narrationPresent', 'markersPresent']);
  if (!s) return { issues: [fail('sweep20_corrupt', 'Setup-pairs input corrupt — withheld.')] };
  const pairs = Array.isArray(s.pairs) ? s.pairs.filter(isRec) : [];
  if (!pairs.length) {
    issues.push(warn('setup_pairs_missing',
      'Setup format needs wrong>right micro-pairs before the lift (n=1).'));
  }
  pairs.forEach((pair, i) => {
    const total = (num(pair.wrongSec) ? pair.wrongSec : 0)
      + (num(pair.rightSec) ? pair.rightSec : 0);
    if (total > 5) {
      issues.push(warn('setup_pair_too_long',
        `Setup pair ${i + 1} runs over ~5s — micro-pairs stay tight or the setup eats the reel (n=1 hypothesis).`));
    }
    if (pair.cameraSame !== true) {
      issues.push(warn('setup_pair_camera_changed',
        `Setup pair ${i + 1} changes camera between wrong and right — static camera so only the setup differs (n=1).`));
    }
    if (pair.contactGlow !== true) {
      issues.push(warn('setup_pair_no_contact_glow',
        `Setup pair ${i + 1} has no glow on the corrected contact point (n=1).`));
    }
  });
  if (s.narrationPresent === true) {
    issues.push(warn('setup_voiceover_dependent',
      'Silent setup format is text/marker-only — voiceover-dependent setup breaks the micro-pair rhythm (n=1).'));
  }
  if (s.markersPresent !== true) {
    issues.push(warn('setup_markers_missing',
      'Red/green (wrong/right) markers on every setup pair (n=1).'));
  }
  return { issues };
}

// --- YT: joint-angle annotation grammar (ArielYu_Fit) ---
const VARIABLE_CAMERA: Array<[RegExp, RegExp, string]> = [
  [/spine|back|torso/, /side/, 'side view for spine'],
  [/foot|knee|stance|width/, /top|overhead|above/, 'top-down for foot width/knee tracking'],
];
export function jointAngleAnnotationAudit(input: {
  variable?: string; cameraAngle?: string;
  angleValueClaimed?: boolean; annotationLinePresent?: boolean;
  muscleShading?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['variable', 'cameraAngle', 'angleValueClaimed',
    'annotationLinePresent', 'muscleShading']);
  if (!s) return { issues: [fail('sweep20_corrupt', 'Joint-angle input corrupt — withheld.')] };
  const variable = cleanText(s.variable, 120, 'Variable', issues).toLowerCase();
  const angle = String(s.cameraAngle ?? '').toLowerCase();
  for (const [varRe, camRe, label] of VARIABLE_CAMERA) {
    if (varRe.test(variable) && !camRe.test(angle)) {
      issues.push(warn('joint_angle_wrong_camera_for_variable',
        `Camera angle does not match the variable — use ${label} (n=1).`));
    }
  }
  if (s.angleValueClaimed === true && s.annotationLinePresent !== true) {
    issues.push(fail('joint_angle_claim_no_annotation',
      'Numeric joint-angle claim with no annotation line — the dashed angle line is the visual proof (n=1).'));
  }
  if (s.muscleShading !== true) {
    issues.push(warn('joint_angle_no_muscle_shading',
      'Shade the working muscle alongside the angle annotation (n=1).'));
  }
  return { issues };
}

// --- YT: recipe compression per step (Philip Lemoine) ---
export function recipeCompressionAudit(input: {
  steps?: Array<{ kind?: string; treatment?: string }>;
  runtimeSec?: number; midReengagement?: boolean; payoffAtEnd?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['steps', 'runtimeSec', 'midReengagement', 'payoffAtEnd']);
  if (!s) return { issues: [fail('sweep20_corrupt', 'Recipe-compression input corrupt — withheld.')] };
  const steps = Array.isArray(s.steps) ? s.steps.filter(isRec) : [];
  steps.forEach((step, i) => {
    const kind = String(step.kind ?? '').toLowerCase();
    const treatment = String(step.treatment ?? '').toLowerCase();
    if (kind === 'dead_prep' && treatment === 'speedup') {
      issues.push(warn('recipe_dead_prep_sped_up',
        `Step ${i + 1}: dead prep sped up instead of skipped — jump-cut dead prep, speed-up is only for transformation (n=1).`));
    }
    if (kind === 'waiting' && treatment === 'realtime') {
      issues.push(warn('recipe_waiting_realtime',
        `Step ${i + 1}: waiting shown real-time — skip or compress waiting (n=1).`));
    }
    if (kind === 'transformation' && treatment === 'skip') {
      issues.push(warn('recipe_transformation_skipped',
        `Step ${i + 1}: transformation skipped — the transformation is the point; speed it up, do not cut it (n=1).`));
    }
  });
  if (num(s.runtimeSec) && s.runtimeSec > 30 && s.midReengagement !== true) {
    issues.push(warn('recipe_no_mid_reengagement',
      'Runtime over ~30s with no mid re-engagement beat (n=1 hypothesis).'));
  }
  if (s.payoffAtEnd !== true) {
    issues.push(warn('recipe_no_payoff_at_end',
      'Hold the payoff (plated/finished) for the end (n=1).'));
  }
  return { issues };
}

// --- YT: self-dialogue Q&A to mnemonic end-chart (Ekku ka UPSC) ---
export function selfDialogueMnemonicAudit(input: {
  roles?: string[]; costumeColourDistinguishes?: boolean;
  taughtItems?: string[]; chartItems?: string[];
  chartHoldSec?: number; savePrompt?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['roles', 'costumeColourDistinguishes', 'taughtItems',
    'chartItems', 'chartHoldSec', 'savePrompt']);
  if (!s) return { issues: [fail('sweep20_corrupt', 'Self-dialogue input corrupt — withheld.')] };
  if (new Set(textList(s.roles).map((t) => t.toLowerCase())).size < 2) {
    issues.push(warn('dialogue_roles_missing',
      'Self-dialogue needs 2+ role tags (student/teacher) alternating (n=1).'));
  }
  if (s.costumeColourDistinguishes !== true) {
    issues.push(warn('dialogue_roles_not_distinguished',
      'Distinguish roles visually (costume colour) so cuts read sound-off (n=1).'));
  }
  const taught = textList(s.taughtItems).map((t) => t.toLowerCase());
  const chart = textList(s.chartItems).map((t) => t.toLowerCase());
  if (!chart.length) {
    issues.push(fail('dialogue_no_end_chart',
      'No mnemonic end-chart — the saveable full-screen chart is the payoff of the Q&A (n=1).'));
  } else if (taught.length !== chart.length || taught.some((t, i) => t !== chart[i])) {
    issues.push(fail('dialogue_chart_mismatch',
      'End-chart does not exactly match taught items/order — chart from the taught list, nothing added or reordered (n=1).'));
  }
  const minHold = Math.max(2, chart.length * 0.7);
  if (chart.length && (!num(s.chartHoldSec) || s.chartHoldSec < minHold)) {
    issues.push(warn('dialogue_chart_hold_too_short',
      'End-chart hold too short for its row count — hold scaled by rows so it is screenshot/saveable (n=1 hypothesis).'));
  }
  if (s.savePrompt !== true) {
    issues.push(warn('dialogue_no_save_prompt',
      'Add a save prompt on the end-chart (n=1).'));
  }
  return { issues };
}

// --- Readings: cover-first-frame promise pair (Asendify, vendor) ---
export function coverFirstFramePromiseAudit(input: {
  promiseLine?: string; coverSubject?: string; firstSceneSubject?: string;
  coverClaimTokens?: string[]; firstSceneTokens?: string[];
  coverWordsImmediately?: boolean;
  ctrHigh?: boolean; introRetentionHigh?: boolean;
  changedHalvesPerTest?: number;
}): { issues: SweepIssue[]; diagnostic: string | null } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['promiseLine', 'coverSubject', 'firstSceneSubject',
    'coverClaimTokens', 'firstSceneTokens', 'coverWordsImmediately',
    'ctrHigh', 'introRetentionHigh', 'changedHalvesPerTest']);
  if (!s) return { issues: [fail('sweep20_corrupt', 'Cover-promise input corrupt — withheld.')], diagnostic: null };
  if (!hasText(s.promiseLine)) {
    issues.push(warn('cover_no_promise_line',
      'Derive cover + first scene from one promise_line at script stage (vendor synthesis, n=1).'));
  }
  const cover = cleanText(s.coverSubject, 200, 'Cover subject', issues).trim().toLowerCase();
  const first = cleanText(s.firstSceneSubject, 200, 'First-scene subject', issues).trim().toLowerCase();
  if (!cover || cover !== first) {
    issues.push(warn('cover_first_subject_mismatch',
      'Cover subject/state does not match the first scene — cover and opening are one promise (vendor synthesis, n=1).'));
  }
  const firstTokens = lowerSet(s.firstSceneTokens);
  const missing = [...lowerSet(s.coverClaimTokens)].filter((t) => !firstTokens.has(t));
  if (missing.length) {
    issues.push(warn('cover_claim_tokens_not_in_first_scene',
      'Cover claim tokens absent from first scene visual/text — say/show the cover words immediately (vendor synthesis, n=1).'));
  }
  if (s.coverWordsImmediately !== true) {
    issues.push(warn('cover_words_not_immediate',
      'Cover words must be spoken or shown immediately in the opening (vendor synthesis, n=1).'));
  }
  if (num(s.changedHalvesPerTest) && s.changedHalvesPerTest > 1) {
    issues.push(warn('cover_test_changed_both_halves',
      'Change one half (cover or opening) per test, never both — otherwise the 2x2 diagnosis is unreadable (vendor synthesis, n=1).'));
  }
  let diagnostic: string | null = null;
  if (typeof s.ctrHigh === 'boolean' && typeof s.introRetentionHigh === 'boolean') {
    diagnostic = s.ctrHigh && s.introRetentionHigh ? 'promise kept: cover earns click, opening keeps it (hypothesis)'
      : s.ctrHigh ? 'promise mismatch: cover earns click, opening breaks it — fix opening first (hypothesis)'
      : s.introRetentionHigh ? 'cover weak, opening strong — fix cover first (hypothesis)'
      : 'both weak — rework promise_line before testing halves (hypothesis)';
  }
  return { issues, diagnostic };
}

// --- Readings: cliffhanger desire vs enjoyment (peer-reviewed via secondary) ---
export function cliffhangerPayoffAudit(input: {
  nextPartPullScore?: number; thisPartPayoffScore?: number;
  openQuestionAdvanced?: boolean; openQuestionReset?: boolean;
  endingDevice?: string; previousEndingDevices?: string[];
  falseCliffhangerDissolvedImmediately?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['nextPartPullScore', 'thisPartPayoffScore',
    'openQuestionAdvanced', 'openQuestionReset', 'endingDevice',
    'previousEndingDevices', 'falseCliffhangerDissolvedImmediately']);
  if (!s) return { issues: [fail('sweep20_corrupt', 'Cliffhanger input corrupt — withheld.')] };
  const note = 'peer-reviewed via secondary summary; transfer to short-form is a hypothesis';
  if (!num(s.nextPartPullScore) || !num(s.thisPartPayoffScore)) {
    issues.push(warn('cliffhanger_scores_not_separate',
      `Score next_part_pull and this_part_payoff separately — cliffhangers raise desire, not enjoyment (${note}).`));
  } else if (s.nextPartPullScore >= 7 && s.thisPartPayoffScore < 5) {
    issues.push(fail('cliffhanger_pull_without_payoff',
      `High next-part pull with low this-part payoff — never ship on pull alone (${note}; thresholds are hypotheses).`));
  }
  if (s.openQuestionReset === true || s.openQuestionAdvanced !== true) {
    issues.push(warn('cliffhanger_question_not_advanced',
      `Advance the cross-episode open question each part, never reset it (${note}).`));
  }
  const device = cleanText(s.endingDevice, 120, 'Ending device', issues).trim().toLowerCase();
  if (device && lowerSet(s.previousEndingDevices).has(device)) {
    issues.push(warn('cliffhanger_ending_device_repeated',
      `Same ending device as a previous part — same-device fatigue (${note}).`));
  }
  if (s.falseCliffhangerDissolvedImmediately === true) {
    issues.push(warn('cliffhanger_false_dissolved',
      `False cliffhanger dissolved in next part's opening — the payoff debt must be real (${note}).`));
  }
  return { issues };
}

// --- Readings: Shorts retro-link chain (secondary; re-verify docs) ---
export function shortsRetroLinkAudit(input: {
  parts?: Array<{ partNumber?: number; published?: boolean; title?: string }>;
  relatedLinks?: Array<{ fromPart?: number; toPart?: number }>;
  playlistOrder?: number[]; advancedAccess?: boolean;
  fallbackPlan?: string; autoPostAttempted?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['parts', 'relatedLinks', 'playlistOrder',
    'advancedAccess', 'fallbackPlan', 'autoPostAttempted']);
  if (!s) return { issues: [fail('sweep20_corrupt', 'Shorts-series input corrupt — withheld.')] };
  const note = 'secondary summary of platform docs — re-verify before relying, n=1';
  const parts = Array.isArray(s.parts) ? s.parts.filter(isRec) : [];
  const published = new Set(parts.filter((p) => p.published === true && num(p.partNumber))
    .map((p) => p.partNumber as number));
  parts.forEach((p) => {
    const title = cleanText(p.title, 200, 'Part title', issues);
    if (num(p.partNumber) && title
      && !new RegExp(`part\\s*${p.partNumber}\\s*$`, 'i').test(title.trim())) {
      issues.push(warn('shorts_part_number_not_at_title_end',
        `Part number belongs at the end of the title, after the hook (${note}).`));
    }
  });
  if (Array.isArray(s.relatedLinks)) s.relatedLinks.filter(isRec).forEach((link) => {
    if (num(link.toPart) && !published.has(link.toPart)) {
      issues.push(fail('shorts_link_to_unpublished',
        `Related-video link targets an unpublished part — post N+1 first, then retro-link N (${note}).`));
    }
  });
  if (Array.isArray(s.playlistOrder)) {
    const order = s.playlistOrder.filter(num);
    if (order.some((v, i) => i > 0 && v < order[i - 1])) {
      issues.push(fail('shorts_playlist_out_of_watch_order',
        `Shorts-only playlist added out of watch order — it cannot be reordered later (${note}).`));
    }
  }
  if (s.advancedAccess !== true && !hasText(s.fallbackPlan)) {
    issues.push(warn('shorts_no_access_fallback',
      `Related-video linking needs advanced access — preflight it and plan the playlist+pinned fallback (${note}).`));
  }
  if (s.autoPostAttempted === true) {
    issues.push(fail('shorts_auto_post_attempted',
      'Series export is a publish checklist only — nothing auto-posts; human approval gate unchanged.'));
  }
  return { issues };
}

// --- Readings: temporal caption occlusion (peer-reviewed via secondary) ---
export function captionOcclusionAudit(input: {
  placements?: Array<{ region?: string; startSec?: number; endSec?: number }>;
}): { issues: SweepIssue[]; occlusionSecondsByRegion: Record<string, number> } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['placements']);
  if (!s || !Array.isArray(s.placements)) {
    return { issues: [fail('sweep20_corrupt', 'Caption-occlusion input corrupt — withheld.')], occlusionSecondsByRegion: {} };
  }
  const note = 'peer-reviewed eye-tracking via secondary summary; transfer is a hypothesis';
  const byRegion: Record<string, number> = {};
  s.placements.filter(isRec).forEach((p) => {
    const region = String(p.region ?? 'other').toLowerCase();
    const dur = num(p.startSec) && num(p.endSec) && p.endSec > p.startSec
      ? p.endSec - p.startSec : 0;
    byRegion[region] = (byRegion[region] ?? 0) + dur;
    if ((region === 'face' || region === 'mouth') && dur > 0) {
      issues.push(fail('caption_occludes_face',
        `Caption occludes ${region} — faces hold highest sustained gaze and are hard-excluded always (${note}).`));
    }
    if ((region === 'title' || region === 'hook') && num(p.startSec) && p.startSec < 3 && dur > 0) {
      issues.push(warn('caption_occludes_title_early',
        `Caption occludes title/hook in the first ~3s, when static-text gaze peaks — hard-exclude early, soft after (${note}).`));
    }
  });
  return { issues, occlusionSecondsByRegion: byRegion };
}

// --- Readings: per-face range grading (Infinite Creation guide) ---
export function skinToneRangeGradeAudit(input: {
  faces?: Array<{
    hueDeviation?: number; shadowCrushed?: boolean; isDarkest?: boolean;
  }>;
  gradeOrder?: string[]; meanOnly?: boolean;
  skinSilentlyLightenedOrDarkened?: boolean;
}): { issues: SweepIssue[]; hueDeviationRange: number | null } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['faces', 'gradeOrder', 'meanOnly',
    'skinSilentlyLightenedOrDarkened']);
  if (!s) return { issues: [fail('sweep20_corrupt', 'Skin-tone input corrupt — withheld.')], hueDeviationRange: null };
  const faces = Array.isArray(s.faces) ? s.faces.filter(isRec) : [];
  const devs = faces.map((f) => f.hueDeviation).filter(num);
  const range = devs.length ? Math.max(...devs) - Math.min(...devs) : null;
  if (faces.length < 1 || !devs.length) {
    issues.push(warn('skin_faces_not_sampled',
      'Sample every face before grading — per-face range, not a global mean (guide, n=1).'));
  }
  if (s.meanOnly === true) {
    issues.push(warn('skin_mean_only_grading',
      'Mean-only skin grading hides the range — lightest-optimised grades leave darker skin muddy (guide, n=1).'));
  }
  if (range !== null && range > 10) {
    issues.push(warn('skin_hue_deviation_range_wide',
      'Per-face hue deviation range is wide — grade the range of faces, hue rotation before saturation (guide, n=1; threshold is a hypothesis).'));
  }
  if (faces.some((f) => f.isDarkest === true && f.shadowCrushed === true)) {
    issues.push(fail('skin_darkest_face_shadow_crushed',
      'Darkest face shadow-crushed — curves crush darker shadow first; check the darkest face explicitly (guide, n=1).'));
  }
  const order = textList(s.gradeOrder).map((t) => t.toLowerCase());
  const idx = (re: RegExp) => order.findIndex((t) => re.test(t));
  const wb = idx(/white.?balance|\bwb\b/); const hue = idx(/hue/); const sat = idx(/saturation/);
  if ((wb >= 0 && hue >= 0 && wb > hue) || (hue >= 0 && sat >= 0 && hue > sat)) {
    issues.push(warn('skin_grade_order_wrong',
      'Grade order is white balance > hue > saturation (guide, n=1).'));
  }
  if (s.skinSilentlyLightenedOrDarkened === true) {
    issues.push(fail('skin_silently_altered',
      'Skin silently lightened/darkened — flag it, never alter skin tone without disclosure and human approval.'));
  }
  return { issues, hueDeviationRange: range };
}

export function sweep20261220PromptBlock(input: {
  niche?: string; goal?: string; buyerDetail?: string;
  userOverrideMode?: string;
}): string {
  const issues: SweepIssue[] = [];
  const s = snap(input ?? {}, ['niche', 'goal', 'buyerDetail', 'userOverrideMode']) ?? {};
  const niche = cleanText(s.niche, 120, 'Niche', issues).toLowerCase();
  const goal = cleanText(s.goal, 300, 'Goal', issues).toLowerCase();
  const buyerDetail = cleanText(s.buyerDetail, 1200, 'Buyer detail', issues);
  const hay = `${niche} ${goal}`;
  const rules: string[] = [
    'Cover + first frame are one promise: same subject/state/claim, cover words spoken/shown immediately; change one half per test (vendor synthesis, n=1).',
    'Captions never occlude faces/mouths; avoid covering title/hook in the first ~3s (peer-reviewed via secondary, transfer hypothesis).',
  ];
  if (/fitness|gym|workout|form|exercise|strength|mobility/.test(hay)) {
    rules.push('Fitness form: name the correct body shape (arrow vs T) with contact-point dots and an overhead clip when the cue is a shape; wrong-pattern hook names the error, shows faulty posture + cost, ordered numbered setup steps each cued on screen as performed, full correct rep to close. Tension-shift: tensionFrom/tensionTo, overlay muscle equals named target, guide angle visibly changes. Setup micro-pairs silent, <=~5s/pair, static camera, glow on corrected contact point. Joint angles: camera per variable (side for spine, top-down for foot/knee), numeric angle only with annotation line. Poll series: part A variants+vote, part B inset replay + vote result + per-variant verdict + winner; never render B before vote/labels.');
  }
  if (/food|recipe|cooking|kitchen|asmr/.test(hay)) {
    rules.push('Food: diegetic-only mode mutes BGM/voice, >=3 distinct process sounds, finished frame both ends, cuts on sound events. without-X hooks only when the method genuinely removes X, with visible substitute + one time/temp stamp. Recipe compression per step: skip dead prep, speed-up only transformation, never real-time waiting; mid re-engagement over ~30s, payoff at end.');
  }
  if (/education|exam|upsc|study|learn|physics|science|teach/.test(hay)) {
    rules.push('Education: A/B demo simultaneous side-by-side, verdict seen before derivation, derivation reuses demo labels/values exactly (no new numbers). Self-dialogue Q&A with role tags distinguished by costume colour, ending on a saveable mnemonic chart that exactly matches taught items/order, hold scaled by rows, save prompt.');
  }
  if (/series|part 2|cliffhanger|multi-part|episode/.test(hay)) {
    rules.push('Series: score next_part_pull and this_part_payoff separately, never ship on pull alone; advance the open question, vary the ending device (peer-reviewed via secondary, transfer hypothesis). Shorts series is a manual publish checklist: post N+1, retro-link N, playlist in watch order (cannot reorder), part number at end of title; re-verify platform docs; nothing auto-posts.');
  }
  if (/colour|color|skin|grade|grading|beauty|portrait/.test(hay)) {
    rules.push('Colour/skin: sample every face, grade per-face hue deviation range not the mean, shadow-check the darkest face, order white balance > hue > saturation; never silently lighten or darken skin (guide, n=1).');
  }
  if (buyerDetail) rules.push(`Buyer-supplied detail (only figures allowed): ${buyerDetail}`);
  else rules.push('No buyer figures supplied — keep figure-free or ask; never invent amounts, prices, specs, offers or results.');
  for (const i of issues) rules.push(i.message);
  return [
    `Technique sweep 20 Dec 2026 (${SWEEP_20261220_EVIDENCE}):`,
    ...rules.map((r) => `- ${r}`),
    '- Human approval gate unchanged; nothing auto-publishes; licence unknown stays unknown.',
  ].join('\n');
}
