/**
 * Technique sweep 2026-12-19 integration (TECHNIQUE_BACKLOG.md;
 * high-priority subset built here). Advisory audits + prompt
 * rules only: providerCalls 0, publishes false, human approval
 * gate unchanged, nothing clears a licence or weakens an
 * existing gate. Every technique is n=1 (one creator, one
 * vendor/secondary synthesis, or description-level YouTube)
 * except the dual-frame share study (peer-reviewed multi-study;
 * transfer to short-form is a hypothesis); thresholds are
 * working hypotheses, not validated constants. Figures only
 * from caller/buyerDetail — never invented here. Screened
 * caller text is withheld generically, never echoed.
 */
import { techniqueTextWithheld } from './techniqueIntegration20261215';

export interface SweepIssue { code: string; severity: 'fail' | 'warn'; message: string }
const fail = (code: string, message: string): SweepIssue => ({ code, severity: 'fail', message });
const warn = (code: string, message: string): SweepIssue => ({ code, severity: 'warn', message });
export const SWEEP_20261219_EVIDENCE =
  'n=1 per technique (19 Dec 2026 sweep: Instagram character/contrast/table/demo/breadcrumb/settings, YouTube comedy/payoff/chart/evidence/comments, readings comment-taxonomy/share/send/localisation/dubbing) except dual-frame share (peer-reviewed multi-study, transfer is a hypothesis); thresholds are working hypotheses, not validated constants; vendor/creator numbers are hypotheses';
export const SWEEP_20261219_ADVISORY = Object.freeze({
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
    issues.push(fail('sweep19_text_withheld',
      `${label} withheld — sensitive/guarantee/injection or corrupt text is never echoed or used to steer; rewrite it. Human approval gate unchanged.`));
    return '';
  }
  return v;
}
const hasText = (v: unknown): v is string =>
  typeof v === 'string' && v.trim().length > 0 && !techniqueTextWithheld(v);

// --- IG: multi-character registry + ID cards (@shaygabaud) ---
export function characterRegistryAudit(input: {
  characters?: Array<{
    name?: string; archetype?: string; silhouette?: string; palette?: string;
    idCardOnFirstAppearance?: boolean; idCardRepeatedLater?: boolean;
  }>;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['characters']);
  if (!s || !Array.isArray(s.characters)) return { issues: [fail('sweep19_corrupt', 'Character-registry input corrupt — withheld.')] };
  if (s.characters.length < 3) return { issues };
  const silhouettes = new Map<string, number>();
  const palettes = new Map<string, number>();
  s.characters.forEach((c, i) => {
    if (!isRec(c)) return;
    if (!hasText(c.name) || !hasText(c.archetype) || !hasText(c.silhouette)) {
      issues.push(warn('character_registry_incomplete',
        `Character ${i + 1} lacks name, archetype or signature silhouette — with 3+ characters each needs all three in the registry or viewers cannot tell them apart sound-off (n=1).`));
    }
    if (c.idCardOnFirstAppearance !== true) {
      issues.push(warn('character_no_id_card_first_appearance',
        `Character ${i + 1} has no ID card on first appearance — introduce name/archetype once, at first sight (n=1).`));
    }
    if (c.idCardRepeatedLater === true) {
      issues.push(warn('character_id_card_repeated',
        `Character ${i + 1} ID card repeats after first appearance — ID cards are first-appearance only; later beats rely on silhouette/palette (n=1).`));
    }
    if (hasText(c.silhouette)) {
      const k = c.silhouette.trim().toLowerCase();
      silhouettes.set(k, (silhouettes.get(k) ?? 0) + 1);
    }
    if (hasText(c.palette)) {
      const k = c.palette.trim().toLowerCase();
      palettes.set(k, (palettes.get(k) ?? 0) + 1);
    }
  });
  if ([...silhouettes.values()].some((n) => n > 1)) {
    issues.push(warn('character_shared_silhouette',
      'Two or more characters share a signature silhouette — differentiate shape language so each reads instantly (n=1).'));
  }
  if ([...palettes.values()].some((n) => n > 1)) {
    issues.push(warn('character_shared_palette',
      'Two or more characters share a colour palette — give each a distinct palette so cuts stay legible (n=1).'));
  }
  return { issues };
}

