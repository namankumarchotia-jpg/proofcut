/**
 * Technique sweep 2026-12-23 integration (TECHNIQUE_BACKLOG.md;
 * high-priority subset). Advisory audits + prompt rules only:
 * providerCalls 0, publishes false, human approval unchanged,
 * nothing clears a licence or weakens an existing gate.
 * Creator techniques n=1; readings peer-reviewed/official in other
 * contexts, transfer to reels is a hypothesis; thresholds are
 * working hypotheses. Figures only from caller/buyerDetail.
 */
import { techniqueTextWithheld } from './techniqueIntegration20261215';

export interface SweepIssue { code: string; severity: 'fail' | 'warn'; message: string }
const fail = (code: string, message: string): SweepIssue => ({ code, severity: 'fail', message });
const warn = (code: string, message: string): SweepIssue => ({ code, severity: 'warn', message });
export const SWEEP_20261223_EVIDENCE =
  'n=1 per creator technique (23 Dec 2026 sweep: Instagram wedding/auto/interiors/pets, YouTube sound/podcast/green-screen); readings familiarity, tempo-duration, semantic-SFX, humour-relevance, hook-concreteness, positive-valence peer-reviewed in lab/headline contexts, transfer to reels is a hypothesis; thresholds are working hypotheses; creator/vendor numbers are claims';
export const SWEEP_20261223_ADVISORY = Object.freeze({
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
    issues.push(fail('sweep23_text_withheld',
      `${label} withheld — sensitive/guarantee/injection or corrupt text is never echoed or used to steer; rewrite it. Human approval gate unchanged.`));
    return '';
  }
  return v;
}
const hasText = (v: unknown): v is string =>
  typeof v === 'string' && v.trim().length > 0 && !techniqueTextWithheld(v);

// IG @kevinwinnik: floating-ring portal transition
export function objectPortalTransitionAudit(input: {
  preThrowSlowdown?: boolean; blurOnThrowOnly?: boolean;
  overlayScaleStart?: number; overlayScaleEnd?: number; maskBehindObject?: boolean;
  overlayLicenceRecorded?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['preThrowSlowdown', 'blurOnThrowOnly', 'overlayScaleStart', 'overlayScaleEnd', 'maskBehindObject', 'overlayLicenceRecorded']);
  if (!s) return { issues: [fail('sweep23_corrupt', 'Portal transition input corrupt — withheld.')] };
  if (s.preThrowSlowdown !== true) issues.push(warn('portal_no_slowdown',
    'Slow down before the throw/release so the portal object reads (n=1).'));
  if (s.blurOnThrowOnly !== true) issues.push(warn('portal_blur_scope',
    'Motion blur belongs on the throw segment only, not the whole clip (n=1).'));
  if (!num(s.overlayScaleStart) || !num(s.overlayScaleEnd)) issues.push(warn('portal_unmatched_scale',
    'Portal overlay needs matched start/end scale keyframes aligned to hand positions (n=1).'));
  if (s.maskBehindObject !== true) issues.push(warn('portal_mask_layer',
    'Masked clip sits behind the portal object so subjects appear inside it (n=1).'));
  if (s.overlayLicenceRecorded !== true) issues.push(fail('portal_licence_unrecorded',
    'Overlay asset licence unknown until source recorded — never assume free (n=1).'));
  return { issues };
}

// IG @roosefilmco: mood-shift breathing room under speech
export function moodShiftBridgeAudit(input: {
  scenes?: Array<{ energy?: number; bpm?: number; bridge?: string }>;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['scenes']);
  if (!s) return { issues: [fail('sweep23_corrupt', 'Mood-shift input corrupt — withheld.')] };
  const list = Array.isArray(s.scenes) ? s.scenes.filter(isRec) : [];
  for (let i = 1; i < list.length; i++) {
    const a = list[i - 1], b = list[i];
    const delta = num(a.energy) && num(b.energy) ? Math.abs(a.energy - b.energy)
      : num(a.bpm) && num(b.bpm) ? Math.abs(a.bpm - b.bpm) / 100 : 0;
    if (delta >= 0.5 && !hasText(b.bridge)) issues.push(warn('mood_shift_no_bridge',
      'Large tempo/energy shift butt-joined — insert breathing beat bridged by speech, ambient or silence (n=1).'));
  }
  return { issues };
}

