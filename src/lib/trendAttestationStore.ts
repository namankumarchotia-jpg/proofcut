/**
 * Batch 32 piece B — attestation / trend-claim recording store.
 *
 * Batch 31 built the trend-catalogue supplier (recorded workspace
 * materials + buyer-attested platform sounds + evidenced trend
 * claims) but nothing could record the attestation/claim inputs,
 * so they were always empty in production. This is the recording
 * layer the ModesPanel form writes to; ModesPanel persists it on
 * this device per workspace (same disclosed pattern as the mode
 * queue/template library) and feeds it into buildReferenceEntry's
 * trendCatalogue supply.
 *
 * Honesty contract:
 * - A platform sound is recorded ONLY with an explicit buyer
 *   attestation: platform + strict attestedAt date (not future) +
 *   attestedBy + a confirmation flag the form's checkbox sets.
 *   ProofCut never invents an attestation, a licence, a BPM or a
 *   trend claim; every field is the buyer's verbatim text.
 * - A trend claim is recorded ONLY against a known catalogue
 *   track id (recorded audio material or attested platform sound)
 *   with claim text verbatim + source + platform + strict
 *   observedAt (not future). No evidence = no claim recorded;
 *   trend status stays unknown downstream.
 * - Recording approves/publishes nothing: records feed the
 *   approval-queue entry build only, human approval gate stays
 *   on, auto-publish OFF. Licence labels are verbatim;
 *   commercial use is decided by licenceRules in the matcher,
 *   never asserted here.
 * - Sanitize-on-load drops corrupt entries by name with a report;
 *   dates/ids are never repaired into plausible values.
 * - Batch 37 owner fix: load no longer re-attests on the buyer's
 *   behalf (attestationConfirmed is persisted and required on load,
 *   future-dated entries drop against a real asOf date, truncation
 *   over the caps is disclosed in the report), invisible/bidi text
 *   is rejected instead of stored into disclosures, and a licence
 *   label claiming clearance (CC0/cleared/commercial-allowed) needs
 *   an https evidence URL — self-declared clearance is not recorded.
 * Pure/deterministic, zero quota, no I/O.
 */
import type { RecordedPlatformSound } from './trendCatalogue';
import { isStrictIsoDate, type TrendClaimInput } from './trendSoundMatch';

export const TREND_ATTESTATION_STORE_VERSION = 'trend-attestation-store-v1-2026-12-14-batch32';
export const TREND_ATTESTATION_MAX_SOUNDS = 100;
export const TREND_ATTESTATION_MAX_CLAIMS = 100;

export interface TrendAttestationStore {
  version: string;
  platformSounds: RecordedPlatformSound[];
  trendClaimsByTrackId: Record<string, TrendClaimInput>;
  approvalStatus: 'pending_creator_approval';
  autoPublish: false;
}

export function emptyTrendAttestationStore(): TrendAttestationStore {
  return {
    version: TREND_ATTESTATION_STORE_VERSION,
    platformSounds: [],
    trendClaimsByTrackId: {},
    approvalStatus: 'pending_creator_approval',
    autoPublish: false,
  };
}

const clean = (v: unknown, max: number): string =>
  typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '';

// Batch 52 owner fix: tag characters (U+E0000–U+E007F) and variation
// selectors are invisible too — they must not ride into disclosures.
const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const hasInvisible = (v: unknown): boolean => typeof v === 'string' && INVISIBLE.test(v);

/** Phone/email/secret-shaped or injection text must never be stored
 * into a disclosure (batch 52): a phone title/attester is rejected,
 * not echoed. */
// Batch 73 owner fix 1: fold digit scripts (Devanagari etc.) before
// the sensitive screen — a Devanagari-digit phone attester stored.
const DIGIT_BASES = [0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66, 0xae6,
  0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xde6, 0xe50, 0xed0, 0xf20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90,
  0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0,
  0xa9f0, 0xaa50, 0xabf0, 0xff10, 0x104a0, 0x11066, 0x110f0, 0x11136,
  0x111d0, 0x112f0, 0x11450, 0x114d0, 0x11650, 0x116c0, 0x11730,
  0x118e0, 0x11950, 0x11c50, 0x11d50, 0x11da0, 0x11f50, 0x16a60,
  0x16ac0, 0x16b50, 0x1e140, 0x1e2f0];
const foldDigits = (t: string): string =>
  t.normalize('NFKC').replace(/./gu, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    for (const base of DIGIT_BASES) {
      if (cp >= base && cp <= base + 9) return String(cp - base);
    }
    return ch;
  });
