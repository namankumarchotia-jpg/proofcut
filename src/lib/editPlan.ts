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
import { auditEditPlanRender } from './batch30RenderPlan';
import {
  ownerClaimLabelUnsafe, ownerDigitPhoneHit,
} from './ownerTextFold';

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


// Batch 55 (batch54 hunt #5): sensitive/guarantee/invisible text,
// non-finite timings and approval params are validation ERRORS at
// source; canonical/fingerprint reject error plans and compile
// refuses them (no steps). Messages never echo offending text.
// Licence text is never cleared here; the approval gate node is a
// requirement to warn about, never an approval itself.
// Batch 71 (batch70 hunt #4): validation work is bounded at entry —
// only the first EDIT_PLAN_MAX_SCENES scenes / capped techniques,
// params and fields are inspected, total technique nodes and the
// issue list are capped (truncation disclosed as its own issue,
// error-severity when any suppressed issue was an error), so a
// 100k-scene plan can no longer emit 200k issues. Canonical and
// fingerprint return a withheld read (null) on error plans instead
// of throwing; null is never a fingerprint and never approval.
export const EDIT_PLAN_MAX_SCENES = 500;
export const EDIT_PLAN_MAX_TECHNIQUES_PER_SCENE = 200;
export const EDIT_PLAN_MAX_GLOBAL_TECHNIQUES = 200;
export const EDIT_PLAN_MAX_TECHNIQUE_NODES = 5000;
export const EDIT_PLAN_MAX_PARAMS_PER_NODE = 50;
export const EDIT_PLAN_MAX_ISSUES = 200;
const EDIT_PLAN_MAX_FIELDS = 64;

/** Cap an issue list, disclosing truncation (never silently). */
function capEditPlanIssues(issues: EditPlanIssue[]): EditPlanIssue[] {
  if (issues.length <= EDIT_PLAN_MAX_ISSUES) return issues;
  const kept = issues.slice(0, EDIT_PLAN_MAX_ISSUES - 1);
  const suppressed = issues.slice(EDIT_PLAN_MAX_ISSUES - 1);
  kept.push({
    severity: suppressed.some((i) => i.severity === 'error') ? 'error' : 'warning',
    code: 'issues-truncated',
    message: `Edit plan produced more than ${EDIT_PLAN_MAX_ISSUES} validation issues — list truncated, plan withheld from canonical/fingerprint binding until fixed`,
  });
  return kept;
}
const INVISIBLE_RE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const foldDigits = (t: string): string =>
  t.replace(/[٠-٩۰-۹०-९০-৯０-９]/g, (ch) => {
    const cp = ch.codePointAt(0) ?? 48;
    for (const base of [0x660, 0x6f0, 0x966, 0x9e6, 0xff10]) {
      if (cp >= base && cp <= base + 9) return String(cp - base);
    }
    return ch;
  });
export function editPlanTextUnsafe(text: unknown, max = 2000): boolean {
  if (typeof text !== 'string') return true;
  if (text.length > max || INVISIBLE_RE.test(text) || /[\r\n]/.test(text)) return true;
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(text)) return true;
  if ((foldDigits(text).match(/\d[\d .-]{7,}\d/g) ?? [])
    .some((run) => run.replace(/\D/g, '').length >= 9)) return true;
  // Batch 112 (batch111 hunt #2): widen the owner-fold way —
  // secret/token label+code incl. squashed/leet (secret_hunter2,
  // s3cret, tokenabc123), guaranteeing + guarantee inflections,
  // leet clearance (cl34red), disregard/forget/override
  // injection, spelled phone (ownerClaimLabelUnsafe) and
  // digit-script phone in any script (ownerDigitPhoneHit).
  // Bare secret/token noun prose ("secret ingredient", "queue
  // token counter", "cleared the desk") stays ordinary prose;
  // a clean licence label (CC-BY 4.0) stays verbatim data.
  if (ownerClaimLabelUnsafe(text) || ownerDigitPhoneHit(text)) return true;
  return /\b(otp|cvv|password|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text)
    || /\bguarantee[ds]?\b/i.test(text)
    || /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i.test(text)
    || /\b(licence cleared|license cleared|commercial use allowed|own all rights|all rights owned|rights cleared|cleared for commercial)\b/i.test(text);
}
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const APPROVAL_KEY = /^(approved|approval|approve|publish|published|auto[-_]?publish|human[-_]?approved)$/i;
const DANGEROUS_KEY = /^(__proto__|constructor|prototype)$/;
const safeLabel = (v: unknown, max = 80): string =>
  typeof v === 'string' && v.trim() && !editPlanTextUnsafe(v, max) ? v : '(withheld)';

