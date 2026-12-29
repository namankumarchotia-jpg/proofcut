/**
 * Batch 24A — dry audits specced (not built) in
 * docs/batch23-new-options.md (14 Dec 2026):
 *   1. audio-hook audit (first 0.5s),
 *   2. first-frame / hook-frame audit (metadata only),
 *   3. save-worthy checklist frame (in-reel variant).
 *
 * Local only, zero quota, no publish path. Honesty rules, same as
 * reelFinishOptions.ts / soundPlanAudit.ts:
 *   - every threshold is a disclosed planning heuristic, exported
 *     below, never a measured retention/score claim;
 *   - missing or invalid data is `unmeasured`, NEVER a pass — an
 *     audit with an unmeasured core sub-check cannot return `pass`;
 *   - no ffmpeg / decode dependency here: the caller supplies
 *     decoded samples (or onset times) and levels;
 *   - no vision call is made: face/action are buyer-supplied /
 *     manually-reviewed flags with recorded provenance, or
 *     unmeasured. A vision pass is optional, costs quota per reel,
 *     and belongs behind human approval (see VISION_HOOK_NOTE);
 *   - analysis only: nothing here clears clip/music/brand rights,
 *     and every output feeds the human approval gate.
 */
import {
  contrastRatio, parseHex, WCAG_AA_LARGE_OR_NON_TEXT, WCAG_AA_TEXT,
} from './contrast';
import {
  LAYOUT_FRAME_H, LAYOUT_FRAME_W, coverSafeTextBox, coverSafeViolations, requireLayoutBox,
  type LayoutBox, type LayoutRect,
} from './layoutSafeZones';
import { APPROVAL_GATE_NOTE } from './reelFinishOptions';

export const BATCH24A_VERSION = 'batch24a-2026-12-14';
export { APPROVAL_GATE_NOTE };

export type AuditVerdict = 'pass' | 'warn' | 'fail' | 'unmeasured';

export interface Subcheck {
  name: string;
  status: AuditVerdict | 'not_applicable';
  detail: string;
}

/**
 * Verdict precedence: fail > unmeasured > warn > pass.
 * `unmeasured` outranks `warn` so a partly-measured audit is never
 * read as merely cautionary, and it can never collapse into `pass`.
 */
function combineVerdict(subchecks: Subcheck[]): AuditVerdict {
  if (subchecks.some((s) => s.status === 'fail')) return 'fail';
  if (subchecks.some((s) => s.status === 'unmeasured')) return 'unmeasured';
  if (subchecks.some((s) => s.status === 'warn')) return 'warn';
  return 'pass';
}

const issuesOf = (subchecks: Subcheck[]): string[] =>
  subchecks
    .filter((s) => s.status === 'fail' || s.status === 'warn' || s.status === 'unmeasured')
    .map((s) => s.detail);

const round = (n: number, dp = 3): number => {
  const f = 10 ** dp;
  return Math.round(n * f) / f;
};
const isFiniteNum = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v);

/* ------------------------------------------------------------------ */
/* 1. Audio-hook audit (first 0.5s)                                    */
/* ------------------------------------------------------------------ */

/**
 * Disclosed thresholds (planning heuristics, not perceptual science):
 *   dead air        leading near-silence > 150ms fails (batch-23 spec)
 *   silence floor   |sample| below -45 dBFS counts as silence
 *   onset energy    peak in 0..0.5s: < -30 dBFS fail, < -20 warn
 *   first word      start > 250ms warn, > 400ms fail (voice hook late
 *                   even if BGM fills the gap sonically)
 *   BGM masking     voice-minus-BGM margin in the first-word window:
 *                   < 6 dB fail, 6..12 dB warn, >= 12 dB pass
 */
export const AUDIO_HOOK_THRESHOLDS = {
  windowSec: 0.5,
  deadAirMaxMs: 150,
  silenceDbfs: -45,
  onsetPeakFailDbfs: -30,
  onsetPeakWarnDbfs: -20,
  firstWordWarnMs: 250,
  firstWordFailMs: 400,
  bgmMarginFailDb: 6,
  bgmMarginWarnDb: 12,
  clippingPeak: 0.999,
} as const;

export interface AudioHookInput {
  /**
   * Decoded mono samples of the rendered mix, nominally -1..1,
   * starting at t=0. Caller decodes (e.g. ffmpeg upstream); this
   * module has no decode dependency. A mix alone cannot separate
   * BGM from voice — masking needs the separate levels below.
   */
  samples?: Float32Array | readonly number[] | null;
  sampleRate?: number | null;
  /**
   * Fallback when no samples: detected onset times (sec from t=0).
   * Dead air can be read from these; onset energy cannot.
   */
  onsetTimesSec?: readonly number[] | null;
  /** Start of the first spoken word, sec from t=0. */
  firstWordStartSec?: number | null;
  /** Explicit BGM presence. false = masking not applicable. */
  hasBgm?: boolean | null;
  /** BGM RMS level (dBFS) across the first-word window, if measured. */
  bgmLevelDbfs?: number | null;
  /** Voice RMS level (dBFS) across the first-word window, if measured. */
  voiceLevelDbfs?: number | null;
}

