/**
 * Technique integration, sweep 2026-12-15 (TECHNIQUE_BACKLOG.md,
 * 28 entries). Local gates/plans only: no provider calls, no
 * publish, human approval gate unchanged, nothing here clears a
 * licence or weakens an existing gate.
 *
 * Already built elsewhere (not duplicated): brainRules
 * captionReadabilityAudit (~0.3s/word floor, caption length) and
 * tempoContrastAudit (per-shot flat/frantic), patternInterrupt-
 * CadenceAudit (average cadence), numericLedgerAudit /
 * ledgerCardAudit (ledger arithmetic + hold), contrast.ts WCAG
 * ratio maths, typeScale nominal-px floor, soundPlanAudit mood
 * BPM bands + ducking + licence honesty. This module adds the
 * 15 Dec deltas those do not cover: a two-ended CPS band, x-height
 * normalisation, an APCA warning-only second opinion, a
 * section-level pacing-curve audit, a BGM vocal/density scorecard
 * + ring-out ending plan, a nominal-council generation plan, a
 * same-input compare gate, a B-roll grid audit, a voice-cleanup
 * chain plan, and prompt rules for the milestone / tier /
 * threshold / persona / analogue formats.
 *
 * Evidence honesty: every technique here is n=1 (one creator,
 * one synthesis, or one secondary summary) unless the backlog
 * notes otherwise; thresholds below are disclosed working
 * hypotheses for reels, not validated constants. Figures come
 * only from the caller / buyerDetail — never invented here.
 *
 * Screened text: any caller text that could be echoed (caption,
 * topic, labels, verdict, buyer detail, licence note, model
 * names) is read through the ownerTextFold conventions
 * (ownerTextFoldUnsafe + ownerClaimLabelUnsafe +
 * ownerDigitPhoneHit). Screened text fails closed: a generic
 * withheld issue, never the text itself. Bare benign prose
 * ("secret ingredient", "cleared the desk") passes.
 */
import {
  ownerClaimLabelUnsafe,
  ownerDigitPhoneHit,
  ownerTextFoldUnsafe,
} from './ownerTextFold';
import { parseHex, type Rgb } from './contrast';
import {
  SOUND_PLAN_BPM_TOLERANCE,
  SOUND_PLAN_MOOD_BPM_BANDS,
} from './soundPlanAudit';

export interface TechniqueIssue {
  code: string;
  severity: 'fail' | 'warn';
  message: string;
}

const fail = (code: string, message: string): TechniqueIssue =>
  ({ code, severity: 'fail', message });
const warn = (code: string, message: string): TechniqueIssue =>
  ({ code, severity: 'warn', message });

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Getter-safe snapshot; a throwing accessor reads corrupt. */
function snap(src: unknown, keys: readonly string[]):
  Record<string, unknown> | null {
  if (!isRec(src)) return null;
  const out: Record<string, unknown> = {};
  try {
    for (const k of keys) out[k] = src[k];
  } catch {
    return null;
  }
  return out;
}

const finiteIn = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;

/** True when caller text must be withheld, never echoed. */
export function techniqueTextWithheld(text: unknown): boolean {
  if (typeof text !== 'string') return true;
  if (!text) return false;
  return ownerTextFoldUnsafe(text)
    || ownerClaimLabelUnsafe(text)
    || ownerDigitPhoneHit(text);
}

/**
 * Optional text field: undefined/null reads absent; a present
 * non-string, oversized or screened value is withheld (issue
 * pushed, generic wording) and reads absent for steering.
 */
function cleanOptionalText(
  v: unknown, max: number, label: string, issues: TechniqueIssue[],
): string {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string' || v.length > max
    || techniqueTextWithheld(v)) {
    issues.push(fail('technique_text_withheld',
      `${label} withheld — sensitive/guarantee/injection or corrupt text is never echoed or used to steer; rewrite it. Human approval gate unchanged.`));
    return '';
  }
  return v;
}

export const TECHNIQUE_20261215_EVIDENCE =
  'n=1 per technique (15 Dec 2026 sweep); thresholds are working hypotheses for reels, not validated constants';

// ---------------------------------------------------------------------------
// CPS inverted-U subtitle speed band (Szarkowska & Gerber-Morón
// 2018 via backlog; film/doc eye-tracking, hypothesis for reels)
// ---------------------------------------------------------------------------

/**
 * Working band, chars/sec incl. spaces. Too fast leaves words
 * unread; too slow invites re-reading/frustration. The ceiling
 * drops for dense niches (education/finance) and unfamiliar
 * soundtrack language (Hinglish/roman), per the backlog entry.
 */
export const CPS_BAND = Object.freeze({
  floor: 7,
  ceilingDefault: 20,
  ceilingDenseNiche: 15,
  ceilingFamiliarEntertainment: 22,
} as const);

const DENSE_NICHE = /financ|educat|tax|invest|econom|legal|health|medical|science|history/i;
const UNFAMILIAR_LANGUAGE = /hinglish|roman|devanagari|hindi|urdu|tamil|telugu|bengali|marathi|odia|kannada|malayalam|punjabi/i;
const ENTERTAINMENT_NICHE = /comedy|entertainment|meme|gaming|music|dance|fashion|food|travel|fitness/i;

export interface CpsBandResult {
  /** Measured chars/sec, or null when unmeasured (never a pass). */
  cps: number | null;
  floor: number;
  ceiling: number;
  issues: TechniqueIssue[];
}

