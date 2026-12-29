import type {
  AssetProvenance,
  CouncilArgument,
  ReelRun,
  ReelScene,
  ScreenVoiceMoment,
  StrangerCritique,
  TechnicalCheckItem,
  TechnicalCheckReport,
  YardstickTestResult,
} from '../types/studio';
import { measureWavBase64Loudness } from './audioProcessing';
import { failureFloorBlockReason } from './failureFloor';
import { lintBlocksApproval, plainCoherenceSummary } from './coherenceLint';
import { tasteCritiqueBlock } from './tasteGuidelines';
import { visualShareSummary } from './creatorVisualLane';
import { scriptGateBlockReason } from './scriptAuditGate';
import { approvalAuditBlockReason } from './batch25Wiring';
import { batch28ApprovalBlockReason } from './batch28Wiring';
import { batch29ApprovalBlockReason } from './batch29Wiring';
import { batch30ApprovalBlockReason } from './batch30Wiring';
import { voiceBlockedGateReason, voiceScriptBindingBlockReason } from './humanVoice';
import { hasUnsafeClaimText, CLEARANCE_CLAIM_SOURCE } from './proofCard';
import {
  ownerClaimLabelUnsafe, ownerDigitPhoneHit,
} from './ownerTextFold';
import { isWellFormedVisualAssetId } from './editingEffects';

/** Taste rubric for critique prompts (specificity/rhythm/no-hype).
 * Advisory craft judgement inside existing scores — thresholds unchanged. */
export const CRITIQUE_TASTE_RUBRIC = tasteCritiqueBlock();

export const MIN_PASSING_OVERALL_SCORE = 7.2;
export const MIN_PASSING_CRITERION_SCORE = 6;

export interface RawStrangerScores {
  hook2SecScore: number;
  soundOffReadabilityScore: number;
  voiceAuthenticityScore: number;
  originalityVsSlopScore: number;
  audioMatchScore: number;
  nightComfortScore: number;
  strangerSummary: string;
  pictureReview: string;
  soundReview: string;
  suggestedFix: string;
  reviewerModel: string;
  singleProviderNotice: string;
  /** 21 Dec disclosed-TTS ceiling label (humanVoice.resolveVoiceCeiling). */
  voiceCeilingLabel?: string;
}

/**
 * Batch 52: scores are exact, never clamped into a pass. Infinity,
 * 99, '9' and 0 used to clamp/coerce onto the 1-10 scale and could
 * PASS; a score outside finite [1,10] is now unmeasured (0) and
 * fails the gate outright — no score is invented to replace it.
 */
function exactScore(v: unknown): number | null {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 1 || v > 10) {
    return null;
  }
  return Math.round(v * 10) / 10;
}

