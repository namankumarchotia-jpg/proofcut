// Batch 66 hunt — guards + new quality option names.
// Hunted fresh (not batches 59-65): agencyClients,
// providerOutputRepair, clipFinder, averagePanel,
// trendSoundMatch, fundamentalsJudge, effectPresets.
// Probes temp-dir only, fake numbers; no ledger/store/data,
// no provider/network. BATCH66_OWNER_FIXES ranks source fixes.
// Batch 67 update: all 7 owner fixes below have landed at
// source (see batch67OwnerFixes.test). Guards remain as
// defence-in-depth, often stricter than the owner (e.g. prose-
// wrapped provider JSON, asOf always required, all-dimension
// fundamentals evidence); no guard verdict flips were needed.
// Dry, fail-closed,
// providerCalls 0, publishes false, licence verbatim,
// approval gate untouched. Options NAMES ONLY.
// Probed real defects: agencyClients validates ok:true a
// phone-named client whose authoriser/note are a guarantee/
// CC-BY-NC clearance claim, checkAuthorization then reads
// active and agencyClipExportGate ok:true; snapshot and
// audit CSV echo phone/guarantee/email (degraded:false),
// filename embeds phone digits, unknown status/platform
// echo phone, 1-char OAuth secrets read configured,
// AUDIT_CSV_COLUMNS runtime-mutable; providerOutputRepair
// parseModelJsonObject ok:true verbatim phone/guarantee-
// NC licence/invisible text, unbounded size/depth, extracts
// objects from arrays/prose (normalize* are hardened);
// clipFinder guarantee/clearance transcript becomes a
// pending-approval candidate verbatim and the incomplete-
// tail note echoes the fragment; averagePanel scoreDry/
// collect/format throw on null/empty/forged and
// summarisePanelScores counts 8 copies of one cell as a
// complete 10/10 panel; trendSoundMatch planTrendSoundCut
// returns a forged match (phone/guarantee) verbatim in
// result.match, stale trend reads evidenced without asOf,
// NC licence text echoed in ineligible record;
// fundamentalsJudge gate pass:true on bare forged core
// scores with no evidence and non-core unmeasured,
// scoreFundamentals unbounded scenes and scores phone/
// guarantee scene text; effectPresets hardened/frozen but
// recipeToPresetState ignores extra top-level keys and
// presetToRecipe accepts forged label/detail (dropped).
import {
  AUDIT_CSV_COLUMNS, agencyClipExportGate, auditCsvFilename,
  auditLogToCsvDetailed, authorizationSnapshot,
  checkAuthorization, decideAgencyClip, oauthConfigStatus,
  validateAgencyClientInput,
} from './agencyClients';
import {
  coerceCritiqueScore, normalizeCritiqueOutput,
  normalizeStage2Output, parseModelJsonObject,
} from './providerOutputRepair';
import { findClips, scoreHookText } from './clipFinder';
import {
  formatDryPanelReport, mean, runDryPanel,
  summarisePanelScores, PANEL_DIMENSIONS,
} from './averagePanel';
import {
  matchTrendSound, planTrendSoundCut,
} from './trendSoundMatch';
import {
  fundamentalsGate, scoreFundamentals,
  FUNDAMENTALS_DIMENSIONS,
} from './fundamentalsJudge';
import {
  EFFECT_PRESETS, isValidTechniqueParams, presetToRecipe,
  recipeToPresetState,
} from './effectPresets';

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
const isoDateTime = (v: unknown): v is string => typeof v === 'string'
  && v.length <= 40 && isoDate(v.slice(0, 10))
  && !Number.isNaN(Date.parse(v));
const textArray = (v: unknown, maxItems: number, maxLen: number): boolean =>
  v === undefined || v === null
  || (Array.isArray(v) && v.length <= maxItems
    && v.every((t) => textGate(t, maxLen)));
const slug = (v: unknown, max = 80): v is string =>
  typeof v === 'string' && v.length >= 1 && v.length <= max
  && /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(v);

