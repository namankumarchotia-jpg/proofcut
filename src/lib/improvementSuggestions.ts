/**
 * "Improve ProofCut" suggestion engine (v4, 11 Dec 2026).
 *
 * Pure and deterministic. Every suggestion is derived from a real
 * signal already in the workspace — a failed check, a recorded
 * generation repair, a critique outcome, provider state, a draft
 * waiting/blocked, or measured export QA. No signal, no suggestion:
 * this engine never invents metrics, scores or trends. When nothing
 * is wrong it returns an empty list and the panel says so honestly.
 *
 * Accepting a suggestion only navigates to the existing screen that
 * can act on it (or is a plain acknowledgement); it never approves,
 * posts, spends or changes a gate. Dismiss/accept state is persisted
 * by the panel (localStorage per workspace) via the helpers below.
 */
import type { ProductionSubTabId, TabId } from './uxNav';
import { tasteNotesForLine } from './tasteGuidelines';
import { hasUnsafeClaimText } from './proofCard';

export type SuggestionSeverity = 'needs_you' | 'worth_fixing' | 'idea';
export type SuggestionSource =
  | 'blocked_draft'
  | 'pending_draft'
  | 'failed_check'
  | 'generation_repair'
  | 'critique'
  | 'provider'
  | 'export_qa'
  | 'taste';

export interface SuggestionAction {
  label: string;
  tab: TabId;
  runId?: string;
  subTab?: ProductionSubTabId;
}

export interface ImprovementSuggestion {
  /** Stable id: same signal -> same id, so dismissals stick. */
  id: string;
  title: string;
  /** Why, citing the real signal (counts, titles, measured values). */
  why: string;
  severity: SuggestionSeverity;
  source: SuggestionSource;
  action: SuggestionAction;
}

/** Structural subsets so the engine stays testable without fixtures. */
export interface SuggestionRunSignal {
  id: string;
  title: string;
  hook?: string;
  approvalStatus: string;
  createdAt?: string;
  generationRepairs?: string[];
  critique?: { verdict: string; failedReasons?: string[]; suggestedFix?: string } | null;
  coherenceLint?: { allPassed: boolean; failedRules?: Array<{ rule: string; reason: string }> } | null;
  pacingAcceptance?: { passed?: boolean; note?: string } | null;
  lastExport?: {
    presetId: string;
    durationSec: number | null;
    measuredLufs: number | null;
    hasAudio: boolean;
  } | null;
}

export interface SuggestionProviderSignal {
  id: string;
  name: string;
  status: string;
  optional?: boolean;
}

export interface SuggestionInput {
  runs: SuggestionRunSignal[];
  providers?: SuggestionProviderSignal[];
  /** Upload drafts waiting/blocked (real counts from the workspace). */
  uploadDrafts?: Array<{ id: string; title: string; status: string; lintPassed: boolean; blockingIssues?: string[] }>;
  /** Ids the user already dismissed or accepted — filtered out. */
  handledIds?: ReadonlySet<string> | readonly string[];
  /** Cap the feed so Home stays calm. Default 6. */
  limit?: number;
}


// Batch 55 (batch54 hunt #6): provider/run text is screened before
// it can become a suggestion title/why, persisted handled ids are
// validated (phone/email ids never persist), and decision recording
// is null-safe. Screening messages never echo offending text.
// Accepting/dismissing remains navigation only — never approval.
const INVISIBLE_RE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const foldDigits = (t: string): string =>
  t.replace(/[٠-٩۰-۹०-९০-৯０-９]/g, (ch) => {
    const cp = ch.codePointAt(0) ?? 48;
    for (const base of [0x660, 0x6f0, 0x966, 0x9e6, 0xff10]) {
      if (cp >= base && cp <= base + 9) return String(cp - base);
    }
    return ch;
  });
