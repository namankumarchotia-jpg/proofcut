/**
 * Batch 34 lane C — seam renderer apply (dry-verified, gated).
 *
 * seamPlan (src/lib/seamLint.ts) was advisory-only: the pipeline
 * disclosed jl_overlap_broll / needs_cover / needs_review seams and
 * the renderer ignored them. This module is the apply path:
 *
 * plan -> render instructions -> dry verification -> (approval +
 * fingerprint gate) -> instructions the server renderer splices.
 *
 * Renderer architecture honesty (server/serverRender.ts): voice is
 * ONE continuous WAV mixed under the whole reel, so voice already
 * runs uninterrupted across every seam — there is no per-scene voice
 * stem to overlap. What a J/L seam needs from THIS renderer is the
 * visual half: cover the talking-head jump for the planned overlap
 * window. The instruction is therefore a fade xfade whose duration
 * equals the planned audioOverlapSec (the padded-clip model keeps
 * total duration and caption timing exact), with the voice track
 * disclosed as continuous — never claimed as a re-timed voice edit,
 * and never claimed as B-roll unless a cover asset was supplied.
 *
 * Per plan type:
 * - hard_cut_ok, no overlap: no_change (renderer default stands).
 * - hard_cut_ok with overlap cue / jl_overlap_broll: jl_cover_xfade
 *   (fade, duration = planned overlap, offset = seam boundary).
 *   Unavailable when there is no voice track to run across the seam
 *   (hasVoiceTrack false) — disclosed, not faked.
 * - needs_cover: cover_overlay ONLY when the caller supplies a
 *   cover asset id for that seam (window centred on the boundary,
 *   capped at half the shorter scene); otherwise unavailable with
 *   the reason named. No cover asset is invented.
 * - needs_review: unavailable. Unknown/corrupt seams are never
 *   auto-fixed.
 *
 * Gate: instructionsToApply is non-empty only when the caller
 * supplies approved:true AND expectedFingerprint matches the exact
 * scenes planned from. Unapproved/stale plans return the dry plan
 * for preview with applied:false and nothing to splice — the render
 * proceeds exactly as before (advisory disclosure stands).
 * Approval gate applies; auto-publish OFF. Licence untouched.
 *
 * Batch 82 owner fix (batch81 hunt #1, WORST): the dry verifier
 * banned only ;[]/whitespace in fragments, so a comma-chained
 * xfade=...,movie=/etc/passwd fragment verified ok (filtergraph
 * injection past the proof gate); NaN/negative scene durations
 * verified ok; a 200k guarantee-phone coverAssetId echoed into
 * reason/disclosures and applied; 5000 scenes produced 5000
 * blocks / 654k JSON; the approval fingerprint bound only
 * voiced/unvoiced, so a voiceover-line swap kept it; getter inputs
 * threw raw. Now fragments are whole-string allowlisted per kind
 * (exact labels/name/keys, enum + numeric-in-range values
 * cross-checked against the instruction fields — commas,
 * semicolons, brackets, quotes, backslashes, slashes, whitespace,
 * positional or duplicate args anywhere outside the one fixed
 * overlay enable='between(t,N,N)' template refuse), scene
 * durations must be finite in (0,3600], every echoed string
 * (cover id, plan/instruction reason) is slug/bound/screened via
 * the shared ffmpegAnalysis screening with a generic withheld
 * marker, scene count is capped with disclosure, the fingerprint
 * hashes the exact voiceover/sound-cue content, and all input
 * reads are getter-safe snapshots that fail closed generically.
 */
import crypto from 'crypto';
import { seamPlan, type SeamPlan, type SeamScene } from '../src/lib/seamLint';
import { isScreenedText, safeScreenedText } from './ffmpegAnalysis';

export const SEAM_RENDER_APPLY_VERSION = 'seam-render-apply-v1-2026-12-14-batch34';
/** Scene cap (batch82): 5000 scenes no longer plan/verify whole. */
export const MAX_SEAM_RENDER_SCENES = 200;
const MAX_SCENE_DURATION_SEC = 3600;
const MAX_BOUNDARY_SEC = 86_400;
const MAX_XFADE_DURATION_SEC = 5;
const MAX_REASON_CHARS = 500;
const MAX_BLOCKS = 20;

