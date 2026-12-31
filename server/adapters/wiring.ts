/**
 * Phase 4 wiring: connects the flag-gated adapters to the render /
 * export flow. Every entry point is OFF by default; flag off means
 * the render path behaves exactly as before this module existed.
 *
 * Rules kept here:
 * - A missing binary / venv / register file is an honest `missing`
 *   status, never a render failure and never a fake pass.
 * - The licence gate only blocks when its flag is on AND the mode
 *   is agency (commercial). Personal renders get the warning
 *   disclosed; the human approval gate is unchanged either way.
 * - Auto-publish stays off. Nothing here publishes anything.
 * - External tools run via execFile argument arrays (no shell).
 */
import { execFile } from 'child_process';
import fs from 'fs';
import path from 'path';
import {
  disabledStatus,
  isAdapterEnabled,
  type AdapterStatus,
} from './adapterFlags';
import {
  buildBlackDetectArgs,
  buildContactSheetArgs,
  buildExportArgs,
  buildFfprobeArgs,
  buildFreezeDetectArgs,
  buildLoudnormMeasureArgs,
  buildSilenceDetectArgs,
  evaluateExportQa,
  getFfmpegQaStatus,
  parseBlackDetect,
  parseFfprobeJson,
  parseFreezeDetect,
  parseLoudnormJson,
  parseSilenceDetect,
  type ProbeSummary,
  type QaCheck,
  type TimedSegment,
} from './ffmpegQa';
import {
  runLicenceGate,
  type AssetToCheck,
  type LicenceGateResult,
} from './licenceGate';
import {
  appendRenderLog,
  type AppendResult,
  type RenderRecord,
} from './renderLog';
import {
  createFasterWhisperProvider,
  getCaptionsStatus,
  type FasterWhisperRaw,
  type FasterWhisperRequest,
  type FasterWhisperRunner,
} from './captions';
import { getPreprocessStatus } from './preprocess';

export type CommandRunner = (
  binary: string,
  args: string[],
  timeoutMs: number,
) => Promise<{ stdout: string; stderr: string }>;

export const defaultCommandRunner: CommandRunner = (binary, args, timeoutMs) =>
  new Promise((resolve, reject) => {
    execFile(
      binary,
      args,
      { timeout: timeoutMs, maxBuffer: 32 * 1024 * 1024 },
      (error, stdout, stderr) => {
        if (error && !stdout && !stderr) {
          reject(error);
          return;
        }
        // ffmpeg detectors report on stderr and may exit non-zero on
        // null muxing quirks; parsers decide what the output means.
        resolve({ stdout: String(stdout), stderr: String(stderr) });
      },
    );
  });

/** Status of every adapter, for honest UI / response disclosure. */
export function getAdapterStatuses(
  env: Record<string, string | undefined> = process.env,
): Record<string, AdapterStatus> {
  const licence: AdapterStatus = !isAdapterEnabled('licenceGate', env)
    ? disabledStatus('licenceGate')
    : fs.existsSync(licenceRegisterPath(env))
      ? { status: 'available', detail: `register: ${licenceRegisterPath(env)}` }
      : {
          status: 'missing',
          detail: `licence register not found at ${licenceRegisterPath(env)} — set PROOFCUT_LICENCE_REGISTER. Gate blocks agency export while enabled.`,
        };
  const renderLog: AdapterStatus = !isAdapterEnabled('renderLog', env)
    ? disabledStatus('renderLog')
    : { status: 'available', detail: `experiment log: ${experimentLogPath(env)}` };
  return {
    ffmpegQa: getFfmpegQaStatus(env),
    preprocess: getPreprocessStatus(env),
    captions: getCaptionsStatus(env, {
      fasterWhisperRunner: resolveFasterWhisperRunner(env),
    }),
    licenceGate: licence,
    renderLog,
  };
}

export function licenceRegisterPath(
  env: Record<string, string | undefined> = process.env,
): string {
  return env.PROOFCUT_LICENCE_REGISTER?.trim()
    || path.resolve(process.cwd(), 'data', 'licence-register.csv');
}

