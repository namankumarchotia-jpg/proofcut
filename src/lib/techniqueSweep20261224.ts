/**
 * Technique sweep 2026-12-24 integration (TECHNIQUE_BACKLOG.md;
 * high-priority subset). Advisory audits + prompt rules only:
 * providerCalls 0, publishes false, human approval unchanged,
 * nothing clears a licence or weakens an existing gate.
 * Creator techniques n=1; readings peer-reviewed in other contexts,
 * transfer to reels is a hypothesis; thresholds are working
 * hypotheses. Figures only from caller/buyerDetail.
 */
import { techniqueTextWithheld } from './techniqueIntegration20261215';

export interface SweepIssue { code: string; severity: 'fail' | 'warn'; message: string }
const fail = (code: string, message: string): SweepIssue => ({ code, severity: 'fail', message });
const warn = (code: string, message: string): SweepIssue => ({ code, severity: 'warn', message });
export const SWEEP_20261224_EVIDENCE =
  'n=1 per creator technique (24 Dec 2026 sweep: Instagram study/DIY/photo/fashion, YouTube typography/colour/B-roll/speed-ramp); readings lexical-load, redundancy, attentional-blink, causal-memory peer-reviewed in lab/subtitle/narrative contexts, transfer to reels is a hypothesis; thresholds are working hypotheses; creator/vendor numbers are claims';
export const SWEEP_20261224_ADVISORY = Object.freeze({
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
    issues.push(fail('sweep24_text_withheld',
      `${label} withheld — sensitive/guarantee/injection or corrupt text is never echoed or used to steer; rewrite it. Human approval gate unchanged.`));
    return '';
  }
  return v;
}
const hasText = (v: unknown): v is string =>
  typeof v === 'string' && v.trim().length > 0 && !techniqueTextWithheld(v);

// IG @lockinwithmac: three-zone dense page, overlay updates
export function threeZonePageAudit(input: {
  zones?: string[]; scenes?: Array<{ conceptStated?: boolean; visualInFrame?: boolean }>;
  overlayUpdate?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['zones', 'scenes', 'overlayUpdate']);
  if (!s) return { issues: [fail('sweep24_corrupt', 'Three-zone input corrupt — withheld.')] };
  const zones = Array.isArray(s.zones) ? s.zones.filter(hasText) : [];
  if (zones.length !== 3) issues.push(warn('page_zones_not_three',
    'One topic per canvas in three labelled zones (concept / visual proof / comparison) (n=1).'));
  const scenes = Array.isArray(s.scenes) ? s.scenes.filter(isRec) : [];
  if (scenes.some((x) => x.conceptStated === true && x.visualInFrame !== true))
    issues.push(warn('concept_no_visual',
      'Concept stated with no co-located diagram/table/flowchart in same scene (n=1).'));
  if (s.overlayUpdate !== true) issues.push(warn('no_overlay_update',
    'Later additions layer transparently over frozen base frame, not a fresh page (n=1).'));
  return { issues };
}

// IG @oxford_uni: multi-voice vox-pop sampler
export function voxPopSamplerAudit(input: {
  segments?: Array<{ speaker?: string; claims?: number; seconds?: number; keywordCaption?: boolean }>;
  clipsLicenceRecorded?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['segments', 'clipsLicenceRecorded']);
  if (!s) return { issues: [fail('sweep24_corrupt', 'Vox-pop input corrupt — withheld.')] };
  const segs = Array.isArray(s.segments) ? s.segments.filter(isRec) : [];
  if (segs.some((x) => num(x.claims) && x.claims > 1)) issues.push(warn('sampler_multi_claim',
    'One claim per speaker; variety is the retention engine (n=1).'));
  if (segs.some((x) => num(x.seconds) && x.seconds > 8)) issues.push(warn('sampler_segment_long',
    'Sampler segment running into lecture length — cut on speaker change sooner (n=1).'));
  if (segs.some((x) => x.keywordCaption !== true)) issues.push(warn('sampler_no_keyword',
    'Each claim gets a big keyword caption pop (n=1).'));
  if (s.clipsLicenceRecorded !== true) issues.push(fail('sampler_licence_unrecorded',
    'Creator-supplied clips only, licence recorded per clip — never assume free (n=1).'));
  return { issues };
}

