import { useEffect, useMemo, useRef, useState } from 'react';
import type { CreatorWorkspace } from '../types/studio';
import { apiFetchJson, formatApiErrorForUi } from '../lib/apiClient';
import {
  addEntries,
  assessAnalysisAvailability,
  buildClipEntries,
  buildReferenceEntry,
  buildTemplateEntry,
  buildTimelineDownloads,
  chooseHookVariant,
  countModeDraftsWaiting,
  decideEntry,
  deserializeModeQueue,
  markQueued,
  parseAnalysedMetadataJson,
  parseReferenceIntake,
  parseTranscriptText,
  saveRunAsTemplate,
  serializeModeQueue,
  toGenerationRequest,
  type ModeApprovalEntry,
  type ReferenceFileMeta,
} from '../lib/modesPipeline';
import { TemplateLibrary, type ReelTemplate } from '../lib/reelTemplate';
import { planFinishSurfaces } from '../lib/batch25Wiring';
import { CalendarTrialPanel } from './CalendarTrialPanel';
import { TrendAttestationPanel } from './TrendAttestationPanel';
import {
  deserializeTrendAttestationStore,
  emptyTrendAttestationStore,
  serializeTrendAttestationStore,
  type TrendAttestationStore,
} from '../lib/trendAttestationStore';

/**
 * Batch 22A — competitor modes surface: reference recreation,
 * templates, clip finder, one approval queue with hook A/B choice.
 * Plain design-system styling (borders, flat colour, no gradients,
 * no pills). Dry: building plans calls no provider and spends no
 * quota; live reference analysis is honestly unavailable until the
 * server lane is connected. Queue + template library persist on
 * this device per workspace (disclosed below).
 */

const inputCls =
  'min-h-11 w-full border border-[#8B93B8] bg-[#E7EAF6] px-2.5 py-1.5 text-sm text-[#171A2E] focus:border-[#B92C14] focus:outline-none';
const labelCls = 'mb-1 block text-xs font-medium text-[#2B3049]';
const primaryBtn =
  'inline-flex min-h-11 items-center gap-1.5 border border-[#B92C14] bg-[#B92C14] px-4 py-2 text-sm font-semibold text-[#FFFFFF] hover:bg-[#8F210E] disabled:opacity-40';
const secondaryBtn =
  'inline-flex min-h-11 items-center gap-1.5 border border-[#8B93B8] bg-[#DDE2F2] px-3 py-2 text-sm font-medium text-[#171A2E] hover:border-[#B92C14] hover:text-[#B92C14] disabled:opacity-40';
const sectionCls = 'space-y-4 border border-[#C6CCE4] bg-[#FFFFFF] p-5';

const SAMPLE_METADATA = JSON.stringify(
  {
    note: 'SAMPLE structure to try the flow — invented timings/captions, not a real reel. Replace with analysed metadata from a reference you have rights to analyse.',
    durationSec: 15,
    scenes: [
      { startSec: 0, endSec: 3, captionText: 'sample opening caption words here', captionPosition: 'lower_third', captionSizeClass: 'large', captionAnimation: 'word_stagger', textZones: ['lower_center'] },
      { startSec: 3, endSec: 6, captionText: 'sample second caption follows now', captionPosition: 'lower_third', captionSizeClass: 'medium', captionAnimation: 'pop', textZones: ['lower_center'] },
      { startSec: 6, endSec: 9, captionText: 'sample proof caption with receipt', captionPosition: 'bottom', captionSizeClass: 'medium', captionAnimation: 'static', textZones: ['bottom_center'] },
      { startSec: 9, endSec: 12, captionText: 'sample payoff caption lands here', captionPosition: 'lower_third', captionSizeClass: 'medium', captionAnimation: 'karaoke', textZones: ['lower_center'] },
      { startSec: 12, endSec: 15, captionText: 'sample closing caption asks action', captionPosition: 'center', captionSizeClass: 'large', captionAnimation: 'pop', textZones: ['center'] },
    ],
    beatMap: { bpm: 120, beatTimesSec: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10, 10.5, 11, 11.5, 12, 12.5, 13, 13.5, 14, 14.5, 15], confidence: 0.9, method: 'sample' },
  },
  null,
  2,
);

