/**
 * Batch 29 piece D — persisted visual-measurement evidence on the run
 * record (the visual twin of batch 26A audioHookEvidence).
 *
 * Batch 27 built auditVisualMeasurements (composition / colour cast /
 * type scale / layout overlaps / caption-band contrast) and batch 28
 * wired it into approval — but no run record ever persisted the raw
 * measurements, so approval always read "visual unmeasured". This
 * module is the persistence half: raw measurements only, never a
 * verdict, stored on ReelRun.visualEvidence. Approval recomputes the
 * audit from those numbers (batch29Wiring), so editing a stored
 * summary cannot unblock a reel; there is no stored summary.
 *
 * Honesty rules (audioHookEvidence pattern):
 *  - absent measurement = null + named in `unmeasured`, never a
 *    fabricated number and never read as passing;
 *  - layout rects / caption-band alpha measured from the ASS layout
 *    geometry (measureRenderGeometry) are labelled `ass_layout` —
 *    layout geometry, not rendered pixels; subject box / mean colour
 *    need a real vision/pixel measurement and stay null until a
 *    caller supplies one (focalPoint is a centre, never upgraded to
 *    a subject box);
 *  - `scenesFingerprint` binds the evidence to the scene plan it was
 *    measured from; if scenes change without re-measuring, approval
 *    treats the evidence as stale (unmeasured, disclosed);
 *  - sanitize on load degrades corrupt fields to null (unmeasured);
 *    a record without valid version/measuredAt/source is dropped.
 *    Old runs without the field stay without it — never backfilled
 *    on load, absence is unmeasured, never a pass.
 *
 * Analysis only: nothing here clears rights or publishes; every
 * output feeds the human approval gate. Auto-publish stays OFF.
 */
import { auditVisualMeasurements, type VisualMeasurementAudit } from './batch27Options';
import type { SubjectBox } from './compositionScore';
import type { RgbMean } from './colourCast';
import type { LayoutRect } from './layoutSafeZones';

import { CLEARANCE_CLAIM_SOURCE } from './proofCard';
import { ownerClaimLabelUnsafe, ownerDigitPhoneHit } from './ownerTextFold';

export const VISUAL_EVIDENCE_VERSION = 'visual-evidence-v1-2026-12-14-batch29';

// Batch 54 owner fix (batch53 hunt #5): sanitize kept a phone number
// in `method` verbatim and audit threw on partial/forged evidence.
// Method/disclosure/label text is screened (unsafe text withheld,
// never echoed), measuredAt must be ISO-shaped, the scenes
// fingerprint must match its issued format, and audit re-sanitizes
// first: absent evidence stays unmeasured, present-but-invalid
// evidence blocks, and a forged `unmeasured: []` cannot pass.
// Approval still recomputes; auto-publish OFF.
const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\u{E0000}-\u{E007F}]/u;
const INJECTION = /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
const GUARANTEE = /\bguarantee[ds]?\b/i;
// Batch 61: unified onto proofCard CLEARANCE_CLAIM_SOURCE (single source).
const CLEARANCE = new RegExp(CLEARANCE_CLAIM_SOURCE, 'i');
const DIGIT_RANGES = [0x0660, 0x06f0, 0x0966, 0x09e6, 0x0a66, 0x0ae6,
  0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66, 0x0de6, 0x0e50, 0x0ed0, 0x0f20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90, 0x1b50,
  0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0, 0xa9f0, 0xaa50,
  0xabf0, 0xff10];