// --- IG: inverted-contrast two-condition structure (@iabhishekrawat) ---
export function invertedContrastAudit(input: {
  conditionALabel?: string; conditionBLabel?: string;
  outcomeA?: string; outcomeB?: string; outcomesInverted?: boolean;
  halfADurationSec?: number; halfBDurationSec?: number;
  climaxShownOnScreen?: boolean; climaxImpliedOffscreen?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['conditionALabel', 'conditionBLabel', 'outcomeA', 'outcomeB',
    'outcomesInverted', 'halfADurationSec', 'halfBDurationSec',
    'climaxShownOnScreen', 'climaxImpliedOffscreen']);
  if (!s) return { issues: [fail('sweep19_corrupt', 'Inverted-contrast input corrupt — withheld.')] };
  const a = cleanText(s.conditionALabel, 200, 'Condition A label', issues);
  const b = cleanText(s.conditionBLabel, 200, 'Condition B label', issues);
  if (!a.trim() || !b.trim()) {
    issues.push(warn('contrast_condition_labels_missing',
      'Inverted contrast needs both condition labels on screen so the flip is readable sound-off (n=1).'));
  }
  const outA = cleanText(s.outcomeA, 200, 'Outcome A', issues);
  const outB = cleanText(s.outcomeB, 200, 'Outcome B', issues);
  const inverted = s.outcomesInverted === true
    || (outA.trim() && outB.trim() && outA.trim().toLowerCase() !== outB.trim().toLowerCase());
  if (!inverted) {
    issues.push(warn('contrast_outcomes_not_inverted',
      'Outcomes are not inverted between the two conditions — same result twice is no contrast; flip who wins/loses (n=1).'));
  }
  if (num(s.halfADurationSec) && s.halfADurationSec > 0 && num(s.halfBDurationSec)
    && s.halfBDurationSec > 0.6 * s.halfADurationSec) {
    issues.push(warn('contrast_half_b_too_long',
      'Second half runs over ~60% of the first — the inverted half should land faster than the setup half (n=1 hypothesis).'));
  }
  if (s.climaxShownOnScreen === true || s.climaxImpliedOffscreen !== true) {
    issues.push(warn('contrast_climax_not_offscreen',
      'Keep the climax implied offscreen — cut before the payoff moment and let the viewer complete it (n=1).'));
  }
  return { issues };
}

// --- IG: pointer-synced allocation table (@sivamarella_) ---
export function pointerTableAudit(input: {
  beats?: Array<{ spokenRow?: string; pointerRow?: string }>;
  rows?: Array<{ label?: string; percent?: number; isPriority?: boolean; hasCheckmark?: boolean }>;
  source?: string;
}): { issues: SweepIssue[]; rowTotal: number | null } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['beats', 'rows', 'source']);
  if (!s) return { issues: [fail('sweep19_corrupt', 'Pointer-table input corrupt — withheld.')], rowTotal: null };
  if (Array.isArray(s.beats)) s.beats.forEach((beat, i) => {
    if (!isRec(beat)) return;
    const spoken = cleanText(beat.spokenRow, 200, `Beat ${i + 1} spoken row`, issues);
    const pointer = cleanText(beat.pointerRow, 200, `Beat ${i + 1} pointer row`, issues);
    if (!spoken.trim() || spoken.trim().toLowerCase() !== pointer.trim().toLowerCase()) {
      issues.push(warn('pointer_row_mismatch',
        `Beat ${i + 1}: pointer is not on the row being spoken — sync pointer row to spoken row every beat (n=1).`));
    }
  });
  let rowTotal: number | null = null;
  if (Array.isArray(s.rows)) {
    const percents = s.rows.filter(isRec).map((r) => r.percent).filter(num);
    if (percents.length) {
      rowTotal = percents.reduce((a, b) => a + b, 0);
      if (Math.abs(rowTotal - 100) > 0.5) {
        issues.push(fail('pointer_table_rows_not_100',
          'Allocation rows do not sum to 100 — fix the caller-supplied figures before export; a 105-type total destroys trust in the table (n=1).'));
      }
    }
    s.rows.forEach((row, i) => {
      if (!isRec(row)) return;
      cleanText(row.label, 200, `Row ${i + 1} label`, issues);
      if (row.isPriority === true && row.hasCheckmark !== true) {
        issues.push(warn('pointer_priority_row_no_checkmark',
          `Priority row ${i + 1} has no checkmark — mark the priority row so the eye lands there first (n=1).`));
      }
    });
  }
  if (!hasText(s.source)) {
    issues.push(warn('pointer_table_no_source',
      'Allocation table has no source recorded — figures only from caller/buyerDetail, with the source named on screen or in the caption (n=1).'));
  }
  return { issues, rowTotal };
}

