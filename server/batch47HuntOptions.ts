// Batch 47 part C — problem hunt guards + new dry quality options.
// Batch 48A: owners fixed at source; these strict guards remain
// defence-in-depth (same or stricter bounds, null-aware).
// Hunted fresh: contrast, costCalculator, ffmpegFilters,
// nightLuminance, rapidStackGeometryAudit, textCardTreatment,
// typeScale. Probes temp-dir only, fake numbers; no ledger/store/
// data touched, no provider calls. Guards only: owners NOT edited
// here; BATCH47_OWNER_FIXES ranks source fixes. Dry, fail-closed,
// providerCalls 0, publishes false, licence verbatim, approval
// gate untouched.
import {
  compositeOver, contrastRatio, parseCssRgbAlpha, parseHex,
  pickReadableText, relativeLuminance,
} from '../src/lib/contrast';
import {
  DEFAULT_COST_LIMITS, MODEL_RATES, calculateStageCost,
  checkCostLimits, computeSpendTotals, formatInr, formatUsd,
  projectMonthlyCreatorCost, resolveModelRate,
} from '../src/lib/costCalculator';
import {
  atempoChain, buildBlurFillReframe, buildLumaKeyMask,
  buildOpacityFilter, buildSafeZoneGuides, buildSpeedRamp,
  buildXfadeStep, easingExpr,
} from '../src/lib/ffmpegFilters';
import {
  auditNightLuminance, relativeLuminanceOfHex,
  sanitizeNightLuminanceSamples,
} from '../src/lib/nightLuminance';
import { auditRapidStackGeometry } from '../src/lib/rapidStackGeometryAudit';
import {
  TEXT_CARD_HAIRLINE_Y_FRACS, ffmpegColor, planTextCardBeats,
  textCardLayout, textCardRuleFilledSegments, textCardScaleAt,
} from '../src/lib/textCardTreatment';
import {
  TYPE_SCALE_PRESET_IDS, TYPE_SCALE_PRESETS, deriveTypeScale,
  typeScaleSize,
} from '../src/lib/typeScale';
import type { QuotaLane } from './quotaBudget';

export type StrictVerdict = 'pass' | 'warn' | 'block';
export interface StrictResult<T> {
  verdict: StrictVerdict; reasons: string[]; warnings: string[]; value: T | null;
}
const block = <T>(reasons: string[], warnings: string[] = []): StrictResult<T> =>
  ({ verdict: 'block', reasons, warnings, value: null });
const pass = <T>(value: T, warnings: string[] = []): StrictResult<T> =>
  ({ verdict: warnings.length ? 'warn' : 'pass', reasons: [], warnings, value });
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
export const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}]/u;
const cleanText = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max && !INVISIBLE.test(v);
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const DIGIT_RANGES = [0x0660, 0x06f0, 0x07c0, 0x0966, 0x09e6, 0x0a66, 0x0ae6,
  0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66, 0x0de6, 0x0e50, 0x0ed0, 0x0f20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90, 0x1b50,
  0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0, 0xa9f0, 0xaa50,
  0xabf0, 0xff10];
const DIGITS: Record<string, string> = {};
for (const base of DIGIT_RANGES) {
  for (let d = 0; d <= 9; d++) DIGITS[String.fromCodePoint(base + d)] = String(d);
}
'⁰¹²³⁴⁵⁶⁷⁸⁹'.split('').forEach((ch, i) => { DIGITS[ch] = String(i); });
'₀₁₂₃₄₅₆₇₈₉'.split('').forEach((ch, i) => { DIGITS[ch] = String(i); });
const normalizeDigits = (s: string) => s.replace(/./gu, (ch) => DIGITS[ch] ?? ch);
const figures = (s: string) =>
  [...normalizeDigits(s).matchAll(/\d[\d,]*(?:\.\d+)?/g)].map((m) => m[0].replace(/,/g, ''));
