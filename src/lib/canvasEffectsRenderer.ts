import type { BrandKit, CaptionAnimationStyleId } from '../types/studio';
import { computeWordTimings, type KaraokeStyleSpec } from './desktopFeatures';
import { transformTextForAnimation } from './editingEffects';

export const CANVAS_W = 540;
export const CANVAS_H = 960;

export function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const testLine = current ? `${current} ${word}` : word;
    if (ctx.measureText(testLine).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = testLine;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function drawCoverMediaWithTransform(
  ctx: CanvasRenderingContext2D,
  source: HTMLImageElement | HTMLVideoElement,
  natW: number,
  natH: number,
  params: {
    scale: number;
    offsetXFrac?: number;
    offsetYFrac?: number;
    alpha?: number;
  }
): void {
  const mediaAspect = natW / Math.max(1, natH);
  const canvasAspect = CANVAS_W / CANVAS_H;
  let drawW = CANVAS_W * params.scale;
  let drawH = CANVAS_H * params.scale;
  if (mediaAspect > canvasAspect) {
    drawW = drawH * mediaAspect;
  } else {
    drawH = drawW / mediaAspect;
  }
  const dx = (CANVAS_W - drawW) / 2 + (params.offsetXFrac ?? 0) * CANVAS_W;
  const dy = (CANVAS_H - drawH) / 2 + (params.offsetYFrac ?? 0) * CANVAS_H;
  ctx.save();
  if (typeof params.alpha === 'number') {
    ctx.globalAlpha = Math.max(0, Math.min(1, params.alpha));
  }
  ctx.drawImage(source, dx, dy, drawW, drawH);
  ctx.restore();
}

export function drawAnimatedCaption(params: {
  ctx: CanvasRenderingContext2D;
  animation: CaptionAnimationStyleId;
  rawText: string;
  brandKit: BrandKit;
  styleSpec: KaraokeStyleSpec;
  sceneStartSec: number;
  sceneDurationSec: number;
  timeSec: number;
}): { blockEndY: number } {
  const {
    ctx,
    animation,
    rawText,
    brandKit,
    styleSpec,
    sceneStartSec,
    sceneDurationSec,
    timeSec,
  } = params;

  const sceneElapsed = Math.max(0, timeSec - sceneStartSec);
  const sceneProgress = Math.max(0, Math.min(1, sceneElapsed / Math.max(0.3, sceneDurationSec)));

  const leftPad = brandKit.safeZonePreset === 'extra_margin_night' ? 48 : 38;
  const safeMaxW = brandKit.safeZonePreset === 'extra_margin_night' ? 372 : 392;
  const baseText = styleSpec.uppercase ? rawText.toUpperCase() : rawText;

  const transformed = transformTextForAnimation({
    animation,
    text: baseText,
    sceneProgress,
  });
  const displayCaptionText = transformed.displayText;

  const fontSize =
    animation === 'text_mask' || animation === '3d_extrude'
      ? Math.min(40, styleSpec.fontSizePx + 4)
      : styleSpec.fontSizePx;
  const lineHeight = animation === 'text_mask' || animation === '3d_extrude'
    ? styleSpec.lineHeightPx + 4
    : styleSpec.lineHeightPx;

  const baseFont = `${styleSpec.fontWeight} ${fontSize}px "${brandKit.fontFamily}", sans-serif`;
  ctx.font = baseFont;
  ctx.textAlign = 'left';

  const lines = wrapCanvasText(ctx, displayCaptionText, safeMaxW);
  const blockHeight = lines.length * lineHeight;
  const startY = CANVAS_H * 0.47 - blockHeight / 2;

  const timedWords = computeWordTimings(baseText, sceneDurationSec, sceneStartSec);
  let currentWordIdx = timedWords.findIndex((tw) => timeSec >= tw.startSec && timeSec <= tw.endSec);
  if (currentWordIdx < 0) {
    currentWordIdx = timeSec >= sceneStartSec + sceneDurationSec ? timedWords.length - 1 : 0;
  }

  const accent = brandKit.accentHex || '#4F46E5';
  const textColor = brandKit.textHex || '#FFFFFF';

  // Special full-arc layout: text_on_a_path
  if (animation === 'text_on_a_path') {
    const chars = displayCaptionText.slice(0, 38).split('');
    const totalChars = Math.max(1, chars.length);
    const centerX = CANVAS_W / 2;
    const baseY = CANVAS_H * 0.47;
    const arcRadius = 290;
    const maxSpanRad = Math.min(1.2, totalChars * 0.048);
    ctx.save();
    ctx.font = `700 ${Math.max(22, fontSize - 4)}px "${brandKit.fontFamily}", sans-serif`;
    ctx.textAlign = 'center';
    chars.forEach((ch, idx) => {
      const frac = totalChars === 1 ? 0 : idx / (totalChars - 1) - 0.5;
      const phaseShift = Math.sin(sceneProgress * Math.PI * 2) * 0.03;
      const angle = frac * maxSpanRad + phaseShift;
      const px = centerX + Math.sin(angle) * arcRadius;
      const py = baseY + (1 - Math.cos(angle)) * arcRadius - 22;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(angle * 0.85);
      ctx.fillStyle = idx / totalChars <= sceneProgress + 0.2 ? accent : textColor;
      ctx.fillText(ch, 0, 0);
      ctx.restore();
    });
    ctx.restore();
    return { blockEndY: baseY + 52 };
  }

  // Special knockout texture mask layout: text_mask
  if (animation === 'text_mask') {
    ctx.save();
    const grad = ctx.createLinearGradient(
      leftPad + ((sceneProgress * 220) % 180),
      startY - fontSize,
      leftPad + safeMaxW,
      startY + blockHeight
    );
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.42, accent);
    grad.addColorStop(0.68, '#fde68a');
    grad.addColorStop(1, '#ffffff');
    ctx.fillStyle = 'rgba(10,10,12,0.52)';
    ctx.fillRect(leftPad - 12, startY - fontSize, safeMaxW + 24, blockHeight + 16);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(leftPad - 12, startY - fontSize, safeMaxW + 24, blockHeight + 16);
    ctx.fillStyle = grad;
    ctx.font = `800 ${fontSize}px "${brandKit.fontFamily}", sans-serif`;
    lines.forEach((line, lIdx) => {
      ctx.fillText(line, leftPad, startY + lIdx * lineHeight);
    });
    ctx.restore();
    return { blockEndY: startY + blockHeight };
  }

  // Line/word rendering for remaining 16 styles
  let wordCursor = 0;
  lines.forEach((line, lineIdx) => {
    const lineWords = line.split(/\s+/).filter(Boolean);
    const baseLineY = startY + lineIdx * lineHeight;

    // scroll_reveal hides lower lines until progress reaches them and slides upward smoothly
    if (animation === 'scroll_reveal') {
      const lineRevealThreshold = lineIdx / Math.max(1, lines.length);
      const localLineP = Math.max(0, Math.min(1, (sceneProgress - lineRevealThreshold * 0.65) / 0.35));
      if (localLineP <= 0.02) {
        wordCursor += lineWords.length;
        return;
      }
      ctx.save();
      ctx.globalAlpha = localLineP;
      const slideY = baseLineY + (1 - localLineP) * 26;
      ctx.fillStyle = textColor;
      ctx.font = baseFont;
      ctx.fillText(line, leftPad, slideY);
      ctx.restore();
      wordCursor += lineWords.length;
      return;
    }

    // mask_rise clips each line horizontally and rises into slot
    let riseOffsetY = 0;
    if (animation === 'mask_rise') {
      const localP = Math.max(0, Math.min(1, (sceneProgress - lineIdx * 0.08) / 0.28));
      const easeOut = 1 - Math.pow(1 - localP, 3);
      riseOffsetY = (1 - easeOut) * lineHeight;
      ctx.save();
      ctx.beginPath();
      ctx.rect(leftPad - 12, baseLineY - fontSize, safeMaxW + 24, lineHeight + 6);
      ctx.clip();
    }

    let x = leftPad;
    const y = baseLineY + riseOffsetY;

    for (const word of lineWords) {
      const isCurrentWord = wordCursor === currentWordIdx;
      const isSpoken = wordCursor <= currentWordIdx;
      const wordTiming = timedWords[wordCursor];
      const wordStartFrac = wordTiming
        ? Math.max(0, Math.min(1, (timeSec - wordTiming.startSec) / Math.max(0.12, wordTiming.endSec - wordTiming.startSec)))
        : 1;

      const isOperativeWord =
        isCurrentWord || /\d|%|\$|₹|never|stop|why|truth|secret/i.test(word);

      // variable_weight adjusts active/operative word font & scale
      const wordFont =
        animation === 'variable_weight'
          ? `${isOperativeWord ? 900 : 400} ${isOperativeWord ? fontSize + 3 : fontSize}px "${brandKit.fontFamily}", sans-serif`
          : baseFont;
      ctx.font = wordFont;

      const wordW = ctx.measureText(word).width;
      const spaceW = ctx.measureText(' ').width;

      // 1. split_flap mechanical card backdrop per character
      if (animation === 'split_flap') {
        let cx = x;
        for (const ch of word) {
          const cw = ctx.measureText(ch).width;
          ctx.fillStyle = 'rgba(18, 18, 24, 0.92)';
          ctx.fillRect(cx - 1, y - fontSize + 4, cw + 2, fontSize + 4);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
          ctx.fillRect(cx - 1, y - fontSize / 2 + 4, cw + 2, 1.5);
          ctx.fillStyle = isCurrentWord ? accent : textColor;
          ctx.fillText(ch, cx, y);
          cx += cw;
        }
        x += wordW + spaceW;
        wordCursor += 1;
        continue;
      }

      // 2. marker_highlight sweeps yellow/accent highlighter swatch behind active & key words
      if (animation === 'marker_highlight' && (isCurrentWord || (isSpoken && isOperativeWord))) {
        const sweep = isCurrentWord ? Math.min(1, Math.max(0.25, wordStartFrac * 1.4)) : 1;
        ctx.save();
        ctx.fillStyle = accent;
        ctx.globalAlpha = 0.85;
        ctx.fillRect(x - 4, y - fontSize + 5, (wordW + 8) * sweep, fontSize + 3);
        ctx.restore();
      }

      // 3. word_stagger vertical pop & fade per word
      let yWordOffset = 0;
      let wordAlpha = isSpoken ? 1 : styleSpec.inactiveAlpha;
      if (animation === 'word_stagger') {
        if (!isSpoken) {
          wordAlpha = 0.08;
        } else if (isCurrentWord) {
          yWordOffset = Math.max(0, 1 - wordStartFrac * 2.2) * 10;
          wordAlpha = Math.min(1, 0.4 + wordStartFrac * 2.2);
        }
      }

      // 4. gradient_flow linear color shimmer
      let fillStyleToUse: string | CanvasGradient =
        isCurrentWord || animation === 'number_count_up' && /\d/.test(word)
          ? accent
          : textColor;
      if (animation === 'marker_highlight' && (isCurrentWord || (isSpoken && isOperativeWord))) {
        fillStyleToUse = '#0a0a0b';
      } else if (animation === 'gradient_flow') {
        const shift = ((sceneProgress * 2.2) % 1) * safeMaxW;
        const grad = ctx.createLinearGradient(leftPad + shift - 120, y, leftPad + shift + 160, y);
        grad.addColorStop(0, textColor);
        grad.addColorStop(0.5, accent);
        grad.addColorStop(1, '#fde68a');
        fillStyleToUse = grad;
      }

      // 5. 3d_extrude layered perspective depth shadow
      if (animation === '3d_extrude') {
        ctx.save();
        for (let depth = 5; depth >= 1; depth--) {
          ctx.fillStyle = depth === 5 ? '#000000' : accent;
          ctx.globalAlpha = depth === 5 ? 0.8 : 0.28;
          ctx.fillText(word, x + depth * 1.6, y + yWordOffset + depth * 1.6);
        }
        ctx.restore();
      }

      // 6. rgb_glitch split red/cyan ghost offsets
      if (animation === 'rgb_glitch') {
        const jitter = isCurrentWord || sceneProgress < 0.25 ? Math.sin(sceneProgress * 75) * 4.5 : 1.5;
        ctx.save();
        ctx.globalAlpha = 0.72;
        ctx.fillStyle = '#ff2a55';
        ctx.fillText(word, x - jitter, y + yWordOffset - 1);
        ctx.fillStyle = '#00e5ff';
        ctx.fillText(word, x + jitter, y + yWordOffset + 1);
        ctx.restore();
      }

      // 7. outline_to_fill hollow before word hit, solid after
      if (animation === 'outline_to_fill') {
        ctx.save();
        if (!isSpoken) {
          ctx.strokeStyle = textColor;
          ctx.lineWidth = 1.6;
          ctx.strokeText(word, x, y + yWordOffset);
        } else {
          ctx.fillStyle = isCurrentWord ? accent : textColor;
          ctx.fillText(word, x, y + yWordOffset);
        }
        ctx.restore();
      } else if (styleSpec.useHighlightBox && isCurrentWord && animation !== 'marker_highlight') {
        ctx.fillStyle = accent;
        ctx.fillRect(x - 5, y - fontSize + 4, wordW + 10, fontSize + 6);
        ctx.fillStyle = '#000000';
        ctx.fillText(word, x, y + yWordOffset);
      } else {
        ctx.save();
        ctx.globalAlpha = wordAlpha;
        ctx.fillStyle = fillStyleToUse;
        ctx.fillText(word, x, y + yWordOffset);
        ctx.restore();
      }

      // 8. squiggle_underline animated wavy line under operative/current words
      if (animation === 'squiggle_underline' && isSpoken && isOperativeWord) {
        const waveEnd = isCurrentWord ? Math.min(1, wordStartFrac * 1.5) : 1;
        const drawSpan = wordW * waveEnd;
        ctx.save();
        ctx.strokeStyle = accent;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        const wy = y + 7;
        for (let sx = 0; sx <= drawSpan; sx += 4) {
          const py = wy + Math.sin((sx + sceneProgress * 40) * 0.45) * 3;
          if (sx === 0) ctx.moveTo(x + sx, py);
          else ctx.lineTo(x + sx, py);
        }
        ctx.stroke();
        ctx.restore();
      }

      // 9. strike_and_replace slashes out opening myth word cleanly
      if (
        animation === 'strike_and_replace' &&
        wordCursor === 0 &&
        transformed.struckWord
      ) {
        const slashProgress = Math.min(1, sceneProgress * 2.6);
        ctx.save();
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(x - 3, y - fontSize * 0.35);
        ctx.lineTo(x - 3 + (wordW + 6) * slashProgress, y - fontSize * 0.35);
        ctx.stroke();
        ctx.restore();
      }

      x += wordW + spaceW;
      wordCursor += 1;
    }

    if (animation === 'mask_rise') {
      ctx.restore();
    }
  });

  return { blockEndY: startY + blockHeight };
}
