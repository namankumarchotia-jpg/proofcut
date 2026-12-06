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
      <div className="flex flex-wrap gap-2 border-b border-[#26262e] pb-3 text-xs font-mono">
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
                ? 'bg-[#d9a441] text-[#0a0a0b] border-[#d9a441] font-semibold'
                : 'bg-[#16161b] text-[#b5b3aa] border-[#2e2e38] hover:border-[#d9a441] hover:text-[#f3f2ee]'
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
          <section className="border border-[#26262e] p-5 bg-[#111114] space-y-4">
            <div className="flex flex-col md:flex-row md:items-start justify-between gap-3 border-b border-[#26262e] pb-3">
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-[#f3f2ee]">
                  Live 10-Point Brief Cross-Check (Section 23 &amp; 26) — {workspace.handle}
                </h2>
                <p className="text-xs text-[#a8a69e] leading-relaxed">
                  Executed directly on the server against live workspace state, per-creator disk isolation, commercial licence metadata, deterministic safety &amp; prompt-injection self-tests, cost-cap guards, and Calibration Yardstick. External accounts/keys, legal review, and exhausted API quotas are never faked as PASS.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => runCrossCheck(false)}
                  disabled={runningCrossCheck || runningLiveProbe}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#d9a441] text-[#0a0a0b] border border-[#d9a441] hover:bg-[#e5b354] disabled:opacity-40"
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
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-[#343440] bg-[#16161b] text-[#f3f2ee] hover:border-[#d9a441] hover:text-[#d9a441] disabled:opacity-40"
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
              <div role="alert" className="border border-[#d9a441] bg-[#16161b] p-3 text-xs font-mono text-[#f3f2ee]">
                [ERROR] {crossCheckErr}
              </div>
            )}

            {crossCheck ? (
              <div className="space-y-4">
                {/* Scoreboard */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
                  <div className="border border-[#d9a441] p-3 bg-[#0e0e12]">
                    <p className="text-[#a8a69e] uppercase text-[11px]">Passed (Code &amp; Config Verified)</p>
                    <p className="text-xl font-bold text-[#d9a441] tabular-nums mt-0.5">
                      {crossCheck.passedCount} / {crossCheck.totalChecks} PASS
                    </p>
                  </div>
                  <div className="border border-[#26262e] p-3 bg-[#0e0e12]">
                    <p className="text-[#8f8d85] uppercase text-[11px]">Partial (Needs External Account / Legal / Quota)</p>
                    <p className="text-xl font-bold text-[#f3f2ee] tabular-nums mt-0.5">
                      {crossCheck.partialCount} / {crossCheck.totalChecks} PARTIAL
                    </p>
                  </div>
                  <div className="border border-[#26262e] p-3 bg-[#0e0e12]">
                    <p className="text-[#8f8d85] uppercase text-[11px]">Code / Config Failures</p>
                    <p className="text-xl font-bold text-[#f3f2ee] tabular-nums mt-0.5">
                      {crossCheck.failedCount} / {crossCheck.totalChecks} FAIL
                    </p>
                  </div>
                </div>

                <p className="text-xs font-mono text-[#8f8d85]">
                  Last live cross-check run: {new Date(crossCheck.ranAt).toLocaleString()} · Workspace:{' '}
                  {crossCheck.workspaceHandle} ({crossCheck.workspaceId})
                </p>

                {/* Creator Publishing Policy Control (resolves Check #1 cleanly) */}
                <div className="border border-[#26262e] bg-[#0e0e12] p-3.5 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold text-[#f3f2ee]">
                      Check #1 Creator Decision — Publishing Policy (autoPublishEnabled is hard-locked false):
                    </p>
                    <span className="font-mono font-semibold text-[#d9a441]">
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
                          ? 'bg-[#d9a441] text-[#0a0a0b] border-[#d9a441] font-semibold'
                          : 'bg-[#16161b] text-[#b5b3aa] border-[#2e2e38] hover:border-[#d9a441] hover:text-[#f3f2ee]'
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
                          ? 'bg-[#d9a441] text-[#0a0a0b] border-[#d9a441] font-semibold'
                          : 'bg-[#16161b] text-[#b5b3aa] border-[#2e2e38] hover:border-[#d9a441] hover:text-[#f3f2ee]'
                      }`}
                    >
                      Manual Now; Defer Official Meta API to Stage 2 After App Review
                    </button>
                  </div>
                  {policyMsg && <p className="font-mono text-[#d9a441]">[SAVED] {policyMsg}</p>}
                </div>

                {/* 10-Point Detailed Results */}
                <div className="divide-y divide-[#26262e] border border-[#26262e] text-xs">
                  {crossCheck.items.map((item) => (
                    <div key={item.id} className="p-3.5 space-y-2 bg-[#0e0e12]">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <h3 className="text-sm font-semibold text-[#f3f2ee]">
                          {item.title}{' '}
                          <span className="font-mono text-[11px] font-normal text-[#8f8d85]">
                            ({item.sectionRef})
                          </span>
                        </h3>
                        <span
                          className={`font-mono font-semibold px-2 py-0.5 border ${
                            item.status === 'PASS'
                              ? 'border-[#d9a441] bg-[#d9a441] text-[#0a0a0b]'
                              : item.status === 'FAIL'
                              ? 'border-[#d9a441] bg-[#16161b] text-[#d9a441]'
                              : 'border-[#343440] bg-[#16161b] text-[#a8a69e]'
                          }`}
                        >
                          [{item.status === 'PARTIAL' ? 'PARTIAL · EXTERNAL BLOCKER' : item.status}]
                        </span>
                      </div>

                      {item.codeChecksPassed.length > 0 && (
                        <ul className="list-disc pl-5 space-y-0.5 text-[#e2e0d8]">
                          {item.codeChecksPassed.map((ok, i) => (
                            <li key={i}>{ok}</li>
                          ))}
                        </ul>
                      )}

                      {item.gapsOrExternalBlockers.length > 0 && (
                        <div className="border border-[#26262e] bg-[#16161b] p-2.5 space-y-1 font-mono text-[11px] text-[#e2e0d8]">
                          <p className="font-semibold text-[#d9a441]">
                            {item.status === 'FAIL'
                              ? 'Code / Config Failure:'
                              : 'Remaining External Requirement (Cannot Fake in Code):'}
                          </p>
                          {item.gapsOrExternalBlockers.map((gap, i) => (
                            <p key={i}>• {gap}</p>
                          ))}
                        </div>
                      )}

                      <p className="font-mono text-[11px] text-[#8f8d85] break-words">
                        Live Evidence: {item.verifiedEvidence}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-xs font-mono text-[#8f8d85]">Running live 10-point cross-check...</p>
            )}
          </section>

          {/* Reference Notes: Section 23 Findings & Sources */}
          <div className="border border-[#26262e] p-5 bg-[#111114] space-y-4">
            <h2 className="text-base font-semibold text-[#f3f2ee] border-b border-[#26262e] pb-2">
              Section 23 — Reference Research, Findings &amp; Sources (5 Dec 2026)
            </h2>
            <div className="divide-y divide-[#26262e] text-xs">
              {SECTION_23_REPORT.map((item) => (
                <div key={item.id} className="py-3.5 space-y-1.5">
                  <div className="flex flex-wrap justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[#f3f2ee]">{item.topic}</h3>
                    <span className="font-mono font-semibold text-[#d9a441]">[{item.status}]</span>
                  </div>
                  <p className="text-[#e2e0d8] leading-relaxed">
                    <strong className="text-[#f3f2ee]">Findings:</strong> {item.findings}
                  </p>
                  <p className="text-[#b5b3aa]">
                    <strong className="text-[#f3f2ee]">What it means:</strong> {item.meaningForProduct}
                  </p>
                  <p className="text-[#b5b3aa]">
                    <strong className="text-[#f3f2ee]">What was done in code:</strong> {item.whatWasDone}
                  </p>
                  {item.unverifiedGap && (
                    <p className="font-mono bg-[#0e0e12] border border-[#26262e] p-2 text-[#e2e0d8]">
                      External / Open Note: {item.unverifiedGap}
                    </p>
                  )}
                  <p className="font-mono text-[11px] text-[#8f8d85]">
                    Sources: {item.sources.join(' · ')}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="border border-[#26262e] p-5 bg-[#111114] space-y-3">
            <h2 className="text-base font-semibold text-[#f3f2ee] border-b border-[#26262e] pb-2">
              Section 26 — Policy Re-Check Table (4 Dec 2026 Notes vs 5 Dec 2026 Verification)
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse border border-[#26262e]">
                <thead>
                  <tr className="bg-[#16161b] text-left font-mono text-[#a8a69e]">
                    <th className="border border-[#26262e] px-2.5 py-1.5">Topic</th>
                    <th className="border border-[#26262e] px-2.5 py-1.5">Prior Note</th>
                    <th className="border border-[#26262e] px-2.5 py-1.5">Re-Check (5 Dec 2026)</th>
                  </tr>
                </thead>
                <tbody>
                  {SECTION_26_RECHECK.map((row, idx) => (
                    <tr key={idx} className="bg-[#0e0e12]">
                      <td className="border border-[#26262e] px-2.5 py-2 font-semibold align-top text-[#f3f2ee]">
                        {row.item}{' '}
                        {row.changed && <span className="font-mono text-[#d9a441]">[UPDATED]</span>}
                      </td>
                      <td className="border border-[#26262e] px-2.5 py-2 text-[#a8a69e] align-top">
                        {row.priorNote}
                      </td>
                      <td className="border border-[#26262e] px-2.5 py-2 text-[#e2e0d8] align-top">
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
          <div className="border border-[#26262e] p-4 bg-[#111114] space-y-3">
            <h2 className="text-base font-semibold text-[#f3f2ee]">
              Living Record of Mistakes &amp; Verified Fixes (Section 24)
            </h2>
            <p className="text-xs text-[#a8a69e]">
              Every real failure encountered while building and running this system is logged with its root cause, fix, and verification evidence.
            </p>

            <form
              onSubmit={handleAddMistake}
              className="grid grid-cols-1 md:grid-cols-12 gap-2 border border-[#26262e] bg-[#0e0e12] p-3 text-xs"
            >
              <select
                value={area}
                onChange={(e) => setArea(e.target.value as MistakeRecord['area'])}
                className="md:col-span-2 px-2 py-1.5 border border-[#2e2e38] bg-[#16161b] text-[#f3f2ee] focus:outline-none focus:border-[#d9a441]"
              >
                <option value="content">Content</option>
                <option value="thinking">Thinking</option>
                <option value="inbox">Inbox</option>
                <option value="operations">Operations</option>
              </select>
              <input
                type="text"
                value={mistake}
                onChange={(e) => setMistake(e.target.value)}
                placeholder="What went wrong?"
                className="md:col-span-3 px-2 py-1.5 border border-[#2e2e38] bg-[#16161b] text-[#f3f2ee] placeholder:text-[#6f6d66] focus:outline-none focus:border-[#d9a441]"
              />
              <input
                type="text"
                value={rootCause}
                onChange={(e) => setRootCause(e.target.value)}
                placeholder="Root cause"
                className="md:col-span-3 px-2 py-1.5 border border-[#2e2e38] bg-[#16161b] text-[#f3f2ee] placeholder:text-[#6f6d66] focus:outline-none focus:border-[#d9a441]"
              />
              <input
                type="text"
                value={fixApplied}
                onChange={(e) => setFixApplied(e.target.value)}
                placeholder="Fix applied"
                className="md:col-span-2 px-2 py-1.5 border border-[#2e2e38] bg-[#16161b] text-[#f3f2ee] placeholder:text-[#6f6d66] focus:outline-none focus:border-[#d9a441]"
              />
              <button
                type="submit"
                disabled={saving}
                className="md:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-1.5 font-semibold bg-[#d9a441] text-[#0a0a0b] border border-[#d9a441] hover:bg-[#e5b354] disabled:opacity-40"
              >
                <Plus className="w-3.5 h-3.5" /> Record
              </button>
            </form>

            <div className="divide-y divide-[#26262e] text-xs">
              {workspace.mistakesLog.map((m) => (
                <div key={m.id} className="py-3 space-y-1">
                  <div className="flex flex-wrap justify-between font-mono">
                    <span className="font-semibold text-[#f3f2ee]">
                      [{m.area.toUpperCase()}] {m.date}
                    </span>
                    <span
                      className={`font-semibold ${
                        m.verifiedStatus.toLowerCase() === 'verified' ? 'text-[#d9a441]' : 'text-[#a8a69e]'
                      }`}
                    >
                      [{m.verifiedStatus.toUpperCase()}]
                    </span>
                  </div>
                  <p className="text-sm font-medium text-[#f3f2ee]">{m.mistake}</p>
                  <p className="text-[#a8a69e]">
                    <strong className="text-[#f3f2ee]">Root cause:</strong> {m.rootCause}
                  </p>
                  <p className="text-[#e2e0d8]">
                    <strong className="text-[#f3f2ee]">Fix applied:</strong> {m.fixApplied}
                  </p>
                  <p className="font-mono text-[11px] text-[#8f8d85]">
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
        <div className="border border-[#26262e] p-5 bg-[#111114] space-y-4">
          <h2 className="text-base font-semibold text-[#f3f2ee] border-b border-[#26262e] pb-2">
            Section 29 — Direct Answers &amp; Blunt Market Check (18 Questions)
          </h2>
          <div className="divide-y divide-[#26262e] text-xs">
            {SECTION_29_ANSWERS.map((qa) => (
              <div key={qa.number} className="py-3.5 space-y-1.5">
                <p className="font-mono text-[11px] text-[#d9a441] uppercase">
                  Q{qa.number} · {qa.group}
                </p>
                <h3 className="text-sm font-semibold text-[#f3f2ee]">{qa.question}</h3>
                <p className="text-[#e2e0d8] leading-relaxed">{qa.answer}</p>
                <p className="font-mono text-[11px] text-[#8f8d85]">
                  Evidence &amp; Confidence: {qa.evidenceAndConfidence}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Section 22 Value Check */}
      {activeSubtab === 's22' && (
        <div className="border border-[#26262e] p-5 bg-[#111114] space-y-3">
          <h2 className="text-base font-semibold text-[#f3f2ee] border-b border-[#26262e] pb-2">
            Section 22 — Feature Evaluation (Build First vs Wait vs Trap)
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse border border-[#26262e]">
              <thead>
                <tr className="bg-[#16161b] text-left font-mono text-[#a8a69e]">
                  <th className="border border-[#26262e] px-3 py-2">Idea</th>
                  <th className="border border-[#26262e] px-3 py-2">Verdict</th>
                  <th className="border border-[#26262e] px-3 py-2">Blunt Reasoning</th>
                </tr>
              </thead>
              <tbody>
                {SECTION_22_EVALUATION.map((ev, idx) => (
                  <tr key={idx} className="bg-[#0e0e12]">
                    <td className="border border-[#26262e] px-3 py-2 font-medium text-[#f3f2ee]">{ev.idea}</td>
                    <td className="border border-[#26262e] px-3 py-2 font-mono font-semibold whitespace-nowrap text-[#d9a441]">
                      [{ev.verdict}]
                    </td>
                    <td className="border border-[#26262e] px-3 py-2 text-[#b5b3aa]">{ev.reason}</td>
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
