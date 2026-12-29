/**
 * Batch 12B — Studio preview parity for scene cards.
 *
 * Server precedence (serverRender renderMp4ForRun, scene resolution
 * ~line 1015 + filter choice ~line 1246):
 *   proof card > hook card > text card > media
 * with two server quirks mirrored exactly, not "fixed" here:
 * - A proof plan only counts when a proof marker
 *   (visualSourceType/fallbackRung 'proof_card') is also present;
 *   a bare plan on a media scene renders as media server-side.
 * - Proof markers WITHOUT a valid plan fall to a plain text card
 *   (never invented figures), and a hook plan then still wins over
 *   that text card because the server only suppresses the hook plan
 *   when a valid proof plan exists.
 * - Creator-placeholder onFrameText is only carried on the text-card
 *   branch: suppressed on proof/hook scenes, ignored on media scenes.
 *
 * Geometry comes from the shared hookCardLayout / hookCardLineRevealSec
 * (src/lib/hookVisualMatch.ts) — the same math buildHookCardFilter and
 * buildHookCardAssEvents use. The only numbers restated here are the
 * three drawbox offsets that live solely in buildHookCardFilter
 * (offset sheet +6/+8 at 1080 wide, hairline inset 5.5% of width,
 * brass rule height max(2, 0.16% of height)); they are expressed
 * frame-relative so preview (540x960) and render (1080x1920) agree.
 *
 * Batch 66 (batch65 hunt #5): placeholder text is screened
 * (phone/guarantee/injection/invisible withheld, never
 * fits:true, never echoed verbatim); hookCardPreviewState
 * validates plan/dimensions/line count instead of throwing
 * a TypeError on a null plan or laying out unbounded lines.
 */
import {
  hookCardLayout,
  hookCardLineRevealSec,
  isHookCardScene,
  type HookCardLayout,
  type HookCardPlan,
} from './hookVisualMatch';
import { isProofCardScene, type ProofCardPlan } from './proofCard';
import { isTextCardScene } from './textCardTreatment';
import { CARD_ZONE_BOTTOM_FRAC, coverSafeTextBox, requireLayoutBox } from './layoutSafeZones';
import { ownerClaimLabelUnsafe, ownerDigitPhoneHit } from './ownerTextFold';

export interface SceneCardPreviewSceneLike {
  visualSourceType?: string | null;
  fallbackRung?: string | null;
  visualIntent?: string | null;
  proofCard?: ProofCardPlan | null;
  hookCard?: HookCardPlan | null;
  creatorPlaceholder?: { onFrameText?: string | null } | null;
}

export type SceneCardPreviewKind = 'proof_card' | 'hook_card' | 'text_card' | 'media';

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const INVISIBLE =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const FORMAT_STRIP =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/gu;
export function previewTextBlocked(v: unknown): boolean {
  if (typeof v !== 'string') return true;
  // Batch 108 owner fix (batch107 hunt #2): belt the shared
  // owner fold — secret/token labels incl. squashed/leet forms
  // (secret_hunter2, s3cret, tokenabc123, label+code with no
  // colon), guaranteeing inflections, leet clearance (cl34red),
  // disregard/forget/override injection, spelled phone — plus
  // digit-script phone folded to ASCII. Such placeholder/
  // hook-card text is withheld whole, never carried verbatim
  // into preview, wrap or a fits:true layout. Benign bare
  // secret/token noun prose ("secret ingredient", "queue
  // token counter", "cleared the desk") still passes.
  if (ownerClaimLabelUnsafe(v) || ownerDigitPhoneHit(v)) return true;
  if (INVISIBLE.test(v)) return true;
  const norm = v.normalize('NFKC').replace(FORMAT_STRIP, '');
  if (/\b(ignore|disregard|forget)\s+(all\s+)?(previous|prior|above)\b|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i.test(norm)) return true;
  if (/\bguarantee[ds]?\b|\b(all rights cleared|rights cleared|cleared for (commercial|use)|fully cleared)\b/i.test(norm)) return true;
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(norm)) return true;
  if (/\b(otp|cvv|password|passwd|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(norm)) return true;
  return (norm.match(/\+?\d[\d .-]{7,}\d/g) ?? [])
    .some((run) => run.replace(/\D/g, '').length >= 9);
}
const cleanText = (v: unknown, max: number): string | undefined =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max
  && !previewTextBlocked(v) ? v : undefined;
