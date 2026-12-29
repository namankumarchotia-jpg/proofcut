/**
 * PR Agency Client Library logic (pure, deterministic).
 *
 * Business reality this serves: PR agencies are paid BY creators to
 * clip the creator's own YouTube/Instagram videos and post them on
 * social media. The agency keeps no clip arsenal on a device — the
 * library lives on the client's accounts. ProofCut therefore holds
 * server-side records: client + authorization, library metadata, and
 * clip plans/drafts.
 *
 * Guardrails baked in:
 *  - No valid, unexpired authorization on file = no clip actions.
 *    Enforced here and again on the server (409), never UI-only.
 *  - Registering a client video URL is metadata only. Nothing is
 *    scraped or downloaded, and a metadata-only item can never be
 *    presented as footage: without a supplied file it stays a clip
 *    plan. Official OAuth account connection (creator-granted) is
 *    detected from config and never faked as connected.
 *  - Approval is two-stage: agency internal, then the creator client.
 *    Approval unlocks download/manual posting only; auto-publish off.
 *  - Authorization + source are recorded on every clip draft.
 */
import type {
  AgencyAuthorization,
  AuditEvent,
  AgencyClientRecord,
  AgencyClipDraftRecord,
  AgencyClipStatus,
  AgencyImportStatus,
  AgencyLibraryItemRecord,
  AgencyPlatform,
} from '../types/studio';
import { hasUnsafeClaimText } from './proofCard';
import { ownerDigitPhoneHit } from './ownerTextFold';

const clean = (raw: unknown, max = 120): string =>
  String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

// Batch41: invisible/bidi characters in identity/evidence fields.
const INVISIBLE = /[\u0000-\u001f\u007f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}]/u;
const stripInvisible = (v: string): string =>
  v.replace(new RegExp(INVISIBLE.source, 'gu'), '');
// Batch 67 owner fix (batch66 hunt #1, worst): a phone-named client
// whose authoriser/note carried a guarantee/CC-BY-NC clearance claim
// validated ok:true, read active and export-gated ok:true, and the
// snapshot/audit CSV/filename echoed phone/guarantee/email. Identity
// and authorisation text is now screened (sensitive identifiers,
// guarantee/clearance/non-commercial claims, injection, invisible
// chars — separator/invisible-split evasions normalised first) at
// validate/check/snapshot/export; unsafe text fails closed with
// generic errors and is never echoed. Licence/authorisation is
// recorded, never cleared here; approval gate untouched.
const AGENCY_CLAIM = /\bguarantee[ds]?\b|\b(all rights cleared|rights cleared|cleared for (commercial|use)|fully cleared|licen[cs]e cleared|clearance granted|commercial use allowed)\b|\bcc[- ]by[- ](nc|nd)\b|\bnon[- ]?commercial\b|\bpersonal use only\b/i;
const AGENCY_INJECTION = /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
// Batch 77 (batch76 hunt #5): fold every Unicode decimal-digit
// script to ASCII before the phone screen (a Bengali-digit phone
// shipped verbatim), and fold leet/separator splits before the
// guarantee/clearance screen ('guar4nteed', 'guar-anteed' shipped).
const DIGIT_BASES = [0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66, 0xae6,
  0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xde6, 0xe50, 0xed0, 0xf20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90,
  0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0,
  0xa9f0, 0xaa50, 0xabf0, 0xff10, 0x104a0, 0x10d30, 0x11066, 0x110f0,
  0x11136, 0x111d0, 0x112f0, 0x11450, 0x114d0, 0x11650, 0x116c0,
  0x11730, 0x118e0, 0x11950, 0x11c50, 0x11d50, 0x11da0, 0x11f50,
  0x16a60, 0x16ac0, 0x16b50, 0x1e140, 0x1e2f0, 0x1e950];
const foldDigits = (t: string): string => t.replace(/./gu, (ch) => {
  const cp = ch.codePointAt(0) ?? 0;
  if (cp < 128) return ch;
  for (const base of DIGIT_BASES) {
    if (cp >= base && cp <= base + 9) return String(cp - base);
  }
  return ch;
});
const leetFold = (t: string): string => t.toLowerCase()
  .replace(/4|@/g, 'a').replace(/3/g, 'e').replace(/1|!|\|/g, 'i')
  .replace(/0/g, 'o').replace(/5|\$/g, 's').replace(/7/g, 't');
const AGENCY_CLAIM_COMPACT =
  /guarantee[ds]?|allrightscleared|rightscleared|clearedforcommercial|clearedforuse|fullycleared|licencecleared|licensecleared|clearancegranted|commercialuseallowed|ccbync|ccbynd|noncommercial|personaluseonly/;
function agencyTextUnsafe(v: unknown, allowControls = false): boolean {
  if (typeof v !== 'string') return false;
  // Oversize identity/evidence text is corrupt, never screened
  // unbounded (csvCell truncates to its cell cap before screening).
  if (v.length > 20_000) return true;
  // Batch 106 (batch105 hunt #1, WORST): secret/token label+code
  // incl. squashed/leet forms (secret_hunter2, s3cret,
  // tokenabc123), spelled phone, guaranteeing, cl34red clearance
  // and disregard/forget/override injection validated ok:true,
  // read authorization active, passed the export gate and rode
  // the snapshot/audit CSV verbatim. Belt the proofCard owner
  // fold (hasUnsafeClaimText, which itself belts the
  // ownerClaimLabelUnsafe fold) plus ownerDigitPhoneHit for
  // every digit script on top of the local screen (defence in
  // depth). Bare noun prose ("secret ingredient", "queue token
  // counter", "cleared the desk") still passes; screened text
  // is withheld generic, never echoed or read as authorisation.
  if (hasUnsafeClaimText(v) || ownerDigitPhoneHit(v)) return true;
  const digitFolded = foldDigits(stripInvisible(v.normalize('NFKC')));
  const folded = digitFolded.replace(/[-_/]+/g, ' ');
  const leet = leetFold(digitFolded);
  const compact = leet.replace(/[^a-z0-9]/g, '');
  return (!allowControls && INVISIBLE.test(v)) || AGENCY_CLAIM.test(folded)
    || AGENCY_CLAIM.test(leet) || AGENCY_CLAIM_COMPACT.test(compact)
    || AGENCY_INJECTION.test(folded)
    || /[\w.+-]+@[\w-]+\.[\w.]+/.test(digitFolded)
    || (digitFolded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || /\b(otp|cvv|password|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(folded)
    || /\b(otp|cvv|password|aadhaar|aadhar)\b/i.test(leet);
}
// Batch 106: getter-safe field snapshot — a throwing getter on
// input/authorization/client/clip fails closed generic at the
// entry points below, never throws echoing the getter's message.
const UNREADABLE = Symbol('unreadable');
const readField = (o: Record<string, unknown>, key: string): unknown => {
  try { return o[key]; } catch { return UNREADABLE; }
};
const snapshotFields = (
  o: Record<string, unknown>, keys: string[],
): Record<string, unknown> | null => {
  const out: Record<string, unknown> = {};
  for (const key of keys) {
    const v = readField(o, key);
    if (v === UNREADABLE) return null;
    out[key] = v;
  }
  return out;
};
const snapshotPlatforms = (v: unknown): unknown => {
  if (!Array.isArray(v)) return v;
  try { return [...v]; } catch { return UNREADABLE; }
};
const AUTH_FIELDS = [
  'authorisedBy', 'platforms', 'campaignName', 'expiresAt',
  'attestedAt', 'note', 'revokedAt', 'revokedBy',
];
const snapshotAuthorization = (v: unknown): unknown => {
  if (!isRecord(v)) return v;
  const snap = snapshotFields(v, AUTH_FIELDS);
  if (!snap) return UNREADABLE;
  snap.platforms = snapshotPlatforms(snap.platforms);
  return snap.platforms === UNREADABLE ? UNREADABLE : snap;
};
const CLOCK_SKEW_MS = 5 * 60_000;
const MAX_AUTHORIZATION_HORIZON_MS = 5 * 365.25 * 86_400_000;

/** Real calendar date check: 2026-02-31 must not roll into March. */
export function isRealIsoDate(raw: unknown): raw is string {
  if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false;
  const [y, m, d] = raw.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** Parseable ISO datetime (date alone also accepted), no roll-over dates. */
export function isValidIsoDateTime(raw: unknown): raw is string {
  if (typeof raw !== 'string' || !raw.trim()) return false;
  if (!isRealIsoDate(raw.slice(0, 10))) return false;
  // Reject junk suffixes Date.parse would ignore/coerce oddly.
  if (!/^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}:?\d{2})?)?$/.test(raw.trim())) return false;
  return Number.isFinite(Date.parse(raw));
}