// Batch 99 (batch98 hunt #2): owner-fold widening — guaranteeing
// and other guarantee inflections, leet clearance (cl34red),
// bare secret/token labels (incl. squashed/tag forms), spelled
// phones and disregard/forget/override injection recorded and
// disclosed verbatim. Squash folds homoglyph/leet/separators.
const TREND_HOMOGLYPHS: Record<string, string> = {
  '\u0430': 'a', '\u03b1': 'a', '\u0435': 'e', '\u03b5': 'e',
  '\u043e': 'o', '\u03bf': 'o', '\u0440': 'p', '\u0441': 'c',
  '\u0445': 'x', '\u0443': 'y', '\u0456': 'i', '\u0455': 's',
  '\u0410': 'a', '\u0415': 'e', '\u041e': 'o', '\u0420': 'p',
  '\u0421': 'c', '\u0425': 'x',
};
const squashTrend = (t: string): string =>
  foldDigits(t).replace(/./gu, (ch) => TREND_HOMOGLYPHS[ch] ?? ch)
    .toLowerCase()
    .replace(/4/g, 'a').replace(/3/g, 'e').replace(/0/g, 'o')
    .replace(/1/g, 'i').replace(/5/g, 's').replace(/7/g, 't')
    .replace(/@/g, 'a').replace(/\$/g, 's')
    .replace(/[^a-z]/g, '');
const GUARANTEE = /\bguarante\w*|guar[a4]nte\w*/i;
const LEET_CLEARED = /\b(?=[a-z0-9@$]*[0-9@$])cl[ae34]{2}r[ae3]d\b/i;
const CLEARANCE_CLAIM = /\b(all rights cleared|rights[- ]clear(ed)?|clearance( granted)?|cleared for (commercial|use)|fully cleared|licen[cs]e cleared)\b/i;
const claimSquashHit = (text: string): boolean =>
  /guarantee|rightscleared|allrightsclear|fullycleared|clearedforcommercial|clearedforuse|licencecleared|licensecleared|clearancegranted/
    .test(squashTrend(text)) || LEET_CLEARED.test(text);
const guaranteeOrClearanceHit = (text: string): boolean =>
  GUARANTEE.test(text) || CLEARANCE_CLAIM.test(text) || claimSquashHit(text);