// IG @playtolabs: hidden-object reveal experiment
export function hiddenObjectRevealAudit(input: {
  order?: string[]; footageLicenceRecorded?: boolean; impliedOwnExperiment?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['order', 'footageLicenceRecorded', 'impliedOwnExperiment']);
  if (!s) return { issues: [fail('sweep24_corrupt', 'Hidden-object input corrupt — withheld.')] };
  const order = Array.isArray(s.order) ? s.order.filter(hasText) : [];
  const want = ['invisible', 'intervention', 'visible', 'name-principle'];
  if (want.some((w, i) => order[i] !== w)) issues.push(warn('reveal_order_wrong',
    'Order: invisible → intervention → visible → name the principle; never name it before the state change (n=1).'));
  if (s.footageLicenceRecorded !== true) issues.push(fail('demo_licence_unrecorded',
    'Stock/demo footage licence must be recorded (n=1).'));
  if (s.impliedOwnExperiment === true) issues.push(fail('demo_false_ownership',
    'Never imply a sourced clip is the creator own experiment (n=1).'));
  return { issues };
}

// IG @vt.physics: misconception correction with control contrast
export function misconceptionControlAudit(input: {
  beats?: string[]; correctionClaim?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['beats', 'correctionClaim']);
  if (!s) return { issues: [fail('sweep24_corrupt', 'Misconception input corrupt — withheld.')] };
  const beats = Array.isArray(s.beats) ? s.beats.filter(hasText) : [];
  if (s.correctionClaim === true && !beats.includes('control-variant'))
    issues.push(warn('correction_assertion_only',
      'Correction claim with no control/contrast beat where effect disappears is assertion-only (n=1).'));
  if (s.correctionClaim === true && !beats.includes('wrong-assumption'))
    issues.push(warn('correction_no_assumption',
      'Name the wrong assumption before the true mechanism (n=1).'));
  return { issues };
}

// IG @lonefoxhome: additive-layer illusion, same-colour merge
export function additiveLayerHackAudit(input: {
  splitProofFirstFrame?: boolean; addedLayers?: number; colourMatched?: boolean;
  multiCaseProof?: boolean; demolitionRequired?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['splitProofFirstFrame', 'addedLayers', 'colourMatched', 'multiCaseProof', 'demolitionRequired']);
  if (!s) return { issues: [fail('sweep24_corrupt', 'Additive-layer input corrupt — withheld.')] };
  if (s.splitProofFirstFrame !== true) issues.push(warn('hack_no_split_proof',
    'Split before/after proof in frame 1 (n=1).'));
  if (num(s.addedLayers) && s.addedLayers > 1) issues.push(warn('hack_multi_layer',
    'One additive step carries the hack; extra layers dilute it (n=1).'));
  if (s.colourMatched !== true) issues.push(warn('hack_seam_visible',
    'Colour/material match hides the seam so two parts read as one (n=1).'));
  if (s.multiCaseProof !== true) issues.push(warn('hack_single_case',
    'Close with multi-room/multi-case proof montage (n=1).'));
  if (s.demolitionRequired === true) issues.push(warn('hack_demolition',
    'Prefer additive version over demolition/replacement where brief allows (n=1).'));
  return { issues };
}