export function cpsBandAudit(input: {
  caption?: string;
  /** Caller-measured character count when caption text is absent. */
  chars?: number;
  durationSec: number;
  niche?: string;
  /** Soundtrack-language familiarity for the viewer. */
  languageFamiliarity?: 'familiar' | 'unfamiliar' | 'unknown';
}): CpsBandResult {
  const issues: TechniqueIssue[] = [];
  const s = snap(input, ['caption', 'chars', 'durationSec', 'niche',
    'languageFamiliarity']);
  let ceiling: number = CPS_BAND.ceilingDefault;
  if (!s) {
    return { cps: null, floor: CPS_BAND.floor, ceiling,
      issues: [fail('cps_unmeasured',
        'CPS band unmeasured — input corrupt/forged; not passed, nothing echoed.')] };
  }
  const niche = cleanOptionalText(s.niche, 120, 'Niche', issues);
  const familiarity = s.languageFamiliarity;
  if (familiarity !== undefined && familiarity !== 'familiar'
    && familiarity !== 'unfamiliar' && familiarity !== 'unknown') {
    issues.push(fail('cps_unmeasured',
      'CPS band unmeasured — language familiarity corrupt; ceiling not claimed.'));
    return { cps: null, floor: CPS_BAND.floor, ceiling, issues };
  }
  if (DENSE_NICHE.test(niche) || UNFAMILIAR_LANGUAGE.test(niche)
    || familiarity === 'unfamiliar') {
    ceiling = CPS_BAND.ceilingDenseNiche;
  } else if (ENTERTAINMENT_NICHE.test(niche)
    && familiarity === 'familiar') {
    ceiling = CPS_BAND.ceilingFamiliarEntertainment;
  }

  let chars: number | null = null;
  if (s.caption !== undefined && s.caption !== null) {
    if (typeof s.caption !== 'string' || s.caption.length > 2000) {
      issues.push(fail('cps_unmeasured',
        'CPS band unmeasured — caption corrupt/oversized; not passed.'));
      return { cps: null, floor: CPS_BAND.floor, ceiling, issues };
    }
    if (techniqueTextWithheld(s.caption)) {
      // Counts echo nothing of the caption; the text itself is
      // withheld and the gate fails closed on it.
      issues.push(fail('cps_caption_withheld',
        'Caption carries sensitive/guarantee text — withheld, never echoed; rewrite it. CPS measured from character count only.'));
    }
    chars = [...s.caption.trim()].length;
  } else if (s.chars !== undefined && s.chars !== null) {
    chars = finiteIn(s.chars, 0, 2000) ? s.chars : null;
    if (chars === null) {
      issues.push(fail('cps_unmeasured',
        'CPS band unmeasured — character count corrupt/NaN; not passed.'));
      return { cps: null, floor: CPS_BAND.floor, ceiling, issues };
    }
  }
  if (chars === null || chars === 0
    || !finiteIn(s.durationSec, 0.1, 3600)) {
    issues.push(fail('cps_unmeasured',
      'CPS band unmeasured — no caption/character count or duration corrupt; not passed.'));
    return { cps: null, floor: CPS_BAND.floor, ceiling, issues };
  }
  const cps = chars / (s.durationSec as number);
  if (cps > ceiling) {
    issues.push(warn('cps_too_fast',
      `Caption runs ${cps.toFixed(1)} chars/sec, above the ${ceiling} ceiling for this niche/language — words will go unread; shorten the chunk or hold it longer. Show CPS in the approval preview.`));
  }
  if (cps < CPS_BAND.floor) {
    issues.push(warn('cps_too_slow',
      `Caption runs ${cps.toFixed(1)} chars/sec, below the ${CPS_BAND.floor} floor — over-held text invites re-reading/frustration; tighten the hold or merge chunks.`));
  }
  return { cps, floor: CPS_BAND.floor, ceiling, issues };
}

// ---------------------------------------------------------------------------
// X-height-normalised sizing + critical-print-size floor
// (Sawanya Design synthesis via backlog, n=1 synthesis)
// ---------------------------------------------------------------------------

/**
 * Minimum rendered x-height on the 1080x1920 canvas. Legibility
 * tracks x-height, not nominal point size, and speed falls
 * sharply below a critical print size — so fonts are normalised
 * by x-height and never shrunk below the floor (bump the size or
 * shorten the text instead). Working hypothesis, n=1 synthesis.
 */
export const X_HEIGHT_FLOOR_PX = 18;

export interface XHeightPlan {
  xHeightPx: number | null;
  /** Font size needed to reach the floor at this x-height ratio. */
  requiredFontSizePx: number | null;
  action: 'ok' | 'bump' | 'unmeasured';
  issues: TechniqueIssue[];
}

/** Font size that renders `targetXHeightPx` at `xHeightRatio`. */
export function xHeightNormalisedSize(
  targetXHeightPx: number, xHeightRatio: number,
): number | null {
  if (!finiteIn(targetXHeightPx, 1, 1000)
    || !finiteIn(xHeightRatio, 0.25, 0.75)) return null;
  return Math.ceil(targetXHeightPx / xHeightRatio);
}

export function xHeightFloorPlan(input: {
  fontSizePx: number;
  /** x-height / em ratio of the chosen font, caller-measured. */
  xHeightRatio: number;
  floorXHeightPx?: number;
  fontName?: string;
}): XHeightPlan {
  const issues: TechniqueIssue[] = [];
  const s = snap(input, ['fontSizePx', 'xHeightRatio',
    'floorXHeightPx', 'fontName']);
  if (!s) {
    return { xHeightPx: null, requiredFontSizePx: null,
      action: 'unmeasured',
      issues: [fail('xheight_unmeasured',
        'X-height floor unmeasured — input corrupt/forged; not passed.')] };
  }
  cleanOptionalText(s.fontName, 120, 'Font name', issues);
  const floor = s.floorXHeightPx === undefined
    ? X_HEIGHT_FLOOR_PX : s.floorXHeightPx;
  if (!finiteIn(s.fontSizePx, 1, 1000)
    || !finiteIn(s.xHeightRatio, 0.25, 0.75)
    || !finiteIn(floor, 1, 1000)) {
    issues.push(fail('xheight_unmeasured',
      'X-height floor unmeasured — size/ratio/floor corrupt or implausible; legibility not claimed.'));
    return { xHeightPx: null, requiredFontSizePx: null,
      action: 'unmeasured', issues };
  }
  const xHeightPx = (s.fontSizePx as number)
    * (s.xHeightRatio as number);
  const required = xHeightNormalisedSize(floor as number,
    s.xHeightRatio as number);
  if (xHeightPx < (floor as number)) {
    issues.push(warn('xheight_below_floor',
      `Rendered x-height ${xHeightPx.toFixed(1)}px is below the ${floor}px critical-print floor at this font's ratio — bump to at least ${required}px or shorten the text; never shrink below the floor to fit.`));
    return { xHeightPx, requiredFontSizePx: required,
      action: 'bump', issues };
  }
  return { xHeightPx, requiredFontSizePx: required,
    action: 'ok', issues };
}

