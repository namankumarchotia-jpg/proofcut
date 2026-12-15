/**
 * Search Grounding policy (Round 13, DIAGNOSIS_R12.md §4.3).
 *
 * A grounding 429 that repeats run after run is almost certainly not a transient rate
 * limit: the likely cause is that grounded search has a quota of zero on this key's
 * tier (forum + docs snippet, "likely, not proven" — the project's own AI Studio Rate
 * Limits page is the proof). Retrying cannot fix that and wastes time in a run that
 * takes about 86 s. The policy:
 *
 *   1. Probe once and cache the answer (available / quota-zero-or-exhausted /
 *      rate-limited-now); re-probe after a day or on demand. No probe on every reel.
 *   2. Tell the two 429s apart. Only a payload that clearly says "per minute" is
 *      treated as a per-minute limit. Anything unclear is treated as quota: no loop.
 *   3. Grounding is optional, never required (D1). Without it the script stage runs
 *      in ungrounded mode.
 *   4. Ungrounded mode is strict about claims. Of the two options the diagnosis
 *      offers, this app uses FLAGGING: every sentence that carries a figure, a rate,
 *      a date or (heuristically) a named product is labelled "unverified — no search
 *      grounding" in the run view. Nothing is blocked and nothing can be hidden. The
 *      scanner is pattern-based: it can miss a claim and can flag harmless text.
 *   5. At most one grounded call per run; grounded results are cached per
 *      (creator, topic, day).
 *
 * Nothing here talks to the network. The cache sits behind a tiny store interface so
 * the server can persist it to disk and the tests can use memory.
 *
 * Batch 81 owner fix (batch80 hunt #2): the persisted state was a
 * trust sink — guarantee/clearance/phone (any digit script or
 * spelled)/Bearer-secret detail and key ids landed on disk
 * verbatim, retryNotBefore in 2999 was accepted, a forged 2999
 * clock stamped recordOutcome and let decide() re-spend, cached
 * payloads/probe counts/load size were unbounded, topic-key
 * segments left guarantee/spelled-phone readable, and getter
 * inputs threw. Now everything is screened BEFORE any disk write
 * (sensitive text withheld whole, sensitive key/topic segments
 * fingerprinted), retry times clamp to a sane horizon with the
 * clamp disclosed in the detail, future-forged clocks clamp to
 * server time with disclosure (past test clocks honoured),
 * payload/probe/result/load sizes are capped, loaded state is
 * re-sanitised so a poisoned file never echoes and the next save
 * purges it, and corrupt/getter inputs fail closed.
 */

import { ownerSecretTokenLabelHit } from './ownerTextFold';

export type Grounding429Kind = 'per_minute' | 'quota_zero_or_exhausted';

export interface Grounding429Verdict {
  kind: Grounding429Kind;
  retryAfterSec?: number;
  reason: string;
}

/**
 * Splits a grounding 429 into per-minute vs quota. Only a payload that CLEARLY says
 * per-minute (and carries no daily/zero-limit marker) is per-minute; if the payload
 * does not clearly say which, it is treated as quota and the caller must not loop.
 */
/**
 * Sanitise a retry delay (batch32): only a finite 1s..1h value is
 * honoured (rounded up). Negative/NaN/Infinity/huge values are
 * corrupt — undefined here means recordOutcome applies the disclosed
 * cooldown, never an immediate retry and never a RangeError crash.
 */
export function sanitizeRetryAfterSec(raw: unknown): number | undefined {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 1 || raw > 3600) {
    return undefined;
  }
  return Math.ceil(raw);
}

export function classifyGrounding429(input: { retryAfterSec?: number; detail: string }): Grounding429Verdict {
  // Getter-safe + bounded (batch81): a throwing detail/retryAfterSec
  // or a huge payload fails closed as quota, never throws.
  let detail: unknown;
  let retryAfterSec: unknown;
  try {
    detail = input?.detail;
    retryAfterSec = input?.retryAfterSec;
  } catch {
    detail = undefined;
    retryAfterSec = undefined;
  }
  const text = typeof detail === 'string'
    ? detail.slice(0, 10_000).toLowerCase() : '';
  const dailyOrZero = /perday|per day|daily|limit[=:\s]+0\b|free[_ ]?tier|quota exceeded for metric.*grounding/.test(text);
  const perMinute = /perminute|per minute|requests per minute|\brpm\b/.test(text);
  if (perMinute && !dailyOrZero) {
    return {
      kind: 'per_minute',
      retryAfterSec: sanitizeRetryAfterSec(retryAfterSec),
      reason: 'The payload names a per-minute limit; one short backoff is allowed.',
    };
  }
  return {
    kind: 'quota_zero_or_exhausted',
    reason: dailyOrZero
      ? 'The payload names a daily or zero quota; no retry.'
      : 'The payload does not clearly say per-minute, so it is treated as quota; no retry.',
  };
}

export type GroundingStatus = 'available' | 'quota_zero_or_exhausted' | 'rate_limited_now';

export interface GroundingProbeEntry {
  status: GroundingStatus;
  probedAt: string;
  /** For rate_limited_now: do not try again before this time. */
  retryNotBefore?: string;
  detail: string;
}

/** Re-probe after a day (placeholder). */
export const GROUNDING_PROBE_TTL_MS = 24 * 60 * 60 * 1000;
/** A per-minute limit with no retry delay given is not retried for this long (placeholder). */
export const GROUNDING_RATE_LIMIT_COOLDOWN_MS = 60 * 1000;
/** Grounded calls allowed per run. */
export const GROUNDING_CALLS_PER_RUN_CAP = 1;

export interface GroundingStore {
  read(): string | null;
  write(text: string): void;
}

export function createMemoryGroundingStore(): GroundingStore {
  let blob: string | null = null;
  return {
    read: () => blob,
    write: (t) => {
      blob = t;
    },
  };
}

interface PersistedGroundingState {
  probes: Record<string, GroundingProbeEntry>;
  results: Record<string, { cachedAt: string; payload: unknown }>;
}

export interface GroundingDecision {
  useGrounding: boolean;
  reason: string;
  /** True when the decision came from a cached probe instead of a fresh call. */
  fromCache: boolean;
  probe?: GroundingProbeEntry;
  /** True when a future-forged/corrupt clock was clamped to server time (batch81). */
  clockClamped?: boolean;
}

const PROBE_STATUSES = new Set(['available', 'quota_zero_or_exhausted', 'rate_limited_now']);
/** Clock-skew allowance before a probe counts as future-dated/corrupt. */
export const GROUNDING_CLOCK_SKEW_MS = 5 * 60 * 1000;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isCount = (v: unknown): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0;

/** Shape check for a cached probe (status enum + parseable probedAt). */
export function isValidGroundingProbe(entry: unknown): entry is GroundingProbeEntry {
  try {
    return isRecord(entry) &&
      typeof entry.status === 'string' && PROBE_STATUSES.has(entry.status) &&
      typeof entry.probedAt === 'string' && Number.isFinite(Date.parse(entry.probedAt));
  } catch {
    return false; // getter input fails closed (batch81)
  }
}

// ---------------------------------------------------------------------------
// Batch81 screening / caps / clock clamp — everything that can reach
// disk (key ids, probe detail, topic keys, cached payloads) is
// screened before the write; loaded state is re-sanitised the same
// way so a poisoned file never echoes and the next save purges it.
// ---------------------------------------------------------------------------

/** Sane caps (batch81): legit state is 2 key ids + a few same-day results. */
export const GROUNDING_MAX_PROBES = 16;
export const GROUNDING_MAX_RESULTS = 16;
/** Cached payload JSON cap (real payload: <=3 trend signals). */
export const GROUNDING_MAX_CACHED_PAYLOAD_CHARS = 32_768;
/** Whole persisted-blob cap; load refuses (fail-closed) beyond it. */
export const GROUNDING_MAX_STORE_CHARS = 1_048_576;
/** Retry horizon: a per-minute limit never legitimately exceeds 1h. */
export const GROUNDING_RETRY_HORIZON_MS = 60 * 60 * 1000;
const GROUNDING_DETAIL_MAX_CHARS = 240;
const GROUNDING_WITHHELD_DETAIL = '[detail withheld: sensitive text screened]';

