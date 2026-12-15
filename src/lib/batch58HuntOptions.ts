// Batch 58 hunt — guards + new quality option names.
// Hunted fresh (not batches 53-57): specialists, uploadReel,
// reelTemplate, referenceReel, assetRegistry, captionGrammar,
// hookScore. Probes temp-dir only, fake numbers; no
// ledger/store/data, no provider/network calls.
// Guards only: owners NOT edited; BATCH58_OWNER_FIXES ranks
// source fixes. Dry, fail-closed, providerCalls 0, publishes
// false, licence verbatim, approval gate untouched.
// Options NAMES ONLY (batch59 builds them).
import {
  CAPTION_QC_OPTION_BOUNDS, LUT_PRESETS, SPECIALISTS, captionQc,
  hookHeuristic, lutFilter, specialistsFor,
} from './specialists';
import {
  UPLOAD_IMAGE_EXTS, UPLOAD_VIDEO_EXTS, buildUploadHook,
  transcriptForScenes, validateUploadMedia,
} from './uploadReel';
import {
  applyTemplate, deriveTemplateFromRun, sanitizeTemplate,
  serializeTemplate,
} from './reelTemplate';
import {
  VISUAL_RUNG_ORDER, buyerFigureTokens, extractReferenceStructure,
  licenceCapsCommercial,
} from './referenceReel';
import { buildAssetRegistry, toRegistryEntry } from './assetRegistry';
import {
  captionAlignment, detectObjectLabelCaption,
  selectCaptionGrammarWithProvenance,
} from './captionGrammar';
import {
  computeHookScore, first3HookOverlapSec, truncateHookCaptionOverlay,
} from './hookScore';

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
const tryOwner = <T>(fn: () => T): T | null => {
  try { return fn(); } catch { return null; }
};
const jsonGate = (v: unknown, max: number): string | null => {
  const text = tryOwner(() => JSON.stringify(v));
  return text && text.length <= max && !INVISIBLE.test(text)
    && !sensitiveHit(text) && !INJECTION.test(text)
    && !GUARANTEE.test(text) && !CLEARANCE.test(text) ? text : null;
};

// 1. specialists — WORST: captionQc passes a phone+guarantee
// cue clean, hookHeuristic scores a phone+guarantee hook
// 100/100 (no-hype full marks), SPECIALISTS/LUT_PRESETS/
// CAPTION_QC_OPTION_BOUNDS are mutable (flipping a status
// changes usableSpecialists).
const SPEC_SNAPSHOT = JSON.stringify(
  { SPECIALISTS, LUT_PRESETS, CAPTION_QC_OPTION_BOUNDS });
const specIntact = (): boolean => JSON.stringify(
  { SPECIALISTS, LUT_PRESETS, CAPTION_QC_OPTION_BOUNDS }) === SPEC_SNAPSHOT;
