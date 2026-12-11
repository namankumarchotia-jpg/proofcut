/**
 * Timeline editor + hook variants + critique repair + export presets (v3).
 *
 * Pure, deterministic logic only. No provider calls, no invented metrics:
 * hook variants are labelled templates built from the reel's own words,
 * critique fixes are mechanical repairs of measured/rule failures, and
 * export QA reports only fields that were actually measured (anything
 * unmeasured is reported as not_measured, never filled in).
 */
import type { ReelRun, ReelScene } from '../types/studio';

/** Editor bounds. Generation pacing is narrower (recipe 2.0–8.5s); the
 * editor allows a wider manual range but never a flash frame or a stall. */
export const MIN_SCENE_SEC = 0.8;
/** Softened v4 (restriction audit): a held shot / long explainer is a
 * creative choice, not an error. Caps remain only as runaway guards
 * far beyond any reel format; floors stay (flash frames are unreadable). */
export const MAX_SCENE_SEC = 600;
export const MAX_TOTAL_SEC = 3600;
export const MIN_CAPTION_SEC = 0.4;
export const MAX_SCENES = 1000;
/** Caption text cap: was 160 chars (silent truncation). 400 fits a
 * two-line caption with room; rendering wraps, lint still advises. */
export const MAX_CAPTION_CHARS = 2000;
/** Advisory only: scenes past this get a split suggestion in critique
 * repair. It is not a limit — keeping the long scene is the user's call. */
export const LONG_SCENE_ADVISORY_SEC = 15;

const round2 = (n: number) => Math.round(n * 100) / 100;

export type TimelineOp =
  | { type: 'trim'; sceneIndex: number; durationSec: number }
  | { type: 'split'; sceneIndex: number; atSec: number }
  | { type: 'move'; sceneIndex: number; toIndex: number }
  | { type: 'caption_timing'; sceneIndex: number; offsetSec: number; durationSec: number }
  | { type: 'caption_text'; sceneIndex: number; text: string };

export interface TimelineResult {
  ok: boolean;
  scenes: ReelScene[];
  error?: string;
  /** Plain-language description of what changed, for audit/UI. */
  summary?: string;
}

export function totalDurationSec(scenes: Pick<ReelScene, 'durationSec'>[]): number {
  return round2(scenes.reduce((a, s) => a + (Number(s.durationSec) || 0), 0));
}

/** Start time of each scene on the timeline, in order. */
export function sceneStartsSec(scenes: Pick<ReelScene, 'durationSec'>[]): number[] {
  const starts: number[] = [];
  let cursor = 0;
  for (const s of scenes) {
    starts.push(round2(cursor));
    cursor += Number(s.durationSec) || 0;
  }
  return starts;
}

function renumber(scenes: ReelScene[]): ReelScene[] {
  return scenes.map((s, i) => ({ ...s, sceneNumber: i + 1 }));
}

function fail(scenes: ReelScene[], error: string): TimelineResult {
  return { ok: false, scenes, error };
}

function validIndex(scenes: ReelScene[], i: number): boolean {
  return Number.isInteger(i) && i >= 0 && i < scenes.length;
}

/** Split text at the word boundary nearest the given fraction. */
export function splitTextAtFraction(text: string, fraction: number): [string, string] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length < 2) return [text.trim(), ''];
  const cut = Math.min(words.length - 1, Math.max(1, Math.round(words.length * fraction)));
  return [words.slice(0, cut).join(' '), words.slice(cut).join(' ')];
}