const IG_RESERVED = new Set([
  'p', 'reel', 'reels', 'explore', 'accounts', 'stories', 'tv',
  'direct', 'about', 'legal', 'developer', 'api', 'static',
]);

/**
 * Accepts a handle, @handle, or an exact-host instagram.com profile
 * URL; returns the bare handle, or '' for anything unverifiable
 * (batch32: fakeinstagram.com / instagram.com/p/<post> no longer
 * mint a handle — identity evidence must name the real host).
 */
export function normalizeInstagramHandle(raw: string): string {
  if (typeof raw !== 'string' || INVISIBLE.test(raw)) return '';
  const text = clean(raw, 200);
  if (!text) return '';
  let handle: string;
  if (/^https?:\/\//i.test(text) || text.includes('.com')) {
    let url: URL;
    try { url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`); }
    catch { return ''; }
    if (!/^(www\.)?instagram\.com$/i.test(url.hostname)) return '';
    const parts = url.pathname.split('/').filter(Boolean);
    if (parts.length !== 1) return '';
    handle = parts[0];
  } else {
    handle = text.replace(/^@/, '');
  }
  if (!/^[A-Za-z0-9._]{1,30}$/.test(handle)) return '';
  // Batch41: ".." / "a..b" / ".abc" / "abc." are not real handles.
  if (/^\.|\.$|\.\./.test(handle)) return '';
  if (IG_RESERVED.has(handle.toLowerCase())) return '';
  return handle;
}

/**
 * Accepts an exact-host youtube.com channel URL, @handle, or channel
 * id; returns a display form, or '' for arbitrary text / fake hosts
 * (batch32: "not a channel !!!" and fakeyoutube.com are not identity).
 */
const isYouTubeHandle = (v: string): boolean =>
  /^@[A-Za-z0-9._-]{3,30}$/.test(v) && !/^@\.|\.$|\.\./.test(v);

export function normalizeYouTubeChannel(raw: string): string {
  if (typeof raw !== 'string' || INVISIBLE.test(raw)) return '';
  const text = clean(raw, 300);
  if (!text) return '';
  if (isYouTubeHandle(text)) return text;
  if (/^UC[A-Za-z0-9_-]{10,}$/.test(text)) return `https://www.youtube.com/channel/${text}`;
  if (/^https?:\/\//i.test(text) || text.includes('.com')) {
    let url: URL;
    try { url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`); }
    catch { return ''; }
    if (!/^(www\.|m\.)?youtube\.com$/i.test(url.hostname)) return '';
    const parts = url.pathname.split('/').filter(Boolean);
    if (parts.length === 1 && isYouTubeHandle(parts[0])) return parts[0];
    if (parts.length === 2 && parts[0] === 'channel' && /^UC[A-Za-z0-9_-]{10,}$/.test(parts[1])) {
      return `https://www.youtube.com/channel/${parts[1]}`;
    }
    return '';
  }
  return '';
}

export interface AgencyClientValidation {
  ok: boolean;
  errors: string[];
  /** Disclosed non-blocking problems (e.g. a revoked record kept for audit). */
  warnings: string[];
  client?: {
    name: string;
    youtubeChannel?: string;
    instagramHandle?: string;
    campaignName: string;
    authorization: AgencyAuthorization | null;
  };
}

/**
 * Record validation for create AND update (the client PUT round-trips
 * revocation through here, so a valid revokedAt stays recordable and
 * blocks via checkAuthorization; batch31Options strict intake adds
 * the fresh-record blocks on top). Batch32 fail-closed fixes:
 * non-calendar expiry (Feb-31), already-expired authorization,
 * junk attestation/revocation timestamps, fake-host or arbitrary
 * channel identity, and junk platform entries are all refused —
 * never stored as a fresh, usable permission.
 */
export function validateAgencyClientInput(
  input: {
    name?: unknown;
    youtubeChannel?: unknown;
    instagramHandle?: unknown;
    campaignName?: unknown;
    authorization?: {
      authorisedBy?: unknown;
      platforms?: unknown;
      campaignName?: unknown;
      expiresAt?: unknown;
      attestedAt?: unknown;
      note?: unknown;
      revokedAt?: unknown;
      revokedBy?: unknown;
    } | null;
  },
  nowIso: string
): AgencyClientValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!isRecord(input)) {
    return { ok: false, errors: ['Client intake is not an object.'], warnings };
  }
  // Batch 106: snapshot known fields getter-safely; an unreadable
  // record fails closed generic, never throws echoing.
  const snapInput = snapshotFields(input as Record<string, unknown>,
    ['name', 'youtubeChannel', 'instagramHandle', 'campaignName',
      'authorization']);
  if (!snapInput) {
    return { ok: false, errors: ['Client intake could not be read — withheld, never recorded as authorisation evidence.'], warnings };
  }
  snapInput.authorization = snapshotAuthorization(snapInput.authorization);
  if (snapInput.authorization === UNREADABLE) {
    return { ok: false, errors: ['Authorization could not be read — withheld, never recorded as authorisation evidence.'], warnings };
  }
  input = snapInput as typeof input;
  if (!isValidIsoDateTime(nowIso)) {
    errors.push('Attestation time is not a valid ISO timestamp — refusing to store a corrupt attestedAt.');
  }
  const name = typeof input.name === 'string' && !INVISIBLE.test(input.name)
    ? clean(input.name, 90) : '';
  if (!name) errors.push('Client (creator) name is required (plain text, no invisible characters).');
  if (agencyTextUnsafe(input.name) || agencyTextUnsafe(input.campaignName)
    || agencyTextUnsafe(input.youtubeChannel)
    || agencyTextUnsafe(input.instagramHandle)) {
    errors.push('Client identity/campaign text carries a sensitive identifier or a guarantee/clearance/non-commercial claim — withheld, never recorded as authorisation evidence.');
  }
  const campaignName = typeof input.campaignName === 'string' && !INVISIBLE.test(input.campaignName)
    ? clean(input.campaignName, 90) : '';
  if (input.campaignName !== undefined && input.campaignName !== null
    && input.campaignName !== '' && !campaignName) {
    errors.push('Campaign name is corrupt/invisible — fix it before recording the client.');
  }
  const youtubeRaw = typeof input.youtubeChannel === 'string' ? clean(input.youtubeChannel, 300) : '';
  const instagramRaw = typeof input.instagramHandle === 'string' ? clean(input.instagramHandle, 200) : '';
  if ((input.youtubeChannel !== undefined && input.youtubeChannel !== null && input.youtubeChannel !== '' && !youtubeRaw)
    || (input.instagramHandle !== undefined && input.instagramHandle !== null && input.instagramHandle !== '' && !instagramRaw)) {
    errors.push('Channel/handle identity is corrupt (not text) — it cannot be verified.');
  }
  const youtubeChannel = normalizeYouTubeChannel(youtubeRaw) || undefined;
  const instagramHandle = normalizeInstagramHandle(instagramRaw) || undefined;
  if (youtubeRaw && !youtubeChannel) {
    errors.push('YouTube channel is not a verifiable @handle, channel id, or youtube.com URL.');
  }
  if (instagramRaw && !instagramHandle) {
    errors.push('Instagram handle is not a verifiable handle or instagram.com profile URL.');
  }
  if (!youtubeChannel && !instagramHandle && !youtubeRaw && !instagramRaw) {
    errors.push('Add the client\u2019s YouTube channel and/or Instagram handle.');
  }

  let authorization: AgencyAuthorization | null = null;
  if (input.authorization !== null && input.authorization !== undefined) {
    if (!isRecord(input.authorization)) {
      errors.push('Authorization is corrupt (not an object).');
    } else {
      const a = input.authorization;
      const authorisedBy = typeof a.authorisedBy === 'string' && !INVISIBLE.test(a.authorisedBy)
        ? clean(a.authorisedBy, 90) : '';
      const rawPlatforms = a.platforms;
      const platforms = Array.isArray(rawPlatforms)
        ? (rawPlatforms.filter(
            (p): p is AgencyPlatform => p === 'youtube' || p === 'instagram'
          ) as AgencyPlatform[])
        : [];
      const expiresAt = typeof a.expiresAt === 'string' ? a.expiresAt.trim() : '';
      if (!authorisedBy) {
        errors.push('Authorization needs who authorised the agency (creator or their representative).');
      }
      if (agencyTextUnsafe(a.authorisedBy) || agencyTextUnsafe(a.campaignName)
        || agencyTextUnsafe(a.note) || agencyTextUnsafe(a.revokedBy)) {
        errors.push('Authorization text carries a sensitive identifier or a guarantee/clearance/non-commercial claim — a claim is not authorisation; withheld and never recorded as cleared.');
      }
      if (!Array.isArray(rawPlatforms) || platforms.length === 0 ||
          platforms.length !== rawPlatforms.length) {
        errors.push('Authorization must cover at least one platform (YouTube and/or Instagram), with no unknown platform entries.');
      }
      if (!isRealIsoDate(expiresAt)) {
        errors.push('Authorization expiry must be a real calendar date (YYYY-MM-DD).');
      } else if (isValidIsoDateTime(nowIso) && expiresAt < nowIso.slice(0, 10)) {
        errors.push(
          `Authorization already expired on ${expiresAt} — renew it with the creator or remove the authorization; an expired permission cannot be recorded as fresh.`
        );
      } else if (isValidIsoDateTime(nowIso)
        && Date.parse(`${expiresAt}T00:00:00Z`) > Date.parse(nowIso) + MAX_AUTHORIZATION_HORIZON_MS) {
        // Batch41: a 9999 expiry is not a plausible permission horizon.
        errors.push(
          `Authorization expiry ${expiresAt} is over 5 years out — implausible permission horizon; re-attest with a real expiry date.`
        );
      }
      // A supplied attestedAt (edit/revoke round-trip) is preserved
      // when valid so an edit never falsifies the attestation time;
      // junk is refused rather than stored.
      let attestedAt = nowIso;
      if (a.attestedAt !== undefined && a.attestedAt !== null && a.attestedAt !== '') {
        if (!isValidIsoDateTime(a.attestedAt)) {
          errors.push('Authorization attestedAt is not a valid ISO timestamp.');
        } else if (isValidIsoDateTime(nowIso)
          && Date.parse(a.attestedAt) > Date.parse(nowIso) + CLOCK_SKEW_MS) {
          // Batch41: a permission attested tomorrow authorises
          // nothing today — never stored as a fresh authorization.
          errors.push('Authorization attestedAt is in the future — a permission attested tomorrow authorises nothing today.');
        } else {
          attestedAt = a.attestedAt;
        }
      }
      let revokedAt: string | undefined;
      if (a.revokedAt !== undefined && a.revokedAt !== null && a.revokedAt !== '') {
        if (isValidIsoDateTime(a.revokedAt)) {
          revokedAt = a.revokedAt;
          warnings.push(
            'This authorization is recorded as revoked — it stays on file for audit and blocks clipping, approval and export until the creator authorises the agency again.'
          );
        } else {
          errors.push('Revocation timestamp is unparseable — fix the record; do not clip.');
        }
      }
      if (errors.length === 0) {
        authorization = {
          authorisedBy,
          platforms: [...new Set(platforms)],
          campaignName: (typeof a.campaignName === 'string' && !INVISIBLE.test(a.campaignName) ? clean(a.campaignName, 90) : '') || campaignName || undefined,
          expiresAt,
          attestedAt,
          note: (typeof a.note === 'string' ? clean(stripInvisible(a.note), 300) : '') || undefined,
          // Revocation round-trips through the existing client PUT: a
          // revoked record stays on file for audit and blocks at once.
          ...(revokedAt
            ? { revokedAt, revokedBy: (typeof a.revokedBy === 'string' ? clean(stripInvisible(a.revokedBy), 90) : '') || undefined }
            : {}),
        };
      }
    }
  } else {
    warnings.push('No authorization on file — client can be recorded, but no clip actions until authorization is recorded.');
  }
  if (errors.length > 0) return { ok: false, errors, warnings };
  return {
    ok: true,
    errors,
    warnings,
    client: { name, youtubeChannel, instagramHandle, campaignName, authorization },
  };
}

