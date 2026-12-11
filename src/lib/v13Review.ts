/**
 * V13 fixes (Figma frames 31:22/31:63/31:104/31:138/31:169):
 * one licence wording everywhere, measured XOR hypothesis (never
 * both), provider+cost shown before a run, watched-90% approval
 * gate in Agency mode, and the Review & Quick-Repair receipt.
 * Pure logic only — no invented metrics, costs or providers.
 */
import type { ProofCutMode } from './personalMode';

export type LicenceState = 'recorded' | 'check' | 'unknown';

/** Single licence wording used on Home, Create, Approval and Review. */
export function licenceLabel(state: LicenceState): string {
  if (state === 'recorded') return 'Licence: recorded';
  if (state === 'check') return 'Licence: CHECK';
  return 'Licence: unknown — CHECK';
}

export function licenceStateFrom(raw?: string | null): LicenceState {
  const s = (raw ?? '').trim().toLowerCase();
  if (!s || s.includes('unknown') || s.includes('unverified')) return 'unknown';
  if (s.includes('check') || s.includes('verify')) return 'check';
  return 'recorded';
}

export interface EvidenceChip { kind: 'measured' | 'hypothesis'; label: string }

/**
 * Measured and hypothesis are mutually exclusive (V13 Create fix):
 * a measured style shows n=, a Trendsetter/no-style pick shows the
 * hypothesis stamp — never both chips on the same card.
 */
export function evidenceChip(input: { sampleSize?: number | null; hypothesis?: boolean }): EvidenceChip {
  const n = input.sampleSize ?? null;
  if (n != null && n >= 1 && !input.hypothesis) {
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
export function preRunCost(input: {
  provider?: string | null;
  estimatedUsd?: number | null;
  capUsd?: number | null;
}): PreRunCost {
  const provider = (input.provider ?? '').trim();
  const est = input.estimatedUsd;
  const cap = input.capUsd;
  return {
    providerLabel: provider ? `Provider: ${provider} (free seat first)` : 'Provider: free seat first — exact seat shown while running',
    estimateLabel:
      est == null ? 'Estimated cost: shown before spend; free seats ₹0.00'
      : est === 0 ? 'Estimated cost: ₹0.00 (free seat)'
      : `Estimated cost: $${est.toFixed(4)}`,
    capLabel: cap != null && cap > 0 ? `Spend cap: $${cap.toFixed(2)} — run stops before overspending` : 'Spend cap: set in Settings — run stops before overspending',
  };
}

/** Agency: approve unlocks after watching ≥90% (V13 Approval). Personal: optional. */
export function watchedGate(input: { mode: ProofCutMode; watchedSec: number; durationSec: number }): {
  ok: boolean; label: string;
} {
  if (input.mode === 'personal') return { ok: true, label: 'Personal mode — approval optional, watch as much as you like' };
  const dur = Math.max(0, input.durationSec);
  if (dur === 0) return { ok: false, label: 'Watch the preview before approving (duration not recorded yet)' };
  const pct = Math.min(100, Math.round((Math.max(0, input.watchedSec) / dur) * 100));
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
  const items: QuickRepairItem[] = [];
  if (signals.hookWeak) items.push({ id: 'hook', label: 'Fix hook', detail: 'Rewrite hook ≤9 words with topic keywords' });
  if (signals.captionsOverflow) items.push({ id: 'captions', label: 'Reflow captions', detail: 'Keep captions inside the safe zone' });
  if ((signals.silenceSec ?? 0) > 0.5) items.push({ id: 'silence', label: 'Trim silence', detail: `${signals.silenceSec!.toFixed(1)}s of silence detected` });
  if (signals.loudnessLufs != null && (signals.loudnessLufs < -16 || signals.loudnessLufs > -14)) {
    items.push({ id: 'loudness', label: 'Loudness to ~−14 LUFS', detail: `Measured ${signals.loudnessLufs.toFixed(1)} LUFS` });
  }
  if (signals.licence && signals.licence !== 'recorded') {
    items.push({ id: 'licence', label: licenceLabel(signals.licence), detail: 'Record licence or attest before commercial export' });
  }
  return items;
}

export interface ReceiptRow { label: string; value: string }

/** Receipt rows: only recorded values; missing stays "not recorded". */
export function receiptRows(input: {
  provider?: string | null; costUsd?: number | null; stagesDone?: number; stagesTotal?: number;
  repairs?: string[]; sampleSize?: number | null; licence?: LicenceState;
}): ReceiptRow[] {
  return [
    { label: 'Provider', value: input.provider?.trim() || 'not recorded' },
    { label: 'Cost', value: input.costUsd == null ? 'not recorded' : input.costUsd === 0 ? '₹0.00 (free seat)' : `$${input.costUsd.toFixed(4)}` },
    { label: 'Stages', value: input.stagesTotal ? `${input.stagesDone ?? 0}/${input.stagesTotal} done` : 'not recorded' },
    { label: 'Repairs', value: input.repairs?.length ? input.repairs.join(' · ') : 'none recorded' },
    { label: 'Evidence', value: evidenceChip({ sampleSize: input.sampleSize }).label },
    { label: 'Licence', value: licenceLabel(input.licence ?? 'unknown') },
  ];
}

/** Personal Home cards (V13 frame 31:138). */
export const PERSONAL_CARDS = [
  { title: 'Everything testable', detail: 'Generation, upload, editing, export, agency flow — no hard gates.' },
  { title: 'Warnings stay honest', detail: 'Licence / lint / critique shown as warnings with attestation record.' },
  { title: 'Later: commercial build', detail: 'After testing all aspects: auth, rights enforcement, pricing, licence, pilot.' },
] as const;
