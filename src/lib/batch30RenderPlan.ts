/**
 * Batch 30 piece B — dry validated overlay / zoom / speed render
 * plan. The ffmpeg fragment builders already exist
 * (lib/ffmpegFilters: buildKeyframedOverlay, buildKeyframedZoom,
 * buildSpeedRamp/atempoChain, owner-fixed in batch 29 to throw on
 * NaN/out-of-range instead of clamping) and editPlan compiles
 * technique nodes to fragments — but nothing validated the PLAN
 * around them: overlay placement against the platform safe zones
 * and caption band, per-asset licence/source identity, zoom source
 * honesty (zoompan is a stills path), or speed-ramp audio honesty
 * (atempo pitch preservation and its artefact range, voice
 * intelligibility). batch29Wiring disclosed exactly this gap:
 * "overlay/zoom/speed/opacity plan data is not persisted on the run
 * record, so those sections were not audited".
 *
 * This module is that plan layer: pure, local, zero quota. It
 * validates first (fail-closed on NaN/out-of-range — nothing is
 * clamped, truncated or substituted), then delegates fragment
 * building to ffmpegFilters inside a guard, so either owner
 * behaviour (throw or return) lands as block-or-fragment, never a
 * corrupt filter string. A blocked plan emits no fragment for the
 * blocked step.
 *
 * Licence honesty: every overlay asset carries id/title/source/
 * licence verbatim; unknown or non-commercial licence blocks
 * agency and warns disclosed in personal mode (batch29Wiring
 * precedent), missing identity/source blocks both modes, and
 * nothing here clears rights. Approval gate: the plan ends at
 * pending_creator_approval, autoPublish false.
 *
 * Wiring: compileEditPlan (lib/editPlan) runs auditEditPlanRender
 * over its picture-in-picture / ken-burns / zoom-transition /
 * speed-ramp nodes and surfaces the issues; serverRender does not
 * consume this plan yet (see docs/batch30-render-plan.md).
 */
import {
  atempoChain,
  buildKeyframedOverlay,
  buildKeyframedZoom,
  buildSpeedRamp,
  type Easing,
  type SpeedSegment,
} from './ffmpegFilters';
import { TEXT_SAFE_INSETS } from './layoutSafeZones';
import type { EditPlan, EditPlanIssue } from './editPlan';

export const BATCH30_RENDER_PLAN_VERSION = 'batch30-render-plan-2026-12-14';

/** Disclosed planning bounds (builder ranges, restated for the plan). */
export const RENDER_PLAN_BOUNDS = {
  zoomScale: [1, 3] as const,
  speed: [0.25, 4] as const,
  /** atempo quality cliff per stage; outside = artefact warning. */
  atempoCleanSpeed: [0.5, 2] as const,
  fps: [1, 60] as const,
  maxOverlays: 8,
  maxSpeedSegments: 16,
};

export type RenderPlanMode = 'personal' | 'agency';
export type RenderPlanVerdict = 'pass' | 'warn' | 'block';

export interface OverlayAssetIdentity {
  id: string;
  title: string;
  /** Provenance verbatim (library/creator/file); empty = block. */
  source: string;
  /** Licence label verbatim; never upgraded or cleared here. */
  licence: string;
  /** Caller claim, cross-checked against the label, never trusted. */
  commercialAllowed?: boolean;
}

export interface OverlayPlanStep {
  kind: 'overlay';
  asset: OverlayAssetIdentity;
  /** Placement in output-frame px. */
  x: number;
  y: number;
  width: number;
  height: number;
  startSec: number;
  endSec: number;
  opacity?: number;
}

export interface ZoomPlanStep {
  kind: 'zoom';
  zoomKind: 'ken_burns' | 'punch_in';
  /** zoompan selects the first frame: stills/graphics only. */
  sourceKind: 'still' | 'graphic' | 'video';
  scaleFrom: number;
  scaleTo: number;
  startSec: number;
  endSec: number;
  focalXNorm?: number;
  focalYNorm?: number;
  easing?: Easing;
}

