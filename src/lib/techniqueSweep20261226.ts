/**
 * Technique sweep 2026-12-26 integration (TECHNIQUE_BACKLOG.md;
 * 21 entries merged to 18 audits). Advisory audits + prompt rules
 * only: providerCalls 0, publishes false, human approval unchanged,
 * nothing clears a licence or weakens an existing gate. Creator
 * techniques n=1; YouTube entries title/description/chapter-based,
 * NOT watched (Gemini helper has no fileData input); readings
 * vendor syntheses / theses / meta-analyses in other contexts,
 * transfer to reels is a hypothesis; thresholds are working
 * hypotheses. Figures only from caller/buyerDetail; never fabricate
 * counts, weights, prices, testimonials or scarcity.
 */
import { techniqueTextWithheld } from './techniqueIntegration20261215';

export interface SweepIssue { code: string; severity: 'fail' | 'warn'; message: string }
const fail = (code: string, message: string): SweepIssue => ({ code, severity: 'fail', message });
const warn = (code: string, message: string): SweepIssue => ({ code, severity: 'warn', message });
export const SWEEP_20261226_EVIDENCE =
  'n=1 per creator technique (26 Dec 2026 sweep: Instagram craft/factory/local-service; YouTube UGC-ads/screen-demo/talking-head title/description/chapter-based, not watched); readings social-proof/pricing/authenticity vendor syntheses, theses and meta-analyses in web/lab contexts, transfer to reels is a hypothesis; thresholds are working hypotheses; creator/vendor numbers are claims';
export const SWEEP_20261226_ADVISORY = Object.freeze({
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
    issues.push(fail('sweep26_text_withheld',
      `${label} withheld — sensitive/guarantee/injection or corrupt text is never echoed or used to steer; rewrite it. Human approval gate unchanged.`));
    return '';
  }
  return v;
}

// IG @sanda.krasta: one-tool constraint hook
export function oneToolConstraintAudit(input: {
  repeatedGesture?: boolean; constraintInHook?: boolean; opensWithToolInventory?: boolean;
  cutsOnRepetition?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['repeatedGesture', 'constraintInHook', 'opensWithToolInventory', 'cutsOnRepetition']);
  if (!s) return { issues: [fail('sweep26_corrupt', 'One-tool input corrupt — withheld.')] };
  if (s.repeatedGesture === true && s.constraintInHook !== true)
    issues.push(warn('craft_constraint_not_hooked', 'Name the single-tool/single-gesture constraint in the opening line; the constraint is the hook (n=1).'));
  if (s.opensWithToolInventory === true)
    issues.push(warn('craft_tool_inventory_open', 'Do not open a craft reel with tool inventory when a constraint hook exists (n=1).'));
  if (s.repeatedGesture === true && s.cutsOnRepetition !== true)
    issues.push(warn('craft_repetition_not_progress', 'Cut on each repetition as a visible progress beat (n=1).'));
  return { issues };
}

// IG @floriangadsby: batch-count board
export function batchCountBoardAudit(input: {
  identicalUnitCount?: number; countInHook?: boolean; endsOnFullBatch?: boolean;
  countFromFootageOrBuyer?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['identicalUnitCount', 'countInHook', 'endsOnFullBatch', 'countFromFootageOrBuyer']);
  if (!s) return { issues: [fail('sweep26_corrupt', 'Batch-count input corrupt — withheld.')] };
  if (num(s.identicalUnitCount) && s.identicalUnitCount >= 10) {
    if (s.countInHook !== true) issues.push(warn('batch_count_hidden', 'Batch footage: surface the unit count in the first caption/hook; volume is the spectacle (n=1).'));
    if (s.endsOnFullBatch !== true) issues.push(warn('batch_no_full_board', 'End on the full-batch wide shot, not a single unit (n=1).'));
    if (s.countFromFootageOrBuyer !== true) issues.push(fail('batch_count_invented', 'Unit count must come from footage/buyer, never invented (n=1).'));
  }
  return { issues };
}

