/**
 * Integration cycle 3 (15 Dec 2026): deferred techniques from
 * TECHNIQUE_BACKLOG.md — saved-Instagram remainder + 15 Dec sweep
 * remainder. Advisory lint/gates/plans only: providerCalls 0,
 * publishes false, approvalEffect 'none'. Nothing approves,
 * publishes, clears a licence, or weakens a gate. n=1 each
 * (TRIBE v2 stays an unverified lead, not built). Figures only
 * from buyerDetail/caller data; screened text withheld generic,
 * never echoed; getter-safe fail-closed; licence verbatim,
 * never cleared; user override preserved in prompt selection.
 */
import {
  savedIgInventedFigures, savedIgTextWithheld,
} from './savedInstagramIntegration20261215';

export interface DefIssue { code: string; severity: 'fail' | 'warn'; message: string }
const fail = (code: string, message: string): DefIssue => ({ code, severity: 'fail', message });
const warn = (code: string, message: string): DefIssue => ({ code, severity: 'warn', message });
export interface DefAdvisory {
  advisoryOnly: true; approvalEffect: 'none'; providerCalls: 0; publishes: false;
}
const ADVISORY: DefAdvisory = Object.freeze({
  advisoryOnly: true, approvalEffect: 'none', providerCalls: 0, publishes: false,
} as const);
export const DEFERRED_20261215_EVIDENCE =
  'n=1 per technique (15 Dec 2026 backlog, integration cycle 3); thresholds are working hypotheses, not validated constants';

export type DeferredTechniqueId =
  | 'comment_persona_open' | 'application_content' | 'edl_batch'
  | 'quote_search_sourcing' | 'tell_then_show' | 'a_roll_lock'
  | 'nine_shot_coverage' | 'sorted_bar_reveal' | 'twin_divergence'
  | 'scale_ladder' | 'music_stop_muffled' | 'case_by_length'
  | 'colour_vision' | 'sunlight_preview' | 'scamper'
  | 'morphological_box' | 'pip_zoom_photo' | 'diegetic_wall_text'
  | 'depth_transition' | 'manga_panel' | 'phone_cinematic'
  | 'relight_pass';

export const DEFERRED_TECHNIQUES: ReadonlyArray<{
  id: DeferredTechniqueId; name: string; evidence: 'n=1';
}> = Object.freeze([
  ['comment_persona_open', 'Viewer-comment persona cold open'],
  ['application_content', 'Application content: method applied live'],
  ['edl_batch', 'EDL-first batch editing plan'],
  ['quote_search_sourcing', 'Quote-search clip sourcing'],
  ['tell_then_show', 'Tell-then-show connection scoring'],
  ['a_roll_lock', 'A-roll lock + coverage stretch'],
  ['nine_shot_coverage', 'Nine-shot coverage diversity'],
  ['sorted_bar_reveal', 'Sorted animated bar reveal'],
  ['twin_divergence', 'Identical-input twins divergence'],
  ['scale_ladder', 'Shrinking-ruler scale ladder'],
  ['music_stop_muffled', 'Music stop + muffled POV'],
  ['case_by_length', 'Case-by-length typography'],
  ['colour_vision', 'Colour-vision simulation, never colour alone'],
  ['sunlight_preview', 'Ambient-flare sunlight preview'],
  ['scamper', 'SCAMPER seven-lens variants'],
  ['morphological_box', 'Morphological box pruning'],
  ['pip_zoom_photo', 'PiP zoom photo-sequence'],
  ['diegetic_wall_text', 'Diegetic wall-projection text'],
  ['depth_transition', 'Depth-map displacement transition'],
  ['manga_panel', 'Manga-panel composite'],
  ['phone_cinematic', 'Phone cinematic capture preset'],
  ['relight_pass', 'Relight pass plan'],
].map(([id, name]) => ({ id: id as DeferredTechniqueId, name, evidence: 'n=1' as const })));

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
function snap(src: unknown, keys: readonly string[]): Record<string, unknown> | null {
  try {
    if (!isRec(src)) return null;
    const out: Record<string, unknown> = {};
    for (const k of keys) out[k] = src[k];
    return out;
  } catch { return null; }
}
function snapArray(src: unknown, max: number): unknown[] | null {
  try {
    if (!Array.isArray(src) || src.length > max) return null;
    const out: unknown[] = [];
    for (let i = 0; i < src.length; i += 1) out.push(src[i]);
    return out;
  } catch { return null; }
}
const finiteIn = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;

function cleanText(v: unknown, max: number, label: string, issues: DefIssue[]): string {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string' || v.length > max || savedIgTextWithheld(v)) {
    issues.push(fail('deferred_text_withheld',
      `${label} withheld — sensitive/guarantee/injection or corrupt text is never echoed or used to steer; rewrite it. Advisory only.`));
    return '';
  }
  return v;
}
function licenceCarry(v: unknown, issues: DefIssue[]) {
  return { licenceNote: cleanText(v, 500, 'Licence note', issues), licenceCleared: false as const };
}
function figureGuard(text: string, buyerDetail: string, label: string, issues: DefIssue[]) {
  if (text && savedIgInventedFigures(text, buyerDetail).length > 0) {
    issues.push(fail('deferred_invented_figure',
      `${label} carries a figure not in buyerDetail — blocked, never sourced by invention.`));
  }
}
const corrupt = (issues: DefIssue[]) => {
  issues.push(fail('deferred_corrupt_input', 'Input corrupt/unbounded — read unmeasured, fail closed.'));
};

