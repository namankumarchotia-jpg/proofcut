/**
 * Batch 24C — problem-hunt guards (dry, local, no quota/publish).
 *
 * Audit findings this module guards (14 Dec 2026):
 *  1. Figure provenance: the only invented-figure checks were inside
 *     repair validators (firstSecondStake/stanceRepair, exact digit-token
 *     string match) and scriptToVideo's on-screen guard (value-only,
 *     unit-blind, spoken/spelled figures unchecked, small counts and
 *     years skipped by parseBuyerFigures). No whole-script checker
 *     traced every figure to buyerDetail/brief. Exact-string matching
 *     false-blocks legitimate reformats (₹40,000 -> 40k / forty thousand
 *     / 1.5 lakh -> 150000) while value-only matching false-passes unit
 *     swaps (₹40,000 -> 40,000% / $40,000).
 *  2. Retention cliffs: predictRetentionCliffs carries a heuristic
 *     label but no weights version, no calibration-n disclosure, and
 *     nothing stops a caller presenting hazard as a probability or a
 *     measured drop. NaN beat times silently produce no cliff.
 *  3. Caption accessibility: empty cue list and empty cue text pass
 *     vacuously; nested overlaps flag only the outer cue; UTF-16
 *     length inflates emoji/combining text; bidi controls unchecked;
 *     supplied-but-unparseable colours only warn.
 *  4. Export presets: PLATFORM_PRESETS insets sit INSIDE the in-tree
 *     SAFE_ZONES (brainRules) on several sides, so text placed to the
 *     preset edge can be occluded by platform UI. Presets stay
 *     planning defaults; this audit flags the gap instead of silently
 *     trusting either table.
 *
 * Honesty: nothing here weakens a gate or judge. Untraced figures
 * block, weak traces warn, retention stays uncalibrated (n=0), preset
 * insets stay planning defaults. Outputs feed the human approval gate.
 */
import { SAFE_ZONES } from './brainRules';
import { contrastRatio, WCAG_AA_LARGE_OR_NON_TEXT, WCAG_AA_TEXT, type Rgb } from './contrast';
import {
  APPROVAL_GATE_NOTE, CAPTION_A11Y, CLIFF_THRESHOLD, CLIFF_WEIGHTS,
  PLATFORM_PRESETS, auditCaptionAccessibility, predictRetentionCliffs,
  type CaptionCue, type ExportPlatform, type ScriptBeat,
} from './reelFinishOptions';

export const BATCH24C_VERSION = 'batch24c-2026-12-14';

/* ================================================================== */
/* 1. Figure provenance                                                */
/* ================================================================== */

export const FIGURE_NORMALISATION_DISCLOSURE =
  'Normalisation (disclosed): commas/grouping ignored (40,000 = 40000 = 1,50,000-style Indian grouping by value); ' +
  'k=thousand, lakh/lac/L(with currency)=100000, crore/cr=10000000, million/m(with currency)=1000000, billion/b(with currency)=1000000000; ' +
  '₹/Rs/INR, $/USD, €/EUR, £/GBP are the same currency; % = percent; spelled numbers (forty thousand, thirteen, twenty percent) equal digit forms; ' +
  'bare 1900-2099 reads as a year/date, not an amount; ranges check both ends and share scale/unit (40-50k, 40-50%, 3-5 days, 40 to 50 percent); fractions check as values. ' +
  'Numeric dates read day/month/year; US-order (12/13/2026) and impossible dates (31 February, 31/02/2026) are flagged ambiguous, never read as fractions or rolled over. ' +
  'Unit rules: same value + same unit traces; same value with a unit added/dropped (40000 -> ₹40,000, 20% -> 20) is a WEAK trace (warn, human confirms); ' +
  'same value with a different unit/currency (₹40,000 -> $40,000, 3 days -> 3 weeks, 20% -> ₹20) does NOT trace. ' +
  'Ambiguous forms (40.000, invalid comma grouping, bare 1.5L/5m with no currency) never trace at a guessed scale. ' +
  'Known limits: ordinals (first/second) and idiom half/one-thing are not figures; a figure laundered into the brief itself cannot be caught here — the brief must be buyer-supplied.';

export interface ExtractedFigure {
  raw: string;
  value: number;
  /** 'inr'|'usd'|'eur'|'gbp'|'percent'|'multiple'|'fraction'|'date:year'|'date'|'plain:amount'|'plain:<unit>' */
  unitKey: string;
  ambiguous?: string;
  index: number;
}

