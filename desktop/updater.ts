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

export function initialUpdateState(currentVersion: string): UpdateState {
  return {
    phase: 'idle',
    currentVersion,
    availableVersion: null,
    percent: null,
    message: `ProofCut ${currentVersion} — updates check automatically.`,
    canRestartToUpdate: false,
    lastCheckedAt: null,
  };
}

export function reduceUpdate(state: UpdateState, event: UpdateEvent): UpdateState {
  switch (event.type) {
    case 'disabled':
      return {
        ...state,
        phase: 'disabled',
        percent: null,
        canRestartToUpdate: false,
        message: event.reason,
      };
    case 'checking':
      if (state.phase === 'downloaded' || state.phase === 'downloading') return state;
      return { ...state, phase: 'checking', message: 'Checking for updates…', lastCheckedAt: event.at };
    case 'available':
      return {
        ...state,
        phase: 'available',
        availableVersion: event.version,
        percent: 0,
        message: `ProofCut ${event.version} is available — downloading in the background.`,
      };
    case 'not-available':
      return {
        ...state,
        phase: 'idle',
        availableVersion: null,
        percent: null,
        canRestartToUpdate: false,
        message: `ProofCut ${state.currentVersion} is up to date.`,
        lastCheckedAt: event.at,
      };
    case 'progress': {
      const raw = Number.isFinite(event.percent) ? event.percent : 0;
      const percent = Math.max(0, Math.min(100, Math.round(raw)));
      return {
        ...state,
        phase: 'downloading',
        percent,
        message: `Downloading ProofCut ${state.availableVersion ?? 'update'}… ${percent}%`,
      };
    }
    case 'downloaded':
      return {
        ...state,
        phase: 'downloaded',
        availableVersion: event.version,
        percent: 100,
        canRestartToUpdate: true,
        message: `ProofCut ${event.version} is ready. Restart to update, or it will install when you quit.`,
      };
    case 'error':
      // An update error must never break the app: keep any downloaded
      // update installable, otherwise fall back to idle with a plain note.
      if (state.phase === 'downloaded') return state;
      return {
        ...state,
        phase: 'error',
        percent: null,
        canRestartToUpdate: false,
        message: `Update check didn't finish (${event.message}). ProofCut keeps working; it will retry later.`,
      };
  }
}

/** Periodic re-check cadence: launch + every 4 hours while running. */
export const UPDATE_CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000;

export function shouldCheckForUpdate(
  state: UpdateState,
  now: number,
  intervalMs: number = UPDATE_CHECK_INTERVAL_MS,
  force = false,
): boolean {
  if (state.phase === 'disabled' || state.phase === 'checking') return false;
  if (state.phase === 'downloading' || state.phase === 'downloaded') return false;
  // A manual "Check for updates" click always checks (and is how a
  // user retries after an error instead of waiting out the interval).
  if (force) return true;
  if (state.lastCheckedAt === null) return true;
  return now - state.lastCheckedAt >= intervalMs;
}

/**
 * electron-builder publish config (mirrored in package.json build.publish;
 * kept here so tests can pin the feed the shipped app checks).
 */
export const UPDATE_FEED = {
  provider: 'github',
  owner: 'namankumarchotia-jpg',
  repo: 'proofcut',
} as const;

/** Plain-language reason updates are off, or null when they can run. */
export function updateDisabledReason(opts: {
  isPackaged: boolean;
  platform: string;
  /** Linux auto-update only works from the AppImage target. */
  isAppImage?: boolean;
}): string | null {
  if (!opts.isPackaged) {
    return 'Updates are off in development builds. Installed builds update automatically.';
  }
  if (opts.platform === 'darwin') {
    // Squirrel.Mac refuses unsigned apps; the free build is unsigned,
    // so say so plainly instead of surfacing a raw updater error.
    return 'Automatic updates need a signed macOS build. Download the newest ProofCut release manually.';
  }
  if (opts.platform === 'linux' && !opts.isAppImage) {
    return 'Automatic updates work in the AppImage build. Download the newest ProofCut release manually.';
  }
  return null;
}