export type SeamInstructionKind =
  | 'no_change'
  | 'jl_cover_xfade'
  | 'cover_overlay'
  | 'unavailable';

export interface SeamRenderInstruction {
  seamIndex: number;
  planType: SeamPlan['type'];
  kind: SeamInstructionKind;
  /** Seam boundary on the reel timeline, seconds. */
  boundarySec: number;
  /** xfade/overlay window length, seconds (0 for no_change/unavailable). */
  durationSec: number;
  /** xfade offset (= boundary, padded-clip model) for jl_cover_xfade. */
  xfadeOffsetSec: number | null;
  /** Overlay window for cover_overlay. */
  overlayStartSec: number | null;
  overlayEndSec: number | null;
  coverAssetId: string | null;
  /** ffmpeg filter fragment template with {prev}/{cur}/{out} labels. */
  filterFragment: string | null;
  reason: string;
}

export interface SeamRenderApplyResult {
  version: typeof SEAM_RENDER_APPLY_VERSION;
  /** True only when approved + fingerprint matched + dry-verified. */
  applied: boolean;
  status:
    | 'applied'
    | 'applied_with_unavailable_seams'
    | 'blocked_unapproved'
    | 'blocked_fingerprint_mismatch'
    | 'blocked_dry_verification'
    | 'blocked_scene_cap'
    | 'blocked_invalid_input'
    | 'no_seams';
  fingerprint: string;
  plans: SeamPlan[];
  /** Dry plan for preview/disclosure, always present. */
  plannedInstructions: SeamRenderInstruction[];
  /** What the renderer may splice. Empty unless applied. */
  instructionsToApply: SeamRenderInstruction[];
  /** Per-seam xfade duration overrides (seamIndex -> seconds). */
  xfadeDurationBySeam: Record<number, number>;
  dryVerification: { ok: boolean; blocks: string[] };
  disclosures: string[];
  approvalRequired: true;
  autoPublish: false;
}

const ms = (sec: number) => Math.round(sec * 1000);
const sha = (text: string): string =>
  crypto.createHash('sha256').update(text).digest('hex').slice(0, 16);
const finiteIn = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;

/**
 * Cover asset ids are material slugs, never free text: bounded,
 * slug-shaped and screened, so a guarantee/phone/credential id
 * can neither echo nor apply. Callers (server.ts) wire this too.
 */
export function isValidSeamCoverAssetId(id: unknown): id is string {
  return typeof id === 'string' && id.trim() === id
    && /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(id)
    && !isScreenedText(id);
}

interface SceneSnapshot {
  /** Scenes safe to hand to seamPlan (bounded strings). */
  scenes: SeamScene[];
  fingerprint: string;
  count: number;
}

/**
 * Getter-safe scene snapshot + fingerprint. Reads each field
 * once; a throwing getter / non-array returns null (fail closed,
 * nothing echoed). The fingerprint hashes the EXACT voiceover
 * and sound-cue content (batch82: a line swap changes it), plus
 * duration and visual type, JSON-canonical so delimiter tricks
 * cannot collide two different scene lists.
 */
