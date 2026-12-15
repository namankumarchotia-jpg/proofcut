import { useEffect, useState, type ChangeEvent } from 'react';
import { Download, FileCode2, FileText, FolderOpen, Loader2, Upload } from 'lucide-react';
import type { CreatorWorkspace, EngineRegistryEntry, ReelRun } from '../types/studio';
import {
  exportScriptToFountain,
  type ParsedScreenplay,
} from '../lib/screenplayParser';
import { scriptImportGate } from '../lib/batch28Wiring';

type ScriptSourceKey =
  | 'descript'
  | 'google_docs'
  | 'notion'
  | 'writerduet'
  | 'celtx'
  | 'final_draft';

interface ScriptSourcesPanelProps {
  workspace: CreatorWorkspace;
  currentScriptPrompt: string;
  latestRun?: ReelRun;
  onApplyScriptPrompt: (text: string) => void;
  onWorkspaceUpdated: (ws: CreatorWorkspace) => void;
}

interface SourceMeta {
  id: ScriptSourceKey;
  label: string;
  kind: 'live_engine' | 'live_source' | 'file_only';
  defaultStatus: string;
  fallback: string;
  endpointNote: string;
}

const SCRIPT_SOURCES_META: SourceMeta[] = [
  {
    id: 'descript',
    label: 'Descript',
    kind: 'live_engine',
    defaultStatus: 'Not connected — sign in / add API key',
    fallback: "ProofCut's built-in script step + FFmpeg 4.4.2",
    endpointNote:
      'Script-driven editing engine (script in, edit out, transcription & captions). REST https://descriptapi.com/v1 (POST /jobs/agent, POST /export/transcript, GET /projects) · Remote MCP https://api.descript.com/v2/mcp.',
  },
  {
    id: 'google_docs',
    label: 'Google Docs',
    kind: 'live_source',
    defaultStatus: 'Not connected — sign in with Google',
    fallback: "ProofCut's built-in script step",
    endpointNote:
      'Pulls a Doc script by document ID via GET https://docs.googleapis.com/v1/documents/{documentId} (read-only scope: https://www.googleapis.com/auth/documents.readonly).',
  },
  {
    id: 'notion',
    label: 'Notion',
    kind: 'live_source',
    defaultStatus: 'Not connected — add Notion integration',
    fallback: "ProofCut's built-in script step",
    endpointNote:
      'Pulls page blocks / database entries via GET https://api.notion.com/v1/blocks/{block_id}/children, GET /v1/pages/{page_id}, POST /v1/data_sources/{data_source_id}/query (Authorization: Bearer + Notion-Version).',
  },
  {
    id: 'writerduet',
    label: 'WriterDuet',
    kind: 'file_only',
    defaultStatus: 'File import only',
    fallback: "ProofCut's built-in script step",
    endpointNote:
      'No public live API connected. Export from WriterDuet as Fountain (.fountain), import here, and export ProofCut scripts back out as .fountain.',
  },
  {
    id: 'celtx',
    label: 'Celtx',
    kind: 'file_only',
    defaultStatus: 'File import only',
    fallback: "ProofCut's built-in script step",
    endpointNote:
      'No public live API connected. Export from Celtx as Fountain (.fountain), import here, and export ProofCut scripts back out as .fountain.',
  },
  {
    id: 'final_draft',
    label: 'Final Draft',
    kind: 'file_only',
    defaultStatus: 'File import only',
    fallback: "ProofCut's built-in script step",
    endpointNote:
      'No public live API connected. Import Final Draft (.fdx) XML files here, and export ProofCut scripts back out as .fountain.',
  },
];

