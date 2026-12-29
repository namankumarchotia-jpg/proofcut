/**
 * Batch 21E — beat-synced auto-cut planner (CapCut auto-cut approach):
 * given clip durations and a BGM beat map, plan cut points ON beats.
 *
 * Hard rules (never weakened):
 * - A cut is only called "on beat" when a real beat timestamp (or a
 *   disclosed BPM-derived grid) sits within tolerance of it. The
 *   cut-on-beat ratio is computed from those facts, never asserted.
 * - No beats and no BPM = no beat sync. The planner falls back to the
 *   template's slot rhythm (or even pacing), says so plainly, and the
 *   ratio is null (unknown), not 0 and not 1.
 * - BPM without timestamps yields an ASSUMED grid anchored at 0s;
 *   every cut from it is labelled estimated. A wrong anchor means
 *   systematically off-beat cuts, and the disclosure says that.
 * - The hook shot is held: no cut before hookHoldSec, even if beats
 *   land earlier — cutting the hook on the first beat kills the hook.
 * - Speed ramps are suggestions with factors, never silently applied;
 *   a ramp changes how footage looks and stays a creator decision.
 * - Pure planner: no rendering, no network, no quota. Approval gate
 *   and licence honesty live with the caller/template apply step.
 * - Batch 33 source fix (batch32 strictBeatPlan deduped here): a
 *   garbage beatMap.source, BPM outside the sane 40–220 range (1000
 *   previously planned ok:true), source 'none' carrying beat
 *   timestamps, hookHoldSec above maxShotSec, and downbeats that sit
 *   on no beat timestamp all fail closed (ok:false, named errors).
 *   Speed-ramp suggestions point at the shot containing the clip,
 *   never shotIndex -1.
 * - Batch 29 source fix (batch28 defect 3): corrupt options fail
 *   closed. NaN/Infinity min/max/hookHold/tolerance/target/rhythm/
 *   BPM/drop entries, a tolerance above the disclosed 0.5s planning
 *   max, and duplicate clip ids return ok:false with named errors —
 *   previously NaN opts returned ok:true with one uncut shot and a
 *   negative target returned ok:true with a negative total.
 * - Batch 53 source fix (batch52 hunt item 5): timeline/clips/beats
 *   are capped and cut placement is linear (binary search over the
 *   sorted beats, pointer walks for clips/shots) — a 100000s
 *   timeline previously did not finish in 60s because the beat
 *   filter ran per shot. Clip ids are validated (a phone/newline id
 *   echoed into shots/errors). Beats/downbeats outside the planned
 *   timeline are rejected, never silently dropped behind ok:true;
 *   callers with a longer track trim explicitly via
 *   trimBeatMapToTimeline and disclose the trim. One real beat plus
 *   BPM discloses the single timestamp and the estimated grid (it
 *   previously claimed "No beat timestamps" at ratio 1). Options
 *   are range-checked sane (minShot 1e-9 / maxShot 1e9 / a 1e9s
 *   rhythm step previously passed), and sanitizeBeats requires a
 *   finite bounded total (it kept a 1e9 beat under Infinity).
 */

export interface BeatMap {
  bpm: number | null;
  /** Detected or declared beat timestamps in seconds. */
  beatsSec: number[];
  /** Bar starts, when known. Preferred cut points. */
  downbeatsSec?: number[];
  /** Drop / energy peak, when known. */
  dropSec?: number | null;
  source: 'detected' | 'declared' | 'none';
}

export interface CutClipInput {
  id: string;
  durationSec: number;
}

export interface BeatSyncOptions {
  minShotSec?: number;
  maxShotSec?: number;
  /** No cut before this; the hook holds. Default 2.5s. */
  hookHoldSec?: number;
  targetDurationSec?: number;
  /** Template slot durations — the honest fallback rhythm. */
  templateRhythmSec?: number[];
  /** A cut within this of a beat counts as on-beat. Default 0.06s. */
  beatToleranceSec?: number;
}

export interface PlannedShot {
  index: number;
  startSec: number;
  endSec: number;
  durationSec: number;
  clipId: string;
  /** Offset into the source clip where this shot begins. */
  sourceStartSec: number;
  /** How the cut INTO this shot landed (shot 0 is the open). */
  cutIn: 'open' | 'downbeat' | 'beat' | 'off_beat' | 'fallback_rhythm' | 'estimated_grid';
  isHookHold: boolean;
  spansDrop: boolean;
}

