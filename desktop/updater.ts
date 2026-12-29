/**
 * Auto-update state machine (pure logic, unit-tested).
 *
 * The Electron main process feeds electron-updater events into this
 * reducer and forwards the resulting state to the renderer banner.
 * Keeping it pure means the update UX can be tested without a feed.
 *
 * Feed: GitHub Releases of the public repo (see package.json build.publish).
 * Unsigned test builds still auto-update: electron-updater verifies the
 * downloaded installer's sha512 against latest.yml, not a code signature.
 * Windows SmartScreen will warn on first install of an unsigned build —
 * expected for the free test build, documented in docs/desktop-app.md.
 *
 * Batch 87 owner fixes (batch86 hunt): a transition table —
 * 'downloaded' only from 'downloading' with a matching available
 * version (a bare downloaded event from idle previously minted
 * canRestartToUpdate, and a later downgrade kept it armed);
 * available/downloaded versions must be semver strictly newer
 * than current; unknown events return the (sanitised) state,
 * never undefined; version/error text is screened and bounded;
 * UPDATE_FEED is frozen; shouldCheckForUpdate bounds
 * lastCheckedAt/now/intervalMs so a forged 2999 clock cannot
 * suppress checks forever. Throwing getters fail closed.
 */

export type UpdatePhase =
  | 'idle' // not checked yet / up to date
  | 'checking'
  | 'available' // newer version found, download starting
  | 'downloading'
  | 'downloaded' // ready: restart to install (or installs on quit)
  | 'error'
  | 'disabled'; // dev mode or no update feed configured

export interface UpdateState {
  phase: UpdatePhase;
  currentVersion: string;
  availableVersion: string | null;
  /** 0-100 while downloading, else null. */
  percent: number | null;
  message: string;
  /** True only when an update is downloaded and restart will install it. */
  canRestartToUpdate: boolean;
  lastCheckedAt: number | null;
}

export type UpdateEvent =
  | { type: 'disabled'; reason: string }
  | { type: 'checking'; at: number }
  | { type: 'available'; version: string }
  | { type: 'not-available'; at: number }
  | { type: 'progress'; percent: number }
  | { type: 'downloaded'; version: string }
  | { type: 'error'; message: string };

const PHASES = new Set<string>([
  'idle', 'checking', 'available', 'downloading', 'downloaded',
  'error', 'disabled',
]);
const MIN_CLOCK_MS = Date.UTC(2020, 0, 1);
const CLOCK_SKEW_MS = 5 * 60 * 1000;
const INVISIBLE = /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f]/u;

function saneClock(now: unknown): now is number {
  return typeof now === 'number' && Number.isFinite(now)
    && now >= MIN_CLOCK_MS && now <= Date.now() + CLOCK_SKEW_MS;
}

