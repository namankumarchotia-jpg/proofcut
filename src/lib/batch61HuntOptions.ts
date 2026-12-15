// Batch 61 hunt — guards + new quality option names.
// Hunted fresh (not batch59/60's mediaSourcing/multiReferenceBlend/
// critiqueRules/goldenSet/llmResilience/panelFixtureSampler/
// reelRecipe/scriptAuditGate/ttsEarsHarness/ffmpegFilters/
// canvasEffectsRenderer/soundPlanAudit/proofSlate/
// textCardTreatment): approvalIntegrity, licenceRules,
// stockLicenceRecord, uploadLicenceAck, timelineExport, fullAuto,
// qualityPipeline. Probes temp-dir only, fake numbers; no
// ledger/store/data, no provider/network. Guards only: owners
// NOT edited; BATCH61_OWNER_FIXES ranks source fixes. Dry,
// fail-closed, providerCalls 0, publishes false, licence
// verbatim, approval gate untouched. Options NAMES ONLY.
import {
  agencyClipResetAfterEdit, agencyDecisionGate,
  auditFingerprintSafety, decideReelRunDecision,
  findAgencyClipForUploadReel, reelContentEditBlock,
  reelRunApprovalFingerprint, verifyApprovalBindingV2,
  verifyReelRunApprovalBinding,
} from './approvalIntegrity';
import {
  classifyLicenceNote, commercialAllowedForLicence,
  licenceRestrictions, licenceUsableForMode,
} from './licenceRules';
import {
  auditStockLicencePicks, buildStockLicencePicks,
  sanitizeStockLicencePicks, sceneNeedsLicenceRecord,
} from './stockLicenceRecord';
import {
  resolveUploadLicenceAck, uploadLicenceAckPlan,
} from './uploadLicenceAck';
import {
  buildAfterEffectsImportScript, buildAfterEffectsSpec,
  buildPremiereXml, planToTimelineInput, xmlEscape,
} from './timelineExport';
import {
  articleFor, attachFullAutoIntake, buildNicheSignals,
  chooseFullAutoConcept, fullAutoMakeReelPayload, seededRng,
  topicKeywords,
} from './fullAuto';
import {
  assessBlackFreeze, buildAssCaptions, buildShotSegments,
  buildSinglePassLoudnormFilter, buildTwoPassLoudnormFilter,
  cloudflareConfigDetail, estimateFocalFromGrayFrames,
  isLoudnormFailure, parseLoudnormJson, parseSceneDetectOutput,
  snapSegmentBoundaries,
} from './qualityPipeline';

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
// Restrictive licence prose the owners' regexes miss (probed:
// each reads commercialAllowed:true / classify condition-or-clear
// beside a permissive token, and agency ack proceeds unprompted).
const MISSED_RESTRICTION = /\b(monetis\w*|monetiz\w*|revenue use|paid promotion|brand use|written consent|lapsed|withdrawn|rescinded|formerly|print only|festival|territory|no derivatives|all rights reserved|licen[cs]e expired|expired licen[cs]e|educational use only|personal[- ]only|use only until|valid until|not anymore|merchandise)\b/i;
const licenceGate = (v: unknown): v is string =>
  textGate(v, 200) && !MISSED_RESTRICTION.test(v as string);
const FP = /^[0-9a-f]{16}$/;

// 1. licenceRules — WORST: "CC-BY, do not monetize / licence
// lapsed / rights withdrawn / formerly CC-BY / print only /
// festival only / territory only / written consent" all read
// commercialAllowed:true and classify condition (attribution
// only); "I own the footage, do not monetize" classifies clear.
export function strictLicenceRestrictions(params: unknown): StrictResult<{
  result: ReturnType<typeof licenceRestrictions>;
}> {
  if (!isRec(params) || !licenceGate(params.licence)) {
    return block(['licence corrupt/sensitive/guarantee/missed-restriction — owner reads monetize/lapsed/formerly/print-only beside CC-BY as commercial']);
  }
  const result = tryOwner(() => licenceRestrictions(params.licence as string));
  if (!result) return block(['licence restrictions failed — unmeasured']);
  return pass({ result },
    result.commercialAllowed
      ? ['label read only — licence verbatim, never cleared']
      : ['licence not commercial-allowed — agency use blocked']);
}
export function strictCommercialAllowedForLicence(params: unknown): StrictResult<{
  allowed: boolean;
}> {
  if (!isRec(params) || !licenceGate(params.licence)) {
    return block(['licence corrupt/sensitive/missed-restriction — commercial read withheld, never cleared']);
  }
  const allowed = tryOwner(() =>
    commercialAllowedForLicence(params.licence as string));
  if (allowed === null) return block(['commercial read failed — unmeasured']);
  return pass({ allowed },
    allowed ? ['label permits commercial per owner — still verbatim, human approval gate on'] : []);
}
export function strictClassifyLicenceNote(params: unknown): StrictResult<{
  result: ReturnType<typeof classifyLicenceNote>;
}> {
  if (!isRec(params) || !licenceGate(params.note)) {
    return block(['licence note corrupt/sensitive/guarantee/missed-restriction — owner classifies owned-but-no-monetize as clear']);
  }
  const result = tryOwner(() => classifyLicenceNote(params.note as string));
  if (!result) return block(['licence note classify failed — unmeasured']);
  return pass({ result },
    result.state === 'clear' || result.state === 'condition'
      ? ['note read only — rights as recorded, not verified']
      : ['note restrictive/missing/unrecognised — ack gate applies']);
}
export function strictLicenceUsableForMode(params: unknown): StrictResult<{
  usable: boolean;
}> {
  if (!isRec(params) || !licenceGate(params.licence)
    || (params.mode !== 'agency' && params.mode !== 'personal')) {
    return block(['licence/mode corrupt/missed-restriction — usable read withheld']);
  }
  const usable = tryOwner(() => licenceUsableForMode(
    params.licence as string, params.mode as 'agency' | 'personal'));
  if (usable === null) return block(['licence usable read failed — unmeasured']);
  return pass({ usable },
    params.mode === 'personal' && usable
      ? ['personal keeps candidate — warning/attestation at approval, never cleared'] : []);
}

