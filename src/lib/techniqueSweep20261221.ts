/**
 * Technique sweep 2026-12-21 integration (TECHNIQUE_BACKLOG.md;
 * high-priority subset built here). Advisory audits + prompt
 * rules only: providerCalls 0, publishes false, human approval
 * gate unchanged, nothing clears a licence or weakens an
 * existing gate. Creator techniques n=1; readings techniques
 * peer-reviewed in other contexts, transfer to reels is a
 * hypothesis; thresholds are working hypotheses. Figures only
 * from caller/buyerDetail — never invented here. Screened
 * caller text withheld generically, never echoed.
 */
import { techniqueTextWithheld } from './techniqueIntegration20261215';

export interface SweepIssue { code: string; severity: 'fail' | 'warn'; message: string }
const fail = (code: string, message: string): SweepIssue => ({ code, severity: 'fail', message });
const warn = (code: string, message: string): SweepIssue => ({ code, severity: 'warn', message });
export const SWEEP_20261221_EVIDENCE =
  'n=1 per creator technique (21 Dec 2026 sweep: Instagram/YouTube hooks, sound, CTA, comedy, tech, finance); readings peak-pause, knowability, BGM congruence, interrupt habituation peer-reviewed in stand-up/trivia/film/lab contexts, transfer to reels is a hypothesis; thresholds are working hypotheses, not validated constants; creator/vendor numbers are claims';
export const SWEEP_20261221_ADVISORY = Object.freeze({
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
    issues.push(fail('sweep21_text_withheld',
      `${label} withheld — sensitive/guarantee/injection or corrupt text is never echoed or used to steer; rewrite it. Human approval gate unchanged.`));
    return '';
  }
  return v;
}
const hasText = (v: unknown): v is string =>
  typeof v === 'string' && v.trim().length > 0 && !techniqueTextWithheld(v);
const textList = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter(hasText).map((t) => t.trim()) : [];

// --- IG: SFX breakdown stacked timeline (@alvinjjuan) ---
export function sfxTimelineBreakdownAudit(input: {
  scenes?: Array<{ durationSec?: number; soundLayers?: string[] }>;
  trackStripRendered?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['scenes', 'trackStripRendered']);
  if (!s) return { issues: [fail('sweep21_corrupt', 'SFX breakdown input corrupt — withheld.')] };
  const scenes = Array.isArray(s.scenes) ? s.scenes.filter(isRec) : [];
  if (scenes.some((sc) => num(sc.durationSec) && sc.durationSec > 2 && textList(sc.soundLayers).length === 0)) {
    issues.push(warn('sfx_scene_no_sound_layer',
      'Scene over ~2s has no sound-layer entry — every scene needs ambience/foley/hit/music or an intentional silence tag (n=1).'));
  }
  if (s.trackStripRendered !== true) {
    issues.push(warn('sfx_no_track_strip',
      'Render the per-scene SFX track strip in approval QA so hits landing off-cut are visible before export (n=1).'));
  }
  return { issues };
}

// --- IG: incentive-named CTA (@itsmodernmillie, claim unverified) ---
export function incentiveNamedCtaAudit(input: {
  goal?: string; ctaText?: string; keyword?: string; namedAsset?: string;
  commentReplyText?: string; dmText?: string;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['goal', 'ctaText', 'keyword', 'namedAsset', 'commentReplyText', 'dmText']);
  if (!s) return { issues: [fail('sweep21_corrupt', 'CTA input corrupt — withheld.')] };
  const goal = String(s.goal ?? '').toLowerCase();
  const leadGoal = /lead|comment|dm|download|signup/.test(goal);
  if (leadGoal && !hasText(s.namedAsset)) {
    issues.push(fail('cta_incentive_not_named',
      'Lead/comment CTA names no concrete asset the keyword delivers — specificity is the mechanism, vague CTAs fail (n=1, creator claim unverified).'));
  }
  if (leadGoal && hasText(s.keyword) && (!hasText(s.commentReplyText) || !hasText(s.dmText))) {
    issues.push(warn('cta_reply_dm_pair_missing',
      'Export pack needs comment-reply text and DM text as a pair so the thread stays visibly active (n=1).'));
  }
  if (hasText(s.ctaText) && /comment below|let me know|thoughts\?/i.test(s.ctaText) && !hasText(s.namedAsset)) {
    issues.push(warn('cta_vague_imperative',
      'Vague CTA imperative with no named incentive — name the exact asset or change the goal (n=1).'));
  }
  return { issues };
}