export function strictCaptionQc(params: unknown): StrictResult<{
  result: ReturnType<typeof captionQc>;
}> {
  if (!specIntact()) return block(['specialist tables mutated — caption QC withheld']);
  if (!isRec(params) || !Array.isArray(params.cues)
    || params.cues.length === 0 || params.cues.length > 200
    || params.cues.some((c) => !isRec(c) || !textGate(c.text, 500)
      || typeof c.startSec !== 'number' || !Number.isFinite(c.startSec)
      || typeof c.endSec !== 'number' || !Number.isFinite(c.endSec))) {
    return block(['caption cues corrupt/sensitive/guarantee — owner QC passes a phone+guarantee cue clean']);
  }
  const result = tryOwner(() => captionQc(params.cues as never));
  if (!result) return block(['caption QC failed — unmeasured']);
  return pass({ result }, result.passed ? [] : ['caption QC errors — not publishable']);
}
export function strictHookHeuristic(params: unknown): StrictResult<{
  result: ReturnType<typeof hookHeuristic>;
}> {
  if (!isRec(params) || !textGate(params.hook, 300)
    || (params.topic !== undefined && !textGate(params.topic, 200))) {
    return block(['hook/topic corrupt/sensitive/guarantee — owner scores a phone+guarantee hook 100/100']);
  }
  const result = tryOwner(() => hookHeuristic(
    params.hook as string, params.topic as string | undefined));
  if (!result) return block(['hook heuristic failed — unmeasured']);
  return pass({ result }, ['labelled heuristic only — not an engagement prediction']);
}
export function strictSpecialistsFor(params: unknown): StrictResult<{
  result: ReturnType<typeof specialistsFor>;
}> {
  if (!specIntact()) return block(['specialist registry mutated — lookup withheld']);
  if (!isRec(params) || !textGate(params.purpose, 80)) {
    return block(['specialist purpose corrupt/sensitive — withheld']);
  }
  const result = tryOwner(() => specialistsFor(params.purpose as string));
  if (!result) return block(['specialist lookup failed — unmeasured']);
  return pass({ result },
    result.some((s) => s.status === 'excluded')
      ? ['includes excluded licence traps — never bundle'] : []);
}
export function strictLutFilter(params: unknown): StrictResult<{
  result: ReturnType<typeof lutFilter>;
}> {
  if (!specIntact()) return block(['LUT presets mutated — filter withheld']);
  if (!isRec(params) || typeof params.presetId !== 'string'
    || !LUT_PRESETS.some((p) => p.id === params.presetId)
    || (params.cubePath !== undefined && params.cubePath !== null
      && (typeof params.cubePath !== 'string'
        || !/^[A-Za-z0-9][A-Za-z0-9._/-]{0,199}\.cube$/.test(params.cubePath)
        || params.cubePath.includes('..') || sensitiveHit(params.cubePath)))) {
    return block(['LUT preset/path corrupt — withheld']);
  }
  const result = tryOwner(() => lutFilter(
    params.presetId as string, params.cubePath as string | null | undefined));
  if (!result || sensitiveHit(result.filter)) {
    return block(['LUT filter failed/sensitive — withheld']);
  }
  return pass({ result }, result.blocked ? ['LUT blocked by owner'] : []);
}

// 2. uploadReel — buildUploadHook embeds a phone+guarantee+
// injection topic in the generated hook itself, a phone
// filename validates ok, transcript lines relay phone+
// guarantee verbatim, UPLOAD_*_EXTS are mutable.
const EXT_SNAPSHOT = JSON.stringify({ UPLOAD_VIDEO_EXTS, UPLOAD_IMAGE_EXTS });
const extIntact = (): boolean =>
  JSON.stringify({ UPLOAD_VIDEO_EXTS, UPLOAD_IMAGE_EXTS }) === EXT_SNAPSHOT;
export function strictBuildUploadHook(params: unknown): StrictResult<{
  hook: string;
}> {
  if (!isRec(params) || !textGate(params.topic, 200)) {
    return block(['upload topic corrupt/sensitive/guarantee/injection — owner embeds it in the generated hook']);
  }
  const hook = tryOwner(() => buildUploadHook(params.topic as string));
  if (!hook || sensitiveHit(hook) || GUARANTEE.test(hook)) {
    return block(['upload hook failed/sensitive — withheld']);
  }
  return pass({ hook }, ['template hook only — human approval required']);
}
export function strictValidateUploadMedia(params: unknown): StrictResult<{
  result: ReturnType<typeof validateUploadMedia>;
}> {
  if (!extIntact()) return block(['upload extension tables mutated — validation withheld']);
  if (!isRec(params) || !textGate(params.filename, 200)
    || typeof params.mimeType !== 'string'
    || !/^[a-z]+\/[a-z0-9.+-]+$/i.test(params.mimeType)
    || typeof params.sizeBytes !== 'number'
    || !Number.isInteger(params.sizeBytes) || params.sizeBytes <= 0) {
    return block(['upload media corrupt/sensitive filename — owner validates a phone filename ok']);
  }
  const result = tryOwner(() => validateUploadMedia(params as never));
  if (!result) return block(['upload validation failed — unmeasured']);
  return pass({ result }, result.ok ? [] : ['upload rejected by owner']);
}
export function strictTranscriptForScenes(params: unknown): StrictResult<{
  lines: string[];
}> {
  if (!isRec(params) || !Array.isArray(params.transcript)
    || params.transcript.length > 200
    || params.transcript.some((l) => !textGate(
      isRec(l) ? l.text : l, 1000))
    || !Array.isArray(params.segments) || params.segments.length === 0
    || params.segments.length > 200
    || params.segments.some((s) => !isRec(s)
      || typeof s.startSec !== 'number' || !Number.isFinite(s.startSec)
      || typeof s.endSec !== 'number' || !Number.isFinite(s.endSec)
      || s.endSec <= s.startSec)) {
    return block(['transcript/segments corrupt/sensitive/guarantee — owner relays phone+guarantee lines verbatim']);
  }
  const lines = tryOwner(() => transcriptForScenes(
    params.transcript as never, params.segments as never));
  if (!lines || lines.some((l) => sensitiveHit(l) || GUARANTEE.test(l))) {
    return block(['transcript mapping failed/sensitive — withheld']);
  }
  return pass({ lines });
}