// 2. timelineExport — restrictive regex misses ND/no-derivatives/
// all-rights-reserved/expired/educational/personal-only/do-not-
// monetize: claimed commercialAllowed:true survives into Premiere
// XML + AE ledger; >2000-char licence truncates a restrictive
// tail and still reads true; AE import script accepts a forged
// spec (commercialAllowed flipped, width 1e9, fps NaN).
const pathGate = (v: unknown): boolean =>
  v === undefined || v === null || (typeof v === 'string'
    && v.length <= 1024 && /^(?:\/|[A-Za-z]:[\\/]|https:\/\/)/.test(v)
    && !v.split(/[\\/]/).includes('..') && !/%2e/i.test(v)
    && !/:\/\/[^/]*@/.test(v) && !INVISIBLE.test(v)
    && !sensitiveHit(v) && !INJECTION.test(v));
const exportLicenceGate = (licence: unknown, claimed: unknown): boolean =>
  (licence === undefined || licenceGate(licence))
  && (claimed === undefined || typeof claimed === 'boolean')
  && !(claimed === true && typeof licence === 'string'
    && (MISSED_RESTRICTION.test(licence)
      || /\b(nd|nc|non[- ]?commercial|editorial|unknown|unlicen[cs]ed|proprietary)\b/i.test(licence)));
const timelineInputGate = (p: Record<string, unknown>): boolean => {
  if (!textGate(p.title, 300)
    || (p.fps !== undefined && ![24, 25, 30, 60].includes(p.fps as number))
    || (p.width !== undefined && !(intIn(p.width, 16, 7680) && (p.width as number) % 2 === 0))
    || (p.height !== undefined && !(intIn(p.height, 16, 7680) && (p.height as number) % 2 === 0))
    || !optText(p.referenceNote, 500)
    || (p.exportedAt !== undefined
      && !(typeof p.exportedAt === 'string'
        && Number.isFinite(Date.parse(p.exportedAt))))
    || !Array.isArray(p.scenes) || p.scenes.length === 0 || p.scenes.length > 100
    || !jsonGate(p, 500_000)) return false;
  let total = 0;
  for (const s of p.scenes as unknown[]) {
    if (!isRec(s) || !finiteIn(s.durationSec, 0.3, 120)
      || !optText(s.captionText, 1000) || !optText(s.spokenLine, 1000)
      || !optText(s.role, 40)) return false;
    total += s.durationSec as number;
    if (s.visual !== undefined) {
      if (!isRec(s.visual) || !pathGate(s.visual.filePath)
        || !exportLicenceGate(s.visual.licence, s.visual.commercialAllowed)
        || !optText(s.visual.title, 300) || !optText(s.visual.source, 500)
        || !optText(s.visual.assetId, 200)
        || !optText(s.visual.placeholderInstruction, 500)) return false;
    }
  }
  if (p.beatTimesSec !== undefined
    && (!Array.isArray(p.beatTimesSec) || p.beatTimesSec.length > 1000
      || p.beatTimesSec.some((t) => !finiteIn(t, 0, total)))) return false;
  for (const key of ['voice', 'music'] as const) {
    const a = p[key];
    if (a !== undefined && a !== null
      && (!isRec(a) || !pathGate(a.filePath)
        || !exportLicenceGate(a.licence, a.commercialAllowed)
        || !optText(a.title, 300) || !optText(a.source, 500))) return false;
  }
  return true;
};
export function strictXmlEscape(params: unknown): StrictResult<{ text: string }> {
  if (!isRec(params) || !textGate(params.value, 5000)) {
    return block(['xml text corrupt/sensitive/guarantee — escape withheld']);
  }
  const text = tryOwner(() => xmlEscape(params.value as string));
  if (!text) return block(['xml escape failed — unmeasured']);
  return pass({ text });
}
export function strictBuildPremiereXml(params: unknown): StrictResult<{
  result: ReturnType<typeof buildPremiereXml>;
}> {
  if (!isRec(params) || !timelineInputGate(params)) {
    return block(['timeline input corrupt/sensitive/restrictive-licence-claimed-commercial/overlong — owner exports ND/all-rights-reserved/expired as commercialAllowed:true']);
  }
  const result = tryOwner(() => buildPremiereXml(params as never));
  if (!result || result.meta.approvalRequired !== true
    || result.meta.autoPublish !== false || !jsonGate(result.meta, 200_000)
    || sensitiveHit(result.xml) || GUARANTEE.test(result.xml)) {
    return block(['premiere export failed/sensitive — withheld']);
  }
  return pass({ result },
    result.meta.inputProblems.length
      ? ['export has input problems — do not approve as-is']
      : ['editable export only — human approval required, auto-publish off']);
}
export function strictBuildAfterEffectsSpec(params: unknown): StrictResult<{
  result: ReturnType<typeof buildAfterEffectsSpec>;
}> {
  if (!isRec(params) || !timelineInputGate(params)) {
    return block(['timeline input corrupt/sensitive/restrictive-licence-claimed-commercial — AE spec withheld']);
  }
  const result = tryOwner(() => buildAfterEffectsSpec(params as never));
  if (!result || !jsonGate(result, 500_000)) {
    return block(['AE spec failed/sensitive — withheld']);
  }
  return pass({ result }, ['AE spec only — human approval required, auto-publish off']);
}
export function strictBuildAfterEffectsImportScript(params: unknown): StrictResult<{
  script: string;
}> {
  const comp = isRec(params) && isRec(params.spec) ? params.spec.comp : null;
  if (!isRec(params) || !isRec(params.spec) || !isRec(comp)
    || !intIn(comp.width, 16, 7680) || !intIn(comp.height, 16, 7680)
    || ![24, 25, 30, 60].includes(comp.fps as number)
    || !finiteIn(comp.durationSec, 0.01, 3600)
    || !Array.isArray(comp.layers) || comp.layers.length === 0
    || comp.layers.length > 300 || !jsonGate(params.spec, 1_000_000)
    || (comp.layers as unknown[]).some((l) => isRec(l) && isRec(l.source)
      && (!pathGate(l.source.filePath)
        || !exportLicenceGate(l.source.licence, l.source.commercialAllowed)))) {
    return block(['AE spec corrupt/forged-commercial/huge/NaN — owner embeds flipped commercialAllowed, width 1e9, fps NaN into a runnable script']);
  }
  const script = tryOwner(() =>
    buildAfterEffectsImportScript(params.spec as never));
  if (!script || sensitiveHit(script) || GUARANTEE.test(script)) {
    return block(['AE import script failed/sensitive — withheld']);
  }
  return pass({ script }, ['runnable script — human approval required before use']);
}
export function strictPlanToTimelineInput(params: unknown): StrictResult<{
  result: ReturnType<typeof planToTimelineInput>;
}> {
  if (!isRec(params) || !isRec(params.plan) || !jsonGate(params, 500_000)
    || (params.options !== undefined && !isRec(params.options))) {
    return block(['recreation plan corrupt/sensitive/guarantee — timeline input withheld']);
  }
  const result = tryOwner(() => planToTimelineInput(
    params.plan as never, (params.options as never) ?? {}));
  if (!result || !jsonGate(result, 500_000)) {
    return block(['plan-to-timeline failed/sensitive — withheld']);
  }
  return pass({ result }, ['adapter only — builders must still gate licence/approval']);
}