export function applyTimelineOp(scenesIn: ReelScene[], op: TimelineOp): TimelineResult {
  const scenes = scenesIn.map((s) => ({ ...s }));
  if (!validIndex(scenes, op.sceneIndex)) {
    return fail(scenesIn, `Scene ${op.sceneIndex + 1} does not exist on this draft.`);
  }
  const scene = scenes[op.sceneIndex];

  switch (op.type) {
    case 'trim': {
      const d = round2(Number(op.durationSec));
      if (!Number.isFinite(d) || d < MIN_SCENE_SEC || d > MAX_SCENE_SEC) {
        return fail(scenesIn, `Scene length must be between ${MIN_SCENE_SEC}s and ${MAX_SCENE_SEC}s.`);
      }
      const next = scenes.map((s, i) => (i === op.sceneIndex ? { ...s, durationSec: d } : s));
      if (totalDurationSec(next) > MAX_TOTAL_SEC) {
        return fail(scenesIn, `That would make the reel longer than ${MAX_TOTAL_SEC}s.`);
      }
      // Keep caption timing inside the new scene length.
      const s = next[op.sceneIndex];
      if (s.captionOffsetSec !== undefined || s.captionDurationSec !== undefined) {
        const offset = Math.min(s.captionOffsetSec ?? 0, Math.max(0, d - MIN_CAPTION_SEC));
        const dur = Math.min(s.captionDurationSec ?? d - offset, d - offset);
        next[op.sceneIndex] = { ...s, captionOffsetSec: round2(offset), captionDurationSec: round2(dur) };
      }
      return { ok: true, scenes: renumber(next), summary: `Scene ${op.sceneIndex + 1} trimmed to ${d}s` };
    }
    case 'split': {
      if (scenes.length >= MAX_SCENES) return fail(scenesIn, `A draft can have at most ${MAX_SCENES} scenes.`);
      const at = round2(Number(op.atSec));
      const total = Number(scene.durationSec) || 0;
      if (!Number.isFinite(at) || at < MIN_SCENE_SEC || total - at < MIN_SCENE_SEC) {
        return fail(scenesIn, `Split point must leave at least ${MIN_SCENE_SEC}s on each side (scene is ${total}s).`);
      }
      const fraction = at / total;
      const [capA, capB] = splitTextAtFraction(scene.onScreenCaption ?? '', fraction);
      const [voiceA, voiceB] = splitTextAtFraction(scene.voiceoverLine ?? '', fraction);
      const first: ReelScene = {
        ...scene, durationSec: at, onScreenCaption: capA, voiceoverLine: voiceA,
        captionDurationSec: undefined, voiceLineStartSec: undefined, voiceLineEndSec: undefined,
      };
      const second: ReelScene = {
        ...scene, durationSec: round2(total - at), onScreenCaption: capB, voiceoverLine: voiceB,
        transitionIn: undefined, captionOffsetSec: undefined, captionDurationSec: undefined,
        voiceLineStartSec: undefined, voiceLineEndSec: undefined,
        // Voice audio was generated for the unsplit line.
        voiceStale: scene.voiceoverLine ? true : scene.voiceStale,
      };
      const next = [...scenes.slice(0, op.sceneIndex), first, second, ...scenes.slice(op.sceneIndex + 1)];
      return { ok: true, scenes: renumber(next), summary: `Scene ${op.sceneIndex + 1} split at ${at}s into two scenes` };
    }
    case 'move': {
      if (!validIndex(scenes, op.toIndex)) return fail(scenesIn, 'That destination scene does not exist.');
      if (op.toIndex === op.sceneIndex) return fail(scenesIn, 'The scene is already there.');
      const next = [...scenes];
      const [moved] = next.splice(op.sceneIndex, 1);
      next.splice(op.toIndex, 0, moved);
      // First scene never carries a transition-in.
      const cleaned = next.map((s, i) => (i === 0 ? { ...s, transitionIn: undefined } : s));
      return { ok: true, scenes: renumber(cleaned), summary: `Scene ${op.sceneIndex + 1} moved to position ${op.toIndex + 1}` };
    }
    case 'caption_timing': {
      const offset = round2(Number(op.offsetSec));
      const dur = round2(Number(op.durationSec));
      const sceneDur = Number(scene.durationSec) || 0;
      if (!Number.isFinite(offset) || offset < 0) return fail(scenesIn, 'Caption start cannot be before the scene starts.');
      if (!Number.isFinite(dur) || dur < MIN_CAPTION_SEC) return fail(scenesIn, `Caption must show for at least ${MIN_CAPTION_SEC}s.`);
      if (offset + dur > sceneDur + 0.001) {
        return fail(scenesIn, `Caption would run past the scene end (${sceneDur}s). Shorten it or trim the scene longer first.`);
      }
      const next = scenes.map((s, i) =>
        i === op.sceneIndex ? { ...s, captionOffsetSec: offset, captionDurationSec: dur } : s);
      return { ok: true, scenes: renumber(next), summary: `Scene ${op.sceneIndex + 1} caption shows ${offset}s–${round2(offset + dur)}s` };
    }
    case 'caption_text': {
      const text = String(op.text ?? '').trim().slice(0, MAX_CAPTION_CHARS);
      const next = scenes.map((s, i) => (i === op.sceneIndex ? { ...s, onScreenCaption: text } : s));
      return { ok: true, scenes: renumber(next), summary: `Scene ${op.sceneIndex + 1} caption text updated` };
    }
  }
}