function snapshotScenes(raw: unknown): SceneSnapshot | null {
  try {
    if (!Array.isArray(raw)) return null;
    const count = raw.length;
    const scenes: SeamScene[] = [];
    const canonical: unknown[] = [count];
    for (let i = 0; i < Math.min(count, MAX_SEAM_RENDER_SCENES); i++) {
      const entry: unknown = raw[i];
      const rec = (typeof entry === 'object' && entry !== null && !Array.isArray(entry))
        ? entry as Record<string, unknown> : null;
      const durationSec: unknown = rec ? rec.durationSec : undefined;
      const visualSourceType: unknown = rec ? rec.visualSourceType : undefined;
      const soundCue: unknown = rec ? rec.soundCue : undefined;
      const voiceoverLine: unknown = rec ? rec.voiceoverLine : undefined;
      canonical.push([
        finiteIn(durationSec, -MAX_BOUNDARY_SEC, MAX_BOUNDARY_SEC)
          ? ms(durationSec) : 'corrupt',
        typeof visualSourceType === 'string' ? sha(visualSourceType) : 'corrupt',
        typeof soundCue === 'string' ? sha(soundCue)
          : soundCue === undefined || soundCue === null ? '' : 'corrupt',
        typeof voiceoverLine === 'string' ? sha(voiceoverLine)
          : voiceoverLine === undefined || voiceoverLine === null ? '' : 'corrupt',
      ]);
      scenes.push({
        durationSec: typeof durationSec === 'number' ? durationSec : NaN,
        visualSourceType: typeof visualSourceType === 'string'
          ? visualSourceType.slice(0, 200) : '',
        // Preserve corruption for seamPlan (non-string / oversize
        // cue or line = unmeasured) without carrying huge strings.
        soundCue: (typeof soundCue === 'string'
          ? soundCue.slice(0, 2000) : soundCue) as string | undefined,
        voiceoverLine: (typeof voiceoverLine === 'string'
          ? voiceoverLine.slice(0, 2000) : voiceoverLine) as string | undefined,
      });
    }
    return {
      scenes,
      count,
      fingerprint: crypto.createHash('sha256')
        .update(JSON.stringify(canonical)).digest('hex').slice(0, 24),
    };
  } catch {
    return null;
  }
}

/** Binds an apply approval to the exact scenes the plan was made from. */
export function seamRenderFingerprint(scenes: SeamScene[]): string {
  const snap = snapshotScenes(scenes);
  // Corrupt/getter input still gets a stable generic fingerprint
  // that no real scene list can match by accident.
  return snap ? snap.fingerprint : sha('seam-render-invalid-scenes');
}

const fmt = (n: number) => n.toFixed(3);
const NUMERIC = /^\d+(?:\.\d+)?$/;

/**
 * Whole-string fragment allowlist per kind (batch82). The ONLY
 * shapes that verify are the two generated templates with exact
 * labels, filter name and keys, an enum transition, and numeric
 * values in range that match the instruction's own fields. Any
 * comma chain (movie=/etc/passwd), semicolon, bracket label,
 * quote, backslash, slash, whitespace, positional or duplicate
 * argument refuses the whole fragment. The overlay enable slot
 * is the single fixed between(t,N,N) template — its commas and
 * quotes sit in fixed positions with numeric-only slots, so no
 * second filter or file source can be spliced through it.
 */
function fragmentAllowed(ins: SeamRenderInstruction): boolean {
  const fragment = ins.filterFragment;
  if (typeof fragment !== 'string' || fragment.length > 256) return false;
  if (ins.kind === 'jl_cover_xfade') {
    const m = fragment.match(
      /^\{prev\}\{cur\}xfade=([a-z]+=[A-Za-z0-9.]+(?::[a-z]+=[A-Za-z0-9.]+)*)\{out\}$/);
    if (!m) return false;
    const seen = new Map<string, string>();
    for (const pair of m[1].split(':')) {
      const eq = pair.indexOf('=');
      const key = pair.slice(0, eq);
      if (seen.has(key)) return false;
      seen.set(key, pair.slice(eq + 1));
    }
    if (seen.size !== 3 || seen.get('transition') !== 'fade') return false;
    const duration = seen.get('duration') ?? '';
    const offset = seen.get('offset') ?? '';
    if (!NUMERIC.test(duration) || !NUMERIC.test(offset)) return false;
    const d = Number(duration);
    const o = Number(offset);
    return d > 0 && d <= MAX_XFADE_DURATION_SEC
      && o >= 0 && o <= MAX_BOUNDARY_SEC
      && Math.abs(d - ins.durationSec) <= 0.001
      && Math.abs(o - ins.boundarySec) <= 0.001;
  }
  if (ins.kind === 'cover_overlay') {
    const m = fragment.match(
      /^\{prev\}\{cover\}overlay=x=(\d+):y=(\d+):enable='between\(t,(\d+(?:\.\d+)?),(\d+(?:\.\d+)?)\)'\{out\}$/);
    if (!m) return false;
    const x = Number(m[1]);
    const y = Number(m[2]);
    const start = Number(m[3]);
    const end = Number(m[4]);
    return x <= 4096 && y <= 4096
      && ins.overlayStartSec !== null && ins.overlayEndSec !== null
      && Math.abs(start - ins.overlayStartSec) <= 0.001
      && Math.abs(end - ins.overlayEndSec) <= 0.001
      && end > start;
  }
  return false;
}

