import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Download, Eye, FileJson, Film, Image as ImageIcon, Loader2, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import type {
  AssetProvenance,
  BrandKit,
  CaptionAnimationStyleId,
  KaraokeCaptionStyleId,
  ReelRun,
  SceneTransitionType,
  ThumbnailOption,
  ThumbnailOptionKind,
} from '../types/studio';
import { buildReelDisclosureManifest } from '../lib/briefCrossCheck';
import { buildThumbnailOptionsBlueprint, truncateHookCaptionOverlay } from '../lib/hookScore';
import {
  KARAOKE_STYLES,
  KARAOKE_STYLE_LIST,
  createDefaultBrandKit,
} from '../lib/desktopFeatures';
import {
  VOICE_VOLUME_RATIO,
  computeMusicDuckingGain,
  isVideoMediaUrl,
} from '../lib/mediaSourcing';
import {
  CAPTION_ANIMATION_SPECS,
  SCENE_TRANSITIONS,
  computeKenBurnsTransform,
  computeTransitionState,
  getDefaultCaptionAnimationForTheme,
  getTransitionDurationSec,
} from '../lib/editingEffects';
import {
  CANVAS_H,
  CANVAS_W,
  alignedCaptionTimingsForScene,
  canvasCaptionColumn,
  drawAnimatedCaption,
  drawCoverMediaWithTransform,
  fitCanvasCaptionLines,
  wrapCanvasText,
} from '../lib/canvasEffectsRenderer';
import { type HumanVoiceTake, isValidHumanVoiceTake } from '../lib/humanVoice';
import { captionBandWindows, captionLayoutForFrame, planRapidCardScenes } from '../lib/assBuilder';
import { rapidListPreviewLayers, wrapRapidListText } from '../lib/rapidListFormat';
import {
  TEXT_CARD_HAIRLINE_HEX,
  TEXT_CARD_MATTE_HEX,
  TEXT_CARD_PANEL_HEX,
  TEXT_CARD_RULE_HEX,
  TEXT_CARD_RULE_SEGMENTS,
  textCardTreatmentState,
} from '../lib/textCardTreatment';
import {
  PROOF_BAR_HEX,
  PROOF_HAIRLINE_HEX,
  PROOF_INK_HEX,
  PROOF_PAPER_HEX,
  PROOF_RULE_HEX,
  proofCardLayout,
  proofRowRevealSec,
} from '../lib/proofCard';
import {
  HOOK_CARD_HAIRLINE_HEX,
  HOOK_CARD_INK_HEX,
  HOOK_CARD_PAPER_HEX,
  HOOK_CARD_RULE_HEX,
} from '../lib/hookVisualMatch';
import { SUBTITLE_CENTER_Y_FRAC, coverSafeTextBox, requireLayoutBox, layoutRectsOverlap } from '../lib/layoutSafeZones';
import {
  FORMAT_OPTIONS, autoFormatForText,
  type FormatCaptionBandMode, type FormatPlacementMode,
  type FormatSeamId,
} from '../lib/formatPlacement';
import {
  creatorPlaceholderPreviewState,
  hookCardPreviewState,
  resolveSceneCardPreview,
} from '../lib/sceneCardPreview';

interface ReelCanvasPlayerProps {
  run: ReelRun;
  materials: AssetProvenance[];
  creatorHandle: string;
  brandKit?: BrandKit;
  karaokeStyle?: KaraokeCaptionStyleId;
  captionAnimationOverride?: CaptionAnimationStyleId | 'auto';
  transitionOverride?: SceneTransitionType | 'auto';
  selectedThumbnailId?: ThumbnailOptionKind;
  humanVoiceTake?: HumanVoiceTake | null;
  onKaraokeStyleChange?: (style: KaraokeCaptionStyleId) => void;
  onCaptionAnimationChange?: (anim: CaptionAnimationStyleId | 'auto') => void;
  onTransitionOverrideChange?: (tr: SceneTransitionType | 'auto') => void;
  onCoverReady?: (coverDataUrl: string | null) => void;
  onSelectThumbnail?: (id: ThumbnailOptionKind) => void;
  onThumbnailsCaptured?: (options: ThumbnailOption[]) => void;
}

