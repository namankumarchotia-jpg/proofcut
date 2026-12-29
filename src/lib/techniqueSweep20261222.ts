/**
 * Technique sweep 2026-12-22 integration (TECHNIQUE_BACKLOG.md;
 * high-priority subset). Advisory audits + prompt rules only:
 * providerCalls 0, publishes false, human approval unchanged,
 * nothing clears a licence or weakens an existing gate.
 * Creator techniques n=1; readings peer-reviewed in other
 * contexts, transfer to reels is a hypothesis; thresholds are
 * working hypotheses. Figures only from caller/buyerDetail.
 */
import { techniqueTextWithheld } from './techniqueIntegration20261215';

export interface SweepIssue { code: string; severity: 'fail' | 'warn'; message: string }
const fail = (code: string, message: string): SweepIssue => ({ code, severity: 'fail', message });
const warn = (code: string, message: string): SweepIssue => ({ code, severity: 'warn', message });
export const SWEEP_20261222_EVIDENCE =
  'n=1 per creator technique (22 Dec 2026 sweep: Instagram fitness/food/education/local-business, YouTube captions/colour/rhythm/story); readings cue-end, caption-cut, face-text, chosen-similarity, hero-last, motion-onset peer-reviewed in film/lab/contest contexts, transfer to reels is a hypothesis; thresholds are working hypotheses; creator/vendor numbers are claims';
export const SWEEP_20261222_ADVISORY = Object.freeze({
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
    issues.push(fail('sweep22_text_withheld',
      `${label} withheld — sensitive/guarantee/injection or corrupt text is never echoed or used to steer; rewrite it. Human approval gate unchanged.`));
    return '';
  }
  return v;
}
const hasText = (v: unknown): v is string =>
  typeof v === 'string' && v.trim().length > 0 && !techniqueTextWithheld(v);
const textList = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter(hasText).map((t) => t.trim()) : [];

// IG @runna: continuous top-to-bottom correction
export function continuousAuditAudit(input: {
  cues?: string[]; subjectStops?: boolean; stagedFaults?: boolean;
  disclosureLine?: string; intensityProofFinal?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['cues', 'subjectStops', 'stagedFaults', 'disclosureLine', 'intensityProofFinal']);
  if (!s) return { issues: [fail('sweep22_corrupt', 'Continuous audit input corrupt — withheld.')] };
  if (textList(s.cues).length > 4) issues.push(warn('continuous_audit_too_many_cues',
    'More than 4 correction cues — order head-to-toe, one cue per segment, keep it scannable (n=1).'));
  if (s.subjectStops === true) issues.push(warn('continuous_audit_subject_stops',
    'Subject stops between cues — the format is correction inside one unbroken moving take (n=1).'));
  if (s.stagedFaults === true && !hasText(s.disclosureLine)) issues.push(fail('continuous_audit_no_disclosure',
    'Staged faults performed without a disclosure line — disclose staged errors (n=1).'));
  if (s.intensityProofFinal !== true) issues.push(warn('continuous_audit_no_intensity_proof',
    'Close by proving corrected form holds at higher intensity/speed (n=1).'));
  return { issues };
}

// IG @exercise_holic_0713: condition dose card
export function conditionDoseCardAudit(input: {
  conditionTitle?: string; movements?: Array<{ name?: string; sets?: number; reps?: number }>;
  scopeLimitsLine?: string;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['conditionTitle', 'movements', 'scopeLimitsLine']);
  if (!s) return { issues: [fail('sweep22_corrupt', 'Dose card input corrupt — withheld.')] };
  if (!hasText(s.conditionTitle)) issues.push(warn('dose_card_no_condition_title',
    'Title the reel by the viewer condition it addresses (n=1).'));
  const mv = Array.isArray(s.movements) ? s.movements.filter(isRec) : [];
  if (mv.length > 3) issues.push(warn('dose_card_too_many_movements',
    'More than 3 movements — condition cards stay at three with persistent dose overlays (n=1).'));
  if (mv.some((m) => !num(m.sets) || !num(m.reps))) issues.push(fail('dose_card_missing_dose',
    'Every movement needs structured sets x reps for its dose overlay — never invent a dose (n=1).'));
  if (!hasText(s.scopeLimitsLine)) issues.push(fail('dose_card_no_scope_line',
    'Condition/health reel needs a scope/limits line baked in, not left to comments (n=1).'));
  return { issues };
}