// 1. agencyClients — WORST: guarantee authorisation reads
// active and export ok:true; phone/guarantee echoed.
const authOk = (a: unknown): boolean => isRec(a)
  && textGate(a.authorisedBy, 90)
  && Array.isArray(a.platforms) && a.platforms.length >= 1
  && a.platforms.length <= 2
  && new Set(a.platforms).size === a.platforms.length
  && a.platforms.every((p) => p === 'youtube' || p === 'instagram')
  && isoDate(a.expiresAt) && isoDateTime(a.attestedAt)
  && optText(a.campaignName, 90) && optText(a.note, 500)
  && (a.revokedAt === undefined || a.revokedAt === null
    || a.revokedAt === '' || isoDateTime(a.revokedAt))
  && optText(a.revokedBy, 90);
const clientOk = (c: unknown): boolean => isRec(c)
  && textGate(c.name, 90) && optText(c.campaignName, 90)
  && optText(c.youtubeChannel, 300) && optText(c.instagramHandle, 60)
  && (c.authorization === undefined || c.authorization === null
    || authOk(c.authorization));
export function strictValidateAgencyClient(params: unknown): StrictResult<{
  result: ReturnType<typeof validateAgencyClientInput>;
}> {
  if (!isRec(params) || !clientOk(params.input)
    || !isoDateTime(params.nowIso)) {
    return block(['agency client corrupt/sensitive/guarantee — owner now refuses phone/guarantee authorisation at source; guard stays stricter']);
  }
  const result = tryOwner(() => validateAgencyClientInput(
    params.input as never, params.nowIso as string));
  if (!result || !outGate(result, 20_000)) {
    return block(['agency validation failed/sensitive — withheld']);
  }
  return pass({ result },
    ['authorization recorded, not independently verified — approval gate on']);
}
export function strictAgencyAuthorization(params: unknown): StrictResult<{
  verdict: ReturnType<typeof checkAuthorization>;
  snapshot: ReturnType<typeof authorizationSnapshot>;
}> {
  if (!isRec(params) || !clientOk(params.client)
    || !isRec(params.client) || !authOk(params.client.authorization)
    || !['youtube', 'instagram', 'upload'].includes(params.platform as string)
    || !isoDate(params.nowDate)) {
    return block(['agency authorization corrupt/sensitive/guarantee/unknown-platform — owner now reads guarantee authorisation invalid with no echo; guard stays stricter']);
  }
  const client = params.client as never;
  const verdict = tryOwner(() => checkAuthorization(
    client, params.platform as never,
    new Date(`${params.nowDate as string}T12:00:00Z`)));
  const snapshot = tryOwner(() => authorizationSnapshot(client));
  if (!verdict || !snapshot || !outGate({ verdict, snapshot }, 20_000)) {
    return block(['agency authorization failed/sensitive — withheld']);
  }
  return pass({ verdict, snapshot },
    ['snapshot verbatim — authorization never cleared here']);
}
export function strictAgencyExportGate(params: unknown): StrictResult<{
  result: ReturnType<typeof agencyClipExportGate>;
  decision: ReturnType<typeof decideAgencyClip>;
}> {
  const clip = isRec(params) ? params.clip : null;
  if (!isRec(params) || !isRec(clip)
    || !['clip_plan', 'pending_internal_approval',
      'pending_client_approval', 'approved', 'rework_requested',
      'rejected'].includes(clip.status as string)
    || !['youtube', 'instagram'].includes(clip.platform as string)
    || !clientOk(params.client) || !isoDate(params.nowDate)
    || !['internal', 'client'].includes(params.actor as string)
    || !['approve', 'rework', 'reject'].includes(params.action as string)) {
    return block(['agency export/decision corrupt/sensitive — owner export gate now blocks guarantee authorisation, no echo; guard stays stricter']);
  }
  const result = tryOwner(() => agencyClipExportGate(
    clip as never, params.client as never,
    new Date(`${params.nowDate as string}T12:00:00Z`)));
  const decision = tryOwner(() => decideAgencyClip(
    clip as never, params.actor as never, params.action as never));
  if (!result || !decision || !outGate({ result, decision }, 10_000)) {
    return block(['agency export gate failed/sensitive — withheld']);
  }
  return pass({ result, decision },
    ['export gate only — approval never publishes']);
}
const EXPECTED_CSV_COLUMNS = 'timestamp,stage,action,why,evidence,model,cost_usd,cost_inr,prev_hash,hash';
export function strictAuditCsv(params: unknown): StrictResult<{
  result: ReturnType<typeof auditLogToCsvDetailed>; filename: string;
}> {
  const eventOk = (e: unknown): boolean => isRec(e)
    && (e.timestamp === undefined || isoDateTime(e.timestamp))
    && optText(e.stage, 120) && optText(e.action, 500)
    && optText(e.why, 2000) && optText(e.evidence, 2000)
    && optText(e.model, 120)
    && (e.costUsd === undefined || finiteIn(e.costUsd, 0, 1_000_000))
    && (e.costInr === undefined || finiteIn(e.costInr, 0, 100_000_000))
    && optText(e.prevHash, 200) && optText(e.hash, 200);
  if (!isRec(params) || !Array.isArray(params.events)
    || params.events.length > 1000 || params.events.some((e) => !eventOk(e))
    || !slug(params.workspaceId, 60) || !isoDate(params.dateIso)
    || AUDIT_CSV_COLUMNS.join(',') !== EXPECTED_CSV_COLUMNS) {
    return block(['audit csv corrupt/sensitive/guarantee/mutated-columns — owner now withholds such cells degraded, filename generic, columns frozen; guard stays stricter']);
  }
  const result = tryOwner(() => auditLogToCsvDetailed(params.events));
  const filename = auditCsvFilename(
    params.workspaceId as string, params.dateIso as string);
  if (!result || result.degraded || !outGate(result, 2_000_000)
    || GUARANTEE.test(result.csv)) {
    return block(['audit csv failed/degraded/sensitive — withheld']);
  }
  return pass({ result, filename }, ['audit export only — nothing posted']);
}
export function strictOauthStatus(params: unknown): StrictResult<{
  result: ReturnType<typeof oauthConfigStatus>;
}> {
  const envOk = isRec(params) && isRec(params.env)
    && Object.keys(params.env).length <= 20
    && Object.entries(params.env).every(([k, v]) =>
      /^[A-Z][A-Z0-9_]{2,60}$/.test(k)
      && (v === undefined || (typeof v === 'string'
        && v.length >= 16 && v.length <= 512 && !/\s/.test(v)
        && !INVISIBLE.test(v))));
  if (!envOk) {
    return block(['oauth env corrupt/short-secret — owner now requires plausible secret lengths; guard stays stricter']);
  }
  const result = tryOwner(() => oauthConfigStatus(
    (params as Record<string, unknown>).env as never));
  if (!result || !outGate(result, 20_000)) {
    return block(['oauth status failed/sensitive — withheld']);
  }
  return pass({ result }, ['secret names only — values never echoed']);
}

