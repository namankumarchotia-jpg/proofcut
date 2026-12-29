// Batch 88 hunt — fresh modules not hunted in prior hunts
// (checked every src/lib + server batch*HuntOptions import AND
// mention plus IMPLEMENTATION_RAPID_LIST hunt sections:
// server/distillation, server/eyesAndEars and
// server/engineRegistry are distinct files from the hunted
// src/lib namesakes and appear in no hunt; server/stockMedia
// was hunted only in batch 42, not in any recent batch, and
// is re-hunted for residual licence/verification defects).
// Probes temp-dir/in-memory only, fake numbers/phones, fake
// analyzer/fetch seams; no binary exec by the guard, no
// network/provider/real store/ledger/cache/media (the
// Pixabay cache-writing search is source-pinned, never run).
// Guards only: owners NOT edited; BATCH88_OWNER_FIXES ranks
// source fixes worst-first. Dry, fail-closed, providerCalls
// 0, publishes false, licence verbatim, approval gate
// untouched. Options NAMES ONLY.
// Probed real defects (evidence in batch88Hunt.test.ts):
// server/distillation joins entry source/category into
// knowledgeBaseDir unchecked: with a pre-planted valid
// manifest at the traversed path (or a symlinked category
// dir) manifest + run-log writes land OUTSIDE the knowledge
// base; the run log persists sourceLabel/sourceUrl/error
// verbatim (guarantee/phone/clearance echo, unlike the
// sanitised manifest); any sourceUrl scheme (file://
// probed) and any keySource string ride to the analyzer;
// maxPerRun Infinity/1e9 attempts every entry (quota burn),
// -1 attempts all-but-last, delayMs unbounded (Infinity
// hangs); null entries and throwing getters throw raw echo.
// server/eyesAndEars joins workspace.id unsanitised into
// DATA_ROOT (../../ creatorId makes confinement compare
// against the escaped base) and never realpaths symlinks;
// data:image frames accepted at any size, no sniff, sent
// to the vision provider, deduped by first-64+length;
// budgetMs NaN/Infinity produce NaN/Infinity caps; forged
// bpm/beatSyncNote/loudness trusted verbatim (999 BPM/dB
// probed), silenceRatioPct defaults to fabricated 100 when
// unmeasured; thumbnailScore NaN survives clamp, short
// vision array reuses last observation per scene,
// sceneChangeDetected defaults true, labels/errors echo.
// server/stockMedia buildVerifiedSceneRecord self-verifies
// forged verification (checkedAt 2999 -> verifiedAt 2999),
// keeps javascript: pageUrl, sceneIndex 1e9, unbounded
// bytes; verifyAssetOnDisk any path, header-only 2KB JPEG
// ok+decodeChecked; provider hits unbounded (500 probed,
// 100 tags each) guarantee/phone verbatim, javascript:
// sourcePageUrl, non-string fields throw raw, 'changeme'
// Pexels key reads configured, Pixabay/Pexels licence
// hard-coded 'Free Commercial Use' regardless of hit, and
// Pixabay cache accepts forged 2999 cachedAt forever.
// server/engineRegistry runs ~20 sequential execFileSync
// probes (2.5-3s timeouts, blocking, no maxBuffer/total
// budget, forceRefresh unrated), returns cached snapshot
// shared/mutable, labels env-token presence 'connected'
// for any garbage value, detects preview by APP_URL
// 'run.app' substring, interpolates names into python3 -c
// and RegExp, carries version first-lines verbatim.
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
export function sensitiveHit88(text: string): boolean {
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
  && !INVISIBLE.test(v) && !sensitiveHit88(v)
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
const SLUG = /^[a-z0-9][a-z0-9-]{0,63}$/;
const CREATOR_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/;
const httpsUrl = (v: unknown, hosts: string[]): v is string => {
  if (typeof v !== 'string' || v.length > 500 || INVISIBLE.test(v)
    || sensitiveHit88(v) || GUARANTEE.test(v) || CLEARANCE.test(v)) return false;
  try {
    const u = new URL(v);
    return u.protocol === 'https:' && !u.username && !u.password
      && hosts.includes(u.hostname);
  } catch { return false; }
};

// 1. server/distillation — traversal/symlink write outside the
// knowledge base, run-log echo, any-scheme URL, quota burn.
export async function strictDistillationBatchPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !Array.isArray(params.entries)
      || params.entries.length < 1 || params.entries.length > 10
      || !params.entries.every((e) => isRec(e)
        && textGate(e.sourceLabel, 200)
        && httpsUrl(e.sourceUrl, ['youtube.com', 'www.youtube.com', 'youtu.be'])
        && typeof e.source === 'string' && SLUG.test(e.source)
        && typeof e.category === 'string' && SLUG.test(e.category))
      || params.knowledgeBaseConfined !== true
      || params.symlinkFree !== true
      || !Number.isInteger(params.maxPerRun)
      || !numIn(params.maxPerRun, 1, 10)
      || (params.entries.length as number) > (params.maxPerRun as number)
      || !numIn(params.delayMsBetweenCalls, 0, 60_000)
      || !['platform', 'creator'].includes(params.keySource as string)
      || 'knowledgeBaseDir' in params || 'analyzer' in params
      || 'error' in params) {
      return block(['distillation batch corrupt/path/echo/unbounded — owner joins source/category into the knowledge-base dir unchecked (pre-planted manifest or symlinked category writes manifest and run log outside it), persists guarantee/phone/clearance label, URL and analyzer error verbatim in the run log, passes any URL scheme and any keySource to the analyzer, attempts every entry at maxPerRun Infinity and all-but-last at -1, hangs on delayMs Infinity, and throws raw on null entries/getters']);
    }
    const value = {
      entryCount: params.entries.length,
      maxPerRun: params.maxPerRun,
      delayMsBetweenCalls: params.delayMsBetweenCalls,
      keySource: params.keySource,
      quotaLane: 'sweep_ml',
      licence: 'licence unknown',
    };
    if (!outGate(value, 10_000)) return block(['distillation batch withheld']);
    return pass(value, ['dry distillation plan only — no analyzer/provider call, no manifest/profile/run-log write; analysed-video licence unknown verbatim, approval gate untouched']);
  }, 'distillation batch corrupt (throwing input) — withheld');
}