// 3. approvalIntegrity — fingerprint does not bind kenBurnsPreset/
// focalPoint/sourceStartSec/proofCard/hookCard/visualIntent/
// fallbackRung or musicTrack.url (render swaps keep the approved
// fingerprint); guidedTake sha without takeId is invisible;
// verifyV2 caller-only fingerprints + forged {safe:true} rebinds
// an unbound legacy approval; findAgencyClip matches undefined id.
const UNBOUND_SCENE_FIELDS = ['kenBurnsPreset', 'focalPoint',
  'sourceStartSec', 'proofCard', 'hookCard', 'creatorPlaceholder',
  'visualIntent', 'fallbackRung', 'beatCount', 'beatSynced',
  'punchInAtSec', 'concreteNouns', 'safeZoneNote'];
const runGate = (run: unknown): boolean => isRec(run)
  && textGate(run.title, 300) && textGate(run.hook, 500)
  && optText(run.caption, 1000) && Array.isArray(run.scenes)
  && run.scenes.length >= 1 && run.scenes.length <= 100
  && run.scenes.every((s) => isRec(s) && intIn(s.sceneNumber, 1, 100)
    && finiteIn(s.durationSec, 0.01, 600)
    && textGate(s.onScreenCaption, 500) && textGate(s.voiceoverLine, 1000))
  && jsonGate(run, 500_000) !== null;
const unboundWarnings = (run: Record<string, unknown>): string[] => {
  const warnings: string[] = [];
  const scenes = run.scenes as Record<string, unknown>[];
  const present = UNBOUND_SCENE_FIELDS.filter((f) =>
    scenes.some((s) => s[f] !== undefined));
  if (present.length) {
    warnings.push(`fingerprint does not bind ${present.join('/')} — render swaps there keep approval`);
  }
  if (isRec(run.musicTrack) && run.musicTrack.url !== undefined) {
    warnings.push('fingerprint does not bind musicTrack.url — track swap keeps approval');
  }
  return warnings;
};
export function strictReelRunApprovalFingerprint(params: unknown): StrictResult<{
  fingerprint: string;
}> {
  if (!isRec(params) || !runGate(params.run)
    || (isRec(params.run) && isRec(params.run.guidedTake)
      && !params.run.guidedTake.takeId
      && (params.run.guidedTake.takeSha256 !== undefined
        || params.run.guidedTake.scriptHash !== undefined))) {
    return block(['run corrupt/sensitive/guided-take-without-id — owner fingerprint ignores take sha, voice swap invisible']);
  }
  const fingerprint = tryOwner(() =>
    reelRunApprovalFingerprint(params.run as never));
  if (!fingerprint || !FP.test(fingerprint)) {
    return block(['approval fingerprint failed — unmeasured']);
  }
  return pass({ fingerprint },
    [...unboundWarnings(params.run as Record<string, unknown>),
      'fingerprint only — human approval gate on']);
}
export function strictVerifyApprovalBindingV2(params: unknown): StrictResult<{
  result: ReturnType<typeof verifyApprovalBindingV2>;
}> {
  if (!isRec(params) || !isRec(params.current)
    || !('v2Content' in params.current) || !('legacyContent' in params.current)
    || params.current.v2Fingerprint !== undefined
    || params.current.legacyFingerprint !== undefined
    || params.current.safety !== undefined
    || (params.storedFingerprint !== undefined
      && !(typeof params.storedFingerprint === 'string'
        && FP.test(params.storedFingerprint)))
    || !jsonGate(params.current, 500_000)) {
    return block(['binding inputs caller-only/forged/corrupt — owner rebinds unbound legacy on supplied fingerprints + {safe:true} with no content']);
  }
  const result = tryOwner(() => verifyApprovalBindingV2(
    params.storedFingerprint as string | undefined,
    params.current as never));
  if (!result || !jsonGate(result, 100_000)) {
    return block(['approval binding verify failed/sensitive — withheld']);
  }
  return pass({ result },
    result.state.includes('rebind')
      ? ['legacy rebind — caller must persist v2 fingerprint, fresh human approval preferred']
      : ['binding read only — approval gate on']);
}
export function strictVerifyReelRunApprovalBinding(params: unknown): StrictResult<{
  result: ReturnType<typeof verifyReelRunApprovalBinding>;
}> {
  if (!isRec(params) || !runGate(params.run)
    || (params.storedFingerprint !== undefined
      && !(typeof params.storedFingerprint === 'string'
        && FP.test(params.storedFingerprint)))) {
    return block(['run/stored fingerprint corrupt/sensitive — binding withheld']);
  }
  const result = tryOwner(() => verifyReelRunApprovalBinding(
    params.run as never, params.storedFingerprint as string | undefined));
  if (!result) return block(['reel binding verify failed — unmeasured']);
  return pass({ result },
    [...unboundWarnings(params.run as Record<string, unknown>),
      'binding read only — approval gate on']);
}
const REEL_STATUSES = ['pending_creator_approval', 'approved_ready_to_post',
  'posted_manually', 'rejected_by_creator', 'blocked_failed_critique',
  'blocked_failed_pacing', 'blocked_failed_lint', 'blocked_failed_format',
  'passed_no_reel', 'stopped_cost_limit'];