// 2. providerOutputRepair — raw parser launders verbatim;
// normalize* hardened, pinned behind the same screen.
export function strictParseModelJson(params: unknown): StrictResult<{
  result: ReturnType<typeof parseModelJsonObject>;
}> {
  const raw = isRec(params) ? params.raw : null;
  let depth = 0; let maxDepth = 0;
  if (typeof raw === 'string') {
    for (const ch of raw) {
      if (ch === '{' || ch === '[') maxDepth = Math.max(maxDepth, ++depth);
      if (ch === '}' || ch === ']') depth--;
    }
  }
  if (typeof raw !== 'string' || raw.length < 2 || raw.length > 20_000
    || !raw.trim().startsWith('{') || !raw.trim().endsWith('}')
    || maxDepth > 32 || INVISIBLE.test(raw) || sensitiveHit(raw)
    || INJECTION.test(raw) || GUARANTEE.test(raw) || CLEARANCE.test(raw)) {
    return block(['provider json corrupt/sensitive/guarantee/clearance/invisible/unbounded/prose-wrapped — owner now bounds size/depth and screens parsed payload, licence verbatim never cleared; guard stays stricter']);
  }
  const result = tryOwner(() => parseModelJsonObject(raw));
  if (!result || !result.ok || !outGate(result, 50_000)
    || GUARANTEE.test(JSON.stringify(result))) {
    return block(['provider json unusable/sensitive — withheld, regenerate']);
  }
  return pass({ result },
    ['parsed draft only — licence verbatim, never cleared, approval gate on']);
}
export function strictNormalizeProviderOutput(params: unknown): StrictResult<{
  result: ReturnType<typeof normalizeStage2Output>
    | ReturnType<typeof normalizeCritiqueOutput>;
}> {
  const rawText = isRec(params)
    ? tryOwner(() => JSON.stringify(params.raw)) : null;
  if (!isRec(params)
    || !['stage2', 'critique'].includes(params.kind as string)
    || !isRec(params.raw) || !rawText || rawText.length > 50_000
    || INVISIBLE.test(rawText) || sensitiveHit(rawText)
    || INJECTION.test(rawText) || GUARANTEE.test(rawText)
    || CLEARANCE.test(rawText)) {
    return block(['provider output corrupt/sensitive/guarantee/unbounded — withheld before repair, never repaired into a draft']);
  }
  const result = params.kind === 'stage2'
    ? normalizeStage2Output(params.raw)
    : normalizeCritiqueOutput(params.raw);
  if (!outGate(result, 100_000)) {
    return block(['provider output failed/sensitive — withheld']);
  }
  return pass({ result }, ['repaired draft only — approval gate on']);
}
export function strictCoerceCritiqueScore(params: unknown): StrictResult<{
  score: number;
}> {
  if (!isRec(params) || !finiteIn(params.value, 0, 10)) {
    return block(['critique score corrupt/NaN/Infinity/out-of-range — unmeasured, never clamped']);
  }
  const score = coerceCritiqueScore(params.value);
  if (score === null) return block(['critique score unmeasured']);
  return pass({ score }, ['supplied score only — judge honesty kept']);
}

