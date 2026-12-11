import { useMemo, useState } from 'react';
import { ArrowRight, Check, Lightbulb, RotateCcw, X } from 'lucide-react';
import type { CreatorWorkspace, SetupServiceCheck } from '../types/studio';
import type { ProductionSubTabId, TabId } from '../lib/uxNav';
import {
  buildImprovementSuggestions,
  handledSuggestionIds,
  parseSuggestionState,
  recordSuggestionDecision,
  type SuggestionState,
} from '../lib/improvementSuggestions';

interface Props {
  workspace: CreatorWorkspace;
  setupChecks: SetupServiceCheck[];
  onNavigate: (tab: TabId, runId?: string, subTab?: ProductionSubTabId) => void;
}

const storageKey = (workspaceId: string) => `proofcut:improvement-suggestions:${workspaceId}`;

function loadState(workspaceId: string): SuggestionState {
  try {
    return parseSuggestionState(window.localStorage.getItem(storageKey(workspaceId)));
  } catch {
    return parseSuggestionState(null);
  }
}

const SEVERITY_LABEL: Record<string, string> = {
  needs_you: 'Needs you',
  worth_fixing: 'Worth fixing',
  idea: 'Idea',
};

/**
 * "Improve ProofCut" feed on Home. Suggestions come only from real
 * workspace signals (see lib/improvementSuggestions). Accepting
 * navigates to the existing screen that can act; dismissing hides
 * that exact signal. Both persist locally per workspace. Nothing
 * here approves, posts, spends or changes a quality gate.
 */
export function ImproveProofCutPanel({ workspace, setupChecks, onNavigate }: Props) {
  const [state, setState] = useState<SuggestionState>(() => loadState(workspace.id));

  const suggestions = useMemo(
    () =>
      buildImprovementSuggestions({
        runs: workspace.reelRuns,
        providers: setupChecks,
        uploadDrafts: workspace.uploadReels ?? [],
        handledIds: handledSuggestionIds(state),
      }),
    [workspace, setupChecks, state],
  );

  const handledCount = state.dismissed.length + state.accepted.length;

  function decide(id: string, decision: 'dismissed' | 'accepted') {
    const next = recordSuggestionDecision(state, id, decision);
    setState(next);
    try {
      window.localStorage.setItem(storageKey(workspace.id), JSON.stringify(next));
    } catch {
      // Storage unavailable (private mode): state still applies this session.
    }
  }

  function restoreAll() {
    const next: SuggestionState = { dismissed: [], accepted: [] };
    setState(next);
    try {
      window.localStorage.removeItem(storageKey(workspace.id));
    } catch {
      // ignore
    }
  }

  return (
    <section aria-label="Improve ProofCut suggestions" className="space-y-3 border border-[#E5E7EB] bg-[#FFFFFF] p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="inline-flex items-center gap-2 text-base font-semibold text-[#111827]">
            <Lightbulb className="h-4 w-4 text-[#4F46E5]" /> Improve ProofCut
          </h2>
          <p className="mt-0.5 max-w-prose text-sm leading-relaxed text-[#4B5563]">
            Suggestions from your real drafts, checks and exports — nothing invented.
            Accepting opens the right screen; it never approves or posts anything.
          </p>
        </div>
        {handledCount > 0 && (
          <button
            type="button"
            onClick={restoreAll}
            className="inline-flex min-h-11 items-center gap-1.5 border border-[#D1D5DB] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#4B5563] hover:border-[#4F46E5] hover:text-[#4F46E5]"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Restore {handledCount} handled
          </button>
        )}
      </div>

      {suggestions.length === 0 ? (
        <p className="border border-dashed border-[#D1D5DB] bg-[#F7F7F8] px-4 py-3 text-sm text-[#4B5563]">
          Nothing to improve right now — no blocked drafts, failing checks or export problems
          on record. New suggestions appear here as real signals come in.
        </p>
      ) : (
        <ul className="space-y-2">
          {suggestions.map((s) => (
            <li key={s.id} className="space-y-1.5 border border-[#E5E7EB] bg-[#F7F7F8] px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`px-2 py-0.5 text-[11px] font-semibold ${
                    s.severity === 'needs_you'
                      ? 'bg-[#EEF2FF] text-[#4338CA]'
                      : 'bg-[#F1F1F4] text-[#4B5563]'
                  }`}
                >
                  {SEVERITY_LABEL[s.severity]}
                </span>
                <p className="text-sm font-semibold text-[#111827]">{s.title}</p>
              </div>
              <p className="max-w-prose text-sm leading-relaxed text-[#4B5563]">{s.why}</p>
              <div className="flex flex-wrap gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    decide(s.id, 'accepted');
                    onNavigate(s.action.tab, s.action.runId, s.action.subTab);
                  }}
                  className="inline-flex min-h-11 items-center gap-1.5 border border-[#4F46E5] bg-[#4F46E5] px-3 py-1.5 text-xs font-semibold text-[#FFFFFF] hover:bg-[#4338CA]"
                >
                  <Check className="h-3.5 w-3.5" /> {s.action.label} <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => decide(s.id, 'dismissed')}
                  aria-label={`Dismiss suggestion: ${s.title}`}
                  className="inline-flex min-h-11 items-center gap-1.5 border border-[#D1D5DB] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#4B5563] hover:border-[#4F46E5] hover:text-[#4F46E5]"
                >
                  <X className="h-3.5 w-3.5" /> Dismiss
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