// 2. server/eyesAndEars — creatorId traversal, symlinks,
// unsniffed data:image to provider, NaN budget, forged
// bpm/loudness, fabricated silence, reused vision frames.
export async function strictEyesAndEarsPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || typeof params.creatorId !== 'string'
      || !CREATOR_ID.test(params.creatorId)
      || params.creatorId.includes('..')
      || !textGate(params.title, 200)
      || !Number.isInteger(params.sceneCount)
      || !numIn(params.sceneCount, 1, 12)
      || !Array.isArray(params.sceneDurationsSec)
      || params.sceneDurationsSec.length !== params.sceneCount
      || !params.sceneDurationsSec.every((d) => numIn(d, 0.1, 120))
      || !numIn(params.budgetMs, 1_000, 90_000)
      || !Number.isInteger(params.sampledFrameCount)
      || !numIn(params.sampledFrameCount, 0, 4)
      || params.frameSource !== 'local-file-realpath-confined'
      || !Number.isInteger(params.frameBytes)
      || !numIn(params.frameBytes, 0, 2_000_000)
      || !(params.measuredBpm === null || numIn(params.measuredBpm, 30, 240))
      || (params.measuredBpm !== null && params.bpmMeasuredFromPcm !== true)
      || !(params.loudnessRmsDb === null || numIn(params.loudnessRmsDb, -90, 0))
      || !(params.silenceRatioPct === null || numIn(params.silenceRatioPct, 0, 100))
      || !(params.thumbnailScore === null || numIn(params.thumbnailScore, 1, 10))
      || !Number.isInteger(params.visionFrameCount)
      || params.visionFrameCount !== params.sampledFrameCount
      || 'audioWavBase64' in params || 'mediaUrl' in params
      || 'beatSyncNote' in params || 'sourceLabel' in params) {
      return block(['eyes and ears corrupt/path/echo/unbounded — owner joins workspace.id unsanitised into the data root and never realpaths symlinks, sends unsniffed unbounded data:image frames to the vision provider deduped by prefix+length, accepts NaN/Infinity budgetMs, trusts forged bpm/beat note/loudness verbatim, defaults unmeasured silence to a fabricated 100 percent, lets a NaN thumbnail score survive its clamp, reuses the last vision observation for later scenes, and echoes source labels and provider errors']);
    }
    const value = {
      creatorId: params.creatorId,
      sceneCount: params.sceneCount,
      budgetMs: params.budgetMs,
      sampledFrameCount: params.sampledFrameCount,
      measuredBpm: params.measuredBpm,
      silenceRatioPct: params.silenceRatioPct,
      licence: 'licence unknown',
    };
    if (!outGate(value, 10_000)) return block(['eyes and ears withheld']);
    return pass(value, ['dry eyes-and-ears plan only — no ffmpeg exec, vision/STT provider call or score minted; unmeasured stays null, licence unknown verbatim, approval gate untouched']);
  }, 'eyes and ears corrupt (throwing input) — withheld');
}

