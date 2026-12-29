/**
 * Technique sweep 2026-12-29 (TECHNIQUE_BACKLOG.md; 20 high-priority
 * entries, 20 audits). Advisory only: providerCalls 0, publishes
 * false, human approval unchanged, nothing clears a licence or
 * weakens an existing gate. Creator n=1; YouTube title/description/
 * chapter-based NOT watched (Gemini helper has no fileData input);
 * readings attributed vendor/secondary/research syntheses, transfer
 * to reels is a hypothesis. Figures only from caller/buyerDetail;
 * never fabricate. Claims, disclaimers, provenance labels truthful.
 */
import { techniqueTextWithheld } from './techniqueIntegration20261215';
export interface SweepIssue { code: string; severity: 'fail' | 'warn'; message: string }
const fail = (code: string, message: string): SweepIssue => ({ code, severity: 'fail', message });
const warn = (code: string, message: string): SweepIssue => ({ code, severity: 'warn', message });
export const SWEEP_20261229_EVIDENCE =
  'n=1 per creator technique (29 Dec 2026: Instagram sound/caption/Indian finance-fitness-food; YouTube rhythm/B-roll/story title/description/chapter-based, not watched); readings platform/caption/colour/sound attributed vendor, secondary and research syntheses, transfer to reels is a hypothesis; thresholds are working hypotheses; creator/vendor numbers are claims';
export const SWEEP_20261229_ADVISORY = Object.freeze({ advisoryOnly: true, approvalEffect: 'none', providerCalls: 0, publishes: false } as const);
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
function snap(src: unknown, keys: readonly string[]): Record<string, unknown> | null {
  if (!isRec(src)) return null; const out: Record<string, unknown> = {};
  try { for (const k of keys) out[k] = src[k]; } catch { return null; } return out;
}
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
function cleanText(v: unknown, max: number, label: string, issues: SweepIssue[]): string {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string' || v.length > max || techniqueTextWithheld(v)) {
    issues.push(fail('sweep29_text_withheld', `${label} withheld — sensitive/guarantee/injection or corrupt text is never echoed or used to steer; rewrite it. Human approval gate unchanged.`)); return '';
  } return v;
}
const corrupt = (label: string) => ({ issues: [fail('sweep29_corrupt', `${label} input corrupt — withheld.`)] });

