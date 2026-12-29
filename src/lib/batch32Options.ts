// Batch 32 lane D — strict dry guards (local only, zero quota).
// Wraps legacy modules probed in docs/batch32-new-options.md.
// Corrupt/unmeasured input fails closed; nothing approves, posts,
// spends, or clears rights.
// Batch 33 dedupe: captionRules / beatSyncCut / textCardTreatment /
// rapidStackGeometryAudit / sceneCardPreview / postingPackage /
// proofStats / costCalculator now enforce these guards at source, so
// the strict wrappers below only translate source verdicts into
// StrictResult (plus stricter block-vs-repair policy where noted) —
// the duplicated evasion/bounds logic that lived here was removed.
import { buildPostingPackage, hasUsableStake, isTrendClaimTag, normalizeHashtagTag, type PostingPackage, type StakeInput } from './postingPackage';
import { computeProofSummary, type ProofSummary } from './proofStats';
import { guardCaptionRepair, normalizeAndLintCaption } from './captionRules';
import { MODEL_RATES, calculateStageCost, checkCostLimits, resolveModelRate } from './costCalculator';
import { planBeatSyncCut, type BeatMap, type BeatSyncOptions, type BeatSyncPlan, type CutClipInput } from './beatSyncCut';
import { auditRapidStackGeometry, type RapidStackGeometryAudit } from './rapidStackGeometryAudit';
import { ffmpegColor, planTextCardBeats, type TextCardBeatPlan } from './textCardTreatment';
import { creatorPlaceholderPreviewState, type CreatorPlaceholderPreviewState } from './sceneCardPreview';
import type { CaptionOption, CostLimits, CreatorBaseline, PostOutcome, StageCostBreakdown } from '../types/studio';

export type StrictVerdict = 'pass' | 'warn' | 'block';
export interface StrictResult<T> { verdict: StrictVerdict; reasons: string[]; warnings: string[]; value: T | null }
const block = <T>(reasons: string[], warnings: string[] = []): StrictResult<T> => ({ verdict: 'block', reasons, warnings, value: null });
const pass = <T>(value: T, warnings: string[] = []): StrictResult<T> => ({ verdict: warnings.length ? 'warn' : 'pass', reasons: [], warnings, value });
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const stripInvisible = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036f\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g, '');

/* 1. Posting package: empty-stake hooks and trend-tag variants are
   fixed at source in batch33 (no hooks/caption invented around a
   thin stake; #viral2026/#fyp!/ZWJ variants rejected by the source
   guard). Strict policy remaining here: block the whole package on
   a thin stake / empty niche / trend vocabulary instead of passing
   a disclosed empty draft, and validate cover frame times, which
   the source still carries unchecked. */
