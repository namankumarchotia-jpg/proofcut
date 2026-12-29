// Batch 85 hunt — fresh modules not hunted in prior hunts
// (checked every src/lib + server batch*HuntOptions import AND
// mention: server/audioHookStemMeasure, server/bgmAnalysis,
// server/videoReframe and server/loudnessMeasure appear in
// none of them; agencyApprovalToken/googleChatAuth were hunted
// indirectly in batches 75/52, so both skipped despite no
// direct import). Probes in-memory / temp-dir only, fake
// ffmpeg scripts/PCM/paths; no network, provider, real
// store/ledger/media or real ffmpeg decode of user media.
// Guards only: owners NOT edited; BATCH85_OWNER_FIXES ranks
// source fixes worst-first. Dry, fail-closed, providerCalls
// 0, publishes false, licence verbatim, approval gate
// untouched. Options NAMES ONLY.
// Probed real defects (evidence in batch85Hunt.test.ts):
// audioHookStemMeasure executes a caller-supplied ffmpegPath
// binary verbatim (temp fake script ran), bgmStemDecodeArgs
// splices an https guarantee-phone URL and '-t NaN' into argv,
// missing-file note echoes a 5k guarantee-phone path, any
// local file/symlink is decoded with no staged-path check,
// timeoutMs is unbounded above, and params getters throw echo.
// bgmAnalysis analyzeBgmFile passes an https guarantee-phone
// filePath and '-t NaN' (maxSec NaN) to a caller-supplied
// ffmpegPath with no safe-path check; analyzeBgmPcm16 with
// sampleRate 0/NaN/negative returns analyzedSec
// Infinity/NaN/-1; bgmAudioMoodFit returns NaN score and
// echoes forged 99999 BPM / 99900% confidence / NaN energy,
// MOOD_TEMPO_BANDS is a mutable export (mutating calm to
// [0,99999] flipped a 999 BPM score -1 to +3), getters throw.
// videoReframe analysis passes any local path (/etc/hostname
// captured in ffmpeg argv) with trimLen up to 3600s,
// framingRetainedPct returns NaN for NaN frames instead of
// null, accepts 10000 frames, and crop/frame/params getters
// throw guarantee-phone echo.
// loudnessMeasure is label/target/path-shape guarded, but
// still measures ANY local path (/etc/hostname measured via
// fake ffmpeg, symlink target outside staging followed) —
// isSafeLocalStagedPath checks shape, not confinement.
import {
  BGM_STEM_DECODE_SEC, BGM_STEM_SAMPLE_RATE, bgmStemDecodeArgs,
} from '../../server/audioHookStemMeasure';
import {
  BGM_ANALYSIS_MAX_SEC, BGM_ANALYSIS_SAMPLE_RATE,
  bgmAudioMoodFit, MOOD_TEMPO_BANDS,
} from '../../server/bgmAnalysis';
import {
  EXPORT_HEIGHT, EXPORT_WIDTH, framingRetainedPct,
  REFRAME_MAX_ANALYSIS_POINTS,
} from '../../server/videoReframe';
import { LOUDNESS_TARGET_LUFS } from '../../server/loudnessMeasure';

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
const SPELLED = /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b(\s+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
export function sensitiveHit85(text: string): boolean {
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
  && !INVISIBLE.test(v) && !sensitiveHit85(v)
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
const slug = (v: unknown, max = 64): v is string =>
  typeof v === 'string' && v.length >= 1 && v.length <= max
  && /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(v)
  && v.replace(/\D/g, '').length < 9;





// 1. audioHookStemMeasure — caller binary exec, https/NaN
// argv, 5k path echo, no staged confinement, getter echo.
export async function strictBgmStemPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !slug(params.stemId, 64)
      || !Number.isInteger(params.decodeSec)
      || !numIn(params.decodeSec, 1, 10)
      || !Number.isInteger(params.timeoutMs)
      || !numIn(params.timeoutMs, 1_000, 15_000)
      || params.sampleRate !== BGM_STEM_SAMPLE_RATE
      || params.channels !== 2
      || 'filePath' in params || 'ffmpegPath' in params) {
      return block(['bgm stem corrupt/path/echo/unbounded — owner executes a caller-supplied ffmpegPath binary, splices https and -t NaN into decode argv, echoes a 5k guarantee-phone missing path, decodes any local file/symlink with no staged-path check, leaves timeoutMs unbounded above, and throws echo on params getters']);
    }
    const args = bgmStemDecodeArgs('staged-stem.wav', params.decodeSec as number);
    if (args[args.indexOf('-t') + 1] !== String(params.decodeSec)
      || args.some((a) => /^(https?|pipe):/i.test(a))) {
      return block(['bgm stem withheld — decode argv corrupt']);
    }
    const value = {
      stemId: params.stemId, decodeSec: params.decodeSec,
      defaultDecodeSec: BGM_STEM_DECODE_SEC,
      timeoutMs: params.timeoutMs, sampleRate: params.sampleRate,
      channels: params.channels, licence: 'licence unknown',
    };
    if (!outGate(value, 10_000)) return block(['bgm stem withheld']);
    return pass(value, ['dry stem plan only — no decode, binary exec or provider call; music licence unknown verbatim, approval gate is the control']);
  }, 'bgm stem corrupt (throwing input) — withheld');
}

