// Personal Mode (11 Dec 2026): owner's personal environment first;
// commercial/security hardening follows in ~1 month. Personal mode
// turns rights gates into warnings + a recorded attestation for the
// owner's own drafts. Agency/Commercial mode keeps every gate:
// unknown-licence commercial-export block, creator client token,
// fail-closed auth. Agency-owned drafts are never decided through
// the personal path (server enforces this before mode is read).
// Human approval: required in Agency, optional in Personal.
// Auto-publish OFF applies in both modes.

import { LICENCE_ACK_PHRASE, type GateVerdict } from './reviewFixRound2';
import {
  classifyLicenceNote, licenceRestrictions,
  type LicenceNoteClassification,
} from './licenceRules';
import type { RegistryEntry } from './assetRegistry';

import { ownerClaimLabelUnsafe, ownerTextFoldUnsafe } from './ownerTextFold';

export type ProofCutMode = 'personal' | 'agency';
export const MODE_STORAGE_KEY = 'proofcut.mode';
export const PERSONAL_LABEL = 'Personal mode — rights not verified';

/**
 * Batch 40 (batch39 hunt #1): exact mode only. 'Agency', 'AGENCY',
 * 'agency ', 'Personal', '' and every non-string read AGENCY-strict,
 * never personal-lenient — a typo/corrupt mode must not downgrade
 * approval, quality, export-rights or ack gates to warn-only. Every
 * gate in this module normalizes through here first.
 */
export function exactProofCutMode(raw: unknown): ProofCutMode {
  return raw === 'personal' ? 'personal' : 'agency';
}

export function parseMode(raw: unknown): ProofCutMode {
  return exactProofCutMode(raw);
}

/** Invisible/format/tag characters: corrupt in notes, never echoed. */
const INVISIBLE_CHARS =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{e0000}-\u{e007f}]/gu;
const INVISIBLE_TEST =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{e0000}-\u{e007f}]/u;
export const LICENCE_NOTE_MAX_CHARS = 1000;
const NOTE_ECHO_MAX_CHARS = 500;

/**
 * Batch 53 (batch52 hunt #2): echoed note/title/credit/reason text
 * is screened, not just capped. Phone/email/secret-shaped text,
 * prompt-injection phrasing, newlines (forged extra lines) and
 * clearance claims ("licence cleared", "own all rights") are
 * withheld from every verdict/prompt echo. The licence itself is
 * still judged on its full verbatim text and stored verbatim by
 * callers — only the echo is withheld, never relabelled clear.
 */
// Batch 96 owner fix 1 (batch95 hunt #1): widened onto the
// shared owner fold (ownerTextFold, mirror of
// server/ownerTextScreen) — secret:/token= labels, spelled-out
// phones, guaranteeing and other guarantee inflections,
// leet/homoglyph clearance and disregard/forget/override
// injection previously read agency clear (ok, unmeasured:false,
// no ack) on a CC0 note and echoed verbatim. Now such a note is
// restrictive (agency blocks until the typed ack, ack never
// clears rights) and its echo is withheld. Bare "secret"/
// "cleared" prose is not a claim. Licence still judged verbatim.
// Batch 122 owner fix 1 (batch121 hunt #1): belt
// ownerClaimLabelUnsafe too — ownerTextFoldUnsafe's credential
// screen needs colon/equals/slash, so secret/token label+code
// ("secret hunter2", "token abc123", squashed "tokenabc123",
// leet "s3cret") echoed verbatim in qualityGateForMode (personal
// ok:true, unmeasured:false) and as asset title/licence/credit
// in assetRightsGateForMode. Now such reasons withhold generic
// with unmeasured:true and such asset fields withhold via
// echoField/idOk (both route through here). Bare secret/token
// noun prose ("secret ingredient", "queue token counter",
// "cleared the desk") and clean CC-BY 4.0 stay verbatim, never
// cleared; guaranteeing/cl34red/injection/phone withholding,
// unbounded-reason withholding and getter corrupt degradation
// are unchanged.
export function sensitiveEchoHit(text: string): boolean {
  return ownerTextFoldUnsafe(text) || ownerClaimLabelUnsafe(text)
    || /[\r\n]/.test(text);
}

