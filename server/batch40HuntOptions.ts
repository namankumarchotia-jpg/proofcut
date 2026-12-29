// Batch 40 — problem hunt guards + new dry quality options.
// Hunted fresh (not in batches 35-39): agencyClients,
// assetVerification, uploadChecksum, uploadDigestRecord,
// runAssetReferences, proofStats, groundingPolicy. Probes were
// in-memory/temp only; no real ledger/store/data touched. Guards
// only: owners are NOT edited here; BATCH40_OWNER_FIXES ranks the
// source fixes. Dry, fail-closed, providerCalls 0, publishes
// false, licence verbatim never cleared, approval gate untouched.
import {
  agencyClipExportGate, auditLogToCsv, authorizationSnapshot,
  checkAuthorization, isRealIsoDate, isValidIsoDateTime,
  nextImportStatus, oauthConfigStatus,
} from '../src/lib/agencyClients';
import {
  formatVerificationLine, summarizeVerification,
} from '../src/lib/assetVerification';
import { isValidSha256Hex, manifestComplete } from '../src/lib/uploadChecksum';
import {
  buildUploadDigestRecord, digestDisclosure,
  sanitizeUploadDigestRecord, UPLOAD_DIGEST_RECORD_VERSION,
} from '../src/lib/uploadDigestRecord';
import {
  referencedAssetIdsForRun, selectUsedMaterialsForRun,
} from '../src/lib/runAssetReferences';
import { computeProofSummary, interpretPostOutcome } from '../src/lib/proofStats';
import {
  buildGroundingRunRecord, buildGroundingTopicKey,
  describeGroundingProbe, GROUNDING_PROBE_TTL_MS,
  scanUnverifiedClaims,
} from '../src/lib/groundingPolicy';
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

// 1. agencyClients — owner: future attestedAt (2999) + expiry 9999
// reads authorization active; oauth placeholder "false" counts
// configured and null/numeric env throws; garbage import event
// mints import_pending/draft_built; export gate throws on null
// clip; audit CSV shipped invisible-prefix/pipe formulas + NaN
// costs at probe time (sibling batch40 fix landed mid-run;
// strict guard still blocks corrupt costs); revoked snapshot
// carries no revoked
// flag (bidi authoriser, non-string campaign pass through);
// IG handles ".."/"a..b"/".abc" mint identity.
export function strictCheckAuthorization(
  client: unknown, platform: unknown, nowMs: unknown,
): StrictResult<{ state: string; ok: true; expiresAt: string }> {
  if (!clockOk(nowMs)) return block(['clock corrupt — authorization freshness unmeasured']);
  if (!isRec(client) || !isRec(client.authorization)) {
    return block(['client/authorization corrupt — clipping blocked']);
  }
  const auth = client.authorization;
  if (auth.attestedAt !== undefined && auth.attestedAt !== null && auth.attestedAt !== '') {
    if (!isValidIsoDateTime(auth.attestedAt)
      || Date.parse(auth.attestedAt as string) > nowMs + 5 * 60_000) {
      return block(['authorization attestedAt is future/corrupt — a permission attested tomorrow authorises nothing today']);
    }
  } else {
    return block(['authorization attestedAt missing — attestation time is evidence, never assumed']);
  }
  if (isRealIsoDate(auth.expiresAt)
    && Date.parse(`${auth.expiresAt}T00:00:00Z`) > nowMs + 5 * 365.25 * 86_400_000) {
    return block([`authorization expiry ${auth.expiresAt} is over 5 years out — implausible permission horizon, re-attest with a real expiry`]);
  }
  if (typeof client.instagramHandle === 'string' && client.instagramHandle
    && (/^\.|\.$|\.\./.test(client.instagramHandle))) {
    return block(['instagramHandle has leading/trailing/consecutive dots — not a real handle, identity unproven']);
  }
  const v = checkAuthorization(client as never, platform as never, new Date(nowMs));
  if (!v.ok) return block([v.error ?? `authorization ${v.state} — clipping blocked`]);
  return pass({ state: v.state, ok: true, expiresAt: v.expiresAt! });
}
export function strictOauthConfigStatus(env: unknown): StrictResult<{
  platforms: ReturnType<typeof oauthConfigStatus>;
}> {
  if (!isRec(env)) return block(['oauth env is not an object — configured state unmeasured, never assumed']);
  const clean: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(env)) {
    if (v !== undefined && typeof v !== 'string') {
      return block([`oauth env ${k} is not a string — configured state unmeasured`]);
    }
    clean[k] = typeof v === 'string'
      && !/^(false|true|todo|changeme|placeholder|xxx+|none|null|undefined)$/i.test(v.trim())
      ? v : undefined;
  }
  const platforms = oauthConfigStatus(clean);
  return pass({ platforms },
    platforms.some((p) => !p.configured)
      ? ['at least one platform is not connected — placeholder values never count as configured']
      : []);
}
export function strictNextImportStatus(
  current: unknown, event: unknown,
): StrictResult<{ status: string }> {
  const statuses = ['metadata_only', 'import_pending', 'file_supplied', 'draft_built'];
  const events = ['file_supplied', 'draft_built', 'oauth_connected'];
  if (!statuses.includes(current as string)) {
    return block([`import status ${String(current)} unknown — corrupt state mints no footage status`]);
  }
  if (!events.includes(event as string)) {
    return block([`import event ${String(event)} unknown — garbage events mint no import_pending`]);
  }
  if (event === 'draft_built' && current !== 'file_supplied' && current !== 'draft_built') {
    return block(['draft_built without a supplied file — metadata is not footage']);
  }
  return pass({ status: nextImportStatus(current as never, event as never) });
}
export function strictAgencyClipExportGate(
  clip: unknown, client: unknown, nowMs: unknown,
): StrictResult<{ ok: true }> {
  if (!isRec(clip)) return block(['clip record corrupt — export blocked, never a throw']);
  if (!clockOk(nowMs)) return block(['clock corrupt — export authorization freshness unmeasured']);
  const auth = strictCheckAuthorization(client, clip.platform, nowMs);
  if (auth.verdict === 'block') return block(auth.reasons);
  const gate = agencyClipExportGate(clip as never, client as never, new Date(nowMs));
  if (!gate.ok) return block([gate.error ?? 'export gate blocked']);
  return pass({ ok: true });
}
export function strictAgencyAuditCsv(events: unknown): StrictResult<{ csv: string }> {
  if (!Array.isArray(events)) return block(['audit events are not an array — export unmeasured, never a throw']);
  const cleaned: Record<string, unknown>[] = [];
  for (const e of events) {
    if (!isRec(e) || !isValidIsoDateTime(e.timestamp)) {
      return block(['an audit event is corrupt/timestamp-invalid — CSV withheld rather than mis-ordered']);
    }
    for (const f of ['costUsd', 'costInr'] as const) {
      if (e[f] !== undefined && e[f] !== null && !fin(e[f])) {
        return block([`audit ${f} is NaN/Infinity — corrupt costs are never exported as figures`]);
      }
    }
    const row: Record<string, unknown> = { ...e };
    for (const f of ['stage', 'action', 'why', 'evidence', 'model'] as const) {
      if (typeof row[f] === 'string') {
        row[f] = (row[f] as string).replace(new RegExp(INVISIBLE.source, 'gu'), '');
        if (/^[\t\r ]*[=+\-@|]/.test(row[f] as string)) row[f] = `'${row[f]}`;
      } else if (row[f] !== undefined && row[f] !== null) {
        return block([`audit ${f} is not text — CSV withheld`]);
      }
    }
    cleaned.push(row);
  }
  return pass({ csv: auditLogToCsv(cleaned as never) });
}
export function strictAuthorizationSnapshot(
  client: unknown, nowMs: unknown,
): StrictResult<{ snapshot: ReturnType<typeof authorizationSnapshot> }> {
  const auth = strictCheckAuthorization(client, 'upload', nowMs);
  if (auth.verdict === 'block') return block(auth.reasons);
  const c = client as Record<string, unknown>;
  if (c.campaignName !== undefined && c.campaignName !== null
    && !cleanText(c.campaignName, 200)) {
    return block(['campaignName corrupt/invisible — snapshot withheld']);
  }
  const snapshot = authorizationSnapshot(client as never);
  if (!cleanText(snapshot.authorisedBy, 200) || snapshot.authorisedBy === 'not recorded'
    || snapshot.platforms.length === 0 || snapshot.expiresAt === 'not recorded') {
    return block(['authorization snapshot is incomplete — incomplete evidence is never snapshotted as permission']);
  }
  return pass({ snapshot });
}

