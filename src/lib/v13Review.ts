/**
 * V13 fixes (Figma frames 31:22/31:63/31:104/31:138/31:169):
 * one licence wording everywhere, measured XOR hypothesis (never
 * both), provider+cost shown before a run, watched-90% approval
 * gate in Agency mode, and the Review & Quick-Repair receipt.
 * Pure logic only — no invented metrics, costs or providers.
 *
 * Batch 65 (batch64 hunt #3): guarantee/clearance/CC-BY-NC no
 * longer read as licence 'recorded'; evidence n, money, stages
 * and watch time are bounded finite values; provider/repair
 * text is screened before echo; nothing throws on null/corrupt.
 */
import type { ProofCutMode } from './personalMode';
import { hasHardLicenceRestriction } from './licenceRules';
import {
  ownerClearanceClaimHit, ownerDigitPhoneHit,
  ownerGuaranteeClaimHit, ownerInjectionClaimHit,
  ownerSecretTokenLabelHit, ownerSpelledPhoneHit,
} from './ownerTextFold';

export type LicenceState = 'recorded' | 'check' | 'unknown';

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const INVISIBLE =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const sensitiveHit = (text: string): boolean =>
  /[\w.+-]+@[\w-]+\.[\w.]+/.test(text)
  || (text.match(/\d[\d .-]{7,}\d/g) ?? [])
    .some((run) => run.replace(/\D/g, '').length >= 9)
  || /\b(otp|cvv|password|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text)
  || /\b(bearer\s+\S+|sk-[A-Za-z0-9]{8,})/i.test(text);
// Batch 119 owner fix (batch118 hunt #2): belt
// claimHit/sensitiveHit with the ownerTextFold/proofCard
// screen — secret/token label+code incl. squashed/leet
// forms (secret_hunter2, s3cret, tokenabc123), guaranteeing,
// leet clearance (cl34red), disregard/forget/override
// injection, spelled phone and digit-script phone — so such
// provider/repair text withholds generic in preRunCost and
// receiptRows, never echoed. Bare secret/token noun prose
// and clean CC-BY 4.0 stay verbatim, never cleared.
const ownerBeltHit = (text: string): boolean =>
  ownerSecretTokenLabelHit(text) || ownerSpelledPhoneHit(text)
  || ownerDigitPhoneHit(text) || ownerGuaranteeClaimHit(text)
  || ownerInjectionClaimHit(text) || ownerClearanceClaimHit(text);
// Pre-belt claim screen, kept distinct so licenceStateFrom
// can keep its batch65 read (plain guarantee/clearance claim
// is not a licence: 'unknown') while screened text only the
// belt catches reads 'check', never 'recorded'.
const legacyClaimHit = (text: string): boolean =>
  INVISIBLE.test(text) || sensitiveHit(text)
  || /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i.test(text)
  || /\bguarantee[ds]?\b/i.test(text)
  || /\b((?:all )?rights(?: are)?[- ]cleared|cleared for (?:commercial|use)|fully cleared|licen[cs]e cleared|clearance (?:granted|confirmed|obtained|complete))\b/i.test(text);
const claimHit = (text: string): boolean =>
  legacyClaimHit(text) || ownerBeltHit(text);
const cleanText = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max
  && !/[\r\n]/.test(v) && !claimHit(v);
const intIn = (v: unknown, lo: number, hi: number): v is number =>
  Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
const finiteIn = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const validLicenceState = (v: unknown): LicenceState =>
  v === 'recorded' || v === 'check' || v === 'unknown' ? v : 'unknown';

/** Single licence wording used on Home, Create, Approval and Review. */
export function licenceLabel(state: LicenceState): string {
  if (state === 'recorded') return 'Licence: recorded';
  if (state === 'check') return 'Licence: CHECK';
  return 'Licence: unknown — CHECK';
}

export function licenceStateFrom(raw?: string | null): LicenceState {
  // Batch 65: a guarantee/clearance claim is not a licence
  // (unknown); a restrictive label (CC-BY-NC/ND, editorial,
  // personal-use-only…) is recorded-but-check, never 'recorded'
  // clean. Corrupt/non-string input is unknown, never a throw.
  // Batch 119: screened licence text (secret/token label+code,
  // guaranteeing, cl34red, disregard/forget/override, spelled/
  // digit-script phone) reads 'check', never 'recorded'; clean
  // CC-BY 4.0 still reads 'recorded' verbatim, never cleared.
  try {
    if (typeof raw === 'string' && raw.trim().length > 0
      && raw.length <= 1000 && !/[\r\n]/.test(raw)
      && !/unknown|unverified/i.test(raw)
      && !legacyClaimHit(raw) && ownerBeltHit(raw)) return 'check';
  } catch {
    return 'unknown';
  }
  if (!cleanText(raw, 1000)) return 'unknown';
  const s = raw.trim().toLowerCase();
  if (s.includes('unknown') || s.includes('unverified')) return 'unknown';
  if (s.includes('check') || s.includes('verify')) return 'check';
  if (hasHardLicenceRestriction(raw)) return 'check';
  return 'recorded';
}