export function strictDecideReelRunDecision(params: unknown): StrictResult<{
  result: ReturnType<typeof decideReelRunDecision>;
}> {
  if (!isRec(params) || !REEL_STATUSES.includes(params.status as string)
    || (params.action !== 'approve' && params.action !== 'reject')) {
    return block(['decision status/action corrupt — no decision recorded']);
  }
  const result = tryOwner(() => decideReelRunDecision(
    params.status as never, params.action as 'approve' | 'reject'));
  if (!result) return block(['reel decision failed — unmeasured']);
  return pass({ result }, result.ok ? ['decision allowed — human approval gate on'] : []);
}
export function strictReelContentEditBlock(params: unknown): StrictResult<{
  blockReason: string | null;
}> {
  if (!isRec(params) || !REEL_STATUSES.includes(params.status as string)) {
    return block(['reel status corrupt — edit lock read withheld']);
  }
  const blockReason = tryOwner(() =>
    reelContentEditBlock(params.status as never));
  if (blockReason === null && params.status === 'posted_manually') {
    return block(['edit lock failed — withheld']);
  }
  return pass({ blockReason: blockReason ?? null });
}
export function strictAgencyDecisionGate(params: unknown): StrictResult<{
  result: ReturnType<typeof agencyDecisionGate>;
}> {
  const linked = isRec(params) ? params.linkedReel : null;
  if (!isRec(params) || !isRec(params.clip)
    || (params.client !== null && !isRec(params.client))
    || (linked !== null && (!isRec(linked)
      || typeof linked.lintPassed !== 'boolean'
      || !Array.isArray(linked.blockingIssues)
      || linked.blockingIssues.some((i) => !textGate(i, 500))))
    || (params.linkedReelFingerprint !== undefined
      && params.linkedReelFingerprint !== null
      && !(typeof params.linkedReelFingerprint === 'string'
        && FP.test(params.linkedReelFingerprint)))
    || !['internal', 'client'].includes(params.actor as string)
    || !['approve', 'rework', 'reject'].includes(params.action as string)
    || (params.now !== undefined
      && !(params.now instanceof Date
        && Number.isFinite(params.now.getTime())))
    || !jsonGate(params, 500_000)) {
    return block(['agency gate inputs corrupt/sensitive/lint-not-boolean/forged-fingerprint — owner echoes blocking issues and binds supplied fingerprint']);
  }
  const result = tryOwner(() => agencyDecisionGate(params as never));
  if (!result || !jsonGate(result, 100_000)) {
    return block(['agency decision gate failed/sensitive — withheld']);
  }
  return pass({ result },
    result.ok && params.action === 'approve'
      ? ['agency approval stage only — next human gate still applies'] : []);
}
export function strictFindAgencyClipForUploadReel(params: unknown): StrictResult<{
  clip: ReturnType<typeof findAgencyClipForUploadReel> | null;
}> {
  if (!isRec(params) || !Array.isArray(params.clips)
    || params.clips.length > 1000 || !textGate(params.uploadReelId, 200)
    || params.clips.some((c) => !isRec(c)
      || (c.uploadReelId !== undefined && !textGate(c.uploadReelId, 200)))
    || !jsonGate(params.clips, 500_000)) {
    return block(['clip lookup corrupt/undefined-id — owner matches a clip with no uploadReelId to an undefined query']);
  }
  const clip = tryOwner(() => findAgencyClipForUploadReel(
    params.clips as never, params.uploadReelId as string));
  if (clip === undefined && (params.clips as Record<string, unknown>[])
    .some((c) => c.uploadReelId === params.uploadReelId)) {
    return block(['clip lookup failed — unmeasured']);
  }
  return pass({ clip: clip ?? null });
}
export function strictAgencyClipResetAfterEdit(params: unknown): StrictResult<{
  result: ReturnType<typeof agencyClipResetAfterEdit>;
}> {
  if (!isRec(params) || !isRec(params.clip)
    || !['clip_plan', 'pending_internal_approval',
      'pending_client_approval', 'approved', 'rework_requested',
      'rejected'].includes(params.clip.status as string)) {
    return block(['agency clip status corrupt — reset withheld']);
  }
  const result = tryOwner(() =>
    agencyClipResetAfterEdit(params.clip as never));
  if (result === undefined) return block(['agency reset failed — unmeasured']);
  return pass({ result },
    result ? ['both approval stages must be re-earned'] : []);
}
export function strictAuditFingerprintSafety(params: unknown): StrictResult<{
  result: ReturnType<typeof auditFingerprintSafety>;
}> {
  if (!isRec(params) || !jsonGate(params.value, 500_000)) {
    return block(['fingerprint content corrupt/sensitive — safety paths withheld (owner echoes sensitive key names)']);
  }
  const result = tryOwner(() => auditFingerprintSafety(params.value));
  if (!result || !jsonGate(result, 100_000)) {
    return block(['fingerprint safety audit failed/sensitive — withheld']);
  }
  return pass({ result },
    result.safe ? [] : ['unsafe fingerprint content — legacy approval must fail closed']);
}

// 4. uploadLicenceAck — agency proceeds with NO ack prompt on a
// condition-state note ("CC-BY, do not monetize"); personal
// cancel proceeds warn-only by design (disclosed, never cleared).
export function strictUploadLicenceAckPlan(params: unknown): StrictResult<{
  plan: ReturnType<typeof uploadLicenceAckPlan>;
}> {
  if (!isRec(params)
    || (params.mode !== 'agency' && params.mode !== 'personal')
    || (params.licenceNote !== undefined && !licenceGate(params.licenceNote))) {
    return block(['ack mode/note corrupt/sensitive/missed-restriction — owner gives agency no prompt on CC-BY-do-not-monetize']);
  }
  const plan = tryOwner(() => uploadLicenceAckPlan(
    params.mode as 'agency' | 'personal',
    params.licenceNote as string | undefined));
  if (!plan || !jsonGate(plan, 100_000)) {
    return block(['licence ack plan failed/sensitive — withheld']);
  }
  return pass({ plan },
    plan.blockedUntilAck
      ? ['agency blocked until exact typed ack — rights never cleared']
      : plan.warnOnly
        ? ['personal warn-only — cancelling still approves, rights never cleared']
        : ['no ack prompt — rights as recorded, not verified']);
}
export function strictResolveUploadLicenceAck(params: unknown): StrictResult<{
  result: ReturnType<typeof resolveUploadLicenceAck>;
}> {
  if (!isRec(params) || !isRec(params.plan)
    || (params.typed !== null && params.typed !== undefined
      && !textGate(params.typed, 100))) {
    return block(['ack resolve inputs corrupt/sensitive — approval withheld']);
  }
  const result = tryOwner(() => resolveUploadLicenceAck(
    params.plan as never, params.typed as string | null | undefined));
  if (!result || !jsonGate(result, 100_000)) {
    return block(['licence ack resolve failed/sensitive — withheld']);
  }
  return pass({ result },
    result.proceed
      ? ['proceeds to human approval only — rights never cleared by ack']
      : ['approval withheld until ack/plan rebuild']);
}