function downloadText(filename: string, text: string, mime: string) {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

interface ModesPanelProps {
  workspace: CreatorWorkspace;
  onWorkspaceUpdated: (ws: CreatorWorkspace) => void;
}

export function ModesPanel({ workspace, onWorkspaceUpdated }: ModesPanelProps) {
  const queueKey = `proofcut.modes.${workspace.id}.queue.v1`;
  const templatesKey = `proofcut.modes.${workspace.id}.templates.v1`;
  const trendKey = `proofcut.modes.${workspace.id}.trend-attestations.v1`;

  const [queue, setQueue] = useState<ModeApprovalEntry[]>([]);
  const [loadReport, setLoadReport] = useState<string[]>([]);
  const [library, setLibrary] = useState<TemplateLibrary>(() => new TemplateLibrary());
  const [templates, setTemplates] = useState<ReelTemplate[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const loadedRef = useRef(false);
  // Batch 32: buyer-attested platform sounds + evidenced trend
  // claims, recorded in TrendAttestationPanel, persisted on this
  // device per workspace (same disclosed pattern as queue/templates).
  const [trendStore, setTrendStore] = useState<TrendAttestationStore>(() =>
    emptyTrendAttestationStore(),
  );
  const [trendLoadReport, setTrendLoadReport] = useState<string[]>([]);

  useEffect(() => {
    try {
      const { queue: saved, report } = deserializeModeQueue(window.localStorage.getItem(queueKey));
      setQueue(saved);
      const libJson = window.localStorage.getItem(templatesKey);
      if (libJson) {
        const { library: lib, report: libReport } = TemplateLibrary.fromJSON(libJson);
        setLibrary(lib);
        setTemplates(lib.list());
        if (libReport.rejected.length) {
          report.push(
            `Template library: ${libReport.loaded} loaded, ${libReport.rejected.length} rejected (${libReport.rejected.map((r) => r.errors.join('; ')).join(' | ')}).`,
          );
        }
      }
      setLoadReport(report);
      // Real asOf date: future-dated/forged saved attestations drop
      // with a report instead of loading clean (batch 37).
      const trend = deserializeTrendAttestationStore(window.localStorage.getItem(trendKey), {
        asOfDate: new Date().toISOString().slice(0, 10),
      });
      setTrendStore(trend.store);
      setTrendLoadReport(trend.report);
    } catch {
      setLoadReport(['Saved mode queue/templates could not be read on this device — started empty.']);
    }
    loadedRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspace.id]);

  const persistQueue = (next: ModeApprovalEntry[]) => {
    setQueue(next);
    try {
      window.localStorage.setItem(queueKey, serializeModeQueue(next));
    } catch {
      /* private mode: queue lives for this session only */
    }
  };
  const persistTrendStore = (next: TrendAttestationStore) => {
    setTrendStore(next);
    try {
      window.localStorage.setItem(trendKey, serializeTrendAttestationStore(next));
    } catch {
      /* private mode: attestations live for this session only */
    }
  };
  const persistLibrary = (lib: TemplateLibrary) => {
    setLibrary(lib);
    setTemplates(lib.list());
    try {
      window.localStorage.setItem(templatesKey, lib.toJSON());
    } catch {
      /* private mode */
    }
  };
  const applyOp = (result: { queue: ModeApprovalEntry[]; ok: boolean; error?: string; notice?: string }) => {
    if (result.ok) {
      persistQueue(result.queue);
      setNotice(result.notice ?? null);
      setError(null);
    } else {
      setError(result.error ?? 'That did not work.');
      setNotice(null);
    }
  };

  // ── Provider status (honest availability; no quota snapshot exists) ──
  const [providerConfigured, setProviderConfigured] = useState<boolean | null>(null);
  useEffect(() => {
    let active = true;
    fetch('/api/setup/status')
      .then((r) => r.json())
      .then((d) => {
        if (!active || !Array.isArray(d.checks)) return;
        const gemini = d.checks.find((c: { id: string }) => c.id === 'gemini-api');
        if (!gemini) return;
        setProviderConfigured(gemini.status !== 'Not connected yet');
      })
      .catch(() => {
        if (active) setProviderConfigured(null);
      });
    return () => {
      active = false;
    };
  }, []);

  // ── Reference mode state ────────────────────────────────────────────
  const [refUrl, setRefUrl] = useState('');
  const [refFile, setRefFile] = useState<ReferenceFileMeta | null>(null);
  const [refHandle, setRefHandle] = useState('');
  const [refRights, setRefRights] = useState(false);
  const [refTopic, setRefTopic] = useState('');
  const [refDetail, setRefDetail] = useState('');
  const [refLines, setRefLines] = useState('');
  const [refMetadata, setRefMetadata] = useState('');

  const intake = useMemo(
    () =>
      parseReferenceIntake({
        url: refUrl,
        file: refFile,
        creatorHandle: refHandle,
        rightsAck: refRights,
      }),
    [refUrl, refFile, refHandle, refRights],
  );
  const availability = useMemo(
    () =>
      assessAnalysisAvailability({
        intakeOk: intake.ok,
        hasAnalysedMetadata: refMetadata.trim().length > 0,
        cacheHit: false,
        analysisLaneConnected: false,
        providerConfigured,
        quota: null,
      }),
    [intake.ok, refMetadata, providerConfigured],
  );

  function handleBuildReference() {
    setError(null);
    setNotice(null);
    const parsed = parseAnalysedMetadataJson(refMetadata);
    if (!parsed.ok || !parsed.analysis) {
      setError(parsed.errors.join(' '));
      return;
    }
    if (!refTopic.trim()) {
      setError('Give your recreation a topic — the structure is copied, the subject is yours.');
      return;
    }
    const lines = refLines.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const entry = buildReferenceEntry({
      intake,
      analysis: parsed.analysis,
      buyer: {
        topic: refTopic.trim(),
        detail: refDetail.trim() || undefined,
        scriptLines: lines.length ? lines : undefined,
        captionLines: lines.length ? lines : undefined,
        alignToBeats: true,
      },
      // Batch 31/32: recorded workspace audio materials + buyer-
      // attested platform sounds + evidenced trend claims (recorded
      // in TrendAttestationPanel) supply the trend catalogue
      // (empty = unmeasured, nothing invented).
      trendCatalogue: {
        materials: workspace.materials,
        platformSounds: trendStore.platformSounds,
        trendClaimsByTrackId: trendStore.trendClaimsByTrackId,
        niche: workspace.niche || undefined,
        asOfDate: new Date().toISOString().slice(0, 10),
      },
    });
    applyOp(addEntries(queue, [entry]));
  }

  // ── Template mode state ─────────────────────────────────────────────
  const [sourceRunId, setSourceRunId] = useState('');
  const [templateName, setTemplateName] = useState('');
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [tplTopic, setTplTopic] = useState('');
  const [tplDetail, setTplDetail] = useState('');
  const [tplTexts, setTplTexts] = useState<Record<string, string>>({});
  const [tplFootage, setTplFootage] = useState('');
  const [tplBgmBpm, setTplBgmBpm] = useState('');
  const [tplBgmLicence, setTplBgmLicence] = useState('');
  const [tplBgmCommercial, setTplBgmCommercial] = useState(false);
  const selectedTemplate = templates.find((t) => t.id === selectedTemplateId) ?? null;
  const usableRuns = workspace.reelRuns.filter((r) => r.scenes.length > 0);

  function handleSaveTemplate() {
    setError(null);
    setNotice(null);
    const run = usableRuns.find((r) => r.id === sourceRunId) ?? usableRuns[0];
    if (!run) {
      setError('No reel with scenes in this workspace yet — generate one first, then save it as a template.');
      return;
    }
    const result = saveRunAsTemplate(
      library,
      {
        id: run.id,
        title: run.title,
        hook: run.hook,
        scenes: run.scenes,
        buyerDetail: run.buyerDetail,
        karaokeStyle: run.karaokeStyle,
        loopStrategy: run.loopStrategy,
        targetPacingSec: run.targetPacingSec,
        musicTrack: run.musicTrack
          ? { bpm: run.musicTrack.bpm, beatTimestampsSec: run.beatTimestampsSec, licence: run.musicTrack.licence }
          : undefined,
      },
      {
        name: templateName.trim() || run.title || 'Untitled template',
        niche: workspace.niche || 'general',
        format: 'reel',
      },
    );
    if (!result.ok) {
      setError(result.errors.join(' '));
      return;
    }
    persistLibrary(library);
    setSelectedTemplateId(result.template!.id);
    setNotice(`Template saved. ${result.disclosures.join(' ')}`);
  }

  function handleApplyTemplate() {
    setError(null);
    setNotice(null);
    if (!selectedTemplate) {
      setError('Pick a template from the library first.');
      return;
    }
    const footage = tplFootage
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((line, i) => {
        const [id, dur, w, h, licence, commercial] = line.split(',').map((p) => p.trim());
        return {
          id: id || `clip-${i + 1}`,
          durationSec: Number(dur) || 0,
          width: Number(w) || 1080,
          height: Number(h) || 1920,
          licence: licence || undefined,
          commercialAllowed: commercial?.toLowerCase() === 'yes',
        };
      });
    const entry = buildTemplateEntry({
      template: selectedTemplate,
      apply: {
        topic: tplTopic.trim(),
        buyerDetail: tplDetail.trim() || undefined,
        texts: tplTexts,
        footage,
        bgm:
          tplBgmBpm || tplBgmLicence
            ? {
                bpm: tplBgmBpm ? Number(tplBgmBpm) : null,
                licence: tplBgmLicence || undefined,
                commercialAllowed: tplBgmCommercial,
              }
            : undefined,
      },
    });
    library.recordApply(selectedTemplate.id);
    persistLibrary(library);
    applyOp(addEntries(queue, [entry]));
  }

  // ── Clip finder state ───────────────────────────────────────────────
  const [clipTranscript, setClipTranscript] = useState('');
  const [clipDuration, setClipDuration] = useState('');
  const [clipSource, setClipSource] = useState('');
  const [clipRights, setClipRights] = useState(false);
  const [clipHashtags, setClipHashtags] = useState('');
  const [clipNotes, setClipNotes] = useState<string[]>([]);

  function handleFindClips() {
    setError(null);
    setNotice(null);
    const parsed = parseTranscriptText(clipTranscript, {
      totalDurationSec: clipDuration ? Number(clipDuration) : undefined,
    });
    if (!parsed.ok) {
      setError(parsed.errors.join(' '));
      return;
    }
    const result = buildClipEntries({
      segments: parsed.segments,
      sourceLabel: clipSource.trim() || 'long-form source',
      rightsAck: clipRights,
      niche: workspace.niche || 'general',
      nicheHashtags: clipHashtags.split(/[,\s]+/).map((h) => h.replace(/^#/, '')).filter(Boolean),
    });
    setClipNotes([...parsed.notes, ...result.notes, `${result.suppressedCount} overlapping window(s) suppressed by dedupe (audited in the planner).`]);
    if (!result.ok) {
      setError(result.errors.join(' '));
      return;
    }
    if (result.entries.length === 0) {
      setError('No complete-sentence 30–60s moment fits this transcript. Nothing was invented to fill the gap.');
      return;
    }
    applyOp(addEntries(queue, result.entries));
  }

  // ── Generation queueing ─────────────────────────────────────────────
  const [queueingId, setQueueingId] = useState<string | null>(null);
  const [finishChecklist, setFinishChecklist] = useState('');
  const [finishComment, setFinishComment] = useState('');
  const [finishLocale, setFinishLocale] = useState('hi-IN');
  const [finishNotes, setFinishNotes] = useState<string[]>([]);
  function handleFinishSurfaces() {
    const items = finishChecklist.split('\n').map((x) => x.trim()).filter(Boolean);
    const plan = planFinishSurfaces({
      checklist: items.length ? { title: 'Checklist', items } : undefined,
      comments: finishComment.trim() ? [{ id: 'buyer-comment-1', text: finishComment.trim() }] : undefined,
      localisation: { scenes: [{ id: 'scene-1', spokenLine: finishComment }], targetLocale: finishLocale, licenceTerritory: 'unknown' },
    });
    setFinishNotes([
      plan.disclosure,
      ...(plan.checklist ? [`Checklist frame: ${plan.checklist.verdict}, hold ${plan.checklist.holdDurationSec}s, ${plan.checklist.overflowItems.length} overflow item(s) disclosed.`] : []),
      ...(plan.commentReplies ? plan.commentReplies.plans.map((x) => `Comment reply: ${x.status} — ${x.detail}`) : []),
      ...(plan.localisation ? [`Localisation ${plan.localisation.targetLocale}: ${plan.localisation.verdict} (${plan.localisation.readinessScore}/100 readiness heuristic). ${plan.localisation.fixes.join(' ')}`] : []),
      ...plan.blockedReasons.map((r) => `Blocked: ${r}`),
    ]);
  }
  async function handleQueueGeneration(entry: ModeApprovalEntry) {
    setError(null);
    setNotice(null);
    const request = toGenerationRequest(entry);
    if (!request.ok || !request.sourceText) {
      setError(request.error ?? 'This entry cannot go to generation yet.');
      return;
    }
    setQueueingId(entry.id);
    try {
      const data = await apiFetchJson<{ addedJobs: { id: string }[]; workspace: CreatorWorkspace }>(
        `/api/creators/${workspace.id}/batch-queue`,
        {
          method: 'POST',
          body: {
            items: [request.sourceText],
            sourceType: entry.kind === 'clip' ? 'long_video_transcript' : 'topic_prompt',
          },
        },
      );
      onWorkspaceUpdated(data.workspace);
      const jobId = data.addedJobs[0]?.id ?? 'queued';
      const marked = markQueued(queue, entry.id, jobId);
      if (marked.ok) persistQueue(marked.queue);
      setNotice(`${marked.notice ?? 'Queued.'} ${request.disclosures.join(' ')}`);
    } catch (err) {
      setError(formatApiErrorForUi(err));
    } finally {
      setQueueingId(null);
    }
  }

  function handleTimelineDownload(entry: ModeApprovalEntry, kind: 'xml' | 'json' | 'jsx') {
    const downloads = buildTimelineDownloads(entry);
    if (!downloads.ok) {
      setError(downloads.error ?? 'Timeline export unavailable.');
      return;
    }
    const base = entry.id;
    if (kind === 'xml') downloadText(`${base}-premiere.xml`, downloads.premiereXml!, 'application/xml');
    if (kind === 'json') downloadText(`${base}-after-effects.json`, downloads.afterEffectsJson!, 'application/json');
    if (kind === 'jsx') downloadText(`${base}-after-effects.jsx`, downloads.afterEffectsJsx!, 'text/plain');
    setNotice(downloads.disclosures.join(' '));
    setError(null);
  }

  const waiting = countModeDraftsWaiting(queue);

  return (
    <div className="space-y-6">
      <section className={sectionCls}>
        <h3 className="border-b border-[#C6CCE4] pb-2 text-sm font-semibold text-[#171A2E]">
          Reference, templates &amp; clips
        </h3>
        <p className="text-sm text-[#454B66]">
          Recreate a reference reel&apos;s structure with your own material, refill a saved template, or find
          clip moments in a long video. Every result lands in the approval queue below with hook A/B variants
          to choose from. Nothing auto-publishes; approving sends an entry to generation only, and the
          generated draft waits for its own approval.
        </p>
        <p className="text-xs text-[#454B66]">
          The mode queue and template library are saved on this device for this workspace
          {waiting > 0 ? ` — ${waiting} entr${waiting === 1 ? 'y' : 'ies'} waiting for your decision.` : '.'}
        </p>
        {loadReport.length > 0 && (
          <ul className="list-disc space-y-1 pl-5 text-xs text-[#991B1B]" role="status">
            {loadReport.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        )}
        {notice && (
          <p role="status" className="border border-[#8B93B8] bg-[#E7EAF6] p-2.5 text-xs text-[#171A2E]">
            {notice}
          </p>
        )}
        {error && (
          <p role="alert" className="border border-[#991B1B] bg-[#FDECEA] p-2.5 text-xs text-[#991B1B]">
            {error}
          </p>
        )}
      </section>

      {/* ── Reference mode ─────────────────────────────────────────── */}
      <section className={sectionCls} aria-labelledby="modes-reference-title">
        <h3 id="modes-reference-title" className="border-b border-[#C6CCE4] pb-2 text-sm font-semibold text-[#171A2E]">
          1. Recreate a reference reel (structure only)
        </h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="modes-ref-url" className={labelCls}>Reference link (Instagram / YouTube Shorts / TikTok)</label>
            <input id="modes-ref-url" className={inputCls} value={refUrl} onChange={(e) => setRefUrl(e.target.value)} placeholder="https://www.instagram.com/reel/…" />
          </div>
          <div>
            <label htmlFor="modes-ref-file" className={labelCls}>…or a video file you have rights to analyse (metadata only here, not uploaded)</label>
            <input
              id="modes-ref-file"
              type="file"
              accept="video/*"
              className={inputCls}
              onChange={(e) => {
                const f = e.target.files?.[0];
                setRefFile(f ? { name: f.name, sizeBytes: f.size, mimeType: f.type } : null);
              }}
            />
          </div>
          <div>
            <label htmlFor="modes-ref-handle" className={labelCls}>Reference creator handle (optional)</label>
            <input id="modes-ref-handle" className={inputCls} value={refHandle} onChange={(e) => setRefHandle(e.target.value)} placeholder="@creator" />
          </div>
          <div>
            <label htmlFor="modes-ref-topic" className={labelCls}>Your topic (your subject, their structure)</label>
            <input id="modes-ref-topic" className={inputCls} value={refTopic} onChange={(e) => setRefTopic(e.target.value)} placeholder="e.g. why idle savings lose to inflation" />
          </div>
        </div>
        <div>
          <label htmlFor="modes-ref-detail" className={labelCls}>Your detail — real figures, used verbatim or not at all</label>
          <textarea id="modes-ref-detail" rows={2} className={inputCls} value={refDetail} onChange={(e) => setRefDetail(e.target.value)} placeholder="e.g. I kept 40,000 rupees in savings and earned 1,200 rupees interest" />
        </div>
        <div>
          <label htmlFor="modes-ref-lines" className={labelCls}>Your lines, one per scene (optional — missing scenes stay named placeholders)</label>
          <textarea id="modes-ref-lines" rows={3} className={inputCls} value={refLines} onChange={(e) => setRefLines(e.target.value)} />
        </div>
        <label className="flex min-h-11 items-start gap-2 text-sm text-[#2B3049]">
          <input type="checkbox" className="mt-1" checked={refRights} onChange={(e) => setRefRights(e.target.checked)} />
          <span>
            I have the right to analyse this reference, and only its structure (timings, rhythm, caption
            grammar, beats) will be copied — never its words, footage or music.
          </span>
        </label>
        {(intake.errors.length > 0 || availability.reasons.length > 0) && (
          <div className="border border-[#8B93B8] bg-[#E7EAF6] p-3 text-xs text-[#171A2E]" role="status">
            <p className="font-semibold">
              Analysis availability: {availability.state.replace(/_/g, ' ')}
              {intake.platform ? ` · platform ${intake.platform}` : ''}
              {intake.cacheKey ? ` · cache key ${intake.cacheKey}` : ''}
            </p>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              {intake.errors.map((e, i) => (
                <li key={`e${i}`} className="text-[#991B1B]">{e}</li>
              ))}
              {availability.reasons.map((r, i) => (
                <li key={`r${i}`}>{r}</li>
              ))}
              <li>{availability.quotaPlan.note}</li>
            </ul>
          </div>
        )}
        <div>
          <label htmlFor="modes-ref-metadata" className={labelCls}>
            Analysed metadata JSON (scene timings/captions/beats) — builds the plan dry at 0 quota
          </label>
          <textarea id="modes-ref-metadata" rows={5} className={`${inputCls} font-mono text-xs`} value={refMetadata} onChange={(e) => setRefMetadata(e.target.value)} placeholder='{"scenes":[{"startSec":0,"endSec":3,"captionText":"…"}]}' />
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={secondaryBtn} onClick={() => setRefMetadata(SAMPLE_METADATA)}>
            Load sample structure
          </button>
          <button
            type="button"
            className={primaryBtn}
            disabled={!intake.ok || !availability.canPlanNow || !refTopic.trim()}
            title={
              !intake.ok
                ? 'Fix the intake above first.'
                : !availability.canPlanNow
                  ? 'Paste analysed metadata — live analysis is unavailable in this build.'
                  : !refTopic.trim()
                    ? 'Give your recreation a topic first.'
                    : undefined
            }
            onClick={handleBuildReference}
          >
            Build recreation plan for approval
          </button>
        </div>
      </section>

      {/* ── Template mode ──────────────────────────────────────────── */}
      <section className={sectionCls} aria-labelledby="modes-template-title">
        <h3 id="modes-template-title" className="border-b border-[#C6CCE4] pb-2 text-sm font-semibold text-[#171A2E]">
          2. Templates (save once, refill slots)
        </h3>
        <p className="text-xs text-[#454B66]">
          A template stores structure only — clip/text/number/BGM slots, never the source captions or
          figures, and it grants no licence.
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="modes-tpl-run" className={labelCls}>Save a reel from this workspace as a template</label>
            <select id="modes-tpl-run" className={inputCls} value={sourceRunId} onChange={(e) => setSourceRunId(e.target.value)}>
              <option value="">{usableRuns.length ? 'First reel with scenes' : 'No reels with scenes yet'}</option>
              {usableRuns.map((r) => (
                <option key={r.id} value={r.id}>{r.title || r.id} ({r.scenes.length} scenes)</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="modes-tpl-name" className={labelCls}>Template name</label>
            <input id="modes-tpl-name" className={inputCls} value={templateName} onChange={(e) => setTemplateName(e.target.value)} />
          </div>
          <div className="flex items-end">
            <button type="button" className={secondaryBtn} disabled={usableRuns.length === 0} onClick={handleSaveTemplate}>
              Save as template
            </button>
          </div>
        </div>
        <div>
          <label htmlFor="modes-tpl-select" className={labelCls}>Template library ({templates.length})</label>
          <select id="modes-tpl-select" className={inputCls} value={selectedTemplateId} onChange={(e) => setSelectedTemplateId(e.target.value)}>
            <option value="">Pick a template to apply…</option>
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} — {t.clipSlots.length} scenes, {t.totalDurationSec}s, applied {t.applyCount}x ({t.structureHash})
              </option>
            ))}
          </select>
        </div>
        {selectedTemplate && (
          <>
            <p className="text-xs text-[#454B66]">
              Slots: {selectedTemplate.clipSlots.map((s) => `${s.role} ${s.durationSec}s`).join(' · ')}
              {selectedTemplate.numberSlots.length
                ? ` · number slots: ${selectedTemplate.numberSlots.map((n) => n.labelHint || n.fieldKey).join(', ')} (bound verbatim from your new detail)`
                : ''}
              {` · BGM ${selectedTemplate.bgmSlot.bpm ? `~${selectedTemplate.bgmSlot.bpm} BPM` : 'BPM unknown'}, ${selectedTemplate.bgmSlot.energy} energy.`}
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="modes-tpl-topic" className={labelCls}>New topic</label>
                <input id="modes-tpl-topic" className={inputCls} value={tplTopic} onChange={(e) => setTplTopic(e.target.value)} />
              </div>
              <div>
                <label htmlFor="modes-tpl-detail" className={labelCls}>New detail (figures verbatim)</label>
                <input id="modes-tpl-detail" className={inputCls} value={tplDetail} onChange={(e) => setTplDetail(e.target.value)} />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {selectedTemplate.textSlots.map((slot) => (
                <div key={slot.id}>
                  <label htmlFor={`modes-tpl-text-${slot.id}`} className={labelCls}>
                    Scene {slot.sceneIndex + 1} {slot.kind} ({slot.shapeNote}, max {slot.maxChars} chars)
                  </label>
                  <input
                    id={`modes-tpl-text-${slot.id}`}
                    className={inputCls}
                    value={tplTexts[slot.id] ?? ''}
                    onChange={(e) => setTplTexts((prev) => ({ ...prev, [slot.id]: e.target.value }))}
                  />
                </div>
              ))}
            </div>
            <div>
              <label htmlFor="modes-tpl-footage" className={labelCls}>
                Your footage, one clip per line: id, durationSec, width, height, licence, commercial yes/no
              </label>
              <textarea id="modes-tpl-footage" rows={2} className={`${inputCls} font-mono text-xs`} value={tplFootage} onChange={(e) => setTplFootage(e.target.value)} placeholder="my-hook-take, 3, 1080, 1920, own footage, yes" />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="modes-tpl-bgm-bpm" className={labelCls}>New BGM BPM (blank = unknown)</label>
                <input id="modes-tpl-bgm-bpm" type="number" className={inputCls} value={tplBgmBpm} onChange={(e) => setTplBgmBpm(e.target.value)} />
              </div>
              <div>
                <label htmlFor="modes-tpl-bgm-licence" className={labelCls}>New BGM licence</label>
                <input id="modes-tpl-bgm-licence" className={inputCls} value={tplBgmLicence} onChange={(e) => setTplBgmLicence(e.target.value)} placeholder="e.g. licensed library track" />
              </div>
              <label className="flex min-h-11 items-end gap-2 pb-2 text-sm text-[#2B3049]">
                <input type="checkbox" checked={tplBgmCommercial} onChange={(e) => setTplBgmCommercial(e.target.checked)} />
                <span>BGM commercial use confirmed</span>
              </label>
            </div>
            <button type="button" className={primaryBtn} disabled={!tplTopic.trim()} onClick={handleApplyTemplate}>
              Apply template for approval
            </button>
          </>
        )}
      </section>

      {/* ── Clip finder ────────────────────────────────────────────── */}
      <section className={sectionCls} aria-labelledby="modes-clip-title">
        <h3 id="modes-clip-title" className="border-b border-[#C6CCE4] pb-2 text-sm font-semibold text-[#171A2E]">
          3. Find clips in a long video
        </h3>
        <div>
          <label htmlFor="modes-clip-transcript" className={labelCls}>
            Transcript — timestamped lines (0:05-0:12 text, or [5s] text), or plain text with a total duration
          </label>
          <textarea id="modes-clip-transcript" rows={6} className={`${inputCls} font-mono text-xs`} value={clipTranscript} onChange={(e) => setClipTranscript(e.target.value)} />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="modes-clip-duration" className={labelCls}>Total duration sec (plain text only)</label>
            <input id="modes-clip-duration" type="number" className={inputCls} value={clipDuration} onChange={(e) => setClipDuration(e.target.value)} />
          </div>
          <div>
            <label htmlFor="modes-clip-source" className={labelCls}>Source label</label>
            <input id="modes-clip-source" className={inputCls} value={clipSource} onChange={(e) => setClipSource(e.target.value)} placeholder="e.g. my podcast episode 12" />
          </div>
          <div>
            <label htmlFor="modes-clip-hashtags" className={labelCls}>Allowed niche hashtags (comma separated)</label>
            <input id="modes-clip-hashtags" className={inputCls} value={clipHashtags} onChange={(e) => setClipHashtags(e.target.value)} placeholder="personalfinance, saving" />
          </div>
        </div>
        <label className="flex min-h-11 items-start gap-2 text-sm text-[#2B3049]">
          <input type="checkbox" className="mt-1" checked={clipRights} onChange={(e) => setClipRights(e.target.checked)} />
          <span>This long-form source is my own or licensed for clipping. Candidates carry licence unknown until I confirm.</span>
        </label>
        {clipNotes.length > 0 && (
          <ul className="list-disc space-y-1 pl-5 text-xs text-[#454B66]" role="status">
            {clipNotes.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        )}
        <button type="button" className={primaryBtn} disabled={!clipTranscript.trim()} onClick={handleFindClips}>
          Find clip candidates for approval
        </button>
      </section>

      {/* ── Approval queue ─────────────────────────────────────────── */}
      <section className={sectionCls} aria-labelledby="modes-queue-title">
        <h3 id="modes-queue-title" className="border-b border-[#C6CCE4] pb-2 text-sm font-semibold text-[#171A2E]">
          4. Approval queue ({queue.length})
        </h3>
        {queue.length === 0 ? (
          <p className="text-sm text-[#454B66]">
            Nothing waiting. Build a recreation, apply a template, or find clips above — each lands here
            for your decision, with hook A/B variants. Auto-publish is off.
          </p>
        ) : (
          <div className="space-y-4">
            {queue.map((entry) => (
              <article key={entry.id} className="space-y-3 border border-[#C6CCE4] bg-[#FFFFFF] p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h4 className="text-sm font-semibold text-[#171A2E]">{entry.title}</h4>
                  <span className="font-mono text-xs text-[#B92C14]">
                    [{entry.kind.toUpperCase()} · {entry.status.replace(/_/g, ' ').toUpperCase()}]
                  </span>
                </div>
                <ul className="list-disc space-y-1 pl-5 text-sm text-[#2B3049]">
                  {entry.summary.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
                {entry.blockers.length > 0 && (
                  <div className="border border-[#991B1B] bg-[#FDECEA] p-3 text-xs text-[#991B1B]">
                    <p className="font-semibold">Blocked — cannot be approved:</p>
                    <ul className="mt-1 list-disc space-y-1 pl-5">
                      {entry.blockers.map((b, i) => (
                        <li key={i}>{b}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {entry.warnings.length > 0 && (
                  <ul className="list-disc space-y-1 pl-5 text-xs text-[#454B66]">
                    {entry.warnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                )}
                {entry.scriptAudit && (
                  <div className="border border-[#C6CCE4] bg-[#E7EAF6] p-3 text-xs text-[#454B66] space-y-1">
                    <p className="font-semibold text-[#171A2E]">
                      Script audit — dry rubric {entry.scriptAudit.rubric.total}/10 · payoff{' '}
                      {entry.scriptAudit.payoff.verdict} · coherence{' '}
                      {entry.scriptAudit.coherence.passed
                        ? 'passed'
                        : `${entry.scriptAudit.coherence.flagged.length} line(s) flagged`}
                    </p>
                    <p className="font-mono text-[11px]">
                      Hook {entry.scriptAudit.rubric.components.hook.score}/{entry.scriptAudit.rubric.components.hook.max} ·
                      Retention {entry.scriptAudit.rubric.components.retention.score}/{entry.scriptAudit.rubric.components.retention.max} ·
                      Payoff {entry.scriptAudit.rubric.components.payoff.score}/{entry.scriptAudit.rubric.components.payoff.max} ·
                      Voice {entry.scriptAudit.rubric.components.voice.score}/{entry.scriptAudit.rubric.components.voice.max}
                    </p>
                    <p>{entry.scriptAudit.rubric.label} Pre-generation read — the generated draft is re-audited before approval; agency blocks on flagged lines/payoff fail, personal warns.</p>
                  </div>
                )}
                {entry.hookVariants.length > 0 && (
                  <fieldset className="border border-[#C6CCE4] p-3">
                    <legend className="px-1 text-xs font-semibold text-[#171A2E]">
                      Hook A/B — pick one (winner pre-selected as draft)
                    </legend>
                    <div className="space-y-2">
                      {entry.hookVariants.map((variant) => (
                        <label key={variant.id} className="flex min-h-11 items-start gap-2 text-sm text-[#2B3049]">
                          <input
                            type="radio"
                            name={`hook-${entry.id}`}
                            className="mt-1"
                            checked={entry.chosenHookId === variant.id}
                            disabled={
                              entry.status !== 'pending_creator_approval' &&
                              entry.status !== 'changes_requested'
                            }
                            onChange={() => applyOp(chooseHookVariant(queue, entry.id, variant.id))}
                          />
                          <span>
                            <strong>{variant.shape.replace(/_/g, ' ')}</strong>
                            {variant.tournamentRank === 1 ? ' (tournament winner)' : ''} — {variant.text}
                            <span className="block text-xs text-[#454B66]">
                              Dry hook score {variant.hook.score}/100 · {variant.note}
                            </span>
                          </span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                )}
                <details className="text-xs text-[#454B66]">
                  <summary className="min-h-11 cursor-pointer py-2 font-medium text-[#2B3049]">
                    Disclosures &amp; licence notes
                  </summary>
                  <ul className="list-disc space-y-1 pl-5">
                    {entry.disclosures.map((d, i) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ul>
                </details>
                <div className="flex flex-wrap gap-2">
                  {(entry.status === 'pending_creator_approval' || entry.status === 'changes_requested') && (
                    <>
                      <button
                        type="button"
                        className={primaryBtn}
                        disabled={entry.blockers.length > 0}
                        title={entry.blockers.length ? entry.blockers[0] : undefined}
                        onClick={() => applyOp(decideEntry(queue, entry.id, 'approve'))}
                      >
                        Approve for generation
                      </button>
                      <button type="button" className={secondaryBtn} onClick={() => applyOp(decideEntry(queue, entry.id, 'request_changes'))}>
                        Ask for changes
                      </button>
                      <button type="button" className={secondaryBtn} onClick={() => applyOp(decideEntry(queue, entry.id, 'reject'))}>
                        Reject
                      </button>
                    </>
                  )}
                  {entry.status === 'blocked' && (
                    <button type="button" className={secondaryBtn} onClick={() => applyOp(decideEntry(queue, entry.id, 'reject'))}>
                      Reject blocked entry
                    </button>
                  )}
                  {entry.status === 'approved_for_generation' && (
                    <button
                      type="button"
                      className={primaryBtn}
                      disabled={queueingId === entry.id}
                      onClick={() => handleQueueGeneration(entry)}
                    >
                      {queueingId === entry.id ? 'Queueing…' : 'Queue for generation'}
                    </button>
                  )}
                  {entry.status === 'queued_for_generation' && (
                    <p className="text-xs text-[#454B66]">
                      Queued as job {entry.queuedJobId}. Process it from “Make several at once” — the draft
                      then waits for approval. Nothing posts automatically.
                    </p>
                  )}
                  {entry.kind === 'reference' && entry.blockers.length === 0 && (
                    <>
                      <button type="button" className={secondaryBtn} onClick={() => handleTimelineDownload(entry, 'xml')}>
                        Premiere XML
                      </button>
                      <button type="button" className={secondaryBtn} onClick={() => handleTimelineDownload(entry, 'json')}>
                        After Effects JSON
                      </button>
                      <button type="button" className={secondaryBtn} onClick={() => handleTimelineDownload(entry, 'jsx')}>
                        After Effects script
                      </button>
                    </>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* ── Batch 32: trend attestation / claim recording ─────────── */}
      <TrendAttestationPanel
        store={trendStore}
        onStoreChange={persistTrendStore}
        loadReport={trendLoadReport}
        materialTracks={workspace.materials
          .filter((m) => m.mediaKind === 'audio' || m.kind === 'licensed_music_track')
          .map((m) => ({
            id: m.id,
            title: m.title,
            licence: m.licence || null,
            originLabel: 'recorded workspace audio material',
          }))}
      />

      <section className={sectionCls} aria-labelledby="modes-finish-title">
        <h3 id="modes-finish-title" className="border-b border-[#C6CCE4] pb-2 text-sm font-semibold text-[#171A2E]">
          5. Finish surfaces — checklist, comment reply, localisation
        </h3>
        <p className="text-sm text-[#454B66]">Dry plans from your own inputs. Series chaining and white-label export run through the same planner with buyer-supplied payoffs and recorded brand permission; missing inputs block, never invent. Nothing auto-posts.</p>
        <label className={labelCls}>Checklist items (one per line)<textarea className={inputCls} rows={4} value={finishChecklist} onChange={(e) => setFinishChecklist(e.target.value)} /></label>
        <label className={labelCls}>Buyer comment to reply to<textarea className={inputCls} rows={2} value={finishComment} onChange={(e) => setFinishComment(e.target.value)} /></label>
        <label className={labelCls}>Target locale<input className={inputCls} value={finishLocale} onChange={(e) => setFinishLocale(e.target.value)} /></label>
        <button type="button" className={primaryBtn} onClick={handleFinishSurfaces}>Plan finish surfaces</button>
        {finishNotes.length > 0 && (<ul className="list-disc space-y-1 pl-5 text-xs text-[#454B66]" role="status">{finishNotes.map((n, i) => (<li key={i}>{n}</li>))}</ul>)}
      </section>

      {/* ── Batch calendar + first-3s trial (batch 26B) ────────────── */}
      <CalendarTrialPanel key={workspace.id} workspace={workspace} />
    </div>
  );
}