export type AuthorizationState =
  | 'active' | 'missing' | 'expired' | 'platform_not_covered' | 'revoked'
  /** Corrupt record / clock / platform — never treated as active. */
  | 'invalid';

export interface AuthorizationVerdict {
  state: AuthorizationState;
  ok: boolean;
  error?: string;
  expiresAt?: string;
}

/**
 * The authorization gate. `now` is injectable for tests. Expiry is
 * end-of-day on the recorded date. Platform scope is enforced when a
 * platform is given ('upload' items need any active authorization).
 * Batch32 fail-closed: an invalid clock, unknown platform, string
 * "platforms" (substring match), non-calendar expiry, missing
 * authoriser, or unparseable revocation can never read as active.
 * Batch41: attestedAt must exist and not be future, and the expiry
 * horizon is capped at 5 years (2999 attestation + 9999 expiry
 * previously read active).
 */
export function checkAuthorization(
  client: Pick<AgencyClientRecord, 'name' | 'authorization'>,
  platform: AgencyPlatform | 'upload',
  now: Date = new Date()
): AuthorizationVerdict {
  const invalid = (error: string, expiresAt?: string): AuthorizationVerdict =>
    ({ state: 'invalid', ok: false, error, expiresAt });
  // Batch 106: snapshot client/authorization getter-safely; an
  // unreadable record/clock fails closed generic, never echoing.
  if (isRecord(client)) {
    const snapClient = snapshotFields(client as Record<string, unknown>,
      ['name', 'campaignName', 'instagramHandle', 'youtubeChannel',
        'authorization']);
    if (!snapClient) {
      return invalid('Agency client record could not be read — authorization cannot be verified. Clipping is blocked.');
    }
    snapClient.authorization = snapshotAuthorization(snapClient.authorization);
    if (snapClient.authorization === UNREADABLE) {
      return invalid('Authorization record could not be read — authorization cannot be verified. Clipping is blocked.');
    }
    client = snapClient as typeof client;
  }
  try {
    if (now instanceof Date) now.getTime();
  } catch {
    return invalid('Clock reading is invalid/unmeasured — authorization cannot be called active. Clipping is blocked.');
  }
  if (!isRecord(client) || typeof client.name !== 'string' || !client.name.trim()) {
    return invalid('Agency client record is missing or unnamed — authorization cannot be verified. Clipping is blocked.');
  }
  const displayName = agencyTextUnsafe(client.name) ? 'this client' : client.name;
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) {
    return invalid(`Clock reading is invalid/unmeasured — authorization for ${displayName} cannot be called active. Clipping is blocked.`);
  }
  if (platform !== 'youtube' && platform !== 'instagram' && platform !== 'upload') {
    return invalid('Unknown platform — authorization scope cannot be verified. Clipping is blocked.');
  }
  if (agencyTextUnsafe(client.name)
    || agencyTextUnsafe((client as Record<string, unknown>).campaignName)) {
    return invalid('Client identity text carries a sensitive identifier or a guarantee/clearance/non-commercial claim — authorization cannot be verified from a claim. Clipping is blocked.');
  }
  const auth = client.authorization;
  if (!auth) {
    return {
      state: 'missing',
      ok: false,
      error: `No authorization on file for ${displayName}. Record who authorised the agency, the platforms in scope, and an expiry date before clipping client content.`,
    };
  }
  if (!isRecord(auth)) {
    return invalid(`Authorization record for ${displayName} is corrupt (not an object). Clipping is blocked until it is repaired.`);
  }
  if (auth.revokedAt !== undefined && auth.revokedAt !== null && auth.revokedAt !== '') {
    if (!isValidIsoDateTime(auth.revokedAt)) {
      return invalid(
        `Authorization for ${displayName} has an unparseable revocation timestamp — treat as revoked and fix the record. Clipping, approval and clip export are blocked.`,
        isRealIsoDate(auth.expiresAt) ? auth.expiresAt : undefined
      );
    }
    return {
      state: 'revoked',
      ok: false,
      expiresAt: isRealIsoDate(auth.expiresAt) ? auth.expiresAt : undefined,
      error: `Authorization for ${displayName} was revoked${auth.revokedBy && !agencyTextUnsafe(auth.revokedBy) ? ` by ${auth.revokedBy}` : ''} on ${auth.revokedAt.slice(0, 10)}. Clipping, approval and clip export are blocked until the creator authorises the agency again.`,
    };
  }
  if (typeof auth.authorisedBy !== 'string' || !auth.authorisedBy.trim()
    || INVISIBLE.test(auth.authorisedBy) || INVISIBLE.test(client.name)) {
    return invalid(`Authorization for ${displayName} does not record who authorised the agency (plain text). Clipping is blocked.`);
  }
  if (agencyTextUnsafe(auth.authorisedBy) || agencyTextUnsafe(auth.campaignName)
    || agencyTextUnsafe(auth.note) || agencyTextUnsafe(auth.revokedBy)) {
    return invalid(`Authorization for ${displayName} carries a sensitive identifier or a guarantee/clearance/non-commercial claim — a claim is not authorisation. Clipping is blocked.`);
  }
  const handle = (client as Record<string, unknown>).instagramHandle;
  // Batch 106: stored handle/channel identity is re-screened at
  // the gate, not only at intake.
  if (agencyTextUnsafe(handle)
    || agencyTextUnsafe((client as Record<string, unknown>).youtubeChannel)) {
    return invalid(`Client handle/channel identity for ${displayName} carries a sensitive identifier or a guarantee/clearance/non-commercial claim — identity unproven. Clipping is blocked.`);
  }
  if (typeof handle === 'string' && handle && (/^\.|\.$|\.\./.test(handle) || INVISIBLE.test(handle))) {
    return invalid(`Instagram handle for ${displayName} is not a real handle (leading/trailing/consecutive dots) — identity unproven. Clipping is blocked.`);
  }
  if (!isValidIsoDateTime(auth.attestedAt)) {
    return invalid(
      `Authorization for ${displayName} has no valid attestedAt — attestation time is evidence, never assumed. Clipping is blocked.`,
      isRealIsoDate(auth.expiresAt) ? auth.expiresAt : undefined
    );
  }
  if (Date.parse(auth.attestedAt) > now.getTime() + CLOCK_SKEW_MS) {
    return invalid(
      `Authorization for ${displayName} was attested in the future (${auth.attestedAt}) — a permission attested tomorrow authorises nothing today. Clipping is blocked.`,
      isRealIsoDate(auth.expiresAt) ? auth.expiresAt : undefined
    );
  }
  if (!Array.isArray(auth.platforms) || auth.platforms.length === 0 ||
      !auth.platforms.every((p) => p === 'youtube' || p === 'instagram')) {
    return invalid(
      `Authorization for ${displayName} has a corrupt platform scope (must be a list of youtube/instagram). Clipping is blocked.`,
      isRealIsoDate(auth.expiresAt) ? auth.expiresAt : undefined
    );
  }
  if (!isRealIsoDate(auth.expiresAt)) {
    return invalid(
      `Authorization expiry for ${displayName} is not a real calendar date — the corrupt value is withheld, never echoed. Clipping is blocked until the record is repaired.`
    );
  }
  const expiryEnd = Date.parse(`${auth.expiresAt}T23:59:59.999Z`);
  if (now.getTime() > expiryEnd) {
    return {
      state: 'expired',
      ok: false,
      expiresAt: auth.expiresAt,
      error: `Authorization for ${displayName} expired on ${auth.expiresAt}. Renew it with the creator before making new clips.`,
    };
  }
  if (Date.parse(`${auth.expiresAt}T00:00:00Z`) > now.getTime() + MAX_AUTHORIZATION_HORIZON_MS) {
    return invalid(
      `Authorization expiry for ${displayName} (${auth.expiresAt}) is over 5 years out — implausible permission horizon; re-attest with a real expiry. Clipping is blocked.`,
      auth.expiresAt
    );
  }
  if (platform !== 'upload' && !auth.platforms.includes(platform)) {
    return {
      state: 'platform_not_covered',
      ok: false,
      expiresAt: auth.expiresAt,
      error: `Authorization for ${displayName} covers ${auth.platforms.join(' + ')}, not ${platform}. Extend the authorization before clipping from ${platform}.`,
    };
  }
  return { state: 'active', ok: true, expiresAt: auth.expiresAt };
}

