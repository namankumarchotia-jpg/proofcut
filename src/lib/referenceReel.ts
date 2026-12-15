/**
 * Reference-reel mode (batch 21, workstream D, 14 Dec 2026) —
 * "Billu mode": paste a reference reel, reverse-engineer its
 * STRUCTURE, recreate that structure on the buyer's own topic,
 * detail and footage.
 *
 * Non-negotiable rule: copy structure, NEVER content. Scene
 * timings, cut rhythm, caption placement/animation class, hook
 * shape and beat alignment are structure. The reference's words,
 * captions, footage and music are content — the recreation planner
 * never emits them, and the material-edit / originality audit
 * rejects a plan that carries them over (exact captions, shared
 * word shingles, same footage id, same music).
 *
 * Dry build: extraction operates on analysed reference metadata
 * (scene timings, captions, beat map, text placement) as produced
 * by the existing media-understanding / ears / vision lanes. URL
 * download + analysis wiring is spec'd in
 * docs/batch21-reference-mode.md with quota cost — not built here,
 * no network, no quota spent.
 *
 * Pure and deterministic: no I/O, no randomness, no Date.now.
 * Licence honesty and the human approval gate are structural:
 * every plan is pending_creator_approval, autoPublish is false,
 * unknown licence is never commercial-allowed, placeholders are
 * disclosed, buyer figures appear verbatim or not at all.
 */

// ---------------------------------------------------------------------------
// Input: analysed reference metadata (from existing lanes, spec'd wiring)
// ---------------------------------------------------------------------------

import {
  hasScreenedClaimDelta, hasSensitiveIdentifier, hasUnsafeClaimText,
  sensitiveIdentifierSpans, CLEARANCE_CLAIM_SOURCE,
} from './proofCard';
import { ownerClaimLabelUnsafe } from './ownerTextFold';

export type CaptionPosition =
  | 'top'
  | 'center'
  | 'lower_third'
  | 'bottom'
  | 'unknown';

export type CaptionSizeClass = 'small' | 'medium' | 'large' | 'unknown';

/** Animation CLASS only — the reference's exact effect is not copied. */
export type CaptionAnimationClass =
  | 'static'
  | 'pop'
  | 'word_stagger'
  | 'karaoke'
  | 'typewriter'
  | 'mask_rise'
  | 'unknown';

export type TextZone =
  | 'top_left'
  | 'top_center'
  | 'top_right'
  | 'center'
  | 'lower_left'
  | 'lower_center'
  | 'lower_right'
  | 'bottom_center'
  | 'unknown';

export interface ReferenceSceneInput {
  startSec?: number;
  endSec?: number;
  durationSec?: number;
  /** Reference caption text. AUDIT ONLY — never emitted in a plan. */
  captionText?: string;
  /** Reference spoken line. AUDIT ONLY — never emitted in a plan. */
  spokenText?: string;
  captionPosition?: string;
  captionSizeClass?: string;
  captionAnimation?: string;
  textZones?: string[];
  visualDescription?: string;
  /** Reference footage identity, for copy detection only. */
  sourceAssetId?: string;
  sourceUrl?: string;
}

export interface ReferenceAnalysisInput {
  sourceUrl?: string;
  title?: string;
  creatorHandle?: string;
  durationSec?: number;
  scenes?: ReferenceSceneInput[];
  beatMap?: {
    bpm?: number | null;
    beatTimesSec?: number[];
    /** 0..1 detector confidence, when the ears lane measured it. */
    confidence?: number;
    method?: string;
  } | null;
  music?: {
    assetId?: string;
    title?: string;
    creatorCredit?: string;
    licence?: string;
  } | null;
  /** Full reference transcript. AUDIT ONLY. */
  transcript?: string;
}

// ---------------------------------------------------------------------------
// Structure: what may be copied
// ---------------------------------------------------------------------------

export type SceneRole =
  | 'hook'
  | 'setup'
  | 'point'
  | 'proof'
  | 'demo'
  | 'payoff'
  | 'cta'
  | 'hook_payoff';

export interface ReferenceSceneStructure {
  index: number;
  startSec: number;
  endSec: number;
  durationSec: number;
  role: SceneRole;
  captionPosition: CaptionPosition;
  captionSizeClass: CaptionSizeClass;
  captionAnimationClass: CaptionAnimationClass;
  /** Word COUNT of the reference caption — structure, not words. */
  captionWordCount: number;
  hasCaption: boolean;
  textZones: TextZone[];
  /** Nearest beat offset for this scene's cut, null without a beat map. */
  cutBeatOffsetSec: number | null;
  cutOnBeat: boolean | null;
}

export type HookShapePattern =
  | 'single_hold'
  | 'rapid_montage'
  | 'question_hook'
  | 'number_hook'
  | 'caption_first'
  | 'unknown';

export interface ReferenceStructure {
  ok: boolean;
  errors: string[];
  /** Signals the analysis did not provide — disclosed, never guessed. */
  missingSignals: string[];
  disclosures: string[];
  source: {
    sourceUrl: string | null;
    title: string | null;
    creatorHandle: string | null;
  };
  totalDurationSec: number;
  sceneCount: number;
  scenes: ReferenceSceneStructure[];
  cutRhythm: {
    medianShotSec: number;
    meanShotSec: number;
    minShotSec: number;
    maxShotSec: number;
    cutsPerMin: number;
    /** How long the opening shot holds before the first cut. */
    hookHoldSec: number;
    cutTimesSec: number[];
  };
  captionStyle: {
    dominantPosition: CaptionPosition;
    dominantSizeClass: CaptionSizeClass;
    dominantAnimationClass: CaptionAnimationClass;
    medianCaptionWords: number;
    captionsPerScene: number;
  };
  hookShape: {
    pattern: HookShapePattern;
    first3SecSceneCount: number;
    hookHoldSec: number;
    firstCaptionWordCount: number;
    evidence: string;
  };
  bgm: {
    present: boolean;
    bpm: number | null;
    bpmSource: 'measured' | 'derived_from_beats' | 'missing';
    beatTimesSec: number[];
    beatConfidence: number | null;
    /** Share of cuts landing within tolerance of a beat; null = unmeasured. */
    cutOnBeatRatio: number | null;
    cutOnBeatToleranceSec: number;
    note: string;
  };
  textZones: { zone: TextZone; sceneShare: number }[];
  /**
   * Reference content retained ONLY so the audit can detect copying.
   * Never render, export or show this as recreation material.
   */
  auditOnly: {
    captionTexts: string[];
    spokenTexts: string[];
    transcript: string;
    footageAssetIds: string[];
    footageUrls: string[];
    musicAssetId: string | null;
    musicTitle: string | null;
  };
}

export const MAX_REFERENCE_SCENES = 200;
export const MAX_REFERENCE_DURATION_SEC = 600;
export const MIN_SCENE_SEC = 0.1;
export const CUT_ON_BEAT_TOLERANCE_SEC = 0.12;

const round3 = (n: number) => Math.round(n * 1000) / 1000;
const clamp = (n: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, n));

const INVISIBLE_RE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}]/gu;
function cleanText(value: unknown, maxChars: number): string {
  if (typeof value !== 'string') return '';
  // Strip control + invisible/bidi chars — metadata is untrusted.
  return value.replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(INVISIBLE_RE, '').trim().slice(0, maxChars);
}
const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Batch 111: getter-safe snapshot read; throwing getter = corrupt
 *  (undefined), never echoed. */
const safeRead = (src: unknown, key: string): unknown => {
  try {
    return src && typeof src === 'object'
      ? (src as Record<string, unknown>)[key] : undefined;
  } catch {
    return undefined;
  }
};
/** Snapshot the named fields of a record getter-safely. */
function snapRecord(
  src: unknown, fields: readonly string[],
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of fields) out[f] = safeRead(src, f);
  return out;
}
/**
 * Snapshot an array getter-safely: { items (first `bound`),
 * length } or null when not an array / unreadable. A throwing
 * element getter reads as a null (corrupt) element.
 */
function snapArray(
  v: unknown, bound: number,
): { items: unknown[]; length: number } | null {
  try {
    if (!Array.isArray(v)) return null;
    const length = v.length;
    if (!Number.isInteger(length) || length < 0) return null;
    const items: unknown[] = [];
    for (let i = 0; i < Math.min(length, bound); i++) {
      try {
        items.push(v[i]);
      } catch {
        items.push(null);
      }
    }
    return { items, length };
  } catch {
    return null;
  }
}

/**
 * Batch 59 (batch58 hunt #4): sensitive/guarantee/injection/
 * clearance text is withheld from extracted structure and buyer
 * plans; clearance prose caps commercial use. Boolean only.
 * Clearance set matches proofCard's widened hunt set
 * (batch60; fully cleared / cleared for use / clearance
 * granted included).
 */
// Batch 61: unified onto proofCard CLEARANCE_CLAIM_SOURCE (single source).
const CLEARANCE_PROSE_RE = new RegExp(CLEARANCE_CLAIM_SOURCE, 'i');
// Batch 111 (batch110 hunt #4): belt the owner fold explicitly
// (secret/token label+code incl. squashed/leet, guaranteeing,
// cl34red, disregard/forget/override injection, spelled phone;
// digit-script phone rides hasSensitiveIdentifier inside
// hasUnsafeClaimText, keeping proofCard's currency-anchored
// figure exemption). Bare secret/token noun prose ("secret
// ingredient", "queue token counter", "cleared the desk")
// stays clean; clean licence labels stay verbatim, never cleared.
const referenceUnsafeText = (v: unknown): boolean =>
  typeof v === 'string' && v.length > 0
  && (hasUnsafeClaimText(v) || ownerClaimLabelUnsafe(v)
    || CLEARANCE_PROSE_RE.test(v.replace(INVISIBLE_RE, '')));
