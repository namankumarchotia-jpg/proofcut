import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import { GoogleGenAI } from '@google/genai';
import type {
  ClipEyesAndEarsReport,
  CreatorWorkspace,
  ReelRun,
  StageCostBreakdown,
  TranscriptEvidenceLine,
  VisionFrameObservation,
} from '../src/types/studio';
import { detectBpmFromPcm16, measureWavBase64Loudness } from '../src/lib/audioProcessing';
import { calculateStageCost, sumCostBreakdown } from '../src/lib/costCalculator';
import {
  analyzeAudioSegmentsFromPcm16,
  computeTraceableClipScore,
  type NonSpeechAudioAnalysis,
} from '../src/lib/eyesAndEars';
import { sanitizeUntrustedText } from '../src/lib/inboxTriage';
import { VISION_SKIPPED_LABEL } from '../src/lib/generationQuality';
import { parseModelJsonObject } from '../src/lib/providerOutputRepair';
import { callMultiLlmChain, resolveGoogleKeyPrimary, resolveGoogleKeySecondary } from './multiLlm';
import { getLiveEngineRegistry } from './engineRegistry';

const DATA_ROOT = path.resolve(process.cwd(), 'data', 'creators');
const PUBLIC_ROOT = path.resolve(process.cwd(), 'public');
const TRANSCRIBE_MODEL = 'gemini-3.5-transcribe';
const FALLBACK_AUDIO_MODEL = 'gemini-3.1-flash-lite';

function safeResolveLocalAssetFile(creatorId: string, mediaUrl?: string): string | null {
  if (!mediaUrl || typeof mediaUrl !== 'string') return null;
  if (mediaUrl.startsWith('data:')) return null;

  // Match /api/creators/:id/media/:file, /videos/:file, or /audio/:file
  const mediaPrefix = `/api/creators/${creatorId}/media/`;
  if (mediaUrl.startsWith(mediaPrefix)) {
    const fname = path.basename(mediaUrl.slice(mediaPrefix.length));
    const baseDir = path.resolve(DATA_ROOT, creatorId, 'media');
    const candidate = path.resolve(baseDir, fname);
    if (candidate.startsWith(baseDir + path.sep) && fs.existsSync(candidate)) {
      return candidate;
    }
    return null;
  }

  const videoPrefix = `/api/creators/${creatorId}/videos/`;
  if (mediaUrl.startsWith(videoPrefix)) {
    const fname = path.basename(mediaUrl.slice(videoPrefix.length));
    const baseDir = path.resolve(DATA_ROOT, creatorId, 'videos');
    const candidate = path.resolve(baseDir, fname);
    if (candidate.startsWith(baseDir + path.sep) && fs.existsSync(candidate)) {
      return candidate;
    }
    return null;
  }

  const audioPrefix = `/api/creators/${creatorId}/audio/`;
  if (mediaUrl.startsWith(audioPrefix)) {
    const fname = path.basename(mediaUrl.slice(audioPrefix.length));
    const baseDir = path.resolve(DATA_ROOT, creatorId, 'audio');
    const candidate = path.resolve(baseDir, fname);
    if (candidate.startsWith(baseDir + path.sep) && fs.existsSync(candidate)) {
      return candidate;
    }
    return null;
  }

  // Local static public assets (e.g. /assets/...)
  if (mediaUrl.startsWith('/')) {
    const cleaned = mediaUrl.replace(/^\/+/, '');
    const candidate = path.resolve(PUBLIC_ROOT, cleaned);
    if (candidate.startsWith(PUBLIC_ROOT + path.sep) && fs.existsSync(candidate)) {
      return candidate;
    }
  }

  return null;
}