/**
 * Batch 99 (batch98 hunt #3): a bare secret/token label in a
 * restrictive note ("CC-BY-NC secret hunter2") echoed verbatim
 * in promptText. The echo withholds on bare/squashed/leet
 * credential labels; classification/gate semantics unchanged.
 */
const bareCredentialLabelHit = (note: string): boolean => {
  if (note.length > 10_000) return true;
  const squashed = note.normalize('NFKC').toLowerCase()
    .replace(/4/g, 'a').replace(/3/g, 'e').replace(/0/g, 'o')
    .replace(/1/g, 'i').replace(/5/g, 's').replace(/7/g, 't')
    .replace(/@/g, 'a').replace(/\$/g, 's')
    .replace(/[^a-z]/g, '');
  return /secret|token|password|apikey/.test(squashed);
};

/** Capped, screened echo of a licence note for UI/audit text. */
export function licenceNoteEcho(note: unknown): string {
  if (note === undefined || note === null) return '(none recorded)';
  if (typeof note !== 'string') return '(corrupt licence note — not echoed)';
  if (INVISIBLE_TEST.test(note) || sensitiveEchoHit(note)
    || bareCredentialLabelHit(note)) {
    return '(licence note withheld — sensitive/corrupt text is not echoed; rights are not verified)';
  }
  const clean = note.trim();
  if (!clean) return '(none recorded)';
  return clean.length > NOTE_ECHO_MAX_CHARS
    ? `${clean.slice(0, NOTE_ECHO_MAX_CHARS)}… [truncated for display; full note judged]`
    : clean;
}

const echoField = (value: unknown, fallback: string): string => {
  if (typeof value !== 'string') return fallback;
  if (INVISIBLE_TEST.test(value) || sensitiveEchoHit(value)) return fallback;
  const clean = value.trim();
  if (!clean) return fallback;
  return clean.length > 200 ? `${clean.slice(0, 200)}…` : clean;
};

/**
 * Licence-note classification for the approval/ack gates: the
 * batch32 read, plus fail-closed corrupt shapes the strict batch39
 * guard pinned — a non-string note, or a note over the cap, is
 * restrictive (agency blocks until the typed ack, personal warns),
 * never clear and never a throw. The FULL note is classified (a
 * restrictive tail cannot be truncated away); only the echo is
 * capped/invisible-free (licenceNoteEcho).
 */
/**
 * Batch 53 (batch52 hunt #2): clearance/ownership prose needs
 * evidence. "I own all rights, commercial use allowed",
 * "creator-owned", "authorized" or "licensed stock" with no named
 * licence (CC0/CC-BY/Creative Commons/Pixabay/Pexels/public
 * domain) and no recorded authorization/permission/agreement is
 * an unverified claim, not a clear note: it reads unrecognised,
 * so agency needs the typed acknowledgement and personal warns.
 * A sensitive/injection/newline note is restrictive outright and
 * its echo is withheld (licenceNoteEcho); the ack path stays open.
 */
const NAMED_LICENCE_EVIDENCE =
  /\bcc0\b|\bcc[-\s]?by\b|\bcreative commons\b|\bpixabay\b|\bpexels\b|\bpublic domain\b/i;
const RECORDED_EVIDENCE =
  /\b(authori[sz]ation|permission|agreement|licen[cs]e|attestation)\s+(is\s+)?(recorded|documented|on file)\b|\brecorded by (the )?(agency|creator|client|owner)\b/i;

export function licenceNoteGateClassification(
  note: unknown,
): LicenceNoteClassification {
  if (note !== undefined && note !== null && typeof note !== 'string') {
    return {
      state: 'restrictive',
      reasons: ['licence note is corrupt (not text) — rights are not verified'],
    };
  }
  if (typeof note === 'string' && note.length > LICENCE_NOTE_MAX_CHARS) {
    const base = classifyLicenceNote(note);
    return {
      state: 'restrictive',
      reasons: [
        `licence note is oversized (${note.length} chars, cap ${LICENCE_NOTE_MAX_CHARS}) — corrupt, never read as clear`,
        ...base.reasons,
      ],
    };
  }
  const text = typeof note === 'string' ? note : undefined;
  const base = classifyLicenceNote(text);
  if (text && sensitiveEchoHit(text)
      && base.state !== 'restrictive' && base.state !== 'missing') {
    return {
      state: 'restrictive',
      reasons: [
        'licence note carries sensitive/injection/newline or clearance-claim text — corrupt, never read as clear, and not echoed',
        ...base.reasons,
      ],
    };
  }
  if ((base.state === 'clear' || base.state === 'condition') && text
      && !NAMED_LICENCE_EVIDENCE.test(text)
      && !RECORDED_EVIDENCE.test(text)) {
    return {
      state: 'unrecognised',
      reasons: [
        'licence note asserts ownership/authorization/commercial use without a named licence or recorded authorization — clearance prose needs evidence, rights are not verified',
        ...base.reasons,
      ],
    };
  }
  return base;
}