const CURRENCY_OF: Record<string, string> = {
  '₹': 'inr', rs: 'inr', inr: 'inr', rupees: 'inr', rupee: 'inr',
  $: 'usd', usd: 'usd', dollars: 'usd', dollar: 'usd',
  '€': 'eur', eur: 'eur', '£': 'gbp', gbp: 'gbp',
};
const SCALE_OF: Record<string, number> = {
  k: 1e3, thousand: 1e3, lakh: 1e5, lakhs: 1e5, lac: 1e5, lacs: 1e5, l: 1e5,
  crore: 1e7, crores: 1e7, cr: 1e7, million: 1e6, m: 1e6, billion: 1e9, b: 1e9,
};
const UNIT_WORDS = new Set([
  'days', 'day', 'weeks', 'week', 'months', 'month', 'years', 'year',
  'hours', 'hour', 'minutes', 'minute', 'seconds', 'second', 'kg', 'km',
  'cm', 'mm', 'ml', 'litres', 'liters', 'grams', 'users', 'customers',
  'clients', 'subscribers', 'followers', 'views', 'sales', 'orders',
  'students', 'people', 'times',
]);
const canonUnit = (u: string) => (u.endsWith('s') ? u : `${u}s`);

function validGrouping(numRaw: string): boolean {
  const int = numRaw.split('.')[0];
  if (!int.includes(',')) return true;
  // Western 1,234,567 or Indian 12,34,567.
  return /^\d{1,3}(,\d{3})+$/.test(int) || /^\d{1,2}(,\d{2})*,\d{3}$/.test(int);
}

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8,
  sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
};