// 3. clipFinder — guarantee transcript must not candidate.
export function strictFindClips(params: unknown): StrictResult<{
  result: ReturnType<typeof findClips>;
}> {
  const segOk = (s: unknown): boolean => isRec(s)
    && finiteIn(s.startSec, 0, 86_400) && finiteIn(s.endSec, 0, 86_400)
    && (s.endSec as number) > (s.startSec as number)
    && textGate(s.text, 2000) && optText(s.speaker, 80);
  const opts = isRec(params) && isRec(params.options) ? params.options : {};
  if (!isRec(params) || !Array.isArray(params.segments)
    || params.segments.length < 1 || params.segments.length > 500
    || params.segments.some((s) => !segOk(s))
    || (params.options !== undefined && !isRec(params.options))
    || (opts.minSec !== undefined && !finiteIn(opts.minSec, 5, 179))
    || (opts.maxSec !== undefined && !finiteIn(opts.maxSec, 6, 180))
    || (opts.maxCandidates !== undefined
      && !intIn(opts.maxCandidates, 1, 20))) {
    return block(['clip segments corrupt/sensitive/guarantee/clearance/unbounded — owner now refuses guarantee/clearance transcript windows; guard stays stricter']);
  }
  const result = tryOwner(() => findClips(
    params.segments as never, opts as never));
  if (!result || result.autoPublishEnabled !== false
    || result.candidates.some((c) => c.status !== 'pending_creator_approval'
      || c.autoPublishEnabled !== false
      || GUARANTEE.test(c.transcriptText) || CLEARANCE.test(c.transcriptText))
    || !outGate(result, 500_000)) {
    return block(['clip finder failed/sensitive — no candidate']);
  }
  return pass({ result },
    ['candidates pending approval — source licence unknown, never cleared']);
}
export function strictScoreHookText(params: unknown): StrictResult<{
  result: ReturnType<typeof scoreHookText>;
}> {
  if (!isRec(params) || !textGate(params.text, 500)) {
    return block(['hook text corrupt/sensitive/guarantee — unmeasured, never echoed']);
  }
  const result = scoreHookText(params.text);
  if (!outGate(result, 10_000)) return block(['hook score withheld']);
  return pass({ result }, ['ranking aid only — not a retention claim']);
}

