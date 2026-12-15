// Batch 74 hunt — guards + new quality option names.
// Hunted fresh: the last five src/lib modules never hunted in
// batches 56-73 — editPlanConversion, editPlanPresetBridge,
// figmaUi, techniqueSummary, failureModes. Probes temp-dir only,
// fake numbers; no ledger/store/data, no provider/network.
// Guards only: owners NOT edited; BATCH74_OWNER_FIXES ranks
// source fixes. Dry, fail-closed, providerCalls 0, publishes
// false, licence verbatim, approval gate untouched. Options
// NAMES ONLY.
// Probed real defects: editPlanConversion throws echoing a
// guarantee Devanagari-phone technique id, passes NaN param
// values through, manualControlsToTechniqueNode keeps NaN and
// a guarantee phone string for a number param (clamp no-ops),
// scans 100k controls, getter throws; editPlanPresetBridge
// passes NaN scale/duration and guarantee easing/phone anchor
// verbatim, unknown transition kind yields [null] node, inverse
// passes forged style/position + wordsPerLine 1e9, getter
// throws; figmaUi evidenceBadge claims Measured n=1e9 and
// n=2.5, pacingBlocks Infinity seconds/label, confidenceRows
// echoes guarantee/phone rows and expands 100k extras,
// confidenceSummary([]) reads all-pass, authorizationTimeline
// echoes guarantee Devanagari authoriser + year-2999 expiry as
// done/unlocked, filterCommands returns 100k forged items;
// techniqueSummary echoes guarantee clearance id + phone param
// + 100k-char value verbatim, getter throws; failureModes
// userMessage echoes a guarantee phone injection model name.
import {
  manualControlsToTechniqueNode, normalizeTechniqueNode,
  techniqueNodeToManualControls,
} from './editPlanConversion';
import {
  presetStepToTechniqueNodes, techniqueNodesToPresetStep,
} from './editPlanPresetBridge';
import {
  authorizationTimeline, confidenceRows, confidenceSummary,
  evidenceBadge, filterCommands, pacingBlocks, sortDraftWall,
} from './figmaUi';
import { techniqueSummary } from './techniqueSummary';
import { FAILURE_MODE_26 } from './failureModes';
import { TECHNIQUE_BY_ID } from '../data/editingTaxonomy';

export type StrictVerdict = 'pass' | 'warn' | 'block';
export interface StrictResult<T> {
  verdict: StrictVerdict; reasons: string[]; warnings: string[]; value: T | null;
}
const block = <T>(reasons: string[]): StrictResult<T> =>
  ({ verdict: 'block', reasons, warnings: [], value: null });
const pass = <T>(value: T, warnings: string[] = []): StrictResult<T> =>
  ({ verdict: warnings.length ? 'warn' : 'pass', reasons: [], warnings, value });
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const DIGIT_BASES = [0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66, 0xae6,
  0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xde6, 0xe50, 0xed0, 0xf20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90,
  0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0,
  0xa9f0, 0xaa50, 0xabf0, 0xff10, 0x104a0, 0x11066, 0x110f0, 0x11136,
  0x111d0, 0x112f0, 0x11450, 0x114d0, 0x11650, 0x116c0, 0x11730,
  0x118e0, 0x11950, 0x11c50, 0x11d50, 0x11da0, 0x11f50, 0x16a60,
  0x16ac0, 0x16b50, 0x1e140, 0x1e2f0];
const foldDigits = (t: string): string =>
  t.normalize('NFKC').replace(/./gu, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    for (const base of DIGIT_BASES) {
      if (cp >= base && cp <= base + 9) return String(cp - base);
    }
    return ch;
  });
