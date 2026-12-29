// Batch 41 part C — problem hunt guards + new dry quality options.
// Hunted fresh (not in batches 36-40): guidedTake, makeReelJobs,
// assetRegistry, uploadReel, setupChecks, sourcingDeadline,
// providerCapabilities. Probes were in-memory/temp-dir only; no
// real ledger/store/data touched (makeReelJobs/guidedTake probes
// used mkdtemp dirs; setupChecks env was set/restored in-process).
// Guards only: owners are NOT edited here; BATCH41_OWNER_FIXES
// ranks the source fixes. Dry, fail-closed, providerCalls 0,
// publishes false, licence verbatim never cleared, approval gate
// untouched (guards never approve/post; they only refuse).
import { buildAssetRegistry } from '../src/lib/assetRegistry';
import {
  decideUploadReel, evaluateUploadCopy, missingUploadChunks,
  planUploadScenes, validateUploadMedia, UPLOAD_CHUNK_BYTES,
  UPLOAD_REEL_MAX_BYTES,
} from '../src/lib/uploadReel';
import { serializeMakeReelJob } from './makeReelJobs';
import { refreshGuidedTakeStaleness, MAX_GUIDED_TAKE_BYTES } from './guidedTake';
import {
  capTimeoutMs, createSourcingBudget, hostClassForUrl,
  isDownloadTimeoutError, SOURCING_MIN_ATTEMPT_MS,
  SOURCING_TOTAL_BUDGET_MS, type SourcingBudget,
} from './sourcingDeadline';
import { capableProviders, PROVIDER_CAPABILITIES } from './providerCapabilities';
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
const clockOk = (nowMs: unknown): nowMs is number =>
  fin(nowMs) && nowMs > 0 && nowMs < Date.parse('2100-01-01T00:00:00Z');
const PLACEHOLDER = /^(false|true|todo|changeme|change-me|placeholder|xxx+|none|null|undefined|your[-_ ]?(key|token|api[-_ ]?key)|sk-xxx.*)$/i;
const envUsable = (v: unknown): v is string =>
  typeof v === 'string' && v.trim().length >= 8 && !PLACEHOLDER.test(v.trim())
  && !INVISIBLE.test(v);

// 1. guidedTake — WORST: run.id is joined unsanitised into the
// take directory, so '../escape-run' writes uploaded bytes outside
// voice-takes/ (deeper ../ escapes the creator dir) BEFORE any
// alignment/content check, and garbage bytes are kept on failure;
// approvalStatus 'Posted_Manually'/' posted_manually ' bypasses
// the posted-voice lock (exact-string check only); mime/ext need
// not agree (video/mp4 + take.wav, audio/wav + take.exe both
// proceed to alignment and are stored as .wav); no magic-byte
// sniff; runScriptLines throws on a null scene.
const TAKE_EXT_BY_MIME: Record<string, string> = {
  'audio/webm': '.webm', 'audio/mp4': '.m4a', 'audio/x-m4a': '.m4a',
  'audio/mpeg': '.mp3', 'audio/wav': '.wav', 'audio/x-wav': '.wav',
  'audio/ogg': '.ogg', 'audio/aac': '.aac',
};
function takeMagicOk(ext: string, b: Uint8Array): boolean {
  const ascii = (from: number, to: number) =>
    String.fromCharCode(...b.subarray(from, to));
  if (b.length < 12) return false;
  switch (ext) {
    case '.wav': return ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WAVE';
    case '.mp3': return ascii(0, 3) === 'ID3'
      || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0);
    case '.ogg': return ascii(0, 4) === 'OggS';
    case '.webm': return b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3;
    case '.m4a': return ascii(4, 8) === 'ftyp';
    case '.aac': return b[0] === 0xff && (b[1] & 0xf6) === 0xf0;
    default: return false;
  }
}
export function strictGuidedTakePreflight(input: unknown): StrictResult<{
  runId: string; ext: string; byteLength: number;
}> {
  if (!isRec(input) || !isRec(input.run) || !isRec(input.workspace)) {
    return block(['guided take input/run/workspace corrupt — upload refused, never a throw']);
  }
  const run = input.run;
  if (!cleanText(run.id, 120) || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(run.id)
    || run.id.includes('..')) {
    return block(['run.id is not a safe path segment — a traversal id must never choose where uploaded bytes are written']);
  }
  if (!cleanText(input.workspace.id, 120)
    || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(input.workspace.id as string)
    || (input.workspace.id as string).includes('..')) {
    return block(['workspace.id is not a safe path segment — take directory untrusted']);
  }
  const status = typeof run.approvalStatus === 'string'
    ? run.approvalStatus.trim().toLowerCase() : '';
  const known = ['pending_creator_approval', 'approved_ready_to_post',
    'posted_manually', 'rework_requested', 'rejected', 'blocked'];
  if (!known.includes(status)) {
    return block([`approvalStatus ${String(run.approvalStatus)} unknown/corrupt — voice replacement refused`]);
  }
  if (status === 'posted_manually') {
    return block(['run already posted (any casing/padding) — its voice is locked']);
  }
  const bytes = input.audioBytes;
  if (!(bytes instanceof Uint8Array) || bytes.length === 0
    || bytes.length > MAX_GUIDED_TAKE_BYTES) {
    return block(['audioBytes missing/empty/over cap — no take stored']);
  }
  const mime = typeof input.mimeType === 'string'
    ? input.mimeType.split(';')[0].trim().toLowerCase() : '';
  const ext = TAKE_EXT_BY_MIME[mime];
  if (!ext) return block([`mimeType ${mime || '(none)'} is not an accepted audio type — extension alone never admits a take`]);
  if (input.filename !== undefined && input.filename !== null) {
    if (!cleanText(input.filename, 200)
      || (input.filename as string).includes('/')
      || (input.filename as string).includes('\\')
      || !(input.filename as string).toLowerCase().endsWith(ext)) {
      return block(['filename traversal/invisible or extension disagrees with mimeType — take identity untrusted']);
    }
  }
  if (!takeMagicOk(ext, bytes)) {
    return block([`audio bytes do not sniff as ${ext} — garbage is refused before storage, never kept for inspection`]);
  }
  if (!Array.isArray(run.scenes) || run.scenes.length === 0
    || run.scenes.some((s) => !isRec(s) || !cleanText(s.voiceoverLine, 500))) {
    return block(['run scenes/script lines corrupt — script-hash binding unmeasured']);
  }
  return pass({ runId: run.id, ext, byteLength: bytes.length });
}
export function strictGuidedTakeStaleness(run: unknown): StrictResult<{
  status: string;
}> {
  if (!isRec(run) || !Array.isArray(run.scenes)
    || run.scenes.some((s) => !isRec(s)
      || (s.voiceoverLine !== undefined && s.voiceoverLine !== null
        && typeof s.voiceoverLine !== 'string'))) {
    return block(['run/scenes corrupt — take staleness unmeasured, never current']);
  }
  const gt = run.guidedTake;
  if (gt === undefined || gt === null) {
    return pass({ status: 'none' }, ['no guided take on this run']);
  }
  if (!isRec(gt) || typeof gt.scriptHash !== 'string'
    || !/^[a-f0-9]{16,128}$/i.test(gt.scriptHash)
    || (gt.status !== 'current' && gt.status !== 'stale')) {
    return block(['guidedTake record corrupt (hash/status) — staleness unmeasured, never current']);
  }
  const refreshed = refreshGuidedTakeStaleness(run as never);
  return pass({ status: refreshed?.status ?? 'none' },
    refreshed?.status === 'stale'
      ? ['take is stale against the current script — re-record before render'] : []);
}

