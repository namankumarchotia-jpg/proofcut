/**
 * BGM arranger — makes the batch-2 sound plan audible (batch 3, lane B).
 *
 * Takes a sourced licensed track (bgmSourcing.ts) plus the brain's
 * SoundPlan (src/lib/brainRules.ts: tonal_buildup | diegetic_arc |
 * straight) and produces an arranged WAV of exactly reel length:
 *
 * - tonal_buildup: the intro (hook) section is the SAME track lowpassed
 *   (~650 Hz, twice) and gain-ramped from near-silence — an in-key hint
 *   of the track by construction, since it literally is the track
 *   filtered — crossfading into the full-band track at the drop/payoff
 *   point. Never a cold start at full volume.
 * - diegetic_arc: music bed with a breather dip and a crescendo into
 *   the payoff, plus synthesised beat clicks (short sine tick + filtered
 *   noise transient) landed exactly on scene-cut timestamps. Click
 *   level/brightness follow shot distance: close = louder/brighter,
 *   wide = quieter/darker, the way a real scene sound behaves.
 * - straight: gentle fade-in bed, single level, fade-out at the end.
 *
 * Ducking choice: PRE-DUCKED gain envelope. When voice activity windows
 * are supplied, the music gain expression multiplies in a duck factor
 * (80 ms ramps) inside those windows. Batch 23B: the factor is DERIVED
 * from the render gain (resolveArrangeDuckEnvelopeGain, mediaSourcing)
 * so envelope x render lands on the 0.07 effective target — the old
 * independent defaults stacked 0.35 x 0.08 = 0.028 and the bed
 * vanished under speech. An explicit duckGain is still honoured
 * verbatim (and the sound-plan audit flags it if out of range). This is
 * deterministic, measurable in tests, and needs no voice file at
 * arrange time; render still applies its own overall music gain and
 * loudnorm. buildSidechainDuckFragment() is provided for a future
 * render-side sidechaincompress alternative — arrangeBgm does not use
 * it, and the two must not be stacked (double ducking).
 *
 * All gains are capped <= 0.9 and a limiter at -1 dBFS guards the sum;
 * loudness normalisation is left to serverRender (loudnorm -14 LUFS).
 * Filter graphs are pure string builders (unit-testable); arrangeBgm
 * runs ffmpeg via execFile with an arg array — no shell, no injection
 * surface from file paths.
 */
import fs from 'fs';
import { execFile } from 'child_process';
import { promisify } from 'util';
import type { BgmIntro } from '../src/lib/brainRules';
import {
  MUSIC_DUCKED_GAIN,
  resolveArrangeDuckEnvelopeGain,
} from '../src/lib/mediaSourcing';
import { analyzeBgmFile } from './bgmAnalysis';
import { isScreenedText, safeScreenedText } from './ffmpegAnalysis';
import { isSafeLocalStagedPath } from './ffprobeVerify';
import { commercialAllowedForLicence } from '../src/lib/licenceRules';

const execFileAsync = promisify(execFile);

export type ShotDistance = 'close' | 'medium' | 'wide';

export interface VoiceWindow {
  startSec: number;
  endSec: number;
}

export interface BgmArrangePlan {
  /** SoundPlan.bgmIntro from brainRules. */
  intro: BgmIntro;
  reelDurationSec: number;
  /** Tonal-buildup drop point; defaults to min(4s, 35% of reel). */
  dropSec?: number;
  /** Payoff timestamp for the diegetic crescendo; defaults to dropSec. */
  payoffSec?: number;
  /** Scene-cut timestamps for diegetic beat clicks. */
  cutTimestampsSec?: number[];
  /** Click level/brightness. Number = 0 (close) .. 1 (wide). Default medium. */
  shotDistance?: ShotDistance | number;
  /** Voice activity windows for the pre-ducked gain envelope. */
  voiceWindows?: VoiceWindow[];
  /**
   * Duck depth as a gain factor inside voice windows. Default:
   * derived from renderGain so envelope x render = 0.07 effective
   * (0.875 at the pipeline render gain 0.08). Explicit values are
   * honoured verbatim.
   */
  duckGain?: number;
  /**
   * Render-side flat music gain this envelope will stack with
   * (serverRender computeMusicDuckingGain). Default MUSIC_DUCKED_GAIN.
   */
  renderGain?: number;
  /**
   * Measured beat timestamps of the track (batch 5C, bgmAnalysis).
   * When present, drop/payoff snap to the nearest beat at/after the
   * intended point (within one beat interval) so the full-band drop
   * lands ON a beat instead of between beats.
   */
  beatTimestampsSec?: number[];
  /** Measured BPM, used for the snap window when beats are sparse. */
  bpm?: number | null;
  /**
   * arrangeBgm only: analyse the track for beats when none are
   * supplied. Default true; analysis failure keeps the unsnapped
   * drop, disclosed in the description.
   */
  analyzeBeats?: boolean;
  /**
   * Source licence text for the track, carried VERBATIM onto the
   * graph (batch36). Arranging never clears rights: absent/blank
   * licence = unknown, and a restrictive/unknown licence blocks any
   * commercialAllowed claim even if the caller asserts it.
   */
  licenceNote?: string;
  /** Caller commercial-use claim; honoured only with a clean licence. */
  commercialAllowed?: boolean;
}

