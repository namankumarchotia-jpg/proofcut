/**
 * Quality-pipeline pure logic (8 Dec 2026 quality-blocker fixes).
 *
 * Everything here is deterministic and unit-testable without ffmpeg:
 *  - snapping pacing-plan scene boundaries to detected shot cuts,
 *  - subject-centre estimation from tiny grayscale frames (motion +
 *    edge-energy centroid — a heuristic, NOT ML face tracking),
 *  - ASS subtitle generation for burned-in captions + credit,
 *  - parsing ffmpeg scene-detect / loudnorm output.
 */
import type { UploadSceneSegment } from './uploadReel';

const round2 = (n: number): number => Math.round(n * 100) / 100;

export interface SnapResult {
  segments: UploadSceneSegment[];
  snappedCount: number;
  /** Interior boundaries that had a detected cut within tolerance. */
  boundaryCount: number;
}

/**
 * Snap interior pacing boundaries to the nearest detected cut when one
 * lies within `toleranceSec`. Boundaries stay strictly increasing with
 * a minimum scene length, so a bad detection can never collapse or
 * reorder scenes. With no detected cuts the pacing grid is unchanged.
 */
export function snapSegmentBoundaries(
  segments: UploadSceneSegment[],
  detectedCutsSec: number[],
  toleranceSec = 0.75,
  minSceneSec = 0.5
): SnapResult {
  if (segments.length <= 1 || detectedCutsSec.length === 0) {
    return { segments, snappedCount: 0, boundaryCount: Math.max(0, segments.length - 1) };
  }
  const cuts = [...detectedCutsSec].filter((c) => Number.isFinite(c) && c > 0).sort((a, b) => a - b);
  const total = segments[segments.length - 1].endSec;
  const boundaries: number[] = [0];
  let snappedCount = 0;
  for (let i = 0; i < segments.length - 1; i++) {
    const planned = segments[i].endSec;
    const prev = boundaries[boundaries.length - 1];
    let chosen = planned;
    let bestDist = Infinity;
    for (const cut of cuts) {
      const dist = Math.abs(cut - planned);
      if (dist < bestDist) {
        bestDist = dist;
        if (dist <= toleranceSec) chosen = cut;
      }
    }
    // Keep monotonic with a minimum scene length and room for the rest.
    const remainingScenes = segments.length - 1 - i;
    const lo = prev + minSceneSec;
    const hi = total - remainingScenes * minSceneSec;
    const clamped = Math.min(Math.max(chosen, lo), Math.max(lo, hi));
    if (Math.abs(clamped - planned) > 0.01 && bestDist <= toleranceSec) snappedCount++;
    boundaries.push(round2(clamped));
  }
  boundaries.push(total);
  const out: UploadSceneSegment[] = [];
  for (let i = 0; i < segments.length; i++) {
    out.push({
      startSec: boundaries[i],
      endSec: boundaries[i + 1],
      durationSec: round2(boundaries[i + 1] - boundaries[i]),
    });
  }
  return { segments: out, snappedCount, boundaryCount: segments.length - 1 };
}

/** Parse `pts_time:` values from ffmpeg showinfo stderr (scene select). */
export function parseSceneDetectOutput(stderr: string): number[] {
  const cuts: number[] = [];
  const re = /pts_time:([0-9]+(?:\.[0-9]+)?)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(stderr || '')) !== null) {
    const t = Number(m[1]);
    // The first frame (t≈0) is not a cut.
    if (Number.isFinite(t) && t > 0.05) cuts.push(round2(t));
  }
  return [...new Set(cuts)].sort((a, b) => a - b);
}

export interface FocalEstimate {
  xNorm: number;
  yNorm: number;
  /** 0..1 — energy x concentration of motion/edge energy. Low = guess. */
  confidence: number;
  /** 0..1 — spatial concentration alone (1 = tight cluster). */
  concentration?: number;
  framesUsed: number;
}

/**
 * Estimate the subject centre from tiny grayscale frames.
 *
 * Weight per pixel = frame-to-frame motion (abs diff) + local edge
 * energy (gradient magnitude). The weighted centroid across frames is
 * the estimate. This finds "where the action/detail is"; it is NOT
 * face detection and the UI labels it as an adjustable estimate.
 * Returns null when there is no usable signal (e.g. a static frame).
 */
