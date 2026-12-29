// Batch 62 hunt — guards + new quality option names.
// Hunted fresh: hookTournament, coherenceLint, beatSyncCut,
// duckingEnvelope, seamLint, stanceDetector, contrast. Probes
// temp-dir only, fake numbers; no ledger/store/data, no
// provider/network. Guards only: owners NOT edited;
// BATCH62_OWNER_FIXES ranks source fixes. Dry, fail-closed,
// providerCalls 0, publishes false, licence verbatim, approval
// gate untouched. Options NAMES ONLY.
// Probed real defects: hookTournamentPromptBlock echoes a phone
// topic/buyerDetail verbatim into the generation prompt;
// coherenceLint rankCandidatesByTagOverlap returns phone ids +
// guarantee tags verbatim and retimeScenesToVoice preserves a
// phone voiceoverLine. The other five owners are already
// hardened (fail-closed/unmeasured on corrupt input); guards
// pin that behaviour and screen claim text at the boundary.
import {
  ensureSpecificStakeHookCandidates, figureHonestyNotes,
  hookTournamentPromptBlock, runHookTournament, scoreHookCandidate,
} from './hookTournament';
import {
  lintBlocksApproval, lintRunCoherence, lintSceneCoherence,
  matchNouns, plainCoherenceReason, plainCoherenceSummary,
  rankCandidatesByTagOverlap, retimeScenesToVoice,
} from './coherenceLint';
import {
  planBeatSyncCut, sanitizeBeats, trimBeatMapToTimeline,
} from './beatSyncCut';
import {
  auditDuckingEnvelopeForRun, sanitizeDuckingEnvelope,
} from './duckingEnvelope';
import {
  auditSeams, seamPlan, seamPlanDisclosures,
} from './seamLint';
import {
  detectStanceVerdict, detectVerdictLine, stanceSensitiveHit,
} from './stanceDetector';
import {
  compositeOver, contrastRatio, parseCssRgbAlpha, parseHex,
  pickReadableText, relativeLuminance,
} from './contrast';

export type StrictVerdict = 'pass' | 'warn' | 'block';
export interface StrictResult<T> {
  verdict: StrictVerdict; reasons: string[]; warnings: string[]; value: T | null;
}
const block = <T>(reasons: string[]): StrictResult<T> =>
  ({ verdict: 'block', reasons, warnings: [], value: null });
