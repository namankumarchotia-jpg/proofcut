/**
 * Sound-off caption presence / safe-zone check (18 Dec 2026 panel
 * defect, part 3/3). Finance sound-off fell to 4 (was 8/9 earlier)
 * with text cards 3/5; fitness scene 1 shipped an EMPTY
 * onScreenCaption and nothing flagged it before critique — caption
 * QC (captionQc / preRenderGateForRun) only runs in the render
 * path, and both panel renders failed 422 before it could matter.
 *
 * This is the pre-critique / pre-render gate the panel path calls
 * on the normalised scenes: every scene must carry a caption
 * (headline + spoken line for rapid-list), CPS must stay readable,
 * wrapped lines must fit the reserve band, the band must sit inside
 * the all-platform safe insets, and rendered x-height must clear
 * the critical-print floor. A fail is disclosed in the result —
 * never silent, never a throw on corrupt input, never a pass on
 * unmeasured input.
 *
 * Wiring (panel path, before Stage-4 critique and before render):
 *   const captionCheck = checkSoundOffCaptions(normalizedScenes, { rapidList: !!rapidListRecord });
 *   generationRepairs.push(captionCheck.disclosure);
 *   // include captionCheck.label in the critique prompt; a 'fail'
 *   // verdict blocks approval (disclosed), it does not silently pass.
 */
import { captionLayoutForFrame, planCaptionCues, wrapCaptionLines } from '../src/lib/assBuilder';
import { captionTruncatesSpokenMeaning } from '../src/lib/captionGrammar';
import { TEXT_SAFE_INSETS } from '../src/lib/layoutSafeZones';
import { captionQc, type CaptionCue } from '../src/lib/specialists';
import { xHeightFloorPlan, X_HEIGHT_FLOOR_PX } from '../src/lib/techniqueIntegration20261215';

export interface SoundOffSceneLike {
  sceneNumber?: number;
  durationSec?: number;
  onScreenCaption?: string | null;
  voiceoverLine?: string | null;
}

export interface SoundOffCaptionIssue {
  sceneNumber: number | null;
  code: string;
  severity: 'fail' | 'warn';
  detail: string;
}

export interface SoundOffCaptionCheck {
  verdict: 'pass' | 'warn' | 'fail';
  passed: boolean;
  sceneCount: number;
  captionedScenes: number;
  maxCps: number;
  issues: SoundOffCaptionIssue[];
  /** Reserve-band geometry actually verified (frame fractions). */
  reserveBand: { xFrac: number; yFrac: number; wFrac: number; hFrac: number } | null;
  xHeightPx: number | null;
  xHeightMeasured: boolean;
  label: string;
  disclosure: string;
}

export const SOUND_OFF_MAX_CPS = 20;
export const SOUND_OFF_WARN_CPS = 17;
/** Rapid-list subtitle zone bottom edge @1080x1920 (layoutSafeZones). */
export const SUBTITLE_ZONE_BOTTOM_PX = 1248;

const finitePos = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v > 0;

