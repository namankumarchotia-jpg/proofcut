/**
 * Batch 33 lane D — beat-snapped RE-CUT planner (dry, local only).
 *
 * planBeatSyncCut (batch 21E) invents cut points from clip durations.
 * This planner does the opposite job: scenes already exist (script,
 * voice lines, captions bound to them), so it may only MOVE each
 * existing internal boundary to the nearest supplied DOWNBEAT inside
 * a bounded window — never split, merge, reorder, add or drop a
 * scene, and never change the total duration.
 *
 * Hard rules (never weakened):
 * - Gated plan, not an edit. The planner returns a disclosed plan
 *   with approvalRequired:true / autoApply:false. Boundaries change
 *   only through applyBeatSnappedRecut with explicit approval AND a
 *   fingerprint match against the exact scenes the plan was made
 *   from. Nothing here silently re-cuts a reel.
 * - Snapped means snapped: a boundary counts as snapped only when
 *   the proposed time IS a supplied downbeat timestamp (ms-exact),
 *   or a disclosed BPM-grid-estimated downbeat. Beats without
 *   downbeats are NOT promoted to downbeats — bar phase is unknown,
 *   so those boundaries stay unsnapped and say why.
 * - Bounded window: no boundary moves more than windowSec (planning
 *   max 1s). A downbeat outside the window is not chased.
 * - Hook hold + min/max scene duration are invariants of the
 *   PROPOSED plan, proven by construction (ms-integer DP) and
 *   re-checked before the plan is called applyable. When no
 *   assignment satisfies them, the plan is blocked and proposes the
 *   original boundaries unchanged — it does not ship a violation
 *   with a warning label.
 * - Unsnapped is disclosed per boundary with its reason (no downbeat
 *   in window / constraints forced the original / locked), never
 *   rounded up into a beat-sync claim. snappedRatio is null when
 *   there is no downbeat evidence or no internal boundary.
 * - Corrupt input fails closed (NaN options, duplicate ids, source
 *   contradictions, downbeats that are not on any supplied beat).
 * - Pure planner: no rendering, no network, no quota. Licence and
 *   the human approval gate live with the caller.
 */
import type { BeatMap } from './beatSyncCut';
import { ownerClaimLabelUnsafe, ownerDigitPhoneHit } from './ownerTextFold';

export const BEAT_RECUT_VERSION = 'beat-recut-v1-2026-12-14-batch33';
/** Disclosed planning max: a wider window is a re-edit, not a snap. */
export const BEAT_RECUT_WINDOW_MAX_SEC = 1;
export const BEAT_RECUT_WINDOW_DEFAULT_SEC = 0.35;

export interface RecutSceneInput {
  id: string;
  durationSec: number;
  /** Creator locked the boundary AFTER this scene; never moved. */
  lockedBoundaryAfter?: boolean;
}

export interface BeatRecutOptions {
  /** Max distance a boundary may move to reach a downbeat. Default 0.35s, max 1s. */
  windowSec?: number;
  minSceneSec?: number;
  maxSceneSec?: number;
  /** First boundary may not land before this. Default 2.5s. */
  hookHoldSec?: number;
}

export type RecutBoundaryStatus =
  | 'snapped_downbeat'
  | 'already_on_downbeat'
  | 'unsnapped_no_downbeat_in_window'
  | 'unsnapped_constraints'
  | 'unsnapped_locked'
  | 'unsnapped_no_evidence';

export interface RecutBoundary {
  /** 0-based internal boundary index; sits after scene `index`. */
  index: number;
  afterSceneId: string;
  beforeSceneId: string;
  originalSec: number;
  proposedSec: number;
  deltaSec: number;
  status: RecutBoundaryStatus;
  /** Nearest supplied downbeat to the original boundary, if any exists. */
  nearestDownbeatSec: number | null;
  nearestDownbeatDistanceSec: number | null;
  reason: string;
}

export interface RecutScenePlan {
  index: number;
  id: string;
  originalDurationSec: number;
  proposedDurationSec: number;
  proposedStartSec: number;
  proposedEndSec: number;
}

export interface BeatRecutPlan {
  version: typeof BEAT_RECUT_VERSION;
  ok: boolean;
  /** True only when every invariant holds; still needs approval to apply. */
  applyable: boolean;
  approvalRequired: true;
  autoApply: false;
  errors: string[];
  /** Why the plan is not applyable (empty when it is). */
  blocks: string[];
  disclosures: string[];
  evidence: 'downbeat_timestamps' | 'bpm_grid_estimated' | 'none';
  windowSec: number;
  hookHoldSec: number;
  minSceneSec: number;
  maxSceneSec: number;
  totalDurationSec: number;
  scenes: RecutScenePlan[];
  boundaries: RecutBoundary[];
  snappedCount: number;
  boundaryCount: number;
  /** 0..1, or null with no downbeat evidence / no internal boundary. */
  snappedRatio: number | null;
  totalMovementSec: number;
  maxMovementSec: number;
  /** Binds the plan to the exact scene ids+durations it was made from. */
  inputFingerprint: string;
}

const ms = (sec: number) => Math.round(sec * 1000);
const sec = (milli: number) => milli / 1000;
const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}\u0000-\u001f\u007f]/u;
export const BEAT_RECUT_MAX_SCENES = 30;
export const BEAT_RECUT_MAX_BEATS = 1000;

/** Batch 34: exported so the timeline-editor op + UI bind to the
 * exact same fingerprint the planner/apply gate use. */
export function beatRecutFingerprint(scenes: RecutSceneInput[]): string {
  return fingerprint(scenes);
}