export interface AudioHookAudit {
  verdict: AuditVerdict;
  subchecks: Subcheck[];
  issues: string[];
  /** Leading near-silence before first onset, ms. Null = unmeasured. */
  deadAirMs: number | null;
  /** First onset time, sec. Null = none in window / unmeasured. */
  onsetSec: number | null;
  /** Peak / RMS of the mix in 0..0.5s, dBFS. Null = unmeasured. */
  peakDbfs: number | null;
  rmsDbfs: number | null;
  /** Voice-minus-BGM margin, dB. Null = unmeasured / no BGM. */
  bgmMarginDb: number | null;
  /** Seconds of supplied audio actually covering the window. */
  coverageSec: number | null;
  disclosure: string;
  approvalGate: string;
}

const ampToDbfs = (amp: number): number =>
  amp <= 0 ? -Infinity : round(20 * Math.log10(amp), 1);

export function auditAudioHook(input: AudioHookInput | null | undefined): AudioHookAudit {
  const T = AUDIO_HOOK_THRESHOLDS;
  const subchecks: Subcheck[] = [];
  let deadAirMs: number | null = null;
  let onsetSec: number | null = null;
  let peakDbfs: number | null = null;
  let rmsDbfs: number | null = null;
  let coverageSec: number | null = null;

  const samples = input?.samples ?? null;
  const sampleRate = input?.sampleRate ?? null;
  const hasUsableSamples =
    samples !== null && samples.length > 0 && isFiniteNum(sampleRate) && sampleRate > 0;

  if (hasUsableSamples) {
    const sr = sampleRate as number;
    const windowCount = Math.min(samples.length, Math.ceil(T.windowSec * sr));
    coverageSec = round(samples.length / sr, 3);
    const silenceAmp = 10 ** (T.silenceDbfs / 20);
    let firstLoud = -1;
    let peak = 0;
    let sumSq = 0;
    let sawNonFinite = false;
    for (let i = 0; i < windowCount; i++) {
      const v = samples[i];
      if (!Number.isFinite(v)) { sawNonFinite = true; continue; }
      const a = Math.abs(v);
      if (a > peak) peak = a;
      sumSq += v * v;
      if (firstLoud < 0 && a >= silenceAmp) firstLoud = i;
    }
    if (sawNonFinite) {
      subchecks.push({
        name: 'samples', status: 'unmeasured',
        detail: 'samples contain non-finite values — onset/dead-air read is unreliable, treated as unmeasured',
      });
    } else {
      peakDbfs = ampToDbfs(peak);
      rmsDbfs = ampToDbfs(Math.sqrt(sumSq / windowCount));
      if (firstLoud < 0) {
        deadAirMs = round((windowCount / sr) * 1000, 1);
        subchecks.push({
          name: 'dead_air', status: 'fail',
          detail: `no onset at/above ${T.silenceDbfs} dBFS in the first ${T.windowSec}s — the hook window is silent`,
        });
      } else {
        onsetSec = round(firstLoud / sr, 3);
        deadAirMs = round((firstLoud / sr) * 1000, 1);
        subchecks.push(deadAirMs > T.deadAirMaxMs
          ? {
              name: 'dead_air', status: 'fail',
              detail: `dead air ${deadAirMs}ms before first onset exceeds ${T.deadAirMaxMs}ms — trim the head or start voice/BGM at t=0`,
            }
          : {
              name: 'dead_air', status: 'pass',
              detail: `first onset at ${deadAirMs}ms (limit ${T.deadAirMaxMs}ms)`,
            });
      }
      subchecks.push(
        peakDbfs < T.onsetPeakFailDbfs
          ? {
              name: 'onset_energy', status: 'fail',
              detail: `onset peak ${peakDbfs} dBFS in first ${T.windowSec}s below ${T.onsetPeakFailDbfs} dBFS — hook is effectively inaudible`,
            }
          : peakDbfs < T.onsetPeakWarnDbfs
            ? {
                name: 'onset_energy', status: 'warn',
                detail: `onset peak ${peakDbfs} dBFS in first ${T.windowSec}s below ${T.onsetPeakWarnDbfs} dBFS — weak opening level`,
              }
            : {
                name: 'onset_energy', status: 'pass',
                detail: `onset peak ${peakDbfs} dBFS, RMS ${rmsDbfs} dBFS in first ${T.windowSec}s`,
              },
      );
      if (peak >= T.clippingPeak) {
        subchecks.push({
          name: 'clipping', status: 'warn',
          detail: `peak ${peakDbfs} dBFS in hook window is at/near full scale — check for clipping/distortion`,
        });
      }
      if (coverageSec < T.windowSec) {
        subchecks.push({
          name: 'coverage', status: 'unmeasured',
          detail: `supplied audio covers only ${coverageSec}s of the ${T.windowSec}s hook window — remainder unmeasured`,
        });
      }
    }
  } else if (input?.onsetTimesSec && input.onsetTimesSec.length > 0) {
    const onsets = input.onsetTimesSec.filter(isFiniteNum).sort((a, b) => a - b);
    if (onsets.some((t) => t < 0)) {
      // Impossible onset: never clamp to 0ms/pass.
      subchecks.push({
        name: 'dead_air', status: 'fail',
        detail: `supplied onset time ${Math.min(...onsets)}s is negative — impossible onset, timing data is invalid and dead air is not credited`,
      });
    } else if (onsets.length === 0) {
      subchecks.push({
        name: 'dead_air', status: 'unmeasured',
        detail: 'onset times supplied but none finite — dead air unmeasured',
      });
    } else {
      onsetSec = round(onsets[0], 3);
      deadAirMs = round(Math.max(0, onsets[0]) * 1000, 1);
      subchecks.push(deadAirMs > T.deadAirMaxMs
        ? {
            name: 'dead_air', status: 'fail',
            detail: `dead air ${deadAirMs}ms before first supplied onset exceeds ${T.deadAirMaxMs}ms`,
          }
        : {
            name: 'dead_air', status: 'pass',
            detail: `first supplied onset at ${deadAirMs}ms (limit ${T.deadAirMaxMs}ms)`,
          });
    }
    if (onsets.length > 0 && onsets.length < input.onsetTimesSec.length) {
      subchecks.push({
        name: 'onset_data', status: 'unmeasured',
        detail: 'some supplied onset times are non-finite — onset data partly invalid, dead-air read is not fully credited',
      });
    }
    subchecks.push({
      name: 'onset_energy', status: 'unmeasured',
      detail: 'onset times without samples carry no amplitude — onset energy unmeasured, not assumed passing',
    });
  } else {
    subchecks.push({
      name: 'dead_air', status: 'unmeasured',
      detail: samples !== null && samples.length > 0
        ? 'samples supplied without a valid sampleRate — timing unmeasured'
        : 'no samples or onset data supplied — dead air and onset energy unmeasured, never assumed passing',
    });
    subchecks.push({
      name: 'onset_energy', status: 'unmeasured',
      detail: 'no samples supplied — onset energy unmeasured',
    });
  }

  // First-word timing.
  const fw = input?.firstWordStartSec ?? null;
  if (!isFiniteNum(fw) || fw < 0) {
    subchecks.push({
      name: 'first_word', status: 'unmeasured',
      detail: 'first-word timing not supplied — voice-hook latency unmeasured',
    });
  } else {
    const fwMs = round(fw * 1000, 1);
    subchecks.push(
      fwMs > T.firstWordFailMs
        ? {
            name: 'first_word', status: 'fail',
            detail: `first word starts at ${fwMs}ms, past the ${T.firstWordFailMs}ms limit — the spoken hook lands late`,
          }
        : fwMs > T.firstWordWarnMs
          ? {
              name: 'first_word', status: 'warn',
              detail: `first word starts at ${fwMs}ms, past the ${T.firstWordWarnMs}ms target`,
            }
          : {
              name: 'first_word', status: 'pass',
              detail: `first word starts at ${fwMs}ms (target <= ${T.firstWordWarnMs}ms)`,
            },
    );
  }

  // BGM masking of the first word: needs separate stem levels; the
  // rendered mix alone cannot separate bed from voice.
  let bgmMarginDb: number | null = null;
  if (input?.hasBgm === false) {
    subchecks.push({
      name: 'bgm_masking', status: 'not_applicable',
      detail: 'no BGM declared — masking not applicable (bed absence itself is soundPlanAudit territory)',
    });
  } else if (isFiniteNum(input?.bgmLevelDbfs) && isFiniteNum(input?.voiceLevelDbfs)) {
    bgmMarginDb = round((input.voiceLevelDbfs as number) - (input.bgmLevelDbfs as number), 1);
    subchecks.push(
      bgmMarginDb < T.bgmMarginFailDb
        ? {
            name: 'bgm_masking', status: 'fail',
            detail: `voice-over-BGM margin ${bgmMarginDb} dB in the first-word window below ${T.bgmMarginFailDb} dB — BGM masks the first word; duck or delay the bed`,
          }
        : bgmMarginDb < T.bgmMarginWarnDb
          ? {
              name: 'bgm_masking', status: 'warn',
              detail: `voice-over-BGM margin ${bgmMarginDb} dB in the first-word window below the ${T.bgmMarginWarnDb} dB target`,
            }
          : {
              name: 'bgm_masking', status: 'pass',
              detail: `voice-over-BGM margin ${bgmMarginDb} dB in the first-word window (target >= ${T.bgmMarginWarnDb} dB)`,
            },
    );
  } else {
    subchecks.push({
      name: 'bgm_masking', status: 'unmeasured',
      detail: 'separate BGM/voice levels for the first-word window not supplied — masking unmeasured (a mix alone cannot separate bed from voice)',
    });
  }

  return {
    verdict: combineVerdict(subchecks),
    subchecks,
    issues: issuesOf(subchecks),
    deadAirMs, onsetSec, peakDbfs, rmsDbfs, bgmMarginDb, coverageSec,
    disclosure:
      `Dry audio-hook audit of the first ${T.windowSec}s from caller-supplied samples/onsets/levels; ` +
      'no decode, no loudness/LUFS measurement, no intelligibility claim. Thresholds are disclosed ' +
      'planning heuristics. Analysis only — does not clear music/voice rights.',
    approvalGate: APPROVAL_GATE_NOTE,
  };
}

