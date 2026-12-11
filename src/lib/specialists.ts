/**
 * Specialist-per-purpose registry + pure planners (11 Dec 2026 sweep).
 * Honest labels: 'integrated' = code in repo today, 'planned' = licence-
 * verified but not bundled, 'excluded' = licence trap. Hook score is a
 * labelled heuristic, NOT an engagement prediction. Beat grid consumes
 * beats from librosa (planned) or a BPM the user supplies — no audio is
 * analysed here and no tempo is invented.
 */

export type SpecialistStatus = 'integrated' | 'planned' | 'excluded';
export interface Specialist {
  purpose: string; tool: string; licence: string;
  status: SpecialistStatus; use: string;
}

export const SPECIALISTS: Specialist[] = [
  { purpose: 'captions-asr', tool: 'whisper.cpp', licence: 'MIT', status: 'planned', use: 'Desktop sidecar ASR, word timestamps; audio stays on-device' },
  { purpose: 'caption-qc', tool: 'pysubs2 (oracle) + captionQc() below', licence: 'MIT', status: 'integrated', use: 'CPS / line / overlap / safe-zone QC in pure TS' },
  { purpose: 'beat-music', tool: 'librosa + beatGridPlan() below', licence: 'ISC', status: 'integrated', use: 'Beat-grid cut planner; librosa sidecar planned for beat extraction' },
  { purpose: 'face-reframe', tool: 'MediaPipe Tasks Vision', licence: 'Apache-2.0', status: 'planned', use: 'Face-aware 9:16 crop, no recognition, no upload' },
  { purpose: 'colour', tool: 'FFmpeg lut3d + LUT_PRESETS below', licence: 'LGPL filter', status: 'integrated', use: '.cube LUT presets; OpenColorIO/ACES later' },
  { purpose: 'audio-mastering', tool: 'FFmpeg loudnorm + pyloudnorm check', licence: 'LGPL / MIT', status: 'integrated', use: 'Two-pass loudnorm to ~-14 LUFS, true peak <= -1 dBTP' },
  { purpose: 'hook-thumbnail', tool: 'hookHeuristic() below (CLIP later)', licence: 'MIT (CLIP)', status: 'integrated', use: 'Labelled heuristic score, not engagement prediction' },
  { purpose: 'scene', tool: 'FFmpeg scdet/silencedetect/blackdetect', licence: 'LGPL filters', status: 'integrated', use: 'Analysis pack in server/ffmpegAnalysis.ts' },
  { purpose: 'background-removal', tool: 'rembg / MODNet', licence: 'MIT / Apache-2.0', status: 'planned', use: 'Check per-model weights licence before bundling' },
  { purpose: 'upscaling', tool: 'Real-ESRGAN', licence: 'BSD-3 code', status: 'planned', use: 'Weights licence per model; CodeFormer NC excluded' },
  { purpose: 'denoising', tool: 'RNNoise / DeepFilterNet', licence: 'BSD-3 / MIT-Apache', status: 'planned', use: 'Voice clean before loudnorm' },
  { purpose: 'ocr', tool: 'Tesseract', licence: 'Apache-2.0', status: 'planned', use: 'Burned-text extraction from frames' },
  { purpose: 'translation-dubbing', tool: 'Argos Translate + Piper', licence: 'MIT / per-voice', status: 'planned', use: 'Check Piper voice-data licence per voice' },
  { purpose: 'trend-research', tool: 'Perplexity free + YouTube/Meta APIs', licence: 'free quota', status: 'planned', use: 'Cited research, never measured evidence' },
  { purpose: 'analytics', tool: 'PostHog/Sentry free + Meta/YouTube APIs', licence: 'free tiers', status: 'planned', use: 'Mask prompts/client data; owner OAuth gated' },
  // Licence traps — never bundle.
  { purpose: 'captions-asr', tool: 'WhisperX', licence: 'CC BY-NC alignment models', status: 'excluded', use: 'Non-commercial trap' },
  { purpose: 'beat-music', tool: 'aubio / Essentia', licence: 'GPL / AGPL+NC weights', status: 'excluded', use: 'Copyleft/NC trap' },
  { purpose: 'upscaling', tool: 'CodeFormer / Upscayl', licence: 'S-Lab NC / AGPL', status: 'excluded', use: 'NC/copyleft trap' },
  { purpose: 'render-engine', tool: 'Remotion', licence: 'custom, paid at 4+ people', status: 'excluded', use: 'Licence cost cliff for agency product' },
  { purpose: 'colour', tool: 'FFmpeg eq/cropdetect/hqdn3d/delogo', licence: 'GPL filters', status: 'excluded', use: 'GPL filters excluded from allowlist' },
];