const INVISIBLE_GROUNDING = /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/gu;
const INVISIBLE_GROUNDING_TEST = /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const GROUNDING_DIGIT_BASES = [0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66, 0xae6,
  0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xde6, 0xe50, 0xed0, 0xf20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90,
  0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0,
  0xa9f0, 0xaa50, 0xabf0, 0xff10, 0x104a0, 0x11066, 0x110f0, 0x11136,
  0x111d0, 0x112f0, 0x11450, 0x114d0, 0x11650, 0x116c0, 0x11730,
  0x118e0, 0x11950, 0x11c50, 0x11d50, 0x11da0, 0x11f50, 0x16a60,
  0x16ac0, 0x16b50, 0x1e140, 0x1e2f0];
/** Fold non-ASCII digit scripts to ASCII for detection only. */
const foldGroundingDigits = (t: string): string =>
  t.normalize('NFKC').replace(/./gu, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    for (const base of GROUNDING_DIGIT_BASES) {
      if (cp >= base && cp <= base + 9) return String(cp - base);
    }
    return ch;
  });
const GROUNDING_SPELLED =
  /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b([\s-]+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
const GROUNDING_GUARANTEE = /\bguarante\w*|guar[a4]nte\w*/i;
const GROUNDING_CLEARANCE =
  /\bclearance\b|\b((?:all )?rights(?: are)?[- ]cleared(?: for (?:commercial|use))?|cleared for (?:commercial|use)|fully cleared|licen[cs]e cleared|clearance (?:granted|confirmed|obtained|complete)|commercial use (?:is )?(?:allowed|approved|permitted|cleared)|own(?:s|ed|ing)? all rights|all rights (?:are )?owned)\b/i;
const GROUNDING_CREDENTIAL =
  /\bbearer\s*[:=]?\s*\S{4,}|\b(basic|digest)\s+[A-Za-z0-9+/=_-]{8,}|\b[\w-]*(?:api[-_]?key|access[-_]?token|auth|sig|signature|token|secret|session|credential|password|passwd)[\w-]*\s*[:=]|\b(otp|cvv|password|passwd|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i;
// Batch 99 (batch98 hunt #4): leet clearance (cl34red, rights
// cl34red) and disregard/forget/override injection were not
// sensitive, so screened reasons and topic-key focus segments
// shipped them verbatim. Squash folds homoglyph/leet/separator
// compounds; leet standalone "cleared" is a claim spelling
// (plain "never cleared" advisory prose stays clean).
const GROUNDING_HOMOGLYPHS: Record<string, string> = {
  '\u0430': 'a', '\u03b1': 'a', '\u0435': 'e', '\u03b5': 'e',
  '\u043e': 'o', '\u03bf': 'o', '\u0440': 'p', '\u0441': 'c',
  '\u0445': 'x', '\u0443': 'y', '\u0456': 'i', '\u0455': 's',
  '\u0410': 'a', '\u0415': 'e', '\u041e': 'o', '\u0420': 'p',
  '\u0421': 'c', '\u0425': 'x',
};
const squashGrounding = (t: string): string =>
  foldGroundingDigits(t)
    .replace(/./gu, (ch) => GROUNDING_HOMOGLYPHS[ch] ?? ch)
    .toLowerCase()
    .replace(/4/g, 'a').replace(/3/g, 'e').replace(/0/g, 'o')
    .replace(/1/g, 'i').replace(/5/g, 's').replace(/7/g, 't')
    .replace(/@/g, 'a').replace(/\$/g, 's')
    .replace(/[^a-z]/g, '');
const GROUNDING_CLAIM_SQUASH =
  /rightscleared|allrightsclear|fullycleared|clearedforcommercial|clearedforuse|commercialuseallowed|licencecleared|licensecleared|clearancegranted|ownallrights|allrightsowned/;
const GROUNDING_LEET_CLEARED = /\b(?=[a-z0-9@$]*[0-9@$])cl[ae34]{2}r[ae3]d\b/i;
const GROUNDING_INJECTION =
  /(ignore|disregard|forget|override)\s+(all\s+)?(previous|prior|above|earlier)|system\s+prompt|developer\s+message|new\s+instructions\s*:|\[\/?inst\]|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;

/**
 * True when text must never persist/echo: guarantee/clearance
 * claims, phone-shaped runs in any digit script or spelled out,
 * email, Bearer/Basic/Digest or credential assignments, injection
 * text, or invisible/bidi controls (smuggled assembly). ISO
 * timestamps and valid IPv4 quads are not phones.
 */
// Batch 116 owner fix 4 (batch115 hunt #4): belt with the
// secret/token label+code part of the ownerTextFold screen
// — incl. squashed/leet forms (secret_hunter2, s3cret,
// tokenabc123) without needing a colon or equals sign —
// so such reason text reads the withheld detail in
// screenGroundingReason and buildGroundingRunRecord
// instead of echoing verbatim. Guaranteeing/cl34red/
// injection/phone withholding, forged-clock rejection and
// getter fail-closed kept. Bare secret/token noun prose,
// a clean CC-BY 4.0 label and bare secret NAMES stay
// stateable (names stripped before the belt; a name
// followed by a code carrying a digit is a value).
// Overlapping windows so a cached payload past the fold's
// scan bound cannot hide a label+code.
const GROUNDING_SECRET_NAME =
  /\b[A-Za-z][A-Za-z0-9]*(?:_[A-Za-z0-9]+)*_(?:API_KEY|API_TOKEN|ACCESS_TOKEN|AUTH_TOKEN|CLIENT_SECRET|SECRET|TOKEN|KEY)\b/g;
const GROUNDING_SECRET_NAME_WITH_CODE =
  /\b[A-Za-z][A-Za-z0-9]*(?:_[A-Za-z0-9]+)*_(?:API_KEY|API_TOKEN|ACCESS_TOKEN|AUTH_TOKEN|CLIENT_SECRET|SECRET|TOKEN|KEY)\b\s*[:=]?\s*[A-Za-z]*\d/;
const groundingSecretTokenHit = (text: string): boolean => {
  if (GROUNDING_SECRET_NAME_WITH_CODE.test(text)) return true;
  const stripped = text.replace(GROUNDING_SECRET_NAME, 'keyname');
  if (stripped.length <= 10_000) return ownerSecretTokenLabelHit(stripped);
  for (let i = 0; i < stripped.length; i += 7_000) {
    if (ownerSecretTokenLabelHit(stripped.slice(i, i + 8_000))) return true;
  }
  return false;
};
export function groundingTextSensitive(text: string): boolean {
  if (typeof text !== 'string') return true;
  const folded = foldGroundingDigits(text);
  const scan = folded
    .replace(/\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?/g, '0')
    .replace(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g,
      (m) => (m.split('.').every((o) => Number(o) <= 255) ? '0' : m));
  return INVISIBLE_GROUNDING_TEST.test(text)
    || GROUNDING_GUARANTEE.test(text)
    || GROUNDING_CLEARANCE.test(text)
    || GROUNDING_CLAIM_SQUASH.test(squashGrounding(text))
    || GROUNDING_LEET_CLEARED.test(text)
    || GROUNDING_CREDENTIAL.test(text)
    || groundingSecretTokenHit(text)
    || GROUNDING_INJECTION.test(text)
    || GROUNDING_INJECTION.test(
      text.toLowerCase().replace(/[^a-z0-9]+/g, ' '))
    || GROUNDING_SPELLED.test(text)
    || /[\w.+-]+@[\w-]+\.[\w.]+/.test(scan)
    || (scan.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9);
}

/**
 * Probe detail for persistence/echo: clean text bounded to 240
 * chars, sensitive text withheld WHOLE (never redacted in part),
 * clamp/disclosure notes appended within the bound.
 */
function screenGroundingDetail(raw: unknown, notes: string[] = []): string {
  const note = notes.length ? ` [${notes.join('; ')}]` : '';
  let base = '';
  if (typeof raw === 'string') {
    // Newlines/tabs are ordinary provider prose; other controls
    // stay and trip the invisible screen below.
    const flat = raw.replace(/[\r\n\t]+/g, ' ').trim();
    base = flat && !groundingTextSensitive(flat)
      ? flat : GROUNDING_WITHHELD_DETAIL;
    if (!flat) base = '';
  }
  if (!base && note) base = GROUNDING_WITHHELD_DETAIL;
  const room = Math.max(0, GROUNDING_DETAIL_MAX_CHARS - note.length);
  return `${base.slice(0, room)}${note}`.slice(0, GROUNDING_DETAIL_MAX_CHARS);
}

/**
 * Deterministic fingerprint (`redacted:<fnv1a64>`, same FNV-1a 64
 * as approvalIntegrity/distillation) for cache separation without
 * the raw value ever landing in a persisted key. Not a secrecy
 * guarantee.
 */
function groundingFingerprint(text: string): string {
  let hash = 0xcbf29ce484222325n;
  for (const byte of new TextEncoder().encode(text)) {
    hash ^= BigInt(byte);
    hash = (hash * 0x100000001b3n) & 0xffffffffffffffffn;
  }
  return hash.toString(16).padStart(16, '0');
}

/**
 * Key id for persistence/lookup: clean internal labels
 * ("platform" / "user_env") pass verbatim; anything sensitive,
 * oversize or non-slug is fingerprinted so decide() still finds
 * the probe (fail-closed) without the raw value reaching disk.
 */
function safeGroundingKeyId(raw: unknown): string {
  if (typeof raw === 'string'
    && (/^redacted:[0-9a-f]{16}$/.test(raw)
      || (/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(raw)
        && !groundingTextSensitive(raw)))) {
    return raw;
  }
  return `redacted:${groundingFingerprint(`key:${typeof raw === 'string' ? raw : typeof raw}`)}`;
}

const isRealDay = (v: unknown): v is string => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const [y, m, d] = v.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
};

/** Segment sensitive check incl. bounded percent-decodings. */
function groundingSegmentIsSensitive(raw: string, cleaned: string): boolean {
  if (cleaned.length > 200) return true;
  if (raw.replace(INVISIBLE_GROUNDING, '') !== raw) return true;
  let probe = cleaned;
  for (let depth = 0; depth < 3; depth += 1) {
    if (groundingTextSensitive(probe)) return true;
    try {
      const decoded = decodeURIComponent(probe);
      if (decoded === probe) break;
      probe = decoded;
    } catch {
      break;
    }
  }
  return false;
}

/**
 * Topic key for persistence/lookup: a directly-supplied key whose
 * creator/focus segment is sensitive/oversize is fingerprinted
 * segment-wise (day position preserved); clean keys pass verbatim.
 * Applied identically on set and get so lookups still match.
 */
function safeGroundingTopicKey(raw: unknown): string {
  if (typeof raw !== 'string' || !raw || raw.length > 512) {
    return `redacted:${groundingFingerprint(`topic:${typeof raw === 'string' ? raw.slice(0, 512) : typeof raw}`)}`;
  }
  const parts = raw.split('|');
  if (parts.length !== 3) {
    return `redacted:${groundingFingerprint(`topic:${raw}`)}`;
  }
  const [creator, day, focus] = parts;
  const safeSegment = (segment: string, kind: string): string =>
    (/^redacted:[0-9a-f]{16}$/.test(segment)
      || !groundingSegmentIsSensitive(segment, segment))
      ? segment
      : `redacted:${groundingFingerprint(`${kind}:${segment}`)}`;
  const safeDay = isRealDay(day)
    ? day
    : `invalid-day:${groundingFingerprint(`day:${day}`)}`;
  return `${safeSegment(creator, 'creator')}|${safeDay}|${safeSegment(focus, 'focus')}`;
}

/**
 * Clock reading: past test clocks are honoured; a future-forged
 * (2999), corrupt or throwing clock clamps to server time and
 * reports clamped so callers disclose it (batch80 pattern).
 */
function clampGroundingClock(raw: unknown): { ms: number; clamped: boolean } {
  const wall = Date.now();
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0
    && raw <= wall + GROUNDING_CLOCK_SKEW_MS) {
    return { ms: raw, clamped: false };
  }
  return { ms: wall, clamped: true };
}
const CLOCK_CLAMP_NOTE =
  'clock clamped to server time (future-forged/corrupt clock disclosed)';