export interface SpeedPlanStep {
  kind: 'speed';
  segments: SpeedSegment[];
  hasAudio: boolean;
  /** Voice speed changes are an intelligibility risk, disclosed. */
  audioKind?: 'voice' | 'music' | 'mixed' | 'none';
  fps?: number;
}

export type RenderPlanStepInput = OverlayPlanStep | ZoomPlanStep | SpeedPlanStep;

export interface RenderPlanInput {
  frame: { width: number; height: number; fps?: number };
  durationSec: number;
  mode?: RenderPlanMode;
  steps: RenderPlanStepInput[];
}

export interface RenderPlanStepResult {
  index: number;
  kind: RenderPlanStepInput['kind'];
  verdict: RenderPlanVerdict;
  issues: string[];
  /** FFmpeg fragment; null when blocked — no corrupt filter ships. */
  fragment: string | null;
  /** Licence/source disclosure for overlay steps. */
  licenceDisclosure?: string;
  /** Speed steps: output duration after the ramp. */
  outputDurationSec?: number;
}

export interface RenderPlan {
  version: typeof BATCH30_RENDER_PLAN_VERSION;
  verdict: RenderPlanVerdict;
  issues: string[];
  steps: RenderPlanStepResult[];
  disclosure: string;
  approvalStatus: 'pending_creator_approval';
  autoPublish: false;
}

const finite = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v);
const nonEmpty = (v: unknown): v is string =>
  typeof v === 'string' && v.trim().length > 0;
const errText = (err: unknown): string =>
  err instanceof Error ? err.message : String(err);

/** Licence label read: unknown/non-commercial detection, no clearing. */
function licenceRisk(label: string): 'unknown' | 'non_commercial' | 'labelled' {
  const l = label.trim().toLowerCase();
  if (!l || l.includes('unknown') || l.includes('unrecorded') || l === 'none') {
    return 'unknown';
  }
  if (
    /\bnc\b|non[-\s]?commercial|editorial[-\s]?only|personal[-\s]?use/.test(l)
  ) {
    return 'non_commercial';
  }
  return 'labelled';
}

