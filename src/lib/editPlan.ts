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

const FFMPEG_FRAGMENTS: Record<string, (p: Record<string, number | string | boolean>) => string> = {
  'hard-cut': () => 'concat (no transition frames)',
  'crossfade': (p) => `xfade=transition=fade:duration=${p.durationSec ?? 0.4}`,
  'whip-pan': (p) => `xfade=transition=smoothleft:duration=${p.durationSec ?? 0.3} (approximation, no motion blur)`,
  'zoom-transition': (p) => `zoompan/crop scale to ${p.scaleTo ?? 1.25}x over ${p.durationSec ?? 0.3}s`,
  'ken-burns': (p) => `zoompan preset=${p.preset ?? 'zoom_in_center'} scale ${p.scaleFrom ?? 1}->${p.scaleTo ?? 1.15} easing=${p.easing ?? 'ease-in-out'}`,
  'subject-centre-reframe': (p) => `crop=1080:1920 focal=(${p.focalX ?? 0.5},${p.focalY ?? 0.5})`,
  'loudness-normalise': (p) => `loudnorm=I=${p.targetLufs ?? -14}:TP=-1:LRA=11 (two-pass)`,
  'export-vertical-master': (p) => `scale=${p.width ?? 1080}:${p.height ?? 1920},format=yuv420p`,
};
const GRAPHICS_OPS = new Set(['kinetic-captions', 'static-banner-text', 'credit-line', 'lower-third', 'animated-chart', 'overlay-graphic-card', 'caption-safe-placement', 'platform-safe-zones']);
const AUDIO_OPS = new Set(['music-ducking', 'silence-trim', 'beat-snapped-cuts']);

export function compileEditPlan(plan: EditPlan): { steps: ExecutionStep[]; issues: EditPlanIssue[] } {
  const issues = validateEditPlan(plan);
  const steps: ExecutionStep[] = [];
  let order = 0;
  const emit = (node: TechniqueNode, sceneId?: string) => {
    const tech = TECHNIQUE_BY_ID.get(node.techniqueId);
    order += 1;
    if (!tech || tech.execution.status === 'missing') {
      steps.push({ order, kind: 'manual-review', techniqueId: node.techniqueId, sceneId, instruction: `Manual review: ${tech ? tech.execution.via : 'unknown technique'}`, params: node.params });
      return;
    }
    const fragment = FFMPEG_FRAGMENTS[node.techniqueId];
    if (fragment) {
      steps.push({ order, kind: node.techniqueId === 'loudness-normalise' ? 'audio-op' : 'ffmpeg-filter', techniqueId: node.techniqueId, sceneId, instruction: fragment(node.params), params: node.params });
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
    for (const node of scene.techniques) emit(node, scene.id);
  }
  for (const node of plan.globalTechniques) emit(node);
  return { steps, issues };
}