const PLAN_TYPES = ['jl_overlap_broll', 'hard_cut_ok', 'needs_cover', 'needs_review'];
const KINDS = ['no_change', 'jl_cover_xfade', 'cover_overlay', 'unavailable'];

/** Getter-safe instruction snapshot; null entry = corrupt row. */
function snapshotInstruction(raw: unknown): SeamRenderInstruction | null {
  try {
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
    const r = raw as Record<string, unknown>;
    const ins: SeamRenderInstruction = {
      seamIndex: r.seamIndex as number,
      planType: r.planType as SeamPlan['type'],
      kind: r.kind as SeamInstructionKind,
      boundarySec: r.boundarySec as number,
      durationSec: r.durationSec as number,
      xfadeOffsetSec: r.xfadeOffsetSec as number | null,
      overlayStartSec: r.overlayStartSec as number | null,
      overlayEndSec: r.overlayEndSec as number | null,
      coverAssetId: r.coverAssetId as string | null,
      filterFragment: r.filterFragment as string | null,
      reason: r.reason as string,
    };
    return ins;
  } catch {
    return null;
  }
}

/**
 * Dry verification of instructions against the scenes: boundaries
 * are the cumulative scene ends, windows fit inside both
 * neighbours, fragments are whole-string allowlisted, unavailable
 * seams carry no fragment. Scene durations must be finite and
 * positive (NaN/negative refuse), echoed strings must be
 * bounded/screened, and counts are capped. A failed proof blocks
 * apply whatever the planner believed. Block messages carry only
 * numbers/enums — rejected text is never echoed.
 */