function planOverlay(
  step: OverlayPlanStep,
  input: RenderPlanInput,
  mode: RenderPlanMode,
): Omit<RenderPlanStepResult, 'index'> {
  const issues: string[] = [];
  let blocked = false;
  const block = (m: string) => { blocked = true; issues.push(m); };
  const { width: W, height: H } = input.frame;
  const sx = W / 1080;
  const sy = H / 1920;

  const asset = step.asset ?? ({} as OverlayAssetIdentity);
  if (!nonEmpty(asset.id)) block('overlay asset has no id — its licence record cannot be traced');
  if (!nonEmpty(asset.title)) block(`overlay asset "${String(asset.id)}" has no title`);
  if (!nonEmpty(asset.source)) {
    block(`overlay asset "${String(asset.id)}" has no source — provenance unrecorded, placement refused`);
  }
  const risk = licenceRisk(typeof asset.licence === 'string' ? asset.licence : '');
  const licenceDisclosure =
    `overlay "${String(asset.title)}" (${String(asset.id)}) source "${String(asset.source)}", ` +
    `licence "${String(asset.licence)}" verbatim — surfaced, never cleared`;
  if (risk !== 'labelled') {
    const msg =
      `overlay asset "${String(asset.id)}" licence "${String(asset.licence)}" is ${risk.replace('_', '-')} — ` +
      'not confirmed commercial-allowed';
    if (mode === 'agency') block(`${msg}; agency plan blocked until rights are confirmed`);
    else issues.push(`Personal mode warning (agency would block): ${msg}; confirm rights before use.`);
  }
  if (asset.commercialAllowed === true && risk !== 'labelled') {
    issues.push(
      `overlay asset "${String(asset.id)}" claims commercialAllowed=true but its licence label reads ${risk.replace('_', '-')} — claim not trusted, label governs`,
    );
  }

  for (const [label, v] of [
    ['x', step.x], ['y', step.y], ['width', step.width], ['height', step.height],
    ['startSec', step.startSec], ['endSec', step.endSec],
  ] as const) {
    if (!finite(v)) block(`overlay ${label} is ${String(v)} — placement/timing unmeasured, not clamped`);
  }
  if (step.opacity !== undefined && (!finite(step.opacity) || step.opacity < 0 || step.opacity > 1)) {
    block(`overlay opacity ${String(step.opacity)} is outside 0..1`);
  }
  if (!blocked) {
    if (step.width <= 0 || step.height <= 0) block('overlay width/height must be positive');
    if (step.x < 0 || step.y < 0 || step.x + step.width > W || step.y + step.height > H) {
      block(
        `overlay rect (${step.x},${step.y} ${step.width}x${step.height}) leaves the ${W}x${H} frame — off-frame placement refused, not clamped into view`,
      );
    }
    // Platform keep-outs (builder reserves, scaled): right action
    // rail + bottom tray. The builder would clamp the expression
    // into the safe area, silently moving the approved placement —
    // the plan blocks instead so the human approves what renders.
    const safeRight = Math.round(150 * sx);
    const safeBottom = Math.round(330 * sy);
    if (step.x + step.width > W - safeRight) {
      block(`overlay crosses the right action rail (x+width ${step.x + step.width} > ${W - safeRight}) — it would sit under platform UI or be silently clamped`);
    }
    if (step.y + step.height > H - safeBottom) {
      block(`overlay crosses the bottom tray reserve (y+height ${step.y + step.height} > ${H - safeBottom}) — it would sit under platform UI or be silently clamped`);
    }
    if (step.y < Math.round(TEXT_SAFE_INSETS.top * sy)) {
      issues.push(
        `overlay top ${step.y}px is inside the top safe inset (${Math.round(TEXT_SAFE_INSETS.top * sy)}px) — platform chrome may cover it`,
      );
    }
    // Caption band (layoutSafeZones: caption block + subtitle zone,
    // x inside safe insets). Covering it buries the captions the
    // sound-off read depends on: warn, human decides.
    const capX0 = Math.round(TEXT_SAFE_INSETS.left * sx);
    const capX1 = Math.round((1080 - TEXT_SAFE_INSETS.right) * sx);
    const capY0 = Math.round(896 * sy);
    const capY1 = Math.round(1248 * sy);
    if (
      step.x < capX1 && step.x + step.width > capX0 &&
      step.y < capY1 && step.y + step.height > capY0
    ) {
      issues.push(
        'overlay overlaps the caption/subtitle band — it may bury captions; move it or accept disclosed',
      );
    }
    if (step.startSec < 0 || step.endSec <= step.startSec || step.endSec > input.durationSec) {
      block(
        `overlay window ${step.startSec}–${step.endSec}s is not inside the ${input.durationSec}s reel`,
      );
    }
  }
  if (blocked) {
    return { kind: 'overlay', verdict: 'block', issues, fragment: null, licenceDisclosure };
  }
  try {
    const fragment = buildKeyframedOverlay({
      xKeyframes: [{ tSec: 0, value: step.x }],
      yKeyframes: [{ tSec: 0, value: step.y }],
      outWidth: W,
      outHeight: H,
      overlayWidth: step.width,
      overlayHeight: step.height,
    });
    return {
      kind: 'overlay',
      verdict: issues.length ? 'warn' : 'pass',
      issues,
      fragment:
        `${fragment}:enable='between(t,${step.startSec},${step.endSec})'` +
        (step.opacity !== undefined && step.opacity < 1
          ? ` (opacity ${step.opacity} via alpha pre-filter, yuva420p)`
          : ''),
      licenceDisclosure,
    };
  } catch (err) {
    return {
      kind: 'overlay',
      verdict: 'block',
      issues: [...issues, `overlay fragment builder refused (${errText(err)}) — no fragment emitted`],
      fragment: null,
      licenceDisclosure,
    };
  }
}