// 1. Comment-persona cold open (hook): synthetic labelled, never fake attribution.
export function commentPersonaOpenAudit(input: unknown) {
  const issues: DefIssue[] = [];
  const s = snap(input, ['segment', 'commentText', 'syntheticLabelled',
    'attributedToRealViewer', 'reassurance', 'dataBeat', 'starterAction',
    'segmentWithinSec', 'buyerDetail', 'licenceNote']);
  if (!s) corrupt(issues);
  const buyerDetail = cleanText(s?.buyerDetail, 2000, 'Buyer detail', issues);
  const commentText = cleanText(s?.commentText, 300, 'Comment text', issues);
  const segment = cleanText(s?.segment, 120, 'Segment', issues);
  figureGuard(commentText, buyerDetail, 'Comment text', issues);
  figureGuard(cleanText(s?.dataBeat, 300, 'Data beat', issues), buyerDetail, 'Data beat', issues);
  if (!segment) issues.push(fail('persona_segment_missing', 'Name the viewer segment in the first 3s.'));
  if (s?.attributedToRealViewer === true && s?.syntheticLabelled !== true) {
    issues.push(fail('persona_fabricated_attribution',
      'A synthetic comment must never be attributed to a real viewer; label it synthetic or use a real, consented comment.'));
  }
  if (s?.syntheticLabelled !== true && s?.attributedToRealViewer !== true) {
    issues.push(warn('persona_unlabelled', 'Label the comment synthetic, or record real-comment provenance.'));
  }
  if (!finiteIn(s?.segmentWithinSec, 0, 3)) {
    issues.push(warn('persona_segment_late', 'Segment should land within the first 3s (hypothesis).'));
  }
  if (!cleanText(s?.starterAction, 200, 'Starter action', issues)) {
    issues.push(warn('persona_no_action', 'Close with one starter action.'));
  }
  return { ...ADVISORY, technique: 'comment_persona_open' as const,
    segment, syntheticLabelled: s?.syntheticLabelled === true,
    evidenceLabel: DEFERRED_20261215_EVIDENCE,
    ...licenceCarry(s?.licenceNote, issues), issues };
}

// 2. Application content: method applied live to a buyer case.
export function applicationContentPlan(input: unknown) {
  const issues: DefIssue[] = [];
  const s = snap(input, ['scenario', 'methodBeats', 'resultText', 'buyerDetail', 'licenceNote']);
  if (!s) corrupt(issues);
  const buyerDetail = cleanText(s?.buyerDetail, 2000, 'Buyer detail', issues);
  const scenario = cleanText(s?.scenario, 400, 'Scenario', issues);
  const beatsRaw = snapArray(s?.methodBeats, 8);
  const beats = (beatsRaw ?? []).map((b) => cleanText(b, 200, 'Method beat', issues)).filter(Boolean);
  if (!scenario) issues.push(fail('application_no_scenario', 'Needs a concrete buyer-supplied scenario/case; never invent a client.'));
  if (beats.length < 2) issues.push(warn('application_thin_beats', 'Show at least two live application beats.'));
  figureGuard(scenario, buyerDetail, 'Scenario', issues);
  figureGuard(cleanText(s?.resultText, 300, 'Result', issues), buyerDetail, 'Result', issues);
  beats.forEach((b) => figureGuard(b, buyerDetail, 'Method beat', issues));
  return { ...ADVISORY, technique: 'application_content' as const,
    beats, plannedNotRun: true, evidenceLabel: DEFERRED_20261215_EVIDENCE,
    ...licenceCarry(s?.licenceNote, issues), issues };
}

// 3. EDL-first batch plan: decisions as data, review wall, per-reel approval.
export function edlBatchPlan(input: unknown) {
  const issues: DefIssue[] = [];
  const s = snap(input, ['reelCount', 'exportFormats', 'reviewWall', 'licenceNote']);
  if (!s) corrupt(issues);
  const reelCount = finiteIn(s?.reelCount, 1, 50) && Number.isInteger(s.reelCount)
    ? s.reelCount : 0;
  if (!reelCount) issues.push(fail('edl_count_invalid', 'Batch size must be an integer 1-50 (bounded queue).'));
  const formatsRaw = snapArray(s?.exportFormats, 4) ?? [];
  const allowed = new Set(['edl', 'xml', 'json', 'fcpxml']);
  const exportFormats = formatsRaw.filter((f): f is string =>
    typeof f === 'string' && allowed.has(f.toLowerCase())).map((f) => f.toLowerCase());
  if (exportFormats.length === 0) issues.push(warn('edl_no_export', 'Pick an EDL/XML/JSON handoff format.'));
  if (s?.reviewWall !== true) issues.push(warn('edl_no_review_wall', 'Batch renders queue to one human review wall; approval stays per reel.'));
  return { ...ADVISORY, technique: 'edl_batch' as const, reelCount,
    exportFormats, decisionListFields: ['source', 'inSec', 'outSec', 'track', 'caption', 'licenceNote'],
    perReelApprovalRequired: true, plannedNotRun: true,
    evidenceLabel: DEFERRED_20261215_EVIDENCE,
    ...licenceCarry(s?.licenceNote, issues), issues };
}

// 4. Quote-search sourcing: dialogue line -> scene, vision verify, licence unknown.
export function quoteSearchSourcingPlan(input: unknown) {
  const issues: DefIssue[] = [];
  const s = snap(input, ['scriptLine', 'agencyMode', 'visionVerifyPlanned', 'licenceNote']);
  if (!s) corrupt(issues);
  const scriptLine = cleanText(s?.scriptLine, 300, 'Script line', issues);
  if (!scriptLine) issues.push(fail('quote_no_line', 'Quote search needs the exact script/dialogue line.'));
  if (s?.visionVerifyPlanned !== true) {
    issues.push(fail('quote_no_vision_verify', 'Candidate scene must be vision-verified against the line before use.'));
  }
  if (s?.agencyMode === true) {
    issues.push(fail('quote_agency_blocked', 'Licence-unknown movie clips are blocked in agency mode.'));
  }
  return { ...ADVISORY, technique: 'quote_search_sourcing' as const,
    queryPlanned: Boolean(scriptLine), licenceUnknown: true,
    humanApprovalRequired: true, plannedNotRun: true,
    evidenceLabel: DEFERRED_20261215_EVIDENCE,
    ...licenceCarry(s?.licenceNote, issues), issues };
}