/** Cleaned text, or '' when unsafe (withheld without echo). */
const safeCleanText = (value: unknown, maxChars: number): string => {
  const text = cleanText(value, maxChars);
  return referenceUnsafeText(text) ? '' : text;
};

function finiteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** Only http(s) URLs without embedded credentials survive sanitising. */
function cleanUrl(value: unknown): string | null {
  const raw = cleanText(value, 2048);
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (url.username || url.password) return null;
    return url.toString();
  } catch {
    return null;
  }
}

function normalisePosition(value: unknown): CaptionPosition {
  const v = cleanText(value, 40).toLowerCase().replace(/[\s-]+/g, '_');
  if (v === 'top' || v === 'upper' || v === 'upper_third') return 'top';
  if (v === 'center' || v === 'centre' || v === 'middle') return 'center';
  if (v === 'lower_third' || v === 'lower' || v === 'lowerthird')
    return 'lower_third';
  if (v === 'bottom') return 'bottom';
  return 'unknown';
}

function normaliseSize(value: unknown): CaptionSizeClass {
  const v = cleanText(value, 40).toLowerCase();
  if (v === 'small' || v === 'medium' || v === 'large') return v;
  return 'unknown';
}

function normaliseAnimation(value: unknown): CaptionAnimationClass {
  const v = cleanText(value, 60).toLowerCase().replace(/[\s-]+/g, '_');
  if (!v) return 'unknown';
  if (['static', 'none', 'still'].includes(v)) return 'static';
  if (['pop', 'bold_pop', 'scale_pop', 'punch'].includes(v)) return 'pop';
  if (['word_stagger', 'stagger', 'word_by_word', 'per_word'].includes(v))
    return 'word_stagger';
  if (['karaoke', 'highlight', 'marker_highlight', 'word_highlight'].includes(v))
    return 'karaoke';
  if (['typewriter', 'typing'].includes(v)) return 'typewriter';
  if (['mask_rise', 'rise', 'slide_up', 'mask'].includes(v)) return 'mask_rise';
  return 'unknown';
}