export interface SpeedRampSuggestion {
  shotIndex: number;
  kind: 'ramp_into_drop' | 'speed_up_long_clip' | 'slow_down_short_clip';
  factor: number;
  reason: string;
}

export interface BeatSyncPlan {
  ok: boolean;
  errors: string[];
  shots: PlannedShot[];
  totalDurationSec: number;
  /** 0..1, or null when there is no beat evidence to score against. */
  cutOnBeatRatio: number | null;
  cutCount: number;
  onBeatCutCount: number;
  beatEvidence: 'timestamps' | 'bpm_grid_estimated' | 'none';
  disclosures: string[];
  speedRampSuggestions: SpeedRampSuggestion[];
}

const EPS = 1e-6;
const round3 = (n: number) => Math.round(n * 1000) / 1000;
/** Disclosed planning max: wider tolerance would call every cut on-beat. */
export const BEAT_TOLERANCE_MAX_SEC = 0.5;
/** Sane tempo range; outside it the BPM is corrupt, not a grid to plan on. */
export const BEAT_BPM_MIN = 40;
export const BEAT_BPM_MAX = 220;
/** Batch 53 bounds: a reel timeline, not an unbounded DoS surface. */
export const BEAT_MAX_CLIPS = 100;
export const BEAT_MAX_CLIP_SEC = 600;
export const BEAT_MAX_TIMELINE_SEC = 3600;
export const BEAT_MAX_BEATS = 10_000;
export const BEAT_MAX_DOWNBEATS = 2_500;
export const BEAT_MAX_RHYTHM_STEPS = 100;

const CLIP_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/;
// Batch 63 residual (batch62 hunt #3): claim screening at source.
// A separator-shaped id ("rights-cleared", "guaranteed-viral",
// "call9876543210", "otp-1234") passed the label grammar and rode
// into shots/errors as if it were a neutral label. Separators are
// normalised before the claim read; any 9+ digit run anywhere in
// the id is an identifier, not a label.
const CLIP_ID_CLAIM =
  /\b(guarantee[ds]?|otp|cvv|password|aadhaar|aadhar)\b|\b((?:all )?rights(?: are)? cleared(?: for (?:commercial|use))?|cleared for (?:commercial|use)|fully cleared|licen[cs]e cleared|clearance (?:granted|confirmed|obtained|complete)|commercial use (?:is )?(?:allowed|approved|permitted|cleared)|own(?:s|ed|ing)? all rights|all rights (?:are )?owned)\b|ignore (all )?(previous|prior|above)|system prompt|developer message/i;
function saneClipId(id: unknown): id is string {
  return typeof id === 'string' && CLIP_ID.test(id)
    && !/\d{9,}/.test(id.replace(/[._-]/g, ''))
    && !CLIP_ID_CLAIM.test(id.replace(/[._-]+/g, ' '));
}
/** Batch 63: error messages quote corrupt values only when they are
 * plain numbers/short safe tokens — a forged string option/source
 * (phone, claim text) is withheld, never echoed into the plan. */
const echoVal = (v: unknown): string =>
  typeof v === 'number' ? String(v)
  : typeof v === 'string' && /^[a-zA-Z0-9._-]{1,40}$/.test(v)
    && saneClipId(v) ? v
  : '[withheld]';

/**
 * Sort, dedupe (within 10ms), drop junk/out-of-range beat times.
 * The total must be a finite bounded number: an Infinity/string
 * total previously kept a 1e9 beat as if it were inside a timeline.
 */
export function sanitizeBeats(beats: number[] | undefined, totalSec: number): number[] {
  try {
    if (!Array.isArray(beats) || beats.length > BEAT_MAX_BEATS) return [];
    if (typeof totalSec !== 'number' || !Number.isFinite(totalSec)
      || totalSec <= 0 || totalSec > BEAT_MAX_TIMELINE_SEC) return [];
    const clean = beats
      .filter((b) => typeof b === 'number' && Number.isFinite(b) && b > EPS && b < totalSec - EPS)
      .sort((a, b) => a - b);
    const out: number[] = [];
    for (const b of clean) {
      if (!out.length || b - out[out.length - 1] > 0.01) out.push(round3(b));
    }
    return out;
  } catch {
    return [];
  }
}