function planZoom(
  step: ZoomPlanStep,
  input: RenderPlanInput,
): Omit<RenderPlanStepResult, 'index'> {
  const issues: string[] = [];
  let blocked = false;
  const block = (m: string) => { blocked = true; issues.push(m); };
  const [lo, hi] = RENDER_PLAN_BOUNDS.zoomScale;
  for (const [label, v] of [
    ['scaleFrom', step.scaleFrom], ['scaleTo', step.scaleTo],
    ['startSec', step.startSec], ['endSec', step.endSec],
  ] as const) {
    if (!finite(v)) block(`zoom ${label} is ${String(v)} — unmeasured, not clamped`);
  }
  if (!blocked) {
    if (step.scaleFrom < lo || step.scaleFrom > hi || step.scaleTo < lo || step.scaleTo > hi) {
      block(`zoom scale ${step.scaleFrom}->${step.scaleTo} outside ${lo}..${hi} (zoompan cannot zoom out below 1; above ${hi} is a disclosed planning bound)`);
    }
    if (step.startSec < 0 || step.endSec <= step.startSec || step.endSec > input.durationSec) {
      block(`zoom window ${step.startSec}–${step.endSec}s is not inside the ${input.durationSec}s reel`);
    }
    for (const [label, v] of [['focalXNorm', step.focalXNorm], ['focalYNorm', step.focalYNorm]] as const) {
      if (v !== undefined && (!finite(v) || v < 0 || v > 1)) {
        block(`zoom ${label} ${String(v)} is outside 0..1 — focal point unmeasured`);
      }
    }
    if (step.zoomKind === 'ken_burns' && step.sourceKind === 'video') {
      block(
        'Ken Burns via zoompan selects the first frame only — on video it would freeze the clip; use a still/graphic or a crop-expression pan (not built), disclosed not substituted',
      );
    }
    if (step.zoomKind === 'punch_in' && step.sourceKind === 'video') {
      issues.push(
        'punch-in fragment is zoompan-based (first-frame select): on moving footage it reads as a still punch, not a tracked zoom — accept disclosed or supply a still',
      );
    }
    if (step.scaleFrom === step.scaleTo) {
      issues.push('zoom scale does not change — this is a static crop, not a zoom; named so the plan is not credited with motion');
    }
  }
  if (blocked) return { kind: 'zoom', verdict: 'block', issues, fragment: null };
  try {
    const fragment = buildKeyframedZoom({
      keyframes: [
        { tSec: 0, value: step.scaleFrom },
        { tSec: step.endSec - step.startSec, value: step.scaleTo },
      ],
      durationSec: step.endSec - step.startSec,
      fps: input.frame.fps,
      outWidth: input.frame.width,
      outHeight: input.frame.height,
      focalXNorm: step.focalXNorm,
      focalYNorm: step.focalYNorm,
      easing: step.easing,
    });
    return { kind: 'zoom', verdict: issues.length ? 'warn' : 'pass', issues, fragment };
  } catch (err) {
    return {
      kind: 'zoom',
      verdict: 'block',
      issues: [...issues, `zoom fragment builder refused (${errText(err)}) — no fragment emitted`],
      fragment: null,
    };
  }
}