// IG @jmd.jwellers_ + @govindcraftverse: quantified proof bookends
export function quantifiedProofBookendsAudit(input: {
  finishedHeroFirstSec?: number; inputValueBeforeIrreversible?: boolean;
  proofNumberOnScreen?: boolean; proofOnlyInCaption?: boolean; valuesFromFootageOrBuyer?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['finishedHeroFirstSec', 'inputValueBeforeIrreversible', 'proofNumberOnScreen', 'proofOnlyInCaption', 'valuesFromFootageOrBuyer']);
  if (!s) return { issues: [fail('sweep26_corrupt', 'Proof-bookends input corrupt — withheld.')] };
  if (!num(s.finishedHeroFirstSec) || s.finishedHeroFirstSec > 1)
    issues.push(warn('craft_no_finished_first', 'High-value craft: finished-hero frame within the first second, then process (n=1).'));
  if (s.inputValueBeforeIrreversible !== true)
    issues.push(warn('craft_no_value_at_risk', 'Quantified input (weight/price/quantity) before the first irreversible step — melt, cut, pour (n=1).'));
  if (s.proofNumberOnScreen !== true || s.proofOnlyInCaption === true)
    issues.push(warn('craft_proof_not_on_screen', 'Closing proof number (weight/price/dimension) on screen, not only in caption text (n=1).'));
  if (s.valuesFromFootageOrBuyer !== true)
    issues.push(fail('craft_values_invented', 'Weights/prices only from footage/buyer; never invent a proof figure (n=1).'));
  return { issues };
}

// IG @desijourneyofficial: colour-pour money shot
export function colourPourMoneyShotAudit(input: {
  opensOnGreyWide?: boolean; colourContrastShotExists?: boolean; colourShotStartSec?: number;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['opensOnGreyWide', 'colourContrastShotExists', 'colourShotStartSec']);
  if (!s) return { issues: [fail('sweep26_corrupt', 'Colour-pour input corrupt — withheld.')] };
  if (s.colourContrastShotExists === true && (!num(s.colourShotStartSec) || s.colourShotStartSec > 2))
    issues.push(warn('factory_colour_shot_late', 'Highest colour-contrast shot (saturated pour, glowing metal, dyed material) belongs in the first 2 seconds (n=1).'));
  if (s.opensOnGreyWide === true && s.colourContrastShotExists === true)
    issues.push(warn('factory_grey_open', 'Do not open process reels on grey machinery wide when a colour-contrast shot exists later (n=1).'));
  return { issues };
}

// IG @foodiee_sahab: reverse trace
export function reverseTraceAudit(input: {
  finishedMoreRecognisable?: boolean; opensOnFinished?: boolean;
  backwardJumpSignalled?: boolean; thenForwardProcess?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['finishedMoreRecognisable', 'opensOnFinished', 'backwardJumpSignalled', 'thenForwardProcess']);
  if (!s) return { issues: [fail('sweep26_corrupt', 'Reverse-trace input corrupt — withheld.')] };
  if (s.finishedMoreRecognisable === true && s.opensOnFinished !== true)
    issues.push(warn('factory_raw_first_unrecognisable', 'Finished product more recognisable than raw input: open on finished, trace back one step, then forward (n=1).'));
  if (s.opensOnFinished === true && s.backwardJumpSignalled !== true)
    issues.push(warn('factory_backward_unsignalled', 'Signal the backward jump (caption/whip) so it does not read as a continuity error (n=1).'));
  if (s.opensOnFinished === true && s.thenForwardProcess !== true)
    issues.push(warn('factory_no_forward_run', 'After the backward step, run the process forward to packaging/payoff (n=1).'));
  return { issues };
}

// IG @kungfupoker: reference-photo refusal gag
export function referenceRefusalAudit(input: {
  referenceLegibleSec?: number; doubtBeatBeforeReveal?: boolean;
  revealMatchedToReference?: boolean; referenceRightsRecorded?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['referenceLegibleSec', 'doubtBeatBeforeReveal', 'revealMatchedToReference', 'referenceRightsRecorded']);
  if (!s) return { issues: [fail('sweep26_corrupt', 'Reference-refusal input corrupt — withheld.')] };
  if (!num(s.referenceLegibleSec) || s.referenceLegibleSec < 1)
    issues.push(warn('transform_reference_illegible', 'Reference/target image legible on screen for at least 1s so viewers can judge the match (n=1).'));
  if (s.doubtBeatBeforeReveal !== true)
    issues.push(warn('transform_no_doubt_beat', 'Doubt/refusal beat before the reveal creates the gap the reveal closes (n=1).'));
  if (s.revealMatchedToReference !== true)
    issues.push(warn('transform_reveal_unmatched', 'Reveal framed to match the reference angle/composition (n=1).'));
  if (s.referenceRightsRecorded !== true)
    issues.push(fail('transform_reference_rights', 'Reference image rights recorded; licence unknown stays unknown (n=1).'));
  return { issues };
}

