import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import { createHash } from 'crypto';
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
import { VISION_SKIPPED_LABEL } from '../src/lib/generationQuality';
import { parseModelJsonObject } from '../src/lib/providerOutputRepair';
import { callMultiLlmChain, type GeminiClientFactory } from './multiLlm';
import { transcribeWavWithEarsLane, type SttEarsClient, type SttQuotaReserve } from './sttEars';
import { sanitizeEarsWordMarks, type EarsWordMark } from '../src/lib/ttsEarsHarness';
import { computeVoiceDeliveryFeatures } from '../src/lib/voiceDelivery';
import { getLiveEngineRegistry } from './engineRegistry';
import { EYES_EARS_CAP_MS } from './jobDeadline';
import { screenedOwnerText } from './ownerTextScreen';

const DATA_ROOT = path.resolve(process.cwd(), 'data', 'creators');
const PUBLIC_ROOT = path.resolve(process.cwd(), 'public');
/** Batch 89 (batch88 hunt #2): frame/audio bounds. */
export const MAX_EYES_FRAME_BYTES = 2_000_000;
export const MAX_EYES_WAV_BASE64_CHARS = 16_000_000;

export function isSafeEyesCreatorId(creatorId: unknown): creatorId is string {
  return typeof creatorId === 'string' && creatorId.length <= 120
    && /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(creatorId)
    && !creatorId.includes('..');
}
const EYES_INVISIBLE =
  /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb]/u;
function confinedRealFile(baseDir: string, candidate: string): string | null {
  try {
    if (!fs.existsSync(baseDir) || !fs.existsSync(candidate)) return null;
    const base = fs.realpathSync(baseDir);
    const real = fs.realpathSync(candidate);
    // Symlinks escaping the creator/public root never resolve.
    if (!real.startsWith(base + path.sep)) return null;
    return fs.statSync(real).isFile() ? real : null;
  } catch { return null; }
}

export function safeResolveLocalAssetFile(
  creatorId: string, mediaUrl?: string,
): string | null {
  if (!isSafeEyesCreatorId(creatorId)) return null;
  if (!mediaUrl || typeof mediaUrl !== 'string'
    || mediaUrl.length > 500 || EYES_INVISIBLE.test(mediaUrl)) return null;
  if (mediaUrl.startsWith('data:')) return null;

  for (const subDir of ['media', 'videos', 'audio'] as const) {
    const prefix = `/api/creators/${creatorId}/${subDir}/`;
    if (mediaUrl.startsWith(prefix)) {
      const rest = mediaUrl.slice(prefix.length);
      // Exact one filename segment; never basename-launder traversal.
      if (!rest || /[/\\%]/.test(rest) || rest === '.' || rest === '..') {
        return null;
      }
      const baseDir = path.resolve(DATA_ROOT, creatorId, subDir);
      return confinedRealFile(baseDir, path.resolve(baseDir, rest));
    }
  }

  if (mediaUrl.startsWith('/')) {
    if (/\\|%/.test(mediaUrl)) return null;
    const segments = mediaUrl.replace(/^\/+/, '').split('/');
    if (segments.some((seg) => seg === '..' || seg === '.' || seg === '')) {
      return null;
    }
    return confinedRealFile(
      PUBLIC_ROOT, path.resolve(PUBLIC_ROOT, ...segments));
  }
  return null;
}

/**
 * Batch 89: an inline data:image frame reaches the vision
 * provider only when bounded, strictly base64, and content-
 * sniffed (magic + structural tail) as its declared mime.
 * Anything else is unmeasured — never sent unsniffed/unbounded.
 */