// 3. reelTemplate — deriveTemplateFromRun returns ok:true
// with a phone id/name/niche/sourceRunId, applyTemplate
// splices a phone+guarantee topic into shot instructions,
// serializeTemplate exports a forged phone template verbatim,
// templateStructureHash/applyTemplate throw on null.
export function strictDeriveTemplateFromRun(params: unknown): StrictResult<{
  result: ReturnType<typeof deriveTemplateFromRun>;
}> {
  const run = isRec(params) ? params.run : null;
  const opts = isRec(params) ? params.opts : null;
  if (!isRec(run) || !isRec(opts)
    || !textGate(run.id, 100) || !textGate(run.title, 300)
    || !textGate(run.hook, 300) || !textGate(opts.name, 200)
    || !textGate(opts.niche, 100) || !textGate(opts.format, 60)
    || !Array.isArray(run.scenes) || run.scenes.length === 0
    || run.scenes.length > 40
    || run.scenes.some((s) => !isRec(s)
      || (s.voiceoverLine !== undefined && s.voiceoverLine !== ''
        && !textGate(s.voiceoverLine, 1000))
      || (s.onScreenCaption !== undefined && s.onScreenCaption !== ''
        && !textGate(s.onScreenCaption, 500)))) {
    return block(['template source corrupt/sensitive/guarantee — owner derives ok:true with phone id/name/niche']);
  }
  const result = tryOwner(() => deriveTemplateFromRun(
    run as never, opts as never));
  if (!result || !jsonGate(result, 200_000)) {
    return block(['template derive failed/sensitive — withheld']);
  }
  return pass({ result }, result.ok ? [] : ['derive rejected by owner']);
}
export function strictSerializeTemplate(params: unknown): StrictResult<{
  json: string;
}> {
  if (!isRec(params) || !isRec(params.template)
    || !jsonGate(params.template, 200_000)) {
    return block(['template corrupt/sensitive/guarantee/clearance — owner serializes a forged phone template verbatim']);
  }
  const checked = tryOwner(() => sanitizeTemplate(
    JSON.stringify(params.template)));
  if (!checked?.ok) return block(['template fails owner sanitize — export withheld']);
  const json = tryOwner(() => serializeTemplate(params.template as never));
  if (!json || sensitiveHit(json) || GUARANTEE.test(json)
    || CLEARANCE.test(json)) {
    return block(['template serialize failed/sensitive — withheld']);
  }
  return pass({ json }, ['structure only — no licence transfers']);
}
export function strictSanitizeTemplate(params: unknown): StrictResult<{
  result: ReturnType<typeof sanitizeTemplate>;
}> {
  if (!isRec(params) || typeof params.json !== 'string'
    || params.json.length > 200_000 || INVISIBLE.test(params.json)
    || sensitiveHit(params.json) || GUARANTEE.test(params.json)
    || INJECTION.test(params.json) || CLEARANCE.test(params.json)) {
    return block(['template JSON corrupt/sensitive/guarantee/clearance — withheld']);
  }
  const result = tryOwner(() => sanitizeTemplate(params.json as string));
  if (!result) return block(['template sanitize failed — unmeasured']);
  return pass({ result }, result.ok ? [] : ['template rejected by owner']);
}
export function strictApplyTemplate(params: unknown): StrictResult<{
  result: ReturnType<typeof applyTemplate>;
}> {
  const input = isRec(params) ? params.input : null;
  if (!isRec(params) || !isRec(params.template)
    || !jsonGate(params.template, 200_000) || !isRec(input)
    || !textGate(input.topic, 200)
    || (input.buyerDetail !== undefined && input.buyerDetail !== ''
      && !textGate(input.buyerDetail, 600))) {
    return block(['template/apply inputs corrupt/sensitive/guarantee — owner splices phone topic into shot instructions and throws on null template']);
  }
  const checked = tryOwner(() => sanitizeTemplate(
    JSON.stringify(params.template)));
  if (!checked?.ok) return block(['template fails owner sanitize — apply withheld']);
  const result = tryOwner(() => applyTemplate(
    params.template as never, input as never));
  if (!result || !jsonGate(result, 200_000)) {
    return block(['template apply failed/sensitive — withheld']);
  }
  return pass({ result },
    ['approval gate pending — autoPublish false']);
}