export interface ClipSegmentValidation {
  ok: boolean;
  startSec?: number;
  endSec?: number;
  durationSec?: number;
  warnings: string[];
  error?: string;
}

/**
 * Segment must be start<end and, when duration is known, inside it.
 * Batch32: no Number() coercion (null/true/''/'5' are corrupt, not
 * 0/1/0/5) and a corrupt known duration blocks instead of passing
 * unverified; an absent duration is a disclosed unmeasured warning.
 */
export function validateClipSegment(
  startSec: unknown,
  endSec: unknown,
  knownDurationSec?: number | null
): ClipSegmentValidation {
  const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
  if (!isNum(startSec) || !isNum(endSec) || startSec < 0 || endSec <= startSec) {
    return {
      ok: false,
      warnings: [],
      error: 'Segment needs a start before its end (both finite numbers of seconds, start at or after 0).',
    };
  }
  if (knownDurationSec !== undefined && knownDurationSec !== null &&
      (!isNum(knownDurationSec) || knownDurationSec <= 0)) {
    return {
      ok: false,
      warnings: [],
      error: 'Known video duration is unmeasured/corrupt — the segment cannot be verified inside the video.',
    };
  }
  const base = { startSec, endSec };
  const durationSec = Math.round((base.endSec - base.startSec) * 100) / 100;
  if (knownDurationSec != null && base.endSec > knownDurationSec) {
    return {
      ok: false,
      warnings: [],
      error: `Segment ends at ${base.endSec}s but the video is ${knownDurationSec}s long. Pick a moment inside the video.`,
    };
  }
  const warnings: string[] = [];
  if (knownDurationSec === undefined || knownDurationSec === null) {
    warnings.push('Video duration unmeasured — segment bounds verified only against themselves, not the source.');
  }
  if (durationSec > 60) {
    warnings.push(
      `Segment is ${durationSec}s — long for a reel. The built draft caps at 30s; a tighter moment usually performs better.`
    );
  }
  if (durationSec < 3) {
    warnings.push(`Segment is only ${durationSec}s — very short for a standalone reel.`);
  }
  return { ok: true, startSec: base.startSec, endSec: base.endSec, durationSec, warnings };
}