// --- IG: face-screen-face app demo (@authenticallycaitlin) ---
export function faceScreenFaceDemoAudit(input: {
  runtimeSec?: number; faceIntroSec?: number;
  screenSteps?: string[]; faceOutro?: boolean;
  stressOrProofMoment?: boolean; paywallPresent?: boolean; paywallDisclosed?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['runtimeSec', 'faceIntroSec', 'screenSteps', 'faceOutro',
    'stressOrProofMoment', 'paywallPresent', 'paywallDisclosed']);
  if (!s) return { issues: [fail('sweep19_corrupt', 'Face-screen-face input corrupt — withheld.')] };
  if (num(s.runtimeSec) && s.runtimeSec > 0 && num(s.faceIntroSec)
    && s.faceIntroSec > 0.15 * s.runtimeSec) {
    issues.push(warn('demo_face_intro_too_long',
      'Face intro runs over ~15% of runtime — get to the screen fast; the demo is the proof (n=1 hypothesis).'));
  }
  const steps = Array.isArray(s.screenSteps)
    ? s.screenSteps.filter((v) => hasText(v)) : [];
  if (!steps.length) {
    issues.push(fail('demo_no_screen_steps',
      'App demo has no screen steps — face-screen-face needs the actual screen walkthrough between the face beats (n=1).'));
  }
  if (s.faceOutro !== true) {
    issues.push(warn('demo_no_face_outro',
      'Close face-to-camera after the screen steps — the outro verdict is what converts (n=1).'));
  }
  if (s.stressOrProofMoment !== true) {
    issues.push(warn('demo_no_stress_proof_moment',
      'No stress/proof moment — show the app under a real, hard case, not only the happy path (n=1).'));
  }
  if (s.paywallPresent === true && s.paywallDisclosed !== true) {
    issues.push(fail('demo_paywall_hidden',
      'Paywall present but not disclosed — never hide a paywall in a demo; state what is free vs paid (n=1).'));
  }
  return { issues };
}

// --- IG: breadcrumb trail + same-frame split proof (@romina) ---
export function breadcrumbSplitProofAudit(input: {
  breadcrumbNodes?: Array<{ label?: string; shownOnScreen?: boolean }>;
  inputOutputProof?: string; // 'same_frame_split' | 'cutaway' | 'none'
  mappingsListedBeforeDemo?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['breadcrumbNodes', 'inputOutputProof', 'mappingsListedBeforeDemo']);
  if (!s) return { issues: [fail('sweep19_corrupt', 'Breadcrumb input corrupt — withheld.')] };
  if (Array.isArray(s.breadcrumbNodes)) s.breadcrumbNodes.forEach((node, i) => {
    if (!isRec(node)) return;
    cleanText(node.label, 200, `Breadcrumb node ${i + 1}`, issues);
    if (node.shownOnScreen !== true) {
      issues.push(warn('breadcrumb_node_not_shown',
        `Breadcrumb node ${i + 1} is never shown on screen — every node in the trail must appear so viewers can retrace the path (n=1).`));
    }
  });
  const proof = String(s.inputOutputProof ?? 'none').toLowerCase();
  if (proof === 'cutaway') {
    issues.push(fail('breadcrumb_cutaway_proof',
      'Input-to-output proof is a cutaway (action, then result) — use same-frame split proof so cause and effect are visible together (n=1).'));
  } else if (proof !== 'same_frame_split') {
    issues.push(warn('breadcrumb_no_split_proof',
      'No same-frame split proof planned — show input and output in one frame, not sequential cutaways (n=1).'));
  }
  if (s.mappingsListedBeforeDemo !== true) {
    issues.push(warn('breadcrumb_mappings_not_listed_first',
      'List the input-output mappings before the demo starts so viewers know what to watch for (n=1).'));
  }
  return { issues };
}

