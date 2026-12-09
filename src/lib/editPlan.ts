/**
 * Edit-plan DSL — declarative recipe generation can produce, humans can
 * edit as controls, and a compiler turns into an execution plan.
 *
 * A plan is plain JSON: format + timed scenes, each scene carrying
 * technique nodes (taxonomy id + params). Validation is structural +
 * semantic lint (unknown technique, param type/range, timing gaps and
 * overlaps, hook length, safe-zone keep-out). Compilation emits ordered
 * steps: FFmpeg filter fragments where ProofCut has a real path today,
 * graphics/audio ops for canvas/ASS, and explicit `manual-review` steps
 * for `missing` techniques — never a silent drop.
 *
 * Approval binding: canonicalEditPlan() + editPlanFingerprint() reuse the
 * approvalIntegrity canonical JSON + FNV-1a fingerprint, so an approved
 * plan is hash-bound exactly like an approved reel. Any param edit
 * changes the fingerprint and must reset approval.
 *
 * Status: production-ready as a data/validation layer; the compiler
 * emits a plan, it does not yet drive serverRender (that wiring is the
 * documented next step, see docs/EDITING_TAXONOMY_COVERAGE.md).
 */
import { TECHNIQUE_BY_ID, FORMAT_BY_ID } from '../data/editingTaxonomy';
import { contentFingerprint, stableStringify } from './approvalIntegrity';
import {
  buildBlurFillReframe,
  buildFocalCropScale,
  buildKeyframedOverlay,
  buildKeyframedZoom,
  buildLumaKeyMask,
  buildSafeZoneGuides,
  buildSpeedRamp,
  buildXfadeStep,
  type Easing,
} from './ffmpegFilters';

export interface TechniqueNode {
  techniqueId: string;
  params: Record<string, number | string | boolean>;
}

export interface EditScene {
  id: string;
  startSec: number;
  durationSec: number;
  /** e.g. 'hook' | 'setup' | 'payoff' | 'cta' — free label, hook is linted. */
  role?: string;
  techniques: TechniqueNode[];
}

export interface EditPlan {
  version: 1;
  formatId: string;
  title: string;
  scenes: EditScene[];
  /** Plan-level techniques (loudness, export, approval gate, credit). */
  globalTechniques: TechniqueNode[];
}

export interface EditPlanIssue {
  severity: 'error' | 'warning';
  code: string;
  message: string;
  sceneId?: string;
  techniqueId?: string;
}

