/**
 * Technique sweep 2026-12-27 (TECHNIQUE_BACKLOG.md; 24 high-priority
 * entries merged to 21 audits). Advisory only: providerCalls 0,
 * publishes false, human approval unchanged, nothing clears a licence
 * or weakens an existing gate. Creator n=1; YouTube title/description/
 * chapter-based NOT watched (Gemini helper has no fileData input);
 * readings secondary syntheses of peer-reviewed work in other
 * contexts, transfer to reels is a hypothesis. Figures/pledges/
 * scarcity only from caller/buyerDetail; never fabricate.
 */
import { techniqueTextWithheld } from './techniqueIntegration20261215';
export interface SweepIssue { code: string; severity: 'fail' | 'warn'; message: string }
const fail = (code: string, message: string): SweepIssue => ({ code, severity: 'fail', message });
const warn = (code: string, message: string): SweepIssue => ({ code, severity: 'warn', message });
export const SWEEP_20261227_EVIDENCE =
  'n=1 per creator technique (27 Dec 2026: Instagram gardening/baking/tattoo/live-music; YouTube vlog/podcast-clip/review/livestream title/description/chapter-based, not watched); readings persuasion/choice/saliency/curiosity secondary syntheses, transfer to reels is a hypothesis; thresholds are working hypotheses; creator/vendor numbers are claims';
export const SWEEP_20261227_ADVISORY = Object.freeze({ advisoryOnly: true, approvalEffect: 'none', providerCalls: 0, publishes: false } as const);
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
function snap(src: unknown, keys: readonly string[]): Record<string, unknown> | null {
  if (!isRec(src)) return null; const out: Record<string, unknown> = {};
  try { for (const k of keys) out[k] = src[k]; } catch { return null; } return out;
}
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
function cleanText(v: unknown, max: number, label: string, issues: SweepIssue[]): string {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string' || v.length > max || techniqueTextWithheld(v)) {
    issues.push(fail('sweep27_text_withheld', `${label} withheld — sensitive/guarantee/injection or corrupt text is never echoed or used to steer; rewrite it. Human approval gate unchanged.`)); return '';
  } return v;
}
const corrupt = (label: string) => ({ issues: [fail('sweep27_corrupt', `${label} input corrupt — withheld.`)] });