export interface EvidenceChip { kind: 'measured' | 'hypothesis'; label: string }

/**
 * Measured and hypothesis are mutually exclusive (V13 Create fix):
 * a measured style shows n=, a Trendsetter/no-style pick shows the
 * hypothesis stamp — never both chips on the same card.
 */
export function evidenceChip(input: { sampleSize?: number | null; hypothesis?: boolean }): EvidenceChip {
  const n = isRec(input) ? input.sampleSize : null;
  if (intIn(n, 1, 100_000) && !(isRec(input) && input.hypothesis)) {
    return { kind: 'measured', label: n === 1 ? 'Measured · n=1 (one video)' : `Measured · n=${n}` };
  }
  return { kind: 'hypothesis', label: 'HYPOTHESIS — NOT MEASURED' };
}

export interface PreRunCost {
  providerLabel: string;
  estimateLabel: string;
  capLabel: string;
}

/** Provider + estimate + cap shown BEFORE generating (V13 Create). */
function preRunCostInner(input: {
  provider?: string | null;
  estimatedUsd?: number | null;
  capUsd?: number | null;
}): PreRunCost {
  const rec: Record<string, unknown> = isRec(input) ? input : {};
  const provider = cleanText(rec.provider, 200) ? rec.provider.trim() : '';
  const est = rec.estimatedUsd;
  const cap = rec.capUsd;
  return {
    providerLabel: provider ? `Provider: ${provider} (free seat first)` : 'Provider: free seat first — exact seat shown while running',
    estimateLabel:
      est == null ? 'Estimated cost: shown before spend; free seats ₹0.00'
      : !finiteIn(est, 0, 10_000) ? 'Estimated cost: unmeasured — shown before spend; free seats ₹0.00'
      : est === 0 ? 'Estimated cost: ₹0.00 (free seat)'
      : `Estimated cost: $${est.toFixed(4)}`,
    capLabel: finiteIn(cap, 0.01, 100_000)
      ? `Spend cap: $${cap.toFixed(2)} — run stops before overspending`
      : 'Spend cap: set in Settings — run stops before overspending',
  };
}

export function preRunCost(input: {
  provider?: string | null;
  estimatedUsd?: number | null;
  capUsd?: number | null;
}): PreRunCost {
  // Batch 119: throwing provider/cost getters fail closed to
  // the generic unmeasured labels, never escape or echo.
  try {
    return preRunCostInner(input);
  } catch {
    return {
      providerLabel: 'Provider: free seat first — exact seat shown while running',
      estimateLabel: 'Estimated cost: unmeasured — shown before spend; free seats ₹0.00',
      capLabel: 'Spend cap: set in Settings — run stops before overspending',
    };
  }
}

/** Agency: approve unlocks after watching ≥90% (V13 Approval). Personal: optional. */
export function watchedGate(input: { mode: ProofCutMode; watchedSec: number; durationSec: number }): {
  ok: boolean; label: string;
} {
  const rec: Record<string, unknown> = isRec(input) ? input : {};
  if (rec.mode === 'personal') {
    return { ok: true, label: 'Personal mode — approval optional, watch as much as you like' };
  }
  // Batch 65: exact 'personal' only is lenient; garbage mode is
  // agency-strict, and NaN/over-duration watch time is unmeasured
  // (never unlocks, never labels NaN%).
  if (!finiteIn(rec.durationSec, 0.1, 86_400)
    || !finiteIn(rec.watchedSec, 0, rec.durationSec)) {
    return { ok: false, label: 'Watch the preview before approving (watch time unmeasured)' };
  }
  const pct = Math.min(100, Math.round((rec.watchedSec / rec.durationSec) * 100));
  return pct >= 90
    ? { ok: true, label: `Watched ${pct}% — approve unlocked` }
    : { ok: false, label: `Watched ${pct}% — watch to 90% to unlock approve` };
}

export interface QuickRepairItem { id: string; label: string; detail: string }