// IG @photoknack.in: three-movement cinematic B-roll
export function brollMovementAudit(input: {
  movements?: string[];
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['movements']);
  if (!s) return { issues: [fail('sweep24_corrupt', 'B-roll movement input corrupt — withheld.')] };
  const mv = Array.isArray(s.movements) ? s.movements.filter(hasText) : [];
  for (let i = 2; i < mv.length; i++)
    if (mv[i] === mv[i - 1] && mv[i] === mv[i - 2]) {
      issues.push(warn('broll_movement_repeat',
        'Three consecutive same-movement B-roll scenes — rotate push-rotate / curved-pan-centred / foreground-reveal (n=1).'));
      break;
    }
  return { issues };
}

// YT Abhay PS Rajawat: genre-matched font personality router
export function fontPersonalityAudit(input: {
  niche?: string; fontPersonality?: string; families?: number; weightHierarchy?: boolean;
  fontLicenceRecorded?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['niche', 'fontPersonality', 'families', 'weightHierarchy', 'fontLicenceRecorded']);
  if (!s) return { issues: [fail('sweep24_corrupt', 'Font router input corrupt — withheld.')] };
  const niche = hasText(s.niche) ? s.niche.toLowerCase() : '';
  const font = hasText(s.fontPersonality) ? s.fontPersonality.toLowerCase() : '';
  if (/finance|education|explainer/.test(niche) && font && !/neutral|sans/.test(font))
    issues.push(warn('font_genre_mismatch', 'Finance/education routes to clean neutral sans (n=1).'));
  if (/fitness|comedy|impact/.test(niche) && font && !/heavy|display|condensed/.test(font))
    issues.push(warn('font_genre_mismatch', 'Fitness/comedy routes to heavy condensed/display (n=1).'));
  if (/story|cinematic|emotional/.test(niche) && font && !/serif/.test(font))
    issues.push(warn('font_genre_mismatch', 'Storytelling routes to elegant serif accents (n=1).'));
  if (num(s.families) && s.families > 2) issues.push(warn('font_too_many_families',
    'Cap 1–2 families per reel; hierarchy from weight contrast inside one family (n=1).'));
  if (s.weightHierarchy !== true) issues.push(warn('font_weight_flat',
    'Bold header / regular body / light subtext weight hierarchy required (n=1).'));
  if (s.fontLicenceRecorded !== true) issues.push(fail('font_licence_unrecorded',
    'Font files licence-checked (OFL/licensed only), licence recorded per family (n=1).'));
  return { issues };
}

// YT Kyle Meshna: HSV-space saturation
export function hsvSaturationAudit(input: {
  colourSpace?: string; purityGain?: number; skinExcluded?: boolean;
  clippedFractionBefore?: number; clippedFractionAfter?: number; skinSaturationDelta?: number;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['colourSpace', 'purityGain', 'skinExcluded', 'clippedFractionBefore', 'clippedFractionAfter', 'skinSaturationDelta']);
  if (!s) return { issues: [fail('sweep24_corrupt', 'HSV saturation input corrupt — withheld.')] };
  if (s.colourSpace !== 'hsv' && s.colourSpace !== 'hsl') issues.push(warn('saturation_rgb_naive',
    'Saturation step in HSV/HSL space, not naive RGB multiplication (n=1, validate on panel).'));
  if (s.skinExcluded !== true) issues.push(warn('saturation_skin_unprotected',
    'Skin-hue exclusion on purity gain (n=1).'));
  if (num(s.clippedFractionBefore) && num(s.clippedFractionAfter) && s.clippedFractionAfter > s.clippedFractionBefore + 0.02)
    issues.push(warn('saturation_clipping',
      'Grade gains colour by clipping — capped purity gain instead (n=1).'));
  if (num(s.skinSaturationDelta) && Math.abs(s.skinSaturationDelta) > 0.15)
    issues.push(warn('saturation_skin_shift', 'Skin saturation moved too far with global purity (n=1).'));
  return { issues };
}

