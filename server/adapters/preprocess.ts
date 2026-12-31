/**
 * Phase 4 (b) — PySceneDetect / Auto-Editor preprocessing adapter.
 *
 * Interface only: external-binary discovery, lazy invocation specs
 * (argument arrays for execFile, nothing runs here), result types
 * and output parsers. No dependency is added to package.json; both
 * tools live in the user's own Python venv (Phase 3) and are found
 * on PATH or via an explicit env override. Flag off or binary
 * missing reads as an honest status, never a fake result.
 *
 * Purpose: scene timestamps for creator footage and silence-cut
 * planning with before/after duration shown to the user before any
 * cut is applied. Originals are never modified by these specs —
 * Auto-Editor writes to a separate output path.
 */
import fs from 'fs';
import path from 'path';
import {
  disabledStatus,
  isAdapterEnabled,
  type AdapterStatus,
} from './adapterFlags';
import { parseCsv } from './csv';
import type { TimedSegment } from './ffmpegQa';

export type PreprocessTool = 'pyscenedetect' | 'auto-editor';

export const PREPROCESS_TOOLS: Record<
  PreprocessTool,
  { binaryNames: string[]; envOverride: string; installHint: string }
> = {
  pyscenedetect: {
    binaryNames: ['scenedetect'],
    envOverride: 'PROOFCUT_SCENEDETECT_BIN',
    installHint: 'pip install scenedetect (in the Phase 3 Python venv)',
  },
  'auto-editor': {
    binaryNames: ['auto-editor'],
    envOverride: 'PROOFCUT_AUTO_EDITOR_BIN',
    installHint: 'pip install auto-editor (in the Phase 3 Python venv)',
  },
};

export interface ToolDiscovery {
  tool: PreprocessTool;
  status: 'available' | 'missing';
  binaryPath: string | null;
  detail: string;
}

export interface DiscoveryDeps {
  env?: Record<string, string | undefined>;
  platform?: NodeJS.Platform;
  /** Injectable for tests; defaults to fs.existsSync. */
  exists?: (candidatePath: string) => boolean;
}

/**
 * Find an external binary: explicit env override first, then each
 * PATH directory. Windows candidates get .exe/.cmd/.bat suffixes.
 * Pure lookup — the binary is never executed during discovery.
 */
export function discoverExternalTool(
  tool: PreprocessTool,
  deps: DiscoveryDeps = {},
): ToolDiscovery {
  const env = deps.env ?? process.env;
  const platform = deps.platform ?? process.platform;
  const exists = deps.exists ?? ((candidate: string) => fs.existsSync(candidate));
  const spec = PREPROCESS_TOOLS[tool];

  const override = env[spec.envOverride]?.trim();
  if (override) {
    return exists(override)
      ? { tool, status: 'available', binaryPath: override, detail: `found via ${spec.envOverride}` }
      : {
          tool,
          status: 'missing',
          binaryPath: null,
          detail: `${spec.envOverride} points at a path that does not exist — preprocessing skipped.`,
        };
  }

  const suffixes = platform === 'win32' ? ['.exe', '.cmd', '.bat', ''] : [''];
  const dirs = (env.PATH ?? '').split(path.delimiter).filter(Boolean);
  for (const dir of dirs) {
    for (const name of spec.binaryNames) {
      for (const suffix of suffixes) {
        const candidate = path.join(dir, `${name}${suffix}`);
        if (exists(candidate)) {
          return { tool, status: 'available', binaryPath: candidate, detail: 'found on PATH' };
        }
      }
    }
  }
  return {
    tool,
    status: 'missing',
    binaryPath: null,
    detail: `${spec.binaryNames[0]} not found on PATH — preprocessing skipped. Install: ${spec.installHint}, or set ${spec.envOverride}.`,
  };
}

/** Flag-gated status for both preprocessing tools. */
export function getPreprocessStatus(
  env: Record<string, string | undefined> = process.env,
  deps: DiscoveryDeps = {},
): AdapterStatus & { tools?: ToolDiscovery[] } {
  if (!isAdapterEnabled('preprocess', env)) return disabledStatus('preprocess');
  const tools = (Object.keys(PREPROCESS_TOOLS) as PreprocessTool[]).map((tool) =>
    discoverExternalTool(tool, { ...deps, env }),
  );
  const missing = tools.filter((tool) => tool.status === 'missing');
  if (missing.length === tools.length) {
    return { status: 'missing', detail: missing.map((tool) => tool.detail).join(' '), tools };
  }
  return {
    status: 'available',
    detail: tools.map((tool) => `${tool.tool}: ${tool.status}`).join('; '),
    tools,
  };
}

