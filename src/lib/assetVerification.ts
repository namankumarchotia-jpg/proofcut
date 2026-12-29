/**
 * Asset verification — one record per scene, one source of truth (Round 12,
 * DIAGNOSIS_R12.md §1.5–1.6).
 *
 * The old warning ("2 scene visual file(s) failed to load on disk") was computed in
 * the browser from <video>/<img> preload onerror events. It never checked the disk
 * at all, yet it was worded as a disk failure — and once a URL errored, the warning
 * stuck for the session with no retry. Meanwhile the server already verified files
 * on disk at generation time and threw if any scene lacked one. The two sides
 * disagreed because they used different functions.
 *
 * Now there is one record per scene and one verification result, shared by the
 * writer (server, fs check) and the warning (client, via the server verify-visuals
 * route, which re-runs the same check on the recorded path). A scene's visual is
 * recorded ONLY after it is verified on disk (exists, non-zero size, decodable).
 * A browser preload failure is a different thing — it is shown as "couldn't play in
 * this browser" with a retry, never as a disk failure.
 */
import { CLEARANCE_CLAIM_SOURCE } from './proofCard';
import {
  ownerDigitPhoneHit, ownerDigitScriptPhoneHit,
  ownerGuaranteeClaimHit, ownerInjectionClaimHit,
  ownerLeetClearanceHit, ownerSecretTokenLabelHit,
  ownerSpelledPhoneHit,
} from './ownerTextFold';
export type AssetVerificationReason =
  | 'ok'
  | 'missing'
  | 'size_0'
  | 'decode_failed'
  | 'path_mismatch'
  | 'not_checked';

export interface AssetVerificationResult {
  ok: boolean;
  bytes: number;
  kind: 'video' | 'image';
  reason: AssetVerificationReason;
  checkedAt: string;
  /** True when ffprobe (video) or a magic-byte signature check (image) ran. */
  decodeChecked: boolean;
}

export interface SceneVisualRecord {
  sceneIndex: number;
  mediaType: 'video' | 'image';
  assetId: string;
  /** Path as recorded (e.g. data/creators/<id>/media/<file>); never a derived path. */
  cachePath: string;
  sha256?: string;
  bytes: number;
  durationSec?: number;
  sourceUrl: string;
  pageUrl: string;
  licence: string;
  author: string;
  verifiedAt: string;
  verification: AssetVerificationResult;
}

const INVISIBLE = /[\u0000-\u001f\u007f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}]/u;
const SHA256_HEX_RE = /^[0-9a-f]{64}$/;
const CLOCK_SKEW_MS = 5 * 60_000;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const cleanText = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max && !INVISIBLE.test(v);

/* Batch 57 source fix (batch56 hunt item 1): clearance licence prose
   ("cleared for commercial use, own all rights") and a phone-number
   author previously passed with no problems and allOk:true — licence
   laundering. Licence text is recorded verbatim and is NEVER a
   clearance: prose claiming clearance, and sensitive / guarantee /
   injection text in licence, author or assetId, fail verification.
   Honest licence names ("Pexels License", "Pixabay Content License
   (Free Commercial Use)", "licence unknown", "commercial use not
   cleared") still pass. Screening runs on an invisible-stripped,
   digit-folded copy so ZWSP/fullwidth evasions cannot slip through;
   the recorded text itself is never rewritten when it is clean. */
// Batch 91 (batch90 hunt #2): digit folding widened to every
// decimal digit script (Myanmar/Bengali/Thai/Lao/Khmer/... — a
// Myanmar-digit phone author previously passed), plus spelled
// digits and leet/separator-folded guarantee screening below.
const DIGIT_BASES = [0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66, 0xae6,
  0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xde6, 0xe50, 0xed0, 0xf20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90,
  0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0,
  0xa9f0, 0xaa50, 0xabf0, 0xff10, 0x104a0, 0x11066, 0x110f0,
  0x11136, 0x111d0, 0x112f0, 0x11450, 0x114d0, 0x11650, 0x116c0,
  0x11730, 0x118e0, 0x11950, 0x11c50, 0x11d50, 0x11da0, 0x11f50,
  0x16a60, 0x16ac0, 0x16b50, 0x1e140, 0x1e2f0];