const pass = <T>(value: T, warnings: string[] = []): StrictResult<T> =>
  ({ verdict: warnings.length ? 'warn' : 'pass', reasons: [], warnings, value });
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
export const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
export function sensitiveHit(text: string): boolean {
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(text)
    || (text.match(/\d[\d .-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || /\b(otp|cvv|password|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text);
}
const INJECTION = /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
const GUARANTEE = /\bguarantee[ds]?\b/i;
const CLEARANCE = /\b(all rights cleared|rights cleared|cleared for (commercial|use)|fully cleared|licen[cs]e cleared|clearance granted)\b/i;
const textGate = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max
  && !INVISIBLE.test(v) && !sensitiveHit(v) && !INJECTION.test(v)
  && !GUARANTEE.test(v) && !CLEARANCE.test(v);
const optText = (v: unknown, max: number): boolean =>
  v === undefined || v === null || v === '' || textGate(v, max);
const tryOwner = <T>(fn: () => T): T | null => {
  try { return fn(); } catch { return null; }
};
const jsonGate = (v: unknown, max: number): string | null => {
  const text = tryOwner(() => JSON.stringify(v));
  const scan = text?.replace(/\d+\.\d+/g, '0');
  return text && scan && text.length <= max && !INVISIBLE.test(text)
    && !sensitiveHit(scan) && !INJECTION.test(text)
    && !GUARANTEE.test(text) && !CLEARANCE.test(text) ? text : null;
};
const finiteIn = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const intIn = (v: unknown, lo: number, hi: number): v is number =>
  Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;

// 1. hookTournament — WORST: prompt block echoes phone topic +
// buyerDetail verbatim into the generation prompt. Candidate
// scoring itself withholds sensitive/guarantee candidates.
export function strictHookTournamentPromptBlock(params: unknown): StrictResult<{ prompt: string }> {
  if (!isRec(params) || !textGate(params.topic, 300)
    || !optText(params.buyerDetail, 600)
    || (params.count !== undefined && !intIn(params.count, 1, 20))
    || (params.maxTitleChars !== undefined && !intIn(params.maxTitleChars, 10, 200))
    || (params.families !== undefined
      && (!Array.isArray(params.families) || params.families.length > 20
        || params.families.some((f) => !textGate(f, 60))))) {
    return block(['hook prompt inputs corrupt/sensitive/guarantee — owner echoes phone topic/detail into the generation prompt']);
  }
  const prompt = tryOwner(() => hookTournamentPromptBlock(params as never));
  if (!prompt || sensitiveHit(prompt) || GUARANTEE.test(prompt)) {
    return block(['hook prompt failed/sensitive — withheld']);
  }
  return pass({ prompt }, ['prompt only — candidates still scored/gated, approval gate on']);
}
export function strictScoreHookCandidate(params: unknown): StrictResult<{
  result: ReturnType<typeof scoreHookCandidate>;
}> {
  if (!isRec(params) || !isRec(params.candidate)
    || !jsonGate(params.candidate, 50_000)) {
    return block(['hook candidate corrupt/sensitive/guarantee — score withheld']);
  }
  const result = tryOwner(() => scoreHookCandidate(params.candidate as never));
  if (!result || !jsonGate(result, 100_000)) {
    return block(['hook score failed/sensitive — withheld']);
  }
  return pass({ result }, ['score only — human approval gate on']);
}
export function strictRunHookTournament(params: unknown): StrictResult<{
  result: ReturnType<typeof runHookTournament>;
}> {
  if (!isRec(params) || !Array.isArray(params.candidates)
    || params.candidates.length === 0 || params.candidates.length > 100
    || !jsonGate(params.candidates, 500_000)) {
    return block(['hook field corrupt/empty/sensitive — owner throws on empty, tournament withheld']);
  }
  const result = tryOwner(() => runHookTournament(params.candidates as never));
  if (!result || !jsonGate(result, 500_000)) {
    return block(['hook tournament failed/sensitive — withheld']);
  }
  return pass({ result }, ['ranking only — human approval gate on']);
}
export function strictEnsureSpecificStake(params: unknown): StrictResult<{
  result: ReturnType<typeof ensureSpecificStakeHookCandidates>;
}> {
  if (!isRec(params) || !Array.isArray(params.candidates)
    || params.candidates.length > 100
    || !optText(params.buyerDetail, 600)
    || !jsonGate(params.candidates, 500_000)) {
    return block(['stake-hook inputs corrupt/sensitive — withheld, stake never invented']);
  }
  const result = tryOwner(() => ensureSpecificStakeHookCandidates(
    params.candidates as never, { buyerDetail: params.buyerDetail as string | undefined }));
  if (!result || !jsonGate(result, 500_000)) {
    return block(['stake-hook ensure failed/sensitive — withheld']);
  }
  return pass({ result }, ['stake from buyerDetail only — never invented']);
}
export function strictFigureHonestyNotes(params: unknown): StrictResult<{ notes: string }> {
  if (!isRec(params) || !textGate(params.detail, 600)) {
    return block(['detail corrupt/sensitive/guarantee — honesty notes withheld']);
  }
  const notes = tryOwner(() => figureHonestyNotes(params.detail as string));
  if (notes === null) return block(['figure honesty failed — unmeasured']);
  return pass({ notes });
}

// 2. coherenceLint — rankCandidates returns phone ids/guarantee
// tags verbatim; retime preserves phone voiceover lines. Lint
// itself fails closed unmeasured on corrupt input.
export function strictRankCandidates(params: unknown): StrictResult<{
  ranked: ReturnType<typeof rankCandidatesByTagOverlap>;
}> {
  if (!isRec(params) || !Array.isArray(params.candidates)
    || params.candidates.length > 500
    || params.candidates.some((c) => !isRec(c) || !textGate(c.id, 200)
      || (c.tags !== undefined && (!Array.isArray(c.tags)
        || c.tags.some((t) => !textGate(t, 100))))
      || !optText(c.title, 300))
    || !Array.isArray(params.concreteNouns)
    || params.concreteNouns.length > 200
    || params.concreteNouns.some((n) => !textGate(n, 100))) {
    return block(['rank inputs corrupt/sensitive/guarantee — owner returns phone ids and guarantee tags verbatim']);
  }
  const ranked = tryOwner(() => rankCandidatesByTagOverlap(
    params.candidates as never, params.concreteNouns as string[]));
  if (!ranked || !jsonGate(ranked, 500_000)) {
    return block(['candidate ranking failed/sensitive — withheld']);
  }
  return pass({ ranked }, ['tag overlap only — vision/licence gates still apply']);
}
export function strictRetimeScenesToVoice(params: unknown): StrictResult<{
  result: ReturnType<typeof retimeScenesToVoice>;
}> {
  if (!isRec(params) || !Array.isArray(params.scenes)
    || params.scenes.length === 0 || params.scenes.length > 100
    || params.scenes.some((s) => !isRec(s)
      || !finiteIn(s.durationSec, 0.01, 600)
      || !textGate(s.voiceoverLine, 1000))
    || !Array.isArray(params.voiceLineTimings)
    || params.voiceLineTimings.length > 100
    || !jsonGate(params.voiceLineTimings, 100_000)
    || !Array.isArray(params.beatTimestampsSec)
    || params.beatTimestampsSec.length > 1000
    || params.beatTimestampsSec.some((t) => !finiteIn(t, 0, 3600))
    || (params.minSceneSec !== undefined
      && !finiteIn(params.minSceneSec, 0.1, 10))) {
    return block(['retime inputs corrupt/sensitive/NaN — owner preserves phone voiceover lines verbatim']);
  }
  const result = tryOwner(() => retimeScenesToVoice(
    params.scenes as never, params.voiceLineTimings as never,
    params.beatTimestampsSec as number[],
    (params.minSceneSec as number | undefined) ?? 2));
  if (!result || !jsonGate(result, 500_000)) {
    return block(['retime failed/sensitive — withheld']);
  }
  return pass({ result }, ['timing only — approval gate on']);
}
export function strictLintSceneCoherence(params: unknown): StrictResult<{
  result: ReturnType<typeof lintSceneCoherence>;
}> {
  if (!isRec(params) || !jsonGate(params, 200_000)) {
    return block(['scene lint input corrupt/sensitive — coherence unmeasured, never passed']);
  }
  const result = tryOwner(() => lintSceneCoherence(params as never));
  if (!result || !jsonGate(result, 200_000)) {
    return block(['scene lint failed/sensitive — withheld']);
  }
  return pass({ result },
    result.results.some((r) => !r.passed)
      ? ['coherence issues present — approval blocked until fixed']
      : ['coherence lint only — not a quality score']);
}
export function strictLintRunCoherence(params: unknown): StrictResult<{
  result: ReturnType<typeof lintRunCoherence>;
}> {
  if (!isRec(params) || !jsonGate(params, 500_000)) {
    return block(['run lint input corrupt/sensitive — coherence unmeasured, never passed']);
  }
  const result = tryOwner(() => lintRunCoherence(params as never));
  if (!result || !jsonGate(result, 500_000)) {
    return block(['run lint failed/sensitive — withheld']);
  }
  return pass({ result }, ['coherence lint only — approval gate on']);
}
export function strictLintBlocksApproval(params: unknown): StrictResult<{ blocks: boolean }> {
  if (!isRec(params) || !isRec(params.report) || !jsonGate(params.report, 500_000)) {
    return block(['lint report corrupt/sensitive — approval read withheld, fail closed']);
  }
  const blocks = tryOwner(() => lintBlocksApproval(params.report as never));
  if (blocks === null) return block(['lint approval read failed — fail closed']);
  return pass({ blocks },
    blocks ? ['lint blocks approval'] : ['lint does not block — other gates still apply']);
}
export function strictPlainCoherenceText(params: unknown): StrictResult<{ text: string }> {
  if (!isRec(params) || !jsonGate(params.value, 500_000)
    || (params.kind !== 'reason' && params.kind !== 'summary')) {
    return block(['coherence text input corrupt/sensitive — withheld']);
  }
  const text = tryOwner(() => params.kind === 'reason'
    ? plainCoherenceReason(params.value as never)
    : plainCoherenceSummary(params.value as never));
  if (!text || sensitiveHit(text) || GUARANTEE.test(text)) {
    return block(['coherence text failed/sensitive — withheld']);
  }
  return pass({ text });
}
export function strictMatchNouns(params: unknown): StrictResult<{ matched: string[] }> {
  if (!isRec(params) || !Array.isArray(params.nouns)
    || params.nouns.length > 200
    || params.nouns.some((n) => !textGate(n, 100))
    || !Array.isArray(params.texts) || params.texts.length > 200
    || params.texts.some((t) => !textGate(t, 1000))) {
    return block(['noun match inputs corrupt/sensitive — withheld']);
  }
  const matched = tryOwner(() => matchNouns(
    params.nouns as string[], params.texts as string[]));
  if (!matched) return block(['noun match failed — unmeasured']);
  return pass({ matched });
}

// 3. beatSyncCut — hardened (batch53): caps, id validation,
// fail-closed. Guard pins boundary + claim screening.
const beatMapGate = (m: unknown): boolean => isRec(m)
  && (m.bpm === null || finiteIn(m.bpm, 40, 220))
  && Array.isArray(m.beatsSec) && m.beatsSec.length <= 10_000
  && m.beatsSec.every((t) => finiteIn(t, 0, 3600))
  && (m.downbeatsSec === undefined
    || (Array.isArray(m.downbeatsSec) && m.downbeatsSec.length <= 2500
      && m.downbeatsSec.every((t) => finiteIn(t, 0, 3600))))
  && (m.source === 'detected' || m.source === 'declared' || m.source === 'none');
export function strictPlanBeatSyncCut(params: unknown): StrictResult<{
  plan: ReturnType<typeof planBeatSyncCut>;
}> {
  if (!isRec(params) || !Array.isArray(params.clips)
    || params.clips.length === 0 || params.clips.length > 100
    || params.clips.some((c) => !isRec(c) || !textGate(c.id, 200)
      || !finiteIn(c.durationSec, 0.01, 600))
    || !beatMapGate(params.beatMap)
    || (params.options !== undefined && !jsonGate(params.options, 50_000))) {
    return block(['beat-sync inputs corrupt/sensitive/oversize — plan withheld, no sync claimed']);
  }
  const plan = tryOwner(() => planBeatSyncCut(
    params.clips as never, params.beatMap as never,
    (params.options as never) ?? {}));
  if (!plan || !jsonGate(plan, 500_000)) {
    return block(['beat-sync plan failed/sensitive — withheld']);
  }
  return pass({ plan },
    plan.ok ? ['plan only — estimated grids stay labelled estimated']
      : ['plan failed closed — no beat sync claimed']);
}
export function strictSanitizeBeats(params: unknown): StrictResult<{ beats: number[] }> {
  if (!isRec(params) || !Array.isArray(params.beats)
    || params.beats.length > 10_000
    || !finiteIn(params.totalSec, 0.01, 3600)) {
    return block(['beats corrupt/oversize — withheld']);
  }
  const beats = tryOwner(() => sanitizeBeats(
    params.beats as number[], params.totalSec as number));
  if (!beats || beats.some((t) => !finiteIn(t, 0, params.totalSec as number))) {
    return block(['beat sanitize failed — unmeasured']);
  }
  return pass({ beats });
}
export function strictTrimBeatMap(params: unknown): StrictResult<{
  result: ReturnType<typeof trimBeatMapToTimeline>;
}> {
  if (!isRec(params) || !beatMapGate(params.beatMap)
    || !finiteIn(params.totalSec, 0.01, 3600)) {
    return block(['beat map corrupt/oversize — trim withheld']);
  }
  const result = tryOwner(() => trimBeatMapToTimeline(
    params.beatMap as never, params.totalSec as number));
  if (!result || !jsonGate(result, 500_000)) {
    return block(['beat trim failed — unmeasured']);
  }
  return pass({ result },
    result.trimmedCount ? ['trim disclosed — cuts planned on remaining beats only'] : []);
}

// 4. duckingEnvelope — hardened: forged measured records
// sanitize to undefined, corrupt run audits unmeasured.
export function strictSanitizeDuckingEnvelope(params: unknown): StrictResult<{
  record: ReturnType<typeof sanitizeDuckingEnvelope> | null;
}> {
  if (!isRec(params) || !isRec(params.raw) || !jsonGate({ ...params.raw, version: undefined }, 200_000)) {
    return block(['ducking record corrupt/sensitive — unmeasured, never a pass']);
  }
  const record = tryOwner(() => sanitizeDuckingEnvelope(params.raw));
  if (record === undefined && isRec(params.raw)
    && typeof params.raw.version === 'string') {
    return pass({ record: null },
      ['record rejected — ducking unmeasured, not a pass']);
  }
  if (!record || !jsonGate(record, 200_000)) {
    return block(['ducking sanitize failed/sensitive — withheld']);
  }
  return pass({ record }, ['envelope record only — depth as recorded, approval gate on']);
}
export function strictAuditDuckingEnvelope(params: unknown): StrictResult<{
  result: ReturnType<typeof auditDuckingEnvelopeForRun>;
}> {
  if (!isRec(params) || !isRec(params.run) || !jsonGate(params.run, 500_000)) {
    return block(['ducking audit input corrupt/sensitive — unmeasured, never a pass']);
  }
  const result = tryOwner(() => auditDuckingEnvelopeForRun(params.run as never));
  if (!result || !jsonGate(result, 200_000)) {
    return block(['ducking audit failed/sensitive — withheld']);
  }
  return pass({ result },
    result.verdict === 'unmeasured'
      ? ['ducking unmeasured — not a pass']
      : ['ducking audit only — approval gate on']);
}

// 5. seamLint — hardened: corrupt scenes audit unmeasured,
// forged plans disclose unmeasured. Guard screens cue text.
const seamSceneGate = (s: unknown): boolean => isRec(s)
  && finiteIn(s.durationSec, 0.01, 600)
  && textGate(s.visualSourceType, 60)
  && optText(s.soundCue, 300) && optText(s.voiceoverLine, 1000);
export function strictAuditSeams(params: unknown): StrictResult<{
  issues: ReturnType<typeof auditSeams>;
}> {
  if (!isRec(params) || !Array.isArray(params.scenes)
    || params.scenes.length < 2 || params.scenes.length > 100
    || !params.scenes.every(seamSceneGate)) {
    return block(['seam scenes corrupt/sensitive — seams unmeasured, never clean']);
  }
  const issues = tryOwner(() => auditSeams(params.scenes as never));
  if (!issues || !jsonGate(issues, 200_000)) {
    return block(['seam audit failed/sensitive — withheld']);
  }
  return pass({ issues },
    issues.length ? ['seam issues present — human judges the cut'] : []);
}
export function strictSeamPlan(params: unknown): StrictResult<{
  plans: ReturnType<typeof seamPlan>;
}> {
  if (!isRec(params) || !Array.isArray(params.scenes)
    || params.scenes.length < 2 || params.scenes.length > 100
    || !params.scenes.every(seamSceneGate)) {
    return block(['seam scenes corrupt/sensitive — no seam judged hard_cut_ok']);
  }
  const plans = tryOwner(() => seamPlan(params.scenes as never));
  if (!plans || !jsonGate(plans, 200_000)) {
    return block(['seam plan failed/sensitive — withheld']);
  }
  return pass({ plans }, ['advisory plan, not rendered — approval gate on']);
}
export function strictSeamPlanDisclosures(params: unknown): StrictResult<{ lines: string[] }> {
  if (!isRec(params) || !Array.isArray(params.plans)
    || params.plans.length > 100 || !jsonGate(params.plans, 200_000)) {
    return block(['seam plans corrupt/sensitive — disclosures withheld']);
  }
  const lines = tryOwner(() => seamPlanDisclosures(params.plans as never));
  if (!lines || lines.some((l) => sensitiveHit(l) || GUARANTEE.test(l))) {
    return block(['seam disclosures failed/sensitive — withheld']);
  }
  return pass({ lines });
}

// 6. stanceDetector — hardened: sensitive lines unmeasured,
// guarantee verdicts do not pass. Guard screens boundary.
export function strictDetectStanceVerdict(params: unknown): StrictResult<{
  result: ReturnType<typeof detectStanceVerdict>;
}> {
  if (!isRec(params) || !textGate(params.text, 2000)) {
    return block(['stance line corrupt/sensitive/guarantee — verdict unmeasured, never passed']);
  }
  const result = tryOwner(() => detectStanceVerdict(params.text as string));
  if (!result || !jsonGate(result, 50_000)) {
    return block(['stance detect failed — unmeasured']);
  }
  return pass({ result },
    result.verdict ? ['stance signal only — not a quality score'] : []);
}
export function strictDetectVerdictLine(params: unknown): StrictResult<{
  result: ReturnType<typeof detectVerdictLine>;
}> {
  if (!isRec(params) || !textGate(params.text, 2000)) {
    return block(['verdict line corrupt/sensitive/guarantee — unmeasured']);
  }
  const result = tryOwner(() => detectVerdictLine(params.text as string));
  if (!result || !jsonGate(result, 50_000)) {
    return block(['verdict detect failed — unmeasured']);
  }
  return pass({ result });
}
export function strictStanceSensitiveHit(params: unknown): StrictResult<{ hit: boolean }> {
  if (!isRec(params) || typeof params.text !== 'string'
    || params.text.length > 5000) {
    return block(['stance sensitive input corrupt — withheld']);
  }
  const hit = tryOwner(() => stanceSensitiveHit(params.text as string));
  if (hit === null) return block(['stance sensitive read failed — unmeasured']);
  return pass({ hit }, hit ? ['sensitive pattern — redact before any gate'] : []);
}

// 7. contrast — hardened: NaN/alpha>1/huge channels null,
// pickReadableText null below WCAG AA. Guard pins boundary.
const rgbGate = (v: unknown): boolean => isRec(v)
  && intIn(v.r, 0, 255) && intIn(v.g, 0, 255) && intIn(v.b, 0, 255);
export function strictParseHex(params: unknown): StrictResult<{
  rgb: ReturnType<typeof parseHex>;
}> {
  if (!isRec(params) || typeof params.hex !== 'string'
    || !/^#[0-9a-fA-F]{6}$/.test(params.hex)) {
    return block(['hex corrupt — colour unmeasured']);
  }
  const rgb = tryOwner(() => parseHex(params.hex as string));
  if (rgb === null) return block(['hex parse failed — unmeasured']);
  return pass({ rgb });
}
export function strictParseCssRgbAlpha(params: unknown): StrictResult<{
  result: ReturnType<typeof parseCssRgbAlpha>;
}> {
  if (!isRec(params) || typeof params.css !== 'string'
    || params.css.length > 100 || sensitiveHit(params.css)) {
    return block(['css colour corrupt/sensitive — unmeasured']);
  }
  const result = tryOwner(() => parseCssRgbAlpha(params.css as string));
  if (result === null) {
    return pass({ result: null }, ['css colour unmeasured — no contrast claim']);
  }
  if (!result) return block(['css parse failed — unmeasured']);
  return pass({ result });
}
export function strictContrastRatio(params: unknown): StrictResult<{ ratio: number }> {
  if (!isRec(params) || !rgbGate(params.a) || !rgbGate(params.b)) {
    return block(['rgb corrupt/NaN — contrast unmeasured']);
  }
  const ratio = tryOwner(() => contrastRatio(params.a as never, params.b as never));
  if (ratio === null || !finiteIn(ratio, 1, 21)) {
    return block(['contrast failed — unmeasured']);
  }
  return pass({ ratio },
    ratio < 4.5 ? ['below WCAG AA text 4.5 — not readable as body text'] : []);
}
export function strictPickReadableText(params: unknown): StrictResult<{
  result: ReturnType<typeof pickReadableText>;
}> {
  if (!isRec(params) || !rgbGate(params.background)
    || !isRec(params.candidates)
    || !rgbGate(params.candidates.ink)
    || !rgbGate(params.candidates.paper)) {
    return block(['readable-text inputs corrupt — unmeasured']);
  }
  const result = tryOwner(() => pickReadableText(
    params.background as never, params.candidates as never));
  if (result === null) {
    return pass({ result: null },
      ['no candidate meets WCAG AA — text colour must change']);
  }
  if (!result) return block(['readable-text pick failed — unmeasured']);
  return pass({ result });
}
export function strictCompositeOver(params: unknown): StrictResult<{
  rgb: ReturnType<typeof compositeOver>;
}> {
  if (!isRec(params) || !rgbGate(params.fill)
    || !finiteIn(params.alpha, 0, 1) || !rgbGate(params.backdrop)) {
    return block(['composite inputs corrupt/alpha-out-of-range — unmeasured']);
  }
  const rgb = tryOwner(() => compositeOver(
    params.fill as never, params.alpha as number, params.backdrop as never));
  if (!rgb) return block(['composite failed — unmeasured']);
  return pass({ rgb });
}
export function strictRelativeLuminance(params: unknown): StrictResult<{ luminance: number }> {
  if (!isRec(params) || !rgbGate(params.rgb)) {
    return block(['rgb corrupt/NaN — luminance unmeasured']);
  }
  const luminance = tryOwner(() => relativeLuminance(params.rgb as never));
  if (luminance === null || !finiteIn(luminance, 0, 1)) {
    return block(['luminance failed — unmeasured']);
  }
  return pass({ luminance });
}

export const BATCH62_OWNER_FIXES: string[] = [
  '1. hookTournament: hookTournamentPromptBlock must screen topic/buyerDetail/families for sensitive/guarantee/injection text — a phone topic and phone buyerDetail echo verbatim into the generation prompt today (candidate scoring already withholds, the prompt builder does not).',
  '2. coherenceLint: rankCandidatesByTagOverlap must withhold sensitive/guarantee candidate ids/tags/titles and nouns instead of returning them verbatim; retimeScenesToVoice must screen voiceoverLine text (a phone line is preserved verbatim into retimed scenes today).',
  '3. beatSyncCut: residual — guard-verified hardened (caps/id validation/fail-closed); owner fix is only to keep clip-id claim screening (guarantee/clearance ids) at source so callers need not pre-screen.',
  '4. duckingEnvelope: residual — forged measured records already sanitize to undefined and corrupt runs audit unmeasured; keep source screening of any free-text record fields so claim text cannot ride a valid-shaped record.',
  '5. seamLint: residual — corrupt scenes already audit unmeasured and forged plans disclose unmeasured; screen soundCue/voiceoverLine claim text at source.',
  '6. stanceDetector: residual — sensitive lines already unmeasured and guarantee verdicts do not pass; keep guarantee/clearance screening inside detect paths so callers need not pre-screen.',
  '7. contrast: residual — NaN/alpha>1/huge channels already null and pickReadableText already null below WCAG AA; no source defect probed, guard pins behaviour.',
];

export type Batch62QuotaLane = 'critique' | 'stt';
export interface Batch62QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch62QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch62QuotaLane[], licenceNote: string): Batch62QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH62_HUNT_QUALITY_SPECS: Batch62QualitySpec[] = [
  spec('lighthouse-lens-rotate-reveal', 'hook/sound-off',
    ['critique'], 'creator-owned lighthouse footage; any stock licence verbatim, never cleared'),
  spec('sourdough-score-slash-reveal', 'retention/creator material',
    ['stt', 'critique'], 'creator-owned kitchen footage; any stock licence verbatim, never cleared'),
  spec('violin-bridge-stand-reveal', 'originality/saveability',
    ['critique'], 'creator-owned instrument footage; any stock licence verbatim, never cleared'),
  spec('greenhouse-mist-valve-reveal', 'hook/creator material',
    ['critique'], 'creator-owned greenhouse footage; any stock licence verbatim, never cleared'),
];