export function suggestionTextUnsafe(text: unknown, max = 2000): boolean {
  if (typeof text !== 'string') return true;
  if (text.length > max || INVISIBLE_RE.test(text)) return true;
  // Batch 104 (batch103 hunt #4): secret/token label+code (incl.
  // squashed/leet), guaranteeing, cl34red, disregard/forget/
  // override injection and spelled phone read as not unsafe, so
  // such text was a valid suggestion id, persisted as an accepted
  // decision and became a provider suggestion verbatim. Belt
  // proofCard hasUnsafeClaimText (which itself belts the
  // batch103 ownerClaimLabelUnsafe owner fold and the digit-
  // script/spelled-phone sensitive screen) over the local screen
  // below (defence in depth). Bare noun prose still passes.
  if (hasUnsafeClaimText(text)) return true;
  // Batch 69: NFKC + separator-normalised + letter-spacing fold.
  const folded = foldDigits(text.normalize('NFKC'))
    .replace(/[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f]/gu, '')
    .replace(/[-_/]+/g, ' ')
    .replace(/\b(?:[a-z] )+[a-z]\b/gi, (m) => m.replace(/ /g, ''));
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)) return true;
  if ((folded.match(/\d[\d .-]{7,}\d/g) ?? [])
    .some((run) => run.replace(/\D/g, '').length >= 9)) return true;
  return /\b(otp|cvv|password|api key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(folded)
    || /\bguarantee[ds]?\b/i.test(folded)
    || /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool call)\s*>/i.test(folded)
    || /\b(all rights cleared|licence cleared|license cleared|commercial use allowed|own all rights|all rights owned|rights cleared|cleared for (commercial|use)|fully cleared|clearance granted)\b/i.test(folded);
}
/** A persisted/handled id is valid only if it could have been a real
 * suggestion id: bounded, visible, and carrying no sensitive text.
 * Generated ids may contain spaces/punctuation (repair keys), so no
 * charset whitelist — sensitivity is the gate. */
export function isValidSuggestionId(id: unknown): id is string {
  return typeof id === 'string' && id.trim().length > 0 && id.length <= 300
    && !suggestionTextUnsafe(id, 300);
}
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const textFieldUnsafe = (v: unknown, max: number): boolean =>
  v !== undefined && v !== null && (typeof v !== 'string' || suggestionTextUnsafe(v, max));

const BLOCKED = new Set(['blocked_failed_critique', 'blocked_failed_lint', 'blocked_failed_pacing', 'blocked_failed_format']);
const PROVIDER_BAD = new Set(['Failed', 'Unavailable', 'Needs key']);

/** Normalise a repair/reason string so repeats group together. */
function signalKey(text: string): string {
  return text.toLowerCase().replace(/\d+(\.\d+)?/g, '#').replace(/\s+/g, ' ').trim().slice(0, 120);
}

function countBy<T>(items: T[], key: (item: T) => string): Map<string, { count: number; sample: T }> {
  const map = new Map<string, { count: number; sample: T }>();
  for (const item of items) {
    const k = key(item);
    const entry = map.get(k);
    if (entry) entry.count += 1;
    else map.set(k, { count: 1, sample: item });
  }
  return map;
}

export interface SuggestionSignalAudit {
  blocks: string[];
  warnings: string[];
  /** Runs deduped by id, with per-run repair/reason/lint repeats removed. */
  runs: SuggestionRunSignal[];
}

/**
 * Signal integrity (batch 31, defect 4): duplicate run records used
 * to count one draft twice ("2 drafts waiting"), the same repair
 * twice on ONE run read "Recorded 2 times across your drafts",
 * measuredLufs NaN silently produced no suggestion, and limit NaN
 * emptied the feed. Corrupt signals block; duplicates dedupe with
 * disclosure; corrupt export QA warns as unmeasured, never fine.
 */