export interface BgmFilterGraph {
  filterComplex: string;
  outputLabel: '[aout]';
  intro: BgmIntro;
  reelDurationSec: number;
  dropSec: number;
  payoffSec: number;
  clickCount: number;
  ducking: 'pre-ducked-envelope' | 'none';
  /** Envelope factor actually baked in (1 = no duck). Batch 23B. */
  duckEnvelopeGain: number;
  /** Render gain the envelope was derived against / stacks with. */
  duckRenderGain: number;
  /** envelope x render under voice; null when no voice windows. */
  effectiveDuckGainUnderVoice: number | null;
  /** One-line ducking math disclosure for the plan/run record. */
  duckingDisclosure: string;
  description: string;
  /** True when drop/payoff were snapped to a measured beat. */
  beatAlignedDrop: boolean;
  /** Licence text exactly as supplied; null when absent/blank/invalid. */
  licenceNote: string | null;
  /**
   * Commercial claim that survives the licence check: true only when
   * the caller asserted it AND a non-restrictive licence was supplied.
   * Still a caller claim — arranging does not clear rights.
   */
  commercialAllowed: boolean;
  /** One-line licence disclosure for the plan/run record. */
  licenceDisclosure: string;
}

/**
 * Batch 84 owner fix (batch83 hunt #3) disclosed bounds: licenceNote
 * <=300 chars screened (guarantee/clearance/phone/secret text is
 * withheld and can never launder into commercialAllowed; the label
 * itself must also read commercial), envelope <=64 points, duck/
 * voice windows <=40, beats scanned <=2000, cuts scanned <=256,
 * measure preFilter is a single allowlisted highpass/lowpass with a
 * numeric frequency, music/output/measure paths are safe local
 * paths only (no dash/URL), seeks <=3600s, and every throw is
 * generic (intro/duration/path/filter text never echoed).
 */
export const BGM_MAX_ENVELOPE_POINTS = 64;
export const BGM_MAX_LICENCE_NOTE_CHARS = 300;
const pick84 = <T extends object>(params: T, keys: string[]): T | null => {
  try {
    if (!params || typeof params !== 'object' || Array.isArray(params)) return null;
    const out: Record<string, unknown> = {};
    for (const k of keys) out[k] = (params as Record<string, unknown>)[k];
    return out as T;
  } catch { return null; }
};
const PLAN_KEYS = ['intro', 'reelDurationSec', 'dropSec', 'payoffSec',
  'cutTimestampsSec', 'shotDistance', 'voiceWindows', 'duckGain',
  'renderGain', 'beatTimestampsSec', 'bpm', 'analyzeBeats',
  'licenceNote', 'commercialAllowed'];
const snapPlan84 = (plan: unknown): BgmArrangePlan | null =>
  pick84(plan as BgmArrangePlan, PLAN_KEYS);
const SAMPLE_RATE = 48000;
const MAX_GAIN = 0.9;

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}
function fmt(n: number): string {
  // Callers sanitise first; a non-finite reaching here renders as 0,
  // never as a NaN/Infinity token inside an ffmpeg expression.
  return Number.isFinite(n) ? Number(n.toFixed(4)).toString() : '0';
}
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
/** Restrictive/unknown licence wording blocks a commercial claim. */
const RESTRICTIVE_LICENCE =
  /\b(unknown|unlicensed|no licen[cs]e|non[-]?commercial|\bnc\b|editorial|personal use only|no commercial|proprietary)\b/i;
/** Bidi/invisible controls can spoof licence text; they block claims. */
const INVISIBLE =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufe00-\ufe0f\ufeff\uffa0]/;

function resolveLicence(plan: BgmArrangePlan): {
  licenceNote: string | null;
  commercialAllowed: boolean;
  licenceDisclosure: string;
} {
  const raw = plan.licenceNote;
  if (typeof raw !== 'string' || !raw.trim()) {
    return {
      licenceNote: null,
      commercialAllowed: false,
      licenceDisclosure:
        'Licence: none supplied — rights unknown, carried as unknown, never cleared; no commercial claim.',
    };
  }
  // Batch 84: oversize or guarantee/clearance/phone/secret licence
  // text is withheld whole — it can never launder into a commercial
  // claim or ride verbatim into the run record. Invisible-only
  // spoof text still carries verbatim (batch36) but blocks claims.
  const stripped = raw.replace(/[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufe00-\ufe0f\ufeff\uffa0]/g, '');
  if (raw.length > BGM_MAX_LICENCE_NOTE_CHARS || isScreenedText(stripped)) {
    return {
      licenceNote: null,
      commercialAllowed: false,
      licenceDisclosure:
        'Licence note withheld (oversize or screened guarantee/clearance/contact text) — rights unknown, never cleared; no commercial claim.',
    };
  }
  if (RESTRICTIVE_LICENCE.test(raw) || INVISIBLE.test(raw)
    || !commercialAllowedForLicence(raw.trim())) {
    return {
      licenceNote: raw,
      commercialAllowed: false,
      licenceDisclosure:
        'Licence carried verbatim in licenceNote — restrictive/unknown wording blocks any commercial claim; arranging does not clear rights.',
    };
  }
  if (plan.commercialAllowed !== true) {
    return {
      licenceNote: raw,
      commercialAllowed: false,
      licenceDisclosure:
        'Licence carried verbatim in licenceNote — commercial use not asserted by caller; arranging does not clear rights.',
    };
  }
  return {
    licenceNote: raw,
    commercialAllowed: true,
    licenceDisclosure:
      'Licence carried verbatim in licenceNote with caller-asserted commercial use — arranging does not clear rights.',
  };
}

