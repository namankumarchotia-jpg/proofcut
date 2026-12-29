/**
 * Technique sweep 2026-12-16 integration (TECHNIQUE_BACKLOG.md,
 * 27 new entries; high-priority subset built here). Advisory
 * audits + prompt rules only: providerCalls 0, publishes false,
 * human approval gate unchanged, nothing clears a licence or
 * weakens an existing gate. Every technique is n=1 (one creator,
 * one secondary synthesis, or description/chapter-level YouTube);
 * thresholds are working hypotheses, not validated constants.
 * Figures only from caller/buyerDetail — never invented here.
 * Screened caller text is withheld generically, never echoed.
 */
import { techniqueTextWithheld } from './techniqueIntegration20261215';

export interface SweepIssue { code: string; severity: 'fail' | 'warn'; message: string }
const fail = (code: string, message: string): SweepIssue => ({ code, severity: 'fail', message });
const warn = (code: string, message: string): SweepIssue => ({ code, severity: 'warn', message });
export const SWEEP_20261216_EVIDENCE =
  'n=1 per technique (16 Dec 2026 sweep: Instagram food/fitness/travel, YouTube retention, readings); thresholds are working hypotheses, not validated constants';
export const SWEEP_20261216_ADVISORY = Object.freeze({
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
    issues.push(fail('sweep16_text_withheld',
      `${label} withheld — sensitive/guarantee/injection or corrupt text is never echoed or used to steer; rewrite it. Human approval gate unchanged.`));
    return '';
  }
  return v;
}
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

// --- IG: benefit-named series + hands-and-pans personality gate ---
export function benefitSeriesAudit(input: {
  seriesName?: string; niche?: string;
  beats?: Array<{ startSec: number; kind: string }>;
  runtimeSec?: number;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['seriesName', 'niche', 'beats', 'runtimeSec']);
  if (!s) return { issues: [fail('sweep16_corrupt', 'Benefit-series input corrupt — withheld.')] };
  const name = cleanText(s.seriesName, 120, 'Series name', issues);
  const niche = cleanText(s.niche, 80, 'Niche', issues).toLowerCase();
  if (name && /^(recipes?|workouts?|travel|food|fitness|vlogs?)\b/i.test(name.trim())) {
    issues.push(warn('series_named_by_dish_not_benefit',
      'Series name leads with a category, not a viewer benefit/outcome — rename around the outcome (digestion, sleep, budget) so every episode inherits the hook (n=1).'));
  }
  if (/food|recipe|cook|kitchen/.test(niche) && Array.isArray(s.beats) && num(s.runtimeSec) && s.runtimeSec > 0) {
    const firstThird = s.runtimeSec / 3;
    const hasPerson = s.beats.some((b) => isRec(b) && num(b.startSec)
      && b.startSec <= firstThird
      && /face|reaction|taste|aside|personality|to.camera/i.test(String(b.kind ?? '')));
    if (!hasPerson) issues.push(warn('hands_and_pans',
      'Food script has no face/personality beat in the first third — anonymous hands-over-pans; insert a reaction/taste/aside slot (n=1).'));
  }
  return { issues };
}

// --- IG: viral-claim test silent verdict payoff ---
export function viralClaimTestAudit(input: {
  beats?: Array<{ kind: string; holdSec?: number }>;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['beats']);
  if (!s || !Array.isArray(s.beats)) return { issues: [fail('sweep16_corrupt', 'Viral-claim input corrupt — withheld.')] };
  const kinds = s.beats.map((b) => (isRec(b) ? String(b.kind ?? '') : ''));
  if (!kinds.some((k) => /claim|hack|test/i.test(k))) {
    issues.push(warn('viral_test_no_claim_card', 'Hack-test format needs an opening claim card naming what is being tested (n=1).'));
  }
  const verdict = s.beats.find((b) => isRec(b) && /verdict|reaction|taste/i.test(String(b.kind ?? '')));
  if (!verdict) {
    issues.push(fail('viral_test_no_verdict',
      'Hack-test script ends without a verdict beat — the payoff is the silent taste/reaction verdict, held at least 1.5s, not the finished dish (n=1).'));
  } else if (num((verdict as Record<string, unknown>).holdSec)
    && ((verdict as Record<string, unknown>).holdSec as number) < 1.5) {
    issues.push(warn('viral_test_verdict_too_short', 'Verdict reaction held under 1.5s — hold it so the answer reads (n=1 hypothesis).'));
  }
  return { issues };
}