// 2. assetVerification — owner: summarizeVerification([]) is
// allOk:true (empty = verified); a record with ok:true, bytes 0,
// reason 'missing', kind mismatch, traversal path, junk sha,
// empty licence and garbage checkedAt summarises allOk and
// formats "verified (0 bytes)"; null records throw.
export function strictSceneVisualRecord(
  record: unknown, nowMs: unknown,
): StrictResult<{ line: string }> {
  if (!clockOk(nowMs)) return block(['clock corrupt — verification freshness unmeasured']);
  if (!isRec(record) || !isRec(record.verification)) {
    return block(['scene visual record corrupt — verification unmeasured, never verified']);
  }
  const v = record.verification;
  if (!Number.isInteger(record.sceneIndex) || (record.sceneIndex as number) < 0
    || (record.sceneIndex as number) > 10_000) {
    return block(['sceneIndex corrupt — record cannot be tied to a scene']);
  }
  if (record.mediaType !== 'video' && record.mediaType !== 'image') {
    return block(['mediaType unknown — verification kind unproven']);
  }
  if (!cleanText(record.assetId, 200) || !cleanText(record.licence, 500)) {
    return block(['assetId/licence missing or invisible — an unlicensed unnamed asset is never verified']);
  }
  if (!cleanText(record.cachePath, 500)
    || /(^|\/)\.\.(\/|$)/.test(record.cachePath as string)
    || (record.cachePath as string).startsWith('/')) {
    return block(['cachePath is traversal/absolute/invisible — recorded path untrusted']);
  }
  if (record.sha256 !== undefined && record.sha256 !== null
    && !isValidSha256Hex(record.sha256)) {
    return block(['sha256 is not a SHA-256 — integrity evidence corrupt']);
  }
  if (!fin(record.bytes) || !Number.isInteger(record.bytes) || record.bytes <= 0) {
    return block(['record bytes missing/zero/corrupt — a verified file has bytes']);
  }
  if (v.ok !== true || v.reason !== 'ok' || v.kind !== record.mediaType
    || v.bytes !== record.bytes || v.decodeChecked !== true) {
    return block(['verification is contradictory (ok/reason/kind/bytes/decodeChecked disagree) — never verified']);
  }
  if (!isValidIsoDateTime(v.checkedAt)
    || Date.parse(v.checkedAt as string) > nowMs + 5 * 60_000) {
    return block(['verification checkedAt future/corrupt — freshness unproven']);
  }
  if (record.durationSec !== undefined && record.durationSec !== null
    && (!fin(record.durationSec) || record.durationSec <= 0 || record.durationSec > 86_400)) {
    return block(['durationSec corrupt/implausible']);
  }
  return pass({ line: formatVerificationLine(record as never) });
}
export function strictSummarizeVerification(
  records: unknown, nowMs: unknown, expectedScenes?: unknown,
): StrictResult<{ allOk: true; lines: string[] }> {
  if (!Array.isArray(records) || records.length === 0) {
    return block(['no scene visual records — empty is unmeasured, never allOk']);
  }
  if (expectedScenes !== undefined
    && (!Number.isInteger(expectedScenes) || expectedScenes !== records.length)) {
    return block([`expected ${String(expectedScenes)} scene records, got ${records.length} — missing scenes are unverified`]);
  }
  const seen = new Set<number>();
  for (const r of records) {
    const s = strictSceneVisualRecord(r, nowMs);
    if (s.verdict === 'block') return block(s.reasons);
    const idx = (r as Record<string, unknown>).sceneIndex as number;
    if (seen.has(idx)) return block([`duplicate sceneIndex ${idx} — ambiguous verification record`]);
    seen.add(idx);
  }
  const summary = summarizeVerification(records as never);
  if (!summary.allOk) return block(['owner summary reports failed scenes — never verified']);
  return pass({ allOk: true, lines: summary.lines });
}

