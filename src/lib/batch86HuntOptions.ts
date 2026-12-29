// Batch 86 hunt — fresh modules not hunted in prior hunts
// (checked every src/lib + server batch*HuntOptions import AND
// mention: server/serverRender, desktop/security,
// desktop/allowlist and desktop/updater appear in none of
// them; serverRender only got batch-82 residual builder
// bounds, never a hunt). Probes in-memory / temp-dir only,
// fake numbers/phones, pure functions + one temp-dir data-URL
// write; no binary exec (fake seams only — none needed), no
// network/provider/real store/ledger/media. Guards only:
// owners NOT edited; BATCH86_OWNER_FIXES ranks source fixes
// worst-first. Dry, fail-closed, providerCalls 0, publishes
// false, licence verbatim, approval gate untouched.
// Options NAMES ONLY.
// Probed real defects (evidence in batch86Hunt.test.ts):
// serverRender resolveLocalMediaFile writes a data:image
// payload through a pre-planted symlink scene-0.png,
// overwriting the target outside tempDir, overwrites an
// existing scene file, accepts any safe-shaped tempDir
// (incl. '/') as the write root, and never sniffs content
// (non-PNG bytes / '====' base64 land as .png);
// planSeamlessLoop returns offsetSec Infinity (JSON null)
// and enables on fractional sceneCount; planStampVerdict
// verifies a forged stamp equal to itself and treats an
// empty expected fingerprint as no expectation;
// planScenePunches/buildCaptionBandFilter/planSeamlessLoop
// getters throw guarantee-phone echo.
// desktop/security filterChildEnv is case-sensitive:
// gh_token/Gh_Token/proofcut_desktop_token and any
// AWS_SECRET_ACCESS_KEY/MY_API_KEY pass to the server child;
// checkDesktopApiToken allows POST /%61pi, //api, /api\
// and ' POST' and GET media%2F with no token (server.ts
// currently feeds it an apiGuard-normalized path/method, so
// this is defence-in-depth, not a live bypass claim);
// navigationDecision hands http://127.0.0.1:9999/admin and
// localhost URLs to the OS browser as 'external';
// resolveBindHost echoes a guarantee-phone host verbatim
// and binds it under LAN opt-in; sanitizeExportBase keeps
// bidi + guarantee-phone stems; getters throw echo.
// desktop/allowlist has() returns true for now=NaN /
// -Infinity / 0, a forged 2999 add() never expires, and
// ttlMs NaN/Infinity makes entries permanent; add()
// accepts UNC network paths, NTFS ADS (movie.mp4:evil),
// trailing-dot names that has() then misses, 100k-char and
// guarantee-phone paths; validateSegment accepts
// startSec 1e12 with no duration and NaN duration;
// getters throw echo.
// desktop/updater reduceUpdate mints canRestartToUpdate
// from idle on a bare 'downloaded' event, accepts
// downgrade 'available' 0.0.1 over 9.9.9, keeps
// canRestartToUpdate true through a later downgrade,
// echoes guarantee-phone versions and 5k error messages,
// returns undefined on unknown events, and UPDATE_FEED is
// a mutable export (owner flips to 'evil' in-process);
// shouldCheckForUpdate is suppressed forever by a forged
// 2999 lastCheckedAt and fires on negative intervals;
// getters throw echo.
import {
  planSeamlessLoop, planStampVerdict, SERVER_RENDER_HEIGHT,
  SERVER_RENDER_WIDTH,
} from '../../server/serverRender';
import {
  checkDesktopApiToken, isSafeExternalUrl, navigationDecision,
  sanitizeExportBase,
} from '../../desktop/security';
import {
  ALLOWLIST_MAX_ENTRIES, ALLOWLIST_TTL_MS, DesktopPathAllowlist,
  MAX_SEGMENT_SEC, validateSegment,
} from '../../desktop/allowlist';
import {
  initialUpdateState, reduceUpdate, shouldCheckForUpdate,
  UPDATE_CHECK_INTERVAL_MS, UPDATE_FEED,
} from '../../desktop/updater';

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
export function sensitiveHit86(text: string): boolean {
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
  && !INVISIBLE.test(v) && !sensitiveHit86(v)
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
const CLOCK_MIN = Date.UTC(2020, 0, 1);
const clockOk = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v)
  && v >= CLOCK_MIN && v <= Date.now() + 5 * 60_000;

