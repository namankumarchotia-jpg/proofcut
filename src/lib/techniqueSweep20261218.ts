/**
 * Technique sweep 2026-12-18 integration (TECHNIQUE_BACKLOG.md;
 * high-priority subset built here). Advisory audits + prompt
 * rules only: providerCalls 0, publishes false, human approval
 * gate unchanged, nothing clears a licence or weakens an
 * existing gate. Every technique is n=1 (one creator, one
 * vendor/secondary synthesis, or description-level YouTube);
 * thresholds are working hypotheses, not validated constants.
 * Figures only from caller/buyerDetail — never invented here.
 * Screened caller text is withheld generically, never echoed.
 * Compliance items (audio rights, ASCI, disclosure) rest on
 * secondary summaries — no legal claims; verify at publish.
 */
import { techniqueTextWithheld } from './techniqueIntegration20261215';

export interface SweepIssue { code: string; severity: 'fail' | 'warn'; message: string }
const fail = (code: string, message: string): SweepIssue => ({ code, severity: 'fail', message });
const warn = (code: string, message: string): SweepIssue => ({ code, severity: 'warn', message });
export const SWEEP_20261218_EVIDENCE =
  'n=1 per technique (18 Dec 2026 sweep: Instagram listing/music/performance/language/sports, YouTube retention/ideation/ranking, readings audio-rights/disclosure/originality/rhythm); thresholds are working hypotheses, not validated constants; vendor/creator numbers are hypotheses';
export const SWEEP_20261218_ADVISORY = Object.freeze({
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
    issues.push(fail('sweep18_text_withheld',
      `${label} withheld — sensitive/guarantee/injection or corrupt text is never echoed or used to steer; rewrite it. Human approval gate unchanged.`));
    return '';
  }
  return v;
}

// --- IG: animated blueprint/floorplan spec card (@malloystudio) ---
export function blueprintSpecCardAudit(input: {
  scenes?: Array<{ text?: string; mentionsRoomOrArea?: boolean; hasSpecCard?: boolean; specSource?: string }>;
  hasUserSpecData?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['scenes', 'hasUserSpecData']);
  if (!s || !Array.isArray(s.scenes)) return { issues: [fail('sweep18_corrupt', 'Blueprint input corrupt — withheld.')] };
  s.scenes.forEach((scene, i) => {
    if (!isRec(scene)) return;
    const text = cleanText(scene.text, 300, `Scene ${i + 1} text`, issues);
    const mentions = scene.mentionsRoomOrArea === true
      || /\b(room|bedroom|kitchen|bathroom|hall|balcony|sq\.?\s?ft|square (feet|metres|meters)|carpet area|built[- ]up|floor ?plan|dimensions?)\b/i.test(text);
    if (mentions && scene.hasSpecCard !== true) {
      issues.push(warn('blueprint_no_spec_card',
        `Scene ${i + 1} mentions a room/area with no animated blueprint/floorplan spec card — pair the walkthrough beat with a spec card built only from user-supplied data (n=1).`));
    }
    const src = String(scene.specSource ?? '').toLowerCase();
    if (scene.hasSpecCard === true && (src !== 'user' || s.hasUserSpecData !== true)) {
      issues.push(fail('blueprint_invented_specs',
        `Scene ${i + 1} spec card is not sourced from user data — invented rooms/areas/dimensions are flagged and must not ship; figures only from caller/buyerDetail (n=1).`));
    }
  });
  return { issues };
}

// --- IG: audience-choice risk hook + layer labels (@danielseavey) ---
export function audienceChoiceRiskHookAudit(input: {
  firstLine?: string; audienceChoice?: string;
  layers?: Array<{ label?: string }>;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['firstLine', 'audienceChoice', 'layers']);
  if (!s) return { issues: [fail('sweep18_corrupt', 'Risk-hook input corrupt — withheld.')] };
  const first = cleanText(s.firstLine, 300, 'First line', issues);
  cleanText(s.audienceChoice, 200, 'Audience choice', issues);
  if (!/\b(you (chose|picked|voted)|audience|commenters? (chose|picked)|risk|only|no |without|never|first try|one take|live|challenge|constraint)\b/i.test(first)) {
    issues.push(warn('risk_hook_no_constraint_first_line',
      'Music/performance hook: put the audience choice plus its constraint/risk in line 1, before any payoff (n=1).'));
  }
  if (Array.isArray(s.layers)) s.layers.forEach((layer, i) => {
    if (!isRec(layer) || typeof layer.label !== 'string' || !layer.label.trim()
      || techniqueTextWithheld(layer.label)) {
      issues.push(warn('layer_unlabelled',
        `Added layer ${i + 1} has no on-screen label — label each layer as it enters so the build is legible sound-off (n=1).`));
    }
  });
  return { issues };
}

