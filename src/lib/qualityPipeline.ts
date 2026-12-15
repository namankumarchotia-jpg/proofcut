/**
 * Quality-pipeline pure logic (8 Dec 2026 quality-blocker fixes).
 *
 * Everything here is deterministic and unit-testable without ffmpeg:
 *  - snapping pacing-plan scene boundaries to detected shot cuts,
 *  - subject-centre estimation from tiny grayscale frames (motion +
 *    edge-energy centroid — a heuristic, NOT ML face tracking),
 *  - ASS subtitle generation for burned-in captions,
 *  - parsing ffmpeg scene-detect / loudnorm output.
 */
import type { UploadSceneSegment } from './uploadReel';
import { ownerClaimLabelUnsafe, ownerDigitPhoneHit } from './ownerTextFold';

const round2 = (n: number): number => Math.round(n * 100) / 100;

// ── Batch 49 owner fixes: fail-closed validation ────────────────────
// Corrupt/absurd/sensitive input never reaches an ASS file, an ffmpeg
// filter string, or a QA pass. Bounds mirror the batch-48 strict
// guards (segments/cuts <=100/1000, times <=3600s, focal <=256px/120
// frames) so no caller can loop/OOM this module.
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}]/u;
const DIGIT_RANGES = [0x0660,0x06f0,0x07c0,0x0966,0x09e6,0x0a66,0x0ae6,0x0b66,0x0be6,0x0c66,0x0ce6,0x0d66,0x0de6,0x0e50,0x0ed0,0x0f20,0x1040,0x1090,0x17e0,0x1810,0x1946,0x19d0,0x1a80,0x1a90,0x1b50,0x1bb0,0x1c40,0x1c50,0xa620,0xa8d0,0xa900,0xa9d0,0xa9f0,0xaa50,0xabf0,0xff10];
const DIGITS: Record<string, string> = {};
for (const base of DIGIT_RANGES) for (let d = 0; d <= 9; d++) DIGITS[String.fromCodePoint(base + d)] = String(d);
'⁰¹²³⁴⁵⁶⁷⁸⁹'.split('').forEach((ch, i) => { DIGITS[ch] = String(i); });
'₀₁₂₃₄₅₆₇₈₉'.split('').forEach((ch, i) => { DIGITS[ch] = String(i); });
const normalizeDigits = (t: string) => t.replace(/./gu, (ch) => DIGITS[ch] ?? ch);
export function sensitiveTextHit(text: string): boolean {
  // Batch 114 (batch113 hunt #1): owner-fold belt over the older
  // copy — secret/token label+code incl. squashed/leet forms
  // (secret_hunter2, s3cret, tokenabc123), guaranteeing, leet
  // clearance (cl34red), disregard/forget/override injection and
  // spelled phone (ownerClaimLabelUnsafe) plus digit-script
  // phone in any script (ownerDigitPhoneHit) are sensitive, so
  // such caption text withholds the ASS burn generic, never a
  // Dialogue line in the exported captions. Bare secret/token
  // noun prose ("secret ingredient", "queue token counter",
  // "cleared the desk") and a clean licence label (CC-BY 4.0,
  // verbatim data, never "cleared") stay burnable. The older
  // email/phone/credential copy below is kept defence-in-depth.
  if (typeof text !== 'string') return true;
  return ownerClaimLabelUnsafe(text) || ownerDigitPhoneHit(text)
    || /[\w.+-]+@[\w-]+\.[\w.]+/.test(text)
    || (normalizeDigits(text).match(/\d[\d -]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || /\b(otp|cvv|password|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text);
}
/** Batch 62: guarantee/clearance/injection caption text is never burned. */
const CAPTION_CLAIM = /\bguarantee[ds]?\b|\b(all rights cleared|rights cleared|cleared for (commercial|use)|fully cleared|licen[cs]e cleared|clearance granted)\b|ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
const segShapeOk = (v: unknown): v is TimedSegment[] =>
  Array.isArray(v) && v.length <= 1000 && v.every((x) => isRec(x)
    && fin(x.startSec) && fin(x.endSec) && fin(x.durationSec)
    && x.startSec >= 0 && x.endSec > x.startSec && x.endSec <= 3600
    && Math.abs(x.durationSec - (x.endSec - x.startSec)) <= 0.05);
const loudnormOk = (m: unknown): m is LoudnormMeasurement => isRec(m)
  && fin(m.inputI) && m.inputI >= -70 && m.inputI <= 0
  && fin(m.inputTp) && m.inputTp >= -70 && m.inputTp <= 10
  && fin(m.inputLra) && m.inputLra >= 0 && m.inputLra <= 50
  && fin(m.inputThresh) && m.inputThresh >= -100 && m.inputThresh <= 0
  && fin(m.targetOffset) && Math.abs(m.targetOffset) <= 50;
const trimOk = (v: unknown): v is number => fin(v) && v > 0 && v <= 3600;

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
  // Batch 49: corrupt grid/cuts/tolerance keeps the pacing grid
  // unchanged (no snap claimed) instead of snapping NaN boundaries.
  const gridOk = Array.isArray(segments) && segments.length > 0 && segments.length <= 100
    && segments.every((x, i) => isRec(x) && fin(x.startSec) && fin(x.endSec)
      && fin(x.durationSec) && x.startSec >= 0 && x.endSec > x.startSec
      && x.endSec <= 3600 && Math.abs(x.durationSec - (x.endSec - x.startSec)) <= 0.05
      && (i === 0 ? Math.abs(x.startSec) <= 0.01
        : Math.abs(x.startSec - segments[i - 1].endSec) <= 0.05));
  if (!gridOk || !Array.isArray(detectedCutsSec) || detectedCutsSec.length > 1000
    || detectedCutsSec.some((c) => !fin(c) || c < 0 || c > 3600)
    || !fin(toleranceSec) || toleranceSec < 0 || toleranceSec > 5
    || !fin(minSceneSec) || minSceneSec < 0.1 || minSceneSec > 10
    || segments[segments.length - 1].endSec < segments.length * minSceneSec) {
    const safe = Array.isArray(segments) ? segments : [];
    return { segments: safe, snappedCount: 0, boundaryCount: Math.max(0, safe.length - 1) };
  }
  if (segments.length <= 1 || detectedCutsSec.length === 0) {
    return { segments, snappedCount: 0, boundaryCount: Math.max(0, segments.length - 1) };
  }
  const cuts = [...detectedCutsSec].filter((c) => c > 0).sort((a, b) => a - b);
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
  if (typeof stderr !== 'string' || stderr.length > 1_000_000) return [];
  const cuts: number[] = [];
  // Batch 62: pts_time:1e3 is not a 1s cut — the number must end
  // the token (no exponent/letter/dot tail).
  const re = /pts_time:([0-9]+(?:\.[0-9]+)?)(?![0-9a-zA-Z.+\-])/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(stderr)) !== null && cuts.length < 1000) {
    const t = Number(m[1]);
    // The first frame (t≈0) is not a cut; absurd times are corrupt.
    if (Number.isFinite(t) && t > 0.05 && t <= 3600) cuts.push(round2(t));
  }
  return [...new Set(cuts)].sort((a, b) => a - b).slice(0, 1000);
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
  // Batch 49: bounded dims/frames/exact frame size — 1e9 dims or an
  // unbounded frame list must never loop/OOM; corrupt = unmeasured.
  if (!Array.isArray(frames) || frames.length === 0 || frames.length > 120
    || !Number.isInteger(width) || !Number.isInteger(height)
    || width < 4 || width > 256 || height < 4 || height > 256
    || frames.some((f) => !(f instanceof Uint8Array) || f.length !== width * height)) {
    return null;
  }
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
  // Batch 39: corrupt/absurd timing throws (caller reports burn
  // unavailable, disclosed) instead of emitting NaN/absurd cues.
  if (typeof sec !== 'number' || !Number.isFinite(sec) || sec < 0 || sec > 3600) {
    throw new Error('assTime: seconds must be finite and within 0..3600.');
  }
  const s = sec;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const whole = Math.floor(s % 60);
  const cs = Math.round((s - Math.floor(s)) * 100);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${h}:${pad(m)}:${pad(whole)}.${pad(Math.min(99, cs))}`;
}

function escapeAssText(text: string): string {
  // Batch 39: strip bidi/invisible/control chars (same rule as
  // assBuilder.escapeAssText; ZWNJ/ZWJ kept for Indic shaping).
  return (typeof text === 'string' ? text : '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g, '')
    .replace(/[\u00ad\u034f\u061c\u180b-\u180f\u200b\u200e\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb]/g, '')
    .replace(/\t/g, ' ')
    .replace(/[\u2028\u2029]/g, '\n')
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
 * safe zone (above the Instagram caption tray / action rail). Font sizes are in
 * PlayRes units (1080x1920), so they scale with the export.
 */
function buildAssCaptionsInner(input: {
  scenes: AssSceneCaption[];
  totalDurationSec: number;
  playResX?: number;
  playResY?: number;
}): string {
  // Batch 49: PlayRes is spliced into the ASS header, so it must be a
  // bounded integer (a newline string injected a Dialogue line), and
  // a sensitive/corrupt caption is never burned. Throwing is the
  // disclosed path: the burn caller catches and keeps the overlay.
  if (!isRec(input) || !Array.isArray(input.scenes)
    || input.scenes.length === 0 || input.scenes.length > 100
    || !trimOk(input.totalDurationSec)
    // Batch 62: absurd PlayRes (16x7680, 1e9) rejected; portrait
    // export band only, mirroring the batch61 strict guard.
    || (input.playResX !== undefined && (!Number.isInteger(input.playResX)
      || input.playResX < 720 || input.playResX > 2160))
    || (input.playResY !== undefined && (!Number.isInteger(input.playResY)
      || input.playResY < 1280 || input.playResY > 3840))) {
    throw new Error('buildAssCaptions: scenes/total/PlayRes corrupt — caption burn withheld.');
  }
  let prevEndSec = -Infinity;
  for (const scene of input.scenes) {
    // Batch 62: overlapping/out-of-order scenes, end past total
    // (previously clamped silently), and guarantee/clearance/
    // injection captions all withhold the burn.
    if (!isRec(scene) || !fin(scene.startSec) || !fin(scene.endSec)
      || scene.startSec < 0 || scene.endSec <= scene.startSec
      || scene.endSec > 3600 || scene.startSec >= input.totalDurationSec
      || scene.endSec > input.totalDurationSec + 0.001
      || scene.startSec < prevEndSec - 0.001
      || typeof scene.onScreenCaption !== 'string'
      || scene.onScreenCaption.length > 300
      || INVISIBLE.test(scene.onScreenCaption)
      || sensitiveTextHit(scene.onScreenCaption)
      || CAPTION_CLAIM.test(scene.onScreenCaption)) {
      throw new Error('buildAssCaptions: scene timing/caption corrupt or sensitive — caption burn withheld.');
    }
    prevEndSec = scene.endSec;
  }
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
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ];
  let dialogue = 0;
  for (const scene of input.scenes) {
    const text = escapeAssText(scene.onScreenCaption);
    if (!text) continue;
    // Batch 62: exact validated end — no silent clamp/extension.
    const end = scene.endSec;
    dialogue++;
    lines.push(
      `Dialogue: 0,${assTime(scene.startSec)},${assTime(end)},Caption,,0,0,0,,${text}`
    );
  }
  if (dialogue === 0) {
    throw new Error('buildAssCaptions: no usable caption text — caption burn withheld.');
  }
  return lines.join('\n') + '\n';
}

/**
 * Batch 114: snapshot input/scenes getter-safely — a throwing
 * scenes/caption getter throws only the generic burn-withheld
 * error, never echoing the getter's message.
 */
export function buildAssCaptions(input: {
  scenes: AssSceneCaption[];
  totalDurationSec: number;
  playResX?: number;
  playResY?: number;
}): string {
  try {
    return buildAssCaptionsInner(input);
  } catch {
    throw new Error('buildAssCaptions: input corrupt or sensitive — caption burn withheld.');
  }
}

export interface LoudnormMeasurement {
  inputI: number;
  inputTp: number;
  inputLra: number;
  inputThresh: number;
  targetOffset: number;
}

/** Parse the JSON block ffmpeg loudnorm prints with print_format=json.
 * Batch 49: every field must be present, numeric and in range —
 * corrupt fields are never defaulted to 0 and absurd values (9999)
 * are unmeasured, not kept. */
export function parseLoudnormJson(stderr: string): LoudnormMeasurement | null {
  if (typeof stderr !== 'string' || !stderr || stderr.length > 1_000_000) return null;
  // Batch 62: more than one input_i block is ambiguous/forged —
  // unmeasured, never the first block.
  if ((stderr.match(/"input_i"/g) ?? []).length !== 1) return null;
  const match = stderr.match(/\{[^{}]*"input_i"[^{}]*\}/s);
  if (!match) return null;
  try {
    const parsed = JSON.parse(match[0]) as Record<string, unknown>;
    const num = (v: unknown): number =>
      typeof v === 'string' && /^-?\d+(?:\.\d+)?$/.test(v.trim()) ? Number(v)
        : typeof v === 'number' ? v : NaN;
    const measured: LoudnormMeasurement = {
      inputI: num(parsed.input_i),
      inputTp: num(parsed.input_tp),
      inputLra: num(parsed.input_lra),
      inputThresh: num(parsed.input_thresh),
      targetOffset: num(parsed.target_offset),
    };
    return loudnormOk(measured) ? measured : null;
  } catch {
    return null;
  }
}

/** Exact, plain-language provider configuration detail (blocker 8). */
export function cloudflareConfigDetail(hasToken: boolean, hasAccountId: boolean): string {
  // Batch 49: "false" string must never read as token present.
  if (typeof hasToken !== 'boolean' || typeof hasAccountId !== 'boolean') {
    return 'Cloudflare configuration could not be verified (token/account flags were not exact booleans). Check BOTH CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID in AI Studio Secrets, then restart/Test.';
  }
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
  // Batch 49: Infinity/absurd total or pacing looped/OOMed; corrupt
  // cuts/options are unmeasured (caller keeps the pacing grid).
  if (!trimOk(totalSec) || !fin(perSceneSec) || perSceneSec < 0.5 || perSceneSec > 60
    || !Array.isArray(detectedCutsSec) || detectedCutsSec.length > 1000
    || detectedCutsSec.some((c) => !fin(c) || c < 0 || c > 3600)
    || !Number.isInteger(maxScenes) || maxScenes < 1 || maxScenes > 100
    || !fin(minSceneSec) || minSceneSec < 0.1 || minSceneSec > 10) return null;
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
  if (!segShapeOk(segments) || segments.length === 0 || segments.length > maxScenes) return null;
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
  // Batch 49: measured_I=NaN / atrim=end=Infinity never reach ffmpeg.
  if (!loudnormOk(measured) || !trimOk(trimLenSec)) {
    throw new Error('buildTwoPassLoudnormFilter: measured/trim corrupt — filter withheld.');
  }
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
  if (!trimOk(trimLenSec)) {
    throw new Error('buildSinglePassLoudnormFilter: trim corrupt — filter withheld.');
  }
  return `loudnorm=I=-14:TP=-1:LRA=11,aresample=48000,apad,atrim=end=${trimLenSec.toFixed(3)},asetpts=N/SR/TB`;
}

// ── Black / freeze-frame export QA ───────────────────────────────────

export interface TimedSegment { startSec: number; endSec: number; durationSec: number }

/** Parse ffmpeg blackdetect stderr: black_start/black_end/black_duration.
 * Batch 49: reversed/duration-mismatched/absurd segments are dropped,
 * never kept as 999s of black. */
export function parseBlackDetectOutput(stderr: string): TimedSegment[] {
  if (typeof stderr !== 'string' || stderr.length > 1_000_000) return [];
  const out: TimedSegment[] = [];
  const re = /black_start:([0-9]+(?:\.[0-9]+)?)\s+black_end:([0-9]+(?:\.[0-9]+)?)\s+black_duration:([0-9]+(?:\.[0-9]+)?)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(stderr)) !== null && out.length < 1000) {
    const seg = { startSec: round2(Number(m[1])), endSec: round2(Number(m[2])), durationSec: round2(Number(m[3])) };
    if (segShapeOk([seg])) out.push(seg);
  }
  return out;
}

/** Parse ffmpeg freezedetect stderr (lavfi.freezedetect.freeze_start/end/duration). */
export function parseFreezeDetectOutput(stderr: string): TimedSegment[] {
  if (typeof stderr !== 'string' || stderr.length > 1_000_000) return [];
  const out: TimedSegment[] = [];
  const re = /freeze_(start|end|duration):\s*([0-9]+(?:\.[0-9]+)?)/g;
  let m: RegExpExecArray | null;
  let pendingStart: number | null = null;
  let pendingDur: number | null = null;
  while ((m = re.exec(stderr)) !== null && out.length < 1000) {
    const v = Number(m[2]);
    if (!Number.isFinite(v) || v > 3600) { pendingStart = null; pendingDur = null; continue; }
    if (m[1] === 'start') { pendingStart = v; pendingDur = null; }
    else if (m[1] === 'duration') pendingDur = v;
    else if (m[1] === 'end' && pendingStart != null) {
      const seg = {
        startSec: round2(pendingStart),
        endSec: round2(v),
        durationSec: round2(pendingDur ?? v - pendingStart),
      };
      if (segShapeOk([seg])) out.push(seg);
      pendingStart = null;
      pendingDur = null;
    }
  }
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
  // Batch 49: NaN/corrupt QA input warns as unmeasured — never a
  // silent warnings:[] pass, and "yes" never suppresses freeze QA.
  if (!isRec(input) || !segShapeOk(input.black) || !segShapeOk(input.freeze)
    || !trimOk(input.totalDurationSec)
    || (input.expectFreeze !== undefined && typeof input.expectFreeze !== 'boolean')
    || [...input.black, ...input.freeze].some((x) => x.endSec > input.totalDurationSec + 0.05)) {
    return {
      blackSec: 0, longestFreezeSec: 0,
      warnings: ['Export QA: black/freeze measurement was corrupt or unmeasured — check the export manually; no clean QA pass is claimed.'],
    };
  }
  // Batch 62: overlapping segments merge (union) instead of
  // double-counting black seconds / freeze length.
  const merged = (segs: TimedSegment[]): TimedSegment[] => {
    const sorted = [...segs].sort((a, b) => a.startSec - b.startSec);
    const out: TimedSegment[] = [];
    for (const seg of sorted) {
      const last = out[out.length - 1];
      if (last && seg.startSec <= last.endSec) {
        last.endSec = Math.max(last.endSec, seg.endSec);
        last.durationSec = round2(last.endSec - last.startSec);
      } else {
        out.push({ ...seg });
      }
    }
    return out;
  };
  const blackSec = round2(merged(input.black).reduce((a, s) => a + s.durationSec, 0));
  const longestFreezeSec = merged(input.freeze)
    .reduce((a, s) => Math.max(a, s.durationSec), 0);
  const warnings: string[] = [];
  const total = Math.max(0.1, input.totalDurationSec);
  if (blackSec >= 1 || blackSec / total > 0.25) {
    warnings.push(
      `Export QA: ${blackSec}s of near-black frames detected (${Math.round((blackSec / total) * 100)}% of the reel) — check the source/crop if that was not intentional.`
    );
  }
  if (blackSec > total + 0.05) {
    warnings.push('Export QA: black-frame segments overlap or exceed the reel length — measurement is inconsistent; check the export manually.');
  }
  if (input.expectFreeze !== true && longestFreezeSec >= 3) {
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
  if (!isRec(err) && !(err instanceof Error)) return false;
  const e = err as { message?: unknown; stderr?: unknown; stdout?: unknown; killed?: unknown; signal?: unknown };
  // Exact shapes only: "false" killed / corrupt text never classify.
  if (e.killed !== undefined && typeof e.killed !== 'boolean') return false;
  if (e.signal !== undefined && e.signal !== null && typeof e.signal !== 'string') return false;
  if (e.killed === true || (typeof e.signal === 'string' && e.signal)) return false;
  const parts: string[] = [];
  for (const v of [e.message, e.stderr, e.stdout]) {
    if (v === undefined) continue;
    if (typeof v !== 'string' || v.length > 100000) return false;
    parts.push(v);
  }
  const text = parts.join('\n').toLowerCase();
  if (!text.includes('loudnorm')) return false;
  // Batch 62: the failure phrase must be on the SAME line as
  // loudnorm — an unrelated "invalid argument" elsewhere in the
  // stderr (crop/scale/codec) no longer fires the loudnorm fallback
  // and masks the real error.
  return text.split('\n').some((line) => line.includes('loudnorm') && (
    line.includes('no such filter') ||
    line.includes('error initializing') ||
    line.includes('error reinitializing') ||
    line.includes('invalid argument') ||
    line.includes('failed to configure') ||
    line.includes('measured_')
  ));
}