const DIGIT_BASES = [0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66, 0xae6,
  0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xde6, 0xe50, 0xed0, 0xf20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90,
  0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0,
  0xa9f0, 0xaa50, 0xabf0, 0xff10, 0x104a0, 0x11066, 0x110f0, 0x11136,
  0x111d0, 0x112f0, 0x11450, 0x114d0, 0x11650, 0x116c0, 0x11730,
  0x118e0, 0x11950, 0x11c50, 0x11d50, 0x11da0, 0x11f50, 0x16a60,
  0x16ac0, 0x16b50, 0x1e140, 0x1e2f0];
/** Batch 72 (batch71 hunt #7): a phone-like scene id (digit run of
 * 9+ in any script, separators allowed) is refused and never
 * echoed into errors, plans or fingerprints. */
export function beatRecutSceneIdPhoneLike(id: unknown): boolean {
  if (typeof id !== 'string') return false;
  const folded = id.normalize('NFKC').replace(/./gu, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    for (const base of DIGIT_BASES) {
      if (cp >= base && cp <= base + 9) return String(cp - base);
    }
    return ch;
  });
  return (folded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
    .some((run) => run.replace(/\D/g, '').length >= 9);
}

/**
 * Batch 113 (batch112 hunt #4): scene-id screen on top of the
 * phone-like check — secret/token label+code incl. squashed/
 * leet forms (secret_hunter2, s3cret, tokenabc123),
 * guaranteeing, leet clearance (cl34red), disregard/forget/
 * override injection and spelled phone
 * (ownerClaimLabelUnsafe) plus digit-script phone in any
 * script (ownerDigitPhoneHit) are refused generic: never ok/
 * applyable, never echoed in plan scenes/boundaries or the
 * fingerprint, never applied. Ordinary ids, bare secret/
 * token noun ids ("the secret ingredient", "queue token
 * counter", "cleared the desk") and a clean licence label
 * (CC-BY 4.0, verbatim data, never "cleared") stay usable.
 */
function beatRecutSceneIdUnsafe(id: unknown): boolean {
  return typeof id !== 'string'
    || beatRecutSceneIdPhoneLike(id)
    || ownerClaimLabelUnsafe(id)
    || ownerDigitPhoneHit(id);
}

function fingerprint(scenes: RecutSceneInput[]): string {
  // Batch 46: JSON tuple encoding is unambiguous — a delimiter-joined
  // fingerprint let one scene id "a:3000|b" collide with scenes a+b,
  // and ms-rounding merged distinct durations. Exact values, typed
  // lock flag; corrupt entries encode as nulls instead of throwing.
  // Batch 72: input is bounded BEFORE encoding (100k scenes used to
  // expand to a 1.4M-char fingerprint), phone-like/over-long ids
  // encode as null (never echoed), and getter scenes fail closed.
  try {
    if (!Array.isArray(scenes) || scenes.length > BEAT_RECUT_MAX_SCENES) {
      return 'invalid';
    }
    return JSON.stringify(scenes.map((s) => [
      s && typeof s.id === 'string' && s.id.length <= 80
        && !beatRecutSceneIdUnsafe(s.id) ? s.id : null,
      s && Number.isFinite(s.durationSec) ? s.durationSec : null,
      s?.lockedBoundaryAfter === true,
    ]));
  } catch { return 'invalid'; }
}

export function planBeatSnappedRecut(
  scenesIn: RecutSceneInput[],
  beatMap: BeatMap,
  opts: BeatRecutOptions = {},
): BeatRecutPlan {
  try {
    return planBeatSnappedRecutInner(scenesIn, beatMap, opts);
  } catch {
    // Batch 72: getter/proxy scenes or beatMap fail closed with a
    // blocked, non-applyable plan — never a throw, never an echo.
    return {
      version: BEAT_RECUT_VERSION, ok: false, applyable: false,
      approvalRequired: true, autoApply: false,
      errors: ['beat-recut input corrupt (throwing getter/proxy) — boundaries unchanged, re-plan from plain scene data'],
      blocks: [], disclosures: [], evidence: 'none',
      windowSec: 0, hookHoldSec: 0, minSceneSec: 0, maxSceneSec: 0,
      totalDurationSec: 0, scenes: [], boundaries: [],
      snappedCount: 0, boundaryCount: 0, snappedRatio: null,
      totalMovementSec: 0, maxMovementSec: 0, inputFingerprint: 'invalid',
    };
  }
}