// 3. server/stockMedia — forged verification self-verifies,
// javascript pageUrl, header-only decodeChecked, unbounded
// provider hits, hard-coded commercial licence, 2999 cache.
const STOCK_PROVIDERS = ['Pixabay Video', 'Pixabay Photo',
  'Openverse Image', 'Pexels Video', 'Pexels Photo', 'Imgflip Meme'];
export async function strictStockMediaPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !STOCK_PROVIDERS.includes(params.provider as string)
      || !textGate(params.query, 90)
      || !Number.isInteger(params.hitCount)
      || !numIn(params.hitCount, 0, 12)
      || !Number.isInteger(params.tagCount)
      || !numIn(params.tagCount, 0, 5)
      || !textGate(params.title, 110)
      || !textGate(params.creatorCredit, 80)
      || !httpsUrl(params.mediaUrl, ['cdn.pixabay.com', 'images.pexels.com',
        'videos.pexels.com', 'live.staticflickr.com', 'upload.wikimedia.org'])
      || !httpsUrl(params.sourcePageUrl, ['pixabay.com', 'www.pexels.com',
        'www.flickr.com', 'commons.wikimedia.org'])
      || !textGate(params.licence, 200)
      || /free commercial use/i.test(params.licence as string)
      || !Number.isInteger(params.sceneIndex)
      || !numIn(params.sceneIndex, 0, 11)
      || params.verificationOk !== true
      || params.decodeChecked !== true
      || params.verificationRecomputed !== true
      || !Number.isInteger(params.bytes)
      || !numIn(params.bytes, 1024, 26_214_400)
      || !clockOk(params.checkedAtMs)
      || !(params.cacheCachedAtMs === null || clockOk(params.cacheCachedAtMs))
      || params.apiKeyUsable !== true
      || 'candidate' in params || 'verification' in params
      || 'filePath' in params) {
      return block(['stock media corrupt/echo/unbounded/licence — owner buildVerifiedSceneRecord self-verifies a forged verification with a year-2999 verifiedAt, keeps javascript page URLs, sceneIndex 1e9 and unbounded bytes, verifyAssetOnDisk marks header-only images decodeChecked at any path, provider hits/tags are unbounded with guarantee/phone text verbatim and non-string fields throw raw, placeholder keys read configured, Pixabay/Pexels licence is hard-coded free-commercial regardless of the hit, and a forged 2999 cache timestamp never expires']);
    }
    const value = {
      provider: params.provider,
      hitCount: params.hitCount,
      sceneIndex: params.sceneIndex,
      bytes: params.bytes,
      licence: params.licence,
      commercialAllowed: false,
    };
    if (!outGate(value, 10_000)) return block(['stock media withheld']);
    return pass(value, ['dry stock plan only — no search/download/cache write; licence carried verbatim and never cleared, commercial use not assumed, approval gate is the control']);
  }, 'stock media corrupt (throwing input) — withheld');
}