/**
 * Import-status state machine: metadata is not footage. Only a
 * supplied file (or a draft already built from one) can produce a
 * footage draft; everything else is a clip plan pending media.
 */
export function canBuildFootageDraft(
  item: Pick<AgencyLibraryItemRecord, 'importStatus'>,
  fileSuppliedNow: boolean
): { ok: boolean; mode: 'footage_draft' | 'clip_plan'; error?: string } {
  const importStatus = isRecord(item)
    ? readField(item as Record<string, unknown>, 'importStatus')
    : undefined;
  if (fileSuppliedNow === true ||
      importStatus === 'file_supplied' || importStatus === 'draft_built') {
    return { ok: true, mode: 'footage_draft' };
  }
  return {
    ok: false,
    mode: 'clip_plan',
    error:
      'No media file for this library item yet, so this stays a clip plan. Supply the client\u2019s file (or connect their account once OAuth is configured) to build the footage draft — ProofCut does not download from YouTube/Instagram.',
  };
}

const IMPORT_STATUSES = new Set([
  'metadata_only', 'import_pending', 'file_supplied', 'draft_built',
]);

/**
 * Batch41: unknown status/event mints nothing. A garbage event
 * previously minted import_pending and garbage status + draft_built
 * minted draft_built. draft_built requires a supplied file: either
 * the item already records file_supplied/draft_built, or the caller
 * passes fileSupplied evidence for the file it just built from.
 * Corrupt current state degrades to metadata_only (no footage).
 */
export function nextImportStatus(
  current: AgencyImportStatus,
  event: 'file_supplied' | 'draft_built' | 'oauth_connected',
  evidence?: { fileSupplied?: boolean }
): AgencyImportStatus {
  if (!IMPORT_STATUSES.has(current as string)) return 'metadata_only';
  if (event === 'draft_built') {
    return current === 'file_supplied' || current === 'draft_built'
      || (isRecord(evidence)
        && readField(evidence as Record<string, unknown>, 'fileSupplied') === true)
      ? 'draft_built'
      : current;
  }
  if (event === 'file_supplied') {
    return current === 'draft_built' ? 'draft_built' : 'file_supplied';
  }
  if (event === 'oauth_connected') {
    // Account listing becomes possible; existing metadata records
    // stay honest until media actually arrives.
    return current === 'metadata_only' ? 'import_pending' : current;
  }
  return current;
}

