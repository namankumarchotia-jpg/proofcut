/**
 * Batch 31 lane C — serverRender consumes the batch-30 overlay/zoom/
 * speed render plan, dry.
 *
 * Batch 30 validated the plan and built fragments
 * (src/lib/batch30RenderPlan.ts) but serverRender never consumed it:
 * "persist the validated plan, recompute buildRenderPlan in the
 * pre-render gate, seal the verdict into the export manifest, and
 * only then let the encoder consume its fragments"
 * (docs/batch30-render-plan.md). This module is that consumption
 * surface, dry: fragments are validated, gated and sealed — the
 * encoder does NOT splice them into the filtergraph yet, and the
 * seal says so (`encoderConsumed: false`). Splicing untested
 * overlay/zoom/speed fragments into a live encode is a separate,
 * render-verified step; claiming it here would be a false receipt.
 *
 * Trust rules (fail-closed):
 * - Plan INPUT supplied -> buildRenderPlan recomputes from scratch;
 *   a passed-in plan is cross-checked fragment-by-fragment against
 *   the recompute and any mismatch blocks (tampered/stale plan).
 * - Plan passed WITHOUT input -> structural validation only
 *   (version, verdict consistency, fragment presence + syntax
 *   sanity); the seal records `source: 'passed-plan-unrecomputed'`
 *   with a warning, and agency mode blocks it — agency renders only
 *   consume recomputed plans.
 * - No plan at all -> unmeasured (agency blocks, personal warns):
 *   the pre-render gate surface callers use when a run claims
 *   overlay/zoom/speed work. serverRender only invokes the gate
 *   when a plan/input is supplied, so legacy renders without plan
 *   data keep their existing edit-plan audit disclosure instead of
 *   silently gaining a plan verdict.
 *
 * Licence honesty: overlay licence disclosures ride into the seal
 * verbatim, surfaced never cleared. Approval gate on, auto-publish
 * OFF. Pure local validation — zero quota.
 *
 * Batch 93 owner fixes (batch92 hunt item 1): mode is exact-match
 * agency|personal — any other spelling fails closed 409 instead
 * of bypassing the agency gate; sealedAt must be a sane clock
 * (2999/not-a-date never seal); empty-steps and over-bound plans
 * fail; kind/index sequence validated; fragments screened beyond
 * shell metachars (movie=/sendcmd/drawtext/file-source/path and
 * guarantee/phone text refused in every mode); licence
 * disclosures and plan issues screened before sealing so a
 * guarantee/clearance/phone claim never seals verbatim; version/
 * verdict/getter errors never echo the offending value.
 */
import { createHash } from 'crypto';
import {
  buildRenderPlan,
  BATCH30_RENDER_PLAN_VERSION,
  type RenderPlan,
  type RenderPlanInput,
  type RenderPlanMode,
  type RenderPlanVerdict,
} from '../src/lib/batch30RenderPlan';
import { ownerTextUnsafe } from './ownerTextScreen';

export const BATCH31_RENDER_CONSUME_VERSION = 'batch31-render-consume-2026-12-14';

export interface RenderPlanManifestSeal {
  version: typeof BATCH31_RENDER_CONSUME_VERSION;
  planVersion: string;
  verdict: RenderPlanVerdict | 'unmeasured';
  source: 'recomputed' | 'passed-plan-unrecomputed' | 'absent';
  mode: RenderPlanMode;
  stepCount: number;
  /** SHA-256 of each step fragment (null for blocked/no fragment). */
  fragmentSha256: Array<string | null>;
  /** SHA-256 over the canonical seal payload — the manifest seal shape. */
  planFingerprint: string;
  licenceDisclosures: string[];
  issues: string[];
  /** Dry consumption: fragments gated + sealed, NOT spliced into the encode. */
  encoderConsumed: false;
  sealedAt: string;
  disclosure: string;
  approvalRequired: true;
  autoPublish: false;
}

export interface RenderPlanConsumption {
  /** Pre-render gate: false = refuse the render (409 shape). */
  allowed: boolean;
  status: 200 | 409;
  verdict: RenderPlanVerdict | 'unmeasured';
  /** Validated fragments, dry — for the future encoder splice + audit. */
  dryFragments: Array<{ index: number; kind: string; fragment: string | null }>;
  seal: RenderPlanManifestSeal;
  blocks: string[];
  warnings: string[];
  approvalRequired: true;
  autoPublish: false;
}

const sha256 = (text: string): string => createHash('sha256').update(text).digest('hex');

