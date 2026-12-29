// Batch 44 part C — problem hunt guards + new dry quality options.
// Hunted fresh (not in batches 38-43): trendSoundMatch,
// coherenceLint, soundPlanAudit, clipFinder, stockSemanticMatch,
// stanceDetector, seamLint. Probes were in-memory/temp only; no
// real ledger/store/data touched, no provider calls. Guards only:
// owners are NOT edited here; BATCH44_OWNER_FIXES ranks the source
// fixes. Dry, fail-closed, providerCalls 0, publishes false,
// licence verbatim never cleared, approval gate untouched.
import { matchTrendSound } from '../src/lib/trendSoundMatch';
import {
  lintBlocksApproval, lintSceneCoherence,
} from '../src/lib/coherenceLint';
import { auditSoundPlan, auditDuckingPlan } from '../src/lib/soundPlanAudit';
import { findClips } from '../src/lib/clipFinder';
import { matchSentenceVisual } from '../src/lib/stockSemanticMatch';
import { detectStanceVerdict } from '../src/lib/stanceDetector';
import { seamPlan } from '../src/lib/seamLint';
import type { QuotaLane } from './quotaBudget';

export type StrictVerdict = 'pass' | 'warn' | 'block';
export interface StrictResult<T> {
  verdict: StrictVerdict; reasons: string[]; warnings: string[]; value: T | null;
}
const block = <T>(reasons: string[], warnings: string[] = []): StrictResult<T> =>
  ({ verdict: 'block', reasons, warnings, value: null });
const pass = <T>(value: T, warnings: string[] = []): StrictResult<T> =>
  ({ verdict: warnings.length ? 'warn' : 'pass', reasons: [], warnings, value });
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
export const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}]/u;
const cleanText = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max && !INVISIBLE.test(v);
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const DIGIT_RANGES = [0x0660, 0x06f0, 0x0966, 0x09e6, 0x0a66, 0x0ae6,
  0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66, 0x0e50, 0xff10];
