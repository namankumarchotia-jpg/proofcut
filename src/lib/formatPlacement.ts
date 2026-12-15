/**
 * Format placement shared contract (15 Dec 2026): the six format
 * treatments, auto-selection by niche/goal keywords (same rules the
 * server splice uses — imported there so UI and server never drift),
 * and placement windows (opening / per-scene / scene range /
 * full reel). Caption reserve: spoken captions + subtitle occupy
 * y 880..1280 on 1080x1920 (caption centre 1020, subtitle centre
 * 1194, safe bottom 1248); format labels are repositioned/shrunk
 * out of that band server-side, never over spoken captions.
 */
export type FormatSeamId =
  | 'pip_zoom_photo' | 'diegetic_wall_text' | 'depth_transition'
  | 'manga_panel' | 'relight_pass' | 'sorted_bar_reveal';

export const FORMAT_SEAM_IDS: readonly FormatSeamId[] = [
  'pip_zoom_photo', 'diegetic_wall_text', 'depth_transition',
  'manga_panel', 'relight_pass', 'sorted_bar_reveal',
];

export const FORMAT_OPTIONS: ReadonlyArray<{
  id: FormatSeamId; label: string; needs: string; disclosure: string;
}> = [
  { id: 'sorted_bar_reveal', label: 'Sorted bars',
    needs: 'Your rows (label, value), source label and source date — figures are never invented.',
    disclosure: 'Bars + source/date burned above the caption band; licence not cleared.' },
  { id: 'manga_panel', label: 'Manga panels',
    needs: '2-6 of your own panel images from this reel\u2019s materials, declared buyer-owned.',
    disclosure: 'Licence-unknown art is blocked in agency mode; licence never cleared here.' },
  { id: 'pip_zoom_photo', label: 'PiP photo sequence',
    needs: '2-8 of your own photos from this reel\u2019s materials, declared buyer-owned.',
    disclosure: 'Flash-safe timing enforced; licence never cleared here.' },
  { id: 'diegetic_wall_text', label: 'Wall title',
    needs: 'Title text. Without a declared flat surface it uses the safe-zone fallback position.',
    disclosure: 'ASS rotation suggests perspective; not 3D tracking.' },
  { id: 'depth_transition', label: 'Depth transition',
    needs: 'Two scenes. Synthetic gradient depth maps, not estimated scene depth.',
    disclosure: 'Bounded 0.2-1.2s transition; plain fade fallback disclosed when depth is unavailable.' },
  { id: 'relight_pass', label: 'Relight pass',
    needs: 'A named style. Disclosure is required and shown to the approver.',
    disclosure: 'Grade + gradient overlay only; never alters identity; AI relight disclosed.' },
];

const AUTO_RULES: Array<{ re: RegExp; format: FormatSeamId }> = [
  { re: /data|chart|rank|compare|versus|\bvs\b|stat|benchmark/, format: 'sorted_bar_reveal' },
  { re: /anime|manga|comic|panel/, format: 'manga_panel' },
  { re: /photo|product|travel|portfolio|lookbook/, format: 'pip_zoom_photo' },
  { re: /wall|title card|brand|signage|storefront/, format: 'diegetic_wall_text' },
  { re: /transition|depth|parallax/, format: 'depth_transition' },
  { re: /film|cinematic|relight|lighting|mood/, format: 'relight_pass' },
];

/** Auto-selected format for niche/goal text, or null (never guessed). */
export function autoFormatForText(niche: string, goal: string): FormatSeamId | null {
  const hay = `${niche} ${goal}`.toLowerCase();
  for (const rule of AUTO_RULES) if (rule.re.test(hay)) return rule.format;
  return null;
}

export type FormatPlacementMode = 'opening' | 'scene' | 'range' | 'full_reel';

export interface FormatPlacement {
  mode: FormatPlacementMode;
  /** 0-based scene index for mode 'scene'. */
  sceneIndex?: number;
  /** 0-based inclusive range for mode 'range'. */
  startSceneIndex?: number;
  endSceneIndex?: number;
}

/** Reserved spoken-caption band on 1080x1920 (format labels stay out). */
export const CAPTION_RESERVE = { topY: 880, bottomY: 1280 } as const;

/** Builder cap per format segment; longer windows chunk (15 Dec). */
export const FORMAT_CHUNK_MAX_SEC = 30;

