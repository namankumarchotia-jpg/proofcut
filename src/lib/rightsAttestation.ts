// Rights attestation for third-party footage lanes (Round 2, Worker 6 area).
// Credit is attribution, not permission: a download lane for other people's
// clips runs only with an explicit attestation record. Licence-unknown assets
// are never commercial-allowed.

export type RightsBasis =
  | 'own'
  | 'client_authorized'
  | 'creative_commons'
  | 'attested_excerpt';

export interface RightsAttestation {
  basis: RightsBasis;
  attestedBy: string;
  /** Required for client_authorized: the agency authorization record id. */
  authorizationId?: string;
  /** Required for creative_commons: licence evidence (e.g. "CC BY 4.0, source page"). */
  licenceEvidence?: string;
  /** Required for attested_excerpt: why this excerpt use is permitted. */
  excerptBasis?: string;
  attestedAt?: string;
}

export type AttestationResult =
  | { ok: true; attestation: RightsAttestation }
  | { ok: false; reason: string };

const BASES: RightsBasis[] = ['own', 'client_authorized', 'creative_commons', 'attested_excerpt'];

export function validateRightsAttestation(input: unknown): AttestationResult {
  if (!input || typeof input !== 'object') {
    return {
      ok: false,
      reason:
        'Rights attestation required: state whether this is your own footage, client-authorized, Creative Commons, or an attested excerpt. Credit alone is not permission.',
    };
  }
  const raw = input as Record<string, unknown>;
  const basis = raw.basis as RightsBasis;
  if (!BASES.includes(basis)) {
    return { ok: false, reason: `Rights basis must be one of: ${BASES.join(', ')}.` };
  }
  const attestedBy = typeof raw.attestedBy === 'string' ? raw.attestedBy.trim() : '';
  if (!attestedBy) return { ok: false, reason: 'Rights attestation needs attestedBy (who is attesting).' };
  const attestation: RightsAttestation = { basis, attestedBy };
  if (basis === 'client_authorized') {
    const authorizationId = typeof raw.authorizationId === 'string' ? raw.authorizationId.trim() : '';
    if (!authorizationId) return { ok: false, reason: 'Client-authorized use needs the authorization record id.' };
    attestation.authorizationId = authorizationId;
  }
  if (basis === 'creative_commons') {
    const licenceEvidence = typeof raw.licenceEvidence === 'string' ? raw.licenceEvidence.trim() : '';
    if (!licenceEvidence || !commercialAllowedForLicence(licenceEvidence)) {
      return { ok: false, reason: 'Creative Commons use needs licence evidence naming a commercial-use licence (plain CC0 or CC BY).' };
    }
    attestation.licenceEvidence = licenceEvidence;
  }
  if (basis === 'attested_excerpt') {
    const excerptBasis = typeof raw.excerptBasis === 'string' ? raw.excerptBasis.trim() : '';
    if (excerptBasis.length < 10) return { ok: false, reason: 'Attested excerpt needs a stated basis for the excerpt use.' };
    attestation.excerptBasis = excerptBasis;
  }
  attestation.attestedAt = new Date().toISOString();
  return { ok: true, attestation };
}

/** Plain CC0 / CC BY and named free-commercial stock licences only. NC/ND/SA,
 * unknown, and vague labels are not commercial-allowed. */
export function commercialAllowedForLicence(licence: string | undefined | null): boolean {
  const text = (licence ?? '').trim().toLowerCase();
  if (!text || text.includes('unknown') || text.includes('non-commercial') || text.includes('noncommercial')) return false;
  if (/cc\s*by-(nc|nd|sa)/.test(text) || text.includes('by-nc') || text.includes('by-nd')) return false;
  if (/\bcc0\b/.test(text) || /cc\s*by(?![-\w])/.test(text) || text.includes('cc by 4.0') || text.includes('cc by 3.0')) return true;
  if (text.includes('pixabay content license') || text.includes('pexels license')) return true;
  if (text.includes('creator owned') && text.includes('commercial')) return true;
  return false;
}

export function attestationSummary(attestation: RightsAttestation): string {
  const detail =
    attestation.authorizationId ?? attestation.licenceEvidence ?? attestation.excerptBasis ?? '';
  return `Rights: ${attestation.basis} attested by ${attestation.attestedBy}${detail ? ` (${detail})` : ''}. Credit is attribution, not permission.`;
}