function planBeatSnappedRecutInner(
  scenesIn: RecutSceneInput[],
  beatMap: BeatMap,
  opts: BeatRecutOptions = {},
): BeatRecutPlan {
  const errors: string[] = [];
  const disclosures: string[] = [];
  const safeOpts: BeatRecutOptions = opts && typeof opts === 'object' ? opts : {};
  if (opts != null && typeof opts !== 'object') errors.push('beat-recut options are not an object');
  const windowSec = safeOpts.windowSec ?? BEAT_RECUT_WINDOW_DEFAULT_SEC;
  const minSceneSec = safeOpts.minSceneSec ?? 0.8;
  const maxSceneSec = safeOpts.maxSceneSec ?? 4;
  const hookHoldSec = safeOpts.hookHoldSec ?? 2.5;

  const scenes: RecutSceneInput[] = Array.isArray(scenesIn) ? scenesIn : [];
  if (!Array.isArray(scenesIn) || scenes.length === 0) errors.push('no scenes supplied');
  if (scenes.length > BEAT_RECUT_MAX_SCENES) {
    errors.push(`${scenes.length} scenes over the ${BEAT_RECUT_MAX_SCENES}-scene bound — re-cut planning is bounded, split first`);
  }
  const seenIds = new Set<string>();
  let totalInputSec = 0;
  // Batch 72: scan only the bounded prefix; over-bound input has
  // already errored and must not mint unbounded per-scene errors.
  scenes.slice(0, BEAT_RECUT_MAX_SCENES).forEach((s, i) => {
    if (!s || typeof s !== 'object' || typeof s.id !== 'string' || !s.id.trim()
      || s.id.length > 80 || INVISIBLE.test(s.id)
      || beatRecutSceneIdUnsafe(s.id)) {
      errors.push(`scene ${i + 1} has no usable id (missing/corrupt/invisible/over 80 chars/screened — screened or phone-like text is not a scene id, withheld generic)`);
    } else {
      // Case/padding variants are duplicates: boundaries must trace
      // to one unambiguous scene however the id is typed back.
      const key = s.id.trim().toLowerCase();
      if (seenIds.has(key)) {
        errors.push(`scene ${i + 1} id is duplicated (exact or case/padding variant) — boundaries cannot be traced to a unique scene`);
      } else {
        seenIds.add(key);
      }
    }
    if (!Number.isFinite(s?.durationSec) || s.durationSec <= 0 || s.durationSec > 600) {
      errors.push(`scene ${i + 1} has no usable duration (finite, >0, <=600s)`);
    } else if (ms(s.durationSec) <= 0) {
      errors.push(`scene ${i + 1} duration rounds to zero at ms precision`);
    } else {
      totalInputSec += s.durationSec;
    }
    if (s && s.lockedBoundaryAfter !== undefined
      && typeof s.lockedBoundaryAfter !== 'boolean') {
      errors.push(`scene ${i + 1} lockedBoundaryAfter must be an exact boolean — "false" the string never locks or unlocks a boundary`);
    }
  });
  if (totalInputSec > 3600) {
    errors.push(`total duration ${totalInputSec}s over the 3600s bound — re-cut planning is bounded`);
  }
  // Fail closed on corrupt options: NaN comparisons are all false, so
  // finiteness is tested explicitly, never via a range check alone.
  if (!Number.isFinite(windowSec) || windowSec < 0 || windowSec > BEAT_RECUT_WINDOW_MAX_SEC) {
    errors.push(`windowSec ${typeof safeOpts.windowSec === 'number' ? safeOpts.windowSec : 'corrupt'} outside 0–${BEAT_RECUT_WINDOW_MAX_SEC}s (disclosed planning max)`);
  }
  if (!Number.isFinite(minSceneSec) || minSceneSec <= 0 || minSceneSec > 60) {
    errors.push(`minSceneSec ${typeof safeOpts.minSceneSec === 'number' ? safeOpts.minSceneSec : 'corrupt'} is not finite positive within 60s`);
  }
  if (!Number.isFinite(maxSceneSec) || maxSceneSec > 600
    || (Number.isFinite(minSceneSec) && maxSceneSec < minSceneSec)) {
    errors.push(`maxSceneSec ${typeof safeOpts.maxSceneSec === 'number' ? safeOpts.maxSceneSec : 'corrupt'} is not finite within 600s or is below minSceneSec`);
  }
  if (!Number.isFinite(hookHoldSec) || hookHoldSec < 0 || hookHoldSec > 600) {
    errors.push(`hookHoldSec ${typeof safeOpts.hookHoldSec === 'number' ? safeOpts.hookHoldSec : 'corrupt'} is not finite non-negative within 600s — the hook hold would silently disappear`);
  }
  if (scenes.length > 1 && Number.isFinite(hookHoldSec) && Number.isFinite(maxSceneSec) && hookHoldSec > maxSceneSec) {
    errors.push(`hookHoldSec ${hookHoldSec} > maxSceneSec ${maxSceneSec} — no first scene can satisfy both`);
  }
  if (!beatMap || typeof beatMap !== 'object' || Array.isArray(beatMap)) errors.push('beatMap is not an object');
  const source = beatMap?.source;
  if (beatMap && source !== 'detected' && source !== 'declared' && source !== 'none') {
    // Batch 113 (batch112 hunt #4): unknown source is withheld
    // generic, never quoted verbatim in errors.
    errors.push('beatMap.source is unknown (withheld generic) — provenance cannot be trusted');
  }
  if (beatMap?.bpm != null && (!Number.isFinite(beatMap.bpm) || beatMap.bpm < 40 || beatMap.bpm > 220)) {
    errors.push(`beatMap.bpm ${typeof beatMap.bpm === 'number' ? beatMap.bpm : 'corrupt'} outside 40–220 — corrupt tempo is named, not silently ignored`);
  }
  for (const [label, times] of [['beatsSec', beatMap?.beatsSec], ['downbeatsSec', beatMap?.downbeatsSec]] as const) {
    if (times !== undefined && !Array.isArray(times)) {
      errors.push(`beatMap.${label} is not an array`);
    } else if (Array.isArray(times)) {
      if (times.length > BEAT_RECUT_MAX_BEATS) {
        errors.push(`beatMap.${label} has ${times.length} timestamps over the ${BEAT_RECUT_MAX_BEATS} bound — beat evidence is bounded, never scanned unbounded`);
      }
      times.slice(0, BEAT_RECUT_MAX_BEATS + 1).forEach((t, i) => {
        if (!Number.isFinite(t)) {
          errors.push(`beatMap.${label} contains a non-finite timestamp at index ${i}`);
        } else if (t < 0 || (totalInputSec > 0 && t > totalInputSec)) {
          // Named, never silently dropped/clamped into the timeline.
          errors.push(`beatMap.${label} timestamp ${t}s is outside the 0–${totalInputSec}s timeline — corrupt evidence, not dropped`);
        } else if (i > 0 && Number.isFinite(times[i - 1]) && t <= times[i - 1]) {
          errors.push(`beatMap.${label} is not strictly increasing (duplicate/unsorted at ${t}s) — beat evidence untrusted`);
        }
      });
    }
  }
  const rawDownbeats = Array.isArray(beatMap?.downbeatsSec) ? beatMap.downbeatsSec : [];
  const rawBeats = Array.isArray(beatMap?.beatsSec) ? beatMap.beatsSec : [];
  if (source === 'none'
    && (beatMap?.bpm != null || rawBeats.length > 0 || rawDownbeats.length > 0)) {
    // "none" means no evidence: a BPM/beats under it must never
    // estimate a downbeat grid (provenance contradiction).
    errors.push('beatMap.source is "none" but BPM/beat/downbeat evidence is present — provenance contradiction; no grid is estimated from "none"');
  }
  // A downbeat that is not on any supplied beat is corrupt evidence
  // (batch32 strictBeatPlan rule), not a snap target. Two-pointer
  // scan over the (validated sorted) lists — linear, not quadratic.
  if (rawBeats.length > 0 && rawDownbeats.length > 0
    && rawBeats.every(Number.isFinite) && rawDownbeats.every(Number.isFinite)) {
    let bi = 0;
    for (const d of rawDownbeats) {
      while (bi < rawBeats.length && rawBeats[bi] < d - 0.06) bi++;
      const onBeat = bi < rawBeats.length && Math.abs(rawBeats[bi] - d) <= 0.06;
      if (!onBeat) errors.push(`downbeat ${d}s is not on any beat timestamp`);
    }
  }

  const base = (extra: Partial<BeatRecutPlan>): BeatRecutPlan => ({
    version: BEAT_RECUT_VERSION,
    ok: false, applyable: false, approvalRequired: true, autoApply: false,
    errors, blocks: [], disclosures,
    evidence: 'none',
    windowSec: Number.isFinite(windowSec) ? windowSec : 0,
    hookHoldSec: Number.isFinite(hookHoldSec) ? hookHoldSec : 0,
    minSceneSec: Number.isFinite(minSceneSec) ? minSceneSec : 0,
    maxSceneSec: Number.isFinite(maxSceneSec) ? maxSceneSec : 0,
    totalDurationSec: 0, scenes: [], boundaries: [],
    snappedCount: 0, boundaryCount: Math.max(0, scenes.length - 1),
    snappedRatio: null, totalMovementSec: 0, maxMovementSec: 0,
    inputFingerprint: scenes.length ? fingerprint(scenes) : '',
    ...extra,
  });
  if (errors.length) return base({});

  // All arithmetic in integer ms: invariants are exact, not epsilon-y.
  const durationsMs = scenes.map((s) => ms(s.durationSec));
  const totalMs = durationsMs.reduce((a, b) => a + b, 0);
  const originalBoundsMs: number[] = [];
  {
    let acc = 0;
    for (let i = 0; i < scenes.length - 1; i++) { acc += durationsMs[i]; originalBoundsMs.push(acc); }
  }
  const windowMs = Math.floor(windowSec * 1000);
  const minMs = Math.ceil(minSceneSec * 1000);
  const maxMs = Math.floor(maxSceneSec * 1000);
  const hookMs = Math.ceil(hookHoldSec * 1000);

  // Downbeat evidence, honesty order: timestamps > BPM grid > none.
  let evidence: BeatRecutPlan['evidence'] = 'none';
  let downbeatsMs: number[] = [];
  const inRange = rawDownbeats.map(ms).filter((d) => d > 0 && d < totalMs);
  if (inRange.length > 0) {
    evidence = 'downbeat_timestamps';
    downbeatsMs = [...new Set(inRange)].sort((a, b) => a - b);
    const dropped = rawDownbeats.length - inRange.length;
    if (dropped > 0) disclosures.push(`${dropped} downbeat(s) outside the ${sec(totalMs)}s timeline were ignored, not clamped into it.`);
    if (source === 'declared') {
      disclosures.push('Downbeat timestamps were declared, not detected — snaps are only as on-beat as that declaration.');
    }
  } else if (rawDownbeats.length === 0 && rawBeats.length > 0) {
    disclosures.push(
      'Beat timestamps supplied without downbeats — bar phase is unknown, so no beat is promoted to a downbeat. Boundaries stay unsnapped; supply downbeats to snap.',
    );
  } else if (beatMap.bpm != null) {
    // Estimated grid: downbeat every 4 beats anchored at 0s, exactly
    // the disclosed assumption planBeatSyncCut makes.
    const intervalMs = 60_000 / beatMap.bpm;
    for (let k = 4; k * intervalMs < totalMs; k += 4) downbeatsMs.push(Math.round(k * intervalMs));
    if (downbeatsMs.length > 0) {
      evidence = 'bpm_grid_estimated';
      disclosures.push(
        `No downbeat timestamps — downbeat grid assumed from ${beatMap.bpm} BPM anchored at 0s (every 4th beat). If the track's first downbeat is not at 0s, every snap is systematically off the bar. Ratio is estimated, not measured.`,
      );
    } else {
      disclosures.push(
        `BPM grid at ${beatMap.bpm} BPM puts no estimated downbeat inside the ${sec(totalMs)}s timeline — boundaries stay unsnapped.`,
      );
    }
  } else if (rawDownbeats.length > 0 && inRange.length === 0) {
    disclosures.push(
      `All ${rawDownbeats.length} supplied downbeat(s) fall outside the ${sec(totalMs)}s timeline — none is clamped into it; boundaries stay unsnapped.`,
    );
  }
  if (evidence === 'none' && rawBeats.length === 0 && rawDownbeats.length === 0 && beatMap.bpm == null) {
    disclosures.push('No downbeats and no usable BPM — this re-cut is NOT beat-snapped. Boundaries are proposed unchanged.');
  }
  const downbeatSet = new Set(downbeatsMs);

  // Candidate positions per boundary: the original (always, so a
  // feasible original is never made infeasible) plus every downbeat
  // inside the window. Locked boundaries get only the original.
  const candidates: number[][] = originalBoundsMs.map((orig, i) => {
    if (scenes[i].lockedBoundaryAfter) return [orig];
    const inWindow = downbeatsMs.filter((d) => Math.abs(d - orig) <= windowMs);
    return [...new Set([orig, ...inWindow])].sort((a, b) => a - b);
  });

  if (candidates.some((c) => c.length > 65)) {
    // 64+ downbeats inside one snap window is corrupt density (a bar
    // is ~1s+ at any sane tempo) and would make the DP quadratic.
    errors.push('downbeat density inside a snap window is corrupt (>64 candidates) — beat evidence untrusted, planning bounded');
    return base({});
  }

  // DP over boundaries: maximise snapped count, then minimise total
  // movement, then prefer earlier boundaries (deterministic).
  // Transition = one scene's duration, checked against min/max (and
  // the hook hold for scene 1). Final scene checked at the end.
  interface DpState { snapped: number; movementMs: number; prev: number | null; posMs: number }
  const better = (a: DpState, b: DpState) =>
    a.snapped !== b.snapped ? a.snapped > b.snapped
      : a.movementMs !== b.movementMs ? a.movementMs < b.movementMs
        : a.posMs < b.posMs;
  let layer: (DpState | null)[] = [];
  const layers: (DpState | null)[][] = [];
  let feasible = true;
  for (let i = 0; i < candidates.length; i++) {
    const next: (DpState | null)[] = candidates[i].map((pos) => {
      const snappedHere = downbeatSet.has(pos) && !scenes[i].lockedBoundaryAfter ? 1 : 0;
      if (i === 0) {
        if (pos < minMs || pos > maxMs || pos < hookMs) return null;
        return { snapped: snappedHere, movementMs: Math.abs(pos - originalBoundsMs[0]), prev: null, posMs: pos };
      }
      let best: DpState | null = null;
      layer.forEach((prevState, prevIdx) => {
        if (!prevState) return;
        const dur = pos - prevState.posMs;
        if (dur < minMs || dur > maxMs) return;
        const cand: DpState = {
          snapped: prevState.snapped + snappedHere,
          movementMs: prevState.movementMs + Math.abs(pos - originalBoundsMs[i]),
          prev: prevIdx, posMs: pos,
        };
        if (!best || better(cand, best)) best = cand;
      });
      return best;
    });
    layers.push(next);
    layer = next;
    if (layer.every((s) => s === null)) { feasible = false; break; }
  }

  let proposedBoundsMs: number[] | null = null;
  if (candidates.length === 0) {
    // Single scene: nothing to snap; hook/min/max still judged.
    if (totalMs >= minMs && totalMs <= maxMs) proposedBoundsMs = [];
    else feasible = false;
  } else if (feasible) {
    let bestIdx = -1;
    let best: DpState | null = null;
    layer.forEach((state, idx) => {
      if (!state) return;
      const lastDur = totalMs - state.posMs;
      if (lastDur < minMs || lastDur > maxMs) return;
      if (!best || better(state, best)) { best = state; bestIdx = idx; }
    });
    if (best && bestIdx >= 0) {
      proposedBoundsMs = new Array(candidates.length);
      let idx: number | null = bestIdx;
      for (let i = candidates.length - 1; i >= 0; i--) {
        const state: DpState = layers[i][idx!]!;
        proposedBoundsMs[i] = state.posMs;
        idx = state.prev;
      }
    } else {
      feasible = false;
    }
  }

  const blocks: string[] = [];
  if (!feasible || proposedBoundsMs === null) {
    // No assignment satisfies hook/min/max within the window. Propose
    // the original unchanged and block — never a violating "plan".
    proposedBoundsMs = [...originalBoundsMs];
    const origDurations = scenes.map((_, i) => {
      const start = i === 0 ? 0 : originalBoundsMs[i - 1];
      const end = i === scenes.length - 1 ? totalMs : originalBoundsMs[i];
      return end - start;
    });
    origDurations.forEach((d, i) => {
      if (d < minMs) blocks.push(`scene ${i + 1} (${scenes[i].id}) is ${sec(d)}s, under minSceneSec ${minSceneSec}s, and no in-window downbeat move fixes it`);
      if (d > maxMs) blocks.push(`scene ${i + 1} (${scenes[i].id}) is ${sec(d)}s, over maxSceneSec ${maxSceneSec}s — a boundary snap cannot fix that; split the scene or raise the max explicitly`);
    });
    if (scenes.length > 1 && originalBoundsMs[0] < hookMs) {
      blocks.push(`hook scene ends at ${sec(originalBoundsMs[0])}s, before the ${hookHoldSec}s hook hold, and no in-window downbeat at/after the hold fixes it`);
    }
    if (blocks.length === 0) {
      blocks.push('no boundary assignment satisfies hook hold + min/max scene duration inside the snap window; original boundaries proposed unchanged');
    }
    disclosures.push('Plan is BLOCKED: proposed boundaries equal the originals. Approving this plan changes nothing.');
  }

  // Build per-boundary disclosure from the chosen assignment.
  const boundaries: RecutBoundary[] = originalBoundsMs.map((orig, i) => {
    const proposed = proposedBoundsMs![i];
    const nearest = downbeatsMs.length
      ? downbeatsMs.reduce((b, d) => (Math.abs(d - orig) < Math.abs(b - orig) ? d : b), downbeatsMs[0])
      : null;
    const locked = Boolean(scenes[i].lockedBoundaryAfter);
    let status: RecutBoundaryStatus;
    let reason: string;
    if (locked) {
      status = 'unsnapped_locked';
      reason = `boundary after ${scenes[i].id} is creator-locked; not moved even if a downbeat is in window`;
    } else if (downbeatSet.has(proposed) && proposed === orig) {
      status = 'already_on_downbeat';
      reason = `boundary already sits on the ${sec(orig)}s downbeat; no move needed`;
    } else if (downbeatSet.has(proposed)) {
      status = 'snapped_downbeat';
      reason = `moved ${sec(Math.abs(proposed - orig))}s to the ${sec(proposed)}s downbeat inside the ${windowSec}s window`;
    } else if (evidence === 'none') {
      status = 'unsnapped_no_evidence';
      reason = 'no downbeat evidence — boundary left at its original time, not claimed as beat-synced';
    } else if (nearest === null || Math.abs(nearest - orig) > windowMs) {
      status = 'unsnapped_no_downbeat_in_window';
      reason = nearest === null
        ? 'no downbeat exists in the timeline; boundary left unsnapped'
        : `nearest downbeat is ${sec(Math.abs(nearest - orig))}s away, outside the ${windowSec}s window; boundary left unsnapped rather than chasing it`;
    } else {
      status = 'unsnapped_constraints';
      reason = `a downbeat sits inside the window (${sec(nearest)}s) but snapping to it would break the hook hold or min/max scene duration; original boundary kept and disclosed unsnapped`;
    }
    return {
      index: i,
      afterSceneId: scenes[i].id,
      beforeSceneId: scenes[i + 1].id,
      originalSec: sec(orig),
      proposedSec: sec(proposed),
      deltaSec: sec(proposed - orig),
      status,
      nearestDownbeatSec: nearest === null ? null : sec(nearest),
      nearestDownbeatDistanceSec: nearest === null ? null : sec(Math.abs(nearest - orig)),
      reason,
    };
  });

  const scenePlans: RecutScenePlan[] = scenes.map((s, i) => {
    const start = i === 0 ? 0 : proposedBoundsMs![i - 1];
    const end = i === scenes.length - 1 ? totalMs : proposedBoundsMs![i];
    return {
      index: i, id: s.id,
      originalDurationSec: sec(durationsMs[i]),
      proposedDurationSec: sec(end - start),
      proposedStartSec: sec(start),
      proposedEndSec: sec(end),
    };
  });

  // Re-prove invariants on the exact values being returned. A plan
  // that fails its own proof is blocked, whatever the DP believed.
  if (blocks.length === 0) {
    const proof: string[] = [];
    if (scenePlans.reduce((a, s) => a + ms(s.proposedDurationSec), 0) !== totalMs) proof.push('proposed durations do not sum to the original total');
    scenePlans.forEach((s) => {
      const d = ms(s.proposedDurationSec);
      if (d < minMs || d > maxMs) proof.push(`scene ${s.id} proposed ${s.proposedDurationSec}s outside ${minSceneSec}–${maxSceneSec}s`);
    });
    if (scenes.length > 1 && proposedBoundsMs[0] < hookMs) proof.push('proposed hook boundary lands before the hook hold');
    boundaries.forEach((b) => {
      if (Math.abs(ms(b.deltaSec)) > windowMs) proof.push(`boundary ${b.index} moves ${Math.abs(b.deltaSec)}s, beyond the ${windowSec}s window`);
      if ((b.status === 'snapped_downbeat' || b.status === 'already_on_downbeat') && !downbeatSet.has(ms(b.proposedSec))) {
        proof.push(`boundary ${b.index} claims snapped but ${b.proposedSec}s is not a supplied downbeat`);
      }
    });
    if (proof.length) blocks.push(...proof.map((p) => `invariant proof failed: ${p}`));
  }

  const snappedCount = boundaries.filter(
    (b) => b.status === 'snapped_downbeat' || b.status === 'already_on_downbeat',
  ).length;
  const movements = boundaries.map((b) => Math.abs(ms(b.deltaSec)));
  if (evidence !== 'none' && boundaries.length === 0) {
    disclosures.push('Single scene — no internal boundary to snap, so no snapped ratio is claimed.');
  }
  disclosures.push(
    'Gated plan only: boundaries change only via applyBeatSnappedRecut with explicit approval and a fingerprint match. Approval gate applies; auto-apply OFF.',
  );

  return base({
    ok: true,
    applyable: blocks.length === 0,
    blocks,
    evidence,
    totalDurationSec: sec(totalMs),
    scenes: scenePlans,
    boundaries,
    snappedCount,
    snappedRatio: evidence === 'none' || boundaries.length === 0
      ? null
      : Math.round((snappedCount / boundaries.length) * 1000) / 1000,
    totalMovementSec: sec(movements.reduce((a, b) => a + b, 0)),
    maxMovementSec: sec(movements.length ? Math.max(...movements) : 0),
  });
}