// 4. averagePanel — throws on forged; duplicate cells must
// not manufacture a complete panel average.
export function strictSummarisePanelScores(params: unknown): StrictResult<{
  stats: ReturnType<typeof summarisePanelScores>;
}> {
  const entryOk = (e: unknown): boolean => isRec(e) && slug(e.cellId, 60)
    && finiteIn(e.overall, 0, 10) && isRec(e.dimensions)
    && PANEL_DIMENSIONS.every((d) =>
      finiteIn((e.dimensions as Record<string, unknown>)[d], 0, 10))
    && Math.abs((e.overall as number)
      - PANEL_DIMENSIONS.reduce((a, d) => a
        + ((e.dimensions as Record<string, number>)[d]), 0)
        / PANEL_DIMENSIONS.length) <= 1.5;
  const entries = isRec(params) ? params.entries : null;
  if (!Array.isArray(entries) || entries.length !== 8
    || entries.some((e) => !entryOk(e))
    || new Set(entries.map((e) => (e as Record<string, unknown>).cellId)).size !== 8) {
    return block(['panel entries corrupt/duplicate/inconsistent — owner now de-duplicates and reads duplicate cells incomplete; guard stays stricter']);
  }
  const stats = tryOwner(() => summarisePanelScores(entries as never));
  if (!stats || stats.completeCells !== 8 || !outGate(stats, 50_000)) {
    return block(['panel summary incomplete/sensitive — no average quoted']);
  }
  return pass({ stats },
    ['supplied scores only — dry/live label kept, judge honest']);
}
export function strictDryPanelReport(params?: unknown): StrictResult<{
  report: ReturnType<typeof runDryPanel>; text: string;
}> {
  if (params !== undefined && !(isRec(params)
    && Object.keys(params).length === 0)) {
    return block(['dry panel forged input — owner now fails closed unmeasured without throwing; guard stays stricter']);
  }
  const report = tryOwner(() => runDryPanel());
  const text = report ? tryOwner(() => formatDryPanelReport(report)) : null;
  if (!report || !text || report.isLive !== false
    || report.cells.length !== 8 || report.stats.completeCells !== 8
    || !outGate({ report, text }, 1_000_000)) {
    return block(['dry panel failed/sensitive — no score quoted']);
  }
  return pass({ report, text },
    ['DRY PROXY only — not a live judge verdict, providerCalls 0']);
}
export function strictPanelMean(params: unknown): StrictResult<{
  value: number;
}> {
  if (!isRec(params) || !Array.isArray(params.values)
    || params.values.length < 1 || params.values.length > 100
    || params.values.some((v) => !finiteIn(v, 0, 10))) {
    return block(['panel mean corrupt/NaN/Infinity/out-of-range — unmeasured']);
  }
  const value = mean(params.values as number[]);
  if (value === null) return block(['panel mean unmeasured']);
  return pass({ value });
}

