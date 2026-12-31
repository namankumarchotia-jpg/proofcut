/**
 * Technique sweep 2026-12-31 (TECHNIQUE_BACKLOG.md; 22 high-priority
 * entries, 22 audits). Advisory only: providerCalls 0, publishes
 * false, human approval unchanged, nothing clears a licence or
 * weakens an existing gate. Creator n=1; YouTube Gemini-watched
 * (fileData) + Data API details; readings attributed research,
 * transfer to reels is a hypothesis. Figures only from
 * caller/buyerDetail; never fabricate. Verbatim story lift,
 * unmeasured time claims, unverifiable credentials and missing
 * sponsored disclosure are fails, never warns.
 */
import { techniqueTextWithheld } from './techniqueIntegration20261215';
export interface SweepIssue { code: string; severity: 'fail' | 'warn'; message: string }
const fail = (code: string, message: string): SweepIssue => ({ code, severity: 'fail', message });
const warn = (code: string, message: string): SweepIssue => ({ code, severity: 'warn', message });
export const SWEEP_20261231_EVIDENCE =
  'n=1 per creator technique (31 Dec 2026: Instagram renovation/detailing/skincare/parenting/exam-prep/street-interview; YouTube faceless/CapCut/SFX/reaction/AI-editing Gemini-watched); readings nostalgia/parasocial/tempo/disclosure/fluency/subtitle-gaze attributed research, transfer to reels is a hypothesis; thresholds are working hypotheses; creator/vendor numbers are claims';
export const SWEEP_20261231_ADVISORY = Object.freeze({ advisoryOnly: true, approvalEffect: 'none', providerCalls: 0, publishes: false } as const);
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
function snap(src: unknown, keys: readonly string[]): Record<string, unknown> | null {
  if (!isRec(src)) return null; const out: Record<string, unknown> = {};
  try { for (const k of keys) out[k] = src[k]; } catch { return null; } return out;
}
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
function cleanText(v: unknown, max: number, label: string, issues: SweepIssue[]): string {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string' || v.length > max || techniqueTextWithheld(v)) {
    issues.push(fail('sweep31_text_withheld', `${label} withheld — sensitive/guarantee/injection or corrupt text is never echoed or used to steer; rewrite it. Human approval gate unchanged.`)); return '';
  } return v;
}
const corrupt = (label: string) => ({ issues: [fail('sweep31_corrupt', `${label} input corrupt — withheld.`)] });