export function checkSoundOffCaptions(
  scenes: readonly SoundOffSceneLike[] | null | undefined,
  opts?: {
    rapidList?: boolean;
    playResX?: number;
    playResY?: number;
    /** Karaoke base size (design units); default quiet_11pm 32. */
    baseFontSizePx?: number;
    /** Caller-measured font x-height/em ratio. Absent = assumed
     *  0.5 and disclosed as unmeasured (warn), never claimed. */
    xHeightRatio?: number;
    maxCps?: number;
  },
): SoundOffCaptionCheck {
  const issues: SoundOffCaptionIssue[] = [];
  const list = Array.isArray(scenes) ? scenes.slice(0, 30) : [];
  const rapidList = opts?.rapidList === true;
  const playResX = finitePos(opts?.playResX) ? opts!.playResX! : 1080;
  const playResY = finitePos(opts?.playResY) ? opts!.playResY! : 1920;
  const baseFontSizePx = finitePos(opts?.baseFontSizePx) ? opts!.baseFontSizePx! : 32;
  const maxCps = finitePos(opts?.maxCps) ? opts!.maxCps! : SOUND_OFF_MAX_CPS;

  if (list.length === 0) {
    issues.push({ sceneNumber: null, code: 'no-scenes', severity: 'fail',
      detail: 'No scenes supplied — caption presence unmeasured, never passed.' });
  }

  // Presence + CPS per scene. Rapid-list burns the spoken subtitle,
  // so the voiceover line is the sound-off text there; the headline
  // caption must still be present (it is the list point on screen).
  let captioned = 0;
  let maxSeenCps = 0;
  const cues: CaptionCue[] = [];
  let cursor = 0;
  list.forEach((sc, i) => {
    const n = typeof sc?.sceneNumber === 'number' ? sc.sceneNumber : i + 1;
    const dur = sc?.durationSec;
    const headline = typeof sc?.onScreenCaption === 'string' ? sc.onScreenCaption.trim() : '';
    const spoken = typeof sc?.voiceoverLine === 'string' ? sc.voiceoverLine.trim() : '';
    if (!headline) {
      issues.push({ sceneNumber: n, code: 'caption-missing', severity: 'fail',
        detail: `Scene ${n}: onScreenCaption is empty — sound-off viewers get no text on this scene.` });
    } else {
      captioned += 1;
    }
    if (rapidList && !spoken) {
      issues.push({ sceneNumber: n, code: 'spoken-caption-missing', severity: 'fail',
        detail: `Scene ${n}: rapid-list spoken subtitle line is empty — the reserved caption band would burn blank.` });
    }
    // 20 Dec panel: headline/label truncating the spoken line
    // ("Stop the knee" / cave, "Stop blaming tight" / hips)
    // passed every check and shipped sound-off 3. It fails here
    // in both modes; the render path repairs it to the complete
    // spoken phrase disclosed, approval stays blocked until the
    // stored caption itself is whole.
    const dropped = headline && spoken
      ? captionTruncatesSpokenMeaning(headline, spoken) : null;
    if (dropped) {
      issues.push({ sceneNumber: n, code: 'caption-truncated-meaning', severity: 'fail',
        detail: `Scene ${n}: caption "${headline}" truncates the spoken line, dropping the completing word(s) "${dropped}" — carry the complete phrase or split it across cues disclosed.` });
    }
    if (!finitePos(dur)) {
      issues.push({ sceneNumber: n, code: 'bad-duration', severity: 'fail',
        detail: `Scene ${n}: durationSec corrupt/non-positive (value withheld) — CPS unmeasured, not passed.` });
      return;
    }
    const soundOffText = rapidList ? spoken : headline;
    if (soundOffText) {
      const cps = soundOffText.replace(/\s+/g, ' ').length / dur;
      maxSeenCps = Math.max(maxSeenCps, cps);
      if (cps > maxCps) {
        issues.push({ sceneNumber: n, code: 'cps-too-fast', severity: 'fail',
          detail: `Scene ${n}: caption runs ${cps.toFixed(1)} chars/sec, above the ${maxCps} readable ceiling — shorten or hold longer.` });
      } else if (cps > SOUND_OFF_WARN_CPS) {
        issues.push({ sceneNumber: n, code: 'cps-fast', severity: 'warn',
          detail: `Scene ${n}: caption runs ${cps.toFixed(1)} chars/sec, near the ${maxCps} ceiling.` });
      }
      cues.push({ startSec: cursor, endSec: cursor + dur, text: soundOffText });
    }
    cursor += dur;
  });

  // Cross-check with the shared caption QC oracle (overlap/empty/
  // sensitive); its errors fail here too, disclosed by code.
  if (cues.length > 0) {
    const qc = captionQc(cues, { maxCps, minGapSec: 0 });
    for (const issue of qc.issues) {
      if (issue.severity === 'error') {
        issues.push({ sceneNumber: null, code: `caption-qc-${issue.code}`, severity: 'fail',
          detail: `Caption QC: ${issue.detail}` });
      }
    }
  }

  // Reserve band + safe zone + wrapped-line fit, from the same
  // layout the renderer burns (captionLayoutForFrame).
  let reserveBand: SoundOffCaptionCheck['reserveBand'] = null;
  let xHeightPx: number | null = null;
  const xHeightMeasured = finitePos(opts?.xHeightRatio);
  try {
    const longest = list
      .map((sc) => (rapidList ? sc?.voiceoverLine : sc?.onScreenCaption) ?? '')
      .filter((t): t is string => typeof t === 'string')
      .sort((a, b) => b.length - a.length)[0] ?? '';
    const layout = captionLayoutForFrame({
      playResX, playResY, baseFontSizePx,
      captionMode: rapidList ? 'rapid_list' : 'standard',
      captionText: longest || undefined,
    });
    reserveBand = layout.backing;
    const bandLeftPx = layout.backing.xFrac * playResX;
    const bandRightPx = (layout.backing.xFrac + layout.backing.wFrac) * playResX;
    const bandBottomPx = (layout.backing.yFrac + layout.backing.hFrac) * playResY;
    const sx = playResX / 1080;
    const sy = playResY / 1920;
    if (bandLeftPx < TEXT_SAFE_INSETS.left * sx - 1
      || bandRightPx > playResX - TEXT_SAFE_INSETS.right * sx + 1) {
      issues.push({ sceneNumber: null, code: 'reserve-band-unsafe-x', severity: 'fail',
        detail: `Caption reserve band x ${Math.round(bandLeftPx)}..${Math.round(bandRightPx)}px escapes the safe text column (${TEXT_SAFE_INSETS.left}..${1080 - TEXT_SAFE_INSETS.right} @1080 wide).` });
    }
    const bottomLimitPx = rapidList
      ? SUBTITLE_ZONE_BOTTOM_PX * sy
      : playResY - TEXT_SAFE_INSETS.bottom * sy;
    if (bandBottomPx > bottomLimitPx + 1) {
      issues.push({ sceneNumber: null, code: 'reserve-band-unsafe-y', severity: 'fail',
        detail: `Caption reserve band bottom ${Math.round(bandBottomPx)}px is below the safe-zone edge ${Math.round(bottomLimitPx)}px — platform UI would cover it.` });
    }
    // Wrapped lines must fit the band (<=2 lines). Chars/line from
    // the BURNED font: rapid-list burns the spoken subtitle
    // (spokenFontSizePx), not the headline size layout.maxCharsPerLine
    // is derived from — using the headline width overstates overflow.
    const burnedCharsPerLine = rapidList
      ? Math.max(8, Math.min(44, Math.floor(layout.safeWidthPx / (layout.spokenFontSizePx * 0.55))))
      : layout.maxCharsPerLine;
    list.forEach((sc, i) => {
      const text = (rapidList ? sc?.voiceoverLine : sc?.onScreenCaption) ?? '';
      if (typeof text !== 'string' || !text.trim()) return;
      const lines = wrapCaptionLines(text.trim(), burnedCharsPerLine).split('\n').length;
      if (lines > 2) {
        // Render path splits the complete text across sequential
        // cues (each <=2 lines, CPS<=20) disclosed — that is a
        // warn here, not a fail, when the split is feasible in
        // the scene window. Infeasible (CPS/word) stays a fail.
        const dur = sc?.durationSec;
        const plan = finitePos(dur)
          ? planCaptionCues({ text: text.trim(), windowSec: dur, maxCharsPerLine: burnedCharsPerLine, maxCps })
          : null;
        if (plan?.ok && plan.split) {
          issues.push({ sceneNumber: i + 1, code: 'caption-split-cues', severity: 'warn',
            detail: `Scene ${i + 1}: caption wraps to ${lines} lines at ${burnedCharsPerLine} chars/line — render splits the complete text across ${plan.cues.length} cues disclosed (each <=2 lines in the reserve band, max ${plan.maxCps} CPS).` });
        } else {
          issues.push({ sceneNumber: i + 1, code: 'caption-lines-overflow', severity: 'fail',
            detail: `Scene ${i + 1}: caption wraps to ${lines} lines at ${burnedCharsPerLine} chars/line — overflows the 2-line reserve band and cannot split within the CPS ceiling in its window.` });
        }
      }
    });
    // X-height floor on the burned size (spoken subtitle for rapid).
    const burnedFontPx = rapidList ? layout.spokenFontSizePx : layout.fontSizePx;
    const ratio = xHeightMeasured ? opts!.xHeightRatio! : 0.5;
    const plan = xHeightFloorPlan({ fontSizePx: burnedFontPx, xHeightRatio: ratio });
    xHeightPx = plan.xHeightPx;
    if (plan.action === 'unmeasured') {
      issues.push({ sceneNumber: null, code: 'xheight-unmeasured', severity: 'fail',
        detail: 'Rendered x-height unmeasured (corrupt size/ratio) — legibility not claimed.' });
    } else if (plan.action === 'bump') {
      issues.push({ sceneNumber: null, code: 'xheight-below-floor', severity: 'fail',
        detail: `Rendered x-height ${plan.xHeightPx?.toFixed(1)}px below the ${X_HEIGHT_FLOOR_PX}px critical-print floor at ${burnedFontPx}px font — bump to at least ${plan.requiredFontSizePx}px or shorten text; never shrink below the floor.` });
    }
    if (!xHeightMeasured) {
      issues.push({ sceneNumber: null, code: 'xheight-ratio-assumed', severity: 'warn',
        detail: `Font x-height ratio not caller-measured; assumed 0.5 (x-height ${xHeightPx?.toFixed(1)}px) — disclosed estimate, not a measurement.` });
    }
  } catch (err) {
    issues.push({ sceneNumber: null, code: 'layout-unmeasured', severity: 'fail',
      detail: `Caption layout unmeasured (${err instanceof Error ? err.message.slice(0, 160) : 'layout error'}) — safe zone not verified, never passed.` });
  }

  const fails = issues.filter((i) => i.severity === 'fail').length;
  const warns = issues.length - fails;
  const verdict = fails > 0 ? 'fail' : warns > 0 ? 'warn' : 'pass';
  const label = `Sound-off caption check: ${verdict.toUpperCase()} — ${captioned}/${list.length} scenes captioned, max ${maxSeenCps.toFixed(1)} CPS, ${fails} fail(s), ${warns} warning(s)`;
  return {
    verdict,
    passed: verdict !== 'fail',
    sceneCount: list.length,
    captionedScenes: captioned,
    maxCps: Math.round(maxSeenCps * 10) / 10,
    issues,
    reserveBand,
    xHeightPx: xHeightPx === null ? null : Math.round(xHeightPx * 10) / 10,
    xHeightMeasured,
    label,
    disclosure: `${label}. ${issues.map((i) => i.detail).join(' ')}`.trim()
      + ' Verified before critique/render; a fail blocks approval disclosed, never silently passed.',
  };
}
