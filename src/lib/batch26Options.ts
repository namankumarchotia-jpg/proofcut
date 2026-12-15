/**
 * Batch 26 piece D — problem hunt + new options (dry, local, zero quota).
 *
 * Hunted outside parallel-owned areas (batch24*, scriptAuditGate,
 * batch25Wiring, ModesPanel, batch25Calendar, panel fixtures, run
 * records). Probed defects (evidence in docs/batch26-new-options.md):
 *  - costCalculator: NaN estimate/spent/limits all return allowed:true;
 *    NaN tokens -> NaN cost -> NaN totals; invalid `nowIso` -> $0 spend.
 *    A quota cap that fails open on corrupt numbers is not a cap.
 *  - licenceRules: prose restrictions leak — "CC-BY 4.0, no commercial
 *    use" / "editorial use only" / "personal use only" / "derivatives
 *    not allowed" all read commercialAllowed:true (only NC/ND tokens
 *    and "non-commercial"/"no derivatives" spellings are caught).
 *  - assBuilder: wrapCaptionLines(text, NaN) returns "" (silent caption
 *    loss); hexToAssColor('red') silently becomes white, alpha 'ZZ'
 *    passes through into invalid ASS; NaN/Infinity/negative timestamps
 *    silently become 0:00:00.00.
 *  - contrast: rgb(999 999 999) accepted, ratio 482.97 (impossible,
 *    max 21); alpha "1.2.3" parses to NaN and composites to NaN.
 *  - approvalIntegrity: stableStringify maps NaN, Infinity, -Infinity
 *    and null to the same token, and undefined to missing — distinct
 *    approval-relevant states share one fingerprint.
 *
 * Design rule (same as batch 25): invalid/NaN/unparseable input BLOCKS
 * or reads unmeasured, never passes; nothing silently truncates or
 * substitutes. Fixes live in this NEW file only; existing modules are
 * not edited (owners adopt or wire later).
 *
 * BUILT: 1 strict cost-ledger/cap preflight, 2 licence-prose audit,
 * 3 caption render-integrity audit, 4 strict approval fingerprint,
 * 5 self-duplicate catalogue audit.
 * Honesty: thresholds are disclosed planning defaults, not measured
 * outcomes. Licence status is surfaced, never cleared. Nothing
 * publishes/exports; every output ends at the human approval gate.
 */
import { checkCostLimits, isKnownFreeSeat, isSaneCostAmount, MAX_STAGE_COST_USD, MAX_TOKENS_PER_STAGE } from './costCalculator';
import {
  commercialAllowedForLicence,
  isLicenceUnknown,
  licenceProseRestrictions,
  type LicenceProseRestriction,
} from './licenceRules';

export const BATCH26_VERSION = 'batch26-2026-12-14';
export const APPROVAL_GATE_NOTE =
  'Human approval required before publish/export. Nothing here auto-posts.';

const finiteNonNeg = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0;

/* ------------------------------------------------------------------ */
/* 1. Strict cost ledger + cap preflight                               */
/* ------------------------------------------------------------------ */

export interface CostStageLike {
  stage: string;
  model?: string;
  provider?: string;
  costUsd: number;
  inputTokens?: number;
  outputTokens?: number;
  /** Set by calculateStageCost when the model rate is unknown ($0). */
  errorMessage?: string;
  timestampISO?: string;
}

export interface CostLedgerAudit {
  verdict: 'pass' | 'warn' | 'block';
  /** Sum of finite, non-negative stage costs only; null if any corrupt. */
  reconciledTotalUsd: number | null;
  unknownCostStages: string[];
  corruptStages: string[];
  findings: string[];
  approvalNote: string;
}

/**
 * Reconcile a run's cost breakdown before it feeds caps/pricing.
 * Unknown-rate stages are recorded $0 by costCalculator — honest at
 * record time, but a total containing them is a LOWER BOUND, not a
 * total, and must never be shown to a buyer or a cap as exact.
 * Corrupt (NaN/Infinity/negative) costs block: today they poison
 * sumCostBreakdown to NaN and checkCostLimits then allows spend.
 */