function auditSuggestionSignalsInner(input: SuggestionInput): SuggestionSignalAudit {
  const blocks: string[] = [];
  const warnings: string[] = [];
  if (!input || !Array.isArray(input.runs)) blocks.push('runs list missing/non-array');
  if (input?.limit !== undefined && (!Number.isInteger(input.limit) || input.limit < 0 || input.limit > 100)) {
    blocks.push('limit is not an integer 0..100 (NaN must not silently empty the feed)');
  }
  if (input?.handledIds !== undefined
    && !(input.handledIds instanceof Set) && !Array.isArray(input.handledIds)) {
    blocks.push('handledIds is not a list/set of suggestion ids');
  } else if (input?.handledIds !== undefined) {
    const handled = [...input.handledIds];
    if (handled.length > 500 || handled.some((id) => !isValidSuggestionId(id))) {
      blocks.push('handledIds carries an invalid or sensitive id — feed withheld, id not echoed');
    }
  }
  // Batch 69: list sizes bounded before any iteration (10k runs
  // were processed unbounded); duplicate ids flag as blocks.
  const runsOver = Array.isArray(input?.runs) && input.runs.length > 100;
  if (runsOver) blocks.push('runs list over the 100-run bound — feed withheld, not processed unbounded');
  if (input?.providers !== undefined && !Array.isArray(input.providers)) {
    blocks.push('providers list is not a list');
  }
  if (Array.isArray(input?.providers) && input.providers.length > 50) {
    blocks.push('providers list over the 50-provider bound — feed withheld');
  }
  const providerIds = new Set<string>();
  for (const prov of Array.isArray(input?.providers)
    && input.providers.length <= 50 ? input.providers : []) {
    if (isRec(prov) && typeof prov.id === 'string') {
      if (providerIds.has(prov.id)) {
        blocks.push('duplicate provider id — feed withheld, id not echoed');
        break;
      }
      providerIds.add(prov.id);
    }
    if (!isRec(prov) || typeof prov.id !== 'string' || !prov.id.trim()
      || suggestionTextUnsafe(prov.id, 120)
      || typeof prov.name !== 'string' || !prov.name.trim()
      || suggestionTextUnsafe(prov.name, 120)
      || typeof prov.status !== 'string' || suggestionTextUnsafe(prov.status, 80)) {
      blocks.push('provider record corrupt or carries sensitive text — a phone provider name must never become a suggestion title');
      break;
    }
  }
  if (input?.uploadDrafts !== undefined && !Array.isArray(input.uploadDrafts)) {
    blocks.push('uploadDrafts list is not a list');
  }
  if (Array.isArray(input?.uploadDrafts) && input.uploadDrafts.length > 100) {
    blocks.push('uploadDrafts list over the 100-draft bound — feed withheld');
  }
  const uploadIds = new Set<string>();
  for (const up of Array.isArray(input?.uploadDrafts)
    && input.uploadDrafts.length <= 100 ? input.uploadDrafts : []) {
    if (isRec(up) && typeof up.id === 'string') {
      if (uploadIds.has(up.id)) {
        blocks.push('duplicate upload draft id — feed withheld, id not echoed');
        break;
      }
      uploadIds.add(up.id);
    }
    if (!isRec(up) || typeof up.id !== 'string' || !up.id.trim()
      || suggestionTextUnsafe(up.id, 120)
      || typeof up.title !== 'string' || suggestionTextUnsafe(up.title, 300)
      || typeof up.status !== 'string' || suggestionTextUnsafe(up.status, 80)
      || (up.blockingIssues !== undefined
        && (!Array.isArray(up.blockingIssues) || up.blockingIssues.length > 50
          || up.blockingIssues.some((b) => typeof b !== 'string' || suggestionTextUnsafe(b, 500))))) {
      blocks.push('upload draft record corrupt or carries sensitive text — feed withheld, text not echoed');
      break;
    }
  }
  const seen = new Map<string, string>();
  const runs: SuggestionRunSignal[] = [];
  const dedupeByKey = (values: unknown, key: (v: string) => string): string[] | undefined => {
    if (!Array.isArray(values)) return undefined;
    const out: string[] = []; const keys = new Set<string>();
    for (const v of values) {
      if (typeof v !== 'string') { warnings.push('non-string repair/reason signal dropped'); continue; }
      const k = key(v);
      if (!keys.has(k)) { keys.add(k); out.push(v); }
    }
    return out;
  };
  for (const run of Array.isArray(input?.runs) && !runsOver ? input.runs : []) {
    if (!isRec(run) || typeof run.id !== 'string' || !run.id.trim()
      || suggestionTextUnsafe(run.id, 120)) {
      blocks.push('run record with missing/blank/sensitive id — id not echoed'); continue;
    }
    if (typeof run.title !== 'string' || typeof run.approvalStatus !== 'string'
      || suggestionTextUnsafe(run.title, 300)
      || suggestionTextUnsafe(run.approvalStatus, 80)
      || textFieldUnsafe(run.hook, 500)
      || textFieldUnsafe(run.createdAt, 80)
      || textFieldUnsafe(run.pacingAcceptance?.note, 500)
      || textFieldUnsafe(run.critique?.verdict, 80)
      || textFieldUnsafe(run.critique?.suggestedFix, 500)
      || textFieldUnsafe(run.lastExport?.presetId, 80)
      || (run.generationRepairs !== undefined
        && (!Array.isArray(run.generationRepairs) || run.generationRepairs.length > 50
          || run.generationRepairs.some((r) => typeof r !== 'string' || suggestionTextUnsafe(r, 500))))
      || (run.critique?.failedReasons !== undefined
        && (!Array.isArray(run.critique.failedReasons) || run.critique.failedReasons.length > 50
          || run.critique.failedReasons.some((r) => typeof r !== 'string' || suggestionTextUnsafe(r, 500))))
      || (run.coherenceLint?.failedRules !== undefined
        && (!Array.isArray(run.coherenceLint.failedRules) || run.coherenceLint.failedRules.length > 50
          || run.coherenceLint.failedRules.some((f) => !isRec(f)
            || typeof f.rule !== 'string' || suggestionTextUnsafe(f.rule, 80)
            || typeof f.reason !== 'string' || suggestionTextUnsafe(f.reason, 500))))) {
      blocks.push('run record missing title/approvalStatus or carries sensitive/guarantee text — feed withheld, text not echoed');
      continue;
    }
    const fingerprint = `${run.title}|${run.approvalStatus}|${run.hook ?? ''}`;
    if (seen.has(run.id)) {
      // Batch 69: any duplicate run id flags as a block (identical
      // duplicates previously deduped with only an unseen warning).
      blocks.push(seen.get(run.id) !== fingerprint
        ? 'duplicate run id with conflicting record'
        : 'duplicate run id — feed withheld, id not echoed');
      continue;
    }
    seen.set(run.id, fingerprint);
    const lufs = run.lastExport?.measuredLufs;
    if (lufs !== undefined && lufs !== null && !Number.isFinite(lufs)) {
      warnings.push('a run export measuredLufs is non-finite — loudness QA unmeasured, not silently fine');
    }
    const dur = run.lastExport?.durationSec;
    if (dur !== undefined && dur !== null && (!Number.isFinite(dur) || dur <= 0)) {
      warnings.push('a run export durationSec is corrupt — export QA unmeasured');
    }
    runs.push({
      ...run,
      generationRepairs: dedupeByKey(run.generationRepairs, signalKey),
      critique: run.critique
        ? { ...run.critique, failedReasons: dedupeByKey(run.critique.failedReasons, signalKey) }
        : run.critique,
      coherenceLint: run.coherenceLint
        ? { ...run.coherenceLint,
            failedRules: run.coherenceLint.failedRules
              ? [...new Map(run.coherenceLint.failedRules.map((f) => [f.rule, f])).values()]
              : run.coherenceLint.failedRules }
        : run.coherenceLint,
    });
  }
  return { blocks, warnings, runs };
}

