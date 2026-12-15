/**
 * Caption authoring lint (batch 4, 12 Dec 2026).
 *
 * Batch 3 judge: captions were noun-list filler ("ice · water") — labels
 * for the picture, not the point. Each on-screen caption must carry the
 * point's sharpest phrase or number: a verb/verdict, a number with unit,
 * a quoted fragment, or a concrete anchor. A caption that is only nouns
 * joined by separators (or a bare abstract noun phrase) is filler.
 *
 * Repair is deterministic and honest: it extracts the sharpest phrase
 * already present in the scene's spoken line (number+unit first, then a
 * verdict fragment). It never invents a number or claim; when the spoken
 * line has nothing sharp either, the caption is flagged for rewrite
 * (needs-buyer-input territory) and left unchanged.
 */
import { concreteAnchors } from './originalityLint';
import {
  hasUnsafeClaimText, redactUnsafeClaimText,
  stripInvisibleControls,
} from './proofCard';
import { ownerClaimLabelUnsafe } from './ownerTextFold';
import {
  assessCaptionFragment,
  captionBandContrastRatio,
  guardCaptionRepair,
  MIN_CAPTION_BACKING_ALPHA,
} from './captionRules';
import {
  CAPTION_GRAMMAR_PROMPT_BLOCK,
  captionAlignment,
  detectObjectLabelCaption,
  isPlaceholderCaption,
  truncatedCaptionWord,
} from './captionGrammar';

export interface CaptionSceneInput {
  sceneNumber: number;
  onScreenCaption: string;
  voiceoverLine: string;
  /** Scene label used as disclosed fallback when a repair is a fragment. */
  sceneLabel?: string;
  /**
   * Caption-band backing alpha the render will use, when known. Below
   * MIN_CAPTION_BACKING_ALPHA white text fails on bright stock
   * (contrast_risk). Omit when the render layer owns the band.
   */
  backingAlpha?: number;
  /** Image description / concrete nouns, when known: captions traced to
   * these instead of the spoken line are object labels (batch 14). */
  visualDescription?: string;
  concreteNouns?: string[];
  /** Worst-case background brightness 0..1 (default bright stock 0.95). */
  backgroundSrgb?: number;
}

export interface CaptionFlag {
  sceneNumber: number;
  caption: string;
  code:
    | 'noun_list_filler'
    | 'abstract_filler'
    | 'empty_caption'
    | 'fragment_caption'
    | 'contrast_risk'
    | 'object_label_caption'
    | 'caption_voiceover_mismatch'
    | 'placeholder_caption'
    | 'truncated_caption'
    | 'caption_overflow'
    /** Batch 35: corrupt input (non-string, NaN alpha, ASS metachars). */
    | 'invalid_caption_input'
    /** Batch 35: script the sharpness markers do not read — unmeasured, not filler. */
    | 'unmeasured_caption';
  message: string;
  /** Deterministic replacement extracted from the spoken line, if any. */
  repairCaption: string | null;
  /** What a rewrite/render change must do to clear this flag. */
  repairDirective: string;
}

// Verb stems with inflection suffixes: "traps/fails/drops/stops" are
// verdict verbs too (batch 4 live false positives when only base forms
// matched). Stems chosen to avoid noun collisions where possible.
const VERBISH =
  /\b(is|are|was|were|be|been|has|have|had|do|does|did|will|would|can|could|should|must|never|ate|rose|fell|lost|won|paid|kept|took|gave|made|left|grew|bought|sold|spent|earned|saved|died|broke|stole)\b|\b(stop|keep|lose|pay|cost|eat|grow|shrink|rise|fall|raise|charge|take|give|make|leave|hold|wait|check|move|quit|skip|avoid|start|buy|sell|earn|spend|save|thank|follow|comment|share|watch|read|write|call|ask|tell|show|hide|break|fix|build|fail|win|beat|hurt|help|kill|steal|burn|melt|drain|leak|erode|trap|drop|climb|rot|lag|lag|bite|cut|lock|sit|stand|run|walk|count|add|double|halve|lower|steal|bleed|starve|crush|squeeze|punish|reward|treat|use|think|believe|trust|fear|want|need|know|feel|look|seem|turn|become|pretend|ignore|chase|copy|pick|choose|protect|profit|hurt|fund|cover|spread|affect|reduce|track)(s|es|ed|ing)?\b/i;

const ABSTRACT_ONLY =
  /^(the |a |an )?(value|growth|future|success|wealth|freedom|importance|quality|risk|risks|result|results|benefits?|power|impact|change|progress|stability|security|opportunity|potential|inflation|purchasing power|diversification|returns?|interest|savings?|money|finance|time|effort|consistency|discipline|mindset|journey|habits?|goals?)( (and|&|of|in|for|to) (the |a |an )?\w+)?$/i;

function words(text: string): string[] {
  return typeof text === 'string' ? text.trim().split(/\s+/).filter(Boolean) : [];
}

// Batch 35 (batch34 hunt): Hindi caption markers + Unicode-digit
// normalisation. A Hindi caption was mislabelled abstract_filler
// because every sharpness regex was ASCII-only.
const HINDI_VERBISH = /(खा गया|खा गई|बढ़ा|बढ़ी|बढ़ता|बढ़ती|घटा|गिरा|गिरी|खोया|खोए|कमाया|बचाया|दिया|लिया|हुआ|हुई|रुका|बदला|बदली|काम करता|काम किया|मिला|मिली|गया|गई|गए|आया|आई|आए|हुए|रहा|रही|रहे)/;
const NEGATORS = new Set(['never', 'not', 'no', 'dont', "don't", 'nahi', 'mat', 'नहीं', 'मत', 'कभी']);
const INVISIBLE_CAPTION = /[\u00ad\u034f\u061c\u180b-\u180f\u200b\u200e\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\uffa0]/;
// Batch 58 (batch57 hunt #3): guarantee/injection/clearance captions
// linted clean, a phone caption read sharp, and repair returned
// scenes still carrying "guaranteed". Unsafe text is flagged
// invalid, never sharp, and only ever handed back redacted.
// Batch 100 (batch99 hunt #2): the proofCard screen missed bare
// secret/token labels, guaranteeing, cl34red clearance,
// disregard/forget/override injection and spelled-out phone —
// that set read sharp and lint-clean, and repair could repair a
// caption TO such a phrase from the spoken line. The owner-fold
// delta belts the screen; plain prose ("cleared the desk") and
// currency figures keep their existing path.
const unsafeCaptionText = (text: unknown): boolean =>
  typeof text === 'string'
  && (INVISIBLE_CAPTION.test(text) || hasUnsafeClaimText(text)
    || ownerClaimLabelUnsafe(text));
