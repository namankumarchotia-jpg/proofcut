/**
 * Phase 4 (c) — word-level caption adapter interface.
 *
 * Two rungs, both optional and flag-gated:
 *  - faster-whisper (local): the runner is injected by the host app
 *    (it owns the Python venv from Phase 3). No runner injected =
 *    honest `missing` status; this module adds no dependency.
 *  - Sarvam Saaras (cloud): api.sarvam.ai, `api-subscription-key`
 *    header. The key is read from the caller's env/options at call
 *    time, is never stored in code, and is never echoed in status,
 *    errors or logs. Tests inject a mock fetch.
 *
 * Captions carry the spoken line (Hindi / Hinglish first), never
 * object labels. Verified live 31 Dec 2026 on a 4.49s Hinglish
 * sample: model `saaras:v3`, form fields model/language_code/
 * mode=transcribe/with_timestamps=true, response
 * { transcript, language_code, request_id, timestamps: { words,
 * start_time_seconds, end_time_seconds } }. IMPORTANT: Sarvam
 * timestamps are SEGMENT-level — the `words` array held the whole
 * sentence as one entry (0-4.49s), not per-word timings. Entries
 * are therefore phrases with honest segment timings; true
 * word-level karaoke timing needs the faster-whisper rung, and
 * word timings are never synthesised here.
 */
import {
  disabledStatus,
  isAdapterEnabled,
  type AdapterStatus,
} from './adapterFlags';

export type CaptionLanguage = 'hindi' | 'hinglish' | 'english' | 'auto';
export type CaptionProviderId = 'faster-whisper' | 'sarvam-saaras';

export interface CaptionWord {
  text: string;
  startSec: number;
  endSec: number;
  /** 0..1 when the provider reports it; absent, never invented. */
  confidence?: number;
}

export interface CaptionResult {
  provider: CaptionProviderId;
  language: CaptionLanguage;
  /** Full transcript text (the spoken line). */
  text: string;
  words: CaptionWord[];
}

export type TranscribeResult =
  | { status: 'disabled'; detail: string }
  | { status: 'missing'; detail: string }
  | { status: 'error'; detail: string }
  | { status: 'ok'; result: CaptionResult };

export interface TranscribeRequest {
  /** Local audio/video path (faster-whisper) — never uploaded by that rung. */
  inputPath?: string;
  /** Audio bytes for the cloud rung, supplied by the caller. */
  audio?: { fileName: string; bytes: Uint8Array; contentType?: string };
  language?: CaptionLanguage;
}

/**
 * Language mapping per rung. Hinglish is Hindi speech with English
 * mixed in: both rungs transcribe as Hindi and keep the words as
 * spoken (no translation), which is what karaoke captions need.
 */
export function resolveCaptionLanguage(
  language: CaptionLanguage,
): { fasterWhisper: string | null; sarvam: string } {
  switch (language) {
    case 'hindi':
    case 'hinglish':
      return { fasterWhisper: 'hi', sarvam: 'hi-IN' };
    case 'english':
      return { fasterWhisper: 'en', sarvam: 'en-IN' };
    case 'auto':
      return { fasterWhisper: null, sarvam: 'unknown' };
  }
}

/**
 * Normalise raw words: trim, drop empties and non-finite/reversed
 * timings, sort by start. Timings are the provider's — never
 * synthesised here.
 */
export function normalizeCaptionWords(words: CaptionWord[]): CaptionWord[] {
  return words
    .filter((word) =>
      typeof word.text === 'string' && word.text.trim() !== '' &&
      Number.isFinite(word.startSec) && Number.isFinite(word.endSec) &&
      word.startSec >= 0 && word.endSec >= word.startSec)
    .map((word) => ({
      text: word.text.trim(),
      startSec: word.startSec,
      endSec: word.endSec,
      ...(typeof word.confidence === 'number' &&
      Number.isFinite(word.confidence) &&
      word.confidence >= 0 && word.confidence <= 1
        ? { confidence: word.confidence }
        : {}),
    }))
    .sort((a, b) => a.startSec - b.startSec);
}

/** Request shape handed to the injected faster-whisper runner. */
export interface FasterWhisperRequest {
  inputPath: string;
  model: string;
  /** Whisper language code, or null for auto-detect. */
  language: string | null;
  task: 'transcribe';
  wordTimestamps: true;
  vadFilter: true;
}

export function buildFasterWhisperRequest(
  inputPath: string,
  language: CaptionLanguage = 'hinglish',
  model = 'small',
): FasterWhisperRequest {
  if (typeof inputPath !== 'string' || inputPath.trim() === '' || inputPath.startsWith('-')) {
    throw new Error('inputPath must be a non-empty local path that does not start with "-"');
  }
  return {
    inputPath,
    model,
    language: resolveCaptionLanguage(language).fasterWhisper,
    task: 'transcribe',
    wordTimestamps: true,
    vadFilter: true,
  };
}

