/**
 * Batch 27C — BGM stem decode for audio-hook evidence.
 *
 * The pipeline measurement point (geminiPipeline, after BGM arrange +
 * eyes/ears, before approval audits) and the guided-take re-measure
 * both need the BGM stem as PCM16 so src/lib/audioHookEvidence can
 * measure the stem level, the in-mix level (stem x render gain) and
 * the premix onset/masking. This helper decodes the first seconds of
 * the stem file with ffmpeg, looping the input exactly as
 * serverRender loops music (`-stream_loop -1`), so a short raw track
 * covers the hook + first-word window the same way the render will.
 * When arrangement ran, the caller passes the arranged WAV (envelope
 * already baked in); the render gain is applied in the evidence
 * measurement, not here, so the stem level stays pre-gain and honest.
 *
 * Honest nulls: missing file, decode failure or too-short output all
 * return null with a plain reason — the evidence then records BGM
 * masking / mix onset as unmeasured, disclosed, never fabricated.
 * Analysis only: nothing here clears music rights, and no provider
 * quota is spent (local ffmpeg decode of an already-sourced file).
 */
import { execFile, spawnSync } from 'child_process';
import { promisify } from 'util';
import { confinedStagedPath, isSafeLocalStagedPath } from './ffprobeVerify';

const execFileAsync = promisify(execFile);

/** Seconds of stem decoded: hook window + first-word window headroom. */
export const BGM_STEM_DECODE_SEC = 5;
export const BGM_STEM_SAMPLE_RATE = 48000;

export interface BgmStemDecodeResult {
  /** PCM16 WAV (stereo, 48kHz) base64, or null when unmeasurable. */
  bgmWavBase64: string | null;
  /** Plain-language provenance / failure reason for the run record. */
  note: string;
}

/**
 * Batch 86 owner fix (batch85 hunt #1, WORST): the argv builder
 * refuses non-local/screened paths (an https guarantee-phone URL
 * spliced into argv before) and decodeSec is a finite integer
 * clamped 1..10 (NaN templated '-t NaN' before). Entry points
 * below additionally confine the real path to staged storage and
 * pin the binary to system ffmpeg — a caller ffmpegPath is never
 * executed (it ran verbatim before) and never even read, so a
 * throwing getter on it cannot echo.
 */
export function bgmStemDecodeArgs(filePath: string, decodeSec = BGM_STEM_DECODE_SEC): string[] {
  if (!isSafeLocalStagedPath(filePath)) {
    throw new Error('BGM stem path is not a safe local path (withheld).');
  }
  const sec = Number.isFinite(decodeSec)
    ? Math.min(10, Math.max(1, Math.round(decodeSec))) : BGM_STEM_DECODE_SEC;
  return [
    '-v', 'error',
    // Mirror serverRender's music input: short tracks loop.
    '-stream_loop', '-1',
    '-t', String(sec),
    '-i', filePath,
    '-vn',
    '-ac', '2',
    '-ar', String(BGM_STEM_SAMPLE_RATE),
    '-c:a', 'pcm_s16le',
    '-f', 'wav',
    '-',
  ];
}

function resultFromBuffer(buf: Buffer | null): BgmStemDecodeResult {
  // A usable decode holds at least ~0.25s of stereo PCM16 plus header.
  // Batch 86: the file path is never echoed into the note.
  if (!buf || buf.byteLength < BGM_STEM_SAMPLE_RATE / 2) {
    return {
      bgmWavBase64: null,
      note: 'BGM stem decode produced too little PCM (path withheld); BGM masking and mix onset unmeasured, disclosed.',
    };
  }
  return {
    bgmWavBase64: buf.toString('base64'),
    note:
      `BGM stem decoded for hook measurement (first ${BGM_STEM_DECODE_SEC}s, looped as render loops music, ` +
      'pre-gain; render gain applied in the evidence measurement).',
  };
}

interface StemParams { filePath: string; timeoutMs: number; decodeSec?: number }
function stemParams(params: unknown): StemParams | { note: string } {
  let filePath: unknown; let timeoutMs: unknown; let decodeSec: unknown;
  try {
    const rec = params as Record<string, unknown>;
    filePath = rec?.filePath; timeoutMs = rec?.timeoutMs; decodeSec = rec?.decodeSec;
  } catch {
    return { note: 'BGM stem parameters corrupt (withheld); BGM masking and mix onset unmeasured, disclosed.' };
  }
  if (!filePath) {
    return { note: 'No BGM stem file resolved; BGM masking and mix onset unmeasured, disclosed.' };
  }
  const confined = confinedStagedPath(filePath, { maxBytes: 1024 * 1024 * 1024 });
  if (!confined) {
    return { note: 'BGM stem file missing on disk or outside staged creator storage (path withheld); BGM masking and mix onset unmeasured, disclosed.' };
  }
  return {
    filePath: confined,
    // Finite ceiling: unbounded/NaN timeouts leaked into execFile.
    timeoutMs: Number.isFinite(timeoutMs)
      ? Math.min(15_000, Math.max(1_000, Math.round(timeoutMs as number))) : 15_000,
    decodeSec: typeof decodeSec === 'number' ? decodeSec : undefined,
  };
}

/** Async decode for the generation pipeline. Never throws. */
export async function decodeBgmStemForHookMeasure(params: {
  filePath: string | null | undefined;
  /** Ignored since batch 86: binary pinned to system ffmpeg. */
  ffmpegPath?: string;
  timeoutMs?: number;
  decodeSec?: number;
}): Promise<BgmStemDecodeResult> {
  const p = stemParams(params);
  if ('note' in p) return { bgmWavBase64: null, note: p.note };
  try {
    const { stdout } = await execFileAsync(
      'ffmpeg',
      bgmStemDecodeArgs(p.filePath, p.decodeSec),
      {
        timeout: p.timeoutMs,
        encoding: 'buffer',
        // 10s cap x 48kHz x 2ch x 2 bytes ≈ 1.9 MB; cap above that.
        maxBuffer: 8 * 1024 * 1024,
      },
    );
    return resultFromBuffer(stdout as unknown as Buffer);
  } catch (err) {
    // execFile errors embed the command line (path included):
    // never echo them, screened or not.
    const reason = err instanceof Error && /ENOENT/.test(err.message)
      ? 'ffmpeg not available' : 'ffmpeg decode failed';
    return {
      bgmWavBase64: null,
      note: `BGM stem decode failed (${reason}); BGM masking and mix onset unmeasured, disclosed.`,
    };
  }
}

/** Sync decode for the guided-take re-measure (bounded, never throws). */
export function decodeBgmStemForHookMeasureSync(params: {
  filePath: string | null | undefined;
  /** Ignored since batch 86: binary pinned to system ffmpeg. */
  ffmpegPath?: string;
  timeoutMs?: number;
  decodeSec?: number;
}): BgmStemDecodeResult {
  const p = stemParams(params);
  if ('note' in p) return { bgmWavBase64: null, note: p.note };
  const res = spawnSync(
    'ffmpeg',
    bgmStemDecodeArgs(p.filePath, p.decodeSec),
    { timeout: p.timeoutMs, maxBuffer: 8 * 1024 * 1024 },
  );
  if (res.error || res.status !== 0) {
    const reason = res.error && /ENOENT/.test(res.error.message)
      ? 'ffmpeg not available' : 'ffmpeg decode failed';
    return {
      bgmWavBase64: null,
      note: `BGM stem decode failed (${reason}); BGM masking and mix onset unmeasured, disclosed.`,
    };
  }
  return resultFromBuffer(res.stdout);
}