// --- IG: tool-in-frame proof shot (@olifirpo) ---
export function toolInFrameProofAudit(input: {
  resultClaimed?: boolean; processVisible?: boolean; toolInFrame?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['resultClaimed', 'processVisible', 'toolInFrame']);
  if (!s) return { issues: [fail('sweep18_corrupt', 'Proof-shot input corrupt — withheld.')] };
  if (s.resultClaimed === true && s.processVisible !== true) {
    issues.push(fail('proof_process_not_visible',
      'Performance/result claimed with no visible process — keep the tool/instrument in frame doing the work, or the result reads as faked (n=1).'));
  } else if (s.resultClaimed === true && s.toolInFrame !== true) {
    issues.push(warn('proof_tool_out_of_frame',
      'Process is claimed visible but the tool is out of frame — widen/reframe so cause and result share the shot (n=1).'));
  }
  return { issues };
}

// --- IG: shadowing drill repeat gap (@englishwithlucy) ---
export function shadowingDrillAudit(input: {
  phraseDurationSec?: number; repeatGapSec?: number; phraseHeldOnScreen?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['phraseDurationSec', 'repeatGapSec', 'phraseHeldOnScreen']);
  if (!s) return { issues: [fail('sweep18_corrupt', 'Shadowing input corrupt — withheld.')] };
  if (!num(s.repeatGapSec) || s.repeatGapSec <= 0) {
    issues.push(fail('shadowing_no_repeat_gap',
      'Shadowing drill has no repeat gap — without a silent window to speak into it is passive listening, not a drill (n=1).'));
  } else if (num(s.phraseDurationSec) && s.phraseDurationSec > 0) {
    const ratio = s.repeatGapSec / s.phraseDurationSec;
    if (ratio < 0.8) {
      issues.push(warn('shadowing_gap_too_short',
        'Repeat gap is well under the phrase duration — size the gap at roughly the phrase length so learners can finish aloud (n=1 hypothesis).'));
    } else if (ratio > 1.8) {
      issues.push(warn('shadowing_gap_too_long',
        'Repeat gap is far longer than the phrase — dead air invites skipping; trim toward phrase duration (n=1 hypothesis).'));
    }
  }
  if (s.phraseHeldOnScreen !== true) {
    issues.push(warn('shadowing_phrase_not_held',
      'Hold the phrase on screen through the repeat gap so learners shadow against visible text (n=1).'));
  }
  return { issues };
}

// --- IG: one-word many-variants relay (@chiaraking) ---
export function oneWordVariantsRelayAudit(input: {
  variants?: Array<{ durationSec?: number; label?: string; labels?: string[] }>;
  voteCta?: string; voteOptions?: string[];
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['variants', 'voteCta', 'voteOptions']);
  if (!s || !Array.isArray(s.variants)) return { issues: [fail('sweep18_corrupt', 'Variants input corrupt — withheld.')] };
  const labels: string[] = [];
  s.variants.forEach((v, i) => {
    if (!isRec(v)) return;
    if (num(v.durationSec) && v.durationSec > 2) {
      issues.push(warn('variant_over_2s',
        `Variant ${i + 1} runs over ~2s — the relay pace is the format; trim each variant to about 2 seconds or less (n=1 hypothesis).`));
    }
    const chips = Array.isArray(v.labels) ? v.labels.filter((l) => typeof l === 'string' && l.trim())
      : (typeof v.label === 'string' && v.label.trim() ? [v.label] : []);
    if (chips.length !== 1) {
      issues.push(warn('variant_label_chip_count',
        `Variant ${i + 1} needs exactly one label chip naming the variant (n=1).`));
    } else if (!techniqueTextWithheld(chips[0])) labels.push(chips[0].trim().toLowerCase());
  });
  const cta = cleanText(s.voteCta, 200, 'Vote CTA', issues);
  if (!/vote|which|pick|choose|favourite|favorite|best/i.test(cta)) {
    issues.push(warn('variant_no_vote_cta',
      'Close the relay with a vote CTA drawn from the variant set shown (n=1).'));
  }
  if (Array.isArray(s.voteOptions)) {
    const stray = s.voteOptions.filter((o) => typeof o === 'string'
      && labels.length > 0 && !labels.includes(o.trim().toLowerCase()));
    if (stray.length) {
      issues.push(warn('variant_vote_options_mismatch',
        'Vote options include choices not in the variant set shown — vote only among variants the viewer actually saw (n=1).'));
    }
  }
  return { issues };
}