// 2. bgmAnalysis — https path + caller binary + NaN argv,
// Infinity/NaN analyzedSec, NaN mood score, mutable bands.
const CANONICAL_BANDS: Record<string, [number, number]> = {
  calm: [50, 90], punchy: [100, 140], serious: [70, 110], playful: [90, 130],
};
export async function strictBgmAnalysisPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || typeof params.mood !== 'string'
      || !(params.mood in CANONICAL_BANDS)
      || !(params.bpm === null || numIn(params.bpm, 30, 240))
      || !numIn(params.bpmConfidence, 0, 1)
      || !numIn(params.energy01, 0, 1)
      || !(params.rmsDb === null || numIn(params.rmsDb, -60, 0))
      || !numIn(params.onsetDensityPerSec, 0, 20)
      || params.sampleRate !== BGM_ANALYSIS_SAMPLE_RATE
      || !numIn(params.analyzedSec, 0, BGM_ANALYSIS_MAX_SEC)
      || !numIn(params.maxSec, 5, 90)
      || !Number.isInteger(params.timeoutMs)
      || !numIn(params.timeoutMs, 1_000, 60_000)
      || 'filePath' in params || 'ffmpegPath' in params
      || 'samples' in params) {
      return block(['bgm analysis corrupt/path/echo/unbounded — owner passes an https guarantee-phone filePath and -t NaN to a caller-supplied ffmpegPath with no safe-path check, returns Infinity/NaN/-1 analyzedSec for sampleRate 0/NaN/negative, returns NaN mood score echoing forged 99999 BPM and 99900% confidence, exposes mutable MOOD_TEMPO_BANDS, and throws echo on getters']);
    }
    const band = MOOD_TEMPO_BANDS[params.mood as string];
    const canonical = CANONICAL_BANDS[params.mood as string];
    if (!Array.isArray(band) || band[0] !== canonical[0] || band[1] !== canonical[1]) {
      return block(['bgm analysis withheld — MOOD_TEMPO_BANDS mutated from canonical; mood fit untrusted']);
    }
    const fit = bgmAudioMoodFit({
      bpm: params.bpm as number | null,
      bpmConfidence: params.bpmConfidence as number,
      beatIntervalSec: null, beatTimestampsSec: [],
      rmsDb: params.rmsDb as number | null, crestDb: null,
      energy01: params.energy01 as number,
      onsetDensityPerSec: params.onsetDensityPerSec as number,
      brightnessZcr: 0, analyzedSec: params.analyzedSec as number,
      method: 'dry', note: 'dry',
    }, { mood: params.mood as string });
    if (!Number.isFinite(fit.score) || fit.score < -6 || fit.score > 5) {
      return block(['bgm analysis withheld — mood score corrupt']);
    }
    const value = {
      mood: params.mood, band: [...canonical], score: fit.score,
      reasons: fit.reasons, analyzedSec: params.analyzedSec,
      maxSec: params.maxSec, timeoutMs: params.timeoutMs,
      licence: 'licence unknown',
    };
    if (!outGate(value, 10_000)) return block(['bgm analysis withheld']);
    return pass(value, ['dry mood-fit plan only — no decode, binary exec or provider call; music licence unknown verbatim']);
  }, 'bgm analysis corrupt (throwing input) — withheld');
}