export function specialistsFor(purpose: string): Specialist[] {
  return SPECIALISTS.filter((s) => s.purpose === purpose);
}
export function usableSpecialists(): Specialist[] {
  return SPECIALISTS.filter((s) => s.status !== 'excluded');
}

// ── Caption QC (pysubs2-style oracle, pure TS) ──────────────────────
export interface CaptionCue { startSec: number; endSec: number; text: string }
export interface CaptionQcIssue { cueIndex: number; severity: 'error' | 'warn'; code: string; detail: string }
export interface CaptionQcResult {
  passed: boolean; issues: CaptionQcIssue[];
  maxCps: number; cueCount: number;
  label: string;
}

/** Defaults: <=20 CPS readable, <=42 chars/line, <=2 lines (9:16 safe zone). */
export function captionQc(cues: CaptionCue[], opts?: {
  maxCps?: number; maxCharsPerLine?: number; maxLines?: number;
  minDurationSec?: number; maxDurationSec?: number; minGapSec?: number;
}): CaptionQcResult {
  const maxCps = opts?.maxCps ?? 20;
  const maxChars = opts?.maxCharsPerLine ?? 42;
  const maxLines = opts?.maxLines ?? 2;
  const minDur = opts?.minDurationSec ?? 0.8;
  const maxDur = opts?.maxDurationSec ?? 7;
  const minGap = opts?.minGapSec ?? 0.08;
  const issues: CaptionQcIssue[] = [];
  let maxSeenCps = 0;
  const sorted = cues.map((c, i) => ({ ...c, i })).sort((a, b) => a.startSec - b.startSec);
  sorted.forEach((cue, pos) => {
    const dur = cue.endSec - cue.startSec;
    const text = (cue.text ?? '').trim();
    if (!text) issues.push({ cueIndex: cue.i, severity: 'error', code: 'empty', detail: 'Caption cue is empty.' });
    if (dur <= 0) {
      issues.push({ cueIndex: cue.i, severity: 'error', code: 'bad-timing', detail: `Cue ends at/before it starts (${cue.startSec}s-${cue.endSec}s).` });
    } else {
      const cps = text.replace(/\s+/g, ' ').length / dur;
      maxSeenCps = Math.max(maxSeenCps, cps);
      if (cps > maxCps) issues.push({ cueIndex: cue.i, severity: 'warn', code: 'cps', detail: `${cps.toFixed(1)} chars/sec exceeds readable ${maxCps} — split or extend the cue.` });
      if (dur < minDur) issues.push({ cueIndex: cue.i, severity: 'warn', code: 'too-short', detail: `Cue shows ${dur.toFixed(2)}s (< ${minDur}s) — viewers may miss it.` });
      if (dur > maxDur) issues.push({ cueIndex: cue.i, severity: 'warn', code: 'too-long', detail: `Cue shows ${dur.toFixed(1)}s (> ${maxDur}s) — split it.` });
    }
    const lines = text.split('\n');
    if (lines.length > maxLines) issues.push({ cueIndex: cue.i, severity: 'warn', code: 'lines', detail: `${lines.length} lines exceeds ${maxLines}-line safe zone.` });
    for (const line of lines) {
      if (line.length > maxChars) issues.push({ cueIndex: cue.i, severity: 'warn', code: 'line-length', detail: `Line of ${line.length} chars exceeds ${maxChars} — risks safe-zone overflow.` });
    }
    const next = sorted[pos + 1];
    if (next) {
      if (next.startSec < cue.endSec) issues.push({ cueIndex: cue.i, severity: 'error', code: 'overlap', detail: `Cue overlaps next cue by ${(cue.endSec - next.startSec).toFixed(2)}s.` });
      else if (next.startSec - cue.endSec < minGap) issues.push({ cueIndex: cue.i, severity: 'warn', code: 'gap', detail: `Gap to next cue ${(next.startSec - cue.endSec).toFixed(2)}s (< ${minGap}s) — may flicker.` });
    }
  });
  const errors = issues.filter((i) => i.severity === 'error').length;
  return {
    passed: errors === 0, issues, maxCps: Math.round(maxSeenCps * 10) / 10, cueCount: cues.length,
    label: cues.length === 0 ? 'Caption QC: no cues to check'
      : errors > 0 ? `Caption QC: ${errors} error(s), ${issues.length - errors} warning(s)`
      : issues.length > 0 ? `Caption QC: pass with ${issues.length} warning(s)` : 'Caption QC: pass',
  };
}