// IG @wd.detailing: abandonment-duration anchor
export function abandonmentAnchorAudit(input: {
  quantifiedAnchorInFirstCaption?: boolean; anchorFromCreator?: boolean; anchorInvented?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['quantifiedAnchorInFirstCaption', 'anchorFromCreator', 'anchorInvented']);
  if (!s) return { issues: [fail('sweep26_corrupt', 'Abandonment-anchor input corrupt — withheld.')] };
  if (s.anchorInvented === true)
    issues.push(fail('restoration_anchor_invented', 'Never invent years-abandoned/km/days figures; ask the creator instead (n=1).'));
  if (s.quantifiedAnchorInFirstCaption !== true)
    issues.push(warn('restoration_no_neglect_anchor', 'First caption carries a quantified neglect anchor when the creator supplies one (n=1).'));
  if (s.quantifiedAnchorInFirstCaption === true && s.anchorFromCreator !== true)
    issues.push(fail('restoration_anchor_unsourced', 'Neglect anchor must be creator-supplied (n=1).'));
  return { issues };
}

// IG @btb_kicks: owner handover frame
export function ownerHandoverAudit(input: {
  customerInFootage?: boolean; handoverOpening?: boolean; ownerRevealReaction?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['customerInFootage', 'handoverOpening', 'ownerRevealReaction']);
  if (!s) return { issues: [fail('sweep26_corrupt', 'Owner-handover input corrupt — withheld.')] };
  if (s.customerInFootage === true && s.handoverOpening !== true)
    issues.push(warn('service_no_handover', 'Service footage with a customer: open on handover-with-doubt, not process (n=1).'));
  if (s.customerInFootage === true && s.ownerRevealReaction !== true)
    issues.push(warn('service_no_recipient_reaction', 'Reveal needs the named recipient reaction shot (n=1).'));
  return { issues };
}

// YT Fraser Cottrell: villain-vs-hero + hook tradeoff (not watched)
export function villainHeroAudit(input: {
  villainIsPainNotCompetitor?: boolean; namedCompetitorWithoutEvidence?: boolean;
  proofBeatPerClaim?: boolean; hookCuriosityScore?: number; hookRelevanceScore?: number;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['villainIsPainNotCompetitor', 'namedCompetitorWithoutEvidence', 'proofBeatPerClaim', 'hookCuriosityScore', 'hookRelevanceScore']);
  if (!s) return { issues: [fail('sweep26_corrupt', 'Villain-hero input corrupt — withheld.')] };
  if (s.namedCompetitorWithoutEvidence === true)
    issues.push(fail('ad_competitor_villain', 'Villain is the pain/status quo, never a named competitor without buyer evidence (n=1, not watched).'));
  if (s.villainIsPainNotCompetitor !== true)
    issues.push(warn('ad_no_villain_hero', 'Ad script: named villain (pain) and hero (product resolving it) slots (n=1, not watched).'));
  if (s.proofBeatPerClaim !== true)
    issues.push(warn('ad_claim_without_proof', 'Every ad claim needs an on-camera proof/demo/test beat, not assertion (n=1, not watched).'));
  if (num(s.hookCuriosityScore) && num(s.hookRelevanceScore) && s.hookCuriosityScore - s.hookRelevanceScore >= 4)
    issues.push(warn('ad_clickbait_drift', 'High-curiosity hook with weak audience relevance drifts clickbait; score both separately (n=1, creator claim).'));
  return { issues };
}