/** Caption window actually used at render: explicit timing, else whole scene. */
export function captionWindowSec(scene: ReelScene): { offsetSec: number; durationSec: number; explicit: boolean } {
  const sceneDur = Number(scene.durationSec) || 0;
  if (scene.captionOffsetSec === undefined && scene.captionDurationSec === undefined) {
    return { offsetSec: 0, durationSec: sceneDur, explicit: false };
  }
  const offset = Math.min(Math.max(0, scene.captionOffsetSec ?? 0), sceneDur);
  const dur = Math.min(scene.captionDurationSec ?? sceneDur - offset, sceneDur - offset);
  return { offsetSec: round2(offset), durationSec: round2(Math.max(0, dur)), explicit: true };
}

// ── Hook variants (deterministic templates, labelled as templates) ──

export interface HookVariant {
  id: string;
  text: string;
  /** Always 'template' here — no provider is called. UI must label it. */
  source: 'template';
  templateName: string;
}

const cleanHook = (t: string) => t.replace(/\s+/g, ' ').trim().replace(/[.!]+$/, '');

/**
 * Template hook variants built only from the reel's own hook/topic words.
 * No new claims, numbers or promises are introduced; the creator picks
 * one (or none) and approval resets like any other content edit.
 */
export function hookVariants(input: { hook: string; title?: string; topic?: string }): HookVariant[] {
  const hook = cleanHook(input.hook ?? '');
  const topic = cleanHook(input.topic ?? input.title ?? '');
  const out: HookVariant[] = [];
  const seen = new Set<string>([hook.toLowerCase()]);
  const add = (templateName: string, text: string) => {
    const t = cleanHook(text);
    if (!t || t.split(/\s+/).length > 12 || seen.has(t.toLowerCase())) return;
    seen.add(t.toLowerCase());
    out.push({ id: `tpl-${out.length + 1}`, text: t, source: 'template', templateName });
  };
  if (hook) {
    const firstClause = cleanHook(hook.split(/[,;:—-]/)[0]);
    add('Shorter cut of your hook', firstClause);
    if (!hook.endsWith('?')) add('Question form', `${hook}?`);
    add('Direct address', `Watch this: ${hook.charAt(0).toLowerCase()}${hook.slice(1)}`);
  }
  if (topic) {
    add('Topic first', `${topic} — the part nobody shows you`);
    add('Before-you-start', `Before you start ${topic.charAt(0).toLowerCase()}${topic.slice(1)}, watch this`);
    add('Plain promise', `What actually happens with ${topic.charAt(0).toLowerCase()}${topic.slice(1)}`);
  }
  return out.slice(0, 5);
}

// ── Critique repair loop (deterministic fixes, no scores) ───────────

export interface CritiqueIssue {
  id: string;
  label: string;
  detail: string;
  /** Present only when a mechanical fix exists. */
  fix?: { label: string; op?: TimelineOp; hookText?: string };
}

/**
 * Issues derived from checks that already ran (coherence lint failures,
 * caption/voice mismatch data on the run) plus plain structural rules.
 * A fix is offered only where the repair is mechanical and safe; the
 * rest say what a human/provider rework must do. No score is computed.
 */