export function screenedDataImageFrame(
  mediaUrl: unknown,
): { mimeType: string; dataBase64: string } | null {
  if (typeof mediaUrl !== 'string'
    || mediaUrl.length > Math.ceil(MAX_EYES_FRAME_BYTES * 1.4) + 64) {
    return null;
  }
  const m = /^data:image\/(jpeg|jpg|png|webp|gif);base64,([A-Za-z0-9+/]+={0,2})$/
    .exec(mediaUrl);
  if (!m) return null;
  let buf: Buffer;
  try { buf = Buffer.from(m[2], 'base64'); } catch { return null; }
  if (buf.length < 512 || buf.length > MAX_EYES_FRAME_BYTES
    || buf.toString('base64').replace(/=+$/, '')
      !== m[2].replace(/=+$/, '')) return null;
  const mime = m[1] === 'jpg' ? 'jpeg' : m[1];
  const sniffed = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff
      && buf[buf.length - 2] === 0xff && buf[buf.length - 1] === 0xd9
    ? 'jpeg'
    : buf[0] === 0x89 && buf.toString('ascii', 1, 4) === 'PNG'
      && buf.toString('ascii', buf.length - 8, buf.length - 4) === 'IEND'
    ? 'png'
    : buf.toString('ascii', 0, 4) === 'RIFF'
      && buf.toString('ascii', 8, 12) === 'WEBP'
      && buf.readUInt32LE(4) === buf.length - 8
    ? 'webp'
    : /^GIF8[79]a$/.test(buf.toString('ascii', 0, 6))
      && buf[buf.length - 1] === 0x3b
    ? 'gif' : null;
  return sniffed === mime
    ? { mimeType: `image/${mime}`, dataBase64: buf.toString('base64') }
    : null;
}

/** Finite stage budget: NaN/Infinity read as the bounded cap,
 * never as NaN/Infinity caps downstream. */
export function boundedEyesBudgetMs(budgetMs: unknown): number {
  if (budgetMs === undefined || budgetMs === null) return EYES_EARS_CAP_MS;
  if (typeof budgetMs !== 'number' || !Number.isFinite(budgetMs)) {
    return EYES_EARS_CAP_MS;
  }
  return Math.max(0, Math.min(EYES_EARS_CAP_MS, Math.floor(budgetMs)));
}