export function verifySeamRenderInstructions(
  scenes: SeamScene[],
  instructions: SeamRenderInstruction[],
): { ok: boolean; blocks: string[] } {
  const blocks: string[] = [];
  const push = (block: string): void => {
    if (blocks.length < MAX_BLOCKS) blocks.push(block);
  };
  const snap = snapshotScenes(scenes);
  if (!snap) return { ok: false, blocks: ['scene list is corrupt (withheld)'] };
  if (snap.count > MAX_SEAM_RENDER_SCENES) {
    return {
      ok: false,
      blocks: [`scene count ${snap.count} exceeds the seam render cap of ${MAX_SEAM_RENDER_SCENES} — capped, nothing verified whole`],
    };
  }
  let rawInstructions: unknown[];
  try {
    if (!Array.isArray(instructions)) {
      return { ok: false, blocks: ['instruction list is corrupt (withheld)'] };
    }
    if (instructions.length > MAX_SEAM_RENDER_SCENES) {
      return {
        ok: false,
        blocks: [`instruction count ${instructions.length} exceeds the seam render cap of ${MAX_SEAM_RENDER_SCENES} — capped, nothing verified whole`],
      };
    }
    rawInstructions = instructions.slice();
  } catch {
    return { ok: false, blocks: ['instruction list is corrupt (withheld)'] };
  }
  const list = snap.scenes;
  for (let i = 0; i < list.length; i++) {
    if (!finiteIn(list[i].durationSec, Number.MIN_VALUE, MAX_SCENE_DURATION_SEC)
      || list[i].durationSec <= 0) {
      push(`scene ${i + 1} duration is not finite and positive (withheld)`);
    }
  }
  if (list.length < 2) {
    if (rawInstructions.length) push('instructions for fewer than 2 scenes');
    return { ok: blocks.length === 0, blocks };
  }
  const boundaries: number[] = [];
  let cursor = 0;
  for (let i = 0; i < list.length - 1; i++) {
    cursor += finiteIn(list[i].durationSec, 0, MAX_SCENE_DURATION_SEC)
      ? list[i].durationSec : 0;
    boundaries.push(Math.round(cursor * 1000) / 1000);
  }
  const totalSec = boundaries[boundaries.length - 1]
    + (finiteIn(list[list.length - 1].durationSec, 0, MAX_SCENE_DURATION_SEC)
      ? list[list.length - 1].durationSec : 0);
  const seen = new Set<number>();
  for (const rawIns of rawInstructions) {
    const ins = snapshotInstruction(rawIns);
    if (!ins) {
      push('an instruction row is corrupt (withheld)');
      continue;
    }
    if (!Number.isInteger(ins.seamIndex) || ins.seamIndex < 1
      || ins.seamIndex >= list.length) {
      push('an instruction seam index is outside the scene range (withheld)');
      continue;
    }
    if (seen.has(ins.seamIndex)) push(`seam ${ins.seamIndex} has duplicate instructions`);
    seen.add(ins.seamIndex);
    if (!PLAN_TYPES.includes(ins.planType) || !KINDS.includes(ins.kind)) {
      push(`seam ${ins.seamIndex} plan type or kind is not in the allowlist (withheld)`);
      continue;
    }
    if (typeof ins.reason !== 'string' || ins.reason.length > MAX_REASON_CHARS
      || isScreenedText(ins.reason)) {
      push(`seam ${ins.seamIndex} reason is oversize or screened (withheld)`);
    }
    if (!finiteIn(ins.boundarySec, 0, MAX_BOUNDARY_SEC)
      || Math.abs(ins.boundarySec - boundaries[ins.seamIndex - 1]) > 0.001) {
      push(`seam ${ins.seamIndex} boundary does not equal the cumulative scene end (withheld)`);
    }
    const shorter = Math.min(
      list[ins.seamIndex - 1].durationSec, list[ins.seamIndex].durationSec);
    if (ins.kind === 'jl_cover_xfade' || ins.kind === 'cover_overlay') {
      if (!finiteIn(ins.durationSec, Number.MIN_VALUE, MAX_XFADE_DURATION_SEC)
        || ins.durationSec <= 0
        || !Number.isFinite(shorter)
        || ins.durationSec > shorter / 2 + 0.001) {
        push(`seam ${ins.seamIndex} window does not fit half the shorter scene (withheld)`);
      }
      if (!fragmentAllowed(ins)) {
        push(`seam ${ins.seamIndex} filter fragment is not in the whole-string allowlist (withheld)`);
      }
    } else {
      if (ins.filterFragment !== null) {
        push(`seam ${ins.seamIndex} ${ins.kind} instruction must carry no filter fragment`);
      }
      if (ins.durationSec !== 0 || ins.xfadeOffsetSec !== null
        || ins.overlayStartSec !== null || ins.overlayEndSec !== null
        || ins.coverAssetId !== null) {
        push(`seam ${ins.seamIndex} ${ins.kind} instruction carries window/cover fields it must not`);
      }
    }
    if (ins.kind === 'jl_cover_xfade') {
      if (ins.xfadeOffsetSec !== ins.boundarySec
        || ins.overlayStartSec !== null || ins.overlayEndSec !== null
        || ins.coverAssetId !== null) {
        push(`seam ${ins.seamIndex} xfade offset must equal the boundary in the padded-clip model`);
      }
    }
    if (ins.kind === 'cover_overlay') {
      if (!isValidSeamCoverAssetId(ins.coverAssetId)) {
        push(`seam ${ins.seamIndex} cover asset id is invalid or screened (withheld)`);
      }
      if (ins.xfadeOffsetSec !== null
        || !finiteIn(ins.overlayStartSec, 0, MAX_BOUNDARY_SEC)
        || !finiteIn(ins.overlayEndSec, 0, MAX_BOUNDARY_SEC)
        || ins.overlayEndSec <= ins.overlayStartSec
        || ins.overlayStartSec > ins.boundarySec
        || ins.overlayEndSec < ins.boundarySec
        || ins.overlayEndSec > totalSec + 0.001
        || Math.abs((ins.overlayEndSec - ins.overlayStartSec) - ins.durationSec) > 0.001) {
        push(`seam ${ins.seamIndex} cover overlay window is invalid (withheld)`);
      }
    }
  }
  let missing = 0;
  for (let i = 1; i < list.length; i++) {
    if (!seen.has(i)) missing += 1;
  }
  if (missing) {
    push(`${missing} seam(s) have no instruction (every seam must be accounted for)`);
  }
  if (blocks.length >= MAX_BLOCKS) {
    blocks[MAX_BLOCKS - 1] = 'further seam verification blocks withheld (capped)';
  }
  return { ok: blocks.length === 0, blocks };
}