/**
 * Verifiable acknowledgement: only the exact typed phrase as a
 * string counts. A caller-forged boolean/object/array (true,
 * { ack: true }, [phrase]) is NOT an acknowledgement and never
 * throws; surrounding whitespace from typing is tolerated.
 */
export function isTypedLicenceAck(typed: unknown): boolean {
  return typeof typed === 'string' && typed.trim() === LICENCE_ACK_PHRASE;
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
  const exact = exactProofCutMode(mode);
  // Batch 53: frozen — a mutated policy must never relabel
  // auto-publish/approval/rights gates for display or decision.
  if (exact === 'personal') {
    return Object.freeze({
      mode: exact, label: PERSONAL_LABEL,
      banner: 'Personal mode: your environment, no non-essential restrictions. Rights/lint/critique show as warnings, approval is optional, caps are raised. Agency gates return in Agency mode. Auto-publish off.',
      rightsBlocking: false, clientTokenRequired: false, authFailClosed: false,
      humanApprovalRequired: false, approvalOptional: true, qualityBlocking: false, autoPublish: false,
    });
  }
  return Object.freeze({
    mode: exact, label: 'Agency / Commercial mode — all gates on',
    banner: 'Agency mode: unknown-licence commercial export blocked, creator approval needs a single-use token, API auth fails closed. Human approval required; auto-publish off.',
    rightsBlocking: true, clientTokenRequired: true, authFailClosed: true,
    humanApprovalRequired: true, approvalOptional: false, qualityBlocking: true, autoPublish: false,
  });
}

export interface ModeGateVerdict extends GateVerdict {
  warnings: string[];
  attestationRecorded: boolean;
  /**
   * Batch 71 (batch70 hunt #6): explicit unmeasured flag. True
   * whenever the gate could not verify what it judges — corrupt
   * registry/note/reasons, withheld reason text, unknown or
   * restrictive licence, empty asset list — so a warn-by-design
   * personal `ok: true` (or an acknowledged agency ok) is never
   * read as verified/cleared. Every gate in this module always
   * sets it; a hand-built verdict without it must be treated as
   * unmeasured, never verified. Optional only so existing
   * hand-built verdicts elsewhere keep compiling.
   */
  unmeasured?: boolean;
}

/**
 * Approval licence gate per mode (batch32: the full licence-note
 * classification, not only unknown/unverified wording).
 * - clear note: passes in both modes.
 * - condition note (attribution / no-resale): passes with disclosed
 *   warnings in both modes — the condition must ship with the reel.
 * - restrictive / missing / unrecognised note (NC, ND, editorial,
 *   expired, revoked, all-rights-reserved, no licence, unknown):
 *   Agency BLOCKS until the typed acknowledgement (recorded in
 *   audit); Personal WARNS and records the attestation when typed.
 * Auto-publish stays off in both modes; acknowledgement never
 * clears rights, it records who accepted the risk.
 */