/**
 * Batch 112 (batch111 hunt #2): getter-safe bounded snapshot.
 * Every field validate/canonical/compile judge is read exactly
 * once into plain data, so a throwing getter fails closed
 * generic (never echoing) and a flip getter cannot validate
 * clean then canonicalise/compile screened text. Arrays past
 * their caps keep one placeholder so the existing over-cap
 * errors still fire without reading past the cap; extra keys
 * are carried name-only (values never read). Null = unreadable.
 */
const EDIT_PLAN_CORRUPT_ISSUE: EditPlanIssue = {
  severity: 'error', code: 'plan-corrupt',
  message: 'Edit plan is unreadable/corrupt — withheld generic, nothing canonicalised, fingerprinted or compiled',
};
function snapshotEditPlan(plan: unknown): Record<string, unknown> | null {
  try {
    if (!isRec(plan)) return null;
    const read = (obj: Record<string, unknown>, key: string): unknown => obj[key];
    const extraKeys = (obj: Record<string, unknown>, known: string[]) => {
      const keys = Object.keys(obj);
      const out: Record<string, unknown> = Object.create(null);
      for (const k of keys.slice(0, EDIT_PLAN_MAX_FIELDS)) {
        if (!known.includes(k)) out[k] = undefined;
      }
      if (keys.length > EDIT_PLAN_MAX_FIELDS) {
        // Keep the too-many-fields error reachable: pad name-only
        // keys until the snapshot itself is over the field cap.
        let n = 0;
        while (Object.keys(out).length + known.length
          <= EDIT_PLAN_MAX_FIELDS) {
          out[`__overflow_${n++}`] = undefined;
        }
      }
      return out;
    };
    const snapshotNode = (node: unknown): unknown => {
      if (!isRec(node)) return node;
      const paramsRaw = read(node, 'params');
      let params: unknown = paramsRaw;
      if (isRec(paramsRaw)) {
        const names = Object.keys(paramsRaw);
        const copied: Record<string, unknown> = Object.create(null);
        for (const name of names.slice(0, EDIT_PLAN_MAX_PARAMS_PER_NODE)) {
          copied[name] = read(paramsRaw, name);
        }
        if (names.length > EDIT_PLAN_MAX_PARAMS_PER_NODE) {
          copied.__overflow__ = undefined;
        }
        params = copied;
      }
      return {
        ...extraKeys(node, ['techniqueId', 'params']),
        techniqueId: read(node, 'techniqueId'), params,
      };
    };
    const snapshotNodes = (v: unknown, max: number): unknown => {
      if (!Array.isArray(v)) return v;
      const items = v.slice(0, max).map(snapshotNode);
      if (v.length > max) items.push(null);
      return items;
    };
    const snapshotScene = (scene: unknown): unknown => {
      if (!isRec(scene)) return scene;
      return {
        ...extraKeys(scene,
          ['id', 'startSec', 'durationSec', 'role', 'techniques']),
        id: read(scene, 'id'),
        startSec: read(scene, 'startSec'),
        durationSec: read(scene, 'durationSec'),
        role: read(scene, 'role'),
        techniques: snapshotNodes(
          read(scene, 'techniques'), EDIT_PLAN_MAX_TECHNIQUES_PER_SCENE),
      };
    };
    const scenesRaw = read(plan, 'scenes');
    let scenes: unknown = scenesRaw;
    if (Array.isArray(scenesRaw)) {
      const items = scenesRaw.slice(0, EDIT_PLAN_MAX_SCENES)
        .map(snapshotScene);
      if (scenesRaw.length > EDIT_PLAN_MAX_SCENES) items.push(null);
      scenes = items;
    }
    return {
      ...extraKeys(plan,
        ['version', 'formatId', 'title', 'scenes', 'globalTechniques']),
      version: read(plan, 'version'),
      formatId: read(plan, 'formatId'),
      title: read(plan, 'title'),
      scenes,
      globalTechniques: snapshotNodes(
        read(plan, 'globalTechniques'), EDIT_PLAN_MAX_GLOBAL_TECHNIQUES),
    };
  } catch {
    return null;
  }
}

