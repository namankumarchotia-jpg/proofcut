/**
 * Approval integrity — hash-binding for human approval gates.
 *
 * Problem this closes: approval used to be a bare status flag. A reel
 * could be approved, then edited (targeted edit, version restore,
 * beat-sync/music swap, karaoke style, thumbnail choice, upload-reel
 * copy edit) and still read "approved", so what got posted/scheduled
 * was never what a human approved. Agency clips had the same hole one
 * level up: the linked upload reel could be edited — or even approved
 * directly through the generic upload-reel endpoint — bypassing the
 * internal-then-client two-stage gate entirely.
 *
 * Mechanism: at approval time the server stores a deterministic
 * content fingerprint of exactly what was approved. Any later content
 * edit changes the fingerprint, which (a) resets approval back to
 * pending at edit time, and (b) is re-verified at posted/schedule/
 * client-approval time as a second line of defence.
 *
 * The fingerprint is FNV-1a 64-bit over a canonical JSON form. It is
 * tamper-evidence inside the app (detecting edits after approval),
 * not a cryptographic signature against someone with write access to
 * the workspace files — that boundary is stated plainly, not oversold.
 *
 * Legacy records approved before this existed have no stored
 * fingerprint ("unbound_legacy"). They are not silently trusted
 * forever: the first posted/schedule action binds the current
 * fingerprint (trust-on-first-use, audit-logged by the caller), and
 * any content edit still resets their approval because the edit-time
 * check compares before/after content, not the stored value.
 *
 * Batch 27 fingerprint v2 migration (batch-26 probe): the legacy
 * stableStringify maps NaN, Infinity, -Infinity and null to the
 * identical token, -0 to 0, and undefined to a missing key — a scene
 * whose durationSec corrupts to NaN kept the fingerprint of
 * durationSec: null, so approval binding could not see the
 * corruption. New approvals bind kind 'reel_run_v2' (likewise
 * 'upload_reel_v2' / 'agency_clip_v2') over strictStableStringify,
 * which distinguishes NaN/Infinity/-Infinity/-0/undefined/missing
 * and throws on circular/function/symbol/bigint/non-plain values.
 * Stored legacy fingerprints are dual-verified ONCE against the
 * legacy canonical form and then re-bound to v2 by the caller
 * (verify*ApprovalBinding below) — but only when the current content
 * passes auditFingerprintSafety. A legacy approval whose content
 * holds values the legacy form collapses must NOT silently pass or
 * re-bind: the legacy match cannot prove the approved content is
 * this content, so it fails closed and needs fresh human approval.
 * The legacy stringify/fingerprint functions are retained solely for
 * that one-time dual-verify (and editPlan's separate plan hash);
 * nothing new may bind approval with them.
 */
import type {
  AgencyClientRecord,
  AgencyClipDraftRecord,
  ReelApprovalStatus,
  ReelRun,
  UploadReelRecord,
} from '../types/studio';
import {
  checkAuthorization,
  decideAgencyClip,
  type AgencyDecisionAction,
  type AgencyDecisionActor,
} from './agencyClients';
import {
  ownerClaimLabelUnsafe, ownerDigitPhoneHit,
} from './ownerTextFold';

// ── Canonical form + fingerprint ────────────────────────────────────

/**
 * LEGACY deterministic JSON: object keys sorted, undefined dropped,
 * NaN/Infinity/-Infinity collapsed to null, -0 collapsed to 0.
 * Retained only for one-time dual-verify of pre-v2 stored approvals
 * and editPlan's plan hash. Do NOT bind new approvals with this.
 */
/**
 * Batch 91 (batch90 hunt #1): content bounds + key redaction.
 * Unbounded recursion RangeErrored on 20k-deep content, and audit
 * paths / strict-form throws echoed object keys verbatim — a key
 * like "guaranteed <phone>" leaked into errors and audit output.
 * Depth/node bounds fail closed with generic messages, and any
 * key that is not a plain identifier (or carries a sensitive /
 * guarantee / clearance / injection pattern, digit-folded and
 * separator-folded) is redacted from paths and errors. The
 * fingerprint itself still binds the real key bytes; only the
 * human-facing path/error surface is redacted.
 */
const MAX_CONTENT_DEPTH = 64;
const MAX_CONTENT_NODES = 200_000;
const INVISIBLE_KEY =
  /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const KEY_DIGIT_BASES = [0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66,
  0xae6, 0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xde6, 0xe50, 0xed0,
  0xf20, 0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80,
  0x1a90, 0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900,
  0xa9d0, 0xa9f0, 0xaa50, 0xabf0, 0xff10, 0x104a0, 0x11066,
  0x110f0, 0x11136, 0x111d0, 0x112f0, 0x11450, 0x114d0, 0x11650,
  0x116c0, 0x11730, 0x118e0, 0x11950, 0x11c50, 0x11d50, 0x11da0,
  0x11f50, 0x16a60, 0x16ac0, 0x16b50, 0x1e140, 0x1e2f0];
const foldKeyDigits = (t: string): string =>
  t.normalize('NFKC').replace(/./gu, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    for (const base of KEY_DIGIT_BASES) {
      if (cp >= base && cp <= base + 9) return String(cp - base);
    }
    return ch;
  });