/* ------------------------------------------------------------------ */
/* 2. First-frame / hook-frame audit (dry metadata)                    */
/* ------------------------------------------------------------------ */

export const VISION_HOOK_NOTE =
  'Face/action via vision is OPTIONAL and quota-costing (one vision call per reel); ' +
  'this dry audit never calls it. Run vision only on human approval, or supply ' +
  'buyer/manual flags with provenance.';

/**
 * Disclosed thresholds (planning heuristics):
 *   hook text   0 words fail (nothing to read sound-off),
 *               8..10 words warn, > 10 fail (frame-0 glance budget)
 *   safe band   cover∩safe box from layoutSafeZones (x 120..888,
 *               y 480..1248 at 1080x1920) — unchanged audit bands
 *   contrast    WCAG AA via contrast.ts (4.5 text / 3 large)
 *   face/action neither present = warn only (a text-only hook can
 *               still work); unknown = unmeasured, never credited
 */
export const FIRST_FRAME_THRESHOLDS = {
  hookWordsWarn: 8,
  hookWordsFail: 10,
} as const;

export interface FirstFrameInput {
  /** Text rendered on frame 0 (hook card / cover line). */
  hookText?: string | null;
  /** Hook-text rect in frame pixels; label defaults to 'hook text'. */
  textRect?: (Omit<LayoutRect, 'label'> & { label?: string }) | null;
  frameW?: number;
  frameH?: number;
  /** #rrggbb hook text and effective background, if known. */
  textHex?: string | null;
  backgroundHex?: string | null;
  largeText?: boolean;
  facePresent?: boolean | null;
  actionPresent?: boolean | null;
  /**
   * Provenance of face/action flags. Flags without provenance are
   * not credited — an unlabelled boolean is not evidence.
   */
  flagsSource?: 'buyer_supplied' | 'manual_review' | null;
}