const safeCaptionText = (text: unknown): string => {
  if (typeof text !== 'string') return '';
  // Label/claim text is withheld whole: span redaction cannot
  // reliably excise a secret label plus its value, so no part of
  // the line is handed back. Phone/guarantee span redaction
  // (batch 58) is unchanged for the rest.
  if (ownerClaimLabelUnsafe(text)) return '';
  return redactUnsafeClaimText(stripInvisibleControls(text));
};
// Batch 125 (batch124 hunt #3): bounds are enforced, not just
// flagged — at most 30 scenes are processed/returned, concrete
// nouns and per-scene text are capped, and extra scene fields
// are screened getter-safely before any scene is handed back
// (a screened extra field used to ride back verbatim 12 of 12,
// and a throwing extra-field getter was carried on the scene).
// Benign extra fields (durationSec, clean notes, CC-BY 4.0
// licence text verbatim, never cleared) are preserved.
export const CAPTION_MAX_SCENES = 30;
export const CAPTION_MAX_CONCRETE_NOUNS = 50;
const CAPTION_TEXT_MAX = 1000;
const VOICE_TEXT_MAX = 4000;
const META_TEXT_MAX = 2000;
const NOUN_TEXT_MAX = 200;
const EXTRA_TEXT_MAX = 1000;
const EXTRA_KEYS_MAX = 32;
const EXTRA_ITEMS_MAX = 50;
const EXTRA_BUDGET_MAX = 8000;
const KNOWN_SCENE_KEYS = new Set([
  'sceneNumber', 'onScreenCaption', 'voiceoverLine', 'sceneLabel',
  'backingAlpha', 'visualDescription', 'concreteNouns', 'backgroundSrgb',
]);
const cappedSafeText = (text: unknown, max: number): string =>
  safeCaptionText(text).slice(0, max);

interface ExtraSanitizeState { withheld: boolean; budget: number }
const DROP_EXTRA = Symbol('drop-extra');
function sanitizeExtraValue(
  value: unknown, depth: number, state: ExtraSanitizeState,
): unknown {
  if (typeof value === 'string') {
    if (unsafeCaptionText(value)) { state.withheld = true; return ''; }
    const capped = value.slice(0, EXTRA_TEXT_MAX);
    if (capped.length !== value.length) state.withheld = true;
    if (capped.length > state.budget) { state.withheld = true; return ''; }
    state.budget -= capped.length;
    return capped;
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) { state.withheld = true; return DROP_EXTRA; }
    return value;
  }
  if (typeof value === 'boolean' || value === null) return value;
  if (Array.isArray(value)) {
    if (depth >= 3) { state.withheld = true; return DROP_EXTRA; }
    let items: unknown[];
    try { items = value.slice(0, EXTRA_ITEMS_MAX); } catch {
      state.withheld = true; return DROP_EXTRA;
    }
    if (value.length > EXTRA_ITEMS_MAX) state.withheld = true;
    const out: unknown[] = [];
    for (const item of items) {
      const clean = sanitizeExtraValue(item, depth + 1, state);
      if (clean !== DROP_EXTRA) out.push(clean);
    }
    return out;
  }
  if (typeof value === 'object' && value !== null) {
    if (depth >= 3) { state.withheld = true; return DROP_EXTRA; }
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) {
      state.withheld = true; return DROP_EXTRA;
    }
    let keys: string[];
    try { keys = Object.keys(value); } catch {
      state.withheld = true; return DROP_EXTRA;
    }
    if (keys.length > EXTRA_KEYS_MAX) state.withheld = true;
    const out: Record<string, unknown> = {};
    for (const key of keys.slice(0, EXTRA_KEYS_MAX)) {
      if (key.length > 100 || unsafeCaptionText(key)) {
        state.withheld = true; continue;
      }
      let raw: unknown;
      try { raw = (value as Record<string, unknown>)[key]; } catch {
        state.withheld = true; continue;
      }
      if (raw === undefined) continue;
      const clean = sanitizeExtraValue(raw, depth + 1, state);
      if (clean !== DROP_EXTRA) out[key] = clean;
    }
    return out;
  }
  state.withheld = true;
  return DROP_EXTRA;
}

/**
 * Scene copy safe to hand back: known text screened/capped,
 * concrete nouns capped, extra fields screened getter-safely
 * (screened/throwing/overlong extra content withheld generic,
 * benign extra content preserved verbatim).
 */