export function approvalLicenceGateForMode(
  mode: ProofCutMode, licenceNote: string | undefined, typedAck?: string,
): ModeGateVerdict {
  // Batch 40: exact 'personal' only warns; every other mode value
  // ('Agency' typo included) is agency-strict. The ack must be the
  // exact typed phrase string — a forged boolean/object never acks.
  const exact = exactProofCutMode(mode);
  const { state, reasons } = licenceNoteGateClassification(licenceNote);
  const acked = isTypedLicenceAck(typedAck);
  if (state === 'clear') {
    return { ok: true, blockedReasons: [], warnings: [], attestationRecorded: false, unmeasured: false };
  }
  if (state === 'condition') {
    // Measured condition (e.g. attribution) — disclosed, not cleared
    // beyond its terms; not unmeasured.
    return {
      ok: true,
      blockedReasons: [],
      warnings: reasons.map((r) => `Licence condition: ${r}.`),
      attestationRecorded: acked,
      unmeasured: false,
    };
  }
  // Restrictive/missing/unrecognised (incl. bare CC BY-NC verbatim,
  // corrupt or oversized notes): rights unmeasured in both modes —
  // personal warn-ok and agency ack-ok are never verified/cleared.
  const detail = reasons.join('; ');
  if (exact === 'agency') {
    if (acked) {
      return {
        ok: true,
        blockedReasons: [],
        warnings: [`Licence risk acknowledged by typed phrase (${detail}). Rights are not cleared by this acknowledgement.`],
        attestationRecorded: true,
        unmeasured: true,
      };
    }
    return {
      ok: false,
      blockedReasons: [
        `Licence gate (agency): ${detail}. Approval is disabled until you type "${LICENCE_ACK_PHRASE}" — recorded in audit; it does not clear rights.`,
      ],
      warnings: [],
      attestationRecorded: false,
      unmeasured: true,
    };
  }
  return {
    ok: true,
    blockedReasons: [],
    warnings: [`${PERSONAL_LABEL}. Licence note: ${licenceNoteEcho(licenceNote)} (${detail}).`],
    attestationRecorded: acked,
    unmeasured: true,
  };
}

/**
 * Export rights per mode (batch32: licenceRules read, so NC/ND in
 * every spelling and restrictive prose count, not only the old
 * cc-by-nc regex). Agency commercial export BLOCKS on unknown /
 * restrictive / unmarked-commercial / missing-credit assets;
 * Personal WARNS with the same reasons and never blocks. Conditions
 * (attribution present, no-resale) disclose as warnings in both.
 * Non-commercial agency export is not blocked, but restrictive
 * assets still disclose as warnings.
 */
