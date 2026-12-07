import { useEffect, useMemo, useState } from 'react';
import { BEAT_DETECTOR_METHOD_LABEL } from '../lib/audioProcessing';
import type { ReelRun } from '../types/studio';

interface TimelineWaveformTrackProps {
  run: ReelRun;
  musicMediaUrl?: string;
}

const WAVEFORM_BAR_COUNT = 84;

/**
 * Extracts real amplitude peaks [0..1] from a PCM16 WAV data payload (base64).
 * Returns null if missing or invalid — never fabricates audio energy.
 */
function extractWavBase64Peaks(wavBase64: string, barCount: number): number[] | null {
  try {
    const bin = atob(wavBase64);
    if (bin.length < 44) return null;
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const view = new DataView(bytes.buffer);

    // Find 'data' subchunk safely
    let offset = 12;
    let dataOffset = 44;
    let dataSize = bytes.length - 44;
    while (offset + 8 <= bytes.length) {
      const id =
        String.fromCharCode(bytes[offset]) +
        String.fromCharCode(bytes[offset + 1]) +
        String.fromCharCode(bytes[offset + 2]) +
        String.fromCharCode(bytes[offset + 3]);
      const chunkSize = view.getUint32(offset + 4, true);
      if (id === 'data') {
        dataOffset = offset + 8;
        dataSize = Math.min(chunkSize, bytes.length - dataOffset);
        break;
      }
      offset += 8 + chunkSize + (chunkSize % 2);
    }

    const totalSamples = Math.floor(dataSize / 2);
    if (totalSamples < barCount) return null;

    const bucketSize = Math.floor(totalSamples / barCount);
    const peaks: number[] = [];
    let maxPeak = 0.0001;

    for (let b = 0; b < barCount; b++) {
      const startSample = b * bucketSize;
      const endSample = b === barCount - 1 ? totalSamples : startSample + bucketSize;
      let peak = 0;
      const stride = Math.max(1, Math.floor((endSample - startSample) / 80));
      for (let s = startSample; s < endSample; s += stride) {
        const byteIdx = dataOffset + s * 2;
        if (byteIdx + 1 >= bytes.length) break;
        const val = Math.abs(view.getInt16(byteIdx, true)) / 32768;
        if (val > peak) peak = val;
      }
      peaks.push(peak);
      if (peak > maxPeak) maxPeak = peak;
    }

    return peaks.map((p) => Number((p / maxPeak).toFixed(3)));
  } catch {
    return null;
  }
}

/**
 * Downsamples an AudioBuffer's first channel into normalized [0..1] amplitude peaks.
 */
function extractAudioBufferPeaks(buffer: AudioBuffer, barCount: number): number[] {
  const channel = buffer.getChannelData(0);
  const bucketSize = Math.max(1, Math.floor(channel.length / barCount));
  const peaks: number[] = [];
  let maxPeak = 0.0001;

  for (let b = 0; b < barCount; b++) {
    const start = b * bucketSize;
    const end = b === barCount - 1 ? channel.length : Math.min(channel.length, start + bucketSize);
    let peak = 0;
    const stride = Math.max(1, Math.floor((end - start) / 80));
    for (let i = start; i < end; i += stride) {
      const abs = Math.abs(channel[i]);
      if (abs > peak) peak = abs;
    }
    peaks.push(peak);
    if (peak > maxPeak) maxPeak = peak;
  }
  return peaks.map((p) => Number((p / maxPeak).toFixed(3)));
}