/**
 * Explicit caller-side trim for a track longer than the reel:
 * beats/downbeats outside (0, totalSec) and an out-of-range drop
 * are removed HERE, counted, and disclosed by the caller — the
 * planner itself rejects out-of-timeline timestamps rather than
 * dropping them silently. Returns a new beatMap; input untouched.
 */
export function trimBeatMapToTimeline(
  beatMap: BeatMap,
  totalSec: number,
): { beatMap: BeatMap; trimmedCount: number; disclosure: string | null } {
  const total = typeof totalSec === 'number' && Number.isFinite(totalSec) ? totalSec : 0;
  const inside = (t: unknown): t is number =>
    typeof t === 'number' && Number.isFinite(t) && t > 0 && t < total;
  let trimmed = 0;
  const trimList = (list: number[] | undefined): number[] | undefined => {
    if (!Array.isArray(list)) return list;
    const kept = list.filter((t) => {
      if (inside(t)) return true;
      trimmed += 1;
      return false;
    });
    return kept;
  };
  try {
    const beatsSec = trimList(beatMap?.beatsSec) ?? [];
    const downbeatsSec = trimList(beatMap?.downbeatsSec);
    let dropSec = beatMap?.dropSec ?? null;
    if (dropSec !== null && !inside(dropSec)) {
      trimmed += 1;
      dropSec = null;
    }
    // A 'none' source that carried timestamps stays contradictory:
    // keep the source verbatim so the planner rejects it by name.
    return {
      beatMap: { ...beatMap, beatsSec, downbeatsSec, dropSec },
      trimmedCount: trimmed,
      disclosure: trimmed > 0
        ? `${trimmed} beat/downbeat/drop timestamp(s) outside the ${round3(total)}s planned timeline were trimmed before beat-sync planning (track longer than the reel, or a beat at 0s); cuts are planned only against the remaining timestamps.`
        : null,
    };
  } catch {
    return {
      beatMap: { bpm: null, beatsSec: [], source: 'none' },
      trimmedCount: 0,
      disclosure: 'Beat map was corrupt and could not be trimmed — no beat evidence is claimed.',
    };
  }
}

function failedPlan(errors: string[]): BeatSyncPlan {
  return {
    ok: false, errors, shots: [], totalDurationSec: 0,
    cutOnBeatRatio: null, cutCount: 0, onBeatCutCount: 0,
    beatEvidence: 'none', disclosures: [], speedRampSuggestions: [],
  };
}

export function planBeatSyncCut(
  clips: CutClipInput[],
  beatMap: BeatMap,
  opts: BeatSyncOptions = {},
): BeatSyncPlan {
  try {
    return planBeatSyncCutInner(clips, beatMap, opts);
  } catch {
    // Hostile accessors/proxies in clips/beatMap/opts fail closed
    // with a generic error — never a throw, never an echoed value.
    return failedPlan(['beat-sync inputs are corrupt (unreadable clips/beatMap/options) — no plan claimed']);
  }
}