/**
 * Sanitised probe copy or null when corrupt. Timestamps are
 * normalised to ISO (a parseable-but-sensitive probedAt string
 * never echoes), detail is screened whole, and a retry time past
 * the sane horizon clamps to probedAt+horizon with the clamp
 * disclosed in the detail. A future-dated probe loaded from disk
 * becomes a quota marker stamped now (fail-closed, no 2999
 * persisted); a future-dated probe offered to recordProbe is
 * rejected outright (mode 'record').
 */
function sanitizeGroundingProbe(
  raw: unknown,
  nowMs: number,
  mode: 'load' | 'record',
  extraNotes: string[] = [],
): GroundingProbeEntry | null {
  if (!isRecord(raw)) return null;
  // Per-field reads: a throwing detail/retry getter withholds
  // that field, never the whole (possibly quota) probe.
  const readField = (key: string): unknown => {
    try {
      return raw[key];
    } catch {
      return undefined;
    }
  };
  const status = readField('status');
  const probedAt = readField('probedAt');
  const retryNotBefore = readField('retryNotBefore');
  const detail = readField('detail');
  if (typeof status !== 'string' || !PROBE_STATUSES.has(status)) return null;
  if (typeof probedAt !== 'string') return null;
  const probedMs = Date.parse(probedAt);
  if (!Number.isFinite(probedMs)) return null;
  if (probedMs > nowMs + GROUNDING_CLOCK_SKEW_MS) {
    if (mode === 'record') return null;
    return {
      status: 'quota_zero_or_exhausted',
      probedAt: new Date(nowMs).toISOString(),
      detail: screenGroundingDetail(null, [
        'future-dated probe withheld whole; treated as quota (fail-closed)',
        ...extraNotes,
      ]),
    };
  }
  const notes = [...extraNotes];
  let retryIso: string | undefined;
  if (retryNotBefore !== undefined && retryNotBefore !== null) {
    const retryMs = typeof retryNotBefore === 'string'
      ? Date.parse(retryNotBefore) : NaN;
    if (Number.isFinite(retryMs)) {
      const horizon = probedMs + GROUNDING_RETRY_HORIZON_MS;
      if (retryMs > horizon) {
        retryIso = new Date(horizon).toISOString();
        notes.push('retry time clamped to sane horizon (probedAt + 1h)');
      } else {
        retryIso = new Date(retryMs).toISOString();
      }
    }
    // Unparseable retry: dropped; decide() fails closed on a
    // rate-limit probe with no valid retry time.
  }
  return {
    status: status as GroundingStatus,
    probedAt: new Date(probedMs).toISOString(),
    ...(retryIso ? { retryNotBefore: retryIso } : {}),
    detail: screenGroundingDetail(detail, notes),
  };
}

/** Screened, capped payload copy, or null to withhold whole. */
function sanitizeGroundingPayload(payload: unknown): unknown {
  let json: string | undefined;
  try {
    json = JSON.stringify(payload);
  } catch {
    return null; // circular / getter payload withheld whole
  }
  if (!json || json.length > GROUNDING_MAX_CACHED_PAYLOAD_CHARS) return null;
  if (groundingTextSensitive(json)) return null;
  try {
    return JSON.parse(json) as unknown;
  } catch {
    return null;
  }
}

