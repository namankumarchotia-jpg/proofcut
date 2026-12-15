/**
 * Ears lane: speech-to-text + delivery read (batch 5).
 *
 * Root causes of the batch 1-4 "STT failed on all models" state, found
 * in the old transcribeWavWithGemini (server/eyesAndEars.ts):
 *  1. Primary model was `gemini-3.5-transcribe` — a dedicated transcribe
 *     endpoint this key's generateContent lane does not reliably serve
 *     (the working audio-understanding model for this key is
 *     gemini-3.5-flash; gemini-2.5-flash is retired/404 for it).
 *  2. Every error was collapsed to the literal string "error" unless the
 *     message happened to contain "429", so the failure was never named
 *     in the run record and could not be diagnosed from evidence.
 *  3. An empty/unparseable transcript still returned as success with
 *     zero lines, so "OK" ears could carry no heard evidence at all.
 *
 * Fix: Gemini audio understanding (inlineData audio/wav) on
 * gemini-3.5-flash, falling back to gemini-3.1-flash-lite, asking for
 * timestamped lines AND delivery notes in one call. Errors are named
 * (HTTP status + provider status) in the attempted chain; an empty
 * transcript is a failure, not a success. The client is injectable so
 * tests run on mocked responses with no quota spend.
 */
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import type {
  CreatorWorkspace,
  StageCostBreakdown,
  TranscriptEvidenceLine,
} from '../src/types/studio';
import { calculateStageCost } from '../src/lib/costCalculator';
import { sanitizeUntrustedText } from '../src/lib/inboxTriage';
import { parseModelJsonObject } from '../src/lib/providerOutputRepair';
import { resolveGoogleKeyPrimary, resolveGoogleKeySecondary } from './multiLlm';
import {
  sanitizeEarsWordMarks,
  type EarsWordMark,
} from '../src/lib/ttsEarsHarness';
import { isScreenedText, safeScreenedText } from './ffmpegAnalysis';

/** Audio-understanding lane that works on this key (12 Dec 2026). */
export const STT_EARS_MODELS = ['gemini-3.5-flash', 'gemini-3.1-flash-lite'] as const;
/**
 * Batch 9 ears-reliability fix. B6+B7 both timed out at 30s on BOTH
 * models (transcriptLines 0, judge deaf) while an 8s clip was heard in
 * batch 5. Diagnosis from the run records + this lane's old code:
 *  1. No thinking cap: every other Gemini lane sets thinkingLevel LOW
 *     (multiLlm/geminiPipeline); ears sent bare responseMimeType JSON,
 *     so the primary model could think past the 30s client deadline on
 *     a 12-17s clip with timestamp+delivery-note JSON to produce.
 *  2. Uncompressed input: 24kHz mono PCM16 WAV, 576KB (B6, 12.2s) /
 *     834KB (B7, 17.4s), ~0.77-1.11M base64 chars inline.
 *  3. Zombie requests: Promise.race timeout never aborted the SDK
 *     call, so the fallback started while the primary was still
 *     running server-side — two in-flight audio calls competing on
 *     the same key/quota, and the timer was never cleared.
 *  4. Unbounded attempts vs quota: 2 keys x 2 models = up to 4
 *     provider calls, while the pipeline ledger records ONE stt spend
 *     (cap 2/day). Attempts are now hard-capped (default 2 total:
 *     primary + one retry) and every attempt is named in the chain.
 * Fix: 16kHz mono downsample (speech-standard, -33% bytes at 24kHz),
 * thinkingLevel LOW, temperature 0, capped output tokens, per-model
 * deadlines (45s primary / 30s fallback — the old 30s flat deadline
 * is what both models missed), AbortController actually cancelling
 * the timed-out call, one backoff retry, honest chain disclosure.
 * No gate weakened: empty transcript is still a failure, failure is
 * still named, never a fabricated transcript.
 */
export const STT_TARGET_SAMPLE_RATE = 16_000;
export const STT_PRIMARY_TIMEOUT_MS = 45_000;
export const STT_FALLBACK_TIMEOUT_MS = 30_000;
export const STT_MAX_ATTEMPTS = 2;
export const STT_RETRY_BACKOFF_MS = 2_000;
/**
 * Batch 83 owner fix (batch82 hunt #3) disclosed bounds: attempts
 * hard-capped at STT_MAX_ATTEMPTS (2) and models at 2 slug-valid
 * entries whatever the caller passes (50x50 made 50 provider
 * calls); transcript lines <=100, word marks considered <=1000,
 * line times inside [0, totalDurationSec<=3600], raw response
 * <=100000 chars, wav base64 <=16M chars. Screened/oversized
 * JSON fails closed — it never falls through to plain-text echo.
 */
