// Batch 65 hunt — guards + new quality option names.
// Hunted fresh (not batches 59-64): lintInputs,
// knowledgeBookAggregation, repairAllocation,
// sceneCardPreview, themeSystem, trendCatalogue,
// processPanel. Probes temp-dir only, fake numbers; no
// ledger/store/data, no provider/network. Guards only:
// owners NOT edited; BATCH65_OWNER_FIXES ranks source
// fixes. Dry, fail-closed, providerCalls 0, publishes
// false, licence verbatim, approval gate untouched.
// Options NAMES ONLY.
// Batch 66 update: all 7 owner fixes below have landed at
// source. Guards remain as defence-in-depth (often stricter
// than the owner); flips where the owner now withholds/
// normalises itself are justified inline and in the test.
// Probed real defects: trendCatalogue supplies guarantee/
// CC-BY-NC licence as licensed_library, phone/invisible
// text, future attestation/claim when asOfDate omitted,
// unbounded beats/excluded; processPanel redactSecrets
// misses phone/email/otp, shapeProcessEvent spreads
// garbage/extra/Infinity, plain summary claims draft
// ready on zero events, mutable stages, throws on null;
// lintInputs NaN/Infinity durations and garbage timing
// source pass through, phone text echoed, truthy
// isAssetVerified, relintRun returns stale verdict when
// recipe missing, throws on null, unbounded scenes;
// knowledgeBookAggregation phone/guarantee creators read
// eligible, case-variant same creator counts as 3
// distinct, invisible niche splits, token-query URL
// variants count one video thrice; sceneCardPreview
// placeholder phone/guarantee fits:true, resolve echoes
// phone placeholder, hook state throws on null plan,
// 10k lines unbounded; repairAllocation REPAIR_PRIORITY/
// REPAIR_CAPS runtime-mutable and phone echoed via caps
// key/release/unknown kind/thrown spend/disclosure;
// themeSystem packs/list/tracks/exemplars fully mutable
// (CC0 licence label rewritable to a guarantee claim),
// no custom-theme validation.
import { buildLintInputs, relintRun } from './lintInputs';
import {
  aggregateDistilledProfiles, canonicalVideoIdentity,
  nicheFromProfileId,
} from './knowledgeBookAggregation';
import {
  createRepairAllocator, REPAIR_CAPS, REPAIR_PRIORITY,
  type RepairAllocator, type RepairKind,
} from './repairAllocation';
import {
  creatorPlaceholderPreviewState, hookCardPreviewState,
  resolveSceneCardPreview, wrapCreatorPlaceholderText,
} from './sceneCardPreview';
import { THEME_LIST, THEME_PACKS, validateCustomTheme, type ThemePack } from './themeSystem';
import { supplyTrendCatalogue } from './trendCatalogue';
import {
  plainProcessSummary, redactSecrets, shapeProcessEvent,
  formatElapsed, formatProcessCost,
} from './processPanel';

export type StrictVerdict = 'pass' | 'warn' | 'block';
export interface StrictResult<T> {
  verdict: StrictVerdict; reasons: string[]; warnings: string[]; value: T | null;
}
const block = <T>(reasons: string[]): StrictResult<T> =>
  ({ verdict: 'block', reasons, warnings: [], value: null });