/** Raw faster-whisper output: segments, each with word timings. */
export interface FasterWhisperRaw {
  language?: string;
  segments?: Array<{
    text?: string;
    words?: Array<{ word?: string; start?: number; end?: number; probability?: number }>;
  }>;
}

export function parseFasterWhisperResult(
  raw: FasterWhisperRaw,
  language: CaptionLanguage,
): CaptionResult {
  const words: CaptionWord[] = [];
  const texts: string[] = [];
  for (const segment of raw?.segments ?? []) {
    if (typeof segment.text === 'string' && segment.text.trim() !== '') {
      texts.push(segment.text.trim());
    }
    for (const word of segment.words ?? []) {
      words.push({
        text: String(word.word ?? ''),
        startSec: Number(word.start),
        endSec: Number(word.end),
        confidence: word.probability,
      });
    }
  }
  const normalized = normalizeCaptionWords(words);
  return {
    provider: 'faster-whisper',
    language,
    text: texts.join(' ') || normalized.map((word) => word.text).join(' '),
    words: normalized,
  };
}

/** The host app injects this; it owns the Python venv invocation. */
export type FasterWhisperRunner = (
  request: FasterWhisperRequest,
) => Promise<FasterWhisperRaw>;

export interface CaptionProvider {
  id: CaptionProviderId;
  status: () => AdapterStatus;
  transcribe: (request: TranscribeRequest) => Promise<TranscribeResult>;
}

export function createFasterWhisperProvider(options: {
  env?: Record<string, string | undefined>;
  runner?: FasterWhisperRunner;
  model?: string;
} = {}): CaptionProvider {
  const env = options.env ?? process.env;
  return {
    id: 'faster-whisper',
    status: () => {
      if (!isAdapterEnabled('captions', env)) return disabledStatus('captions');
      if (!options.runner) {
        return {
          status: 'missing',
          detail:
            'faster-whisper runner not wired — install it in the Phase 3 Python venv and inject a runner. Captions skipped.',
        };
      }
      return { status: 'available', detail: `faster-whisper runner wired (model: ${options.model ?? 'small'})` };
    },
    transcribe: async (request) => {
      if (!isAdapterEnabled('captions', env)) return disabledStatus('captions');
      if (!options.runner) {
        return { status: 'missing', detail: 'faster-whisper runner not wired — captions skipped.' };
      }
      if (!request.inputPath) {
        return { status: 'error', detail: 'faster-whisper rung needs a local inputPath.' };
      }
      const language = request.language ?? 'hinglish';
      try {
        const raw = await options.runner(
          buildFasterWhisperRequest(request.inputPath, language, options.model),
        );
        return { status: 'ok', result: parseFasterWhisperResult(raw, language) };
      } catch (err) {
        return {
          status: 'error',
          detail: `faster-whisper failed: ${err instanceof Error ? err.message : 'unknown error'}`,
        };
      }
    },
  };
}

export const SARVAM_API_BASE = 'https://api.sarvam.ai';
export const SARVAM_STT_PATH = '/speech-to-text';
/** Header name only — the key value never lives in this module. */
export const SARVAM_KEY_HEADER = 'api-subscription-key';
export const SARVAM_KEY_ENV = 'SARVAM_API_KEY';

/**
 * Request spec for the Sarvam rung. Deliberately carries header
 * NAMES and form fields, not the key: the key is attached at send
 * time from secure storage and never appears in a spec, log or test
 * snapshot. Model `saaras:v3` and these fields verified live
 * 31 Dec 2026 (see module header).
 */
export interface SarvamRequestSpec {
  url: string;
  method: 'POST';
  headerNames: string[];
  formFields: Record<string, string>;
}

export function buildSarvamRequestSpec(
  language: CaptionLanguage = 'hinglish',
  model = 'saaras:v3',
): SarvamRequestSpec {
  return {
    url: `${SARVAM_API_BASE}${SARVAM_STT_PATH}`,
    method: 'POST',
    headerNames: [SARVAM_KEY_HEADER],
    formFields: {
      model,
      language_code: resolveCaptionLanguage(language).sarvam,
      mode: 'transcribe',
      with_timestamps: 'true',
    },
  };
}

/**
 * Parse a Sarvam speech-to-text response. Accepts the verified
 * parallel-array timestamp shape ({ timestamps: { words,
 * start_time_seconds, end_time_seconds } } — segment-level entries,
 * see module header) and a word-object array shape. Anything else
 * returns null — timings are never guessed.
 */