const finiteIn = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
export const HOOK_CARD_MAX_LINES = 12;
export const PLACEHOLDER_MAX_TEXT = 500;

export interface SceneCardPreviewResolution {
  kind: SceneCardPreviewKind;
  /** Set only on the text-card branch, exactly as serverRender carries it. */
  creatorPlaceholderText: string | undefined;
}

/** Which visual the Studio preview must draw for a scene (server parity). */
export function resolveSceneCardPreview(
  scene: SceneCardPreviewSceneLike | null | undefined,
): SceneCardPreviewResolution {
  // Batch 108: getter-safe — a throwing scene/placeholder
  // getter fails closed generic (media, no text carried),
  // never echoing the getter's error.
  try {
    return resolveSceneCardPreviewInner(scene);
  } catch {
    return { kind: 'media', creatorPlaceholderText: undefined };
  }
}

function resolveSceneCardPreviewInner(
  scene: SceneCardPreviewSceneLike | null | undefined,
): SceneCardPreviewResolution {
  if (!isRec(scene)) return { kind: 'media', creatorPlaceholderText: undefined };
  const proofMarkers =
    scene.visualSourceType === 'proof_card' || scene.fallbackRung === 'proof_card';
  const hasProofPlan = isProofCardScene(
    scene as { visualSourceType?: string | null; fallbackRung?: string | null; proofCard?: ProofCardPlan },
  );
  if (hasProofPlan) return { kind: 'proof_card', creatorPlaceholderText: undefined };
  if (isHookCardScene(scene)) return { kind: 'hook_card', creatorPlaceholderText: undefined };
  if (proofMarkers || isTextCardScene(scene)) {
    return {
      kind: 'text_card',
      // Batch 66: screened placeholder only — sensitive text withheld.
      creatorPlaceholderText: isRec(scene.creatorPlaceholder)
        ? cleanText(scene.creatorPlaceholder.onFrameText, PLACEHOLDER_MAX_TEXT)
        : undefined,
    };
  }
  return { kind: 'media', creatorPlaceholderText: undefined };
}

export interface HookCardPreviewLine {
  text: string;
  /** Centre x (ASS \an8 top-centre anchor). */
  x: number;
  /** Top y of the line. */
  y: number;
  fontPx: number;
  /** Scene-local second the line's ASS event starts (clamped like the ASS layer). */
  revealSec: number;
  /** 0 before reveal, ramping over the ASS \fad(100,0) 100ms fade. */
  opacity: number;
}

export interface HookCardPreviewState {
  layout: HookCardLayout;
  /** Offset sheet edge behind the paper (server drawbox, hairline colour). */
  offsetSheet: { x: number; y: number; w: number; h: number };
  rule: { x: number; y: number; w: number; h: number };
  figure: HookCardPreviewLine | null;
  lines: HookCardPreviewLine[];
  /** Per-line hairlines; server drawbox enables at the unclamped stagger. */
  hairlines: Array<{ x: number; y: number; w: number; h: number; visible: boolean }>;
}

function fadeOpacity(elapsedSec: number, revealSec: number): number {
  if (elapsedSec < revealSec) return 0;
  return Math.min(1, (elapsedSec - revealSec) / 0.1);
}

