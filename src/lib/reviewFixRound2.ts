// Review-fix round 2 (Claude 5.5 / ChatGPT 6.4 critiques, 11 Dec 2026):
// hard gates and honest counts, as pure testable functions.
//
// Batch 65 (batch64 hunt #1): the gates fail closed at source.
// Empty/garbage-status QA checks, empty commercial asset lists,
// guarantee/clearance/spaced-non-commercial licence prose and
// null/corrupt shapes previously read ok:true (or threw). Every
// input is shape- and text-screened before any verdict; blocked
// reasons never echo sensitive/corrupt text, and a licence label
// is judged verbatim — never relabelled cleared by these gates.

import type { ExportQaCheck } from './timelineEditor';
import type { RegistryEntry } from './assetRegistry';
import { hasHardLicenceRestriction, licenceRestrictions } from './licenceRules';
import {
  ownerClearanceClaimHit, ownerDigitPhoneHit,
  ownerGuaranteeClaimHit, ownerInjectionClaimHit,
  ownerSecretTokenLabelHit, ownerSpelledPhoneHit,
} from './ownerTextFold';

/** Profile counts, reconciled. In-repo ≠ locally measured. */
// Batch 65: frozen at runtime (`as const` alone stayed mutable).
export const PROFILE_COUNTS = Object.freeze({
  /** Profiles bundled in src/data/distilledProfiles.ts (8–9 Dec batches). */
  inRepo: 62,
  /** Profiles measured locally by 11 Dec 2026 (29 niches n=3, parenting n=2). */
  measuredLocally: 89,
  /** Target: 30 niches × 3. Last video scheduled 12 Dec 2026. */
  target: 90,
  note: '62 profiles are bundled in the repo; 89 were measured locally by 11 Dec 2026. Aggregation/PR for the newer profiles is pending the final video — do not claim 89 in-repo.',
} as const);

export const KNOWLEDGE_POSITIONING =
  'Learned editing-style library distilled from measured creator videos — not a proprietary ML model. Guidance from n<10 is a soft suggestion, never a rule.';

export interface GateVerdict { ok: boolean; blockedReasons: string[] }

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const INVISIBLE =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
// Batch 119 owner fix (batch118 hunt #1, worst): belt
// cleanText/sensitiveHit with the ownerTextFold/proofCard
// screen — secret/token label+code incl. squashed/leet
// forms (secret_hunter2, s3cret, tokenabc123), guaranteeing,
// leet clearance (cl34red), disregard/forget/override
// injection, spelled phone and Bengali digit-script phone —
// so such QA label/measuredValue and asset title text
// withholds generic in blocked reasons, never echoed. Bare
// secret/token noun prose and clean CC-BY 4.0 stay verbatim,
// never cleared.
const ownerBeltHit = (text: string): boolean =>
  ownerSecretTokenLabelHit(text) || ownerSpelledPhoneHit(text)
  || ownerDigitPhoneHit(text) || ownerGuaranteeClaimHit(text)
  || ownerInjectionClaimHit(text) || ownerClearanceClaimHit(text);
const sensitiveHit = (text: string): boolean =>
  ownerBeltHit(text)
  || /[\w.+-]+@[\w-]+\.[\w.]+/.test(text)
  || (text.match(/\d[\d .-]{7,}\d/g) ?? [])
    .some((run) => run.replace(/\D/g, '').length >= 9)
  || /\b(otp|cvv|password|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text)
  || /\b(bearer\s+\S+|sk-[A-Za-z0-9]{8,})/i.test(text);
const INJECTION =
  /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
const GUARANTEE = /\bguarantee[ds]?\b/i;
const CLEARANCE =
  /\b((?:all )?rights(?: are)?[- ]cleared(?: for (?:commercial|use))?|cleared for (?:commercial|use)|fully cleared|licen[cs]e cleared|clearance (?:granted|confirmed|obtained|complete)|commercial use (?:is )?(?:allowed|approved|permitted|cleared)|own(?:s|ed|ing)? all rights|all rights (?:are )?owned)\b/i;
/** Clean, echoable text: bounded, no invisible/sensitive/claim prose. */
const cleanText = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max
  && !/[\r\n]/.test(v) && !INVISIBLE.test(v) && !sensitiveHit(v)
  && !INJECTION.test(v) && !GUARANTEE.test(v) && !CLEARANCE.test(v);
const optCleanText = (v: unknown, max: number): boolean =>
  v === undefined || v === null || v === '' || cleanText(v, max);