/** Getter-safe cover-id map snapshot, bounded; null = corrupt. */
function snapshotCoverIds(raw: unknown): Map<number, unknown> | null {
  const out = new Map<number, unknown>();
  if (raw === undefined || raw === null) return out;
  try {
    if (typeof raw !== 'object' || Array.isArray(raw)) return null;
    const entries = Object.entries(raw as Record<string, unknown>);
    if (entries.length > MAX_SEAM_RENDER_SCENES) return null;
    for (const [key, value] of entries) {
      const seamIndex = Number(key);
      if (Number.isInteger(seamIndex) && seamIndex >= 1
        && seamIndex <= MAX_SEAM_RENDER_SCENES) {
        out.set(seamIndex, value);
      }
    }
    return out;
  } catch {
    return null;
  }
}

function blockedResult(
  status: SeamRenderApplyResult['status'],
  fingerprint: string,
  disclosure: string,
): SeamRenderApplyResult {
  return {
    version: SEAM_RENDER_APPLY_VERSION,
    applied: false,
    status,
    fingerprint,
    plans: [],
    plannedInstructions: [],
    instructionsToApply: [],
    xfadeDurationBySeam: {},
    dryVerification: { ok: false, blocks: [disclosure] },
    disclosures: [
      disclosure,
      'Seam render apply: licence untouched; human approval gate applies; auto-publish OFF.',
    ],
    approvalRequired: true,
    autoPublish: false,
  };
}