/** Stable canonical JSON (sorted keys) for the seal fingerprint. */
function canonical(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`);
  return `{${entries.join(',')}}`;
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Disclosed consumption bounds (batch93): plans are small. */
export const MAX_RENDER_PLAN_STEPS = 24;
export const MAX_RENDER_FRAGMENT_CHARS = 8192;
const MAX_PLAN_ISSUES = 48;
const MAX_PLAN_TEXT_CHARS = 2000;
const STEP_KINDS = ['overlay', 'zoom', 'speed'];
const CLOCK_MIN_MS = Date.UTC(2020, 0, 1);

/** Screened plan text: unsafe claims withheld, never sealed. */
const screenedPlanText = (v: unknown): string =>
  typeof v === 'string' && v.length <= MAX_PLAN_TEXT_CHARS
    && !ownerTextUnsafe(v)
    ? v
    : 'withheld (unsafe or over-bound plan text screened) — licence unknown, never cleared';
const planTextUnsafe = (v: unknown): boolean =>
  typeof v !== 'string' || v.length > MAX_PLAN_TEXT_CHARS
  || ownerTextUnsafe(v);

/**
 * File-source / text-bearing ffmpeg filters and path options a
 * dry overlay/zoom/speed fragment must never carry: they read
 * arbitrary files or burn unscreened text into frames, which is
 * outside this plan's validated fragment vocabulary.
 */
const FILE_SOURCE_FRAGMENT =
  /\b(movie|amovie|sendcmd|drawtext|subtitles|lut3d|haldclut)\s*=|\b(file|filename|textfile|fontfile)\s*=|(^|[\s:,'"=\[;])(\/|\.\.\/|[A-Za-z]:[\\/])/i;

/** Dangerous-fragment screen shared by passed + recomputed. */
function fragmentDangerBlock(fragment: string): string | null {
  if (fragment.length > MAX_RENDER_FRAGMENT_CHARS) {
    return 'fragment exceeds the disclosed length bound — refused';
  }
  if (FILE_SOURCE_FRAGMENT.test(fragment)) {
    return 'fragment carries a file-source/text filter or path — refused (fragments are validated filtergraph text, never file reads)';
  }
  if (ownerTextUnsafe(fragment)) {
    return 'fragment carries unsafe text (claim/credential screened) — refused, never echoed';
  }
  return null;
}

/**
 * Fragment syntax sanity for a passed-in (unrecomputed) plan: an
 * ffmpeg filter fragment must never carry shell metacharacters or
 * newlines — fragments are argv/filtergraph text, and anything that
 * looks like shell is refused rather than sanitised into a guess.
 * Batch 93: also bounded, and file-source/path/claim fragments
 * (movie=/etc/passwd, sendcmd=f=..., drawtext guarantee/phone)
 * are refused in every mode, personal included.
 */
export function fragmentSyntaxBlock(fragment: string): string | null {
  if (typeof fragment !== 'string' || !fragment.trim()) return 'fragment is empty';
  const danger = fragmentDangerBlock(fragment);
  if (danger) return danger;
  if (/[\n\r\0;`$\\]/.test(fragment) || fragment.includes('$(') || fragment.includes('&&') || fragment.includes('||')) {
    return 'fragment carries shell metacharacters — refused (fragments are filtergraph text, never shell)';
  }
  let depth = 0;
  for (const ch of fragment) {
    if (ch === '[') depth++;
    if (ch === ']') depth--;
    if (depth < 0) return 'fragment has unbalanced [ ] stream labels';
  }
  if (depth !== 0) return 'fragment has unbalanced [ ] stream labels';
  return null;
}

/** Structural validation of a passed-in plan; returns blocks (empty = sound shape). */
export function validatePassedRenderPlan(raw: unknown): { plan: RenderPlan | null; blocks: string[] } {
  try {
    return validatePassedRenderPlanInner(raw);
  } catch {
    // Throwing getters etc. fail closed, never echo (batch93).
    return { plan: null, blocks: ['passed render plan could not be read (corrupt input withheld) — refused'] };
  }
}

