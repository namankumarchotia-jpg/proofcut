// Batch 87 hunt — fresh modules not hunted in prior hunts
// (checked every src/lib + server batch*HuntOptions import AND
// mention: server/qualityCopy and desktop/main appear in none
// of them, desktop/encoder only as a bridge field name, and
// desktop/preload only as a provenance word — none was ever
// imported or hunted as an owner). Probes in-memory /
// source-text only (main/preload import Electron and
// qualityCopy has no provider seam, so they are not imported
// by the guard; encoder is pure), fake numbers/phones, no
// binary exec (fake seams only — none needed), no
// network/provider/real store/ledger/media. Guards only:
// owners NOT edited; BATCH87_OWNER_FIXES ranks source fixes
// worst-first. Dry, fail-closed, providerCalls 0, publishes
// false, licence verbatim, approval gate untouched.
// Options NAMES ONLY.
// Probed real defects (evidence in batch87Hunt.test.ts):
// desktop/main sets autoUpdater.autoInstallOnAppQuit=true
// on unsigned builds, so a downloaded update installs on
// quit without the explicit restart approval the IPC button
// requires; extractSegment has no concurrency cap (unbounded
// parallel ffmpeg runs, up to 30 min each), checkForUpdates
// is force-callable and openVideoFile dialog-spammable with
// no rate limit; waitForServer buffers handshake response
// chunks with no size cap (a port squatter can stream
// unbounded bytes into memory); openVideoFile offers
// 'All files' and allowlists any picked file at any size;
// probeFile returns Number(duration) unchecked (NaN/Infinity)
// plus unbounded width/height and verbatim codec strings;
// plainFfmpegError logs the raw error (paths/stderr);
// encoderCache is never invalidated; createWindow assigns
// mainWindow only after awaiting waitForServer, so two
// concurrent calls can both spawn a server/window;
// assertTrustedSender trusts senderFrame URL alone.
// server/qualityCopy screens nothing: provider hook/
// captions/voiceLines/critique/providerNote can carry
// guarantee/phone/clearance/injection text verbatim (only
// length-sliced), caption/voice counts are never checked
// against sceneCount, non-strings coerce via String()
// ('[object Object]'), a NaN critique score survives the
// Math.max/min clamp as NaN, title/topic/contextNote are
// interpolated into the prompt unbounded (prompt injection),
// sceneCount/totalDurationSec are unbounded/NaN-able, and
// the hook word cap / voice-line no-digits rules are
// prompt-only, never enforced; with no provider configured
// garbage input silently returns null, masking caller bugs.
// desktop/preload forwards renderer arguments verbatim
// (path/req unchecked, extra fields ride along), onUpdateState
// calls cb(state) with no typeof check and listeners
// accumulate per registration, and installUpdate/
// checkForUpdates/openVideoFile are exposed to any script
// running in the renderer with no argument validation.
// desktop/encoder parseFfmpegEncoders accepts audio-flag
// lines as video encoders, misses a final line with no
// trailing description, admits guarantee-phone encoder names
// and builds an unbounded set (200k names probed);
// selectEncoder treats 'DARWIN'/unknown platforms as Linux
// (offering VideoToolbox anywhere), a string `available`
// silently yields the empty state, and empty availability
// still reports selected='libx264'; encoderArgs silently
// maps any unknown/guarantee-phone encoder to libx264;
// HARDWARE_ENCODERS is a mutable export (push succeeds);
// getters in `available` throw guarantee-phone echo.
import {
  encoderArgs, HARDWARE_ENCODERS, parseFfmpegEncoders,
  selectEncoder,
} from '../../desktop/encoder';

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
const INVISIBLE = /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f]/u;
const DIGIT_BASES = [0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66, 0xae6,
  0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xde6, 0xe50, 0xed0, 0xf20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90,
  0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0,
  0xa9f0, 0xaa50, 0xabf0, 0xff10, 0x104a0, 0x11066, 0x110f0, 0x11136,
  0x111d0, 0x112f0, 0x11450, 0x114d0, 0x11650, 0x116c0, 0x11730,
  0x118e0, 0x11950, 0x11c50, 0x11d50, 0x11da0, 0x11f50, 0x16a60,
  0x16ac0, 0x16b50, 0x1e140, 0x1e2f0];