// --- IG: animated promise strip honesty gate ---
export function promiseStripAudit(input: {
  stripKind?: string; documentedMilestones?: number;
  stripMilestones?: number; labelledIllustrative?: boolean;
  answersRepsFrequency?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['stripKind', 'documentedMilestones', 'stripMilestones', 'labelledIllustrative', 'answersRepsFrequency']);
  if (!s) return { issues: [fail('sweep16_corrupt', 'Promise-strip input corrupt — withheld.')] };
  const kind = cleanText(s.stripKind, 60, 'Strip kind', issues).toLowerCase();
  if (/animat|cartoon|graphic|morph/.test(kind)) {
    const documented = num(s.documentedMilestones) ? s.documentedMilestones : 0;
    const shown = num(s.stripMilestones) ? s.stripMilestones : 0;
    if (shown > documented && s.labelledIllustrative !== true) {
      issues.push(fail('promise_strip_undocumented',
        'Animated promise strip shows milestones beyond what the creator documented and is not labelled illustrative — an animated before/after must never read as a real result. Label it illustrative or show only documented milestones.'));
    }
  }
  if (s.answersRepsFrequency === false) {
    issues.push(warn('promise_strip_unanswered_practical',
      'Day-count challenge leaves reps/frequency unanswered — viewers ask exactly that; put it on screen or in caption (n=1).'));
  }
  return { issues };
}

// --- IG: route-ledger itinerary + budget-headline credibility gate ---
export interface LedgerLeg { place?: string; cost?: number; category?: string }
export function routeLedgerAudit(input: {
  origin?: string; destination?: string; headlineTotal?: number;
  scope?: string; legs?: LedgerLeg[]; closingKind?: string;
}): { issues: SweepIssue[]; legsTotal: number | null } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['origin', 'destination', 'headlineTotal', 'scope', 'legs', 'closingKind']);
  if (!s) return { issues: [fail('sweep16_corrupt', 'Route-ledger input corrupt — withheld.')], legsTotal: null };
  cleanText(s.origin, 120, 'Origin', issues);
  cleanText(s.destination, 120, 'Destination', issues);
  const scope = cleanText(s.scope, 80, 'Scope', issues);
  if (!s.origin || !s.destination) {
    issues.push(warn('route_ledger_no_route', 'Budget-travel frame 1 needs origin and destination on screen (n=1).'));
  }
  const legs = Array.isArray(s.legs) ? s.legs : [];
  let total = 0; let complete = legs.length > 0;
  const categories = new Set<string>();
  for (const leg of legs) {
    if (!isRec(leg) || !num(leg.cost) || leg.cost < 0) { complete = false; continue; }
    total += leg.cost;
    if (typeof leg.category === 'string') categories.add(leg.category.toLowerCase());
  }
  if (!complete) {
    issues.push(fail('route_ledger_missing_cost',
      'A stop is missing its cost — every ledger row needs place + real cost from the creator; never invent a fare or price.'));
  }
  for (const needed of ['food', 'stay']) {
    if (legs.length && ![...categories].some((c) => c.includes(needed))) {
      issues.push(warn('route_ledger_missing_category',
        `Ledger has no ${needed} category — viewers ask for exactly the missing category; add it or state it is excluded.`));
    }
  }
  if (num(s.headlineTotal)) {
    if (!scope) issues.push(warn('budget_headline_no_scope',
      'Money headline needs its scope on screen (per person / per day / excluding travel) or the comments become a credibility fight (n=1).'));
    if (complete && Math.abs(total - s.headlineTotal) > 0.01) {
      issues.push(fail('budget_headline_mismatch',
        `Headline total does not equal the sum of itemised legs shown (legs sum to ${total}) — reconcile before render; discrepancy shown, headline never silently adjusted.`));
    }
  }
  const closing = cleanText(s.closingKind, 60, 'Closing kind', issues).toLowerCase();
  if (closing && /summary|recap|outro/.test(closing)) {
    issues.push(warn('route_ledger_summary_close',
      'Close on the next leg departing (open loop into the series), not a summary (n=1).'));
  }
  return { issues, legsTotal: complete ? total : null };
}

