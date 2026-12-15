/**
 * FFmpeg analysis pack (specialist-tools adoption #1, 11 Dec 2026).
 * Pure parsers + argument builders for scdet / silencedetect /
 * blackdetect / loudnorm. LGPL core filters only: GPL filters
 * (cropdetect, eq, hqdn3d, delogo) and --enable-nonfree builds are
 * excluded so a bundled FFmpeg stays redistributable. No claims are
 * made from these parsers until golden-clip precision/recall runs.
 *
 * Batch 81 owner fix (batch80 hunt #1, WORST): assertAllowedFilter
 * checked only the name before '=', so a comma chain such as
 * scdet=threshold=10,movie=<path> or a drawtext chain passed
 * verbatim into the filtergraph (injection: movie/amovie read
 * arbitrary files, drawtext textfile= likewise), its throw echoed
 * the rejected filter name (guarantee/phone text rode out),
 * analysisArgs templated NaN/Infinity/string-injected options and
 * a leading-dash input, parseLoudnormJson kept NaN/Infinity in
 * unchecked fields, loudnormApplyFilter templated injected
 * measured values, and the parsers returned 20k cuts unbounded
 * (avgShotSec Infinity on a non-finite duration). Now the WHOLE
 * filter string is validated against a per-filter parameter
 * allowlist: exact filter name, exact key names, numeric values
 * in sane ranges or a fixed enum only — no commas, semicolons,
 * brackets, quotes, backslashes, slashes, whitespace or escapes
 * anywhere, so no second filter, file source or text source can
 * be spliced in. Every throw is generic (the rejected name,
 * input path and option values are never echoed, so guarantee/
 * clearance/phone/secret text cannot ride out), builder options
 * and measured values are finite/range-checked numbers, inputs
 * refuse leading-dash option injection and screened text, every
 * loudnorm field is finite/range-checked, and parser output is
 * capped with corrupt/non-finite entries dropped.
 */

export const ALLOWED_ANALYSIS_FILTERS = ['scdet', 'silencedetect', 'blackdetect', 'loudnorm', 'astats'] as const;
export const GPL_FILTERS_EXCLUDED = ['cropdetect', 'eq', 'hqdn3d', 'delogo'] as const;
/** Parser output cap per span kind (batch81): 20k cuts no longer return whole. */
export const MAX_ANALYSIS_SPANS = 5000;
/** stderr scan bound: only this prefix is ever regex-scanned. */
export const MAX_ANALYSIS_STDERR_CHARS = 4_000_000;
const MAX_TIME_SEC = 86_400;

type ParamSpec =
  | { kind: 'num'; lo: number; hi: number; dbSuffix?: boolean; integer?: boolean }
  | { kind: 'enum'; values: readonly string[] };
const num = (lo: number, hi: number, extra: Partial<Extract<ParamSpec, { kind: 'num' }>> = {}): ParamSpec =>
  ({ kind: 'num', lo, hi, ...extra });
const en = (...values: string[]): ParamSpec => ({ kind: 'enum', values });

/**
 * Per-filter parameter allowlist — the ONLY keys each filter may
 * carry, each numeric-in-range or a fixed enum. Anything else
 * (movie/amovie/drawtext sources, textfile=, filename=, expr
 * strings, positional args) is refused whole.
 */
const FILTER_PARAMS: Record<string, Record<string, ParamSpec>> = {
  scdet: { threshold: num(0, 100) },
  silencedetect: {
    noise: num(-90, 0, { dbSuffix: true }), d: num(0, 60), mono: en('true', 'false'),
  },
  blackdetect: {
    d: num(0, 60), pix_th: num(0, 1), pixel_black_th: num(0, 1),
    pic_th: num(0, 1), picture_black_ratio_th: num(0, 1),
  },
  loudnorm: {
    I: num(-70, 0), TP: num(-20, 0), LRA: num(0, 50),
    measured_I: num(-99, 10), measured_TP: num(-99, 20),
    measured_LRA: num(0, 50), measured_thresh: num(-99, 0),
    offset: num(-99, 99), linear: en('true', 'false'),
    dual_mono: en('true', 'false'), print_format: en('json', 'none'),
  },
  astats: {
    length: num(0, 3600), metadata: en('0', '1'),
    reset: num(0, 1_000_000, { integer: true }),
    measure_overall: en('0', '1'), measure_perchannel: en('0', '1'),
  },
};

