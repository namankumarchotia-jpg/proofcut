/**
 * Batch 33C — licence-acknowledgement prompt path for Upload-to-Reel
 * approval. Before this, the view prompted only when the licence note
 * matched /not verified|unknown/: a restrictive note (CC BY-NC,
 * editorial-only, all-rights-reserved, expired, unrecognised prose)
 * never got a prompt, so agency approval dead-ended at the server's
 * 409 with no way to type the acknowledgement, and personal mode got
 * no warning/attestation path at all.
 *
 * This plan reuses the batch-32 reads — classifyLicenceNote for the
 * note state and approvalLicenceGateForMode for the mode verdict —
 * so the UI prompt, the server gate and the audit record all judge
 * the same note the same way. Acknowledgement never clears rights:
 * it records who accepted the risk. Agency blocks approval until the
 * exact typed phrase; personal warns and records the attestation
 * when typed (cancelling still approves, warning disclosed).
 * Auto-publish stays OFF in both modes.
 *
 * Batch 40 (batch39 hunt #1): exact mode only — 'Agency' or any
 * corrupt mode is agency-strict, never personal warn-only. A plan
 * is verifiable only if THIS module issued it: issued plans are
 * registered (WeakMap) with their mode+note snapshot, and resolve
 * recomputes from that snapshot, ignoring every supplied field. A
 * forged/spread/serialized plan object, or a caller-forged
 * boolean/object acknowledgement, never proceeds. Non-string or
 * oversized notes are restrictive, never a throw, and the note is
 * echoed capped/invisible-free.
 *
 * Batch 53 (batch52 hunt #3): the issued plan is DEEP-frozen
 * (classification + reasons, gateWithoutAck + its arrays), so the
 * nested verdicts cannot be mutated to clear/ok:true for display;
 * the note echo in promptText is screened (phone/injection/newline/
 * clearance text withheld via licenceNoteEcho), and forged
 * ownership/clearance prose without evidence needs the agency
 * acknowledgement (licenceNoteGateClassification).
 */
import {
  hasHardLicenceRestriction,
  type LicenceNoteClassification,
} from './licenceRules';
import {
  approvalLicenceGateForMode,
  exactProofCutMode,
  isTypedLicenceAck,
  licenceNoteEcho,
  licenceNoteGateClassification,
  PERSONAL_LABEL,
  type ModeGateVerdict,
  type ProofCutMode,
} from './personalMode';
import { LICENCE_ACK_PHRASE } from './reviewFixRound2';

export interface UploadLicenceAckPlan {
  mode: ProofCutMode;
  classification: LicenceNoteClassification;
  /** Restrictive / missing / unrecognised note: prompt before approve. */
  needsAckPrompt: boolean;
  /** Agency: approval must not be sent until the exact phrase is typed. */
  blockedUntilAck: boolean;
  /** Personal: warning only; attestation recorded when typed. */
  warnOnly: boolean;
  /** Exact phrase the human must type (never pre-filled for them). */
  ackPhrase: string;
  /** window.prompt text, or null when no prompt is needed. */
  promptText: string | null;
  /** Honest disclosure shown beside the approval controls. */
  disclosure: string;
  /** Gate verdict with no acknowledgement typed yet. */
  gateWithoutAck: ModeGateVerdict;
}

/**
 * Batch 77 (batch76 hunt #7 residual): restrictive prose beside a
 * permissive token must prompt/block in agency mode from THIS
 * plan itself, never proceed unacknowledged on the licence
 * read's say-so alone. licenceRules now catches the headline
 * phrasings at source; this belt catches the variants it still
 * misses ("sample/comp", bare "paywall"/"preview", "internal
 * use", "single-use only", "fee applies", "do-not-use",
 * "valid till Dec 2020", bare "one-time"/"single use") and any
 * future read regression. Licence stays verbatim (only the
 * screened echo is shown); the ack records risk acceptance and
 * never clears rights. Personal stays warn-only, disclosed.
 */