export function validateEditPlan(plan: EditPlan): EditPlanIssue[] {
  // Batch 112: judge the getter-safe snapshot only. A non-object
  // plan keeps the established corrupt error; an unreadable
  // (throwing-getter) plan fails closed generic, never echoing.
  if (!isRec(plan)) return validateEditPlanSnapshot(plan);
  const snapshot = snapshotEditPlan(plan);
  if (!snapshot) return [{ ...EDIT_PLAN_CORRUPT_ISSUE }];
  return validateEditPlanSnapshot(snapshot as unknown as EditPlan);
}

function validateEditPlanSnapshot(plan: EditPlan): EditPlanIssue[] {
  const issues: EditPlanIssue[] = [];
  // Batch 71: issue emission itself is capped; suppressed issues
  // are counted and disclosed by one truncation issue at the end.
  let suppressedIssues = 0;
  let suppressedError = false;
  const pushIssue = (issue: EditPlanIssue) => {
    if (issues.length < EDIT_PLAN_MAX_ISSUES - 1) issues.push(issue);
    else {
      suppressedIssues += 1;
      if (issue.severity === 'error') suppressedError = true;
    }
  };
  const err = (code: string, message: string, sceneId?: string, techniqueId?: string) =>
    pushIssue({ severity: 'error', code, message, sceneId, techniqueId });
  const warn = (code: string, message: string, sceneId?: string, techniqueId?: string) =>
    pushIssue({ severity: 'warning', code, message, sceneId, techniqueId });
  const finish = (): EditPlanIssue[] => {
    if (suppressedIssues > 0) {
      issues.push({
        severity: suppressedError ? 'error' : 'warning',
        code: 'issues-truncated',
        message: `Edit plan produced more than ${EDIT_PLAN_MAX_ISSUES} validation issues — list truncated, plan withheld from canonical/fingerprint binding until fixed`,
      });
    }
    return issues;
  };

  if (!isRec(plan)) {
    err('plan-corrupt', 'Edit plan is missing or not an object — withheld, nothing compiled or fingerprinted');
    return finish();
  }
  const planKeys = Object.keys(plan);
  if (planKeys.length > EDIT_PLAN_MAX_FIELDS) {
    err('too-many-fields', 'Edit plan carries too many fields — corrupt or runaway plan withheld');
  }
  for (const key of planKeys.slice(0, EDIT_PLAN_MAX_FIELDS)) {
    if (APPROVAL_KEY.test(key) || DANGEROUS_KEY.test(key)) {
      err('approval-param', 'Edit plan carries an approval/publish field — approval is a human gate outside the plan, never a plan field');
    }
  }
  if (plan.version !== 1) err('version', 'Unsupported edit-plan version (withheld)');
  const formatId = typeof plan.formatId === 'string' ? plan.formatId : '';
  if (!formatId || editPlanTextUnsafe(formatId, 80) || !FORMAT_BY_ID.has(formatId)) {
    err('format', `Unknown or unsafe formatId "${safeLabel(plan.formatId)}"`);
  }
  if (typeof plan.title !== 'string' || !plan.title.trim() || editPlanTextUnsafe(plan.title, 300)) {
    err('sensitive-text', 'Edit plan title is blank, oversized, or carries sensitive/guarantee text — withheld, not echoed');
  }
  // Batch 71: slice at entry — scenes/techniques past the caps are
  // never inspected, so validation work stays bounded however
  // large the supplied plan is. The cap breach is still an error.
  const scenesAll: unknown[] = Array.isArray(plan.scenes) ? plan.scenes : [];
  const scenesRaw = scenesAll.slice(0, EDIT_PLAN_MAX_SCENES);
  if (!Array.isArray(plan.scenes) || scenesAll.length === 0) err('empty', 'Edit plan has no scenes');
  if (scenesAll.length > EDIT_PLAN_MAX_SCENES) err('too-many-scenes', `Edit plan has more than ${EDIT_PLAN_MAX_SCENES} scenes — corrupt or runaway plan withheld, scenes past the cap not inspected`);
  const globalsAll: unknown[] = Array.isArray(plan.globalTechniques) ? plan.globalTechniques : [];
  const globalsRaw = globalsAll.slice(0, EDIT_PLAN_MAX_GLOBAL_TECHNIQUES);
  if (!Array.isArray(plan.globalTechniques)) err('plan-corrupt', 'Edit plan globalTechniques is not a list');
  if (globalsAll.length > EDIT_PLAN_MAX_GLOBAL_TECHNIQUES) err('too-many-techniques', `Edit plan has more than ${EDIT_PLAN_MAX_GLOBAL_TECHNIQUES} global techniques — withheld, techniques past the cap not inspected`);

  let techniqueNodes = 0;
  let techniqueNodesExceeded = false;
  const checkNode = (node: unknown, sceneId?: string) => {
    techniqueNodes += 1;
    if (techniqueNodes > EDIT_PLAN_MAX_TECHNIQUE_NODES) {
      if (!techniqueNodesExceeded) {
        techniqueNodesExceeded = true;
        err('too-many-techniques', `Edit plan has more than ${EDIT_PLAN_MAX_TECHNIQUE_NODES} technique nodes in total — withheld, nodes past the cap not inspected`, sceneId);
      }
      return;
    }
    if (!isRec(node)) {
      err('node-corrupt', 'Technique node is not an object', sceneId);
      return;
    }
    const nodeKeys = Object.keys(node);
    if (nodeKeys.length > EDIT_PLAN_MAX_FIELDS) {
      err('too-many-fields', 'Technique node carries too many fields — withheld', sceneId, safeLabel(node.techniqueId));
    }
    for (const key of nodeKeys.slice(0, EDIT_PLAN_MAX_FIELDS)) {
      if (APPROVAL_KEY.test(key) || DANGEROUS_KEY.test(key)) {
        err('approval-param', 'Technique node carries an approval/publish field — never a plan field', sceneId, safeLabel(node.techniqueId));
      }
    }
    const techniqueId = typeof node.techniqueId === 'string' ? node.techniqueId : '';
    const tech = TECHNIQUE_BY_ID.get(techniqueId);
    if (!techniqueId || editPlanTextUnsafe(techniqueId, 80) || !tech) {
      err('unknown-technique', `Unknown technique "${safeLabel(node.techniqueId)}"`, sceneId,
        techniqueId && !editPlanTextUnsafe(techniqueId, 80) ? techniqueId : undefined);
      return;
    }
    if (sceneId && !tech.formatIds.includes(formatId)) {
      warn('format-mismatch', `${tech.id} is not catalogued for format ${safeLabel(formatId)}`, sceneId, tech.id);
    }
    if (tech.execution.status === 'missing') {
      warn('not-executable', `${tech.id} has no execution path yet (${tech.execution.via}); compiler will emit a manual-review step`, sceneId, tech.id);
    }
    if (!isRec(node.params)) {
      err('params-corrupt', `${tech.id} params is not an object`, sceneId, tech.id);
      return;
    }
    const paramEntries = Object.entries(node.params);
    if (paramEntries.length > EDIT_PLAN_MAX_PARAMS_PER_NODE) {
      err('too-many-params', `${tech.id} carries more than ${EDIT_PLAN_MAX_PARAMS_PER_NODE} params — withheld, params past the cap not inspected`, sceneId, tech.id);
    }
    for (const [name, value] of paramEntries.slice(0, EDIT_PLAN_MAX_PARAMS_PER_NODE)) {
      if (APPROVAL_KEY.test(name) || DANGEROUS_KEY.test(name)) {
        err('approval-param', `${tech.id} carries an approval/publish param — approval is a human gate outside the plan`, sceneId, tech.id);
        continue;
      }
      if (editPlanTextUnsafe(name, 80)) {
        err('sensitive-text', `${tech.id} carries an unsafe param name — withheld, not echoed`, sceneId, tech.id);
        continue;
      }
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
        if (typeof value !== 'string' || editPlanTextUnsafe(value, 200) || !(spec.options ?? []).includes(value)) {
          err('param-enum', `${tech.id}.${name} must be one of ${(spec.options ?? []).join('|')}`, sceneId, tech.id);
        }
      } else if (typeof value !== 'boolean') {
        err('param-type', `${tech.id}.${name} must be boolean`, sceneId, tech.id);
      }
    }
  };

  interface SceneShape { id: string; startSec: number; durationSec: number; techniques: unknown[] }
  const scenes: SceneShape[] = [];
  const seenIds = new Set<string>();
  for (const raw of scenesRaw) {
    if (!isRec(raw)) { err('scene-corrupt', 'Scene is not an object'); continue; }
    const sceneKeys = Object.keys(raw);
    if (sceneKeys.length > EDIT_PLAN_MAX_FIELDS) {
      err('too-many-fields', 'Scene carries too many fields — withheld', safeLabel(raw.id));
    }
    for (const key of sceneKeys.slice(0, EDIT_PLAN_MAX_FIELDS)) {
      if (APPROVAL_KEY.test(key) || DANGEROUS_KEY.test(key)) {
        err('approval-param', 'Scene carries an approval/publish field — never a plan field', safeLabel(raw.id));
      }
    }
    const idOk = typeof raw.id === 'string' && raw.id.trim().length > 0 && !editPlanTextUnsafe(raw.id, 80);
    const id = idOk ? (raw.id as string) : '(withheld)';
    if (!idOk) err('sensitive-text', 'Scene id is blank, oversized, or sensitive — withheld, not echoed');
    else if (seenIds.has(id)) err('duplicate-scene', `Duplicate scene id "${id}"`, id);
    else seenIds.add(id);
    if (raw.role !== undefined
      && (typeof raw.role !== 'string' || editPlanTextUnsafe(raw.role, 40))) {
      err('sensitive-text', 'Scene role carries sensitive/guarantee text — withheld, not echoed', idOk ? id : undefined);
    }
    const startOk = typeof raw.startSec === 'number' && Number.isFinite(raw.startSec)
      && raw.startSec >= 0 && raw.startSec <= 86400;
    const durOk = typeof raw.durationSec === 'number' && Number.isFinite(raw.durationSec)
      && raw.durationSec > 0 && raw.durationSec <= 3600;
    if (!startOk) err('scene-timing', `Scene ${id} startSec must be finite, 0..86400`, idOk ? id : undefined);
    if (!durOk) err('scene-duration', `Scene ${id} durationSec must be finite and > 0`, idOk ? id : undefined);
    const techniquesAll: unknown[] = Array.isArray(raw.techniques) ? raw.techniques : [];
    const techniques = techniquesAll.slice(0, EDIT_PLAN_MAX_TECHNIQUES_PER_SCENE);
    if (!Array.isArray(raw.techniques)) err('scene-corrupt', `Scene ${id} techniques is not a list`, idOk ? id : undefined);
    if (techniquesAll.length > EDIT_PLAN_MAX_TECHNIQUES_PER_SCENE) err('too-many-techniques', `Scene ${id} has more than ${EDIT_PLAN_MAX_TECHNIQUES_PER_SCENE} techniques — withheld, techniques past the cap not inspected`, idOk ? id : undefined);
    scenes.push({
      id,
      startSec: startOk ? (raw.startSec as number) : Number.NaN,
      durationSec: durOk ? (raw.durationSec as number) : Number.NaN,
      techniques,
    });
    for (const node of techniques) {
      checkNode(node, idOk ? id : undefined);
      if (techniqueNodesExceeded) break;
    }
  }
  const timed = scenes.filter((sc) => Number.isFinite(sc.startSec) && Number.isFinite(sc.durationSec));
  const sorted = [...timed].sort((a, b) => a.startSec - b.startSec);
  let cursor = 0;
  for (const scene of sorted) {
    if (scene.startSec > cursor + 0.001) {
      warn('timing-gap', `Gap of ${(scene.startSec - cursor).toFixed(2)}s before scene ${scene.id}`, scene.id);
    }
    if (scene.startSec < cursor - 0.001) {
      err('timing-overlap', `Scene ${scene.id} overlaps previous scene`, scene.id);
    }
    cursor = Math.max(cursor, scene.startSec + scene.durationSec);
  }
  const hook = sorted[0];
  if (hook && FORMAT_BY_ID.get(formatId)?.family === 'short-form' && hook.durationSec > 3) {
    warn('hook-long', `First scene is ${hook.durationSec}s; short-form hook should land within ~2-3s`, hook.id);
  }
  for (const node of globalsRaw) {
    checkNode(node);
    if (techniqueNodesExceeded) break;
  }
  if (!globalsRaw.some((n) => isRec(n) && n.techniqueId === 'export-approval-gate')) {
    warn('no-approval-gate', 'Plan has no export-approval-gate node; human approval is still required before publish');
  }
  return finish();
}