/**
 * Voice windows that can actually duck: finite, intersected with
 * [0, duration], non-empty, capped at the 40 the expression bakes.
 * Corrupt/outside windows are dropped (and counted for disclosure)
 * instead of still reporting a pre-ducked envelope.
 */
function usableVoiceWindows(
  windows: VoiceWindow[] | undefined,
  durationSec: number
): { usable: VoiceWindow[]; dropped: number } {
  if (!Array.isArray(windows)) return { usable: [], dropped: windows === undefined ? 0 : 1 };
  if (windows.length > 256) { /* scanned bounded below; excess counted dropped */ }
  const usable: VoiceWindow[] = [];
  let dropped = 0;
  for (const entry of windows.slice(0, 256)) {
    const w = pick84(entry ?? {}, ['startSec', 'endSec']);
    if (!w || !fin(w.startSec) || !fin(w.endSec)) { dropped++; continue; }
    const startSec = clamp(w.startSec, 0, durationSec);
    const endSec = clamp(w.endSec, 0, durationSec);
    if (endSec <= startSec) { dropped++; continue; }
    if (usable.length >= 40) { dropped++; continue; }
    usable.push({ startSec, endSec });
  }
  usable.sort((a, b) => a.startSec - b.startSec);
  return { usable, dropped: dropped + Math.max(0, windows.length - 256) };
}

/**
 * Piecewise-linear gain envelope as an ffmpeg volume expression over t.
 * Points are clamped, sorted, and gains capped at MAX_GAIN so no plan
 * can clip by construction.
 */
export function buildGainEnvelopeExpr(points: Array<{ t: number; gain: number }>): string {
  const supplied = Array.isArray(points) ? points.slice(0, 256) : [];
  const pts = supplied
    .map((entry) => pick84(entry ?? {}, ['t', 'gain']))
    .filter((p): p is { t: number; gain: number } =>
      !!p && fin(p.t) && fin(p.gain) && p.t >= 0 && p.t <= 3600)
    .map((p) => ({ t: p.t, gain: clamp(p.gain, 0, MAX_GAIN) }))
    .sort((a, b) => a.t - b.t)
    .filter((p, i, arr) => i === 0 || p.t > arr[i - 1].t + 0.001)
    .slice(0, BGM_MAX_ENVELOPE_POINTS);
  // No points at all keeps the legacy default; points supplied but
  // every one corrupt fails safe to silence, never a NaN expression
  // or an invented 0.8 level.
  if (pts.length === 0) return supplied.length === 0 ? '0.8' : '0';
  if (pts.length === 1) return fmt(pts[0].gain);
  let expr = fmt(pts[pts.length - 1].gain);
  for (let i = pts.length - 2; i >= 0; i--) {
    const a = pts[i];
    const b = pts[i + 1];
    const lerp = `${fmt(a.gain)}+${fmt(b.gain - a.gain)}*(t-${fmt(a.t)})/${fmt(b.t - a.t)}`;
    expr = `if(lt(t,${fmt(b.t)}),${lerp},${expr})`;
  }
  return `if(lt(t,${fmt(pts[0].t)}),${fmt(pts[0].gain)},${expr})`;
}

/**
 * Duck factor expression: 1 outside voice windows, duckGain inside,
 * 80 ms linear ramps at the edges. Windows are shifted by timeOffsetSec
 * (the tonal full-band segment restarts its timestamps at the drop).
 */
export function buildDuckFactorExpr(
  windows: VoiceWindow[] | undefined,
  duckGain: number,
  timeOffsetSec = 0
): string | null {
  // A corrupt gain/offset cannot duck: return null (no duck baked,
  // no pre-ducked claim upstream) instead of a NaN expression.
  if (!fin(duckGain) || !fin(timeOffsetSec) || Math.abs(timeOffsetSec) > 3600
    || !Array.isArray(windows)) return null;
  const usable = windows.slice(0, 256)
    .map((entry) => pick84(entry ?? {}, ['startSec', 'endSec']))
    .filter((w): w is VoiceWindow => !!w && fin(w.startSec) && fin(w.endSec)
      && Math.abs(w.startSec) <= 3600 && Math.abs(w.endSec) <= 3600)
    .map((w) => ({ start: w.startSec - timeOffsetSec, end: w.endSec - timeOffsetSec }))
    .filter((w) => w.end > 0 && w.end > w.start)
    .sort((a, b) => a.start - b.start)
    .slice(0, 40);
  if (usable.length === 0) return null;
  const ramp = 0.08;
  const g = clamp(duckGain, 0.02, 1);
  const factors = usable.map((w) => {
    const s = Math.max(0, w.start);
    const e = w.end;
    return (
      `if(lt(t,${fmt(s)}),1,` +
      `if(lt(t,${fmt(s + ramp)}),1-${fmt(1 - g)}*(t-${fmt(s)})/${ramp},` +
      `if(lt(t,${fmt(e)}),${fmt(g)},` +
      `if(lt(t,${fmt(e + ramp)}),${fmt(g)}+${fmt(1 - g)}*(t-${fmt(e)})/${ramp},1))))`
    );
  });
  // ffmpeg min() takes two args; nest for overlapping windows.
  return factors.reduce((acc, f) => (acc ? `min(${acc},${f})` : f), '');
}