// --- IG: sports text-reversal + identity-tag CTA (@surojit2_2) ---
export function sportsTextReversalAudit(input: {
  setupText?: string; flipText?: string; heroShot?: boolean;
  cta?: string; usesLicensedFootage?: boolean; licenceRecorded?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['setupText', 'flipText', 'heroShot', 'cta', 'usesLicensedFootage', 'licenceRecorded']);
  if (!s) return { issues: [fail('sweep18_corrupt', 'Sports-reversal input corrupt — withheld.')] };
  const setup = cleanText(s.setupText, 200, 'Setup text', issues);
  const flip = cleanText(s.flipText, 200, 'Flip text', issues);
  if (!setup || !flip || setup.trim().toLowerCase() === flip.trim().toLowerCase()) {
    issues.push(warn('sports_no_text_reversal',
      'Sports format needs a setup text card that visibly flips/reverses — same text twice is no reversal (n=1).'));
  }
  if (s.heroShot !== true) {
    issues.push(warn('sports_no_hero_shot',
      'Land the flip on a hero shot of the player/team moment, not another text card (n=1).'));
  }
  const cta = cleanText(s.cta, 200, 'CTA', issues);
  if (!/tag|your team|your club|your side|fans? of/i.test(cta)) {
    issues.push(warn('sports_no_identity_tag_cta',
      'Close with an identity-tag CTA (tag your team/club) — belonging is the share trigger here (n=1).'));
  }
  if (s.usesLicensedFootage === true && s.licenceRecorded !== true) {
    issues.push(warn('sports_footage_licence_unrecorded',
      'Match/broadcast footage licence unknown and source not recorded — this format works without licensed footage; record source and keep human approval, licence unknown stays unknown.'));
  }
  return { issues };
}

// --- YT: Dopamine Ladder audit (Kallaway) ---
export function dopamineLadderAudit(input: {
  levelScores?: number[]; headFakeBeat?: boolean;
}): { issues: SweepIssue[]; scoredLevels: number; weakestLevel: number | null } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['levelScores', 'headFakeBeat']);
  if (!s) return { issues: [fail('sweep18_corrupt', 'Ladder input corrupt — withheld.')], scoredLevels: 0, weakestLevel: null };
  const scores = Array.isArray(s.levelScores)
    ? s.levelScores.filter((v): v is number => num(v)) : [];
  if (scores.length < 6) {
    issues.push(warn('ladder_levels_unscored',
      `Dopamine Ladder: score all six levels before export (${scores.length}/6 scored) — an unscored level is an unexamined retention drop (creator framework, n=1).`));
  }
  let weakestLevel: number | null = null;
  if (scores.length) {
    weakestLevel = scores.indexOf(Math.min(...scores)) + 1;
    if (Math.min(...scores) <= 2) {
      issues.push(warn('ladder_weak_level',
        `Ladder level ${weakestLevel} scores weakest — strengthen that beat or cut around it rather than adding length (creator framework, n=1 hypothesis scale).`));
    }
  }
  if (s.headFakeBeat !== true) {
    issues.push(warn('ladder_no_head_fake',
      'No head-fake/misdirection beat planned — one expectation set-up that pays off sideways keeps the ladder climbing (creator framework, n=1).'));
  }
  return { issues, scoredLevels: Math.min(scores.length, 6), weakestLevel };
}