export function assetRightsGateForMode(
  mode: ProofCutMode, entries: RegistryEntry[], commercial: boolean,
): ModeGateVerdict {
  // Batch 40: exact 'personal' only warns; a corrupt/typo mode is
  // agency. Non-commercial leniency needs exact `false` — a falsy
  // corrupt commercial flag (0, '', null) reads commercial.
  const exact = exactProofCutMode(mode);
  const commercialUse = commercial !== false;
  if (!Array.isArray(entries)) {
    const reason = 'Asset registry is corrupt/unmeasured — export rights cannot be verified.';
    // Batch 71: corrupt registry is explicitly unmeasured — the
    // personal warn-ok must never read as rights verified.
    return exact === 'agency'
      ? { ok: false, blockedReasons: [reason], warnings: [], attestationRecorded: false, unmeasured: true }
      : { ok: true, blockedReasons: [], warnings: [`${PERSONAL_LABEL}. ${reason}`], attestationRecorded: false, unmeasured: true };
  }
  const hard: string[] = [];
  const conditions: string[] = [];
  // Batch 53 (batch52 hunt #2): an EMPTY asset list is unmeasured,
  // never agency commercial rights ok:true. (The export manifest's
  // explicit allowNoAssets asset-free path skips this gate; a bare
  // empty list here proves nothing.) Personal/non-commercial
  // disclose it as a warning instead of blocking.
  if (entries.length === 0) {
    hard.push('No assets recorded — export rights are unmeasured and cannot pass agency commercial export on an empty asset list.');
  }
  for (const e of entries) {
    try {
    const rec = (typeof e === 'object' && e !== null && !Array.isArray(e))
      ? e as unknown as Record<string, unknown> : null;
    // Snapshot fields once; a throwing getter lands in the catch
    // and fails closed with a generic reason (never echoes it).
    const rawId = rec?.id;
    const rawTitle = rec?.title;
    const rawFlags = rec?.flags;
    const rawLicence = rec?.licence;
    const rawCommercial = rec?.commercialAllowed;
    const rawCredit = rec?.creditName;
    const title = echoField(rawTitle ?? rawId, 'asset');
    const flags = rawFlags;
    const idOk = typeof rawId === 'string'
      && rawId.trim().length > 0 && rawId.length <= 200
      && !['unknown', 'licence unknown', 'license unknown', 'n/a', 'none', 'null', 'undefined', 'untitled']
        .includes(rawId.trim().toLowerCase())
      && !INVISIBLE_TEST.test(rawId)
      && !sensitiveEchoHit(rawId);
    // Identity ambiguity fails closed before licence logic.
    if (!rec || !idOk
        || (flags !== undefined && !Array.isArray(flags))
        || (Array.isArray(flags) && (flags.includes('asset_identity_missing')
          || flags.includes('asset_identity_conflict')))) {
      hard.push(`"${title}": asset identity missing or conflicting — blocked from commercial export until identity is recorded unambiguously.`);
      continue;
    }
    const licence = typeof rawLicence === 'string' ? rawLicence : undefined;
    const licenceEcho = echoField(licence, 'unknown');
    const r = licenceRestrictions(licence);
    if (r.unknown) {
      hard.push(`"${title}": licence unknown — blocked from commercial export until rights are recorded.`);
    } else if (r.nonCommercial || r.noDerivatives) {
      hard.push(`"${title}": licence "${licenceEcho}" does not allow commercial use.`);
    } else if (!r.commercialAllowed) {
      hard.push(`"${title}": licence "${licenceEcho}" is not recognised as commercial-allowed.`);
    } else if (rawCommercial !== true) {
      // Exact true only: a forged 'false'/1 flag never marks an
      // asset commercial-allowed.
      hard.push(`"${title}": not marked commercial-allowed under licence "${licenceEcho}".`);
    }
    if (r.attributionRequired || /cc[-\s]?by(?![-\s]?(nc|nd))/i.test(licence ?? '')) {
      const credit = typeof rawCredit === 'string' ? rawCredit.trim() : '';
      if (!credit || INVISIBLE_TEST.test(credit) || sensitiveEchoHit(credit)) {
        hard.push(`"${title}": attribution required — add a clean creator credit before commercial export.`);
      } else {
        conditions.push(`"${title}": attribution credit for ${echoField(credit, 'creator')} must ship with the reel.`);
      }
    }
    if (r.resaleRestricted) {
      conditions.push(`"${title}": licence bars resale/redistribution of the asset itself.`);
    }
    } catch {
    hard.push('"asset": asset record is corrupt/unreadable — blocked from commercial export until identity and licence are recorded unambiguously.');
   }
  }
  // Batch 71: any hard reason (empty/corrupt registry, unknown or
  // restrictive licence incl. bare CC BY-NC, missing identity or
  // credit) is unmeasured — warn-ok in personal / non-commercial
  // agency is never rights verified. Conditions alone (credit
  // present, no-resale) are measured and disclosed.
  const unmeasured = hard.length > 0;
  if (exact === 'personal') {
    return {
      ok: true,
      blockedReasons: [],
      warnings: [...hard, ...conditions],
      attestationRecorded: false,
      unmeasured,
    };
  }
  if (!commercialUse) {
    return { ok: true, blockedReasons: [], warnings: [...hard, ...conditions], attestationRecorded: false, unmeasured };
  }
  return {
    ok: hard.length === 0,
    blockedReasons: hard,
    warnings: conditions,
    attestationRecorded: false,
    unmeasured,
  };
}


/** Personal caps: runaway guards only, far beyond reel formats. */
// Batch 53 (batch52 hunt #2): frozen — runtime mutation must never
// raise the personal caps or append an "auto-publish on" line.
export const PERSONAL_CAPS = Object.freeze(
  { maxSceneSec: 600, maxTotalSec: 3600, maxScenes: 1000, maxCaptionChars: 2000 } as const,
);

/**
 * Quality gates per mode: agency blocks, personal warns. Batch 40:
 * exact 'personal' only warns — a corrupt/typo mode blocks like
 * agency, and corrupt reasons (non-array / non-string entries)
 * never read as a clean pass.
 */