// --- IG: settings-claim scope + capability overclaim (@tacnicalgayanyadav) ---
export function settingScopeAudit(input: {
  claim?: string; deviceScope?: string; osScope?: string; versionScope?: string;
  oemDependent?: boolean; oemDisclaimer?: boolean;
  capabilityEvidence?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['claim', 'deviceScope', 'osScope', 'versionScope',
    'oemDependent', 'oemDisclaimer', 'capabilityEvidence']);
  if (!s) return { issues: [fail('sweep19_corrupt', 'Setting-scope input corrupt — withheld.')] };
  const claim = cleanText(s.claim, 400, 'Settings claim', issues);
  if (!hasText(s.deviceScope) || !hasText(s.osScope) || !hasText(s.versionScope)) {
    issues.push(warn('setting_scope_incomplete',
      'Settings claim lacks device/OS/version scope — state exactly where the setting exists or viewers on other builds cannot follow (n=1).'));
  }
  if (s.oemDependent === true && s.oemDisclaimer !== true) {
    issues.push(warn('setting_no_oem_disclaimer',
      'OEM-dependent setting with no OEM disclaimer — say plainly it may not exist on other brands/skins (n=1).'));
  }
  if (/\b(track|locate|identify|spy|hack|read (anyone|their)|see who|exact location|live location)\b/i.test(claim)
    && s.capabilityEvidence !== true) {
    issues.push(fail('setting_capability_overclaim',
      'Location/identity capability claimed without evidence — capability overclaims are flagged and must not ship; show proof or soften to what the setting actually does (n=1).'));
  }
  return { issues };
}

// --- YT: Game of the Scene (Comedy Data Science, description-level) ---
export function gameOfSceneAudit(input: {
  baseReality?: string; unusualVariable?: string;
  heightenBeats?: string[]; secondUnrelatedPremise?: boolean;
  callbackPresent?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['baseReality', 'unusualVariable', 'heightenBeats',
    'secondUnrelatedPremise', 'callbackPresent']);
  if (!s) return { issues: [fail('sweep19_corrupt', 'Game-of-scene input corrupt — withheld.')] };
  if (!hasText(s.baseReality) || !hasText(s.unusualVariable)) {
    issues.push(warn('game_scene_setup_incomplete',
      'State the base reality and the one unusual variable — the game is normal world plus a single weird rule (description-level n=1).'));
  }
  const beats = Array.isArray(s.heightenBeats)
    ? s.heightenBeats.filter((v) => hasText(v)) : [];
  if (beats.length < 3) {
    issues.push(warn('game_scene_heighten_beats_low',
      `Only ${beats.length}/3 heighten beats — heighten the same game at least three times, each bigger (description-level n=1).`));
  }
  if (s.secondUnrelatedPremise === true) {
    issues.push(fail('game_scene_second_premise',
      'Second unrelated premise introduced — one game per scene; a new premise resets the laugh instead of heightening it (description-level n=1).'));
  }
  if (s.callbackPresent !== true) {
    issues.push(warn('game_scene_no_callback',
      'No callback planned — close by calling back the first heighten beat (description-level n=1).'));
  }
  return { issues };
}

// --- YT: payoff positioning (Screenwriting Success) ---
export function payoffPositioningAudit(input: {
  runtimeSec?: number; strongestPayoffAtSec?: number;
  explanatoryLineAfterFinalPunchline?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['runtimeSec', 'strongestPayoffAtSec',
    'explanatoryLineAfterFinalPunchline']);
  if (!s) return { issues: [fail('sweep19_corrupt', 'Payoff-positioning input corrupt — withheld.')] };
  if (num(s.runtimeSec) && s.runtimeSec > 0 && num(s.strongestPayoffAtSec)
    && s.strongestPayoffAtSec < 0.8 * s.runtimeSec) {
    issues.push(warn('payoff_strongest_too_early',
      'Strongest payoff lands before ~80% of duration — hold the biggest payoff for the final stretch or the tail deflates (n=1 hypothesis).'));
  }
  if (s.explanatoryLineAfterFinalPunchline === true) {
    issues.push(warn('payoff_explained_after_punchline',
      'Explanatory line after the final punchline — end on the punchline; explaining it kills it (n=1).'));
  }
  return { issues };
}