export function planSeamRenderApply(input: {
  scenes: SeamScene[];
  /** Explicit human approval to apply seam instructions at render. */
  approved?: boolean;
  /** Fingerprint from seamRenderFingerprint at approval time. */
  expectedFingerprint?: string;
  /** Whether a continuous voice track will be mixed (J/L premise). */
  hasVoiceTrack: boolean;
  /** Cover asset ids by seamIndex, for needs_cover seams. */
  coverAssetIds?: Record<number, string>;
}): SeamRenderApplyResult {
  // Getter-safe field snapshot: a throwing getter fails closed
  // with a generic disclosure, never a raw throw echo.
  let rawScenes: unknown;
  let approvedRaw: unknown;
  let expectedRaw: unknown;
  let hasVoiceRaw: unknown;
  let coverRaw: unknown;
  try {
    if (typeof input !== 'object' || input === null) throw new Error('bad');
    rawScenes = input.scenes;
    approvedRaw = input.approved;
    expectedRaw = input.expectedFingerprint;
    hasVoiceRaw = input.hasVoiceTrack;
    coverRaw = input.coverAssetIds;
  } catch {
    return blockedResult(
      'blocked_invalid_input', seamRenderFingerprint([]),
      'Seam render apply input is corrupt (withheld) — nothing spliced.');
  }
  const snap = snapshotScenes(rawScenes);
  if (!snap) {
    return blockedResult(
      'blocked_invalid_input', seamRenderFingerprint([]),
      'Seam render apply scene list is corrupt (withheld) — nothing spliced.');
  }
  const { scenes, fingerprint } = snap;
  if (snap.count > MAX_SEAM_RENDER_SCENES) {
    return blockedResult(
      'blocked_scene_cap', fingerprint,
      `Seam render apply capped: ${snap.count} scenes exceeds the cap of ${MAX_SEAM_RENDER_SCENES} — plan withheld whole, nothing spliced; split the reel or approve seams in sections.`);
  }
  const coverIds = snapshotCoverIds(coverRaw);
  if (!coverIds) {
    return blockedResult(
      'blocked_invalid_input', fingerprint,
      'Seam render apply cover asset map is corrupt (withheld) — nothing spliced.');
  }
  const approved = approvedRaw === true;
  const hasVoiceTrack = hasVoiceRaw === true;
  const expectedFingerprint = typeof expectedRaw === 'string'
    && expectedRaw.length <= 128 ? expectedRaw : undefined;

  // Plans are re-screened before any echo: seamPlan already
  // redacts, but a reason that somehow carries screened text is
  // replaced wholesale, never partially quoted.
  const plans: SeamPlan[] = seamPlan(scenes).map((plan: SeamPlan) => ({
    seamIndex: plan.seamIndex,
    type: plan.type,
    audioOverlapSec: finiteIn(plan.audioOverlapSec, 0, MAX_XFADE_DURATION_SEC)
      ? plan.audioOverlapSec : 0,
    reason: safeScreenedText(plan.reason, 320,
      'seam reason withheld (screened)'),
  }));
  const disclosures: string[] = [];
  const boundaries: number[] = [];
  let cursor = 0;
  for (let i = 0; i < scenes.length - 1; i++) {
    cursor += finiteIn(scenes[i].durationSec, 0, MAX_SCENE_DURATION_SEC)
      ? scenes[i].durationSec : 0;
    boundaries.push(Math.round(cursor * 1000) / 1000);
  }

  const plannedInstructions: SeamRenderInstruction[] = plans
    .filter((plan) => plan.seamIndex >= 1 && plan.seamIndex < scenes.length)
    .map((plan) => {
      const boundarySec = boundaries[plan.seamIndex - 1] ?? 0;
      const base: SeamRenderInstruction = {
        seamIndex: plan.seamIndex,
        planType: plan.type,
        kind: 'unavailable',
        boundarySec,
        durationSec: 0,
        xfadeOffsetSec: null,
        overlayStartSec: null,
        overlayEndSec: null,
        coverAssetId: null,
        filterFragment: null,
        reason: plan.reason,
      };
      if (plan.type === 'needs_review') {
        return {
          ...base,
          reason: `seam ${plan.seamIndex} needs human review (${plan.reason}) — renderer apply unavailable, cut ships as planned only if the approver accepts it`,
        };
      }
      if (plan.type === 'needs_cover') {
        const rawCoverId = coverIds.get(plan.seamIndex);
        if (rawCoverId === undefined || rawCoverId === null || rawCoverId === '') {
          return {
            ...base,
            reason: `seam ${plan.seamIndex} needs B-roll/insert cover but no cover asset was supplied — renderer apply unavailable, no cover invented`,
          };
        }
        if (!isValidSeamCoverAssetId(rawCoverId)) {
          return {
            ...base,
            reason: `seam ${plan.seamIndex} cover asset id is invalid, oversize or screened (withheld) — renderer apply unavailable, no cover invented`,
          };
        }
        const coverAssetId = rawCoverId;
        const shorter = Math.min(
          scenes[plan.seamIndex - 1].durationSec,
          scenes[plan.seamIndex].durationSec);
        if (!finiteIn(shorter, Number.MIN_VALUE, MAX_SCENE_DURATION_SEC)
          || shorter <= 0) {
          return {
            ...base,
            reason: `seam ${plan.seamIndex} scene duration is corrupt (withheld) — renderer apply unavailable`,
          };
        }
        const durationSec = Math.round(Math.min(0.45, shorter / 2) * 1000) / 1000;
        const overlayStartSec = Math.round(
          Math.max(0, boundarySec - durationSec / 2) * 1000) / 1000;
        const overlayEndSec = Math.round((overlayStartSec + durationSec) * 1000) / 1000;
        return {
          ...base,
          kind: 'cover_overlay' as const,
          durationSec,
          overlayStartSec,
          overlayEndSec,
          coverAssetId,
          filterFragment:
            `{prev}{cover}overlay=x=0:y=0:enable='between(t,${fmt(overlayStartSec)},${fmt(overlayEndSec)})'{out}`,
          reason: `seam ${plan.seamIndex} covered by supplied asset ${coverAssetId} over ${fmt(overlayStartSec)}–${fmt(overlayEndSec)}s`,
        };
      }
      // hard_cut_ok / jl_overlap_broll
      if (plan.audioOverlapSec <= 0) {
        return {
          ...base,
          kind: 'no_change' as const,
          reason: `seam ${plan.seamIndex} hard cut reads deliberate (${plan.reason}) — renderer default stands`,
        };
      }
      if (!hasVoiceTrack) {
        return {
          ...base,
          reason: `seam ${plan.seamIndex} plans ${plan.audioOverlapSec}s J/L overlap but no voice track will be mixed — nothing to run across the seam, renderer apply unavailable`,
        };
      }
      return {
        ...base,
        kind: 'jl_cover_xfade' as const,
        durationSec: plan.audioOverlapSec,
        xfadeOffsetSec: boundarySec,
        filterFragment:
          `{prev}{cur}xfade=transition=fade:duration=${fmt(plan.audioOverlapSec)}:offset=${fmt(boundarySec)}{out}`,
        reason:
          `seam ${plan.seamIndex} J/L cover: voice is one continuous track across the seam; ` +
          `visual jump covered by a ${plan.audioOverlapSec}s fade at ${boundarySec}s` +
          (plan.type === 'jl_overlap_broll'
            ? ' (crossfade cover only — no B-roll asset was supplied or claimed)'
            : ''),
      };
    });

  const dryVerification = verifySeamRenderInstructions(scenes, plannedInstructions);
  const unavailable = plannedInstructions.filter((i) => i.kind === 'unavailable');
  const actionable = plannedInstructions.filter(
    (i) => i.kind === 'jl_cover_xfade' || i.kind === 'cover_overlay',
  );

  let status: SeamRenderApplyResult['status'];
  let applied = false;
  if (scenes.length < 2) {
    status = 'no_seams';
    disclosures.push('Seam render apply: fewer than 2 scenes — no seams, nothing to apply.');
  } else if (!dryVerification.ok) {
    status = 'blocked_dry_verification';
    disclosures.push(
      `Seam render apply BLOCKED by dry verification (${dryVerification.blocks.join('; ')}) — no seam instruction spliced.`,
    );
  } else if (!approved) {
    status = 'blocked_unapproved';
    disclosures.push(
      'Seam render apply not approved — plan is dry/preview only, renderer splices nothing; advisory seam disclosure stands.',
    );
  } else if (!expectedFingerprint || expectedFingerprint !== fingerprint) {
    status = 'blocked_fingerprint_mismatch';
    disclosures.push(
      'Seam render apply fingerprint mismatch (scenes changed since approval, or none supplied) — re-plan and re-approve; nothing spliced.',
    );
  } else {
    applied = true;
    status = unavailable.length ? 'applied_with_unavailable_seams' : 'applied';
    disclosures.push(
      `Seam render apply approved + fingerprint matched: ${actionable.length} seam instruction(s) spliced, ` +
      `${unavailable.length} unavailable (disclosed per seam), ` +
      `${plannedInstructions.length - actionable.length - unavailable.length} no-change. ` +
      'Total duration and caption timing preserved by the padded-clip model.',
    );
  }
  for (const ins of unavailable) disclosures.push(`Seam render apply unavailable: ${ins.reason}.`);
  disclosures.push('Seam render apply: licence untouched; human approval gate applies; auto-publish OFF.');

  const instructionsToApply = applied ? actionable : [];
  const xfadeDurationBySeam: Record<number, number> = {};
  for (const ins of instructionsToApply) {
    if (ins.kind === 'jl_cover_xfade') xfadeDurationBySeam[ins.seamIndex] = ins.durationSec;
  }

  return {
    version: SEAM_RENDER_APPLY_VERSION,
    applied,
    status,
    fingerprint,
    plans,
    plannedInstructions,
    instructionsToApply,
    xfadeDurationBySeam,
    dryVerification,
    disclosures,
    approvalRequired: true,
    autoPublish: false,
  };
}