// --- YT: LIFE wheel + 3 Whys (Jun Yuh) ---
export function lifeWheelThreeWhysAudit(input: {
  quadrants?: Record<string, string>; quadrantCount?: number;
  whys?: { safe?: string; real?: string; raw?: string };
  rawUsedAsHook?: boolean;
}): { issues: SweepIssue[]; hookCandidate: string } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['quadrants', 'quadrantCount', 'whys', 'rawUsedAsHook']);
  if (!s) return { issues: [fail('sweep18_corrupt', 'LIFE-wheel input corrupt — withheld.')], hookCandidate: '' };
  const filled = isRec(s.quadrants)
    ? Object.values(s.quadrants).filter((v) => typeof v === 'string' && v.trim()
      && !techniqueTextWithheld(v)).length
    : (num(s.quadrantCount) ? s.quadrantCount : 0);
  if (filled < 4) {
    issues.push(warn('life_wheel_quadrants_incomplete',
      `LIFE wheel has ${filled}/4 quadrants filled — ideation starts from the whole wheel, not one life area (creator framework, n=1).`));
  }
  const whys = isRec(s.whys) ? s.whys : {};
  const safe = cleanText(whys.safe, 300, 'Safe why', issues);
  const real = cleanText(whys.real, 300, 'Real why', issues);
  const raw = cleanText(whys.raw, 300, 'Raw why', issues);
  if (!safe || !real || !raw) {
    issues.push(warn('three_whys_depth_incomplete',
      'Run all three Whys — Safe, then Real, then Raw; stopping at Safe produces generic topics (creator framework, n=1).'));
  }
  if (raw && s.rawUsedAsHook !== true) {
    issues.push(warn('raw_why_not_hook',
      'The Raw why is the hook candidate — open on it (or consciously park it), do not bury it mid-script (creator framework, n=1).'));
  }
  return { issues, hookCandidate: raw };
}

// --- YT: ranking inauthentic-content differentiation (Renzel) ---
export function rankingAuthorshipAudit(input: {
  clips?: Array<{ authoredLayers?: number; licence?: string; sourceRecorded?: boolean }>;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['clips']);
  if (!s || !Array.isArray(s.clips)) return { issues: [fail('sweep18_corrupt', 'Ranking input corrupt — withheld.')] };
  s.clips.forEach((clip, i) => {
    if (!isRec(clip)) return;
    if (!num(clip.authoredLayers) || clip.authoredLayers < 2) {
      issues.push(warn('ranking_clip_under_authored',
        `Ranked clip ${i + 1} has fewer than 2 authored layers (commentary, labels, re-edit, verdict) — bare repost ranking reads as inauthentic/reused content (creator claim, n=1).`));
    }
    const licence = String(clip.licence ?? 'unknown').toLowerCase();
    if (licence === 'unknown' || clip.sourceRecorded !== true) {
      issues.push(warn('ranking_clip_licence_unknown',
        `Ranked clip ${i + 1} licence unknown / source not recorded — record source, keep human approval; authored layers never clear rights.`));
    }
  });
  return { issues };
}

// --- Readings: trending-audio lifecycle (Henify, vendor) ---
export function trendingAudioLifecycleAudit(input: {
  audioAgeDays?: number; evergreen?: boolean;
  attachMode?: string; // 'in_app' | 'baked'
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['audioAgeDays', 'evergreen', 'attachMode']);
  if (!s) return { issues: [fail('sweep18_corrupt', 'Trending-audio input corrupt — withheld.')] };
  if (num(s.audioAgeDays) && s.evergreen !== true) {
    if (s.audioAgeDays > 20) {
      issues.push(fail('trending_audio_stale_block',
        'Trending audio is over ~20 days old — block-suggest: swap to a fresher sound or mark genuinely evergreen; vendor lifecycle numbers are hypotheses (n=1).'));
    } else if (s.audioAgeDays > 14) {
      issues.push(warn('trending_audio_ageing',
        'Trending audio is over ~14 days old — late-cycle risk; prefer fresher audio unless evergreen (vendor hypothesis, n=1).'));
    }
  }
  const mode = String(s.attachMode ?? '').toLowerCase();
  if (mode === 'baked' || mode === 'baked_in' || mode === 'embedded') {
    issues.push(fail('trending_audio_baked_in',
      'Attach trending audio in-app at publish, never bake it into the export — baked audio loses platform attribution/linking and travels badly (vendor guidance, n=1).'));
  } else if (mode !== 'in_app') {
    issues.push(warn('trending_audio_attach_mode_unknown',
      'Record how audio attaches: in-app at publish is the default; baked-in trending audio is flagged (vendor guidance, n=1).'));
  }
  return { issues };
}