// 4. referenceReel — clearance prose reads licenceCaps
// Commercial:false (no cap), a phone title echoes in the
// extracted structure, buyerFigureTokens returns the phone
// as a buyer figure, VISUAL_RUNG_ORDER is mutable.
const RUNG_SNAPSHOT = [...VISUAL_RUNG_ORDER].join('\n');
export function strictLicenceCapsCommercial(params: unknown): StrictResult<{
  caps: boolean;
}> {
  if (!isRec(params) || !textGate(params.licence, 200)) {
    return block(['licence corrupt/sensitive/guarantee/clearance prose — owner reads clearance prose as no commercial cap']);
  }
  const caps = tryOwner(() => licenceCapsCommercial(params.licence as string));
  if (caps === null) return block(['licence cap read failed — unmeasured']);
  return pass({ caps },
    caps ? ['commercial use capped — licence verbatim, never cleared'] : []);
}
export function strictBuyerFigureTokens(params: unknown): StrictResult<{
  tokens: string[];
}> {
  if (!isRec(params) || !textGate(params.detail, 600)) {
    return block(['buyer detail corrupt/sensitive — owner returns the phone itself as a buyer figure token']);
  }
  const tokens = tryOwner(() => buyerFigureTokens(params.detail as string));
  if (!tokens || tokens.some((t) => sensitiveHit(t))) {
    return block(['figure tokens failed/sensitive — withheld']);
  }
  return pass({ tokens }, ['buyer figures only — nothing invented']);
}
export function strictExtractReferenceStructure(params: unknown): StrictResult<{
  result: ReturnType<typeof extractReferenceStructure>;
}> {
  if ([...VISUAL_RUNG_ORDER].join('\n') !== RUNG_SNAPSHOT) {
    return block(['visual rung order mutated — extraction withheld']);
  }
  const input = isRec(params) ? params.input : null;
  if (!isRec(input)
    || (input.title !== undefined && !textGate(input.title, 300))
    || (input.creatorHandle !== undefined
      && !textGate(input.creatorHandle, 100))
    || !Array.isArray(input.scenes) || input.scenes.length === 0
    || input.scenes.length > 200
    || input.scenes.some((s) => !isRec(s)
      || (s.captionText !== undefined && s.captionText !== ''
        && !textGate(s.captionText, 500))
      || (s.voiceoverLine !== undefined && s.voiceoverLine !== ''
        && !textGate(s.voiceoverLine, 1000)))) {
    return block(['reference input corrupt/sensitive/guarantee — owner echoes a phone title in the structure']);
  }
  const result = tryOwner(() => extractReferenceStructure(input as never));
  if (!result || !jsonGate(result, 200_000)) {
    return block(['reference extraction failed/sensitive — withheld']);
  }
  return pass({ result }, ['structure only — no licence or footage rights']);
}

// 5. assetRegistry — a phone id/title + clearance-prose
// licence registers with flags:[] and the clearance text
// verbatim (commercialAllowed false, but nothing flags it).
const assetGate = (a: unknown): boolean => isRec(a)
  && (a.id === undefined || textGate(a.id, 100))
  && (a.title === undefined || textGate(a.title, 300))
  && (a.licence === undefined || textGate(a.licence, 200))
  && (a.creatorCredit === undefined || textGate(a.creatorCredit, 200))
  && (a.sourcePageUrl === undefined || textGate(a.sourcePageUrl, 500));
