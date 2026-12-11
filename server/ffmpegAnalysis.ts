/**
 * FFmpeg analysis pack (specialist-tools adoption #1, 11 Dec 2026).
 * Pure parsers + argument builders for scdet / silencedetect /
 * blackdetect / loudnorm. LGPL core filters only: GPL filters
 * (cropdetect, eq, hqdn3d, delogo) and --enable-nonfree builds are
 * excluded so a bundled FFmpeg stays redistributable. No claims are
 * made from these parsers until golden-clip precision/recall runs.
 */

export const ALLOWED_ANALYSIS_FILTERS = ['scdet', 'silencedetect', 'blackdetect', 'loudnorm', 'astats'] as const;
export const GPL_FILTERS_EXCLUDED = ['cropdetect', 'eq', 'hqdn3d', 'delogo'] as const;

export function assertAllowedFilter(filter: string): string {
  const name = filter.split('=')[0].trim();
  if ((GPL_FILTERS_EXCLUDED as readonly string[]).includes(name)) {
    throw new Error(`FFmpeg filter "${name}" is GPL — excluded from ProofCut's LGPL-safe allowlist`);
  }
  if (!(ALLOWED_ANALYSIS_FILTERS as readonly string[]).includes(name)) {
    throw new Error(`FFmpeg filter "${name}" is not in the analysis allowlist`);
  }
  return filter;
}

export interface SceneCut { timeSec: number; score: number }
export interface SilenceSpan { startSec: number; endSec: number | null; durationSec: number | null }
export interface BlackSpan { startSec: number; endSec: number; durationSec: number }

/** Parse `scdet` lavfi metadata lines from ffmpeg stderr. */
export function parseScdet(stderr: string): SceneCut[] {
  const cuts: SceneCut[] = [];
  const re = /lavfi\.scd\.time:\s*([\d.]+)[\s\S]*?lavfi\.scd\.score:\s*([\d.]+)/g;
  // scdet prints time and score on adjacent metadata lines per frame;
  // pair them in order when the combined pattern does not match.
  let m: RegExpExecArray | null;
  while ((m = re.exec(stderr)) !== null) cuts.push({ timeSec: Number(m[1]), score: Number(m[2]) });
  if (cuts.length) return cuts;
  const times = [...stderr.matchAll(/lavfi\.scd\.time:\s*([\d.]+)/g)].map((x) => Number(x[1]));
  const scores = [...stderr.matchAll(/lavfi\.scd\.score:\s*([\d.]+)/g)].map((x) => Number(x[1]));
  return times.map((t, i) => ({ timeSec: t, score: scores[i] ?? 0 }));
}

export function parseSilencedetect(stderr: string): SilenceSpan[] {
  const spans: SilenceSpan[] = [];
  let open: number | null = null;
  for (const line of stderr.split('\n')) {
    const start = line.match(/silence_start:\s*([\d.]+)/);
    const end = line.match(/silence_end:\s*([\d.]+)\s*\|\s*silence_duration:\s*([\d.]+)/);
    if (start) open = Number(start[1]);
    if (end) {
      spans.push({ startSec: open ?? 0, endSec: Number(end[1]), durationSec: Number(end[2]) });
      open = null;
    }
  }
  if (open != null) spans.push({ startSec: open, endSec: null, durationSec: null });
  return spans;
}

export function parseBlackdetect(stderr: string): BlackSpan[] {
  return [...stderr.matchAll(/black_start:([\d.]+)\s+black_end:([\d.]+)\s+black_duration:([\d.]+)/g)]
    .map((m) => ({ startSec: Number(m[1]), endSec: Number(m[2]), durationSec: Number(m[3]) }));
}

export interface LoudnormMeasure {
  inputI: number; inputTp: number; inputLra: number; inputThresh: number; targetOffset: number;
}

/** Parse the JSON block loudnorm print_format=json emits on stderr. */
export function parseLoudnormJson(stderr: string): LoudnormMeasure | null {
  const start = stderr.lastIndexOf('{');
  const end = stderr.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    const j = JSON.parse(stderr.slice(start, end + 1)) as Record<string, string>;
    const num = (k: string) => Number(j[k]);
    if (![num('input_i'), num('input_tp')].every(Number.isFinite)) return null;
    return {
      inputI: num('input_i'), inputTp: num('input_tp'), inputLra: num('input_lra'),
      inputThresh: num('input_thresh'), targetOffset: num('target_offset'),
    };
  } catch { return null; }
}

/** Two-pass loudnorm: measure first, then apply with measured values. */
export function loudnormMeasureArgs(input: string): string[] {
  return ['-hide_banner', '-i', input, '-vn', '-af', assertAllowedFilter('loudnorm=I=-14:TP=-1:LRA=11:print_format=json'), '-f', 'null', '-'];
}
export function loudnormApplyFilter(m: LoudnormMeasure): string {
  return assertAllowedFilter(
    `loudnorm=I=-14:TP=-1:LRA=11:measured_I=${m.inputI}:measured_TP=${m.inputTp}:measured_LRA=${m.inputLra}:measured_thresh=${m.inputThresh}:offset=${m.targetOffset}:linear=true`,
  );
}

export function analysisArgs(input: string, opts: { sceneThreshold?: number; silenceDb?: number; silenceMinSec?: number } = {}): string[] {
  const vf = [assertAllowedFilter(`scdet=threshold=${opts.sceneThreshold ?? 10}`), assertAllowedFilter('blackdetect=d=0.5:pix_th=0.10')].join(',');
  const af = assertAllowedFilter(`silencedetect=noise=${opts.silenceDb ?? -35}dB:d=${opts.silenceMinSec ?? 0.5}`);
  return ['-hide_banner', '-i', input, '-vf', vf, '-af', af, '-f', 'null', '-'];
}

export interface AnalysisSummary {
  cuts: SceneCut[]; avgShotSec: number | null; silence: SilenceSpan[]; totalSilenceSec: number; black: BlackSpan[];
}
export function summarizeAnalysis(stderr: string, durationSec: number): AnalysisSummary {
  const cuts = parseScdet(stderr);
  const silence = parseSilencedetect(stderr);
  return {
    cuts,
    avgShotSec: durationSec > 0 ? Math.round((durationSec / (cuts.length + 1)) * 100) / 100 : null,
    silence,
    totalSilenceSec: Math.round(silence.reduce((a, s) => a + (s.durationSec ?? 0), 0) * 100) / 100,
    black: parseBlackdetect(stderr),
  };
}