function normaliseZone(value: unknown): TextZone {
  const v = cleanText(value, 40).toLowerCase().replace(/[\s-]+/g, '_');
  const zones: TextZone[] = [
    'top_left', 'top_center', 'top_right', 'center',
    'lower_left', 'lower_center', 'lower_right', 'bottom_center',
  ];
  return (zones as string[]).includes(v) ? (v as TextZone) : 'unknown';
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

function dominant<T extends string>(values: T[], fallback: T): T {
  const counts = new Map<T, number>();
  for (const v of values) {
    if (v === fallback) continue;
    counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  let best: T = fallback;
  let bestCount = 0;
  // Deterministic: first-seen order wins ties (Map preserves insertion).
  for (const [v, c] of counts) {
    if (c > bestCount) {
      best = v;
      bestCount = c;
    }
  }
  return best;
}

function roleFor(index: number, count: number): SceneRole {
  if (count === 1) return 'hook_payoff';
  if (index === 0) return 'hook';
  if (index === count - 1) return count >= 4 ? 'cta' : 'payoff';
  if (index === count - 2 && count >= 4) return 'payoff';
  if (index === 1 && count >= 5) return 'setup';
  // Middle scenes alternate point / proof so the buyer maps one
  // claim and one piece of evidence per pair — structure only.
  return index % 2 === 0 ? 'proof' : 'point';
}

/**
 * Validate + normalise analysed reference metadata into a
 * ReferenceStructure. Invalid scenes are dropped with disclosure;
 * overlaps are trimmed; missing signals are listed, never invented.
 */
export function extractReferenceStructure(
  input: ReferenceAnalysisInput | null | undefined,
): ReferenceStructure {
  const disclosures: string[] = [];
  const missingSignals: string[] = [];
  const errors: string[] = [];
  // Batch 111: snapshot input/scenes/beat-map/music
  // getter-safely; a throwing getter reads corrupt/withheld
  // generic, never echoing.
  const scenesSnap = snapArray(safeRead(input, 'scenes'),
    MAX_REFERENCE_SCENES);
  const beatRaw = safeRead(input, 'beatMap');
  const beatSnap = isRecord(beatRaw)
    ? {
        ...snapRecord(beatRaw, ['bpm', 'confidence', 'method']),
        beatTimesSec: snapArray(safeRead(beatRaw, 'beatTimesSec'), 5000)
          ?.items ?? [],
      }
    : beatRaw;
  const musicRaw = safeRead(input, 'music');
  const safe = {
    ...snapRecord(input, [
      'sourceUrl', 'title', 'creatorHandle', 'durationSec', 'transcript',
    ]),
    scenes: (scenesSnap?.items ?? []).map((sc) => isRecord(sc)
      ? {
          ...snapRecord(sc, [
            'startSec', 'endSec', 'durationSec', 'captionText',
            'spokenText', 'captionPosition', 'captionSizeClass',
            'captionAnimation', 'sourceAssetId', 'sourceUrl',
          ]),
          textZones: snapArray(safeRead(sc, 'textZones'), 8)?.items ?? [],
        }
      : sc),
    beatMap: beatSnap,
    music: isRecord(musicRaw)
      ? snapRecord(musicRaw, ['assetId', 'title', 'creatorCredit', 'licence'])
      : musicRaw,
  } as unknown as ReferenceAnalysisInput;

  const rawSourceUrl = cleanUrl(safe.sourceUrl);
  const sourceUrl = rawSourceUrl && !referenceUnsafeText(rawSourceUrl)
    ? rawSourceUrl : null;
  if (safe.sourceUrl && !sourceUrl) {
    disclosures.push('Reference URL dropped: not a clean http(s) URL, or carries sensitive text (withheld).');
  }

  // --- scenes -------------------------------------------------------------
  const rawScenes = Array.isArray(safe.scenes) ? safe.scenes : [];
  if ((scenesSnap?.length ?? 0) > MAX_REFERENCE_SCENES) {
    disclosures.push(
      `Reference had ${scenesSnap?.length} scenes; capped at ${MAX_REFERENCE_SCENES}.`,
    );
  }
  type Draft = {
    startSec: number;
    endSec: number;
    captionText: string;
    spokenText: string;
    captionPosition: CaptionPosition;
    captionSizeClass: CaptionSizeClass;
    captionAnimationClass: CaptionAnimationClass;
    textZones: TextZone[];
    sourceAssetId: string;
    sourceUrl: string | null;
  };
  const drafts: Draft[] = [];
  let dropped = 0;
  let cursor = 0;
  for (const raw of rawScenes.slice(0, MAX_REFERENCE_SCENES)) {
    if (!raw || typeof raw !== 'object') {
      dropped++;
      continue;
    }
    const startRaw = finiteNumber(raw.startSec);
    const endRaw = finiteNumber(raw.endSec);
    const durRaw = finiteNumber(raw.durationSec);
    const start = startRaw !== null ? clamp(startRaw, 0, MAX_REFERENCE_DURATION_SEC) : cursor;
    let end: number | null = null;
    if (endRaw !== null && endRaw > start) end = endRaw;
    else if (durRaw !== null && durRaw > 0) end = start + durRaw;
    if (end === null) {
      dropped++;
      continue;
    }
    end = clamp(end, start + MIN_SCENE_SEC, MAX_REFERENCE_DURATION_SEC);
    if (end - start < MIN_SCENE_SEC) {
      dropped++;
      continue;
    }
    cursor = end;
    drafts.push({
      startSec: round3(start),
      endSec: round3(end),
      captionText: safeCleanText(raw.captionText, 500),
      spokenText: safeCleanText(raw.spokenText, 1000),
      captionPosition: normalisePosition(raw.captionPosition),
      captionSizeClass: normaliseSize(raw.captionSizeClass),
      captionAnimationClass: normaliseAnimation(raw.captionAnimation),
      textZones: Array.isArray(raw.textZones)
        ? [...new Set(raw.textZones.slice(0, 8).map(normaliseZone))]
        : [],
      sourceAssetId: safeCleanText(raw.sourceAssetId, 200),
      sourceUrl: (() => { const u = cleanUrl(raw.sourceUrl);
        return u && !referenceUnsafeText(u) ? u : null; })(),
    });
  }
  if (dropped > 0) {
    disclosures.push(`${dropped} invalid reference scene(s) dropped during sanitising.`);
  }
  drafts.sort((a, b) => a.startSec - b.startSec || a.endSec - b.endSec);

  // Resolve overlaps by trimming the earlier scene; disclose gaps.
  const resolved: Draft[] = [];
  let overlapsTrimmed = 0;
  let gapSec = 0;
  for (const draft of drafts) {
    const prev = resolved[resolved.length - 1];
    if (prev) {
      if (draft.startSec < prev.endSec) {
        prev.endSec = round3(draft.startSec);
        overlapsTrimmed++;
        if (prev.endSec - prev.startSec < MIN_SCENE_SEC) {
          resolved.pop();
        }
      } else if (draft.startSec > prev.endSec + 0.001) {
        gapSec += draft.startSec - prev.endSec;
      }
    }
    resolved.push(draft);
  }
  if (overlapsTrimmed > 0) {
    disclosures.push(`${overlapsTrimmed} overlapping scene boundary(ies) trimmed to the next cut.`);
  }
  if (gapSec > 0.05) {
    disclosures.push(`Reference scenes leave ${round3(gapSec)}s of gaps; gaps are kept, not filled.`);
  }

  const declaredDuration = finiteNumber(safe.durationSec);
  const lastEnd = resolved.length ? resolved[resolved.length - 1].endSec : 0;
  const totalDurationSec = round3(
    clamp(
      declaredDuration !== null && declaredDuration > 0
        ? Math.max(declaredDuration, lastEnd)
        : lastEnd,
      0,
      MAX_REFERENCE_DURATION_SEC,
    ),
  );
  if (declaredDuration === null) missingSignals.push('declared_duration');
  if (resolved.length === 0) {
    errors.push('No valid reference scenes: structure cannot be extracted.');
    missingSignals.push('scenes');
  }

  // --- beat map -------------------------------------------------------------
  const beatInput = safe.beatMap && typeof safe.beatMap === 'object' ? safe.beatMap : null;
  let beatTimesSec: number[] = [];
  if (beatInput && Array.isArray(beatInput.beatTimesSec)) {
    const cleaned = beatInput.beatTimesSec
      .map(finiteNumber)
      .filter((n): n is number => n !== null && n >= 0 && n <= Math.max(totalDurationSec, 0) + 0.001)
      .sort((a, b) => a - b);
    for (const t of cleaned) {
      if (beatTimesSec.length === 0 || t - beatTimesSec[beatTimesSec.length - 1] >= 0.05) {
        beatTimesSec.push(round3(t));
      }
    }
    if (cleaned.length !== beatTimesSec.length) {
      disclosures.push('Beat map cleaned: out-of-range/duplicate beats removed.');
    }
  }
  let bpm = beatInput ? finiteNumber(beatInput.bpm) : null;
  let bpmSource: ReferenceStructure['bgm']['bpmSource'] = 'missing';
  if (bpm !== null && bpm >= 40 && bpm <= 220) {
    bpm = round3(bpm);
    bpmSource = 'measured';
  } else {
    if (bpm !== null) disclosures.push(`Implausible BPM ${bpm} discarded.`);
    bpm = null;
    if (beatTimesSec.length >= 3) {
      const intervals: number[] = [];
      for (let i = 1; i < beatTimesSec.length; i++) {
        intervals.push(beatTimesSec[i] - beatTimesSec[i - 1]);
      }
      const med = median(intervals);
      if (med > 0) {
        const derived = 60 / med;
        if (derived >= 40 && derived <= 220) {
          bpm = round3(derived);
          bpmSource = 'derived_from_beats';
          disclosures.push('BPM derived from median beat interval, not measured directly.');
        }
      }
    }
  }
  const beatConfidenceRaw = beatInput ? finiteNumber(beatInput.confidence) : null;
  const beatConfidence =
    beatConfidenceRaw !== null ? clamp(beatConfidenceRaw, 0, 1) : null;
  if (beatTimesSec.length === 0) missingSignals.push('beat_map');
  if (bpm === null) missingSignals.push('bpm');

  const nearestBeatOffset = (t: number): number | null => {
    if (beatTimesSec.length === 0) return null;
    let best = Infinity;
    for (const b of beatTimesSec) best = Math.min(best, Math.abs(t - b));
    return round3(best);
  };

  // --- scenes out -----------------------------------------------------------
  const scenes: ReferenceSceneStructure[] = resolved.map((d, index) => {
    const offset = index === 0 ? null : nearestBeatOffset(d.startSec);
    return {
      index,
      startSec: d.startSec,
      endSec: d.endSec,
      durationSec: round3(d.endSec - d.startSec),
      role: roleFor(index, resolved.length),
      captionPosition: d.captionPosition,
      captionSizeClass: d.captionSizeClass,
      captionAnimationClass: d.captionAnimationClass,
      captionWordCount: d.captionText ? d.captionText.split(/\s+/).length : 0,
      hasCaption: d.captionText.length > 0,
      textZones: d.textZones,
      cutBeatOffsetSec: offset,
      cutOnBeat: offset === null ? null : offset <= CUT_ON_BEAT_TOLERANCE_SEC,
    };
  });

  const durations = scenes.map((s) => s.durationSec);
  const cutTimesSec = scenes.slice(1).map((s) => s.startSec);
  const cutsWithBeat = scenes.slice(1).filter((s) => s.cutOnBeat !== null);
  const cutOnBeatRatio =
    cutsWithBeat.length === 0
      ? null
      : round3(cutsWithBeat.filter((s) => s.cutOnBeat).length / cutsWithBeat.length);

  const captionScenes = scenes.filter((s) => s.hasCaption);
  if (captionScenes.length === 0) missingSignals.push('captions');
  if (scenes.every((s) => s.captionPosition === 'unknown')) {
    missingSignals.push('caption_position');
  }
  if (scenes.every((s) => s.textZones.length === 0)) {
    missingSignals.push('text_zones');
  }
  const transcript = safeCleanText(safe.transcript, 20000);
  if (!transcript && resolved.every((d) => !d.spokenText)) {
    missingSignals.push('transcript');
  }
  if ((typeof safe.title === 'string' && safe.title.trim()
      && !safeCleanText(safe.title, 300))
    || (typeof safe.creatorHandle === 'string' && safe.creatorHandle.trim()
      && !safeCleanText(safe.creatorHandle, 120))) {
    disclosures.push('Reference title/handle withheld: carries sensitive/guarantee/injection/clearance text.');
  }

  // --- hook shape (first 3s pattern; counts only, never words) --------------
  const first3 = scenes.filter((s) => s.startSec < 3);
  const hookHoldSec = scenes.length ? scenes[0].durationSec : 0;
  const firstCaption = resolved.find((d) => d.captionText)?.captionText ?? '';
  let hookPattern: HookShapePattern = 'unknown';
  let hookEvidence = 'No scenes to classify.';
  if (scenes.length > 0) {
    if (firstCaption.includes('?')) {
      hookPattern = 'question_hook';
      hookEvidence = 'First caption is a question (wording not copied).';
    } else if (/\d/.test(firstCaption)) {
      hookPattern = 'number_hook';
      hookEvidence = 'First caption leads with a figure (figure not copied).';
    } else if (first3.length >= 3) {
      hookPattern = 'rapid_montage';
      hookEvidence = `${first3.length} cuts inside the first 3s.`;
    } else if (hookHoldSec >= 2.5) {
      hookPattern = 'single_hold';
      hookEvidence = `Opening shot holds ${hookHoldSec}s before the first cut.`;
    } else if (firstCaption) {
      hookPattern = 'caption_first';
      hookEvidence = 'Caption present from the opening scene.';
    } else {
      hookEvidence = 'No caption/figure/question signal in the opening.';
      missingSignals.push('hook_signal');
    }
  }

  const zoneCounts = new Map<TextZone, number>();
  for (const s of scenes) {
    for (const z of s.textZones) zoneCounts.set(z, (zoneCounts.get(z) ?? 0) + 1);
  }

  return {
    ok: errors.length === 0,
    errors,
    missingSignals: [...new Set(missingSignals)],
    disclosures,
    source: {
      sourceUrl,
      title: safeCleanText(safe.title, 300) || null,
      creatorHandle: safeCleanText(safe.creatorHandle, 120) || null,
    },
    totalDurationSec,
    sceneCount: scenes.length,
    scenes,
    cutRhythm: {
      medianShotSec: round3(median(durations)),
      meanShotSec: durations.length
        ? round3(durations.reduce((a, b) => a + b, 0) / durations.length)
        : 0,
      minShotSec: durations.length ? Math.min(...durations) : 0,
      maxShotSec: durations.length ? Math.max(...durations) : 0,
      cutsPerMin:
        totalDurationSec > 0
          ? round3((cutTimesSec.length / totalDurationSec) * 60)
          : 0,
      hookHoldSec,
      cutTimesSec,
    },
    captionStyle: {
      dominantPosition: dominant(scenes.map((s) => s.captionPosition), 'unknown'),
      dominantSizeClass: dominant(scenes.map((s) => s.captionSizeClass), 'unknown'),
      dominantAnimationClass: dominant(
        scenes.map((s) => s.captionAnimationClass),
        'unknown',
      ),
      medianCaptionWords: median(captionScenes.map((s) => s.captionWordCount)),
      captionsPerScene: scenes.length
        ? round3(captionScenes.length / scenes.length)
        : 0,
    },
    hookShape: {
      pattern: hookPattern,
      first3SecSceneCount: first3.length,
      hookHoldSec,
      firstCaptionWordCount: firstCaption ? firstCaption.split(/\s+/).length : 0,
      evidence: hookEvidence,
    },
    bgm: {
      present: beatTimesSec.length > 0 || bpm !== null,
      bpm,
      bpmSource,
      beatTimesSec,
      beatConfidence,
      cutOnBeatRatio,
      cutOnBeatToleranceSec: CUT_ON_BEAT_TOLERANCE_SEC,
      note:
        beatTimesSec.length === 0
          ? 'No beat map supplied: cut-on-beat is unmeasured, never assumed. Reference music itself is never reused.'
          : `Cut-on-beat measured within ±${CUT_ON_BEAT_TOLERANCE_SEC}s. Reference music itself is never reused; buyer picks a licensed track at a similar tempo.`,
    },
    textZones: [...zoneCounts.entries()]
      .map(([zone, count]) => ({
        zone,
        sceneShare: scenes.length ? round3(count / scenes.length) : 0,
      }))
      .sort((a, b) => b.sceneShare - a.sceneShare || a.zone.localeCompare(b.zone)),
    auditOnly: {
      captionTexts: resolved.map((d) => d.captionText).filter(Boolean),
      spokenTexts: resolved.map((d) => d.spokenText).filter(Boolean),
      transcript,
      footageAssetIds: resolved.map((d) => d.sourceAssetId).filter(Boolean),
      footageUrls: resolved
        .map((d) => d.sourceUrl)
        .filter((u): u is string => u !== null),
      musicAssetId: safeCleanText(safe.music?.assetId, 200) || null,
      musicTitle: safeCleanText(safe.music?.title, 300) || null,
    },
  };
}

// ---------------------------------------------------------------------------
// Recreation planner: structure onto the buyer's own material
// ---------------------------------------------------------------------------

/** Visual rung ladder, best first (batch 21 spec). */
export type VisualRung = 'creator' | 'premise' | 'proof' | 'stock' | 'text';
export const VISUAL_RUNG_ORDER: readonly VisualRung[] = Object.freeze([
  'creator',
  'premise',
  'proof',
  'stock',
  'text',
]);

export interface BuyerFootageSlot {
  id: string;
  rung: VisualRung;
  title?: string;
  filePath?: string;
  source?: string;
  licence?: string;
  commercialAllowed?: boolean;
  durationSec?: number;
}

export interface BuyerRecreationInput {
  topic: string;
  /** Buyer's own detail. Figures are used verbatim or not at all. */
  detail?: string;
  /** Buyer's own lines, one per scene when supplied. */
  scriptLines?: string[];
  captionLines?: string[];
  footageSlots?: BuyerFootageSlot[];
  music?: {
    assetId?: string;
    title?: string;
    filePath?: string;
    source?: string;
    licence?: string;
    commercialAllowed?: boolean;
    bpm?: number | null;
  } | null;
  /** Snap cuts to nearby beats (≤0.15s), preserving total duration. */
  alignToBeats?: boolean;
}

export interface RecreationScenePlan {
  index: number;
  role: SceneRole;
  startSec: number;
  durationSec: number;
  /** Caption grammar copied from structure; words are the buyer's. */
  captionGrammar: {
    position: CaptionPosition;
    sizeClass: CaptionSizeClass;
    animationClass: CaptionAnimationClass;
    targetWords: number;
    textZones: TextZone[];
  };
  captionText: string;
  spokenLine: string;
  captionIsPlaceholder: boolean;
  visual: {
    rung: VisualRung;
    slotId: string | null;
    title: string | null;
    filePath: string | null;
    source: string | null;
    licence: string;
    commercialAllowed: boolean;
    isPlaceholder: boolean;
    placeholderInstruction: string | null;
  };
  beatAlignment: {
    cutBeatOffsetSec: number | null;
    cutOnBeat: boolean | null;
    snappedBySec: number;
  };
  disclosures: string[];
}

export interface RecreationPlan {
  ok: boolean;
  errors: string[];
  topic: string;
  totalDurationSec: number;
  scenes: RecreationScenePlan[];
  music: {
    assetId: string | null;
    title: string | null;
    filePath: string | null;
    source: string | null;
    licence: string;
    commercialAllowed: boolean;
    bpm: number | null;
    isPlaceholder: boolean;
    note: string;
  };
  /** Buyer figures placed verbatim; empty when none supplied. */
  buyerFiguresUsed: string[];
  placeholders: string[];
  disclosures: string[];
  approvalStatus: 'pending_creator_approval';
  autoPublish: false;
}

const UNKNOWN_LICENCE_LABELS = new Set([
  '', 'unknown', 'licence unknown', 'license unknown', 'n/a', 'none',
]);

export function isUnknownLicence(licence?: string | null): boolean {
  return UNKNOWN_LICENCE_LABELS.has((licence ?? '').trim().toLowerCase());
}

/** Restrictive/unknown-rights prose caps commercial use, always
 * (batch43, batch42 hunt #1: previously only an exactly-unknown
 * label capped, so NC/expired prose planned commercialAllowed). */
const LICENCE_CAP_RE = /\b(non[- ]?commercial|nc|nd|do not sell|no resale|resale (?:prohibited|restricted|not allowed)|not authori[sz]ed|unauthori[sz]ed|licen[cs]e expired|expired|revoked|terminated|model release unknown|release unknown|rights unknown|licen[cs]e unknown|unknown rights|editorial use only|no derivatives|derivatives not allowed|personal use only|all rights reserved|no permission|permission (?:denied|not granted)|unlicen[cs]ed|no commercial use|commercial use (?:prohibited|not allowed))\b/i;
export function licenceCapsCommercial(licence: string): boolean {
  const raw = typeof licence === 'string' ? licence : '';
  if (isUnknownLicence(raw) || raw.length > 200) return true;
  const stripped = raw.replace(INVISIBLE_RE, '');
  if (stripped !== raw) return true; // invisible-split label: corrupt
  // Batch 59: clearance prose ("all rights cleared…") read as
  // no-cap. A clearance claim is never evidence of a licence —
  // it caps commercial use, as does sensitive/guarantee text.
  if (CLEARANCE_PROSE_RE.test(stripped) || hasUnsafeClaimText(stripped)) {
    return true;
  }
  // Unknown-rights compounds the exact-label set misses.
  if (/\bunknown\b/i.test(stripped) && /\b(licen[cs]e|rights|release)\b/i.test(stripped)) return true;
  return LICENCE_CAP_RE.test(stripped);
}
/** Unknown/restrictive licence is NEVER commercial-allowed. */
function honestCommercialAllowed(
  licence: string,
  claimed: boolean | undefined,
): boolean {
  if (claimed !== true) return false;
  return !licenceCapsCommercial(licence);
}

/** Normalise Devanagari/Odia/Bengali/fullwidth digits to ASCII. */
function normaliseDigits(text: string): string {
  return text
    .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x966))
    .replace(/[୦-୯]/g, (d) => String(d.charCodeAt(0) - 0xb66))
    .replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x9e6))
    .replace(/[０-９]/g, (d) => String(d.charCodeAt(0) - 0xff10));
}
const NUMBER_WORDS_RE = /\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|lakh|crore|million|billion|percent|half|double|triple)\b/gi;
const DEV_NUMBER_WORDS_RE = /(शून्य|एक|दो|तीन|चार|पाँच|पांच|छह|सात|आठ|नौ|दस|ग्यारह|बारह|बीस|तीस|चालीस|पचास|साठ|सत्तर|अस्सी|नब्बे|सौ|हज़ार|हजार|लाख|करोड़|करोड)/g;
/** Figure identities in text: normalised digit figures + spelled
 * EN/Devanagari number words (batch43 hunt #1). */