export function estimateFocalFromGrayFrames(
  frames: Uint8Array[],
  width: number,
  height: number
): FocalEstimate | null {
  if (frames.length === 0 || width < 4 || height < 4) return null;
  const size = width * height;
  let sumW = 0;
  let sumX = 0;
  let sumY = 0;
  let sumX2 = 0;
  let sumY2 = 0;
  let framesUsed = 0;
  for (let f = 0; f < frames.length; f++) {
    const frame = frames[f];
    if (frame.length < size) continue;
    const prev = f > 0 && frames[f - 1].length >= size ? frames[f - 1] : null;
    // Scene-cut frames diff everywhere and drag the centroid to centre;
    // skip frames whose mean motion is a cut, not subject movement.
    if (prev) {
      let motionSum = 0;
      for (let i = 0; i < size; i++) motionSum += Math.abs(frame[i] - prev[i]);
      if (motionSum / size > 28) continue;
    }
    let frameW = 0;
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const i = y * width + x;
        const edge =
          Math.abs(frame[i + 1] - frame[i - 1]) + Math.abs(frame[i + width] - frame[i - width]);
        const motion = prev ? Math.abs(frame[i] - prev[i]) * 2 : 0;
        const w = edge + motion;
        if (w < 24) continue; // ignore near-flat pixels
        const xn = x / (width - 1);
        const yn = y / (height - 1);
        sumW += w;
        sumX += w * xn;
        sumY += w * yn;
        sumX2 += w * xn * xn;
        sumY2 += w * yn * yn;
        frameW += w;
      }
    }
    if (frameW > 0) framesUsed++;
  }
  if (sumW <= 0 || framesUsed === 0) return null;
  const xNorm = sumX / sumW;
  const yNorm = sumY / sumW;
  // Confidence = energy x concentration. Energy alone (the old formula)
  // scored a busy uniform background as "confident" even though its
  // centroid is meaningless centre. Concentration comes from the
  // weighted spread around the centroid: uniform energy over [0,1]^2
  // has spread sqrt(1/12+1/12) ~= 0.408; a tight subject cluster is
  // near 0. Confidence is scaled so diffuse energy cannot pass the
  // caller's auto-focal threshold on energy alone.
  const varX = Math.max(0, sumX2 / sumW - xNorm * xNorm);
  const varY = Math.max(0, sumY2 / sumW - yNorm * yNorm);
  const spread = Math.sqrt(varX + varY);
  const concentration = Math.min(1, Math.max(0, 1 - spread / 0.408));
  const energy = Math.min(1, sumW / (framesUsed * size * 40));
  const confidence = energy * (0.15 + 0.85 * concentration);
  return {
    xNorm: Math.round(xNorm * 1000) / 1000,
    yNorm: Math.round(yNorm * 1000) / 1000,
    confidence: Math.round(confidence * 100) / 100,
    concentration: Math.round(concentration * 100) / 100,
    framesUsed,
  };
}