export function experimentLogPath(
  env: Record<string, string | undefined> = process.env,
): string {
  return env.PROOFCUT_EXPERIMENT_LOG?.trim()
    || path.resolve(process.cwd(), 'data', 'experiment-log.csv');
}

/* ------------------------------------------------------------------ */
/* 1. FFmpeg QA gate + export preset                                   */
/* ------------------------------------------------------------------ */

export interface ExportQaWiringResult {
  status: 'disabled' | 'missing' | 'error' | 'pass' | 'fail';
  detail: string;
  checks: QaCheck[];
  probe: ProbeSummary | null;
  blackSegments: TimedSegment[];
  freezeSegments: TimedSegment[];
  silenceSegments: TimedSegment[];
  /** Preset re-encode output, only when requested and produced. */
  presetOutputPath: string | null;
  contactSheetPath: string | null;
}

const emptyQa = (
  status: ExportQaWiringResult['status'],
  detail: string,
): ExportQaWiringResult => ({
  status,
  detail,
  checks: [],
  probe: null,
  blackSegments: [],
  freezeSegments: [],
  silenceSegments: [],
  presetOutputPath: null,
  contactSheetPath: null,
});

/**
 * Run the adapter QA gate over a rendered file. Flag off: disabled,
 * nothing probed. Flag on but ffmpeg/ffprobe missing: missing,
 * render unaffected. When `presetOutputPath` is supplied and the
 * file has audio, loudness is measured first and the preset
 * re-encode (1080x1920 H.264 CFR30 AAC 48kHz faststart, two-pass
 * loudnorm -14 LUFS) is written there, then QA runs on the preset
 * output. Detectors and contact sheet are evidence for the human
 * approval gate, never a publish decision.
 */
export async function runExportQaWiring(options: {
  inputPath: string;
  presetOutputPath?: string;
  contactSheetPath?: string;
  env?: Record<string, string | undefined>;
  runner?: CommandRunner;
}): Promise<ExportQaWiringResult> {
  const env = options.env ?? process.env;
  if (!isAdapterEnabled('ffmpegQa', env)) {
    return emptyQa('disabled', disabledStatus('ffmpegQa').detail);
  }
  const availability = getFfmpegQaStatus(env);
  if (availability.status !== 'available') {
    return emptyQa('missing', availability.detail);
  }
  const runner = options.runner ?? defaultCommandRunner;
  try {
    let qaTarget = options.inputPath;
    let presetOutputPath: string | null = null;

    const probeOf = async (target: string): Promise<ProbeSummary | null> => {
      const { stdout } = await runner('ffprobe', buildFfprobeArgs(target), 60_000);
      return parseFfprobeJson(stdout);
    };

    if (options.presetOutputPath) {
      const inputProbe = await probeOf(options.inputPath);
      let loudnormMeasured;
      if (inputProbe?.audio) {
        const measure = await runner(
          'ffmpeg',
          buildLoudnormMeasureArgs(options.inputPath),
          10 * 60_000,
        );
        loudnormMeasured = parseLoudnormJson(measure.stderr) ?? undefined;
      }
      await runner(
        'ffmpeg',
        buildExportArgs({
          inputPath: options.inputPath,
          outputPath: options.presetOutputPath,
          loudnormMeasured,
        }),
        10 * 60_000,
      );
      presetOutputPath = options.presetOutputPath;
      qaTarget = options.presetOutputPath;
    }

    const probe = await probeOf(qaTarget);
    const gate = evaluateExportQa(probe);
    const durationSec = probe?.durationSec ?? undefined;

    const [black, freeze, silence] = await Promise.all([
      runner('ffmpeg', buildBlackDetectArgs(qaTarget), 10 * 60_000)
        .then((r) => parseBlackDetect(r.stderr))
        .catch(() => [] as TimedSegment[]),
      runner('ffmpeg', buildFreezeDetectArgs(qaTarget), 10 * 60_000)
        .then((r) => parseFreezeDetect(r.stderr, durationSec))
        .catch(() => [] as TimedSegment[]),
      probe?.audio
        ? runner('ffmpeg', buildSilenceDetectArgs(qaTarget), 10 * 60_000)
            .then((r) => parseSilenceDetect(r.stderr, durationSec))
            .catch(() => [] as TimedSegment[])
        : Promise.resolve([] as TimedSegment[]),
    ]);

    let contactSheetPath: string | null = null;
    if (options.contactSheetPath) {
      try {
        await runner(
          'ffmpeg',
          buildContactSheetArgs({
            inputPath: qaTarget,
            outputPath: options.contactSheetPath,
          }),
          10 * 60_000,
        );
        contactSheetPath = options.contactSheetPath;
      } catch {
        contactSheetPath = null;
      }
    }

    const failed = gate.checks.filter((check) => !check.pass);
    return {
      status: gate.pass ? 'pass' : 'fail',
      detail: gate.pass
        ? 'Export preset QA passed (1080x1920, H.264, 30fps CFR, AAC 48kHz). Human approval still required.'
        : `Export preset QA failed: ${failed.map((c) => `${c.name} (${c.detail})`).join('; ')}`,
      checks: gate.checks,
      probe,
      blackSegments: black,
      freezeSegments: freeze,
      silenceSegments: silence,
      presetOutputPath,
      contactSheetPath,
    };
  } catch (err) {
    return emptyQa(
      'error',
      `Export QA wiring error: ${err instanceof Error ? err.message : 'unknown error'} — render itself is unaffected.`,
    );
  }
}