/** A lazy invocation spec: hand `binary` + `args` to execFile. */
export interface InvocationSpec {
  tool: PreprocessTool;
  binary: string;
  args: string[];
  timeoutMs: number;
}

export type PlanResult =
  | { status: 'disabled'; detail: string }
  | { status: 'missing'; detail: string }
  | { status: 'ready'; spec: InvocationSpec };

function requirePath(value: string, label: string): string {
  if (typeof value !== 'string' || value.trim() === '' || value.startsWith('-')) {
    throw new Error(`${label} must be a non-empty local path that does not start with "-"`);
  }
  return value;
}

export interface SceneDetectionOptions {
  inputPath: string;
  /** Content-detector threshold; PySceneDetect default is 27. */
  threshold?: number;
  /** Minimum scene length in seconds. Default 0.6. */
  minSceneLenSec?: number;
}

/**
 * PySceneDetect invocation: detect-content, then list-scenes writing
 * a CSV next to the working directory. Parse it with
 * parsePySceneDetectCsv. Flags verified live against PySceneDetect
 * 0.7.4 (PC venv version) on 31 Dec 2026.
 */
export function buildPySceneDetectArgs(options: SceneDetectionOptions): string[] {
  const input = requirePath(options.inputPath, 'inputPath');
  const threshold = options.threshold ?? 27;
  const minSceneLen = options.minSceneLenSec ?? 0.6;
  if (!Number.isFinite(threshold) || threshold <= 0 || threshold > 255) {
    throw new RangeError('threshold must be between 0 and 255');
  }
  if (!Number.isFinite(minSceneLen) || minSceneLen < 0 || minSceneLen > 60) {
    throw new RangeError('minSceneLenSec must be between 0 and 60');
  }
  return [
    '-i', input,
    'detect-content',
    '--threshold', String(threshold),
    '--min-scene-len', `${minSceneLen}s`,
    'list-scenes',
  ];
}

export interface SceneCut {
  index: number;
  startSec: number;
  endSec: number;
  durationSec: number;
}

/**
 * Parse PySceneDetect list-scenes CSV. Columns are found by header
 * name ("Start Time (seconds)" etc.) so column order changes across
 * versions do not silently corrupt timestamps. Rows that do not
 * parse are skipped; an unrecognised header returns [].
 */
export function parsePySceneDetectCsv(csvText: string): SceneCut[] {
  const rows = parseCsv(csvText);
  if (rows.length < 2) return [];
  // Verified against PySceneDetect 0.7.4 (31 Dec 2026): the CSV
  // starts with a "Timecode List:,..." preamble line before the
  // real header. Find the header row by its start-time column.
  const headerIndex = rows.findIndex((row) =>
    row.some((cell) => cell.trim().toLowerCase() === 'start time (seconds)'),
  );
  if (headerIndex < 0 || rows.length < headerIndex + 2) return [];
  const header = rows[headerIndex].map((cell) => cell.trim().toLowerCase());
  // Exact header match first ("start timecode" must not win over
  // "start time (seconds)"), substring match only as a fallback.
  const col = (names: string[]): number => {
    const exact = header.findIndex((cell) => names.includes(cell));
    return exact >= 0
      ? exact
      : header.findIndex((cell) => names.some((name) => cell.includes(name)));
  };
  const startCol = col(['start time (seconds)', 'start time']);
  const endCol = col(['end time (seconds)', 'end time']);
  const lengthCol = col(['length (seconds)', 'length']);
  if (startCol < 0 || endCol < 0) return [];

  const scenes: SceneCut[] = [];
  for (const row of rows.slice(headerIndex + 1)) {
    const startSec = Number(row[startCol]);
    const endSec = Number(row[endCol]);
    if (!Number.isFinite(startSec) || !Number.isFinite(endSec) || endSec < startSec) continue;
    const length = lengthCol >= 0 ? Number(row[lengthCol]) : Number.NaN;
    scenes.push({
      index: scenes.length + 1,
      startSec,
      endSec,
      durationSec: Number.isFinite(length) && length >= 0
        ? length
        : Math.round((endSec - startSec) * 1000) / 1000,
    });
  }
  return scenes;
}

export interface SilenceCutOptions {
  inputPath: string;
  outputPath: string;
  /** Audio loudness threshold for "silent", 0..1. Default 0.04. */
  threshold?: number;
  /** Padding kept around loud sections, seconds. Default 0.2. */
  marginSec?: number;
}