export function strictPostingPackage(input: unknown, options: { proposedHashtags?: unknown; frameTimesSec?: unknown; reelDurationSec?: unknown } = {}): StrictResult<PostingPackage> {
  const reasons: string[] = []; const warnings: string[] = [];
  if (!isRec(input)) return block(['posting input is not an object']);
  const stake = typeof input.stakeText === 'string' ? stripInvisible(input.stakeText).trim() : '';
  if (!hasUsableStake(input.stakeText)) reasons.push('stakeText needs at least 3 supplied words — no hook may be invented around an empty stake');
  if (typeof input.niche !== 'string' || !input.niche.trim()) reasons.push('niche is empty — hashtag vocabulary cannot be bound to a niche');
  if (!Array.isArray(input.nicheHashtags) || input.nicheHashtags.some((t) => typeof t !== 'string')) reasons.push('nicheHashtags must be an array of strings');
  const vocab = Array.isArray(input.nicheHashtags) ? input.nicheHashtags as string[] : [];
  for (const raw of vocab) {
    const tag = normalizeHashtagTag(raw);
    if (isTrendClaimTag(raw)) reasons.push(`niche hashtag "${raw}" is a trend-claim variant — no live trend data`);
    else if (!/^[\p{L}\p{N}_]+$/u.test(tag)) reasons.push(`niche hashtag "${raw}" is not a single valid tag`);
  }
  const proposed = options.proposedHashtags ?? vocab;
  if (!Array.isArray(proposed) || proposed.some((t) => typeof t !== 'string')) reasons.push('proposedHashtags must be an array of strings');
  else for (const raw of proposed as string[]) {
    if (isTrendClaimTag(raw)) reasons.push(`proposed hashtag "${raw}" is a trend-claim variant (digits/punctuation/invisible characters do not launder it)`);
  }
  let frames: number[] | undefined;
  if (options.frameTimesSec !== undefined) {
    if (!Array.isArray(options.frameTimesSec) || options.frameTimesSec.length === 0) reasons.push('frameTimesSec must be a non-empty array when supplied');
    else {
      frames = options.frameTimesSec as number[];
      const dur = options.reelDurationSec;
      for (const f of frames) {
        if (!fin(f) || f < 0) reasons.push(`cover frame time ${String(f)} is not finite non-negative`);
        else if (fin(dur) && f > dur) reasons.push(`cover frame time ${f}s is beyond the ${dur}s reel`);
      }
      if (!fin(dur)) warnings.push('reel duration unmeasured — cover frame times checked for finiteness only, not against the reel end');
    }
  }
  if (reasons.length) return block(reasons, warnings);
  const pkg = buildPostingPackage({ ...(input as unknown as StakeInput), stakeText: stake }, { proposedHashtags: proposed as string[], frameTimesSec: frames });
  warnings.push('hook templates add framing not in the supplied stake ("nobody tells you", "changed how I do this") — creator must approve that framing as true before use; inventedClaim:false covers numbers/claims only');
  return pass(pkg, warnings);
}

/* 2. Proof stats: duplicate/fractional rows are fixed at source in
   batch33 (deduped by id/postedUrl, integer counts, sufficiency
   capped below 'sufficient' + no pattern under data-quality
   warnings). Strict policy remaining here: BLOCK on duplicate/
   fractional/unknown-format rows instead of passing the source's
   disclosed repair, and add paired-denominator rates, which the
   source total-based rates still mix. */
export function strictProofEvidence(baseline: unknown, outcomes: unknown): StrictResult<ProofSummary & { pairedRates: Record<string, number | null> }> {
  const reasons: string[] = []; const warnings: string[] = [];
  if (!isRec(baseline) || !Number.isInteger(baseline.followers) || (baseline.followers as number) < 0) reasons.push('baseline followers must be a non-negative integer count');
  if (!Array.isArray(outcomes)) return block([...reasons, 'outcomes is not an array']);
  const ids = new Set<string>(); const urls = new Set<string>();
  const countFields = ['views', 'reach', 'saves', 'shares', 'likes'] as const;
  outcomes.forEach((o, i) => {
    if (!isRec(o)) { reasons.push(`outcome ${i + 1} is not an object`); return; }
    if (typeof o.id !== 'string' || !o.id.trim()) reasons.push(`outcome ${i + 1} has no id — duplicates cannot be excluded`);
    else if (ids.has(o.id)) reasons.push(`outcome id "${o.id}" is duplicated — the same post must not count twice toward sufficiency`);
    else ids.add(o.id);
    if (typeof o.postedUrl === 'string' && o.postedUrl.trim()) {
      if (urls.has(o.postedUrl)) reasons.push(`postedUrl "${o.postedUrl}" is duplicated under different ids`);
      urls.add(o.postedUrl);
    }
    if (!['reel', 'carousel', 'still_post'].includes(String(o.format))) reasons.push(`outcome ${i + 1} format "${String(o.format)}" is unknown`);
    for (const f of countFields) {
      const v = o[f];
      if (v !== null && v !== undefined && (!Number.isInteger(v) || (v as number) < 0)) reasons.push(`outcome ${i + 1} ${f}=${String(v)} is not a non-negative integer count`);
    }
    if (o.followerDelta !== null && o.followerDelta !== undefined && !Number.isInteger(o.followerDelta)) reasons.push(`outcome ${i + 1} followerDelta is not an integer`);
    if (fin(o.avgWatchTimeSec) && (o.avgWatchTimeSec as number) > 180) warnings.push(`outcome ${i + 1} avgWatchTimeSec ${o.avgWatchTimeSec}s exceeds a 180s reel — verify it is not total watch time`);
  });
  if (reasons.length) return block(reasons, warnings);
  const rows = outcomes as PostOutcome[];
  const summary = computeProofSummary(baseline as CreatorBaseline, rows);
  // Paired rates: numerator and denominator from the SAME rows only.
  const pairedRates: Record<string, number | null> = {};
  let pairedWarnings = 0;
  for (const f of ['saves', 'shares', 'likes'] as const) {
    const paired = rows.filter((r) => r.reach !== null && r[f] !== null);
    const reach = paired.reduce((a, r) => a + (r.reach ?? 0), 0);
    const num = paired.reduce((a, r) => a + (r[f] ?? 0), 0);
    pairedRates[`${f}PerReachPct`] = reach > 0 && num <= reach ? Math.round((num / reach) * 1000) / 10 : null;
    if (paired.length < rows.length) { pairedWarnings++; warnings.push(`${f} rate uses ${paired.length}/${rows.length} rows reporting both reach and ${f}; source total-based rate mixes denominators`); }
  }
  if (summary.warnings.length) warnings.push(...summary.warnings);
  // Source already blocks pattern under its own warnings; mixed
  // rate denominators additionally block it here.
  return pass({ ...summary, canClaimPattern: summary.canClaimPattern && pairedWarnings === 0, pairedRates }, warnings);
}

