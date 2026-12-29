import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import { GoogleGenAI } from '@google/genai';
import type {
  AudioLoudnessReport,
  GeminiKeySource,
  StageCostBreakdown,
  VoicePathId,
} from '../src/types/studio';
import { normalizeWavBase64, sanitizeGeminiVoiceName } from '../src/lib/audioProcessing';
import { auditNormalizeParams, auditWavHeader } from '../src/lib/batch28Options';
import { wavHeaderBytesFromBase64 } from '../src/lib/batch29Wiring';
import { fetchPinnedDownload } from './pinnedDownloadFetch';
import type { DnsResolver, PinnedConnector } from './dnsPin';

/**
 * Batch 29: strict intake guard before voice normalization. Corrupt
 * normalize params (NaN target silences the voice while reporting
 * normalized:true in the legacy path) or a corrupt WAV header
 * (fmt-after-data, invented sample rate/channels, truncated data)
 * throw here so the provider attempt fails honestly and the chain
 * falls back — never a silently silenced/mis-timed voice take.
 */
function normalizeVoiceWav(
  wavBase64: string,
  params: { targetRmsDb: number; peakCeilingDb: number },
): ReturnType<typeof normalizeWavBase64> {
  const paramsAudit = auditNormalizeParams(params);
  if (paramsAudit.verdict === 'block') {
    throw new Error(`Voice normalize params blocked: ${paramsAudit.blocks.join(' ')}`);
  }
  const headerBytes = wavHeaderBytesFromBase64(wavBase64);
  if (headerBytes) {
    const headerAudit = auditWavHeader(headerBytes);
    if (headerAudit.verdict === 'block') {
      throw new Error(`Voice WAV header blocked: ${headerAudit.blocks.join(' ')}`);
    }
  }
  return normalizeWavBase64(wavBase64, params);
}
import { calculateStageCost } from '../src/lib/costCalculator';
import { resolveGoogleKeyPrimary, resolveGoogleKeySecondary } from './multiLlm';
import { VOICE_CHAIN_CAP_MS } from './jobDeadline';
import { getSharedQuotaBudget } from './quotaBudget';
import { VOICE_OVERALL_WPM_BAND } from '../src/lib/voiceDirection';

const GEMINI_TTS_MODEL = 'gemini-3.8-flash-lite-tts';
const ELEVENLABS_DEFAULT_VOICE_ID = 'pNInz6obpgDQGcFmaJgB'; // Prebuilt standard voice (never cloned)

// Batch 43 (batch42 hunt item 4): placeholder env values count as
// ABSENT, never as a present key; invisible/bidi characters make a
// value corrupt, not a credential.
const PLACEHOLDER_ENV =
  /^(false|true|todo|changeme|change-me|placeholder|xxx+|none|null|undefined|your[-_ ]?(key|token|api[-_ ]?key)|sk-xxx.*|MY_[A-Z0-9_]+)$/i;