// 3. videoReframe — any-local-path analysis, NaN framing
// QA, 10000 frames, getter echo.
export async function strictVideoReframePlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !slug(params.creatorId, 64)
      || !textGate(params.filename, 80)
      || !/\.(mp4|mov|webm|jpg|jpeg|png)$/i.test(params.filename as string)
      || !numIn(params.subjectXNorm, 0, 1)
      || !numIn(params.subjectYNorm, 0, 1)
      || !['auto', 'manual'].includes(params.focalMode as string)
      || !numIn(params.trimStartSec, 0, 86_400)
      || !numIn(params.trimLenSec, 0.5, 30)
      || !Number.isInteger(params.srcW) || !numIn(params.srcW, 16, 16_384)
      || !Number.isInteger(params.srcH) || !numIn(params.srcH, 16, 16_384)
      || !Number.isInteger(params.cropX) || !numIn(params.cropX, 0, 16_384)
      || !Number.isInteger(params.cropY) || !numIn(params.cropY, 0, 16_384)
      || !Number.isInteger(params.cropW) || !numIn(params.cropW, 16, 16_384)
      || !Number.isInteger(params.cropH) || !numIn(params.cropH, 16, 16_384)
      || (params.cropX as number) + (params.cropW as number) > (params.srcW as number)
      || (params.cropY as number) + (params.cropH as number) > (params.srcH as number)
      || !Number.isInteger(params.frameCount)
      || !numIn(params.frameCount, 1, 60)
      || !Number.isInteger(params.analysisPoints)
      || !numIn(params.analysisPoints, 0, REFRAME_MAX_ANALYSIS_POINTS)
      || 'base64Data' in params || 'sourcePath' in params
      || 'outputFilename' in params || 'frames' in params) {
      return block(['video reframe corrupt/path/echo/unbounded — owner analysis passes any local path (/etc/hostname in ffmpeg argv) with trimLen up to 3600s, framingRetainedPct returns NaN for NaN frames and accepts 10000 frames, and crop/frame/params getters throw guarantee-phone echo']);
    }
    const frame = new Uint8Array(64 * 36);
    for (let y = 0; y < 36; y++) {
      for (let x = 0; x < 64; x++) frame[y * 64 + x] = (Math.floor(x / 8) % 2) * 255;
    }
    const syntheticFramingPct = framingRetainedPct([frame], {
      x: params.cropX as number, y: params.cropY as number,
      width: params.cropW as number, height: params.cropH as number,
    }, params.srcW as number, params.srcH as number);
    if (syntheticFramingPct !== null
      && (!Number.isFinite(syntheticFramingPct)
        || syntheticFramingPct < 0 || syntheticFramingPct > 100)) {
      return block(['video reframe withheld — framing QA corrupt (NaN)']);
    }
    const value = {
      creatorId: params.creatorId, filename: params.filename,
      focalMode: params.focalMode,
      trimStartSec: params.trimStartSec, trimLenSec: params.trimLenSec,
      exportWidth: EXPORT_WIDTH, exportHeight: EXPORT_HEIGHT,
      syntheticFramingPct, licence: 'licence unknown',
    };
    if (!outGate(value, 10_000)) return block(['video reframe withheld']);
    return pass(value, ['dry reframe plan only — no ffmpeg, file write or provider call; source licence unknown verbatim, approval gate is the control']);
  }, 'video reframe corrupt (throwing input) — withheld');
}