export function parseSarvamResponse(
  raw: unknown,
  language: CaptionLanguage,
): CaptionResult | null {
  if (!raw || typeof raw !== 'object') return null;
  const doc = raw as Record<string, unknown>;
  const transcript = typeof doc.transcript === 'string' ? doc.transcript : '';
  const words: CaptionWord[] = [];

  const timestamps = doc.timestamps as Record<string, unknown> | undefined;
  if (timestamps && Array.isArray(timestamps.words)) {
    const starts = Array.isArray(timestamps.start_time_seconds)
      ? timestamps.start_time_seconds
      : [];
    const ends = Array.isArray(timestamps.end_time_seconds)
      ? timestamps.end_time_seconds
      : [];
    timestamps.words.forEach((word, index) => {
      words.push({
        text: String(word ?? ''),
        startSec: Number(starts[index]),
        endSec: Number(ends[index]),
      });
    });
  } else if (Array.isArray(doc.words)) {
    for (const entry of doc.words) {
      if (!entry || typeof entry !== 'object') continue;
      const word = entry as Record<string, unknown>;
      words.push({
        text: String(word.word ?? word.text ?? ''),
        startSec: Number(word.start ?? word.start_time_seconds),
        endSec: Number(word.end ?? word.end_time_seconds),
      });
    }
  } else if (transcript === '') {
    return null;
  }

  const normalized = normalizeCaptionWords(words);
  return {
    provider: 'sarvam-saaras',
    language,
    text: transcript || normalized.map((word) => word.text).join(' '),
    words: normalized,
  };
}

export function createSarvamProvider(options: {
  env?: Record<string, string | undefined>;
  /** Injectable for tests; defaults to global fetch. */
  fetchImpl?: typeof fetch;
  model?: string;
} = {}): CaptionProvider {
  const env = options.env ?? process.env;
  const readKey = (): string | null => {
    const key = env[SARVAM_KEY_ENV]?.trim();
    return key ? key : null;
  };
  return {
    id: 'sarvam-saaras',
    status: () => {
      if (!isAdapterEnabled('captions', env)) return disabledStatus('captions');
      if (!readKey()) {
        return {
          status: 'missing',
          detail:
            `Sarvam key not configured (${SARVAM_KEY_ENV} unset) — cloud captions skipped. ` +
            'Add the key through secure entry only, never in code or chat.',
        };
      }
      return { status: 'available', detail: 'Sarvam key configured (value not shown)' };
    },
    transcribe: async (request) => {
      if (!isAdapterEnabled('captions', env)) return disabledStatus('captions');
      const key = readKey();
      if (!key) {
        return {
          status: 'missing',
          detail: `Sarvam key not configured (${SARVAM_KEY_ENV} unset) — cloud captions skipped.`,
        };
      }
      if (!request.audio) {
        return { status: 'error', detail: 'Sarvam rung needs audio bytes supplied by the caller.' };
      }
      const language = request.language ?? 'hinglish';
      const spec = buildSarvamRequestSpec(language, options.model);
      const form = new FormData();
      for (const [field, value] of Object.entries(spec.formFields)) {
        form.append(field, value);
      }
      form.append(
        'file',
        new Blob([new Uint8Array(request.audio.bytes)], {
          type: request.audio.contentType ?? 'audio/wav',
        }),
        request.audio.fileName,
      );
      try {
        const fetchImpl = options.fetchImpl ?? fetch;
        const response = await fetchImpl(spec.url, {
          method: spec.method,
          headers: { [SARVAM_KEY_HEADER]: key },
          body: form,
        });
        if (!response.ok) {
          return {
            status: 'error',
            detail: `Sarvam request failed with HTTP ${response.status} — no captions claimed.`,
          };
        }
        const parsed = parseSarvamResponse(await response.json(), language);
        if (!parsed) {
          return {
            status: 'error',
            detail: 'Sarvam response shape not recognised — no captions claimed. Verify against current Sarvam docs.',
          };
        }
        return { status: 'ok', result: parsed };
      } catch (err) {
        return {
          status: 'error',
          detail: `Sarvam request failed: ${err instanceof Error ? err.message : 'unknown error'}`,
        };
      }
    },
  };
}

/** Status of both caption rungs, flag first. */
export function getCaptionsStatus(
  env: Record<string, string | undefined> = process.env,
  deps: { fasterWhisperRunner?: FasterWhisperRunner } = {},
): AdapterStatus & { rungs: Record<CaptionProviderId, AdapterStatus> } {
  const rungs: Record<CaptionProviderId, AdapterStatus> = {
    'faster-whisper': createFasterWhisperProvider({ env, runner: deps.fasterWhisperRunner }).status(),
    'sarvam-saaras': createSarvamProvider({ env }).status(),
  };
  if (!isAdapterEnabled('captions', env)) {
    return { ...disabledStatus('captions'), rungs };
  }
  const anyAvailable = Object.values(rungs).some((rung) => rung.status === 'available');
  return {
    status: anyAvailable ? 'available' : 'missing',
    detail: Object.entries(rungs)
      .map(([id, rung]) => `${id}: ${rung.status}`)
      .join('; '),
    rungs,
  };
}