// ---------------------------------------------------------------------------
// APCA polarity/weight-aware contrast second opinion
// (accessibility.build guide via backlog, n=1; APCA is not in a
// W3C standard per the guide — warning only, never conformance)
// ---------------------------------------------------------------------------

function apcaLuminance(rgb: Rgb): number {
  const lin = (c: number) => Math.pow(c / 255, 2.4);
  let y = 0.2126 * lin(rgb.r) + 0.7152 * lin(rgb.g)
    + 0.0722 * lin(rgb.b);
  if (y < 0.022) y += Math.pow(0.022 - y, 1.414);
  return y;
}

/** APCA-W3 signed Lc (approx. reference constants). */
export function apcaLc(text: Rgb, background: Rgb): number | null {
  const t = snap(text, ['r', 'g', 'b']);
  const b = snap(background, ['r', 'g', 'b']);
  const ok = (v: Record<string, unknown> | null): boolean =>
    !!v && finiteIn(v.r, 0, 255) && finiteIn(v.g, 0, 255)
    && finiteIn(v.b, 0, 255);
  if (!ok(t) || !ok(b)) return null;
  const yt = apcaLuminance(t as unknown as Rgb);
  const yb = apcaLuminance(b as unknown as Rgb);
  if (Math.abs(yb - yt) < 0.0005) return 0;
  let lc: number;
  if (yb > yt) {
    lc = (Math.pow(yb, 0.56) - Math.pow(yt, 0.57)) * 1.14;
  } else {
    lc = (Math.pow(yb, 0.65) - Math.pow(yt, 0.62)) * 1.14;
  }
  if (Math.abs(lc) < 0.1) return 0;
  lc = lc > 0 ? lc - 0.027 : lc + 0.027;
  return lc * 100;
}

/** Working Lc target by rendered size/weight (hypothesis). */
export function apcaTargetLc(fontSizePx: number, fontWeight: number):
  number | null {
  if (!finiteIn(fontSizePx, 1, 1000)
    || !finiteIn(fontWeight, 100, 900)) return null;
  if (fontSizePx >= 48 || (fontSizePx >= 36 && fontWeight >= 700)) {
    return 60;
  }
  if (fontSizePx >= 32 || (fontSizePx >= 24 && fontWeight >= 700)) {
    return 75;
  }
  return 90;
}

export interface ApcaSecondOpinion {
  lc: number | null;
  targetLc: number | null;
  verdict: 'ok' | 'warn' | 'unmeasured';
  /** Always false: APCA here never claims conformance. */
  conformanceClaim: false;
  issues: TechniqueIssue[];
}

export function apcaSecondOpinion(input: {
  textHex: string;
  backgroundHex: string;
  fontSizePx: number;
  fontWeight: number;
}): ApcaSecondOpinion {
  const s = snap(input, ['textHex', 'backgroundHex', 'fontSizePx',
    'fontWeight']);
  const unmeasured = (why: string): ApcaSecondOpinion => ({
    lc: null, targetLc: null, verdict: 'unmeasured',
    conformanceClaim: false,
    issues: [warn('apca_unmeasured',
      `APCA second opinion unmeasured — ${why}; the WCAG floor in contrast.ts still governs and no conformance is claimed either way.`)],
  });
  if (!s) return unmeasured('input corrupt/forged');
  const text = typeof s.textHex === 'string'
    ? parseHex(s.textHex) : null;
  const bg = typeof s.backgroundHex === 'string'
    ? parseHex(s.backgroundHex) : null;
  if (!text || !bg) return unmeasured('colour not #rrggbb');
  const target = apcaTargetLc(s.fontSizePx as number,
    s.fontWeight as number);
  const lc = apcaLc(text, bg);
  if (target === null || lc === null) {
    return unmeasured('size/weight corrupt');
  }
  if (Math.abs(lc) < target) {
    return { lc, targetLc: target, verdict: 'warn',
      conformanceClaim: false,
      issues: [warn('apca_below_target',
        `APCA second opinion: |Lc| ${Math.abs(lc).toFixed(0)} is below the ${target} working target for this size/weight (polarity-aware; WCAG ratio alone can miss this). Prefer a lightness fix over a hue change. Warning only — APCA is not a W3C standard and this is not a conformance claim.`)] };
  }
  return { lc, targetLc: target, verdict: 'ok',
    conformanceClaim: false, issues: [] };
}

// ---------------------------------------------------------------------------
// Pacing rollercoaster tempo curve (Inside The Edit via backlog,
// n=1, description level). Section-level complement to
// tempoContrastAudit's per-shot checks.
// ---------------------------------------------------------------------------

export type PacingSectionRole = 'hook' | 'explain' | 'payoff' | 'other';