function volumeFilter(
  points: Array<{ t: number; gain: number }>,
  windows: VoiceWindow[],
  envelopeGain: number,
  timeOffsetSec = 0
): string {
  const env = buildGainEnvelopeExpr(points);
  const duck = buildDuckFactorExpr(windows, envelopeGain, timeOffsetSec);
  const expr = duck ? `(${env})*(${duck})` : env;
  return `volume='${expr}':eval=frame`;
}

/** Shot distance -> click gain + lowpass cutoff (close loud/bright, wide quiet/dark). */
export function clickParamsForShotDistance(distance: ShotDistance | number | undefined): {
  gain: number;
  lowpassHz: number;
} {
  const d =
    distance === 'close'
      ? 0
      : distance === 'wide'
        ? 1
        : fin(distance)
          ? clamp(distance, 0, 1)
          : 0.5; // medium, undefined, or garbage: measured default, never NaN
  return {
    gain: Math.round((0.55 - 0.4 * d) * 1000) / 1000, // 0.55 close -> 0.15 wide
    lowpassHz: Math.round(8000 - 5800 * d), // 8000 close -> 2200 wide
  };
}


/**
 * Snaps a target time to a measured beat: the first beat at/after the
 * target within one beat interval (the drop should not come early),
 * else the nearest beat within half an interval, else the target
 * unchanged. Result clamped to [minSec, maxSec].
 */
export function alignToBeat(
  targetSec: number,
  beatTimestampsSec: number[] | undefined,
  opts?: { bpm?: number | null; minSec?: number; maxSec?: number }
): { sec: number; snapped: boolean } {
  const snapOpts = pick84(opts ?? {}, ['bpm', 'minSec', 'maxSec']) ?? {};
  opts = snapOpts;
  const min = fin(opts.minSec) && opts.minSec >= 0 && opts.minSec <= 3600 ? opts.minSec : 0.4;
  const maxRaw = opts.maxSec;
  const max = maxRaw === Infinity || fin(maxRaw) ? Math.max(min, maxRaw) : Infinity;
  // Corrupt target lands on the floor unsnapped — never a NaN second,
  // and never a fabricated beat snap.
  if (!fin(targetSec)) return { sec: min, snapped: false };
  const clamped = clamp(targetSec, min, max);
  const beats = [...new Set(
    Array.isArray(beatTimestampsSec) ? beatTimestampsSec.slice(0, 2000) : [])]
    .filter((b) => fin(b) && b >= min && b <= Math.min(max, 3600))
    .sort((a, b) => a - b);
  if (beats.length === 0) return { sec: clamped, snapped: false };
  const beatGap = beats.length > 1 ? beats[1] - beats[0] : 0;
  const interval =
    fin(opts?.bpm) && opts.bpm >= 40 && opts.bpm <= 220
      ? 60 / opts.bpm
      : beatGap > 0
        ? beatGap
        : 0.5;
  const atOrAfter = beats.find((b) => b >= clamped - 0.02 && b <= clamped + interval);
  if (atOrAfter !== undefined) {
    return { sec: Math.round(atOrAfter * 1000) / 1000, snapped: Math.abs(atOrAfter - clamped) > 0.02 };
  }
  const nearest = beats.reduce((a, b) => (Math.abs(b - clamped) < Math.abs(a - clamped) ? b : a));
  if (Math.abs(nearest - clamped) <= interval / 2) {
    return { sec: Math.round(nearest * 1000) / 1000, snapped: Math.abs(nearest - clamped) > 0.02 };
  }
  return { sec: clamped, snapped: false };
}

/**
 * Pure filter-graph builder. Input is [0:a] (the music file, looped by
 * the caller); output is [aout], stereo 48 kHz, exactly reel length.
 */
