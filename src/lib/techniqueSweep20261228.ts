/**
 * Technique sweep 2026-12-28 (TECHNIQUE_BACKLOG.md; 24 high-priority
 * entries merged to 20 audits). Advisory only: providerCalls 0,
 * publishes false, human approval unchanged, nothing clears a licence
 * or weakens an existing gate. Creator n=1; YouTube title/description/
 * chapter-based NOT watched (Gemini helper has no fileData input);
 * readings secondary syntheses of peer-reviewed work in other
 * contexts, transfer to reels is a hypothesis. Figures/prices/progress
 * only from caller/buyerDetail; never fabricate. Simulated previews,
 * comment cards, provenance and status labels must be truthful.
 */
import { techniqueTextWithheld } from './techniqueIntegration20261215';
export interface SweepIssue { code: string; severity: 'fail' | 'warn'; message: string }
const fail = (code: string, message: string): SweepIssue => ({ code, severity: 'fail', message });
const warn = (code: string, message: string): SweepIssue => ({ code, severity: 'warn', message });
export const SWEEP_20261228_EVIDENCE =
  'n=1 per creator technique (28 Dec 2026: Instagram barber/sneaker-restoration/jewellery/dental; YouTube finance/science/history-map/language explainer title/description/chapter-based, not watched); readings awe/progress/co-creation/fresh-start/identity/construal/mere-exposure secondary syntheses, transfer to reels is a hypothesis; thresholds are working hypotheses; creator/vendor numbers are claims';
export const SWEEP_20261228_ADVISORY = Object.freeze({ advisoryOnly: true, approvalEffect: 'none', providerCalls: 0, publishes: false } as const);
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
function snap(src: unknown, keys: readonly string[]): Record<string, unknown> | null {
  if (!isRec(src)) return null; const out: Record<string, unknown> = {};
  try { for (const k of keys) out[k] = src[k]; } catch { return null; } return out;
}
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
function cleanText(v: unknown, max: number, label: string, issues: SweepIssue[]): string {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string' || v.length > max || techniqueTextWithheld(v)) {
    issues.push(fail('sweep28_text_withheld', `${label} withheld — sensitive/guarantee/injection or corrupt text is never echoed or used to steer; rewrite it. Human approval gate unchanged.`)); return '';
  } return v;
}
const corrupt = (label: string) => ({ issues: [fail('sweep28_corrupt', `${label} input corrupt — withheld.`)] });

