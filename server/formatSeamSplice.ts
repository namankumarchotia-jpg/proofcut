/**
 * Format-seam splice into serverRender (15 Dec 2026).
 *
 * The six format builders in formatRenderSeams.ts were proven
 * synthetic but had no pipeline caller. This module is the caller
 * logic serverRender uses:
 * - Selection: user override > format-plan format > auto by
 *   niche/goal keywords. No match = no format (disclosed), never a
 *   guessed treatment. Invalid override/plan format blocks.
 * - Approval gate: a supplied format request splices ONLY with
 *   approved === true (human approved applying the treatment;
 *   publish approval stays with the existing delivery gate).
 *   Unapproved supplied request blocks the render (409 shape via
 *   throw in serverRender) instead of silently rendering without
 *   the requested format.
 * - Plan fail blocks: builder issues with severity 'fail' block;
 *   screened/injection/getter input fails closed, never echoed.
 * - Graph: builder self-check (verifyFormatSeamGraph whole-graph
 *   allowlist) is retained and re-run here before any label
 *   remapping. Remapping is label substitution only: seam inputs
 *   [i:v] -> pipeline input indices, internal labels prefixed
 *   fmt_, [vout] -> [vfmtout]. No other graph text changes.
 * - ASS: builder ASS document is returned for serverRender to
 *   write to its temp dir and splice as a second ass filter with
 *   the same path escaping as captions. Burned text never enters
 *   the filtergraph.
 * - Placement: the format clip overlays the opening window
 *   [0, durationSec) full-frame before caption burn, so total
 *   duration, voice sync and caption timing are unchanged.
 * Licence notes carried verbatim, never cleared. Nothing here
 * publishes or calls a provider.
 */
import { createHash } from 'crypto';
import {
  buildPipZoomPhotoSeam, buildDiegeticWallTextSeam,
  buildDepthTransitionSeam, buildMangaPanelSeam, buildRelightSeam,
  buildSortedBarSeam, verifyFormatSeamGraph,
  type FormatSeamId, type FormatSeamResult, type FormatBeatPacingPlan,
} from './formatRenderSeams';
import { savedIgTextWithheld } from '../src/lib/savedInstagramIntegration20261215';
import {
  autoFormatForText, resolveFormatPlacement, CAPTION_RESERVE,
  FORMAT_SEAM_IDS, FORMAT_CAPTION_BAND_MODE, planFormatChunks,
  type FormatPlacement, type FormatPlacementMode,
  type FormatCaptionBandMode, type FormatChunk,
} from '../src/lib/formatPlacement';

export { FORMAT_SEAM_IDS };
export type { FormatPlacement, FormatPlacementMode };

export interface FormatSeamRequest {
  /** Human approved applying this format treatment. Literal true only. */
  approved?: boolean;
  niche?: string;
  goal?: string;
  /** User-chosen format; preserved over plan/auto selection. */
  userOverrideFormat?: string;
  /** Format plan: { format?, ...builder fields }. */
  formatPlan?: Record<string, unknown>;
  /** Workspace material ids for multi-input formats (pip/manga). */
  assetIds?: string[];
  /** Per-asset picker declarations, same order as assetIds. */
  assetDeclarations?: Array<{
    id: string; buyerOwned: boolean; licence?: string;
  }>;
  /** Placement window: opening (default) / scene / range / full_reel. */
  placement?: FormatPlacement;
}

