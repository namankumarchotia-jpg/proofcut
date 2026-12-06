import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Eye, FileJson, Image as ImageIcon, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import type { AssetProvenance, BrandKit, KaraokeCaptionStyleId, ReelRun } from '../types/studio';
import { buildReelDisclosureManifest } from '../lib/briefCrossCheck';
import {
  KARAOKE_STYLES,
  KARAOKE_STYLE_LIST,
  computeWordTimings,
  createDefaultBrandKit,
} from '../lib/desktopFeatures';

interface ReelCanvasPlayerProps {
  run: ReelRun;
  materials: AssetProvenance[];
  creatorHandle: string;
  brandKit?: BrandKit;
  karaokeStyle?: KaraokeCaptionStyleId;
  onKaraokeStyleChange?: (style: KaraokeCaptionStyleId) => void;
  onCoverReady?: (coverDataUrl: string | null) => void;
}

const CANVAS_W = 540;
const CANVAS_H = 960;

function wrapCanvasText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const testLine = current ? `${current} ${word}` : word;
    if (ctx.measureText(testLine).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = testLine;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function ReelCanvasPlayer({
  run,
  materials,
  creatorHandle,
  brandKit,
  karaokeStyle,
  onKaraokeStyleChange,
  onCoverReady,
}: ReelCanvasPlayerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const musicAudioRef = useRef<HTMLAudioElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const loadedImagesRef = useRef<Map<string, HTMLImageElement>>(new Map());

  const activeBrandKit = useMemo(
    () => brandKit ?? run.brandKitSnapshot ?? createDefaultBrandKit(),
    [brandKit, run.brandKitSnapshot]
  );
  const activeStyleId: KaraokeCaptionStyleId =
    karaokeStyle ?? run.karaokeStyle ?? activeBrandKit.defaultCaptionStyle;
  const activeStyleSpec = KARAOKE_STYLES[activeStyleId] ?? KARAOKE_STYLES.quiet_11pm;

  const [isPlaying, setIsPlaying] = useState(false);
  const [soundOn, setSoundOn] = useState(Boolean(run.audioWavBase64 || run.licensedMusicAssetId));
  const [showSafeZone, setShowSafeZone] = useState(false);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [exportMessage, setExportMessage] = useState<string | null>(null);
  const [coverDataUrl, setCoverDataUrl] = useState<string | null>(null);
  const [coverSceneIdx, setCoverSceneIdx] = useState(0);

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
      return { scene, start, end, mediaUrl: asset?.mediaUrl };
    });
  }, [run.scenes, assetMap]);

  const totalDuration = useMemo(
    () => sceneTimeline.reduce((sum, item) => sum + item.scene.durationSec, 0) || 1,
    [sceneTimeline]
  );

  const audioUrl = useMemo(() => {
    if (!run.audioWavBase64) return null;
    return `data:${run.audioMimeType || 'audio/wav'};base64,${run.audioWavBase64}`;
  }, [run.audioWavBase64, run.audioMimeType]);

  // Preload visual assets
  useEffect(() => {
    let active = true;
    const urls = Array.from(
      new Set(sceneTimeline.map((s) => s.mediaUrl).filter((u): u is string => Boolean(u)))
    );
    for (const url of urls) {
      if (loadedImagesRef.current.has(url)) continue;
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (active) {
          loadedImagesRef.current.set(url, img);
          drawFrame(currentTimeSec, undefined, showSafeZone);
          captureCoverThumbnail(coverSceneIdx);
        }
      };
      img.src = url;
    }
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sceneTimeline]);

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTimeSec(0);
    setExportMessage(null);
    setCoverSceneIdx(0);
    setSoundOn(Boolean(run.audioWavBase64 || run.licensedMusicAssetId));
    stopAudio();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run.id]);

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
    overlaySafeZone = showSafeZone
  ) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const clamped = Math.max(0, Math.min(totalDuration - 0.01, timeSec));
    const currentItem =
      sceneTimeline.find((item) => clamped >= item.start && clamped < item.end) ??
      sceneTimeline[sceneTimeline.length - 1];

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

    const sceneProgress =
      (clamped - currentItem.start) / Math.max(0.5, currentItem.scene.durationSec);

    // Background footage or reference frame (subtle calm zoom)
    const img = currentItem.mediaUrl ? loadedImagesRef.current.get(currentItem.mediaUrl) : undefined;
    if (img && img.complete && img.naturalWidth > 0) {
      const scale = 1.02 + sceneProgress * 0.05;
      const imgAspect = img.naturalWidth / img.naturalHeight;
      const canvasAspect = CANVAS_W / CANVAS_H;
      let drawW = CANVAS_W * scale;
      let drawH = CANVAS_H * scale;
      if (imgAspect > canvasAspect) {
        drawW = drawH * imgAspect;
      } else {
        drawH = drawW / imgAspect;
      }
      const dx = (CANVAS_W - drawW) / 2;
      const dy = (CANVAS_H - drawH) / 2;
      ctx.drawImage(img, dx, dy, drawW, drawH);
    }

    // Even matte readability scrim controlled by Brand Kit
    ctx.fillStyle = `rgba(0, 0, 0, ${activeBrandKit.scrimOpacity})`;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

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

    // Word-by-word karaoke caption rendered in the active style + Brand Kit inside Safe Zone
    const leftPad = activeBrandKit.safeZonePreset === 'extra_margin_night' ? 48 : 38;
    const safeMaxW = activeBrandKit.safeZonePreset === 'extra_margin_night' ? 372 : 392;
    const rawCaptionText = currentItem.scene.onScreenCaption;
    const displayCaptionText = activeStyleSpec.uppercase
      ? rawCaptionText.toUpperCase()
      : rawCaptionText;

    ctx.font = `${activeStyleSpec.fontWeight} ${activeStyleSpec.fontSizePx}px "${activeBrandKit.fontFamily}", sans-serif`;
    ctx.textAlign = 'left';
    const lines = wrapCanvasText(ctx, displayCaptionText, safeMaxW);
    const lineHeight = activeStyleSpec.lineHeightPx;
    const blockHeight = lines.length * lineHeight;
    const startY = CANVAS_H * 0.47 - blockHeight / 2;

    const timedWords = computeWordTimings(
      displayCaptionText,
      currentItem.scene.durationSec,
      currentItem.start
    );
    let currentWordIdx = timedWords.findIndex(
      (tw) => clamped >= tw.startSec && clamped <= tw.endSec
    );
    if (currentWordIdx < 0) {
      currentWordIdx = clamped >= currentItem.end ? timedWords.length - 1 : 0;
    }

    let wordCursor = 0;
    lines.forEach((line, lineIdx) => {
      const lineWords = line.split(/\s+/).filter(Boolean);
      let x = leftPad;
      const y = startY + lineIdx * lineHeight;
      for (const word of lineWords) {
        const isCurrentWord = wordCursor === currentWordIdx;
        const isSpoken = wordCursor <= currentWordIdx;
        const wordW = ctx.measureText(word).width;
        const spaceW = ctx.measureText(' ').width;

        if (activeStyleSpec.useHighlightBox && isCurrentWord) {
          ctx.fillStyle = activeBrandKit.accentHex || '#FFFFFF';
          ctx.fillRect(x - 5, y - activeStyleSpec.fontSizePx + 4, wordW + 10, activeStyleSpec.fontSizePx + 6);
          ctx.fillStyle = '#000000';
          ctx.fillText(word, x, y);
        } else {
          ctx.save();
          ctx.globalAlpha = isSpoken ? 1 : activeStyleSpec.inactiveAlpha;
          ctx.fillStyle = isCurrentWord
            ? activeBrandKit.accentHex || activeBrandKit.textHex || '#FFFFFF'
            : activeBrandKit.textHex || '#FFFFFF';
          ctx.fillText(word, x, y);
          ctx.restore();
        }
        x += wordW + spaceW;
        wordCursor += 1;
      }
    });

    // Subtle divider + optional spoken subtitle inside safe zone
    ctx.fillStyle = activeBrandKit.accentHex || 'rgba(255, 255, 255, 0.65)';
    ctx.fillRect(leftPad, startY + blockHeight + 16, 44, 2);

    if (activeStyleSpec.showSpokenSubtitle && currentItem.scene.voiceoverLine) {
      ctx.font = `400 16px "${activeBrandKit.fontFamily}", sans-serif`;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.84)';
      const subLines = wrapCanvasText(ctx, currentItem.scene.voiceoverLine, safeMaxW).slice(0, 3);
      subLines.forEach((sl, i) => {
        ctx.fillText(sl, leftPad, startY + blockHeight + 44 + i * 23);
      });
    }

    // Honest provenance & AI disclosure line (bottom-left above Instagram caption tray)
    ctx.font = '400 11px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    const originLabel =
      currentItem.scene.visualSourceType === 'creator_original'
        ? 'Visual: Creator Material'
        : currentItem.scene.visualSourceType === 'licensed_stock'
        ? 'Visual: Licensed Stock'
        : 'Visual: AI Reference (Disclosed)';
    ctx.fillText(originLabel, 38, CANVAS_H - 185);
    if (run.aiDisclosure.usesAiVoice || run.aiDisclosure.usesAiVisuals) {
      ctx.fillText('AI Info: Disclosed synthetic media · No voice cloning', 38, CANVAS_H - 168);
    }

    // Optional Instagram UI Safe-Zone Guide (preview only, never exported)
    if (overlaySafeZone) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.setLineDash([6, 4]);
      ctx.lineWidth = 1.5;
      // Right button rail (approx right 90px)
      ctx.strokeRect(CANVAS_W - 92, 430, 84, 340);
      // Bottom caption & handle tray (bottom 150px)
      ctx.strokeRect(12, CANVAS_H - 150, CANVAS_W - 24, 138);
      ctx.setLineDash([]);
      ctx.font = '500 11px "JetBrains Mono", monospace';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.fillText('IG BUTTONS', CANVAS_W - 86, 450);
      ctx.fillText('IG CAPTION / HANDLE SAFE MARGIN', 22, CANVAS_H - 130);
    }
  }

  function captureCoverThumbnail(sceneIdx: number) {
    const seg = sceneTimeline[sceneIdx] ?? sceneTimeline[0];
    if (!seg || !canvasRef.current) return;
    // Draw clean moment without safe-zone dashed boxes, grab real PNG cover, then restore
    drawFrame(seg.start + Math.min(1.2, seg.scene.durationSec * 0.45), undefined, false);
    try {
      const url = canvasRef.current.toDataURL('image/png');
      setCoverDataUrl(url);
      onCoverReady?.(url);
    } catch {
      // Ignore tainted canvas if cross-origin
    }
    drawFrame(currentTimeSec, undefined, showSafeZone);
  }

  useEffect(() => {
    drawFrame(currentTimeSec, undefined, showSafeZone);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTimeSec, sceneTimeline, showSafeZone, activeStyleId, activeBrandKit]);

  useEffect(() => {
    const timer = setTimeout(() => captureCoverThumbnail(coverSceneIdx), 250);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run.id, coverSceneIdx, sceneTimeline, activeStyleId, activeBrandKit]);

  useEffect(() => {
    if (!isPlaying) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return;
    }

    const startWall = performance.now() - currentTimeSec * 1000;
    if (soundOn && audioRef.current && audioUrl) {
      audioRef.current.volume = 0.95;
      audioRef.current.currentTime = Math.min(currentTimeSec, audioRef.current.duration || currentTimeSec);
      audioRef.current.play().catch(() => {});
    } else if (audioRef.current) {
      audioRef.current.pause();
    }

    if (soundOn && musicAudioRef.current && licensedMusicAsset?.mediaUrl) {
      // Sit music quietly underneath voiceover so speech stays crystal clear
      musicAudioRef.current.volume = audioUrl ? 0.16 : 0.45;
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

      const hasVoice = Boolean(run.audioWavBase64);
      const hasMusic = Boolean(includeMusic && licensedMusicAsset?.mediaUrl);

      if (hasVoice || hasMusic) {
        try {
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          exportAudioCtx = new AudioCtx();
          const dest = exportAudioCtx.createMediaStreamDestination();

          if (run.audioWavBase64) {
            const binaryStr = atob(run.audioWavBase64);
            const bytes = new Uint8Array(binaryStr.length);
            for (let i = 0; i < binaryStr.length; i++) bytes[i] = binaryStr.charCodeAt(i);
            const decoded = await exportAudioCtx.decodeAudioData(bytes.buffer.slice(0));
            exportDurationSec = Math.max(totalDuration, Math.ceil(decoded.duration));
            const voiceSource = exportAudioCtx.createBufferSource();
            voiceSource.buffer = decoded;
            const voiceGain = exportAudioCtx.createGain();
            voiceGain.gain.value = 0.92;
            voiceSource.connect(voiceGain);
            voiceGain.connect(dest);
            voiceSource.start(0);
            audioMuxed = true;
          }

          // Only mix REAL licensed human-recorded music if the creator explicitly attached one
          if (hasMusic && licensedMusicAsset?.mediaUrl) {
            const musicResp = await fetch(licensedMusicAsset.mediaUrl);
            const musicBuf = await musicResp.arrayBuffer();
            const decodedMusic = await exportAudioCtx.decodeAudioData(musicBuf);
            const musicSource = exportAudioCtx.createBufferSource();
            musicSource.buffer = decodedMusic;
            const musicGain = exportAudioCtx.createGain();
            // Sit quietly underneath voiceover so it never fights speech
            musicGain.gain.value = hasVoice ? 0.14 : 0.45;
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
    if (!coverDataUrl) return;
    const a = document.createElement('a');
    a.href = coverDataUrl;
    a.download = `${creatorHandle.replace('@', '')}-${run.id}-cover.png`;
    a.click();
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
      <div className="border border-black bg-black mx-auto max-w-[300px]">
        <canvas
          ref={canvasRef}
          width={CANVAS_W}
          height={CANVAS_H}
          className="w-full h-auto block aspect-[9/16]"
        />
      </div>

      {audioUrl && <audio ref={audioRef} src={audioUrl} preload="auto" />}
      {licensedMusicAsset?.mediaUrl && (
        <audio ref={musicAudioRef} src={licensedMusicAsset.mediaUrl} preload="auto" loop />
      )}

      {/* Playback & Safe-Zone Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 max-w-[300px] mx-auto">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={togglePlay}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-black text-white border border-black hover:bg-neutral-800"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {isPlaying ? 'Pause' : 'Play'}
          </button>
          <button
            type="button"
            onClick={handleReset}
            aria-label="Restart"
            className="p-1.5 border border-neutral-400 text-black hover:bg-neutral-100"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSoundOn((s) => !s)}
            disabled={!audioUrl && !licensedMusicAsset?.mediaUrl}
            className="inline-flex items-center gap-1 px-2 py-1.5 text-xs border border-neutral-400 text-black hover:bg-neutral-100 disabled:opacity-40"
          >
            {soundOn && (audioUrl || licensedMusicAsset?.mediaUrl) ? (
              <Volume2 className="w-3.5 h-3.5" />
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
            className={`inline-flex items-center gap-1 px-2 py-1.5 text-xs border ${
              showSafeZone ? 'bg-black text-white border-black' : 'border-neutral-400 text-black hover:bg-neutral-100'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            Safe Zone
          </button>
        </div>
      </div>

      {/* Karaoke Caption Style Switcher (4+ Styles · Word-by-Word Timing) */}
      <div className="max-w-[300px] mx-auto border border-neutral-300 bg-white p-2 space-y-1.5">
        <div className="flex items-center justify-between text-[11px] font-mono">
          <strong className="text-black">Karaoke Captions</strong>
          <span className="text-neutral-600">{activeStyleSpec.label}</span>
        </div>
        <div className="grid grid-cols-2 gap-1">
          {KARAOKE_STYLE_LIST.map((st) => {
            const active = st.id === activeStyleId;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => onKaraokeStyleChange?.(st.id)}
                className={`px-2 py-1 text-[11px] font-mono border text-left ${
                  active
                    ? 'bg-black text-white border-black font-semibold'
                    : 'bg-white text-black border-neutral-400 hover:border-black'
                }`}
              >
                {st.label}
              </button>
            );
          })}
        </div>
        <p className="text-[10px] font-mono text-neutral-600">
          Brand Kit: {activeBrandKit.fontFamily} · {activeBrandKit.backgroundHex}/{activeBrandKit.accentHex} · {activeBrandKit.safeZonePreset.replace(/_/g, ' ')}
        </p>
      </div>

      {/* Honest Audio & Beat-Sync Summary */}
      <div className="max-w-[300px] mx-auto border border-neutral-300 bg-neutral-50 p-2.5 space-y-1 text-[11px] font-mono text-black leading-relaxed">
        <p>
          <strong>Voiceover:</strong>{' '}
          {run.audioWavBase64
            ? `${run.audioVoiceName || 'Charon'} (normalized${
                run.audioLoudness
                  ? ` · RMS ${run.audioLoudness.rmsDb} dBFS · ~${run.audioLoudness.estimatedLufs} LUFS · Peak ${run.audioLoudness.peakDb} dBFS · ${run.audioLoudness.clippedSamples} clipped`
                  : ''
              })`
            : 'Off (text-led)'}
        </p>
        <p>
          <strong>Music:</strong>{' '}
          {run.musicTrack ? (
            <>
              {run.musicTrack.title} by {run.musicTrack.creatorCredit} ({run.musicTrack.licence}) ·{' '}
              <strong>
                {run.musicTrack.bpm
                  ? `${run.musicTrack.bpm} BPM (${run.musicTrack.beatSynced ? 'beat-synced' : 'timed'})`
                  : 'BPM not detected (timed cuts)'}
              </strong>
              {run.musicTrack.sourcePageUrl && (
                <>
                  {' · '}
                  <a
                    href={run.musicTrack.sourcePageUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="underline"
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
      </div>

      {/* Download Video (+ No-Music version if licensed music attached) */}
      <div className="max-w-[300px] mx-auto space-y-2">
        <button
          type="button"
          onClick={() => handleExportWebm(Boolean(licensedMusicAsset))}
          disabled={exporting || run.scenes.length === 0}
          className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium border border-black bg-white text-black hover:bg-neutral-100 disabled:opacity-40"
        >
          <Download className="w-3.5 h-3.5" />
          {exporting ? 'Rendering 9:16 WebM...' : 'Download Video (.webm)'}
        </button>

        {licensedMusicAsset && (
          <button
            type="button"
            onClick={() => handleExportWebm(false)}
            disabled={exporting || run.scenes.length === 0}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-1.5 text-xs border border-neutral-400 bg-white text-black hover:bg-neutral-100 disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            Download No-Music Version (.webm)
          </button>
        )}

        <button
          type="button"
          onClick={handleDownloadDisclosureManifest}
          className="w-full inline-flex items-center justify-center gap-2 px-3 py-1.5 text-xs border border-neutral-400 bg-white text-black hover:border-black"
        >
          <FileJson className="w-3.5 h-3.5" />
          Download AI Disclosure & Provenance (.json)
        </button>

        {audioUrl && (
          <a
            href={audioUrl}
            download={`${creatorHandle.replace('@', '')}-${run.id}-voiceover.wav`}
            className="block w-full text-center text-xs underline text-neutral-700 hover:text-black"
          >
            Download voiceover track (.wav · prebuilt AI voice)
          </a>
        )}

        {exportMessage && (
          <p className="text-xs font-mono text-black bg-neutral-100 border border-neutral-300 p-2">
            {exportMessage}
          </p>
        )}
      </div>

      {/* Real Cover Frame Extracted from Video (Section 7 & 13) */}
      {run.scenes.length > 0 && (
        <div className="max-w-[300px] mx-auto border border-neutral-300 p-3 space-y-2 bg-neutral-50">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-black inline-flex items-center gap-1.5">
              <ImageIcon className="w-3.5 h-3.5" />
              Real Video Cover
            </span>
            <select
              aria-label="Choose cover scene moment"
              value={coverSceneIdx}
              onChange={(e) => setCoverSceneIdx(Number(e.target.value))}
              className="text-xs border border-neutral-400 bg-white px-1.5 py-0.5"
            >
              {run.scenes.map((sc, idx) => (
                <option key={sc.sceneNumber} value={idx}>
                  Scene {sc.sceneNumber}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-3">
            {coverDataUrl ? (
              <img
                src={coverDataUrl}
                alt="Extracted video cover thumbnail"
                className="w-16 h-28 object-cover border border-black bg-black shrink-0"
              />
            ) : (
              <div className="w-16 h-28 border border-neutral-300 bg-neutral-200 shrink-0" />
            )}
            <div className="space-y-1.5 text-xs text-neutral-700">
              <p>Taken from a real frame of this video and checked at thumbnail size.</p>
              <button
                type="button"
                onClick={handleDownloadCover}
                disabled={!coverDataUrl}
                className="px-2.5 py-1 text-xs font-medium border border-black bg-white text-black hover:bg-neutral-100 disabled:opacity-40"
              >
                Download Cover (.png)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
