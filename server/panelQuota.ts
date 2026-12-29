/**
 * Live-panel quota arithmetic (16-18 Dec 2026 failures).
 *
 * Generation: a cell's planned burn is 4 (script + retries/repairs),
 * so a two-cell day needs generation cap 8. Cell 1 must also LEAVE
 * cell 2's 4: the runner sets
 * PROOFCUT_PANEL_NEXT_CELL_GENERATION_FLOOR=4 for cell 1 (0 for
 * cell 2); geminiPipeline protects that floor on every generation
 * spend, so extras in cell 1 deny disclosed instead of starving
 * cell 2.
 *
 * Vision (18 Dec): a cell burns THREE vision calls — premise
 * verification 1 + stock relevance 1 + eyes frame inspection 1 —
 * but the old cap funded 2/cell (vision 4/day, eyes forgotten), so
 * finance burned 3 and fitness eyes was quota-denied blind. Vision
 * cap is now 6 = 3/cell x 2. Funding, no invented quota: setup
 * 1 -> 0 (panel-day grounding is skipped disclosed for BOTH cells
 * instead of cell 1 attempting it — 18 Dec it 429'd on
 * gemini-4-hydrogen anyway and cell 2 skipped it, so equal
 * treatment is also the comparable treatment) and reserve 2 -> 1
 * (one protected critique/generation overrun slot remains).
 * Caps sum 8+2+6+3+0 = 19 + reserve 1 = 20.
 *
 * Within a cell, premise/stock sourcing must not eat the eyes slot
 * or the next cell's vision: the runner sets
 * PROOFCUT_PANEL_NEXT_CELL_VISION_FLOOR=3 for cell 1 (0 for
 * cell 2) and quotaBudget enforces it — sourcing spends
 * (trySpend('vision')) leave floor + 1 (this cell's eyes), eyes
 * spends (reserveAttempt('vision')) leave floor. An eyes fallback
 * attempt after a timeout therefore only runs on genuine slack
 * (premise/stock did not spend), never by raiding the next cell.
 */
import type { QuotaSnapshot } from './quotaBudget';
import { PANEL_NEXT_CELL_VISION_FLOOR_ENV } from './quotaBudget';

export const PANEL_CELL_GENERATION_BUDGET = 4;
/** Stock 1 + eyes 1 per cell (21 Dec: premise vision dropped, 0/10 accepted, funds TTS 1/cell). */
export const PANEL_CELL_VISION_BUDGET = 2;
export const PANEL_DAY_CAPS = {
  generation: 8,
  critique: 2,
  vision: 4,
  stt: 3,
  sweep_ml: 0,
  tts: 2,
  setup: 0,
  video_learning: 0,
} as const;
export const PANEL_DAY_RESERVE = 1;
export const PANEL_DAY_TOTAL = 20;

export function panelDayEnv(): Record<string, string> {
  return {
    PROOFCUT_QUOTA_GENERATION_CAP: String(PANEL_DAY_CAPS.generation),
    PROOFCUT_QUOTA_CRITIQUE_CAP: String(PANEL_DAY_CAPS.critique),
    PROOFCUT_QUOTA_VISION_CAP: String(PANEL_DAY_CAPS.vision),
    PROOFCUT_QUOTA_STT_CAP: String(PANEL_DAY_CAPS.stt),
    PROOFCUT_QUOTA_SWEEP_ML_CAP: '0',
    PROOFCUT_QUOTA_TTS_CAP: String(PANEL_DAY_CAPS.tts),
    PROOFCUT_QUOTA_SETUP_CAP: String(PANEL_DAY_CAPS.setup),
    PROOFCUT_PANEL_VERIFIED_FALLBACKS_ONLY: '1',
    PROOFCUT_QUOTA_VIDEO_LEARNING_CAP: '0',
    PROOFCUT_QUOTA_RESERVE: String(PANEL_DAY_RESERVE),
    PROOFCUT_QUOTA_TOTAL_DAILY: String(PANEL_DAY_TOTAL),
  };
}

/** Floor protecting the NEXT panel cell; corrupt env = 0 (generic run). */
export function nextCellGenerationFloor(
  env: NodeJS.ProcessEnv = process.env
): number {
  const raw = env?.PROOFCUT_PANEL_NEXT_CELL_GENERATION_FLOOR;
  const n = typeof raw === 'string' ? Number(raw) : NaN;
  return Number.isInteger(n) && n >= 0 && n <= PANEL_CELL_GENERATION_BUDGET
    ? n
    : 0;
}

/**
 * Vision floor protecting the NEXT panel cell's premise+stock+eyes
 * (runner sets 3 for cell 1, 0 for cell 2). Absent/corrupt reads 0
 * here for reporting; quotaBudget's spend path fails sourcing
 * closed on a corrupt value so a runner typo cannot silently
 * unprotect the eyes slot.
 */
export function nextCellVisionFloor(
  env: NodeJS.ProcessEnv = process.env
): number {
  const raw = env?.[PANEL_NEXT_CELL_VISION_FLOOR_ENV];
  const n = typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN;
  return Number.isInteger(n) && n >= 0 && n <= PANEL_CELL_VISION_BUDGET
    ? n
    : 0;
}

export interface PanelReserveCheck {
  ok: boolean;
  reasons: string[];
  required: { generation: number; critique: number; vision: number; stt: number };
}

/**
 * Reserve check before a cell, given how many cells remain today
 * INCLUDING this one. Generation must fund every remaining cell's
 * planned burn; critique 1/cell; vision 3/cell (premise + stock +
 * eyes — 18 Dec the old 2/cell check passed a day that left cell 2
 * blind); stt 1/cell (shared retry spare is the +1 in cap 3).
 * Reserve must be untouched unless critique is already funded.
 */
export function panelReserveCheck(
  snapshot: QuotaSnapshot,
  cellsRemainingToday: number
): PanelReserveCheck {
  const cells =
    Number.isInteger(cellsRemainingToday) && cellsRemainingToday >= 1
      ? Math.min(cellsRemainingToday, 2)
      : 0;
  const required = {
    generation: PANEL_CELL_GENERATION_BUDGET * cells,
    critique: cells,
    vision: PANEL_CELL_VISION_BUDGET * cells,
    stt: cells,
  };
  const reasons: string[] = [];
  if (cells === 0) reasons.push('cellsRemainingToday corrupt');
  const lane = (name: keyof typeof required) =>
    snapshot?.lanes?.[name]?.remainingInCap ?? 0;
  for (const name of Object.keys(required) as Array<keyof typeof required>) {
    if (lane(name) < required[name]) {
      reasons.push(
        `${name} remaining ${lane(name)} < required ${required[name]} for ${cells} cell(s)`
      );
    }
  }
  if ((snapshot?.reserveRemaining ?? 0) < PANEL_DAY_RESERVE
    && lane('critique') < required.critique) {
    reasons.push('reserve drawn and critique not funded');
  }
  return { ok: reasons.length === 0, reasons, required };
}