function figureKeys(text: string): string[] {
  const t = typeof text === 'string' ? text : '';
  const digits = [...normaliseDigits(t).matchAll(/\d[\d,]*(?:\.\d+)?/g)]
    .map((m) => m[0].replace(/,/g, '').replace(/^0+(?=\d)/, ''));
  const words = [...(t.match(NUMBER_WORDS_RE) ?? []).map((w) => w.toLowerCase()),
    ...(t.match(DEV_NUMBER_WORDS_RE) ?? [])];
  return [...digits, ...words];
}
function inventedFigureKeys(text: string, allowedText: string): string[] {
  const allowed = new Set(figureKeys(allowedText));
  return [...new Set(figureKeys(text).filter((k) => !allowed.has(k)))];
}

/**
 * Figure tokens in buyer detail, verbatim (currency / percent /
 * grouped numbers, incl. Devanagari/Odia/Bengali digits). The
 * planner may place these exact strings and no other digits.
 */
export function buyerFigureTokens(detail: string): string[] {
  const text = cleanText(detail, 4000);
  // Batch 111 (batch110 hunt #4): screened-set buyer detail
  // (secret/token label+code, guaranteeing, cl34red clearance,
  // disregard/forget/override injection, spelled/digit-script
  // phone) mints no figure at all — cl34red previously minted
  // figure 34 into a proof caption. proofCard's screened-delta
  // semantics: a clean figure elsewhere in the same detail
  // does not rescue it. Older sensitive prose (ASCII phone)
  // keeps its span-excision semantics below; bare secret/token
  // noun prose figures still bind.
  if (hasScreenedClaimDelta(text)) return [];
  const matches = [...text.matchAll(
    /(?:₹|Rs\.?|\$|€|£)?\s?-?[0-9०-९୦-୯০-৯][0-9०-९୦-୯০-৯,]*(?:\.[0-9०-९୦-୯০-৯]+)?\s?(?:%|percent|rupees?|dollars?|lakh|crore|k|m)?/gi,
  )];
  // Spans of phone/account-shaped runs (incl. spaced groups):
  // no figure token may be carved out of one.
  const sensitiveSpans = sensitiveIdentifierSpans(text);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const m of matches) {
    if (sensitiveSpans.some((sp) => m.index < sp.end
      && m.index + m[0].length > sp.start)) continue;
    const token = m[0].trim();
    if (!/[0-9०-९୦-୯০-৯]/.test(token) || seen.has(token)) continue;
    // Batch 59: a phone/account-length token is never a buyer
    // figure (currency-anchored amounts keep proofCard's exempt
    // read inside hasSensitiveIdentifier).
    if (hasSensitiveIdentifier(token)) continue;
    seen.add(token);
    out.push(token);
  }
  return out;
}

const ROLE_PLACEHOLDER: Record<SceneRole, string> = {
  hook: '[HOOK: your opening claim about the topic, in your words]',
  hook_payoff: '[HOOK + PAYOFF: your claim and result, in your words]',
  setup: '[SETUP: the situation before, in your words]',
  point: '[POINT: one claim of yours, in your words]',
  proof: '[PROOF: your evidence or figure, in your words]',
  demo: '[DEMO: show the step, in your words]',
  payoff: '[PAYOFF: what changed, in your words]',
  cta: '[CTA: the one action you want, in your words]',
};

const ROLE_SHOT_INSTRUCTION: Record<SceneRole, string> = {
  hook: 'Film yourself delivering the hook to camera, or a close-up of the subject.',
  hook_payoff: 'Film yourself delivering the claim and showing the result.',
  setup: 'Film the starting situation (screen, desk, place) as it really is.',
  point: 'Film yourself making this point, or the thing the point is about.',
  proof: 'Film the receipt / screen / result that proves it. Buyer figures only.',
  demo: 'Screen-record or film the step being done, start to finish.',
  payoff: 'Film the end state that shows the change.',
  cta: 'Film yourself asking for the one action, plainly.',
};

/**
 * Map the reference structure onto the buyer's topic/detail/footage.
 * Durations are preserved exactly (optional beat-snap shifts a cut
 * by ≤0.15s and compensates in the next scene, total unchanged).
 * Missing buyer lines/footage become disclosed placeholders — the
 * planner invents no claims, figures or footage.
 */