// IG @foodie_incarnate: strata layer accumulation
export function layerAccumulationAudit(input: {
  setupShown?: boolean; layers?: Array<{ stateChange?: boolean }>; revealShot?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['setupShown', 'layers', 'revealShot']);
  if (!s) return { issues: [fail('sweep22_corrupt', 'Layer accumulation input corrupt — withheld.')] };
  if (s.setupShown !== true) issues.push(warn('layer_no_setup',
    'Show setup before first layer pass so accumulation reads (n=1).'));
  const layers = Array.isArray(s.layers) ? s.layers.filter(isRec) : [];
  if (layers.some((l) => l.stateChange !== true)) issues.push(warn('layer_no_state_change',
    'Layer shot without visible state change vs previous — cut it (n=1).'));
  if (s.revealShot !== true) issues.push(fail('layer_no_reveal',
    'No cross-section/scrape/slice reveal of the accumulated stack — that is the payoff (n=1).'));
  return { issues };
}

// IG @kamalesh_sarkar98: material state chain
export function materialStateChainAudit(input: {
  shots?: Array<{ materialState?: string; unrelatedBroll?: boolean }>;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['shots']);
  if (!s) return { issues: [fail('sweep22_corrupt', 'State chain input corrupt — withheld.')] };
  const shots = Array.isArray(s.shots) ? s.shots.filter(isRec) : [];
  if (shots.some((sh) => sh.unrelatedBroll === true)) issues.push(warn('state_chain_unrelated_broll',
    'Unrelated B-roll between material stations breaks continuity — sequence by state, not angle (n=1).'));
  for (let i = 1; i < shots.length; i++) {
    const a = String(shots[i - 1].materialState ?? '').toLowerCase().trim();
    const b = String(shots[i].materialState ?? '').toLowerCase().trim();
    if (a && a === b) { issues.push(warn('state_chain_same_state_repeat',
      'Two consecutive shots with same material state — merge or drop one (n=1).')); break; }
  }
  return { issues };
}

// IG @cuemath: mistaken-rule diagnosis
export function mistakenRuleAudit(input: {
  wrongAnswerShown?: boolean; inferredRule?: string; ruleGeneratesWrongAnswer?: boolean;
  diagnosticAction?: string; carelessFraming?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['wrongAnswerShown', 'inferredRule', 'ruleGeneratesWrongAnswer', 'diagnosticAction', 'carelessFraming']);
  if (!s) return { issues: [fail('sweep22_corrupt', 'Mistaken-rule input corrupt — withheld.')] };
  if (!hasText(s.inferredRule)) issues.push(fail('mistaken_rule_not_named',
    'Name the learner internal rule being applied, not just the wrong answer (n=1).'));
  if (hasText(s.inferredRule) && s.ruleGeneratesWrongAnswer !== true) issues.push(fail('mistaken_rule_unverified',
    'Inferred rule must actually generate the shown wrong answer, verifiable in-script (n=1).'));
  if (!hasText(s.diagnosticAction)) issues.push(warn('mistaken_rule_no_diagnostic',
    'Give a sample-collection diagnostic (collect recent attempts, look for repeating pattern) (n=1).'));
  if (s.carelessFraming === true) issues.push(warn('mistaken_rule_careless_framing',
    'No careless/silly-mistake framing without a named rule (n=1).'));
  return { issues };
}