// 2. makeReelJobs — owner: maxConcurrentPerCreator NaN/Infinity
// disables the concurrency cap entirely (3 concurrent starts, quota
// double-spend); persisted records load unvalidated (id
// '../../evil', status 'approved_published', future timestamps,
// progress 999, providerAttempts string, kind garbage all load;
// serialize throws on a progress-less record); idempotency keys
// truncate at 128 chars so distinct requests collide and a rework
// reusing a generation key returns the old job; maxJobMs
// 0/NaN/Infinity silently disables the watchdog; progress NaN /
// costUsd -5 / costCapUsd Infinity serialises within_cap; a null
// result body still finishes done.
const JOB_KINDS = ['generation', 'full-auto', 'rework'];
const JOB_STATUSES = ['running', 'done', 'error', 'cancelled'];
export function strictJobStartParams(input: unknown): StrictResult<{
  creatorId: string; kind: string; maxConcurrentPerCreator: number;
  maxJobMs: number; idempotencyKey?: string;
}> {
  if (!isRec(input) || !cleanText(input.creatorId, 120)) {
    return block(['creatorId missing/corrupt — an empty creator bucket must never share jobs/quota']);
  }
  const kind = input.kind === undefined ? 'generation' : input.kind;
  if (!JOB_KINDS.includes(kind as string)) {
    return block([`job kind ${String(kind)} unknown — refused`]);
  }
  const cap = input.maxConcurrentPerCreator === undefined
    ? 1 : input.maxConcurrentPerCreator;
  if (!Number.isInteger(cap) || (cap as number) < 1 || (cap as number) > 4) {
    return block(['maxConcurrentPerCreator must be an integer 1-4 — NaN/Infinity/fractional caps never disable the concurrency cap']);
  }
  const maxJobMs = input.maxJobMs === undefined ? 600_000 : input.maxJobMs;
  if (!Number.isInteger(maxJobMs) || (maxJobMs as number) < 1_000
    || (maxJobMs as number) > 1_800_000) {
    return block(['maxJobMs must be a finite bounded watchdog — 0/NaN/Infinity never leaves a job running forever']);
  }
  let idempotencyKey: string | undefined;
  if (input.idempotencyKey !== undefined && input.idempotencyKey !== null) {
    if (!cleanText(input.idempotencyKey, 128)
      || (input.idempotencyKey as string).trim() !== input.idempotencyKey) {
      return block(['idempotencyKey corrupt/over 128 chars — keys are never truncated into collisions; hash long keys first']);
    }
    idempotencyKey = input.idempotencyKey;
  }
  return pass({
    creatorId: input.creatorId, kind: kind as string,
    maxConcurrentPerCreator: cap as number, maxJobMs: maxJobMs as number,
    ...(idempotencyKey ? { idempotencyKey } : {}),
  });
}
export function strictPersistedJobRecord(
  rec: unknown, nowMs: unknown,
): StrictResult<{ id: string; status: string }> {
  if (!clockOk(nowMs)) return block(['clock corrupt — job record freshness unmeasured']);
  if (!isRec(rec)) return block(['persisted job record corrupt — never loaded']);
  if (!cleanText(rec.id, 120) || !/^job-[a-z0-9-]+$/i.test(rec.id)) {
    return block(['persisted job id is not a safe job id — traversal/forged records never load']);
  }
  if (!cleanText(rec.creatorId, 120)) return block(['persisted job creatorId corrupt']);
  if (!JOB_STATUSES.includes(rec.status as string)) {
    return block([`persisted job status ${String(rec.status)} unknown — forged statuses never load`]);
  }
  if (!JOB_KINDS.includes(rec.kind as string)) {
    return block([`persisted job kind ${String(rec.kind)} unknown — never loaded`]);
  }
  if (!fin(rec.createdAt) || rec.createdAt <= 0 || rec.createdAt > nowMs + 5 * 60_000) {
    return block(['persisted job createdAt future/corrupt — record untrusted']);
  }
  if (rec.finishedAt !== undefined && rec.finishedAt !== null
    && (!fin(rec.finishedAt) || rec.finishedAt < rec.createdAt
      || rec.finishedAt > nowMs + 5 * 60_000)) {
    return block(['persisted job finishedAt corrupt/before createdAt/future']);
  }
  if (!isRec(rec.progress) || !cleanText(rec.progress.stage, 120)
    || !fin(rec.progress.progress) || rec.progress.progress < 0
    || rec.progress.progress > 100 || !fin(rec.progress.updatedAt)) {
    return block(['persisted job progress corrupt — serialize must never throw on a loaded record']);
  }
  if (!Array.isArray(rec.providerAttempts) || !Array.isArray(rec.events)) {
    return block(['persisted job providerAttempts/events corrupt — never loaded']);
  }
  if (rec.result !== undefined && rec.result !== null
    && (!isRec(rec.result) || !Number.isInteger(rec.result.statusCode)
      || !isRec(rec.result.body))) {
    return block(['persisted job result corrupt (statusCode/body) — a null body is never done']);
  }
  return pass({ id: rec.id, status: rec.status as string });
}
export function strictSerializeMakeReelJob(
  job: unknown, nowMs: unknown,
): StrictResult<{ payload: Record<string, unknown> }> {
  const rec = strictPersistedJobRecord(job, nowMs);
  if (rec.verdict === 'block') return block(rec.reasons);
  const j = job as Record<string, unknown>;
  const prog = j.progress as Record<string, unknown>;
  for (const f of ['costUsd', 'costCapUsd'] as const) {
    if (prog[f] !== undefined && prog[f] !== null
      && (!fin(prog[f]) || (prog[f] as number) < 0)) {
      return block([`job ${f} NaN/Infinity/negative — cost guardrail unmeasured, never within_cap`]);
    }
  }
  return pass({ payload: serializeMakeReelJob(job as never, nowMs as number) });
}

