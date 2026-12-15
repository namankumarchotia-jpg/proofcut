/**
 * Distillation — turn many analysed videos into data-backed editing rules.
 *
 * ProofCut learns editing by watching real videos (Learn from Video, Round 16):
 * Gemini analyses one video and returns a LearnedEditingStyle with 13
 * measurable pattern fields (see videoLearning.ts). This module does the
 * next step: it takes many such styles, all from one source and category,
 * and aggregates them into averages, most-common values and distributions.
 * Aggregates only become Knowledge Book entries when enough videos back
 * them (see MIN_VIDEOS_FOR_RULE). Nothing here invents a number: every
 * figure comes from the styles passed in, and every entry cites its source
 * and video count.
 *
 * No model is trained here and no Gemini call is made here. Analysis stays
 * in server/videoLearning.ts (analyzeVideoWithGemini); batch running stays
 * in server/distillation.ts. This file is pure: same input, same output,
 * no file or network access, so it is easy to test.
 */
import { isLearnedEditingStyle, type LearnedEditingStyle } from './videoLearning';
import {
  ownerClaimLabelUnsafe, ownerDigitPhoneHit,
} from './ownerTextFold';

export type { LearnedEditingStyle } from './videoLearning';

/** Minimum number of analysed videos before an aggregate may become a rule. */
export const MIN_VIDEOS_FOR_RULE = 3;

/** Where a profile came from. Free text, but keep it short and stable, e.g. 'youtube', 'ave', 'autoshot', 'clipshots', 'openve-3m'. */
export type DistillationSource = string;

/** One counted value, e.g. { value: 'hard cut', count: 7 }. */
export interface CountedValue {
  value: string;
  count: number;
}

export interface MeanMedian {
  mean: number;
  median: number;
}

/**
 * Aggregate of every valid style in one source + category group.
 * `n` is the count of VALID styles only; invalid entries are counted
 * separately in `invalidSkipped` and never contribute to any figure.
 */
export interface CategoryAggregate {
  source: string;
  category: string;
  /** Number of valid styles aggregated. */
  n: number;
  /** Entries that failed isLearnedEditingStyle and were skipped. */
  invalidSkipped: number;
  models: string[];
  analyzedAtRange: { earliest: string; latest: string } | null;
  avgShotLengthSec: MeanMedian;
  cutsPerMinute: MeanMedian;
  pacing: { slow: number; medium: number; fast: number };
  transitions: CountedValue[];
  captionStyles: CountedValue[];
  captionAnimations: CountedValue[];
  effects: CountedValue[];
  musicSync: { 'on-beat': number; 'off-beat': number };
  colorLooks: CountedValue[];
  hookStyles: CountedValue[];
  structure: {
    /** Most common full beat sequence, e.g. 'hook > problem > proof > payoff'. */
    mostCommonSequence: CountedValue[];
    /** Most common opening beat, e.g. 'hook'. */
    mostCommonFirstBeat: CountedValue[];
  };
  strengths: CountedValue[];
  replicate: CountedValue[];
}

/**
 * One data-backed Knowledge Book entry produced from an aggregate.
 * This is a repo-neutral shape: the exact Knowledge Book entry type lives
 * in src/data/knowledgeBook, which is NOT in the video-learning pack, so
 * the mapping onto it is documented in INTEGRATION.md and must be verified
 * against the repo before wiring it in. Do not guess that schema here.
 */
export interface DistilledKnowledgeBookEntry {
  id: string;
  title: string;
  body: string;
  source: string;
  category: string;
  /** Number of videos this entry is based on. Always >= MIN_VIDEOS_FOR_RULE. */
  videoCount: number;
  models: string[];
  createdAt: string;
}

/** One video listed in a knowledge-base manifest. */
export interface ManifestVideo {
  id: string;
  sourceLabel: string;
  sourceUrl?: string;
  category: string;
  source: string;
  /** Path of the profile file, relative to the knowledge-base root. */
  profilePath: string;
  model: string;
  analyzedAt: string;
}

/** One failed analysis, recorded plainly so a re-run can retry it. */
export interface ManifestFailure {
  sourceLabel: string;
  sourceUrl?: string;
  error: string;
  at: string;
}

/** Manifest for one source + category group. See KNOWLEDGE_BASE.md. */
export interface KnowledgeBaseManifest {
  version: 1;
  source: string;
  category: string;
  videoCount: number;
  models: string[];
  updatedAt: string;
  videos: ManifestVideo[];
  failures: ManifestFailure[];
}

/** One entry in a distillation run log (one JSON object per line). */
export interface DistillRunLogLine {
  at: string;
  sourceLabel: string;
  sourceUrl?: string;
  category: string;
  source: string;
  status: 'analysed' | 'skipped-already-done' | 'failed';
  profilePath?: string;
  error?: string;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

// Batch 36 (owner fix 3): labels/patterns/model text reach prompt
// blocks and Knowledge Book bodies, so every such string is flattened
// to one bounded line first — a newline in a source, category, model
// or pattern value must never become a new prompt instruction.
const INVISIBLE_OR_CONTROL =
  /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufe00-\ufe0f\ufeff\uffa0]/g;
/* Batch 70 owner fix 2: sensitive identifiers (phone/email/
 * credential), guarantee/clearance claims and prompt injection
 * are withheld (empty), never echoed into prompt blocks, entry
 * bodies, citations or manifests. A bare licence label (e.g.
 * CC BY-NC) is data, not a clearance claim, and stays verbatim.
 * Digit runs fold non-ASCII digits and ignore ISO dates. */
const DISTILLATION_INJECTION =
  /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