// 1. serverRender — data-URL symlink write-through, any
// tempDir write root, no content sniff, Infinity loop
// offset, self-verifying stamp, getter echo.
export async function strictServerRenderPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !slug(params.creatorId, 64)
      || !Number.isInteger(params.sceneCount)
      || !numIn(params.sceneCount, 1, 200)
      || !numIn(params.totalDurationSec, 0.8, 600)
      || params.width !== SERVER_RENDER_WIDTH
      || params.height !== SERVER_RENDER_HEIGHT
      || params.mediaSource !== 'staged_creator_file'
      || typeof params.planFingerprint !== 'string'
      || !/^[0-9a-f]{32,64}$/.test(params.planFingerprint)
      || params.expectedFingerprint !== params.planFingerprint
      || !['seamless_loop', 'none'].includes(params.loopStrategy as string)
      || 'mediaUrl' in params || 'tempDir' in params
      || 'filePath' in params || 'dataUrl' in params
      || 'run' in params || 'workspace' in params) {
      return block(['server render corrupt/path/echo/unbounded — owner resolveLocalMediaFile writes data:image payloads through pre-planted symlinks and over existing scene files in any safe-shaped tempDir (incl. /) with no content sniff, planSeamlessLoop returns Infinity offset on fractional sceneCount, planStampVerdict self-verifies forged stamps and treats empty expected as no expectation, and getters throw guarantee-phone echo']);
    }
    const loop = planSeamlessLoop(
      { loopStrategy: params.loopStrategy } as never,
      params.totalDurationSec as number,
      params.sceneCount as number,
    );
    const stamp = planStampVerdict(
      params.planFingerprint as string,
      params.expectedFingerprint as string,
    );
    if (!Number.isFinite(loop.offsetSec) || !Number.isFinite(loop.blendSec)
      || stamp.verified !== true) {
      return block(['server render withheld — loop/stamp corrupt']);
    }
    const value = {
      creatorId: params.creatorId, sceneCount: params.sceneCount,
      totalDurationSec: params.totalDurationSec,
      width: params.width, height: params.height,
      mediaSource: params.mediaSource, loop,
      planStampVerified: true, licence: 'licence unknown',
    };
    if (!outGate(value, 10_000)) return block(['server render withheld']);
    return pass(value, ['dry render plan only — no file write, ffmpeg exec or provider call; staged-file licence unknown verbatim, approval gate is the control']);
  }, 'server render corrupt (throwing input) — withheld');
}

// 2. desktop/security — case-sensitive env denylist,
// non-canonical token paths, loopback external, host echo.
const ENV_DENY = new Set([
  'GH_TOKEN', 'GITHUB_TOKEN', 'CSC_LINK', 'CSC_KEY_PASSWORD',
  'WIN_CSC_LINK', 'WIN_CSC_KEY_PASSWORD', 'APPLE_ID',
  'APPLE_APP_SPECIFIC_PASSWORD', 'APPLE_TEAM_ID',
  'PROOFCUT_DESKTOP_TOKEN',
]);
const ENV_SECRET_SHAPE = /(TOKEN|SECRET|PASSWORD|PASSWD|API[_-]?KEY|PRIVATE|CREDENTIAL|AUTH)/i;
export async function strictDesktopSecurityPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || params.desktopMode !== true
      || !['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(params.method as string)
      || typeof params.path !== 'string'
      || params.path.length > 256
      || !/^\/api\/[A-Za-z0-9._~/-]+$/.test(params.path)
      || params.path.includes('//') || params.path.includes('..')
      || typeof params.tokenPresent !== 'boolean'
      || !Array.isArray(params.envKeys) || params.envKeys.length > 64
      || !params.envKeys.every((k) => typeof k === 'string'
        && /^[A-Z][A-Z0-9_]{0,63}$/.test(k)
        && k.replace(/\D/g, '').length < 9 && !sensitiveHit86(k)
        && !ENV_DENY.has(k) && !ENV_SECRET_SHAPE.test(k))
      || !['127.0.0.1', '::1', 'localhost'].includes(params.bindHost as string)
      || !textGate(params.exportStem, 80)
      || !/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(params.exportStem as string)
      || 'expectedToken' in params || 'cookieHeader' in params
      || 'headerToken' in params || 'env' in params) {
      return block(['desktop security corrupt/path/echo — owner filterChildEnv passes gh_token/Gh_Token/proofcut_desktop_token and any secret-shaped key to the server child, checkDesktopApiToken allows encoded/double-slash/backslash/untrimmed-method mutations and encoded media reads with no token, navigationDecision hands loopback admin URLs to the OS browser, resolveBindHost echoes and binds guarantee-phone hosts, sanitizeExportBase keeps bidi guarantee-phone stems, and getters throw echo']);
    }
    const mutating = params.method !== 'GET';
    const mediaRead = /^\/api\/creators\/[^/]+\/(media|videos|audio)\//.test(params.path);
    if ((mutating || mediaRead) && params.tokenPresent !== true) {
      return block(['desktop security withheld — mutating/media request without desktop token']);
    }
    const verdict = checkDesktopApiToken({
      desktopMode: true, expectedToken: 'dry',
      method: params.method as string, path: params.path,
      headerToken: params.tokenPresent ? 'dry' : undefined,
    });
    if (!verdict.allowed
      || sanitizeExportBase(`${params.exportStem as string}.mp4`) !== params.exportStem) {
      return block(['desktop security withheld — token/stem verdict corrupt']);
    }
    let externalHost: string | null = null;
    if (params.externalUrl !== undefined) {
      if (!textGate(params.externalUrl, 512)
        || !isSafeExternalUrl(params.externalUrl as string)
        || navigationDecision(params.externalUrl as string, 47831) !== 'external') {
        return block(['desktop security withheld — external URL corrupt']);
      }
      const u = new URL(params.externalUrl as string);
      const host = u.hostname.toLowerCase();
      if (u.protocol !== 'https:' || host === 'localhost'
        || host === '::1' || /^127\./.test(host)
        || /^10\./.test(host) || /^192\.168\./.test(host)
        || /^172\.(1[6-9]|2\d|3[01])\./.test(host)
        || host.endsWith('.local') || host.endsWith('.internal')) {
        return block(['desktop security withheld — external URL is loopback/private/non-https']);
      }
      externalHost = host;
    }
    const value = {
      method: params.method, path: params.path,
      tokenRequired: mutating || mediaRead,
      envKeyCount: (params.envKeys as unknown[]).length,
      bindHost: params.bindHost, exportStem: params.exportStem,
      externalHost,
    };
    if (!outGate(value, 10_000)) return block(['desktop security withheld']);
    return pass(value, ['dry security plan only — no token, env value or external open; approval gate untouched']);
  }, 'desktop security corrupt (throwing input) — withheld');
}