// YT D2C Growth With Rahul: SCHEMA variation (not watched)
export const SCHEMA_FIELDS = ['scene', 'character', 'hook', 'evidence', 'medium', 'angle'] as const;
export function schemaVariationAudit(input: {
  changedFields?: string[]; cosmeticOnly?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['changedFields', 'cosmeticOnly']);
  if (!s) return { issues: [fail('sweep26_corrupt', 'SCHEMA input corrupt — withheld.')] };
  const changed = Array.isArray(s.changedFields)
    ? s.changedFields.filter((f): f is string => typeof f === 'string' && (SCHEMA_FIELDS as readonly string[]).includes(f))
    : [];
  if (s.cosmeticOnly === true || changed.length === 0)
    issues.push(warn('ad_variant_cosmetic_only', 'Variant differs only cosmetically (colour/font/music); change semantic fields instead (n=1, creator claim, not watched).'));
  if (changed.includes('angle'))
    issues.push(warn('ad_variant_angle_changed', 'Angle stays locked across variants; change exactly two of scene/character/hook/evidence/medium (n=1, not watched).'));
  if (changed.length > 0 && changed.length !== 2)
    issues.push(warn('ad_variant_change_count', 'Change exactly two SCHEMA letters per variant so the test stays readable (n=1, not watched).'));
  return { issues };
}

// YT Katie McCormick: qualify-in-the-hook (not watched)
export function qualifyHookAudit(input: {
  audienceQualifierInHook?: boolean; specificFrustration?: boolean;
  hookFitsAnyProduct?: boolean; scarcityFromRealOffer?: boolean; scarcityClaimed?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['audienceQualifierInHook', 'specificFrustration', 'hookFitsAnyProduct', 'scarcityFromRealOffer', 'scarcityClaimed']);
  if (!s) return { issues: [fail('sweep26_corrupt', 'Qualify-hook input corrupt — withheld.')] };
  if (s.audienceQualifierInHook !== true || s.specificFrustration !== true)
    issues.push(warn('ad_hook_unqualified', 'First 1-3s filter for the right viewer: named audience qualifier + specific frustration (n=1, not watched).'));
  if (s.hookFitsAnyProduct === true)
    issues.push(warn('ad_hook_generic', 'Hook that fits any product/audience attracts wrong-audience views (n=1, creator claim).'));
  if (s.scarcityClaimed === true && s.scarcityFromRealOffer !== true)
    issues.push(fail('ad_scarcity_invented', 'Scarcity only from buyer-supplied real offers; no invented deadlines/stock (n=1).'));
  return { issues };
}

// YT ADVIDS: animate to explain, record to prove (not watched)
export function animateExplainRecordProveAudit(input: {
  beatsClassified?: boolean; simultaneousEmphasisAnimations?: number;
  smallLabelSwapWithoutHighlight?: boolean; explainBeatRawOnly?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['beatsClassified', 'simultaneousEmphasisAnimations', 'smallLabelSwapWithoutHighlight', 'explainBeatRawOnly']);
  if (!s) return { issues: [fail('sweep26_corrupt', 'Explain/prove input corrupt — withheld.')] };
  if (s.beatsClassified !== true)
    issues.push(warn('demo_beats_unclassified', 'Classify each screen beat explain vs prove: animate/simplify to explain, raw capture to prove (n=1, vendor, not watched).'));
  if (num(s.simultaneousEmphasisAnimations) && s.simultaneousEmphasisAnimations > 1)
    issues.push(warn('demo_competing_animations', 'One animated element at a time; competing emphasis dilutes attention (n=1).'));
  if (s.smallLabelSwapWithoutHighlight === true)
    issues.push(warn('demo_change_blindness', 'Small UI label/state swap needs explicit highlight + before/after values or viewers miss it (change blindness, n=1).'));
  if (s.explainBeatRawOnly === true)
    issues.push(warn('demo_explain_raw', 'Explain beat left as raw recording; rebuild/simplify the UI graphic (n=1).'));
  return { issues };
}

