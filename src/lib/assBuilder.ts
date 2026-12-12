import type {
  BrandKit,
  CaptionAnimationStyleId,
  KaraokeCaptionStyleId,
  ReelRun,
} from '../types/studio';
import {
  KARAOKE_STYLES,
  computeWordTimings,
  createDefaultBrandKit,
  sanitizeBrandKit,
} from './desktopFeatures';
import {
  getDefaultCaptionAnimationForTheme,
  transformTextForAnimation,
} from './editingEffects';
import { fitRapidListTitle } from './rapidListFormat';

// Full export resolution (1080x1920). Geometry below is authored in
// 540x960 design units and scaled by scale so caption size, safe-zone
// margins and animation offsets stay proportionally identical.
export const ASS_PLAY_RES_X = 1080;
export const ASS_PLAY_RES_Y = 1920;
const ASS_SCALE = ASS_PLAY_RES_X / 540;


// ── Caption reflow per export frame (v4) ─────────────────────────────
// Captions are authored for 9:16, but square/landscape exports must not
// just centre-crop them: font size, safe-zone margins, vertical placement
// and line wrap are recomputed for the actual frame. Vertical geometry is
// unchanged from the original 540x960 design units.
export type CaptionFrameAspect = 'vertical' | 'square' | 'landscape';

export interface CaptionLayout {
  aspect: CaptionFrameAspect;
  /** Multiplier on the 540-wide design units (font, outline, offsets). */
  scale: number;
  marginL: number;
  marginR: number;
  /** Caption block centre Y (alignment 4 = middle-left at \pos). */
  captionY: number;
  subtitleY: number;
  fontSizePx: number;
  spokenFontSizePx: number;
  safeWidthPx: number;
  maxCharsPerLine: number;
  /** Caption backing band as frame fractions (server drawbox). */
  backing: { xFrac: number; yFrac: number; wFrac: number; hFrac: number };
}

export function captionLayoutForFrame(params: {
  playResX: number;
  playResY: number;
  baseFontSizePx: number;
  uppercase?: boolean;
  extraMargin?: boolean;
  /**
   * 'rapid_list': the per-scene MainCap headline is replaced by the
   * accumulating numbered list; the only caption text is the spoken
   * subtitle low on the frame (88% height, below the list/end-card
   * zone). The backing band must sit behind THAT text — the standard
   * mid-frame band floated empty in the 12 Dec 2026 live render while
   * captions rendered at the bottom.
   */
  captionMode?: 'standard' | 'rapid_list';
}): CaptionLayout {
  const W = Math.max(320, params.playResX || ASS_PLAY_RES_X);
  const H = Math.max(320, params.playResY || ASS_PLAY_RES_Y);
  const ratio = W / H;
  const aspect: CaptionFrameAspect = ratio < 0.8 ? 'vertical' : ratio > 1.25 ? 'landscape' : 'square';
  const extra = params.extraMargin ? 1.25 : 1;
  let scale: number;
  let marginL: number;
  let marginR: number;
  let captionY: number;
  let subtitleY: number;
  let backing: CaptionLayout['backing'];
  if (aspect === 'vertical') {
    scale = W / 540;
    marginL = (params.extraMargin ? 48 : 38) * scale;
    marginR = 64 * scale; // clear of the right action rail
    captionY = Math.round(H * 0.47);
    subtitleY = Math.round(H * 0.67);
    backing = { xFrac: 0.04, yFrac: 0.395, wFrac: 0.82, hFrac: 0.17 };
  } else if (aspect === 'square') {
    // Same width as vertical but far less height: slightly smaller type,
    // caption sits in the lower-middle, clear of the bottom 12% safe zone.
    scale = W / 640;
    marginL = Math.round(W * 0.07 * extra);
    marginR = Math.round(W * 0.07 * extra);
    captionY = Math.round(H * 0.60);
    subtitleY = Math.round(H * 0.80);
    backing = { xFrac: 0.04, yFrac: 0.47, wFrac: 0.92, hFrac: 0.26 };
  } else {
    // Landscape: type sized off height so it does not dominate the frame,
    // caption in the lower third above the bottom safe zone, wide wrap.
    scale = H / 720;
    marginL = Math.round(W * 0.06 * extra);
    marginR = Math.round(W * 0.06 * extra);
    captionY = Math.round(H * 0.68);
    subtitleY = Math.round(H * 0.85);
    backing = { xFrac: 0.04, yFrac: 0.57, wFrac: 0.92, hFrac: 0.22 };
  }
  const fontSizePx = Math.round(params.baseFontSizePx * scale * 10) / 10;
  const safeWidthPx = Math.max(160, W - marginL - marginR);
  // Average glyph advance ~0.55em (0.60em uppercase bold) — conservative
  // so wrapped lines stay inside the safe width.
  const charWidth = fontSizePx * (params.uppercase ? 0.6 : 0.55);
  const maxCharsPerLine = Math.max(12, Math.min(44, Math.floor(safeWidthPx / charWidth)));
  const spokenFontSizePx = Math.round(20 * scale * 10) / 10;
  if (params.captionMode === 'rapid_list') {
    // Spoken subtitle centre at 88% height (below list/end card); the
    // backing band is centred on it, sized for two spoken lines plus
    // padding, and spans exactly the text column (marginL..safeWidth)
    // so it can never float empty mid-frame.
    subtitleY = Math.round(H * 0.88);
    captionY = subtitleY;
    const bandHPx = spokenFontSizePx * 2 * 1.15 + 16 * scale;
    backing = {
      xFrac: Math.round(marginL) / W,
      yFrac: (subtitleY - bandHPx / 2) / H,
      wFrac: Math.round(safeWidthPx) / W,
      hFrac: bandHPx / H,
    };
  }
  return {
    aspect,
    scale,
    marginL: Math.round(marginL),
    marginR: Math.round(marginR),
    captionY,
    subtitleY,
    fontSizePx,
    spokenFontSizePx,
    safeWidthPx: Math.round(safeWidthPx),
    maxCharsPerLine,
    backing,
  };
}