/** Quick-repair menu from real signals only; empty signals = honest empty. */
export function quickRepairPlan(signals: {
  hookWeak?: boolean; captionsOverflow?: boolean; silenceSec?: number;
  loudnessLufs?: number | null; licence?: LicenceState;
}): QuickRepairItem[] {
  const rec: Record<string, unknown> = isRec(signals) ? signals : {};
  const items: QuickRepairItem[] = [];
  if (rec.hookWeak === true) items.push({ id: 'hook', label: 'Fix hook', detail: 'Rewrite hook ≤9 words with topic keywords' });
  if (rec.captionsOverflow === true) items.push({ id: 'captions', label: 'Reflow captions', detail: 'Keep captions inside the safe zone' });
  if (finiteIn(rec.silenceSec, 0, 3600) && rec.silenceSec > 0.5) {
    items.push({ id: 'silence', label: 'Trim silence', detail: `${rec.silenceSec.toFixed(1)}s of silence detected` });
  }
  if (finiteIn(rec.loudnessLufs, -80, 0)
    && (rec.loudnessLufs < -16 || rec.loudnessLufs > -14)) {
    items.push({ id: 'loudness', label: 'Loudness to ~−14 LUFS', detail: `Measured ${rec.loudnessLufs.toFixed(1)} LUFS` });
  }
  const licence = rec.licence === undefined ? undefined : validLicenceState(rec.licence);
  if (licence && licence !== 'recorded') {
    items.push({ id: 'licence', label: licenceLabel(licence), detail: 'Record licence or attest before commercial export' });
  }
  return items;
}

export interface ReceiptRow { label: string; value: string }

/** Receipt rows: only recorded values; missing stays "not recorded". */
function receiptRowsInner(input: {
  provider?: string | null; costUsd?: number | null; stagesDone?: number; stagesTotal?: number;
  repairs?: string[]; sampleSize?: number | null; licence?: LicenceState;
}): ReceiptRow[] {
  const rec: Record<string, unknown> = isRec(input) ? input : {};
  const provider = rec.provider == null || rec.provider === ''
    ? 'not recorded'
    : cleanText(rec.provider, 200) ? rec.provider.trim()
    : 'withheld (sensitive/corrupt text — not echoed)';
  const repairs = Array.isArray(rec.repairs)
    ? rec.repairs.slice(0, 50).map((r) => (cleanText(r, 300)
      ? r.trim() : 'repair withheld (sensitive/corrupt text)'))
    : [];
  const stages = intIn(rec.stagesTotal, 1, 1000)
    && intIn(rec.stagesDone ?? 0, 0, rec.stagesTotal)
    ? `${rec.stagesDone ?? 0}/${rec.stagesTotal} done`
    : 'not recorded';
  return [
    { label: 'Provider', value: provider },
    {
      label: 'Cost',
      value: rec.costUsd == null ? 'not recorded'
        : !finiteIn(rec.costUsd, 0, 10_000) ? 'not recorded (unmeasured)'
        : rec.costUsd === 0 ? '₹0.00 (free seat)' : `$${rec.costUsd.toFixed(4)}`,
    },
    { label: 'Stages', value: stages },
    { label: 'Repairs', value: repairs.length ? repairs.join(' · ') : 'none recorded' },
    { label: 'Evidence', value: evidenceChip({ sampleSize: rec.sampleSize as number | null }).label },
    { label: 'Licence', value: licenceLabel(validLicenceState(rec.licence)) },
  ];
}

export function receiptRows(input: {
  provider?: string | null; costUsd?: number | null; stagesDone?: number; stagesTotal?: number;
  repairs?: string[]; sampleSize?: number | null; licence?: LicenceState;
}): ReceiptRow[] {
  // Batch 119: throwing provider/repairs getters fail closed
  // to generic not-recorded rows, never escape or echo.
  try {
    return receiptRowsInner(input);
  } catch {
    return [
      { label: 'Provider', value: 'withheld (sensitive/corrupt text — not echoed)' },
      { label: 'Cost', value: 'not recorded (unmeasured)' },
      { label: 'Stages', value: 'not recorded' },
      { label: 'Repairs', value: 'repair withheld (sensitive/corrupt text)' },
      { label: 'Evidence', value: 'HYPOTHESIS — NOT MEASURED' },
      { label: 'Licence', value: licenceLabel('unknown') },
    ];
  }
}

/** Personal Home cards (V13 frame 31:138). */
// Batch 65: deep-frozen (as const alone stayed runtime-mutable).
export const PERSONAL_CARDS = Object.freeze([
  { title: 'Everything testable', detail: 'Generation, upload, editing, export, agency flow — no hard gates.' },
  { title: 'Warnings stay honest', detail: 'Licence / lint / critique shown as warnings with attestation record.' },
  { title: 'Later: commercial build', detail: 'After testing all aspects: auth, rights enforcement, pricing, licence, pilot.' },
].map((c) => Object.freeze(c)) as readonly { title: string; detail: string }[]);