// IG @hellodijon: three-bucket teaser assembly
export function threeBucketTeaserAudit(input: {
  shots?: Array<{ bucket?: string }>;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['shots']);
  if (!s) return { issues: [fail('sweep23_corrupt', 'Teaser input corrupt — withheld.')] };
  const list = Array.isArray(s.shots) ? s.shots.filter(isRec) : [];
  const buckets = list.map((x) => (typeof x.bucket === 'string' ? x.bucket : ''));
  for (const b of ['establishing', 'emotional', 'easy']) {
    if (list.length >= 3 && !buckets.includes(b)) issues.push(warn(`teaser_missing_${b}`,
      `Teaser has no ${b} shots — rotate establishing / emotional / easy (n=1).`));
  }
  if (list.length >= 4 && buckets.filter((b) => b === 'easy').length > list.length / 2)
    issues.push(warn('teaser_detail_dominated',
      'Detail/eye-candy dominates the teaser — rebalance toward establishing and emotional (n=1).'));
  return { issues };
}

// IG @alfiyakarimkhan_ + @ashu_x3: dated before/after, POV journey
export function interiorsJourneyAudit(input: {
  datedAnchor?: string; ownerInBothStates?: boolean; povMovement?: boolean;
  priceOverlaysDuringJourney?: boolean; commerceInCaptionOnly?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['datedAnchor', 'ownerInBothStates', 'povMovement', 'priceOverlaysDuringJourney', 'commerceInCaptionOnly']);
  if (!s) return { issues: [fail('sweep23_corrupt', 'Interiors input corrupt — withheld.')] };
  if (!hasText(s.datedAnchor)) issues.push(warn('interiors_no_dated_anchor',
    'Anchor the before state to a dated life moment (bought/rented/moved-in day) (n=1).'));
  if (s.ownerInBothStates !== true) issues.push(warn('interiors_no_owner_continuity',
    'Owner present in both states gives scale and continuity (n=1).'));
  if (s.povMovement !== true) issues.push(warn('interiors_static_cards',
    'Prefer continuous POV movement over static room cards (n=1).'));
  if (s.priceOverlaysDuringJourney === true && s.commerceInCaptionOnly !== true)
    issues.push(warn('interiors_commerce_interrupt',
      'Product/price overlays interrupt the journey — push commerce to caption/comments (n=1).'));
  return { issues };
}

// YT Herman Huang: pitch-match SFX to BGM key
export function sfxPitchMatchAudit(input: {
  bgmKey?: string; sfx?: Array<{ semitoneShift?: number; keyKnown?: boolean }>;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['bgmKey', 'sfx']);
  if (!s) return { issues: [fail('sweep23_corrupt', 'SFX pitch input corrupt — withheld.')] };
  const list = Array.isArray(s.sfx) ? s.sfx.filter(isRec) : [];
  if (list.length && !hasText(s.bgmKey)) issues.push(warn('sfx_no_bgm_key',
    'SFX placed with no BGM key metadata — pitch-matching impossible (n=1).'));
  if (list.some((x) => num(x.semitoneShift) && Math.abs(x.semitoneShift) > 3))
    issues.push(warn('sfx_shift_too_large',
      'Semitone shift beyond ±3 risks chipmunk artefacts — pick a closer SFX (n=1, cap hypothesis).'));
  return { issues };
}