// --- YT: expected-vs-actual gap chart (tars AGENCY) ---
export function gapChartAudit(input: {
  expectedSource?: string; actualSource?: string;
  source?: string; dateLabel?: string; unit?: string;
  gapAnnotationSynced?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['expectedSource', 'actualSource', 'source', 'dateLabel',
    'unit', 'gapAnnotationSynced']);
  if (!s) return { issues: [fail('sweep19_corrupt', 'Gap-chart input corrupt — withheld.')] };
  const caller = (v: unknown) => ['caller', 'buyer', 'user', 'buyerdetail']
    .includes(String(v ?? '').toLowerCase().replace(/[^a-z]/g, ''));
  if (!caller(s.expectedSource) || !caller(s.actualSource)) {
    issues.push(fail('gap_chart_invented_series',
      'Expected and actual series must both be caller-sourced — an invented series is flagged and must not ship; figures only from caller/buyerDetail (n=1).'));
  }
  if (!hasText(s.source) || !hasText(s.dateLabel) || !hasText(s.unit)) {
    issues.push(warn('gap_chart_labels_missing',
      'Gap chart needs source, date and unit on the chart itself (n=1).'));
  }
  if (s.gapAnnotationSynced !== true) {
    issues.push(warn('gap_chart_annotation_unsynced',
      'Sync the gap annotation to the spoken beat that names the gap (n=1).'));
  }
  return { issues };
}

// --- YT: evidence in frame (Matt Loui) ---
export function evidenceInFrameAudit(input: {
  claims?: Array<{
    text?: string; isNumericOrKey?: boolean;
    evidenceShot?: boolean; citationCard?: boolean; sourceRecorded?: boolean;
  }>;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['claims']);
  if (!s || !Array.isArray(s.claims)) return { issues: [fail('sweep19_corrupt', 'Evidence-in-frame input corrupt — withheld.')] };
  s.claims.forEach((claim, i) => {
    if (!isRec(claim)) return;
    const text = cleanText(claim.text, 300, `Claim ${i + 1}`, issues);
    const key = claim.isNumericOrKey === true || /\d/.test(text);
    if (key && claim.evidenceShot !== true && claim.citationCard !== true) {
      issues.push(warn('claim_no_evidence_in_frame',
        `Numeric/key claim ${i + 1} has no evidence shot or citation card in frame — show the proof while the claim is spoken (n=1).`));
    }
    if (key && claim.sourceRecorded !== true) {
      issues.push(warn('claim_source_not_recorded',
        `Numeric/key claim ${i + 1} source not recorded — record it; figures only from caller/buyerDetail (n=1).`));
    }
  });
  return { issues };
}

// --- YT + readings: comment mining (Mike Yanda; CaptionGrab taxonomy) ---
export function commentMiningAudit(input: {
  briefs?: Array<{
    tag?: string; // Q | OBJ | P2 | STEAL | ...
    repetitions?: number; distinctCommenters?: number; likeWeight?: number;
    competitorSourced?: boolean; answerOwnWay?: boolean;
    commenterCredited?: boolean; replyDraft?: boolean;
    humanApprovalForReply?: boolean; promoted?: boolean;
  }>;
}): { issues: SweepIssue[]; promotedCount: number } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['briefs']);
  if (!s || !Array.isArray(s.briefs)) return { issues: [fail('sweep19_corrupt', 'Comment-mining input corrupt — withheld.')], promotedCount: 0 };
  let promotedCount = 0;
  s.briefs.forEach((brief, i) => {
    if (!isRec(brief)) return;
    const tag = String(brief.tag ?? '').trim().toUpperCase();
    if (!tag) {
      issues.push(warn('comment_brief_untagged',
        `Comment brief ${i + 1} has no taxonomy tag (Q/OBJ/P2/STEAL etc.) — tag every mined brief so the queue is sortable (n=1).`));
    }
    const distinct = num(brief.distinctCommenters) ? brief.distinctCommenters
      : (num(brief.repetitions) ? brief.repetitions : 0);
    const promotable = distinct >= 3 || (num(brief.likeWeight) && brief.likeWeight >= 100);
    if (promotable) promotedCount += 1;
    if (brief.promoted === true && !promotable) {
      issues.push(warn('comment_brief_promoted_weak_signal',
        `Comment brief ${i + 1} promoted on a weak signal — promotion needs repetition from 3+ distinct commenters or high like-weight (n=1 hypothesis).`));
    }
    if (brief.competitorSourced === true && brief.answerOwnWay !== true) {
      issues.push(fail('comment_competitor_copy',
        `Comment brief ${i + 1} is competitor-sourced with no answer-own-way flag — answer it your own way, never lift the competitor's take (n=1).`));
    }
    if (brief.replyDraft === true && brief.commenterCredited !== true) {
      issues.push(warn('comment_reply_no_credit',
        `Reply draft ${i + 1} does not credit the commenter — credit the asker on screen/in caption (n=1).`));
    }
    if (brief.replyDraft === true && brief.humanApprovalForReply !== true) {
      issues.push(fail('comment_reply_no_human_approval',
        `Reply draft ${i + 1} has no human approval — comment replies never auto-send; human approval gate unchanged (n=1).`));
    }
  });
  return { issues, promotedCount };
}