/**
 * Caption-band footage mode: split_reserve overlays only above
 * (y<880) and below (y>=1280) the spoken-caption band, leaving the
 * original footage in the band. full_frame_disclosed formats whose
 * key content is the whole frame (manga grid, depth transition)
 * overlay full-frame and disclose it; labels still stay out.
 */
export type FormatCaptionBandMode = 'split_reserve' | 'full_frame_disclosed';
export const FORMAT_CAPTION_BAND_MODE: Record<FormatSeamId, FormatCaptionBandMode> = {
  pip_zoom_photo: 'split_reserve',
  diegetic_wall_text: 'split_reserve',
  depth_transition: 'full_frame_disclosed',
  manga_panel: 'full_frame_disclosed',
  relight_pass: 'split_reserve',
  sorted_bar_reveal: 'split_reserve',
};

export interface FormatChunk {
  index: number; startOffsetSec: number; durationSec: number;
}

/**
 * Balanced frame-aligned chunks of a window, each <=30s, summing
 * exactly to the window (30fps grid) so boundaries are seamless.
 * Returns null on corrupt/unbounded input (fail closed).
 */
export function planFormatChunks(windowSec: number): FormatChunk[] | null {
  if (!Number.isFinite(windowSec) || windowSec <= 0 || windowSec > 3600) return null;
  const totalFrames = Math.round(windowSec * 30);
  if (totalFrames < 1) return null;
  const count = Math.max(1, Math.ceil(totalFrames / (FORMAT_CHUNK_MAX_SEC * 30)));
  const base = Math.floor(totalFrames / count);
  const extra = totalFrames - base * count;
  const chunks: FormatChunk[] = [];
  let cursorFrames = 0;
  for (let i = 0; i < count; i += 1) {
    const frames = base + (i < extra ? 1 : 0);
    chunks.push({
      index: i,
      startOffsetSec: Math.round((cursorFrames / 30) * 1000) / 1000,
      durationSec: Math.round((frames / 30) * 1000) / 1000,
    });
    cursorFrames += frames;
  }
  return chunks;
}

/**
 * Resolve a placement to a bounded [startSec, endSec) window from
 * scene durations. Returns null + reason when out of bounds —
 * placement is never silently clamped to a different window.
 */
export function resolveFormatPlacement(
  placement: FormatPlacement | undefined,
  sceneDurationsSec: readonly number[],
  totalDurationSec: number,
): { mode: FormatPlacementMode; startSec: number; endSec: number;
     startSceneIndex: number } | { error: string } {
  const mode = placement?.mode ?? 'opening';
  if (!Number.isFinite(totalDurationSec) || totalDurationSec <= 0
    || totalDurationSec > 3600) {
    return { error: 'Reel duration unmeasured/unbounded — format placement fails closed.' };
  }
  const starts: number[] = [];
  let cursor = 0;
  for (const d of sceneDurationsSec.slice(0, 200)) {
    if (!Number.isFinite(d) || d <= 0 || d > 3600) {
      return { error: 'Scene durations corrupt — format placement fails closed.' };
    }
    starts.push(cursor);
    cursor += d;
  }
  const sceneCount = starts.length;
  const idxOk = (v: unknown): v is number =>
    typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < sceneCount;
  switch (mode) {
    case 'opening':
      return { mode, startSec: 0, endSec: totalDurationSec, startSceneIndex: 0 };
    case 'full_reel':
      return { mode, startSec: 0, endSec: totalDurationSec, startSceneIndex: 0 };
    case 'scene': {
      if (!idxOk(placement?.sceneIndex)) {
        return { error: 'Format scene index is outside this reel — choose a scene that exists; nothing was encoded.' };
      }
      const i = placement.sceneIndex;
      return { mode, startSec: starts[i],
        endSec: starts[i] + sceneDurationsSec[i], startSceneIndex: i };
    }
    case 'range': {
      if (!idxOk(placement?.startSceneIndex) || !idxOk(placement?.endSceneIndex)
        || placement.endSceneIndex < placement.startSceneIndex) {
        return { error: 'Format scene range is outside this reel or reversed — fix the range; nothing was encoded.' };
      }
      const a = placement.startSceneIndex;
      const b = placement.endSceneIndex;
      return { mode, startSec: starts[a],
        endSec: starts[b] + sceneDurationsSec[b], startSceneIndex: a };
    }
    default:
      return { error: 'Unknown format placement mode — blocked, not substituted (withheld).' };
  }
}