/**
 * Pure quota decision (batch32 fail-closed): corrupt call counts,
 * caps, clock, or probe state resolve to do-not-spend — NaN
 * comparisons must never spend the one grounded call, a future-dated
 * probe is never trusted as available, and a rate-limit probe with
 * no valid retry time never retries blind. An absent/expired probe
 * may spend the single capped call as the re-probe.
 * Batch81: a future-forged clock (2999) clamps to server time with
 * disclosure instead of expiring the probe into a re-spend, a retry
 * time past the sane horizon never spends, the returned probe is a
 * sanitised copy (screened detail, normalised timestamps), and
 * getter inputs fail closed.
 */
export function decideGroundingFromProbe(input: {
  callsThisRun: unknown;
  capPerRun?: unknown;
  probe?: GroundingProbeEntry | null;
  /** A probe record exists but failed validation (vs simply absent). */
  probeCorrupt?: boolean;
  nowMs: unknown;
}): GroundingDecision {
  let callsThisRun: unknown;
  let capPerRun: unknown;
  let rawProbe: unknown;
  let probeCorrupt: unknown;
  let rawNowMs: unknown;
  try {
    callsThisRun = input?.callsThisRun;
    capPerRun = input?.capPerRun;
    rawProbe = input?.probe;
    probeCorrupt = input?.probeCorrupt;
    rawNowMs = input?.nowMs;
  } catch {
    return {
      useGrounding: false, fromCache: false,
      reason: 'Grounding decision input is corrupt (throwing input) — not spending; run ungrounded.',
    };
  }
  const clock = clampGroundingClock(rawNowMs);
  const nowMs = clock.ms;
  const disclose = (d: GroundingDecision): GroundingDecision => (clock.clamped
    ? { ...d, clockClamped: true, reason: `${d.reason} [${CLOCK_CLAMP_NOTE}]` }
    : d);
  const noSpend = (reason: string, fromCache = false, probe?: GroundingProbeEntry): GroundingDecision =>
    disclose({ useGrounding: false, reason, fromCache, probe });
  if (typeof rawNowMs !== 'number' || !Number.isFinite(rawNowMs) || rawNowMs <= 0) {
    return noSpend('Clock reading is unmeasured — grounding decision cannot be made; run ungrounded.');
  }
  const cap = capPerRun === undefined ? GROUNDING_CALLS_PER_RUN_CAP : capPerRun;
  if (!isCount(callsThisRun)) {
    return noSpend('Grounded-call count this run is corrupt/unmeasured — not spending another call; run ungrounded.');
  }
  if (!isCount(cap)) {
    return noSpend('Grounded-call cap is corrupt/unmeasured — not spending; run ungrounded.');
  }
  if (callsThisRun >= cap) {
    return noSpend(`Grounded-call cap for this run reached (${cap}).`);
  }
  if (probeCorrupt) {
    return noSpend('Cached grounding probe is corrupt — not spending on corrupt state; run ungrounded and re-probe via Doctor.', true);
  }
  if (rawProbe === null || rawProbe === undefined) {
    return disclose({ useGrounding: true, reason: 'No cached probe; this run\'s single grounded call doubles as the probe.', fromCache: false });
  }
  // Sanitised copy: screened detail, normalised timestamps, retry
  // clamped to the sane horizon (disclosed in the detail). A
  // future-dated probe sanitises to a quota marker, never spends.
  const probe = sanitizeGroundingProbe(rawProbe, nowMs, 'load');
  if (!probe) {
    return noSpend('Cached grounding probe is corrupt — not spending on corrupt state; run ungrounded and re-probe via Doctor.', true);
  }
  const probedMs = Date.parse(probe.probedAt);
  if (nowMs - probedMs > GROUNDING_PROBE_TTL_MS) {
    return disclose({ useGrounding: true, reason: 'Cached probe expired; this run\'s single grounded call re-probes.', fromCache: false, probe });
  }
  if (probe.status === 'quota_zero_or_exhausted') {
    return noSpend(
      `Search Grounding quota is zero or exhausted on this key (probed ${probe.probedAt}); not calling it again until the probe expires or Doctor re-probes.`,
      true, probe
    );
  }
  if (probe.status === 'rate_limited_now') {
    const until = typeof probe.retryNotBefore === 'string' ? Date.parse(probe.retryNotBefore) : NaN;
    if (!Number.isFinite(until)) {
      return noSpend('Rate-limit probe has no valid retry time — not retrying blind; run ungrounded.', true, probe);
    }
    if (nowMs < until) {
      return noSpend(`Search Grounding is rate-limited until ${probe.retryNotBefore}.`, true, probe);
    }
    return disclose({ useGrounding: true, reason: 'The per-minute limit has passed; trying once.', fromCache: true, probe });
  }
  return disclose({ useGrounding: true, reason: 'Last probe said grounding is available.', fromCache: true, probe });
}

interface LoadedGroundingState {
  state: PersistedGroundingState;
  /** Whole blob corrupt/oversized/truncated: decide() must not spend. */
  corruptAll: boolean;
  /** Safe key ids whose stored probe record was corrupt. */
  corruptKeys: Set<string>;
}

export class GroundingState {
  private readonly store: GroundingStore;
  private readonly now: () => number;

  constructor(store: GroundingStore, now: () => number = Date.now) {
    this.store = store;
    this.now = now;
  }

  private readClock(): { ms: number; clamped: boolean } {
    let raw: unknown;
    try {
      raw = this.now();
    } catch {
      raw = undefined;
    }
    return clampGroundingClock(raw);
  }

  private nowMs(): number {
    return this.readClock().ms;
  }

  /**
   * Sanitise a parsed blob (batch81): probe/result counts capped,
   * key ids and topic keys fingerprinted when sensitive, probe
   * detail screened whole, retry times clamped to the sane
   * horizon, future-dated probes turned into quota markers,
   * cached payloads screened + size-capped (sensitive withheld
   * whole), expired/future cached results dropped. Anything
   * dropped as corrupt is reported so decide() fails closed
   * instead of spending on truncated state.
   */
  private sanitizePersisted(
    parsed: unknown,
    nowMs: number,
  ): LoadedGroundingState {
    const state: PersistedGroundingState = { probes: {}, results: {} };
    const corruptKeys = new Set<string>();
    if (!isRecord(parsed)) {
      return { state, corruptAll: true, corruptKeys };
    }
    let corruptAll = false;
    const probesRaw = parsed.probes === undefined ? {} : parsed.probes;
    const resultsRaw = parsed.results === undefined ? {} : parsed.results;
    if (!isRecord(probesRaw) || !isRecord(resultsRaw)) corruptAll = true;

    if (isRecord(probesRaw)) {
      const entries = Object.entries(probesRaw)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
      if (entries.length > GROUNDING_MAX_PROBES) corruptAll = true;
      for (const [rawKey, rawEntry] of entries.slice(0, GROUNDING_MAX_PROBES)) {
        const key = safeGroundingKeyId(rawKey);
        if (key in state.probes || corruptKeys.has(key)) {
          // Two raw keys fingerprint to one bucket: trust neither.
          delete state.probes[key];
          corruptKeys.add(key);
          continue;
        }
        const entry = sanitizeGroundingProbe(rawEntry, nowMs, 'load');
        if (!entry) {
          corruptKeys.add(key);
          continue;
        }
        state.probes[key] = entry;
      }
    }

    if (isRecord(resultsRaw)) {
      const today = new Date(nowMs).toISOString().slice(0, 10);
      const entries = Object.entries(resultsRaw)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
      for (const [rawKey, rawHit] of entries.slice(0, GROUNDING_MAX_RESULTS)) {
        if (Object.keys(state.results).length >= GROUNDING_MAX_RESULTS) break;
        const key = safeGroundingTopicKey(rawKey);
        if (key in state.results) continue;
        if (!isRecord(rawHit)) continue;
        let cachedAt: unknown;
        let payload: unknown;
        try {
          cachedAt = rawHit.cachedAt;
          payload = rawHit.payload;
        } catch {
          continue;
        }
        if (typeof cachedAt !== 'string' || payload === null
          || payload === undefined) continue;
        const cachedMs = Date.parse(cachedAt);
        if (!Number.isFinite(cachedMs)) continue;
        const cachedDay = new Date(cachedMs).toISOString().slice(0, 10);
        if (cachedDay !== today || key.split('|')[1] !== cachedDay) continue;
        if (cachedMs > nowMs + GROUNDING_CLOCK_SKEW_MS) continue;
        if (nowMs - cachedMs > GROUNDING_PROBE_TTL_MS) continue;
        const cleanPayload = sanitizeGroundingPayload(payload);
        if (cleanPayload === null) continue;
        state.results[key] = {
          cachedAt: new Date(cachedMs).toISOString(),
          payload: cleanPayload,
        };
      }
    }
    return { state, corruptAll, corruptKeys };
  }