// --- Readings: commercial audio rights gate (MidGrow + court report, secondary) ---
export function commercialAudioRightsGate(input: {
  rightsScope?: string; // 'commercial' | 'personal' | 'unknown'
  goal?: string; boostPlanned?: boolean; crossPlatform?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['rightsScope', 'goal', 'boostPlanned', 'crossPlatform']);
  if (!s) return { issues: [fail('sweep18_corrupt', 'Audio-rights input corrupt — withheld.')] };
  const scope = String(s.rightsScope ?? 'unknown').toLowerCase();
  const goal = cleanText(s.goal, 200, 'Goal', issues).toLowerCase();
  const commercial = /commercial|brand|ad\b|advert|sponsor|business|sales|promot/.test(goal)
    || s.boostPlanned === true;
  if (!['commercial', 'personal', 'unknown'].includes(scope)) {
    issues.push(warn('audio_rights_scope_untagged',
      'Tag every audio asset with rights_scope (commercial / personal / unknown) at ingest (secondary sources, n=1; no legal claim — verify rights at publish).'));
  }
  if (commercial && scope !== 'commercial') {
    issues.push(fail('audio_rights_commercial_reject',
      `Commercial/brand goal with ${scope === 'personal' ? 'personal-use' : 'unknown-scope'} audio — reject for this export; use commercially-cleared audio or drop the track (secondary sources incl. a court-report summary, n=1; verify current rights, this is not legal advice).`));
  }
  if (s.boostPlanned === true && scope !== 'commercial') {
    issues.push(warn('audio_rights_not_boostable',
      'Boosting/paid promotion planned on non-commercial audio — expect boost rejection or takedown risk; swap audio before boosting (secondary, n=1).'));
  }
  if (s.crossPlatform === true && scope !== 'commercial') {
    issues.push(warn('audio_rights_portability',
      'In-app/library audio does not travel across platforms — a personal-scope track cleared in one app is not cleared in the export or elsewhere (secondary, n=1).'));
  }
  return { issues };
}

// --- Readings: India ASCI three-bucket AI-ad gate (vexo.club, secondary) ---
export type AsciBucket = 'prohibited' | 'label' | 'exempt';
export function indiaAsciAiAdGate(input: {
  contentKind?: string; isPaidAd?: boolean;
  aiLabelPlanned?: boolean; paidLabelPlanned?: boolean;
}): { issues: SweepIssue[]; bucket: AsciBucket } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['contentKind', 'isPaidAd', 'aiLabelPlanned', 'paidLabelPlanned']);
  if (!s) return { issues: [fail('sweep18_corrupt', 'ASCI input corrupt — withheld.')], bucket: 'label' };
  const kind = cleanText(s.contentKind, 200, 'Content kind', issues).toLowerCase();
  const bucket: AsciBucket =
    /fake (testimonial|review|endorsement)|synthetic testimonial|impersonat|deepfake (person|celebrity)|fake expert|invented (review|customer)/.test(kind)
      ? 'prohibited'
      : /caption|subtitle|translation|transcription|background (music|texture)|colour grade|color grade|noise reduction|crop|resize/.test(kind)
        ? 'exempt' : 'label';
  if (bucket === 'prohibited') {
    issues.push(fail('asci_prohibited_fake_testimonial',
      'Prohibited bucket (secondary ASCI summary, n=1; effective date ambiguous in source — verify current rules): fake testimonial/review/impersonation prompts are blocked, label or no label. Rewrite around a real, consenting person.'));
  }
  if (bucket === 'label' && s.aiLabelPlanned !== true) {
    issues.push(warn('asci_ai_label_missing',
      'Label bucket: AI-generated ad content needs its AI disclosure planned in the publish pack (secondary summary, n=1; verify current ASCI/platform rules).'));
  }
  if (s.isPaidAd === true && bucket !== 'exempt') {
    if (s.paidLabelPlanned !== true) {
      issues.push(warn('asci_paid_label_missing',
        'Paid partnership needs its own paid label, separate from any AI label — the two disclosures do not substitute for each other (secondary, n=1).'));
    } else if (bucket === 'label' && s.aiLabelPlanned === true) {
      issues.push(warn('asci_labels_kept_separate',
        'AI label and paid label both planned — keep them as two separate disclosures in the publish pack (secondary, n=1).'));
    }
  }
  return { issues, bucket };
}