function validatePassedRenderPlanInner(raw: unknown): { plan: RenderPlan | null; blocks: string[] } {
  const blocks: string[] = [];
  if (!isObj(raw)) return { plan: null, blocks: ['passed render plan is not an object'] };
  if (raw.version !== BATCH30_RENDER_PLAN_VERSION) {
    blocks.push(`passed render plan version is not ${BATCH30_RENDER_PLAN_VERSION} — stale/foreign plan refused (version withheld)`);
  }
  if (raw.verdict !== 'pass' && raw.verdict !== 'warn' && raw.verdict !== 'block') {
    blocks.push('passed render plan verdict is not pass/warn/block (verdict withheld)');
  }
  if (raw.autoPublish !== undefined && raw.autoPublish !== false) {
    blocks.push('passed render plan does not keep auto-publish OFF — refused');
  }
  if (raw.issues !== undefined) {
    if (!Array.isArray(raw.issues) || raw.issues.length > MAX_PLAN_ISSUES
      || raw.issues.some((i) => planTextUnsafe(i))) {
      blocks.push('passed render plan issues are corrupt, over-bound or carry unsafe text (screened, never echoed) — refused');
    }
  }
  if (!Array.isArray(raw.steps)) {
    blocks.push('passed render plan steps is not an array');
    return { plan: null, blocks };
  }
  if (raw.steps.length === 0) {
    blocks.push('passed render plan has no steps — an empty plan is unmeasured, never a pass');
    return { plan: null, blocks };
  }
  if (raw.steps.length > MAX_RENDER_PLAN_STEPS) {
    blocks.push(`passed render plan has more than ${MAX_RENDER_PLAN_STEPS} steps (disclosed bound) — refused`);
    return { plan: null, blocks };
  }
  let anyBlock = false; let anyWarn = false;
  raw.steps.forEach((step, i) => {
    if (!isObj(step) || typeof step.kind !== 'string'
      || !STEP_KINDS.includes(step.kind)
      || step.index !== i
      || (step.verdict !== 'pass' && step.verdict !== 'warn' && step.verdict !== 'block')) {
      blocks.push(`passed render plan step ${i + 1} is malformed (kind/index sequence or verdict invalid)`);
      return;
    }
    if (step.issues !== undefined
      && (!Array.isArray(step.issues) || step.issues.length > MAX_PLAN_ISSUES
        || step.issues.some((x) => planTextUnsafe(x)))) {
      blocks.push(`passed render plan step ${i + 1} issues are corrupt, over-bound or carry unsafe text (screened) — refused`);
    }
    if (step.licenceDisclosure !== undefined
      && planTextUnsafe(step.licenceDisclosure)) {
      blocks.push(`passed render plan step ${i + 1} licence disclosure carries unsafe text (screened, never sealed verbatim) — refused`);
    }
    if (step.verdict === 'block') {
      anyBlock = true;
      if (step.fragment != null) blocks.push(`passed render plan step ${i + 1} is blocked but carries a fragment — inconsistent plan refused`);
    } else {
      if (step.verdict === 'warn') anyWarn = true;
      if (typeof step.fragment !== 'string' || !step.fragment) {
        blocks.push(`passed render plan step ${i + 1} (${step.kind}) has no fragment but verdict "${step.verdict}"`);
      } else {
        const syntax = fragmentSyntaxBlock(step.fragment);
        if (syntax) blocks.push(`passed render plan step ${i + 1} (${step.kind}): ${syntax}`);
      }
    }
  });
  const derived: RenderPlanVerdict = anyBlock ? 'block' : anyWarn ? 'warn' : 'pass';
  if ((raw.verdict === 'pass' || raw.verdict === 'warn' || raw.verdict === 'block')
    && derived !== raw.verdict) {
    blocks.push(`passed render plan verdict contradicts its steps (derived "${derived}") — tampered/stale plan refused`);
  }
  return { plan: blocks.length ? null : (raw as unknown as RenderPlan), blocks };
}