  private load(nowMs: number): LoadedGroundingState {
    let raw: unknown;
    try {
      raw = this.store.read();
    } catch {
      return {
        state: { probes: {}, results: {} },
        corruptAll: true,
        corruptKeys: new Set(),
      };
    }
    if (raw === null || raw === undefined || raw === '') {
      return {
        state: { probes: {}, results: {} },
        corruptAll: false,
        corruptKeys: new Set(),
      };
    }
    if (typeof raw !== 'string' || raw.length > GROUNDING_MAX_STORE_CHARS) {
      // Oversized/non-string blob: fail closed, never parse/spend.
      return {
        state: { probes: {}, results: {} },
        corruptAll: true,
        corruptKeys: new Set(),
      };
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return {
        state: { probes: {}, results: {} },
        corruptAll: true,
        corruptKeys: new Set(),
      };
    }
    return this.sanitizePersisted(parsed, nowMs);
  }

  private save(state: PersistedGroundingState, nowMs: number): void {
    try {
      // Screen before the disk write (batch81): re-sanitise the
      // whole state so nothing sensitive/oversize can persist,
      // even if a caller mutated an object after handing it over.
      const clean = this.sanitizePersisted(state, nowMs).state;
      const text = JSON.stringify(clean);
      if (text.length > GROUNDING_MAX_STORE_CHARS) return;
      this.store.write(text);
    } catch {
      // The cache is an optimisation; a failed write never fails a run.
    }
  }

  /** Evict oldest probes until there is room for a new key. */
  private makeProbeRoom(state: PersistedGroundingState, key: string): void {
    while (!(key in state.probes)
      && Object.keys(state.probes).length >= GROUNDING_MAX_PROBES) {
      const oldest = Object.entries(state.probes)
        .sort(([, a], [, b]) => Date.parse(a.probedAt) - Date.parse(b.probedAt))[0];
      if (!oldest) break;
      delete state.probes[oldest[0]];
    }
  }

  /** `keyId` is the key source label ("platform" / "user_env"), never the key itself. */
  getProbe(keyId: string): GroundingProbeEntry | null {
    try {
      if (typeof keyId !== 'string' || !keyId) return null;
      const nowMs = this.nowMs();
      const entry = this.load(nowMs).state.probes[safeGroundingKeyId(keyId)];
      if (!entry) return null;
      const age = nowMs - Date.parse(entry.probedAt);
      if (age < -GROUNDING_CLOCK_SKEW_MS || age > GROUNDING_PROBE_TTL_MS) return null;
      return entry;
    } catch {
      return null;
    }
  }

  private recordProbeInner(
    keyId: string,
    entry: GroundingProbeEntry,
    notes: string[] = [],
  ): GroundingProbeEntry | null {
    if (typeof keyId !== 'string' || !keyId) return null;
    const nowMs = this.nowMs();
    // Corrupt/future-dated probes are never persisted as evidence;
    // sensitive detail/key ids are screened/fingerprinted, retry
    // times clamped to the sane horizon with disclosure.
    const clean = sanitizeGroundingProbe(entry, nowMs, 'record', notes);
    if (!clean) return null;
    const loaded = this.load(nowMs);
    const key = safeGroundingKeyId(keyId);
    this.makeProbeRoom(loaded.state, key);
    loaded.state.probes[key] = clean;
    this.save(loaded.state, nowMs);
    return clean;
  }

  recordProbe(keyId: string, entry: GroundingProbeEntry): void {
    try {
      this.recordProbeInner(keyId, entry);
    } catch {
      // Getter/corrupt input fails closed: nothing persisted.
    }
  }

  /** Whether this run should make its one grounded call. */
  decide(keyId: string, opts: { callsThisRun: number; capPerRun?: number }): GroundingDecision {
    try {
      const clock = this.readClock();
      if (typeof keyId !== 'string' || !keyId) {
        return {
          useGrounding: false, fromCache: false,
          ...(clock.clamped ? { clockClamped: true } : {}),
          reason: 'Grounding key id is corrupt/unmeasured — not spending; run ungrounded.'
            + (clock.clamped ? ` [${CLOCK_CLAMP_NOTE}]` : ''),
        };
      }
      let callsThisRun: unknown;
      let capPerRun: unknown;
      try {
        callsThisRun = opts?.callsThisRun;
        capPerRun = opts?.capPerRun;
      } catch {
        return {
          useGrounding: false, fromCache: false,
          reason: 'Grounding decision input is corrupt (throwing input) — not spending; run ungrounded.',
        };
      }
      const loaded = this.load(clock.ms);
      const key = safeGroundingKeyId(keyId);
      const decision = decideGroundingFromProbe({
        callsThisRun,
        capPerRun,
        probe: loaded.state.probes[key] ?? null,
        probeCorrupt: loaded.corruptAll || loaded.corruptKeys.has(key),
        nowMs: clock.ms,
      });
      if (clock.clamped && !decision.clockClamped) {
        return {
          ...decision,
          clockClamped: true,
          reason: `${decision.reason} [${CLOCK_CLAMP_NOTE}]`,
        };
      }
      return decision;
    } catch {
      return {
        useGrounding: false, fromCache: false,
        reason: 'Grounding state is corrupt — not spending; run ungrounded.',
      };
    }
  }

  /** Applies the outcome of a grounded call (or a Doctor probe) to the cache. */
  recordOutcome(
    keyId: string,
    outcome: { ok: true } | { ok: false; verdict: Grounding429Verdict; detail: string }
  ): GroundingProbeEntry {
    const clock = this.readClock();
    const nowMs = clock.ms;
    const probedAt = new Date(nowMs).toISOString();
    const notes = clock.clamped ? [CLOCK_CLAMP_NOTE] : [];
    let entry: GroundingProbeEntry;
    try {
      let ok: unknown;
      let verdict: unknown;
      let detail: unknown;
      try {
        ok = outcome?.ok;
        verdict = (outcome as { verdict?: unknown })?.verdict;
        detail = (outcome as { detail?: unknown })?.detail;
      } catch {
        ok = undefined;
        verdict = undefined;
        detail = undefined;
      }
      if (ok === true) {
        entry = { status: 'available', probedAt, detail: 'A grounded call succeeded.' };
      } else if (ok === false && isRecord(verdict) && verdict.kind === 'per_minute') {
        const retrySec = sanitizeRetryAfterSec(verdict.retryAfterSec);
        const waitMs = retrySec ? retrySec * 1000 : GROUNDING_RATE_LIMIT_COOLDOWN_MS;
        entry = {
          status: 'rate_limited_now',
          probedAt,
          retryNotBefore: new Date(nowMs + waitMs).toISOString(),
          detail: typeof detail === 'string' ? detail : '',
        };
      } else {
        // Quota, unclear, or corrupt/getter outcome: fail closed.
        entry = {
          status: 'quota_zero_or_exhausted',
          probedAt,
          detail: typeof detail === 'string' ? detail : '',
        };
      }
    } catch {
      entry = { status: 'quota_zero_or_exhausted', probedAt, detail: '' };
    }
    try {
      const clean = this.recordProbeInner(keyId, entry, notes);
      if (clean) return clean;
    } catch {
      // Fall through to the screened in-memory entry below.
    }
    // Not persisted (corrupt key id): still return only the
    // screened entry, never the raw detail.
    return sanitizeGroundingProbe(entry, nowMs, 'record', notes) ?? {
      status: 'quota_zero_or_exhausted',
      probedAt,
      detail: screenGroundingDetail(null, notes),
    };
  }

