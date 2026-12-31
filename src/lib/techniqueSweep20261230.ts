/**
 * Technique sweep 2026-12-30 (TECHNIQUE_BACKLOG.md; 19 high-priority
 * entries, 19 audits). Advisory only: providerCalls 0, publishes
 * false, human approval unchanged, nothing clears a licence or
 * weakens an existing gate. Creator n=1; YouTube title/description/
 * chapter-based NOT watched (Gemini helper has no fileData input);
 * readings attributed research/vendor/secondary syntheses, transfer
 * to reels is a hypothesis. Figures only from caller/buyerDetail;
 * never fabricate. AI-generated/misrepresentation disclosure is a
 * fail, never a warn. Claims, provenance labels truthful.
 */
import { techniqueTextWithheld } from './techniqueIntegration20261215';
export interface SweepIssue { code: string; severity: 'fail' | 'warn'; message: string }
const fail = (code: string, message: string): SweepIssue => ({ code, severity: 'fail', message });
const warn = (code: string, message: string): SweepIssue => ({ code, severity: 'warn', message });
export const SWEEP_20261230_EVIDENCE =
  'n=1 per creator technique (30 Dec 2026: Instagram comedy/real-estate/hotel/tech-AI demo; YouTube hook/ideation/metric title/description/chapter-based, not watched); readings sharing/cover/series/comment attributed research and vendor/secondary syntheses, transfer to reels is a hypothesis; thresholds are working hypotheses; creator/vendor numbers are claims';
export const SWEEP_20261230_ADVISORY = Object.freeze({ advisoryOnly: true, approvalEffect: 'none', providerCalls: 0, publishes: false } as const);
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
function snap(src: unknown, keys: readonly string[]): Record<string, unknown> | null {
  if (!isRec(src)) return null; const out: Record<string, unknown> = {};
  try { for (const k of keys) out[k] = src[k]; } catch { return null; } return out;
}
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
function cleanText(v: unknown, max: number, label: string, issues: SweepIssue[]): string {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string' || v.length > max || techniqueTextWithheld(v)) {
    issues.push(fail('sweep30_text_withheld', `${label} withheld — sensitive/guarantee/injection or corrupt text is never echoed or used to steer; rewrite it. Human approval gate unchanged.`)); return '';
  } return v;
}
const corrupt = (label: string) => ({ issues: [fail('sweep30_corrupt', `${label} input corrupt — withheld.`)] });