/** Extract every figure (digit, spelled, date, fraction, range end). */
export function extractFigures(text: string): ExtractedFigure[] {
  const src = text ?? '';
  const out: ExtractedFigure[] = [];
  const masked = src.split('');
  const mask = (a: number, b: number) => { for (let i = a; i < b; i++) masked[i] = ' '; };

  // Dates with month names / numeric d/m/y first, so day+year are one figure.
  const dateRes = [
    /\b(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?(?:\s+(\d{4}))?\b/gi,
    /\b(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?\b/gi,
    /\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/g,
  ];
  const daysInMonth = (month: number, year?: number) =>
    [31, year === undefined || (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)) ? 29 : 28,
     31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] ?? 0;
  const validDay = (day: number, month: number, year?: number) =>
    month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(month, year);
  for (const re of dateRes) {
    for (const m of src.matchAll(re)) {
      const g = m.slice(1);
      let day: number, month: number, year: number | undefined;
      let numeric = false;
      if (/^\d+$/.test(g[0]) && MONTHS[g[1]?.toLowerCase()]) { day = +g[0]; month = MONTHS[g[1].toLowerCase()]; year = g[2] ? +g[2] : undefined; }
      else if (MONTHS[g[0]?.toLowerCase()]) { month = MONTHS[g[0].toLowerCase()]; day = +g[1]; year = g[2] ? +g[2] : undefined; }
      else { day = +g[0]; month = +g[1]; year = +g[2]; numeric = true; }
      if (validDay(day, month, year)) {
        out.push({ raw: m[0], value: (year ?? 0) * 10000 + month * 100 + day, unitKey: 'date', index: m.index });
      } else if (numeric && validDay(month, day, year)) {
        // Only readable as month/day/year: flag the order, never let it
        // fall through to fraction + year.
        out.push({ raw: m[0], value: (year ?? 0) * 10000 + day * 100 + month, unitKey: 'date',
          ambiguous: `"${m[0]}" is not a day/month/year date; it reads as US month/day/year — date order unconfirmed, human must confirm`,
          index: m.index });
      } else {
        out.push({ raw: m[0], value: (year ?? 0) * 10000 + month * 100 + day, unitKey: 'date',
          ambiguous: `"${m[0]}" is an impossible calendar date — no such day; never rolled over or traced`,
          index: m.index });
      }
      mask(m.index, m.index + m[0].length);
    }
  }
  // Fractions.
  for (const m of masked.join('').matchAll(/\b(\d+)\s*\/\s*(\d+)\b/g)) {
    if (+m[2] === 0) continue;
    out.push({ raw: m[0], value: +m[1] / +m[2], unitKey: 'fraction', index: m.index });
    mask(m.index, m.index + m[0].length);
  }

  const work = masked.join('');
  // Digit figures, incl. ranges sharing a scale suffix (40-50k).
  const digitRe = /(?<![\d,])([-−])?\s?(₹|\$|€|£|\bRs\.?|\bINR\b|\bUSD\b|\bEUR\b|\bGBP\b)?\s?([-−](?=\d))?(\d[\d,]*(?:\.\d+)?)(\s?(?:lakh|lakhs|lac|lacs|crore|crores|million|billion|thousand)\b|(?:cr|k|m|b|l)\b)?(\s?%|\s?percent\b|\s?x\b)?/gi;
  const digitSpans: [number, number][] = [];
  for (const m of work.matchAll(digitRe)) {
    const [whole, signA, curRaw, signB, numRaw, scaleRaw, suffixRaw] = m;
    const base = Number(numRaw.replace(/,/g, ''));
    if (!Number.isFinite(base)) continue;
    const scaleWord = scaleRaw?.trim().toLowerCase();
    const suffix = suffixRaw?.trim().toLowerCase() ?? '';
    const currency = curRaw ? CURRENCY_OF[curRaw.trim().toLowerCase().replace(/\.$/, '')] : undefined;
    // Trailing unit / currency word ("40000 rupees", "3 days").
    const after = work.slice(m.index + whole.length);
    const unitM = !suffix ? /^\s([a-z]{2,12})\b/i.exec(after) : null;
    const unitWord = unitM && (CURRENCY_OF[unitM[1].toLowerCase()] ||
        (!scaleWord && UNIT_WORDS.has(unitM[1].toLowerCase())))
      ? unitM[1].toLowerCase() : '';
    const raw = whole.trim() + (unitWord ? ` ${unitM![1]}` : '');
    digitSpans.push([m.index, m.index + whole.length]);

    let ambiguous: string | undefined;
    if (!validGrouping(numRaw)) ambiguous = `invalid comma grouping "${numRaw}" — scale unknowable`;
    if (/^\d+\.\d{3}$/.test(numRaw) && !currency && !scaleWord && !suffix)
      ambiguous = `"${numRaw}" could be a decimal or a grouped thousand — scale unknowable`;
    if (scaleWord && ['l', 'm', 'b'].includes(scaleWord) && !currency)
      ambiguous = `bare "${scaleWord}" suffix with no currency (litres/metres/bytes?) — scale unknowable`;
    const charAfter = work[m.index + whole.length];
    if (!ambiguous && charAfter && /[a-z]/i.test(charAfter) && !scaleWord && !suffix && !unitWord)
      ambiguous = `unknown attached suffix in "${whole.trim()}${charAfter}…"`;

    const scale = scaleWord && !ambiguous ? SCALE_OF[scaleWord] ?? 1 : 1;
    const value = (signA || signB ? -1 : 1) * base * scale;
    let unitKey: string;
    if (suffix === '%' || suffix === 'percent') unitKey = 'percent';
    else if (suffix === 'x') unitKey = 'multiple';
    else if (currency) unitKey = currency;
    else if (unitWord && CURRENCY_OF[unitWord]) unitKey = CURRENCY_OF[unitWord];
    else if (unitWord) unitKey = `plain:${canonUnit(unitWord)}`;
    else if (!scaleWord && /^(19|20)\d{2}$/.test(numRaw)) unitKey = 'date:year';
    else unitKey = 'plain:amount';
    out.push({ raw, value, unitKey, ambiguous, index: m.index });
  }
  // Range scale sharing: "40-50k" — the 40 inherits k. Revalue a plain
  // figure immediately before "-<scaled figure>" when it has no own scale.
  for (const f of out) {
    const tail = work.slice(f.index + f.raw.length);
    const rm = /^\s*[-–—]\s*(?:₹|\$|€|£)?\s?\d[\d,]*(?:\.\d+)?\s?(lakh|lakhs|crore|crores|million|billion|thousand|cr|k)\b/i.exec(tail);
    if (rm && !f.ambiguous && f.unitKey !== 'percent' && !f.unitKey.startsWith('date')) {
      f.value *= SCALE_OF[rm[1].toLowerCase()] ?? 1;
      f.raw = `${f.raw} (range, scale shared)`;
      const second = out.find((g) => g.index > f.index && g.index - f.index <= 24 && g.unitKey === 'plain:amount');
      if (second && ['inr', 'usd', 'eur', 'gbp'].includes(f.unitKey)) second.unitKey = f.unitKey;
    }
  }

  // Spelled figures. Mask digit spans so "40 thousand" is not re-read.
  const wordWork = work.split('');
  for (const [a, b] of digitSpans) for (let i = a; i < b; i++) wordWork[i] = ' ';
  out.push(...extractSpelledFigures(wordWork.join('')));

  // Range unit sharing: "40-50%", "3-5 days", "40 to 50 percent",
  // "forty to fifty percent" — a plain first end inherits the second
  // end's unit when only a range connector sits between them.
  const byIndex = [...out].sort((a, b) => a.index - b.index);
  for (let i = 0; i + 1 < byIndex.length; i++) {
    const a = byIndex[i]; const b = byIndex[i + 1];
    if (a.ambiguous || b.ambiguous) continue;
    if (a.unitKey !== 'plain:amount') continue;
    if (b.unitKey === 'plain:amount' || b.unitKey === 'fraction' || b.unitKey.startsWith('date')) continue;
    // a.index may sit on a leading space the digit regex consumed;
    // locate the raw text itself before measuring the connector.
    const aRaw = a.raw.replace(/ \(range, .*\)$/, '');
    const aStart = src.indexOf(aRaw, a.index);
    if (aStart < 0) continue;
    const between = src.slice(aStart + aRaw.length, b.index);
    if (/^\s*(?:[-–—]|to)\s*$/i.test(between)) {
      a.unitKey = b.unitKey;
      a.raw = `${a.raw} (range, unit shared)`;
    }
  }
  return out.sort((a, b) => a.index - b.index);
}

const WORD_VALUES: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7,
  eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13,
  fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18,
  nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60,
  seventy: 70, eighty: 80, ninety: 90,
};
const WORD_SCALES: Record<string, number> = {
  hundred: 100, thousand: 1e3, lakh: 1e5, lakhs: 1e5, lac: 1e5, lacs: 1e5,
  crore: 1e7, crores: 1e7, million: 1e6, billion: 1e9,
};