// 5. fullAuto — forged concept payload: injection directive +
// phone topic/intake/powerhouse instructions pass when the two
// approval phrases appear anywhere (strictPassCheck:false);
// goal/seed phone+guarantee echoed into why; attach throws on
// corrupt buyerDetail/why; niche signals read NaN medians.
export function strictChooseFullAutoConcept(params: unknown): StrictResult<{
  concept: ReturnType<typeof chooseFullAutoConcept>;
}> {
  if (!isRec(params)
    || !(textGate(params.seed, 120) || finiteIn(params.seed, -1e9, 1e9))
    || !optText(params.goal, 200) || !optText(params.avoidNiche, 120)
    || (typeof params.goal === 'string'
      && /\b(publish|auto[- ]?publish|approval|licen[cs]e)\b/i.test(params.goal))
    || (params.forceMode !== undefined
      && params.forceMode !== 'trend-following'
      && params.forceMode !== 'trendsetter-experiment')) {
    return block(['full-auto seed/goal corrupt/sensitive/guarantee — owner echoes phone goal/seed into concept why']);
  }
  const concept = tryOwner(() => chooseFullAutoConcept(params as never));
  if (!concept || concept.approval.autoPublish !== false
    || concept.approval.humanApprovalRequired !== true
    || !jsonGate(concept, 500_000)) {
    return block(['full-auto concept failed/sensitive — withheld']);
  }
  return pass({ concept }, ['draft concept only — human approval required, auto-publish off']);
}
export function strictFullAutoMakeReelPayload(params: unknown): StrictResult<{
  payload: ReturnType<typeof fullAutoMakeReelPayload>;
}> {
  const c = isRec(params) ? params.concept : null;
  if (!isRec(params) || !isRec(c) || !jsonGate(c, 100_000)
    || !textGate(c.topic, 300) || !textGate(c.niche, 120)
    || !textGate(c.directive, 8000) || !finiteIn(c.pacingSecondsPerScene, 1, 6)
    || !isRec(c.approval) || c.approval.draftOnly !== true
    || c.approval.humanApprovalRequired !== true
    || c.approval.autoPublish !== false
    || (c.mode !== 'trend-following' && c.mode !== 'trendsetter-experiment')
    || ![c.karaokeStyle, c.themeId, c.learnedStyleId, c.captionAnimation]
      .every((v) => typeof v === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(v))
    || (c.intake !== undefined && (!isRec(c.intake)
      || !optText(c.intake.sendableDetail, 600)))
    || (c.powerhouse !== undefined && (!isRec(c.powerhouse)
      || !textGate(c.powerhouse.instructions, 2000)))) {
    return block(['concept forged/corrupt/sensitive/injection — owner payload carries it when approval phrases appear anywhere, strictPassCheck false']);
  }
  const payload = tryOwner(() => fullAutoMakeReelPayload(c as never));
  if (!payload || !jsonGate(payload, 100_000)) {
    return block(['full-auto payload failed/sensitive — withheld']);
  }
  return pass({ payload },
    payload.blocked
      ? ['payload blocked/inert — no generation']
      : ['make-reel payload only — draft, human approval gate on']);
}
export function strictAttachFullAutoIntake(params: unknown): StrictResult<{
  concept: ReturnType<typeof attachFullAutoIntake>;
}> {
  if (!isRec(params) || !isRec(params.concept)
    || !textGate(params.concept.niche, 120)
    || !textGate(params.concept.topic, 300)
    || !Array.isArray(params.concept.why)
    || params.concept.why.some((w) => !textGate(w, 1000))
    || !isRec(params.input) || !optText(params.input.buyerDetail, 1000)
    || (params.input.answers !== undefined
      && (!isRec(params.input.answers)
        || Object.values(params.input.answers)
          .some((v) => v !== undefined && !optText(v, 1000))))
    || !jsonGate(params, 500_000)) {
    return block(['intake concept/answers corrupt/sensitive — owner throws on numeric buyerDetail/non-array why']);
  }
  const concept = tryOwner(() => attachFullAutoIntake(
    params.concept as never, params.input as never));
  if (!concept || !jsonGate(concept, 500_000)) {
    return block(['full-auto intake failed/sensitive — withheld']);
  }
  return pass({ concept }, ['intake assessed — figures verbatim, approval gate on']);
}
export function strictBuildNicheSignals(params: unknown): StrictResult<{
  signals: ReturnType<typeof buildNicheSignals>;
}> {
  if (!isRec(params) || !Array.isArray(params.styles)
    || params.styles.length === 0 || params.styles.length > 500
    || params.styles.some((s) => !isRec(s) || !textGate(s.sourceLabel, 300)
      || !isRec(s.patterns)
      || !finiteIn(s.patterns.avgShotLengthSec, 0.01, 600)
      || !finiteIn(s.patterns.cutsPerMinute, 0, 600)
      || !Array.isArray(s.patterns.transitions)
      || !Array.isArray(s.patterns.effects)
      || typeof s.patterns.captionStyle !== 'string'
      || !textGate(s.patterns.musicSync, 40))
    || !jsonGate(params.styles, 1_000_000)) {
    return block(['distilled styles corrupt/NaN/sensitive — owner signals carry NaN medians/scores']);
  }
  const signals = tryOwner(() => buildNicheSignals(params.styles as never));
  if (!signals || signals.some((s) => !Number.isFinite(s.medianShotSec)
    || !Number.isFinite(s.internalScore))) {
    return block(['niche signals failed/NaN — unmeasured']);
  }
  return pass({ signals }, ['internal measured data only — not a live trend claim']);
}
export function strictSeededRng(params: unknown): StrictResult<{ sample: number[] }> {
  if (!isRec(params) || !textGate(params.seed, 120)) {
    return block(['rng seed corrupt/sensitive — withheld']);
  }
  const rng = tryOwner(() => seededRng(params.seed as string));
  if (!rng) return block(['seeded rng failed — unmeasured']);
  const sample = [rng(), rng(), rng()];
  if (sample.some((v) => !finiteIn(v, 0, 1))) {
    return block(['seeded rng out of range — unmeasured']);
  }
  return pass({ sample });
}
export function strictTopicKeywords(params: unknown): StrictResult<{
  keywords: string[];
}> {
  if (!isRec(params) || !textGate(params.topic, 300)) {
    return block(['topic corrupt/sensitive/guarantee — keywords withheld']);
  }
  const keywords = tryOwner(() => topicKeywords(params.topic as string));
  if (!keywords) return block(['topic keywords failed — unmeasured']);
  return pass({ keywords });
}
export function strictArticleFor(params: unknown): StrictResult<{ article: string }> {
  if (!isRec(params) || !textGate(params.word, 60)) {
    return block(['word corrupt/sensitive — article withheld']);
  }
  const article = tryOwner(() => articleFor(params.word as string));
  if (!article) return block(['article failed — unmeasured']);
  return pass({ article });
}