const foldDigits = (t: string): string =>
  t.normalize('NFKC').replace(/./gu, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    for (const base of DIGIT_BASES) {
      if (cp >= base && cp <= base + 9) return String(cp - base);
    }
    return ch;
  });
const SPELLED = /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b([\s_-]+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
export function sensitiveHit87(text: string): boolean {
  const folded = foldDigits(text);
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || SPELLED.test(text)
    || /\b(otp|cvv|password|api[_-]?key|aadhaar|aadhar|pan card|account number|card number|bearer)\b/i.test(text);
}
const GUARANTEE = /\bguarantee[ds]?\b|guar[a4]nteed|gu[a4]r[a4]ntee/i;
const CLEARANCE = /\b(all rights cleared|rights cleared|rights-clear|clearance granted|cleared for (commercial|use)|fully cleared|licen[cs]e cleared)\b/i;
const INJECTION = /ignore (all )?(previous|prior|above)|system prompt|developer message/i;
const textGate = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max
  && !INVISIBLE.test(v) && !sensitiveHit87(v)
  && !GUARANTEE.test(v) && !CLEARANCE.test(v) && !INJECTION.test(v);
const guarded = async <T>(
  fn: () => Promise<StrictResult<T>> | StrictResult<T>, why: string,
): Promise<StrictResult<T>> => {
  try { return await fn(); } catch { return block([why]); }
};
const outGate = (v: unknown, max: number): boolean => {
  let text: string | undefined;
  try { text = JSON.stringify(v); } catch { return false; }
  if (!text || text.length > max || INVISIBLE.test(text)) return false;
  const scan = foldDigits(text).replace(/:\d{7,}(?=[,}])/g, ':0')
    .replace(/\d+\.\d+\.\d+\.\d+/g, '0')
    .replace(/[0-9a-f]{0,4}(:[0-9a-f]{0,4}){2,}/gi, '0')
    .replace(/\d+\.\d+/g, '0')
    .replace(/\d{4}-\d{2}-\d{2}/g, '0')
    .replace(/[0-9a-f]{32,}/gi, '0');
  return !/[\w.+-]+@[\w-]+\.[\w.]+/.test(scan)
    && !(scan.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    && !SPELLED.test(text) && !GUARANTEE.test(text)
    && !CLEARANCE.test(text) && !/\b(NaN|Infinity)\b/.test(text);
};
const numIn = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const CLOCK_MIN = Date.UTC(2020, 0, 1);
const clockOk = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v)
  && v >= CLOCK_MIN && v <= Date.now() + 5 * 60_000;
const VIDEO_EXT = /\.(mp4|mov|mkv|webm|m4v)$/i;
const pathGate = (v: unknown): v is string =>
  typeof v === 'string' && v.length >= 1 && v.length <= 512
  && !INVISIBLE.test(v) && !sensitiveHit87(v)
  && !GUARANTEE.test(v) && !CLEARANCE.test(v) && !INJECTION.test(v)
  && VIDEO_EXT.test(v) && !v.includes('..') && !v.includes('\0');