// IG @smart_maths_classes: dense save sheet
export function denseSaveSheetAudit(input: {
  pairs?: number; minTypePxAtPhoneWidth?: number; holdSec?: number; saveForBanner?: string;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['pairs', 'minTypePxAtPhoneWidth', 'holdSec', 'saveForBanner']);
  if (!s) return { issues: [fail('sweep22_corrupt', 'Save sheet input corrupt — withheld.')] };
  if (num(s.pairs) && (s.pairs < 4 || s.pairs > 6)) issues.push(warn('save_sheet_pair_count',
    'Save sheet packs 4-6 contrast pairs; count capped by legibility floor, not script length (n=1).'));
  if (num(s.minTypePxAtPhoneWidth) && s.minTypePxAtPhoneWidth < 14) issues.push(fail('save_sheet_illegible',
    'Type below legibility floor at phone width — density must never become mush (threshold hypothesis, n=1).'));
  if (!hasText(s.saveForBanner)) issues.push(warn('save_sheet_no_banner',
    'Name the save use case on the sheet (save for exam revision etc.) (n=1).'));
  return { issues };
}

// IG @beauty_and_blake_dehradun: owner day-ledger
export function ownerDayLedgerAudit(input: {
  ownerFaceOpen?: boolean; storefrontShown?: boolean; realJobsShown?: number;
  clientProofInsert?: boolean; landmarkDirections?: string;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['ownerFaceOpen', 'storefrontShown', 'realJobsShown', 'clientProofInsert', 'landmarkDirections']);
  if (!s) return { issues: [fail('sweep22_corrupt', 'Owner ledger input corrupt — withheld.')] };
  if (s.ownerFaceOpen !== true) issues.push(warn('owner_ledger_no_owner_open',
    'Open on owner face naming the premise (n=1).'));
  if (!num(s.realJobsShown) || s.realJobsShown < 1) issues.push(warn('owner_ledger_no_real_jobs',
    'Show today real jobs in sequence, not stock/staged work (n=1).'));
  if (s.clientProofInsert !== true) issues.push(fail('owner_ledger_no_client_proof',
    'At least one unscripted client-proof moment required (n=1).'));
  if (!hasText(s.landmarkDirections)) issues.push(warn('owner_ledger_no_landmark',
    'Close with landmark-based directions a local knows, not just an address (n=1).'));
  return { issues };
}

// YT Patrik Key: two-font caption hierarchy
export function dualFontCaptionAudit(input: {
  chunks?: Array<{ emphasisWords?: number; wholeLineDisplayFont?: boolean }>;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['chunks']);
  if (!s) return { issues: [fail('sweep22_corrupt', 'Dual-font caption input corrupt — withheld.')] };
  const chunks = Array.isArray(s.chunks) ? s.chunks.filter(isRec) : [];
  if (chunks.some((c) => num(c.emphasisWords) && c.emphasisWords > 1)) issues.push(warn('dual_font_too_many_emphasis',
    'Max 1 emphasis word per caption chunk in display font + accent (n=1).'));
  if (chunks.some((c) => c.wholeLineDisplayFont === true)) issues.push(fail('dual_font_whole_line',
    'Whole line in display font kills hierarchy — plain sans carries, display font emphasises (n=1).'));
  return { issues };
}

// YT Adobe/Film Riot: caption chunk spec
export function captionChunkSpecAudit(input: {
  chunks?: Array<{ chars?: number; durationSec?: number; gapFrames?: number; lines?: number }>;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['chunks']);
  if (!s) return { issues: [fail('sweep22_corrupt', 'Caption chunk input corrupt — withheld.')] };
  const chunks = Array.isArray(s.chunks) ? s.chunks.filter(isRec) : [];
  if (chunks.some((c) => num(c.chars) && c.chars > 20)) issues.push(warn('caption_chunk_too_long',
    'Caption chunk over 20 characters — split (n=1 spec, layered on reading-rate guards).'));
  if (chunks.some((c) => num(c.durationSec) && c.durationSec < 1.2)) issues.push(warn('caption_chunk_too_brief',
    'Caption chunk under 1.2s floor (n=1 spec).'));
  if (chunks.some((c) => num(c.lines) && c.lines > 1)) issues.push(warn('caption_chunk_multiline',
    'Single-line chunks in this spec (n=1).'));
  return { issues };
}