export function buildBgmFilterGraph(plan: BgmArrangePlan): BgmFilterGraph {
  const snapped = snapPlan84(plan);
  if (!snapped) throw new TypeError('BGM arrange plan is not an object (withheld)');
  plan = snapped;
  // Batch36 fail-closed: a corrupt duration/intro must not emit a NaN
  // graph, silently clamp Infinity to 180s, or render garbage as
  // straight. Finite out-of-range durations still clamp (disclosed).
  if (!fin(plan.reelDurationSec) || plan.reelDurationSec <= 0) {
    throw new RangeError('reelDurationSec must be finite and > 0 (value withheld)');
  }
  if (!['tonal_buildup', 'diegetic_arc', 'straight'].includes(plan.intro)) {
    throw new TypeError('unknown BGM intro (value withheld)');
  }
  const notes: string[] = [];
  const D = clamp(plan.reelDurationSec, 1, 180);
  if (D !== plan.reelDurationSec) {
    notes.push(`Reel duration ${plan.reelDurationSec}s clamped to ${D}s.`);
  }
  const rawDrop = clamp(
    fin(plan.dropSec) ? plan.dropSec : Math.min(4, D * 0.35),
    0.4, Math.max(0.5, D - 0.5)
  );
  const dropAlign = alignToBeat(rawDrop, plan.beatTimestampsSec, {
    bpm: plan.bpm,
    minSec: 0.4,
    maxSec: Math.max(0.5, D - 0.5),
  });
  const drop = dropAlign.sec;
  const rawPayoff = clamp(fin(plan.payoffSec) ? plan.payoffSec : drop, 0.4, Math.max(0.5, D - 0.2));
  const payoffAlign = alignToBeat(rawPayoff, plan.beatTimestampsSec, {
    bpm: plan.bpm,
    minSec: 0.4,
    maxSec: Math.max(0.5, D - 0.2),
  });
  // A payoff before the drop cannot crescendo into itself; lift it to
  // the drop and say so instead of sorting points under a false claim.
  const payoff = Math.max(payoffAlign.sec, drop);
  if (payoff !== payoffAlign.sec) {
    notes.push(`Payoff ${fmt(payoffAlign.sec)}s was before drop ${fmt(drop)}s; lifted to the drop.`);
  }
  const beatAlignedDrop = dropAlign.snapped || payoffAlign.snapped;
  const bpmNote = fin(plan.bpm) && plan.bpm >= 40 && plan.bpm <= 220 ? `${plan.bpm} BPM, ` : '';
  const beatNote = beatAlignedDrop
    ? ` Drop/payoff snapped to measured beat (${bpmNote}drop ${fmt(rawDrop)}s -> ${fmt(drop)}s).`
    : '';
  const fadeOutStart = Math.max(0, D - 0.4);
  const tail = `afade=t=out:st=${fmt(fadeOutStart)}:d=0.4,alimiter=limit=0.891:level=false:latency=true,atrim=end=${fmt(D)},asetpts=PTS-STARTPTS[aout]`;
  const head =
    `[0:a]aresample=${SAMPLE_RATE},aformat=sample_fmts=fltp:sample_rates=${SAMPLE_RATE}:channel_layouts=stereo,` +
    `apad,atrim=end=${fmt(D + 1)}`;
  // Only windows that survive sanitisation may claim pre-ducking.
  const { usable: voiceWindows, dropped: droppedWindows } = usableVoiceWindows(plan.voiceWindows, D);
  const ducking = voiceWindows.length > 0 ? 'pre-ducked-envelope' : 'none';
  // Batch 23B: derive the envelope from the render gain so the
  // STACK lands on the 0.07 effective target. Explicit duckGain in
  // 0.02..1 is honoured verbatim (audit flags effective out-of-range);
  // out-of-range explicit values clamp WITH disclosure (batch36: a
  // duckGain of 5 clamped to 1 is no duck, not an "explicit" duck).
  const renderGainValid = fin(plan.renderGain) && plan.renderGain > 0;
  const duckRenderGain = renderGainValid ? clamp(plan.renderGain as number, 0.001, 1) : MUSIC_DUCKED_GAIN;
  if (plan.renderGain !== undefined && (!renderGainValid || duckRenderGain !== plan.renderGain)) {
    notes.push(`Render gain ${fin(plan.renderGain) ? plan.renderGain : 'corrupt'} replaced/clamped to ${duckRenderGain}.`);
  }
  const derivedDuck = resolveArrangeDuckEnvelopeGain({
    hasVoice: ducking !== 'none',
    renderGain: duckRenderGain,
  });
  const explicitDuck = fin(plan.duckGain) ? clamp(plan.duckGain, 0.02, 1) : null;
  const duckEnvelopeGain =
    ducking === 'none' ? 1 : explicitDuck !== null ? explicitDuck : derivedDuck.envelopeGain;
  const effectiveDuckGainUnderVoice =
    ducking === 'none'
      ? null
      : Math.round(duckEnvelopeGain * duckRenderGain * 10000) / 10000;
  const droppedNote = droppedWindows > 0
    ? ` ${droppedWindows} corrupt/outside voice window(s) dropped.`
    : '';
  const duckingDisclosure =
    ducking === 'none'
      ? `Ducking: none (${droppedWindows > 0 ? 'no usable voice windows' : 'no voice windows'}; envelope 1, bed level unchanged).${droppedNote}`
      : explicitDuck !== null
        ? `Ducking: explicit envelope ${duckEnvelopeGain}` +
          (explicitDuck !== plan.duckGain
            ? ` (clamped from ${String(plan.duckGain)} into 0.02..1${explicitDuck >= 1 ? ' — no duck under voice' : ''})`
            : '') +
          ` x render gain ${duckRenderGain} = effective ${effectiveDuckGainUnderVoice} under voice (target 0.07, range 0.05-0.10; audit flags out-of-range).${droppedNote}`
        : `Ducking: ${derivedDuck.disclosure}` +
          (plan.duckGain !== undefined
            ? ' Explicit duckGain was corrupt and ignored.'
            : '') +
          droppedNote;
  const licence = resolveLicence(plan);
  const extraNote = `${notes.length ? ` ${notes.join(' ')}` : ''} ${licence.licenceDisclosure}`;
  const duckFields = {
    duckEnvelopeGain,
    duckRenderGain,
    effectiveDuckGainUnderVoice,
    duckingDisclosure,
    ...licence,
  };

  if (plan.intro === 'tonal_buildup') {
    const xfade = 0.12;
    const introVol = volumeFilter(
      [
        { t: 0, gain: 0.08 }, // never cold-start: a hint, not the track
        { t: drop * 0.6, gain: 0.22 },
        { t: drop, gain: 0.42 },
      ],
      voiceWindows,
      duckEnvelopeGain
    );
    const fullVol = volumeFilter(
      [
        { t: 0, gain: 0.88 },
        { t: Math.max(0.1, D - drop), gain: 0.82 },
      ],
      voiceWindows,
      duckEnvelopeGain,
      drop // full segment timestamps restart at the drop
    );
    const filterComplex = [
      `${head},asplit=2[bgmintro][bgmfull]`,
      // Intro: same track, lowpassed twice (dark) + gain ramp (quiet).
      `[bgmintro]atrim=end=${fmt(drop)},asetpts=PTS-STARTPTS,lowpass=f=650,lowpass=f=900,${introVol}[introout]`,
      // Full: track continues from the drop point, full band. Extended by
      // the crossfade length so the joined result is exactly D.
      `[bgmfull]atrim=start=${fmt(drop)}:end=${fmt(D + xfade)},asetpts=PTS-STARTPTS,${fullVol}[fullout]`,
      `[introout][fullout]acrossfade=d=${xfade}:c1=tri:c2=tri[joined]`,
      `[joined]${tail}`,
    ].join(';');
    return {
      filterComplex,
      outputLabel: '[aout]',
      intro: plan.intro,
      reelDurationSec: D,
      dropSec: drop,
      payoffSec: payoff,
      clickCount: 0,
      ducking,
      ...duckFields,
      description: `Tonal buildup: track lowpassed + ramped 0.08->0.42 under the hook, full track drops at ${fmt(drop)}s.${beatNote} ${duckingDisclosure}${extraNote}`,
      beatAlignedDrop,
    };
  }

  if (plan.intro === 'diegetic_arc') {
    const breatherStart = Math.max(0.8, D * 0.5);
    const breatherEnd = Math.min(payoff - 0.3, D * 0.68);
    const points: Array<{ t: number; gain: number }> = [
      { t: 0, gain: 0.3 },
      { t: Math.min(breatherStart, D * 0.45), gain: 0.38 },
    ];
    if (breatherEnd > breatherStart + 0.3) {
      points.push(
        { t: breatherStart, gain: 0.38 },
        { t: (breatherStart + breatherEnd) / 2, gain: 0.16 }, // breather dip
        { t: breatherEnd, gain: 0.3 }
      );
    }
    points.push({ t: payoff, gain: 0.88 }, { t: D, gain: 0.8 }); // crescendo into payoff
    const musicVol = volumeFilter(points, voiceWindows, duckEnvelopeGain);

    const cuts = [...new Set((Array.isArray(plan.cutTimestampsSec) ? plan.cutTimestampsSec.slice(0, 256) : [])
        .filter((t) => fin(t)).map((t) => Math.round(t * 1000) / 1000))]
      .filter((t) => t > 0.05 && t < D - 0.05)
      .sort((a, b) => a - b)
      .slice(0, 24);
    const { gain: clickGain, lowpassHz } = clickParamsForShotDistance(plan.shotDistance);

    const parts = [`${head},atrim=end=${fmt(D)},asetpts=PTS-STARTPTS,${musicVol}[musicbed]`];
    const tickLabels: string[] = [];
    cuts.forEach((cut, i) => {
      // Pitch and level rise toward the payoff; the last click lands hardest.
      const proximity = payoff > 0 ? clamp(cut / payoff, 0, 1) : 1;
      const freq = Math.round(1400 + 1000 * proximity);
      const gain = Math.min(MAX_GAIN, clickGain * (0.75 + 0.45 * proximity));
      const delayMs = Math.round(cut * 1000);
      parts.push(
        `sine=frequency=${freq}:sample_rate=${SAMPLE_RATE}:duration=0.09,` +
          `afade=t=out:st=0:d=0.09,lowpass=f=${lowpassHz},volume=${fmt(gain)},` +
          `pan=stereo|c0=c0|c1=c0,adelay=${delayMs}:all=1[tick${i}]`
      );
      parts.push(
        `anoisesrc=d=0.025:c=white:a=0.6,highpass=f=2500,lowpass=f=${lowpassHz},` +
          `afade=t=out:st=0:d=0.025,volume=${fmt(gain * 0.7)},` +
          `pan=stereo|c0=c0|c1=c0,adelay=${delayMs}:all=1[transient${i}]`
      );
      tickLabels.push(`[tick${i}]`, `[transient${i}]`);
    });

    if (tickLabels.length > 0) {
      parts.push(
        `[musicbed]${tickLabels.join('')}amix=inputs=${1 + tickLabels.length}:duration=first:dropout_transition=0:normalize=0[mixed]`
      );
      parts.push(`[mixed]${tail}`);
    } else {
      parts.push(`[musicbed]${tail}`);
    }
    return {
      filterComplex: parts.join(';'),
      outputLabel: '[aout]',
      intro: plan.intro,
      reelDurationSec: D,
      dropSec: drop,
      payoffSec: payoff,
      clickCount: cuts.length,
      ducking,
      ...duckFields,
      description:
        `Diegetic arc: bed 0.30->0.38, breather dip to 0.16, crescendo to 0.88 at payoff ${fmt(payoff)}s; ` +
        `${cuts.length} beat click(s) on cuts (shot-distance gain ${clickGain}, lowpass ${lowpassHz} Hz).${beatNote} ${duckingDisclosure}${extraNote}`,
      beatAlignedDrop,
    };
  }

  // straight
  const straightVol = volumeFilter(
    [
      { t: 0, gain: 0.82 },
      { t: D, gain: 0.82 },
    ],
    voiceWindows,
    duckEnvelopeGain
  );
  const filterComplex = [
    `${head},atrim=end=${fmt(D)},asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.8,${straightVol}[bed]`,
    `[bed]${tail}`,
  ].join(';');
  return {
    filterComplex,
    outputLabel: '[aout]',
    intro: 'straight',
    reelDurationSec: D,
    dropSec: drop,
    payoffSec: payoff,
    clickCount: 0,
    ducking,
    ...duckFields,
    description: `Straight bed: 0.8s fade-in, level 0.82, fade-out at the end.${beatNote} ${duckingDisclosure}${extraNote}`,
    beatAlignedDrop,
  };
}