const BELT_INVISIBLE =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/gu;
const RESTRICTIVE_PROSE_BELT: Array<{ re: RegExp; reason: string }> = [
  { re: /\bdo not use\b|\bnever use\b|\bmust not be used\b|\b(?:use|usage) (?:is )?(?:prohibited|forbidden|banned|not (?:allowed|permitted))\b|\bnot for use\b/,
    reason: 'note bans use outright beside its permissive token' },
  { re: /\bwatermark(?:ed)?\b|\bpreview\b|\bsample\b|\bcomp(?:ing)?\b|\bnot for (?:final|production) use\b/,
    reason: 'note is a watermarked/preview/sample/comp asset, not a production licence' },
  { re: /\bprofit(?: making)? (?:use )?(?:is )?(?:banned|prohibited|forbidden|not (?:allowed|permitted))\b|\bnot for profit\b|\bno profit(?: making)? use\b|\bnon ?profit use only\b/,
    reason: 'note bans profit-making use beside its permissive token' },
  { re: /\btakedown\b|\bdmca\b|\brights? holder (?:has )?objected\b|\b(?:copyright|infringement) (?:claim|complaint|dispute)\b/,
    reason: 'note records a takedown/DMCA/rights-holder objection' },
  { re: /\bn[0o]n ?c[0o]mmercial\b|\bnon ?c0mmercial\b|\bn0n ?commercial\b|\bno commercial(?:ly)?\b|\bnot for commercial\b|\bcommercial (?:use )?(?:is )?(?:prohibited|forbidden|banned|not (?:allowed|permitted))\b/,
    reason: 'note carries a non-commercial term (leet spellings included)' },
  { re: /\bpaywall\b|\binternal (?:review|use)\b|\bfor internal\b|\bclassroom screening\b/,
    reason: 'note limits the asset to paywall/internal/classroom scope' },
  { re: /\bone time(?: use)?\b|\bsingle use\b|\bsublicen[cs]e (?:is )?not allowed\b|\bno sublicen[cs]e\b/,
    reason: 'note limits use to one-time/single use or bars sublicensing' },
  { re: /\bfee (?:is )?(?:required|applies)\b|\bcommercial use for a fee\b|\blicen[cs]e fee\b|\bpaid licen[cs]e\b|\brequires? (?:a )?(?:fee|payment)\b/,
    reason: 'note requires a fee/paid licence beside its permissive token' },
  { re: /\bvalid (?:only )?(?:till|until|through|thru) (?:[a-z]{3,9} )?\d{4}\b|\bexpires? (?:on |in )?(?:[a-z]{3,9} )?\d{4}\b|\bexpires? soon\b|\bexpiry (?:date )?\d{4}\b|\bexpired\b|\blicen[cs]e (?:has )?(?:lapsed|expired|terminated)\b/,
    reason: 'note is dated/expired — a lapsed or time-boxed permission is not a general one' },
  { re: /\bterritory\s*:\s*(?!(?:worldwide|global|all)\b)\S+|\bonly in (?:the )?(?:india|usa|uk|europe|asia|africa|america|canada|australia|germany|france|japan|china|brazil|mexico|spain|italy|netherlands|singapore|uae|pakistan|bangladesh|nepal|sri lanka)\b/,
    reason: 'note is territory-only beside its permissive token' },
  // Batch 99 (batch98 hunt #3): editorial/personal-only scope in
  // the belt too (leet spellings fold in the read below).
  { re: /\beditorial(?: use)? only\b|\bpersonal(?: use)? only\b/,
    reason: 'note is editorial/personal-only beside its permissive token' },
];
/** Capitalised "<Place> only" in the raw note (territory scope). */
const TERRITORY_ONLY =
  /\b(?!Attribution\b|Credit\b|Commercial\b|Personal\b|Editorial\b|Preview\b|Sample\b|Internal\b|Classroom\b|Worldwide\b|Global\b|Free\b)[A-Z][a-z]{2,}(?: [A-Z][a-z]{2,})? only\b/;