// --- Readings: never-empty disclosure (Paper Eagle, secondary) ---
export function neverEmptyDisclosureAudit(input: {
  containsSyntheticMedia?: boolean; isShort?: boolean;
  overlaySafeZoneReserved?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['containsSyntheticMedia', 'isShort', 'overlaySafeZoneReserved']);
  if (!s) return { issues: [fail('sweep18_corrupt', 'Disclosure input corrupt — withheld.')] };
  if (typeof s.containsSyntheticMedia !== 'boolean') {
    issues.push(fail('disclosure_empty',
      'containsSyntheticMedia must be an explicit yes or no, never empty/unset — decide per export, including a clear no for fully real footage (secondary summary, n=1; verify platform fields at publish).'));
  }
  if (s.containsSyntheticMedia === true && s.isShort === true
    && s.overlaySafeZoneReserved !== true) {
    issues.push(warn('disclosure_overlay_safe_zone',
      'Shorts AI overlay lands on the frame — reserve overlay safe-zone space so captions/CTA are not covered (secondary, n=1).'));
  }
  return { issues };
}

// --- Readings: account 30-day originality budget (Primores, secondary) ---
export function originalityBudgetAudit(input: {
  postsLast30Days?: number; warnThreshold?: number;
  variants?: Array<{ substantiveDeltas?: number }>;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['postsLast30Days', 'warnThreshold', 'variants']);
  if (!s) return { issues: [fail('sweep18_corrupt', 'Originality input corrupt — withheld.')] };
  if (num(s.warnThreshold) && num(s.postsLast30Days)
    && s.postsLast30Days >= s.warnThreshold) {
    issues.push(warn('originality_budget_near_limit',
      'Rolling 30-day originality ledger is at/over the caller-set warn threshold — slow near-duplicate posting and raise authored delta per post (secondary, n=1).'));
  } else if (!num(s.warnThreshold)) {
    issues.push(warn('originality_threshold_unknown',
      'No caller-set originality warn threshold — the real platform threshold is unknown and is never invented here; keep the 30-day ledger and set a conservative house threshold (secondary, n=1).'));
  }
  if (Array.isArray(s.variants)) s.variants.forEach((v, i) => {
    if (!isRec(v) || !num(v.substantiveDeltas) || v.substantiveDeltas < 1) {
      issues.push(warn('variant_no_substantive_delta',
        `Variant ${i + 1} has no substantive delta (new hook, footage, structure or verdict) — caption/hashtag swaps alone do not count as a new post (secondary, n=1).`));
    }
  });
  return { issues };
}

// --- Readings: narration-density QA (ViewMade; n=10 documentary scoped) ---
export function narrationDensityQaAudit(input: {
  blackFrameSeams?: number; longestSilenceGapSec?: number;
  cutCount?: number; runtimeSec?: number; narrationWords?: number;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['blackFrameSeams', 'longestSilenceGapSec', 'cutCount', 'runtimeSec', 'narrationWords']);
  if (!s) return { issues: [fail('sweep18_corrupt', 'Narration-QA input corrupt — withheld.')] };
  if (num(s.blackFrameSeams) && s.blackFrameSeams > 0) {
    issues.push(warn('black_frame_seams',
      'Black-frame seams at cuts — trim/flash-frame lint before export; seams read as render errors (n=10 documentary sample, scoped hypothesis).'));
  }
  if (num(s.longestSilenceGapSec) && s.longestSilenceGapSec > 0.8) {
    issues.push(warn('true_silence_gap',
      'True-silence gap over ~0.8s in narration — tighten or fill with room tone/bed; dead silence reads as a stall (n=10 documentary scoped, hypothesis).'));
  }
  if (num(s.cutCount) && num(s.runtimeSec) && s.runtimeSec > 0
    && num(s.narrationWords)) {
    const cutsPerMin = s.cutCount / (s.runtimeSec / 60);
    const wordsPerMin = s.narrationWords / (s.runtimeSec / 60);
    if (cutsPerMin > 30 && wordsPerMin < 90) {
      issues.push(warn('cut_density_narration_mismatch',
        'Cut density is high while narration is sparse — pictures churn faster than the voice explains; slow cuts or add narration beats (n=10 documentary scoped, hypothesis thresholds).'));
    } else if (cutsPerMin < 6 && wordsPerMin > 160) {
      issues.push(warn('narration_density_visual_mismatch',
        'Narration is dense while cuts are rare — long static visuals under fast speech; add visual beats or breathe the script (n=10 documentary scoped, hypothesis thresholds).'));
    }
  }
  return { issues };
}