function safeSceneCopyWithReport<T extends CaptionSceneInput>(
  scene: T,
): { scene: T; extraWithheld: boolean; knownCorrupt: boolean } {
  const state: ExtraSanitizeState = { withheld: false, budget: EXTRA_BUDGET_MAX };
  let knownCorrupt = false;
  const out: Record<string, unknown> = {};
  let keys: string[] = [];
  try { keys = Object.keys(scene as Record<string, unknown>); } catch {
    state.withheld = true;
    knownCorrupt = true;
  }
  if (keys.length > EXTRA_KEYS_MAX + KNOWN_SCENE_KEYS.size) {
    state.withheld = true;
  }
  for (const key of keys.slice(0, EXTRA_KEYS_MAX + KNOWN_SCENE_KEYS.size)) {
    if (KNOWN_SCENE_KEYS.has(key)) continue;
    if (key.length > 100 || unsafeCaptionText(key)) {
      state.withheld = true; continue;
    }
    let raw: unknown;
    try { raw = (scene as Record<string, unknown>)[key]; } catch {
      state.withheld = true; continue;
    }
    if (raw === undefined) continue;
    const clean = sanitizeExtraValue(raw, 0, state);
    if (clean !== DROP_EXTRA) out[key] = clean;
  }
  const readKnown = (key: string): unknown => {
    try { return (scene as Record<string, unknown>)[key]; } catch {
      state.withheld = true;
      knownCorrupt = true;
      return undefined;
    }
  };
  const sceneNumber = readKnown('sceneNumber');
  out.sceneNumber = Number.isInteger(sceneNumber)
    && (sceneNumber as number) >= 1 ? sceneNumber : 0;
  out.onScreenCaption = cappedSafeText(
    readKnown('onScreenCaption'), CAPTION_TEXT_MAX);
  out.voiceoverLine = cappedSafeText(
    readKnown('voiceoverLine'), VOICE_TEXT_MAX);
  const sceneLabel = readKnown('sceneLabel');
  if (sceneLabel !== undefined) {
    out.sceneLabel = cappedSafeText(sceneLabel, META_TEXT_MAX);
  }
  const visualDescription = readKnown('visualDescription');
  if (visualDescription !== undefined) {
    out.visualDescription = cappedSafeText(visualDescription, META_TEXT_MAX);
  }
  const backingAlpha = readKnown('backingAlpha');
  if (typeof backingAlpha === 'number' && Number.isFinite(backingAlpha)
    && backingAlpha >= 0 && backingAlpha <= 1) {
    out.backingAlpha = backingAlpha;
  } else if (backingAlpha !== undefined) state.withheld = true;
  const backgroundSrgb = readKnown('backgroundSrgb');
  if (typeof backgroundSrgb === 'number' && Number.isFinite(backgroundSrgb)
    && backgroundSrgb >= 0 && backgroundSrgb <= 1) {
    out.backgroundSrgb = backgroundSrgb;
  } else if (backgroundSrgb !== undefined) state.withheld = true;
  const concreteNouns = readKnown('concreteNouns');
  if (concreteNouns !== undefined) {
    if (Array.isArray(concreteNouns)) {
      let nouns: unknown[] = [];
      try { nouns = concreteNouns.slice(0, CAPTION_MAX_CONCRETE_NOUNS); }
      catch { state.withheld = true; }
      if (concreteNouns.length > CAPTION_MAX_CONCRETE_NOUNS) {
        state.withheld = true;
      }
      out.concreteNouns = nouns.map(
        (n) => cappedSafeText(n, NOUN_TEXT_MAX));
    } else {
      state.withheld = true;
      out.concreteNouns = [];
    }
  }
  return { scene: out as T, extraWithheld: state.withheld, knownCorrupt };
}
function normCaptionWords(text: string): string[] {
  return text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);
}
function captionDigits(text: string): string[] {
  // Fold Devanagari/Arabic-Indic/fullwidth digits to ASCII so a
  // figure is compared by value, not by script.
  const folded = text.replace(/[\u0966-\u096f\u0660-\u0669\u06f0-\u06f9\uff10-\uff19]/g, (ch) => {
    const cp = ch.codePointAt(0) ?? 48;
    const base = cp >= 0xff10 ? 0xff10 : cp >= 0x0966 && cp <= 0x096f ? 0x0966 : cp >= 0x06f0 ? 0x06f0 : 0x0660;
    return String(cp - base);
  });
  return [...folded.matchAll(/\d[\d,]*(?:\.\d+)?/g)].map((m) => m[0].replace(/,/g, ''));
}
function captionScriptUnmeasured(caption: string): boolean {
  const letters = [...caption].filter((ch) => /\p{L}/u.test(ch));
  if (letters.length < 4) return false;
  const read = letters.filter((ch) => /[a-zA-Z\u0900-\u097f]/.test(ch)).length;
  return read / letters.length < 0.5;
}

/** True when the caption carries a sharp element (number/anchor/verdict). */
export function captionIsSharp(caption: string): boolean {
  const c = typeof caption === 'string' ? caption.trim() : '';
  if (!c || c.length > CAPTION_TEXT_MAX || unsafeCaptionText(c)) return false;
  if (/[₹$]\s?[\d,]+|\d+(?:\.\d+)?\s?%|\d+\s?(lakh|crore|thousand|months?|years?|weeks?|days?|rupees?)\b/i.test(c)) return true;
  if (/\p{Nd}/u.test(c) && /(रुपये|रुपया|प्रतिशत|महीने|साल|दिन|घंटे)/.test(c)) return true;
  if (HINDI_VERBISH.test(c) && words(c).length >= 2) return true;
  if (concreteAnchors(c).some((a) => a.kind === 'number' || a.kind === 'personal_event' || a.kind === 'quoted')) return true;
  if (VERBISH.test(c) && words(c).length >= 2) return true;
  if (/[!?]$/.test(c) && words(c).length >= 3) return true;
  return false;
}

/**
 * Batch 7: a label that only names things ("passbook · table", "idle
 * cash", "savings account safety") is not a verdict/sharp phrase. This
 * is deliberately deterministic: verb/verdict, number+unit, quoted or
 * personal anchor passes; everything else is a noun label. It does not
 * claim semantic understanding beyond those disclosed signals.
 */