// 6. stockLicenceRecord — build/sanitize copy a phone/guarantee/
// clearance licence label verbatim (licenceUnknown:false);
// duplicate sceneNumbers audit unknownShare 0 with one pick for
// two needed scenes; dedupe drops the other asset's record.
const stockSceneGate = (s: unknown): boolean => isRec(s)
  && intIn(s.sceneNumber, 1, 100) && jsonGate(s, 50_000) !== null;
const uniqueScenes = (scenes: unknown[]): boolean =>
  new Set(scenes.map((s) => (s as Record<string, unknown>).sceneNumber)).size
  === scenes.length;
export function strictSceneNeedsLicenceRecord(params: unknown): StrictResult<{
  needed: boolean;
}> {
  if (!isRec(params) || !stockSceneGate(params.scene)) {
    return block(['scene corrupt/sensitive — licence-record read withheld']);
  }
  const needed = tryOwner(() =>
    sceneNeedsLicenceRecord(params.scene as never));
  if (needed === null) return block(['scene licence read failed — unmeasured']);
  return pass({ needed },
    needed ? ['licence record owed — never cleared'] : []);
}
export function strictBuildStockLicencePicks(params: unknown): StrictResult<{
  picks: ReturnType<typeof buildStockLicencePicks>;
}> {
  if (!isRec(params) || !Array.isArray(params.scenes)
    || params.scenes.length > 100 || !params.scenes.every(stockSceneGate)
    || !uniqueScenes(params.scenes) || !Array.isArray(params.assets)
    || params.assets.length > 1000
    || params.assets.some((a) => !isRec(a) || !textGate(a.id, 200)
      || (a.licence !== undefined && a.licence !== null
        && a.licence !== '' && !licenceGate(a.licence))
      || !optText(a.source, 200) || !optText(a.creatorCredit, 200))
    || new Set(params.assets.map((a) =>
      (a as Record<string, unknown>).id)).size !== params.assets.length) {
    return block(['stock scenes/assets corrupt/duplicate/sensitive-licence — owner copies phone/guarantee licence verbatim, dedupe drops duplicate-scene asset']);
  }
  const picks = tryOwner(() => buildStockLicencePicks(params as never));
  if (!picks || !jsonGate(picks, 200_000)) {
    return block(['stock licence picks failed/sensitive — withheld']);
  }
  return pass({ picks }, ['licence snapshot verbatim — never cleared']);
}
export function strictAuditStockLicencePicks(params: unknown): StrictResult<{
  audit: ReturnType<typeof auditStockLicencePicks>;
}> {
  if (!isRec(params) || !Array.isArray(params.scenes)
    || params.scenes.length > 100 || !params.scenes.every(stockSceneGate)
    || !uniqueScenes(params.scenes)
    || (params.picks !== undefined && params.picks !== null
      && (!Array.isArray(params.picks) || params.picks.length > 1000
        || params.picks.some((p) => !isRec(p)
          || !intIn(p.sceneNumber, 1, 100) || !licenceGate(p.licence))))) {
    return block(['stock audit inputs corrupt/duplicate-scene/sensitive-licence — owner audits share 0 for two needed scenes sharing one pick']);
  }
  const audit = tryOwner(() => auditStockLicencePicks(params as never));
  if (!audit || !jsonGate(audit, 100_000)) {
    return block(['stock licence audit failed/sensitive — withheld']);
  }
  return pass({ audit },
    audit.unknownShare > 0 || audit.nonCommercialScenes.length
      || audit.noDerivativesScenes.length
      ? ['licence unknown/NC/ND present — not agency-approvable as-is']
      : ['licence audit only — verbatim, never cleared']);
}
export function strictSanitizeStockLicencePicks(params: unknown): StrictResult<{
  picks: ReturnType<typeof sanitizeStockLicencePicks>;
}> {
  if (!isRec(params) || !Array.isArray(params.input)
    || params.input.length > 1000
    || params.input.some((p) => !isRec(p)
      || !intIn(p.sceneNumber, 1, 100) || !licenceGate(p.licence))
    || !uniqueScenes(params.input)) {
    return block(['persisted picks corrupt/duplicate/sensitive-licence — owner sanitizes phone/guarantee licence verbatim']);
  }
  const picks = tryOwner(() => sanitizeStockLicencePicks(params.input));
  if (!picks || !jsonGate(picks, 200_000)) {
    return block(['stock picks sanitize failed/sensitive — withheld']);
  }
  return pass({ picks }, ['flags recomputed from label — licence never cleared']);
}

// 7. qualityPipeline — ASS burns guarantee/clearance/injection
// captions, accepts overlapping/out-of-order scenes, clamps
// end>total silently, absurd PlayRes; loudnorm parser takes a
// forged first JSON block; isLoudnormFailure fires on unrelated
// "invalid argument"; scene-detect parses 1e3 as 1s; overlapping
// black segments double-count.
const segGate = (segs: unknown, max: number): segs is Record<string, unknown>[] =>
  Array.isArray(segs) && segs.length <= max
  && segs.every((s) => isRec(s) && finiteIn(s.startSec, 0, 3600)
    && finiteIn(s.endSec, 0, 3600)
    && (s.endSec as number) > (s.startSec as number)
    && finiteIn(s.durationSec, 0.01, 3600)
    && Math.abs((s.durationSec as number)
      - ((s.endSec as number) - (s.startSec as number))) <= 0.05)
  && segs.every((s, i) => i === 0
    || (s.startSec as number) >= (segs[i - 1].endSec as number) - 0.001);