/** Strict semver core with optional prerelease/build suffix. */
const SEMVER = /^(0|[1-9]\d{0,4})\.(0|[1-9]\d{0,4})\.(0|[1-9]\d{0,4})(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;
interface ParsedSemver { core: [number, number, number]; pre: string[] }
function parseSemver(v: unknown): ParsedSemver | null {
  if (typeof v !== 'string' || v.length > 64) return null;
  const m = SEMVER.exec(v);
  if (!m) return null;
  return {
    core: [Number(m[1]), Number(m[2]), Number(m[3])],
    pre: m[4] ? m[4].split('.') : [],
  };
}
function semverCmp(a: ParsedSemver, b: ParsedSemver): number {
  for (let i = 0; i < 3; i++) {
    if (a.core[i] !== b.core[i]) return a.core[i] - b.core[i];
  }
  if (!a.pre.length && !b.pre.length) return 0;
  if (!a.pre.length) return 1; // release > prerelease
  if (!b.pre.length) return -1;
  for (let i = 0; i < Math.max(a.pre.length, b.pre.length); i++) {
    if (a.pre[i] === undefined) return -1;
    if (b.pre[i] === undefined) return 1;
    const an = /^\d+$/.test(a.pre[i]) ? Number(a.pre[i]) : null;
    const bn = /^\d+$/.test(b.pre[i]) ? Number(b.pre[i]) : null;
    if (an !== null && bn !== null && an !== bn) return an - bn;
    if (an !== null && bn === null) return -1;
    if (an === null && bn !== null) return 1;
    if (a.pre[i] !== b.pre[i]) return a.pre[i] < b.pre[i] ? -1 : 1;
  }
  return 0;
}
/** Version string is well-formed semver strictly newer than current. */
function newerThan(version: unknown, current: string): version is string {
  const v = parseSemver(version);
  const c = parseSemver(current);
  return v !== null && c !== null && semverCmp(v, c) > 0;
}

/** Screen free text (error/reason/message): bounded, no invisible
 * or guarantee/phone/email/secret echo; null when unusable. */
function screenedText(v: unknown, max = 200): string | null {
  if (typeof v !== 'string' || !v.trim() || INVISIBLE.test(v)) return null;
  const folded = v.normalize('NFKC');
  if (/\bguarantee[ds]?\b|guar[a4]nteed|gu[a4]r[a4]ntee/i.test(folded)
    || /\d{9,}/.test(folded)
    || /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || /\b(otp|cvv|password|api[_-]?key|bearer|token)\b/i.test(folded)) {
    return null;
  }
  return Array.from(v.trim()).slice(0, max).join('');
}

export function initialUpdateState(currentVersion: string): UpdateState {
  const current = parseSemver(currentVersion) ? currentVersion : '0.0.0';
  return {
    phase: 'idle',
    currentVersion: current,
    availableVersion: null,
    percent: null,
    message: `ProofCut ${current} — updates check automatically.`,
    canRestartToUpdate: false,
    lastCheckedAt: null,
  };
}

/**
 * Sanitise a possibly forged/corrupt state before reducing: a
 * hand-built {phase:'downloaded', canRestartToUpdate:true} with a
 * downgrade or malformed version is disarmed to idle, and no
 * field echoes unscreened text. Throwing getters yield the
 * fail-closed initial state.
 */
function sanitizeState(state: UpdateState): UpdateState | null {
  try {
    if (!state || typeof state !== 'object') return null;
    const current = parseSemver(state.currentVersion)
      ? state.currentVersion : '0.0.0';
    let phase: UpdatePhase = PHASES.has(state.phase)
      ? state.phase : 'idle';
    const available = newerThan(state.availableVersion, current)
      ? state.availableVersion : null;
    if ((phase === 'available' || phase === 'downloading'
      || phase === 'downloaded') && available === null) {
      phase = 'idle';
    }
    const percent = typeof state.percent === 'number'
      && Number.isFinite(state.percent)
      ? Math.max(0, Math.min(100, Math.round(state.percent))) : null;
    return {
      phase,
      currentVersion: current,
      availableVersion: available,
      percent: phase === 'downloading' || phase === 'available'
        ? percent : phase === 'downloaded' ? 100 : null,
      message: screenedText(state.message)
        ?? `ProofCut ${current} — updates check automatically.`,
      canRestartToUpdate: phase === 'downloaded' && available !== null,
      lastCheckedAt: saneClock(state.lastCheckedAt)
        ? state.lastCheckedAt : null,
    };
  } catch { return null; }
}

export function reduceUpdate(state: UpdateState, event: UpdateEvent): UpdateState {
  const s = sanitizeState(state) ?? initialUpdateState('0.0.0');
  try {
    if (!event || typeof event !== 'object') return s;
    switch (event.type) {
      case 'disabled': {
        // A downloaded/downloading update is never disarmed by a
        // late disabled event.
        if (s.phase === 'downloaded' || s.phase === 'downloading') return s;
        return {
          ...s,
          phase: 'disabled',
          availableVersion: null,
          percent: null,
          canRestartToUpdate: false,
          message: screenedText(event.reason)
            ?? 'Updates are off in this build.',
        };
      }
      case 'checking': {
        if (s.phase !== 'idle' && s.phase !== 'error') return s;
        if (!saneClock(event.at)) return s;
        return {
          ...s, phase: 'checking',
          message: 'Checking for updates…', lastCheckedAt: event.at,
        };
      }
      case 'available': {
        if (s.phase !== 'idle' && s.phase !== 'checking'
          && s.phase !== 'error' && s.phase !== 'available') return s;
        if (!newerThan(event.version, s.currentVersion)) return s;
        // Never downgrade an already-announced version.
        if (s.availableVersion
          && !newerThan(event.version, s.availableVersion)
          && event.version !== s.availableVersion) return s;
        return {
          ...s,
          phase: 'available',
          availableVersion: event.version,
          percent: 0,
          canRestartToUpdate: false,
          message: `ProofCut ${event.version} is available — downloading in the background.`,
        };
      }
      case 'not-available': {
        if (s.phase !== 'idle' && s.phase !== 'checking'
          && s.phase !== 'error') return s;
        if (!saneClock(event.at)) return s;
        return {
          ...s,
          phase: 'idle',
          availableVersion: null,
          percent: null,
          canRestartToUpdate: false,
          message: `ProofCut ${s.currentVersion} is up to date.`,
          lastCheckedAt: event.at,
        };
      }
      case 'progress': {
        if (s.phase !== 'available' && s.phase !== 'downloading') return s;
        const raw = typeof event.percent === 'number'
          && Number.isFinite(event.percent) ? event.percent : 0;
        const percent = Math.max(0, Math.min(100, Math.round(raw)));
        return {
          ...s,
          phase: 'downloading',
          percent,
          canRestartToUpdate: false,
          message: `Downloading ProofCut ${s.availableVersion ?? 'update'}… ${percent}%`,
        };
      }
      case 'downloaded': {
        // Only a download in flight, of exactly the announced
        // newer version, can arm restart-to-update.
        if (s.phase !== 'downloading') return s;
        if (event.version !== s.availableVersion
          || !newerThan(event.version, s.currentVersion)) return s;
        return {
          ...s,
          phase: 'downloaded',
          availableVersion: event.version,
          percent: 100,
          canRestartToUpdate: true,
          message: `ProofCut ${event.version} is ready. Restart to update, or it will install when you quit.`,
        };
      }
      case 'error': {
        // An update error must never break the app: keep any downloaded
        // update installable, otherwise fall back to a plain note.
        if (s.phase === 'downloaded' || s.phase === 'disabled') return s;
        const detail = screenedText(event.message);
        return {
          ...s,
          phase: 'error',
          percent: null,
          canRestartToUpdate: false,
          message: detail
            ? `Update check didn't finish (${detail}). ProofCut keeps working; it will retry later.`
            : "Update check didn't finish. ProofCut keeps working; it will retry later.",
        };
      }
      default:
        return s;
    }
  } catch { return s; }
}

/** Periodic re-check cadence: launch + every 4 hours while running. */
export const UPDATE_CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000;
const MIN_CHECK_INTERVAL_MS = 60 * 1000;
const MAX_CHECK_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000;

export function shouldCheckForUpdate(
  state: UpdateState,
  now: number,
  intervalMs: number = UPDATE_CHECK_INTERVAL_MS,
  force = false,
): boolean {
  try {
    const s = sanitizeState(state);
    if (!s) return false;
    if (s.phase === 'disabled' || s.phase === 'checking') return false;
    if (s.phase === 'downloading' || s.phase === 'downloaded') return false;
    if (!saneClock(now)) return false;
    if (typeof intervalMs !== 'number' || !Number.isFinite(intervalMs)
      || intervalMs < MIN_CHECK_INTERVAL_MS
      || intervalMs > MAX_CHECK_INTERVAL_MS) return false;
    // A manual "Check for updates" click always checks (and is how a
    // user retries after an error instead of waiting out the interval).
    if (force === true) return true;
    // A forged/corrupt lastCheckedAt (2999, NaN, pre-2020) reads as
    // "never checked" — it must not suppress checks forever.
    if (s.lastCheckedAt === null) return true;
    if (s.lastCheckedAt > now + CLOCK_SKEW_MS) return true;
    return now - s.lastCheckedAt >= intervalMs;
  } catch { return false; }
}

/**
 * electron-builder publish config (mirrored in package.json build.publish;
 * kept here so tests can pin the feed the shipped app checks).
 * Frozen (batch 87): in-process mutation previously flipped the
 * owner to an arbitrary account.
 */
export const UPDATE_FEED = Object.freeze({
  provider: 'github',
  owner: 'namankumarchotia-jpg',
  repo: 'proofcut',
} as const);

/** Plain-language reason updates are off, or null when they can run. */
export function updateDisabledReason(opts: {
  isPackaged: boolean;
  platform: string;
  /** Linux auto-update only works from the AppImage target. */
  isAppImage?: boolean;
}): string | null {
  try {
    if (!opts || typeof opts !== 'object' || opts.isPackaged !== true) {
      return 'Updates are off in development builds. Installed builds update automatically.';
    }
    if (opts.platform === 'darwin') {
      // Squirrel.Mac refuses unsigned apps; the free build is unsigned,
      // so say so plainly instead of surfacing a raw updater error.
      return 'Automatic updates need a signed macOS build. Download the newest ProofCut release manually.';
    }
    if (opts.platform === 'linux' && opts.isAppImage !== true) {
      return 'Automatic updates work in the AppImage build. Download the newest ProofCut release manually.';
    }
    if (opts.platform !== 'win32' && opts.platform !== 'linux') {
      return 'Automatic updates are not available on this platform. Download the newest ProofCut release manually.';
    }
    return null;
  } catch {
    return 'Automatic updates are not available in this build. Download the newest ProofCut release manually.';
  }
}