// YT Increditors: one-moment demo spine (not watched)
export function oneMomentDemoAudit(input: {
  oneMomentDeclared?: boolean; zoomCount?: number; zoomsJustified?: boolean;
  cursorParkedWhenIdle?: boolean; voiceLeadsAction?: boolean; stageClean?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['oneMomentDeclared', 'zoomCount', 'zoomsJustified', 'cursorParkedWhenIdle', 'voiceLeadsAction', 'stageClean']);
  if (!s) return { issues: [fail('sweep26_corrupt', 'One-moment demo input corrupt — withheld.')] };
  if (s.oneMomentDeclared !== true)
    issues.push(warn('demo_no_one_moment', 'Declare the single moment a buyer must see; build the demo around it (n=1, not watched).'));
  if (num(s.zoomCount) && s.zoomCount > 3 && s.zoomsJustified !== true)
    issues.push(warn('demo_zoom_budget', 'Zoom budget ~2-3 per short demo, each with a reason (n=1).'));
  if (s.cursorParkedWhenIdle !== true)
    issues.push(warn('demo_cursor_wanders', 'Cursor single calm arc, click ring on actions, parked/hidden during narration-only beats (n=1).'));
  if (s.voiceLeadsAction !== true)
    issues.push(warn('demo_voice_lags', 'Narration cue starts slightly before the action it describes (n=1).'));
  if (s.stageClean !== true)
    issues.push(fail('demo_stage_dirty', 'Clean stage gate: test data, closed personal tabs, no notifications before recording (n=1).'));
  return { issues };
}

// YT Tim Slade: sensitive-information blur gate (not watched)
export function sensitiveBlurAudit(input: {
  flaggedRegions?: number; unblurredRegions?: number; blurTrackingLost?: boolean;
  overrideLogged?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['flaggedRegions', 'unblurredRegions', 'blurTrackingLost', 'overrideLogged']);
  if (!s) return { issues: [fail('sweep26_corrupt', 'Sensitive-blur input corrupt — withheld.')] };
  if (num(s.unblurredRegions) && s.unblurredRegions > 0 && s.overrideLogged !== true)
    issues.push(fail('screen_sensitive_unblurred', 'Export blocked: flagged sensitive region (email/name/account/notification/path) unblurred; override must be logged (n=1, not watched).'));
  if (s.blurTrackingLost === true && s.overrideLogged !== true)
    issues.push(fail('screen_blur_tracking_lost', 'Blur tracking lost through zoom/pan; re-track before export (n=1).'));
  if (!num(s.flaggedRegions))
    issues.push(warn('screen_no_sensitive_scan', 'Run sensitive-region scan on screen-recording ingest before editing (n=1).'));
  return { issues };
}

// Readings Tengence vendor synthesis: one quantified testimonial
export function singleTestimonialAudit(input: {
  testimonialCountPerClaim?: number; hasMetricAndTimeframe?: boolean;
  verifiedReviewCount?: number; starOverlayShown?: boolean; metricBuyerSuppliedDated?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['testimonialCountPerClaim', 'hasMetricAndTimeframe', 'verifiedReviewCount', 'starOverlayShown', 'metricBuyerSuppliedDated']);
  if (!s) return { issues: [fail('sweep26_corrupt', 'Testimonial input corrupt — withheld.')] };
  if (num(s.testimonialCountPerClaim) && s.testimonialCountPerClaim > 1)
    issues.push(warn('proof_testimonial_wall', 'One quantified testimonial per claim; extra quotes to end-card only (vendor synthesis, transfer hypothesis).'));
  if (s.hasMetricAndTimeframe !== true)
    issues.push(warn('proof_testimonial_unquantified', 'Testimonial needs baseline, endpoint and duration, not a generic quote (transfer hypothesis).'));
  if (s.starOverlayShown === true && num(s.verifiedReviewCount) && s.verifiedReviewCount < 5)
    issues.push(warn('proof_thin_review_count', 'Suppress star/count overlay below 5 verified reviews; thin counts expose weak demand (vendor claim, transfer hypothesis).'));
  if (s.metricBuyerSuppliedDated !== true)
    issues.push(fail('proof_metric_invented', 'Testimonial metric buyer-supplied and dated only, never generated (transfer hypothesis).'));
  return { issues };
}