/**
 * Canonical form for approval hash-binding: sorted scenes/nodes/keys.
 * Batch 71: an error/corrupt plan reads withheld (null), never a
 * throw and never a canonical string — callers must treat null as
 * "not bindable", and a fingerprint is still not approval.
 */
export function canonicalEditPlan(plan: EditPlan): string | null {
  try {
    // Batch 112: canonicalise the same snapshot that validated,
    // so screened/flip-getter text is never quoted or bound.
    const snapshot = snapshotEditPlan(plan);
    if (!snapshot) return null;
    const snap = snapshot as unknown as EditPlan;
    const errors = validateEditPlanSnapshot(snap)
      .filter((i) => i.severity === 'error');
    if (errors.length) return null;
    const normNode = (n: TechniqueNode) => ({ techniqueId: n.techniqueId, params: { ...n.params } });
    return stableStringify({
      version: snap.version,
      formatId: snap.formatId,
      title: snap.title,
      scenes: [...snap.scenes]
        .sort((a, b) => a.startSec - b.startSec || a.id.localeCompare(b.id))
        .map((s) => ({
          id: s.id, startSec: s.startSec, durationSec: s.durationSec, role: s.role ?? null,
          techniques: [...s.techniques].sort((a, b) => a.techniqueId.localeCompare(b.techniqueId)).map(normNode),
        })),
      globalTechniques: [...snap.globalTechniques]
        .sort((a, b) => a.techniqueId.localeCompare(b.techniqueId)).map(normNode),
    });
  } catch {
    return null;
  }
}