// ── Beat-grid cut planner ───────────────────────────────────────────
export interface BeatGridPlan {
  cutsSec: number[]; shotsSec: number[]; snappedCount: number;
  label: string;
}

/**
 * Plan cuts near a target shot length, snapped to the nearest beat
 * (from librosa sidecar, or generated from a user-supplied BPM+offset)
 * when within tolerance. No beats and no BPM = plain target grid,
 * labelled as such — tempo is never invented.
 */
export function beatGridPlan(input: {
  durationSec: number; targetShotSec: number;
  beatTimesSec?: number[]; bpm?: number; offsetSec?: number;
  snapToleranceSec?: number; minShotSec?: number;
}): BeatGridPlan {
  const duration = Math.max(0, input.durationSec);
  const target = Math.max(0.4, input.targetShotSec || 2.5);
  const tol = input.snapToleranceSec ?? 0.18;
  const minShot = input.minShotSec ?? 0.6;
  let beats = (input.beatTimesSec ?? []).filter((b) => Number.isFinite(b) && b > 0 && b < duration).sort((a, b) => a - b);
  let source = beats.length ? 'supplied beats' : 'no beats supplied';
  if (!beats.length && input.bpm && input.bpm >= 40 && input.bpm <= 240) {
    const period = 60 / input.bpm;
    const offset = ((input.offsetSec ?? 0) % period + period) % period;
    beats = [];
    for (let t = offset; t < duration; t += period) if (t > 0) beats.push(Math.round(t * 1000) / 1000);
    source = `${input.bpm} BPM grid`;
  }
  const cuts: number[] = [];
  let snapped = 0;
  let cursor = 0;
  while (cursor + target < duration - minShot / 2) {
    let cut = cursor + target;
    if (beats.length) {
      const nearest = beats.reduce((best, b) => (Math.abs(b - cut) < Math.abs(best - cut) ? b : best), beats[0]);
      if (Math.abs(nearest - cut) <= tol && nearest - cursor >= minShot) { cut = nearest; snapped++; }
    }
    cut = Math.round(cut * 1000) / 1000;
    if (cut - cursor < minShot) break;
    cuts.push(cut);
    cursor = cut;
  }
  const bounds = [0, ...cuts, duration];
  const shots = bounds.slice(1).map((end, i) => Math.round((end - bounds[i]) * 1000) / 1000);
  return {
    cutsSec: cuts, shotsSec: shots, snappedCount: snapped,
    label: beats.length
      ? `Beat grid (${source}): ${cuts.length} cuts, ${snapped} snapped to beat`
      : `Target grid only (${source}): ${cuts.length} cuts at ~${target}s — add BPM/beats to snap`,
  };
}

// ── Hook heuristic (labelled, not a prediction) ─────────────────────
export interface HookHeuristic {
  score: number; // 0-100 heuristic
  parts: { label: string; points: number; max: number }[];
  notes: string[];
  label: string;
}

const HYPE = ['unlock', 'transform', 'skyrocket', 'game-changer', 'unleash', 'secret hack', 'you won\'t believe', 'shocking'];
const OPEN_LOOP = ['but', 'until', 'before', 'why', 'how', 'stop', 'never', 'mistake', 'wrong', 'instead'];
const CONCRETE = /\b(rupee|rs\.?|₹|hour|minute|day|week|month|year|percent|%|kg|km|phone|camera|rent|salary|bill|tax|loan|recipe|skin|hair)\b/i;