// 5. trendSoundMatch — asOf required; forged match never
// returned verbatim; NC licence stays ineligible verbatim.
export function strictMatchTrendSound(params: unknown): StrictResult<{
  result: ReturnType<typeof matchTrendSound>;
}> {
  const asOf = isRec(params) && isRec(params.options)
    ? params.options.asOfDate : null;
  const req = isRec(params) ? params.request : null;
  const trackOk = (t: unknown): boolean => isRec(t) && slug(t.id, 80)
    && textGate(t.title, 300) && optText(t.artist, 200)
    && ['licensed_library', 'platform_audio_library',
      'buyer_supplied', 'unknown'].includes(t.lane as string)
    && (t.bpm === undefined || t.bpm === null || finiteIn(t.bpm, 40, 220))
    && textArray(t.moodTags, 24, 60) && textArray(t.nicheTags, 24, 60)
    && (t.energy === undefined || t.energy === null
      || finiteIn(t.energy, 0, 1))
    && (t.durationSec === undefined || t.durationSec === null
      || finiteIn(t.durationSec, 0.1, 3600))
    && optText(t.licence, 200)
    && (t.commercialAllowed === undefined
      || typeof t.commercialAllowed === 'boolean')
    && (t.beatTimesSec === undefined
      || (Array.isArray(t.beatTimesSec) && t.beatTimesSec.length <= 2000
        && t.beatTimesSec.every((b, i, a) => finiteIn(b, 0, 3600)
          && (i === 0 || b > (a[i - 1] as number)))))
    && (t.trendClaim === undefined || t.trendClaim === null
      || (isRec(t.trendClaim) && textGate(t.trendClaim.claim, 120)
        && textGate(t.trendClaim.source, 200)
        && textGate(t.trendClaim.platform, 80)
        && isoDate(t.trendClaim.observedAt)
        && (t.trendClaim.observedAt as string) <= (asOf as string)
        && optText(t.trendClaim.metric, 160)))
    && (t.attestation === undefined || t.attestation === null
      || (isRec(t.attestation) && textGate(t.attestation.platform, 80)
        && isoDate(t.attestation.attestedAt)
        && (t.attestation.attestedAt as string) <= (asOf as string)));
  const catalogue = isRec(params) ? params.catalogue : null;
  if (!isoDate(asOf) || !isRec(req) || !textGate(req.niche, 120)
    || !textArray(req.moodTags, 24, 60)
    || (req.targetBpm !== undefined && req.targetBpm !== null
      && !finiteIn(req.targetBpm, 40, 220))
    || (req.durationSec !== undefined && req.durationSec !== null
      && !finiteIn(req.durationSec, 0.1, 3600))
    || (req.mode !== undefined && req.mode !== 'personal'
      && req.mode !== 'agency')
    || !Array.isArray(catalogue) || catalogue.length > 50
    || catalogue.some((t) => !trackOk(t))
    || new Set(catalogue.map((t) => (t as Record<string, unknown>).id)).size
      !== catalogue.length) {
    return block(['sound match corrupt/sensitive/guarantee/no-asOf/future-claim/duplicate — owner now rejects trend evidence without asOf and keeps NC label verbatim on record only; guard stays stricter']);
  }
  const result = tryOwner(() => matchTrendSound(
    req as never, catalogue as never,
    (params as Record<string, unknown>).options as never));
  const rec = result?.recommendation;
  if (!result || result.autoPublish !== false
    || result.approvalStatus !== 'pending_creator_approval'
    || (rec !== null && rec !== undefined && (!rec.eligible
      || GUARANTEE.test(rec.licenceState.licenceLabel)
      || CLEARANCE.test(rec.licenceState.licenceLabel)
      || (rec.licenceState.commercialAllowed
        && NONCOMMERCIAL.test(rec.licenceState.licenceLabel))))
    || !outGate(result, 500_000)) {
    return block(['sound match failed/sensitive — nothing recommended']);
  }
  return pass({ result },
    ['licence verbatim — commercial use never cleared here, approval gate on']);
}
export function strictPlanTrendSoundCut(params: unknown): StrictResult<{
  result: ReturnType<typeof planTrendSoundCut>;
}> {
  const m = isRec(params) ? params.match : null;
  const clips = isRec(params) ? params.clips : null;
  const matchOk = isRec(m) && textGate(m.title, 300)
    && ['licensed_library', 'platform_audio_library',
      'buyer_supplied', 'unknown'].includes(m.lane as string)
    && m.eligible === true
    && ['embed_licensed_track', 'add_in_app_only'].includes(m.action as string)
    && isRec(m.licenceState) && textGate(m.licenceState.note, 2000)
    && optText(m.licenceState.licenceLabel, 200)
    && !(typeof m.licenceState.licenceLabel === 'string'
      && NONCOMMERCIAL.test(m.licenceState.licenceLabel)
      && m.action === 'embed_licensed_track')
    && textGate(m.trendNote, 1000)
    && textArray(m.warnings, 50, 500)
    && textArray(m.ineligibilityReasons, 50, 500)
    && isRec(m.beatMap)
    && (m.beatMap.bpm === null || finiteIn(m.beatMap.bpm, 40, 220))
    && Array.isArray(m.beatMap.beatsSec)
    && m.beatMap.beatsSec.length <= 2000
    && m.beatMap.beatsSec.every((b) => finiteIn(b, 0, 3600));
  if (!matchOk || !Array.isArray(clips) || clips.length < 1
    || clips.length > 50
    || clips.some((c) => !isRec(c) || !slug(c.id, 60)
      || !finiteIn(c.durationSec, 0.1, 600))) {
    return block(['sound cut plan corrupt/forged/ineligible/sensitive — owner now validates shape and returns a sanitised/blocked copy; guard stays stricter']);
  }
  const result = tryOwner(() => planTrendSoundCut(
    m as never, clips as never));
  if (!result || result.autoPublish !== false
    || result.approvalStatus !== 'pending_creator_approval'
    || !outGate(result, 500_000)) {
    return block(['sound cut plan failed/sensitive — withheld']);
  }
  return pass({ result },
    ['cut plan pending approval — licence verbatim, nothing embedded by guard']);
}