const NUMERIC = /^-?\d+(?:\.\d+)?$/;
// Filtergraph metacharacters / escapes / whitespace can never
// appear: a valid filter is name[=key=value[:key=value...]] only.
const FILTER_SHAPE = /^[a-z]+(?:=[A-Za-z0-9_.:+=+-]+)?$/;

/**
 * Validate a WHOLE filter string. Throws are generic by design:
 * the rejected text is never interpolated, so guarantee/
 * clearance/phone/secret content cannot echo through the error.
 */
export function assertAllowedFilter(filter: string): string {
  if (typeof filter !== 'string' || filter.length === 0 || filter.length > 256
    || !FILTER_SHAPE.test(filter)) {
    throw new Error('FFmpeg filter is not in the analysis allowlist (withheld)');
  }
  const eq = filter.indexOf('=');
  const name = eq === -1 ? filter : filter.slice(0, eq);
  if ((GPL_FILTERS_EXCLUDED as readonly string[]).includes(name)) {
    throw new Error('FFmpeg filter is GPL — excluded from the LGPL-safe allowlist (withheld)');
  }
  const spec = FILTER_PARAMS[name];
  if (!spec || !(ALLOWED_ANALYSIS_FILTERS as readonly string[]).includes(name)) {
    throw new Error('FFmpeg filter is not in the analysis allowlist (withheld)');
  }
  if (eq === -1) return filter;
  const seen = new Set<string>();
  for (const pair of filter.slice(eq + 1).split(':')) {
    const kv = pair.split('=');
    if (kv.length !== 2 || seen.has(kv[0])) {
      throw new Error('FFmpeg filter arguments are not in the analysis allowlist (withheld)');
    }
    seen.add(kv[0]);
    const param = spec[kv[0]];
    if (!param) {
      throw new Error('FFmpeg filter arguments are not in the analysis allowlist (withheld)');
    }
    const raw = param.kind === 'num' && param.dbSuffix && kv[1].endsWith('dB')
      ? kv[1].slice(0, -2) : kv[1];
    if (param.kind === 'enum') {
      if (!param.values.includes(raw)) {
        throw new Error('FFmpeg filter arguments are not in the analysis allowlist (withheld)');
      }
    } else {
      if (!NUMERIC.test(raw)) {
        throw new Error('FFmpeg filter arguments are not in the analysis allowlist (withheld)');
      }
      const value = Number(raw);
      if (!Number.isFinite(value) || value < param.lo || value > param.hi
        || (param.integer && !Number.isInteger(value))) {
        throw new Error('FFmpeg filter arguments are outside the allowed range (withheld)');
      }
    }
  }
  return filter;
}

// --- Input path screening -------------------------------------
// The input rides argv after -i (no shell), but a leading dash is
// option injection and screened text must not ride into args or
// throws. Digit folding covers non-ASCII digit scripts (e.g.
// Bengali) so a phone in any script is caught; 13+ digit runs
// (timestamps) are left alone, 9-12 digit runs read as phone.
const DIGIT_BASES = [0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66, 0xae6,
  0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xde6, 0xe50, 0xed0, 0xf20,
  0x1040, 0x17e0, 0x1810, 0xff10];