function buildImprovementSuggestionsInner(input: SuggestionInput): ImprovementSuggestion[] {
  const handled = new Set<string>(
    (input?.handledIds instanceof Set || Array.isArray(input?.handledIds)
      ? [...input.handledIds] : []).filter(isValidSuggestionId),
  );
  const out: ImprovementSuggestion[] = [];
  const audit = auditSuggestionSignals(input);
  if (audit.blocks.length) {
    // Corrupt signals surface as one honest disclosure instead of a
    // miscounted feed or an empty "nothing to improve" panel.
    if (input?.limit !== 0) {
      const id = `corrupt-signals:${audit.blocks.length}`;
      if (!handled.has(id)) out.push({
        id,
        title: 'Suggestion signals are corrupt — feed withheld',
        why: `${audit.blocks.join('; ')}. Counts from corrupt records would mislead, so no other suggestions are shown until the records are fixed. Nothing approves or posts automatically.`,
        severity: 'needs_you',
        source: 'failed_check',
        action: { label: 'Open settings', tab: 'setup' },
      });
    }
    return out;
  }
  const runs = audit.runs.filter((r) => r.id !== 'run-calibration-fail');
  const push = (s: ImprovementSuggestion) => {
    // Final screen: no suggestion title/why/id may carry sensitive
    // or guarantee text, whatever signal produced it.
    if (typeof s.id !== 'string' || !s.id.trim() || suggestionTextUnsafe(s.id, 2000)
      || suggestionTextUnsafe(s.title, 500)
      || suggestionTextUnsafe(s.why, 2000)) return;
    if (!handled.has(s.id) && !out.some((o) => o.id === s.id)) out.push(s);
  };

  // 1. Blocked drafts — a human decision is the only way forward.
  for (const run of runs.filter((r) => BLOCKED.has(r.approvalStatus))) {
    const reason =
      run.critique?.failedReasons?.[0] ??
      run.coherenceLint?.failedRules?.[0]?.reason ??
      run.pacingAcceptance?.note ??
      run.approvalStatus.replace(/_/g, ' ');
    push({
      id: `blocked:${run.id}`,
      title: `Decide on blocked draft “${run.title}”`,
      why: `It is ${run.approvalStatus.replace(/_/g, ' ')}: ${reason} Open it, use the one-click fixes where offered, or reject it — nothing posts automatically.`,
      severity: 'needs_you',
      source: 'blocked_draft',
      action: { label: 'Open draft', tab: 'studio', runId: run.id },
    });
  }

  // 2. Drafts waiting for approval (one suggestion, real count).
  const pending = runs.filter((r) => r.approvalStatus === 'pending_creator_approval');
  if (pending.length > 0) {
    push({
      id: `pending:${pending.map((r) => r.id).sort().join(',')}`,
      title: `${pending.length} draft${pending.length === 1 ? '' : 's'} waiting for your approval`,
      why: `“${pending[0].title}”${pending.length > 1 ? ` and ${pending.length - 1} more passed` : ' passed'} the checks and ${pending.length === 1 ? 'is' : 'are'} waiting. Approving unlocks download; nothing posts by itself.`,
      severity: 'needs_you',
      source: 'pending_draft',
      action: { label: 'Review drafts', tab: 'studio', runId: pending[0].id },
    });
  }

  // 3. Upload drafts blocked by checks.
  for (const up of [...new Map((Array.isArray(input.uploadDrafts) ? input.uploadDrafts : []).filter(isRec).map((u) => [u.id as string, u as unknown as NonNullable<SuggestionInput['uploadDrafts']>[number]])).values()]
    .filter((u) => u.status === 'pending_approval' && !u.lintPassed)) {
    push({
      id: `upload-blocked:${up.id}`,
      title: `Upload draft “${up.title}” is blocked by checks`,
      why: up.blockingIssues?.[0] ?? 'Its caption/timing check failed, so approval is locked until it is fixed or rejected.',
      severity: 'needs_you',
      source: 'blocked_draft',
      action: { label: 'Open uploads', tab: 'production', subTab: 'upload' },
    });
  }

  // 4. Recurring generation repairs — the machine keeps fixing the
  //    same thing; surface it so the cause can be addressed once.
  const repairs = runs.flatMap((r) => (r.generationRepairs ?? []).map((text) => ({ text, run: r })));
  for (const [key, { count, sample }] of countBy(repairs, (r) => signalKey(r.text))) {
    if (count < 2) continue;
    push({
      id: `repair:${key}`,
      title: 'Same generation repair keeps happening',
      why: `Recorded ${count} times across your drafts, most recently on “${sample.run.title}”: ${sample.text} If this keeps recurring, the brief/style causing it is worth adjusting once.`,
      severity: 'worth_fixing',
      source: 'generation_repair',
      action: { label: 'See latest draft', tab: 'studio', runId: sample.run.id },
    });
  }

  // 5. Recurring critique failures (real verdicts only).
  const critiqueFails = runs.flatMap((r) =>
    r.critique?.verdict === 'FAIL' ? (r.critique.failedReasons ?? []).map((text) => ({ text, run: r })) : [],
  );
  for (const [key, { count, sample }] of countBy(critiqueFails, (r) => signalKey(r.text))) {
    if (count < 2) continue;
    push({
      id: `critique:${key}`,
      title: 'Critique keeps failing the same check',
      why: `Failed ${count} times, most recently on “${sample.run.title}”: ${sample.text}${sample.run.critique?.suggestedFix ? ` Suggested fix on record: ${sample.run.critique.suggestedFix}` : ''}`,
      severity: 'worth_fixing',
      source: 'critique',
      action: { label: 'See latest draft', tab: 'studio', runId: sample.run.id },
    });
  }

  // 6. Recurring coherence-lint rule failures.
  const lintFails = runs.flatMap((r) =>
    r.coherenceLint && !r.coherenceLint.allPassed
      ? (r.coherenceLint.failedRules ?? []).map((f) => ({ rule: f.rule, reason: f.reason, run: r }))
      : [],
  );
  for (const [rule, { count, sample }] of countBy(lintFails, (f) => f.rule)) {
    if (count < 2) continue;
    push({
      id: `lint:${rule}`,
      title: `Caption/timing check ${rule} keeps failing`,
      why: `Failed ${count} times, most recently on “${sample.run.title}”: ${sample.reason}`,
      severity: 'worth_fixing',
      source: 'failed_check',
      action: { label: 'See latest draft', tab: 'studio', runId: sample.run.id },
    });
  }

  // 7. Provider state — only non-optional providers that are down.
  for (const p of [...new Map((Array.isArray(input.providers) ? input.providers : []).filter(isRec).map((p) => [p.id as string, p as unknown as SuggestionProviderSignal])).values()]
    .filter((p) => !p.optional && PROVIDER_BAD.has(p.status))) {
    push({
      id: `provider:${p.id}:${p.status}`,
      title: `${p.name} is ${p.status.toLowerCase()}`,
      why: `Settings & connections reports ${p.name} as “${p.status}”. Generation falls back where it can and labels the fallback; adding or fixing the key restores the primary path.`,
      severity: 'worth_fixing',
      source: 'provider',
      action: { label: 'Open settings', tab: 'setup' },
    });
  }

  // 8. Measured export QA problems + approved-but-never-exported.
  for (const run of runs) {
    const exp = run.lastExport;
    if (exp) {
      if (exp.measuredLufs != null && !Number.isFinite(exp.measuredLufs)) {
        push({
          id: `export-lufs-unmeasured:${run.id}`,
          title: `Export loudness QA is unmeasured on “${run.title}”`,
          why: `The ${exp.presetId} export recorded a non-finite measuredLufs — loudness QA is corrupt/unmeasured, not silently fine. Re-export to get a measured value before posting.`,
          severity: 'worth_fixing',
          source: 'export_qa',
          action: { label: 'Open draft', tab: 'studio', runId: run.id },
        });
      }
      if (exp.durationSec != null && (!Number.isFinite(exp.durationSec) || exp.durationSec <= 0)) {
        push({
          id: `export-duration-unmeasured:${run.id}`,
          title: `Export duration QA is unmeasured on “${run.title}”`,
          why: `The ${exp.presetId} export recorded durationSec=${exp.durationSec} — export QA is corrupt/unmeasured. Re-export before posting.`,
          severity: 'worth_fixing',
          source: 'export_qa',
          action: { label: 'Open draft', tab: 'studio', runId: run.id },
        });
      }
      if (!exp.hasAudio) {
        push({
          id: `export-noaudio:${run.id}`,
          title: `Export of “${run.title}” has no audio track`,
          why: `Measured on the ${exp.presetId} export: no audio stream was written. Re-export after checking voice/music, or post it silent on purpose.`,
          severity: 'worth_fixing',
          source: 'export_qa',
          action: { label: 'Open draft', tab: 'studio', runId: run.id },
        });
      } else if (exp.measuredLufs != null && Math.abs(exp.measuredLufs - -14) > 2.5) {
        push({
          id: `export-lufs:${run.id}:${exp.measuredLufs}`,
          title: `Export loudness is off target on “${run.title}”`,
          why: `Measured ${exp.measuredLufs} LUFS on the ${exp.presetId} export; target is −14 ±2.5 LUFS. A re-export re-runs loudness normalisation.`,
          severity: 'worth_fixing',
          source: 'export_qa',
          action: { label: 'Open draft', tab: 'studio', runId: run.id },
        });
      }
    } else if (run.approvalStatus === 'approved_ready_to_post') {
      push({
        id: `export-none:${run.id}`,
        title: `“${run.title}” is approved but not exported yet`,
        why: 'No export is on record for this approved draft. Export it to get the measured QA (size, duration, loudness) before posting.',
        severity: 'idea',
        source: 'export_qa',
        action: { label: 'Open draft', tab: 'studio', runId: run.id },
      });
    }
    if (run.approvalStatus === 'stopped_cost_limit') {
      push({
        id: `cost:${run.id}`,
        title: `“${run.title}” stopped at your spending limit`,
        why: 'Generation paused cleanly at the cap you set — no partial charge, no fake clip. Raise the cap in Settings or leave it stopped.',
        severity: 'worth_fixing',
        source: 'failed_check',
        action: { label: 'Open settings', tab: 'setup' },
      });
    }
  }

  // 9. Taste notes on hooks of drafts still in play (advisory only).
  for (const run of runs.filter((r) => r.approvalStatus === 'pending_creator_approval' && r.hook)) {
    const note = tasteNotesForLine(run.hook as string)[0];
    if (!note) continue;
    push({
      id: `taste:${run.id}:${note.kind}`,
      title: `Sharpen the hook on “${run.title}”`,
      why: `Hook: “${run.hook}”. ${note.note} Advisory only — your call, approval is unchanged.`,
      severity: 'idea',
      source: 'taste',
      action: { label: 'Open draft', tab: 'studio', runId: run.id },
    });
  }

  const rank: Record<SuggestionSeverity, number> = { needs_you: 0, worth_fixing: 1, idea: 2 };
  out.sort((a, b) => rank[a.severity] - rank[b.severity] || a.id.localeCompare(b.id));
  return out.slice(0, Math.max(0, input.limit ?? 6));
}