// 5. Tell-then-show: claim then proof, primary/secondary/wallpaper ration.
export function tellThenShowAudit(input: unknown) {
  const issues: DefIssue[] = [];
  const s = snap(input, ['shots', 'licenceNote']);
  if (!s) corrupt(issues);
  const shotsRaw = snapArray(s?.shots, 30);
  if (!shotsRaw || shotsRaw.length === 0) corrupt(issues);
  let primary = 0; let secondary = 0; let wallpaper = 0; let proofLate = 0;
  for (const raw of shotsRaw ?? []) {
    const sh = snap(raw, ['connection', 'claimAtSec', 'proofAtSec']);
    if (!sh) { corrupt(issues); continue; }
    if (sh.connection === 'primary') primary += 1;
    else if (sh.connection === 'secondary') secondary += 1;
    else if (sh.connection === 'wallpaper') wallpaper += 1;
    else issues.push(warn('tell_show_untagged', 'Tag each shot primary/secondary/wallpaper.'));
    if (finiteIn(sh.claimAtSec, 0, 600) && finiteIn(sh.proofAtSec, 0, 600)
      && sh.proofAtSec - sh.claimAtSec > 1.5) proofLate += 1;
  }
  const total = primary + secondary + wallpaper;
  if (total > 0 && wallpaper / total > 0.25) {
    issues.push(warn('tell_show_wallpaper_over', 'Wallpaper filler over 25% (hypothesis cap); atmosphere only, justify each.'));
  }
  if (proofLate > 0) issues.push(warn('tell_show_proof_late', 'Proof should land within ~1.5s of its claim (hypothesis).'));
  if (primary === 0 && total > 0) issues.push(warn('tell_show_no_primary', 'No primary (direct-proof) shot.'));
  return { ...ADVISORY, technique: 'tell_then_show' as const,
    primary, secondary, wallpaper, proofLate,
    evidenceLabel: DEFERRED_20261215_EVIDENCE,
    ...licenceCarry(s?.licenceNote, issues), issues };
}

// 6. A-roll lock: VO timing first, action trims, no repeat clips.
export function aRollLockPlan(input: unknown) {
  const issues: DefIssue[] = [];
  const s = snap(input, ['voiceLockedFirst', 'clipIds', 'actionBoundaryTrims', 'licenceNote']);
  if (!s) corrupt(issues);
  if (s?.voiceLockedFirst !== true) {
    issues.push(fail('aroll_not_locked', 'Lock the voice track before computing clip durations.'));
  }
  const idsRaw = snapArray(s?.clipIds, 60) ?? [];
  const ids = idsRaw.filter((v): v is string => typeof v === 'string' && v.length <= 120);
  const repeats = ids.length - new Set(ids).size;
  if (repeats > 0) issues.push(warn('aroll_repeat_clip', 'Repeated clip IDs: stretch with slow-mo/punch-in/caption emphasis before repeating.'));
  if (s?.actionBoundaryTrims !== true) issues.push(warn('aroll_action_trims', 'Trim B-roll on action in/out points.'));
  return { ...ADVISORY, technique: 'a_roll_lock' as const, clipCount: ids.length,
    repeats, stretchFallbackOrder: ['slow_mo', 'punch_in', 'caption_emphasis', 'repeat_last'],
    evidenceLabel: DEFERRED_20261215_EVIDENCE,
    ...licenceCarry(s?.licenceNote, issues), issues };
}

// 7. Nine-shot coverage diversity for repeated subjects.
const SHOT_SCALES = ['extreme_wide', 'wide', 'medium_wide', 'medium',
  'medium_close', 'close', 'extreme_close', 'over_shoulder', 'pov'] as const;
export function nineShotCoverageAudit(input: unknown) {
  const issues: DefIssue[] = [];
  const s = snap(input, ['subjectSceneCount', 'scales', 'licenceNote']);
  if (!s) corrupt(issues);
  const scalesRaw = snapArray(s?.scales, 30) ?? [];
  const scales = [...new Set(scalesRaw.filter((v): v is string =>
    typeof v === 'string' && (SHOT_SCALES as readonly string[]).includes(v)))];
  const repeated = finiteIn(s?.subjectSceneCount, 3, 60);
  if (repeated && scales.length < 4) {
    issues.push(warn('coverage_thin', 'Repeated subject (3+ scenes) needs scale-diverse coverage (4+ scales, hypothesis).'));
  }
  let sameScaleRun = 0; let run = 1;
  const seq = scalesRaw.filter((v): v is string => typeof v === 'string');
  for (let i = 1; i < seq.length; i += 1) {
    run = seq[i] === seq[i - 1] ? run + 1 : 1;
    if (run >= 3) sameScaleRun += 1;
  }
  if (sameScaleRun > 0) issues.push(warn('coverage_same_scale_run', 'Three same-scale shots in a row reads flat; vary scale.'));
  return { ...ADVISORY, technique: 'nine_shot_coverage' as const,
    distinctScales: scales.length, scales,
    evidenceLabel: DEFERRED_20261215_EVIDENCE,
    ...licenceCarry(s?.licenceNote, issues), issues };
}