export interface FirstFrameAudit {
  verdict: AuditVerdict;
  subchecks: Subcheck[];
  issues: string[];
  hookWordCount: number | null;
  contrastRatio: number | null;
  safeBox: LayoutBox | null;
  visionNote: string;
  disclosure: string;
  approvalGate: string;
}

export function auditFirstFrame(input: FirstFrameInput | null | undefined): FirstFrameAudit {
  const T = FIRST_FRAME_THRESHOLDS;
  const frameW = isFiniteNum(input?.frameW) && (input.frameW as number) > 0
    ? (input.frameW as number) : LAYOUT_FRAME_W;
  const frameH = isFiniteNum(input?.frameH) && (input.frameH as number) > 0
    ? (input.frameH as number) : LAYOUT_FRAME_H;
  const safeBox = coverSafeTextBox(frameW, frameH);
  const subchecks: Subcheck[] = [];

  // Hook text word count.
  let hookWordCount: number | null = null;
  if (typeof input?.hookText !== 'string') {
    subchecks.push({
      name: 'hook_text', status: 'unmeasured',
      detail: 'frame-0 hook text not supplied — sound-off hook unmeasured',
    });
  } else {
    // Only tokens carrying a letter/digit (any script) are words:
    // "!!!" is zero words of hook, not one.
    const words = input.hookText.trim().split(/\s+/)
      .filter((w) => /[\p{L}\p{N}]/u.test(w));
    hookWordCount = words.length;
    subchecks.push(
      hookWordCount === 0
        ? {
            name: 'hook_text', status: 'fail',
            detail: 'frame 0 carries no hook words (empty or punctuation-only) — nothing to read sound-off or on the profile grid',
          }
        : hookWordCount > T.hookWordsFail
          ? {
              name: 'hook_text', status: 'fail',
              detail: `hook text is ${hookWordCount} words, over the ${T.hookWordsFail}-word frame-0 glance budget — cut to the stake`,
            }
          : hookWordCount >= T.hookWordsWarn
            ? {
                name: 'hook_text', status: 'warn',
                detail: `hook text is ${hookWordCount} words (target under ${T.hookWordsWarn}) for a frame-0 glance`,
              }
            : {
                name: 'hook_text', status: 'pass',
                detail: `hook text ${hookWordCount} word(s), inside the frame-0 glance budget`,
              },
    );
  }

  // Safe-band placement (cover ∩ safe, layoutSafeZones bands).
  if (!safeBox) {
    subchecks.push({
      name: 'safe_band', status: 'unmeasured',
      detail: `frame ${frameW}x${frameH} too small/corrupt for a cover∩safe box — placement unmeasured (batch 30)`,
    });
  } else if (!input?.textRect) {
    subchecks.push({
      name: 'safe_band', status: 'unmeasured',
      detail: `hook-text rect not supplied — placement inside the cover∩safe box (x ${safeBox.x}..${safeBox.right}, y ${safeBox.y}..${safeBox.bottom} at ${frameW}x${frameH}) unmeasured`,
    });
  } else {
    const violations = coverSafeViolations(
      { label: input.textRect.label ?? 'hook text', ...input.textRect },
      frameW, frameH,
    );
    subchecks.push(violations.length
      ? { name: 'safe_band', status: 'fail', detail: violations.join('; ') }
      : {
          name: 'safe_band', status: 'pass',
          detail: `hook text inside cover∩safe box (x ${safeBox.x}..${safeBox.right}, y ${safeBox.y}..${safeBox.bottom} at ${frameW}x${frameH})`,
        });
  }

  // Contrast from supplied colours only.
  let ratio: number | null = null;
  if (input?.textHex && input?.backgroundHex) {
    // Batch 48A: contrast degrades null on garbage — unmeasured.
    const fg = parseHex(input.textHex); const bg = parseHex(input.backgroundHex);
    const rawRatio = fg && bg ? contrastRatio(fg, bg) : null;
    if (rawRatio === null) {
      subchecks.push({
        name: 'contrast', status: 'unmeasured',
        detail: 'unparseable hook-text colours — contrast unmeasured, not assumed passing',
      });
    } else {
      ratio = round(rawRatio, 2);
      const need = input.largeText ? WCAG_AA_LARGE_OR_NON_TEXT : WCAG_AA_TEXT;
      subchecks.push(ratio < need
        ? {
            name: 'contrast', status: 'fail',
            detail: `hook-text contrast ${ratio}:1 below WCAG AA ${need}:1 on the supplied colours`,
          }
        : {
            name: 'contrast', status: 'pass',
            detail: `hook-text contrast ${ratio}:1 meets WCAG AA ${need}:1 on the supplied colours`,
          });
    }
  } else {
    subchecks.push({
      name: 'contrast', status: 'unmeasured',
      detail: 'hook-text/background colours not supplied — contrast unmeasured, not assumed passing',
    });
  }

  // Face / action presence: buyer/manual flags or unmeasured.
  const face = input?.facePresent ?? null;
  const action = input?.actionPresent ?? null;
  if (typeof face !== 'boolean' && typeof action !== 'boolean') {
    subchecks.push({
      name: 'face_action', status: 'unmeasured',
      detail: 'face/action presence unknown — supply buyer/manual flags or approve a quota-costing vision pass; not credited dry',
    });
  } else if (!input?.flagsSource) {
    subchecks.push({
      name: 'face_action', status: 'unmeasured',
      detail: 'face/action flags supplied without provenance (buyer_supplied/manual_review) — not credited as evidence',
    });
  } else if (face === true || action === true) {
    subchecks.push({
      name: 'face_action', status: 'pass',
      detail: `${face === true ? 'face' : 'action'} present on frame 0 (${input.flagsSource} flag)`,
    });
  } else if (face === false && action === false) {
    subchecks.push({
      name: 'face_action', status: 'warn',
      detail: `no face and no action on frame 0 (${input.flagsSource} flags) — static opening; the hook text must carry the stop`,
    });
  } else {
    subchecks.push({
      name: 'face_action', status: 'unmeasured',
      detail: 'only one of face/action is known and it is absent — the other remains unmeasured',
    });
  }

  return {
    verdict: combineVerdict(subchecks),
    subchecks,
    issues: issuesOf(subchecks),
    hookWordCount,
    contrastRatio: ratio,
    safeBox,
    visionNote: VISION_HOOK_NOTE,
    disclosure:
      'Dry metadata audit of frame 0 only — no image was inspected and no vision quota was spent. ' +
      'Contrast uses supplied colours (effective background after any backing is the caller\u2019s read). ' +
      'Thresholds are disclosed planning heuristics, not a stop-rate prediction.',
    approvalGate: APPROVAL_GATE_NOTE,
  };
}

