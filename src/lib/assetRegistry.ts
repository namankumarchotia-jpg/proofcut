// Unified asset-registry view (Round 3, Worker 6 area): one honest list over
// materials / scene assets, with licence flags.
// Unknown licence is never commercial-allowed.
//
// PR59 immutable asset identity, fail-closed: an asset's identity is
// (id + origin + source + licence + credit + sourceUrl). Missing id,
// the placeholder id "unknown", or two assets claiming one id with
// different identity all flag the entry and force commercialAllowed
// false — identity ambiguity can never upgrade rights. identityHash
// is a stable non-cryptographic fingerprint of the identity fields
// (server manifests additionally SHA-256 the canonical record).
//
// Batch 30 owner fix (batch29 specced defect): licence decisions route
// through licenceRules (tokenised NC/ND + restrictive prose), not a
// local regex — "CC BY_NC" and "CC BY / NC" no longer read commercial.
// Negated/revoked labels licenceRules alone would miss ("not CC0",
// "CC0 revoked", "Pixabay editorial only") fail closed here.
// Placeholder identity is case-insensitive ("Unknown" included);
// non-http(s) source URLs (javascript:, data:, …) are dropped and
// flagged, never kept as provenance links. CC BY credit and BY-SA
// share-alike obligations are flagged; BY without a credit line is
// not commercial-allowed as-is (the licence condition is unmet).
//
// Batch 42 (batch41 hunt item 3): restrictive/unknown-rights prose
// ("do not sell", "model release unknown", resale-prohibited) caps
// commercialAllowed at the registry even when a permissive token
// (CC0) is present; bidi/invisible identity/credit text is refused
// commercial and stripped for display; source URLs are https-only
// with no embedded credentials; non-string fields degrade instead
// of throwing; case-variant duplicate ids are one ambiguous
// identity (both flagged, neither commercial); an empty/non-array
// registry is unmeasured, never flagged:0 clean.

import {
  commercialAllowedForLicence,
  isLicenceUnknown,
  licenceRestrictions,
} from './licenceRules';
import { hasUnsafeClaimText, CLEARANCE_CLAIM_SOURCE } from './proofCard';

export interface RegistryEntry {
  id: string;
  title: string;
  origin: string;
  source: string;
  licence: string;
  commercialAllowed: boolean;
  creditName?: string;
  sourceUrl?: string;
  identityHash: string;
  flags: string[];
}

interface LooseAsset {
  id?: string; title?: string; origin?: string; source?: string; licence?: string;
  commercialAllowed?: boolean; creatorCredit?: string; sourcePageUrl?: string;
  contentText?: string; tags?: string[];
}

const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}]/gu;
const hasInvisible = (v: string): boolean =>
  new RegExp(INVISIBLE.source, 'u').test(v);
const stripInvisible = (v: string): string => v.replace(INVISIBLE, '');
/** Non-string fields degrade to '' — identityHash never throws. */
const textField = (v: unknown): string => (typeof v === 'string' ? v : '');

export function assetIdentityHash(asset: LooseAsset): string {
  // Batch 92 (batch91 hunt #2): fields are length-prefixed so a
  // boundary shift ("a\u0000b"+"c" vs "a"+"b\u0000c") cannot
  // collide, and title + commercialAllowed are bound (swaps
  // previously hashed identically). Throwing getters read as a
  // fixed corrupt marker, never throw echoing.
  let canonical: string;
  try {
    const a = (asset && typeof asset === 'object' ? asset : {}) as LooseAsset;
    const fields = [
      textField(a.id), textField(a.origin), textField(a.source),
      textField(a.licence).trim().toLowerCase(), textField(a.creatorCredit),
      textField(a.sourcePageUrl), textField(a.title),
      a.commercialAllowed === true ? 'commercial:true'
        : a.commercialAllowed === false ? 'commercial:false'
        : 'commercial:unset',
    ];
    canonical = fields.map((f) => `${f.length}:${f}`).join('\u0000');
  } catch {
    return '0000000000000000';
  }
  // FNV-1a 64-bit (two 32-bit lanes) — stable across client/server.
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < canonical.length; i++) {
    const c = canonical.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 0x811c9dc5) >>> 0;
  }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
}

const PLACEHOLDER_IDS = new Set([
  'unknown', 'licence unknown', 'license unknown', 'n/a', 'none', 'null', 'undefined', 'untitled',
]);

/** Negated/revoked/editorial-only labels a permissive token must not override. */
function licenceNegatedOrRevoked(licence: string): boolean {
  const label = licence.toLowerCase();
  return (
    /\b(?:not|never|no longer)\s+(?:a\s+)?(?:cc0|cc|pixabay|pexels|licen[cs]ed|public\s+domain)\b/.test(label) ||
    /\b(?:revoked|revocation|withdrawn|rights\s+revoked|licen[cs]e\s+(?:expired|revoked|withdrawn|invalid|void))\b/.test(label) ||
    /\beditorial\s+only\b/.test(label)
  );
}