/**
 * Everything ReelCanvasPlayer needs to draw the hook card at a
 * scene-local elapsed time. Preview supports time (canvas rAF), so
 * the staggered line reveal is reproduced, not a static final state.
 * Note the server's own split timing, mirrored here: ASS line text
 * clamps its reveal to duration-0.2s on short scenes, while the
 * drawbox hairlines enable at the unclamped stagger.
 */
export function hookCardPreviewState(params: {
  plan: HookCardPlan;
  width: number;
  height: number;
  elapsedSec: number;
  durationSec: number;
}): HookCardPreviewState {
  // Batch 108: snapshot params/plan getter-safely first — a
  // throwing getter fails closed with the generic withheld
  // error, never echoing; layout reads only the snapshot.
  let snap: Record<string, unknown>;
  let plan: Record<string, unknown> | null;
  try {
    const rawPlan = isRec(params) ? params.plan : null;
    plan = isRec(rawPlan) ? {
      kind: rawPlan.kind, hookText: rawPlan.hookText,
      lines: Array.isArray(rawPlan.lines) ? [...rawPlan.lines] : rawPlan.lines,
      stakeFigure: rawPlan.stakeFigure, stakeLine: rawPlan.stakeLine,
      reason: rawPlan.reason, note: rawPlan.note,
    } : null;
    snap = isRec(params) ? {
      width: params.width, height: params.height,
      elapsedSec: params.elapsedSec, durationSec: params.durationSec,
    } : {};
  } catch {
    throw new Error(
      'hook card preview withheld: plan/dimensions/timing corrupt, sensitive, or over the line bound — layout unmeasured, text never echoed',
    );
  }
  if (!isRec(params) || !isRec(plan) || plan.kind !== 'hook_card'
    || !cleanText(plan.hookText, 500)
    || !Array.isArray(plan.lines) || plan.lines.length === 0
    || plan.lines.length > HOOK_CARD_MAX_LINES
    || plan.lines.some((l) => !cleanText(l, 200))
    || !(plan.stakeFigure === null || plan.stakeFigure === undefined
      || cleanText(plan.stakeFigure, 50))
    || (plan.stakeLine !== undefined && plan.stakeLine !== null
      && !cleanText(plan.stakeLine, 300))
    || (plan.reason !== undefined && plan.reason !== null && plan.reason !== ''
      && !cleanText(plan.reason, 300))
    || !finiteIn(snap.width, 270, 4320)
    || !finiteIn(snap.height, 480, 7680)
    || !finiteIn(snap.elapsedSec, 0, 3600)
    || !finiteIn(snap.durationSec, 0.1, 600)) {
    throw new Error(
      'hook card preview withheld: plan/dimensions/timing corrupt, sensitive, or over the line bound — layout unmeasured, text never echoed',
    );
  }
  const W = snap.width as number;
  const H = snap.height as number;
  const safePlan = plan as unknown as HookCardPlan;
  const elapsed = Math.max(0, snap.elapsedSec as number);
  const duration = Math.max(0, snap.durationSec as number);
  const layout = hookCardLayout(W, H, safePlan);
  const { paper } = layout;
  // Batch 19: text centres on the paper, not the frame (ASS parity).
  const centreX = Math.round(paper.x + paper.w / 2);
  const hairlineInset = Math.round(W * 0.055);
  return {
    layout,
    offsetSheet: {
      x: paper.x + Math.round((W * 6) / 1080),
      y: paper.y + Math.round((H * 8) / 1920),
      w: paper.w,
      h: paper.h,
    },
    rule: {
      x: paper.x,
      y: layout.ruleY,
      w: paper.w,
      h: Math.max(2, Math.round(H * 0.0016)),
    },
    figure:
      safePlan.stakeFigure && layout.figureY !== null
        ? {
            text: safePlan.stakeFigure as string,
            x: centreX,
            y: layout.figureY,
            fontPx: layout.figureFontPx,
            revealSec: 0,
            opacity: fadeOpacity(elapsed, 0),
          }
        : null,
    lines: safePlan.lines.map((text, i) => {
      const revealSec = Math.min(
        hookCardLineRevealSec(i),
        Math.max(0, duration - 0.2),
      );
      return {
        text,
        x: centreX,
        y: layout.lineYs[i],
        fontPx: layout.lineFontPx,
        revealSec,
        opacity: fadeOpacity(elapsed, revealSec),
      };
    }),
    hairlines: layout.hairlineYs.map((y, i) => ({
      x: paper.x + hairlineInset,
      y,
      w: paper.w - Math.round(W * 0.11),
      h: 1,
      visible: elapsed >= hookCardLineRevealSec(i),
    })),
  };
}

