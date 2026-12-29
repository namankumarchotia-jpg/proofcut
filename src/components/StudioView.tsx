import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Download, History, Loader2, Music, RefreshCw, Send, XCircle } from 'lucide-react';
import type {
  CaptionAnimationStyleId,
  CreatorWorkspace,
  KaraokeCaptionStyleId,
  ReelRun,
  ThumbnailOption,
  ThumbnailOptionKind,
} from '../types/studio';
import { CAPTION_ANIMATION_SPECS } from '../lib/editingEffects';
import {
  formatInr,
  formatUsd,
  getKeySourceDisplayLabel,
  summarizeRunModels,
} from '../lib/costCalculator';
import { apiFetchJson, formatApiErrorForUi, makeReelAndWait, type MakeReelJobStatus } from '../lib/apiClient';
import { BehindTheScenesPanel } from './BehindTheScenesPanel';
import { LatestDraftEntry, selectLatestDraft, type LatestDraft } from './LatestDraftEntry';
import { CreatorShotListPanel } from './CreatorShotListPanel';
import { PerSceneTakeIntakePanel } from './PerSceneTakeIntakePanel';
import { extractMicroTakesFromQualityPlan, type MicroTakeFeedItem } from '../lib/microTakesFeed';
import { canApproveReel } from '../lib/critiqueRules';
import { scriptGateForRun } from '../lib/scriptAuditGate';
import { approvalAuditsForRun } from '../lib/batch25Wiring';
import { describeAudioHookEvidence } from '../lib/audioHookEvidence';
import type { ProofCutMode } from '../lib/personalMode';
import { plainCoherenceReason, plainCoherenceSummary } from '../lib/coherenceLint';
import {
  GENERATION_STAGES,
  buildApprovalAssets,
  describeApprovalState,
  filterStyleCards,
  generateButtonState,
  generationStageIndex,
  pacingPreview,
  resolveEffectivePacing,
  styleCard,
} from '../lib/studioUx';
import {
  RECIPE_PRESET_IDS,
  RECIPE_PRESET_LABELS,
  suggestRecipePreset,
  type ReelRecipePresetId,
} from '../lib/reelRecipe';
import {
  TYPE_SCALE_PRESETS,
  TYPE_SCALE_PRESET_IDS,
  suggestTypeScalePreset,
  type TypeScalePresetId,
} from '../lib/typeScale';
import {
  buildClipHandoverPack,
  buildSafeHashtagPack,
  computeClipRetentionCurve,
  createDefaultBrandKit,
} from '../lib/desktopFeatures';
import { hasRealEyesAndEarsEvidence } from '../lib/eyesAndEars';
import { assessStakeIntake, buildStakeIntakePlan } from '../lib/stakeIntake';
import { StakeIntakeFields } from './StakeIntakeFields';
import { planLearnedPacing, visionStatusLabel } from '../lib/generationQuality';
import { computeHookScore, computeRetentionRead } from '../lib/hookScore';
import { exportScriptToFountain } from '../lib/screenplayParser';
import { ThemePicker } from './ThemePicker';
import { fullAutoMakeReelPayload, type FullAutoConcept } from '../lib/fullAuto';
// v3/v4 bundle split: heavy panels that are below the fold, collapsed, or
// only needed for a selected draft load on demand, not with Create.
// ThemePicker stays eager — it is step 2 of the wizard.
const TimelineEditorPanel = lazy(() =>
  import('./TimelineEditorPanel').then((m) => ({ default: m.TimelineEditorPanel })),
);
const ReelCanvasPlayer = lazy(() =>
  import('./ReelCanvasPlayer').then((m) => ({ default: m.ReelCanvasPlayer })),
);
const AutoThemePanel = lazy(() =>
  import('./AutoThemePanel').then((m) => ({ default: m.AutoThemePanel })),
);
const FullAutoPanel = lazy(() =>
  import('./FullAutoPanel').then((m) => ({ default: m.FullAutoPanel })),
);
const KnowledgeBookPanel = lazy(() =>
  import('./KnowledgeBookPanel').then((m) => ({ default: m.KnowledgeBookPanel })),
);
const EffectPresetPanel = lazy(() =>
  import('./EffectPresetPanel').then((m) => ({ default: m.EffectPresetPanel })),
);
const VoiceRecorder = lazy(() =>
  import('./VoiceRecorder').then((m) => ({ default: m.VoiceRecorder })),
);
import { CollapsiblePanel, StepIndicator } from './UxHelpers';
import { CREATE_STEPS, PLAIN_COPY } from '../lib/uiV2';
import {
  effectiveCreateTopic,
  hasCreateTopic,
  mergeHeldTopicIntoWorkflow,
  normalizeComposerTopic,
} from '../lib/composerHandoff';
import { recipeRail } from '../lib/timelineEditor';
import { EvidenceBadge, PacingVisualiser, ReelRecipeChips } from './FigmaUi';
import { ProofSeal, SlateStrip } from './ProofSlate';
import { evidenceBadge } from '../lib/figmaUi';
import { preRunCost, evidenceChip } from '../lib/v13Review';
import { techniqueSummary } from '../lib/techniqueSummary';
import type { TechniqueNode } from '../lib/editPlan';
import {
  type HumanVoiceTake,
  formatHumanVoiceStatus,
  loadHumanVoiceTake,
  selectVoiceoverSource,
  voiceAvailabilityFromProviderStatus,
  resolveVoiceCeiling,
  voiceBlockedGateReason,
} from '../lib/humanVoice';
import {
  deleteLearnedStyle,
  saveLearnedStyle,
  type LearnedEditingStyle,
} from '../lib/videoLearning';
import { isDistilledStyleId, listAllLearnedStyles } from '../lib/distilledStyles';
import { describeStageRecord } from '../lib/llmResilience';
import { FACTS_NOT_VERIFIED_LABEL } from '../lib/groundingPolicy';
import { describeJudgeChange } from '../lib/judgeRecord';
import { THEME_PACKS, type CustomThemeInput, type ThemeId } from '../lib/themeSystem';
import {
  applyAutoThemeAcceptance,
  applyManualThemeSelection,
  canStartGeneration,
  confirmThemeWorkflowState,
  createInitialThemeWorkflowState,
  formatAutoThemeDirectiveForPrompt,
  updateRunSettingsManually,
  type AutoThemeRunSettings,
  type AutoThemeSuggestion,
  type StudioThemeWorkflowState,
} from '../lib/autoTheme';

interface StudioViewProps {
  workspace: CreatorWorkspace;
  initialRunId?: string;
  /** Topic handed over from the Home composer; editable in the wizard. */
  initialTopic?: string;
  onTopicChange?: (topic: string) => void;
  onWorkspaceUpdated: (ws: CreatorWorkspace) => void;
  /** Latest draft lives in another pipeline (upload/agency): App routes
   * to its queue. Topic drafts open in place, no routing needed. */
  onOpenLatestDraft?: (draft: LatestDraft) => void;
  /** Batch 23A: personal mode warns on quality gates (incl. script
   * audit) instead of blocking; agency blocks. Server re-resolves
   * mode — this prop is display/request only, never authority. */
  mode?: ProofCutMode;
}