export function auditCostLedger(input: {
  stages: CostStageLike[];
  declaredTotalUsd?: number | null;
  asOfISO?: string;
}): CostLedgerAudit {
  const findings: string[] = [];
  const unknownCostStages: string[] = [];
  const corruptStages: string[] = [];
  let total = 0;
  const asOf = input.asOfISO ? Date.parse(input.asOfISO) : NaN;
  if (input.asOfISO && !Number.isFinite(asOf))
    findings.push(`asOfISO "${input.asOfISO}" is unparseable; future-dated stages cannot be checked.`);

  for (const s of input.stages ?? []) {
    const name = s?.stage || '(unnamed stage)';
    if (!isSaneCostAmount(s?.costUsd, MAX_STAGE_COST_USD)) {
      corruptStages.push(name);
      findings.push(`Stage "${name}" cost is ${String(s?.costUsd)} — corrupt, total cannot be reconciled.`);
      continue;
    }
    total += s.costUsd;
    for (const k of ['inputTokens', 'outputTokens'] as const) {
      if (s[k] !== undefined && !isSaneCostAmount(s[k], MAX_TOKENS_PER_STAGE))
        findings.push(`Stage "${name}" ${k} is ${String(s[k])} — token count corrupt, cost unverified.`);
    }
    // Batch 40: a ':free' suffix / 'edge-tts' id alone no longer
    // exempts a $0 stage — only an exact known free seat does.
    if (/cost unknown/i.test(s.errorMessage ?? '') || (s.costUsd === 0 && (s.inputTokens ?? 0) + (s.outputTokens ?? 0) > 0 && !isKnownFreeSeat(s.model, s.provider))) {
      unknownCostStages.push(name);
      findings.push(`Stage "${name}" (${s.model ?? 'model unrecorded'}) has unknown rate recorded as $0 — total is a lower bound.`);
    }
    if (s.timestampISO) {
      const t = Date.parse(s.timestampISO);
      if (!Number.isFinite(t)) findings.push(`Stage "${name}" timestamp "${s.timestampISO}" is unparseable.`);
      else if (Number.isFinite(asOf) && t > asOf) findings.push(`Stage "${name}" is future-dated vs asOf — clock or record error.`);
    }
  }
  const reconciled = corruptStages.length ? null : Math.round(total * 1e6) / 1e6;
  if (input.declaredTotalUsd != null) {
    if (!finiteNonNeg(input.declaredTotalUsd))
      findings.push(`Declared total ${String(input.declaredTotalUsd)} is corrupt.`);
    else if (reconciled !== null && Math.abs(reconciled - input.declaredTotalUsd) > 0.000001)
      findings.push(`Declared total $${input.declaredTotalUsd} != reconciled $${reconciled} — ledger does not reconcile.`);
  }
  const verdict = corruptStages.length || findings.some((f) => /does not reconcile|Declared total .* corrupt/.test(f))
    ? 'block'
    : findings.length ? 'warn' : 'pass';
  return { verdict, reconciledTotalUsd: reconciled, unknownCostStages, corruptStages, findings, approvalNote: APPROVAL_GATE_NOTE };
}

export interface StrictCapResult {
  allowed: boolean;
  blockedBy?: string;
  reason?: string;
}

/**
 * Fail-closed cap preflight. Batch 27 fixed checkCostLimits at source
 * (corrupt spent/estimate/limit blocks with blockedBy
 * 'corrupt_input'; explicit 0 limit still means cap disabled), so
 * every direct caller now inherits this behaviour and this wrapper is
 * retained only as a stable API for batch26 consumers. It delegates —
 * there is no second, driftable copy of the guard.
 */