export function isNounLabelCaption(caption: string): boolean {
  const c = (typeof caption === 'string' ? caption : '').trim().replace(/^\p{Nd}+[.)]\s*/u, '');
  if (!c) return true;
  if (/[·•|/]/.test(c) && !VERBISH.test(c)) return true;
  return !captionIsSharp(c);
}

function lintCaptionInner(scene: CaptionSceneInput): CaptionFlag | null {
  // Batch 35: corrupt shapes fail closed as a flag, never throw and
  // never pass (non-string caption threw; NaN backingAlpha passed
  // the contrast check because NaN < 4.5 is false).
  const raw = (typeof scene === 'object' && scene !== null ? scene : {}) as CaptionSceneInput;
  const sceneNumber = Number.isInteger(raw.sceneNumber) && raw.sceneNumber >= 1 ? raw.sceneNumber : 0;
  const invalid = (message: string): CaptionFlag => ({
    sceneNumber,
    caption: safeCaptionText(
      typeof raw.onScreenCaption === 'string' ? raw.onScreenCaption.trim() : ''),
    code: 'invalid_caption_input',
    message,
    repairCaption: null,
    repairDirective: 'Supply the caption and spoken line as real text with measured render values; corrupt input is never passed as aligned.',
  });
  if (sceneNumber === 0) return invalid('Caption sceneNumber is not a positive integer — caption identity is corrupt.');
  if (typeof raw.onScreenCaption !== 'string' || typeof raw.voiceoverLine !== 'string') {
    return invalid(`Scene ${sceneNumber} caption/spoken line is not text — alignment is unmeasured, not passed.`);
  }
  if (INVISIBLE_CAPTION.test(raw.onScreenCaption) || INVISIBLE_CAPTION.test(raw.voiceoverLine)) {
    return invalid(`Scene ${sceneNumber} caption/spoken line contains invisible/bidi characters.`);
  }
  if (unsafeCaptionText(raw.onScreenCaption) || unsafeCaptionText(raw.voiceoverLine)) {
    return invalid(`Scene ${sceneNumber} caption/spoken line carries a sensitive identifier or guarantee/injection/clearance prose — it must never render or be read aloud; redact it first. Guarantee prose is not evidence of an outcome.`);
  }
  if (raw.backingAlpha !== undefined
    && (!Number.isFinite(raw.backingAlpha) || raw.backingAlpha < 0 || raw.backingAlpha > 1)) {
    return invalid(`Scene ${sceneNumber} backingAlpha is not in 0..1 — contrast read would be fiction.`);
  }
  if (raw.backgroundSrgb !== undefined
    && (!Number.isFinite(raw.backgroundSrgb) || raw.backgroundSrgb < 0 || raw.backgroundSrgb > 1)) {
    return invalid(`Scene ${sceneNumber} backgroundSrgb is not in 0..1.`);
  }
  // Batch 125: per-scene text / noun bounds are enforced —
  // overlong text and unbounded concreteNouns are invalid,
  // never processed or handed back whole.
  if (raw.onScreenCaption.length > CAPTION_TEXT_MAX
    || raw.voiceoverLine.length > VOICE_TEXT_MAX
    || (typeof raw.sceneLabel === 'string'
      && raw.sceneLabel.length > META_TEXT_MAX)
    || (typeof raw.visualDescription === 'string'
      && raw.visualDescription.length > META_TEXT_MAX)) {
    return invalid(`Scene ${sceneNumber} caption/spoken/meta text is over the per-scene length bound — withheld, never handed back whole.`);
  }
  if (raw.concreteNouns !== undefined
    && (!Array.isArray(raw.concreteNouns)
      || raw.concreteNouns.length > CAPTION_MAX_CONCRETE_NOUNS
      || raw.concreteNouns.some(
        (n) => typeof n !== 'string' || n.length > NOUN_TEXT_MAX))) {
    return invalid(`Scene ${sceneNumber} concreteNouns must be at most ${CAPTION_MAX_CONCRETE_NOUNS} short strings.`);
  }
  if (raw.visualDescription !== undefined && typeof raw.visualDescription !== 'string') {
    return invalid(`Scene ${sceneNumber} visualDescription must be a string.`);
  }
  if (raw.sceneLabel !== undefined && typeof raw.sceneLabel !== 'string') {
    return invalid(`Scene ${sceneNumber} sceneLabel must be a string.`);
  }
  if (unsafeCaptionText(raw.visualDescription)
    || unsafeCaptionText(raw.sceneLabel)
    || (raw.concreteNouns ?? []).some((n) => unsafeCaptionText(n))) {
    return invalid(`Scene ${sceneNumber} visual metadata carries sensitive/guarantee/injection text — withheld, never echoed or used to derive a caption.`);
  }
  scene = raw;
  const caption = scene.onScreenCaption.trim();
  if (!caption) {
    return {
      sceneNumber: scene.sceneNumber,
      caption,
      code: 'empty_caption',
      message: `Scene ${scene.sceneNumber} has no on-screen caption; sound-off viewers get nothing.`,
      repairCaption: sharpestPhrase(scene.voiceoverLine),
      repairDirective: 'Author a complete verdict/number caption phrase for this scene; sound-off viewers must get the point from text alone.',
    };
  }
  // Batch 14: placeholder text is never a caption, however sharp-shaped.
  if (isPlaceholderCaption(caption)) {
    return {
      sceneNumber: scene.sceneNumber,
      caption,
      code: 'placeholder_caption',
      message: `Scene ${scene.sceneNumber} caption "${caption}" is unfilled placeholder text.`,
      repairCaption: sharpestPhrase(scene.voiceoverLine),
      repairDirective: 'Fill the placeholder with the buyer detail or replace it with the sharpest complete phrase from the spoken line; placeholder text must never render.',
    };
  }
  if (/[{}\\]/.test(caption)) {
    return {
      sceneNumber: scene.sceneNumber,
      caption,
      code: 'invalid_caption_input',
      message: `Scene ${scene.sceneNumber} caption "${caption}" contains ASS metacharacters ({} or backslash) that the subtitle escape mangles.`,
      repairCaption: sharpestPhrase(scene.voiceoverLine),
      repairDirective: 'Author the caption without ASS metacharacters; the rendered text must be the authored text.',
    };
  }
  // Batch 14 root cause: caption traced to image elements ("notebook ·
  // pen" on an index-fund line). Captions come from speech, never visuals.
  const objectLabel = detectObjectLabelCaption({
    caption,
    voiceoverLine: scene.voiceoverLine,
    visualDescription: scene.visualDescription,
    concreteNouns: scene.concreteNouns,
  });
  const hasVisualMeta = Boolean(scene.visualDescription?.trim() || scene.concreteNouns?.length);
  if (objectLabel.isObjectLabel && hasVisualMeta) {
    return {
      sceneNumber: scene.sceneNumber,
      caption,
      code: 'object_label_caption',
      message: `Scene ${scene.sceneNumber} caption "${caption}" labels image elements (${objectLabel.visualOnlyTokens.join(', ')}) instead of carrying the spoken line.`,
      repairCaption: sharpestPhrase(scene.voiceoverLine),
      repairDirective: 'Replace with a compression of the spoken line (sharpest phrase/figure/verdict). Never derive captions from visual description or concrete nouns — the picture already shows the objects.',
    };
  }
  // Batch 14: mid-word truncation ("fees eat your retur", "MAN").
  const truncated = truncatedCaptionWord(caption, scene.voiceoverLine);
  if (truncated && words(caption).length >= 2) {
    return {
      sceneNumber: scene.sceneNumber,
      caption,
      code: 'truncated_caption',
      message: `Scene ${scene.sceneNumber} caption "${caption}" is cut mid-word ("${truncated}").`,
      repairCaption: sharpestPhrase(scene.voiceoverLine),
      repairDirective: 'Restore the full word or replace with a complete phrase from the spoken line; never ship a caption cut mid-word.',
    };
  }
  // Batch 35: unread script = unmeasured before any fragment/filler
  // label; a Hindi verdict verb is a complete phrase even though
  // the ASCII fragment assessor cannot see the verb.
  if (captionScriptUnmeasured(caption) && !captionIsSharp(caption)) {
    return {
      sceneNumber: scene.sceneNumber,
      caption,
      code: 'unmeasured_caption',
      message: `Scene ${scene.sceneNumber} caption "${caption}" is in a script the sharpness markers do not read — sharpness is unmeasured, not filler.`,
      repairCaption: null,
      repairDirective: 'Judge this caption with a reader of its script; do not ship it on an ASCII sharpness pass.',
    };
  }
  // Batch 6: a sharp-but-fragment caption ("cash melts a little every")
  // is still unreadable sound-off — fragment check outranks sharpness.
  const fragment = assessCaptionFragment(caption);
  if (!fragment.complete && !HINDI_VERBISH.test(caption)
    && !(/\p{Nd}/u.test(caption) && /(रुपये|रुपया|प्रतिशत|महीने|साल|दिन|घंटे)/.test(caption))) {
    const separatorList = /[·•|/]/.test(caption) || (caption.match(/,/g) ?? []).length >= 1;
    const code = separatorList && !VERBISH.test(caption)
      ? 'noun_list_filler'
      : captionIsSharp(caption)
        ? 'fragment_caption'
        : 'abstract_filler';
    return {
      sceneNumber: scene.sceneNumber,
      caption,
      code,
      message:
        code === 'noun_list_filler'
          ? `Scene ${scene.sceneNumber} caption "${caption}" is a noun list labelling the picture, not the point.`
          : code === 'fragment_caption'
            ? `Scene ${scene.sceneNumber} caption "${caption}" is a fragment (${fragment.reasons.join('; ')}); sound-off viewers cannot finish the thought.`
            : `Scene ${scene.sceneNumber} caption "${caption}" is abstract filler with no verb, number, or concrete anchor.`,
      repairCaption: sharpestPhrase(scene.voiceoverLine),
      repairDirective:
        'Replace with a complete readable phrase: verb or deliberate verdict, no dangling preposition/article ending, no mid-phrase cut. Never ship a repair fragment — fall back to the original caption or scene label, disclosed.',
    };
  }
  // Batch 14: safe-zone overflow — a caption that wraps past 3 lines at
  // vertical line length cannot fit the caption zone at readable size.
  if (words(caption).length > 12 || caption.length > 84) {
    return {
      sceneNumber: scene.sceneNumber,
      caption,
      code: 'caption_overflow',
      message: `Scene ${scene.sceneNumber} caption "${caption}" is ${words(caption).length} words / ${caption.length} chars — it wraps beyond the caption safe zone at readable size.`,
      repairCaption: sharpestPhrase(scene.voiceoverLine),
      repairDirective: 'Shorten to the sharpest complete phrase from the spoken line (one emphasised idea, fits 2-3 lines); never truncate mid-word to fit.',
    };
  }
  // Batch 35 (batch34 hunt): a sharp caption inventing a figure the
  // spoken line never said, or negating it, passed as aligned.
  // Figures compare by value across digit scripts; a substantive
  // spoken line (>=5 words) or one carrying its own figures is the
  // attestation source. A stub line ("x") attests nothing either way.
  const voiceDigitSet = new Set(captionDigits(scene.voiceoverLine));
  const invented = captionDigits(caption).filter((d) => !voiceDigitSet.has(d));
  if (invented.length && (voiceDigitSet.size > 0 || words(scene.voiceoverLine).length >= 5)) {
    return {
      sceneNumber: scene.sceneNumber,
      caption,
      code: 'caption_voiceover_mismatch',
      message: `Scene ${scene.sceneNumber} caption figure ${invented.join(', ')} does not appear in the spoken line "${scene.voiceoverLine.trim()}" — an invented caption number.`,
      repairCaption: sharpestPhrase(scene.voiceoverLine),
      repairDirective: 'Use only figures the spoken line actually says, or re-record the line with the figure in it; captions never invent numbers.',
    };
  }
  const capWords = normCaptionWords(caption);
  const voiceWords = normCaptionWords(scene.voiceoverLine);
  const capNeg = capWords.some((w) => NEGATORS.has(w));
  const voiceNeg = voiceWords.some((w) => NEGATORS.has(w));
  const sharedWords = capWords.filter((w) => voiceWords.includes(w)).length;
  if (capNeg !== voiceNeg && sharedWords >= 2) {
    return {
      sceneNumber: scene.sceneNumber,
      caption,
      code: 'caption_voiceover_mismatch',
      message: `Scene ${scene.sceneNumber} caption "${caption}" and spoken line "${scene.voiceoverLine.trim()}" disagree on negation — the opposite claim is not aligned.`,
      repairCaption: sharpestPhrase(scene.voiceoverLine),
      repairDirective: 'Make the caption carry the same claim as the spoken line, negation included.',
    };
  }
  // Batch 14: caption unrelated to the spoken beat. The caption need not
  // copy the voiceover, but a sharp caption sharing no content token (and
  // no number) with a real spoken line is caption-voiceover mismatch.
  const alignment = captionAlignment(caption, scene.voiceoverLine);
  if (
    alignment.score === 0 &&
    !alignment.sharedNumber &&
    words(scene.voiceoverLine).length >= 5 &&
    alignment.unmatchedTokens.length >= 2
  ) {
    return {
      sceneNumber: scene.sceneNumber,
      caption,
      code: 'caption_voiceover_mismatch',
      message: `Scene ${scene.sceneNumber} caption "${caption}" shares no content word with the spoken line "${scene.voiceoverLine.trim()}" — it does not go with the video.`,
      repairCaption: sharpestPhrase(scene.voiceoverLine),
      repairDirective: 'Replace with a compression of this scene\'s spoken line (sharpest phrase/figure/verdict); captions must match the beat they sit on.',
    };
  }
  if (!captionIsSharp(caption)) {
    return {
      sceneNumber: scene.sceneNumber,
      caption,
      code: 'abstract_filler',
      message: `Scene ${scene.sceneNumber} caption "${caption}" is abstract filler with no verb, number, or concrete anchor.`,
      repairCaption: sharpestPhrase(scene.voiceoverLine),
      repairDirective: 'Replace with the point\'s sharpest complete phrase or number+unit from the spoken line.',
    };
  }
  // Batch 6 contrast-risk: text is fine but the band behind it is not.
  if (scene.backingAlpha !== undefined) {
    const ratio = captionBandContrastRatio(scene.backingAlpha, scene.backgroundSrgb ?? 0.95);
    if (ratio < 4.5) {
      return {
        sceneNumber: scene.sceneNumber,
        caption,
        code: 'contrast_risk',
        message: `Scene ${scene.sceneNumber} caption band alpha ${scene.backingAlpha.toFixed(2)} gives only ${ratio.toFixed(1)}:1 white-text contrast on bright stock; sound-off viewers cannot read it over bright footage.`,
        repairCaption: null,
        repairDirective: `Raise the caption backing band alpha to at least ${MIN_CAPTION_BACKING_ALPHA} (darker/more opaque backing sized to the text, safe-zone position unchanged), or add an equivalent outline+shadow combo. Do not lighten the band to show footage.`,
      };
    }
  }
  return null;
}