export interface RecutApplyResult<T> {
  applied: boolean;
  scenes: T[];
  reason: string;
}

/**
 * The only route from plan to changed boundaries. Requires explicit
 * approval, an applyable plan, and scenes identical (ids, durations,
 * locks) to the ones the plan was made from. Any mismatch returns
 * the input scenes untouched with the reason — never a partial edit.
 *
 * Batch 46: the supplied plan envelope is never trusted. Every
 * invariant is re-proved at apply (version, approval flags, scene
 * ids/order, original/proposed durations, boundaries, totals,
 * counts, locked/unsnapped immobility, hook/min/max/window), so a
 * forged {ok:true, applyable:true, matching fingerprint, proposed
 * [-5,100,0.01]} refuses instead of applying while claiming the
 * total is preserved. When the caller supplies the beatMap (the UI
 * caller does), the plan is additionally re-planned from
 * scenes+evidence and must match the fresh plan exactly — snapped
 * claims are then re-proved against the downbeats, not the envelope.
 */
export function applyBeatSnappedRecut<T extends RecutSceneInput>(
  scenes: T[],
  plan: BeatRecutPlan,
  opts: { approved?: boolean; beatMap?: BeatMap; planOptions?: BeatRecutOptions },
): RecutApplyResult<T> {
  try {
    return applyBeatSnappedRecutInner(scenes, plan, opts);
  } catch {
    return {
      applied: false, scenes,
      reason: 'beat-snapped re-cut input corrupt (throwing getter/proxy) — boundaries unchanged',
    };
  }
}