// --- YT: supporting hook + pre-payoff rehook; chapter-boundary rehook ---
export function rehookSlotAudit(input: {
  hook?: string; supportingHook?: string;
  beats?: Array<{ kind: string; startSec?: number; transition?: string }>;
  payoffStartSec?: number;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['hook', 'supportingHook', 'beats', 'payoffStartSec']);
  if (!s) return { issues: [fail('sweep16_corrupt', 'Rehook input corrupt — withheld.')] };
  const hook = cleanText(s.hook, 300, 'Hook', issues);
  const supporting = cleanText(s.supportingHook, 300, 'Supporting hook', issues);
  if (hook && !supporting) {
    issues.push(warn('no_supporting_hook',
      'Add a supporting hook: a second line that adds proof, stakes or specificity — not a paraphrase of hook 1 (n=1, description-level).'));
  } else if (hook && supporting && norm(hook) === norm(supporting)) {
    issues.push(warn('supporting_hook_paraphrase', 'Supporting hook repeats hook 1 — it must add a new reason to stay (n=1).'));
  }
  const beats = Array.isArray(s.beats) ? s.beats : [];
  if (num(s.payoffStartSec)) {
    const payoffAt: number = s.payoffStartSec;
    const rehook = beats.some((b) => isRec(b) && /rehook/i.test(String(b.kind ?? ''))
      && num(b.startSec) && b.startSec <= payoffAt
      && payoffAt - b.startSec <= 3);
    if (!rehook) issues.push(warn('no_pre_payoff_rehook',
      'No rehook within ~3s before the payoff — re-raise stakes at the "I basically get it" exit point (n=1 hypothesis).'));
  }
  let bareRun = 0;
  for (const b of beats) {
    if (!isRec(b)) continue;
    const t = String(b.transition ?? '');
    if (/boundary|chapter|section|item/i.test(String(b.kind ?? '')) || t) {
      if (/rehook|escalat|question|seamless/i.test(t)) bareRun = 0;
      else if (++bareRun >= 2) {
        issues.push(warn('bare_chapter_boundaries',
          'Two or more consecutive bare section transitions — transitions are exits; each boundary needs a reason-to-stay or an explicit seamless mark (n=1).'));
        bareRun = 0;
      }
    }
  }
  return { issues };
}

// --- YT: CTA placement by goal (pre-final-point vs front-loaded ask) ---
export type CtaGoal = 'save_share_follow' | 'lead_booking_dm';
export function ctaPlacementPlan(input: {
  goal?: string; pointCount?: number; ctaBeatIndex?: number;
  askRuntimeShare?: number; userOverride?: string;
}): { placement: 'before_final_point' | 'after_hook' | 'end'; source: 'auto' | 'user_override'; issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['goal', 'pointCount', 'ctaBeatIndex', 'askRuntimeShare', 'userOverride']);
  if (!s) return { placement: 'end', source: 'auto', issues: [fail('sweep16_corrupt', 'CTA input corrupt — withheld.')] };
  const goal = cleanText(s.goal, 80, 'Goal', issues).toLowerCase();
  let placement: 'before_final_point' | 'after_hook' | 'end' =
    /lead|booking|dm|consult|enquir|inquir/.test(goal) ? 'after_hook' : 'before_final_point';
  let source: 'auto' | 'user_override' = 'auto';
  const override = cleanText(s.userOverride, 40, 'CTA override', issues);
  if (override === 'before_final_point' || override === 'after_hook' || override === 'end') {
    placement = override; source = 'user_override';
  } else if (override) {
    issues.push(fail('cta_override_invalid', 'CTA placement override withheld — not a known placement; auto-selection used, override never echoed.'));
  }
  if (placement === 'before_final_point' && num(s.pointCount) && num(s.ctaBeatIndex)
    && s.ctaBeatIndex >= s.pointCount) {
    issues.push(warn('cta_after_final_point',
      'CTA sits after the final point, competing with swipe-away — move it before the final point so the ask rides the open loop, and still deliver the final point after it (n=1).'));
  }
  if (placement === 'after_hook' && num(s.askRuntimeShare) && s.askRuntimeShare > 0.2) {
    issues.push(warn('front_loaded_ask_too_long',
      'Front-loaded ask plus setup exceeds ~20% of runtime — one short line naming what the viewer gets, then value immediately (n=1 hypothesis).'));
  }
  return { placement, source, issues };
}

