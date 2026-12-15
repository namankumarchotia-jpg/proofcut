/**
 * Specialist-per-purpose registry + pure planners (11 Dec 2026 sweep).
 * Honest labels: 'integrated' = code in repo today, 'planned' = licence-
 * verified but not bundled, 'excluded' = licence trap. Hook score is a
 * labelled heuristic, NOT an engagement prediction. Beat grid consumes
 * beats from librosa (planned) or a BPM the user supplies — no audio is
 * analysed here and no tempo is invented.
 */

import { hasUnsafeClaimText, stripInvisibleControls } from './proofCard';

export type SpecialistStatus = 'integrated' | 'planned' | 'excluded';
export interface Specialist {
  purpose: string; tool: string; licence: string;
  status: SpecialistStatus; use: string;
}

export const SPECIALISTS: readonly Specialist[] = Object.freeze(([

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
] as Specialist[]).map((s) => Object.freeze(s)));

export function specialistsFor(purpose: string): Specialist[] {
  if (typeof purpose !== 'string' || hasUnsafeClaimText(purpose)) return [];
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

/** Disclosed planning bounds for caption-QC options (batch 30/31):
 * an option outside its bound is an error, never a silent clamp and
 * never a disabled check (maxCps: NaN used to pass everything). */
export const CAPTION_QC_OPTION_BOUNDS = Object.freeze({
  maxCps: Object.freeze([1, 60]), maxCharsPerLine: Object.freeze([8, 120]),
  maxLines: Object.freeze([1, 4]), minDurationSec: Object.freeze([0, 5]),
  maxDurationSec: Object.freeze([1, 30]), minGapSec: Object.freeze([0, 2]),
} as const);
const finiteIn = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;

// Batch 123 (batch122 hunt #3): disclosed input caps — over-cap
// fails closed, never passes/blocks-free over unbounded input.
export const CAPTION_QC_MAX_CUES = 500;
export const BEAT_GRID_MAX_BEATS = 5000;

/** Getter-safe field snapshot; null when any read throws. */
function snapshotSpecialistFields(
  obj: unknown, keys: readonly string[],
): Record<string, unknown> | null {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
  const out: Record<string, unknown> = {};
  try {
    for (const k of keys) out[k] = (obj as Record<string, unknown>)[k];
  } catch { return null; }
  return out;
}

/** Defaults: <=20 CPS readable, <=42 chars/line, <=2 lines (9:16 safe zone).
 * Fail-closed (batch 31, defect 1): no cues, non-finite/negative timing,
 * empty text and out-of-bound options are errors — unmeasured or corrupt
 * captions never pass QC. */
export function captionQc(cues: CaptionCue[], opts?: {
  maxCps?: number; maxCharsPerLine?: number; maxLines?: number;
  minDurationSec?: number; maxDurationSec?: number; minGapSec?: number;
}): CaptionQcResult {
  const issues: CaptionQcIssue[] = [];
  // Batch 123: snapshot opts/cues getter-safely and cap cues —
  // throwing getters and >500 cues are QC errors (withheld),
  // never a throw echoing and never passed:true unbounded.
  const optsSnap = opts === undefined || opts === null ? {}
    : snapshotSpecialistFields(opts, Object.keys(CAPTION_QC_OPTION_BOUNDS));
  let cueCount = 0;
  let list: CaptionCue[] = [];
  let unreadable = !optsSnap;
  try { cueCount = Array.isArray(cues) ? cues.length : 0; }
  catch { unreadable = true; }
  if (!unreadable && Array.isArray(cues)
    && cueCount > 0 && cueCount <= CAPTION_QC_MAX_CUES) {
    try {
      list = cues.map((c) => {
        const snap = snapshotSpecialistFields(c, ['startSec', 'endSec', 'text']);
        if (!snap) throw new Error('unreadable cue');
        return snap as unknown as CaptionCue;
      });
    } catch { unreadable = true; list = []; }
  }
  opts = (optsSnap ?? {}) as typeof opts;
  if (unreadable) {
    issues.push({ cueIndex: -1, severity: 'error', code: 'unreadable', detail: 'Caption cues/options are unreadable (withheld) — unmeasured captions never pass QC.' });
  } else if (!Array.isArray(cues) || cueCount === 0) {
    issues.push({ cueIndex: -1, severity: 'error', code: 'no-cues', detail: 'No caption cues supplied — unmeasured captions never pass QC.' });
  } else if (cueCount > CAPTION_QC_MAX_CUES) {
    issues.push({ cueIndex: -1, severity: 'error', code: 'too-many-cues', detail: `Caption cue count ${cueCount} exceeds the ${CAPTION_QC_MAX_CUES}-cue QC cap — split the reel or QC in bounded chunks; unbounded captions never pass.` });
  }
  for (const [name, [lo, hi]] of Object.entries(CAPTION_QC_OPTION_BOUNDS)) {
    const v = opts?.[name as keyof typeof CAPTION_QC_OPTION_BOUNDS];
    if (v !== undefined && (!finiteIn(v, lo, hi) || (name === 'maxLines' && !Number.isInteger(v)))) {
      issues.push({ cueIndex: -1, severity: 'error', code: 'invalid-option', detail: `Option ${name} outside disclosed planning bound ${lo}..${hi} (supplied value withheld).` });
    }
  }
  if (finiteIn(opts?.minDurationSec, 0, 5) && finiteIn(opts?.maxDurationSec, 1, 30)
      && opts.minDurationSec > opts.maxDurationSec) {
    issues.push({ cueIndex: -1, severity: 'error', code: 'invalid-option', detail: 'Option minDurationSec exceeds maxDurationSec.' });
  }
  const opt = (v: number | undefined, dflt: number, lo: number, hi: number) =>
    v !== undefined && finiteIn(v, lo, hi) ? v : dflt;
  const maxCps = opt(opts?.maxCps, 20, 1, 60);
  const maxChars = opt(opts?.maxCharsPerLine, 42, 8, 120);
  const maxLines = opt(opts?.maxLines, 2, 1, 4);
  const minDur = opt(opts?.minDurationSec, 0.8, 0, 5);
  const maxDur = opt(opts?.maxDurationSec, 7, 1, 30);
  const minGap = opt(opts?.minGapSec, 0.08, 0, 2);
  let maxSeenCps = 0;
  // Invalid-timing cues sort last and never reach CPS/overlap arithmetic,
  // so maxCps can never come back NaN.
  const timingOk = (c: CaptionCue) =>
    !!c && Number.isFinite(c.startSec) && Number.isFinite(c.endSec) && c.startSec >= 0 && c.endSec > c.startSec;
  const sorted = list.map((c, i) => ({ ...c, i }))
    .sort((a, b) => (timingOk(a) ? 0 : 1) - (timingOk(b) ? 0 : 1) || (timingOk(a) && timingOk(b) ? a.startSec - b.startSec : 0));
  sorted.forEach((cue, pos) => {
    const text = typeof cue.text === 'string' ? cue.text.trim() : '';
    if (!text) issues.push({ cueIndex: cue.i, severity: 'error', code: 'empty', detail: 'Caption cue text is empty/non-string.' });
    // Batch 59 (batch58 hunt #1): a phone+guarantee cue passed QC
    // clean. Sensitive/guarantee/injection/clearance cue text is an
    // error, withheld without echo — never publishable as-is.
    else if (hasUnsafeClaimText(text) || stripInvisibleControls(text) !== text) {
      issues.push({ cueIndex: cue.i, severity: 'error', code: 'sensitive-text',
        detail: 'Caption cue carries sensitive/guarantee/injection/clearance text — withheld without echo; redact it before approval.' });
    }
    if (!timingOk(cue)) {
      issues.push({ cueIndex: cue.i, severity: 'error', code: 'bad-timing',
        detail: 'Cue timing corrupt (supplied values withheld): non-finite, negative, or ends at/before it starts.' });
    } else {
      const dur = cue.endSec - cue.startSec;
      const cps = text.replace(/\s+/g, ' ').length / dur;
      if (Number.isFinite(cps)) maxSeenCps = Math.max(maxSeenCps, cps);
      if (cps > maxCps) issues.push({ cueIndex: cue.i, severity: 'warn', code: 'cps', detail: `${cps.toFixed(1)} chars/sec exceeds readable ${maxCps} — split or extend the cue.` });
      if (dur < minDur) issues.push({ cueIndex: cue.i, severity: 'warn', code: 'too-short', detail: `Cue shows ${dur.toFixed(2)}s (< ${minDur}s) — viewers may miss it.` });
      if (dur > maxDur) issues.push({ cueIndex: cue.i, severity: 'warn', code: 'too-long', detail: `Cue shows ${dur.toFixed(1)}s (> ${maxDur}s) — split it.` });
      const next = sorted[pos + 1];
      if (next && timingOk(next)) {
        if (next.startSec < cue.endSec) issues.push({ cueIndex: cue.i, severity: 'error', code: 'overlap', detail: `Cue overlaps next cue by ${(cue.endSec - next.startSec).toFixed(2)}s.` });
        else if (next.startSec - cue.endSec < minGap) issues.push({ cueIndex: cue.i, severity: 'warn', code: 'gap', detail: `Gap to next cue ${(next.startSec - cue.endSec).toFixed(2)}s (< ${minGap}s) — may flicker.` });
      }
    }
    const lines = text.split('\n');
    if (lines.length > maxLines) issues.push({ cueIndex: cue.i, severity: 'warn', code: 'lines', detail: `${lines.length} lines exceeds ${maxLines}-line safe zone.` });
    for (const line of lines) {
      if (line.length > maxChars) issues.push({ cueIndex: cue.i, severity: 'warn', code: 'line-length', detail: `Line of ${line.length} chars exceeds ${maxChars} — risks safe-zone overflow.` });
    }
  });
  const errors = issues.filter((i) => i.severity === 'error').length;
  return {
    passed: errors === 0, issues, maxCps: Math.round(maxSeenCps * 10) / 10, cueCount,
    label: cueCount === 0 && !unreadable ? 'Caption QC: no cues to check — blocked (unmeasured)'
      : errors > 0 ? `Caption QC: ${errors} error(s), ${issues.length - errors} warning(s)`
      : issues.length > 0 ? `Caption QC: pass with ${issues.length} warning(s)` : 'Caption QC: pass',
  };
}

// ── Beat-grid cut planner ───────────────────────────────────────────
export interface BeatGridPlan {
  cutsSec: number[]; shotsSec: number[]; snappedCount: number;
  label: string;
  /** True when input was corrupt/out-of-bound: no plan is emitted. */
  blocked: boolean;
  /** Why the plan blocked (empty when a plan was produced). */
  blocks: string[];
}

/**
 * Plan cuts near a target shot length, snapped to the nearest beat
 * (from librosa sidecar, or generated from a user-supplied BPM+offset)
 * when within tolerance. No beats and no BPM = plain target grid,
 * labelled as such — tempo is never invented.
 *
 * Fail-closed (batch 31, defect 1): duration/target/BPM/tolerance/
 * min-shot/offset/beat-list are validated against disclosed planning
 * bounds; corrupt input blocks with empty cuts/shots instead of the
 * old [NaN] shots, Infinity-tolerance snap, or silent 0.4s clamp.
 */
export function beatGridPlan(input: {
  durationSec: number; targetShotSec: number;
  beatTimesSec?: number[]; bpm?: number; offsetSec?: number;
  snapToleranceSec?: number; minShotSec?: number;
}): BeatGridPlan {
  const blocks: string[] = [];
  // Batch 123 (batch122 hunt #3): snapshot input/beats
  // getter-safely and cap beats — throwing getters and
  // >5000 beats block withheld, never throw echoing and
  // never blocked:false over unbounded beats.
  const inputSnap = snapshotSpecialistFields(input, [
    'durationSec', 'targetShotSec', 'beatTimesSec', 'bpm',
    'offsetSec', 'snapToleranceSec', 'minShotSec',
  ]);
  if (!inputSnap) {
    return { cutsSec: [], shotsSec: [], snappedCount: 0, blocked: true,
      blocks: ['beat grid input is unreadable (withheld)'],
      label: 'Beat grid blocked: input unreadable (withheld)' };
  }
  input = inputSnap as typeof input;
  if (Array.isArray(input.beatTimesSec)) {
    let beatCount = 0;
    try { beatCount = input.beatTimesSec.length; } catch { beatCount = -1; }
    if (beatCount < 0) {
      blocks.push('beatTimesSec is unreadable (withheld)');
      input = { ...input, beatTimesSec: undefined };
    } else if (beatCount > BEAT_GRID_MAX_BEATS) {
      blocks.push(`beatTimesSec count ${beatCount} exceeds the ${BEAT_GRID_MAX_BEATS}-beat cap — supply a bounded beat list`);
      input = { ...input, beatTimesSec: undefined };
    } else {
      try {
        input = { ...input, beatTimesSec: [...input.beatTimesSec] };
      } catch {
        blocks.push('beatTimesSec is unreadable (withheld)');
        input = { ...input, beatTimesSec: undefined };
      }
    }
  }
  if (!finiteIn(input?.durationSec, 0.1, 3600)) blocks.push('durationSec outside 0.1..3600 planning bound (supplied value withheld)');
  if (!finiteIn(input?.targetShotSec, 0.4, 60)) blocks.push('targetShotSec outside 0.4..60 (no silent clamp; supplied value withheld)');
  if (input?.bpm !== undefined && !finiteIn(input.bpm, 40, 240)) blocks.push('bpm outside 40..240 (not silently ignored; supplied value withheld)');
  if (input?.snapToleranceSec !== undefined && !finiteIn(input.snapToleranceSec, 0, 1)) blocks.push('snapToleranceSec outside 0..1 (supplied value withheld)');
  if (input?.minShotSec !== undefined && !finiteIn(input.minShotSec, 0.1, 10)) blocks.push('minShotSec outside 0.1..10 (supplied value withheld)');
  if (input?.offsetSec !== undefined && !Number.isFinite(input.offsetSec)) blocks.push('offsetSec non-finite');
  if (input?.beatTimesSec !== undefined) {
    if (!Array.isArray(input.beatTimesSec) || input.beatTimesSec.some((b) => !Number.isFinite(b) || b < 0)) {
      blocks.push('beatTimesSec carries non-finite/negative beats');
    } else if (input.beatTimesSec.some((b, i, a) => i > 0 && b <= a[i - 1])) {
      blocks.push('beatTimesSec not strictly increasing (duplicate/out-of-order beats)');
    } else if (input.beatTimesSec.length > 0 && finiteIn(input.durationSec, 0.1, 3600)
        && !input.beatTimesSec.some((b) => b > 0 && b < input.durationSec)) {
      blocks.push('beatTimesSec has no beat inside the duration (not silently replaced by a BPM/target grid)');
    }
  }
  if (blocks.length) {
    return { cutsSec: [], shotsSec: [], snappedCount: 0, blocked: true, blocks,
      label: `Beat grid blocked: ${blocks.join('; ')}` };
  }
  const duration = input.durationSec;
  const target = input.targetShotSec;
  const tol = input.snapToleranceSec ?? 0.18;
  const minShot = input.minShotSec ?? 0.6;
  let beats = (input.beatTimesSec ?? []).filter((b) => b > 0 && b < duration);
  let source = beats.length ? 'supplied beats' : 'no beats supplied';
  if (!beats.length && input.bpm !== undefined) {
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
  if (shots.some((s) => !Number.isFinite(s) || s <= 0)) {
    return { cutsSec: [], shotsSec: [], snappedCount: 0, blocked: true,
      blocks: ['beat plan produced non-finite/non-positive shots'],
      label: 'Beat grid blocked: plan produced non-finite/non-positive shots' };
  }
  return {
    cutsSec: cuts, shotsSec: shots, snappedCount: snapped, blocked: false, blocks: [],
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
  // Batch 123: non-string/over-bound hook/topic scores 0
  // withheld — no unbounded scan, no echo.
  if ((typeof hook === 'string' && hook.length > 2000)
    || (typeof topic === 'string' && topic.length > 2000)) {
    return { score: 0, parts: [],
      notes: ['Hook/topic is over the 2000-char heuristic bound — withheld without echo; no heuristic points are earned from it.'],
      label: 'Hook heuristic 0/100 — labelled heuristic, not an engagement prediction' };
  }
  const text = typeof hook === 'string' ? hook.trim() : '';
  if (!text) return { score: 0, parts: [], notes: ['No hook yet.'], label: 'Hook heuristic 0/100 — labelled heuristic, not an engagement prediction' };
  // Batch 59 (batch58 hunt #1): a phone+guarantee hook scored
  // 100/100 (no-hype full marks). Unsafe hook/topic scores 0,
  // withheld without echo.
  if (hasUnsafeClaimText(text) || hasUnsafeClaimText(topic)
    || stripInvisibleControls(text) !== text
    || (typeof topic === 'string' && stripInvisibleControls(topic) !== topic)) {
    return { score: 0, parts: [],
      notes: ['Hook/topic carries sensitive/guarantee/injection/clearance text — withheld without echo; no heuristic points are earned from it.'],
      label: 'Hook heuristic 0/100 — labelled heuristic, not an engagement prediction' };
  }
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
  if (typeof topic === 'string' && topic.trim()) {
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

export const LUT_PRESETS: readonly LutPreset[] = Object.freeze([
  { id: 'neutral', name: 'Neutral', cubeFile: 'neutral.cube', intent: 'No colour shift — safe default', fallbackFilter: 'null' },
  { id: 'warm-creator', name: 'Warm Creator', cubeFile: 'warm-creator.cube', intent: 'Warm skin-friendly talking-head look', fallbackFilter: "colorbalance=rs=0.08:gs=0.02:bs=-0.08,curves=all='0/0 0.5/0.54 1/1'" },
  { id: 'clean-agency', name: 'Clean Agency', cubeFile: 'clean-agency.cube', intent: 'Clean, slightly cool corporate look', fallbackFilter: "colorbalance=rs=-0.03:bs=0.05,curves=all='0/0 0.25/0.23 0.75/0.78 1/1'" },
  { id: 'punchy-reel', name: 'Punchy Reel', cubeFile: 'punchy-reel.cube', intent: 'Higher contrast/saturation for feed pop', fallbackFilter: "curves=all='0/0.02 0.25/0.2 0.75/0.82 1/0.98',hue=s=1.15" },
  { id: 'soft-mono', name: 'Soft Mono', cubeFile: 'soft-mono.cube', intent: 'Desaturated editorial look', fallbackFilter: 'hue=s=0.25' },
].map((p) => Object.freeze(p)));

/** Unknown preset ids return null — never a silent Neutral substitution. */
export function lutPreset(id: string): LutPreset | null {
  return LUT_PRESETS.find((p) => p.id === id) ?? null;
}

/** Filtergraph metacharacters must never reach a lut3d path argument. */
export const FILTERGRAPH_META = /[,;[\]=\n\r\0]/; // backslash excluded: escapeFilterPath converts it to '/' before the filtergraph

/** Escape a path for an ffmpeg filter argument (defence in depth;
 * lutFilter refuses metacharacter paths outright rather than
 * escaping-and-hoping — ffmpeg quoting is two-level and error-prone,
 * and staged .cube paths are ours to choose). */
export function escapeFilterPath(path: string): string {
  return path.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'")
    .replace(/([,;[\]=])/g, '\\$1').replace(/[\n\r\0]/g, '');
}

export interface LutFilterResult {
  /** Empty string when blocked, so a caller that ignores `blocked`
   * fails the render instead of silently shipping Neutral. */
  filter: string; label: string; blocked: boolean; blocks: string[];
}

/**
 * Filter string for a preset. With a bundled .cube path, uses lut3d;
 * without one, the labelled fallback (curves/colorbalance/hue — all
 * LGPL filters; GPL eq is never emitted).
 * Fail-closed (batch 31, defect 1): unknown preset, empty/non-.cube
 * path, or a path carrying filtergraph metacharacters blocks.
 */
export function lutFilter(presetId: string, cubePath?: string | null): LutFilterResult {
  const blocks: string[] = [];
  const preset = lutPreset(presetId);
  if (!preset) blocks.push(hasUnsafeClaimText(presetId)
    ? 'unknown LUT preset (withheld — sensitive/guarantee text; no silent Neutral substitution)'
    : `unknown LUT preset "${presetId}" (no silent Neutral substitution)`);
  if (cubePath !== undefined && cubePath !== null) {
    if (typeof cubePath !== 'string' || !cubePath.trim()) blocks.push('cubePath empty/non-string');
    else if (hasUnsafeClaimText(cubePath)) blocks.push('cubePath carries sensitive/guarantee text — refused without echo');
    else if (FILTERGRAPH_META.test(cubePath)) blocks.push('cubePath carries filtergraph metacharacters (, ; [ ] = newline) — refused, not escaped-and-hoped');
    else if (!cubePath.trim().toLowerCase().endsWith('.cube')) blocks.push('cubePath does not end .cube');
  }
  if (blocks.length || !preset) {
    return { filter: '', blocked: true, blocks, label: `LUT blocked: ${blocks.join('; ')}` };
  }
  if (preset.id === 'neutral') return { filter: 'null', blocked: false, blocks: [], label: 'LUT: Neutral (no colour shift)' };
  if (cubePath?.trim()) {
    return { filter: `lut3d=file='${escapeFilterPath(cubePath.trim())}'`, blocked: false, blocks: [], label: `LUT: ${preset.name} (.cube via lut3d)` };
  }
  return { filter: preset.fallbackFilter, blocked: false, blocks: [], label: `LUT: ${preset.name} (fallback curves — .cube not bundled)` };
}
