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
import { ownerTextUnsafe, screenedOwnerText } from './ownerTextScreen';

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
/** Batch 89 (batch88 hunt #1): hard bounds — Infinity/-1 maxPerRun
 * and an Infinity delay previously attempted every entry / hung. */
export const MAX_DISTILL_ENTRIES = 500;
export const MAX_DISTILL_PER_RUN = 100;
export const MAX_DISTILL_DELAY_MS = 60_000;
const SAFE_SEGMENT = /^[a-z0-9][a-z0-9-]{0,63}$/;
const YOUTUBE_HOSTS = new Set([
  'youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be',
]);
function corruptBatch(): Error {
  return new Error(
    'Distillation batch input is corrupt or out of bounds; nothing was analysed or written.');
}
function safeSegment(value: unknown, fallback: string): string {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value !== 'string') throw corruptBatch();
  const seg = value.trim().toLowerCase();
  if (!SAFE_SEGMENT.test(seg)) throw corruptBatch();
  return seg;
}
/** https YouTube URL only; any other scheme/host/credential or
 * sensitive query text never reaches the analyzer or the run log. */
function safeSourceUrl(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 500
    || ownerTextUnsafe(value)) return null;
  try {
    const u = new URL(value);
    return u.protocol === 'https:' && YOUTUBE_HOSTS.has(u.hostname)
      && !u.username && !u.password ? value : null;
  } catch { return null; }
}
function isInside(parent: string, child: string): boolean {
  return child === parent || child.startsWith(parent + path.sep);
}
/**
 * Realpath-confined group dir inside the knowledge base. A
 * symlinked source/category dir (or a traversed segment, now
 * rejected earlier) must not land manifest/profile/run-log
 * writes outside the knowledge base.
 */
function ensureGroupDir(kbDir: string, source: string, category: string): string {
  fs.mkdirSync(kbDir, { recursive: true });
  const root = fs.realpathSync(kbDir);
  let cur = root;
  for (const seg of [source, category]) {
    cur = path.join(cur, seg);
    try {
      const st = fs.lstatSync(cur);
      if (!st.isDirectory() && !st.isSymbolicLink()) throw corruptBatch();
    } catch (err) {
      if ((err as NodeJS.ErrnoException)?.code !== 'ENOENT') throw err;
      fs.mkdirSync(cur);
    }
    if (!isInside(root, fs.realpathSync(cur))) throw corruptBatch();
  }
  return cur;
}
/** Existing manifest/run-log/profile files that are symlinks are
 * refused outright — writes never follow a planted link out. */
function refuseSymlinkFile(filePath: string): void {
  try {
    if (fs.lstatSync(filePath).isSymbolicLink()) throw corruptBatch();
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code !== 'ENOENT') throw err;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function loadManifestFile(manifestPath: string, source: string, category: string): KnowledgeBaseManifest {
  refuseSymlinkFile(manifestPath);
  if (!fs.existsSync(manifestPath)) return createEmptyManifest(source, category);
  try {
    if (fs.statSync(manifestPath).size > 5_000_000) throw new Error('oversize');
    return parseManifest(fs.readFileSync(manifestPath, 'utf-8'));
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('Distillation batch')) throw err;
    // A corrupt manifest must not silently discard the videos it lists.
    // Keep the old file aside and start a fresh one for this group.
    const backup = `${manifestPath}.corrupt-${Date.now()}`;
    refuseSymlinkFile(backup);
    fs.renameSync(manifestPath, backup);
    return createEmptyManifest(source, category);
  }
}

function saveManifestFile(manifestPath: string, manifest: KnowledgeBaseManifest): void {
  refuseSymlinkFile(manifestPath);
  fs.writeFileSync(manifestPath, manifestToJson(manifest), 'utf-8');
}

function appendRunLogLine(runLogPath: string, line: DistillRunLogLine): void {
  refuseSymlinkFile(runLogPath);
  // Batch 89: the run log is screened like the manifest — label,
  // URL and error never persist guarantee/phone/clearance verbatim.
  const safe: DistillRunLogLine = {
    ...line,
    sourceLabel: screenedOwnerText(
      line.sourceLabel, 200, 'withheld (sensitive/corrupt label)'),
    sourceUrl: safeSourceUrl(line.sourceUrl) ?? undefined,
    error: line.error === undefined ? undefined : screenedOwnerText(
      line.error, 500, 'error withheld (sensitive/corrupt text)'),
  };
  fs.appendFileSync(runLogPath, JSON.stringify(safe) + '\n', 'utf-8');
}

/**
 * Reads a saved profile file and returns the style, or null when the file
 * is missing, a symlink, oversize, or does not parse as a valid
 * LearnedEditingStyle.
 */