function applyBeatSnappedRecutInner<T extends RecutSceneInput>(
  scenes: T[],
  plan: BeatRecutPlan,
  opts: { approved?: boolean; beatMap?: BeatMap; planOptions?: BeatRecutOptions },
): RecutApplyResult<T> {
  const refuse = (reason: string): RecutApplyResult<T> =>
    ({ applied: false, scenes, reason });
  if (opts?.approved !== true) {
    return refuse('beat-snapped re-cut not approved — boundaries unchanged (approval gate)');
  }
  if (!plan || typeof plan !== 'object' || plan.ok !== true || plan.applyable !== true) {
    // Forged plan text is never echoed (it could carry a phone).
    const why = plan && typeof plan === 'object'
      && [...(Array.isArray(plan.blocks) ? plan.blocks : []),
        ...(Array.isArray(plan.errors) ? plan.errors : [])]
        .every((t) => typeof t === 'string' && t.length <= 300
          && !INVISIBLE.test(t) && !beatRecutSceneIdUnsafe(t))
      ? [...(Array.isArray(plan.blocks) ? plan.blocks : []),
        ...(Array.isArray(plan.errors) ? plan.errors : [])].join('; ')
      : '';
    return refuse(`plan is not applyable (${why || 'no plan'}) — boundaries unchanged`);
  }
  if (!Array.isArray(scenes) || scenes.length === 0
    || scenes.length > BEAT_RECUT_MAX_SCENES
    || scenes.some((sc) => !sc || typeof sc !== 'object'
      || typeof sc.id !== 'string' || !sc.id.trim() || sc.id.length > 80
      || INVISIBLE.test(sc.id) || beatRecutSceneIdUnsafe(sc.id)
      || !Number.isFinite(sc.durationSec) || sc.durationSec <= 0
      || sc.durationSec > 600
      || (sc.lockedBoundaryAfter !== undefined
        && typeof sc.lockedBoundaryAfter !== 'boolean'))) {
    return refuse('scenes are corrupt/bounded-out — re-plan instead of applying a re-cut to unmeasured scenes');
  }
  if (fingerprint(scenes) !== plan.inputFingerprint) {
    return refuse('scenes do not match the plan fingerprint (ids/durations/locks changed since planning) — re-plan instead of applying a stale re-cut');
  }
  // Re-prove the envelope against the scenes it claims to move.
  const bad = (why: string) =>
    refuse(`plan does not re-prove at apply (${why}) — forged/stale plan withheld, boundaries unchanged`);
  if (plan.version !== BEAT_RECUT_VERSION
    || plan.approvalRequired !== true || plan.autoApply !== false
    || !Array.isArray(plan.errors) || plan.errors.length > 0
    || !Array.isArray(plan.blocks) || plan.blocks.length > 0
    || !Array.isArray(plan.disclosures)
    || plan.disclosures.some((d) => typeof d !== 'string' || INVISIBLE.test(d) || beatRecutSceneIdUnsafe(d))
    || !['downbeat_timestamps', 'bpm_grid_estimated', 'none'].includes(plan.evidence)
    || !Number.isFinite(plan.windowSec) || plan.windowSec < 0
    || plan.windowSec > BEAT_RECUT_WINDOW_MAX_SEC
    || !Number.isFinite(plan.minSceneSec) || plan.minSceneSec <= 0 || plan.minSceneSec > 60
    || !Number.isFinite(plan.maxSceneSec) || plan.maxSceneSec < plan.minSceneSec
    || plan.maxSceneSec > 600
    || !Number.isFinite(plan.hookHoldSec) || plan.hookHoldSec < 0 || plan.hookHoldSec > 600
    || !Array.isArray(plan.scenes) || plan.scenes.length !== scenes.length
    || !Array.isArray(plan.boundaries)
    || plan.boundaries.length !== Math.max(0, scenes.length - 1)
    || plan.boundaryCount !== plan.boundaries.length) {
    return bad('version/approval flags/options/scene-boundary counts corrupt');
  }
  const durationsMs = scenes.map((sc) => ms(sc.durationSec));
  const totalMs = durationsMs.reduce((a, b) => a + b, 0);
  if (!Number.isFinite(plan.totalDurationSec) || ms(plan.totalDurationSec) !== totalMs) {
    return bad('total duration does not match the scenes');
  }
  const minMs = Math.ceil(plan.minSceneSec * 1000);
  const maxMs = Math.floor(plan.maxSceneSec * 1000);
  const windowMs = Math.floor(plan.windowSec * 1000);
  const hookMs = Math.ceil(plan.hookHoldSec * 1000);
  let proposedCursorMs = 0;
  for (let i = 0; i < scenes.length; i++) {
    const sp = plan.scenes[i];
    if (!sp || typeof sp !== 'object' || sp.index !== i || sp.id !== scenes[i].id
      || !Number.isFinite(sp.originalDurationSec)
      || ms(sp.originalDurationSec) !== durationsMs[i]
      || !Number.isFinite(sp.proposedDurationSec)
      || ms(sp.proposedDurationSec) < minMs
      || ms(sp.proposedDurationSec) > maxMs
      || !Number.isFinite(sp.proposedStartSec)
      || ms(sp.proposedStartSec) !== proposedCursorMs
      || !Number.isFinite(sp.proposedEndSec)
      || ms(sp.proposedEndSec) !== proposedCursorMs + ms(sp.proposedDurationSec)) {
      return bad(`scene ${i + 1} plan entry corrupt/outside min-max/not the fingerprinted scene`);
    }
    proposedCursorMs += ms(sp.proposedDurationSec);
  }
  if (proposedCursorMs !== totalMs) {
    return bad('proposed durations do not sum to the original total');
  }
  const statuses: RecutBoundaryStatus[] = [
    'snapped_downbeat', 'already_on_downbeat', 'unsnapped_no_downbeat_in_window',
    'unsnapped_constraints', 'unsnapped_locked', 'unsnapped_no_evidence',
  ];
  let originalCursorMs = 0;
  let snapped = 0;
  let movementMs = 0;
  let maxMovementMs = 0;
  for (let i = 0; i < plan.boundaries.length; i++) {
    originalCursorMs += durationsMs[i];
    const b = plan.boundaries[i];
    const proposedMs = ms(plan.scenes[i].proposedEndSec);
    if (!b || typeof b !== 'object' || b.index !== i
      || b.afterSceneId !== scenes[i].id || b.beforeSceneId !== scenes[i + 1].id
      || !statuses.includes(b.status)
      || typeof b.reason !== 'string' || !b.reason.trim()
      || b.reason.length > 500 || INVISIBLE.test(b.reason) || beatRecutSceneIdUnsafe(b.reason)
      || !Number.isFinite(b.originalSec) || ms(b.originalSec) !== originalCursorMs
      || !Number.isFinite(b.proposedSec) || ms(b.proposedSec) !== proposedMs
      || !Number.isFinite(b.deltaSec)
      || ms(b.deltaSec) !== proposedMs - originalCursorMs
      || Math.abs(proposedMs - originalCursorMs) > windowMs
      || (b.nearestDownbeatSec === null) !== (b.nearestDownbeatDistanceSec === null)
      || (b.nearestDownbeatSec !== null
        && (!Number.isFinite(b.nearestDownbeatSec) || b.nearestDownbeatSec < 0
          || !Number.isFinite(b.nearestDownbeatDistanceSec)
          || ms(b.nearestDownbeatDistanceSec as number)
            !== Math.abs(ms(b.nearestDownbeatSec) - originalCursorMs)))) {
      return bad(`boundary ${i + 1} plan entry corrupt/inconsistent/beyond the snap window`);
    }
    const deltaMs = proposedMs - originalCursorMs;
    const locked = scenes[i].lockedBoundaryAfter === true;
    if (locked && (deltaMs !== 0 || b.status !== 'unsnapped_locked')) {
      return bad(`boundary ${i + 1} is creator-locked but the plan moves/relabels it`);
    }
    if (!locked && b.status === 'unsnapped_locked') {
      return bad(`boundary ${i + 1} claims locked but the scene is not locked`);
    }
    if (b.status === 'snapped_downbeat' || b.status === 'already_on_downbeat') {
      snapped++;
      if (plan.evidence === 'none') return bad(`boundary ${i + 1} claims snapped with no downbeat evidence`);
      if (b.status === 'snapped_downbeat' && deltaMs === 0) {
        return bad(`boundary ${i + 1} claims snapped but does not move`);
      }
      if (b.status === 'already_on_downbeat' && deltaMs !== 0) {
        return bad(`boundary ${i + 1} claims already-on-downbeat but moves`);
      }
      if (b.nearestDownbeatSec === null
        || (b.status === 'already_on_downbeat'
          && ms(b.nearestDownbeatSec) !== proposedMs)) {
        return bad(`boundary ${i + 1} snapped position has no named downbeat`);
      }
      // A snapped_downbeat may land on a farther downbeat than the
      // nearest when constraints refuse the nearest; only the
      // re-plan path (beatMap supplied) re-proves that position.
    } else if (deltaMs !== 0) {
      return bad(`boundary ${i + 1} is unsnapped but the plan moves it`);
    }
    if (b.status === 'unsnapped_no_evidence' && plan.evidence !== 'none') {
      return bad(`boundary ${i + 1} claims no evidence but the plan claims evidence`);
    }
    movementMs += Math.abs(deltaMs);
    maxMovementMs = Math.max(maxMovementMs, Math.abs(deltaMs));
  }
  if (scenes.length > 1 && ms(plan.scenes[0].proposedEndSec) < hookMs) {
    return bad('proposed hook boundary lands before the hook hold');
  }
  const expectedRatio = plan.evidence === 'none' || plan.boundaries.length === 0
    ? null
    : Math.round((snapped / plan.boundaries.length) * 1000) / 1000;
  if (plan.snappedCount !== snapped || plan.snappedRatio !== expectedRatio
    || !Number.isFinite(plan.totalMovementSec)
    || ms(plan.totalMovementSec) !== movementMs
    || !Number.isFinite(plan.maxMovementSec)
    || ms(plan.maxMovementSec) !== maxMovementMs) {
    return bad('snapped/movement counts do not match the boundaries');
  }
  if (opts.beatMap !== undefined) {
    // Strongest form: re-plan from scenes+evidence and require an
    // exact match, so snapped positions are re-proved against the
    // supplied downbeats rather than the envelope's say-so.
    const fresh = planBeatSnappedRecut(scenes, opts.beatMap, opts.planOptions ?? {
      windowSec: plan.windowSec, minSceneSec: plan.minSceneSec,
      maxSceneSec: plan.maxSceneSec, hookHoldSec: plan.hookHoldSec,
    });
    const matches = fresh.ok && fresh.applyable
      && fresh.inputFingerprint === plan.inputFingerprint
      && fresh.evidence === plan.evidence
      && fresh.snappedCount === plan.snappedCount
      && fresh.scenes.every((sp, i) =>
        sp.proposedDurationSec === plan.scenes[i].proposedDurationSec)
      && fresh.boundaries.every((b, i) =>
        b.proposedSec === plan.boundaries[i].proposedSec
        && b.status === plan.boundaries[i].status);
    if (!matches) {
      return bad('supplied plan does not match a fresh re-plan from the beat evidence');
    }
  }
  const out = scenes.map((s, i) => ({ ...s, durationSec: plan.scenes[i].proposedDurationSec }));
  return {
    applied: true,
    scenes: out,
    reason: `beat-snapped re-cut applied on approval: ${plan.snappedCount}/${plan.boundaryCount} boundaries on downbeats, total ${plan.totalDurationSec}s preserved, max move ${plan.maxMovementSec}s`,
  };
}