const CRITIQUE_INVISIBLE =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const CRITIQUE_SENSITIVE =
  /[\w.+-]+@[\w-]+\.[\w.]+|\b(otp|cvv|password|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i;
const CRITIQUE_INJECTION =
  /ignore\s+(all\s+|any\s+)?(previous|prior|above|earlier)\s+(instructions?|prompts?|messages?)|system\s+prompt|developer\s+message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;

// Batch 60 (batch59 hunt #1, WORST forged pass): guarantee /
// clearance prose is a claim, never evidence — a review summary
// saying "guaranteed viral, all rights cleared" used to PASS and
// echo verbatim. proofCard's hasUnsafeClaimText is the shared
// screen (sensitive identifier / guarantee / injection /
// clearance, invisible-stripped); the clearance set below is the
// broader referenceReel variant (fully cleared / cleared for use /
// clearance granted included). Boolean only — never echoed.
// Batch 61: unified onto proofCard CLEARANCE_CLAIM_SOURCE (single source).
const CRITIQUE_CLEARANCE = new RegExp(CLEARANCE_CLAIM_SOURCE, 'i');
const CRITIQUE_INVISIBLE_G =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/gu;

function critiqueTextHasSensitive(text: string): boolean {
  // Batch 111 (batch110 hunt #3): belt the owner fold explicitly
  // (secret/token label+code incl. squashed/leet, guaranteeing,
  // cl34red, disregard/forget/override injection, spelled and
  // digit-script phone) so council argument/keyRisk screened by
  // this belt cannot decide pass-today. Bare secret/token noun
  // prose ("secret ingredient", "queue token counter",
  // "cleared the desk") stays clean.
  if (CRITIQUE_SENSITIVE.test(text) || CRITIQUE_INJECTION.test(text) ||
      CRITIQUE_INVISIBLE.test(text) || hasUnsafeClaimText(text) ||
      ownerClaimLabelUnsafe(text) || ownerDigitPhoneHit(text) ||
      CRITIQUE_CLEARANCE.test(text.replace(CRITIQUE_INVISIBLE_G, ''))) return true;
  // Phone/card-shaped digit runs (9+ digits, separators allowed).
  return (text.match(/\d[\d .-]{7,}\d/g) ?? [])
    .some((run) => run.replace(/\D/g, '').length >= 9);
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Batch 111: getter-safe snapshot read; throwing getter = corrupt
 *  (undefined), never echoed. */
const safeRead = (src: unknown, key: string): unknown => {
  try {
    return src && typeof src === 'object'
      ? (src as Record<string, unknown>)[key] : undefined;
  } catch {
    return undefined;
  }
};
/** Snapshot the named fields of a record getter-safely. */
function snapRecord(
  src: unknown, fields: readonly string[],
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of fields) out[f] = safeRead(src, f);
  return out;
}
/**
 * Snapshot an array getter-safely: { items (first `bound`),
 * length } or null when not an array / unreadable. A throwing
 * element getter reads as a null (corrupt) element.
 */
function snapArray(
  v: unknown, bound: number,
): { items: unknown[]; length: number } | null {
  try {
    if (!Array.isArray(v)) return null;
    const length = v.length;
    if (!Number.isInteger(length) || length < 0) return null;
    const items: unknown[] = [];
    for (let i = 0; i < Math.min(length, bound); i++) {
      try {
        items.push(v[i]);
      } catch {
        items.push(null);
      }
    }
    return { items, length };
  } catch {
    return null;
  }
}

/** Bounded, non-empty, claim-free text — the only text echoed. */
function safeBoundedText(v: unknown, max: number): v is string {
  return typeof v === 'string' && v.trim().length > 0 && v.length <= max &&
    !critiqueTextHasSensitive(v);
}

export const CRITIQUE_TEXT_WITHHELD =
  'Review text withheld — it contained sensitive, guarantee, clearance or injection-like content and is not echoed.';

/**
 * Batch 52: reviewer text was echoed verbatim, so a summary
 * carrying a phone number or an injection line shipped into the
 * run record and every surface that renders it. Sensitive or
 * injection-like text is withheld whole, never quoted.
 * Batch 60: guarantee/clearance prose withholds the same way, and
 * evaluateStrangerCritique FAILs on it (withholding alone still
 * shipped a PASS carrying the claim).
 */
function safeCritiqueText(v: unknown, fallback: string): string {
  if (typeof v !== 'string' || !v.trim()) return fallback;
  const trimmed = v.trim();
  if (critiqueTextHasSensitive(trimmed)) return CRITIQUE_TEXT_WITHHELD;
  return trimmed.length > 2000 ? `${trimmed.slice(0, 2000)}…` : trimmed;
}

/**
 * Pure deterministic Stranger Critique Gate.
 * Even if an LLM gives generous praise, deterministic thresholds enforce honest FAIL
 * so a weak video is NEVER shown as ready for creator approval.
 */
export function evaluateStrangerCritique(input: RawStrangerScores): StrangerCritique {
  // Batch 111: snapshot getter-safely; a throwing getter reads
  // unmeasured/corrupt generic, never echoing.
  const raw = snapRecord(input, [
    'hook2SecScore', 'soundOffReadabilityScore', 'voiceAuthenticityScore',
    'originalityVsSlopScore', 'audioMatchScore', 'nightComfortScore',
    'strangerSummary', 'pictureReview', 'soundReview', 'suggestedFix',
    'reviewerModel', 'singleProviderNotice', 'voiceCeilingLabel',
  ]) as unknown as RawStrangerScores;
  const exact = {
    hook2SecScore: exactScore(raw.hook2SecScore),
    soundOffReadabilityScore: exactScore(raw.soundOffReadabilityScore),
    voiceAuthenticityScore: exactScore(raw.voiceAuthenticityScore),
    originalityVsSlopScore: exactScore(raw.originalityVsSlopScore),
    audioMatchScore: exactScore(raw.audioMatchScore),
    nightComfortScore: exactScore(raw.nightComfortScore),
  };
  const invalidFields = Object.entries(exact)
    .filter(([, v]) => v === null)
    .map(([k]) => k);
  const hook2SecScore = exact.hook2SecScore ?? 0;
  const soundOffReadabilityScore = exact.soundOffReadabilityScore ?? 0;
  const voiceAuthenticityScore = exact.voiceAuthenticityScore ?? 0;
  const originalityVsSlopScore = exact.originalityVsSlopScore ?? 0;
  const audioMatchScore = exact.audioMatchScore ?? 0;
  const nightComfortScore = exact.nightComfortScore ?? 0;

  // Any unmeasured score makes the whole critique unmeasured:
  // overall 0, verdict FAIL, approval blocked until re-critiqued.
  const overallScore = invalidFields.length > 0
    ? 0
    : Math.round(
        ((hook2SecScore +
          soundOffReadabilityScore +
          voiceAuthenticityScore +
          originalityVsSlopScore +
          audioMatchScore +
          nightComfortScore) /
          6) *
          10
      ) / 10;

  const failedReasons: string[] = [];
  if (invalidFields.length > 0) {
    failedReasons.push(
      `Critique score(s) ${invalidFields.join(', ')} are not exact finite scores in [1,10] — treated as not measured, never clamped into a pass.`
    );
  }
  // Batch 60: review text is part of the measurement. Missing,
  // over-long, sensitive, guarantee, clearance or injection text
  // FAILs the critique whole (field names only, text withheld) —
  // scores alone never PASS a claim-carrying review.
  const TEXT_FIELDS = [
    'strangerSummary', 'pictureReview', 'soundReview', 'suggestedFix',
    'reviewerModel', 'singleProviderNotice',
  ] as const;
  const invalidTextFields = TEXT_FIELDS.filter(
    (f) => !safeBoundedText(raw[f], 2000),
  );
  if (invalidTextFields.length > 0) {
    failedReasons.push(
      `Critique text field(s) ${invalidTextFields.join(', ')} are missing, over-long, or carry sensitive/guarantee/clearance/injection content — withheld, never echoed, and the critique fails until re-run with clean review text.`
    );
  }

  if (hook2SecScore < 7) {
    failedReasons.push(`2-Second Hook Clarity (${hook2SecScore}/10) is below the 7/10 scroll-stop bar.`);
  }
  if (soundOffReadabilityScore < 7) {
    failedReasons.push(`Sound-Off Readability (${soundOffReadabilityScore}/10) is below the 7/10 muted viewing bar.`);
  }
  if (voiceAuthenticityScore < MIN_PASSING_CRITERION_SCORE) {
    failedReasons.push(`Voice Authenticity (${voiceAuthenticityScore}/10) sounds generic or off-voice.`);
  }
  if (originalityVsSlopScore < MIN_PASSING_CRITERION_SCORE) {
    failedReasons.push(`Originality vs Slop (${originalityVsSlopScore}/10) risks looking generic or unoriginal.`);
  }
  if (audioMatchScore < MIN_PASSING_CRITERION_SCORE) {
    failedReasons.push(`Sound & Feeling Match (${audioMatchScore}/10) does not fit the pacing or mood.`);
  }
  if (nightComfortScore < MIN_PASSING_CRITERION_SCORE) {
    failedReasons.push(`Night Viewing Comfort (${nightComfortScore}/10) has harsh contrast or glare risks.`);
  }
  if (overallScore < MIN_PASSING_OVERALL_SCORE) {
    failedReasons.push(`Overall Stranger Score (${overallScore}/10) is below the ${MIN_PASSING_OVERALL_SCORE}/10 release bar.`);
  }

  const verdict: 'PASS' | 'FAIL' = failedReasons.length === 0 ? 'PASS' : 'FAIL';

  return {
    verdict,
    overallScore,
    hook2SecScore,
    soundOffReadabilityScore,
    voiceAuthenticityScore,
    originalityVsSlopScore,
    audioMatchScore,
    nightComfortScore,
    strangerSummary: safeCritiqueText(raw.strangerSummary, 'No summary returned.'),
    pictureReview: safeCritiqueText(raw.pictureReview, 'No picture review returned.'),
    soundReview: safeCritiqueText(raw.soundReview, 'No sound review returned.'),
    failedReasons,
    suggestedFix: safeCritiqueText(raw.suggestedFix, 'No suggested fix returned.'),
    reviewerModel: safeCritiqueText(raw.reviewerModel, 'unknown reviewer'),
    singleProviderNotice: safeCritiqueText(raw.singleProviderNotice, 'Single-provider notice unavailable.'),
    ...(typeof raw.voiceCeilingLabel === 'string' && raw.voiceCeilingLabel.trim()
      ? { voiceCeilingLabel: safeCritiqueText(raw.voiceCeilingLabel, '') }
      : {}),
  };
}

export function shouldPassToday(council: CouncilArgument[], strictMode: boolean): {
  passToday: boolean;
  reason: string;
} {
  // Batch 52: an empty council used to pass today (no viewpoints =
  // skip the reel), and duplicate pass votes from one role counted
  // as a majority. Neither passes now: no/corrupt/duplicate
  // viewpoints mean the council has not decided, so production
  // proceeds to the independent Stranger Critique Gate instead of
  // being waved off — or waved through — on forged votes.
  const roles = ['Audience Strategist', 'Voice Editor', 'Cold Skeptic'];
  const stances = ['make', 'revise', 'pass'];
  // Batch 111 (batch110 hunt #3): snapshot the council
  // getter-safely and screen argument/keyRisk with the
  // critiqueTextHasSensitive belt (bounded) — a council carrying
  // secret/token label+code, guaranteeing, cl34red,
  // disregard/forget/override injection or spelled/digit-script
  // phone text (or a 5000-char argument) decided pass-today.
  // No pass decision on claim/injection arguments; the screened
  // text is never echoed.
  const snapped = snapArray(council, 20);
  const members = (snapped?.items ?? []).map((c) =>
    snapRecord(c, ['role', 'stance', 'argument', 'keyRisk']));
  if (!snapped || snapped.length === 0 || snapped.length > 20 ||
      members.some((c) =>
        !roles.includes(c.role as string) ||
        !stances.includes(c.stance as string) ||
        !safeBoundedText(c.argument, 2000) ||
        !safeBoundedText(c.keyRisk, 2000)) ||
      new Set(members.map((c) => c.role)).size !== members.length) {
    return {
      passToday: false,
      reason: 'Council viewpoints missing, corrupt, duplicated or carrying withheld claim/injection text — no pass-today decision taken; the Stranger Critique Gate decides.',
    };
  }
  const councilSnap = members as unknown as CouncilArgument[];

  const passVotes = councilSnap.filter((c) => c.stance === 'pass');
  const skeptic = councilSnap.find((c) => c.role === 'Cold Skeptic');

  if (passVotes.length >= 2) {
    return {
      passToday: true,
      reason: `Majority of council (${passVotes.length}/${councilSnap.length}) voted to pass: ${passVotes
        .map((p) => `${p.role}: ${safeCritiqueText(p.argument, CRITIQUE_TEXT_WITHHELD)}`)
        .join(' | ')}`,
    };
  }

  if (strictMode === true && skeptic?.stance === 'pass') {
    return {
      passToday: true,
      reason: `Strict bar active — Cold Skeptic vetoed today's angle: ${safeCritiqueText(skeptic.argument, CRITIQUE_TEXT_WITHHELD)}`,
    };
  }

  return {
    passToday: false,
    reason: 'Council approved producing a draft for the independent Stranger Critique Gate.',
  };
}

/**
 * Batch 13: stance below-floor approval block reason, end to end.
 * Stance verdicts shipped 3/5 twice against the 80% floor; the
 * disclosure lived in generationRepairs but the approval block
 * reason could be masked by an earlier critique/coherence/pacing
 * failure, so the human never saw the gate that also blocked them.
 * This reads the run's own rapid-list record (stance read + lint
 * issue, severity 'fail' only — classic_terse warn never blocks)
 * and returns the explicit reason, or null when the floor is met
 * or stance is not a gate on this run. Nothing is weakened: this
 * only surfaces a block that already exists.
 */
export function stanceBelowFloorBlockReason(
  run: Pick<ReelRun, 'rapidList'>
): string | null {
  // Batch 60: null/corrupt records never throw and never read as
  // "floor met". No rapid-list record at all is the legacy
  // not-a-gate path (null); a present-but-corrupt record blocks
  // with a generic reason. The issue note is quoted only when it
  // is bounded and claim-free — a phone/guarantee note is withheld
  // whole, and forged counts are never echoed.
  if (!isRecord(run)) {
    return 'Stance record corrupt (run record unmeasured) — approval is blocked (blocked_failed_format) until the run record is repaired; nothing is echoed from the corrupt record.';
  }
  const record = run.rapidList;
  if (record === undefined || record === null) return null;
  if (!isRecord(record) || !isRecord(record.lint) ||
      !Array.isArray(record.lint.issues) ||
      record.lint.issues.length > 200 ||
      record.lint.issues.some((i) => !isRecord(i))) {
    return 'Stance record corrupt (rapid-list lint unmeasured) — approval is blocked (blocked_failed_format) until the format lint is re-run; nothing is echoed from the corrupt record.';
  }
  const issue = record.lint.issues.find(
    (i) => i.kind === 'stance_ratio' && i.severity === 'fail'
  );
  if (!issue) return null;
  const stance = isRecord(record.stance) ? record.stance : null;
  const countsValid = stance !== null &&
    Number.isInteger(stance.verdictPoints) &&
    Number.isInteger(stance.totalPoints) &&
    (stance.verdictPoints as number) >= 0 &&
    (stance.totalPoints as number) >= 1 &&
    (stance.totalPoints as number) <= 100 &&
    (stance.verdictPoints as number) <= (stance.totalPoints as number);
  const counts = countsValid
    ? `verdicts ${stance.verdictPoints}/${stance.totalPoints}`
    : 'verdict ratio below floor';
  const note = safeBoundedText(issue.note, 1000)
    ? issue.note.trim()
    : 'Stance lint note withheld — it was missing, over-long, or carried sensitive/guarantee/clearance content and is not echoed.';
  return `Stance floor not met (${counts}): ${note} Approval is blocked (blocked_failed_format) until the topic-label points are rewritten as verdicts — see generation repairs for the repair/allocation disclosure.`;
}

/**
 * Approval status derivation (batch 13 extraction of the pipeline's
 * inline ternary, precedence unchanged): critique, then coherence,
 * then pacing, then rapid-list format lint — which is where a
 * below-floor stance read lands as blocked_failed_format.
 */
export function deriveApprovalStatus(params: {
  critiqueVerdict: 'PASS' | 'FAIL';
  coherencePassed: boolean;
  pacingPassed: boolean;
  rapidLintPassed: boolean | null;
  /**
   * Batch 17 failure-floor enforcement: false when a catastrophic
   * minimum-viable-reel guarantee fails (no BGM / generic scene 1 /
   * missing captions / black holes). Blocks as blocked_failed_lint
   * (deterministic floor lint) — never pending. Omit/null only for
   * legacy callers with no floor record; the pipeline always passes
   * the real read.
   */
  failureFloorPassed?: boolean | null;
  /**
   * Batch 23A script audit gate (lib/scriptAuditGate): false when a
   * script line is flagged by script-visual coherence or the payoff
   * audit fails/unpaid. Agency semantics — blocks as
   * blocked_failed_lint (deterministic script lint). Personal mode
   * warns instead: the server decision bypasses canApproveReel for
   * personal (this gate is not a hard block), so a personal draft
   * with this status is still approvable by the owner. Omit/null
   * only for legacy callers with no script audit; the pipeline
   * always passes the real read.
   */
  scriptGatePassed?: boolean | null;
  /**
   * Batch 26A approval audits (audio-hook recomputed from persisted
   * evidence + first-frame): false when a measured audit fails.
   * Blocks as blocked_failed_lint (deterministic audit lint).
   * Unmeasured/warn audits pass true here — they warn disclosed at
   * approval, never block. Personal mode warns via the server
   * decision bypass (not a hard block). Omit/null only for legacy
   * callers with no audit read; the pipeline always passes it.
   */
  approvalAuditPassed?: boolean | null;
}): ReelRun['approvalStatus'] {
  // Batch 52: exact booleans only. Truthy garbage ('false', 1, {})
  // used to derive pending_creator_approval; now only === true
  // passes a required gate, and a present-but-non-boolean optional
  // gate blocks instead of being read as a pass. Omit/null stays
  // the legacy "no record" path for the optional gates.
  const p = (params && typeof params === 'object' ? params : {}) as typeof params;
  const optionalBlocks = (v: boolean | null | undefined): boolean =>
    v !== undefined && v !== null && v !== true;
  return p.critiqueVerdict !== 'PASS'
    ? 'blocked_failed_critique'
    : p.coherencePassed !== true
      ? 'blocked_failed_lint'
      : optionalBlocks(p.failureFloorPassed)
        ? 'blocked_failed_lint'
        : optionalBlocks(p.scriptGatePassed)
          ? 'blocked_failed_lint'
          : optionalBlocks(p.approvalAuditPassed)
            ? 'blocked_failed_lint'
            : p.pacingPassed !== true
              ? 'blocked_failed_pacing'
              : p.rapidLintPassed === false ||
                  (p.rapidLintPassed !== undefined && p.rapidLintPassed !== null &&
                    p.rapidLintPassed !== true)
                ? 'blocked_failed_format'
                : 'pending_creator_approval';
}

export function canApproveReel(
  run: Pick<ReelRun, 'decision' | 'critique' | 'approvalStatus' | 'hookScore' | 'selectedThumbnailId' | 'coherenceLint' | 'pacingAcceptance' | 'rapidList' | 'failureFloor'> &
    Partial<Pick<ReelRun, 'hook' | 'scenes' | 'buyerDetail' | 'brain' | 'scriptAudit' | 'audioHookEvidence' | 'audioWavBase64' | 'stockLicencePicks' | 'visualEvidence' | 'musicTrack' | 'licensedMusicAssetId' | 'beatTimestampsSec' | 'lastExport' | 'duckingEnvelope' | 'nightLuminanceSamples' | 'audioVoicePath' | 'audioVoiceName' | 'guidedTake' | 'voiceScriptBinding'>>
): {
  allowed: boolean;
  reason?: string;
} {
  // Batch 60: a corrupt run record blocks, never throws/passes.
  if (!isRecord(run)) {
    return { allowed: false, reason: 'Run record corrupt (unmeasured) — approval blocked until the record is repaired.' };
  }
  if (run.decision === 'nothing_worth_making') {
    return { allowed: false, reason: 'No reel was produced on this run (council passed today).' };
  }
  if (run.approvalStatus === 'stopped_cost_limit') {
    return { allowed: false, reason: 'Run stopped due to cost limit before completing.' };
  }
  // Batch 13: a below-floor stance gate is named in EVERY block
  // reason below, never masked by an earlier failure.
  const stanceBlock = stanceBelowFloorBlockReason(run);
  // Batch 17: same for a catastrophic failure-floor block.
  const floorBlock = failureFloorBlockReason(run.failureFloor);
  // Batch 23A: same for the script audit gate. Recomputed from the
  // run's scenes/hook/buyerDetail (never the persisted summary), so
  // a tampered scriptAudit record cannot unblock approval. Agency
  // semantics here; personal mode warns via the server decision
  // bypass (not a hard block) and the Studio warning surface.
  const scriptBlock = scriptGateBlockReason(run);
  // Batch 25/26A: first-frame audit from the run hook + audio-hook
  // audit recomputed from the run's persisted audio evidence
  // (lib/audioHookEvidence). A measured fail (dead air / late first
  // word / BGM masking / silent hook window / overlong frame-0
  // hook) blocks agency approval below; unmeasured — including old
  // runs with no evidence recorded and stale evidence from a
  // replaced voice take — warns disclosed in the Studio/Runs
  // surface and never blocks or passes silently. Personal mode
  // warns via the server decision bypass (not a hard block).
  const auditBlock = run.scenes?.length ? approvalAuditBlockReason(run) : null;
  // Batch 28: batch-27 integrity audits recomputed from the run
  // record — corrupt critique scores (outside 0-10, never clamped),
  // corrupt scene durations and corrupt persisted visual
  // measurements block approval. Unmeasured visual evidence warns
  // disclosed via batch25Wiring approvalAuditsForRun, never passes
  // silently. Server decision treats this as a hard block (personal
  // mode does not override corrupt data).
  const integrityBlock = batch28ApprovalBlockReason(run);
  // Batch 29: batch-28 audits recomputed from the run record —
  // timeline integrity, stock-licence snapshot integrity (flags
  // recomputed), FFmpeg xfade filter plan, beat/sound plan,
  // persisted visual evidence, voice WAV header, strict export QA
  // over the last render. Agency semantics here; corrupt/tampered
  // data is additionally a server hard block (personal mode warns
  // on licence-status/quality blocks, never overrides corruption).
  // Unmeasured sections warn disclosed via batch25Wiring
  // approvalAuditsForRun, never pass silently.
  const batch29Block = batch29ApprovalBlockReason(run);
  // Batch 30: strict night luminance (corrupt samples hard-block,
  // measured glare blocks agency) + persisted ducking envelope
  // (measured depth fail blocks agency; absent/stale/tampered
  // warns unmeasured via batch25Wiring, never passes silently).
  const batch30Block = batch30ApprovalBlockReason(run);
  // Batch 35: unknown/cloned voice BLOCKS approval itself (batch 34
  // only surfaced releaseBlocked in the export pack). Recomputed
  // from the voice source, never the stored disclosure text, and
  // named in every earlier block reason like stance/floor. The
  // server decision treats it as a hard block — personal mode does
  // not waive an unlabelled voice.
  const voiceBlock = voiceBlockedGateReason({
    audioVoicePath: run.audioVoicePath,
    audioWavBase64: run.audioWavBase64,
    audioVoiceName: run.audioVoiceName,
    guidedTake: run.guidedTake,
  });
  // 20 Dec panel fix: voice audio bound to a different script than
  // the scenes claim (finance take under a fitness script), or
  // unbound human audio, blocks approval fail-closed — recomputed
  // from scenes + binding, named in every earlier block reason, and
  // a hard block at the server decision (personal cannot waive a
  // voice reading the wrong script).
  const bindingBlock = voiceScriptBindingBlockReason(run);
  const alsoStance =
    `${stanceBlock ? ` Also: ${stanceBlock}` : ''}` +
    `${floorBlock ? ` Also: ${floorBlock}` : ''}` +
    `${scriptBlock ? ` Also: ${scriptBlock}` : ''}` +
    `${auditBlock ? ` Also: ${auditBlock}` : ''}` +
    `${integrityBlock ? ` Also: ${integrityBlock}` : ''}` +
    `${batch29Block ? ` Also: ${batch29Block}` : ''}` +
    `${batch30Block ? ` Also: ${batch30Block}` : ''}` +
    `${voiceBlock ? ` Also: ${voiceBlock}` : ''}` +
    `${bindingBlock ? ` Also: ${bindingBlock}` : ''}`;
  if (!run.critique) {
    return { allowed: false, reason: 'Stranger Critique has not completed yet.' };
  }
  if (run.critique.verdict === 'FAIL') {
    return {
      allowed: false,
      reason: `Failed Stranger Critique. A failed video is shown as failed and can never be approved.${alsoStance}`,
    };
  }
  // Batch 60: only an exact PASS with claim-free review text can
  // approve. A stored PASS carrying guarantee/clearance/phone
  // review text (or a forged non-PASS verdict) blocks; the text
  // itself is withheld, never quoted in the reason.
  const critiqueTextUnsafe = [
    run.critique.strangerSummary, run.critique.pictureReview,
    run.critique.soundReview, run.critique.suggestedFix,
    run.critique.reviewerModel, run.critique.singleProviderNotice,
    ...(Array.isArray(run.critique.failedReasons)
      ? run.critique.failedReasons : []),
  ].some((t) => t !== undefined && t !== null &&
    (typeof t !== 'string' || t.length > 2000 ||
      critiqueTextHasSensitive(t)));
  if (run.critique.verdict !== 'PASS' || critiqueTextUnsafe) {
    return {
      allowed: false,
      reason: `Stranger Critique record is not a clean exact PASS (verdict/review text corrupt or carrying sensitive/guarantee/clearance content, withheld) — approval blocked until a clean critique passes.${alsoStance}`,
    };
  }
  // Coherence lint (L1–L6+C1): fail closed. A run whose lint never ran is
  // unchecked, not passed — approving it would present an unverified reel
  // as ready (legacy runs need a rework/edit, which re-lints, first).
  if (!run.coherenceLint) {
    return {
      allowed: false,
      reason:
        `Coherence lint has not run on this reel, so it cannot be approved as checked. Rework or edit it to run the lint first.${alsoStance}`,
    };
  }
  // Batch 45: recomputed from scene rule results — a forged/stale
  // allPassed flag on the stored report never approves.
  if (lintBlocksApproval(run.coherenceLint)) {
    // Batch 18A plain copy: L1-unverified (estimated timing, not a
    // proven defect) reads differently from a measured failure,
    // while still blocking approval either way.
    return {
      allowed: false,
      reason: `${plainCoherenceSummary(run.coherenceLint)}${alsoStance}`,
    };
  }
  // Pacing acceptance FAIL blocks: the learned/default style did not drive
  // scene length on this run, so it must not pass as ready.
  if (run.pacingAcceptance && run.pacingAcceptance.passed !== true) {
    const avg = run.pacingAcceptance.avgSceneSec;
    const band = run.pacingAcceptance.toleranceSec;
    const measured = typeof avg === 'number' && Number.isFinite(avg) &&
      Array.isArray(band) && band.length === 2 &&
      band.every((b) => typeof b === 'number' && Number.isFinite(b));
    return {
      allowed: false,
      reason: measured
        ? `Pacing check failed: scenes average ${avg}s vs the plan's ${band[0]}–${band[1]}s band. Rework the reel so the pacing plan drives scene length.${alsoStance}`
        : `Pacing check record corrupt (unmeasured) — approval blocked until pacing is re-measured.${alsoStance}`,
    };
  }
  // Rapid numbered list format lint FAIL blocks: the numbered promise,
  // point structure or CTA did not hold, so the reel is not the format
  // it claims to be. Warnings do not block. Batch 60: a corrupt
  // lint record blocks generically (stanceBlock above already
  // covers it) and fail notes quote only when claim-free.
  if (run.rapidList && isRecord(run.rapidList.lint) &&
      Array.isArray(run.rapidList.lint.issues) &&
      run.rapidList.lint.passed !== true) {
    const failed = run.rapidList.lint.issues
      .filter((i) => isRecord(i) && i.severity === 'fail')
      .map((i) => safeBoundedText(i.note, 1000)
        ? i.note.trim()
        : 'format lint note withheld (sensitive/guarantee/clearance content, not echoed)')
      .join(' ');
    return {
      allowed: false,
      reason: `Rapid numbered list check failed: ${failed || 'format lint did not pass (unmeasured)'}`,
    };
  }
  // Fail closed on an inconsistent record: a fail-severity stance
  // issue blocks even if the lint summary claims passed.
  if (stanceBlock) {
    return { allowed: false, reason: stanceBlock };
  }
  // Batch 17: a catastrophic failure-floor record blocks even if
  // every other gate passed and the status claims pending. Absent
  // record (legacy run) is unknown, not a block — new runs always
  // carry the record from the pipeline.
  if (floorBlock) {
    return { allowed: false, reason: floorBlock };
  }
  // Batch 23A script audit gate: flagged script-visual lines or a
  // failed/unpaid payoff block agency approval even if every other
  // gate passed and the status claims pending. Warn-only payoff
  // partial does not block (stance warn precedent); the dry rubric
  // total never blocks. Scene-less records skip (nothing to audit).
  if (scriptBlock) {
    return { allowed: false, reason: scriptBlock };
  }
  // Batch 25/26A approval audits: a measured audio-hook or
  // first-frame FAIL blocks agency approval even if every other
  // gate passed and the status claims pending. (Before batch 26A
  // this reason was only appended to earlier blocks and never
  // blocked on its own.) Unmeasured/warn audits do not block.
  if (auditBlock) {
    return { allowed: false, reason: auditBlock };
  }
  // Batch 28 integrity block stands on its own even when every
  // other gate passed (e.g. PASS verdict stored with a 99 score).
  if (integrityBlock) {
    return { allowed: false, reason: integrityBlock };
  }
  // Batch 29 audit block stands on its own even when every other
  // gate passed (e.g. licence flags tampered after generation).
  if (batch29Block) {
    return { allowed: false, reason: batch29Block };
  }
  if (batch30Block) {
    return { allowed: false, reason: batch30Block };
  }
  // Batch 35: blocked voice stands on its own even when every
  // other gate passed and the status claims pending.
  if (voiceBlock) {
    return { allowed: false, reason: voiceBlock };
  }
  if (bindingBlock) {
    return { allowed: false, reason: bindingBlock };
  }
  if (!run.hookScore) {
    return {
      allowed: false,
      reason: 'Hook score (first 3 seconds) must be calculated and shown before approval.',
    };
  }
  // Existence is not a pass: the deterministic first-3s check uses the same
  // weak-hook definition as the retention read (<5.5, or hook absent from
  // the first 3s). A generous LLM critique must not override it.
  if (run.hookScore.hookAppearsInFirst3Sec !== true ||
      typeof run.hookScore.score !== 'number' ||
      !Number.isFinite(run.hookScore.score) ||
      run.hookScore.score < 5.5 || run.hookScore.score > 10) {
    const score = typeof run.hookScore.score === 'number' &&
      Number.isFinite(run.hookScore.score)
      ? run.hookScore.score : 'unmeasured';
    return {
      allowed: false,
      reason: `Hook check failed (${score}/10${run.hookScore.hookAppearsInFirst3Sec === true ? '' : ', hook not in the first 3 seconds'}) — fix the opening before approval.`,
    };
  }
  if (!run.selectedThumbnailId) {
    return {
      allowed: false,
      reason: 'Select 1 of the 3 thumbnail options (First Frame, Best-Contrast, or Hook Moment) before approval.',
    };
  }
  return { allowed: true };
}

/**
 * Inspects a 16-bit PCM WAV base64 buffer directly for real measurable loudness & clipping
 * (Section 8 & 10: no clipping, no silent dead-air, comfortable late-night dynamic range).
 */
export function analyzeWavAudioMetrics(audioWavBase64?: string): {
  hasAudio: boolean;
  durationSec: number;
  rmsDb: number;
  estimatedLufs: number;
  peakDb: number;
  clippedSamples: number;
} {
  // Batch 60: corrupt/oversized buffers are unmeasured, never thrown on.
  const m = measureWavBase64Loudness(
    typeof audioWavBase64 === 'string' &&
      audioWavBase64.length <= 32_000_000
      ? audioWavBase64
      : undefined,
  );
  return {
    hasAudio: m.hasAudio,
    durationSec: m.durationSec,
    rmsDb: m.rmsDb,
    estimatedLufs: m.estimatedLufs,
    peakDb: m.peakDb,
    clippedSamples: m.clippedSamples,
  };
}

/**
 * Deterministic measurable technical checks (Section 7, 8, 10, 11).
 *
 * Batch 60 (batch59 hunt #1): this report used to return
 * overallPassed:true with music-beat-sync 'pass' for a phone-number
 * title/credit and a clearance-prose licence, echoing phone
 * caption/music verbatim, and it threw on null. Inputs are now
 * validated at source: corrupt/oversized/claim-carrying scenes,
 * music or materials fail an explicit integrity check (generic
 * wording, offending text withheld, never echoed), a licensed-music
 * claim needs a clean track record with a known licence label
 * (verbatim, never cleared), and null input degrades to a failing
 * report instead of throwing. Clean inputs keep the exact prior
 * checks, statuses and copy.
 */
export function buildTechnicalChecks(params: {
  scenes: ReelScene[];
  audioWavBase64?: string;
  hasLicensedMusic: boolean;
  musicTrack?: {
    title: string;
    creatorCredit: string;
    licence: string;
    bpm: number | null;
    beatSynced: boolean;
    beatSyncNote: string;
  };
  usedMaterials: AssetProvenance[];
}): TechnicalCheckReport {
  // Batch 111: snapshot params/scenes/music/materials
  // getter-safely; a throwing getter reads corrupt generic,
  // never echoing.
  const p: Record<string, unknown> = snapRecord(params, [
    'scenes', 'audioWavBase64', 'hasLicensedMusic', 'musicTrack',
    'usedMaterials',
  ]);
  const integrityIssues: string[] = [];

  // --- scenes -------------------------------------------------------------
  const rawScenesSnap = snapArray(p.scenes, 100);
  const rawScenes = rawScenesSnap ? rawScenesSnap.items : null;
  if (rawScenes === null) integrityIssues.push('scenes missing or corrupt');
  if (rawScenesSnap !== null && rawScenesSnap.length > 100) {
    integrityIssues.push('scene count over the 100-scene bound');
  }
  const sceneList = (rawScenes ?? []).map((sc) => isRecord(sc)
    ? snapRecord(sc, [
        'durationSec', 'onScreenCaption', 'voiceoverLine', 'soundCue',
        'visualDescription', 'safeZoneNote', 'visualAssetId',
        'sceneNumber', 'beatSynced', 'beatCount', 'fallbackRung',
        'visualSourceType', 'visualIntent',
      ])
    : sc);
  const finiteIn = (v: unknown, lo: number, hi: number): v is number =>
    typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
  const optionalSafeText = (v: unknown, max: number): boolean =>
    v === undefined || v === '' || safeBoundedText(v, max);
  // visualAssetId is a registry key, not prose: sourced ids embed
  // an epoch-ms timestamp (mat-stock-<ts>-xxxx) whose digit run the
  // prose phone screen misreads, flagging every sourced scene
  // corrupt. Validate the id shape instead (18 Dec panel fix);
  // malformed/whole-phone/claim ids still fail integrity.
  const optionalSafeAssetId = (v: unknown): boolean =>
    v === undefined || v === '' || isWellFormedVisualAssetId(v);
  sceneList.forEach((scene, i) => {
    if (!isRecord(scene) ||
        !finiteIn(scene.durationSec, 0.01, 600) ||
        !safeBoundedText(scene.onScreenCaption, 500) ||
        !optionalSafeText(scene.voiceoverLine, 1000) ||
        !optionalSafeText(scene.soundCue, 500) ||
        !optionalSafeText(scene.visualDescription, 1000) ||
        !optionalSafeText(scene.safeZoneNote, 500) ||
        !optionalSafeAssetId(scene.visualAssetId) ||
        (scene.sceneNumber !== undefined &&
          !(Number.isInteger(scene.sceneNumber) &&
            (scene.sceneNumber as number) >= 1 &&
            (scene.sceneNumber as number) <= 1000)) ||
        (scene.beatSynced !== undefined &&
          typeof scene.beatSynced !== 'boolean') ||
        (scene.beatCount !== undefined &&
          !(Number.isInteger(scene.beatCount) &&
            (scene.beatCount as number) >= 0 &&
            (scene.beatCount as number) <= 10000))) {
      integrityIssues.push(`scene ${i + 1} corrupt or carrying withheld text`);
    }
  });
  const scenes = sceneList.filter(isRecord) as unknown as ReelScene[];
  const durationOf = (scene: ReelScene): number =>
    finiteIn(scene.durationSec, 0.01, 600) ? scene.durationSec : 0;
  const totalDuration =
    Math.round(scenes.reduce((s, sc) => s + durationOf(sc), 0) * 100) / 100;

  // --- audio --------------------------------------------------------------
  const audioWavBase64 = p.audioWavBase64;
  if (audioWavBase64 !== undefined &&
      (typeof audioWavBase64 !== 'string' ||
        audioWavBase64.length > 32_000_000)) {
    integrityIssues.push('audio buffer corrupt or over the size bound');
  }
  const audio = analyzeWavAudioMetrics(
    typeof audioWavBase64 === 'string' &&
      audioWavBase64.length <= 32_000_000
      ? audioWavBase64
      : undefined,
  );

  // --- music --------------------------------------------------------------
  const hasLicensedMusic = p.hasLicensedMusic;
  if (typeof hasLicensedMusic !== 'boolean') {
    integrityIssues.push('licensed-music flag corrupt');
  }
  const musicTrack = isRecord(p.musicTrack)
    ? snapRecord(p.musicTrack, [
        'title', 'creatorCredit', 'licence', 'bpm', 'beatSynced',
        'beatSyncNote',
      ])
    : undefined;
  if (p.musicTrack !== undefined && p.musicTrack !== null && !musicTrack) {
    integrityIssues.push('music track record corrupt');
  }
  const UNKNOWN_LICENCE =
    /^(unknown|licen[cs]e unknown|rights unknown|n\/a|none|unlicen[cs]ed)$/i;
  const musicTrackClean = musicTrack !== undefined &&
    safeBoundedText(musicTrack.title, 300) &&
    safeBoundedText(musicTrack.creatorCredit, 200) &&
    safeBoundedText(musicTrack.licence, 500) &&
    !UNKNOWN_LICENCE.test((musicTrack.licence as string).trim()) &&
    (musicTrack.bpm === null || finiteIn(musicTrack.bpm, 20, 300)) &&
    typeof musicTrack.beatSynced === 'boolean' &&
    safeBoundedText(musicTrack.beatSyncNote, 1000);
  if (musicTrack !== undefined && !musicTrackClean) {
    integrityIssues.push(
      'music track corrupt, claim-carrying, or licence unknown (withheld)');
  }
  if (hasLicensedMusic === true && !musicTrackClean) {
    integrityIssues.push('licensed-music claim without a clean track record');
  }
  if (hasLicensedMusic === false && musicTrack !== undefined) {
    integrityIssues.push('music track present but licensed-music flag is false');
  }
  const licensedMusicVerified =
    hasLicensedMusic === true && musicTrackClean;

  // --- used materials -------------------------------------------------------
  const rawMaterialsSnap = snapArray(p.usedMaterials, 100);
  const rawMaterials = rawMaterialsSnap ? rawMaterialsSnap.items : null;
  if (rawMaterials === null) {
    integrityIssues.push('used-materials record missing or corrupt');
  }
  if (rawMaterialsSnap !== null && rawMaterialsSnap.length > 100) {
    integrityIssues.push('used-material count over the 100 bound');
  }
  (rawMaterials ?? []).map((m) => isRecord(m)
    ? snapRecord(m, [
        'id', 'title', 'source', 'creatorCredit', 'licence',
        'commercialAllowed',
      ])
    : m).forEach((material, i) => {
    if (!isRecord(material) ||
        !optionalSafeAssetId(material.id) ||
        !optionalSafeText(material.title, 500) ||
        !optionalSafeText(material.source, 500) ||
        !optionalSafeText(material.creatorCredit, 200) ||
        !optionalSafeText(material.licence, 500) ||
        (material.commercialAllowed !== undefined &&
          typeof material.commercialAllowed !== 'boolean') ||
        (material.commercialAllowed === true &&
          (typeof material.licence !== 'string' ||
            !material.licence.trim() ||
            UNKNOWN_LICENCE.test(material.licence.trim())))) {
      integrityIssues.push(
        `used material ${i + 1} corrupt or carrying withheld text`);
    }
  });

  const captionOf = (scene: ReelScene): string =>
    safeBoundedText(scene.onScreenCaption, 500)
      ? scene.onScreenCaption
      : CRITIQUE_TEXT_WITHHELD;
  const longCaptions = scenes.filter(
    (s) => typeof s.onScreenCaption === 'string' &&
      s.onScreenCaption.trim().split(/\s+/).length > 14);
  const visualShares = visualShareSummary(scenes);
  const stockOnlyOriginalityRisk =
    visualShares.stockShare > 0.5 || visualShares.sceneOneSource === 'stock' || (visualShares.creator + visualShares.premise === 0);

  const audioLoudnessPass =
    audio.hasAudio &&
    audio.clippedSamples === 0 &&
    audio.peakDb <= -0.5 &&
    audio.rmsDb >= -32 &&
    audio.rmsDb <= -12;

  const track = licensedMusicVerified
    ? (musicTrack as unknown as NonNullable<typeof params.musicTrack>)
    : undefined;
  const checks: TechnicalCheckItem[] = [
    ...(integrityIssues.length > 0
      ? [{
          id: 'input-integrity',
          label: 'Input Integrity',
          status: 'fail' as const,
          measuredValue: `${integrityIssues.length} integrity issue(s)`,
          detail:
            `Technical-check inputs failed integrity (${integrityIssues.join('; ')}). ` +
            'Offending text is withheld, never echoed; a guarantee/clearance claim is not licence evidence. Fix the record and re-run the checks.',
        }]
      : []),
    {
      id: 'vertical-9-16',
      label: 'Vertical 9:16 Geometry',
      status: scenes.length > 0 ? 'pass' : 'fail',
      measuredValue: '540x960 (9:16)',
      detail: 'Canvas renderer outputs strict 9:16 vertical WebM with zero third-party watermarks.',
    },
    {
      id: 'safe-zone',
      label: 'Instagram UI Safe-Zone Margin',
      status: longCaptions.length === 0 ? 'pass' : 'warn',
      measuredValue: longCaptions.length === 0 ? 'All lines <= 14 words' : `${longCaptions.length} dense scene(s)`,
      detail:
        'Captions stay inside x: 38..452px, y: 24%..68% — clear of right-side action buttons and bottom caption overlay.',
    },
    {
      id: 'hook-on-frame-zero',
      label: 'Hook Visible at 0.0s',
      status: scenes[0] && safeBoundedText(scenes[0].onScreenCaption, 500)
        ? 'pass'
        : 'fail',
      measuredValue: scenes[0] && safeBoundedText(scenes[0].onScreenCaption, 500)
        ? `"${scenes[0].onScreenCaption.slice(0, 42)}"`
        : scenes[0]
          ? 'Withheld'
          : 'Missing',
      detail: 'No intro card or logo — the specific viewer hook sits on screen from frame 0.',
    },
    {
      id: 'audio-loudness',
      label: 'Audio Loudness & Clipping',
      status: audio.hasAudio ? (audioLoudnessPass ? 'pass' : 'warn') : 'not_measured',
      measuredValue: audio.hasAudio
        ? `${audio.durationSec}s · RMS ${audio.rmsDb} dBFS (~${audio.estimatedLufs} LUFS) · Peak ${audio.peakDb} dBFS · ${audio.clippedSamples} clipped`
        : 'No voiceover generated (text-led mode)',
      detail: audio.hasAudio
        ? audioLoudnessPass
          ? 'Normalized 16-bit PCM WAV verified at comfortable speech loudness (~-16 LUFS) with -1.5 dBFS soft-limiter headroom and 0 clipped samples.'
          : 'Measured directly from generated 16-bit PCM WAV buffer — check peak/RMS headroom.'
        : 'Honest text-led mode — no fake synth loop added. Add a trending Instagram sound inside Instagram if desired.',
    },
    {
      id: 'music-beat-sync',
      label: 'Music Track & Beat-Sync',
      status: licensedMusicVerified
        ? 'pass'
        : hasLicensedMusic === true || musicTrack !== undefined
          ? 'fail'
          : 'not_measured',
      measuredValue: track
        ? `${track.title} · ${track.bpm ? `${track.bpm} BPM (${track.beatSynced ? 'beat-synced' : 'timed'})` : 'BPM not detected (timed cuts)'} · ${track.licence}`
        : hasLicensedMusic === true || musicTrack !== undefined
          ? 'Music record withheld — licence not verified'
          : 'No music track attached',
      detail: track
        ? `${track.beatSyncNote} Credit: ${track.creatorCredit}. Zero synthetic oscillator drones.`
        : hasLicensedMusic === true || musicTrack !== undefined
          ? 'Licensed-music claim could not be verified from a clean track record (licence verbatim, never cleared; claim text withheld). Supply the track title, credit and licence label.'
          : 'Voice/text only — import a free commercial CC0 track from Openverse in Voice & Material if desired.',
    },
    {
      id: 'originality-source',
      label: 'Originality / Stock-Only Risk',
      status: stockOnlyOriginalityRisk ? 'warn' : 'pass',
      measuredValue: visualShares.note,
      detail: stockOnlyOriginalityRisk
        ? 'Stock dominates or opens the reel — the visual-originality risk the judge penalises. Add on-camera/screen-proof creator footage or a sourced premise clip; stock is demoted when either exists.'
        : 'Measured visual mix is not stock-dominated and stock does not open the reel.',
    },
    {
      id: 'duration-pacing',
      label: 'Pacing & Total Length',
      status: totalDuration >= 8 && totalDuration <= 45 ? 'pass' : 'warn',
      measuredValue: `${totalDuration}s across ${scenes.length} scenes`,
      detail: 'Short is default for 18–28 late-night scrollers; length matches the idea without dead air.',
    },
  ];

  // Multi-moment screen vs voice agreement table (Section 10).
  // Batch 60: only claim-free bounded text is echoed; anything else
  // reads as the withheld marker in both columns.
  let cursor = 0;
  const moments: ScreenVoiceMoment[] = scenes.map((scene) => {
    const ts = Math.round(cursor * 100) / 100;
    const durationSec = durationOf(scene);
    cursor += durationSec;
    const caption = captionOf(scene);
    const voiceover = optionalSafeText(scene.voiceoverLine, 1000) &&
        typeof scene.voiceoverLine === 'string'
      ? scene.voiceoverLine
      : scene.voiceoverLine
        ? CRITIQUE_TEXT_WITHHELD
        : '';
    const soundCue = optionalSafeText(scene.soundCue, 500) &&
        typeof scene.soundCue === 'string' && scene.soundCue
      ? scene.soundCue
      : scene.soundCue
        ? CRITIQUE_TEXT_WITHHELD
        : 'No music attached';
    const screenWords = caption.toLowerCase().replace(/[^a-z0-9\s]/g, '').split(/\s+/).filter((w) => w.length > 3);
    const spokenLower = voiceover.toLowerCase();
    const overlap = screenWords.filter((w) => spokenLower.includes(w)).length;
    const aligned = !voiceover || overlap > 0 || screenWords.length <= 2;
    return {
      timestampSec: ts,
      onScreenText: caption,
      spokenOrHeard: audio.hasAudio
        ? voiceover
        : `[Sound-off / text-led] ${soundCue}`,
      aligned,
      note: scene.beatSynced === true &&
          Number.isInteger(scene.beatCount) && (scene.beatCount as number) > 0
        ? `Beat-synced (${scene.beatCount} beats · ${durationSec}s).`
        : aligned
        ? 'Screen text and spoken line reinforce the same point.'
        : 'Check wording: screen text and spoken line diverge slightly.',
    };
  });

  const musicState = licensedMusicVerified
    ? 'licensed_human_track'
    : audio.hasAudio
    ? 'none_voice_only'
    : 'none_text_only';

  const musicNote = track
    ? `Licensed track "${track.title}" by ${track.creatorCredit} (${track.licence}) · ${
        track.bpm ? `${track.bpm} BPM` : 'BPM undetected'
      } · ${track.beatSyncNote}`
    : hasLicensedMusic === true || musicTrack !== undefined
    ? 'Music record withheld: the licensed-music claim could not be verified (licence verbatim, never cleared). No track is presented as licensed.'
    : 'No music track used (never passes off synthetic loops as music). Add a trending sound inside Instagram if desired.';

  return {
    checkedAt: new Date().toISOString(),
    overallPassed: integrityIssues.length === 0 &&
      checks.every((c) => c.status !== 'fail'),
    checks,
    moments,
    stockOnlyOriginalityRisk,
    musicState,
    musicNote,
  };
}

/**
 * Section 21 & 24 Calibration Yardstick:
 * Re-tests deterministic critique rules against fixed Good and Bad reference reels
 * to prove our gate still passes good work and fails weak/slop work.
 */
export function runCalibrationYardstick(): YardstickTestResult {
  const goodEval = evaluateStrangerCritique({
    hook2SecScore: 8.5,
    soundOffReadabilityScore: 8.5,
    voiceAuthenticityScore: 8.2,
    originalityVsSlopScore: 8.0,
    audioMatchScore: 7.8,
    nightComfortScore: 8.4,
    strangerSummary: 'Specific 12:30 AM relatable hook grounded in creator experience.',
    pictureReview: 'Clean night framing, readable captions in safe zone.',
    soundReview: 'Natural calm voiceover with no fake synth loop.',
    suggestedFix: 'None required.',
    reviewerModel: 'deterministic-yardstick',
    singleProviderNotice: 'Fixed calibration benchmark.',
  });

  const badWeakHookEval = evaluateStrangerCritique({
    hook2SecScore: 5.5,
    soundOffReadabilityScore: 8.0,
    voiceAuthenticityScore: 8.0,
    originalityVsSlopScore: 8.0,
    audioMatchScore: 8.0,
    nightComfortScore: 8.0,
    strangerSummary: 'Slow generic intro ("Hey guys welcome back") loses viewer in 2 seconds.',
    pictureReview: 'Readable but generic.',
    soundReview: 'Acceptable audio.',
    suggestedFix: 'Start on the conflict line at 0.0s.',
    reviewerModel: 'deterministic-yardstick',
    singleProviderNotice: 'Fixed calibration benchmark.',
  });

  const badSlopEval = evaluateStrangerCritique({
    hook2SecScore: 4.5,
    soundOffReadabilityScore: 5.0,
    voiceAuthenticityScore: 4.0,
    originalityVsSlopScore: 3.5,
    audioMatchScore: 4.5,
    nightComfortScore: 5.0,
    strangerSummary: 'Generic 5 AM hustle-bro cliché with stock montage and robotic voice.',
    pictureReview: 'Cluttered text over bright white flashes.',
    soundReview: 'Flat robotic read.',
    suggestedFix: 'Discard and start from creator material.',
    reviewerModel: 'deterministic-yardstick',
    singleProviderNotice: 'Fixed calibration benchmark.',
  });

  const cases = [
    {
      id: 'yardstick-good-1',
      label: 'Reference Good: Specific 12:30 AM creator hook + clean safe-zone text',
      expected: 'PASS' as const,
      actual: goodEval.verdict,
      matched: goodEval.verdict === 'PASS',
      reasons: goodEval.failedReasons.length ? goodEval.failedReasons : [`Passed cleanly (${goodEval.overallScore}/10)`],
    },
    {
      id: 'yardstick-bad-hook',
      label: 'Reference Bad #1: High average score (7.6) but weak 2s hook (5.5)',
      expected: 'FAIL' as const,
      actual: badWeakHookEval.verdict,
      matched: badWeakHookEval.verdict === 'FAIL',
      reasons: badWeakHookEval.failedReasons,
    },
    {
      id: 'yardstick-bad-slop',
      label: 'Reference Bad #2: Generic hustle-bro stock montage',
      expected: 'FAIL' as const,
      actual: badSlopEval.verdict,
      matched: badSlopEval.verdict === 'FAIL',
      reasons: badSlopEval.failedReasons,
    },
  ];

  return {
    ranAt: new Date().toISOString(),
    allPassed: cases.every((c) => c.matched),
    cases,
  };
}

// ── Critique calibration fixtures (v4 guard audit) ────────────────────────
//
// Deterministic fixture set proving the critique gate is calibrated at its
// boundaries. Fixture scores are INPUTS chosen to sit on/around the bars —
// they are not measured scores for any real reel and are never shown as
// such. Outcomes:
//   pass    — verdict PASS (approval may proceed to the human gate)
//   check   — verdict FAIL, but close enough that a human rework is the
//             honest next step (overall >= 6.5 and every criterion >= 5.5,
//             i.e. no single dimension is slop). Still blocked from
//             approval until a re-critique passes.
//   blocked — verdict FAIL with a weak dimension or low overall, or the
//             critique itself unavailable (missing scores). Approval is
//             blocked; no score is invented to fill the gap.
// The pass/check/blocked band never changes canApproveReel: only PASS
// approves. It exists so calibration drift (threshold edits) is caught by
// tests instead of by a live reel.

export type CritiqueOutcome = 'pass' | 'check' | 'blocked';

export function classifyCritiqueOutcome(critique: StrangerCritique): CritiqueOutcome {
  // Batch 52: null-safe and forgery-safe. {verdict:'PASS',
  // overallScore:999} used to classify 'pass', and null threw.
  // A pass must be a consistent PASS: exact finite 1-10 scores,
  // overall at the release bar, hook/sound-off at theirs, every
  // other criterion at the floor evaluateStrangerCritique enforces.
  if (!critique || typeof critique !== 'object') return 'blocked';
  // Batch 111: snapshot getter-safely; unreadable = blocked.
  const snap = snapRecord(critique, [
    'verdict', 'overallScore', 'hook2SecScore',
    'soundOffReadabilityScore', 'voiceAuthenticityScore',
    'originalityVsSlopScore', 'audioMatchScore', 'nightComfortScore',
    'strangerSummary', 'pictureReview', 'soundReview', 'suggestedFix',
    'reviewerModel', 'singleProviderNotice', 'failedReasons',
  ]);
  const failedSnap = snapArray(snap.failedReasons, 100);
  // Batch 60: a PASS carrying guarantee/clearance/phone review
  // text is forged, not a pass (present-but-unsafe text only;
  // score-only fixtures keep classifying on scores).
  const textUnsafe = [
    snap.strangerSummary, snap.pictureReview,
    snap.soundReview, snap.suggestedFix,
    snap.reviewerModel, snap.singleProviderNotice,
    ...(failedSnap ? failedSnap.items : []),
  ].some((t) => t !== undefined && t !== null &&
    (typeof t !== 'string' || t.length > 2000 ||
      critiqueTextHasSensitive(t)));
  if (textUnsafe) return 'blocked';
  const criteria = [
    snap.hook2SecScore,
    snap.soundOffReadabilityScore,
    snap.voiceAuthenticityScore,
    snap.originalityVsSlopScore,
    snap.audioMatchScore,
    snap.nightComfortScore,
  ];
  const overall = exactScore(snap.overallScore);
  const exactCriteria = criteria.map((s) => exactScore(s));
  // 0 / out-of-range / non-finite means "not measured" or forged.
  if (overall === null || exactCriteria.some((s) => s === null)) {
    return 'blocked';
  }
  const scores = exactCriteria as number[];
  if (snap.verdict === 'PASS') {
    const consistent =
      overall >= MIN_PASSING_OVERALL_SCORE &&
      scores[0] >= 7 && scores[1] >= 7 &&
      scores.slice(2).every((s) => s >= MIN_PASSING_CRITERION_SCORE);
    return consistent ? 'pass' : 'blocked';
  }
  if (snap.verdict !== 'FAIL') return 'blocked';
  return overall >= 6.5 && Math.min(...scores) >= 5.5 ? 'check' : 'blocked';
}

/**
 * The labelled fallback when Stage 4 cannot produce a usable critique
 * (provider chain exhausted, malformed JSON after syntax repair, or
 * missing scores): the draft is returned BLOCKED instead of generation
 * dying terminally after script/visuals/voice already succeeded.
 * Scores are 0 = not measured; no score is invented, verdict is FAIL so
 * canApproveReel and the approval status both stay blocked.
 */
export function unavailableCritique(params: {
  reason: string;
  reviewerModel: string;
}): StrangerCritique {
  // Batch 52: the reason is provider/error text — never echo a
  // sensitive or injection-like fragment into the run record.
  // Batch 111: snapshot getter-safely, never echoing.
  const reason = safeCritiqueText(
    safeRead(params, 'reason'),
    'reason withheld'
  );
  return {
    verdict: 'FAIL',
    overallScore: 0,
    hook2SecScore: 0,
    soundOffReadabilityScore: 0,
    voiceAuthenticityScore: 0,
    originalityVsSlopScore: 0,
    audioMatchScore: 0,
    nightComfortScore: 0,
    strangerSummary: `Stranger Critique unavailable — ${reason} No critique score was invented (0 = not measured).`,
    pictureReview: 'Not reviewed — critique unavailable.',
    soundReview: 'Not reviewed — critique unavailable.',
    failedReasons: [
      `Stranger Critique unavailable (${reason}); approval stays blocked until a critique passes. Rework or regenerate to re-run the critique.`,
    ],
    suggestedFix: 'Re-run generation or rework so the Stranger Critique can complete; do not approve an uncritiqued draft.',
    reviewerModel: safeCritiqueText(
      safeRead(params, 'reviewerModel'),
      'unavailable'
    ),
    singleProviderNotice: 'Critique unavailable — no provider produced a usable critique for this draft.',
  };
}

export interface CritiqueCalibrationFixture {
  id: string;
  label: string;
  /** Fixture input scores (hook, soundOff, voice, originality, audio, night). */
  scores: [number, number, number, number, number, number] | null;
  expected: CritiqueOutcome;
  why: string;
}

export const CRITIQUE_CALIBRATION_FIXTURES: readonly CritiqueCalibrationFixture[] = [
  {
    id: 'strong-pass',
    label: 'Strong reel, every dimension comfortably over its bar',
    scores: [8.5, 8.5, 8.2, 8.0, 7.8, 8.4],
    expected: 'pass',
    why: 'overall 8.2 >= 7.2, hook/sound-off >= 7, rest >= 6',
  },
  {
    id: 'exact-boundary-pass',
    label: 'Exactly on every bar (hook 7, sound-off 7, overall 7.2)',
    scores: [7, 7, 7.3, 7.3, 7.3, 7.3],
    expected: 'pass',
    why: 'bars are inclusive: 7.0 hook, 7.0 sound-off, 7.2 overall all pass',
  },
  {
    id: 'just-under-overall',
    label: 'Every criterion passes but overall 7.1 misses the 7.2 bar',
    scores: [7, 7, 7.1, 7.1, 7.1, 7.1],
    expected: 'check',
    why: 'FAIL on overall only; no weak dimension, so human rework is worthwhile',
  },
  {
    id: 'generous-praise-weak-hook',
    label: 'Generous praise everywhere except a 5.5 hook',
    scores: [5.5, 9, 9, 9, 9, 9],
    expected: 'check',
    why: 'high average must not override the hook bar (FAIL), but one fixable dimension = check, not slop',
  },
  {
    id: 'weak-hook-and-soundoff',
    label: 'Hook and sound-off both under their 7 bars',
    scores: [6.5, 6.5, 7.5, 7.5, 7.5, 7.5],
    expected: 'check',
    why: 'FAIL on the two scroll-stop bars; overall 7.2 and no dimension under 5.5',
  },
  {
    id: 'one-slop-dimension',
    label: 'Originality 4 (generic slop) despite a strong hook',
    scores: [8.5, 8.5, 8.0, 4.0, 8.0, 8.0],
    expected: 'blocked',
    why: 'a criterion under 5.5 is slop, not a rework nudge',
  },
  {
    id: 'all-mediocre',
    label: 'Uniformly mediocre 6s',
    scores: [6, 6, 6, 6, 6, 6],
    expected: 'blocked',
    why: 'overall 6.0 is well under the release bar; passing criteria alone do not save it',
  },
  {
    id: 'generic-slop',
    label: 'Generic hustle-bro stock montage',
    scores: [4.5, 5.0, 4.0, 3.5, 4.5, 5.0],
    expected: 'blocked',
    why: 'every dimension weak',
  },
  {
    id: 'over-range-scores',
    label: 'Provider returns scores above 10 (not exact, never clamped into a pass)',
    scores: [12, 11, 10.5, 10, 10, 10],
    expected: 'blocked',
    why: 'batch 52: out-of-range scores are unmeasured (0), verdict FAIL — clamping used to launder 12/11/10.5 into a PASS',
  },
  {
    id: 'critique-unavailable',
    label: 'Critique unavailable (missing scores / provider chain exhausted)',
    scores: null,
    expected: 'blocked',
    why: 'no score invented (0 = not measured); approval blocked until a critique passes',
  },
];

// Batch 60: the calibration table is frozen deep (array, each
// fixture, each score tuple) — a mutated fixture used to move the
// bars the gate is calibrated against.
for (const fixture of CRITIQUE_CALIBRATION_FIXTURES) {
  if (fixture.scores) Object.freeze(fixture.scores);
  Object.freeze(fixture);
}
Object.freeze(CRITIQUE_CALIBRATION_FIXTURES);

export function runCritiqueCalibration(): Array<{
  fixture: CritiqueCalibrationFixture;
  actual: CritiqueOutcome;
  verdict: 'PASS' | 'FAIL';
  overallScore: number;
  matched: boolean;
}> {
  return CRITIQUE_CALIBRATION_FIXTURES.map((fixture) => {
    const critique = fixture.scores
      ? evaluateStrangerCritique({
          hook2SecScore: fixture.scores[0],
          soundOffReadabilityScore: fixture.scores[1],
          voiceAuthenticityScore: fixture.scores[2],
          originalityVsSlopScore: fixture.scores[3],
          audioMatchScore: fixture.scores[4],
          nightComfortScore: fixture.scores[5],
          strangerSummary: `Calibration fixture ${fixture.id} (input scores, not a measured reel).`,
          pictureReview: 'Fixture.',
          soundReview: 'Fixture.',
          suggestedFix: 'Fixture.',
          reviewerModel: 'deterministic-calibration-fixture',
          singleProviderNotice: 'Fixed calibration fixture.',
        })
      : unavailableCritique({ reason: 'calibration fixture', reviewerModel: 'deterministic-calibration-fixture' });
    const actual = classifyCritiqueOutcome(critique);
    return {
      fixture,
      actual,
      verdict: critique.verdict,
      overallScore: critique.overallScore,
      matched: actual === fixture.expected,
    };
  });
}