/**
 * Render-side alternative to the pre-ducked envelope: a
 * sidechaincompress fragment the coordinator could splice into
 * serverRender's mix instead. Do NOT stack both ducking methods.
 * Labels are parameters so it composes with existing render labels.
 */
export function buildSidechainDuckFragment(params: {
  musicLabel: string; // e.g. '[am]'
  voiceLabel: string; // e.g. '[av]'
  outLabel: string; // e.g. '[aducked]'
  threshold?: number;
  ratio?: number;
}): string {
  // Labels are spliced into a filter graph: anything but a plain
  // [label] is filter-graph injection and is rejected, not escaped
  // into a graph the caller did not ask for (batch36).
  const snap = pick84(params ?? {}, ['musicLabel', 'voiceLabel', 'outLabel', 'threshold', 'ratio']);
  if (!snap) throw new TypeError('sidechain params corrupt (withheld)');
  params = snap;
  const LABEL = /^\[[A-Za-z0-9][A-Za-z0-9_-]{0,63}\]$/;
  const labels = [params?.musicLabel, params?.voiceLabel, params?.outLabel];
  if (labels.some((l) => typeof l !== 'string' || !LABEL.test(l))) {
    throw new TypeError('sidechain labels must be plain [label] stream labels');
  }
  if (new Set(labels).size !== labels.length || labels.includes('[scvoice]') || labels.includes('[scmix]')) {
    throw new TypeError('sidechain labels must be distinct and not reserved ([scvoice]/[scmix])');
  }
  const threshold = fin(params.threshold) ? clamp(params.threshold, 0.001, 1) : 0.02;
  const ratio = fin(params.ratio) ? clamp(params.ratio, 1, 20) : 8;
  return (
    `${params.voiceLabel}asplit=2[scvoice][scmix];` +
    `${params.musicLabel}[scvoice]sidechaincompress=threshold=${fmt(threshold)}:ratio=${fmt(ratio)}` +
    `:attack=20:release=250:makeup=1${params.outLabel}`
  );
}

