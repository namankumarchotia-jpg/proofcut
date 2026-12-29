/**
 * Scissors cutting the P-figure (v8, Shiv sketch image-0151bda3):
 * tall line stem, P-bowl at top, zigzag cut, base pivot seal.
 * Animation driven ONLY by real job stage; unknown = indeterminate.
 *
 * Batch50 (batch49 hunt #6 at source): visuals/assets are deep-frozen
 * at runtime and logoVisualForStage returns a copy, so no caller can
 * rewrite narration (e.g. to a forged approval line) for later
 * callers or push a traversal path into the asset list. The stage is
 * caller-DECLARED: a visual/artefact list proves no artefact exists.
 */
import type { ProcessStageId } from './processPanel';

export interface LogoStageVisual {
  stage: ProcessStageId;
  /** Scissors travel down the zigzag, px in 240x320 viewBox. */
  scissorsX: number;
  scissorsY: number;
  snipDeg: number;
  /** Bowl separation px; reassembles at draft. */
  splitPx: number;
  artefact: string;
  narration: string;
}

const LOGO_STAGE_VISUALS_RAW: LogoStageVisual[] = [
  { stage: 'queued', scissorsX: 0, scissorsY: -34, snipDeg: 4, splitPx: 0, artefact: 'Request in line', narration: 'Queued — scissors ready at the P.' },
  { stage: 'hook', scissorsX: -6, scissorsY: -22, snipDeg: 10, splitPx: 2, artefact: 'Hook card', narration: 'First snip — hook card appears.' },
  { stage: 'script', scissorsX: -12, scissorsY: -12, snipDeg: 12, splitPx: 4, artefact: 'Script lines', narration: 'Cutting the script into shape.' },
  { stage: 'scenes', scissorsX: -18, scissorsY: 0, snipDeg: 14, splitPx: 7, artefact: 'Scene frames', narration: 'Cutting scenes at the learned pace.' },
  { stage: 'visuals', scissorsX: -14, scissorsY: 12, snipDeg: 12, splitPx: 9, artefact: 'Visual tiles', narration: 'Matching visuals to each cut.' },
  { stage: 'captions', scissorsX: -8, scissorsY: 22, snipDeg: 10, splitPx: 11, artefact: 'Caption strip', narration: 'Timing captions along the cut.' },
  { stage: 'checks', scissorsX: -2, scissorsY: 30, snipDeg: 6, splitPx: 12, artefact: 'Check seal', narration: 'Checking every cut before approval.' },
  { stage: 'draft', scissorsX: 0, scissorsY: 0, snipDeg: 0, splitPx: 0, artefact: '9:16 draft', narration: 'P reassembled — draft ready for your approval.' },
];
export const LOGO_STAGE_VISUALS: readonly Readonly<LogoStageVisual>[] =
  Object.freeze(LOGO_STAGE_VISUALS_RAW.map((v) => Object.freeze(v)));

/** Copy of the declared stage's visual; unknown/garbage stage = null. */
export function logoVisualForStage(stage: ProcessStageId | null | undefined): LogoStageVisual | null {
  if (!stage) return null;
  const v = LOGO_STAGE_VISUALS.find((x) => x.stage === stage);
  return v ? { ...v } : null;
}

/**
 * Artefact names up to the caller-DECLARED stage. Declared only: this
 * proves no artefact exists and no draft is ready — callers must not
 * present it as measured progress. Prefer the honest name below.
 */
export function artefactsReachedDeclared(stage: ProcessStageId | null | undefined): string[] {
  const idx = LOGO_STAGE_VISUALS.findIndex((x) => x.stage === stage);
  if (idx < 0) return [];
  return LOGO_STAGE_VISUALS.slice(0, idx + 1).map((x) => x.artefact);
}

/** @deprecated Declared-stage only; see artefactsReachedDeclared. */
export function artefactsReached(stage: ProcessStageId | null | undefined): string[] {
  return artefactsReachedDeclared(stage);
}

export const LOGO_ASSETS = Object.freeze([
  'brand/proofcut-logo-primary.svg',
  'brand/proofcut-logo-primary-transparent.svg',
  'brand/proofcut-logo-dark.svg',
  'brand/proofcut-mark-primary.svg',
  'brand/proofcut-mark-dark.svg',
  'brand/proofcut-mark-mono-ink.svg',
  'brand/proofcut-mark-mono-cream.svg',
  'brand/proofcut-app-icon.svg',
  'brand/favicon.svg',
] as const);