// YT Hermans + Munoz: cast neutralisation + correction stack
export function correctionStackAudit(input: {
  stages?: string[]; neutralOffset?: number; sourceBitDepth?: number;
  wbCorrectionStrength?: number; lookAppliedBeforeNormalise?: boolean; clippingAfterNormalise?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['stages', 'neutralOffset', 'sourceBitDepth', 'wbCorrectionStrength', 'lookAppliedBeforeNormalise', 'clippingAfterNormalise']);
  if (!s) return { issues: [fail('sweep22_corrupt', 'Correction stack input corrupt — withheld.')] };
  if (s.lookAppliedBeforeNormalise === true) issues.push(fail('grade_filter_before_normalise',
    'Never filter-first on flat footage: normalise (cast/exposure) > look > re-trim > selective (n=1).'));
  if (num(s.neutralOffset) && s.neutralOffset > 0.05) issues.push(warn('grade_cast_not_neutralised',
    'Neutral-centre offset still high — chroma-only cast correction (luminance untouched) before look (threshold hypothesis, n=1).'));
  if (num(s.sourceBitDepth) && s.sourceBitDepth <= 8 && num(s.wbCorrectionStrength) && s.wbCorrectionStrength > 0.8) {
    issues.push(warn('grade_8bit_wb_overcorrection',
      '8-bit phone footage: cap white-balance correction strength to avoid banding/over-correction (n=1, camera-specific numbers).'));
  }
  if (s.clippingAfterNormalise === true) issues.push(warn('grade_clipping_after_normalise',
    'Histogram clipping after normalise stage — re-trim before look (n=1).'));
  return { issues };
}

// YT Premiere Gal: jump-cut masking ladder
export function jumpCutMaskAudit(input: {
  cuts?: Array<{ mask?: string; resolutionHeadroomPct?: number; audioFadeFrames?: number }>;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['cuts']);
  if (!s) return { issues: [fail('sweep22_corrupt', 'Jump-cut input corrupt — withheld.')] };
  const cuts = Array.isArray(s.cuts) ? s.cuts.filter(isRec) : [];
  if (cuts.some((c) => !hasText(c.mask))) issues.push(warn('jump_cut_unmasked',
    'Every silence-removal jump cut gets a mask: punch-in, B-roll cover, or graphic+blur (n=1).'));
  if (cuts.some((c) => String(c.mask ?? '').toLowerCase() === 'punch-in' &&
    num(c.resolutionHeadroomPct) && c.resolutionHeadroomPct < 125)) issues.push(warn('jump_cut_punchin_no_headroom',
    'Punch-in mask needs ~125% resolution headroom or it softens — prefer B-roll/graphic (n=1).'));
  if (cuts.some((c) => !num(c.audioFadeFrames) || c.audioFadeFrames < 2)) issues.push(warn('jump_cut_no_audio_fade',
    'Default 2-frame audio cross-fade on every jump cut (n=1).'));
  return { issues };
}