function licenceTokens(licence: string): string[] {
  return licence.toLowerCase().match(/[a-z0-9]+/g) ?? [];
}

/** CC BY family (attribution condition), any separator spelling. */
function isCcByFamily(licence: string): boolean {
  const tokens = licenceTokens(licence);
  if (tokens.includes('ccby') || tokens.some((t) => /^ccby(nc|nd|sa)/.test(t))) return true;
  const i = tokens.indexOf('cc');
  return i >= 0 && tokens[i + 1] === 'by';
}

function hasShareAlikeTerm(licence: string): boolean {
  const tokens = licenceTokens(licence);
  return tokens.includes('sa') || /share[\s-]?alike/.test(licence.toLowerCase()) ||
    tokens.some((t) => /^(?:cc)?by(?:nc|nd)?sa$/.test(t));
}

/**
 * Only https provenance URLs without embedded credentials are kept;
 * http, javascript:, data:, credential-bearing and invisible/bidi
 * URLs are dropped and flagged (batch 42).
 */
function safeSourceUrl(raw: unknown): { url?: string; unsafe: boolean } {
  if (raw === undefined || raw === null || raw === '') return { unsafe: false };
  if (typeof raw !== 'string') return { unsafe: true };
  const trimmed = raw.trim();
  if (!trimmed) return { unsafe: false };
  if (trimmed.length > 500) return { unsafe: true };
  if (hasInvisible(trimmed)) return { unsafe: true };
  if (registryUnsafeText(trimmed)) return { unsafe: true };
  // Scheme check on a control/whitespace-stripped copy so
  // "java\tscript:" cannot slip past as a relative path.
  const squashed = trimmed.replace(/[\u0000-\u0020\u007f]/g, '');
  if (!/^https:\/\//i.test(squashed)) return { unsafe: true };
  try {
    const u = new URL(trimmed);
    if (u.protocol !== 'https:' || u.username || u.password) {
      return { unsafe: true };
    }
    return { url: trimmed, unsafe: false };
  } catch {
    return { unsafe: true };
  }
}

/** Restrictive/unknown-rights prose that caps commercial use. */
const LICENCE_CAP_PROSE = /\b(do not sell|no resale|resale (?:prohibited|restricted|not allowed)|model release unknown|release unknown|rights unknown|licence unknown|license unknown|unknown rights)\b/i;
/** Batch 59 (batch58 hunt #5): clearance prose is a claim, never
 * evidence — hunt set (fully cleared / cleared for use /
 * clearance granted included; proofCard widened to match,
 * batch60). */
// Batch 61: unified onto proofCard CLEARANCE_CLAIM_SOURCE (single source).
const CLEARANCE_PROSE_RE = new RegExp(CLEARANCE_CLAIM_SOURCE, 'i');
// Batch 92 (batch91 hunt #2): spelled-digit and mathematical-
// digit phones plus leet guarantee / rights-clear prose previously
// registered commercialAllowed:true with the text echoed. Screen
// on an NFKC digit-folded copy (math digits fold via NFKC).
const REGISTRY_DIGIT_BASES = [0x660, 0x6f0, 0x7c0, 0x966, 0x9e6,
  0xa66, 0xae6, 0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xde6, 0xe50,
  0xed0, 0xf20, 0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0,
  0x1a80, 0x1a90, 0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0,
  0xa900, 0xa9d0, 0xa9f0, 0xaa50, 0xabf0, 0xff10, 0x104a0, 0x11066,
  0x110f0, 0x11136, 0x111d0, 0x112f0, 0x11450, 0x114d0, 0x11650,
  0x116c0, 0x11730, 0x118e0, 0x11950, 0x11c50, 0x11d50, 0x11da0,
  0x11f50, 0x16a60, 0x16ac0, 0x16b50, 0x1e140, 0x1e2f0];
const foldRegistryDigits = (t: string): string =>
  t.normalize('NFKC').replace(/./gu, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    for (const base of REGISTRY_DIGIT_BASES) {
      if (cp >= base && cp <= base + 9) return String(cp - base);
    }
    return ch;
  });
