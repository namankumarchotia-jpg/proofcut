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

export function buildImprovementSuggestions(input: SuggestionInput): ImprovementSuggestion[] {
  const handled = new Set(input.handledIds ?? []);
  const out: ImprovementSuggestion[] = [];
  const runs = (input.runs ?? []).filter((r) => r.id !== 'run-calibration-fail');
  const push = (s: ImprovementSuggestion) => {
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
  for (const up of (input.uploadDrafts ?? []).filter((u) => u.status === 'pending_approval' && !u.lintPassed)) {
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
  for (const p of (input.providers ?? []).filter((p) => !p.optional && PROVIDER_BAD.has(p.status))) {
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

export const EMPTY_SUGGESTION_STATE: SuggestionState = { dismissed: [], accepted: [] };

export function parseSuggestionState(raw: string | null | undefined): SuggestionState {
  if (!raw) return { dismissed: [], accepted: [] };
  try {
    const parsed = JSON.parse(raw) as Partial<SuggestionState>;
    const clean = (v: unknown): string[] =>
      Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string'))].slice(-200) : [];
    return { dismissed: clean(parsed.dismissed), accepted: clean(parsed.accepted) };
  } catch {
    return { dismissed: [], accepted: [] };
  }
}

export function recordSuggestionDecision(
  state: SuggestionState,
  id: string,
  decision: 'dismissed' | 'accepted',
): SuggestionState {
  const next: SuggestionState = {
    dismissed: state.dismissed.filter((x) => x !== id),
    accepted: state.accepted.filter((x) => x !== id),
  };
  next[decision] = [...next[decision], id].slice(-200);
  return next;
}

export function handledSuggestionIds(state: SuggestionState): Set<string> {
  return new Set([...state.dismissed, ...state.accepted]);
}