export const STT_MAX_MODELS = 2;
export const STT_MAX_LINES = 100;
export const STT_MAX_WORD_MARKS = 1000;
export const STT_MAX_DURATION_SEC = 3600;
export const STT_MAX_RAW_CHARS = 100_000;
export const STT_MAX_WAV_BASE64_CHARS = 16_000_000;
const STT_MODEL_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
function pick83<T extends object>(params: T, keys: string[]): T | null {
  try {
    if (!params || typeof params !== 'object' || Array.isArray(params)) return null;
    const out: Record<string, unknown> = {};
    for (const key of keys) out[key] = (params as Record<string, unknown>)[key];
    return out as T;
  } catch { return null; }
}
function snapArr83(raw: unknown): unknown[] | null {
  try { return Array.isArray(raw) ? raw.slice() : null; } catch { return null; }
}
function validDuration83(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v)
    && v > 0 && v <= STT_MAX_DURATION_SEC;
}
function validModel83(v: unknown): v is string {
  return typeof v === 'string' && STT_MODEL_RE.test(v) && !isScreenedText(v);
}

export interface SttEarsResult {
  lines: TranscriptEvidenceLine[];
  /**
   * Batch 19: provider word-level timestamps, validated (monotonic,
   * in-range, covering the heard lines) and sanitized into the
   * EarsWordMark shape consumers already read (ASS/canvas karaoke,
   * lint, persistence on eyesAndEars.wordMarks). Undefined when the
   * provider returned none or they failed validation — line/segment
   * marks remain the evidence, disclosed, never fabricated by
   * spreading words evenly across a line.
   */
  wordMarks?: EarsWordMark[];
  /** Why word marks are present/absent (attempted-chain disclosure). */
  wordMarksDisclosure: string;
  sttEngine: string;
  /** Model-heard delivery notes (pace/pauses/energy), null when unheard. */
  deliveryNotes: string | null;
  attemptedChain: string[];
  cost: StageCostBreakdown;
  /** Batch 17: provider calls actually made (quota-counted attempts). */
  providerAttempts: number;
  /** Batch 17: a quota reservation denied an attempt (no call made). */
  quotaDenied: boolean;
}

/** Quota reservation for ONE provider attempt, counted before the call. */
export type SttQuotaReserve = (attempt: number) => { allowed: boolean; disclosure: string };

/** Minimal client shape so tests can inject a mock (no quota spend). */
export interface SttEarsClient {
  models: {
    generateContent: (req: {
      model: string;
      contents: { parts: Array<Record<string, unknown>> };
      config?: Record<string, unknown>;
    }) => Promise<{
      text?: string;
      usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
    }>;
  };
}

/** Name the failure: HTTP status + provider status, never bare "error". */
export function classifySttError(err: unknown): string {
  // Batch 83: getter-safe, status bounded to real HTTP codes, and
  // screened message text withheld (guarantee/phone never echoed).
  let msg = '';
  let rawStatus: unknown;
  try {
    msg = err instanceof Error ? err.message.slice(0, 1000) : '';
    rawStatus = (err as { status?: unknown })?.status;
  } catch { return 'unknown error (detail withheld)'; }
  const statusMatch = msg.match(/\b(400|401|403|404|408|429|500|502|503)\b/)?.[1];
  const status = typeof rawStatus === 'number' && Number.isInteger(rawStatus)
    && rawStatus >= 100 && rawStatus <= 599
    ? rawStatus
    : (statusMatch ? Number(statusMatch) : null);
  const providerStatus = msg.match(
    /\b(RESOURCE_EXHAUSTED|NOT_FOUND|INVALID_ARGUMENT|PERMISSION_DENIED|UNAUTHENTICATED|UNAVAILABLE|DEADLINE_EXCEEDED)\b/
  )?.[1];
  if (/timed out/i.test(msg)) {
    const secs = msg.match(/timed out after (\d+(?:\.\d+)?)s/i)?.[1];
    const aborted = /\(aborted\)/i.test(msg) ? ' (aborted)' : '';
    return secs && Number(secs) <= 3600
      ? `timeout (transcription timed out after ${secs}s${aborted})`
      : `timeout (transcription timed out${aborted})`;
  }
  const clean = safeScreenedText(msg, 120, '');
  if (status) {
    return `HTTP ${status}${providerStatus ? ` ${providerStatus}` : ''}${clean ? `: ${clean}` : ': detail withheld'}`;
  }
  return safeScreenedText(msg, 160, 'unknown error');
}

export function buildSttEarsPrompt(totalDurationSec: number): string {
  const dur = validDuration83(totalDurationSec)
    ? String(Math.round(totalDurationSec * 10) / 10) : 'unknown';
  return `Listen to this audio (total ~${dur}s) and transcribe the exact spoken words into short timestamped lines, with a start and end time for EVERY individual word as actually heard. Also note how the delivery actually sounds. Return ONLY valid JSON: {"lines": [{"startSec": 0.0, "endSec": 2.5, "text": "exact words heard", "words": [{"word": "exact", "startSec": 0.0, "endSec": 0.4}, {"word": "words", "startSec": 0.4, "endSec": 0.9}, {"word": "heard", "startSec": 0.9, "endSec": 1.4}]}], "deliveryNotes": "one or two sentences on pace changes, pauses, emphasis and energy as heard"}. Word times must be the real heard onset/offset of each word in seconds from the start of the audio, in spoken order, inside the audio duration — never evenly spread or guessed. If you cannot time individual words, return the lines without "words" rather than inventing word times. Never invent words that are not spoken. If there is no speech, return {"lines": [], "deliveryNotes": "no speech heard"}.`;
}