export type AgencyDecisionActor = 'internal' | 'client';
export type AgencyDecisionAction = 'approve' | 'rework' | 'reject';

export interface AgencyDecisionResult {
  ok: boolean;
  status?: AgencyClipStatus;
  error?: string;
}

const AGENCY_CLIP_STATUSES = new Set([
  'clip_plan', 'pending_internal_approval', 'pending_client_approval',
  'approved', 'rework_requested', 'rejected',
]);

/**
 * Two-stage approval: agency internal first, then the creator client.
 * A clip plan (no footage yet) cannot be approved by anyone. Rejected
 * and approved are terminal. Approval never publishes anything.
 * Batch32 fail-closed: an unknown/corrupt status, actor, or action
 * is refused outright — it can never fall through into the client
 * branch and approve itself.
 */
export function decideAgencyClip(
  current: Pick<AgencyClipDraftRecord, 'status'>,
  actor: AgencyDecisionActor,
  action: AgencyDecisionAction
): AgencyDecisionResult {
  const statusValue = isRecord(current)
    ? readField(current as Record<string, unknown>, 'status')
    : undefined;
  if (!isRecord(current) || typeof statusValue !== 'string' ||
      !AGENCY_CLIP_STATUSES.has(statusValue)) {
    return {
      ok: false,
            error: 'Unknown clip status — a corrupt status can never be approved. Repair the record first.',
    };
  }
  if (actor !== 'internal' && actor !== 'client') {
    return { ok: false, error: 'Unknown decision actor.' };
  }
  if (action !== 'approve' && action !== 'rework' && action !== 'reject') {
    return { ok: false, error: 'Unknown decision action.' };
  }
  const status = statusValue as AgencyClipStatus;
  if (status === 'rejected') {
    return { ok: false, error: 'This clip was rejected. Build a new clip to try again.' };
  }
  if (status === 'approved') {
    return { ok: false, error: 'This clip is already approved by agency and client.' };
  }
  if (status === 'clip_plan') {
    return {
      ok: false,
      error:
        'This is a clip plan with no footage yet. Supply the media file and build the draft before anyone approves it.',
    };
  }
  if (status === 'rework_requested') {
    return { ok: false, error: 'Rework was already requested; rebuild the clip to continue.' };
  }
  if (status === 'pending_internal_approval') {
    if (actor !== 'internal') {
      return { ok: false, error: 'Agency internal approval comes first, then the client sees it.' };
    }
    if (action === 'approve') return { ok: true, status: 'pending_client_approval' };
    if (action === 'rework') return { ok: true, status: 'rework_requested' };
    return { ok: true, status: 'rejected' };
  }
  // status === 'pending_client_approval' (only remaining known status)
  if (actor !== 'client') {
    return {
      ok: false,
      error: 'Internal approval is done — this clip is waiting on the creator client\u2019s decision.',
    };
  }
  if (action === 'approve') return { ok: true, status: 'approved' };
  if (action === 'rework') return { ok: true, status: 'rework_requested' };
  return { ok: true, status: 'rejected' };
}

// ── OAuth readiness (config detection only, never faked) ────────────

export interface OAuthPlatformStatus {
  platform: AgencyPlatform;
  label: string;
  configured: boolean;
  /** Secret names present in config (names only, never values). */
  presentSecrets: string[];
  /** Exact secret names Shiv must create himself in AI Studio Secrets. */
  missingSecrets: string[];
  statusLine: string;
  setupStep: string;
}

const OAUTH_REQUIREMENTS: Array<{
  platform: AgencyPlatform;
  label: string;
  required: string[];
  setupStep: string;
}> = [
  {
    platform: 'youtube',
    label: 'YouTube (creator-granted OAuth)',
    required: ['YOUTUBE_OAUTH_CLIENT_ID', 'YOUTUBE_OAUTH_CLIENT_SECRET'],
    setupStep:
      'In Google Cloud Console (free): create a project, enable YouTube Data API v3, create an OAuth 2.0 Client ID (Web application), then add YOUTUBE_OAUTH_CLIENT_ID and YOUTUBE_OAUTH_CLIENT_SECRET in AI Studio Secrets. The creator then grants access to their own channel; ProofCut lists only that channel\u2019s videos. YOUTUBE_API_KEY / YOUTUBE_CLIENT_ID alone are not OAuth and do not connect an account.',
  },
  {
    platform: 'instagram',
    label: 'Instagram (creator-granted Meta OAuth)',
    required: ['META_APP_ID', 'META_APP_SECRET'],
    setupStep:
      'In Meta for Developers (free): create an app, add Instagram Graph API, then add META_APP_ID and META_APP_SECRET in AI Studio Secrets. The creator connects their Creator/Business Instagram account and grants access; ProofCut lists only that account\u2019s media. INSTAGRAM_ACCESS_TOKEN alone is a manual token, not an account connection flow.',
  },
];

/**
 * Detects official account-connection config from secret NAMES present
 * in the environment. Values are never read into the result. Without
 * both secrets a platform is plainly "not connected".
 */
const OAUTH_PLACEHOLDER =
  /^(false|true|todo|changeme|placeholder|xxx+|none|null|undefined)$/i;

export function oauthConfigStatus(env: Record<string, string | undefined>): OAuthPlatformStatus[] {
  // Batch41: placeholder values ("false"/"TODO") never count as
  // configured; a null/non-object env or non-string value degrades
  // to not-connected instead of throwing.
  const source: Record<string, unknown> = isRecord(env) ? env : {};
  const present = (name: string): boolean => {
    const v = readField(source, name);
    // Batch 67: a 1-char value is not a plausible OAuth secret/id.
    return typeof v === 'string' && v.trim().length >= 16
      && v.trim().length <= 512 && !/\s/.test(v.trim())
      && !INVISIBLE.test(v) && !OAUTH_PLACEHOLDER.test(v.trim());
  };
  return OAUTH_REQUIREMENTS.map((req) => {
    const presentSecrets = req.required.filter(present);
    const missingSecrets = req.required.filter((name) => !present(name));
    const configured = missingSecrets.length === 0;
    return {
      platform: req.platform,
      label: req.label,
      configured,
      presentSecrets,
      missingSecrets,
      statusLine: configured
        ? `${req.label}: developer app configured — creator account connection can be enabled. No account is connected until a creator grants access.`
        : `${req.label}: not connected — add ${missingSecrets.join(' and ')} in AI Studio Secrets (free developer app, created by you).`,
      setupStep: req.setupStep,
    };
  });
}

export const AGENCY_LICENCE_NOTE =
  'Client-authorized clipping: authorization recorded by the agency and snapshotted on this draft; ProofCut did not independently verify the agreement. Only post within the authorized platforms and dates.';