export function strictToRegistryEntry(params: unknown): StrictResult<{
  result: ReturnType<typeof toRegistryEntry>;
}> {
  if (!isRec(params) || !assetGate(params.asset)) {
    return block(['asset corrupt/sensitive/guarantee/clearance — owner registers phone id/title + clearance licence with flags:[]']);
  }
  const result = tryOwner(() => toRegistryEntry(params.asset as never));
  if (!result || !jsonGate(result, 50_000)) {
    return block(['registry entry failed/sensitive — withheld']);
  }
  return pass({ result },
    result.commercialAllowed ? [] : ['commercial use not allowed — licence verbatim']);
}
export function strictBuildAssetRegistry(params: unknown): StrictResult<{
  result: ReturnType<typeof buildAssetRegistry>;
}> {
  if (!isRec(params) || !Array.isArray(params.assets)
    || params.assets.length > 500 || !params.assets.every(assetGate)) {
    return block(['asset list corrupt/sensitive/clearance — registry withheld']);
  }
  const result = tryOwner(() => buildAssetRegistry(params.assets as never));
  if (!result || !jsonGate(result, 500_000)) {
    return block(['asset registry failed/sensitive — withheld']);
  }
  return pass({ result },
    result.unmeasured ? ['registry unmeasured — no assets'] : []);
}

// 6. captionGrammar — captionAlignment matches a phone token
// score 1 with the phone in matchedTokens, object-label
// reason quotes the phone; grammar selection itself is
// hardened (frozen grammars, sensitive audit blocks).
export function strictCaptionAlignment(params: unknown): StrictResult<{
  result: ReturnType<typeof captionAlignment>;
}> {
  if (!isRec(params) || !textGate(params.caption, 500)
    || !textGate(params.voiceoverLine, 1000)) {
    return block(['caption/voice corrupt/sensitive/guarantee — owner aligns a phone token at score 1 and echoes it']);
  }
  const result = tryOwner(() => captionAlignment(
    params.caption as string, params.voiceoverLine as string));
  if (!result || result.matchedTokens.some((t) => sensitiveHit(t))) {
    return block(['caption alignment failed/sensitive — withheld']);
  }
  return pass({ result });
}
export function strictDetectObjectLabelCaption(params: unknown): StrictResult<{
  result: ReturnType<typeof detectObjectLabelCaption>;
}> {
  if (!isRec(params) || !textGate(params.caption, 500)
    || !textGate(params.voiceoverLine, 1000)
    || (params.visualDescription !== undefined
      && !textGate(params.visualDescription, 500))) {
    return block(['caption/visual corrupt/sensitive — owner reason quotes the phone token verbatim']);
  }
  const result = tryOwner(() => detectObjectLabelCaption(params as never));
  if (!result || sensitiveHit(result.reason ?? '')) {
    return block(['object-label read failed/sensitive — withheld']);
  }
  return pass({ result });
}
export function strictSelectCaptionGrammar(params: unknown): StrictResult<{
  result: ReturnType<typeof selectCaptionGrammarWithProvenance>;
}> {
  if (!isRec(params)
    || (params.niche !== undefined && !textGate(params.niche, 100))
    || (params.format !== undefined && !textGate(params.format, 100))) {
    return block(['grammar signals corrupt/sensitive/injection — withheld']);
  }
  const result = tryOwner(() => selectCaptionGrammarWithProvenance(
    params as never));
  if (!result || sensitiveHit(result.disclosure)) {
    return block(['grammar selection failed/sensitive — withheld']);
  }
  return pass({ result },
    result.confidence === 'default_fallback'
      ? ['default grammar — no content signal matched'] : []);
}

// 7. hookScore — mostly hardened (sensitive hook scores 0
// withheld, thumbnail blueprint empty), but a guarantee hook
// truncates into a caption overlay verbatim.
export function strictTruncateHookCaptionOverlay(params: unknown): StrictResult<{
  overlay: string;
}> {
  if (!isRec(params) || !textGate(params.hookText, 300)
    || (params.maxWords !== undefined
      && (!Number.isInteger(params.maxWords)
        || (params.maxWords as number) < 1
        || (params.maxWords as number) > 20))) {
    return block(['hook overlay corrupt/sensitive/guarantee — owner truncates a guarantee hook into the overlay verbatim']);
  }
  const overlay = tryOwner(() => truncateHookCaptionOverlay(
    params.hookText as string, params.maxWords as number | undefined));
  if (overlay === null || sensitiveHit(overlay) || GUARANTEE.test(overlay)) {
    return block(['hook overlay failed/sensitive — withheld']);
  }
  return pass({ overlay });
}
const sceneTextGate = (s: unknown): boolean => isRec(s)
  && typeof s.durationSec === 'number' && Number.isFinite(s.durationSec)
  && s.durationSec > 0 && s.durationSec <= 600
  && (s.voiceoverLine === undefined || s.voiceoverLine === ''
    || textGate(s.voiceoverLine, 1000))
  && (s.onScreenCaption === undefined || s.onScreenCaption === ''
    || textGate(s.onScreenCaption, 500));