const foldForScreen = (text: string): string => text
  .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .replace(new RegExp(INVISIBLE.source, 'gu'), '')
  .replace(/./gu, (ch) => {
    const code = ch.codePointAt(0) ?? 0;
    for (const base of DIGIT_BASES) {
      if (code >= base && code <= base + 9) return String(code - base);
    }
    return ch;
  });
const SENSITIVE_RE = /[\w.+-]+@[\w-]+\.[\w.]+|\b(otp|cvv|password|passwd|api[_-]?key|aadhaar|aadhar|pan card|account number|card number|ifsc|bearer)\b/i;
// Leet + separator-folded guarantee ("guar4nteed", "guaran-teed").
const GUARANTEE_RE = /guarantee[ds]?|guar[a4]nteed|gu[a4]r[a4]ntee/i;
const SPELLED_DIGITS_RE =
  /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b([\s_-]+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
const guaranteeHit = (text: string): boolean =>
  GUARANTEE_RE.test(foldForScreen(text).replace(/[-_]+/g, ''));
const INJECTION_RE = /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
function sensitiveHit(text: string): boolean {
  const folded = foldForScreen(text);
  return SENSITIVE_RE.test(folded)
    || SPELLED_DIGITS_RE.test(text)
    || (folded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9);
}
// Batch 61: unified onto proofCard CLEARANCE_CLAIM_SOURCE, plus
// the local 'cleared rights' arm (folded 'cleared-rights') the
// shared pattern does not carry; negation handling below preserved.
const CLEARANCE_RE = new RegExp(
  `${CLEARANCE_CLAIM_SOURCE}|\\bcleared rights\\b`, 'gi');
function clearanceHit(text: string): boolean {
  const folded = foldForScreen(text).replace(/[-_]+/g, ' ');
  for (const m of folded.matchAll(CLEARANCE_RE)) {
    // Honest negation ("commercial use not cleared", "rights never
    // cleared") is the opposite of laundering — it stays verbatim.
    const before = folded.slice(Math.max(0, (m.index ?? 0) - 24), m.index ?? 0);
    if (/\b(not|never|no|isn t|aren t)\b[^.]*$/i.test(before)) continue;
    return true;
  }
  return false;
}
// Batch 118 owner fix (batch117 hunt #1, worst): belt the
// ownerTextFold/proofCard screen — secret/token label+code
// incl. squashed/leet forms (secret_hunter2, s3cret,
// tokenabc123), guaranteeing, leet clearance (cl34red),
// disregard/forget/override injection, spelled phone and
// digit-script phone — so such licence/author/assetId text
// fails generic, is withheld in build, never stamps
// verifiedAt and never reads allOk. Plain clearance stays
// on the negation-aware clearanceHit above (honest "not
// cleared" prose stays verbatim); only the leet arm is new.
// Bare secret/token noun prose and clean CC-BY 4.0 stay
// verbatim, never cleared. Asset ids, cache paths and URLs
// legitimately embed ASCII timestamp/numeric ids, so there
// only a digit-script (non-ASCII) phone run belts, never a
// bare ASCII digit run.
const ownerBeltHit = (v: string, digitScriptOnly = false): boolean =>
  ownerSecretTokenLabelHit(v) || ownerSpelledPhoneHit(v)
  || (digitScriptOnly
    ? ownerDigitScriptPhoneHit(v) : ownerDigitPhoneHit(v))
  || ownerGuaranteeClaimHit(v) || ownerInjectionClaimHit(v)
  || ownerLeetClearanceHit(v);
/** Tainted = must not be recorded/echoed as-is. Boolean only. */
function fieldTainted(v: unknown): boolean {
  return typeof v === 'string' && v.trim().length > 0
    && (INVISIBLE.test(v) || sensitiveHit(v) || guaranteeHit(v)
      || clearanceHit(v)
      || INJECTION_RE.test(foldForScreen(v))
      || ownerBeltHit(v));
}
/** Asset ids legitimately embed timestamps ("asset-<ms>-x4f2"), so a
 *  digit run alone is not sensitive there; a bare phone-shaped id,
 *  email, credential or guarantee pitch still fails. */
function assetIdTainted(v: unknown): boolean {
  if (typeof v !== 'string' || !v.trim()) return false;
  const folded = foldForScreen(v);
  return INVISIBLE.test(v) || SENSITIVE_RE.test(folded)
    || guaranteeHit(v) || clearanceHit(v) || INJECTION_RE.test(folded)
    // Batch 118 belt: spelled/digit-script phone embedded in
    // an asset id withholds too (digit-script only, so an
    // ASCII timestamp id stays legitimate).
    || ownerBeltHit(v, true)
    || /^\+?[\d .-]+$/.test(folded.trim())
      && folded.replace(/\D/g, '').length >= 9;
}

/**
 * Batch 91 (batch90 hunt #2): a phone-shaped path segment
 * (".../9876543210.mp4", digit-folded) or guarantee/clearance/
 * sensitive text in the path is tainted — it previously verified
 * and echoed in the warning line. Timestamp segments (13-digit
 * ms) are legitimate and do not match the phone shapes.
 */
function cachePathTainted(v: unknown): boolean {
  if (typeof v !== 'string' || !v) return false;
  if (INVISIBLE.test(v) || guaranteeHit(v) || clearanceHit(v)
    || INJECTION_RE.test(foldForScreen(v))
    || SENSITIVE_RE.test(foldForScreen(v))
    || SPELLED_DIGITS_RE.test(v)
    // Batch 118 belt, digit-script only (timestamp segments
    // stay legitimate; a secret/token label+code, cl34red or
    // injection path segment withholds generic).
    || ownerBeltHit(v, true)) return true;
  const folded = foldForScreen(v);
  return folded.split('/').some((segment) => {
    const stem = segment.replace(/\.[A-Za-z0-9]{1,8}$/, '');
    const digits = stem.replace(/\D/g, '');
    return /^\+?[\d ().-]+$/.test(stem)
      && ((digits.length === 10 && /^[6-9]/.test(digits))
        || (digits.length === 12 && /^91[6-9]/.test(digits))
        || (digits.length >= 11 && stem.trim().startsWith('+')));
  });
}

function cachePathTrustworthy(v: unknown): v is string {
  if (!cleanText(v, 500) || v.includes('\\')) return false;
  if (cachePathTainted(v)) return false;
  // Traversal, incl. repeatedly percent-encoded dot segments
  // (double-encoded %252e%252e%252f previously passed).
  let decoded = v;
  for (let i = 0; i < 5; i++) {
    let next: string;
    try { next = decodeURIComponent(decoded); } catch { return false; }
    if (next === decoded) break;
    decoded = next;
    if (decoded.includes('\\') || INVISIBLE.test(decoded)) return false;
  }
  if (/(^|\/)\.\.(\/|$)/.test(decoded)) return false;
  if (/^[a-zA-Z]:/.test(v) || v.startsWith('//')) return false;
  // Filesystem-absolute paths are corrupt; the recorded media URL
  // form (/api/...) is the one legitimate leading-slash shape.
  if (v.startsWith('/') && !v.startsWith('/api/')) return false;
  return true;
}

const SECRET_QUERY_KEY =
  /^(key|api[_-]?key|apikey|token|access[_-]?token|secret|sig|signature|auth|phone|password|passwd|otp|cvv)$/i;
/**
 * Batch 91: source/page URLs are scheme-allowlisted. Clean https
 * (hostname, no credentials, no secret/phone query) or — for
 * sourceUrl only — the recorded local media form (/api/...).
 * javascript:/data:/http:/relative/credentialed/secret-query
 * URLs previously verified (javascript: sourceUrl, ?key= pageUrl).
 */
function urlTrustworthy(v: unknown, allowLocal: boolean): boolean {
  if (v === undefined || v === null || v === '') return true;
  // No digit-run screen: provider URLs legitimately carry long
  // numeric ids; secret/phone query keys are screened below.
  if (typeof v !== 'string' || v.length > 2000 || INVISIBLE.test(v)
    || /[\s\\]/.test(v) || SENSITIVE_RE.test(foldForScreen(v))
    || SPELLED_DIGITS_RE.test(v) || guaranteeHit(v)
    || clearanceHit(v) || INJECTION_RE.test(foldForScreen(v))
    // Batch 118 belt, digit-script only (provider numeric
    // ids stay legitimate; secret/token label+code, cl34red
    // or injection in a URL withholds generic).
    || ownerBeltHit(v, true)) {
    return false;
  }
  if (allowLocal && v.startsWith('/') && !v.startsWith('//')) {
    return cachePathTrustworthy(v);
  }
  try {
    const url = new URL(v);
    if (url.protocol !== 'https:' || !url.hostname
      || url.username || url.password) return false;
    for (const key of url.searchParams.keys()) {
      if (SECRET_QUERY_KEY.test(key)) return false;
    }
    return true;
  } catch {
    return false;
  }
}

/** Sane verification clock: not 1970, not 2999 (batch 91). */
const CLOCK_MIN_MS = Date.UTC(2020, 0, 1);
const clockSane = (v: unknown, nowMs: number): v is string =>
  typeof v === 'string' && Number.isFinite(Date.parse(v))
  && Date.parse(v) >= CLOCK_MIN_MS
  && Date.parse(v) <= nowMs + CLOCK_SKEW_MS;
/** Byte plausibility ceiling for one scene visual (batch 91). */
const MAX_SCENE_VISUAL_BYTES = 500 * 1024 * 1024;

/**
 * Why a record claiming verification is not trustworthy (empty =
 * verified). Exported so server routes can disclose the same
 * reasons the summary used.
 */
export function sceneVisualRecordProblems(
  record: unknown,
  nowMs: number = Date.now()
): string[] {
  try {
    return sceneVisualRecordProblemsInner(record, nowMs);
  } catch {
    // Throwing getters/proxies read corrupt, never echo (batch 91).
    return ['scene visual record is corrupt — verification unmeasured'];
  }
}

function sceneVisualRecordProblemsInner(
  record: unknown,
  nowMs: number
): string[] {
  const problems: string[] = [];
  if (!isRecord(record) || !isRecord(record.verification)) {
    return ['scene visual record is corrupt — verification unmeasured'];
  }
  const v = record.verification;
  if (!Number.isInteger(record.sceneIndex) || (record.sceneIndex as number) < 0
    || (record.sceneIndex as number) > 10_000) {
    problems.push('sceneIndex is corrupt');
  }
  if (record.mediaType !== 'video' && record.mediaType !== 'image') {
    problems.push('mediaType is unknown');
  }
  if (!cleanText(record.assetId, 200)) problems.push('assetId is missing/invisible');
  else if (assetIdTainted(record.assetId)) {
    problems.push('assetId carries a sensitive/guarantee pattern — withheld, never echoed');
  }
  if (!cleanText(record.licence, 500)) problems.push('licence is missing/invisible');
  else if (clearanceHit(record.licence)) {
    // Licence stays verbatim, never cleared: clearance prose is not
    // a licence grant and must not verify a scene.
    problems.push('licence is clearance prose, not a licence grant — licence verbatim, never cleared');
  } else if (fieldTainted(record.licence)) {
    problems.push('licence carries a sensitive/guarantee pattern — withheld, never echoed');
  }
  // Author may be honestly empty (unknown creator); a supplied author
  // must be clean credit text, never a phone/email/guarantee pitch.
  if (record.author !== undefined && record.author !== null
    && !(typeof record.author === 'string' && record.author.length <= 500
      && !fieldTainted(record.author))) {
    problems.push('author is corrupt or carries a sensitive/guarantee pattern — withheld, never echoed');
  }
  // Batch 91: scheme-allowlisted URLs (clean https, or the local
  // /api/ media form for sourceUrl); javascript:/secret-query/
  // credentialed URLs fail instead of verifying.
  if (!urlTrustworthy(record.sourceUrl, true)) {
    problems.push('sourceUrl is not clean https/local media — withheld, never echoed');
  }
  if (!urlTrustworthy(record.pageUrl, false)) {
    problems.push('pageUrl is not clean https — withheld, never echoed');
  }
  if (!cachePathTrustworthy(record.cachePath)) {
    problems.push('cachePath is traversal/absolute/invisible');
  }
  // A supplied sha256 must be exact canonical hex (no padded/
  // uppercase laundering). Absence stays allowed: the production
  // verification path does not hash scene files, so requiring
  // presence would unverified every real record (residual noted).
  if (record.sha256 !== undefined && record.sha256 !== null
    && !(typeof record.sha256 === 'string' && SHA256_HEX_RE.test(record.sha256))) {
    problems.push('sha256 is not a SHA-256');
  }
  if (!Number.isInteger(record.bytes) || (record.bytes as number) <= 0
    || (record.bytes as number) > MAX_SCENE_VISUAL_BYTES) {
    problems.push('record bytes are missing/zero/implausible');
  }
  if (v.ok !== true || v.reason !== 'ok' || v.kind !== record.mediaType
    || v.bytes !== record.bytes || v.decodeChecked !== true) {
    problems.push('verification is contradictory (ok/reason/kind/bytes/decodeChecked disagree)');
  }
  const clock = Number.isFinite(nowMs) ? nowMs : Date.now();
  // Batch 91: checkedAt must be a sane clock (1970 previously
  // verified) and verifiedAt must be present, sane (2999
  // previously verified) and agree with checkedAt. Historical
  // records stay valid — no freshness expiry on evidence.
  if (!clockSane(v.checkedAt, clock)) {
    problems.push('verification checkedAt is garbage/implausible/future');
  }
  if (!clockSane(record.verifiedAt, clock)) {
    problems.push('verifiedAt is missing/garbage/implausible/future');
  } else if (clockSane(v.checkedAt, clock)
    && Math.abs(Date.parse(record.verifiedAt as string)
      - Date.parse(v.checkedAt as string)) > CLOCK_SKEW_MS) {
    problems.push('verifiedAt disagrees with verification checkedAt');
  }
  if (record.durationSec !== undefined && record.durationSec !== null
    && !(typeof record.durationSec === 'number' && Number.isFinite(record.durationSec)
      && record.durationSec > 0 && record.durationSec <= 86_400)) {
    problems.push('durationSec is corrupt/implausible');
  }
  return problems;
}

export function buildSceneVisualRecord(input: {
  sceneIndex: number;
  mediaType: 'video' | 'image';
  assetId: string;
  cachePath: string;
  sha256?: string;
  bytes: number;
  durationSec?: number;
  sourceUrl: string;
  pageUrl: string;
  licence: string;
  author: string;
  verification: AssetVerificationResult;
}): SceneVisualRecord {
  // Batch 91 (batch90 hunt #2): rebuilt field-by-field — raw
  // extras (guarantee/phone fields) and tainted URLs/paths were
  // previously spread verbatim into the persisted record.
  // Getter-safe: unreadable input builds an unverified record.
  let raw: Record<string, unknown> = {};
  try {
    const src = (input ?? {}) as Record<string, unknown>;
    raw = {
      sceneIndex: src.sceneIndex, mediaType: src.mediaType,
      assetId: src.assetId, cachePath: src.cachePath,
      sha256: src.sha256, bytes: src.bytes,
      durationSec: src.durationSec, sourceUrl: src.sourceUrl,
      pageUrl: src.pageUrl, licence: src.licence,
      author: src.author, verification: src.verification,
    };
  } catch {
    raw = {};
  }
  let v: Record<string, unknown> = {};
  try {
    if (isRecord(raw.verification)) {
      const rv = raw.verification;
      v = {
        ok: rv.ok, bytes: rv.bytes, kind: rv.kind,
        reason: rv.reason, checkedAt: rv.checkedAt,
        decodeChecked: rv.decodeChecked,
      };
    }
  } catch {
    v = {};
  }
  const nowMs = Date.now();
  const checkedAtSane = clockSane(v.checkedAt, nowMs);
  const checkedAt = checkedAtSane
    ? (v.checkedAt as string)
    : new Date(nowMs).toISOString();
  // Batch 57: clearance/sensitive licence prose and a sensitive
  // author are withheld at build time, never recorded verbatim and
  // never stamped verified. Clean licence/author stay byte-verbatim.
  const licence = typeof raw.licence === 'string'
    && (clearanceHit(raw.licence) || fieldTainted(raw.licence))
    ? 'licence unknown (clearance/sensitive prose withheld, never cleared)'
    : raw.licence;
  const author = fieldTainted(raw.author)
    ? 'author withheld (sensitive pattern)' : raw.author;
  const assetId = assetIdTainted(raw.assetId) ? 'unknown-asset' : raw.assetId;
  // Batch 91: tainted URLs/paths are withheld from the persisted
  // record (javascript:/secret-query/phone-path never recorded).
  const sourceUrl = urlTrustworthy(raw.sourceUrl, true) ? raw.sourceUrl : '';
  const pageUrl = urlTrustworthy(raw.pageUrl, false) ? raw.pageUrl : '';
  const cachePath = cachePathTrustworthy(raw.cachePath) ? raw.cachePath : '';
  const claimedOk = v.ok === true;
  const candidate = {
    sceneIndex: raw.sceneIndex,
    mediaType: raw.mediaType,
    assetId,
    cachePath,
    ...(raw.sha256 !== undefined ? { sha256: raw.sha256 } : {}),
    bytes: raw.bytes,
    ...(raw.durationSec !== undefined
      ? { durationSec: raw.durationSec } : {}),
    sourceUrl,
    pageUrl,
    licence,
    author,
    verifiedAt: claimedOk && checkedAtSane ? checkedAt : '',
    verification: { ...v, checkedAt },
  } as unknown as SceneVisualRecord;
  // Judge the ORIGINAL values (with the verifiedAt stamp the
  // record would carry): a garbage checkedAt, javascript: URL or
  // phone path must not be laundered by withholding/replacement.
  const judged = {
    ...candidate,
    cachePath: raw.cachePath,
    sourceUrl: raw.sourceUrl,
    pageUrl: raw.pageUrl,
    licence: raw.licence,
    author: raw.author,
    assetId: raw.assetId,
    verification: { ...v },
  };
  const problems = sceneVisualRecordProblems(judged, nowMs);
  if ((claimedOk && problems.length > 0)
    || (!claimedOk && v.reason === 'ok')) {
    // A claimed-ok record that contradicts itself is recorded as
    // not checked — never as verified evidence.
    const verification: AssetVerificationResult = {
      ok: false,
      bytes: Number.isInteger(v.bytes) && (v.bytes as number) >= 0
        && (v.bytes as number) <= MAX_SCENE_VISUAL_BYTES
        ? (v.bytes as number) : 0,
      kind: candidate.mediaType === 'image' ? 'image' : 'video',
      reason: 'not_checked',
      checkedAt,
      decodeChecked: false,
    };
    return { ...candidate, verification, verifiedAt: '' };
  }
  // Only a truly verified record keeps the verifiedAt stamp; an
  // unchecked/failed record must not read as verified evidence.
  return {
    ...candidate,
    verifiedAt: claimedOk && problems.length === 0 ? checkedAt : '',
  };
}

/** One plain per-scene warning line: scene, type, path, reason. No jargon. */
export function formatVerificationLine(record: SceneVisualRecord): string {
  try {
    return formatVerificationLineInner(record);
  } catch {
    return 'Scene ? · visual record corrupt — not verified (verification unmeasured).';
  }
}

function formatVerificationLineInner(record: SceneVisualRecord): string {
  if (!isRecord(record) || !isRecord(record.verification)) {
    return 'Scene ? · visual record corrupt — not verified (verification unmeasured).';
  }
  const v = record.verification as unknown as Record<string, unknown>;
  const scene = Number.isInteger(record.sceneIndex) ? record.sceneIndex : '?';
  const kind = record.mediaType === 'image' ? 'image' : 'video';
  const rawPath = typeof record.cachePath === 'string' ? record.cachePath : '';
  // Batch 91: phone-shaped/guarantee/clearance paths are withheld
  // from the line, never echoed.
  const path = rawPath && !cachePathTainted(rawPath)
    ? rawPath.replace(new RegExp(INVISIBLE.source, 'gu'), '')
    : rawPath ? '(recorded path withheld — sensitive pattern)' : '(no recorded path)';
  if (v.ok === true) {
    const problems = sceneVisualRecordProblems(record);
    if (problems.length > 0) {
      return `Scene ${scene} · ${kind} · ${path} · not verified (record corrupt/contradictory: ${problems.join('; ')}).`;
    }
    return `Scene ${scene} · ${kind} · ${path} · verified (${v.bytes} bytes).`;
  }
  const reasonText =
    v.reason === 'missing'
      ? 'file not found on disk'
      : v.reason === 'size_0'
        ? 'file is empty (0 bytes)'
        : v.reason === 'decode_failed'
          ? 'file cannot be decoded (not a real video/photo)'
          : v.reason === 'path_mismatch'
            ? 'recorded path does not match the file on disk'
            : 'not checked yet';
  return `Scene ${scene} · ${kind} · ${path} · ${reasonText}.`;
}

export function summarizeVerification(records: SceneVisualRecord[]): {
  allOk: boolean;
  failed: SceneVisualRecord[];
  lines: string[];
} {
  if (!Array.isArray(records) || records.length === 0) {
    // Empty is unmeasured, never allOk.
    return {
      allOk: false,
      failed: [],
      lines: ['No scene visual records — verification unmeasured, not all verified.'],
    };
  }
  const seen = new Set<number>();
  const failed: SceneVisualRecord[] = [];
  const lines: string[] = [];
  for (const record of records) {
    let idx: number | null = null;
    try {
      idx = isRecord(record) && Number.isInteger(record.sceneIndex)
        ? (record.sceneIndex as number)
        : null;
    } catch {
      idx = null;
    }
    const duplicate = idx !== null && seen.has(idx);
    if (idx !== null) seen.add(idx);
    const verified = !duplicate && sceneVisualRecordProblems(record).length === 0;
    if (!verified) failed.push(record);
    lines.push(duplicate
      ? `Scene ${idx} · duplicate verification record — ambiguous, not verified.`
      : formatVerificationLine(record));
  }
  return { allOk: failed.length === 0, failed, lines };
}

/** A verification result that says "not checked" — never treated as verified. */
export function uncheckedVerification(kind: 'video' | 'image'): AssetVerificationResult {
  return {
    ok: false,
    bytes: 0,
    kind: kind === 'image' ? 'image' : 'video',
    reason: 'not_checked',
    checkedAt: new Date().toISOString(),
    decodeChecked: false,
  };
}