function sealFor(input: {
  plan: RenderPlan | null;
  verdict: RenderPlanVerdict | 'unmeasured';
  source: RenderPlanManifestSeal['source'];
  mode: RenderPlanMode;
  issues: string[];
  sealedAt: string;
}): RenderPlanManifestSeal {
  const steps = input.plan?.steps ?? [];
  const fragmentSha256 = steps.map((s) => (s.fragment ? sha256(s.fragment) : null));
  // Defence in depth (batch93): a disclosure/issue that somehow
  // reaches the seal unscreened is withheld generic, so a
  // guarantee/clearance/phone claim never seals verbatim.
  const licenceDisclosures = steps
    .map((s) => s.licenceDisclosure)
    .filter((d): d is string => typeof d === 'string' && d.length > 0)
    .map((d) => screenedPlanText(d));
  const payload = {
    version: BATCH31_RENDER_CONSUME_VERSION as typeof BATCH31_RENDER_CONSUME_VERSION,
    planVersion: input.plan?.version ?? BATCH30_RENDER_PLAN_VERSION,
    verdict: input.verdict, source: input.source, mode: input.mode,
    stepCount: steps.length, fragmentSha256, licenceDisclosures,
    issues: input.issues.slice(0, MAX_PLAN_ISSUES)
      .map((i) => screenedPlanText(i)),
    encoderConsumed: false as const,
  };
  return {
    ...payload,
    planFingerprint: sha256(canonical(payload)),
    sealedAt: input.sealedAt,
    disclosure:
      `Render-plan seal (${input.source}, ${input.mode}): verdict ${input.verdict}, ${steps.length} step(s), ` +
      'fragments validated + fingerprinted, NOT spliced into the encode (dry consumption — ' +
      'encoderConsumed:false). Overlay licences surfaced verbatim, never cleared. ' +
      'Human approval required; auto-publish OFF.',
    approvalRequired: true, autoPublish: false,
  };
}

/**
 * Pre-render gate + dry consumption. Supply `input` to recompute
 * (preferred; required in agency), `plan` to cross-check or — in
 * personal mode only — consume structurally. Neither = unmeasured.
 * Batch 93: mode spelling, seal clock, empty/over-bound plans,
 * dangerous fragments and unsafe licence/issue text all fail
 * closed in every mode; corrupt/getter input never echoes.
 */
export function consumeRenderPlanDry(input: {
  plan?: unknown;
  input?: RenderPlanInput;
  mode?: RenderPlanMode;
  nowISO?: string;
}): RenderPlanConsumption {
  try {
    return consumeRenderPlanDryInner(input);
  } catch {
    const sealedAt = new Date().toISOString();
    const blocks = ['render plan consumption input could not be read (corrupt input withheld) — fail-closed, render refused'];
    return {
      allowed: false, status: 409, verdict: 'block', dryFragments: [],
      seal: sealFor({
        plan: null, verdict: 'block', source: 'absent',
        mode: 'agency', issues: blocks, sealedAt,
      }),
      blocks, warnings: [], approvalRequired: true, autoPublish: false,
    };
  }
}