// 3. uploadChecksum — owner: verifyChecksumHex/normalize throw on
// non-string digests; fractional size/chunkSize mint a manifest;
// fractional chunkSize reads complete; duplicate chunk digests
// read complete undisclosed (may be legit repeats — warn).
export function strictVerifyChecksumHex(
  actual: unknown, expected: unknown,
): StrictResult<{ match: true }> {
  if (!isValidSha256Hex(actual) || !isValidSha256Hex(expected)) {
    return block(['digest missing/malformed/non-string — checksum unmeasured, never a match or a throw']);
  }
  const a = (actual as string).trim().toLowerCase();
  const b = (expected as string).trim().toLowerCase();
  if (a !== b) return block(['checksum mismatch — bytes are not the claimed bytes']);
  return pass({ match: true });
}
export function strictChecksumManifest(
  manifest: unknown, sizeBytes?: unknown,
): StrictResult<{ complete: true }> {
  if (!isRec(manifest)) return block(['checksum manifest corrupt — completeness unmeasured']);
  if (!Number.isInteger(manifest.chunkSize) || (manifest.chunkSize as number) <= 0
    || (manifest.chunkSize as number) > 64 * 1024 * 1024) {
    return block(['chunkSize fractional/corrupt/implausible — manifest shape untrusted']);
  }
  if (!Number.isInteger(manifest.totalChunks) || (manifest.totalChunks as number) < 1
    || (manifest.totalChunks as number) > 1_000_000) {
    return block(['totalChunks corrupt — completeness unmeasured']);
  }
  if (!Array.isArray(manifest.chunkSha256)
    || manifest.chunkSha256.length !== manifest.totalChunks) {
    return block(['chunk digest array length disagrees with totalChunks — extra/missing digests are corrupt']);
  }
  if (sizeBytes !== undefined) {
    if (!Number.isInteger(sizeBytes) || (sizeBytes as number) <= 0
      || Math.ceil((sizeBytes as number) / (manifest.chunkSize as number)) !== manifest.totalChunks) {
      return block(['sizeBytes/chunkSize/totalChunks disagree — manifest does not describe this file']);
    }
  }
  // Batch 65 wiring: manifestComplete requires size binding and
  // incorporates duplicate warnings; pass size through so a
  // clean size-bound manifest still passes (duplicates block).
  if (!manifestComplete(manifest as never, sizeBytes as number | undefined)) {
    return block(['manifest incomplete (missing/malformed chunk or whole-file digest, duplicate digests, or no size binding) — never complete']);
  }
  const digests = manifest.chunkSha256 as string[];
  const warnings: string[] = [];
  if (new Set(digests.map((d) => d.toLowerCase())).size !== digests.length) {
    warnings.push('duplicate chunk digests — legitimate only for genuinely repeated chunks; verify parts are not spliced copies');
  }
  if (typeof manifest.wholeFileSha256 === 'string'
    && digests.some((d) => d.toLowerCase() === (manifest.wholeFileSha256 as string).toLowerCase())
    && digests.length > 1) {
    warnings.push('whole-file digest equals a chunk digest in a multi-chunk file — implausible, verify assembly');
  }
  return pass({ complete: true }, warnings);
}