export interface ArrangedBgm extends BgmFilterGraph {
  outputPath: string;
  musicPath: string;
}

/**
 * Arranges a music file into a reel-length WAV per the plan.
 * The input is stream-looped (short tracks loop, long tracks trim via
 * the graph), so any sourced duration works. Throws with ffmpeg's
 * stderr tail on failure; never writes a partial claim of success.
 */
export async function arrangeBgm(params: {
  musicPath: string;
  outputPath: string;
  plan: BgmArrangePlan;
  ffmpegPath?: string;
  timeoutMs?: number;
}): Promise<ArrangedBgm> {
  const snap = pick84(params ?? {}, ['musicPath', 'outputPath', 'plan', 'ffmpegPath', 'timeoutMs']);
  if (!snap) throw new Error('BGM arrange params corrupt — withheld');
  params = snap;
  // Batch 84: safe local paths only — dash/URL music or output
  // paths never reach ffmpeg, and path text is never echoed.
  if (!isSafeLocalStagedPath(params.musicPath)
    || !isSafeLocalStagedPath(params.outputPath)
    || (params.ffmpegPath !== undefined && !isSafeLocalStagedPath(params.ffmpegPath))) {
    throw new Error('BGM arrange path is not a safe local path (withheld)');
  }
  const timeoutMs = fin(params.timeoutMs) && params.timeoutMs >= 0
    ? Math.min(180_000, params.timeoutMs) : 140_000;
  const arrangeDeadlineAtMs = Date.now() + timeoutMs;
  const arrangeRemainingMs = () => Math.max(0, arrangeDeadlineAtMs - Date.now());
  buildBgmFilterGraph(params.plan);
  if (!fs.existsSync(params.musicPath)) {
    throw new Error('BGM music file not found (path withheld)');
  }
  let plan = snapPlan84(params.plan) as BgmArrangePlan;
  let beatAnalysisNote = '';
  if (!plan.beatTimestampsSec?.length && plan.analyzeBeats !== false) {
    try {
      const analysis = await analyzeBgmFile({
        filePath: params.musicPath,
        ffmpegPath: params.ffmpegPath,
        timeoutMs: arrangeRemainingMs(),
      });
      const bpmOk = fin(analysis.bpm) && analysis.bpm >= 40 && analysis.bpm <= 220;
      const confOk = fin(analysis.bpmConfidence)
        && analysis.bpmConfidence >= 0 && analysis.bpmConfidence <= 1;
      const beats = Array.isArray(analysis.beatTimestampsSec)
        ? analysis.beatTimestampsSec.slice(0, 2000).filter(
          (b) => fin(b) && b >= 0 && b <= 3600) : [];
      if (bpmOk && confOk && beats.length > 0) {
        plan = { ...plan, beatTimestampsSec: beats, bpm: analysis.bpm };
        beatAnalysisNote = ` Beats measured from track: ${Math.round((analysis.bpm as number) * 10) / 10} BPM (confidence ${Math.round(analysis.bpmConfidence * 100)}%).`;
      } else {
        beatAnalysisNote = ' No tempo detected in track; drop not beat-aligned.';
      }
    } catch {
      beatAnalysisNote = ' Beat analysis unavailable; drop not beat-aligned.';
    }
  }
  const graph = buildBgmFilterGraph(plan);
  const args = [
    '-y', '-v', 'error',
    '-stream_loop', '-1',
    '-i', params.musicPath,
    '-filter_complex', graph.filterComplex,
    '-map', graph.outputLabel,
    '-t', fmt(graph.reelDurationSec),
    '-ar', String(SAMPLE_RATE),
    '-ac', '2',
    '-c:a', 'pcm_s16le',
    params.outputPath,
  ];
  try {
    await execFileAsync(params.ffmpegPath ?? 'ffmpeg', args, {
      timeout: Math.max(500, Math.min(120_000, arrangeRemainingMs())),
      maxBuffer: 4 * 1024 * 1024,
    });
  } catch (err) {
    const raw = (err as { stderr?: unknown })?.stderr;
    const stderr = typeof raw === 'string'
      ? safeScreenedText(raw.slice(-2000).split('\n').slice(-3).join(' '), 300, '') : '';
    throw new Error(`ffmpeg BGM arrange failed${stderr ? `: ${stderr}` : ' (detail withheld)'}`);
  }
  if (!fs.existsSync(params.outputPath) || fs.statSync(params.outputPath).size < 1024) {
    throw new Error('ffmpeg BGM arrange produced no usable output file.');
  }
  return {
    ...graph,
    description: graph.description + beatAnalysisNote,
    outputPath: params.outputPath,
    musicPath: params.musicPath,
  };
}