// YT Herman Huang: pre-drop silence / filter sweep
export function preDropTensionAudit(input: {
  payoffBeats?: Array<{ preBeatMuteMs?: number; filterSweep?: boolean; flatBgm?: boolean }>;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['payoffBeats']);
  if (!s) return { issues: [fail('sweep23_corrupt', 'Pre-drop input corrupt — withheld.')] };
  const list = Array.isArray(s.payoffBeats) ? s.payoffBeats.filter(isRec) : [];
  if (list.some((b) => b.flatBgm === true && !(num(b.preBeatMuteMs) && b.preBeatMuteMs > 0) && b.filterSweep !== true))
    issues.push(warn('payoff_flat_bgm',
      'Payoff beat with flat unbroken BGM — add short pre-beat mute or filter sweep into the drop (n=1).'));
  return { issues };
}

// YT Libsyn: targeted podcast clips
export function targetedPodcastClipsAudit(input: {
  clipCount?: number; bulkMode?: boolean; bulkOverride?: boolean;
  titles?: string[]; loudnessLufs?: number;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['clipCount', 'bulkMode', 'bulkOverride', 'titles', 'loudnessLufs']);
  if (!s) return { issues: [fail('sweep23_corrupt', 'Podcast clips input corrupt — withheld.')] };
  if (s.bulkMode === true && s.bulkOverride !== true) issues.push(warn('podcast_bulk_no_override',
    'Bulk clipping without explicit override — default top 2–3 targeted moments per episode (n=1).'));
  if (num(s.clipCount) && s.clipCount > 3 && s.bulkOverride !== true)
    issues.push(warn('podcast_too_many_clips',
      'More than 3 clips per episode dilutes the quality bar (n=1).'));
  const titles = Array.isArray(s.titles) ? s.titles.filter(hasText) : [];
  if (titles.some((t) => t.length > 60)) issues.push(warn('podcast_title_too_long',
    'Clip title over 60 chars — keyword-first and capped (n=1).'));
  if (num(s.loudnessLufs) && Math.abs(s.loudnessLufs - -23) > 1)
    issues.push(warn('podcast_loudness_off_target',
      'Podcast clip loudness off −23 LUFS target (n=1).'));
  return { issues };
}

// YT Shannon McKinstrie: pause-to-switch segmented green screen
export function segmentedGreenScreenAudit(input: {
  segments?: Array<{ background?: string; swapMidSentence?: boolean }>;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['segments']);
  if (!s) return { issues: [fail('sweep23_corrupt', 'Green-screen input corrupt — withheld.')] };
  const list = Array.isArray(s.segments) ? s.segments.filter(isRec) : [];
  if (list.some((x) => !hasText(x.background))) issues.push(warn('greenscreen_segment_no_background',
    'Every beat segment needs its own assigned background visual (n=1).'));
  if (list.some((x) => x.swapMidSentence === true)) issues.push(warn('greenscreen_swap_mid_sentence',
    'Background swap lands mid-sentence — move to beat boundary (n=1).'));
  return { issues };
}

// Readings Ward et al: familiarity-first BGM
export function bgmFamiliarityAudit(input: {
  familiarityScore?: number; denseNarration?: boolean; highStimulationFormat?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['familiarityScore', 'denseNarration', 'highStimulationFormat']);
  if (!s) return { issues: [fail('sweep23_corrupt', 'BGM familiarity input corrupt — withheld.')] };
  if (s.denseNarration === true && s.highStimulationFormat !== true &&
      (!num(s.familiarityScore) || s.familiarityScore < 0.4))
    issues.push(warn('bgm_unknown_under_dense_narration',
      'Unknown track under dense narration with no familiarity offset — familiarity predicts actual choice (peer-reviewed choice studies, transfer hypothesis).'));
  return { issues };
}