// IG @prodby.abhay
export function bgmStemBuildAudit(input: { oneLayerPerBeat?: boolean; stemLabelledOnEntry?: boolean; finalMixUnderPicture?: boolean }) {
  const s = snap(input, ['oneLayerPerBeat','stemLabelledOnEntry','finalMixUnderPicture']); if (!s) return corrupt('BGM stem build');
  const issues: SweepIssue[] = [];
  if (s.oneLayerPerBeat !== true) issues.push(warn('stem_two_layers_one_beat','Stems enter one at a time so the viewer hears what changed (n=1).'));
  if (s.stemLabelledOnEntry !== true) issues.push(warn('stem_unlabelled','Each stem gets a label chip as it enters (n=1).'));
  if (s.finalMixUnderPicture !== true) issues.push(warn('stem_no_final_mix','Finished mix plays under final picture, not only in the build (n=1).'));
  return { issues };
}
// IG @milankmanoj
export function ambientPreLapAudit(input: { nextAmbiencePreLapped?: boolean; bgmLowPassedNotOnlyDucked?: boolean; musicStopAtNaturalBreak?: boolean }) {
  const s = snap(input, ['nextAmbiencePreLapped','bgmLowPassedNotOnlyDucked','musicStopAtNaturalBreak']); if (!s) return corrupt('Ambient pre-lap');
  const issues: SweepIssue[] = [];
  if (s.nextAmbiencePreLapped !== true) issues.push(warn('prelap_no_ambience','Next scene ambience starts 0.5-1s before its picture at location changes (n=1).'));
  if (s.bgmLowPassedNotOnlyDucked !== true) issues.push(warn('prelap_volume_only','Push BGM to the next room with low-pass, not volume duck alone (n=1).'));
  if (s.musicStopAtNaturalBreak !== true) issues.push(warn('prelap_arbitrary_stop','Music stop capped to the track natural break point (n=1).'));
  return { issues };
}
// IG @iciciprumf
export function worryGridAcronymAudit(input: { disclaimerLegibleFullDuration?: boolean; worryCellsBeforeAcronym?: number; acronymDiagonalRevealedLast?: boolean }) {
  const s = snap(input, ['disclaimerLegibleFullDuration','worryCellsBeforeAcronym','acronymDiagonalRevealedLast']); if (!s) return corrupt('Worry grid');
  const issues: SweepIssue[] = [];
  if (s.disclaimerLegibleFullDuration !== true) issues.push(fail('worry_no_disclaimer','Regulated-product reels keep the market-risk disclaimer present and legible for the full duration (n=1).'));
  if (!num(s.worryCellsBeforeAcronym) || s.worryCellsBeforeAcronym < 4) issues.push(warn('worry_acronym_early','At least four worry cells fill before acronym letters appear (n=1).'));
  if (s.acronymDiagonalRevealedLast !== true) issues.push(warn('worry_no_diagonal_payoff','Diagonal acronym revealed last in order with arrow trace payoff (n=1).'));
  return { issues };
}
// IG @nidhi_kunwarr
export function firstStipendStoryAudit(input: { ageAndStartingAmountStated?: boolean; autoDeductionBeat?: boolean; amountsLabelledCreatorAccount?: boolean; guaranteedReturnImplied?: boolean }) {
  const s = snap(input, ['ageAndStartingAmountStated','autoDeductionBeat','amountsLabelledCreatorAccount','guaranteedReturnImplied']); if (!s) return corrupt('First stipend story');
  const issues: SweepIssue[] = [];
  if (s.guaranteedReturnImplied === true) issues.push(fail('stipend_guaranteed_return','Personal SIP story never implies guaranteed returns (n=1).'));
  if (s.amountsLabelledCreatorAccount !== true) issues.push(fail('stipend_amounts_unlabelled','Personal amounts labelled as the creator account, unverified (n=1).'));
  if (s.ageAndStartingAmountStated !== true || s.autoDeductionBeat !== true) issues.push(warn('stipend_missing_beats','Story needs age, small starting amount and first-income auto-deduction beat (n=1).'));
  return { issues };
}
// IG @abvaidya
export function foreignFoodPitchAudit(input: { biteProofFirst?: boolean; marginLabelledEstimateWithBasis?: boolean; profitClaimWithoutUnitEconomics?: boolean }) {
  const s = snap(input, ['biteProofFirst','marginLabelledEstimateWithBasis','profitClaimWithoutUnitEconomics']); if (!s) return corrupt('Foreign food pitch');
  const issues: SweepIssue[] = [];
  if (s.profitClaimWithoutUnitEconomics === true || s.marginLabelledEstimateWithBasis !== true) issues.push(fail('food_margin_unbased','Every margin/profit number labelled an estimate with units/day, price and cost basis beside it (n=1).'));
  if (s.biteProofFirst !== true) issues.push(warn('food_no_bite_proof','Bite-proof shot first, then origin, price, margin stack, scale close (n=1).'));
  return { issues };
}
// IG @curly.tales
export function vendorStoryAudit(input: { setbackBeforeReveal?: boolean; dietaryVariantBeat?: boolean; dailyVolumeProof?: boolean; locationFindable?: boolean; volumeVendorStated?: boolean }) {
  const s = snap(input, ['setbackBeforeReveal','dietaryVariantBeat','dailyVolumeProof','locationFindable','volumeVendorStated']); if (!s) return corrupt('Vendor story');
  const issues: SweepIssue[] = [];
  if (s.volumeVendorStated !== true) issues.push(fail('vendor_volume_unattributed','Daily volume is the vendor stated figure, labelled as such (n=1).'));
  if (s.dailyVolumeProof !== true || s.locationFindable !== true) issues.push(warn('vendor_no_proof_location','Vendor story needs one quantified daily-volume proof and a findable location (n=1).'));
  if (s.setbackBeforeReveal !== true || s.dietaryVariantBeat !== true) issues.push(warn('vendor_missing_beats','Setback before stall reveal; dietary variant as a menu feature, not a footnote (n=1).'));
  return { issues };
}
// IG @fitandnirbhay
export function sessionOrderAudit(input: { mistakeNamedFirst2s?: boolean; onScreenMatchesCaptionOrder?: boolean; unqualifiedHealthClaim?: boolean }) {
  const s = snap(input, ['mistakeNamedFirst2s','onScreenMatchesCaptionOrder','unqualifiedHealthClaim']); if (!s) return corrupt('Session order');
  const issues: SweepIssue[] = [];
  if (s.unqualifiedHealthClaim === true) issues.push(fail('session_health_claim','Health-outcome claims need qualification (n=1).'));
  if (s.mistakeNamedFirst2s !== true) issues.push(warn('session_mistake_late','Order mistake named in the first 2 seconds (n=1).'));
  if (s.onScreenMatchesCaptionOrder !== true) issues.push(warn('session_order_mismatch','On-screen step numbers match the caption programme order exactly (n=1).'));
  return { issues };
}
// YT Shaun Notcutt (not watched)
export function convergingCrossCutAudit(input: { linesTaggedAB?: boolean; alternatingCuts?: boolean; convergenceFinalThird?: boolean; oneLineDeletable?: boolean }) {
  const s = snap(input, ['linesTaggedAB','alternatingCuts','convergenceFinalThird','oneLineDeletable']); if (!s) return corrupt('Cross-cut');
  const issues: SweepIssue[] = [];
  if (s.oneLineDeletable === true) issues.push(warn('crosscut_decorative','A line deletable without breaking the payoff is decorative alternation, not cross-cutting (n=1, not watched).'));
  if (s.linesTaggedAB !== true || s.alternatingCuts !== true) issues.push(warn('crosscut_untagged','Planner tags beats line-A/line-B with alternating cuts (n=1, not watched).'));
  if (s.convergenceFinalThird !== true) issues.push(warn('crosscut_no_convergence','Shared convergence beat lands in the final third (n=1, not watched).'));
  return { issues };
}
// YT Billy Shapiro (not watched)
export function invisibleCutAudit(input: { cutOnMotionOrOcclusion?: boolean; continuityCheckedAcrossJoin?: boolean }) {
  const s = snap(input, ['cutOnMotionOrOcclusion','continuityCheckedAcrossJoin']); if (!s) return corrupt('Invisible cut');
  const issues: SweepIssue[] = [];
  if (s.cutOnMotionOrOcclusion !== true) issues.push(warn('invisible_cut_static','Stitch takes on fast motion/occlusion so segments read as one take (n=1, not watched).'));
  if (s.continuityCheckedAcrossJoin !== true) issues.push(warn('invisible_cut_unchecked','Check subject position/scale across the join for visible jumps (n=1, not watched).'));
  return { issues };
}
// YT The Way Of Editing (not watched)
export function eyelineInsertAudit(input: { motivatingLookOrReference?: boolean; gazeDirectionMatched?: boolean }) {
  const s = snap(input, ['motivatingLookOrReference','gazeDirectionMatched']); if (!s) return corrupt('Eyeline insert');
  const issues: SweepIssue[] = [];
  if (s.motivatingLookOrReference !== true) issues.push(warn('eyeline_unmotivated_insert','Insert B-roll needs a motivating look, point or verbal reference in the preceding beat (n=1, not watched).'));
  if (s.gazeDirectionMatched !== true) issues.push(warn('eyeline_direction_mismatch','Insert matched to gaze direction (n=1, not watched).'));
  return { issues };
}
// YT RESOLVED (not watched)
export function sensoryContrastAudit(input: { modesPer30s?: number; diegeticBreathBeat?: boolean }) {
  const s = snap(input, ['modesPer30s','diegeticBreathBeat']); if (!s) return corrupt('Sensory contrast');
  const issues: SweepIssue[] = [];
  if (!num(s.modesPer30s) || s.modesPer30s < 2) issues.push(warn('sensory_one_mode','At least two contrasting sensory modes per 30s; one texture end to end flattens process reels (n=1, not watched).'));
  if (s.diegeticBreathBeat !== true) issues.push(warn('sensory_no_breath','Breath beat uses diegetic environment-interaction sound, not music alone (n=1, not watched).'));
  return { issues };
}
// YT The Filmologist (not watched)
export function informationPacingAudit(input: { churnBeats?: boolean; denseInfoLowVisualSupport?: boolean; informationShapedDefault?: boolean }) {
  const s = snap(input, ['churnBeats','denseInfoLowVisualSupport','informationShapedDefault']); if (!s) return corrupt('Information pacing');
  const issues: SweepIssue[] = [];
  if (s.churnBeats === true) issues.push(warn('pacing_churn','High cut rate with no new visual/verbal information is churn (n=1, not watched).'));
  if (s.denseInfoLowVisualSupport === true) issues.push(warn('pacing_dense_unsupported','Dense information beats need visual support, not a static frame (n=1, not watched).'));
  if (s.informationShapedDefault !== true) issues.push(warn('pacing_uniform_default','Default to information-shaped pacing over uniformly fast cuts (n=1, not watched).'));
  return { issues };
}
// YT Natasha Pierre (not watched)
export function brollLibraryAudit(input: { sameClipConsecutiveExports?: boolean; emptyCategorySlots?: boolean; leastRecentlyUsedPreferred?: boolean }) {
  const s = snap(input, ['sameClipConsecutiveExports','emptyCategorySlots','leastRecentlyUsedPreferred']); if (!s) return corrupt('B-roll library');
  const issues: SweepIssue[] = [];
  if (s.sameClipConsecutiveExports === true) issues.push(warn('library_clip_repeat','Same library clip in consecutive exports reads as stock filler (n=1, not watched).'));
  if (s.emptyCategorySlots === true) issues.push(warn('library_empty_slot','Empty library category slot prompts a one-time shoot list (n=1, not watched).'));
  if (s.leastRecentlyUsedPreferred !== true) issues.push(warn('library_no_rotation','Auto-select least-recently-used library shots with usage counts (n=1, not watched).'));
  return { issues };
}
// Readings Hexwave/YouTube Help summary
export function promiseGapAudit(input: { openingPromiseDeclared?: boolean; payoffBeatSatisfiesPromise?: boolean }) {
  const s = snap(input, ['openingPromiseDeclared','payoffBeatSatisfiesPromise']); if (!s) return corrupt('Promise gap');
  const issues: SweepIssue[] = [];
  if (s.openingPromiseDeclared !== true) issues.push(warn('promise_undeclared','Generator declares the opening promise explicitly (transfer hypothesis).'));
  if (s.payoffBeatSatisfiesPromise !== true) issues.push(warn('promise_gap','Payoff beat must satisfy the opening promise; mismatch is a satisfaction risk distinct from hook/body scores (transfer hypothesis).'));
  return { issues };
}
// Readings TikTok Operator vendor benchmarks
export function lengthTradeoffAudit(input: { scoredCompletionAndSeconds?: boolean; paddingCollapsesCompletion?: boolean }) {
  const s = snap(input, ['scoredCompletionAndSeconds','paddingCollapsesCompletion']); if (!s) return corrupt('Length tradeoff');
  const issues: SweepIssue[] = [];
  if (s.scoredCompletionAndSeconds !== true) issues.push(warn('length_single_signal','Score candidate cuts on completion % and absolute seconds plus loop potential, not duration alone (transfer hypothesis).'));
  if (s.paddingCollapsesCompletion === true) issues.push(warn('length_padding','Padding that raises seconds while collapsing completion below the length-band floor is cut (transfer hypothesis).'));
  return { issues };
}
// Readings MusubiClip/Instagram Help summary
export function textCoverageAudit(input: { textCoveragePct?: number; ceilingPct?: number; overrideWithWarning?: boolean }) {
  const s = snap(input, ['textCoveragePct','ceilingPct','overrideWithWarning']); if (!s) return corrupt('Text coverage');
  const issues: SweepIssue[] = [];
  const ceiling = num(s.ceilingPct) ? s.ceilingPct : 50;
  if (num(s.textCoveragePct) && s.textCoveragePct > ceiling && s.overrideWithWarning !== true)
    issues.push(warn('text_owns_frame','Text coverage above the internal ceiling risks recommendation eligibility; shrink title/list overlays or override with warning (transfer hypothesis).'));
  return { issues };
}
// Readings Hearing Health Foundation
export function flashCaptionAudit(input: { minDwellSeconds?: number; gapFrames?: number; repairMergeOrExtend?: boolean }) {
  const s = snap(input, ['minDwellSeconds','gapFrames','repairMergeOrExtend']); if (!s) return corrupt('Flash caption');
  const issues: SweepIssue[] = [];
  if (!num(s.minDwellSeconds) || s.minDwellSeconds < 0.83) issues.push(warn('caption_flash_dwell','Caption chunks need minimum dwell (attributed floor 5/6s) beyond the CPS band (transfer hypothesis).'));
  if (!num(s.gapFrames) || s.gapFrames < 2) issues.push(warn('caption_no_gap','At least two frames between captions so the change registers (transfer hypothesis).'));
  if (s.repairMergeOrExtend !== true) issues.push(warn('caption_flash_repair','Repair flash chunks by merging or extending into silence, never shrinking font (transfer hypothesis).'));
  return { issues };
}
// Readings Instacap vendor guide
export function hueContrastAudit(input: { hueOnlyPair?: boolean; luminanceSeparation?: boolean; strokeOrPlate?: boolean }) {
  const s = snap(input, ['hueOnlyPair','luminanceSeparation','strokeOrPlate']); if (!s) return corrupt('Hue contrast');
  const issues: SweepIssue[] = [];
  if (s.hueOnlyPair === true) issues.push(fail('hue_only_contrast','Hue-only colour pairs bleed under 4:2:0 re-encode; require luminance separation (transfer hypothesis).'));
  if (s.luminanceSeparation !== true || s.strokeOrPlate !== true) issues.push(warn('hue_no_luminance_plate','Coloured accents need luminance separation plus stroke/plate, checked subsampled (transfer hypothesis).'));
  return { issues };
}
// Readings JSM Loudness vendor guide
export function loudnessDynamicsAudit(input: { plr?: number; psr?: number; first5sWithinTarget?: boolean; monoDropChecked?: boolean }) {
  const s = snap(input, ['plr','psr','first5sWithinTarget','monoDropChecked']); if (!s) return corrupt('Loudness dynamics');
  const issues: SweepIssue[] = [];
  if (num(s.plr) && (s.plr < 8 || s.plr > 13)) issues.push(warn('loudness_plr_band','PLR outside attributed 8-13 practitioner band; validate on phone playback (transfer hypothesis).'));
  if (num(s.psr) && (s.psr < 5 || s.psr > 8)) issues.push(warn('loudness_psr_band','PSR outside attributed 5-8dB practitioner band (transfer hypothesis).'));
  if (s.first5sWithinTarget !== true) issues.push(warn('loudness_slow_open','First-5-seconds short-term loudness near target; quiet builds lose the swipe (transfer hypothesis).'));
  if (s.monoDropChecked !== true) issues.push(warn('loudness_mono_unchecked','Check mono-sum level drop so a wide stereo hook survives phone speakers (transfer hypothesis).'));
  return { issues };
}
// Readings UPF/Rodero summary
export function speechRateBudgetAudit(input: { wordsPerMinute?: number; denseSegment?: boolean; detailMovedOnScreen?: boolean }) {
  const s = snap(input, ['wordsPerMinute','denseSegment','detailMovedOnScreen']); if (!s) return corrupt('Speech rate budget');
  const issues: SweepIssue[] = [];
  if (num(s.wordsPerMinute) && s.wordsPerMinute > 210 && s.denseSegment === true)
    issues.push(warn('speech_fast_dense','Fast plus dense overloads listeners; split the claim, slow locally, or move detail on screen (transfer hypothesis).'));
  if (num(s.wordsPerMinute) && s.wordsPerMinute < 140) issues.push(warn('speech_too_slow','Very slow delivery loses dynamism; moderate dynamic band preferred (transfer hypothesis).'));
  if (s.denseSegment === true && s.detailMovedOnScreen !== true && num(s.wordsPerMinute) && s.wordsPerMinute > 190)
    issues.push(warn('speech_density_unrelieved','Dense segment above the moderate band needs on-screen detail relief (transfer hypothesis).'));
  return { issues };
}