export function strictBuildAssCaptions(params: unknown): StrictResult<{
  ass: string;
}> {
  if (!isRec(params) || !Array.isArray(params.scenes)
    || params.scenes.length === 0 || params.scenes.length > 100
    || !finiteIn(params.totalDurationSec, 0.01, 600)
    || (params.playResX !== undefined && !intIn(params.playResX, 720, 2160))
    || (params.playResY !== undefined && !intIn(params.playResY, 1280, 3840))
    || params.scenes.some((s, i, all) => !isRec(s)
      || !finiteIn(s.startSec, 0, 600) || !finiteIn(s.endSec, 0, 600)
      || (s.endSec as number) <= (s.startSec as number)
      || (s.endSec as number) > (params.totalDurationSec as number)
      || (i > 0 && isRec(all[i - 1])
        && (s.startSec as number) < (all[i - 1].endSec as number))
      || !textGate(s.onScreenCaption, 300))) {
    return block(['ASS scenes corrupt/overlap/out-of-order/end-past-total/absurd-PlayRes/guarantee-caption — owner burns it and clamps silently']);
  }
  const ass = tryOwner(() => buildAssCaptions(params as never));
  if (!ass || sensitiveHit(ass) || GUARANTEE.test(ass) || CLEARANCE.test(ass)) {
    return block(['ASS captions failed/sensitive — burn withheld']);
  }
  return pass({ ass }, ['burned captions only — approval gate on']);
}
export function strictSnapSegmentBoundaries(params: unknown): StrictResult<{
  result: ReturnType<typeof snapSegmentBoundaries>;
}> {
  if (!isRec(params) || !segGate(params.segments, 100)
    || params.segments.length === 0 || !Array.isArray(params.detectedCutsSec)
    || params.detectedCutsSec.length > 1000
    || params.detectedCutsSec.some((c) => !finiteIn(c, 0, 3600))
    || (params.toleranceSec !== undefined
      && !finiteIn(params.toleranceSec, 0, 5))
    || (params.minSceneSec !== undefined
      && !finiteIn(params.minSceneSec, 0.1, 10))) {
    return block(['snap grid/cuts corrupt/overlap/NaN — withheld']);
  }
  const result = tryOwner(() => snapSegmentBoundaries(
    params.segments as never, params.detectedCutsSec as number[],
    (params.toleranceSec as number | undefined) ?? 0.75,
    (params.minSceneSec as number | undefined) ?? 0.5));
  if (!result || !segGate(result.segments, 100)) {
    return block(['snap failed/non-monotonic — unmeasured']);
  }
  return pass({ result });
}
export function strictBuildShotSegments(params: unknown): StrictResult<{
  result: ReturnType<typeof buildShotSegments>;
}> {
  if (!isRec(params) || !finiteIn(params.totalSec, 0.01, 600)
    || !finiteIn(params.perSceneSec, 0.5, 60)
    || !Array.isArray(params.detectedCutsSec)
    || params.detectedCutsSec.length > 1000
    || params.detectedCutsSec.some((c) => !finiteIn(c, 0, 3600))
    || (params.maxScenes !== undefined && !intIn(params.maxScenes, 1, 100))
    || (params.minSceneSec !== undefined
      && !finiteIn(params.minSceneSec, 0.1, 10))) {
    return block(['shot-segment inputs corrupt/NaN/Infinity — withheld']);
  }
  const result = tryOwner(() => buildShotSegments(
    params.totalSec as number, params.perSceneSec as number,
    params.detectedCutsSec as number[],
    (params.maxScenes as number | undefined) ?? 12,
    (params.minSceneSec as number | undefined) ?? 0.8));
  if (result === undefined) return block(['shot segments failed — unmeasured']);
  return pass({ result },
    result ? [] : ['no usable cuts — caller keeps pacing grid, no snap claimed']);
}
export function strictParseSceneDetectOutput(params: unknown): StrictResult<{
  cuts: number[];
}> {
  if (!isRec(params) || typeof params.stderr !== 'string'
    || params.stderr.length > 200_000
    || /pts_time:\s*-/i.test(params.stderr)
    || /pts_time:\d+(?:\.\d+)?e[+-]?\d/i.test(params.stderr)) {
    return block(['scene-detect stderr corrupt/exponent/negative — owner parses pts_time:1e3 as a 1s cut']);
  }
  const cuts = tryOwner(() => parseSceneDetectOutput(params.stderr as string));
  if (!cuts) return block(['scene-detect parse failed — unmeasured']);
  return pass({ cuts });
}
export function strictParseLoudnormJson(params: unknown): StrictResult<{
  measured: ReturnType<typeof parseLoudnormJson>;
}> {
  if (!isRec(params) || typeof params.stderr !== 'string'
    || params.stderr.length > 200_000
    || (params.stderr.match(/"input_i"/g) ?? []).length !== 1) {
    return block(['loudnorm stderr corrupt/multiple-blocks — owner takes a forged first JSON block']);
  }
  const measured = tryOwner(() => parseLoudnormJson(params.stderr as string));
  if (measured === undefined) return block(['loudnorm parse failed — unmeasured']);
  return pass({ measured },
    measured ? [] : ['loudnorm unmeasured — no levelled-audio claim']);
}
const loudnormGate = (m: unknown): boolean => isRec(m)
  && finiteIn(m.inputI, -70, 0) && finiteIn(m.inputTp, -70, 10)
  && finiteIn(m.inputLra, 0, 50) && finiteIn(m.inputThresh, -100, 0)
  && finiteIn(m.targetOffset, -50, 50);