export function pacingCurveAudit(sections: Array<{
  role: PacingSectionRole;
  avgShotSec?: number;
  durationsSec?: number[];
}>): TechniqueIssue[] {
  if (!Array.isArray(sections) || sections.length > 50) {
    return [fail('pacing_curve_unmeasured',
      'Pacing curve unmeasured — sections corrupt/unbounded; not passed.')];
  }
  const rows: Array<{ role: string; avg: number }> = [];
  for (const raw of sections) {
    const s = snap(raw, ['role', 'avgShotSec', 'durationsSec']);
    if (!s || (s.role !== 'hook' && s.role !== 'explain'
      && s.role !== 'payoff' && s.role !== 'other')) {
      return [fail('pacing_curve_unmeasured',
        'Pacing curve unmeasured — a section role is corrupt; not passed, nothing echoed.')];
    }
    let avg: number | null = null;
    if (Array.isArray(s.durationsSec)) {
      if (s.durationsSec.length === 0 || s.durationsSec.length > 200
        || s.durationsSec.some((d) => !finiteIn(d, 0.05, 3600))) {
        return [fail('pacing_curve_unmeasured',
          'Pacing curve unmeasured — a shot duration is corrupt/NaN; not passed.')];
      }
      avg = (s.durationsSec as number[]).reduce((a, d) => a + d, 0)
        / s.durationsSec.length;
    } else if (finiteIn(s.avgShotSec, 0.05, 3600)) {
      avg = s.avgShotSec;
    }
    if (avg === null) {
      return [fail('pacing_curve_unmeasured',
        'Pacing curve unmeasured — a section has no usable pace; not passed.')];
    }
    rows.push({ role: s.role as string, avg });
  }
  if (rows.length < 3) {
    return [warn('pacing_curve_thin',
      'Pacing curve has fewer than 3 sections — design pace per section (hook tight, explain medium, payoff held) instead of one uniform cut rate.')];
  }
  const issues: TechniqueIssue[] = [];
  const mean = rows.reduce((a, r) => a + r.avg, 0) / rows.length;
  const sd = Math.sqrt(rows.reduce((a, r) => a + (r.avg - mean) ** 2, 0)
    / rows.length);
  if (mean > 0 && sd / mean < 0.12) {
    issues.push(warn('pacing_curve_flat',
      `Section pace is flat (mean shot ${mean.toFixed(1)}s, variation under 12%) even if average cadence passes — shape a curve from each section's emotional destination: hook tight, explain medium, payoff held.`));
  }
  const hook = rows.find((r) => r.role === 'hook');
  const payoff = rows.find((r) => r.role === 'payoff');
  const explain = rows.find((r) => r.role === 'explain');
  if (hook && explain && hook.avg >= explain.avg) {
    issues.push(warn('pacing_hook_not_tight',
      'Hook section is no tighter than the explain section — the opening should carry the fastest cuts.'));
  }
  if (payoff && explain && payoff.avg <= explain.avg) {
    issues.push(warn('pacing_payoff_not_held',
      'Payoff section is no more held than the explain section — let the payoff line breathe longer than the setup.'));
  }
  return issues;
}

// ---------------------------------------------------------------------------
// BGM selection scorecard + ring-out ending plan
// (Abhay PS Rajawat / Team 2 Films via backlog, n=1 each,
// description level). BPM bands reuse soundPlanAudit's mood
// bands; licence is never cleared here.
// ---------------------------------------------------------------------------

export type BgmEnergy = 'calm' | 'punchy' | 'serious' | 'playful';
export type Density = 'sparse' | 'medium' | 'dense';

export interface BgmScorecard {
  verdict: 'accept' | 'reject' | 'warn' | 'unmeasured';
  issues: TechniqueIssue[];
}

export function bgmScorecard(input: {
  hasVoiceover: boolean;
  vocal: 'none' | 'lyrics' | 'vocal_chops' | 'unknown';
  bpm?: number;
  energy?: BgmEnergy;
  scriptDensity?: Density;
  trackDensity?: Density;
  licenceNote?: string;
}): BgmScorecard {
  const issues: TechniqueIssue[] = [];
  const s = snap(input, ['hasVoiceover', 'vocal', 'bpm', 'energy',
    'scriptDensity', 'trackDensity', 'licenceNote']);
  if (!s || typeof s.hasVoiceover !== 'boolean'
    || (s.vocal !== 'none' && s.vocal !== 'lyrics'
      && s.vocal !== 'vocal_chops' && s.vocal !== 'unknown')) {
    return { verdict: 'unmeasured',
      issues: [fail('bgm_scorecard_unmeasured',
        'BGM scorecard unmeasured — voiceover/vocal fields corrupt; track not accepted on missing data.')] };
  }
  // Licence note is data carried by the caller verbatim; screened
  // text is withheld and nothing here clears rights.
  cleanOptionalText(s.licenceNote, 500, 'Licence note', issues);

  if (s.hasVoiceover && s.vocal === 'lyrics') {
    issues.push(fail('bgm_vocal_under_vo',
      'Reject: lyric vocal under voiceover competes with the spoken line — pick an instrumental track for VO formats.'));
  }
  if (s.hasVoiceover && s.vocal === 'unknown') {
    issues.push(fail('bgm_vocal_unmeasured',
      'Vocal content unmeasured under voiceover — fail closed until the track is checked instrumental; not accepted on a guess.'));
  }
  if (s.hasVoiceover && s.vocal === 'vocal_chops') {
    issues.push(warn('bgm_vocal_chops_under_vo',
      'Vocal chops under voiceover can still mask consonants — audition at ducked level in approval before accepting.'));
  }

  const densityOk = (v: unknown): v is Density =>
    v === 'sparse' || v === 'medium' || v === 'dense';
  if ((s.scriptDensity !== undefined && !densityOk(s.scriptDensity))
    || (s.trackDensity !== undefined && !densityOk(s.trackDensity))) {
    issues.push(fail('bgm_density_unmeasured',
      'BGM density unmeasured — density field corrupt; match not claimed.'));
  } else if (densityOk(s.scriptDensity) && densityOk(s.trackDensity)) {
    const rank: Record<Density, number> =
      { sparse: 0, medium: 1, dense: 2 };
    if (rank[s.trackDensity] > rank[s.scriptDensity]) {
      issues.push(warn('bgm_density_over_script',
        'Track instrumentation is denser than the script — dense music under dense speech buries words; choose a sparser bed or thin the script.'));
    }
  } else if (s.hasVoiceover) {
    issues.push(warn('bgm_density_unplanned',
      'Script/track density not both supplied — density match unmeasured, shown as such in approval.'));
  }

  const energyOk = typeof s.energy === 'string'
    && Object.prototype.hasOwnProperty.call(
      SOUND_PLAN_MOOD_BPM_BANDS, s.energy);
  if (s.energy !== undefined && !energyOk) {
    issues.push(fail('bgm_bpm_unmeasured',
      'BGM tempo band unmeasured — energy field corrupt; BPM match not claimed.'));
  } else if (s.bpm !== undefined && s.bpm !== null) {
    if (!finiteIn(s.bpm, 30, 300)) {
      issues.push(fail('bgm_bpm_unmeasured',
        'BGM BPM corrupt/implausible — tempo match not claimed.'));
    } else if (energyOk) {
      const band = SOUND_PLAN_MOOD_BPM_BANDS[s.energy as string];
      const matched = [s.bpm, s.bpm / 2, s.bpm * 2].some((v) =>
        v >= band[0] - SOUND_PLAN_BPM_TOLERANCE
        && v <= band[1] + SOUND_PLAN_BPM_TOLERANCE);
      if (!matched) {
        issues.push(warn('bgm_bpm_out_of_band',
          `Track BPM ${s.bpm} sits outside the ${s.energy} band (${band[0]}–${band[1]}, half/double-time allowed) — tempo fights the format energy.`));
      }
    } else {
      issues.push(warn('bgm_bpm_unplanned',
        'BPM supplied without format energy — tempo band unmeasured, shown as such in approval.'));
    }
  }

  const verdict = issues.some((i) => i.severity === 'fail')
    ? 'reject'
    : issues.length > 0 ? 'warn' : 'accept';
  return { verdict, issues };
}