// --- IG: BGM intent-by-format router (@kienobifilms) ---
export function bgmIntentRouterAudit(input: {
  intent?: string; durationSec?: number; instrumentation?: string;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['intent', 'durationSec', 'instrumentation']);
  if (!s) return { issues: [fail('sweep21_corrupt', 'BGM router input corrupt — withheld.')] };
  const intent = String(s.intent ?? '').toLowerCase();
  const inst = String(s.instrumentation ?? '').toLowerCase();
  if (!intent) issues.push(warn('bgm_intent_untagged',
    'Tag reel intent (story/comedy/text-card/demo) before BGM selection — route by intent+duration before BPM (n=1).'));
  if (/story|emotional|narrative/.test(intent) && /fast|beat|edm|phonk|trap/.test(inst)) {
    issues.push(warn('bgm_intent_instrumentation_mismatch',
      'Fast-beat track under a story reel — story routes to sparse/slow instrumentation first (n=1).'));
  }
  if (num(s.durationSec) && s.durationSec <= 8 && /piano|sparse|ambient|slow/.test(inst)) {
    issues.push(warn('bgm_short_reel_sparse_track',
      'Very short text reel with sparse/slow track — short formats route to fast beats (n=1, threshold hypothesis).'));
  }
  if (/comedy|funny/.test(intent) && inst && !/woodwind|quirky|pizzicato|marimba|ukulele|comic/.test(inst)) {
    issues.push(warn('bgm_comedy_instrumentation_mismatch',
      'Comedy intent without quirky instrumentation family — check the intent router before BPM (n=1).'));
  }
  return { issues };
}

// --- IG: gossip-relay analogy stacking (@aiyyoshraddha) ---
export function gossipRelayAnalogyAudit(input: {
  incident?: string; characters?: string[]; analogies?: string[];
  verdictLine?: string; audienceQuestion?: string;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['incident', 'characters', 'analogies', 'verdictLine', 'audienceQuestion']);
  if (!s) return { issues: [fail('sweep21_corrupt', 'Gossip-relay input corrupt — withheld.')] };
  if (!hasText(s.incident)) issues.push(warn('gossip_no_incident',
    'Gossip-relay needs one clear incident retold to outsiders/family (n=1).'));
  const chars = textList(s.characters); const analogies = textList(s.analogies);
  if (chars.length < 2) issues.push(warn('gossip_characters_low',
    'At least two relay characters, each adding their own analogy (n=1).'));
  if (analogies.length < chars.length) issues.push(warn('gossip_analogy_per_character_missing',
    'Every relay character adds one domestic-world analogy — analogies are the retention ladder (n=1).'));
  if (!hasText(s.verdictLine)) issues.push(warn('gossip_no_verdict',
    'Close the relay on a verdict line before the audience question (n=1).'));
  if (!hasText(s.audienceQuestion)) issues.push(warn('gossip_no_audience_question',
    'End on a direct question answerable in one comment (n=1).'));
  return { issues };
}

// --- YT: before/timeline/after SFX sandwich (Gaku Lange) ---
export function sfxAbSandwichAudit(input: {
  rawClipIds?: string[]; afterClipIds?: string[]; timelineInsert?: boolean;
  rawLabelled?: boolean; voiceoverPresent?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['rawClipIds', 'afterClipIds', 'timelineInsert', 'rawLabelled', 'voiceoverPresent']);
  if (!s) return { issues: [fail('sweep21_corrupt', 'SFX sandwich input corrupt — withheld.')] };
  const raw = textList(s.rawClipIds); const after = textList(s.afterClipIds);
  if (raw.length === 0 || raw.join('|') !== after.join('|')) {
    issues.push(fail('sfx_ab_shots_mismatch',
      'Raw and after passes must use identical shots in identical order or the A/B comparison is dishonest (n=1).'));
  }
  if (s.timelineInsert !== true) issues.push(warn('sfx_ab_no_timeline_insert',
    'Middle pass shows the timeline layers between raw and enhanced (n=1).'));
  if (s.rawLabelled !== true) issues.push(warn('sfx_ab_raw_unlabelled',
    'Label the raw pass as raw captured audio (n=1).'));
  return { issues };
}