// 8. Sorted bar reveal from buyer data only.
export function sortedBarRevealPlan(input: unknown) {
  const issues: DefIssue[] = [];
  const s = snap(input, ['rows', 'benchmarkLabel', 'sourceLabel', 'sourceDate', 'licenceNote']);
  if (!s) corrupt(issues);
  const rowsRaw = snapArray(s?.rows, 12);
  const rows: Array<{ label: string; value: number }> = [];
  for (const raw of rowsRaw ?? []) {
    const r = snap(raw, ['label', 'value']);
    const label = cleanText(r?.label, 60, 'Bar label', issues);
    if (!r || !label || !finiteIn(r.value, -1e12, 1e12)) { corrupt(issues); continue; }
    rows.push({ label, value: r.value });
  }
  if (rows.length < 2) issues.push(fail('bars_too_few', 'Sorted reveal needs at least two buyer-supplied data rows.'));
  const sorted = [...rows].sort((a, b) => a.value - b.value);
  const benchmark = cleanText(s?.benchmarkLabel, 60, 'Benchmark label', issues);
  if (benchmark && !rows.some((r) => r.label === benchmark)) {
    issues.push(warn('bars_benchmark_absent', 'Benchmark label is not one of the rows.'));
  }
  if (!cleanText(s?.sourceLabel, 120, 'Source label', issues)
    || !cleanText(s?.sourceDate, 40, 'Source date', issues)) {
    issues.push(fail('bars_no_source', 'Burn source + date into the chart; unsourced bars block.'));
  }
  return { ...ADVISORY, technique: 'sorted_bar_reveal' as const,
    revealOrder: sorted.map((r) => r.label), benchmarkLabel: benchmark || null,
    plannedNotRun: true, evidenceLabel: DEFERRED_20261215_EVIDENCE,
    ...licenceCarry(s?.licenceNote, issues), issues };
}

// 9. Twin divergence: identical input lock + arithmetic reconciliation.
export function twinDivergenceAudit(input: unknown) {
  const issues: DefIssue[] = [];
  const s = snap(input, ['inputA', 'inputB', 'periods', 'ratePerPeriod',
    'endA', 'endB', 'interestMicroBeat', 'buyerDetail', 'licenceNote']);
  if (!s) corrupt(issues);
  const nums = ['inputA', 'inputB', 'periods', 'ratePerPeriod', 'endA', 'endB']
    .every((k) => finiteIn(s?.[k], -1e12, 1e12));
  if (!nums) corrupt(issues);
  if (nums && s!.inputA !== s!.inputB) {
    issues.push(fail('twin_input_mismatch', 'Twins must start from identical input, locked on screen.'));
  }
  if (s?.interestMicroBeat !== true) {
    issues.push(warn('twin_no_interest_beat', 'Show interest landing on the saver balance per period before the contrast.'));
  }
  // Reconcile saver end vs compound growth of the stated input/rate.
  let reconciled: boolean | null = null;
  if (nums && finiteIn(s!.periods, 0, 600) && finiteIn(s!.ratePerPeriod, -0.5, 1)) {
    const expected = (s!.inputA as number)
      * Math.pow(1 + (s!.ratePerPeriod as number), s!.periods as number);
    const end = Math.max(s!.endA as number, s!.endB as number);
    reconciled = Math.abs(end - expected) <= Math.max(1, Math.abs(expected) * 0.02);
    if (!reconciled) {
      issues.push(fail('twin_arithmetic_unreconciled',
        'End balance does not reconcile with stated input/rate/periods (2% tolerance); fix the maths, never fudge.'));
    }
  }
  return { ...ADVISORY, technique: 'twin_divergence' as const, reconciled,
    noMoralising: true, evidenceLabel: DEFERRED_20261215_EVIDENCE,
    ...licenceCarry(s?.licenceNote, issues), issues };
}

// 10. Scale ladder: monotonic totals, unit labels every pass.
export function scaleLadderAudit(input: unknown) {
  const issues: DefIssue[] = [];
  const s = snap(input, ['passes', 'licenceNote']);
  if (!s) corrupt(issues);
  const raw = snapArray(s?.passes, 6);
  const passes: Array<{ unit: string; total: number }> = [];
  for (const p of raw ?? []) {
    const r = snap(p, ['unit', 'total']);
    const unit = cleanText(r?.unit, 40, 'Unit label', issues);
    if (!r || !unit || !finiteIn(r.total, 0, 1e15)) { corrupt(issues); continue; }
    passes.push({ unit, total: r.total });
  }
  if (passes.length < 3 || passes.length > 4) {
    issues.push(warn('ladder_pass_count', 'Scale ladder reads best at 3-4 unit sizes.'));
  }
  for (let i = 1; i < passes.length; i += 1) {
    if (passes[i].total < passes[i - 1].total) {
      issues.push(fail('ladder_not_monotonic', 'Totals must grow (or hold) as units shrink; a drop breaks the proof.'));
      break;
    }
  }
  return { ...ADVISORY, technique: 'scale_ladder' as const, passes,
    evidenceLabel: DEFERRED_20261215_EVIDENCE,
    ...licenceCarry(s?.licenceNote, issues), issues };
}

// 11. Music stop (rationed) + muffled POV state shift.
export function musicStopMuffledPlan(input: unknown) {
  const issues: DefIssue[] = [];
  const s = snap(input, ['musicStops', 'stopOnVerdictLine', 'muffledTransitions', 'licenceNote']);
  if (!s) corrupt(issues);
  const stops = finiteIn(s?.musicStops, 0, 10) ? s.musicStops : -1;
  if (stops < 0) corrupt(issues);
  if (stops > 1) issues.push(warn('music_stop_overuse', 'Ration full music stops to max 1 per reel (hypothesis).'));
  if (stops === 1 && s?.stopOnVerdictLine !== true) {
    issues.push(warn('music_stop_placement', 'Spend the stop on the verdict line so it lands bare.'));
  }
  const muffledRaw = snapArray(s?.muffledTransitions, 4) ?? [];
  const states = new Set(['flashback', 'phone', 'dream', 'state_change']);
  const muffled = muffledRaw.filter((v): v is string =>
    typeof v === 'string' && states.has(v));
  if (muffled.length !== muffledRaw.length) {
    issues.push(warn('muffled_untagged', 'Tag each muffle with its POV state (flashback/phone/dream/state_change).'));
  }
  return { ...ADVISORY, technique: 'music_stop_muffled' as const,
    musicStops: Math.max(stops, 0), muffled,
    evidenceLabel: DEFERRED_20261215_EVIDENCE,
    ...licenceCarry(s?.licenceNote, issues), issues };
}