// YT vidIQ/Hoyos + Kallaway: but/so, dual narrative, jaggedness, end-first
export function storyBeatAudit(input: {
  transitions?: string[]; sentenceWordCounts?: number[]; payoffDefinedFirst?: boolean;
  visualOnlyBeats?: number; segments?: number;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['transitions', 'sentenceWordCounts', 'payoffDefinedFirst', 'visualOnlyBeats', 'segments']);
  if (!s) return { issues: [fail('sweep22_corrupt', 'Story beat input corrupt — withheld.')] };
  const tr = textList(s.transitions).map((t) => t.toLowerCase());
  const andThen = tr.filter((t) => /and[- ]then|^and$/.test(t)).length;
  if (tr.length >= 3 && andThen / tr.length > 0.5) issues.push(warn('story_and_then_chain',
    'And-then chain — connect beats with but/so (conflict to consequence), label every transition (n=1).'));
  const counts = Array.isArray(s.sentenceWordCounts) ? s.sentenceWordCounts.filter(num) : [];
  if (counts.length >= 5) {
    const mean = counts.reduce((a, b) => a + b, 0) / counts.length;
    const sd = Math.sqrt(counts.reduce((a, b) => a + (b - mean) ** 2, 0) / counts.length);
    if (mean > 0 && sd / mean < 0.25) issues.push(warn('story_uniform_sentence_lengths',
      'Uniform sentence lengths read flat — vary deliberately, jagged on the page (threshold hypothesis, n=1).'));
  }
  if (s.payoffDefinedFirst !== true) issues.push(warn('story_payoff_not_first',
    'Define ending/payoff first, build beats backwards; hook foreshadows ending (n=1).'));
  if (num(s.segments) && s.segments >= 3 && (!num(s.visualOnlyBeats) || s.visualOnlyBeats < 1)) {
    issues.push(warn('story_no_visual_only_beat',
      'Add a visual-only second story beat for density inside 60s (n=1).'));
  }
  return { issues };
}

// Readings Szarkowska 2024: cue-end wrap-up
export function cueEndWrapUpAudit(input: {
  cues?: Array<{ text?: string; cps?: number }>; cpsCeiling?: number;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['cues', 'cpsCeiling']);
  if (!s) return { issues: [fail('sweep22_corrupt', 'Cue-end input corrupt — withheld.')] };
  const ceiling = num(s.cpsCeiling) ? s.cpsCeiling : 20;
  const cues = Array.isArray(s.cues) ? s.cues.filter(isRec) : [];
  const risky = cues.some((c) => {
    if (!num(c.cps) || c.cps <= ceiling || !hasText(c.text)) return false;
    const tail = String(c.text).trim().split(/\s+/).slice(-2).join(' ');
    return /\d|not|no|never|n't/.test(tail.toLowerCase()) || /[A-Z][a-z]+/.test(tail);
  });
  if (risky) issues.push(warn('cue_end_key_token_buried',
    'Fast cue buries number/name/negation in final tokens where wrap-up processing is skipped — move key token earlier, split cue, or extend duration (peer-reviewed replication, transfer hypothesis).'));
  return { issues };
}

// Readings Joy & Padakannaya 2023: caption-cut collision
export function captionCutCollisionAudit(input: {
  cueStartsMs?: number[]; cutTimesMs?: number[]; windowMs?: number; hookCaptionExempt?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['cueStartsMs', 'cutTimesMs', 'windowMs', 'hookCaptionExempt']);
  if (!s) return { issues: [fail('sweep22_corrupt', 'Caption-cut input corrupt — withheld.')] };
  const win = num(s.windowMs) ? s.windowMs : 120;
  const starts = Array.isArray(s.cueStartsMs) ? s.cueStartsMs.filter(num) : [];
  const cuts = Array.isArray(s.cutTimesMs) ? s.cutTimesMs.filter(num) : [];
  const collision = starts.some((st, i) =>
    !(i === 0 && s.hookCaptionExempt === true) &&
    cuts.some((ct) => Math.abs(st - ct) > 0 && Math.abs(st - ct) <= win));
  if (collision) issues.push(warn('caption_cut_collision',
    'Caption cue starts within a short window of a hard cut — snap to cut or delay past shot establishment so reading and orienting do not compete (peer-reviewed small-n, window is tunable hypothesis).'));
  return { issues };
}

// Readings Cerf 2009: face-vs-text first frame
export function firstFrameMagnetAudit(input: {
  facePresent?: boolean; textBlocks?: number; textOverlapsFace?: boolean; backgroundReadableText?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['facePresent', 'textBlocks', 'textOverlapsFace', 'backgroundReadableText']);
  if (!s) return { issues: [fail('sweep22_corrupt', 'First-frame input corrupt — withheld.')] };
  if (s.facePresent === true && num(s.textBlocks) && s.textBlocks > 1) issues.push(warn('first_frame_magnet_competition',
    'Face plus multiple text blocks compete as gaze magnets — choose one intended first fixation, demote the other (peer-reviewed stills, transfer hypothesis; fixation is not retention).'));
  if (s.textOverlapsFace === true) issues.push(fail('first_frame_text_on_face',
    'Hook text overlaps face — move text off face or shorten hook (transfer hypothesis).'));
  if (s.backgroundReadableText === true) issues.push(warn('first_frame_background_text',
    'Readable background signage/screens compete with hook line — blur or crop (transfer hypothesis).'));
  return { issues };
}