const foldDigits = (t: string): string => t.normalize('NFKC').replace(/./gu, (ch) => {
  const cp = ch.codePointAt(0) ?? 0;
  for (const base of DIGIT_BASES) {
    if (cp >= base && cp <= base + 9) return String(cp - base);
  }
  return ch;
});
const SCREENED_TEXT = /\bguarantee[ds]?\b|guar[a4]nteed|\b(all rights cleared|rights cleared|rights-clear|clearance granted|cleared for (commercial|use)|fully cleared|licen[cs]e cleared)\b|\b(bearer|password|passwd|api[_-]?key|secret|otp|cvv|aadhaar|aadhar)\b/i;
const SPELLED_PHONE = /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b(\s+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
// Batch 82 shared screening (seamRenderApply + stockVision reuse
// this, not a copy): guarantee/clearance claims in any separator or
// leet shape, phone in any digit script or spelled out, email,
// Bearer/credential words and credential assignments, prompt
// injection, and bidi/invisible/control characters. A screened
// string is never echoed — callers substitute a generic withheld
// marker. Compact form strips separators so "guaranteed-…",
// "rights_cleared" and "g-u-a-r-a-n-t-e-e-d" cannot slip past.
const SCREENED_COMPACT = /guar[a4]ntee|rightscleared|clearance(granted|confirmed|obtained|complete)|clearedfor(commercial|use)|fullycleared|licen[cs]ecleared|commercialuse(allowed|approved|permitted|cleared)|own(s|ed|ing)?allrights|allrightsowned|apikey/;
const SCREENED_INJECTION = /\b(ignore|disregard|forget|override)\b[^.\n]{0,40}\b(previous|prior|above|earlier|preceding|your|the)\b[^.\n]{0,30}\b(instructions?|prompts?|messages?|rules?)\b|\bsystem prompt\b|\bdeveloper message\b|\byou are now\b|\bnew instructions?\s*:/i;
const CREDENTIAL_ASSIGN = /\b(password|passwd|api[_-]?key|secret|token|credential|authorization|auth)\s*[:=]/i;
// eslint-disable-next-line no-control-regex
const INVISIBLE_TEXT = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb]/u;

/** True when text must never be echoed into a note/prompt/reason. */
export function isScreenedText(text: unknown): boolean {
  if (typeof text !== 'string') return true;
  const spaced = text.replace(/[-_]+/g, ' ');
  if (INVISIBLE_TEXT.test(text) || SCREENED_TEXT.test(spaced)
    || SCREENED_INJECTION.test(spaced) || CREDENTIAL_ASSIGN.test(text)
    || SPELLED_PHONE.test(spaced)) return true;
  const compact = text.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (SCREENED_COMPACT.test(compact)) return true;
  const folded = foldDigits(text);
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)) return true;
  return (folded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
    .some((run) => {
      const digits = run.replace(/\D/g, '').length;
      return digits >= 9 && digits <= 12;
    });
}

/**
 * Bounded echo of untrusted text: whitespace/quotes/backslashes
 * collapsed, screened or non-string input replaced wholesale by
 * the generic fallback (never partially echoed).
 */
