// Review-fix round 2 (Claude 5.5 / ChatGPT 6.4 critiques, 11 Dec 2026):
// hard gates and honest counts, as pure testable functions.

import type { ExportQaCheck } from './timelineEditor';
import type { RegistryEntry } from './assetRegistry';

/** Profile counts, reconciled. In-repo ≠ locally measured. */
export const PROFILE_COUNTS = {
  /** Profiles bundled in src/data/distilledProfiles.ts (8–9 Dec batches). */
  inRepo: 62,
  /** Profiles measured locally by 11 Dec 2026 (29 niches n=3, parenting n=2). */
  measuredLocally: 89,
  /** Target: 30 niches × 3. Last video scheduled 12 Dec 2026. */
  target: 90,
  note: '62 profiles are bundled in the repo; 89 were measured locally by 11 Dec 2026. Aggregation/PR for the newer profiles is pending the final video — do not claim 89 in-repo.',
} as const;

export const KNOWLEDGE_POSITIONING =
  'Learned editing-style library distilled from measured creator videos — not a proprietary ML model. Guidance from n<10 is a soft suggestion, never a rule.';

export interface GateVerdict { ok: boolean; blockedReasons: string[] }

/**
 * Export QA as a hard release gate: any fail blocks; unmeasured frame
 * size blocks (a render must be measured before commercial export);
 * loudness warn blocks only when audio exists and is far off target
 * (status fail), warns pass with reason recorded by caller.
 */
export function exportQaGate(checks: ExportQaCheck[]): GateVerdict {
  const blockedReasons: string[] = [];
  for (const c of checks) {
    if (c.status === 'fail') blockedReasons.push(`${c.label}: ${c.measuredValue}`);
    if (c.id === 'dimensions' && c.status === 'not_measured') {
      blockedReasons.push('Frame size not measured — render and measure before export.');
    }
    if (c.id === 'size' && c.status === 'not_measured') {
      blockedReasons.push('File size not measured — no rendered file to export.');
    }
  }
  return { ok: blockedReasons.length === 0, blockedReasons };
}

/**
 * Asset-rights enforcement for commercial export: licence-unknown assets
 * block; CC-BY (not CC0) requires attribution credit; non-commercial
 * licences block. Non-commercial/personal export is not gated here.
 */
export function assetRightsGate(entries: RegistryEntry[], commercial: boolean): GateVerdict {
  if (!commercial) return { ok: true, blockedReasons: [] };
  const blockedReasons: string[] = [];
  for (const e of entries) {
    // PR59: identity ambiguity fails closed before licence logic.
    if (e.flags?.includes('asset_identity_missing') || e.flags?.includes('asset_identity_conflict') || !e.id || e.id === 'unknown') {
      blockedReasons.push(`"${e.title}": asset identity missing or conflicting — blocked from commercial export until identity is recorded unambiguously.`);
      continue;
    }
    const licence = e.licence.toLowerCase();
    if (licence.includes('unknown')) {
      blockedReasons.push(`"${e.title}": licence unknown — blocked from commercial export until rights are recorded.`);
    } else if (/cc[- ]by[- ](nc|nd)/.test(licence) || licence.includes('non-commercial') || licence.includes('noncommercial')) {
      blockedReasons.push(`"${e.title}": licence "${e.licence}" does not allow commercial use.`);
    } else if (/cc[- ]by(?![- ](nc|nd))/.test(licence) && !e.creditName?.trim()) {
      blockedReasons.push(`"${e.title}": CC-BY requires attribution — add creator credit before commercial export.`);
    } else if (!e.commercialAllowed) {
      blockedReasons.push(`"${e.title}": not marked commercial-allowed under licence "${e.licence}".`);
    }
  }
  return { ok: blockedReasons.length === 0, blockedReasons };
}

/** State-driven UI audit: each surface must expose loading/empty/error. */
export function stateCoverage(source: string): { loading: boolean; empty: boolean; error: boolean } {
  return {
    loading: /loading|aria-busy|Skeleton|spinner|Working|Building/i.test(source),
    empty: /no [^<]{0,80}(yet|matched|drafts|entries)|nothing|empty/i.test(source),
    error: /error|failed|went wrong|try again/i.test(source),
  };
}

/** Unknown-licence approval: disabled unless typed acknowledgement. */
export const LICENCE_ACK_PHRASE = 'I accept the licence risk';
export function approvalLicenceGate(licenceNote: string | undefined, typedAck?: string): GateVerdict {
  if (!licenceNote || !/unknown|not verified|unverified/i.test(licenceNote)) {
    return { ok: true, blockedReasons: [] };
  }
  if ((typedAck ?? '').trim() === LICENCE_ACK_PHRASE) return { ok: true, blockedReasons: [] };
  return {
    ok: false,
    blockedReasons: [`Licence is unknown/unverified. Approval is disabled until you type "${LICENCE_ACK_PHRASE}".`],
  };
}