function restrictiveProseBeltReasons(note: string): string[] {
  if (note.length > 5000) return []; // overlong already restrictive upstream
  const raw = note.normalize('NFKC').replace(BELT_INVISIBLE, '');
  // Separator spellings read the same: do-not-use, sample/comp,
  // single-use, one_time. Batch 99: leet spellings fold too
  // (editori4l/w4termarked/s1ngle) — a digit/@/$ inside a word
  // reads as the letter it imitates; versions/dates keep digits.
  // The NC pattern still matches the folded "non commercial".
  const leet: Record<string, string> = {
    '4': 'a', '3': 'e', '0': 'o', '1': 'i', '5': 's', '7': 't',
    '@': 'a', '$': 's',
  };
  const folded = raw.toLowerCase().replace(/[0-9@$]/g,
    (ch, offset: number, whole: string) =>
      (/[a-z]/.test(whole[offset - 1] ?? '')
        || /[a-z]/.test(whole[offset + 1] ?? ''))
        ? (leet[ch] ?? ch) : ch);
  const read = folded.replace(/[-_/]+/g, ' ').replace(/\s+/g, ' ');
  const reasons = RESTRICTIVE_PROSE_BELT
    .filter(({ re }) => re.test(read))
    .map(({ reason }) => reason);
  if (TERRITORY_ONLY.test(raw)) {
    reasons.push('note is territory-only beside its permissive token');
  }
  return [...new Set(reasons)];
}

interface PlanSnapshot {
  mode: ProofCutMode;
  licenceNote: string | undefined;
  corruptNote: boolean;
}

/** Plans this module issued, keyed by object identity. */
const issuedPlans = new WeakMap<object, PlanSnapshot>();