export function sweep20261218PromptBlock(input: {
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
    'Retention pass: score all six Dopamine Ladder levels, fix the weakest, and plan one head-fake/misdirection beat that pays off sideways (creator framework).',
    'Ideation: fill all four LIFE-wheel quadrants, run Safe/Real/Raw Whys, and treat the Raw line as the hook candidate.',
    'Disclosure is never empty: state containsSyntheticMedia yes or no explicitly per export; on Shorts reserve overlay safe-zone space when yes. AI label and paid label are separate disclosures.',
    'Originality ledger: track rolling 30-day posts; every variant needs at least one substantive delta (hook/footage/structure/verdict), never caption swaps only; platform threshold unknown, never invent one.',
    'Narration QA: no black-frame seams, no true-silence gaps over ~0.8s, cut density matched to narration density (documentary-scoped hypothesis).',
  ];
  if (/real estate|property|listing|apartment|flat|home tour/.test(hay)) {
    rules.push('Listing: scenes mentioning rooms/area pair with an animated blueprint/floorplan spec card built only from user-supplied specs; never invent rooms, areas or dimensions.');
  }
  if (/music|song|sing|guitar|piano|performance|dance|instrument/.test(hay)) {
    rules.push('Music/performance: line 1 states the audience choice plus constraint/risk; label each added layer as it enters; keep the tool/instrument in frame doing the work so the result cannot read as faked.');
  }
  if (/language|english|hindi|odia|pronunciation|vocabulary|education|learn|teach/.test(hay)) {
    rules.push('Language drill: shadowing gap sized about the phrase duration, phrase held on screen through the gap; no gap means passive listening, not a drill. One-word variant relays: each variant about 2s or less, one label chip, vote CTA from the shown set.');
  }
  if (/sport|cricket|football|team|club|fan|match/.test(hay)) {
    rules.push('Sports: setup text card flips/reverses onto a hero shot, close with tag-your-team identity CTA; format needs no licensed footage — if match footage is used, licence unknown and source recorded.');
  }
  if (/ranking|ranked|top \d|list|countdown/.test(hay)) {
    rules.push('Ranking: every ranked clip carries at least 2 authored layers (commentary/labels/re-edit/verdict) or it reads as reused content; clip licence unknown, source recorded.');
  }
  if (/commercial|brand|ad\b|advert|sponsor|business|sales|promot|boost/.test(hay)) {
    rules.push('Commercial/brand: tag audio rights_scope at ingest; commercial goal rejects personal/unknown-scope audio, non-commercial audio is not boostable and does not travel across platforms (secondary sources, verify rights). India ads: prohibited bucket (fake testimonial/review/impersonation) is blocked outright; label bucket carries AI disclosure separate from the paid label (secondary ASCI summary, effective date ambiguous — verify).');
  }
  if (/trend|trending audio|viral sound|audio trend/.test(hay)) {
    rules.push('Trending audio: warn past ~14 days, block-suggest past ~20 unless evergreen; attach in-app at publish, never bake into the export (vendor lifecycle numbers are hypotheses).');
  }
  if (buyerDetail) rules.push(`Buyer-supplied detail (only figures allowed): ${buyerDetail}`);
  else rules.push('No buyer figures supplied — keep figure-free or ask; never invent amounts, prices, specs, offers or results.');
  for (const i of issues) rules.push(i.message);
  return [
    `Technique sweep 18 Dec 2026 (${SWEEP_20261218_EVIDENCE}):`,
    ...rules.map((r) => `- ${r}`),
    '- Human approval gate unchanged; nothing auto-publishes; licence unknown stays unknown.',
  ].join('\n');
}