// 6. fundamentalsJudge — evidence required for a pass.
export function strictScoreFundamentals(params: unknown): StrictResult<{
  result: ReturnType<typeof scoreFundamentals>;
}> {
  const sceneOk = (s: unknown): boolean => isRec(s)
    && finiteIn(s.durationSec, 0.1, 60)
    && optText(s.onScreenCaption, 500) && optText(s.voiceoverLine, 2000)
    && optText(s.soundCue, 200) && optText(s.visualDescription, 1000)
    && optText(s.transitionIn, 80) && optText(s.kenBurnsPreset, 80)
    && optText(s.captionAnimation, 80);
  const supplied = (v: unknown): boolean => v === undefined || v === null
    || finiteIn(v, 0, 10);
  if (!isRec(params) || !Array.isArray(params.scenes)
    || params.scenes.length < 1 || params.scenes.length > 60
    || params.scenes.some((s) => !sceneOk(s))
    || !optText(params.title, 300)
    || (params.hasBgm !== undefined && typeof params.hasBgm !== 'boolean')
    || (params.hasSfx !== undefined && typeof params.hasSfx !== 'boolean')
    || (params.captionCoverage !== undefined
      && !finiteIn(params.captionCoverage, 0, 1))
    || !supplied(params.gradeScore) || !supplied(params.finishScore)
    || !supplied(params.motionScore)) {
    return block(['fundamentals input corrupt/sensitive/guarantee/unbounded/NaN — owner now bounds/screens scenes to all-unmeasured; guard stays stricter']);
  }
  const result = tryOwner(() => scoreFundamentals(params as never));
  if (!result || !outGate(result, 100_000)) {
    return block(['fundamentals failed/sensitive — unmeasured']);
  }
  return pass({ result },
    ['advisory scores only — unmeasured stays unmeasured']);
}
export function strictFundamentalsGate(params: unknown): StrictResult<{
  result: ReturnType<typeof fundamentalsGate>;
}> {
  const r = isRec(params) ? params.result : null;
  const dims = FUNDAMENTALS_DIMENSIONS.map((d) => d.id);
  const evidenceOk = isRec(r) && isRec(r.scores) && isRec(r.dimensions)
    && Array.isArray(r.unmeasured) && r.unmeasured.length === 0
    && dims.every((d) => {
      const dim = (r.dimensions as Record<string, unknown>)[d];
      return finiteIn((r.scores as Record<string, unknown>)[d], 0, 10)
        && isRec(dim) && dim.status === 'measured'
        && dim.score === (r.scores as Record<string, unknown>)[d]
        && textArray(dim.notes, 20, 500);
    });
  if (!evidenceOk) {
    return block(['fundamentals gate bare/forged/unmeasured — owner now requires consistent dimension evidence or a complete bare map; guard stays stricter']);
  }
  const result = tryOwner(() => fundamentalsGate(r as never));
  if (!result || !outGate(result, 20_000)) {
    return block(['fundamentals gate failed/sensitive — no pass quoted']);
  }
  return pass({ result },
    ['gate advisory for human approver — nothing auto-publishes']);
}

// 7. effectPresets — hardened/frozen; pin exact shapes.
const presetsIntact = (): boolean => Object.isFrozen(EFFECT_PRESETS)
  && EFFECT_PRESETS.every((p) => Object.isFrozen(p)
    && Object.isFrozen(p.step) && Object.isFrozen(p.step.params));