export function validateEditPlan(plan: EditPlan): EditPlanIssue[] {
  const issues: EditPlanIssue[] = [];
  const err = (code: string, message: string, sceneId?: string, techniqueId?: string) =>
    issues.push({ severity: 'error', code, message, sceneId, techniqueId });
  const warn = (code: string, message: string, sceneId?: string, techniqueId?: string) =>
    issues.push({ severity: 'warning', code, message, sceneId, techniqueId });

  if (plan.version !== 1) err('version', `Unsupported edit-plan version ${plan.version}`);
  if (!FORMAT_BY_ID.has(plan.formatId)) err('format', `Unknown formatId "${plan.formatId}"`);
  if (plan.scenes.length === 0) err('empty', 'Edit plan has no scenes');

  const checkNode = (node: TechniqueNode, sceneId?: string) => {
    const tech = TECHNIQUE_BY_ID.get(node.techniqueId);
    if (!tech) {
      err('unknown-technique', `Unknown technique "${node.techniqueId}"`, sceneId, node.techniqueId);
      return;
    }
    if (sceneId && !tech.formatIds.includes(plan.formatId)) {
      warn('format-mismatch', `${tech.id} is not catalogued for format ${plan.formatId}`, sceneId, tech.id);
    }
    if (tech.execution.status === 'missing') {
      warn('not-executable', `${tech.id} has no execution path yet (${tech.execution.via}); compiler will emit a manual-review step`, sceneId, tech.id);
    }
    for (const [name, value] of Object.entries(node.params)) {
      const spec = tech.params.find((p) => p.name === name);
      if (!spec) {
        err('unknown-param', `${tech.id} has no param "${name}"`, sceneId, tech.id);
        continue;
      }
      if (spec.type === 'number') {
        if (typeof value !== 'number' || !Number.isFinite(value)) {
          err('param-type', `${tech.id}.${name} must be a finite number`, sceneId, tech.id);
        } else if ((spec.min !== undefined && value < spec.min) || (spec.max !== undefined && value > spec.max)) {
          err('param-range', `${tech.id}.${name}=${value} outside ${spec.min}..${spec.max}${spec.unit ?? ''}`, sceneId, tech.id);
        }
      } else if (spec.type === 'enum') {
        if (typeof value !== 'string' || !(spec.options ?? []).includes(value)) {
          err('param-enum', `${tech.id}.${name} must be one of ${(spec.options ?? []).join('|')}`, sceneId, tech.id);
        }
      } else if (typeof value !== 'boolean') {
        err('param-type', `${tech.id}.${name} must be boolean`, sceneId, tech.id);
      }
    }
  };

  const sorted = [...plan.scenes].sort((a, b) => a.startSec - b.startSec);
  let cursor = 0;
  for (const scene of sorted) {
    if (scene.durationSec <= 0) err('scene-duration', `Scene ${scene.id} duration must be > 0`, scene.id);
    if (scene.startSec > cursor + 0.001) {
      warn('timing-gap', `Gap of ${(scene.startSec - cursor).toFixed(2)}s before scene ${scene.id}`, scene.id);
    }
    if (scene.startSec < cursor - 0.001) {
      err('timing-overlap', `Scene ${scene.id} overlaps previous scene`, scene.id);
    }
    cursor = Math.max(cursor, scene.startSec + scene.durationSec);
    for (const node of scene.techniques) checkNode(node, scene.id);
  }
  const hook = sorted[0];
  if (hook && FORMAT_BY_ID.get(plan.formatId)?.family === 'short-form' && hook.durationSec > 3) {
    warn('hook-long', `First scene is ${hook.durationSec}s; short-form hook should land within ~2-3s`, hook.id);
  }
  for (const node of plan.globalTechniques) checkNode(node);
  if (!plan.globalTechniques.some((n) => n.techniqueId === 'export-approval-gate')) {
    warn('no-approval-gate', 'Plan has no export-approval-gate node; human approval is still required before publish');
  }
  return issues;
}

/** Canonical form for approval hash-binding: sorted scenes/nodes/keys. */
export function canonicalEditPlan(plan: EditPlan): string {
  const normNode = (n: TechniqueNode) => ({ techniqueId: n.techniqueId, params: n.params });
  return stableStringify({
    version: plan.version,
    formatId: plan.formatId,
    title: plan.title,
    scenes: [...plan.scenes]
      .sort((a, b) => a.startSec - b.startSec || a.id.localeCompare(b.id))
      .map((s) => ({
        id: s.id, startSec: s.startSec, durationSec: s.durationSec, role: s.role ?? null,
        techniques: [...s.techniques].sort((a, b) => a.techniqueId.localeCompare(b.techniqueId)).map(normNode),
      })),
    globalTechniques: [...plan.globalTechniques]
      .sort((a, b) => a.techniqueId.localeCompare(b.techniqueId)).map(normNode),
  });
}

export function editPlanFingerprint(plan: EditPlan): string {
  return contentFingerprint(JSON.parse(canonicalEditPlan(plan)) as unknown);
}

export interface ExecutionStep {
  order: number;
  kind: 'ffmpeg-filter' | 'graphics-op' | 'audio-op' | 'export-op' | 'manual-review';
  techniqueId: string;
  sceneId?: string;
  /** FFmpeg filter fragment or op name; params carried for the executor. */
  instruction: string;
  params: Record<string, number | string | boolean>;
}

type Params = Record<string, number | string | boolean>;
const num = (p: Params, name: string, fallback: number): number =>
  typeof p[name] === 'number' ? (p[name] as number) : fallback;