export function authorizationSnapshot(
  client: AgencyClientRecord
): AgencyClipDraftRecord['authorizationSnapshot'] {
  // Batch 106: snapshot client/authorization getter-safely; an
  // unreadable record snapshots as not recorded, never echoing.
  const snapClient = isRecord(client)
    ? snapshotFields(client as Record<string, unknown>,
        ['campaignName', 'authorization'])
    : null;
  const snapAuth = snapClient
    ? snapshotAuthorization(snapClient.authorization) : null;
  const auth = isRecord(snapAuth) ? snapAuth : null;
  const clientCampaign = snapAuth === UNREADABLE
    ? undefined : snapClient?.campaignName;
  // Batch41: snapshot carries revocation (a revoked authorization
  // previously snapshotted with no revoked flag), and bidi/invisible
  // or non-string fields never pass through as evidence.
  const cleanField = (v: unknown, max: number): string | undefined => {
    if (typeof v !== 'string') return undefined;
    if (agencyTextUnsafe(v)) return undefined;
    const cleaned = clean(stripInvisible(v), max);
    return cleaned || undefined;
  };
  const revokedAt = typeof auth?.revokedAt === 'string' && auth.revokedAt.trim()
    ? (isValidIsoDateTime(auth.revokedAt) ? auth.revokedAt : 'unparseable — treat as revoked')
    : undefined;
  return {
    authorisedBy: cleanField(auth?.authorisedBy, 90) ?? 'not recorded',
    // Never snapshot a corrupt platform scope as if it were evidence.
    platforms: Array.isArray(auth?.platforms)
      ? [...new Set(auth.platforms.filter(
          (p): p is AgencyPlatform => p === 'youtube' || p === 'instagram'
        ))]
      : [],
    expiresAt: isRealIsoDate(auth?.expiresAt) ? auth.expiresAt : 'not recorded',
    campaignName: cleanField(auth?.campaignName, 90)
      ?? cleanField(clientCampaign, 90),
    ...(revokedAt
      ? { revokedAt, revokedBy: cleanField(auth?.revokedBy, 90) }
      : {}),
  };
}


// ── Clip export gate + audit-log CSV export (review-fix round) ─────

/**
 * Download / manual-posting gate for an agency clip. Approval alone
 * is not enough: authorization is re-checked at export time, so a
 * revocation (or expiry) after approval blocks export immediately.
 * The audit-log CSV below is deliberately NOT gated this way — the
 * audit trail is needed most after a revocation.
 */
export function agencyClipExportGate(
  clip: Pick<AgencyClipDraftRecord, 'status' | 'platform'>,
  client: Pick<AgencyClientRecord, 'name' | 'authorization'> | null,
  now: Date = new Date()
): { ok: boolean; error?: string } {
  // Batch41: a corrupt clip record blocks, never throws.
  if (!isRecord(clip)) {
    return { ok: false, error: 'This clip record is corrupt, so it cannot be exported or posted.' };
  }
  const clipSnap = snapshotFields(clip as Record<string, unknown>,
    ['status', 'platform']);
  if (!clipSnap) {
    return { ok: false, error: 'This clip record could not be read, so it cannot be exported or posted.' };
  }
  if (clipSnap.status !== 'approved') {
    return {
      ok: false,
      error: 'This clip is not approved by agency and client yet, so it cannot be exported or posted.',
    };
  }
  if (!client) {
    return {
      ok: false,
      error: 'The agency client record for this clip no longer exists, so authorization cannot be verified. Export is blocked.',
    };
  }
  const verdict = checkAuthorization(client,
    clipSnap.platform as AgencyPlatform, now);
  if (!verdict.ok) return { ok: false, error: `${verdict.error} Export is blocked.` };
  return { ok: true };
}

export const AUDIT_CSV_COLUMNS = Object.freeze([
  'timestamp', 'stage', 'action', 'why', 'evidence', 'model', 'cost_usd', 'cost_inr', 'prev_hash', 'hash',
] as const);

export interface AuditCsvExport {
  csv: string;
  /** Event rows exported (corrupt rows included as degraded rows). */
  eventCount: number;
  /** True when any part of the log was corrupt and degraded. */
  degraded: boolean;
  warnings: string[];
}

const MAX_AUDIT_CSV_ROWS = 100_000;
// Batch 77 (batch76 hunt #5): bounded cells so an export cannot
// balloon through a few giant fields; truncation is disclosed.
const MAX_AUDIT_CELL_CHARS = 1_000;
// Invisible/bidi/format characters: stripped from every cell so a
// formula cannot hide behind them ('\u200B=cmd', '\u202E=HYPERLINK'
// shipped verbatim before batch40) and evidence cannot spoof text.
const INVISIBLE_CSV_CHARS = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}\uFE00-\uFE0F]/gu;
// Other C0/C1 controls (tab/CR/LF kept: RFC4180 quoting handles them).
const CONTROL_CSV_CHARS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g;
// Leading padding a spreadsheet may skip before deciding a cell is a
// formula: ASCII/Unicode spaces, tabs, CR/LF, BOM/zero-width (already
// stripped above, kept here as defence in depth).
const FORMULA_LEADING_PAD = /^[\s\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff\u200b-\u200f\u202a-\u202e]*/;
// Formula/DDE starters incl. fullwidth lookalikes some sheets fold:
// = + - @ | % and their fullwidth forms.
const FORMULA_STARTER = /^[=+\-@|%\uFF1D\uFF0B\uFF0D\uFF20\uFF5C\uFF05]/;
// Plain DDE shape: 'cmd|...' / 'MSEXCEL|...' with no leading '='.
const DDE_SHAPE = /^[A-Za-z][A-Za-z0-9_.-]*\s*\|/;

interface CellResult { text: string; notes: string[] }

function csvCell(value: unknown): CellResult {
  const notes: string[] = [];
  let text: string;
  if (value === null || value === undefined) text = '';
  else if (typeof value === 'string') text = value;
  else if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') text = String(value);
  else {
    // Objects/arrays/functions/symbols in a text field are corrupt
    // records, not '[object Object]' evidence.
    text = '[corrupt value]';
    notes.push('non-text value replaced');
  }
  // Truncate before screening: only the retained text can ship,
  // and the sensitive screen never folds an unbounded cell.
  if (text.length > MAX_AUDIT_CELL_CHARS) {
    text = text.slice(0, MAX_AUDIT_CELL_CHARS);
    notes.push(`cell truncated at ${MAX_AUDIT_CELL_CHARS} chars`);
  }
  if (agencyTextUnsafe(text, true)) {
    // Batch 67: audit export must not echo phone/email/guarantee/
    // clearance cells; withheld whole and disclosed as degraded.
    // Batch 77: the screen folds Unicode digit scripts + leet.
    return { text: '[withheld sensitive/claim text]', notes: [...notes, 'sensitive/guarantee/clearance cell withheld'] };
  }
  const stripped = text.replace(INVISIBLE_CSV_CHARS, '').replace(CONTROL_CSV_CHARS, '');
  if (stripped !== text) notes.push('invisible/control characters stripped');
  text = stripped;
  // Spreadsheet formula-injection guard: after any leading padding,
  // a formula/DDE starter must open as text, never as a formula.
  const unpadded = text.replace(FORMULA_LEADING_PAD, '');
  if (FORMULA_STARTER.test(unpadded) || DDE_SHAPE.test(unpadded)) {
    text = `'${text}`;
    notes.push('formula-shaped cell neutralised');
  }
  return {
    text: /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text,
    notes,
  };
}