// 3. desktop/allowlist — forged/NaN clocks never expire,
// UNC/ADS/trailing-dot paths, unbounded segment start.
export async function strictDesktopAllowlistPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !['linux', 'darwin', 'win32'].includes(params.platform as string)
      || !Number.isInteger(params.ttlMs)
      || !numIn(params.ttlMs, 1_000, ALLOWLIST_TTL_MS)
      || !clockOk(params.addedAtMs) || !clockOk(params.nowMs)
      || (params.addedAtMs as number) > (params.nowMs as number)
      || (params.nowMs as number) >= (params.addedAtMs as number) + (params.ttlMs as number)
      || typeof params.filePath !== 'string'
      || params.filePath.length > 512
      || INVISIBLE.test(params.filePath)
      || sensitiveHit86(params.filePath)
      || GUARANTEE.test(params.filePath) || CLEARANCE.test(params.filePath)
      || !/\.(mp4|mov|webm|mkv)$/i.test(params.filePath)
      || /[ ]$/.test(params.filePath) || /\.$/.test(params.filePath)
      || params.filePath.includes(':') && params.platform !== 'win32'
      || (params.platform === 'win32'
        && !/^[A-Za-z]:\\[^:*?"<>|]+$/.test(params.filePath))
      || (params.platform !== 'win32'
        && (!params.filePath.startsWith('/') || params.filePath.includes('\\')))
      || !numIn(params.durationSec, 0.1, 86_400)
      || !numIn(params.startSec, 0, params.durationSec as number)
      || !numIn(params.endSec, 0, (params.durationSec as number) + 0.5)
      || (params.endSec as number) <= (params.startSec as number)
      || (params.endSec as number) - (params.startSec as number) > MAX_SEGMENT_SEC) {
      return block(['desktop allowlist corrupt/path/clock — owner has() is true for now=NaN/-Infinity/0, forged 2999 adds and NaN/Infinity ttlMs never expire, add() accepts UNC/ADS/trailing-dot/100k/guarantee-phone paths, validateSegment accepts startSec 1e12 with null/NaN duration, and getters throw guarantee-phone echo']);
    }
    const list = new DesktopPathAllowlist(
      params.ttlMs as number, params.platform as string,
    );
    list.add(params.filePath as string, params.addedAtMs as number);
    const seg = validateSegment(
      { startSec: params.startSec as number, endSec: params.endSec as number },
      params.durationSec as number,
    );
    if (!list.has(params.filePath as string, params.nowMs as number)
      || list.has(params.filePath as string,
        (params.addedAtMs as number) + (params.ttlMs as number) + 1)
      || list.size > ALLOWLIST_MAX_ENTRIES || !seg.ok) {
      return block(['desktop allowlist withheld — expiry/segment verdict corrupt']);
    }
    const value = {
      platform: params.platform, ttlMs: params.ttlMs,
      expiresAtMs: (params.addedAtMs as number) + (params.ttlMs as number),
      segmentLengthSec: seg.lengthSec, licence: 'licence unknown',
    };
    if (!outGate(value, 10_000)) return block(['desktop allowlist withheld']);
    return pass(value, ['dry allowlist plan only — in-memory entry, no file opened; media licence unknown verbatim']);
  }, 'desktop allowlist corrupt (throwing input) — withheld');
}