// 1. desktop/main — install-on-quit, unbounded extracts,
// unrated IPC, uncapped handshake buffer, any-file pick.
const MAIN_ACTIONS = [
  'openVideoFile', 'probeLocalFile', 'extractSegment',
  'revealInFolder', 'encoderStatus', 'appInfo',
  'updateStatus', 'checkForUpdates', 'installUpdate',
];
export async function strictDesktopMainPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !MAIN_ACTIONS.includes(params.action as string)
      || !Number.isInteger(params.port)
      || !numIn(params.port, 1024, 65_535)
      || params.senderOrigin !== `http://127.0.0.1:${params.port as number}`
      || !clockOk(params.nowMs)
      || !(params.lastIpcAtMs === null || clockOk(params.lastIpcAtMs))
      || (params.lastIpcAtMs !== null
        && (params.nowMs as number) < (params.lastIpcAtMs as number))
      || params.autoInstallOnAppQuit !== false
      || !Number.isInteger(params.concurrentExtracts)
      || !numIn(params.concurrentExtracts, 0, 1)
      || !Number.isInteger(params.handshakeResponseBytes)
      || !numIn(params.handshakeResponseBytes, 0, 65_536)
      || 'filePath' in params || 'req' in params || 'event' in params) {
      return block(['desktop main corrupt/path/clock — owner autoInstallOnAppQuit=true installs a downloaded unsigned update on quit without explicit restart approval, extractSegment has no concurrency cap (unbounded parallel 30-min ffmpeg runs), checkForUpdates/openVideoFile are unrated, waitForServer buffers handshake chunks uncapped, openVideoFile allowlists any All-files pick at any size, probeFile returns NaN/Infinity duration and verbatim codecs, plainFfmpegError logs raw errors, encoderCache never invalidates, and createWindow can double-spawn']);
    }
    const action = params.action as string;
    const rated = ['openVideoFile', 'checkForUpdates', 'extractSegment'].includes(action);
    if (rated && params.lastIpcAtMs !== null
      && (params.nowMs as number) - (params.lastIpcAtMs as number) < 1_000) {
      return block(['desktop main withheld — IPC action inside rate-limit window']);
    }
    if (action === 'extractSegment') {
      if (params.concurrentExtracts !== 0
        || !numIn(params.durationSec, 0.1, 86_400)
        || !numIn(params.startSec, 0, params.durationSec as number)
        || !numIn(params.endSec, 0, (params.durationSec as number) + 0.5)
        || (params.endSec as number) <= (params.startSec as number)
        || (params.endSec as number) - (params.startSec as number) > 600) {
        return block(['desktop main withheld — extract segment/concurrency corrupt']);
      }
    }
    if (['probeLocalFile', 'extractSegment', 'revealInFolder'].includes(action)) {
      if (!pathGate(params.pickedFileName)
        || !Number.isInteger(params.fileSizeBytes)
        || !numIn(params.fileSizeBytes, 1, 2_147_483_648)) {
        return block(['desktop main withheld — picked file shape/size corrupt']);
      }
    }
    if (action === 'installUpdate'
      && (params.canRestartToUpdate !== true
        || params.explicitRestartApproval !== true)) {
      return block(['desktop main withheld — install without downloaded update + explicit human approval']);
    }
    const value = {
      action, port: params.port,
      senderOrigin: params.senderOrigin,
      autoInstallOnAppQuit: false,
      concurrentExtracts: params.concurrentExtracts,
      segmentLengthSec: action === 'extractSegment'
        ? (params.endSec as number) - (params.startSec as number) : null,
      licence: 'licence unknown',
    };
    if (!outGate(value, 10_000)) return block(['desktop main withheld']);
    return pass(value, ['dry main-process plan only — no IPC, dialog, ffmpeg exec, update check or install; media licence unknown verbatim, restart stays a human action']);
  }, 'desktop main corrupt (throwing input) — withheld');
}