// --- YT: audio demo as chapter cut-trigger (Gaku Lange) ---
export function audioDemoChapterAudit(input: {
  chapters?: Array<{ name?: string; demoHeard?: boolean; cutOnTransient?: boolean }>;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['chapters']);
  if (!s) return { issues: [fail('sweep21_corrupt', 'Audio chapter input corrupt — withheld.')] };
  const chapters = Array.isArray(s.chapters) ? s.chapters.filter(isRec) : [];
  if (chapters.length === 0) issues.push(warn('audio_chapters_missing',
    'Sound list needs chapters each demonstrating the item audibly (n=1).'));
  if (chapters.some((c) => c.demoHeard !== true)) {
    issues.push(fail('audio_chapter_described_not_heard',
      'A chapter describes a sound the viewer never hears — the demo is the chapter boundary (n=1).'));
  }
  if (chapters.some((c) => c.cutOnTransient !== true)) {
    issues.push(warn('audio_chapter_cut_off_transient',
      'Sync the chapter cut frame to the SFX transient (n=1).'));
  }
  return { issues };
}

// --- YT: taxonomy montage PiP (the Creator Lane) ---
export function taxonomyMontageAudit(input: {
  variants?: Array<{ label?: string; exemplarClip?: boolean; durationSec?: number }>;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['variants']);
  if (!s) return { issues: [fail('sweep21_corrupt', 'Taxonomy montage input corrupt — withheld.')] };
  const variants = Array.isArray(s.variants) ? s.variants.filter(isRec) : [];
  if (variants.length < 5 || variants.length > 7) {
    issues.push(warn('taxonomy_variant_count',
      'Taxonomy montage carries 5-7 labelled variants (n=1, range is a working hypothesis).'));
  }
  if (variants.some((v) => v.exemplarClip !== true)) {
    issues.push(fail('taxonomy_variant_no_exemplar',
      'Every variant needs a real exemplar clip, not a text card (n=1).'));
  }
  if (variants.some((v) => num(v.durationSec) && v.durationSec > 3)) {
    issues.push(warn('taxonomy_variant_too_long',
      'Each exemplar stays ~3s or under in the fixed PiP+banner layout (n=1).'));
  }
  if (variants.some((v) => !hasText(v.label))) {
    issues.push(warn('taxonomy_variant_unlabelled', 'Every variant carries its category banner label (n=1).'));
  }
  return { issues };
}

// --- YT: elimination list (Finance With Sharan; figures are claims) ---
export function eliminationListAudit(input: {
  items?: Array<{ label?: string; eliminated?: boolean; criterion?: string }>;
  figuresSourced?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['items', 'figuresSourced']);
  if (!s) return { issues: [fail('sweep21_corrupt', 'Elimination list input corrupt — withheld.')] };
  const items = Array.isArray(s.items) ? s.items.filter(isRec) : [];
  if (items.length < 3) issues.push(warn('elimination_items_low',
    'Elimination funnel needs a visible list entering full before strikes (n=1).'));
  if (items.some((i) => i.eliminated === true && !hasText(i.criterion))) {
    issues.push(fail('elimination_no_criterion',
      'Every strikethrough elimination needs its stated criterion/reason tag (n=1).'));
  }
  if (!items.some((i) => i.eliminated !== true)) {
    issues.push(warn('elimination_no_survivor', 'Highlight the survivor(s) after eliminations (n=1).'));
  }
  if (s.figuresSourced !== true) {
    issues.push(fail('elimination_figures_unsourced',
      'Tickers/numbers must be buyer-supplied or sourced — never invented (creator figures are claims).'));
  }
  return { issues };
}

// --- YT: progressive milestone table (warikoo; figures are claims) ---
export function progressiveTableAudit(input: {
  rows?: Array<{ label?: string; spokenAtSec?: number; shownAtSec?: number }>;
  assumptionsPinned?: boolean; figuresSourced?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['rows', 'assumptionsPinned', 'figuresSourced']);
  if (!s) return { issues: [fail('sweep21_corrupt', 'Progressive table input corrupt — withheld.')] };
  const rows = Array.isArray(s.rows) ? s.rows.filter(isRec) : [];
  if (rows.length < 2) issues.push(warn('table_rows_low',
    'Progressive table builds row by row across milestones (n=1).'));
  if (rows.some((r) => num(r.shownAtSec) && num(r.spokenAtSec) && r.shownAtSec < r.spokenAtSec - 0.5)) {
    issues.push(fail('table_row_shown_before_spoken',
      'A row appears before narration reaches it — full table never precedes its last spoken row (n=1).'));
  }
  if (s.assumptionsPinned !== true) issues.push(warn('table_assumptions_unpinned',
    'Pin assumptions (rates/returns) on screen for the whole table build (n=1).'));
  if (s.figuresSourced !== true) issues.push(fail('table_figures_unsourced',
    'Comparison figures must be buyer-supplied or sourced — never invented (creator figures are claims).'));
  return { issues };
}