// IG @clarapeirce
export function doubterQuoteRoomAnswerAudit(input: { quotedObjectionFirstFrame?: boolean; beforeSpaceCount?: number; afterMatchesEachBeforeSameOrder?: boolean }) {
  const s = snap(input, ['quotedObjectionFirstFrame','beforeSpaceCount','afterMatchesEachBeforeSameOrder']); if (!s) return corrupt('Doubter quote');
  const issues: SweepIssue[] = [];
  if (s.quotedObjectionFirstFrame !== true) issues.push(warn('doubter_no_quote','Renovation reel opens with one quoted objection over the before shots; the reel reads as a rebuttal, not a tour (n=1).'));
  if (!num(s.beforeSpaceCount) || s.beforeSpaceCount < 3) issues.push(warn('doubter_few_befores','At least three before spaces shown before the answers begin (n=1).'));
  if (s.afterMatchesEachBeforeSameOrder !== true) issues.push(warn('before_after_room_pairing','Every before room gets a matched after shot in the same order; unpaired before rooms flagged (n=1).'));
  return { issues };
}
// IG @wd.detailing
export function heirloomRevealAudit(input: { superlativeClaimProvenFirst3s?: boolean; provenanceStoryIntercut?: boolean; revealRecipientNamedInPlan?: boolean; revealToCameraOnly?: boolean }) {
  const s = snap(input, ['superlativeClaimProvenFirst3s','provenanceStoryIntercut','revealRecipientNamedInPlan','revealToCameraOnly']); if (!s) return corrupt('Heirloom reveal');
  const issues: SweepIssue[] = [];
  if (s.superlativeClaimProvenFirst3s !== true) issues.push(warn('superlative_proof_first_3s','Extreme contamination claim is visually proven immediately, inside the first 3 seconds (n=1).'));
  if (s.provenanceStoryIntercut !== true) issues.push(warn('heirloom_no_provenance','Process intercut with the owner/family provenance story, not process alone (n=1).'));
  if (s.revealRecipientNamedInPlan !== true || s.revealToCameraOnly === true) issues.push(warn('heirloom_no_recipient','Reveal recipient with a personal stake named in the plan before shooting; reveal is to that person, not only to camera (n=1).'));
  return { issues };
}
// IG @restore_garage22
export function contaminationToolLadderAudit(input: { opensOnWorstSurface?: boolean; toolEscalationOrder?: boolean; nativeProcessAudioKept?: boolean; musicOverProcess?: boolean }) {
  const s = snap(input, ['opensOnWorstSurface','toolEscalationOrder','nativeProcessAudioKept','musicOverProcess']); if (!s) return corrupt('Contamination ladder');
  const issues: SweepIssue[] = [];
  if (s.opensOnWorstSurface !== true) issues.push(warn('worst_surface_first','Process reel opens on the single worst surface; opening on a mild or already-clean shot flagged (n=1).'));
  if (s.toolEscalationOrder !== true) issues.push(warn('contamination_no_ladder','Clips ordered by contamination severity plus tool escalation, each cut removing a visible layer (n=1).'));
  if (s.nativeProcessAudioKept !== true || s.musicOverProcess === true) issues.push(warn('contamination_music_over_process','Native machine/scrub audio kept, music ducked out of the process section (n=1).'));
  return { issues };
}
// IG @jillian.gottlieb
export function expertEnsembleMatrixAudit(input: { practitionerCount?: number; twoTimeSlots?: boolean; listBesideSpeaker?: boolean; consensusClose?: boolean; credentialsVerified?: boolean }) {
  const s = snap(input, ['practitionerCount','twoTimeSlots','listBesideSpeaker','consensusClose','credentialsVerified']); if (!s) return corrupt('Expert ensemble');
  const issues: SweepIssue[] = [];
  if (!num(s.practitionerCount) || s.practitionerCount < 3 || s.practitionerCount > 5) issues.push(warn('ensemble_count','Ensemble matrix uses 3-5 credentialed practitioners (n=1).'));
  if (s.credentialsVerified !== true) issues.push(fail('ensemble_credentials_unverified','Practitioner credentials verified from supplied material before anyone is presented as an expert; never invent credentials (n=1).'));
  if (s.twoTimeSlots !== true || s.listBesideSpeaker !== true) issues.push(warn('ensemble_no_matrix','Each practitioner gives both time slots (e.g. AM and PM) with their numbered list captioned beside them (n=1).'));
  if (s.consensusClose !== true) issues.push(warn('ensemble_consensus_close','Shared/consensus steps surfaced explicitly at the close so viewers leave with the common core (n=1).'));
  return { issues };
}
// IG @drpriyankareddy — unmeasured time claim is a FAIL
export function timedObjectionDemolitionAudit(input: { objectionAsDialogue?: boolean; eachStepTimedOnCamera?: boolean; subtypeBranching?: boolean; measuredTotalRestatedToObjector?: boolean; unmeasuredTimeClaim?: boolean }) {
  const s = snap(input, ['objectionAsDialogue','eachStepTimedOnCamera','subtypeBranching','measuredTotalRestatedToObjector','unmeasuredTimeClaim']); if (!s) return corrupt('Timed objection');
  const issues: SweepIssue[] = [];
  if (s.unmeasuredTimeClaim === true || s.eachStepTimedOnCamera !== true) issues.push(fail('measured_claim_only','Time-saving claims only when the task is shown being timed step by step on camera; unmeasured claims blocked (n=1).'));
  if (s.objectionAsDialogue !== true) issues.push(warn('timed_no_objection_dialogue','Open on the viewer stated objection as dialogue before demolishing it (n=1).'));
  if (s.subtypeBranching !== true) issues.push(warn('timed_no_branching','Recommendations branched by viewer subtype at each step (n=1).'));
  if (s.measuredTotalRestatedToObjector !== true) issues.push(warn('timed_no_total_restate','Close by restating the measured total back to the objector (n=1).'));
  return { issues };
}
// IG @nhutella_
export function dontDoSameTaskSwapAudit(input: { sameTaskAndLocation?: boolean; onlyRoleChanges?: boolean; adultBenefitPayoff?: boolean }) {
  const s = snap(input, ['sameTaskAndLocation','onlyRoleChanges','adultBenefitPayoff']); if (!s) return corrupt('Do not do swap');
  const issues: SweepIssue[] = [];
  if (s.sameTaskAndLocation !== true || s.onlyRoleChanges !== true) issues.push(warn('same_task_contrast','Do/don-t halves use the identical task and location; only the participant role changes, otherwise the comparison muddies (n=1).'));
  if (s.adultBenefitPayoff !== true) issues.push(warn('swap_no_beneficiary_payoff','Final beat shows the adult/beneficiary payoff (rest, saved time), not only the learner win (n=1).'));
  return { issues };
}
// IG @pari.bishnoii — unverifiable credential is a FAIL
export function credentialScaffoldLadderAudit(input: { credentialVerifiable?: boolean; credentialTiedToSkill?: boolean; supportRemovedInStages?: boolean; pressureAddedOneStageAtATime?: boolean; worryToIgnoreNamed?: boolean }) {
  const s = snap(input, ['credentialVerifiable','credentialTiedToSkill','supportRemovedInStages','pressureAddedOneStageAtATime','worryToIgnoreNamed']); if (!s) return corrupt('Credential scaffold');
  const issues: SweepIssue[] = [];
  if (s.credentialVerifiable !== true) issues.push(fail('credential_unverifiable','Opening result/credential only from buyer-supplied verifiable material; never invent ranks, marks or selections (n=1).'));
  if (s.credentialTiedToSkill !== true) issues.push(warn('credential_untied','Credential tied to the exact skill being taught, stated in the first line (n=1).'));
  if (s.supportRemovedInStages !== true || s.pressureAddedOneStageAtATime !== true) issues.push(warn('scaffold_order','Steps remove support in stages; pressure variables (time, closed book, ranking) added one stage at a time, never full exam conditions in step one (n=1).'));
  if (s.worryToIgnoreNamed !== true) issues.push(warn('scaffold_no_worry_named','Name which worry to ignore at the current stage (n=1).'));
  return { issues };
}
// IG @meetcutesnyc
export function binaryMisclassificationVoxpopAudit(input: { identicalQuestionWording?: boolean; correctionCaptioned?: boolean; trueCaseLast?: boolean; consentRecorded?: boolean }) {
  const s = snap(input, ['identicalQuestionWording','correctionCaptioned','trueCaseLast','consentRecorded']); if (!s) return corrupt('Binary voxpop');
  const issues: SweepIssue[] = [];
  if (s.consentRecorded !== true) issues.push(fail('voxpop_consent_unrecorded','Strangers featured only with recorded consent; consent step required in any street-interview plan (n=1).'));
  if (s.identicalQuestionWording !== true) issues.push(warn('voxpop_wording_drift','Binary question wording identical across cuts for rhythm (n=1).'));
  if (s.correctionCaptioned !== true) issues.push(warn('voxpop_correction_uncaptioned','Each correction captioned as the punchline (n=1).'));
  if (s.trueCaseLast !== true) issues.push(warn('voxpop_yes_last','Genuine yes case reserved for the close; an early confirming case deflates the run (n=1).'));
  return { issues };
}
// YT Cyber Nate (Gemini-watched) — verbatim lift is a FAIL
export function storyFrameFacelessAudit(input: { storyRewrittenOwnWords?: boolean; bedLicenceRecorded?: boolean; differentiationBeat?: boolean; captionSyncToNarration?: boolean }) {
  const s = snap(input, ['storyRewrittenOwnWords','bedLicenceRecorded','differentiationBeat','captionSyncToNarration']); if (!s) return corrupt('Story frame');
  const issues: SweepIssue[] = [];
  if (s.storyRewrittenOwnWords !== true) issues.push(fail('story_frame_verbatim_lift','Sourced story rewritten in the creator own words; no verbatim post lift (n=1, Gemini-watched).'));
  if (s.bedLicenceRecorded !== true) issues.push(fail('story_frame_bed_licence','Gameplay/stock bed source and licence recorded; licence unknown stays unknown (n=1, Gemini-watched).'));
  if (s.differentiationBeat !== true) issues.push(warn('story_frame_bare_reread','Differentiation beat so the reel is not a bare re-read of the post (n=1, Gemini-watched).'));
  if (s.captionSyncToNarration !== true) issues.push(warn('story_frame_caption_sync','Post-frame card top, motion bed bottom, captions synced to narration as the spine (n=1, Gemini-watched).'));
  return { issues };
}
// YT Clumzzy (Gemini-watched)
export function popOvershootCaptionAudit(input: { startScalePct?: number; peakScalePct?: number; settleScalePct?: number; totalFrames?: number }) {
  const s = snap(input, ['startScalePct','peakScalePct','settleScalePct','totalFrames']); if (!s) return corrupt('Pop overshoot');
  const issues: SweepIssue[] = [];
  if (s.startScalePct !== 70 || s.peakScalePct !== 110 || s.settleScalePct !== 100) issues.push(warn('pop_overshoot_values','Caption pop preset is 70% to 110% overshoot settling at 100% (n=1, Gemini-watched).'));
  if (!num(s.totalFrames) || s.totalFrames > 10) issues.push(warn('pop_overshoot_sluggish','Entrance completes in about 7 frames; caption entrances over ~10 frames flagged sluggish for fast niches (n=1, Gemini-watched).'));
  return { issues };
}
// YT Guidie (Gemini-watched)
export function curveByJobAudit(input: { everyElementDeclaresJob?: boolean; enterUsesInCurve?: boolean; exitUsesOutCurve?: boolean; traverseUsesEase?: boolean; motionBlurOnlyFastMoves?: boolean }) {
  const s = snap(input, ['everyElementDeclaresJob','enterUsesInCurve','exitUsesOutCurve','traverseUsesEase','motionBlurOnlyFastMoves']); if (!s) return corrupt('Curve by job');
  const issues: SweepIssue[] = [];
  if (s.everyElementDeclaresJob !== true) issues.push(warn('curve_job_undeclared','Every animated element declares enter, exit or traverse and gets the matching easing family automatically (n=1, Gemini-watched).'));
  if (s.enterUsesInCurve !== true || s.exitUsesOutCurve !== true || s.traverseUsesEase !== true) issues.push(warn('curve_job_mismatch','In curves for entering, Out curves for leaving, Ease slow-fast-slow for traversing (n=1, Gemini-watched).'));
  if (s.motionBlurOnlyFastMoves !== true) issues.push(warn('curve_blur_overuse','Motion-blur pass gated to fast moves only; 2-frame overshoot bounce available as settle (n=1, Gemini-watched).'));
  return { issues };
}
// YT Ben Claremont (Gemini-watched)
export function emphasisByDuplicateAudit(input: { emphasisedWordsPerLine?: number; emphasisTimedToSpokenOnset?: boolean; baseStyleUniform?: boolean }) {
  const s = snap(input, ['emphasisedWordsPerLine','emphasisTimedToSpokenOnset','baseStyleUniform']); if (!s) return corrupt('Emphasis duplicate');
  const issues: SweepIssue[] = [];
  if (!num(s.emphasisedWordsPerLine) || s.emphasisedWordsPerLine > 2) issues.push(warn('emphasis_overuse','At most one or two load-bearing words emphasised per caption line; emphasis stays meaningful (n=1, Gemini-watched).'));
  if (s.emphasisTimedToSpokenOnset !== true) issues.push(warn('emphasis_untimed','Emphasised word rendered as a separate layer timed to its spoken onset (n=1, Gemini-watched).'));
  if (s.baseStyleUniform !== true) issues.push(warn('emphasis_base_drift','Rest of the line keeps the uniform base caption style (n=1, Gemini-watched).'));
  return { issues };
}
// YT Validation (Gemini-watched)
export function eyelineCornerReactionAudit(input: { pipInEyelineCorner?: boolean; audioSyncAligned?: boolean; maskWindowFixedInnerAnimated?: boolean }) {
  const s = snap(input, ['pipInEyelineCorner','audioSyncAligned','maskWindowFixedInnerAnimated']); if (!s) return corrupt('Eyeline reaction');
  const issues: SweepIssue[] = [];
  if (s.pipInEyelineCorner !== true) issues.push(warn('eyeline_corner','Reactor PiP placed in the corner the subject eyeline points toward, auto-placed from gaze direction (n=1, Gemini-watched).'));
  if (s.audioSyncAligned !== true) issues.push(warn('reaction_audio_sync','Camera and screen capture synchronised by audio before layout (n=1, Gemini-watched).'));
  if (s.maskWindowFixedInnerAnimated !== true) issues.push(warn('reaction_mask_zoom','Mask window fixed, inner transform animated, so punch-ins never break split geometry (n=1, Gemini-watched).'));
  return { issues };
}
// YT Jon Law (Gemini-watched)
export function silenceRepeatCutAudit(input: { thresholdFromNoiseFloor?: boolean; handlesPreserved?: boolean; repeatDeletionsProposedNotSilent?: boolean }) {
  const s = snap(input, ['thresholdFromNoiseFloor','handlesPreserved','repeatDeletionsProposedNotSilent']); if (!s) return corrupt('Silence repeat cut');
  const issues: SweepIssue[] = [];
  if (s.thresholdFromNoiseFloor !== true) issues.push(warn('silence_fixed_threshold','Silence-cut threshold derived from the recording noise floor, not a fixed dB value (n=1, Gemini-watched).'));
  if (s.handlesPreserved !== true) issues.push(warn('silence_no_handles','Cut handles preserved so words are not clipped (n=1, Gemini-watched).'));
  if (s.repeatDeletionsProposedNotSilent !== true) issues.push(fail('repeat_deletion_silent','Repeat/false-start line deletions proposed from the transcript for human approval, never silently removed (n=1, Gemini-watched).'));
  return { issues };
}
// YT Gautam Prachi (Gemini-watched)
export function styleGuideWorkflowAudit(input: { promptLibraryByReelType?: boolean; folderContractRead?: boolean; revisionsTargetedNotRegenerated?: boolean }) {
  const s = snap(input, ['promptLibraryByReelType','folderContractRead','revisionsTargetedNotRegenerated']); if (!s) return corrupt('Style guide workflow');
  const issues: SweepIssue[] = [];
  if (s.promptLibraryByReelType !== true) issues.push(warn('style_guide_no_library','Style-guide prompt library keyed by reel type so AI edits are repeatable (n=1, Gemini-watched).'));
  if (s.folderContractRead !== true) issues.push(warn('style_guide_no_folder_contract','Project folder contract (raw, B-roll, screen, references) read automatically at intake (n=1, Gemini-watched).'));
  if (s.revisionsTargetedNotRegenerated !== true) issues.push(warn('style_guide_full_regen','User revision notes compile into targeted re-render instructions instead of full regeneration (n=1, Gemini-watched).'));
  return { issues };
}
// Readings Sejfula
export function nostalgiaCollectiveCallAudit(input: { cohortArtefactPresent?: boolean; archivalProofFrame?: boolean; collectiveCallLine?: boolean; artefactLicenceRecorded?: boolean; soloReminiscenceOnly?: boolean }) {
  const s = snap(input, ['cohortArtefactPresent','archivalProofFrame','collectiveCallLine','artefactLicenceRecorded','soloReminiscenceOnly']); if (!s) return corrupt('Nostalgia collective');
  const issues: SweepIssue[] = [];
  if (s.cohortArtefactPresent !== true || s.collectiveCallLine !== true || s.soloReminiscenceOnly === true) issues.push(warn('nostalgia_collective_call','Nostalgia script pairs a shared cohort artefact with a collective-call line inviting the cohort to confirm or add their version, not solo reminiscence (transfer hypothesis).'));
  if (s.archivalProofFrame !== true) issues.push(warn('nostalgia_no_archival_frame','Archival-style proof frame: dated artefact, price tag or screenshot-style insert (transfer hypothesis).'));
  if (s.artefactLicenceRecorded !== true) issues.push(warn('nostalgia_artefact_licence','Artefact source and licence recorded; licence unknown stays unknown (transfer hypothesis).'));
  return { issues };
}
// Readings Cohen/Oliver direct address
export function addressGoalMatchAudit(input: { goal?: string; directAddressBeats?: boolean; firstPersonLivedNarration?: boolean }) {
  const s = snap(input, ['goal','directAddressBeats','firstPersonLivedNarration']); if (!s) return corrupt('Address goal');
  const issues: SweepIssue[] = [];
  if (s.goal === 'community' && s.directAddressBeats !== true) issues.push(warn('address_no_direct','Community/loyalty goal uses direct-address beats (lens gaze, second person, conversational aside) at hook and payoff (transfer hypothesis).'));
  if (s.goal === 'transformation' && s.firstPersonLivedNarration !== true) issues.push(warn('address_goal_match','Transformation/immersion goal uses first-person lived narration and POV material; direct address alone does not build identification (transfer hypothesis).'));
  if (s.goal !== 'community' && s.goal !== 'transformation') issues.push(warn('address_goal_undeclared','Declare address goal (community vs transformation) before scripting host address (transfer hypothesis).'));
  return { issues };
}
// Readings MDPI host cues
export function hostCueBalanceAudit(input: { relatabilityCueCount?: number; expertiseCueCount?: number; goal?: string }) {
  const s = snap(input, ['relatabilityCueCount','expertiseCueCount','goal']); if (!s) return corrupt('Host cue balance');
  const issues: SweepIssue[] = [];
  if ((s.goal === 'sales' || s.goal === 'advice') && (!num(s.expertiseCueCount) || s.expertiseCueCount < 1)) issues.push(fail('host_cue_no_expertise','Sales/advice reels need at least one expertise cue (shown work, credentials-in-action, process proof); relatability alone does not build trust (transfer hypothesis).'));
  if (s.goal === 'community' && (!num(s.relatabilityCueCount) || s.relatabilityCueCount < 1)) issues.push(warn('host_cue_no_relatability','Community reels need a relatability cue (approachable setting, style consistency, warmth), not proof alone (transfer hypothesis).'));
  if (!num(s.relatabilityCueCount) || !num(s.expertiseCueCount)) issues.push(warn('host_cue_unbudgeted','Score relatability and expertise cues as two separate budgets per host-led reel (transfer hypothesis).'));
  return { issues };
}
// Readings Pan et al. tempo load
export function tempoLoadCompensationAudit(input: { bgmBpm?: number; shotsPer10s?: number; captionCps?: number; bgmHasVocals?: boolean; compensationApplied?: boolean }) {
  const s = snap(input, ['bgmBpm','shotsPer10s','captionCps','bgmHasVocals','compensationApplied']); if (!s) return corrupt('Tempo load');
  const issues: SweepIssue[] = [];
  const highTempo = num(s.bgmBpm) && s.bgmBpm >= 125;
  const highVisual = (num(s.shotsPer10s) && s.shotsPer10s >= 6) || (num(s.captionCps) && s.captionCps >= 20);
  if (highTempo && highVisual && s.compensationApplied !== true) issues.push(warn('tempo_load_compensation','Fast tempo spends processing budget: reduce shot or caption density, or switch to instrumental BGM, instead of maximising every channel (transfer hypothesis).'));
  if (highTempo && s.bgmHasVocals === true && s.compensationApplied !== true) issues.push(warn('tempo_vocal_load','High-BPM vocal BGM plus dense visuals overloads; instrumental bed or lower density (transfer hypothesis).'));
  return { issues };
}
// Readings Liu & Zhao disclosure meta-analysis — missing disclosure is a FAIL
export function disclosureFormatAudit(input: { sponsored?: boolean; platformPaidLabel?: boolean; inVideoDisclosureEarly?: boolean; captionHashtag?: boolean; buriedStatementOnly?: boolean }) {
  const s = snap(input, ['sponsored','platformPaidLabel','inVideoDisclosureEarly','captionHashtag','buriedStatementOnly']); if (!s) return corrupt('Disclosure format');
  const issues: SweepIssue[] = [];
  if (s.sponsored === true && s.inVideoDisclosureEarly !== true) issues.push(fail('disclosure_missing_in_video','Sponsored reel requires early in-video spoken/on-screen disclosure; never buried or absent (meta-analysis, transfer hypothesis).'));
  if (s.sponsored === true && s.buriedStatementOnly === true) issues.push(fail('disclosure_buried_statement','A buried caption statement alone is not disclosure; use platform paid-partnership label plus in-video disclosure plus hashtag (meta-analysis, transfer hypothesis).'));
  if (s.sponsored === true && (s.platformPaidLabel !== true || s.captionHashtag !== true)) issues.push(warn('disclosure_format_incomplete','Default sponsored template: third-party platform label, early in-video disclosure, caption hashtag, explicit length (meta-analysis, transfer hypothesis).'));
  return { issues };
}
// Readings Zhu et al. series structure
export function seriesStructureStabilityAudit(input: { layoutConstantAcrossSeries?: boolean; paletteVariesPerEpisode?: boolean; strongestFrameLast?: boolean }) {
  const s = snap(input, ['layoutConstantAcrossSeries','paletteVariesPerEpisode','strongestFrameLast']); if (!s) return corrupt('Series structure');
  const issues: SweepIssue[] = [];
  if (s.layoutConstantAcrossSeries !== true) issues.push(warn('series_structure_stability','Keep structural layout constant across a series (face position, text block, focal hierarchy); structural variability hurts (transfer hypothesis).'));
  if (s.paletteVariesPerEpisode !== true) issues.push(warn('series_palette_static','Vary colour palette/accent per episode for freshness instead of randomising layout (transfer hypothesis).'));
  if (s.strongestFrameLast !== true) issues.push(warn('series_weak_last_frame','Allocate the strongest frame last as well as first in multi-frame covers/end-cards (transfer hypothesis).'));
  return { issues };
}
// Readings Romero-Ortells subtitle script gaze
export function captionScriptGazeAudit(input: { audienceProfileDeclared?: boolean; faceCarriesHook?: boolean; captionScriptPullsGaze?: boolean; terminologyMustBeRead?: boolean; visualSimplifiedForReading?: boolean }) {
  const s = snap(input, ['audienceProfileDeclared','faceCarriesHook','captionScriptPullsGaze','terminologyMustBeRead','visualSimplifiedForReading']); if (!s) return corrupt('Caption script gaze');
  const issues: SweepIssue[] = [];
  if (s.audienceProfileDeclared !== true) issues.push(warn('caption_script_no_profile','Declare audience caption-script profile; gaze cost differs by script familiarity (transfer hypothesis, small educated sample).'));
  if (s.faceCarriesHook === true && s.captionScriptPullsGaze === true && s.terminologyMustBeRead !== true) issues.push(warn('caption_script_face_competition','When face/expression carries the hook, prefer the caption script that pulls less gaze for that segment or shorten caption dwell (transfer hypothesis).'));
  if (s.terminologyMustBeRead === true && s.visualSimplifiedForReading !== true) issues.push(warn('caption_script_reading_load','When terminology must be read, use the read script and simplify the visual to accept face competition (transfer hypothesis).'));
  return { issues };
}