export function strictFirst3HookOverlapSec(params: unknown): StrictResult<{
  overlapSec: number;
}> {
  if (!isRec(params) || !textGate(params.hook, 300)
    || !Array.isArray(params.scenes) || params.scenes.length > 100
    || !params.scenes.every(sceneTextGate)) {
    return block(['hook/scenes corrupt/sensitive/guarantee — overlap withheld']);
  }
  const overlapSec = tryOwner(() => first3HookOverlapSec(
    params.hook as string, params.scenes as never));
  if (overlapSec === null || !Number.isFinite(overlapSec)) {
    return block(['hook overlap failed — unmeasured']);
  }
  return pass({ overlapSec });
}
export function strictComputeHookScore(params: unknown): StrictResult<{
  result: ReturnType<typeof computeHookScore>;
}> {
  if (!isRec(params) || !textGate(params.hook, 300)
    || !Array.isArray(params.scenes) || params.scenes.length > 100
    || !params.scenes.every(sceneTextGate)) {
    return block(['hook score inputs corrupt/sensitive/guarantee — withheld']);
  }
  const result = tryOwner(() => computeHookScore(params as never));
  if (!result || !jsonGate(result, 100_000)) {
    return block(['hook score failed/sensitive — withheld']);
  }
  return pass({ result }, ['hook score only — approval gate on']);
}

export const BATCH58_OWNER_FIXES: string[] = [
  '1. specialists: captionQc must flag sensitive/guarantee cue text (phone+guarantee cue passes clean today), hookHeuristic must not score a phone+guarantee hook 100/100, freeze SPECIALISTS/LUT_PRESETS/CAPTION_QC_OPTION_BOUNDS (status flip changes usableSpecialists today).',
  '2. uploadReel: buildUploadHook must withhold sensitive/guarantee/injection topics (phone lands in the generated hook today), validateUploadMedia must reject sensitive filenames, transcriptForScenes must screen lines, freeze UPLOAD_VIDEO_EXTS/UPLOAD_IMAGE_EXTS.',
  '3. reelTemplate: deriveTemplateFromRun must reject sensitive/guarantee id/title/hook/name/niche (ok:true with phone template today), applyTemplate must screen topic/buyerDetail before shot instructions, serializeTemplate must not export forged sensitive templates, null template must not throw.',
  '4. referenceReel: clearance prose must cap commercial use in licenceCapsCommercial (reads no-cap today), extractReferenceStructure must withhold sensitive title/handle, buyerFigureTokens must never return a phone as a figure, freeze VISUAL_RUNG_ORDER.',
  '5. assetRegistry: phone id/title and clearance-prose licence must flag/withhold in toRegistryEntry (flags:[] with clearance text verbatim today), even though commercialAllowed stays false.',
  '6. captionGrammar: captionAlignment/detectObjectLabelCaption must withhold sensitive tokens instead of echoing the phone in matchedTokens/reason at score 1.',
  '7. hookScore: truncateHookCaptionOverlay must withhold guarantee hooks like sensitive ones (guarantee overlay verbatim today); the rest of the module already fails closed.',
];

export type Batch58QuotaLane = 'critique' | 'stt';
export interface Batch58QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch58QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch58QuotaLane[], licenceNote: string): Batch58QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH58_HUNT_QUALITY_SPECS: Batch58QualitySpec[] = [
  spec('elevator-door-part-reveal', 'hook/sound-off',
    ['critique'], 'creator-owned elevator footage; any stock licence verbatim, never cleared'),
  spec('escalator-step-emerge-reveal', 'retention/creator material',
    ['stt', 'critique'], 'creator-owned escalator footage; any stock licence verbatim, never cleared'),
  spec('velcro-strap-peel-apart-reveal', 'originality/saveability',
    ['critique'], 'creator-owned strap footage; any stock licence verbatim, never cleared'),
  spec('drawbridge-chain-lift-reveal', 'hook/creator material',
    ['critique'], 'creator-owned drawbridge footage; any stock licence verbatim, never cleared'),
];