// --- YT: claim > circled proof <=5s (Steve | Call to Leap) ---
export function claimProofWindowAudit(input: {
  superlativeClaim?: boolean; proofAtSec?: number; proofBuyerSupplied?: boolean;
  proofCircled?: boolean; summaryGrid?: boolean; identifiersRedacted?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['superlativeClaim', 'proofAtSec', 'proofBuyerSupplied', 'proofCircled', 'summaryGrid', 'identifiersRedacted']);
  if (!s) return { issues: [fail('sweep21_corrupt', 'Claim-proof input corrupt — withheld.')] };
  if (s.superlativeClaim === true && !(num(s.proofAtSec) && s.proofAtSec <= 5)) {
    issues.push(fail('claim_proof_window_missed',
      'Superlative claim needs a proof beat within ~5s or the claim is softened (n=1, window is a hypothesis).'));
  }
  if (s.superlativeClaim === true && s.proofBuyerSupplied !== true) {
    issues.push(fail('claim_proof_not_buyer_supplied',
      'Proof screenshot/source must be buyer-supplied — never fabricate balances or proof (n=1).'));
  }
  if (s.proofCircled !== true && s.superlativeClaim === true) {
    issues.push(warn('claim_proof_not_circled', 'Circle/highlight the proof figure region (n=1).'));
  }
  if (s.identifiersRedacted !== true && s.superlativeClaim === true) {
    issues.push(fail('claim_proof_identifiers_visible',
      'Redact account identifiers in any proof screenshot before render.'));
  }
  return { issues };
}

// --- YT: price anchor + limitation beat (TechBar; prices are claims) ---
export function priceAnchorLimitationAudit(input: {
  pricePairFirst3s?: boolean; limitationBeat?: boolean; verdictAfterLimitation?: boolean;
  pricesDatedSourced?: boolean; compatibilityCard?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['pricePairFirst3s', 'limitationBeat', 'verdictAfterLimitation', 'pricesDatedSourced', 'compatibilityCard']);
  if (!s) return { issues: [fail('sweep21_corrupt', 'Price-anchor input corrupt — withheld.')] };
  if (s.pricePairFirst3s !== true) issues.push(warn('tech_no_price_pair_hook',
    'Open on benchmark-vs-challenger price pair in the first ~3s (n=1).'));
  if (s.limitationBeat !== true || s.verdictAfterLimitation !== true) {
    issues.push(fail('tech_limitation_beat_missing',
      'Mandatory limitation beat before the verdict — trust gate for tech demos (n=1).'));
  }
  if (s.pricesDatedSourced !== true) issues.push(fail('tech_prices_undated',
    'Price anchors must be dated/sourced — no stale-price anchor (creator prices are claims).'));
  if (s.compatibilityCard !== true) issues.push(warn('tech_no_compatibility_card',
    'Show compatibility tick/cross card with the limitation beat (n=1).'));
  return { issues };
}

// --- YT: frequency-band SFX layering (Herman Huang) ---
export function frequencyBandSfxAudit(input: {
  transitions?: Array<{ bands?: string[] }>; packFamilies?: string[];
  reverseRiserTransitions?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['transitions', 'packFamilies', 'reverseRiserTransitions']);
  if (!s) return { issues: [fail('sweep21_corrupt', 'Band SFX input corrupt — withheld.')] };
  const transitions = Array.isArray(s.transitions) ? s.transitions.filter(isRec) : [];
  const hasAllBands = (bands: string[]) => {
    const b = bands.map((x) => x.toLowerCase());
    return b.some((x) => /high/.test(x)) && b.some((x) => /mid/.test(x)) && b.some((x) => /low/.test(x));
  };
  if (transitions.some((t) => !hasAllBands(textList(t.bands)))) {
    issues.push(warn('sfx_transition_bands_missing',
      'Transition SFX renders as high+mid+low band stack at one timestamp or it sounds thin (n=1).'));
  }
  if (textList(s.packFamilies).length > 1) {
    issues.push(warn('sfx_pack_incoherent',
      'One coherent SFX pack family per reel unless deliberate contrast (n=1).'));
  }
  return { issues };
}