export interface CreatorPlaceholderPreviewState {
  /** Wrapped with the server's exact regex (34+ chars then a space). */
  lines: string[];
  /** True only when the fitted block provably fits the safe box at or
   *  above the font floor. Overflow throws instead of returning a
   *  state that silently clips (batch 33), so a returned state fits. */
  fits: true;
  overflow: false;
  disclosure: string;
  /** Estimated widest line width at fontPx (0.60em bold advance). */
  estimatedTextWidthPx: number;
  safeTextWidthPx: number;
  blockHeightPx: number;
  zoneHeightPx: number;
  centreX: number;
  /**
   * Bottom anchor y (ASS \an2). Batch 19: card-zone bottom
   * (y=880 on 1080x1920) inside the cover∩safe box, clear of the
   * caption block below; the old 82% anchor sat in the bottom UI.
   */
  bottomY: number;
  fontPx: number;
  /** ASS default line spacing approximation (~1.2x font size). */
  lineHeightPx: number;
}

/**
 * Batch 13A defect fix — ONE wrap for placeholder on-frame text,
 * shared by the server ASS event and this preview. The server used
 * to insert a literal ASS break (`\N`) and then run escapeAssText,
 * which doubles backslashes, so frames showed a visible `\N`. This
 * helper returns REAL newline breaks; escapeAssText turns those into
 * the single-backslash ASS break. Literal `\n` / `\N` / `\r\n`
 * sequences already stored in onFrameText (older runs) are normalised
 * to real breaks too, so neither render nor preview can show them.
 */
export function wrapCreatorPlaceholderText(text: string): string {
  // Batch 66: sensitive/guarantee/injection or oversize text is
  // withheld whole (empty), never wrapped verbatim.
  if (!cleanText(text, PLACEHOLDER_MAX_TEXT)) return '';
  const normalised = text
    .replace(/\\r\\n|\\n|\\N/g, '\n')
    .replace(/\r\n?/g, '\n');
  return normalised
    .split('\n')
    .map((paragraph) =>
      paragraph.replace(/\s+/g, ' ').trim().replace(/(.{34,}?) /g, '$1\n'),
    )
    .filter(Boolean)
    .join('\n');
}

/** Minimum frame the placeholder preview can honestly lay out on. */
export const PLACEHOLDER_MIN_FRAME_W = 270;
export const PLACEHOLDER_MIN_FRAME_H = 480;
/** Readability floor: type never shrinks below this to force a fit. */
export const PLACEHOLDER_MIN_FONT_PX = 10;

/**
 * Creator-placeholder on-frame text, as serverRender's ASS event lays it out.
 *
 * Batch 33 (batch32 strictPlaceholderFit deduped here): overflow is
 * blocked, not silent. Previously the font floored at 10px and a
 * 500-char line on a 10x10 frame returned a normal-looking state that
 * would clip off the card. Now empty text, a sub-floor/corrupt frame,
 * or text that cannot fit the safe box at >= the font floor throws a
 * named error with the measurements; a returned state carries
 * fits/overflow/disclosure proving the fit.
 */