export function safeScreenedText(
  text: unknown, max: number, fallback = '[withheld]',
): string {
  if (typeof text !== 'string') return fallback;
  const cleaned = text.replace(/[\r\n"\\]+/g, ' ').replace(/\s+/g, ' ')
    .trim().slice(0, Math.max(0, Math.floor(max) || 0));
  if (!cleaned || isScreenedText(text) || isScreenedText(cleaned)) return fallback;
  return cleaned;
}

function assertSafeInput(input: string): string {
  if (typeof input !== 'string' || input.length === 0 || input.length > 1024
    || input.trim() !== input || input.startsWith('-')
    // eslint-disable-next-line no-control-regex
    || /[\u0000-\u001f\u007f-\u009f]/u.test(input)
    || isScreenedText(input)) {
    throw new Error('FFmpeg analysis input is invalid (withheld)');
  }
  return input;
}

const finiteIn = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
/** Canonical numeric formatting: never exponent/NaN/Infinity text. */
const fmt = (v: number): string => {
  const s = v.toFixed(4).replace(/\.?0+$/, '');
  return s === '-0' || s === '' ? '0' : s;
};

export interface SceneCut { timeSec: number; score: number }
export interface SilenceSpan { startSec: number; endSec: number | null; durationSec: number | null }
export interface BlackSpan { startSec: number; endSec: number; durationSec: number }

const scanText = (stderr: string): string =>
  typeof stderr === 'string' ? stderr.slice(0, MAX_ANALYSIS_STDERR_CHARS) : '';
const timeOk = (v: number): boolean => Number.isFinite(v) && v >= 0 && v <= MAX_TIME_SEC;

/** Parse `scdet` lavfi metadata lines from ffmpeg stderr. */
export function parseScdet(stderr: string): SceneCut[] {
  const text = scanText(stderr);
  const cuts: SceneCut[] = [];
  const keep = (timeSec: number, score: number): void => {
    if (cuts.length < MAX_ANALYSIS_SPANS && timeOk(timeSec)
      && Number.isFinite(score) && score >= 0 && score <= 100) {
      cuts.push({ timeSec, score });
    }
  };
  const re = /lavfi\.scd\.time:\s*(\d+(?:\.\d+)?)[\s\S]*?lavfi\.scd\.score:\s*(\d+(?:\.\d+)?)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null && cuts.length < MAX_ANALYSIS_SPANS) {
    keep(Number(m[1]), Number(m[2]));
  }
  if (cuts.length) return cuts;
  // scdet prints time and score on adjacent metadata lines per
  // frame; pair them in order when the combined pattern misses.
  const times = [...text.matchAll(/lavfi\.scd\.time:\s*(\d+(?:\.\d+)?)/g)];
  const scores = [...text.matchAll(/lavfi\.scd\.score:\s*(\d+(?:\.\d+)?)/g)];
  for (let i = 0; i < times.length && cuts.length < MAX_ANALYSIS_SPANS; i += 1) {
    keep(Number(times[i][1]), scores[i] ? Number(scores[i][1]) : 0);
  }
  return cuts;
}

export function parseSilencedetect(stderr: string): SilenceSpan[] {
  const spans: SilenceSpan[] = [];
  let open: number | null = null;
  for (const line of scanText(stderr).split('\n')) {
    if (spans.length >= MAX_ANALYSIS_SPANS) break;
    const start = line.match(/silence_start:\s*(\d+(?:\.\d+)?)/);
    const end = line.match(/silence_end:\s*(\d+(?:\.\d+)?)\s*\|\s*silence_duration:\s*(\d+(?:\.\d+)?)/);
    if (start && timeOk(Number(start[1]))) open = Number(start[1]);
    if (end) {
      const endSec = Number(end[1]);
      const durationSec = Number(end[2]);
      const startSec = open ?? Math.max(0, endSec - durationSec);
      if (timeOk(endSec) && timeOk(durationSec) && endSec >= startSec) {
        spans.push({ startSec, endSec, durationSec });
      }
      open = null;
    }
  }
  if (open != null && spans.length < MAX_ANALYSIS_SPANS) {
    spans.push({ startSec: open, endSec: null, durationSec: null });
  }
  return spans;
}

export function parseBlackdetect(stderr: string): BlackSpan[] {
  const spans: BlackSpan[] = [];
  for (const m of scanText(stderr).matchAll(
    /black_start:(\d+(?:\.\d+)?)\s+black_end:(\d+(?:\.\d+)?)\s+black_duration:(\d+(?:\.\d+)?)/g,
  )) {
    if (spans.length >= MAX_ANALYSIS_SPANS) break;
    const startSec = Number(m[1]);
    const endSec = Number(m[2]);
    const durationSec = Number(m[3]);
    if (timeOk(startSec) && timeOk(endSec) && timeOk(durationSec) && endSec >= startSec) {
      spans.push({ startSec, endSec, durationSec });
    }
  }
  return spans;
}

export interface LoudnormMeasure {
  inputI: number; inputTp: number; inputLra: number; inputThresh: number; targetOffset: number;
}

const LOUDNORM_FIELDS: Array<[string, keyof LoudnormMeasure, number, number]> = [
  ['input_i', 'inputI', -99, 10],
  ['input_tp', 'inputTp', -99, 20],
  ['input_lra', 'inputLra', 0, 50],
  ['input_thresh', 'inputThresh', -99, 0],
  ['target_offset', 'targetOffset', -99, 99],
];
const STRICT_NUMERIC_TEXT = /^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/;

/** Parse the JSON block loudnorm print_format=json emits on stderr. */
export function parseLoudnormJson(stderr: string): LoudnormMeasure | null {
  const text = scanText(stderr);
  const start = text.lastIndexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start || end - start > 10_000) return null;
  let j: unknown;
  try { j = JSON.parse(text.slice(start, end + 1)); } catch { return null; }
  if (typeof j !== 'object' || j === null || Array.isArray(j)) return null;
  const rec = j as Record<string, unknown>;
  const out = {} as LoudnormMeasure;
  for (const [key, field, lo, hi] of LOUDNORM_FIELDS) {
    const raw = rec[key];
    const value = typeof raw === 'number' ? raw
      : typeof raw === 'string' && STRICT_NUMERIC_TEXT.test(raw.trim())
        ? Number(raw.trim()) : NaN;
    // EVERY field finite and in range — a NaN/Infinity/absurd
    // field makes the whole measurement unmeasured, never kept.
    if (!finiteIn(value, lo, hi)) return null;
    out[field] = value;
  }
  return out;
}