type RawWordMark = { word?: unknown; startSec?: unknown; endSec?: unknown };

/**
 * Batch 19 validation of provider word timestamps. Provider marks are
 * evidence only if they survive: finite, end > start, inside
 * [0, totalDurationSec + 0.5s tolerance], non-decreasing starts (a
 * mark that goes backwards in time is dropped, not reordered into
 * invented order), and covering at least half the heard line tokens
 * with matching words in order. Anything less returns undefined +
 * the reason; the caller keeps segment marks and discloses.
 */
export function validateProviderWordMarks(params: {
  rawMarks: RawWordMark[];
  lines: TranscriptEvidenceLine[];
  totalDurationSec: number;
}): { wordMarks?: EarsWordMark[]; wordMarksDisclosure: string } {
  const snap = pick83(params, ['rawMarks', 'lines', 'totalDurationSec']);
  const rawAll = snap ? snapArr83(snap.rawMarks) : null;
  const linesAll = snap ? snapArr83(snap.lines) : null;
  if (!snap || !rawAll || !linesAll || !validDuration83(snap.totalDurationSec)) {
    return {
      wordMarksDisclosure:
        'STT word marks: input corrupt or duration unmeasured (withheld); segment/line marks only, disclosed.',
    };
  }
  const totalDurationSec = snap.totalDurationSec;
  if (!rawAll.length) {
    return {
      wordMarksDisclosure:
        'STT word marks: provider returned no word-level timestamps; segment/line marks only, disclosed (word times never fabricated by spreading).',
    };
  }
  // Batch 83: bounded consideration (4000 marks validated whole).
  const rawMarks = rawAll.slice(0, STT_MAX_WORD_MARKS);
  const overBound = rawAll.length - rawMarks.length;
  const maxEnd = totalDurationSec + 0.5;
  const kept: EarsWordMark[] = [];
  let dropped = overBound;
  let lastStart = -Infinity;
  for (const rawEntry of rawMarks) {
    const raw = pick83(rawEntry as Record<string, unknown>, ['word', 'startSec', 'endSec']);
    const word = raw && typeof raw.word === 'string' && raw.word.length <= 120
      && !isScreenedText(raw.word)
      ? sanitizeUntrustedText(raw.word.trim()).slice(0, 60) : '';
    const startSec = typeof raw?.startSec === 'number' ? raw.startSec : NaN;
    const endSec = typeof raw?.endSec === 'number' ? raw.endSec : NaN;
    if (
      !word || isScreenedText(word) ||
      !Number.isFinite(startSec) ||
      !Number.isFinite(endSec) ||
      startSec < 0 ||
      endSec <= startSec ||
      endSec > maxEnd ||
      startSec < lastStart
    ) {
      dropped += 1;
      continue;
    }
    kept.push({
      word,
      startSec: Math.round(startSec * 1000) / 1000,
      endSec: Math.round(Math.min(endSec, totalDurationSec) * 1000) / 1000,
    });
    lastStart = startSec;
  }
  const norm = (w: string) => w.toLowerCase().replace(/[^a-z0-9']/gi, '');
  const lineTokens: string[] = [];
  for (const rawLine of linesAll.slice(0, STT_MAX_LINES)) {
    const line = pick83(rawLine as Record<string, unknown>, ['text']);
    if (!line || typeof line.text !== 'string' || line.text.length > 1000) continue;
    for (const tok of line.text.split(/\s+/).map(norm).filter(Boolean)) {
      if (lineTokens.length < 2000) lineTokens.push(tok);
    }
  }
  // Ordered subsequence match: marks must be the heard words, in order.
  let matched = 0;
  let cursor = 0;
  for (const mark of kept) {
    const w = norm(mark.word);
    while (cursor < lineTokens.length && lineTokens[cursor] !== w) cursor += 1;
    if (cursor < lineTokens.length) {
      matched += 1;
      cursor += 1;
    }
  }
  const coverage = lineTokens.length ? matched / lineTokens.length : 0;
  if (!kept.length || coverage < 0.5) {
    return {
      wordMarksDisclosure:
        `STT word marks: provider returned ${rawAll.length} word timestamp(s) but they failed validation ` +
        `(${kept.length} monotonic/in-range, ${matched}/${lineTokens.length} heard words matched in order); ` +
        'discarded — segment/line marks only, disclosed, never repaired into invented timing.',
    };
  }
  const wordMarks = sanitizeEarsWordMarks(kept.slice(0, STT_MAX_WORD_MARKS));
  if (!wordMarks?.length) {
    return {
      wordMarksDisclosure:
        'STT word marks: provider word timestamps did not survive sanitization; segment/line marks only, disclosed.',
    };
  }
  return {
    wordMarks,
    wordMarksDisclosure:
      `STT word marks: ${wordMarks.length} provider word timestamp(s) validated (monotonic, in-range, ` +
      `${matched}/${lineTokens.length} heard words matched in order${dropped ? `, ${dropped} invalid mark(s) dropped` : ''}); ` +
      'karaoke/alignment may use word marks.',
  };
}

/** Parse the ears response; plain-text transcripts split by sentence. */
export function parseSttEarsResponse(params: {
  rawText: string;
  model: string;
  totalDurationSec: number;
}): {
  lines: TranscriptEvidenceLine[];
  deliveryNotes: string | null;
  wordMarks?: EarsWordMark[];
  wordMarksDisclosure: string;
} {
  const snap = pick83(params, ['rawText', 'model', 'totalDurationSec']);
  const fail = (why: string) => ({
    lines: [] as TranscriptEvidenceLine[],
    deliveryNotes: null,
    wordMarksDisclosure:
      `STT word marks: none — ${why}; segment/line marks only, disclosed (word times never fabricated by spreading).`,
  });
  if (!snap || typeof snap.rawText !== 'string'
    || !validDuration83(snap.totalDurationSec)) {
    return fail('transcript input corrupt or duration unmeasured (withheld)');
  }
  const totalDurationSec = snap.totalDurationSec;
  const model = validModel83(snap.model) ? snap.model : 'withheld-model';
  const rawText = snap.rawText.trim();
  if (!rawText) return fail('provider returned an empty transcript');
  if (rawText.length > STT_MAX_RAW_CHARS) {
    return fail(`provider response over the ${STT_MAX_RAW_CHARS}-char bound (withheld)`);
  }
  const parsed = parseModelJsonObject<{
    lines?: Array<{
      startSec?: number;
      endSec?: number;
      text?: string;
      words?: RawWordMark[];
    }>;
    /** Some providers return one flat word list instead of per-line. */
    words?: RawWordMark[];
    deliveryNotes?: string;
  }>(rawText);
  const looksJson = rawText.startsWith('{') || rawText.startsWith('[')
    || rawText.includes('"lines"');
  if (!parsed.ok || !parsed.value || !Array.isArray(parsed.value.lines)) {
    // Batch 83: screened/oversized/corrupt JSON fails closed. The
    // old fallthrough re-parsed the raw JSON as plain text and
    // echoed it (guarantee/phone included) as a transcript line.
    if (looksJson) return fail('provider JSON was screened or corrupt (withheld, never echoed as transcript)');
  } else {
    const rawLines = snapArr83(parsed.value.lines) ?? [];
    const lines: TranscriptEvidenceLine[] = [];
    const rawMarks: RawWordMark[] = [];
    const flatWords = snapArr83(parsed.value.words) ?? [];
    for (const w of flatWords.slice(0, STT_MAX_WORD_MARKS)) {
      rawMarks.push(w as RawWordMark);
    }
    const numOr = (v: unknown, fallback: number): number | null => {
      if (v === undefined || v === null) return fallback;
      if (typeof v === 'number' && Number.isFinite(v)) return v;
      if (typeof v === 'string' && /^-?\d+(?:\.\d+)?$/.test(v.trim())) {
        const n = Number(v);
        return Number.isFinite(n) ? n : null;
      }
      return null;
    };
    for (const rawLine of rawLines.slice(0, STT_MAX_LINES)) {
      const l = pick83(rawLine as Record<string, unknown>, ['startSec', 'endSec', 'text', 'words']);
      if (!l || typeof l.text !== 'string' || !l.text.trim()
        || l.text.length > 1000 || isScreenedText(l.text)) continue;
      const text = sanitizeUntrustedText(l.text.trim()).slice(0, 220);
      if (!text || isScreenedText(text)) continue;
      const idx = lines.length;
      const startRaw = numOr(l.startSec, idx * 2.5);
      if (startRaw === null) continue;
      const startSec = Math.max(0, startRaw);
      if (startSec >= totalDurationSec) continue;
      const endRaw = numOr(l.endSec, startSec + 2.5);
      if (endRaw === null) continue;
      // Clamp into the audio (endSec 1e12 kept whole before).
      let endSec = Math.min(Math.max(endRaw, startSec + 0.1), totalDurationSec);
      if (endSec <= startSec) endSec = Math.min(startSec + 0.1, totalDurationSec);
      if (endSec <= startSec) continue;
      lines.push({
        startSec: Number(startSec.toFixed(1)),
        endSec: Number(endSec.toFixed(1)),
        text,
        sttEngine: `gemini/${model}`,
      });
      const words = snapArr83(l.words) ?? [];
      for (const w of words.slice(0, 200)) {
        if (rawMarks.length < STT_MAX_WORD_MARKS) rawMarks.push(w as RawWordMark);
      }
    }
    lines.sort((a, b) => a.startSec - b.startSec);
    const notesRaw = parsed.value.deliveryNotes;
    const notes = typeof notesRaw === 'string' && notesRaw.trim()
      && notesRaw.length <= 1000 && !isScreenedText(notesRaw)
      ? sanitizeUntrustedText(notesRaw.trim()).slice(0, 400) || null
      : null;
    const validated = validateProviderWordMarks({
      rawMarks,
      lines,
      totalDurationSec,
    });
    return { lines, deliveryNotes: notes && !isScreenedText(notes) ? notes : null, ...validated };
  }
  const sentences = rawText
    .split(/(?<=[.!?।])\s+/)
    .slice(0, STT_MAX_LINES)
    .map((sent) => (sent.length <= 1000 && !isScreenedText(sent)
      ? sanitizeUntrustedText(sent.trim()) : ''))
    .filter((sent) => sent && !isScreenedText(sent));
  const step = sentences.length > 0 ? totalDurationSec / sentences.length : totalDurationSec;
  return {
    lines: sentences.map((sent, idx) => ({
      startSec: Number((idx * step).toFixed(1)),
      endSec: Number(Math.min((idx + 1) * step, totalDurationSec).toFixed(1)),
      text: sent.slice(0, 220),
      sttEngine: `gemini/${model}`,
    })),
    deliveryNotes: null,
    wordMarksDisclosure:
      'STT word marks: provider returned a plain-text transcript with no word-level timestamps; segment/line marks only, disclosed (word times never fabricated by spreading).',
  };
}


export interface SttInputPrep {
  wavBase64: string;
  /** Human-readable, goes into the attempted chain (honest disclosure). */
  note: string;
  downsampled: boolean;
}

/**
 * Downsample a PCM16 WAV to 16kHz mono for the ears call (pure JS, no
 * ffmpeg dependency, unit-testable). Anything unparseable / non-PCM16 /
 * already <=16kHz mono is returned unchanged with the reason named —
 * the original audio is never silently mangled.
 */
export function prepareSttWavInput(wavBase64: string): SttInputPrep {
  const unchanged = (note: string): SttInputPrep => ({ wavBase64, note, downsampled: false });
  // Batch 83: bounded base64, fail closed (empty payload, lane
  // makes no provider call) instead of forwarding unbounded audio.
  if (typeof wavBase64 !== 'string' || wavBase64.length > STT_MAX_WAV_BASE64_CHARS
    || !/^[A-Za-z0-9+/=\s]*$/.test(wavBase64)) {
    return {
      wavBase64: '', downsampled: false,
      note: `input prep: wav base64 corrupt or over the ${STT_MAX_WAV_BASE64_CHARS}-char bound (withheld); not sent`,
    };
  }
  let buf: Buffer;
  try {
    buf = Buffer.from(wavBase64, 'base64');
  } catch {
    return unchanged('input prep: base64 undecodable, sent as-is');
  }
  if (buf.length < 44 || buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') {
    return unchanged('input prep: not a RIFF/WAVE buffer, sent as-is');
  }
  let fmt: { audioFormat: number; channels: number; sampleRate: number; bitsPerSample: number } | null = null;
  let dataStart = -1;
  let dataLen = 0;
  for (let i = 12; i + 8 <= buf.length; ) {
    const id = buf.toString('ascii', i, i + 4);
    const size = buf.readUInt32LE(i + 4);
    // Batch 83: truncated chunks fail closed as unparseable —
    // reading a fmt body past the buffer threw RangeError.
    if (id === 'fmt ' && size >= 16) {
      if (i + 8 + 16 > buf.length) break;
      fmt = {
        audioFormat: buf.readUInt16LE(i + 8),
        channels: buf.readUInt16LE(i + 10),
        sampleRate: buf.readUInt32LE(i + 12),
        bitsPerSample: buf.readUInt16LE(i + 22),
      };
    } else if (id === 'data') {
      dataStart = i + 8;
      dataLen = Math.min(size, buf.length - dataStart);
      break;
    }
    const next = i + 8 + size + (size % 2);
    if (!Number.isSafeInteger(next) || next <= i || next > buf.length) break;
    i = next;
  }
  if (!fmt || dataStart < 0) return unchanged('input prep: WAV fmt/data chunk not found, sent as-is');
  if (fmt.audioFormat !== 1 || fmt.bitsPerSample !== 16
    || fmt.channels < 1 || fmt.channels > 8
    || fmt.sampleRate < 8000 || fmt.sampleRate > 192_000) {
    return unchanged(
      `input prep: non-PCM16 WAV (format ${fmt.audioFormat}, ${fmt.bitsPerSample}-bit), sent as-is`
    );
  }
  if (fmt.sampleRate <= STT_TARGET_SAMPLE_RATE && fmt.channels === 1) {
    return unchanged(`input prep: already ${fmt.sampleRate}Hz mono, sent as-is`);
  }
  const frameBytes = 2 * fmt.channels;
  const frames = Math.floor(dataLen / frameBytes);
  if (frames === 0) return unchanged('input prep: WAV data chunk empty, sent as-is');
  if (frames > fmt.sampleRate * STT_MAX_DURATION_SEC) {
    return {
      wavBase64: '', downsampled: false,
      note: 'input prep: WAV duration over the bound (withheld); not sent',
    };
  }
  // Mono mixdown first (average channels), then linear-interpolation
  // resample to the target rate. Speech STT does not need >16kHz.
  const mono = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    let sum = 0;
    for (let c = 0; c < fmt.channels; c++) sum += buf.readInt16LE(dataStart + f * frameBytes + c * 2);
    mono[f] = sum / fmt.channels;
  }
  const outRate = Math.min(fmt.sampleRate, STT_TARGET_SAMPLE_RATE);
  const outFrames = Math.max(1, Math.round((frames * outRate) / fmt.sampleRate));
  const out = Buffer.alloc(44 + outFrames * 2);
  out.write('RIFF', 0, 'ascii');
  out.writeUInt32LE(36 + outFrames * 2, 4);
  out.write('WAVE', 8, 'ascii');
  out.write('fmt ', 12, 'ascii');
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20);
  out.writeUInt16LE(1, 22);
  out.writeUInt32LE(outRate, 24);
  out.writeUInt32LE(outRate * 2, 28);
  out.writeUInt16LE(2, 32);
  out.writeUInt16LE(16, 34);
  out.write('data', 36, 'ascii');
  out.writeUInt32LE(outFrames * 2, 40);
  const ratio = fmt.sampleRate / outRate;
  for (let i = 0; i < outFrames; i++) {
    const pos = i * ratio;
    const lo = Math.min(frames - 1, Math.floor(pos));
    const hi = Math.min(frames - 1, lo + 1);
    const frac = pos - lo;
    const v = mono[lo] * (1 - frac) + mono[hi] * frac;
    out.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(v))), 44 + i * 2);
  }
  return {
    wavBase64: out.toString('base64'),
    note:
      `input prep: ${fmt.sampleRate}Hz/${fmt.channels}ch PCM16 ${buf.length}B -> ` +
      `${outRate}Hz mono ${out.length}B for ears call`,
    downsampled: true,
  };
}