function extractSpelledFigures(text: string): ExtractedFigure[] {
  const out: ExtractedFigure[] = [];
  const tokens = [...text.matchAll(/[a-z]+/gi)].map((m) => ({
    word: m[0].toLowerCase(), index: m.index, raw: m[0],
  }));
  let i = 0;
  while (i < tokens.length) {
    const t = tokens[i];
    if (t.word === 'double' || t.word === 'triple' || t.word === 'twice' || t.word === 'thrice') {
      out.push({ raw: t.raw, value: t.word === 'double' || t.word === 'twice' ? 2 : 3, unitKey: 'multiple', index: t.index });
      i++; continue;
    }
    const startsNumber = t.word in WORD_VALUES || t.word in WORD_SCALES ||
      (t.word === 'a' && tokens[i + 1] && (tokens[i + 1].word in WORD_SCALES));
    if (!startsNumber) { i++; continue; }
    // Parse a maximal number-word run (allow "and" inside: one hundred and five).
    let j = i; let current = 0; let total = 0; let sawScale = false; let sawValue = false;
    const words: string[] = [];
    while (j < tokens.length) {
      const w = tokens[j].word;
      if (w === 'and' && words.length && tokens[j + 1] &&
          (tokens[j + 1].word in WORD_VALUES)) { words.push(w); j++; continue; }
      if (w === 'a' && words.length === 0) { current = 1; sawValue = true; words.push(w); j++; continue; }
      if (w in WORD_VALUES) { current += WORD_VALUES[w]; sawValue = true; words.push(w); j++; continue; }
      if (w in WORD_SCALES) {
        const s = WORD_SCALES[w];
        if (s === 100) current = (current || 1) * 100;
        else { total += (current || 1) * s; current = 0; }
        sawScale = true; words.push(w); j++; continue;
      }
      break;
    }
    const value = total + current;
    const next = tokens[j]?.word ?? '';
    const prev = tokens[i - 1]?.word ?? '';
    let unitKey = 'plain:amount';
    if (next === 'percent') unitKey = 'percent';
    else if (CURRENCY_OF[next]) unitKey = CURRENCY_OF[next];
    else if (UNIT_WORDS.has(next)) unitKey = `plain:${canonUnit(next)}`;
    else if (CURRENCY_OF[prev]) unitKey = CURRENCY_OF[prev];
    // Idiom guard: a lone small word (one..ten) with no scale/unit/
    // percent is usually prose ("one thing"), not a figure. Disclosed.
    const loneSmall = !sawScale && value <= 10 && unitKey === 'plain:amount' && words.length === 1;
    if (sawValue && !loneSmall) {
      const endTok = tokens[j - 1];
      out.push({
        raw: text.slice(t.index, endTok.index + endTok.raw.length) +
          (unitKey !== 'plain:amount' && tokens[j] ? ` ${tokens[j].raw}` : ''),
        value, unitKey, index: t.index,
      });
    }
    i = Math.max(j, i + 1);
  }
  return out;
}

export type FigureTraceStatus = 'traced' | 'weak' | 'structural' | 'untraced' | 'ambiguous';

export interface FigureTrace {
  lineId: string;
  channel: string;
  figure: ExtractedFigure;
  status: FigureTraceStatus;
  matchedSource?: string;
  note: string;
}

const sameValue = (a: number, b: number) =>
  Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));

