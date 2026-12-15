import type { ProviderProbeResult, ReelRun } from '../types/studio';
import { canApproveReel, MIN_PASSING_OVERALL_SCORE } from './critiqueRules';
import { scriptGateForRun } from './scriptAuditGate';
import { plainCoherenceReason } from './coherenceLint';
import { planLearnedPacing } from './generationQuality';
import { sanitizedClaimedCreatorMaterialIds } from './runAssetReferences';
import {
  ownerClearanceClaimHit, ownerDigitPhoneHit,
  ownerGuaranteeClaimHit, ownerInjectionClaimHit,
  ownerLeetClearanceHit, ownerSecretTokenLabelHit,
  ownerSpelledPhoneHit,
} from './ownerTextFold';


// ── Batch 49 owner fixes: fail-closed / honest degrade ──────────────
// Null/corrupt input degrades to a disclosed unmeasured/blocked state
// (never throws, never echoes sensitive text, never reads "false" as
// true or "not free" as free). Bounds mirror the batch-48 strict
// guards. Approval gate itself is untouched: describeApprovalState
// only sanitises copy and can only add blocks, never allow.
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}]/u;
const DIGIT_RANGES = [0x0660,0x06f0,0x07c0,0x0966,0x09e6,0x0a66,0x0ae6,0x0b66,0x0be6,0x0c66,0x0ce6,0x0d66,0x0de6,0x0e50,0x0ed0,0x0f20,0x1040,0x1090,0x17e0,0x1810,0x1946,0x19d0,0x1a80,0x1a90,0x1b50,0x1bb0,0x1c40,0x1c50,0xa620,0xa8d0,0xa900,0xa9d0,0xa9f0,0xaa50,0xabf0,0xff10,0x104a0,0x11066,0x110f0,0x11136,0x111d0,0x112f0,0x11450,0x114d0,0x11650,0x116c0,0x11730,0x118e0,0x11950,0x11c50,0x11d50,0x11da0,0x11f50,0x16a60,0x16ac0,0x16b50,0x1e140,0x1e2f0];
const DIGITS: Record<string, string> = {};
for (const base of DIGIT_RANGES) for (let d = 0; d <= 9; d++) DIGITS[String.fromCodePoint(base + d)] = String(d);
'⁰¹²³⁴⁵⁶⁷⁸⁹'.split('').forEach((ch, i) => { DIGITS[ch] = String(i); });
'₀₁₂₃₄₅₆₇₈₉'.split('').forEach((ch, i) => { DIGITS[ch] = String(i); });
// Batch 74 (batch73 hunt #3): spelled/dotted/leet phone forms and
// guarantee/clearance claims screen in pacing/style/approval
// copy; licence labels stay verbatim but read licenceUnknown.
const STUDIO_GUARANTEE = /guarantee[ds]?|gu[a4]r[a4]nt[e3]{2}[ds]?|g9arantee[ds]?/i;
const STUDIO_CLEARANCE = /all rights c[l1]eared|rights[-\s]c[l1]eared|rights[-\s]clear\b|clearance granted|clearance (?:confirmed|approved)|c[l1]eared for (?:commercial|use|release)|fully c[l1]eared|licen[cs]e c[l1]eared|c[l1]eared licen[cs]e|rights clearance/i;
// Batch 118 owner fix (batch117 hunt #2): sensitiveHit/
// studioClaimHit/textGate belted with the ownerTextFold/
// proofCard screen — secret/token label+code incl.
// squashed/leet forms (secret_hunter2, s3cret, tokenabc123),
// guaranteeing, leet clearance (cl34red), disregard/forget/
// override injection, spelled phone and digit-script phone
// — so such critique reason/fix, pacing source-label and
// style-card source-label text withholds generic instead of
// echoing verbatim. Bare secret/token noun prose passes;
// licence labels stay verbatim, never cleared. Approval
// gate untouched: this only ever withholds copy.
const studioClaimHit = (text: string): boolean =>
  STUDIO_GUARANTEE.test(text) || STUDIO_CLEARANCE.test(text)
  || ownerGuaranteeClaimHit(text) || ownerClearanceClaimHit(text)
  || ownerInjectionClaimHit(text);