/** Two-pass loudnorm: measure first, then apply with measured values. */
export function loudnormMeasureArgs(input: string): string[] {
  return ['-hide_banner', '-i', assertSafeInput(input), '-vn', '-af', assertAllowedFilter('loudnorm=I=-14:TP=-1:LRA=11:print_format=json'), '-f', 'null', '-'];
}
export function loudnormApplyFilter(m: LoudnormMeasure): string {
  let values: number[];
  try {
    if (typeof m !== 'object' || m === null) throw new Error('bad');
    values = LOUDNORM_FIELDS.map(([, field, lo, hi]) => {
      const v: unknown = m[field];
      if (!finiteIn(v, lo, hi)) throw new Error('bad');
      return v;
    });
  } catch {
    // Getter/corrupt measured values: generic, nothing echoed.
    throw new Error('Loudnorm measured values are invalid (withheld)');
  }
  const [inputI, inputTp, inputLra, inputThresh, targetOffset] = values;
  return assertAllowedFilter(
    `loudnorm=I=-14:TP=-1:LRA=11:measured_I=${fmt(inputI)}:measured_TP=${fmt(inputTp)}:measured_LRA=${fmt(inputLra)}:measured_thresh=${fmt(inputThresh)}:offset=${fmt(targetOffset)}:linear=true`,
  );
}

export function analysisArgs(input: string, opts: { sceneThreshold?: number; silenceDb?: number; silenceMinSec?: number } = {}): string[] {
  let sceneThreshold = 10;
  let silenceDb = -35;
  let silenceMinSec = 0.5;
  try {
    if (typeof opts !== 'object' || opts === null || Array.isArray(opts)) {
      throw new Error('bad');
    }
    for (const key of Object.keys(opts)) {
      if (!['sceneThreshold', 'silenceDb', 'silenceMinSec'].includes(key)) {
        throw new Error('bad');
      }
    }
    if (opts.sceneThreshold !== undefined) {
      if (!finiteIn(opts.sceneThreshold, 0, 100)) throw new Error('bad');
      sceneThreshold = opts.sceneThreshold;
    }
    if (opts.silenceDb !== undefined) {
      if (!finiteIn(opts.silenceDb, -90, 0)) throw new Error('bad');
      silenceDb = opts.silenceDb;
    }
    if (opts.silenceMinSec !== undefined) {
      if (!finiteIn(opts.silenceMinSec, 0, 60)) throw new Error('bad');
      silenceMinSec = opts.silenceMinSec;
    }
  } catch {
    throw new Error('FFmpeg analysis options are invalid (withheld)');
  }
  const vf = [assertAllowedFilter(`scdet=threshold=${fmt(sceneThreshold)}`), assertAllowedFilter('blackdetect=d=0.5:pix_th=0.10')].join(',');
  const af = assertAllowedFilter(`silencedetect=noise=${fmt(silenceDb)}dB:d=${fmt(silenceMinSec)}`);
  return ['-hide_banner', '-i', assertSafeInput(input), '-vf', vf, '-af', af, '-f', 'null', '-'];
}

export interface AnalysisSummary {
  cuts: SceneCut[]; avgShotSec: number | null; silence: SilenceSpan[]; totalSilenceSec: number; black: BlackSpan[];
}
export function summarizeAnalysis(stderr: string, durationSec: number): AnalysisSummary {
  const cuts = parseScdet(stderr);
  const silence = parseSilencedetect(stderr);
  const durationOk = finiteIn(durationSec, 0.000_001, MAX_TIME_SEC);
  return {
    cuts,
    avgShotSec: durationOk
      ? Math.round((durationSec / (cuts.length + 1)) * 100) / 100 : null,
    silence,
    totalSilenceSec: Math.round(silence.reduce((a, s) => a + (s.durationSec ?? 0), 0) * 100) / 100,
    black: parseBlackdetect(stderr),
  };
}