/* ------------------------------------------------------------------ */
/* 3. Save-worthy checklist frame (in-reel)                            */
/* ------------------------------------------------------------------ */

/**
 * Disclosed planning defaults:
 *   reading speed 15 chars/sec (slower than the 17 cps caption warn
 *                 in reelFinishOptions — a checklist is scanned and
 *                 screenshotted, not read in sync with speech)
 *   hold formula  base 1.2s orient + chars/15, clamped 2.5..7s;
 *                 past 7s the frame is capped and the overflow must
 *                 split (second frame / companion carousel), never
 *                 silently truncated
 *   item cap      7 items per frame inside the cover∩safe box
 *   item length   > 48 chars warns (wraps/shrinks at 40px item type)
 */
export const CHECKLIST_FRAME = {
  charsPerSec: 15,
  baseHoldSec: 1.2,
  minHoldSec: 2.5,
  maxHoldSec: 7,
  itemCap: 7,
  itemCharsWarn: 48,
  titleHeightPx: 96,
  titleGapPx: 24,
  itemHeightPx: 72,
  itemGapPx: 16,
  titleFontPx: 54,
  itemFontPx: 40,
} as const;

export interface ChecklistFrameInput {
  title?: string | null;
  items?: readonly string[] | null;
  frameW?: number;
  frameH?: number;
  /** Override reading speed; disclosed in the plan when used. */
  charsPerSec?: number;
}