const STUDIO_SPELLED = /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b([\s,-]+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
const studioLeetPhone = (norm: string): boolean =>
  (norm.match(/[+()0-9][0-9oOlI|zZeEaAsSbBgGq ().-]{7,}[0-9oOlI|zZeEaAsSbBgGq]/g) ?? [])
    .some((run)=>{
      const digits = run.replace(/\D/g,'').length;
      const leet = (run.match(/[oOlI|zZeEaAsSbBgGq]/g) ?? []).length;
      return digits>=6 && leet>=1 && leet<=3 && digits+leet>=9;
    });
const sensitiveHit = (text: string): boolean => {
  const norm = text.normalize('NFKC')
    .replace(/./gu, (ch) => DIGITS[ch] ?? ch);
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(norm)
    || (norm.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || STUDIO_SPELLED.test(norm) || studioLeetPhone(norm)
    || /\b(otp|cvv|password|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text)
    // Batch 118 belt, sensitive categories only: licence/id/
    // url paths read sensitiveHit alone, and guarantee/
    // clearance licence prose stays verbatim-but-flagged
    // (batch74 licenceUnknown design, restrictiveHit below)
    // rather than withheld; claim categories belt
    // studioClaimHit, which textGate combines. Leet
    // clearance (cl34red) withholds here.
    || ownerSecretTokenLabelHit(text) || ownerSpelledPhoneHit(text)
    || ownerDigitPhoneHit(text) || ownerLeetClearanceHit(text);
};
const cleanText = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max && !INVISIBLE.test(v);
const textGate = (v: unknown, max: number): v is string =>
  cleanText(v, max) && !sensitiveHit(v) && !studioClaimHit(v)
  && !/\[.*\]|placeholder|lorem|\btodo\b/i.test(v);
const credentialUrl = (v: unknown): boolean =>
  typeof v === 'string' && /^[a-z][a-z0-9+.-]*:\/\/[^/@\s]+@/i.test(v);
const RESTRICTIVE = /non[-\s]?commercial|\bNC\b|do not sell|no[-\s]?derivatives|\bND\b|expired|all rights reserved|personal use only|licence unknown|license unknown|unknown|guarantee[ds]?|gu[a4]r[a4]nt[e3]{2}[ds]?|\bclearance\b|\bcleared\b/i;
// Batch 118: guaranteeing/clearance/injection licence prose
// also flags licenceUnknown (verbatim, never cleared).
const restrictiveHit = (text: string): boolean =>
  RESTRICTIVE.test(text) || ownerGuaranteeClaimHit(text)
  || ownerClearanceClaimHit(text) || ownerInjectionClaimHit(text);
const safeCopy = (v: unknown, max = 500): string | null =>
  textGate(v, max) ? v.trim() : null;

/**
 * Plain-language UI state for Studio / approval / providers.
 * One place decides what the creator is told, so the pacing field, the
 * learned-style picker, the generate button and the approval gate can
 * never quietly disagree with each other (or with what generation sends).
 */

// ── Effective pacing ─────────────────────────────────────────────────────────
// Generation has always preferred a picked learned style's measured shot
// length over the theme pacing, clamped to 1.5–8.5s. The pacing field used
// to keep showing the theme value, so the screen said 3.5s while 2.8s was
// about to apply. resolveEffectivePacing is now the single source both the
// field and the make-reel request read from.

export const PACING_MIN_SEC = 1.5;
export const PACING_MAX_SEC = 8.5;

export interface EffectivePacing {
  /** Seconds per scene that generation will actually use. */
  seconds: number;
  source: 'learned_style' | 'theme';
  /** Short label for next to the field, e.g. "from learned style". */
  sourceLabel: string;
  /** One plain sentence explaining what will apply and why. */
  detail: string;
  /** Theme pacing kept in reserve while a style overrides it. */
  themeSeconds: number | null;
  /** True when the style's measured pace had to be clamped to range. */
  clamped: boolean;
}

function resolveEffectivePacingInner(input: {
  themePacingSec: number | null | undefined;
  learnedStyle: { sourceLabel: string; patterns: { avgShotLengthSec: number } } | null | undefined;
}): EffectivePacing {
  const rec: Record<string, unknown> = isRec(input) ? input : {};
  const themeRaw = rec.themePacingSec;
  const themeValid = fin(themeRaw) && themeRaw >= PACING_MIN_SEC && themeRaw <= PACING_MAX_SEC;
  const themeSeconds = themeValid ? themeRaw : null;
  const style = isRec(rec.learnedStyle) ? rec.learnedStyle : null;
  const styleAvg = style && isRec(style.patterns) ? style.patterns.avgShotLengthSec : undefined;
  const styleValid = fin(styleAvg) && styleAvg > 0 && styleAvg <= 60;
  if (style && styleValid) {
    const raw = styleAvg;
    const seconds = Math.min(PACING_MAX_SEC, Math.max(PACING_MIN_SEC, raw));
    const clamped = seconds !== raw;
    const label = safeCopy(style.sourceLabel, 200);
    return {
      seconds,
      source: 'learned_style',
      sourceLabel: 'from learned style',
      detail:
        `Pacing that will apply: ~${seconds}s per scene, from the learned style ` +
        `${label ? `"${label}"` : '(label withheld)'}${clamped ? ` (measured ~${raw}s, kept inside the ${PACING_MIN_SEC}–${PACING_MAX_SEC}s range)` : ''}.` +
        (themeSeconds !== null
          ? ` The theme pacing (${themeSeconds}s) is on hold while this style is picked — choose "No learned style" to use it again.`
          : ''),
      themeSeconds,
      clamped,
    };
  }
  const styleNote = style
    ? ' The picked learned style pace was corrupt/unmeasured and is withheld.'
    : '';
  if (themeSeconds !== null) {
    return {
      seconds: themeSeconds,
      source: 'theme',
      sourceLabel: 'from theme',
      detail: `Pacing that will apply: ~${themeSeconds}s per scene, from the theme.${styleNote} Pick a learned style below and its measured pace will take over here.`,
      themeSeconds,
      clamped: false,
    };
  }
  // Batch 49: no valid source is a disclosed default, never a silent
  // 3.5s claimed "from theme", and 9999s/Infinity never display.
  return {
    seconds: 3.5,
    source: 'theme',
    sourceLabel: 'default (unmeasured)',
    detail: `Pacing unmeasured: no valid theme or learned-style pace was supplied, so a disclosed 3.5s default per scene will apply — it is not measured from the theme.${styleNote}`,
    themeSeconds: null,
    clamped: false,
  };
}

// ── Generate button ──────────────────────────────────────────────────────────

export interface GenerateButtonState {
  disabled: boolean;
  label: string;
  /** Why it is disabled, or what happens next — always shown, never silent. */
  hint: string;
}

function generateButtonStateInner(input: {
  generating: boolean;
  pipelineUnlocked: boolean;
  systemPaused: boolean;
  hasTopic: boolean;
  elapsedSec?: number;
}): GenerateButtonState {
  const rec: Record<string, unknown> = isRec(input) ? input : {};
  if (rec.generating === true) {
    const elapsed = fin(rec.elapsedSec) && rec.elapsedSec > 0 && rec.elapsedSec <= 86400
      ? ` (${Math.round(rec.elapsedSec)}s so far)`
      : '';
    return {
      disabled: true,
      label: `Making your reel…${elapsed}`,
      hint: 'ProofCut is writing, voicing and checking the reel. This can take a minute or two — keep this tab open. Nothing is posted automatically; the finished reel waits for your approval.',
    };
  }
  // Batch 49: exact booleans only — "false" strings never generate.
  if (['generating', 'pipelineUnlocked', 'systemPaused', 'hasTopic']
    .some((k) => typeof rec[k] !== 'boolean')) {
    return {
      disabled: true,
      label: 'Make my reel draft',
      hint: 'Generate state is unmeasured (a status flag was corrupt), so generation stays disabled until the studio state reloads cleanly.',
    };
  }
  if (rec.systemPaused === true) {
    return {
      disabled: true,
      label: 'Make my reel draft',
      hint: 'Generation is paused. Resume the system (top bar) to make a reel.',
    };
  }
  if (rec.pipelineUnlocked !== true) {
    return {
      disabled: true,
      label: 'Make my reel draft',
      hint: 'Pick a theme above and click "Confirm Theme & Enable Pipeline" first — ProofCut has no silent default theme.',
    };
  }
  if (rec.hasTopic !== true) {
    return {
      disabled: true,
      label: 'Make my reel draft',
      hint: 'Add a reel topic above first — the hook is written fresh for that topic.',
    };
  }
  return {
    disabled: false,
    label: 'Make my reel draft',
    hint: 'Uses the theme, pacing and style shown here. The result lands in the approval queue — auto-publish is off, so nothing posts without you.',
  };
}

// ── Approval queue state ─────────────────────────────────────────────────────

export interface ApprovalState {
  state: 'blocked' | 'ready' | 'approved' | 'posted' | 'rejected' | 'no_reel' | 'waiting';
  headline: string;
  /** Concrete reasons, in plain language. Empty when ready/approved. */
  reasons: string[];
  /** What to do next, in order. */
  fixes: string[];
  canApprove: boolean;
}

type ApprovalRun = Pick<
  ReelRun,
  | 'decision'
  | 'critique'
  | 'approvalStatus'
  | 'hookScore'
  | 'selectedThumbnailId'
  | 'coherenceLint'
  | 'pacingAcceptance'
  | 'rapidList'
  | 'failureFloor'
> &
  Partial<Pick<ReelRun, 'hook' | 'scenes' | 'buyerDetail' | 'brain' | 'scriptAudit' | 'audioHookEvidence' | 'audioWavBase64'>>;

function describeApprovalStateInner(run: ApprovalRun): ApprovalState {
  // Batch 49: null/corrupt run degrades to blocked-unmeasured, never
  // throws and never ready. Copy echoed from the run is sanitised;
  // a corrupt critique can only add a block, never allow approval.
  if (!isRec(run)) {
    return {
      state: 'blocked',
      headline: 'Approval state unmeasured',
      reasons: ['Run data was missing or corrupt, so approval cannot be judged.'],
      fixes: ['Reload the run; a reel is never shown as ready from corrupt data.'],
      canApprove: false,
    };
  }
  let gate: { allowed: boolean; reason?: string };
  try {
    gate = canApproveReel(run);
  } catch {
    gate = { allowed: false, reason: 'Approval gate could not be evaluated from this run data.' };
  }
  if (!isRec(gate) || typeof gate.allowed !== 'boolean') {
    gate = { allowed: false, reason: 'Approval gate result was corrupt.' };
  }
  const reasons: string[] = [];
  const fixes: string[] = [];
  const critique = isRec(run.critique) ? run.critique : null;
  const scoreOk = (v: unknown) => v === undefined || (fin(v) && v >= 0 && v <= 10);
  const critiqueCorrupt = run.critique !== undefined && run.critique !== null && (
    !critique
    || !['PASS', 'FAIL'].includes(critique.verdict as string)
    || !scoreOk(critique.overallScore) || critique.overallScore === undefined
    || ['hook2SecScore', 'soundOffReadabilityScore', 'voiceAuthenticityScore',
      'originalityVsSlopScore', 'audioMatchScore', 'nightComfortScore']
      .some((k) => !scoreOk(critique[k]))
    || (critique.failedReasons !== undefined
      && (!Array.isArray(critique.failedReasons) || critique.failedReasons.length > 50))
    || (critique.suggestedFix !== undefined && critique.suggestedFix !== null
      && typeof critique.suggestedFix !== 'string'));
  if (critiqueCorrupt) {
    reasons.push('Stranger Critique data was corrupt or unmeasured (score/verdict outside range) — approval is blocked until it is re-run.');
    fixes.push('Re-run the critique; corrupt scores are never clamped into a pass.');
  }

  if (run.approvalStatus === 'posted_manually') {
    return {
      state: 'posted',
      headline: 'Posted by you',
      reasons: [],
      fixes: ['Paste the live link below if you have not yet, so results can be tracked.'],
      canApprove: false,
    };
  }
  if (run.approvalStatus === 'approved_ready_to_post') {
    return {
      state: 'approved',
      headline: 'Approved — ready for you to post',
      reasons: [],
      fixes: [
        'Download the clip pack and post it yourself. Auto-publish is off; ProofCut never posts for you.',
      ],
      canApprove: false,
    };
  }
  if (run.approvalStatus === 'rejected_by_creator') {
    return {
      state: 'rejected',
      headline: 'Rejected by you',
      reasons: [],
      fixes: ['Generate a new reel, or rework this one from the critique notes.'],
      canApprove: false,
    };
  }
  if (run.decision === 'nothing_worth_making' || run.approvalStatus === 'passed_no_reel') {
    return {
      state: 'no_reel',
      headline: 'No reel was made on this run',
      reasons: ['The council decided nothing was worth making, so there is nothing to approve.'],
      fixes: ['Change the topic or theme and generate again.'],
      canApprove: false,
    };
  }
  if (run.approvalStatus === 'stopped_cost_limit') {
    return {
      state: 'blocked',
      headline: 'Stopped at the cost limit',
      reasons: ['This run hit its cost cap before finishing, so it cannot be approved.'],
      fixes: ['Raise the cap in Setup & Health, or generate again with a cheaper setup.'],
      canApprove: false,
    };
  }

  if (!critiqueCorrupt && critique?.verdict === 'FAIL') {
    reasons.push(
      `Stranger Critique scored it ${critique.overallScore}/10 — below the ${MIN_PASSING_OVERALL_SCORE}/10 bar for approval.`
    );
    const failed = Array.isArray(critique.failedReasons) ? critique.failedReasons.slice(0, 20) : [];
    for (const r of failed) {
      reasons.push(safeCopy(r) ?? 'Critique reason withheld (sensitive or corrupt text).');
    }
    const fix = safeCopy(critique.suggestedFix);
    if (fix) fixes.push(`Reviewer's suggested fix: ${fix}`);
    else if (typeof critique.suggestedFix === 'string' && critique.suggestedFix.trim()) {
      fixes.push('Reviewer suggested fix withheld (sensitive or corrupt text).');
    }
    fixes.push('Use "Rework using critique feedback" to make a new version that answers these notes, or reject this run.');
  } else if (!critique && !critiqueCorrupt) {
    reasons.push('The independent Stranger Critique has not finished yet.');
    fixes.push('Wait for the critique, then decide. A reel is never shown as ready before it is checked.');
  }

  const lint = isRec(run.coherenceLint) ? run.coherenceLint : null;
  if (lint && lint.allPassed !== true) {
    // Batch 18A plain copy: unverified L1 (estimated timing) is
    // named as not-checked, not as a proven mismatch.
    const unverified = Array.isArray(lint.unverifiedRules) ? lint.unverifiedRules.slice(0, 200) : [];
    const unverifiedKeys = new Set(
      unverified.filter(isRec).map((u) => `${u.sceneNumber}:${u.rule}`),
    );
    const failedRules = Array.isArray(lint.failedRules) ? lint.failedRules.slice(0, 200) : [];
    let lintReasons = 0;
    const lintScenes = Array.isArray(lint.scenes) ? lint.scenes.slice(0, 100) : [];
    for (const scene of lintScenes) {
      if (!isRec(scene) || !Array.isArray(scene.results)) continue;
      const sceneNo = Number.isInteger(scene.sceneNumber) ? scene.sceneNumber : '?';
      for (const result of scene.results.slice(0, 50)) {
        if (isRec(result) && result.passed !== true && lintReasons < 50) {
          let plain: string | null = null;
          try { plain = safeCopy(plainCoherenceReason(result as never)); } catch { plain = null; }
          reasons.push(`Scene ${sceneNo}: ${plain ?? 'coherence check failed (detail withheld).'}`);
          lintReasons += 1;
        }
      }
    }
    if (lintReasons === 0) {
      // Older/partial reports may carry failedRules without scenes.
      for (const f of failedRules.slice(0, 50)) {
        if (!isRec(f)) continue;
        const sceneNo = Number.isInteger(f.sceneNumber) ? f.sceneNumber : '?';
        reasons.push(`Scene ${sceneNo} coherence check: ${safeCopy(f.reason) ?? 'failed (detail withheld).'}`);
        lintReasons += 1;
      }
    }
    if (lintReasons === 0) {
      reasons.push('Coherence check did not pass, but its detail was corrupt/unmeasured.');
    }
    fixes.push(
      unverifiedKeys.size > 0 && unverifiedKeys.size === failedRules.length
        ? 'Re-run the speech check so voice timing is measured from the audio, or record a guided take; estimated timing cannot clear this check.'
        : 'Rework the reel so each caption matches its picture and no voice line is cut mid-sentence.',
    );
  }

  // Batch 23A script audit gate reasons (recomputed from scenes;
  // agency blocks, personal warns at the decision surface).
  let scriptGate: ReturnType<typeof scriptGateForRun> = null;
  try { scriptGate = scriptGateForRun(run, 'agency'); } catch { scriptGate = null; }
  if (scriptGate && Array.isArray(scriptGate.blockedReasons)
    && scriptGate.blockedReasons.length > 0) {
    for (const r of scriptGate.blockedReasons.slice(0, 20)) {
      reasons.push(safeCopy(r) ?? 'Script audit reason withheld (sensitive or corrupt text).');
    }
    fixes.push(
      'Rework the script so every line is shown, proved, or honest text and the final beat pays the hook promise. In personal mode this warns instead of blocking.',
    );
  }

  if (!critiqueCorrupt && critique?.verdict === 'PASS' && (!lint || lint.allPassed === true)) {
    if (!run.hookScore) {
      reasons.push('The first-3-seconds hook score has not been calculated yet.');
      fixes.push('Open the hook score panel so the score is on record before approving.');
    }
    if (!run.selectedThumbnailId) {
      reasons.push('No cover/thumbnail option is picked yet.');
      fixes.push('Pick one of the three cover options on the player, then approve.');
    }
  }

  if (gate.allowed === true && !critiqueCorrupt) {
    return {
      state: 'ready',
      headline: 'Ready for your decision',
      reasons: [],
      fixes: [
        'Approve to unlock the handover pack, or reject it. Auto-publish is off either way — you post it yourself.',
      ],
      canApprove: true,
    };
  }
  const gateReason = safeCopy(gate.reason);
  return {
    state: critique || critiqueCorrupt ? 'blocked' : 'waiting',
    headline:
      critique?.verdict === 'FAIL' && !critiqueCorrupt
        ? 'Blocked — did not pass the quality check'
        : 'Not ready to approve yet',
    reasons: reasons.length > 0 ? reasons : [gateReason ?? 'Approval is blocked.'],
    fixes,
    canApprove: false,
  };
}

// ── Provider health ──────────────────────────────────────────────────────────

export type ProviderCost = 'free' | 'paid' | 'not_stated';
export type ProviderGroupId = 'working' | 'needs_attention' | 'needs_key' | 'optional';

export interface ProviderSummary {
  total: number;
  working: number;
  workingFree: number;
  workingPaid: number;
  needsKey: number;
  needsAttention: number;
  optional: number;
  /** Working text-model seats — what generation actually depends on. */
  workingTextModels: number;
  headline: string;
  detail: string;
}

/**
 * Cost is read only from what the provider row itself says (name/note).
 * If the row does not say free or paid, we say so instead of guessing.
 */
function providerCostInner(p: Pick<ProviderProbeResult, 'name' | 'commercialNote'>): ProviderCost {
  if (!isRec(p) || !cleanText(p.name, 200) || typeof p.commercialNote !== 'string'
    || p.commercialNote.length > 1000 || sensitiveHit(p.name) || sensitiveHit(p.commercialNote)
    || studioClaimHit(p.name) || studioClaimHit(p.commercialNote)) {
    return 'not_stated';
  }
  const text = `${p.name} ${p.commercialNote}`.toLowerCase();
  // Batch 49: negation/qualification beats the word "free" —
  // "not free" and "free trial then bills" are never free.
  if (/\bnot free\b|\bno free\b|free trial|free tier ends|then (paid|bills)|trial[^.]*\bbills?\b|free for \d+ (days|months)/.test(text)) {
    return 'paid';
  }
  if (/paid provider|paid commercial|paid opt-in|\(paid|paid model|bills to your/.test(text)) {
    return 'paid';
  }
  if (/\bfree\b|zero-cost|public api|open-source/.test(text)) return 'free';
  return 'not_stated';
}

function providerCostLabelInner(cost: ProviderCost): string {
  return cost === 'free' ? 'Free' : cost === 'paid' ? 'Paid' : 'Cost not stated here';
}

/** Plain-language status. "Not connected yet" hid two different things:
 *  no key at all, vs a key that simply has not been live-tested yet. */
const PROVIDER_STATUSES = ['Working', 'Needs key', 'Not connected yet',
  'Failed', 'Unavailable', 'Fallback', 'File import only',
  'Not set — intentionally skipped'];
const verifiedDate = (p: Record<string, unknown>): string | null => {
  const v = p.lastVerifiedAt;
  if (typeof v !== 'string' || sensitiveHit(v)
    || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v)
    || Number.isNaN(Date.parse(v))) return null;
  // Batch 74: a future verification date (year 2999) is rejected,
  // never read as "Working — last verified 2999".
  if (Date.parse(v) > Date.now() + 5 * 60_000) return null;
  return v.slice(0, 10);
};
const futureVerified = (p: Record<string, unknown>): boolean => {
  const v = p.lastVerifiedAt;
  return typeof v === 'string'
    && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v)
    && Number.isFinite(Date.parse(v))
    && Date.parse(v) > Date.now() + 5 * 60_000;
};

function providerPlainStatusInner(p: ProviderProbeResult): string {
  if (!isRec(p) || !PROVIDER_STATUSES.includes(p.status as string)) {
    return 'Status unmeasured';
  }
  const date = verifiedDate(p);
  if (!date && futureVerified(p)) {
    return p.status === 'Working'
      ? 'Working — verification date unmeasured (future-dated)'
      : 'Status unmeasured';
  }
  if (date && p.verificationStale === true) {
    return `Last verified ${date} — stale, retest`;
  }
  if (p.status === 'Working' && date) {
    return `Working — last verified ${date}`;
  }
  switch (p.status) {
    case 'Working':
      return 'Working';
    case 'Needs key':
      return 'Needs a key';
    case 'Not connected yet':
      return p.configured === true ? 'Key set — not tested yet' : 'Not connected (optional)';
    case 'Failed':
      return 'Test failed';
    case 'Unavailable':
      return 'Not available in this environment';
    case 'Fallback':
      return 'Manual fallback';
    case 'File import only':
      return 'File import only';
    case 'Not set — intentionally skipped':
      return 'Skipped on purpose';
    default:
      return 'Status unmeasured';
  }
}

function providerGroupInner(p: ProviderProbeResult): ProviderGroupId {
  // Batch 49: corrupt/unknown rows need attention, never silently
  // optional; configured is exact-true only ("false" is not set).
  if (!isRec(p) || !PROVIDER_STATUSES.includes(p.status as string)) {
    return 'needs_attention';
  }
  if (p.status === 'Working') return 'working';
  if (p.status === 'Failed' || (p.status === 'Unavailable' && p.configured === true)) {
    return 'needs_attention';
  }
  if (p.status === 'Needs key' || (p.status === 'Not connected yet' && p.configured === true)) {
    return 'needs_key';
  }
  return 'optional';
}

/** Frozen (batch 49): shared label table cannot be mutated by callers. */
export const PROVIDER_GROUP_LABELS: Record<ProviderGroupId, string> = Object.freeze({
  working: 'Working now',
  needs_attention: 'Needs attention',
  needs_key: 'Needs a key or a test',
  optional: 'Optional — not needed to generate',
});

function groupProvidersInner(providers: ProviderProbeResult[]): Record<ProviderGroupId, ProviderProbeResult[]> {
  const groups: Record<ProviderGroupId, ProviderProbeResult[]> = {
    working: [],
    needs_attention: [],
    needs_key: [],
    optional: [],
  };
  if (!Array.isArray(providers)) return groups;
  for (const p of providers.slice(0, 500)) groups[providerGroup(p)].push(p);
  return groups;
}

function summarizeProvidersInner(input: ProviderProbeResult[]): ProviderSummary {
  // Batch 74: truncation past 500 is disclosed, never silent.
  const supplied = Array.isArray(input) ? input.length : 0;
  const providers = Array.isArray(input) ? input.slice(0, 500) : [];
  const groups = groupProviders(providers);
  const working = groups.working;
  const workingTextModels = working.filter((p) => isRec(p) && p.category === 'llm').length;
  const summary: ProviderSummary = {
    total: providers.length,
    working: working.length,
    workingFree: working.filter((p) => providerCost(p) === 'free').length,
    workingPaid: working.filter((p) => providerCost(p) === 'paid').length,
    needsKey: groups.needs_key.length,
    needsAttention: groups.needs_attention.length,
    optional: groups.optional.length,
    workingTextModels,
    headline: '',
    detail: '',
  };
  if (providers.length === 0) {
    summary.headline = 'Provider status has not loaded yet.';
    summary.detail = 'If this stays empty, check that the ProofCut server is running, then reload.';
    return summary;
  }
  const truncationNote = supplied > providers.length
    ? ` Only the first ${providers.length} of ${supplied} supplied providers are shown; the remaining ${supplied - providers.length} are truncated and unmeasured here.`
    : '';
  summary.headline =
    working.length > 0
      ? `${working.length} of ${providers.length} providers working (${summary.workingFree} free, ${summary.workingPaid} paid).`
      : `None of the ${providers.length} providers is confirmed working yet.`;
  summary.detail =
    (workingTextModels > 0
      ? `Generation has ${workingTextModels} working text model${workingTextModels === 1 ? '' : 's'} to use. Everything under "Optional" is a fallback or extra — a long not-connected list does not block making reels.`
      : 'No text model is confirmed working yet, so generation may fail. Add or test a free text-model key first (Groq, Cloudflare or OpenRouter), then re-check here.')
    + truncationNote;
  if (truncationNote) {
    summary.headline += ` (first ${providers.length} of ${supplied} shown)`;
  }
  return summary;
}

// ── Pacing preview (#1) ──────────────────────────────────────────────────────

export interface PacingPreview {
  sceneCount: number;
  pacingSec: number;
  totalSec: number;
  label: string;
}

/** Parse a target-length label ("15–30s", "<15s", "1–3 min") to seconds.
 * Batch 49: absurd/corrupt/sensitive labels are unmeasured (null),
 * never 99999s. */
function parseTargetLengthSecInner(label: string | null | undefined): number | null {
  if (!cleanText(label, 40) || sensitiveHit(label) || studioClaimHit(label)) return null;
  const text = label.toLowerCase().replace(/,/g, '');
  const range = text.match(/(\d+(?:\.\d+)?)\s*[–—-]\s*(\d+(?:\.\d+)?)\s*(min|s|sec)/);
  let seconds: number | null = null;
  if (range) {
    const lo = Number(range[1]);
    const hi = Number(range[2]);
    if (!(lo > 0) || hi < lo) return null;
    seconds = ((lo + hi) / 2) * (range[3] === 'min' ? 60 : 1);
  } else {
    const single = text.match(/(\d+(?:\.\d+)?)\s*(min|s|sec)/);
    if (!single) return null;
    seconds = Number(single[1]) * (single[2] === 'min' ? 60 : 1);
  }
  return fin(seconds) && seconds > 0 && seconds <= 180 ? seconds : null;
}

function pacingPreviewInner(
  pacingSec: number,
  targetLengthLabel: string | null | undefined
): PacingPreview | null {
  // Batch 49: pacing outside the generation band is unmeasured here
  // (resolveEffectivePacing clamps/discloses upstream); a sensitive
  // label is withheld from the preview copy, never echoed.
  if (!fin(pacingSec) || pacingSec < PACING_MIN_SEC || pacingSec > PACING_MAX_SEC) {
    return null;
  }
  // ONE plan function: the preview must show the generation plan
  // (planLearnedPacing, PR-A), not a second estimate from the target-length
  // label. Label midpoint gave 8 × 2.8s ≈ 22.4s while generation planned
  // 9 × 2.8s = 25.2s — the screen must not promise a different reel.
  const plan = planLearnedPacing(pacingSec);
  if (!plan) return null;
  const label = targetLengthLabel == null ? null : safeCopy(targetLengthLabel, 40);
  const labelNote = targetLengthLabel == null
    ? ''
    : label ? ` (target ${label})` : ' (target label withheld)';
  return {
    sceneCount: plan.targetSceneCount,
    pacingSec: plan.perSceneSec,
    totalSec: plan.targetTotalSec,
    label: `~${plan.targetSceneCount} scenes × ${plan.perSceneSec}s ≈ ${plan.targetTotalSec}s${labelNote} — the generation pacing plan; repairs may adjust individual scenes.`,
  };
}

// ── Generation stages (#5) ───────────────────────────────────────────────────

export const GENERATION_STAGES = Object.freeze([
  { id: 'signals', label: 'Signals & trends' },
  { id: 'script', label: 'Script & scenes' },
  { id: 'voice', label: 'Voice' },
  { id: 'checks', label: 'Picture & sound check' },
  { id: 'critique', label: 'Stranger Critique' },
].map((stage) => Object.freeze(stage))) as readonly { id: string; label: string }[];

/** Map a server stage label to a GENERATION_STAGES index (-1 = unknown). */
function generationStageIndexInner(serverStage: string | null | undefined): number {
  if (!cleanText(serverStage, 200) || sensitiveHit(serverStage) || studioClaimHit(serverStage)) return -1;
  const s = serverStage.toLowerCase();
  if (s.includes('critique') || s.includes('coherence') || s.includes('technical')) return 4;
  if (s.includes('eyes') || s.includes('inspection')) return 3;
  if (s.includes('voice') || s.includes('tts') || s.includes('re-time')) return 2;
  if (
    s.includes('orchestrator') || s.includes('script') || s.includes('council') ||
    s.includes('scene') || s.includes('recipe') || s.includes('music')
  ) return 1;
  if (s.includes('market') || s.includes('signal') || s.includes('trend') || s.includes('pipeline')) return 0;
  return -1;
}

// ── Style library cards (#9) ─────────────────────────────────────────────────

export interface StyleCard {
  id: string;
  creator: string;
  niche: string | null;
  pacingSec: number;
  cutsPerMinute: number;
  pacingLabel: string;
  captionStyle: string;
  /** Every bundled/learned style is measured from one reference video. */
  sampleLabel: string;
  sourceUrl: string | null;
  isDistilled: boolean;
}

function styleCardInner(
  style: {
    id: string;
    sourceLabel: string;
    sourceUrl?: string;
    patterns: { avgShotLengthSec: number; cutsPerMinute: number; pacing: string; captionStyle: string };
  },
  isDistilled: boolean
): StyleCard {
  // Batch 49: corrupt/sensitive style data degrades to withheld/
  // unmeasured fields; a credential URL never reaches the card.
  const rec: Record<string, unknown> = isRec(style) ? style : {};
  const patterns: Record<string, unknown> = isRec(rec.patterns) ? rec.patterns : {};
  const label = safeCopy(rec.sourceLabel, 200);
  const [creator, ...rest] = (label ?? 'Creator withheld').split(/\s+[—–-]\s+/);
  const avg = patterns.avgShotLengthSec;
  const cuts = patterns.cutsPerMinute;
  const url = rec.sourceUrl;
  return {
    id: cleanText(rec.id, 120) && !sensitiveHit(rec.id) && !studioClaimHit(rec.id) ? rec.id : 'unknown',
    creator: creator.trim() || 'Creator withheld',
    niche: rest.length > 0 ? rest.join(' — ').trim() : null,
    pacingSec: fin(avg) && avg > 0 && avg <= 60 ? avg : 0,
    cutsPerMinute: fin(cuts) && cuts >= 0 && cuts <= 600 ? cuts : 0,
    pacingLabel: safeCopy(patterns.pacing, 40) ?? 'unmeasured',
    captionStyle: safeCopy(patterns.captionStyle, 80) ?? 'unmeasured',
    sampleLabel: 'n=1 — one reference video',
    sourceUrl: cleanText(url, 500) && !credentialUrl(url) && !sensitiveHit(url) && !studioClaimHit(url) ? url : null,
    isDistilled: isDistilled === true,
  };
}

function filterStyleCardsInner(
  cards: StyleCard[],
  query: string,
  pacingBand: 'all' | 'fast' | 'medium' | 'slow'
): StyleCard[] {
  if (!Array.isArray(cards)) return [];
  if (!['all', 'fast', 'medium', 'slow'].includes(pacingBand)) return [];
  if (typeof query === 'string' && query.trim()
    && (query.length > 200 || sensitiveHit(query) || studioClaimHit(query))) return [];
  const q = typeof query === 'string' && query.length <= 200 && !sensitiveHit(query)
    ? query.trim().toLowerCase() : '';
  return cards.slice(0, 500).filter((c) => {
    if (!isRec(c)) return false;
    if ([c.creator, c.niche, c.captionStyle].some(
      (v)=>typeof v==='string' && (sensitiveHit(v) || studioClaimHit(v)))) return false;
    if (pacingBand !== 'all'
      && !(typeof c.pacingLabel === 'string' && c.pacingLabel.toLowerCase() === pacingBand)) return false;
    if (!q) return true;
    return `${typeof c.creator === 'string' ? c.creator : ''} ${typeof c.niche === 'string' ? c.niche : ''} ${typeof c.captionStyle === 'string' ? c.captionStyle : ''}`.toLowerCase().includes(q);
  });
}

// ── Approval centre assets / licence sheet (#3, #10) ─────────────────────────

export interface ApprovalAsset {
  title: string;
  role: string;
  licence: string;
  credit: string | null;
  sourceUrl: string | null;
  /** True when licence is unknown/missing — flag before commercial use. */
  licenceUnknown: boolean;
}

function buildApprovalAssetsInner(
  run: Pick<
    ReelRun,
    'scenes' | 'usedCreatorMaterialIds' | 'musicTrack' | 'audioTrackNote' | 'rapidList' | 'licensedMusicAssetId'
  >,
  materials: Array<{
    id: string; title: string; licence: string; creatorCredit: string;
    sourcePageUrl?: string; mediaUrl?: string; origin: string;
  }>
): ApprovalAsset[] {
  // Batch 49: the licence sheet fails closed. Duplicate ids never
  // last-wins a clean twin over an NC one (worst licence shown,
  // flagged); restrictive/unknown licences flag licenceUnknown;
  // credential/sensitive URLs and credits are withheld; a scene
  // referencing a missing material is listed as missing, not omitted.
  const unmeasured = (role: string): ApprovalAsset => ({
    title: 'Licence sheet unmeasured — run/material data corrupt',
    role, licence: 'licence unknown', credit: null, sourceUrl: null,
    licenceUnknown: true,
  });
  if (!isRec(run) || !Array.isArray(materials) || materials.length > 500
    || !Array.isArray(run.scenes) || run.scenes.length > 100) {
    return [unmeasured('Licence sheet')];
  }
  type Mat = Record<string, unknown>;
  const byId = new Map<string, Mat[]>();
  for (const m of materials) {
    if (!isRec(m) || !cleanText(m.id, 120) || sensitiveHit(m.id)) continue;
    const list = byId.get(m.id) ?? [];
    list.push(m);
    byId.set(m.id, list);
  }
  const assetFor = (id: string, role: string): ApprovalAsset => {
    const dups = byId.get(id);
    if (!dups || dups.length === 0) {
      return {
        title: `${role} — material missing from licence sheet`,
        role, licence: 'licence unknown', credit: null, sourceUrl: null,
        licenceUnknown: true,
      };
    }
    const licences = dups.map((m) => (cleanText(m.licence, 300) && !sensitiveHit(m.licence)
      ? m.licence : null));
    const restrictive = licences.find((l) => l !== null && restrictiveHit(l));
    const licence = restrictive ?? licences.find((l) => l !== null) ?? 'licence unknown';
    const disagree = new Set(dups.map((m) => JSON.stringify({
      t: m.title, l: m.licence, o: m.origin,
    }))).size > 1;
    const first = dups[0];
    const title = safeCopy(first.title, 300);
    const credit = first.creatorCredit == null || first.creatorCredit === ''
      ? null : safeCopy(first.creatorCredit, 120);
    const rawUrl = typeof first.sourcePageUrl === 'string' && first.sourcePageUrl
      ? first.sourcePageUrl : first.mediaUrl;
    const sourceUrl = cleanText(rawUrl, 500) && !credentialUrl(rawUrl)
      && !sensitiveHit(rawUrl) ? rawUrl : null;
    const urlWithheld = rawUrl != null && rawUrl !== '' && sourceUrl === null;
    return {
      title: title ?? 'Title withheld (sensitive or corrupt text)',
      role,
      licence,
      credit,
      sourceUrl,
      licenceUnknown: disagree || restrictive !== undefined
        || licences.some((l) => l === null) || !title || urlWithheld
        || (first.creatorCredit != null && first.creatorCredit !== '' && credit === null),
    };
  };
  const seen = new Set<string>();
  const assets: ApprovalAsset[] = [];
  const push = (a: ApprovalAsset, key: string) => {
    if (seen.has(key)) return;
    seen.add(key);
    assets.push(a);
  };
  const sceneNo = (v: unknown) => (Number.isInteger(v)
    && (v as number) >= 1 && (v as number) <= 1000 ? (v as number) : '?');
  for (const scene of run.scenes) {
    if (!isRec(scene)) { push(unmeasured('Scene visual'), `corrupt-scene-${assets.length}`); continue; }
    const role = `Scene ${sceneNo(scene.sceneNumber)} visual`;
    if (typeof scene.visualAssetId === 'string' && scene.visualAssetId) {
      push(assetFor(scene.visualAssetId, role), scene.visualAssetId);
    } else if (scene.visualAssetId != null && scene.visualAssetId !== '') {
      push({ ...unmeasured(role), title: `${role} — asset reference corrupt` },
        `corrupt-ref-${sceneNo(scene.sceneNumber)}`);
    } else if (scene.fallbackRung === 'text_card' || scene.visualIntent === 'textCard') {
      push(
        {
          title: `Scene ${sceneNo(scene.sceneNumber)} text card (no footage)`,
          role,
          licence: 'No third-party footage',
          credit: null,
          sourceUrl: null,
          licenceUnknown: false,
        },
        `text-card-${sceneNo(scene.sceneNumber)}`
      );
    }
  }
  const points = isRec(run.rapidList) && Array.isArray(run.rapidList.points)
    ? run.rapidList.points.slice(0, 100) : [];
  for (const point of points) {
    if (!isRec(point)) continue;
    const role = `Rapid-list point ${sceneNo(point.index)} card`;
    if (typeof point.cardAssetId === 'string' && point.cardAssetId) {
      push(assetFor(point.cardAssetId, role), point.cardAssetId);
    } else if (point.cardAssetId != null && point.cardAssetId !== '') {
      push({ ...unmeasured(role), title: `${role} — asset reference corrupt` },
        `corrupt-card-${sceneNo(point.index)}`);
    }
  }
  let claimed: string[] = [];
  try {
    claimed = sanitizedClaimedCreatorMaterialIds(
      run.usedCreatorMaterialIds, materials as never);
  } catch { claimed = []; }
  for (const id of Array.isArray(claimed) ? claimed.slice(0, 100) : []) {
    if (typeof id === 'string' && id) push(assetFor(id, 'Creator material'), id);
  }
  if (!run.musicTrack && run.licensedMusicAssetId) {
    if (typeof run.licensedMusicAssetId === 'string') {
      push(assetFor(run.licensedMusicAssetId, 'Music'), run.licensedMusicAssetId);
    } else {
      push({ ...unmeasured('Music'), title: 'Music — asset reference corrupt' }, 'corrupt-music-ref');
    }
  }
  if (run.musicTrack) {
    const track = isRec(run.musicTrack) ? run.musicTrack : null;
    if (!track) {
      push(unmeasured('Music'), 'music-track');
    } else {
      const licence = cleanText(track.licence, 300) && !sensitiveHit(track.licence)
        ? track.licence : 'licence unknown';
      const title = safeCopy(track.title, 300);
      const credit = track.creatorCredit == null || track.creatorCredit === ''
        ? null : safeCopy(track.creatorCredit, 120);
      push(
        {
          title: title ?? 'Title withheld (sensitive or corrupt text)',
          role: 'Music',
          licence,
          credit,
          sourceUrl: null,
          licenceUnknown: restrictiveHit(licence) || !title
            || (track.creatorCredit != null && track.creatorCredit !== '' && credit === null),
        },
        'music-track'
      );
    }
  }
  return assets;
}

// ── Free provider setup (#4) ─────────────────────────────────────────────────
// Signup links + secret names from FREE_PROVIDERS.md research (8 Dec 2026).
// Only seats with a verified free route get a setup hint; paid seats don't.

export interface ProviderSetupHint {
  signupUrl: string;
  signupLabel: string;
  secretNames: string[];
  note: string;
}

const FREE_SETUP: Record<string, ProviderSetupHint> = Object.freeze({
  groq: {
    signupUrl: 'https://console.groq.com',
    signupLabel: 'Create a free Groq key',
    secretNames: ['GROQ_API_KEY'],
    note: 'Free tier. Add the secret in AI Studio Secrets (or server .env), then Test.',
  },
  cloudflare: {
    signupUrl: 'https://dash.cloudflare.com',
    signupLabel: 'Open Cloudflare (Workers AI)',
    secretNames: ['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID'],
    note: 'Free tier. Needs BOTH secrets — token and account id — then Test.',
  },
  openrouter: {
    signupUrl: 'https://openrouter.ai',
    signupLabel: 'Create an OpenRouter key',
    secretNames: ['OPENROUTER_API_KEY'],
    note: 'Free-model router seat. Add the secret, then Test.',
  },
  'gemini-tts': {
    signupUrl: 'https://aistudio.google.com',
    signupLabel: 'Get a Gemini key in AI Studio',
    secretNames: ['GEMINI_API_KEY'],
    note: 'Free tier has daily quotas; Flash-Lite seats stretch it further.',
  },
});
for (const hint of Object.values(FREE_SETUP)) {
  Object.freeze(hint.secretNames);
  Object.freeze(hint);
}

function providerSetupHintInner(p: Pick<ProviderProbeResult, 'id' | 'status'>): ProviderSetupHint | null {
  if (!isRec(p) || !cleanText(p.id, 60)
    || !PROVIDER_STATUSES.includes(p.status as string)
    || p.status === 'Working') return null;
  const hint = FREE_SETUP[p.id];
  // Batch 49: return a copy — callers can never mutate the shared
  // hint (e.g. push into secretNames) for the next caller.
  return hint ? { ...hint, secretNames: [...hint.secretNames] } : null;
}

// Batch 74: getter/proxy input fails closed, never throws.
// Approval gate untouched: fallbacks can only block/withhold.
export function resolveEffectivePacing(...args: Parameters<typeof resolveEffectivePacingInner>): ReturnType<typeof resolveEffectivePacingInner> {
  try { return resolveEffectivePacingInner(...args); } catch { return { seconds: 3.5, source: 'theme', sourceLabel: 'default (unmeasured)', detail: 'Pacing unmeasured: corrupt/unreadable input, so a disclosed 3.5s default per scene will apply.', themeSeconds: null, clamped: false }; }
}
export function generateButtonState(...args: Parameters<typeof generateButtonStateInner>): ReturnType<typeof generateButtonStateInner> {
  try { return generateButtonStateInner(...args); } catch { return { disabled: true, label: 'Make my reel draft', hint: 'Generate state is unmeasured (corrupt/unreadable input), so generation stays disabled.' }; }
}
export function describeApprovalState(...args: Parameters<typeof describeApprovalStateInner>): ReturnType<typeof describeApprovalStateInner> {
  try { return describeApprovalStateInner(...args); } catch { return { state: 'blocked', headline: 'Approval state unmeasured', reasons: ['Run data was corrupt/unreadable, so approval cannot be judged.'], fixes: ['Reload the run; a reel is never shown as ready from corrupt data.'], canApprove: false }; }
}
export function providerCost(...args: Parameters<typeof providerCostInner>): ReturnType<typeof providerCostInner> {
  try { return providerCostInner(...args); } catch { return 'not_stated'; }
}
export function providerCostLabel(...args: Parameters<typeof providerCostLabelInner>): ReturnType<typeof providerCostLabelInner> {
  try { return providerCostLabelInner(...args); } catch { return 'Cost not stated here'; }
}
export function providerPlainStatus(...args: Parameters<typeof providerPlainStatusInner>): ReturnType<typeof providerPlainStatusInner> {
  try { return providerPlainStatusInner(...args); } catch { return 'Status unmeasured'; }
}
export function providerGroup(...args: Parameters<typeof providerGroupInner>): ReturnType<typeof providerGroupInner> {
  try { return providerGroupInner(...args); } catch { return 'needs_attention'; }
}
export function groupProviders(...args: Parameters<typeof groupProvidersInner>): ReturnType<typeof groupProvidersInner> {
  try { return groupProvidersInner(...args); } catch { return { working: [], needs_attention: [], needs_key: [], optional: [] }; }
}
export function summarizeProviders(...args: Parameters<typeof summarizeProvidersInner>): ReturnType<typeof summarizeProvidersInner> {
  try { return summarizeProvidersInner(...args); } catch { return { total: 0, working: 0, workingFree: 0, workingPaid: 0, needsKey: 0, needsAttention: 0, optional: 0, workingTextModels: 0, headline: 'Provider status is unmeasured.', detail: 'Provider input was corrupt/unreadable; reload before generating.' }; }
}
export function parseTargetLengthSec(...args: Parameters<typeof parseTargetLengthSecInner>): ReturnType<typeof parseTargetLengthSecInner> {
  try { return parseTargetLengthSecInner(...args); } catch { return null; }
}
export function pacingPreview(...args: Parameters<typeof pacingPreviewInner>): ReturnType<typeof pacingPreviewInner> {
  try { return pacingPreviewInner(...args); } catch { return null; }
}
export function generationStageIndex(...args: Parameters<typeof generationStageIndexInner>): ReturnType<typeof generationStageIndexInner> {
  try { return generationStageIndexInner(...args); } catch { return -1; }
}
export function styleCard(...args: Parameters<typeof styleCardInner>): ReturnType<typeof styleCardInner> {
  try { return styleCardInner(...args); } catch { return { id: 'unknown', creator: 'Creator withheld', niche: null, pacingSec: 0, cutsPerMinute: 0, pacingLabel: 'unmeasured', captionStyle: 'unmeasured', sampleLabel: 'n=1 — one reference video', sourceUrl: null, isDistilled: false }; }
}
export function filterStyleCards(...args: Parameters<typeof filterStyleCardsInner>): ReturnType<typeof filterStyleCardsInner> {
  try { return filterStyleCardsInner(...args); } catch { return []; }
}
export function buildApprovalAssets(...args: Parameters<typeof buildApprovalAssetsInner>): ReturnType<typeof buildApprovalAssetsInner> {
  try { return buildApprovalAssetsInner(...args); } catch { return [{ title: 'Licence sheet unmeasured — run/material data corrupt', role: 'Licence sheet', licence: 'licence unknown', credit: null, sourceUrl: null, licenceUnknown: true }]; }
}
export function providerSetupHint(...args: Parameters<typeof providerSetupHintInner>): ReturnType<typeof providerSetupHintInner> {
  try { return providerSetupHintInner(...args); } catch { return null; }
}