function planSpeed(
  step: SpeedPlanStep,
  input: RenderPlanInput,
): Omit<RenderPlanStepResult, 'index'> {
  const issues: string[] = [];
  let blocked = false;
  const block = (m: string) => { blocked = true; issues.push(m); };
  const [lo, hi] = RENDER_PLAN_BOUNDS.speed;
  const [cleanLo, cleanHi] = RENDER_PLAN_BOUNDS.atempoCleanSpeed;
  if (!Array.isArray(step.segments) || step.segments.length === 0) {
    block('speed step has no segments — nothing to ramp');
  } else if (step.segments.length > RENDER_PLAN_BOUNDS.maxSpeedSegments) {
    block(`speed step has ${step.segments.length} segments (planning bound ${RENDER_PLAN_BOUNDS.maxSpeedSegments})`);
  }
  if (typeof step.hasAudio !== 'boolean') {
    block('speed step hasAudio is not a boolean — audio handling undecidable, desync risk');
  }
  const segments = Array.isArray(step.segments) ? step.segments : [];
  segments.forEach((s, i) => {
    if (!finite(s?.startSec) || !finite(s?.endSec) || !finite(s?.speed)) {
      block(`speed segment ${i + 1} has non-finite timing/speed — unmeasured, not clamped`);
      return;
    }
    if (s.startSec < 0 || s.endSec <= s.startSec || s.endSec > input.durationSec) {
      block(`speed segment ${i + 1} window ${s.startSec}–${s.endSec}s is not inside the ${input.durationSec}s reel`);
    }
    if (s.speed < lo || s.speed > hi) {
      block(`speed segment ${i + 1} speed ${s.speed} outside ${lo}..${hi} — a clamped audio speed would desync from the video setpts`);
    }
  });
  const sorted = [...segments].sort((a, b) => a.startSec - b.startSec);
  for (let i = 1; i < sorted.length; i++) {
    if (finite(sorted[i].startSec) && finite(sorted[i - 1].endSec) &&
        sorted[i].startSec < sorted[i - 1].endSec) {
      block('speed segments overlap — concat would duplicate footage');
    }
  }
  if (!blocked) {
    const covered = sorted.reduce((a, s) => a + (s.endSec - s.startSec), 0);
    if (covered < input.durationSec - 0.001) {
      issues.push(
        `speed segments cover ${Math.round(covered * 100) / 100}s of the ${input.durationSec}s reel — footage outside segments is dropped by the ramp concat, disclosed`,
      );
    }
    for (const s of sorted) {
      if (step.hasAudio && (s.speed < cleanLo || s.speed > cleanHi)) {
        issues.push(
          `audio at ${s.speed}x: atempo is pitch-preserved (WSOLA, no chipmunk shift) but outside ${cleanLo}..${cleanHi} per stage artefacts are audible — chained stages (${atempoChain(s.speed)}), quality disclosed not hidden`,
        );
      }
      if (step.hasAudio && step.audioKind === 'voice' && s.speed !== 1) {
        issues.push(
          `voice audio speed ${s.speed}x: pitch is preserved by atempo, but speech rate/intelligibility changes — human approves the read, not just the timing`,
        );
      }
    }
    if (!step.hasAudio && step.audioKind && step.audioKind !== 'none') {
      issues.push(
        `speed step declares audioKind "${step.audioKind}" but hasAudio=false — audio would be dropped by the ramp; confirm silence is intended`,
      );
    }
  }
  if (blocked) return { kind: 'speed', verdict: 'block', issues, fragment: null };
  try {
    const ramp = buildSpeedRamp({
      segments: sorted,
      hasAudio: step.hasAudio,
      fps: step.fps ?? input.frame.fps,
    });
    return {
      kind: 'speed',
      verdict: issues.length ? 'warn' : 'pass',
      issues,
      fragment: ramp.filterComplex,
      outputDurationSec: ramp.outputDurationSec,
    };
  } catch (err) {
    return {
      kind: 'speed',
      verdict: 'block',
      issues: [...issues, `speed fragment builder refused (${errText(err)}) — no fragment emitted`],
      fragment: null,
    };
  }
}

/**
 * Validate an overlay/zoom/speed plan and build its fragments.
 * Fail-closed: corrupt frame/duration/step data blocks the plan;
 * a blocked step emits no fragment. Bounds are disclosed planning
 * defaults, not measured outcomes.
 */