export interface BgmEndingPlan {
  ending: 'ring_out' | 'fade' | 'unmeasured';
  /** True when a user-requested ending was kept despite a flag. */
  userOverridePreserved: boolean;
  steps: string[];
  issues: TechniqueIssue[];
}

export function bgmEndingPlan(input: {
  format: 'loop' | 'standard';
  hasFinalTransient?: boolean;
  hasReverbTail?: boolean;
  lastBarBoundarySec?: number;
  requestedEnding?: 'ring_out' | 'fade';
}): BgmEndingPlan {
  const issues: TechniqueIssue[] = [];
  const s = snap(input, ['format', 'hasFinalTransient',
    'hasReverbTail', 'lastBarBoundarySec', 'requestedEnding']);
  if (!s || (s.format !== 'loop' && s.format !== 'standard')
    || (s.requestedEnding !== undefined
      && s.requestedEnding !== 'ring_out'
      && s.requestedEnding !== 'fade')
    || (s.hasFinalTransient !== undefined
      && typeof s.hasFinalTransient !== 'boolean')
    || (s.hasReverbTail !== undefined
      && typeof s.hasReverbTail !== 'boolean')
    || (s.lastBarBoundarySec !== undefined
      && !finiteIn(s.lastBarBoundarySec, 0, 3600))) {
    return { ending: 'unmeasured', userOverridePreserved: false,
      steps: [],
      issues: [fail('bgm_ending_unmeasured',
        'BGM ending unmeasured — format/ending fields corrupt; no ending claimed.')] };
  }
  const canRingOut = s.hasFinalTransient === true
    && s.hasReverbTail === true;
  const requested = s.requestedEnding as
    'ring_out' | 'fade' | undefined;

  if (requested === 'ring_out' && !canRingOut) {
    issues.push(warn('bgm_ring_out_unavailable',
      'Ring-out requested but the track has no measured final transient + reverb tail to graft — falling back to fade rather than faking a final hit.'));
    return { ending: 'fade', userOverridePreserved: false,
      steps: ['Fade the bed under the final line; do not splice a hit that is not in the track.'],
      issues };
  }
  if (requested === 'fade') {
    if (s.format === 'standard') {
      issues.push(warn('bgm_plain_fade_flagged',
        'Plain fade on a non-loop format is flagged in QA (mid-phrase fades sound unfinished); kept because the user asked for it — override preserved, not silent.'));
    }
    return { ending: 'fade', userOverridePreserved: true,
      steps: ['Fade at a phrase boundary where possible.'], issues };
  }
  if (s.format === 'standard' && canRingOut) {
    const at = typeof s.lastBarBoundarySec === 'number'
      ? ` at the last bar line (${s.lastBarBoundarySec}s, caller-measured)`
      : ' at the last bar line';
    return { ending: 'ring_out', userOverridePreserved: false,
      steps: [
        `Splice the track's own final hit + reverb decay${at} instead of fading mid-phrase.`,
        'Keep the music on one submix bus so the graft keeps the same character.',
        'QA: flag any plain fade that survives on this non-loop format.',
      ], issues };
  }
  if (s.format === 'standard') {
    issues.push(warn('bgm_ring_out_unavailable',
      'No measured final transient + reverb tail, so a ring-out cannot be grafted — fade fallback, flagged rather than silent.'));
  }
  return { ending: 'fade', userOverridePreserved: false,
    steps: ['Fade at a phrase boundary where possible.'], issues };
}

// ---------------------------------------------------------------------------
// Nominal / brainwriting generation plan for the multi-LLM
// council (Mahmud Hasan summary via backlog, n=1 secondary
// summary; magnitudes second-hand). Plan only: providerCalls 0.
// ---------------------------------------------------------------------------