// IG @interestingasfck.official
export function dayStampedTimelapseAudit(input: { lockedFrame?: boolean; stampsMonotonic?: boolean; stampsFromMetadataOrUser?: boolean; denseEarlySparseLate?: boolean }) {
  const s = snap(input, ['lockedFrame','stampsMonotonic','stampsFromMetadataOrUser','denseEarlySparseLate']); if (!s) return corrupt('Timelapse');
  const issues: SweepIssue[] = [];
  if (s.lockedFrame !== true) issues.push(warn('timelapse_frame_moves','Lock framing so only the subject changes; movement elsewhere hides progress (n=1).'));
  if (s.stampsMonotonic !== true) issues.push(warn('timelapse_stamps_disordered','Elapsed-time stamps must advance monotonically (n=1).'));
  if (s.stampsFromMetadataOrUser !== true) issues.push(fail('timelapse_stamps_invented','Day/time stamps from clip metadata or user input only, never invented (n=1).'));
  if (s.denseEarlySparseLate !== true) issues.push(warn('timelapse_even_sampling','Sample densely early, sparsely late; uneven jumps carry elapsed effort (n=1).'));
  return { issues };
}
// IG @plants_itsavibe
export function dormantRescueAudit(input: { faultAdmitted?: boolean; proofMatchesInterventionPoints?: boolean; endsBeforeCompletion?: boolean; withheldStateReal?: boolean }) {
  const s = snap(input, ['faultAdmitted','proofMatchesInterventionPoints','endsBeforeCompletion','withheldStateReal']); if (!s) return corrupt('Rescue');
  const issues: SweepIssue[] = [];
  if (s.faultAdmitted !== true) issues.push(warn('rescue_no_fault','Rescue arc opens with honest fault/cause admission (n=1).'));
  if (s.proofMatchesInterventionPoints !== true) issues.push(warn('rescue_proof_mismatch','Delayed proof shots must match the exact intervention points (n=1).'));
  if (s.endsBeforeCompletion === true && s.withheldStateReal !== true) issues.push(fail('rescue_fake_cliffhanger','Unfinished ending only when the withheld final state is real and forthcoming, never a fake cliffhanger (n=1).'));
  return { issues };
}
// IG @emcdowell
export function samplerFinaleAudit(input: { isSeriesFinale?: boolean; opensNearComplete?: boolean; onePanelPerEpisode?: boolean; echoFillClose?: boolean }) {
  const s = snap(input, ['isSeriesFinale','opensNearComplete','onePanelPerEpisode','echoFillClose']); if (!s) return corrupt('Sampler');
  const issues: SweepIssue[] = [];
  if (s.isSeriesFinale === true && s.opensNearComplete !== true) issues.push(warn('sampler_not_near_complete','Series finale opens on the near-complete sampler grid (n=1).'));
  if (s.isSeriesFinale === true && s.onePanelPerEpisode !== true) issues.push(warn('sampler_no_episode_panels','One accumulated row/panel per episode; the list is a physical object (n=1).'));
  if (s.isSeriesFinale === true && s.echoFillClose !== true) issues.push(warn('sampler_no_echo','Close by echoing the first entry into leftover space (n=1).'));
  return { issues };
}
// IG @flourshop
export function surpriseInsideAudit(input: { interiorInFirstFrame?: boolean; interiorInCover?: boolean; stackedPayoffs?: number; reactionAudioKept?: boolean }) {
  const s = snap(input, ['interiorInFirstFrame','interiorInCover','stackedPayoffs','reactionAudioKept']); if (!s) return corrupt('Surprise-inside');
  const issues: SweepIssue[] = [];
  if (s.interiorInFirstFrame === true || s.interiorInCover === true) issues.push(warn('reveal_interior_spoiled','Withhold the interior from cover and first frame; plain exterior is the setup (n=1).'));
  if (!num(s.stackedPayoffs) || s.stackedPayoffs < 2) issues.push(warn('reveal_single_payoff','One physical action should deliver two stacked payoffs (layers plus centre) (n=1).'));
  if (s.reactionAudioKept !== true) issues.push(warn('reveal_reaction_dropped','Keep genuine reaction audio as the track over narration (n=1).'));
  return { issues };
}
// IG @black_art_tattoo_nandyal
export function coverUpConstraintAudit(input: { constraintShownFirst?: boolean; solutionSizedToConstraint?: boolean; witnessOrPoseProof?: boolean }) {
  const s = snap(input, ['constraintShownFirst','solutionSizedToConstraint','witnessOrPoseProof']); if (!s) return corrupt('Cover-up');
  const issues: SweepIssue[] = [];
  if (s.constraintShownFirst !== true) issues.push(warn('coverup_constraint_hidden','Show the old mark/damage/identity the design must defeat first (n=1).'));
  if (s.solutionSizedToConstraint !== true) issues.push(warn('coverup_not_sized','Size the solution to the constraint on camera (n=1).'));
  if (s.witnessOrPoseProof !== true) issues.push(warn('coverup_no_witness','End with witness reaction and/or finished pose proof (n=1).'));
  return { issues };
}
// IG @akstar.eng
export function gatekeeperNegotiationAudit(input: { refusalOrRuleFirst?: boolean; negotiationBeat?: boolean; explainBeforeDeliver?: boolean; disadvantageStaged?: boolean }) {
  const s = snap(input, ['refusalOrRuleFirst','negotiationBeat','explainBeforeDeliver','disadvantageStaged']); if (!s) return corrupt('Gatekeeper');
  const issues: SweepIssue[] = [];
  if (s.disadvantageStaged === true) issues.push(fail('gatekeeper_staged_disadvantage','Never stage poverty/disadvantage as a costume; underdog framing must be truthful or dropped (n=1).'));
  if (s.refusalOrRuleFirst !== true) issues.push(warn('gatekeeper_no_refusal','Open on the refusal/rule that creates stakes (n=1).'));
  if (s.negotiationBeat !== true) issues.push(warn('gatekeeper_no_negotiation','Negotiation beat before the skill reveal (n=1).'));
  if (s.explainBeforeDeliver !== true) issues.push(warn('gatekeeper_no_explain','Explain the trick while setting up, then deliver (n=1).'));
  return { issues };
}
// IG @theandrewshoe
export function micPassHesitationAudit(input: { stateCaptions?: boolean; abilityQuestionBeforeClimax?: boolean; crowdReactionOnAnswer?: boolean }) {
  const s = snap(input, ['stateCaptions','abilityQuestionBeforeClimax','crowdReactionOnAnswer']); if (!s) return corrupt('Mic-pass');
  const issues: SweepIssue[] = [];
  if (s.stateCaptions !== true) issues.push(warn('micpass_no_state_captions','Label internal-state changes (hesitant to committed) as they happen (n=1).'));
  if (s.abilityQuestionBeforeClimax !== true) issues.push(warn('micpass_no_ability_question','Plant one falsifiable ability question before the climax (n=1).'));
  if (s.crowdReactionOnAnswer !== true) issues.push(warn('micpass_no_crowd_proof','Cut crowd reaction on the answer as proof (n=1).'));
  return { issues };
}
// YT Amplify Views
export function icebergRiverAudit(input: { scenesMoveGoalForward?: boolean; withheldNamedFact?: boolean; explainsEverythingUpFront?: boolean }) {
  const s = snap(input, ['scenesMoveGoalForward','withheldNamedFact','explainsEverythingUpFront']); if (!s) return corrupt('Iceberg');
  const issues: SweepIssue[] = [];
  if (s.scenesMoveGoalForward !== true) issues.push(warn('vlog_no_forward_motion','Every scene moves the stated goal forward or withholds a named fact (n=1, not watched).'));
  if (s.withheldNamedFact !== true) issues.push(warn('vlog_nothing_submerged','Keep one named fact submerged for late payoff (iceberg) (n=1, not watched).'));
  if (s.explainsEverythingUpFront === true) issues.push(warn('vlog_front_loaded','Explaining everything up front removes the reason to stay (n=1, not watched).'));
  return { issues };
}
// YT Tamara Gabriel
export function structureFirstVlogAudit(input: { structureLocked?: boolean; contextAddedBeforeStructure?: boolean; brollBeforeStructure?: boolean }) {
  const s = snap(input, ['structureLocked','contextAddedBeforeStructure','brollBeforeStructure']); if (!s) return corrupt('Vlog assembly');
  const issues: SweepIssue[] = [];
  if (s.contextAddedBeforeStructure === true) issues.push(warn('vlog_context_before_structure','Context/explainer overlays last, after structure lock (n=1, not watched).'));
  if (s.brollBeforeStructure === true) issues.push(warn('vlog_broll_before_structure','B-roll inserts after main structure and transitions (n=1, not watched).'));
  if (s.structureLocked !== true) issues.push(warn('vlog_structure_unlocked','Lock story spine before inserts (n=1, not watched).'));
  return { issues };
}
// YT AI FREE STACK
export function quotableMiningAudit(input: { candidateCount?: number; selfContained?: boolean; danglingContext?: boolean; humanPicks?: boolean }) {
  const s = snap(input, ['candidateCount','selfContained','danglingContext','humanPicks']); if (!s) return corrupt('Quotable');
  const issues: SweepIssue[] = [];
  if (num(s.candidateCount) && s.candidateCount > 10) issues.push(warn('clip_too_many_candidates','Rank top-10 quotable moments only; no bulk spray (n=1, not watched).'));
  if (s.selfContained !== true || s.danglingContext === true) issues.push(warn('clip_not_self_contained','Quotable moment must be self-contained, no dangling pronoun/context dependency (n=1, not watched).'));
  if (s.humanPicks !== true) issues.push(warn('clip_no_human_pick','Human picks from ranked candidates; engine cuts (n=1, not watched).'));
  return { issues };
}
// YT Crealix AI vendor
export function legalClipGateAudit(input: { rightsStatus?: string; sourceRecorded?: boolean; scoreDecomposed?: boolean }) {
  const s = snap(input, ['rightsStatus','sourceRecorded','scoreDecomposed']); if (!s) return corrupt('Legal clip');
  const issues: SweepIssue[] = [];
  const rights = typeof s.rightsStatus === 'string' ? s.rightsStatus.toLowerCase() : '';
  if (!/\bown\b|\blicensed\b|creative.?commons|\bcc\b/.test(rights)) issues.push(fail('clip_rights_unknown','Third-party clip blocked until rights are own/licensed/CC with source recorded; unknown stays unknown (n=1 vendor, not watched).'));
  if (s.sourceRecorded !== true) issues.push(fail('clip_source_unrecorded','Record clip source and rights basis before editing (n=1 vendor, not watched).'));
  if (s.scoreDecomposed !== true) issues.push(warn('clip_score_opaque','Show clip score decomposed (hook/quotability/length/caption density), never one opaque number (n=1 vendor, not watched).'));
  return { issues };
}
// YT EL JEFE + Tech Gyaan merged
export function reviewVerdictLedgerAudit(input: { binaryQuestionHook?: boolean; eachTestVotes?: boolean; verdictForced?: boolean; disclosureShown?: boolean; paidPriceShown?: boolean; correctionCardIfWrong?: boolean; figuresFromBuyer?: boolean }) {
  const s = snap(input, ['binaryQuestionHook','eachTestVotes','verdictForced','disclosureShown','paidPriceShown','correctionCardIfWrong','figuresFromBuyer']); if (!s) return corrupt('Review');
  const issues: SweepIssue[] = [];
  if (s.binaryQuestionHook !== true) issues.push(warn('review_no_binary_hook','Hook is one binary buy-or-skip question plus ranked-slot stake (n=1, not watched).'));
  if (s.eachTestVotes !== true) issues.push(warn('review_tests_dont_vote','Each test beat votes buy or skip (n=1, not watched).'));
  if (s.verdictForced !== true) issues.push(warn('review_no_verdict','Force the verdict at the end (n=1, not watched).'));
  if (s.disclosureShown !== true) issues.push(fail('review_no_disclosure','Disclosure gate: sent for review / sponsored / own money, shown on screen (n=1, not watched).'));
  if (s.paidPriceShown === true && s.figuresFromBuyer !== true) issues.push(fail('review_figures_invented','Paid/resale/loss figures buyer-supplied only, never invented (n=1, not watched).'));
  if (s.correctionCardIfWrong !== true) issues.push(warn('review_no_correction','Wrong spoken number gets an on-screen correction card, not a silent edit (n=1, not watched).'));
  return { issues };
}
// YT Content Delta + PxPxn merged
export function clipSeedProvenanceAudit(input: { markerSeedsRankedFirst?: boolean; candidateRationaleShown?: boolean; humanApproveReject?: boolean; provenanceLogged?: boolean }) {
  const s = snap(input, ['markerSeedsRankedFirst','candidateRationaleShown','humanApproveReject','provenanceLogged']); if (!s) return corrupt('Clip seed');
  const issues: SweepIssue[] = [];
  if (s.markerSeedsRankedFirst !== true) issues.push(warn('clip_markers_not_first','Live stream markers rank above AI-found moments as clip seeds (n=1, not watched).'));
  if (s.candidateRationaleShown !== true) issues.push(warn('clip_no_rationale','Each highlight candidate shows rationale plus proposed hook line (n=1, not watched).'));
  if (s.humanApproveReject !== true) issues.push(warn('clip_no_human_gate','Human approve/reject before rough-cut; approval gate unchanged (n=1, not watched).'));
  if (s.provenanceLogged !== true) issues.push(warn('clip_provenance_missing','Log clip-seed provenance (marker/transcript/trigger) (n=1, not watched).'));
  return { issues };
}
// Readings pledge + advice merged
export function publicPledgeAdviceAudit(input: { promptType?: string; pledgeViewerAuthored?: boolean; freelyChosen?: boolean; hiddenEscalation?: boolean; adviceUsePlanned?: boolean; noPledgeVariant?: boolean }) {
  const s = snap(input, ['promptType','pledgeViewerAuthored','freelyChosen','hiddenEscalation','adviceUsePlanned','noPledgeVariant']); if (!s) return corrupt('Pledge/advice');
  const issues: SweepIssue[] = [];
  const t = typeof s.promptType === 'string' ? s.promptType.toLowerCase() : '';
  if (t === 'pledge' && (s.pledgeViewerAuthored !== true || s.freelyChosen !== true)) issues.push(warn('cta_pledge_not_chosen','Pledge must be viewer-authored, specific and freely chosen, not a tap-yes (secondary synthesis, transfer hypothesis).'));
  if (s.hiddenEscalation === true) issues.push(fail('cta_covert_escalation','No disguised small-yes escalation or hidden larger ask after a pledge (transfer hypothesis).'));
  if (t === 'advice' && s.adviceUsePlanned !== true) issues.push(warn('cta_advice_unused','Advice ask only when a real next decision will use it; insincere asks backfire (transfer hypothesis).'));
  if (t === 'opinion' || t === 'expectations') issues.push(warn('cta_opinion_distances','Prefer bounded advice over opinion/expectations when belonging or return viewing is the goal (transfer hypothesis).'));
  if (t === 'pledge' && s.noPledgeVariant !== true) issues.push(warn('cta_no_optout_variant','Preserve a no-pledge variant (transfer hypothesis).'));
  return { issues };
}
// Readings second mint
export function secondMintAudit(input: { promisedValueDelivered?: boolean; extraAfterApparentClose?: boolean; extraIsWithheldCore?: boolean; fakeSpontaneityClaim?: boolean; repaymentDemanded?: boolean }) {
  const s = snap(input, ['promisedValueDelivered','extraAfterApparentClose','extraIsWithheldCore','fakeSpontaneityClaim','repaymentDemanded']); if (!s) return corrupt('Second mint');
  const issues: SweepIssue[] = [];
  if (s.promisedValueDelivered !== true) issues.push(warn('reciprocity_promise_unpaid','Deliver the main promised value before any extra (transfer hypothesis).'));
  if (s.extraAfterApparentClose !== true) issues.push(warn('reciprocity_no_extra','One tailored extra after the apparent close (worked example/checklist/error fix) (transfer hypothesis).'));
  if (s.extraIsWithheldCore === true) issues.push(fail('reciprocity_withheld_core','Extra must be real added value, never withheld core content (transfer hypothesis).'));
  if (s.fakeSpontaneityClaim === true || s.repaymentDemanded === true) issues.push(fail('reciprocity_fake_or_demanded','No fake spontaneity claims and no repayment demand in the CTA (transfer hypothesis).'));
  return { issues };
}
// Readings unity
export function unitySynchronyAudit(input: { synchronyActivity?: boolean; sharedGoalNamed?: boolean; ctaWhileSalient?: boolean; inventedTribalLabel?: boolean }) {
  const s = snap(input, ['synchronyActivity','sharedGoalNamed','ctaWhileSalient','inventedTribalLabel']); if (!s) return corrupt('Unity');
  const issues: SweepIssue[] = [];
  if (s.inventedTribalLabel === true) issues.push(fail('unity_invented_label','No invented tribal labels or borrowed identity claims (transfer hypothesis).'));
  if (s.synchronyActivity !== true) issues.push(warn('unity_label_only','Unity needs synchronous activity (count-in/clap/mirrored move), not a shared label alone (transfer hypothesis).'));
  if (s.sharedGoalNamed !== true) issues.push(warn('unity_no_shared_goal','Name the shared goal the synchrony serves (transfer hypothesis).'));
  if (s.ctaWhileSalient !== true) issues.push(warn('unity_cta_late','CTA arrives while shared activity is still salient (transfer hypothesis).'));
  return { issues };
}
// Readings scarcity
export function ethicalScarcityAudit(input: { scarcityClaimed?: boolean; verifiableLimit?: boolean; currentStateShown?: boolean; reasonShown?: boolean; evergreenCountdown?: boolean }) {
  const s = snap(input, ['scarcityClaimed','verifiableLimit','currentStateShown','reasonShown','evergreenCountdown']); if (!s) return corrupt('Scarcity');
  const issues: SweepIssue[] = [];
  if (s.scarcityClaimed === true && (s.verifiableLimit !== true || s.currentStateShown !== true || s.reasonShown !== true))
    issues.push(fail('scarcity_unverified','Scarcity only with buyer-supplied verifiable limit, current state and real reason; otherwise non-scarcity CTA (transfer hypothesis).'));
  if (s.evergreenCountdown === true) issues.push(fail('scarcity_evergreen','Block evergreen countdowns, invented stock and repeated last-chance claims (transfer hypothesis).'));
  return { issues };
}
// Readings authority
export function authorityFitAudit(input: { highRelevanceOrStakes?: boolean; credentialShown?: boolean; checkableEvidence?: boolean; fieldFitsClaim?: boolean; costumeOnly?: boolean }) {
  const s = snap(input, ['highRelevanceOrStakes','credentialShown','checkableEvidence','fieldFitsClaim','costumeOnly']); if (!s) return corrupt('Authority');
  const issues: SweepIssue[] = [];
  if (s.costumeOnly === true || (s.credentialShown === true && s.fieldFitsClaim !== true)) issues.push(warn('authority_misfit','Credential field must fit the claim; costume-only authority linted (transfer hypothesis).'));
  if (s.highRelevanceOrStakes === true && s.checkableEvidence !== true) issues.push(warn('authority_no_evidence','High-relevance/stakes viewers need checkable method, number, comparison or limitation alongside any credential (transfer hypothesis).'));
  return { issues };
}
// Readings choice
export function manyOptionsOneDefaultAudit(input: { closingOptionCount?: number; namedDefault?: boolean; defaultWhoFor?: boolean; defaultHonestlyJustified?: boolean }) {
  const s = snap(input, ['closingOptionCount','namedDefault','defaultWhoFor','defaultHonestlyJustified']); if (!s) return corrupt('Choice');
  const issues: SweepIssue[] = [];
  if (num(s.closingOptionCount) && s.closingOptionCount > 1 && s.namedDefault !== true) issues.push(warn('choice_no_default','Broad catalogue may attract, but closing frame names one recommended default; alternatives to caption/pinned/follow-up (transfer hypothesis).'));
  if (s.namedDefault === true && s.defaultWhoFor !== true) issues.push(warn('choice_default_unscoped','Name who the default is for and the next action (transfer hypothesis).'));
  if (s.namedDefault === true && s.defaultHonestlyJustified !== true) issues.push(fail('choice_default_margin_only','Default must be honestly justified, not merely highest-margin (transfer hypothesis).'));
  return { issues };
}
// Readings saliency
export function saliencyOnsetAudit(input: { targetHighlight?: string; competitorDimmed?: boolean; relativeCheckDone?: boolean; onsetCount?: number }) {
  const s = snap(input, ['targetHighlight','competitorDimmed','relativeCheckDone','onsetCount']); if (!s) return corrupt('Saliency');
  const issues: SweepIssue[] = [];
  if (s.targetHighlight === 'colour-only') issues.push(warn('saliency_colour_only','Prefer timed onset/pop-in/new outline over static colour change alone (lab, transfer hypothesis).'));
  if (s.competitorDimmed === true && s.relativeCheckDone !== true) issues.push(warn('saliency_relative_unchecked','Dimming one competitor can promote another; recheck face/caption/logo/product/signage balance (lab, transfer hypothesis).'));
  if (num(s.onsetCount) && s.onsetCount > 3) issues.push(warn('saliency_onset_noise','Keep abrupt onsets few or they become visual noise (transfer hypothesis).'));
  return { issues };
}
// Readings curiosity window
export function curiosityWindowAudit(input: { questionUnderstoodFirst?: boolean; assetInAnticipationWindow?: boolean; incidentalItemCount?: number; assetOnlyEndCard?: boolean }) {
  const s = snap(input, ['questionUnderstoodFirst','assetInAnticipationWindow','incidentalItemCount','assetOnlyEndCard']); if (!s) return corrupt('Curiosity window');
  const issues: SweepIssue[] = [];
  if (s.assetOnlyEndCard === true || s.assetInAnticipationWindow !== true) issues.push(warn('curiosity_asset_late','Place the one item to remember during anticipation, after the question and before payoff, not only on the end card (lab, transfer hypothesis).'));
  if (s.questionUnderstoodFirst !== true) issues.push(warn('curiosity_question_unclear','Question must be understood before the anticipation window opens (transfer hypothesis).'));
  if (num(s.incidentalItemCount) && s.incidentalItemCount > 1) issues.push(warn('curiosity_window_overloaded','Limit curiosity-window incidental items to one (transfer hypothesis).'));
  return { issues };
}