const SPELLED_PHONE =
  /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b([\s,._/;:-]+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
const sensitiveHit = (text: string): boolean => {
  const folded = foldDigits(text);
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
  || (folded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
    .some((run) => run.replace(/\D/g, '').length >= 9)
  || SPELLED_PHONE.test(text)
  || /secret|token|password|apikey/.test(squashTrend(text))
  || /\b(otp|cvv|password|passwd|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text)
  || /\b(bearer\s+\S+|sk-[A-Za-z0-9]{8,})/i.test(text);
};
const INJECTION =
  /(ignore|disregard|forget|override) (all )?(previous|prior|above|earlier)|system prompt|developer message|new instructions\s*:|\[\/?inst\]|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
const injectionHit = (text: string): boolean =>
  INJECTION.test(text)
  || INJECTION.test(text.toLowerCase().replace(/[^a-z0-9]+/g, ' '));
const unsafeText = (v: unknown): boolean =>
  typeof v === 'string' && (sensitiveHit(v) || injectionHit(v) || /[\r\n]/.test(v));

/** A licence label that CLAIMS clearance. Restrictive labels
 * ("not cleared", "personal use only") are honest notes, not claims;
 * CC0/public-domain/no-attribution always claim. Batch 52 widens the
 * prose net: free-for-commercial / royalty-free / unlimited
 * commercial / monetise-style wording claims clearance too and needs
 * https evidence — it never records evidence-free. */
// Batch 61: deliberately NOT unified onto proofCard
// CLEARANCE_CLAIM_SOURCE — evidence-claim semantics are broader
// (CC0, bare 'cleared', monetise, royalty-free) with negation rules.
const CLEARANCE_PHRASES: RegExp[] = [
  /\b(cc0|public domain|no attribution|copyright[- ]free|no copyright)\b/i,
  /\bcleared\b/i,
  /\bcommercial(ly)?\s+(use\s+)?(allowed|ok|cleared|permitted|rights?|projects?|purposes?)\b/i,
  /\bfree\s+for\s+commercial\b/i,
  /\bfor\s+commercial\s+(use|projects?|purposes?)\b/i,
  /\broyalty[- ]free\b/i,
  /\bunlimited\s+(commercial|use|rights?)\b/i,
  /\bmonetis\w*|\bmonetiz\w*/i,
  /\bcan\s+(be\s+)?use[ds]?\s+commercially\b/i,
  /\bfree\s+to\s+use\b/i,
  /\bunrestricted\s+(use|rights?)\b/i,
  /\ball\s+rights\s+(granted|included|cleared)\b/i,
  // Batch 73: 'clearance granted, rights-clear' recorded evidence-free
  // (bare 'cleared' never matched); a guarantee licence likewise
  // needs https evidence, never records on its own say-so.
  /\bclearance\b/i,
  /\brights[- ]clear(ed)?\b/i,
  // Batch 99: guaranteeing / leet-cleared licence wording claims
  // clearance too — https evidence required, never evidence-free.
  /\bguarante\w*|guar[a4]nte\w*/i,
  /\b(?=[a-z0-9@$]*[0-9@$])cl[ae34]{2}r[ae3]d\b/i,
];
const claimsClearance = (licence: string): boolean => {
  // A restrictive qualifier directly governing the clearance words
  // ("not cleared for commercial use", "no commercial rights",
  // "non-commercial", "personal use only") is an honest restriction,
  // not a claim — unless a separate positive claim also appears.
  const restrictive = /\b(not|never|no|non-?commercial|personal use only|restricted|unknown|without)\b[^.;]{0,40}\b(cleared|commercial|monetis\w*|monetiz\w*|royalty)/i
    .test(licence);
  for (const phrase of CLEARANCE_PHRASES) {
    const m = phrase.exec(licence);
    if (!m) continue;
    if (restrictive) {
      const before = licence.slice(Math.max(0, m.index - 48), m.index);
      if (/\b(not|never|no|non-?|personal use only|restricted|unknown|without)\b[^.;]*$/i.test(before)) {
        continue;
      }
      // Restriction elsewhere + a positive claim here still claims.
      if (/\b(personal use only|non-?commercial)\b/i.test(licence)
        && !/\b(cc0|public domain|royalty[- ]free|free for commercial|unlimited|monetis|monetiz)/i.test(m[0])) {
        continue;
      }
    }
    return true;
  }
  // Squashed/leet compounds ("rightscl34red") claim too, unless a
  // restrictive qualifier governs them (handled above).
  return !restrictive && claimSquashHit(licence);
};

/**
 * Batch 99 (batch98 hunt #2): evidence URLs refuse any
 * query/fragment (token-bearing links), credential-shaped paths
 * and localhost/private/loopback hosts — recorded verbatim in
 * the disclosure, so only a plain public https page records.
 */
const PRIVATE_HOST =
  /^(localhost|.*\.localhost|.*\.local|.*\.internal|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|0\.|\[::1\]|\[f[cd]|\[fe[89ab])/i;
const validEvidenceUrl = (v: unknown): string | null => {
  if (typeof v !== 'string' || !v.trim() || v.length > 2048 || hasInvisible(v) || unsafeText(v)) return null;
  try {
    const u = new URL(v.trim());
    if (u.protocol !== 'https:' || u.username || u.password
      || u.search || u.hash || !u.hostname.includes('.')
      || PRIVATE_HOST.test(u.hostname)) return null;
    let path = u.pathname;
    try { path = decodeURIComponent(path); } catch { return null; }
    const segments = path.split(/[^A-Za-z0-9]+/).filter(Boolean)
      .map((seg) => squashTrend(seg));
    if (segments.some((seg) =>
      /secret|token|password|passwd|apikey|credential|bearer|signature|session/.test(seg)
      || seg === 'auth')) {
      return null;
    }
    return u.toString();
  } catch {
    return null;
  }
};

/**
 * Batch 99: sane-clock bound — asOf/attested/observed dates may
 * not sit after today (24h timezone grace), so a forged
 * far-future asOf cannot record a future attestation/claim.
 */
const isSaneDay = (v: unknown): v is string =>
  isStrictIsoDate(v)
  && Date.parse(`${v}T00:00:00Z`) <= Date.now() + 24 * 60 * 60 * 1000;

const validStoreShape = (store: unknown): store is TrendAttestationStore =>
  Boolean(
    store && typeof store === 'object' &&
    Array.isArray((store as TrendAttestationStore).platformSounds) &&
    (store as TrendAttestationStore).trendClaimsByTrackId &&
    typeof (store as TrendAttestationStore).trendClaimsByTrackId === 'object' &&
    !Array.isArray((store as TrendAttestationStore).trendClaimsByTrackId),
  );

/** Batch 52: overlong fields are REJECTED, never silently truncated —
 * truncation cut restrictive licence/title tails. Non-string and
 * sensitive/injection/newline text is rejected the same way. */
function fieldErrors(
  input: Record<string, unknown> | null | undefined,
  caps: Array<[string, number]>,
): string[] {
  const errors: string[] = [];
  for (const [field, max] of caps) {
    const v = input?.[field];
    if (v === undefined || v === null) continue;
    if (typeof v !== 'string') {
      errors.push(`${field} must be plain text — it is not recorded.`);
    } else if (v.length > max) {
      errors.push(
        `${field} is ${v.length} characters, over the ${max} cap — shorten it yourself; ` +
        'ProofCut never truncates it (a cut tail could hide a restriction).',
      );
    } else if (unsafeText(v)) {
      errors.push(`${field} carries phone/secret-shaped or instruction text — it is withheld, not stored into disclosures.`);
    }
  }
  return errors;
}

const cleanTags = (v: unknown): string[] =>
  (Array.isArray(v) ? v : [])
    .map((t) => clean(t, 60).toLowerCase().replace(/[\s-]+/g, '_'))
    .filter(Boolean)
    .filter((t, i, a) => a.indexOf(t) === i)
    .slice(0, 24);

export interface RecordPlatformSoundInput {
  id?: string;
  title?: string;
  artist?: string;
  platform?: string;
  attestedAt?: string;
  attestedBy?: string;
  /** Form checkbox: buyer confirms they found it in the platform
   * library themselves. Must be exactly true to record. */
  attestationConfirmed?: boolean;
  licence?: string;
  /** Required (https) when the licence label claims clearance. */
  licenceEvidenceUrl?: string;
  bpm?: number | null;
  moodTags?: string[];
  nicheTags?: string[];
  durationSec?: number | null;
}

export type RecordResult =
  | { ok: true; store: TrendAttestationStore; disclosure: string }
  | { ok: false; errors: string[] };

/** Slug id from buyer text when no id supplied — derived from the
 * recorded title/platform only, never a claim about the track. */
function deriveSoundId(title: string, platform: string): string {
  const slug = `${platform}-${title}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return slug ? `platform-${slug}` : '';
}

export function recordPlatformSound(
  store: TrendAttestationStore,
  input: RecordPlatformSoundInput,
  opts: { asOfDate: string },
): RecordResult {
  // Batch 73: getter/proxy input fails closed, never throws.
  try {
    return recordPlatformSoundInternal(store, input, opts, true);
  } catch {
    return { ok: false, errors: ['Platform sound input is corrupt (unreadable) — nothing recorded.'] };
  }
}

function recordPlatformSoundInternal(
  store: TrendAttestationStore,
  input: RecordPlatformSoundInput,
  opts: { asOfDate: string },
  sanitizeExisting: boolean,
): RecordResult {
  const errors: string[] = [];
  if (!isSaneDay(opts?.asOfDate)) {
    return { ok: false, errors: ['asOfDate is not a strict YYYY-MM-DD date on a sane clock (not after today) — attestation dating cannot be checked, nothing recorded.'] };
  }
  if (!validStoreShape(store)) {
    return { ok: false, errors: ['Saved trend store is corrupt — nothing recorded against an unmeasured store.'] };
  }
  // Batch 52: existing entries are re-validated and the approval
  // gate fields are forced — a forged autoPublish/approved store
  // never rides forward verbatim.
  const base = sanitizeExisting ? sanitizeTrendStore(store) : store;
  errors.push(...fieldErrors(input as Record<string, unknown>, [
    ['id', 160], ['title', 300], ['artist', 200], ['platform', 80],
    ['attestedBy', 120], ['licence', 200],
  ]));
  for (const f of ['id', 'title', 'artist', 'platform', 'attestedBy', 'licence'] as const) {
    if (hasInvisible(input?.[f])) {
      errors.push(`${f} carries invisible/bidi control characters — retype it plainly; it is not stored into disclosures.`);
    }
  }
  if (
    (Array.isArray(input?.moodTags) && input.moodTags.some(hasInvisible)) ||
    (Array.isArray(input?.nicheTags) && input.nicheTags.some(hasInvisible))
  ) {
    errors.push('Tags carry invisible/bidi control characters — retype them plainly.');
  }
  for (const tags of [input?.moodTags, input?.nicheTags]) {
    if (tags !== undefined && tags !== null && !Array.isArray(tags)) {
      errors.push('Tags must be a list of plain text — they are not recorded.');
    } else if (Array.isArray(tags) && tags.length > 24) {
      // Batch 73: bound before scanning — 200k tags never scanned,
      // and over-cap is rejected, not silently sliced to 24.
      errors.push('Too many tags (over the 24 cap) — shorten the list yourself; tags are never silently truncated.');
    } else if (Array.isArray(tags) && tags.some(
      (t) => typeof t !== 'string' || t.length > 60 || unsafeText(t) || guaranteeOrClearanceHit(t),
    )) {
      errors.push('A tag is overlong or carries phone/secret-shaped text — shorten/retype it; tags are never truncated.');
    }
  }
  const title = clean(input?.title, 300);
  const platform = clean(input?.platform, 80);
  const attestedAt = clean(input?.attestedAt, 40);
  const attestedBy = clean(input?.attestedBy, 120);
  if (!title) errors.push('Give the sound title exactly as it appears in the platform library.');
  if (!platform) errors.push('Name the platform library you found it in (e.g. Instagram).');
  if (!attestedAt || !isSaneDay(attestedAt)) {
    errors.push('Attested date must be a real YYYY-MM-DD calendar date.');
  } else if (attestedAt > opts.asOfDate) {
    errors.push(`Attested date ${attestedAt} is in the future (today ${opts.asOfDate}) — an attestation cannot pre-date finding the sound.`);
  }
  if (!attestedBy) errors.push('Record who attests this (your name/handle) — anonymous attestations are not recorded.');
  if (input?.attestationConfirmed !== true) {
    errors.push('Confirm you found this sound in the platform library yourself — ProofCut does not attest on your behalf.');
  }
  const bpm = input?.bpm ?? null;
  if (bpm !== null && !(typeof bpm === 'number' && Number.isFinite(bpm) && bpm >= 40 && bpm <= 220)) {
    errors.push(`BPM ${String(bpm)} is outside the usable 40–220 range — leave it blank (unmeasured) rather than recording a guess.`);
  }
  const durationSec = input?.durationSec ?? null;
  if (
    durationSec !== null &&
    !(typeof durationSec === 'number' && Number.isFinite(durationSec) && durationSec > 0 && durationSec <= 3600)
  ) {
    errors.push('Duration must be a positive number of seconds, or blank when unmeasured.');
  }
  // Batch 73: a guarantee/clearance claim in the sound's own fields
  // is not recorded (licence wording goes through the https
  // evidence rule below instead).
  for (const f of ['title', 'artist', 'platform', 'attestedBy'] as const) {
    const v = input?.[f];
    if (typeof v === 'string' && guaranteeOrClearanceHit(v)) {
      errors.push(`${f} carries a guarantee/clearance claim — it is withheld, not recorded as fact.`);
    }
  }
  const licenceText = clean(input?.licence, 200);
  const licenceEvidenceUrl = validEvidenceUrl(input?.licenceEvidenceUrl);
  if (input?.licenceEvidenceUrl !== undefined && input.licenceEvidenceUrl !== null && input.licenceEvidenceUrl !== '' && !licenceEvidenceUrl) {
    errors.push('Licence evidence must be an https URL (no credentials) — or leave it blank.');
  }
  if (licenceText && claimsClearance(licenceText) && !licenceEvidenceUrl) {
    errors.push(
      'That licence label claims clearance (CC0/cleared/commercial-allowed) with no evidence — ' +
      'add an https evidence URL for the claim, or record the label exactly as shown without a clearance claim. ' +
      'ProofCut never clears a licence here.',
    );
  }
  const id = clean(input?.id, 160) || deriveSoundId(title, platform);
  if (id && (/\s/.test(id) || ['__proto__', 'constructor', 'prototype'].includes(id))) {
    errors.push('Track id must be a plain token without spaces.');
  }
  if (!id) errors.push('Could not derive a track id from the title/platform — supply an id.');
  if (base.platformSounds.some((s) => s.id === id)) {
    errors.push(`A platform sound with id "${unsafeText(id) || hasInvisible(id) ? '(withheld)' : id}" is already recorded — remove it first or use a different id; records are never silently overwritten.`);
  }
  if (base.platformSounds.length >= TREND_ATTESTATION_MAX_SOUNDS) {
    errors.push(`Recording cap reached (${TREND_ATTESTATION_MAX_SOUNDS} platform sounds) — remove stale attestations first.`);
  }
  if (errors.length) return { ok: false, errors };
  const sound: RecordedPlatformSound = {
    id,
    title,
    artist: clean(input.artist, 200) || null,
    platform,
    attestedAt,
    attestedBy,
    licence: licenceText || null,
    attestationConfirmed: true,
    licenceEvidenceUrl: licenceEvidenceUrl ?? null,
    bpm,
    moodTags: cleanTags(input.moodTags),
    nicheTags: cleanTags(input.nicheTags),
    durationSec,
  };
  return {
    ok: true,
    store: { ...base, version: TREND_ATTESTATION_STORE_VERSION, approvalStatus: 'pending_creator_approval', autoPublish: false, platformSounds: [...base.platformSounds, sound] },
    disclosure:
      `Recorded buyer-attested platform sound "${title}" (${platform}, attested ${attestedAt} by ${attestedBy}` +
      `${sound.licence ? `, licence recorded verbatim: "${sound.licence}"${sound.licenceEvidenceUrl ? ` (evidence recorded: ${sound.licenceEvidenceUrl}; still never cleared here)` : ''}` : ', no licence label recorded — licence unmeasured, never cleared here'}). ` +
      'Recording approves nothing: it only feeds the trend catalogue for an approval-queue entry. Human approval gate on, auto-publish OFF.',
  };
}

export interface RecordTrendClaimInput {
  trackId?: string;
  claim?: string;
  source?: string;
  platform?: string;
  observedAt?: string;
  metric?: string;
}

export function recordTrendClaim(
  store: TrendAttestationStore,
  input: RecordTrendClaimInput,
  opts: { asOfDate: string; knownTrackIds: readonly string[] },
): RecordResult {
  try {
    return recordTrendClaimInternal(store, input, opts, true);
  } catch {
    return { ok: false, errors: ['Trend claim input is corrupt (unreadable) — nothing recorded.'] };
  }
}

function recordTrendClaimInternal(
  store: TrendAttestationStore,
  input: RecordTrendClaimInput,
  opts: { asOfDate: string; knownTrackIds: readonly string[] },
  sanitizeExisting: boolean,
): RecordResult {
  const errors: string[] = [];
  if (!isSaneDay(opts?.asOfDate)) {
    return { ok: false, errors: ['asOfDate is not a strict YYYY-MM-DD date on a sane clock (not after today) — claim dating cannot be checked, nothing recorded.'] };
  }
  if (!validStoreShape(store)) {
    return { ok: false, errors: ['Saved trend store is corrupt — nothing recorded against an unmeasured store.'] };
  }
  const base = sanitizeExisting ? sanitizeTrendStore(store) : store;
  errors.push(...fieldErrors(input as Record<string, unknown>, [
    ['trackId', 160], ['claim', 120], ['source', 200],
    ['platform', 80], ['metric', 160],
  ]));
  if (!Array.isArray(opts?.knownTrackIds) || opts.knownTrackIds.length > 200) {
    // Batch 73: bound before scanning the list for the track id.
    return { ok: false, errors: ['Known track list is unmeasured or over the 200 cap — a trend claim cannot attach to an unknown track.'] };
  }
  for (const f of ['trackId', 'claim', 'source', 'platform', 'metric'] as const) {
    if (hasInvisible(input?.[f])) {
      errors.push(`${f} carries invisible/bidi control characters — retype it plainly; it is not stored into disclosures.`);
    }
  }
  const trackId = clean(input?.trackId, 160);
  if (['__proto__', 'constructor', 'prototype'].includes(trackId)) {
    errors.push('Pick a recorded track — that track id is not a recorded track.');
  }
  // Batch 73: 'guaranteed trending guaranteed views' recorded — a
  // claim carries no https evidence field, so guarantee/clearance
  // wording in any claim field blocks recording outright.
  for (const f of ['claim', 'source', 'platform', 'metric'] as const) {
    const v = input?.[f];
    if (typeof v === 'string' && guaranteeOrClearanceHit(v)) {
      errors.push(`${f} carries a guarantee/clearance claim with no https evidence — it is not recorded.`);
    }
  }
  const claim = clean(input?.claim, 120);
  const source = clean(input?.source, 200);
  const platform = clean(input?.platform, 80);
  const observedAt = clean(input?.observedAt, 40);
  if (!trackId || !opts.knownTrackIds.includes(trackId)) {
    errors.push('Pick a recorded track (workspace audio material or attested platform sound) — a trend claim cannot attach to an unknown track.');
  }
  if (!claim) errors.push('Write the claim exactly as observed (e.g. "trending audio this week") — ProofCut does not word claims for you.');
  if (!source) errors.push('Name the evidence source (platform chart, your own observation, …) — an unsourced claim is not evidence.');
  if (!platform) errors.push('Name the platform the claim was observed on.');
  if (!observedAt || !isSaneDay(observedAt)) {
    errors.push('Observed date must be a real YYYY-MM-DD calendar date.');
  } else if (observedAt > opts.asOfDate) {
    errors.push(`Observed date ${observedAt} is in the future (today ${opts.asOfDate}) — future-dated evidence is not evidence.`);
  }
  if (
    !(trackId in base.trendClaimsByTrackId) &&
    Object.keys(base.trendClaimsByTrackId).length >= TREND_ATTESTATION_MAX_CLAIMS
  ) {
    errors.push(`Recording cap reached (${TREND_ATTESTATION_MAX_CLAIMS} trend claims) — remove stale claims first.`);
  }
  if (errors.length) return { ok: false, errors };
  const replaced = trackId in base.trendClaimsByTrackId;
  return {
    ok: true,
    store: {
      ...base,
      version: TREND_ATTESTATION_STORE_VERSION,
      approvalStatus: 'pending_creator_approval',
      autoPublish: false,
      trendClaimsByTrackId: {
        ...base.trendClaimsByTrackId,
        [trackId]: {
          claim,
          source,
          platform,
          observedAt,
          metric: clean(input.metric, 160) || undefined,
        },
      },
    },
    disclosure:
      `Recorded trend claim for track ${trackId}: "${claim}" (${source}, ${platform}, observed ${observedAt}` +
      `${clean(input.metric, 160) ? `, metric verbatim: "${clean(input.metric, 160)}"` : ', no metric recorded'})` +
      `${replaced ? ' — replaces the previous claim for this track, disclosed' : ''}. ` +
      'The matcher still decides freshness/bonus; recording approves nothing. Human approval gate on, auto-publish OFF.',
  };
}

/** Batch 52: re-validate every entry and force the gate fields.
 * Corrupt/forged entries drop; version/approvalStatus/autoPublish
 * are never taken from the input, so a forged approved/autoPublish
 * store cannot persist or ride forward. Entry dates are checked for
 * strict shape here; future-dating is judged on load against a real
 * asOf date (deserialize), so serialize stays clock-free. */
function sanitizeTrendStore(store: unknown): TrendAttestationStore {
  try {
    return sanitizeTrendStoreInner(store);
  } catch {
    return emptyTrendAttestationStore();
  }
}
function sanitizeTrendStoreInner(store: unknown): TrendAttestationStore {
  if (!validStoreShape(store)) return emptyTrendAttestationStore();
  let cleanStore = emptyTrendAttestationStore();
  for (const entry of store.platformSounds.slice(0, TREND_ATTESTATION_MAX_SOUNDS)) {
    const s = (entry ?? {}) as unknown as Record<string, unknown>;
    const attestedAt = typeof s.attestedAt === 'string' ? s.attestedAt : '';
    const result = recordPlatformSoundInternal(
      cleanStore,
      {
        id: typeof s.id === 'string' ? s.id : undefined,
        title: typeof s.title === 'string' ? s.title : undefined,
        artist: typeof s.artist === 'string' ? s.artist : undefined,
        platform: typeof s.platform === 'string' ? s.platform : undefined,
        attestedAt: attestedAt || undefined,
        attestedBy: typeof s.attestedBy === 'string' ? s.attestedBy : undefined,
        attestationConfirmed: s.attestationConfirmed === true,
        licence: typeof s.licence === 'string' ? s.licence : undefined,
        licenceEvidenceUrl: typeof s.licenceEvidenceUrl === 'string' ? s.licenceEvidenceUrl : undefined,
        bpm: typeof s.bpm === 'number' ? s.bpm : null,
        moodTags: Array.isArray(s.moodTags) ? (s.moodTags as string[]) : [],
        nicheTags: Array.isArray(s.nicheTags) ? (s.nicheTags as string[]) : [],
        durationSec: typeof s.durationSec === 'number' ? s.durationSec : null,
      },
      { asOfDate: isStrictIsoDate(attestedAt) ? attestedAt : '9999-12-31' },
      false,
    );
    if (result.ok) cleanStore = result.store;
  }
  const claimEntries = Object.entries(store.trendClaimsByTrackId)
    .slice(0, TREND_ATTESTATION_MAX_CLAIMS);
  for (const [trackId, entry] of claimEntries) {
    const c = (entry ?? {}) as unknown as Record<string, unknown>;
    const observedAt = typeof c.observedAt === 'string' ? c.observedAt : '';
    const result = recordTrendClaimInternal(
      cleanStore,
      {
        trackId,
        claim: typeof c.claim === 'string' ? c.claim : undefined,
        source: typeof c.source === 'string' ? c.source : undefined,
        platform: typeof c.platform === 'string' ? c.platform : undefined,
        observedAt: observedAt || undefined,
        metric: typeof c.metric === 'string' ? c.metric : undefined,
      },
      {
        asOfDate: isStrictIsoDate(observedAt) ? observedAt : '9999-12-31',
        knownTrackIds: [trackId],
      },
      false,
    );
    if (result.ok) cleanStore = result.store;
  }
  return cleanStore;
}

export function removePlatformSound(
  store: TrendAttestationStore,
  id: string,
): TrendAttestationStore {
  try { return removePlatformSoundInner(store, id); }
  catch { return emptyTrendAttestationStore(); }
}
function removePlatformSoundInner(
  store: TrendAttestationStore,
  id: string,
): TrendAttestationStore {
  // Batch 52: null/corrupt store or id is safe — empty/sanitized
  // store back, never a throw.
  const base = sanitizeTrendStore(store);
  if (typeof id !== 'string') return base;
  const claims = { ...base.trendClaimsByTrackId };
  delete claims[id];
  return {
    ...base,
    platformSounds: base.platformSounds.filter((s) => s.id !== id),
    trendClaimsByTrackId: claims,
  };
}

export function removeTrendClaim(
  store: TrendAttestationStore,
  trackId: string,
): TrendAttestationStore {
  try { return removeTrendClaimInner(store, trackId); }
  catch { return emptyTrendAttestationStore(); }
}
function removeTrendClaimInner(
  store: TrendAttestationStore,
  trackId: string,
): TrendAttestationStore {
  const base = sanitizeTrendStore(store);
  if (typeof trackId !== 'string') return base;
  const claims = { ...base.trendClaimsByTrackId };
  delete claims[trackId];
  return { ...base, trendClaimsByTrackId: claims };
}

export function serializeTrendAttestationStore(store: TrendAttestationStore): string {
  // Batch 52: validate on serialize — only the sanitized store is
  // written, never a forged autoPublish:true / approved verbatim.
  try { return JSON.stringify(sanitizeTrendStore(store)); }
  catch { return JSON.stringify(emptyTrendAttestationStore()); }
}

/**
 * Sanitize-on-load: corrupt entries drop by name into the report,
 * never repaired. A wholly unreadable record reads empty
 * (unmeasured — the supplier then supplies nothing invented).
 */
export function deserializeTrendAttestationStore(
  raw: string | null | undefined,
  opts?: { asOfDate?: string },
): { store: TrendAttestationStore; report: string[] } {
  try {
    return deserializeTrendAttestationStoreInner(raw, opts);
  } catch {
    return {
      store: emptyTrendAttestationStore(),
      report: ['Saved trend attestations were corrupt (unreadable) — started empty (unmeasured, nothing invented).'],
    };
  }
}
function deserializeTrendAttestationStoreInner(
  raw: string | null | undefined,
  opts?: { asOfDate?: string },
): { store: TrendAttestationStore; report: string[] } {
  const report: string[] = [];
  // Batch 73: bound raw input before JSON.parse scans it.
  if (typeof raw === 'string' && raw.length > 200_000) {
    return {
      store: emptyTrendAttestationStore(),
      report: ['Saved trend attestations were over the 200000-character cap — started empty (unmeasured, nothing invented).'],
    };
  }
  if (raw !== null && raw !== undefined && typeof raw !== 'string') {
    return {
      store: emptyTrendAttestationStore(),
      report: ['Saved trend attestations were not text — started empty (unmeasured, nothing invented).'],
    };
  }
  // Batch 37: a real asOf date (default today, UTC) — future-dated
  // attestations/claims drop on load instead of loading clean
  // against a far-future 9999 date.
  const asOfDate = opts?.asOfDate ?? new Date().toISOString().slice(0, 10);
  if (!isSaneDay(asOfDate)) {
    return {
      store: emptyTrendAttestationStore(),
      report: ['Saved trend attestations could not be date-checked (corrupt or future-forged asOf date) — started empty (unmeasured, nothing invented).'],
    };
  }
  if (!raw) return { store: emptyTrendAttestationStore(), report };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {
      store: emptyTrendAttestationStore(),
      report: ['Saved trend attestations could not be read — started empty (unmeasured, nothing invented).'],
    };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      store: emptyTrendAttestationStore(),
      report: ['Saved trend attestations were not a record — started empty (unmeasured, nothing invented).'],
    };
  }
  const r = parsed as Record<string, unknown>;
  let store = emptyTrendAttestationStore();
  if (r.platformSounds !== undefined && !Array.isArray(r.platformSounds)) {
    report.push('Saved platform sounds were not a list — none loaded (unmeasured).');
  }
  const sounds = Array.isArray(r.platformSounds) ? r.platformSounds : [];
  if (sounds.length > TREND_ATTESTATION_MAX_SOUNDS) {
    report.push(
      `${sounds.length} saved platform sounds over the ${TREND_ATTESTATION_MAX_SOUNDS} cap — ` +
      `only the first ${TREND_ATTESTATION_MAX_SOUNDS} were considered; the rest were dropped, disclosed (never silently truncated).`,
    );
  }
  for (const entry of sounds.slice(0, TREND_ATTESTATION_MAX_SOUNDS)) {
    const s = (entry ?? {}) as Record<string, unknown>;
    // Re-run the recording validation against the real asOf date.
    // The stored confirmation is required: load never re-attests on
    // the buyer's behalf, so a forged/legacy entry without
    // attestationConfirmed:true drops by name (batch 37).
    const result = recordPlatformSound(
      store,
      {
        id: typeof s.id === 'string' ? s.id : undefined,
        title: typeof s.title === 'string' ? s.title : undefined,
        artist: typeof s.artist === 'string' ? s.artist : undefined,
        platform: typeof s.platform === 'string' ? s.platform : undefined,
        attestedAt: typeof s.attestedAt === 'string' ? s.attestedAt : undefined,
        attestedBy: typeof s.attestedBy === 'string' ? s.attestedBy : undefined,
        attestationConfirmed: s.attestationConfirmed === true,
        licence: typeof s.licence === 'string' ? s.licence : undefined,
        licenceEvidenceUrl: typeof s.licenceEvidenceUrl === 'string' ? s.licenceEvidenceUrl : undefined,
        bpm: typeof s.bpm === 'number' ? s.bpm : null,
        moodTags: Array.isArray(s.moodTags) ? (s.moodTags as string[]) : [],
        nicheTags: Array.isArray(s.nicheTags) ? (s.nicheTags as string[]) : [],
        durationSec: typeof s.durationSec === 'number' ? s.durationSec : null,
      },
      { asOfDate },
    );
    if (result.ok) store = result.store;
    else {
      const label = [s.id, s.title].find(
        (v) => typeof v === 'string' && v.trim() && !unsafeText(v) && !hasInvisible(v),
      ) as string | undefined;
      report.push(`Dropped corrupt saved platform sound "${label ? clean(label, 80) : '(name withheld)'}": ${result.errors.join(' ')}`);
    }
  }
  const claims =
    r.trendClaimsByTrackId && typeof r.trendClaimsByTrackId === 'object' && !Array.isArray(r.trendClaimsByTrackId)
      ? (r.trendClaimsByTrackId as Record<string, unknown>)
      : {};
  const claimEntries = Object.entries(claims);
  if (claimEntries.length > TREND_ATTESTATION_MAX_CLAIMS) {
    report.push(
      `${claimEntries.length} saved trend claims over the ${TREND_ATTESTATION_MAX_CLAIMS} cap — ` +
      `only the first ${TREND_ATTESTATION_MAX_CLAIMS} were considered; the rest were dropped, disclosed (never silently truncated).`,
    );
  }
  for (const [trackId, entry] of claimEntries.slice(0, TREND_ATTESTATION_MAX_CLAIMS)) {
    const c = (entry ?? {}) as Record<string, unknown>;
    const result = recordTrendClaim(
      store,
      {
        trackId,
        claim: typeof c.claim === 'string' ? c.claim : undefined,
        source: typeof c.source === 'string' ? c.source : undefined,
        platform: typeof c.platform === 'string' ? c.platform : undefined,
        observedAt: typeof c.observedAt === 'string' ? c.observedAt : undefined,
        metric: typeof c.metric === 'string' ? c.metric : undefined,
      },
      // Known-track check is a recording-time guard; on load the
      // supplier re-checks against the actual catalogue and
      // rejects unknown-track claims by name there.
      { asOfDate, knownTrackIds: [trackId] },
    );
    if (result.ok) store = result.store;
    else report.push(`Dropped corrupt saved trend claim for track "${unsafeText(trackId) || hasInvisible(trackId) ? '(withheld)' : clean(trackId, 80)}": ${result.errors.join(' ')}`);
  }
  return { store, report };
}