/** Sane exported cost figure, or 'unknown' — never NaN/Infinity/absurd. */
function csvCost(value: unknown, max: number): CellResult {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= max) {
    return { text: String(value), notes: [] };
  }
  return { text: 'unknown', notes: ['corrupt cost exported as unknown'] };
}

function degradedRow(action: string, why: string): string {
  return ['', 'CORRUPT_AUDIT_RECORD', action, why, '', '', 'unknown', 'unknown', '', '']
    .map((c) => csvCell(c).text)
    .join(',');
}

/**
 * Audit log as CSV (RFC 4180 quoting, CRLF rows, oldest first so the
 * file reads chronologically). Pure: the UI downloads this directly
 * and the server endpoint serves the same string.
 *
 * Batch 40 (batch39 hunt #6): NEVER throws on a corrupt log. A
 * non-array log, null/non-object rows, non-text fields, absurd
 * timestamps and NaN/Infinity/absurd costs degrade to disclosed
 * rows/'unknown' figures with warnings, instead of throwing (null
 * workspace, string auditLog, null event) or shipping NaN/Infinity
 * and invisible-prefixed formulas verbatim.
 */
function auditLogToCsvDetailedInner(events: unknown): AuditCsvExport {
  const warnings: string[] = [];
  if (!Array.isArray(events)) {
    const why = 'Export degraded: audit log was not an array; no events could be exported. Repair the workspace record.';
    return {
      csv: [AUDIT_CSV_COLUMNS.join(','), degradedRow('Audit export degraded', why)].join('\r\n') + '\r\n',
      eventCount: 0,
      degraded: true,
      warnings: [why],
    };
  }
  const omitted = Math.max(0, events.length - MAX_AUDIT_CSV_ROWS);
  const capped = omitted ? events.slice(0, MAX_AUDIT_CSV_ROWS) : events;
  // Sort a copy by timestamp text; corrupt timestamps sort last and
  // are disclosed in their row, never crash localeCompare.
  const decorated = capped.map((event, index) => {
    let ts = '';
    try {
      const raw = (event as AuditEvent | null)?.timestamp;
      ts = typeof raw === 'string' ? raw : '';
    } catch { ts = ''; }
    return { event, index, ts, validTs: isValidIsoDateTime(ts) };
  });
  decorated.sort((a, b) =>
    a.validTs === b.validTs ? (a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : a.index - b.index) : a.validTs ? -1 : 1
  );
  const rows: string[] = [];
  let degraded = omitted > 0;
  if (omitted) warnings.push(`Export degraded: ${omitted} audit row(s) omitted past the ${MAX_AUDIT_CSV_ROWS}-row export cap.`);
  for (const { event, validTs } of decorated) {
    try {
      if (!event || typeof event !== 'object' || Array.isArray(event)) {
        degraded = true;
        warnings.push('Corrupt audit row exported as a degraded row.');
        rows.push(degradedRow('Corrupt audit row', 'Export degraded: this audit row was not an object; its contents could not be exported.'));
        continue;
      }
      const e = event as AuditEvent;
      const notes: string[] = [];
      if (!validTs) notes.push('timestamp corrupt');
      const cells = [
        csvCell(e.timestamp), csvCell(e.stage), csvCell(e.action), csvCell(e.why),
        csvCell(e.evidence), csvCell(e.model ?? ''),
        csvCost(e.costUsd, 1_000_000), csvCost(e.costInr, 100_000_000),
        csvCell(e.prevHash ?? ''), csvCell(e.hash ?? ''),
      ];
      for (const c of cells) notes.push(...c.notes);
      const uniqueNotes = [...new Set(notes)];
      if (uniqueNotes.length) {
        degraded = true;
        warnings.push(`Audit row degraded: ${uniqueNotes.join('; ')}.`);
        // Disclose in the why cell (rebuilt through the same guard).
        const why = csvCell(`${typeof e.why === 'string' ? e.why : ''} [export note: ${uniqueNotes.join('; ')}]`);
        cells[3] = why;
      }
      rows.push(cells.map((c) => c.text).join(','));
    } catch {
      degraded = true;
      warnings.push('Unreadable audit row exported as a degraded row.');
      rows.push(degradedRow('Unreadable audit row', 'Export degraded: this audit row could not be read; its contents could not be exported.'));
    }
  }
  if (omitted) {
    rows.push(degradedRow('Audit export truncated', `Export degraded: ${omitted} further audit row(s) omitted past the ${MAX_AUDIT_CSV_ROWS}-row export cap.`));
  }
  return {
    csv: [AUDIT_CSV_COLUMNS.join(','), ...rows].join('\r\n') + '\r\n',
    eventCount: capped.length,
    degraded,
    warnings: [...new Set(warnings)],
  };
}

export function auditLogToCsvDetailed(events: unknown): AuditCsvExport {
  // Batch 106: an unreadable log (throwing getter/proxy) degrades
  // generic, never throws echoing.
  try {
    return auditLogToCsvDetailedInner(events);
  } catch {
    const why = 'Export degraded: audit log could not be read; no events could be exported. Repair the workspace record.';
    return {
      csv: [AUDIT_CSV_COLUMNS.join(','), degradedRow('Audit export degraded', why)].join('\r\n') + '\r\n',
      eventCount: 0,
      degraded: true,
      warnings: [why],
    };
  }
}

export function auditLogToCsv(events: AuditEvent[]): string {
  return auditLogToCsvDetailed(events).csv;
}

/** Both segments sanitised (batch32: a traversal date cannot inject path separators). */
export function auditCsvFilename(workspaceId: string, dateIso: string): string {
  let rawId = '';
  try { rawId = typeof workspaceId === 'string' ? workspaceId : ''; } catch { rawId = ''; }
  const safe = agencyTextUnsafe(rawId)
    ? 'workspace'
    : rawId.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60) || 'workspace';
  const safeDate = typeof dateIso === 'string' && isRealIsoDate(dateIso.slice(0, 10))
    ? dateIso.slice(0, 10)
    : 'undated';
  return `proofcut-audit-${safe}-${safeDate}.csv`;
}