export function strictCheckCostLimits(params: {
  spentTodayUsd?: number;
  spentThisMonthUsd: number;
  currentRunSpentUsd?: number;
  estimatedNextStepUsd: number;
  limits: { maxPerReelUsd: number; maxDailyUsd: number; maxMonthlyUsd: number };
}): StrictCapResult {
  const r = checkCostLimits(params);
  return { allowed: r.allowed, blockedBy: r.blockedBy, reason: r.reason };
}

/* ------------------------------------------------------------------ */
/* 2. Licence-prose restriction audit                                  */
/* ------------------------------------------------------------------ */

// Batch 27: prose rules now live at source in licenceRules
// (licenceProseRestrictions) so sourcing/gates and this audit can
// never drift apart. Re-exported for batch26 consumers.
export type { LicenceProseRestriction };

export interface LicenceProseAudit {
  licence: string;
  baseCommercialAllowed: boolean;
  restrictions: LicenceProseRestriction[];
  /** agency: any hard restriction blocks. personal: warns (attestation lane). */
  verdict: 'pass' | 'warn' | 'block';
  findings: string[];
  approvalNote: string;
}

/**
 * Batch 27: licenceRules itself now reads prose restrictions, so a
 * permissive token contradicted by prose ("CC-BY 4.0, editorial use
 * only") already reads commercialAllowed:false at source. This audit
 * remains the mode-aware verdict layer on top (agency blocks,
 * personal warns into the attestation lane; no-resale blocks here
 * even though it is only a recorded condition at source).
 * Attribution-required only warns (it is satisfiable, and CC-BY
 * already implies it). Surfaces records; never clears rights.
 */
export function auditLicenceProse(
  licence: string | null | undefined,
  mode: 'agency' | 'personal' = 'agency',
): LicenceProseAudit {
  const label = (licence ?? '').trim();
  const base = commercialAllowedForLicence(label);
  const restrictions = licenceProseRestrictions(label);
  const hard = restrictions.filter((r) => r !== 'attribution-required');
  const findings: string[] = [];
  if (isLicenceUnknown(label)) findings.push('Licence unknown — never commercial-allowed.');
  for (const r of hard)
    findings.push(base
      ? `Label reads commercial-allowed but prose says "${r}" — contradiction; restrictive term wins until a human verifies the licence text.`
      : `Prose restriction "${r}" present.`);
  if (restrictions.includes('attribution-required'))
    findings.push('Attribution required by prose — credit line must ship with the reel and be recorded.');
  const verdict = hard.length || isLicenceUnknown(label)
    ? (mode === 'agency' ? 'block' : 'warn')
    : findings.length ? 'warn' : base ? 'pass' : 'warn';
  if (!base && !hard.length && !isLicenceUnknown(label))
    findings.push('Label is not recognised as commercial-allowed by licenceRules.');
  return { licence: label, baseCommercialAllowed: base, restrictions, verdict, findings, approvalNote: APPROVAL_GATE_NOTE };
}

/* ------------------------------------------------------------------ */
/* 3. Caption render-integrity audit                                   */
/* ------------------------------------------------------------------ */

export interface CaptionIntegrityAudit {
  verdict: 'pass' | 'warn' | 'block';
  wrapped: string | null;
  findings: string[];
  approvalNote: string;
}

/**
 * Strict caption wrap: every non-space character of the source must
 * survive (hard-breaking long words, like assBuilder, but a corrupt
 * maxCharsPerLine blocks instead of returning "" and silently
 * dropping the caption — probed: wrapCaptionLines(text, NaN) === "").
 */