export function TimelineWaveformTrack({ run, musicMediaUrl }: TimelineWaveformTrackProps) {
  const [musicPeaks, setMusicPeaks] = useState<number[] | null>(null);

  const voicePeaks = useMemo(() => {
    if (!run.audioWavBase64) return null;
    return extractWavBase64Peaks(run.audioWavBase64, WAVEFORM_BAR_COUNT);
  }, [run.audioWavBase64]);

  useEffect(() => {
    let cancelled = false;
    setMusicPeaks(null);
    if (!musicMediaUrl || typeof window === 'undefined') return;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    let ctx: AudioContext | null = null;
    (async () => {
      try {
        const resp = await fetch(musicMediaUrl);
        if (!resp.ok) return;
        const arrBuf = await resp.arrayBuffer();
        ctx = new AudioCtx();
        const decoded = await ctx.decodeAudioData(arrBuf);
        if (!cancelled) {
          setMusicPeaks(extractAudioBufferPeaks(decoded, WAVEFORM_BAR_COUNT));
        }
      } catch {
        // Ignore decode failure gracefully; real voiceover/beat ticks still render honestly
      } finally {
        ctx?.close().catch(() => {});
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [musicMediaUrl]);

  const { cuts, totalDur } = useMemo(() => {
    let cursor = 0;
    const total = run.scenes.reduce((s, sc) => s + sc.durationSec, 0) || 1;
    const items = run.scenes.map((sc) => {
      const start = Number(cursor.toFixed(2));
      cursor += sc.durationSec;
      const end = Number(cursor.toFixed(2));
      return {
        sceneNumber: sc.sceneNumber,
        start,
        end,
        durationSec: sc.durationSec,
        beatCount: sc.beatCount,
        beatSynced: sc.beatSynced,
        leftPct: (start / total) * 100,
        widthPct: Math.max(4, (sc.durationSec / total) * 100),
      };
    });
    return { cuts: items, totalDur: total };
  }, [run.scenes]);

  const bpm = run.musicTrack?.bpm ?? null;
  const observedBeats = run.musicTrack?.beatTimestampsSec ?? run.beatTimestampsSec;
  const beatGridLines = useMemo(() => {
    const lines: { pct: number; timeSec: number; isDownbeat: boolean; label?: string }[] = [];
    if (observedBeats && observedBeats.length > 0 && bpm && bpm > 0) {
      const filtered = observedBeats.filter((t) => t >= 0 && t < totalDur);
      const step = filtered.length > 48 ? 2 : 1;
      for (let i = 0; i < filtered.length; i += step) {
        const t = filtered[i];
        const pct = (t / totalDur) * 100;
        if (pct > 99.5) break;
        const isDownbeat = i % 4 === 0;
        lines.push({
          pct,
          timeSec: t,
          isDownbeat,
          label: isDownbeat ? `${t.toFixed(1)}s` : undefined,
        });
      }
    } else if (bpm && bpm > 0) {
      const beatSec = 60 / bpm;
      const totalBeats = Math.floor(totalDur / beatSec);
      const step = totalBeats > 48 ? 2 : 1;
      for (let b = 0; b <= totalBeats; b += step) {
        const t = b * beatSec;
        const pct = (t / totalDur) * 100;
        if (pct > 99.5) break;
        const isDownbeat = b % 4 === 0;
        lines.push({
          pct,
          timeSec: t,
          isDownbeat,
          label: isDownbeat ? `${t.toFixed(1)}s` : undefined,
        });
      }
    } else {
      const stepSec = totalDur > 20 ? 2 : 1;
      for (let t = 0; t <= totalDur; t += stepSec) {
        const pct = (t / totalDur) * 100;
        if (pct > 99.5) break;
        lines.push({
          pct,
          timeSec: t,
          isDownbeat: t % (stepSec * 2) === 0,
          label: `${t}s`,
        });
      }
    }
    return lines;
  }, [bpm, observedBeats, totalDur]);

  if (run.scenes.length === 0) return null;

  const hasVoice = Boolean(voicePeaks && voicePeaks.length > 0);
  const hasMusic = Boolean(musicPeaks && musicPeaks.length > 0);

  return (
    <div className="space-y-2 text-[11px] font-mono">
      {/* 1. Time & Beat Grid Ruler */}
      <div className="border border-[#2a2a33] bg-[#0c0c0f]">
        <div className="relative h-6 border-b border-[#25252e] px-1 overflow-hidden">
          {beatGridLines.map((gl, idx) => (
            <div
              key={idx}
              style={{ left: `${gl.pct}%` }}
              className="absolute top-0 bottom-0 flex flex-col justify-between pointer-events-none"
            >
              <span
                className={`block w-px ${
                  gl.isDownbeat ? 'h-2.5 bg-[#d9a441]' : 'h-1.5 bg-[#3e3e48]'
                }`}
              />
              {gl.label && (
                <span className="text-[9px] text-[#8f8d85] -translate-x-1/2 pl-2 whitespace-nowrap tabular-nums">
                  {gl.label}
                </span>
              )}
            </div>
          ))}
          <span className="absolute right-1.5 top-0.5 text-[9px] text-[#8f8d85] tabular-nums">
            {Number(totalDur.toFixed(2))}s
          </span>
        </div>

        {/* 2. Video / Scene Cut Lane with Vertical Beat Grid */}
        <div className="relative border-b border-[#25252e]">
          {beatGridLines.map((gl, idx) => (
            <div
              key={`cut-grid-${idx}`}
              style={{ left: `${gl.pct}%` }}
              className={`absolute top-0 bottom-0 w-px pointer-events-none ${
                gl.isDownbeat ? 'bg-[#d9a441]/25' : 'bg-[#23232b]'
              }`}
            />
          ))}
          <div className="relative flex w-full">
            {cuts.map((c) => (
              <div
                key={c.sceneNumber}
                style={{ width: `${c.widthPct}%` }}
                className="border-r last:border-r-0 border-[#383844] px-2 py-2 bg-[#141418]/90 min-w-0"
              >
                <div className="font-semibold text-[#f3f2ee] truncate tabular-nums">
                  S{c.sceneNumber} · {c.start}s
                </div>
                <div className="text-[#a8a69e] truncate tabular-nums">
                  {c.beatSynced && c.beatCount ? `${c.beatCount} beats` : `${c.durationSec}s`}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 3. Real Audio Waveform Lane + Beat Grid Overlay */}
        <div className="relative h-16 bg-[#09090b] px-1.5 py-2 flex flex-col justify-between">
          {beatGridLines.map((gl, idx) => (
            <div
              key={`wave-grid-${idx}`}
              style={{ left: `${gl.pct}%` }}
              className={`absolute top-0 bottom-0 w-px pointer-events-none ${
                gl.isDownbeat ? 'bg-[#d9a441]/30' : 'bg-[#1f1f27]'
              }`}
            />
          ))}

          <div className="relative z-10 flex items-center justify-between text-[9px] text-[#8f8d85]">
            <span>
              {hasVoice && hasMusic
                ? 'WAVEFORM: VOICEOVER (GOLD) + LICENSED MUSIC (MUTED)'
                : hasVoice
                ? 'WAVEFORM: VOICEOVER PCM16'
                : hasMusic
                ? 'WAVEFORM: LICENSED MUSIC TRACK'
                : run.musicTrack
                ? 'BEAT GRID ACTIVE (MUSIC WAVEFORM DECODE UNAVAILABLE)'
                : 'AUDIO TRACK: NONE (TEXT-LED TIMED CUTS)'}
            </span>
            <span className="tabular-nums text-[#d9a441]">
              {bpm ? `${bpm} BPM · 1 beat = ${(60 / bpm).toFixed(3)}s` : '1s time grid'}
            </span>
          </div>

          {hasVoice || hasMusic ? (
            <div className="relative z-10 flex items-end gap-[2px] h-8 w-full">
              {Array.from({ length: WAVEFORM_BAR_COUNT }).map((_, i) => {
                const vAmp = voicePeaks?.[i] ?? 0;
                const mAmp = musicPeaks?.[i] ?? 0;
                const hasV = vAmp > 0.02;
                const hPct = Math.max(8, Math.round(Math.max(vAmp, mAmp * 0.72) * 100));
                return (
                  <div
                    key={i}
                    className={`flex-1 min-w-[1px] transition-none ${
                      hasV ? 'bg-[#d9a441]' : 'bg-[#686660]'
                    }`}
                    style={{ height: `${hPct}%` }}
                  />
                );
              })}
            </div>
          ) : (
            <div className="relative z-10 flex items-center h-8 w-full">
              <div className="w-full h-px bg-[#2b2b34]" />
            </div>
          )}
        </div>
      </div>

      <p className="text-[#8f8d85] tabular-nums">
        Cut timestamps: {cuts.map((c) => `${c.start}s`).join(' → ')} → {Number(totalDur.toFixed(2))}s total
        {bpm ? ` · 1 beat = ${(60 / bpm).toFixed(3)}s` : ''}
      </p>
      {run.musicTrack && (
        <p className="text-[10px] text-[#686660] tabular-nums">
          Beat detection: {run.musicTrack.beatDetectorMethod ?? BEAT_DETECTOR_METHOD_LABEL}
          {observedBeats && observedBeats.length > 0 ? ` (${observedBeats.length} observed onsets)` : ''}
        </p>
      )}
    </div>
  );
}