// --- Readings: peak-surprise pause coupling (Ma et al 2026, transfer hypothesis) ---
export function peakPauseCouplingAudit(input: {
  beats?: Array<{ surpriseScore?: number; pauseBeforeMs?: number }>;
}): { issues: SweepIssue[]; peakMeanRatio: number | null } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['beats']);
  if (!s) return { issues: [fail('sweep21_corrupt', 'Peak-pause input corrupt — withheld.')], peakMeanRatio: null };
  const beats = (Array.isArray(s.beats) ? s.beats.filter(isRec) : [])
    .filter((b) => num(b.surpriseScore));
  if (beats.length < 3) {
    issues.push(warn('comedy_beats_low',
      'Designate beats with surprise scores so one peak can be identified (peer-reviewed stand-up, transfer hypothesis).'));
    return { issues, peakMeanRatio: null };
  }
  const scores = beats.map((b) => b.surpriseScore as number);
  const peak = Math.max(...scores);
  const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
  const ratio = mean > 0 ? peak / mean : null;
  if (ratio !== null && ratio < 1.4) {
    issues.push(warn('comedy_no_peak_beat',
      'No single peak beat stands above the rest — spend structure on one biggest surprise, not many medium jokes (transfer hypothesis; ratio threshold is a working hypothesis).'));
  }
  const pauses = beats.map((b) => (num(b.pauseBeforeMs) ? b.pauseBeforeMs : null));
  if (pauses.every((p) => p !== null)) {
    const ps = pauses as number[];
    const peakIdx = scores.indexOf(peak);
    if (Math.max(...ps) - Math.min(...ps) < 80) {
      issues.push(warn('comedy_pauses_flat',
        'Pause lengths are flat across beats — scale the pre-beat pause with rated surprise (transfer hypothesis).'));
    } else if (ps[peakIdx] !== Math.max(...ps)) {
      issues.push(warn('comedy_longest_pause_not_at_peak',
        'Longest pause belongs before the peak beat (transfer hypothesis).'));
    }
  }
  return { issues, peakMeanRatio: ratio };
}

// --- Readings: knowability hook (Recht & Yeung 2026, transfer hypothesis) ---
export function knowabilityHookAudit(input: {
  candidateAnswers?: string[]; answerWithheld?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['candidateAnswers', 'answerWithheld']);
  if (!s) return { issues: [fail('sweep21_corrupt', 'Knowability input corrupt — withheld.')] };
  const candidates = textList(s.candidateAnswers);
  if (candidates.length < 2) {
    issues.push(warn('hook_candidates_low',
      'Hook seeds fewer than 2 plausible candidate answers — curiosity tracks perceived retrievability; show options/contenders/brackets (peer-reviewed trivia, transfer hypothesis).'));
  }
  if (candidates.length > 4) {
    issues.push(warn('hook_candidates_many',
      'More than ~4 candidates dilutes the guess set — keep 2-3 plausible answers (working hypothesis).'));
  }
  if (s.answerWithheld !== true && candidates.length >= 2) {
    issues.push(warn('hook_answer_not_withheld',
      'Withhold which candidate is right after seeding the set (transfer hypothesis).'));
  }
  return { issues };
}

// --- Readings: BGM mood congruence (Boltz 2004, transfer hypothesis) ---
export function bgmMoodCongruenceAudit(input: {
  segments?: Array<{ sceneEmotion?: string; bgmEmotion?: string; ironicBeat?: boolean }>;
  goal?: string;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['segments', 'goal']);
  if (!s) return { issues: [fail('sweep21_corrupt', 'BGM congruence input corrupt — withheld.')] };
  const segments = Array.isArray(s.segments) ? s.segments.filter(isRec) : [];
  const norm = (v: unknown) => String(v ?? '').toLowerCase().trim();
  const mismatched = segments.filter((seg) =>
    norm(seg.sceneEmotion) && norm(seg.bgmEmotion) &&
    norm(seg.sceneEmotion) !== norm(seg.bgmEmotion) && seg.ironicBeat !== true);
  if (mismatched.length > 0) {
    issues.push(warn('bgm_mood_incongruent',
      'Scene/BGM emotion mismatch without an explicit ironic-beat tag — incongruence splits encoding and may hurt message recall (peer-reviewed film, transfer hypothesis).'));
  }
  if (segments.some((seg) => !norm(seg.sceneEmotion) || !norm(seg.bgmEmotion))) {
    issues.push(warn('bgm_emotion_untagged',
      'Tag scene emotion and BGM emotion per segment so congruence is checkable (transfer hypothesis).'));
  }
  return { issues };
}