function extractFrameToSmallJpegBase64(inputPath: string, seekSec = 0, timeoutMs = 10_000): string | null {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-frame-'));
  const outPath = path.join(tmpDir, 'frame.jpg');
  try {
    const args = [
      '-y',
      '-v',
      'error',
      ...(Number.isFinite(seekSec) && seekSec > 0
        ? ['-ss', String(Math.min(3600, seekSec))] : []),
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
    execFileSync('ffmpeg', args, {
      timeout: Number.isFinite(timeoutMs)
        ? Math.max(500, Math.min(10_000, timeoutMs)) : 10_000,
      maxBuffer: 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'],
    });
    if (!fs.existsSync(outPath)) return null;
    const buf = fs.readFileSync(outPath);
    // Bounded + sniffed before any vision-provider send.
    if (buf.length < 512 || buf.length > MAX_EYES_FRAME_BYTES
      || buf[0] !== 0xff || buf[1] !== 0xd8
      || buf[buf.length - 2] !== 0xff || buf[buf.length - 1] !== 0xd9) {
      return null;
    }
    return buf.toString('base64');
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

function decodePcm16FromFileViaFfmpeg(filePath: string, timeoutMs = 12_000): Int16Array | null {
  try {
    const pcmBuf = execFileSync(
      'ffmpeg',
      ['-v', 'error', '-i', filePath, '-t', '30', '-f', 's16le', '-ac', '1', '-ar', '22050', 'pipe:1'],
      { maxBuffer: 4 * 1024 * 1024, timeout: Number.isFinite(timeoutMs)
        ? Math.max(500, Math.min(12_000, timeoutMs)) : 12_000, stdio: ['ignore', 'pipe', 'pipe'] }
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

function decodePcm16FromWavBase64ViaFfmpeg(wavBase64: string, timeoutMs = 12_000): Int16Array | null {
  if (typeof wavBase64 !== 'string'
    || wavBase64.length > MAX_EYES_WAV_BASE64_CHARS) return null;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-pcm-'));
  const inPath = path.join(tmpDir, 'voice.wav');
  try {
    fs.writeFileSync(inPath, Buffer.from(wavBase64, 'base64'));
    return decodePcm16FromFileViaFfmpeg(inPath, timeoutMs);
  } catch {
    return null;
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

/**
 * Runs REAL Eyes & Ears inspection on a ReelRun:
 *  - EYES: Samples actual frames via FFmpeg 4.4.2 and analyzes every frame with Vision LLM (Gemini Vision -> OpenAI Vision).
 *  - EARS: Real speech-to-text (Gemini audio understanding (gemini-3.5-flash)), real BPM onset DSP, real loudness measurement, real non-speech audio classification.
 *  - TRACEABLE SCORE: Every score component cites an observed frame, transcript line, beat, or loudness reading.
 */
export async function runRealEyesAndEarsOnRun(params: {
  workspace: CreatorWorkspace;
  run: ReelRun;
  /**
   * Batch 12D whole-stage cap (frame extraction + vision chain +
   * STT lane + PCM decodes, one clock). Default EYES_EARS_CAP_MS
   * (90s); the pipeline shrinks it against the job deadline.
   * Before this the stage stacked 4x10s frames + 52s vision chain
   * + 45/30s STT attempts + 2x12s PCM decodes (~170s worst case).
   * Allocation inside the cap: frames share a <=10s slice with
   * vision/STT reserves held back, vision gets min(30s, remaining
   * minus STT+PCM reserves), STT gets min(45s, remaining minus PCM
   * reserve) — inside that 45s lane cap STT chunks audio <=12s
   * (flash-lite primary 18s/chunk, 3.5-flash fallback 15s/chunk,
   * 19 Dec fix) so one hang cannot eat the whole lane. Exhaustion
   * degrades to the existing honest
   * unavailable labels — no score is invented.
   */
  budgetMs?: number;
  /**
   * Batch 17: quota reservation per STT provider attempt (pipeline
   * wires the shared budget's stt lane). Denial = no STT call,
   * ears-unavailable disclosed; the cap binds retries too.
   */
  reserveSttAttempt?: SttQuotaReserve;
  /**
   * Batch 18: quota reservation per EYES vision provider attempt
   * (pipeline wires the shared budget's vision lane). Denial = no
   * vision call at all (capped enhancer lane — denial does not fall
   * through to a paid OpenAI vision call), disclosed in
   * visionProviderChain. Default: the multi-LLM chain's own vision
   * lane reservation, so direct callers are budgeted too.
   */
  reserveVisionAttempt?: (attempt: number) => { allowed: boolean; disclosure: string };
  /** Test seam: mocked STT client (no quota spend, no network). */
  sttClientFactory?: (apiKey: string) => SttEarsClient;
  /** Test seam: mocked vision client (frames asserted, no network). */
  visionClientFactory?: GeminiClientFactory;
  /**
   * Per-seat vision attempt window. Default 14s so BOTH Gemini
   * seats fit the 30s vision budget (18 Dec: one 26s hung seat ate
   * the whole window and its sibling was skipped). Bounded.
   */
  visionAttemptTimeoutMs?: number;
}): Promise<ClipEyesAndEarsReport> {
  const startMs = Date.now();
  const budgetMs = boundedEyesBudgetMs(params.budgetMs);
  const deadlineAtMs = startMs + budgetMs;
  const remainingMs = () => Math.max(0, deadlineAtMs - Date.now());
  const budgetNote = `Eyes & Ears overall cap ${Math.round(budgetMs / 1000)}s (frames+vision+STT share one clock)`;
  const { workspace, run } = params;
  const costs: StageCostBreakdown[] = [];
  const registry = getLiveEngineRegistry();
  const registryEngines = Array.isArray(registry?.engines)
    ? registry.engines : [];
  const desktopPy = registryEngines.find((e) => e.id === 'desktop_python_eyes_ears');
  const ffmpegAvailable = registryEngines.find((e) => e.id === 'ffmpeg')?.status === 'Connected';

  // 1. Sample real frames across scenes using local FFmpeg 4.4.2
  interface SampledFrameInput {
    frameIndex: number;
    timestampSec: number;
    sceneNumber: number;
    expectedCaption: string;
    jpegBase64: string;
    mimeType: string;
    sourceLabel: string;
  }

  const sampledFrames: SampledFrameInput[] = [];
  let cursorSec = 0;

  // Gather candidate real local visual files (scene assets + reframed clips + creator visual materials)
  const materials = Array.isArray(workspace.materials)
    ? workspace.materials.slice(0, 200) : [];
  const scenes = Array.isArray(run.scenes) ? run.scenes.slice(0, 64) : [];
  const fallbackVisualAsset = materials.find(
    (m) =>
      m.mediaUrl &&
      m.kind !== 'licensed_music_track' &&
      m.kind !== 'ai_generated_voice' &&
      !m.mediaUrl.includes('/audio/')
  );

  // Identical asset reused across scenes (fallback visual) is
  // extracted once — 18 Dec the same frame was ffmpeg-extracted
  // 4x and sent to vision twice, burning stage time and payload.
  const frameCache = new Map<string, { jpegBase64: string; mimeType: string; sourceLabel: string }>();
  for (let idx = 0; idx < Math.min(4, scenes.length); idx++) {
    // Hold back vision (<=30s) + STT (<=45s) + PCM (<=5s) reserves;
    // frame extraction may only spend what is left above them.
    const frameSliceMs = remainingMs() - 80_000;
    if (frameSliceMs < 1_000 && sampledFrames.length > 0) break;
    const sc = scenes[idx];
    const asset =
      (sc.visualAssetId ? materials.find((m) => m.id === sc.visualAssetId) : undefined) ??
      fallbackVisualAsset;

    let jpegBase64: string | null = null;
    let mimeType = 'image/jpeg';
    let sourceLabel = screenedOwnerText(asset?.title, 120, 'scene asset');

    if (asset?.mediaUrl) {
      const cached = frameCache.get(asset.mediaUrl);
      if (cached) {
        jpegBase64 = cached.jpegBase64;
        mimeType = cached.mimeType;
        sourceLabel = cached.sourceLabel;
      } else if (asset.mediaUrl.startsWith('data:image/')) {
        const frame = screenedDataImageFrame(asset.mediaUrl);
        if (frame) { jpegBase64 = frame.dataBase64; mimeType = frame.mimeType; }
      } else {
        const localPath = safeResolveLocalAssetFile(workspace.id, asset.mediaUrl);
        if (localPath) {
          const isVideo = /\.(mp4|webm|mov)$/i.test(localPath);
          jpegBase64 = extractFrameToSmallJpegBase64(localPath, isVideo ? Math.min(cursorSec, 3) : 0, Math.max(1_000, frameSliceMs));
          // Only stills cache by URL; video frames differ by seek.
          if (jpegBase64 && !isVideo) {
            frameCache.set(asset.mediaUrl, { jpegBase64, mimeType, sourceLabel });
          }
        }
      }
      if (jpegBase64 && asset.mediaUrl.startsWith('data:image/')) {
        frameCache.set(asset.mediaUrl, { jpegBase64, mimeType, sourceLabel });
      }
    }

    // If still no file, try the first reframed clip from this workspace
    if (!jpegBase64 && (workspace.reframedClips?.length ?? 0) > 0) {
      const rc = workspace.reframedClips![0];
      const rcPath = safeResolveLocalAssetFile(workspace.id, rc.mediaUrl);
      if (rcPath) {
        jpegBase64 = extractFrameToSmallJpegBase64(rcPath, 0, Math.max(1_000, frameSliceMs));
        sourceLabel = screenedOwnerText(rc.sourceFilename, 120, 'reframed clip');
      }
    }

    if (jpegBase64) {
      sampledFrames.push({
        frameIndex: sampledFrames.length,
        timestampSec: Number(cursorSec.toFixed(1)),
        sceneNumber: Number.isInteger(sc.sceneNumber) && sc.sceneNumber >= 0
          ? sc.sceneNumber : idx + 1,
        expectedCaption: screenedOwnerText(sc.onScreenCaption, 200, ''),
        jpegBase64,
        mimeType,
        sourceLabel,
      });
    }
    cursorSec += Number.isFinite(sc.durationSec)
      && sc.durationSec >= 0.1 && sc.durationSec <= 120 ? sc.durationSec : 4;
  }

  // Deduplicate identical payloads for the vision call while
  // preserving per-scene timestamp records. 18 Dec the old
  // `uniqueImagesForVision.length < 2` clause deliberately sent
  // the same frame twice; one copy is attached and its observation
  // binds to every sampled frame with identical pixels (below).
  const uniqueImagesForVision: Array<{ mimeType: string; dataBase64: string; frameIndex: number; hash: string }> = [];
  const sampledHashes: string[] = [];
  const seenHashes = new Set<string>();
  for (const sf of sampledFrames) {
    // Full-content hash: prefix+length collisions never merge frames.
    const sig = createHash('sha256').update(sf.jpegBase64).digest('hex');
    sampledHashes.push(sig);
    if (!seenHashes.has(sig)) {
      seenHashes.add(sig);
      uniqueImagesForVision.push({
        mimeType: sf.mimeType,
        dataBase64: sf.jpegBase64,
        frameIndex: sf.frameIndex,
        hash: sig,
      });
    }
  }
  const framesAttachedNote =
    `eyes frames: ${uniqueImagesForVision.length} unique frame(s) attached to the vision call ` +
    `(${sampledFrames.length} sampled; identical pixels attached once)`;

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
    const visionPrompt = `You are the EYES vision inspector for a 9:16 vertical short video ("${screenedOwnerText(run.title, 200, 'untitled clip')}").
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
      // Batch 12D: vision chain deadline bounded by the stage cap
      // with the STT reserve (<=45s) + PCM reserve (<=5s) held back.
      const visionBudgetMs = Math.min(30_000, remainingMs() - 50_000);
      if (visionBudgetMs < 8_000) {
        // No viable window: do not burn a vision quota slot on a
        // doomed sub-8s attempt. Unavailable is disclosed with the
        // real reason and zero spend, not a fake provider failure.
        throw new Error(
          `insufficient stage time for eyes vision (${Math.max(0, Math.round(visionBudgetMs / 1000))}s ` +
          'window after STT/PCM reserves; minimum 8s) — no vision quota spent, frames not sent'
        );
      }
      const attemptTimeoutMs =
        typeof params.visionAttemptTimeoutMs === 'number'
          && Number.isFinite(params.visionAttemptTimeoutMs)
          ? Math.max(250, Math.min(26_000, Math.floor(params.visionAttemptTimeoutMs)))
          : 14_000;
      const visionCall = await callMultiLlmChain({
        prompt: visionPrompt,
        stage: 'Eyes vision',
        keySource: workspace.geminiKeySource === 'user_env'
          ? 'user_env' : 'platform',
        expectJson: true,
        // 14s/seat: both Gemini seats fit the 30s budget, so a hung
        // first seat still leaves its sibling a real window.
        timeoutMs: attemptTimeoutMs,
        quotaLane: 'vision',
        reserveAttempt: params.reserveVisionAttempt,
        stopOnQuotaDenial: true,
        budgetMs: visionBudgetMs,
        geminiClientFactory: params.visionClientFactory,
        imageParts: uniqueImagesForVision.map((u) => ({
          mimeType: u.mimeType,
          dataBase64: u.dataBase64,
        })),
      });

      const screenChain = (chain: unknown): string[] =>
        (Array.isArray(chain) ? chain.slice(0, 20) : [])
          .map((c) => screenedOwnerText(c, 160, 'provider note withheld'));
      visionProviderChain = [framesAttachedNote, ...screenChain(visionCall.attemptedChain)];
      const visionProvider = screenedOwnerText(
        visionCall.provider, 60, 'unavailable');
      const visionModel = screenedOwnerText(
        visionCall.model, 80, 'unavailable');
      visionModelUsed = `${visionProvider}/${visionModel}`;

      costs.push(
        calculateStageCost({
          stage: `Eyes: Vision Frame Inspection (${visionProvider}/${visionModel})`,
          provider: visionCall.provider,
          model: visionCall.model,
          attemptedChain: visionProviderChain,
          inputTokens: visionCall.inputTokens,
          outputTokens: visionCall.outputTokens,
          thoughtTokens: visionCall.thoughtTokens,
          durationMs: visionCall.elapsedMs,
          status: visionCall.usedFallback ? 'fallback' : 'ok',
          errorMessage: visionCall.fallbackSummary === undefined ? undefined
            : screenedOwnerText(visionCall.fallbackSummary, 240,
              'vision fallback detail withheld'),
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

      const rawFrames = (Array.isArray(parsed.frames)
        ? parsed.frames.slice(0, uniqueImagesForVision.length) : []);
      // Batch 89: an observation binds only to the attached image
      // it names (or positionally when counts match exactly). A
      // short vision array never reuses the last observation for
      // later scenes; missing reads unmeasured, score 0.
      const obsBySampled = new Map<number, (typeof rawFrames)[number]>();
      uniqueImagesForVision.forEach((u, pos) => {
        const named = rawFrames.find((f) => f && typeof f === 'object'
          && Number.isInteger(f.frameIndex) && f.frameIndex === pos);
        const obs = named ?? (rawFrames.length === uniqueImagesForVision.length
          && rawFrames[pos] && typeof rawFrames[pos] === 'object'
          && !Number.isInteger(rawFrames[pos].frameIndex)
          ? rawFrames[pos] : undefined);
        if (!obs) return;
        // Identical pixels share the observation: every sampled
        // frame with this hash was literally the attached image.
        sampledHashes.forEach((hash, sampledIdx) => {
          if (hash === u.hash) obsBySampled.set(sampledIdx, obs);
        });
      });
      visionFrames = sampledFrames.map((sf, idx) => {
        const obs = obsBySampled.get(idx);
        if (!obs) {
          return {
            frameIndex: idx,
            timestampSec: sf.timestampSec,
            sceneNumber: sf.sceneNumber,
            thumbnailDataUrl: `data:${sf.mimeType};base64,${sf.jpegBase64}`,
            action: `Sampled frame (${sf.sourceLabel}) — vision observation missing for this frame`,
            facesAndEmotion: 'Unavailable',
            onScreenText: 'Unavailable',
            sceneChangeDetected: false,
            thumbnailScore: 0,
            visualHookNote: 'No vision observation returned for this frame — no visual score invented.',
            visionModel,
            visionProvider: visionProvider as VisionFrameObservation['visionProvider'],
          };
        }
        const score = obs.thumbnailScore;
        return {
          frameIndex: idx,
          timestampSec: sf.timestampSec,
          sceneNumber: sf.sceneNumber,
          thumbnailDataUrl: `data:${sf.mimeType};base64,${sf.jpegBase64}`,
          action: screenedOwnerText(obs.action, 220,
            `Sampled frame from ${sf.sourceLabel}`),
          facesAndEmotion: screenedOwnerText(obs.facesAndEmotion, 140,
            'No face detected in sampled pixels'),
          onScreenText: screenedOwnerText(obs.onScreenText, 140,
            'None visible in raw frame'),
          sceneChangeDetected: idx > 0
            && sampledHashes[idx] !== sampledHashes[idx - 1]
            && obs.sceneChangeDetected === true,
          // NaN/out-of-range scores are unmeasured (0), never clamped in.
          thumbnailScore: typeof score === 'number'
            && Number.isFinite(score) && score >= 1 && score <= 10
            ? score : 0,
          visualHookNote: screenedOwnerText(obs.visualHookNote, 180,
            'Observed frame analyzed by Vision model.'),
          visionModel,
          visionProvider: visionProvider as VisionFrameObservation['visionProvider'],
        };
      });
    } catch (visErr) {
      const errMsg = screenedOwnerText(
        visErr instanceof Error ? visErr.message : '', 240,
        'vision provider error withheld');
      const rawQuota = (visErr as { record?: { quotaDisclosures?: unknown } })
        ?.record?.quotaDisclosures;
      const quotaBits = (Array.isArray(rawQuota) ? rawQuota.slice(0, 10) : [])
        .map((c) => screenedOwnerText(c, 160, 'quota note withheld'));
      // PR-A / sell-ready #11: every vision provider failing degrades
      // gracefully — one honest label, reason kept short, no FAILED
      // provider-chain noise, and no visual score invented below.
      visionUnavailableReason = `${VISION_SKIPPED_LABEL}: ${errMsg}`;
      visionProviderChain = [VISION_SKIPPED_LABEL, framesAttachedNote, ...quotaBits];
      visionModelUsed = 'unavailable';
      costs.push(
        calculateStageCost({
          stage: 'Eyes: Vision Frame Inspection',
          provider: 'gemini',
          model: 'gemini-3.1-flash-lite',
          status: 'fallback',
          errorMessage: `${VISION_SKIPPED_LABEL}: ${errMsg}`,
        })
      );
      visionFrames = sampledFrames.map((sf, idx) => ({
        frameIndex: idx,
        timestampSec: sf.timestampSec,
        sceneNumber: sf.sceneNumber,
        thumbnailDataUrl: `data:${sf.mimeType};base64,${sf.jpegBase64}`,
        action: `Sampled frame (${sf.sourceLabel}) — ${VISION_SKIPPED_LABEL}`,
        facesAndEmotion: VISION_SKIPPED_LABEL,
        onScreenText: 'Unavailable',
        sceneChangeDetected: false,
        thumbnailScore: 0,
        visualHookNote: 'Vision model unavailable — no visual score invented.',
        visionModel: 'unavailable',
        visionProvider: 'local_fallback',
      }));
    }
  }

  // 3. EARS — Real Speech-to-Text + Real PCM Beat/Tempo + Loudness + Non-Speech Sound Analysis
  let transcriptLines: TranscriptEvidenceLine[] = [];
  // Batch 19: validated provider word marks, persisted on the report
  // (eyesAndEars.wordMarks) for ASS/canvas karaoke + lint consumers.
  let wordMarks: EarsWordMark[] | undefined;
  let sttAttemptedChain: string[] = [];
  let sttEngineUsed = 'None (no speech audio track)';
  let deliveryNotes: string | null = null;
  // Batch 89: run-supplied bpm/beat note/loudness are claims, not
  // measurements — measuredBpm/loudness start unmeasured (null)
  // and are filled only from PCM/WAV measurement below.
  let loudness: ClipEyesAndEarsReport['loudness'] = null;
  let nonSpeech: NonSpeechAudioAnalysis | null = null;
  let measuredBpm: number | null = null;
  let bpmMeasuredFromPcm = false;
  let beatGridNote = run.musicTrack
    ? 'Music track attached; BPM unmeasured until local PCM analysis.'
    : 'No music track attached.';

  const totalDurSec = scenes.reduce(
    (sum, sc) => sum + (Number.isFinite(sc.durationSec)
      && sc.durationSec >= 0.1 && sc.durationSec <= 120
      ? sc.durationSec : 4), 0) || 15;
  const audioWavBase64 = typeof run.audioWavBase64 === 'string'
    && run.audioWavBase64.length > 0
    && run.audioWavBase64.length <= MAX_EYES_WAV_BASE64_CHARS
    ? run.audioWavBase64 : null;
  if (run.audioWavBase64 && !audioWavBase64) {
    sttEngineUsed = 'Unavailable (audio payload corrupt or oversize)';
  }

  if (audioWavBase64) {
    {
      try {
        const m = measureWavBase64Loudness(audioWavBase64);
        const inRange = (v: number, lo: number, hi: number) =>
          Number.isFinite(v) && v >= lo && v <= hi;
        if (m.hasAudio && inRange(m.rmsDb, -90, 0)
          && inRange(m.peakDb, -90, 3) && inRange(m.estimatedLufs, -90, 3)
          && Number.isInteger(m.clippedSamples) && m.clippedSamples >= 0
          && inRange(m.durationSec, 0.01, 3600)) {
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

    const stt = await transcribeWavWithEarsLane({
      wavBase64: audioWavBase64,
      keySource: workspace.geminiKeySource === 'user_env'
        ? 'user_env' : 'platform',
      totalDurationSec: loudness?.durationSec ?? totalDurSec,
      // Batch 12D: STT attempts+backoff bounded by the stage cap
      // with the PCM decode reserve (<=5s) held back; 45s lane cap
      // contains chunked per-chunk deadlines (19 Dec STT fix).
      totalBudgetMs: Math.max(0, Math.min(45_000, remainingMs() - 5_000)),
      reserveAttempt: params.reserveSttAttempt,
      clientFactory: params.sttClientFactory,
    });
    transcriptLines = Array.isArray(stt.lines) ? stt.lines.slice(0, 100) : [];
    wordMarks = sanitizeEarsWordMarks(stt.wordMarks);
    sttAttemptedChain = (Array.isArray(stt.attemptedChain)
      ? stt.attemptedChain.slice(0, 20) : [])
      .map((c) => screenedOwnerText(c, 160, 'provider note withheld'));
    sttEngineUsed = screenedOwnerText(
      stt.sttEngine, 160, 'Unavailable (engine label withheld)');
    deliveryNotes = stt.deliveryNotes === null ? null
      : screenedOwnerText(stt.deliveryNotes, 500, 'delivery notes withheld');
    costs.push(stt.cost);

    const voicePcm = decodePcm16FromWavBase64ViaFfmpeg(audioWavBase64, remainingMs());
    if (voicePcm && voicePcm.length > 0) {
      const voiceNonSpeech = analyzeAudioSegmentsFromPcm16(voicePcm, 22050);
      // batch70: empty segments = unmeasured, never 0% silence evidence
      nonSpeech = voiceNonSpeech.segments.length ? voiceNonSpeech : null;
    }
  }

  // Also analyze attached licensed music track PCM for BPM + non-speech texture
  const musicAsset = run.licensedMusicAssetId
    ? materials.find((m) => m.id === run.licensedMusicAssetId)
    : undefined;
  const localMusicPath = safeResolveLocalAssetFile(workspace.id, musicAsset?.mediaUrl);
  if (localMusicPath) {
    const musicPcm = decodePcm16FromFileViaFfmpeg(localMusicPath, remainingMs());
    if (musicPcm && musicPcm.length > 0) {
      const bpmRes = detectBpmFromPcm16(musicPcm, 22050);
      if (bpmRes.detected && typeof bpmRes.bpm === 'number'
        && Number.isFinite(bpmRes.bpm)
        && bpmRes.bpm >= 30 && bpmRes.bpm <= 240
        && Number.isFinite(bpmRes.confidence)
        && bpmRes.confidence >= 0 && bpmRes.confidence <= 1
        && typeof bpmRes.beatIntervalSec === 'number'
        && Number.isFinite(bpmRes.beatIntervalSec)
        && bpmRes.beatIntervalSec > 0 && bpmRes.beatIntervalSec <= 4) {
        measuredBpm = bpmRes.bpm;
        bpmMeasuredFromPcm = true;
        beatGridNote = `${bpmRes.bpm} BPM measured from local audio PCM (${Math.round(bpmRes.confidence * 100)}% confidence, 1 beat = ${bpmRes.beatIntervalSec}s).`;
      }
      if (!nonSpeech) {
        const musicNonSpeech = analyzeAudioSegmentsFromPcm16(musicPcm, 22050);
        nonSpeech = musicNonSpeech.segments.length ? musicNonSpeech : null; // batch70 unmeasured
      }
    }
  }

  let sttUnavailableReason: string | undefined;
  if ((audioWavBase64 || run.audioWavBase64)
    && (sttEngineUsed.startsWith('Unavailable') || sttEngineUsed.startsWith('Failed'))) {
    sttUnavailableReason = sttEngineUsed;
  }

  const ratioOrNull = (v: unknown): number | null =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100
      ? v : null;
  const silenceRatioPct = nonSpeech ? ratioOrNull(nonSpeech.silenceRatioPct) : null;
  const speechRatioPct = nonSpeech ? ratioOrNull(nonSpeech.speechRatioPct) : null;
  const musicRatioPct = nonSpeech
    ? ratioOrNull(nonSpeech.musicOrTonalRatioPct) : null;
  const emphasisPeaksCount = nonSpeech
    && Number.isInteger(nonSpeech.emphasisPeaksCount)
    && nonSpeech.emphasisPeaksCount >= 0
    ? nonSpeech.emphasisPeaksCount : null;
  // Beat sync is claimed only with a PCM-measured BPM behind it.
  const beatSynced = bpmMeasuredFromPcm
    && run.musicTrack?.beatSynced === true;

  // 4. Traceable Evidence Score (Every score cites an observed frame, transcript line, BPM, or loudness reading)
  const traceable = computeTraceableClipScore({
    frames: visionFrames,
    transcriptLines,
    bpm: measuredBpm,
    beatSynced,
    loudness,
    nonSpeech,
    visionUnavailableReason,
    sttUnavailableReason,
    audioExpected: Boolean(audioWavBase64 || run.audioWavBase64),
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
      screenedOwnerText(desktopPy?.versionOrDetail, 300,
        'Desktop Python stack (faster-whisper, YuNet, numpy) unavailable in AI Studio preview — using real FFmpeg + Vision LLM + Gemini audio understanding (gemini-3.5-flash) + PCM DSP.') +
      ` ${budgetNote}; ran ${Math.round((Date.now() - startMs) / 1000)}s.`, 
    frames: visionFrames,
    recommendedThumbnailFrameIndex: traceable.recommendedThumbnailFrameIndex,
    transcriptLines,
    ...(wordMarks ? { wordMarks } : {}),
    sttAttemptedChain,
    voiceDelivery: computeVoiceDeliveryFeatures({
      transcriptLines,
      segments: nonSpeech?.segments ?? [],
      silenceRatioPct,
      emphasisPeaksCount,
      modelDeliveryNotes: deliveryNotes,
      sttEngine: sttEngineUsed,
    }),
    measuredBpm,
    beatSynced,
    beatGridNote,
    loudness,
    nonSpeechSegments: nonSpeech?.segments ?? [],
    nonSpeechSummary: nonSpeech
      ? screenedOwnerText(nonSpeech.summary, 300,
        'Non-speech summary withheld.')
      : 'No audio waveform available for non-speech segmentation — silence/speech/music ratios unmeasured.',
    // Batch 89: unmeasured ratios are null, never fabricated 100/0.
    silenceRatioPct,
    speechRatioPct,
    musicRatioPct,
    emphasisPeaksCount,
    traceableOverallScore: traceable.overallScore,
    scoredDimensionCount: traceable.scoredDimensionCount,
    scoreCitations: traceable.citations,
    costBreakdown: costs,
    totalCostUsd: totals.totalCostUsd,
    totalCostInr: totals.totalCostInr,
  };
}