/**
 * Batch 100: getter-safe seam — a throwing getter on the scene
 * flags invalid_caption_input generic, never a throw echoing the
 * getter's message and never a clean pass.
 */
export function lintCaption(scene: CaptionSceneInput): CaptionFlag | null {
  try {
    return lintCaptionInner(scene);
  } catch {
    return {
      sceneNumber: 0,
      caption: '',
      code: 'invalid_caption_input',
      message: 'Caption scene input is corrupt (throwing getter or unreadable field) — alignment is unmeasured, not passed; the value is never echoed here.',
      repairCaption: null,
      repairDirective: 'Supply the caption and spoken line as real text with measured render values; corrupt input is never passed as aligned.',
    };
  }
}

/**
 * Sharpest COMPLETE phrase already in the spoken line: number+unit
 * fragment first, else the clause carrying a verdict verb. Batch 6:
 * candidate windows around the anchor are searched and only a window
 * passing the fragment guard (complete readable phrase, no dangling
 * ending, no mid-phrase cut) may be returned — the old fixed 5-word
 * slice produced fragments ("cash melts a little every") that crashed
 * sound-off readability. Returns null when no complete sharp window
 * exists (never invents, never returns a fragment). Always a proper
 * sub-phrase of the line, never the whole spoken line copied.
 */