// --- YT: guess-before-reveal commitment pause ---
export function predictionPauseAudit(input: {
  runtimeSec?: number;
  pauses?: Array<{ options?: string[]; holdSec?: number; revealAnswersGuess?: boolean }>;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['runtimeSec', 'pauses']);
  if (!s) return { issues: [fail('sweep16_corrupt', 'Prediction-pause input corrupt — withheld.')] };
  const pauses = Array.isArray(s.pauses) ? s.pauses : [];
  const cap = num(s.runtimeSec) ? Math.max(1, Math.floor(s.runtimeSec / 15)) : 2;
  if (pauses.length > cap) {
    issues.push(warn('prediction_pause_overuse',
      `More than ~2 prediction pauses per 30s stalls pacing (cap ${cap} for this runtime, n=1 hypothesis).`));
  }
  for (const p of pauses) {
    if (!isRec(p)) continue;
    const opts = Array.isArray(p.options) ? p.options.filter((o) => typeof o === 'string' && o.trim()) : [];
    if (opts.length < 2) issues.push(warn('prediction_pause_no_options',
      'Guess prompt needs at least two genuinely contestable on-screen options (n=1).'));
    if (num(p.holdSec) && (p.holdSec < 1.5 || p.holdSec > 2.5)) {
      issues.push(warn('prediction_pause_hold_off',
        'Prediction hold outside 1.5–2.5s — long enough to commit to a guess, short enough not to stall (n=1 hypothesis).'));
    }
    if (p.revealAnswersGuess === false) {
      issues.push(fail('prediction_reveal_mismatch',
        'Reveal does not answer the exact guess asked — the commitment only pays if the answer resolves it.'));
    }
  }
  return { issues };
}

// --- Readings: connected vs unconnected dual-rate objective ---
export function dualRateObjectivePlan(input: {
  goal?: string; namedRecipient?: string; userOverride?: string;
}): { mode: 'grow_nonfollowers' | 'serve_followers'; scoring: string[]; issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['goal', 'namedRecipient', 'userOverride']);
  if (!s) return { mode: 'serve_followers', scoring: [], issues: [fail('sweep16_corrupt', 'Dual-rate input corrupt — withheld.')] };
  const goal = cleanText(s.goal, 120, 'Goal', issues).toLowerCase();
  let mode: 'grow_nonfollowers' | 'serve_followers' =
    /grow|non.?follower|reach|discover|new audience/.test(goal) ? 'grow_nonfollowers' : 'serve_followers';
  const override = cleanText(s.userOverride, 40, 'Objective override', issues);
  if (override === 'grow_nonfollowers' || override === 'serve_followers') mode = override;
  else if (override) issues.push(fail('dual_rate_override_invalid',
    'Objective override withheld — not a known mode; auto-selection used, override never echoed.'));
  const recipient = cleanText(s.namedRecipient, 120, 'Named recipient', issues);
  if (mode === 'grow_nonfollowers' && !recipient) {
    issues.push(warn('growth_mode_no_recipient',
      'Growth mode scores sends-per-reach (reported, weights unpublished, n=1 synthesis) — name the single person a viewer would forward this to, or the send trigger is generic.'));
  }
  return {
    mode,
    scoring: mode === 'grow_nonfollowers'
      ? ['sends-per-reach readiness', 'named-recipient forwardability', 'originality/recency (reported principles)']
      : ['likes-per-reach readiness', 'comment readiness'],
    issues,
  };
}

// --- Readings: Shorts three-stage gate ---
export function shortsThreeStageAudit(input: {
  firstFramePromise?: string; payoffDeliversPromise?: boolean;
  deadBeatCount?: number; payoffDelaySec?: number;
}): { stages: { choseToView: boolean; stayed: boolean; satisfied: boolean }; issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['firstFramePromise', 'payoffDeliversPromise', 'deadBeatCount', 'payoffDelaySec']);
  if (!s) return { stages: { choseToView: false, stayed: false, satisfied: false },
    issues: [fail('sweep16_corrupt', 'Shorts-stage input corrupt — withheld.')] };
  const promise = cleanText(s.firstFramePromise, 300, 'First-frame promise', issues);
  const choseToView = promise.trim().length >= 8;
  if (!choseToView) issues.push(warn('shorts_stage1_unclear',
    'Stage 1 (chose to view vs swipe): first frame + first line must state a clear promise (n=1 synthesis of platform statements).'));
  const stayed = !(num(s.deadBeatCount) && s.deadBeatCount > 0)
    && !(num(s.payoffDelaySec) && s.payoffDelaySec > 10);
  if (!stayed) issues.push(warn('shorts_stage2_percentage_risk',
    'Stage 2 (average percentage viewed): dead beats or a payoff delayed past ~10s risk the percentage-viewed signal (n=1 hypothesis).'));
  const satisfied = s.payoffDeliversPromise !== false;
  if (!satisfied) issues.push(fail('shorts_stage3_bait',
    'Stage 3 (satisfaction): opening promise is not literally paid off in-reel — a bait hook can win stage 1 and lose satisfaction. Rewrite the promise to what the reel delivers.'));
  return { stages: { choseToView, stayed, satisfied }, issues };
}