/* 3. Caption rules: fixed at source in batch 33 (Unicode/ZWJ/spacing
   evasions, repair:false verbatim, disclaimer-safe truncation,
   fragment fallback blocked). Wrapper only maps the source verdict. */
export function strictCaption(args: { id: string; style: CaptionOption['style']; label: string; text: unknown; repair?: boolean; original?: string; sceneLabel?: string }): StrictResult<CaptionOption> {
  if (typeof args.text !== 'string' || !args.text.trim()) return block(['caption text is empty or not a string']);
  const out = normalizeAndLintCaption(args.id, args.style, args.label, args.text, { repair: args.repair });
  if (args.repair === false) {
    // Source returns user copy verbatim; any rule break blocks here
    // instead of the copy being rewritten to pass.
    if (out.text !== args.text) return block(['repair:false caption was rewritten — user copy must stay verbatim']);
    if (!out.lintPassed) return block(out.lintIssues.map((i) => `user-authored caption: ${i}`));
    return pass(out);
  }
  const warnings = out.lintPassed ? [] : [`caption still failing lint after repair: ${out.lintIssues.join('; ')}`];
  return pass(out, warnings);
}
export function strictCaptionRepair(args: { original: string; repaired: string | null | undefined; sceneLabel?: string }): StrictResult<string> {
  const guarded = guardCaptionRepair(args);
  if (!guarded.caption) return block([guarded.disclosure ?? 'caption repair blocked with no complete fallback']);
  return pass(guarded.caption, guarded.disclosure ? [guarded.disclosure] : []);
}

/* 4. Cost gate: fixed at source in batch33 (unknown model is never
   a free seat, prototype keys are unknown not NaN, omitted spend
   and inconsistent period totals fail closed in checkCostLimits).
   Strict policy remaining here: block an unknown model BEFORE
   spend unless the caller attests a free seat (source only records
   it as $0-unknown), and warn when all caps are disabled. */