export function planRecreation(
  structure: ReferenceStructure,
  buyer: BuyerRecreationInput,
): RecreationPlan {
  const disclosures: string[] = [
    'Structure copied from the reference; words, footage and music are the buyer\u2019s own. Human approval required before anything is posted.',
  ];
  const placeholders: string[] = [];
  // Batch43: corrupt/null structure or buyer degrades, never throws.
  // Batch 111: snapshot structure/buyer getter-safely; a
  // throwing getter reads corrupt/withheld generic, never echoing.
  const structureScenesSnap = snapArray(safeRead(structure, 'scenes'), 1000);
  const footageSlotsSnap = snapArray(safeRead(buyer, 'footageSlots'), 1000);
  const bgmRaw = safeRead(structure, 'bgm');
  const captionStyleRaw = safeRead(structure, 'captionStyle');
  const safeStructure = {
    ok: safeRead(structure, 'ok'),
    scenes: (structureScenesSnap?.items ?? [])
      .map((sc) => isRecord(sc)
        ? {
            ...snapRecord(sc, [
              'durationSec', 'startSec', 'role', 'captionPosition',
              'captionSizeClass', 'captionAnimationClass',
              'captionWordCount',
            ]),
            textZones: snapArray(safeRead(sc, 'textZones'), 8)?.items ?? [],
          }
        : sc),
    bgm: isRecord(bgmRaw)
      ? {
          ...snapRecord(bgmRaw, ['bpm']),
          beatTimesSec: snapArray(safeRead(bgmRaw, 'beatTimesSec'), 5000)
            ?.items ?? [],
        }
      : bgmRaw,
    captionStyle: isRecord(captionStyleRaw)
      ? snapRecord(captionStyleRaw, [
          'dominantPosition', 'dominantSizeClass',
          'dominantAnimationClass', 'medianCaptionWords',
        ])
      : captionStyleRaw,
  } as unknown as ReferenceStructure;
  const musicRaw = safeRead(buyer, 'music');
  const buyerRec: Record<string, unknown> = {
    ...snapRecord(buyer, ['topic', 'detail', 'alignToBeats']),
    scriptLines: snapArray(safeRead(buyer, 'scriptLines'), 200)?.items ?? [],
    captionLines: snapArray(safeRead(buyer, 'captionLines'), 200)?.items ?? [],
    footageSlots: (footageSlotsSnap?.items ?? [])
      .map((slot) => isRecord(slot)
        ? snapRecord(slot, [
            'id', 'rung', 'title', 'filePath', 'source', 'licence',
            'commercialAllowed', 'durationSec',
          ])
        : slot),
    music: isRecord(musicRaw)
      ? snapRecord(musicRaw, [
          'assetId', 'title', 'filePath', 'source', 'licence',
          'commercialAllowed', 'bpm',
        ])
      : musicRaw,
  };
  // Batch 59 wiring: unsafe buyer topic/detail/lines are withheld
  // from the plan (topic error below fires on the empty read).
  const topic = safeCleanText(buyerRec.topic, 300);
  const detail = cleanText(buyerRec.detail, 4000);
  // Batch 111: screened-set detail (cl34red, secret/token
  // label+code, guaranteeing, injection, spelled/digit-script
  // phone) is withheld whole — no figure mints from it and the
  // plan is not ok. Benign bare-noun detail plans normally.
  const detailScreened = hasScreenedClaimDelta(detail);
  const figures = buyerFigureTokens(detail);
  const errors: string[] = [];
  if (detailScreened) {
    errors.push(
      'Buyer detail withheld — it carries sensitive/guarantee/clearance/injection text (never echoed here); rewrite it in plain words before planning.');
  }
  if ((structureScenesSnap?.length ?? 0) > 1000
    || (footageSlotsSnap?.length ?? 0) > 1000) {
    errors.push(
      'Reference scenes or footage slots over the 1000 bound — corrupt/unbounded input is not planned.');
  }
  const refScenes = (Array.isArray(safeStructure.scenes) ? safeStructure.scenes : [])
    .filter((sc) => isRecord(sc) && finiteNumber(sc.durationSec) !== null
      && (sc.durationSec as number) > 0 && (sc.durationSec as number) <= 600
      && finiteNumber(sc.startSec) !== null && (sc.startSec as number) >= 0
      && typeof sc.role === 'string' && sc.role in ROLE_PLACEHOLDER) as ReferenceSceneStructure[];
  const beatTimes = isRecord(safeStructure.bgm) && Array.isArray(safeStructure.bgm.beatTimesSec)
    ? safeStructure.bgm.beatTimesSec.filter((b) => finiteNumber(b) !== null && b >= 0) : [];
  const captionStyle = (isRecord(safeStructure.captionStyle) ? safeStructure.captionStyle
    : { dominantPosition: 'unknown', dominantSizeClass: 'unknown', dominantAnimationClass: 'unknown', medianCaptionWords: 0 }) as ReferenceStructure['captionStyle'];
  if (safeStructure.ok !== true || refScenes.length === 0) {
    errors.push('Reference structure is not usable; fix the analysis input first.');
  }
  if (!topic) errors.push('Buyer topic is required.');

  const lineList = (v: unknown): string[] =>
    Array.isArray(v) ? v.slice(0, 200).map((l) => safeCleanText(l, 500)) : [];
  const scriptLines = lineList(buyerRec.scriptLines);
  const captionLines = lineList(buyerRec.captionLines);
  // Figure binding (all digit scripts + spelled): buyer lines may
  // only carry figures from detail/topic.
  for (const [label, lines] of [['script', scriptLines], ['caption', captionLines]] as const) {
    lines.forEach((line, i) => {
      const bad = inventedFigureKeys(
        line, `${detailScreened ? '' : detail} ${topic}`);
      if (bad.length) {
        const shown = detailScreened
          ? []
          : bad.filter((b) => !hasSensitiveIdentifier(b));
        errors.push(`${label} line ${i + 1} figure(s) ${shown.length ? shown.join(', ') : '(withheld)'} not in buyer detail/topic — invented figure withheld.`);
      }
    });
  }

  // Footage slots consumed once, best rung first. Garbage rungs
  // (indexOf -1 previously sorted FIRST) and duplicate ids drop.
  const seenSlotIds = new Set<string>();
  const slots = (Array.isArray(buyerRec.footageSlots) ? buyerRec.footageSlots : [])
    .filter((slot): slot is BuyerFootageSlot => {
      if (!isRecord(slot) || !safeCleanText(slot.id, 200)) return false;
      if (!VISUAL_RUNG_ORDER.includes(slot.rung as VisualRung)) {
        disclosures.push(`Footage slot "${safeCleanText(slot.id, 200)}" dropped: unknown rung (withheld if sensitive).`);
        return false;
      }
      const key = (slot.id as string).trim().toLowerCase();
      if (seenSlotIds.has(key)) {
        disclosures.push(`Duplicate footage slot id "${safeCleanText(slot.id, 200)}" dropped: ambiguous rights.`);
        return false;
      }
      seenSlotIds.add(key);
      return true;
    })
    .sort(
      (a, b) =>
        VISUAL_RUNG_ORDER.indexOf(a.rung) - VISUAL_RUNG_ORDER.indexOf(b.rung),
    );
  const usedSlotIds = new Set<string>();
  const takeSlot = (): BuyerFootageSlot | null => {
    for (const slot of slots) {
      if (!usedSlotIds.has(slot.id)) {
        usedSlotIds.add(slot.id);
        return slot;
      }
    }
    return null;
  };

  // Durations: exact copy, optional beat snap with compensation.
  const durations = refScenes.map((s) => s.durationSec);
  const snappedBy: number[] = refScenes.map(() => 0);
  if (buyerRec.alignToBeats === true && beatTimes.length > 0) {
    let cursor = refScenes[0]?.startSec ?? 0;
    for (let i = 0; i < durations.length - 1; i++) {
      const cut = cursor + durations[i];
      let nearest: number | null = null;
      for (const beat of beatTimes) {
        if (nearest === null || Math.abs(beat - cut) < Math.abs(nearest - cut)) {
          nearest = beat;
        }
      }
      if (nearest !== null) {
        const shift = round3(nearest - cut);
        if (
          Math.abs(shift) > 0.001 &&
          Math.abs(shift) <= 0.15 &&
          durations[i] + shift >= MIN_SCENE_SEC &&
          durations[i + 1] - shift >= MIN_SCENE_SEC
        ) {
          durations[i] = round3(durations[i] + shift);
          durations[i + 1] = round3(durations[i + 1] - shift);
          snappedBy[i + 1] = shift;
        }
      }
      cursor += durations[i];
    }
    if (snappedBy.some((s) => s !== 0)) {
      disclosures.push('Cuts snapped to nearby beats (≤0.15s each); total duration preserved.');
    }
  } else if (buyerRec.alignToBeats === true) {
    disclosures.push('Beat alignment requested but no beat map: cuts left exactly as structured.');
  }

  const buyerFiguresUsed: string[] = [];
  let figureCursor = 0;
  let startCursor = refScenes[0]?.startSec ?? 0;

  const scenes: RecreationScenePlan[] = refScenes.map((ref, index) => {
    const sceneDisclosures: string[] = [];
    const buyerCaption = captionLines[index] ?? '';
    const buyerLine = scriptLines[index] ?? '';
    let captionText = buyerCaption || buyerLine;
    let captionIsPlaceholder = false;
    if (!captionText) {
      captionIsPlaceholder = true;
      captionText = ROLE_PLACEHOLDER[ref.role];
      // Proof scenes may carry a buyer figure verbatim — never invented.
      if (ref.role === 'proof' && figureCursor < figures.length) {
        const figure = figures[figureCursor++];
        captionText = `[PROOF: your evidence — ${figure} — in your words]`;
        buyerFiguresUsed.push(figure);
      }
      placeholders.push(`Scene ${index + 1} caption is a placeholder for the buyer\u2019s own words.`);
    } else {
      for (const figure of figures) {
        if (captionText.includes(figure) && !buyerFiguresUsed.includes(figure)) {
          buyerFiguresUsed.push(figure);
        }
      }
    }
    const spokenLine = buyerLine || (captionIsPlaceholder ? '' : captionText);
    if (!spokenLine) {
      sceneDisclosures.push('No buyer spoken line yet; caption placeholder carries the slot.');
    }

    const slot = takeSlot();
    let visual: RecreationScenePlan['visual'];
    if (slot) {
      // Clean licence kept verbatim (never truncated into
      // clearance); restrictive/over-long/invisible prose caps
      // commercial use. Batch 60 (batch59 follow-up): sensitive/
      // guarantee/injection/clearance licence prose is withheld
      // as 'licence unknown', matching assetRegistry — a claim
      // is not licence evidence and is never echoed in the plan
      // or its disclosures.
      const rawLicence = cleanText(slot.licence, 2000);
      const licenceUnsafe = referenceUnsafeText(rawLicence);
      const licence = licenceUnsafe
        ? 'licence unknown'
        : rawLicence || 'licence unknown';
      const rawFilePath = safeCleanText(slot.filePath, 1024);
      const traversal = rawFilePath.split(/[\\/]/).includes('..');
      const rawSource = safeCleanText(slot.source, 500);
      const source = rawSource && rawSource.includes('://')
        ? (rawSource.startsWith('https://') ? cleanUrl(rawSource) : null)
        : rawSource || null;
      if (traversal) sceneDisclosures.push(`Scene ${index + 1} footage filePath traversal refused; footage identity untrusted, not commercial-allowed.`);
      if (rawSource && !source) sceneDisclosures.push(`Scene ${index + 1} footage source URL refused (not https without credentials).`);
      const commercialAllowed = !traversal && honestCommercialAllowed(
        typeof slot.licence === 'string' ? slot.licence : licence,
        slot.commercialAllowed === true ? true : undefined);
      if (licenceUnsafe) {
        sceneDisclosures.push(
          `Scene ${index + 1} footage licence withheld (sensitive/guarantee/injection/clearance prose is not licence evidence): licence unknown, not commercial-allowed; human approval decides, licence is never upgraded.`,
        );
      } else if (licenceCapsCommercial(typeof slot.licence === 'string' ? slot.licence : licence)) {
        sceneDisclosures.push(
          `Scene ${index + 1} footage licence "${licence}" is unknown/restrictive: not commercial-allowed; human approval decides, licence is never upgraded.`,
        );
      }
      visual = {
        rung: slot.rung,
        slotId: cleanText(slot.id, 200),
        title: safeCleanText(slot.title, 300) || null,
        filePath: traversal ? null : rawFilePath || null,
        source,
        licence,
        commercialAllowed,
        isPlaceholder: false,
        placeholderInstruction: null,
      };
    } else {
      visual = {
        rung: 'text',
        slotId: null,
        title: null,
        filePath: null,
        source: null,
        licence: 'text card (buyer words only)',
        commercialAllowed: true,
        isPlaceholder: true,
        placeholderInstruction: ROLE_SHOT_INSTRUCTION[ref.role],
      };
      placeholders.push(
        `Scene ${index + 1} visual is a text-card placeholder. To upgrade: ${ROLE_SHOT_INSTRUCTION[ref.role]}`,
      );
    }

    const startSec = round3(startCursor);
    startCursor = round3(startCursor + durations[index]);
    const offset =
      index === 0 || beatTimes.length === 0
        ? null
        : round3(
            Math.min(
              ...beatTimes.map((b) => Math.abs(startSec - b)),
            ),
          );

    return {
      index,
      role: ref.role,
      startSec,
      durationSec: durations[index],
      captionGrammar: {
        position:
          ref.captionPosition !== 'unknown'
            ? ref.captionPosition
            : captionStyle.dominantPosition,
        sizeClass:
          ref.captionSizeClass !== 'unknown'
            ? ref.captionSizeClass
            : captionStyle.dominantSizeClass,
        animationClass:
          ref.captionAnimationClass !== 'unknown'
            ? ref.captionAnimationClass
            : captionStyle.dominantAnimationClass,
        targetWords: finiteNumber(ref.captionWordCount) ?? Math.round(finiteNumber(captionStyle.medianCaptionWords) ?? 0),
        textZones: Array.isArray(ref.textZones) ? ref.textZones : [],
      },
      captionText,
      spokenLine,
      captionIsPlaceholder,
      visual,
      beatAlignment: {
        cutBeatOffsetSec: offset,
        cutOnBeat: offset === null ? null : offset <= CUT_ON_BEAT_TOLERANCE_SEC,
        snappedBySec: snappedBy[index],
      },
      disclosures: sceneDisclosures,
    };
  });

  if (scriptLines.length > refScenes.length || captionLines.length > refScenes.length) {
    disclosures.push('Buyer supplied more lines than reference scenes; extra lines were not used.');
  }
  if (figures.length > 0 && buyerFiguresUsed.length === 0) {
    disclosures.push('Buyer figures exist in the detail but no proof slot used them verbatim.');
  }

  const refBpm = isRecord(safeStructure.bgm) ? finiteNumber(safeStructure.bgm.bpm) : null;
  const buyerMusic = isRecord(buyerRec.music) ? buyerRec.music : null;
  // Batch 60: same withhold as footage — claim prose in a music
  // licence reads 'licence unknown', never echoed verbatim.
  const rawMusicLicence = cleanText(buyerMusic?.licence, 2000);
  const musicLicenceUnsafe = referenceUnsafeText(rawMusicLicence);
  const musicLicence = musicLicenceUnsafe
    ? 'licence unknown'
    : rawMusicLicence || 'licence unknown';
  if (buyerMusic && musicLicenceUnsafe) {
    disclosures.push(
      'Music licence withheld (sensitive/guarantee/injection/clearance prose is not licence evidence): licence unknown, not commercial-allowed; licence is never upgraded.',
    );
  }
  const music = buyerMusic
    ? {
        assetId: safeCleanText(buyerMusic.assetId, 200) || null,
        title: safeCleanText(buyerMusic.title, 300) || null,
        filePath: safeCleanText(buyerMusic.filePath, 1024).split(/[\\/]/).includes('..')
          ? null : safeCleanText(buyerMusic.filePath, 1024) || null,
        source: (() => { const rs = safeCleanText(buyerMusic.source, 500);
          return rs && rs.includes('://') ? (rs.startsWith('https://') ? cleanUrl(rs) : null) : rs || null; })(),
        licence: musicLicence,
        commercialAllowed: !safeCleanText(buyerMusic.filePath, 1024).split(/[\\/]/).includes('..')
          && honestCommercialAllowed(
            typeof buyerMusic.licence === 'string' ? buyerMusic.licence : musicLicence,
            buyerMusic.commercialAllowed === true ? true : undefined),
        bpm: (() => { const b = finiteNumber(buyerMusic.bpm);
          return b !== null && b >= 20 && b <= 300 ? b : null; })(),
        isPlaceholder: false,
        note:
          refBpm !== null
            ? `Buyer track chosen by the buyer; reference tempo was ~${Math.round(refBpm)} BPM (tempo is structure, the track is not copied).`
            : 'Buyer track chosen by the buyer; reference tempo unmeasured.',
      }
    : {
        assetId: null,
        title: null,
        filePath: null,
        source: null,
        licence: 'licence unknown',
        commercialAllowed: false,
        bpm: null,
        isPlaceholder: true,
        note:
          (isRecord(safeStructure.bgm) ? finiteNumber(safeStructure.bgm.bpm) : null) !== null
            ? `No buyer music yet: pick a licensed track near ~${Math.round(refBpm ?? 0)} BPM. Reference music is never reused.`
            : 'No buyer music yet: pick a licensed track. Reference music is never reused.',
      };
  if (music.isPlaceholder) placeholders.push('Music is a placeholder: buyer must supply a licensed track.');

  return {
    ok: errors.length === 0,
    errors,
    topic,
    totalDurationSec: round3(scenes.reduce((a, s) => a + s.durationSec, 0)),
    scenes,
    music,
    buyerFiguresUsed,
    placeholders,
    disclosures,
    approvalStatus: 'pending_creator_approval',
    autoPublish: false,
  };
}