export function hookHeuristic(hook: string, topic?: string): HookHeuristic {
  const text = (hook ?? '').trim();
  if (!text) return { score: 0, parts: [], notes: ['No hook yet.'], label: 'Hook heuristic 0/100 — labelled heuristic, not an engagement prediction' };
  const words = text.split(/\s+/);
  const lower = text.toLowerCase();
  const parts: HookHeuristic['parts'] = [];
  const notes: string[] = [];
  const add = (label: string, points: number, max: number) =>
    parts.push({ label, points: Math.max(0, Math.min(max, Math.round(points))), max });

  // Length: 5-9 words reads in ~2s on screen.
  add('length', words.length >= 5 && words.length <= 9 ? 25 : words.length >= 3 && words.length <= 12 ? 15 : words.length ? 6 : 0, 25);
  if (words.length > 12) notes.push('Over 12 words — trim so it lands in the first 2 seconds.');
  if (words.length > 0 && words.length < 3) notes.push('Under 3 words — too thin to open a loop.');

  // Open loop / tension word.
  const loop = OPEN_LOOP.some((w) => new RegExp(`\\b${w}\\b`).test(lower)) || text.includes('?');
  add('open-loop', loop ? 25 : 8, 25);
  if (!loop) notes.push('No tension/open-loop word (but, until, why, stop…) — nothing to stay for.');

  // Specificity: concrete noun or a number.
  const specific = CONCRETE.test(text) || /\d/.test(text);
  add('specificity', specific ? 25 : 10, 25);
  if (!specific) notes.push('No concrete noun or number — specificity beats adjectives.');

  // Topic keywords present (freshness guard companion).
  if (topic?.trim()) {
    const keys = topic.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3);
    const hit = keys.some((k) => lower.includes(k));
    add('topic-match', hit ? 15 : 0, 15);
    if (!hit) notes.push('Topic keyword missing — hook could belong to any video.');
  } else add('topic-match', 8, 15);

  // Hype penalty.
  const hype = HYPE.filter((h) => lower.includes(h));
  add('no-hype', hype.length ? 0 : 10, 10);
  if (hype.length) notes.push(`Hype phrase(s): ${hype.join(', ')} — cut them.`);

  const score = parts.reduce((s, p) => s + p.points, 0);
  return {
    score, parts, notes,
    label: `Hook heuristic ${score}/100 — labelled heuristic, not an engagement prediction`,
  };
}

// ── LUT presets (lut3d, LGPL filter only) ───────────────────────────
export interface LutPreset {
  id: string; name: string; cubeFile: string; intent: string;
  /** Fallback when no .cube bundled: curves/colorbalance only (no GPL eq). */
  fallbackFilter: string;
}

export const LUT_PRESETS: LutPreset[] = [
  { id: 'neutral', name: 'Neutral', cubeFile: 'neutral.cube', intent: 'No colour shift — safe default', fallbackFilter: 'null' },
  { id: 'warm-creator', name: 'Warm Creator', cubeFile: 'warm-creator.cube', intent: 'Warm skin-friendly talking-head look', fallbackFilter: "colorbalance=rs=0.08:gs=0.02:bs=-0.08,curves=all='0/0 0.5/0.54 1/1'" },
  { id: 'clean-agency', name: 'Clean Agency', cubeFile: 'clean-agency.cube', intent: 'Clean, slightly cool corporate look', fallbackFilter: "colorbalance=rs=-0.03:bs=0.05,curves=all='0/0 0.25/0.23 0.75/0.78 1/1'" },
  { id: 'punchy-reel', name: 'Punchy Reel', cubeFile: 'punchy-reel.cube', intent: 'Higher contrast/saturation for feed pop', fallbackFilter: "curves=all='0/0.02 0.25/0.2 0.75/0.82 1/0.98',hue=s=1.15" },
  { id: 'soft-mono', name: 'Soft Mono', cubeFile: 'soft-mono.cube', intent: 'Desaturated editorial look', fallbackFilter: 'hue=s=0.25' },
];

export function lutPreset(id: string): LutPreset {
  return LUT_PRESETS.find((p) => p.id === id) ?? LUT_PRESETS[0];
}

/** Escape a path for an ffmpeg filter argument. */
export function escapeFilterPath(path: string): string {
  return path.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
}

/**
 * Filter string for a preset. With a bundled .cube path, uses lut3d;
 * without one, the labelled fallback (curves/colorbalance/hue — all
 * LGPL filters; GPL eq is never emitted).
 */
export function lutFilter(presetId: string, cubePath?: string | null): { filter: string; label: string } {
  const preset = lutPreset(presetId);
  if (preset.id === 'neutral') return { filter: 'null', label: 'LUT: Neutral (no colour shift)' };
  if (cubePath?.trim()) {
    return { filter: `lut3d=file='${escapeFilterPath(cubePath.trim())}'`, label: `LUT: ${preset.name} (.cube via lut3d)` };
  }
  return { filter: preset.fallbackFilter, label: `LUT: ${preset.name} (fallback curves — .cube not bundled)` };
}