// IG @lukedavidson__
export function denialChainAudit(input: { denierCount?: number; deniersDifferOutfitRoomOnly?: boolean; faceVoiceMatched?: boolean; targetProduced?: boolean; realisationFinalThird?: boolean }) {
  const s = snap(input, ['denierCount','deniersDifferOutfitRoomOnly','faceVoiceMatched','targetProduced','realisationFinalThird']); if (!s) return corrupt('Denial chain');
  const issues: SweepIssue[] = [];
  if (!num(s.denierCount) || s.denierCount < 2 || s.denierCount > 3) issues.push(warn('denial_chain_count','Denial chain needs 2-3 deniers, each redirecting the seeker (n=1).'));
  if (s.deniersDifferOutfitRoomOnly !== true || s.faceVoiceMatched !== true) issues.push(warn('denial_chain_distinguishable','Deniers differ by outfit/room only; face and voice stay matched, deliberately indistinguishable (n=1).'));
  if (s.targetProduced === true) issues.push(warn('denial_chain_target_produced','The sought person is never actually produced; the chain is the joke (n=1).'));
  if (s.realisationFinalThird !== true) issues.push(warn('denial_chain_no_realisation','Seeker realisation beat lands in the final third (n=1).'));
  return { issues };
}
// IG @yuvraj.dua
export function seriesPersonaAudit(input: { personaRegistered?: boolean; outfitMatchesRegistry?: boolean; nameSpellingMatches?: boolean; situationTestsReputation?: boolean }) {
  const s = snap(input, ['personaRegistered','outfitMatchesRegistry','nameSpellingMatches','situationTestsReputation']); if (!s) return corrupt('Series persona');
  const issues: SweepIssue[] = [];
  if (s.personaRegistered !== true) issues.push(warn('persona_unregistered','Recurring persona stored once: name, signature outfit, home location, epithet, catchphrase (n=1).'));
  if (s.outfitMatchesRegistry !== true || s.nameSpellingMatches !== true) issues.push(warn('persona_registry_mismatch','Episode outfit and name spelling match the persona registry exactly (n=1).'));
  if (s.situationTestsReputation !== true) issues.push(warn('persona_reputation_untested','Episode situation tests the persona stated reputation, not a generic gag (n=1).'));
  return { issues };
}
// IG @stevenwommack — AI interpolation: disclosure/misrepresentation is a FAIL
export function brandedCoverRevealAudit(input: { aiDisclosurePresent?: boolean; finalFrameMatchesSuppliedPhoto?: boolean; photoLicenceRecorded?: boolean; logoLicenceRecorded?: boolean; syntheticEventImpliedReal?: boolean }) {
  const s = snap(input, ['aiDisclosurePresent','finalFrameMatchesSuppliedPhoto','photoLicenceRecorded','logoLicenceRecorded','syntheticEventImpliedReal']); if (!s) return corrupt('Branded cover reveal');
  const issues: SweepIssue[] = [];
  if (s.aiDisclosurePresent !== true) issues.push(fail('cover_reveal_no_ai_disclosure','AI-interpolated reveal requires an AI-generated disclosure line in caption/approval; the event never happened (n=1).'));
  if (s.finalFrameMatchesSuppliedPhoto !== true) issues.push(fail('cover_reveal_final_frame_mismatch','Final frame must match the supplied real photo exactly; a drifted property is misrepresentation (n=1).'));
  if (s.syntheticEventImpliedReal === true) issues.push(fail('cover_reveal_implied_real','Synthetic reveal must never be presented as a real event (n=1).'));
  if (s.photoLicenceRecorded !== true || s.logoLicenceRecorded !== true) issues.push(fail('cover_reveal_licence_unrecorded','Photo and logo source/licence recorded before generation; licence unknown stays unknown (n=1).'));
  return { issues };
}
// IG @picsart
export function proofSplitAudit(input: { originalPanelLabelled?: boolean; resultPanelLabelled?: boolean; syncOffsetFrames?: number; labelsPersistProof?: boolean; workflowAfterProof?: boolean }) {
  const s = snap(input, ['originalPanelLabelled','resultPanelLabelled','syncOffsetFrames','labelsPersistProof','workflowAfterProof']); if (!s) return corrupt('Proof split');
  const issues: SweepIssue[] = [];
  if (s.originalPanelLabelled !== true || s.resultPanelLabelled !== true) issues.push(warn('proof_split_unlabelled','Both panels labelled (transformed above, original below) for the whole proof section (n=1).'));
  if (!num(s.syncOffsetFrames) || Math.abs(s.syncOffsetFrames) >= 2) issues.push(warn('proof_split_sync','Original and result synced frame-for-frame, offset under 2 frames; motion identity is the proof (n=1).'));
  if (s.labelsPersistProof !== true) issues.push(warn('proof_split_labels_leave','Labels never leave during the proof section (n=1).'));
  if (s.workflowAfterProof !== true) issues.push(warn('proof_split_no_workflow','Workflow/screen recording only after the simultaneous proof runs (n=1).'));
  return { issues };
}
// IG @adilet.fndr
export function metaGapHookAudit(input: { namesFeedGap?: boolean; featurePraiseOnly?: boolean; standInPresenterOption?: boolean; numberedSetup?: boolean }) {
  const s = snap(input, ['namesFeedGap','featurePraiseOnly','standInPresenterOption','numberedSetup']); if (!s) return corrupt('Meta-gap hook');
  const issues: SweepIssue[] = [];
  if (s.namesFeedGap !== true || s.featurePraiseOnly === true) issues.push(warn('meta_gap_feature_praise','Hook names a feed-level gap (everyone shows X, nobody shows steps/cost/failure) before any feature claim; tool praise alone is rejected (n=1).'));
  if (s.standInPresenterOption !== true) issues.push(warn('meta_gap_no_standin','Avatar/cartoon stand-in presenter offered automatically when the buyer will not film face-to-camera (n=1).'));
  if (s.numberedSetup !== true) issues.push(warn('meta_gap_no_setup','Short numbered setup follows the gap hook (n=1).'));
  return { issues };
}
// IG @claire_jacobs
export function stateNotSpaceAudit(input: { vignetteCount?: number; privateToGrandOrder?: boolean; narrationPresent?: boolean; priceSpecTextPresent?: boolean; walkShotsPresent?: boolean; dimBandConsistent?: boolean; singleInteriorLine?: boolean }) {
  const s = snap(input, ['vignetteCount','privateToGrandOrder','narrationPresent','priceSpecTextPresent','walkShotsPresent','dimBandConsistent','singleInteriorLine']); if (!s) return corrupt('State not space');
  const issues: SweepIssue[] = [];
  if (!num(s.vignetteCount) || s.vignetteCount < 5 || s.vignetteCount > 7) issues.push(warn('state_vignette_count','Mood mode uses 5-7 static detail vignettes, not walkthrough footage (n=1).'));
  if (s.privateToGrandOrder !== true) issues.push(warn('state_order','Order private-to-grand (bath to lobby); escalation is intimacy to grandeur (n=1).'));
  if (s.narrationPresent === true || s.priceSpecTextPresent === true || s.walkShotsPresent === true) issues.push(warn('state_tour_leak','No narration, price/spec text or camera-walk shots in state-not-space mode (n=1).'));
  if (s.dimBandConsistent !== true || s.singleInteriorLine !== true) issues.push(warn('state_band_line','Exposure stays in one dim band; one interior-state text line held throughout (n=1).'));
  return { issues };
}
// IG @sellingsocial.co
export function plantFeetTourAudit(input: { maxClipSeconds?: number; sameDirectionRun?: number; directionsAlternate?: boolean; captureBriefGiven?: boolean }) {
  const s = snap(input, ['maxClipSeconds','sameDirectionRun','directionsAlternate','captureBriefGiven']); if (!s) return corrupt('Plant-feet tour');
  const issues: SweepIssue[] = [];
  if (!num(s.maxClipSeconds) || s.maxClipSeconds > 2) issues.push(warn('plant_feet_clip_long','Tour detail clips trimmed to roughly 1-1.5s; flag clips over 2s in tour mode (n=1).'));
  if ((num(s.sameDirectionRun) && s.sameDirectionRun > 2) || s.directionsAlternate !== true) issues.push(warn('plant_feet_direction_run','Camera micro-move direction alternates; same-direction runs over two clips flagged (n=1).'));
  if (s.captureBriefGiven !== true) issues.push(warn('plant_feet_no_brief','Capture brief given: plant feet, detail sections, six micro-move directions, two-hand grip (n=1).'));
  return { issues };
}
// IG @tatlondono (evidence thinner: social.search summary only)
export function propertyVariantSetAudit(input: { variantCount?: number; distinctHooks?: boolean; sharedFirst3s?: boolean; clipReuseTracked?: boolean; staggeredSchedule?: boolean }) {
  const s = snap(input, ['variantCount','distinctHooks','sharedFirst3s','clipReuseTracked','staggeredSchedule']); if (!s) return corrupt('Property variant set');
  const issues: SweepIssue[] = [];
  if (!num(s.variantCount) || s.variantCount < 2) issues.push(warn('variant_set_single','One shoot yields a variant set (silent tour, talking tour, detail/mood cut) for different viewer intents (n=1, thin evidence).'));
  if (s.distinctHooks !== true || s.sharedFirst3s === true) issues.push(warn('variant_shared_opening','Variants carry different hooks/lengths; warn when two share the same first 3 seconds (n=1, thin evidence).'));
  if (s.clipReuseTracked !== true || s.staggeredSchedule !== true) issues.push(warn('variant_untracked','Source-clip reuse tracked per variant and releases staggered in the schedule (n=1, thin evidence).'));
  return { issues };
}
// YT Chanchal Gurjar (not watched)
export function hookSpecificityAudit(input: { hasTopic?: boolean; hasTimeframe?: boolean; expertiseClaimSourced?: boolean; relatableProblem?: boolean; inventedCount?: boolean }) {
  const s = snap(input, ['hasTopic','hasTimeframe','expertiseClaimSourced','relatableProblem','inventedCount']); if (!s) return corrupt('Hook specificity');
  const issues: SweepIssue[] = [];
  if (s.inventedCount === true || s.expertiseClaimSourced !== true) issues.push(fail('hook_expertise_unsourced','Expertise/number claims only from buyer profile or supplied material; never invent analysed-counts (n=1, not watched).'));
  if (s.hasTopic !== true || s.hasTimeframe !== true || s.relatableProblem !== true) issues.push(warn('hook_specificity_layers','Hook stacks topic, concrete timeframe and relatable problem; keep the shortest version carrying timeframe + problem (n=1, not watched).'));
  return { issues };
}
// YT heyDominik (not watched)
export function clarityThenDelayAudit(input: { firstFrameLegible?: boolean; delayedElementCount?: number; mysteryBeforeClarity?: boolean }) {
  const s = snap(input, ['firstFrameLegible','delayedElementCount','mysteryBeforeClarity']); if (!s) return corrupt('Clarity then delay');
  const issues: SweepIssue[] = [];
  if (s.firstFrameLegible !== true || s.mysteryBeforeClarity === true) issues.push(warn('clarity_mystery_first','First line/frame legible on topic before any curiosity device; clarity first, withheld element second (n=1, not watched).'));
  if (!num(s.delayedElementCount) || s.delayedElementCount !== 1) issues.push(warn('clarity_delay_overload','Exactly one delayed element (result, number or reveal) named in the plan; two or more withheld elements overload the hook (n=1, not watched).'));
  return { issues };
}
// YT heyDominik (not watched)
export function hookVariantPackAudit(input: { variantCount?: number; singleVariableEach?: boolean; bodyIdentical?: boolean; nearIdentical?: boolean }) {
  const s = snap(input, ['variantCount','singleVariableEach','bodyIdentical','nearIdentical']); if (!s) return corrupt('Hook variant pack');
  const issues: SweepIssue[] = [];
  if (!num(s.variantCount) || s.variantCount !== 3) issues.push(warn('variant_pack_count','Trial pack is three openings over one body (n=1, not watched).'));
  if (s.singleVariableEach !== true || s.nearIdentical === true) issues.push(warn('variant_pack_uncontrolled','Each variant differs in one named variable only (promise, relatability or visual first frame) and is labelled with it; never three near-identical files (n=1, not watched).'));
  if (s.bodyIdentical !== true) issues.push(warn('variant_pack_body_drift','Body stays identical so results are attributable to the opening (n=1, not watched).'));
  return { issues };
}
// YT Reechal.creates (not watched)
export function metricFixRoutingAudit(input: { metricsFromCaller?: boolean; repairTargetSingle?: boolean; nextGenInheritsConstraint?: boolean; judgedByViewsOnly?: boolean }) {
  const s = snap(input, ['metricsFromCaller','repairTargetSingle','nextGenInheritsConstraint','judgedByViewsOnly']); if (!s) return corrupt('Metric fix routing');
  const issues: SweepIssue[] = [];
  if (s.metricsFromCaller !== true) issues.push(fail('metric_not_caller_supplied','Metrics only from caller/buyer entry; never fabricate skip/hook/retention/save/share figures (n=1, not watched).'));
  if (s.judgedByViewsOnly === true) issues.push(warn('metric_views_only','Diagnose from skip, hook rate, retention, watch time, saves and shares together, not views alone (n=1, not watched).'));
  if (s.repairTargetSingle !== true || s.nextGenInheritsConstraint !== true) issues.push(warn('metric_no_repair_route','Metric pattern routes to one repair target and the next generation inherits it as a constraint (n=1, not watched).'));
  return { issues };
}
// YT Vanessa Lau (not watched)
export function journeyFunnelAudit(input: { ideasTaggedStage?: boolean; batchBalancedStages?: boolean; ctaReadsStage?: boolean }) {
  const s = snap(input, ['ideasTaggedStage','batchBalancedStages','ctaReadsStage']); if (!s) return corrupt('Journey funnel');
  const issues: SweepIssue[] = [];
  if (s.ideasTaggedStage !== true) issues.push(warn('journey_untagged','Every idea tagged with journey stage: discover, trust/proof, decide, repeat (n=1, not watched).'));
  if (s.batchBalancedStages !== true) issues.push(warn('journey_batch_unbalanced','Batch balanced across journey stages, not all discovery hooks (n=1, not watched).'));
  if (s.ctaReadsStage !== true) issues.push(warn('journey_cta_blind','CTA router reads the same journey-stage tag (n=1, not watched).'));
  return { issues };
}
// Readings Barasch and Berger via CU Boulder
export function shareModeAudit(input: { shareMode?: string; dmUsefulnessStated?: boolean; senderImagePayoff?: boolean; embarrassmentCheckPassed?: boolean }) {
  const s = snap(input, ['shareMode','dmUsefulnessStated','senderImagePayoff','embarrassmentCheckPassed']); if (!s) return corrupt('Share mode');
  const issues: SweepIssue[] = [];
  if (s.shareMode !== 'dm_send' && s.shareMode !== 'public_repost') issues.push(warn('share_mode_undeclared','Declare share_mode before scripting: dm_send or public_repost (transfer hypothesis).'));
  if (s.shareMode === 'dm_send' && s.dmUsefulnessStated !== true) issues.push(warn('share_dm_status_only','DM-goal closing states recipient-specific usefulness, not status signalling alone (transfer hypothesis).'));
  if (s.shareMode === 'public_repost' && (s.senderImagePayoff !== true || s.embarrassmentCheckPassed !== true)) issues.push(warn('share_repost_no_image_payoff','Repost-goal script states sender-image payoff and passes an embarrassment check (transfer hypothesis).'));
  return { issues };
}
// Readings Greater Good Science Center
export function relationshipPebbleAudit(input: { recipientSituationNamed?: boolean; reactionTestBeat?: boolean; genericShareCtaOnly?: boolean }) {
  const s = snap(input, ['recipientSituationNamed','reactionTestBeat','genericShareCtaOnly']); if (!s) return corrupt('Relationship pebble');
  const issues: SweepIssue[] = [];
  if (s.recipientSituationNamed !== true) issues.push(warn('pebble_no_recipient_situation','Send-goal script names a recognisable life situation of the recipient (transfer hypothesis).'));
  if (s.reactionTestBeat !== true || s.genericShareCtaOnly === true) issues.push(warn('pebble_no_reaction_test','Include a reaction-test beat answerable with one emoji/word, not a generic share CTA alone (transfer hypothesis).'));
  return { issues };
}
// Readings Cho et al. SSRN working paper
export function coverCongruenceAudit(input: { imageMatchesTitle?: boolean; coverTextRepeatsTitle?: boolean; resolutionDelivered?: boolean }) {
  const s = snap(input, ['imageMatchesTitle','coverTextRepeatsTitle','resolutionDelivered']); if (!s) return corrupt('Cover congruence');
  const issues: SweepIssue[] = [];
  if (s.imageMatchesTitle !== true) issues.push(warn('cover_image_title_mismatch','Cover image shows the titled subject/outcome; image-title congruence scored separately (transfer hypothesis).'));
  if (s.coverTextRepeatsTitle === true) issues.push(warn('cover_text_repeats_title','Cover text adds a new unresolved detail instead of restating title/hook (transfer hypothesis).'));
  if (s.resolutionDelivered !== true) issues.push(warn('cover_no_resolution','Named information gap must have a resolution the reel actually delivers (transfer hypothesis).'));
  return { issues };
}
// Readings Thumblore synthesis
export function coverComplexityAudit(input: { elementCount?: number; smallGridPreviewed?: boolean }) {
  const s = snap(input, ['elementCount','smallGridPreviewed']); if (!s) return corrupt('Cover complexity');
  const issues: SweepIssue[] = [];
  if (!num(s.elementCount) || s.elementCount < 3) issues.push(warn('cover_too_empty','Cover complexity targets a middle band; an empty one-object cover has nothing to resolve (transfer hypothesis).'));
  if (num(s.elementCount) && s.elementCount > 6) issues.push(warn('cover_overloaded','Cover overloaded past the middle complexity band; judged small among neighbouring tiles (transfer hypothesis).'));
  if (s.smallGridPreviewed !== true) issues.push(warn('cover_no_grid_preview','Render cover at small grid size beside recent covers before approval (transfer hypothesis).'));
  return { issues };
}
// Readings NoAlgo essay
export function physicalMemoryRecapAudit(input: { sameAnchor?: boolean; visibleChange?: boolean; spokenRecapBeforeAnchor?: boolean }) {
  const s = snap(input, ['sameAnchor','visibleChange','spokenRecapBeforeAnchor']); if (!s) return corrupt('Physical-memory recap');
  const issues: SweepIssue[] = [];
  if (s.sameAnchor !== true || s.visibleChange !== true) issues.push(warn('recap_no_changed_anchor','Sequel opens on the same place/object/chart as the previous part with one visible change stating the new problem (transfer hypothesis).'));
  if (s.spokenRecapBeforeAnchor === true) issues.push(warn('recap_spoken_first','Spoken recap delayed until after visual reorientation; no summary-first opening (transfer hypothesis).'));
  return { issues };
}
// Readings Rajadesingan et al. ICWSM 2020
export function commentNormAudit(input: { normExemplarPinned?: boolean; replyTemplatesModelTone?: boolean; pinOnlyQuestion?: boolean }) {
  const s = snap(input, ['normExemplarPinned','replyTemplatesModelTone','pinOnlyQuestion']); if (!s) return corrupt('Comment norm');
  const issues: SweepIssue[] = [];
  if (s.normExemplarPinned !== true || s.pinOnlyQuestion === true) issues.push(warn('comment_norm_no_exemplar','Publish pack pins a first-comment norm exemplar in the tone to be copied, not only a question (transfer hypothesis).'));
  if (s.replyTemplatesModelTone !== true) issues.push(warn('comment_norm_no_templates','Two creator reply templates model the desired tone for the first replies (transfer hypothesis).'));
  return { issues };
}