const registryUnsafeText = (v: unknown): boolean => {
  if (typeof v !== 'string' || v.length === 0) return false;
  const folded = foldRegistryDigits(stripInvisible(v));
  return hasUnsafeClaimText(v) || hasUnsafeClaimText(folded)
    || CLEARANCE_PROSE_RE.test(folded)
    || /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b([\s_-]+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i.test(v)
    || /guarantee[ds]?|guar[a4]nteed|gu[a4]r[a4]ntee/i.test(folded)
    || /\b(all[-\s]rights[-\s]cleared|rights[-\s]cleared|rights-clear|clearance granted|cleared for (commercial|use)|fully cleared|licen[cs]e cleared)\b/i.test(folded)
    || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/.test(v)
    || /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9);
};
/** Flags that are satisfiable obligations, not commercial caps. */
const NON_CAPPING_FLAGS = new Set([
  'attribution_required', 'share_alike_obligation',
]);

export function toRegistryEntry(asset: LooseAsset): RegistryEntry {
  // Batch 92: throwing getters fail closed as a flagged unknown
  // entry, never throw echoing and never commercial.
  try {
    return toRegistryEntryInner(asset);
  } catch {
    return {
      id: 'unknown', title: 'Untitled asset', origin: 'unknown',
      source: 'unknown source', licence: 'licence unknown',
      commercialAllowed: false, identityHash: '0000000000000000',
      flags: ['asset_field_corrupt', 'asset_identity_missing', 'licence_unknown'],
    };
  }
}

function toRegistryEntryInner(asset: LooseAsset): RegistryEntry {
  const a: LooseAsset = asset && typeof asset === 'object' ? asset : {};
  const flags: string[] = [];
  // Non-string fields degrade (never throw) and cap commercial use;
  // "false" the string never reads allowed.
  const corruptField = (['id', 'title', 'origin', 'source', 'licence',
    'creatorCredit', 'sourcePageUrl'] as const)
    .some((f) => a[f] !== undefined && a[f] !== null
      && typeof a[f] !== 'string')
    || (a.commercialAllowed !== undefined && a.commercialAllowed !== null
      && typeof a.commercialAllowed !== 'boolean');
  if (corruptField) flags.push('asset_field_corrupt');
  // Batch 92: field lengths are bounded — a 5k-char title was
  // kept unbounded. Overlong fields flag, cap commercial use and
  // are withheld below (licence reads unknown, id unidentified).
  const FIELD_MAX: Record<string, number> = {
    id: 200, title: 300, origin: 200, source: 200, licence: 200,
    creatorCredit: 200, sourcePageUrl: 500,
  };
  const overlong = (f: keyof typeof FIELD_MAX): boolean =>
    typeof a[f as keyof LooseAsset] === 'string'
    && (a[f as keyof LooseAsset] as string).length > FIELD_MAX[f];
  if (Object.keys(FIELD_MAX).some((f) => overlong(f))) {
    flags.push('asset_field_overlong');
  }
  const invisibleField = (['id', 'title', 'origin', 'source', 'licence',
    'creatorCredit', 'sourcePageUrl'] as const)
    .some((f) => typeof a[f] === 'string' && hasInvisible(a[f] as string));
  if (invisibleField) flags.push('invisible_or_bidi_text');
  const licenceRaw = textField(a.licence).trim();
  // Batch 59: a phone id/title + clearance-prose licence
  // registered with flags:[] and the clearance text verbatim.
  // Unsafe identity/title/credit/origin/source fields flag and
  // withhold; a clearance/unsafe licence flags and reads
  // 'licence unknown' (never cleared, never echoed).
  const licenceUnsafe = registryUnsafeText(licenceRaw);
  if (licenceUnsafe) flags.push('licence_clearance_or_sensitive_claim');
  const licence = licenceUnsafe || overlong('licence')
    ? 'licence unknown'
    : stripInvisible(licenceRaw) || 'licence unknown';
  const idRaw = textField(a.id).trim();
  const id = stripInvisible(idRaw);
  const sensitiveField = (['id', 'title', 'origin', 'source',
    'creatorCredit'] as const)
    .some((f) => registryUnsafeText(textField(a[f]).trim()));
  if (sensitiveField) flags.push('sensitive_or_claim_text_withheld');
  // A bidi/invisible or sensitive id is not an identity to trust.
  const identityOk = id.length > 0 && id === idRaw && !overlong('id')
    && !registryUnsafeText(id)
    && !PLACEHOLDER_IDS.has(id.toLowerCase());
  if (!identityOk) flags.push('asset_identity_missing');
  const restrictions = licenceRestrictions(licence);
  const negated = licenceNegatedOrRevoked(licence);
  if (negated) flags.push('licence_negated_or_revoked');
  const proseCap = LICENCE_CAP_PROSE.test(licence);
  if (proseCap) flags.push('licence_restrictive_prose');
  const allowedByLicence = !negated && !proseCap
    && commercialAllowedForLicence(licence);
  if (isLicenceUnknown(licence) || licence.toLowerCase().includes('unknown')) {
    flags.push('licence_unknown');
  }
  if (restrictions.nonCommercial) flags.push('licence_non_commercial');
  if (restrictions.noDerivatives) flags.push('licence_no_derivatives');
  if (restrictions.resaleRestricted) flags.push('no_resale_restriction');
  const creditRaw = stripInvisible(textField(a.creatorCredit)).trim();
  const credit = registryUnsafeText(creditRaw) || overlong('creatorCredit') ? '' : creditRaw;
  const byFamily = isCcByFamily(licence);
  let creditMissing = false;
  if (byFamily || restrictions.attributionRequired) {
    if (credit) flags.push('attribution_required');
    else {
      flags.push('attribution_credit_missing');
      creditMissing = true;
    }
  }
  if (hasShareAlikeTerm(licence)) flags.push('share_alike_obligation');
  const { url: sourceUrl, unsafe: urlUnsafe } = safeSourceUrl(a.sourcePageUrl);
  if (urlUnsafe) flags.push('source_url_unsafe');
  if (a.commercialAllowed === true && !allowedByLicence) flags.push('commercial_flag_overstates_licence');
  const titleRaw = stripInvisible(textField(a.title)).trim();
  const title = registryUnsafeText(titleRaw) || overlong('title') ? '' : titleRaw;
  const originRaw = stripInvisible(textField(a.origin)).trim();
  const origin = registryUnsafeText(originRaw) || overlong('origin') ? '' : originRaw;
  const sourceRaw = stripInvisible(textField(a.source)).trim();
  const source = registryUnsafeText(sourceRaw) || overlong('source') ? '' : sourceRaw;
  return {
    id: identityOk ? id : 'unknown',
    title: title || 'Untitled asset',
    origin: origin || 'unknown',
    source: source || 'unknown source',
    licence,
    // Registry never upgrades a licence, and never trusts an
    // unidentified asset, an unsafe provenance URL, a CC BY asset
    // whose attribution condition is unmet, restrictive/unknown
    // prose, bidi identity/credit, or corrupt fields. Any flag
    // beyond satisfiable obligations caps commercial use — an
    // entry is never commercialAllowed and licence_unknown at once.
    commercialAllowed:
      identityOk && allowedByLicence && !creditMissing && !urlUnsafe &&
      a.commercialAllowed !== false &&
      flags.every((f) => NON_CAPPING_FLAGS.has(f)),
    creditName: credit || undefined,
    sourceUrl,
    identityHash: assetIdentityHash(a),
    flags,
  };
}