const INVISIBLE_CHARS =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}]/u;
function readEnv(name: string): string | null {
  const v = process.env[name]?.trim();
  if (!v || v.length < 8 || PLACEHOLDER_ENV.test(v) || INVISIBLE_CHARS.test(v)) {
    return null;
  }
  return v;
}
const finiteOr = (v: unknown, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback;

export function isEdgeTtsInstalled(): boolean {
  try {
    execFileSync('edge-tts', ['--version'], { stdio: ['ignore', 'pipe', 'pipe'], timeout: 2500 });
    return true;
  } catch {
    try {
      execFileSync('python3', ['-m', 'edge_tts', '--version'], {
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: 2500,
      });
      return true;
    } catch {
      return false;
    }
  }
}

export interface ElevenLabsBalanceCheck {
  configured: boolean;
  paidCommercialAllowed: boolean;
  tier: string;
  remainingChars: number;
  characterLimit: number;
  okForText: boolean;
  plainMessage: string;
}

/**
 * Checks ElevenLabs credit balance and commercial Paid tier BEFORE generating audio.
 * Never produces a half-finished reel when credits are low or key is missing.
 */
export async function checkElevenLabsBalanceBeforeRun(
  neededChars: number,
  /** Batch 12D: voice-chain budget remainder; timeout is min(8s, this). */
  timeoutMs?: number,
  /** Batch 34: injectable transport (tests). Absent fetchImpl = DNS-pinned;
   * supplied = disclosed unpinned in plainMessage. Key never disclosed. */
  deps?: { fetchImpl?: typeof fetch; pinnedResolver?: DnsResolver; pinnedConnector?: PinnedConnector }
): Promise<ElevenLabsBalanceCheck> {
  const key = readEnv('ELEVENLABS_API_KEY');
  if (!key) {
    return {
      configured: false,
      paidCommercialAllowed: false,
      tier: 'unconfigured',
      remainingChars: 0,
      characterLimit: 0,
      okForText: false,
      plainMessage:
        'ElevenLabs key is not configured — skipping premium ElevenLabs path and using Gemini TTS / free fallback instead.',
    };
  }

  // Batch 43: a corrupt character need never reads balance OK and
  // never spends a probe — refused before any fetch.
  if (!Number.isInteger(neededChars) || neededChars < 1 || neededChars > 100_000) {
    return {
      configured: true,
      paidCommercialAllowed: false,
      tier: 'unknown',
      remainingChars: 0,
      characterLimit: 0,
      okForText: false,
      plainMessage:
        'ElevenLabs character need is corrupt (not an exact count) — premium voice withheld, using Gemini TTS / free fallback instead.',
    };
  }
  const paidFlag = process.env.ELEVENLABS_PAID_TIER === 'true';
  const probeTimeoutMs = Math.max(1, Math.min(8000, finiteOr(timeoutMs, 8000)));
  let transportDisclosure = '';
  const withTransport = (msg: string) => transportDisclosure ? `${msg} ${transportDisclosure}` : msg;
  try {
    const resp = await fetchPinnedDownload('https://api.elevenlabs.io/v1/user/subscription', {
      label: 'ElevenLabs balance probe',
      headers: { 'xi-api-key': key },
      timeoutMs: probeTimeoutMs,
      maxBytes: 512 * 1024,
      fetchImpl: deps?.fetchImpl,
      pinnedResolver: deps?.pinnedResolver,
      pinnedConnector: deps?.pinnedConnector,
      onDisclosure: (note) => { transportDisclosure = note; },
    });
    if (!resp.ok) {
      return {
        configured: true,
        paidCommercialAllowed: false,
        tier: 'unknown',
        remainingChars: 0,
        characterLimit: 0,
        okForText: false,
        plainMessage: withTransport(`ElevenLabs balance check failed (HTTP ${resp.status}). Falling back cleanly so your reel is not half-finished.`),
      };
    }

    const sub = resp.json() as {
      tier?: unknown;
      character_count?: unknown;
      character_limit?: unknown;
    } | null;
    // Batch 43: tier is trimmed and allowlisted to known paid tiers
    // (" free", "banana" never read paid); counts are exact integers
    // with count <= limit (a negative count never inflates remaining
    // past the limit). Anything corrupt is unmeasured, never paid.
    const PAID_TIERS = new Set(['creator', 'pro', 'scale', 'business']);
    const tierRaw = typeof sub?.tier === 'string' ? sub.tier.trim().toLowerCase() : '';
    const tier =
      tierRaw && tierRaw.length <= 40 && !INVISIBLE_CHARS.test(tierRaw)
        ? tierRaw
        : 'unknown';
    const limit = sub?.character_limit;
    const used = sub?.character_count;
    const countsValid =
      Number.isInteger(limit) && (limit as number) > 0 &&
      Number.isInteger(used) && (used as number) >= 0 &&
      (used as number) <= (limit as number);
    if (!countsValid || !PAID_TIERS.has(tier) || !paidFlag) {
      const remaining = countsValid ? (limit as number) - (used as number) : 0;
      return {
        configured: true,
        paidCommercialAllowed: false,
        tier,
        remainingChars: remaining,
        characterLimit: countsValid ? (limit as number) : 0,
        okForText: false,
        plainMessage: withTransport(
          !countsValid
            ? 'ElevenLabs character count/limit is corrupt — remaining credit unmeasured, premium voice withheld. Switching cleanly to Gemini TTS.'
            : tier === 'free'
              ? 'ElevenLabs account is on the Free plan (non-commercial) — blocked for commercial reels. Switching cleanly to Gemini TTS.'
              : !PAID_TIERS.has(tier)
                ? `ElevenLabs tier "${tier}" is not a known paid tier — blocked for commercial reels. Switching cleanly to Gemini TTS.`
                : `ElevenLabs tier "${tier}" detected, but ELEVENLABS_PAID_TIER=true is not confirmed. Switching cleanly to Gemini TTS.`),
      };
    }
    const remaining = (limit as number) - (used as number);

    if (remaining < Math.max(neededChars, 50)) {
      return {
        configured: true,
        paidCommercialAllowed: true,
        tier,
        remainingChars: remaining,
        characterLimit: limit as number,
        okForText: false,
        plainMessage: withTransport(`ElevenLabs credits exhausted before generation (${remaining} chars left, need ${neededChars}). Refused half-finished clip and switched to fallback voice path.`),
      };
    }

    return {
      configured: true,
      paidCommercialAllowed: true,
      tier,
      remainingChars: remaining,
      characterLimit: limit as number,
      okForText: true,
      plainMessage: withTransport(`ElevenLabs Paid ("${tier}") balance OK: ${remaining.toLocaleString()} characters remaining.`),
    };
  } catch (err) {
    return {
      configured: true,
      paidCommercialAllowed: false,
      tier: 'error',
      remainingChars: 0,
      characterLimit: 0,
      okForText: false,
      plainMessage: `ElevenLabs balance check unreachable (${err instanceof Error ? err.message : 'network error'}). Using fallback voice path.`,
    };
  }
}

function convertAudioBufferToWavBase64ViaFfmpeg(inputBuf: Buffer, inputExt: string, timeoutMs = 12_000): string {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-tts-'));
  const inPath = path.join(tmpDir, `in${inputExt}`);
  const outPath = path.join(tmpDir, 'out.wav');
  try {
    fs.writeFileSync(inPath, inputBuf);
    execFileSync(
      'ffmpeg',
      ['-y', '-v', 'error', '-i', inPath, '-ac', '1', '-ar', '24000', '-sample_fmt', 's16', outPath],
      { timeout: Math.max(500, Math.min(12_000, timeoutMs)), stdio: ['ignore', 'pipe', 'pipe'] }
    );
    return fs.readFileSync(outPath).toString('base64');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function ensureWavBase64FromGemini(base64Data: string, mimeType?: string): string {
  const raw = Buffer.from(base64Data, 'base64');
  const isRiff =
    raw.length >= 12 &&
    raw.subarray(0, 4).toString('ascii') === 'RIFF' &&
    raw.subarray(8, 12).toString('ascii') === 'WAVE';
  if (isRiff || (mimeType && mimeType.toLowerCase().includes('wav') && raw.length > 44)) {
    return base64Data;
  }
  const sampleRate = 24000;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + raw.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(raw.length, 40);
  return Buffer.concat([header, raw]).toString('base64');
}


export interface VoiceTempoPlan {
  /** Pitch-preserved tempo multiplier to apply (1 = leave audio alone). */
  tempo: number;
  applied: boolean;
  /** True when the cap prevented reaching the target duration. */
  capped: boolean;
  expectedDurationSec: number;
  note: string;
}

/**
 * Cadence correction plan (rapid-list live test 12 Dec 2026: calm TTS
 * stretched 1.5s points to ~2.7s). When a target duration is given and
 * the measured voice runs long, speed it up with pitch-preserved
 * atempo — but never beyond the cap (default ×1.18), so speech is
 * brisk, never rushed. If the cap cannot reach the target, that is
 * disclosed (capped=true) and the pacing audit/lint still judge the
 * result honestly; audio is never squeezed to fake the cadence.
 * Within 3% of target the audio is left untouched.
 */
export function planVoiceTempo(params: {
  durationSec: number;
  targetDurationSec?: number;
  maxTempo?: number;
}): VoiceTempoPlan {
  // Batch 43: corrupt input degrades to "leave audio untouched"
  // with finite numbers — never tempo/expected NaN or an "×NaN" note.
  const p = (params ?? {}) as { durationSec?: unknown; targetDurationSec?: unknown; maxTempo?: unknown };
  const durationSec = p.durationSec;
  if (
    typeof durationSec !== 'number' || !Number.isFinite(durationSec) ||
    durationSec <= 0 || durationSec > 3600
  ) {
    return {
      tempo: 1, applied: false, capped: false, expectedDurationSec: 0,
      note: 'Voice duration unmeasured — tempo correction withheld, audio untouched.',
    };
  }
  const targetDurationSec = p.targetDurationSec;
  if (
    targetDurationSec === undefined || targetDurationSec === null ||
    typeof targetDurationSec !== 'number' ||
    !Number.isFinite(targetDurationSec) || targetDurationSec <= 0 ||
    targetDurationSec > 3600
  ) {
    return { tempo: 1, applied: false, capped: false, expectedDurationSec: durationSec, note: '' };
  }
  // A corrupt cap withholds correction entirely (cap 1); a finite
  // cap is clamped to the never-rushed band as before.
  const capCorrupt =
    p.maxTempo !== undefined && p.maxTempo !== null &&
    (typeof p.maxTempo !== 'number' || !Number.isFinite(p.maxTempo));
  const maxTempo = capCorrupt
    ? 1
    : Math.min(1.25, Math.max(1, (p.maxTempo as number | undefined) ?? 1.18));
  const ratio = durationSec / targetDurationSec;
  if (capCorrupt) {
    return {
      tempo: 1, applied: false, capped: ratio > 1.03,
      expectedDurationSec: durationSec,
      note: 'Tempo cap corrupt — correction withheld, audio untouched; pacing audit judges the result.',
    };
  }
  if (ratio <= 1.03) {
    return {
      tempo: 1, applied: false, capped: false, expectedDurationSec: durationSec,
      note: `Voice ${durationSec.toFixed(1)}s vs ${targetDurationSec.toFixed(1)}s target — within tolerance, no tempo correction.`,
    };
  }
  const tempo = Math.round(Math.min(ratio, maxTempo) * 1000) / 1000;
  const capped = ratio > maxTempo;
  const expectedDurationSec = Math.round((durationSec / tempo) * 100) / 100;
  return {
    tempo,
    applied: tempo > 1.03,
    capped,
    expectedDurationSec,
    note: capped
      ? `Voice ${durationSec.toFixed(1)}s vs ${targetDurationSec.toFixed(1)}s target — tempo ×${tempo.toFixed(2)} (cap; pitch-preserved) brings it to ~${expectedDurationSec.toFixed(1)}s. Still over target: speech was not rushed further, pacing audit judges the remainder.`
      : `Voice ${durationSec.toFixed(1)}s vs ${targetDurationSec.toFixed(1)}s target — tempo ×${tempo.toFixed(2)} (pitch-preserved) brings it to ~${expectedDurationSec.toFixed(1)}s.`,
  };
}

/** Apply a pitch-preserved atempo to a WAV (base64 in, base64 out). */
export function applyVoiceTempoToWavBase64(wavBase64: string, tempo: number, timeoutMs = 20_000): string {
  if (typeof wavBase64 !== 'string' || !wavBase64) return wavBase64;
  if (!Number.isFinite(tempo) || tempo <= 1.001) return wavBase64;
  // Batch 43: never rush past the plan cap, whatever a caller asks.
  tempo = Math.min(tempo, 1.25);
  timeoutMs = finiteOr(timeoutMs, 20_000);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-tempo-'));
  const inPath = path.join(tmpDir, 'in.wav');
  const outPath = path.join(tmpDir, 'out.wav');
  try {
    fs.writeFileSync(inPath, Buffer.from(wavBase64, 'base64'));
    execFileSync(
      'ffmpeg',
      ['-y', '-v', 'error', '-i', inPath, '-filter:a', `atempo=${tempo.toFixed(3)}`, '-ac', '1', '-ar', '24000', '-sample_fmt', 's16', outPath],
      { timeout: Math.max(500, Math.min(20_000, timeoutMs)), stdio: ['ignore', 'pipe', 'pipe'] }
    );
    return fs.readFileSync(outPath).toString('base64');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}


export interface MeasuredVoicePace {
  words: number;
  durationSec: number;
  /** Measured words/min incl. pauses; null = unmeasured, never invented. */
  wordsPerMinute: number | null;
  verdict: 'in_band' | 'rushed' | 'dragging' | 'unmeasured';
  note: string;
}

/**
 * Measured pace audit after synthesis (19 Dec panel: voice 4/4 with
 * ears unheard — nothing checked how fast the voice actually ran).
 * Words in the spoken text over the measured audio duration, judged
 * against the overall band. Disclosure only: audio is never
 * re-rendered or squeezed on this verdict (that would spend quota /
 * rush speech); a rushed/dragging read is named in the run record
 * so approval sees it. Corrupt text/duration = unmeasured.
 */
export function auditMeasuredVoicePace(params: {
  text: unknown; durationSec: unknown;
}): MeasuredVoicePace {
  const text = (params as { text?: unknown } | null)?.text;
  const durationSec = (params as { durationSec?: unknown } | null)?.durationSec;
  const words = typeof text === 'string'
    ? text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length : 0;
  if (!words || typeof durationSec !== 'number' || !Number.isFinite(durationSec)
    || durationSec <= 0 || durationSec > 3600) {
    return { words, durationSec: 0, wordsPerMinute: null, verdict: 'unmeasured',
      note: 'Measured voice pace unmeasured (text/duration corrupt) — not judged, disclosed.' };
  }
  const wpm = Math.round((words / durationSec) * 60);
  const { min, max } = VOICE_OVERALL_WPM_BAND;
  const verdict = wpm > max ? 'rushed' : wpm < min ? 'dragging' : 'in_band';
  return { words, durationSec: Math.round(durationSec * 100) / 100, wordsPerMinute: wpm, verdict,
    note: verdict === 'in_band'
      ? `Measured voice pace ${wpm}wpm (${words} words / ${durationSec.toFixed(1)}s) inside the ${min}-${max}wpm band.`
      : `Measured voice pace ${wpm}wpm (${words} words / ${durationSec.toFixed(1)}s) is ${verdict} vs the ${min}-${max}wpm band — disclosed for approval; audio was not re-rendered or squeezed to fake the pace.` };
}

type NormalizedVoice = ReturnType<typeof normalizeWavBase64>;

/**
 * Post-normalisation cadence correction shared by every voice path.
 * Failure to apply tempo never loses the voice track: the original
 * audio is kept and the failure is disclosed in the note.
 */
function maybeApplyVoiceTempo(
  normalized: NormalizedVoice,
  params: { targetDurationSec?: number; maxTempo?: number; timeoutMs?: number }
): { normalized: NormalizedVoice; note: string; tempoFactor: number } {
  const plan = planVoiceTempo({
    durationSec: normalized.report.durationSec,
    targetDurationSec: params.targetDurationSec,
    maxTempo: params.maxTempo,
  });
  if (!plan.applied) return { normalized, note: plan.note, tempoFactor: 1 };
  try {
    const sped = applyVoiceTempoToWavBase64(normalized.normalizedBase64, plan.tempo, params.timeoutMs);
    const renormalized = normalizeVoiceWav(sped, { targetRmsDb: -19.0, peakCeilingDb: -1.5 });
    return { normalized: renormalized, note: plan.note, tempoFactor: plan.tempo };
  } catch (err) {
    return {
      normalized,
      tempoFactor: 1,
      note: `Tempo correction ×${plan.tempo.toFixed(2)} failed (${err instanceof Error ? err.message : 'ffmpeg error'}); original voice kept at ${normalized.report.durationSec.toFixed(1)}s.`,
    };
  }
}

/**
 * Batch 15: edge-tts CLI args (plain text; no SSML in this chain).
 * Batch 43: option-injection-safe at source — voice is an
 * allowlisted neural name, text/mediaPath ride in `--flag=value`
 * form so a leading "-" can never become a CLI option, rate is
 * finite (never `--rate=NaN%`), and the write target is a plain
 * .mp3 path with no traversal segment. Corrupt input throws; the
 * voice chain catches it and falls back disclosed.
 */
export function buildEdgeTtsArgs(params: {
  text: string;
  voice: string;
  mediaPath: string;
  ratePercent?: number;
}): string[] {
  const p = (params ?? {}) as Record<string, unknown>;
  if (
    typeof p.text !== 'string' || !p.text.trim() || p.text.length > 5000 ||
    INVISIBLE_CHARS.test(p.text)
  ) {
    throw new Error('edge-tts text missing/corrupt — TTS withheld');
  }
  if (
    typeof p.voice !== 'string' ||
    !/^[a-z]{2,3}-[A-Z]{2}-[A-Za-z]+Neural$/.test(p.voice)
  ) {
    throw new Error('edge-tts voice is not an allowlisted neural voice name — TTS withheld');
  }
  if (
    typeof p.mediaPath !== 'string' || !p.mediaPath.trim() ||
    p.mediaPath.length > 1024 || INVISIBLE_CHARS.test(p.mediaPath) ||
    /[\r\n]/.test(p.mediaPath) ||
    p.mediaPath.split(/[\\/]/).includes('..') ||
    !p.mediaPath.toLowerCase().endsWith('.mp3')
  ) {
    throw new Error('edge-tts mediaPath traversal/corrupt/not .mp3 — write target untrusted');
  }
  if (
    p.ratePercent !== undefined && p.ratePercent !== null &&
    (typeof p.ratePercent !== 'number' || !Number.isFinite(p.ratePercent))
  ) {
    throw new Error('edge-tts ratePercent corrupt — TTS withheld');
  }
  const rate = Math.round(
    Math.max(-30, Math.min(40, (p.ratePercent as number | undefined) ?? 0)),
  );
  const args = [`--voice=${p.voice}`, `--text=${p.text}`];
  if (rate !== 0) args.push(`--rate=${rate > 0 ? '+' : ''}${rate}%`);
  args.push(`--write-media=${p.mediaPath}`);
  return args;
}

export interface VoiceChainResult {
  /** Batch 12D: set when the whole-chain budget capped/skipped an attempt. */
  budgetNote?: string;
  /**
   * Batch 17: every fallback taken before the path that succeeded
   * (skipped/failed providers, quota, budget skips). Empty only
   * when the first attempted path succeeded cleanly. Also folded
   * into voicePathDetail so run record/UI can never present a
   * fallback voice as the intended one.
   */
  fallbackNotes: string[];
  audioWavBase64?: string;
  audioMimeType?: string;
  voiceName?: string;
  voicePath: VoicePathId;
  voicePathDetail: string;
  /** Batch 17: pitch-preserved tempo actually applied post-render
   * (1 = none/failed). Declared for the TTS ears harness so pause/
   * cadence verdicts scale by fact, not by parsing the note text. */
  tempoFactor?: number;
  /** Measured pace vs band (auditMeasuredVoicePace); disclosure only. */
  paceAudit?: MeasuredVoicePace;
  loudness?: AudioLoudnessReport;
  stageCost: StageCostBreakdown;
  attemptedChain: string[];
}

/**
 * Generates normalized voiceover through the honest 3-path Voice Chain:
 *   1. ElevenLabs Paid (only if configured + Paid tier + balance verified BEFORE generation)
 *   2. Gemini TTS (gemini-3.8-flash-lite-tts, prebuilt non-cloned voice, normalized)
 *   3. Free edge-tts fallback (Microsoft online service via a locally
 *      installed CLI — not local synthesis; when CLI installed on desktop)
 *   4. Clean text-led fallback (never fails the reel or leaves a half-finished track)
 */
export async function generateVoiceoverWithChain(params: {
  text: string;
  voiceName?: string;
  styleDirection: string;
  keySource?: GeminiKeySource;
  preferElevenLabs?: boolean;
  timeoutMs?: number;
  /** Cadence target (rapid list: points × per-point seconds). When the
   * measured voice runs long, a capped pitch-preserved tempo correction
   * is applied and disclosed. Omit for ordinary runs (audio untouched). */
  targetDurationSec?: number;
  maxTempo?: number;
  /**
   * Batch 12D whole-chain cap (ElevenLabs balance+fetch, both Gemini
   * keys, edge-tts — one clock). Default VOICE_CHAIN_CAP_MS (60s);
   * the pipeline shrinks it against the job deadline. Before this
   * the attempts stacked to ~98s worst case. Per-attempt timeout is
   * min(existing cap, remaining budget); attempts are skipped with
   * disclosure when <2s remains, falling through to text-led.
   */
  totalBudgetMs?: number;
  /**
   * Batch 15 beat direction renderings (voiceProviderRenderings):
   * ElevenLabs voice_settings and edge-tts overall rate derived
   * from the directed plan. Gemini direction rides styleDirection.
   * No SSML: none of the chain paths accepts it today.
   */
  elevenLabsVoiceSettings?: { stability: number; similarity_boost: number };
  edgeRatePercent?: number;
  /**
   * Batch 19: quota reservation before EVERY Gemini TTS attempt
   * (shared pool, tts lane). Denial = no Gemini call (not even on
   * key 2), disclosed, chain falls to edge-tts/text-led. Default:
   * the shared budget's tts lane, so direct callers are budgeted.
   */
  reserveTtsAttempt?: (attempt: number) => { allowed: boolean; disclosure: string };
  /** Test seam: build the Gemini TTS client per key (mocked, no quota). */
  ttsClientFactory?: (apiKey: string) => {
    models: {
      generateContent: (req: Record<string, unknown>) => Promise<{
        candidates?: Array<{
          content?: { parts?: Array<{ inlineData?: { data?: string; mimeType?: string } }> };
        }>;
        usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
      }>;
    };
  };
}): Promise<VoiceChainResult> {
  const startAll = Date.now();
  const attemptedChain: string[] = [];
  const notes: string[] = [];
  // Batch 43: corrupt params degrade to the disclosed text-led
  // fallback — never a throw, never an unbounded/NaN budget, and a
  // non-boolean preferElevenLabs never opts into the paid path.
  params = (params ?? {}) as typeof params;
  if (typeof params.text !== 'string' || !params.text.trim() || params.text.length > 20_000) {
    return {
      voicePath: 'text_led',
      fallbackNotes: ['Voice text missing/corrupt — no voiceover generated, disclosed.'],
      voicePathDetail:
        'Text-led fallback (voice text missing/corrupt — no provider call made, disclosed).',
      attemptedChain: ['voice: text missing/corrupt — withheld'],
      stageCost: calculateStageCost({
        stage: '3. Voiceover (text missing/corrupt -> text-led)',
        provider: 'gemini',
        model: GEMINI_TTS_MODEL,
        attemptedChain: ['voice: text missing/corrupt — withheld'],
        durationMs: Date.now() - startAll,
        status: 'failed',
        errorMessage: 'voice text missing/corrupt',
      }),
    };
  }
  if (params.preferElevenLabs !== undefined && typeof params.preferElevenLabs !== 'boolean') {
    params = { ...params, preferElevenLabs: false };
    notes.push('preferElevenLabs was not an exact boolean — paid path not opted into, disclosed.');
  }
  if (typeof params.styleDirection !== 'string') {
    params = { ...params, styleDirection: '' };
  }
  // batch70: forged voice withheld ('') — disclosed fallback to
  // the documented no-choice default, never silent.
  const sanitizedVoice = sanitizeGeminiVoiceName(params.voiceName);
  const chosenGeminiVoice = sanitizedVoice || sanitizeGeminiVoiceName(undefined);
  if (!sanitizedVoice) notes.push('Gemini voice name was not recognised and was withheld; documented default voice used, disclosed.');
  const timeoutMs = Math.max(1, Math.min(120_000, finiteOr(params.timeoutMs, 20_000)));
  const totalBudgetMs = Math.max(
    0,
    Math.min(600_000, finiteOr(params.totalBudgetMs, VOICE_CHAIN_CAP_MS)),
  );
  const deadlineAtMs = startAll + totalBudgetMs;
  const remainingMs = () => Math.max(0, deadlineAtMs - Date.now());
  const attemptTimeoutMs = (capMs: number) => Math.max(1, Math.min(capMs, remainingMs()));
  let budgetNote: string | undefined;
  const noteBudgetSkip = (what: string) => {
    budgetNote =
      `Voice chain overall cap ${Math.round(totalBudgetMs / 1000)}s exhausted before ${what}; ` +
      'remaining voice attempts skipped instead of stacking hangs — text-led fallback if no earlier path succeeded, disclosed.';
    notes.push(budgetNote);
    attemptedChain.push(`voice-budget: ${what} skipped (overall cap exhausted)`);
  };
  // Batch 17: fallbacks taken before a success are disclosed in
  // the result and folded into voicePathDetail — never silent.
  const fallbackSuffix = () =>
    notes.length ? ` Fallback(s) taken before this voice: ${notes.join(' ')}` : '';

  // 1. ElevenLabs Premium Path (checked BEFORE generation)
  const elevenKey = readEnv('ELEVENLABS_API_KEY');
  if ((elevenKey || params.preferElevenLabs) && remainingMs() < 2_000) {
    noteBudgetSkip('ElevenLabs');
  } else if (elevenKey || params.preferElevenLabs) {
    const balance = await checkElevenLabsBalanceBeforeRun(params.text.length, remainingMs());
    if (balance.okForText && elevenKey) {
      const t0 = Date.now();
      try {
        // Batch 34: DNS-pinned POST (key header stripped on any
        // cross-host 307/308 hop; other redirects blocked).
        const resp = await fetchPinnedDownload(
          `https://api.elevenlabs.io/v1/text-to-speech/${ELEVENLABS_DEFAULT_VOICE_ID}`,
          {
            label: 'ElevenLabs TTS',
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'xi-api-key': elevenKey,
              Accept: 'audio/mpeg',
            },
            body: JSON.stringify({
              text: params.text,
              model_id: 'eleven_multilingual_v2',
              voice_settings: {
                stability: Math.max(0, Math.min(1, finiteOr(params.elevenLabsVoiceSettings?.stability, 0.55))),
                similarity_boost: Math.max(0, Math.min(1, finiteOr(params.elevenLabsVoiceSettings?.similarity_boost, 0.7))),
              },
            }),
            timeoutMs: attemptTimeoutMs(timeoutMs),
            maxBytes: 25 * 1024 * 1024,
            onDisclosure: (note) => notes.push(note),
          }
        );
        if (!resp.ok) {
          throw new Error(`ElevenLabs TTS returned HTTP ${resp.status}`);
        }
        const mp3Buf = resp.body;
        const rawWavBase64 = convertAudioBufferToWavBase64ViaFfmpeg(mp3Buf, '.mp3', remainingMs());
        const tempoResult = maybeApplyVoiceTempo(
          normalizeVoiceWav(rawWavBase64, { targetRmsDb: -19.0, peakCeilingDb: -1.5 }),
          { ...params, timeoutMs: remainingMs() }
        );
        const normalized = tempoResult.normalized;
        attemptedChain.push(`elevenlabs/eleven_multilingual_v2: OK (${balance.remainingChars} chars pre-checked)`);
        if (tempoResult.note) attemptedChain.push(`tempo: ${tempoResult.note}`);
        const paceAudit = auditMeasuredVoicePace({ text: params.text, durationSec: normalized.report.durationSec });
        attemptedChain.push(`pace: ${paceAudit.note}`);
        return {
          audioWavBase64: normalized.normalizedBase64,
          audioMimeType: 'audio/wav',
          voiceName: 'ElevenLabs Paid (Prebuilt)',
          ...(budgetNote ? { budgetNote } : {}),
          voicePath: 'elevenlabs_paid',
          fallbackNotes: [...notes],
          voicePathDetail: `ElevenLabs Paid (${balance.tier}, pre-flight balance verified: ${balance.remainingChars} chars left) · normalized ${normalized.report.rmsDb} dBFS, ${normalized.report.clippedSamples} clipped.${tempoResult.note ? ` ${tempoResult.note}` : ''} ${paceAudit.note}${fallbackSuffix()}`,
          loudness: normalized.report,
          tempoFactor: tempoResult.tempoFactor,
          paceAudit,
          attemptedChain,
          stageCost: calculateStageCost({
            stage: '3. Voiceover (ElevenLabs Paid, balance-checked)',
            provider: 'elevenlabs',
            model: 'eleven_multilingual_v2',
            attemptedChain,
            inputTokens: params.text.length,
            durationMs: Date.now() - t0,
            status: 'ok',
          }),
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        attemptedChain.push('elevenlabs/eleven_multilingual_v2: FAIL');
        notes.push(`ElevenLabs failed (${msg}); fell back to Gemini TTS.`);
      }
    } else {
      attemptedChain.push(`elevenlabs: skipped (${balance.tier})`);
      notes.push(balance.plainMessage);
    }
  } else {
    attemptedChain.push('elevenlabs: not configured');
  }

  // 2. Gemini TTS Path (tries Google Key #1, then Google Key #2 if present)
  const keySource = params.keySource ?? 'platform';
  const googleKeys: Array<{ label: string; key: string }> = [];
  const k1 = resolveGoogleKeyPrimary(keySource);
  if (k1) googleKeys.push({ label: 'Google Key #1', key: k1 });
  const k2 = resolveGoogleKeySecondary(keySource);
  if (k2 && k2 !== k1) googleKeys.push({ label: 'Google Key #2', key: k2 });
  if (googleKeys.length === 0) {
    // Batch 17: previously silent — no key meant no note at all.
    attemptedChain.push('gemini: no Google key configured');
    notes.push('Gemini TTS skipped: no Google API key configured for this run.');
  }

  const reserveTtsAttempt =
    params.reserveTtsAttempt ?? getSharedQuotaBudget().reserveAttempt('tts');
  let ttsAttemptNo = 0;
  for (const gk of googleKeys) {
    if (remainingMs() < 2_000) {
      noteBudgetSkip(`Gemini TTS (${gk.label})`);
      break;
    }
    // Batch 19: reserve before the call; denial stops the Gemini
    // TTS lane entirely (key 2 is the same shared pool).
    ttsAttemptNo += 1;
    const reservation = reserveTtsAttempt(ttsAttemptNo);
    if (!reservation.allowed) {
      attemptedChain.push(
        `gemini/${GEMINI_TTS_MODEL} (${gk.label}): QUOTA DENIED — no provider call made`
      );
      notes.push(
        `Gemini TTS skipped for quota budget — no provider call made (${reservation.disclosure}); falling back to edge-tts/text-led, disclosed.`
      );
      break;
    }
    attemptedChain.push(`tts quota: attempt ${ttsAttemptNo} reserved before the call (${reservation.disclosure})`);
    const t0 = Date.now();
    const geminiAttemptMs = attemptTimeoutMs(timeoutMs);
    try {
      const ttsAi = params.ttsClientFactory
        ? params.ttsClientFactory(gk.key)
        : new GoogleGenAI({
        apiKey: gk.key,
        apiVersion: 'v1beta',
            httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
          });
      const ttsRes = await Promise.race([
        ttsAi.models.generateContent({
          model: GEMINI_TTS_MODEL,
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: params.text,
                  speechMetadata: { style: params.styleDirection },
                },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: { prebuiltVoiceConfig: { voiceName: chosenGeminiVoice } },
            },
          },
        }),
        new Promise<never>((_r, reject) =>
          setTimeout(() => reject(new Error(`Gemini TTS timed out after ${Math.round(geminiAttemptMs / 1000)}s`)), geminiAttemptMs)
        ),
      ]);

      const inlineAudio = ttsRes.candidates?.[0]?.content?.parts?.[0]?.inlineData;
      if (!inlineAudio?.data) {
        throw new Error('Gemini TTS returned empty audio payload.');
      }

      const rawWav = ensureWavBase64FromGemini(inlineAudio.data, inlineAudio.mimeType);
      const tempoResult = maybeApplyVoiceTempo(
        normalizeVoiceWav(rawWav, { targetRmsDb: -19.0, peakCeilingDb: -1.5 }),
        { ...params, timeoutMs: remainingMs() }
      );
      const normalized = tempoResult.normalized;
      attemptedChain.push(`gemini/${GEMINI_TTS_MODEL} (${gk.label}): OK`);
      if (tempoResult.note) attemptedChain.push(`tempo: ${tempoResult.note}`);
        const paceAudit = auditMeasuredVoicePace({ text: params.text, durationSec: normalized.report.durationSec });
        attemptedChain.push(`pace: ${paceAudit.note}`);
      const usedFallback = notes.length > 0 || gk.label !== 'Google Key #1';
      return {
        audioWavBase64: normalized.normalizedBase64,
        audioMimeType: 'audio/wav',
        voiceName: chosenGeminiVoice,
        ...(budgetNote ? { budgetNote } : {}),
        voicePath: 'gemini_tts',
        fallbackNotes: [...notes],
        voicePathDetail: `Gemini TTS (${GEMINI_TTS_MODEL} · ${chosenGeminiVoice} · ${gk.label}) · normalized ${normalized.report.rmsDb} dBFS (~${normalized.report.estimatedLufs} LUFS estimated), ${normalized.report.clippedSamples} clipped.${tempoResult.note ? ` ${tempoResult.note}` : ''} ${paceAudit.note}${fallbackSuffix()}`,
        loudness: normalized.report,
        tempoFactor: tempoResult.tempoFactor,
          paceAudit,
        attemptedChain,
        stageCost: calculateStageCost({
          stage: `3. Voiceover (Gemini TTS · ${chosenGeminiVoice}, normalized)`,
          provider: 'gemini',
          model: GEMINI_TTS_MODEL,
          attemptedChain,
          inputTokens: ttsRes.usageMetadata?.promptTokenCount,
          outputTokens: ttsRes.usageMetadata?.candidatesTokenCount,
          durationMs: Date.now() - t0,
          status: usedFallback ? 'fallback' : 'ok',
          errorMessage: usedFallback ? notes.join(' ') : undefined,
        }),
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const is429 = msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED');
      attemptedChain.push(`gemini/${GEMINI_TTS_MODEL} (${gk.label}): FAIL (${is429 ? 'HTTP 429' : 'error'})`);
      notes.push(
        is429
          ? `Gemini TTS (${gk.label}) hit HTTP 429 daily quota — TTS lane stopped, no key-2 bypass (same shared pool); spend already counted, disclosed.`
          : `Gemini TTS (${gk.label}) failed: ${msg.slice(0, 140)}`
      );
      // Batch 19: a 429 stops the lane; key 2 draws the same pool.
      if (is429) break;
    }
  }

  // 3. Free Fallback Path: edge-tts (Microsoft online service via local CLI, not local synthesis; if CLI installed on desktop)
  if (remainingMs() < 2_000) {
    noteBudgetSkip('edge-tts');
  } else if (isEdgeTtsInstalled()) {
    const t0 = Date.now();
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-edgetts-'));
    const mp3Path = path.join(tmpDir, 'voice.mp3');
    try {
      const edgeVoice = 'en-IN-PrabhatNeural';
      try {
        execFileSync('edge-tts', buildEdgeTtsArgs({ text: params.text, voice: edgeVoice, mediaPath: mp3Path, ratePercent: params.edgeRatePercent }), {
          timeout: attemptTimeoutMs(15_000),
          stdio: ['ignore', 'pipe', 'pipe'],
        });
      } catch {
        if (remainingMs() < 2_000) throw new Error('voice chain overall cap exhausted before edge-tts retry');
        execFileSync(
          'python3',
          ['-m', 'edge_tts', ...buildEdgeTtsArgs({ text: params.text, voice: edgeVoice, mediaPath: mp3Path, ratePercent: params.edgeRatePercent })],
          { timeout: attemptTimeoutMs(15_000), stdio: ['ignore', 'pipe', 'pipe'] }
        );
      }
      const mp3Buf = fs.readFileSync(mp3Path);
      const rawWav = convertAudioBufferToWavBase64ViaFfmpeg(mp3Buf, '.mp3', remainingMs());
      const tempoResult = maybeApplyVoiceTempo(
        normalizeVoiceWav(rawWav, { targetRmsDb: -19.0, peakCeilingDb: -1.5 }),
        { ...params, timeoutMs: remainingMs() }
      );
      const normalized = tempoResult.normalized;
      attemptedChain.push(`edge-tts (${edgeVoice}): OK`);
      if (tempoResult.note) attemptedChain.push(`tempo: ${tempoResult.note}`);
        const paceAudit = auditMeasuredVoicePace({ text: params.text, durationSec: normalized.report.durationSec });
        attemptedChain.push(`pace: ${paceAudit.note}`);
      return {
        audioWavBase64: normalized.normalizedBase64,
        audioMimeType: 'audio/wav',
        voiceName: edgeVoice,
        ...(budgetNote ? { budgetNote } : {}),
        voicePath: 'edge_tts',
        fallbackNotes: [...notes],
        voicePathDetail: `edge-tts free fallback — Microsoft online service via local CLI, not local synthesis (${edgeVoice}) · normalized ${normalized.report.rmsDb} dBFS, ${normalized.report.clippedSamples} clipped.${tempoResult.note ? ` ${tempoResult.note}` : ''} ${paceAudit.note}${fallbackSuffix()}`,
        loudness: normalized.report,
        tempoFactor: tempoResult.tempoFactor,
          paceAudit,
        attemptedChain,
        stageCost: calculateStageCost({
          stage: '3. Voiceover (edge-tts free fallback, normalized)',
          provider: 'edge_tts',
          model: 'edge-tts',
          attemptedChain,
          durationMs: Date.now() - t0,
          status: 'fallback',
          errorMessage: notes.join(' '),
        }),
      };
    } catch (err) {
      attemptedChain.push('edge-tts: FAIL');
      notes.push(`edge-tts failed (${err instanceof Error ? err.message : 'exec error'}).`);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  } else {
    attemptedChain.push('edge-tts: unavailable in AI Studio preview container');
    notes.push('Free edge-tts CLI is not installed in AI Studio preview (available on local desktop).');
  }

  // 4. Clean text-led fallback (never a half-finished reel)
  const summary = notes.join(' ');
  return {
    ...(budgetNote ? { budgetNote } : {}),
    voicePath: 'text_led',
    fallbackNotes: [...notes],
    voicePathDetail: `Text-led fallback (no voiceover generated): ${summary || 'no voice path was attempted (no provider configured) — disclosed, not presented as a design choice.'}`,
    attemptedChain,
    stageCost: calculateStageCost({
      stage: '3. Voiceover (all voice paths unavailable -> text-led)',
      provider: 'gemini',
      model: GEMINI_TTS_MODEL,
      attemptedChain,
      durationMs: Date.now() - startAll,
      status: 'failed',
      errorMessage: summary,
    }),
  };
}