// 4. uploadDigestRecord — WORST: sanitize with totalChunks
// 2,000,000 forces chunkSha256=[] and every() vacuously true, so
// digestVerified:true with ZERO chunk digests and a disclosure
// claiming all 0 were client-supplied/re-verified. Also: size/
// chunk inconsistency verifies, expected-whole absent still
// "whole-file matches" (server hash vs itself), truthy-string
// chunksReverified "false" verifies, non-string filename throws,
// future recordedAt kept, traversal filename kept.
export function strictUploadDigestRecord(
  raw: unknown, nowMs: unknown,
): StrictResult<{ record: ReturnType<typeof sanitizeUploadDigestRecord> }> {
  if (!clockOk(nowMs)) return block(['clock corrupt — digest record freshness unmeasured']);
  if (!isRec(raw) || raw.version !== UPLOAD_DIGEST_RECORD_VERSION) {
    return block(['digest record corrupt/wrong version — verification unmeasured']);
  }
  if (!Number.isInteger(raw.totalChunks) || (raw.totalChunks as number) < 1
    || (raw.totalChunks as number) > 1_000_000) {
    return block(['totalChunks corrupt/over ceiling — an empty digest array must never verify vacuously']);
  }
  if (!Array.isArray(raw.chunkSha256) || raw.chunkSha256.length !== raw.totalChunks
    || !raw.chunkSha256.every((d) => isValidSha256Hex(d))) {
    return block(['chunk digests missing/malformed/count-mismatched — not digest-verified']);
  }
  if (!Number.isInteger(raw.sizeBytes) || (raw.sizeBytes as number) <= 0
    || !Number.isInteger(raw.chunkSize) || (raw.chunkSize as number) <= 0
    || Math.ceil((raw.sizeBytes as number) / (raw.chunkSize as number)) !== raw.totalChunks) {
    return block(['sizeBytes/chunkSize/totalChunks disagree — record does not describe this upload']);
  }
  if (!cleanText(raw.filename, 160)
    || /(^|\/|\\)\.\.($|\/|\\)/.test(raw.filename as string)
    || (raw.filename as string).includes('/') || (raw.filename as string).includes('\\')) {
    return block(['filename traversal/invisible/corrupt — record identity untrusted']);
  }
  if (!isValidIsoDateTime(raw.recordedAt)
    || Date.parse(raw.recordedAt as string) > nowMs + 5 * 60_000) {
    return block(['recordedAt future/corrupt — digest evidence freshness unproven']);
  }
  if (raw.digestVerified === true) {
    if (!isValidSha256Hex(raw.expectedWholeFileSha256)
      || !isValidSha256Hex(raw.assembledWholeFileSha256)
      || (raw.expectedWholeFileSha256 as string).toLowerCase()
        !== (raw.assembledWholeFileSha256 as string).toLowerCase()) {
      return block(['digestVerified claimed without a client-supplied whole-file digest matching assembly — a server hash matching itself proves nothing about what the client sent']);
    }
  }
  const record = sanitizeUploadDigestRecord(raw);
  if (!record) return block(['owner sanitize rejected the digest record — unmeasured']);
  // Batch94: owner sanitize no longer mints verified from a
  // stored claim (byte evidence required out-of-band), so a
  // stored-true record downgrading to unverified is the honest
  // outcome, not corruption — warn, never pass as verified.
  // The reverse (verified minted without a claim) still blocks.
  if (record.digestVerified && raw.digestVerified !== true) {
    return block(['owner recomputation minted digestVerified without a stored claim — record corrupt']);
  }
  return pass({ record },
    record.digestVerified ? [] : ['digests recorded but not verified — disclosure must say unmeasured/partial']);
}
export function strictBuildUploadDigestRecord(
  input: unknown, nowMs: unknown,
): StrictResult<{ record: ReturnType<typeof buildUploadDigestRecord> }> {
  if (!isRec(input)) return block(['digest build input corrupt']);
  if (input.chunksReverified !== true && input.chunksReverified !== false) {
    return block(['chunksReverified must be an exact boolean — "false" the string never verifies']);
  }
  if (!cleanText(input.uploadId, 120) || !cleanText(input.filename, 160)) {
    return block(['uploadId/filename corrupt — record identity untrusted, never a throw']);
  }
  const record = buildUploadDigestRecord({
    ...(input as Record<string, unknown>),
    recordedAt: typeof input.recordedAt === 'string'
      ? input.recordedAt : new Date(clockOk(nowMs) ? nowMs : 0).toISOString(),
  } as never);
  return strictUploadDigestRecord(
    { ...record, version: UPLOAD_DIGEST_RECORD_VERSION }, nowMs,
  ) as StrictResult<{ record: ReturnType<typeof buildUploadDigestRecord> }>;
}
export function strictDigestDisclosure(input: unknown): StrictResult<{ disclosure: string }> {
  if (!isRec(input) || !Array.isArray(input.chunkSha256)
    || input.chunkSha256.length === 0
    || !input.chunkSha256.every((d) => d === null || isValidSha256Hex(d))) {
    return block(['disclosure input corrupt/empty — a zero-chunk disclosure must never claim verified']);
  }
  if (input.digestVerified === true
    && (input.chunkSha256.some((d) => d === null)
      || !isValidSha256Hex(input.expectedWholeFileSha256)
      || !isValidSha256Hex(input.assembledWholeFileSha256))) {
    return block(['verified disclosure without every chunk + client whole-file digest — withheld']);
  }
  return pass({ disclosure: digestDisclosure(input as never) });
}