function traceAgainst(fig: ExtractedFigure, sources: { label: string; figures: ExtractedFigure[] }[]):
  { status: FigureTraceStatus; matchedSource?: string; note: string } {
  if (fig.ambiguous) return { status: 'ambiguous', note: fig.ambiguous };
  let weak: { matchedSource: string; note: string } | undefined;
  for (const src of sources) {
    for (const s of src.figures) {
      if (s.ambiguous || !sameValue(fig.value, s.value)) continue;
      if (fig.unitKey === s.unitKey)
        return { status: 'traced', matchedSource: `${src.label}: "${s.raw}"`, note: 'value + unit trace to source' };
      const plainInvolved = fig.unitKey === 'plain:amount' || s.unitKey === 'plain:amount';
      const dateInvolved = fig.unitKey.startsWith('date') || s.unitKey.startsWith('date');
      if (plainInvolved && !weak)
        weak = { matchedSource: `${src.label}: "${s.raw}"`, note: `same value, unit ${fig.unitKey === 'plain:amount' ? 'dropped' : 'added'} vs source ${s.unitKey} — human must confirm the unit` };
      else if (dateInvolved && plainInvolved && !weak)
        weak = { matchedSource: `${src.label}: "${s.raw}"`, note: 'same value, date/amount reading differs — human must confirm' };
    }
  }
  if (weak) return { status: 'weak', ...weak };
  return { status: 'untraced', note: 'no source figure with this value+unit — invented or mis-scaled until buyer supplies it' };
}

/**
 * Whole-script figure provenance: EVERY figure in every line (spoken,
 * caption, title, proof) must trace to buyerDetail/brief, be a
 * disclosed structural count, or it blocks. Weak traces warn.
 */
export function checkFigureProvenance(input: {
  lines: { id: string; text: string; channel?: string }[];
  buyerDetail?: string | null;
  brief?: string | null;
  /** Form counts the caller declares (e.g. pointCount) — disclosed. */
  structural?: { value: number; reason: string }[];
}): {
  verdict: 'pass' | 'warn' | 'block';
  traces: FigureTrace[];
  problems: string[];
  disclosure: string;
  approvalGate: string;
} {
  const sources = [
    ...(input.buyerDetail?.trim() ? [{ label: 'buyerDetail', figures: extractFigures(input.buyerDetail) }] : []),
    ...(input.brief?.trim() ? [{ label: 'brief', figures: extractFigures(input.brief) }] : []),
  ];
  const traces: FigureTrace[] = [];
  const problems: string[] = [];
  for (const line of input.lines) {
    const bracket = /\[([^\]]+)\]/.exec(line.text ?? '');
    if (bracket && /your|amount|insert|placeholder|tbd|xxx|missing|figure|number|name/i.test(bracket[1]))
      problems.push(`${line.id}: placeholder bracket in script text — never ships`);
    for (const figure of extractFigures(line.text ?? '')) {
      const structural = (input.structural ?? []).find(
        (s) => sameValue(s.value, figure.value) && figure.unitKey === 'plain:amount');
      const r = structural && !figure.ambiguous
        ? { status: 'structural' as const, matchedSource: `structural: ${structural.reason}`, note: 'declared form count, not a buyer figure' }
        : traceAgainst(figure, sources);
      traces.push({ lineId: line.id, channel: line.channel ?? 'script', figure, ...r });
      if (r.status === 'untraced' || r.status === 'ambiguous')
        problems.push(`${line.id} (${line.channel ?? 'script'}): figure "${figure.raw}" ${r.status} — ${r.note}`);
    }
  }
  const verdict = problems.length ? 'block'
    : traces.some((t) => t.status === 'weak') ? 'warn' : 'pass';
  return {
    verdict, traces, problems,
    disclosure: FIGURE_NORMALISATION_DISCLOSURE +
      (sources.length === 0 ? ' NO buyerDetail/brief supplied: every figure is untraced by construction.' : '') +
      (traces.length === 0 ? ' No figures found in script — that is absence, not proof of accuracy.' : ''),
    approvalGate: APPROVAL_GATE_NOTE,
  };
}

/* ================================================================== */
/* 2. Retention-cliff calibration honesty                              */
/* ================================================================== */

export const RETENTION_CALIBRATION = {
  weightsVersion: 'cliff-weights-batch23d-2026-12-14',
  weights: CLIFF_WEIGHTS,
  threshold: CLIFF_THRESHOLD,
  /** Real reels with measured retention this was fit/checked against. */
  calibrationN: 0,
  disclosure:
    'Uncalibrated heuristic (calibration n=0): hazard is a disclosed-weight score for ranking beats, ' +
    'NOT a probability, NOT a predicted retention percentage, and NOT measured. ' +
    'Never present it as measured/predicted retention or with a confidence figure; validate against real analytics after posting.',
} as const;