export interface ChecklistFramePlan {
  verdict: AuditVerdict;
  subchecks: Subcheck[];
  issues: string[];
  /** Items rendered on this frame (first `itemCap`), blanks removed. */
  displayedItems: string[];
  /** Items that do NOT fit this frame — never silently dropped. */
  overflowItems: string[];
  /** Frames needed if split at the cap (1 = fits). */
  framesNeeded: number;
  totalChars: number;
  charsPerSec: number;
  /** Uncapped hold from the disclosed formula, sec. */
  computedHoldSec: number;
  /** Hold to render (clamped); 0 when there is nothing to show. */
  holdDurationSec: number;
  holdCapped: boolean;
  /** Screenshot-safe layout, all rects inside the cover∩safe box. */
  layout: {
    safeBox: LayoutBox;
    titleRect: LayoutRect;
    itemRects: LayoutRect[];
    titleFontPx: number;
    itemFontPx: number;
    /** Internal check: layoutSafeZones violations of the spec itself. */
    violations: string[];
  };
  disclosure: string;
  approvalGate: string;
}

export function planChecklistFrame(
  input: ChecklistFrameInput | null | undefined,
): ChecklistFramePlan {
  const C = CHECKLIST_FRAME;
  const frameW = isFiniteNum(input?.frameW) && (input.frameW as number) > 0
    ? (input.frameW as number) : LAYOUT_FRAME_W;
  const frameH = isFiniteNum(input?.frameH) && (input.frameH as number) > 0
    ? (input.frameH as number) : LAYOUT_FRAME_H;
  const sx = frameW / LAYOUT_FRAME_W;
  const sy = frameH / LAYOUT_FRAME_H;
  const safeBox = requireLayoutBox(coverSafeTextBox(frameW, frameH), 'checklist frame');
  const charsPerSec = isFiniteNum(input?.charsPerSec) && (input.charsPerSec as number) > 0
    ? (input.charsPerSec as number) : C.charsPerSec;

  const layoutFor = (count: number) => {
    const titleRect: LayoutRect = {
      label: 'checklist title',
      x: safeBox.x, y: safeBox.y, w: safeBox.w,
      h: Math.round(C.titleHeightPx * sy),
    };
    const itemRects: LayoutRect[] = Array.from({ length: count }, (_, i) => ({
      label: `checklist item ${i + 1}`,
      x: safeBox.x,
      y: Math.round(
        safeBox.y + (C.titleHeightPx + C.titleGapPx) * sy +
          i * (C.itemHeightPx + C.itemGapPx) * sy,
      ),
      w: safeBox.w,
      h: Math.round(C.itemHeightPx * sy),
    }));
    const violations = [titleRect, ...itemRects].flatMap((r) =>
      coverSafeViolations(r, frameW, frameH));
    return {
      safeBox, titleRect, itemRects,
      titleFontPx: Math.round(C.titleFontPx * sx),
      itemFontPx: Math.round(C.itemFontPx * sx),
      violations,
    };
  };

  if (!input?.items) {
    const subchecks: Subcheck[] = [{
      name: 'items', status: 'unmeasured',
      detail: 'checklist items not supplied — hold duration and layout unmeasured, never assumed passing',
    }];
    return {
      verdict: 'unmeasured', subchecks, issues: issuesOf(subchecks),
      displayedItems: [], overflowItems: [], framesNeeded: 0,
      totalChars: 0, charsPerSec, computedHoldSec: 0, holdDurationSec: 0,
      holdCapped: false, layout: layoutFor(0),
      disclosure: 'No checklist supplied; nothing planned.',
      approvalGate: APPROVAL_GATE_NOTE,
    };
  }

  const subchecks: Subcheck[] = [];
  const cleaned = input.items.map((s) => s.trim()).filter(Boolean);
  const blankCount = input.items.length - cleaned.length;
  if (blankCount > 0) {
    subchecks.push({
      name: 'items', status: 'warn',
      detail: `${blankCount} blank checklist item(s) removed before planning`,
    });
  }
  if (cleaned.length === 0) {
    subchecks.push({
      name: 'items', status: 'fail',
      detail: 'checklist has no items — a save frame with nothing to save',
    });
    return {
      verdict: combineVerdict(subchecks), subchecks, issues: issuesOf(subchecks),
      displayedItems: [], overflowItems: [], framesNeeded: 0,
      totalChars: 0, charsPerSec, computedHoldSec: 0, holdDurationSec: 0,
      holdCapped: false, layout: layoutFor(0),
      disclosure: 'Empty checklist; no frame planned.',
      approvalGate: APPROVAL_GATE_NOTE,
    };
  }
  // A title-less checklist never passes: the screenshot loses its
  // context and the reserved title rect/hold would be fiction.
  const titleText = (input.title ?? '').trim();
  if (!/[\p{L}\p{N}]/u.test(titleText)) {
    subchecks.push({
      name: 'title', status: 'warn',
      detail: 'checklist has no readable title — a screenshotted save frame needs its title to carry context; supply one (title rect is reserved in the layout but currently empty)',
    });
  } else {
    subchecks.push({
      name: 'title', status: 'pass',
      detail: `checklist title "${titleText}" present and counted in the reading hold`,
    });
  }
  const dupes = cleaned.filter((s, i) => cleaned.indexOf(s) !== i);
  if (dupes.length > 0) {
    subchecks.push({
      name: 'items', status: 'warn',
      detail: `duplicate checklist item(s): ${[...new Set(dupes)].join(' | ')}`,
    });
  }
  const longItems = cleaned.filter((s) => s.length > C.itemCharsWarn);
  if (longItems.length > 0) {
    subchecks.push({
      name: 'item_length', status: 'warn',
      detail: `${longItems.length} item(s) over ${C.itemCharsWarn} chars will wrap/shrink at ${C.itemFontPx}px item type — shorten to screenshot-scannable phrases`,
    });
  }

  const displayedItems = cleaned.slice(0, C.itemCap);
  const overflowItems = cleaned.slice(C.itemCap);
  const framesNeeded = Math.ceil(cleaned.length / C.itemCap);
  if (overflowItems.length > 0) {
    subchecks.push({
      name: 'item_cap', status: 'warn',
      detail:
        `${cleaned.length} items exceed the ${C.itemCap}-item frame cap: ${overflowItems.length} overflow ` +
        `(${overflowItems.join(' | ')}) — split across ${framesNeeded} frames or the companion carousel; ` +
        'overflow is disclosed here, never silently dropped or shrunk below readable size',
    });
  } else {
    subchecks.push({
      name: 'item_cap', status: 'pass',
      detail: `${cleaned.length} item(s) inside the ${C.itemCap}-item frame cap`,
    });
  }

  const titleChars = (input.title ?? '').trim().length;
  const totalChars = titleChars + displayedItems.reduce((t, s) => t + s.length, 0);
  const computedHoldSec = round(C.baseHoldSec + totalChars / charsPerSec, 2);
  const holdDurationSec = round(
    Math.min(C.maxHoldSec, Math.max(C.minHoldSec, computedHoldSec)), 2,
  );
  const holdCapped = computedHoldSec > C.maxHoldSec;
  subchecks.push(holdCapped
    ? {
        name: 'hold_duration', status: 'warn',
        detail:
          `reading hold computes to ${computedHoldSec}s (${totalChars} chars at ${charsPerSec} chars/sec + ${C.baseHoldSec}s orient), ` +
          `past the ${C.maxHoldSec}s cap — rendered hold capped at ${holdDurationSec}s; shorten items or split the frame ` +
          'so a screenshot/pause is a bonus, not a requirement',
      }
    : {
        name: 'hold_duration', status: 'pass',
        detail:
          `hold ${holdDurationSec}s from ${totalChars} chars at ${charsPerSec} chars/sec + ${C.baseHoldSec}s orient ` +
          `(clamped ${C.minHoldSec}..${C.maxHoldSec}s)`,
      });

  const layout = layoutFor(displayedItems.length);
  subchecks.push(layout.violations.length
    ? {
        name: 'layout', status: 'fail',
        detail: `checklist layout spec itself violates the cover∩safe box: ${layout.violations.join('; ')}`,
      }
    : {
        name: 'layout', status: 'pass',
        detail:
          `title + ${displayedItems.length} item row(s) inside cover∩safe box ` +
          `(x ${safeBox.x}..${safeBox.right}, y ${safeBox.y}..${safeBox.bottom} at ${frameW}x${frameH}) — ` +
          'screenshot-safe: no row under platform UI or the profile-grid crop',
      });

  return {
    verdict: combineVerdict(subchecks),
    subchecks,
    issues: issuesOf(subchecks),
    displayedItems, overflowItems, framesNeeded,
    totalChars, charsPerSec, computedHoldSec, holdDurationSec, holdCapped,
    layout,
    disclosure:
      `In-reel checklist frame plan at disclosed defaults (${charsPerSec} chars/sec reading speed` +
      `${charsPerSec !== C.charsPerSec ? ', caller-overridden' : ''}, ${C.itemCap}-item cap, ` +
      `${C.minHoldSec}..${C.maxHoldSec}s hold clamp). Planning heuristic only — not a save-rate ` +
      'prediction. Item text is buyer/script-supplied; this plan invents no items.',
    approvalGate: APPROVAL_GATE_NOTE,
  };
}