export interface NominalCouncilPlan {
  providerCalls: 0;
  phases: Array<{
    phase: 'blind_generate' | 'pool' | 'build' | 'score';
    instruction: string;
    seesOtherModelsOutput: boolean;
  }>;
  /** Model labels that survived screening, in caller order. */
  models: string[];
  /** Benign topic echoed for the brief; '' when withheld/absent. */
  topic: string;
  issues: TechniqueIssue[];
}

export function nominalCouncilPlan(input: {
  models: string[];
  topic?: string;
}): NominalCouncilPlan {
  const issues: TechniqueIssue[] = [];
  const s = snap(input, ['models', 'topic']);
  const topic = s
    ? cleanOptionalText(s.topic, 500, 'Council topic', issues) : '';
  const raw = s && Array.isArray(s.models) ? s.models : null;
  if (!raw || raw.length > 12) {
    issues.push(fail('council_unmeasured',
      'Nominal council unmeasured — model list corrupt/unbounded; no plan claimed, nothing echoed.'));
    return { providerCalls: 0, phases: [], models: [], topic,
      issues };
  }
  const models: string[] = [];
  for (const m of raw) {
    if (typeof m !== 'string' || !m.trim() || m.length > 120
      || techniqueTextWithheld(m)) {
      issues.push(fail('council_model_withheld',
        'A council model label was withheld — sensitive/guarantee/injection or corrupt text never steers the plan; rename it.'));
      continue;
    }
    if (!models.includes(m)) models.push(m);
  }
  if (models.length < 2) {
    issues.push(fail('council_too_few_models',
      'Nominal generation needs at least two distinct models generating independently; a single model anchoring itself is not a council.'));
    return { providerCalls: 0, phases: [], models, topic, issues };
  }
  return {
    providerCalls: 0,
    models,
    topic,
    issues,
    phases: [
      { phase: 'blind_generate', seesOtherModelsOutput: false,
        instruction: 'Each model generates hooks/angles independently from the same brief, blind to the others — no shared draft, no first-model anchor.' },
      { phase: 'pool', seesOtherModelsOutput: true,
        instruction: 'Pool all candidates anonymised (model identity stripped) before anyone builds on them.' },
      { phase: 'build', seesOtherModelsOutput: true,
        instruction: 'Brainwriting build round: each model extends pooled candidates it did not write, then stops.' },
      { phase: 'score', seesOtherModelsOutput: true,
        instruction: 'Score the pooled set against the brief; shortlist goes to the human approval gate. Plan only — this module makes no provider calls.' },
    ],
  };
}

// ---------------------------------------------------------------------------
// Same-input two-calculator comparison gate (@pushkarrajthakur
// via backlog, n=1). Figures are caller-supplied only.
// ---------------------------------------------------------------------------

export interface SameInputSide {
  monthlyAmount: number;
  horizonMonths: number;
  /** Caller-supplied rate, shown on screen; never invented. */
  ratePct?: number;
  label?: string;
}

export interface SameInputCompareResult {
  ok: boolean;
  /** Locked-input banner built from caller figures only. */
  lockedInputBanner: string | null;
  issues: TechniqueIssue[];
}

export function sameInputCompareGate(input: {
  sideA: SameInputSide;
  sideB: SameInputSide;
  /** Conditional verdict text ("better if ..."), caller-written. */
  verdict?: string;
  conditionalVerdict?: boolean;
}): SameInputCompareResult {
  const issues: TechniqueIssue[] = [];
  const s = snap(input, ['sideA', 'sideB', 'verdict',
    'conditionalVerdict']);
  const side = (v: unknown, label: string) => {
    const r = snap(v, ['monthlyAmount', 'horizonMonths', 'ratePct',
      'label']);
    if (!r) return null;
    cleanOptionalText(r.label, 120, `${label} label`, issues);
    return r;
  };
  const a = s ? side(s.sideA, 'Side A') : null;
  const b = s ? side(s.sideB, 'Side B') : null;
  const verdict = s
    ? cleanOptionalText(s.verdict, 500, 'Verdict', issues) : '';
  if (!s || !a || !b
    || !finiteIn(a.monthlyAmount, 0.01, 1e12)
    || !finiteIn(b.monthlyAmount, 0.01, 1e12)
    || !finiteIn(a.horizonMonths, 1, 1200)
    || !finiteIn(b.horizonMonths, 1, 1200)) {
    issues.push(fail('same_input_unmeasured',
      'Same-input compare unmeasured — input figures corrupt/missing; comparison not claimed, figures withheld.'));
    return { ok: false, lockedInputBanner: null, issues };
  }
  if (a.monthlyAmount !== b.monthlyAmount
    || a.horizonMonths !== b.horizonMonths) {
    issues.push(fail('same_input_mismatch',
      'Inputs differ between the two calculators — identical monthly amount and horizon are the whole point; lock one input and re-run both.'));
  }
  for (const [r, label] of [[a, 'Side A'], [b, 'Side B']] as const) {
    if (!finiteIn(r.ratePct, -100, 1000)) {
      issues.push(fail('same_input_rate_missing',
        `${label} rate not supplied — both rates must be shown on screen; rates are caller-supplied, never invented here.`));
    }
  }
  if (!verdict || s.conditionalVerdict !== true) {
    issues.push(warn('same_input_verdict_unconditional',
      'Verdict must be conditional (better if lock-in/tax/risk fits the viewer), not a flat winner — state the condition.'));
  }
  const ok = !issues.some((i) => i.severity === 'fail');
  return {
    ok,
    lockedInputBanner: ok
      ? `Same input both sides: ${a.monthlyAmount}/month for ${a.horizonMonths} months (caller-supplied figures)`
      : null,
    issues,
  };
}

// ---------------------------------------------------------------------------
// B-roll grid: sequential vs illustrative, peak reservation
// (Inside The Edit via backlog, n=1, description level)
// ---------------------------------------------------------------------------