function assTime(sec: number): string {
  const s = Math.max(0, sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const whole = Math.floor(s % 60);
  const cs = Math.round((s - Math.floor(s)) * 100);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${h}:${pad(m)}:${pad(whole)}.${pad(Math.min(99, cs))}`;
}

function escapeAssText(text: string): string {
  return (text || '')
    .replace(/\\/g, '\\\\')
    .replace(/\{/g, '\\{')
    .replace(/\}/g, '\\}')
    .replace(/\r?\n/g, '\\N')
    .trim();
}

export interface AssSceneCaption {
  startSec: number;
  endSec: number;
  onScreenCaption: string;
}

/**
 * ASS subtitles for the 1080x1920 export: scene captions in the lower
 * safe zone (above the Instagram caption tray / action rail) and the
 * creator credit in small font at the very bottom. Font sizes are in
 * PlayRes units (1080x1920), so they scale with the export.
 */
export function buildAssCaptions(input: {
  scenes: AssSceneCaption[];
  creditOverlayText?: string | null;
  totalDurationSec: number;
  playResX?: number;
  playResY?: number;
}): string {
  const playResX = input.playResX ?? 1080;
  const playResY = input.playResY ?? 1920;
  const lines: string[] = [
    '[Script Info]',
    'Title: ProofCut burned captions',
    'ScriptType: v4.00+',
    `PlayResX: ${playResX}`,
    `PlayResY: ${playResY}`,
    'WrapStyle: 0',
    'ScaledBorderAndShadow: yes',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    // Caption: bold white, dark outline, bottom-centre. MarginV 430 lifts
    // it above the platform caption tray; MarginR 150 keeps wrapped text
    // clear of the right-hand action rail (like/comment/share column).
    'Style: Caption,DejaVu Sans,64,&H00FFFFFF,&H0000FFFF,&H00000000,&H96000000,-1,0,0,0,100,100,0,0,1,4,2,2,60,150,430,1',
    // Credit: small font, bottom-centre but above the tray occlusion zone
    // (MarginV 70 sat inside the platform caption tray and was hidden).
    'Style: Credit,DejaVu Sans,30,&H00E8E8E8,&H0000FFFF,&H00000000,&H96000000,0,0,0,0,100,100,0,0,1,2,1,2,60,150,330,1',
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ];
  for (const scene of input.scenes) {
    const text = escapeAssText(scene.onScreenCaption);
    if (!text) continue;
    const end = Math.max(scene.endSec, scene.startSec + 0.2);
    lines.push(
      `Dialogue: 0,${assTime(scene.startSec)},${assTime(end)},Caption,,0,0,0,,${text}`
    );
  }
  const credit = escapeAssText(input.creditOverlayText || '');
  if (credit) {
    lines.push(
      `Dialogue: 1,${assTime(0)},${assTime(Math.max(0.5, input.totalDurationSec))},Credit,,0,0,0,,${credit}`
    );
  }
  return lines.join('\n') + '\n';
}

export interface LoudnormMeasurement {
  inputI: number;
  inputTp: number;
  inputLra: number;
  inputThresh: number;
  targetOffset: number;
}

/** Parse the JSON block ffmpeg loudnorm prints with print_format=json. */
export function parseLoudnormJson(stderr: string): LoudnormMeasurement | null {
  if (!stderr) return null;
  const match = stderr.match(/\{[^{}]*"input_i"[^{}]*\}/s);
  if (!match) return null;
  try {
    const parsed = JSON.parse(match[0]) as Record<string, string>;
    const inputI = Number(parsed.input_i);
    const inputTp = Number(parsed.input_tp);
    if (!Number.isFinite(inputI) || !Number.isFinite(inputTp)) return null;
    return {
      inputI,
      inputTp,
      inputLra: Number(parsed.input_lra) || 0,
      inputThresh: Number(parsed.input_thresh) || 0,
      targetOffset: Number(parsed.target_offset) || 0,
    };
  } catch {
    return null;
  }
}

/** Exact, plain-language provider configuration detail (blocker 8). */
export function cloudflareConfigDetail(hasToken: boolean, hasAccountId: boolean): string {
  if (hasToken && hasAccountId) {
    return 'Cloudflare token + account id present in server env. Click Test to verify live access.';
  }
  if (hasToken && !hasAccountId) {
    return 'CLOUDFLARE_API_TOKEN is set but CLOUDFLARE_ACCOUNT_ID is missing. Add CLOUDFLARE_ACCOUNT_ID in AI Studio Secrets (Cloudflare dashboard → Workers AI → account id), then restart/Test.';
  }
  if (!hasToken && hasAccountId) {
    return 'CLOUDFLARE_ACCOUNT_ID is set but CLOUDFLARE_API_TOKEN is missing. Add CLOUDFLARE_API_TOKEN in AI Studio Secrets (free Workers AI token from dash.cloudflare.com), then restart/Test.';
  }
  return 'Not connected. Add BOTH CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID in AI Studio Secrets (free Workers AI token + account id from dash.cloudflare.com), then restart/Test.';
}

/**
 * Build scene segments from detected shot cuts: real cuts are primary
 * boundaries; each shot is subdivided evenly at the pacing rate.
 * Returns null when there are no usable cuts (caller keeps pacing grid).
 */
export const MIN_SCENE_SEC = 0.8;

export function buildShotSegments(
  totalSec: number,
  perSceneSec: number,
  detectedCutsSec: number[],
  maxScenes = 12,
  minSceneSec = MIN_SCENE_SEC
): { segments: UploadSceneSegment[]; cutsUsed: number } | null {
  if (totalSec <= 0) return null;
  // Merge near-duplicate detections (shot cut + silence start often land
  // within a few frames of each other): a kept cut must leave at least
  // minSceneSec on both sides, so no 0.2s flash scene can be produced.
  let cuts: number[] = [];
  for (const c of [...new Set(detectedCutsSec.map(round2))]
    .filter((c) => Number.isFinite(c) && c >= minSceneSec && c <= totalSec - minSceneSec)
    .sort((a, b) => a - b)) {
    if (cuts.length === 0 || c - cuts[cuts.length - 1] >= minSceneSec) cuts.push(c);
  }
  if (cuts.length === 0) return null;

  const build = (kept: number[]): UploadSceneSegment[] => {
    const bounds = [0, ...kept, totalSec];
    const segments: UploadSceneSegment[] = [];
    for (let i = 0; i < bounds.length - 1; i++) {
      const start = bounds[i];
      const end = bounds[i + 1];
      const len = end - start;
      // Subdivide at the pacing rate, but never below minSceneSec each.
      const parts = Math.max(
        1,
        Math.min(
          Math.round(len / Math.max(0.5, perSceneSec)),
          Math.floor(len / minSceneSec) || 1
        )
      );
      for (let j = 0; j < parts; j++) {
        const s = round2(start + (len * j) / parts);
        const e = j === parts - 1 ? round2(end) : round2(start + (len * (j + 1)) / parts);
        segments.push({ startSec: s, endSec: e, durationSec: round2(e - s) });
      }
    }
    return segments;
  };

  let segments = build(cuts);
  // Too many real cuts for the scene cap: thin them (keep every other,
  // evenly spread) instead of discarding every detected cut and falling
  // back to a blind pacing grid. Subdivision shrinks as cuts thin out.
  while (segments.length > maxScenes && cuts.length > 1) {
    cuts = cuts.filter((_, i) => i % 2 === 0);
    segments = build(cuts);
  }
  if (segments.length > maxScenes) {
    // Even one cut overflows (very fast pacing): keep the cut, drop the
    // pacing subdivision so real boundaries survive within the cap.
    const bounds = [0, ...cuts, totalSec];
    segments = bounds.slice(0, -1).map((start, i) => ({
      startSec: round2(start),
      endSec: round2(bounds[i + 1]),
      durationSec: round2(bounds[i + 1] - start),
    }));
    if (segments.length > maxScenes) return null;
  }
  return { segments, cutsUsed: cuts.length };
}

/**
 * Second-pass loudnorm filter from a measured first pass (linear mode
 * when the measured values allow it), resampled back to 48 kHz —
 * loudnorm internally upsamples to 192 kHz and without aresample the
 * AAC export lands at 96 kHz, which platforms re-encode or reject.
 * apad/atrim pins audio to the exact trim length (loudnorm + AAC
 * priming otherwise drifted exports ~0.1s past the claimed duration).
 */
export function buildTwoPassLoudnormFilter(
  measured: LoudnormMeasurement,
  trimLenSec: number
): string {
  const f = (n: number) => n.toFixed(2);
  return [
    `loudnorm=I=-14:TP=-1:LRA=11:measured_I=${f(measured.inputI)}` +
      `:measured_TP=${f(measured.inputTp)}:measured_LRA=${f(measured.inputLra)}` +
      `:measured_thresh=${f(measured.inputThresh)}:offset=${f(measured.targetOffset)}:linear=true`,
    'aresample=48000',
    'apad',
    `atrim=end=${trimLenSec.toFixed(3)}`,
    'asetpts=N/SR/TB',
  ].join(',');
}

export function buildSinglePassLoudnormFilter(trimLenSec: number): string {
  return `loudnorm=I=-14:TP=-1:LRA=11,aresample=48000,apad,atrim=end=${trimLenSec.toFixed(3)},asetpts=N/SR/TB`;
}

// ── Black / freeze-frame export QA ───────────────────────────────────

export interface TimedSegment { startSec: number; endSec: number; durationSec: number }

/** Parse ffmpeg blackdetect stderr: black_start/black_end/black_duration. */
export function parseBlackDetectOutput(stderr: string): TimedSegment[] {
  const out: TimedSegment[] = [];
  const re = /black_start:([0-9.]+)\s+black_end:([0-9.]+)\s+black_duration:([0-9.]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(stderr || '')) !== null) {
    out.push({ startSec: round2(Number(m[1])), endSec: round2(Number(m[2])), durationSec: round2(Number(m[3])) });
  }
  return out;
}

/** Parse ffmpeg freezedetect stderr (lavfi.freezedetect.freeze_start/end/duration). */
export function parseFreezeDetectOutput(stderr: string): TimedSegment[] {
  const starts: number[] = [];
  const out: TimedSegment[] = [];
  const re = /freeze_(start|end|duration):\s*([0-9.]+)/g;
  let m: RegExpExecArray | null;
  let pendingStart: number | null = null;
  let pendingDur: number | null = null;
  while ((m = re.exec(stderr || '')) !== null) {
    const v = Number(m[2]);
    if (m[1] === 'start') pendingStart = v;
    else if (m[1] === 'duration') pendingDur = v;
    else if (m[1] === 'end' && pendingStart != null) {
      out.push({
        startSec: round2(pendingStart),
        endSec: round2(v),
        durationSec: round2(pendingDur ?? v - pendingStart),
      });
      pendingStart = null;
      pendingDur = null;
    }
  }
  void starts;
  return out;
}

export interface BlackFreezeAssessment {
  blackSec: number;
  longestFreezeSec: number;
  warnings: string[];
}

/**
 * Assess black/freeze segments. Warnings, not hard failures: black or
 * frozen frames can be intentional (text cards, held stills, fades).
 * The QA note surfaces them so a human approves knowingly.
 */
export function assessBlackFreeze(input: {
  black: TimedSegment[];
  freeze: TimedSegment[];
  totalDurationSec: number;
  /** Animated stills freeze by design; skip freeze warnings for them. */
  expectFreeze?: boolean;
}): BlackFreezeAssessment {
  const blackSec = round2(input.black.reduce((a, s) => a + s.durationSec, 0));
  const longestFreezeSec = input.freeze.reduce((a, s) => Math.max(a, s.durationSec), 0);
  const warnings: string[] = [];
  const total = Math.max(0.1, input.totalDurationSec);
  if (blackSec >= 1 || blackSec / total > 0.25) {
    warnings.push(
      `Export QA: ${blackSec}s of near-black frames detected (${Math.round((blackSec / total) * 100)}% of the reel) — check the source/crop if that was not intentional.`
    );
  }
  if (!input.expectFreeze && longestFreezeSec >= 3) {
    warnings.push(
      `Export QA: picture freezes for ${round2(longestFreezeSec)}s (longest still segment) — check for a stalled source clip if that was not intentional.`
    );
  }
  return { blackSec, longestFreezeSec: round2(longestFreezeSec), warnings };
}

/**
 * True only when an ffmpeg failure is specifically the loudnorm filter
 * (missing filter / init failure / bad measured values). The encode
 * fallback to unlevelled audio must fire ONLY for these — retrying on
 * any failure masks crop/codec/timeout errors and doubles render time.
 */
export function isLoudnormFailure(err: unknown): boolean {
  const e = err as { message?: string; stderr?: string; stdout?: string; killed?: boolean; signal?: string };
  if (!e || e.killed || e.signal) return false; // timeout/kill is not loudnorm
  const text = `${e.message ?? ''}\n${e.stderr ?? ''}\n${e.stdout ?? ''}`.toLowerCase();
  if (!text.includes('loudnorm')) return false;
  return (
    text.includes('no such filter') ||
    text.includes('error initializing') ||
    text.includes('error reinitializing') ||
    text.includes('invalid argument') ||
    text.includes('failed to configure') ||
    text.includes('measured_')
  );
}