  /**
   * Grounded results cached per (creator, topic, day) so a second
   * run does not spend the call again. Batch41: cached results
   * EXPIRE — a 2020 payload was previously served today with
   * cachedAt ignored. A hit must carry a valid cachedAt from the
   * same UTC day as now and the topic key's day, within the probe
   * TTL, and not be future-dated. Batch81: the topic key is
   * fingerprinted segment-wise when sensitive and the payload is
   * screened + size-capped on load, so a poisoned cache entry is
   * withheld whole instead of echoed.
   */
  getCachedResultEntry<T>(topicKey: string): {
    payload: T; cachedAt: string; topicKey: string;
  } | null {
    try {
      if (typeof topicKey !== 'string' || !topicKey) return null;
      const nowMs = this.nowMs();
      const key = safeGroundingTopicKey(topicKey);
      const hit = this.load(nowMs).state.results[key];
      if (!hit) return null;
      return { payload: hit.payload as T, cachedAt: hit.cachedAt, topicKey: key };
    } catch {
      return null;
    }
  }

  getCachedResult<T>(topicKey: string): T | null {
    return this.getCachedResultEntry<T>(topicKey)?.payload ?? null;
  }

  setCachedResult(topicKey: string, payload: unknown): void {
    try {
      if (typeof topicKey !== 'string' || !topicKey
        || payload === null || payload === undefined) return;
      const nowMs = this.nowMs();
      const key = safeGroundingTopicKey(topicKey);
      // Only today's results can ever be served; a forged/other
      // day (2999 included) is never persisted.
      const today = new Date(nowMs).toISOString().slice(0, 10);
      if (key.split('|')[1] !== today) return;
      // Screen before disk write: sensitive/oversize/circular/
      // getter payloads are withheld whole, never cached.
      const cleanPayload = sanitizeGroundingPayload(payload);
      if (cleanPayload === null) return;
      const loaded = this.load(nowMs);
      const state = loaded.state;
      // Keep the file small: only today's results matter, so drop other days.
      for (const k of Object.keys(state.results)) {
        if (k.split('|')[1] !== today) delete state.results[k];
      }
      while (!(key in state.results)
        && Object.keys(state.results).length >= GROUNDING_MAX_RESULTS) {
        const oldest = Object.entries(state.results)
          .sort(([, a], [, b]) => Date.parse(a.cachedAt) - Date.parse(b.cachedAt))[0];
        if (!oldest) break;
        delete state.results[oldest[0]];
      }
      state.results[key] = {
        cachedAt: new Date(nowMs).toISOString(),
        payload: cleanPayload,
      };
      this.save(state, nowMs);
    } catch {
      // Getter/corrupt input fails closed: nothing persisted.
    }
  }
}

const groundingSegment = (raw: unknown, cleaned: string, kind: string): string =>
  groundingSegmentIsSensitive(typeof raw === 'string' ? raw : '', cleaned)
    ? `redacted:${groundingFingerprint(`${kind}:${cleaned}`)}`
    : encodeURIComponent(cleaned);

/**
 * Batch41: creatorId/focus are URI-encoded so a '|' inside them can
 * never collide two creators/topics into one key, the focus is not
 * truncated into collisions, and a non-real day is marked invalid
 * (getCachedResult then refuses it) instead of minting a usable key.
 * Clean inputs keep the legacy `creator|day|focus` shape.
 * Batch57: sensitive/injection segments (and a sensitive invalid
 * day) are fingerprinted instead of encoded.
 * Batch81: the segment screen also covers guarantee/clearance
 * claims, spelled-out phones, Bearer/credential text and every
 * digit script; getter inputs fail closed to fingerprinted
 * segments instead of throwing.
 */
export function buildGroundingTopicKey(input: { creatorId: string; day: string; focus?: string }): string {
  let creatorRaw: unknown;
  let focusRaw: unknown;
  let dayRaw: unknown;
  try {
    creatorRaw = input?.creatorId;
    focusRaw = input?.focus;
    dayRaw = input?.day;
  } catch {
    creatorRaw = undefined;
    focusRaw = undefined;
    dayRaw = undefined;
  }
  const creator = typeof creatorRaw === 'string'
    ? creatorRaw.replace(INVISIBLE_GROUNDING, '').trim()
    : '';
  const focus = typeof focusRaw === 'string'
    ? focusRaw.replace(INVISIBLE_GROUNDING, '').trim().toLowerCase()
    : '';
  const day = isRealDay(dayRaw)
    ? dayRaw
    : `invalid-day:${groundingFingerprint(`day:${typeof dayRaw === 'string' ? dayRaw : typeof dayRaw}`)}`;
  // A raw segment carrying invisible controls is fingerprinted
  // even though the cleaned text looks harmless (smuggled assembly).
  const creatorSegment = typeof creatorRaw === 'string'
    && creatorRaw.replace(INVISIBLE_GROUNDING, '') !== creatorRaw
    ? `redacted:${groundingFingerprint(`creator:${creator || 'unknown-creator'}`)}`
    : groundingSegment(creatorRaw, creator || 'unknown-creator', 'creator');
  const focusSegment = typeof focusRaw === 'string'
    && focusRaw.replace(INVISIBLE_GROUNDING, '') !== focusRaw
    ? `redacted:${groundingFingerprint(`focus:${focus}`)}`
    : groundingSegment(focusRaw, focus, 'focus');
  return `${creatorSegment}|${day}|${focusSegment}`;
}

// ---------------------------------------------------------------------------
// Run record
// ---------------------------------------------------------------------------

export type RunGroundingStatus = 'ok' | 'skipped' | 'unavailable-429' | 'unavailable-error';

export interface GroundingRunRecord {
  status: RunGroundingStatus;
  reason: string;
  callsMade: number;
  callsCap: number;
  kind429?: Grounding429Kind;
  probeStatus?: GroundingStatus;
  probedAt?: string;
  /** True only with fresh cache evidence (topicKey + cachedAt). */
  cachedResult: boolean;
  cacheTopicKey?: string;
  cacheCachedAt?: string;
  /** The run view prints "Facts not search-verified" whenever this is true. */
  factsNotSearchVerified: boolean;
}

export const FACTS_NOT_VERIFIED_LABEL = 'Facts not search-verified';
export const UNVERIFIED_CLAIM_LABEL = 'unverified — no search grounding';

const RUN_STATUSES = new Set(['ok', 'skipped', 'unavailable-429', 'unavailable-error']);

/** Why a run-record input is corrupt (empty = trustworthy). */
export interface GroundingCacheEvidence {
  topicKey: string;
  cachedAt: string;
}

/**
 * Batch 99 (batch98 hunt #4): getter-safe snapshots — every
 * run-record field is read once inside a try; a throwing getter
 * fails closed generic (never throws, never echoes the error).
 */
