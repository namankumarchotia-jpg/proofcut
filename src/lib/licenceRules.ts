/**
 * Licence rules — one shared place deciding what a licence label means.
 *
 * History: the pre-PR #39 sourcing lane checked licences with a regex that
 * missed hyphenated labels ("CC-BY 4.0" did not match /cc\s*by/), so real
 * CC-BY assets were treated as unknown. These rules pin the hyphenated,
 * spaced and compact spellings, and the NC/ND exclusions, with tests.
 *
 * Live-test defect (12 Dec 2026): two CC-BY-NC Openverse assets were
 * sourced into a reel and only blocked at agency export time. Sourcing
 * now filters through `licenceUsableForMode` at ranking time, so an
 * agency/commercial scene fills with a usable asset or falls through to
 * the next rung instead of carrying an export-blocking licence.
 *
 * Honesty rules (non-negotiable):
 * - "licence unknown" is NEVER commercial-allowed.
 * - Meme / YouTube / Instagram third-party assets are "licence unknown"
 *   unless a real licence label was returned by the source.
 * - AI-generated music is never presented as licensed music (handled by
 *   callers labelling it as AI-generated; this module never upgrades it).
 */

const UNKNOWN_LABELS = new Set(['', 'unknown', 'licence unknown', 'license unknown', 'n/a', 'none']);

/** True when the label carries no usable licence information. */
export function isLicenceUnknown(licence?: string | null): boolean {
  return UNKNOWN_LABELS.has((licence ?? '').trim().toLowerCase());
}

/**
 * Lowercase word tokens of a licence label. Every separator spelling
 * real sources return — hyphen, space, underscore, slash, dot — splits
 * the same way, so "CC-BY-NC", "cc by nc", "by_nc" and a licence URL
 * ("creativecommons.org/licenses/by-nc/4.0") tokenise identically.
 */
function licenceTokens(licence?: string | null): string[] {
  return (licence ?? '').toLowerCase().match(/[a-z0-9]+/g) ?? [];
}

/**
 * True when the label carries a non-commercial (NC) term in any
 * spelling: "CC-BY-NC", "CC BY NC", "by-nc-sa", compact "CCBYNC",
 * "Non-Commercial", "noncommercial", "non commercial use only".
 * Whole-token matching only — "second" or "England" never trip it,
 * and "Free Commercial Use" (Pixabay) is not non-commercial.
 */
export function hasNonCommercialTerm(licence?: string | null): boolean {
  const label = (licence ?? '').toLowerCase();
  if (/non[-\s]?commercial/.test(label)) return true;
  const tokens = licenceTokens(licence);
  if (tokens.includes('nc')) return true;
  // Compact forms with no separator: CCBYNC, BYNC, CCBYNCND, BYNCSA…
  const compact = tokens.join('');
  return /(^|cc)by(nc|nd)/.test(compact) && /bync/.test(compact);
}

/**
 * True when the label carries a no-derivatives (ND) term in any
 * spelling: "CC-BY-ND", "CC BY ND", "by-nd", compact "CCBYND",
 * "No-Derivatives", "no derivatives", "noderivatives".
 */
export function hasNoDerivativesTerm(licence?: string | null): boolean {
  const label = (licence ?? '').toLowerCase();
  if (/no[-\s]?derivatives?/.test(label)) return true;
  const tokens = licenceTokens(licence);
  if (tokens.includes('nd')) return true;
  const compact = tokens.join('');
  return /bynd/.test(compact);
}

export interface LicenceRestrictions {
  unknown: boolean;
  nonCommercial: boolean;
  noDerivatives: boolean;
  commercialAllowed: boolean;
}

/** One structured read of a licence label, for sourcing and gates. */
export function licenceRestrictions(licence?: string | null): LicenceRestrictions {
  return {
    unknown: isLicenceUnknown(licence),
    nonCommercial: hasNonCommercialTerm(licence),
    noDerivatives: hasNoDerivativesTerm(licence),
    commercialAllowed: commercialAllowedForLicence(licence),
  };
}

/**
 * Whether a licence label permits commercial use.
 *
 * Accepts the spellings real sources return: "CC0 1.0", "CC-BY 4.0",
 * "CC BY 4.0", "CCBY", "CC-BY-SA 4.0", "Pixabay Content License",
 * "Pexels License", "Public Domain". Rejects anything with an NC
 * (non-commercial) or ND (no-derivatives) term, in any spelling, and
 * rejects unknown/empty labels.
 */
export function commercialAllowedForLicence(licence?: string | null): boolean {
  if (isLicenceUnknown(licence)) return false;
  // NC / ND terms kill commercial use, wherever they appear in the label.
  if (hasNonCommercialTerm(licence) || hasNoDerivativesTerm(licence)) return false;
  const tokens = licenceTokens(licence);
  const label = (licence ?? '').toLowerCase();
  if (tokens.includes('cc0') || /public domain/.test(label)) return true;
  // CC-BY with hyphen, space or no separator ("CC-BY 4.0", "CC BY", "CCBY").
  if (tokens.includes('ccby')) return true;
  const ccIndex = tokens.indexOf('cc');
  if (ccIndex >= 0 && tokens[ccIndex + 1] === 'by') return true;
  if (/pixabay|pexels/.test(label)) return true;
  return false;
}

/**
 * The two product modes that decide licence handling at sourcing time.
 * Mirrors ProofCutMode in personalMode.ts; kept as a local type so this
 * module stays dependency-free (personalMode imports gate helpers that
 * must not cycle back here).
 */
export type LicenceUseMode = 'personal' | 'agency';

/**
 * Whether a candidate with this licence may be sourced for the mode.
 *
 * - agency (commercial, and the product default — parseMode defaults
 *   to agency and generation carries no mode today): only licences
 *   that permit commercial use. NC, ND, unknown and unrecognised
 *   labels are filtered at sourcing/ranking time so the scene fills
 *   with a usable asset or falls through to the next rung.
 * - personal: the owner's own drafts keep every candidate, NC/ND
 *   included; personal mode turns rights problems into warnings plus
 *   a recorded attestation at approval/export (personalMode.ts), and
 *   the licence is still recorded honestly on the asset. Filtering
 *   here would silently change personal-mode semantics.
 */
export function licenceUsableForMode(
  licence: string | null | undefined,
  mode: LicenceUseMode
): boolean {
  if (mode === 'personal') return true;
  return commercialAllowedForLicence(licence);
}

/** The label recorded for third-party video/meme assets with no real licence. */
export const LICENCE_UNKNOWN = 'licence unknown';