export function buildRenderPlan(input: RenderPlanInput): RenderPlan {
  const mode = input?.mode ?? 'agency';
  const issues: string[] = [];
  const frame = input?.frame ?? { width: Number.NaN, height: Number.NaN };
  if (!finite(frame.width) || frame.width <= 0 || !finite(frame.height) || frame.height <= 0) {
    issues.push(`frame ${String(frame.width)}x${String(frame.height)} is not finite/positive — placement unmeasured`);
  }
  if (frame.fps !== undefined &&
      (!finite(frame.fps) || frame.fps < RENDER_PLAN_BOUNDS.fps[0] || frame.fps > RENDER_PLAN_BOUNDS.fps[1])) {
    issues.push(`frame fps ${String(frame.fps)} outside ${RENDER_PLAN_BOUNDS.fps[0]}..${RENDER_PLAN_BOUNDS.fps[1]}`);
  }
  if (!finite(input?.durationSec) || input.durationSec <= 0) {
    issues.push(`durationSec ${String(input?.durationSec)} is not finite/positive — timing unmeasured`);
  }
  if (mode !== 'agency' && mode !== 'personal') {
    issues.push(`mode "${String(mode)}" is not personal/agency — licence eligibility cannot be decided`);
  }
  if (!Array.isArray(input?.steps)) {
    issues.push('steps is not an array — no plan to validate');
  }
  const overlayCount = (input?.steps ?? []).filter((s) => s?.kind === 'overlay').length;
  if (overlayCount > RENDER_PLAN_BOUNDS.maxOverlays) {
    issues.push(`${overlayCount} overlays exceed the planning bound ${RENDER_PLAN_BOUNDS.maxOverlays} — clutter/occlusion risk, split the plan`);
  }
  if (issues.length) {
    return {
      version: BATCH30_RENDER_PLAN_VERSION,
      verdict: 'block',
      issues,
      steps: [],
      disclosure:
        `Render plan BLOCKED before step validation: ${issues.join(' ')} ` +
        'Human approval required, auto-publish OFF.',
      approvalStatus: 'pending_creator_approval',
      autoPublish: false,
    };
  }
  const steps = input.steps.map((step, index) => {
    const result =
      step?.kind === 'overlay' ? planOverlay(step, input, mode)
      : step?.kind === 'zoom' ? planZoom(step, input)
      : step?.kind === 'speed' ? planSpeed(step, input)
      : {
          kind: (step as { kind?: string })?.kind as RenderPlanStepInput['kind'],
          verdict: 'block' as const,
          issues: [`unknown render step kind "${String((step as { kind?: unknown })?.kind)}" — refused, not dropped silently`],
          fragment: null,
        };
    return { index, ...result };
  });
  const verdict: RenderPlanVerdict = steps.some((s) => s.verdict === 'block')
    ? 'block'
    : steps.some((s) => s.verdict === 'warn')
      ? 'warn'
      : 'pass';
  const allIssues = steps.flatMap((s) => s.issues.map((i) => `step ${s.index + 1} (${s.kind}): ${i}`));
  return {
    version: BATCH30_RENDER_PLAN_VERSION,
    verdict,
    issues: allIssues,
    steps,
    disclosure:
      `Render plan (${mode}) ${verdict}: ${steps.length} step(s) ` +
      `(${steps.filter((s) => s.kind === 'overlay').length} overlay, ` +
      `${steps.filter((s) => s.kind === 'zoom').length} zoom, ` +
      `${steps.filter((s) => s.kind === 'speed').length} speed) validated against ` +
      'safe zones, caption band, licence identity and atempo honesty; ' +
      'dry plan only — nothing rendered. Human approval required, auto-publish OFF.',
    approvalStatus: 'pending_creator_approval',
    autoPublish: false,
  };
}

/* ------------------------------------------------------------------ */
/* Edit-plan audit (compileEditPlan wiring)                            */
/* ------------------------------------------------------------------ */

const num = (p: Record<string, number | string | boolean>, name: string, fallback: number): number =>
  typeof p[name] === 'number' ? (p[name] as number) : fallback;

/**
 * Audit the overlay/zoom/speed nodes of a declarative edit plan
 * through the same plan validation. Edit-plan nodes carry no asset
 * identity, so picture-in-picture licence reads unrecorded (warn,
 * named) rather than blocked — the asset record lives with the
 * sourcing lane; placement/timing corruption still errors.
 */