// 4. desktop/updater — bare downloaded mints restart,
// downgrades, mutable feed, forged check clock, echo.
const SEMVER = /^(0|[1-9]\d{0,4})\.(0|[1-9]\d{0,4})\.(0|[1-9]\d{0,4})$/;
const semverCmp = (a: string, b: string): number => {
  const pa = a.split('.').map(Number); const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] - pb[i];
  return 0;
};
const TRANSITIONS: Record<string, string[]> = {
  idle: ['checking', 'available', 'not-available', 'error', 'disabled'],
  checking: ['available', 'not-available', 'error', 'disabled'],
  available: ['progress', 'error', 'disabled'],
  downloading: ['progress', 'downloaded', 'error'],
  downloaded: ['error'],
  error: ['checking', 'available', 'not-available', 'disabled'],
  disabled: [],
};
export async function strictDesktopUpdaterPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || typeof params.currentVersion !== 'string'
      || !SEMVER.test(params.currentVersion)
      || typeof params.phase !== 'string'
      || !(params.phase in TRANSITIONS)
      || typeof params.eventType !== 'string'
      || !TRANSITIONS[params.phase].includes(params.eventType)
      || !(params.availableVersion === null
        || (typeof params.availableVersion === 'string'
          && SEMVER.test(params.availableVersion)
          && semverCmp(params.availableVersion, params.currentVersion) > 0))
      || (['available', 'downloaded'].includes(params.eventType)
        && params.availableVersion === null)
      || !(params.percent === null
        || (Number.isInteger(params.percent) && numIn(params.percent, 0, 100)))
      || (params.eventType === 'progress' && params.percent === null)
      || !(params.lastCheckedAtMs === null || clockOk(params.lastCheckedAtMs))
      || !clockOk(params.nowMs)
      || params.intervalMs !== UPDATE_CHECK_INTERVAL_MS
      || (params.errorMessage !== undefined && !textGate(params.errorMessage, 200))
      || UPDATE_FEED.provider !== 'github'
      || UPDATE_FEED.owner !== 'namankumarchotia-jpg'
      || UPDATE_FEED.repo !== 'proofcut') {
      return block(['desktop updater corrupt/clock/echo — owner reduceUpdate mints canRestartToUpdate from idle on a bare downloaded event, accepts downgrade versions and keeps restart armed through them, echoes guarantee-phone versions and 5k errors, returns undefined on unknown events, UPDATE_FEED is mutable in-process, shouldCheckForUpdate is suppressed forever by a forged 2999 lastCheckedAt and fires on negative intervals, and getters throw echo']);
    }
    const base = {
      ...initialUpdateState(params.currentVersion as string),
      phase: params.phase as never,
      availableVersion: params.availableVersion as string | null,
      percent: params.percent as number | null,
      canRestartToUpdate: params.phase === 'downloaded',
      lastCheckedAt: params.lastCheckedAtMs as number | null,
    };
    const event = params.eventType === 'available'
      ? { type: 'available', version: params.availableVersion as string }
      : params.eventType === 'downloaded'
        ? { type: 'downloaded', version: params.availableVersion as string }
        : params.eventType === 'progress'
          ? { type: 'progress', percent: params.percent as number }
          : params.eventType === 'error'
            ? { type: 'error', message: (params.errorMessage as string) ?? 'check failed' }
            : params.eventType === 'disabled'
              ? { type: 'disabled', reason: 'updates disabled in this build' }
              : params.eventType === 'checking'
                ? { type: 'checking', at: params.nowMs as number }
                : { type: 'not-available', at: params.nowMs as number };
    const next = reduceUpdate(base, event as never);
    const shouldCheck = shouldCheckForUpdate(
      base, params.nowMs as number, UPDATE_CHECK_INTERVAL_MS, false,
    );
    if (!next || typeof next.phase !== 'string'
      || (next.canRestartToUpdate && next.phase !== 'downloaded')
      || (params.eventType === 'downloaded' && params.phase !== 'downloading')) {
      return block(['desktop updater withheld — transition verdict corrupt']);
    }
    const value = {
      currentVersion: params.currentVersion,
      availableVersion: params.availableVersion,
      fromPhase: params.phase, eventType: params.eventType,
      nextPhase: next.phase, canRestartToUpdate: next.canRestartToUpdate,
      shouldCheck, feed: 'github/namankumarchotia-jpg/proofcut',
    };
    if (!outGate(value, 10_000)) return block(['desktop updater withheld']);
    return pass(value, ['dry updater plan only — no feed check, download or install; restart stays a human action']);
  }, 'desktop updater corrupt (throwing input) — withheld');
}