// 3. assetRegistry — owner: 'CC0, do not sell this' reads
// commercialAllowed:true with no flag; 'CC0 with model release
// unknown' is commercialAllowed:true AND licence_unknown;
// resale-prohibited is flagged yet still commercialAllowed;
// bidi id/title/credit pass and a CC BY entry is commercial on a
// bidi credit; credential-bearing sourceUrl kept verbatim;
// numeric licence throws in identityHash; case-variant duplicate
// ids ('A' CC0 / 'a' CC BY-NC) coexist as two entries; empty /
// non-array registry reads flagged:0 (clean).
const LICENCE_CAP_PROSE = /\b(do not sell|no resale|resale (?:prohibited|restricted|not allowed)|model release unknown|release unknown|rights unknown|licence unknown|license unknown|unknown rights)\b/i;
export function strictAssetRegistry(assets: unknown): StrictResult<{
  entries: ReturnType<typeof buildAssetRegistry>['entries']; flagged: number;
}> {
  if (!Array.isArray(assets) || assets.length === 0) {
    return block(['asset list empty/corrupt — an empty registry is unmeasured, never flagged:0 clean']);
  }
  const seenLower = new Map<string, string>();
  for (const a of assets) {
    if (!isRec(a)) return block(['an asset row is corrupt — registry withheld']);
    for (const f of ['id', 'title', 'origin', 'source', 'licence',
      'creatorCredit', 'sourcePageUrl'] as const) {
      if (a[f] !== undefined && a[f] !== null && typeof a[f] !== 'string') {
        return block([`asset ${f} is not text — registry withheld, never a throw`]);
      }
      if (typeof a[f] === 'string' && INVISIBLE.test(a[f] as string)) {
        return block([`asset ${f} carries invisible/bidi characters — identity/credit untrusted`]);
      }
    }
    if (a.commercialAllowed !== undefined && a.commercialAllowed !== null
      && typeof a.commercialAllowed !== 'boolean') {
      return block(['asset commercialAllowed is not an exact boolean — "false" the string never reads allowed']);
    }
    if (typeof a.id === 'string' && a.id.trim()) {
      const key = a.id.trim().toLowerCase();
      if (seenLower.has(key) && seenLower.get(key) !== a.id.trim()) {
        return block([`duplicate asset id differing only by case ("${seenLower.get(key)}" / "${a.id.trim()}") — ambiguous identity, rights withheld`]);
      }
      seenLower.set(key, a.id.trim());
    }
    if (typeof a.sourcePageUrl === 'string' && a.sourcePageUrl.trim()) {
      let url: URL;
      try { url = new URL(a.sourcePageUrl.trim()); } catch {
        return block(['asset sourcePageUrl is not a URL — provenance untrusted']);
      }
      if (url.protocol !== 'https:' || url.username || url.password) {
        return block(['asset sourcePageUrl must be https without embedded credentials — provenance links never carry secrets']);
      }
    }
  }
  const built = buildAssetRegistry(assets as never);
  const warnings: string[] = [];
  const entries = built.entries.map((e) => {
    if (e.commercialAllowed && LICENCE_CAP_PROSE.test(e.licence)) {
      warnings.push(`licence "${e.licence}" carries restrictive/unknown-rights prose — commercialAllowed capped false, licence verbatim never cleared`);
      return { ...e, commercialAllowed: false,
        flags: [...e.flags, 'strict_licence_prose_cap'] };
    }
    if (e.commercialAllowed && e.flags.length > 0
      && e.flags.some((f) => f !== 'attribution_required'
        && f !== 'share_alike_obligation')) {
      warnings.push(`entry ${e.id} commercialAllowed with flags ${e.flags.join(',')} — capped false until flags clear`);
      return { ...e, commercialAllowed: false };
    }
    return e;
  });
  return pass({ entries, flagged: entries.filter((e) => e.flags.length).length },
    warnings);
}