export function sharpestPhrase(line: string): string | null {
  if (typeof line === 'string' && line.length > VOICE_TEXT_MAX) return null;
  // Screen the invisible-stripped copy: bidi controls strip and
  // the phrase returns clean (batch44), while an invisible-split
  // secret/guarantee spelling still reads unsafe once stripped.
  if (typeof line === 'string'
    && unsafeCaptionText(stripInvisibleControls(line))) return null;
  const text = stripInvisibleControls(typeof line === 'string' ? line : '')
    .trim().replace(/\s+/g, ' ');
  if (!text) return null;
  const ws = words(text.replace(/[.!?]+$/, ''));
  if (ws.length < 3) return null;

  const numMatch = text.match(/\b(?:₹|\$)?\s?\d[\d,]*(?:\.\d+)?\s?(?:%|lakh|crore|thousand|million|rupees?|months?|years?|weeks?|days?|hours?)\b/i)
    ?? text.match(/\b(?:one|two|three|four|five|six|seven|eight|nine|ten|twenty|thirty|forty|fifty|hundred|thousand|lakh|crore)\s+(?:percent|rupees?|months?|years?|weeks?|days?|hours?|times)\b/i);
  const anchorIdx = numMatch
    ? ws.findIndex((w) => /\d/.test(w) || new RegExp(`^${numMatch[0].split(/\s+/)[0].replace(/[^a-z0-9]/gi, '')}`, 'i').test(w.replace(/[^a-z0-9]/gi, '')))
    : ws.findIndex((w) => VERBISH.test(w));
  if (anchorIdx < 0) return null;
  if (!numMatch && !VERBISH.test(text)) return null;

  let best: { phrase: string; score: number } | null = null;
  for (let size = 2; size <= Math.min(6, ws.length - 1); size++) {
    for (let start = Math.max(0, anchorIdx - size + 1); start <= Math.min(anchorIdx, ws.length - size); start++) {
      const phrase = ws.slice(start, start + size).join(' ').replace(/[,;:]+$/, '');
      if (phrase.toLowerCase() === text.toLowerCase().replace(/[.!?]+$/, '')) continue;
      if (!assessCaptionFragment(phrase).complete) continue;
      if (!captionIsSharp(phrase)) continue;
      let score = 0;
      if (numMatch && phrase.toLowerCase().includes(numMatch[0].toLowerCase().replace(/\s+/g, ' '))) score += 40;
      if (VERBISH.test(phrase)) score += 20;
      score -= Math.abs(size - 4) * 4; // 3-5 words reads best sound-off
      score += concreteAnchors(phrase).length * 5; // concrete detail beats a clipped clause start
      // A simile cut before its image ("treat index" / "like a casino")
      // reads as a fragment even with a verb: penalise, reward completion.
      if (/\blike\b/i.test(text)) score += /\blike\s+(a|an|the)\s+\w+/i.test(phrase) ? 10 : -10;
      if (start === 0 || /[,;:]$/.test(ws[start - 1])) score += 6; // clause boundary
      if (/^(the|a|an|your|my|his|her|their|our|its)$/i.test(ws[start])) score -= 3; // prefer content-word start
      if (!best || score > best.score) best = { phrase, score };
    }
  }
  return best?.phrase ?? null;
}