// YT BBC Fresh: master-shot baseline + overlapping-action handles
export function matchOnActionAudit(input: {
  hasMaster?: boolean; clips?: Array<{ handleBeforeSec?: number; handleAfterSec?: number; licenceRecorded?: boolean }>;
  scaleCutsPhaseMatched?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['hasMaster', 'clips', 'scaleCutsPhaseMatched']);
  if (!s) return { issues: [fail('sweep24_corrupt', 'Match-on-action input corrupt — withheld.')] };
  if (s.hasMaster !== true) issues.push(warn('coverage_no_master',
    'Continuous wide master first as orientation/safety net, then tight repeats (n=1).'));
  const clips = Array.isArray(s.clips) ? s.clips.filter(isRec) : [];
  if (clips.some((c) => !num(c.handleBeforeSec) || !num(c.handleAfterSec) || c.handleBeforeSec <= 0 || c.handleAfterSec <= 0))
    issues.push(warn('coverage_no_handles',
      'Prefer clips with usable action handles before/after the peak (n=1).'));
  if (clips.some((c) => c.licenceRecorded !== true)) issues.push(fail('coverage_licence_unrecorded',
    'Stock/clip licence recorded per asset, unknown labelled (n=1).'));
  if (s.scaleCutsPhaseMatched !== true) issues.push(warn('coverage_phase_mismatch',
    'Wide-to-tight cuts land on same phase of motion (n=1).'));
  return { issues };
}

// YT Justin Serran: keyframed directional motion blur synced to ramp peak
export function rampMotionBlurAudit(input: {
  peakSpeed?: number; blurAtPeak?: number; blurAtHold?: number; directionAligned?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['peakSpeed', 'blurAtPeak', 'blurAtHold', 'directionAligned']);
  if (!s) return { issues: [fail('sweep24_corrupt', 'Ramp blur input corrupt — withheld.')] };
  if (num(s.peakSpeed) && s.peakSpeed > 1.5 && (!num(s.blurAtPeak) || s.blurAtPeak <= 0))
    issues.push(warn('ramp_no_blur', 'High-speed segment with zero blur strobes — blur envelope ∝ speed (n=1).'));
  if (num(s.blurAtHold) && s.blurAtHold > 0) issues.push(warn('ramp_blur_in_hold',
    'Blur returns to zero at normal-speed holds (n=1).'));
  if (s.directionAligned !== true) issues.push(warn('ramp_blur_direction',
    'Directional blur aligned to dominant motion vector (n=1).'));
  return { issues };
}

// YT Justin Serran: ramp-across-the-cut whip transition
export function whipTransitionAudit(input: {
  rampOutPeak?: number; rampInPeak?: number; blurSpansSeam?: boolean; highSpeedHoldSec?: number;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['rampOutPeak', 'rampInPeak', 'blurSpansSeam', 'highSpeedHoldSec']);
  if (!s) return { issues: [fail('sweep24_corrupt', 'Whip transition input corrupt — withheld.')] };
  if (num(s.rampOutPeak) && num(s.rampInPeak) && Math.abs(s.rampOutPeak - s.rampInPeak) > 0.25)
    issues.push(warn('whip_peak_mismatch', 'Matched peak speed across the seam (n=1).'));
  if (s.blurSpansSeam !== true) issues.push(warn('whip_no_seam_blur',
    'Directional blur layer spans the join (n=1).'));
  if (num(s.highSpeedHoldSec) && s.highSpeedHoldSec > 0.6) issues.push(warn('whip_hold_long',
    'Neither side holds high speed long enough to lose the subject (n=1).'));
  return { issues };
}

// YT Umar: beat-fit nest
export function beatFitNestAudit(input: {
  endOffsetFrames?: number; uniformScale?: number; curveReshaped?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['endOffsetFrames', 'uniformScale', 'curveReshaped']);
  if (!s) return { issues: [fail('sweep24_corrupt', 'Beat-fit input corrupt — withheld.')] };
  if (num(s.endOffsetFrames) && Math.abs(s.endOffsetFrames) > 1)
    issues.push(warn('beatfit_off_beat', 'Wrapped clip end snaps to beat within one frame (n=1).'));
  if (num(s.uniformScale) && (s.uniformScale > 1.6 || s.uniformScale < 0.6))
    issues.push(warn('beatfit_scale_cap', 'Cap uniform scale so slow-mo sections stay readable (n=1).'));
  if (s.curveReshaped === true) issues.push(warn('beatfit_curve_distorted',
    'Fit duration by uniform time-scale of wrapped clip, never reshape internal ramp curve (n=1).'));
  return { issues };
}