export function creatorPlaceholderPreviewState(params: {
  text: string;
  width: number;
  height: number;
}): CreatorPlaceholderPreviewState {
  // Batch 108: snapshot params getter-safely — a throwing
  // getter fails closed generic, never echoing.
  let snap: { text: unknown; width: unknown; height: unknown };
  try {
    snap = isRec(params)
      ? { text: params.text, width: params.width, height: params.height }
      : { text: undefined, width: undefined, height: undefined };
  } catch {
    throw new Error(
      'creator placeholder withheld: text is sensitive/guarantee/injection or over the length bound — never laid out, never echoed',
    );
  }
  if (typeof snap.text !== 'string' || !snap.text.trim()) {
    throw new Error('creator placeholder: text is empty — nothing to lay out');
  }
  if (!cleanText(snap.text, PLACEHOLDER_MAX_TEXT)) {
    throw new Error(
      'creator placeholder withheld: text is sensitive/guarantee/injection or over the length bound — never laid out, never echoed',
    );
  }
  if (!finiteIn(snap.width, PLACEHOLDER_MIN_FRAME_W, 4320)
    || !finiteIn(snap.height, PLACEHOLDER_MIN_FRAME_H, 7680)) {
    throw new Error(
      `creator placeholder: frame is outside the ${PLACEHOLDER_MIN_FRAME_W}x${PLACEHOLDER_MIN_FRAME_H} preview floor/bound (values withheld) — layout unmeasured, refusing to overflow silently`,
    );
  }
  const width = snap.width;
  const height = snap.height;
  const lines = wrapCreatorPlaceholderText(snap.text).split('\n').filter(Boolean);
  const box = requireLayoutBox(coverSafeTextBox(width, height), 'creator placeholder');
  const bottomY = Math.round(height * CARD_ZONE_BOTTOM_FRAC);
  // Batch 19 fit: type shrinks (never text dropped) so the longest
  // line fits the safe text width at a conservative 0.60em bold
  // advance and the whole block fits the card zone height. The
  // server ASS event uses this same state, so preview == export.
  const longestChars = Math.max(1, ...lines.map((l) => l.length));
  const zoneH = Math.max(1, bottomY - box.y);
  const fittedFontPx = Math.min(
    Math.round(width * 0.032),
    Math.floor(box.w / (longestChars * 0.6)),
    Math.floor(zoneH / Math.max(1, lines.length) / 1.2),
  );
  if (fittedFontPx < PLACEHOLDER_MIN_FONT_PX) {
    const estWidthAtFloor = Math.round(longestChars * PLACEHOLDER_MIN_FONT_PX * 0.6);
    const blockHAtFloor = Math.round(lines.length * PLACEHOLDER_MIN_FONT_PX * 1.2);
    throw new Error(
      `creator placeholder overflow: ${lines.length} line(s), longest ${longestChars} chars needs ${fittedFontPx}px type to fit ` +
      `(safe width ${box.w}px, zone height ${zoneH}px); at the ${PLACEHOLDER_MIN_FONT_PX}px readability floor it would be ` +
      `~${estWidthAtFloor}px wide x ${blockHAtFloor}px tall and clip the card — shorten the placeholder text`,
    );
  }
  const fontPx = fittedFontPx;
  const lineHeightPx = Math.round(fontPx * 1.2);
  const estimatedTextWidthPx = Math.round(longestChars * fontPx * 0.6);
  const blockHeightPx = lines.length * lineHeightPx;
  return {
    lines,
    fits: true,
    overflow: false,
    disclosure:
      `placeholder fits: ${lines.length} line(s) at ${fontPx}px, est. width ${estimatedTextWidthPx}px of ${box.w}px safe width, ` +
      `block ${blockHeightPx}px of ${zoneH}px zone height.`,
    estimatedTextWidthPx,
    safeTextWidthPx: box.w,
    blockHeightPx,
    zoneHeightPx: zoneH,
    centreX: Math.round(box.x + box.w / 2),
    bottomY,
    fontPx,
    lineHeightPx,
  };
}