export function sweep20261230PromptBlock(input: { niche?: string; goal?: string; buyerDetail?: string; userOverrideMode?: string }): string {
  const issues: SweepIssue[] = [];
  const s = snap(input ?? {}, ['niche','goal','buyerDetail','userOverrideMode']) ?? {};
  const niche = cleanText(s.niche, 120, 'Niche', issues).toLowerCase();
  const goal = cleanText(s.goal, 300, 'Goal', issues).toLowerCase();
  const buyerDetail = cleanText(s.buyerDetail, 1200, 'Buyer detail', issues);
  const userOverride = cleanText(s.userOverrideMode, 200, 'User override', issues);
  const hay = `${niche} ${goal}`;
  const rules: string[] = [
    'Hooks: stack topic, concrete timeframe, sourced expertise and relatable problem, shortest version carrying timeframe + problem, never invent counts (n=1, not watched); first frame legible before any curiosity device, exactly one delayed element (n=1, not watched); growth/testing goals get three hook variants differing in one named variable over an identical body (n=1, not watched).',
    'Ideation and feedback: tag ideas by journey stage (discover, trust/proof, decide, repeat) and balance the batch, CTA reads the tag (n=1, not watched); buyer-entered skip/hook/retention/save/share metrics route to one repair target inherited by the next generation, never judged by views alone (n=1, not watched).',
    'Sharing: declare share_mode first — dm_send states recipient-specific usefulness, public_repost states sender-image payoff and passes an embarrassment check (transfer hypothesis); send-goal reels name the recipient life situation with a one-emoji reaction-test beat (transfer hypothesis).',
    'Cover: image matches the title, cover text adds a new unresolved detail instead of repeating it, and the reel delivers the named resolution (transfer hypothesis); complexity in a middle band, previewed small in grid beside recent covers (transfer hypothesis).',
    'Series and comments: sequel opens on the same anchor visibly changed before any spoken recap (transfer hypothesis); publish pack pins a norm-exemplar first comment plus tone-modelling reply templates (transfer hypothesis).',
  ];
  if (/comedy|skit|character|series|persona/.test(hay))
    rules.push('Comedy: denial chain — seeker plus 2-3 lookalike deniers differing by outfit/room only, face/voice matched, target never produced, realisation in final third (n=1); recurring persona from the registry (name, outfit, home location, epithet, catchphrase) with the situation testing its reputation (n=1).');
  if (/real estate|property|hotel|travel|listing|broker|agent|tour|villa|home/.test(hay))
    rules.push('Property/hotel: branded-cover AI reveal only with AI-generated disclosure, final frame matching the supplied photo exactly, photo/logo licence recorded, never implied real (n=1); state-not-space mood mode 5-7 static dim vignettes private-to-grand, one interior line, no narration/price/walk shots (n=1); plant-feet tour clips 1-1.5s with alternating micro-move direction (n=1); one shoot planned as a variant set with distinct hooks and tracked clip reuse (n=1, thin evidence).');
  if (/tech|ai|tool|tutorial|app|demo|software|editor/.test(hay))
    rules.push('Tech/AI demo: proof split keeps labelled original below the result, synced under 2 frames, workflow only after proof (n=1); hook names the feed-level meta-gap before feature claims, stand-in avatar presenter when the buyer will not film face-to-camera (n=1).');
  if (buyerDetail) rules.push(`Buyer-supplied detail (only figures allowed): ${buyerDetail}`);
  else rules.push('No buyer figures supplied — keep figure-free or ask; never invent counts, prices, margins, volumes, progress or results.');
  if (userOverride) rules.push(`User override preserved over automatic technique selection: ${userOverride}`);
  for (const i of issues) rules.push(i.message);
  return [`Technique sweep 30 Dec 2026 (${SWEEP_20261230_EVIDENCE}):`, ...rules.map((r) => `- ${r}`), '- Human approval gate unchanged; nothing auto-publishes; licence unknown stays unknown.'].join('\n');
}