// 12. Case-by-length: caps labels, mixed-case captions.
export function caseByLengthAudit(input: unknown) {
  const issues: DefIssue[] = [];
  const s = snap(input, ['lines', 'licenceNote']);
  if (!s) corrupt(issues);
  const raw = snapArray(s?.lines, 40);
  let flagged = 0;
  for (const item of raw ?? []) {
    const r = snap(item, ['text', 'role']);
    const text = cleanText(r?.text, 200, 'Caption line', issues);
    if (!text) continue;
    const words = text.split(/\s+/).filter(Boolean);
    const letters = text.replace(/[^A-Za-z]/g, '');
    const allCaps = letters.length > 2 && letters === letters.toUpperCase();
    const isLabel = r?.role === 'label' || r?.role === 'punch_word';
    if (allCaps && !isLabel && words.length > 4) flagged += 1;
    if (allCaps && isLabel && words.length > 3) flagged += 1;
  }
  if (flagged > 0) {
    issues.push(warn('case_caps_long_line',
      'All-caps reads slower at length: caps for 1-3 word labels/punch words, mixed case for caption lines.'));
  }
  return { ...ADVISORY, technique: 'case_by_length' as const, flaggedLines: flagged,
    evidenceLabel: DEFERRED_20261215_EVIDENCE,
    ...licenceCarry(s?.licenceNote, issues), issues };
}

// 13. Colour-vision simulation (approx matrices) + never colour alone.
const CVD: Record<string, number[][]> = {
  protan: [[0.567, 0.433, 0], [0.558, 0.442, 0], [0, 0.242, 0.758]],
  deutan: [[0.625, 0.375, 0], [0.7, 0.3, 0], [0, 0.3, 0.7]],
};
function parseHex(v: unknown): [number, number, number] | null {
  if (typeof v !== 'string') return null;
  const m = /^#?([0-9a-f]{6})$/i.exec(v.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function colourVisionAudit(input: unknown) {
  const issues: DefIssue[] = [];
  const s = snap(input, ['pairs', 'licenceNote']);
  if (!s) corrupt(issues);
  const raw = snapArray(s?.pairs, 12);
  const results: Array<{ protanDistance: number; deutanDistance: number; collapses: boolean }> = [];
  for (const item of raw ?? []) {
    const r = snap(item, ['a', 'b', 'nonColourDifferentiator']);
    const a = parseHex(r?.a); const b = parseHex(r?.b);
    if (!a || !b) { corrupt(issues); continue; }
    const dist = (kind: string) => {
      const sim = (c: number[]) => CVD[kind].map((row) =>
        row[0] * c[0] + row[1] * c[1] + row[2] * c[2]);
      const sa = sim(a); const sb = sim(b);
      return Math.round(Math.hypot(sa[0] - sb[0], sa[1] - sb[1], sa[2] - sb[2]));
    };
    const protanDistance = dist('protan');
    const deutanDistance = dist('deutan');
    const collapses = Math.min(protanDistance, deutanDistance) < 40;
    if (collapses && r?.nonColourDifferentiator !== true) {
      issues.push(warn('cvd_pair_collapses',
        'Pair collapses under red-green simulation; add lightness separation plus shape/label — never colour alone.'));
    }
    results.push({ protanDistance, deutanDistance, collapses });
  }
  return { ...ADVISORY, technique: 'colour_vision' as const, pairs: results,
    simulationNote: 'Approximate Vienot/Brettel-style matrices; warning only, not a conformance claim.',
    evidenceLabel: DEFERRED_20261215_EVIDENCE,
    ...licenceCarry(s?.licenceNote, issues), issues };
}

// 14. Sunlight flare preview: contrast under ambient luminance floor.
export function sunlightPreviewPlan(input: unknown) {
  const issues: DefIssue[] = [];
  const s = snap(input, ['textLuminance', 'bgLuminance', 'flareLuminance', 'licenceNote']);
  if (!s) corrupt(issues);
  const ok = finiteIn(s?.textLuminance, 0, 1) && finiteIn(s?.bgLuminance, 0, 1);
  if (!ok) corrupt(issues);
  const flare = finiteIn(s?.flareLuminance, 0, 0.5) ? s.flareLuminance : 0.08;
  const ratio = (t: number, b: number) =>
    Math.round(((Math.max(t, b) + 0.05) / (Math.min(t, b) + 0.05)) * 100) / 100;
  const indoor = ok ? ratio(s!.textLuminance as number, s!.bgLuminance as number) : null;
  const sunlight = ok ? ratio((s!.textLuminance as number) + flare,
    (s!.bgLuminance as number) + flare) : null;
  if (sunlight !== null && sunlight < 3) {
    issues.push(warn('sunlight_contrast_collapse',
      'Caption contrast collapses under ambient flare; escalate stroke/box before approval.'));
  }
  return { ...ADVISORY, technique: 'sunlight_preview' as const,
    indoorRatio: indoor, sunlightRatio: sunlight, flareAssumed: flare,
    previewTogglePlanned: true, evidenceLabel: DEFERRED_20261215_EVIDENCE,
    ...licenceCarry(s?.licenceNote, issues), issues };
}

// 15. SCAMPER variant sheet from a proven seed.
const SCAMPER_LENSES = ['substitute', 'combine', 'adapt', 'modify',
  'put_to_other_use', 'eliminate', 'reverse'] as const;