/**
 * Export QA as a hard release gate: any fail blocks; unmeasured frame
 * size blocks (a render must be measured before commercial export);
 * loudness warn blocks only when audio exists and is far off target
 * (status fail), warns pass with reason recorded by caller.
 *
 * Batch 65: an empty/corrupt check list, a garbage status, a
 * duplicate check id, or dimensions/size anything but measured
 * `pass` blocks — absence of evidence is never a pass.
 */
function exportQaGateInner(checks: ExportQaCheck[]): GateVerdict {
  const corrupt = (detail: string): GateVerdict => ({
    ok: false,
    blockedReasons: [`Export QA unmeasured/corrupt (${detail}) — render, measure and re-check before export.`],
  });
  if (!Array.isArray(checks) || checks.length === 0 || checks.length > 100) {
    return corrupt('no usable QA checks recorded');
  }
  const blockedReasons: string[] = [];
  const seen = new Set<string>();
  let dimensionsPass = false;
  let sizePass = false;
  for (const raw of checks as unknown[]) {
    if (!isRec(raw) || !cleanText(raw.id, 80) || !cleanText(raw.label, 200)
      || !cleanText(raw.measuredValue, 500)
      || !['pass', 'warn', 'fail', 'not_measured'].includes(raw.status as string)) {
      return corrupt('a QA check is corrupt, garbage-status or carries sensitive/claim text (not echoed)');
    }
    const c = raw as unknown as ExportQaCheck;
    if (seen.has(c.id)) return corrupt('duplicate QA check id');
    seen.add(c.id);
    if (c.id === 'dimensions' && c.status === 'pass') dimensionsPass = true;
    if (c.id === 'size' && c.status === 'pass') sizePass = true;
    if (c.status === 'fail') blockedReasons.push(`${c.label}: ${c.measuredValue}`);
    if (c.id === 'dimensions' && c.status === 'not_measured') {
      blockedReasons.push('Frame size not measured — render and measure before export.');
    }
    if (c.id === 'size' && c.status === 'not_measured') {
      blockedReasons.push('File size not measured — no rendered file to export.');
    }
  }
  if (!dimensionsPass) {
    blockedReasons.push('Frame size not measured as passing — render and measure before export.');
  }
  if (!sizePass) {
    blockedReasons.push('File size not measured as passing — no rendered file to export.');
  }
  return { ok: blockedReasons.length === 0, blockedReasons };
}

export function exportQaGate(checks: ExportQaCheck[]): GateVerdict {
  // Batch 119: throwing label/measuredValue getters (or a
  // proxy check list) fail closed generic, never escape and
  // never echo the thrown text.
  try {
    return exportQaGateInner(checks);
  } catch {
    return {
      ok: false,
      blockedReasons: ['Export QA unmeasured/corrupt (a QA check could not be read) — render, measure and re-check before export.'],
    };
  }
}

/**
 * Asset-rights enforcement for commercial export: licence-unknown assets
 * block; CC-BY (not CC0) requires attribution credit; non-commercial
 * licences block. Non-commercial/personal export is not gated here.
 *
 * Batch 65: shape/text corruption fails closed in both modes (a
 * guarantee/clearance licence claim is never a pass, even
 * non-commercial); only exact `commercial === false` is ungated —
 * a corrupt commercial flag reads commercial. An empty commercial
 * asset list is unmeasured, never ok. NC/ND/hard prose is read by
 * licenceRules, so spaced spellings ("non commercial") block too.
 */