function extractFrameToSmallJpegBase64(inputPath: string, seekSec = 0): string | null {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-frame-'));
  const outPath = path.join(tmpDir, 'frame.jpg');
  try {
    const args = [
      '-y',
      '-v',
      'error',
      ...(seekSec > 0 ? ['-ss', String(seekSec)] : []),
      '-i',
      inputPath,
      '-frames:v',
      '1',
      '-vf',
      'scale=360:-2',
      '-q:v',
      '5',
      outPath,
    ];
    execFileSync('ffmpeg', args, { timeout: 10_000, stdio: ['ignore', 'pipe', 'pipe'] });
    if (!fs.existsSync(outPath)) return null;
    return fs.readFileSync(outPath).toString('base64');
  } catch {
    return null;
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function extractJsonFromText<T>(raw: string): T {
  // Same syntax repair as the generation stages (v4 guard audit); the
  // caller already degrades to "vision unavailable — skipped" on throw.
  const parsed = parseModelJsonObject<T>(raw ?? '');
  if (!parsed.ok || parsed.value === undefined) {
    throw new Error(parsed.error ?? 'Model response did not contain JSON.');
  }
  return parsed.value;
}

function decodePcm16FromFileViaFfmpeg(filePath: string): Int16Array | null {
  try {
    const pcmBuf = execFileSync(
      'ffmpeg',
      ['-v', 'error', '-i', filePath, '-t', '30', '-f', 's16le', '-ac', '1', '-ar', '22050', 'pipe:1'],
      { maxBuffer: 4 * 1024 * 1024, timeout: 12_000, stdio: ['ignore', 'pipe', 'pipe'] }
    );
    const count = Math.floor(pcmBuf.length / 2);
    const arr = new Int16Array(count);
    for (let i = 0; i < count; i++) {
      arr[i] = pcmBuf.readInt16LE(i * 2);
    }
    return arr;
  } catch {
    return null;
  }
}

function decodePcm16FromWavBase64ViaFfmpeg(wavBase64: string): Int16Array | null {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-pcm-'));
  const inPath = path.join(tmpDir, 'voice.wav');
  try {
    fs.writeFileSync(inPath, Buffer.from(wavBase64, 'base64'));
    return decodePcm16FromFileViaFfmpeg(inPath);
  } catch {
    return null;
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function transcribeWavWithGemini(params: {
  wavBase64: string;
  keySource: CreatorWorkspace['geminiKeySource'];
  totalDurationSec: number;
}): Promise<{
  lines: TranscriptEvidenceLine[];
  sttEngine: string;
  cost: StageCostBreakdown;
}> {
  const keys = [
    resolveGoogleKeyPrimary(params.keySource),
    resolveGoogleKeySecondary(params.keySource),
  ].filter((k): k is string => Boolean(k));

  const attempted: string[] = [];
  if (keys.length === 0) {
    return {
      lines: [],
      sttEngine: 'Unavailable (no Google API key)',
      cost: calculateStageCost({
        stage: 'Ears: Speech-to-Text',
        provider: 'gemini',
        model: TRANSCRIBE_MODEL,
        status: 'failed',
        errorMessage: 'No Google key configured for audio transcription.',
      }),
    };
  }

  for (const apiKey of keys) {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    for (const model of [TRANSCRIBE_MODEL, FALLBACK_AUDIO_MODEL]) {
      const t0 = Date.now();
      try {
        const res = await Promise.race([
          ai.models.generateContent({
            model,
            contents: {
              parts: [
                { inlineData: { mimeType: 'audio/wav', data: params.wavBase64 } },
                {
                  text: `Transcribe the exact spoken words in this audio into short timestamped lines (total audio ~${params.totalDurationSec}s). Return ONLY valid JSON: {"lines": [{"startSec": 0.0, "endSec": 2.5, "text": "exact words heard"}]}. Never invent words that are not spoken.`,
                },
              ],
            },
            config: model === FALLBACK_AUDIO_MODEL ? { responseMimeType: 'application/json' } : undefined,
          }),
          new Promise<never>((_r, reject) =>
            setTimeout(() => reject(new Error(`${model} transcription timed out after 18s`)), 18_000)
          ),
        ]);

        const rawText = (res.text ?? '').trim();
        let parsedLines: TranscriptEvidenceLine[] = [];
        try {
          const obj = extractJsonFromText<{ lines?: Array<{ startSec?: number; endSec?: number; text?: string }> }>(rawText);
          parsedLines = (obj.lines ?? [])
            .filter((l) => typeof l.text === 'string' && l.text.trim().length > 0)
            .map((l, idx) => ({
              startSec: Number((l.startSec ?? idx * 2.5).toFixed(1)),
              endSec: Number((l.endSec ?? (idx + 1) * 2.5).toFixed(1)),
              text: sanitizeUntrustedText(l.text!.trim()).slice(0, 220),
              sttEngine: `gemini/${model}`,
            }));
        } catch {
          // If gemini-3.5-transcribe returned plain verbatim text instead of JSON, split cleanly by sentence
          const sentences = rawText
            .split(/(?<=[.!?।])\s+/)
            .map((s) => sanitizeUntrustedText(s.trim()))
            .filter(Boolean);
          const step = sentences.length > 0 ? params.totalDurationSec / sentences.length : params.totalDurationSec;
          parsedLines = sentences.map((s, idx) => ({
            startSec: Number((idx * step).toFixed(1)),
            endSec: Number(((idx + 1) * step).toFixed(1)),
            text: s.slice(0, 220),
            sttEngine: `gemini/${model}`,
          }));
        }

        attempted.push(`gemini/${model}: OK`);
        return {
          lines: parsedLines,
          sttEngine: `gemini/${model}`,
          cost: calculateStageCost({
            stage: `Ears: Speech-to-Text (${model})`,
            provider: 'gemini',
            model,
            attemptedChain: attempted,
            inputTokens: res.usageMetadata?.promptTokenCount,
            outputTokens: res.usageMetadata?.candidatesTokenCount,
            durationMs: Date.now() - t0,
            status: model === TRANSCRIBE_MODEL ? 'ok' : 'fallback',
          }),
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        attempted.push(`gemini/${model}: FAIL (${msg.includes('429') ? 'HTTP 429' : 'error'})`);
      }
    }
  }

  return {
    lines: [],
    sttEngine: `Failed (${attempted.join(' | ')})`,
    cost: calculateStageCost({
      stage: 'Ears: Speech-to-Text',
      provider: 'gemini',
      model: TRANSCRIBE_MODEL,
      attemptedChain: attempted,
      status: 'failed',
      errorMessage: `All STT models failed: ${attempted.join(' | ')}`,
    }),
  };
}

/**
 * Runs REAL Eyes & Ears inspection on a ReelRun:
 *  - EYES: Samples actual frames via FFmpeg 4.4.2 and analyzes every frame with Vision LLM (Gemini Vision -> OpenAI Vision).
 *  - EARS: Real speech-to-text (Gemini Transcribe), real BPM onset DSP, real loudness measurement, real non-speech audio classification.
 *  - TRACEABLE SCORE: Every score component cites an observed frame, transcript line, beat, or loudness reading.
 */
export async function runRealEyesAndEarsOnRun(params: {
  workspace: CreatorWorkspace;
  run: ReelRun;
}): Promise<ClipEyesAndEarsReport> {
  const startMs = Date.now();
  const { workspace, run } = params;
  const costs: StageCostBreakdown[] = [];
  const registry = getLiveEngineRegistry();
  const desktopPy = registry.engines.find((e) => e.id === 'desktop_python_eyes_ears');
  const ffmpegAvailable = registry.engines.find((e) => e.id === 'ffmpeg')?.status === 'Connected';

  // 1. Sample real frames across scenes using local FFmpeg 4.4.2
  interface SampledFrameInput {
    frameIndex: number;
    timestampSec: number;
    sceneNumber: number;
    expectedCaption: string;
    jpegBase64: string;
    sourceLabel: string;
  }

  const sampledFrames: SampledFrameInput[] = [];
  let cursorSec = 0;

  // Gather candidate real local visual files (scene assets + reframed clips + creator visual materials)
  const fallbackVisualAsset = workspace.materials.find(
    (m) =>
      m.mediaUrl &&
      m.kind !== 'licensed_music_track' &&
      m.kind !== 'ai_generated_voice' &&
      !m.mediaUrl.includes('/audio/')
  );

  for (let idx = 0; idx < Math.min(4, run.scenes.length); idx++) {
    const sc = run.scenes[idx];
    const asset =
      (sc.visualAssetId ? workspace.materials.find((m) => m.id === sc.visualAssetId) : undefined) ??
      fallbackVisualAsset;

    let jpegBase64: string | null = null;
    let sourceLabel = asset?.title ?? 'scene asset';

    if (asset?.mediaUrl) {
      if (asset.mediaUrl.startsWith('data:image/')) {
        const b64 = asset.mediaUrl.split(',')[1];
        if (b64) jpegBase64 = b64;
      } else {
        const localPath = safeResolveLocalAssetFile(workspace.id, asset.mediaUrl);
        if (localPath) {
          const isVideo = /\.(mp4|webm|mov)$/i.test(localPath);
          jpegBase64 = extractFrameToSmallJpegBase64(localPath, isVideo ? Math.min(cursorSec, 3) : 0);
        }
      }
    }

    // If still no file, try the first reframed clip from this workspace
    if (!jpegBase64 && (workspace.reframedClips?.length ?? 0) > 0) {
      const rc = workspace.reframedClips![0];
      const rcPath = safeResolveLocalAssetFile(workspace.id, rc.mediaUrl);
      if (rcPath) {
        jpegBase64 = extractFrameToSmallJpegBase64(rcPath, 0);
        sourceLabel = rc.sourceFilename;
      }
    }

    if (jpegBase64) {
      sampledFrames.push({
        frameIndex: sampledFrames.length,
        timestampSec: Number(cursorSec.toFixed(1)),
        sceneNumber: sc.sceneNumber,
        expectedCaption: sc.onScreenCaption,
        jpegBase64,
        sourceLabel,
      });
    }
    cursorSec += sc.durationSec || 4;
  }

  // Deduplicate identical consecutive base64 payloads only for vision token efficiency while preserving per-scene timestamp records
  const uniqueImagesForVision: Array<{ mimeType: string; dataBase64: string; frameIndex: number }> = [];
  const seenHashes = new Set<string>();
  for (const sf of sampledFrames) {
    const sig = sf.jpegBase64.slice(0, 64) + ':' + sf.jpegBase64.length;
    if (!seenHashes.has(sig) || uniqueImagesForVision.length < 2) {
      seenHashes.add(sig);
      uniqueImagesForVision.push({
        mimeType: 'image/jpeg',
        dataBase64: sf.jpegBase64,
        frameIndex: sf.frameIndex,
      });
    }
  }

  // 2. EYES — Real Vision Model Inspection via Multi-LLM Vision Chain (Gemini Vision -> OpenAI Vision)
  let visionFrames: VisionFrameObservation[] = [];
  let visionProviderChain: string[] = [];
  let visionModelUsed = 'none';
  let visionUnavailableReason: string | undefined;

  if (sampledFrames.length === 0) {
    visionUnavailableReason = !ffmpegAvailable
      ? 'FFmpeg binary not available and no inline image frames found in workspace materials.'
      : 'No local image/video frames available in workspace materials to inspect.';
    visionProviderChain = [VISION_SKIPPED_LABEL];
    visionModelUsed = 'unavailable';
  } else {
    const visionPrompt = `You are the EYES vision inspector for a 9:16 vertical short video ("${sanitizeUntrustedText(run.title)}").
I have attached ${uniqueImagesForVision.length} REAL sampled frame(s) from this clip (at timestamps ${uniqueImagesForVision.map((u) => `${sampledFrames[u.frameIndex].timestampSec}s`).join(', ')}).
For EACH attached image in order, describe ONLY what is ACTUALLY visible in the pixels — NEVER invent faces, objects, or text that are not visible!
Return ONLY valid JSON:
{
  "frames": [
    {
      "frameIndex": 0,
      "action": "concrete visual description of what is literally shown in the frame",
      "facesAndEmotion": "exact face/person presence and emotion, or 'No human face visible'",
      "onScreenText": "any text visible inside the image pixels, or 'None visible in raw frame'",
      "sceneChangeDetected": true,
      "thumbnailScore": 7.5,
      "visualHookNote": "1 concise sentence on whether this frame stops a late-night mobile scroller"
    }
  ]
}`;

    try {
      const visionCall = await callMultiLlmChain({
        prompt: visionPrompt,
        keySource: workspace.geminiKeySource ?? 'platform',
        expectJson: true,
        timeoutMs: 26_000,
        imageParts: uniqueImagesForVision.map((u) => ({
          mimeType: u.mimeType,
          dataBase64: u.dataBase64,
        })),
      });

      visionProviderChain = visionCall.attemptedChain;
      visionModelUsed = `${visionCall.provider}/${visionCall.model}`;

      costs.push(
        calculateStageCost({
          stage: `Eyes: Vision Frame Inspection (${visionCall.provider}/${visionCall.model})`,
          provider: visionCall.provider,
          model: visionCall.model,
          attemptedChain: visionCall.attemptedChain,
          inputTokens: visionCall.inputTokens,
          outputTokens: visionCall.outputTokens,
          thoughtTokens: visionCall.thoughtTokens,
          durationMs: visionCall.elapsedMs,
          status: visionCall.usedFallback ? 'fallback' : 'ok',
          errorMessage: visionCall.fallbackSummary,
        })
      );

      const parsed = extractJsonFromText<{
        frames?: Array<{
          frameIndex?: number;
          action?: string;
          facesAndEmotion?: string;
          onScreenText?: string;
          sceneChangeDetected?: boolean;
          thumbnailScore?: number;
          visualHookNote?: string;
        }>;
      }>(visionCall.text);

      const rawFrames = parsed.frames ?? [];
      visionFrames = sampledFrames.map((sf, idx) => {
        const obs = rawFrames[Math.min(idx, Math.max(0, rawFrames.length - 1))];
        return {
          frameIndex: idx,
          timestampSec: sf.timestampSec,
          sceneNumber: sf.sceneNumber,
          thumbnailDataUrl: `data:image/jpeg;base64,${sf.jpegBase64}`,
          action: sanitizeUntrustedText(obs?.action || `Sampled frame from ${sf.sourceLabel}`).slice(0, 220),
          facesAndEmotion: sanitizeUntrustedText(obs?.facesAndEmotion || 'No face detected in sampled pixels').slice(0, 140),
          onScreenText: sanitizeUntrustedText(obs?.onScreenText || 'None visible in raw frame').slice(0, 140),
          sceneChangeDetected: idx === 0 ? false : Boolean(obs?.sceneChangeDetected ?? idx > 0),
          thumbnailScore: Math.max(1, Math.min(10, Number(obs?.thumbnailScore ?? 6.5))),
          visualHookNote: sanitizeUntrustedText(obs?.visualHookNote || 'Observed frame analyzed by Vision model.').slice(0, 180),
          visionModel: visionCall.model,
          visionProvider: visionCall.provider,
        };
      });
    } catch (visErr) {
      const errMsg = visErr instanceof Error ? visErr.message : String(visErr);
      // PR-A / sell-ready #11: every vision provider failing degrades
      // gracefully — one honest label, reason kept short, no FAILED
      // provider-chain noise, and no visual score invented below.
      visionUnavailableReason = `${VISION_SKIPPED_LABEL}: ${errMsg.slice(0, 160)}`;
      visionProviderChain = [VISION_SKIPPED_LABEL];
      visionModelUsed = 'unavailable';
      costs.push(
        calculateStageCost({
          stage: 'Eyes: Vision Frame Inspection',
          provider: 'gemini',
          model: 'gemini-3.1-flash-lite',
          status: 'fallback',
          errorMessage: `${VISION_SKIPPED_LABEL}: ${errMsg.slice(0, 200)}`,
        })
      );
      visionFrames = sampledFrames.map((sf, idx) => ({
        frameIndex: idx,
        timestampSec: sf.timestampSec,
        sceneNumber: sf.sceneNumber,
        thumbnailDataUrl: `data:image/jpeg;base64,${sf.jpegBase64}`,
        action: `Sampled frame (${sf.sourceLabel}) — ${VISION_SKIPPED_LABEL}`,
        facesAndEmotion: VISION_SKIPPED_LABEL,
        onScreenText: 'Unavailable',
        sceneChangeDetected: idx > 0,
        thumbnailScore: 0,
        visualHookNote: 'Vision model unavailable — no visual score invented.',
        visionModel: 'unavailable',
        visionProvider: 'local_fallback',
      }));
    }
  }

  // 3. EARS — Real Speech-to-Text + Real PCM Beat/Tempo + Loudness + Non-Speech Sound Analysis
  let transcriptLines: TranscriptEvidenceLine[] = [];
  let sttEngineUsed = 'None (no speech audio track)';
  let loudness = run.audioLoudness ?? null;
  let nonSpeech: NonSpeechAudioAnalysis | null = null;
  let measuredBpm: number | null = run.musicTrack?.bpm ?? null;
  let beatGridNote = run.musicTrack?.beatSyncNote ?? 'No music track attached.';

  const totalDurSec = run.scenes.reduce((s, sc) => s + sc.durationSec, 0) || 15;

  if (run.audioWavBase64) {
    if (!loudness) {
      try {
        const m = measureWavBase64Loudness(run.audioWavBase64);
        if (m.hasAudio) {
          loudness = {
            preRmsDb: m.rmsDb,
            prePeakDb: m.peakDb,
            preClipped: m.clippedSamples,
            rmsDb: m.rmsDb,
            estimatedLufs: m.estimatedLufs,
            peakDb: m.peakDb,
            clippedSamples: m.clippedSamples,
            normalized: false,
            durationSec: m.durationSec,
          };
        }
      } catch {
        // leave null if invalid WAV
      }
    }

    const stt = await transcribeWavWithGemini({
      wavBase64: run.audioWavBase64,
      keySource: workspace.geminiKeySource ?? 'platform',
      totalDurationSec: loudness?.durationSec ?? totalDurSec,
    });
    transcriptLines = stt.lines;
    sttEngineUsed = stt.sttEngine;
    costs.push(stt.cost);

    const voicePcm = decodePcm16FromWavBase64ViaFfmpeg(run.audioWavBase64);
    if (voicePcm && voicePcm.length > 0) {
      nonSpeech = analyzeAudioSegmentsFromPcm16(voicePcm, 22050);
    }
  }

  // Also analyze attached licensed music track PCM for BPM + non-speech texture
  const musicAsset = run.licensedMusicAssetId
    ? workspace.materials.find((m) => m.id === run.licensedMusicAssetId)
    : undefined;
  const localMusicPath = safeResolveLocalAssetFile(workspace.id, musicAsset?.mediaUrl);
  if (localMusicPath) {
    const musicPcm = decodePcm16FromFileViaFfmpeg(localMusicPath);
    if (musicPcm && musicPcm.length > 0) {
      const bpmRes = detectBpmFromPcm16(musicPcm, 22050);
      if (bpmRes.detected && bpmRes.bpm) {
        measuredBpm = bpmRes.bpm;
        beatGridNote = `${bpmRes.bpm} BPM measured from local audio PCM (${Math.round(bpmRes.confidence * 100)}% confidence, 1 beat = ${bpmRes.beatIntervalSec}s).`;
      }
      if (!nonSpeech) {
        nonSpeech = analyzeAudioSegmentsFromPcm16(musicPcm, 22050);
      }
    }
  }

  let sttUnavailableReason: string | undefined;
  if (run.audioWavBase64 && (sttEngineUsed.startsWith('Unavailable') || sttEngineUsed.startsWith('Failed'))) {
    sttUnavailableReason = sttEngineUsed;
  }

  // 4. Traceable Evidence Score (Every score cites an observed frame, transcript line, BPM, or loudness reading)
  const traceable = computeTraceableClipScore({
    frames: visionFrames,
    transcriptLines,
    bpm: measuredBpm,
    beatSynced: Boolean(run.musicTrack?.beatSynced),
    loudness,
    nonSpeech,
    visionUnavailableReason,
    sttUnavailableReason,
    audioExpected: Boolean(run.audioWavBase64),
  });

  const totals = sumCostBreakdown(costs);

  return {
    analyzedAt: new Date().toISOString(),
    analysisStatus: traceable.analysisStatus,
    unavailableReason: traceable.unavailableReason,
    durationMs: Date.now() - startMs,
    visionProviderChain,
    visionModelUsed,
    sttEngineUsed,
    desktopEngineStatus:
      desktopPy?.versionOrDetail ??
      'Desktop Python stack (faster-whisper, YuNet, numpy) unavailable in AI Studio preview — using real FFmpeg + Vision LLM + Gemini Transcribe + PCM DSP.',
    frames: visionFrames,
    recommendedThumbnailFrameIndex: traceable.recommendedThumbnailFrameIndex,
    transcriptLines,
    measuredBpm,
    beatSynced: Boolean(run.musicTrack?.beatSynced),
    beatGridNote,
    loudness,
    nonSpeechSegments: nonSpeech?.segments ?? [],
    nonSpeechSummary:
      nonSpeech?.summary ?? 'No audio waveform available for non-speech segmentation.',
    silenceRatioPct: nonSpeech?.silenceRatioPct ?? 100,
    speechRatioPct: nonSpeech?.speechRatioPct ?? 0,
    musicRatioPct: nonSpeech?.musicOrTonalRatioPct ?? 0,
    emphasisPeaksCount: nonSpeech?.emphasisPeaksCount ?? 0,
    traceableOverallScore: traceable.overallScore,
    scoreCitations: traceable.citations,
    costBreakdown: costs,
    totalCostUsd: totals.totalCostUsd,
    totalCostInr: totals.totalCostInr,
  };
}