export function scamperVariantPlan(input: unknown) {
  const issues: DefIssue[] = [];
  const s = snap(input, ['seedLabel', 'variantsByLens', 'shortlist', 'licenceNote']);
  if (!s) corrupt(issues);
  const seed = cleanText(s?.seedLabel, 200, 'Seed', issues);
  if (!seed) issues.push(fail('scamper_no_seed', 'SCAMPER transforms a proven seed; name it.'));
  const byLens = snap(s?.variantsByLens, [...SCAMPER_LENSES]);
  const counts: Record<string, number> = {};
  for (const lens of SCAMPER_LENSES) {
    const arr = snapArray(byLens?.[lens], 3);
    counts[lens] = arr ? arr.filter((v) =>
      typeof v === 'string' && !savedIgTextWithheld(v)).length : 0;
    if (counts[lens] === 0) issues.push(warn('scamper_lens_empty', `Lens "${lens}" has no variant yet (1-3 per lens).`));
  }
  const shortlist = snapArray(s?.shortlist, 5) ?? [];
  if (shortlist.length === 0) issues.push(warn('scamper_no_shortlist', 'Mandatory shortlist to human approval.'));
  return { ...ADVISORY, technique: 'scamper' as const, counts,
    shortlistCount: shortlist.length, humanApprovalRequired: true,
    evidenceLabel: DEFERRED_20261215_EVIDENCE,
    ...licenceCarry(s?.licenceNote, issues), issues };
}

// 16. Morphological box with cross-consistency pruning (bounded).
export function morphologicalBoxPlan(input: unknown) {
  const issues: DefIssue[] = [];
  const s = snap(input, ['dimensions', 'incompatiblePairs', 'usedCells', 'licenceNote']);
  if (!s) corrupt(issues);
  const dimsRaw = snapArray(s?.dimensions, 6);
  const dims: Array<{ name: string; values: string[] }> = [];
  for (const d of dimsRaw ?? []) {
    const r = snap(d, ['name', 'values']);
    const name = cleanText(r?.name, 40, 'Dimension', issues);
    const vals = (snapArray(r?.values, 6) ?? []).filter((v): v is string =>
      typeof v === 'string' && v.length <= 40 && !savedIgTextWithheld(v));
    if (!name || vals.length < 2) { corrupt(issues); continue; }
    dims.push({ name, values: [...new Set(vals)] });
  }
  if (dims.length < 3) issues.push(fail('morpho_thin', 'Box needs at least three dimensions with two values each.'));
  const totalCells = dims.reduce((acc, d) => acc * d.values.length, 1);
  if (totalCells > 10000) issues.push(warn('morpho_huge', 'Box over 10k cells; prune dimensions before generating.'));
  const incompat = (snapArray(s?.incompatiblePairs, 50) ?? [])
    .filter((v): v is string => typeof v === 'string' && v.length <= 120);
  const used = (snapArray(s?.usedCells, 200) ?? [])
    .filter((v): v is string => typeof v === 'string' && v.length <= 200);
  return { ...ADVISORY, technique: 'morphological_box' as const,
    dimensions: dims.map((d) => d.name), totalCells,
    incompatiblePairCount: incompat.length, usedCellCount: used.length,
    generateFrom: 'unexplored_consistent_cells', plannedNotRun: true,
    evidenceLabel: DEFERRED_20261215_EVIDENCE,
    ...licenceCarry(s?.licenceNote, issues), issues };
}

// 17. PiP zoom photo-sequence from buyer's own photos, flash-safe.
export function pipZoomPhotoPlan(input: unknown) {
  const issues: DefIssue[] = [];
  const s = snap(input, ['photoCount', 'photosBuyerOwned', 'flashSec',
    'sharpenOverlay', 'licenceNote']);
  if (!s) corrupt(issues);
  const count = finiteIn(s?.photoCount, 2, 20) && Number.isInteger(s.photoCount)
    ? s.photoCount : 0;
  if (!count) issues.push(fail('pip_photo_count', 'Photo sequence needs 2-20 photos.'));
  if (s?.photosBuyerOwned !== true) {
    issues.push(fail('pip_not_buyer_owned', 'PiP recipe runs on the buyer\'s own photos; third-party photos need recorded licence.'));
  }
  const flash = finiteIn(s?.flashSec, 0.05, 1) ? s.flashSec : 0.1;
  if (1 / flash > 3 && count > 3) {
    issues.push(warn('pip_flash_rate', 'Flash trims above ~3/s risk flash-safety limits; lengthen flashes or cut count.'));
  }
  if (s?.sharpenOverlay !== true) {
    issues.push(warn('pip_no_sharpen', 'Re-overlay the sharp original after zoom-out to fix blur.'));
  }
  return { ...ADVISORY, technique: 'pip_zoom_photo' as const, photoCount: count,
    flashSec: flash, plannedNotRun: true,
    evidenceLabel: DEFERRED_20261215_EVIDENCE,
    ...licenceCarry(s?.licenceNote, issues), issues };
}

// 18. Diegetic wall-projection text with safe-zone fallback.
export function diegeticWallTextPlan(input: unknown) {
  const issues: DefIssue[] = [];
  const s = snap(input, ['negativeSpaceReserved', 'flatSurface', 'titleText',
    'fallbackSafeZoneTitle', 'licenceNote']);
  if (!s) corrupt(issues);
  const title = cleanText(s?.titleText, 80, 'Title text', issues);
  if (!title) issues.push(fail('wall_no_title', 'Wall text needs a short title.'));
  if (s?.negativeSpaceReserved !== true || s?.flatSurface !== true) {
    issues.push(warn('wall_no_surface', 'Capture must leave empty flat wall space; otherwise use the safe-zone title.'));
  }
  if (s?.fallbackSafeZoneTitle !== true) {
    issues.push(warn('wall_no_fallback', 'Always plan the safe-zone title fallback.'));
  }
  return { ...ADVISORY, technique: 'diegetic_wall_text' as const,
    perspectiveMapped: s?.flatSurface === true, plannedNotRun: true,
    evidenceLabel: DEFERRED_20261215_EVIDENCE,
    ...licenceCarry(s?.licenceNote, issues), issues };
}