export interface CaptionLintResult<T extends CaptionSceneInput> {
  scenes: T[];
  flags: CaptionFlag[];
  repairs: string[];
  /** Flags with no deterministic repair — script needs a rewrite/buyer detail. */
  unresolved: CaptionFlag[];
}

export function lintAndRepairCaptions<T extends CaptionSceneInput>(scenes: T[]): CaptionLintResult<T> {
  const batchFlag = (message: string): CaptionFlag => ({
    sceneNumber: 0, caption: '', code: 'invalid_caption_input', message,
    repairCaption: null,
    repairDirective: 'Supply a real, bounded scene list with unique sceneNumbers; empty/corrupt caption input is unmeasured, never clean-by-empty.',
  });
  // Batch 100/125: snapshot only the bounded prefix getter-
  // safely — a throwing element/length getter is corrupt input,
  // never a throw echoing, and scenes past the 30-scene bound
  // are withheld, never processed or returned whole (5000 /
  // 100000 in used to come back 5000 / 100000 out).
  let totalScenes = 0;
  let sceneList: T[] = [];
  try {
    if (Array.isArray(scenes)) {
      totalScenes = scenes.length;
      sceneList = scenes.slice(0, CAPTION_MAX_SCENES);
    }
  } catch {
    totalScenes = 0;
    sceneList = [];
  }
  if (totalScenes === 0 || sceneList.length === 0) {
    const flag = batchFlag('Scenes empty/corrupt — caption alignment unmeasured, never clean-by-empty.');
    return { scenes: [], flags: [flag], repairs: [flag.message], unresolved: [flag] };
  }
  const flags: CaptionFlag[] = [];
  const repairs: string[] = [];
  const unresolved: CaptionFlag[] = [];
  if (totalScenes > CAPTION_MAX_SCENES) {
    const flag = batchFlag(`Scenes ${totalScenes} over the ${CAPTION_MAX_SCENES}-scene bound — only the first ${CAPTION_MAX_SCENES} scenes are processed and returned; scenes past the bound are withheld, not returned.`);
    flags.push(flag); unresolved.push(flag); repairs.push(flag.message);
  }
  const seenSceneNumbers = new Set<number>();
  const processScene = (scene: T): T => {
    if (!scene || typeof scene !== 'object') {
      const flag = lintCaption(scene as never);
      if (flag) { flags.push(flag); unresolved.push(flag); repairs.push(flag.message); }
      return (typeof scene === 'string'
        ? cappedSafeText(scene, CAPTION_TEXT_MAX) : scene) as unknown as T;
    }
    // Batch 125: every returned scene is the sanitized copy —
    // extra fields screened/capped getter-safely, benign extra
    // fields preserved, screened/throwing extra content withheld
    // generic and flagged, never handed back verbatim.
    const report = safeSceneCopyWithReport(scene);
    const clean = report.scene;
    if (report.knownCorrupt) {
      // Batch 100 pin kept: a throwing known-field getter
      // withholds the whole scene empty, never a partial scene
      // passed as aligned. (Extra-field getters above only
      // drop that field; the clean caption is retained.)
      const flag = lintCaption(scene) ?? batchFlag(
        'Caption scene input is corrupt (throwing getter or unreadable field) — that scene is withheld empty, never echoed or passed as aligned.');
      flags.push(flag); unresolved.push(flag);
      repairs.push(`${flag.message} Directive: ${flag.repairDirective}`);
      return {
        sceneNumber: 0, onScreenCaption: '', voiceoverLine: '',
      } as unknown as T;
    }
    const noteExtraWithheld = (): void => {
      if (!report.extraWithheld) return;
      const extraFlag: CaptionFlag = {
        sceneNumber: clean.sceneNumber,
        caption: clean.onScreenCaption,
        code: 'invalid_caption_input',
        message: `Scene ${clean.sceneNumber} extra/meta field content was screened, corrupt or overlong and was withheld generic — it is never handed back verbatim.`,
        repairCaption: null,
        repairDirective: 'Remove sensitive/guarantee/injection text from scene metadata and keep extra fields bounded; withheld content is never echoed here.',
      };
      flags.push(extraFlag); unresolved.push(extraFlag);
      repairs.push(`${extraFlag.message} Directive: ${extraFlag.repairDirective}`);
    };
    if (clean.sceneNumber >= 1 && seenSceneNumbers.has(clean.sceneNumber)) {
      const flag: CaptionFlag = {
        sceneNumber: clean.sceneNumber,
        caption: clean.onScreenCaption,
        code: 'invalid_caption_input',
        message: `Duplicate sceneNumber ${clean.sceneNumber} — caption identity untrusted; renumber before alignment can pass.`,
        repairCaption: null,
        repairDirective: 'Renumber scenes uniquely; duplicate captions are never passed as aligned.',
      };
      flags.push(flag); unresolved.push(flag); repairs.push(flag.message);
      return clean;
    }
    if (clean.sceneNumber >= 1) seenSceneNumbers.add(clean.sceneNumber);
    const flag = lintCaption(scene);
    if (!flag) {
      noteExtraWithheld();
      return clean;
    }
    if (flag.code === 'invalid_caption_input') {
      // Never hand sensitive/invisible text back to the render layer.
      flags.push(flag); unresolved.push(flag);
      repairs.push(`${flag.message} Directive: ${flag.repairDirective}`);
      return clean;
    }
    flags.push(flag);
    noteExtraWithheld();
    if (flag.code === 'contrast_risk') {
      // Text cannot fix a translucent band; render layer must darken it.
      unresolved.push(flag);
      repairs.push(`${flag.message} Directive: ${flag.repairDirective}`);
      return clean;
    }
    // Batch 6 fragment guard: a repair that is not a complete phrase
    // falls back to the original caption / scene label, disclosed.
    const guardedRaw = guardCaptionRepair({
      original: clean.onScreenCaption,
      repaired: flag.repairCaption,
      // Batch 58: an unsafe scene label never becomes the caption.
      sceneLabel: unsafeCaptionText(clean.sceneLabel)
        ? undefined : clean.sceneLabel,
    });
    const guarded = {
      ...guardedRaw,
      caption: unsafeCaptionText(guardedRaw.caption)
        ? '' : guardedRaw.caption,
      accepted: guardedRaw.accepted
        && !unsafeCaptionText(guardedRaw.caption),
      disclosure: guardedRaw.disclosure
        && unsafeCaptionText(guardedRaw.disclosure)
        ? 'Caption repair/fallback withheld (sensitive/guarantee text, never echoed); '
        : guardedRaw.disclosure,
    };
    if (
      guarded.accepted &&
      guarded.caption.toLowerCase() !== clean.voiceoverLine.trim().toLowerCase().replace(/[.!?]+$/, '') &&
      guarded.caption.toLowerCase() !== clean.onScreenCaption.trim().toLowerCase()
    ) {
      repairs.push(
        `Scene ${clean.sceneNumber} caption ${flag.code} "${clean.onScreenCaption}" replaced with the point's sharpest complete phrase from the spoken line: "${guarded.caption}".`
      );
      return { ...clean, onScreenCaption: guarded.caption };
    }
    unresolved.push(flag);
    repairs.push(
      guarded.disclosure
        ? `Scene ${clean.sceneNumber}: ${guarded.disclosure} Flagged for rewrite; directive: ${flag.repairDirective}`
        : `${flag.message} No sharp complete phrase in the spoken line either — left unchanged and flagged; the script (or a buyer-supplied detail) must supply the point. Directive: ${flag.repairDirective}`
    );
    return guarded.caption && guarded.caption !== clean.onScreenCaption
      ? { ...clean, onScreenCaption: guarded.caption }
      : clean;
  };
  // Batch 100: per-scene getter safety — a throwing getter on one
  // scene flags that scene invalid generic and hands back an
  // empty withheld scene, never a throw echoing the getter.
  const out = sceneList.map((scene) => {
    try {
      return processScene(scene);
    } catch {
      const flag = batchFlag(
        'Caption scene input is corrupt (throwing getter or unreadable field) — that scene is withheld empty, never echoed or passed as aligned.');
      flags.push(flag); unresolved.push(flag); repairs.push(flag.message);
      return {
        sceneNumber: 0, onScreenCaption: '', voiceoverLine: '',
      } as unknown as T;
    }
  });
  return { scenes: out, flags, repairs, unresolved };
}

export const CAPTION_AUTHORING_PROMPT_BLOCK = [
  'CAPTION AUTHORING — NO NOUN-LIST FILLER:',
  '- Every onScreenCaption carries the point\'s sharpest phrase or number: a verdict ("rent ate the raise"), a number with its unit, or the exact phrase a viewer would screenshot. Never a noun list labelling the picture ("ice · water", "clock, coins, calendar") and never an abstract label ("purchasing power", "the value of savings").',
  '- If a caption has no verb and no number, rewrite it until it does. The caption adds the point; the picture shows the thing.',
  '- Every caption is a COMPLETE readable phrase sound-off: no dangling preposition/article endings ("cash melts a little every"), no mid-phrase cuts, no fragments. A repair that cannot form a complete phrase keeps the original caption instead.',
  CAPTION_GRAMMAR_PROMPT_BLOCK,
].join('\n');
