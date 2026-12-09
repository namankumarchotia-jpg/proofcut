/**
 * Desktop shell security helpers (pure logic, unit-tested).
 *
 * The preload bridge is injected into every page the BrowserWindow
 * loads, so navigation is part of the security boundary: the window
 * may only ever display the loopback ProofCut server. Anything else
 * is handed to the OS browser (http/https/mailto only) or denied.
 * IPC handlers additionally verify the sender frame is that same
 * loopback origin, so a stray frame can never reach the bridge.
 */

export const DEFAULT_DESKTOP_PORT = 47831;

/** Parse PROOFCUT_DESKTOP_PORT; anything unusable falls back safely. */
export function parseDesktopPort(raw: string | undefined): number {
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1024 || n > 65535) return DEFAULT_DESKTOP_PORT;
  return n;
}

/** True only for the exact loopback origin the desktop server serves. */
export function isTrustedAppUrl(url: string, port: number): boolean {
  try {
    const u = new URL(url);
    return (
      u.protocol === 'http:' &&
      u.hostname === '127.0.0.1' &&
      u.port === String(port) &&
      u.username === '' &&
      u.password === ''
    );
  } catch {
    return false;
  }
}

/**
 * URLs safe to hand to shell.openExternal. Custom protocols
 * (file:, ms-*, app handlers) are never opened from web content.
 */
export function isSafeExternalUrl(url: string): boolean {
  try {
    const u = new URL(url);
    if (u.protocol === 'mailto:') return u.pathname.includes('@');
    return (u.protocol === 'https:' || u.protocol === 'http:') && u.username === '' && u.password === '';
  } catch {
    return false;
  }
}

export type NavigationDecision = 'allow' | 'external' | 'deny';

/** Where a navigation / window-open request may go. */
export function navigationDecision(url: string, port: number): NavigationDecision {
  if (isTrustedAppUrl(url, port)) return 'allow';
  if (isSafeExternalUrl(url)) return 'external';
  return 'deny';
}

const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i;

/**
 * Turn a picked file's base name into a safe export file stem:
 * no path separators, Windows-illegal characters, reserved device
 * names, or trailing dots/spaces (which Windows silently strips,
 * breaking the allowlist match for the written file).
 */
export function sanitizeExportBase(name: string): string {
  const stem = name
    .replace(/\.[^.]+$/, '')
    // eslint-disable-next-line no-control-regex
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-')
    .replace(/[. ]+$/, '')
    .slice(0, 80)
    .replace(/[. ]+$/, '');
  if (!stem || WINDOWS_RESERVED.test(stem)) return 'proofcut-segment';
  return stem;
}

/**
 * Signing/publishing credentials must never reach the local server
 * child (and therefore never any renderer-reachable API surface).
 * Provider API keys the server legitimately needs pass through.
 */
const CHILD_ENV_DENYLIST = new Set([
  'GH_TOKEN',
  'GITHUB_TOKEN',
  'CSC_LINK',
  'CSC_KEY_PASSWORD',
  'WIN_CSC_LINK',
  'WIN_CSC_KEY_PASSWORD',
  'APPLE_ID',
  'APPLE_APP_SPECIFIC_PASSWORD',
  'APPLE_TEAM_ID',
]);

export function filterChildEnv(env: Record<string, string | undefined>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(env)) {
    if (value !== undefined && !CHILD_ENV_DENYLIST.has(key)) out[key] = value;
  }
  return out;
}