export interface FormatSeamSplicePlan {
  applied: boolean;
  format: FormatSeamId | null;
  selectionSource: 'user_override' | 'format_plan' | 'auto' | 'none';
  humanApprovalRequired: true;
  publishes: false;
  providerCalls: 0;
  licenceCleared: false;
  licenceNote: string;
  durationSec: number;
  /** Placement window on the reel timeline [startSec, endSec). */
  placementMode: FormatPlacementMode;
  startSec: number;
  endSec: number;
  /** Scene the placement starts at (input scene for wall/relight/depth). */
  startSceneIndex: number;
  inputCount: number;
  /** Chunked segments (each <=30s) covering durationSec seamlessly. */
  chunks: FormatChunk[];
  /** Caption-band footage mode for the overlay splice. */
  captionBandMode: FormatCaptionBandMode;
  /** Global beat pacing plan (pip/manga/bars); null otherwise. */
  pacingPlan: FormatBeatPacingPlan | null;
  /** Validated per-asset declarations (pip/manga picker). */
  assetDeclarations: Array<{ id: string; buyerOwned: boolean; licence: string }>;
  /** Remapped graph ending [vfmtout]; null when not applied/blocked. */
  filterGraph: string | null;
  assDocument: string | null;
  /** Short hash binding format+graph+ass into the plan fingerprint. */
  fingerprint: string;
  disclosures: string[];
  blocks: string[];
}

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
function snap(src: unknown, keys: readonly string[]): Record<string, unknown> | null {
  try {
    if (!isRec(src)) return null;
    const out: Record<string, unknown> = {};
    for (const k of keys) out[k] = src[k];
    return out;
  } catch { return null; }
}
const cleanSelText = (v: unknown, max: number): string | null =>
  v === undefined || v === null ? ''
    : typeof v === 'string' && v.length <= max && !savedIgTextWithheld(v)
      ? v : null;


export function selectFormatSeam(input: unknown): {
  format: FormatSeamId | null;
  source: FormatSeamSplicePlan['selectionSource'];
  blocks: string[];
} {
  const s = snap(input, ['niche', 'goal', 'userOverrideFormat', 'formatPlan']);
  if (!s) return { format: null, source: 'none', blocks: ['Format request corrupt/unbounded — fail closed (withheld).'] };
  const blocks: string[] = [];
  const valid = (v: unknown): v is FormatSeamId =>
    typeof v === 'string' && (FORMAT_SEAM_IDS as readonly string[]).includes(v);
  if (s.userOverrideFormat !== undefined && s.userOverrideFormat !== null
    && s.userOverrideFormat !== '') {
    if (valid(s.userOverrideFormat)) {
      return { format: s.userOverrideFormat, source: 'user_override', blocks };
    }
    blocks.push('User format override is not a known format — blocked, not substituted (withheld).');
    return { format: null, source: 'none', blocks };
  }
  const plan = snap(s.formatPlan, ['format']);
  if (plan && plan.format !== undefined && plan.format !== null && plan.format !== '') {
    if (valid(plan.format)) return { format: plan.format, source: 'format_plan', blocks };
    blocks.push('Format-plan format is not a known format — blocked, not substituted (withheld).');
    return { format: null, source: 'none', blocks };
  }
  const niche = cleanSelText(s.niche, 200);
  const goal = cleanSelText(s.goal, 400);
  if (niche === null || goal === null) {
    blocks.push('Niche/goal withheld — sensitive/guarantee/corrupt text never steers format selection; rewrite it.');
    return { format: null, source: 'none', blocks };
  }
  const auto = autoFormatForText(niche, goal);
  if (auto) return { format: auto, source: 'auto', blocks };
  return { format: null, source: 'none', blocks };
}

const BUILDERS: Record<FormatSeamId, (input: unknown) => FormatSeamResult> = {
  pip_zoom_photo: buildPipZoomPhotoSeam,
  diegetic_wall_text: buildDiegeticWallTextSeam,
  depth_transition: buildDepthTransitionSeam,
  manga_panel: buildMangaPanelSeam,
  relight_pass: buildRelightSeam,
  sorted_bar_reveal: buildSortedBarSeam,
};

/** Label-only remap of a verified seam graph into pipeline labels. */
export function remapFormatSeamGraph(graph: string, inputOffset: number): string {
  if (!Number.isInteger(inputOffset) || inputOffset < 0 || inputOffset > 1000) {
    throw new Error('Format seam input offset corrupt (withheld)');
  }
  return graph.replace(/\[(\d+):v\]|\[([a-z][a-z0-9_]*)\]/g,
    (_m, idx: string | undefined, label: string | undefined) =>
      idx !== undefined ? `[${inputOffset + Number(idx)}:v]`
        : label === 'vout' ? '[vfmtout]' : `[fmt_${label}]`);
}

