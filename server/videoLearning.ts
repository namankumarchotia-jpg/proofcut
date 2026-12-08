/**
 * Learn from Video — server side (Round 16).
 *
 * Asks Gemini to watch a reference video and measure how it is edited, then
 * returns a LearnedEditingStyle. No custom model is trained and no paid
 * dependency is added: it uses the already-registered Gemini key, resolved
 * exactly like the rest of the pipeline (multiLlm key resolution).
 *
 * Video inputs (in priority order):
 * 1. YouTube URL (primary) — Gemini reads a public YouTube URL directly as a
 *    fileData part; nothing is downloaded.
 * 2. A local file path, or base64 video data — uploaded through the Gemini
 *    Files API (client.files.upload), referenced by the returned file URI,
 *    then deleted with client.files.delete so quota stays clean. Google also
 *    auto-deletes uploaded files after 48h. The google-genai SDK does NOT use
 *    inline base64 for video, even below 20MB, so every file goes through
 *    the Files API. Supported formats: mp4, mov, mpeg, avi, flv, webm, wmv,
 *    3gp (2GB per-file cap).
 *
 * Output is deterministic: responseMimeType "application/json" plus a
 * responseSchema matching the LearnedEditingStyle patterns, so the result is
 * parseable without relying on free-form text.
 *
 * Agentic video understanding: the video part is sent with
 * mediaProcessing AGENTIC first (Gemini searches for the scenes that matter,
 * adjusts frame rate/resolution on those parts, and re-checks — good at
 * detecting cut points, and cheaper on tokens). If the model rejects it, the
 * same model is retried with standard processing. Models are tried in order
 * (Flash models with video support first).
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { GoogleGenAI, MediaProcessing, Type } from '@google/genai';
import { resolveGoogleKeyPrimary, resolveGoogleKeySecondary } from './multiLlm';
import { PipelineStageError, parseGeminiApiError } from './geminiPipeline';
import {
  buildVideoAnalysisPrompt,
  isYouTubeUrl,
  parseVideoAnalysis,
  type LearnedEditingStyle,
} from '../src/lib/videoLearning';

export { isYouTubeUrl };
import type { GeminiKeySource } from '../src/types/studio';

/** Flash models with video support, tried in order until one answers. */
export const VIDEO_ANALYSIS_MODELS = [
  'gemini-3-flash-preview',
  'gemini-3.8-flash',
  'gemini-3.1-flash-lite',
] as const;

/** Extension → mime type for the formats the Files API accepts for video. */
const VIDEO_MIME_BY_EXTENSION: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.mpeg': 'video/mpeg',
  '.mpg': 'video/mpeg',
  '.avi': 'video/x-msvideo',
  '.flv': 'video/x-flv',
  '.webm': 'video/webm',
  '.wmv': 'video/x-ms-wmv',
  '.3gp': 'video/3gpp',
};

const MAX_VIDEO_ANALYSIS_MS = 180_000;
const FILE_ACTIVE_POLL_MS = 90_000;
const FILE_ACTIVE_POLL_INTERVAL_MS = 2_000;

/** Structured-output schema for the analysis: the 13 pattern fields. */
export const LEARNED_STYLE_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    avgShotLengthSec: { type: Type.NUMBER },
    cutsPerMinute: { type: Type.NUMBER },
    pacing: { type: Type.STRING, enum: ['slow', 'medium', 'fast'] },
    transitions: { type: Type.ARRAY, items: { type: Type.STRING } },
    captionStyle: { type: Type.STRING },
    captionAnimation: { type: Type.STRING },
    effects: { type: Type.ARRAY, items: { type: Type.STRING } },
    musicSync: { type: Type.STRING, enum: ['on-beat', 'off-beat'] },
    colorLook: { type: Type.STRING },
    hookStyle: { type: Type.STRING },
    structure: { type: Type.ARRAY, items: { type: Type.STRING } },
    strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
    replicate: { type: Type.ARRAY, items: { type: Type.STRING } },
  },
  required: [
    'avgShotLengthSec',
    'cutsPerMinute',
    'pacing',
    'transitions',
    'captionStyle',
    'captionAnimation',
    'effects',
    'musicSync',
    'colorLook',
    'hookStyle',
    'structure',
    'strengths',
    'replicate',
  ],
};

export function inferVideoMimeType(fileName: string, mimeType?: string): string | null {
  if (mimeType?.trim().startsWith('video/')) return mimeType.trim();
  const ext = path.extname(fileName || '').toLowerCase();
  return VIDEO_MIME_BY_EXTENSION[ext] ?? null;
}