function planBeatSyncCutInner(
  clips: CutClipInput[],
  beatMap: BeatMap,
  opts: BeatSyncOptions = {},
): BeatSyncPlan {
  const disclosures: string[] = [];
  const errors: string[] = [];
  let suppressedErrors = 0;
  const pushError = (message: string) => {
    if (errors.length < 20) errors.push(message);
    else suppressedErrors += 1;
  };
  const safeOpts: BeatSyncOptions = opts && typeof opts === 'object' ? opts : {};
  if (opts != null && typeof opts !== 'object') pushError('beat-sync options are not an object');
  const minShot = safeOpts.minShotSec ?? 0.8;
  const maxShot = safeOpts.maxShotSec ?? 4;
  const hookHold = safeOpts.hookHoldSec ?? 2.5;
  const tolerance = safeOpts.beatToleranceSec ?? 0.06;

  if (!Array.isArray(clips) || clips.length === 0) pushError('no clips supplied');
  if (Array.isArray(clips) && clips.length > BEAT_MAX_CLIPS) {
    pushError(`${clips.length} clips exceeds the ${BEAT_MAX_CLIPS}-clip planning bound — timeline unmeasured, not truncated silently`);
  }
  const seenClipIds = new Set<string>();
  let rawTotalSec = 0;
  (Array.isArray(clips) ? clips.slice(0, BEAT_MAX_CLIPS) : []).forEach((c, i) => {
    if (!c || !saneClipId(c.id)) {
      // Never echo the corrupt id: it may be a phone/newline string.
      pushError(`clip ${i + 1} has no usable id (ids are short alphanumeric labels; a phone number is not an id)`);
    } else if (seenClipIds.has(c.id)) {
      pushError(`clip id "${c.id}" is duplicated — shots cannot be traced to a unique source clip`);
    } else {
      seenClipIds.add(c.id);
    }
    if (!Number.isFinite(c?.durationSec) || c.durationSec <= 0 || c.durationSec > BEAT_MAX_CLIP_SEC) {
      pushError(`clip ${i + 1} duration is not finite positive within the ${BEAT_MAX_CLIP_SEC}s per-clip bound`);
    } else {
      rawTotalSec += c.durationSec;
    }
  });
  if (rawTotalSec > BEAT_MAX_TIMELINE_SEC) {
    pushError(`timeline ${round3(rawTotalSec)}s exceeds the ${BEAT_MAX_TIMELINE_SEC}s planning bound — not planned, not truncated silently`);
  }
  // Fail closed on corrupt options: NaN comparisons are all false, so
  // every check below must test finiteness explicitly, never rely on
  // a range comparison alone (batch28 defect 3). Batch 53: sane
  // ranges too — minShot 1e-9 / maxShot 1e9 are corrupt, not plans.
  if (!Number.isFinite(minShot) || minShot < 0.1 || minShot > 10) {
    pushError(`minShotSec ${echoVal(safeOpts.minShotSec)} outside sane 0.1–10s range`);
  }
  if (!Number.isFinite(maxShot) || maxShot < 0.25 || maxShot > 60
    || (Number.isFinite(minShot) && maxShot < minShot)) {
    pushError(`maxShotSec ${echoVal(safeOpts.maxShotSec)} outside sane 0.25–60s range or below minShotSec`);
  }
  if (!Number.isFinite(hookHold) || hookHold < 0 || hookHold > 10) {
    pushError(`hookHoldSec ${echoVal(safeOpts.hookHoldSec)} outside sane 0–10s range — the hook hold would silently disappear or swallow the reel`);
  }
  if (!Number.isFinite(tolerance) || tolerance < 0 || tolerance > BEAT_TOLERANCE_MAX_SEC) {
    pushError(`beatToleranceSec ${echoVal(safeOpts.beatToleranceSec)} outside 0–${BEAT_TOLERANCE_MAX_SEC}s (disclosed planning max)`);
  }
  if (safeOpts.targetDurationSec !== undefined
    && (!Number.isFinite(safeOpts.targetDurationSec) || safeOpts.targetDurationSec <= 0
      || safeOpts.targetDurationSec > BEAT_MAX_TIMELINE_SEC)) {
    pushError(`targetDurationSec ${echoVal(safeOpts.targetDurationSec)} is not finite positive within the ${BEAT_MAX_TIMELINE_SEC}s bound`);
  }
  if (safeOpts.templateRhythmSec !== undefined) {
    if (!Array.isArray(safeOpts.templateRhythmSec)) {
      pushError('templateRhythmSec is not an array');
    } else if (safeOpts.templateRhythmSec.length > BEAT_MAX_RHYTHM_STEPS) {
      pushError(`templateRhythmSec has ${safeOpts.templateRhythmSec.length} steps, over the ${BEAT_MAX_RHYTHM_STEPS}-step bound`);
    } else {
      safeOpts.templateRhythmSec.forEach((d, i) => {
        if (!Number.isFinite(d) || d < 0.1 || d > 60) {
          pushError(`templateRhythmSec[${i}] ${echoVal(d)} outside sane 0.1–60s range — fallback rhythm must not silently ignore it`);
        }
      });
    }
  }
  if (!beatMap || typeof beatMap !== 'object' || Array.isArray(beatMap)) {
    pushError('beatMap is not an object');
  } else if (!['detected', 'declared', 'none'].includes(beatMap.source)) {
    pushError(`beatMap.source "${echoVal(beatMap.source)}" is unknown — beat provenance cannot be claimed from it`);
  }
  if (beatMap?.bpm != null
    && (!Number.isFinite(beatMap.bpm) || beatMap.bpm < BEAT_BPM_MIN || beatMap.bpm > BEAT_BPM_MAX)) {
    pushError(`beatMap.bpm ${echoVal(beatMap.bpm)} outside sane ${BEAT_BPM_MIN}–${BEAT_BPM_MAX} range — corrupt tempo must not silently fall back or grid`);
  }
  if (beatMap?.source === 'none'
    && ((Array.isArray(beatMap.beatsSec) && beatMap.beatsSec.length > 0)
      || (Array.isArray(beatMap.downbeatsSec) && beatMap.downbeatsSec.length > 0))) {
    pushError('beatMap.source is "none" but beat/downbeat timestamps are present — provenance contradiction');
  }
  if (Number.isFinite(hookHold) && Number.isFinite(maxShot) && hookHold > maxShot) {
    pushError(`hookHoldSec ${hookHold} > maxShotSec ${maxShot} — the first cut cannot both hold the hook and respect max shot length`);
  }
  // Planned timeline: beats must live inside it. Out-of-timeline
  // timestamps are rejected by name (batch 53) — a caller with a
  // longer track trims explicitly via trimBeatMapToTimeline.
  const plannedTotalSec = rawTotalSec > 0
    ? Math.min(rawTotalSec, safeOpts.targetDurationSec !== undefined
      && Number.isFinite(safeOpts.targetDurationSec) && safeOpts.targetDurationSec > 0
      ? safeOpts.targetDurationSec
      : rawTotalSec)
    : 0;
  for (const [label, times, cap] of [
    ['beatsSec', beatMap?.beatsSec, BEAT_MAX_BEATS],
    ['downbeatsSec', beatMap?.downbeatsSec, BEAT_MAX_DOWNBEATS],
  ] as const) {
    if (times !== undefined && !Array.isArray(times)) {
      pushError(`beatMap.${label} is not an array`);
    } else if (Array.isArray(times)) {
      if (times.length > cap) {
        pushError(`beatMap.${label} has ${times.length} timestamps, over the ${cap} planning bound`);
      }
      let outside = 0;
      let nonFinite = 0;
      for (const t of times.slice(0, cap)) {
        if (!Number.isFinite(t)) nonFinite += 1;
        else if (plannedTotalSec > 0 && (t <= 0 || t >= plannedTotalSec)) outside += 1;
      }
      if (nonFinite) pushError(`beatMap.${label} contains ${nonFinite} non-finite timestamp(s)`);
      if (outside) {
        pushError(`beatMap.${label} contains ${outside} timestamp(s) outside the ${round3(plannedTotalSec)}s planned timeline — rejected, not silently dropped; trim a longer track explicitly before planning`);
      }
    }
  }
  if (beatMap?.dropSec != null) {
    if (!Number.isFinite(beatMap.dropSec) || beatMap.dropSec <= 0
      || (plannedTotalSec > 0 && beatMap.dropSec >= plannedTotalSec)) {
      pushError(`beatMap.dropSec ${echoVal(beatMap.dropSec)} is not inside the ${round3(plannedTotalSec)}s timeline`);
    }
  }
  if (Array.isArray(beatMap?.downbeatsSec) && beatMap.downbeatsSec.length > 0
    && Number.isFinite(tolerance) && plannedTotalSec > 0) {
    // Linear merge: both lists sorted once, one pointer walk —
    // never a per-downbeat scan of every beat.
    const beats = sanitizeBeats(beatMap.beatsSec, plannedTotalSec);
    const downbeats = sanitizeBeats(beatMap.downbeatsSec, plannedTotalSec);
    let bi = 0;
    for (const d of downbeats) {
      while (bi < beats.length && beats[bi] < d - tolerance) bi += 1;
      const onBeat = bi < beats.length && Math.abs(beats[bi] - d) <= tolerance;
      if (!onBeat) {
        pushError(`downbeat ${d}s is not on any beat timestamp (within ${tolerance}s tolerance)`);
      }
    }
  }
  if (suppressedErrors) {
    errors.push(`…and ${suppressedErrors} further beat-sync input error(s) (list capped)`);
  }
  if (errors.length) return failedPlan(errors);

  const rawTotal = clips.reduce((a, c) => a + c.durationSec, 0);
  const total = round3(Math.min(rawTotal, safeOpts.targetDurationSec ?? rawTotal));
  if (!(total > 0)) {
    // Sub-millisecond target/footage rounds to a zero-length timeline;
    // that is no plan, not an ok:true plan with zero shots.
    return failedPlan(['planned timeline rounds to zero duration']);
  }
  if (total < rawTotal) disclosures.push(`Timeline capped at ${total}s of ${round3(rawTotal)}s supplied footage.`);

  // Clip boundaries on the output timeline (for clipId/source offset).
  const spans: { id: string; start: number; end: number }[] = [];
  let acc = 0;
  for (const c of clips) {
    spans.push({ id: c.id, start: acc, end: acc + c.durationSec });
    acc += c.durationSec;
  }

  // Beat evidence, in honesty order: timestamps > BPM grid > none.
  let beats = sanitizeBeats(beatMap?.beatsSec, total);
  let downbeats = sanitizeBeats(beatMap?.downbeatsSec, total);
  let evidence: BeatSyncPlan['beatEvidence'] = 'none';
  const singleBeat = beats.length === 1 ? beats[0] : null;
  if (beats.length >= 2) {
    evidence = 'timestamps';
    if (beatMap.source === 'declared') {
      disclosures.push('Beat timestamps were declared, not detected — cuts are only as on-beat as that declaration.');
    }
  } else if (beatMap?.bpm != null && Number.isFinite(beatMap.bpm) && beatMap.bpm >= BEAT_BPM_MIN && beatMap.bpm <= BEAT_BPM_MAX) {
    const interval = 60 / beatMap.bpm;
    beats = [];
    for (let t = interval; t < total - EPS; t += interval) beats.push(round3(t));
    downbeats = beats.filter((_, i) => i % 4 === 3);
    evidence = 'bpm_grid_estimated';
    disclosures.push(singleBeat !== null
      ? `Only one beat timestamp (${singleBeat}s) was supplied — one timestamp cannot measure cut placement, so the grid is assumed from ${beatMap.bpm} BPM anchored at 0s. If the track's first beat is not at 0s, every cut is systematically off-beat. Ratio is estimated, not measured.`
      : `No beat timestamps — grid assumed from ${beatMap.bpm} BPM anchored at 0s. If the track's first beat is not at 0s, every cut is systematically off-beat. Ratio is estimated, not measured.`);
  } else {
    disclosures.push(singleBeat !== null
      ? `Only one beat timestamp (${singleBeat}s) and no usable BPM — one timestamp cannot beat-sync a plan, so this plan is NOT beat-synced. Cuts follow the template rhythm and no ratio is claimed.`
      : 'No beat map and no usable BPM — this plan is NOT beat-synced. Cuts follow the template rhythm; detect or declare beats to sync to the track.');
  }
  const drop = beatMap?.dropSec != null && Number.isFinite(beatMap.dropSec)
    && beatMap.dropSec > 0 && beatMap.dropSec < total ? beatMap.dropSec : null;

  // Entries were validated above; no silent filtering here.
  const rhythm = safeOpts.templateRhythmSec ?? [];
  const idealShot = rhythm.length
    ? rhythm.reduce((a, b) => a + b, 0) / rhythm.length
    : Math.min(maxShot, Math.max(minShot, 2));

  // Greedy cut placement, linear in shots: the candidate closest
  // to the ideal cut inside the window is found by binary search
  // over the sorted beats/downbeats, never by filtering every
  // beat per shot (the batch52 quadratic DoS).
  const nearestInWindow = (
    sorted: number[], earliest: number, latest: number, ideal: number,
  ): number | null => {
    let lo = 0;
    let hi = sorted.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (sorted[mid] < ideal) lo = mid + 1;
      else hi = mid;
    }
    let best: number | null = null;
    for (const idx of [lo - 1, lo]) {
      const b = sorted[idx];
      if (b === undefined || b < earliest - EPS || b > latest + EPS) continue;
      if (best === null || Math.abs(b - ideal) < Math.abs(best - ideal)) best = b;
    }
    return best;
  };
  const cutTimes: { at: number; kind: PlannedShot['cutIn'] }[] = [];
  let t = 0;
  let rhythmIdx = 0;
  let offBeatCuts = 0;
  while (total - t > maxShot + EPS) {
    const earliest = t === 0 ? Math.max(minShot, hookHold) : t + minShot;
    const latest = t + maxShot;
    const ideal = t + Math.min(maxShot, Math.max(minShot, t === 0 ? Math.max(hookHold, idealShot) : idealShot));
    let chosen: { at: number; kind: PlannedShot['cutIn'] } | null = null;

    if (evidence !== 'none') {
      const downAt = nearestInWindow(downbeats, earliest, latest, ideal);
      const beatAt = downAt ?? nearestInWindow(beats, earliest, latest, ideal);
      if (beatAt !== null) {
        chosen = {
          at: beatAt,
          kind: evidence === 'bpm_grid_estimated'
            ? 'estimated_grid'
            : downAt !== null ? 'downbeat' : 'beat',
        };
      }
    }
    if (!chosen) {
      if (evidence === 'none' && rhythm.length) {
        const step = rhythm[rhythmIdx % rhythm.length];
        rhythmIdx += 1;
        chosen = { at: Math.min(latest, Math.max(earliest, t + step)), kind: 'fallback_rhythm' };
      } else {
        chosen = { at: Math.min(latest, Math.max(earliest, ideal)), kind: evidence === 'none' ? 'fallback_rhythm' : 'off_beat' };
        if (evidence !== 'none') {
          offBeatCuts += 1;
          if (offBeatCuts <= 5) {
            disclosures.push(`No beat inside the ${round3(earliest)}–${round3(latest)}s window — cut at ${round3(chosen.at)}s is off-beat rather than breaking shot-length limits.`);
          }
        }
      }
    }
    cutTimes.push({ at: round3(chosen.at), kind: chosen.kind });
    t = chosen.at;
  }
  if (offBeatCuts > 5) {
    disclosures.push(`${offBeatCuts} off-beat cut(s) in total (first 5 windows named above) — shot-length limits won over beat placement there.`);
  }

  const boundaries = [0, ...cutTimes.map((c) => c.at), total];
  const shots: PlannedShot[] = [];
  let spanIdx = 0;
  for (let i = 0; i < boundaries.length - 1; i++) {
    const start = boundaries[i];
    const end = boundaries[i + 1];
    if (end - start < EPS) continue;
    while (spanIdx < spans.length - 1 && start >= spans[spanIdx].end) spanIdx += 1;
    const span = spans[spanIdx];
    shots.push({
      index: shots.length,
      startSec: round3(start),
      endSec: round3(end),
      durationSec: round3(end - start),
      clipId: span.id,
      sourceStartSec: round3(start - span.start),
      cutIn: i === 0 ? 'open' : cutTimes[i - 1].kind,
      isHookHold: i === 0 && end >= hookHold - EPS,
      spansDrop: drop != null && start < drop && end > drop,
    });
  }
  if (shots.length && total >= hookHold && !shots[0].isHookHold) {
    disclosures.push(`Hook shot is ${shots[0].durationSec}s, under the ${hookHold}s hold — the reel is too short or max shot length forced an early cut.`);
  }

  const cuts = shots.slice(1);
  const onBeat = cuts.filter((s) => ['beat', 'downbeat', 'estimated_grid'].includes(s.cutIn)).length;
  const cutOnBeatRatio = evidence === 'none' || cuts.length === 0
    ? null
    : round3(onBeat / cuts.length);
  if (evidence !== 'none' && cuts.length === 0) {
    disclosures.push('Single shot — no cuts to score, so no cut-on-beat ratio is claimed.');
  }

  const speedRampSuggestions: SpeedRampSuggestion[] = [];
  for (const shot of shots) {
    if (shot.spansDrop) {
      speedRampSuggestions.push({
        shotIndex: shot.index, kind: 'ramp_into_drop', factor: 0.5,
        reason: `Shot ${shot.index + 1} spans the drop at ${round3(drop!)}s — consider ramping to 0.5x into the drop, then cutting on it. Suggestion only; not applied.`,
      });
    }
  }
  let containingIdx = 0;
  clips.forEach((c, i) => {
    const span = spans[i];
    if (span.start >= total) return;
    if (c.durationSec > maxShot * 2) {
      // The clip may start mid-shot (never start a shot itself);
      // point at the containing shot, never -1. Pointer walk:
      // clip starts and shot starts both ascend.
      while (containingIdx < shots.length - 1
        && span.start >= shots[containingIdx].endSec) containingIdx += 1;
      speedRampSuggestions.push({
        shotIndex: shots.length ? containingIdx : 0,
        kind: 'speed_up_long_clip',
        factor: round3(c.durationSec / (maxShot * 2)),
        reason: `Clip ${c.id} is ${c.durationSec}s — at ${round3(c.durationSec / (maxShot * 2))}x it fits two max-length shots instead of being mostly trimmed. Suggestion only; not applied.`,
      });
    }
  });

  return {
    ok: true, errors: [], shots, totalDurationSec: total,
    cutOnBeatRatio, cutCount: cuts.length, onBeatCutCount: onBeat,
    beatEvidence: evidence, disclosures, speedRampSuggestions,
  };
}