// 19. Depth-map transition, bounded + flash-safe + fallback.
export function depthTransitionPlan(input: unknown) {
  const issues: DefIssue[] = [];
  const s = snap(input, ['durationSec', 'strength', 'depthAvailable', 'fallback', 'licenceNote']);
  if (!s) corrupt(issues);
  const duration = finiteIn(s?.durationSec, 0.2, 1.2) ? s.durationSec : null;
  if (duration === null) issues.push(warn('depth_duration', 'Bound depth transition to 0.2-1.2s.'));
  const strength = finiteIn(s?.strength, 0, 1) ? s.strength : null;
  if (strength === null || strength > 0.8) {
    issues.push(warn('depth_strength', 'Cap displacement strength at 0.8 to stay flash/comfort safe (hypothesis).'));
  }
  if (s?.depthAvailable !== true) {
    issues.push(warn('depth_unavailable', 'No depth estimate: fall back to a plain cut/zoom, disclosed.'));
  }
  return { ...ADVISORY, technique: 'depth_transition' as const,
    durationSec: duration, strength, plannedNotRun: true,
    evidenceLabel: DEFERRED_20261215_EVIDENCE,
    ...licenceCarry(s?.licenceNote, issues), issues };
}

// 20. Manga-panel composite: buyer-owned art only in agency mode.
export function mangaPanelPlan(input: unknown) {
  const issues: DefIssue[] = [];
  const s = snap(input, ['panelCount', 'artBuyerOwned', 'agencyMode',
    'beatSynced', 'licenceNote']);
  if (!s) corrupt(issues);
  const count = finiteIn(s?.panelCount, 2, 16) && Number.isInteger(s.panelCount)
    ? s.panelCount : 0;
  if (!count) issues.push(fail('manga_panel_count', 'Composite needs 2-16 panels.'));
  if (s?.agencyMode === true && s?.artBuyerOwned !== true) {
    issues.push(fail('manga_agency_blocked', 'Licence-unknown panels/art blocked in agency mode; buyer-owned art only.'));
  }
  if (s?.beatSynced !== true) issues.push(warn('manga_beat_sync', 'Cut flash panels to beats.'));
  return { ...ADVISORY, technique: 'manga_panel' as const, panelCount: count,
    strokeCutouts: true, plannedNotRun: true,
    evidenceLabel: DEFERRED_20261215_EVIDENCE,
    ...licenceCarry(s?.licenceNote, issues), issues };
}

// 21. Phone cinematic capture preset + ingest warnings.
export function phoneCinematicPreset(input: unknown) {
  const issues: DefIssue[] = [];
  const s = snap(input, ['fps', 'shutterDenominator', 'wbLocked', 'iso',
    'variableFps', 'licenceNote']);
  if (!s) corrupt(issues);
  const fps = finiteIn(s?.fps, 12, 240) ? s.fps : 24;
  const shutter = finiteIn(s?.shutterDenominator, 12, 8000)
    ? s.shutterDenominator : fps * 2;
  if (Math.abs(shutter - fps * 2) > fps * 0.25) {
    issues.push(warn('phone_shutter', '180-degree shutter: denominator near 2x fps.'));
  }
  if (s?.wbLocked !== true) issues.push(warn('phone_wb', 'Auto white-balance first, then lock it.'));
  if (finiteIn(s?.iso, 25, 12800) && s.iso > 400) {
    issues.push(warn('phone_iso', 'Keep ISO low; add light instead.'));
  }
  if (s?.variableFps === true) {
    issues.push(warn('phone_variable_fps', 'Variable fps ingest: conform before edit or audio drifts.'));
  }
  return { ...ADVISORY, technique: 'phone_cinematic' as const,
    preset: { fps, shutter: `1/${Math.round(shutter)}`, wbLocked: s?.wbLocked === true },
    captureCardPlanned: true, evidenceLabel: DEFERRED_20261215_EVIDENCE,
    ...licenceCarry(s?.licenceNote, issues), issues };
}

// 22. Relight pass: named styles, disclosure, no identity alteration.
const RELIGHT_STYLES = ['golden_hour', 'rembrandt', 'venetian_blind',
  'window_soft', 'neon_practical'] as const;
export function relightPassPlan(input: unknown) {
  const issues: DefIssue[] = [];
  const s = snap(input, ['style', 'disclosed', 'comparePlainGrade',
    'identityAlteration', 'licenceNote']);
  if (!s) corrupt(issues);
  const style = typeof s?.style === 'string'
    && (RELIGHT_STYLES as readonly string[]).includes(s.style) ? s.style : null;
  if (!style) issues.push(fail('relight_style', `Pick a named style: ${RELIGHT_STYLES.join(', ')}.`));
  if (s?.identityAlteration === true) {
    issues.push(fail('relight_identity', 'Relighting must never alter identity/face structure.'));
  }
  if (s?.disclosed !== true) issues.push(warn('relight_disclosure', 'Disclose AI relighting in the approval preview.'));
  if (s?.comparePlainGrade !== true) issues.push(warn('relight_compare', 'Compare against the plain grade before approving.'));
  return { ...ADVISORY, technique: 'relight_pass' as const, style,
    humanApprovalRequired: true, plannedNotRun: true,
    evidenceLabel: DEFERRED_20261215_EVIDENCE,
    ...licenceCarry(s?.licenceNote, issues), issues };
}