const easing = (p: Params): Easing => {
  const raw = String(p.easing ?? 'ease-in-out').replace(/-/g, '_');
  return (['linear', 'ease_in', 'ease_out', 'ease_in_out'].includes(raw)
    ? raw
    : 'ease_in_out') as Easing;
};

/**
 * Compiler fragments delegate to W5's ffmpegFilters builders (pure,
 * clamped string builders) so a compiled step is a real filter string,
 * not a description. Scene context supplies timing the builders need.
 */
const FFMPEG_FRAGMENTS: Record<
  string,
  (p: Params, scene?: EditScene) => string
> = {
  'hard-cut': () => 'concat (no transition frames)',
  'crossfade': (p, scene) =>
    buildXfadeStep({
      transition: 'fade',
      accumulatedSec: scene ? scene.startSec + scene.durationSec : 4,
      nextClipSec: scene?.durationSec ?? 4,
      durationSec: num(p, 'durationSec', 0.4),
    }).filter,
  'whip-pan': (p, scene) =>
    buildXfadeStep({
      transition: 'smoothleft',
      accumulatedSec: scene ? scene.startSec + scene.durationSec : 4,
      nextClipSec: scene?.durationSec ?? 4,
      durationSec: num(p, 'durationSec', 0.3),
    }).filter + ' (approximation, no motion blur)',
  'fade-to-black': (p, scene) =>
    buildXfadeStep({
      transition: 'fadeblack',
      accumulatedSec: scene ? scene.startSec + scene.durationSec : 4,
      nextClipSec: scene?.durationSec ?? 4,
      durationSec: num(p, 'durationSec', 0.6),
    }).filter,
  'zoom-transition': (p, scene) =>
    buildKeyframedZoom({
      keyframes: [
        { tSec: 0, value: 1 },
        { tSec: num(p, 'durationSec', 0.3), value: num(p, 'scaleTo', 1.25) },
      ],
      durationSec: scene?.durationSec ?? num(p, 'durationSec', 0.3),
      easing: easing(p),
    }),
  'ken-burns': (p, scene) =>
    buildKeyframedZoom({
      keyframes: [
        { tSec: 0, value: num(p, 'scaleFrom', 1) },
        { tSec: scene?.durationSec ?? 3, value: num(p, 'scaleTo', 1.15) },
      ],
      durationSec: scene?.durationSec ?? 3,
      easing: easing(p),
    }) + ` (preset ${String(p.preset ?? 'zoom_in_center')})`,
  'keyframed-transform': (p, scene) =>
    buildKeyframedZoom({
      keyframes: [
        { tSec: 0, value: num(p, 'scaleFrom', 1) },
        { tSec: scene?.durationSec ?? 3, value: num(p, 'scaleTo', 1.1) },
      ],
      durationSec: scene?.durationSec ?? 3,
      easing: easing(p),
    }) +
    ` (anchor ${String(p.anchor ?? 'centre')}; opacity ${num(p, 'opacityFrom', 1)}->${num(p, 'opacityTo', 1)} via buildOpacityFilter when <1)`,
  'speed-ramp': (p, scene) => {
    const dur = scene?.durationSec ?? 3;
    const rampAt = String(p.rampAt ?? 'middle');
    const split = rampAt === 'start' ? dur * 0.33 : rampAt === 'end' ? dur * 0.67 : dur / 2;
    return buildSpeedRamp({
      segments: [
        { startSec: 0, endSec: split, speed: num(p, 'speedFrom', 1) },
        { startSec: split, endSec: dur, speed: num(p, 'speedTo', 0.5) },
      ],
      hasAudio: true,
    }).filterComplex;
  },
  'picture-in-picture': (p) => {
    const sizePct = num(p, 'sizePct', 28);
    const w = Math.round((1080 * sizePct) / 100);
    const corner = String(p.corner ?? 'bottom-right');
    const x = corner.includes('right') ? 1080 - w - 24 : 24;
    const y = corner.includes('bottom') ? 1920 - Math.round(w * 1.4) - 360 : 220;
    return buildKeyframedOverlay({
      xKeyframes: [{ tSec: 0, value: x }],
      yKeyframes: [{ tSec: 0, value: y }],
      overlayWidth: w,
      overlayHeight: Math.round(w * 1.4),
    });
  },
  'mask-reveal': () => buildLumaKeyMask({}) + ' (brightness key only; not rotoscoping)',
  'subject-centre-reframe': (p) =>
    buildFocalCropScale({
      srcWidth: 1920, srcHeight: 1080,
      focalXNorm: num(p, 'focalX', 0.5), focalYNorm: num(p, 'focalY', 0.5),
    }),
  'blur-fill-reframe': (p) => buildBlurFillReframe({ blurSigma: num(p, 'blurSigma', 40) }),
  'platform-safe-zones': () => buildSafeZoneGuides({}) + ' (preview/QA guides only, never final export)',
  'audio-crossfade': (p) => `acrossfade=d=${num(p, 'durationSec', 0.5)}:c1=tri:c2=tri`,
  // Render lane blends final frames back to the opening frame (serverRender).
  'seamless-loop': (p) => `xfade=transition=fade:duration=${Math.min(0.6, Math.max(0.2, num(p, 'blendSec', 0.4)))} (to opening frame, same total duration)`, 
  'loudness-normalise': (p) => `loudnorm=I=${num(p, 'targetLufs', -14)}:TP=-1:LRA=11 (two-pass)`,
  'export-vertical-master': (p) => `scale=${num(p, 'width', 1080)}:${num(p, 'height', 1920)},format=yuv420p`,
};
const GRAPHICS_OPS = new Set(['kinetic-captions', 'static-banner-text', 'credit-line', 'lower-third', 'animated-chart', 'overlay-graphic-card', 'caption-safe-placement']);
const AUDIO_OPS = new Set(['music-ducking', 'silence-trim', 'beat-snapped-cuts']);