// --- Readings: peak-end + information-gap calibration ---
export function peakEndAudit(input: {
  beats?: Array<{ kind: string; intensity?: number }>;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['beats']);
  if (!s || !Array.isArray(s.beats) || !s.beats.length) {
    return { issues: [fail('sweep16_corrupt', 'Peak-end input corrupt or empty — withheld.')] };
  }
  const beats = s.beats.filter(isRec);
  const peakIdx = beats.reduce((best, b, i) =>
    (num(b.intensity) && b.intensity > (num(beats[best]?.intensity) ? beats[best].intensity as number : -1) ? i : best), 0);
  const peak = beats[peakIdx];
  if (!num(peak?.intensity) || peak.intensity < 7) {
    issues.push(warn('peak_end_no_peak',
      'No designated peak beat (strongest number/reveal/laugh/transformation) — steady retention with no peak is forgotten; tag one peak (n=1 synthesis).'));
  } else if (peakIdx < beats.length / 3) {
    issues.push(warn('peak_end_peak_too_early',
      'Peak lands in the first third — place the peak late enough to resolve, and cut what lowers it before cutting for length (n=1).'));
  }
  const last = beats[beats.length - 1];
  if (/cta|outro|subscribe|follow/i.test(String(last?.kind ?? ''))) {
    issues.push(warn('peak_end_cta_tail',
      'Final beat is CTA/outro boilerplate — the ending is half of what is remembered; land emotionally, then ask (n=1).'));
  }
  return { issues };
}

export function infoGapCalibration(input: {
  hook?: string; frame?: string; withheldResolution?: string;
  statesOutcome?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['hook', 'frame', 'withheldResolution', 'statesOutcome']);
  if (!s) return { issues: [fail('sweep16_corrupt', 'Info-gap input corrupt — withheld.')] };
  cleanText(s.hook, 300, 'Hook', issues);
  const frame = cleanText(s.frame, 200, 'Frame', issues);
  const withheld = cleanText(s.withheldResolution, 200, 'Withheld resolution', issues);
  if (!frame) issues.push(warn('info_gap_cryptic',
    'Hook withholds everything — curiosity needs a concrete frame (who/what/stakes) so the viewer can perceive what is missing; pure tease creates no gap (n=1 synthesis).'));
  if (frame && !withheld) issues.push(warn('info_gap_no_withhold',
    'Frame given but nothing withheld — name exactly one resolution the reel will pay off (n=1).'));
  if (s.statesOutcome === true) issues.push(warn('info_gap_spoiled',
    'Hook states the outcome outright — curiosity collapses when everything is known; withhold the resolution, keep the frame (n=1).'));
  return { issues };
}