function consumeRenderPlanDryInner(input: {
  plan?: unknown;
  input?: RenderPlanInput;
  mode?: RenderPlanMode;
  nowISO?: string;
}): RenderPlanConsumption {
  if (!isObj(input)) throw new Error('corrupt');
  const rawMode: unknown = input.mode ?? input.input?.mode ?? 'agency';
  const modeValid = rawMode === 'agency' || rawMode === 'personal';
  // Invalid spelling reads as the strictest mode for the seal
  // and blocks below — never as a third, ungated mode.
  const mode: RenderPlanMode = rawMode === 'personal' ? 'personal' : 'agency';
  const gateBlocks: string[] = [];
  if (!modeValid) {
    gateBlocks.push('render plan mode is not exactly agency/personal (spelling withheld) — fail-closed, render refused');
  }
  let sealedAt = new Date().toISOString();
  if (input.nowISO !== undefined) {
    const parsed = typeof input.nowISO === 'string'
      ? Date.parse(input.nowISO) : NaN;
    if (!Number.isFinite(parsed) || parsed < CLOCK_MIN_MS
      || parsed > Date.now() + 5 * 60_000) {
      gateBlocks.push('render plan seal clock is not a sane timestamp (withheld) — fail-closed, render refused');
    } else {
      sealedAt = new Date(parsed).toISOString();
    }
  }
  const finish = (
    plan: RenderPlan | null,
    verdict: RenderPlanVerdict | 'unmeasured',
    source: RenderPlanManifestSeal['source'],
    blocksIn: string[], warningsIn: string[],
  ): RenderPlanConsumption => {
    const blocks = [...gateBlocks, ...blocksIn]
      .slice(0, MAX_PLAN_ISSUES).map((b) => screenedPlanText(b));
    const warnings = warningsIn
      .slice(0, MAX_PLAN_ISSUES).map((w) => screenedPlanText(w));
    const allowed = blocks.length === 0 && verdict !== 'block'
      && !(verdict === 'unmeasured' && mode === 'agency');
    return {
      allowed, status: allowed ? 200 : 409, verdict,
      dryFragments: (plan?.steps ?? []).map((st) => ({
        index: st.index, kind: st.kind,
        fragment: typeof st.fragment === 'string'
          && !fragmentDangerBlock(st.fragment) ? st.fragment : null,
      })),
      seal: sealFor({ plan, verdict, source, mode, issues: [...blocks, ...warnings], sealedAt }),
      blocks, warnings, approvalRequired: true, autoPublish: false,
    };
  };

  if (!input.input && input.plan === undefined) {
    const reason = 'no overlay/zoom/speed render plan supplied or persisted for this run — plan unmeasured, not a pass';
    return finish(null, 'unmeasured', 'absent',
      mode === 'agency' ? [`render plan unmeasured: ${reason}; agency pre-render gate blocks`] : [],
      mode === 'personal' && modeValid ? [`Personal mode warning (agency would block): render plan unmeasured: ${reason}.`] : []);
  }

  if (input.input) {
    // Recompute from scratch — a passed plan never overrides this.
    let recomputed: RenderPlan;
    try {
      recomputed = buildRenderPlan({ ...input.input, mode });
    } catch {
      return finish(null, 'block', 'recomputed',
        ['render plan recompute threw (error withheld) — fail-closed, render refused'], []);
    }
    const blocks: string[] = [];
    const warnings: string[] = [];
    if (recomputed.steps.length === 0 && recomputed.verdict !== 'block') {
      blocks.push('recomputed render plan has no steps — an empty plan is unmeasured, never a pass');
    }
    if (recomputed.steps.length > MAX_RENDER_PLAN_STEPS) {
      blocks.push(`recomputed render plan has more than ${MAX_RENDER_PLAN_STEPS} steps (disclosed bound) — refused`);
    }
    recomputed.steps.forEach((step, i) => {
      if (step.index !== i || !STEP_KINDS.includes(step.kind)) {
        blocks.push(`recomputed render plan step ${i + 1} kind/index sequence is invalid — refused`);
      }
      if (typeof step.fragment === 'string') {
        const danger = fragmentDangerBlock(step.fragment);
        if (danger) blocks.push(`recomputed render plan step ${i + 1}: ${danger}`);
      }
      if (step.licenceDisclosure !== undefined
        && planTextUnsafe(step.licenceDisclosure)) {
        blocks.push(`recomputed render plan step ${i + 1} licence disclosure carries unsafe text (screened, never sealed verbatim) — refused`);
      }
    });
    if (input.plan !== undefined) {
      const { plan: passed, blocks: shapeBlocks } = validatePassedRenderPlan(input.plan);
      blocks.push(...shapeBlocks);
      if (passed) {
        if (passed.steps.length !== recomputed.steps.length) {
          blocks.push(`passed render plan has ${passed.steps.length} step(s), recompute has ${recomputed.steps.length} — stale plan refused`);
        } else {
          passed.steps.forEach((step, i) => {
            if (step.kind !== recomputed.steps[i].kind
              || step.fragment !== recomputed.steps[i].fragment
              || step.verdict !== recomputed.steps[i].verdict) {
              blocks.push(`passed render plan step ${i + 1} (${step.kind}) differs from recompute — tampered/stale fragment refused; recompute governs`);
            }
          });
        }
      }
    }
    if (recomputed.verdict === 'block') {
      blocks.push(...recomputed.issues.map((i) => `render plan blocked: ${i}`));
    } else if (recomputed.verdict === 'warn') {
      warnings.push(...recomputed.issues.map((i) => `render plan warning: ${i}`));
    }
    return finish(recomputed, recomputed.verdict, 'recomputed', blocks, warnings);
  }

  // Passed plan only: structural validation, agency refuses.
  const { plan, blocks } = validatePassedRenderPlan(input.plan);
  if (!plan) return finish(null, 'block', 'passed-plan-unrecomputed', blocks, []);
  if (mode === 'agency') {
    return finish(plan, plan.verdict, 'passed-plan-unrecomputed',
      ['agency renders consume only recomputed render plans — supply the plan input so buildRenderPlan re-derives every fragment; a passed-in plan alone is not encoder evidence'],
      []);
  }
  const warnings = ['render plan consumed from a passed-in plan without recompute (personal mode): fragments were shape/syntax-checked only, not re-derived from plan inputs'];
  if (plan.verdict === 'warn') warnings.push(...plan.issues.map((i) => `render plan warning: ${i}`));
  const blocks2 = plan.verdict === 'block'
    ? plan.issues.map((i) => `render plan blocked: ${i}`) : [];
  return finish(plan, plan.verdict, 'passed-plan-unrecomputed', blocks2, warnings);
}