export function brollGridAudit(scenes: Array<{
  connection: 'sequential' | 'illustrative' | 'wallpaper';
  isPayoff?: boolean;
  /** Caller-rated clip strength 0..1; strongest reserved for peaks. */
  clipStrength?: number;
  sequenceIndex?: number;
}>): TechniqueIssue[] {
  if (!Array.isArray(scenes) || scenes.length > 200) {
    return [fail('broll_grid_unmeasured',
      'B-roll grid unmeasured — scenes corrupt/unbounded; not passed.')];
  }
  const rows: Array<Record<string, unknown>> = [];
  for (const raw of scenes) {
    const s = snap(raw, ['connection', 'isPayoff', 'clipStrength',
      'sequenceIndex']);
    if (!s || (s.connection !== 'sequential'
      && s.connection !== 'illustrative'
      && s.connection !== 'wallpaper')
      || (s.clipStrength !== undefined
        && !finiteIn(s.clipStrength, 0, 1))
      || (s.sequenceIndex !== undefined
        && !finiteIn(s.sequenceIndex, 0, 10000))) {
      return [fail('broll_grid_unmeasured',
        'B-roll grid unmeasured — a scene tag/strength is corrupt; not passed, nothing echoed.')];
    }
    rows.push(s);
  }
  if (rows.length === 0) return [];
  const issues: TechniqueIssue[] = [];
  rows.forEach((r, i) => {
    if (r.isPayoff === true && r.connection === 'wallpaper') {
      issues.push(fail('broll_payoff_wallpaper',
        `Scene ${i + 1}: payoff line sits on wallpaper filler — reserve the strongest, most connected clip for the peak.`));
    }
  });
  const wallpaper = rows.filter((r) => r.connection === 'wallpaper')
    .length;
  if (wallpaper / rows.length > 0.25) {
    issues.push(warn('broll_wallpaper_overuse',
      `${wallpaper} of ${rows.length} scenes are wallpaper filler — atmosphere only, capped near a quarter; replace with sequential or illustrative shots.`));
  }
  const strengths = rows.map((r) => r.clipStrength)
    .filter((v): v is number => typeof v === 'number');
  const payoffStrengths = rows
    .filter((r) => r.isPayoff === true
      && typeof r.clipStrength === 'number')
    .map((r) => r.clipStrength as number);
  if (strengths.length >= 3 && payoffStrengths.length > 0
    && Math.max(...payoffStrengths) < Math.max(...strengths)) {
    issues.push(warn('broll_peak_not_reserved',
      'The strongest clip is spent before the payoff — reserve peak imagery for the peak line.'));
  }
  const seq = rows.filter((r) => r.connection === 'sequential'
    && typeof r.sequenceIndex === 'number')
    .map((r) => r.sequenceIndex as number);
  for (let i = 1; i < seq.length; i += 1) {
    if (seq[i] <= seq[i - 1]) {
      issues.push(warn('broll_sequence_broken',
        'Sequential B-roll indices do not progress in order — a process chain must read as a micro-story in sequence.'));
      break;
    }
  }
  return issues;
}

// ---------------------------------------------------------------------------
// Voice cleanup chain + music submix cohesion (Gavin Herman via
// backlog, n=1, description level). Plan/audit only.
// ---------------------------------------------------------------------------

export const VOICE_CLEANUP_CHAIN = Object.freeze([
  'denoise', 'corrective_eq', 'compression', 'de_ess', 'limiter',
  'sfx', 'music_submix',
] as const);

export function voiceCleanupAudit(input: {
  hasVoiceover: boolean;
  stepsDone?: string[];
}): TechniqueIssue[] {
  const s = snap(input, ['hasVoiceover', 'stepsDone']);
  if (!s || typeof s.hasVoiceover !== 'boolean'
    || (s.stepsDone !== undefined
      && (!Array.isArray(s.stepsDone) || s.stepsDone.length > 50
        || s.stepsDone.some((v) => typeof v !== 'string'
          || v.length > 60 || techniqueTextWithheld(v))))) {
    return [fail('voice_chain_unmeasured',
      'Voice cleanup chain unmeasured — fields corrupt/screened; chain not claimed, nothing echoed.')];
  }
  if (!s.hasVoiceover) return [];
  const done = (s.stepsDone as string[] | undefined) ?? [];
  const issues: TechniqueIssue[] = [];
  const missing = VOICE_CLEANUP_CHAIN.filter((step) =>
    !done.includes(step));
  if (missing.length > 0) {
    issues.push(warn('voice_chain_incomplete',
      `Voice chain incomplete — missing ${missing.join(', ')}. Clean voice first (denoise, EQ, compression, de-ess, limiter), then SFX, then music on one submix bus, before ducking.`));
  }
  const order = done
    .map((step) => (VOICE_CLEANUP_CHAIN as readonly string[])
      .indexOf(step))
    .filter((i) => i >= 0);
  for (let i = 1; i < order.length; i += 1) {
    if (order[i] < order[i - 1]) {
      issues.push(warn('voice_chain_out_of_order',
        'Voice chain steps ran out of order — corrective work before shaping, limiter last on the voice, music submix after SFX.'));
      break;
    }
  }
  return issues;
}

// ---------------------------------------------------------------------------
// Prompt-rule builder: milestone / tier / threshold / persona /
// analogue formats, selected by niche/goal, user override kept.
// ---------------------------------------------------------------------------

export type TechniqueFormatId =
  | 'milestone_timeline'
  | 'tier_ledger'
  | 'threshold_scale'
  | 'persona_cascade'
  | 'analogue_then_real'
  | 'same_input_compare'
  | 'generic';