// --- Readings: dual-frame share (Cosme et al, peer-reviewed) ---
export function dualFrameShareAudit(input: {
  selfRelevance?: string; socialRelevance?: string;
  goal?: string; goalWeightingNote?: string;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['selfRelevance', 'socialRelevance', 'goal', 'goalWeightingNote']);
  if (!s) return { issues: [fail('sweep19_corrupt', 'Dual-frame input corrupt — withheld.')] };
  const self = cleanText(s.selfRelevance, 300, 'Self-relevance slot', issues);
  const social = cleanText(s.socialRelevance, 300, 'Social-relevance slot', issues);
  if (!self.trim() || !social.trim()) {
    issues.push(warn('dual_frame_slot_empty',
      'Fill both frames: self-relevance (what it says about me) and social-relevance (what it does for who I send it to) — one frame alone shares weaker (peer-reviewed multi-study; transfer to short-form is a hypothesis).'));
  }
  if (!hasText(s.goalWeightingNote)) {
    issues.push(warn('dual_frame_no_goal_weighting',
      'Note which frame the goal weights heavier (identity goals lean self, utility goals lean social) before writing the share line (peer-reviewed multi-study; transfer hypothesis).'));
  }
  return { issues };
}

// --- Readings: design for the send (Viral Patterns) ---
export function designForSendAudit(input: {
  recipientArchetype?: string; accompanyingMessage?: string;
  cta?: string; goal?: string;
  payoffCaptionDependent?: boolean; contextFree?: boolean; soundOffLegible?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['recipientArchetype', 'accompanyingMessage', 'cta', 'goal',
    'payoffCaptionDependent', 'contextFree', 'soundOffLegible']);
  if (!s) return { issues: [fail('sweep19_corrupt', 'Design-for-send input corrupt — withheld.')] };
  if (!hasText(s.recipientArchetype) || !hasText(s.accompanyingMessage)) {
    issues.push(warn('send_no_recipient_or_message',
      'Name the recipient archetype and the message that travels with the send — a share with no imagined recipient is not designed for the send (n=1).'));
  }
  const cta = cleanText(s.cta, 200, 'CTA', issues);
  if (/^(share|send|tag someone|share this|send this)[!. ]*$/i.test(cta.trim())) {
    issues.push(warn('send_generic_share_cta',
      'Generic share CTA — name who it is for and why they need it, not just "share this" (n=1).'));
  }
  const goal = cleanText(s.goal, 200, 'Goal', issues).toLowerCase();
  if (/send|share/.test(goal) && s.payoffCaptionDependent === true) {
    issues.push(fail('send_caption_dependent_payoff',
      'Send-goal payoff depends on the caption — forwarded reels lose captions; the payoff must live in the video itself (n=1).'));
  }
  if (s.contextFree !== true || s.soundOffLegible !== true) {
    issues.push(warn('send_not_context_free_sound_off',
      'Make it context-free and sound-off legible — the recipient gets no thread, no prior video, often no sound (n=1).'));
  }
  return { issues };
}