export function ReelCanvasPlayer({
  run,
  materials,
  creatorHandle,
  brandKit,
  karaokeStyle,
  captionAnimationOverride,
  transitionOverride,
  selectedThumbnailId,
  humanVoiceTake,
  onKaraokeStyleChange,
  onCaptionAnimationChange,
  onTransitionOverrideChange,
  onCoverReady,
  onSelectThumbnail,
  onThumbnailsCaptured,
}: ReelCanvasPlayerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const musicAudioRef = useRef<HTMLAudioElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const loadedImagesRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const loadedVideosRef = useRef<Map<string, HTMLVideoElement>>(new Map());
  const brokenUrlsRef = useRef<Set<string>>(new Set());
  const lastCapturedSigRef = useRef<string>('');
  const [mediaLoadStats, setMediaLoadStats] = useState<{ loaded: number; failedUrls: string[] }>({
    loaded: 0,
    failedUrls: [],
  });
  // Server-side visual verification (the SAME disk check the writer used). A
  // browser preload failure is a playback problem, never a disk failure — the
  // two are shown separately and worded as what they are.
  const [visualVerification, setVisualVerification] = useState<{
    checkedAt: string;
    allOk: boolean;
    scenes: Array<{ sceneNumber: number; isTextCard: boolean; ok: boolean; reason: string; line: string }>;
  } | null>(null);
  const [preloadNonce, setPreloadNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setVisualVerification(null);
    fetch(
      `/api/creators/${encodeURIComponent(run.creatorId)}/runs/${encodeURIComponent(run.id)}/verify-visuals`
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && data) setVisualVerification(data);
      })
      .catch(() => {
        // Verification unavailable — the player still plays; no false warning.
      });
    return () => {
      cancelled = true;
    };
  }, [run.id, run.creatorId]);

  function retryFailedPlayback() {
    for (const url of mediaLoadStats.failedUrls) {
      brokenUrlsRef.current.delete(url);
      loadedImagesRef.current.delete(url);
      loadedVideosRef.current.delete(url);
    }
    setMediaLoadStats({ loaded: 0, failedUrls: [] });
    setPreloadNonce((n) => n + 1);
  }

  const activeBrandKit = useMemo(
    () => brandKit ?? run.brandKitSnapshot ?? createDefaultBrandKit(),
    [brandKit, run.brandKitSnapshot]
  );
  const activeStyleId: KaraokeCaptionStyleId =
    karaokeStyle ?? run.karaokeStyle ?? activeBrandKit.defaultCaptionStyle;
  const activeStyleSpec = KARAOKE_STYLES[activeStyleId] ?? KARAOKE_STYLES.quiet_11pm;

  const [localCaptionAnim, setLocalCaptionAnim] = useState<CaptionAnimationStyleId | 'auto'>(
    captionAnimationOverride ?? run.captionAnimationDefault ?? 'auto'
  );
  const [localTransition, setLocalTransition] = useState<SceneTransitionType | 'auto'>(
    transitionOverride ?? 'auto'
  );
  // Format treatment (15 Dec 2026): auto-selected from the reel's
  // own title/hook/caption keywords, shown before render; user
  // override preserved; approval checkbox required before the
  // server render carries it. Nothing auto-publishes.
  const autoFormat = autoFormatForText(
    run.title ?? '', `${run.hook ?? ''} ${run.caption ?? ''}`);
  const [formatChoice, setFormatChoice] =
    useState<'auto' | 'none' | FormatSeamId>('auto');
  const [formatPlacementMode, setFormatPlacementMode] =
    useState<FormatPlacementMode>('opening');
  const [formatSceneIndex, setFormatSceneIndex] = useState(0);
  const [formatRangeStart, setFormatRangeStart] = useState(0);
  const [formatRangeEnd, setFormatRangeEnd] = useState(0);
  const [formatApproved, setFormatApproved] = useState(false);
  // Manga/depth caption band: full-frame disclosed is the default;
  // split_reserve keeps original footage in the caption band.
  // Changing it resets approval (server validation retained).
  const [formatCaptionBandMode, setFormatCaptionBandMode] =
    useState<FormatCaptionBandMode>('full_frame_disclosed');
  // Per-asset picker (pip/manga): ordered selection + per-asset
  // buyer-owned declaration; licence shown verbatim, never cleared.
  const [formatAssetIds, setFormatAssetIds] = useState<string[]>([]);
  const [formatAssetDeclared, setFormatAssetDeclared] =
    useState<Record<string, boolean>>({});
  const [formatTitleText, setFormatTitleText] = useState(run.title ?? '');
  const [formatRowsText, setFormatRowsText] = useState('');
  const [formatSourceLabel, setFormatSourceLabel] = useState('');
  const [formatSourceDate, setFormatSourceDate] = useState('');
  const [formatRelightStyle, setFormatRelightStyle] = useState('window_soft');
  const effectiveFormat: FormatSeamId | null =
    formatChoice === 'none' ? null
      : formatChoice === 'auto' ? autoFormat : formatChoice;
  const effectiveCaptionAnimOverride = captionAnimationOverride ?? localCaptionAnim;
  const effectiveTransitionOverride = transitionOverride ?? localTransition;

  const isHumanVoiceActive = Boolean(humanVoiceTake && isValidHumanVoiceTake(humanVoiceTake));
  const hasVoiceoverAudio = isHumanVoiceActive || Boolean(run.audioWavBase64);

  const [isPlaying, setIsPlaying] = useState(false);
  const [soundOn, setSoundOn] = useState(Boolean(hasVoiceoverAudio || run.licensedMusicAssetId));
  const [showSafeZone, setShowSafeZone] = useState(true);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [serverRendering, setServerRendering] = useState(false);
  const [exportMessage, setExportMessage] = useState<string | null>(null);
  const [includeHookOverlay, setIncludeHookOverlay] = useState(true);
  const [capturedThumbnails, setCapturedThumbnails] = useState<ThumbnailOption[]>(
    () => run.thumbnailOptions ?? []
  );

  const assetMap = useMemo(() => {
    const map = new Map<string, AssetProvenance>();
    for (const m of materials) map.set(m.id, m);
    return map;
  }, [materials]);

  const licensedMusicAsset = useMemo(
    () => (run.licensedMusicAssetId ? assetMap.get(run.licensedMusicAssetId) : undefined),
    [assetMap, run.licensedMusicAssetId]
  );

  const sceneTimeline = useMemo(() => {
    let cursor = 0;
    return run.scenes.map((scene) => {
      const start = cursor;
      const end = cursor + scene.durationSec;
      cursor = end;
      const asset = scene.visualAssetId ? assetMap.get(scene.visualAssetId) : undefined;
      return {
        scene,
        start,
        end,
        asset,
        mediaUrl: asset?.mediaUrl,
        mimeType: asset?.mimeType,
      };
    });
  }, [run.scenes, assetMap]);

  const totalDuration = useMemo(
    () => sceneTimeline.reduce((sum, item) => sum + item.scene.durationSec, 0) || 1,
    [sceneTimeline]
  );

  // Batch 18A disclosed karaoke provenance (plain wording): the
  // highlight follows measured speech marks where they align; where
  // they do not, timing is an estimate and says so.
  const karaokeDisclosure = useMemo(() => {
    if (run.rapidList) return null;
    let alignedScenes = 0;
    for (const item of sceneTimeline) {
      const aligned = alignedCaptionTimingsForScene({
        captionText: item.scene.onScreenCaption,
        sceneStartSec: item.start,
        sceneDurationSec: item.scene.durationSec,
        transcriptLines: run.eyesAndEars?.transcriptLines,
        wordMarks: run.eyesAndEars?.wordMarks,
        sttEngine: run.eyesAndEars?.sttEngineUsed,
      });
      if (aligned.timings) alignedScenes += 1;
    }
    if (sceneTimeline.length > 0 && alignedScenes === sceneTimeline.length) {
      return 'Caption highlight follows the measured speech timing.';
    }
    if (alignedScenes > 0) {
      return `Caption highlight follows measured speech timing in ${alignedScenes} of ${sceneTimeline.length} scenes; in the rest the timing is estimated.`;
    }
    return 'Caption highlight timing is estimated — no measured speech timing aligns with these captions yet.';
  }, [run.rapidList, run.eyesAndEars, sceneTimeline]);

  // Text alternative for the canvas: which scene is showing, its on-screen
  // caption and its (separate) voiceover line, for screen readers.
  const currentSceneItem =
    sceneTimeline.find((item) => currentTimeSec >= item.start && currentTimeSec < item.end) ??
    sceneTimeline[sceneTimeline.length - 1];
  const currentSceneAnnouncement = currentSceneItem
    ? `Scene ${currentSceneItem.scene.sceneNumber} of ${sceneTimeline.length}. ` +
      `On-screen caption: ${currentSceneItem.scene.onScreenCaption || '(none)'}. ` +
      `Voiceover: ${currentSceneItem.scene.voiceoverLine || '(none)'}`
    : 'No scenes in this reel.';

  const audioUrl = useMemo(() => {
    if (humanVoiceTake && isValidHumanVoiceTake(humanVoiceTake)) {
      return humanVoiceTake.audioDataUrl;
    }
    if (!run.audioWavBase64) return null;
    return `data:${run.audioMimeType || 'audio/wav'};base64,${run.audioWavBase64}`;
  }, [humanVoiceTake, run.audioWavBase64, run.audioMimeType]);

  // Preload both image and video visual assets. A preload failure here is a
  // BROWSER playback problem only — it never means the file is missing on disk
  // (that is what the server verify-visuals check above answers).
  useEffect(() => {
    let active = true;
    const seen = new Set<string>();
    const targets: Array<{ url: string; mimeType?: string }> = [];
    for (const item of sceneTimeline) {
      // Batch 10/12B: a card scene (proof > hook > text, server
      // precedence) never draws media, even if a stale
      // visualAssetId/mediaUrl survived demotion — do not preload it.
      if (resolveSceneCardPreview(item.scene).kind !== 'media') continue;
      if (item.mediaUrl && !seen.has(item.mediaUrl)) {
        seen.add(item.mediaUrl);
        targets.push({ url: item.mediaUrl, mimeType: item.mimeType });
      }
    }
    // Rapid-list meme cards overlay per point (server parity): preload
    // them like scene visuals so the preview shows the actual card.
    for (const point of run.rapidList?.points ?? []) {
      const asset = point.cardAssetId ? assetMap.get(point.cardAssetId) : undefined;
      if (asset?.mediaUrl && !seen.has(asset.mediaUrl)) {
        seen.add(asset.mediaUrl);
        targets.push({ url: asset.mediaUrl, mimeType: asset.mimeType });
      }
    }

    for (const { url, mimeType } of targets) {
      if (loadedImagesRef.current.has(url) || loadedVideosRef.current.has(url) || brokenUrlsRef.current.has(url)) {
        continue;
      }

      if (isVideoMediaUrl(url, mimeType)) {
        const vid = document.createElement('video');
        vid.crossOrigin = 'anonymous';
        vid.muted = true;
        vid.playsInline = true;
        vid.loop = true;
        vid.preload = 'auto';
        vid.onloadeddata = () => {
          if (!active) return;
          loadedVideosRef.current.set(url, vid);
          setMediaLoadStats((prev) => ({ ...prev, loaded: prev.loaded + 1 }));
          drawFrame(currentTimeSec, undefined, showSafeZone);
          captureThreeThumbnails(true);
        };
        vid.onerror = () => {
          if (!active) return;
          brokenUrlsRef.current.add(url);
          setMediaLoadStats((prev) => ({
            loaded: prev.loaded,
            failedUrls: prev.failedUrls.includes(url) ? prev.failedUrls : [...prev.failedUrls, url],
          }));
          drawFrame(currentTimeSec, undefined, showSafeZone);
        };
        vid.src = url;
        vid.load();
      } else {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          if (!active) return;
          loadedImagesRef.current.set(url, img);
          setMediaLoadStats((prev) => ({ ...prev, loaded: prev.loaded + 1 }));
          drawFrame(currentTimeSec, undefined, showSafeZone);
          captureThreeThumbnails(true);
        };
        img.onerror = () => {
          if (!active) return;
          brokenUrlsRef.current.add(url);
          setMediaLoadStats((prev) => ({
            loaded: prev.loaded,
            failedUrls: prev.failedUrls.includes(url) ? prev.failedUrls : [...prev.failedUrls, url],
          }));
          drawFrame(currentTimeSec, undefined, showSafeZone);
        };
        img.src = url;
      }
    }
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sceneTimeline, preloadNonce]);

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTimeSec(0);
    setExportMessage(null);
    setCapturedThumbnails(run.thumbnailOptions ?? []);
    lastCapturedSigRef.current = '';
    setSoundOn(Boolean(hasVoiceoverAudio || run.licensedMusicAssetId));
    stopAudio();
    for (const vid of loadedVideosRef.current.values()) {
      try {
        vid.pause();
      } catch {
        // ignore
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run.id, hasVoiceoverAudio]);

  function stopAudio() {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    if (musicAudioRef.current) {
      musicAudioRef.current.pause();
      musicAudioRef.current.currentTime = 0;
    }
  }

  function drawFrame(
    timeSec: number,
    displayClock?: { elapsedSec: number; totalSec: number },
    overlaySafeZone = showSafeZone,
    thumbnailCaptionOverlay?: string
  ) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const clamped = Math.max(0, Math.min(totalDuration - 0.01, timeSec));
    let currentIdx = sceneTimeline.findIndex((item) => clamped >= item.start && clamped < item.end);
    if (currentIdx < 0) currentIdx = sceneTimeline.length - 1;
    const currentItem = sceneTimeline[currentIdx];
    const prevItem = currentIdx > 0 ? sceneTimeline[currentIdx - 1] : null;

    // Brand Kit night-phone matte base (never harsh white flash)
    ctx.fillStyle = activeBrandKit.backgroundHex || '#0D0D0D';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    if (!currentItem) {
      ctx.fillStyle = '#A3A3A3';
      ctx.font = `500 18px "${activeBrandKit.fontFamily}", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('No scenes in this run', CANVAS_W / 2, CANVAS_H / 2);
      return;
    }

    const sceneElapsed = Math.max(0, clamped - currentItem.start);
    const sceneProgress = sceneElapsed / Math.max(0.5, currentItem.scene.durationSec);

    const drawSceneVisual = (
      item: (typeof sceneTimeline)[number],
      kb: { scale: number; offsetXFrac: number; offsetYFrac: number },
      extra: { alpha: number; offsetXFrac: number; scaleBoost: number; vidTimeSec: number }
    ): boolean => {
      const vid =
        item.mediaUrl && isVideoMediaUrl(item.mediaUrl, item.mimeType)
          ? loadedVideosRef.current.get(item.mediaUrl)
          : undefined;
      const img = item.mediaUrl ? loadedImagesRef.current.get(item.mediaUrl) : undefined;

      if (vid && vid.readyState >= 2 && vid.videoWidth > 0 && vid.videoHeight > 0) {
        const dur = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : 8;
        const desiredVidTime = extra.vidTimeSec % dur;
        if (isPlaying || exporting) {
          if (vid.paused) vid.play().catch(() => {});
          if (Math.abs(vid.currentTime - desiredVidTime) > 0.45) {
            try {
              vid.currentTime = desiredVidTime;
            } catch {
              // ignore seek lock
            }
          }
        } else if (Math.abs(vid.currentTime - desiredVidTime) > 0.12) {
          try {
            vid.currentTime = desiredVidTime;
          } catch {
            // ignore
          }
        }
        drawCoverMediaWithTransform(ctx, vid, vid.videoWidth, vid.videoHeight, {
          scale: kb.scale * extra.scaleBoost,
          offsetXFrac: kb.offsetXFrac + extra.offsetXFrac,
          offsetYFrac: kb.offsetYFrac,
          alpha: extra.alpha,
        });
        return true;
      }

      if (img && img.complete && img.naturalWidth > 0) {
        drawCoverMediaWithTransform(ctx, img, img.naturalWidth, img.naturalHeight, {
          scale: kb.scale * extra.scaleBoost,
          offsetXFrac: kb.offsetXFrac + extra.offsetXFrac,
          offsetYFrac: kb.offsetYFrac,
          alpha: extra.alpha,
        });
        return true;
      }
      return false;
    };

    const resolvedTransition: SceneTransitionType =
      effectiveTransitionOverride !== 'auto'
        ? effectiveTransitionOverride
        : currentItem.scene.transitionIn ?? run.recipe?.edit.transitionSet[0] ?? 'crossfade';

    const transState =
      prevItem && sceneElapsed < getTransitionDurationSec(resolvedTransition)
        ? computeTransitionState(resolvedTransition, sceneElapsed)
        : null;

    // Batch 10: designed text-card treatment, drawn from the shared
    // pure state (textCardTreatmentState) so preview matches
    // serverRender.buildTextCardFilter: warm charcoal matte, inset
    // panel with settle-in, brass rule in the server's exact 12
    // timeline steps, beat hairlines, centre-anchored slow scale of
    // the matte/panel layer under the static type. Used for the
    // current scene AND the outgoing scene during a transition (a
    // text card previously vanished at the seam, flashing the matte).
    const drawTextCard = (
      item: (typeof sceneTimeline)[number],
      elapsedInSceneSec: number,
      alpha: number
    ) => {
      const tcState = textCardTreatmentState({
        durationSec: item.scene.durationSec,
        elapsedSec: elapsedInSceneSec,
        width: CANVAS_W,
        height: CANVAS_H,
      });
      const tc = tcState.layout;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.fillStyle = TEXT_CARD_MATTE_HEX;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      const settleY = Math.round(CANVAS_H * tcState.settleOffsetFrac);
      ctx.fillStyle = TEXT_CARD_PANEL_HEX;
      ctx.fillRect(tc.panel.x, tc.panel.y + settleY, tc.panel.w, tc.panel.h);
      ctx.fillStyle = TEXT_CARD_HAIRLINE_HEX;
      tc.hairline.ys.slice(0, tcState.hairlinesVisible).forEach((y) => {
        ctx.fillRect(tc.hairline.x, y, tc.hairline.w, tc.hairline.thicknessPx);
      });
      ctx.fillRect(tc.panel.x, tc.panel.y + tc.panel.h - tc.hairline.thicknessPx, tc.panel.w, tc.hairline.thicknessPx);
      ctx.fillStyle = TEXT_CARD_RULE_HEX;
      const segW = tc.panel.w / TEXT_CARD_RULE_SEGMENTS;
      const segH = tc.panel.h / TEXT_CARD_RULE_SEGMENTS;
      for (let i = 0; i < tcState.filledSegments; i++) {
        ctx.fillRect(Math.round(tc.panel.x + i * segW), tc.panel.y, Math.ceil(segW) + 1, tc.rulePx);
        ctx.fillRect(tc.panel.x, Math.round(tc.panel.y + i * segH), tc.rulePx, Math.ceil(segH) + 1);
      }
      // Batch 12B creator-placeholder parity: serverRender burns the
      // exact shot instruction (onFrameText) as a plain ASS event on
      // the text-card branch only — batch 19 bottom-anchored in the
      // card zone inside the cover∩safe box. Same wrap/position/size
      // here via creatorPlaceholderPreviewState; nothing invented.
      const placeholderText = resolveSceneCardPreview(item.scene).creatorPlaceholderText;
      if (placeholderText) {
        const ph = creatorPlaceholderPreviewState({
          text: placeholderText,
          width: CANVAS_W,
          height: CANVAS_H,
        });
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.font = `700 ${ph.fontPx}px "${activeBrandKit.fontFamily}", sans-serif`;
        ctx.lineWidth = Math.max(1, (2.2 * CANVAS_W) / 1080);
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
        ctx.fillStyle = activeBrandKit.textHex || '#FFFFFF';
        ph.lines.forEach((line, i) => {
          const y = ph.bottomY - (ph.lines.length - 1 - i) * ph.lineHeightPx;
          ctx.strokeText(line, ph.centreX, y);
          ctx.fillText(line, ph.centreX, y);
        });
      }
      ctx.restore();
    };

    // Batch 10 live-use guarantee: a text card (any marker — source
    // type, fallback rung, or script visualIntent) ALWAYS gets the
    // designed treatment and never draws media, even if a stale
    // visualAssetId/mediaUrl survived demotion. Previously media
    // took precedence and intent-only cards hit the red NO VISUAL box.

    // Batch 10B proof card preview parity: same shared geometry,
    // stagger and stepped bar growth as serverRender
    // .buildProofCardFilter + the ASS text layer. Plain paper
    // receipt; figures are the buyer's verbatim text.
    const drawProofCard = (
      item: (typeof sceneTimeline)[number],
      elapsedInSceneSec: number,
      alpha: number
    ) => {
      const plan = item.scene.proofCard!;
      const layout = proofCardLayout(CANVAS_W, CANVAS_H, plan.lines, run.rapidList ? 'lower' : 'upper');
      const { paper } = layout;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.fillStyle = TEXT_CARD_MATTE_HEX;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      ctx.fillStyle = PROOF_HAIRLINE_HEX;
      ctx.fillRect(paper.x + 3, paper.y + 4, paper.w, paper.h);
      ctx.fillStyle = PROOF_PAPER_HEX;
      ctx.fillRect(paper.x, paper.y, paper.w, paper.h);
      ctx.fillStyle = PROOF_INK_HEX;
      ctx.textAlign = 'left';
      ctx.font = `700 ${layout.headerFontPx}px "JetBrains Mono", monospace`;
      ctx.fillText(plan.header, layout.rows[0]?.labelX ?? paper.x, layout.headerY);
      ctx.fillStyle = PROOF_RULE_HEX;
      ctx.fillRect(paper.x, layout.ruleY, paper.w, Math.max(1, Math.round(CANVAS_H * 0.0016)));
      plan.lines.forEach((line, i) => {
        const row = layout.rows[i];
        if (elapsedInSceneSec < proofRowRevealSec(i)) return;
        ctx.fillStyle = PROOF_HAIRLINE_HEX;
        ctx.fillRect(row.labelX, row.hairlineY, paper.w - Math.round(CANVAS_W * 0.11), 1);
        ctx.fillStyle = PROOF_INK_HEX;
        if (line.label) {
          ctx.textAlign = 'left';
          ctx.font = `500 ${layout.labelFontPx}px "JetBrains Mono", monospace`;
          ctx.fillText(line.label, row.labelX, row.textY);
        }
        ctx.textAlign = 'right';
        ctx.font = `700 ${layout.figureFontPx}px "JetBrains Mono", monospace`;
        ctx.fillText(line.display, row.figureRightX, row.textY);
        if (row.bar) {
          const step = Math.min(4, 1 + Math.floor((elapsedInSceneSec - proofRowRevealSec(i)) / 0.09));
          ctx.fillStyle = PROOF_BAR_HEX;
          ctx.fillRect(row.bar.x, row.bar.y, Math.max(1, Math.round((row.bar.w * step) / 4)), row.bar.h);
        }
      });
      ctx.restore();
    };

    // Batch 12B hook-card preview parity: same shared geometry
    // (hookCardLayout via hookCardPreviewState), stake figure
    // verbatim, brass rule, per-line hairlines and staggered line
    // reveal with the ASS 100ms fade as serverRender
    // .buildHookCardFilter + buildHookCardAssEvents. Plain paper on
    // the warm charcoal matte, card zone inside the cover∩safe box.
    // Preview is time-aware (canvas rAF), so this is the timed
    // reveal, not a static final state.
    const drawHookCard = (
      item: (typeof sceneTimeline)[number],
      elapsedInSceneSec: number,
      alpha: number
    ) => {
      const plan = item.scene.hookCard!;
      const state = hookCardPreviewState({
        plan,
        width: CANVAS_W,
        height: CANVAS_H,
        elapsedSec: elapsedInSceneSec,
        durationSec: item.scene.durationSec,
      });
      const { paper } = state.layout;
      const baseAlpha = Math.max(0, Math.min(1, alpha));
      ctx.save();
      ctx.globalAlpha = baseAlpha;
      ctx.fillStyle = TEXT_CARD_MATTE_HEX;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      ctx.fillStyle = HOOK_CARD_HAIRLINE_HEX;
      ctx.fillRect(state.offsetSheet.x, state.offsetSheet.y, state.offsetSheet.w, state.offsetSheet.h);
      ctx.fillStyle = HOOK_CARD_PAPER_HEX;
      ctx.fillRect(paper.x, paper.y, paper.w, paper.h);
      ctx.fillStyle = HOOK_CARD_RULE_HEX;
      ctx.fillRect(state.rule.x, state.rule.y, state.rule.w, state.rule.h);
      ctx.fillStyle = HOOK_CARD_HAIRLINE_HEX;
      state.hairlines.forEach((hairline) => {
        if (hairline.visible) ctx.fillRect(hairline.x, hairline.y, hairline.w, hairline.h);
      });
      // ASS text layer: \an8 top-centre, bold, ink, no border/shadow.
      ctx.fillStyle = HOOK_CARD_INK_HEX;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      const textLines = state.figure ? [state.figure, ...state.lines] : state.lines;
      textLines.forEach((line) => {
        if (line.opacity <= 0) return;
        ctx.globalAlpha = baseAlpha * line.opacity;
        ctx.font = `700 ${line.fontPx}px "${activeBrandKit.fontFamily}", sans-serif`;
        ctx.fillText(line.text, line.x, line.y);
      });
      ctx.restore();
    };

    // Batch 12B: one precedence for current + outgoing scenes,
    // mirroring serverRender: proof card > hook card > text card >
    // media (resolveSceneCardPreview; see sceneCardPreview.ts for
    // the mirrored server quirks).
    const currentCardKind = resolveSceneCardPreview(currentItem.scene).kind;
    const currentIsProofCard = currentCardKind === 'proof_card';
    const currentIsHookCard = currentCardKind === 'hook_card';
    const currentIsTextCard = currentCardKind === 'text_card';
    let hasRenderedVisual = false;

    if (transState?.active && prevItem) {
      const prevCardKind = resolveSceneCardPreview(prevItem.scene).kind;
      if (prevCardKind === 'proof_card') {
        drawProofCard(prevItem, prevItem.scene.durationSec, transState.outgoingAlpha);
      } else if (prevCardKind === 'hook_card') {
        drawHookCard(prevItem, prevItem.scene.durationSec, transState.outgoingAlpha);
      } else if (prevCardKind === 'text_card') {
        drawTextCard(prevItem, prevItem.scene.durationSec, transState.outgoingAlpha);
      } else {
        const prevKb = computeKenBurnsTransform({
          preset: prevItem.scene.kenBurnsPreset ?? 'zoom_in_center',
          sceneProgress: 1,
          sceneElapsedSec: prevItem.scene.durationSec,
          punchInAtSec: null,
        });
        drawSceneVisual(prevItem, prevKb, {
          alpha: transState.outgoingAlpha,
          offsetXFrac: transState.outgoingOffsetXFrac,
          scaleBoost: transState.outgoingScaleBoost,
          vidTimeSec: prevItem.scene.durationSec,
        });
      }
    }

    if (currentIsProofCard) {
      drawProofCard(
        currentItem,
        sceneElapsed,
        transState?.active ? transState.incomingAlpha : 1
      );
      hasRenderedVisual = true;
    } else if (currentIsHookCard) {
      drawHookCard(
        currentItem,
        sceneElapsed,
        transState?.active ? transState.incomingAlpha : 1
      );
      hasRenderedVisual = true;
    } else if (currentIsTextCard) {
      drawTextCard(
        currentItem,
        sceneElapsed,
        transState?.active ? transState.incomingAlpha : 1
      );
      hasRenderedVisual = true;
    } else {
      const curKb = computeKenBurnsTransform({
        preset: currentItem.scene.kenBurnsPreset ?? 'zoom_in_center',
        sceneProgress,
        sceneElapsedSec: sceneElapsed,
        punchInAtSec:
          currentItem.scene.punchInAtSec !== undefined
            ? currentItem.scene.punchInAtSec
            : currentIdx === 0
            ? 0.65
            : null,
      });
      hasRenderedVisual = drawSceneVisual(currentItem, curKb, {
        alpha: transState?.active ? transState.incomingAlpha : 1,
        offsetXFrac: transState?.active ? transState.incomingOffsetXFrac : 0,
        scaleBoost: transState?.active ? transState.incomingScaleBoost : 1,
        vidTimeSec: sceneElapsed,
      });
    }

    // Batch 8 preview parity: rapid-list runs draw the server layers
    // (title / accumulating labels / meme card / end card / caption
    // band) from the pure layer state, using assBuilder's exact
    // captionBandWindows. Server render has NO full-frame scrim (band
    // backing only), so rapid preview skips the generic scrim too.
    const rapidLayersRaw = run.rapidList
      ? rapidListPreviewLayers({
          record: run.rapidList,
          sceneDurationsSec: run.scenes.map((sc) => sc.durationSec),
          timeSec: clamped,
          captionBandWindows: captionBandWindows({
            run,
            karaokeStyle: activeStyleId,
            brandKit: activeBrandKit,
          }),
        })
      : null;
    // Batch 20B preview parity with the ASS sequencing: on a
    // proof-lower / hook-card scene (or while one crossfades out),
    // rapid-stack elements whose rect overlaps the card paper are
    // hidden for that scene instead of drawing text over paper.
    const rapidLayers = (() => {
      if (!rapidLayersRaw) return null;
      const cardSceneIdx =
        currentIsProofCard || currentIsHookCard ||
          (currentIsTextCard && Boolean(resolveSceneCardPreview(currentItem.scene).creatorPlaceholderText))
          ? currentIdx
          : transState?.active && prevItem &&
              (['proof_card', 'hook_card'].includes(resolveSceneCardPreview(prevItem.scene).kind) ||
                Boolean(resolveSceneCardPreview(prevItem.scene).creatorPlaceholderText))
            ? currentIdx - 1
            : null;
      if (cardSceneIdx == null) return rapidLayersRaw;
      const plan = planRapidCardScenes({
        scenes: run.scenes,
        layout: rapidLayersRaw.layout,
        frameW: rapidLayersRaw.layout.frameW,
        frameH: rapidLayersRaw.layout.frameH,
      }).find((pl) => pl.sceneIndex === cardSceneIdx);
      if (!plan) return rapidLayersRaw;
      const lay = rapidLayersRaw.layout;
      return {
        ...rapidLayersRaw,
        title: { ...rapidLayersRaw.title, visible: rapidLayersRaw.title.visible && !plan.suppressTitle },
        labels: rapidLayersRaw.labels.filter(
          (label) =>
            !layoutRectsOverlap(plan.paper, {
              label: 'rapid-list label',
              x: label.x, y: label.y, w: label.w, h: label.h,
            }),
        ),
        endCard: {
          ...rapidLayersRaw.endCard,
          visible: rapidLayersRaw.endCard.visible && !plan.suppressEndCard,
        },
        captionBand: {
          ...rapidLayersRaw.captionBand,
          visible: rapidLayersRaw.captionBand.visible && !plan.suppressSubtitle,
        },
        // layout referenced for geometry parity; keep object shape.
        layout: lay,
      };
    })();

    if (hasRenderedVisual) {
      // Text cards already carry their designed matte/panel; the
      // generic scrim would only flatten it (and the server render
      // applies none), so scrim is for real media only.
      if (!rapidLayers && !currentIsTextCard && !currentIsProofCard && !currentIsHookCard) {
        // Keep scrim balanced so real stock visuals remain clearly visible under crisp captions
        const effectiveScrim = Math.min(0.78, Math.max(0.55, activeBrandKit.scrimOpacity || 0.58)); // batch 6: preview parity with render caption-band floor
        ctx.fillStyle = `rgba(0, 0, 0, ${effectiveScrim})`;
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      }
    } else {
      const isBrokenOrMissing =
        !currentItem.mediaUrl || brokenUrlsRef.current.has(currentItem.mediaUrl);
      ctx.fillStyle = isBrokenOrMissing ? '#241414' : '#141419';
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      ctx.strokeStyle = isBrokenOrMissing ? '#ef4444' : '#B92C14';
      ctx.lineWidth = 4;
      ctx.strokeRect(10, 10, CANVAS_W - 20, CANVAS_H - 20);
      ctx.fillStyle = isBrokenOrMissing ? '#fca5a5' : '#B92C14';
      ctx.font = '700 13px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        isBrokenOrMissing
          ? `NO VISUAL FOUND FOR SCENE ${currentItem.scene.sceneNumber} — RE-RUN TO FETCH FOOTAGE`
          : `LOADING SCENE ${currentItem.scene.sceneNumber} VISUAL...`,
        CANVAS_W / 2,
        142
      );
    }

    // Top thin scene progress bar
    const barMargin = 28;
    const barGap = 6;
    const barCount = sceneTimeline.length;
    const barWidth = (CANVAS_W - barMargin * 2 - barGap * (barCount - 1)) / Math.max(1, barCount);
    sceneTimeline.forEach((seg, idx) => {
      const bx = barMargin + idx * (barWidth + barGap);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.fillRect(bx, 24, barWidth, 3);
      let fillRatio = 0;
      if (clamped >= seg.end) fillRatio = 1;
      else if (clamped >= seg.start) fillRatio = (clamped - seg.start) / Math.max(0.1, seg.scene.durationSec);
      if (fillRatio > 0) {
        ctx.fillStyle = activeBrandKit.accentHex || '#FFFFFF';
        ctx.fillRect(bx, 24, barWidth * fillRatio, 3);
      }
    });

    if (!rapidLayers) {
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
      ctx.font = `500 14px "${activeBrandKit.fontFamily}", sans-serif`;
      ctx.fillText(creatorHandle, barMargin, 54);

      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.font = '400 13px "JetBrains Mono", monospace';
      const shownElapsed = Math.floor(displayClock ? displayClock.elapsedSec : clamped);
      const shownTotal = Math.round(displayClock ? displayClock.totalSec : totalDuration);
      ctx.fillText(
        `0${shownElapsed}s / 0${shownTotal}s`.replace(/0(\d\d)/g, '$1'),
        CANVAS_W - barMargin,
        54
      );
    }

    if (rapidLayers) {
      drawRapidListLayers(ctx, rapidLayers);
    } else {
      // 18-Style Knowledge Book Kinetic Caption Renderer inside Instagram Safe Zone
      const { leftPad, safeMaxW } = canvasCaptionColumn(activeBrandKit.safeZonePreset);
      const activeAnim: CaptionAnimationStyleId =
        effectiveCaptionAnimOverride !== 'auto'
          ? effectiveCaptionAnimOverride
          : currentItem.scene.captionAnimation ??
            getDefaultCaptionAnimationForTheme({
              karaokeStyle: activeStyleId,
              sceneCaption: currentItem.scene.onScreenCaption,
              sceneIndex: currentIdx,
            });

      // Batch 18A canvas/ASS karaoke parity: highlight follows
      // alignment-anchored timings (persisted word marks first,
      // segment window second) exactly like the ASS export; only
      // when alignment is unavailable does the disclosed estimated
      // spread run. Previously the preview always used the spread.
      const alignedKaraoke = alignedCaptionTimingsForScene({
        captionText: activeStyleSpec.uppercase
          ? currentItem.scene.onScreenCaption.toUpperCase()
          : currentItem.scene.onScreenCaption,
        sceneStartSec: currentItem.start,
        sceneDurationSec: currentItem.scene.durationSec,
        transcriptLines: run.eyesAndEars?.transcriptLines,
        wordMarks: run.eyesAndEars?.wordMarks,
        sttEngine: run.eyesAndEars?.sttEngineUsed,
      });
      drawAnimatedCaption({
        ctx,
        animation: activeAnim,
        rawText: currentItem.scene.onScreenCaption,
        brandKit: activeBrandKit,
        styleSpec: activeStyleSpec,
        sceneStartSec: currentItem.start,
        sceneDurationSec: currentItem.scene.durationSec,
        timeSec: clamped,
        alignedWordTimings: alignedKaraoke.timings ?? undefined,
      });

      // Subtle divider + optional spoken subtitle in the reserved
      // subtitle zone (batch 19 ASS parity: centre from
      // layoutSafeZones, same anchor the export renders at — the
      // old flow-under-caption position drifted from the ASS).
      const subtitleCentreY = CANVAS_H * SUBTITLE_CENTER_Y_FRAC;
      ctx.fillStyle = activeBrandKit.accentHex || 'rgba(255, 255, 255, 0.65)';
      ctx.fillRect(leftPad, subtitleCentreY - 30, 44, 2);

      if (activeStyleSpec.showSpokenSubtitle && currentItem.scene.voiceoverLine) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.84)';
        ctx.textAlign = 'left';
        // Batch 15C: shrink type to the 3-line budget (ASS parity)
        // instead of slice(0, 3) dropping the spoken line's tail.
        const fitted = fitCanvasCaptionLines({
          text: currentItem.scene.voiceoverLine,
          maxWidth: safeMaxW,
          baseFontPx: 16,
          maxLines: 3,
          measureAt: (px) => {
            ctx.font = `400 ${px}px "${activeBrandKit.fontFamily}", sans-serif`;
            return (s: string) => ctx.measureText(s).width;
          },
        });
        ctx.font = `400 ${fitted.fontPx}px "${activeBrandKit.fontFamily}", sans-serif`;
        const subLineH = 23 * (fitted.fontPx / 16);
        const firstBaseline =
          subtitleCentreY - ((fitted.lines.length - 1) * subLineH) / 2 + fitted.fontPx * 0.35;
        fitted.lines.forEach((sl, i) => {
          ctx.fillText(sl, leftPad, firstBaseline + i * subLineH);
        });
      }
    }

    // Honest provenance & AI disclosure line (safe top strip).
    // Rapid-list: server render burns no provenance line and the end-card
    // zone occupies this space, so preview parity hides it here (the
    // provenance summary panel below the player still discloses it).
    if (!rapidLayers) {
    ctx.textAlign = 'left';
    ctx.font = '400 11px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    const sceneAsset = currentItem.asset;
    const shortOrigin =
      currentItem.scene.visualSourceType === 'creator_original'
        ? 'Visual: Creator Material'
        : currentItem.scene.visualSourceType === 'licensed_stock'
        ? `Visual: ${sceneAsset?.source ? sceneAsset.source.split(' (')[0] : 'Stock Media'} · ${sceneAsset?.licence || 'licence unknown'}`
        : 'Visual: AI Reference (Disclosed)';
    // Batch 15C: word-boundary wrap instead of slice(0, 58), which
    // cut the licence disclosure mid-word. Extra lines stack upward
    // so the AI line below keeps its place.
    // Batch 19: provenance sits in the safe top strip (below the
    // top HUD inset, above the cover band) in the safe text
    // column — the old bottom-left position was inside the
    // platform caption tray. Preview-only; export burns none.
    const provBox = requireLayoutBox(coverSafeTextBox(CANVAS_W, CANVAS_H), 'provenance strip');
    const originLines = wrapCanvasText(ctx, shortOrigin, provBox.w);
    originLines.forEach((ln, i) => {
      ctx.fillText(ln, provBox.x, 160 + i * 15);
    });
    if (run.aiDisclosure.usesAiVoice || run.aiDisclosure.usesAiVisuals) {
      ctx.fillText(
        'AI Info: Disclosed synthetic media · No voice cloning',
        provBox.x,
        160 + originLines.length * 15,
      );
    }
    }

    // Instagram Reels Safe-Zone Guide (preview only, never exported)
    if (overlaySafeZone) {
      // Subtle tint outside primary IG safe frame so creator sees true unobstructed area
      ctx.fillStyle = 'rgba(217, 164, 65, 0.06)';
      ctx.fillRect(0, 0, CANVAS_W, 108); // Top Reels header / status bar margin
      ctx.fillRect(CANVAS_W - 96, 410, 96, 395); // Right IG action rail
      ctx.fillRect(0, CANVAS_H - 165, CANVAS_W, 165); // Bottom IG caption, handle & audio bar

      ctx.strokeStyle = 'rgba(217, 164, 65, 0.88)';
      ctx.setLineDash([6, 4]);
      ctx.lineWidth = 1.5;
      // Top IG Reels status / header zone
      ctx.strokeRect(12, 12, CANVAS_W - 24, 96);
      // Right IG action button rail
      ctx.strokeRect(CANVAS_W - 94, 410, 82, 392);
      // Bottom IG caption, handle & audio tray
      ctx.strokeRect(12, CANVAS_H - 160, CANVAS_W - 24, 148);
      ctx.setLineDash([]);

      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.fillStyle = '#B92C14';
      ctx.textAlign = 'left';
      ctx.fillText('IG HEADER / STATUS SAFE MARGIN', 22, 98);
      ctx.fillText('IG', CANVAS_W - 60, 430);
      ctx.fillText('ACTIONS', CANVAS_W - 76, 444);
      ctx.fillText('IG CAPTION / HANDLE / AUDIO SAFE MARGIN', 22, CANVAS_H - 140);
    }

    // Optional plain caption overlay banner rendered cleanly during thumbnail capture
    if (thumbnailCaptionOverlay && thumbnailCaptionOverlay.trim()) {
      ctx.save();
      // Batch 15C: shrink type to the 2-line banner budget instead
      // of slice(0, 2) dropping overlay words.
      const thumbBox = requireLayoutBox(coverSafeTextBox(CANVAS_W, CANVAS_H), 'thumbnail banner');
      const fittedOverlay = fitCanvasCaptionLines({
        text: thumbnailCaptionOverlay.trim(),
        maxWidth: thumbBox.w - 24,
        baseFontPx: 22,
        maxLines: 2,
        measureAt: (px) => {
          ctx.font = `700 ${px}px "${activeBrandKit.fontFamily}", sans-serif`;
          return (s: string) => ctx.measureText(s).width;
        },
      });
      const overlayLines = fittedOverlay.lines;
      const overlayLineH = 30 * (fittedOverlay.fontPx / 22);
      const boxH = overlayLines.length * overlayLineH + 22;
      // Batch 19: banner bottom at the cover∩safe box bottom, so a
      // captured thumbnail keeps it inside the grid crop + safe zone.
      const boxY = thumbBox.bottom - boxH;
      ctx.fillStyle = 'rgba(10, 10, 11, 0.88)';
      ctx.fillRect(thumbBox.x, boxY, thumbBox.w, boxH);
      ctx.strokeStyle = '#B92C14';
      ctx.lineWidth = 2;
      ctx.strokeRect(thumbBox.x, boxY, thumbBox.w, boxH);
      ctx.fillStyle = '#f3f2ee';
      ctx.textAlign = 'center';
      ctx.font = `700 ${fittedOverlay.fontPx}px "${activeBrandKit.fontFamily}", sans-serif`;
      overlayLines.forEach((ln, idx) => {
        ctx.fillText(ln, thumbBox.x + thumbBox.w / 2, boxY + 30 * (fittedOverlay.fontPx / 22) + idx * overlayLineH);
      });
      ctx.restore();
    }
  }


  // Batch 8: draw rapid-list server layers at canvas scale (layout is
  // authored 1080x1920; canvas is 540x960). Order mirrors serverRender:
  // meme card overlay, caption band, spoken subtitle, title, labels,
  // end card. Preview-only honesty: a card asset that is missing or
  // still loading shows a labelled slot (server skips missing cards);
  // the label says so, it is never mistaken for rendered output.
  function drawRapidListLayers(
    ctx: CanvasRenderingContext2D,
    layers: ReturnType<typeof rapidListPreviewLayers>
  ) {
    const k = CANVAS_W / layers.layout.frameW;
    const font = (px: number, weight = 700) =>
      `${weight} ${Math.max(9, Math.round(px * k))}px "${activeBrandKit.fontFamily}", sans-serif`;
    const textCol = activeBrandKit.textHex || '#FFFFFF';
    const accentCol = activeBrandKit.accentHex || '#FFFFFF';
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.85)';
    ctx.shadowBlur = 3;
    ctx.shadowOffsetY = 1;

    // Meme card (upper-right slot, point window only, never CTA).
    if (layers.card.visible) {
      const cx = layers.card.x * k, cy = layers.card.y * k;
      const cw = layers.card.w * k, ch = layers.card.h * k;
      const asset = layers.card.cardAssetId ? assetMap.get(layers.card.cardAssetId) : undefined;
      const img = asset?.mediaUrl ? loadedImagesRef.current.get(asset.mediaUrl) : undefined;
      const vid = asset?.mediaUrl ? loadedVideosRef.current.get(asset.mediaUrl) : undefined;
      const media = img && img.complete && img.naturalWidth > 0
        ? { el: img as CanvasImageSource, w: img.naturalWidth, h: img.naturalHeight }
        : vid && vid.readyState >= 2 && vid.videoWidth > 0
          ? { el: vid as CanvasImageSource, w: vid.videoWidth, h: vid.videoHeight }
          : null;
      if (media) {
        // Server: scale increase + centre crop into the slot.
        const scale = Math.max(cw / media.w, ch / media.h);
        const dw = media.w * scale, dh = media.h * scale;
        ctx.save();
        ctx.beginPath();
        ctx.rect(cx, cy, cw, ch);
        ctx.clip();
        ctx.shadowBlur = 0;
        ctx.drawImage(media.el, cx + (cw - dw) / 2, cy + (ch - dh) / 2, dw, dh);
        ctx.restore();
      } else {
        ctx.save();
        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(10,10,11,0.72)';
        ctx.fillRect(cx, cy, cw, ch);
        ctx.strokeStyle = 'rgba(255,255,255,0.55)';
        ctx.setLineDash([5, 4]);
        ctx.strokeRect(cx, cy, cw, ch);
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.font = '600 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(asset ? 'CARD LOADING' : 'CARD MISSING', cx + cw / 2, cy + ch / 2 - 4);
        ctx.fillText(asset ? '(preview)' : '(render skips)', cx + cw / 2, cy + ch / 2 + 10);
        ctx.restore();
      }
    }

    // Caption band + spoken subtitle: band ONLY while caption text
    // shows (captionBandWindows), geometry from captionLayoutForFrame
    // sized by the longest spoken line, exactly as serverRender.
    if (layers.captionBand.visible) {
      const longest = run.scenes
        .map((sc) => sc.voiceoverLine?.trim() ?? '')
        .sort((a, b) => b.length - a.length)[0];
      const capLayout = captionLayoutForFrame({
        playResX: CANVAS_W,
        playResY: CANVAS_H,
        baseFontSizePx: activeStyleSpec.fontSizePx,
        uppercase: activeStyleSpec.uppercase,
        extraMargin: activeBrandKit.safeZonePreset === 'extra_margin_night',
        captionMode: 'rapid_list',
        captionText: longest || undefined,
      });
      const alpha = Math.min(0.78, Math.max(0.55, activeBrandKit.scrimOpacity || 0.58));
      ctx.save();
      ctx.shadowBlur = 0;
      ctx.fillStyle = `rgba(0, 0, 0, ${alpha})`;
      ctx.fillRect(
        capLayout.backing.xFrac * CANVAS_W,
        capLayout.backing.yFrac * CANVAS_H,
        capLayout.backing.wFrac * CANVAS_W,
        capLayout.backing.hFrac * CANVAS_H
      );
      ctx.restore();
      // Batch 15C ASS parity: assBuilder keeps every spoken line and
      // shrinks the font past 2 lines; preview slice(0, 2) dropped
      // the tail. Same shrink here (floor mirrors ASS 24px@1080).
      const subLines = wrapRapidListText(
        layers.captionBand.text,
        Math.round(capLayout.maxCharsPerLine * 1.5)
      ).split('\n').filter(Boolean);
      const subFontPx =
        subLines.length > 2
          ? Math.max(Math.round(24 * (CANVAS_W / 1080)), Math.round((capLayout.spokenFontSizePx * 2) / subLines.length))
          : capLayout.spokenFontSizePx;
      ctx.font = `400 ${subFontPx}px "${activeBrandKit.fontFamily}", sans-serif`;
      ctx.fillStyle = '#E5E5E5';
      ctx.textAlign = 'left';
      const lineH = subFontPx * 1.15;
      const firstBaseline = capLayout.subtitleY - ((subLines.length - 1) * lineH) / 2 + subFontPx * 0.35;
      subLines.forEach((ln, i) => ctx.fillText(ln, capLayout.marginL, firstBaseline + i * lineH));
    }

    // Persistent title (fitted, <=2 lines).
    if (layers.title.visible) {
      ctx.font = font(layers.title.fontPx);
      ctx.fillStyle = textCol;
      ctx.textAlign = 'left';
      const lines = wrapRapidListText(layers.title.text, layers.title.charsPerLine).split('\n');
      lines.forEach((ln, i) =>
        ctx.fillText(ln, layers.title.x * k, layers.title.y * k + layers.title.fontPx * k * (0.85 + i * 1.15))
      );
    }

    // Accumulating numbered labels (active in accent, settled in text).
    const labelFontPx = layers.layout.list.labelFontPx;
    const labelChars = Math.max(8, Math.floor(layers.layout.list.w / (labelFontPx * 0.62)));
    ctx.font = font(labelFontPx);
    ctx.textAlign = 'left';
    for (const label of layers.labels) {
      ctx.fillStyle = label.active ? accentCol : textCol;
      wrapRapidListText(label.text, labelChars).split('\n').forEach((ln, i) =>
        ctx.fillText(ln, label.x * k, label.y * k + labelFontPx * k * (0.85 + i * 1.18))
      );
    }

    // End card on the final point: handle + CTA, centred block.
    if (layers.endCard.visible) {
      const ec = layers.endCard;
      const headLines = wrapRapidListText(ec.handle, Math.max(8, Math.floor(ec.w / (ec.headingFontPx * 0.62)))).split('\n').filter(Boolean);
      const ctaLines = wrapRapidListText(ec.ctaText, Math.max(8, Math.floor(ec.w / (ec.ctaFontPx * 0.62)))).split('\n').filter(Boolean);
      const headBlockH = headLines.length * ec.headingFontPx * 1.15;
      const ctaBlockH = ctaLines.length * ec.ctaFontPx * 1.15;
      const gap = 24;
      const startY = ec.y + Math.max(0, (ec.h - (headBlockH + gap + ctaBlockH)) / 2);
      ctx.textAlign = 'center';
      ctx.font = font(ec.headingFontPx);
      ctx.fillStyle = textCol;
      headLines.forEach((ln, i) =>
        ctx.fillText(ln, (ec.x + ec.w / 2) * k, (startY + ec.headingFontPx * (0.85 + i * 1.15)) * k)
      );
      ctx.font = font(ec.ctaFontPx);
      ctx.fillStyle = accentCol;
      ctaLines.forEach((ln, i) =>
        ctx.fillText(ln, (ec.x + ec.w / 2) * k, (startY + headBlockH + gap + ec.ctaFontPx * (0.85 + i * 1.15)) * k)
      );
    }
    ctx.restore();
  }

  function measureFrameContrast(ctx: CanvasRenderingContext2D): number {
    try {
      const { data } = ctx.getImageData(0, 0, CANVAS_W, CANVAS_H);
      let sum = 0;
      let sumSq = 0;
      let n = 0;
      // Sample every 24 pixels for fast deterministic luminance std-dev contrast measure
      for (let i = 0; i < data.length; i += 96) {
        const lum = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
        sum += lum;
        sumSq += lum * lum;
        n += 1;
      }
      if (n === 0) return 0;
      const mean = sum / n;
      const variance = Math.max(0, sumSq / n - mean * mean);
      return Math.round(Math.sqrt(variance) * 100) / 100;
    } catch {
      return 0;
    }
  }

  function captureScaledThumbnailDataUrl(sourceCanvas: HTMLCanvasElement): string {
    const offscreen = document.createElement('canvas');
    offscreen.width = 270;
    offscreen.height = 480;
    const octx = offscreen.getContext('2d');
    if (!octx) return sourceCanvas.toDataURL('image/png');
    octx.drawImage(sourceCanvas, 0, 0, 270, 480);
    return offscreen.toDataURL('image/jpeg', 0.86);
  }

  function captureThreeThumbnails(forcePersist = false) {
    const canvas = canvasRef.current;
    if (!canvas || sceneTimeline.length === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const sig = `${run.id}|${activeStyleId}|${activeBrandKit.fontFamily}|${includeHookOverlay}|${loadedImagesRef.current.size}|${loadedVideosRef.current.size}|${run.hook}|${run.scenes.length}`;
    if (!forcePersist && lastCapturedSigRef.current === sig) return;

    const blueprint = buildThumbnailOptionsBlueprint({
      hook: run.hook,
      scenes: run.scenes,
      eyesAndEars: run.eyesAndEars,
    });
    const captionOverlay = truncateHookCaptionOverlay(run.hook || run.scenes[0]?.onScreenCaption || '', 6);

    const firstOpt = blueprint.find((b) => b.id === 'first_frame') ?? blueprint[0];
    const hookOpt = blueprint.find((b) => b.id === 'hook_moment') ?? blueprint[2] ?? blueprint[0];

    // Scan real candidate timestamps across the reel's own frames to find Best-Contrast Frame
    const candidates = new Set<number>();
    sceneTimeline.forEach((seg) => {
      candidates.add(Math.round((seg.start + Math.min(0.4, seg.scene.durationSec * 0.2)) * 100) / 100);
      candidates.add(Math.round((seg.start + seg.scene.durationSec * 0.5) * 100) / 100);
      candidates.add(Math.round((seg.start + Math.max(0.2, seg.scene.durationSec * 0.78)) * 100) / 100);
    });
    const bestBase = blueprint.find((b) => b.id === 'best_contrast');
    if (bestBase) candidates.add(bestBase.frameTimeSec);

    let bestTime = bestBase?.frameTimeSec ?? Math.min(totalDuration - 0.25, totalDuration * 0.65);
    let bestContrast = -1;
    for (const ts of candidates) {
      const tooCloseToFirst = Math.abs(ts - firstOpt.frameTimeSec) < 0.35 && totalDuration > 1.5;
      const tooCloseToHook = Math.abs(ts - hookOpt.frameTimeSec) < 0.35 && totalDuration > 2.2;
      if (tooCloseToFirst || tooCloseToHook) continue;
      drawFrame(ts, undefined, false);
      const contrast = measureFrameContrast(ctx);
      if (contrast > bestContrast) {
        bestContrast = contrast;
        bestTime = ts;
      }
    }
    if (bestContrast < 0) {
      drawFrame(bestTime, undefined, false);
      bestContrast = measureFrameContrast(ctx);
    }

    const bestSeg =
      sceneTimeline.find((s) => bestTime >= s.start && bestTime < s.end) ??
      sceneTimeline[sceneTimeline.length - 1];

    const overlayArg = includeHookOverlay ? captionOverlay : undefined;
    const finalized: ThumbnailOption[] = [];

    for (const opt of blueprint) {
      const targetTime = opt.id === 'best_contrast' ? bestTime : opt.frameTimeSec;
      const targetScene =
        opt.id === 'best_contrast' ? bestSeg.scene.sceneNumber : opt.sceneNumber;
      drawFrame(targetTime, undefined, false, overlayArg);
      let dataUrl = '';
      try {
        dataUrl = captureScaledThumbnailDataUrl(canvas);
      } catch {
        dataUrl = '';
      }
      finalized.push({
        ...opt,
        frameTimeSec: targetTime,
        sceneNumber: targetScene,
        captionOverlay,
        contrastScore: opt.id === 'best_contrast' ? bestContrast : undefined,
        reason:
          opt.id === 'best_contrast'
            ? `Measured canvas luminance contrast ${bestContrast.toFixed(1)} at ${targetTime}s (Scene ${targetScene}).`
            : opt.reason,
        imageDataUrl: dataUrl || opt.imageDataUrl,
      });
    }

    // Restore live preview canvas immediately
    drawFrame(currentTimeSec, undefined, showSafeZone);

    setCapturedThumbnails(finalized);
    const activeSel =
      finalized.find((t) => t.id === (selectedThumbnailId ?? run.selectedThumbnailId)) ??
      finalized[0];
    onCoverReady?.(activeSel?.imageDataUrl ?? null);

    if (finalized.some((t) => Boolean(t.imageDataUrl))) {
      lastCapturedSigRef.current = sig;
      onThumbnailsCaptured?.(finalized);
    }
  }

  useEffect(() => {
    drawFrame(currentTimeSec, undefined, showSafeZone);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    currentTimeSec,
    sceneTimeline,
    showSafeZone,
    activeStyleId,
    activeBrandKit,
    effectiveCaptionAnimOverride,
    effectiveTransitionOverride,
  ]);

  useEffect(() => {
    const timer = setTimeout(() => captureThreeThumbnails(false), 260);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run.id, sceneTimeline, activeStyleId, activeBrandKit, includeHookOverlay, run.hook]);

  useEffect(() => {
    if (!isPlaying) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      for (const vid of loadedVideosRef.current.values()) {
        try {
          vid.pause();
        } catch {
          // ignore
        }
      }
      return;
    }

    const startWall = performance.now() - currentTimeSec * 1000;
    if (soundOn && audioRef.current && audioUrl) {
      audioRef.current.volume = VOICE_VOLUME_RATIO;
      audioRef.current.currentTime = Math.min(currentTimeSec, audioRef.current.duration || currentTimeSec);
      audioRef.current.play().catch(() => {});
    } else if (audioRef.current) {
      audioRef.current.pause();
    }

    if (soundOn && musicAudioRef.current && licensedMusicAsset?.mediaUrl) {
      // Duck music 20–26 dB under voice (Voice 100% / Music 8%)
      musicAudioRef.current.volume = computeMusicDuckingGain(Boolean(audioUrl));
      const musicDur = musicAudioRef.current.duration;
      musicAudioRef.current.currentTime =
        Number.isFinite(musicDur) && musicDur > 0 ? currentTimeSec % musicDur : currentTimeSec;
      musicAudioRef.current.play().catch(() => {});
    } else if (musicAudioRef.current) {
      musicAudioRef.current.pause();
    }

    const tick = (now: number) => {
      const elapsed = (now - startWall) / 1000;
      if (elapsed >= totalDuration) {
        setCurrentTimeSec(0);
        setIsPlaying(false);
        stopAudio();
        return;
      }
      setCurrentTimeSec(elapsed);
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, soundOn]);

  function togglePlay() {
    if (isPlaying) {
      setIsPlaying(false);
      stopAudio();
    } else {
      setIsPlaying(true);
    }
  }

  function handleReset() {
    setIsPlaying(false);
    stopAudio();
    setCurrentTimeSec(0);
  }

  async function handleExportWebm(includeMusic: boolean) {
    const canvas = canvasRef.current;
    if (!canvas || typeof MediaRecorder === 'undefined') {
      setExportMessage('WebM export is not supported in this browser.');
      return;
    }

    setExporting(true);
    setIsPlaying(false);
    stopAudio();
    setExportMessage('Preparing honest 9:16 export (zero synthetic music loops)...');

    let exportAudioCtx: AudioContext | null = null;
    try {
      const videoStream = canvas.captureStream(30);
      const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
      let exportDurationSec = totalDuration;
      let audioMuxed = false;

      const hasVoice = Boolean((humanVoiceTake && isValidHumanVoiceTake(humanVoiceTake)) || run.audioWavBase64);
      const hasMusic = Boolean(includeMusic && licensedMusicAsset?.mediaUrl);

      if (hasVoice || hasMusic) {
        try {
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          exportAudioCtx = new AudioCtx();
          const dest = exportAudioCtx.createMediaStreamDestination();

          if (humanVoiceTake && isValidHumanVoiceTake(humanVoiceTake)) {
            const resp = await fetch(humanVoiceTake.audioDataUrl);
            const arrayBuf = await resp.arrayBuffer();
            const decoded = await exportAudioCtx.decodeAudioData(arrayBuf);
            exportDurationSec = Math.max(totalDuration, Math.ceil(decoded.duration));
            const voiceSource = exportAudioCtx.createBufferSource();
            voiceSource.buffer = decoded;
            const voiceGain = exportAudioCtx.createGain();
            voiceGain.gain.value = VOICE_VOLUME_RATIO;
            voiceSource.connect(voiceGain);
            voiceGain.connect(dest);
            voiceSource.start(0);
            audioMuxed = true;
          } else if (run.audioWavBase64) {
            const binaryStr = atob(run.audioWavBase64);
            const bytes = new Uint8Array(binaryStr.length);
            for (let i = 0; i < binaryStr.length; i++) bytes[i] = binaryStr.charCodeAt(i);
            const decoded = await exportAudioCtx.decodeAudioData(bytes.buffer.slice(0));
            exportDurationSec = Math.max(totalDuration, Math.ceil(decoded.duration));
            const voiceSource = exportAudioCtx.createBufferSource();
            voiceSource.buffer = decoded;
            const voiceGain = exportAudioCtx.createGain();
            voiceGain.gain.value = VOICE_VOLUME_RATIO;
            voiceSource.connect(voiceGain);
            voiceGain.connect(dest);
            voiceSource.start(0);
            audioMuxed = true;
          }

          // Mix attached music bed ducked 20–26 dB under voice (Voice 100% / Music 8%)
          if (hasMusic && licensedMusicAsset?.mediaUrl) {
            const musicResp = await fetch(licensedMusicAsset.mediaUrl);
            const musicBuf = await musicResp.arrayBuffer();
            const decodedMusic = await exportAudioCtx.decodeAudioData(musicBuf);
            const musicSource = exportAudioCtx.createBufferSource();
            musicSource.buffer = decodedMusic;
            musicSource.loop = true;
            const musicGain = exportAudioCtx.createGain();
            musicGain.gain.value = computeMusicDuckingGain(hasVoice);
            musicSource.connect(musicGain);
            musicGain.connect(dest);
            musicSource.start(0);
            audioMuxed = true;
          }

          const audioTracks = dest.stream.getAudioTracks();
          if (audioTracks.length > 0) {
            tracks.push(...audioTracks);
          }
        } catch {
          // If AudioContext is blocked, continue cleanly with silent video
        }
      }

      const combinedStream = new MediaStream(tracks);
      const preferredMimes = [
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm;codecs=vp9',
        'video/webm',
      ];
      const mimeType = preferredMimes.find((m) => MediaRecorder.isTypeSupported(m)) ?? 'video/webm';
      const recorder = new MediaRecorder(combinedStream, { mimeType });
      const chunks: BlobPart[] = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      const stoppedPromise = new Promise<Blob>((resolve) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
      });

      recorder.start(250);

      const exportDurationMs = exportDurationSec * 1000;
      const startMs = performance.now();
      let lastPct = -1;
      await new Promise<void>((resolve) => {
        const step = (now: number) => {
          const elapsed = now - startMs;
          const ratio = Math.min(1, elapsed / exportDurationMs);
          const mappedTime = ratio * totalDuration;
          // Always export WITHOUT safe-zone guide lines
          drawFrame(
            mappedTime,
            {
              elapsedSec: Math.min(exportDurationSec, elapsed / 1000),
              totalSec: exportDurationSec,
            },
            false
          );
          setCurrentTimeSec(mappedTime);
          const pct = Math.round(ratio * 100);
          if (pct !== lastPct && pct % 10 === 0) {
            lastPct = pct;
            setExportMessage(`Rendering ${Math.round(exportDurationSec)}s 9:16 video (${pct}%)...`);
          }
          if (ratio < 1) {
            requestAnimationFrame(step);
          } else {
            resolve();
          }
        };
        requestAnimationFrame(step);
      });

      recorder.stop();
      const blob = await stoppedPromise;
      const url = URL.createObjectURL(blob);
      const suffix = hasMusic ? 'with-licensed-music' : hasVoice ? 'voice-only-no-music' : 'text-only-no-audio';
      const a = document.createElement('a');
      a.href = url;
      a.download = `${creatorHandle.replace('@', '')}-${run.id}-${suffix}.webm`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      setExportMessage(
        `Exported ${Math.round(blob.size / 1024)} KB ${Math.round(exportDurationSec)}s .webm (${
          audioMuxed ? (hasMusic ? 'video + voice + licensed music' : 'video + voiceover, no music') : 'silent text-led video'
        }).`
      );
    } catch (err) {
      setExportMessage(`Export failed: ${err instanceof Error ? err.message : 'unknown error'}`);
    } finally {
      if (exportAudioCtx) {
        exportAudioCtx.close().catch(() => {});
      }
      setExporting(false);
    }
  }

  function handleDownloadCover() {
    const chosenId = selectedThumbnailId ?? run.selectedThumbnailId;
    const chosen =
      capturedThumbnails.find((t) => t.id === chosenId) ?? capturedThumbnails[0];
    if (!chosen || !canvasRef.current) return;
    const overlayArg = includeHookOverlay ? chosen.captionOverlay : undefined;
    drawFrame(chosen.frameTimeSec, undefined, false, overlayArg);
    try {
      const fullPng = canvasRef.current.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = fullPng;
      a.download = `${creatorHandle.replace('@', '')}-${run.id}-${chosen.id}.png`;
      a.click();
    } finally {
      drawFrame(currentTimeSec, undefined, showSafeZone);
    }
  }

  function buildFormatSeamRequest(): { request?: unknown; error?: string } {
    if (!effectiveFormat) return {};
    if (!formatApproved) {
      return { error: 'Format treatment selected but not approved — tick "Approve applying this format" before rendering, or choose No format. Nothing was rendered.' };
    }
    const placement = formatPlacementMode === 'scene'
      ? { mode: 'scene', sceneIndex: formatSceneIndex }
      : formatPlacementMode === 'range'
        ? { mode: 'range', startSceneIndex: formatRangeStart,
            endSceneIndex: formatRangeEnd }
        : { mode: formatPlacementMode };
    const base = {
      approved: true,
      niche: (run.title ?? '').slice(0, 200),
      goal: `${run.hook ?? ''} ${run.caption ?? ''}`.slice(0, 400),
      ...(formatChoice !== 'auto'
        ? { userOverrideFormat: effectiveFormat } : {}),
      placement,
    };
    const pickerMaterials = materials.filter((m) => m.mediaUrl
      && m.mediaKind !== 'audio');
    switch (effectiveFormat) {
      case 'sorted_bar_reveal': {
        const rows = formatRowsText.split('\n').map((line) => {
          const at = line.lastIndexOf(',');
          if (at < 0) return null;
          const label = line.slice(0, at).trim();
          const value = Number(line.slice(at + 1).trim());
          return label && Number.isFinite(value) ? { label, value } : null;
        }).filter((r): r is { label: string; value: number } => r !== null);
        if (rows.length < 2 || !formatSourceLabel.trim()
          || !formatSourceDate.trim()) {
          return { error: 'Sorted bars need your rows (one "Label, value" per line, at least 2), a source label and a source date — figures are never invented. Nothing was rendered.' };
        }
        return { request: { ...base, formatPlan: {
          rows, sourceLabel: formatSourceLabel.trim(),
          sourceDate: formatSourceDate.trim() } } };
      }
      case 'pip_zoom_photo':
      case 'manga_panel': {
        const maxAssets = effectiveFormat === 'manga_panel' ? 6 : 8;
        const picked = formatAssetIds
          .filter((id) => pickerMaterials.some((m) => m.id === id))
          .slice(0, maxAssets);
        if (picked.length < 2
          || !picked.every((id) => formatAssetDeclared[id])) {
          return { error: `Pick 2-${maxAssets} of your own images below and declare each one buyer-owned. Nothing was rendered.` };
        }
        return { request: { ...base,
          assetIds: picked,
          assetDeclarations: picked.map((id) => ({
            id, buyerOwned: true,
            licence: pickerMaterials.find((m) => m.id === id)?.licence
              || 'licence unknown',
          })),
          formatPlan: effectiveFormat === 'pip_zoom_photo'
            ? { photosBuyerOwned: true, flashSec: 0.5 }
            : { artBuyerOwned: true, beatSec: 0.5,
                captionBandMode: formatCaptionBandMode } } };
      }
      case 'diegetic_wall_text':
        if (!formatTitleText.trim()) {
          return { error: 'Wall title needs title text. Nothing was rendered.' };
        }
        return { request: { ...base, formatPlan: {
          titleText: formatTitleText.trim(),
          flatSurface: false, negativeSpaceReserved: false } } };
      case 'depth_transition':
        return { request: { ...base, formatPlan: {
          durationSec: 0.6, strength: 0.5, depthAvailable: true,
          captionBandMode: formatCaptionBandMode } } };
      case 'relight_pass':
        return { request: { ...base, formatPlan: {
          style: formatRelightStyle, disclosed: true,
          comparePlainGrade: true } } };
      default:
        return {};
    }
  }

  async function handleServerFfmpegExport(includeMusic: boolean) {
    const formatReq = buildFormatSeamRequest();
    if (formatReq.error) { setExportMessage(formatReq.error); return; }
    setServerRendering(true);
    setExportMessage('Rendering 9:16 .webm on server with FFmpeg zoompan, xfade transitions & libass caption animations...');
    try {
      const resp = await fetch(
        `/api/creators/${encodeURIComponent(run.creatorId)}/reels/${encodeURIComponent(run.id)}/render-webm`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            includeMusic,
            karaokeStyle: activeStyleId,
            captionAnimationOverride:
              effectiveCaptionAnimOverride === 'auto' ? undefined : effectiveCaptionAnimOverride,
            transitionOverride:
              effectiveTransitionOverride === 'auto' ? undefined : effectiveTransitionOverride,
            formatSeam: formatReq.request,
          }),
        }
      );
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Server FFmpeg .webm render failed.');
      }
      if (data.mediaUrl) {
        const a = document.createElement('a');
        a.href = data.mediaUrl;
        a.download = data.filename || `${creatorHandle.replace('@', '')}-${run.id}-ffmpeg.webm`;
        a.click();
      }
      setExportMessage(
        `Server FFmpeg .webm rendered (${Math.round((data.sizeBytes || 0) / 1024)} KB · zoompan + xfade + libass captions).`
      );
    } catch (err) {
      setExportMessage(`Server render failed: ${err instanceof Error ? err.message : 'unknown error'}`);
    } finally {
      setServerRendering(false);
    }
  }

  function handleDownloadDisclosureManifest() {
    const manifest = buildReelDisclosureManifest(run, materials, creatorHandle);
    const blob = new Blob([JSON.stringify(manifest, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${creatorHandle.replace('@', '')}-${run.id}-disclosure-manifest.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    setExportMessage(
      `Exported AI Disclosure & Provenance Manifest (.json) · voiceCloned=false · ${(manifest.assetsProvenance as unknown[]).length} asset(s) documented.`
    );
  }

  return (
    <div className="space-y-4">
      {/* 9:16 Night-Safe Video Preview Frame */}
      <div className="border border-[#8B93B8] bg-[#060607] mx-auto max-w-[310px]">
        <canvas
          ref={canvasRef}
          width={CANVAS_W}
          height={CANVAS_H}
          role="img"
          aria-label={`Reel preview: ${run.title}. ${currentSceneAnnouncement}`}
          className="w-full h-auto block aspect-[9/16]"
        />
        <p aria-live="polite" className="sr-only">
          {currentSceneAnnouncement}
        </p>
        <div className="border-t border-[#C6CCE4] bg-[#E7EAF6] px-2.5 py-2 space-y-1">
          <input
            aria-label="Scrub reel timeline"
            type="range"
            min={0}
            max={totalDuration}
            step={0.05}
            value={Math.min(totalDuration, currentTimeSec)}
            onChange={(e) => {
              const nextTime = Number(e.target.value);
              setCurrentTimeSec(nextTime);
              if (audioRef.current && audioUrl) {
                audioRef.current.currentTime = Math.min(nextTime, audioRef.current.duration || nextTime);
              }
              if (musicAudioRef.current && licensedMusicAsset?.mediaUrl) {
                const md = musicAudioRef.current.duration;
                musicAudioRef.current.currentTime = Number.isFinite(md) && md > 0 ? nextTime % md : nextTime;
              }
            }}
            className="w-full h-1.5 cursor-pointer"
          />
          <div className="flex items-center justify-between text-[10px] font-mono text-[#454B66] tabular-nums">
            <span>{currentTimeSec.toFixed(1)}s</span>
            <span className="text-[#B92C14]">{showSafeZone ? 'IG SAFE ZONES ON' : '9:16 MONITOR'}</span>
            <span>{totalDuration.toFixed(1)}s</span>
          </div>
          {karaokeDisclosure && (
            <p className="text-[10px] text-[#454B66]">{karaokeDisclosure}</p>
          )}
        </div>
      </div>

      {audioUrl && <audio ref={audioRef} src={audioUrl} preload="auto" />}
      {licensedMusicAsset?.mediaUrl && (
        <audio ref={musicAudioRef} src={licensedMusicAsset.mediaUrl} preload="auto" loop />
      )}

      {/* Playback & Safe-Zone Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 max-w-[310px] mx-auto">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={togglePlay}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#B92C14] text-[#FFFFFF] border border-[#B92C14] hover:bg-[#8F210E]"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {isPlaying ? 'Pause' : 'Play'}
          </button>
          <button
            type="button"
            onClick={handleReset}
            aria-label="Restart"
            className="p-1.5 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] hover:border-[#B92C14]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSoundOn((s) => !s)}
            disabled={!audioUrl && !licensedMusicAsset?.mediaUrl}
            className="inline-flex items-center gap-1 px-2 py-1.5 text-xs border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] hover:border-[#B92C14] disabled:opacity-40"
          >
            {soundOn && (audioUrl || licensedMusicAsset?.mediaUrl) ? (
              <Volume2 className="w-3.5 h-3.5 text-[#B92C14]" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" />
            )}
            {audioUrl && licensedMusicAsset?.mediaUrl
              ? soundOn
                ? 'Voice + Music'
                : 'Muted'
              : audioUrl
              ? soundOn
                ? 'Voice On'
                : 'Muted'
              : licensedMusicAsset?.mediaUrl
              ? soundOn
                ? 'Music On'
                : 'Muted'
              : 'Sound Off'}
          </button>
          <button
            type="button"
            onClick={() => setShowSafeZone((v) => !v)}
            className={`inline-flex items-center gap-1 px-2 py-1.5 text-xs border transition-colors ${
              showSafeZone
                ? 'bg-[#B92C14]/15 text-[#B92C14] border-[#B92C14]'
                : 'border-[#8B93B8] bg-[#DDE2F2] text-[#454B66] hover:border-[#B92C14]'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            Safe Zone
          </button>
        </div>
      </div>

      <details className="mx-auto max-w-[310px] border border-[#C6CCE4] bg-[#FFFFFF] px-3 py-2">
        <summary className="min-h-11 cursor-pointer text-sm font-medium text-[#171A2E]">
          Read the scenes instead (captions & voiceover)
        </summary>
        <ol className="space-y-2 pb-2 text-sm text-[#454B66]">
          {sceneTimeline.map((item) => (
            <li key={item.scene.sceneNumber}>
              <strong className="text-[#171A2E]">Scene {item.scene.sceneNumber}</strong> (
              {item.scene.durationSec.toFixed(1)}s)
              <span className="block">On-screen caption: {item.scene.onScreenCaption || '(none)'}</span>
              <span className="block">Voiceover: {item.scene.voiceoverLine || '(none)'}</span>
            </li>
          ))}
        </ol>
      </details>

      {/* Editing Craft: 18 Text Animations, Transitions & Karaoke Styles */}
      <div className="max-w-[310px] mx-auto border border-[#C6CCE4] bg-[#E7EAF6] p-2.5 space-y-2">
        <div className="flex items-center justify-between text-[11px] font-mono">
          <strong className="text-[#171A2E]">Captions &amp; Motion</strong>
          <span className="text-[#B92C14]">{activeStyleSpec.label}</span>
        </div>
        <div className="grid grid-cols-2 gap-1">
          {KARAOKE_STYLE_LIST.map((st) => {
            const active = st.id === activeStyleId;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => onKaraokeStyleChange?.(st.id)}
                className={`px-2 py-1 text-[11px] font-mono border text-left transition-colors ${
                  active
                    ? 'bg-[#B92C14] text-[#FFFFFF] border-[#B92C14] font-semibold'
                    : 'bg-[#DDE2F2] text-[#2B3049] border-[#8B93B8] hover:border-[#B92C14]'
                }`}
              >
                {st.label}
              </button>
            );
          })}
        </div>
        <div className="grid grid-cols-1 gap-1.5 pt-1 border-t border-[#C6CCE4]">
          <div>
            <label htmlFor="player-caption-anim" className="block text-[10px] font-mono text-[#454B66] mb-0.5">
              Caption Animation (18 Knowledge Book Styles)
            </label>
            <select
              id="player-caption-anim"
              value={effectiveCaptionAnimOverride}
              onChange={(e) => {
                const nextVal = e.target.value as CaptionAnimationStyleId | 'auto';
                setLocalCaptionAnim(nextVal);
                onCaptionAnimationChange?.(nextVal);
              }}
              className="w-full px-2 py-1 text-[11px] font-mono border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E]"
            >
              <option value="auto">Auto from Theme Pack / Scene</option>
              {CAPTION_ANIMATION_SPECS.map((sp) => (
                <option key={sp.id} value={sp.id}>
                  {sp.label} — {sp.bestFor}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="player-scene-transition" className="block text-[10px] font-mono text-[#454B66] mb-0.5">
              Scene Transition + Ken Burns + Punch-In
            </label>
            <select
              id="player-scene-transition"
              value={effectiveTransitionOverride}
              onChange={(e) => {
                const nextTr = e.target.value as SceneTransitionType | 'auto';
                setLocalTransition(nextTr);
                onTransitionOverrideChange?.(nextTr);
              }}
              className="w-full px-2 py-1 text-[11px] font-mono border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E]"
            >
              <option value="auto">Auto Scene Mix (Crossfade / Whip Pan / Zoom Cut)</option>
              {SCENE_TRANSITIONS.map((tr) => (
                <option key={tr.id} value={tr.id}>
                  {tr.label} ({tr.durationSec}s · FFmpeg {tr.ffmpegXfade})
                </option>
              ))}
            </select>
          </div>
        </div>
        <p className="text-[10px] font-mono text-[#4E5570]">
          Brand Kit: {activeBrandKit.fontFamily} · {activeBrandKit.backgroundHex}/{activeBrandKit.accentHex} · Ken Burns + Zoom Punch-In ON
        </p>
      </div>


      {/* Format treatment: auto-selected shown, user override,
          placement window, approval before render (15 Dec 2026) */}
      <div className="max-w-[310px] mx-auto border border-[#C6CCE4] bg-[#E7EAF6] p-2.5 space-y-2">
        <div className="flex items-center justify-between text-[11px] font-mono">
          <strong className="text-[#171A2E]">Format Treatment</strong>
          <span className="text-[#B92C14]">
            {effectiveFormat
              ? FORMAT_OPTIONS.find((o) => o.id === effectiveFormat)?.label
              : 'None'}
            {formatChoice === 'auto' && effectiveFormat ? ' (auto)' : ''}
          </span>
        </div>
        <div>
          <label htmlFor="player-format" className="block text-[10px] font-mono text-[#454B66] mb-0.5">
            Format (auto from this reel, override any time)
          </label>
          <select
            id="player-format"
            value={formatChoice}
            onChange={(e) => {
              setFormatChoice(e.target.value as 'auto' | 'none' | FormatSeamId);
              setFormatApproved(false);
            }}
            className="w-full px-2 py-1 text-[11px] font-mono border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E]"
          >
            <option value="auto">
              Auto{autoFormat
                ? ` — ${FORMAT_OPTIONS.find((o) => o.id === autoFormat)?.label}`
                : ' — none matched'}
            </option>
            <option value="none">No format</option>
            {FORMAT_OPTIONS.map((o) => (
              <option key={o.id} value={o.id}>{o.label}</option>
            ))}
          </select>
        </div>
        {effectiveFormat && (
          <>
            <div className="grid grid-cols-2 gap-1.5">
              <div>
                <label htmlFor="player-format-placement" className="block text-[10px] font-mono text-[#454B66] mb-0.5">
                  Placement
                </label>
                <select
                  id="player-format-placement"
                  value={formatPlacementMode}
                  onChange={(e) => {
                    setFormatPlacementMode(e.target.value as FormatPlacementMode);
                    setFormatApproved(false);
                  }}
                  className="w-full px-2 py-1 text-[11px] font-mono border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E]"
                >
                  <option value="opening">Opening</option>
                  <option value="scene">One scene</option>
                  <option value="range">Scene range</option>
                  <option value="full_reel">Full reel</option>
                </select>
              </div>
              {formatPlacementMode === 'scene' && (
                <div>
                  <label htmlFor="player-format-scene" className="block text-[10px] font-mono text-[#454B66] mb-0.5">
                    Scene
                  </label>
                  <select
                    id="player-format-scene"
                    value={formatSceneIndex}
                    onChange={(e) => setFormatSceneIndex(Number(e.target.value))}
                    className="w-full px-2 py-1 text-[11px] font-mono border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E]"
                  >
                    {run.scenes.map((sc, i) => (
                      <option key={sc.sceneNumber} value={i}>
                        Scene {sc.sceneNumber} ({sc.durationSec.toFixed(1)}s)
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {formatPlacementMode === 'range' && (
                <div className="flex gap-1">
                  <select
                    aria-label="Format range start scene"
                    value={formatRangeStart}
                    onChange={(e) => setFormatRangeStart(Number(e.target.value))}
                    className="w-full px-1 py-1 text-[11px] font-mono border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E]"
                  >
                    {run.scenes.map((sc, i) => (
                      <option key={sc.sceneNumber} value={i}>From {sc.sceneNumber}</option>
                    ))}
                  </select>
                  <select
                    aria-label="Format range end scene"
                    value={formatRangeEnd}
                    onChange={(e) => setFormatRangeEnd(Number(e.target.value))}
                    className="w-full px-1 py-1 text-[11px] font-mono border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E]"
                  >
                    {run.scenes.map((sc, i) => (
                      <option key={sc.sceneNumber} value={i}>To {sc.sceneNumber}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>
            {(effectiveFormat === 'manga_panel'
              || effectiveFormat === 'depth_transition') && (
              <div>
                <label htmlFor="player-format-caption-band" className="block text-[10px] font-mono text-[#454B66] mb-0.5">
                  Caption band footage
                </label>
                <select
                  id="player-format-caption-band"
                  value={formatCaptionBandMode}
                  onChange={(e) => {
                    setFormatCaptionBandMode(
                      e.target.value as FormatCaptionBandMode);
                    setFormatApproved(false);
                  }}
                  className="w-full px-2 py-1 text-[11px] font-mono border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E]"
                >
                  <option value="full_frame_disclosed">
                    Full frame (default, disclosed)
                  </option>
                  <option value="split_reserve">
                    Split reserve — original footage in caption band
                  </option>
                </select>
                <p className="text-[10px] font-mono text-[#4E5570] mt-0.5">
                  {formatCaptionBandMode === 'split_reserve'
                    ? 'Split reserve: original footage stays in the spoken-caption band; the grid/transition overlays only above and below it, so it is interrupted by the band.'
                    : 'Full frame (disclosed): this format overlays through the caption band; format labels stay out of the band and spoken captions burn on top.'}
                  {' '}Changing this resets approval.
                </p>
              </div>
            )}
            {effectiveFormat === 'sorted_bar_reveal' && (
              <div className="space-y-1">
                <label htmlFor="player-format-rows" className="block text-[10px] font-mono text-[#454B66]">
                  Your rows — one "Label, value" per line
                </label>
                <textarea
                  id="player-format-rows"
                  value={formatRowsText}
                  onChange={(e) => setFormatRowsText(e.target.value)}
                  rows={3}
                  className="w-full px-2 py-1 text-[11px] font-mono border border-[#8B93B8] bg-[#FFFFFF] text-[#171A2E]"
                />
                <input
                  aria-label="Sorted bars source label"
                  value={formatSourceLabel}
                  onChange={(e) => setFormatSourceLabel(e.target.value)}
                  placeholder="Source label"
                  className="w-full px-2 py-1 text-[11px] font-mono border border-[#8B93B8] bg-[#FFFFFF] text-[#171A2E]"
                />
                <input
                  aria-label="Sorted bars source date"
                  value={formatSourceDate}
                  onChange={(e) => setFormatSourceDate(e.target.value)}
                  placeholder="Source date"
                  className="w-full px-2 py-1 text-[11px] font-mono border border-[#8B93B8] bg-[#FFFFFF] text-[#171A2E]"
                />
              </div>
            )}
            {effectiveFormat === 'diegetic_wall_text' && (
              <input
                aria-label="Wall title text"
                value={formatTitleText}
                onChange={(e) => setFormatTitleText(e.target.value)}
                placeholder="Wall title"
                className="w-full px-2 py-1 text-[11px] font-mono border border-[#8B93B8] bg-[#FFFFFF] text-[#171A2E]"
              />
            )}
            {effectiveFormat === 'relight_pass' && (
              <select
                aria-label="Relight style"
                value={formatRelightStyle}
                onChange={(e) => setFormatRelightStyle(e.target.value)}
                className="w-full px-2 py-1 text-[11px] font-mono border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E]"
              >
                <option value="window_soft">Window soft</option>
                <option value="golden_hour">Golden hour</option>
                <option value="rembrandt">Rembrandt</option>
                <option value="venetian_blind">Venetian blind</option>
                <option value="neon_practical">Neon practical</option>
              </select>
            )}
            {(effectiveFormat === 'pip_zoom_photo'
              || effectiveFormat === 'manga_panel') && (() => {
              const maxAssets = effectiveFormat === 'manga_panel' ? 6 : 8;
              const pickerMaterials = materials.filter((m) => m.mediaUrl
                && m.mediaKind !== 'audio');
              const move = (id: string, dir: -1 | 1) => {
                setFormatAssetIds((ids) => {
                  const i = ids.indexOf(id);
                  const j = i + dir;
                  if (i < 0 || j < 0 || j >= ids.length) return ids;
                  const next = [...ids];
                  [next[i], next[j]] = [next[j], next[i]];
                  return next;
                });
                setFormatApproved(false);
              };
              return (
                <div className="space-y-1.5">
                  <p className="text-[10px] font-mono text-[#454B66]">
                    Pick 2-{maxAssets} images in order ({formatAssetIds.length} picked).
                    Declare each buyer-owned; licence shown verbatim, never cleared.
                  </p>
                  {pickerMaterials.length === 0 && (
                    <p className="text-[10px] font-mono text-[#B92C14]">
                      No image materials on this reel yet.
                    </p>
                  )}
                  {pickerMaterials.map((m) => {
                    const order = formatAssetIds.indexOf(m.id);
                    const picked = order >= 0;
                    return (
                      <div key={m.id}
                        className="border border-[#C6CCE4] bg-[#FFFFFF] p-1.5 space-y-1">
                        <div className="flex items-center gap-1.5">
                          {m.mediaKind === 'image' && m.mediaUrl ? (
                            <img src={m.mediaUrl} alt=""
                              className="w-8 h-10 object-cover border border-[#C6CCE4]" />
                          ) : (
                            <span className="w-8 h-10 border border-[#C6CCE4] bg-[#DDE2F2]" />
                          )}
                          <div className="flex-1 min-w-0">
                            <p className="text-[10px] font-mono text-[#171A2E] truncate">
                              {picked ? `#${order + 1} ` : ''}{m.title || m.id}
                            </p>
                            <p className="text-[9px] font-mono text-[#454B66] truncate">
                              {m.source} · {m.licence || 'licence unknown'}
                            </p>
                          </div>
                          <button type="button"
                            disabled={!picked && formatAssetIds.length >= maxAssets}
                            onClick={() => {
                              setFormatAssetIds((ids) => picked
                                ? ids.filter((x) => x !== m.id)
                                : [...ids, m.id].slice(0, maxAssets));
                              setFormatApproved(false);
                            }}
                            className="px-1.5 py-0.5 text-[10px] font-mono border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] disabled:opacity-40">
                            {picked ? 'Remove' : 'Pick'}
                          </button>
                        </div>
                        {picked && (
                          <div className="flex flex-wrap items-center gap-1">
                            <button type="button" onClick={() => move(m.id, -1)}
                              className="px-1 py-0.5 text-[9px] font-mono border border-[#8B93B8] bg-[#DDE2F2]">Up</button>
                            <button type="button" onClick={() => move(m.id, 1)}
                              className="px-1 py-0.5 text-[9px] font-mono border border-[#8B93B8] bg-[#DDE2F2]">Down</button>
                            <select aria-label={`Replace ${m.title || m.id}`}
                              value=""
                              onChange={(e) => {
                                const replacement = e.target.value;
                                if (!replacement) return;
                                setFormatAssetIds((ids) => ids.map(
                                  (x) => x === m.id ? replacement : x));
                                setFormatApproved(false);
                              }}
                              className="px-1 py-0.5 text-[9px] font-mono border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E]">
                              <option value="">Replace with…</option>
                              {pickerMaterials
                                .filter((x) => !formatAssetIds.includes(x.id))
                                .map((x) => (
                                  <option key={x.id} value={x.id}>
                                    {x.title || x.id}
                                  </option>
                                ))}
                            </select>
                            <label className="flex items-center gap-1 text-[9px] font-mono text-[#454B66]">
                              <input type="checkbox"
                                checked={Boolean(formatAssetDeclared[m.id])}
                                onChange={(e) => {
                                  setFormatAssetDeclared((d) => ({
                                    ...d, [m.id]: e.target.checked }));
                                  setFormatApproved(false);
                                }} />
                              Mine / buyer-owned
                            </label>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })()}
            <p className="text-[10px] font-mono text-[#4E5570]">
              {FORMAT_OPTIONS.find((o) => o.id === effectiveFormat)?.needs}{' '}
              {FORMAT_OPTIONS.find((o) => o.id === effectiveFormat)?.disclosure}{' '}
              Format labels stay out of the caption band; duration, voice
              and caption timing do not change. Nothing auto-publishes.
            </p>
            <label className="flex items-start gap-1.5 text-[11px] font-mono text-[#171A2E]">
              <input
                type="checkbox"
                checked={formatApproved}
                onChange={(e) => setFormatApproved(e.target.checked)}
                className="mt-0.5"
              />
              Approve applying this format at this placement
            </label>
          </>
        )}
      </div>

      {/* Honest Audio, Ducking Mix & Scene Visual Provenance Summary near Player */}
      <div className="max-w-[310px] mx-auto border border-[#C6CCE4] bg-[#E7EAF6] p-2.5 space-y-2 text-[11px] font-mono text-[#2B3049] leading-relaxed">
        {visualVerification && !visualVerification.allOk && (
          <div className="border border-red-500/60 bg-red-950/30 p-2 text-red-200 text-[10px]">
            Visual check (server, {new Date(visualVerification.checkedAt).toLocaleTimeString()}):
            {visualVerification.scenes
              .filter((s) => !s.ok)
              .map((s) => (
                <div key={s.sceneNumber}>{s.line}</div>
              ))}
          </div>
        )}
        {mediaLoadStats.failedUrls.length > 0 && (
          <div className="border border-[#B92C14]/60 bg-[#FFF3D6] p-2 text-[#7A4D00] text-[10px]">
            Couldn&apos;t play {mediaLoadStats.failedUrls.length} visual(s) in this browser
            (playback only — the files are verified on the server).{' '}
            <button type="button" className="underline" onClick={retryFailedPlayback}>
              Retry playback
            </button>
          </div>
        )}
        <p>
          <strong className="text-[#171A2E]">Voiceover:</strong>{' '}
          {humanVoiceTake && isValidHumanVoiceTake(humanVoiceTake)
            ? `Human take (recorded, ${Math.round(humanVoiceTake.durationSeconds)}s · 100%)`
            : run.audioWavBase64
            ? `${run.audioVoiceName || 'Charon'} (100% normalized${
                run.audioLoudness
                  ? ` · RMS ${run.audioLoudness.rmsDb} dBFS · Peak ${run.audioLoudness.peakDb} dBFS · ${run.audioLoudness.clippedSamples} clipped`
                  : ''
              })`
            : 'Off (text-led)'}
        </p>
        <p>
          <strong className="text-[#171A2E]">Music:</strong>{' '}
          {run.musicTrack ? (
            <>
              {run.musicTrack.title} by {run.musicTrack.creatorCredit} ·{' '}
              <strong className="text-[#B92C14]">
                {run.musicTrack.bpm
                  ? `${run.musicTrack.bpm} BPM (${run.musicTrack.beatSynced ? 'beat-synced' : 'timed'})`
                  : 'timed cuts'}
              </strong>{' '}
              · Mix: {hasVoiceoverAudio ? '8% (-22 dB under voice)' : '38% (solo)'} · Licence:{' '}
              {run.musicTrack.licence || 'licence unknown'}
              {run.musicTrack.sourcePageUrl && (
                <>
                  {' · '}
                  <a
                    href={run.musicTrack.sourcePageUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="underline text-[#B92C14]"
                  >
                    Source
                  </a>
                </>
              )}
            </>
          ) : (
            run.audioTrackNote
          )}
        </p>
        {sceneTimeline.length > 0 && (
          <div className="border-t border-[#C6CCE4] pt-1.5 space-y-1">
            <p className="font-semibold text-[#171A2E]">Scene Visuals, Source &amp; Licence:</p>
            {sceneTimeline.map((item) => {
              const a = item.asset;
              return (
                <div key={item.scene.sceneNumber} className="text-[10px] text-[#454B66]">
                  <span className="text-[#B92C14]">S{item.scene.sceneNumber}:</span>{' '}
                  {a ? (
                    <>
                      {a.source.split(' (')[0]} · {a.licence || 'licence unknown'}
                      {a.sourcePageUrl && (
                        <>
                          {' · '}
                          <a
                            href={a.sourcePageUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="underline text-[#B92C14]"
                          >
                            Source
                          </a>
                        </>
                      )}
                    </>
                  ) : (
                    <span className="text-red-300">No visual asset bound</span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Download Video (+ Server FFmpeg Render + No-Music version) */}
      <div className="max-w-[310px] mx-auto space-y-2">
        <button
          type="button"
          onClick={() => handleServerFfmpegExport(Boolean(licensedMusicAsset))}
          disabled={serverRendering || exporting || run.scenes.length === 0}
          className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold bg-[#B92C14] text-[#FFFFFF] border border-[#B92C14] hover:bg-[#8F210E] disabled:opacity-40 cursor-pointer"
        >
          {serverRendering ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Film className="w-3.5 h-3.5" />}
          {serverRendering ? 'Rendering Server FFmpeg .webm...' : 'Export Server .webm (FFmpeg xfade + zoompan)'}
        </button>

        <button
          type="button"
          onClick={() => handleExportWebm(Boolean(licensedMusicAsset))}
          disabled={exporting || serverRendering || run.scenes.length === 0}
          className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] hover:border-[#B92C14] disabled:opacity-40 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 text-[#B92C14]" />
          {exporting ? 'Rendering Canvas WebM...' : 'Download Browser Canvas (.webm)'}
        </button>

        {licensedMusicAsset && (
          <button
            type="button"
            onClick={() => handleExportWebm(false)}
            disabled={exporting || serverRendering || run.scenes.length === 0}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-1.5 text-xs border border-[#8B93B8] bg-[#FFFFFF] text-[#2B3049] hover:border-[#B92C14] disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            Download No-Music Version (.webm)
          </button>
        )}

        <button
          type="button"
          onClick={handleDownloadDisclosureManifest}
          className="w-full inline-flex items-center justify-center gap-2 px-3 py-1.5 text-xs border border-[#8B93B8] bg-[#FFFFFF] text-[#2B3049] hover:border-[#B92C14]"
        >
          <FileJson className="w-3.5 h-3.5" />
          Download AI Disclosure & Provenance (.json)
        </button>

        {audioUrl && (
          <a
            href={audioUrl}
            download={`${creatorHandle.replace('@', '')}-${run.id}-voiceover.wav`}
            className="block w-full text-center text-xs underline text-[#454B66] hover:text-[#B92C14]"
          >
            Download voiceover track (.wav · prebuilt AI voice)
          </a>
        )}

        {exportMessage && (
          <p className="text-xs font-mono text-[#171A2E] bg-[#E7EAF6] border border-[#8B93B8] p-2">
            {exportMessage}
          </p>
        )}
      </div>

      {/* 3 Real-Frame Thumbnail Options (First / Best-Contrast / Hook Moment) */}
      {run.scenes.length > 0 && (
        <div className="max-w-[310px] mx-auto border border-[#C6CCE4] p-3 space-y-2.5 bg-[#E7EAF6]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#171A2E] inline-flex items-center gap-1.5">
              <ImageIcon className="w-3.5 h-3.5 text-[#B92C14]" />
              3 Thumbnail Options
            </span>
            <span className="text-[10px] font-mono text-[#B92C14]">
              {(selectedThumbnailId ?? run.selectedThumbnailId)
                ? '1 PICKED'
                : 'PICK 1 TO APPROVE'}
            </span>
          </div>

          <label className="flex items-center gap-2 text-[11px] font-mono text-[#454B66] cursor-pointer">
            <input
              type="checkbox"
              checked={includeHookOverlay}
              onChange={(e) => setIncludeHookOverlay(e.target.checked)}
              className="accent-[#B92C14]"
            />
            <span>Show hook caption overlay (max 6 words)</span>
          </label>

          <div className="grid grid-cols-3 gap-1.5">
            {(capturedThumbnails.length > 0
              ? capturedThumbnails
              : buildThumbnailOptionsBlueprint({
                  hook: run.hook,
                  scenes: run.scenes,
                  eyesAndEars: run.eyesAndEars,
                })
            ).map((opt) => {
              const activeSelId = selectedThumbnailId ?? run.selectedThumbnailId;
              const isSelected = activeSelId === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    onSelectThumbnail?.(opt.id);
                    onCoverReady?.(opt.imageDataUrl ?? null);
                  }}
                  className={`text-left border p-1.5 space-y-1 cursor-pointer transition-colors ${
                    isSelected
                      ? 'border-[#B92C14] bg-[#DDE2F2]'
                      : 'border-[#C6CCE4] bg-[#E7EAF6] hover:border-[#565E7D]'
                  }`}
                >
                  {opt.imageDataUrl ? (
                    <img
                      src={opt.imageDataUrl}
                      alt={`${opt.label} at ${opt.frameTimeSec}s`}
                      className="w-full aspect-[9/16] object-cover border border-[#C6CCE4] bg-black"
                    />
                  ) : (
                    <div className="w-full aspect-[9/16] border border-[#C6CCE4] bg-[#DDE2F2] flex items-center justify-center text-[10px] font-mono text-[#4E5570]">
                      {opt.frameTimeSec}s
                    </div>
                  )}
                  <div className="space-y-0.5">
                    <p className={`text-[10px] font-mono font-semibold leading-tight ${isSelected ? 'text-[#B92C14]' : 'text-[#171A2E]'}`}>
                      {isSelected && <Check className="w-2.5 h-2.5 inline mr-0.5" />}
                      {opt.label}
                    </p>
                    <p className="text-[9px] font-mono text-[#4E5570]">
                      {opt.frameTimeSec}s · S{opt.sceneNumber}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="text-[10px] font-mono text-[#454B66] space-y-1 border-t border-[#C6CCE4] pt-2">
            <p>
              <strong className="text-[#171A2E]">Hook overlay:</strong>{' '}
              {truncateHookCaptionOverlay(run.hook || run.scenes[0]?.onScreenCaption || '', 6) || '—'}
            </p>
            <div className="flex items-center justify-between gap-2">
              <span>Captured from this reel&apos;s own canvas frames only.</span>
              <button
                type="button"
                onClick={handleDownloadCover}
                disabled={capturedThumbnails.length === 0}
                className="px-2 py-1 text-[10px] font-medium border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] hover:border-[#B92C14] disabled:opacity-40 shrink-0 cursor-pointer"
              >
                Download (.png)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
