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
  const counts = new Map<string, number>();
  for (const raw of values) {
    if (typeof raw !== 'string') continue;
    const value = raw.trim().toLowerCase();
    if (!value) continue;
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count || (a.value < b.value ? -1 : a.value > b.value ? 1 : 0))
    .slice(0, topN);
}

function isSafePathSegment(value: string): boolean {
  return /^[a-z0-9][a-z0-9-]*$/.test(value);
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
  const source = (opts.source || 'unknown').trim();
  const category = (opts.category || 'uncategorised').trim();
  const valid: LearnedEditingStyle[] = [];
  let invalidSkipped = 0;
  for (const s of styles ?? []) {
    if (isLearnedEditingStyle(s)) valid.push(s);
    else invalidSkipped += 1;
  }
  const n = valid.length;
  const models = [...new Set(valid.map((s) => s.model))].sort();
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
        valid.map((s) => s.patterns.structure.join(' > ')),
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

/** Citation string every data-backed entry must carry. */
export function formatCitation(aggregate: CategoryAggregate): string {
  const models = aggregate.models.length > 0 ? aggregate.models.join(', ') : 'unknown model';
  return `Source: ${aggregate.source} (${aggregate.category}), n=${aggregate.n} videos analysed, ${models}.`;
}

/**
 * Why this aggregate cannot become Knowledge Book entries yet, or null
 * when it can. The only gate is MIN_VIDEOS_FOR_RULE: below it, the data
 * is reported as insufficient, never padded out into a rule.
 */
export function insufficientDataReason(aggregate: CategoryAggregate): string | null {
  if (aggregate.n < MIN_VIDEOS_FOR_RULE) {
    return (
      `Insufficient data: ${aggregate.n} video(s) analysed for ` +
      `${aggregate.source} / ${aggregate.category}; at least ${MIN_VIDEOS_FOR_RULE} are needed before a rule is written.`
    );
  }
  return null;
}

function topNames(list: CountedValue[]): string {
  if (list.length === 0) return 'none noted';
  return list.map((c) => c.value).join(', ');
}

/**
 * Builds data-backed Knowledge Book entries from an aggregate. Returns an
 * empty list when n < MIN_VIDEOS_FOR_RULE — the caller should surface
 * insufficientDataReason() instead of inventing a rule. Every entry body
 * ends with the source + video count citation, so a rule can always be
 * traced back to the videos behind it.
 */
export function generateKnowledgeBookEntries(
  aggregate: CategoryAggregate
): DistilledKnowledgeBookEntry[] {
  if (insufficientDataReason(aggregate) !== null) return [];
  const citation = formatCitation(aggregate);
  const createdAt = new Date().toISOString();
  const slug = `${aggregate.source}-${aggregate.category}`.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const base = {
    source: aggregate.source,
    category: aggregate.category,
    videoCount: aggregate.n,
    models: aggregate.models,
    createdAt,
  };
  return [
    {
      ...base,
      id: `distilled-${slug}-pacing`,
      title: `${aggregate.category} reels: pacing (${aggregate.source}, n=${aggregate.n})`,
      body:
        `Across ${aggregate.n} ${aggregate.category} reels from ${aggregate.source}, ` +
        `shots average ${aggregate.avgShotLengthSec.mean}s (median ${aggregate.avgShotLengthSec.median}s) ` +
        `with ${aggregate.cutsPerMinute.mean} cuts per minute (median ${aggregate.cutsPerMinute.median}). ` +
        `Pacing split: ${aggregate.pacing.fast} fast, ${aggregate.pacing.medium} medium, ${aggregate.pacing.slow} slow. ` +
        `Music sync: ${aggregate.musicSync['on-beat']} on-beat, ${aggregate.musicSync['off-beat']} off-beat. ${citation}`,
    },
    {
      ...base,
      id: `distilled-${slug}-craft`,
      title: `${aggregate.category} reels: transitions, captions and colour (${aggregate.source}, n=${aggregate.n})`,
      body:
        `Most common transitions: ${topNames(aggregate.transitions)}. ` +
        `Most common caption styles: ${topNames(aggregate.captionStyles)}. ` +
        `Most common caption motion: ${topNames(aggregate.captionAnimations)}. ` +
        `Most common colour looks: ${topNames(aggregate.colorLooks)}. ${citation}`,
    },
    {
      ...base,
      id: `distilled-${slug}-structure`,
      title: `${aggregate.category} reels: structure (${aggregate.source}, n=${aggregate.n})`,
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
export function buildAggregatePromptBlock(aggregate: CategoryAggregate): string {
  if (insufficientDataReason(aggregate) !== null) return '';
  return [
    `DISTILLED PATTERNS (${aggregate.source} / ${aggregate.category} — ${aggregate.n} videos analysed, ${aggregate.models.join(', ') || 'unknown model'}):`,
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
export function videoIdFromUrl(url: string): string | null {
  const trimmed = (url || '').trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (host === 'youtu.be') {
      const id = parsed.pathname.replace(/^\//, '').split('/')[0];
      return id || null;
    }
    if (host.endsWith('youtube.com')) {
      const fromParam = parsed.searchParams.get('v');
      if (fromParam) return fromParam;
      const segments = parsed.pathname.split('/').filter(Boolean);
      if (
        (segments[0] === 'shorts' || segments[0] === 'embed' || segments[0] === 'live') &&
        segments[1]
      ) {
        return segments[1];
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function slugifyLabel(label: string): string {
  const slug = (label || 'video')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'video';
}

/**
 * Profile file name for a video: the YouTube video id when the source URL
 * has one, otherwise a slug of the source label. Never includes the source
 * label verbatim, so odd characters cannot break the path.
 */
export function profileFileNameFor(sourceUrl: string | undefined, sourceLabel: string): string {
  const videoId = sourceUrl ? videoIdFromUrl(sourceUrl) : null;
  const stem = videoId ?? slugifyLabel(sourceLabel);
  return `${stem}.profile.json`;
}

/** Profile file name for a style (same rule as profileFileNameFor). */
export function profileFileName(style: LearnedEditingStyle): string {
  return profileFileNameFor(style.sourceUrl, style.sourceLabel);
}

/** Relative profile path inside the knowledge base: knowledge-base/<source>/<category>/<file>. */
export function profileRelativePath(style: LearnedEditingStyle, source: string, category: string): string {
  return `${source}/${category}/${profileFileName(style)}`;
}

export function createEmptyManifest(source: string, category: string): KnowledgeBaseManifest {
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
  const entry: ManifestVideo = {
    id: style.id,
    sourceLabel: style.sourceLabel,
    sourceUrl: style.sourceUrl,
    category,
    source,
    profilePath: profileRelativePath(style, source, category),
    model: style.model,
    analyzedAt: style.analyzedAt,
  };
  manifest.videos = manifest.videos.filter((v) => v.id !== entry.id);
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
  const failure: ManifestFailure = {
    sourceLabel: entry.sourceLabel,
    sourceUrl: entry.sourceUrl,
    error: (error || 'Unknown error').slice(0, 500),
    at: new Date().toISOString(),
  };
  manifest.failures.push(failure);
  manifest.updatedAt = new Date().toISOString();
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
  return JSON.stringify(manifest, null, 2) + '\n';
}

/** Parses manifest JSON back into a manifest. Throws a clear error on bad input — never returns a half-filled manifest. */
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
    (parsed as Record<string, unknown>).version !== 1 ||
    !Array.isArray((parsed as Record<string, unknown>).videos) ||
    !Array.isArray((parsed as Record<string, unknown>).failures)
  ) {
    throw new Error('Knowledge-base manifest has an invalid shape (expected version 1 with videos and failures lists).');
  }
  return parsed as KnowledgeBaseManifest;
}