// --- Readings: localisation router (Aitvar) ---
export function localisationRouterAudit(input: {
  burnedTextCoverage?: number; // 0..1 share of runtime/meaning in burned text
  route?: string; // 'dub' | 'separate_version' | 'captions_only'
  burnedSourceCaptions?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['burnedTextCoverage', 'route', 'burnedSourceCaptions']);
  if (!s) return { issues: [fail('sweep19_corrupt', 'Localisation-router input corrupt — withheld.')] };
  const route = String(s.route ?? '').toLowerCase();
  const coverage = num(s.burnedTextCoverage) ? s.burnedTextCoverage : null;
  if (route === 'dub' && coverage !== null && coverage >= 0.5) {
    issues.push(fail('localisation_dub_over_burned_text',
      'High burned-text coverage routed to dub — block-suggest a separate localised version; dubbing over burned text leaves two languages fighting on screen (n=1 hypothesis threshold).'));
  }
  if (route === 'dub' && s.burnedSourceCaptions === true) {
    issues.push(warn('localisation_burned_captions_with_dub',
      'Burned source-language captions under a dub — re-render captions per language or ship a separate version (n=1).'));
  }
  return { issues };
}

// --- Readings: dub duration fit (Smartcat vendor docs) ---
export function dubDurationFitAudit(input: {
  cues?: Array<{
    sourceDurationSec?: number; dubbedDurationSec?: number;
    speedFit?: number; overlapsNext?: boolean;
    charsPerSecond?: number; cpsLimit?: number;
  }>;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['cues']);
  if (!s || !Array.isArray(s.cues)) return { issues: [fail('sweep19_corrupt', 'Dub-fit input corrupt — withheld.')] };
  s.cues.forEach((cue, i) => {
    if (!isRec(cue)) return;
    const fit = num(cue.speedFit) ? cue.speedFit
      : (num(cue.sourceDurationSec) && cue.sourceDurationSec > 0
        && num(cue.dubbedDurationSec)
        ? cue.dubbedDurationSec / cue.sourceDurationSec : null);
    if (fit !== null && (fit < 0.85 || fit > 1.15)) {
      issues.push(warn('dub_speed_fit_out_of_band',
        `Cue ${i + 1} speed fit outside 0.85-1.15 — re-time or shorten the line; vendor-documented outer bound is 0.7-1.2, beyond that speech sounds wrong (vendor docs, n=1).`));
    }
    if (cue.overlapsNext === true) {
      issues.push(warn('dub_cue_overlap',
        `Cue ${i + 1} overlaps the next cue — trim or shift so dubbed lines never collide (vendor docs, n=1).`));
    }
    const limit = num(cue.cpsLimit) ? cue.cpsLimit : 20;
    if (num(cue.charsPerSecond) && cue.charsPerSecond > limit) {
      issues.push(warn('dub_cue_over_cps',
        `Cue ${i + 1} over CPS limit — shorten the translated line rather than speeding speech past readability (vendor docs, n=1).`));
    }
  });
  return { issues };
}

// --- Readings: translation fact sheet (Aitvar) ---
export function translationFactSheetAudit(input: {
  factSheet?: Array<{ key?: string; value?: string }>;
  versions?: Array<{ language?: string; values?: Record<string, string> }>;
  niche?: string; fluentCheckPlanned?: boolean;
  autoDub?: boolean; publishMode?: string; // 'manual' | 'auto'
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['factSheet', 'versions', 'niche', 'fluentCheckPlanned',
    'autoDub', 'publishMode']);
  if (!s) return { issues: [fail('sweep19_corrupt', 'Fact-sheet input corrupt — withheld.')] };
  const sheet = new Map<string, string>();
  if (Array.isArray(s.factSheet)) s.factSheet.forEach((row) => {
    if (isRec(row) && hasText(row.key) && typeof row.value === 'string'
      && !techniqueTextWithheld(row.value)) {
      sheet.set(row.key.trim().toLowerCase(), row.value.trim().toLowerCase());
    }
  });
  if (Array.isArray(s.versions)) s.versions.forEach((version) => {
    if (!isRec(version) || !isRec(version.values)) return;
    const lang = hasText(version.language) ? version.language : 'a language version';
    for (const [key, expected] of sheet) {
      const got = version.values[key];
      if (typeof got !== 'string' || got.trim().toLowerCase() !== expected) {
        issues.push(fail('translation_fact_mismatch',
          `Fact-sheet mismatch in ${lang}: a number/name/unit does not match the sheet — fix before export; figures only from caller/buyerDetail (n=1).`));
        break;
      }
    }
  });
  const niche = cleanText(s.niche, 200, 'Niche', issues).toLowerCase();
  if (/finance|health|medical|legal|insurance|tax/.test(niche)
    && s.fluentCheckPlanned !== true) {
    issues.push(warn('translation_high_risk_no_fluent_check',
      'High-risk niche (finance/health/legal) localisation needs a fluent-speaker check before publish (n=1).'));
  }
  if (s.autoDub === true && String(s.publishMode ?? '').toLowerCase() !== 'manual') {
    issues.push(fail('translation_auto_dub_auto_publish',
      'Auto-dubbed versions are manual-publish only — human approval per language version, nothing auto-publishes (n=1).'));
  }
  return { issues };
}