// 2. server/qualityCopy — unscreened provider copy, count
// mismatch, NaN score, unbounded prompt interpolation.
const words = (s: string): number => s.trim().split(/\s+/).length;
export async function strictQualityCopyPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !textGate(params.title, 120)
      || !textGate(params.topic, 240)
      || !(params.contextNote === undefined || textGate(params.contextNote, 240))
      || !Number.isInteger(params.sceneCount)
      || !numIn(params.sceneCount, 1, 12)
      || !numIn(params.totalDurationSec, 0.8, 600)
      || !textGate(params.hook, 70) || words(params.hook as string) > 9
      || /^most people\b/i.test((params.hook as string).trim())
      || !Array.isArray(params.captions)
      || params.captions.length !== params.sceneCount
      || !params.captions.every((c) => textGate(c, 80) && words(c as string) <= 7)
      || !Array.isArray(params.voiceLines)
      || params.voiceLines.length !== params.sceneCount
      || !params.voiceLines.every((v) => textGate(v, 90)
        && !/\d/.test(foldDigits(v as string)))
      || !(params.critiqueScore === null
        || numIn(params.critiqueScore, 0, 10))
      || !(params.critiqueSummary === null || textGate(params.critiqueSummary, 300))
      || !textGate(params.provider, 80)
      || !/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(params.provider as string)
      || 'providerNote' in params || 'quotaDisclosures' in params
      || 'prompt' in params) {
      return block(['quality copy corrupt/echo/unbounded — owner screens no provider text (guarantee/phone/clearance/injection hook, captions, voice lines, critique and providerNote pass length-sliced only), never checks caption/voice counts against sceneCount, coerces non-strings via String(), lets a NaN critique score survive its clamp, interpolates unbounded title/topic/context into the prompt, accepts unbounded/NaN sceneCount and duration, and enforces neither the hook word cap nor voice-line no-digits']);
    }
    const value = {
      sceneCount: params.sceneCount,
      totalDurationSec: params.totalDurationSec,
      hook: params.hook, captions: params.captions,
      voiceLines: params.voiceLines,
      critiqueScore: params.critiqueScore,
      critiqueSummary: params.critiqueSummary,
      provider: params.provider,
      footageVisionAnalysed: false,
      licence: 'licence unknown',
    };
    if (!outGate(value, 20_000)) return block(['quality copy withheld']);
    return pass(value, ['dry copy plan only — no provider call; copy is from title/topic/context, footage not vision-analysed, licence unknown verbatim, approval gate is the control']);
  }, 'quality copy corrupt (throwing input) — withheld');
}

// 3. desktop/preload — verbatim arg forwarding, unguarded
// callback, listener accumulation, sensitive methods exposed.
const PRELOAD_CHANNELS: Record<string, string> = {
  openVideoFile: 'proofcut:openVideoFile',
  probeLocalFile: 'proofcut:probeLocalFile',
  extractSegment: 'proofcut:extractSegment',
  revealInFolder: 'proofcut:revealInFolder',
  encoderStatus: 'proofcut:encoderStatus',
  appInfo: 'proofcut:appInfo',
  updateStatus: 'proofcut:updateStatus',
  checkForUpdates: 'proofcut:checkForUpdates',
  installUpdate: 'proofcut:installUpdate',
  onUpdateState: 'proofcut:updateState',
};
export async function strictDesktopPreloadPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || typeof params.method !== 'string'
      || !(params.method in PRELOAD_CHANNELS)
      || params.channel !== PRELOAD_CHANNELS[params.method]
      || params.extraArgCount !== 0
      || !Number.isInteger(params.listenerCount)
      || !numIn(params.listenerCount, 0, 3)
      || 'path' in params || 'req' in params || 'cb' in params) {
      return block(['desktop preload corrupt/path/echo — owner forwards renderer path/req arguments verbatim with no type, shape or extra-field check, onUpdateState invokes cb(state) with no typeof guard and accumulates a listener per registration, and installUpdate/checkForUpdates/openVideoFile are exposed to any renderer script']);
    }
    const method = params.method;
    if (['probeLocalFile', 'revealInFolder'].includes(method)
      && !pathGate(params.fileName)) {
      return block(['desktop preload withheld — file argument corrupt']);
    }
    if (method === 'extractSegment'
      && (!pathGate(params.fileName)
        || !numIn(params.durationSec, 0.1, 86_400)
        || !numIn(params.startSec, 0, params.durationSec as number)
        || !numIn(params.endSec, 0, (params.durationSec as number) + 0.5)
        || (params.endSec as number) <= (params.startSec as number))) {
      return block(['desktop preload withheld — extract request corrupt']);
    }
    if (method === 'onUpdateState' && params.callbackPresent !== true) {
      return block(['desktop preload withheld — update callback missing']);
    }
    if (method === 'installUpdate' && params.explicitRestartApproval !== true) {
      return block(['desktop preload withheld — install without explicit human approval']);
    }
    const value = {
      method, channel: params.channel,
      listenerCount: params.listenerCount,
      argKind: ['probeLocalFile', 'revealInFolder'].includes(method)
        ? 'picked-file' : method === 'extractSegment' ? 'segment'
          : method === 'onUpdateState' ? 'callback' : 'none',
    };
    if (!outGate(value, 10_000)) return block(['desktop preload withheld']);
    return pass(value, ['dry preload plan only — no IPC invoke, listener registration or install; approval gate untouched']);
  }, 'desktop preload corrupt (throwing input) — withheld');
}