// Readings Chen 2024 + Ooms 2019: chosen similarity
export function chosenSimilarityAudit(input: {
  protagonistSituation?: string; viewerSituationMatch?: string; firstPerson?: boolean;
  genericAgeGenderOnly?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['protagonistSituation', 'viewerSituationMatch', 'firstPerson', 'genericAgeGenderOnly']);
  if (!s) return { issues: [fail('sweep22_corrupt', 'Similarity input corrupt — withheld.')] };
  if (!hasText(s.protagonistSituation) || !hasText(s.viewerSituationMatch)) issues.push(warn('similarity_no_situational_anchor',
    'Name protagonist situation and viewer situation match (job/city/constraint) in first ~3s; never fabricate testimonial identity (meta-analysis small effects, transfer hypothesis).'));
  if (s.genericAgeGenderOnly === true) issues.push(warn('similarity_age_gender_only',
    'Age/gender casting alone is unreliable — chosen situational similarity is stronger (transfer hypothesis).'));
  if (s.firstPerson !== true) issues.push(warn('similarity_not_first_person',
    'First-person voice intensifies identification in the evidence (transfer hypothesis).'));
  return { issues };
}

// Readings Bruine de Bruin 2005 + Li & Epley 2009: hero-last ordering
export function heroLastOrderingAudit(input: {
  itemCount?: number; heroIndex?: number; heroTeasedFirst?: boolean; honestRanking?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['itemCount', 'heroIndex', 'heroTeasedFirst', 'honestRanking']);
  if (!s) return { issues: [fail('sweep22_corrupt', 'Ordering input corrupt — withheld.')] };
  if (num(s.itemCount) && num(s.heroIndex) && s.itemCount >= 5) {
    const third = s.itemCount / 3;
    if (s.heroIndex >= third && s.heroIndex < s.itemCount - third) issues.push(warn('hero_in_middle_third',
      'Hero item sits in middle third of 5+ list — tease first, strongest desirable last, weakest middle (sequential-judgement evidence, transfer hypothesis).'));
  }
  if (s.honestRanking === false) issues.push(fail('ordering_dishonest_rank',
    'Never mislabel ranks to exploit ordering effects — order presentation of genuinely ranked items only.'));
  return { issues };
}

// Readings Smith & Abrams 2018 + Cosman & Vecera 2010: motion-onset fragility
export function motionOnsetAudit(input: {
  interrupts?: Array<{ motionOnsetMs?: number; newElementMs?: number; highLoadMoment?: boolean }>;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['interrupts']);
  if (!s) return { issues: [fail('sweep22_corrupt', 'Motion-onset input corrupt — withheld.')] };
  const list = Array.isArray(s.interrupts) ? s.interrupts.filter(isRec) : [];
  if (list.some((i) => num(i.motionOnsetMs) && num(i.newElementMs) &&
    Math.abs(i.motionOnsetMs - i.newElementMs) <= 100)) issues.push(warn('motion_onset_new_object_pairing',
    'Motion onset paired with new element appearance kills capture — move an existing element, stagger pop-ins (peer-reviewed lab, stagger interval hypothesis).'));
  if (list.some((i) => i.highLoadMoment === true)) issues.push(warn('motion_onset_high_load',
    'Interrupt during high perceptual load (dense caption+chart+B-roll) may not capture — simplify frame first, then move (transfer hypothesis).'));
  return { issues };
}