export function sweep20261231PromptBlock(input: { niche?: string; goal?: string; buyerDetail?: string; userOverrideMode?: string }): string {
  const issues: SweepIssue[] = [];
  const s = snap(input ?? {}, ['niche','goal','buyerDetail','userOverrideMode']) ?? {};
  const niche = cleanText(s.niche, 120, 'Niche', issues).toLowerCase();
  const goal = cleanText(s.goal, 300, 'Goal', issues).toLowerCase();
  const buyerDetail = cleanText(s.buyerDetail, 1200, 'Buyer detail', issues);
  const userOverride = cleanText(s.userOverrideMode, 200, 'User override', issues);
  const hay = `${niche} ${goal}`;
  const rules: string[] = [
    'Host and sharing: route direct address by goal — community/loyalty gets lens-gaze second-person beats, transformation gets first-person lived narration, direct address does not build identification (transfer hypothesis); score relatability and expertise cues as separate budgets, sales/advice fails with zero expertise cues (transfer hypothesis); nostalgia pairs a cohort artefact archival frame with a collective-call line, never solo reminiscence alone (transfer hypothesis).',
    'Sound and captions: fast BGM tempo spends processing budget, so cut shot/caption density or go instrumental when BPM is high (transfer hypothesis); caption pop entrance 70% to 110% to 100% in about 7 frames (n=1, Gemini-watched); emphasise at most two load-bearing words per line as a separate layer on their spoken onset (n=1, Gemini-watched); caption script chosen by audience gaze cost, face-hook reels avoid gaze-pulling script (transfer hypothesis).',
    'Motion and series: every animated element declares enter/exit/traverse and gets In/Out/Ease easing by job, motion blur only on fast moves (n=1, Gemini-watched); series covers keep layout constant and vary palette, strongest frame last (transfer hypothesis).',
    'Sponsored: platform paid-partnership label plus early in-video disclosure plus caption hashtag, never a buried statement alone, and never promise a trust lift from disclosure (meta-analysis, transfer hypothesis).',
    'AI workflow: style-guide prompt library by reel type, folder contract (raw/B-roll/screen/references) read at intake, revision notes become targeted re-renders not full regeneration (n=1, Gemini-watched); rough cut derives silence threshold from the noise floor and proposes repeat-line deletions for approval, never silent removal (n=1, Gemini-watched).',
  ];
  if (/renovation|property|home|interior|detailing|restoration|cleaning|car/.test(hay))
    rules.push('Renovation/detailing: quoted doubter over at least three before spaces, matched afters in same order (n=1); superlative contamination claim proven in first 3s, provenance story intercut, reveal to a named stake-holder not only camera (n=1); open on worst surface, tool-escalation ladder, native process audio kept (n=1).');
  if (/skincare|beauty|health|clinic|fitness|routine|parenting|family|education|exam|study|skill/.test(hay))
    rules.push('Routine/skill: expert-ensemble matrix 3-5 verified practitioners, both time slots, list beside speaker, consensus close (n=1); timed objection demolition with per-step stopwatch and subtype branching, unmeasured time claims blocked (n=1); do/don-t swap on the identical task with beneficiary payoff (n=1); credential-first scaffold ladder, verifiable result tied to the skill, support removed in stages (n=1).');
  if (/street|interview|vox|faceless|story|reaction|split/.test(hay))
    rules.push('Street/faceless/reaction: binary misclassification voxpop, identical wording, correction captioned, true case last, consent recorded (n=1); story-frame faceless rewrites the story in own words with bed licence recorded and a differentiation beat (n=1, Gemini-watched); reaction PiP in the eyeline corner, audio-synced, mask fixed with inner transform animated (n=1, Gemini-watched).');
  if (buyerDetail) rules.push(`Buyer-supplied detail (only figures allowed): ${buyerDetail}`);
  else rules.push('No buyer figures supplied — keep figure-free or ask; never invent counts, prices, margins, volumes, progress or results.');
  if (userOverride) rules.push(`User override preserved over automatic technique selection: ${userOverride}`);
  for (const i of issues) rules.push(i.message);
  return [`Technique sweep 31 Dec 2026 (${SWEEP_20261231_EVIDENCE}):`, ...rules.map((r) => `- ${r}`), '- Human approval gate unchanged; nothing auto-publishes; licence unknown stays unknown.'].join('\n');
}