function assetRightsGateInner(entries: RegistryEntry[], commercial: boolean): GateVerdict {
  const commercialUse = commercial !== false;
  if (!Array.isArray(entries) || entries.length > 500
    || (commercialUse && entries.length === 0)) {
    return {
      ok: false,
      blockedReasons: ['Asset registry is empty/corrupt — export rights are unmeasured and cannot pass on an empty or unreadable asset list.'],
    };
  }
  const blockedReasons: string[] = [];
  for (const raw of entries as unknown[]) {
    if (!isRec(raw) || !cleanText(raw.id, 200) || !cleanText(raw.title, 300)
      || !cleanText(raw.licence, 1000)
      || typeof raw.commercialAllowed !== 'boolean'
      || !optCleanText(raw.creditName, 300)
      || (raw.flags !== undefined && (!Array.isArray(raw.flags)
        || raw.flags.length > 50
        || raw.flags.some((f) => !cleanText(f, 100))))) {
      blockedReasons.push('An asset record is corrupt or its licence carries guarantee/clearance/sensitive text (not echoed) — blocked until rights are recorded cleanly.');
      continue;
    }
    const e = raw as unknown as RegistryEntry;
    // Identity ambiguity fails closed before licence logic.
    if (e.flags?.includes('asset_identity_missing') || e.flags?.includes('asset_identity_conflict')
      || ['unknown', 'licence unknown', 'license unknown', 'n/a', 'none', 'null', 'undefined', 'untitled']
        .includes(e.id.trim().toLowerCase())) {
      blockedReasons.push(`"${e.title}": asset identity missing or conflicting — blocked from commercial export until identity is recorded unambiguously.`);
      continue;
    }
    if (!commercialUse) continue;
    const r = licenceRestrictions(e.licence);
    if (r.unknown) {
      blockedReasons.push(`"${e.title}": licence unknown — blocked from commercial export until rights are recorded.`);
    } else if (r.nonCommercial || r.noDerivatives || hasHardLicenceRestriction(e.licence)) {
      blockedReasons.push(`"${e.title}": licence "${e.licence}" does not allow commercial use.`);
    } else if ((r.attributionRequired
        || /cc[- ]by(?![- ](nc|nd))/i.test(e.licence))
      && !(typeof e.creditName === 'string' && e.creditName.trim())) {
      blockedReasons.push(`"${e.title}": CC-BY requires attribution — add creator credit before commercial export.`);
    } else if (!e.commercialAllowed) {
      blockedReasons.push(`"${e.title}": not marked commercial-allowed under licence "${e.licence}".`);
    }
  }
  return { ok: blockedReasons.length === 0, blockedReasons };
}

export function assetRightsGate(entries: RegistryEntry[], commercial: boolean): GateVerdict {
  // Batch 119: throwing title/licence getters (or a proxy
  // registry) fail closed generic, never escape or echo.
  try {
    return assetRightsGateInner(entries, commercial);
  } catch {
    return {
      ok: false,
      blockedReasons: ['Asset registry is empty/corrupt — export rights are unmeasured and cannot pass on an empty or unreadable asset list.'],
    };
  }
}

/** State-driven UI audit: each surface must expose loading/empty/error. */
export function stateCoverage(source: string): { loading: boolean; empty: boolean; error: boolean } {
  // Batch 65: corrupt/oversize source is unmeasured (all false),
  // never a throw and never coverage claimed from garbage.
  if (typeof source !== 'string' || source.length > 2_000_000) {
    return { loading: false, empty: false, error: false };
  }
  return {
    loading: /loading|aria-busy|Skeleton|spinner|Working|Building/i.test(source),
    empty: /no [^<]{0,80}(yet|matched|drafts|entries)|nothing|empty/i.test(source),
    error: /error|failed|went wrong|try again/i.test(source),
  };
}

/** Unknown-licence approval: disabled unless typed acknowledgement. */
export const LICENCE_ACK_PHRASE = 'I accept the licence risk';
function approvalLicenceGateInner(licenceNote: string | undefined, typedAck?: string): GateVerdict {
  // Batch 65: missing/corrupt/invisible-split/guarantee/clearance/
  // restrictive notes all need the exact typed acknowledgement —
  // previously only unknown/unverified wording was gated, so a
  // guarantee claim or "unk\u200bnown" approved silently. The ack
  // records who accepted the risk; it never clears rights.
  const restrictive = !cleanText(licenceNote, 1000)
    || /unknown|unverified|not verified/i.test(licenceNote)
    || hasHardLicenceRestriction(licenceNote);
  if (!restrictive) return { ok: true, blockedReasons: [] };
  if (typeof typedAck === 'string' && typedAck.trim() === LICENCE_ACK_PHRASE) {
    return { ok: true, blockedReasons: [] };
  }
  return {
    ok: false,
    blockedReasons: [`Licence is unknown/unverified or carries an unverified claim. Approval is disabled until you type "${LICENCE_ACK_PHRASE}".`],
  };
}

export function approvalLicenceGate(licenceNote: string | undefined, typedAck?: string): GateVerdict {
  // Batch 119: screened notes keep refusing (belted cleanText
  // above); a corrupt note/ack that throws on read fails
  // closed generic — approval is never granted by a throw.
  try {
    return approvalLicenceGateInner(licenceNote, typedAck);
  } catch {
    return {
      ok: false,
      blockedReasons: [`Licence is unknown/unverified or carries an unverified claim. Approval is disabled until you type "${LICENCE_ACK_PHRASE}".`],
    };
  }
}