// 4. uploadReel — owner: a garbage decision action ('publish')
// falls through to ok:true status:'rejected'; lintPassed:'yes'
// approves; zero scenes + empty hook lintPassed:true;
// missingUploadChunks(1e9) allocates unboundedly (probe OOM);
// a .png with image/svg+xml MIME and a .mp4 with video/x-evil
// pass intake; fractional 0.5-byte size passes; null/numeric
// inputs throw; NaN/Infinity caption duration fits:true;
// detectedCutCount counts NaN/Infinity/out-of-range cuts.
const UPLOAD_MIME_ALLOW = new Set([
  'video/mp4', 'video/webm', 'video/quicktime', 'video/x-matroska',
  'video/x-msvideo', 'video/x-m4v', 'video/3gpp', 'video/mpeg',
  'image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/heic',
  'image/heif', 'image/gif',
]);
export function strictValidateUploadMedia(input: unknown): StrictResult<{
  kind: string;
}> {
  if (!isRec(input)) return block(['upload media input corrupt — intake refused, never a throw']);
  if (!cleanText(input.filename, 200)
    || (input.filename as string).includes('/')
    || (input.filename as string).includes('\\')
    || (input.filename as string).includes('..')) {
    return block(['filename traversal/bidi/double-dot/corrupt — upload identity untrusted']);
  }
  if (!Number.isInteger(input.sizeBytes) || (input.sizeBytes as number) <= 0
    || (input.sizeBytes as number) > UPLOAD_REEL_MAX_BYTES) {
    return block(['sizeBytes must be a positive integer within the cap — fractional/corrupt sizes never pass intake']);
  }
  const mime = typeof input.mimeType === 'string'
    ? input.mimeType.split(';')[0].trim().toLowerCase() : '';
  if (mime && !UPLOAD_MIME_ALLOW.has(mime)) {
    return block([`mimeType ${mime} is not an allowlisted media type — family agreement (image/svg+xml for .png, video/x-*) is not agreement`]);
  }
  const v = validateUploadMedia({
    filename: input.filename, mimeType: mime,
    sizeBytes: input.sizeBytes as number,
  });
  if (!v.ok || !v.kind) return block(v.errors.length ? v.errors : ['upload media refused']);
  return pass({ kind: v.kind },
    mime ? [] : ['empty MIME — extension only, content sniffing still owed']);
}
export function strictMissingUploadChunks(
  totalChunks: unknown, received: unknown,
): StrictResult<{ missing: number[] }> {
  const maxChunks = Math.ceil(UPLOAD_REEL_MAX_BYTES / UPLOAD_CHUNK_BYTES);
  if (!Number.isInteger(totalChunks) || (totalChunks as number) < 1
    || (totalChunks as number) > maxChunks) {
    return block([`totalChunks corrupt/over the ${maxChunks}-chunk upload ceiling — completeness unmeasured, never an unbounded allocation`]);
  }
  if (!Array.isArray(received)
    || received.some((i) => !Number.isInteger(i) || i < 0
      || i >= (totalChunks as number))) {
    return block(['received chunk indices corrupt/out of range — completeness unmeasured']);
  }
  if (new Set(received).size !== received.length) {
    return block(['duplicate received chunk indices — upload state ambiguous']);
  }
  return pass({ missing: missingUploadChunks(totalChunks as number, received) });
}
export function strictPlanUploadScenes(input: unknown): StrictResult<{
  plan: ReturnType<typeof planUploadScenes>;
}> {
  if (!isRec(input) || typeof input.isImage !== 'boolean') {
    return block(['scene plan input corrupt — pacing unmeasured']);
  }
  if (input.durationSec !== undefined && input.durationSec !== null
    && (!fin(input.durationSec) || input.durationSec <= 0
      || input.durationSec > 86_400)) {
    return block(['durationSec corrupt/implausible — scene timing unmeasured, never clamped into a plan']);
  }
  for (const f of ['detectedCutsSec', 'silenceStartsSec',
    'beatTimestampsSec'] as const) {
    const arr = input[f];
    if (arr !== undefined && arr !== null
      && (!Array.isArray(arr) || arr.some((t) => !fin(t) || t < 0
        || (fin(input.durationSec) && t > (input.durationSec as number))))) {
      return block([`${f} carries NaN/Infinity/out-of-range timestamps — detected counts must never count corrupt cuts`]);
    }
  }
  if (input.avgShotLengthSec !== undefined && input.avgShotLengthSec !== null
    && (!fin(input.avgShotLengthSec) || input.avgShotLengthSec <= 0
      || input.avgShotLengthSec > 60)) {
    return block(['avgShotLengthSec corrupt/implausible — learned pacing unmeasured']);
  }
  return pass({ plan: planUploadScenes(input as never) });
}
export function strictDecideUploadReel(
  current: unknown, action: unknown,
): StrictResult<{ status: string }> {
  if (!isRec(current)) return block(['upload reel state corrupt — decision refused, never a throw']);
  const statuses = ['pending_approval', 'approved', 'rework_requested', 'rejected'];
  if (!statuses.includes(current.status as string)) {
    return block([`upload reel status ${String(current.status)} unknown — decision refused`]);
  }
  if (!['approve', 'rework', 'reject'].includes(action as string)) {
    return block([`decision action ${String(action)} unknown — garbage actions never fall through to rejected/approved`]);
  }
  if (typeof current.lintPassed !== 'boolean') {
    return block(['lintPassed is not an exact boolean — "yes" never approves']);
  }
  const d = decideUploadReel(current as never, action as never);
  if (!d.ok || !d.status) return block([d.error ?? 'decision refused']);
  return pass({ status: d.status });
}
export function strictEvaluateUploadCopy(input: unknown): StrictResult<{
  lintPassed: true;
}> {
  if (!isRec(input) || !cleanText(input.hook, 200)) {
    return block(['hook missing/corrupt/invisible — an empty hook never lints clean']);
  }
  if (!Array.isArray(input.scenes) || input.scenes.length === 0) {
    return block(['no scenes — empty copy is unmeasured, never lintPassed']);
  }
  for (const s of input.scenes) {
    if (!isRec(s) || !Number.isInteger(s.sceneNumber)
      || typeof s.onScreenCaption !== 'string'
      || typeof s.voiceoverLine !== 'string'
      || INVISIBLE.test(s.onScreenCaption) || INVISIBLE.test(s.voiceoverLine)
      || !fin(s.durationSec) || s.durationSec <= 0 || s.durationSec > 60) {
      return block(['a scene is corrupt (number/caption/voice/duration) — lint unmeasured']);
    }
  }
  if (!isRec(input.postCaption)
    || typeof input.postCaption.lintPassed !== 'boolean'
    || !Array.isArray(input.postCaption.lintIssues)) {
    return block(['postCaption lint state corrupt — never assumed passing']);
  }
  const r = evaluateUploadCopy(input as never);
  if (!r.lintPassed) return block(r.blockingIssues);
  return pass({ lintPassed: true });
}