/* ------------------------------------------------------------------ */
/* Combined summary                                                    */
/* ------------------------------------------------------------------ */

export interface Batch24aInput {
  audio?: AudioHookInput | null;
  firstFrame?: FirstFrameInput | null;
  checklist?: ChecklistFrameInput | null;
}

export interface Batch24aSummary {
  version: string;
  audio: AudioHookAudit;
  firstFrame: FirstFrameAudit;
  checklist: ChecklistFramePlan;
  /** Worst of the three verdicts (fail > unmeasured > warn > pass). */
  verdict: AuditVerdict;
  counts: Record<AuditVerdict, number>;
  summary: string;
  disclosure: string;
  approvalGate: string;
}

/**
 * Run all three dry audits. A missing section is audited as
 * unmeasured (never skipped into a pass); callers who genuinely do
 * not want a section should read that section's verdict separately
 * rather than the combined one.
 */
export function auditBatch24a(input: Batch24aInput | null | undefined): Batch24aSummary {
  const audio = auditAudioHook(input?.audio ?? null);
  const firstFrame = auditFirstFrame(input?.firstFrame ?? null);
  const checklist = planChecklistFrame(input?.checklist ?? null);
  const verdicts = [audio.verdict, firstFrame.verdict, checklist.verdict];
  const counts: Record<AuditVerdict, number> = {
    pass: 0, warn: 0, fail: 0, unmeasured: 0,
  };
  for (const v of verdicts) counts[v] += 1;
  const verdict: AuditVerdict = counts.fail > 0 ? 'fail'
    : counts.unmeasured > 0 ? 'unmeasured'
      : counts.warn > 0 ? 'warn' : 'pass';
  return {
    version: BATCH24A_VERSION,
    audio, firstFrame, checklist, verdict, counts,
    summary:
      `Batch 24A dry audits: audio-hook ${audio.verdict}, first-frame ${firstFrame.verdict}, ` +
      `checklist frame ${checklist.verdict} — combined ${verdict}. ` +
      (verdict === 'pass'
        ? 'All measured sub-checks pass at disclosed thresholds.'
        : 'See per-audit issues; unmeasured means evidence was not supplied, not that it passed.'),
    disclosure:
      'Dry, local, zero-quota audits. No vision call, no audio decode, no publish path. ' +
      'Thresholds are disclosed planning heuristics, not measured performance or scores. ' +
      'Analysis only — licence/source records for every clip, image and track still govern export.',
    approvalGate: APPROVAL_GATE_NOTE,
  };
}