export async function transcribeWavWithEarsLane(params: {
  wavBase64: string;
  keySource: CreatorWorkspace['geminiKeySource'];
  totalDurationSec: number;
  /** Test seam: build a client per key. Defaults to the real SDK. */
  clientFactory?: (apiKey: string) => SttEarsClient;
  models?: readonly string[];
  /** Overrides BOTH per-model deadlines (tests). */
  timeoutMs?: number;
  /**
   * Batch 12D whole-lane cap: attempts + backoff share one clock.
   * Per-attempt deadline is min(model cap, remaining total); a retry
   * is skipped (disclosed) when <2s remains. Before this the lane
   * stacked 45s + 2s backoff + 30s inside eyes/ears.
   */
  totalBudgetMs?: number;
  /** Hard cap on provider calls this run (quota honesty). Default 2. */
  maxAttempts?: number;
  /** Backoff before the single retry. Default 2s; tests pass 0. */
  retryBackoffMs?: number;
  /** Test seam for backoff sleep. */
  sleep?: (ms: number) => Promise<void>;
  /**
   * Batch 17 quota enforcement: called BEFORE every provider attempt
   * (coordinator wires getSharedQuotaBudget().trySpend('stt')).
   * Denial = that attempt makes NO provider call and the lane stops,
   * disclosed. Without it the lane is unbudgeted (tests/direct calls
   * only) — the pipeline always passes it, so the daily cap binds
   * every attempt including retries, not just the first call.
   */
  reserveAttempt?: SttQuotaReserve;
}): Promise<SttEarsResult> {
  const snap = pick83(params, ['wavBase64', 'keySource', 'totalDurationSec', 'clientFactory', 'models', 'timeoutMs', 'totalBudgetMs', 'maxAttempts', 'retryBackoffMs', 'sleep', 'reserveAttempt']);
  const attempted: string[] = [];
  const laneFail = (engine: string, note: string): SttEarsResult => ({
    lines: [],
    wordMarksDisclosure:
      'STT word marks: none — ears lane did not run; no timing evidence invented.',
    sttEngine: engine,
    deliveryNotes: null,
    attemptedChain: [...attempted, note],
    providerAttempts: 0,
    quotaDenied: false,
    cost: calculateStageCost({
      stage: 'Ears: Speech-to-Text', provider: 'gemini',
      model: STT_EARS_MODELS[0], status: 'failed',
      errorMessage: note,
    }),
  });
  if (!snap) {
    return laneFail('Unavailable (corrupt input withheld)',
      'ears lane refused: params corrupt (withheld); no provider call made');
  }
  params = snap;
  // Batch 83: models slug-validated, deduped and capped at the
  // lane contract; a supplied list with no valid model fails
  // closed with zero provider calls.
  const rawModels = params.models === undefined
    ? [...STT_EARS_MODELS] : (snapArr83(params.models) ?? []);
  const models = [...new Set(rawModels.filter(validModel83))].slice(0, STT_MAX_MODELS);
  if (models.length === 0) {
    return laneFail('Unavailable (no valid STT model)',
      'ears lane refused: no slug-valid model supplied (withheld); no provider call made');
  }
  if (!validDuration83(params.totalDurationSec)) {
    return laneFail('Unavailable (duration unmeasured)',
      'ears lane refused: total duration corrupt/unmeasured (withheld); no provider call made');
  }
  let keys: string[] = [];
  try {
    keys = [
      resolveGoogleKeyPrimary(params.keySource),
      resolveGoogleKeySecondary(params.keySource),
    ].filter((k): k is string => Boolean(k));
  } catch { keys = []; }
  const prep = prepareSttWavInput(params.wavBase64);
  attempted.push(prep.note);
  if (!prep.wavBase64) {
    return laneFail('Unavailable (audio withheld)',
      'ears lane refused: audio payload withheld by input prep; no provider call made');
  }

  if (keys.length === 0 && typeof params.clientFactory !== 'function') {
    return {
      lines: [],
      wordMarksDisclosure:
        'STT word marks: none — ears lane did not run (no Google API key); no timing evidence invented.',
      sttEngine: 'Unavailable (no Google API key)',
      deliveryNotes: null,
      attemptedChain: attempted,
      providerAttempts: 0,
      quotaDenied: false,
      cost: calculateStageCost({
        stage: 'Ears: Speech-to-Text',
        provider: 'gemini',
        model: models[0],
        status: 'failed',
        errorMessage: 'No Google key configured for audio transcription.',
      }),
    };
  }

  const clientKeys = keys.length > 0 ? keys : ['test-key'];
  // Batch 83: hard cap at the lane contract whatever is passed
  // (maxAttempts 50 + 50 models made 50 provider calls).
  const maxAttempts = typeof params.maxAttempts === 'number'
    && Number.isFinite(params.maxAttempts)
    ? Math.min(STT_MAX_ATTEMPTS, Math.max(1, Math.floor(params.maxAttempts)))
    : STT_MAX_ATTEMPTS;
  if (typeof params.maxAttempts === 'number' && params.maxAttempts > STT_MAX_ATTEMPTS) {
    attempted.push(
      `ears cap: maxAttempts clamped to ${STT_MAX_ATTEMPTS} (lane contract, quota honesty)`);
  }
  const sleep = typeof params.sleep === 'function'
    ? params.sleep
    : ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  // Attempt plan (bounded): primary key x primary model, then ONE retry.
  // Retry target depends on failure class: AUTH (401/403) on key 1
  // retries the primary model on key 2 (if present); timeout/5xx/empty
  // retries the fallback model on the same key. Batch 17: HTTP 429 /
  // RESOURCE_EXHAUSTED NEVER retries — not on key 2, not on the
  // fallback model (the spend already counted; ears report
  // unavailable). Every attempt reserves quota before the call when
  // reserveAttempt is wired; denial stops the lane with no call.
  // Never the old 2x2=4-call grid.
  let attemptCount = 0;
  let quotaDenied = false;
  let quotaDenialDisclosure = '';
  let keyIdx = 0;
  let modelIdx = 0;
  const totalBudgetMs = typeof params.totalBudgetMs === 'number'
    && Number.isFinite(params.totalBudgetMs)
    ? Math.min(300_000, Math.max(0, params.totalBudgetMs)) : undefined;
  const totalDeadlineAtMs =
    totalBudgetMs !== undefined ? Date.now() + totalBudgetMs : null;
  const totalRemainingMs = () =>
    totalDeadlineAtMs === null ? Number.POSITIVE_INFINITY : Math.max(0, totalDeadlineAtMs - Date.now());
  while (attemptCount < maxAttempts) {
    if (totalRemainingMs() < 2_000) {
      attempted.push(
        `ears budget: STT attempt skipped — whole-lane cap ${Math.round((totalBudgetMs ?? 0) / 1000)}s exhausted; voice NOT HEARD this run, disclosed`
      );
      break;
    }
    if (typeof params.reserveAttempt === 'function') {
      let reservation: { allowed: boolean; disclosure: string };
      try {
        const raw = params.reserveAttempt(attemptCount + 1);
        reservation = {
          allowed: raw?.allowed === true,
          disclosure: safeScreenedText(raw?.disclosure, 200, 'disclosure withheld'),
        };
      } catch {
        reservation = { allowed: false, disclosure: 'reservation check failed (detail withheld)' };
      }
      attempted.push(
        reservation.allowed
          ? `ears quota: attempt ${attemptCount + 1} reserved before the call (${reservation.disclosure})`
          : `ears quota DENIED for attempt ${attemptCount + 1} — no provider call made (${reservation.disclosure}); voice NOT HEARD this run, disclosed`
      );
      if (!reservation.allowed) {
        quotaDenied = true;
        quotaDenialDisclosure = reservation.disclosure;
        break;
      }
    }
    const apiKey = clientKeys[Math.min(keyIdx, clientKeys.length - 1)];
    const model = models[Math.min(modelIdx, models.length - 1)];
    const timeoutCap = typeof params.timeoutMs === 'number'
      && Number.isFinite(params.timeoutMs) && params.timeoutMs > 0
      ? Math.min(120_000, params.timeoutMs)
      : (modelIdx === 0 ? STT_PRIMARY_TIMEOUT_MS : STT_FALLBACK_TIMEOUT_MS);
    const deadlineMs = Math.max(1, Math.min(timeoutCap, totalRemainingMs()));
    const t0 = Date.now();
    attemptCount += 1;
    let failureClass: 'quota_429' | 'auth' | 'other' | null = null;
    try {
      const ai: SttEarsClient = typeof params.clientFactory === 'function'
        ? params.clientFactory(apiKey)
        : (new GoogleGenAI({
            apiKey,
            httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
          }) as unknown as SttEarsClient);
      const controller = new AbortController();
      let timer: NodeJS.Timeout | undefined;
      const res = await Promise.race([
        ai.models.generateContent({
          model,
          contents: {
            parts: [
              { inlineData: { mimeType: 'audio/wav', data: prep.wavBase64 } },
              { text: buildSttEarsPrompt(params.totalDurationSec) },
            ],
          },
          config: {
            responseMimeType: 'application/json',
            // Batch 9: ears was the only Gemini lane without a thinking
            // cap; transcription needs listening, not deliberation.
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            temperature: 0,
            // Batch 19: word-level marks add JSON per word.
            maxOutputTokens: 2048,
            abortSignal: controller.signal,
          },
        }),
        new Promise<never>((_r, reject) => {
          timer = setTimeout(() => {
            // Actually cancel the SDK call — no zombie request competing
            // with the retry on the same key (B6/B7 failure mode).
            controller.abort();
            reject(
              new Error(
                `${model} transcription timed out after ${Math.round(deadlineMs / 1000)}s (aborted)`
              )
            );
          }, deadlineMs);
        }),
      ]).finally(() => clearTimeout(timer));
      const resSnap = pick83(res as Record<string, unknown>, ['text', 'usageMetadata']);
      const usage = resSnap
        ? pick83(resSnap.usageMetadata as Record<string, unknown>, ['promptTokenCount', 'candidatesTokenCount'])
        : null;
      const tokenCount = (v: unknown): number | undefined =>
        typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 10_000_000
          ? Math.floor(v) : undefined;
      const { lines, deliveryNotes, wordMarks, wordMarksDisclosure } = parseSttEarsResponse({
        rawText: typeof resSnap?.text === 'string' ? resSnap.text : '',
        model,
        totalDurationSec: params.totalDurationSec,
      });
      if (lines.length === 0) {
        // Empty transcript is a failed ear, not a successful one.
        attempted.push(`gemini/${model}: FAIL (empty transcript returned)`);
        failureClass = 'other';
      } else {
        attempted.push(`gemini/${model}: OK (${lines.length} line(s) heard)`);
        attempted.push(wordMarksDisclosure);
        return {
          lines,
          ...(wordMarks ? { wordMarks } : {}),
          wordMarksDisclosure,
          sttEngine: `gemini/${model}`,
          deliveryNotes,
          attemptedChain: attempted,
          providerAttempts: attemptCount,
          quotaDenied: false,
          cost: calculateStageCost({
            stage: `Ears: Speech-to-Text (${model})`,
            provider: 'gemini',
            model,
            attemptedChain: attempted,
            inputTokens: tokenCount(usage?.promptTokenCount),
            outputTokens: tokenCount(usage?.candidatesTokenCount),
            durationMs: Date.now() - t0,
            status: attemptCount === 1 ? 'ok' : 'fallback',
          }),
        };
      }
    } catch (err) {
      const named = classifySttError(err);
      attempted.push(`gemini/${model}: FAIL (${named})`);
      failureClass = /HTTP 429|RESOURCE_EXHAUSTED/.test(named)
        ? 'quota_429'
        : /HTTP (401|403)|PERMISSION_DENIED|UNAUTHENTICATED/.test(named)
          ? 'auth'
          : 'other';
    }
    if (failureClass === 'quota_429') {
      attempted.push(
        'ears quota: HTTP 429/RESOURCE_EXHAUSTED — no retry on the second key or fallback model; spend already counted, ears unavailable this run, disclosed'
      );
      break;
    }
    if (attemptCount >= maxAttempts) break;
    // Choose the single retry target, then back off once.
    if (failureClass === 'auth' && keyIdx + 1 < clientKeys.length) {
      keyIdx += 1; // same (primary) model, secondary key
    } else if (modelIdx + 1 < models.length) {
      modelIdx += 1; // fallback model, same key
    } else if (keyIdx + 1 < clientKeys.length) {
      keyIdx += 1;
      modelIdx = 0;
    } else {
      break; // nothing distinct left to retry
    }
    const backoffCap = typeof params.retryBackoffMs === 'number'
      && Number.isFinite(params.retryBackoffMs)
      ? Math.min(10_000, Math.max(0, params.retryBackoffMs))
      : STT_RETRY_BACKOFF_MS;
    const backoffMs = Math.min(
      backoffCap,
      Math.max(0, totalRemainingMs() - 2_000)
    );
    if (backoffMs > 0) {
      try { await sleep(backoffMs); } catch { /* backoff failure never blocks the retry */ }
    }
  }
  attempted.push(
    `ears disclosure: ${attemptCount} provider attempt(s) made (cap ${maxAttempts}); ` +
      'judge must treat voice as NOT HEARD for this run'
  );

  return {
    lines: [],
    wordMarksDisclosure:
      'STT word marks: none — ears lane produced no transcript this run; no timing evidence invented.',
    sttEngine:
      quotaDenied && attemptCount === 0
        ? `Unavailable (quota budget denied — ${quotaDenialDisclosure})`
        : `Failed (${attempted.join(' | ')})`,
    deliveryNotes: null,
    attemptedChain: attempted,
    providerAttempts: attemptCount,
    quotaDenied,
    cost: calculateStageCost({
      stage: 'Ears: Speech-to-Text',
      provider: 'gemini',
      model: models[0],
      attemptedChain: attempted,
      status: 'failed',
      errorMessage: `All STT ears attempts failed: ${attempted.join(' | ')}`,
    }),
  };
}
