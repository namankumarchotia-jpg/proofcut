import { useMemo, useState } from 'react';
import { ArrowRight, Check, Lightbulb, RotateCcw, X } from 'lucide-react';
import type { CreatorWorkspace, SetupServiceCheck } from '../types/studio';
import type { ProductionSubTabId, TabId } from '../lib/uxNav';
import type { ProofCutMode } from '../lib/personalMode';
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
  mode?: ProofCutMode;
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
export function ImproveProofCutPanel({ workspace, setupChecks, mode, onNavigate }: Props) {
  const [state, setState] = useState<SuggestionState>(() => loadState(workspace.id));

  const suggestions = useMemo(
    () =>
      buildImprovementSuggestions({
        runs: workspace.reelRuns,
        providers: setupChecks,
        uploadDrafts: workspace.uploadReels ?? [],
        handledIds: handledSuggestionIds(state),
        mode,
      }),
    [workspace, setupChecks, state, mode],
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
    <section aria-label="Improve ProofCut suggestions" className="space-y-3 border border-[#C6CCE4] bg-[#FFFFFF] p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="inline-flex items-center gap-2 text-base font-semibold text-[#171A2E]">
            <Lightbulb className="h-4 w-4 text-[#B92C14]" /> Improve ProofCut
          </h2>
          <p className="mt-0.5 max-w-prose text-sm leading-relaxed text-[#454B66]">
            Suggestions from your real drafts, checks and exports — nothing invented.
            Accepting opens the right screen; it never approves or posts anything.
          </p>
        </div>
        {handledCount > 0 && (
          <button
            type="button"
            onClick={restoreAll}
            className="inline-flex min-h-11 items-center gap-1.5 border border-[#8B93B8] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#454B66] hover:border-[#B92C14] hover:text-[#B92C14]"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Restore {handledCount} handled
          </button>
        )}
      </div>

      {suggestions.length === 0 ? (
        <p className="border border-dashed border-[#8B93B8] bg-[#E7EAF6] px-4 py-3 text-sm text-[#454B66]">
          {mode === 'personal'
            ? 'Nothing to improve right now — no flagged drafts, failing checks or export problems on record. New suggestions appear here as real signals come in.'
            : 'Nothing to improve right now — no blocked drafts, failing checks or export problems on record. New suggestions appear here as real signals come in.'}
        </p>
      ) : (
        <ul className="space-y-2">
          {suggestions.map((s) => (
            <li key={s.id} className="space-y-1.5 border border-[#C6CCE4] bg-[#E7EAF6] px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`px-2 py-0.5 text-[11px] font-semibold ${
                    s.severity === 'needs_you'
                      ? 'bg-[#FDECE6] text-[#8F210E]'
                      : 'bg-[#DDE2F2] text-[#454B66]'
                  }`}
                >
                  {SEVERITY_LABEL[s.severity]}
                </span>
                <p className="text-sm font-semibold text-[#171A2E]">{s.title}</p>
              </div>
              <p className="max-w-prose text-sm leading-relaxed text-[#454B66]">{s.why}</p>
              <div className="flex flex-wrap gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    decide(s.id, 'accepted');
                    onNavigate(s.action.tab, s.action.runId, s.action.subTab);
                  }}
                  className="inline-flex min-h-11 items-center gap-1.5 border border-[#B92C14] bg-[#B92C14] px-3 py-1.5 text-xs font-semibold text-[#FFFFFF] hover:bg-[#8F210E]"
                >
                  <Check className="h-3.5 w-3.5" /> {s.action.label} <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => decide(s.id, 'dismissed')}
                  aria-label={`Dismiss suggestion: ${s.title}`}
                  className="inline-flex min-h-11 items-center gap-1.5 border border-[#8B93B8] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#454B66] hover:border-[#B92C14] hover:text-[#B92C14]"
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