/* ------------------------------------------------------------------ */
/* 2. Licence gate before export / publish preparation                 */
/* ------------------------------------------------------------------ */

export interface LicenceWiringResult {
  decision: 'disabled' | 'allow' | 'warn' | 'block';
  detail: string;
  gate: LicenceGateResult | null;
}

/**
 * Check the run's referenced materials against the licence
 * register. Flag off: disabled, no decision. Agency mode blocks on
 * any non-ok asset (unknown / EXAMPLE / missing proof); personal
 * mode warns with reasons disclosed. A missing register file while
 * the flag is on blocks agency (nothing is cleared) and warns
 * personal — honestly, by name.
 */
export function runLicenceWiring(options: {
  assets: AssetToCheck[];
  mode: 'agency' | 'personal';
  env?: Record<string, string | undefined>;
  registerCsvText?: string;
}): LicenceWiringResult {
  const env = options.env ?? process.env;
  if (!isAdapterEnabled('licenceGate', env)) {
    return { decision: 'disabled', detail: disabledStatus('licenceGate').detail, gate: null };
  }
  if (options.assets.length === 0) {
    return {
      decision: 'allow',
      detail: 'No referenced external assets to licence-check. Human approval still required.',
      gate: null,
    };
  }
  const gateMode = options.mode === 'agency' ? 'block' : 'warn';
  let registerText = options.registerCsvText;
  if (registerText === undefined) {
    const registerPath = licenceRegisterPath(env);
    if (!fs.existsSync(registerPath)) {
      return {
        decision: gateMode,
        detail: `Licence register not found at ${registerPath} — no asset is cleared. Set PROOFCUT_LICENCE_REGISTER or create the register.`,
        gate: null,
      };
    }
    registerText = fs.readFileSync(registerPath, 'utf8');
  }
  const gate = runLicenceGate(options.assets, registerText, { env, mode: gateMode });
  return { decision: gate.decision, detail: gate.detail, gate };
}

/** Map workspace materials to licence-check assets. */
export function materialsToLicenceAssets(
  materials: Array<Record<string, unknown>>,
  referencedIds: string[],
): AssetToCheck[] {
  const wanted = new Set(referencedIds);
  return materials
    .filter((m) => typeof m?.id === 'string' && wanted.has(m.id as string))
    .map((m) => ({
      assetName: String(m.title ?? m.name ?? m.id),
      sourceUrl:
        typeof m.sourcePageUrl === 'string' && m.sourcePageUrl
          ? m.sourcePageUrl
          : typeof m.sourceUrl === 'string' && m.sourceUrl
            ? m.sourceUrl
            : undefined,
      assetType: typeof m.kind === 'string' ? m.kind : undefined,
    }));
}

/* ------------------------------------------------------------------ */
/* 3. Per-render logging                                               */
/* ------------------------------------------------------------------ */