// 5. runAssetReferences — owner: duplicate material id (one
// creator_original, one stock) lets a claimed id select BOTH
// rows, so an NC stock row rides a creator claim; corrupt
// scenes/points/claimed-ids/materials throw; non-string ids
// (123, {}) are returned as asset ids.
export function strictReferencedAssetIds(
  run: unknown, materials: unknown,
): StrictResult<{ ids: string[]; materials: unknown[] }> {
  if (!isRec(run)) return block(['run corrupt — referenced assets unmeasured, rights gate must fail closed']);
  if (!Array.isArray(materials)) return block(['materials corrupt — origin evidence unmeasured']);
  const byId = new Map<string, Record<string, unknown>>();
  for (const m of materials) {
    if (!isRec(m) || !cleanText(m.id, 200) || typeof m.origin !== 'string') {
      return block(['a material row is corrupt/invisible-id — origin evidence untrusted']);
    }
    if (byId.has(m.id as string)) {
      return block([`duplicate material id "${m.id}" — ambiguous origin, a creator claim must never select a stock twin`]);
    }
    byId.set(m.id as string, m);
  }
  if (run.scenes !== undefined && run.scenes !== null && !Array.isArray(run.scenes)) {
    return block(['run.scenes corrupt — scene asset references unmeasured']);
  }
  if (Array.isArray(run.scenes)
    && run.scenes.some((s) => !isRec(s)
      || (s.visualAssetId !== undefined && s.visualAssetId !== null
        && !cleanText(s.visualAssetId, 200)))) {
    return block(['a scene visualAssetId is corrupt/non-string — reference untrusted']);
  }
  const rapid = isRec(run.rapidList) ? run.rapidList : undefined;
  if (run.rapidList !== undefined && run.rapidList !== null && !rapid) {
    return block(['run.rapidList corrupt — card asset references unmeasured']);
  }
  if (rapid?.points !== undefined && rapid.points !== null
    && (!Array.isArray(rapid.points)
      || rapid.points.some((p) => !isRec(p)
        || (p.cardAssetId !== undefined && p.cardAssetId !== null
          && !cleanText(p.cardAssetId, 200))))) {
    return block(['a rapid-list cardAssetId is corrupt/non-string — reference untrusted']);
  }
  for (const f of ['licensedMusicAssetId'] as const) {
    if (run[f] !== undefined && run[f] !== null && !cleanText(run[f], 200)) {
      return block([`${f} corrupt/non-string — music rights reference untrusted`]);
    }
  }
  if (isRec(run.musicTrack)
    && run.musicTrack.assetId !== undefined && run.musicTrack.assetId !== null
    && !cleanText(run.musicTrack.assetId, 200)) {
    return block(['musicTrack.assetId corrupt/non-string — music rights reference untrusted']);
  }
  if (run.usedCreatorMaterialIds !== undefined && run.usedCreatorMaterialIds !== null
    && (!Array.isArray(run.usedCreatorMaterialIds)
      || run.usedCreatorMaterialIds.some((id) => !cleanText(id, 200)))) {
    return block(['usedCreatorMaterialIds corrupt/non-string — model-claimed creator material untrusted']);
  }
  const ids = referencedAssetIdsForRun(run as never, materials as never);
  const selected = selectUsedMaterialsForRun(run as never, materials as never);
  const warnings = ids.filter((id) => !byId.has(id)).length
    ? ['referenced asset id(s) have no material record — licence unknown, rights gate must see them and fail closed']
    : [];
  return pass({ ids, materials: selected }, warnings);
}