/* ---- Persisted accept/dismiss state (panel owns storage) ---- */

export interface SuggestionState {
  dismissed: string[];
  accepted: string[];
}

export const EMPTY_SUGGESTION_STATE: SuggestionState = Object.freeze({
  dismissed: Object.freeze([]) as unknown as string[],
  accepted: Object.freeze([]) as unknown as string[],
});

export interface SuggestionStateAudit {
  state: SuggestionState;
  warnings: string[];
}

/** Persisted state can never hold one id as both dismissed and
 * accepted (dismissal wins, conflict disclosed), and oversized or
 * blank ids are dropped rather than round-tripping forever. */
export function auditSuggestionState(raw: string | null | undefined): SuggestionStateAudit {
  const warnings: string[] = [];
  if (typeof raw !== 'string' || !raw) return { state: { dismissed: [], accepted: [] }, warnings };
  if (raw.length > 50_000 || INVISIBLE_RE.test(raw)) {
    warnings.push('persisted suggestion state oversized or carries invisible text — discarded');
    return { state: { dismissed: [], accepted: [] }, warnings };
  }
  try {
    const parsedRaw: unknown = JSON.parse(raw);
    if (!isRec(parsedRaw)) {
      warnings.push('persisted suggestion state is not an object — discarded');
      return { state: { dismissed: [], accepted: [] }, warnings };
    }
    const parsed = parsedRaw as Partial<SuggestionState>;
    const clean = (v: unknown): string[] => {
      if (!Array.isArray(v)) return [];
      const out: string[] = [];
      for (const x of v) {
        if (!isValidSuggestionId(x)) {
          warnings.push('invalid or sensitive suggestion id dropped from persisted state — id not echoed');
          continue;
        }
        if (!out.includes(x)) out.push(x);
      }
      return out.slice(-200);
    };
    const dismissed = clean(parsed.dismissed);
    const accepted = clean(parsed.accepted).filter((id) => {
      if (dismissed.includes(id)) {
        warnings.push('a suggestion was both dismissed and accepted — dismissal wins, conflict disclosed');
        return false;
      }
      return true;
    });
    return { state: { dismissed, accepted }, warnings };
  } catch {
    return { state: { dismissed: [], accepted: [] }, warnings };
  }
}