const DIGITS: Record<string, string> = {};
for (const base of DIGIT_RANGES) {
  for (let d = 0; d <= 9; d++) DIGITS[String.fromCodePoint(base + d)] = String(d);
}
const normalizeDigits = (s: string) => s.replace(/./gu, (ch) => DIGITS[ch] ?? ch);
export function sensitiveHit(text: string): boolean {
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(text)
    || (normalizeDigits(text).match(/\d[\d -]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || /\b(otp|cvv|password|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text);
}
const PLACEHOLDER = /\[.*\]|placeholder|lorem|todo/i;
const RESTRICTIVE_LICENCE =
  /\b(unknown|unlicensed|no licen[cs]e|non[- ]?commercial|no commercial|not for commercial|editorial|expired|do not sell|not for sale|all rights reserved|rights reserved|personal use only|no derivatives|no derivative works|\bnc\b|\bnd\b)\b/i;
const cleanList = (v: unknown, maxItems: number, maxLen: number): v is string[] =>
  Array.isArray(v) && v.length <= maxItems
  && v.every((x) => cleanText(x, maxLen) && !sensitiveHit(x));

// 1. trendSoundMatch — WORST: licence label is cleanText-truncated
// to 200 chars before licenceRules reads it, so "CC BY 4.0" +
// padding + "non-commercial do not sell" past char 200 recommends
// embed_licensed_track/commercialAllowed:true (licence laundering
// by truncation). Also: allowPlatformLane:"false" (string) still
// allows the platform lane; fitFloor:0 recommends a zero-fit
// track; bidi + phone in title/trend source ride into the
// recommendation/trendNote; planTrendSoundCut(null) throws.
export function strictTrendSoundMatch(
  request: unknown, catalogue: unknown, options: unknown = {},
): StrictResult<{ result: ReturnType<typeof matchTrendSound> }> {
  if (!isRec(request) || !cleanText(request.niche, 120)
    || sensitiveHit(request.niche)) {
    return block(['request/niche missing/corrupt/invisible/sensitive — no sound recommended']);
  }
  if (request.mode !== undefined
    && request.mode !== 'personal' && request.mode !== 'agency') {
    return block([`mode ${String(request.mode)} unknown — garbage modes never borrow agency/personal semantics`]);
  }
  for (const f of ['requireCommercial', 'allowPlatformLane'] as const) {
    if (request[f] !== undefined && typeof request[f] !== 'boolean') {
      return block([`${f} must be an exact boolean — "false" the string never disables a lane/gate`]);
    }
  }
  if (request.moodTags !== undefined && !cleanList(request.moodTags, 24, 60)) {
    return block(['moodTags corrupt/invisible/oversize']);
  }
  for (const f of ['targetBpm', 'cutsPerMin', 'medianShotSec', 'durationSec'] as const) {
    if (request[f] !== undefined && request[f] !== null
      && (!fin(request[f]) || (request[f] as number) <= 0 || (request[f] as number) > 10000)) {
      return block([`${f} corrupt — pacing evidence unmeasured, never renormalised away silently`]);
    }
  }
  if (!Array.isArray(catalogue) || catalogue.length === 0 || catalogue.length > 200) {
    return block(['catalogue empty/corrupt/over 200 — sound match unmeasured, never unbounded']);
  }
  const seen = new Set<string>();
  for (const [i, t] of catalogue.entries()) {
    if (!isRec(t) || !cleanText(t.id, 160) || !cleanText(t.title, 300)
      || sensitiveHit(t.title)) {
      return block([`track ${i + 1} id/title corrupt/invisible/sensitive — withheld`]);
    }
    const key = t.id.trim().toLowerCase();
    if (seen.has(key)) return block([`duplicate catalogue id "${t.id}" (case/padding variant) — identity/licence record ambiguous`]);
    seen.add(key);
    if (!['licensed_library', 'platform_audio_library', 'buyer_supplied', 'unknown']
      .includes(t.lane as string)) {
      return block([`track ${t.id} lane ${String(t.lane)} unknown — lane semantics untrusted`]);
    }
    if (t.licence !== undefined && t.licence !== null) {
      if (typeof t.licence !== 'string' || INVISIBLE.test(t.licence)) {
        return block([`track ${t.id} licence corrupt/invisible — rights unmeasured`]);
      }
      if (t.licence.length > 200) {
        return block([`track ${t.id} licence label over 200 chars — owner truncates it before licenceRules, which can cut a restrictive tail into clearance; shorten at source, never truncate`]);
      }
    }
    if (t.commercialAllowed !== undefined && typeof t.commercialAllowed !== 'boolean') {
      return block([`track ${t.id} commercialAllowed must be an exact boolean`]);
    }
    for (const f of ['moodTags', 'nicheTags'] as const) {
      if (t[f] !== undefined && !cleanList(t[f], 24, 60)) {
        return block([`track ${t.id} ${f} corrupt/invisible/oversize`]);
      }
    }
    if (t.artist !== undefined && t.artist !== null
      && (!cleanText(t.artist, 200) || sensitiveHit(t.artist))) {
      return block([`track ${t.id} artist corrupt/sensitive`]);
    }
    for (const f of ['beatTimesSec', 'downbeatsSec'] as const) {
      if (t[f] !== undefined
        && (!Array.isArray(t[f]) || (t[f] as unknown[]).length > 1000
          || (t[f] as unknown[]).some((x) => !fin(x) || (x as number) < 0))) {
        return block([`track ${t.id} ${f} corrupt/oversize — beat map unmeasured`]);
      }
    }
    if (t.trendClaim !== undefined && t.trendClaim !== null) {
      if (!isRec(t.trendClaim)) return block([`track ${t.id} trendClaim corrupt`]);
      for (const f of ['claim', 'source', 'platform', 'metric'] as const) {
        const v = t.trendClaim[f];
        if (v !== undefined && v !== null
          && (!cleanText(v, 200) || sensitiveHit(v))) {
          return block([`track ${t.id} trendClaim.${f} corrupt/invisible/sensitive — trend evidence untrusted`]);
        }
      }
    }
    if (t.attestation !== undefined && t.attestation !== null) {
      if (!isRec(t.attestation)
        || (t.attestation.platform !== undefined
          && !cleanText(t.attestation.platform, 80))) {
        return block([`track ${t.id} attestation corrupt/invisible`]);
      }
    }
  }
  if (!isRec(options)) return block(['options corrupt']);
  if (!cleanText(options.asOfDate, 10)
    || !/^\d{4}-\d{2}-\d{2}$/.test(options.asOfDate)) {
    return block(['asOfDate required (strict YYYY-MM-DD) — trend freshness and attestation dating are otherwise unchecked']);
  }
  if (options.fitFloor !== undefined
    && (!fin(options.fitFloor) || options.fitFloor <= 0 || options.fitFloor > 1)) {
    return block(['fitFloor must be in (0,1] — a zero floor recommends a zero-fit track']);
  }
  const result = matchTrendSound(request as never, catalogue as never, options as never);
  if (result.autoPublish !== false
    || result.approvalStatus !== 'pending_creator_approval') {
    return block(['sound match envelope is not pending-approval — withheld']);
  }
  const rec = result.recommendation;
  if (rec && (INVISIBLE.test(`${rec.title} ${rec.trendNote}`)
    || sensitiveHit(`${rec.title} ${rec.trendNote}`))) {
    return block(['recommended track title/trend note carries invisible/sensitive text — withheld']);
  }
  if (rec?.action === 'embed_licensed_track'
    && (!rec.licenceState.commercialAllowed || !rec.licenceState.embeddable
      || RESTRICTIVE_LICENCE.test(rec.licenceState.licenceLabel))) {
    return block(['embed recommendation licence state is restrictive/inconsistent — withheld, never cleared']);
  }
  return pass({ result },
    ['dry ranking only; licence verbatim, never cleared; human approves before any use']);
}

// 2. coherenceLint — owner: lintBlocksApproval trusts the stored
// allPassed flag alone: a forged {allPassed:true, scenes:[],
// failedRules:[L6]} report (or allPassed:"yes") does NOT block
// approval. lintSceneCoherence: isTextCard:"yes" passes
// L1/L2/L3/L6; missing mood tag (L3) and missing BPM (L5) pass;
// C1/T1 silently absent when texts/durations omitted — a scene
// passes with evidence never supplied. Null/corrupt recipe,
// nouns or timings throw; deriveVoiceLineDurations([null])
// throws; snapCutToBeatGap tolerance Infinity snaps 90s away.
export function strictCoherenceApproval(report: unknown): StrictResult<{
  blocks: boolean; report: ReturnType<typeof lintBlocksApproval> extends never ? never : unknown;
}> {
  if (!isRec(report) || typeof report.allPassed !== 'boolean'
    || !Array.isArray(report.scenes) || report.scenes.length === 0
    || report.scenes.length > 30 || !Array.isArray(report.failedRules)
    || typeof report.checkedAt !== 'string'
    || Number.isNaN(Date.parse(report.checkedAt))) {
    return block(['coherence report missing/corrupt/empty — approval blocked, never a throw or a forged pass']);
  }
  if (Array.isArray(report.runIssues) && report.runIssues.length > 0
    && report.allPassed) {
    return block(['report carries runIssues but claims allPassed — inconsistent, approval blocked']);
  }
  const seen = new Set<number>();
  const computed: string[] = [];
  for (const sc of report.scenes as unknown[]) {
    if (!isRec(sc) || !Number.isInteger(sc.sceneNumber)
      || (sc.sceneNumber as number) < 1 || seen.has(sc.sceneNumber as number)
      || typeof sc.passed !== 'boolean'
      || !Array.isArray(sc.results) || sc.results.length === 0) {
      return block(['a scene lint entry is corrupt/duplicate/empty — report untrusted, approval blocked']);
    }
    seen.add(sc.sceneNumber as number);
    let scenePassed = true;
    for (const r of sc.results as unknown[]) {
      if (!isRec(r) || !['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'T1', 'C1'].includes(r.rule as string)
        || typeof r.passed !== 'boolean' || !cleanText(r.reason, 1000)
        || (r.status !== undefined
          && !['pass', 'fail', 'unverified'].includes(r.status as string))
        || (r.status === 'pass') !== (r.passed === true && r.status !== undefined)
          && r.status !== undefined) {
        return block(['a rule result is corrupt/inconsistent — report untrusted, approval blocked']);
      }
      if (!r.passed) { scenePassed = false; computed.push(`${sc.sceneNumber}:${r.rule}`); }
    }
    if (sc.passed !== scenePassed) {
      return block([`scene ${sc.sceneNumber} passed flag contradicts its rule results — report untrusted`]);
    }
  }
  const declared = (report.failedRules as unknown[]).map((f) =>
    isRec(f) ? `${f.sceneNumber}:${f.rule}` : 'corrupt');
  if (declared.length !== computed.length
    || declared.some((d) => !computed.includes(d))) {
    return block(['failedRules contradict the scene rule results — forged/stale report, approval blocked']);
  }
  if (report.allPassed !== (computed.length === 0)) {
    return block(['allPassed contradicts the rule results — forged/stale report, approval blocked']);
  }
  const blocks = lintBlocksApproval(report as never);
  if (blocks !== (computed.length > 0)) {
    return block(['owner approval read contradicts recomputed failures — blocked']);
  }
  return pass({ blocks, report },
    blocks ? ['coherence failures block approval until fixed/re-verified'] : []);
}
export function strictCoherenceScene(input: unknown): StrictResult<{
  lint: ReturnType<typeof lintSceneCoherence>;
}> {
  if (!isRec(input)) return block(['scene lint input corrupt — unmeasured, never a throw']);
  for (const f of ['isTextCard', 'assetVerified'] as const) {
    if (typeof input[f] !== 'boolean') {
      return block([`${f} must be an exact boolean — "yes" never borrows text-card/verified semantics`]);
    }
  }
  for (const f of ['hasVoiceTrack', 'voiceStale'] as const) {
    if (input[f] !== undefined && typeof input[f] !== 'boolean') {
      return block([`${f} must be an exact boolean`]);
    }
  }
  if (!Number.isInteger(input.sceneNumber) || (input.sceneNumber as number) < 1
    || !fin(input.sceneStartSec) || !fin(input.sceneEndSec)
    || input.sceneStartSec < 0 || input.sceneEndSec <= input.sceneStartSec
    || input.sceneEndSec > 600) {
    return block(['scene number/window corrupt — coherence unmeasured']);
  }
  if (!cleanList(input.concreteNouns, 20, 80)
    || !cleanList(input.assetTags, 50, 80)) {
    return block(['concreteNouns/assetTags corrupt/invisible/oversize — L2 unmeasured']);
  }
  if (!isRec(input.recipe) || !cleanText(input.recipe.mood, 40)
    || !isRec(input.recipe.edit) || !Array.isArray(input.recipe.edit.transitionSet)
    || !Array.isArray(input.recipe.edit.kenBurns)
    || !isRec(input.recipe.music) || !Array.isArray(input.recipe.music.bpmRange)
    || input.recipe.music.bpmRange.length !== 2
    || input.recipe.music.bpmRange.some((x) => !fin(x))) {
    return block(['recipe corrupt — L3/L4/L5 unmeasured, never a throw']);
  }
  if (!cleanText(input.captionStyle, 60)) return block(['captionStyle corrupt/invisible']);
  // Missing evidence must not pass: mood, BPM, caption texts and
  // transition durations are required for a strict read.
  if (!input.isTextCard && !cleanText(input.assetMoodTag, 80)) {
    return block(['assetMoodTag missing — L3 mood compatibility unmeasured, never passed-by-absence']);
  }
  if (!fin(input.musicBpm) || input.musicBpm < 20 || input.musicBpm > 300) {
    return block(['musicBpm missing/corrupt — L5 music range unmeasured, never passed-by-absence']);
  }
  if (!cleanText(input.onScreenCaption, 300)
    || !cleanText(input.voiceoverLine, 500)) {
    return block(['onScreenCaption/voiceoverLine missing/corrupt — C1 unmeasured, never silently absent']);
  }
  for (const f of ['transitionDurationSec', 'nextTransitionDurationSec'] as const) {
    if (!fin(input[f]) || (input[f] as number) < 0 || (input[f] as number) > 5) {
      return block([`${f} missing/corrupt — T1 unmeasured, never silently absent`]);
    }
  }
  if (input.voiceTimingSource !== undefined
    && !['estimated_from_measured_total', 'measured_stt', 'segment_aligned_take', 'none']
      .includes(input.voiceTimingSource as string)) {
    return block([`voiceTimingSource ${String(input.voiceTimingSource)} unknown — timing evidence untrusted`]);
  }
  if (input.voiceScriptMatch !== undefined
    && !['matched', 'mismatch', 'unknown'].includes(input.voiceScriptMatch as string)) {
    return block([`voiceScriptMatch ${String(input.voiceScriptMatch)} unknown`]);
  }
  const lint = lintSceneCoherence(input as never);
  const rules = lint.results.map((r) => r.rule);
  if (!['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'T1', 'C1'].every((r) => rules.includes(r as never))) {
    return block(['a coherence rule is absent from the result — scene unmeasured']);
  }
  return pass({ lint },
    lint.passed ? [] : ['scene coherence failed/unverified — blocks approval, not passed']);
}

// 3. soundPlanAudit — owner: agency PASS with licence notes
// "CC BY, do not sell", "licence expired", "all rights reserved",
// "personal use only" and "CC BY-ND no derivatives" (restrictive
// regex misses them; licenceCleared:false but pass:true reads as
// cleared to a floor consumer). Garbage mood passes with no band
// check; unspecified licenceUse defaults restrictive notes to a
// pass; null input throws in both audits.
export function strictSoundPlanAudit(input: unknown): StrictResult<{
  audit: ReturnType<typeof auditSoundPlan>;
}> {
  if (!isRec(input)) return block(['sound plan input corrupt — floor unmeasured, never a throw']);
  for (const f of ['hasBgm', 'hasVoice'] as const) {
    if (typeof input[f] !== 'boolean') return block([`${f} must be an exact boolean`]);
  }
  if (!['calm', 'punchy', 'serious', 'playful'].includes(input.mood as string)) {
    return block([`mood ${String(input.mood)} unknown — tempo band unmeasured, never passed without a band`]);
  }
  if (input.bgmLicenceUse !== 'agency' && input.bgmLicenceUse !== 'personal') {
    return block(['bgmLicenceUse must be exactly agency/personal — unspecified use never defaults restrictive notes to a pass']);
  }
  if (!cleanText(input.bgmLicenceNote, 300) || sensitiveHit(input.bgmLicenceNote)) {
    return block(['bgmLicenceNote missing/corrupt/invisible/sensitive — music rights unknown, floor withheld']);
  }
  if (input.bgmLicenceUse === 'agency'
    && RESTRICTIVE_LICENCE.test(input.bgmLicenceNote)) {
    return block([`BGM licence note "${input.bgmLicenceNote}" is restrictive — agency floor blocked, rights never cleared here`]);
  }
  if (!fin(input.bpm) || input.bpm < 20 || input.bpm > 300) {
    return block(['bpm missing/corrupt — tempo match unmeasured, never passed-by-absence']);
  }
  if (!fin(input.duckGain) || input.duckGain <= 0 || input.duckGain > 1) {
    return block(['duckGain missing/corrupt — ducking unmeasured']);
  }
  if (!Number.isInteger(input.sceneCount) || (input.sceneCount as number) < 1
    || (input.sceneCount as number) > 30
    || !Number.isInteger(input.soundCueCount)
    || (input.soundCueCount as number) < 0
    || (input.soundCueCount as number) > (input.sceneCount as number)) {
    return block(['scene/cue counts corrupt/oversize — cue coverage unmeasured']);
  }
  if (input.soundCueCoverageMeasured !== undefined
    && input.soundCueCoverageMeasured !== true) {
    return block(['soundCueCoverageMeasured must be exact true for a strict floor — unmeasured coverage never passes']);
  }
  if (input.sfxArcCount !== undefined
    && (!Number.isInteger(input.sfxArcCount)
      || (input.sfxArcCount as number) < 0 || (input.sfxArcCount as number) > 100)) {
    return block(['sfxArcCount corrupt/oversize']);
  }
  if (input.voiceWindows !== undefined && input.voiceWindows !== null
    && (!Array.isArray(input.voiceWindows) || input.voiceWindows.length > 100)) {
    return block(['voiceWindows corrupt/oversize']);
  }
  const audit = auditSoundPlan(input as never);
  if (audit.licenceCleared !== false) return block(['audit claims licence cleared — withheld']);
  if (!audit.pass) return block(audit.issues.length ? audit.issues : ['sound floor failed']);
  return pass({ audit },
    ['floor pass is not a licence clearance; licence note verbatim, rights confirmed by human']);
}
export function strictDuckingPlan(input: unknown): StrictResult<{
  audit: ReturnType<typeof auditDuckingPlan>;
}> {
  if (!isRec(input) || typeof input.hasBgm !== 'boolean'
    || typeof input.hasVoice !== 'boolean') {
    return block(['ducking input corrupt — unmeasured, never a throw']);
  }
  if (input.voiceWindows !== undefined && input.voiceWindows !== null
    && (!Array.isArray(input.voiceWindows) || input.voiceWindows.length > 100)) {
    return block(['voiceWindows corrupt/oversize']);
  }
  const audit = auditDuckingPlan(input as never);
  return pass({ audit },
    audit.verdict === 'pass' ? [] : [`ducking verdict ${audit.verdict} — not a pass`]);
}

// 4. clipFinder — owner: a phone number in the transcript becomes
// a pending-approval candidate's hookLine/transcriptText verbatim
// (no sensitive check); scoreCompleteness throws on a null window
// element; window search is unbounded in sentence density —
// 1200 tiny (0.01s) segments did not finish in 13s in-memory
// (O(n^2) windows x O(window) completeness), despite the 5000
// segment cap. Speaker text is not invisible/sensitive checked.
export function strictClipFinder(
  segments: unknown, options: unknown = {},
): StrictResult<{ result: ReturnType<typeof findClips> }> {
  if (!Array.isArray(segments) || segments.length === 0 || segments.length > 300) {
    return block(['segments empty/corrupt/over 300 — clip search unmeasured and bounded, never O(n^2) on dense transcripts']);
  }
  let prevEnd = -Infinity;
  let sentenceMarks = 0;
  for (const [i, s] of segments.entries()) {
    if (!isRec(s) || !fin(s.startSec) || !fin(s.endSec)
      || s.startSec < 0 || s.endSec <= s.startSec || s.endSec > 86400
      || s.endSec - s.startSec < 0.5) {
      return block([`segment ${i + 1} window corrupt/too dense — clip timing unmeasured`]);
    }
    if (s.startSec < prevEnd - 0.001) {
      return block([`segment ${i + 1} overlaps the previous — duplicate speech untrusted`]);
    }
    prevEnd = Math.max(prevEnd, s.endSec);
    if (!cleanText(s.text, 2000) || PLACEHOLDER.test(s.text)) {
      return block([`segment ${i + 1} text corrupt/invisible/placeholder — withheld`]);
    }
    if (sensitiveHit(s.text)) {
      return block([`segment ${i + 1} carries a sensitive identifier pattern — it must never become a candidate hook/transcript; redact first`]);
    }
    sentenceMarks += (s.text.match(/[.!?…।]/g) ?? []).length;
    if (s.speaker !== undefined && s.speaker !== null
      && (!cleanText(s.speaker, 120) || sensitiveHit(s.speaker))) {
      return block([`segment ${i + 1} speaker corrupt/invisible/sensitive`]);
    }
  }
  if (sentenceMarks > 300) {
    return block(['over 300 sentence marks — window search bounded, split the transcript first']);
  }
  if (!isRec(options)) return block(['options corrupt']);
  if (options.faceBoxes !== undefined
    && (!Array.isArray(options.faceBoxes) || options.faceBoxes.length > 500)) {
    return block(['faceBoxes corrupt/oversize — reframe unmeasured']);
  }
  const result = findClips(segments as never, options as never);
  if (result.autoPublishEnabled !== false) return block(['clip envelope auto-publishes — withheld']);
  if (result.candidates.some((c) => c.status !== 'pending_creator_approval'
    || c.autoPublishEnabled !== false
    || sensitiveHit(`${c.hookLine} ${c.transcriptText}`)
    || INVISIBLE.test(`${c.hookLine} ${c.transcriptText}`))) {
    return block(['a candidate carries sensitive/invisible text or a non-approval status — withheld']);
  }
  return pass({ result },
    ['candidates are approval-gated drafts; source rights unverified, licence unknown until human confirms']);
}

// 5. stockSemanticMatch — owner: stockFloor:0 picks relevance-0
// irrelevant stock; pick.source keeps a credential URL
// (https://user:pass@…) verbatim; case-variant duplicate ids
// ("A1" CC0 / "a1" CC BY-NC) are not duplicates, so the CC0 twin
// picks while identity is ambiguous; embedding dimension
// mismatch silently renormalises to keyword relevance 1.0 and
// clears the floor; Hindi sentence/nouns tokenise to nothing.
export function strictStockMatch(
  need: unknown, candidates: unknown, options: unknown = {},
): StrictResult<{ result: ReturnType<typeof matchSentenceVisual> }> {
  if (!isRec(need) || !cleanText(need.sentence, 500)
    || sensitiveHit(need.sentence)) {
    return block(['sentence missing/corrupt/invisible/sensitive — nothing matched, nothing invented']);
  }
  if (need.concreteNouns !== undefined && !cleanList(need.concreteNouns, 20, 80)) {
    return block(['concreteNouns corrupt/invisible/oversize']);
  }
  const embedOk = (v: unknown): v is number[] =>
    Array.isArray(v) && v.length > 0 && v.length <= 2048
    && v.every((x) => fin(x)) && v.some((x) => x !== 0);
  if (need.embedding !== undefined && !embedOk(need.embedding)) {
    return block(['sentence embedding corrupt/oversize — cosine unmeasured']);
  }
  if (!Array.isArray(candidates) || candidates.length === 0
    || candidates.length > 100) {
    return block(['candidates empty/corrupt/over 100 — match unmeasured, never unbounded']);
  }
  const seen = new Set<string>();
  for (const [i, c] of candidates.entries()) {
    if (!isRec(c) || !cleanText(c.id, 160) || !cleanText(c.title, 300)
      || sensitiveHit(c.title) || !cleanText(c.source, 500)) {
      return block([`candidate ${i + 1} id/title/source corrupt/invisible/sensitive — withheld`]);
    }
    const key = c.id.trim().toLowerCase();
    if (seen.has(key)) {
      return block([`duplicate candidate id "${c.id}" (case/padding variant) — identity/licence ambiguous across assets`]);
    }
    seen.add(key);
    if (/^[a-z][a-z0-9+.-]*:\/\/[^/@\s]+@/i.test(c.source)
      || sensitiveHit(c.source)) {
      return block([`candidate ${c.id} source carries credentials/sensitive text — provenance withheld, never echoed in a pick`]);
    }
    if (!['creator', 'premise', 'proof', 'stock'].includes(c.rung as string)) {
      return block([`candidate ${c.id} rung ${String(c.rung)} unknown — ladder position untrusted`]);
    }
    if (!cleanList(c.tags, 50, 80)) return block([`candidate ${c.id} tags corrupt/invisible/oversize`]);
    if (c.licence !== undefined && c.licence !== null
      && (typeof c.licence !== 'string' || c.licence.length > 200
        || INVISIBLE.test(c.licence))) {
      return block([`candidate ${c.id} licence corrupt/invisible/oversize — rights unmeasured, never truncated`]);
    }
    if (c.description !== undefined && c.description !== null
      && (!cleanText(c.description, 500) || sensitiveHit(c.description))) {
      return block([`candidate ${c.id} description corrupt/invisible/sensitive`]);
    }
    if (c.embedding !== undefined) {
      if (!embedOk(c.embedding)) {
        return block([`candidate ${c.id} embedding corrupt/oversize — cosine unmeasured`]);
      }
      if (need.embedding !== undefined
        && (c.embedding as number[]).length !== (need.embedding as number[]).length) {
        return block([`candidate ${c.id} embedding dimension mismatch — owner silently renormalises to keyword score; evidence corrupt, withheld`]);
      }
    }
  }
  if (!isRec(options)) return block(['options corrupt']);
  if (options.mode !== undefined
    && options.mode !== 'personal' && options.mode !== 'agency') {
    return block([`mode ${String(options.mode)} unknown — licence eligibility untrusted`]);
  }
  if (options.stockFloor !== undefined
    && (!fin(options.stockFloor) || options.stockFloor < 0.1 || options.stockFloor > 1)) {
    return block(['stockFloor must be in [0.1,1] — a zero floor picks relevance-0 irrelevant stock']);
  }
  const result = matchSentenceVisual(need as never, candidates as never, options as never);
  if (result.pick && (sensitiveHit(`${result.pick.title} ${result.pick.source}`)
    || INVISIBLE.test(`${result.pick.title} ${result.pick.source} ${result.pick.licence}`))) {
    return block(['pick carries sensitive/invisible text — withheld']);
  }
  const warnings: string[] = ['dry match over supplied metadata; licence verbatim, never cleared'];
  if (/[ऀ-ॿ଀-୿ঀ-৿]/.test(need.sentence)
    && !/[a-zA-Z]{3,}/.test(need.sentence)) {
    warnings.push('sentence is Devanagari/Odia/Bengali — owner tokeniser reads no keywords; relevance disclosed unmeasured for this line');
  }
  return pass({ result }, warnings);
}

// 6. stanceDetector — owner: a Devanagari verdict ("यह किराया एक
// जाल है…") reads verdict:false (approval gate blind to Hindi
// stance); long-scope negation ("not in any way shape or form a
// trap") and curly-apostrophe negation ("isn’t stealing") read
// verdict:true — the opposite stance passes the gate; bracket
// placeholder and phone-bearing lines earn completePhrase:true.
const EXPANDED_NEGATION =
  /\b(not|no longer|isn['’]?t|aren['’]?t|doesn['’]?t|hardly)\b[^.!?]{0,60}\b(trap|wrong|backwards|broken|lie|mistake|costly|useless|overrated|waste|scam|rigged|lazy|pointless|dead|losing|stealing|steals|eats|kills|drains|punishes|hurts|hype|fake|robbery)\b/i;
export function strictStanceVerdict(text: unknown): StrictResult<{
  read: ReturnType<typeof detectStanceVerdict>;
}> {
  if (!cleanText(text, 300)) {
    return block(['line missing/corrupt/invisible/oversize — stance unmeasured, never a throw']);
  }
  if (PLACEHOLDER.test(text)) return block(['line is a placeholder — no stance earned from template text']);
  if (sensitiveHit(text)) return block(['line carries a sensitive identifier pattern — redact before it can pass any gate']);
  const letters = [...text].filter((ch) => /\p{L}/u.test(ch));
  const latin = letters.filter((ch) => /[a-zA-Z]/.test(ch)).length;
  if (letters.length >= 4 && latin / letters.length < 0.5) {
    return block(['line is mostly non-Latin script (e.g. Devanagari) — owner stance vocabulary does not read it; disclosed unmeasured, human judges stance, never a silent false']);
  }
  const read = detectStanceVerdict(text);
  if (read.verdict && EXPANDED_NEGATION.test(text) && !read.negatedSignal) {
    return block(['judgement/harm signal sits under long-scope or curly-apostrophe negation the owner misses — opposite stance must not pass the gate']);
  }
  return pass({ read },
    read.verdict ? [] : ['no verdict read — line takes no measured stance, not passed as one']);
}

// 7. seamLint — owner: Hindi negated cover cue ("b-roll nahi hai,
// overlap mat karo") reads hard_cut_ok "B-roll cover present";
// bidi control + phone in an unknown visualSourceType are echoed
// verbatim into the issue message; voiceoverLine:42 throws in
// seamPlan; empty/single scene list audits clean [] with no
// unmeasured disclosure from auditSeams/seamPlan themselves.
const KNOWN_SEAM_TYPES = new Set([
  'talking_head', 'talking-head', 'talkinghead', 'presenter', 'selfie',
  'webcam', 'avatar_talking_head', 'broll', 'b-roll', 'b_roll', 'stock',
  'insert', 'cutaway', 'screen', 'screen_recording', 'product_shot',
  'detail_shot', 'text_card', 'title_card', 'photo', 'image',
  'animation', 'chart', 'proof_card', 'meme', 'clip', 'footage',
  'creator_original', 'licensed_stock', 'ai_generated_reference',
  'licensed_audio', 'third_party_reference',
]);
const HINDI_NEGATED_CUE =
  /(b[- ]?roll|cutaway|overlap|j[- ]?cut|l[- ]?cut)[^.;]{0,30}(nahi|nahin|mat karo|नहीं|मत)|(?:nahi|nahin|नहीं|मत)[^.;]{0,30}(b[- ]?roll|cutaway|overlap)/i;
export function strictSeamPlan(scenes: unknown): StrictResult<{
  plans: ReturnType<typeof seamPlan>;
}> {
  if (!Array.isArray(scenes) || scenes.length < 2 || scenes.length > 30) {
    return block(['scenes empty/single/corrupt/over 30 — seams unmeasured, never clean-by-empty']);
  }
  for (const [i, sc] of scenes.entries()) {
    if (!isRec(sc) || !fin(sc.durationSec)
      || sc.durationSec <= 0 || sc.durationSec > 60) {
      return block([`scene ${i + 1} duration corrupt — seam unmeasured`]);
    }
    if (!cleanText(sc.visualSourceType, 60)
      || !KNOWN_SEAM_TYPES.has(sc.visualSourceType.trim().toLowerCase())) {
      return block([`scene ${i + 1} visualSourceType unknown/corrupt/invisible — human reviews, type never echoed raw`]);
    }
    for (const f of ['soundCue', 'voiceoverLine'] as const) {
      if (sc[f] !== undefined && sc[f] !== null
        && (typeof sc[f] !== 'string' || (sc[f] as string).length > 500
          || INVISIBLE.test(sc[f] as string))) {
        return block([`scene ${i + 1} ${f} corrupt/invisible — seam cue untrusted, never a throw`]);
      }
    }
    if (typeof sc.soundCue === 'string' && HINDI_NEGATED_CUE.test(sc.soundCue)) {
      return block([`scene ${i + 1} sound cue negates cover/overlap in Hindi/Hinglish the owner reads as cover present — seam unmeasured, human judges`]);
    }
  }
  const plans = seamPlan(scenes as never);
  if (plans.some((p) => INVISIBLE.test(p.reason) || sensitiveHit(p.reason))) {
    return block(['a seam plan reason carries invisible/sensitive text — withheld']);
  }
  return pass({ plans },
    plans.some((p) => p.type !== 'hard_cut_ok')
      ? ['advisory only: seams needing cover/overlap/review are disclosed, not auto-fixed']
      : []);
}

export const BATCH44_OWNER_FIXES: string[] = [
  '1. trendSoundMatch: licence labels must never be truncated before licenceRules reads them — cleanText(licence,200) currently cuts "non-commercial do not sell" past char 200 into embed_licensed_track/commercialAllowed:true (laundering by truncation); reject or read the full label. allowPlatformLane/requireCommercial exact-boolean ("false" string currently allows the platform lane); fitFloor must be >0 (0 currently recommends a zero-fit track); strip/refuse invisible/bidi and sensitive text in title/artist/trend source/metric (phone+bidi currently ride the recommendation/trendNote); planTrendSoundCut/soundRequestFromBlend degrade on null instead of throwing; catalogue/beat arrays bounded.',
  '2. coherenceLint: lintBlocksApproval must recompute from scene rule results, never trust the stored allPassed flag — a forged {allPassed:true, scenes:[], failedRules:[L6]} or allPassed:"yes" report currently does not block approval. isTextCard/assetVerified/hasVoiceTrack exact-boolean ("yes" currently passes L1/L2/L3/L6); missing mood tag (L3), missing BPM (L5), omitted caption texts (C1) and omitted transition durations (T1) must be unverified, not passed/absent; duplicate sceneNumbers flagged; null/corrupt recipe/nouns/timings degrade instead of throwing (deriveVoiceLineDurations([null]) throws today); snapCutToBeatGap validates cut/tolerance/windows (Infinity tolerance currently snaps 90s).',
  '3. soundPlanAudit: restrictive-licence read must cover do-not-sell, expired, all-rights-reserved, personal-use-only and no-derivatives/ND notes — all currently agency PASS (licenceCleared:false, but pass:true reads as cleared to floor consumers); use licenceRules instead of the local regex. Garbage mood must fail/unmeasure (today passes with no band check); unspecified bgmLicenceUse must not default restrictive notes to a pass; soundCueCoverageMeasured exact-boolean; null input degrades in auditSoundPlan/auditDuckingPlan instead of throwing; voiceWindows/sfx counts bounded; mood-band table frozen.',
  '4. clipFinder: sensitive identifiers in transcript text/speaker must be refused/redacted before a candidate is built — a phone number currently becomes hookLine/transcriptText of a pending-approval candidate verbatim. Window search must be bounded by sentence density, not just the 5000-segment cap (1200 tiny 0.01s segments did not finish in 13s in-memory: O(n^2) windows x O(window) completeness); scoreCompleteness degrades on null/corrupt window elements instead of throwing; incomplete-tail note must not echo sensitive text.',
  '5. stockSemanticMatch: stockFloor must be >0 (0 currently picks relevance-0 irrelevant stock); pick.source must refuse credential URLs (https://user:pass@… currently echoed verbatim); duplicate-id detection must normalise case/padding ("A1" CC0 / "a1" CC BY-NC currently both eligible, CC0 twin picks); embedding dimension mismatch must make the candidate ineligible (today silently renormalises to keyword relevance 1.0 and clears the floor); Devanagari/Odia/Bengali sentence/nouns disclose unmeasured instead of tokenising to nothing; candidates/embeddings/tags bounded; LADDER_ORDER/RUNG_FLOORS frozen.',
  '6. stanceDetector: Devanagari/Hindi verdicts must read or disclose unmeasured — "यह किराया एक जाल है…" currently verdict:false at the approval gate; negation scope must cover long-scope ("not in any way shape or form a trap") and curly-apostrophe ("isn’t stealing") forms, which currently read verdict:true (opposite stance passes); bracket-placeholder and sensitive-identifier lines must not earn completePhrase; line length bounded.',
  '7. seamLint: Hindi/Hinglish negated cover cues ("b-roll nahi hai, overlap mat karo") must not read hard_cut_ok/"B-roll cover present"; unknown visualSourceType must not be echoed raw into issue messages (bidi+phone currently ride verbatim); non-string voiceoverLine/soundCue degrade instead of throwing (voiceoverLine:42 throws in seamPlan today); empty/single scene lists disclose unmeasured from auditSeams/seamPlan themselves, not only via disclosures.',
];

// New dry quality options (advisory only, licence honest).
export interface Batch44QualitySpec {
  id: string; driver: string; dryPlan: string[];
  liveQuotaLanes: QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string, dryPlan: string[],
  liveQuotaLanes: QuotaLane[], licenceNote: string): Batch44QualitySpec => ({
  id, driver, dryPlan, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH44_HUNT_QUALITY_SPECS: Batch44QualitySpec[] = [
  spec('tape-measure-pull-lock', 'hook/creator material',
    ['creator pulls the tape to the supplied mark, lock clicks, supplied caption lands on the locked tape', '<=2 takes, <=10s, measurement figure from buyerDetail only, no other labels sensitive as declared'],
    ['critique'], 'creator-owned tape/object footage; any stock licence verbatim, never cleared'),
  spec('padlock-click-open-check', 'sound-off/originality',
    ['hands-only padlock clicks shut on the supplied hasp, supplied caption, lock opens on the payoff line', 'no keys/codes/address visible, declared by creator'],
    ['critique'], 'creator-owned lock/door footage; any stock licence verbatim, never cleared'),
  spec('kettle-steam-whistle-cut', 'originality/saveability',
    ['kettle steam rises over the supplied counter, supplied caption, whistle cut lands on the supplied payoff', 'figures from buyerDetail only, other labels declared non-sensitive'],
    ['stt', 'critique'], 'creator-owned kettle/kitchen footage; any stock licence verbatim, never cleared'),
  spec('curtain-open-window-light', 'creator material/hook',
    ['creator draws the supplied curtain open, light fills the frame, supplied caption over the window', '<=2 takes, <=10s, no faces/plates/address visible as declared'],
    ['critique'], 'creator-owned curtain/room footage; any stock licence verbatim, never cleared'),
];
function stakeGate(input: Record<string, unknown>): StrictResult<string> {
  if (input.hook !== undefined && input.buyerDetail === undefined) {
    return block(['stake must be creator-supplied buyerDetail — generated hook never substituted']);
  }
  if (!cleanText(input.buyerDetail, 500)) return block(['buyerDetail missing/corrupt/invisible — nothing invented']);
  if (PLACEHOLDER.test(input.buyerDetail)) return block(['buyerDetail is a placeholder — withheld']);
  if (sensitiveHit(input.buyerDetail)) return block(['buyerDetail carries a sensitive identifier pattern — redact first']);
  return pass(input.buyerDetail.trim());
}
const NUMBER_WORDS = /\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|lakh|crore|million|percent|half|double|triple|dozen)\b/gi;
function inventedFigures(text: string, stake: string): string[] {
  const allowed = (normalizeDigits(stake).match(/\d[\d,]*(?:\.\d+)?/g) ?? [])
    .map((f) => f.replace(/,/g, ''));
  const allowedWords = new Set((stake.match(NUMBER_WORDS) ?? []).map((w) => w.toLowerCase()));
  return [
    ...(normalizeDigits(text).match(/\d[\d,]*(?:\.\d+)?/g) ?? [])
      .map((f) => f.replace(/,/g, '')).filter((f) => !allowed.includes(f)),
    ...((text.match(NUMBER_WORDS) ?? []).map((w) => w.toLowerCase())
      .filter((w) => !allowedWords.has(w))),
    ...(/\b(guaranteed|guarantee|promise[sd]?)\b/i.test(text)
      && !/\b(guaranteed|guarantee|promise[sd]?)\b/i.test(stake) ? ['guarantee'] : []),
  ];
}
function planQuality(
  idx: number, input: unknown, fields: string[],
  build: (v: Record<string, string>, stake: string) => string[],
): StrictResult<{ spec: Batch44QualitySpec; steps: string[] }> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input);
  if (stake.verdict === 'block' || !stake.value) return block(stake.reasons);
  const v: Record<string, string> = {};
  for (const f of fields) {
    if (!cleanText(input[f], 300) || PLACEHOLDER.test(input[f] as string)) {
      return block([`${f} missing/corrupt/invisible/placeholder — supplied material only, nothing invented`]);
    }
    v[f] = (input[f] as string).trim();
    if (sensitiveHit(v[f])) return block([`${f} carries a sensitive identifier pattern — never show/read it`]);
  }
  const reasons = fields.flatMap((f) => {
    const bad = inventedFigures(v[f], stake.value as string);
    return bad.length
      ? [`${f} figure(s) ${[...new Set(bad)].join(', ')} not in buyerDetail — invented figure withheld (all digit scripts and spelled forms)`]
      : [];
  });
  if (reasons.length) return block(reasons);
  return pass({ spec: BATCH44_HUNT_QUALITY_SPECS[idx], steps: build(v, stake.value) });
}
export const planTapeMeasurePullLock = (input: unknown) =>
  planQuality(0, input, ['captionText'], (v, s) => [
    `Tape pulled to the mark, lock clicks (<=2 takes, <=10s); caption verbatim on the locked tape: ${v.captionText}`,
    `Stake verbatim: ${s}; no other sensitive labels, as declared by creator.`,
  ]);
export const planPadlockClickOpenCheck = (input: unknown) =>
  planQuality(1, input, ['captionText', 'payoffLine'], (v, s) => [
    `Padlock clicks shut; caption verbatim: ${v.captionText}`,
    `Lock opens on supplied payoff line: ${v.payoffLine}`,
    `Stake verbatim: ${s}; no keys/codes/address visible, as declared by creator.`,
  ]);
export const planKettleSteamWhistleCut = (input: unknown) =>
  planQuality(2, input, ['captionText', 'payoffLine'], (v, s) => [
    `Kettle steam rises; caption verbatim: ${v.captionText}`,
    `Whistle cut lands on supplied payoff line: ${v.payoffLine}`,
    `Stake verbatim: ${s}; other labels declared non-sensitive by creator.`,
  ]);
export const planCurtainOpenWindowLight = (input: unknown) =>
  planQuality(3, input, ['captionText'], (v, s) => [
    `Curtain drawn open, light fills frame (<=2 takes, <=10s); caption verbatim: ${v.captionText}`,
    `Stake verbatim: ${s}; no faces/plates/address visible, as declared by creator.`,
  ]);
