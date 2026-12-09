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

// Full export resolution (1080x1920). Geometry below is authored in
// 540x960 design units and scaled by ASS_SCALE so caption size, safe-zone
// margins and animation offsets stay proportionally identical.
export const ASS_PLAY_RES_X = 1080;
export const ASS_PLAY_RES_Y = 1920;
const ASS_SCALE = ASS_PLAY_RES_X / 540;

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
  /** Small-font credit burned in above the platform tray (attribution, not permission). */
  creditOverlayText?: string | null;
  totalDurationSec?: number;
}): string {
  const { run } = params;
  const brandKit = sanitizeBrandKit(
    params.brandKit ?? run.brandKitSnapshot,
    createDefaultBrandKit()
  );
  const effectiveKaraoke =
    params.karaokeStyle ?? run.karaokeStyle ?? brandKit.defaultCaptionStyle;
  const spec = KARAOKE_STYLES[effectiveKaraoke];
  const fontName = mapFontForAssContainer(brandKit.fontFamily);

  const marginX = (brandKit.safeZonePreset === 'extra_margin_night' ? 48 : 38) * ASS_SCALE;
  const primaryCol = hexToAssColor(brandKit.textHex || '#FFFFFF', '00');
  const accentCol = hexToAssColor(brandKit.accentHex || '#4F46E5', '00');
  const darkBgCol = hexToAssColor(brandKit.backgroundHex || '#0D0D0D', '44');
  const outlineCol = '&H00000000&';
  const backShadowCol = '&H90000000&';

  const headerLines = [
    '[Script Info]',
    `Title: ${escapeAssText(run.title || 'ProofCut Export')}`,
    'ScriptType: v4.00+',
    `PlayResX: ${ASS_PLAY_RES_X}`,
    `PlayResY: ${ASS_PLAY_RES_Y}`,
    'WrapStyle: 1',
    'ScaledBorderAndShadow: yes',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    `Style: MainCap,${fontName},${spec.fontSizePx * ASS_SCALE},${primaryCol},${accentCol},${outlineCol},${backShadowCol},-1,0,0,0,100,100,0,0,1,${2.2 * ASS_SCALE},${1.2 * ASS_SCALE},4,${marginX},${64 * ASS_SCALE},0,1`,
    `Style: AccentBox,${fontName},${spec.fontSizePx * ASS_SCALE},${primaryCol},${accentCol},${darkBgCol},${darkBgCol},-1,0,0,0,100,100,0,0,3,${8 * ASS_SCALE},0,4,${marginX},${64 * ASS_SCALE},0,1`,
    `Style: SpokenSub,${fontName},${20 * ASS_SCALE},&H00E5E5E5&,&H00E5E5E5&,&H00000000&,&H80000000&,0,0,0,0,100,100,0,0,1,${1.6 * ASS_SCALE},${1.0 * ASS_SCALE},4,${marginX},${64 * ASS_SCALE},0,1`,
    `Style: VectorLayer,DejaVu Sans,${20 * ASS_SCALE},${accentCol},${accentCol},${accentCol},&HFF000000&,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1`,
    // Credit: small font, bottom-centre lifted above the platform caption
    // tray (MarginV 330/1920) and clear of the right action rail (MarginR 150).
    `Style: Credit,${fontName},30,&H00E8E8E8,&H0000FFFF,&H00000000,&H96000000,0,0,0,0,100,100,0,0,1,2,1,2,60,150,330,1`,
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ];

  const events: string[] = [];
  let cursor = 0;

  for (let sIdx = 0; sIdx < run.scenes.length; sIdx++) {
    const sc = run.scenes[sIdx];
    const startSec = cursor;
    const endSec = cursor + sc.durationSec;
    cursor = endSec;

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
    const cx = marginX;
    const cy = Math.round(ASS_PLAY_RES_Y * 0.47);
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
          `Dialogue: 2,${formatAssTimestamp(subStart)},${formatAssTimestamp(Math.min(endSec, subEnd))},${boxStyle},,0,0,0,,{\\an4\\pos(${cx},${cy})${monoTag}}${escapeAssText(tr.displayText)}`
        );
      }
    } else if (anim === 'rgb_glitch') {
      const glitchEnd = Math.min(endSec, startSec + Math.min(0.32, sc.durationSec * 0.3));
      const gEndStr = formatAssTimestamp(glitchEnd);
      events.push(
        `Dialogue: 1,${tStart},${gEndStr},MainCap,,0,0,0,,{\\an4\\pos(${cx - 4 * ASS_SCALE},${cy - 2 * ASS_SCALE})\\c&H003333FF&\\1a&H33&}${escapeAssText(rawText)}`
      );
      events.push(
        `Dialogue: 1,${tStart},${gEndStr},MainCap,,0,0,0,,{\\an4\\pos(${cx + 4 * ASS_SCALE},${cy + 2 * ASS_SCALE})\\c&H00FFFF33&\\1a&H33&}${escapeAssText(rawText)}`
      );
      events.push(
        `Dialogue: 2,${tStart},${tEnd},MainCap,,0,0,0,,{\\an4\\pos(${cx},${cy})\\t(0,140,\\fscx103\\fscy103)\\t(140,260,\\fscx100\\fscy100)}${escapeAssText(rawText)}`
      );
    } else if (anim === '3d_extrude') {
      events.push(
        `Dialogue: 1,${tStart},${tEnd},MainCap,,0,0,0,,{\\an4\\pos(${cx + 5 * ASS_SCALE},${cy + 5 * ASS_SCALE})\\c${accentCol}\\3c${accentCol}}${escapeAssText(rawText)}`
      );
      events.push(
        `Dialogue: 1,${tStart},${tEnd},MainCap,,0,0,0,,{\\an4\\pos(${cx + 2 * ASS_SCALE},${cy + 2 * ASS_SCALE})\\c&H00181818&}${escapeAssText(rawText)}`
      );
      events.push(
        `Dialogue: 2,${tStart},${tEnd},MainCap,,0,0,0,,{\\an4\\pos(${cx},${cy})\\t(0,180,\\fscx106\\fscy106)\\t(180,320,\\fscx100\\fscy100)}${escapeAssText(rawText)}`
      );
    } else if (anim === 'outline_to_fill') {
      const fillMs = Math.round(Math.min(600, sc.durationSec * 360));
      events.push(
        `Dialogue: 2,${tStart},${tEnd},MainCap,,0,0,0,,{\\an4\\pos(${cx},${cy})\\bord3\\3c${accentCol}\\1a&HEE&\\t(80,${fillMs},\\1a&H00&\\3c&H000000&\\bord2)}${escapeAssText(rawText)}`
      );
    } else if (anim === 'mask_rise' || anim === 'scroll_reveal') {
      const clipTop = cy - 90 * ASS_SCALE;
      const clipBot = cy + 90 * ASS_SCALE;
      const durMs = Math.round(Math.min(380, sc.durationSec * 280));
      events.push(
        `Dialogue: 2,${tStart},${tEnd},MainCap,,0,0,0,,{\\an4\\move(${cx},${cy + 28 * ASS_SCALE},${cx},${cy},0,${durMs})\\clip(${cx - 10 * ASS_SCALE},${clipTop},${ASS_PLAY_RES_X - 40 * ASS_SCALE},${clipBot})\\fad(120,0)}${escapeAssText(rawText)}`
      );
    } else if (anim === 'marker_highlight') {
      const barW = Math.min(390, Math.max(160, rawText.length * 14)) * ASS_SCALE;
      const barH = Math.round(spec.lineHeightPx * ASS_SCALE * 1.15);
      const yTop = cy - Math.round(barH / 2);
      const barEndX = cx + barW;
      events.push(
        `Dialogue: 1,${tStart},${tEnd},VectorLayer,,0,0,0,,{\\pos(0,0)\\c${accentCol}\\1a&H28&\\clip(${cx},${yTop},${barEndX},${yTop + barH})\\p1}m ${cx} ${yTop} l ${barEndX} ${yTop} ${barEndX} ${yTop + barH} ${cx} ${yTop + barH}{\\p0}`
      );
      events.push(
        `Dialogue: 2,${tStart},${tEnd},MainCap,,0,0,0,,{\\an4\\pos(${cx},${cy})\\c&H00101010&\\bord0\\shad0}${escapeAssText(rawText)}`
      );
    } else if (anim === 'squiggle_underline') {
      const lineW = Math.min(380, Math.max(120, rawText.length * 13)) * ASS_SCALE;
      const baseY = cy + Math.round(spec.lineHeightPx * ASS_SCALE * 0.62);
      const segs: string[] = [`m ${cx} ${baseY}`];
      for (let x = cx + 10 * ASS_SCALE; x <= cx + lineW; x += 10 * ASS_SCALE) {
        const dy = ((x - cx) / (10 * ASS_SCALE)) % 2 === 1 ? -4 * ASS_SCALE : 4 * ASS_SCALE;
        segs.push(`l ${x} ${baseY + dy}`);
      }
      events.push(
        `Dialogue: 1,${tStart},${tEnd},VectorLayer,,0,0,0,,{\\pos(0,0)\\bord2.4\\3c${accentCol}\\1a&HFF&\\p1}${segs.join(' ')}{\\p0}`
      );
      events.push(
        `Dialogue: 2,${tStart},${tEnd},MainCap,,0,0,0,,{\\an4\\pos(${cx},${cy})}${escapeAssText(rawText)}`
      );
    } else if (anim === 'text_on_a_path') {
      const words = rawText.split(/\s+/).filter(Boolean);
      const stepX = Math.min(92, Math.floor(350 / Math.max(1, words.length))) * ASS_SCALE;
      words.forEach((w, wIdx) => {
        const frac = words.length > 1 ? wIdx / (words.length - 1) - 0.5 : 0;
        const wx = cx + wIdx * stepX;
        const wy = cy + Math.round((frac * frac * 65 - 16) * ASS_SCALE);
        const angle = Math.round(-frac * 18);
        events.push(
          `Dialogue: 2,${tStart},${tEnd},MainCap,,0,0,0,,{\\an4\\pos(${wx},${wy})\\frz${angle}}${escapeAssText(w)}`
        );
      });
    } else if (anim === 'text_mask') {
      events.push(
        `Dialogue: 2,${tStart},${tEnd},AccentBox,,0,0,0,,{\\an4\\pos(${cx},${cy})\\c${accentCol}\\fscx105\\fscy105}${escapeAssText(rawText)}`
      );
    } else if (anim === 'strike_and_replace') {
      const words = rawText.split(/\s+/).filter(Boolean);
      if (words.length >= 2) {
        const formatted = `{\\s1\\c&H00888888&}${escapeAssText(words[0])}{\\s0\\c${accentCol}} ${escapeAssText(words.slice(1).join(' '))}`;
        events.push(
          `Dialogue: 2,${tStart},${tEnd},MainCap,,0,0,0,,{\\an4\\pos(${cx},${cy})}${formatted}`
        );
      } else {
        events.push(
          `Dialogue: 2,${tStart},${tEnd},MainCap,,0,0,0,,{\\an4\\pos(${cx},${cy})}${escapeAssText(rawText)}`
        );
      }
    } else if (anim === 'gradient_flow') {
      const timed = computeWordTimings(rawText, sc.durationSec, startSec);
      const kText = timed
        .map((tw) => `{\\k${Math.max(10, Math.round((tw.endSec - tw.startSec) * 100))}}${escapeAssText(tw.word)}`)
        .join(' ');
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
        })
        .join(' ');
      const kLead = timed
        .map((tw) => `{\\kf${Math.max(12, Math.round((tw.endSec - tw.startSec) * 100))}}${escapeAssText(tw.word)}`)
        .join(' ');
      const lineBody = anim === 'variable_weight' ? renderedWords : kLead;
      events.push(
        `Dialogue: 2,${tStart},${tEnd},MainCap,,0,0,0,,{\\an4\\pos(${cx},${cy})\\c${accentCol}\\2c${primaryCol}}${lineBody}`
      );
    }

    if (spec.showSpokenSubtitle && sc.voiceoverLine?.trim()) {
      const subY = Math.round(ASS_PLAY_RES_Y * 0.67);
      events.push(
        `Dialogue: 3,${tStart},${tEnd},SpokenSub,,0,0,0,,{\\an4\\pos(${cx},${subY})\\fad(90,90)}${escapeAssText(sc.voiceoverLine.trim())}`
      );
    }
  }

  const credit = params.creditOverlayText?.trim();
  if (credit) {
    const total = params.totalDurationSec ?? cursor;
    events.push(
      `Dialogue: 4,0:00:00.00,${formatAssTimestamp(total)},Credit,,0,0,0,,${escapeAssText(credit.slice(0, 120))}`
    );
  }

  return [...headerLines, ...events].join('\n') + '\n';
}
