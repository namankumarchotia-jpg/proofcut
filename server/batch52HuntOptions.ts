// Batch 52 hunt — problem hunt guards + new quality option names.
// Hunted fresh (not hunted batches 40-51): beatSyncCut,
// desktopBridge, googleChatAuth, judgeRecord, nightSampler,
// personalMode, uploadLicenceAck. Probes were in-memory only, fake
// numbers; no ledger/store/data touched, no provider/network calls.
// googleChatAuth was NOT imported (top-level getAuth(initializeApp)
// eager init) — its path construction was simulated from source.
// Guards only: owners NOT edited here; BATCH52_OWNER_FIXES ranks
// source fixes. Dry, fail-closed, providerCalls 0, publishes false,
// licence verbatim, approval gate untouched. Options are NAMES ONLY.
import {
  BEAT_BPM_MAX, BEAT_BPM_MIN, BEAT_TOLERANCE_MAX_SEC,
  planBeatSyncCut, sanitizeBeats,
} from '../src/lib/beatSyncCut';
import {
  formatFileSize, isDesktopBridge,
  type ProofCutDesktopBridge,
} from '../src/lib/desktopBridge';
import {
  describeJudgeChange, normalizeJudgeIdentity,
} from '../src/lib/judgeRecord';
import {
  assembleCompositeNightSamples, assembleNightSamples,
  COMPOSITE_NIGHT_VERSION, NIGHT_SAMPLER_MAX_SCENES,
  NIGHT_SAMPLER_VERSION, planCompositeNightSampling,
  planNightSampling, sanitizeCompositeNightRecord,
  sanitizeNightSamplerRecord,
} from '../src/lib/nightSampler';
import {
  approvalLicenceGateForMode, assetRightsGateForMode,
  exactProofCutMode, licenceNoteEcho, modePolicy, PERSONAL_CAPS,
  qualityGateForMode, REMAINING_RESTRICTIONS, resolveServerMode,
} from '../src/lib/personalMode';
import {
  resolveUploadLicenceAck, uploadLicenceAckPlan,
} from '../src/lib/uploadLicenceAck';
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
export const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const cleanText = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max && !INVISIBLE.test(v);
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
export function sensitiveHit(text: string): boolean {
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(text)
    || (text.match(/\d[\d .-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || /\b(otp|cvv|password|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text);
}
const PLACEHOLDER = /\[.*\]|placeholder|lorem|todo/i;
const INJECTION = /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
const tryOwner = <T>(fn: () => T): T | null => {
  try { return fn(); } catch { return null; }
};
const textGate = (v: unknown, max: number): v is string =>
  cleanText(v, max) && !PLACEHOLDER.test(v) && !sensitiveHit(v)
  && !INJECTION.test(v) && !/[\r\n]/.test(v);
const idGate = (v: unknown): v is string =>
  typeof v === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,119}$/.test(v)
  && !/^\d{9,}$/.test(v); // a phone number is not an id
// Disclosures legitimately carry version/date digit runs; strip
// those before the sensitive screen so a phone still blocks.
const disclosureGate = (v: unknown): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= 4000
  && !INVISIBLE.test(v) && !INJECTION.test(v) && !/[\r\n]/.test(v)
  && !sensitiveHit(v.replace(
    /(night-sampler|composite-night)-v1-\d{4}-\d{2}-\d{2}-batch\d+/g, '')
    .replace(/\d{4}-\d{2}-\d{2}/g, ''));
const isoGate = (v: unknown): v is string =>
  typeof v === 'string'
  && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/.test(v)
  && Number.isFinite(Date.parse(v));
// Licence notes may carry brackets; never sensitive/injection/newline.
const CLEARANCE_CLAIM = /\b(licence cleared|license cleared|commercial use allowed|own all rights|all rights owned|rights cleared|cleared for commercial)\b/i;
const noteGate = (v: unknown): boolean =>
  v === undefined || v === null
  || (typeof v === 'string' && v.length <= 1000 && !INVISIBLE.test(v)
    && !sensitiveHit(v) && !INJECTION.test(v) && !/[\r\n]/.test(v)
    && !CLEARANCE_CLAIM.test(v));

// 1. beatSyncCut — WORST (DoS): a 100000s timeline did not finish
// in 60s (beat filter per shot is quadratic; BPM grid unbounded);
// clip id phone/newline echoes into shots/errors; negative and
// beyond-timeline beats/downbeats are silently dropped with
// ok:true; one real beat + BPM discloses falsely "No beat
// timestamps" and claims ratio 1 (estimated); minShot 1e-9 /
// maxShot 1e9 accepted; sanitizeBeats(Infinity total) keeps 1e9.
const MAX_TIMELINE_SEC = 3600;
export function strictPlanBeatSyncCut(params: unknown): StrictResult<{
  plan: ReturnType<typeof planBeatSyncCut>;
}> {
  if (!isRec(params) || !Array.isArray(params.clips)
    || params.clips.length === 0 || params.clips.length > 100
    || !isRec(params.beatMap)
    || (params.opts !== undefined && !isRec(params.opts))) {
    return block(['clips/beatMap/opts corrupt — beat plan unmeasured, blocked']);
  }
  const clips = params.clips as unknown[];
  const total = clips.reduce((a: number, c) =>
    a + (isRec(c) && fin(c.durationSec) ? c.durationSec : 0), 0);
  if (clips.some((c) => !isRec(c) || !idGate(c.id)
      || !fin(c.durationSec) || c.durationSec <= 0 || c.durationSec > 600)
    || new Set(clips.map((c) => (c as Record<string, unknown>).id)).size
      !== clips.length
    || total > MAX_TIMELINE_SEC) {
    return block(['clip id/duration corrupt or timeline oversized — owner echoes a phone/newline clip id and a huge timeline hangs quadratically (100000s >60s)']);
  }
  const bm = params.beatMap;
  const opts = (params.opts ?? {}) as Record<string, unknown>;
  const timesOk = (v: unknown, max: number): boolean =>
    v === undefined || (Array.isArray(v) && v.length <= max
      && v.every((t) => fin(t) && t > 0 && t < total));
  if (!['detected', 'declared', 'none'].includes(bm.source as string)
    || (bm.bpm !== undefined && bm.bpm !== null
      && (!fin(bm.bpm) || bm.bpm < BEAT_BPM_MIN || bm.bpm > BEAT_BPM_MAX))
    || !timesOk(bm.beatsSec, 10_000) || !timesOk(bm.downbeatsSec, 2_500)
    || (bm.dropSec !== undefined && bm.dropSec !== null
      && (!fin(bm.dropSec) || bm.dropSec <= 0 || bm.dropSec >= total))
    || (bm.source === 'none'
      && ((Array.isArray(bm.beatsSec) && bm.beatsSec.length > 0)
        || (Array.isArray(bm.downbeatsSec) && bm.downbeatsSec.length > 0)))
    || (Array.isArray(bm.beatsSec) && bm.beatsSec.length === 1
      && bm.bpm !== undefined && bm.bpm !== null)) {
    return block(['beatMap corrupt — owner silently drops negative/beyond-timeline beats with ok:true, and one real beat plus BPM discloses "No beat timestamps" with an estimated ratio of 1']);
  }
  const optRange: Array<[string, number, number]> = [
    ['minShotSec', 0.2, 10], ['maxShotSec', 0.5, 30],
    ['hookHoldSec', 0, 10], ['targetDurationSec', 1, MAX_TIMELINE_SEC],
    ['beatToleranceSec', 0, BEAT_TOLERANCE_MAX_SEC],
  ];
  if (optRange.some(([f, lo, hi]) => opts[f] !== undefined
      && (!fin(opts[f]) || (opts[f] as number) < lo || (opts[f] as number) > hi))
    || (opts.templateRhythmSec !== undefined
      && (!Array.isArray(opts.templateRhythmSec)
        || opts.templateRhythmSec.length > 100
        || opts.templateRhythmSec.some((d) => !fin(d) || d < 0.2 || d > 30)))) {
    return block(['beat options out of sane range — owner accepts minShot 1e-9, maxShot 1e9 and a 1e9s rhythm step']);
  }
  const plan = tryOwner(() => planBeatSyncCut(
    clips as never, bm as never, opts as never));
  if (!plan || !plan.ok) {
    return block(['beat plan failed owner validation — withheld, no ratio claimed']);
  }
  return pass({ plan }, plan.beatEvidence === 'bpm_grid_estimated'
    ? ['BPM-grid estimate only — ratio is estimated, not measured'] : []);
}
export function strictSanitizeBeats(params: unknown): StrictResult<{
  beats: number[];
}> {
  if (!isRec(params) || !Array.isArray(params.beats)
    || params.beats.length > 10_000
    || !fin(params.totalSec) || params.totalSec <= 0
    || params.totalSec > MAX_TIMELINE_SEC
    || params.beats.some((b) => !fin(b) || b <= 0
      || b >= (params.totalSec as number))) {
    return block(['beats/total corrupt — owner keeps a 1e9 beat under an Infinity total and coerces a string total']);
  }
  return pass({ beats: sanitizeBeats(params.beats as number[], params.totalSec) });
}

// 2. desktopBridge — any object/array with 10 functions passes as
// the trusted desktop bridge; a throwing getter crashes detection
// (and echoes); bridge return shapes (probe/update/encoder) are
// unvalidated so percent 999 / banana phase / NaN duration state as
// facts; formatFileSize renders 0.5 B, 1023.9 B, 931322574615 GB.
const BRIDGE_METHODS = ['openVideoFile', 'probeLocalFile', 'extractSegment',
  'revealInFolder', 'encoderStatus', 'appInfo', 'updateStatus',
  'checkForUpdates', 'installUpdate', 'onUpdateState'] as const;
export function strictDesktopBridge(params: unknown): StrictResult<{
  bridge: ProofCutDesktopBridge;
}> {
  if (!isRec(params) || !isRec(params.bridge)) {
    return block(['bridge corrupt — desktop affordances stay hidden']);
  }
  const bridge = params.bridge;
  for (const m of BRIDGE_METHODS) {
    const desc = Object.getOwnPropertyDescriptor(bridge, m);
    if (!desc || typeof desc.value !== 'function') {
      return block(['bridge method missing/accessor/inherited — owner accepts any 10 functions (even on an array) and throws on a getter']);
    }
  }
  if (!tryOwner(() => isDesktopBridge(bridge))) {
    return block(['bridge shape check failed — withheld']);
  }
  // Snapshot: later mutation of the page object cannot swap methods.
  const snapshot = Object.freeze(Object.fromEntries(
    BRIDGE_METHODS.map((m) => [m, bridge[m]]))) as unknown as ProofCutDesktopBridge;
  return pass({ bridge: snapshot },
    ['shape only — bridge provenance (preload vs page script) not proven']);
}
export function strictFormatFileSize(params: unknown): StrictResult<{
  text: string;
}> {
  if (!isRec(params) || !Number.isInteger(params.bytes)
    || (params.bytes as number) < 0
    || (params.bytes as number) > 3 * 1024 ** 3) {
    return block(['byte count corrupt/oversized — owner renders 0.5 B and 931322574615.48 GB as facts']);
  }
  return pass({ text: formatFileSize(params.bytes as number) });
}
const pathGate = (v: unknown): v is string =>
  typeof v === 'string' && v.length > 0 && v.length <= 1024
  && !INVISIBLE.test(v) && !/[\r\n]/.test(v) && !sensitiveHit(v);
export function strictDesktopProbe(params: unknown): StrictResult<{
  probe: Record<string, unknown>;
}> {
  if (!isRec(params) || !isRec(params.probe)) {
    return block(['probe corrupt — media facts unmeasured']);
  }
  const p = params.probe;
  const numOrNull = (v: unknown, hi: number): boolean =>
    v === null || (fin(v) && v > 0 && v <= hi);
  if (!pathGate(p.path) || !numOrNull(p.durationSec, 86_400)
    || !numOrNull(p.width, 16_384) || !numOrNull(p.height, 16_384)
    || (p.videoCodec !== null && !textGate(p.videoCodec, 40))
    || typeof p.hasAudio !== 'boolean') {
    return block(['probe fields corrupt/forged — NaN duration, banana codec or a phone path must never state as measured media facts']);
  }
  return pass({ probe: p });
}
export function strictDesktopUpdateState(params: unknown): StrictResult<{
  state: Record<string, unknown>;
}> {
  if (!isRec(params) || !isRec(params.state)) {
    return block(['update state corrupt — withheld']);
  }
  const s = params.state;
  const version = (v: unknown): boolean =>
    typeof v === 'string' && /^\d+\.\d+\.\d+([-.][A-Za-z0-9.-]+)?$/.test(v);
  if (!['idle', 'checking', 'available', 'downloading', 'downloaded',
      'error', 'disabled'].includes(s.phase as string)
    || !version(s.currentVersion)
    || (s.availableVersion !== null && !version(s.availableVersion))
    || (s.percent !== null
      && (!fin(s.percent) || s.percent < 0 || s.percent > 100))
    || !textGate(s.message, 300)
    || typeof s.canRestartToUpdate !== 'boolean'
    || (s.canRestartToUpdate && s.phase !== 'downloaded')
    || (s.lastCheckedAt !== null
      && (!Number.isInteger(s.lastCheckedAt)
        || (s.lastCheckedAt as number) < 0))) {
    return block(['update state corrupt/forged — owner shape allows percent 999, a banana phase and restart-to-update before download']);
  }
  return pass({ state: s });
}
export function strictExtractSegmentRequest(params: unknown): StrictResult<{
  request: { path: string; startSec: number; endSec: number };
}> {
  if (!isRec(params) || !pathGate(params.path)
    || !fin(params.startSec) || !fin(params.endSec)
    || params.startSec < 0 || params.endSec <= params.startSec
    || params.endSec - params.startSec > 3600) {
    return block(['extract request corrupt — path/range unmeasured, nothing extracted']);
  }
  return pass({
    request: {
      path: params.path, startSec: params.startSec, endSec: params.endSec,
    },
  });
}

// 3. googleChatAuth — NOT imported here (eager Firebase init on
// import is itself a defect). From source: spaceName/messageName
// only strip leading slashes, so ../../, ?query, #frag and %2f
// splice into the authenticated Chat API path (send/delete in
// another space); caller headers spread AFTER Authorization can
// override it; the access token is cached forever with no expiry
// check; message text/displayName are unbounded and unscreened;
// listChatSpaces trusts data.spaces shape verbatim.
const CHAT_ID = /^[A-Za-z0-9_-]{1,128}$/;
export function strictChatSpaceName(params: unknown): StrictResult<{
  spaceName: string;
}> {
  if (!isRec(params) || typeof params.spaceName !== 'string'
    || !/^spaces\/[A-Za-z0-9_-]{1,128}$/.test(params.spaceName)) {
    return block(['space name corrupt — owner splices ../../, ?query and %2f into the authenticated Chat path']);
  }
  return pass({ spaceName: params.spaceName });
}
export function strictChatMessageName(params: unknown): StrictResult<{
  messageName: string;
}> {
  if (!isRec(params) || typeof params.messageName !== 'string'
    || !/^spaces\/[A-Za-z0-9_-]{1,128}\/messages\/[A-Za-z0-9_-]{1,128}$/
      .test(params.messageName)) {
    return block(['message name corrupt — owner delete path accepts traversal to another space/message']);
  }
  return pass({ messageName: params.messageName });
}
export function strictChatMessageText(params: unknown): StrictResult<{
  text: string;
}> {
  if (!isRec(params) || typeof params.text !== 'string'
    || params.text.trim().length === 0 || params.text.length > 4000
    || INVISIBLE.test(params.text) || sensitiveHit(params.text)
    || INJECTION.test(params.text)) {
    return block(['chat text corrupt/sensitive — owner sends unbounded phone/otp/injection text to the space']);
  }
  return pass({ text: params.text },
    ['handover only — auto-publish OFF, creator approves manually']);
}
export function strictChatDisplayName(params: unknown): StrictResult<{
  displayName: string;
}> {
  if (!isRec(params) || !textGate(params.displayName, 128)) {
    return block(['display name corrupt/sensitive — owner creates the space with unbounded phone/injection text']);
  }
  return pass({ displayName: params.displayName });
}
export function strictChatTokenFreshness(params: unknown): StrictResult<{
  fresh: true;
}> {
  if (!isRec(params) || !fin(params.issuedAtMs)
    || !fin(params.expiresInSec) || params.expiresInSec <= 0
    || params.expiresInSec > 86_400 || !fin(params.nowMs)
    || params.nowMs < params.issuedAtMs
    || params.nowMs >= params.issuedAtMs + params.expiresInSec * 1000 - 60_000) {
    return block(['token age/expiry corrupt or stale — owner caches the access token forever with no expiry check']);
  }
  return pass({ fresh: true },
    ['freshness only — token value never read or echoed here']);
}
export function strictChatSpacesResponse(params: unknown): StrictResult<{
  spaces: Array<Record<string, unknown>>;
}> {
  if (!isRec(params) || !Array.isArray(params.spaces)
    || params.spaces.length > 100
    || params.spaces.some((s) => !isRec(s)
      || typeof s.name !== 'string'
      || !/^spaces\/[A-Za-z0-9_-]{1,128}$/.test(s.name)
      || (s.displayName !== undefined && !textGate(s.displayName, 128)))) {
    return block(['spaces response corrupt/forged — owner trusts data.spaces shape and names verbatim']);
  }
  return pass({ spaces: params.spaces as Array<Record<string, unknown>> });
}

// 4. judgeRecord — a phone as reviewerModel plus hash "x" reads
// recorded and comparable (real judgePromptHash is a 12-hex sha256
// slice); invisible chars and 1e6-char models pass; a throwing
// getter crashes normalization.
const judgeGate = (v: unknown): v is Record<string, unknown> =>
  isRec(v) && textGate(v.reviewerModel, 120)
  && typeof v.judgePromptHash === 'string'
  && /^([0-9a-f]{12}|[0-9a-f]{64})$/.test(v.judgePromptHash)
  && CHAT_ID.test((v.reviewerModel as string).replace(/[/.]/g, '-'));
export function strictJudgeIdentity(params: unknown): StrictResult<{
  identity: ReturnType<typeof normalizeJudgeIdentity>;
}> {
  if (!isRec(params) || !judgeGate(params.identity)) {
    return block(['judge identity corrupt/forged — owner records a phone model with hash "x", invisible chars and megabyte models as a recorded judge']);
  }
  const identity = tryOwner(() =>
    normalizeJudgeIdentity(params.identity as never));
  if (!identity?.recorded) return block(['judge identity unrecorded — withheld']);
  return pass({ identity });
}
export function strictDescribeJudgeChange(params: unknown): StrictResult<{
  label: string | null; comparable: boolean;
}> {
  if (!isRec(params) || !judgeGate(params.current)
    || !judgeGate(params.previous)) {
    return block(['judge identities corrupt/forged — scores are not comparable on a garbage model/hash']);
  }
  const label = tryOwner(() => describeJudgeChange(
    params.current as never, params.previous as never));
  if (label === null && params.current !== params.previous
    && (params.current.reviewerModel !== params.previous.reviewerModel
      || params.current.judgePromptHash !== params.previous.judgePromptHash)) {
    return block(['judge comparison inconsistent — withheld']);
  }
  return pass({ label, comparable: label === null },
    label === null ? [] : ['not comparable — do not delta these scores']);
}

// 5. nightSampler — assemble accepts any forged plan (card_colour
// with a phone reason reads measured; ONE luminance sample reads
// measured/pass); sanitize keeps status measured on an unmeasured
// action, a banana measuredAt and a phone/licence-cleared
// disclosure; composite sanitize keeps scene/sample mismatch,
// traversal filename and absurd geometry; >24 scenes silently
// truncate; duplicate scenes/assets first-wins; video/evil mime
// plans frame_extract; phone assetId echoes; null plan throws.
const sceneGate = (s: unknown): s is Record<string, unknown> =>
  isRec(s) && Number.isInteger(s.sceneNumber)
  && (s.sceneNumber as number) > 0 && (s.sceneNumber as number) <= 1000
  && fin(s.durationSec) && s.durationSec > 0 && s.durationSec <= 600;
const uniqueScenes = (list: unknown[]): boolean =>
  new Set(list.map((s) => (s as Record<string, unknown>).sceneNumber)).size
    === list.length;
export function strictPlanNightSampling(params: unknown): StrictResult<{
  plan: ReturnType<typeof planNightSampling>;
}> {
  if (!isRec(params) || !Array.isArray(params.scenes)
    || params.scenes.length === 0
    || params.scenes.length > NIGHT_SAMPLER_MAX_SCENES
    || !Array.isArray(params.assets) || params.assets.length > 100
    || (params.opts !== undefined && !isRec(params.opts))) {
    return block(['scenes/assets corrupt or over cap — owner silently truncates past 24 scenes, dropping them from the audit']);
  }
  const scenes = params.scenes as unknown[];
  const assets = params.assets as unknown[];
  if (scenes.some((s) => !sceneGate(s)
      || ((s as Record<string, unknown>).visualAssetId !== undefined
        && (s as Record<string, unknown>).visualAssetId !== null
        && !idGate((s as Record<string, unknown>).visualAssetId)))
    || !uniqueScenes(scenes)
    || assets.some((a) => !isRec(a) || !idGate(a.id)
      || (a.mediaKind !== undefined && a.mediaKind !== null
        && !['image', 'video', 'audio'].includes(a.mediaKind as string))
      || (a.mimeType !== undefined && a.mimeType !== null
        && !['image/png', 'image/jpeg', 'image/webp', 'video/mp4',
          'video/webm', 'video/quicktime', 'audio/mpeg', 'audio/wav']
          .includes(a.mimeType as string))
      || (a.durationSec !== undefined && a.durationSec !== null
        && (!fin(a.durationSec) || a.durationSec <= 0
          || a.durationSec > 86_400)))
    || new Set(assets.map((a) => (a as Record<string, unknown>).id)).size
      !== assets.length) {
    return block(['scene/asset identity corrupt/duplicate — owner first-wins duplicate assets, plans frame_extract for video/evil mime, and echoes a phone assetId in the reason']);
  }
  const opts = (params.opts ?? {}) as Record<string, unknown>;
  if (opts.cardSurfaceHex !== undefined && opts.cardSurfaceHex !== null
    && (typeof opts.cardSurfaceHex !== 'string'
      || !/^#[0-9a-fA-F]{6}$/.test(opts.cardSurfaceHex))) {
    return block(['card surface hex corrupt — card luminance unmeasured, never assumed dark']);
  }
  const plan = tryOwner(() => planNightSampling(
    scenes as never, assets as never, opts as never));
  if (!plan) return block(['night plan failed — withheld']);
  return pass({ plan });
}
const frameResultGate = (r: unknown): boolean => {
  if (!isRec(r)) return false;
  if (r.error !== undefined && r.error !== null && !textGate(r.error, 300)) {
    return false;
  }
  const samples = r.luminanceSamples;
  if (samples !== undefined && samples !== null) {
    return Array.isArray(samples) && samples.length >= 64
      && samples.length <= 100_000
      && samples.every((v) => fin(v) && v >= 0 && v <= 1);
  }
  const grid = r.grid;
  if (grid !== undefined && grid !== null) {
    return isRec(grid) && Number.isInteger(grid.width)
      && Number.isInteger(grid.height)
      && (grid.width as number) > 0 && (grid.height as number) > 0
      && (grid.width as number) * (grid.height as number) >= 64
      && Array.isArray(grid.luminance)
      && grid.luminance.length
        === (grid.width as number) * (grid.height as number)
      && grid.luminance.filter((v) => fin(v) && v >= 0 && v <= 1).length
        >= grid.luminance.length / 2
      && textGate(grid.provenance, 200);
  }
  return true; // no pixels: unmeasured, honestly
};
const planItemGate = (p: unknown): p is Record<string, unknown> =>
  sceneGate(p)
  && ['frame_extract', 'card_colour', 'unmeasured']
    .includes((p as Record<string, unknown>).action as string)
  && textGate((p as Record<string, unknown>).reason, 600)
  && (((p as Record<string, unknown>).assetId === null)
    || idGate((p as Record<string, unknown>).assetId))
  && (((p as Record<string, unknown>).seekSec === null)
    || (fin((p as Record<string, unknown>).seekSec)
      && ((p as Record<string, unknown>).seekSec as number) >= 0
      && ((p as Record<string, unknown>).seekSec as number) <= 86_400))
  && (((p as Record<string, unknown>).cardSurfaceHex === null)
    || (typeof (p as Record<string, unknown>).cardSurfaceHex === 'string'
      && /^#[0-9a-fA-F]{6}$/
        .test((p as Record<string, unknown>).cardSurfaceHex as string)))
  && ((p as Record<string, unknown>).action !== 'card_colour'
    || typeof (p as Record<string, unknown>).cardSurfaceHex === 'string');
export function strictAssembleNightSamples(params: unknown): StrictResult<{
  result: ReturnType<typeof assembleNightSamples>;
}> {
  if (!isRec(params) || !Array.isArray(params.plan)
    || params.plan.length === 0
    || params.plan.length > NIGHT_SAMPLER_MAX_SCENES
    || !(params.frameResults instanceof Map) || !isoGate(params.measuredAt)) {
    return block(['plan/frameResults/measuredAt corrupt — owner throws on a null plan and stamps a banana/phone measuredAt into the record']);
  }
  const plan = params.plan as unknown[];
  if (plan.some((p) => !planItemGate(p)) || !uniqueScenes(plan)
    || [...params.frameResults.values()].some((r) => !frameResultGate(r))) {
    return block(['plan item/frame result corrupt/forged — owner reads a forged card_colour plan and ONE luminance sample as measured/pass, echoing a phone reason']);
  }
  const result = tryOwner(() => assembleNightSamples(
    plan as never, params.frameResults as never,
    { measuredAt: params.measuredAt as string }));
  if (!result) return block(['night assembly failed — withheld']);
  return pass({ result }, result.audit.verdict === 'pass'
    ? [] : ['night audit not pass — unmeasured scenes cannot pass']);
}
export function strictSanitizeNightSamplerRecord(params: unknown): StrictResult<{
  record: NonNullable<ReturnType<typeof sanitizeNightSamplerRecord>>;
}> {
  if (!isRec(params) || !isRec(params.record)) {
    return block(['sampler record corrupt — provenance unrecorded']);
  }
  const r = params.record;
  if (r.version !== NIGHT_SAMPLER_VERSION || !isoGate(r.measuredAt)
    || !disclosureGate(r.disclosure) || CLEARANCE_CLAIM.test(r.disclosure as string)
    || !Array.isArray(r.scenes) || r.scenes.length === 0
    || r.scenes.length > NIGHT_SAMPLER_MAX_SCENES
    || r.scenes.some((s) => !isRec(s)
      || !Number.isInteger(s.sceneNumber) || (s.sceneNumber as number) <= 0
      || !textGate(s.reason, 600)
      || (s.assetId !== null && !idGate(s.assetId))
      || (s.seekSec !== null && (!fin(s.seekSec) || s.seekSec < 0
        || s.seekSec > 86_400))
      || (s.status === 'measured' && s.action === 'unmeasured')
      || (s.status !== 'measured' && s.status !== 'unmeasured'))
    || !uniqueScenes(r.scenes as unknown[])) {
    return block(['sampler record forged/inconsistent — owner keeps measured status on an unmeasured action, a banana date and a phone licence-cleared disclosure']);
  }
  const record = sanitizeNightSamplerRecord(r);
  if (!record) return block(['sampler record failed sanitize — dropped whole']);
  return pass({ record });
}
export function strictPlanCompositeNightSampling(params: unknown): StrictResult<{
  plan: ReturnType<typeof planCompositeNightSampling>;
}> {
  if (!isRec(params) || !Array.isArray(params.scenes)
    || params.scenes.length === 0
    || params.scenes.length > NIGHT_SAMPLER_MAX_SCENES
    || (params.opts !== undefined && !isRec(params.opts))) {
    return block(['composite scenes corrupt/over cap — owner silently truncates past 24']);
  }
  const scenes = params.scenes as unknown[];
  const opts = (params.opts ?? {}) as Record<string, unknown>;
  let cursor = 0;
  const timelineOk = scenes.every((s) => {
    if (!sceneGate(s)) return false;
    const start = (s as Record<string, unknown>).startSec;
    const expected = cursor;
    cursor += (s as Record<string, unknown>).durationSec as number;
    return start === undefined || start === null
      || (fin(start) && Math.abs(start - expected) <= 0.001);
  });
  if (!uniqueScenes(scenes) || !timelineOk
    || (opts.renderedDurationSec !== undefined
      && opts.renderedDurationSec !== null
      && (!fin(opts.renderedDurationSec)
        || opts.renderedDurationSec < cursor
        || opts.renderedDurationSec > 86_400))) {
    return block(['composite timeline corrupt/duplicate/overlapping — owner plans duplicate scenes at overlapping starts and ignores a NaN rendered duration']);
  }
  const plan = tryOwner(() => planCompositeNightSampling(
    scenes as never, opts as never));
  if (!plan) return block(['composite plan failed — withheld']);
  return pass({ plan });
}
export function strictSanitizeCompositeNightRecord(params: unknown): StrictResult<{
  record: NonNullable<ReturnType<typeof sanitizeCompositeNightRecord>>;
}> {
  if (!isRec(params) || !isRec(params.record)) {
    return block(['composite record corrupt — composite unmeasured']);
  }
  const r = params.record;
  const file = isRec(r.renderedFile) ? r.renderedFile : null;
  if (r.version !== COMPOSITE_NIGHT_VERSION || !isoGate(r.measuredAt)
    || !disclosureGate(r.disclosure)
    || CLEARANCE_CLAIM.test(r.disclosure as string)
    || !file || typeof file.filename !== 'string'
    || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,199}\.(mp4|mov|webm)$/i.test(file.filename)
    || (file.sha256 !== null
      && (typeof file.sha256 !== 'string'
        || !/^[0-9a-f]{64}$/.test(file.sha256)))
    || (file.width !== null && (!Number.isInteger(file.width)
      || (file.width as number) < 16 || (file.width as number) > 7680))
    || (file.height !== null && (!Number.isInteger(file.height)
      || (file.height as number) < 16 || (file.height as number) > 7680))
    || (file.durationSec !== null && (!fin(file.durationSec)
      || file.durationSec <= 0 || file.durationSec > 86_400))
    || !Array.isArray(r.samples) || !Array.isArray(r.scenes)
    || r.samples.length === 0 || r.samples.length !== r.scenes.length
    || r.samples.length > NIGHT_SAMPLER_MAX_SCENES) {
    return block(['composite record forged — owner keeps a banana date, traversal/phone filename and absurd geometry']);
  }
  const samples = r.samples as unknown[];
  const scenes = r.scenes as unknown[];
  const consistent = scenes.every((s, i) => {
    const sample = samples[i];
    return isRec(s) && isRec(sample)
      && s.sceneNumber === sample.sceneNumber
      && textGate(s.reason, 600)
      && (s.seekSec === null || (fin(s.seekSec) && s.seekSec >= 0
        && s.seekSec <= 86_400))
      && ((s.status === 'measured') === (sample.source === 'frame_sample'));
  });
  if (!consistent || !uniqueScenes(scenes)) {
    return block(['composite scenes/samples inconsistent — owner keeps a measured scene 99 over a declared_only sample 1']);
  }
  const record = sanitizeCompositeNightRecord(r);
  if (!record) return block(['composite record failed sanitize — dropped whole']);
  return pass({ record }, record.verdict === 'pass'
    ? [] : ['composite audit not pass — cannot pass night']);
}
export function strictAssembleCompositeNightSamples(params: unknown): StrictResult<{
  result: ReturnType<typeof assembleCompositeNightSamples>;
}> {
  if (!isRec(params) || !Array.isArray(params.plan)
    || params.plan.length === 0
    || params.plan.length > NIGHT_SAMPLER_MAX_SCENES
    || !(params.frameResults instanceof Map) || !isoGate(params.measuredAt)
    || !isRec(params.renderedFile)) {
    return block(['composite assembly input corrupt — owner throws on null opts and stamps any filename/sha as provenance']);
  }
  const file = params.renderedFile;
  if (typeof file.filename !== 'string'
    || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,199}\.(mp4|mov|webm)$/i.test(file.filename)
    || (file.sha256 !== null && (typeof file.sha256 !== 'string'
      || !/^[0-9a-f]{64}$/.test(file.sha256)))
    || (params.plan as unknown[]).some((p) => !sceneGate(p)
      || !textGate((p as Record<string, unknown>).reason, 600)
      || ((p as Record<string, unknown>).seekSec !== null
        && (!fin((p as Record<string, unknown>).seekSec)
          || ((p as Record<string, unknown>).seekSec as number) < 0)))
    || !uniqueScenes(params.plan as unknown[])
    || [...params.frameResults.values()].some((r) => !frameResultGate(r))) {
    return block(['composite plan/file/frames corrupt/forged — one forged dark sample must never read measured/pass']);
  }
  const result = tryOwner(() => assembleCompositeNightSamples(
    params.plan as never, params.frameResults as never,
    { measuredAt: params.measuredAt as string, renderedFile: file as never }));
  if (!result) return block(['composite assembly failed — withheld']);
  return pass({ result });
}

// 6. personalMode — PERSONAL_CAPS and REMAINING_RESTRICTIONS are
// runtime-mutable (raise maxScenes, append "auto-publish on");
// empty asset list reads agency commercial rights ok:true; licence
// echo/gate/asset/quality text echoes phone/injection/newline;
// forged ownership prose ("own all rights, commercial use
// allowed") classifies clear; resolveServerMode throws on a getter.
const CAPS_SNAPSHOT = JSON.stringify(PERSONAL_CAPS);
const RESTRICTIONS_SNAPSHOT = JSON.stringify(REMAINING_RESTRICTIONS);
const capsIntact = (): boolean =>
  JSON.stringify(PERSONAL_CAPS) === CAPS_SNAPSHOT
  && JSON.stringify(REMAINING_RESTRICTIONS) === RESTRICTIONS_SNAPSHOT;
export function strictModePolicy(params: unknown): StrictResult<{
  policy: ReturnType<typeof modePolicy>;
}> {
  if (!capsIntact()) {
    return block(['PERSONAL_CAPS/REMAINING_RESTRICTIONS mutated — raised caps or an appended auto-publish line must never take effect']);
  }
  if (!isRec(params)
    || (params.mode !== 'personal' && params.mode !== 'agency')) {
    return block(['mode corrupt — exact personal/agency only, never downgraded by a typo']);
  }
  return pass({ policy: modePolicy(params.mode) },
    ['auto-publish OFF in both modes; approval gate untouched']);
}
export function strictLicenceNoteEcho(params: unknown): StrictResult<{
  echo: string;
}> {
  if (!isRec(params) || !noteGate(params.note)
    || typeof params.note !== 'string' || params.note.trim().length === 0) {
    return block(['licence note corrupt/sensitive — owner echoes phone/injection/newline-forged lines verbatim']);
  }
  return pass({ echo: licenceNoteEcho(params.note) },
    ['licence verbatim, never cleared']);
}
export function strictApprovalLicenceGateForMode(params: unknown): StrictResult<{
  verdict: ReturnType<typeof approvalLicenceGateForMode>;
}> {
  if (!isRec(params)
    || (params.mode !== 'personal' && params.mode !== 'agency')
    || !noteGate(params.licenceNote)
    || (params.typedAck !== undefined
      && typeof params.typedAck !== 'string')) {
    return block(['mode/note/ack corrupt — owner echoes a phone note in personal warnings and clears forged ownership/commercial prose']);
  }
  const verdict = approvalLicenceGateForMode(
    params.mode, params.licenceNote as string | undefined,
    params.typedAck as string | undefined);
  return pass({ verdict }, ['licence verbatim, never cleared; approval gate on']);
}
export function strictAssetRightsGateForMode(params: unknown): StrictResult<{
  verdict: ReturnType<typeof assetRightsGateForMode>;
}> {
  if (!isRec(params)
    || (params.mode !== 'personal' && params.mode !== 'agency')
    || !Array.isArray(params.entries) || params.entries.length === 0
    || params.entries.length > 200
    || typeof params.commercial !== 'boolean') {
    return block(['entries/mode/commercial corrupt — owner reads an EMPTY asset list as agency commercial rights ok:true']);
  }
  const entries = params.entries as unknown[];
  if (entries.some((e) => !isRec(e) || !idGate(e.id)
      || (e.title !== undefined && !textGate(e.title, 200))
      || !noteGate(e.licence) || typeof e.licence !== 'string'
      || e.licence.trim().length === 0
      || (e.creditName !== undefined && e.creditName !== null
        && !textGate(e.creditName, 120))
      || (e.commercialAllowed !== undefined
        && typeof e.commercialAllowed !== 'boolean')
      || (e.flags !== undefined && (!Array.isArray(e.flags)
        || e.flags.some((f) => !textGate(f, 80)))))) {
    return block(['asset provenance corrupt/sensitive — owner echoes phone title/licence/credit into the rights verdict']);
  }
  return pass({
    verdict: assetRightsGateForMode(
      params.mode, entries as never, params.commercial),
  }, ['licence verbatim, never cleared']);
}
export function strictQualityGateForMode(params: unknown): StrictResult<{
  verdict: ReturnType<typeof qualityGateForMode>;
}> {
  if (!isRec(params)
    || (params.mode !== 'personal' && params.mode !== 'agency')
    || !Array.isArray(params.reasons) || params.reasons.length > 100
    || params.reasons.some((r) => !textGate(r, 500))) {
    return block(['quality reasons corrupt/sensitive — owner echoes phone/injection reasons verbatim']);
  }
  return pass({
    verdict: qualityGateForMode(params.mode, params.reasons as string[]),
  });
}
export function strictResolveServerMode(params: unknown): StrictResult<{
  resolution: ReturnType<typeof resolveServerMode>;
}> {
  if (!capsIntact()) {
    return block(['PERSONAL_CAPS/REMAINING_RESTRICTIONS mutated — personal mode withheld']);
  }
  if (!isRec(params) || !isRec(params.ctx)) {
    return block(['server mode context corrupt — agency gates apply']);
  }
  const ctx = params.ctx;
  const dataProp = (k: string): boolean => {
    const d = Object.getOwnPropertyDescriptor(ctx, k);
    return d === undefined || 'value' in d;
  };
  if (!['requestedMode', 'workspaceId', 'ownerWorkspaceId', 'isLoopback',
      'desktopAuthenticated', 'apiAuthenticated'].every(dataProp)
    || typeof ctx.isLoopback !== 'boolean'
    || typeof ctx.desktopAuthenticated !== 'boolean'
    || typeof ctx.apiAuthenticated !== 'boolean') {
    return block(['server mode context accessor/corrupt flags — owner throws on a getter; truthy strings never grant personal']);
  }
  const resolution = tryOwner(() => resolveServerMode(ctx as never));
  if (!resolution) return block(['server mode resolution failed — agency gates']);
  if (resolution.mode === 'personal'
    && exactProofCutMode(ctx.requestedMode) !== 'personal') {
    return block(['personal granted without exact request — withheld']);
  }
  return pass({ resolution });
}

// 7. uploadLicenceAck — the plan object is frozen but nested
// classification/gateWithoutAck are mutable (UI can relabel clear /
// ok:true; resolve recomputes, so not a resolve bypass — still a
// forged display); a phone/injection/newline note echoes into
// promptText; forged ownership prose needs no ack in agency.
export function strictUploadLicenceAckPlan(params: unknown): StrictResult<{
  plan: ReturnType<typeof uploadLicenceAckPlan>;
}> {
  if (!isRec(params)
    || (params.mode !== 'personal' && params.mode !== 'agency')
    || !noteGate(params.licenceNote)) {
    return block(['mode/note corrupt — owner echoes a phone/injection/newline note into the prompt and clears forged ownership prose with no agency ack']);
  }
  const plan = uploadLicenceAckPlan(
    params.mode, params.licenceNote as string | undefined);
  // Deep-freeze the nested verdicts the owner left mutable.
  Object.freeze(plan.classification.reasons);
  Object.freeze(plan.classification);
  Object.freeze(plan.gateWithoutAck.blockedReasons);
  Object.freeze(plan.gateWithoutAck.warnings);
  Object.freeze(plan.gateWithoutAck);
  return pass({ plan }, ['licence verbatim, never cleared; approval gate on']);
}
export function strictResolveUploadLicenceAck(params: unknown): StrictResult<{
  resolution: ReturnType<typeof resolveUploadLicenceAck>;
}> {
  if (!isRec(params) || !isRec(params.plan)
    || (params.typed !== null && params.typed !== undefined
      && typeof params.typed !== 'string')) {
    return block(['plan/typed ack corrupt — a boolean/object is not an acknowledgement']);
  }
  const resolution = tryOwner(() => resolveUploadLicenceAck(
    params.plan as never, params.typed as string | null | undefined));
  if (!resolution) return block(['ack resolution failed — approval withheld']);
  if (!resolution.proceed) {
    return pass({ resolution }, ['approval withheld — rights not cleared']);
  }
  return pass({ resolution },
    ['acknowledgement records risk only — rights never cleared']);
}

export const BATCH52_OWNER_FIXES: string[] = [
  '1. googleChatAuth: validate space/message names to spaces/<id>[/messages/<id>], expire the cached token, put Authorization after caller headers, lazy-init Firebase, bound/screen text+displayName, shape-check responses — today ../../, ?query, #frag and %2f splice into the authenticated Chat path (send/delete in another space), caller headers can override Authorization, the token is cached forever, import eagerly initializes Firebase/auth, and unbounded phone/injection text sends verbatim.',
  '2. personalMode: freeze PERSONAL_CAPS/REMAINING_RESTRICTIONS, empty entries must not pass agency commercial rights, screen echoed note/title/credit/reason text, clearance prose needs evidence — today caps/restrictions are runtime-mutable (maxScenes raised, "auto-publish on" appended), an empty asset list reads ok:true, phone/injection echoes in licence/asset/quality verdicts, forged ownership prose classifies clear, and resolveServerMode throws on a getter.',
  '3. uploadLicenceAck: deep-freeze plan classification/gateWithoutAck and screen the note before promptText — today the frozen plan\'s nested verdicts mutate to clear/ok:true for display (resolve recomputes, so not a resolve bypass), a phone/injection/newline note echoes into the prompt, and forged ownership prose needs no agency acknowledgement.',
  '4. nightSampler: issued-plan registry for assemble (like uploadLicenceAck), minimum frame-sample count, consistency-check sanitize records, never silently truncate — today a forged card_colour plan and ONE luminance sample read measured/pass, sanitize keeps measured-on-unmeasured plus banana dates and phone licence-cleared disclosures, composite keeps scene/sample mismatch and traversal filenames, >24 scenes truncate silently, duplicate assets first-wins, video/evil mime plans extraction, and a null plan throws.',
  '5. beatSyncCut: cap timeline/clips/beats and make cut placement linear, validate clip ids, reject out-of-timeline beats instead of dropping them — today a 100000s timeline did not finish in 60s (quadratic), a phone/newline clip id echoes into shots, negative/beyond beats drop silently with ok:true, one real beat plus BPM falsely discloses "No beat timestamps" at ratio 1, absurd min/max/rhythm values pass, and sanitizeBeats keeps 1e9 under an Infinity total.',
  '6. desktopBridge: require own data-property methods on a plain object, validate probe/update/encoder return shapes, integer bounded file sizes — today any object or array with 10 functions passes as the trusted bridge, a throwing getter crashes detection, percent 999/banana phase/NaN duration state as facts, and formatFileSize renders 0.5 B and 931322574615.48 GB.',
  '7. judgeRecord: require a sane model id and a 12/64-hex prompt hash, cap length, reject invisible chars and accessors — today a phone model with hash "x" reads recorded and comparable, invisible-char and megabyte models pass, and a throwing getter crashes normalization.',
];

// New quality options — NAMES ONLY (next batch builds planners).
export interface Batch52QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: QuotaLane[], licenceNote: string): Batch52QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH52_HUNT_QUALITY_SPECS: Batch52QualitySpec[] = [
  spec('jar-lid-twist-pop', 'hook/creator material',
    ['critique'], 'creator-owned jar footage; any stock licence verbatim, never cleared'),
  spec('blind-cord-pull-reveal', 'retention/sound-off',
    ['stt', 'critique'], 'creator-owned blind footage; any stock licence verbatim, never cleared'),
  spec('suitcase-latch-snap-open', 'originality/saveability',
    ['critique'], 'creator-owned suitcase footage; any stock licence verbatim, never cleared'),
  spec('cabinet-door-swing-reveal', 'creator material/hook',
    ['critique'], 'creator-owned cabinet footage; any stock licence verbatim, never cleared'),
];