/**
 * Auto-Editor invocation spec. Writes a new file; the original is
 * untouched. Flags verified live against Auto-Editor 31.14.0
 * (PC venv version) on 31 Dec 2026: 6.0s -> 4.4s silence cut.
 */
export function buildAutoEditorArgs(options: SilenceCutOptions): string[] {
  const input = requirePath(options.inputPath, 'inputPath');
  const output = requirePath(options.outputPath, 'outputPath');
  if (input === output) {
    throw new Error('outputPath must differ from inputPath — originals are never overwritten');
  }
  const threshold = options.threshold ?? 0.04;
  const margin = options.marginSec ?? 0.2;
  if (!Number.isFinite(threshold) || threshold < 0 || threshold > 1) {
    throw new RangeError('threshold must be between 0 and 1');
  }
  if (!Number.isFinite(margin) || margin < 0 || margin > 10) {
    throw new RangeError('marginSec must be between 0 and 10');
  }
  return [
    input,
    '--edit', `audio:threshold=${threshold}`,
    '--margin', `${margin}s`,
    '-o', output,
  ];
}

export interface SilenceCutPlan {
  originalSec: number;
  outputSec: number;
  removedSec: number;
  keptSegments: TimedSegment[];
}

/**
 * Before/after plan from detected silence segments (e.g. from the
 * ffmpegQa silence detector): what would be kept with `marginSec`
 * of padding around speech. Shown to the user before any cut runs.
 */
export function planSilenceCut(
  silences: TimedSegment[],
  durationSec: number,
  marginSec = 0.2,
): SilenceCutPlan {
  if (!Number.isFinite(durationSec) || durationSec <= 0) {
    throw new RangeError('durationSec must be a positive number');
  }
  if (!Number.isFinite(marginSec) || marginSec < 0) {
    throw new RangeError('marginSec must be zero or more');
  }
  const cuts = silences
    .map((segment) => ({
      startSec: Math.max(0, segment.startSec + marginSec),
      endSec: Math.min(durationSec, segment.endSec - marginSec),
    }))
    .filter((segment) => segment.endSec > segment.startSec)
    .sort((a, b) => a.startSec - b.startSec);

  const keptSegments: TimedSegment[] = [];
  let cursor = 0;
  for (const cut of cuts) {
    if (cut.startSec > cursor) {
      keptSegments.push({
        startSec: cursor,
        endSec: cut.startSec,
        durationSec: Math.round((cut.startSec - cursor) * 1000) / 1000,
      });
    }
    cursor = Math.max(cursor, cut.endSec);
  }
  if (cursor < durationSec) {
    keptSegments.push({
      startSec: cursor,
      endSec: durationSec,
      durationSec: Math.round((durationSec - cursor) * 1000) / 1000,
    });
  }
  const outputSec = Math.round(
    keptSegments.reduce((sum, segment) => sum + segment.durationSec, 0) * 1000,
  ) / 1000;
  return {
    originalSec: durationSec,
    outputSec,
    removedSec: Math.round((durationSec - outputSec) * 1000) / 1000,
    keptSegments,
  };
}

/** Flag + discovery gate in front of a scene-detection spec. */
export function planSceneDetection(
  options: SceneDetectionOptions,
  deps: DiscoveryDeps = {},
): PlanResult {
  const env = deps.env ?? process.env;
  if (!isAdapterEnabled('preprocess', env)) return disabledStatus('preprocess');
  const discovery = discoverExternalTool('pyscenedetect', deps);
  if (discovery.status === 'missing' || !discovery.binaryPath) {
    return { status: 'missing', detail: discovery.detail };
  }
  return {
    status: 'ready',
    spec: {
      tool: 'pyscenedetect',
      binary: discovery.binaryPath,
      args: buildPySceneDetectArgs(options),
      timeoutMs: 10 * 60_000,
    },
  };
}

/** Flag + discovery gate in front of a silence-cut spec. */
export function planAutoEditorCut(
  options: SilenceCutOptions,
  deps: DiscoveryDeps = {},
): PlanResult {
  const env = deps.env ?? process.env;
  if (!isAdapterEnabled('preprocess', env)) return disabledStatus('preprocess');
  const discovery = discoverExternalTool('auto-editor', deps);
  if (discovery.status === 'missing' || !discovery.binaryPath) {
    return { status: 'missing', detail: discovery.detail };
  }
  return {
    status: 'ready',
    spec: {
      tool: 'auto-editor',
      binary: discovery.binaryPath,
      args: buildAutoEditorArgs(options),
      timeoutMs: 10 * 60_000,
    },
  };
}