/** Withheld (null) on error/corrupt plans; never throws, never approval. */
export function editPlanFingerprint(plan: EditPlan): string | null {
  try {
    const canonical = canonicalEditPlan(plan);
    if (canonical === null) return null;
    return contentFingerprint(JSON.parse(canonical) as unknown);
  } catch {
    return null;
  }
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
  typeof p[name] === 'number' && Number.isFinite(p[name]) ? (p[name] as number) : fallback;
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
  'blur-fill-reframe': (p) => buildBlurFillReframe({ outWidth: 1080, outHeight: 1920, blurSigma: num(p, 'blurSigma', 40) }),
  'platform-safe-zones': () => buildSafeZoneGuides({ outWidth: 1080, outHeight: 1920 }) + ' (preview/QA guides only, never final export)',
  'audio-crossfade': (p) => `acrossfade=d=${num(p, 'durationSec', 0.5)}:c1=tri:c2=tri`,
  // Render lane blends final frames back to the opening frame (serverRender).
  'seamless-loop': (p) => `xfade=transition=fade:duration=${Math.min(0.6, Math.max(0.2, num(p, 'blendSec', 0.4)))} (to opening frame, same total duration)`, 
  'loudness-normalise': (p) => `loudnorm=I=${num(p, 'targetLufs', -14)}:TP=-1:LRA=11 (two-pass)`,
  'export-vertical-master': (p) => `scale=${num(p, 'width', 1080)}:${num(p, 'height', 1920)},format=yuv420p`,
};
const GRAPHICS_OPS = new Set(['kinetic-captions', 'static-banner-text', 'credit-line', 'lower-third', 'animated-chart', 'overlay-graphic-card', 'caption-safe-placement']);
const AUDIO_OPS = new Set(['music-ducking', 'silence-trim', 'beat-snapped-cuts']);