// Readings Droit-Volet et al 2013: tempo vs perceived duration
export function tempoDurationAudit(input: {
  bpm?: number; pleasantness?: number; durationSec?: number; goalPerceivedBrevity?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['bpm', 'pleasantness', 'durationSec', 'goalPerceivedBrevity']);
  if (!s) return { issues: [fail('sweep23_corrupt', 'Tempo input corrupt — withheld.')] };
  if (num(s.bpm) && s.bpm >= 140 && num(s.pleasantness) && s.pleasantness < 0.4 &&
      num(s.durationSec) && s.durationSec > 45)
    issues.push(warn('tempo_fast_unpleasant_long',
      'Fast + unpleasant bed on a long explainer stretches felt duration (n=40 lab, transfer hypothesis).'));
  if (s.goalPerceivedBrevity === true && num(s.bpm) && s.bpm >= 140 &&
      (!num(s.pleasantness) || s.pleasantness < 0.6))
    issues.push(warn('tempo_brevity_via_speed',
      'Perceived brevity comes from pleasantness/familiarity, not cranking BPM (transfer hypothesis).'));
  return { issues };
}

// Readings Wegner-Clemens et al 2026: graded semantic SFX
export function semanticSfxAudit(input: {
  beats?: Array<{ relatedness?: number; genericWhoosh?: boolean; diegeticAvailable?: boolean }>;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['beats']);
  if (!s) return { issues: [fail('sweep23_corrupt', 'Semantic SFX input corrupt — withheld.')] };
  const list = Array.isArray(s.beats) ? s.beats.filter(isRec) : [];
  if (list.some((b) => b.genericWhoosh === true && b.diegeticAvailable === true))
    issues.push(warn('sfx_generic_over_diegetic',
      'Generic whoosh where a semantically related diegetic sound exists — relatedness speeds object finding (preregistered lab, transfer hypothesis).'));
  if (list.some((b) => num(b.relatedness) && b.relatedness < 0.3))
    issues.push(warn('sfx_low_relatedness',
      'SFX semantic relatedness to on-screen object is low — category-level match counts (transfer hypothesis).'));
  return { issues };
}

// Readings Krishnan & Chakravarti 2003: humour x claim relevance
export function humourClaimAudit(input: {
  jokes?: Array<{ strength?: number; claimRelevance?: number; nearClaim?: boolean }>;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['jokes']);
  if (!s) return { issues: [fail('sweep23_corrupt', 'Humour input corrupt — withheld.')] };
  const list = Array.isArray(s.jokes) ? s.jokes.filter(isRec) : [];
  if (list.some((j) => num(j.strength) && j.strength >= 0.7 &&
      num(j.claimRelevance) && j.claimRelevance < 0.4 && j.nearClaim === true))
    issues.push(warn('humour_strong_irrelevant_near_claim',
      'Strong irrelevant joke beside the claim hurts claim memory — soften or make the punchline carry the claim (ad studies, transfer hypothesis).'));
  return { issues };
}

// Readings Aubin Le Quere & Matias 2025: hook concreteness optimum
export function hookConcretenessAudit(input: {
  concretenessScore?: number;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['concretenessScore']);
  if (!s) return { issues: [fail('sweep23_corrupt', 'Hook concreteness input corrupt — withheld.')] };
  if (num(s.concretenessScore) && s.concretenessScore < 0.2)
    issues.push(warn('hook_pure_tease',
      'Pure-tease hook with no picturable subject — add named subject/number/place (8,977 headline tests, small effects, transfer hypothesis).'));
  if (num(s.concretenessScore) && s.concretenessScore > 0.85)
    issues.push(warn('hook_full_summary',
      'Full-summary hook gives away payoff — withhold one element (transfer hypothesis).'));
  return { issues };
}