// Readings Behavioural Science synthesis: descriptive + injunctive norm
export function descriptiveNormAudit(input: {
  crowdClaim?: boolean; viewerLikeReferenceGroup?: boolean;
  injunctiveCueSameBeat?: boolean; problemPrevalenceHook?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['crowdClaim', 'viewerLikeReferenceGroup', 'injunctiveCueSameBeat', 'problemPrevalenceHook']);
  if (!s) return { issues: [fail('sweep26_corrupt', 'Norm input corrupt — withheld.')] };
  if (s.crowdClaim === true && s.viewerLikeReferenceGroup !== true)
    issues.push(warn('norm_reference_group_missing', 'Crowd claim needs a viewer-like reference group, not generic everyone (synthesis, transfer hypothesis).'));
  if (s.crowdClaim === true && s.injunctiveCueSameBeat !== true)
    issues.push(warn('norm_no_injunctive_cue', 'Descriptive norm needs an approval/desirability cue in the same beat or it boomerangs (transfer hypothesis).'));
  if (s.problemPrevalenceHook === true && s.injunctiveCueSameBeat !== true)
    issues.push(warn('norm_boomerang_hook', 'Problem-prevalence hook with no injunctive turn licenses the bad behaviour; rewrite to desired norm (transfer hypothesis).'));
  return { issues };
}

// Readings price trio merged: left-digit router + rule of 100 + partitioned total
export function pickSavingHeadline(listPrice: number, salePrice: number): 'percent' | 'amount' | null {
  if (!num(listPrice) || !num(salePrice) || listPrice <= 0 || salePrice < 0 || salePrice >= listPrice) return null;
  const amount = listPrice - salePrice;
  const percent = (amount / listPrice) * 100;
  return percent >= amount ? 'percent' : 'amount';
}
export function pricePresentationAudit(input: {
  goal?: string; priceEnding?: string; spokenCaptionCardMatch?: boolean;
  listPrice?: number; salePrice?: number; headlineUnit?: string;
  itemised?: boolean; totalOnSameCard?: boolean; totalAtLeastAsProminent?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['goal', 'priceEnding', 'spokenCaptionCardMatch', 'listPrice', 'salePrice', 'headlineUnit', 'itemised', 'totalOnSameCard', 'totalAtLeastAsProminent']);
  if (!s) return { issues: [fail('sweep26_corrupt', 'Price input corrupt — withheld.')] };
  const goal = typeof s.goal === 'string' ? s.goal.toLowerCase() : '';
  if (/premium|coaching|consulting|luxury/.test(goal) && s.priceEnding === 'just-below')
    issues.push(warn('price_ending_positioning', '9-ending signals discount and fights premium positioning; suggest round variant for buyer approval (review, transfer hypothesis).'));
  if (s.spokenCaptionCardMatch !== true)
    issues.push(fail('price_digit_mismatch', 'Spoken, caption and card price must match digit-for-digit; never round a just-below price up in VO (transfer hypothesis).'));
  if (num(s.listPrice) && num(s.salePrice)) {
    const pick = pickSavingHeadline(s.listPrice, s.salePrice);
    if (pick && typeof s.headlineUnit === 'string' && s.headlineUnit !== pick)
      issues.push(warn('price_smaller_numeral_headline', `Headline the numerically larger saving (${pick}); keep the other unit small for honesty (rule of 100, small effects, transfer hypothesis).`));
  }
  if (s.itemised === true && (s.totalOnSameCard !== true || s.totalAtLeastAsProminent !== true))
    issues.push(fail('price_total_hidden', 'Itemised price must print the all-in total on the same card, at least as prominent as the base; no drip reveals (meta-analysis synthesis, transfer hypothesis).'));
  return { issues };
}

// Readings Kieliszewska thesis: peer-UGC polish budget
export function peerUgcPolishAudit(input: {
  format?: string; adLookCues?: number; handheldRetained?: boolean;
  beautyGradeStack?: boolean; platformNativeCaptions?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['format', 'adLookCues', 'handheldRetained', 'beautyGradeStack', 'platformNativeCaptions']);
  if (!s) return { issues: [fail('sweep26_corrupt', 'Polish-budget input corrupt — withheld.')] };
  const peer = typeof s.format === 'string' && /peer|ugc|testimonial/.test(s.format.toLowerCase());
  if (peer && num(s.adLookCues) && s.adLookCues >= 3)
    issues.push(warn('ugc_overpolished', 'Peer-UGC polish budget exceeded: polish cues commercial intent and erodes authenticity (n=1 thesis, transfer hypothesis).'));
  if (peer && s.beautyGradeStack === true)
    issues.push(warn('ugc_beauty_grade', 'No beauty-grade/LUT stack in peer-UGC mode; retain handheld framing and visible jump cuts (transfer hypothesis).'));
  if (peer && s.platformNativeCaptions !== true)
    issues.push(warn('ugc_captions_not_native', 'Platform-native caption style in peer-UGC mode (transfer hypothesis).'));
  return { issues };
}

