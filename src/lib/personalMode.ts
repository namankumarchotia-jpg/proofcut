// Personal Mode (11 Dec 2026): owner's personal environment first;
// commercial/security hardening follows in ~1 month. Personal mode
// turns rights gates into warnings + a recorded attestation for the
// owner's own drafts. Agency/Commercial mode keeps every gate:
// unknown-licence commercial-export block, creator client token,
// fail-closed auth. Agency-owned drafts are never decided through
// the personal path (server enforces this before mode is read).
// Human approval: required in Agency, optional in Personal.
// Auto-publish OFF applies in both modes.

import { approvalLicenceGate, assetRightsGate, LICENCE_ACK_PHRASE, type GateVerdict } from './reviewFixRound2';
import type { RegistryEntry } from './assetRegistry';

export type ProofCutMode = 'personal' | 'agency';
export const MODE_STORAGE_KEY = 'proofcut.mode';
export const PERSONAL_LABEL = 'Personal mode — rights not verified';

export function parseMode(raw: unknown): ProofCutMode {
  return raw === 'personal' ? 'personal' : 'agency';
}

export interface ModePolicy {
  mode: ProofCutMode;
  label: string;
  banner: string;
  /** Rights/licence problems hard-block approval/export. */
  rightsBlocking: boolean;
  /** Creator client token required for agency approval. */
  clientTokenRequired: boolean;
  /** Non-loopback API fails closed without a token. */
  authFailClosed: boolean;
  humanApprovalRequired: boolean;
  approvalOptional: boolean;
  qualityBlocking: boolean;
  autoPublish: false;
}

export function modePolicy(mode: ProofCutMode): ModePolicy {
  if (mode === 'personal') {
    return {
      mode, label: PERSONAL_LABEL,
      banner: 'Personal mode: your environment, no non-essential restrictions. Rights/lint/critique show as warnings, approval is optional, caps are raised. Agency gates return in Agency mode. Auto-publish off.',
      rightsBlocking: false, clientTokenRequired: false, authFailClosed: false,
      humanApprovalRequired: false, approvalOptional: true, qualityBlocking: false, autoPublish: false,
    };
  }
  return {
    mode, label: 'Agency / Commercial mode — all gates on',
    banner: 'Agency mode: unknown-licence commercial export blocked, creator approval needs a single-use token, API auth fails closed. Human approval required; auto-publish off.',
    rightsBlocking: true, clientTokenRequired: true, authFailClosed: true,
    humanApprovalRequired: true, approvalOptional: false, qualityBlocking: true, autoPublish: false,
  };
}

export interface ModeGateVerdict extends GateVerdict { warnings: string[]; attestationRecorded: boolean }

/**
 * Approval licence gate per mode. Agency: existing hard gate.
 * Personal: unknown licence warns; approval proceeds once the owner
 * attests (typed phrase), and the attestation is recorded in audit.
 */
export function approvalLicenceGateForMode(
  mode: ProofCutMode, licenceNote: string | undefined, typedAck?: string,
): ModeGateVerdict {
  const unknown = !!licenceNote && /unknown|not verified|unverified/i.test(licenceNote);
  if (mode === 'agency') {
    const v = approvalLicenceGate(licenceNote, typedAck);
    return { ...v, warnings: [], attestationRecorded: unknown && v.ok };
  }
  if (!unknown) return { ok: true, blockedReasons: [], warnings: [], attestationRecorded: false };
  const warnings = [`${PERSONAL_LABEL}. Licence note: ${licenceNote}`];
  return { ok: true, blockedReasons: [], warnings, attestationRecorded: (typedAck ?? '').trim() === LICENCE_ACK_PHRASE };
}

/** Export rights per mode: agency commercial blocks; personal warns. */
export function assetRightsGateForMode(
  mode: ProofCutMode, entries: RegistryEntry[], commercial: boolean,
): ModeGateVerdict {
  const v = assetRightsGate(entries, commercial);
  if (mode === 'agency') return { ...v, warnings: [], attestationRecorded: false };
  return { ok: true, blockedReasons: [], warnings: v.blockedReasons, attestationRecorded: false };
}


/** Personal caps: runaway guards only, far beyond reel formats. */
export const PERSONAL_CAPS = { maxSceneSec: 600, maxTotalSec: 3600, maxScenes: 1000, maxCaptionChars: 2000 } as const;

/** Quality gates per mode: agency blocks, personal warns. */
export function qualityGateForMode(mode: ProofCutMode, reasons: string[]): ModeGateVerdict {
  if (mode === 'agency') return { ok: reasons.length === 0, blockedReasons: reasons, warnings: [], attestationRecorded: false };
  return { ok: true, blockedReasons: [], warnings: reasons, attestationRecorded: false };
}

/** Remaining restrictions in Personal Mode, documented honestly. */
export const REMAINING_RESTRICTIONS = [
  'Law: no downloader/ripper lane; agency authorization/client approval unchanged',
  'Honesty labels: licence unknown, n= evidence, simulated vs measured stay labelled',
  'Secret protection: keys never in chat/repo; desktop/API token checks stay',
  'Cost/rate safety: provider cost caps, quota and rate limits stay',
  'Auto-publish off in both modes (posting is always manual)',
  'Runaway guards only: 3 GB upload, personal caps in PERSONAL_CAPS, disk-space checks',
] as const;

/**
 * Server-side mode resolution (ChatGPT P0): req.body.mode is a REQUEST,
 * never authority. Personal is honoured only for the isolated owner
 * workspace AND an authenticated owner context (loopback, desktop
 * token, or API token). Anyone else sending mode:'personal' gets
 * agency gates. Owner workspace = PROOFCUT_OWNER_WORKSPACE_ID when
 * set; unset means single-owner local install (loopback/desktop only).
 */
export interface ServerModeContext {
  requestedMode: unknown;
  workspaceId: string;
  ownerWorkspaceId?: string | null;
  isLoopback: boolean;
  desktopAuthenticated: boolean;
  apiAuthenticated: boolean;
}
export function resolveServerMode(ctx: ServerModeContext): { mode: ProofCutMode; reason: string } {
  if (parseMode(ctx.requestedMode) !== 'personal') return { mode: 'agency', reason: 'agency requested/default' };
  const ownerWs = (ctx.ownerWorkspaceId ?? '').trim();
  if (ownerWs && ctx.workspaceId !== ownerWs) {
    return { mode: 'agency', reason: 'personal refused: not the owner workspace' };
  }
  const authenticated = ctx.isLoopback || ctx.desktopAuthenticated || ctx.apiAuthenticated;
  if (!authenticated) return { mode: 'agency', reason: 'personal refused: no authenticated owner context' };
  if (!ownerWs && !ctx.isLoopback && !ctx.desktopAuthenticated) {
    return { mode: 'agency', reason: 'personal refused: owner workspace not configured for remote use' };
  }
  return { mode: 'personal', reason: 'owner workspace + authenticated owner context' };
}