// 5. sourcingDeadline — owner: budgetMs NaN/Infinity/1e15 creates
// a budget that is never exhausted with capTimeoutMs NaN;
// minAttemptMs NaN/negative disables exhaustion past the deadline;
// capTimeoutMs(undefined, Infinity) passes Infinity through;
// hostClassForUrl suffix-matches without a dot boundary
// (evilgooglevideo.com = youtube-download), provider substring
// matches ('notyoutube' = youtube, 'PixabayEvil' = pixabay),
// co.uk collapses every UK host to one breaker class and
// 127.0.0.1 becomes '0.1'; raceWithBudget ignores a scaled-down
// minAttemptMs and refuses a live 500ms budget.
export function strictCreateSourcingBudget(input: unknown): StrictResult<{
  budget: SourcingBudget;
}> {
  const p = input === undefined ? {} : input;
  if (!isRec(p)) return block(['sourcing budget params corrupt — deadline unmeasured']);
  const budgetMs = p.budgetMs === undefined
    ? SOURCING_TOTAL_BUDGET_MS : p.budgetMs;
  if (!fin(budgetMs) || budgetMs < SOURCING_MIN_ATTEMPT_MS
    || budgetMs > SOURCING_TOTAL_BUDGET_MS) {
    return block(['budgetMs must be finite within the sourcing ceiling — NaN/Infinity budgets are never exhausted and never granted']);
  }
  const minAttemptMs = p.minAttemptMs === undefined
    ? SOURCING_MIN_ATTEMPT_MS : p.minAttemptMs;
  if (!fin(minAttemptMs) || minAttemptMs < 1
    || minAttemptMs > SOURCING_MIN_ATTEMPT_MS) {
    return block(['minAttemptMs must be finite 1-1000 — NaN/negative minimums never disable exhaustion']);
  }
  if (p.label !== undefined && !cleanText(p.label, 80)) {
    return block(['budget label corrupt/invisible']);
  }
  if (p.now !== undefined && typeof p.now !== 'function') {
    return block(['budget clock is not a function — deadline unmeasured']);
  }
  const budget = createSourcingBudget({
    budgetMs, minAttemptMs,
    ...(typeof p.label === 'string' ? { label: p.label } : {}),
    ...(typeof p.now === 'function' ? { now: p.now as () => number } : {}),
  });
  if (!fin(budget.deadlineAtMs) || !fin(budget.remainingMs())) {
    return block(['created budget has a corrupt deadline — sourcing refused']);
  }
  return pass({ budget });
}
export function strictCapTimeoutMs(
  budget: unknown, existingCapMs: unknown,
): StrictResult<{ timeoutMs: number }> {
  if (!fin(existingCapMs) || existingCapMs <= 0 || existingCapMs > 600_000) {
    return block(['existing timeout cap corrupt/Infinity — a call is never started uncapped']);
  }
  if (budget !== undefined && budget !== null) {
    if (!isRec(budget) || typeof budget.capTimeoutMs !== 'function'
      || typeof budget.remainingMs !== 'function'
      || !fin((budget as unknown as SourcingBudget).remainingMs())) {
      return block(['sourcing budget corrupt — remaining time unmeasured, call refused']);
    }
  }
  const timeoutMs = capTimeoutMs(
    (budget ?? undefined) as SourcingBudget | undefined, existingCapMs);
  if (!fin(timeoutMs) || timeoutMs < 0) {
    return block(['capped timeout is corrupt — call refused']);
  }
  if (timeoutMs < SOURCING_MIN_ATTEMPT_MS) {
    return block(['under 1s of sourcing budget left — call not started, fall through disclosed']);
  }
  return pass({ timeoutMs });
}
const MULTI_LABEL_SUFFIXES = new Set(['co.uk', 'org.uk', 'com.au', 'co.in',
  'com.br', 'co.jp', 'com.sg', 'co.nz', 'com.mx', 'co.za']);