const DISTILLATION_GUARANTEE = /\bguarantee[ds]?\b|\bguaranteeing\b/i;
const DISTILLATION_CLEARANCE =
  /\b(all rights cleared|rights cleared|cleared for (commercial|use)|fully cleared|licen[cs]e cleared|clearance granted|commercial use allowed)\b/i;
export function distillationTextUnsafe(text: unknown): boolean {
  if (typeof text !== 'string') return true;
  // Batch 115 owner fix 2 (batch114 hunt): belt the older screen
  // with the ownerTextFold screen — secret/token label+code
  // incl. squashed/leet forms (secret_hunter2, s3cret,
  // tokenabc123), guarantee inflections, leet clearance
  // (cl34red), disregard/forget/override injection, spelled
  // and digit-script phone — so such source/category/model/
  // pattern text is withheld in sanitize/citation/prompt-block/
  // entries and never slugged into a profile filename. Bare
  // secret/token noun prose and a clean CC-BY 4.0 label stay
  // verbatim data, never cleared.
  if (ownerClaimLabelUnsafe(text) || ownerDigitPhoneHit(text)) return true;
  if (DISTILLATION_INJECTION.test(text)
    || DISTILLATION_GUARANTEE.test(text)
    || DISTILLATION_CLEARANCE.test(text)) return true;
  const folded = text
    .replace(/\p{Nd}/gu, '0')
    .replace(/\d{4}-\d{2}-\d{2}([ T]\d{2}:\d{2}(:\d{2})?)?/g, ' ');
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\d[\d .-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || /\b(otp|cvv|password|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(folded);
}
export function sanitizeDistillationText(value: unknown, maxLength = 120): string {
  if (typeof value !== 'string') return '';
  // Bounded length: NaN reads as the default, Infinity clamps to
  // the cap, non-positive yields empty (as slice did before).
  const cap = Number.isNaN(maxLength) ? 120
    : Math.min(2000, Math.max(0, Math.floor(maxLength)));
  const flattened = value
    .replace(INVISIBLE_OR_CONTROL, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  // Screen the whole flattened text before slicing, so an unsafe
  // tail beyond the cap still withholds the value.
  if (!flattened || distillationTextUnsafe(flattened)) return '';
  return flattened.slice(0, cap).trim();
}

/** Strict ISO timestamp (real calendar date) inside a plausible
 * clock — 2020 to now plus small skew (batch115, batch114 hunt:
 * forged 2999/pre-2020 analyzedAt aggregated and minted rules).
 * Garbage/forged stamps never sort as latest or mint. */
export function isValidAnalyzedAt(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/.exec(value);
  if (!m || !Number.isFinite(Date.parse(value))) return false;
  const [, y, mo, d, h, mi, sec] = m;
  const dt = new Date(Date.UTC(+y, +mo - 1, +d));
  if (!(
    dt.getUTCFullYear() === +y && dt.getUTCMonth() === +mo - 1 && dt.getUTCDate() === +d &&
    +h <= 23 && +mi <= 59 && (sec === undefined || +sec <= 59)
  )) return false;
  const parsed = Date.parse(value);
  return parsed >= Date.UTC(2020, 0, 1)
    && parsed <= Date.now() + 5 * 60_000;
}

function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

function meanMedian(values: number[]): MeanMedian {
  return { mean: round1(mean(values)), median: round1(median(values)) };
}

/**
 * Counts values, ignoring empty strings. Grouping is case-insensitive and
 * ignores extra whitespace, so 'Hard Cut' and 'hard cut' count together;
 * the displayed value is the lower-cased, trimmed form. Sorted by count
 * (highest first), then alphabetically, so results are deterministic.
 */
export function countValues(values: string[], topN = 5): CountedValue[] {
  // Batch 70: null/corrupt lists fail closed, input and topN are
  // bounded, unsafe values are dropped by the sanitiser.
  if (!Array.isArray(values)) return [];
  const limit = Number.isNaN(topN) ? 5
    : Math.min(50, Math.max(0, Math.floor(topN)));
  const counts = new Map<string, number>();
  let boundedValues: string[];
  try {
    boundedValues = values.slice(0, 5000);
  } catch {
    return [];
  }
  for (const raw of boundedValues) {
    // Sanitised before counting so a pattern value can never carry a
    // newline / invisible control into a prompt block or entry body.
    const value = sanitizeDistillationText(raw).toLowerCase();
    if (!value) continue;
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count || (a.value < b.value ? -1 : a.value > b.value ? 1 : 0))
    .slice(0, limit);
}

function isSafePathSegment(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z0-9][a-z0-9-]*$/.test(value);
}

/**
 * Aggregates a list of styles from one source + category. Invalid entries
 * (anything failing isLearnedEditingStyle, including nulls) are skipped
 * and counted, never averaged in. An empty or fully-invalid list returns
 * an aggregate with n = 0 and zeroed figures, not an error — the caller
 * decides what n = 0 means via insufficientDataReason().
 */
export function aggregateStyles(
  styles: unknown[],
  opts: { source: string; category: string }
): CategoryAggregate {
  // Batch 115: getter-safe opts/styles snapshot — a throwing
  // getter fails closed generic (unknown/uncategorised, style
  // skipped), never echoing.
  let optSource: unknown;
  let optCategory: unknown;
  try {
    optSource = opts?.source;
    optCategory = opts?.category;
  } catch {
    optSource = undefined;
    optCategory = undefined;
  }
  const source = sanitizeDistillationText(optSource, 80) || 'unknown';
  const category = sanitizeDistillationText(optCategory, 80) || 'uncategorised';
  const valid: LearnedEditingStyle[] = [];
  let invalidSkipped = 0;
  // Batch 36: n counts DISTINCT videos. The same style id repeated,
  // or the same source video (YouTube id / normalised URL) filed
  // under several ids, counts once — one video x3 must never reach
  // MIN_VIDEOS_FOR_RULE and mint a rule. Duplicates and styles with
  // a garbage analyzedAt are skipped and counted in invalidSkipped.
  const seenIds = new Set<string>();
  const seenVideos = new Set<string>();
  // Batch 70: bounded input; excess entries are disclosed as
  // skipped, never silently aggregated. Source/category/model and
  // pattern text pass the sanitiser, so phone/guarantee labels
  // read as unknown/uncategorised or drop out.
  let boundedStyles: unknown[] = [];
  try {
    boundedStyles = Array.isArray(styles) ? styles.slice(0, 1000) : [];
    if (Array.isArray(styles) && styles.length > boundedStyles.length) {
      invalidSkipped += styles.length - boundedStyles.length;
    }
  } catch {
    boundedStyles = [];
    invalidSkipped += 1;
  }
  for (const rawStyle of boundedStyles) {
    let s: LearnedEditingStyle;
    try {
      if (!isLearnedEditingStyle(rawStyle)
        || !isValidAnalyzedAt(rawStyle.analyzedAt)) {
        invalidSkipped += 1;
        continue;
      }
      // Plain snapshot: later reads never re-enter getters.
      s = {
        id: rawStyle.id,
        sourceLabel: rawStyle.sourceLabel,
        sourceUrl: rawStyle.sourceUrl,
        analyzedAt: rawStyle.analyzedAt,
        model: rawStyle.model,
        patterns: {
          ...rawStyle.patterns,
          transitions: [...rawStyle.patterns.transitions],
          effects: [...rawStyle.patterns.effects],
          structure: [...rawStyle.patterns.structure],
          strengths: [...rawStyle.patterns.strengths],
          replicate: [...rawStyle.patterns.replicate],
        },
      };
    } catch {
      invalidSkipped += 1;
      continue;
    }
    const idKey = s.id.trim();
    const videoKey = videoIdentityKey(s.sourceUrl, idKey);
    if (seenIds.has(idKey) || seenVideos.has(videoKey)) {
      invalidSkipped += 1;
      continue;
    }
    seenIds.add(idKey);
    seenVideos.add(videoKey);
    valid.push(s);
  }
  const n = valid.length;
  const models = [
    ...new Set(valid.map((s) => sanitizeDistillationText(s.model, 80)).filter(Boolean)),
  ].sort().slice(0, 10);
  const dates = valid.map((s) => s.analyzedAt).sort();
  const shotLengths = valid.map((s) => s.patterns.avgShotLengthSec);
  const cuts = valid.map((s) => s.patterns.cutsPerMinute);
  const pacing = { slow: 0, medium: 0, fast: 0 };
  for (const s of valid) pacing[s.patterns.pacing] += 1;
  const musicSync = { 'on-beat': 0, 'off-beat': 0 };
  for (const s of valid) musicSync[s.patterns.musicSync] += 1;
  return {
    source,
    category,
    n,
    invalidSkipped,
    models,
    analyzedAtRange:
      dates.length > 0 ? { earliest: dates[0], latest: dates[dates.length - 1] } : null,
    avgShotLengthSec: meanMedian(shotLengths),
    cutsPerMinute: meanMedian(cuts),
    pacing,
    transitions: countValues(valid.flatMap((s) => s.patterns.transitions)),
    captionStyles: countValues(valid.map((s) => s.patterns.captionStyle)),
    captionAnimations: countValues(valid.map((s) => s.patterns.captionAnimation)),
    effects: countValues(valid.flatMap((s) => s.patterns.effects)),
    musicSync,
    colorLooks: countValues(valid.map((s) => s.patterns.colorLook)),
    hookStyles: countValues(valid.map((s) => s.patterns.hookStyle)),
    structure: {
      mostCommonSequence: countValues(
        valid.map((s) => s.patterns.structure.map((b) => sanitizeDistillationText(b, 60)).filter(Boolean).join(' > ')),
        3
      ),
      mostCommonFirstBeat: countValues(
        valid.map((s) => s.patterns.structure[0] ?? ''),
        3
      ),
    },
    strengths: countValues(valid.flatMap((s) => s.patterns.strengths)),
    replicate: countValues(valid.flatMap((s) => s.patterns.replicate)),
  };
}

/** Valid analysed-video count, or null when corrupt/unmeasured. */
function validVideoCount(value: unknown): number | null {
  return Number.isInteger(value) && (value as number) >= 0
    && (value as number) <= 100_000 ? (value as number) : null;
}
function boundedModels(models: unknown): string[] {
  return (Array.isArray(models) ? models.slice(0, 10) : [])
    .map((m) => sanitizeDistillationText(m, 80))
    .filter(Boolean);
}

/**
 * Batch 115: getter-safe plain snapshot of an aggregate. Every
 * field the citation/entry/prompt builders read is copied once
 * inside a try; a throwing getter (or corrupt shape) returns
 * null so callers fail closed generic — withheld/unmeasured,
 * never echoing the getter's error. Counted lists are bounded.
 */
function snapshotAggregate(aggregate: unknown): CategoryAggregate | null {
  try {
    if (!aggregate || typeof aggregate !== 'object') return null;
    const a = aggregate as Record<string, unknown>;
    const counted = (list: unknown): CountedValue[] =>
      (Array.isArray(list) ? list.slice(0, 50) : []).map((c) => {
        const item = c && typeof c === 'object'
          ? c as Record<string, unknown> : null;
        return {
          value: item?.value as string,
          count: item?.count as number,
        };
      });
    const pair = (v: unknown): MeanMedian => {
      const o = v && typeof v === 'object'
        ? v as Record<string, unknown> : null;
      return {
        mean: o?.mean as number, median: o?.median as number,
      };
    };
    const pacing = a.pacing && typeof a.pacing === 'object'
      ? a.pacing as Record<string, unknown> : null;
    const musicSync = a.musicSync && typeof a.musicSync === 'object'
      ? a.musicSync as Record<string, unknown> : null;
    const structure = a.structure && typeof a.structure === 'object'
      ? a.structure as Record<string, unknown> : null;
    return {
      source: a.source as string,
      category: a.category as string,
      n: a.n as number,
      invalidSkipped: a.invalidSkipped as number,
      models: Array.isArray(a.models)
        ? a.models.slice(0, 10) as string[] : a.models as string[],
      analyzedAtRange: a.analyzedAtRange as CategoryAggregate['analyzedAtRange'],
      avgShotLengthSec: pair(a.avgShotLengthSec),
      cutsPerMinute: pair(a.cutsPerMinute),
      pacing: {
        slow: pacing?.slow as number,
        medium: pacing?.medium as number,
        fast: pacing?.fast as number,
      },
      transitions: counted(a.transitions),
      captionStyles: counted(a.captionStyles),
      captionAnimations: counted(a.captionAnimations),
      effects: counted(a.effects),
      musicSync: {
        'on-beat': musicSync?.['on-beat'] as number,
        'off-beat': musicSync?.['off-beat'] as number,
      },
      colorLooks: counted(a.colorLooks),
      hookStyles: counted(a.hookStyles),
      structure: {
        mostCommonSequence: counted(structure?.mostCommonSequence),
        mostCommonFirstBeat: counted(structure?.mostCommonFirstBeat),
      },
      strengths: counted(a.strengths),
      replicate: counted(a.replicate),
    };
  } catch {
    return null;
  }
}

/** Citation string every data-backed entry must carry. */
export function formatCitation(aggregate: CategoryAggregate): string {
  // Batch 70: null/corrupt aggregate and phone/guarantee source,
  // category or models never echo; corrupt n reads unmeasured,
  // never n=NaN. Clean citations render exactly as before.
  const agg = snapshotAggregate(aggregate);
  const models = boundedModels(agg?.models).join(', ') || 'unknown model';
  const source = sanitizeDistillationText(agg?.source, 80) || 'unknown';
  const category = sanitizeDistillationText(agg?.category, 80) || 'uncategorised';
  const n = validVideoCount(agg?.n);
  return `Source: ${source} (${category}), n=${n ?? 'unmeasured'} videos analysed, ${models}.`;
}

/**
 * Why this aggregate cannot become Knowledge Book entries yet, or null
 * when it can. The only gate is MIN_VIDEOS_FOR_RULE: below it, the data
 * is reported as insufficient, never padded out into a rule.
 */
export function insufficientDataReason(aggregate: CategoryAggregate): string | null {
  // Batch 115: snapshot first — a throwing getter reads
  // unmeasured generic, never echoing, and mints no rule.
  const snap = snapshotAggregate(aggregate);
  const source = sanitizeDistillationText(snap?.source, 80) || 'unknown';
  const category = sanitizeDistillationText(snap?.category, 80) || 'uncategorised';
  const n = validVideoCount(snap?.n);
  if (!snap || n === null || n < MIN_VIDEOS_FOR_RULE) {
    // Batch 70: corrupt n (NaN/negative/fraction/huge) reads
    // unmeasured, never echoed; phone source/category withheld
    // by the sanitiser above.
    return n === null
      ? `Insufficient data: video count unmeasured for ${source} / ${category}; at least ${MIN_VIDEOS_FOR_RULE} are needed before a rule is written.`
      : `Insufficient data: ${n} video(s) analysed for ${source} / ${category}; at least ${MIN_VIDEOS_FOR_RULE} are needed before a rule is written.`;
  }
  const figures = [
    snap.avgShotLengthSec?.mean, snap.avgShotLengthSec?.median,
    snap.cutsPerMinute?.mean, snap.cutsPerMinute?.median,
    snap.pacing?.slow, snap.pacing?.medium, snap.pacing?.fast,
    snap.musicSync?.['on-beat'], snap.musicSync?.['off-beat'],
  ];
  if (figures.some((v) => typeof v !== 'number' || !Number.isFinite(v) || v < 0)) {
    return `Corrupt aggregate figures for ${source} / ${category}; no rule is written from unmeasured numbers.`;
  }
  return null;
}

function topNames(list: CountedValue[]): string {
  const names = (Array.isArray(list) ? list : [])
    .map((c) => sanitizeDistillationText(c?.value))
    .filter(Boolean);
  return names.length > 0 ? names.join(', ') : 'none noted';
}

/**
 * Builds data-backed Knowledge Book entries from an aggregate. Returns an
 * empty list when n < MIN_VIDEOS_FOR_RULE — the caller should surface
 * insufficientDataReason() instead of inventing a rule. Every entry body
 * ends with the source + video count citation, so a rule can always be
 * traced back to the videos behind it.
 */
export function generateKnowledgeBookEntries(
  aggregateInput: CategoryAggregate
): DistilledKnowledgeBookEntry[] {
  // Batch 115: getter-safe snapshot; corrupt/getter aggregate
  // mints no entries, never echoing.
  const aggregate = snapshotAggregate(aggregateInput);
  if (!aggregate || insufficientDataReason(aggregate) !== null) return [];
  const citation = formatCitation(aggregate);
  const createdAt = new Date().toISOString();
  const source = sanitizeDistillationText(aggregate.source, 80) || 'unknown';
  const category = sanitizeDistillationText(aggregate.category, 80) || 'uncategorised';
  const slug =
    `${source}-${category}`.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') ||
    'unknown-uncategorised';
  const base = {
    source,
    category,
    videoCount: aggregate.n,
    models: boundedModels(aggregate.models),
    createdAt,
  };
  return [
    {
      ...base,
      id: `distilled-${slug}-pacing`,
      title: `${category} reels: pacing (${source}, n=${aggregate.n})`,
      body:
        `Across ${aggregate.n} ${category} reels from ${source}, ` +
        `shots average ${aggregate.avgShotLengthSec.mean}s (median ${aggregate.avgShotLengthSec.median}s) ` +
        `with ${aggregate.cutsPerMinute.mean} cuts per minute (median ${aggregate.cutsPerMinute.median}). ` +
        `Pacing split: ${aggregate.pacing.fast} fast, ${aggregate.pacing.medium} medium, ${aggregate.pacing.slow} slow. ` +
        `Music sync: ${aggregate.musicSync['on-beat']} on-beat, ${aggregate.musicSync['off-beat']} off-beat. ${citation}`,
    },
    {
      ...base,
      id: `distilled-${slug}-craft`,
      title: `${category} reels: transitions, captions and colour (${source}, n=${aggregate.n})`,
      body:
        `Most common transitions: ${topNames(aggregate.transitions)}. ` +
        `Most common caption styles: ${topNames(aggregate.captionStyles)}. ` +
        `Most common caption motion: ${topNames(aggregate.captionAnimations)}. ` +
        `Most common colour looks: ${topNames(aggregate.colorLooks)}. ${citation}`,
    },
    {
      ...base,
      id: `distilled-${slug}-structure`,
      title: `${category} reels: structure (${source}, n=${aggregate.n})`,
      body:
        `Most common structure: ${topNames(aggregate.structure.mostCommonSequence) || 'none noted'}. ` +
        `Most common opening beat: ${topNames(aggregate.structure.mostCommonFirstBeat)}. ` +
        `Most common effects: ${topNames(aggregate.effects)}. ${citation}`,
    },
  ];
}

/**
 * Short prompt block for the Stage 2 reel prompt, built from an aggregate
 * rather than a single learned style. It sits beside the existing
 * buildLearnedStylePromptBlock output (see INTEGRATION.md). Returns an
 * empty string when n < MIN_VIDEOS_FOR_RULE, so weak data never reaches
 * the prompt as if it were a rule.
 */
export function buildAggregatePromptBlock(aggregateInput: CategoryAggregate): string {
  const aggregate = snapshotAggregate(aggregateInput);
  if (!aggregate || insufficientDataReason(aggregate) !== null) return '';
  const source = sanitizeDistillationText(aggregate.source, 80) || 'unknown';
  const category = sanitizeDistillationText(aggregate.category, 80) || 'uncategorised';
  const models = boundedModels(aggregate.models).join(', ') || 'unknown model';
  return [
    `DISTILLED PATTERNS (${source} / ${category} — ${aggregate.n} videos analysed, ${models}):`,
    `- Pacing: ~${aggregate.avgShotLengthSec.mean}s per shot on average (median ${aggregate.avgShotLengthSec.median}s), ${aggregate.cutsPerMinute.mean} cuts/min.`,
    `- Transitions: ${topNames(aggregate.transitions)}.`,
    `- Captions: ${topNames(aggregate.captionStyles)} (${topNames(aggregate.captionAnimations)}).`,
    `- Music sync: ${aggregate.musicSync['on-beat']} on-beat, ${aggregate.musicSync['off-beat']} off-beat. Colour: ${topNames(aggregate.colorLooks)}.`,
    `- Structure: ${topNames(aggregate.structure.mostCommonSequence) || 'none noted'}.`,
  ].join('\n');
}

// ── Knowledge-base file layout (pure helpers; file IO lives in server/distillation.ts) ──

/**
 * YouTube video id from a watch, youtu.be, Shorts, embed or live URL, or
 * null when it is not one. Shorts URLs matter here: the 10 starter videos
 * are Shorts, and their id lives in the path, not in a `v` parameter.
 * Note this only extracts the id for file naming — it does NOT make a
 * Shorts URL pass the pack's isYouTubeUrl check (see BUILD_NOTE.md).
 */
const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);
const YOUTUBE_SHORT_HOSTS = new Set(['youtu.be', 'www.youtu.be']);
const VIDEO_ID = /^[A-Za-z0-9_-]{1,64}$/;

export function videoIdFromUrl(url: string): string | null {
  const trimmed = typeof url === 'string' ? url.trim() : '';
  if (!trimmed) return null;
  // Reject traversal spellings in the raw string: the URL parser
  // normalises youtu.be/../../etc to /etc before we could see them.
  if (/\.\.|%2e|\\/i.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    // Exact host allow-list: evil-youtube.com and youtube.com.evil.com
    // are not YouTube, and a credentialed URL is never trusted here.
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (parsed.username || parsed.password) return null;
    const host = parsed.hostname.toLowerCase();
    const segments = parsed.pathname.split('/').filter(Boolean);
    if (YOUTUBE_SHORT_HOSTS.has(host)) {
      // youtu.be/<id> only — youtu.be/../../etc resolves to /etc and
      // must not yield a traversal-flavoured "id".
      return segments.length === 1 && VIDEO_ID.test(segments[0]) ? segments[0] : null;
    }
    if (YOUTUBE_HOSTS.has(host)) {
      if (segments.length === 1 && segments[0] === 'watch') {
        const fromParam = parsed.searchParams.get('v');
        return fromParam && VIDEO_ID.test(fromParam) ? fromParam : null;
      }
      if (
        segments.length === 2 &&
        (segments[0] === 'shorts' || segments[0] === 'embed' || segments[0] === 'live') &&
        VIDEO_ID.test(segments[1])
      ) {
        return segments[1];
      }
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Identity of the source video behind a style, for distinct-video
 * counting: the YouTube id when the URL has one, else the normalised
 * URL itself, else the style id. The same video under three ids (or
 * three URL spellings) maps to one key.
 */
export function videoIdentityKey(sourceUrl: string | undefined, fallbackId: string): string {
  // Batch 70: a phone/guarantee/injection label is never embedded
  // in the key. Unsafe or oversize identities hash to a generic
  // withheld key (same input still dedupes, nothing echoes);
  // clean keys render exactly as before, licence labels included
  // verbatim as data.
  if (typeof sourceUrl === 'string' && sourceUrl.trim()) {
    const videoId = videoIdFromUrl(sourceUrl);
    if (videoId) {
      return distillationTextUnsafe(videoId)
        ? `yt:withheld-${fnv1a64Hex(videoId)}` : `yt:${videoId}`;
    }
    const normalized = sourceUrl.trim().toLowerCase().replace(/\/+$/, '');
    if (normalized.length > 2000 || distillationTextUnsafe(normalized)
      || /[\u0000-\u0020\u007f]/.test(normalized)) {
      return `url:withheld-${fnv1a64Hex(normalized.slice(0, 4000))}`;
    }
    return `url:${normalized}`;
  }
  const fallback = typeof fallbackId === 'string' ? fallbackId.trim() : '';
  if (!fallback || fallback.length > 200 || distillationTextUnsafe(fallback)) {
    return `id:withheld-${fnv1a64Hex(fallback.slice(0, 4000))}`;
  }
  return `id:${fallbackId}`;
}

function fnv1a64Hex(text: string): string {
  let hash = 0xcbf29ce484222325n;
  for (const byte of new TextEncoder().encode(text)) {
    hash ^= BigInt(byte);
    hash = (hash * 0x100000001b3n) & 0xffffffffffffffffn;
  }
  return hash.toString(16).padStart(16, '0');
}

export function slugifyLabel(label: string): string {
  const raw = typeof label === 'string' ? label.slice(0, 4000) : '';
  // Batch 70: phone/guarantee/injection labels slug generic —
  // the digits/claim never land in a filename. The hash suffix
  // keeps distinct withheld labels in distinct files.
  if (raw && distillationTextUnsafe(raw)) {
    return `video-withheld-${fnv1a64Hex(raw)}`;
  }
  const slug = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  // Batch 36: a label whose letters are non-ASCII (e.g. Hindi) used
  // to slug to the shared stem "video", so distinct labels overwrote
  // each other's profile file. Keep the ASCII slug, but suffix a
  // deterministic hash of the full label whenever non-ASCII letters
  // were dropped or the slug had to be truncated. Pure-ASCII labels
  // slug exactly as before.
  const droppedNonAsciiLetters = /[^\x00-\x7f]/.test(raw) && /\p{L}/u.test(raw.replace(/[\x00-\x7f]/g, ''));
  if (slug.length > 80) return `${slug.slice(0, 80).replace(/-+$/, '')}-${fnv1a64Hex(raw)}`;
  if (droppedNonAsciiLetters) return `${slug || 'video'}-${fnv1a64Hex(raw)}`;
  return slug || 'video';
}

/**
 * Profile file name for a video: the YouTube video id when the source URL
 * has one, otherwise a slug of the source label. Never includes the source
 * label verbatim, so odd characters cannot break the path.
 */
export function profileFileNameFor(sourceUrl: string | undefined, sourceLabel: string): string {
  const videoId = typeof sourceUrl === 'string' && sourceUrl
    ? videoIdFromUrl(sourceUrl) : null;
  // Batch 70: a phone/guarantee-shaped video id never becomes a
  // filename; it hashes generic like an unsafe label.
  const stem = videoId
    ? (distillationTextUnsafe(videoId)
      ? `video-withheld-${fnv1a64Hex(videoId)}` : videoId)
    : slugifyLabel(sourceLabel);
  return `${stem}.profile.json`;
}

/** Profile file name for a style (same rule as profileFileNameFor). */
export function profileFileName(style: LearnedEditingStyle): string {
  try {
    return profileFileNameFor(style.sourceUrl, style.sourceLabel);
  } catch {
    // Getter/corrupt style: generic withheld filename, no echo.
    return 'video-withheld.profile.json';
  }
}

/** Relative profile path inside the knowledge base: knowledge-base/<source>/<category>/<file>. */
export function profileRelativePath(style: LearnedEditingStyle, source: string, category: string): string {
  if (!isSafePathSegment(source) || !isSafePathSegment(category)) {
    throw new Error(
      'Source and category must be lowercase letters, digits or hyphens (e.g. "youtube", "finance").'
    );
  }
  return `${source}/${category}/${profileFileName(style)}`;
}

export function createEmptyManifest(source: string, category: string): KnowledgeBaseManifest {
  if (!isSafePathSegment(source) || !isSafePathSegment(category)) {
    throw new Error(
      'Source and category must be lowercase letters, digits or hyphens (e.g. "youtube", "finance").'
    );
  }
  return {
    version: 1,
    source,
    category,
    videoCount: 0,
    models: [],
    updatedAt: new Date().toISOString(),
    videos: [],
    failures: [],
  };
}

function refreshManifestCounts(manifest: KnowledgeBaseManifest): void {
  manifest.videoCount = manifest.videos.length;
  manifest.models = [...new Set(manifest.videos.map((v) => v.model))].sort();
  manifest.updatedAt = new Date().toISOString();
}

/**
 * Adds (or replaces, by style id) a profile in the manifest. Returns the
 * manifest entry. Throws when the source or category is not a safe path
 * segment — a bad segment must fail loudly, not write outside the folder.
 */
export function addProfileToManifest(
  manifest: KnowledgeBaseManifest,
  style: LearnedEditingStyle,
  source: string,
  category: string
): ManifestVideo {
  if (!isSafePathSegment(source) || !isSafePathSegment(category)) {
    throw new Error(
      'Source and category must be lowercase letters, digits or hyphens (e.g. "youtube", "finance").'
    );
  }
  let entry: ManifestVideo;
  try {
    if (!isLearnedEditingStyle(style) || !isValidAnalyzedAt(style.analyzedAt)) {
      throw new Error('Cannot add an invalid style profile to the manifest.');
    }
    entry = {
      id: style.id,
      sourceLabel: style.sourceLabel,
      sourceUrl: style.sourceUrl,
      category,
      source,
      profilePath: profileRelativePath(style, source, category),
      model: style.model,
      analyzedAt: style.analyzedAt,
    };
  } catch (e) {
    // Getter/corrupt style fails with the generic message only.
    if (e instanceof Error
      && e.message === 'Cannot add an invalid style profile to the manifest.') {
      throw e;
    }
    throw new Error('Cannot add an invalid style profile to the manifest.');
  }
  // Replace by id, by source-video identity, or by profile path:
  // the same video filed under a second id must not become a second
  // manifest entry (it would inflate the distinct-video count).
  const entryKey = videoIdentityKey(entry.sourceUrl, entry.id);
  manifest.videos = manifest.videos.filter(
    (v) =>
      v.id !== entry.id &&
      v.profilePath !== entry.profilePath &&
      videoIdentityKey(v.sourceUrl, v.id) !== entryKey
  );
  manifest.videos.push(entry);
  manifest.videos.sort((a, b) => (a.analyzedAt < b.analyzedAt ? -1 : 1));
  refreshManifestCounts(manifest);
  return entry;
}

/** Records a failed analysis in the manifest, so a later run can retry it. */
export function addFailureToManifest(
  manifest: KnowledgeBaseManifest,
  entry: { sourceLabel: string; sourceUrl?: string },
  error: string
): ManifestFailure {
  // Batch 70: phone/guarantee/injection label, url or error is
  // withheld generic (never persisted), fields are bounded and
  // flattened so the manifest stays parseable, and a null/corrupt
  // manifest fails closed — the sanitised failure is returned
  // unrecorded instead of throwing. Clean failures record
  // exactly as before.
  let entryLabel: unknown;
  let entryUrl: unknown;
  try {
    const e = entry && typeof entry === 'object' ? entry : null;
    entryLabel = e?.sourceLabel;
    entryUrl = e?.sourceUrl;
  } catch {
    entryLabel = undefined;
    entryUrl = undefined;
  }
  const rawUrl = typeof entryUrl === 'string' ? entryUrl.trim() : '';
  const safeUrl = rawUrl && rawUrl.length <= 2000
    && !/[\u0000-\u0020\u007f]/.test(rawUrl)
    && !distillationTextUnsafe(rawUrl)
    ? rawUrl : undefined;
  const failure: ManifestFailure = {
    sourceLabel: sanitizeDistillationText(entryLabel, 500)
      || 'withheld (sensitive/corrupt label)',
    sourceUrl: safeUrl,
    error: sanitizeDistillationText(error, 500)
      || (typeof error === 'string' && error.trim()
        ? 'error withheld (sensitive/corrupt text)' : 'Unknown error'),
    at: new Date().toISOString(),
  };
  try {
    if (manifest && typeof manifest === 'object'
      && Array.isArray(manifest.failures)) {
      manifest.failures.push(failure);
      manifest.updatedAt = new Date().toISOString();
    }
  } catch {
    // Getter/corrupt manifest: failure returned unrecorded.
  }
  return failure;
}

/** Serialises a manifest for disk. Throws on an invalid manifest shape. */
export function manifestToJson(manifest: KnowledgeBaseManifest): string {
  if (
    typeof manifest !== 'object' ||
    manifest === null ||
    manifest.version !== 1 ||
    !Array.isArray(manifest.videos) ||
    !Array.isArray(manifest.failures)
  ) {
    throw new Error('Cannot serialise an invalid knowledge-base manifest.');
  }
  const text = JSON.stringify(manifest, null, 2) + '\n';
  // Never write a manifest parseManifest would reject (forged counts,
  // duplicate ids, traversal profilePaths).
  parseManifest(text);
  return text;
}

function manifestError(detail: string): Error {
  return new Error(`Knowledge-base manifest is invalid: ${detail}`);
}

function isCleanManifestString(value: unknown, maxLength = 500): value is string {
  return (
    typeof value === 'string' &&
    value.trim().length > 0 &&
    value.length <= maxLength &&
    !/[\u0000-\u001f\u007f]/.test(value)
  );
}

/**
 * Parses manifest JSON back into a manifest. Throws a clear error on
 * bad input — never returns a half-filled or forged manifest:
 * videoCount/models must match the videos listed, ids, profilePaths
 * and source videos must be unique, and every profilePath must stay
 * inside <source>/<category>/ (the legacy knowledge-base/ prefix on
 * older manifests is still accepted).
 */
export function parseManifest(text: string): KnowledgeBaseManifest {
  if (typeof text !== 'string' || !text.trim()) {
    throw new Error('Knowledge-base manifest is empty.');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Knowledge-base manifest is not valid JSON.');
  }
  if (
    typeof parsed !== 'object' ||
    parsed === null ||
    Array.isArray(parsed) ||
    (parsed as Record<string, unknown>).version !== 1 ||
    !Array.isArray((parsed as Record<string, unknown>).videos) ||
    !Array.isArray((parsed as Record<string, unknown>).failures)
  ) {
    throw new Error('Knowledge-base manifest has an invalid shape (expected version 1 with videos and failures lists).');
  }
  const m = parsed as Record<string, unknown>;
  if (!isSafePathSegment(m.source as string) || !isSafePathSegment(m.category as string)) {
    throw manifestError('source and category must be lowercase path segments.');
  }
  const source = m.source as string;
  const category = m.category as string;
  if (!isValidAnalyzedAt(m.updatedAt)) {
    throw manifestError('updatedAt is not a valid ISO timestamp.');
  }
  const videos = m.videos as unknown[];
  if (!Number.isInteger(m.videoCount) || m.videoCount !== videos.length) {
    throw manifestError(`videoCount ${String(m.videoCount)} does not match ${videos.length} listed video(s).`);
  }
  const ids = new Set<string>();
  const profilePaths = new Set<string>();
  const videoKeys = new Set<string>();
  const models = new Set<string>();
  videos.forEach((raw, i) => {
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
      throw manifestError(`videos[${i}] is not an object.`);
    }
    const v = raw as Record<string, unknown>;
    if (!isCleanManifestString(v.id, 200)) throw manifestError(`videos[${i}].id is missing or corrupt.`);
    if (!isCleanManifestString(v.sourceLabel)) throw manifestError(`videos[${i}].sourceLabel is missing or corrupt.`);
    if (v.sourceUrl !== undefined && !isCleanManifestString(v.sourceUrl, 2000)) {
      throw manifestError(`videos[${i}].sourceUrl is corrupt.`);
    }
    // Older manifests omit per-video source/category; when present
    // they must agree with the manifest's own group.
    if (v.source !== undefined && v.source !== source) throw manifestError(`videos[${i}].source does not match the manifest source.`);
    if (v.category !== undefined && v.category !== category) throw manifestError(`videos[${i}].category does not match the manifest category.`);
    if (!isCleanManifestString(v.model, 120)) throw manifestError(`videos[${i}].model is missing or corrupt.`);
    if (!isValidAnalyzedAt(v.analyzedAt)) throw manifestError(`videos[${i}].analyzedAt is not a valid ISO timestamp.`);
    if (typeof v.profilePath !== 'string') throw manifestError(`videos[${i}].profilePath is missing.`);
    const profilePath = v.profilePath;
    const prefix = `${source}/${category}/`;
    const stem = profilePath.startsWith(`knowledge-base/${prefix}`)
      ? profilePath.slice(`knowledge-base/${prefix}`.length)
      : profilePath.startsWith(prefix)
        ? profilePath.slice(prefix.length)
        : null;
    if (
      stem === null ||
      !stem.endsWith('.profile.json') ||
      stem.length <= '.profile.json'.length ||
      stem.includes('/') ||
      stem.includes('\\') ||
      stem.includes('..') ||
      /[\u0000-\u001f\u007f]/.test(stem)
    ) {
      throw manifestError(`videos[${i}].profilePath escapes the knowledge-base folder (path withheld).`);
    }
    if (ids.has(v.id)) throw manifestError(`duplicate video id at videos[${i}] (id withheld).`);
    ids.add(v.id);
    if (profilePaths.has(profilePath)) throw manifestError(`duplicate profilePath at videos[${i}] (path withheld).`);
    profilePaths.add(profilePath);
    const key = videoIdentityKey(v.sourceUrl as string | undefined, v.id);
    if (videoKeys.has(key)) throw manifestError(`duplicate source video at videos[${i}] (identity withheld).`);
    videoKeys.add(key);
    models.add(v.model);
  });
  if (
    !Array.isArray(m.models) ||
    m.models.some((x) => !isCleanManifestString(x, 120)) ||
    JSON.stringify([...(m.models as string[])].sort()) !== JSON.stringify([...models].sort())
  ) {
    throw manifestError('models does not match the models of the listed videos.');
  }
  (m.failures as unknown[]).forEach((raw, i) => {
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
      throw manifestError(`failures[${i}] is not an object.`);
    }
    const f = raw as Record<string, unknown>;
    if (!isCleanManifestString(f.sourceLabel)) throw manifestError(`failures[${i}].sourceLabel is missing or corrupt.`);
    if (f.sourceUrl !== undefined && !isCleanManifestString(f.sourceUrl, 2000)) {
      throw manifestError(`failures[${i}].sourceUrl is corrupt.`);
    }
    if (typeof f.error !== 'string' || !f.error.trim() || f.error.length > 2000) {
      throw manifestError(`failures[${i}].error is missing or corrupt.`);
    }
    if (!isValidAnalyzedAt(f.at)) throw manifestError(`failures[${i}].at is not a valid ISO timestamp.`);
  });
  return parsed as KnowledgeBaseManifest;
}