export function critiqueIssues(run: Pick<ReelRun, 'hook' | 'scenes' | 'coherenceLint' | 'critique'>): CritiqueIssue[] {
  const issues: CritiqueIssue[] = [];
  const scenes = run.scenes ?? [];

  for (const f of run.coherenceLint?.failedRules ?? []) {
    issues.push({
      id: `lint-${f.sceneNumber}-${f.rule}`,
      label: `Scene ${f.sceneNumber} failed check ${f.rule}`,
      detail: f.reason,
    });
  }
  scenes.forEach((s, i) => {
    const d = Number(s.durationSec) || 0;
    if (d > LONG_SCENE_ADVISORY_SEC) {
      issues.push({
        id: `long-scene-${i}`, label: `Scene ${i + 1} is ${d}s — a long hold (advisory, not a limit)`,
        detail: 'Long scenes can stall pacing; split it, or keep it if the hold is the point.',
        fix: { label: `Split scene ${i + 1} in half`, op: { type: 'split', sceneIndex: i, atSec: round2(d / 2) } },
      });
    } else if (d < MIN_SCENE_SEC) {
      issues.push({
        id: `short-scene-${i}`, label: `Scene ${i + 1} is ${d}s — under the ${MIN_SCENE_SEC}s minimum`,
        detail: 'Too short to read; lengthen it.',
        fix: { label: `Lengthen scene ${i + 1} to ${MIN_SCENE_SEC}s`, op: { type: 'trim', sceneIndex: i, durationSec: MIN_SCENE_SEC } },
      });
    }
    const capWords = (s.onScreenCaption ?? '').trim().split(/\s+/).filter(Boolean).length;
    const window = captionWindowSec(s);
    // ~3 words/sec is a conservative reading pace for on-screen text.
    if (capWords > 0 && window.durationSec > 0 && capWords / window.durationSec > 3.5 && d >= MIN_CAPTION_SEC) {
      const needed = Math.min(d, round2(capWords / 3));
      issues.push({
        id: `caption-fast-${i}`,
        label: `Scene ${i + 1} caption is ${capWords} words in ${window.durationSec}s — hard to read`,
        detail: needed > window.durationSec + 0.05
          ? 'Give the caption more of the scene, or shorten the words.'
          : 'The caption already fills the scene — shorten the words or lengthen the scene in the timeline editor.',
        fix: needed > window.durationSec + 0.05
          ? { label: `Show caption for ${needed}s`, op: { type: 'caption_timing', sceneIndex: i, offsetSec: 0, durationSec: needed } }
          : undefined,
      });
    }
    if (!s.onScreenCaption?.trim() && s.visualSourceType === 'text_card') {
      issues.push({
        id: `empty-textcard-${i}`, label: `Scene ${i + 1} is a text card with no text`,
        detail: 'Add caption text in the timeline editor — a blank card reads as a mistake.',
      });
    }
  });
  const hookWords = (run.hook ?? '').trim().split(/\s+/).filter(Boolean).length;
  if (hookWords > 12) {
    const shorter = hookVariants({ hook: run.hook })[0];
    issues.push({
      id: 'hook-long', label: `Hook is ${hookWords} words — long for the first seconds`,
      detail: 'Shorter hooks land faster. Template options are in Hook variants below.',
      fix: shorter ? { label: `Use template: “${shorter.text}”`, hookText: shorter.text } : undefined,
    });
  }
  for (const reason of run.critique?.failedReasons ?? []) {
    issues.push({
      id: `critique-${issues.length}`, label: 'Reviewer flagged this draft', detail: reason,
    });
  }
  return issues;
}

// ── Export presets + measured QA ────────────────────────────────────

export type ExportPresetId = 'vertical_9_16' | 'square_1_1' | 'landscape_16_9';
export interface ExportPreset {
  id: ExportPresetId;
  label: string;
  width: number;
  height: number;
  note: string;
}
export const EXPORT_PRESETS: ExportPreset[] = [
  { id: 'vertical_9_16', label: 'Vertical 9:16 — Reels / Shorts / TikTok', width: 1080, height: 1920, note: 'Default. Captions are authored for this frame.' },
  { id: 'square_1_1', label: 'Square 1:1 — feed post', width: 1080, height: 1080, note: 'Centre-crops the picture; captions reflow (smaller type, wrapped, lower-middle safe zone).' },
  { id: 'landscape_16_9', label: 'Landscape 16:9 — YouTube / desktop', width: 1920, height: 1080, note: 'Centre-crops the picture; captions reflow (height-sized type, wide wrap, lower-third safe zone).' },
];
export function exportPreset(id: string | undefined): ExportPreset {
  return EXPORT_PRESETS.find((p) => p.id === id) ?? EXPORT_PRESETS[0];
}

export interface ExportQaCheck {
  id: string;
  label: string;
  status: 'pass' | 'warn' | 'fail' | 'not_measured';
  measuredValue: string;
}

