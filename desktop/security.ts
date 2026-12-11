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
import { createHmac, timingSafeEqual } from 'node:crypto';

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
  'PROOFCUT_DESKTOP_TOKEN',
]);

export function filterChildEnv(env: Record<string, string | undefined>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(env)) {
    if (value !== undefined && !CHILD_ENV_DENYLIST.has(key)) out[key] = value;
  }
  return out;
}

/* ── Per-launch desktop token, bind host, security headers (Round 2) ──
 * Pure logic shared by desktop/main.ts and server.ts (the server
 * bundle includes this file; it imports no Electron APIs).
 *
 * Flow: main generates a random token per launch, passes it to the
 * server child via PROOFCUT_DESKTOP_TOKEN env, and sets it as an
 * HttpOnly SameSite=Strict cookie on the loopback origin before
 * loading the page — so every same-origin renderer fetch carries it
 * with zero UI plumbing, and cross-site pages never receive it.
 * The server requires it for mutating /api requests in desktop
 * mode. Identity handshake: main probes /api/desktop/handshake with
 * a random nonce; the server replies HMAC(token, nonce). A squatter
 * process on the fixed port cannot forge that proof, and learns
 * nothing reusable from it. The token is never logged or written
 * to disk.
 */
export const DESKTOP_TOKEN_COOKIE = 'proofcut_desktop_token';
export const DESKTOP_TOKEN_HEADER = 'x-proofcut-desktop-token';

function constantTimeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

export function desktopHandshakeResponse(token: string, nonce: string): string {
  return createHmac('sha256', token).update(nonce).digest('hex');
}

export function verifyDesktopHandshake(
  token: string,
  nonce: string,
  response: string,
): boolean {
  if (!token || !nonce || !response) return false;
  return constantTimeEqual(desktopHandshakeResponse(token, nonce), response);
}

export function parseCookieHeader(header: string | undefined, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq > 0 && part.slice(0, eq).trim() === name) {
      return part.slice(eq + 1).trim() || null;
    }
  }
  return null;
}

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export interface DesktopTokenInput {
  desktopMode: boolean;
  /** Token the server was launched with; empty = fail closed. */
  expectedToken: string;
  method: string;
  path: string;
  cookieHeader?: string;
  headerToken?: string;
}

export type DesktopTokenVerdict = { allowed: true } | { allowed: false; reason: string };

/**
 * Mutating /api requests and direct media/video/audio reads in
 * desktop mode need the per-launch token (cookie or header) —
 * media URLs are not a bypass. Other reads stay open on loopback.
 */
export function checkDesktopApiToken(input: DesktopTokenInput): DesktopTokenVerdict {
  if (!input.desktopMode) return { allowed: true };
  if (!input.path.startsWith('/api/')) return { allowed: true };
  const mediaRead = /\/api\/creators\/[^/]+\/(media|videos|audio)\//.test(input.path);
  if (!MUTATING_METHODS.has(input.method.toUpperCase()) && !mediaRead) return { allowed: true };
  const presented =
    input.headerToken?.trim() || parseCookieHeader(input.cookieHeader, DESKTOP_TOKEN_COOKIE);
  if (input.expectedToken && presented && constantTimeEqual(presented, input.expectedToken)) {
    return { allowed: true };
  }
  return {
    allowed: false,
    reason:
      'This change was blocked because it did not come from the ProofCut desktop app window. ' +
      'Open ProofCut itself to make changes.',
  };
}

const LOOPBACK_HOSTS = new Set(['127.0.0.1', '::1', 'localhost']);

export interface BindHostInput {
  desktopMode: boolean;
  hostEnv?: string;
  /** Explicit LAN opt-in for desktop mode (PROOFCUT_DESKTOP_ALLOW_LAN=1). */
  allowLan?: boolean;
}

export interface BindHostResult {
  host: string;
  warning?: string;
}

/**
 * Desktop binds loopback by default; HOST is honoured, but a
 * non-loopback desktop bind additionally requires the explicit LAN
 * opt-in. Hosted/web deployments keep their existing default
 * (0.0.0.0, required by container previews) unless HOST is set.
 */
export function resolveBindHost(input: BindHostInput): BindHostResult {
  const requested = input.hostEnv?.trim();
  if (!input.desktopMode) return { host: requested || '0.0.0.0' };
  if (!requested) return { host: '127.0.0.1' };
  if (LOOPBACK_HOSTS.has(requested.toLowerCase())) return { host: requested };
  if (input.allowLan) {
    return {
      host: requested,
      warning: `Desktop server bound to ${requested} (LAN opt-in): other devices on this network can reach ProofCut.`,
    };
  }
  return {
    host: '127.0.0.1',
    warning:
      `HOST=${requested} ignored in desktop mode: set PROOFCUT_DESKTOP_ALLOW_LAN=1 ` +
      'to expose ProofCut beyond this computer.',
  };
}

/**
 * Security headers for the local server. CSP is production-only:
 * Vite dev middleware needs inline/eval + HMR websockets. The
 * packaged desktop app and prod web get the strict policy (Google
 * Fonts + https media/connect for stock previews and providers).
 */
export function securityHeaders(production: boolean): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'X-Frame-Options': 'DENY',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  };
  if (production) {
    headers['Content-Security-Policy'] = [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' data: https://fonts.gstatic.com",
      "img-src 'self' data: blob: https:",
      "media-src 'self' blob: data: https:",
      "connect-src 'self' https: wss:",
      "worker-src 'self' blob:",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join('; ');
  }
  return headers;
}

/** DevTools are a dev aid; in packaged builds they only widen the
 *  surface (bridge inspection, token-adjacent debugging), so block. */
export function shouldBlockDevTools(isPackaged: boolean): boolean {
  return isPackaged;
}