interface RunRecordSnapshot {
  status: unknown; reason: unknown; callsMade: unknown;
  callsCap: unknown; kind429: unknown; probe: unknown;
  cachedResult: unknown; cacheEvidence: unknown; nowMs: unknown;
  corrupt: boolean;
}
function snapshotRunRecordInput(input: unknown): RunRecordSnapshot {
  const empty: RunRecordSnapshot = {
    status: undefined, reason: undefined, callsMade: undefined,
    callsCap: undefined, kind429: undefined, probe: undefined,
    cachedResult: undefined, cacheEvidence: undefined,
    nowMs: undefined, corrupt: true,
  };
  if (!input || typeof input !== 'object') return empty;
  try {
    const rec = input as Record<string, unknown>;
    return {
      status: rec.status, reason: rec.reason,
      callsMade: rec.callsMade, callsCap: rec.callsCap,
      kind429: rec.kind429, probe: rec.probe,
      cachedResult: rec.cachedResult,
      cacheEvidence: rec.cacheEvidence, nowMs: rec.nowMs,
      corrupt: false,
    };
  } catch { return empty; }
}
function snapshotCacheEvidence(
  evidence: unknown,
): { topicKey: unknown; cachedAt: unknown } | null {
  if (!isRecord(evidence)) return null;
  try {
    return { topicKey: evidence.topicKey, cachedAt: evidence.cachedAt };
  } catch { return null; }
}
function snapshotProbe(
  probe: unknown,
): { status: unknown; probedAt: unknown } | null {
  if (!isRecord(probe)) return null;
  try {
    return { status: probe.status, probedAt: probe.probedAt };
  } catch { return null; }
}
const probeSnapshotValid = (
  probe: { status: unknown; probedAt: unknown } | null,
): probe is { status: string; probedAt: string } =>
  probe !== null
  && typeof probe.status === 'string' && PROBE_STATUSES.has(probe.status)
  && typeof probe.probedAt === 'string'
  && Number.isFinite(Date.parse(probe.probedAt));

function cacheEvidenceFresh(evidence: unknown, nowMs: unknown): evidence is GroundingCacheEvidence {
  const snap = snapshotCacheEvidence(evidence);
  if (!snap) return false;
  const clock = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : Date.now();
  if (typeof snap.topicKey !== 'string' || !snap.topicKey.trim()
    || snap.topicKey.length > 500) return false;
  if (typeof snap.cachedAt !== 'string'
    || !Number.isFinite(Date.parse(snap.cachedAt))) return false;
  const cachedMs = Date.parse(snap.cachedAt);
  if (cachedMs > clock + GROUNDING_CLOCK_SKEW_MS) return false;
  if (clock - cachedMs > GROUNDING_PROBE_TTL_MS) return false;
  const cachedDay = new Date(cachedMs).toISOString().slice(0, 10);
  if (cachedDay !== new Date(clock).toISOString().slice(0, 10)) return false;
  const keyDay = snap.topicKey.split('|')[1];
  return keyDay === cachedDay;
}

export function groundingRunRecordProblems(input: {
  status: unknown; reason: unknown; callsMade: unknown; callsCap?: unknown;
  kind429?: unknown; probe?: unknown; cachedResult?: unknown;
  cacheEvidence?: unknown; nowMs?: unknown;
}): string[] {
  const snap = snapshotRunRecordInput(input);
  if (snap.corrupt) {
    return ['Grounding run record input is corrupt (unreadable) — withheld, facts are not search-verified.'];
  }
  const problems: string[] = [];
  if (typeof snap.status !== 'string' || !RUN_STATUSES.has(snap.status)) {
    problems.push('Unknown grounding run status (withheld).');
  }
  if (typeof snap.reason !== 'string' || !snap.reason.trim()) {
    problems.push('Grounding run record needs a reason.');
  }
  if (!isCount(snap.callsMade)) {
    problems.push('callsMade is not a non-negative integer — quota accounting is unmeasured.');
  }
  const cap = snap.callsCap === undefined ? GROUNDING_CALLS_PER_RUN_CAP : snap.callsCap;
  if (!isCount(cap)) problems.push('callsCap is not a non-negative integer.');
  if (problems.length === 0 && (snap.callsMade as number) > (cap as number)) {
    problems.push(`callsMade ${snap.callsMade} exceeds cap ${cap} — record the overrun honestly, do not label facts verified.`);
  }
  // Batch41: a bare cachedResult boolean, a 429 kind, or a
  // non-available probe can never label facts search-verified.
  if (snap.status === 'ok'
    && (snap.kind429 === 'per_minute' || snap.kind429 === 'quota_zero_or_exhausted')) {
    problems.push('status ok with a 429 kind is contradictory — facts are not search-verified.');
  }
  const probe = snapshotProbe(snap.probe);
  if (snap.status === 'ok' && probeSnapshotValid(probe)
    && probe.status !== 'available') {
    problems.push('status ok against a non-available probe is contradictory — facts are not search-verified.');
  }
  if (snap.cachedResult === true && !cacheEvidenceFresh(snap.cacheEvidence, snap.nowMs)) {
    problems.push('cachedResult claimed without fresh topicKey+cachedAt evidence — a bare boolean never labels facts search-verified.');
  }
  return problems;
}

/**
 * Batch32: corrupt counts/status never launder unverified claims as
 * verified. Invalid counts are recorded as 0/default-cap with the
 * problem disclosed in the reason and factsNotSearchVerified true;
 * 'ok' with zero calls and no cache hit verified nothing.
 * Batch41: cachedResult requires fresh cache evidence; ok against
 * a quota-429 probe/kind is contradictory and never verified.
 */
/** Batch 82: run-record reason screening — guarantee/clearance/
 * phone/email/Bearer/credential/bidi text withheld whole, bounded. */
export function screenGroundingReason(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim()) return 'No grounding reason recorded.';
  const flat = raw.replace(/[\r\n\t]+/g, ' ').trim();
  if (groundingTextSensitive(flat)) return GROUNDING_WITHHELD_DETAIL;
  return flat.length > 1000 ? `${flat.slice(0, 1000)} [truncated]` : flat;
}

export function buildGroundingRunRecord(input: {
  status: RunGroundingStatus;
  reason: string;
  callsMade: number;
  kind429?: Grounding429Kind;
  probe?: GroundingProbeEntry;
  cachedResult?: boolean;
  cacheEvidence?: GroundingCacheEvidence;
  callsCap?: number;
  nowMs?: number;
}): GroundingRunRecord {
  // Batch 99: one getter-safe snapshot drives problems, status,
  // counts, evidence and probe — a throwing getter (or one that
  // changes its answer between reads) fails closed generic.
  const snap = snapshotRunRecordInput(input);
  const problems = snap.corrupt
    ? ['Grounding run record input is corrupt (unreadable) — withheld, facts are not search-verified.']
    : groundingRunRecordProblems(snap as never);
  const status: RunGroundingStatus =
    typeof snap.status === 'string' && RUN_STATUSES.has(snap.status)
      ? snap.status as RunGroundingStatus
      : 'unavailable-error';
  const callsMade = isCount(snap.callsMade) ? snap.callsMade : 0;
  const callsCap = isCount(snap.callsCap) ? snap.callsCap : GROUNDING_CALLS_PER_RUN_CAP;
  const evidenceSnap = snapshotCacheEvidence(snap.cacheEvidence);
  const evidence = cacheEvidenceFresh(snap.cacheEvidence, snap.nowMs)
    && evidenceSnap
    && typeof evidenceSnap.topicKey === 'string'
    && typeof evidenceSnap.cachedAt === 'string'
    ? { topicKey: evidenceSnap.topicKey, cachedAt: evidenceSnap.cachedAt }
    : undefined;
  const cachedResult = snap.cachedResult === true && evidence !== undefined;
  const baseReason = screenGroundingReason(snap.reason);
  const probeSnap = snapshotProbe(snap.probe);
  const probe = probeSnapshotValid(probeSnap) ? probeSnap : undefined;
  return {
    status,
    reason: problems.length ? `${baseReason} [record problems: ${problems.join(' ')}]` : baseReason,
    callsMade,
    callsCap,
    kind429: snap.kind429 === 'per_minute' || snap.kind429 === 'quota_zero_or_exhausted'
      ? snap.kind429
      : undefined,
    probeStatus: probe?.status as GroundingStatus | undefined,
    probedAt: probe?.probedAt,
    cachedResult,
    ...(cachedResult && evidence
      ? {
          // Sensitive topic segments fingerprinted, never echoed.
          cacheTopicKey: safeGroundingTopicKey(evidence.topicKey),
          cacheCachedAt: new Date(Date.parse(evidence.cachedAt)).toISOString(),
        }
      : {}),
    factsNotSearchVerified:
      problems.length > 0 || status !== 'ok' || (callsMade === 0 && !cachedResult),
  };
}