function resolveGeminiKey(keySource: GeminiKeySource = 'platform'): string | null {
  return resolveGoogleKeyPrimary(keySource) ?? resolveGoogleKeySecondary(keySource);
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  return Promise.race([
    promise,
    new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => reject(new Error(`${label} timed out after ${Math.round(ms / 1000)}s.`)), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Uploads a local video file through the Gemini Files API and waits until
 * Gemini reports it ACTIVE (ready to analyse). Returns the file URI and
 * name. The caller must delete the remote file afterwards.
 */
async function uploadVideoFile(
  ai: GoogleGenAI,
  filePath: string,
  mimeType: string
): Promise<{ uri: string; name: string }> {
  const uploaded = await ai.files.upload({ file: filePath, config: { mimeType } });
  if (!uploaded.uri || !uploaded.name) {
    throw new Error('Gemini Files API upload did not return a file URI.');
  }
  const startedAt = Date.now();
  for (;;) {
    const current = await ai.files.get({ name: uploaded.name });
    if (current.state === 'ACTIVE') {
      return { uri: uploaded.uri, name: uploaded.name };
    }
    if (current.state === 'FAILED') {
      throw new Error('Gemini could not process the uploaded video file.');
    }
    if (Date.now() - startedAt > FILE_ACTIVE_POLL_MS) {
      throw new Error('Gemini is still processing the uploaded video; try again in a minute.');
    }
    await sleep(FILE_ACTIVE_POLL_INTERVAL_MS);
  }
}

export interface AnalyzeVideoInput {
  sourceLabel: string;
  youtubeUrl?: string;
  /** Local path to a video file (desktop/CLI use). */
  filePath?: string;
  /** Base64-encoded video bytes (from the Studio file picker). */
  base64Data?: string;
  mimeType?: string;
  keySource?: GeminiKeySource;
}

/**
 * Analyses one reference video with Gemini and returns its learned editing
 * style. Throws a clear error when no video input is given, no Gemini key is
 * configured, or every model/processing-mode attempt fails.
 */
export async function analyzeVideoWithGemini(input: AnalyzeVideoInput): Promise<LearnedEditingStyle> {
  const sourceLabel = (input.sourceLabel || '').trim();
  if (!sourceLabel) {
    throw new Error('A label for the reference video is required.');
  }
  const youtubeUrl = input.youtubeUrl?.trim() || undefined;
  const filePath = input.filePath?.trim() || undefined;
  const base64Data = input.base64Data?.trim() || undefined;
  if (!youtubeUrl && !filePath && !base64Data) {
    throw new Error('No video given: provide a YouTube URL or upload a video file.');
  }
  if (youtubeUrl && !isYouTubeUrl(youtubeUrl)) {
    throw new Error('That does not look like a YouTube URL.');
  }

  const apiKey = resolveGeminiKey(input.keySource ?? 'platform');
  if (!apiKey) {
    throw new PipelineStageError({
      stage: 'Video Learning',
      model: VIDEO_ANALYSIS_MODELS[0],
      httpStatus: 502,
      code: 'API_KEY_MISSING',
      message: 'GEMINI_API_KEY is not configured in the server environment, so video analysis cannot run.',
      elapsedMs: 0,
    });
  }
  // The key value itself is never logged, printed or returned.
  const ai = new GoogleGenAI({ apiKey, httpOptions: { headers: { 'User-Agent': 'aistudio-build' } } });
  const prompt = buildVideoAnalysisPrompt(sourceLabel);

  // Resolve the video to a fileData part. Uploads go through the Files API;
  // a YouTube URL is passed straight through for Gemini to read.
  let videoFileUri: string;
  let videoMimeType: string;
  let uploadedFileName: string | null = null;
  let tempFilePath: string | null = null;
  try {
    if (youtubeUrl) {
      videoFileUri = youtubeUrl;
      videoMimeType = 'video/mp4';
    } else {
      let localPath: string;
      if (filePath) {
        localPath = filePath;
      } else {
        const bytes = Buffer.from(base64Data as string, 'base64');
        if (bytes.length === 0) throw new Error('The uploaded video file is empty.');
        const ext = '.mp4';
        tempFilePath = path.join(os.tmpdir(), `proofcut-video-${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`);
        fs.writeFileSync(tempFilePath, bytes);
        localPath = tempFilePath;
      }
      const mimeType = inferVideoMimeType(localPath, input.mimeType);
      if (!mimeType) {
        throw new Error(
          'Unsupported video format. Use mp4, mov, mpeg, avi, flv, webm, wmv or 3gp.'
        );
      }
      if (!fs.existsSync(localPath)) {
        throw new Error(`Video file not found: ${localPath}`);
      }
      const uploaded = await uploadVideoFile(ai, localPath, mimeType);
      videoFileUri = uploaded.uri;
      videoMimeType = mimeType;
      uploadedFileName = uploaded.name;
    }

    let lastError: unknown = null;
    for (const model of VIDEO_ANALYSIS_MODELS) {
      // Agentic first (model-driven scene search, best at cut points), then
      // standard fixed-rate processing if the model rejects agentic mode.
      for (const processing of [MediaProcessing.AGENTIC, undefined] as const) {
        try {
          const videoPart: Record<string, unknown> = {
            fileData: { fileUri: videoFileUri, mimeType: videoMimeType },
          };
          if (processing) videoPart.mediaProcessing = processing;
          const res = await withTimeout(
            ai.models.generateContent({
              model,
              contents: { parts: [videoPart, { text: prompt }] },
              config: {
                responseMimeType: 'application/json',
                responseSchema: LEARNED_STYLE_RESPONSE_SCHEMA,
              },
            }),
            MAX_VIDEO_ANALYSIS_MS,
            `Video analysis (${model}${processing ? ', agentic' : ''})`
          );
          const text = (res.text ?? '').trim();
          if (!text) throw new Error(`${model} returned an empty response.`);
          return parseVideoAnalysis(text, {
            sourceLabel,
            sourceUrl: youtubeUrl,
            model,
          });
        } catch (err) {
          lastError = err;
          // Try the next processing mode / model.
        }
      }
    }
    const parsed = parseGeminiApiError(lastError);
    throw new PipelineStageError({
      stage: 'Video Learning',
      model: VIDEO_ANALYSIS_MODELS.join(' / '),
      httpStatus: 502,
      code: 'VIDEO_ANALYSIS_FAILED',
      message: `Video analysis failed on every model (${parsed.message}).`,
      elapsedMs: 0,
    });
  } finally {
    // Always clean up: delete the remote Files API file and any temp file.
    if (uploadedFileName) {
      try {
        await ai.files.delete({ name: uploadedFileName });
      } catch {
        // Google auto-deletes uploaded files after 48h; a failed delete is not fatal.
      }
    }
    if (tempFilePath) {
      try {
        fs.unlinkSync(tempFilePath);
      } catch {
        // Ignore temp-file cleanup errors.
      }
    }
  }
}