export function sweep20261219PromptBlock(input: {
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
    'Payoff: strongest payoff at or after ~80% of duration; end on the final punchline, no explanatory line after it.',
    'Evidence in frame: every numeric/key claim gets an evidence shot or citation card while spoken, source recorded.',
  ];
  if (/comedy|sketch|skit|character|sitcom|improv/.test(hay)) {
    rules.push('Comedy: base reality plus one unusual variable, heighten the same game 3+ beats, no second unrelated premise, callback to close. 3+ characters: registry with name/archetype/signature silhouette each, ID card on first appearance only, no shared silhouette/palette. Inverted contrast: both condition labels on screen, outcomes inverted, second half at most ~60% of the first, climax implied offscreen.');
  }
  if (/finance|money|invest|budget|allocation|portfolio|chart|data/.test(hay)) {
    rules.push('Finance/data: pointer row equals spoken row every beat, priority row checkmarked, allocation rows sum to 100, source named. Expected-vs-actual gap chart only from caller-sourced series with source/date/unit and gap annotation synced to speech; never invent a series.');
  }
  if (/tech|app|demo|software|settings|phone|gadget|tutorial|how[- ]to/.test(hay)) {
    rules.push('Tech/app demo: face intro at most ~15% of runtime, screen steps, face outro, one stress/proof moment, paywall never hidden. Breadcrumbs: every node shown on screen, mappings listed before the demo, same-frame split input-output proof (no cutaway action-to-result). Settings claims carry device/OS/version scope plus OEM disclaimer when OEM-dependent; no location/identity capability claim without evidence.');
  }
  if (/share|send|forward|viral/.test(goal)) {
    rules.push('Share/send goal: fill both dual frames (self-relevance and social-relevance) and note which the goal weights; design for the send — named recipient archetype, accompanying message, no generic share CTA, payoff never caption-dependent, context-free and sound-off legible.');
  }
  if (/comment|reply|community|q&a|faq/.test(hay)) {
    rules.push('Comments: mine briefs tagged Q/OBJ/P2/STEAL etc.; promote on repetition from 3+ distinct commenters or high like-weight; competitor-sourced briefs answered your own way; credit the commenter; reply drafts need human approval, never auto-send.');
  }
  if (/locali[sz]|dub|translat|multilingual|language version|hindi version|odia version|spanish|regional/.test(hay)) {
    rules.push('Localisation: high burned-text coverage routes to a separate version, not a dub (low text can dub); never dub over burned source captions. Dub fit per cue within 0.85-1.15 speed (vendor outer bound 0.7-1.2), no cue overlaps, over-CPS cues shortened. Fact sheet: numbers/names/units match every language version; auto-dub is manual-publish only.');
  }
  if (/finance|health|medical|legal|insurance|tax/.test(hay)
    && /locali[sz]|dub|translat|multilingual|language/.test(hay)) {
    rules.push('High-risk localisation: fluent-speaker check planned before any finance/health/legal language version publishes.');
  }
  if (buyerDetail) rules.push(`Buyer-supplied detail (only figures allowed): ${buyerDetail}`);
  else rules.push('No buyer figures supplied — keep figure-free or ask; never invent amounts, prices, specs, offers or results.');
  for (const i of issues) rules.push(i.message);
  return [
    `Technique sweep 19 Dec 2026 (${SWEEP_20261219_EVIDENCE}):`,
    ...rules.map((r) => `- ${r}`),
    '- Human approval gate unchanged; nothing auto-publishes; licence unknown stays unknown.',
  ].join('\n');
}