export function compileEditPlan(plan: EditPlan): { steps: ExecutionStep[]; issues: EditPlanIssue[] } {
  const issues = validateEditPlan(plan);
  const steps: ExecutionStep[] = [];
  let order = 0;
  const emit = (node: TechniqueNode, scene?: EditScene) => {
    const sceneId = scene?.id;
    const tech = TECHNIQUE_BY_ID.get(node.techniqueId);
    order += 1;
    if (!tech || tech.execution.status === 'missing') {
      steps.push({ order, kind: 'manual-review', techniqueId: node.techniqueId, sceneId, instruction: `Manual review: ${tech ? tech.execution.via : 'unknown technique'}`, params: node.params });
      return;
    }
    const fragment = FFMPEG_FRAGMENTS[node.techniqueId];
    if (fragment) {
      steps.push({ order, kind: ['loudness-normalise', 'audio-crossfade'].includes(node.techniqueId) ? 'audio-op' : 'ffmpeg-filter', techniqueId: node.techniqueId, sceneId, instruction: fragment(node.params, scene), params: node.params });
    } else if (GRAPHICS_OPS.has(node.techniqueId)) {
      steps.push({ order, kind: 'graphics-op', techniqueId: node.techniqueId, sceneId, instruction: `${node.techniqueId} via ASS/canvas (${tech.execution.via})`, params: node.params });
    } else if (AUDIO_OPS.has(node.techniqueId)) {
      steps.push({ order, kind: 'audio-op', techniqueId: node.techniqueId, sceneId, instruction: `${node.techniqueId} (${tech.execution.via})`, params: node.params });
    } else if (tech.domain === 'export') {
      steps.push({ order, kind: 'export-op', techniqueId: node.techniqueId, sceneId, instruction: tech.execution.via, params: node.params });
    } else {
      steps.push({ order, kind: 'manual-review', techniqueId: node.techniqueId, sceneId, instruction: `Partial execution — verify manually: ${tech.execution.via}`, params: node.params });
    }
  };
  for (const scene of [...plan.scenes].sort((a, b) => a.startSec - b.startSec)) {
    for (const node of scene.techniques) emit(node, scene);
  }
  for (const node of plan.globalTechniques) emit(node);
  return { steps, issues };
}