export function sweep20261226PromptBlock(input: {
  niche?: string; goal?: string; buyerDetail?: string; userOverrideMode?: string;
}): string {
  const issues: SweepIssue[] = [];
  const s = snap(input ?? {}, ['niche', 'goal', 'buyerDetail', 'userOverrideMode']) ?? {};
  const niche = cleanText(s.niche, 120, 'Niche', issues).toLowerCase();
  const goal = cleanText(s.goal, 300, 'Goal', issues).toLowerCase();
  const buyerDetail = cleanText(s.buyerDetail, 1200, 'Buyer detail', issues);
  const hay = `${niche} ${goal}`;
  const rules: string[] = [
    'Proof/pricing: one quantified testimonial per claim (named segment + buyer metric + timeframe), suppress star/count overlays under 5 verified reviews (vendor synthesis, transfer hypothesis); crowd claims need viewer-like reference group + approval cue same beat, problem-prevalence hooks rewritten to desired norm (transfer hypothesis); offer cards headline the numerically larger saving, itemised prices always print all-in total same card at least as prominent as base, spoken/caption/card digits match (transfer hypothesis).',
    'UGC authenticity: peer-UGC/testimonial formats cap polish — handheld retained, no beauty-grade stack, platform-native captions, visible jump cuts; ad-look cues warn past budget (n=1 thesis, transfer hypothesis).',
  ];
  if (/craft|pottery|jewell|bakery|coffee|maker|handmade/.test(hay)) {
    rules.push('Craft: single-tool/single-gesture constraint is the hook, cut on each repetition (n=1); batch footage surfaces unit count in hook and ends on full-batch wide (n=1); high-value craft finished-hero first second, quantified input before irreversible step, proof number on screen at close (n=1).');
  }
  if (/factory|manufactur|process|agriculture|farm|machine/.test(hay)) {
    rules.push('Factory/process: highest colour-contrast shot in first 2s, never grey wide open when one exists (n=1); finished more recognisable than raw — open finished, signalled backward step, then forward process (n=1).');
  }
  if (/barber|salon|detailing|restoration|repair|service|transformation/.test(hay)) {
    rules.push('Transformation service: reference image legible 1s+, doubt/refusal beat, reveal matched to reference (n=1); quantified neglect anchor in first caption only when creator-supplied, ask never invent (n=1); customer footage opens handover-with-doubt and ends owner reaction (n=1).');
  }
  if (/ad|ugc|product|ecommerce|e-commerce|d2c|sales/.test(hay)) {
    rules.push('UGC ad: villain is pain/status quo never named competitor without evidence, proof beat per claim, hooks scored curiosity AND relevance (n=1, not watched); qualify in hook with audience + specific frustration, scarcity only from real buyer offer (n=1, not watched); variants change exactly two SCHEMA fields (scene/character/hook/evidence/medium), angle locked, cosmetic-only variants blocked (n=1, creator claim).');
  }
  if (/screen|tutorial|saas|demo|software|app walkthrough/.test(hay)) {
    rules.push('Screen demo: classify beats explain (animate/simplify, one element, before/after callout) vs prove (raw capture) (n=1, vendor, not watched); one-moment payoff declared, zoom budget ~2-3 justified, cursor parked when idle, voice leads action, clean stage (n=1, not watched); sensitive-region scan + tracked blur gate before export, override logged (n=1, not watched).');
  }
  if (buyerDetail) rules.push(`Buyer-supplied detail (only figures allowed): ${buyerDetail}`);
  else rules.push('No buyer figures supplied — keep figure-free or ask; never invent counts, weights, prices, testimonials, scarcity or results.');
  for (const i of issues) rules.push(i.message);
  return [
    `Technique sweep 26 Dec 2026 (${SWEEP_20261226_EVIDENCE}):`,
    ...rules.map((r) => `- ${r}`),
    '- Human approval gate unchanged; nothing auto-publishes; licence unknown stays unknown.',
  ].join('\n');
}