export function parseSuggestionState(raw: string | null | undefined): SuggestionState {
  return auditSuggestionState(raw).state;
}

function recordSuggestionDecisionInner(
  state: SuggestionState,
  id: string,
  decision: 'dismissed' | 'accepted',
): SuggestionState {
  const cleanList = (v: unknown): string[] =>
    Array.isArray(v) ? [...new Set(v.filter(isValidSuggestionId))].slice(-200) : [];
  const dismissed0 = cleanList(isRec(state) ? state.dismissed : []);
  const accepted0 = cleanList(isRec(state) ? state.accepted : [])
    .filter((x) => !dismissed0.includes(x));
  const next: SuggestionState = {
    dismissed: dismissed0.filter((x) => x !== id),
    accepted: accepted0.filter((x) => x !== id),
  };
  if (isValidSuggestionId(id) && (decision === 'dismissed' || decision === 'accepted')) {
    next[decision] = [...next[decision], id].slice(-200);
  }
  return next;
}

function handledSuggestionIdsInner(state: SuggestionState): Set<string> {
  if (!isRec(state)) return new Set();
  const list = (v: unknown): string[] =>
    Array.isArray(v) ? v.filter(isValidSuggestionId) : [];
  return new Set([...list(state.dismissed), ...list(state.accepted)]);
}