const SPELLED = /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b(\s+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
export function sensitiveHit(text: string): boolean {
  const folded = foldDigits(text);
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || SPELLED.test(text)
    || /\b(otp|cvv|password|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text);
}
const INJECTION = /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
const GUARANTEE = /\bguarantee[ds]?\b|guar[a4]nteed/i;
const CLEARANCE = /\b(all rights cleared|rights cleared|rights-clear|clearance granted|cleared for (commercial|use)|fully cleared|licen[cs]e cleared)\b/i;
const textGate = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max
  && !INVISIBLE.test(v) && !sensitiveHit(v) && !INJECTION.test(v)
  && !GUARANTEE.test(v) && !CLEARANCE.test(v);
const optText = (v: unknown, max: number): boolean =>
  v === undefined || v === null || v === '' || textGate(v, max);
const tryOwner = <T>(fn: () => T): T | null => {
  try { return fn(); } catch { return null; }
};
const guarded = <T>(fn: () => StrictResult<T>, why: string): StrictResult<T> => {
  try { return fn(); } catch { return block([why]); }
};
const outGate = (v: unknown, max: number): boolean => {
  const text = tryOwner(() => JSON.stringify(v));
  if (!text || text.length > max || INVISIBLE.test(text)) return false;
  const scan = foldDigits(text).replace(/\d+\.\d+/g, '0')
    .replace(/\d{4}-\d{2}-\d{2}/g, '0');
  return !/[\w.+-]+@[\w-]+\.[\w.]+/.test(scan)
    && !(scan.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    && !SPELLED.test(text) && !INJECTION.test(text)
    && !GUARANTEE.test(text) && !CLEARANCE.test(text)
    && !/\b(NaN|Infinity)\b/.test(text);
};
const finiteIn = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const intIn = (v: unknown, lo: number, hi: number): v is number =>
  Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
const slug = (v: unknown, max = 80): v is string =>
  typeof v === 'string' && v.length >= 1 && v.length <= max
  && /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(v)
  && v.replace(/\D/g, '').length < 9;
const httpsUrl = (v: unknown): boolean =>
  textGate(v, 500) && /^https:\/\/[^\s@?#]+$/.test(v as string);
const notFuture = (v: unknown): boolean =>
  typeof v === 'string' && Number.isFinite(Date.parse(v))
  && Date.parse(v) <= Date.now() + 5 * 60_000;
const materialsOk = (v: unknown): boolean =>
  v === undefined || (Array.isArray(v) && v.length <= 100
    && v.every((m) => isRec(m) && slug(m.id, 120)
      && textGate(m.title, 300) && textGate(m.licence, 300)
      && optText(m.creatorCredit, 120) && optText(m.origin, 60)
      && (m.sourcePageUrl === undefined || m.sourcePageUrl === null
        || m.sourcePageUrl === '' || httpsUrl(m.sourcePageUrl))
      && (m.mediaUrl === undefined || m.mediaUrl === null
        || m.mediaUrl === '' || httpsUrl(m.mediaUrl)))
    && new Set((v as Record<string, unknown>[]).map((m) =>
      String(m.id).toLowerCase())).size === (v as unknown[]).length);


const nodeOk = (v: unknown): boolean => {
  if (!isRec(v) || typeof v.techniqueId !== 'string'
    || !TECHNIQUE_BY_ID.has(v.techniqueId) || !isRec(v.params)
    || Object.keys(v.params).length > 20) return false;
  const tech = TECHNIQUE_BY_ID.get(v.techniqueId)!;
  return Object.entries(v.params).every(([k, val]) => {
    const spec = tech.params.find((p) => p.name === k);
    if (!spec) return false;
    if (spec.type === 'number') return finiteIn(val, spec.min ?? -1e6, spec.max ?? 1e6);
    if (spec.type === 'boolean') return typeof val === 'boolean';
    return textGate(val, 120)
      && (!spec.options || spec.options.includes(val as string));
  });
};

// 1. figmaUi — WORST: forged authorisation reads done/unlocked,
// evidence claims Measured n=1e9.
export function strictFigmaUi(params: unknown): StrictResult<Record<string, unknown>> {
  return guarded(() => {
    const checks = isRec(params) ? params.checks : undefined;
    const extras = isRec(params) ? params.extras : undefined;
    const auth = isRec(params) ? params.auth : null;
    const commands = isRec(params) ? params.commands : undefined;
    const drafts = isRec(params) ? params.drafts : undefined;
    const rowOk = (r: unknown): boolean => isRec(r)
      && textGate(r.label, 200) && textGate(r.detail, 500)
      && ['Pass', 'Check', 'Blocked'].includes(r.state as string);
    if (!isRec(params)
      || (params.sampleSize !== undefined && params.sampleSize !== null
        && !intIn(params.sampleSize, 0, 10_000))
      || (params.secondsPerShot !== undefined
        && !finiteIn(params.secondsPerShot, 0.1, 60))
      || (params.targetSeconds !== undefined
        && !finiteIn(params.targetSeconds, 1, 600))
      || (params.shotCount !== undefined && !intIn(params.shotCount, 1, 40))
      || (checks !== undefined && (!Array.isArray(checks)
        || checks.length < 1 || checks.length > 50
        || checks.some((c) => !isRec(c) || !textGate(c.label, 200)
          || !textGate(c.detail, 500)
          || !['pass', 'warn', 'fail'].includes(c.status as string))))
      || (extras !== undefined && (!Array.isArray(extras)
        || extras.length > 50 || extras.some((r) => !rowOk(r))))
      || (auth != null && (!isRec(auth)
        || typeof auth.hasAuthorization !== 'boolean'
        || typeof auth.authorizationValid !== 'boolean'
        || !optText(auth.authorisedBy, 120)
        || (auth.expiresAt !== undefined && auth.expiresAt !== null
          && auth.expiresAt !== ''
          && !(typeof auth.expiresAt === 'string'
            && Number.isFinite(Date.parse(auth.expiresAt))
            && Date.parse(auth.expiresAt) <= Date.now() + 366 * 86400_000))
        || (auth.clipStatus !== undefined && auth.clipStatus !== null
          && !slug(auth.clipStatus, 60))))
      || (commands !== undefined && (!Array.isArray(commands)
        || commands.length > 200
        || commands.some((c) => !isRec(c) || !slug(c.id, 80)
          || !['Create', 'Go to', 'This workspace'].includes(c.group as string)
          || !textGate(c.label, 200) || !textGate(c.hint, 300)
          || !optText(c.shortcut, 40))))
      || (params.query !== undefined && !optText(params.query, 200))
      || (drafts !== undefined && (!Array.isArray(drafts)
        || drafts.length > 200
        || drafts.some((d) => !isRec(d) || typeof d.blocked !== 'boolean'
          || !slug(d.id, 120) || !textGate(d.title, 300))))) {
      return block(['figma ui corrupt/forged-authorisation/huge-n/unbounded — owner reads a guarantee phone authoriser expiring 2999 as done and claims Measured n=1e9']);
    }
    const rows = Array.isArray(checks)
      ? confidenceRows(checks as never, (extras ?? []) as never) : null;
    const value: Record<string, unknown> = {
      badge: params.sampleSize !== undefined || params.licenceUnknown
        ? evidenceBadge(params as never) : null,
      pacing: params.secondsPerShot !== undefined
        ? pacingBlocks(params as never) : null,
      rows,
      summary: rows && rows.length ? confidenceSummary(rows) : null,
      timeline: auth != null ? authorizationTimeline(auth as never) : null,
      commands: Array.isArray(commands)
        ? filterCommands(commands as never,
          typeof params.query === 'string' ? params.query : '') : null,
      drafts: Array.isArray(drafts) ? sortDraftWall(drafts as never) : null,
    };
    if (!outGate(value, 100_000)) {
      return block(['figma ui withheld — unmeasured, approval gate on']);
    }
    return pass(value, ['display model only — approval still required']);
  }, 'figma ui corrupt (throwing input) — unmeasured');
}

// 2. editPlanPresetBridge — forged params pass verbatim.
export function strictPresetBridge(params: unknown): StrictResult<Record<string, unknown>> {
  return guarded(() => {
    const step = isRec(params) ? params.step : null;
    const nodes = isRec(params) ? params.nodes : null;
    const p = isRec(step) ? step.params : null;
    const stepOk = step == null || (isRec(step) && isRec(p) && (
      (step.techniqueId === 'zoom_keyframes'
        && finiteIn(p.fromScale, 0.1, 10) && finiteIn(p.toScale, 0.1, 10)
        && slug(p.easing, 40) && slug(p.anchor, 40))
      || (step.techniqueId === 'caption_style'
        && slug(p.style, 60) && intIn(p.wordsPerLine, 1, 12)
        && slug(p.position, 60) && slug(p.highlightColour, 40))
      || (step.techniqueId === 'transition'
        && ['cut', 'crossfade', 'whip', 'zoom_through'].includes(p.kind as string)
        && finiteIn(p.durationMs, 0, 5000)
        && (p.onBeat === undefined || typeof p.onBeat === 'boolean'))
      || (step.techniqueId === 'speed_ramp'
        && finiteIn(p.startSpeed, 0.05, 8) && finiteIn(p.endSpeed, 0.05, 8)
        && slug(p.rampAt, 40))));
    if (!isRec(params) || (step == null && nodes == null) || !stepOk
      || (nodes != null && (!Array.isArray(nodes) || nodes.length < 1
        || nodes.length > 10 || nodes.some((n) => !nodeOk(n)
          && !(isRec(n) && n.techniqueId === 'beat-snapped-cuts'
            && isRec(n.params) && Object.keys(n.params).length === 0))))) {
      return block(['preset bridge corrupt/forged-params/NaN/unbounded — owner passes NaN scale, guarantee easing and wordsPerLine 1e9 verbatim, unknown kind yields a null node']);
    }
    const value = {
      nodes: step != null ? presetStepToTechniqueNodes(step as never) : null,
      step: Array.isArray(nodes)
        ? techniqueNodesToPresetStep(nodes as never) : null,
    };
    if ((Array.isArray(value.nodes) && value.nodes.some((n) => !n))
      || !outGate(value, 50_000)) {
      return block(['preset bridge withheld — recipe unmeasured']);
    }
    return pass(value, ['conversion only — approval hash unchanged']);
  }, 'preset bridge corrupt (throwing input) — unmeasured');
}

// 3. editPlanConversion — NaN/forged param values kept.
export function strictEditConversion(params: unknown): StrictResult<Record<string, unknown>> {
  return guarded(() => {
    const node = isRec(params) ? params.node : null;
    const controls = isRec(params) ? params.controls : null;
    if (!isRec(params) || (node == null && controls == null)
      || (node != null && !nodeOk(node))
      || (controls != null && (!Array.isArray(controls)
        || controls.length > 50
        || typeof params.techniqueId !== 'string'
        || !TECHNIQUE_BY_ID.has(params.techniqueId)
        || controls.some((c) => !isRec(c) || !slug(c.param, 60)
          || !(typeof c.value === 'boolean'
            || finiteIn(c.value, -1e6, 1e6) || textGate(c.value, 120)))))) {
      return block(['edit conversion corrupt/NaN/forged-param/unbounded — owner keeps NaN and a guarantee phone string for a number param and throws echoing a forged technique id']);
    }
    const value = {
      controls: node != null
        ? techniqueNodeToManualControls(node as never) : null,
      normalized: node != null ? normalizeTechniqueNode(node as never) : null,
      node: Array.isArray(controls)
        ? manualControlsToTechniqueNode(params.techniqueId as string,
          controls as never) : null,
    };
    if (!outGate(value, 50_000)) {
      return block(['edit conversion withheld — recipe unmeasured']);
    }
    return pass(value, ['manual/code parity only — gate on']);
  }, 'edit conversion corrupt (throwing input) — unmeasured');
}

// 4. techniqueSummary — forged id/params echoed verbatim.
export function strictTechniqueSummary(params: unknown): StrictResult<{ summary: string }> {
  return guarded(() => {
    if (!isRec(params) || !nodeOk(params.node)) {
      return block(['technique summary corrupt/forged/unbounded — owner echoes a guarantee clearance id, phone param and 100k-char value verbatim']);
    }
    const summary = techniqueSummary(params.node as never);
    if (summary.length > 500 || !outGate(summary, 1000)) {
      return block(['technique summary withheld — nothing echoed']);
    }
    return pass({ summary }, ['display summary only — gate on']);
  }, 'technique summary corrupt (throwing input) — no summary');
}

// 5. failureModes — forged model name echoed in user message.
export function strictFailureMessage(params: unknown): StrictResult<{ message: string }> {
  return guarded(() => {
    if (!isRec(params)
      || (params.fallbackModel !== null && params.fallbackModel !== undefined
        && !slug(params.fallbackModel, 80))) {
      return block(['failure message corrupt/forged-model — owner echoes a guarantee phone injection model name into the user message']);
    }
    const message = FAILURE_MODE_26.userMessage(
      (params.fallbackModel ?? null) as string | null);
    if (!outGate(message, 1000)) {
      return block(['failure message withheld — generic retry note only']);
    }
    return pass({ message }, ['retry disclosure only — nothing published']);
  }, 'failure message corrupt (throwing input) — withheld');
}

export const BATCH74_OWNER_FIXES: string[] = [
  '1. figmaUi: validate sampleSize as a bounded integer before claiming Measured (today n=1e9 and n=2.5), bound pacing seconds/count finite (today Infinity label), screen/bound confidence rows and extras (today guarantee phone rows + 100k extras, empty summary reads all-pass), screen authoriser/expiry in authorizationTimeline (today guarantee Devanagari authoriser expiring 2999 reads done), bound filterCommands/sortDraftWall inputs, fail closed on getters.',
  '2. editPlanPresetBridge: validate preset params (finite bounded scales/durations, slug easing/anchor/style/position) before converting (today NaN scale/duration and guarantee easing pass verbatim), reject unknown transition kind instead of emitting a null node, validate inverse node params (today forged style/position and wordsPerLine 1e9), bound node lists, fail closed on getters.',
  '3. editPlanConversion: validate node param types/ranges against the taxonomy (today NaN passes through), reject non-number/forged values for number params in manualControlsToTechniqueNode instead of clamp no-op keeping them, never echo a forged technique id in the throw, bound controls, fail closed on getters.',
  '4. techniqueSummary: only summarise known techniques with validated bounded params (today guarantee clearance id, phone param and 100k-char value echo verbatim), fail closed on getters.',
  '5. failureModes: slug-validate fallbackModel before interpolating into userMessage (today a guarantee phone injection name echoes).',
];

export type Batch74QuotaLane = 'critique' | 'stt';
export interface Batch74QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch74QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch74QuotaLane[], licenceNote: string): Batch74QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH74_HUNT_QUALITY_SPECS: Batch74QualitySpec[] = [
  spec('windmill-sail-turn-reveal', 'hook/sound-off',
    ['critique'], 'creator-owned windmill footage; any stock licence verbatim, never cleared'),
  spec('greenhouse-mist-clear-reveal', 'retention/originality',
    ['stt', 'critique'], 'creator-owned greenhouse footage; any stock licence verbatim, never cleared'),
  spec('iceberg-calve-splash-reveal', 'hook/saveability',
    ['critique'], 'creator-owned iceberg footage; any stock licence verbatim, never cleared'),
  spec('pottery-kiln-open-reveal', 'creator material/retention',
    ['critique'], 'creator-owned pottery footage; any stock licence verbatim, never cleared'),
];