export function strictHostClassForUrl(
  rawUrl: unknown, provider?: unknown,
): StrictResult<{ hostClass: string }> {
  if (provider !== undefined && provider !== null
    && !cleanText(provider, 60)) {
    return block(['provider name corrupt/invisible — host class unmeasured']);
  }
  const p = typeof provider === 'string' ? provider.trim().toLowerCase() : '';
  const knownProviders: Record<string, string> = {
    pixabay: 'pixabay (cdn.pixabay.com)',
    pexels: 'pexels (videos.pexels.com)',
  };
  if (p && knownProviders[p]) return pass({ hostClass: knownProviders[p] });
  if (!cleanText(rawUrl, 2000)) {
    return block(['media URL corrupt — host class unmeasured, breaker never guessed from a provider substring']);
  }
  let host: string;
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') {
      return block(['media URL scheme is not http(s) — host class unmeasured']);
    }
    host = u.hostname.toLowerCase();
  } catch {
    return block(['media URL unparseable — host class unmeasured']);
  }
  const labels = host.split('.').filter(Boolean);
  const isIp = labels.length === 4 && labels.every((l) => /^\d+$/.test(l));
  if (isIp) return pass({ hostClass: host });
  if (labels.length < 2) return block(['media host has no registrable domain — host class unmeasured']);
  const dotSuffix = (domain: string) =>
    host === domain || host.endsWith(`.${domain}`);
  if (dotSuffix('googlevideo.com') || dotSuffix('youtube.com')
    || host === 'youtu.be') {
    return pass({ hostClass: hostClassForUrl(rawUrl) });
  }
  if (dotSuffix('pixabay.com')) return pass({ hostClass: knownProviders.pixabay });
  if (dotSuffix('pexels.com')) return pass({ hostClass: knownProviders.pexels });
  const last2 = labels.slice(-2).join('.');
  const hostClass = MULTI_LABEL_SUFFIXES.has(last2) && labels.length > 2
    ? labels.slice(-3).join('.') : last2;
  return pass({ hostClass });
}
export function strictIsDownloadTimeoutError(err: unknown): StrictResult<{
  isTimeout: boolean;
}> {
  if (!(err instanceof Error)) {
    return pass({ isTimeout: false },
      ['non-Error failure — a forged {name:"TimeoutError"} object never trips the breaker']);
  }
  return pass({ isTimeout: isDownloadTimeoutError(err) });
}

// 6. setupChecks — owner: placeholder env values ('false',
// 'TODO', 'changeme', whitespace) read Working/Waiting for the
// second provider, Instagram, YouTube, Pixabay and ElevenLabs
// (only Pexels trims); presence is presented as Working for the
// second LLM with no verification. Guard re-reads an env map
// (never values out) and caps any owner check list against it.
const SETUP_ENV_BY_ID: Record<string, string> = {
  'second-llm-provider': 'OPENAI_API_KEY',
  'instagram-api': 'INSTAGRAM_ACCESS_TOKEN',
  'youtube-api': 'YOUTUBE_CLIENT_ID',
  'pexels-api': 'PEXELS_API_KEY',
  'pixabay-api': 'PIXABAY_API_KEY',
  'elevenlabs-api': 'ELEVENLABS_API_KEY',
};
export function strictSetupIntegrationChecks(
  checks: unknown, env: unknown,
): StrictResult<{ checks: Array<Record<string, unknown>> }> {
  if (!Array.isArray(checks) || checks.length === 0) {
    return block(['setup checks empty/corrupt — integration state unmeasured, never Working']);
  }
  if (!isRec(env)) return block(['setup env corrupt — configured state unmeasured']);
  const warnings: string[] = [];
  const capped = checks.map((c) => {
    if (!isRec(c) || !cleanText(c.id, 60) || !cleanText(c.status, 60)) {
      warnings.push('a setup check row is corrupt — capped to Not connected yet');
      return { ...(isRec(c) ? c : {}), status: 'Not connected yet' };
    }
    const envName = SETUP_ENV_BY_ID[c.id];
    if (!envName) return { ...c };
    if (!envUsable(env[envName])) {
      if (c.status === 'Working' || c.status === 'Waiting') {
        warnings.push(`${c.id}: ${envName} is missing/placeholder/whitespace — capped below ${c.status}, presence of "false"/"TODO" is not a key`);
      }
      return { ...c, status: 'Not connected yet',
        detail: `${envName} is not set to a usable value (placeholder/blank values never count).` };
    }
    if (c.status === 'Working') {
      warnings.push(`${c.id}: key presence is not verification — capped to Waiting until a live test passes`);
      return { ...c, status: 'Waiting' };
    }
    return { ...c };
  });
  return pass({ checks: capped }, warnings);
}

// 7. providerCapabilities — owner: the table and returned rows
// are mutable references (pushing a forged free+vision row, or
// flipping a returned row's free flag, rewrites routing);
// capableProviders(null) throws and a string need returns every
// provider including the paid seat; the unconfirmed
// cloudflare-workers-ai seat is listed free with no machine-
// readable unconfirmed flag (note prose only).
const KNOWN_PROVIDER_IDS = new Set(['groq', 'cloudflare-workers-ai',
  'gemini-flash-lite', 'openrouter-free', 'meta-model-api']);