// --- Readings: interrupt-type habituation (J Neurosci 2004, dosing hypothesis) ---
export function interruptRotationAudit(input: {
  interrupts?: string[]; batchInterruptTypes?: string[];
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['interrupts', 'batchInterruptTypes']);
  if (!s) return { issues: [fail('sweep21_corrupt', 'Interrupt rotation input corrupt — withheld.')] };
  const types = textList(s.interrupts).map((t) => t.toLowerCase());
  const counts = new Map<string, number>();
  for (const t of types) counts.set(t, (counts.get(t) ?? 0) + 1);
  if ([...counts.values()].some((c) => c >= 3)) {
    issues.push(warn('interrupt_type_repeated',
      'Same interrupt type 3+ times — novelty habituates fast; rotate modalities and reserve the most novel for the mid-reel sag (peer-reviewed mechanism, dosing hypothesis).'));
  }
  const batch = textList(s.batchInterruptTypes).map((t) => t.toLowerCase());
  if (batch.length >= 3 && new Set(batch).size === 1) {
    issues.push(warn('interrupt_batch_monotone',
      'Same interrupt across the whole batch habituates across the feed — rotate at batch level too (dosing hypothesis).'));
  }
  return { issues };
}

export function sweep20261221PromptBlock(input: {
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
    'Hook knowability: seed 2-3 plausible candidate answers (options/contenders/brackets) in the first ~3s, then withhold which is right; 0-1 candidates is too cryptic or spoiled (peer-reviewed trivia, transfer hypothesis).',
    'Pattern interrupts rotate by type (zoom/SFX/scene/text/silence/face) — never the same type 3+ times; reserve the most novel for the mid-reel sag (habituation mechanism, dosing hypothesis).',
    'BGM: route by intent+duration before BPM (story sparse/slow, comedy quirky, very short text fast beats, n=1) and keep scene/BGM emotion congruent unless the beat is explicitly ironic (peer-reviewed film, transfer hypothesis).',
    'CTA for lead/comment goals names the exact asset the keyword delivers, with comment-reply + DM text as a pair; vague imperatives fail (n=1).',
  ];
  if (/comedy|sketch|funny|meme|relatable/.test(hay)) {
    rules.push('Comedy: one peak beat clearly above the rest, longest pause before it scaled to surprise, not flat pauses (peer-reviewed stand-up, transfer hypothesis). Gossip-relay: incident retold to family/outsiders, each character adds one domestic analogy, verdict line, one-comment audience question (n=1).');
  }
  if (/finance|money|invest|stock|etf|tax|budget/.test(hay)) {
    rules.push('Finance: elimination list enters full, each strikethrough carries its criterion, survivors highlighted; progressive A-vs-B table rows appear only as narration reaches them, assumptions pinned; superlative claims get buyer-supplied circled proof within ~5s or soften, identifiers redacted, summary-grid end card. Never invent tickers, figures or balances (n=1 formats, creator figures are claims).');
  }
  if (/tech|gadget|phone|product|review|app|ai tool/.test(hay)) {
    rules.push('Tech demo: frame 1 benchmark-vs-challenger price pair (dated/sourced prices only), mandatory limitation beat with compatibility card before any verdict (n=1).');
  }
  if (/edit|sound|sfx|music|creator|tutorial|education|teach/.test(hay)) {
    rules.push('Sound/tutorial: SFX A/B sandwich raw-labelled > timeline layers > identical shots enhanced; sound-list chapters are audible demos cut on the transient, never described-not-heard; taxonomy montage 5-7 labelled variants with real exemplars <=~3s in PiP+banner; transition SFX high+mid+low band stack, one pack family per reel; per-scene track strip in QA, no scene >~2s without a sound layer or intentional silence (n=1).');
  }
  if (buyerDetail) rules.push(`Buyer-supplied detail (only figures allowed): ${buyerDetail}`);
  else rules.push('No buyer figures supplied — keep figure-free or ask; never invent amounts, prices, specs, offers or results.');
  for (const i of issues) rules.push(i.message);
  return [
    `Technique sweep 21 Dec 2026 (${SWEEP_20261221_EVIDENCE}):`,
    ...rules.map((r) => `- ${r}`),
    '- Human approval gate unchanged; nothing auto-publishes; licence unknown stays unknown.',
  ].join('\n');
}