export function strictWrapCaption(text: string, maxCharsPerLine: number): CaptionIntegrityAudit {
  const findings: string[] = [];
  if (!Number.isFinite(maxCharsPerLine) || maxCharsPerLine < 8) {
    return { verdict: 'block', wrapped: null, findings: [`maxCharsPerLine ${String(maxCharsPerLine)} is invalid (need finite >= 8) — caption NOT wrapped, render must not proceed with an empty caption.`], approvalNote: APPROVAL_GATE_NOTE };
  }
  const max = Math.floor(maxCharsPerLine);
  const words = String(text ?? '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  if (!words.length)
    return { verdict: 'block', wrapped: null, findings: ['Caption text is empty — nothing to render; an empty caption must be an explicit choice, not a wrap accident.'], approvalNote: APPROVAL_GATE_NOTE };
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const chunks: string[] = [];
    for (let i = 0; i < word.length; i += max) chunks.push(word.slice(i, i + max));
    for (const chunk of chunks) {
      if (!line) line = chunk;
      else if (line.length + 1 + chunk.length <= max) line = `${line} ${chunk}`;
      else { lines.push(line); line = chunk; }
    }
  }
  if (line) lines.push(line);
  const wrapped = lines.join('\n');
  const strip = (s: string) => s.replace(/\s+/g, '');
  if (strip(wrapped) !== strip(words.join(' ')))
    findings.push('Wrapped caption lost or altered characters vs source — do not render.');
  if (/[\u202A-\u202E\u2066-\u2069\u200B-\u200F\uFEFF]/.test(text))
    findings.push('Caption contains bidi/zero-width control characters — strip before render (spoofing/ordering risk).');
  return { verdict: findings.length ? 'block' : 'pass', wrapped, findings, approvalNote: APPROVAL_GATE_NOTE };
}