function buildPlan(snapshot: PlanSnapshot): UploadLicenceAckPlan {
  const { mode } = snapshot;
  const noteForGate = snapshot.corruptNote
    ? (123 as unknown as string)
    : snapshot.licenceNote;
  const baseClassification = licenceNoteGateClassification(noteForGate);
  const baseGate = approvalLicenceGateForMode(mode, noteForGate);
  // Batch 62 (batch61 hunt #4): a condition/clear note carrying
  // a missed restriction ("CC-BY, do not monetize") must prompt
  // and block agency — never proceed unprompted. licenceRules
  // now classifies those restrictive at source; this direct
  // hard-restriction read is the belt-and-braces so the ack
  // plan can never disagree with the licence read. Personal
  // stays warn-only, disclosed, never cleared.
  const beltReasons = typeof noteForGate === 'string'
    && (baseClassification.state === 'clear'
      || baseClassification.state === 'condition')
    ? restrictiveProseBeltReasons(noteForGate)
    : [];
  const hardRestriction = typeof noteForGate === 'string'
    && (baseClassification.state === 'clear'
      || baseClassification.state === 'condition')
    && (hasHardLicenceRestriction(noteForGate) || beltReasons.length > 0);
  const classification: LicenceNoteClassification = hardRestriction
    ? {
        state: 'restrictive',
        reasons: [
          'licence note carries a hard restriction (no-monetisation / limited scope / consent / lapsed rights) beside its permissive token — restrictive term wins, rights are not cleared',
          ...beltReasons,
          ...baseClassification.reasons,
        ],
      }
    : baseClassification;
  const gateWithoutAck: ModeGateVerdict = hardRestriction
    ? (mode === 'agency'
        ? {
            ok: false,
            blockedReasons: [
              `Licence gate (agency): ${classification.reasons.join('; ')}. Approval is disabled until you type "${LICENCE_ACK_PHRASE}" — recorded in audit; it does not clear rights.`,
            ],
            warnings: [],
            attestationRecorded: false,
          }
        : {
            ok: true,
            blockedReasons: [],
            warnings: [
              `${PERSONAL_LABEL}. Licence note carries a hard restriction (${classification.reasons.join('; ')}). Personal mode warns only — rights are NOT cleared.`,
            ],
            attestationRecorded: false,
          })
    : baseGate;
  const needsAckPrompt =
    classification.state === 'restrictive' ||
    classification.state === 'missing' ||
    classification.state === 'unrecognised';
  const reasons = classification.reasons.join('; ');
  if (!needsAckPrompt) {
    return deepFreezePlan({
      mode,
      classification,
      needsAckPrompt: false,
      blockedUntilAck: false,
      warnOnly: false,
      ackPhrase: LICENCE_ACK_PHRASE,
      promptText: null,
      disclosure:
        classification.state === 'condition'
          ? `Licence condition: ${reasons}. The condition must ship with the reel; no acknowledgement prompt is needed.`
          : 'Licence note records a recognisable licence/ownership/permission; no acknowledgement prompt is needed. Rights are as recorded, not independently verified by ProofCut.',
      gateWithoutAck,
    });
  }
  const blockedUntilAck = mode === 'agency';
  const disclosure = blockedUntilAck
    ? `Licence gate (agency): ${reasons}. Approval is blocked until you type "${LICENCE_ACK_PHRASE}" — the typed acknowledgement is recorded in the audit log. Rights are NOT cleared by this acknowledgement; you are accepting the licence risk.`
    : `${PERSONAL_LABEL}. Licence: ${reasons}. Personal mode warns instead of blocking: type "${LICENCE_ACK_PHRASE}" to record your attestation in the audit log, or cancel to approve with this warning only. Rights are NOT cleared either way.`;
  return deepFreezePlan({
    mode,
    classification,
    needsAckPrompt: true,
    blockedUntilAck,
    warnOnly: !blockedUntilAck,
    ackPhrase: LICENCE_ACK_PHRASE,
    promptText:
      `Licence: ${reasons}.\n` +
      `Note: ${licenceNoteEcho(noteForGate)}\n` +
      `Rights are NOT cleared by acknowledging — you accept the licence risk, and the acknowledgement is recorded in the audit log.\n` +
      (blockedUntilAck
        ? `Agency mode: approval is blocked until you type exactly: ${LICENCE_ACK_PHRASE}`
        : `Personal mode: type exactly "${LICENCE_ACK_PHRASE}" to record your attestation, or cancel to approve with the warning only.`),
    disclosure,
    gateWithoutAck,
  });
}

/** Freeze the plan and every nested verdict/array it carries. */
function deepFreezePlan(plan: UploadLicenceAckPlan): UploadLicenceAckPlan {
  Object.freeze(plan.classification.reasons);
  Object.freeze(plan.classification);
  Object.freeze(plan.gateWithoutAck.blockedReasons);
  Object.freeze(plan.gateWithoutAck.warnings);
  Object.freeze(plan.gateWithoutAck);
  return Object.freeze(plan);
}

/** Fail-closed plan if classification ever throws (batch77). */
function corruptPlan(mode: ProofCutMode): UploadLicenceAckPlan {
  const reasons = ['licence note could not be read safely — corrupt, never read as clear; rights are not cleared'];
  const blocked = mode === 'agency';
  return deepFreezePlan({
    mode,
    classification: { state: 'restrictive', reasons },
    needsAckPrompt: true,
    blockedUntilAck: blocked,
    warnOnly: !blocked,
    ackPhrase: LICENCE_ACK_PHRASE,
    promptText:
      `Licence: ${reasons[0]}.\n` +
      'Rights are NOT cleared by acknowledging — you accept the licence risk.\n' +
      (blocked
        ? `Agency mode: approval is blocked until you type exactly: ${LICENCE_ACK_PHRASE}`
        : `Personal mode: type exactly "${LICENCE_ACK_PHRASE}" to record your attestation, or cancel to approve with the warning only.`),
    disclosure: blocked
      ? `Licence gate (agency): ${reasons[0]}. Approval is blocked until you type "${LICENCE_ACK_PHRASE}". Rights are NOT cleared by this acknowledgement.`
      : `${PERSONAL_LABEL}. Licence: ${reasons[0]}. Personal mode warns instead of blocking. Rights are NOT cleared either way.`,
    gateWithoutAck: blocked
      ? { ok: false, blockedReasons: [`Licence gate (agency): ${reasons[0]}.`], warnings: [], attestationRecorded: false }
      : { ok: true, blockedReasons: [], warnings: [`${PERSONAL_LABEL}. ${reasons[0]}.`], attestationRecorded: false },
  });
}

