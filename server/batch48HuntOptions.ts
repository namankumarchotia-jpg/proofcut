// Batch 48 part C — problem hunt guards + new quality option names.
// Hunted fresh (not in batches 40-47 hunt sections; zero mentions in
// IMPLEMENTATION_RAPID_LIST.md): creatorVisualLane, plainError,
// desktopFeatures, qualityPipeline, studioUx, guidedRecording,
// goldenSet. Probes temp-dir only, fake numbers; no ledger/store/
// data touched, no provider calls. Guards only: owners NOT edited
// here; BATCH48_OWNER_FIXES ranks source fixes. Dry, fail-closed,
// providerCalls 0, publishes false, licence verbatim, approval
// gate untouched. Quality options are NAMES ONLY for next batch.
import {
  creatorMaterialRole, normalizeCreatorVisualRole,
  planCreatorLaneAssignments, registerCreatorVisualMaterial,
  visualShareSummary,
} from '../src/lib/creatorVisualLane';
import {
  KARAOKE_STYLES, buildClipHandoverPack, buildSafeHashtagPack,
  buildSavedReelsPromptContext, computeClipRetentionCurve,
  computeKaraokeWordTimings, computeLocalAnalytics,
  computeReframeCropBox, computeWordTimings, parseBatchTopicsInput,
  sanitizeBrandKit,
} from '../src/lib/desktopFeatures';
import {
  GOLDEN_SET_CASES, buildAgreementReport, evaluateGoldenCase,
  runGoldenSet,
} from '../src/lib/goldenSet';
import {
  assessGuidedMarksAlignment, assessGuidedTakeAlignment,
  buildGuidedRecordingPlan, estimateGuidedDrift,
  guidedCountdownState, guidedReadiness, guidedRetakeGuidance,
  guidedSegmentAtElapsed, guidedTeleprompterState,
} from '../src/lib/guidedRecording';
import {
  assessBlackFreeze, buildAssCaptions, buildShotSegments,
  buildSinglePassLoudnormFilter, buildTwoPassLoudnormFilter,
  cloudflareConfigDetail, estimateFocalFromGrayFrames,
  isLoudnormFailure, parseBlackDetectOutput, parseFreezeDetectOutput,
  parseLoudnormJson, parseSceneDetectOutput, snapSegmentBoundaries,
} from '../src/lib/qualityPipeline';
import {
  PROVIDER_GROUP_LABELS, buildApprovalAssets, describeApprovalState,
  generateButtonState, groupProviders, parseTargetLengthSec,
  pacingPreview, providerCost, providerGroup, providerPlainStatus,
  providerSetupHint, resolveEffectivePacing, styleCard,
  summarizeProviders,
} from '../src/lib/studioUx';
import {
  apiNotFoundBody, jsonBodyError, plainErrorMessage,
} from './plainError';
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
const DIGIT_RANGES = [0x0660, 0x06f0, 0x07c0, 0x0966, 0x09e6, 0x0a66, 0x0ae6,
  0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66, 0x0de6, 0x0e50, 0x0ed0, 0x0f20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90, 0x1b50,
  0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0, 0xa9f0, 0xaa50,
  0xabf0, 0xff10];