// --- Readings: trending-audio fit-and-window gate ---
export function trendingAudioGate(input: {
  formatFitsSound?: boolean; trendStage?: string;
  soundOnValue?: boolean; userConfirmedUses?: number;
  licenceRiskChecked?: boolean;
}): { suggest: boolean; issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['formatFitsSound', 'trendStage', 'soundOnValue', 'userConfirmedUses', 'licenceRiskChecked']);
  if (!s) return { suggest: false, issues: [fail('sweep16_corrupt', 'Trending-audio input corrupt — withheld.')] };
  const stage = cleanText(s.trendStage, 40, 'Trend stage', issues).toLowerCase();
  let suggest = true;
  if (s.formatFitsSound !== true) { suggest = false;
    issues.push(warn('trending_audio_format_misfit',
      'Attached format does not match the planned structure — trend popularity is considered for new-audience recommendation with no published effect size (n=1); do not force the sound.')); }
  if (stage === 'late' || stage === 'fatigued') { suggest = false;
    issues.push(warn('trending_audio_late',
      'Trend is late/fatigued — practitioner hypothesis (n=1) is benefit concentrates early while the audio page is browsable; prefer original audio.')); }
  if (s.soundOnValue !== true) { suggest = false;
    issues.push(warn('trending_audio_no_sound_on_value',
      'No real sound-on value (beat, lyric, format recognition) — muted reels are reportedly shown less (n=1); original audio instead.')); }
  if (suggest && !num(s.userConfirmedUses)) {
    issues.push(warn('trending_audio_unconfirmed_window',
      'Record the user-confirmed use count/arrow with date — never scraped or invented — before suggesting a trending sound.'));
    suggest = false;
  }
  if (s.licenceRiskChecked !== true) {
    issues.push(warn('trending_audio_licence_unchecked',
      'Check licence/region/business-account muting risk before export; licence unknown until checked, human approval unchanged.'));
  }
  return { suggest, issues };
}

// --- Prompt block: auto-selected by niche/goal, override preserved ---
export function sweep20261216PromptBlock(input: {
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
    'Script slots: hook, supporting hook (new proof/stakes/specificity, never a paraphrase), context, a rehook within ~3s before the payoff; every section transition carries a reason-to-stay or is marked seamless.',
    'Hook calibration: give the concrete frame (who/what/stakes), withhold exactly one resolution; never pure tease, never state the outcome.',
    'Peak-end: tag one peak beat placed late enough to resolve; final beat lands emotionally before any CTA tail.',
    'Shorts three stages: first frame states a clear promise, no dead beats before payoff, and the promise is literally paid off in-reel (no bait).',
  ];
  if (/food|recipe|cook|kitchen/.test(hay)) {
    rules.push('Food: name any series by viewer benefit, not dish; face/personality beat in the first third (no anonymous hands-and-pans); hack-test topics end on a silent verdict reaction held 1.5s+, then ask for the viewer variation.');
  }
  if (/fitness|gym|workout|challenge|transformation/.test(hay)) {
    rules.push('Fitness: a promise strip may show only documented milestones unless labelled illustrative — never present animation as a real result; answer reps and frequency on screen or in caption.');
  }
  if (/travel|trip|itinerary|budget/.test(hay)) {
    rules.push('Travel/budget: origin, destination and total in frame 1; every stop is a ledger row with its real creator-supplied cost incl. food and stay; headline total must equal the sum of legs with scope stated; close on the next leg, not a summary. Never invent a fare or price.');
  }
  const cta = ctaPlacementPlan({ goal, userOverride: typeof s.userOverrideMode === 'string' ? s.userOverrideMode : undefined });
  rules.push(cta.placement === 'after_hook'
    ? 'CTA (lead/booking goal): one short ask line after the hook naming what the viewer gets, value immediately after; ask+setup under ~20% of runtime.'
    : 'CTA: place the single ask before the final point so it rides the open loop, then still deliver the final point.');
  const dual = dualRateObjectivePlan({ goal });
  rules.push(dual.mode === 'grow_nonfollowers'
    ? 'Objective grow-nonfollowers: name the single person a viewer would forward this to (sends-per-reach readiness; reported signal, weights unpublished).'
    : 'Objective serve-followers: optimise like/comment readiness for existing followers.');
  rules.push('Trending sound only when its attached format fits, the trend is early (user-confirmed count recorded, never invented), and sound-on value is real; otherwise original audio. Effect size unknown — never claim a boost.');
  if (/compar|versus|\bvs\b|ranking|quiz|before.after/.test(hay)) {
    rules.push('Comparison/ranking: one guess-before-reveal pause (two contestable options, 1.5-2.5s hold) before the reveal; reveal answers the exact guess.');
  }
  if (buyerDetail) rules.push(`Buyer-supplied detail (only figures allowed): ${buyerDetail}`);
  else rules.push('No buyer figures supplied — keep figure-free or ask; never invent amounts, costs, milestones or results.');
  for (const i of issues) rules.push(i.message);
  return [
    `Technique sweep 16 Dec 2026 (${SWEEP_20261216_EVIDENCE}):`,
    ...rules.map((r) => `- ${r}`),
    '- Human approval gate unchanged; nothing auto-publishes; licence unknown stays unknown.',
  ].join('\n');
}