/**
 * Measures mean/max volume (dBFS) of a file segment via ffmpeg
 * volumedetect. Honest nulls when the segment is silent/unmeasurable.
 * Batch 84: preFilter is ONE allowlisted highpass/lowpass with a
 * numeric frequency (movie=/etc/passwd can never splice in), the
 * input is a safe local path, and seeks are bounded.
 */
export async function measureAudioSegmentDb(params: {
  filePath: string;
  startSec?: number;
  endSec?: number;
  /** Allowlisted extra filter, e.g. 'highpass=f=4000' for brightness. */
  preFilter?: string;
  ffmpegPath?: string;
  timeoutMs?: number;
}): Promise<{ meanDb: number | null; maxDb: number | null }> {
  const snap = pick84(params ?? {}, ['filePath', 'startSec', 'endSec', 'preFilter', 'ffmpegPath', 'timeoutMs']);
  if (!snap) throw new Error('measure params corrupt — withheld');
  params = snap;
  if (!isSafeLocalStagedPath(params.filePath)
    || (params.ffmpegPath !== undefined && !isSafeLocalStagedPath(params.ffmpegPath))) {
    throw new Error('measure input is not a safe local path (withheld)');
  }
  let preFilter = '';
  if (params.preFilter !== undefined && params.preFilter !== '') {
    const rawFilter = typeof params.preFilter === 'string'
      ? params.preFilter.trim() : '';
    const m = /^(highpass|lowpass)=f=(\d+(?:\.\d+)?)$/.exec(rawFilter);
    const vol = /^volume=(\d+(?:\.\d+)?)$/.exec(rawFilter);
    const freq = m ? Number(m[2]) : NaN;
    const gain = vol ? Number(vol[1]) : NaN;
    if (m && Number.isFinite(freq) && freq >= 20 && freq <= 20_000) {
      preFilter = `${m[1]}=f=${fmt(freq)},`;
    } else if (vol && Number.isFinite(gain) && gain >= 0 && gain <= 1) {
      preFilter = `volume=${fmt(gain)},`;
    } else {
      throw new Error('measure preFilter is not in the allowlist (withheld)');
    }
  }
  const start = fin(params.startSec) && params.startSec > 0
    && params.startSec <= 3600 ? params.startSec : 0;
  if (params.startSec !== undefined && (!fin(params.startSec)
    || params.startSec < 0 || params.startSec > 3600)) {
    throw new Error('measure startSec corrupt/out of range (withheld)');
  }
  if (params.endSec !== undefined && (!fin(params.endSec)
    || params.endSec <= start || params.endSec > 3600)) {
    throw new Error('measure endSec corrupt/out of range (withheld)');
  }
  const args = ['-v', 'info', '-ss', fmt(start)];
  if (fin(params.endSec)) {
    args.push('-t', fmt(Math.max(0.01, params.endSec - start)));
  }
  args.push('-i', params.filePath, '-af', `${preFilter}volumedetect`, '-f', 'null', '-');
  const timeout = fin(params.timeoutMs) && params.timeoutMs > 0
    ? Math.min(60_000, Math.max(500, params.timeoutMs)) : 60_000;
  const { stderr } = await execFileAsync(params.ffmpegPath ?? 'ffmpeg', args, {
    timeout, maxBuffer: 4 * 1024 * 1024,
  });
  const scan = typeof stderr === 'string' ? stderr.slice(-200_000) : '';
  const db = (re: RegExp): number | null => {
    const m = re.exec(scan);
    const v = m ? Number(m[1]) : NaN;
    return Number.isFinite(v) && v >= -120 && v <= 10 ? v : null;
  };
  return {
    meanDb: db(/mean_volume:\s*(-?[\d.]+) dB/),
    maxDb: db(/max_volume:\s*(-?[\d.]+) dB/),
  };
}