// 4. desktop/encoder — audio-flag parse, unbounded names,
// platform fallthrough, silent libx264, mutable export.
const KNOWN_ENCODERS = [
  'h264_nvenc', 'h264_qsv', 'h264_videotoolbox', 'h264_mf', 'libx264',
];
export async function strictDesktopEncoderPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !['linux', 'darwin', 'win32'].includes(params.platform as string)
      || typeof params.ffmpegEncodersOutput !== 'string'
      || params.ffmpegEncodersOutput.length > 200_000
      || params.ffmpegEncodersOutput.split('\n').length > 5_000
      || INVISIBLE.test(params.ffmpegEncodersOutput.replaceAll('\n', ''))
      || sensitiveHit87(params.ffmpegEncodersOutput)
      || GUARANTEE.test(params.ffmpegEncodersOutput)
      || CLEARANCE.test(params.ffmpegEncodersOutput)
      || INJECTION.test(params.ffmpegEncodersOutput)
      || HARDWARE_ENCODERS.length !== 4
      || !HARDWARE_ENCODERS.every((e, i) => e === KNOWN_ENCODERS[i])
      || 'available' in params || 'encoder' in params) {
      return block(['desktop encoder corrupt/echo/unbounded — owner parseFfmpegEncoders accepts audio-flag lines, misses a trailing-description-less final line, admits guarantee-phone names into an unbounded set, selectEncoder treats DARWIN/unknown platforms as Linux and a string available as empty while still reporting selected libx264, encoderArgs silently maps unknown encoders to libx264, HARDWARE_ENCODERS is mutable, and getters throw guarantee-phone echo']);
    }
    const parsed = parseFfmpegEncoders(params.ffmpegEncodersOutput);
    if (parsed.size > 1_000
      || ![...parsed].every((n) => /^[a-z0-9_]{1,40}$/.test(n)
        && n.replace(/\D/g, '').length < 9)) {
      return block(['desktop encoder withheld — parsed encoder names corrupt']);
    }
    const status = selectEncoder(params.platform as string, parsed);
    if (!status.available.length
      || !status.available.every((e) => KNOWN_ENCODERS.includes(e))
      || status.selected !== status.available[0]
      || status.hardware !== (status.selected !== 'libx264')) {
      return block(['desktop encoder withheld — no usable H.264 encoder, refusing the selected-libx264 empty state']);
    }
    const args = encoderArgs(status.selected);
    if (args[0] !== '-c:v' || args[1] !== status.selected) {
      return block(['desktop encoder withheld — encoder args corrupt']);
    }
    const value = {
      platform: params.platform, available: status.available,
      selected: status.selected, hardware: status.hardware,
      label: status.label, args,
    };
    if (!outGate(value, 10_000)) return block(['desktop encoder withheld']);
    return pass(value, ['dry encoder plan only — no ffmpeg exec or encode; hardware presence is not a runtime guarantee, libx264 retry stays required']);
  }, 'desktop encoder corrupt (throwing input) — withheld');
}