export function auditEditPlanRender(plan: EditPlan): EditPlanIssue[] {
  const issues: EditPlanIssue[] = [];
  const totalSec = plan.scenes.reduce(
    (a, s) => Math.max(a, (finite(s.startSec) ? s.startSec : 0) + (finite(s.durationSec) ? s.durationSec : 0)),
    0,
  );
  for (const scene of plan.scenes) {
    for (const node of scene.techniques) {
      const p = node.params;
      const push = (result: RenderPlan, code: string) => {
        for (const step of result.steps) {
          for (const issue of step.issues) {
            issues.push({
              severity: step.verdict === 'block' ? 'error' : 'warning',
              code,
              message: `${node.techniqueId}: ${issue}`,
              sceneId: scene.id,
              techniqueId: node.techniqueId,
            });
          }
        }
        if (!result.steps.length) {
          for (const issue of result.issues) {
            issues.push({
              severity: 'error', code,
              message: `${node.techniqueId}: ${issue}`,
              sceneId: scene.id, techniqueId: node.techniqueId,
            });
          }
        }
      };
      if (node.techniqueId === 'picture-in-picture') {
        const sizePct = num(p, 'sizePct', 28);
        const w = Math.round((1080 * sizePct) / 100);
        const corner = String(p.corner ?? 'bottom-right');
        const x = corner.includes('right') ? 1080 - w - 24 : 24;
        const y = corner.includes('bottom') ? 1920 - Math.round(w * 1.4) - 360 : 220;
        const result = buildRenderPlan({
          frame: { width: 1080, height: 1920 },
          durationSec: totalSec || scene.durationSec,
          mode: 'personal',
          steps: [{
            kind: 'overlay',
            asset: {
              id: `pip-${scene.id}`,
              title: 'picture-in-picture (asset identity not carried by edit plan)',
              source: 'edit-plan node — asset record lives with the sourcing lane',
              licence: 'licence unrecorded in edit plan',
            },
            x, y, width: w, height: Math.round(w * 1.4),
            startSec: scene.startSec,
            endSec: scene.startSec + scene.durationSec,
          }],
        });
        push(result, 'render_plan_overlay');
      } else if (node.techniqueId === 'ken-burns' || node.techniqueId === 'zoom-transition') {
        const result = buildRenderPlan({
          frame: { width: 1080, height: 1920 },
          durationSec: totalSec || scene.durationSec,
          steps: [{
            kind: 'zoom',
            zoomKind: node.techniqueId === 'ken-burns' ? 'ken_burns' : 'punch_in',
            // Edit-plan nodes do not record the source kind; still is
            // the zoompan builder's contract, disclosed in the doc.
            sourceKind: 'still',
            scaleFrom: node.techniqueId === 'ken-burns' ? num(p, 'scaleFrom', 1) : 1,
            scaleTo: num(p, 'scaleTo', node.techniqueId === 'ken-burns' ? 1.15 : 1.25),
            startSec: scene.startSec,
            endSec: scene.startSec + scene.durationSec,
          }],
        });
        push(result, 'render_plan_zoom');
      } else if (node.techniqueId === 'speed-ramp') {
        const dur = scene.durationSec;
        const rampAt = String(p.rampAt ?? 'middle');
        const split = rampAt === 'start' ? dur * 0.33 : rampAt === 'end' ? dur * 0.67 : dur / 2;
        const result = buildRenderPlan({
          frame: { width: 1080, height: 1920 },
          durationSec: dur,
          steps: [{
            kind: 'speed',
            segments: [
              { startSec: 0, endSec: split, speed: num(p, 'speedFrom', 1) },
              { startSec: split, endSec: dur, speed: num(p, 'speedTo', 0.5) },
            ],
            hasAudio: true,
            audioKind: 'mixed',
          }],
        });
        push(result, 'render_plan_speed');
      }
    }
  }
  return issues;
}