export function strictStageCost(params: { stage: string; model: unknown; provider?: StageCostBreakdown['provider']; inputTokens?: number; outputTokens?: number; thoughtTokens?: number; groundingRequests?: number; explicitFreeSeat?: boolean }): StrictResult<StageCostBreakdown> {
  if (typeof params.model !== 'string' || !params.model.trim() || params.model !== params.model.trim()) return block(['model id is empty or padded — rate lookup must not guess']);
  const model = params.model;
  const resolved = resolveModelRate(model, params.provider);
  if (!resolved.known && params.explicitFreeSeat !== true) {
    return block([`model "${model}" via provider "${String(params.provider)}" has no rate card and is not an explicit free seat — unknown is not free, so paid spend would record $0 and caps would never trip`]);
  }
  const own = Object.prototype.hasOwnProperty.call(MODEL_RATES, model);
  const warnings = !resolved.known
    ? ['free seat accepted on caller attestation only — verify the provider seat is really free']
    : resolved.free && !own && params.provider === 'openrouter'
      ? ['free seat accepted on exact catalogued OpenRouter model only (batch40: a :free suffix alone never frees a model)']
      : [];
  const cost = calculateStageCost({ ...params, model });
  if (!fin(cost.costUsd) || cost.costUsd < 0) return block([`computed cost ${String(cost.costUsd)} is corrupt`], warnings);
  return pass(cost, warnings);
}
export function strictCostGate(params: { spentTodayUsd?: unknown; spentThisMonthUsd?: unknown; currentRunSpentUsd?: unknown; estimatedNextStepUsd?: unknown; limits?: Partial<CostLimits> }): StrictResult<{ allowed: true }> {
  const lim = params.limits ?? {};
  const warnings: string[] = [];
  if (lim.maxPerReelUsd === 0 && lim.maxDailyUsd === 0 && lim.maxMonthlyUsd === 0) warnings.push('all cost caps are 0 = disabled — spend is uncapped; confirm this is intended');
  // Omitted/corrupt spend, missing limits and inconsistent period
  // totals all fail closed in the source check; map its verdict.
  const check = checkCostLimits({
    spentTodayUsd: params.spentTodayUsd as number,
    spentThisMonthUsd: params.spentThisMonthUsd as number,
    currentRunSpentUsd: params.currentRunSpentUsd as number,
    estimatedNextStepUsd: params.estimatedNextStepUsd as number,
    limits: lim as CostLimits,
  });
  if (!check.allowed) return block([check.reason ?? `blocked by ${check.blockedBy}`], warnings);
  return pass({ allowed: true as const }, warnings);
}

/* 5. Visual/timing geometry: fixed at source in batch 33 (beat
   source/BPM/hook/downbeat validation, bounded text-card beats,
   ffmpeg colour injection, rapid audit unmeasured-on-empty,
   placeholder overflow blocked). Wrappers only map source verdicts. */
export function strictFfmpegColor(cssHex: unknown): StrictResult<string> {
  try { return pass(ffmpegColor(cssHex as string)); }
  catch (e) { return block([e instanceof Error ? e.message : String(e)]); }
}
export function strictBeatPlan(clips: unknown, beatMap: unknown, opts: BeatSyncOptions = {}): StrictResult<BeatSyncPlan> {
  const plan = planBeatSyncCut(clips as CutClipInput[], beatMap as BeatMap, opts);
  if (!plan.ok) return block(plan.errors);
  if (plan.speedRampSuggestions.some((x) => x.shotIndex < 0)) return block(['a speed-ramp suggestion points at shotIndex -1 (clip never starts a shot)']);
  return pass(plan);
}
export function strictTextCardBeats(durationSec: unknown): StrictResult<TextCardBeatPlan> {
  try {
    const plan = planTextCardBeats(durationSec as number);
    return pass(plan, (durationSec as number) > 180 ? ['duration exceeds a 180s reel — verify scene timing'] : []);
  } catch (e) { return block([e instanceof Error ? e.message : String(e)]); }
}
export function strictRapidGeometry(params: { titleText: unknown; labels: unknown; frameW?: unknown; frameH?: unknown }): StrictResult<RapidStackGeometryAudit> {
  const audit = auditRapidStackGeometry({
    titleText: params.titleText as string,
    labels: params.labels as string[],
    frameW: params.frameW as number | undefined,
    frameH: params.frameH as number | undefined,
  });
  if (!audit.measured || audit.verdict !== 'pass') {
    return block([...audit.hardFailures, ...audit.safeZoneViolations, ...audit.overlaps], audit.warnings);
  }
  return pass(audit, audit.warnings);
}
export function strictPlaceholderFit(params: { text: unknown; width: unknown; height: unknown }): StrictResult<CreatorPlaceholderPreviewState> {
  try {
    const state = creatorPlaceholderPreviewState({
      text: params.text as string,
      width: params.width as number,
      height: params.height as number,
    });
    return pass(state);
  } catch (e) { return block([e instanceof Error ? e.message : String(e)]); }
}