/** QA from measured fields only; missing measurements stay not_measured. */
export function exportQa(input: {
  preset: ExportPreset;
  measuredWidth?: number | null;
  measuredHeight?: number | null;
  measuredDurationSec?: number | null;
  sceneTotalSec: number;
  sceneCount: number;
  measuredLufs?: number | null;
  measuredTruePeakDb?: number | null;
  hasAudio?: boolean | null;
  sizeBytes?: number | null;
}): ExportQaCheck[] {
  const checks: ExportQaCheck[] = [];
  const { preset } = input;
  if (input.measuredWidth && input.measuredHeight) {
    const ok = input.measuredWidth === preset.width && input.measuredHeight === preset.height;
    checks.push({
      id: 'dimensions', label: 'Frame size', status: ok ? 'pass' : 'fail',
      measuredValue: `${input.measuredWidth}×${input.measuredHeight} (preset ${preset.width}×${preset.height})`,
    });
  } else {
    checks.push({ id: 'dimensions', label: 'Frame size', status: 'not_measured', measuredValue: 'Not rendered yet — render to measure.' });
  }
  if (input.measuredDurationSec != null) {
    const drift = Math.abs(input.measuredDurationSec - input.sceneTotalSec);
    checks.push({
      id: 'duration', label: 'Duration', status: drift <= 0.75 ? 'pass' : 'warn',
      measuredValue: `${input.measuredDurationSec}s rendered vs ${input.sceneTotalSec}s of scenes (${input.sceneCount} scenes)`,
    });
  } else {
    checks.push({
      id: 'duration', label: 'Duration', status: 'not_measured',
      measuredValue: `${input.sceneTotalSec}s of scenes (${input.sceneCount} scenes); rendered duration not measured yet.`,
    });
  }
  if (input.measuredLufs != null) {
    const ok = Math.abs(input.measuredLufs - -14) <= 2.5;
    checks.push({
      id: 'loudness', label: 'Loudness', status: ok ? 'pass' : 'warn',
      measuredValue: `${input.measuredLufs} LUFS measured (target −14 ±2.5)${input.measuredTruePeakDb != null ? ` · true peak ${input.measuredTruePeakDb} dBTP` : ''}`,
    });
  } else {
    checks.push({
      id: 'loudness', label: 'Loudness', status: 'not_measured',
      measuredValue: input.hasAudio === false ? 'No audio track — no loudness claimed.' : 'Not measured yet — render to measure.',
    });
  }
  checks.push({
    id: 'size', label: 'File size',
    status: input.sizeBytes ? 'pass' : 'not_measured',
    measuredValue: input.sizeBytes ? `${Math.round(input.sizeBytes / 1024)} KB` : 'Not rendered yet.',
  });
  return checks;
}

// ── Create wizard recipe rail ───────────────────────────────────────

export interface RailRow { label: string; value: string; ok: boolean }
/** Sticky recipe rail rows from real current settings; unknowns say so. */
export function recipeRail(input: {
  topic?: string;
  styleLabel?: string;
  pacingSecPerScene?: number | null;
  pacingEvidence?: string;
  costLabel?: string;
  providerLabel?: string;
  themeConfirmed: boolean;
  systemPaused: boolean;
}): RailRow[] {
  return [
    { label: 'Topic', value: input.topic?.trim() || 'Not set yet', ok: Boolean(input.topic?.trim()) },
    { label: 'Style / theme', value: input.styleLabel?.trim() || (input.themeConfirmed ? 'Confirmed' : 'Not confirmed yet'), ok: input.themeConfirmed },
    {
      label: 'Pacing',
      value: input.pacingSecPerScene
        ? `${input.pacingSecPerScene}s per scene${input.pacingEvidence ? ` · ${input.pacingEvidence}` : ''}`
        : 'Set by the recipe at generate time',
      ok: true,
    },
    { label: 'Cost', value: input.costLabel?.trim() || 'Free providers first; exact cost shown after the run, capped by your limits', ok: true },
    { label: 'Provider', value: input.providerLabel?.trim() || 'First available free provider; named in the draft after the run', ok: true },
    { label: 'System', value: input.systemPaused ? 'Paused — resume to generate' : 'Ready', ok: !input.systemPaused },
    { label: 'Approval', value: 'Draft waits for your approval; auto-publish is off', ok: true },
  ];
}