// ---------------------------------------------------------------------------
// Material-edit / originality audit
// ---------------------------------------------------------------------------

export interface RecreationAuditFlag {
  code:
    | 'exact_caption_copy'
    | 'shared_word_shingle'
    | 'high_content_overlap'
    | 'same_footage'
    | 'same_music'
    | 'invented_figure'
    | 'placeholder_caption'
    | 'placeholder_visual'
    | 'licence_unknown'
    | 'licence_restrictive'
    | 'unsafe_plan_text'
    | 'structure_drift';
  severity: 'reject' | 'warn';
  sceneIndex: number | null;
  message: string;
}

export interface RecreationAudit {
  verdict: 'pass' | 'warn' | 'reject';
  /** 0..1 — how faithfully the plan follows the reference structure. */
  structureSimilarity: number;
  /** 0..1 — how much reference CONTENT leaked into the plan. Lower is better. */
  contentSimilarity: number;
  flags: RecreationAuditFlag[];
  /** What genuinely changed vs the reference — the transformation credit. */
  transformationCredit: string[];
  approvalRequired: true;
  /** True when the plan must not be exported/posted as-is. */
  blocked: boolean;
  note: string;
}

const STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'if', 'then', 'so', 'of', 'to',
  'in', 'on', 'for', 'with', 'is', 'are', 'was', 'were', 'be', 'it',
  'this', 'that', 'you', 'your', 'i', 'we', 'they', 'he', 'she', 'my',
  'me', 'do', 'does', 'did', 'not', 'no', 'yes', 'at', 'by', 'from',
  'as', 'into', 'just', 'like', 'get', 'got', 'can', 'will', 'one',
]);