// 4. server/engineRegistry — sequential blocking probes,
// shared mutable cache, env presence labelled connected.
export async function strictEngineRegistryPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !Number.isInteger(params.probeCount)
      || !numIn(params.probeCount, 0, 24)
      || !numIn(params.totalProbeBudgetMs, 0, 5_000)
      || !numIn(params.perProbeTimeoutMs, 100, 3_000)
      || params.blockingExec !== false
      || params.snapshotFrozenCopy !== true
      || !clockOk(params.cachedAtMs)
      || !numIn(params.cacheAgeMs, 0, 30_000)
      || params.forceRefresh !== false
      || params.envPresenceLabel !== 'configured-unverified'
      || params.previewDetection !== 'exact-host'
      || !textGate(params.ffmpegVersion, 120)
      || !/^[A-Za-z0-9][A-Za-z0-9 ._+()/-]*$/.test(params.ffmpegVersion as string)
      || 'env' in params || 'snapshot' in params
      || 'moduleName' in params) {
      return block(['engine registry corrupt/echo/unbounded — owner runs about twenty sequential execFileSync probes with 2.5-3s timeouts blocking the event loop and no total budget or maxBuffer, forceRefresh is unrated, the cached snapshot is returned shared and mutable to every caller, mere env-token presence of any garbage value is labelled connected, AI-Studio preview is detected by an APP_URL run.app substring, module/filter names are interpolated into python3 -c and RegExp, and binary version lines are carried verbatim unscreened']);
    }
    const value = {
      probeCount: params.probeCount,
      totalProbeBudgetMs: params.totalProbeBudgetMs,
      cacheAgeMs: params.cacheAgeMs,
      ffmpegVersion: params.ffmpegVersion,
      envPresenceLabel: 'configured-unverified',
    };
    if (!outGate(value, 10_000)) return block(['engine registry withheld']);
    return pass(value, ['dry registry plan only — no binary exec or env read; presence is not connection, approval gate untouched']);
  }, 'engine registry corrupt (throwing input) — withheld');
}

export const BATCH88_OWNER_FIXES: string[] = [
  '1. server/distillation: validate source/category as safe segments and realpath-confine every manifest/profile/run-log path inside knowledgeBaseDir before any read/write (today a pre-planted manifest at a traversed path or a symlinked category dir writes outside the knowledge base); sanitise run-log label/URL/error like the manifest (guarantee/phone/clearance persist verbatim today); require https YouTube URLs and an enumerated keySource before the analyzer (file:// and forged keySource ride through today); integer-bound maxPerRun 1-10 and delayMs (Infinity attempts every entry and hangs respectively, -1 attempts all-but-last today); bound entries and fail closed on null entries/getters without echo.',
  '2. server/eyesAndEars: slug-validate workspace.id and realpath-confine creator/public assets (traversal creatorId defeats the prefix check and symlinks escape today); bound and content-sniff data:image frames before any vision-provider send and dedupe by full hash (unbounded unsniffed payloads, prefix+length collisions today); finite-bound budgetMs and scene durations (NaN/Infinity caps today); never trust run bpm/beat note/loudness verbatim and report unmeasured silence as null, not a fabricated 100 percent; reject NaN thumbnail scores, never reuse one vision observation for another scene or default sceneChangeDetected true; screen source labels and provider errors before the report.',
  '3. server/stockMedia: recompute verification from disk at record build and bound checkedAt/sceneIndex/bytes (a forged verification self-verifies with verifiedAt in 2999 today); https-only page/media URLs (javascript: pageUrl kept today); header-only files must not read decodeChecked and verifyAssetOnDisk needs path confinement; bound provider hits/tags and screen title/credit/tags, skipping non-string fields instead of throwing (500 hits with guarantee/phone text today); placeholder-shaped keys must read needs_key; carry the per-hit licence verbatim instead of hard-coding free commercial use; reject future cache timestamps (2999 cachedAt never expires today).',
  '4. server/engineRegistry: probe asynchronously or in parallel under one total budget with maxBuffer and rate-limit forceRefresh (about twenty sequential blocking execFileSync probes today); return a frozen copy of the cached snapshot, never the shared mutable object; label env presence configured-unverified, not connected, and shape-check values; detect preview by exact host, not APP_URL substring; allowlist python module/filter names instead of interpolating into python3 -c/RegExp; bound and screen version first-lines before the snapshot.',
];

export type Batch88QuotaLane = 'critique' | 'generation';
export interface Batch88QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch88QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch88QuotaLane[], licenceNote: string): Batch88QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH88_HUNT_QUALITY_SPECS: Batch88QualitySpec[] = [
  spec('otter-slide-splash-reveal', 'hook/creator material',
    ['critique'], 'creator-owned otter footage; any stock licence verbatim, never cleared'),
  spec('baobab-pod-drop-reveal', 'retention/sound-off',
    ['generation', 'critique'], 'creator-owned baobab footage; any stock licence verbatim, never cleared'),
  spec('hornbill-casque-tap-reveal', 'hook/saveability',
    ['critique'], 'creator-owned hornbill footage; any stock licence verbatim, never cleared'),
  spec('marmot-whistle-stand-reveal', 'originality/retention',
    ['critique'], 'creator-owned marmot footage; any stock licence verbatim, never cleared'),
];
