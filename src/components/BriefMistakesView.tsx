import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Loader2, Plus, RefreshCw } from 'lucide-react';
import type {
  BriefCrossCheckReport,
  CreatorWorkspace,
  MistakeRecord,
  PublishingPolicyDecision,
} from '../types/studio';
import {
  SECTION_22_EVALUATION,
  SECTION_23_REPORT,
  SECTION_26_RECHECK,
  SECTION_29_ANSWERS,
} from '../data/readinessReport';
import { PLAIN_COPY } from '../lib/uiV2';

interface BriefMistakesViewProps {
  workspace: CreatorWorkspace;
  onWorkspaceUpdated: (ws: CreatorWorkspace) => void;
}

export function BriefMistakesView({ workspace, onWorkspaceUpdated }: BriefMistakesViewProps) {
  const [activeSubtab, setActiveSubtab] = useState<'s23' | 'mistakes' | 's29' | 's22'>('s23');
  const [mistake, setMistake] = useState('');
  const [rootCause, setRootCause] = useState('');
  const [fixApplied, setFixApplied] = useState('');
  const [area, setArea] = useState<MistakeRecord['area']>('content');
  const [saving, setSaving] = useState(false);

  // Live 10-Point Brief Cross-Check state
  const [crossCheck, setCrossCheck] = useState<BriefCrossCheckReport | null>(null);
  const [runningCrossCheck, setRunningCrossCheck] = useState(false);
  const [runningLiveProbe, setRunningLiveProbe] = useState(false);
  const [crossCheckErr, setCrossCheckErr] = useState<string | null>(null);

  // Check #1 Creator Publishing Policy Decision state
  const [policyBusy, setPolicyBusy] = useState(false);
  const [policyMsg, setPolicyMsg] = useState<string | null>(null);

  const runCrossCheck = useCallback(
    async (includeLiveApiProbe: boolean) => {
      if (includeLiveApiProbe) setRunningLiveProbe(true);
      else setRunningCrossCheck(true);
      setCrossCheckErr(null);
      try {
        const resp = await fetch(`/api/creators/${workspace.id}/cross-check/run`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ includeLiveApiProbe }),
        });
        const data = await resp.json();
        if (!resp.ok) throw new Error(data.error || 'Could not run Brief Cross-Check.');
        setCrossCheck(data.report);
        if (data.workspace) onWorkspaceUpdated(data.workspace);
      } catch (err) {
        setCrossCheckErr(err instanceof Error ? err.message : 'Cross-check failed.');
      } finally {
        setRunningCrossCheck(false);
        setRunningLiveProbe(false);
      }
    },
    [workspace.id, onWorkspaceUpdated]
  );

  // Auto-run fast local 10-point cross-check on opening the Brief tab (zero LLM cost)
  useEffect(() => {
    runCrossCheck(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspace.id]);

  async function handleSavePublishingPolicy(nextPolicy: PublishingPolicyDecision) {
    setPolicyBusy(true);
    setPolicyMsg(null);
    try {
      const resp = await fetch(`/api/creators/${workspace.id}/publishing-policy`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ publishingPolicyDecision: nextPolicy }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Failed to update publishing policy.');
      onWorkspaceUpdated(data.workspace);
      setPolicyMsg(
        nextPolicy === 'manual_handover_only'
          ? 'Saved: Manual handover permanently (autoPublishEnabled stays hard-locked false).'
          : 'Saved: Manual handover in Stage 1; official Meta API deferred to Stage 2 after App Review (autoPublishEnabled stays false).'
      );
      // Immediately refresh cross-check so Check #1 reflects live saved state
      await runCrossCheck(false);
    } catch (err) {
      setCrossCheckErr(err instanceof Error ? err.message : 'Policy update failed.');
    } finally {
      setPolicyBusy(false);
    }
  }

  async function handleAddMistake(e: FormEvent) {
    e.preventDefault();
    if (!mistake.trim() || !rootCause.trim() || !fixApplied.trim()) return;
    setSaving(true);
    try {
      const resp = await fetch(`/api/creators/${workspace.id}/mistakes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          area,
          mistake: mistake.trim(),
          rootCause: rootCause.trim(),
          fixApplied: fixApplied.trim(),
        }),
      });
      const data = await resp.json();
      if (resp.ok) {
        onWorkspaceUpdated(data.workspace);
        setMistake('');
        setRootCause('');
        setFixApplied('');
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2 border-b border-[#C6CCE4] pb-3 text-xs font-mono">
        {[
          {
            id: 's23',
            label: crossCheck
              ? `Section 23 & 26 Live Cross-Check (${crossCheck.passedCount}/10 PASS · ${crossCheck.partialCount} External · ${crossCheck.failedCount} Fail)`
              : 'Section 23 & 26 Live Cross-Check (10 Points)',
          },
          { id: 'mistakes', label: `Living Mistakes & Fixes (${workspace.mistakesLog.length})` },
          { id: 's29', label: 'Section 29 Answers (All 18 Questions)' },
          { id: 's22', label: 'Section 22 Value Check (Build vs Drop)' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveSubtab(t.id as typeof activeSubtab)}
            className={`px-3 py-1.5 border ${
              activeSubtab === t.id
                ? 'bg-[#B92C14] text-[#FFFFFF] border-[#B92C14] font-semibold'
                : 'bg-[#DDE2F2] text-[#454B66] border-[#8B93B8] hover:border-[#B92C14] hover:text-[#171A2E]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Section 23 Commercial Readiness + Section 26 Live Executable 10-Point Cross-Check */}
      {activeSubtab === 's23' && (
        <div className="space-y-6">
          {/* LIVE 10-POINT EXECUTABLE BRIEF CROSS-CHECK */}
          <section className="border border-[#C6CCE4] p-5 bg-[#FFFFFF] space-y-4">
            <div className="flex flex-col md:flex-row md:items-start justify-between gap-3 border-b border-[#C6CCE4] pb-3">
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-[#171A2E]">
                  Brief check: 10 checks against your workspace — {workspace.handle}
                </h2>
                <p className="text-xs text-[#454B66] leading-relaxed">
                  {PLAIN_COPY.brief} {PLAIN_COPY.briefExample} This runs 10 checks on your actual workspace: saved data, licences, safety, spending caps and quality examples. Anything that cannot be checked is shown as not checked — never as a pass.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => runCrossCheck(false)}
                  disabled={runningCrossCheck || runningLiveProbe}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#B92C14] text-[#FFFFFF] border border-[#B92C14] hover:bg-[#8F210E] disabled:opacity-40"
                >
                  {runningCrossCheck ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" />
                  )}
                  {runningCrossCheck ? 'Running Cross-Check...' : 'Re-run 10-Point Cross-Check'}
                </button>
                <button
                  type="button"
                  onClick={() => runCrossCheck(true)}
                  disabled={runningCrossCheck || runningLiveProbe}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] hover:border-[#B92C14] hover:text-[#B92C14] disabled:opacity-40"
                >
                  {runningLiveProbe ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" />
                  )}
                  {runningLiveProbe ? 'Probing Live Gemini Models...' : 'Run with Live Gemini Probe'}
                </button>
              </div>
            </div>

            {crossCheckErr && (
              <div role="alert" className="border border-[#B92C14] bg-[#DDE2F2] p-3 text-xs font-mono text-[#171A2E]">
                Something went wrong: {crossCheckErr}
              </div>
            )}

            {crossCheck ? (
              <div className="space-y-4">
                {/* Scoreboard */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
                  <div className="border border-[#B92C14] p-3 bg-[#E7EAF6]">
                    <p className="text-[#454B66] uppercase text-[11px]">Passed (Code &amp; Config Verified)</p>
                    <p className="text-xl font-bold text-[#B92C14] tabular-nums mt-0.5">
                      {crossCheck.passedCount} / {crossCheck.totalChecks} PASS
                    </p>
                  </div>
                  <div className="border border-[#C6CCE4] p-3 bg-[#E7EAF6]">
                    <p className="text-[#4E5570] uppercase text-[11px]">Partial (Needs External Account / Legal / Quota)</p>
                    <p className="text-xl font-bold text-[#171A2E] tabular-nums mt-0.5">
                      {crossCheck.partialCount} / {crossCheck.totalChecks} PARTIAL
                    </p>
                  </div>
                  <div className="border border-[#C6CCE4] p-3 bg-[#E7EAF6]">
                    <p className="text-[#4E5570] uppercase text-[11px]">Code / Config Failures</p>
                    <p className="text-xl font-bold text-[#171A2E] tabular-nums mt-0.5">
                      {crossCheck.failedCount} / {crossCheck.totalChecks} FAIL
                    </p>
                  </div>
                </div>

                <p className="text-xs font-mono text-[#4E5570]">
                  Last live cross-check run: {new Date(crossCheck.ranAt).toLocaleString()} · Workspace:{' '}
                  {crossCheck.workspaceHandle} ({crossCheck.workspaceId})
                </p>

                {/* Creator Publishing Policy Control (resolves Check #1 cleanly) */}
                <div className="border border-[#C6CCE4] bg-[#E7EAF6] p-3.5 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold text-[#171A2E]">
                      Check #1 Creator Decision — Publishing Policy (autoPublishEnabled is hard-locked false):
                    </p>
                    <span className="font-mono font-semibold text-[#B92C14]">
                      Current: [{workspace.publishingPolicyDecision}]
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={policyBusy}
                      onClick={() => handleSavePublishingPolicy('manual_handover_only')}
                      className={`px-3 py-1.5 border text-xs ${
                        workspace.publishingPolicyDecision === 'manual_handover_only'
                          ? 'bg-[#B92C14] text-[#FFFFFF] border-[#B92C14] font-semibold'
                          : 'bg-[#DDE2F2] text-[#454B66] border-[#8B93B8] hover:border-[#B92C14] hover:text-[#171A2E]'
                      }`}
                    >
                      Manual Handover Permanently (Stage 1 &amp; 2)
                    </button>
                    <button
                      type="button"
                      disabled={policyBusy}
                      onClick={() => handleSavePublishingPolicy('stage2_official_api_after_review')}
                      className={`px-3 py-1.5 border text-xs ${
                        workspace.publishingPolicyDecision === 'stage2_official_api_after_review'
                          ? 'bg-[#B92C14] text-[#FFFFFF] border-[#B92C14] font-semibold'
                          : 'bg-[#DDE2F2] text-[#454B66] border-[#8B93B8] hover:border-[#B92C14] hover:text-[#171A2E]'
                      }`}
                    >
                      Manual Now; Defer Official Meta API to Stage 2 After App Review
                    </button>
                  </div>
                  {policyMsg && <p role="status" className="font-mono text-[#B92C14]">[SAVED] {policyMsg}</p>}
                </div>

                {/* 10-Point Detailed Results */}
                <div className="divide-y divide-[#C6CCE4] border border-[#C6CCE4] text-xs">
                  {crossCheck.items.map((item) => (
                    <div key={item.id} className="p-3.5 space-y-2 bg-[#E7EAF6]">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <h3 className="text-sm font-semibold text-[#171A2E]">
                          {item.title}{' '}
                          <span className="font-mono text-[11px] font-normal text-[#4E5570]">
                            ({item.sectionRef})
                          </span>
                        </h3>
                        <span
                          className={`font-mono font-semibold px-2 py-0.5 border ${
                            item.status === 'PASS'
                              ? 'border-[#B92C14] bg-[#B92C14] text-[#FFFFFF]'
                              : item.status === 'FAIL'
                              ? 'border-[#B92C14] bg-[#DDE2F2] text-[#B92C14]'
                              : 'border-[#8B93B8] bg-[#DDE2F2] text-[#454B66]'
                          }`}
                        >
                          [{item.status === 'PARTIAL' ? 'PARTIAL · EXTERNAL BLOCKER' : item.status}]
                        </span>
                      </div>

                      {item.codeChecksPassed.length > 0 && (
                        <ul className="list-disc pl-5 space-y-0.5 text-[#20243A]">
                          {item.codeChecksPassed.map((ok, i) => (
                            <li key={i}>{ok}</li>
                          ))}
                        </ul>
                      )}

                      {item.gapsOrExternalBlockers.length > 0 && (
                        <div className="border border-[#C6CCE4] bg-[#DDE2F2] p-2.5 space-y-1 font-mono text-[11px] text-[#20243A]">
                          <p className="font-semibold text-[#B92C14]">
                            {item.status === 'FAIL'
                              ? 'Code / Config Failure:'
                              : 'Remaining External Requirement (Cannot Fake in Code):'}
                          </p>
                          {item.gapsOrExternalBlockers.map((gap, i) => (
                            <p key={i}>• {gap}</p>
                          ))}
                        </div>
                      )}

                      <p className="font-mono text-[11px] text-[#4E5570] break-words">
                        Live Evidence: {item.verifiedEvidence}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-xs font-mono text-[#4E5570]">Running live 10-point cross-check...</p>
            )}
          </section>

          {/* Reference Notes: Section 23 Findings & Sources */}
          <div className="border border-[#C6CCE4] p-5 bg-[#FFFFFF] space-y-4">
            <h2 className="text-base font-semibold text-[#171A2E] border-b border-[#C6CCE4] pb-2">
              Research behind the brief, with sources (5 Dec 2026)
            </h2>
            <div className="divide-y divide-[#C6CCE4] text-xs">
              {SECTION_23_REPORT.map((item) => (
                <div key={item.id} className="py-3.5 space-y-1.5">
                  <div className="flex flex-wrap justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[#171A2E]">{item.topic}</h3>
                    <span className="font-mono font-semibold text-[#B92C14]">[{item.status}]</span>
                  </div>
                  <p className="text-[#20243A] leading-relaxed">
                    <strong className="text-[#171A2E]">Findings:</strong> {item.findings}
                  </p>
                  <p className="text-[#454B66]">
                    <strong className="text-[#171A2E]">What it means:</strong> {item.meaningForProduct}
                  </p>
                  <p className="text-[#454B66]">
                    <strong className="text-[#171A2E]">What was done in code:</strong> {item.whatWasDone}
                  </p>
                  {item.unverifiedGap && (
                    <p className="font-mono bg-[#E7EAF6] border border-[#C6CCE4] p-2 text-[#20243A]">
                      External / Open Note: {item.unverifiedGap}
                    </p>
                  )}
                  <p className="font-mono text-[11px] text-[#4E5570]">
                    Sources: {item.sources.join(' · ')}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="border border-[#C6CCE4] p-5 bg-[#FFFFFF] space-y-3">
            <h2 className="text-base font-semibold text-[#171A2E] border-b border-[#C6CCE4] pb-2">
              Policy re-check: 4 Dec notes vs 5 Dec verification
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse border border-[#C6CCE4]">
                <thead>
                  <tr className="bg-[#DDE2F2] text-left font-mono text-[#454B66]">
                    <th className="border border-[#C6CCE4] px-2.5 py-1.5">Topic</th>
                    <th className="border border-[#C6CCE4] px-2.5 py-1.5">Prior Note</th>
                    <th className="border border-[#C6CCE4] px-2.5 py-1.5">Re-Check (5 Dec 2026)</th>
                  </tr>
                </thead>
                <tbody>
                  {SECTION_26_RECHECK.map((row, idx) => (
                    <tr key={idx} className="bg-[#E7EAF6]">
                      <td className="border border-[#C6CCE4] px-2.5 py-2 font-semibold align-top text-[#171A2E]">
                        {row.item}{' '}
                        {row.changed && <span className="font-mono text-[#B92C14]">[UPDATED]</span>}
                      </td>
                      <td className="border border-[#C6CCE4] px-2.5 py-2 text-[#454B66] align-top">
                        {row.priorNote}
                      </td>
                      <td className="border border-[#C6CCE4] px-2.5 py-2 text-[#20243A] align-top">
                        {row.recheck5Dec2026}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Living Section 24 Mistakes & Fixes Ledger */}
      {activeSubtab === 'mistakes' && (
        <div className="space-y-5">
          <div className="border border-[#C6CCE4] p-4 bg-[#FFFFFF] space-y-3">
            <h2 className="text-base font-semibold text-[#171A2E]">
              Mistakes made & fixes verified
            </h2>
            <p className="text-xs text-[#454B66]">
              Every real failure while building and running ProofCut, what caused it, the fix, and how the fix was checked.
            </p>

            <form
              onSubmit={handleAddMistake}
              className="grid grid-cols-1 md:grid-cols-12 gap-2 border border-[#C6CCE4] bg-[#E7EAF6] p-3 text-xs"
            >
              <select aria-label="Mistake area"
                value={area}
                onChange={(e) => setArea(e.target.value as MistakeRecord['area'])}
                className="md:col-span-2 px-2 py-1.5 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] focus:outline-none focus:border-[#B92C14]"
              >
                <option value="content">Content</option>
                <option value="thinking">Thinking</option>
                <option value="inbox">Inbox</option>
                <option value="operations">Operations</option>
              </select>
              <input aria-label="What went wrong"
                type="text"
                value={mistake}
                onChange={(e) => setMistake(e.target.value)}
                placeholder="What went wrong?"
                className="md:col-span-3 px-2 py-1.5 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] placeholder:text-[#4E5570] focus:outline-none focus:border-[#B92C14]"
              />
              <input aria-label="Root cause"
                type="text"
                value={rootCause}
                onChange={(e) => setRootCause(e.target.value)}
                placeholder="Root cause"
                className="md:col-span-3 px-2 py-1.5 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] placeholder:text-[#4E5570] focus:outline-none focus:border-[#B92C14]"
              />
              <input aria-label="Fix applied"
                type="text"
                value={fixApplied}
                onChange={(e) => setFixApplied(e.target.value)}
                placeholder="Fix applied"
                className="md:col-span-2 px-2 py-1.5 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] placeholder:text-[#4E5570] focus:outline-none focus:border-[#B92C14]"
              />
              <button
                type="submit"
                disabled={saving}
                className="md:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-1.5 font-semibold bg-[#B92C14] text-[#FFFFFF] border border-[#B92C14] hover:bg-[#8F210E] disabled:opacity-40"
              >
                <Plus className="w-3.5 h-3.5" /> Record
              </button>
            </form>

            <div className="divide-y divide-[#C6CCE4] text-xs">
              {workspace.mistakesLog.map((m) => (
                <div key={m.id} className="py-3 space-y-1">
                  <div className="flex flex-wrap justify-between font-mono">
                    <span className="font-semibold text-[#171A2E]">
                      [{m.area.toUpperCase()}] {m.date}
                    </span>
                    <span
                      className={`font-semibold ${
                        m.verifiedStatus.toLowerCase() === 'verified' ? 'text-[#B92C14]' : 'text-[#454B66]'
                      }`}
                    >
                      [{m.verifiedStatus.toUpperCase()}]
                    </span>
                  </div>
                  <p className="text-sm font-medium text-[#171A2E]">{m.mistake}</p>
                  <p className="text-[#454B66]">
                    <strong className="text-[#171A2E]">Root cause:</strong> {m.rootCause}
                  </p>
                  <p className="text-[#20243A]">
                    <strong className="text-[#171A2E]">Fix applied:</strong> {m.fixApplied}
                  </p>
                  <p className="font-mono text-[11px] text-[#4E5570]">
                    Evidence: {m.verificationEvidence}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Section 29 All 18 Questions */}
      {activeSubtab === 's29' && (
        <div className="border border-[#C6CCE4] p-5 bg-[#FFFFFF] space-y-4">
          <h2 className="text-base font-semibold text-[#171A2E] border-b border-[#C6CCE4] pb-2">
            Direct answers & honest market check (18 questions)
          </h2>
          <div className="divide-y divide-[#C6CCE4] text-xs">
            {SECTION_29_ANSWERS.map((qa) => (
              <div key={qa.number} className="py-3.5 space-y-1.5">
                <p className="font-mono text-[11px] text-[#B92C14] uppercase">
                  Q{qa.number} · {qa.group}
                </p>
                <h3 className="text-sm font-semibold text-[#171A2E]">{qa.question}</h3>
                <p className="text-[#20243A] leading-relaxed">{qa.answer}</p>
                <p className="font-mono text-[11px] text-[#4E5570]">
                  Evidence &amp; Confidence: {qa.evidenceAndConfidence}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Section 22 Value Check */}
      {activeSubtab === 's22' && (
        <div className="border border-[#C6CCE4] p-5 bg-[#FFFFFF] space-y-3">
          <h2 className="text-base font-semibold text-[#171A2E] border-b border-[#C6CCE4] pb-2">
            What to build first, wait on, or avoid
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse border border-[#C6CCE4]">
              <thead>
                <tr className="bg-[#DDE2F2] text-left font-mono text-[#454B66]">
                  <th className="border border-[#C6CCE4] px-3 py-2">Idea</th>
                  <th className="border border-[#C6CCE4] px-3 py-2">Verdict</th>
                  <th className="border border-[#C6CCE4] px-3 py-2">Blunt Reasoning</th>
                </tr>
              </thead>
              <tbody>
                {SECTION_22_EVALUATION.map((ev, idx) => (
                  <tr key={idx} className="bg-[#E7EAF6]">
                    <td className="border border-[#C6CCE4] px-3 py-2 font-medium text-[#171A2E]">{ev.idea}</td>
                    <td className="border border-[#C6CCE4] px-3 py-2 font-mono font-semibold whitespace-nowrap text-[#B92C14]">
                      [{ev.verdict}]
                    </td>
                    <td className="border border-[#C6CCE4] px-3 py-2 text-[#454B66]">{ev.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