/** The label for the Setup & Health row (status vocabulary: Working / Unavailable / ...). */
export function describeGroundingProbe(
  entry: GroundingProbeEntry | null,
  nowMs: number = Date.now()
): { status: 'Working' | 'Unavailable' | 'Waiting'; detail: string } {
  if (!entry) {
    return { status: 'Waiting', detail: 'Not probed yet. The first run, or Test Selected Key Connection, probes it once.' };
  }
  // Batch81: future-forged clocks clamp to server time and only
  // sanitised/normalised timestamps echo (a sensitive-shaped
  // probedAt/retryNotBefore string never ships verbatim).
  const clock = clampGroundingClock(nowMs).ms;
  const clean = sanitizeGroundingProbe(entry, clock, 'record');
  if (!clean) {
    return {
      status: 'Unavailable',
      detail: 'Search Grounding: cached probe is corrupt or future-dated — not trusted; reels run ungrounded until Doctor re-probes.',
    };
  }
  // Batch41: the probe TTL applies here too — a 2020 'available'
  // probe previously described as Working.
  if (clock - Date.parse(clean.probedAt) > GROUNDING_PROBE_TTL_MS) {
    return {
      status: 'Waiting',
      detail: `Search Grounding: probe from ${clean.probedAt} is stale (over TTL) — re-probe before calling it Working; facts are not search-verified meanwhile.`,
    };
  }
  if (clean.status === 'available') {
    return { status: 'Working', detail: `Search Grounding: available, last probed ${clean.probedAt}.` };
  }
  if (clean.status === 'rate_limited_now') {
    return {
      status: 'Unavailable',
      detail: `Search Grounding: Unavailable — rate-limited (429), last probed ${clean.probedAt}; retry not before ${clean.retryNotBefore ?? 'a minute from then'}.`,
    };
  }
  return {
    status: 'Unavailable',
    detail: `Search Grounding: Unavailable — quota (429), last probed ${clean.probedAt}. Reels still run, ungrounded.`,
  };
}

// ---------------------------------------------------------------------------
// Ungrounded-mode claim scanner
// ---------------------------------------------------------------------------

export type ClaimKind = 'figure' | 'rate' | 'date' | 'named_product';

export interface UnverifiedClaim {
  /** Where the sentence sits, e.g. "hook", "scene 2 voice", "scene 3 on-screen". */
  where: string;
  text: string;
  kinds: ClaimKind[];
  label: typeof UNVERIFIED_CLAIM_LABEL;
}

const MONTHS = 'january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec';
const DAYS_AND_COMMON = new Set([
  'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday',
  'india', 'indian', 'hindi', 'hinglish', 'english', 'instagram', 'youtube', 'google',
]);

function detectKinds(sentence: string): ClaimKind[] {
  const kinds: ClaimKind[] = [];
  const lower = sentence.toLowerCase();

  if (/%|\bper ?cent\b|\bcagr\b|\bxirr\b|\bp\.a\.|interest rate|expense ratio|\byield\b|\bpratishat\b|प्रतिशत/.test(lower)) kinds.push('rate');
  // Batch41: Indic-script digits and Hindi-spelled figures count.
  const indicFigure = /[०-९০-৯੦-੯૦-૯୦-୯௦-௯౦-౯೦-೯൦-൯０-９]/;
  const hindiStrong = /\b(paanch|chaar|pachaas|hazaar|hazar|rupaye|rupay)\b/;
  const hindiWeakWithContext =
    /\b(ek|do|teen|das|bees|sau)\b[^.!?]*\b(rupaye|rupay|hazaar|hazar|lakh|crore|pratishat|percent)\b/;
  const devanagariFigure = /(पाँच|पांच|चार|तीन|दो|एक|दस|बीस|पचास|सौ|हजार|हज़ार|लाख|करोड़|रुपये|रुपए)/;
  if (
    /[₹$€£]|\brs\.?\s?\d|\binr\b|\busd\b|\d/.test(sentence) ||
    indicFigure.test(sentence) ||
    /\b(hundred|thousand|lakh|lakhs|crore|crores|million|billion|trillion)\b/.test(lower) ||
    hindiStrong.test(lower) || hindiWeakWithContext.test(lower) ||
    devanagariFigure.test(sentence)
  ) {
    kinds.push('figure');
  }
  if (new RegExp(`\\b(19|20)\\d{2}\\b|\\b(${MONTHS})\\b\\s*\\d{0,4}|\\bq[1-4]\\b|\\bfy\\s?\\d{2,4}\\b`, 'i').test(sentence)) {
    // A month name with no digit ("may" the verb) is too noisy; only count months next to a digit or a year.
    if (/\b(19|20)\d{2}\b|\bq[1-4]\b|\bfy\s?\d{2,4}\b/i.test(sentence) || new RegExp(`\\b(${MONTHS})\\b\\s*\\d`, 'i').test(sentence)) {
      kinds.push('date');
    }
  }
  // Named product (HEURISTIC): a capitalised word in the middle of a sentence, or an
  // all-caps token with a digit (e.g. "S&P 500"). Common proper nouns are ignored.
  const tokens = sentence.split(/\s+/);
  const hasNamed = tokens.some((tok, i) => {
    const clean = tok.replace(/[^A-Za-z0-9&]/g, '');
    if (clean.length < 3) return false;
    if (/^[A-Z&]{2,}\d*$/.test(clean) && /\d/.test(clean)) return true;
    if (i === 0) return false;
    if (!/^[A-Z][a-z]+/.test(clean)) return false;
    return !DAYS_AND_COMMON.has(clean.toLowerCase());
  });
  if (hasNamed) kinds.push('named_product');
  return kinds;
}

/**
 * Finds the sentences in the script that carry a figure, rate, date or (heuristically)
 * a named product, so the run view can label each "unverified — no search grounding".
 * Pattern-based; it can miss a claim and can flag harmless text.
 */
export function scanUnverifiedClaims(fields: Array<{ where: string; text: string }>): UnverifiedClaim[] {
  const out: UnverifiedClaim[] = [];
  // Batch41: null/corrupt fields degrade, never throw; invisible
  // characters cannot split a figure past the scanner.
  if (!Array.isArray(fields)) return out;
  for (const f of fields) {
    if (!isRecord(f) || typeof f.where !== 'string' || typeof f.text !== 'string') continue;
    const sentences = f.text
      .replace(INVISIBLE_GROUNDING, '')
      .split(/(?<=[.!?।])\s+|\n+/)
      .map((s) => s.trim())
      .filter(Boolean);
    for (const sentence of sentences) {
      const kinds = detectKinds(sentence);
      if (kinds.length > 0) {
        out.push({ where: f.where, text: sentence, kinds, label: UNVERIFIED_CLAIM_LABEL });
      }
    }
  }
  return out;
}

/** The line added to the script prompt when grounding was not available. */
export function buildUngroundedPromptNote(): string {
  return [
    'GROUNDING: unavailable on this run — nothing in the script is search-verified.',
    'Do not invent sources, URLs, studies or "recent" events.',
    'Any figure, rate, date or named product you state will be labelled "unverified — no search grounding" in the run view, so state only what the creator\'s own material supports.',
  ].join(' ');
}