export function strictBuildTwoPassLoudnormFilter(params: unknown): StrictResult<{
  filter: string;
}> {
  if (!isRec(params) || !loudnormGate(params.measured)
    || !finiteIn(params.trimLenSec, 0.01, 600)) {
    return block(['loudnorm measured/trim corrupt/NaN — filter withheld']);
  }
  const filter = tryOwner(() => buildTwoPassLoudnormFilter(
    params.measured as never, params.trimLenSec as number));
  if (!filter) return block(['loudnorm filter failed — unmeasured']);
  return pass({ filter });
}
export function strictBuildSinglePassLoudnormFilter(params: unknown): StrictResult<{
  filter: string;
}> {
  if (!isRec(params) || !finiteIn(params.trimLenSec, 0.01, 600)) {
    return block(['loudnorm trim corrupt/NaN/Infinity — filter withheld']);
  }
  const filter = tryOwner(() =>
    buildSinglePassLoudnormFilter(params.trimLenSec as number));
  if (!filter) return block(['loudnorm filter failed — unmeasured']);
  return pass({ filter }, ['single-pass estimate — not measured loudness']);
}
export function strictAssessBlackFreeze(params: unknown): StrictResult<{
  result: ReturnType<typeof assessBlackFreeze>;
}> {
  if (!isRec(params) || !segGate(params.black, 1000)
    || !segGate(params.freeze, 1000)
    || !finiteIn(params.totalDurationSec, 0.01, 600)
    || [...params.black, ...params.freeze]
      .some((s) => (s.endSec as number) > (params.totalDurationSec as number))
    || (params.expectFreeze !== undefined
      && typeof params.expectFreeze !== 'boolean')) {
    return block(['black/freeze QA corrupt/overlap/past-total — owner double-counts overlapping black']);
  }
  const result = tryOwner(() => assessBlackFreeze(params as never));
  if (!result || !jsonGate(result, 50_000)) {
    return block(['black/freeze assessment failed — unmeasured']);
  }
  return pass({ result },
    result.warnings.length
      ? ['export QA warnings — human approves knowingly']
      : ['no black/freeze warning — not a quality score']);
}
export function strictIsLoudnormFailure(params: unknown): StrictResult<{
  isFailure: boolean;
}> {
  const err = isRec(params) ? params.err : null;
  const text = isRec(err)
    ? [err.message, err.stderr, err.stdout]
      .filter((v) => typeof v === 'string').join('\n') : '';
  if (!isRec(params) || !isRec(err) || text.length > 100_000
    || sensitiveHit(text)
    || (err.killed !== undefined && typeof err.killed !== 'boolean')
    || /\b(crop|scale|codec|timeout|timed out|permission denied|no such file)\b/i.test(text)) {
    return block(['ffmpeg error corrupt/sensitive/mixed-cause — owner reads unrelated invalid-argument beside loudnorm as loudnorm failure, masking the real error']);
  }
  const isFailure = tryOwner(() => isLoudnormFailure(err));
  if (isFailure === null) return block(['loudnorm failure read failed — unmeasured']);
  return pass({ isFailure },
    isFailure ? ['loudnorm-only fallback may fire — render time doubles'] : []);
}
export function strictEstimateFocalFromGrayFrames(params: unknown): StrictResult<{
  result: ReturnType<typeof estimateFocalFromGrayFrames>;
}> {
  if (!isRec(params) || !Array.isArray(params.frames)
    || params.frames.length === 0 || params.frames.length > 120
    || !intIn(params.width, 4, 256) || !intIn(params.height, 4, 256)
    || params.frames.some((f) => !(f instanceof Uint8Array)
      || f.length !== (params.width as number) * (params.height as number))) {
    return block(['focal frames corrupt/huge/wrong-size — estimate withheld']);
  }
  const result = tryOwner(() => estimateFocalFromGrayFrames(
    params.frames as Uint8Array[], params.width as number,
    params.height as number));
  if (result === undefined
    || (result && (!finiteIn(result.xNorm, 0, 1)
      || !finiteIn(result.confidence, 0, 1)))) {
    return block(['focal estimate failed — unmeasured']);
  }
  return pass({ result },
    result ? ['motion/edge heuristic only — not face tracking']
      : ['no focal signal — centre crop, no estimate claimed']);
}
export function strictCloudflareConfigDetail(params: unknown): StrictResult<{
  detail: string;
}> {
  if (!isRec(params) || typeof params.hasToken !== 'boolean'
    || typeof params.hasAccountId !== 'boolean') {
    return block(['cloudflare flags not exact booleans — config unmeasured, no secret read']);
  }
  const detail = tryOwner(() => cloudflareConfigDetail(
    params.hasToken as boolean, params.hasAccountId as boolean));
  if (!detail) return block(['cloudflare detail failed — unmeasured']);
  return pass({ detail });
}

export const BATCH61_OWNER_FIXES: string[] = [
  '1. licenceRules: missed restrictive prose beside a permissive token must kill commercial use and classify restrictive — "CC-BY, do not monetize / monetisation prohibited / licence lapsed / rights withdrawn / formerly CC-BY / print only / festival only / territory only / brand use with written consent" all read commercialAllowed:true + condition today, and "I own the footage, do not monetize" classifies clear.',
  '2. timelineExport: honestCommercialAllowed must use licenceRules, not its narrow regex — ND/no-derivatives/all-rights-reserved/expired/educational-use-only/personal-only/do-not-monetize claimed commercial survives into Premiere XML and the AE ledger today; a >2000-char licence must reject as unknown instead of truncating a restrictive tail; buildAfterEffectsImportScript must validate forged specs (flipped commercialAllowed, width 1e9, fps NaN embedded today).',
  '3. approvalIntegrity: bind render-affecting scene fields (kenBurnsPreset/focalPoint/sourceStartSec/proofCard/hookCard/visualIntent/fallbackRung) and musicTrack.url, or disclose them unbound — swaps keep the approved fingerprint today; guidedTake sha/scriptHash without takeId must bind or block; verifyApprovalBindingV2 must require content (caller fingerprints + forged {safe:true} rebind unbound legacy today); findAgencyClipForUploadReel must not match undefined ids.',
  '4. uploadLicenceAck: a condition-state note must not proceed agency-unprompted when it carries a missed restriction ("CC-BY, do not monetize" needs no ack today — inherits fix 1); personal cancel-proceeds is by design but must stay disclosed as warn-only, never cleared.',
  '5. fullAuto: fullAutoMakeReelPayload must screen directive/topic/intake/powerhouse for sensitive/guarantee/injection text and bound directive length and style/theme ids — a forged injection concept passes today if both approval phrases appear anywhere, with strictPassCheck:false; chooseFullAutoConcept must not echo phone/guarantee seed/goal; attachFullAutoIntake must not throw on corrupt buyerDetail/why; buildNicheSignals must reject NaN patterns instead of NaN medians/scores.',
  '6. stockLicenceRecord: build/sanitize must reject sensitive/guarantee/clearance licence labels as licence unknown instead of copying them verbatim with licenceUnknown:false; duplicate sceneNumbers must not audit unknownShare 0 with one pick covering two needed scenes, and dedupe must not silently drop the other asset record.',
  '7. qualityPipeline: buildAssCaptions must reject guarantee/clearance/injection captions, overlapping/out-of-order scenes, end past total (silent clamp today) and absurd PlayRes; parseLoudnormJson must not take a forged first JSON block; isLoudnormFailure must not fire on unrelated invalid-argument text; parseSceneDetectOutput must not parse pts_time:1e3 as 1s; assessBlackFreeze must merge overlapping black segments instead of double-counting.',
];

export type Batch61QuotaLane = 'critique' | 'stt';
export interface Batch61QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch61QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch61QuotaLane[], licenceNote: string): Batch61QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH61_HUNT_QUALITY_SPECS: Batch61QualitySpec[] = [
  spec('tidepool-sluice-gate-lift-reveal', 'hook/sound-off',
    ['critique'], 'creator-owned tidepool footage; any stock licence verbatim, never cleared'),
  spec('windmill-brake-lever-pull-reveal', 'retention/creator material',
    ['stt', 'critique'], 'creator-owned windmill footage; any stock licence verbatim, never cleared'),
  spec('observatory-dome-shutter-slide-reveal', 'originality/saveability',
    ['critique'], 'creator-owned observatory footage; any stock licence verbatim, never cleared'),
  spec('canal-lock-paddle-wind-reveal', 'hook/creator material',
    ['critique'], 'creator-owned canal-lock footage; any stock licence verbatim, never cleared'),
];