export const BATCH87_OWNER_FIXES: string[] = [
  '1. desktop/main: set autoInstallOnAppQuit=false until builds are signed and install only on the explicit restart approval (today a downloaded unsigned update installs on quit, bypassing the IPC approval check); cap concurrent extractSegment runs (1, queue or refuse) and rate-limit checkForUpdates/openVideoFile (unbounded parallel 30-min ffmpeg runs and dialog/update spam today); cap waitForServer handshake response bytes and destroy over-cap sockets (unbounded chunk buffering from a port squatter today); drop the All-files dialog filter or re-check extension + size cap after pick before allowlist.add (any file at any size is allowlisted today); finite/bound probeFile duration/width/height and screen codec strings (NaN/Infinity duration and verbatim codecs today); log plainFfmpegError without raw err/paths; invalidate encoderCache on failure/platform change; guard createWindow against concurrent calls double-spawning server/windows; bind assertTrustedSender to the main window webContents, not senderFrame URL alone.',
  '2. server/qualityCopy: screen every provider field before return — hook/captions/voiceLines/critique/provider/model/quotaDisclosures through sensitive/guarantee/clearance/injection gates incl. digit-script folding and spelled numbers (all pass length-sliced only today); require captions.length and voiceLines.length === sceneCount and every entry a string (count mismatch and String() coercion to [object Object] today); reject non-finite critique scores (NaN survives the clamp today); bound and screen title/topic/contextNote before prompt interpolation and integer/bound sceneCount and totalDurationSec (unbounded prompt injection and NaN interpolation today); enforce the hook word cap and voice-line no-digits in code, not just the prompt; validate input before the provider-configured early return so caller bugs are not masked as null.',
  '3. desktop/preload: validate every bridge argument in preload before invoke — path must be a string, extractSegment req a plain object with exactly path/startSec/endSec finite numbers, no extra fields (verbatim forwarding today); typeof-check the onUpdateState callback, cap/dedupe listeners and make unsubscribe idempotent (unguarded cb(state) and listener accumulation today); keep installUpdate/checkForUpdates/openVideoFile behind the same explicit-approval/rate-limit contract as main so any renderer script cannot drive them freely.',
  '4. desktop/encoder: parseFfmpegEncoders must require the video flag (V, not A/S), accept a final line without trailing description, bound output lines/names and screen names (audio-flag lines, missed final line, guarantee-phone names and a 200k-name set today); selectEncoder must exact-match platform (DARWIN/unknown fall through to the Linux order offering VideoToolbox today), require a Set/array of strings (a string available silently empties today) and report selected=null in the empty state instead of libx264; encoderArgs must refuse unknown encoders instead of silently returning libx264 args; freeze HARDWARE_ENCODERS (push succeeds today); fail closed on getters (guarantee-phone throw echo today).',
];

export type Batch87QuotaLane = 'critique' | 'generation';
export interface Batch87QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch87QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch87QuotaLane[], licenceNote: string): Batch87QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH87_HUNT_QUALITY_SPECS: Batch87QualitySpec[] = [
  spec('kingfisher-dive-splash-reveal', 'hook/creator material',
    ['critique'], 'creator-owned kingfisher footage; any stock licence verbatim, never cleared'),
  spec('snowdrop-bell-nod-reveal', 'retention/sound-off',
    ['generation', 'critique'], 'creator-owned snowdrop footage; any stock licence verbatim, never cleared'),
  spec('tidepool-anemone-open-reveal', 'hook/saveability',
    ['critique'], 'creator-owned tidepool footage; any stock licence verbatim, never cleared'),
  spec('pinecone-scale-spread-reveal', 'originality/retention',
    ['critique'], 'creator-owned pinecone footage; any stock licence verbatim, never cleared'),
];