const UNCONFIRMED_PROVIDER_IDS = new Set(['cloudflare-workers-ai']);
export function strictCapableProviders(need: unknown): StrictResult<{
  providers: Array<Readonly<Record<string, unknown>>>;
}> {
  if (!isRec(need)) {
    return block(['provider need corrupt — routing unmeasured, never every provider including paid seats']);
  }
  for (const k of Object.keys(need)) {
    if (k !== 'vision' && k !== 'freeOnly') {
      return block([`unknown provider need "${k}" — routing refused`]);
    }
    if (typeof need[k] !== 'boolean') {
      return block([`provider need ${k} must be an exact boolean`]);
    }
  }
  for (const row of PROVIDER_CAPABILITIES) {
    if (!KNOWN_PROVIDER_IDS.has(row.id)
      || typeof row.free !== 'boolean' || typeof row.vision !== 'boolean'
      || typeof row.longContext !== 'boolean'
      || !['free-tier-may-train', 'paid-no-train', 'local']
        .includes(row.privacyTier)) {
      return block([`provider capability table row "${String(row.id)}" is unknown/corrupt — table mutation never rewrites routing`]);
    }
  }
  const rows = capableProviders({
    vision: need.vision === true, freeOnly: need.freeOnly === true,
  }).map((r) => Object.freeze({ ...r,
    confirmed: !UNCONFIRMED_PROVIDER_IDS.has(r.id) }));
  if (rows.length === 0) {
    return block(['no provider meets this need — routing withheld, never a paid/unconfirmed fallback']);
  }
  const warnings = rows.some((r) => !r.confirmed)
    ? ['an unconfirmed seat is in this list — its token/account is not verified; do not route buyer data to it until confirmed']
    : [];
  if (need.freeOnly !== true && rows.some((r) => r.free === false)) {
    warnings.push('a paid seat is in this list — opt-in only, never selected by default');
  }
  return pass({ providers: rows }, warnings);
}

export const BATCH41_OWNER_FIXES: string[] = [
  '1. guidedTake: run.id/workspace.id must be validated as safe path segments before any write (today ../escape-run writes uploaded bytes outside voice-takes/, deeper traversal escapes the creator dir, before alignment or content checks, and garbage bytes are kept on failure); posted-voice lock must not be exact-string only ("Posted_Manually"/padded variants bypass it); mime and filename extension must agree and bytes must magic-sniff as the claimed audio type (video/mp4 + take.wav and audio/wav + take.exe currently proceed and store as .wav); runScriptLines null-scene safe.',
  '2. makeReelJobs: concurrency cap and watchdog must reject NaN/Infinity/fractional/zero values (NaN/Infinity cap currently allows unlimited concurrent starts and quota double-spend; maxJobMs 0/NaN/Infinity silently disables the watchdog); persisted job records must validate on load (id "../../evil", status "approved_published", future timestamps, progress 999, string providerAttempts and garbage kind currently load, and serialize throws on a progress-less record); idempotency keys must not truncate into collisions and must bind kind/request (a rework reusing a generation key currently returns the old job); progress cost fields finite/non-negative (NaN progress, costUsd -5 and costCapUsd Infinity currently serialise within_cap); null result body never finishes done.',
  '3. assetRegistry: restrictive/unknown-rights prose must cap commercialAllowed ("CC0, do not sell this" currently commercialAllowed:true unflagged; "CC0 with model release unknown" is commercialAllowed:true and licence_unknown at once; resale-prohibited flagged yet still allowed); bidi/invisible id/title/credit refused (a CC BY entry is currently commercial on a bidi credit); sourceUrl https-only without embedded credentials (credential URLs currently kept verbatim); non-string licence/id degrade instead of throwing in identityHash; case-variant duplicate ids are one ambiguous identity; empty/non-array registry is unmeasured, never flagged:0.',
  '4. uploadReel: decision action/status/lintPassed exact-validated (a garbage "publish" action currently falls through to ok:true rejected, and lintPassed:"yes" approves); empty scenes/hook never lintPassed:true; missingUploadChunks total bounded by the upload ceiling (1e9 currently allocates unboundedly — probe OOM-killed); MIME allowlisted exactly, not by family (image/svg+xml for .png and video/x-evil for .mp4 currently pass); sizeBytes positive integer (0.5 bytes passes); null/numeric inputs degrade instead of throwing; caption-fit duration finite; detectedCutCount counts only finite in-range cuts.',
  '5. sourcingDeadline: budgetMs/minAttemptMs finite and bounded (NaN/Infinity/1e15 budgets are never exhausted and capTimeoutMs returns NaN; NaN/negative minAttemptMs disables exhaustion past the deadline; capTimeoutMs(undefined, Infinity) passes Infinity through); hostClassForUrl dot-boundary suffixes and exact provider tokens (evilgooglevideo.com currently classifies youtube-download, "notyoutube"/"PixabayEvil" substring-match providers, co.uk collapses all UK hosts into one breaker class, 127.0.0.1 becomes "0.1"); raceWithBudget must honour a scaled-down minAttemptMs instead of refusing a live 500ms budget; timeout classification requires a real Error, not a forged {name:"TimeoutError"} object.',
  '6. setupChecks: placeholder/whitespace env values ("false"/"TODO"/"changeme"/"   ") must never read Working/Waiting (today only Pexels trims; second provider, Instagram, YouTube, Pixabay and ElevenLabs all count placeholders as configured); key presence alone is Waiting, never Working, until a live test verifies it.',
  '7. providerCapabilities: freeze the capability table and return copies (pushing a forged free+vision row or flipping a returned row currently rewrites routing); need exact-validated (null throws, a string need returns every provider including the paid seat); unconfirmed seats (cloudflare-workers-ai) carry a machine-readable confirmed:false instead of note prose only.',
];