const SPELLED_KEY =
  /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b([\s_-]+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
function keyTainted(key: string): boolean {
  // Batch 111 (batch110 hunt #2): the local screen missed
  // secret/token label+code incl. squashed/leet identifier keys
  // (secret_hunter2_drains_cash, s3cret_..., tokenabc123_...),
  // leet clearance (cl34red_...), disregard/forget/override
  // injection keys and spelled-phone underscore keys, so
  // auditFingerprintSafety echoed them in unsafePaths. Belt the
  // owner fold; bare secret/token noun keys (secretIngredient,
  // tokenCount, clearedDesk) stay plain identifiers.
  if (ownerClaimLabelUnsafe(key) || ownerDigitPhoneHit(key)) return true;
  const folded = foldKeyDigits(key).replace(/[-_]+/g, ' ');
  return INVISIBLE_KEY.test(key)
    || /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || SPELLED_KEY.test(key) || SPELLED_KEY.test(folded)
    || /\b(otp|cvv|password|passwd|api key|aadhaar|aadhar|pan card|account number|card number|bearer)\b/i.test(folded)
    || /guarantee[ds]?|guar[a4]nteed|gu[a4]r[a4]ntee/i.test(folded)
    || /\b(all rights cleared|rights cleared|rights clear|clearance granted|cleared for (commercial|use)|fully cleared|licen[cs]e cleared)\b/i.test(folded)
    || /ignore (all )?(previous|prior|above)|system prompt|developer message/i.test(folded);
}
/** Path segment for a key: plain identifiers pass, anything else
 *  (or tainted) is withheld — never echoed. */
function pathSegment(parent: string, key: string, isArrayIndex: boolean): string {
  if (isArrayIndex) return `${parent}[${key}]`;
  if (/^[A-Za-z_$][A-Za-z0-9_$]{0,63}$/.test(key) && !keyTainted(key)) {
    return `${parent}.${key}`;
  }
  return `${parent}[key withheld]`;
}
/** Redact a caller-supplied audit path that carries tainted text. */
function redactAuditPath(path: string): string {
  return keyTainted(path) || INVISIBLE_KEY.test(path) || path.length > 500
    ? '$[path withheld]' : path;
}

/** Batch 111: getter-safe snapshot read; throwing getter = corrupt. */
const safeField = (
  src: unknown, key: string,
): { value: unknown; threw: boolean } => {
  try {
    return {
      value: src && typeof src === 'object'
        ? (src as Record<string, unknown>)[key] : undefined,
      threw: false,
    };
  } catch {
    return { value: undefined, threw: true };
  }
};
const safeRead = (src: unknown, key: string): unknown =>
  safeField(src, key).value;
/**
 * Approvable-content field snapshot: a throwing getter reads as
 * NaN, which auditFingerprintSafety reports corrupt — approval
 * can never bind content it could not read, and the getter's
 * message is never echoed.
 */
const snapField = (src: unknown, key: string): unknown => {
  const f = safeField(src, key);
  return f.threw ? Number.NaN : f.value;
};
/** Snapshot the named fields of a record getter-safely. */
function snapRecord(
  src: unknown, fields: readonly string[],
): Record<string, unknown> | null {
  if (!src || typeof src !== 'object' || Array.isArray(src)) return null;
  const out: Record<string, unknown> = {};
  for (const f of fields) out[f] = snapField(src, f);
  return out;
}
/**
 * Getter-safe shallow copy preserving every own key (extra keys
 * stay fingerprint-bound); unreadable keys/fields read NaN.
 */
function snapObjectCopy(src: unknown): unknown {
  if (!src || typeof src !== 'object' || Array.isArray(src)) return src;
  try {
    const keys = Object.keys(src as Record<string, unknown>);
    if (keys.length > 100) return Number.NaN;
    const out: Record<string, unknown> = {};
    for (const k of keys) out[k] = snapField(src, k);
    return out;
  } catch {
    return Number.NaN;
  }
}
/** Snapshot an array's elements getter-safely (bounded read). */
function snapArray(v: unknown, bound: number): unknown[] | null {
  try {
    if (!Array.isArray(v)) return null;
    const len = v.length;
    if (typeof len !== 'number' || !Number.isInteger(len) || len < 0) {
      return null;
    }
    const out: unknown[] = [];
    for (let i = 0; i < Math.min(len, bound); i++) {
      try {
        out.push(v[i]);
      } catch {
        out.push(Number.NaN);
      }
    }
    if (len > bound) out.push(Number.NaN);
    return out;
  } catch {
    return null;
  }
}

export function stableStringify(value: unknown): string {
  let nodes = 0;
  const enc = (v: unknown, depth: number): string => {
    if (++nodes > MAX_CONTENT_NODES || depth > MAX_CONTENT_DEPTH) {
      throw new Error('stableStringify: content too deep/large to fingerprint');
    }
    if (v === null || typeof v !== 'object') {
      return JSON.stringify(v) ?? 'null';
    }
    if (Array.isArray(v)) {
      return `[${v.map((item) => enc(item, depth + 1)).join(',')}]`;
    }
    const entries = Object.entries(v as Record<string, unknown>)
      .filter(([, item]) => item !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries
      .map(([k, item]) => `${JSON.stringify(k)}:${enc(item, depth + 1)}`)
      .join(',')}}`;
  };
  try {
    return enc(value, 0);
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('stableStringify:')) throw err;
    throw new Error('stableStringify: content cannot be fingerprinted (key/value withheld)');
  }
}

const FNV_OFFSET = 0xcbf29ce484222325n;
const FNV_PRIME = 0x100000001b3n;
const MASK_64 = (1n << 64n) - 1n;

function fnv1a64Hex(canonical: string): string {
  const bytes = new TextEncoder().encode(canonical);
  let hash = FNV_OFFSET;
  for (const byte of bytes) {
    hash ^= BigInt(byte);
    hash = (hash * FNV_PRIME) & MASK_64;
  }
  return hash.toString(16).padStart(16, '0');
}

/**
 * LEGACY FNV-1a 64-bit fingerprint over the legacy canonical form,
 * as 16 hex chars. Dual-verify / editPlan only — see stableStringify.
 */
export function contentFingerprint(value: unknown): string {
  return fnv1a64Hex(stableStringify(value));
}

function isPlainObject(value: object): boolean {
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/**
 * Strict canonical form for fingerprint v2. Distinguishes NaN,
 * Infinity, -Infinity, -0, 0, null, undefined and missing keys
 * (undefined object values are retained, array holes read as
 * undefined). Special values use unquoted #-tags, so they can never
 * collide with a literal string like "__NaN__" or "#NaN" (strings are
 * always JSON-quoted). Throws on circular structures and on
 * function/symbol/bigint/non-plain-object values instead of
 * collapsing them to a token another state also produces.
 */
export function strictStableStringify(value: unknown): string {
  const seen = new Set<object>();
  let nodes = 0;
  const enc = (v: unknown, depth: number): string => {
    // Batch 91: bounded — 20k-deep content previously RangeErrored
    // the strict form (and the audit) instead of failing closed.
    if (++nodes > MAX_CONTENT_NODES || depth > MAX_CONTENT_DEPTH) {
      throw new Error('strictStableStringify: content too deep/large to fingerprint');
    }
    if (v === undefined) return '#undefined';
    if (v === null) return 'null';
    if (typeof v === 'number') {
      if (Number.isNaN(v)) return '#NaN';
      if (v === Infinity) return '#Infinity';
      if (v === -Infinity) return '#-Infinity';
      if (Object.is(v, -0)) return '#-0';
      return JSON.stringify(v);
    }
    if (typeof v === 'string' || typeof v === 'boolean') return JSON.stringify(v);
    if (typeof v === 'object') {
      if (seen.has(v)) {
        throw new Error('strictStableStringify: circular structure cannot be fingerprinted');
      }
      if (!Array.isArray(v) && !isPlainObject(v)) {
        // Batch 91: no constructor/key echo in errors.
        throw new Error('strictStableStringify: non-plain object cannot be fingerprinted');
      }
      // Batch 39: hidden properties were fingerprint-invisible —
      // symbol-keyed, non-enumerable, accessor and array-extra
      // properties collided with content lacking them, so approval
      // could bind content it never saw. They throw here (and read
      // corrupt in auditFingerprintSafety), never silently drop.
      if (Object.getOwnPropertySymbols(v).length > 0) {
        throw new Error('strictStableStringify: symbol-keyed properties cannot be fingerprinted');
      }
      for (const [k, desc] of Object.entries(Object.getOwnPropertyDescriptors(v))) {
        if (Array.isArray(v) && k === 'length') continue;
        if (!desc.enumerable) {
          throw new Error('strictStableStringify: non-enumerable property (key withheld) cannot be fingerprinted');
        }
        if (desc.get || desc.set) {
          throw new Error('strictStableStringify: accessor property (key withheld) cannot be fingerprinted');
        }
        if (Array.isArray(v) && !/^(0|[1-9]\d*)$/.test(k)) {
          throw new Error('strictStableStringify: array extra property (key withheld) cannot be fingerprinted');
        }
      }
      seen.add(v);
      try {
        if (Array.isArray(v)) {
          return `[${Array.from({ length: v.length }, (_, i) => enc(v[i], depth + 1)).join(',')}]`;
        }
        const keys = Object.keys(v as Record<string, unknown>).sort();
        return `{${keys
          .map((k) => `${JSON.stringify(k)}:${enc((v as Record<string, unknown>)[k], depth + 1)}`)
          .join(',')}}`;
      } finally {
        seen.delete(v);
      }
    }
    throw new Error(`strictStableStringify: ${typeof v} cannot be fingerprinted`);
  };
  try {
    return enc(value, 0);
  } catch (err) {
    // Getter/proxy throws must not echo their message (batch 91).
    if (err instanceof Error && err.message.startsWith('strictStableStringify:')) throw err;
    throw new Error('strictStableStringify: content cannot be fingerprinted (key/value withheld)');
  }
}

/** Fingerprint v2: FNV-1a 64-bit over strictStableStringify. */
export function strictContentFingerprint(value: unknown): string {
  return fnv1a64Hex(strictStableStringify(value));
}

export interface FingerprintSafety {
  /** True when the legacy form represents this content unambiguously. */
  safe: boolean;
  /**
   * Paths holding values the legacy stringify collapses
   * (NaN/Infinity/-Infinity/-0/undefined/function/symbol/bigint/
   * circular/non-plain). A legacy fingerprint match over such content
   * proves nothing and must not pass or re-bind.
   */
  unsafePaths: string[];
  /**
   * Subset that is corrupt even under v2 (non-finite numbers,
   * function/symbol/bigint, circular, non-plain): fresh approval
   * must not bind content carrying these. Undefined/-0 are NOT
   * corrupt — v2 distinguishes them, so a fresh v2 approval may bind
   * them; only legacy verification is unsafe over them.
   */
  corruptPaths: string[];
}

/**
 * Safety audit wired into every approval-binding path (batch 27):
 * names the paths a legacy fingerprint cannot see, before a legacy
 * approval is dual-verified/re-bound or a fresh approval binds
 * corrupt content.
 */
export function auditFingerprintSafety(value: unknown): FingerprintSafety {
  const unsafePaths: string[] = [];
  const corruptPaths: string[] = [];
  const seen = new Set<object>();
  let nodes = 0;
  const walk = (v: unknown, path: string, depth: number): void => {
    // Batch 91: bounded audit — deep/huge content reads corrupt,
    // never RangeErrors; paths redact tainted keys (pathSegment).
    if (++nodes > MAX_CONTENT_NODES || depth > MAX_CONTENT_DEPTH) {
      unsafePaths.push('$ (content too deep/large to audit)');
      corruptPaths.push('$ (content too deep/large to audit)');
      return;
    }
    if (typeof v === 'number') {
      if (!Number.isFinite(v)) {
        unsafePaths.push(`${path} (${String(v)})`);
        corruptPaths.push(`${path} (${String(v)})`);
      } else if (Object.is(v, -0)) {
        unsafePaths.push(`${path} (-0)`);
      }
      return;
    }
    if (v === undefined) {
      unsafePaths.push(`${path} (undefined)`);
      return;
    }
    if (typeof v === 'function' || typeof v === 'symbol' || typeof v === 'bigint') {
      unsafePaths.push(`${path} (${typeof v})`);
      corruptPaths.push(`${path} (${typeof v})`);
      return;
    }
    if (v && typeof v === 'object') {
      if (seen.has(v)) {
        unsafePaths.push(`${path} (circular)`);
        corruptPaths.push(`${path} (circular)`);
        return;
      }
      if (!Array.isArray(v) && !isPlainObject(v)) {
        unsafePaths.push(`${path} (non-plain object)`);
        corruptPaths.push(`${path} (non-plain object)`);
        return;
      }
      seen.add(v);
      // Batch 39: hidden properties are corrupt for fingerprinting
      // (symbol-keyed / non-enumerable / accessor / array-extra) —
      // previously audit read safe:true over content the
      // fingerprint could not see. Accessors are named, never
      // invoked (the value can change between reads).
      if (Object.getOwnPropertySymbols(v).length > 0) {
        // Symbol descriptions are never echoed (batch 91).
        unsafePaths.push(`${path}[symbol key withheld] (symbol-keyed, fingerprint-invisible)`);
        corruptPaths.push(`${path}[symbol key withheld] (symbol-keyed, fingerprint-invisible)`);
      }
      if (Array.isArray(v)) {
        for (let i = 0; i < v.length; i++) {
          if (!Object.prototype.hasOwnProperty.call(v, i)) {
            unsafePaths.push(`${path}[${i}] (undefined)`);
          }
        }
      }
      for (const [k, desc] of Object.entries(Object.getOwnPropertyDescriptors(v))) {
        if (Array.isArray(v) && k === 'length') continue;
        const childPath = pathSegment(
          path, k, Array.isArray(v) && /^(0|[1-9]\d*)$/.test(k));
        if (!desc.enumerable) {
          unsafePaths.push(`${childPath} (non-enumerable, fingerprint-invisible)`);
          corruptPaths.push(`${childPath} (non-enumerable, fingerprint-invisible)`);
        }
        if (desc.get || desc.set) {
          unsafePaths.push(`${childPath} (accessor, value can change between reads)`);
          corruptPaths.push(`${childPath} (accessor, value can change between reads)`);
          continue;
        }
        if (Array.isArray(v) && !/^(0|[1-9]\d*)$/.test(k)) {
          unsafePaths.push(`${childPath} (array extra property, fingerprint-invisible)`);
          corruptPaths.push(`${childPath} (array extra property, fingerprint-invisible)`);
        }
        if ('value' in desc) walk(desc.value, childPath, depth + 1);
      }
      seen.delete(v);
    }
  };
  try {
    walk(value, '$', 0);
  } catch {
    // Proxy/getter throws read corrupt, message never echoed.
    unsafePaths.push('$ (content unreadable — key/value withheld)');
    corruptPaths.push('$ (content unreadable — key/value withheld)');
  }
  const dedupe = (paths: string[]): string[] => [...new Set(paths)];
  const unsafe = dedupe(unsafePaths);
  return { safe: unsafe.length === 0, unsafePaths: unsafe, corruptPaths: dedupe(corruptPaths) };
}

export type ApprovalBindingState = 'bound_match' | 'bound_mismatch' | 'unbound_legacy';

/**
 * Plain stored-vs-current comparison. Kept for callers that already
 * hold both fingerprints; approval gates should use the v2 migration
 * verifier below so legacy approvals dual-verify and re-bind instead
 * of reading as a mismatch (or, worse, passing unsafely).
 */
/** A real fingerprint is exactly 16 lowercase hex chars (FNV-1a 64). */
const FINGERPRINT_FORMAT = /^[0-9a-f]{16}$/;
const isFingerprint = (v: unknown): v is string =>
  typeof v === 'string' && FINGERPRINT_FORMAT.test(v);

export function verifyApprovalBinding(
  storedFingerprint: string | undefined,
  currentFingerprint: string
): ApprovalBindingState {
  // Absent (undefined) is the pre-fingerprinting legacy shape. An
  // empty/blank/non-string stored value is corrupt, not legacy
  // trust-on-first-use (batch 39).
  if (storedFingerprint === undefined) return 'unbound_legacy';
  // Batch 51: equal garbage strings ("abc" === "abc") are not a
  // binding — both sides must be real fingerprints to match.
  if (!isFingerprint(storedFingerprint) || !isFingerprint(currentFingerprint)) {
    return 'bound_mismatch';
  }
  return storedFingerprint === currentFingerprint ? 'bound_match' : 'bound_mismatch';
}

export const APPROVAL_CHANGED_ERROR =
  'This reel changed after it was approved, so the approval no longer covers what would be posted. Review the current version and approve it again.';

export const APPROVAL_LEGACY_UNSAFE_ERROR =
  'This approval predates the current content fingerprint and the content contains values the old fingerprint could not distinguish, so it cannot be verified as the content that was approved. Review the current version and approve it again.';

export type ApprovalBindingV2State =
  /** Stored v2 fingerprint matches current v2 fingerprint. */
  | 'bound_match_v2'
  /** Stored legacy fingerprint matches AND safety audit passes:
   *  caller must re-bind rebindFingerprint (v2) so this legacy
   *  verification happens exactly once. */
  | 'bound_match_legacy_rebind'
  /** No stored fingerprint (pre-fingerprinting approval), safety
   *  audit passes: trust-on-first-use, caller binds rebindFingerprint. */
  | 'unbound_legacy_rebind'
  /** Legacy/unbound approval over content the legacy form collapses:
   *  fail closed, fresh human approval required. Never re-bind. */
  | 'legacy_unsafe'
  /** Stored fingerprint matches neither v2 nor legacy current form. */
  | 'bound_mismatch';

export interface ApprovalBindingV2Result {
  state: ApprovalBindingV2State;
  /** Current v2 fingerprint. */
  fingerprint: string;
  /** Set only on *_rebind states: store this as the bound fingerprint. */
  rebindFingerprint?: string;
  safety: FingerprintSafety;
}

/**
 * What the verifier checks against. Prefer passing the approvable
 * content (`v2Content`/`legacyContent` — they differ by fingerprint
 * kind): the verifier then RECOMPUTES both fingerprints and the
 * safety audit itself and ignores any caller-supplied values, so a
 * forged {safe:true} audit or invented fingerprint cannot re-bind
 * an approval (batch 51, batch50 hunt #2). Batch 62: v2Content is
 * required — caller fingerprints/safety alone never bind or re-bind.
 * A caller safety audit supplied
 * alongside content can only make the result stricter (its unsafe
 * paths are unioned in, e.g. the agency linked-draft audit).
 */
export interface ApprovalBindingV2Current {
  v2Fingerprint?: string;
  legacyFingerprint?: string;
  safety?: FingerprintSafety;
  /** Approvable content under the v2 kind; recomputed here. */
  v2Content?: unknown;
  /** Approvable content under the legacy kind; recomputed here. */
  legacyContent?: unknown;
}

/** Well-formed safety audit, or null when malformed/inconsistent. */
function normalizeSafety(safety: unknown): FingerprintSafety | null {
  if (!safety || typeof safety !== 'object' || Array.isArray(safety)) return null;
  const s = safety as FingerprintSafety;
  const pathsOk = (v: unknown): v is string[] =>
    Array.isArray(v) && v.every((p) => typeof p === 'string');
  if (typeof s.safe !== 'boolean' || !pathsOk(s.unsafePaths) || !pathsOk(s.corruptPaths)) {
    return null;
  }
  if (s.safe !== (s.unsafePaths.length === 0)) return null;
  if (s.corruptPaths.some((p) => !s.unsafePaths.includes(p))) return null;
  // Batch 91: caller audit paths are unioned into results/errors,
  // so tainted path text is withheld, never echoed.
  return {
    safe: s.safe,
    unsafePaths: s.unsafePaths.map(redactAuditPath),
    corruptPaths: s.corruptPaths.map(redactAuditPath),
  };
}

/**
 * Dual-verify a stored approval fingerprint against current content
 * during the v2 migration. A v2 match passes regardless of the
 * safety audit (strict form distinguishes undefined/-0; corrupt
 * values are blocked at fresh-approval time, and a v2 match still
 * proves the content is exactly what was bound). A legacy match or
 * an unbound legacy approval passes ONLY when the safety audit is
 * clean, and then only with a re-bind to v2. Legacy over unsafe
 * content fails closed ('legacy_unsafe') — it must not silently
 * pass, because NaN-vs-null / undefined-vs-missing corruption is
 * invisible to the legacy form.
 */
export function verifyApprovalBindingV2(
  storedFingerprint: string | undefined,
  current: ApprovalBindingV2Current
): ApprovalBindingV2Result {
  try {
    return verifyApprovalBindingV2Inner(storedFingerprint, current);
  } catch {
    // Throwing getters/proxies fail closed, message never echoed.
    return {
      state: 'bound_mismatch',
      fingerprint: '',
      safety: {
        safe: false,
        unsafePaths: ['$ (approval binding input unreadable — key/value withheld)'],
        corruptPaths: [],
      },
    };
  }
}

function verifyApprovalBindingV2Inner(
  storedFingerprint: string | undefined,
  current: ApprovalBindingV2Current
): ApprovalBindingV2Result {
  const cur = (current && typeof current === 'object' ? current : {}) as ApprovalBindingV2Current;
  // Batch 62: content is REQUIRED. Caller-supplied fingerprints plus
  // a forged {safe:true} audit previously re-bound an unbound legacy
  // approval with no content ever recomputed. Fingerprint/safety-only
  // calls now fail closed; callers pass v2Content (and legacyContent
  // when a stored legacy fingerprint must dual-verify).
  if (!('v2Content' in cur)) {
    return {
      state: 'bound_mismatch',
      fingerprint: '',
      safety: {
        safe: false,
        unsafePaths: ['$ (approvable content required — caller fingerprints alone never bind)'],
        corruptPaths: [],
      },
    };
  }
  // Recompute from content when supplied; caller values are then
  // ignored (fingerprints) or only ever stricter (safety union).
  let v2Fingerprint: string | undefined;
  let legacyFingerprint: string | undefined;
  let recomputedSafety: FingerprintSafety | null = null;
  let fingerprintFailed = false;
  if ('v2Content' in cur) {
    recomputedSafety = auditFingerprintSafety(cur.v2Content);
    try {
      v2Fingerprint = strictContentFingerprint(cur.v2Content);
    } catch {
      fingerprintFailed = true;
    }
  } else if (isFingerprint(cur.v2Fingerprint)) {
    v2Fingerprint = cur.v2Fingerprint;
  }
  if ('legacyContent' in cur) {
    try {
      legacyFingerprint = contentFingerprint(cur.legacyContent);
    } catch {
      fingerprintFailed = true;
    }
  }
  // Batch 91 (batch90 hunt #1, worst): a caller-supplied
  // legacyFingerprint is IGNORED, exactly like caller v2
  // fingerprints. Previously, with legacyContent absent, a forged
  // legacy fingerprint equal to the stored value re-bound
  // arbitrary safe v2 content with no legacy content ever
  // recomputed. Legacy dual-verify now requires legacyContent.
  const callerSafety = normalizeSafety(cur.safety);
  let safety: FingerprintSafety;
  if (recomputedSafety) {
    const extra = callerSafety ?? (cur.safety === undefined
      ? { safe: true, unsafePaths: [], corruptPaths: [] }
      : { safe: false, unsafePaths: ['$ (malformed caller safety audit)'], corruptPaths: [] });
    const unsafePaths = [...new Set([...recomputedSafety.unsafePaths, ...extra.unsafePaths])];
    const corruptPaths = [...new Set([...recomputedSafety.corruptPaths, ...extra.corruptPaths])];
    safety = { safe: unsafePaths.length === 0, unsafePaths, corruptPaths };
  } else {
    safety = callerSafety ?? {
      safe: false,
      unsafePaths: ['$ (safety audit missing or malformed)'],
      corruptPaths: [],
    };
  }
  const base = { fingerprint: v2Fingerprint ?? '', safety };
  // Garbage never binds: unformattable content, a stored value that
  // is not a real fingerprint, or no well-formed current v2
  // fingerprint to bind/rebind to all fail closed. (Undefined
  // stored is the legacy shape, handled below.)
  if (fingerprintFailed || !v2Fingerprint) return { ...base, state: 'bound_mismatch' };
  if (storedFingerprint !== undefined && !isFingerprint(storedFingerprint)) {
    return { ...base, state: 'bound_mismatch' };
  }
  if (storedFingerprint && storedFingerprint === v2Fingerprint) {
    return { ...base, state: 'bound_match_v2' };
  }
  if (storedFingerprint && legacyFingerprint && storedFingerprint === legacyFingerprint) {
    return safety.safe
      ? { ...base, state: 'bound_match_legacy_rebind', rebindFingerprint: v2Fingerprint }
      : { ...base, state: 'legacy_unsafe' };
  }
  if (storedFingerprint === undefined) {
    return safety.safe
      ? { ...base, state: 'unbound_legacy_rebind', rebindFingerprint: v2Fingerprint }
      : { ...base, state: 'legacy_unsafe' };
  }
  return { ...base, state: 'bound_mismatch' };
}

// ── What exactly is bound ───────────────────────────────────────────

/**
 * The approvable content of a generated reel: words, scenes (visual
 * asset, captions, voice lines, durations, transitions), music track
 * + its licence, caption style, chosen thumbnail, AI disclosure.
 * Volatile analysis (scores, lint detail, candidate logs, costs) is
 * deliberately excluded so re-scoring never invalidates approval.
 */
export type ReelRunApprovalInput = Pick<
    ReelRun,
    | 'title'
    | 'hook'
    | 'caption'
    | 'selectedCaptionId'
    | 'hashtags'
    | 'scenes'
    | 'licensedMusicAssetId'
    | 'musicTrack'
    | 'karaokeStyle'
    | 'selectedThumbnailId'
    | 'aiDisclosure'
  > & {
    /** Batch 8 guided take binding (not yet on ReelRun type). */
    guidedTake?: { takeId?: string; scriptHash?: string; takeSha256?: string } | null;
  };

/**
 * Batch 62: render-affecting scene fields the fingerprint did not
 * bind (batch61 hunt #3) — a ken-burns/focal/source-offset/proof-or-
 * hook-card/visual-intent/fallback-rung swap kept the approved
 * fingerprint. V2 content now binds every one when present (plus
 * creatorPlaceholder/beat/punch-in/concrete-nouns/safe-zone from the
 * hunt UNBOUND list, and musicTrack.url/source/bpm/volume). Legacy
 * ('reel_run') content keeps its exact pre-batch-62 shape so a stored
 * legacy fingerprint still dual-verifies once and re-binds to the
 * fuller v2; a stored pre-batch-62 V2 fingerprint dual-verifies the
 * same way via priorV2ReelRunApprovalContent in
 * verifyReelRunApprovalBinding. After that one re-bind, any swap in
 * these fields is a mismatch needing fresh human approval.
 */
const RENDER_SCENE_FIELDS = [
  'kenBurnsPreset', 'focalPoint', 'sourceStartSec', 'proofCard',
  'hookCard', 'creatorPlaceholder', 'visualIntent', 'fallbackRung',
  'beatCount', 'beatSynced', 'punchInAtSec', 'concreteNouns',
  'safeZoneNote',
] as const;

function reelRunApprovalContentShape(
  run: ReelRunApprovalInput,
  kind: 'reel_run' | 'reel_run_v2',
  bindRenderFields: boolean,
  // Batch 91: voice timing/stale binding (see below). Prior-shape
  // dual-verify passes false so stored pre-batch-91 v2 approvals
  // re-bind once instead of silently passing or hard-breaking.
  bindVoiceFields: boolean = bindRenderFields
): Record<string, unknown> {
  // Batch 111 (batch110 hunt #2): snapshot approvable content
  // getter-safely — a throwing getter previously echoed its
  // message out of the builder. Unreadable fields read NaN
  // (corrupt in the safety audit), never the getter's text.
  const musicRaw = snapField(run, 'musicTrack');
  const music = snapRecord(musicRaw, [
    'assetId', 'title', 'creatorCredit', 'licence', 'url',
    'sourcePageUrl', 'bpm', 'beatSynced', 'volumeRatio',
    'beatTimestampsSec',
  ]);
  const takeRaw = snapField(run, 'guidedTake');
  const take = snapRecord(takeRaw, ['takeId', 'scriptHash', 'takeSha256']);
  // Batch 62: a guided take's sha/scriptHash binds even without a
  // takeId (previously invisible — voice swap kept approval). Legacy
  // shape keeps the old takeId-only rule for dual-verify.
  const bindTake = bindRenderFields
    ? Boolean(take && (take.takeId !== undefined
        || take.scriptHash !== undefined || take.takeSha256 !== undefined))
    : Boolean(take?.takeId);
  const disclosureRaw = snapField(run, 'aiDisclosure');
  const disclosure = snapRecord(disclosureRaw, ['disclosureText']);
  const hashtagsRaw = snapField(run, 'hashtags');
  const hashtags = snapArray(hashtagsRaw, 1000) ?? hashtagsRaw;
  const scenesRaw = snapField(run, 'scenes');
  const sceneList = snapArray(scenesRaw, 1000);
  const SCENE_FIELDS = [
    'sceneNumber', 'durationSec', 'visualSourceType', 'visualAssetId',
    'visualDescription', 'onScreenCaption', 'voiceoverLine', 'soundCue',
    'captionAnimation', 'captionOffsetSec', 'captionDurationSec',
    'transitionIn', 'voiceLineStartSec', 'voiceLineEndSec', 'voiceStale',
    ...RENDER_SCENE_FIELDS,
  ];
  const scenes = sceneList === null
    ? scenesRaw
    : sceneList.map((rawScene) => {
        const s = snapRecord(rawScene, SCENE_FIELDS);
        if (!s) return Number.NaN;
        return {
          sceneNumber: s.sceneNumber,
          durationSec: s.durationSec,
          visualSourceType: s.visualSourceType,
          visualAssetId: s.visualAssetId ?? null,
          visualDescription: s.visualDescription,
          onScreenCaption: s.onScreenCaption,
          voiceoverLine: s.voiceoverLine,
          soundCue: s.soundCue,
          captionAnimation: s.captionAnimation ?? null,
          // Only when set, so pre-v3 approvals keep their fingerprint.
          ...(s.captionOffsetSec !== undefined ? { captionOffsetSec: s.captionOffsetSec } : {}),
          ...(s.captionDurationSec !== undefined ? { captionDurationSec: s.captionDurationSec } : {}),
          transitionIn: s.transitionIn ?? null,
          // Batch 91 (batch90 hunt #1): spoken-line timing and the
          // stale-voice flag are approvable content — retiming the
          // voice or marking it stale after approval previously kept
          // the approved fingerprint. Bound in current v2 only, when
          // present (absent stays absent for older records).
          ...(bindVoiceFields
            ? {
                ...(s.voiceLineStartSec !== undefined
                  ? { voiceLineStartSec: s.voiceLineStartSec } : {}),
                ...(s.voiceLineEndSec !== undefined
                  ? { voiceLineEndSec: s.voiceLineEndSec } : {}),
                ...(s.voiceStale !== undefined
                  ? { voiceStale: s.voiceStale } : {}),
              }
            : {}),
          ...(bindRenderFields
            ? Object.fromEntries(
                RENDER_SCENE_FIELDS
                  .filter((f) => s[f] !== undefined)
                  .map((f) => [f, s[f]])
              )
            : {}),
        };
      });
  return {
    kind,
    title: snapField(run, 'title'),
    hook: snapField(run, 'hook'),
    caption: snapField(run, 'caption'),
    selectedCaptionId: snapField(run, 'selectedCaptionId') ?? null,
    hashtags,
    scenes,
    licensedMusicAssetId: snapField(run, 'licensedMusicAssetId') ?? null,
    musicTrack: musicRaw === null || musicRaw === undefined
      ? null
      : music
        ? {
            assetId: music.assetId,
            title: music.title,
            creatorCredit: music.creatorCredit,
            licence: music.licence,
            ...(bindRenderFields
              ? {
                  ...(music.url !== undefined ? { url: music.url } : {}),
                  ...(music.sourcePageUrl !== undefined
                    ? { sourcePageUrl: music.sourcePageUrl } : {}),
                  ...(music.bpm !== undefined ? { bpm: music.bpm } : {}),
                  ...(music.beatSynced !== undefined
                    ? { beatSynced: music.beatSynced } : {}),
                  ...(music.volumeRatio !== undefined
                    ? { volumeRatio: music.volumeRatio } : {}),
                  ...(music.beatTimestampsSec !== undefined
                    ? { beatTimestampsSec: music.beatTimestampsSec } : {}),
                }
              : {}),
          }
        : Number.NaN,
    karaokeStyle: snapField(run, 'karaokeStyle') ?? null,
    selectedThumbnailId: snapField(run, 'selectedThumbnailId') ?? null,
    disclosureText: disclosure
      ? disclosure.disclosureText ?? null
      : Number.isNaN(disclosureRaw) ? Number.NaN : null,
    // Batch 8: the guided take is approvable content. Replacing the
    // voice with a new take must change the fingerprint so approval
    // can never carry over to a voice nobody approved (TTS -> take
    // also changes disclosureText above). Absent on pre-batch-8 runs,
    // so their approvals keep their fingerprint until a take lands.
    ...(bindTake && take
      ? {
          guidedTakeId: take.takeId ?? null,
          guidedTakeScriptHash: take.scriptHash ?? null,
          guidedTakeSha256: take.takeSha256 ?? null,
        }
      : Number.isNaN(takeRaw)
        ? { guidedTakeId: Number.NaN }
        : {}),
  };
}

/** Canonical approvable content of a reel run under a fingerprint kind. */
export function reelRunApprovalContent(
  run: ReelRunApprovalInput,
  kind: 'reel_run' | 'reel_run_v2'
): Record<string, unknown> {
  // V2 binds the batch-62 render fields; legacy keeps its old shape
  // solely so stored legacy fingerprints dual-verify once.
  return reelRunApprovalContentShape(run, kind, kind === 'reel_run_v2');
}

/** Pre-batch-62 v2 shape, for one-time dual-verify of stored v2 approvals. */
function preBatch62V2ReelRunApprovalContent(
  run: ReelRunApprovalInput
): Record<string, unknown> {
  return reelRunApprovalContentShape(run, 'reel_run_v2', false, false);
}

/** Pre-batch-91 v2 shape (render fields, no voice timing/stale). */
function priorV2ReelRunApprovalContent(
  run: ReelRunApprovalInput
): Record<string, unknown> {
  return reelRunApprovalContentShape(run, 'reel_run_v2', true, false);
}

/** V2 fingerprint bound at fresh approval (kind 'reel_run_v2', strict form). */
export function reelRunApprovalFingerprint(run: ReelRunApprovalInput): string {
  return strictContentFingerprint(reelRunApprovalContent(run, 'reel_run_v2'));
}

/** Pre-v2 fingerprint, for one-time dual-verify of stored approvals only. */
export function legacyReelRunApprovalFingerprint(run: ReelRunApprovalInput): string {
  return contentFingerprint(reelRunApprovalContent(run, 'reel_run'));
}

/** Safety audit over exactly the content a reel approval binds. */
export function reelRunApprovalSafety(run: ReelRunApprovalInput): FingerprintSafety {
  return auditFingerprintSafety(reelRunApprovalContent(run, 'reel_run_v2'));
}

/**
 * Migration-aware binding check for a stored reel approval: v2 match,
 * legacy dual-verify + re-bind (safety-gated), unbound legacy
 * trust-on-first-use (safety-gated), legacy-unsafe fail-closed, or
 * mismatch. Callers persist rebindFingerprint when present.
 */
export function verifyReelRunApprovalBinding(
  run: ReelRunApprovalInput,
  storedFingerprint: string | undefined
): ApprovalBindingV2Result {
  // Content, not caller fingerprints: the verifier recomputes
  // fingerprints + safety itself (batch 51).
  const v2Content = reelRunApprovalContent(run, 'reel_run_v2');
  const primary = verifyApprovalBindingV2(storedFingerprint, {
    v2Content,
    legacyContent: reelRunApprovalContent(run, 'reel_run'),
  });
  if (primary.state !== 'bound_mismatch' || storedFingerprint === undefined) {
    return primary;
  }
  // Batch 62/91 migrations: a stored v2 fingerprint bound before
  // render fields (batch 62) or voice timing/stale (batch 91)
  // entered the content dual-verifies once against that prior
  // shape and re-binds to the fuller current v2 — safety-audited
  // over the new content, so corrupt new fields fail closed
  // instead of re-binding. After the one re-bind, any swap in
  // those fields is a mismatch needing fresh human approval.
  for (const priorContent of [
    priorV2ReelRunApprovalContent(run),
    preBatch62V2ReelRunApprovalContent(run),
  ]) {
    const prior = verifyApprovalBindingV2(storedFingerprint, {
      v2Content,
      legacyContent: priorContent,
    });
    if (prior.state === 'bound_match_legacy_rebind'
      || prior.state === 'legacy_unsafe') {
      return prior;
    }
  }
  return primary;
}

/** The approvable content of an upload/agency draft. */
export type UploadReelApprovalInput = Pick<
  UploadReelRecord,
  'title' | 'hook' | 'scenes' | 'postCaption' | 'licenceNote' | 'clip' | 'totalDurationSec'
>;

export function uploadReelApprovalContent(
  record: UploadReelApprovalInput,
  kind: 'upload_reel' | 'upload_reel_v2'
): Record<string, unknown> {
  return uploadReelApprovalContentShape(record, kind, kind === 'upload_reel_v2');
}

function uploadReelApprovalContentShape(
  record: UploadReelApprovalInput,
  kind: 'upload_reel' | 'upload_reel_v2',
  bindCaptionIdentity: boolean
): Record<string, unknown> {
  // Batch 111: snapshot getter-safely; unreadable fields read
  // NaN (corrupt in the safety audit), never echoing.
  const postCaptionRaw = snapField(record, 'postCaption');
  const postCaption = snapRecord(postCaptionRaw, [
    'text', 'id', 'style', 'label',
  ]);
  const clipRaw = snapField(record, 'clip');
  const clip = snapRecord(clipRaw, ['outputFilename', 'mediaUrl']);
  const scenesRaw = snapField(record, 'scenes');
  const sceneList = snapArray(scenesRaw, 1000);
  const scenes = sceneList === null
    ? scenesRaw
    : sceneList.map((rawScene) => {
        const s = snapRecord(rawScene, [
          'sceneNumber', 'startSec', 'endSec', 'onScreenCaption',
          'voiceoverLine',
        ]);
        return s
          ? {
              sceneNumber: s.sceneNumber,
              startSec: s.startSec,
              endSec: s.endSec,
              onScreenCaption: s.onScreenCaption,
              voiceoverLine: s.voiceoverLine,
            }
          : Number.NaN;
      });
  return {
    kind,
    title: snapField(record, 'title'),
    hook: snapField(record, 'hook'),
    scenes,
    postCaptionText: postCaption
      ? postCaption.text ?? null
      : Number.isNaN(postCaptionRaw) ? Number.NaN : null,
    // Batch 91 (batch90 hunt #1): caption style/id/label are
    // approvable content — swapping the post-caption style after
    // approval previously kept the approved fingerprint. Current
    // v2 only; legacy/prior shapes keep the old form for one-time
    // dual-verify + re-bind.
    ...(bindCaptionIdentity
      ? {
          postCaptionId: postCaption
            ? postCaption.id ?? null
            : Number.isNaN(postCaptionRaw) ? Number.NaN : null,
          postCaptionStyle: postCaption
            ? postCaption.style ?? null
            : Number.isNaN(postCaptionRaw) ? Number.NaN : null,
          postCaptionLabel: postCaption
            ? postCaption.label ?? null
            : Number.isNaN(postCaptionRaw) ? Number.NaN : null,
        }
      : {}),
    licenceNote: snapField(record, 'licenceNote'),
    clipOutputFilename: clip
      ? clip.outputFilename ?? null
      : Number.isNaN(clipRaw) ? Number.NaN : null,
    clipMediaUrl: clip
      ? clip.mediaUrl ?? null
      : Number.isNaN(clipRaw) ? Number.NaN : null,
    totalDurationSec: snapField(record, 'totalDurationSec'),
  };
}

/** V2 fingerprint bound at fresh approval (kind 'upload_reel_v2', strict form). */
export function uploadReelApprovalFingerprint(record: UploadReelApprovalInput): string {
  return strictContentFingerprint(uploadReelApprovalContent(record, 'upload_reel_v2'));
}

/** Pre-v2 fingerprint, for one-time dual-verify of stored approvals only. */
export function legacyUploadReelApprovalFingerprint(record: UploadReelApprovalInput): string {
  return contentFingerprint(uploadReelApprovalContent(record, 'upload_reel'));
}

/** Safety audit over exactly the content an upload-reel approval binds. */
export function uploadReelApprovalSafety(record: UploadReelApprovalInput): FingerprintSafety {
  return auditFingerprintSafety(uploadReelApprovalContent(record, 'upload_reel_v2'));
}

export function verifyUploadReelApprovalBinding(
  record: UploadReelApprovalInput,
  storedFingerprint: string | undefined
): ApprovalBindingV2Result {
  const v2Content = uploadReelApprovalContent(record, 'upload_reel_v2');
  const primary = verifyApprovalBindingV2(storedFingerprint, {
    v2Content,
    legacyContent: uploadReelApprovalContent(record, 'upload_reel'),
  });
  if (primary.state !== 'bound_mismatch' || storedFingerprint === undefined) {
    return primary;
  }
  // Batch 91 migration: stored pre-batch-91 v2 (no caption
  // style/id/label) dual-verifies once and re-binds to current v2.
  const prior = verifyApprovalBindingV2(storedFingerprint, {
    v2Content,
    legacyContent: uploadReelApprovalContentShape(record, 'upload_reel_v2', false),
  });
  return prior.state === 'bound_match_legacy_rebind'
    || prior.state === 'legacy_unsafe'
    ? prior
    : primary;
}

/**
 * The approvable content of an agency clip: segment, caption/
 * description, the authorization snapshot it was built under,
 * and the fingerprint of the linked footage draft. Internal approval
 * binds this; client approval must see the identical fingerprint.
 */
export type AgencyClipApprovalInput = Pick<
    AgencyClipDraftRecord,
    | 'clientId'
    | 'libraryItemId'
    | 'platform'
    | 'sourceUrl'
    | 'segmentStartSec'
    | 'segmentEndSec'
    | 'caption'
    | 'descriptionText'
    | 'authorizationSnapshot'
    | 'uploadReelId'
  >;

export function agencyClipApprovalContent(
  clip: AgencyClipApprovalInput,
  kind: 'agency_clip' | 'agency_clip_v2',
  linkedUploadReelFingerprint?: string | null
): Record<string, unknown> {
  // Batch 111: snapshot getter-safely; unreadable fields read
  // NaN (corrupt in the safety audit), never echoing.
  return {
    kind,
    clientId: snapField(clip, 'clientId'),
    libraryItemId: snapField(clip, 'libraryItemId'),
    platform: snapField(clip, 'platform'),
    sourceUrl: snapField(clip, 'sourceUrl'),
    segmentStartSec: snapField(clip, 'segmentStartSec'),
    segmentEndSec: snapField(clip, 'segmentEndSec'),
    caption: snapField(clip, 'caption'),
    descriptionText: snapField(clip, 'descriptionText'),
    authorizationSnapshot: snapObjectCopy(
      snapField(clip, 'authorizationSnapshot')),
    uploadReelId: snapField(clip, 'uploadReelId') ?? null,
    linkedUploadReelFingerprint: linkedUploadReelFingerprint ?? null,
  };
}

/** V2 fingerprint bound at fresh approval (kind 'agency_clip_v2', strict form). */
export function agencyClipApprovalFingerprint(
  clip: AgencyClipApprovalInput,
  linkedUploadReelFingerprint?: string | null
): string {
  return strictContentFingerprint(
    agencyClipApprovalContent(clip, 'agency_clip_v2', linkedUploadReelFingerprint)
  );
}

/**
 * Pre-v2 fingerprint for one-time dual-verify. The linked fingerprint
 * argument must be the LEGACY upload-reel fingerprint, matching what
 * was bound into the stored legacy agency fingerprint.
 */
export function legacyAgencyClipApprovalFingerprint(
  clip: AgencyClipApprovalInput,
  legacyLinkedUploadReelFingerprint?: string | null
): string {
  return contentFingerprint(
    agencyClipApprovalContent(clip, 'agency_clip', legacyLinkedUploadReelFingerprint)
  );
}

/** Safety audit over exactly the content an agency approval binds. */
export function agencyClipApprovalSafety(
  clip: AgencyClipApprovalInput,
  linkedUploadReelFingerprint?: string | null
): FingerprintSafety {
  return auditFingerprintSafety(
    agencyClipApprovalContent(clip, 'agency_clip_v2', linkedUploadReelFingerprint)
  );
}

// ── Generated-reel decision transitions ─────────────────────────────

export interface ReelDecisionResult {
  ok: boolean;
  error?: string;
}

/**
 * Generated reels previously accepted approve/reject from ANY status:
 * a rejected reel could be approved, an approved/posted reel could be
 * rejected or re-approved (silently rewriting approvedAt). Decisions
 * are now only possible from pending; approved and posted are
 * terminal for this endpoint (content edits reset approval instead).
 */
/** Exact reel approval statuses (mirrors ReelApprovalStatus). */
const REEL_APPROVAL_STATUSES: ReadonlySet<string> = new Set([
  'pending_creator_approval', 'approved_ready_to_post', 'posted_manually',
  'rejected_by_creator', 'blocked_failed_critique', 'blocked_failed_pacing',
  'blocked_failed_lint', 'blocked_failed_format', 'passed_no_reel',
  'stopped_cost_limit',
]);

export function decideReelRunDecision(
  status: ReelApprovalStatus,
  action: 'approve' | 'reject'
): ReelDecisionResult {
  // Batch 51: exact enums only — a garbage action previously
  // approved from pending, and a garbage status fell through to
  // the cost-limit message. Neither ever decides.
  if (!REEL_APPROVAL_STATUSES.has(status) || (action !== 'approve' && action !== 'reject')) {
    return {
      ok: false,
      error: 'This reel has an unrecognised approval status or decision action, so no decision can be recorded. Review the run record first.',
    };
  }
  if (status === 'pending_creator_approval') return { ok: true };
  if (status === 'approved_ready_to_post') {
    return {
      ok: false,
      error:
        action === 'approve'
          ? 'This reel is already approved. Edit the content to send it back for approval, or mark it posted.'
          : 'This reel is already approved, so it cannot be rejected here. Edit the content to send it back for approval first.',
    };
  }
  if (status === 'posted_manually') {
    return {
      ok: false,
      error: 'This reel was already marked posted. Its approval record is final; build a new version for changes.',
    };
  }
  if (status === 'rejected_by_creator') {
    return {
      ok: false,
      error: 'This reel was rejected. Rework it into a new version instead of approving the rejected one.',
    };
  }
  if (status === 'blocked_failed_critique') {
    return {
      ok: false,
      error: 'This reel failed Stranger Critique and is blocked. A failed video can never be approved.',
    };
  }
  if (status === 'blocked_failed_pacing') {
    return {
      ok: false,
      error: 'This reel failed the pacing check and is blocked. Rework it so scene lengths match the pacing plan.',
    };
  }
  if (status === 'blocked_failed_lint') {
    return {
      ok: false,
      error: 'This reel failed the coherence lint and is blocked. Fix the flagged scenes before approval.',
    };
  }
  if (status === 'blocked_failed_format') {
    return {
      ok: false,
      error: 'This reel failed the rapid numbered list format check and is blocked. Rework it so the numbered promise, points and CTA hold.',
    };
  }
  if (status === 'passed_no_reel') {
    return { ok: false, error: 'No reel was produced on this run, so there is nothing to decide.' };
  }
  // stopped_cost_limit (the only remaining exact status).
  return { ok: false, error: 'This run stopped at the cost limit before completing.' };
}

/**
 * Content edits are refused once posted: the posted record is
 * final. A garbage/unrecognised status is also edit-blocked
 * (batch 51) — it previously read as editable.
 */
export function reelContentEditBlock(status: ReelApprovalStatus): string | null {
  if (!REEL_APPROVAL_STATUSES.has(status)) {
    return 'This reel has an unrecognised approval status, so its content is locked until the run record is reviewed.';
  }
  return status === 'posted_manually'
    ? 'This reel was already marked posted, so its content is locked. Build a new version for changes.'
    : null;
}

// ── Agency decision gate (hard issues are non-overridable) ──────────

export interface AgencyGateResult {
  ok: boolean;
  status?: AgencyClipDraftRecord['status'];
  error?: string;
  /** V2 fingerprint to store when this decision is an approval. */
  fingerprint?: string;
  /**
   * Set when a legacy/unbound internal approval dual-verified at the
   * client stage: caller must overwrite internalApprovedFingerprint
   * with this v2 value so legacy verification happens exactly once.
   */
  rebindInternalFingerprint?: string;
  /** Binding state observed at the client stage (migration audit). */
  bindingState?: ApprovalBindingV2State;
}

/**
 * Two-stage agency approval with the hard gates the bare state
 * machine lacked:
 *  - Authorization is re-checked at decision time against the CURRENT
 *    client record. Expiry/revocation/platform-scope changes between
 *    building the clip and approving it block approval (rework/reject
 *    stay allowed — stopping is always permitted).
 *  - A linked draft with failing checks (lintPassed=false or blocking
 *    issues) can never be approved by either stage.
 *  - Client approval must match the fingerprint bound at internal
 *    approval; any content change in between blocks it.
 *  - Batch 27: corrupt approvable content (non-finite segment times,
 *    linked-draft timings, ...) blocks approval at both stages, and a
 *    legacy internal fingerprint dual-verifies once + re-binds to v2
 *    only when the safety audit passes — legacy over content the old
 *    form collapses fails closed instead of silently passing.
 */
export function agencyDecisionGate(input: {
  clip: AgencyClipDraftRecord;
  client: Pick<AgencyClientRecord, 'name' | 'authorization'> | null;
  linkedReel:
    | (Pick<UploadReelRecord, 'lintPassed' | 'blockingIssues' | 'status'> &
        Partial<UploadReelApprovalInput>)
    | null;
  /** V2 upload-reel fingerprint of the linked draft. */
  linkedReelFingerprint?: string | null;
  /** Legacy upload-reel fingerprint, for dual-verify of a legacy
   *  internal approval. Derived from linkedReel when it carries the
   *  full approvable content and this is not supplied. */
  legacyLinkedReelFingerprint?: string | null;
  actor: AgencyDecisionActor;
  action: AgencyDecisionAction;
  now?: Date;
}): AgencyGateResult {
  // Batch 111 (batch110 hunt #2): snapshot gate input
  // getter-safely, and withhold screened blocking issues
  // generic — they were joined verbatim into the approval
  // error. Benign issue prose still shows; screened, corrupt
  // or over-long issue text never echoes.
  const clip = safeRead(input, 'clip') as AgencyClipDraftRecord;
  const client = safeRead(input, 'client') as
    Pick<AgencyClientRecord, 'name' | 'authorization'> | null;
  const linkedReel = safeRead(input, 'linkedReel') as
    (Pick<UploadReelRecord, 'lintPassed' | 'blockingIssues' | 'status'> &
      Partial<UploadReelApprovalInput>) | null;
  const linkedReelFingerprint =
    safeRead(input, 'linkedReelFingerprint') as string | null | undefined;
  const legacyLinkedReelFingerprint =
    safeRead(input, 'legacyLinkedReelFingerprint') as
      string | null | undefined;
  const actor = safeRead(input, 'actor') as AgencyDecisionActor;
  const action = safeRead(input, 'action') as AgencyDecisionAction;
  const now = safeRead(input, 'now') as Date | undefined;
  const base = decideAgencyClip(clip, actor, action);
  if (!base.ok || !base.status) return { ok: false, error: base.error };
  if (action !== 'approve') return { ok: true, status: base.status };

  if (!client) {
    return {
      ok: false,
      error: 'The agency client record for this clip no longer exists, so authorization cannot be verified. Approval is blocked.',
    };
  }
  const verdict = checkAuthorization(
    client, safeRead(clip, 'platform') as AgencyClipDraftRecord['platform'],
    now);
  if (!verdict.ok) {
    return {
      ok: false,
      error: `${verdict.error} Approval is blocked until authorization is valid again.`,
    };
  }
  if (!linkedReel) {
    return {
      ok: false,
      error: 'The footage draft linked to this clip is missing, so there is nothing verified to approve.',
    };
  }
  const lintPassed = safeRead(linkedReel, 'lintPassed');
  const blockingIssues = snapArray(
    safeRead(linkedReel, 'blockingIssues'), 20);
  if (lintPassed !== true || blockingIssues === null
    || blockingIssues.length > 0) {
    const shown = (blockingIssues ?? []).map((issue) =>
      typeof issue === 'string' && issue.length <= 500
        && !keyTainted(issue) && !INVISIBLE_KEY.test(issue)
        ? issue
        : '(blocking issue withheld — sensitive/guarantee/injection or corrupt text is not echoed)');
    const issues = [...new Set(shown)].join(' ');
    return {
      ok: false,
      error: `Checks are failing on this clip, so it is blocked from approval at both stages.${issues ? ` ${issues}` : ''} Request rework instead.`,
    };
  }

  // Safety audit wired at source: corrupt content (NaN segment end,
  // Infinity linked timing, ...) must never be bound by a fresh
  // approval at either stage. Undefined/-0 are bindable under v2
  // (strict form distinguishes them) but block legacy verification.
  const safety = agencyClipApprovalSafety(clip, linkedReelFingerprint);
  const linkedScenes = safeRead(linkedReel, 'scenes');
  const linkedTitle = safeRead(linkedReel, 'title');
  const linkedSafety =
    linkedScenes && linkedTitle !== undefined
      ? uploadReelApprovalSafety(linkedReel as UploadReelApprovalInput)
      : null;
  const corruptPaths = [
    ...safety.corruptPaths,
    ...(linkedSafety?.corruptPaths.map((path) => `linkedReel${path.slice(1)}`) ?? []),
  ];
  if (corruptPaths.length > 0) {
    return {
      ok: false,
      error:
        `Approvable content is corrupt at ${corruptPaths.join(', ')} — approval is blocked ` +
        'until the record is repaired. A fingerprint must never bind corrupt content.',
    };
  }
  const combinedSafety: FingerprintSafety = {
    safe: safety.safe && (linkedSafety?.safe ?? true),
    unsafePaths: [
      ...safety.unsafePaths,
      ...(linkedSafety?.unsafePaths.map((path) => `linkedReel${path.slice(1)}`) ?? []),
    ],
    corruptPaths,
  };

  const fingerprint = agencyClipApprovalFingerprint(clip, linkedReelFingerprint);
  if (actor === 'client') {
    const legacyLinked =
      legacyLinkedReelFingerprint ??
      (linkedScenes && linkedTitle !== undefined
        ? legacyUploadReelApprovalFingerprint(linkedReel as UploadReelApprovalInput)
        : null);
    const binding = verifyApprovalBindingV2(
      safeRead(clip, 'internalApprovedFingerprint') as string | undefined, {
      v2Content: agencyClipApprovalContent(
        clip, 'agency_clip_v2', linkedReelFingerprint),
      legacyContent: agencyClipApprovalContent(
        clip, 'agency_clip', legacyLinked),
      // Combined audit also covers the linked draft; the verifier
      // unions it with its own recomputed audit, so it can only
      // make the legacy check stricter, never launder it.
      safety: combinedSafety,
    });
    if (binding.state === 'bound_mismatch') {
      return { ok: false, error: APPROVAL_CHANGED_ERROR, bindingState: binding.state };
    }
    if (binding.state === 'legacy_unsafe') {
      return { ok: false, error: APPROVAL_LEGACY_UNSAFE_ERROR, bindingState: binding.state };
    }
    return {
      ok: true,
      status: base.status,
      fingerprint,
      bindingState: binding.state,
      ...(binding.rebindFingerprint
        ? { rebindInternalFingerprint: binding.rebindFingerprint }
        : {}),
    };
  }
  return { ok: true, status: base.status, fingerprint };
}

/** The agency clip (if any) that owns an upload reel. */
export function findAgencyClipForUploadReel(
  clips: AgencyClipDraftRecord[] | undefined,
  uploadReelId: string
): AgencyClipDraftRecord | undefined {
  // Batch 62: an undefined/blank query must never match a clip whose
  // uploadReelId is also undefined/blank.
  if (typeof uploadReelId !== 'string' || !uploadReelId.trim()) return undefined;
  if (!Array.isArray(clips)) return undefined;
  // Batch 91 (batch90 hunt #1): duplicate uploadReelIds are
  // ambiguous — first-wins previously returned the rejected clip
  // when a pending clip shared the id (and vice versa could let
  // the wrong clip's approval state govern). Exactly one match
  // resolves; duplicates/unreadable clips resolve to undefined,
  // fail-closed for every approval caller.
  const matches: AgencyClipDraftRecord[] = [];
  try {
    for (const c of clips) {
      if (c && typeof c.uploadReelId === 'string'
        && c.uploadReelId.trim().length > 0
        && c.uploadReelId === uploadReelId) {
        matches.push(c);
      }
    }
  } catch {
    return undefined;
  }
  return matches.length === 1 ? matches[0] : undefined;
}

/**
 * Fields to reset on an agency clip after its linked draft's content
 * was edited: both approval stages must be re-earned. Terminal
 * rejected clips stay rejected (their reel is edit-blocked anyway).
 */
/** Exact agency clip statuses (mirrors AgencyClipStatus). */
const AGENCY_CLIP_STATUSES: ReadonlySet<string> = new Set([
  'clip_plan', 'pending_internal_approval', 'pending_client_approval',
  'approved', 'rework_requested', 'rejected',
]);

export function agencyClipResetAfterEdit(
  clip: Pick<AgencyClipDraftRecord, 'status'>
): Partial<AgencyClipDraftRecord> | null {
  // Batch 91 (batch90 hunt #1): exact-status check — a garbage
  // 'REJECTED' status previously resurrected to
  // pending_internal_approval, and null threw. Unknown/corrupt
  // status is never reset (no resurrection, no throw).
  let status: unknown;
  try {
    status = clip && typeof clip === 'object' ? clip.status : undefined;
  } catch {
    return null;
  }
  if (typeof status !== 'string' || !AGENCY_CLIP_STATUSES.has(status)) {
    return null;
  }
  if (status === 'rejected' || status === 'clip_plan') return null;
  return {
    status: 'pending_internal_approval',
    internalDecisionNote: undefined,
    clientDecisionNote: undefined,
    internalApprovedFingerprint: undefined,
    approvedContentFingerprint: undefined,
    decidedAt: undefined,
  };
}