// Readings Krejtz et al 2016: lexical-load caption timing
export function lexicalLoadAudit(input: {
  cues?: Array<{ text?: string; dwellSec?: number }>;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['cues']);
  if (!s) return { issues: [fail('sweep24_corrupt', 'Lexical-load input corrupt — withheld.')] };
  const cues = Array.isArray(s.cues) ? s.cues.filter(isRec) : [];
  for (const c of cues) {
    if (!hasText(c.text) || !num(c.dwellSec)) continue;
    const words = c.text.split(/\s+/).filter(Boolean);
    // Long words + numbers/proper nouns cost fixations (transfer hypothesis);
    // working budget: 0.28s/word + 0.18s per long/heavy word.
    const heavy = words.filter((w) => w.replace(/[^A-Za-z0-9]/g, '').length >= 8 || /\d/.test(w)).length;
    const need = words.length * 0.28 + heavy * 0.18;
    if (c.dwellSec < need) {
      issues.push(warn('caption_lexical_overload',
        'Cue lexical load exceeds dwell even if CPS passes — split at heavy word, pre-teach term, or extend dwell (eye-tracking n=122, transfer hypothesis).'));
      break;
    }
  }
  return { issues };
}

// Readings Mayer, Heiser & Lonn 2001: conditional redundancy
export function conditionalRedundancyAudit(input: {
  scenes?: Array<{ visualComplexity?: number; captionStyle?: string; accessibleTrackKept?: boolean }>;
  soundAssumedOn?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['scenes', 'soundAssumedOn']);
  if (!s) return { issues: [fail('sweep24_corrupt', 'Redundancy input corrupt — withheld.')] };
  const scenes = Array.isArray(s.scenes) ? s.scenes.filter(isRec) : [];
  if (scenes.some((x) => x.accessibleTrackKept !== true))
    issues.push(fail('accessible_track_removed',
      'Full accessible verbatim track is never deleted; redundancy routing only changes burned style (transfer hypothesis).'));
  if (s.soundAssumedOn === true && scenes.some((x) => num(x.visualComplexity) && x.visualComplexity >= 0.7 && x.captionStyle === 'verbatim'))
    issues.push(warn('redundancy_split_attention',
      'Dense-demo scene with full verbatim burned captions splits visual attention — keyword labels near referent + sidecar track (4 experiments, transfer hypothesis).'));
  return { issues };
}

// Readings Dux & Marois 2009: attentional-blink spacing
export function attentionalBlinkAudit(input: {
  mustNoticeMs?: number[]; boundComposite?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['mustNoticeMs', 'boundComposite']);
  if (!s) return { issues: [fail('sweep24_corrupt', 'Attentional-blink input corrupt — withheld.')] };
  const t = (Array.isArray(s.mustNoticeMs) ? s.mustNoticeMs.filter(num) : []).slice().sort((a, b) => a - b);
  for (let i = 1; i < t.length; i++) {
    const gap = t[i] - t[i - 1];
    if (gap >= 200 && gap <= 500 && s.boundComposite !== true) {
      issues.push(warn('attentional_blink_gap',
        'Second must-notice beat 200–500ms after first risks being missed — bind into one frame, move past ~600ms, or repeat (RSVP review, transfer hypothesis).'));
      break;
    }
  }
  return { issues };
}