export function ScriptSourcesPanel({
  workspace,
  currentScriptPrompt,
  latestRun,
  onApplyScriptPrompt,
  onWorkspaceUpdated,
}: ScriptSourcesPanelProps) {
  const [selectedSource, setSelectedSource] = useState<ScriptSourceKey>('writerduet');
  const [registryById, setRegistryById] = useState<Record<string, EngineRegistryEntry>>({});
  const [resourceInput, setResourceInput] = useState('');
  const [parsedScript, setParsedScript] = useState<ParsedScreenplay | null>(null);
  const [loadedFilename, setLoadedFilename] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [savingMaterial, setSavingMaterial] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/engines')
      .then((r) => r.json())
      .then((d) => {
        if (!active || !Array.isArray(d.engines)) return;
        const map: Record<string, EngineRegistryEntry> = {};
        for (const e of d.engines as EngineRegistryEntry[]) {
          map[e.id] = e;
        }
        setRegistryById(map);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const activeMeta =
    SCRIPT_SOURCES_META.find((m) => m.id === selectedSource) ?? SCRIPT_SOURCES_META[0];
  const liveRegistryEntry = registryById[selectedSource];
  const liveStatus = liveRegistryEntry?.status ?? activeMeta.defaultStatus;
  const fallbackLabel = liveRegistryEntry?.fallbackUsedWhenMissing ?? activeMeta.fallback;

  async function handleAttemptRemotePull() {
    setBusy(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const resp = await fetch(`/api/creators/${workspace.id}/script-sources/pull`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source: selectedSource,
          resourceId: resourceInput.trim(),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setErrorMsg(data.error || liveStatus);
        return;
      }
      setNotice(`Connected to ${activeMeta.label} (${data.resourceId || 'workspace'}).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : liveStatus);
    } finally {
      setBusy(false);
    }
  }

  async function handleLoadSampleFountain() {
    setBusy(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const resp = await fetch('/samples/dead_deeds_sample.fountain');
      if (!resp.ok) throw new Error(`Sample file returned HTTP ${resp.status}.`);
      const text = await resp.text();
      // Batch 28: script-import audit before anything is applied.
      const gate = scriptImportGate({ filename: 'dead_deeds_sample.fountain', rawContent: text });
      if (!gate.allowed || !gate.script) {
        setParsedScript(null);
        setErrorMsg(gate.blocks.join(' '));
        return;
      }
      const parsed = gate.script;
      setParsedScript(parsed);
      setLoadedFilename('public/samples/dead_deeds_sample.fountain');
      setNotice(
        `Loaded sample Fountain "${parsed.title}" (${parsed.sceneCount} scenes, ${parsed.dialogueCount} dialogue lines, ${parsed.actionCount} action blocks).${gate.warns.length ? ' ' + gate.disclosure : ''}`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load sample Fountain file.');
    } finally {
      setBusy(false);
    }
  }

  function handleFileSelected(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setNotice(null);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        if (typeof reader.result !== 'string') {
          throw new Error('Could not read file as text.');
        }
        // Batch 28: binary/empty/wrong-format imports block here,
        // before save-to-materials or any generation quota.
        const gate = scriptImportGate({ filename: file.name, rawContent: reader.result });
        if (!gate.allowed || !gate.script) {
          setParsedScript(null);
          setLoadedFilename(null);
          setErrorMsg(gate.blocks.join(' '));
          return;
        }
        const parsed = gate.script;
        setParsedScript(parsed);
        setLoadedFilename(file.name);
        setNotice(
          `Imported ${file.name} (${parsed.format.toUpperCase()} · ${parsed.sceneCount} scenes, ${parsed.dialogueCount} dialogue lines, ${parsed.actionCount} action blocks).${gate.warns.length ? ' ' + gate.disclosure : ''}`
        );
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Could not parse script file.');
      }
    };
    reader.readAsText(file);
  }

  async function handleSaveParsedToMaterials() {
    if (!parsedScript) return;
    setSavingMaterial(true);
    setErrorMsg(null);
    try {
      const resp = await fetch(`/api/creators/${workspace.id}/materials`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: `${parsedScript.title} (${parsedScript.format.toUpperCase()})`,
          kind: 'script_note',
          origin: 'creator_original',
          source: `${activeMeta.label} File Import (${loadedFilename ?? 'script'})`,
          creatorCredit: workspace.handle,
          // Batch 28 licence honesty: an imported file's rights are
          // unknown until the creator verifies them — never cleared
          // as creator-owned/commercial by the import itself.
          licence: 'Unknown — imported script, verify rights before commercial use',
          commercialAllowed: false,
          contentText: parsedScript.plainTextSummary.slice(0, 4000),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not save script to materials.');
      onWorkspaceUpdated(data.workspace);
      setNotice(`Saved "${parsedScript.title}" to Creator Material Library as creator_original script_note.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save material.');
    } finally {
      setSavingMaterial(false);
    }
  }

  function handleExportFountain() {
    const fountainText = exportScriptToFountain({
      title: parsedScript?.title || latestRun?.title || `${workspace.handle} Reel Script`,
      author: workspace.handle,
      parsed: parsedScript,
      scenes: !parsedScript ? latestRun?.scenes : undefined,
      fallbackText: currentScriptPrompt,
    });
    const blob = new Blob([fountainText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const baseName = (parsedScript?.title || latestRun?.title || 'proofcut-script')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48);
    a.download = `${baseName || 'proofcut-script'}.fountain`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    setNotice(`Exported script as ${baseName || 'proofcut-script'}.fountain.`);
  }

  return (
    <div className="border border-[#C6CCE4] bg-[#E7EAF6] p-4 space-y-3 text-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#C6CCE4] pb-2">
        <div>
          <h3 className="text-sm font-semibold text-[#171A2E] inline-flex items-center gap-1.5">
            <FileCode2 className="w-4 h-4 text-[#B92C14]" />
            Script Sources &amp; Screenplay Import / Export (6 Tools)
          </h3>
          <p className="text-[11px] text-[#454B66]">
            Connect Descript, Google Docs, or Notion with your own account, or import/export WriterDuet &amp; Celtx (.fountain) and Final Draft (.fdx) files. Built-in script step runs automatically as fallback.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportFountain}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 font-semibold border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] hover:border-[#B92C14] hover:text-[#B92C14] shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 text-[#B92C14]" />
          Export .fountain
        </button>
      </div>

      {/* 6 Script Sources Selector */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        {SCRIPT_SOURCES_META.map((item) => {
          const st = registryById[item.id]?.status ?? item.defaultStatus;
          const active = selectedSource === item.id;
          const isConnected = st === 'Connected';
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setSelectedSource(item.id);
                setErrorMsg(null);
                setNotice(null);
              }}
              className={`text-left p-2.5 border transition-colors cursor-pointer ${
                active
                  ? 'border-[#B92C14] bg-[#DDE2F2]'
                  : 'border-[#C6CCE4] bg-[#FFFFFF] hover:border-[#565E7D]'
              }`}
            >
              <div className={`font-semibold ${active ? 'text-[#B92C14]' : 'text-[#171A2E]'}`}>
                {item.label}
              </div>
              <div
                className={`font-mono text-[10px] mt-0.5 leading-tight ${
                  isConnected ? 'text-[#B92C14]' : 'text-[#4E5570]'
                }`}
              >
                {item.kind === 'file_only'
                  ? 'File import only'
                  : isConnected
                  ? 'Connected'
                  : 'Not connected yet'}
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Source Detail & Honest Controls */}
      <div className="border border-[#C6CCE4] bg-[#FFFFFF] p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-[#171A2E]">{activeMeta.label}</span>
          <span
            className={`font-mono text-[11px] font-semibold ${
              liveStatus === 'Connected' ? 'text-[#B92C14]' : 'text-[#454B66]'
            }`}
          >
            [{liveStatus}]
          </span>
        </div>

        <p className="text-[11px] text-[#454B66]">{activeMeta.endpointNote}</p>
        <p className="text-[11px] font-mono text-[#4E5570]">
          Fallback: <span className="text-[#20243A]">{fallbackLabel}</span>
        </p>

        {activeMeta.kind !== 'file_only' ? (
          <div className="flex flex-col sm:flex-row gap-2 pt-1">
            <input aria-label="Script resource link or text"
              type="text"
              value={resourceInput}
              onChange={(e) => setResourceInput(e.target.value)}
              placeholder={
                selectedSource === 'google_docs'
                  ? 'Google Doc URL or documentId (requires Google sign-in)'
                  : selectedSource === 'notion'
                  ? 'Notion Page or Database ID (requires Notion integration)'
                  : 'Descript project ID or prompt (requires Descript key/sign-in)'
              }
              className="flex-1 px-2.5 py-1.5 border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] placeholder:text-[#4E5570] font-mono focus:outline-none focus:border-[#B92C14]"
            />
            <button
              type="button"
              onClick={handleAttemptRemotePull}
              disabled={busy}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 font-semibold border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] hover:border-[#B92C14] hover:text-[#B92C14] disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FolderOpen className="w-3.5 h-3.5" />}
              {selectedSource === 'descript' ? 'Check / Send to Descript' : 'Pull Script'}
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold border border-[#B92C14] bg-[#B92C14] text-[#FFFFFF] hover:bg-[#8F210E] cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>
                {selectedSource === 'final_draft'
                  ? 'Import Final Draft (.fdx) or .fountain'
                  : `Import ${activeMeta.label} (.fountain / .fdx)`}
              </span>
              <input aria-label="Upload a script file"
                type="file"
                accept=".fountain,.fdx,.txt"
                onChange={handleFileSelected}
                className="hidden"
              />
            </label>

            <button
              type="button"
              onClick={handleLoadSampleFountain}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] hover:border-[#B92C14] hover:text-[#B92C14] cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-[#B92C14]" />
              Load sample Fountain
            </button>
          </div>
        )}
      </div>

      {/* Quick Fountain / FDX Import Row available regardless of selected source */}
      {activeMeta.kind !== 'file_only' && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#C6CCE4] pt-2 text-[11px]">
          <span className="font-mono text-[#4E5570]">
            Fallback ready now: import a WriterDuet/Celtx <code className="text-[#171A2E]">.fountain</code> or Final Draft <code className="text-[#171A2E]">.fdx</code> file locally.
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] hover:border-[#B92C14] cursor-pointer">
              <Upload className="w-3 h-3 text-[#B92C14]" />
              <span>Import .fountain / .fdx</span>
              <input
                type="file"
                accept=".fountain,.fdx,.txt"
                onChange={handleFileSelected}
                className="hidden"
              />
            </label>
            <button
              type="button"
              onClick={handleLoadSampleFountain}
              disabled={busy}
              className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] hover:border-[#B92C14] cursor-pointer"
            >
              <FileText className="w-3 h-3 text-[#B92C14]" />
              Load sample Fountain
            </button>
          </div>
        </div>
      )}

      {errorMsg && (
        <div role="alert" className="border border-[#B92C14] bg-[#DDE2F2] p-2.5 font-mono text-[11px] text-[#171A2E]">
          <span className="text-[#B92C14]">[NOT CONNECTED]</span> {errorMsg}
        </div>
      )}

      {notice && (
        <div role="status" className="border border-[#8B93B8] bg-[#DDE2F2] p-2.5 font-mono text-[11px] text-[#20243A]">
          {notice}
        </div>
      )}

      {/* Parsed Screenplay Preview */}
      {parsedScript && (
        <div className="border border-[#B92C14]/70 bg-[#FFFFFF] p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#C6CCE4] pb-2">
            <div>
              <span className="font-semibold text-[#171A2E]">{parsedScript.title}</span>
              {loadedFilename && (
                <span className="ml-2 font-mono text-[11px] text-[#4E5570]">({loadedFilename})</span>
              )}
            </div>
            <span className="font-mono text-[11px] text-[#B92C14]">
              {parsedScript.sceneCount} scenes · {parsedScript.dialogueCount} dialogue · {parsedScript.actionCount} action
            </span>
          </div>

          <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
            {parsedScript.scenes.map((sc) => (
              <div key={sc.sceneNumber} className="border border-[#C6CCE4] bg-[#E7EAF6] p-2 space-y-1 text-[11px]">
                <div className="font-mono font-semibold text-[#B92C14]">
                  Scene {sc.sceneNumber}: {sc.heading}
                </div>
                {sc.action.map((act, idx) => (
                  <p key={idx} className="text-[#454B66]">{act}</p>
                ))}
                {sc.dialogue.map((dlg, idx) => (
                  <p key={idx} className="text-[#171A2E]">
                    <span className="font-mono font-semibold text-[#20243A]">{dlg.character}</span>
                    {dlg.parenthetical ? <span className="text-[#4E5570]"> {dlg.parenthetical}</span> : null}
                    : {dlg.line}
                  </p>
                ))}
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                onApplyScriptPrompt(parsedScript.plainTextSummary.slice(0, 1200));
                setNotice(`Applied "${parsedScript.title}" to the Daily Run script direction above.`);
              }}
              className="px-3 py-1.5 font-semibold bg-[#B92C14] text-[#FFFFFF] border border-[#B92C14] hover:bg-[#8F210E] cursor-pointer"
            >
              Use in Built-in Script Step
            </button>
            <button
              type="button"
              onClick={handleSaveParsedToMaterials}
              disabled={savingMaterial}
              className="px-3 py-1.5 font-semibold border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] hover:border-[#B92C14] hover:text-[#B92C14] disabled:opacity-40 cursor-pointer"
            >
              {savingMaterial ? 'Saving...' : 'Save to Material Library'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
