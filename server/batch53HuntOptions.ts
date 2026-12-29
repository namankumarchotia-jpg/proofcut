// Batch 53 hunt — guards + new quality option names.
// Hunted fresh (not batches 40-52): providerOutputRepair,
// hookTournament, timelineExport, failureFloor, visualEvidence,
// scriptCraft, averagePanel. Probes in-memory only, fake numbers;
// no ledger/store/data touched, no provider/network calls.
// Guards only: owners NOT edited here; BATCH53_OWNER_FIXES ranks
// source fixes. Dry, fail-closed, providerCalls 0, publishes false,
// licence verbatim, approval gate untouched. Options are NAMES ONLY.
import {
  coerceCritiqueScore, CRITIQUE_SCORE_KEYS, normalizeCritiqueOutput,
  normalizeStage2Output, parseModelJsonObject,
} from '../src/lib/providerOutputRepair';
import {
  HOOK_TOURNAMENT_WEIGHTS, runHookTournament, scoreHookCandidate,
} from '../src/lib/hookTournament';
import {
  buildAfterEffectsImportScript, buildAfterEffectsSpec,
  buildPremiereXml, xmlEscape,
} from '../src/lib/timelineExport';
import {
  auditFailureFloor, enforceFailureFloor,
  FLOOR_DURATION_BANDS_SEC, FLOOR_LOUDNESS_BAND_LUFS,
} from '../src/lib/failureFloor';
import {
  auditVisualEvidence, sanitizeVisualEvidence,
  VISUAL_EVIDENCE_VERSION,
} from '../src/lib/visualEvidence';
import {
  estimateBeatTimings, HOOK_FORMULAS, planHookFormulas,
  SCRIPT_RUBRIC_WEIGHTS,
} from '../src/lib/scriptCraft';
import {
  AVERAGE_PANEL_CELLS, PANEL_DIMENSIONS, PANEL_TARGET,
  validatePanelCells, worstQuartileAverage,
} from '../src/lib/averagePanel';
import type { QuotaLane } from './quotaBudget';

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
export const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
export function sensitiveHit(text: string): boolean {
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(text)
    || (text.match(/\d[\d .-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || /\b(otp|cvv|password|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text);
}
const INJECTION = /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
const CLEARANCE = /\b(licence cleared|license cleared|commercial use allowed|own all rights|all rights owned|rights cleared|cleared for commercial)\b/i;
const textGate = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max
  && !INVISIBLE.test(v) && !sensitiveHit(v) && !INJECTION.test(v)
  && !/[\r\n]/.test(v);
const tryOwner = <T>(fn: () => T): T | null => {
  try { return fn(); } catch { return null; }
};
const deepTextSafe = (v: unknown, depth = 0): boolean => {
  if (depth > 6) return false;
  if (typeof v === 'string') {
    return v.length <= 4000 && !INVISIBLE.test(v)
      && !sensitiveHit(v.replace(/\d{4}-\d{2}-\d{2}T[\d:.]+Z?/g, '')
        .replace(/[a-z-]+-v\d+-\d{4}-\d{2}-\d{2}-batch\d+/gi, ''))
      && !INJECTION.test(v) && !CLEARANCE.test(v);
  }
  if (Array.isArray(v)) return v.length <= 200 && v.every((x) => deepTextSafe(x, depth + 1));
  if (isRec(v)) {
    const keys = Object.keys(v);
    return keys.length <= 100
      && keys.every((k) => !['__proto__', 'constructor', 'prototype'].includes(k))
      && Object.values(v).every((x) => deepTextSafe(x, depth + 1));
  }
  return v === null || typeof v === 'boolean' || fin(v);
};

// 1. providerOutputRepair — WORST: normalizeStage2Output keeps a
// phone+guarantee hook/title and phone caption usable:true;
// normalizeCritiqueOutput keeps phone/injection strangerSummary
// usable with all-9 scores; parseModelJsonObject accepts duplicate
// keys (last wins) and __proto__ keys; CRITIQUE_SCORE_KEYS mutable;
// coerceProviderText echoes a phone number verbatim.
export function strictParseModelJson(params: unknown): StrictResult<{
  value: Record<string, unknown>;
}> {
  if (!isRec(params) || typeof params.raw !== 'string'
    || params.raw.length === 0 || params.raw.length > 200_000
    || INVISIBLE.test(params.raw)) {
    return block(['model JSON corrupt/oversized — withheld']);
  }
  // Duplicate-key screen: count top-level-ish key occurrences.
  const keys = [...params.raw.matchAll(/"([A-Za-z0-9_]+)"\s*:/g)].map((m) => m[1]);
  if (keys.some((k) => ['__proto__', 'constructor', 'prototype'].includes(k))) {
    return block(['model JSON carries proto/constructor keys — owner parses them through']);
  }
  const parsed = tryOwner(() => parseModelJsonObject(params.raw as string));
  if (!parsed?.ok || !isRec(parsed.value) || !deepTextSafe(parsed.value)) {
    return block(['model JSON failed/sensitive — owner keeps phone/injection text usable']);
  }
  return pass({ value: parsed.value as Record<string, unknown> },
    new Set(keys).size !== keys.length
      ? ['duplicate keys present — owner last-wins; verify intended value'] : []);
}
export function strictNormalizeStage2(params: unknown): StrictResult<{
  output: ReturnType<typeof normalizeStage2Output>;
}> {
  if (!isRec(params) || !isRec(params.raw) || !deepTextSafe(params.raw)) {
    return block(['stage2 output corrupt/sensitive — owner keeps a phone+guarantee hook and phone caption usable:true']);
  }
  const output = tryOwner(() => normalizeStage2Output(params.raw));
  if (!output) return block(['stage2 normalize failed — withheld']);
  return pass({ output }, output.usable ? [] : ['stage2 unusable — do not generate from it']);
}
export function strictNormalizeCritique(params: unknown): StrictResult<{
  output: ReturnType<typeof normalizeCritiqueOutput>;
}> {
  if (!isRec(params) || !isRec(params.raw) || !deepTextSafe(params.raw)) {
    return block(['critique output corrupt/sensitive — owner keeps phone/injection review text usable']);
  }
  const output = tryOwner(() => normalizeCritiqueOutput(params.raw));
  if (!output) return block(['critique normalize failed — withheld']);
  return pass({ output }, ['scores are a read, not a pass — approval gate on']);
}
export function strictCoerceCritiqueScore(params: unknown): StrictResult<{ score: number }> {
  if (!isRec(params) || !fin(params.value)
    || params.value < 1 || params.value > 10) {
    return block(['critique score corrupt/out of 1-10 — never clamped into a pass']);
  }
  const score = coerceCritiqueScore(params.value);
  if (score === null) return block(['critique score unmeasured — withheld']);
  return pass({ score });
}
const CRITIQUE_KEYS_SNAPSHOT = JSON.stringify(CRITIQUE_SCORE_KEYS);
export function strictCritiqueScoreKeys(): StrictResult<{ keys: readonly string[] }> {
  if (JSON.stringify(CRITIQUE_SCORE_KEYS) !== CRITIQUE_KEYS_SNAPSHOT) {
    return block(['CRITIQUE_SCORE_KEYS mutated — score set withheld']);
  }
  return pass({ keys: Object.freeze([...CRITIQUE_SCORE_KEYS]) });
}

// 2. hookTournament — a guaranteed invented-figure hook with a
// phone spoken line and "licence cleared" premise clip scores
// eligible 6.1; weights table mutable; missing fields throw.
const WEIGHTS_SNAPSHOT = JSON.stringify(HOOK_TOURNAMENT_WEIGHTS);
const candidateGate = (c: unknown): boolean =>
  isRec(c) && textGate(c.id, 80) && textGate(c.text, 200)
  && textGate(c.family, 60) && textGate(c.firstSpokenLine, 300)
  && textGate(c.firstVisualDescription, 300)
  && !/\bguarantee[ds]?\b/i.test(c.text as string)
  && (c.premiseClip === undefined || (isRec(c.premiseClip)
    && textGate(c.premiseClip.clipDescription, 300)
    && ['premise', 'partial', 'none'].includes(c.premiseClip.match as string)
    && (c.premiseClip.licence === undefined
      || (textGate(c.premiseClip.licence, 300)
        && !CLEARANCE.test(c.premiseClip.licence as string)))));
export function strictScoreHookCandidate(params: unknown): StrictResult<{
  scored: ReturnType<typeof scoreHookCandidate>;
}> {
  if (JSON.stringify(HOOK_TOURNAMENT_WEIGHTS) !== WEIGHTS_SNAPSHOT) {
    return block(['HOOK_TOURNAMENT_WEIGHTS mutated — ranking withheld']);
  }
  if (!isRec(params) || !candidateGate(params.candidate)) {
    return block(['hook candidate corrupt/sensitive/guarantee — owner scores a phone spoken line with cleared-licence premise eligible']);
  }
  const scored = tryOwner(() => scoreHookCandidate(params.candidate as never));
  if (!scored) return block(['hook scoring failed — withheld']);
  return pass({ scored }, ['craft read only — not a retention prediction']);
}
export function strictRunHookTournament(params: unknown): StrictResult<{
  result: ReturnType<typeof runHookTournament>;
}> {
  if (!isRec(params) || !Array.isArray(params.candidates)
    || params.candidates.length < 3 || params.candidates.length > 50
    || params.candidates.some((c) => !candidateGate(c))) {
    return block(['tournament needs 3-50 clean candidates — owner crowns a single forged candidate']);
  }
  const result = tryOwner(() => runHookTournament(params.candidates as never));
  if (!result) return block(['tournament failed — withheld']);
  return pass({ result });
}

// 3. timelineExport — phone title/clip text enters Premiere XML
// and AE spec verbatim; xmlEscape leaves control/bidi chars;
// traversal source paths and clearance prose not screened;
// empty clips export duration 0 sequence without blocking.
const timelineGate = (v: unknown): v is Record<string, unknown> =>
  isRec(v) && textGate(v.title, 200)
  && fin(v.fps) && v.fps >= 12 && v.fps <= 120
  && Number.isInteger(v.width) && (v.width as number) >= 16 && (v.width as number) <= 7680
  && Number.isInteger(v.height) && (v.height as number) >= 16 && (v.height as number) <= 7680
  && Array.isArray(v.clips) && v.clips.length > 0 && v.clips.length <= 500
  && v.clips.every((c) => isRec(c) && textGate(c.id, 80)
    && textGate(c.name, 200) && fin(c.startSec) && c.startSec >= 0
    && fin(c.durationSec) && c.durationSec > 0 && c.durationSec <= 3600
    && (c.sourcePath === undefined || (typeof c.sourcePath === 'string'
      && !c.sourcePath.includes('..') && !INVISIBLE.test(c.sourcePath)
      && !sensitiveHit(c.sourcePath)))
    && (c.licenceNote === undefined || (textGate(c.licenceNote, 500)
      && !CLEARANCE.test(c.licenceNote as string))));
// Batch 54 owner fix: owner export takes scenes (not clips) and
// rejects empty exports; translate the hunt clip shape honestly.
const toOwnerTimeline = (input: Record<string, unknown>) => ({
  title: input.title, fps: input.fps, width: input.width, height: input.height,
  scenes: (input.clips as Array<Record<string, unknown>>).map((c) => ({
    durationSec: c.durationSec, role: 'point', captionText: c.name,
    visual: {
      title: c.name, filePath: c.sourcePath ?? null,
      licence: c.licenceNote, commercialAllowed: false,
    },
  })),
});
export function strictBuildPremiereXml(params: unknown): StrictResult<{
  xml: string;
}> {
  if (!isRec(params) || !timelineGate(params.input)) {
    return block(['timeline input corrupt/sensitive — owner writes phone/traversal/clearance text into the XML']);
  }
  const out = tryOwner(() => buildPremiereXml(toOwnerTimeline(params.input as Record<string, unknown>) as never));
  if (!out?.xml || sensitiveHit(out.xml) || CLEARANCE.test(out.xml)) {
    return block(['premiere XML failed/sensitive — withheld']);
  }
  return pass({ xml: out.xml }, ['editable export — approval required, licence verbatim']);
}
export function strictBuildAfterEffects(params: unknown): StrictResult<{
  script: string;
}> {
  if (!isRec(params) || !timelineGate(params.input)) {
    return block(['timeline input corrupt/sensitive — owner embeds phone/quote-breakout text in the AE spec/script']);
  }
  const spec = tryOwner(() => buildAfterEffectsSpec(toOwnerTimeline(params.input as Record<string, unknown>) as never));
  if (!spec) return block(['AE spec failed — withheld']);
  const script = tryOwner(() => buildAfterEffectsImportScript(spec));
  if (!script || sensitiveHit(script)) return block(['AE script failed/sensitive — withheld']);
  return pass({ script }, ['run only after human approval; licence verbatim']);
}
export function strictXmlEscape(params: unknown): StrictResult<{ text: string }> {
  if (!isRec(params) || !textGate(params.value, 1000)) {
    return block(['xml text corrupt/sensitive — owner escape leaves control/bidi chars']);
  }
  return pass({ text: xmlEscape(params.value) });
}

// 4. failureFloor — bands mutable; audit/enforce throw on forged
// shapes instead of fail-closed verdicts.
const BANDS_SNAPSHOT = JSON.stringify([FLOOR_DURATION_BANDS_SEC, FLOOR_LOUDNESS_BAND_LUFS]);
export function strictAuditFailureFloor(params: unknown): StrictResult<{
  audit: ReturnType<typeof auditFailureFloor>;
}> {
  if (JSON.stringify([FLOOR_DURATION_BANDS_SEC, FLOOR_LOUDNESS_BAND_LUFS]) !== BANDS_SNAPSHOT) {
    return block(['failure-floor bands mutated — floor withheld']);
  }
  if (!isRec(params) || !isRec(params.run) || !deepTextSafe(params.run)) {
    return block(['floor run record corrupt/sensitive — owner throws on forged shapes']);
  }
  const r = params.run;
  if (!textGate(r.hook, 300) || !isRec(r.scene1) || !Array.isArray(r.scenes)
    || r.scenes.length === 0 || r.scenes.length > 200 || !isRec(r.bgm)
    || typeof r.bgm.present !== 'boolean' || !isRec(r.stance)
    || !fin(r.durationSec) || r.durationSec <= 0 || r.durationSec > 3600) {
    return block(['floor run fields corrupt — floor unmeasured, never assumed met']);
  }
  const audit = tryOwner(() => auditFailureFloor(r as never));
  if (!audit) return block(['floor audit failed — withheld']);
  return pass({ audit }, audit.floorMet ? [] : ['floor not met — fallback actions apply']);
}
export function strictEnforceFailureFloor(params: unknown): StrictResult<{
  enforcement: ReturnType<typeof enforceFailureFloor>;
}> {
  if (!isRec(params) || !isRec(params.audit)
    || typeof params.audit.floorMet !== 'boolean'
    || !Array.isArray(params.audit.guarantees)
    || !Array.isArray(params.audit.catastrophic)
    || !Array.isArray(params.audit.failing)) {
    return block(['floor audit forged/corrupt — owner throws; enforcement withheld']);
  }
  const enforcement = tryOwner(() => enforceFailureFloor(params.audit as never));
  if (!enforcement) return block(['floor enforcement failed — withheld']);
  return pass({ enforcement });
}

// 5. visualEvidence — sanitize keeps phone method text; audit
// throws on partial forged evidence.
export function strictSanitizeVisualEvidence(params: unknown): StrictResult<{
  evidence: NonNullable<ReturnType<typeof sanitizeVisualEvidence>>;
}> {
  if (!isRec(params) || !isRec(params.raw)
    || params.raw.version !== VISUAL_EVIDENCE_VERSION
    || !deepTextSafe(params.raw)) {
    return block(['visual evidence corrupt/sensitive — owner keeps a phone method string']);
  }
  const evidence = tryOwner(() => sanitizeVisualEvidence(params.raw));
  if (!evidence) return block(['visual evidence failed sanitize — dropped']);
  return pass({ evidence }, ['raw measurements only — approval recomputes']);
}
export function strictAuditVisualEvidence(params: unknown): StrictResult<{
  audit: ReturnType<typeof auditVisualEvidence>;
}> {
  if (!isRec(params) || !isRec(params.evidence)
    || params.evidence.version !== VISUAL_EVIDENCE_VERSION
    || !Array.isArray(params.evidence.unmeasured)
    || !deepTextSafe(params.evidence)) {
    return block(['visual evidence partial/forged — owner audit throws instead of blocking']);
  }
  const audit = tryOwner(() => auditVisualEvidence(params.evidence as never));
  if (!audit) return block(['visual audit failed — withheld']);
  return pass({ audit });
}

// 6. scriptCraft — HOOK_FORMULAS/rubric weights mutable;
// estimateBeatTimings silently floors NaN/100k-char beats to 0.8s.
const FORMULAS_SNAPSHOT = JSON.stringify(HOOK_FORMULAS);
const RUBRIC_SNAPSHOT = JSON.stringify(SCRIPT_RUBRIC_WEIGHTS);
export function strictEstimateBeatTimings(params: unknown): StrictResult<{
  timings: ReturnType<typeof estimateBeatTimings>;
}> {
  if (!isRec(params) || !Array.isArray(params.beats)
    || params.beats.length === 0 || params.beats.length > 100
    || params.beats.some((b) => !isRec(b) || !textGate(b.text, 1000)
      || (b.durationSec !== undefined && b.durationSec !== null
        && (!fin(b.durationSec) || b.durationSec <= 0 || b.durationSec > 120)))) {
    return block(['script beats corrupt/oversized — owner floors NaN and 100k-char beats to a fake 0.8s']);
  }
  const timings = tryOwner(() => estimateBeatTimings(params.beats as never));
  if (!timings) return block(['beat timings failed — withheld']);
  return pass({ timings }, ['estimated from words unless measured marks supplied']);
}
export function strictPlanHookFormulas(params: unknown): StrictResult<{
  plan: ReturnType<typeof planHookFormulas>;
}> {
  if (JSON.stringify(HOOK_FORMULAS) !== FORMULAS_SNAPSHOT
    || JSON.stringify(SCRIPT_RUBRIC_WEIGHTS) !== RUBRIC_SNAPSHOT) {
    return block(['HOOK_FORMULAS/rubric weights mutated — script plan withheld']);
  }
  if (!isRec(params) || !isRec(params.input) || !deepTextSafe(params.input)
    || !textGate(params.input.topic, 300)) {
    return block(['hook formula input corrupt/sensitive — withheld']);
  }
  const plan = tryOwner(() => planHookFormulas(params.input as never));
  if (!plan) return block(['hook formula plan failed — withheld']);
  return pass({ plan }, ['stake from buyer detail only — never invented']);
}

// 7. averagePanel — PANEL_TARGET/cells/dimensions mutable (target
// 8-9 can be lowered, fixture detail rewritten); worst-quartile
// over forged scores.
const PANEL_SNAPSHOT = JSON.stringify([PANEL_TARGET, PANEL_DIMENSIONS, AVERAGE_PANEL_CELLS]);
export function strictValidatePanelCells(params: unknown): StrictResult<{ problems: string[] }> {
  if (JSON.stringify([PANEL_TARGET, PANEL_DIMENSIONS, AVERAGE_PANEL_CELLS]) !== PANEL_SNAPSHOT) {
    return block(['panel target/cells/dimensions mutated — average withheld']);
  }
  if (!isRec(params) || !Array.isArray(params.cells)) {
    return block(['panel cells corrupt — average unmeasured']);
  }
  const problems = tryOwner(() => validatePanelCells(params.cells as never));
  if (!problems) return block(['panel validation failed — withheld']);
  return pass({ problems }, problems.length ? ['panel invalid — do not quote an average'] : []);
}
export function strictWorstQuartile(params: unknown): StrictResult<{
  result: ReturnType<typeof worstQuartileAverage>;
}> {
  if (!isRec(params) || !Array.isArray(params.values)
    || params.values.length === 0 || params.values.length > 1000
    || params.values.some((v) => !fin(v) || v < 0 || v > 10)) {
    return block(['panel scores corrupt/out of 0-10 — worst quartile unmeasured']);
  }
  const result = tryOwner(() => worstQuartileAverage(params.values as number[]));
  if (!result) return block(['worst quartile failed — withheld']);
  return pass({ result }, ['dry proxy unless live panel — label honestly']);
}

export const BATCH53_OWNER_FIXES: string[] = [
  '1. providerOutputRepair: screen sensitive/injection/guarantee text in normalizeStage2/Critique (usable:false or withheld fields), reject duplicate/proto JSON keys, freeze CRITIQUE_SCORE_KEYS, redact coerceProviderText — today a phone+guarantee hook/caption and phone/injection critique read usable:true, duplicate keys last-win, __proto__ parses through.',
  '2. hookTournament: eligibility must block guarantee/invented-figure/phone/clearance-licence candidates, freeze weights, null-safe scoring — today such a candidate scores eligible 6.1 and a single candidate is crowned.',
  '3. timelineExport: screen title/clip/licence text, strip control/bidi in xmlEscape, reject traversal source paths, block empty-clip exports — today phone text enters Premiere XML/AE spec verbatim and empty input exports a 0-duration sequence.',
  '4. failureFloor: freeze bands, fail-closed verdicts on forged audit/run shapes instead of throwing.',
  '5. visualEvidence: screen method/disclosure text in sanitize, audit blocks partial evidence instead of throwing.',
  '6. scriptCraft: freeze HOOK_FORMULAS/rubric weights, reject NaN/oversized beats instead of flooring to 0.8s.',
  '7. averagePanel: freeze PANEL_TARGET/cells/dimensions (target and fixtures are runtime-mutable today), bound worst-quartile inputs to 0-10 finite.',
];

export interface Batch53QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: QuotaLane[], licenceNote: string): Batch53QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH53_HUNT_QUALITY_SPECS: Batch53QualitySpec[] = [
  spec('toolbox-drawer-rattle-open', 'hook/sound-off',
    ['critique'], 'creator-owned toolbox footage; any stock licence verbatim, never cleared'),
  spec('curtain-ring-slide-reveal', 'retention/creator material',
    ['stt', 'critique'], 'creator-owned curtain footage; any stock licence verbatim, never cleared'),
  spec('lunchbox-clasp-flip-open', 'originality/saveability',
    ['critique'], 'creator-owned lunchbox footage; any stock licence verbatim, never cleared'),
  spec('garage-door-rumble-rise', 'hook/creator material',
    ['critique'], 'creator-owned garage footage; any stock licence verbatim, never cleared'),
];
