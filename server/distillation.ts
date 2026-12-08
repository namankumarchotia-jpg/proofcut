/**
 * Distillation batch runner — server side.
 *
 * Takes a list of videos, analyses each one with the existing
 * analyzeVideoWithGemini (server/videoLearning.ts), and saves each
 * resulting LearnedEditingStyle as a profile JSON in the knowledge base
 * (see KNOWLEDGE_BASE.md). Nothing about Gemini is re-implemented here:
 * the model list, Files API upload, YouTube fileData, response schema,
 * retries and key resolution all live in server/videoLearning.ts.
 *
 * Key handling: this file never reads an environment variable, never
 * takes a key as an argument, and never logs a key. The key is resolved
 * inside analyzeVideoWithGemini via resolveGoogleKeyPrimary /
 * resolveGoogleKeySecondary (server/multiLlm), exactly like the existing
 * POST /api/video-learning/analyze endpoint in server.ts.
 *
 * Behaviour:
 * - Resume: a video whose profile file already exists and parses as a
 *   valid LearnedEditingStyle is skipped, not re-analysed.
 * - Failures are recorded in the manifest and the run log, plainly, and
 *   the run continues with the next video.
 * - A delay between calls and a max-per-run limit keep a run bounded;
 *   both are options, with conservative defaults.
 *
 * This file is server-only (node:fs). It is not imported by the browser
 * bundle. Its pure pieces (aggregation, manifest updates, file names)
 * live in src/lib/distillation.ts and are covered by distillation.test.ts.
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { analyzeVideoWithGemini, type AnalyzeVideoInput } from './videoLearning';
import {
  addFailureToManifest,
  addProfileToManifest,
  createEmptyManifest,
  manifestToJson,
  parseManifest,
  profileFileName,
  profileFileNameFor,
  type DistillRunLogLine,
  type KnowledgeBaseManifest,
  type LearnedEditingStyle,
} from '../src/lib/distillation';
import { isLearnedEditingStyle as isStyle } from '../src/lib/videoLearning';
import type { GeminiKeySource } from '../src/types/studio';

/** One video to analyse in a batch run. `sourceUrl` is a YouTube URL. */
export interface DistillInputEntry {
  sourceLabel: string;
  sourceUrl: string;
  category: string;
  /** Dataset or platform the video came from, e.g. 'youtube', 'ave', 'autoshot'. */
  source: string;
}

export interface DistillBatchOptions {
  entries: DistillInputEntry[];
  /** Knowledge-base root, e.g. <repo>/knowledge-base or a Google Drive folder. */
  knowledgeBaseDir: string;
  /** Milliseconds to wait between Gemini calls. Default 15_000. */
  delayMsBetweenCalls?: number;
  /** Maximum videos to attempt in this run. Default 10. */
  maxPerRun?: number;
  keySource?: GeminiKeySource;
  /**
   * Analysis function, injectable for tests. Defaults to the real
   * analyzeVideoWithGemini. Never pass a wrapper that logs a key.
   */
  analyzer?: (input: AnalyzeVideoInput) => Promise<LearnedEditingStyle>;
}

export interface DistillBatchResult {
  attempted: number;
  analysed: number;
  skippedAlreadyDone: number;
  failed: number;
  manifestPath: string;
  runLogPath: string;
}

export const DEFAULT_DELAY_MS_BETWEEN_CALLS = 15_000;
export const DEFAULT_MAX_PER_RUN = 10;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function manifestPathFor(knowledgeBaseDir: string, source: string, category: string): string {
  return path.join(knowledgeBaseDir, source, category, 'manifest.json');
}

function runLogPathFor(knowledgeBaseDir: string, source: string, category: string): string {
  return path.join(knowledgeBaseDir, source, category, 'run-log.jsonl');
}

function loadManifestFile(manifestPath: string, source: string, category: string): KnowledgeBaseManifest {
  if (!fs.existsSync(manifestPath)) return createEmptyManifest(source, category);
  try {
    return parseManifest(fs.readFileSync(manifestPath, 'utf-8'));
  } catch {
    // A corrupt manifest must not silently discard the videos it lists.
    // Keep the old file aside and start a fresh one for this group.
    const backup = `${manifestPath}.corrupt-${Date.now()}`;
    fs.renameSync(manifestPath, backup);
    return createEmptyManifest(source, category);
  }
}

function saveManifestFile(manifestPath: string, manifest: KnowledgeBaseManifest): void {
  fs.mkdirSync(path.dirname(manifestPath), { recursive: true });
  fs.writeFileSync(manifestPath, manifestToJson(manifest), 'utf-8');
}

function appendRunLogLine(runLogPath: string, line: DistillRunLogLine): void {
  fs.mkdirSync(path.dirname(runLogPath), { recursive: true });
  fs.appendFileSync(runLogPath, JSON.stringify(line) + '\n', 'utf-8');
}

function profilePathFor(
  knowledgeBaseDir: string,
  source: string,
  category: string,
  style: LearnedEditingStyle
): string {
  return path.join(knowledgeBaseDir, source, category, profileFileName(style));
}

/**
 * Reads a saved profile file and returns the style, or null when the file
 * is missing or does not parse as a valid LearnedEditingStyle.
 */
