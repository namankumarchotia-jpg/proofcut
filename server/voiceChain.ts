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
import { calculateStageCost } from '../src/lib/costCalculator';
import { resolveGoogleKeyPrimary, resolveGoogleKeySecondary } from './multiLlm';

const GEMINI_TTS_MODEL = 'gemini-3.8-flash-lite-tts';
const ELEVENLABS_DEFAULT_VOICE_ID = 'pNInz6obpgDQGcFmaJgB'; // Prebuilt standard voice (never cloned)

function readEnv(name: string): string | null {
  const v = process.env[name]?.trim();
  if (!v || /^MY_[A-Z0-9_]+$/.test(v)) return null;
  return v;
}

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
  neededChars: number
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

  const paidFlag = process.env.ELEVENLABS_PAID_TIER === 'true';
  try {
    const resp = await fetch('https://api.elevenlabs.io/v1/user/subscription', {
      headers: { 'xi-api-key': key },
      signal: AbortSignal.timeout(8000),
    });
    if (!resp.ok) {
      return {
        configured: true,
        paidCommercialAllowed: false,
        tier: 'unknown',
        remainingChars: 0,
        characterLimit: 0,
        okForText: false,
        plainMessage: `ElevenLabs balance check failed (HTTP ${resp.status}). Falling back cleanly so your reel is not half-finished.`,
      };
    }

    const sub = (await resp.json()) as {
      tier?: string;
      character_count?: number;
      character_limit?: number;
    };
    const tier = (sub.tier || 'free').toLowerCase();
    const limit = Number(sub.character_limit ?? 0);
    const used = Number(sub.character_count ?? 0);
    const remaining = Math.max(0, limit - used);

    if (tier === 'free' || !paidFlag) {
      return {
        configured: true,
        paidCommercialAllowed: false,
        tier,
        remainingChars: remaining,
        characterLimit: limit,
        okForText: false,
        plainMessage:
          tier === 'free'
            ? 'ElevenLabs account is on the Free plan (non-commercial) — blocked for commercial reels. Switching cleanly to Gemini TTS.'
            : `ElevenLabs tier "${tier}" detected, but ELEVENLABS_PAID_TIER=true is not confirmed. Switching cleanly to Gemini TTS.`,
      };
    }

    if (remaining < Math.max(neededChars, 50)) {
      return {
        configured: true,
        paidCommercialAllowed: true,
        tier,
        remainingChars: remaining,
        characterLimit: limit,
        okForText: false,
        plainMessage: `ElevenLabs credits exhausted before generation (${remaining} chars left, need ${neededChars}). Refused half-finished clip and switched to fallback voice path.`,
      };
    }

    return {
      configured: true,
      paidCommercialAllowed: true,
      tier,
      remainingChars: remaining,
      characterLimit: limit,
      okForText: true,
      plainMessage: `ElevenLabs Paid ("${tier}") balance OK: ${remaining.toLocaleString()} characters remaining.`,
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

function convertAudioBufferToWavBase64ViaFfmpeg(inputBuf: Buffer, inputExt: string): string {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-tts-'));
  const inPath = path.join(tmpDir, `in${inputExt}`);
  const outPath = path.join(tmpDir, 'out.wav');
  try {
    fs.writeFileSync(inPath, inputBuf);
    execFileSync(
      'ffmpeg',
      ['-y', '-v', 'error', '-i', inPath, '-ac', '1', '-ar', '24000', '-sample_fmt', 's16', outPath],
      { timeout: 12_000, stdio: ['ignore', 'pipe', 'pipe'] }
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
  const { durationSec, targetDurationSec } = params;
  const maxTempo = Math.min(1.25, Math.max(1, params.maxTempo ?? 1.18));
  if (
    !Number.isFinite(durationSec) || durationSec <= 0 ||
    !targetDurationSec || !Number.isFinite(targetDurationSec) || targetDurationSec <= 0
  ) {
    return { tempo: 1, applied: false, capped: false, expectedDurationSec: durationSec, note: '' };
  }
  const ratio = durationSec / targetDurationSec;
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
export function applyVoiceTempoToWavBase64(wavBase64: string, tempo: number): string {
  if (!Number.isFinite(tempo) || tempo <= 1.001) return wavBase64;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-tempo-'));
  const inPath = path.join(tmpDir, 'in.wav');
  const outPath = path.join(tmpDir, 'out.wav');
  try {
    fs.writeFileSync(inPath, Buffer.from(wavBase64, 'base64'));
    execFileSync(
      'ffmpeg',
      ['-y', '-v', 'error', '-i', inPath, '-filter:a', `atempo=${tempo.toFixed(3)}`, '-ac', '1', '-ar', '24000', '-sample_fmt', 's16', outPath],
      { timeout: 20_000, stdio: ['ignore', 'pipe', 'pipe'] }
    );
    return fs.readFileSync(outPath).toString('base64');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

type NormalizedVoice = ReturnType<typeof normalizeWavBase64>;

/**
 * Post-normalisation cadence correction shared by every voice path.
 * Failure to apply tempo never loses the voice track: the original
 * audio is kept and the failure is disclosed in the note.
 */
function maybeApplyVoiceTempo(
  normalized: NormalizedVoice,
  params: { targetDurationSec?: number; maxTempo?: number }
): { normalized: NormalizedVoice; note: string } {
  const plan = planVoiceTempo({
    durationSec: normalized.report.durationSec,
    targetDurationSec: params.targetDurationSec,
    maxTempo: params.maxTempo,
  });
  if (!plan.applied) return { normalized, note: plan.note };
  try {
    const sped = applyVoiceTempoToWavBase64(normalized.normalizedBase64, plan.tempo);
    const renormalized = normalizeWavBase64(sped, { targetRmsDb: -19.0, peakCeilingDb: -1.5 });
    return { normalized: renormalized, note: plan.note };
  } catch (err) {
    return {
      normalized,
      note: `Tempo correction ×${plan.tempo.toFixed(2)} failed (${err instanceof Error ? err.message : 'ffmpeg error'}); original voice kept at ${normalized.report.durationSec.toFixed(1)}s.`,
    };
  }
}

export interface VoiceChainResult {
  audioWavBase64?: string;
  audioMimeType?: string;
  voiceName?: string;
  voicePath: VoicePathId;
  voicePathDetail: string;
  loudness?: AudioLoudnessReport;
  stageCost: StageCostBreakdown;
  attemptedChain: string[];
}

/**
 * Generates normalized voiceover through the honest 3-path Voice Chain:
 *   1. ElevenLabs Paid (only if configured + Paid tier + balance verified BEFORE generation)
 *   2. Gemini TTS (gemini-3.8-flash-lite-tts, prebuilt non-cloned voice, normalized)
 *   3. Free local edge-tts fallback (when installed on desktop)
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
}): Promise<VoiceChainResult> {
  const startAll = Date.now();
  const attemptedChain: string[] = [];
  const notes: string[] = [];
  const chosenGeminiVoice = sanitizeGeminiVoiceName(params.voiceName);
  const timeoutMs = params.timeoutMs ?? 20_000;

  // 1. ElevenLabs Premium Path (checked BEFORE generation)
  const elevenKey = readEnv('ELEVENLABS_API_KEY');
  if (elevenKey || params.preferElevenLabs) {
    const balance = await checkElevenLabsBalanceBeforeRun(params.text.length);
    if (balance.okForText && elevenKey) {
      const t0 = Date.now();
      try {
        const resp = await fetch(
          `https://api.elevenlabs.io/v1/text-to-speech/${ELEVENLABS_DEFAULT_VOICE_ID}`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'xi-api-key': elevenKey,
              Accept: 'audio/mpeg',
            },
            body: JSON.stringify({
              text: params.text,
              model_id: 'eleven_multilingual_v2',
              voice_settings: { stability: 0.55, similarity_boost: 0.7 },
            }),
            signal: AbortSignal.timeout(timeoutMs),
          }
        );
        if (!resp.ok) {
          throw new Error(`ElevenLabs TTS returned HTTP ${resp.status}`);
        }
        const mp3Buf = Buffer.from(await resp.arrayBuffer());
        const rawWavBase64 = convertAudioBufferToWavBase64ViaFfmpeg(mp3Buf, '.mp3');
        const tempoResult = maybeApplyVoiceTempo(
          normalizeWavBase64(rawWavBase64, { targetRmsDb: -19.0, peakCeilingDb: -1.5 }),
          params
        );
        const normalized = tempoResult.normalized;
        attemptedChain.push(`elevenlabs/eleven_multilingual_v2: OK (${balance.remainingChars} chars pre-checked)`);
        if (tempoResult.note) attemptedChain.push(`tempo: ${tempoResult.note}`);
        return {
          audioWavBase64: normalized.normalizedBase64,
          audioMimeType: 'audio/wav',
          voiceName: 'ElevenLabs Paid (Prebuilt)',
          voicePath: 'elevenlabs_paid',
          voicePathDetail: `ElevenLabs Paid (${balance.tier}, pre-flight balance verified: ${balance.remainingChars} chars left) · normalized ${normalized.report.rmsDb} dBFS, 0 clipped.${tempoResult.note ? ` ${tempoResult.note}` : ''}`,
          loudness: normalized.report,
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

  for (const gk of googleKeys) {
    const t0 = Date.now();
    try {
      const ttsAi = new GoogleGenAI({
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
          setTimeout(() => reject(new Error(`Gemini TTS timed out after ${Math.round(timeoutMs / 1000)}s`)), timeoutMs)
        ),
      ]);

      const inlineAudio = ttsRes.candidates?.[0]?.content?.parts?.[0]?.inlineData;
      if (!inlineAudio?.data) {
        throw new Error('Gemini TTS returned empty audio payload.');
      }

      const rawWav = ensureWavBase64FromGemini(inlineAudio.data, inlineAudio.mimeType);
      const tempoResult = maybeApplyVoiceTempo(
        normalizeWavBase64(rawWav, { targetRmsDb: -19.0, peakCeilingDb: -1.5 }),
        params
      );
      const normalized = tempoResult.normalized;
      attemptedChain.push(`gemini/${GEMINI_TTS_MODEL} (${gk.label}): OK`);
      if (tempoResult.note) attemptedChain.push(`tempo: ${tempoResult.note}`);
      const usedFallback = notes.length > 0 || gk.label !== 'Google Key #1';
      return {
        audioWavBase64: normalized.normalizedBase64,
        audioMimeType: 'audio/wav',
        voiceName: chosenGeminiVoice,
        voicePath: 'gemini_tts',
        voicePathDetail: `Gemini TTS (${GEMINI_TTS_MODEL} · ${chosenGeminiVoice} · ${gk.label}) · normalized ${normalized.report.rmsDb} dBFS (~${normalized.report.estimatedLufs} LUFS), ${normalized.report.clippedSamples} clipped.${tempoResult.note ? ` ${tempoResult.note}` : ''}`,
        loudness: normalized.report,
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
          ? `Gemini TTS (${gk.label}) hit HTTP 429 daily quota.`
          : `Gemini TTS (${gk.label}) failed: ${msg.slice(0, 140)}`
      );
    }
  }

  // 3. Free Local Fallback Path: edge-tts (if installed on desktop)
  if (isEdgeTtsInstalled()) {
    const t0 = Date.now();
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-edgetts-'));
    const mp3Path = path.join(tmpDir, 'voice.mp3');
    try {
      const edgeVoice = 'en-IN-PrabhatNeural';
      try {
        execFileSync('edge-tts', ['--voice', edgeVoice, '--text', params.text, '--write-media', mp3Path], {
          timeout: 15_000,
          stdio: ['ignore', 'pipe', 'pipe'],
        });
      } catch {
        execFileSync(
          'python3',
          ['-m', 'edge_tts', '--voice', edgeVoice, '--text', params.text, '--write-media', mp3Path],
          { timeout: 15_000, stdio: ['ignore', 'pipe', 'pipe'] }
        );
      }
      const mp3Buf = fs.readFileSync(mp3Path);
      const rawWav = convertAudioBufferToWavBase64ViaFfmpeg(mp3Buf, '.mp3');
      const tempoResult = maybeApplyVoiceTempo(
        normalizeWavBase64(rawWav, { targetRmsDb: -19.0, peakCeilingDb: -1.5 }),
        params
      );
      const normalized = tempoResult.normalized;
      attemptedChain.push(`edge-tts (${edgeVoice}): OK`);
      if (tempoResult.note) attemptedChain.push(`tempo: ${tempoResult.note}`);
      return {
        audioWavBase64: normalized.normalizedBase64,
        audioMimeType: 'audio/wav',
        voiceName: edgeVoice,
        voicePath: 'edge_tts',
        voicePathDetail: `edge-tts free fallback (${edgeVoice}) · normalized ${normalized.report.rmsDb} dBFS, ${normalized.report.clippedSamples} clipped.${tempoResult.note ? ` ${tempoResult.note}` : ''}`,
        loudness: normalized.report,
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
    voicePath: 'text_led',
    voicePathDetail: `Text-led fallback (no voiceover generated): ${summary}`,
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