const DIGITS: Record<string, string> = {};
for (const base of DIGIT_RANGES) {
  for (let d = 0; d <= 9; d++) DIGITS[String.fromCodePoint(base + d)] = String(d);
}
'⁰¹²³⁴⁵⁶⁷⁸⁹'.split('').forEach((ch, i) => { DIGITS[ch] = String(i); });
'₀₁₂₃₄₅₆₇₈₉'.split('').forEach((ch, i) => { DIGITS[ch] = String(i); });
const normalizeDigits = (s: string) => s.replace(/./gu, (ch) => DIGITS[ch] ?? ch);
export function sensitiveHit(text: string): boolean {
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(text)
    || (normalizeDigits(text).match(/\d[\d -]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || /\b(otp|cvv|password|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text);
}
const PLACEHOLDER = /\[.*\]|placeholder|lorem|todo/i;
const INJECTION = /ignore (all )?(previous|prior|above)|system prompt|developer message/i;
const tryOwner = <T>(fn: () => T): T | null => {
  try { return fn(); } catch { return null; }
};
const textGate = (v: unknown, max: number): v is string =>
  cleanText(v, max) && !PLACEHOLDER.test(v) && !sensitiveHit(v);
const RESTRICTIVE = /non[-\s]?commercial|\bNC\b|do not sell|no[-\s]?derivatives|\bND\b|expired|all rights reserved|personal use only|licence unknown|license unknown/i;
const credentialUrl = (v: unknown): boolean =>
  typeof v === 'string' && /^[a-z][a-z0-9+.-]*:\/\/[^/@\s]+@/i.test(v);

// 1. creatorVisualLane — WORST: any clip (external stock URL, an NC
// twin already at the same mediaUrl) registers as "Creator-Owned
// Original" commercialAllowed:true; garbage lane silently = auto and
// assigns licensed_stock NC material; garbage visualRole trusted
// verbatim; phone filename/handle kept. Licence laundering.
const ROLES = ['on_camera', 'screen_proof', 'b_roll', 'still'];
export function strictNormalizeCreatorRole(
  value: unknown, isImage: unknown = false,
): StrictResult<{ role: ReturnType<typeof normalizeCreatorVisualRole> }> {
  if (typeof isImage !== 'boolean' || !ROLES.includes(value as string)) {
    return block(['role unknown/isImage not exact boolean — owner silently defaults b_roll/still; declared role only']);
  }
  return pass({ role: normalizeCreatorVisualRole(value, isImage) });
}
export function strictRegisterCreatorMaterial(params: unknown): StrictResult<{
  asset: ReturnType<typeof registerCreatorVisualMaterial>;
  materials: unknown[];
}> {
  if (!isRec(params) || params.creatorOwnedAttested !== true) {
    return block(['creator ownership not explicitly attested (exact true) — owner stamps Creator-Owned Original + commercialAllowed:true on any clip']);
  }
  if (!Array.isArray(params.materials) || params.materials.length > 500
    || params.materials.some((m) => !isRec(m))) {
    return block(['materials corrupt/over 500 — registration unmeasured']);
  }
  const clip = params.clip;
  if (!isRec(clip) || !cleanText(clip.mediaUrl, 500)
    || /^https?:\/\//i.test(clip.mediaUrl) || credentialUrl(clip.mediaUrl)
    || clip.mediaUrl.includes('..') || sensitiveHit(clip.mediaUrl)) {
    return block(['clip mediaUrl external/credential/traversal/sensitive — external stock must never register as creator-owned']);
  }
  if (!cleanText(clip.mimeType, 80)
    || !/^(video\/(mp4|quicktime|webm)|image\/(png|jpeg|webp))$/.test(clip.mimeType)
    || !fin(clip.durationSec) || clip.durationSec < 0 || clip.durationSec > 3600
    || !textGate(clip.sourceFilename, 200)
    || (clip.detectedCutsSec !== undefined
      && (!Array.isArray(clip.detectedCutsSec) || clip.detectedCutsSec.length > 500
        || clip.detectedCutsSec.some((c) => !fin(c) || c < 0 || c > 3600)))) {
    return block(['clip mime/duration/filename/cuts corrupt or sensitive — owner keeps NaN duration and phone filename verbatim']);
  }
  if (!textGate(params.handle, 80)
    || (params.role !== undefined && !ROLES.includes(params.role as string))
    || (params.sourceLabel !== undefined && !textGate(params.sourceLabel, 200))) {
    return block(['handle/role/sourceLabel corrupt/sensitive — withheld']);
  }
  const twin = (params.materials as Record<string, unknown>[])
    .find((m) => m.mediaUrl === clip.mediaUrl);
  if (twin && twin.origin !== 'creator_original') {
    return block(['same mediaUrl already registered under a non-creator origin — NC/stock twin must never gain a creator-owned duplicate']);
  }
  const materials = [...(params.materials as unknown[])];
  const asset = tryOwner(() => registerCreatorVisualMaterial({
    materials: materials as never, clip: clip as never,
    handle: params.handle as string, role: params.role,
    sourceLabel: params.sourceLabel as string | undefined,
    // Batch 49A: forward the attestation this guard already verified.
    creatorOwnedAttested: true,
  }));
  if (!asset) return block(['registration failed — withheld, fail-closed']);
  return pass({ asset, materials });
}
export function strictCreatorMaterialRole(m: unknown): StrictResult<{
  role: ReturnType<typeof creatorMaterialRole>;
}> {
  if (!isRec(m)
    || (m.visualRole !== undefined && m.visualRole !== null
      && !ROLES.includes(m.visualRole as string))
    || (m.tags !== undefined
      && (!Array.isArray(m.tags) || m.tags.some((t) => typeof t !== 'string')))
    || (m.mediaKind !== undefined && !['video', 'image'].includes(m.mediaKind as string))) {
    return block(['material role/tags/kind corrupt — owner trusts a garbage visualRole verbatim']);
  }
  return pass({ role: creatorMaterialRole(m as never) });
}
export function strictCreatorLanePlan(params: unknown): StrictResult<{
  plan: ReturnType<typeof planCreatorLaneAssignments>;
}> {
  if (!isRec(params) || !['auto', 'human', 'screen', 'stock_ok'].includes(params.lane as string)) {
    return block(['lane missing/unknown — owner silently treats garbage lane as auto']);
  }
  if (!Array.isArray(params.materials) || params.materials.length > 500
    || params.materials.some((m) => !isRec(m)
      || m.origin !== 'creator_original' || m.commercialAllowed !== true
      || !cleanText(m.licence, 300) || RESTRICTIVE.test(m.licence)
      || (m.visualRole !== undefined && m.visualRole !== null
        && !ROLES.includes(m.visualRole as string))
      || (m.durationSec !== undefined
        && (!fin(m.durationSec) || m.durationSec < 0 || m.durationSec > 3600)))) {
    return block(['material not verified creator_original/commercial or licence restrictive — owner assigns licensed_stock NC material to scenes']);
  }
  const ids = (params.materials as Record<string, unknown>[]).map((m) => m.id);
  if (ids.some((id) => !cleanText(id, 120)) || new Set(ids).size !== ids.length) {
    return block(['material ids corrupt/duplicate — lane identity unmeasured']);
  }
  if (!Array.isArray(params.scenes) || params.scenes.length === 0
    || params.scenes.length > 100
    || params.scenes.some((sc) => !isRec(sc) || !fin(sc.durationSec)
      || sc.durationSec <= 0 || sc.durationSec > 600)) {
    return block(['scenes missing/empty/over 100/corrupt duration — lane unmeasured']);
  }
  if (params.buyerDetail !== undefined && !textGate(params.buyerDetail, 500)) {
    return block(['buyerDetail corrupt/sensitive/placeholder — withheld from shot list']);
  }
  const plan = tryOwner(() => planCreatorLaneAssignments(params as never));
  if (!plan) return block(['lane plan failed — withheld']);
  return pass({ plan }, plan.placeholderNote ? [plan.placeholderNote] : []);
}
export function strictVisualShare(scenes: unknown): StrictResult<{
  summary: ReturnType<typeof visualShareSummary>;
}> {
  const SOURCES = ['creator_original', 'proof_card', 'text_card', 'licensed_stock', 'youtube', 'instagram'];
  if (!Array.isArray(scenes) || scenes.length === 0 || scenes.length > 100
    || scenes.some((sc) => !isRec(sc)
      || (sc.visualSourceType !== undefined
        && !SOURCES.includes(sc.visualSourceType as string))
      || (sc.fallbackRung !== undefined && !cleanText(sc.fallbackRung, 60)))) {
    return block(['scenes empty/corrupt/unknown source — owner echoes a phone-number visualSourceType into the disclosure note; empty is unmeasured']);
  }
  return pass({ summary: visualShareSummary(scenes as never) });
}

// 2. plainError — phone/email/OTP/password/token/Windows path in a
// sentence-like message passes to the client verbatim; apiNotFound
// echoes the full path+query. The leak guard leaks identifiers.
const LEAK_EXTRA = /[A-Za-z]:\\|\b(password|passwd|secret|token|api[_-]?key|otp|cvv)\b\s*[:=]?\s*\S+/i;
export function strictPlainError(err: unknown, fallback: unknown): StrictResult<{
  message: string;
}> {
  if (!textGate(fallback, 240)) {
    return block(['fallback corrupt/sensitive — owner returns a sensitive fallback verbatim']);
  }
  const raw = err instanceof Error ? err.message : '';
  const message = plainErrorMessage(err, fallback);
  if (sensitiveHit(message) || LEAK_EXTRA.test(message)) {
    return pass({ message: fallback },
      ['owner would pass a sensitive identifier/credential/path to the client — plain fallback sent instead']);
  }
  void raw;
  return pass({ message });
}
export function strictApiNotFound(pathname: unknown): StrictResult<{
  body: ReturnType<typeof apiNotFoundBody>;
}> {
  if (!cleanText(pathname, 200) || !pathname.startsWith('/api/')
    || /[?#\s]/.test(pathname) || sensitiveHit(pathname)
    || !/^\/api\/[\w\-./]+$/.test(pathname)) {
    return block(['pathname corrupt/query/sensitive — owner echoes path+query (phone/OTP) into the 404 body']);
  }
  return pass({ body: apiNotFoundBody(pathname) });
}
export function strictJsonBodyError(err: unknown): StrictResult<{
  body: NonNullable<ReturnType<typeof jsonBodyError>>;
}> {
  if (!isRec(err)
    || !(['entity.parse.failed', 'entity.too.large'].includes(err.type as string))
    || (err.status !== undefined && ![400, 413].includes(err.status as number))
    || (err.statusCode !== undefined && ![400, 413].includes(err.statusCode as number))) {
    return block(['not a verified body-parser error shape — owner trusts a forged type field alone']);
  }
  const body = jsonBodyError(err);
  return body ? pass({ body }) : block(['body error unclassified — withheld']);
}

// 3. desktopFeatures — handover pack exports phone title/caption/
// hashtag verbatim and NC licence with licenceUnknown:false; forged
// 99/10 critique meetsReleaseBar at 94% retention; saved-reels "yes"
// + phone/injection spliced into the prompt; analytics NaN cost
// reads $0, negative INR kept, garbage verdict counted nowhere yet
// passRate 0%; KARAOKE_STYLES mutable; forged brand-kit fallback
// passes sanitize untouched; crop NaN.
const KARAOKE_SNAPSHOT = JSON.stringify(KARAOKE_STYLES);
const karaokeIntact = () => JSON.stringify(KARAOKE_STYLES) === KARAOKE_SNAPSHOT;
export function strictWordTimings(params: unknown): StrictResult<{
  timings: ReturnType<typeof computeWordTimings>;
}> {
  if (!karaokeIntact()) return block(['KARAOKE_STYLES differ from canonical — mutated style table never re-times captions']);
  if (!isRec(params) || !textGate(params.text, 500)
    || !fin(params.durationSec) || params.durationSec < 0.5 || params.durationSec > 600
    || (params.sceneStartSec !== undefined
      && (!fin(params.sceneStartSec) || params.sceneStartSec < 0 || params.sceneStartSec > 3600))) {
    return block(['text/duration/start corrupt or sensitive — owner emits NaN timings and keeps a phone word']);
  }
  return pass({ timings: computeWordTimings(
    params.text, params.durationSec, (params.sceneStartSec as number) ?? 0) },
  ['estimated spread only — never claimed as alignment']);
}
export function strictKaraokeTimings(params: unknown): StrictResult<{
  result: ReturnType<typeof computeKaraokeWordTimings>;
}> {
  if (!isRec(params) || !textGate(params.text, 500)
    || !fin(params.windowStartSec) || params.windowStartSec < 0
    || !fin(params.windowDurationSec) || params.windowDurationSec < 0.5
    || params.windowDurationSec > 600) {
    return block(['karaoke window/text corrupt or sensitive — owner throws on null, NaN window spreads NaN cues']);
  }
  const result = tryOwner(() => computeKaraokeWordTimings(params as never));
  if (!result || result.timings.some((t) => !fin(t.startSec) || !fin(t.endSec))) {
    return block(['karaoke timings corrupt — withheld']);
  }
  return pass({ result },
    result.source === 'estimated_spread' ? [result.reason] : []);
}
const HEX6 = /^#[0-9a-fA-F]{6}$/;
function brandKitShape(v: unknown, partial: boolean): boolean {
  if (!isRec(v)) return false;
  const req = (k: string) => partial ? v[k] !== undefined : true;
  return (!req('backgroundHex') || (typeof v.backgroundHex === 'string' && HEX6.test(v.backgroundHex.trim())))
    && (!req('textHex') || (typeof v.textHex === 'string' && HEX6.test(v.textHex.trim())))
    && (!req('accentHex') || (typeof v.accentHex === 'string' && HEX6.test(v.accentHex.trim())))
    && (!req('scrimOpacity') || (fin(v.scrimOpacity) && v.scrimOpacity >= 0.35 && v.scrimOpacity <= 0.85))
    && (!req('fontFamily') || ['Inter', 'JetBrains Mono', 'Georgia', 'Space Grotesk'].includes(v.fontFamily as string))
    && (!req('safeZonePreset') || ['instagram_reels_standard', 'extra_margin_night'].includes(v.safeZonePreset as string))
    && (!req('defaultCaptionStyle') || ['quiet_11pm', 'bold_pop', 'minimal', 'hinglish'].includes(v.defaultCaptionStyle as string))
    && (!req('defaultMusicMood') || ['phonk', 'cinematic', 'lo-fi', 'upbeat'].includes(v.defaultMusicMood as string));
}
export function strictBrandKit(params: unknown): StrictResult<{
  kit: ReturnType<typeof sanitizeBrandKit>;
}> {
  if (!isRec(params) || !brandKitShape(params.input, true)
    || (params.fallback !== undefined && !brandKitShape(params.fallback, false))) {
    return block(['brand kit/fallback corrupt — owner silently substitutes defaults and passes a forged fallback (nothex/EvilFont) through sanitize']);
  }
  return pass({ kit: sanitizeBrandKit(
    params.input as never, params.fallback as never) });
}
export function strictSavedReelsContext(params: unknown): StrictResult<{
  context: string;
}> {
  if (!isRec(params) || typeof params.enabled !== 'boolean') {
    return block(['enabled not exact boolean — owner treats "yes" as toggle ON and splices saved reels into the prompt']);
  }
  if (!params.enabled) return pass({ context: '' });
  if (!Array.isArray(params.savedReels) || params.savedReels.length === 0
    || params.savedReels.length > 6
    || params.savedReels.some((r) => !isRec(r)
      || !textGate(r.title, 200) || !textGate(r.creatorHandle, 80)
      || !textGate(r.hookNote, 300) || !textGate(r.pacingNote, 300)
      || !textGate(r.whySaved, 300)
      || INJECTION.test(`${r.title} ${r.hookNote} ${r.whySaved}`))) {
    return block(['saved reel corrupt/sensitive/instruction — owner splices phone + "ignore previous instructions" into the generation prompt']);
  }
  return pass({ context: buildSavedReelsPromptContext(true, params.savedReels as never) });
}
export function strictCropBox(params: unknown): StrictResult<{
  box: ReturnType<typeof computeReframeCropBox>;
}> {
  if (!isRec(params)
    || !Number.isInteger(params.srcW) || !Number.isInteger(params.srcH)
    || (params.srcW as number) < 16 || (params.srcW as number) > 7680
    || (params.srcH as number) < 16 || (params.srcH as number) > 7680
    || !fin(params.subjectXNorm) || params.subjectXNorm < 0 || params.subjectXNorm > 1
    || !fin(params.subjectYNorm) || params.subjectYNorm < 0 || params.subjectYNorm > 1) {
    return block(['frame/focal corrupt — owner returns NaN box or a 562M-px crop, silently centres garbage focal']);
  }
  return pass({ box: computeReframeCropBox(
    params.srcW as number, params.srcH as number,
    params.subjectXNorm, params.subjectYNorm) });
}
function critiqueShape(c: unknown): boolean {
  if (c === null || c === undefined) return true;
  if (!isRec(c) || !['PASS', 'FAIL'].includes(c.verdict as string)) return false;
  return ['overallScore', 'hook2SecScore', 'soundOffReadabilityScore',
    'voiceAuthenticityScore', 'originalityVsSlopScore', 'audioMatchScore',
    'nightComfortScore'].every((k) => c[k] === undefined
    || (fin(c[k]) && (c[k] as number) >= 0 && (c[k] as number) <= 10));
}
function runShape(run: unknown): run is Record<string, unknown> {
  return isRec(run) && Array.isArray(run.scenes) && run.scenes.length > 0
    && run.scenes.length <= 100
    && run.scenes.every((sc) => isRec(sc) && fin(sc.durationSec)
      && sc.durationSec > 0 && sc.durationSec <= 600
      && (sc.onScreenCaption === undefined || textGate(sc.onScreenCaption, 300)))
    && critiqueShape(run.critique);
}
export function strictRetentionCurve(run: unknown): StrictResult<{
  curve: ReturnType<typeof computeClipRetentionCurve>;
}> {
  if (!runShape(run)) {
    return block(['run/scenes/critique corrupt — owner reads forged 99/10 as meetsReleaseBar with 94% estimated completion, NaN duration as a point']);
  }
  const curve = tryOwner(() => computeClipRetentionCurve(run as never));
  if (!curve || !fin(curve.estimatedCompletionPct)) {
    return block(['retention curve corrupt — withheld']);
  }
  return pass({ curve }, ['retention is a rubric estimate, never platform data']);
}
export function strictHashtagPack(params: unknown): StrictResult<{
  pack: ReturnType<typeof buildSafeHashtagPack>;
}> {
  if (!isRec(params) || !isRec(params.run)
    || !Array.isArray(params.run.hashtags) || params.run.hashtags.length > 30
    || params.run.hashtags.some((h) => !cleanText(h, 60) || sensitiveHit(h as string)
      || /#(grind|hustle|motivation|viral|fyp|trending)/i.test(h as string))
    || !cleanText(params.creatorHandle, 60)
    || sensitiveHit(params.creatorHandle)
    || !/^@?[A-Za-z0-9_.]+$/.test(params.creatorHandle)) {
    return block(['hashtag/handle corrupt/sensitive/hype — owner recommends #9876543210 as the primary tag']);
  }
  return pass({ pack: buildSafeHashtagPack(
    params.run as never, params.creatorHandle) });
}
export function strictHandoverPack(params: unknown): StrictResult<{
  pack: ReturnType<typeof buildClipHandoverPack>;
}> {
  if (!isRec(params) || !runShape(params.run)
    || !textGate(params.run.title, 300)
    || (params.run.caption !== undefined && params.run.caption !== null
      && !textGate(params.run.caption, 500))
    || !Array.isArray(params.run.captionOptions)
    || params.run.captionOptions.length > 20
    || params.run.captionOptions.some((c) => !isRec(c)
      || !textGate(c.text, 500) || typeof c.lintPassed !== 'boolean')
    || typeof params.coverPngIncluded !== 'boolean'
    || !textGate(params.creatorHandle, 60)
    || !brandKitShape(params.brandKit, false)) {
    return block(['run/title/caption/cover/handle/brandkit corrupt or sensitive — owner exports phone title/caption verbatim and coverPngIncluded:"yes"']);
  }
  const music = params.run.musicTrack;
  if (music !== undefined && music !== null
    && (!isRec(music) || !cleanText(music.licence, 300)
      || RESTRICTIVE.test(music.licence)
      || (music.bpm !== undefined && (!fin(music.bpm) || music.bpm <= 0 || music.bpm > 300))
      || typeof music.beatSynced !== 'boolean')) {
    return block(['music licence restrictive/corrupt — handover sheet reports licenceUnknown:false for NC/do-not-sell, so the pack is withheld']);
  }
  const materials = params.materials ?? [];
  if (!Array.isArray(materials) || materials.length > 500
    || materials.some((m) => !isRec(m) || !cleanText(m.licence, 300)
      || RESTRICTIVE.test(m.licence) || credentialUrl(m.sourcePageUrl)
      || credentialUrl(m.mediaUrl)
      || (m.title !== undefined && !textGate(m.title, 300))
      || (m.creatorCredit !== undefined && m.creatorCredit !== null
        && !textGate(m.creatorCredit, 120)))) {
    return block(['material licence restrictive/credential URL/sensitive — licence sheet would flag none of it']);
  }
  const pack = tryOwner(() => buildClipHandoverPack(
    params.run as never, params.creatorHandle as string,
    params.brandKit as never, params.coverPngIncluded as boolean,
    materials as never));
  if (!pack) return block(['handover pack failed — withheld']);
  return pass({ pack });
}
export function strictLocalAnalytics(params: unknown): StrictResult<{
  summary: ReturnType<typeof computeLocalAnalytics>;
}> {
  if (!isRec(params) || !Array.isArray(params.runs) || params.runs.length > 10000
    || !Array.isArray(params.outcomes) || params.outcomes.length > 10000
    || !Array.isArray(params.scheduledItems) || params.scheduledItems.length > 10000
    || params.runs.some((r) => !isRec(r) || !cleanText(r.id, 120)
      || (r.title !== undefined && !textGate(r.title, 300))
      || (r.critique !== undefined && r.critique !== null && !critiqueShape(r.critique))
      || (r.totalCostUsd !== undefined && (!fin(r.totalCostUsd) || r.totalCostUsd < 0))
      || (r.totalCostInr !== undefined && (!fin(r.totalCostInr) || r.totalCostInr < 0)))
    || params.scheduledItems.some((s) => !isRec(s)
      || !['manual_handover_scheduled', 'posted', 'draft', 'cancelled'].includes(s.status as string))) {
    return block(['runs/outcomes/schedule corrupt — owner reads NaN cost as $0 spent, keeps -500 INR, garbage verdict yields passRate 0%']);
  }
  const summary = tryOwner(() => computeLocalAnalytics(
    params.runs as never, params.outcomes as never,
    params.scheduledItems as never));
  if (!summary || !fin(summary.totalSpentUsd) || !fin(summary.totalSpentInr)) {
    return block(['analytics corrupt — withheld, never quoted as spend']);
  }
  return pass({ summary });
}
export function strictParseTopics(raw: unknown): StrictResult<{ topics: string[] }> {
  if (typeof raw !== 'string' || raw.length > 10000 || INVISIBLE.test(raw)
    || raw.split(/\r?\n/).some((l) => l.trim() && sensitiveHit(l))) {
    return block(['topics corrupt/oversized/sensitive — owner keeps a phone-number topic line']);
  }
  const topics = parseBatchTopicsInput(raw);
  if (!topics.length) return block(['no usable topic lines — nothing invented']);
  return pass({ topics });
}

// 4. qualityPipeline — ASS burns a phone caption and PlayResX
// newline injects a Dialogue line; loudnorm filter carries
// measured_I=NaN/TP=Infinity; corrupt loudnorm fields default 0,
// absurd 9999 kept; black/freeze reversed 999s segments; NaN
// assessment warns [] (silent pass); focal/shot-segments unbounded
// dims/total loop/OOM (probe killed); cloudflare "false" string
// reads as token present.
const segShape = (v: unknown): boolean => Array.isArray(v) && v.length > 0
  && v.length <= 100 && v.every((s) => isRec(s) && fin(s.startSec)
    && fin(s.endSec) && fin(s.durationSec) && s.startSec >= 0
    && s.endSec > s.startSec && s.endSec <= 3600
    && Math.abs(s.durationSec - (s.endSec - s.startSec)) <= 0.05);
export function strictSnapSegments(params: unknown): StrictResult<{
  result: ReturnType<typeof snapSegmentBoundaries>;
}> {
  if (!isRec(params) || !segShape(params.segments)
    || !Array.isArray(params.detectedCutsSec)
    || params.detectedCutsSec.length > 1000
    || params.detectedCutsSec.some((c) => !fin(c) || c < 0 || c > 3600)
    || (params.toleranceSec !== undefined
      && (!fin(params.toleranceSec) || params.toleranceSec < 0 || params.toleranceSec > 5))
    || (params.minSceneSec !== undefined
      && (!fin(params.minSceneSec) || params.minSceneSec < 0.1 || params.minSceneSec > 10))) {
    return block(['segments/cuts/tolerance corrupt — owner snaps NaN boundaries into NaN scenes']);
  }
  return pass({ result: snapSegmentBoundaries(
    params.segments as never, params.detectedCutsSec as number[],
    params.toleranceSec as number | undefined,
    params.minSceneSec as number | undefined) });
}
export function strictSceneDetect(stderr: unknown): StrictResult<{ cuts: number[] }> {
  if (typeof stderr !== 'string' || stderr.length > 1_000_000) {
    return block(['stderr corrupt/oversized — cut list unmeasured']);
  }
  const cuts = parseSceneDetectOutput(stderr);
  if (cuts.some((c) => c > 3600) || cuts.length > 1000) {
    return block(['detected cut absurd (owner keeps pts_time:999999999) — withheld']);
  }
  return pass({ cuts });
}
export function strictFocalEstimate(params: unknown): StrictResult<{
  estimate: NonNullable<ReturnType<typeof estimateFocalFromGrayFrames>>;
}> {
  if (!isRec(params) || !Number.isInteger(params.width)
    || !Number.isInteger(params.height)
    || (params.width as number) < 4 || (params.width as number) > 256
    || (params.height as number) < 4 || (params.height as number) > 256
    || !Array.isArray(params.frames) || params.frames.length === 0
    || params.frames.length > 120
    || params.frames.some((f) => !(f instanceof Uint8Array)
      || f.length !== (params.width as number) * (params.height as number))) {
    return block(['frames/dims corrupt or unbounded — owner loops over 1e9x1e9 dims (probe killed); focal unmeasured']);
  }
  const estimate = estimateFocalFromGrayFrames(
    params.frames as Uint8Array[], params.width as number, params.height as number);
  if (!estimate) return block(['no usable focal signal — disclosed, never centred by default']);
  return pass({ estimate }, ['heuristic centroid, not face detection']);
}
export function strictAssCaptions(params: unknown): StrictResult<{ ass: string }> {
  if (!isRec(params) || !Array.isArray(params.scenes)
    || params.scenes.length === 0 || params.scenes.length > 100
    || params.scenes.some((sc) => !isRec(sc) || !fin(sc.startSec)
      || !fin(sc.endSec) || sc.startSec < 0 || sc.endSec <= sc.startSec
      || sc.endSec > 3600 || !textGate(sc.onScreenCaption, 300))
    || !fin(params.totalDurationSec) || params.totalDurationSec <= 0
    || params.totalDurationSec > 3600
    || (params.playResX !== undefined
      && (!Number.isInteger(params.playResX)
        || (params.playResX as number) < 16 || (params.playResX as number) > 7680))
    || (params.playResY !== undefined
      && (!Number.isInteger(params.playResY)
        || (params.playResY as number) < 16 || (params.playResY as number) > 7680))) {
    return block(['scenes/timing/PlayRes corrupt or caption sensitive — owner burns a phone caption and a PlayResX newline injects a Dialogue line']);
  }
  const ass = tryOwner(() => buildAssCaptions(params as never));
  return ass ? pass({ ass }) : block(['ASS build failed — withheld']);
}
export function strictLoudnormParse(stderr: unknown): StrictResult<{
  measured: NonNullable<ReturnType<typeof parseLoudnormJson>>;
}> {
  if (typeof stderr !== 'string' || stderr.length > 1_000_000) {
    return block(['stderr corrupt/oversized — loudness unmeasured']);
  }
  const measured = parseLoudnormJson(stderr);
  if (!measured
    || measured.inputI < -70 || measured.inputI > 0
    || measured.inputTp < -70 || measured.inputTp > 10
    || measured.inputLra < 0 || measured.inputLra > 50
    || measured.inputThresh < -100 || measured.inputThresh > 0
    || Math.abs(measured.targetOffset) > 50) {
    return block(['loudnorm measurement missing/absurd — owner defaults corrupt fields to 0 and keeps input_i 9999']);
  }
  // Corrupt optional fields default to exactly 0 in owner; a real
  // thresh of 0 is outside range above, LRA/offset 0 can be real.
  return pass({ measured });
}
export function strictCloudflareDetail(params: unknown): StrictResult<{ detail: string }> {
  if (!isRec(params) || typeof params.hasToken !== 'boolean'
    || typeof params.hasAccountId !== 'boolean') {
    return block(['token/account flags not exact booleans — owner reads "false" string as token present']);
  }
  return pass({ detail: cloudflareConfigDetail(params.hasToken, params.hasAccountId) });
}
export function strictShotSegments(params: unknown): StrictResult<{
  result: NonNullable<ReturnType<typeof buildShotSegments>>;
}> {
  if (!isRec(params) || !fin(params.totalSec) || params.totalSec <= 0
    || params.totalSec > 3600
    || !fin(params.perSceneSec) || params.perSceneSec < 0.5
    || params.perSceneSec > 60
    || !Array.isArray(params.detectedCutsSec)
    || params.detectedCutsSec.length > 1000
    || params.detectedCutsSec.some((c) => !fin(c) || c < 0 || c > 3600)
    || (params.maxScenes !== undefined
      && (!Number.isInteger(params.maxScenes)
        || (params.maxScenes as number) < 1 || (params.maxScenes as number) > 100))
    || (params.minSceneSec !== undefined
      && (!fin(params.minSceneSec) || params.minSceneSec < 0.1
        || params.minSceneSec > 10))) {
    return block(['total/pacing/cuts corrupt or unbounded — Infinity total OOMs the owner (probe killed); segments unmeasured']);
  }
  const result = buildShotSegments(params.totalSec, params.perSceneSec,
    params.detectedCutsSec as number[],
    params.maxScenes as number | undefined,
    params.minSceneSec as number | undefined);
  if (!result || !segShape(result.segments)) {
    return block(['no usable shot segments — caller keeps pacing grid, disclosed']);
  }
  return pass({ result });
}
export function strictLoudnormFilter(params: unknown): StrictResult<{ filter: string }> {
  if (!isRec(params) || !fin(params.trimLenSec) || params.trimLenSec <= 0
    || params.trimLenSec > 3600) {
    return block(['trim corrupt — owner emits atrim=end=NaN/-5 into ffmpeg']);
  }
  if (params.measured === undefined) {
    return pass({ filter: buildSinglePassLoudnormFilter(params.trimLenSec) });
  }
  const m = params.measured;
  if (!isRec(m) || !fin(m.inputI) || m.inputI < -70 || m.inputI > 0
    || !fin(m.inputTp) || m.inputTp < -70 || m.inputTp > 10
    || !fin(m.inputLra) || m.inputLra < 0 || m.inputLra > 50
    || !fin(m.inputThresh) || m.inputThresh < -100 || m.inputThresh > 0
    || !fin(m.targetOffset) || Math.abs(m.targetOffset) > 50) {
    return block(['measured loudnorm corrupt — owner splices measured_I=NaN:measured_TP=Infinity into the filter']);
  }
  return pass({ filter: buildTwoPassLoudnormFilter(m as never, params.trimLenSec) });
}
export function strictBlackFreezeParse(params: unknown): StrictResult<{
  black: ReturnType<typeof parseBlackDetectOutput>;
  freeze: ReturnType<typeof parseFreezeDetectOutput>;
}> {
  if (!isRec(params) || typeof params.stderr !== 'string'
    || params.stderr.length > 1_000_000) {
    return block(['stderr corrupt/oversized — black/freeze unmeasured']);
  }
  const black = parseBlackDetectOutput(params.stderr);
  const freeze = parseFreezeDetectOutput(params.stderr);
  const ok = (list: typeof black) => list.length <= 1000
    && list.every((s) => s.endSec > s.startSec && s.endSec <= 3600
      && Math.abs(s.durationSec - (s.endSec - s.startSec)) <= 0.05);
  if (!ok(black) || !ok(freeze)) {
    return block(['black/freeze segment reversed or duration-mismatched — owner keeps start 10 end 5 duration 999']);
  }
  return pass({ black, freeze });
}
export function strictBlackFreezeAssess(params: unknown): StrictResult<{
  assessment: ReturnType<typeof assessBlackFreeze>;
}> {
  if (!isRec(params)
    || !(params.black === undefined || (Array.isArray(params.black)
      && (params.black.length === 0 || segShape(params.black))))
    || !(params.freeze === undefined || (Array.isArray(params.freeze)
      && (params.freeze.length === 0 || segShape(params.freeze))))
    || !fin(params.totalDurationSec) || params.totalDurationSec <= 0
    || params.totalDurationSec > 3600
    || (params.expectFreeze !== undefined
      && typeof params.expectFreeze !== 'boolean')) {
    return block(['segments/total/expectFreeze corrupt — owner NaN assessment warns [] (silent QA pass) and "yes" suppresses freeze warnings']);
  }
  return pass({ assessment: assessBlackFreeze({
    black: (params.black as never) ?? [], freeze: (params.freeze as never) ?? [],
    totalDurationSec: params.totalDurationSec,
    expectFreeze: params.expectFreeze as boolean | undefined,
  }) });
}
export function strictIsLoudnormFailure(err: unknown): StrictResult<{ isFailure: boolean }> {
  if (!isRec(err)
    || (err.killed !== undefined && typeof err.killed !== 'boolean')
    || (err.signal !== undefined && err.signal !== null
      && typeof err.signal !== 'string')
    || ['message', 'stderr', 'stdout'].some((k) => err[k] !== undefined
      && (typeof err[k] !== 'string' || (err[k] as string).length > 100000))) {
    return block(['error shape corrupt — loudnorm fallback classification unmeasured']);
  }
  return pass({ isFailure: isLoudnormFailure(err) });
}

// 5. studioUx — providerCost reads "not free" as free; approval
// reasons echo phone critique text; pacing Infinity/9999s/silent
// 3.5 default with phone style label; generate "false" strings are
// truthy; provider status echoes phone "date"; approval assets dup
// id last-wins NC + credential URL + licenceUnknown:false, missing
// scene asset silently omitted; setup hint shared-mutable;
// PROVIDER_GROUP_LABELS mutable; throws on null.
const LABELS_SNAPSHOT = JSON.stringify(PROVIDER_GROUP_LABELS);
const labelsIntact = () => JSON.stringify(PROVIDER_GROUP_LABELS) === LABELS_SNAPSHOT;
export function strictEffectivePacing(params: unknown): StrictResult<{
  pacing: ReturnType<typeof resolveEffectivePacing>;
}> {
  if (!isRec(params)
    || (params.themePacingSec !== undefined && params.themePacingSec !== null
      && (!fin(params.themePacingSec) || params.themePacingSec < 1.5
        || params.themePacingSec > 8.5))
    || (params.learnedStyle !== undefined && params.learnedStyle !== null
      && (!isRec(params.learnedStyle) || !textGate(params.learnedStyle.sourceLabel, 200)
        || !isRec(params.learnedStyle.patterns)
        || !fin(params.learnedStyle.patterns.avgShotLengthSec)
        || params.learnedStyle.patterns.avgShotLengthSec <= 0
        || params.learnedStyle.patterns.avgShotLengthSec > 60))) {
    return block(['pacing/style corrupt or sensitive — owner shows 9999s theme, Infinity style clamped with phone label, NaN silently defaults 3.5s']);
  }
  if ((params.themePacingSec === undefined || params.themePacingSec === null)
    && !params.learnedStyle) {
    return block(['no pacing source supplied — owner silently defaults 3.5s "from theme"']);
  }
  return pass({ pacing: resolveEffectivePacing(params as never) });
}
export function strictGenerateButton(params: unknown): StrictResult<{
  state: ReturnType<typeof generateButtonState>;
}> {
  if (!isRec(params)
    || ['generating', 'pipelineUnlocked', 'systemPaused', 'hasTopic']
      .some((k) => typeof params[k] !== 'boolean')
    || (params.elapsedSec !== undefined
      && (!fin(params.elapsedSec) || params.elapsedSec < 0
        || params.elapsedSec > 86400))) {
    return block(['flags not exact booleans/elapsed corrupt — owner treats "false" strings as generating and prints Infinitys']);
  }
  return pass({ state: generateButtonState(params as never) });
}
export function strictApprovalState(run: unknown): StrictResult<{
  state: ReturnType<typeof describeApprovalState>;
}> {
  const STATUSES = ['posted_manually', 'approved_ready_to_post',
    'rejected_by_creator', 'passed_no_reel', 'stopped_cost_limit',
    'pending_approval', 'draft', 'in_review'];
  if (!isRec(run)
    || (run.approvalStatus !== undefined
      && !STATUSES.includes(run.approvalStatus as string))
    || (run.decision !== undefined && run.decision !== null
      && !['make_reel', 'nothing_worth_making', 'pending'].includes(run.decision as string))
    || !critiqueShape(run.critique)
    || (isRec(run.critique)
      && ((run.critique.failedReasons !== undefined
        && (!Array.isArray(run.critique.failedReasons)
          || run.critique.failedReasons.some((r) => !textGate(r, 500))))
        || (run.critique.suggestedFix !== undefined
          && run.critique.suggestedFix !== null
          && !textGate(run.critique.suggestedFix, 500))))) {
    return block(['run/status/critique corrupt or sensitive — owner echoes phone failedReasons/suggestedFix and NaN/10; throws on null']);
  }
  const state = tryOwner(() => describeApprovalState(run as never));
  if (!state) return block(['approval state failed — withheld, never ready']);
  if (state.reasons.some((r) => sensitiveHit(r))
    || state.fixes.some((f) => sensitiveHit(f))) {
    return block(['approval copy carries a sensitive identifier — withheld']);
  }
  return pass({ state });
}
export function strictProviderCost(params: unknown): StrictResult<{
  cost: ReturnType<typeof providerCost>;
}> {
  if (!isRec(params) || !textGate(params.name, 120)
    || !textGate(params.commercialNote, 500)) {
    return block(['provider name/note corrupt/sensitive — owner throws on null']);
  }
  const text = `${params.name} ${params.commercialNote}`.toLowerCase();
  if (/\bnot free\b|no free|free trial|free tier ends|then (paid|bills)/.test(text)) {
    return block(['note negates/qualifies free — owner reads "not free" and "free trial then bills" as free']);
  }
  return pass({ cost: providerCost(params as never) });
}
const PROVIDER_STATUSES = ['Working', 'Needs key', 'Not connected yet',
  'Failed', 'Unavailable', 'Fallback', 'File import only',
  'Not set — intentionally skipped'];
function providerShape(p: unknown): boolean {
  return isRec(p) && PROVIDER_STATUSES.includes(p.status as string)
    && typeof p.configured === 'boolean'
    && (p.lastVerifiedAt === undefined || p.lastVerifiedAt === null
      || (typeof p.lastVerifiedAt === 'string'
        && /^\d{4}-\d{2}-\d{2}T/.test(p.lastVerifiedAt)
        && !sensitiveHit(p.lastVerifiedAt)))
    && (p.verificationStale === undefined
      || typeof p.verificationStale === 'boolean')
    && (p.category === undefined || cleanText(p.category, 40))
    && (p.name === undefined || textGate(p.name, 120))
    && (p.commercialNote === undefined || textGate(p.commercialNote, 500));
}
export function strictProviderStatus(p: unknown): StrictResult<{
  plain: string; group: ReturnType<typeof providerGroup>;
}> {
  if (!labelsIntact()) return block(['PROVIDER_GROUP_LABELS differ from canonical — mutated labels never re-group providers']);
  if (!providerShape(p)) {
    return block(['provider status/configured/date corrupt — owner echoes a phone-number "last verified" date and "false" configured counts as configured']);
  }
  return pass({
    plain: providerPlainStatus(p as never),
    group: providerGroup(p as never),
  });
}
export function strictProviderSummary(providers: unknown): StrictResult<{
  summary: ReturnType<typeof summarizeProviders>;
  groups: ReturnType<typeof groupProviders>;
}> {
  if (!Array.isArray(providers) || providers.length > 500
    || providers.some((p) => !providerShape(p)
      || !textGate((p as Record<string, unknown>).name, 120)
      || !textGate((p as Record<string, unknown>).commercialNote, 500))) {
    return block(['providers corrupt/over 500 — owner throws on a null row; empty reads as not-loaded, disclosed']);
  }
  if (!providers.length) return block(['no providers supplied — status unmeasured, never "0 working"']);
  return pass({
    summary: summarizeProviders(providers as never),
    groups: groupProviders(providers as never),
  });
}
export function strictParseTargetLength(label: unknown): StrictResult<{ seconds: number }> {
  if (!cleanText(label, 40) || sensitiveHit(label)) {
    return block(['target label corrupt/sensitive — length unmeasured']);
  }
  const seconds = parseTargetLengthSec(label);
  if (seconds === null || !fin(seconds) || seconds <= 0 || seconds > 180) {
    return block(['target length unparsed/absurd — owner returns 99999s']);
  }
  return pass({ seconds });
}
export function strictPacingPreview(params: unknown): StrictResult<{
  preview: NonNullable<ReturnType<typeof pacingPreview>>;
}> {
  if (!isRec(params) || !fin(params.pacingSec) || params.pacingSec < 1.5
    || params.pacingSec > 8.5
    || (params.targetLengthLabel !== undefined
      && params.targetLengthLabel !== null
      && !textGate(params.targetLengthLabel, 40))) {
    return block(['pacing/label corrupt or sensitive — preview unmeasured']);
  }
  const preview = pacingPreview(params.pacingSec,
    params.targetLengthLabel as string | null | undefined);
  return preview ? pass({ preview }) : block(['pacing plan unavailable — disclosed']);
}
export function strictStyleCard(params: unknown): StrictResult<{
  card: ReturnType<typeof styleCard>;
}> {
  if (!isRec(params) || !isRec(params.style)
    || !cleanText(params.style.id, 120)
    || !textGate(params.style.sourceLabel, 200)
    || (params.style.sourceUrl !== undefined && params.style.sourceUrl !== null
      && (!cleanText(params.style.sourceUrl, 500)
        || credentialUrl(params.style.sourceUrl)
        || sensitiveHit(params.style.sourceUrl)))
    || !isRec(params.style.patterns)
    || !fin(params.style.patterns.avgShotLengthSec)
    || params.style.patterns.avgShotLengthSec <= 0
    || params.style.patterns.avgShotLengthSec > 60
    || !fin(params.style.patterns.cutsPerMinute)
    || params.style.patterns.cutsPerMinute < 0
    || params.style.patterns.cutsPerMinute > 600
    || !textGate(params.style.patterns.pacing, 40)
    || !textGate(params.style.patterns.captionStyle, 80)
    || typeof params.isDistilled !== 'boolean') {
    return block(['style corrupt/sensitive/credential URL — owner keeps phone creator, NaN pacing, credential sourceUrl']);
  }
  return pass({ card: styleCard(params.style as never, params.isDistilled) },
    ['n=1 — one reference video']);
}
export function strictApprovalAssets(params: unknown): StrictResult<{
  assets: ReturnType<typeof buildApprovalAssets>;
}> {
  if (!isRec(params) || !isRec(params.run) || !Array.isArray(params.run.scenes)
    || params.run.scenes.length > 100
    || !Array.isArray(params.materials) || params.materials.length > 500) {
    return block(['run/materials corrupt — licence sheet unmeasured']);
  }
  const mats = params.materials as Record<string, unknown>[];
  const ids = mats.map((m) => m.id);
  if (mats.some((m) => !isRec(m) || !cleanText(m.id, 120)
      || !textGate(m.title, 300) || !cleanText(m.licence, 300)
      || RESTRICTIVE.test(m.licence)
      || (m.creatorCredit !== undefined && m.creatorCredit !== null
        && !textGate(m.creatorCredit, 120))
      || credentialUrl(m.sourcePageUrl) || credentialUrl(m.mediaUrl)
      || (typeof m.sourcePageUrl === 'string' && sensitiveHit(m.sourcePageUrl)))
    || new Set(ids).size !== ids.length) {
    return block(['material dup id/restrictive licence/credential URL/sensitive — owner last-wins a dup NC twin, licenceUnknown:false, phone credit kept']);
  }
  const missing = (params.run.scenes as Record<string, unknown>[])
    .some((sc) => isRec(sc) && typeof sc.visualAssetId === 'string'
      && sc.visualAssetId && !ids.includes(sc.visualAssetId));
  if (missing) {
    return block(['scene references a missing material — owner silently omits it from the licence sheet']);
  }
  const music = params.run.musicTrack;
  if (music !== undefined && music !== null
    && (!isRec(music) || !cleanText(music.licence, 300)
      || RESTRICTIVE.test(music.licence) || !textGate(music.title, 300))) {
    return block(['music licence restrictive/corrupt — sheet would not flag it']);
  }
  return pass({ assets: buildApprovalAssets(
    params.run as never, params.materials as never) });
}
const SETUP_SECRETS: Record<string, string[]> = {
  groq: ['GROQ_API_KEY'],
  cloudflare: ['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID'],
  openrouter: ['OPENROUTER_API_KEY'],
  'gemini-tts': ['GEMINI_API_KEY'],
};
export function strictProviderSetupHint(p: unknown): StrictResult<{
  hint: NonNullable<ReturnType<typeof providerSetupHint>>;
}> {
  if (!isRec(p) || !cleanText(p.id, 60)
    || !PROVIDER_STATUSES.includes(p.status as string)
    || !(p.id in SETUP_SECRETS) || p.status === 'Working') {
    return block(['provider id/status unknown or already working — no setup hint invented']);
  }
  const hint = providerSetupHint(p as never);
  if (!hint
    || JSON.stringify(hint.secretNames) !== JSON.stringify(SETUP_SECRETS[p.id])) {
    return block(['setup hint differs from canonical — owner returns the shared mutable hint (caller pushed EVIL into secretNames)']);
  }
  return pass({ hint: { ...hint, secretNames: [...hint.secretNames] } });
}

// 6. guidedRecording — empty alignment withinTarget:true; negative
// trimmedSec cancels cut speech; no-marks assessment still
// withinTarget:true; NaN pause/durations plan; teleprompter manual
// NaN/Infinity throws; countdown NaN; retake NaN drift garbled;
// "false" micBlocked blocks; phone line read aloud.
function guidedPlanShape(plan: unknown): boolean {
  return isRec(plan) && Array.isArray(plan.segments)
    && plan.segments.length > 0 && plan.segments.length <= 100
    && fin(plan.totalTargetSec) && plan.totalTargetSec > 0
    && plan.segments.every((s) => isRec(s) && textGate(s.line, 500)
      && fin(s.targetDurationSec) && s.targetDurationSec > 0
      && fin(s.cueStartSec) && s.cueStartSec >= 0
      && fin(s.cueEndSec) && s.cueEndSec > s.cueStartSec
      && fin(s.pauseAfterSec) && s.pauseAfterSec >= 0);
}
export function strictGuidedPlan(params: unknown): StrictResult<{
  plan: ReturnType<typeof buildGuidedRecordingPlan>;
}> {
  if (!isRec(params) || !Array.isArray(params.lines)
    || params.lines.length === 0 || params.lines.length > 100
    || params.lines.some((l) => !textGate(l, 500))
    || (params.durationsSec !== undefined
      && (!Array.isArray(params.durationsSec)
        || params.durationsSec.length > 100
        || params.durationsSec.some((d) => !fin(d) || d <= 0 || d > 60)))
    || (params.pauseAfterSec !== undefined
      && (!fin(params.pauseAfterSec) || params.pauseAfterSec < 0
        || params.pauseAfterSec > 10))) {
    return block(['lines/durations/pause corrupt or sensitive — owner plans NaN cues and a phone line to read aloud, empty line kept']);
  }
  return pass({ plan: buildGuidedRecordingPlan(params as never) });
}
export function strictGuidedSegment(params: unknown): StrictResult<{ index: number }> {
  if (!isRec(params) || !guidedPlanShape(params.plan)
    || !fin(params.elapsedSec) || params.elapsedSec < 0
    || params.elapsedSec > 3600) {
    return block(['plan/elapsed corrupt — owner NaN elapsed lands on the last segment, empty plan index 0']);
  }
  return pass({ index: guidedSegmentAtElapsed(
    params.plan as never, params.elapsedSec) });
}
export function strictGuidedAlignment(scenes: unknown): StrictResult<{
  assessment: ReturnType<typeof assessGuidedTakeAlignment>;
}> {
  if (!Array.isArray(scenes) || scenes.length === 0 || scenes.length > 100
    || scenes.some((s) => !isRec(s) || !fin(s.driftSec)
      || Math.abs(s.driftSec) > 60
      || (s.trimmedSec !== undefined
        && (!fin(s.trimmedSec) || s.trimmedSec < 0 || s.trimmedSec > 60)))) {
    return block(['scenes empty/corrupt — owner empty alignment withinTarget:true and negative trimmedSec cancels cut speech']);
  }
  return pass({ assessment: assessGuidedTakeAlignment(scenes as never) });
}
export function strictGuidedCountdown(params: unknown): StrictResult<{
  state: ReturnType<typeof guidedCountdownState>;
}> {
  if (!isRec(params) || !fin(params.elapsedSincePressSec)
    || params.elapsedSincePressSec < 0 || params.elapsedSincePressSec > 3600
    || (params.countdownSec !== undefined
      && (!fin(params.countdownSec) || params.countdownSec < 0
        || params.countdownSec > 30))) {
    return block(['countdown corrupt — owner NaN countdown displays NaN']);
  }
  return pass({ state: guidedCountdownState(
    params.elapsedSincePressSec, params.countdownSec as number | undefined) });
}
export function strictTeleprompter(params: unknown): StrictResult<{
  state: ReturnType<typeof guidedTeleprompterState>;
}> {
  if (!isRec(params) || !guidedPlanShape(params.plan)
    || !fin(params.elapsedSec) || params.elapsedSec < 0
    || params.elapsedSec > 3600
    || (params.manualIndex !== undefined && params.manualIndex !== null
      && (!Number.isInteger(params.manualIndex)
        || (params.manualIndex as number) < 0
        || (params.manualIndex as number)
          >= (params.plan as Record<string, unknown[]>).segments.length))) {
    return block(['plan/elapsed/manualIndex corrupt — owner throws on manual NaN/Infinity']);
  }
  const state = tryOwner(() => guidedTeleprompterState(
    params.plan as never, params.elapsedSec as number,
    { manualIndex: params.manualIndex as number | null | undefined }));
  return state ? pass({ state }) : block(['teleprompter state failed — withheld']);
}
export function strictGuidedDrift(params: unknown): StrictResult<{
  estimate: ReturnType<typeof estimateGuidedDrift>;
}> {
  if (!isRec(params) || !guidedPlanShape(params.plan)
    || !fin(params.elapsedSec) || params.elapsedSec < 0
    || params.elapsedSec > 3600
    || (params.manualIndex !== undefined && params.manualIndex !== null
      && !Number.isInteger(params.manualIndex))
    || (params.lineStartMarksSec !== undefined
      && (!Array.isArray(params.lineStartMarksSec)
        || params.lineStartMarksSec.length > 100
        || params.lineStartMarksSec.some((m) => m !== null && m !== undefined
          && (!fin(m) || m < 0 || m > 3600))))) {
    return block(['plan/marks corrupt — owner reports 99997s drift from a garbage mark']);
  }
  const estimate = estimateGuidedDrift(params.plan as never, {
    elapsedSec: params.elapsedSec,
    manualIndex: params.manualIndex as number | null | undefined,
    lineStartMarksSec: params.lineStartMarksSec as never,
  });
  if (estimate.status === 'unknown') {
    return block(['drift unknown (no marks) — disclosed, never read as on-cue']);
  }
  return pass({ estimate });
}
export function strictGuidedRetake(params: unknown): StrictResult<{
  guidance: ReturnType<typeof guidedRetakeGuidance>;
}> {
  if (!isRec(params) || !Number.isInteger(params.currentIndex)
    || (params.currentIndex as number) < 0
    || !Number.isInteger(params.totalLines)
    || (params.totalLines as number) < 1 || (params.totalLines as number) > 100
    || (params.currentIndex as number) >= (params.totalLines as number)
    || !(params.currentDriftSec === null
      || (fin(params.currentDriftSec) && Math.abs(params.currentDriftSec) <= 60))) {
    return block(['index/lines/drift corrupt — owner NaN drift prints "Line NaN drifted NaNs" restart']);
  }
  if (params.currentDriftSec === null) {
    return block(['drift unmeasured — owner says keep-going "within target" with no measurement']);
  }
  return pass({ guidance: guidedRetakeGuidance(params as never) });
}
export function strictGuidedReadiness(params: unknown): StrictResult<{
  readiness: ReturnType<typeof guidedReadiness>;
}> {
  if (!isRec(params) || !Array.isArray(params.lines)
    || params.lines.length === 0 || params.lines.length > 100
    || params.lines.some((l) => !textGate(l, 500))
    || (params.durationsSec !== undefined
      && (!Array.isArray(params.durationsSec)
        || params.durationsSec.some((d) => !fin(d) || d <= 0 || d > 60)))
    || (params.micBlocked !== undefined && typeof params.micBlocked !== 'boolean')
    || (params.takeStale !== undefined && typeof params.takeStale !== 'boolean')) {
    return block(['lines/durations/flags corrupt or sensitive — owner "false" micBlocked blocks the sitting, phone line ready']);
  }
  const readiness = guidedReadiness(params as never);
  if (!readiness.ready) return block(readiness.blockers);
  return pass({ readiness }, readiness.warnings);
}
export function strictGuidedMarksAlignment(params: unknown): StrictResult<{
  assessment: ReturnType<typeof assessGuidedMarksAlignment>;
}> {
  if (!isRec(params) || !guidedPlanShape(params.plan)
    || !Array.isArray(params.lineStartMarksSec)
    || params.lineStartMarksSec.length > 100
    || params.lineStartMarksSec.some((m) => m !== null && m !== undefined
      && (!fin(m) || m < 0 || m > 3600))) {
    return block(['plan/marks corrupt — marks alignment unmeasured']);
  }
  const assessment = assessGuidedMarksAlignment(
    params.plan as never, params.lineStartMarksSec as never);
  const total = (params.plan as Record<string, unknown[]>).segments.length;
  if (assessment.markedLines === 0) {
    return block(['no line marks — owner still returns withinTarget:true']);
  }
  return pass({ assessment },
    assessment.markedLines < total
      ? [`only ${assessment.markedLines}/${total} lines marked — partial estimate`]
      : []);
}

// 7. goldenSet — GOLDEN_SET_CASES mutable (push a case, run it);
// forged agreement report 100% with arbitrary basis ("real labelled
// reels" + phone) and garbage category; scores 99 clamp to 10,
// NaN scores overall 1; throws on null. (Licence guard itself
// correctly blocks NC — kept.)
const GOLDEN_SNAPSHOT = JSON.stringify(GOLDEN_SET_CASES.map((c) => ({
  id: c.id, category: c.category, origin: c.origin,
  scores: c.scores, humanLabel: c.humanLabel,
})));
const goldenIntact = () => JSON.stringify(GOLDEN_SET_CASES.map((c) => ({
  id: c.id, category: c.category, origin: c.origin,
  scores: c.scores, humanLabel: c.humanLabel,
}))) === GOLDEN_SNAPSHOT;
export function strictRunGoldenSet(): StrictResult<{
  results: ReturnType<typeof runGoldenSet>;
}> {
  if (!goldenIntact()) {
    return block(['GOLDEN_SET_CASES differ from canonical — mutated fixture set never calibrates the critic']);
  }
  return pass({ results: runGoldenSet() },
    ['deterministic fixtures, not real labelled reels']);
}
export function strictEvaluateGoldenCase(golden: unknown): StrictResult<{
  result: ReturnType<typeof evaluateGoldenCase>;
}> {
  if (!goldenIntact()) return block(['golden set mutated — evaluation withheld']);
  if (!isRec(golden) || !cleanText(golden.id, 120)) {
    return block(['case corrupt — owner throws on null']);
  }
  const canonical = GOLDEN_SET_CASES.find((c) => c.id === golden.id);
  if (!canonical
    || JSON.stringify({ s: golden.scores, h: golden.humanLabel, c: golden.category })
      !== JSON.stringify({ s: canonical.scores, h: canonical.humanLabel, c: canonical.category })) {
    return block(['case not canonical — owner scores forged 99s clamped to 10 and NaN scores as overall 1']);
  }
  return pass({ result: evaluateGoldenCase(canonical) });
}
export function strictAgreementReport(params: unknown): StrictResult<{
  report: ReturnType<typeof buildAgreementReport>;
}> {
  if (!goldenIntact()) return block(['golden set mutated — agreement withheld']);
  if (!isRec(params) || !Array.isArray(params.results)
    || (params.basis !== undefined && !textGate(params.basis, 200))) {
    return block(['results/basis corrupt or sensitive — owner prints arbitrary basis with phone verbatim']);
  }
  const ids = (params.results as Record<string, unknown>[]).map((r) =>
    isRec(r) && isRec(r.case) ? r.case.id : null);
  const canonicalIds = GOLDEN_SET_CASES.map((c) => c.id);
  if (params.results.length !== canonicalIds.length
    || new Set(ids).size !== ids.length
    || ids.some((id) => !canonicalIds.includes(id as string))
    || (params.results as Record<string, unknown>[]).some((r) =>
      !isRec(r) || !isRec(r.case)
      || r.agreed !== (r.systemOutcome === r.case.humanLabel)
      || !['pass', 'check', 'blocked'].includes(r.systemOutcome as string))) {
    return block(['results not the full canonical set / agreed flag forged — owner reports 100% agreement on one forged pass->pass row']);
  }
  const basis = (params.basis as string | undefined)
    ?? 'deterministic golden-set fixtures (not real labelled reels)';
  if (!/fixture/i.test(basis)) {
    return block(['basis does not disclose fixtures — fixture agreement never sold as live agreement']);
  }
  return pass({ report: buildAgreementReport(params.results as never, basis) });
}

export const BATCH48_OWNER_FIXES: string[] = [
  '1. creatorVisualLane: registration must prove creator ownership — today any clip (external stock URL, NC twin at same mediaUrl) stamps Creator-Owned Original commercialAllowed:true, garbage lane = auto assigns licensed_stock NC material, garbage visualRole trusted, phone filename/handle kept.',
  '2. plainError: identifier/credential/path patterns must fall back — today phone/email/OTP/password/token/Windows-path sentence messages pass to clients verbatim and apiNotFoundBody echoes path+query.',
  '3. desktopFeatures: handover/analytics/hashtag/saved-reels sensitive + forged-score gates — today phone title/caption/#9876543210 exported, NC licence licenceUnknown:false, 99/10 meetsReleaseBar 94% retention, "yes" saved-reels phone/injection into prompt, NaN cost $0 / -500 INR / garbage verdict passRate 0%, KARAOKE_STYLES mutable, forged brand-kit fallback passes sanitize, crop NaN.',
  '4. qualityPipeline: ASS/loudnorm/segment validation + bounds — today phone caption burned, PlayResX newline injects Dialogue, measured_I=NaN filter, corrupt loudnorm fields default 0 / 9999 kept, reversed 999s black/freeze, NaN assessment warns [], focal 1e9 dims and Infinity shot-segments loop/OOM, cloudflare "false" = token present.',
  '5. studioUx: provider/approval/pacing honesty — today "not free" reads free, phone critique reasons echoed, 9999s/Infinity pacing + silent 3.5s default, "false" generate flags truthy, phone last-verified date, approval-assets dup-id NC last-wins + credential URL + missing asset omitted, setup hint shared-mutable, PROVIDER_GROUP_LABELS mutable, null throws.',
  '6. guidedRecording: alignment must be measured — today empty and no-marks assessments withinTarget:true, negative trimmedSec cancels cut speech, NaN plan/countdown, teleprompter manual NaN throws, retake NaN garbled, "false" micBlocked blocks, phone line planned.',
  '7. goldenSet: freeze cases + canonical-only evaluation/report — today GOLDEN_SET_CASES mutable, forged one-row agreement 100% with arbitrary basis, 99 scores clamp to 10 / NaN overall 1, null throws (licence guard correctly blocks NC — keep).',
];

// New quality options — NAMES ONLY (next batch builds planners).
export interface Batch48QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: QuotaLane[], licenceNote: string): Batch48QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH48_HUNT_QUALITY_SPECS: Batch48QualitySpec[] = [
  spec('receipt-tape-tear-reveal', 'hook/creator material',
    ['critique'], 'creator-owned receipt/printer footage; any stock licence verbatim, never cleared'),
  spec('garden-gate-latch-open', 'originality/sound-off',
    ['critique'], 'creator-owned gate footage; any stock licence verbatim, never cleared'),
  spec('photo-print-slide-out', 'retention/saveability',
    ['stt', 'critique'], 'creator-owned printer/photo footage; any stock licence verbatim, never cleared'),
  spec('fridge-door-seal-open', 'creator material/hook',
    ['critique'], 'creator-owned fridge/kitchen footage; any stock licence verbatim, never cleared'),
];