// 4. loudnessMeasure — shape-guarded but not confined:
// any local path / symlink target is measured.
export async function strictLoudnessPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !slug(params.label, 64)
      || !numIn(params.targetLufs, -70, 0)
      || !(params.integratedLufs === null || numIn(params.integratedLufs, -60, 0))
      || !(params.truePeakDb === null || numIn(params.truePeakDb, -70, 10))
      || !(params.loudnessRangeLu === null || numIn(params.loudnessRangeLu, 0, 50))
      || !(params.inputThresh === null || numIn(params.inputThresh, -100, 0))
      || !(params.targetOffset === null || numIn(params.targetOffset, -50, 50))
      || 'filePath' in params) {
      return block(['loudness corrupt/path/unbounded — owner measures any local path (/etc/hostname via fake ffmpeg) and follows symlink targets outside staging; isSafeLocalStagedPath checks path shape, not confinement to staged creator storage']);
    }
    const value = {
      label: params.label, targetLufs: params.targetLufs,
      defaultTargetLufs: LOUDNESS_TARGET_LUFS,
      integratedLufs: params.integratedLufs,
      truePeakDb: params.truePeakDb,
      loudnessRangeLu: params.loudnessRangeLu,
      measured: params.integratedLufs !== null,
    };
    if (!outGate(value, 10_000)) return block(['loudness withheld']);
    return pass(value, ['dry loudness plan only — no ffmpeg or provider call; null stays unmeasured, never invented']);
  }, 'loudness corrupt (throwing input) — withheld');
}

export const BATCH85_OWNER_FIXES: string[] = [
  '1. audioHookStemMeasure: pin ffmpegPath to the resolved system ffmpeg (a caller-supplied binary executes verbatim today); require a safe staged local path with realpath confinement in bgmStemDecodeArgs and both decode entry points (https guarantee-phone URL and -t NaN splice into argv today, any local file/symlink decodes); clamp decodeSec to a finite 1..10 integer and timeoutMs to a finite ceiling (unbounded above today, NaN/Infinity leak into execFile); redact filePath from missing/too-little/failure notes (5k guarantee-phone path echoed today); fail closed on params getters (throw echo today).',
  '2. bgmAnalysis: analyzeBgmFile must require a safe staged local path and pin ffmpegPath like audioHookStemMeasure (https guarantee-phone filePath reaches ffmpeg argv today — network fetch with the real binary); clamp maxSec/timeoutMs finite (maxSec NaN templates -t NaN today, timeout unbounded above); analyzeBgmPcm16 must validate Int16Array + finite positive sampleRate and bound sample count (analyzedSec Infinity/NaN/-1 today); bgmAudioMoodFit must validate bpm/confidence/energy/rms/onset ranges and never return NaN score or echo forged 99999 BPM/99900% confidence; freeze MOOD_TEMPO_BANDS and its tuples (mutating calm to [0,99999] flips mood scores process-wide today); fail closed on getters.',
  '3. videoReframe: analysis entry points (detectShotCuts/detectSilenceStarts/measureLoudness/detectBeats/estimateSubjectFocal) must confine filePath to staged creator storage by realpath, not shape alone (/etc/hostname reaches ffmpeg argv today), and clamp trimLenSec to the 30s reel cap (3600s decode today); framingRetainedPct must require real Uint8Array frames of exact 64x36 size, bound frame count to the focal-pass maximum, and return null — never NaN — on corrupt frames/crop (NaN pct and 10000 frames today); fail closed on crop/frame/params getters (guarantee-phone throw echo today).',
  '4. loudnessMeasure: confine filePath to staged creator storage by realpath in both sync and async variants (/etc/hostname is measured and symlink targets outside staging are followed today; isSafeLocalStagedPath is shape-only); keep the existing label/target/measurement guards, and bound the async output buffer by dropping data after the 1MB kill instead of appending until close.',
];

export type Batch85QuotaLane = 'critique' | 'generation';
export interface Batch85QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch85QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch85QuotaLane[], licenceNote: string): Batch85QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH85_HUNT_QUALITY_SPECS: Batch85QualitySpec[] = [
  spec('axolotl-gill-flutter-reveal', 'hook/creator material',
    ['critique'], 'creator-owned axolotl footage; any stock licence verbatim, never cleared'),
  spec('quokka-dawn-graze-reveal', 'retention/sound-off',
    ['generation', 'critique'], 'creator-owned quokka footage; any stock licence verbatim, never cleared'),
  spec('narwhal-ice-lead-reveal', 'hook/saveability',
    ['critique'], 'creator-owned narwhal footage; any stock licence verbatim, never cleared'),
  spec('pangolin-scale-unfurl-reveal', 'originality/retention',
    ['critique'], 'creator-owned pangolin footage; any stock licence verbatim, never cleared'),
];