export function loadSavedProfile(profilePath: string): LearnedEditingStyle | null {
  try {
    if (typeof profilePath !== 'string' || !profilePath) return null;
    const st = fs.lstatSync(profilePath);
    if (!st.isFile() || st.size > 5_000_000) return null;
    const parsed: unknown = JSON.parse(fs.readFileSync(profilePath, 'utf-8'));
    return isStyle(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Loads every valid saved profile for one source + category group, from
 * the files the manifest lists. Batch 89: segments are validated and
 * every manifest-listed profile path is realpath-confined inside the
 * knowledge base; escaping entries are skipped and counted.
 */
export function loadKnowledgeBaseProfiles(
  knowledgeBaseDir: string,
  source: string,
  category: string
): { styles: LearnedEditingStyle[]; skipped: number } {
  try {
    if (typeof knowledgeBaseDir !== 'string' || !knowledgeBaseDir
      || knowledgeBaseDir.length > 1000) return { styles: [], skipped: 0 };
    const src = safeSegment(source, 'youtube');
    const cat = safeSegment(category, 'uncategorised');
    if (!fs.existsSync(knowledgeBaseDir)) return { styles: [], skipped: 0 };
    const root = fs.realpathSync(knowledgeBaseDir);
    const groupDir = path.join(root, src, cat);
    if (!fs.existsSync(groupDir)
      || !isInside(root, fs.realpathSync(groupDir))) {
      return { styles: [], skipped: 0 };
    }
    const manifestPath = path.join(groupDir, 'manifest.json');
    refuseSymlinkFile(manifestPath);
    if (!fs.existsSync(manifestPath)) return { styles: [], skipped: 0 };
    let manifest: KnowledgeBaseManifest;
    try {
      if (fs.statSync(manifestPath).size > 5_000_000) {
        return { styles: [], skipped: 0 };
      }
      manifest = parseManifest(fs.readFileSync(manifestPath, 'utf-8'));
    } catch {
      return { styles: [], skipped: 0 };
    }
    const styles: LearnedEditingStyle[] = [];
    let skipped = 0;
    for (const video of manifest.videos.slice(0, MAX_DISTILL_ENTRIES)) {
      const rel = typeof video?.profilePath === 'string' ? video.profilePath : '';
      const candidate = path.resolve(root, rel);
      let confined = false;
      try {
        confined = isInside(root, candidate) && fs.existsSync(candidate)
          && isInside(root, fs.realpathSync(candidate));
      } catch { confined = false; }
      const style = confined ? loadSavedProfile(candidate) : null;
      if (style) styles.push(style);
      else skipped += 1;
    }
    return { styles, skipped };
  } catch {
    return { styles: [], skipped: 0 };
  }
}

interface PreparedEntry {
  label: string;
  url: string | null;
  source: string;
  category: string;
}

/**
 * Runs one batch: analyses each entry (up to maxPerRun), saves each
 * profile, updates the manifest and appends to the run log. Entries are
 * grouped by their own source + category, so one input list may cover
 * several groups; each group gets its own manifest and run log.
 * Batch 89 (batch88 hunt #1): all input is validated getter-safely
 * before any write or analyzer call — safe source/category segments,
 * realpath-confined group dirs, https YouTube URLs, enumerated
 * keySource, integer-bounded maxPerRun/delay. A bad URL is a recorded
 * per-entry failure (screened), never an analyzer call. Throws only
 * on corrupt batch shape; per-video failures are recorded, not thrown.
 */
export async function runDistillationBatch(options: DistillBatchOptions): Promise<DistillBatchResult> {
  let prepared: PreparedEntry[];
  let kbDir: string;
  let delayMs: number;
  let maxPerRun: number;
  let keySource: GeminiKeySource;
  let analyzer: (input: AnalyzeVideoInput) => Promise<LearnedEditingStyle>;
  try {
    if (!options || typeof options !== 'object') throw corruptBatch();
    const entries: unknown = options.entries;
    if (!Array.isArray(entries) || entries.length === 0
      || entries.length > MAX_DISTILL_ENTRIES) {
      throw new Error(
        'Distillation batch has no usable entries: provide a bounded JSON list of videos to analyse.');
    }
    if (typeof options.knowledgeBaseDir !== 'string'
      || !options.knowledgeBaseDir.trim()
      || options.knowledgeBaseDir.length > 1000
      || options.knowledgeBaseDir.includes('\0')) throw corruptBatch();
    kbDir = options.knowledgeBaseDir;
    const rawDelay = options.delayMsBetweenCalls ?? DEFAULT_DELAY_MS_BETWEEN_CALLS;
    if (typeof rawDelay !== 'number' || !Number.isFinite(rawDelay)
      || rawDelay < 0 || rawDelay > MAX_DISTILL_DELAY_MS) throw corruptBatch();
    delayMs = Math.floor(rawDelay);
    const rawMax = options.maxPerRun ?? DEFAULT_MAX_PER_RUN;
    if (!Number.isInteger(rawMax) || rawMax < 1
      || rawMax > MAX_DISTILL_PER_RUN) throw corruptBatch();
    maxPerRun = rawMax;
    const rawKey = options.keySource ?? 'platform';
    if (rawKey !== 'platform' && rawKey !== 'user_env') throw corruptBatch();
    keySource = rawKey;
    if (options.analyzer !== undefined
      && typeof options.analyzer !== 'function') throw corruptBatch();
    analyzer = options.analyzer ?? analyzeVideoWithGemini;
    prepared = entries.map((entry) => {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
        throw corruptBatch();
      }
      const e = entry as Record<string, unknown>;
      return {
        label: screenedOwnerText(
          e.sourceLabel, 200, 'withheld (sensitive/corrupt label)'),
        url: safeSourceUrl(e.sourceUrl),
        source: safeSegment(e.source, 'youtube'),
        category: safeSegment(e.category, 'uncategorised'),
      };
    });
  } catch (err) {
    // Getter/corrupt input fails closed generic — no raw echo.
    if (err instanceof Error
      && /Distillation batch/.test(err.message)) throw err;
    throw corruptBatch();
  }

  const result: DistillBatchResult = {
    attempted: 0,
    analysed: 0,
    skippedAlreadyDone: 0,
    failed: 0,
    manifestPath: '',
    runLogPath: '',
  };
  const manifests = new Map<string, KnowledgeBaseManifest>();
  const groupDirs = new Map<string, string>();
  const getGroup = (source: string, category: string) => {
    const key = `${source}/${category}`;
    let dir = groupDirs.get(key);
    if (!dir) {
      dir = ensureGroupDir(kbDir, source, category);
      groupDirs.set(key, dir);
    }
    let manifest = manifests.get(key);
    if (!manifest) {
      manifest = loadManifestFile(path.join(dir, 'manifest.json'), source, category);
      manifests.set(key, manifest);
    }
    return { dir, manifest };
  };

  const limited = prepared.slice(0, maxPerRun);
  for (let i = 0; i < limited.length; i += 1) {
    const entry = limited[i];
    const { dir, manifest } = getGroup(entry.source, entry.category);
    const manifestPath = path.join(dir, 'manifest.json');
    const runLogPath = path.join(dir, 'run-log.jsonl');
    result.manifestPath = manifestPath;
    result.runLogPath = runLogPath;
    const logBase = {
      sourceLabel: entry.label,
      sourceUrl: entry.url ?? undefined,
      category: entry.category,
      source: entry.source,
    };

    if (!entry.url) {
      result.failed += 1;
      const message = 'Source URL refused: https YouTube URL required.';
      addFailureToManifest(
        manifest, { sourceLabel: entry.label }, message);
      saveManifestFile(manifestPath, manifest);
      appendRunLogLine(runLogPath, {
        ...logBase, at: new Date().toISOString(),
        status: 'failed', error: message,
      });
      continue;
    }

    // Resume check: skip when a valid profile already exists for this URL.
    const probeName = profileFileNameFor(entry.url, entry.label);
    const probePath = path.join(dir, probeName);
    const probe = loadSavedProfile(probePath);
    if (probe) {
      result.skippedAlreadyDone += 1;
      appendRunLogLine(runLogPath, {
        ...logBase,
        at: new Date().toISOString(),
        status: 'skipped-already-done',
        profilePath: `${entry.source}/${entry.category}/${profileFileName(probe)}`,
      });
      continue;
    }

    result.attempted += 1;
    try {
      const style = await analyzer({
        sourceLabel: entry.label,
        youtubeUrl: entry.url,
        keySource,
        // Batch 19: distillation is the external ML job — it draws
        // the sweep_ml reservation on the shared pool, reserved
        // before every attempt inside analyzeVideoWithGemini.
        quotaLane: 'sweep_ml',
      });
      if (!isStyle(style)) {
        throw new Error('Analyzer returned a style that failed validation.');
      }
      const profilePath = path.join(dir, profileFileName(style));
      refuseSymlinkFile(profilePath);
      fs.writeFileSync(profilePath, JSON.stringify(style, null, 2) + '\n', 'utf-8');
      const manifestEntry = addProfileToManifest(
        manifest, style, entry.source, entry.category);
      saveManifestFile(manifestPath, manifest);
      result.analysed += 1;
      appendRunLogLine(runLogPath, {
        ...logBase,
        at: new Date().toISOString(),
        status: 'analysed',
        profilePath: manifestEntry.profilePath,
      });
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Unknown error.';
      const message = screenedOwnerText(
        raw, 500, 'error withheld (sensitive/corrupt text)');
      addFailureToManifest(
        manifest, { sourceLabel: entry.label, sourceUrl: entry.url }, message);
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