export function buildAssetRegistry(assets: LooseAsset[]): {
  entries: RegistryEntry[]; flagged: number; unmeasured: boolean;
} {
  // Batch 92: throwing getters / absurd registry size fail closed
  // unmeasured, never throw echoing and never flagged:0 clean.
  try {
    return buildAssetRegistryInner(assets);
  } catch {
    return { entries: [], flagged: 1, unmeasured: true };
  }
}

function buildAssetRegistryInner(assets: LooseAsset[]): {
  entries: RegistryEntry[]; flagged: number; unmeasured: boolean;
} {
  // Empty/non-array registry is unmeasured, never flagged:0 clean.
  if (!Array.isArray(assets) || assets.length === 0) {
    return { entries: [], flagged: 0, unmeasured: true };
  }
  if (assets.length > 10_000) {
    return { entries: [], flagged: assets.length, unmeasured: true };
  }
  const byLowerId = new Map<string, RegistryEntry>();
  const entries: RegistryEntry[] = [];
  for (const asset of assets) {
    const entry = toRegistryEntry(asset);
    // Unidentified assets never dedupe into one another: each stays
    // on the record, flagged, commercialAllowed false.
    if (entry.id === 'unknown') {
      entries.push(entry);
      continue;
    }
    const prior = byLowerId.get(entry.id.toLowerCase());
    if (prior) {
      if (prior.identityHash === entry.identityHash && prior.id === entry.id) {
        // Identical identity dedupes.
        continue;
      }
      // Batch 92 (batch91 hunt #2): differing-identity same-id
      // assets BOTH stay on the record flagged, neither
      // commercial — the second (e.g. an NC twin) previously
      // vanished from entries and from the audit entirely.
      // Case-variant ids are the same ambiguity.
      for (const e of [prior, entry]) {
        if (!e.flags.includes('asset_identity_conflict')) {
          e.flags.push('asset_identity_conflict');
        }
        e.commercialAllowed = false;
      }
      entries.push(entry);
      continue;
    }
    byLowerId.set(entry.id.toLowerCase(), entry);
    entries.push(entry);
  }
  return {
    entries,
    flagged: entries.filter((e) => e.flags.length > 0).length,
    unmeasured: false,
  };
}