// Batch 104 (batch103 hunt #4): getter-safe public surface. A
// throwing input/state getter previously threw echoing the
// getter's message; exports now fail closed generic (corrupt-
// signals disclosure, nothing persisted), never echoing and
// never approving or posting anything.
export function auditSuggestionSignals(
  input: SuggestionInput,
): SuggestionSignalAudit {
  try { return auditSuggestionSignalsInner(input); }
  catch {
    return {
      blocks: ['suggestion signals corrupt — feed withheld, text not echoed'],
      warnings: [], runs: [],
    };
  }
}
export function buildImprovementSuggestions(
  input: SuggestionInput,
): ImprovementSuggestion[] {
  try { return buildImprovementSuggestionsInner(input); }
  catch {
    return [{
      id: 'corrupt-signals:1',
      title: 'Suggestion signals are corrupt — feed withheld',
      why: 'Suggestion signals corrupt — feed withheld, text not echoed. Counts from corrupt records would mislead, so no other suggestions are shown until the records are fixed. Nothing approves or posts automatically.',
      severity: 'needs_you',
      source: 'failed_check',
      action: { label: 'Open settings', tab: 'setup' },
    }];
  }
}
export function recordSuggestionDecision(
  state: SuggestionState,
  id: string,
  decision: 'dismissed' | 'accepted',
): SuggestionState {
  try { return recordSuggestionDecisionInner(state, id, decision); }
  catch { return { dismissed: [], accepted: [] }; }
}
export function handledSuggestionIds(
  state: SuggestionState,
): Set<string> {
  try { return handledSuggestionIdsInner(state); }
  catch { return new Set(); }
}