export function wrapRetentionPrediction(beats: ScriptBeat[]): {
  beats: { beatId: string; atSec: number; hazardScoreNotProbability: number | null; isCliff: boolean; reasons: string[]; fix: string }[];
  cliffs: string[];
  invalidBeats: string[];
  calibration: typeof RETENTION_CALIBRATION;
  label: string;
  approvalGate: string;
} {
  const invalidBeats: string[] = [];
  const valid: ScriptBeat[] = [];
  for (const b of beats ?? []) {
    if (!Number.isFinite(b.startSec) || !Number.isFinite(b.endSec) || b.endSec <= b.startSec || b.startSec < 0)
      invalidBeats.push(`${b.id}: invalid timing ${b.startSec}..${b.endSec} — hazard unmeasured, not assumed safe`);
    else valid.push(b);
  }
  const sorted = [...valid].sort((a, b) => a.startSec - b.startSec);
  for (let i = 1; i < sorted.length; i++)
    if (sorted[i].startSec < sorted[i - 1].endSec)
      invalidBeats.push(`${sorted[i].id}: overlaps ${sorted[i - 1].id} — beat timing must be fixed before hazard means anything`);
  const r = predictRetentionCliffs(valid);
  return {
    beats: [
      ...r.beats.map((b) => ({
        beatId: b.beatId, atSec: b.atSec, hazardScoreNotProbability: b.hazard,
        isCliff: b.isCliff, reasons: b.reasons, fix: b.fix,
      })),
      ...(beats ?? []).filter((b) => !valid.includes(b)).map((b) => ({
        beatId: b.id, atSec: b.startSec, hazardScoreNotProbability: null,
        isCliff: false, reasons: ['invalid timing'], fix: 'Fix beat timing; no hazard claimed.',
      })),
    ],
    cliffs: r.cliffs.map((c) => c.beatId),
    invalidBeats,
    calibration: RETENTION_CALIBRATION,
    label: RETENTION_CALIBRATION.disclosure,
    approvalGate: APPROVAL_GATE_NOTE,
  };
}

const RETENTION_OVERCLAIM: [RegExp, string][] = [
  [/\bmeasured (retention|drop|cliff)/i, 'claims measured retention'],
  [/\bretention (will be|is|of)\s*\d/i, 'states a retention figure as fact/prediction'],
  [/\d+(\.\d+)?\s?%\s*(of viewers|will (drop|leave|stop)|drop-?off|retention)/i, 'presents a percentage drop/retention as known'],
  [/\b(probability|chance) of (drop|leaving|cliff)/i, 'presents hazard as a probability'],
  [/\b\d+(\.\d+)?\s?%\s*confiden/i, 'invents a confidence figure'],
  [/\b(confiden(ce|t)\b[^.]*\b(high|strong|\d)|(high|strong) confidence)\b/i, 'claims confidence for an n=0 heuristic'],
  [/\bguarantee[ds]?\b[^.]*\b(retention|watch|views)/i, 'guarantees an outcome'],
];

/** Refuse copy that presents the cliff heuristic as measured/confident. */
export function auditRetentionClaim(text: string): { allowed: boolean; problems: string[]; disclosure: string } {
  const problems = RETENTION_OVERCLAIM.filter(([re]) => re.test(text ?? '')).map(([, why]) => why);
  return {
    allowed: problems.length === 0,
    problems,
    disclosure: RETENTION_CALIBRATION.disclosure,
  };
}

/* ================================================================== */
/* 3. Accessibility edge-case guard                                    */
/* ================================================================== */

/** Grapheme count (emoji ZWJ sequences / combining marks count once). */
export function graphemeCount(text: string): number {
  const seg = (Intl as unknown as { Segmenter?: typeof Intl.Segmenter }).Segmenter;
  if (seg) return [...new seg(undefined, { granularity: 'grapheme' }).segment(text ?? '')].length;
  return [...(text ?? '')].length;
}

/** Rough display width: wide (CJK/fullwidth/emoji) = 2, combining/ZWJ/VS = 0. */
export function displayWidth(text: string): number {
  let w = 0;
  for (const ch of text ?? '') {
    const cp = ch.codePointAt(0) ?? 0;
    if (cp === 0x200d || (cp >= 0xfe00 && cp <= 0xfe0f) || (cp >= 0x300 && cp <= 0x36f)) continue;
    const wide = (cp >= 0x1100 && cp <= 0x115f) || (cp >= 0x2e80 && cp <= 0xa4cf) ||
      (cp >= 0xac00 && cp <= 0xd7a3) || (cp >= 0xf900 && cp <= 0xfaff) ||
      (cp >= 0xfe30 && cp <= 0xfe6f) || (cp >= 0xff00 && cp <= 0xff60) ||
      cp >= 0x1f300 || (cp >= 0x2600 && cp <= 0x27bf);
    w += wide ? 2 : 1;
  }
  return w;
}

const NAMED_COLOURS: Record<string, Rgb> = {
  white: { r: 255, g: 255, b: 255 }, black: { r: 0, g: 0, b: 0 },
};