// Readings Marvin & Shohamy 2016: positive gap + payoff beats promise
export function positiveGapPayoffAudit(input: {
  gapValence?: string; payoffBeyondPromise?: boolean; curiosityLed?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['gapValence', 'payoffBeyondPromise', 'curiosityLed']);
  if (!s) return { issues: [fail('sweep23_corrupt', 'Gap/payoff input corrupt — withheld.')] };
  if (s.curiosityLed === true && s.gapValence === 'negative')
    issues.push(warn('gap_negative_only',
      'Frame withheld answer as a gain where honest — positive valence raises curiosity and memory (lab trivia, transfer hypothesis).'));
  if (s.curiosityLed === true && s.payoffBeyondPromise !== true)
    issues.push(warn('payoff_equals_promise',
      'Payoff merely equals hook promise — add one element beyond it; prediction error drives memory (transfer hypothesis).'));
  return { issues };
}

export function sweep20261223PromptBlock(input: {
  niche?: string; goal?: string; buyerDetail?: string; userOverrideMode?: string;
}): string {
  const issues: SweepIssue[] = [];
  const s = snap(input ?? {}, ['niche', 'goal', 'buyerDetail', 'userOverrideMode']) ?? {};
  const niche = cleanText(s.niche, 120, 'Niche', issues).toLowerCase();
  const goal = cleanText(s.goal, 300, 'Goal', issues).toLowerCase();
  const buyerDetail = cleanText(s.buyerDetail, 1200, 'Buyer detail', issues);
  const hay = `${niche} ${goal}`;
  const rules: string[] = [
    'Sound: pitch-match SFX to BGM key (semitone shift capped ±3, n=1); payoff/reveal beats get short pre-beat music mute or filter sweep, never flat BGM through the drop (n=1); prefer semantically related diegetic SFX over generic whoosh at object-find moments (preregistered lab, transfer hypothesis).',
    'BGM choice: score audience familiarity as its own term — familiar-first under dense narration/commerce, novelty only for high-stimulation edits (choice studies, transfer hypothesis); fast tempo stretches felt duration, pleasantness/familiarity shortens it — do not crank BPM to make a long reel feel short (n=40 lab, transfer hypothesis).',
    'Hooks: aim middle concreteness — named picturable subject but withheld payoff; flag pure-tease and full-summary extremes (8,977 headline tests, small effects, transfer hypothesis); frame the gap as a gain where honest and make payoff beat the promise by one element (lab trivia, transfer hypothesis).',
    'Comedy/commerce: funniest beat must be about the thing sold; strong irrelevant jokes near the claim get softened or rewritten so punchline carries claim (ad studies, transfer hypothesis).',
    'Mood shifts: never butt-join high-energy and slow sections; breathing beat bridged by speech/ambient/silence (n=1). Talking-head beats each get own background visual, swaps on beat boundaries never mid-sentence (n=1).',
  ];
  if (/wedding|event|teaser|highlight|celebration/.test(hay)) {
    rules.push('Wedding/event: rotate establishing / emotional / easy buckets, none dominating (n=1); object-portal transition when ring/prop close-up exists — pre-throw slowdown, blur on throw only, matched overlay scale, mask behind object, overlay licence recorded (n=1).');
  }
  if (/interior|home|flat|renovation|decor|real.?estate|property/.test(hay)) {
    rules.push('Interiors: dated before-anchor (bought/rented day), owner in both states, continuous POV empty-to-lived-in, commerce in caption/comments not price overlays mid-journey (n=1).');
  }
  if (/podcast|interview|clip|talking/.test(hay)) {
    rules.push('Podcast clips: top 2–3 targeted moments per episode, bulk only on explicit override; title keyword-first ≤60 chars; loudness −23 LUFS (n=1).');
  }
  if (buyerDetail) rules.push(`Buyer-supplied detail (only figures allowed): ${buyerDetail}`);
  else rules.push('No buyer figures supplied — keep figure-free or ask; never invent amounts, prices, doses, specs, offers or results.');
  for (const i of issues) rules.push(i.message);
  return [
    `Technique sweep 23 Dec 2026 (${SWEEP_20261223_EVIDENCE}):`,
    ...rules.map((r) => `- ${r}`),
    '- Human approval gate unchanged; nothing auto-publishes; licence unknown stays unknown.',
  ].join('\n');
}