const DIGITS: Record<string, string> = {};
for (const base of DIGIT_RANGES) {
  for (let d = 0; d <= 9; d++) DIGITS[String.fromCodePoint(base + d)] = String(d);
}
'⁰¹²³⁴⁵⁶⁷⁸⁹'.split('').forEach((ch, i) => { DIGITS[ch] = String(i); });
'₀₁₂₃₄₅₆₇₈₉'.split('').forEach((ch, i) => { DIGITS[ch] = String(i); });
const normalizeDigits = (s: string) => s.replace(/./gu, (ch) => DIGITS[ch] ?? ch);
function sensitiveHit(text: string): boolean {
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(text)
    || (normalizeDigits(text).match(/\d[\d .-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || /\b(otp|cvv|password|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text);
}
// Batch 114 (batch113 hunt #2): owner-fold belt replacing the
// gaps in this older copy — secret/token label+code incl.
// squashed/leet forms (secret_hunter2, s3cret, tokenabc123),
// guaranteeing, leet clearance (cl34red), disregard/forget/
// override injection and spelled phone (ownerClaimLabelUnsafe)
// plus digit-script phone in any script (ownerDigitPhoneHit)
// are unsafe, so such method and layout-rect label text is
// withheld generic in measureVisualEvidence and
// sanitizeVisualEvidence instead of stored verbatim in
// persisted evidence. Bare secret/token noun prose ("secret
// ingredient", "queue token counter", "cleared the desk") and
// a clean licence label (CC-BY 4.0, verbatim, never "cleared")
// pass. Older copy kept defence-in-depth; the existing 2999
// measuredAt drop and getter-safe drop are unchanged.
const unsafeText = (text: string): boolean =>
  ownerClaimLabelUnsafe(text) || ownerDigitPhoneHit(text)
  || INVISIBLE.test(text) || INJECTION.test(text) || GUARANTEE.test(text)
  || CLEARANCE.test(text) || sensitiveHit(text);

export type VisualEvidenceSource = 'ass_layout' | 'caller_measured' | 'none';

export interface VisualMeasurementEvidence {
  version: typeof VISUAL_EVIDENCE_VERSION;
  measuredAt: string;
  source: VisualEvidenceSource;
  /** Plain-language method + what each number is/is not. */
  method: string;
  /** Subject bounding box (frame fractions); null = unmeasured. */
  subjectBox: SubjectBox | null;
  canvasAspect: number | null;
  /** Mean frame colour (0..1 or 0..255 channels); null = unmeasured. */
  meanColour: RgbMean | null;
  /** Caption type base size px on the export frame; null = unmeasured. */
  typeBasePx: number | null;
  /** Simultaneously-rendered text rects (export-frame px); null = unmeasured. */
  layoutRects: LayoutRect[] | null;
  /** Caption backing-band alpha (+ assumed bright-stock background). */
  captionBand: { alpha: number; backgroundSrgb?: number } | null;
  /** Fingerprint of the scene plan measured; null when none. */
  scenesFingerprint: string | null;
  unmeasured: string[];
  disclosure: string;
}

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
// Batch 72 owner fix 4 (batch71 hunt #4): bounds shared by
// measure/sanitize/audit. Aspect 0.1..10 matches
// compositionScore.validAspect; rects cap 40 is a refusal cap,
// never a silent truncation; fingerprint scenes/captions are
// bounded before hashing.
const MAX_LAYOUT_RECTS = 40;
const MAX_FINGERPRINT_SCENES = 100;
const MAX_FINGERPRINT_CAPTION_CHARS = 500;
const round = (n: number, dp = 4): number => {
  const f = 10 ** dp;
  return Math.round(n * f) / f;
};
const cleanCanvasAspect = (v: unknown): number | null =>
  finite(v) && v >= 0.1 && v <= 10 ? round(v) : null;

/** Cheap stable fingerprint of the scene plan (not a security hash). */
export function scenesFingerprint(
  scenes: readonly { sceneNumber?: number; durationSec?: number; onScreenCaption?: string; transitionIn?: string }[] | null | undefined,
): string | null {
  // Bounded before hashing: over-bound/corrupt/getter scenes
  // read null (unmeasured), never an unbounded hash input and
  // never a throw. A caption past the cap refuses rather than
  // truncating, so an edit past the cap cannot hide as fresh.
  try {
    if (!Array.isArray(scenes) || scenes.length === 0
      || scenes.length > MAX_FINGERPRINT_SCENES) return null;
    const parts: string[] = [];
    for (let i = 0; i < scenes.length; i++) {
      const sc = scenes[i] as Record<string, unknown> | null;
      if (!sc || typeof sc !== 'object' || Array.isArray(sc)) return null;
      const { sceneNumber, durationSec, onScreenCaption, transitionIn } = sc;
      if (sceneNumber !== undefined
        && (!finite(sceneNumber) || sceneNumber < 0 || sceneNumber > 1000)) return null;
      if (durationSec !== undefined
        && (!finite(durationSec) || durationSec < 0 || durationSec > 600)) return null;
      if (onScreenCaption !== undefined
        && (typeof onScreenCaption !== 'string'
          || onScreenCaption.length > MAX_FINGERPRINT_CAPTION_CHARS)) return null;
      if (transitionIn !== undefined
        && (typeof transitionIn !== 'string' || transitionIn.length > 80)) return null;
      parts.push(`${sceneNumber ?? ''}:${durationSec ?? ''}:${onScreenCaption ?? ''}:${transitionIn ?? ''}`);
    }
    const material = parts.join('|');
    let h = 0x811c9dc5;
    for (let i = 0; i < material.length; i++) {
      h ^= material.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return `scenes-${scenes.length}-${(h >>> 0).toString(16).padStart(8, '0')}`;
  } catch {
    return null;
  }
}

export interface MeasureVisualEvidenceInput {
  source?: VisualEvidenceSource;
  method?: string;
  subjectBox?: SubjectBox | null;
  canvasAspect?: number | null;
  meanColour?: RgbMean | null;
  typeBasePx?: number | null;
  layoutRects?: LayoutRect[] | null;
  captionBand?: { alpha: number; backgroundSrgb?: number } | null;
  scenes?: readonly { sceneNumber?: number; durationSec?: number; onScreenCaption?: string; transitionIn?: string }[] | null;
  measuredAt?: string;
}

function cleanSubjectBox(v: unknown): SubjectBox | null {
  if (!v || typeof v !== 'object') return null;
  const b = v as Record<string, unknown>;
  if (![b.x, b.y, b.w, b.h].every(finite)) return null;
  const box = { x: round(b.x as number), y: round(b.y as number), w: round(b.w as number), h: round(b.h as number) };
  // Corrupt geometry degrades to unmeasured, never clamped into range.
  if (box.w <= 0 || box.h <= 0 || box.w > 1 || box.h > 1 || box.x < -1 || box.y < -1 || box.x > 2 || box.y > 2) return null;
  return box;
}

function cleanMeanColour(v: unknown): RgbMean | null {
  if (!v || typeof v !== 'object') return null;
  const c = v as Record<string, unknown>;
  if (![c.r, c.g, c.b].every(finite)) return null;
  const channels = [c.r as number, c.g as number, c.b as number];
  // Batch 46: preserve a declared scale so a stored mean is never
  // re-guessed downstream; a corrupt scale drops the measurement.
  if (c.scale !== undefined && c.scale !== '0-1' && c.scale !== '0-255') return null;
  const max = c.scale === '0-1' ? 1 : 255;
  if (channels.some((n) => n < 0 || n > max)) return null;
  return {
    r: round(channels[0]), g: round(channels[1]), b: round(channels[2]),
    ...(c.scale ? { scale: c.scale } : {}),
  };
}

function cleanLayoutRects(v: unknown): LayoutRect[] | null {
  // Over the cap the whole measurement refuses (null =
  // unmeasured, disclosed in the count) — 100 rects previously
  // truncated silently to 40 under a 5/5 disclosure.
  if (!Array.isArray(v) || v.length > MAX_LAYOUT_RECTS) return null;
  const out: LayoutRect[] = [];
  for (const raw of v) {
    if (!raw || typeof raw !== 'object') return null;
    const r = raw as Record<string, unknown>;
    if (![r.x, r.y, r.w, r.h].every(finite)) return null;
    const rect = {
      label: typeof r.label === 'string' && r.label && !unsafeText(r.label) ? r.label.slice(0, 80) : 'rect',
      x: round(r.x as number, 2), y: round(r.y as number, 2),
      w: round(r.w as number, 2), h: round(r.h as number, 2),
    };
    if (rect.w <= 0 || rect.h <= 0 || rect.w > 10000 || rect.h > 10000
      || rect.x < -10000 || rect.x > 10000
      || rect.y < -10000 || rect.y > 10000) return null;
    out.push(rect);
  }
  return out;
}

function cleanCaptionBand(v: unknown): VisualMeasurementEvidence['captionBand'] {
  if (!v || typeof v !== 'object') return null;
  const c = v as Record<string, unknown>;
  if (!finite(c.alpha) || (c.alpha as number) < 0 || (c.alpha as number) > 1) return null;
  const bg = c.backgroundSrgb;
  if (bg !== undefined && (!finite(bg) || (bg as number) < 0 || (bg as number) > 1)) return null;
  return {
    alpha: round(c.alpha as number),
    ...(bg !== undefined ? { backgroundSrgb: round(bg as number) } : {}),
  };
}

const cleanText = (v: unknown, max = 600): string => {
  if (typeof v !== 'string') return '';
  const cleaned = v.replace(/\s+/g, ' ').trim().slice(0, max);
  return unsafeText(cleaned) ? '' : cleaned;
};
/** Method text: unsafe method is named withheld, never echoed. */
const cleanMethod = (v: unknown): string =>
  typeof v === 'string' && v.trim() && unsafeText(v)
    ? 'method withheld — sensitive/injection/guarantee/clearance/invisible text screened'
    : cleanText(v) || 'method unrecorded';
const ISO_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?(Z|[+-]\d{2}:?\d{2})$/;
// Future measuredAt (year-9999 kept verbatim before) is rejected:
// sanitize drops the record, measure falls back to recording
// time. Five minutes of clock skew is tolerated.
const cleanMeasuredAt = (v: unknown): string | null =>
  typeof v === 'string' && ISO_DATE.test(v) && Number.isFinite(Date.parse(v))
  // Batch 114: plausible-clock floor — a forged pre-2020
  // measuredAt (1999) is unmeasured, not measured: sanitize
  // drops the record, measure falls back to recording time.
  && Date.parse(v) >= Date.UTC(2020, 0, 1)
  && Date.parse(v) <= Date.now() + 5 * 60_000 ? v : null;

function buildEvidence(fields: {
  measuredAt: string;
  source: VisualEvidenceSource;
  method: string;
  subjectBox: SubjectBox | null;
  canvasAspect: number | null;
  meanColour: RgbMean | null;
  typeBasePx: number | null;
  layoutRects: LayoutRect[] | null;
  captionBand: VisualMeasurementEvidence['captionBand'];
  scenesFingerprint: string | null;
}): VisualMeasurementEvidence {
  const unmeasured: string[] = [];
  if (fields.subjectBox === null) unmeasured.push('subjectBox');
  if (fields.meanColour === null) unmeasured.push('meanColour');
  if (fields.typeBasePx === null) unmeasured.push('typeBasePx');
  if (fields.layoutRects === null) unmeasured.push('layoutRects');
  if (fields.captionBand === null) unmeasured.push('captionBand');
  const measuredCount = 5 - unmeasured.length;
  return {
    version: VISUAL_EVIDENCE_VERSION,
    ...fields,
    unmeasured,
    disclosure:
      `Visual evidence (${fields.source}, measured ${fields.measuredAt}): ${measuredCount}/5 measurement(s) recorded` +
      `${unmeasured.length ? `; unmeasured: ${unmeasured.join(', ')} (disclosed, never assumed passing)` : ''}. ` +
      'Raw measurements only — approval recomputes the audit. Human approval required, auto-publish OFF.',
  };
}

/** Record raw visual measurements verbatim (validated, never invented). */
function measureVisualEvidenceInner(rawInput: MeasureVisualEvidenceInput): VisualMeasurementEvidence {
  const input = (rawInput && typeof rawInput === 'object' ? rawInput : {}) as MeasureVisualEvidenceInput;
  const layoutRects = cleanLayoutRects(input.layoutRects ?? null);
  const captionBand = cleanCaptionBand(input.captionBand ?? null);
  const subjectBox = cleanSubjectBox(input.subjectBox ?? null);
  const meanColour = cleanMeanColour(input.meanColour ?? null);
  const typeBasePx = finite(input.typeBasePx) && (input.typeBasePx as number) > 0 && (input.typeBasePx as number) <= 1000
    ? round(input.typeBasePx as number, 2)
    : null;
  const anyMeasured = Boolean(subjectBox || meanColour || typeBasePx || layoutRects || captionBand);
  return buildEvidence({
    measuredAt: cleanMeasuredAt(input.measuredAt) ?? new Date().toISOString(),
    source: anyMeasured
      ? (['ass_layout', 'caller_measured', 'none'] as const).includes(input.source as VisualEvidenceSource)
        ? (input.source as VisualEvidenceSource) : 'caller_measured'
      : 'none',
    method: cleanMethod(input.method),
    subjectBox,
    canvasAspect: cleanCanvasAspect(input.canvasAspect),
    meanColour,
    typeBasePx,
    layoutRects,
    captionBand,
    scenesFingerprint: scenesFingerprint(input.scenes),
  });
}

/** Throwing-getter input reads fully unmeasured, never a crash. */
export function measureVisualEvidence(rawInput: MeasureVisualEvidenceInput): VisualMeasurementEvidence {
  try {
    return measureVisualEvidenceInner(rawInput);
  } catch {
    return buildEvidence({
      measuredAt: new Date().toISOString(), source: 'none',
      method: 'method unrecorded', subjectBox: null, canvasAspect: null,
      meanColour: null, typeBasePx: null, layoutRects: null,
      captionBand: null, scenesFingerprint: null,
    });
  }
}

/**
 * Sanitise evidence read back from storage. Corrupt fields degrade to
 * null (unmeasured, disclosed); a record without a valid
 * version/measuredAt/source is dropped entirely (absence =
 * unmeasured, never passed). Old runs without the field stay without
 * it — never backfilled on load.
 */
function sanitizeVisualEvidenceInner(raw: unknown): VisualMeasurementEvidence | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  if (r.version !== VISUAL_EVIDENCE_VERSION) return undefined;
  const measuredAt = cleanMeasuredAt(r.measuredAt);
  const source = (['ass_layout', 'caller_measured', 'none'] as const).includes(r.source as VisualEvidenceSource)
    ? (r.source as VisualEvidenceSource)
    : null;
  if (!measuredAt || !source) return undefined;
  const evidence = buildEvidence({
    measuredAt,
    source,
    method: cleanMethod(r.method),
    subjectBox: cleanSubjectBox(r.subjectBox),
    canvasAspect: cleanCanvasAspect(r.canvasAspect),
    meanColour: cleanMeanColour(r.meanColour),
    typeBasePx: finite(r.typeBasePx) && (r.typeBasePx as number) > 0 && (r.typeBasePx as number) <= 1000
      ? round(r.typeBasePx as number, 2)
      : null,
    layoutRects: cleanLayoutRects(r.layoutRects),
    captionBand: cleanCaptionBand(r.captionBand),
    scenesFingerprint:
      typeof r.scenesFingerprint === 'string'
        && /^scenes-\d{1,4}-[0-9a-f]{8}$/.test(r.scenesFingerprint)
        ? r.scenesFingerprint
        : null,
  });
  // A record claiming a measurement source but carrying no surviving
  // measurement cannot pass as measured: downgrade to 'none'.
  if (evidence.unmeasured.length === 5 && evidence.source !== 'none') {
    return { ...evidence, source: 'none' };
  }
  return evidence;
}

/** Throwing-getter record is dropped (unmeasured), never a crash. */
export function sanitizeVisualEvidence(raw: unknown): VisualMeasurementEvidence | undefined {
  try {
    return sanitizeVisualEvidenceInner(raw);
  } catch {
    return undefined;
  }
}

export interface VisualEvidenceAudit {
  verdict: 'pass' | 'warn' | 'block' | 'unmeasured';
  blocks: string[];
  warns: string[];
  audit: VisualMeasurementAudit | null;
  disclosure: string;
}

/**
 * Recompute the batch-27 visual audit from persisted evidence.
 * Absent evidence (old run) and stale evidence (scene plan changed
 * since measurement) read unmeasured — disclosed, never a pass.
 * Partial evidence audits what exists and warns for the rest.
 */
function auditVisualEvidenceInner(
  rawEvidence: VisualMeasurementEvidence | null | undefined,
  runScenes?: readonly { sceneNumber?: number; durationSec?: number; onScreenCaption?: string; transitionIn?: string }[] | null,
): VisualEvidenceAudit {
  if (!rawEvidence) {
    return {
      verdict: 'unmeasured', blocks: [],
      warns: ['Visual measurements unmeasured: no visual evidence persisted on this run (old run or never measured) — composition/cast/contrast not audited, not a pass.'],
      audit: null,
      disclosure: 'Visual evidence unmeasured (absent record). Human approval required, auto-publish OFF.',
    };
  }
  // Batch 54: re-sanitize before auditing — partial/forged evidence
  // blocks instead of throwing, forged unmeasured/disclosure/method
  // fields are recomputed or withheld, never trusted.
  const evidence = sanitizeVisualEvidence(rawEvidence);
  if (!evidence) {
    return {
      verdict: 'block',
      blocks: ['Visual evidence present but invalid/forged (version, measuredAt or source corrupt) — blocked, not audited as measured.'],
      warns: [],
      audit: null,
      disclosure: 'Visual evidence invalid/forged; blocked fail-closed. Human approval required, auto-publish OFF.',
    };
  }
  const currentFingerprint = scenesFingerprint(runScenes);
  // Scenes supplied but un-fingerprintable (over-bound/corrupt)
  // or emptied cannot prove freshness either: stale/unmeasured,
  // never trusted on the stored fingerprint alone.
  if (evidence.scenesFingerprint && Array.isArray(runScenes)
    && evidence.scenesFingerprint !== currentFingerprint) {
    return {
      verdict: 'unmeasured', blocks: [],
      warns: ['Visual measurements stale: scenes changed since the evidence was measured — treated as unmeasured, not trusted.'],
      audit: null,
      disclosure: 'Visual evidence stale (scene plan changed since measurement); unmeasured, disclosed. Human approval required, auto-publish OFF.',
    };
  }
  const audit = auditVisualMeasurements({
    ...(evidence.subjectBox ? { subjectBox: evidence.subjectBox } : {}),
    ...(evidence.canvasAspect ? { canvasAspect: evidence.canvasAspect } : {}),
    ...(evidence.meanColour ? { meanColour: evidence.meanColour } : {}),
    ...(evidence.typeBasePx ? { typeBasePx: evidence.typeBasePx } : {}),
    ...(evidence.layoutRects ? { layoutRects: evidence.layoutRects } : {}),
    ...(evidence.captionBand ? { captionBand: evidence.captionBand } : {}),
  });
  const warns = [...audit.warns];
  if (evidence.unmeasured.length) {
    warns.push(`Visual measurements partially unmeasured: ${evidence.unmeasured.join(', ')} not recorded — those checks did not run, not a pass.`);
  }
  const verdict = audit.blocks.length
    ? 'block'
    : evidence.unmeasured.length === 5
      ? 'unmeasured'
      : warns.length
        ? 'warn'
        : 'pass';
  return {
    verdict,
    blocks: audit.blocks,
    warns,
    audit,
    disclosure: `${evidence.disclosure} Recomputed audit verdict: ${verdict.toUpperCase()}.`,
  };
}

/** Throwing-getter evidence/scenes block fail-closed, never crash. */
export function auditVisualEvidence(
  rawEvidence: VisualMeasurementEvidence | null | undefined,
  runScenes?: readonly { sceneNumber?: number; durationSec?: number; onScreenCaption?: string; transitionIn?: string }[] | null,
): VisualEvidenceAudit {
  try {
    return auditVisualEvidenceInner(rawEvidence, runScenes);
  } catch {
    return {
      verdict: 'block',
      blocks: ['Visual evidence unreadable (corrupt/getter input) — blocked, not audited as measured.'],
      warns: [],
      audit: null,
      disclosure: 'Visual evidence unreadable; blocked fail-closed. Human approval required, auto-publish OFF.',
    };
  }
}