export function StudioView({ workspace, initialRunId, initialTopic, onTopicChange, onWorkspaceUpdated, onOpenLatestDraft, mode = 'agency' }: StudioViewProps) {
  const [selectedRunId, setSelectedRunId] = useState<string | null>(
    initialRunId ?? workspace.reelRuns[0]?.id ?? null
  );
  const selectedRun: ReelRun | undefined =
    workspace.reelRuns.find((r) => r.id === selectedRunId) ?? workspace.reelRuns[0];

  const [selectedCaptionId, setSelectedCaptionId] = useState<string>('');
  const [editedCaption, setEditedCaption] = useState('');
  const [approvalBusy, setApprovalBusy] = useState(false);
  const [reworkBusy, setReworkBusy] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // One-sentence targeted edit state (Section 4 & 12)
  const [editPart, setEditPart] = useState<'hook' | 'captions' | 'scenes'>('hook');
  const [editSentence, setEditSentence] = useState('');
  const [targetedBusy, setTargetedBusy] = useState(false);

  // Manual post link paste-back state (Section 4)
  const [postedUrl, setPostedUrl] = useState('');
  const [postedSlot, setPostedSlot] = useState<'10:30 PM IST' | '12:30 AM IST' | 'Other'>('10:30 PM IST');
  const [postingBusy, setPostingBusy] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Desktop-product Studio state: Karaoke style, Beat-Sync track switch, Cover PNG for pack export
  const activeBrandKit = workspace.brandKit ?? createDefaultBrandKit();
  const [karaokeStyle, setKaraokeStyle] = useState<KaraokeCaptionStyleId>(
    selectedRun?.karaokeStyle ?? activeBrandKit.defaultCaptionStyle
  );
  const [eyesBusy, setEyesBusy] = useState(false);
  const [latestCoverUrl, setLatestCoverUrl] = useState<string | null>(null);

  const [humanVoiceTake, setHumanVoiceTake] = useState<HumanVoiceTake | null>(() =>
    loadHumanVoiceTake(workspace.id)
  );

  // Learn from Video (Round 16): the creator's own styles saved in the
  // browser, plus the 29 bundled distilled styles (listAllLearnedStyles).
  // The picked style is sent with the next make-reel request.
  const [learnedStyles, setLearnedStyles] = useState<LearnedEditingStyle[]>(() =>
    listAllLearnedStyles()
  );
  const [learnVideoUrl, setLearnVideoUrl] = useState('');
  const [learnVideoLabel, setLearnVideoLabel] = useState('');
  const [analyzingVideo, setAnalyzingVideo] = useState(false);
  const [selectedLearnedStyleId, setSelectedLearnedStyleId] = useState<string | null>(null);
  const selectedLearnedStyle =
    learnedStyles.find((s) => s.id === selectedLearnedStyleId) ?? null;

  async function handleAnalyzeVideo() {
    const url = learnVideoUrl.trim();
    const label = learnVideoLabel.trim() || url || 'Reference video';
    if (!url) {
      setErrorMsg('Paste a YouTube URL for the reference video first.');
      return;
    }
    setAnalyzingVideo(true);
    setErrorMsg(null);
    try {
      const data = await apiFetchJson<{ style: LearnedEditingStyle }>(
        '/api/video-learning/analyze',
        {
          method: 'POST',
          timeoutMs: 300_000,
          body: { sourceLabel: label, youtubeUrl: url },
        }
      );
      if (!saveLearnedStyle(data.style)) {
        throw new Error('Could not save the learned style in this browser.');
      }
      setLearnedStyles(listAllLearnedStyles());
      setSelectedLearnedStyleId(data.style.id);
      setStatusNotice(
        `Learned the editing style of "${data.style.sourceLabel}" — ~${data.style.patterns.avgShotLengthSec}s per shot, ${data.style.patterns.cutsPerMinute} cuts/min, ${data.style.patterns.pacing} pacing. It is picked for your next reel below.`
      );
    } catch (err) {
      setErrorMsg(formatApiErrorForUi(err));
    } finally {
      setAnalyzingVideo(false);
    }
  }

  useEffect(() => {
    setHumanVoiceTake(loadHumanVoiceTake(workspace.id));
  }, [workspace.id]);

  const [themeWorkflow, setThemeWorkflow] = useState<StudioThemeWorkflowState>(() =>
    createInitialThemeWorkflowState()
  );
  // Home composer hand-off: held here from step 1 (before any theme/run
  // settings exist), editable, and merged into run settings when a theme
  // is picked/accepted so a suggestion never overwrites the creator's words.
  const [createTopic, setCreateTopic] = useState(() => normalizeComposerTopic(initialTopic));
  const [createInstructions, setCreateInstructions] = useState('');
  const lastEmittedTopicRef = useRef<string | null>(null);
  useEffect(() => {
    if (initialTopic === undefined || initialTopic === lastEmittedTopicRef.current) return;
    setCreateTopic(normalizeComposerTopic(initialTopic));
  }, [initialTopic]);
  const handleCreateTopicChange = (value: string) => {
    setCreateTopic(value);
    lastEmittedTopicRef.current = value;
    onTopicChange?.(value);
    setThemeWorkflow((prev) =>
      prev.runSettings
        ? { ...prev, runSettings: { ...prev.runSettings, sourceTopic: value } }
        : prev,
    );
  };
  const selectedThemeId = themeWorkflow.selectedThemeId;
  const themeConfirmed = themeWorkflow.themeConfirmed;
  const autoThemeAccepted = themeWorkflow.autoThemeAccepted;
  const runSettings = themeWorkflow.runSettings;
  // Reel Recipe: Auto Theme suggests one preset; the creator can override it
  // before generation (the override is logged). Nothing is sent to the server
  // until the creator picks a preset — otherwise the pipeline suggests the same
  // preset from the theme and run settings.
  // Single source of truth for pacing: a picked learned style's measured
  // pace overrides the theme pacing. The field, the picker note, the recipe
  // suggestion and the make-reel request all read this, so they agree.
  const effectivePacing = useMemo(
    () =>
      resolveEffectivePacing({
        themePacingSec: runSettings?.pacingSecondsPerScene ?? null,
        learnedStyle: selectedLearnedStyle,
      }),
    [runSettings?.pacingSecondsPerScene, selectedLearnedStyle]
  );
  const [recipePresetId, setRecipePresetId] = useState<ReelRecipePresetId | null>(null);
  // Manual technique choice (taxonomy recipe node), kept per workspace in
  // this browser until the DSL -> render wiring lands; shown in the panel
  // summary so the chosen params are visible without opening it.
  const [manualTechnique, setManualTechnique] = useState<TechniqueNode | null>(() => {
    try {
      const raw = localStorage.getItem(`proofcut-manual-technique-${workspace.id}`);
      return raw ? (JSON.parse(raw) as TechniqueNode) : null;
    } catch {
      return null;
    }
  });
  const handleManualTechnique = (node: TechniqueNode) => {
    setManualTechnique(node);
    try {
      localStorage.setItem(`proofcut-manual-technique-${workspace.id}`, JSON.stringify(node));
    } catch {
      // storage unavailable — choice still applies for this session
    }
  };
  const [recipeTouched, setRecipeTouched] = useState(false);
  // Rapid Numbered List format toggle (off by default). When on, the
  // format sets pacing/layout/lint server-side; point count and type
  // scale preset are creator choices, suggested preset is overridable.
  const [rapidListEnabled, setRapidListEnabled] = useState(false);
  const [visualLane, setVisualLane] = useState<'auto'|'human'|'screen'|'stock_ok'>('auto');
  // Blocker B: YouTube downloading is OFF by default in agency
  // and personal mode (reference-link only) — rapid-list no
  // longer turns the premise clip on. Both rungs are separate
  // explicit opt-ins below; the n=1 rapid-list premise evidence
  // (originality 4 vs 2, one live run) only justifies offering
  // the premise tick. Server mirror:
  // resolveYouTubeDownloadLane/resolvePremiseClipHook in
  // server/videoSourcing.ts. Quota budget disclosed under the
  // toggles: at most 2 vision-lane calls, reserve protected.
  const [premiseClipHook, setPremiseClipHook] = useState(false);
  const [videoSourcingOptIn, setVideoSourcingOptIn] = useState(false);
  const handleRapidListEnabled = (enabled: boolean) => {
    setRapidListEnabled(enabled);
  };
  const [rapidListPoints, setRapidListPoints] = useState(7);
  const [rapidListTypeScale, setRapidListTypeScale] = useState<TypeScalePresetId>('perfect_fourth');
  // Video sourcing compact status (YouTube rung + Instagram pasted URL).
  // Plain language from the server: what is on, what is off, and why.
  const [videoSourcingNote, setVideoSourcingNote] = useState<string | null>(null);
  const [instagramUrl, setInstagramUrl] = useState('');
  const [instagramPullNote, setInstagramPullNote] = useState<string | null>(null);
  const [instagramPulling, setInstagramPulling] = useState(false);
  // Batch 4 buyer-detail loop: one tight, skippable prompt. The buyer's
  // own number/mistake/example is the originality no template can copy;
  // empty = placeholders owed, never invented detail.
  const [buyerDetail, setBuyerDetail] = useState('');
  // Batch 17 stake elicitation + batch 18 structured per-field
  // intake: one labelled field per niche stake slot, answers kept
  // per niche so a topic/niche change never leaks one niche's
  // answers into another's detail, and reset when the workspace
  // changes so one client's detail is never sent for another.
  // Vague detail stays non-binding and disclosed; generation is
  // not blocked, honesty is. The payload sends
  // stakeIntake.sendableDetail — the exact assessed string, with
  // placeholder/topic-copied parts withheld.
  const [stakeAnswersByNiche, setStakeAnswersByNiche] = useState<
    Record<string, Record<string, string>>
  >({});
  const stakeWorkspaceRef = useRef(workspace.id);
  useEffect(() => {
    if (stakeWorkspaceRef.current === workspace.id) return;
    stakeWorkspaceRef.current = workspace.id;
    setBuyerDetail('');
    setStakeAnswersByNiche({});
  }, [workspace.id]);
  const stakeIntakePlan = useMemo(
    () => buildStakeIntakePlan({ niche: workspace.niche, topic: createTopic }),
    [workspace.niche, createTopic]
  );
  const stakeNicheKey = stakeIntakePlan.niche ?? 'generic';
  const stakeAnswers = stakeAnswersByNiche[stakeNicheKey] ?? {};
  const handleStakeAnswer = (key: string, value: string) =>
    setStakeAnswersByNiche((prev) => ({
      ...prev,
      [stakeNicheKey]: { ...(prev[stakeNicheKey] ?? {}), [key]: value },
    }));
  const stakeIntake = useMemo(
    () =>
      assessStakeIntake({
        niche: workspace.niche,
        topic: createTopic,
        buyerDetail,
        answers: stakeAnswers,
      }),
    // stakeAnswers is derived from stakeAnswersByNiche + niche key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [workspace.niche, createTopic, buyerDetail, stakeAnswersByNiche, stakeNicheKey]
  );
  // Caption language mode: brain default English; creator can override to
  // Devanagari Hindi or Roman Hinglish. Preview line shows the script.
  const [captionLanguageMode, setCaptionLanguageMode] = useState<
    'english' | 'devanagari_hindi' | 'roman_hinglish'
  >('english');
  useEffect(() => {
    let cancelled = false;
    fetch('/api/video-sourcing/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        setVideoSourcingNote(
          `${data.youtube?.note ?? ''} ${data.instagram?.note ?? ''}`.trim()
        );
      })
      .catch(() => {
        if (!cancelled) setVideoSourcingNote('Video sourcing status could not be loaded.');
      });
    return () => {
      cancelled = true;
    };
  }, []);
  const pullInstagramClip = async () => {
    if (!instagramUrl.trim() || instagramPulling) return;
    setInstagramPulling(true);
    setInstagramPullNote(null);
    try {
      const resp = await fetch(`/api/creators/${workspace.id}/video-sourcing/instagram`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: instagramUrl.trim() }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setInstagramPullNote(data?.error ?? 'Instagram clip pull failed.');
      } else {
        setInstagramPullNote(data?.note ?? 'Clip pulled into materials.');
        setInstagramUrl('');
      }
    } catch {
      setInstagramPullNote('Instagram clip pull failed — server unreachable.');
    } finally {
      setInstagramPulling(false);
    }
  };
  const suggestedRecipe = useMemo(
    () =>
      suggestRecipePreset({
        themeId: selectedThemeId === 'custom' ? null : selectedThemeId,
        karaokeStyle,
        pacingSecondsPerScene: effectivePacing.seconds,
      }),
    [selectedThemeId, karaokeStyle, effectivePacing.seconds]
  );
  const [studioGenerating, setStudioGenerating] = useState(false);
  const [generationElapsedSec, setGenerationElapsedSec] = useState(0);
  const [generationStage, setGenerationStage] = useState<string | null>(null);
  const [processJob, setProcessJob] = useState<MakeReelJobStatus | null>(null);
  const [styleQuery, setStyleQuery] = useState('');
  const [stylePacingBand, setStylePacingBand] = useState<'all' | 'fast' | 'medium' | 'slow'>('all');

  const [customTheme, setCustomTheme] = useState<CustomThemeInput>({
    name: 'Custom Theme',
    primaryColor: '#B92C14',
    accentColor: '#818CF8',
    bgHex: '#0a0a0b',
    musicMood: 'Custom ambient groove',
    pacingSecondsPerScene: 3.5,
  });

  const activeThemePack = useMemo(() => {
    if (selectedThemeId === 'custom') {
      return {
        id: 'custom' as ThemeId,
        name: customTheme.name,
        tagline: 'Custom creator-defined theme',
        primaryColor: customTheme.primaryColor,
        accentColor: customTheme.accentColor,
        bgHex: customTheme.bgHex,
        fontFamily: 'Inter',
        framing: 'Custom creator framing',
        hookStyle: 'Custom hook style',
        defaultCaptionStyle: 'bold_keywords' as const,
        pacingSecondsPerScene: customTheme.pacingSecondsPerScene,
        musicMood: customTheme.musicMood,
        musicTracks: [],
        hookExemplars: [],
        scriptStyleExemplars: [],
      };
    }
    if (selectedThemeId && THEME_PACKS[selectedThemeId]) {
      return THEME_PACKS[selectedThemeId];
    }
    return null;
  }, [selectedThemeId, customTheme]);

  const voiceoverScriptLines = useMemo(() => {
    if (!selectedRun) return [];
    return selectedRun.scenes
      .map((s) => s.voiceoverLine?.trim())
      .filter((l): l is string => Boolean(l && l.length > 0));
  }, [selectedRun?.scenes]);

  // Batch 37: micro-takes feed for CreatorShotListPanel. Fetched
  // only on explicit click from the read-only advisory quality-plan
  // endpoint (0 provider calls, approval untouched, nothing
  // published) and validated fail-closed before it reaches the
  // panel. Keyed to a run signature so stale takes for edited copy
  // or another run are never shown.
  const microTakesSignature = selectedRun
    ? `${selectedRun.id}|${selectedRun.hook}|${selectedRun.buyerDetail ?? ''}|${selectedRun.scenes.map((sc) => `${sc.durationSec}:${sc.onScreenCaption}:${sc.voiceoverLine ?? ''}`).join('|')}`
    : '';
  const [microTakesFeed, setMicroTakesFeed] = useState<{
    signature: string; takes: MicroTakeFeedItem[] | null; reason: string | null;
  } | null>(null);
  const [microTakesBusy, setMicroTakesBusy] = useState(false);
  const microTakes = microTakesFeed?.signature === microTakesSignature
    ? microTakesFeed.takes : null;
  const microTakesReason = microTakesFeed?.signature === microTakesSignature
    ? microTakesFeed.reason : null;
  async function handleLoadMicroTakes() {
    if (!selectedRun?.scenes?.length || microTakesBusy) return;
    const signature = microTakesSignature;
    const sceneCount = selectedRun.scenes.length;
    setMicroTakesBusy(true);
    try {
      const plan = await apiFetchJson<unknown>(
        `/api/creators/${workspace.id}/reels/${selectedRun.id}/quality-plan`,
        { method: 'POST', body: {} },
      );
      const result = extractMicroTakesFromQualityPlan(plan, sceneCount);
      setMicroTakesFeed({ signature, takes: result.takes, reason: result.reason });
    } catch (err) {
      setMicroTakesFeed({
        signature, takes: null,
        reason: `Micro-takes could not be loaded (${formatApiErrorForUi(err)}); nothing shown rather than guessing.`,
      });
    } finally {
      setMicroTakesBusy(false);
    }
  }

  // Batch 40: TTS availability comes from real configured provider
  // state (/api/providers/status), never a hardcoded true. Until the
  // status loads — or if it fails — every TTS lane is unconfirmed.
  const [voiceAvailability, setVoiceAvailability] = useState(() =>
    voiceAvailabilityFromProviderStatus(null)
  );
  useEffect(() => {
    let active = true;
    fetch(`/api/providers/status?keySource=${encodeURIComponent(workspace.geminiKeySource ?? 'platform')}`)
      .then((r) => r.json())
      .then((d) => {
        if (active) setVoiceAvailability(voiceAvailabilityFromProviderStatus(d?.providers));
      })
      .catch(() => {
        if (active) setVoiceAvailability(voiceAvailabilityFromProviderStatus(null));
      });
    return () => {
      active = false;
    };
  }, [workspace.geminiKeySource]);

  const voiceSelection = useMemo(() => {
    return selectVoiceoverSource({
      humanTake: humanVoiceTake,
      ...voiceAvailability,
    });
  }, [humanVoiceTake, voiceAvailability]);

  useEffect(() => {
    if (initialRunId && workspace.reelRuns.some((r) => r.id === initialRunId)) {
      setSelectedRunId(initialRunId);
    }
  }, [initialRunId, workspace.reelRuns]);

  useEffect(() => {
    if (!selectedRun) return;
    setKaraokeStyle(selectedRun.karaokeStyle ?? activeBrandKit.defaultCaptionStyle);
  }, [selectedRun?.id, selectedRun?.karaokeStyle, activeBrandKit.defaultCaptionStyle]);

  useEffect(() => {
    if (!selectedRun) return;
    setSelectedCaptionId(selectedRun.selectedCaptionId ?? selectedRun.captionOptions[0]?.id ?? '');
    setEditedCaption(selectedRun.caption ?? '');
    setPostedUrl(selectedRun.postedUrl ?? '');
    setStatusNotice(null);
    setErrorMsg(null);
  }, [selectedRun?.id, selectedRun?.caption, selectedRun?.selectedCaptionId, selectedRun?.postedUrl]);

  function handleSelectCaptionOption(optId: string) {
    if (!selectedRun) return;
    const found = selectedRun.captionOptions.find((c) => c.id === optId);
    if (!found) return;
    setSelectedCaptionId(found.id);
    setEditedCaption(found.text);
  }

  // Batch 8 guided recording: upload the kept take to the selected
  // run, hash-bound to the script it was read from. Server aligns it,
  // replaces the voice, corrects disclosure and resets approval.
  async function handleUploadGuidedTake(
    take: HumanVoiceTake,
    scriptLines: string[]
  ): Promise<{ ok: boolean; message: string }> {
    if (!selectedRun) return { ok: false, message: 'Take saved locally. Select a reel to apply it.' };
    try {
      const data = await apiFetchJson<{
        guidedTake: { alignment: { assessment: { note: string } } };
        approvalReset: boolean;
        workspace: CreatorWorkspace;
      }>(`/api/creators/${workspace.id}/reels/${selectedRun.id}/guided-take`, {
        method: 'POST',
        timeoutMs: 120_000,
        body: {
          audioBase64: take.audioDataUrl,
          mimeType: take.mimeType,
          scriptLines,
          scriptHash: take.scriptHash,
        },
      });
      onWorkspaceUpdated(data.workspace);
      return {
        ok: true,
        message: `Human take applied to this reel. ${data.guidedTake.alignment.assessment.note}${
          data.approvalReset ? ' Approval was reset because the voice changed — review and approve again.' : ''
        } Re-render to export with this voice.`,
      };
    } catch (err) {
      return { ok: false, message: `Take saved locally but not applied to the reel: ${formatApiErrorForUi(err)}` };
    }
  }

  async function handleTargetedEdit() {
    if (!selectedRun || !editSentence.trim()) return;
    setTargetedBusy(true);
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const data = await apiFetchJson<{ run: ReelRun; workspace: CreatorWorkspace }>(
        `/api/creators/${workspace.id}/reels/${selectedRun.id}/targeted-edit`,
        {
          method: 'POST',
          timeoutMs: 40_000,
          body: { affectedPart: editPart, instruction: editSentence.trim() },
        }
      );
      onWorkspaceUpdated(data.workspace);
      setEditSentence('');
      setStatusNotice(`Updated only "${editPart}" (saved as v${data.run.versions.length}; prior versions kept).`);
    } catch (err) {
      setErrorMsg(formatApiErrorForUi(err));
    } finally {
      setTargetedBusy(false);
    }
  }

  async function handleRestoreVersion(versionNum: number) {
    if (!selectedRun) return;
    setErrorMsg(null);
    try {
      const resp = await fetch(`/api/creators/${workspace.id}/reels/${selectedRun.id}/restore-version`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ version: versionNum }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Restore failed.');
      onWorkspaceUpdated(data.workspace);
      setStatusNotice(`Restored v${versionNum}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Restore failed.');
    }
  }

  async function handleDecision(action: 'approve' | 'reject') {
    if (!selectedRun) return;
    setApprovalBusy(true);
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const resp = await fetch(`/api/creators/${workspace.id}/reels/${selectedRun.id}/decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          mode,
          selectedCaptionId,
          editedCaption: editedCaption.trim(),
          note: action === 'approve' ? 'Approved by creator for manual posting.' : 'Rejected by creator.',
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Decision failed.');
      onWorkspaceUpdated(data.workspace);
      setStatusNotice(
        action === 'approve'
          ? 'Approved for manual posting. If you edited the caption, a Voice Rule proposal was queued in Voice & Material for your explicit Yes/No.'
          : 'Marked as rejected.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Decision failed.');
    } finally {
      setApprovalBusy(false);
    }
  }

  async function handleReworkFailedRun() {
    if (!selectedRun || !canStartGeneration(themeWorkflow) || !hasCreateTopic(createTopic, runSettings?.sourceTopic)) return;
    setReworkBusy(true);
    setGenerationElapsedSec(0);
    setGenerationStage(null);
    setErrorMsg(null);
    try {
      const directive = formatAutoThemeDirectiveForPrompt(
        runSettings,
        activeThemePack?.name ?? 'Confirmed Theme'
      );
      const data = await makeReelAndWait<{ run: ReelRun; workspace: CreatorWorkspace }>(
        workspace.id,
        {
            reworkFromRunId: selectedRun.id,
            strictPassCheck: false,
            includeVoiceover: Boolean(selectedRun.audioWavBase64),
            ttsVoiceName: selectedRun.audioVoiceName,
            karaokeStyle,
            targetPacingSec: effectivePacing.seconds,
            loopStrategy: runSettings?.loopStrategy,
            captionAnimationOverride: runSettings?.captionAnimationDefault,
            focusPrompt: directive,
            topic: effectiveCreateTopic(createTopic, runSettings?.sourceTopic),
            instructions: createInstructions.trim() || undefined,
            // Distilled styles travel by id (server resolves the bundled
            // profile); custom styles still send the full object.
            ...(selectedLearnedStyle && isDistilledStyleId(selectedLearnedStyle.id)
              ? { learnedStyleId: selectedLearnedStyle.id }
              : { learnedStyle: selectedLearnedStyle ?? undefined }),
            themeId: selectedThemeId === 'custom' ? undefined : selectedThemeId,
            recipePresetId: recipeTouched ? recipePresetId ?? undefined : undefined,
            recipeOverrideReason: recipeTouched
              ? `Creator override in Studio run settings before generation (suggested preset was "${suggestedRecipe.presetId}").`
              : undefined,
            rapidList: rapidListEnabled
              ? { pointCount: rapidListPoints, typeScalePreset: rapidListTypeScale, cardSource: 'meme' as const }
              : undefined,
            captionLanguageMode,
            buyerDetail: stakeIntake.sendableDetail || undefined,
            visualLane,
            premiseClipHook,
            videoSourcing: videoSourcingOptIn,
        },
        {
          onProgress: (job) => {
            setProcessJob(job);
            setGenerationElapsedSec(Math.round((job.elapsedMs ?? 0) / 1000));
            if (job.stage) setGenerationStage(job.stage);
            setStatusNotice(
              `Generating… ${job.stage ?? 'Working'} (${job.progress ?? 0}% · ${Math.round((job.elapsedMs ?? 0) / 1000)}s${job.lastProvider ? ` · ${job.lastProvider}` : ''}${typeof job.costUsd === 'number' ? ` · $${job.costUsd.toFixed(4)}` : ''})`
            );
          },
        }
      );
      onWorkspaceUpdated(data.workspace);
      setProcessJob((prev) => {
        const done = data as unknown as Partial<MakeReelJobStatus>;
        return prev ? { ...prev, status: 'done', progress: 100, elapsedMs: done.elapsedMs ?? prev.elapsedMs, costUsd: done.costUsd ?? prev.costUsd, processEvents: done.processEvents ?? prev.processEvents } : prev;
      });
      setSelectedRunId(data.run.id);
      setStatusNotice(`Created reworked run "${data.run.title}" using Stranger Critique feedback + confirmed theme rules.`);
    } catch (err) {
      const ev = (err as { processEvents?: MakeReelJobStatus['processEvents'] }).processEvents;
      if (ev) setProcessJob((prev) => (prev ? { ...prev, status: 'error', processEvents: ev } : prev));
      setErrorMsg(formatApiErrorForUi(err));
    } finally {
      setReworkBusy(false);
    }
  }

  async function handleGenerateWithConfirmedTheme() {
    if (!canStartGeneration(themeWorkflow) || workspace.systemPaused || !hasCreateTopic(createTopic, runSettings?.sourceTopic)) return;
    setStudioGenerating(true);
    setGenerationElapsedSec(0);
    setGenerationStage(null);
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const directive = formatAutoThemeDirectiveForPrompt(
        runSettings,
        activeThemePack?.name ?? 'Confirmed Theme'
      );
      const data = await makeReelAndWait<{ run: ReelRun; workspace: CreatorWorkspace }>(
        workspace.id,
        {
            focusPrompt: directive,
            topic: effectiveCreateTopic(createTopic, runSettings?.sourceTopic),
            instructions: createInstructions.trim() || undefined,
            strictPassCheck: false,
            includeVoiceover: true,
            karaokeStyle,
            targetPacingSec: effectivePacing.seconds,
            loopStrategy: runSettings?.loopStrategy,
            captionAnimationOverride: runSettings?.captionAnimationDefault,
            // Distilled styles travel by id (server resolves the bundled
            // profile); custom styles still send the full object.
            ...(selectedLearnedStyle && isDistilledStyleId(selectedLearnedStyle.id)
              ? { learnedStyleId: selectedLearnedStyle.id }
              : { learnedStyle: selectedLearnedStyle ?? undefined }),
            themeId: selectedThemeId === 'custom' ? undefined : selectedThemeId,
            recipePresetId: recipeTouched ? recipePresetId ?? undefined : undefined,
            recipeOverrideReason: recipeTouched
              ? `Creator override in Studio run settings before generation (suggested preset was "${suggestedRecipe.presetId}").`
              : undefined,
            rapidList: rapidListEnabled
              ? { pointCount: rapidListPoints, typeScalePreset: rapidListTypeScale, cardSource: 'meme' as const }
              : undefined,
            captionLanguageMode,
            buyerDetail: stakeIntake.sendableDetail || undefined,
            visualLane,
            premiseClipHook,
            videoSourcing: videoSourcingOptIn,
        },
        {
          onProgress: (job) => {
            setProcessJob(job);
            setGenerationElapsedSec(Math.round((job.elapsedMs ?? 0) / 1000));
            if (job.stage) setGenerationStage(job.stage);
            setStatusNotice(
              `Generating… ${job.stage ?? 'Working'} (${job.progress ?? 0}% · ${Math.round((job.elapsedMs ?? 0) / 1000)}s${job.lastProvider ? ` · ${job.lastProvider}` : ''}${typeof job.costUsd === 'number' ? ` · $${job.costUsd.toFixed(4)}` : ''})`
            );
          },
        }
      );
      onWorkspaceUpdated(data.workspace);
      setProcessJob((prev) => {
        const done = data as unknown as Partial<MakeReelJobStatus>;
        return prev ? { ...prev, status: 'done', progress: 100, elapsedMs: done.elapsedMs ?? prev.elapsedMs, costUsd: done.costUsd ?? prev.costUsd, processEvents: done.processEvents ?? prev.processEvents } : prev;
      });
      setSelectedRunId(data.run.id);
      setStatusNotice(`Generated "${data.run.title}" using ${activeThemePack?.name ?? 'confirmed theme'} and active run settings.`);
    } catch (err) {
      const ev = (err as { processEvents?: MakeReelJobStatus['processEvents'] }).processEvents;
      if (ev) setProcessJob((prev) => (prev ? { ...prev, status: 'error', processEvents: ev } : prev));
      setErrorMsg(formatApiErrorForUi(err));
    } finally {
      setStudioGenerating(false);
    }
  }

  async function handleFullAutoGenerate(concept: FullAutoConcept) {
    if (workspace.systemPaused) throw new Error('System is paused — resume to build.');
    setStudioGenerating(true);
    setGenerationElapsedSec(0);
    setGenerationStage(null);
    setErrorMsg(null);
    setStatusNotice(`Full Auto decided: ${concept.niche} — ${concept.topic}. Building draft…`);
    try {
      const data = await makeReelAndWait<{ run: ReelRun; workspace: CreatorWorkspace }>(
        workspace.id,
        fullAutoMakeReelPayload(concept),
        {
          onProgress: (job) => {
            setProcessJob(job);
            setGenerationElapsedSec(Math.round((job.elapsedMs ?? 0) / 1000));
            if (job.stage) setGenerationStage(job.stage);
            setStatusNotice(
              `Full Auto generating… ${job.stage ?? 'Working'} (${job.progress ?? 0}% · ${Math.round((job.elapsedMs ?? 0) / 1000)}s${job.lastProvider ? ` · ${job.lastProvider}` : ''})`
            );
          },
        }
      );
      onWorkspaceUpdated(data.workspace);
      setProcessJob((prev) => {
        const done = data as unknown as Partial<MakeReelJobStatus>;
        return prev ? { ...prev, status: 'done', progress: 100, elapsedMs: done.elapsedMs ?? prev.elapsedMs, costUsd: done.costUsd ?? prev.costUsd, processEvents: done.processEvents ?? prev.processEvents } : prev;
      });
      setSelectedRunId(data.run.id);
      setStatusNotice(`Full Auto draft "${data.run.title}" is ready for your approval. Nothing posts automatically.`);
    } catch (err) {
      setErrorMsg(formatApiErrorForUi(err));
      throw err;
    } finally {
      setStudioGenerating(false);
    }
  }

  function handleAcceptAutoTheme(suggestion: AutoThemeSuggestion) {
    const nextState = mergeHeldTopicIntoWorkflow(
      applyAutoThemeAcceptance(themeWorkflow, suggestion),
      createTopic,
    );
    setThemeWorkflow(nextState);
    if (!createTopic.trim() && nextState.runSettings?.sourceTopic) {
      handleCreateTopicChange(nextState.runSettings.sourceTopic);
    }
    // A new theme means a new recipe suggestion — clear any earlier override.
    setRecipePresetId(null);
    setRecipeTouched(false);
    if (nextState.runSettings) {
      setKaraokeStyle(nextState.runSettings.karaokeStyle);
    }
    setStatusNotice(
      `Applied Auto Theme "${suggestion.themePack.name}" to ThemePicker and run settings. Review or tweak any rule below, then click "Confirm Theme & Enable Pipeline".`
    );
  }

  function handleRunSettingEdit<K extends keyof AutoThemeRunSettings>(field: K, value: AutoThemeRunSettings[K]) {
    setThemeWorkflow((prev) => updateRunSettingsManually(prev, { [field]: value }));
    if (field === 'sourceTopic') {
      setCreateTopic(String(value));
      lastEmittedTopicRef.current = String(value);
      onTopicChange?.(String(value));
    }
    if (field === 'karaokeStyle') {
      setKaraokeStyle(value as KaraokeCaptionStyleId);
    }
  }

  async function handleLogPostedUrl() {
    if (!selectedRun) return;
    setPostingBusy(true);
    setErrorMsg(null);
    try {
      const resp = await fetch(`/api/creators/${workspace.id}/reels/${selectedRun.id}/posted`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ postedUrl: postedUrl.trim(), postedSlotIst: postedSlot }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Failed to log post link.');
      onWorkspaceUpdated(data.workspace);
      setStatusNotice('Logged as posted manually and added an empty outcome row in Runs & Results (missing numbers stay blank until 48h insights arrive).');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to log post link.');
    } finally {
      setPostingBusy(false);
    }
  }

  function copyText(id: string, text: string) {
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  }

  async function handleKaraokeStyleChange(nextStyle: KaraokeCaptionStyleId) {
    setKaraokeStyle(nextStyle);
    if (!selectedRun) return;
    try {
      const data = await apiFetchJson<{ workspace: CreatorWorkspace }>(
        `/api/creators/${workspace.id}/reels/${selectedRun.id}/karaoke-style`,
        { method: 'PUT', body: { karaokeStyle: nextStyle } }
      );
      onWorkspaceUpdated(data.workspace);
    } catch {
      // Keep preview responsive even if save fails
    }
  }

  async function handleSelectThumbnail(selectedId: ThumbnailOptionKind) {
    if (!selectedRun) return;
    setErrorMsg(null);
    try {
      const data = await apiFetchJson<{ run: ReelRun; workspace: CreatorWorkspace }>(
        `/api/creators/${workspace.id}/reels/${selectedRun.id}/thumbnail-selection`,
        { method: 'PUT', body: { selectedThumbnailId: selectedId } }
      );
      onWorkspaceUpdated(data.workspace);
      setStatusNotice(`Selected "${selectedId.replace(/_/g, ' ')}" thumbnail.`);
    } catch (err) {
      setErrorMsg(formatApiErrorForUi(err));
    }
  }

  async function handleThumbnailsCaptured(options: ThumbnailOption[]) {
    if (!selectedRun || options.length === 0) return;
    try {
      const data = await apiFetchJson<{ run: ReelRun; workspace: CreatorWorkspace }>(
        `/api/creators/${workspace.id}/reels/${selectedRun.id}/thumbnails`,
        {
          method: 'PUT',
          body: {
            thumbnailOptions: options,
            selectedThumbnailId: selectedRun.selectedThumbnailId,
          },
        }
      );
      onWorkspaceUpdated(data.workspace);
    } catch {
      // Ignore transient background save errors during canvas redraw
    }
  }

  async function handleRunEyesAndEars() {
    if (!selectedRun) return;
    setEyesBusy(true);
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const data = await apiFetchJson<{ run: ReelRun; workspace: CreatorWorkspace }>(
        `/api/creators/${workspace.id}/reels/${selectedRun.id}/eyes-ears`,
        { method: 'POST', timeoutMs: 45_000 }
      );
      onWorkspaceUpdated(data.workspace);
      const report = data.run.eyesAndEars;
      setStatusNotice(
        hasRealEyesAndEarsEvidence(report)
          ? `Eyes & Ears inspection complete (${report?.analysisStatus ?? 'available'} · ${report?.scoredDimensionCount ? `vision score ${report.traceableOverallScore}/10 over ${report.scoredDimensionCount} scored dimension(s), other dimensions observed-unknown` : 'evidence observed, no dimension scored'}).`
          : `Eyes & Ears unavailable: ${report?.unavailableReason ?? 'missing binary, frames, or API key'}.`
      );
    } catch (err) {
      setErrorMsg(formatApiErrorForUi(err));
    } finally {
      setEyesBusy(false);
    }
  }

  function handleDownloadClipPack() {
    if (!selectedRun) return;
    // Batch 35: the handover pack is an export surface — refuse the
    // download itself when the voice is blocked, not just flag
    // releaseBlocked inside the pack.
    const packVoiceBlock = voiceBlockedGateReason(selectedRun);
    if (packVoiceBlock) {
      setErrorMsg(packVoiceBlock);
      return;
    }
    const pack = buildClipHandoverPack(
      selectedRun,
      workspace.handle,
      selectedRun.brandKitSnapshot ?? activeBrandKit,
      Boolean(latestCoverUrl),
      workspace.materials
    );
    const jsonBlob = new Blob([JSON.stringify(pack, null, 2)], { type: 'application/json' });
    const jsonUrl = URL.createObjectURL(jsonBlob);
    const a = document.createElement('a');
    a.href = jsonUrl;
    a.download = `${workspace.handle.replace('@', '')}-${selectedRun.id}-clip-pack.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(jsonUrl), 5000);

    if (latestCoverUrl) {
      const coverLink = document.createElement('a');
      coverLink.href = latestCoverUrl;
      coverLink.download = `${workspace.handle.replace('@', '')}-${selectedRun.id}-cover.png`;
      coverLink.click();
    }
    setStatusNotice(
      `Downloaded Clip Handover Pack (${selectedRun.captionOptions.length} captions, safe hashtag pack, beat-sync cut sheet, licence sheet, QA line, AI disclosure${latestCoverUrl ? ', + cover.png' : ''}).`
    );
  }

  function handleExportRunFountain() {
    if (!selectedRun) return;
    const fountain = exportScriptToFountain({
      title: selectedRun.title,
      author: workspace.handle,
      scenes: selectedRun.scenes,
      fallbackText: `${selectedRun.hook}\n\n${editedCaption}`,
    });
    const blob = new Blob([fountain], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${workspace.handle.replace('@', '')}-${selectedRun.id}.fountain`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    setStatusNotice(`Exported "${selectedRun.title}" as Fountain (.fountain).`);
  }

  const isPassedToday = selectedRun ? selectedRun.decision === 'nothing_worth_making' : false;
  const isFailedCritique = selectedRun ? ['blocked_failed_critique','blocked_failed_lint','blocked_failed_pacing','blocked_failed_format'].includes(selectedRun.approvalStatus) : false;
  const isApproved = selectedRun
    ? selectedRun.approvalStatus === 'approved_ready_to_post' ||
      selectedRun.approvalStatus === 'posted_manually'
    : false;
  const activeHookScore = selectedRun
    ? selectedRun.hookScore ??
      computeHookScore({
        hook: selectedRun.hook,
        scenes: selectedRun.scenes,
        audioWavBase64: selectedRun.audioWavBase64,
        eyesAndEars: selectedRun.eyesAndEars,
      })
    : null;
  const activeRetentionRead =
    selectedRun && activeHookScore
      ? selectedRun.retentionRead ??
        computeRetentionRead(selectedRun.scenes, activeHookScore, {
          hook: selectedRun.hook,
          eyesAndEars: selectedRun.eyesAndEars,
        })
      : null;
  const approvalGate = selectedRun ? canApproveReel(selectedRun) : null;
  // Batch 23A script audit: persisted summary when present, else
  // recomputed from scenes for display (legacy runs labelled as such
  // in the panel). The gate itself always recomputes server-side.
  const scriptGate = selectedRun ? scriptGateForRun(selectedRun, mode) : null;
  const scriptAudit = selectedRun?.scriptAudit ?? scriptGate?.record ?? null;
  // Batch 26A: audio-hook audit recomputed from persisted evidence
  // (old runs without evidence read unmeasured, disclosed).
  const approvalAudits = selectedRun ? approvalAuditsForRun(selectedRun, {}, mode) : null;
  // Personal mode mirrors the server decision: quality gates warn,
  // only nothing-made / cost-stopped / catastrophic floor hard-block.
  const personalOverride =
    mode === 'personal' &&
    selectedRun !== null &&
    selectedRun !== undefined &&
    selectedRun.decision !== 'nothing_worth_making' &&
    selectedRun.approvalStatus !== 'stopped_cost_limit' &&
    (selectedRun.failureFloor?.catastrophic.length ?? 0) === 0 &&
    // Batch 28: corrupt critique scores/durations/visual
    // measurements are integrity failures — personal mode warns on
    // taste/quality gates but never overrides corrupt data.
    (approvalAudits?.integrity.blockedReasons.length ?? 0) === 0 &&
    // Batch 29: same for batch-28 audit hard blocks (timeline
    // corruption, licence flag tamper, corrupt WAV/filter plan).
    (approvalAudits?.batch29.hardBlockedReasons.length ?? 0) === 0 &&
    // Batch 35: unknown/cloned voice is a hard block in personal
    // mode too — the server decision refuses it (VOICE_BLOCKED),
    // so the button must not offer a personal override for it.
    voiceBlockedGateReason(selectedRun) === null;
  const approveDisabled =
    approvalBusy || isApproved || (!approvalGate?.allowed && !personalOverride);
  const approvalState = selectedRun ? describeApprovalState(selectedRun) : null;
  const generateState = generateButtonState({
    generating: studioGenerating,
    pipelineUnlocked: canStartGeneration(themeWorkflow),
    systemPaused: workspace.systemPaused,
    hasTopic: hasCreateTopic(createTopic, runSettings?.sourceTopic),
    elapsedSec: generationElapsedSec,
  });
  const pipelineUnlocked = canStartGeneration(themeWorkflow);
  // Create wizard: creator can move back/continue between the 3 steps;
  // the rail always shows the current recipe. Step never blocks editing
  // below — it is a guide, and generate stays gated by the real checks.
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);
  const wizardCanContinue =
    wizardStep === 1 ? hasCreateTopic(createTopic, runSettings?.sourceTopic) : wizardStep === 2 ? themeConfirmed : false;

  return (
    <div className="space-y-6">
      <SlateStrip fields={[['Create', 'Topic reel'], ['Evidence', 'Labelled n='], ['Gate', 'Your approval']]} />
      <div>
        <h2 className="text-xl font-semibold text-[#171A2E]">Create from a topic</h2>
        <p className="text-sm text-[#454B66]">
          {PLAIN_COPY.brief} {PLAIN_COPY.briefExample}
        </p>
      </div>
      {/* Batch 14 lane G: latest draft (incl. Full Auto) one tap from Create. */}
      <LatestDraftEntry
        draft={selectLatestDraft(workspace)}
        onOpen={(draft) => {
          if (draft.kind === 'topic') {
            setSelectedRunId(draft.id);
            const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
            document
              .getElementById('pc-selected-draft')
              ?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
          } else {
            onOpenLatestDraft?.(draft);
          }
        }}
        onCreate={() => {
          const topicInput = document.getElementById('create-topic');
          topicInput?.scrollIntoView({ block: 'center' });
          topicInput?.focus();
        }}
        createLabel="Start with a topic below"
      />
      {/* Create v2 progressive disclosure: 3 calm steps, check before generate */}
      <StepIndicator steps={CREATE_STEPS} current={wizardStep} label="Create steps" />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={wizardStep === 1}
          onClick={() => setWizardStep((v) => (v > 1 ? ((v - 1) as 1 | 2 | 3) : v))}
          className="inline-flex min-h-11 items-center border border-[#8B93B8] bg-[#FFFFFF] px-4 py-1.5 text-sm font-medium text-[#171A2E] hover:border-[#B92C14] disabled:cursor-not-allowed disabled:opacity-50">
          Back
        </button>
        <button type="button" disabled={wizardStep === 3 || !wizardCanContinue}
          onClick={() => setWizardStep((v) => (v < 3 ? ((v + 1) as 1 | 2 | 3) : v))}
          className="inline-flex min-h-11 items-center border border-[#B92C14] bg-[#B92C14] px-4 py-1.5 text-sm font-semibold text-[#FFFFFF] hover:bg-[#8F210E] disabled:cursor-not-allowed disabled:opacity-50">
          Continue
        </button>
        <span role="status" className="text-sm text-[#454B66]">
          Step {wizardStep} of 3: {CREATE_STEPS[wizardStep - 1]}
          {wizardStep < 3 && !wizardCanContinue
            ? wizardStep === 1 ? ' — add a topic below to continue.' : ' — confirm the theme below to continue.'
            : ''}
        </span>
      </div>
      <div className="border border-[#C6CCE4] bg-[#FFFFFF] p-4">
        <label htmlFor="create-topic" className="block text-sm font-semibold text-[#171A2E]">
          Topic for this reel
        </label>
        <p className="mt-0.5 text-sm text-[#454B66]">
          {initialTopic?.trim()
            ? 'Carried over from Home — edit it here if you like. Picking a theme below will not overwrite it.'
            : 'Type the idea here, or start from Home. The opening line is written for this topic.'}
        </p>
        <input
          id="create-topic"
          type="text"
          value={createTopic}
          onChange={(e) => handleCreateTopicChange(e.target.value)}
          placeholder="What should the reel be about? e.g. index funds for beginners"
          aria-describedby="create-topic-hint"
          className="mt-2 min-h-12 w-full border border-[#8B93B8] bg-[#FFFFFF] px-4 py-3 text-base text-[#171A2E] placeholder:text-[#4E5570] focus:border-[#B92C14] focus:outline-none focus:ring-2 focus:ring-[#E8A58F]"
        />
        <p id="create-topic-hint" role="status" className="mt-1 text-xs text-[#454B66]">
          {createTopic.trim()
            ? 'Topic saved for this draft. Nothing generates until you confirm a theme and press make.'
            : 'Add a topic to continue — generation stays disabled without one.'}
        </p>
        <label htmlFor="create-instructions" className="mt-4 block text-sm font-semibold text-[#171A2E]">
          Instructions <span className="font-normal text-[#454B66]">(optional — leave blank and Powerhouse thinks fresh)</span>
        </label>
        <textarea
          id="create-instructions"
          value={createInstructions}
          onChange={(e) => setCreateInstructions(e.target.value)}
          rows={3}
          placeholder="e.g. Make it a confession, avoid list format, keep it funny but no slang"
          className="mt-2 w-full border border-[#8B93B8] bg-[#FFFFFF] px-4 py-3 text-base text-[#171A2E] placeholder:text-[#4E5570] focus:border-[#B92C14] focus:outline-none focus:ring-2 focus:ring-[#E8A58F]"
        />
        <p className="mt-1 text-xs text-[#454B66]">Your instructions lead; Powerhouse fills every gap you leave open. “Avoid …” is honoured.</p>
      </div>
      <section aria-label="Your recipe — check before you generate" className="border border-[#151923] bg-[#151923] p-4 text-[#FFFFFF] lg:sticky lg:top-4 lg:z-10">
        <h3 className="text-sm font-semibold text-[#FFFFFF]">Your recipe — check before you generate</h3>
        <ul className="mt-2 grid gap-x-6 sm:grid-cols-2">
          {recipeRail({
            topic: effectiveCreateTopic(createTopic, runSettings?.sourceTopic),
            styleLabel: selectedLearnedStyle
              ? `Learned style: ${selectedLearnedStyle.sourceLabel}`
              : activeThemePack?.name,
            pacingSecPerScene: effectivePacing.seconds,
            pacingEvidence: effectivePacing.detail,
            themeConfirmed,
            systemPaused: workspace.systemPaused,
          }).map((row) => (
            <li key={row.label} className="flex flex-wrap justify-between gap-2 border-b border-[#2A3040] py-2 text-sm">
              <span className="font-medium text-[#FFFFFF]">{row.label}</span>
              <span className={row.ok ? 'text-[#C9CEDA]' : 'font-medium text-[#FBBF24]'}>{row.value}</span>
            </li>
          ))}
          {(() => { const c = preRunCost({}); return (<>
          <li className="flex flex-wrap justify-between gap-2 border-b border-[#2A3040] py-2 text-sm">
            <span className="font-medium text-[#FFFFFF]">Provider &amp; cost</span>
            <span className="text-[#C9CEDA]">{c.providerLabel} · {c.estimateLabel} · {c.capLabel}</span>
          </li></>); })()}
          <li className="flex flex-wrap justify-between gap-2 border-b border-[#2A3040] py-2 text-sm">
            <span className="font-medium text-[#FFFFFF]">What happens next</span>
            <span className="text-[#C9CEDA]">{generateState.hint}</span>
          </li>
        </ul>
      </section>
      {/* Run Selector Strip */}
      {selectedRun && (
        <div id="pc-selected-draft" className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#C6CCE4] pb-3">
          <div>
            <p className="text-sm text-[#454B66]">
              Selected draft · {new Date(selectedRun.createdAt).toLocaleString()} · {selectedRun.durationMs ? `${(selectedRun.durationMs / 1000).toFixed(1)}s` : 'fixture'} ·{' '}
              {formatUsd(selectedRun.totalCostUsd)} ({formatInr(selectedRun.totalCostInr)})
            </p>
            <p className="text-xs text-[#454B66]">
              Key source: {selectedRun.keySourceLabel ?? getKeySourceDisplayLabel(selectedRun.keySource)} · Models:{' '}
              {summarizeRunModels(selectedRun.costBreakdown)}
            </p>
            <div className="flex flex-wrap items-center gap-2 mt-1">
              <h3 className="text-lg font-semibold text-[#171A2E]">{selectedRun.title}</h3>
              <span className="text-xs font-mono font-semibold px-2 py-0.5 border border-[#B92C14] text-[#B92C14] bg-[#FFF3D6]">
                {voiceSelection.displayVoiceLabel}
              </span>
              <span className="text-xs font-mono px-2 py-0.5 border border-[#8B93B8] text-[#4E5570] bg-[#E7EAF6]">
                {formatHumanVoiceStatus(humanVoiceTake)}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Preview-first draft cards: pick a reel by looking at it, not by id */}
      {workspace.reelRuns.length > 1 && (
        <section aria-label="Your reel drafts" className="space-y-2">
          <h3 className="text-sm font-semibold text-[#171A2E]">Your drafts ({workspace.reelRuns.length})</h3>
          <ul className="flex gap-3 overflow-x-auto pb-2">
            {workspace.reelRuns.map((r) => {
              const thumb = r.thumbnailOptions?.find((t) => t.imageDataUrl)?.imageDataUrl;
              const active = selectedRun?.id === r.id;
              const status =
                r.approvalStatus === 'pending_creator_approval'
                  ? 'Waiting for your approval'
                  : r.approvalStatus === 'approved_ready_to_post'
                    ? 'Approved — ready for you to post'
                    : r.approvalStatus.replace(/_/g, ' ');
              return (
                <li key={r.id} className="shrink-0">
                  <button
                    type="button"
                    aria-pressed={active}
                    aria-label={`Open draft: ${r.title}. ${status}`}
                    onClick={() => setSelectedRunId(r.id)}
                    className={`block w-36 border bg-[#FFFFFF] p-2 text-left ${
                      active ? 'border-[#B92C14] ring-2 ring-[#B92C14]' : 'border-[#8B93B8] hover:border-[#B92C14]'
                    }`}
                  >
                    <span className="relative block aspect-[9/16] overflow-hidden bg-[#171A2E]">
                      {thumb ? (
                        <img src={thumb} alt="" className="absolute inset-0 h-full w-full object-cover" />
                      ) : (
                        <span className="absolute inset-0 flex items-center p-2 text-center text-xs font-semibold leading-snug text-[#FFFFFF]">
                          {r.hook}
                        </span>
                      )}
                    </span>
                    <span className="mt-2 block line-clamp-2 text-sm font-medium text-[#171A2E]">{r.title}</span>
                    <span className="block text-xs text-[#454B66]">
                      {status}
                      {r.critique ? ` · quality ${r.critique.overallScore}/10` : ''}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {errorMsg && (
        <div role="alert" className="border border-[#991B1B] bg-[#FDECEA] p-3 text-sm text-[#171A2E]">
          <span className="font-semibold text-[#991B1B]">Something went wrong:</span> {errorMsg}
        </div>
      )}
      {statusNotice && (
        <div role="status" className="border border-[#8B93B8] bg-[#DDE2F2] p-3 text-sm text-[#171A2E]">
          {statusNotice}
        </div>
      )}

      {selectedRun?.scenes?.length ? (
        <div className="space-y-2">
          <CreatorShotListPanel scenes={selectedRun.scenes} coveredSceneIndexes={selectedRun.scenes.flatMap((sc, i) => sc.fallbackRung === 'creator' ? [i] : [])} runBuyerDetail={selectedRun.buyerDetail ?? null} buyerDetailSupplied={selectedRun.originality?.buyerDetailSupplied ?? null} microTakes={microTakes} />
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => void handleLoadMicroTakes()} disabled={microTakesBusy} className="min-h-11 border border-[#8B93B8] bg-[#FFFFFF] px-3 py-1.5 text-sm font-medium text-[#171A2E] hover:border-[#B92C14] disabled:cursor-not-allowed disabled:opacity-50">
              {microTakesBusy ? 'Loading micro-takes…' : microTakes ? 'Reload micro-takes (advisory)' : 'Load micro-takes (advisory)'}
            </button>
            <span className="text-[11px] font-mono text-[#4E5570]">Read-only quality plan; no provider call, approval unchanged, nothing published.</span>
          </div>
          {microTakesReason ? <p role="status" className="text-[11px] font-mono text-[#454B66]">{microTakesReason}</p> : null}
          <PerSceneTakeIntakePanel creatorId={workspace.id} run={selectedRun} onWorkspaceUpdated={onWorkspaceUpdated} />
        </div>
      ) : null}
      <BehindTheScenesPanel
        job={processJob}
        errorMessage={processJob?.status === 'error' ? errorMsg : null}
        onRetry={
          processJob?.status === 'error' && !studioGenerating && !reworkBusy && canStartGeneration(themeWorkflow)
            ? () => void handleGenerateWithConfirmedTheme()
            : undefined
        }
      />

      {/* FULL AUTO: AI decides what to build; draft waits for approval */}
      <Suspense fallback={<p role="status" className="border border-[#C6CCE4] bg-[#FFFFFF] p-4 text-sm text-[#454B66]">Loading Full Auto…</p>}>
        <FullAutoPanel
          history={workspace.conceptHistory}
          onBuild={handleFullAutoGenerate}
          disabled={workspace.systemPaused || studioGenerating}
          disabledReason={workspace.systemPaused ? 'System is paused — resume to build.' : undefined}
        />
      </Suspense>

      {/* AUTO THEME PLANNER (Research-backed 15-rule step wired into ThemePicker + Run Settings) */}
      <Suspense fallback={<p role="status" className="border border-[#C6CCE4] bg-[#FFFFFF] p-4 text-sm text-[#454B66]">Loading Auto Theme…</p>}>
        <AutoThemePanel
          acceptedThemeId={selectedThemeId}
          autoThemeAccepted={autoThemeAccepted}
          isConfirmed={themeConfirmed}
          onAcceptSuggestion={handleAcceptAutoTheme}
        />
      </Suspense>

      {/* REQUIRED THEME PICKER (No silent default; generation blocked until confirmed) */}
      <ThemePicker
        selectedThemeId={selectedThemeId}
        customTheme={customTheme}
        isConfirmed={themeConfirmed}
        autoThemeAccepted={autoThemeAccepted}
        onThemeSelected={(id, cust) => {
          if (cust) setCustomTheme(cust);
          setThemeWorkflow((prev) => {
            const next = mergeHeldTopicIntoWorkflow(
              applyManualThemeSelection(prev, id, cust),
              createTopic,
            );
            if (next.runSettings) {
              setKaraokeStyle(next.runSettings.karaokeStyle);
            }
            return next;
          });
        }}
        onConfirmTheme={() => {
          if (selectedThemeId) {
            setThemeWorkflow((prev) => confirmThemeWorkflowState(prev));
            setStatusNotice(`Theme confirmed: ${selectedThemeId === 'custom' ? customTheme.name : THEME_PACKS[selectedThemeId]?.name}. Reel pipeline unlocked.`);
          }
        }}
      />

      {/* Editable Run Settings Drawer (Populated on Accept or manual pack pick; editable before confirming) */}
      {runSettings && (
        <section
          aria-label="Active Run Settings"
          className="border border-[#C6CCE4] bg-[#FFFFFF] p-4 space-y-3 text-sm text-[#171A2E]"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#C6CCE4] pb-2">
            <div>
              <h3 className="text-sm font-semibold text-[#171A2E]">
                Your reel settings{' '}
                <span className="font-mono text-[11px] text-[#B92C14]">
                  ({runSettings.acceptedFromAutoTheme ? 'From Auto Theme — Editable' : 'Manual Pack Defaults — Editable'})
                </span>
              </h3>
              <p className="text-sm text-[#454B66]">
                Check the topic, cut speed, captions and music, then make the draft. It waits for your approval.
              </p>
            </div>
            <div className="shrink-0 sm:text-right">
              <button
                type="button"
                onClick={handleGenerateWithConfirmedTheme}
                disabled={generateState.disabled}
                aria-describedby="generate-hint"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 font-semibold bg-[#B92C14] text-[#FFFFFF] border border-[#B92C14] hover:bg-[#8F210E] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                {studioGenerating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                {generateState.label}
              </button>
              <p id="generate-hint" role="status" className="text-sm text-[#454B66] mt-1.5 max-w-xs">
                {generateState.hint}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label htmlFor="run-setting-topic" className="block text-sm font-medium text-[#2B3049] mb-1">
                Topic (required — the opening line is written for this)
              </label>
              <input
                id="run-setting-topic"
                type="text"
                value={runSettings.sourceTopic ?? ''}
                onChange={(e) => handleRunSettingEdit('sourceTopic', e.target.value)}
                placeholder="e.g. Index fund returns 2015–2025"
                className="w-full px-2.5 py-1.5 border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E]"
              />
            </div>

            <div>
              <label htmlFor="run-setting-hook" className="block text-sm font-medium text-[#2B3049] mb-1">
                Hook Style
              </label>
              <input
                id="run-setting-hook"
                type="text"
                value={runSettings.hookStyle}
                onChange={(e) => handleRunSettingEdit('hookStyle', e.target.value)}
                className="w-full px-2.5 py-1.5 border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E]"
              />
            </div>

            <div>
              <label htmlFor="run-setting-pacing" className="block text-sm font-medium text-[#2B3049] mb-1">
                Cut speed (seconds per scene) —{' '}
                <span className="text-[#B92C14]">{effectivePacing.sourceLabel}</span> &amp; Length
              </label>
              <div className="flex gap-1.5">
                <input
                  id="run-setting-pacing"
                  type="number"
                  min={1.5}
                  max={8.5}
                  step={0.1}
                  value={effectivePacing.seconds}
                  disabled={effectivePacing.source === 'learned_style'}
                  aria-describedby="pacing-effective-note"
                  title={
                    effectivePacing.source === 'learned_style'
                      ? 'Set by the learned style below. Choose "No learned style" to edit theme pacing.'
                      : undefined
                  }
                  onChange={(e) =>
                    handleRunSettingEdit('pacingSecondsPerScene', Math.max(1.5, Number(e.target.value) || 3.0))
                  }
                  className="w-20 px-2 py-1.5 border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] font-mono disabled:opacity-70 disabled:cursor-not-allowed"
                />
                <input
                  aria-label="Target clip length"
                  type="text"
                  value={runSettings.targetLengthLabel}
                  onChange={(e) => handleRunSettingEdit('targetLengthLabel', e.target.value)}
                  className="flex-1 min-w-0 px-2 py-1.5 border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="run-setting-caption" className="block text-sm font-medium text-[#2B3049] mb-1">
                Caption Style &amp; Density
              </label>
              <select
                id="run-setting-caption"
                value={runSettings.karaokeStyle}
                onChange={(e) => handleRunSettingEdit('karaokeStyle', e.target.value as KaraokeCaptionStyleId)}
                className="w-full px-2.5 py-1.5 border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E]"
              >
                <option value="bold_pop">Bold Pop (Hormozi High-Contrast)</option>
                <option value="quiet_11pm">Quiet 11 PM (Subtle Editorial)</option>
                <option value="minimal">Minimal (Clean Sensory Labels)</option>
                <option value="hinglish">Hinglish Punch</option>
              </select>
              <label htmlFor="run-setting-anim" className="block text-[10px] font-mono text-[#4E5570] mt-1.5 mb-0.5">
                Text Animation Default (18 Styles)
              </label>
              <select
                id="run-setting-anim"
                value={runSettings.captionAnimationDefault ?? 'word_stagger'}
                onChange={(e) =>
                  handleRunSettingEdit('captionAnimationDefault', e.target.value as CaptionAnimationStyleId)
                }
                className="w-full px-2 py-1 text-[11px] font-mono border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E]"
              >
                {CAPTION_ANIMATION_SPECS.map((sp) => (
                  <option key={sp.id} value={sp.id}>
                    {sp.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="run-setting-music" className="block text-sm font-medium text-[#2B3049] mb-1">
                Music Mood &amp; Ending
              </label>
              <div className="flex gap-1.5">
                <input
                  id="run-setting-music"
                  type="text"
                  value={runSettings.musicMood}
                  onChange={(e) => handleRunSettingEdit('musicMood', e.target.value)}
                  className="flex-1 min-w-0 px-2 py-1.5 border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E]"
                />
                <select
                  aria-label="Loop strategy"
                  value={runSettings.loopStrategy}
                  onChange={(e) =>
                    handleRunSettingEdit('loopStrategy', e.target.value as 'seamless_loop' | 'clean_payoff_end')
                  }
                  className="px-2 py-1.5 border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] font-mono text-[11px]"
                >
                  <option value="seamless_loop">Loop</option>
                  <option value="clean_payoff_end">Clean End</option>
                </select>
              </div>
            </div>
          </div>

          <div className="border border-[#C6CCE4] bg-[#E7EAF6] p-3 space-y-1.5">
            <label htmlFor="run-setting-learned-style" className="block text-[11px] font-mono text-[#454B66]">
              Cut-speed style from a real video (optional — measured from 1 video, n=1)
            </label>
            <select
              id="run-setting-learned-style"
              value={selectedLearnedStyleId ?? ''}
              onChange={(e) => setSelectedLearnedStyleId(e.target.value || null)}
              className="w-full sm:w-auto max-w-full px-2.5 py-1.5 border border-[#8B93B8] bg-[#FFFFFF] text-[#171A2E] text-xs focus:outline-none focus:border-[#B92C14]"
            >
              <option value="">No style — use the cut speed above ({runSettings.pacingSecondsPerScene}s/scene)</option>
              {learnedStyles.map((style) => (
                <option key={style.id} value={style.id}>
                  {style.sourceLabel} — ~{style.patterns.avgShotLengthSec}s/shot
                </option>
              ))}
            </select>
            <p id="pacing-effective-note" role="status" className="text-[11px] text-[#454B66]">
              {effectivePacing.detail}
            </p>
            {(() => {
              const preview = pacingPreview(effectivePacing.seconds, runSettings.targetLengthLabel);
              return preview ? (
                <p className="text-xs font-mono text-[#B92C14]">{preview.label}</p>
              ) : null;
            })()}
            {/* Figma frame 19: preview the recipe before spending quota */}
            <div className="space-y-3 border border-[#C6CCE4] bg-[#E7EAF6] p-3">
              <PacingVisualiser
                secondsPerShot={effectivePacing.seconds}
                targetSeconds={25}
                styleLabel={selectedLearnedStyle ? selectedLearnedStyle.sourceLabel : 'Theme pacing'}
                evidence={evidenceBadge({ sampleSize: selectedLearnedStyle ? 1 : null })}
              />
              <ReelRecipeChips
                chips={[
                  'Hook ≤9 words',
                  'Captions: safe zone',
                  `Music: ${runSettings.musicMood} (direction)`,
                  'Credit: small font',
                  'Draft only — approval required',
                ]}
              />
              {(() => { const c = preRunCost({}); return (
              <p className="flex flex-wrap items-center gap-2 text-xs text-[#454B66]" role="status">
                <span>{c.providerLabel}</span><span>{c.estimateLabel}</span><span>{c.capLabel}</span>
                <span className="font-mono text-[11px]">{evidenceChip({ sampleSize: selectedLearnedStyle ? 1 : null }).label}</span>
              </p>); })()}
            </div>
            {(studioGenerating || reworkBusy) && (
              <div role="status" aria-label="Generation progress" className="border-t border-[#C6CCE4] pt-2 space-y-1">
                <p className="text-[11px] font-mono text-[#454B66]">
                  Making your reel — {generationElapsedSec}s elapsed
                  {generationStage ? ` · now: ${generationStage}` : ''}
                </p>
                <ol className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-mono">
                  {GENERATION_STAGES.map((stage, idx) => {
                    const current = generationStageIndex(generationStage);
                    const state = current === -1 ? 'todo' : idx < current ? 'done' : idx === current ? 'now' : 'todo';
                    return (
                      <li
                        key={stage.id}
                        className={
                          state === 'now'
                            ? 'text-[#B92C14] font-semibold'
                            : state === 'done'
                              ? 'text-[#171A2E]'
                              : 'text-[#4E5570]'
                        }
                      >
                        {state === 'done' ? '✓ ' : state === 'now' ? '● ' : '○ '}
                        {stage.label}
                      </li>
                    );
                  })}
                </ol>
                <p className="text-[11px] text-[#4E5570]">
                  Keep this tab open. The finished reel lands in the approval queue — auto-publish is off.
                </p>
              </div>
            )}
          </div>

          <div className="border border-[#C6CCE4] bg-[#E7EAF6] p-3">
            <p className="text-[11px] font-mono text-[#454B66] mb-1">
              Hook direction (examples, not your hook) — {runSettings.hookAngle || 'no angle set'}
            </p>
            {runSettings.hookStyleExemplars && runSettings.hookStyleExemplars.length > 0 ? (
              <ul className="list-disc list-inside text-[11px] text-[#4E5570] space-y-0.5">
                {runSettings.hookStyleExemplars.map((ex, i) => (
                  <li key={i}>{ex}</li>
                ))}
              </ul>
            ) : (
              <p className="text-[11px] font-mono text-[#4E5570]">No style exemplars for this theme.</p>
            )}
          </div>

          <p className="text-[11px] font-mono text-[#4E5570]">
            Mix: {runSettings.musicMixNote} · Caption spec: {runSettings.captionRulesSummary}
            {!pipelineUnlocked ? ' · Click "Confirm Theme & Enable Pipeline" above to unlock generation.' : ''}
            {!hasCreateTopic(createTopic, runSettings?.sourceTopic) ? ' · Add a Reel Topic above — generation stays disabled without one.' : ''}
          </p>

          {/* REEL RECIPE — one coherent strategy combination per reel (Round 12 §2.3).
              Auto Theme suggests a preset; the creator can override it before
              generation (the override is logged with the run). */}
          <div className="border-t border-[#C6CCE4] pt-3">
            <label htmlFor="run-setting-recipe" className="block text-sm font-medium text-[#2B3049] mb-1">
              Reel Recipe — caption, transitions, effects, music &amp; mood, chosen once
            </label>
            <select
              id="run-setting-recipe"
              value={recipeTouched && recipePresetId ? recipePresetId : 'auto'}
              onChange={(e) => {
                if (e.target.value === 'auto') {
                  setRecipePresetId(null);
                  setRecipeTouched(false);
                } else {
                  setRecipePresetId(e.target.value as ReelRecipePresetId);
                  setRecipeTouched(true);
                }
              }}
              className="w-full sm:w-auto px-2.5 py-1.5 border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] text-xs font-mono"
            >
              <option value="auto">
                Auto — suggested: {RECIPE_PRESET_LABELS[suggestedRecipe.presetId]}
              </option>
              {RECIPE_PRESET_IDS.map((id) => (
                <option key={id} value={id}>
                  {RECIPE_PRESET_LABELS[id]}
                </option>
              ))}
            </select>
            <p className="text-[11px] font-mono text-[#4E5570] mt-1">
              Suggested: {suggestedRecipe.reason}
              {recipeTouched && recipePresetId
                ? ` · Override: ${RECIPE_PRESET_LABELS[recipePresetId]} (logged as a human choice).`
                : ' · The same suggestion is used automatically if you leave this on Auto.'}
            </p>
          </div>

          {/* RAPID NUMBERED LIST — format toggle. Numbered-promise hook,
              points accumulate on the left, meme card swaps upper-right,
              follow CTA last. Reference: @realahmadbranding reel, n=1. */}
          <div className="border-t border-[#C6CCE4] pt-3">
            <label htmlFor="run-setting-rapid-list" className="block text-sm font-medium text-[#2B3049] mb-1">
              Rapid Numbered List format
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              <select
                id="run-setting-rapid-list"
                value={rapidListEnabled ? 'on' : 'off'}
                onChange={(e) => handleRapidListEnabled(e.target.value === 'on')}
                className="px-2.5 py-1.5 border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] text-xs font-mono"
              >
                <option value="off">Off — normal reel</option>
                <option value="on">On — numbered points, meme cards, follow CTA last</option>
              </select>
              {rapidListEnabled && (
                <>
                  <select
                    aria-label="Number of points"
                    value={rapidListPoints}
                    onChange={(e) => setRapidListPoints(Number(e.target.value))}
                    className="px-2 py-1.5 border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] font-mono text-[11px]"
                  >
                    {[5, 6, 7, 8, 9, 10, 11, 12].map((n) => (
                      <option key={n} value={n}>
                        {n} points
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Type scale preset"
                    value={rapidListTypeScale}
                    onChange={(e) => setRapidListTypeScale(e.target.value as TypeScalePresetId)}
                    className="px-2 py-1.5 border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] font-mono text-[11px]"
                  >
                    {TYPE_SCALE_PRESET_IDS.map((id) => (
                      <option key={id} value={id}>
                        {TYPE_SCALE_PRESETS[id].name} {TYPE_SCALE_PRESETS[id].ratio}
                      </option>
                    ))}
                  </select>
                </>
              )}
            </div>
            <p className="text-[11px] font-mono text-[#4E5570] mt-1">
              {rapidListEnabled
                ? `${rapidListPoints} points at ~1.5s each (~${Math.round(rapidListPoints * 1.5)}s). Meme cards from Imgflip (licence unknown, approval still required). Type scale: ${TYPE_SCALE_PRESETS[rapidListTypeScale].name} — ${TYPE_SCALE_PRESETS[rapidListTypeScale].vibe}. ${suggestTypeScalePreset(createTopic).hasSignal ? `Suggested for this topic: ${TYPE_SCALE_PRESETS[suggestTypeScalePreset(createTopic).presetId].name} (your choice wins).` : 'No type-scale signal read from this topic — pick a preset deliberately (your choice wins).'}`
                : 'Off: pacing and structure follow the theme/recipe above.'}
            </p>
          </div>

          <div className="border-t border-[#C6CCE4] pt-3">
            <label htmlFor="run-setting-visual-lane" className="block text-sm font-medium text-[#2B3049] mb-1">Scene visuals</label>
            <div className="flex flex-wrap items-center gap-2">
              <select id="run-setting-visual-lane" value={visualLane} onChange={(e)=>setVisualLane(e.target.value as typeof visualLane)} className="px-2.5 py-1.5 border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] text-xs font-mono">
                <option value="auto">Auto — my footage first, stock demoted</option>
                <option value="human">Me on camera first</option>
                <option value="screen">Screen proof / real numbers first</option>
                <option value="stock_ok">Stock is fine</option>
              </select>
              <label className="flex items-center gap-1.5 text-xs text-[#2B3049]">
                <input type="checkbox" checked={premiseClipHook} onChange={(e)=>setPremiseClipHook(e.target.checked)} className="accent-[#B92C14]" />
                Premise-clip hook — download from YouTube (licence unknown, off by default)
              </label>
              <label className="flex items-center gap-1.5 text-xs text-[#2B3049]">
                <input type="checkbox" checked={videoSourcingOptIn} onChange={(e)=>setVideoSourcingOptIn(e.target.checked)} className="accent-[#B92C14]" />
                YouTube scene clips — download when stock fails (licence unknown, off by default)
              </label>
            </div>
            <p className="text-[11px] font-mono text-[#4E5570] mt-1">Upload footage in Upload to Reel and label it on-camera/screen-proof; Studio assigns it before stock. YouTube downloading is off by default in agency and personal mode (reference-link only) — tick a box above to opt in for this run; each tick enables only its own rung. Premise evidence is n=1 (one live verdict run scored originality 4 with a verified premise clip vs 2 without), which is why the premise tick is offered, never pre-ticked. Premise clips are credited only when actually sourced and vision-verified. Quota budget when premise is on: at most 2 vision-lane calls per run (shared vision lane, default cap 3/day; the protected generation/critique reserve is never used). Quota-blocked or unverified premise sourcing falls back disclosed, with no premise credit.</p>
          </div>

          {/* VIDEO SOURCING — compact status + Instagram pasted URL.
              YouTube is a per-scene rung in generation (licence unknown,
              approval is the control); Instagram has no search API. */}
          <div className="border-t border-[#C6CCE4] pt-3">
            <label htmlFor="instagram-reel-url" className="block text-sm font-medium text-[#2B3049] mb-1">
              Video sourcing
            </label>
            <p className="text-[11px] font-mono text-[#4E5570]">
              {videoSourcingNote ?? 'Checking video sourcing status…'}
            </p>
            <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
              <input
                id="instagram-reel-url"
                type="url"
                value={instagramUrl}
                onChange={(e) => setInstagramUrl(e.target.value)}
                placeholder="Paste an Instagram reel URL to pull it as a clip"
                className="flex-1 min-w-[220px] px-2.5 py-1.5 border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] text-xs font-mono"
              />
              <button
                type="button"
                onClick={pullInstagramClip}
                disabled={instagramPulling || !instagramUrl.trim()}
                className="px-2.5 py-1.5 border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] text-xs font-mono disabled:opacity-50"
              >
                {instagramPulling ? 'Pulling…' : 'Pull clip'}
              </button>
            </div>
            {instagramPullNote && (
              <p className="text-[11px] font-mono text-[#4E5570] mt-1">{instagramPullNote}</p>
            )}
            <div className="flex flex-wrap items-center gap-1.5 mt-2">
              <label htmlFor="caption-language-mode" className="text-[11px] font-mono text-[#4E5570]">
                Caption language
              </label>
              <select
                id="caption-language-mode"
                value={captionLanguageMode}
                onChange={(e) =>
                  setCaptionLanguageMode(
                    e.target.value as 'english' | 'devanagari_hindi' | 'roman_hinglish'
                  )
                }
                className="px-2 py-1.5 border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] font-mono text-[11px]"
              >
                <option value="english">English</option>
                <option value="roman_hinglish">Hinglish (Roman script)</option>
                <option value="devanagari_hindi">Hindi (Devanagari)</option>
              </select>
              <span className="text-[11px] font-mono text-[#4E5570]">
                {captionLanguageMode === 'roman_hinglish'
                  ? 'Preview: "yeh galti aapko mehngi padegi"'
                  : captionLanguageMode === 'devanagari_hindi'
                    ? 'Preview: "यह गलती आपको महंगी पड़ेगी"'
                    : 'Preview: "this mistake is costing you"'}
              </span>
            </div>
            <StakeIntakeFields
              plan={stakeIntakePlan}
              assessment={stakeIntake}
              answers={stakeAnswers}
              onAnswerChange={handleStakeAnswer}
              extraDetail={buyerDetail}
              onExtraDetailChange={setBuyerDetail}
            />
          </div>
        </section>
      )}

      {/* SEARCHABLE KNOWLEDGE BOOK (Curated animations & workflow skills) */}
      <CollapsiblePanel
        title="Knowledge book"
        summary="Saved editing patterns, animations and sources — open when you need them."
      >
        <Suspense fallback={<p role="status" className="text-sm text-[#454B66]">Loading the knowledge book…</p>}>
          <KnowledgeBookPanel />
        </Suspense>
      </CollapsiblePanel>

      <CollapsiblePanel
        title="Technique you control by hand (optional)"
        summary={
          manualTechnique
            ? `Chosen: ${techniqueSummary(manualTechnique)} — saved in this browser, not yet applied to rendering.`
            : 'All 41 editing techniques with manual controls — recorded as a recipe node, not yet applied to rendering.'
        }
      >
        <Suspense fallback={<p role="status" className="text-sm text-[#454B66]">Loading technique controls…</p>}>
          <EffectPresetPanel initialNode={manualTechnique} onRecipeChange={handleManualTechnique} />
        </Suspense>
      </CollapsiblePanel>

      {!selectedRun ? (
        <div className="border border-[#C6CCE4] bg-[#FFFFFF] p-6 text-sm text-[#171A2E] space-y-3">
          <h3 className="text-base font-semibold">No reels yet for {workspace.handle}</h3>
          <ol className="list-decimal list-inside space-y-1 text-[#454B66]">
            <li>Pick a theme above (or accept the Auto Theme suggestion) and confirm it.</li>
            <li>Add a reel topic, and optionally a learned style — the cut speed shown is the one that will apply.</li>
            <li>Click <strong className="text-[#B92C14]">Make my reel draft</strong>. The result waits here for your approval; nothing posts without you.</li>
          </ol>
          <p className="text-xs text-[#4E5570]">
            Prefer the one-button route? Or go to Home and press{' '}
            <strong className="text-[#B92C14]">Make my reel</strong>.
          </p>
        </div>
      ) : isPassedToday ? (
        <div className="border border-[#B92C14] p-5 bg-[#FFFFFF] space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-[#B92C14]">
              [{selectedRun.approvalStatus === 'stopped_cost_limit' ? 'STOPPED — COST LIMIT' : 'NOTHING WORTH MAKING TODAY'}]
            </h3>
            <span className="text-xs font-mono text-[#454B66]">
              Cost: {formatUsd(selectedRun.totalCostUsd)} ({formatInr(selectedRun.totalCostInr)})
            </span>
          </div>
          <p className="text-sm text-[#171A2E]">{selectedRun.nothingWorthMakingReason}</p>
          <p className="text-xs font-mono text-[#4E5570]">{selectedRun.trendFreshnessNote}</p>

          {selectedRun.council.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
              {selectedRun.council.map((c, idx) => (
                <div key={idx} className="border border-[#8B93B8] bg-[#DDE2F2] p-3 space-y-1">
                  <div className="flex justify-between text-xs font-mono font-semibold text-[#171A2E]">
                    <span>{c.role}</span>
                    <span className="text-[#B92C14]">[{c.stance.toUpperCase()}]</span>
                  </div>
                  <p className="text-xs text-[#20243A] leading-relaxed">{c.argument}</p>
                  <p className="text-xs text-[#4E5570]">Risk: {c.keyRisk}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : !pipelineUnlocked ? (
        <div className="border border-[#B92C14] bg-[#DDE2F2] p-6 text-center space-y-3 font-mono">
          <p className="text-sm font-semibold text-[#B92C14]">
            [THEME SELECTION REQUIRED]
          </p>
          <p className="text-xs text-[#171A2E]">
            ProofCut has no silent default theme. Use Auto Theme above (then click Accept Suggestion) or pick a theme pack, review your run settings, and click &quot;Confirm Theme &amp; Enable Pipeline&quot; to unlock generation and review outputs.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT COLUMN: Voice Recording Pipeline Step, Playable Video, Cover, Approval & Manual Handover */}
          <div className="lg:col-span-5 space-y-5">
            {/* Record Your Voice Pipeline Step (Human Voice Track) */}
            <Suspense fallback={<p role="status" className="border border-[#C6CCE4] bg-[#FFFFFF] p-4 text-sm text-[#454B66]">Loading the voice recorder…</p>}>
              <VoiceRecorder
                projectId={workspace.id}
                scriptLines={voiceoverScriptLines}
                scriptDurationsSec={selectedRun?.scenes.map((sc) => sc.durationSec)}
                initialTake={humanVoiceTake}
                activeVoiceLabel={voiceSelection.displayVoiceLabel}
                onTakeChange={(take) => setHumanVoiceTake(take)}
                runId={selectedRun?.id}
                onUploadGuidedTake={handleUploadGuidedTake}
              />
            </Suspense>

            {/* Learn from Video (Round 16): learn editing by watching a reference video */}
            <section className="border border-[#C6CCE4] p-4 bg-[#FFFFFF] space-y-3">
              <h3 className="text-sm font-semibold text-[#171A2E]">Learn from Video</h3>
              <p className="text-xs text-[#454B66]">
                Paste a YouTube link to a reel you like. ProofCut watches how it is
                edited — cut speed, transitions, captions, music sync — and saves
                that editing style so your next reel can copy it.
              </p>
              <div className="space-y-2">
                <input aria-label="YouTube link to learn from"
                  type="text"
                  value={learnVideoUrl}
                  onChange={(e) => setLearnVideoUrl(e.target.value)}
                  placeholder="YouTube URL, e.g. https://www.youtube.com/watch?v=..."
                  className="w-full px-2.5 py-1.5 border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] text-xs focus:outline-none focus:border-[#B92C14]"
                />
                <input aria-label="Name for this learned style"
                  type="text"
                  value={learnVideoLabel}
                  onChange={(e) => setLearnVideoLabel(e.target.value)}
                  placeholder="Label for this style (optional)"
                  className="w-full px-2.5 py-1.5 border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] text-xs focus:outline-none focus:border-[#B92C14]"
                />
                <button
                  type="button"
                  onClick={handleAnalyzeVideo}
                  disabled={analyzingVideo || !learnVideoUrl.trim()}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] hover:border-[#B92C14] hover:text-[#B92C14] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {analyzingVideo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                  {analyzingVideo ? 'Analyzing video…' : 'Analyze video'}
                </button>
              </div>
              {learnedStyles.length > 0 && (
                <div className="space-y-2 pt-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-xs font-semibold text-[#171A2E]">
                      Style library ({learnedStyles.length})
                    </p>
                    <p className="text-[11px] font-mono text-[#4E5570]">each measured from one video (n=1)</p>
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="search"
                      value={styleQuery}
                      onChange={(e) => setStyleQuery(e.target.value)}
                      placeholder="Search creator or niche…"
                      aria-label="Search style library"
                      className="flex-1 min-w-0 px-2.5 py-1.5 border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] text-xs focus:outline-none focus:border-[#B92C14]"
                    />
                    <select
                      value={stylePacingBand}
                      onChange={(e) => setStylePacingBand(e.target.value as typeof stylePacingBand)}
                      aria-label="Filter styles by pacing"
                      className="px-2 py-1.5 border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] text-xs focus:outline-none focus:border-[#B92C14]"
                    >
                      <option value="all">All pacing</option>
                      <option value="fast">Fast</option>
                      <option value="medium">Medium</option>
                      <option value="slow">Slow</option>
                    </select>
                  </div>
                  {(() => {
                    const cards = filterStyleCards(
                      learnedStyles.map((style) => styleCard(style, isDistilledStyleId(style.id))),
                      styleQuery,
                      stylePacingBand
                    );
                    if (cards.length === 0) {
                      return (
                        <p className="text-xs text-[#454B66]">
                          No styles match that search. Clear the search or pick another pacing band.
                        </p>
                      );
                    }
                    return (
                      <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                        {cards.map((card) => {
                          const selected = selectedLearnedStyleId === card.id;
                          return (
                            <article
                              key={card.id}
                              className={`border p-3 space-y-1.5 ${
                                selected ? 'border-[#B92C14] bg-[#DDE2F2]' : 'border-[#8B93B8] bg-[#E7EAF6]'
                              }`}
                            >
                              <div className="flex items-baseline justify-between gap-2">
                                <h4 className="text-xs font-semibold text-[#171A2E]">{card.creator}</h4>
                                <span className="text-[11px] font-mono text-[#4E5570] shrink-0">
                                  {card.isDistilled ? 'Distilled' : 'Your style'} · {card.sampleLabel}
                                </span>
                              </div>
                              {card.niche && <p className="text-[11px] text-[#454B66]">{card.niche}</p>}
                              <p className="text-[11px] font-mono text-[#454B66]">
                                ~{card.pacingSec}s/shot · {card.cutsPerMinute} cuts/min · {card.pacingLabel} pacing
                              </p>
                              <p className="text-[11px] text-[#4E5570] line-clamp-2">Captions: {card.captionStyle}</p>
                              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                                <button
                                  type="button"
                                  onClick={() => setSelectedLearnedStyleId(selected ? null : card.id)}
                                  className={`px-2.5 py-1 text-[11px] font-semibold border cursor-pointer ${
                                    selected
                                      ? 'bg-[#B92C14] text-[#FFFFFF] border-[#B92C14]'
                                      : 'border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] hover:border-[#B92C14] hover:text-[#B92C14]'
                                  }`}
                                >
                                  {selected ? 'Selected for next reel' : 'Use on next reel'}
                                </button>
                                {card.sourceUrl && (
                                  <a
                                    href={card.sourceUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-[11px] underline text-[#454B66] hover:text-[#B92C14]"
                                  >
                                    Source video
                                  </a>
                                )}
                                {!card.isDistilled && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      deleteLearnedStyle(card.id);
                                      setLearnedStyles(listAllLearnedStyles());
                                      if (selectedLearnedStyleId === card.id) setSelectedLearnedStyleId(null);
                                    }}
                                    className="text-[11px] font-mono text-[#4E5570] hover:text-[#171A2E] cursor-pointer"
                                  >
                                    Delete
                                  </button>
                                )}
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    );
                  })()}
                  {selectedLearnedStyle && (
                    <p className="text-xs text-[#454B66]">
                      {effectivePacing.detail} Transitions{' '}
                      {selectedLearnedStyle.patterns.transitions.join(', ') || 'none noted'},
                      captions {selectedLearnedStyle.patterns.captionStyle}.
                      {(() => {
                        const plan = planLearnedPacing(
                          selectedLearnedStyle.patterns.avgShotLengthSec
                        );
                        return plan ? (
                          <>
                            {' '}
                            Pacing plan: {plan.targetSceneCount} scenes × {plan.perSceneSec}s ≈{' '}
                            {plan.targetTotalSec}s total, max {plan.maxVoiceWordsPerScene} spoken
                            words per scene (acceptance: average scene within ±25% of{' '}
                            {plan.perSceneSec}s).
                          </>
                        ) : null;
                      })()}
                    </p>
                  )}
                </div>
              )}
            </section>

            <div className="border border-[#C6CCE4] p-4 bg-[#FFFFFF] space-y-4">
              <div className="flex items-center justify-between border-b border-[#C6CCE4] pb-2 text-xs font-mono text-[#454B66]">
                <span>FORMAT: {selectedRun.recommendedFormat.toUpperCase()}</span>
                <span className={isApproved ? 'text-[#B92C14] font-semibold' : 'text-[#171A2E]'}>
                  STATE: [{selectedRun.approvalStatus.replace(/_/g, ' ').toUpperCase()}]
                </span>
              </div>

              {selectedRun.recommendedFormat !== 'reel' && (
                <div className="border border-[#8B93B8] bg-[#DDE2F2] p-2.5 text-xs text-[#171A2E]">
                  <strong className="text-[#B92C14]">Format note:</strong> Orchestrator recommends a{' '}
                  <strong>{selectedRun.recommendedFormat}</strong> rather than forcing a Reel: {selectedRun.formatReason}
                </div>
              )}

              <Suspense fallback={<p role="status" className="text-sm text-[#454B66]">Loading the reel preview…</p>}>
                <ReelCanvasPlayer
                  run={selectedRun}
                  materials={workspace.materials}
                  creatorHandle={workspace.handle}
                  brandKit={selectedRun.brandKitSnapshot ?? activeBrandKit}
                  karaokeStyle={karaokeStyle}
                  selectedThumbnailId={selectedRun.selectedThumbnailId}
                  humanVoiceTake={humanVoiceTake}
                  onKaraokeStyleChange={handleKaraokeStyleChange}
                  onCoverReady={setLatestCoverUrl}
                  onSelectThumbnail={handleSelectThumbnail}
                  onThumbnailsCaptured={handleThumbnailsCaptured}
                />
              </Suspense>
            </div>

            {/* First-3s Hook Score & Plain Retention Read (Estimate) */}
            {activeHookScore && activeRetentionRead && (
              <div className="border border-[#C6CCE4] p-4 bg-[#FFFFFF] space-y-3">
                <div className="flex items-baseline justify-between border-b border-[#C6CCE4] pb-2">
                  <h3 className="text-sm font-semibold text-[#171A2E]">
                    First-3s Hook Score &amp; Retention Read
                  </h3>
                  <span className="text-xs font-mono font-semibold text-[#B92C14] tabular-nums">
                    {activeHookScore.score}/10
                  </span>
                </div>

                <div className="text-[11px] font-mono text-[#454B66] flex flex-wrap gap-3">
                  <span>
                    Hook in 0–3s:{' '}
                    <strong className="text-[#171A2E]">
                      {activeHookScore.hookAppearsInFirst3Sec ? 'YES' : 'NO'}
                    </strong>
                  </span>
                  <span>
                    Transcript:{' '}
                    <strong className="text-[#171A2E]">
                      {activeHookScore.transcriptAvailable ? 'Available' : 'Empty'}
                    </strong>
                  </span>
                  <span className="text-[#4E5570]">Separate from Stranger 2s Hook</span>
                </div>

                <div className="space-y-1.5 text-xs">
                  {activeHookScore.reasons.map((r) => (
                    <div key={r.factor} className="border border-[#C6CCE4] bg-[#E7EAF6] p-2 space-y-0.5">
                      <div className="flex items-center justify-between font-mono text-[11px]">
                        <strong className="text-[#171A2E]">{r.label}</strong>
                        <span className="text-[#B92C14] tabular-nums">
                          {r.points}/{r.maxPoints}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#454B66]">{r.evidence}</p>
                    </div>
                  ))}
                </div>

                <div className="border-t border-[#C6CCE4] pt-2.5 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-semibold text-[#171A2E]">Retention Read</h4>
                    <span className="text-[10px] font-mono text-[#B92C14]">ESTIMATE ONLY</span>
                  </div>
                  <p className="text-[10px] font-mono text-[#4E5570]">
                    {activeRetentionRead.disclaimer}
                  </p>
                  <div className="space-y-1">
                    {activeRetentionRead.points.map((pt) => (
                      <div key={pt.stage} className="border border-[#C6CCE4] bg-[#E7EAF6] p-2 text-[11px]">
                        <div className="flex items-center justify-between font-mono">
                          <strong className="text-[#171A2E]">
                            {pt.label} ({pt.timeRangeSec})
                          </strong>
                          <span className="text-[#B92C14]">[{pt.risk.toUpperCase()} RISK]</span>
                        </div>
                        <p className="text-[#454B66] mt-0.5">{pt.reason}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Creator Approval Gate */}
            <div className="approval-card border border-[#6E7699] p-4 bg-[#FFFFFF] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#C6CCE4] pb-2">
                <h3 className="text-sm font-semibold text-[#171A2E]">Your approval</h3>
                <ProofSeal variant={isApproved ? 'approved' : 'decision'} humanApprovalAttested={isApproved} />
                <span className="text-xs font-mono font-semibold text-[#B92C14]">Auto-publish: OFF — you approve &amp; post</span>
              </div>

              <div className="border border-[#C6CCE4] bg-[#E7EAF6] p-3 space-y-2 text-xs">
                <p>
                  <span className="font-mono text-[#454B66]">Hook: </span>
                  <strong className="text-[#171A2E]">{selectedRun.hook || 'No hook recorded'}</strong>
                </p>
                <p className="font-mono text-[11px] text-[#454B66]">
                  {selectedRun.scenes.length} scenes ·{' '}
                  {selectedRun.scenes.reduce((sum, sc) => sum + sc.durationSec, 0).toFixed(1)}s total
                  {selectedRun.targetPacingSec ? ` · target pacing ${selectedRun.targetPacingSec}s/scene` : ''}
                  {selectedRun.critique
                    ? ` · Critique ${selectedRun.critique.overallScore}/10 (${selectedRun.critique.verdict})`
                    : ' · Critique pending'}
                </p>
                <ol className="space-y-1">
                  {selectedRun.scenes.map((sc) => (
                    <li key={sc.sceneNumber} className="flex gap-2">
                      <span className="font-mono text-[#B92C14] shrink-0">
                        {sc.sceneNumber}. {sc.durationSec.toFixed(1)}s
                      </span>
                      <span className="text-[#454B66]">{sc.onScreenCaption}</span>
                    </li>
                  ))}
                </ol>
                <p>
                  <span className="font-mono text-[#454B66]">Chosen caption: </span>
                  <span className="text-[#20243A]">{editedCaption || selectedRun.caption || 'None picked yet'}</span>
                </p>
                {(() => {
                  const assets = buildApprovalAssets(selectedRun, workspace.materials);
                  return assets.length > 0 ? (
                    <div>
                      <p className="font-mono text-[11px] text-[#454B66] mb-1">Assets &amp; licences</p>
                      <ul className="space-y-1">
                        {assets.map((a, idx) => (
                          <li key={idx} className="text-[#454B66]">
                            <span className="text-[#171A2E]">{a.role}:</span> {a.title} — {a.licence}
                            {a.credit ? ` · credit ${a.credit}` : ''}
                            {a.licenceUnknown ? (
                              <span className="text-[#B92C14]"> · check licence before commercial use</span>
                            ) : null}
                            {a.sourceUrl ? (
                              <>
                                {' · '}
                                <a href={a.sourceUrl} target="_blank" rel="noreferrer" className="underline hover:text-[#B92C14]">
                                  source
                                </a>
                              </>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : (
                    <p className="text-[11px] text-[#4E5570]">
                      No third-party asset licences recorded for this run.
                    </p>
                  );
                })()}
              </div>

              {approvalState && (
                <div
                  role="status"
                  className={`border p-3 space-y-2 ${
                    approvalState.state === 'blocked' || approvalState.state === 'waiting'
                      ? 'border-[#B92C14] bg-[#DDE2F2]'
                      : 'border-[#C6CCE4] bg-[#E7EAF6]'
                  }`}
                >
                  <p className="text-sm font-semibold text-[#171A2E]">
                    {approvalState.headline}
                    {selectedRun.critique
                      ? ` · Stranger Critique ${selectedRun.critique.overallScore}/10 (${selectedRun.critique.verdict})`
                      : ''}
                    {selectedRun.coherenceLint
                      ? selectedRun.coherenceLint.allPassed
                        ? ' · Coherence check passed'
                        : ' · Coherence check failed'
                      : ''}
                  </p>
                  {approvalState.reasons.length > 0 && (
                    <div>
                      <p className="text-[11px] font-mono text-[#454B66] mb-1">Why it cannot be approved yet</p>
                      <ul className="list-disc list-inside text-xs text-[#20243A] space-y-0.5">
                        {approvalState.reasons.map((r, idx) => (
                          <li key={idx}>{r}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {approvalState.fixes.length > 0 && (
                    <div>
                      <p className="text-[11px] font-mono text-[#454B66] mb-1">What to do next</p>
                      <ul className="list-disc list-inside text-xs text-[#454B66] space-y-0.5">
                        {approvalState.fixes.map((f, idx) => (
                          <li key={idx}>{f}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {scriptAudit && (
                <div className="border border-[#C6CCE4] bg-[#E7EAF6] p-3 space-y-2 text-xs">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h4 className="text-xs font-semibold text-[#171A2E]">Script audit</h4>
                    <span className="font-mono text-[11px] text-[#454B66]">
                      Dry rubric {scriptAudit.rubric.total}/10 · payoff {scriptAudit.payoff.verdict} · figures {scriptAudit.figures?.verdict ?? 'unrecorded'} · coherence{' '}
                      {scriptAudit.coherence.passed ? 'passed' : `${scriptAudit.coherence.flagged.length} line(s) flagged`}
                    </span>
                  </div>
                  <p className="font-mono text-[11px] text-[#454B66]">
                    Hook {scriptAudit.rubric.components.hook.score}/{scriptAudit.rubric.components.hook.max} · Retention{' '}
                    {scriptAudit.rubric.components.retention.score}/{scriptAudit.rubric.components.retention.max} · Payoff{' '}
                    {scriptAudit.rubric.components.payoff.score}/{scriptAudit.rubric.components.payoff.max} · Voice{' '}
                    {scriptAudit.rubric.components.voice.score}/{scriptAudit.rubric.components.voice.max}
                  </p>
                  <p className="text-[11px] text-[#4E5570]">{scriptAudit.rubric.label}</p>
                  {!selectedRun.scriptAudit && (
                    <p className="text-[11px] text-[#4E5570]">
                      Recomputed from this run's scenes for display — no script audit was recorded at generation.
                    </p>
                  )}
                  {scriptGate && scriptGate.blockedReasons.length > 0 && (
                    <div>
                      <p className="font-mono text-[11px] text-[#B92C14] mb-1">
                        {mode === 'personal'
                          ? 'Personal mode warning — agency would block approval on:'
                          : 'Blocking approval (agency):'}
                      </p>
                      <ul className="list-disc list-inside space-y-0.5 text-[#20243A]">
                        {scriptGate.blockedReasons.map((r, idx) => (
                          <li key={idx}>{r}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {scriptGate && scriptGate.warnings.length > 0 && (
                    <ul className="list-disc list-inside space-y-0.5 text-[#454B66]">
                      {scriptGate.warnings.map((w, idx) => (
                        <li key={idx}>{w}</li>
                      ))}
                    </ul>
                  )}
                  {scriptAudit.repair && scriptAudit.repair.changes.length > 0 && (
                    <details>
                      <summary className="min-h-11 cursor-pointer py-2 font-medium text-[#2B3049]">
                        Dry script repairs applied before sourcing ({scriptAudit.repair.changes.length}) — rubric{' '}
                        {scriptAudit.repair.rubricBefore} → {scriptAudit.repair.rubricAfter}
                      </summary>
                      <ul className="list-disc list-inside space-y-0.5 text-[#454B66]">
                        {scriptAudit.repair.changes.map((c, idx) => (
                          <li key={idx}>
                            Scene {(c.beatIndex ?? 0) + 1} ({c.kind.replace(/_/g, ' ')}): “{c.before}” → “{c.after}” — {c.reason}
                          </li>
                        ))}
                        {scriptAudit.repair.rejected.map((r, idx) => (
                          <li key={`rejected-${idx}`}>{r}</li>
                        ))}
                      </ul>
                    </details>
                  )}
                </div>
              )}

              {approvalAudits && selectedRun.scenes.length > 0 && (
                <div className="border border-[#C6CCE4] bg-[#E7EAF6] p-3 space-y-1 text-xs">
                  <h4 className="text-xs font-semibold text-[#171A2E]">Audio hook audit</h4>
                  <p className="text-[11px] text-[#20243A]">
                    {describeAudioHookEvidence(selectedRun.audioHookEvidence, approvalAudits.audio)}
                  </p>
                  {approvalAudits.audio.issues.length > 0 && (
                    <ul className="list-disc list-inside space-y-0.5 text-[11px] text-[#454B66]">
                      {approvalAudits.audio.issues.map((issue, idx) => (
                        <li key={idx}>{issue}</li>
                      ))}
                    </ul>
                  )}
                  <p className="text-[11px] text-[#4E5570]">
                    {approvalAudits.integrity.disclosure}
                  </p>
                  <p className="text-[11px] text-[#4E5570]">
                    {approvalAudits.batch29.disclosure}
                  </p>
                  <p className="text-[11px] text-[#4E5570]">
                    {approvalAudits.audio.verdict === 'fail'
                      ? mode === 'personal'
                        ? 'Personal mode warning — agency approval would block on this measured fail.'
                        : 'Measured fail: agency approval is blocked until the opening audio is fixed.'
                      : approvalAudits.audio.verdict === 'pass'
                        ? 'Measured pass on the recorded evidence. Human approval still required.'
                        : 'Not a pass: unmeasured or warning items are disclosed above and do not block approval.'}
                  </p>
                </div>
              )}

              {(isFailedCritique || approvalState?.state === 'blocked') && (
                <div className="space-y-1.5">
                  <button
                    type="button"
                    onClick={handleReworkFailedRun}
                    disabled={
                      reworkBusy || workspace.systemPaused || !pipelineUnlocked || !hasCreateTopic(createTopic, runSettings?.sourceTopic)
                    }
                    aria-describedby="rework-hint"
                    className="inline-flex items-center gap-2 px-3 py-2 text-xs font-semibold bg-[#B92C14] text-[#FFFFFF] border border-[#B92C14] hover:bg-[#8F210E] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                  >
                    {reworkBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                    {reworkBusy
                      ? `Reworking…${generationElapsedSec > 0 ? ` (${generationElapsedSec}s so far)` : ''}`
                      : 'Rework using critique feedback'}
                  </button>
                  <p id="rework-hint" className="text-[11px] text-[#454B66]">
                    {reworkBusy
                      ? 'Making a new version that answers the critique notes. Keep this tab open; it will land back here for approval.'
                      : workspace.systemPaused
                        ? 'Rework is paused with the system. Resume (top bar) to rework.'
                        : !pipelineUnlocked
                          ? 'Confirm a theme above first — rework uses the confirmed theme and run settings.'
                          : !hasCreateTopic(createTopic, runSettings?.sourceTopic)
                            ? 'Add a reel topic in Your reel settings above first — rework needs one.'
                            : 'Creates a new version from the critique notes at the pacing shown above. This run stays blocked; nothing posts automatically.'}
                  </p>
                </div>
              )}

              {!isFailedCritique && (
                <>
                  <div className="text-xs text-[#454B66] space-y-1 font-mono bg-[#E7EAF6] border border-[#C6CCE4] p-2.5">
                    <p>Suggested time: {selectedRun.suggestedPostTimeIst}</p>
                    <p>{selectedRun.aiDisclosure.disclosureText}</p>
                    {selectedRun.aiDisclosure.platformFlags.map((f, i) => (
                      <p key={i}>• {f}</p>
                    ))}
                  </div>

                  {personalOverride && approvalGate && !approvalGate.allowed && (
                    <p role="status" className="border border-[#FFC24B] bg-[#FFF6E0] p-2.5 text-xs text-[#171A2E]">
                      Personal mode: quality gates above warn instead of blocking, so you can still approve.
                      Agency mode would block on: {approvalGate.reason}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleDecision('approve')}
                      disabled={approveDisabled}
                      title={
                        !isApproved && approvalGate && !approvalGate.allowed
                          ? personalOverride
                            ? `Personal mode warning (agency would block): ${approvalGate.reason}`
                            : approvalGate.reason
                          : undefined
                      }
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#B92C14] text-[#FFFFFF] border border-[#B92C14] hover:bg-[#8F210E] disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <Check className="w-3.5 h-3.5" />
                      {isApproved ? 'Approved by Creator' : 'Approve for Manual Posting'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDecision('reject')}
                      disabled={approvalBusy}
                      className="inline-flex items-center gap-1 px-3 py-2 text-xs border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] hover:border-[#B92C14] hover:text-[#B92C14] cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Reject
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      copyText(
                        'ig-handover',
                        `${editedCaption}\n\n[${selectedRun.aiDisclosure.disclosureText}]\n[Suggested time: ${selectedRun.suggestedPostTimeIst}]`
                      )
                    }
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] hover:border-[#B92C14] hover:text-[#B92C14] cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copiedId === 'ig-handover' ? 'Copied Instagram Handover' : 'Copy Caption + AI Disclosure'}
                  </button>

                  {/* Paste-Back Live Post URL after manual posting */}
                  {isApproved && (
                    <div className="pt-3 border-t border-[#C6CCE4] space-y-2">
                      <p className="text-xs font-semibold text-[#171A2E]">
                        After you post manually, paste back the link:
                      </p>
                      <div className="flex gap-2">
                        <input aria-label="Live post URL"
                          type="url"
                          value={postedUrl}
                          onChange={(e) => setPostedUrl(e.target.value)}
                          placeholder="https://www.instagram.com/reel/..."
                          className="flex-1 px-2.5 py-1.5 text-xs border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] placeholder:text-[#4E5570] focus:outline-none focus:border-[#B92C14]"
                        />
                        <select
                          aria-label="Posting time slot"
                          value={postedSlot}
                          onChange={(e) => setPostedSlot(e.target.value as '10:30 PM IST' | '12:30 AM IST' | 'Other')}
                          className="px-2 py-1.5 text-xs border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] focus:outline-none focus:border-[#B92C14]"
                        >
                          <option value="10:30 PM IST">10:30 PM IST</option>
                          <option value="12:30 AM IST">12:30 AM IST</option>
                          <option value="Other">Other</option>
                        </select>
                      </div>
                      <button
                        type="button"
                        onClick={handleLogPostedUrl}
                        disabled={postingBusy}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] hover:border-[#B92C14] hover:text-[#B92C14] cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        {selectedRun.approvalStatus === 'posted_manually'
                          ? 'Update Posted Link'
                          : 'Mark Posted Manually & Open Results Row'}
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* YouTube Shorts Handover (Section 4) */}
            {selectedRun.youtubeHandover && (
              <div className="border border-[#C6CCE4] p-4 bg-[#FFFFFF] space-y-2">
                <div className="flex items-center justify-between border-b border-[#C6CCE4] pb-1.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#171A2E]">
                    YouTube Shorts Handover (Manual)
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      copyText(
                        'yt-handover',
                        `Title: ${selectedRun.youtubeHandover!.title}\n\n${selectedRun.youtubeHandover!.description}\n\nAltered or synthetic content: ${selectedRun.youtubeHandover!.alteredOrSyntheticAnswer}`
                      )
                    }
                    className="text-xs underline text-[#B92C14] hover:text-[#8F210E] cursor-pointer"
                  >
                    {copiedId === 'yt-handover' ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <p className="text-xs text-[#171A2E]">
                  <strong>Title:</strong> {selectedRun.youtubeHandover.title}
                </p>
                <p className="text-xs whitespace-pre-line text-[#454B66]">
                  {selectedRun.youtubeHandover.description}
                </p>
                <p className="text-xs font-mono border border-[#C6CCE4] bg-[#E7EAF6] text-[#20243A] p-2">
                  Altered / synthetic content answer:{' '}
                  <strong className="text-[#B92C14]">{selectedRun.youtubeHandover.alteredOrSyntheticAnswer}</strong> (
                  {selectedRun.youtubeHandover.disclosureReason})
                </p>
              </div>
            )}
          </div>

          {/* RIGHT COLUMN: 3 Captions, Beat-Sync Waveform Timeline, 1-Sentence Edit, Critique, Measurable Checks, Council */}
          <div className="lg:col-span-7 space-y-5">
            {/* Three Captions in Different Styles (Section 4 & 13) */}
            <section className="border border-[#C6CCE4] p-4 bg-[#FFFFFF] space-y-3">
              <div className="flex items-baseline justify-between border-b border-[#C6CCE4] pb-2">
                <h3 className="text-sm font-semibold text-[#171A2E]">
                  Caption choices (pick one, or edit)
                </h3>
                <span className="text-xs font-mono text-[#4E5570]">Pick one or edit below</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {selectedRun.captionOptions.map((opt) => {
                  const chosen = selectedCaptionId === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSelectCaptionOption(opt.id)}
                      className={`text-left p-3 border text-xs space-y-1.5 cursor-pointer transition-colors ${
                        chosen
                          ? 'border-[#B92C14] bg-[#DDE2F2]'
                          : 'border-[#C6CCE4] bg-[#E7EAF6] hover:border-[#565E7D]'
                      }`}
                    >
                      <div className="flex items-center justify-between font-mono font-semibold text-[#171A2E]">
                        <span className={chosen ? 'text-[#B92C14]' : ''}>{opt.label}</span>
                        <span className={opt.lintPassed ? 'text-[#B92C14]' : 'text-[#454B66]'}>
                          [{opt.lintPassed ? 'LINT OK' : 'CHECK'}]
                        </span>
                      </div>
                      <p className="whitespace-pre-line text-[#20243A] leading-relaxed">{opt.text}</p>
                      {opt.lintIssues.length > 0 && (
                        <p className="font-mono text-[11px] text-[#454B66]">
                          Flags: {opt.lintIssues.join(' ')}
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>

              <div>
                <label htmlFor="chosen-caption-edit" className="block text-xs font-medium text-[#454B66] mb-1">
                  Final caption for handover (editing asks before updating your Voice Profile):
                </label>
                <textarea
                  id="chosen-caption-edit"
                  rows={3}
                  value={editedCaption}
                  onChange={(e) => setEditedCaption(e.target.value)}
                  className="w-full p-2.5 text-sm border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] focus:outline-none focus:border-[#B92C14]"
                />
              </div>

              {/* Safe Single-Hashtag Pack + Download Clip Pack (Feature 5) */}
              {(() => {
                const hashPack = buildSafeHashtagPack(selectedRun, workspace.handle);
                return (
                  <div className="border-t border-[#C6CCE4] pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div className="space-y-1">
                      <p className="font-semibold text-[#171A2E]">
                        Hashtag Pack (Max 1 Hashtag · Zero Hype Words):{' '}
                        <span className="font-mono underline text-[#B92C14]">{hashPack.primaryRecommendedTag}</span>
                      </p>
                      <p className="font-mono text-[11px] text-[#4E5570]">
                        Single-pick alternatives: {hashPack.optionalSinglePickAlternatives.join(' · ')} — {hashPack.ruleNote}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={handleExportRunFountain}
                        className="inline-flex items-center gap-1.5 px-3 py-2 font-semibold border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] hover:border-[#B92C14] hover:text-[#B92C14] cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5 text-[#B92C14]" />
                        Export .fountain
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadClipPack}
                        className="inline-flex items-center gap-1.5 px-3 py-2 font-semibold bg-[#B92C14] text-[#FFFFFF] border border-[#B92C14] hover:bg-[#8F210E] cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download Clip Pack
                      </button>
                    </div>
                  </div>
                );
              })()}
            </section>

            {selectedRun.scenes.length > 0 && (
              <Suspense fallback={<p role="status" className="border border-[#C6CCE4] bg-[#FFFFFF] p-4 text-sm text-[#454B66]">Loading the timeline editor…</p>}>
                <TimelineEditorPanel
                  key={selectedRun.id}
                  workspaceId={workspace.id}
                  run={selectedRun}
                  onWorkspaceUpdated={onWorkspaceUpdated}
                />
              </Suspense>
            )}

            {/* One-Sentence Targeted Change + Version History (Section 4 & 12) */}
            <section className="border border-[#C6CCE4] p-4 bg-[#FFFFFF] space-y-3">
              <div className="flex items-baseline justify-between">
                <h3 className="text-sm font-semibold text-[#171A2E]">
                  One-Sentence Targeted Change (Redoes Only the Affected Part)
                </h3>
                <span className="text-xs font-mono text-[#4E5570]">
                  {selectedRun.versions.length} version(s) kept
                </span>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <select
                  aria-label="Target part to redo"
                  value={editPart}
                  onChange={(e) => setEditPart(e.target.value as 'hook' | 'captions' | 'scenes')}
                  className="px-2.5 py-2 text-xs font-mono border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] focus:outline-none focus:border-[#B92C14]"
                >
                  <option value="hook">Hook only</option>
                  <option value="captions">3 Captions only</option>
                  <option value="scenes">Scene lines only</option>
                </select>
                <input aria-label="One-sentence edit request"
                  type="text"
                  value={editSentence}
                  onChange={(e) => setEditSentence(e.target.value)}
                  placeholder='e.g., "make the hook more natural Hinglish" or "cut scene 2 to 6 words"'
                  className="flex-1 px-3 py-2 text-xs border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] placeholder:text-[#4E5570] focus:outline-none focus:border-[#B92C14]"
                />
                <button
                  type="button"
                  onClick={handleTargetedEdit}
                  disabled={targetedBusy || !editSentence.trim() || workspace.systemPaused}
                  className="px-3.5 py-2 text-xs font-semibold bg-[#B92C14] text-[#FFFFFF] border border-[#B92C14] hover:bg-[#8F210E] disabled:opacity-40 whitespace-nowrap cursor-pointer"
                >
                  {targetedBusy ? 'Updating...' : 'Apply 1-Part Edit'}
                </button>
              </div>

              {selectedRun.versions.length > 1 && (
                <div className="flex flex-wrap items-center gap-2 pt-1 text-xs font-mono">
                  <span className="inline-flex items-center gap-1 text-[#4E5570]">
                    <History className="w-3.5 h-3.5" /> Restore prior version:
                  </span>
                  {selectedRun.versions.map((v) => (
                    <button
                      key={v.version}
                      type="button"
                      onClick={() => handleRestoreVersion(v.version)}
                      className="px-2 py-0.5 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] hover:border-[#B92C14] hover:text-[#B92C14] cursor-pointer"
                      title={v.changeRequest}
                    >
                      v{v.version} ({v.affectedPart})
                    </button>
                  ))}
                </div>
              )}
            </section>

            {(selectedRun.grounding || selectedRun.stageResilience) && (
              <div className="border border-[#C6CCE4] bg-[#E7EAF6] p-3 text-xs text-[#171A2E] space-y-1">
                {selectedRun.stageResilience?.map((r) => (
                  <p key={r.stage}>
                    {describeStageRecord(r)}
                    {r.userMessage ? ` — ${r.userMessage}` : ''}
                  </p>
                ))}
                {selectedRun.recipeOverrides?.map((o) => (
                  <p key={o}>Recipe override: {o}</p>
                ))}
                {selectedRun.scenes.map((sc) =>
                  sc.candidateLog?.length ? (
                    <details key={sc.sceneNumber}>
                      <summary>
                        Scene {sc.sceneNumber} footage candidates
                        {sc.fallbackRung === 'text_card' ? ' (none matched: text card)' : ''}
                      </summary>
                      {sc.candidateLog.map((c, i) => (
                        <p key={i}>
                          {c.chosen ? 'Chosen: ' : ''}
                          {c.provider} · {c.title} · search “{c.query}” · matched: {c.matchedNouns.join(', ') || 'nothing'}
                        </p>
                      ))}
                    </details>
                  ) : null
                )}
                {selectedRun.grounding?.factsNotSearchVerified && (
                  <>
                    <p className="text-[#B92C14]">
                      {FACTS_NOT_VERIFIED_LABEL}: {selectedRun.grounding.reason}
                    </p>
                    {selectedRun.unverifiedClaims?.map((c, i) => (
                      <p key={i}>
                        {c.where}: “{c.text}” — {c.label}
                      </p>
                    ))}
                  </>
                )}
              </div>
            )}

            {/* Independent Stranger Critique (Picture & Sound Separately + Together) */}
            {selectedRun.critique && (
              <section className="border border-[#C6CCE4] p-4 bg-[#FFFFFF] space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#C6CCE4] pb-2">
                  <h3 className="text-sm font-semibold text-[#171A2E]">
                    Independent Stranger Critique —{' '}
                    <span className="text-[#B92C14]">[{selectedRun.critique.verdict}]</span> ({selectedRun.critique.overallScore}/10)
                  </h3>
                  <span className="text-xs font-mono text-[#4E5570]">
                    Reviewer: {selectedRun.critique.reviewerModel}
                  </span>
                </div>

                {(() => {
                  const previous = workspace.reelRuns
                    .slice(workspace.reelRuns.findIndex((r) => r.id === selectedRun.id) + 1)
                    .find((r) => r.critique);
                  const note = previous?.critique ? describeJudgeChange(selectedRun.critique, previous.critique) : null;
                  return note ? (
                    <p className="text-xs text-[#B92C14]">Compared with “{previous!.title}”: {note}</p>
                  ) : null;
                })()}
                <p className="text-xs font-mono text-[#454B66] bg-[#E7EAF6] border border-[#C6CCE4] p-2">
                  {selectedRun.critique.singleProviderNotice}
                </p>

                <p className="text-sm text-[#171A2E]">{selectedRun.critique.strangerSummary}</p>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs font-mono tabular-nums text-[#20243A]">
                  <div className="border border-[#C6CCE4] bg-[#E7EAF6] p-2">2s Hook: {selectedRun.critique.hook2SecScore}/10</div>
                  <div className="border border-[#C6CCE4] bg-[#E7EAF6] p-2">Sound-Off: {selectedRun.critique.soundOffReadabilityScore}/10</div>
                  <div className="border border-[#C6CCE4] bg-[#E7EAF6] p-2">Voice: {selectedRun.critique.voiceAuthenticityScore}/10</div>
                  <div className="border border-[#C6CCE4] bg-[#E7EAF6] p-2">Originality: {selectedRun.critique.originalityVsSlopScore}/10</div>
                  <div className="border border-[#C6CCE4] bg-[#E7EAF6] p-2">Sound Match: {selectedRun.critique.audioMatchScore}/10</div>
                  <div className="border border-[#C6CCE4] bg-[#E7EAF6] p-2">Night Comfort: {selectedRun.critique.nightComfortScore}/10</div>
                </div>

                <p className="text-xs font-mono text-[#454B66] bg-[#E7EAF6] border border-[#C6CCE4] p-2">
                  {selectedRun.critique.voiceCeilingLabel ?? resolveVoiceCeiling({
                    audioVoicePath: selectedRun.audioVoicePath,
                    hasAudio: Boolean(selectedRun.audioWavBase64),
                    voiceName: selectedRun.audioVoiceName,
                    scenes: selectedRun.scenes,
                  }).label}
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="border border-[#C6CCE4] bg-[#E7EAF6] p-2.5">
                    <p className="font-semibold text-[#171A2E] mb-1">Picture Review</p>
                    <p className="text-[#454B66]">{selectedRun.critique.pictureReview}</p>
                  </div>
                  <div className="border border-[#C6CCE4] bg-[#E7EAF6] p-2.5">
                    <p className="font-semibold text-[#171A2E] mb-1">Sound Review</p>
                    <p className="text-[#454B66]">{selectedRun.critique.soundReview}</p>
                  </div>
                </div>

                {selectedRun.critique.failedReasons.length > 0 && (
                  <div className="border border-[#B92C14] bg-[#DDE2F2] p-3 text-xs space-y-1 text-[#171A2E]">
                    <p className="font-semibold text-[#B92C14]">Blocking Failure Reasons:</p>
                    <ul className="list-disc pl-4 space-y-0.5">
                      {selectedRun.critique.failedReasons.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <p className="text-xs text-[#454B66]">
                  <strong className="text-[#171A2E]">Suggested fix:</strong> {selectedRun.critique.suggestedFix}
                </p>

                {/* Per-Scene Retention Curve Estimate (Feature 6 — Honest Estimate, 7.2/10 Bar) */}
                {(() => {
                  const curve = computeClipRetentionCurve(selectedRun);
                  if (curve.points.length === 0) return null;
                  return (
                    <div className="border-t border-[#C6CCE4] pt-3 space-y-2 text-xs">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p className="font-semibold text-[#171A2E]">
                          Retention Curve Estimate per Scene (Est. Completion: {curve.estimatedCompletionPct}%)
                        </p>
                        <span className={`font-mono text-[11px] font-semibold ${curve.meetsReleaseBar ? 'text-[#B92C14]' : 'text-[#454B66]'}`}>
                          Release Bar 7.2/10: [{curve.meetsReleaseBar ? 'PASS' : 'BLOCKED'}]
                        </span>
                      </div>
                      <p className="text-[11px] font-mono text-[#4E5570]">
                        Derived locally from Stranger Critique scores, scene duration & beat-sync — NOT real Instagram Insights.
                      </p>
                      <div className="space-y-1.5">
                        {curve.points.map((pt) => (
                          <div key={pt.sceneNumber} className="space-y-0.5">
                            <div className="flex items-center justify-between font-mono text-[11px] text-[#20243A]">
                              <span>
                                Scene {pt.sceneNumber} ({pt.startSec}s–{pt.endSec}s) · [{pt.dropRisk.toUpperCase()} DROP RISK]
                              </span>
                              <strong className="text-[#B92C14]">{pt.estimatedRetentionPct}%</strong>
                            </div>
                            <div className="w-full h-2 border border-[#8B93B8] bg-[#E7EAF6]">
                              <div className="h-full bg-[#B92C14]" style={{ width: `${pt.estimatedRetentionPct}%` }} />
                            </div>
                            <p className="text-[11px] text-[#454B66]">{pt.reason}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}
              </section>
            )}

            {/* Reel Recipe & Coherence Lint L1–L6 (Round 12 §2.3) — deterministic pass/fail, not a score.
                Any failed rule blocks approval; the run must not pass as ready. */}
            {selectedRun.recipe && (
              <CollapsiblePanel
                title="Caption–picture check"
                summary={
                  selectedRun.coherenceLint
                    ? selectedRun.coherenceLint.allPassed
                      ? 'Passed — captions and pictures line up.'
                      : plainCoherenceSummary(selectedRun.coherenceLint)
                    : 'No check stored for this draft.'
                }
              >
              <section className="space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#C6CCE4] pb-2">
                  <h3 className="text-sm font-semibold text-[#171A2E]">
                    Caption–picture check
                  </h3>
                  <span
                    className={`text-xs font-mono ${
                      selectedRun.coherenceLint
                        ? selectedRun.coherenceLint.allPassed
                          ? 'text-[#B92C14]'
                          : 'text-[#171A2E] underline underline-offset-2'
                        : 'text-[#454B66]'
                    }`}
                  >
                    [
                    {selectedRun.coherenceLint
                      ? selectedRun.coherenceLint.allPassed
                        ? 'LINT PASSED'
                        : 'LINT FAILED — BLOCKED FROM APPROVAL'
                      : 'LINT NOT RUN'}
                    ]
                  </span>
                </div>
                <p className="text-xs font-mono text-[#454B66]">
                  Recipe: {RECIPE_PRESET_LABELS[selectedRun.recipe.presetId] ?? selectedRun.recipe.presetId} ·{' '}
                  {selectedRun.recipe.chosenBy === 'human' ? 'Chosen by creator' : 'Suggested by Auto Theme'} ·{' '}
                  {selectedRun.recipe.reason}
                </p>
                {selectedRun.voiceTimingSource && (
                  <p className="text-[11px] font-mono text-[#4E5570]">
                    Voice timings:{' '}
                    {selectedRun.voiceTimingSource === 'measured_stt'
                      ? 'measured from the spoken audio (STT lines)'
                      : selectedRun.voiceTimingSource === 'estimated_from_measured_total'
                        ? 'estimated from the measured total audio duration (word share)'
                        : 'none — text-led run'}
                  </p>
                )}
                {selectedRun.originality && selectedRun.originality.needsBuyerInput.length > 0 && (
                  <div className="border border-[#C6CCE4] bg-[#E7EAF6] p-2.5 space-y-1">
                    <p className="text-xs font-mono font-semibold text-[#171A2E]">
                      Needs your detail (originality {selectedRun.originality.beforeScore}/10 → {selectedRun.originality.finalScore}/10)
                    </p>
                    <ul className="list-none space-y-0.5 text-[11px] font-mono text-[#454B66]">
                      {selectedRun.originality.needsBuyerInput.map((need, idx) => (
                        <li key={idx}>{need.placeholder} — {need.ask}</li>
                      ))}
                    </ul>
                    <p className="text-[11px] font-mono text-[#4E5570]">
                      Add it in "Your number, mistake, or example" above and regenerate; nothing was invented for you.
                    </p>
                  </div>
                )}
                {selectedRun.generationRepairs && selectedRun.generationRepairs.length > 0 && (
                  <div className="border border-[#C6CCE4] bg-[#E7EAF6] p-2.5 space-y-1">
                    <p className="text-xs font-mono font-semibold text-[#171A2E]">
                      Generation repairs (deterministic, applied once — no extra LLM call)
                    </p>
                    <ul className="list-none space-y-0.5 text-[11px] font-mono text-[#454B66]">
                      {selectedRun.generationRepairs.map((note, idx) => (
                        <li key={idx}>{note}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {selectedRun.coherenceLint ? (
                  <div className="space-y-2">
                    {selectedRun.coherenceLint.scenes.map((sceneLint) => (
                      <div key={sceneLint.sceneNumber} className="border border-[#C6CCE4] bg-[#E7EAF6] p-2.5 space-y-1">
                        <p className="text-xs font-mono font-semibold text-[#171A2E]">
                          Scene {sceneLint.sceneNumber} —{' '}
                          <span className={sceneLint.passed ? 'text-[#B92C14]' : 'text-[#171A2E] underline underline-offset-2'}>
                            {sceneLint.passed ? 'PASS' : 'FAIL'}
                          </span>
                          {selectedRun.scenes.find((s) => s.sceneNumber === sceneLint.sceneNumber)?.fallbackRung ===
                            'text_card' && ' · text card (no footage — caption is the scene)'}
                        </p>
                        <ul className="list-none space-y-0.5 text-[11px] font-mono text-[#454B66]">
                          {sceneLint.results.map((r) => (
                            <li key={r.rule}>
                              <span className={r.passed ? 'text-[#B92C14]' : 'text-[#171A2E] underline underline-offset-2'}>
                                [{r.passed ? 'PASS' : 'FAIL'}]
                              </span>{' '}
                              {r.rule}: {plainCoherenceReason(r)}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#4E5570]">
                    This run was made before the coherence lint existed, so no lint result is stored.
                  </p>
                )}
              </section>
              </CollapsiblePanel>
            )}

            {/* Measurable Technical Checks + Screen-vs-Voice Moments (Section 10) */}
            {selectedRun.technicalChecks && (
              <CollapsiblePanel
                title="Measured checks (picture vs sound)"
                summary={
                  selectedRun.technicalChecks.overallPassed
                    ? 'All measured checks passed.'
                    : 'A measured check needs attention — open for details before approving.'
                }
              >
              <section className="space-y-3">
                <div className="flex items-baseline justify-between border-b border-[#C6CCE4] pb-2">
                  <h3 className="text-sm font-semibold text-[#171A2E]">
                    Measured checks (picture vs sound)
                  </h3>
                  <span className={`text-xs font-mono ${selectedRun.technicalChecks.overallPassed ? 'text-[#B92C14]' : 'text-[#454B66]'}`}>
                    [{selectedRun.technicalChecks.overallPassed ? 'MEASURED OK' : 'CHECK NEEDED'}]
                  </span>
                </div>

                <div className="divide-y divide-[#C6CCE4] text-xs">
                  {selectedRun.technicalChecks.checks.map((c) => (
                    <div key={c.id} className="py-2 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <span className={`font-mono font-semibold mr-2 ${c.status === 'pass' ? 'text-[#B92C14]' : 'text-[#454B66]'}`}>
                          [{c.status.toUpperCase()}]
                        </span>
                        <strong className="text-[#171A2E]">{c.label}:</strong>{' '}
                        <span className="text-[#454B66]">{c.detail}</span>
                      </div>
                      <span className="font-mono text-[#20243A] sm:text-right sm:max-w-[42%] break-words">{c.measuredValue}</span>
                    </div>
                  ))}
                </div>

                <div className="pt-2">
                  <p className="text-xs font-semibold text-[#171A2E] mb-1.5">
                    Moment-by-Moment Check (What Is On Screen vs Heard{selectedRun.musicTrack?.beatSynced ? ` · Beat-Synced at ${selectedRun.musicTrack.bpm} BPM` : ''}):
                  </p>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse border border-[#C6CCE4]">
                      <thead>
                        <tr className="bg-[#DDE2F2] text-left font-mono text-[#454B66]">
                          <th className="border border-[#C6CCE4] px-2 py-1">Time</th>
                          <th className="border border-[#C6CCE4] px-2 py-1">On Screen</th>
                          <th className="border border-[#C6CCE4] px-2 py-1">Spoken / Heard</th>
                          <th className="border border-[#C6CCE4] px-2 py-1">Sync / Match</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedRun.technicalChecks.moments.map((m, idx) => (
                          <tr key={idx}>
                            <td className="border border-[#C6CCE4] px-2 py-1 font-mono whitespace-nowrap text-[#B92C14]">
                              {m.timestampSec}s
                            </td>
                            <td className="border border-[#C6CCE4] px-2 py-1 text-[#171A2E]">{m.onScreenText}</td>
                            <td className="border border-[#C6CCE4] px-2 py-1 text-[#454B66]">{m.spokenOrHeard}</td>
                            <td className="border border-[#C6CCE4] px-2 py-1 font-mono">
                              <div className={m.aligned ? 'text-[#B92C14]' : 'text-[#454B66]'}>{m.aligned ? 'OK' : 'CHECK'}</div>
                              <div className="text-[11px] text-[#4E5570]">{m.note}</div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </section>
              </CollapsiblePanel>
            )}

            {/* Eyes & Ears Real Seen/Heard Inspection (Item 5B) */}
            <CollapsiblePanel
              title="What was actually seen and heard"
              summary="Sampled frames, transcript, beat and loudness — only what was measured, nothing invented."
            >
            <section className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#C6CCE4] pb-2">
                <div>
                  <h3 className="text-sm font-semibold text-[#171A2E]">
                    What was actually seen and heard
                  </h3>
                  <p className="text-[11px] font-mono text-[#4E5570]">
                    Every score cites observed pixels, spoken lines, BPM, or loudness DSP — unavailable checks never invent numbers.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleRunEyesAndEars}
                  disabled={eyesBusy || workspace.systemPaused}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] hover:border-[#B92C14] hover:text-[#B92C14] disabled:opacity-40 shrink-0 cursor-pointer"
                >
                  {eyesBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                  {eyesBusy
                    ? 'Inspecting...'
                    : selectedRun.eyesAndEars
                    ? 'Re-run Eyes & Ears'
                    : 'Run Eyes & Ears'}
                </button>
              </div>

              {!selectedRun.eyesAndEars ? (
                <div className="border border-[#C6CCE4] bg-[#E7EAF6] p-3 text-xs font-mono text-[#454B66]">
                  [NOT INSPECTED YET] This run predates automatic Eyes & Ears inspection. Click{' '}
                  <strong className="text-[#B92C14]">Run Eyes & Ears</strong> to inspect its frames and audio waveform.
                </div>
              ) : (() => {
                const ee = selectedRun.eyesAndEars;
                const hasReal = hasRealEyesAndEarsEvidence(ee);
                const statusTag = !hasReal
                  ? 'UNAVAILABLE'
                  : ee.analysisStatus === 'partial'
                  ? 'PARTIAL'
                  : 'VERIFIED';

                return (
                  <div className="space-y-3 text-xs">
                    <div className="border border-[#C6CCE4] bg-[#E7EAF6] p-2.5 flex flex-wrap items-center justify-between gap-2 font-mono">
                      <span className="font-semibold text-[#171A2E]">
                        <span className={hasReal ? 'text-[#B92C14]' : 'text-[#454B66]'}>[{statusTag}]</span>{' '}
                        {hasReal
                          ? ee.scoredDimensionCount
                            ? `Vision Score: ${ee.traceableOverallScore}/10 (${ee.scoredDimensionCount} scored dimension(s); other dimensions observed, quality unknown)`
                            : 'Eyes & Ears evidence observed — no dimension scored (presence is not quality)'
                          : 'Real Eyes & Ears analysis unavailable (no numbers invented)'}
                      </span>
                      <span className="text-[11px] text-[#4E5570]">
                        {visionStatusLabel(ee)} · STT: {ee.sttEngineUsed}
                      </span>
                    </div>

                    {ee.unavailableReason && (
                      <div className="border border-[#8B93B8] bg-[#DDE2F2] p-2.5 font-mono text-[11px] text-[#20243A]">
                        <strong className="text-[#B92C14]">Unavailable Reason:</strong> {ee.unavailableReason}
                      </div>
                    )}

                    <p className="text-[11px] font-mono text-[#454B66]">
                      Engine stack: {ee.desktopEngineStatus}
                    </p>

                    {ee.scoreCitations.length > 0 && (
                      <div className="divide-y divide-[#C6CCE4] border border-[#C6CCE4] bg-[#E7EAF6]">
                        {ee.scoreCitations.map((cit, idx) => (
                          <div key={idx} className="p-2.5 space-y-1">
                            <div className="flex flex-wrap items-baseline justify-between gap-2 font-mono">
                              <strong className="text-[#171A2E]">{cit.dimension}</strong>
                              <span className={`font-semibold ${cit.status === 'unavailable' ? 'text-[#4E5570]' : 'text-[#B92C14]'}`}>
                                {cit.status === 'unavailable'
                                  ? '[UNAVAILABLE]'
                                  : cit.score === null || cit.status === 'unknown'
                                    ? '[OBSERVED — QUALITY UNKNOWN]'
                                    : `${cit.score}/10`}
                              </span>
                            </div>
                            <p className="font-mono text-[11px] text-[#4E5570]">
                              Source: {cit.evidenceSource}
                            </p>
                            <p className="text-[#454B66]">{cit.observedFact}</p>
                          </div>
                        ))}
                      </div>
                    )}

                    {ee.frames.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="font-semibold text-[#171A2E]">
                          Sampled Visual Frames ({ee.frames.length}):
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {ee.frames.map((fr) => (
                            <div key={fr.frameIndex} className="border border-[#C6CCE4] bg-[#E7EAF6] p-2 space-y-1.5">
                              {fr.thumbnailDataUrl && (
                                <img
                                  src={fr.thumbnailDataUrl}
                                  alt={`Frame at ${fr.timestampSec}s`}
                                  className="w-full h-28 object-cover border border-[#C6CCE4] bg-[#E7EAF6]"
                                />
                              )}
                              <div className="flex justify-between font-mono text-[11px] font-semibold text-[#171A2E]">
                                <span>
                                  Frame {fr.frameIndex + 1} @ {fr.timestampSec}s
                                  {fr.frameIndex === ee.recommendedThumbnailFrameIndex &&
                                  fr.visionModel !== 'unavailable'
                                    ? ' [COVER PICK]'
                                    : ''}
                                </span>
                                <span className={fr.visionModel === 'unavailable' ? 'text-[#4E5570]' : 'text-[#B92C14]'}>
                                  {fr.visionModel === 'unavailable'
                                    ? '[UNAVAILABLE]'
                                    : `${fr.thumbnailScore}/10`}
                                </span>
                              </div>
                              <p className="text-[11px] text-[#20243A]">{fr.action}</p>
                              <p className="text-[11px] font-mono text-[#4E5570]">
                                Faces: {fr.facesAndEmotion} · Text: {fr.onScreenText}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-[11px] font-mono">
                      <div className="border border-[#C6CCE4] bg-[#E7EAF6] p-2.5 space-y-1">
                        <p className="font-semibold text-[#171A2E]">Ears: Transcript & Speech</p>
                        {ee.transcriptLines.length > 0 ? (
                          ee.transcriptLines.map((ln, i) => (
                            <p key={i} className="text-[#454B66]">
                              [{ln.startSec}s–{ln.endSec}s] {ln.text}
                            </p>
                          ))
                        ) : (
                          <p className="text-[#4E5570]">No spoken transcript lines ({ee.sttEngineUsed}).</p>
                        )}
                      </div>
                      <div className="border border-[#C6CCE4] bg-[#E7EAF6] p-2.5 space-y-1">
                        <p className="font-semibold text-[#171A2E]">Ears: Audio DSP & Beat Grid</p>
                        <p className="text-[#454B66]">{ee.beatGridNote}</p>
                        <p className="text-[#454B66]">{ee.nonSpeechSummary}</p>
                        {ee.loudness && (
                          <p className="text-[#20243A]">
                            RMS {ee.loudness.rmsDb} dBFS (~{ee.loudness.estimatedLufs} LUFS) · Peak{' '}
                            {ee.loudness.peakDb} dBFS · {ee.loudness.clippedSamples} clipped
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()}
            </section>
            </CollapsiblePanel>

            {/* 3-Viewpoint Council & Provenance */}
            <CollapsiblePanel
              title="Second opinions, trends & where assets came from"
              summary="Extra viewpoints and source/licence details — open when you want the reasoning."
            >
            <section className="space-y-3">
              <h3 className="text-sm font-semibold text-[#171A2E] border-b border-[#C6CCE4] pb-2">
                Second opinions, trends & where assets came from
              </h3>

              <p className="text-xs font-mono text-[#454B66]">{selectedRun.trendFreshnessNote}</p>

              {selectedRun.trendsChecked.length > 0 && (
                <div className="space-y-1.5 text-xs">
                  {selectedRun.trendsChecked.map((t) => (
                    <div key={t.id} className="border border-[#C6CCE4] bg-[#E7EAF6] p-2 text-[#20243A]">
                      <strong className="text-[#171A2E]">{t.topic}</strong> ({t.region} · {t.platform} · Observed {t.observedDate}{' '}
                      {t.isStale ? '[OLD DATA]' : ''}) — Fit: <span className="text-[#B92C14] font-mono">[{t.fitVerdict.toUpperCase()}]</span>. {t.fitForAudience}{' '}
                      {t.sourceUrl && (
                        <a href={t.sourceUrl} target="_blank" rel="noreferrer" className="underline text-[#B92C14]">
                          Source
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
                {selectedRun.council.map((c, idx) => (
                  <div key={idx} className="border border-[#C6CCE4] bg-[#E7EAF6] p-2.5 space-y-1">
                    <div className="flex justify-between font-mono font-semibold text-[#171A2E]">
                      <span>{c.role}</span>
                      <span className="text-[#B92C14]">[{c.stance.toUpperCase()}]</span>
                    </div>
                    <p className="text-[#20243A] leading-relaxed">{c.argument}</p>
                    <p className="text-[#4E5570]">Risk: {c.keyRisk}</p>
                  </div>
                ))}
              </div>

              {(() => {
                const provenAssetIds = Array.from(
                  new Set(
                    [
                      ...selectedRun.usedCreatorMaterialIds,
                      ...selectedRun.scenes
                        .map((sc) => sc.visualAssetId)
                        .filter((id): id is string => Boolean(id)),
                      selectedRun.licensedMusicAssetId,
                    ].filter((id): id is string => Boolean(id))
                  )
                );
                return (
                  <div className="text-xs border-t border-[#C6CCE4] pt-2 space-y-1.5">
                    <p className="font-semibold text-[#171A2E]">
                      Provenance Record ({provenAssetIds.length} asset(s) — Source &amp; Licence):
                    </p>
                    {provenAssetIds.map((id) => {
                      const asset = workspace.materials.find((m) => m.id === id);
                      if (!asset) return null;
                      const licenceText =
                        asset.licence && asset.licence.trim() ? asset.licence : 'licence unknown';
                      return (
                        <div key={id} className="font-mono text-[#454B66] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span>
                            • [{asset.origin}] <strong className="text-[#20243A]">{asset.title}</strong> — Source:{' '}
                            <span className="text-[#20243A]">{asset.source || 'Unknown source'}</span> · Credit:{' '}
                            {asset.creatorCredit || 'Unknown'} · Licence:{' '}
                            <span className="text-[#B92C14]">{licenceText}</span>
                          </span>
                          {asset.sourcePageUrl && (
                            <a
                              href={asset.sourcePageUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="underline text-[#B92C14] hover:text-[#8F210E]"
                            >
                              Open Source
                            </a>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </section>
            </CollapsiblePanel>
          </div>
        </div>
      )}

      {/* Full-Width Measured Per-Stage Cost & Token Accounting */}
      {selectedRun && (
        <CollapsiblePanel
          title="Cost by step (estimate)"
          summary="What each step cost and which model ran — open for the breakdown."
        >
        <section className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#C6CCE4] pb-2">
            <h3 className="text-sm font-semibold text-[#171A2E]">
              Cost by step (estimate)
            </h3>
            <span className="text-xs font-mono font-semibold text-[#B92C14] tabular-nums">
              Total: {formatUsd(selectedRun.totalCostUsd)} ({formatInr(selectedRun.totalCostInr)})
            </span>
          </div>
          <p className="text-[11px] font-mono text-[#454B66]">
            Key Source: {selectedRun.keySourceLabel ?? getKeySourceDisplayLabel(selectedRun.keySource)} · Models:{' '}
            {summarizeRunModels(selectedRun.costBreakdown)} · Calculated from Gemini usageMetadata token counts (estimate, not a billing charge).
          </p>
          {selectedRun.costBreakdown.length === 0 ? (
            <p className="text-xs font-mono text-[#4E5570]">
              No billable Gemini API stages recorded on this run.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-[11px] font-mono border-collapse border border-[#C6CCE4]">
                <thead>
                  <tr className="bg-[#DDE2F2] text-left text-[#454B66]">
                    <th className="border border-[#C6CCE4] px-2 py-1">Stage</th>
                    <th className="border border-[#C6CCE4] px-2 py-1">Model</th>
                    <th className="border border-[#C6CCE4] px-2 py-1">Tokens (In/Out/Th)</th>
                    <th className="border border-[#C6CCE4] px-2 py-1">Time</th>
                    <th className="border border-[#C6CCE4] px-2 py-1">Cost ($ / ₹)</th>
                    <th className="border border-[#C6CCE4] px-2 py-1">Status / Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedRun.costBreakdown.map((st, idx) => (
                    <tr key={idx} className="text-[#20243A]">
                      <td className="border border-[#C6CCE4] px-2 py-1 align-top">{st.stage}</td>
                      <td className="border border-[#C6CCE4] px-2 py-1 align-top whitespace-nowrap">{st.model}</td>
                      <td className="border border-[#C6CCE4] px-2 py-1 align-top tabular-nums whitespace-nowrap">
                        {st.inputTokens}/{st.outputTokens}/{st.thoughtTokens}
                      </td>
                      <td className="border border-[#C6CCE4] px-2 py-1 align-top tabular-nums whitespace-nowrap">
                        {st.durationMs ? `${(st.durationMs / 1000).toFixed(1)}s` : '—'}
                      </td>
                      <td className="border border-[#C6CCE4] px-2 py-1 align-top tabular-nums whitespace-nowrap">
                        {formatUsd(st.costUsd)} ({formatInr(st.costInr)})
                      </td>
                      <td className="border border-[#C6CCE4] px-2 py-1 align-top break-words">
                        <span className={(st.status ?? 'ok') === 'ok' ? 'text-[#B92C14]' : 'text-[#454B66]'}>
                          [{(st.status ?? 'ok').toUpperCase()}]
                        </span>{' '}
                        {st.errorMessage ?? ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        </CollapsiblePanel>
      )}
    </div>
  );
}