export function sensitiveHit(text: string): boolean {
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(text)
    || (normalizeDigits(text).match(/\d[\d -]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || /\b(otp|cvv|password|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text);
}
const PLACEHOLDER = /\[.*\]|placeholder|lorem|todo/i;
const tryOwner = <T>(fn: () => T): T | null => {
  try { return fn(); } catch { return null; }
};

// 1. rapidStackGeometryAudit — WORST: a phone-number title audits
// measured/fits; 500 labels verdict pass; sensitive handle/CTA
// unchecked. Geometry pass must never bless sensitive text.
export function strictRapidGeometry(params: unknown): StrictResult<{
  audit: ReturnType<typeof auditRapidStackGeometry>;
}> {
  if (!isRec(params) || !cleanText(params.titleText, 200)
    || PLACEHOLDER.test(params.titleText) || sensitiveHit(params.titleText)) {
    return block(['title missing/corrupt/invisible/placeholder/sensitive — geometry never blesses sensitive text as measured/fits']);
  }
  if (!Array.isArray(params.labels) || params.labels.length === 0
    || params.labels.length > 12
    || params.labels.some((l) => !cleanText(l, 120)
      || PLACEHOLDER.test(l as string) || sensitiveHit(l as string))) {
    return block(['labels missing/empty/over 12/corrupt/sensitive — bounded at guard and owner']);
  }
  for (const f of ['handle', 'endCardCtaText'] as const) {
    if (params[f] !== undefined
      && (!cleanText(params[f], 120) || sensitiveHit(params[f] as string)
        || PLACEHOLDER.test(params[f] as string))) {
      return block([`${f} corrupt/sensitive/placeholder — withheld`]);
    }
  }
  for (const f of ['frameW', 'frameH'] as const) {
    if (params[f] !== undefined
      && (!Number.isInteger(params[f]) || (params[f] as number) < 16
        || (params[f] as number) > 7680)) {
      return block([`${f} corrupt/outside integer 16..7680 — geometry unmeasured`]);
    }
  }
  const audit = auditRapidStackGeometry(params as never);
  if (!audit.measured || audit.verdict !== 'pass' || !audit.fits) {
    return block(audit.hardFailures.length ? audit.hardFailures
      : ['rapid-stack geometry not measured/fitting — disclosed, not passed']);
  }
  return pass({ audit }, audit.warnings);
}

// 2. typeScale — garbage preset silently defaults perfect_fourth
// with measured:true and no warning; level 100 = 1.2e14px;
// TYPE_SCALE_PRESETS mutable (mutating ratio redefines scale).
const PRESETS_SNAPSHOT = JSON.stringify(TYPE_SCALE_PRESETS);
export function strictTypeScale(params: unknown): StrictResult<{
  scale: ReturnType<typeof deriveTypeScale>;
}> {
  if (JSON.stringify(TYPE_SCALE_PRESETS) !== PRESETS_SNAPSHOT) {
    return block(['TYPE_SCALE_PRESETS differ from canonical — mutated presets never redefine the scale']);
  }
  if (!isRec(params) || !fin(params.basePx)
    || params.basePx < 12 || params.basePx > 120) {
    return block(['basePx corrupt/outside 12..120 — scale unmeasured']);
  }
  if (params.preset !== undefined
    && !(TYPE_SCALE_PRESET_IDS as readonly string[]).includes(params.preset as string)) {
    return block(['preset unknown — garbage named, never a silent default measured']);
  }
  if (params.ratio !== undefined
    && (!fin(params.ratio) || params.ratio < 1.05 || params.ratio > 2)) {
    return block(['ratio corrupt/outside 1.05..2 — hierarchy unmeasured']);
  }
  if (params.safeWidthPx !== undefined
    && (!fin(params.safeWidthPx) || params.safeWidthPx < 100
      || params.safeWidthPx > 7680)) {
    return block(['safeWidthPx corrupt — fit unmeasured']);
  }
  if (params.titleText !== undefined
    && (!cleanText(params.titleText, 200) || sensitiveHit(params.titleText))) {
    return block(['titleText corrupt/sensitive — withheld']);
  }
  const scale = deriveTypeScale(params as never);
  if (!scale.measured
    || Object.values(scale.sizes).some((v) => v !== null && (!fin(v) || v <= 0 || v > 1000))) {
    return block(scale.warnings.length ? scale.warnings
      : ['type scale unmeasured/absurd sizes — withheld']);
  }
  return pass({ scale }, scale.warnings);
}
export function strictTypeScaleSize(
  basePx: unknown, ratio: unknown, level: unknown,
): StrictResult<{ sizePx: number }> {
  if (!fin(basePx) || basePx < 12 || basePx > 120
    || !fin(ratio) || ratio < 1.05 || ratio > 2
    || !Number.isInteger(level) || (level as number) < -2
    || (level as number) > 6) {
    return block(['base/ratio/level corrupt/out of bound — size unmeasured']);
  }
  const sizePx = typeScaleSize(basePx, ratio, level as number);
  if (!fin(sizePx) || sizePx <= 0 || sizePx > 1000) {
    return block(['computed size absurd — withheld']);
  }
  return pass({ sizePx });
}

// 3. costCalculator — unknown model resolves $0 "Free tier seat"
// rate (known:false easily missed); corrupt stage cost status ok
// at $0; DEFAULT_COST_LIMITS/MODEL_RATES mutable.
const LIMITS_SNAPSHOT = JSON.stringify(DEFAULT_COST_LIMITS);
const RATES_SNAPSHOT = JSON.stringify(MODEL_RATES);
function costTablesIntact(): boolean {
  return JSON.stringify(DEFAULT_COST_LIMITS) === LIMITS_SNAPSHOT
    && JSON.stringify(MODEL_RATES) === RATES_SNAPSHOT;
}
export function strictResolveModelRate(model: unknown): StrictResult<{
  resolved: ReturnType<typeof resolveModelRate>;
}> {
  if (!costTablesIntact()) {
    return block(['cost limits/rates differ from canonical — mutated tables never reprice a run']);
  }
  if (!cleanText(model, 120) || sensitiveHit(model)) {
    return block(['model missing/corrupt/sensitive — rate unmeasured']);
  }
  const resolved = resolveModelRate(model);
  if (!resolved.known) {
    return block([`model "${model}" has no known rate — unknown cost is unmeasured, never free`]);
  }
  return pass({ resolved });
}
export function strictStageCost(params: unknown): StrictResult<{
  cost: ReturnType<typeof calculateStageCost>;
}> {
  if (!costTablesIntact()) {
    return block(['cost limits/rates differ from canonical — mutated tables never reprice a run']);
  }
  if (!isRec(params) || !cleanText(params.stage, 80)
    || !cleanText(params.model, 120) || sensitiveHit(params.model)) {
    return block(['stage/model missing/corrupt/sensitive — cost unmeasured']);
  }
  for (const f of ['inputTokens', 'outputTokens', 'thoughtTokens', 'groundingRequests'] as const) {
    if (params[f] !== undefined
      && (!Number.isInteger(params[f]) || (params[f] as number) < 0
        || (params[f] as number) > 10_000_000)) {
      return block([`${f} corrupt — cost unmeasured, never $0 ok`]);
    }
  }
  const rate = resolveModelRate(params.model);
  if (!rate.known) {
    return block(['model rate unknown — stage cost unmeasured, never $0 ok']);
  }
  const cost = calculateStageCost(params as never);
  if (cost.status !== 'ok' || !fin(cost.costUsd) || cost.costUsd < 0) {
    return block([cost.errorMessage || 'stage cost corrupt — withheld']);
  }
  return pass({ cost });
}
export function strictCostLimits(params: unknown): StrictResult<{
  check: ReturnType<typeof checkCostLimits>;
}> {
  if (!costTablesIntact()) {
    return block(['cost limits/rates differ from canonical — mutated caps never authorise spend']);
  }
  if (!isRec(params)) return block(['params corrupt — spend unmeasured, never allowed']);
  const check = tryOwner(() => checkCostLimits(params as never));
  if (!check) return block(['owner limit check failed — spend withheld, fail-closed']);
  if (!check.allowed) return block([check.reason || 'cost limit blocks this spend']);
  return pass({ check });
}
export function strictSpendTotals(records: unknown): StrictResult<{
  totals: ReturnType<typeof computeSpendTotals>;
}> {
  if (!Array.isArray(records) || records.length > 10000
    || records.some((r) => !isRec(r)
      || (r.costUsd !== undefined && (!fin(r.costUsd) || r.costUsd < 0)))) {
    return block(['records corrupt/over 10000/negative — totals unmeasured']);
  }
  const totals = computeSpendTotals(records as never);
  if (totals.todaySpentUsd === null || totals.monthSpentUsd === null) {
    return block(['spend totals unmeasured (corrupt record) — never read as $0']);
  }
  return pass({ totals });
}
export function strictMonthlyCost(params: unknown): StrictResult<{
  projection: ReturnType<typeof projectMonthlyCreatorCost>;
}> {
  if (!isRec(params) || !Number.isInteger(params.reelsPerMonth)
    || (params.reelsPerMonth as number) < 1
    || (params.reelsPerMonth as number) > 10000
    || !fin(params.avgCostPerReelUsd) || params.avgCostPerReelUsd < 0
    || params.avgCostPerReelUsd > 10000
    || !Number.isInteger(params.inboxDraftsPerMonth)
    || (params.inboxDraftsPerMonth as number) < 0
    || !fin(params.avgCostPerInboxDraftUsd)
    || params.avgCostPerInboxDraftUsd < 0
    || !fin(params.hostingOverheadPerCreatorUsd)
    || params.hostingOverheadPerCreatorUsd < 0) {
    return block(['reels/cost corrupt — projection unmeasured, never null-as-zero']);
  }
  const projection = projectMonthlyCreatorCost(params as never);
  if (projection.monthlyUsd === null || !fin(projection.monthlyUsd)) {
    return block(['monthly projection unmeasured — withheld']);
  }
  return pass({ projection });
}
export function strictFormatMoney(
  amount: unknown, currency: unknown,
): StrictResult<{ text: string }> {
  if (!fin(amount) || amount < 0 || amount > 1_000_000_000
    || !['inr', 'usd'].includes(currency as string)) {
    return block(['amount/currency corrupt — owner prints "unknown"; money text unmeasured, never quoted']);
  }
  const text = currency === 'inr' ? formatInr(amount) : formatUsd(amount);
  if (/unknown/i.test(text)) return block(['formatted money reads unknown — withheld']);
  return pass({ text });
}

// 4. ffmpegFilters — opacity with no alpha silently no-ops (format only),
// blur-fill ignores corrupt dims and defaults 1080x1920, luma
// threshold 5 clamped silently, safe guides ignore frame size.
const FILTER_SAFE = /^[\w=:,.\/@+\-()[\]; ]+$/;
function filterGate(filter: string | null, what: string): StrictResult<{ filter: string }> {
  // No sensitiveHit here: owner filters carry color=red@0.35, which
  // the email pattern false-positives; charset is the injection gate.
  if (!filter || !FILTER_SAFE.test(filter)) {
    return block([`${what} filter corrupt/unsafe — never spliced into ffmpeg`]);
  }
  return pass({ filter });
}
export function strictOpacityFilter(alpha: unknown): StrictResult<{ filter: string }> {
  if (!fin(alpha) || alpha < 0 || alpha > 1) {
    return block(['alpha corrupt/outside 0..1 — opacity unmeasured, never a silent no-op']);
  }
  return filterGate(tryOwner(() => buildOpacityFilter({ constantAlpha: alpha })), 'opacity');
}
export function strictBlurFill(params: unknown): StrictResult<{ filter: string }> {
  if (!isRec(params) || !Number.isInteger(params.outWidth)
    || !Number.isInteger(params.outHeight)
    || (params.outWidth as number) < 16 || (params.outWidth as number) > 7680
    || (params.outHeight as number) < 16 || (params.outHeight as number) > 7680) {
    return block(['frame dims corrupt/missing — explicit dims required; reframe unmeasured']);
  }
  const filter = tryOwner(() => buildBlurFillReframe(params as never));
  if (filter && !(filter.includes(`scale=${params.outWidth}:${params.outHeight}`)
    || filter.includes(`crop=${params.outWidth}:${params.outHeight}`))) {
    return block(['blur-fill filter does not carry the supplied dims — withheld']);
  }
  return filterGate(filter, 'blur-fill');
}
export function strictLumaKey(params: unknown): StrictResult<{ filter: string }> {
  if (!isRec(params)
    || (params.threshold !== undefined
      && (!fin(params.threshold) || params.threshold < 0 || params.threshold > 1))
    || (params.tolerance !== undefined
      && (!fin(params.tolerance) || params.tolerance < 0 || params.tolerance > 1))
    || (params.softness !== undefined
      && (!fin(params.softness) || params.softness < 0 || params.softness > 1))) {
    return block(['luma params corrupt/outside 0..1 — key unmeasured, never clamped']);
  }
  return filterGate(tryOwner(() => buildLumaKeyMask(params as never)), 'luma-key');
}
export function strictSafeGuides(params: unknown): StrictResult<{ filter: string }> {
  if (!isRec(params) || params.outWidth !== 1080 || params.outHeight !== 1920) {
    return block(['safe guides guard is 1080x1920 only (stricter than owner, which now scales insets) — other frames withheld here']);
  }
  return filterGate(tryOwner(() => buildSafeZoneGuides(params as never)), 'safe-guides');
}
export function strictAtempo(speed: unknown): StrictResult<{ filter: string }> {
  if (!fin(speed) || speed < 0.25 || speed > 4) {
    return block(['speed corrupt/outside 0.25..4 — tempo unmeasured']);
  }
  return filterGate(tryOwner(() => atempoChain(speed)), 'atempo');
}
export function strictEasing(easing: unknown, variable: unknown): StrictResult<{ expr: string }> {
  const expr = tryOwner(() => easingExpr(easing as never, variable as never));
  if (!expr || !FILTER_SAFE.test(expr)) {
    return block(['easing/variable unknown — never interpolated into a filter expression']);
  }
  return pass({ expr });
}
export function strictXfade(params: unknown): StrictResult<{
  step: ReturnType<typeof buildXfadeStep>;
}> {
  if (!isRec(params)) return block(['params corrupt — transition unmeasured']);
  const step = tryOwner(() => buildXfadeStep(params as never));
  if (!step) return block(['xfade params corrupt/unknown — never silently fade']);
  return pass({ step });
}
export function strictSpeedRamp(params: unknown): StrictResult<{ filter: string }> {
  if (!isRec(params) || !Array.isArray(params.segments)
    || params.segments.length === 0 || params.segments.length > 50
    || typeof params.hasAudio !== 'boolean') {
    return block(['segments missing/empty/over 50 or hasAudio not exact boolean — ramp unmeasured']);
  }
  const plan = tryOwner(() => buildSpeedRamp(params as never));
  if (!plan || !fin(plan.outputDurationSec) || plan.outputDurationSec <= 0) {
    return block(['speed-ramp plan corrupt — withheld']);
  }
  return filterGate(plan.filterComplex, 'speed-ramp');
}

// 5. contrast — throws on garbage instead of degrading; short hex
// rejected; pickReadableText empty candidates throws.
const HEX6 = /^#[0-9a-fA-F]{6}$/;
const rgbGate = (v: unknown): boolean => isRec(v)
  && ['r', 'g', 'b'].every((k) => fin(v[k])
    && (v[k] as number) >= 0 && (v[k] as number) <= 255);
export function strictParseHex(hex: unknown): StrictResult<{
  rgb: ReturnType<typeof parseHex>;
}> {
  if (typeof hex !== 'string' || !HEX6.test(hex)) {
    return block(['hex corrupt/not #rrggbb (short hex rejected) — colour unmeasured, never guessed']);
  }
  const rgb = tryOwner(() => parseHex(hex));
  return rgb ? pass({ rgb }) : block(['hex parse degraded null — colour unmeasured']);
}
export function strictContrastRatio(a: unknown, b: unknown): StrictResult<{ ratio: number }> {
  if (!rgbGate(a) || !rgbGate(b)) {
    return block(['rgb corrupt/out of 0..255 — contrast unmeasured']);
  }
  const ratio = contrastRatio(a as never, b as never);
  if (ratio === null || !fin(ratio) || ratio < 1 || ratio > 21) return block(['ratio unmeasured/absurd — withheld']);
  return pass({ ratio });
}
export function strictComposite(params: unknown): StrictResult<{
  rgb: ReturnType<typeof compositeOver>;
}> {
  if (!isRec(params) || !rgbGate(params.fill) || !rgbGate(params.backdrop)
    || !fin(params.alpha) || params.alpha < 0 || params.alpha > 1) {
    return block(['fill/backdrop/alpha corrupt — composite unmeasured']);
  }
  const rgb = tryOwner(() => compositeOver(
    params.fill as never, params.alpha as number, params.backdrop as never));
  return rgb ? pass({ rgb }) : block(['composite failed — withheld']);
}
export function strictPickReadable(params: unknown): StrictResult<{
  pick: NonNullable<ReturnType<typeof pickReadableText>>;
}> {
  if (!isRec(params) || !rgbGate(params.background)
    || !isRec(params.candidates)
    || !rgbGate(params.candidates.ink) || !rgbGate(params.candidates.paper)) {
    return block(['background/candidates corrupt/empty — readability unmeasured']);
  }
  const pick = pickReadableText(params.background as never, params.candidates as never);
  if (!pick) {
    return block(['neither ink nor paper reaches WCAG AA 4.5 on this background — unreadable, disclosed not passed']);
  }
  return pass({ pick });
}
export function strictLuminance(rgb: unknown): StrictResult<{ luminance: number }> {
  if (!rgbGate(rgb)) return block(['rgb corrupt — luminance unmeasured']);
  const luminance = relativeLuminance(rgb as never);
  if (luminance === null || !fin(luminance) || luminance < 0 || luminance > 1) {
    return block(['luminance absurd — withheld']);
  }
  return pass({ luminance });
}
export function strictParseCssAlpha(css: unknown): StrictResult<{
  parsed: ReturnType<typeof parseCssRgbAlpha>;
}> {
  if (!cleanText(css, 80)) return block(['css fill corrupt — fill unmeasured']);
  const parsed = tryOwner(() => parseCssRgbAlpha(css));
  if (!parsed || !rgbGate(parsed.rgb) || !fin(parsed.alpha)
    || parsed.alpha < 0 || parsed.alpha > 1) {
    return block(['css fill not rgb(r g b / a) in range — fill unmeasured']);
  }
  return pass({ parsed });
}

// 6. nightLuminance — sanitize drops scene number (samples lose
// identity), garbage input returns undefined; audit itself is
// fail-closed (kept), guards bound + identity-check.
export function strictNightAudit(samples: unknown): StrictResult<{
  audit: ReturnType<typeof auditNightLuminance>;
}> {
  if (!Array.isArray(samples) || samples.length === 0 || samples.length > 100) {
    return block(['samples missing/empty/over 100 — night comfort unmeasured']);
  }
  const audit = tryOwner(() => auditNightLuminance(samples as never));
  if (!audit || !audit.measured || audit.verdict !== 'pass') {
    return block(audit?.issues.length ? audit.issues
      : ['night luminance unmeasured/not pass — disclosed, never quoted as comfort']);
  }
  return pass({ audit }, [audit.disclosure]);
}
export function strictSanitizeNight(samples: unknown): StrictResult<{
  samples: NonNullable<ReturnType<typeof sanitizeNightLuminanceSamples>>;
}> {
  if (!Array.isArray(samples) || samples.length === 0 || samples.length > 100) {
    return block(['samples missing/empty/over 100 — night unmeasured']);
  }
  const clean = tryOwner(() => sanitizeNightLuminanceSamples(samples as never));
  if (!clean || clean.length !== samples.length
      || clean.some((c, i) => c.sceneNumber !== (samples[i] as { sceneNumber?: unknown })?.sceneNumber)) {
    return block(['sanitize dropped/reordered samples — scene identity unmeasured, withheld whole']);
  }
  return pass({ samples: clean });
}
export function strictHexLuminance(hex: unknown): StrictResult<{ luminance: number }> {
  if (typeof hex !== 'string' || !HEX6.test(hex)) {
    return block(['hex corrupt/not #rrggbb — luminance unmeasured']);
  }
  const luminance = relativeLuminanceOfHex(hex);
  if (luminance === null || !fin(luminance)) {
    return block(['hex luminance unmeasured — withheld']);
  }
  return pass({ luminance });
}

// 7. textCardTreatment — scaleAt NaN elapsed reads 1 (settled),
// rule segments clamp silently, hairline fracs mutable, beats/
// layout throw on garbage.
const HAIRLINES_SNAPSHOT = JSON.stringify(TEXT_CARD_HAIRLINE_Y_FRACS);
export function strictTextCardScale(
  progress: unknown,
): StrictResult<{ scale: number }> {
  if (!fin(progress) || progress < 0 || progress > 1) {
    return block(['progress corrupt/outside 0..1 — motion unmeasured, NaN never scale 1']);
  }
  const scale = textCardScaleAt(progress);
  if (!fin(scale) || scale < 1 || scale > 1.1) return block(['scale absurd — withheld']);
  return pass({ scale });
}
export function strictRuleSegments(
  progress: unknown,
): StrictResult<{ segments: number }> {
  if (!fin(progress) || progress < 0 || progress > 1) {
    return block(['progress corrupt/outside 0..1 — progress unmeasured at guard (owner clamp is disclosed saturation only)']);
  }
  return pass({ segments: textCardRuleFilledSegments(progress) });
}
export function strictTextCardLayout(params: unknown): StrictResult<{
  layout: ReturnType<typeof textCardLayout>;
}> {
  if (JSON.stringify(TEXT_CARD_HAIRLINE_Y_FRACS) !== HAIRLINES_SNAPSHOT) {
    return block(['hairline fracs differ from canonical — mutated treatment never re-lays a card']);
  }
  if (!isRec(params) || !Number.isInteger(params.width)
    || !Number.isInteger(params.height)
    || (params.width as number) < 16 || (params.width as number) > 7680
    || (params.height as number) < 16 || (params.height as number) > 7680) {
    return block(['frame dims corrupt — card layout unmeasured']);
  }
  const layout = tryOwner(() => textCardLayout(params.width as number, params.height as number));
  return layout ? pass({ layout }) : block(['card layout failed — withheld']);
}
export function strictTextCardBeats(params: unknown): StrictResult<{
  beats: ReturnType<typeof planTextCardBeats>;
}> {
  if (!isRec(params) || !fin(params.durationSec)
    || params.durationSec <= 0 || params.durationSec > 600) {
    return block(['duration corrupt — beat plan unmeasured']);
  }
  const beats = tryOwner(() => planTextCardBeats(params.durationSec as number));
  return beats ? pass({ beats }) : block(['beat plan failed — withheld']);
}
export function strictFfmpegColor(hex: unknown): StrictResult<{ color: string }> {
  if (typeof hex !== 'string' || !HEX6.test(hex)) {
    return block(['colour corrupt/not #rrggbb — never spliced into an ffmpeg filter']);
  }
  const color = tryOwner(() => ffmpegColor(hex));
  return color ? pass({ color }) : block(['colour conversion failed — withheld']);
}

export const BATCH47_OWNER_FIXES: string[] = [
  '1. rapidStackGeometryAudit: sensitive title/labels/handle/CTA must block — today a phone-number title audits measured/fits and 500 labels verdict pass; bound labels (<=12), validate frame dims, placeholder/invisible text named.',
  '2. typeScale: unknown preset must degrade unmeasured — today garbage preset silently defaults perfect_fourth with measured:true and no warning; level/ratio/base bounded (level 100 = 1.2e14px today); TYPE_SCALE_PRESETS frozen deep.',
  '3. costCalculator: unknown model must read cost-unmeasured — today resolveModelRate returns $0 "Free tier seat" and corrupt stage cost records status ok at $0; DEFAULT_COST_LIMITS/MODEL_RATES frozen deep; format unknown never quoted as money.',
  '4. ffmpegFilters: corrupt params degrade named — today opacity with no alpha silently no-ops, blur-fill ignores corrupt dims and defaults 1080x1920, luma threshold 5 clamps silently, safe guides ignore supplied frame and emit 1080 geometry.',
  '5. contrast: degrade instead of throw on garbage hex/rgb/alpha/empty candidates; short-hex handling named; pickReadableText null (below AA) disclosed at callers.',
  '6. nightLuminance: sanitizeNightLuminanceSamples preserves scene identity and degrades on garbage (undefined today, scene dropped); audit already fail-closed — keep, bound sample count.',
  '7. textCardTreatment: scaleAt NaN progress must not read scale 1; rule segments validate instead of silent clamp (progress 99 reads full 12); TEXT_CARD_HAIRLINE_Y_FRACS frozen; beats/layout degrade instead of throw.',
];

// New dry quality options (advisory only, licence honest).
export interface Batch47QualitySpec {
  id: string; driver: string; dryPlan: string[];
  liveQuotaLanes: QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string, dryPlan: string[],
  liveQuotaLanes: QuotaLane[], licenceNote: string): Batch47QualitySpec => ({
  id, driver, dryPlan, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH47_HUNT_QUALITY_SPECS: Batch47QualitySpec[] = [
  spec('key-hook-door-open', 'hook/creator material',
    ['creator turns the supplied key, door opens to light, supplied caption lands as it swings', '<=2 takes, <=10s, figures from buyerDetail only'],
    ['critique'], 'creator-owned key/door footage; any stock licence verbatim, never cleared'),
  spec('umbrella-open-rain-check', 'originality/sound-off',
    ['umbrella opens overhead in supplied rain footage, supplied caption under the canopy', 'no faces/plates/address visible, declared by creator'],
    ['critique'], 'creator-owned umbrella footage; any stock licence verbatim, never cleared'),
  spec('clock-hands-spin-payoff', 'retention/saveability',
    ['supplied clock hands spin to the payoff minute, supplied payoff line lands on the stop', 'figures from buyerDetail only, other labels declared non-sensitive'],
    ['stt', 'critique'], 'creator-owned clock footage; any stock licence verbatim, never cleared'),
  spec('shutter-roll-up-open', 'creator material/hook',
    ['creator rolls the supplied shop shutter up once, supplied caption over the opening', '<=2 takes, <=10s, no faces/plates/address visible as declared'],
    ['critique'], 'creator-owned shutter/shop footage; any stock licence verbatim, never cleared'),
];
function stakeGate(input: Record<string, unknown>): StrictResult<string> {
  if (input.hook !== undefined && input.buyerDetail === undefined) {
    return block(['stake must be creator-supplied buyerDetail — generated hook never substituted']);
  }
  if (!cleanText(input.buyerDetail, 500)) return block(['buyerDetail missing/corrupt/invisible — nothing invented']);
  if (PLACEHOLDER.test(input.buyerDetail)) return block(['buyerDetail is a placeholder — withheld']);
  if (sensitiveHit(input.buyerDetail)) return block(['buyerDetail carries a sensitive identifier pattern — redact first']);
  return pass(input.buyerDetail.trim());
}
const NUMBER_WORDS = /\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|lakh|crore|million|billion|percent|half|double|triple|dozen)\b/gi;
function inventedFigures(text: string, stake: string): string[] {
  const allowed = figures(stake);
  const allowedWords = new Set((stake.match(NUMBER_WORDS) ?? []).map((w) => w.toLowerCase()));
  return [
    ...figures(text).filter((f) => !allowed.includes(f)),
    ...((text.match(NUMBER_WORDS) ?? []).map((w) => w.toLowerCase())
      .filter((w) => !allowedWords.has(w))),
    ...(/\b(guaranteed|guarantee|promise[sd]?)\b/i.test(text)
      && !/\b(guaranteed|guarantee|promise[sd]?)\b/i.test(stake) ? ['guarantee'] : []),
  ];
}
function planQuality(
  idx: number, input: unknown, fields: string[],
  build: (v: Record<string, string>, stake: string) => string[],
): StrictResult<{ spec: Batch47QualitySpec; steps: string[] }> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input);
  if (stake.verdict === 'block' || !stake.value) return block(stake.reasons);
  const v: Record<string, string> = {};
  for (const f of fields) {
    if (!cleanText(input[f], 300) || PLACEHOLDER.test(input[f] as string)) {
      return block([`${f} missing/corrupt/invisible/placeholder — supplied material only, nothing invented`]);
    }
    v[f] = (input[f] as string).trim();
    if (sensitiveHit(v[f])) return block([`${f} carries a sensitive identifier pattern — never show/read it`]);
  }
  const reasons = fields.flatMap((f) => {
    const bad = inventedFigures(v[f], stake.value as string);
    return bad.length
      ? [`${f} figure(s) ${[...new Set(bad)].join(', ')} not in buyerDetail — invented figure withheld (all digit scripts and spelled forms)`]
      : [];
  });
  if (reasons.length) return block(reasons);
  return pass({ spec: BATCH47_HUNT_QUALITY_SPECS[idx], steps: build(v, stake.value) });
}
export const planKeyHookDoorOpen = (input: unknown) =>
  planQuality(0, input, ['captionText'], (v, s) => [
    `Key turned once, door opens to light (<=2 takes, <=10s); caption verbatim: ${v.captionText}`,
    `Stake verbatim: ${s}; other labels declared non-sensitive by creator.`,
  ]);
export const planUmbrellaOpenRainCheck = (input: unknown) =>
  planQuality(1, input, ['captionText', 'payoffLine'], (v, s) => [
    `Umbrella opens overhead; caption verbatim under the canopy: ${v.captionText}`,
    `Payoff line verbatim: ${v.payoffLine}`,
    `Stake verbatim: ${s}; no faces/plates/address visible, as declared by creator.`,
  ]);
export const planClockHandsSpinPayoff = (input: unknown) =>
  planQuality(2, input, ['captionText', 'payoffLine'], (v, s) => [
    `Clock hands spin and stop; caption verbatim: ${v.captionText}`,
    `Payoff line lands on the stop: ${v.payoffLine}`,
    `Stake verbatim: ${s}; other labels declared non-sensitive by creator.`,
  ]);
export const planShutterRollUpOpen = (input: unknown) =>
  planQuality(3, input, ['captionText'], (v, s) => [
    `Shop shutter rolled up once (<=2 takes, <=10s); caption verbatim: ${v.captionText}`,
    `Stake verbatim: ${s}; no faces/plates/address visible, as declared by creator.`,
  ]);