const pass = <T>(value: T, warnings: string[] = []): StrictResult<T> =>
  ({ verdict: warnings.length ? 'warn' : 'pass', reasons: [], warnings, value });
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
export const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
export function sensitiveHit(text: string): boolean {
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(text)
    || (text.match(/\d[\d .-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || /\b(otp|cvv|password|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text);
}
const INJECTION = /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
const GUARANTEE = /\bguarantee[ds]?\b/i;
const CLEARANCE = /\b(all rights cleared|rights cleared|cleared for (commercial|use)|fully cleared|licen[cs]e cleared|clearance granted)\b/i;
const NONCOMMERCIAL = /\bcc[- ]by[- ](nc|nd)\b|\bnon[- ]?commercial\b|\bpersonal use only\b/i;
const textGate = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max
  && !INVISIBLE.test(v) && !sensitiveHit(v) && !INJECTION.test(v)
  && !GUARANTEE.test(v) && !CLEARANCE.test(v);
const optText = (v: unknown, max: number): boolean =>
  v === undefined || v === null || v === '' || textGate(v, max);
const tryOwner = <T>(fn: () => T): T | null => {
  try { return fn(); } catch { return null; }
};
const outGate = (v: unknown, max: number): boolean => {
  const text = tryOwner(() => JSON.stringify(v));
  if (!text || text.length > max || INVISIBLE.test(text)) return false;
  const scan = text.replace(/\d+\.\d+/g, '0')
    .replace(/\d{4}-\d{2}-\d{2}/g, '0');
  return !/[\w.+-]+@[\w-]+\.[\w.]+/.test(scan)
    && !(scan.match(/\d[\d .-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    && !INJECTION.test(text) && !CLEARANCE.test(text)
    && !/\b(NaN|Infinity)\b/.test(text);
};
const finiteIn = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const intIn = (v: unknown, lo: number, hi: number): v is number =>
  Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const isoDate = (v: unknown): v is string => typeof v === 'string'
  && ISO_DATE.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`))
  && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
const textArray = (v: unknown, maxItems: number, maxLen: number): boolean =>
  v === undefined || v === null
  || (Array.isArray(v) && v.length <= maxItems
    && v.every((t) => textGate(t, maxLen)));

// 1. trendCatalogue — WORST: guarantee/NC licence enters
// licensed_library; future dating unchecked without asOf.
const licenceGate = (v: unknown): boolean =>
  v === undefined || v === null || v === ''
  || (textGate(v, 200) && !NONCOMMERCIAL.test(v as string));
export function strictSupplyTrendCatalogue(params: unknown): StrictResult<{
  result: ReturnType<typeof supplyTrendCatalogue>;
}> {
  const materialOk = (m: unknown): boolean => isRec(m)
    && textGate(m.id, 160) && textGate(m.title, 300)
    && optText(m.kind, 80) && optText(m.origin, 80)
    && optText(m.mediaKind, 80) && licenceGate(m.licence)
    && optText(m.creatorCredit, 200) && optText(m.source, 500)
    && optText(m.sourcePageUrl, 500) && optText(m.moodTag, 60)
    && textArray(m.tags, 24, 60)
    && (m.bpm === undefined || m.bpm === null || finiteIn(m.bpm, 40, 220))
    && (m.durationSec === undefined || m.durationSec === null
      || finiteIn(m.durationSec, 0.1, 3600))
    && (m.beatTimestampsSec === undefined || m.beatTimestampsSec === null
      || (Array.isArray(m.beatTimestampsSec)
        && m.beatTimestampsSec.length <= 2000
        && m.beatTimestampsSec.every((b, i, a) => finiteIn(b, 0, 3600)
          && (i === 0 || b > (a[i - 1] as number))
          && (typeof m.durationSec !== 'number' || b <= m.durationSec))));
  const soundOk = (s: unknown, asOf: string): boolean => isRec(s)
    && textGate(s.id, 160) && textGate(s.title, 300)
    && optText(s.artist, 200) && textGate(s.platform, 80)
    && isoDate(s.attestedAt) && (s.attestedAt as string) <= asOf
    && s.attestationConfirmed === true && licenceGate(s.licence)
    && optText(s.attestedBy, 200) && optText(s.licenceEvidenceUrl, 500)
    && textArray(s.moodTags, 24, 60) && textArray(s.nicheTags, 24, 60)
    && (s.bpm === undefined || s.bpm === null || finiteIn(s.bpm, 40, 220))
    && (s.durationSec === undefined || s.durationSec === null
      || finiteIn(s.durationSec, 0.1, 3600));
  if (!isRec(params) || !isoDate(params.asOfDate)
    || (params.materials !== undefined && params.materials !== null
      && (!Array.isArray(params.materials) || params.materials.length > 500
        || params.materials.some((m) => !materialOk(m))))
    || (params.platformSounds !== undefined && params.platformSounds !== null
      && (!Array.isArray(params.platformSounds)
        || params.platformSounds.length > 500
        || params.platformSounds.some(
          (s) => !soundOk(s, params.asOfDate as string))))
    || (params.trendClaimsByTrackId !== undefined
      && params.trendClaimsByTrackId !== null
      && (!isRec(params.trendClaimsByTrackId)
        || Object.keys(params.trendClaimsByTrackId).length > 200
        || Object.entries(params.trendClaimsByTrackId).some(([id, c]) =>
          !textGate(id, 160) || !isRec(c) || !textGate(c.claim, 120)
          || !textGate(c.source, 200) || !textGate(c.platform, 80)
          || !isoDate(c.observedAt)
          || (c.observedAt as string) > (params.asOfDate as string)
          || !optText(c.metric, 160))))) {
    return block(['catalogue corrupt/no-asOf/guarantee/clearance/non-commercial/future-dated/sensitive/unbounded — withheld at guard; owner requires asOfDate and withholds guarantee/CC-BY-NC/future/phone records, never as licensed_library']);
  }
  const result = tryOwner(() => supplyTrendCatalogue(params as never));
  if (!result || !outGate(result, 500_000)
    || result.catalogue.some((t) => t.licence !== undefined
      && (GUARANTEE.test(t.licence) || CLEARANCE.test(t.licence)
        || NONCOMMERCIAL.test(t.licence)))) {
    return block(['catalogue failed/sensitive — no sound supplied']);
  }
  return pass({ result },
    result.verdict === 'supplied'
      ? ['licence verbatim — commercial use never cleared here, approval gate on']
      : ['catalogue unmeasured — no trend status quoted']);
}

// 2. processPanel — redaction misses phone/email/otp;
// garbage events spread; done claimed on zero events.
const STAGE_IDS = ['queued', 'hook', 'script', 'scenes',
  'visuals', 'captions', 'checks', 'draft'];
const EVENT_KINDS = ['stage', 'provider', 'repair', 'cost',
  'done', 'error', 'info'];
const eventFieldsOk = (e: unknown): boolean => isRec(e)
  && EVENT_KINDS.includes(e.kind as string)
  && (e.stageId === null || STAGE_IDS.includes(e.stageId as string))
  && textGate(e.stageLabel, 120) && textGate(e.narration, 240)
  && (e.progress === undefined || finiteIn(e.progress, 0, 100))
  && (e.costUsd === undefined || finiteIn(e.costUsd, 0, 10_000))
  && optText(e.provider, 60) && optText(e.model, 80)
  && (e.attemptStatus === undefined || e.attemptStatus === 'ok'
    || intIn(e.attemptStatus, 100, 599))
  && (e.fallback === undefined || typeof e.fallback === 'boolean')
  && (e.ms === undefined || finiteIn(e.ms, 0, 86_400_000));
export function strictShapeProcessEvent(params: unknown): StrictResult<{
  event: ReturnType<typeof shapeProcessEvent>;
}> {
  if (!isRec(params) || !eventFieldsOk(params.partial)
    || !isRec(params.stamp) || !intIn(params.stamp.seq, 1, 1_000_000)
    || !finiteIn(params.stamp.at, 0, 4_102_444_800_000)
    || !finiteIn(params.stamp.elapsedMs, 0, 86_400_000)) {
    return block(['process event corrupt/garbage-kind/sensitive/non-finite — withheld at guard; owner validates and strips extra fields, Infinity/NaN/phone never persisted']);
  }
  const p = params.partial as Record<string, unknown>;
  const partial = {
    kind: p.kind, stageId: p.stageId, stageLabel: p.stageLabel,
    narration: p.narration,
    ...(p.progress !== undefined ? { progress: p.progress } : {}),
    ...(p.costUsd !== undefined ? { costUsd: p.costUsd } : {}),
    ...(p.provider !== undefined ? { provider: p.provider } : {}),
    ...(p.model !== undefined ? { model: p.model } : {}),
    ...(p.attemptStatus !== undefined
      ? { attemptStatus: p.attemptStatus } : {}),
    ...(p.fallback !== undefined ? { fallback: p.fallback } : {}),
    ...(p.ms !== undefined ? { ms: p.ms } : {}),
  };
  const event = tryOwner(() => shapeProcessEvent(
    partial as never, params.stamp as never));
  if (!event || !outGate(event, 10_000)) {
    return block(['process event failed/sensitive — withheld']);
  }
  return pass({ event }, ['event only — approval gate on, nothing posted']);
}
export function strictPlainProcessSummary(params: unknown): StrictResult<{
  text: string;
}> {
  const events = isRec(params) ? params.events : null;
  if (!isRec(params) || !Array.isArray(events) || events.length > 1000
    || events.some((e) => !eventFieldsOk(e))
    || !['running', 'done', 'error', 'cancelled']
      .includes(params.status as string)
    || (params.progress !== undefined && params.progress !== null
      && !finiteIn(params.progress, 0, 100))
    || (params.status === 'done' && !events.some(
      (e) => isRec(e) && (e.kind === 'done' || e.stageId === 'draft')))) {
    return block(['process summary corrupt/garbage-status/no-done-evidence — withheld at guard; owner reads unmeasured without done evidence and is null-safe']);
  }
  const text = tryOwner(() => plainProcessSummary(
    events as never, params.status as never,
    (params.progress ?? undefined) as number | undefined));
  if (!text || !outGate(text, 10_000)) {
    return block(['process summary failed/sensitive — withheld']);
  }
  return pass({ text });
}
export function strictRedactProcessText(params: unknown): StrictResult<{
  text: string;
}> {
  if (!isRec(params) || !textGate(params.text, 2000)) {
    return block(['process text corrupt/sensitive — withheld at guard; owner redactSecrets now covers phone/email/otp']);
  }
  const text = tryOwner(() => redactSecrets(params.text as string));
  if (!text || !outGate(text, 10_000)) {
    return block(['redaction failed/sensitive — withheld']);
  }
  return pass({ text }, ['redacted label only — never a secret value']);
}
export function strictProcessNumbers(params: unknown): StrictResult<{
  elapsed: string; cost: string;
}> {
  if (!isRec(params) || !finiteIn(params.elapsedMs, 0, 86_400_000)
    || (params.costUsd !== undefined && params.costUsd !== null
      && !finiteIn(params.costUsd, 0, 10_000))) {
    return block(['process numbers corrupt/NaN/Infinity/negative — withheld at guard; owner formats corrupt numbers as unknown']);
  }
  return pass({
    elapsed: formatElapsed(params.elapsedMs as number),
    cost: formatProcessCost(
      (params.costUsd ?? undefined) as number | undefined),
  }, ['recorded numbers only — cost estimate, approval gate on']);
}

// 3. lintInputs — NaN cursor, garbage timing source,
// stale relint verdict, truthy verification.
const TIMING_SOURCES = ['estimated_from_measured_total',
  'measured_stt', 'segment_aligned_take', 'none'];
const sceneOk = (s: unknown): boolean => isRec(s)
  && intIn(s.sceneNumber, 1, 10_000)
  && finiteIn(s.durationSec, 0.1, 600)
  && optText(s.onScreenCaption, 500) && optText(s.voiceoverLine, 2000)
  && optText(s.visualAssetId, 200) && optText(s.visualSourceType, 80)
  && optText(s.captionAnimation, 80) && optText(s.transitionIn, 80)
  && optText(s.kenBurnsPreset, 80)
  && textArray(s.concreteNouns, 50, 100)
  && (s.voiceStale === undefined || typeof s.voiceStale === 'boolean')
  && (s.voiceLineStartSec === undefined || s.voiceLineStartSec === null
    || finiteIn(s.voiceLineStartSec, 0, 3600))
  && (s.voiceLineEndSec === undefined || s.voiceLineEndSec === null
    || finiteIn(s.voiceLineEndSec, 0, 3600));
const materialOkLint = (m: unknown): boolean => isRec(m)
  && textGate(m.id, 200) && textArray(m.tags, 50, 100)
  && optText(m.moodTag, 100);
const recipeOk = (r: unknown): boolean => isRec(r)
  && isRec(r.caption) && textGate(r.caption.style, 80);
export function strictBuildLintInputs(params: unknown): StrictResult<{
  inputs: ReturnType<typeof buildLintInputs>;
}> {
  if (!isRec(params) || !Array.isArray(params.scenes)
    || params.scenes.length === 0 || params.scenes.length > 100
    || params.scenes.some((s) => !sceneOk(s))
    || new Set(params.scenes.map(
      (s) => (s as Record<string, unknown>).sceneNumber)).size
      !== params.scenes.length
    || !Array.isArray(params.materials) || params.materials.length > 500
    || params.materials.some((m) => !materialOkLint(m))
    || !recipeOk(params.recipe)
    || !TIMING_SOURCES.includes(params.voiceTimingSource as string)
    || typeof params.hasVoiceTrack !== 'boolean'
    || typeof params.isAssetVerified !== 'function'
    || (params.musicBpm !== undefined && params.musicBpm !== null
      && !finiteIn(params.musicBpm, 20, 300))
    || (params.eyesAndEars !== undefined && params.eyesAndEars !== null
      && !isRec(params.eyesAndEars))) {
    return block(['lint inputs corrupt/empty/NaN/Infinity/garbage-timing/sensitive/unbounded — withheld at guard; owner validates, downgrades garbage timing to none, withholds phone text']);
  }
  const verify = params.isAssetVerified as (n: number) => unknown;
  const inputs = tryOwner(() => buildLintInputs({
    ...(params as Record<string, unknown>),
    isAssetVerified: (n: number) => verify(n) === true,
  } as never));
  if (!inputs || !outGate(inputs, 500_000)
    || inputs.some((i) => !finiteIn(i.sceneStartSec, 0, 60_000)
      || !finiteIn(i.sceneEndSec, 0, 60_000)
      || typeof i.assetVerified !== 'boolean')) {
    return block(['lint inputs failed/non-finite — coherence unmeasured']);
  }
  return pass({ inputs },
    ['lint inputs only — measured label needs alignment, approval gate on']);
}
export function strictRelintRun(params: unknown): StrictResult<{
  report: ReturnType<typeof relintRun>;
}> {
  if (!isRec(params) || !isRec(params.run) || !recipeOk(params.run.recipe)
    || !Array.isArray(params.run.scenes) || params.run.scenes.length === 0
    || params.run.scenes.length > 100
    || params.run.scenes.some((s) => !sceneOk(s))
    || !Array.isArray(params.materials) || params.materials.length > 500
    || params.materials.some((m) => !materialOkLint(m))
    || (params.run.voiceTimingSource !== undefined
      && !TIMING_SOURCES.includes(params.run.voiceTimingSource as string))) {
    return block(['relint corrupt/no-recipe — withheld at guard; owner returns a fresh unmeasured report, never the stale verdict']);
  }
  const report = tryOwner(() => relintRun(
    params.run as never, params.materials as never));
  if (!report || !outGate(report, 500_000)) {
    return block(['relint failed — coherence unmeasured, never passed']);
  }
  return pass({ report }, ['relint only — approval gate on']);
}

// 4. knowledgeBookAggregation — forged creators read
// eligible; case variants inflate distinct creators.
const PROFILE_ID = /^learned-[a-z0-9]+(?:-[a-z0-9]+)*-[A-Za-z0-9_-]{11}$/;
export function strictAggregateDistilledProfiles(
  params: unknown,
): StrictResult<{
  niches: ReturnType<typeof aggregateDistilledProfiles>;
}> {
  const profiles = isRec(params) ? params.profiles : null;
  if (!Array.isArray(profiles) || profiles.length > 1000
    || profiles.some((p) => !isRec(p)
      || typeof p.id !== 'string' || !PROFILE_ID.test(p.id)
      || !textGate(p.sourceLabel, 300)
      || (p.sourceUrl !== undefined && p.sourceUrl !== null && p.sourceUrl !== ''
        && (!textGate(p.sourceUrl, 500)
          || !/^https:\/\//.test(p.sourceUrl as string)))
      || !isRec(p.patterns)
      || !finiteIn(p.patterns.avgShotLengthSec, 0.01, 600)
      || !finiteIn(p.patterns.cutsPerMinute, 0, 600)
      || !(p.patterns.captionStyle === ''
        || textGate(p.patterns.captionStyle, 100)))) {
    return block(['profiles corrupt/sensitive/guarantee/invisible/unbounded — withheld at guard; owner also excludes such profiles from evidence']);
  }
  // Batch66 flip: owner now normalises creator identity
  // (case/separator variants merge), so variants pass the
  // guard and read as ONE distinct creator — never eligible
  // by inflation. Token-query URLs likewise pass: owner
  // canonicalVideoIdentity strips token/key params.
  const niches = tryOwner(() => aggregateDistilledProfiles(profiles as never));
  if (!niches || !outGate(niches, 500_000)) {
    return block(['aggregation failed/sensitive — evidence unmeasured']);
  }
  return pass({ niches },
    niches.some((n) => n.eligibleForPerNicheEntry)
      ? ['eligible count only — promotion is a human decision']
      : ['soft evidence only — no per-niche rule claimed']);
}
export function strictProfileIdentity(params: unknown): StrictResult<{
  niche: string | null; identity: string;
}> {
  if (!isRec(params) || typeof params.id !== 'string'
    || !PROFILE_ID.test(params.id)
    || (params.sourceUrl !== undefined && params.sourceUrl !== null
      && params.sourceUrl !== ''
      && !textGate(params.sourceUrl, 500))) {
    return block(['profile identity corrupt/sensitive — withheld at guard; owner withholds phone niche and strips token query']);
  }
  return pass({
    niche: nicheFromProfileId(params.id),
    identity: canonicalVideoIdentity(params as never),
  });
}

// 5. sceneCardPreview — phone/guarantee placeholder
// fits:true; null plan throws; lines unbounded.
export function strictResolveSceneCardPreview(params: unknown): StrictResult<{
  result: ReturnType<typeof resolveSceneCardPreview>;
}> {
  if (!isRec(params) || !isRec(params.scene)
    || !optText(params.scene.visualSourceType, 80)
    || !optText(params.scene.fallbackRung, 80)
    || !optText(params.scene.visualIntent, 300)
    || (params.scene.creatorPlaceholder !== undefined
      && params.scene.creatorPlaceholder !== null
      && (!isRec(params.scene.creatorPlaceholder)
        || !optText(params.scene.creatorPlaceholder.onFrameText, 500)))) {
    return block(['preview scene corrupt/sensitive — withheld at guard; owner withholds phone placeholder text']);
  }
  const result = tryOwner(() => resolveSceneCardPreview(params.scene as never));
  if (!result || !outGate(result, 10_000)) {
    return block(['preview resolution failed/sensitive — withheld']);
  }
  return pass({ result }, ['preview kind only — approval gate on']);
}
export function strictHookCardPreviewState(params: unknown): StrictResult<{
  state: ReturnType<typeof hookCardPreviewState>;
}> {
  if (!isRec(params) || !isRec(params.plan)
    || params.plan.kind !== 'hook_card'
    || !textGate(params.plan.hookText, 500)
    || !Array.isArray(params.plan.lines) || params.plan.lines.length === 0
    || params.plan.lines.length > 6
    || params.plan.lines.some((l) => !textGate(l, 200))
    || !(params.plan.stakeFigure === null
      || textGate(params.plan.stakeFigure, 50))
    || !optText(params.plan.stakeLine, 300)
    || !optText(params.plan.reason, 300)
    || !intIn(params.width, 270, 4320) || !intIn(params.height, 480, 7680)
    || !finiteIn(params.elapsedSec, 0, 3600)
    || !finiteIn(params.durationSec, 0.1, 600)) {
    return block(['hook preview corrupt/NaN/Infinity/sensitive/unbounded-lines — withheld at guard; owner validates plan/dims/line bound with a generic withheld error']);
  }
  const state = tryOwner(() => hookCardPreviewState(params as never));
  if (!state || !outGate(state, 100_000)) {
    return block(['hook preview failed/sensitive — layout unmeasured']);
  }
  return pass({ state }, ['preview only — approval gate on']);
}
export function strictCreatorPlaceholderPreviewState(
  params: unknown,
): StrictResult<{
  state: ReturnType<typeof creatorPlaceholderPreviewState>;
}> {
  if (!isRec(params) || !textGate(params.text, 500)
    || !intIn(params.width, 270, 4320)
    || !intIn(params.height, 480, 7680)) {
    return block(['placeholder corrupt/sensitive/guarantee — withheld at guard; owner withholds such text, never fits:true']);
  }
  const state = tryOwner(() => creatorPlaceholderPreviewState(params as never));
  if (!state || !outGate(state, 50_000)) {
    return block(['placeholder failed/overflow — shorten text, layout unmeasured']);
  }
  return pass({ state }, ['placeholder fit only — creator footage still needed']);
}
export function strictWrapCreatorPlaceholderText(
  params: unknown,
): StrictResult<{ text: string }> {
  if (!isRec(params) || !textGate(params.text, 500)) {
    return block(['placeholder text corrupt/sensitive/unbounded — withheld at guard; owner wraps withheld text to empty']);
  }
  const text = tryOwner(() => wrapCreatorPlaceholderText(params.text as string));
  if (!text || !outGate(text, 10_000)) {
    return block(['wrap failed/sensitive — withheld']);
  }
  return pass({ text });
}

// 6. repairAllocation — core fail-closed, but tables
// mutable and disclosures echo caller text.
const REPAIR_KINDS: RepairKind[] = ['stance', 'first_second', 'originality'];
export function strictCreateRepairAllocator(params: unknown): StrictResult<{
  allocator: RepairAllocator;
}> {
  if (JSON.stringify(REPAIR_PRIORITY) !== JSON.stringify(REPAIR_KINDS)
    || REPAIR_CAPS.stance !== 2 || REPAIR_CAPS.first_second !== 1
    || REPAIR_CAPS.originality !== 1
    || !Object.isFrozen(REPAIR_PRIORITY) || !Object.isFrozen(REPAIR_CAPS)) {
    return block(['repair tables mutated — priority/caps no longer canonical, quota unmeasured']);
  }
  if (!isRec(params) || typeof params.remainingInCap !== 'function'
    || typeof params.spendGeneration !== 'function'
    || typeof params.stanceGate !== 'boolean'
    || (params.caps !== undefined && (!isRec(params.caps)
      || Object.entries(params.caps).some(([k, v]) =>
        !REPAIR_KINDS.includes(k as RepairKind) || !intIn(v, 0, 10))))) {
    return block(['allocator corrupt/unknown-cap-kind — withheld at guard; owner withholds caps-key text in disclosures']);
  }
  let latched = false;
  const remaining = params.remainingInCap as () => unknown;
  const spend = params.spendGeneration as () => unknown;
  const inner = tryOwner(() => createRepairAllocator({
    stanceGate: params.stanceGate as boolean,
    caps: params.caps as never,
    remainingInCap: () => {
      if (latched) return -1;
      const v = tryOwner(() => remaining());
      if (!intIn(v, 0, 1000)) { latched = true; return -1; }
      return v;
    },
    spendGeneration: () => {
      if (latched) return { allowed: false, disclosure: 'quota state latched shut — reconcile before any repair call' };
      let v: unknown;
      try { v = spend(); } catch { latched = true; return { allowed: false, disclosure: 'spend callback failed — reconcile quota, provider must not be called' }; }
      if (!isRec(v) || typeof v.allowed !== 'boolean'
        || typeof v.disclosure !== 'string') {
        latched = true;
        return { allowed: false, disclosure: 'spend result malformed — reconcile quota' };
      }
      return {
        allowed: v.allowed,
        disclosure: textGate(v.disclosure, 300)
          ? v.disclosure : 'spend disclosure withheld',
      };
    },
  }));
  if (!inner) return block(['allocator failed — no repair quota may be spent']);
  const allocator: RepairAllocator = {
    trySpend: (kind) => REPAIR_KINDS.includes(kind)
      ? inner.trySpend(kind)
      : { allowed: false, disclosure: 'Repair allocation: unknown repair kind skipped — denied, never counted, provider must not be called.' },
    release: (kind, reason) => {
      if (REPAIR_KINDS.includes(kind)) {
        inner.release(kind, textGate(reason, 200) ? reason : 'reserve released');
      }
    },
    spent: (kind) => inner.spent(kind),
    drainDisclosures: () => inner.drainDisclosures()
      .filter((d) => outGate(d, 10_000)),
    summary: () => {
      const s = inner.summary();
      return outGate(s, 50_000) ? s : 'Repair allocation summary withheld — disclosure sensitive, quota state unmeasured.';
    },
  };
  return pass({ allocator },
    ['quota allocation only — approval gate on, critique reserve untouched']);
}

// 7. themeSystem — mutable packs; licence labels and
// exemplars rewritable; custom theme unvalidated.
const THEME_IDS = ['finance', 'fitness', 'travel', 'tech_news',
  'comedy', 'education', 'motivation', 'product_food',
  'cinematic', 'dead_deeds', 'true_crime'];
const packOk = (p: unknown): p is ThemePack => isRec(p)
  && THEME_IDS.includes(p.id as string) && textGate(p.name, 100)
  && textGate(p.tagline, 300)
  && [p.primaryColor, p.accentColor, p.bgHex]
    .every((c) => typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c))
  && textGate(p.fontFamily, 60) && textGate(p.framing, 300)
  && textGate(p.hookStyle, 300)
  && ['minimal', 'bold_keywords', 'sentence']
    .includes(p.defaultCaptionStyle as string)
  && finiteIn(p.pacingSecondsPerScene, 1, 10)
  && textGate(p.musicMood, 200)
  && Array.isArray(p.musicTracks) && p.musicTracks.length <= 20
  && p.musicTracks.every((t) => isRec(t) && textGate(t.id, 80)
    && textGate(t.title, 200) && textGate(t.mood, 200)
    && finiteIn(t.bpm, 40, 220) && licenceGate(t.licence)
    && textGate(t.licence, 200))
  && textArray(p.hookExemplars, 20, 500)
  && textArray(p.scriptStyleExemplars, 20, 500);
const copyPack = (p: ThemePack): ThemePack =>
  JSON.parse(JSON.stringify(p)) as ThemePack;
export function strictThemePack(params: unknown): StrictResult<{
  pack: ThemePack;
}> {
  if (!isRec(params) || !THEME_IDS.includes(params.id as string)) {
    return block(['theme id corrupt/unknown — no pack supplied']);
  }
  const pack = THEME_PACKS[params.id as keyof typeof THEME_PACKS];
  if (!packOk(pack) || pack.id !== params.id || !Object.isFrozen(pack)
    || !Object.isFrozen(pack.musicTracks) || !Object.isFrozen(pack.hookExemplars)) {
    return block(['theme pack mutated/corrupt/guarantee-licence — pack withheld; owner tables are deep-frozen']);
  }
  return pass({ pack: copyPack(pack) },
    ['copy returned — licence verbatim, never cleared; exemplars are style only, never quoted']);
}
export function strictThemeList(): StrictResult<{ packs: ThemePack[] }> {
  if (!Array.isArray(THEME_LIST) || !Object.isFrozen(THEME_LIST)
    || THEME_LIST.length !== THEME_IDS.length
    || THEME_LIST.some((p) => !packOk(p))
    || new Set(THEME_LIST.map((p) => p.id)).size !== THEME_IDS.length) {
    return block(['theme list mutated/corrupt — withheld; owner list/packs/tracks are deep-frozen']);
  }
  return pass({ packs: THEME_LIST.map(copyPack) },
    ['copies returned — shared theme table not handed out']);
}
export function strictCustomTheme(params: unknown): StrictResult<{
  theme: { name: string; primaryColor: string; accentColor: string;
    bgHex: string; musicMood: string; pacingSecondsPerScene: number };
}> {
  // Batch66 flip: owner validateCustomTheme now exists, so the
  // guard delegates to it instead of re-implementing validation.
  const result = validateCustomTheme(params);
  if (!result.ok) {
    return block(['custom theme corrupt/sensitive/NaN pacing/bad colour — owner validation withheld it, text never echoed']);
  }
  return pass({ theme: result.theme }, ['custom theme only — approval gate on']);
}

export const BATCH65_OWNER_FIXES: string[] = [
  '1. trendCatalogue: supplyTrendCatalogue must require asOfDate (future attestation/trend claim supplied today when omitted), screen guarantee/clearance/non-commercial licence labels before licensed_library lane, screen phone/invisible/injection title/tags/source/claim text, bound beat arrays and excluded/disclosure lists, and never echo a corrupt asOfDate.',
  '2. processPanel: redactSecrets must cover phone/email/otp-style secrets; shapeProcessEvent must validate kind/stage/progress/cost/status and strip extra fields instead of spreading garbage/Infinity/phone; plainProcessSummary must not claim draft ready without done evidence; mapStageToProcessStage/buildTimeline/summarizeProcess/providerNarration must not throw on null; formatElapsed/formatProcessCost must reject NaN/Infinity/negative; deep-freeze PROCESS_STAGES.',
  '3. lintInputs: buildLintInputs must validate scenes/materials/recipe (finite durations, timing-source enum, bounded counts, screened caption/voice/nouns) instead of NaN cursor + garbage voiceTimingSource + phone echo, coerce isAssetVerified to strict boolean, and relintRun must not return the stale prior verdict when recipe is missing or throw on null.',
  '4. knowledgeBookAggregation: aggregateDistilledProfiles must screen creator/sourceLabel and niche slug (phone/guarantee creators read eligible, invisible niche splits evidence), normalise creator identity so case/separator variants of one creator cannot inflate distinctCreators, and canonicalVideoIdentity must strip token/key query params instead of counting one video per token.',
  '5. sceneCardPreview: creatorPlaceholderPreviewState/wrapCreatorPlaceholderText/resolveSceneCardPreview must screen phone/guarantee/injection placeholder text instead of fits:true + verbatim echo; hookCardPreviewState must validate plan/dimensions/line count instead of throwing on null plan and laying out unbounded lines.',
  '6. repairAllocation: deep-freeze REPAIR_PRIORITY/REPAIR_CAPS (runtime mutation redefines quota policy today) and screen caller text echoed in disclosures — caps keys, release reason, unknown kind, thrown spend/remaining errors and spend disclosure all relay phone text into generationRepairs.',
  '7. themeSystem: deep-freeze THEME_PACKS/THEME_LIST including musicTracks and exemplars (a CC0 licence label is rewritable to a guarantee claim at runtime today) and add validation for CustomThemeInput (hex colours, finite pacing, screened name/mood).',
];

export type Batch65QuotaLane = 'critique' | 'stt';
export interface Batch65QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch65QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch65QuotaLane[], licenceNote: string): Batch65QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH65_HUNT_QUALITY_SPECS: Batch65QualitySpec[] = [
  spec('sundial-gnomon-shadow-sweep-reveal', 'hook/sound-off',
    ['critique'], 'creator-owned sundial footage; any stock licence verbatim, never cleared'),
  spec('tide-mill-wheel-turn-reveal', 'retention/creator material',
    ['stt', 'critique'], 'creator-owned tide-mill footage; any stock licence verbatim, never cleared'),
  spec('hot-air-balloon-burner-flare-reveal', 'originality/saveability',
    ['critique'], 'creator-owned balloon footage; any stock licence verbatim, never cleared'),
  spec('waterwheel-sluice-open-reveal', 'hook/retention',
    ['critique'], 'creator-owned waterwheel footage; any stock licence verbatim, never cleared'),
];