export function sweep20261222PromptBlock(input: {
  niche?: string; goal?: string; buyerDetail?: string; userOverrideMode?: string;
}): string {
  const issues: SweepIssue[] = [];
  const s = snap(input ?? {}, ['niche', 'goal', 'buyerDetail', 'userOverrideMode']) ?? {};
  const niche = cleanText(s.niche, 120, 'Niche', issues).toLowerCase();
  const goal = cleanText(s.goal, 300, 'Goal', issues).toLowerCase();
  const buyerDetail = cleanText(s.buyerDetail, 1200, 'Buyer detail', issues);
  const hay = `${niche} ${goal}`;
  const rules: string[] = [
    'Captions: chunks max ~20 chars, min ~1.2s, single line, scale-pop entrance (n=1); max 1 emphasis word per chunk in display font/accent, plain sans carries line (n=1); never bury the only new information (number/name/negation/payoff) in final two words of a fast cue (peer-reviewed replication, transfer hypothesis); snap caption starts to cuts or delay past establishment, do not start cues just beside hard cuts (transfer hypothesis).',
    'First frame: choose one gaze magnet, face or hook text; no text on face, demote background readable signage (peer-reviewed stills, transfer hypothesis).',
    'Story beats connect but/so not and-then; sentence lengths deliberately varied/jagged; payoff defined first, beats built backwards, hook foreshadows ending; add visual-only beat for density (n=1).',
    'Ranking/list: tease hero first, strongest desirable item last, weakest middle; never mislabel honest ranks (sequential-judgement evidence, transfer hypothesis).',
    'Pattern interrupts: existing element starts moving, stagger from new-element pop-ins, avoid high-load dense moments (peer-reviewed lab, transfer hypothesis).',
    'Colour: normalise cast/exposure before look, chroma-only cast correction, cap WB strength on 8-bit phone footage, clipping check after normalise (n=1).',
    'Jump cuts from silence removal get a mask (punch-in only with ~125% headroom, else B-roll/graphic-blur) plus 2-frame audio fade (n=1).',
  ];
  if (/fitness|gym|run|workout|health|rehab|yoga/.test(hay)) {
    rules.push('Fitness: continuous top-to-toe correction on moving subject max 4 cues, staged faults disclosed, intensity-proof close (n=1); condition-led title, max 3 movements with sets x reps dose overlay, scope/limits line baked in, never invent doses or cures (n=1).');
  }
  if (/food|recipe|cook|restaurant|cafe|bakery/.test(hay)) {
    rules.push('Food/process: layer-accumulation setup > layers with visible state change > scrape/slice reveal; or single-ingredient state chain raw to finished sequenced by material state, no unrelated B-roll between stations (n=1).');
  }
  if (/education|teach|tutor|math|exam|study|school|coaching/.test(hay)) {
    rules.push('Education: diagnose the mistaken internal rule and verify it generates the wrong answer, sample-collection diagnostic, no careless framing (n=1); dense save sheet 4-6 wrong/right pairs above legibility floor with save-for banner (n=1).');
  }
  if (/salon|clinic|local|shop|business|service|store|tailor/.test(hay)) {
    rules.push('Local service: owner face premise > storefront > today real jobs > unscripted client proof > landmark directions + positioning; no staged jobs passed as real (n=1).');
  }
  if (/story|testimonial|journey|transformation/.test(hay)) {
    rules.push('Identification: first ~3s chosen situational similarity (job/city/constraint) plus first-person voice; never fabricate testimonial identity (meta-analysis small effects, transfer hypothesis).');
  }
  if (buyerDetail) rules.push(`Buyer-supplied detail (only figures allowed): ${buyerDetail}`);
  else rules.push('No buyer figures supplied — keep figure-free or ask; never invent amounts, prices, doses, specs, offers or results.');
  for (const i of issues) rules.push(i.message);
  return [
    `Technique sweep 22 Dec 2026 (${SWEEP_20261222_EVIDENCE}):`,
    ...rules.map((r) => `- ${r}`),
    '- Human approval gate unchanged; nothing auto-publishes; licence unknown stays unknown.',
  ].join('\n');
}