export function sweep20261229PromptBlock(input: { niche?: string; goal?: string; buyerDetail?: string; userOverrideMode?: string }): string {
  const issues: SweepIssue[] = [];
  const s = snap(input ?? {}, ['niche','goal','buyerDetail','userOverrideMode']) ?? {};
  const niche = cleanText(s.niche, 120, 'Niche', issues).toLowerCase();
  const goal = cleanText(s.goal, 300, 'Goal', issues).toLowerCase();
  const buyerDetail = cleanText(s.buyerDetail, 1200, 'Buyer detail', issues);
  const hay = `${niche} ${goal}`;
  const rules: string[] = [
    'Promise and length: declare the opening promise and the payoff beat that satisfies it, mismatch is a satisfaction risk (transfer hypothesis); score length on completion % and absolute seconds plus loop potential, never pad seconds by collapsing completion (transfer hypothesis).',
    'Captions and text: text never owns the majority of the frame, shrink title/list overlays first (transfer hypothesis); caption chunks minimum dwell and a visible gap, repair flash chunks by merging/extending never shrinking font (transfer hypothesis); coloured text needs luminance separation plus stroke/plate, hue-only pairs bleed on re-encode (transfer hypothesis).',
    'Sound and speech: first-5-seconds loudness near target, PLR/PSR in attributed practitioner bands, mono drop checked (transfer hypothesis); speech rate budgeted against information density, fast+dense split or relieved on screen (transfer hypothesis).',
    'Rhythm and B-roll: cross-cut lines converge in the final third, no deletable line (n=1, not watched); stitch takes on motion/occlusion with continuity check (n=1, not watched); inserts motivated by look/point/reference (n=1, not watched); two sensory modes per 30s with a diegetic breath beat (n=1, not watched); information-shaped pacing default, no churn beats (n=1, not watched); evergreen B-roll library rotates least-recently-used, no consecutive-export repeats (n=1, not watched).',
  ];
  if (/music|sound|producer|score|audio|travel|nature|location/.test(hay))
    rules.push('Sound formats: BGM stems enter one at a time, labelled, final mix under picture (n=1); next-scene ambience pre-laps the cut with BGM low-passed to the next room, stop at natural break (n=1).');
  if (/finance|money|invest|sip|mutual|insurance/.test(hay))
    rules.push('Indian finance: worry-grid diagonal acronym revealed last, disclaimer legible full duration (n=1); first-stipend story age, starting amount, auto-deduction, amounts labelled creator account, no guaranteed-return implication (n=1).');
  if (/food|restaurant|stall|vendor|cafe|business|fitness|gym|workout|trainer/.test(hay))
    rules.push('Food/fitness: foreign-item pitch bite-proof, origin, price, margin estimate with unit-economics basis, scale close (n=1); vendor arc setback, dietary-variant feature, vendor-stated daily volume, findable location (n=1); session-order mistake in 2s, on-screen numbers match caption programme, health claims qualified (n=1).');
  if (buyerDetail) rules.push(`Buyer-supplied detail (only figures allowed): ${buyerDetail}`);
  else rules.push('No buyer figures supplied — keep figure-free or ask; never invent counts, prices, margins, volumes, progress or results.');
  for (const i of issues) rules.push(i.message);
  return [`Technique sweep 29 Dec 2026 (${SWEEP_20261229_EVIDENCE}):`, ...rules.map((r) => `- ${r}`), '- Human approval gate unchanged; nothing auto-publishes; licence unknown stays unknown.'].join('\n');
}