export function strictEffectPreset(params: unknown): StrictResult<{
  preset: (typeof EFFECT_PRESETS)[number];
  recipe: ReturnType<typeof presetToRecipe>;
}> {
  const preset = isRec(params)
    ? EFFECT_PRESETS.find((p) => p.id === params.id) : undefined;
  if (!preset || !presetsIntact()
    || (isRec(params) && Object.keys(params).some(
      (k) => k !== 'id' && k !== 'params'))
    || (isRec(params) && params.params !== undefined
      && !isValidTechniqueParams(preset.step.techniqueId, params.params))) {
    return block(['effect preset corrupt/unknown/extra-keys/NaN — forged label/detail and extra keys must not ride a canonical preset']);
  }
  const recipe = presetToRecipe(preset,
    ((params as Record<string, unknown>).params
      ?? preset.step.params) as never);
  if (!recipe || !outGate(recipe, 10_000)) {
    return block(['effect preset failed — no recipe']);
  }
  return pass({
    preset: JSON.parse(JSON.stringify(preset)) as typeof preset, recipe,
  }, ['manual recipe only — approval gate on']);
}
export function strictRecipeToPresetState(params: unknown): StrictResult<{
  result: ReturnType<typeof recipeToPresetState>;
}> {
  const step = isRec(params) ? params.step : null;
  if (!isRec(step)
    || Object.keys(step).sort().join(',') !== 'params,source,techniqueId'
    || (step.source !== 'manual' && step.source !== 'code')
    || !isValidTechniqueParams(step.techniqueId, step.params)
    || !presetsIntact()) {
    return block(['recipe step corrupt/extra-keys/NaN — owner now rejects extra keys/forged label-detail; guard stays stricter']);
  }
  const result = recipeToPresetState(step as never);
  if (!outGate(result, 10_000)) return block(['recipe state withheld']);
  return pass({ result }, ['panel state only — nothing rendered']);
}
export function strictEffectPresetList(params?: unknown): StrictResult<{
  presets: typeof EFFECT_PRESETS;
}> {
  if ((params !== undefined && !(isRec(params)
    && Object.keys(params).length === 0)) || !presetsIntact()) {
    return block(['effect preset list forged/mutated — canonical frozen list only']);
  }
  return pass({
    presets: JSON.parse(JSON.stringify(EFFECT_PRESETS)) as typeof EFFECT_PRESETS,
  });
}

export const BATCH66_OWNER_FIXES: string[] = [
  '1. agencyClients: screen name/campaign/authorisedBy/note for sensitive/guarantee/clearance/non-commercial text in validate/checkAuthorization/snapshot/export gate (today a phone-named client with guarantee/CC-BY-NC authoriser validates ok:true, reads active and export-gates ok:true), redact audit CSV cells and filename, stop echoing unknown status/platform, require plausible OAuth secret lengths, freeze AUDIT_CSV_COLUMNS.',
  '2. providerOutputRepair: screen and bound parseModelJsonObject (size/depth, sensitive/guarantee/clearance/invisible, no prose/array extraction) — today it returns ok:true verbatim phone/guarantee-NC licence at unbounded size/depth; normalize* already withhold, keep that.',
  '3. clipFinder: refuse guarantee/clearance transcript windows as candidates and stop echoing the incomplete-tail fragment in notes (today both ship verbatim into a pending-approval candidate).',
  '4. averagePanel: fail closed instead of throwing in scoreDryFromAudits/collectDryAuditInputs/formatDryPanelReport on null/empty/forged input, and require 8 unique consistent cells in summarisePanelScores (today 8 copies of one cell read as a complete 10/10 panel).',
  '5. trendSoundMatch: require asOfDate for trend freshness (stale evidence reads evidenced without it), never return a forged/ineligible match verbatim from planTrendSoundCut, and keep NC licence text out of ineligible echoes while keeping the label verbatim on the record.',
  '6. fundamentalsJudge: require measured-dimension evidence in fundamentalsGate (today bare forged core scores pass:true with non-core unmeasured) and bound/screen scoreFundamentals scenes (100k scenes and phone/guarantee scene text score today).',
  '7. effectPresets: reject extra top-level step keys in recipeToPresetState and forged preset label/detail in presetToRecipe instead of silently dropping them; presets are already deep-frozen with exact param keys — keep that.',
];

export type Batch66QuotaLane = 'critique' | 'stt';
export interface Batch66QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch66QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch66QuotaLane[], licenceNote: string): Batch66QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH66_HUNT_QUALITY_SPECS: Batch66QualitySpec[] = [
  spec('lighthouse-lamp-rotation-reveal', 'hook/sound-off',
    ['critique'], 'creator-owned lighthouse footage; any stock licence verbatim, never cleared'),
  spec('ferris-wheel-gondola-crest-reveal', 'retention/creator material',
    ['stt', 'critique'], 'creator-owned ferris-wheel footage; any stock licence verbatim, never cleared'),
  spec('drawbridge-counterweight-lift-reveal', 'originality/saveability',
    ['critique'], 'creator-owned drawbridge footage; any stock licence verbatim, never cleared'),
  spec('tidepool-starfish-unfold-reveal', 'hook/retention',
    ['critique'], 'creator-owned tidepool footage; any stock licence verbatim, never cleared'),
];