/** ASS timestamp h:mm:ss.cc -> seconds, or null. */
function assTimeToSec(v: string): number | null {
  const m = /^(\d+):(\d{2}):(\d{2})\.(\d{2})$/.exec(v);
  if (!m) return null;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3])
    + Number(m[4]) / 100;
}
function secToAssTime(sec: number): string {
  const s = Math.max(0, sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rest = s - h * 3600 - m * 60;
  return `${h}:${String(m).padStart(2, '0')}:${rest.toFixed(2).padStart(5, '0')}`;
}

/**
 * Shift format ASS events to the placement start and keep every
 * format label out of the reserved spoken-caption band
 * (y 880..1280 on 1080x1920): a \pos inside the band is moved
 * above it (y = reserve top - 56) and the style font shrinks one
 * step. Spoken captions are never moved. Returns null on any
 * unparseable Dialogue line (fail closed, graph/ASS withheld).
 */
export function placeFormatAss(
  ass: string, startSec: number,
): { ass: string; movedLabels: number } | null {
  if (typeof ass !== 'string' || ass.length > 20000
    || !Number.isFinite(startSec) || startSec < 0 || startSec > 3600) return null;
  let moved = 0;
  const out: string[] = [];
  for (const line of ass.split('\n')) {
    if (!line.startsWith('Dialogue:')) { out.push(line); continue; }
    const parts = line.split(',');
    if (parts.length < 10) return null;
    const start = assTimeToSec(parts[1]);
    const end = assTimeToSec(parts[2]);
    if (start === null || end === null || end < start) return null;
    parts[1] = secToAssTime(start + startSec);
    parts[2] = secToAssTime(end + startSec);
    let joined = parts.join(',');
    joined = joined.replace(/\\pos\((\d+),(\d+)\)/g,
      (_m, x: string, y: string) => {
        const yy = Number(y);
        if (yy >= CAPTION_RESERVE.topY - 48 && yy <= CAPTION_RESERVE.bottomY) {
          moved += 1;
          return `\\pos(${x},${CAPTION_RESERVE.topY - 96})`;
        }
        return `\\pos(${x},${y})`;
      });
    out.push(joined);
  }
  let doc = out.join('\n');
  if (moved > 0) {
    // Shrink the seam style one step so moved labels stay clear.
    doc = doc.replace(/(Style: Seam,Arial,)(\d+)/,
      (_m, pre: string, size: string) =>
        `${pre}${Math.max(24, Math.round(Number(size) * 0.8))}`);
  }
  return { ass: doc, movedLabels: moved };
}

/**
 * Plan the splice. inputOffset = first pipeline input index the
 * seam inputs will occupy. totalDurationSec bounds the opening
 * window. assetCount = resolved assetIds count (pip/manga counts
 * are taken from it, never from an unverified plan number alone).
 */
export function planFormatSeamSplice(
  request: unknown,
  opts: { inputOffset: number; totalDurationSec: number; assetCount: number;
    sceneDurationsSec?: readonly number[] },
): FormatSeamSplicePlan {
  const base: FormatSeamSplicePlan = {
    applied: false, format: null, selectionSource: 'none',
    humanApprovalRequired: true, publishes: false, providerCalls: 0,
    licenceCleared: false, licenceNote: '', durationSec: 0,
    placementMode: 'opening', startSec: 0, endSec: 0, startSceneIndex: 0,
    inputCount: 0, chunks: [], captionBandMode: 'split_reserve', pacingPlan: null,
    assetDeclarations: [], filterGraph: null, assDocument: null,
    fingerprint: '', disclosures: [], blocks: [],
  };
  const s = snap(request, ['approved', 'niche', 'goal',
    'userOverrideFormat', 'formatPlan', 'assetIds', 'placement',
    'assetDeclarations']);
  if (!s) {
    return { ...base, blocks: ['Format request corrupt/unbounded — fail closed (withheld).'] };
  }
  const sel = selectFormatSeam(s);
  base.selectionSource = sel.source;
  base.format = sel.format;
  if (sel.blocks.length) return { ...base, blocks: sel.blocks };
  if (!sel.format) {
    return {
      ...base,
      disclosures: ['No format matched niche/goal and none was chosen — render proceeds without a format treatment, disclosed.'],
    };
  }
  if (s.approved !== true) {
    return {
      ...base,
      blocks: [`Format treatment (${sel.format}) requested but not human-approved — approval gate blocks the splice; approve applying the format or remove the request. Nothing was encoded.`],
    };
  }
  // Per-asset picker declarations (pip/manga): when supplied they
  // must match assetIds in order/count, every asset declared
  // buyer-owned, licence carried verbatim (screened licence blocks,
  // never echoed). Legacy plan-level declaration still works when
  // no declarations are supplied; licence is never cleared either way.
  base.captionBandMode = FORMAT_CAPTION_BAND_MODE[sel.format];
  if (s.assetDeclarations !== undefined && s.assetDeclarations !== null) {
    const ids = Array.isArray(s.assetIds) ? s.assetIds : [];
    let decls: unknown[] | null = null;
    try {
      decls = Array.isArray(s.assetDeclarations)
        && s.assetDeclarations.length <= 8
        ? [...s.assetDeclarations] : null;
    } catch { decls = null; }
    if (!decls || decls.length !== ids.length) {
      return { ...base, blocks: ['Asset declarations do not match the selected assets — re-pick and declare each asset; nothing was encoded.'] };
    }
    for (let i = 0; i < decls.length; i += 1) {
      const d = snap(decls[i], ['id', 'buyerOwned', 'licence']);
      const licence = d ? cleanSelText(d.licence, 300) : null;
      if (!d || d.id !== ids[i] || typeof d.id !== 'string'
        || licence === null) {
        return { ...base, blocks: ['Asset declaration corrupt or licence withheld — re-pick and declare each asset; nothing was encoded.'] };
      }
      if (d.buyerOwned !== true) {
        return { ...base, blocks: ['Every picked asset must be declared buyer-owned before this format renders; licence is not cleared by ProofCut. Nothing was encoded.'] };
      }
      base.assetDeclarations.push({
        id: d.id, buyerOwned: true, licence: licence || 'licence unknown',
      });
    }
    if (base.assetDeclarations.length) {
      base.disclosures.push(
        'Picked assets declared buyer-owned per asset; licences carried verbatim, never cleared: '
        + base.assetDeclarations.map((d, i) => `#${i + 1} ${d.licence}`).join('; ') + '.');
    }
  }
  // Placement window (bounded, never clamped to a different window).
  const placementRaw = snap(s.placement,
    ['mode', 'sceneIndex', 'startSceneIndex', 'endSceneIndex']);
  if (s.placement !== undefined && s.placement !== null && !placementRaw) {
    return { ...base, blocks: ['Format placement corrupt/unbounded — fail closed (withheld).'] };
  }
  const placement = placementRaw
    ? resolveFormatPlacement(
        placementRaw as unknown as FormatPlacement,
        opts.sceneDurationsSec ?? [], opts.totalDurationSec)
    : resolveFormatPlacement(undefined, opts.sceneDurationsSec ?? [],
        opts.totalDurationSec);
  if ('error' in placement) return { ...base, blocks: [placement.error] };
  base.placementMode = placement.mode;
  base.startSec = Math.round(placement.startSec * 1000) / 1000;
  base.startSceneIndex = placement.startSceneIndex;
  const windowSec = placement.endSec - placement.startSec;
  const planRaw = isRec(s.formatPlan) ? s.formatPlan : {};
  // Snapshot plan fields getter-safely via JSON-safe shallow copy of
  // own enumerable keys (bounded); builders re-snapshot their keys.
  let plan: Record<string, unknown>;
  try {
    const keys = Object.keys(planRaw).slice(0, 40);
    plan = {};
    for (const k of keys) plan[k] = planRaw[k];
  } catch {
    return { ...base, blocks: ['Format plan corrupt/unbounded — fail closed (withheld).'] };
  }
  delete plan.format;
  // Optional split-reserve variant for the full-frame formats
  // (manga/depth): formatPlan.captionBandMode='split_reserve'
  // keeps original footage in the spoken-caption band instead of
  // overlaying the grid/transition through it — disclosed either
  // way. Any other value blocks; split formats cannot be forced
  // full-frame over captions.
  if (plan.captionBandMode !== undefined
    && plan.captionBandMode !== null) {
    if (plan.captionBandMode === 'split_reserve'
      && base.captionBandMode === 'full_frame_disclosed') {
      base.captionBandMode = 'split_reserve';
      base.disclosures.push(
        'Split-reserve variant chosen: original footage stays in the spoken-caption band and this format overlays only above/below it, so the grid/transition is interrupted by the band — disclosed.');
    } else if (plan.captionBandMode !== base.captionBandMode) {
      return { ...base, blocks: ['Caption-band mode is not available for this format — blocked, not substituted (withheld).'] };
    }
    delete plan.captionBandMode;
  }
  if (sel.format === 'pip_zoom_photo') plan.photoCount = opts.assetCount;
  if (sel.format === 'manga_panel') plan.panelCount = opts.assetCount;
  // Desired format duration: explicit plan duration, else opening
  // hook window / fill placement window. Windows over the 30s
  // builder cap chunk into balanced frame-aligned segments (each
  // builder call <=30s, graph allowlist re-checked per segment,
  // concat at splice) instead of blocking full-reel >30s.
  let desiredSec: number | null = null;
  if (typeof plan.durationSec === 'number'
    && Number.isFinite(plan.durationSec)) {
    desiredSec = plan.durationSec;
  } else if (plan.durationSec !== undefined
    && sel.format !== 'depth_transition') {
    desiredSec = null; // corrupt: builder optDuration blocks below
  } else if (sel.format !== 'depth_transition') {
    desiredSec = placement.mode === 'opening'
      ? Math.min(2.5, windowSec) : windowSec;
  }
  const chunks = desiredSec !== null && desiredSec > 0
    ? planFormatChunks(desiredSec) : null;
  if (desiredSec !== null && desiredSec > 0 && !chunks) {
    return { ...base, blocks: ['Format duration corrupt/unbounded — fail closed (withheld).'] };
  }
  const segments: FormatChunk[] = chunks ?? [{
    index: 0, startOffsetSec: 0,
    durationSec: typeof plan.durationSec === 'number'
      ? plan.durationSec : 0,
  }];
  const results: FormatSeamResult[] = [];
  for (const seg of segments) {
    const segPlan = { ...plan };
    if (desiredSec !== null) segPlan.durationSec = seg.durationSec;
    // Wall/relight base footage continues across chunks (no restart).
    if (sel.format === 'diegetic_wall_text'
      || sel.format === 'relight_pass') {
      segPlan.inputStartSec = seg.startOffsetSec;
    }
    // PiP/manga/bars beats continue on the global timeline across
    // chunks (flash order + zoom phase, panel reveals, bar steps
    // are computed globally and clipped per segment, no restart).
    if ((sel.format === 'pip_zoom_photo'
      || sel.format === 'manga_panel'
      || sel.format === 'sorted_bar_reveal')
      && desiredSec !== null) {
      segPlan.timelineOffsetSec = seg.startOffsetSec;
      segPlan.timelineDurationSec = desiredSec;
    }
    let r: FormatSeamResult;
    try {
      r = BUILDERS[sel.format](segPlan);
    } catch {
      return { ...base, blocks: ['Format plan failed closed (detail withheld).'] };
    }
    results.push(r);
  }
  const result = results[0];
  base.licenceNote = result.licenceNote;
  base.pacingPlan = result.pacingPlan;
  base.inputCount = result.inputCount;
  base.chunks = segments.map((seg, i) => ({
    index: seg.index,
    startOffsetSec: seg.startOffsetSec,
    durationSec: results[i].durationSec,
  }));
  base.durationSec = Math.round(
    results.reduce((a, r) => a + r.durationSec, 0) * 1000) / 1000;
  const fails = results.flatMap((r) =>
    r.issues.filter((i) => i.severity === 'fail'));
  if (results.some((r) => !r.ok || !r.filterGraph) || fails.length) {
    return {
      ...base,
      blocks: fails.length
        ? [...new Set(fails.map((i) => i.message))]
        : ['Format plan failed — render blocked, graph withheld.'],
    };
  }
  // Retain the whole-graph allowlist self-check per segment.
  for (const r of results) {
    if (!verifyFormatSeamGraph(r.filterGraph as string).ok) {
      return { ...base, blocks: ['Format graph failed the whole-graph allowlist self-check at splice; render blocked, graph withheld.'] };
    }
  }
  if (!(base.durationSec > 0) || base.durationSec > windowSec + 0.001
    || base.startSec + base.durationSec > opts.totalDurationSec + 0.001) {
    return {
      ...base,
      blocks: [`Format window ${base.durationSec}s does not fit the selected ${placement.mode} placement (${Math.round(windowSec * 1000) / 1000}s) — shorten the format plan or widen the placement; nothing was encoded.`],
    };
  }
  base.endSec = Math.round((base.startSec + base.durationSec) * 1000) / 1000;
  // Shift + caption-safe each segment ASS, merge Dialogue events
  // into one document; unparseable ASS blocks.
  let placedAss: string | null = null;
  let movedLabels = 0;
  const assDocs: string[] = [];
  for (let i = 0; i < results.length; i += 1) {
    const doc = results[i].assDocument;
    if (!doc) continue;
    const placed = placeFormatAss(
      doc, base.startSec + segments[i].startOffsetSec);
    if (!placed) {
      return { ...base, blocks: ['Format ASS could not be placed caption-safe; render blocked, ASS withheld.'] };
    }
    movedLabels += placed.movedLabels;
    assDocs.push(placed.ass);
  }
  if (assDocs.length === 1) {
    placedAss = assDocs[0];
  } else if (assDocs.length > 1) {
    const head = assDocs[0].split('\n')
      .filter((l) => !l.startsWith('Dialogue:'));
    const events = assDocs.flatMap((d) => d.split('\n')
      .filter((l) => l.startsWith('Dialogue:')));
    placedAss = [...head, ...events, ''].join('\n');
  }
  // Remap each segment graph with unique labels; concat segments
  // into [vfmtout] when chunked (concat args numeric only).
  let graph: string;
  if (results.length === 1) {
    graph = remapFormatSeamGraph(result.filterGraph as string, opts.inputOffset);
  } else {
    const parts = results.map((r, i) =>
      remapFormatSeamGraph(r.filterGraph as string, opts.inputOffset)
        .replace(/\[fmt_/g, `[fmtc${i}_`)
        .replace('[vfmtout]', `[vfmtc${i}]`));
    const concatInputs = results.map((_r, i) => `[vfmtc${i}]`).join('');
    graph = [...parts,
      `${concatInputs}concat=n=${results.length}:v=1:a=0[vfmtout]`,
    ].join(';');
  }
  const fingerprint = createHash('sha256')
    .update(`${sel.format}|${placement.mode}|${base.startSec}|${base.endSec}|${base.chunks.length}|${base.captionBandMode}|${base.assetDeclarations.map((d) => `${d.id}:${d.licence}`).join(',')}|${results.map((r) => r.filterGraph).join('|')}|${placedAss ?? ''}`)
    .digest('hex').slice(0, 16);
  return {
    ...base,
    applied: true,
    filterGraph: graph,
    assDocument: placedAss,
    fingerprint,
    disclosures: [
      placement.mode === 'opening'
        ? `Format treatment ${sel.format} (${sel.source}) spliced over opening ${base.durationSec}s; human-approved application, publish approval unchanged.`
        : `Format treatment ${sel.format} (${sel.source}) spliced over ${placement.mode} placement ${base.startSec}s-${base.endSec}s; duration, voice and caption sync unchanged; human-approved application, publish approval unchanged.`,
      ...(results.length > 1
        ? [`Long format window chunked into ${results.length} seamless segments (each <=30s, frame-aligned boundaries at ${segments.slice(1).map((c) => `${Math.round((base.startSec + c.startOffsetSec) * 1000) / 1000}s`).join(', ')}); beats/footage continue on the global timeline across segments (no restart); builder cap and graph allowlist retained per segment.`]
        : []),
      base.captionBandMode === 'split_reserve'
        ? `Caption-band footage respected: format overlays only above y${CAPTION_RESERVE.topY} and below y${CAPTION_RESERVE.bottomY}; original footage stays in the spoken-caption band.`
          + (sel.format === 'relight_pass'
            ? ' Relight grade feathers across both band edges (64px alpha ramp at 1080x1920) so there is no hard grade seam at the band boundary.'
            : '')
        : `Caption-band footage: this format's key content is the full frame, so it overlays full-frame including the caption band (y ${CAPTION_RESERVE.topY}-${CAPTION_RESERVE.bottomY}) — disclosed; format labels still stay out of the band and spoken captions burn on top.`,
      ...(movedLabels > 0
        ? [`${movedLabels} format label(s) moved above the reserved caption band (y ${CAPTION_RESERVE.topY}-${CAPTION_RESERVE.bottomY}) and shrunk so they never collide with spoken captions.`]
        : ['Format labels sit outside the reserved caption band; spoken captions unchanged.']),
      ...base.disclosures,
      ...[...new Set(results.flatMap((r) => r.disclosures))],
    ],
  };
}