export function loadSavedProfile(profilePath: string): LearnedEditingStyle | null {
  if (!fs.existsSync(profilePath)) return null;
  try {
    const parsed: unknown = JSON.parse(fs.readFileSync(profilePath, 'utf-8'));
    return isStyle(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Loads every valid saved profile for one source + category group, from
 * the files the manifest lists. Invalid or unreadable files are skipped
 * and counted, never thrown over.
 */
export function loadKnowledgeBaseProfiles(
  knowledgeBaseDir: string,
  source: string,
  category: string
): { styles: LearnedEditingStyle[]; skipped: number } {
  const manifestPath = manifestPathFor(knowledgeBaseDir, source, category);
  if (!fs.existsSync(manifestPath)) return { styles: [], skipped: 0 };
  let manifest: KnowledgeBaseManifest;
  try {
    manifest = parseManifest(fs.readFileSync(manifestPath, 'utf-8'));
  } catch {
    return { styles: [], skipped: 0 };
  }
  const styles: LearnedEditingStyle[] = [];
  let skipped = 0;
  for (const video of manifest.videos) {
    const profilePath = path.join(knowledgeBaseDir, video.profilePath);
    const style = loadSavedProfile(profilePath);
    if (style) styles.push(style);
    else skipped += 1;
  }
  return { styles, skipped };
}

/**
 * Runs one batch: analyses each entry (up to maxPerRun), saves each
 * profile, updates the manifest and appends to the run log. Entries are
 * grouped by their own source + category, so one input list may cover
 * several groups; each group gets its own manifest and run log.
 * Throws only on a bad input list (empty entries, bad source/category
 * segments). Per-video Gemini failures are recorded, not thrown.
 */
export async function runDistillationBatch(options: DistillBatchOptions): Promise<DistillBatchResult> {
  const entries = options.entries ?? [];
  if (entries.length === 0) {
    throw new Error('Distillation batch has no entries: provide a JSON list of videos to analyse.');
  }
  const delayMs = options.delayMsBetweenCalls ?? DEFAULT_DELAY_MS_BETWEEN_CALLS;
  const maxPerRun = options.maxPerRun ?? DEFAULT_MAX_PER_RUN;
  const analyzer = options.analyzer ?? analyzeVideoWithGemini;
  const result: DistillBatchResult = {
    attempted: 0,
    analysed: 0,
    skippedAlreadyDone: 0,
    failed: 0,
    manifestPath: '',
    runLogPath: '',
  };
  // One manifest per group, loaded once and saved after each video so a
  // crash mid-run does not lose earlier results.
  const manifests = new Map<string, KnowledgeBaseManifest>();
  const getManifest = (source: string, category: string): KnowledgeBaseManifest => {
    const key = `${source}/${category}`;
    const existing = manifests.get(key);
    if (existing) return existing;
    const loaded = loadManifestFile(manifestPathFor(options.knowledgeBaseDir, source, category), source, category);
    manifests.set(key, loaded);
    return loaded;
  };

  const limited = entries.slice(0, maxPerRun);
  for (let i = 0; i < limited.length; i += 1) {
    const entry = limited[i];
    const source = (entry.source || 'youtube').trim().toLowerCase();
    const category = (entry.category || 'uncategorised').trim().toLowerCase();
    const manifest = getManifest(source, category);
    const manifestPath = manifestPathFor(options.knowledgeBaseDir, source, category);
    const runLogPath = runLogPathFor(options.knowledgeBaseDir, source, category);
    result.manifestPath = manifestPath;
    result.runLogPath = runLogPath;
    const logBase = {
      sourceLabel: entry.sourceLabel,
      sourceUrl: entry.sourceUrl,
      category,
      source,
    };

    // Resume check: skip when a valid profile already exists for this URL.
    // The file name derives from the YouTube video id, so the same video
    // maps to the same file even across runs.
    const probe: LearnedEditingStyle | null = entry.sourceUrl
      ? loadSavedProfile(
          path.join(
            options.knowledgeBaseDir,
            source,
            category,
            profileFileNameFor(entry.sourceUrl, entry.sourceLabel)
          )
        )
      : null;
    if (probe) {
      result.skippedAlreadyDone += 1;
      appendRunLogLine(runLogPath, {
        ...logBase,
        at: new Date().toISOString(),
        status: 'skipped-already-done',
        profilePath: `${source}/${category}/${profileFileName(probe)}`,
      });
      continue;
    }

    result.attempted += 1;
    try {
      const style = await analyzer({
        sourceLabel: entry.sourceLabel,
        youtubeUrl: entry.sourceUrl,
        keySource: options.keySource ?? 'platform',
      });
      if (!isStyle(style)) {
        throw new Error('Analyzer returned a style that failed validation.');
      }
      const profilePath = profilePathFor(options.knowledgeBaseDir, source, category, style);
      fs.mkdirSync(path.dirname(profilePath), { recursive: true });
      fs.writeFileSync(profilePath, JSON.stringify(style, null, 2) + '\n', 'utf-8');
      const manifestEntry = addProfileToManifest(manifest, style, source, category);
      saveManifestFile(manifestPath, manifest);
      result.analysed += 1;
      appendRunLogLine(runLogPath, {
        ...logBase,
        at: new Date().toISOString(),
        status: 'analysed',
        profilePath: manifestEntry.profilePath,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error.';
      addFailureToManifest(manifest, entry, message);
      saveManifestFile(manifestPath, manifest);
      result.failed += 1;
      appendRunLogLine(runLogPath, {
        ...logBase,
        at: new Date().toISOString(),
        status: 'failed',
        error: message,
      });
    }
    if (i < limited.length - 1 && delayMs > 0) await sleep(delayMs);
  }
  return result;
}