// 6. proofStats — owner: 15 reels with ALL metrics null reads
// sufficiency 'sufficient' + canClaimPattern:true (pattern from
// no numbers); the same post copied 15x with ?utm variants counts
// n=15 sufficient (URL dedupe is exact-string); interpret throws
// on null and ignores implausible watch time/likes.
export function strictProofSummary(
  baseline: unknown, outcomes: unknown,
): StrictResult<{ summary: ReturnType<typeof computeProofSummary> }> {
  if (!isRec(baseline) || !Array.isArray(outcomes)) {
    return block(['baseline/outcomes corrupt — proof unmeasured, no pattern claimed']);
  }
  const canonical = (u: string) => {
    try {
      const url = new URL(u.trim());
      return `${url.protocol}//${url.hostname.toLowerCase()}${url.pathname.replace(/\/+$/, '')}`;
    } catch { return u.trim().toLowerCase().replace(/[?#].*$/, '').replace(/\/+$/, ''); }
  };
  const seenCanonical = new Map<string, string>();
  let canonicalDupes = 0;
  for (const row of outcomes) {
    if (isRec(row) && typeof row.postedUrl === 'string' && row.postedUrl.trim()) {
      const key = canonical(row.postedUrl);
      if (seenCanonical.has(key) && seenCanonical.get(key) !== row.id) canonicalDupes++;
      seenCanonical.set(key, String(row.id ?? ''));
    }
  }
  const summary = computeProofSummary(baseline as never, outcomes as never);
  for (const f of ['totalViews', 'totalReach', 'totalSaves', 'totalShares', 'totalLikes'] as const) {
    if (summary[f] !== null && !Number.isFinite(summary[f] as number)) {
      return block([`${f} overflowed to a non-finite total — proof withheld`]);
    }
  }
  const measuredReels = outcomes.filter((row) => isRec(row) && row.format === 'reel'
    && ((typeof row.views === 'number' && Number.isInteger(row.views))
      || (typeof row.reach === 'number' && Number.isInteger(row.reach)))).length;
  const warnings: string[] = [];
  let capped = summary;
  if (summary.sufficiency === 'sufficient' && measuredReels < 15) {
    capped = {
      ...summary, sufficiency: 'directional', canClaimPattern: false,
      sufficiencyNotice: `${summary.sufficiencyNotice} Strict cap: only ${measuredReels} reel(s) carry measured views/reach — empty rows are not proof, no pattern claimed.`,
    };
    warnings.push('sufficient/pattern capped: measured-metric reels below 15');
  }
  if (canonicalDupes > 0) {
    capped = {
      ...capped,
      sufficiency: capped.sufficiency === 'sufficient' ? 'directional' : capped.sufficiency,
      canClaimPattern: false,
      sufficiencyNotice: `${capped.sufficiencyNotice} Strict cap: ${canonicalDupes} postedUrl(s) duplicate an earlier post once query/fragment/trailing-slash variants are stripped — copies are not distinct proof.`,
    };
    warnings.push('canonical postedUrl duplicates cap sufficiency and block pattern claims');
  }
  return pass({ summary: capped }, warnings);
}
export function strictInterpretPostOutcome(post: unknown): StrictResult<{ text: string }> {
  if (!isRec(post)) return block(['post outcome corrupt — interpretation unmeasured, never a throw']);
  if (fin(post.avgWatchTimeSec) && post.avgWatchTimeSec > 3600) {
    return block([`avgWatchTimeSec ${post.avgWatchTimeSec} is implausible for a reel — verify the hand-copied numbers, no resonance claimed`]);
  }
  const denominator = fin(post.reach) && post.reach > 0 ? post.reach
    : fin(post.views) && post.views > 0 ? post.views : null;
  const warnings = denominator !== null && fin(post.likes) && post.likes > denominator
    ? ['likes above reach/views — plausibility flag, verify the hand-copied numbers']
    : [];
  return pass({ text: interpretPostOutcome(post as never) }, warnings);
}

// 7. groundingPolicy — owner: a 2020 'available' probe describes
// as Working (no TTL in describe); cached results never expire
// (2020 payload served today, cachedAt ignored); topic keys
// collide via '|' in creatorId/focus; claim scanner misses
// Devanagari-digit and Hindi-spelled figures and throws on null
// fields; run record labels facts verified on a bare forged
// cachedResult boolean, and despite quota-429 probe/kind.
export function strictDescribeGroundingProbe(
  entry: unknown, nowMs: unknown,
): StrictResult<{ status: string; detail: string }> {
  if (!clockOk(nowMs)) return block(['clock corrupt — probe freshness unmeasured']);
  if (entry === null || entry === undefined) {
    return pass({ status: 'Waiting', detail: 'Not probed yet.' },
      ['grounding unprobed — facts are not search-verified']);
  }
  if (!isRec(entry) || !isValidIsoDateTime(entry.probedAt)) {
    return block(['grounding probe corrupt — never Working']);
  }
  const age = nowMs - Date.parse(entry.probedAt as string);
  if (age < -5 * 60_000) return block(['grounding probe future-dated — never Working']);
  if (age > GROUNDING_PROBE_TTL_MS) {
    return pass({
      status: 'Waiting',
      detail: `Search Grounding: probe from ${entry.probedAt} is stale (over TTL) — re-probe before calling it Working; facts are not search-verified meanwhile.`,
    }, ['stale probe capped below Working']);
  }
  return pass(describeGroundingProbe(entry as never, nowMs as number)); // 16 Dec: was real-clock, date-bombed the injected-clock test
}
export function strictGroundingCachedResult(
  persistedJson: unknown, topicKey: unknown, nowMs: unknown,
): StrictResult<{ payload: unknown }> {
  if (!clockOk(nowMs)) return block(['clock corrupt — cache freshness unmeasured']);
  if (!cleanText(topicKey, 300) || typeof persistedJson !== 'string') {
    return block(['cache key/store corrupt — cached facts unmeasured']);
  }
  let parsed: unknown;
  try { parsed = JSON.parse(persistedJson); } catch {
    return block(['grounding cache is corrupt JSON — no cached facts served']);
  }
  const results = isRec(parsed) && isRec(parsed.results) ? parsed.results : null;
  const hit = results && Object.prototype.hasOwnProperty.call(results, topicKey)
    ? results[topicKey as string] : undefined;
  if (!isRec(hit) || !('payload' in hit) || hit.payload === null || hit.payload === undefined) {
    return block(['no cached grounding result for this topic — facts not search-verified from cache']);
  }
  if (!isValidIsoDateTime(hit.cachedAt)) {
    return block(['cached result has no valid cachedAt — stale facts are never served as today\'s']);
  }
  const cachedMs = Date.parse(hit.cachedAt as string);
  const sameUtcDay = new Date(cachedMs).toISOString().slice(0, 10)
    === new Date(nowMs).toISOString().slice(0, 10);
  if (!sameUtcDay || nowMs - cachedMs > GROUNDING_PROBE_TTL_MS || cachedMs > nowMs + 5 * 60_000) {
    return block([`cached grounding result from ${hit.cachedAt} is stale/future — re-ground, do not serve old facts as verified`]);
  }
  return pass({ payload: hit.payload });
}
export function strictGroundingTopicKey(input: unknown): StrictResult<{ topicKey: string }> {
  if (!isRec(input)) return block(['topic key input corrupt']);
  if (!cleanText(input.creatorId, 120) || (input.creatorId as string).includes('|')) {
    return block(['creatorId corrupt/contains separator — topic keys must not collide across creators']);
  }
  if (!isRealIsoDate(input.day)) return block(['topic day is not a real calendar date']);
  if (input.focus !== undefined && input.focus !== null
    && (!cleanText(input.focus, 80) || (input.focus as string).includes('|'))) {
    return block(['focus corrupt/contains separator/over cap — truncation collisions withheld']);
  }
  return pass({ topicKey: buildGroundingTopicKey(input as never) });
}
export function strictScanUnverifiedClaims(
  fields: unknown,
): StrictResult<{ claims: ReturnType<typeof scanUnverifiedClaims> }> {
  if (!Array.isArray(fields)
    || fields.some((f) => !isRec(f) || !cleanText(f.where, 80)
      || typeof f.text !== 'string' || INVISIBLE.test(f.text))) {
    return block(['claim-scan fields corrupt/invisible — unverified-claim labelling unmeasured, never silently clean']);
  }
  const claims = scanUnverifiedClaims(fields as never);
  const extra: typeof claims = [];
  const indicFigure = /[०-९০-৯੦-੯૦-૯୦-୯௦-௯౦-౯೦-೯൦-൯０-９]/;
  const hindiSpelled = /\b(paanch|chaar|teen|do|ek|das|bees|pachaas|sau|hazaar|hazar|lakh|crore|rupaye|rupay|pratishat)\b/i;
  for (const f of fields as Array<{ where: string; text: string }>) {
    for (const sentence of f.text.split(/(?<=[.!?।])\s+|\n+/).map((s) => s.trim()).filter(Boolean)) {
      if ((indicFigure.test(sentence) || hindiSpelled.test(sentence))
        && !claims.some((c) => c.where === f.where && c.text === sentence)) {
        extra.push({
          where: f.where, text: sentence, kinds: ['figure'],
          label: 'unverified — no search grounding',
        });
      }
    }
  }
  return pass({ claims: [...claims, ...extra] },
    extra.length ? ['Indic-digit/Hindi-spelled figures the owner scanner misses are labelled unverified here'] : []);
}
export function strictGroundingRunRecord(
  input: unknown, nowMs: unknown,
): StrictResult<{ record: ReturnType<typeof buildGroundingRunRecord> }> {
  if (!isRec(input)) return block(['grounding run record input corrupt — facts not search-verified']);
  if (input.status === 'ok' && (input.kind429 !== undefined && input.kind429 !== null)) {
    return block(['status ok with a 429 kind is contradictory — facts are not search-verified']);
  }
  if (input.status === 'ok' && isRec(input.probe)
    && input.probe.status !== undefined && input.probe.status !== 'available') {
    return block(['status ok against a non-available probe is contradictory — facts are not search-verified']);
  }
  if (input.cachedResult === true) {
    const evidence = isRec(input.cacheEvidence) ? input.cacheEvidence : null;
    if (!evidence || !cleanText(evidence.topicKey, 300)
      || !isValidIsoDateTime(evidence.cachedAt) || !clockOk(nowMs)
      || Date.parse(evidence.cachedAt as string) > nowMs + 5 * 60_000
      || nowMs - Date.parse(evidence.cachedAt as string) > GROUNDING_PROBE_TTL_MS) {
      return block(['cachedResult claimed without fresh topicKey+cachedAt evidence — a bare boolean never labels facts search-verified']);
    }
  }
  // Batch90: pass the caller's clock through — owner otherwise
  // re-judges cache freshness against real now, ageing fixtures.
  const record = buildGroundingRunRecord(
    { ...(input as Record<string, unknown>), nowMs } as never);
  if (record.factsNotSearchVerified) {
    return pass({ record }, ['facts not search-verified on this record — label must show']);
  }
  return pass({ record });
}

export const BATCH40_OWNER_FIXES: string[] = [
  '1. uploadDigestRecord: digestVerified must require a non-empty chunk array whose length equals a capped totalChunks, size/chunk consistency, and a client-supplied expected whole-file digest matching assembly (today totalChunks=2,000,000 sanitizes to chunkSha256=[] and every() vacuously mints digestVerified:true with a disclosure claiming all 0 chunks were client-supplied and re-verified; expected-whole absent still claims the whole file "matches" the server hash of itself; chunksReverified:"false" verifies; non-string filename throws; future recordedAt/traversal filename kept).',
  '2. assetVerification: empty record list is unmeasured, never allOk:true; build/summarize/format must reject contradictory verification (ok:true + bytes 0 + reason missing + kind mismatch + decodeChecked:false), traversal/absolute cachePath, junk sha256, empty licence/assetId, negative sceneIndex and garbage/future checkedAt instead of formatting "verified (0 bytes)"; null records degrade disclosed, never throw.',
  '3. proofStats: sufficiency/pattern must require measured metrics (15 reels with every metric null currently reads sufficient + canClaimPattern:true); postedUrl dedupe must canonicalise query/fragment/trailing-slash/host-case (the same post with 15 ?utm variants currently counts n=15 sufficient); interpretPostOutcome null-safe and implausible watch-time/likes flagged.',
  '4. agencyClients: authorization attestedAt must exist and not be future and expiry horizon capped (2999 attestation + 9999 expiry currently active); oauth placeholder values ("false"/"TODO") never count configured and null/numeric env degrades instead of throwing; unknown import status/event refused (garbage event currently mints import_pending, garbage status + draft_built mints draft_built); export gate null-safe; authorization snapshot must carry revocation and reject bidi/non-string fields; IG handles with leading/trailing/consecutive dots refused.',
  '5. groundingPolicy: describeGroundingProbe must apply the probe TTL (a 2020 available probe currently describes Working); cached results expire by cachedAt/day (2020 payload currently served today); topic keys reject separator-bearing creatorId/focus and non-real days (keys collide across creators); claim scanner covers Indic-digit and Hindi-spelled figures and is null-safe; run record never labels facts verified on a bare cachedResult boolean or against a quota-429 probe/kind.',
  '6. runAssetReferences: duplicate material ids are ambiguous and block (one creator_original + one stock twin currently lets a claimed id select both, riding an NC row on a creator claim); corrupt scenes/points/claimed-ids/materials degrade disclosed instead of throwing; non-string/whitespace/bidi asset ids refused instead of returned as references.',
  '7. uploadChecksum: digest helpers null/type-safe (non-string digests currently throw); manifest shape requires integer chunkSize/totalChunks and digest-array length equality, with size consistency checked; duplicate chunk digests and whole-equals-chunk disclosed instead of silently complete.',
];

// New dry quality options (advisory only, licence honest).
export interface Batch40QualitySpec {
  id: string; driver: string; dryPlan: string[];
  liveQuotaLanes: QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string, dryPlan: string[],
  liveQuotaLanes: QuotaLane[], licenceNote: string): Batch40QualitySpec => ({
  id, driver, dryPlan, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH40_HUNT_QUALITY_SPECS: Batch40QualitySpec[] = [
  spec('price-tag-cover-reveal', 'hook/saveability',
    ['creator hand covers the supplied price tag, hook asks the supplied question, hand lifts to reveal the tag verbatim', 'revealed figure from buyerDetail only'],
    ['critique'], 'creator-owned object/tag; any stock licence verbatim, never cleared'),
  spec('shelf-scan-three-seconds', 'sound-off/originality',
    ['one slow pan across the creator-supplied shelf/stock, caption names the supplied detail verbatim', '<=2 takes, <=10s, no customer faces/documents declared'],
    ['critique'], 'creator-owned footage; any stock licence verbatim, never cleared'),
  spec('paper-answer-fold-open', 'originality/hook',
    ['supplied question on folded paper, creator unfolds to the supplied answer caption', 'answer figure from buyerDetail only, handwriting declared legible not measured'],
    ['critique'], 'creator-owned paper/handwriting, no asset licence implied'),
  spec('doorstep-one-step-demo', 'creator material',
    ['creator demos one supplied step at the doorstep/threshold, <=2 takes, <=10s', 'no face/documents/address details on camera — declared, not assumed'],
    ['stt', 'critique'], 'creator-owned footage; any stock licence verbatim, never cleared'),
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
): StrictResult<{ spec: Batch40QualitySpec; steps: string[] }> {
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
  return pass({ spec: BATCH40_HUNT_QUALITY_SPECS[idx], steps: build(v, stake.value) });
}
export const planPriceTagCoverReveal = (input: unknown) =>
  planQuality(0, input, ['question', 'priceTag'], (v, s) => [
    `Hand covers the supplied price tag; hook question verbatim: ${v.question}`,
    `Hand lifts, tag revealed verbatim: ${v.priceTag}`,
    `Stake verbatim: ${s}`,
  ]);
export const planShelfScanThreeSeconds = (input: unknown) =>
  planQuality(1, input, ['shelfDetail', 'captionText'], (v, s) => [
    `One slow pan (<=2 takes, <=10s) across supplied shelf: ${v.shelfDetail}`,
    `Caption verbatim for sound-off: ${v.captionText}`,
    `Stake verbatim: ${s}; no customer faces/documents as declared by creator.`,
  ]);
export const planPaperAnswerFoldOpen = (input: unknown) =>
  planQuality(2, input, ['question', 'answer'], (v, s) => [
    `Folded paper shows supplied question verbatim: ${v.question}`,
    `Creator unfolds to supplied answer: ${v.answer}`,
    `Stake verbatim: ${s}; handwriting legibility declared, not measured dry.`,
  ]);
export const planDoorstepOneStepDemo = (input: unknown) =>
  planQuality(3, input, ['step'], (v, s) => [
    `Doorstep one-step demo (<=2 takes, <=10s): ${v.step}`,
    'No face/documents/address details on camera, as declared by creator.',
    `Stake verbatim: ${s}`,
  ]);