export const BATCH86_OWNER_FIXES: string[] = [
  '1. serverRender: resolveLocalMediaFile must write embedded data:image payloads with O_EXCL|O_NOFOLLOW (or lstat-refuse) into a confined mkdtemp root it owns — today a pre-planted scene-0.png symlink writes through to its target outside tempDir, existing scene files are overwritten, and any safe-shaped tempDir incl. / is the write root; sniff decoded bytes against the declared mime and refuse invalid base64 (non-PNG bytes and ==== land as .png today), cap decoded bytes per scene and in aggregate; creator-file branches must realpath-confine under the creator dir (existsSync follows symlinks today); planSeamlessLoop must finite/integer-validate totalDurationSec/sceneCount (offsetSec Infinity, fractional scenes enable today); planStampVerdict must require a non-empty well-formed expected fingerprint and never self-verify a forged stamp; fail closed on getters (planScenePunches/buildCaptionBandFilter/planSeamlessLoop throw guarantee-phone echo today).',
  '2. desktop/security: filterChildEnv must match the denylist case-insensitively and drop secret-shaped keys by default (gh_token/Gh_Token/proofcut_desktop_token/AWS_SECRET_ACCESS_KEY/MY_API_KEY reach the server child today — Windows env names are case-insensitive); checkDesktopApiToken must canonicalise or refuse non-canonical paths/methods itself (POST /%61pi, //api, /api\\, untrimmed method and GET media%2F pass tokenless today; server.ts apiGuard normalization is the only thing covering this); navigationDecision/isSafeExternalUrl must refuse loopback/private http(s) externals (127.0.0.1:9999/admin and localhost hand to the OS browser today) and mailto header injection; resolveBindHost must validate host shape and never echo it (guarantee-phone host echoed and bound under LAN opt-in today); sanitizeExportBase must strip bidi/invisible and screen guarantee/phone stems; fail closed on getters.',
  '3. desktop/allowlist: DesktopPathAllowlist must validate ttlMs finite in (0, ALLOWLIST_TTL_MS] and every now finite and sane — has() is true for now=NaN/-Infinity/0, forged 2999 add() and NaN/Infinity ttlMs never expire today; add()/has() must refuse UNC/device paths, NTFS ADS colons, trailing dot/space names (add-then-has misses today), over-long and guarantee-phone paths, and realpath-resolve symlinks at use time; validateSegment must require a finite probed duration and bound startSec by it (1e12 start with null/NaN duration passes today); fail closed on getters (guarantee-phone throw echo today).',
  '4. desktop/updater: reduceUpdate must enforce a transition table — downloaded only from downloading with a matching available version (bare downloaded from idle mints canRestartToUpdate today, and a later downgrade available keeps it armed), available/downloaded versions must be semver strictly newer than current (0.0.1 over 9.9.9 today), unknown events must return state not undefined, version/error text must be screened and bounded (guarantee-phone versions and 5k errors echo today); freeze UPDATE_FEED (owner flips to evil in-process today); shouldCheckForUpdate must bound lastCheckedAt/now/intervalMs (forged 2999 suppresses checks forever, negative interval fires immediately today); fail closed on getters.',
];

export type Batch86QuotaLane = 'critique' | 'generation';
export interface Batch86QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch86QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch86QuotaLane[], licenceNote: string): Batch86QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH86_HUNT_QUALITY_SPECS: Batch86QualitySpec[] = [
  spec('firefly-lantern-glow-reveal', 'hook/creator material',
    ['critique'], 'creator-owned firefly footage; any stock licence verbatim, never cleared'),
  spec('monsoon-puddle-ripple-reveal', 'retention/sound-off',
    ['generation', 'critique'], 'creator-owned monsoon footage; any stock licence verbatim, never cleared'),
  spec('osprey-nest-return-reveal', 'hook/saveability',
    ['critique'], 'creator-owned osprey footage; any stock licence verbatim, never cleared'),
  spec('birch-catkin-fall-reveal', 'originality/retention',
    ['critique'], 'creator-owned birch footage; any stock licence verbatim, never cleared'),
];