// IG @nguyensteadycutting
export function quantifiedConsultationAudit(input: { currentStateNumber?: boolean; targetNumberStated?: boolean; occasionStated?: boolean; closeRestatesTargetVsResult?: boolean }) {
  const s = snap(input, ['currentStateNumber','targetNumberStated','occasionStated','closeRestatesTargetVsResult']); if (!s) return corrupt('Consultation');
  const issues: SweepIssue[] = [];
  if (s.targetNumberStated !== true) issues.push(warn('consult_no_target_number','Service transformation opens with a stated numeric target the reveal is judged against (n=1).'));
  if (s.currentStateNumber !== true || s.occasionStated !== true) issues.push(warn('consult_incomplete_slots','Consultation beat captures current-state number and occasion/deadline, not target alone (n=1).'));
  if (s.closeRestatesTargetVsResult !== true) issues.push(warn('consult_no_close_loop','Closing caption restates target versus result; mirror reaction alone does not close the loop (n=1).'));
  return { issues };
}
// IG @moohammad_hamze
export function styleRouletteAudit(input: { lockedFraming?: boolean; singleVariableSwap?: boolean; simulatedLabelled?: boolean; framingDrift?: boolean }) {
  const s = snap(input, ['lockedFraming','singleVariableSwap','simulatedLabelled','framingDrift']); if (!s) return corrupt('Style roulette');
  const issues: SweepIssue[] = [];
  if (s.simulatedLabelled !== true) issues.push(fail('roulette_simulated_unlabelled','Simulated/AI-swapped variants must be labelled previews, never presented as real completed work (n=1).'));
  if (s.lockedFraming !== true || s.framingDrift === true) issues.push(warn('roulette_framing_drift','Locked subject framing across swaps so options stay directly comparable (n=1).'));
  if (s.singleVariableSwap !== true) issues.push(warn('roulette_multi_variable','Each trigger gesture swaps exactly one variable (n=1).'));
  return { issues };
}
// IG @revivalservicesindia
export function fabricatedPartAudit(input: { traceTemplateShown?: boolean; measurementInstrumentShown?: boolean; colourMatchShown?: boolean; fitCheckShown?: boolean }) {
  const s = snap(input, ['traceTemplateShown','measurementInstrumentShown','colourMatchShown','fitCheckShown']); if (!s) return corrupt('Fabricated part');
  const issues: SweepIssue[] = [];
  if (s.measurementInstrumentShown !== true) issues.push(warn('repair_no_measurement','Repair claim needs a visible measurement instrument shot (calipers/gauge), shown not narrated (n=1).'));
  if (s.traceTemplateShown !== true || s.fitCheckShown !== true) issues.push(warn('repair_no_trace_fit','Order trace/template, cut, measure, colour-match, fit-check (n=1).'));
  if (s.colourMatchShown !== true) issues.push(warn('repair_no_colour_match','Colour-match step shown before bonding/fitting (n=1).'));
  return { issues };
}
// IG @theshowlorios
export function scepticCommentAudit(input: { commentCardReal?: boolean; cardLegibleSeconds?: number; testedClaimMatchesFootage?: boolean; worstCaseSubject?: boolean }) {
  const s = snap(input, ['commentCardReal','cardLegibleSeconds','testedClaimMatchesFootage','worstCaseSubject']); if (!s) return corrupt('Sceptic comment');
  const issues: SweepIssue[] = [];
  if (s.commentCardReal !== true) issues.push(fail('sceptic_comment_fabricated','Comment card must be a real, unedited comment; fabricated/edited cards blocked (n=1).'));
  if (!num(s.cardLegibleSeconds) || s.cardLegibleSeconds < 1.5) issues.push(warn('sceptic_card_illegible','Doubt card legible at least 1.5s before the test starts (n=1).'));
  if (s.testedClaimMatchesFootage !== true) issues.push(fail('sceptic_claim_mismatch','Demo must test exactly the claim the comment doubts (n=1).'));
  if (s.worstCaseSubject !== true) issues.push(warn('sceptic_easy_subject','Test on the worst available subject, not the easiest (n=1).'));
  return { issues };
}
// IG @lukemabbott + readings IKEA effect (merged)
export function participatoryCompletionAudit(input: { customerHandsShown?: boolean; meaningSlotStated?: boolean; viewerStepDoable?: boolean; completionRevealShown?: boolean; fakeChoice?: boolean; safetyWithheld?: boolean }) {
  const s = snap(input, ['customerHandsShown','meaningSlotStated','viewerStepDoable','completionRevealShown','fakeChoice','safetyWithheld']); if (!s) return corrupt('Participatory completion');
  const issues: SweepIssue[] = [];
  if (s.fakeChoice === true) issues.push(fail('ikea_fake_choice','Participatory choice must change the outcome; fake choices blocked (transfer hypothesis).'));
  if (s.safetyWithheld === true) issues.push(fail('ikea_safety_withheld','Never withhold safety-critical instruction to force participation (transfer hypothesis).'));
  if (s.completionRevealShown !== true) issues.push(warn('ikea_no_completion','Viewer/customer effort must end in a shown completion reveal; unfinished effort earns no premium (transfer hypothesis, n=1).'));
  if (s.viewerStepDoable !== true && s.customerHandsShown !== true) issues.push(warn('ikea_no_hands','One genuinely doable viewer step or customer-hands beats, preferred over staff hands (transfer hypothesis, n=1).'));
  if (s.meaningSlotStated !== true) issues.push(warn('ikea_no_meaning','State the symbol/meaning slot the buyer supplies before the try-on/finished close (n=1).'));
  return { issues };
}
// IG @thejewellerymaker
export function mouldConcealmentAudit(input: { finishedShownEarly?: boolean; motifMacroBeforeBurial?: boolean; singleBreakOpenReveal?: boolean }) {
  const s = snap(input, ['finishedShownEarly','motifMacroBeforeBurial','singleBreakOpenReveal']); if (!s) return corrupt('Mould reveal');
  const issues: SweepIssue[] = [];
  if (s.finishedShownEarly === true) issues.push(warn('mould_reveal_spoiled','Keep the finished object concealed in the mould; showing it early wastes the concealment (n=1).'));
  if (s.motifMacroBeforeBurial !== true) issues.push(warn('mould_no_macro','Motif-building in macro before burial/casting (n=1).'));
  if (s.singleBreakOpenReveal !== true) issues.push(warn('mould_no_break_open','One break-open reveal beat, not repeated reveals (n=1).'));
  return { issues };
}
// IG @thebentistofficial
export function splitScreenExpertAudit(input: { mysteryElementPosedEarly?: boolean; namedAfterFunctionShown?: boolean; analogyWithLiteral?: boolean; brollLicenceRecorded?: boolean; practitionerReviewed?: boolean }) {
  const s = snap(input, ['mysteryElementPosedEarly','namedAfterFunctionShown','analogyWithLiteral','brollLicenceRecorded','practitionerReviewed']); if (!s) return corrupt('Split-screen expert');
  const issues: SweepIssue[] = [];
  if (s.brollLicenceRecorded !== true) issues.push(fail('expert_broll_licence_unknown','Procedure B-roll licence/consent must be recorded before use (n=1).'));
  if (s.practitionerReviewed !== true) issues.push(warn('expert_claims_unreviewed','Medical/professional claims reviewed by the practitioner (n=1).'));
  if (s.mysteryElementPosedEarly !== true || s.namedAfterFunctionShown !== true) issues.push(warn('expert_no_mystery_arc','One unnamed element posed in the first 2s, named only after its function is shown (n=1).'));
  if (s.analogyWithLiteral !== true) issues.push(warn('expert_analogy_only','Everyday analogy sits beside the literal explanation, never instead of it (n=1).'));
  return { issues };
}
// IG @drsnehabokadia
export function cheapToolDemoAudit(input: { priceAnchorEarly?: boolean; priceCheckedCurrent?: boolean; visibilityProofShown?: boolean; keywordCtaFulfilmentReady?: boolean; footageRightsVerified?: boolean }) {
  const s = snap(input, ['priceAnchorEarly','priceCheckedCurrent','visibilityProofShown','keywordCtaFulfilmentReady','footageRightsVerified']); if (!s) return corrupt('Cheap tool demo');
  const issues: SweepIssue[] = [];
  if (s.footageRightsVerified !== true) issues.push(fail('tool_footage_rights_unverified','Demo footage rights/consent verified before export, child footage especially (n=1).'));
  if (s.priceAnchorEarly !== true || s.priceCheckedCurrent !== true) issues.push(warn('tool_price_unchecked','Price anchor in the first 2s and price checked current before export (n=1).'));
  if (s.visibilityProofShown !== true) issues.push(warn('tool_no_visibility_proof','Show the thing that could not be seen before, now seen (n=1).'));
  if (s.keywordCtaFulfilmentReady !== true) issues.push(warn('tool_keyword_no_fulfilment','Comment-keyword CTA only with the fulfilment link actually set up (n=1).'));
  return { issues };
}
// YT FinanceZync + The Dollar Guide (merged)
export function financeNumberFrameAudit(input: { assumptionsStated?: boolean; illustrativeLabel?: boolean; multiplierNamedOnScreen?: boolean; stackedNumbersShown?: boolean; guaranteedClaim?: boolean }) {
  const s = snap(input, ['assumptionsStated','illustrativeLabel','multiplierNamedOnScreen','stackedNumbersShown','guaranteedClaim']); if (!s) return corrupt('Finance number frame');
  const issues: SweepIssue[] = [];
  if (s.guaranteedClaim === true) issues.push(fail('finance_guaranteed','Compounding/retirement figures are illustrative, never guaranteed (n=1, not watched).'));
  if (s.assumptionsStated !== true || s.illustrativeLabel !== true) issues.push(warn('finance_assumptions_missing','Rate, years and contribution stated with illustrative-not-guaranteed label before any compounding claim renders (n=1, not watched).'));
  if (s.multiplierNamedOnScreen !== true || s.stackedNumbersShown !== true) issues.push(warn('finance_big_number_unframed','Big reframed number sits beside sticker price, annualised cost and the named multiplier (n=1, not watched).'));
  return { issues };
}
// YT Money Math Lab
export function assumptionSensitivityAudit(input: { assumptionChipsPerItem?: boolean; sensitivityLinePerItem?: boolean; bareFigureItems?: boolean; replacementActionClose?: boolean }) {
  const s = snap(input, ['assumptionChipsPerItem','sensitivityLinePerItem','bareFigureItems','replacementActionClose']); if (!s) return corrupt('Assumption sensitivity');
  const issues: SweepIssue[] = [];
  if (s.bareFigureItems === true || s.assumptionChipsPerItem !== true) issues.push(warn('list_assertion_only','Each money/quant list item carries assumption chips; bare figures are assertion-only (n=1, not watched).'));
  if (s.sensitivityLinePerItem !== true) issues.push(warn('list_no_sensitivity','One sensitivity line per item naming the input that flips the result (n=1, not watched).'));
  if (s.replacementActionClose !== true) issues.push(warn('list_no_replacement','Mistake list ends with what-to-do-instead, not mistakes alone (n=1, not watched).'));
  return { issues };
}
// YT How Big, Really?
export function volumeNestingAudit(input: { ratioChainShown?: boolean; runningProductShown?: boolean; idealisationCaveatShown?: boolean }) {
  const s = snap(input, ['ratioChainShown','runningProductShown','idealisationCaveatShown']); if (!s) return corrupt('Volume nesting');
  const issues: SweepIssue[] = [];
  if (s.ratioChainShown !== true || s.runningProductShown !== true) issues.push(warn('scale_no_chain','How-many-fit answers chain nested ratios with multiplier and running product per step (n=1, not watched).'));
  if (s.idealisationCaveatShown !== true) issues.push(warn('scale_no_caveat','Fit-count claims carry the idealisation caveat: gaps, non-solid, sphere assumption (n=1, not watched).'));
  return { issues };
}
// YT wonderveal
export function viewpointReplayAudit(input: { insideViewFirst?: boolean; outsideReplaySameEvent?: boolean; motionVectorsShown?: boolean; withInterventionVariant?: boolean }) {
  const s = snap(input, ['insideViewFirst','outsideReplaySameEvent','motionVectorsShown','withInterventionVariant']); if (!s) return corrupt('Viewpoint replay');
  const issues: SweepIssue[] = [];
  if (s.outsideReplaySameEvent !== true) issues.push(warn('force_single_viewpoint','Replay the identical event from a fixed outside viewpoint so the invisible force becomes visible (n=1, not watched).'));
  if (s.insideViewFirst !== true) issues.push(warn('force_no_felt_view','Felt inside view first, then the outside replay (n=1, not watched).'));
  if (s.motionVectorsShown !== true || s.withInterventionVariant !== true) issues.push(warn('force_no_vectors_variant','Body-part motion vectors plus the with-intervention variant (n=1, not watched).'));
  return { issues };
}
// YT Pulse Dose + Orion Geo Explained (merged)
export function mapExplainerAudit(input: { segmentBySegmentDrawing?: boolean; dateInstrumentLabelled?: boolean; affectedAbsentParties?: boolean; familiarSpanTransplant?: boolean; constraintCauseShown?: boolean; bareKilometresOnly?: boolean }) {
  const s = snap(input, ['segmentBySegmentDrawing','dateInstrumentLabelled','affectedAbsentParties','familiarSpanTransplant','constraintCauseShown','bareKilometresOnly']); if (!s) return corrupt('Map explainer');
  const issues: SweepIssue[] = [];
  if (s.bareKilometresOnly === true) issues.push(warn('map_bare_number','Shape facts need a familiar-span transplant, not bare kilometres (n=1, not watched).'));
  if (s.segmentBySegmentDrawing !== true || s.dateInstrumentLabelled !== true) issues.push(warn('map_final_shape_only','Border drawn one named segment at a time with date and instrument labelled, not final shape only (n=1, not watched).'));
  if (s.familiarSpanTransplant !== true || s.constraintCauseShown !== true) issues.push(warn('map_no_transplant_constraint','Pair the transplant with a two-sided constraint diagram before history beats (n=1, not watched).'));
  if (s.affectedAbsentParties !== true) issues.push(warn('map_absent_parties_missing','Name who was affected but not at the table (n=1, not watched).'));
  return { issues };
}
// YT English That Sticks Daily
export function minimalPairQuizAudit(input: { answerWithheldDuringPick?: boolean; mouthShapeCuesShown?: boolean; sayBothProductionBeat?: boolean; seriesNumberingConsistent?: boolean }) {
  const s = snap(input, ['answerWithheldDuringPick','mouthShapeCuesShown','sayBothProductionBeat','seriesNumberingConsistent']); if (!s) return corrupt('Minimal pair quiz');
  const issues: SweepIssue[] = [];
  if (s.answerWithheldDuringPick !== true) issues.push(warn('pair_answer_leaked','Pick window silent of the answer in captions and audio (n=1, not watched).'));
  if (s.mouthShapeCuesShown !== true) issues.push(warn('pair_no_mouth_cues','Mouth-shape/IPA cues at the reveal (n=1, not watched).'));
  if (s.sayBothProductionBeat !== true) issues.push(warn('pair_no_production','Close by saying both words aloud (n=1, not watched).'));
  if (s.seriesNumberingConsistent !== true) issues.push(warn('pair_numbering_drift','Series numbering consistent across the batch (n=1, not watched).'));
  return { issues };
}
// Readings awe
export function aweSmallSelfAudit(input: { trueScaleCueEarly?: boolean; largerWholeNamed?: boolean; selfCongratulatoryCtaAfterVastness?: boolean; fabricatedScale?: boolean; threatFootageForSales?: boolean }) {
  const s = snap(input, ['trueScaleCueEarly','largerWholeNamed','selfCongratulatoryCtaAfterVastness','fabricatedScale','threatFootageForSales']); if (!s) return corrupt('Awe');
  const issues: SweepIssue[] = [];
  if (s.fabricatedScale === true || s.threatFootageForSales === true) issues.push(fail('awe_manufactured','No fabricated scale and no disaster/threat footage manufacturing awe for a sales ask (transfer hypothesis).'));
  if (s.trueScaleCueEarly !== true) issues.push(warn('awe_no_scale_cue','Awe needs one true scale-establishing shot or number early (transfer hypothesis).'));
  if (s.largerWholeNamed !== true) issues.push(warn('awe_no_larger_whole','Name the larger whole the viewer belongs to before the prosocial/share ask (transfer hypothesis).'));
  if (s.selfCongratulatoryCtaAfterVastness === true) issues.push(warn('awe_self_cta','No self-congratulatory CTA immediately after the vastness beat (transfer hypothesis).'));
  return { issues };
}
// Readings goal-gradient + endowed progress (merged)
export function progressDisplayAudit(input: { itemCount?: number; midpointPayoff?: boolean; completedShownEarly?: boolean; remainingShownLate?: boolean; headStartVerifiable?: boolean; headStartAfterMidpoint?: boolean; inventedProgress?: boolean }) {
  const s = snap(input, ['itemCount','midpointPayoff','completedShownEarly','remainingShownLate','headStartVerifiable','headStartAfterMidpoint','inventedProgress']); if (!s) return corrupt('Progress display');
  const issues: SweepIssue[] = [];
  if (s.inventedProgress === true) issues.push(fail('progress_invented','No invented pre-filled progress or fake percentages; counts truthful to the actual total (transfer hypothesis).'));
  if (s.headStartAfterMidpoint === true) issues.push(warn('progress_late_freebie','Endowed credit only at the start; late freebies reverse the effect, credit viewer effort instead (transfer hypothesis).'));
  if (s.headStartVerifiable === false) issues.push(warn('progress_headstart_unverifiable','Head-start claims need a verifiable completed step with the reason on screen (transfer hypothesis).'));
  if (num(s.itemCount) && s.itemCount > 5 && s.midpointPayoff !== true) issues.push(warn('progress_flat_middle','Numbered reels over five items need a genuine midpoint sub-finish (transfer hypothesis).'));
  if (s.completedShownEarly !== true || s.remainingShownLate !== true) issues.push(warn('progress_wrong_number','Show completed count early, remaining count late — whichever number is smaller (transfer hypothesis).'));
  return { issues };
}
// Readings fresh-start
export function freshStartAudit(input: { realLandmarkTie?: boolean; followUpsPlanned?: boolean; waitCountdownCopy?: boolean }) {
  const s = snap(input, ['realLandmarkTie','followUpsPlanned','waitCountdownCopy']); if (!s) return corrupt('Fresh start');
  const issues: SweepIssue[] = [];
  if (s.realLandmarkTie !== true) issues.push(warn('freshstart_no_landmark','Fresh-start copy needs a real date/chapter tie, not evergreen dressing (transfer hypothesis).'));
  if (s.followUpsPlanned !== true) issues.push(warn('freshstart_no_followup','Landmark launch pairs with day-two and midpoint follow-ups already planned; starting is not sticking (transfer hypothesis).'));
  if (s.waitCountdownCopy === true) issues.push(warn('freshstart_wait_copy','No countdown copy telling viewers to wait instead of starting now (transfer hypothesis).'));
  return { issues };
}
// Readings identity noun
export function identityNounCtaAudit(input: { proofBeatBeforeNoun?: boolean; nounDesirable?: boolean; sensitiveTraitLabel?: boolean; liftPromised?: boolean }) {
  const s = snap(input, ['proofBeatBeforeNoun','nounDesirable','sensitiveTraitLabel','liftPromised']); if (!s) return corrupt('Identity noun CTA');
  const issues: SweepIssue[] = [];
  if (s.sensitiveTraitLabel === true) issues.push(fail('identity_sensitive_label','No identity labels tied to protected or sensitive traits (transfer hypothesis).'));
  if (s.liftPromised === true) issues.push(fail('identity_lift_promised','Never promise voting-study-sized lifts for noun CTAs (transfer hypothesis).'));
  if (s.proofBeatBeforeNoun !== true) issues.push(warn('identity_no_proof','Noun CTA only after the reel shows the behaviour that earns it (transfer hypothesis).'));
  if (s.nounDesirable !== true) issues.push(warn('identity_undesirable_noun','Noun must be one the audience plausibly wants, never mocking (transfer hypothesis).'));
  return { issues };
}
// Readings construal
export function construalSequencingAudit(input: { actionDistance?: string; whyLed?: boolean; feasibilityDetailShown?: boolean; costsKeptConcrete?: boolean; logisticsFirstForAspiration?: boolean }) {
  const s = snap(input, ['actionDistance','whyLed','feasibilityDetailShown','costsKeptConcrete','logisticsFirstForAspiration']); if (!s) return corrupt('Construal');
  const issues: SweepIssue[] = [];
  if (s.costsKeptConcrete !== true) issues.push(fail('construal_costs_abstracted','Price, effort and risk stay concrete before any commitment ask; never abstract real costs to win an easy yes (transfer hypothesis).'));
  if (s.actionDistance === 'now' && s.feasibilityDetailShown !== true) issues.push(warn('construal_now_no_how','Do-it-now CTAs lead with how, cost, time and friction removal (transfer hypothesis).'));
  if (s.actionDistance === 'distant' && (s.whyLed !== true || s.logisticsFirstForAspiration === true)) issues.push(warn('construal_distant_no_why','Distant goals lead with why and identity payoff, then bridge to one concrete first step (transfer hypothesis).'));
  return { issues };
}
// Readings mere exposure
export function signatureCueAudit(input: { cueSeconds?: number; hookSeconds?: number; identicalFullIntroRepeated?: boolean; negativeFirstImpressionTopic?: boolean }) {
  const s = snap(input, ['cueSeconds','hookSeconds','identicalFullIntroRepeated','negativeFirstImpressionTopic']); if (!s) return corrupt('Signature cue');
  const issues: SweepIssue[] = [];
  if (num(s.cueSeconds) && num(s.hookSeconds) && s.cueSeconds > s.hookSeconds) issues.push(warn('cue_longer_than_hook','Signature cue stays shorter than the hook it precedes; exposure never substitutes for a weak hook (transfer hypothesis).'));
  if (s.identicalFullIntroRepeated === true) issues.push(warn('cue_wear_out','Vary the cue across a batch; identical full intros hit the inverted-U wear-out (transfer hypothesis).'));
  if (s.negativeFirstImpressionTopic === true) issues.push(warn('cue_negative_topic','Cue reuse weakens on negative/sensitive first-impression topics (transfer hypothesis).'));
  return { issues };
}