export function qualityGateForMode(mode: ProofCutMode, reasons: string[]): ModeGateVerdict {
  const exact = exactProofCutMode(mode);
  // Batch 53: reasons are screened before echo — a phone/injection/
  // newline/clearance reason is withheld (still counts as a reason:
  // agency blocks, personal warns), never echoed verbatim. A
  // throwing accessor/proxy reads corrupt, never a clean pass.
  let clean: string[];
  // Batch 71: corrupt reasons or any withheld reason text reads
  // explicitly unmeasured — personal warn-ok is never quality
  // verified. Plain measured reasons (and a clean empty list)
  // are measured: unmeasured false, warnings/block still speak.
  let unmeasured = false;
  try {
    if (Array.isArray(reasons) && reasons.length <= 1000
      && reasons.every((r) => typeof r === 'string')) {
      clean = reasons.map((r) => {
        if (INVISIBLE_TEST.test(r) || sensitiveEchoHit(r)) {
          unmeasured = true;
          return 'Quality reason withheld — sensitive/corrupt text is not echoed; quality is not verified.';
        }
        return r.length > 500 ? `${r.slice(0, 500)}…` : r;
      });
    } else {
      unmeasured = true;
      clean = ['Quality gate reasons are corrupt/unmeasured — quality cannot be verified.'];
    }
  } catch {
    unmeasured = true;
    clean = ['Quality gate reasons are corrupt/unmeasured — quality cannot be verified.'];
  }
  if (exact === 'agency') {
    return { ok: clean.length === 0, blockedReasons: clean, warnings: [], attestationRecorded: false, unmeasured };
  }
  return { ok: true, blockedReasons: [], warnings: clean, attestationRecorded: false, unmeasured };
}

/** Remaining restrictions in Personal Mode, documented honestly. */
export const REMAINING_RESTRICTIONS = Object.freeze([
  'Law: no downloader/ripper lane; agency authorization/client approval unchanged',
  'Honesty labels: licence unknown, n= evidence, simulated vs measured stay labelled',
  'Secret protection: keys never in chat/repo; desktop/API token checks stay',
  'Cost/rate safety: provider cost caps, quota and rate limits stay',
  'Auto-publish off in both modes (posting is always manual)',
  'Runaway guards only: 3 GB upload, personal caps in PERSONAL_CAPS, disk-space checks',
] as const);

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
const cleanWorkspaceId = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0
  && value === value.trim() && value.length <= 200
  && !/[/\\]/.test(value) && !INVISIBLE_TEST.test(value);

export function resolveServerMode(ctx: ServerModeContext): { mode: ProofCutMode; reason: string } {
  // Batch 40: authentication flags must be exact booleans — a
  // truthy string ('false'), 1 or {} never grants personal — and
  // the workspace id must be a clean non-empty string. Any corrupt
  // shape refuses personal (agency gates), never throws.
  if (typeof ctx !== 'object' || ctx === null || Array.isArray(ctx)) {
    return { mode: 'agency', reason: 'personal refused: server mode context corrupt' };
  }
  // Batch 53 (batch52 hunt #2): getter-safe — fields are read only
  // from own data properties; an accessor/inherited field is never
  // invoked and reads as absent, refusing personal instead of
  // throwing (a throwing getter previously crashed resolution).
  const field = (key: string): unknown => {
    try {
      const desc = Object.getOwnPropertyDescriptor(ctx, key);
      return desc && 'value' in desc ? desc.value : undefined;
    } catch { return undefined; }
  };
  const requestedMode = field('requestedMode');
  const workspaceId = field('workspaceId');
  if (requestedMode !== 'personal') return { mode: 'agency', reason: 'agency requested/default' };
  if (!cleanWorkspaceId(workspaceId)) {
    return { mode: 'agency', reason: 'personal refused: workspace id missing/corrupt' };
  }
  const ownerRaw = field('ownerWorkspaceId');
  let ownerWs = '';
  if (ownerRaw !== undefined && ownerRaw !== null
      && !(typeof ownerRaw === 'string' && ownerRaw.trim() === '')) {
    if (!cleanWorkspaceId(ownerRaw)) {
      return { mode: 'agency', reason: 'personal refused: owner workspace id corrupt' };
    }
    ownerWs = ownerRaw;
  }
  if (ownerWs && workspaceId !== ownerWs) {
    return { mode: 'agency', reason: 'personal refused: not the owner workspace' };
  }
  const isLoopback = field('isLoopback') === true;
  const desktopAuthenticated = field('desktopAuthenticated') === true;
  const apiAuthenticated = field('apiAuthenticated') === true;
  const authenticated = isLoopback || desktopAuthenticated || apiAuthenticated;
  if (!authenticated) return { mode: 'agency', reason: 'personal refused: no authenticated owner context' };
  if (!ownerWs && !isLoopback && !desktopAuthenticated) {
    return { mode: 'agency', reason: 'personal refused: owner workspace not configured for remote use' };
  }
  return { mode: 'personal', reason: 'owner workspace + authenticated owner context' };
}