export function uploadLicenceAckPlan(
  mode: ProofCutMode,
  licenceNote: string | undefined,
): UploadLicenceAckPlan {
  const snapshot: PlanSnapshot = {
    mode: exactProofCutMode(mode),
    licenceNote: typeof licenceNote === 'string' ? licenceNote : undefined,
    corruptNote:
      licenceNote !== undefined && licenceNote !== null
      && typeof licenceNote !== 'string',
  };
  let plan: UploadLicenceAckPlan;
  try {
    plan = buildPlan(snapshot);
  } catch {
    plan = corruptPlan(snapshot.mode);
  }
  issuedPlans.set(plan, snapshot);
  // Tamper-evident: resolve recomputes from the snapshot anyway,
  // and the deep-frozen plan cannot be quietly re-labelled in
  // the UI (nested classification/gate included, batch 53).
  return plan;
}

/**
 * Resolve what the view may send after the prompt. Agency: only the
 * exact phrase proceeds (cancel/wrong text = stay blocked, no server
 * call). Personal: exact phrase records the attestation; anything
 * else proceeds as warn-only with no attestation claimed. Clear /
 * condition notes never prompt and send no acknowledgement.
 *
 * Batch 40: the supplied plan is never trusted. Only a plan object
 * issued by uploadLicenceAckPlan in this module instance resolves,
 * and it is recomputed from its registered mode+note snapshot — a
 * forged, spread-copied, mutated or serialized plan (e.g.
 * { needsAckPrompt: false }) is withheld, even with the exact
 * phrase typed; rebuild the plan from mode+note instead. The typed
 * acknowledgement must be the exact phrase string; a boolean/object
 * is not an acknowledgement.
 */
export function resolveUploadLicenceAck(
  plan: UploadLicenceAckPlan,
  typed: string | null | undefined,
): { proceed: boolean; licenceAck?: string; attestationRecorded: boolean; message: string } {
  const snapshot = (typeof plan === 'object' && plan !== null)
    ? issuedPlans.get(plan)
    : undefined;
  if (!snapshot) {
    return {
      proceed: false,
      attestationRecorded: false,
      message:
        'Licence acknowledgement plan is not verifiable (not issued for this mode and licence note) — approval is withheld. Rebuild the plan from the current mode and licence note; rights are not cleared.',
    };
  }
  let verified: UploadLicenceAckPlan;
  try {
    verified = buildPlan(snapshot);
  } catch {
    return {
      proceed: false,
      attestationRecorded: false,
      message:
        'Licence acknowledgement could not be verified safely — approval is withheld. Rights are not cleared.',
    };
  }
  if (!verified.needsAckPrompt) {
    return { proceed: true, attestationRecorded: false, message: verified.disclosure };
  }
  if (isTypedLicenceAck(typed)) {
    return {
      proceed: true,
      licenceAck: LICENCE_ACK_PHRASE,
      attestationRecorded: true,
      message:
        'Licence-risk acknowledgement typed and sent for recording in the audit log. Rights are not cleared by this acknowledgement.',
    };
  }
  if (verified.blockedUntilAck) {
    return {
      proceed: false,
      attestationRecorded: false,
      message: verified.disclosure,
    };
  }
  return {
    proceed: true,
    attestationRecorded: false,
    message: `${verified.disclosure} No attestation was typed, so none is recorded.`,
  };
}