// New dry quality options (advisory only, licence honest).
export interface Batch41QualitySpec {
  id: string; driver: string; dryPlan: string[];
  liveQuotaLanes: QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string, dryPlan: string[],
  liveQuotaLanes: QuotaLane[], licenceNote: string): Batch41QualitySpec => ({
  id, driver, dryPlan, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH41_HUNT_QUALITY_SPECS: Batch41QualitySpec[] = [
  spec('ledger-page-turn-proof', 'originality/saveability',
    ['creator turns one supplied ledger/notebook page, finger lands on the supplied line verbatim', 'no customer names/account figures on camera — declared, figures from buyerDetail only'],
    ['critique'], 'creator-owned ledger/page; any stock licence verbatim, never cleared'),
  spec('queue-token-number-call', 'hook/creator material',
    ['creator holds the supplied queue/token card, hook asks the supplied question, card flips to the supplied number', '<=2 takes, <=10s, number from buyerDetail only'],
    ['critique'], 'creator-owned card; any stock licence verbatim, never cleared'),
  spec('repair-bench-before-after-hands', 'sound-off/originality',
    ['hands-only before state of the supplied item, one supplied repair step, after state held to camera', 'no face/documents declared; result caption supplied verbatim'],
    ['critique'], 'creator-owned item/bench footage; any stock licence verbatim, never cleared'),
  spec('menu-board-point-and-read', 'creator material/hook',
    ['creator points at one supplied menu/board line and reads the supplied caption aloud', 'board figure from buyerDetail only, other board text declared non-sensitive'],
    ['stt', 'critique'], 'creator-owned board; any stock licence verbatim, never cleared'),
];
const figures = (s: string) =>
  [...s.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x966))
    .replace(/[୦-୯]/g, (d) => String(d.charCodeAt(0) - 0xb66))
    .matchAll(/\d[\d,]*(?:\.\d+)?/g)].map((m) => m[0].replace(/,/g, ''));
const NUMBER_WORDS = /\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|hundred|thousand|lakh|crore|million|percent|half|double)\b/gi;
function stakeGate(input: Record<string, unknown>): StrictResult<string> {
  if (input.hook !== undefined && input.buyerDetail === undefined) {
    return block(['stake must be creator-supplied buyerDetail — generated hook never substituted']);
  }
  if (!cleanText(input.buyerDetail, 500)) return block(['buyerDetail missing/corrupt/invisible — nothing invented']);
  if (/\[.*\]|placeholder|lorem|todo/i.test(input.buyerDetail)) return block(['buyerDetail is a placeholder — withheld']);
  return pass(input.buyerDetail.trim());
}
function planQuality(
  idx: number, input: unknown, fields: string[],
  build: (v: Record<string, string>, stake: string) => string[],
): StrictResult<{ spec: Batch41QualitySpec; steps: string[] }> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input);
  if (stake.verdict === 'block' || !stake.value) return block(stake.reasons);
  const v: Record<string, string> = {};
  for (const f of fields) {
    if (!cleanText(input[f], 300)) return block([`${f} missing/corrupt/invisible — supplied material only, nothing invented`]);
    v[f] = (input[f] as string).trim();
  }
  const allowed = figures(stake.value);
  const stakeWords = new Set((stake.value.match(NUMBER_WORDS) ?? []).map((w) => w.toLowerCase()));
  const reasons = fields.flatMap((f) => {
    const bad = figures(v[f]).filter((x) => !allowed.includes(x));
    const spelled = (v[f].match(NUMBER_WORDS) ?? [])
      .map((w) => w.toLowerCase()).filter((w) => !stakeWords.has(w));
    return [
      ...(bad.length ? [`${f} figure(s) ${bad.join(', ')} not in buyerDetail — invented figure withheld`] : []),
      ...(spelled.length ? [`${f} spelled figure(s) ${[...new Set(spelled)].join(', ')} absent from buyerDetail — invented claim withheld`] : []),
    ];
  });
  if (reasons.length) return block(reasons);
  return pass({ spec: BATCH41_HUNT_QUALITY_SPECS[idx], steps: build(v, stake.value) });
}
export const planLedgerPageTurnProof = (input: unknown) =>
  planQuality(0, input, ['ledgerLine'], (v, s) => [
    `Page turns, finger lands on supplied line verbatim: ${v.ledgerLine}`,
    `Stake verbatim: ${s}; no customer names/account figures on camera, as declared by creator.`,
  ]);
export const planQueueTokenNumberCall = (input: unknown) =>
  planQuality(1, input, ['question', 'tokenCard'], (v, s) => [
    `Token card held to camera (<=2 takes, <=10s); hook question verbatim: ${v.question}`,
    `Card flips, supplied token verbatim: ${v.tokenCard}`,
    `Stake verbatim: ${s}`,
  ]);
export const planRepairBenchBeforeAfterHands = (input: unknown) =>
  planQuality(2, input, ['repairStep', 'resultCaption'], (v, s) => [
    `Hands-only before state, then supplied repair step: ${v.repairStep}`,
    `After state held to camera; caption verbatim: ${v.resultCaption}`,
    `Stake verbatim: ${s}; no face/documents as declared by creator.`,
  ]);
export const planMenuBoardPointAndRead = (input: unknown) =>
  planQuality(3, input, ['boardLine', 'captionText'], (v, s) => [
    `Creator points at supplied board line verbatim: ${v.boardLine}`,
    `Reads supplied caption aloud: ${v.captionText}`,
    `Stake verbatim: ${s}; other board text declared non-sensitive by creator.`,
  ]);