export function runRenderLogWiring(
  record: RenderRecord,
  env: Record<string, string | undefined> = process.env,
): AppendResult {
  if (!isAdapterEnabled('renderLog', env)) {
    return { status: 'disabled', detail: disabledStatus('renderLog').detail };
  }
  const logPath = experimentLogPath(env);
  try {
    fs.mkdirSync(path.dirname(logPath), { recursive: true });
  } catch {
    // appendRenderLog reports the write error honestly.
  }
  return appendRenderLog(logPath, record, { env });
}

/* ------------------------------------------------------------------ */
/* 4. Caption rung: faster-whisper runner injection                    */
/* ------------------------------------------------------------------ */

/**
 * Python snippet executed inside the user's venv. Reads one JSON
 * request on stdin, prints one JSON result. compute_type float32:
 * int8 is unsupported on ARM64 ctranslate2 (verified on the PC,
 * 31 Dec 2026). Word timestamps on, VAD on.
 */
export const FASTER_WHISPER_SCRIPT = `
import json, sys
req = json.load(sys.stdin)
from faster_whisper import WhisperModel
model = WhisperModel(req["model"], device="cpu", compute_type="float32")
segments, info = model.transcribe(
    req["inputPath"],
    language=req.get("language"),
    task="transcribe",
    word_timestamps=True,
    vad_filter=True,
)
out = {"language": getattr(info, "language", None), "segments": []}
for seg in segments:
    out["segments"].append({
        "text": seg.text,
        "words": [
            {"word": w.word, "start": w.start, "end": w.end, "probability": w.probability}
            for w in (seg.words or [])
        ],
    })
print(json.dumps(out))
`.trim();

export function fasterWhisperPythonPath(
  env: Record<string, string | undefined> = process.env,
): string | null {
  const explicit = env.PROOFCUT_FASTER_WHISPER_PYTHON?.trim();
  if (explicit) return fs.existsSync(explicit) ? explicit : null;
  const venv = env.PROOFCUT_VIDEO_TOOLS_VENV?.trim();
  if (!venv) return null;
  const candidates = [
    path.join(venv, 'Scripts', 'python.exe'),
    path.join(venv, 'bin', 'python'),
    path.join(venv, 'bin', 'python3'),
  ];
  return candidates.find((candidate) => fs.existsSync(candidate)) ?? null;
}

/**
 * Build the faster-whisper runner from env configuration, or
 * undefined when no venv python is configured/found (clean skip,
 * honest `missing` status from the provider). Configure with
 * PROOFCUT_FASTER_WHISPER_PYTHON=<venv python> or
 * PROOFCUT_VIDEO_TOOLS_VENV=<venv dir> (PC: C:\\Users\\naman\\video-tools-venv).
 */
export function resolveFasterWhisperRunner(
  env: Record<string, string | undefined> = process.env,
  spawnImpl?: (
    python: string,
    request: FasterWhisperRequest,
  ) => Promise<FasterWhisperRaw>,
): FasterWhisperRunner | undefined {
  const python = fasterWhisperPythonPath(env);
  if (!python) return undefined;
  if (spawnImpl) return (request) => spawnImpl(python, request);
  return (request) =>
    new Promise<FasterWhisperRaw>((resolve, reject) => {
      const child = execFile(
        python,
        ['-c', FASTER_WHISPER_SCRIPT],
        { timeout: 15 * 60_000, maxBuffer: 32 * 1024 * 1024 },
        (error, stdout, stderr) => {
          if (error) {
            reject(new Error(`faster-whisper venv failed: ${String(stderr).slice(-400) || error.message}`));
            return;
          }
          try {
            resolve(JSON.parse(String(stdout)) as FasterWhisperRaw);
          } catch {
            reject(new Error('faster-whisper venv returned unparseable output'));
          }
        },
      );
      child.stdin?.end(JSON.stringify(request));
    });
}

/** Caption provider with the env-resolved runner injected. */
export function wiredFasterWhisperProvider(
  env: Record<string, string | undefined> = process.env,
) {
  return createFasterWhisperProvider({
    env,
    runner: resolveFasterWhisperRunner(env),
    model: env.PROOFCUT_FASTER_WHISPER_MODEL?.trim() || 'small',
  });
}