function wordTokens(text: string): string[] {
  return cleanText(text, 20000)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

function shingles(tokens: string[], size: number): Set<string> {
  const out = new Set<string>();
  for (let i = 0; i + size <= tokens.length; i++) {
    const window = tokens.slice(i, i + size);
    // Shingles of pure stopwords are grammar, not copied content.
    if (window.every((t) => STOPWORDS.has(t))) continue;
    out.add(window.join(' '));
  }
  return out;
}

function normaliseTitle(text: string | null | undefined): string {
  return wordTokens(text ?? '').join(' ');
}

/**
 * Compare a recreation plan against the reference: structure
 * similarity is credited, content similarity is policed. Exact
 * captions, shared 6-word shingles, same footage or same music
 * REJECT. Shared 4-word shingles / high token overlap WARN.
 * Figures in plan captions that are not buyer-verbatim REJECT.
 */
export function auditRecreation(
  structure: ReferenceStructure,
  plan: RecreationPlan,
  buyerDetail = '',
): RecreationAudit {
  const flags: RecreationAuditFlag[] = [];
  const credit: string[] = [];
  // Batch 111 (batch110 hunt #4): snapshot structure/plan
  // getter-safely (bounded); a throwing getter reads corrupt
  // reject generic, never echoing. Screened forged-plan text
  // (topic / buyerFiguresUsed / placeholderInstruction /
  // caption / spoken line / buyer detail) is withheld generic
  // below and rejects — it was echoed verbatim with warn only.
  const auditOnlyRaw = safeRead(structure, 'auditOnly');
  const strArraySnap = (v: unknown): unknown[] =>
    snapArray(v, 500)?.items ?? [];
  const structureSnap = {
    sceneCount: safeRead(structure, 'sceneCount'),
    scenes: (snapArray(safeRead(structure, 'scenes'), 500)?.items ?? [])
      .map((sc) => isRecord(sc)
        ? snapRecord(sc, [
            'durationSec', 'captionPosition', 'captionAnimationClass',
          ])
        : sc),
    auditOnly: isRecord(auditOnlyRaw)
      ? {
          captionTexts: strArraySnap(safeRead(auditOnlyRaw, 'captionTexts')),
          spokenTexts: strArraySnap(safeRead(auditOnlyRaw, 'spokenTexts')),
          transcript: safeRead(auditOnlyRaw, 'transcript'),
          footageAssetIds: strArraySnap(
            safeRead(auditOnlyRaw, 'footageAssetIds')),
          footageUrls: strArraySnap(safeRead(auditOnlyRaw, 'footageUrls')),
          musicAssetId: safeRead(auditOnlyRaw, 'musicAssetId'),
          musicTitle: safeRead(auditOnlyRaw, 'musicTitle'),
        }
      : auditOnlyRaw,
  } as unknown as ReferenceStructure;
  const planScenesSnap = snapArray(safeRead(plan, 'scenes'), 500);
  const planMusicRaw = safeRead(plan, 'music');
  const planSnap = {
    topic: safeRead(plan, 'topic'),
    buyerFiguresUsed: snapArray(safeRead(plan, 'buyerFiguresUsed'), 100)
      ?.items ?? [],
    scenes: (planScenesSnap?.items ?? []).map((sc) => {
      if (!isRecord(sc)) return sc;
      const visualRaw = safeRead(sc, 'visual');
      const grammarRaw = safeRead(sc, 'captionGrammar');
      return {
        ...snapRecord(sc, [
          'captionText', 'spokenLine', 'captionIsPlaceholder',
          'durationSec',
        ]),
        captionGrammar: isRecord(grammarRaw)
          ? snapRecord(grammarRaw, ['position', 'animationClass'])
          : {},
        visual: isRecord(visualRaw)
          ? snapRecord(visualRaw, [
              'slotId', 'filePath', 'isPlaceholder',
              'placeholderInstruction', 'commercialAllowed', 'licence',
              'rung',
            ])
          : visualRaw,
      };
    }),
    music: isRecord(planMusicRaw)
      ? snapRecord(planMusicRaw, [
          'assetId', 'title', 'isPlaceholder', 'commercialAllowed',
          'licence',
        ])
      : planMusicRaw,
  } as unknown as RecreationPlan;
  // Batch43: corrupt/empty audit inputs reject, never throw/pass.
  if (!isRecord(structure) || !isRecord(structureSnap.auditOnly)
    || !isRecord(plan) || !planScenesSnap
    || planScenesSnap.length === 0 || planScenesSnap.length > 500
    || !isRecord(planSnap.music)
    || planSnap.scenes.some((sc) => !isRecord(sc)
      || typeof sc.captionText !== 'string'
      || typeof sc.spokenLine !== 'string' || !isRecord(sc.visual)
      || typeof sc.visual.licence !== 'string')) {
    return {
      verdict: 'reject', structureSimilarity: 0, contentSimilarity: 0,
      flags: [{ code: 'structure_drift', severity: 'reject', sceneIndex: null,
        message: 'Audit inputs corrupt or plan empty — unmeasured, never pass.' }],
      transformationCredit: [], approvalRequired: true, blocked: true,
      note: 'REJECTED: audit inputs corrupt. Human approval still required.',
    };
  }
  structure = structureSnap;
  plan = planSnap;
  const safeBuyerDetail = typeof buyerDetail === 'string' ? buyerDetail : '';
  // Screened plan/detail text: withheld generic, reject flag.
  const unsafePlanText = (v: unknown, max: number): boolean =>
    typeof v !== 'string' || v.length > max || referenceUnsafeText(v);
  if (safeBuyerDetail && (safeBuyerDetail.length > 4000
    || referenceUnsafeText(safeBuyerDetail))) {
    flags.push({
      code: 'unsafe_plan_text', severity: 'reject', sceneIndex: null,
      message: 'Buyer detail carries sensitive/guarantee/clearance/injection text — withheld, never echoed; figures from it are not buyer-supplied evidence.',
    });
  }
  const buyerDetailUnsafe = flags.length > 0;
  if (plan.topic && unsafePlanText(plan.topic, 300)) {
    flags.push({
      code: 'unsafe_plan_text', severity: 'reject', sceneIndex: null,
      message: 'Plan topic carries sensitive/guarantee/clearance/injection text — withheld, never echoed in transformation credit.',
    });
  }
  const topicUnsafe = Boolean(plan.topic)
    && unsafePlanText(plan.topic, 300);
  const figuresUnsafe = !Array.isArray(plan.buyerFiguresUsed)
    || plan.buyerFiguresUsed.some((f) => unsafePlanText(f, 100));
  if (figuresUnsafe) {
    flags.push({
      code: 'unsafe_plan_text', severity: 'reject', sceneIndex: null,
      message: 'Plan buyer figures carry sensitive/guarantee/clearance/injection text — withheld, never echoed in transformation credit.',
    });
  }
  plan.scenes.forEach((scene, i) => {
    if (referenceUnsafeText(scene.captionText)
      || referenceUnsafeText(scene.spokenLine)
      || scene.captionText.length > 2000
      || scene.spokenLine.length > 2000) {
      flags.push({
        code: 'unsafe_plan_text', severity: 'reject', sceneIndex: i,
        message: `Scene ${i + 1} caption/spoken line carries sensitive/guarantee/clearance/injection text — withheld, never echoed. Rewrite in the buyer's plain words.`,
      });
    }
  });

  // --- structure similarity -------------------------------------------------
  let structureScore = 0;
  let structureParts = 0;
  const sceneCount = Number.isInteger(structure.sceneCount)
    && structure.sceneCount > 0 && structure.sceneCount <= 500
    ? structure.sceneCount : 0;
  if (sceneCount > 0 && plan.scenes.length > 0) {
    structureParts++;
    structureScore +=
      1 - Math.abs(plan.scenes.length - sceneCount) /
        Math.max(plan.scenes.length, sceneCount);
    const pairs = Math.min(
      plan.scenes.length, sceneCount, structure.scenes.length);
    let durationCloseness = 0;
    for (let i = 0; i < pairs; i++) {
      const ref = structure.scenes[i].durationSec;
      const got = plan.scenes[i].durationSec;
      durationCloseness += ref > 0 ? Math.max(0, 1 - Math.abs(got - ref) / ref) : 0;
    }
    structureParts++;
    structureScore += durationCloseness / pairs;
    let grammarMatch = 0;
    for (let i = 0; i < pairs; i++) {
      const ref = structure.scenes[i];
      const got = plan.scenes[i].captionGrammar;
      const checks = [
        got.position === ref.captionPosition || ref.captionPosition === 'unknown',
        got.animationClass === ref.captionAnimationClass ||
          ref.captionAnimationClass === 'unknown',
      ];
      grammarMatch += checks.filter(Boolean).length / checks.length;
    }
    structureParts++;
    structureScore += grammarMatch / pairs;
  }
  const structureSimilarity =
    structureParts > 0 ? round3(structureScore / structureParts) : 0;
  if (structureSimilarity >= 0.8) {
    credit.push(
      `Structure faithfully recreated (similarity ${structureSimilarity}): scene count, durations and caption grammar follow the reference.`,
    );
  } else if (sceneCount > 0) {
    flags.push({
      code: 'structure_drift',
      severity: 'warn',
      sceneIndex: null,
      message: `Plan drifts from the reference structure (similarity ${structureSimilarity}).`,
    });
  }

  // --- content similarity ---------------------------------------------------
  const strList = (v: unknown): string[] =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  const referenceTexts = [
    ...strList(structure.auditOnly.captionTexts),
    ...strList(structure.auditOnly.spokenTexts),
    typeof structure.auditOnly.transcript === 'string' ? structure.auditOnly.transcript : '',
  ].filter(Boolean);
  const referenceTokens = wordTokens(referenceTexts.join(' '));
  const planTexts = plan.scenes.flatMap((s) =>
    [s.captionText, s.spokenLine].filter((t) => t && !t.startsWith('[')),
  );
  const planTokens = wordTokens(planTexts.join(' '));

  const refContentTokens = new Set(referenceTokens.filter((t) => !STOPWORDS.has(t)));
  const planContentTokens = new Set(planTokens.filter((t) => !STOPWORDS.has(t)));
  const sharedTokens = [...planContentTokens].filter((t) => refContentTokens.has(t));
  const tokenOverlap =
    planContentTokens.size === 0
      ? 0
      : sharedTokens.length / planContentTokens.size;

  const refShingles4 = shingles(referenceTokens, 4);
  const refShingles6 = shingles(referenceTokens, 6);
  const planShingles4 = shingles(planTokens, 4);
  const planShingles6 = shingles(planTokens, 6);
  const shared6 = [...planShingles6].filter((s) => refShingles6.has(s));
  const shared4 = [...planShingles4].filter((s) => refShingles4.has(s));

  const shingleRatio =
    planShingles4.size === 0 ? 0 : shared4.length / planShingles4.size;
  // Same-topic vocabulary overlap is expected in a recreation and is
  // not copying; shared word RUNS (shingles) are the copy signal.
  // Token overlap therefore carries half weight, shingles full.
  const contentSimilarity = round3(
    clamp(Math.max(tokenOverlap * 0.5, shingleRatio), 0, 1),
  );

  // Exact caption copy (normalised, ≥4 words — short generic labels pass).
  const refCaptionsNormalised = new Set(
    strList(structure.auditOnly.captionTexts)
      .map((c) => wordTokens(c).join(' '))
      .filter((c) => c.split(' ').length >= 4),
  );
  plan.scenes.forEach((scene, i) => {
    const normalised = wordTokens(scene.captionText).join(' ');
    if (normalised && refCaptionsNormalised.has(normalised)) {
      flags.push({
        code: 'exact_caption_copy',
        severity: 'reject',
        sceneIndex: i,
        message: `Scene ${i + 1} caption copies the reference caption word for word. Rewrite in the buyer\u2019s words.`,
      });
    }
  });

  if (shared6.length > 0) {
    flags.push({
      code: 'shared_word_shingle',
      severity: 'reject',
      sceneIndex: null,
      message: `Plan shares ${shared6.length} six-word run(s) with the reference script/captions. That is copied content, not structure.`,
    });
  } else if (shared4.length > 0) {
    flags.push({
      code: 'shared_word_shingle',
      severity: 'warn',
      sceneIndex: null,
      message: `Plan shares ${shared4.length} four-word run(s) with the reference. Check these are generic phrasing, not the reference\u2019s line.`,
    });
  }
  if (contentSimilarity >= 0.35 && shared6.length === 0) {
    flags.push({
      code: 'high_content_overlap',
      severity: 'reject',
      sceneIndex: null,
      message: `Content similarity ${contentSimilarity} is too high: the plan reads as the reference with words swapped.`,
    });
  } else if (contentSimilarity >= 0.15 && shared4.length === 0) {
    flags.push({
      code: 'high_content_overlap',
      severity: 'warn',
      sceneIndex: null,
      message: `Content similarity ${contentSimilarity}: noticeable vocabulary overlap with the reference.`,
    });
  }

  // Same footage / same music.
  const refFootageIds = new Set(strList(structure.auditOnly.footageAssetIds));
  const refFootageUrls = new Set(strList(structure.auditOnly.footageUrls));
  plan.scenes.forEach((scene, i) => {
    if (
      (scene.visual.slotId && refFootageIds.has(scene.visual.slotId)) ||
      (scene.visual.filePath && refFootageUrls.has(scene.visual.filePath))
    ) {
      flags.push({
        code: 'same_footage',
        severity: 'reject',
        sceneIndex: i,
        message: `Scene ${i + 1} reuses reference footage. Structure may be copied; footage may not.`,
      });
    }
    if (scene.captionIsPlaceholder) {
      flags.push({
        code: 'placeholder_caption',
        severity: 'warn',
        sceneIndex: i,
        message: `Scene ${i + 1} caption is still a placeholder for the buyer\u2019s words.`,
      });
    }
    if (scene.visual.isPlaceholder) {
      // Batch 111: a screened/corrupt forged placeholder
      // instruction is withheld generic and rejects; a clean
      // instruction still shows with the warn.
      const instruction = scene.visual.placeholderInstruction;
      if (typeof instruction !== 'string' || !instruction
        || instruction.length > 500
        || referenceUnsafeText(instruction)) {
        flags.push({
          code: 'unsafe_plan_text',
          severity: 'reject',
          sceneIndex: i,
          message: `Scene ${i + 1} placeholder instruction carries sensitive/guarantee/clearance/injection or corrupt text — withheld, never echoed.`,
        });
      } else {
        flags.push({
          code: 'placeholder_visual',
          severity: 'warn',
          sceneIndex: i,
          message: `Scene ${i + 1} visual is a text-card placeholder: ${instruction}`,
        });
      }
    } else if (scene.visual.commercialAllowed === true
      && licenceCapsCommercial(scene.visual.licence)) {
      flags.push({
        code: 'licence_restrictive',
        severity: 'reject',
        sceneIndex: i,
        // Batch 60: a forged plan's claim/sensitive licence is
        // withheld in the flag, matching planRecreation/registry.
        message: `Scene ${i + 1} commercialAllowed on unknown/restrictive licence "${referenceUnsafeText(scene.visual.licence) ? '(withheld)' : scene.visual.licence}" — licence verbatim, never cleared.`,
      });
    } else if (isUnknownLicence(scene.visual.licence)) {
      flags.push({
        code: 'licence_unknown',
        severity: 'warn',
        sceneIndex: i,
        message: `Scene ${i + 1} footage licence unknown: not commercial-allowed.`,
      });
    }
  });
  const sameMusicId =
    plan.music.assetId !== null &&
    structure.auditOnly.musicAssetId !== null &&
    plan.music.assetId === structure.auditOnly.musicAssetId;
  const sameMusicTitle =
    normaliseTitle(plan.music.title).length > 0 &&
    normaliseTitle(plan.music.title) ===
      normaliseTitle(structure.auditOnly.musicTitle);
  if (sameMusicId || sameMusicTitle) {
    flags.push({
      code: 'same_music',
      severity: 'reject',
      sceneIndex: null,
      message: 'Plan reuses the reference music. Tempo may be matched; the track may not.',
    });
  }
  if (!plan.music.isPlaceholder && plan.music.commercialAllowed === true
    && typeof plan.music.licence === 'string'
    && licenceCapsCommercial(plan.music.licence)) {
    flags.push({
      code: 'licence_restrictive',
      severity: 'reject',
      sceneIndex: null,
      message: `Music commercialAllowed on unknown/restrictive licence "${referenceUnsafeText(plan.music.licence) ? '(withheld)' : plan.music.licence}" — never cleared.`,
    });
  } else if (!plan.music.isPlaceholder && isUnknownLicence(plan.music.licence)) {
    flags.push({
      code: 'licence_unknown',
      severity: 'warn',
      sceneIndex: null,
      message: 'Music licence unknown: not commercial-allowed.',
    });
  }

  // Invented figures: caption AND spoken lines, all digit scripts
  // + spelled forms, must be buyer-supplied (detail/topic).
  const allowedText = `${buyerDetailUnsafe ? '' : safeBuyerDetail} ${typeof plan.topic === 'string' && !topicUnsafe ? plan.topic : ''}`;
  plan.scenes.forEach((scene, i) => {
    for (const field of ['captionText', 'spokenLine'] as const) {
      if (field === 'captionText' && scene.captionIsPlaceholder) continue;
      const bad = inventedFigureKeys(scene[field], allowedText);
      if (bad.length) {
        // Batch 60: phone-shaped "figures" are withheld, as in
        // planRecreation's line check — never echoed in a flag.
        const shown = buyerDetailUnsafe || topicUnsafe
          || referenceUnsafeText(scene[field])
          ? []
          : bad.filter((b) => !hasSensitiveIdentifier(b));
        flags.push({
          code: 'invented_figure',
          severity: 'reject',
          sceneIndex: i,
          message: `Scene ${i + 1} ${field} figure(s) ${shown.length ? shown.join(', ') : '(withheld)'} not buyer-supplied. Figures are buyer-supplied or absent.`,
        });
      }
    }
  });

  // --- transformation credit --------------------------------------------------
  const creatorScenes = plan.scenes.filter((s) => s.visual.rung === 'creator').length;
  if (creatorScenes > 0) {
    credit.push(`${creatorScenes} scene(s) use the buyer\u2019s own footage.`);
  }
  if (!figuresUnsafe && Array.isArray(plan.buyerFiguresUsed)
    && plan.buyerFiguresUsed.length > 0) {
    credit.push(
      `Buyer figures placed verbatim: ${plan.buyerFiguresUsed.join(', ')}.`,
    );
  }
  if (!plan.music.isPlaceholder && !sameMusicId && !sameMusicTitle) {
    credit.push('Music is a different track from the reference.');
  }
  if (contentSimilarity < 0.15 && planTexts.length > 0) {
    credit.push('Caption/spoken vocabulary is the buyer\u2019s, not the reference\u2019s.');
  }
  if (plan.topic && !topicUnsafe) {
    credit.push(`Topic is the buyer\u2019s: "${plan.topic}".`);
  }

  const hasReject = flags.some((f) => f.severity === 'reject');
  const hasWarn = flags.some((f) => f.severity === 'warn');
  return {
    verdict: hasReject ? 'reject' : hasWarn ? 'warn' : 'pass',
    structureSimilarity,
    contentSimilarity,
    flags,
    transformationCredit: credit,
    approvalRequired: true,
    blocked: hasReject,
    note: hasReject
      ? 'REJECTED: copied content detected. Rewrite the flagged scenes in the buyer\u2019s own words/footage/music before export.'
      : 'Structure copied, content is the buyer\u2019s. Human approval still required; nothing auto-publishes.',
  };
}