const FORMAT_RULES: Record<TechniqueFormatId, readonly string[]> = {
  milestone_timeline: [
    'Milestone-interval timeline: equal money milestones taking progressively less time, figures only from buyer-supplied detail — never invent a corpus, return or timeline.',
    'Gate: state return and inflation assumptions on screen, show the inflation-adjusted twin number next to the headline corpus, and end on the behavioural failure conditions. No naked corpus claims.',
  ],
  tier_ledger: [
    'Budget-tier allocation ledger: one card of allocation rows across monthly budget levels so the viewer finds their own row (save trigger); amounts only from buyer-supplied detail.',
    'Gate: every row must arithmetically sum to its tier, hierarchy/risk order stays readable, and the disclaimer footer is printed on the card itself.',
  ],
  threshold_scale: [
    'Balance-scale threshold tipping: two-pan scale tips as the compared figures cross a threshold, shown below / at / above with the tipping number held; figures only from buyer-supplied detail.',
    'Gate: cite the source for the threshold on screen and keep a caveat beat — a threshold without provenance is decoration.',
  ],
  persona_cascade: [
    'Persona cascade: trace one abstract policy/macro number through 4-5 everyday personas, each with a concrete quantified delta from buyer-supplied detail — never invent a delta.',
    'Gate: close on intent, lag and trade-off; a persona without a number is a stock photo, cut it.',
  ],
  analogue_then_real: [
    'Analogue-first cutaway: simplified physical analogue first, then the real invisible mechanism mapped onto it, ending on the practical consequence.',
    'Gate: an explicit mapping beat connects analogue to mechanism — the metaphor never stands alone as the explanation.',
  ],
  same_input_compare: [
    'Same-input comparison: identical monthly input and horizon through both calculators, locked-input banner on screen, both rates shown; figures only from buyer-supplied detail.',
    'Gate: verdict stays conditional (lock-in, tax, risk and assurance terms exactly as supplied) and panels are rendered, never screenshots of someone else\'s calculator.',
  ],
  generic: [
    'No 15 Dec format matched this niche/goal — use the standard brain plan; do not force a format the topic does not support.',
  ],
};

export interface TechniquePromptRules {
  format: TechniqueFormatId;
  source: 'user_override' | 'auto';
  rules: string[];
  evidenceLabel: string;
  issues: TechniqueIssue[];
}

export function selectTechniquePromptRules(input: {
  niche?: string;
  goal?: string;
  /** Buyer-supplied figures/detail; screened text is withheld. */
  buyerDetail?: string;
  userOverrideFormat?: TechniqueFormatId;
}): TechniquePromptRules {
  const issues: TechniqueIssue[] = [];
  const s = snap(input, ['niche', 'goal', 'buyerDetail',
    'userOverrideFormat']);
  if (!s) {
    return { format: 'generic', source: 'auto',
      rules: [...FORMAT_RULES.generic],
      evidenceLabel: TECHNIQUE_20261215_EVIDENCE,
      issues: [fail('technique_prompt_unmeasured',
        'Technique prompt selection unmeasured — input corrupt/forged; generic rules only, nothing echoed.')] };
  }
  const niche = cleanOptionalText(s.niche, 200, 'Niche', issues);
  const goal = cleanOptionalText(s.goal, 500, 'Goal', issues);
  const buyerDetail = cleanOptionalText(s.buyerDetail, 2000,
    'Buyer detail', issues);

  let format: TechniqueFormatId = 'generic';
  let source: 'user_override' | 'auto' = 'auto';
  if (s.userOverrideFormat !== undefined
    && s.userOverrideFormat !== null) {
    if (typeof s.userOverrideFormat === 'string'
      && Object.prototype.hasOwnProperty.call(FORMAT_RULES,
        s.userOverrideFormat)) {
      // User override preserved even when auto-selection would
      // pick differently — their call, flagged nowhere silently.
      format = s.userOverrideFormat as TechniqueFormatId;
      source = 'user_override';
    } else {
      issues.push(fail('technique_format_override_invalid',
        'Format override withheld — not a known format id or screened text; auto-selection used instead, override never echoed.'));
    }
  }
  if (source === 'auto') {
    const hay = `${niche} ${goal}`.toLowerCase();
    if (/compound|milestone|corpus|crore|lakh.*goal|retire/.test(hay)) {
      format = 'milestone_timeline';
    } else if (/budget|tier|allocation|salary.*split|spending plan/.test(hay)) {
      format = 'tier_ledger';
    } else if (/threshold|tipping|rate hike|interest rate|inflation target/.test(hay)) {
      format = 'threshold_scale';
    } else if (/policy|macro|repo rate|budget speech|tax change|gst/.test(hay)) {
      format = 'persona_cascade';
    } else if (/compare|versus|\bvs\b|calculator|which is better/.test(hay)) {
      format = 'same_input_compare';
    } else if (/how (it|does)|mechanism|science|explain|education|physics|biology|chemistry/.test(hay)) {
      format = 'analogue_then_real';
    }
  }

  const rules = [...FORMAT_RULES[format]];
  if (buyerDetail) {
    rules.push(`Buyer-supplied detail (only figures allowed): ${buyerDetail}`);
  } else if (format !== 'generic') {
    rules.push('No buyer figures supplied — ask for them or keep the reel figure-free; never invent amounts, rates or deltas.');
  }
  rules.push(`Evidence: ${TECHNIQUE_20261215_EVIDENCE}. Human approval gate unchanged; nothing auto-publishes.`);
  return { format, source, rules,
    evidenceLabel: TECHNIQUE_20261215_EVIDENCE, issues };
}

/** Prompt block for generation: selected format rules, n=1 labelled. */
export function techniquePromptBlock(input: {
  niche?: string; goal?: string; buyerDetail?: string;
  userOverrideFormat?: TechniqueFormatId;
}): string {
  const sel = selectTechniquePromptRules(input);
  return [
    `Technique format (${sel.format}, ${sel.source}; ${sel.evidenceLabel}):`,
    ...sel.rules.map((r) => `- ${r}`),
  ].join('\n');
}