// Readings Parra & Radvansky 2026: causal-consequence memory
export function causalConsequenceAudit(input: {
  keyClaim?: string; consequenceBeats?: number; antecedentBeats?: number; nearEventBoundary?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['keyClaim', 'consequenceBeats', 'antecedentBeats', 'nearEventBoundary']);
  if (!s) return { issues: [fail('sweep24_corrupt', 'Causal-memory input corrupt — withheld.')] };
  if (hasText(s.keyClaim) && (!num(s.consequenceBeats) || s.consequenceBeats < 1))
    issues.push(warn('claim_no_consequence',
      'Key claim needs later beats that visibly happen because of it, not only setup before it (narrative reanalysis, transfer hypothesis).'));
  if (hasText(s.keyClaim) && s.nearEventBoundary !== true)
    issues.push(warn('claim_no_boundary',
      'Place key claim near an event boundary (goal/place/action shift) with re-anchor label after (transfer hypothesis).'));
  return { issues };
}

export function sweep20261224PromptBlock(input: {
  niche?: string; goal?: string; buyerDetail?: string; userOverrideMode?: string;
}): string {
  const issues: SweepIssue[] = [];
  const s = snap(input ?? {}, ['niche', 'goal', 'buyerDetail', 'userOverrideMode']) ?? {};
  const niche = cleanText(s.niche, 120, 'Niche', issues).toLowerCase();
  const goal = cleanText(s.goal, 300, 'Goal', issues).toLowerCase();
  const buyerDetail = cleanText(s.buyerDetail, 1200, 'Buyer detail', issues);
  const hay = `${niche} ${goal}`;
  const rules: string[] = [
    'Typography: route font personality by genre (finance/education neutral sans, fitness/comedy heavy display, storytelling serif accents), cap 1–2 families, hierarchy by weight; font licence recorded (n=1).',
    'Grade: saturation in HSV/HSL space with capped purity and skin exclusion; never gain colour by clipping skin (n=1). B-roll: wide master + tight repeat with action handles, match-on-action phase, licence per clip (n=1); rotate camera movements, never three same-movement scenes running (n=1).',
    'Speed ramps: directional blur envelope follows speed curve and dies at holds; whip transitions match peak speed + blur across seam; beat-fit by uniform scale of wrapped clip, never reshape curve (n=1).',
    'Captions: budget dwell by lexical load (long/rare words, names, numbers cost fixations), not CPS alone (eye-tracking, transfer hypothesis); dense demos get keyword labels near referent + full accessible track kept, verbatim burned captions only on simple visuals (transfer hypothesis).',
    'Attention/memory: never stack two must-notice beats 200–500ms apart — bind, space past ~600ms, or repeat (transfer hypothesis); key claim needs visible consequence beats after it and sits near an event boundary (transfer hypothesis).',
  ];
  if (/study|education|explainer|science|learn|notes/.test(hay)) {
    rules.push('Education: three-zone one-topic canvas with co-located diagram/table and overlay updates (n=1); same-question vox-pop sampler, one claim per speaker, keyword caption each (n=1); hidden-object order invisible→intervention→visible→name principle (n=1); misconception corrections need a control variant where effect disappears (n=1).');
  }
  if (/diy|home|renovation|hack|interior/.test(hay)) {
    rules.push('DIY hack: split proof frame 1, one additive layer, colour-match seam, multi-case proof close; prefer additive over demolition (n=1).');
  }
  if (buyerDetail) rules.push(`Buyer-supplied detail (only figures allowed): ${buyerDetail}`);
  else rules.push('No buyer figures supplied — keep figure-free or ask; never invent amounts, prices, doses, specs, offers or results.');
  for (const i of issues) rules.push(i.message);
  return [
    `Technique sweep 24 Dec 2026 (${SWEEP_20261224_EVIDENCE}):`,
    ...rules.map((r) => `- ${r}`),
    '- Human approval gate unchanged; nothing auto-publishes; licence unknown stays unknown.',
  ].join('\n');
}