/** Validate ASS colour + timestamp inputs instead of silent substitution. */
export function auditAssPrimitives(input: {
  hex?: string;
  alphaHex?: string;
  startSec?: number;
  endSec?: number;
}): { verdict: 'pass' | 'block'; findings: string[] } {
  const findings: string[] = [];
  if (input.hex !== undefined && !/^#?[0-9a-f]{6}$/i.test(input.hex.trim()))
    findings.push(`Colour "${input.hex}" is not #rrggbb — assBuilder would silently substitute white; block instead.`);
  if (input.alphaHex !== undefined && !/^[0-9a-f]{2}$/i.test(input.alphaHex))
    findings.push(`Alpha "${input.alphaHex}" is not two hex digits — it would pass into invalid ASS.`);
  for (const [name, v] of [['startSec', input.startSec], ['endSec', input.endSec]] as const) {
    if (v !== undefined && !finiteNonNeg(v))
      findings.push(`${name} is ${String(v)} — formatAssTimestamp would silently emit 0:00:00.00; block instead.`);
  }
  if (finiteNonNeg(input.startSec) && finiteNonNeg(input.endSec) && (input.endSec as number) <= (input.startSec as number))
    findings.push('Caption end <= start — zero/negative-duration cue.');
  return { verdict: findings.length ? 'block' : 'pass', findings };
}

/** Contrast inputs must be real sRGB; ratio is bounded 1..21 by definition. */
export function auditContrastInputs(rgb: { r: number; g: number; b: number }, alpha?: number): { verdict: 'pass' | 'block'; findings: string[] } {
  const findings: string[] = [];
  for (const k of ['r', 'g', 'b'] as const) {
    const v = rgb?.[k];
    if (!Number.isFinite(v) || v < 0 || v > 255)
      findings.push(`Channel ${k}=${String(v)} outside 0..255 — contrast ratio would be impossible (>21 probed at 999).`);
  }
  if (alpha !== undefined && (!Number.isFinite(alpha) || alpha < 0 || alpha > 1))
    findings.push(`Alpha ${String(alpha)} outside 0..1 — compositing would produce NaN or over-range colour.`);
  return { verdict: findings.length ? 'block' : 'pass', findings };
}

/* ------------------------------------------------------------------ */
/* 4. Strict approval fingerprint                                      */
/* ------------------------------------------------------------------ */

// Batch27: strict fingerprint now lives at source in approvalIntegrity
// (v2 migration); re-exported here so batch26 callers/tests share one
// implementation — the dry copy's "__NaN__" string collision is gone.
export { auditFingerprintSafety, strictStableStringify } from './approvalIntegrity';
export type { FingerprintSafety } from './approvalIntegrity';

/* ------------------------------------------------------------------ */
/* 5. Self-duplicate catalogue audit                                   */
/* ------------------------------------------------------------------ */

/** Planning defaults, disclosed — not platform thresholds, not measured. */
export const SELF_DUP_THRESHOLDS = { blockJaccard: 0.85, warnJaccard: 0.6, shingleWords: 5 } as const;

export interface CatalogueReelLike { id: string; hook?: string; scriptText: string }

function shingles(text: string, n: number): Set<string> {
  const words = (text ?? '').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const out = new Set<string>();
  if (words.length && words.length < n) out.add(words.join(' '));
  for (let i = 0; i + n <= words.length; i++) out.add(words.slice(i, i + n).join(' '));
  return out;
}

export interface SelfDuplicateAudit {
  verdict: 'pass' | 'warn' | 'block';
  matches: Array<{ id: string; jaccard: number; sameHook: boolean }>;
  findings: string[];
  approvalNote: string;
}

/**
 * Is this draft a near-copy of the buyer's OWN earlier reel? Recycle
 * planning (24D) gates age/licence of a chosen repost and reference
 * copy-audit polices external sources; nothing compared a new draft
 * against the buyer's catalogue, where an accidental near-duplicate
 * wastes a post and reads as spam to returning viewers. 5-word
 * shingle Jaccard over script text; identical hook warns on its own.
 * Buyer-supplied catalogue only; nothing fetched.
 */
export function auditSelfDuplicate(input: {
  draft: CatalogueReelLike;
  catalogue: CatalogueReelLike[];
}): SelfDuplicateAudit {
  const findings: string[] = [];
  const draftShingles = shingles(input.draft?.scriptText ?? '', SELF_DUP_THRESHOLDS.shingleWords);
  if (!draftShingles.size)
    return { verdict: 'block', matches: [], findings: ['Draft script is empty/unmeasurable — duplicate check cannot pass on no text.'], approvalNote: APPROVAL_GATE_NOTE };
  const normHook = (s?: string) => (s ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
  const matches: SelfDuplicateAudit['matches'] = [];
  for (const prior of input.catalogue ?? []) {
    if (!prior || prior.id === input.draft.id) continue;
    const priorShingles = shingles(prior.scriptText ?? '', SELF_DUP_THRESHOLDS.shingleWords);
    if (!priorShingles.size) { findings.push(`Catalogue reel "${prior.id}" has no script text — excluded, not assumed distinct.`); continue; }
    let inter = 0;
    for (const s of draftShingles) if (priorShingles.has(s)) inter++;
    const jaccard = inter / (draftShingles.size + priorShingles.size - inter);
    const sameHook = !!normHook(input.draft.hook) && normHook(input.draft.hook) === normHook(prior.hook);
    if (jaccard >= SELF_DUP_THRESHOLDS.warnJaccard || sameHook)
      matches.push({ id: prior.id, jaccard: Math.round(jaccard * 1000) / 1000, sameHook });
  }
  matches.sort((a, b) => b.jaccard - a.jaccard);
  for (const m of matches)
    findings.push(`Draft overlaps own reel "${m.id}" at shingle Jaccard ${m.jaccard}${m.sameHook ? ' with identical hook' : ''} — ${m.jaccard >= SELF_DUP_THRESHOLDS.blockJaccard ? 'near-duplicate; materially re-edit or use the recycle planner deliberately' : 'high overlap; differentiate hook/payoff or merge into a series deliberately'}.`);
  const verdict = matches.some((m) => m.jaccard >= SELF_DUP_THRESHOLDS.blockJaccard)
    ? 'block' : matches.length || findings.length ? 'warn' : 'pass';
  return { verdict, matches, findings, approvalNote: APPROVAL_GATE_NOTE };
}