// Prompt selection: hook/originality first, override preserved.
const TECHNIQUE_RULES: Record<DeferredTechniqueId, string> = {
  comment_persona_open: 'Cold open may voice the target segment via a comment bubble; synthetic comments are labelled synthetic, never attributed to a real viewer; segment in first 3s, data beat, one starter action.',
  application_content: 'When buyerDetail holds a real case, apply the method live inside that scenario (shown, not claimed); never invent a client or result.',
  edl_batch: 'Batch work is decision-list first (source/in/out/track/caption/licence per cut), queued renders, one review wall, approval per reel.',
  quote_search_sourcing: 'Premise clips may be found by searching the exact dialogue line; vision-verify the scene, licence unknown, human approval, blocked in agency mode.',
  tell_then_show: 'Claim first, proof within ~1.5s; tag shots primary/secondary/wallpaper and ration wallpaper filler.',
  a_roll_lock: 'Lock voice timing before clip durations; trim on action points; stretch thin coverage (slow-mo, punch-in) before repeating a clip.',
  nine_shot_coverage: 'Repeated subjects need scale-diverse coverage; never three same-scale shots in a row.',
  sorted_bar_reveal: 'Data bars reveal ascending with the benchmark highlighted; buyer data only, source + date burned in.',
  twin_divergence: 'Twin comparisons lock identical input on screen, show per-period interest, and reconcile arithmetic; no moralising.',
  scale_ladder: 'Scale proofs re-measure with shrinking units, totals monotonic, unit labelled every pass.',
  music_stop_muffled: 'At most one full music stop, spent on the verdict line; muffle only as a tagged POV state shift.',
  case_by_length: 'All-caps only for 1-3 word labels/punch words; caption lines in mixed case.',
  colour_vision: 'Never encode meaning by colour alone; red/green pairs need lightness + shape/label separation.',
  sunlight_preview: 'Check caption contrast under ambient flare; escalate stroke/box if it collapses outdoors.',
  scamper: 'Variants come from SCAMPER lenses on a proven seed with per-lens provenance and a human shortlist, not near-clones.',
  morphological_box: 'Generate from unexplored consistent cells of the niche box (hook x proof x setting x payoff x caption); prune incompatible pairs.',
  pip_zoom_photo: 'Photo sequences use the buyer\'s own photos, flash-safe trims, sharp original re-overlaid after zoom-out.',
  diegetic_wall_text: 'Wall-projected titles need reserved flat negative space at capture and a safe-zone fallback.',
  depth_transition: 'Depth transitions are short, strength-capped, flash-safe, with a disclosed plain-cut fallback.',
  manga_panel: 'Manga composites use buyer-owned art (agency mode blocks licence-unknown panels), beat-synced with stroke cutouts.',
  phone_cinematic: 'Creator capture card: 24fps, 180-degree shutter, white-balance locked, low ISO; warn on variable fps.',
  relight_pass: 'Relighting uses named styles with disclosure and plain-grade compare; never alter identity.',
};

export function selectDeferredPromptRules(input: unknown) {
  const issues: DefIssue[] = [];
  const s = snap(input, ['niche', 'goal', 'buyerDetail', 'userOverrideTechniques']);
  const niche = cleanText(s?.niche, 200, 'Niche', issues);
  const goal = cleanText(s?.goal, 400, 'Goal', issues);
  const buyerDetail = cleanText(s?.buyerDetail, 2000, 'Buyer detail', issues);
  const valid = new Set(DEFERRED_TECHNIQUES.map((t) => t.id));
  let techniques: DeferredTechniqueId[] = [];
  let source: 'auto' | 'user_override' = 'auto';
  const overrideRaw = snapArray(s?.userOverrideTechniques, 22);
  if (overrideRaw && overrideRaw.length > 0) {
    const picked = overrideRaw.filter((v): v is DeferredTechniqueId =>
      typeof v === 'string' && valid.has(v as DeferredTechniqueId));
    if (picked.length > 0) { techniques = [...new Set(picked)]; source = 'user_override'; }
    else issues.push(warn('deferred_override_invalid', 'Technique override unusable — auto-selection used instead.'));
  }
  if (source === 'auto') {
    const hay = `${niche} ${goal}`.toLowerCase();
    const pick = (id: DeferredTechniqueId) => {
      if (!techniques.includes(id)) techniques.push(id);
    };
    // Hook/originality first.
    if (/finance|money|invest|budget|tax|coach|consult|business|education|explain/.test(hay)) {
      pick('comment_persona_open'); pick('application_content');
    }
    if (/data|chart|rank|compare|versus|vs\b|stat/.test(hay)) {
      pick('sorted_bar_reveal'); pick('twin_divergence'); pick('scale_ladder');
    }
    if (/idea|variant|remix|growth|trend|format/.test(hay)) {
      pick('scamper'); pick('morphological_box');
    }
    if (/film|cinematic|travel|vlog|story|anime|comic|photo|product/.test(hay)) {
      pick('pip_zoom_photo'); pick('diegetic_wall_text');
      pick('depth_transition'); pick('manga_panel'); pick('phone_cinematic');
    }
    if (/edit|b-?roll|coverage|talking|tutorial/.test(hay)) {
      pick('tell_then_show'); pick('a_roll_lock'); pick('nine_shot_coverage');
    }
    if (/music|sound|audio|song/.test(hay)) pick('music_stop_muffled');
    if (/batch|agency|client|volume|workflow/.test(hay)) pick('edl_batch');
    if (/movie|scene|dialogue|clip|meme/.test(hay)) pick('quote_search_sourcing');
    if (techniques.length === 0) {
      pick('comment_persona_open'); pick('tell_then_show'); pick('case_by_length');
    }
    // Legibility guards ride along with any selection.
    pick('case_by_length'); pick('colour_vision'); pick('sunlight_preview');
  }
  const rules = techniques.map((id) => TECHNIQUE_RULES[id]);
  if (buyerDetail) {
    rules.push(`Buyer-supplied detail (only figures/proof allowed): ${buyerDetail}`);
  } else {
    rules.push('No buyer figures/proof supplied — keep the reel figure-free or ask; never invent amounts, results or timelines.');
  }
  rules.push(`Evidence: ${DEFERRED_20261215_EVIDENCE}. Advisory only; human approval gate unchanged; nothing auto-publishes; no licence is cleared here.`);
  return { ...ADVISORY, techniques, source, rules,
    evidenceLabel: DEFERRED_20261215_EVIDENCE, issues };
}

export function deferredPromptBlock(input: {
  niche?: string; goal?: string; buyerDetail?: string;
  userOverrideTechniques?: DeferredTechniqueId[];
}): string {
  const sel = selectDeferredPromptRules(input);
  return [
    `Deferred techniques, cycle 3 (${sel.techniques.join(', ') || 'none'}; ${sel.source}; ${sel.evidenceLabel}):`,
    ...sel.rules.map((r) => `- ${r}`),
  ].join('\n');
}