export function sweep20261228PromptBlock(input: { niche?: string; goal?: string; buyerDetail?: string; userOverrideMode?: string }): string {
  const issues: SweepIssue[] = [];
  const s = snap(input ?? {}, ['niche','goal','buyerDetail','userOverrideMode']) ?? {};
  const niche = cleanText(s.niche, 120, 'Niche', issues).toLowerCase();
  const goal = cleanText(s.goal, 300, 'Goal', issues).toLowerCase();
  const buyerDetail = cleanText(s.buyerDetail, 1200, 'Buyer detail', issues);
  const hay = `${niche} ${goal}`;
  const rules: string[] = [
    'Progress and identity: numbered reels over five items get a midpoint sub-finish, completed count early and remaining count late, counts truthful; head-start credit only for genuinely completed steps at the start, never invented progress (transfer hypothesis); identity-noun CTA only after a proof beat, desirable noun, no sensitive-trait labels, no promised lift (transfer hypothesis); fresh-start launches tie to a real landmark with day-two/midpoint follow-ups planned, no wait-until copy (transfer hypothesis).',
    'Distance and signature: distant goals lead with why then one concrete step, do-it-now leads with how/cost/time, real costs always concrete before commitment (transfer hypothesis); one short signature cue reused with variation, shorter than the hook, never a substitute for it (transfer hypothesis); awe needs a true scale cue and a named larger whole before any prosocial ask, no fabricated scale or threat footage for sales (transfer hypothesis).',
    'Participation: one doable viewer/customer step ending in a shown completion reveal, meaning slot stated, no fake choices, safety instruction never withheld (transfer hypothesis, n=1).',
  ];
  if (/barber|salon|hair|beauty|transformation|service|style|fashion/.test(hay))
    rules.push('Barber/service: consultation beat current number, target number, occasion, close restates target vs result (n=1); style roulette locked framing, one variable per gesture, simulated variants labelled previews (n=1).');
  if (/repair|restoration|sneaker|shoe|jewell|craft|casting|mould|workshop|experience|diy|recipe/.test(hay))
    rules.push('Repair/craft: fabricated part trace, cut, visible measurement, colour-match, fit-check (n=1); sceptic comment real and legible 1.5s+, demo tests exactly that doubt on the worst subject (n=1); mould concealment until one break-open reveal, motif macro before burial (n=1).');
  if (/dental|clinic|doctor|health|product|tool|demo/.test(hay))
    rules.push('Clinic/demo: split-screen expert poses one unnamed element early, names it after function shown, analogy beside literal, B-roll licence and practitioner review recorded (n=1); cheap-tool price anchor early and checked current, visibility proof, keyword CTA only with fulfilment ready, footage rights verified (n=1).');
  if (/finance|money|invest|subscription|saving|budget/.test(hay))
    rules.push('Finance explainer: assumptions and illustrative-not-guaranteed label before compounding claims, big reframed numbers beside sticker/annualised/named multiplier (n=1, not watched); each list item assumption chips plus sensitivity line, replacement-action close (n=1, not watched).');
  if (/science|physics|space|scale|history|map|geography|border|language|pronunciation|vocabulary/.test(hay))
    rules.push('Explainers: volume-nesting ratio chain with idealisation caveat (n=1, not watched); felt inside view then outside replay of the same event with motion vectors and intervention variant (n=1, not watched); map border segment-by-segment with date/instrument, familiar-span transplant, constraint cause, affected-but-absent parties (n=1, not watched); minimal-pair hear, timed pick with answer withheld, mouth cues, say both (n=1, not watched).');
  if (buyerDetail) rules.push(`Buyer-supplied detail (only figures allowed): ${buyerDetail}`);
  else rules.push('No buyer figures supplied — keep figure-free or ask; never invent counts, prices, progress, comments, provenance or results.');
  for (const i of issues) rules.push(i.message);
  return [`Technique sweep 28 Dec 2026 (${SWEEP_20261228_EVIDENCE}):`, ...rules.map((r) => `- ${r}`), '- Human approval gate unchanged; nothing auto-publishes; licence unknown stays unknown.'].join('\n');
}