export function sweep20261227PromptBlock(input: { niche?: string; goal?: string; buyerDetail?: string; userOverrideMode?: string }): string {
  const issues: SweepIssue[] = [];
  const s = snap(input ?? {}, ['niche','goal','buyerDetail','userOverrideMode']) ?? {};
  const niche = cleanText(s.niche, 120, 'Niche', issues).toLowerCase();
  const goal = cleanText(s.goal, 300, 'Goal', issues).toLowerCase();
  const buyerDetail = cleanText(s.buyerDetail, 1200, 'Buyer detail', issues);
  const hay = `${niche} ${goal}`;
  const rules: string[] = [
    'Persuasion ethics: pledge CTAs viewer-authored specific freely chosen with no-pledge variant, never covert escalation; prefer bounded advice asks tied to a real decision over opinion/expectations (transfer hypothesis); promised value first, then one tailored extra after apparent close, never withheld core or repayment demand (transfer hypothesis); scarcity only with verifiable limit, current state and real reason, no evergreen countdowns (transfer hypothesis); high-stakes claims need checkable evidence beside any fitting credential (transfer hypothesis); broad options may attract but closing names one honestly justified default (transfer hypothesis).',
    'Attention placement: prefer abrupt onset/pop-in over colour-only highlighting and recheck relative saliency after dimming any competitor (lab, transfer hypothesis); place the one item to remember inside the curiosity-anticipation window, not only on the end card (lab, transfer hypothesis).',
  ];
  if (/garden|plant|fitness|renovation|skill|timelapse|process|rescue|repair|restoration/.test(hay))
    rules.push('Long process/rescue: locked frame, real monotonic day stamps dense-early sparse-late, stamps never invented (n=1); fault admission, point-by-point intervention, delayed proof at same points, unfinished ending only if real (n=1).');
  if (/bak|dessert|cake|food|series|list|lesson/.test(hay))
    rules.push('Baking/series: finale opens near-complete sampler grid, one panel per episode, echo-fill close (n=1); surprise-inside withhold interior from cover/first frame, one action two stacked payoffs, reaction audio kept (n=1).');
  if (/tattoo|barber|salon|transformation|cover|rebrand/.test(hay))
    rules.push('Cover-up transformation: constraint shown first, solution sized to it on camera, witness/pose proof close (n=1).');
  if (/music|street|talent|interview|participation|community|dance|language|study|cooking/.test(hay))
    rules.push('Participation: refusal/rule, negotiation, explain trick, deliver, never staged disadvantage (n=1); state captions plus falsifiable ability question before climax, crowd reaction on answer (n=1); unity via synchrony plus named shared goal, CTA while salient, no invented tribal labels (transfer hypothesis).');
  if (/vlog|day.in.life|podcast|clip|livestream|stream|review|product|comparison/.test(hay))
    rules.push('Vlog/clip/review: scenes move goal forward or withhold named fact, structure locked before B-roll/context (n=1, not watched); quotable top-10 self-contained candidates human-picked, rights gate own/licensed/CC source recorded, score decomposed (n=1, not watched); markers rank above AI moments, candidate rationale shown, human approve/reject (n=1, not watched); review binary buy-or-skip hook, tests vote, verdict forced, disclosure shown, correction card for wrong numbers (n=1, not watched).');
  if (buyerDetail) rules.push(`Buyer-supplied detail (only figures allowed): ${buyerDetail}`);
  else rules.push('No buyer figures supplied — keep figure-free or ask; never invent counts, prices, scarcity, pledges, testimonials or results.');
  for (const i of issues) rules.push(i.message);
  return [`Technique sweep 27 Dec 2026 (${SWEEP_20261227_EVIDENCE}):`, ...rules.map((r) => `- ${r}`), '- Human approval gate unchanged; nothing auto-publishes; licence unknown stays unknown.'].join('\n');
}