/** Word-wrap caption text to the frame's line length (\n joins; ASS \N). */
export function wrapCaptionLines(text: string, maxCharsPerLine: number): string {
  const max = Math.max(8, maxCharsPerLine);
  const words = String(text ?? '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  if (words.length === 0) return '';
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    if (!line) {
      line = word;
    } else if (line.length + 1 + word.length <= max) {
      line = `${line} ${word}`;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines.join('\n');
}

export interface RapidListEndCardTextFit {
  text: string;
  fontPx: number;
  lines: number;
  charsPerLine: number;
  fits: boolean;
}

/**
 * Fit rapid-list end-card text inside the safe width. The 12 Dec re-test
 * rendered its CTA as one 85px line wider than the frame. Wrap first and
 * step down only to a readable floor; if the floor still needs more than
 * two lines, keep the wrapped text rather than shrinking it unreadably.
 */
export function fitRapidListEndCardText(params: {
  text: string;
  widthPx: number;
  preferredFontPx: number;
  minFontPx?: number;
  maxLines?: number;
}): RapidListEndCardTextFit {
  const minFontPx = Math.max(1, Math.round(params.minFontPx ?? 48));
  const maxLines = Math.max(1, Math.round(params.maxLines ?? 2));
  let fontPx = Math.max(minFontPx, Math.round(params.preferredFontPx));

  const measure = (size: number) => {
    const charsPerLine = Math.max(8, Math.floor(params.widthPx / (size * 0.62)));
    const text = wrapCaptionLines(params.text, charsPerLine);
    const lines = text ? text.split('\n').length : 0;
    const longestWord = Math.max(
      0,
      ...String(params.text ?? '').trim().split(/\s+/).filter(Boolean).map((word) => word.length)
    );
    return {
      text,
      fontPx: size,
      lines,
      charsPerLine,
      fits: lines <= maxLines && longestWord <= charsPerLine,
    };
  };

  let fit = measure(fontPx);
  while (!fit.fits && fontPx > minFontPx) {
    fontPx = Math.max(minFontPx, Math.min(fontPx - 1, Math.floor(fontPx * 0.92)));
    fit = measure(fontPx);
  }
  return fit;
}

/**
 * Converts #RRGGBB hex color into ASS &HAABBGGRR& format.
 */
export function hexToAssColor(hex: string, alphaHex = '00'): string {
  const clean = /^#[0-9a-fA-F]{6}$/.test(hex.trim()) ? hex.trim().slice(1) : 'FFFFFF';
  const r = clean.slice(0, 2).toUpperCase();
  const g = clean.slice(2, 4).toUpperCase();
  const b = clean.slice(4, 6).toUpperCase();
  return `&H${alphaHex.toUpperCase()}${b}${g}${r}&`;
}

export function formatAssTimestamp(seconds: number): string {
  const safe = Math.max(0, seconds);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const cs = Math.min(99, Math.round((safe - Math.floor(safe)) * 100));
  return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

export function escapeAssText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\{/g, '(')
    .replace(/\}/g, ')')
    .replace(/\r?\n/g, '\\N');
}

function mapFontForAssContainer(fontFamily: BrandKit['fontFamily']): string {
  switch (fontFamily) {
    case 'JetBrains Mono':
      return 'JetBrains Mono';
    case 'Georgia':
      return 'Liberation Serif';
    case 'Space Grotesk':
    case 'Inter':
    default:
      return 'DejaVu Sans';
  }
}

/**
 * Builds a complete ASS subtitle script that renders all 18 Knowledge Book
 * caption animations natively via libass during server FFmpeg .webm export.
 */
export function buildAssSubtitleForRun(params: {
  run: ReelRun;
  karaokeStyle?: KaraokeCaptionStyleId;
  captionAnimationOverride?: CaptionAnimationStyleId;
  brandKit?: BrandKit;
  totalDurationSec?: number;
  /** Export frame size (preset). Default 1080x1920. */
  playResX?: number;
  playResY?: number;
}): string {
  const playResX = params.playResX ?? ASS_PLAY_RES_X;
  const playResY = params.playResY ?? ASS_PLAY_RES_Y;
  const { run } = params;
  const brandKit = sanitizeBrandKit(
    params.brandKit ?? run.brandKitSnapshot,
    createDefaultBrandKit()
  );
  const effectiveKaraoke =
    params.karaokeStyle ?? run.karaokeStyle ?? brandKit.defaultCaptionStyle;
  const spec = KARAOKE_STYLES[effectiveKaraoke];
  const fontName = mapFontForAssContainer(brandKit.fontFamily);

  const layout = captionLayoutForFrame({
    playResX,
    playResY,
    baseFontSizePx: spec.fontSizePx,
    uppercase: spec.uppercase,
    extraMargin: brandKit.safeZonePreset === 'extra_margin_night',
    captionMode: run.rapidList ? 'rapid_list' : 'standard',
  });
  // Re-fit the rapid-list title at render time with the exact wrap
  // algorithm: records stored before the title-fit fix carry a font
  // size whose title wraps to 4 lines; re-fitting renders them at
  // ≤2 lines without mutating the stored run.
  const rlTitleFit = run.rapidList
    ? fitRapidListTitle({
        text: run.rapidList.layout.title.text ?? run.rapidList.titleHook,
        widthPx: run.rapidList.layout.title.w,
        preferredFontPx: run.rapidList.layout.title.fontPx,
      })
    : null;
  const rlCtaPoint = run.rapidList?.points[run.rapidList.points.length - 1];
  const rlEndHeadFit = run.rapidList
    ? fitRapidListEndCardText({
        text: run.rapidList.handle,
        widthPx: run.rapidList.layout.endCard.w,
        preferredFontPx: run.rapidList.layout.endCard.headingFontPx,
      })
    : null;
  const rlEndCtaFit = run.rapidList && rlCtaPoint?.kind === 'cta'
    ? fitRapidListEndCardText({
        text: rlCtaPoint.label,
        widthPx: run.rapidList.layout.endCard.w,
        preferredFontPx: run.rapidList.layout.endCard.ctaFontPx,
      })
    : null;
  const scale = layout.scale;
  const marginX = layout.marginL;
  const primaryCol = hexToAssColor(brandKit.textHex || '#FFFFFF', '00');
  const accentCol = hexToAssColor(brandKit.accentHex || '#4F46E5', '00');
  const darkBgCol = hexToAssColor(brandKit.backgroundHex || '#0D0D0D', '44');
  const outlineCol = '&H00000000&';
  const backShadowCol = '&H90000000&';

  const headerLines = [
    '[Script Info]',
    `Title: ${escapeAssText(run.title || 'ProofCut Export')}`,
    'ScriptType: v4.00+',
    `PlayResX: ${playResX}`,
    `PlayResY: ${playResY}`,
    'WrapStyle: 1',
    'ScaledBorderAndShadow: yes',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    `Style: MainCap,${fontName},${layout.fontSizePx},${primaryCol},${accentCol},${outlineCol},${backShadowCol},-1,0,0,0,100,100,0,0,1,${2.2 * scale},${1.2 * scale},4,${marginX},${layout.marginR},0,1`,
    `Style: AccentBox,${fontName},${layout.fontSizePx},${primaryCol},${accentCol},${darkBgCol},${darkBgCol},-1,0,0,0,100,100,0,0,3,${8 * scale},0,4,${marginX},${layout.marginR},0,1`,
    `Style: SpokenSub,${fontName},${layout.spokenFontSizePx},&H00E5E5E5&,&H00E5E5E5&,&H00000000&,&H80000000&,0,0,0,0,100,100,0,0,1,${1.6 * scale},${1.0 * scale},4,${marginX},${layout.marginR},0,1`,
    `Style: VectorLayer,DejaVu Sans,${layout.spokenFontSizePx},${accentCol},${accentCol},${accentCol},&HFF000000&,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1`,
    // Rapid Numbered List text layer: sizes from the run's type scale
    // (base × ratio^level, stored on the record at generation time),
    // scaled from the 1080-wide layout canvas to this export frame.
    ...(run.rapidList
      ? (() => {
          const rl = run.rapidList.layout;
          const k = playResX / rl.frameW;
          const px = (n: number) => Math.round(n * k * 10) / 10;
          return [
            `Style: RLTitle,${fontName},${px(rlTitleFit?.fontPx ?? rl.title.fontPx)},${primaryCol},${accentCol},${outlineCol},${backShadowCol},-1,0,0,0,100,100,0,0,1,${2.2 * scale},${1.2 * scale},7,0,0,0,1`,
            `Style: RLLabel,${fontName},${px(rl.list.labelFontPx)},${primaryCol},${accentCol},${outlineCol},${backShadowCol},-1,0,0,0,100,100,0,0,1,${2 * scale},${1 * scale},7,0,0,0,1`,
            `Style: RLEndHead,${fontName},${px(rlEndHeadFit?.fontPx ?? rl.endCard.headingFontPx)},${primaryCol},${accentCol},${outlineCol},${backShadowCol},-1,0,0,0,100,100,0,0,1,${2.2 * scale},${1.2 * scale},5,0,0,0,1`,
            `Style: RLEndCta,${fontName},${px(rlEndCtaFit?.fontPx ?? rl.endCard.ctaFontPx)},${accentCol},${accentCol},${outlineCol},${backShadowCol},-1,0,0,0,100,100,0,0,1,${2 * scale},${1 * scale},5,0,0,0,1`,
          ];
        })()
      : []),
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ];

  const events: string[] = [];
  let cursor = 0;

  for (let sIdx = 0; sIdx < run.scenes.length; sIdx++) {
    const sc = run.scenes[sIdx];
    const sceneStartSec = cursor;
    cursor = sceneStartSec + sc.durationSec;
    // Timeline-editor caption timing: caption may start late / end early
    // inside its scene. Absent timing = whole scene (previous behaviour).
    const capOffset = Math.min(Math.max(0, sc.captionOffsetSec ?? 0), sc.durationSec);
    const startSec = sceneStartSec + capOffset;
    const endSec = Math.min(cursor, startSec + (sc.captionDurationSec ?? sc.durationSec - capOffset));

    // Rapid Numbered List: the accumulating numbered labels (emitted after
    // the loop) replace the per-scene caption headline. The spoken
    // subtitle, when the karaoke style shows one, still renders.
    if (run.rapidList) {
      if (spec.showSpokenSubtitle && sc.voiceoverLine?.trim()) {
        // Below the list/end-card zone so it never overlaps a label row
        // (synthetic render 12 Dec 2026). layout.subtitleY is the
        // rapid-list 88% position the backing band is centred on.
        const subY = layout.subtitleY;
        events.push(
          `Dialogue: 3,${formatAssTimestamp(startSec)},${formatAssTimestamp(endSec)},SpokenSub,,0,0,0,,{\\an4\\pos(${marginX},${subY})\\fad(90,90)}${escapeAssText(wrapCaptionLines(sc.voiceoverLine.trim(), Math.round(layout.maxCharsPerLine * 1.5)))}`
        );
      }
      continue;
    }

    const anim: CaptionAnimationStyleId =
      params.captionAnimationOverride ??
      sc.captionAnimation ??
      run.captionAnimationDefault ??
      getDefaultCaptionAnimationForTheme({
        karaokeStyle: effectiveKaraoke,
        sceneCaption: sc.onScreenCaption,
        sceneIndex: sIdx,
      });

    const rawText = (spec.uppercase ? sc.onScreenCaption.toUpperCase() : sc.onScreenCaption).trim();
    // Reflow: wrap to this frame's safe width (ASS \N via escapeAssText).
    const displayText = wrapCaptionLines(rawText, layout.maxCharsPerLine);
    const joinTokensWrapped = (tokens: string[], plainWords: string[]): string => {
      let out = '';
      let lineLen = 0;
      tokens.forEach((token, i) => {
        const wlen = (plainWords[i] ?? '').length;
        if (lineLen > 0 && lineLen + 1 + wlen > layout.maxCharsPerLine) {
          out += '\\N';
          lineLen = 0;
        } else if (lineLen > 0) {
          out += ' ';
          lineLen += 1;
        }
        out += token;
        lineLen += wlen;
      });
      return out;
    };
    const cx = marginX;
    const cy = layout.captionY;
    const tStart = formatAssTimestamp(startSec);
    const tEnd = formatAssTimestamp(endSec);

    if (anim === 'typewriter' || anim === 'scramble_decode' || anim === 'split_flap' || anim === 'number_count_up' || anim === 'rotating_word') {
      const steps = anim === 'number_count_up' ? 8 : anim === 'rotating_word' ? 4 : Math.min(12, Math.max(5, rawText.length));
      const stepDur = Math.max(0.08, (sc.durationSec * 0.72) / steps);
      for (let k = 0; k < steps; k++) {
        const subStart = startSec + k * stepDur;
        const subEnd = k === steps - 1 ? endSec : startSec + (k + 1) * stepDur;
        if (subStart >= endSec) break;
        const ratio = k === steps - 1 ? 1 : (k + 1) / steps;
        const tr = transformTextForAnimation({
          animation: anim,
          text: rawText,
          sceneProgress: ratio,
        });
        const monoTag = anim === 'split_flap' || anim === 'scramble_decode' ? '\\fnJetBrains Mono' : '';
        const boxStyle = anim === 'split_flap' ? 'AccentBox' : 'MainCap';
        events.push(
          `Dialogue: 2,${formatAssTimestamp(subStart)},${formatAssTimestamp(Math.min(endSec, subEnd))},${boxStyle},,0,0,0,,{\\an4\\pos(${cx},${cy})${monoTag}}${escapeAssText(wrapCaptionLines(tr.displayText, layout.maxCharsPerLine))}`
        );
      }
    } else if (anim === 'rgb_glitch') {
      const glitchEnd = Math.min(endSec, startSec + Math.min(0.32, sc.durationSec * 0.3));
      const gEndStr = formatAssTimestamp(glitchEnd);
      events.push(
        `Dialogue: 1,${tStart},${gEndStr},MainCap,,0,0,0,,{\\an4\\pos(${cx - 4 * scale},${cy - 2 * scale})\\c&H003333FF&\\1a&H33&}${escapeAssText(displayText)}`
      );
      events.push(
        `Dialogue: 1,${tStart},${gEndStr},MainCap,,0,0,0,,{\\an4\\pos(${cx + 4 * scale},${cy + 2 * scale})\\c&H00FFFF33&\\1a&H33&}${escapeAssText(displayText)}`
      );
      events.push(
        `Dialogue: 2,${tStart},${tEnd},MainCap,,0,0,0,,{\\an4\\pos(${cx},${cy})\\t(0,140,\\fscx103\\fscy103)\\t(140,260,\\fscx100\\fscy100)}${escapeAssText(displayText)}`
      );
    } else if (anim === '3d_extrude') {
      events.push(
        `Dialogue: 1,${tStart},${tEnd},MainCap,,0,0,0,,{\\an4\\pos(${cx + 5 * scale},${cy + 5 * scale})\\c${accentCol}\\3c${accentCol}}${escapeAssText(displayText)}`
      );
      events.push(
        `Dialogue: 1,${tStart},${tEnd},MainCap,,0,0,0,,{\\an4\\pos(${cx + 2 * scale},${cy + 2 * scale})\\c&H00181818&}${escapeAssText(displayText)}`
      );
      events.push(
        `Dialogue: 2,${tStart},${tEnd},MainCap,,0,0,0,,{\\an4\\pos(${cx},${cy})\\t(0,180,\\fscx106\\fscy106)\\t(180,320,\\fscx100\\fscy100)}${escapeAssText(displayText)}`
      );
    } else if (anim === 'outline_to_fill') {
      const fillMs = Math.round(Math.min(600, sc.durationSec * 360));
      events.push(
        `Dialogue: 2,${tStart},${tEnd},MainCap,,0,0,0,,{\\an4\\pos(${cx},${cy})\\bord3\\3c${accentCol}\\1a&HEE&\\t(80,${fillMs},\\1a&H00&\\3c&H000000&\\bord2)}${escapeAssText(displayText)}`
      );
    } else if (anim === 'mask_rise' || anim === 'scroll_reveal') {
      const clipTop = cy - 90 * scale;
      const clipBot = cy + 90 * scale;
      const durMs = Math.round(Math.min(380, sc.durationSec * 280));
      events.push(
        `Dialogue: 2,${tStart},${tEnd},MainCap,,0,0,0,,{\\an4\\move(${cx},${cy + 28 * scale},${cx},${cy},0,${durMs})\\clip(${cx - 10 * scale},${clipTop},${playResX - layout.marginR},${clipBot})\\fad(120,0)}${escapeAssText(displayText)}`
      );
    } else if (anim === 'marker_highlight') {
      const barW = Math.min(layout.safeWidthPx, Math.min(390, Math.max(160, rawText.length * 14)) * scale);
      const barH = Math.round(spec.lineHeightPx * scale * 1.15);
      const yTop = cy - Math.round(barH / 2);
      const barEndX = cx + barW;
      events.push(
        `Dialogue: 1,${tStart},${tEnd},VectorLayer,,0,0,0,,{\\pos(0,0)\\c${accentCol}\\1a&H28&\\clip(${cx},${yTop},${barEndX},${yTop + barH})\\p1}m ${cx} ${yTop} l ${barEndX} ${yTop} ${barEndX} ${yTop + barH} ${cx} ${yTop + barH}{\\p0}`
      );
      events.push(
        `Dialogue: 2,${tStart},${tEnd},MainCap,,0,0,0,,{\\an4\\pos(${cx},${cy})\\c&H00101010&\\bord0\\shad0}${escapeAssText(displayText)}`
      );
    } else if (anim === 'squiggle_underline') {
      const lineW = Math.min(layout.safeWidthPx, Math.min(380, Math.max(120, rawText.length * 13)) * scale);
      const baseY = cy + Math.round(spec.lineHeightPx * scale * 0.62);
      const segs: string[] = [`m ${cx} ${baseY}`];
      for (let x = cx + 10 * scale; x <= cx + lineW; x += 10 * scale) {
        const dy = ((x - cx) / (10 * scale)) % 2 === 1 ? -4 * scale : 4 * scale;
        segs.push(`l ${x} ${baseY + dy}`);
      }
      events.push(
        `Dialogue: 1,${tStart},${tEnd},VectorLayer,,0,0,0,,{\\pos(0,0)\\bord2.4\\3c${accentCol}\\1a&HFF&\\p1}${segs.join(' ')}{\\p0}`
      );
      events.push(
        `Dialogue: 2,${tStart},${tEnd},MainCap,,0,0,0,,{\\an4\\pos(${cx},${cy})}${escapeAssText(displayText)}`
      );
    } else if (anim === 'text_on_a_path') {
      const words = rawText.split(/\s+/).filter(Boolean);
      const stepX = Math.min(92 * scale, Math.floor(layout.safeWidthPx / Math.max(1, words.length)));
      words.forEach((w, wIdx) => {
        const frac = words.length > 1 ? wIdx / (words.length - 1) - 0.5 : 0;
        const wx = cx + wIdx * stepX;
        const wy = cy + Math.round((frac * frac * 65 - 16) * scale);
        const angle = Math.round(-frac * 18);
        events.push(
          `Dialogue: 2,${tStart},${tEnd},MainCap,,0,0,0,,{\\an4\\pos(${wx},${wy})\\frz${angle}}${escapeAssText(w)}`
        );
      });
    } else if (anim === 'text_mask') {
      events.push(
        `Dialogue: 2,${tStart},${tEnd},AccentBox,,0,0,0,,{\\an4\\pos(${cx},${cy})\\c${accentCol}\\fscx105\\fscy105}${escapeAssText(displayText)}`
      );
    } else if (anim === 'strike_and_replace') {
      const words = rawText.split(/\s+/).filter(Boolean);
      if (words.length >= 2) {
        const formatted = `{\\s1\\c&H00888888&}${escapeAssText(words[0])}{\\s0\\c${accentCol}} ${escapeAssText(wrapCaptionLines(words.slice(1).join(' '), layout.maxCharsPerLine))}`;
        events.push(
          `Dialogue: 2,${tStart},${tEnd},MainCap,,0,0,0,,{\\an4\\pos(${cx},${cy})}${formatted}`
        );
      } else {
        events.push(
          `Dialogue: 2,${tStart},${tEnd},MainCap,,0,0,0,,{\\an4\\pos(${cx},${cy})}${escapeAssText(displayText)}`
        );
      }
    } else if (anim === 'gradient_flow') {
      const timed = computeWordTimings(rawText, sc.durationSec, startSec);
      const kText = joinTokensWrapped(
        timed.map((tw) => `{\\k${Math.max(10, Math.round((tw.endSec - tw.startSec) * 100))}}${escapeAssText(tw.word)}`),
        timed.map((tw) => tw.word),
      );
      events.push(
        `Dialogue: 2,${tStart},${tEnd},MainCap,,0,0,0,,{\\an4\\pos(${cx},${cy})\\c${accentCol}\\2c${primaryCol}}${kText}`
      );
    } else {
      // word_stagger & variable_weight: timed emphasis on each spoken word using ASS karaoke + scale pop
      const timed = computeWordTimings(rawText, sc.durationSec, startSec);
      const renderedWords = timed
        .map((tw, wIdx) => {
          const offsetMs = Math.max(0, Math.round((tw.startSec - startSec) * 1000));
          const popMs = offsetMs + 130;
          const isStress = anim === 'variable_weight' && (wIdx === 0 || /\d|\?/.test(tw.word));
          if (isStress) {
            return `{\\c${accentCol}\\t(${offsetMs},${popMs},\\fscx112\\fscy112)\\t(${popMs},${popMs + 120},\\fscx100\\fscy100)}${escapeAssText(tw.word)}{\\c${primaryCol}}`;
          }
          return escapeAssText(tw.word);
        });
      const renderedWrapped = joinTokensWrapped(renderedWords, timed.map((tw) => tw.word));
      const kLead = joinTokensWrapped(
        timed.map((tw) => `{\\kf${Math.max(12, Math.round((tw.endSec - tw.startSec) * 100))}}${escapeAssText(tw.word)}`),
        timed.map((tw) => tw.word),
      );
      const lineBody = anim === 'variable_weight' ? renderedWrapped : kLead;
      events.push(
        `Dialogue: 2,${tStart},${tEnd},MainCap,,0,0,0,,{\\an4\\pos(${cx},${cy})\\c${accentCol}\\2c${primaryCol}}${lineBody}`
      );
    }

    if (spec.showSpokenSubtitle && sc.voiceoverLine?.trim()) {
      const subY = layout.subtitleY;
      events.push(
        `Dialogue: 3,${tStart},${tEnd},SpokenSub,,0,0,0,,{\\an4\\pos(${cx},${subY})\\fad(90,90)}${escapeAssText(wrapCaptionLines(sc.voiceoverLine.trim(), Math.round(layout.maxCharsPerLine * 1.5)))}`
      );
    }
  }

  // Rapid Numbered List layer: persistent title hook, numbered labels
  // accumulating down the left (active point in accent, then settled),
  // end card (handle + CTA) on the final point.
  if (run.rapidList) {
    const rl = run.rapidList;
    const geo = rl.layout;
    const k = playResX / geo.frameW;
    const X = (n: number) => Math.round(n * k);
    const Y = (n: number) => Math.round(n * (playResY / geo.frameH));
    const totalSec = params.totalDurationSec ?? cursor;
    const windows: { start: number; end: number }[] = [];
    let wCursor = 0;
    for (const sc of run.scenes) {
      windows.push({ start: wCursor, end: wCursor + sc.durationSec });
      wCursor += sc.durationSec;
    }
    const titleText = rlTitleFit?.text ?? rl.titleHook;
    const titleChars = rlTitleFit?.charsPerLine ?? Math.max(
      8,
      Math.floor(geo.title.w / (geo.title.fontPx * 0.62))
    );
    events.push(
      `Dialogue: 4,${formatAssTimestamp(0)},${formatAssTimestamp(totalSec)},RLTitle,,0,0,0,,{\\an7\\pos(${X(geo.title.x)},${Y(geo.title.y)})}${escapeAssText(wrapCaptionLines(titleText, titleChars))}`
    );
    rl.points.forEach((point, i) => {
      const win = windows[i];
      const row = geo.list.rows[i];
      if (!win || !row) return;
      const labelChars = Math.max(
        8,
        Math.floor(geo.list.w / (geo.list.labelFontPx * 0.62))
      );
      const text = escapeAssText(
        wrapCaptionLines(`${point.index}. ${point.label}`, labelChars)
      );
      // Active window in accent, then settled for the rest of the reel —
      // the accumulation is the format's visual signature.
      events.push(
        `Dialogue: 4,${formatAssTimestamp(win.start)},${formatAssTimestamp(Math.min(win.end, totalSec))},RLLabel,,0,0,0,,{\\an7\\pos(${X(row.x)},${Y(row.y)})\\c${accentCol}\\fad(60,0)}${text}`
      );
      if (win.end < totalSec) {
        events.push(
          `Dialogue: 4,${formatAssTimestamp(win.end)},${formatAssTimestamp(totalSec)},RLLabel,,0,0,0,,{\\an7\\pos(${X(row.x)},${Y(row.y)})}${text}`
        );
      }
    });
    const lastWin = windows[windows.length - 1];
    const ctaPoint = rl.points[rl.points.length - 1];
    if (lastWin && ctaPoint?.kind === 'cta') {
      const cx = X(geo.endCard.x + geo.endCard.w / 2);
      // Position by fitted block heights: a wrapped two-line CTA centred
      // at the old fixed 68% point overlapped the handle in the re-test.
      const headBlockH = (rlEndHeadFit?.lines ?? 1) * (rlEndHeadFit?.fontPx ?? geo.endCard.headingFontPx) * 1.15;
      const ctaBlockH = (rlEndCtaFit?.lines ?? 1) * (rlEndCtaFit?.fontPx ?? geo.endCard.ctaFontPx) * 1.15;
      const endGap = 24;
      const endBlockH = headBlockH + endGap + ctaBlockH;
      const endStartY = geo.endCard.y + Math.max(0, (geo.endCard.h - endBlockH) / 2);
      const headY = Y(endStartY + headBlockH / 2);
      const ctaY = Y(endStartY + headBlockH + endGap + ctaBlockH / 2);
      events.push(
        `Dialogue: 5,${formatAssTimestamp(lastWin.start)},${formatAssTimestamp(totalSec)},RLEndHead,,0,0,0,,{\\an5\\pos(${cx},${headY})\\fad(120,0)}${escapeAssText(rlEndHeadFit?.text ?? rl.handle)}`
      );
      events.push(
        `Dialogue: 5,${formatAssTimestamp(lastWin.start)},${formatAssTimestamp(totalSec)},RLEndCta,,0,0,0,,{\\an5\\pos(${cx},${ctaY})\\fad(120,0)}${escapeAssText(rlEndCtaFit?.text ?? ctaPoint.label)}`
      );
    }
  }

  return [...headerLines, ...events].join('\n') + '\n';
}
