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
  drawAnimatedCaption,
  drawCoverMediaWithTransform,
  wrapCanvasText,
} from '../lib/canvasEffectsRenderer';
import { type HumanVoiceTake, isValidHumanVoiceTake } from '../lib/humanVoice';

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
      if (item.mediaUrl && !seen.has(item.mediaUrl)) {
        seen.add(item.mediaUrl);
        targets.push({ url: item.mediaUrl, mimeType: item.mimeType });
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

    let hasRenderedVisual = false;

    if (transState?.active && prevItem) {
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

    if (hasRenderedVisual) {
      // Keep scrim balanced so real stock visuals remain clearly visible under crisp captions
      const effectiveScrim = Math.min(0.42, activeBrandKit.scrimOpacity || 0.38);
      ctx.fillStyle = `rgba(0, 0, 0, ${effectiveScrim})`;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    } else if (
      currentItem.scene.visualSourceType === 'text_card' ||
      currentItem.scene.fallbackRung === 'text_card'
    ) {
      // Text card — no footage by design. Plain matte; the caption renderer below
      // draws the on-screen text. This is not an error and never shows the red box.
      ctx.fillStyle = '#0a0a0a';
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    } else {
      const isBrokenOrMissing =
        !currentItem.mediaUrl || brokenUrlsRef.current.has(currentItem.mediaUrl);
      ctx.fillStyle = isBrokenOrMissing ? '#241414' : '#141419';
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      ctx.strokeStyle = isBrokenOrMissing ? '#ef4444' : '#4F46E5';
      ctx.lineWidth = 4;
      ctx.strokeRect(10, 10, CANVAS_W - 20, CANVAS_H - 20);
      ctx.fillStyle = isBrokenOrMissing ? '#fca5a5' : '#4F46E5';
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

    // 18-Style Knowledge Book Kinetic Caption Renderer inside Instagram Safe Zone
    const leftPad = activeBrandKit.safeZonePreset === 'extra_margin_night' ? 48 : 38;
    const safeMaxW = activeBrandKit.safeZonePreset === 'extra_margin_night' ? 372 : 392;
    const activeAnim: CaptionAnimationStyleId =
      effectiveCaptionAnimOverride !== 'auto'
        ? effectiveCaptionAnimOverride
        : currentItem.scene.captionAnimation ??
          getDefaultCaptionAnimationForTheme({
            karaokeStyle: activeStyleId,
            sceneCaption: currentItem.scene.onScreenCaption,
            sceneIndex: currentIdx,
          });

    const { blockEndY } = drawAnimatedCaption({
      ctx,
      animation: activeAnim,
      rawText: currentItem.scene.onScreenCaption,
      brandKit: activeBrandKit,
      styleSpec: activeStyleSpec,
      sceneStartSec: currentItem.start,
      sceneDurationSec: currentItem.scene.durationSec,
      timeSec: clamped,
    });

    // Subtle divider + optional spoken subtitle inside safe zone
    ctx.fillStyle = activeBrandKit.accentHex || 'rgba(255, 255, 255, 0.65)';
    ctx.fillRect(leftPad, blockEndY + 16, 44, 2);

    if (activeStyleSpec.showSpokenSubtitle && currentItem.scene.voiceoverLine) {
      ctx.font = `400 16px "${activeBrandKit.fontFamily}", sans-serif`;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.84)';
      ctx.textAlign = 'left';
      const subLines = wrapCanvasText(ctx, currentItem.scene.voiceoverLine, safeMaxW).slice(0, 3);
      subLines.forEach((sl, i) => {
        ctx.fillText(sl, leftPad, blockEndY + 44 + i * 23);
      });
    }

    // Honest provenance & AI disclosure line (bottom-left above Instagram caption tray)
    ctx.font = '400 11px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    const sceneAsset = currentItem.asset;
    const shortOrigin =
      currentItem.scene.visualSourceType === 'creator_original'
        ? 'Visual: Creator Material'
        : currentItem.scene.visualSourceType === 'licensed_stock'
        ? `Visual: ${sceneAsset?.source ? sceneAsset.source.split(' (')[0] : 'Stock Media'} · ${sceneAsset?.licence || 'licence unknown'}`
        : 'Visual: AI Reference (Disclosed)';
    ctx.fillText(shortOrigin.slice(0, 58), 38, CANVAS_H - 185);
    if (run.aiDisclosure.usesAiVoice || run.aiDisclosure.usesAiVisuals) {
      ctx.fillText('AI Info: Disclosed synthetic media · No voice cloning', 38, CANVAS_H - 168);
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
      ctx.fillStyle = '#4F46E5';
      ctx.textAlign = 'left';
      ctx.fillText('IG HEADER / STATUS SAFE MARGIN', 22, 98);
      ctx.fillText('IG', CANVAS_W - 60, 430);
      ctx.fillText('ACTIONS', CANVAS_W - 76, 444);
      ctx.fillText('IG CAPTION / HANDLE / AUDIO SAFE MARGIN', 22, CANVAS_H - 140);
    }

    // Optional plain caption overlay banner rendered cleanly during thumbnail capture
    if (thumbnailCaptionOverlay && thumbnailCaptionOverlay.trim()) {
      ctx.save();
      ctx.font = `700 22px "${activeBrandKit.fontFamily}", sans-serif`;
      const overlayLines = wrapCanvasText(ctx, thumbnailCaptionOverlay.trim(), CANVAS_W - 88).slice(0, 2);
      const boxH = overlayLines.length * 30 + 22;
      const boxY = CANVAS_H - boxH - 54;
      ctx.fillStyle = 'rgba(10, 10, 11, 0.88)';
      ctx.fillRect(32, boxY, CANVAS_W - 64, boxH);
      ctx.strokeStyle = '#4F46E5';
      ctx.lineWidth = 2;
      ctx.strokeRect(32, boxY, CANVAS_W - 64, boxH);
      ctx.fillStyle = '#f3f2ee';
      ctx.textAlign = 'center';
      overlayLines.forEach((ln, idx) => {
        ctx.fillText(ln, CANVAS_W / 2, boxY + 30 + idx * 30);
      });
      ctx.restore();
    }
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

  async function handleServerFfmpegExport(includeMusic: boolean) {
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
      <div className="border border-[#D1D5DB] bg-[#060607] mx-auto max-w-[310px]">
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
        <div className="border-t border-[#E5E7EB] bg-[#F7F7F8] px-2.5 py-2 space-y-1">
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
          <div className="flex items-center justify-between text-[10px] font-mono text-[#4B5563] tabular-nums">
            <span>{currentTimeSec.toFixed(1)}s</span>
            <span className="text-[#4F46E5]">{showSafeZone ? 'IG SAFE ZONES ON' : '9:16 MONITOR'}</span>
            <span>{totalDuration.toFixed(1)}s</span>
          </div>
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
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#4F46E5] text-[#FFFFFF] border border-[#4F46E5] hover:bg-[#4338CA]"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {isPlaying ? 'Pause' : 'Play'}
          </button>
          <button
            type="button"
            onClick={handleReset}
            aria-label="Restart"
            className="p-1.5 border border-[#D1D5DB] bg-[#F1F1F4] text-[#111827] hover:border-[#4F46E5]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSoundOn((s) => !s)}
            disabled={!audioUrl && !licensedMusicAsset?.mediaUrl}
            className="inline-flex items-center gap-1 px-2 py-1.5 text-xs border border-[#D1D5DB] bg-[#F1F1F4] text-[#111827] hover:border-[#4F46E5] disabled:opacity-40"
          >
            {soundOn && (audioUrl || licensedMusicAsset?.mediaUrl) ? (
              <Volume2 className="w-3.5 h-3.5 text-[#4F46E5]" />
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
                ? 'bg-[#4F46E5]/15 text-[#4F46E5] border-[#4F46E5]'
                : 'border-[#D1D5DB] bg-[#F1F1F4] text-[#4B5563] hover:border-[#4F46E5]'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            Safe Zone
          </button>
        </div>
      </div>

      <details className="mx-auto max-w-[310px] border border-[#E5E7EB] bg-[#FFFFFF] px-3 py-2">
        <summary className="min-h-11 cursor-pointer text-sm font-medium text-[#111827]">
          Read the scenes instead (captions & voiceover)
        </summary>
        <ol className="space-y-2 pb-2 text-sm text-[#4B5563]">
          {sceneTimeline.map((item) => (
            <li key={item.scene.sceneNumber}>
              <strong className="text-[#111827]">Scene {item.scene.sceneNumber}</strong> (
              {item.scene.durationSec.toFixed(1)}s)
              <span className="block">On-screen caption: {item.scene.onScreenCaption || '(none)'}</span>
              <span className="block">Voiceover: {item.scene.voiceoverLine || '(none)'}</span>
            </li>
          ))}
        </ol>
      </details>

      {/* Editing Craft: 18 Text Animations, Transitions & Karaoke Styles */}
      <div className="max-w-[310px] mx-auto border border-[#E5E7EB] bg-[#F7F7F8] p-2.5 space-y-2">
        <div className="flex items-center justify-between text-[11px] font-mono">
          <strong className="text-[#111827]">Captions &amp; Motion</strong>
          <span className="text-[#4F46E5]">{activeStyleSpec.label}</span>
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
                    ? 'bg-[#4F46E5] text-[#FFFFFF] border-[#4F46E5] font-semibold'
                    : 'bg-[#F1F1F4] text-[#374151] border-[#2c2c35] hover:border-[#4F46E5]'
                }`}
              >
                {st.label}
              </button>
            );
          })}
        </div>
        <div className="grid grid-cols-1 gap-1.5 pt-1 border-t border-[#E5E7EB]">
          <div>
            <label htmlFor="player-caption-anim" className="block text-[10px] font-mono text-[#4B5563] mb-0.5">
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
              className="w-full px-2 py-1 text-[11px] font-mono border border-[#2c2c35] bg-[#F1F1F4] text-[#111827]"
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
            <label htmlFor="player-scene-transition" className="block text-[10px] font-mono text-[#4B5563] mb-0.5">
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
              className="w-full px-2 py-1 text-[11px] font-mono border border-[#2c2c35] bg-[#F1F1F4] text-[#111827]"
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
        <p className="text-[10px] font-mono text-[#6B7280]">
          Brand Kit: {activeBrandKit.fontFamily} · {activeBrandKit.backgroundHex}/{activeBrandKit.accentHex} · Ken Burns + Zoom Punch-In ON
        </p>
      </div>

      {/* Honest Audio, Ducking Mix & Scene Visual Provenance Summary near Player */}
      <div className="max-w-[310px] mx-auto border border-[#E5E7EB] bg-[#F7F7F8] p-2.5 space-y-2 text-[11px] font-mono text-[#374151] leading-relaxed">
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
          <div className="border border-[#4F46E5]/60 bg-[#FFFBEB] p-2 text-[#92400E] text-[10px]">
            Couldn&apos;t play {mediaLoadStats.failedUrls.length} visual(s) in this browser
            (playback only — the files are verified on the server).{' '}
            <button type="button" className="underline" onClick={retryFailedPlayback}>
              Retry playback
            </button>
          </div>
        )}
        <p>
          <strong className="text-[#111827]">Voiceover:</strong>{' '}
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
          <strong className="text-[#111827]">Music:</strong>{' '}
          {run.musicTrack ? (
            <>
              {run.musicTrack.title} by {run.musicTrack.creatorCredit} ·{' '}
              <strong className="text-[#4F46E5]">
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
                    className="underline text-[#4F46E5]"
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
          <div className="border-t border-[#E5E7EB] pt-1.5 space-y-1">
            <p className="font-semibold text-[#111827]">Scene Visuals, Source &amp; Licence:</p>
            {sceneTimeline.map((item) => {
              const a = item.asset;
              return (
                <div key={item.scene.sceneNumber} className="text-[10px] text-[#4B5563]">
                  <span className="text-[#4F46E5]">S{item.scene.sceneNumber}:</span>{' '}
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
                            className="underline text-[#4F46E5]"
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
          className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold bg-[#4F46E5] text-[#FFFFFF] border border-[#4F46E5] hover:bg-[#4338CA] disabled:opacity-40 cursor-pointer"
        >
          {serverRendering ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Film className="w-3.5 h-3.5" />}
          {serverRendering ? 'Rendering Server FFmpeg .webm...' : 'Export Server .webm (FFmpeg xfade + zoompan)'}
        </button>

        <button
          type="button"
          onClick={() => handleExportWebm(Boolean(licensedMusicAsset))}
          disabled={exporting || serverRendering || run.scenes.length === 0}
          className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium border border-[#D1D5DB] bg-[#F1F1F4] text-[#111827] hover:border-[#4F46E5] disabled:opacity-40 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 text-[#4F46E5]" />
          {exporting ? 'Rendering Canvas WebM...' : 'Download Browser Canvas (.webm)'}
        </button>

        {licensedMusicAsset && (
          <button
            type="button"
            onClick={() => handleExportWebm(false)}
            disabled={exporting || serverRendering || run.scenes.length === 0}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-1.5 text-xs border border-[#2c2c35] bg-[#FFFFFF] text-[#374151] hover:border-[#4F46E5] disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            Download No-Music Version (.webm)
          </button>
        )}

        <button
          type="button"
          onClick={handleDownloadDisclosureManifest}
          className="w-full inline-flex items-center justify-center gap-2 px-3 py-1.5 text-xs border border-[#2c2c35] bg-[#FFFFFF] text-[#374151] hover:border-[#4F46E5]"
        >
          <FileJson className="w-3.5 h-3.5" />
          Download AI Disclosure & Provenance (.json)
        </button>

        {audioUrl && (
          <a
            href={audioUrl}
            download={`${creatorHandle.replace('@', '')}-${run.id}-voiceover.wav`}
            className="block w-full text-center text-xs underline text-[#4B5563] hover:text-[#4F46E5]"
          >
            Download voiceover track (.wav · prebuilt AI voice)
          </a>
        )}

        {exportMessage && (
          <p className="text-xs font-mono text-[#111827] bg-[#F7F7F8] border border-[#2c2c35] p-2">
            {exportMessage}
          </p>
        )}
      </div>

      {/* 3 Real-Frame Thumbnail Options (First / Best-Contrast / Hook Moment) */}
      {run.scenes.length > 0 && (
        <div className="max-w-[310px] mx-auto border border-[#E5E7EB] p-3 space-y-2.5 bg-[#F7F7F8]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#111827] inline-flex items-center gap-1.5">
              <ImageIcon className="w-3.5 h-3.5 text-[#4F46E5]" />
              3 Thumbnail Options
            </span>
            <span className="text-[10px] font-mono text-[#4F46E5]">
              {(selectedThumbnailId ?? run.selectedThumbnailId)
                ? '1 PICKED'
                : 'PICK 1 TO APPROVE'}
            </span>
          </div>

          <label className="flex items-center gap-2 text-[11px] font-mono text-[#4B5563] cursor-pointer">
            <input
              type="checkbox"
              checked={includeHookOverlay}
              onChange={(e) => setIncludeHookOverlay(e.target.checked)}
              className="accent-[#4F46E5]"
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
                      ? 'border-[#4F46E5] bg-[#F1F1F4]'
                      : 'border-[#E5E7EB] bg-[#F7F7F8] hover:border-[#9CA3AF]'
                  }`}
                >
                  {opt.imageDataUrl ? (
                    <img
                      src={opt.imageDataUrl}
                      alt={`${opt.label} at ${opt.frameTimeSec}s`}
                      className="w-full aspect-[9/16] object-cover border border-[#E5E7EB] bg-black"
                    />
                  ) : (
                    <div className="w-full aspect-[9/16] border border-[#E5E7EB] bg-[#F1F1F4] flex items-center justify-center text-[10px] font-mono text-[#6B7280]">
                      {opt.frameTimeSec}s
                    </div>
                  )}
                  <div className="space-y-0.5">
                    <p className={`text-[10px] font-mono font-semibold leading-tight ${isSelected ? 'text-[#4F46E5]' : 'text-[#111827]'}`}>
                      {isSelected && <Check className="w-2.5 h-2.5 inline mr-0.5" />}
                      {opt.label}
                    </p>
                    <p className="text-[9px] font-mono text-[#6B7280]">
                      {opt.frameTimeSec}s · S{opt.sceneNumber}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="text-[10px] font-mono text-[#4B5563] space-y-1 border-t border-[#E5E7EB] pt-2">
            <p>
              <strong className="text-[#111827]">Hook overlay:</strong>{' '}
              {truncateHookCaptionOverlay(run.hook || run.scenes[0]?.onScreenCaption || '', 6) || '—'}
            </p>
            <div className="flex items-center justify-between gap-2">
              <span>Captured from this reel&apos;s own canvas frames only.</span>
              <button
                type="button"
                onClick={handleDownloadCover}
                disabled={capturedThumbnails.length === 0}
                className="px-2 py-1 text-[10px] font-medium border border-[#D1D5DB] bg-[#F1F1F4] text-[#111827] hover:border-[#4F46E5] disabled:opacity-40 shrink-0 cursor-pointer"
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