export function compileEditPlan(plan: EditPlan): { steps: ExecutionStep[]; issues: EditPlanIssue[] } {
  // Batch 112: compile the validated snapshot only — screened
  // or flip-getter text never reaches a step.
  const snapshot = snapshotEditPlan(plan);
  if (!snapshot) return { steps: [], issues: [{ ...EDIT_PLAN_CORRUPT_ISSUE }] };
  const snap = snapshot as unknown as EditPlan;
  const issues = validateEditPlanSnapshot(snap);
  // Batch 55: compile refuses plans with validation errors — no
  // steps carrying sensitive text, non-finite timings or approval
  // params are ever emitted. Warnings (incl. missing-technique
  // manual-review) still compile, disclosed in issues.
  if (issues.some((i) => i.severity === 'error')) return { steps: [], issues };
  // Batch 30: overlay/zoom/speed nodes validated as a render plan
  // (safe zones, caption band, licence-unrecorded, zoom bounds,
  // atempo honesty) — corrupt placement/timing errors here instead
  // of rendering silently clamped; warnings disclosed.
  try {
    issues.push(...auditEditPlanRender(snap));
  } catch {
    issues.push({ severity: 'error', code: 'render-audit-failed', message: 'Render-plan audit failed on this plan — compile withheld, approval gate on' });
  }
  // Batch 71: audit/fragment issues are capped like validation's.
  if (issues.some((i) => i.severity === 'error')) return { steps: [], issues: capEditPlanIssues(issues) };
  const steps: ExecutionStep[] = [];
  let order = 0;
  const emit = (node: TechniqueNode, scene?: EditScene) => {
    const sceneId = scene?.id;
    const tech = TECHNIQUE_BY_ID.get(node.techniqueId);
    order += 1;
    if (!tech || tech.execution.status === 'missing') {
      steps.push({ order, kind: 'manual-review', techniqueId: node.techniqueId, sceneId, instruction: `Manual review: ${tech ? tech.execution.via : 'unknown technique'}`, params: { ...node.params } });
      return;
    }
    const fragment = FFMPEG_FRAGMENTS[node.techniqueId];
    if (fragment) {
      try {
        steps.push({ order, kind: ['loudness-normalise', 'audio-crossfade'].includes(node.techniqueId) ? 'audio-op' : 'ffmpeg-filter', techniqueId: node.techniqueId, sceneId, instruction: fragment(node.params, scene), params: { ...node.params } });
      } catch (err) {
        // Batch29: ffmpeg builders throw on corrupt/out-of-range params
        // instead of emitting clamped filters; surface as issue +
        // manual-review, never crash compile or invent a filter.
        issues.push({ code: 'fragment_params_invalid', severity: 'error', sceneId, techniqueId: node.techniqueId, message: err instanceof Error ? err.message : String(err) } as EditPlanIssue);
        steps.push({ order, kind: 'manual-review', techniqueId: node.techniqueId, sceneId, instruction: `Manual review: invalid params for ${node.techniqueId} (${err instanceof Error ? err.message : String(err)})`, params: { ...node.params } });
      }
    } else if (GRAPHICS_OPS.has(node.techniqueId)) {
      steps.push({ order, kind: 'graphics-op', techniqueId: node.techniqueId, sceneId, instruction: `${node.techniqueId} via ASS/canvas (${tech.execution.via})`, params: { ...node.params } });
    } else if (AUDIO_OPS.has(node.techniqueId)) {
      steps.push({ order, kind: 'audio-op', techniqueId: node.techniqueId, sceneId, instruction: `${node.techniqueId} (${tech.execution.via})`, params: { ...node.params } });
    } else if (tech.domain === 'export') {
      steps.push({ order, kind: 'export-op', techniqueId: node.techniqueId, sceneId, instruction: tech.execution.via, params: { ...node.params } });
    } else {
      steps.push({ order, kind: 'manual-review', techniqueId: node.techniqueId, sceneId, instruction: `Partial execution — verify manually: ${tech.execution.via}`, params: { ...node.params } });
    }
  };
  for (const scene of [...snap.scenes].sort((a, b) => a.startSec - b.startSec)) {
    for (const node of scene.techniques) emit(node, scene);
  }
  for (const node of snap.globalTechniques) emit(node);
  // A fragment builder rejecting its params is a validation error:
  // refuse the whole compile rather than emitting partial steps.
  if (issues.some((i) => i.severity === 'error')) return { steps: [], issues: capEditPlanIssues(issues) };
  return { steps, issues: capEditPlanIssues(issues) };
}