/** Parse #rgb / #rrggbb / rgb(r,g,b) / white / black. Alpha = null (backdrop unknown). */
export function parseColourLoose(raw: string): Rgb | null {
  const s = (raw ?? '').trim().toLowerCase();
  if (NAMED_COLOURS[s]) return NAMED_COLOURS[s];
  const short = /^#([0-9a-f]{3})$/.exec(s);
  if (short) {
    const [r, g, b] = short[1].split('').map((c) => parseInt(c + c, 16));
    return { r, g, b };
  }
  const long = /^#([0-9a-f]{6})$/.exec(s);
  if (long) {
    const v = parseInt(long[1], 16);
    return { r: (v >> 16) & 255, g: (v >> 8) & 255, b: v & 255 };
  }
  const rgb = /^rgb\(\s*(\d{1,3})[,\s]+(\d{1,3})[,\s]+(\d{1,3})\s*\)$/.exec(s);
  if (rgb) {
    const [r, g, b] = [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
    if ([r, g, b].every((n) => n <= 255)) return { r, g, b };
  }
  return null; // alpha hex, rgba(), hsl(), garbage: unverified, never guessed
}

const BIDI_CONTROLS = /[\u202a-\u202e\u2066-\u2069]/;
const RTL_CHARS = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/;

export function auditCaptionAccessibilityStrict(cues: CaptionCue[]): {
  verdict: 'pass' | 'warn' | 'fail';
  cues: { cueId: string; charsPerSec: number | null; issues: string[]; severity: 'pass' | 'warn' | 'fail' }[];
  problems: string[];
  label: string;
  approvalGate: string;
} {
  const problems: string[] = [];
  const list = cues ?? [];
  if (list.length === 0)
    problems.push('no caption cues supplied — accessibility unverified, never a vacuous pass');
  const seenIds = new Set<string>();
  for (const c of list) {
    if (seenIds.has(c.id)) problems.push(`duplicate cue id "${c.id}"`);
    seenIds.add(c.id);
  }
  const base = auditCaptionAccessibility(list);
  const baseById = new Map(base.cues.map((c) => [c.cueId, c]));
  const sorted = [...list].sort((a, b) => (a.startSec || 0) - (b.startSec || 0));

  const audits = list.map((cue) => {
    const issues: string[] = [];
    const sev = { v: 'pass' as 'pass' | 'warn' | 'fail' };
    const fail = (msg: string) => { issues.push(msg); sev.v = 'fail'; };
    const warn = (msg: string) => { issues.push(msg); if (sev.v === 'pass') sev.v = 'warn'; };

    const finite = Number.isFinite(cue.startSec) && Number.isFinite(cue.endSec);
    const dur = finite ? cue.endSec - cue.startSec : NaN;
    if (!finite) fail(`non-finite timing ${cue.startSec}..${cue.endSec}`);
    else {
      if (cue.startSec < 0) fail('negative start time');
      if (dur <= 0) fail('non-positive display duration');
      else if (dur < CAPTION_A11Y.minDisplaySec) fail(`display ${dur.toFixed(2)}s below ${CAPTION_A11Y.minDisplaySec}s minimum`);
    }
    const text = cue.text ?? '';
    const graphemes = graphemeCount(text.replace(/\s+/g, ' ').trim());
    if (graphemes === 0) fail('empty caption text — a blank cue is not an accessible caption');
    const cps = finite && dur > 0 ? Math.round((graphemes / dur) * 10) / 10 : null;
    if (cps !== null && cps > CAPTION_A11Y.failCps) fail(`reading speed ${cps} graphemes/s exceeds ${CAPTION_A11Y.failCps}`);
    else if (cps !== null && cps > CAPTION_A11Y.warnCps) warn(`reading speed ${cps} graphemes/s above ${CAPTION_A11Y.warnCps}`);
    const lines = text.split('\n');
    if (lines.length > CAPTION_A11Y.maxLines) warn(`${lines.length} lines exceeds ${CAPTION_A11Y.maxLines}`);
    if (lines.some((l) => displayWidth(l) > CAPTION_A11Y.maxCharsPerLine))
      warn(`line over ${CAPTION_A11Y.maxCharsPerLine} display-width units (wide/emoji glyphs count double)`);
    if (BIDI_CONTROLS.test(text)) fail('bidi control characters in caption — spoofing/reordering risk, strip them');
    else if (RTL_CHARS.test(text)) warn('RTL text present — verify shaping/order in the actual renderer preview');
    // Overlap against EVERY other cue (nested overlaps included).
    if (finite) {
      for (const other of sorted) {
        if (other === cue || !Number.isFinite(other.startSec) || !Number.isFinite(other.endSec)) continue;
        if (cue.startSec < other.endSec && other.startSec < cue.endSec)
          fail(`overlaps cue ${other.id}`);
      }
    }
    // Contrast: supplied-but-unparseable fails; missing warns.
    const hasText = Boolean(cue.textHex?.trim()); const hasBg = Boolean(cue.backgroundHex?.trim());
    if (hasText && hasBg) {
      const fg = parseColourLoose(cue.textHex!); const bg = parseColourLoose(cue.backgroundHex!);
      if (!fg || !bg) fail('supplied caption colours unparseable/alpha — contrast unverified, not assumed');
      else {
        const ratio = contrastRatio(fg, bg);
        const need = cue.largeText ? WCAG_AA_LARGE_OR_NON_TEXT : WCAG_AA_TEXT;
        if (ratio === null) fail('supplied caption colours unparseable/alpha — contrast unverified, not assumed');
        else if (ratio < need) fail(`contrast ${ratio.toFixed(2)}:1 below WCAG AA ${need}:1`);
      }
    } else {
      warn(hasText || hasBg
        ? 'only one caption colour supplied — contrast unverified'
        : 'contrast not supplied — unverified, not assumed passing');
    }
    // Never looser than the base audit.
    const b = baseById.get(cue.id);
    if (b && b.severity === 'fail' && sev.v !== 'fail') {
      // Base may fail on UTF-16 length where graphemes pass; only keep
      // base fails that are not pure length artefacts.
      const nonLength = b.issues.filter((i) => !/reading speed|line over/.test(i));
      if (nonLength.length) { sev.v = 'fail'; issues.push(...nonLength.filter((i) => !issues.includes(i))); }
    }
    return { cueId: cue.id, charsPerSec: cps, issues: [...new Set(issues)], severity: sev.v };
  });

  const verdict = problems.length || audits.some((a) => a.severity === 'fail') ? 'fail'
    : audits.some((a) => a.severity === 'warn') ? 'warn' : 'pass';
  return {
    verdict, cues: audits, problems,
    label: 'Strict dry audit: grapheme reading speed, display-width lines, all-pairs overlap, bidi guard, loose colour parse (alpha never guessed). Not a WCAG conformance claim.',
    approvalGate: APPROVAL_GATE_NOTE,
  };
}

/* ================================================================== */
/* 4. Export preset occlusion audit                                    */
/* ================================================================== */

const PRESET_ZONE_KEY: Record<ExportPlatform, keyof typeof SAFE_ZONES> = {
  instagram_reels: 'reels', tiktok: 'tiktok', youtube_shorts: 'shorts',
};

export function auditPlatformPresets(input?: { captionBlockHalfHeightPx?: number }): {
  platforms: {
    platform: ExportPlatform;
    occlusionRisks: string[];
    captionCenterYPx: number;
    safeBottomYPx: number;
    planningLabelOk: boolean;
  }[];
  verdict: 'pass' | 'warn';
  label: string;
  approvalGate: string;
} {
  const rawHalf = input?.captionBlockHalfHeightPx ?? 84; // ~2-line block, disclosed assumption
  const halfValid = Number.isFinite(rawHalf) && rawHalf > 0;
  const half = halfValid ? rawHalf : 84;
  const platforms = (Object.keys(PLATFORM_PRESETS) as ExportPlatform[]).map((platform) => {
    const preset = PLATFORM_PRESETS[platform];
    const zone = SAFE_ZONES[PRESET_ZONE_KEY[platform]];
    const risks: string[] = [];
    if (!halfValid)
      risks.push(`captionBlockHalfHeightPx ${String(rawHalf)} is invalid/unmeasured — occlusion read at the disclosed 84px default only, never assumed safe`);
    if (preset.width !== 1080 || preset.height !== 1920)
      risks.push(`preset canvas ${preset.width}x${preset.height} is not 1080x1920`);
    for (const side of ['top', 'bottom', 'left', 'right'] as const) {
      if (preset.insets[side] < zone[side])
        risks.push(`${side} inset ${preset.insets[side]}px is inside the in-tree ${PRESET_ZONE_KEY[platform]} safe zone (${zone[side]}px) — text at the preset edge can sit under platform UI`);
    }
    const captionCenterYPx = Math.round(preset.captionCenterYFrac * preset.height);
    const safeBottomYPx = preset.height - zone.bottom;
    if (captionCenterYPx + half > safeBottomYPx)
      risks.push(`caption centre ${captionCenterYPx}px + half-block ${half}px crosses safe bottom ${safeBottomYPx}px — caption block can be occluded`);
    if (captionCenterYPx - half < zone.top)
      risks.push(`caption block top ${captionCenterYPx - half}px crosses safe top ${zone.top}px`);
    return {
      platform, occlusionRisks: risks, captionCenterYPx, safeBottomYPx,
      planningLabelOk: /planning defaults/i.test(preset.verifyNote),
    };
  });
  return {
    platforms,
    verdict: !halfValid || platforms.some((p) => p.occlusionRisks.length || !p.planningLabelOk) ? 'warn' : 'pass',
    label: 'Presets are planning defaults only, checked against the in-tree SAFE_ZONES planning table (also not an official platform spec). Verify in each app preview; flagged sides must not carry text.',
    approvalGate: APPROVAL_GATE_NOTE,
  };
}
