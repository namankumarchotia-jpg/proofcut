/**
 * Desktop shell security helpers (pure logic, unit-tested).
 *
 * The preload bridge is injected into every page the BrowserWindow
 * loads, so navigation is part of the security boundary: the window
 * may only ever display the loopback ProofCut server. Anything else
 * is handed to the OS browser (public http/https/mailto only) or
 * denied. IPC handlers additionally verify the sender frame is that
 * same loopback origin, so a stray frame can never reach the bridge.
 *
 * Batch 87 owner fixes (batch86 hunt): every exported helper fails
 * closed on throwing getters with no input echo; the child-env
 * filter matches its denylist case-insensitively and drops
 * secret-shaped keys by default; the desktop-token check
 * canonicalises encoded/double-slash/backslash paths and untrimmed
 * methods itself; loopback/private externals and mailto header
 * injection are refused; bind hosts are shape-validated and never
 * echoed; export stems strip bidi/invisible text and screen
 * guarantee/phone stems.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

export const DEFAULT_DESKTOP_PORT = 47831;

const INVISIBLE = /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f]/u;
/** Fold common non-ASCII digit blocks to ASCII for phone screens. */
const DIGIT_BASES = [0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66, 0xae6,
  0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xde6, 0xe50, 0xed0, 0xf20,
  0xff10];
const foldDigits = (t: string): string =>
  t.normalize('NFKC').replace(/./gu, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    for (const base of DIGIT_BASES) {
      if (cp >= base && cp <= base + 9) return String(cp - base);
    }
    return ch;
  });
/** Guarantee claim or a phone-length digit run, in any digit script. */
const guaranteeOrPhone = (t: string): boolean =>
  /\bguarantee[ds]?\b|guar[a4]nteed|gu[a4]r[a4]ntee/i.test(t)
  || /\d{9,}/.test(foldDigits(t));

/** Parse PROOFCUT_DESKTOP_PORT; anything unusable falls back safely. */
export function parseDesktopPort(raw: string | undefined): number {
  try {
    if (typeof raw !== 'string' || !/^\d{1,5}$/.test(raw.trim())) {
      return DEFAULT_DESKTOP_PORT;
    }
    const n = Number(raw.trim());
    if (!Number.isInteger(n) || n < 1024 || n > 65535) return DEFAULT_DESKTOP_PORT;
    return n;
  } catch { return DEFAULT_DESKTOP_PORT; }
}

/** True only for the exact loopback origin the desktop server serves. */
export function isTrustedAppUrl(url: string, port: number): boolean {
  try {
    if (typeof url !== 'string' || url.length > 8192 || INVISIBLE.test(url)) return false;
    if (!Number.isInteger(port) || port < 1 || port > 65535) return false;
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

/** Loopback/private/link-local/reserved hostnames and IPs. */
function isPrivateOrLoopbackHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (!host) return true;
  if (host === 'localhost' || host.endsWith('.localhost')
    || host.endsWith('.local') || host.endsWith('.internal')
    || host.endsWith('.home.arpa')) return true;
  // IPv6: loopback, unspecified, link-local fe80::/10,
  // unique-local fc00::/7, and v4-mapped private addresses
  // (URL normalises ::ffff:127.0.0.1 to ::ffff:7f00:1).
  if (host.includes(':')) {
    if (host === '::1' || host === '::') return true;
    const first = host.split(':')[0];
    const mapped = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(host);
    if (mapped) {
      const hi = parseInt(mapped[1], 16);
      return isPrivateOrLoopbackHost(`${hi >> 8}.${hi & 0xff}.0.1`);
    }
    const head = parseInt(first || '0', 16);
    if ((head & 0xffc0) === 0xfe80) return true; // fe80::/10
    if ((head & 0xfe00) === 0xfc00) return true; // fc00::/7
    if (host.startsWith('::ffff:')) return true; // other mapped forms
    return false;
  }
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    if ([a, b, Number(v4[3]), Number(v4[4])].some((o) => o > 255)) return true;
    return a === 0 || a === 10 || a === 127
      || (a === 169 && b === 254)
      || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && b === 168)
      || (a === 192 && b === 0)
      || (a === 198 && (b === 18 || b === 19))
      || a >= 224;
  }
  return false;
}

/**
 * URLs safe to hand to shell.openExternal. Custom protocols
 * (file:, ms-*, app handlers) are never opened from web content;
 * loopback/private http(s) targets stay inside the boundary (a
 * page must not bounce the OS browser at a local admin service),
 * and mailto must be one plain address — no header injection via
 * ?subject=/CRLF, no address lists.
 */
export function isSafeExternalUrl(url: string): boolean {
  try {
    if (typeof url !== 'string' || !url || url.length > 8192
      || INVISIBLE.test(url) || url.trim() !== url) return false;
    const u = new URL(url);
    if (u.protocol === 'mailto:') {
      if (u.search || u.hash) return false;
      let addr: string;
      try { addr = decodeURIComponent(u.pathname); } catch { return false; }
      return /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/.test(addr)
        && !guaranteeOrPhone(addr);
    }
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    if (u.username !== '' || u.password !== '') return false;
    return !isPrivateOrLoopbackHost(u.hostname);
  } catch {
    return false;
  }
}

export type NavigationDecision = 'allow' | 'external' | 'deny';

/** Where a navigation / window-open request may go. */
export function navigationDecision(url: string, port: number): NavigationDecision {
  try {
    if (isTrustedAppUrl(url, port)) return 'allow';
    if (isSafeExternalUrl(url)) return 'external';
    return 'deny';
  } catch { return 'deny'; }
}

const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i;

/**
 * Turn a picked file's base name into a safe export file stem:
 * no path separators, Windows-illegal characters, reserved device
 * names, or trailing dots/spaces (which Windows silently strips,
 * breaking the allowlist match for the written file). Batch 87:
 * bidi/invisible characters are stripped and guarantee/phone
 * stems fall back to the generic stem instead of echoing.
 */
export function sanitizeExportBase(name: string): string {
  try {
    if (typeof name !== 'string' || !name) return 'proofcut-segment';
    const stem = name
      .replace(/\.[^.]+$/, '')
      // eslint-disable-next-line no-control-regex
      .replace(/[<>:"/\\|?*\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f]/gu, '-')
      .replace(/[. ]+$/, '');
    const capped = Array.from(stem).slice(0, 80).join('')
      .replace(/[. ]+$/, '');
    if (!capped || WINDOWS_RESERVED.test(capped)
      || guaranteeOrPhone(capped)) return 'proofcut-segment';
    return capped;
  } catch { return 'proofcut-segment'; }
}

/**
 * Signing/publishing credentials must never reach the local server
 * child (and therefore never any renderer-reachable API surface).
 * Batch 87: the denylist matches case-insensitively (Windows env
 * names are case-insensitive, so gh_token/Gh_Token previously
 * passed) and any secret-shaped key is dropped by default —
 * except the exact provider keys the server legitimately reads
 * (grep of process.env in server.ts/server/src), which must pass
 * in their canonical spelling only.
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
const CHILD_ENV_PROVIDER_ALLOW = new Set([
  'GEMINI_API_KEY', 'GEMINI_API_KEY_2', 'USER_GEMINI_API_KEY',
  'GOOGLE_API_KEY', 'GROQ_API_KEY', 'OPENAI_API_KEY',
  'OPENROUTER_API_KEY', 'MODEL_API_KEY', 'META_MODEL_API_KEY',
  'SAMBANOVA_API_KEY', 'XAI_API_KEY', 'ELEVENLABS_API_KEY',
  'PIXABAY_API_KEY', 'PEXELS_API_KEY', 'GIPHY_API_KEY',
  'YOUTUBE_API_KEY', 'YOUTUBE_CLIENT_ID', 'NOTION_API_KEY',
  'NOTION_TOKEN', 'POSTIZ_API_KEY', 'CLOUDFLARE_API_TOKEN',
  'DESCRIPT_API_TOKEN', 'DESCRIPT_OAUTH_TOKEN',
  'INSTAGRAM_ACCESS_TOKEN', 'GOOGLE_DOCS_ACCESS_TOKEN',
  'CARDBOARD_ACCESS_TOKEN', 'CARDBOARD_OAUTH_TOKEN',
  'PROOFCUT_API_TOKEN',
]);
const SECRET_SEGMENTS = new Set([
  'TOKEN', 'SECRET', 'PASSWORD', 'PASSWD', 'PRIVATE',
  'CREDENTIAL', 'CREDENTIALS', 'AUTH', 'KEY', 'APIKEY',
  'SESSION', 'COOKIE', 'CERT', 'SIGNING',
]);
function isSecretShapedKey(key: string): boolean {
  const upper = key.toUpperCase();
  if (upper.includes('API_KEY') || upper.includes('APIKEY')
    || upper.includes('ACCESS_KEY') || upper.includes('PRIVATE_KEY')) {
    return true;
  }
  return upper.split(/[^A-Z0-9]+/).some((seg) => SECRET_SEGMENTS.has(seg));
}

export function filterChildEnv(env: Record<string, string | undefined>): Record<string, string> {
  const out: Record<string, string> = {};
  try {
    if (!env || typeof env !== 'object') return out;
    for (const key of Object.keys(env)) {
      try {
        if (CHILD_ENV_DENYLIST.has(key.toUpperCase())) continue;
        if (isSecretShapedKey(key) && !CHILD_ENV_PROVIDER_ALLOW.has(key)) continue;
        const value = env[key];
        if (typeof value === 'string') out[key] = value;
      } catch { /* throwing getter: drop that key, no echo */ }
    }
  } catch { return {}; }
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
  try {
    if (typeof token !== 'string' || typeof nonce !== 'string'
      || !token || !nonce || token.length > 4096 || nonce.length > 4096) return '';
    return createHmac('sha256', token).update(nonce).digest('hex');
  } catch { return ''; }
}

export function verifyDesktopHandshake(
  token: string,
  nonce: string,
  response: string,
): boolean {
  try {
    if (typeof token !== 'string' || typeof nonce !== 'string'
      || typeof response !== 'string' || !token || !nonce || !response) return false;
    const expected = desktopHandshakeResponse(token, nonce);
    return expected !== '' && constantTimeEqual(expected, response);
  } catch { return false; }
}

export function parseCookieHeader(header: string | undefined, name: string): string | null {
  try {
    if (typeof header !== 'string' || typeof name !== 'string'
      || !header || header.length > 16384) return null;
    for (const part of header.split(';')) {
      const eq = part.indexOf('=');
      if (eq > 0 && part.slice(0, eq).trim() === name) {
        return part.slice(eq + 1).trim() || null;
      }
    }
    return null;
  } catch { return null; }
}

const READ_ONLY_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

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

const TOKEN_BLOCKED: DesktopTokenVerdict = {
  allowed: false,
  reason:
    'This change was blocked because it did not come from the ProofCut desktop app window. ' +
    'Open ProofCut itself to make changes.',
};

/**
 * Canonical form for the token decision (batch 87): percent-decode
 * until stable (bounded), backslashes become slashes, duplicate
 * slashes collapse, dot segments resolve. Returns null for
 * malformed encodings/control text — the caller fails closed.
 * server.ts already feeds an apiGuard-normalized path; this makes
 * the owner safe on its own (/%61pi, //api, /api\runs and
 * media%2Fsecret previously passed tokenless).
 */
function canonicalApiPath(raw: string): string | null {
  if (typeof raw !== 'string' || !raw || raw.length > 4096
    || INVISIBLE.test(raw)) return null;
  let p = raw.split(/[?#]/, 1)[0];
  for (let i = 0; i < 3; i++) {
    let decoded: string;
    try { decoded = decodeURIComponent(p); } catch { return null; }
    if (decoded === p) break;
    p = decoded;
    if (INVISIBLE.test(p)) return null;
  }
  p = p.replace(/\\/g, '/');
  const segments: string[] = [];
  for (const seg of p.split('/')) {
    if (seg === '' || seg === '.') continue;
    if (seg === '..') { segments.pop(); continue; }
    segments.push(seg);
  }
  return `/${segments.join('/')}`;
}

/**
 * Mutating /api requests and direct media/video/audio reads in
 * desktop mode need the per-launch token (cookie or header) —
 * media URLs are not a bypass. Other reads stay open on loopback.
 * Method and path are canonicalised here, not trusted from the
 * caller: an untrimmed/lowercase method still counts as mutating,
 * and anything that is not a read-only method needs the token.
 */
export function checkDesktopApiToken(input: DesktopTokenInput): DesktopTokenVerdict {
  try {
    if (!input || typeof input !== 'object') return TOKEN_BLOCKED;
    if (input.desktopMode !== true) return { allowed: true };
    const method = typeof input.method === 'string'
      ? input.method.trim().toUpperCase() : '';
    if (!/^[A-Z]+$/.test(method)) return TOKEN_BLOCKED;
    const canonical = canonicalApiPath(input.path);
    if (canonical === null) return TOKEN_BLOCKED;
    const lower = canonical.toLowerCase();
    const isApi = lower === '/api' || lower.startsWith('/api/');
    if (!isApi) return { allowed: true };
    const mediaRead = /^\/api\/creators\/[^/]+\/(media|videos|audio)(\/|$)/.test(lower);
    if (READ_ONLY_METHODS.has(method) && !mediaRead) return { allowed: true };
    const presented =
      (typeof input.headerToken === 'string' ? input.headerToken.trim() : '')
      || parseCookieHeader(input.cookieHeader, DESKTOP_TOKEN_COOKIE);
    if (typeof input.expectedToken === 'string' && input.expectedToken
      && presented && constantTimeEqual(presented, input.expectedToken)) {
      return { allowed: true };
    }
    return TOKEN_BLOCKED;
  } catch { return TOKEN_BLOCKED; }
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

/** Shape-valid bind host: wildcard, IPv4, IPv6, or a DNS hostname
 * with no guarantee/phone stem. The requested value is never
 * echoed back in warnings (batch 87). */
function validBindHost(host: string): boolean {
  if (!host || host.length > 253 || INVISIBLE.test(host)
    || host.trim() !== host || /[\s/\\@[\]]/.test(host)) return false;
  if (host === '0.0.0.0' || host === '::') return true;
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (v4) return v4.slice(1).every((o) => Number(o) <= 255
    && String(Number(o)) === o);
  if (host.includes(':')) {
    try { return new URL(`http://[${host}]/`).hostname !== ''; }
    catch { return false; }
  }
  if (guaranteeOrPhone(host)) return false;
  if (/^\d+$/.test(host)) return false; // bare numeric: not a hostname
  return host.split('.').every((label) =>
    /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/.test(label));
}

/**
 * Desktop binds loopback by default; HOST is honoured, but a
 * non-loopback desktop bind additionally requires the explicit LAN
 * opt-in. Hosted/web deployments keep their existing default
 * (0.0.0.0, required by container previews) unless HOST is set.
 * Malformed/guarantee-phone hosts are refused, never echoed or
 * bound (batch 87).
 */
export function resolveBindHost(input: BindHostInput): BindHostResult {
  try {
    if (!input || typeof input !== 'object') return { host: '127.0.0.1' };
    const requested = typeof input.hostEnv === 'string'
      ? input.hostEnv.trim() : '';
    if (input.desktopMode !== true) {
      if (!requested) return { host: '0.0.0.0' };
      if (!validBindHost(requested)) {
        return {
          host: '0.0.0.0',
          warning: 'HOST was not a usable bind address and was ignored (withheld).',
        };
      }
      return { host: requested };
    }
    if (!requested) return { host: '127.0.0.1' };
    if (!validBindHost(requested)) {
      return {
        host: '127.0.0.1',
        warning: 'HOST was not a usable bind address and was ignored in desktop mode (withheld).',
      };
    }
    if (LOOPBACK_HOSTS.has(requested.toLowerCase())) return { host: requested };
    if (input.allowLan === true) {
      return {
        host: requested,
        warning: 'Desktop server bound beyond loopback (LAN opt-in): other devices on this network can reach ProofCut.',
      };
    }
    return {
      host: '127.0.0.1',
      warning:
        'HOST ignored in desktop mode: set PROOFCUT_DESKTOP_ALLOW_LAN=1 ' +
        'to expose ProofCut beyond this computer.',
    };
  } catch { return { host: '127.0.0.1' }; }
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
  if (production === true) {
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

/**
 * Resolve security headers for the Express server based on deployment mode.
 * Packaged Electron desktop mode keeps strict desktop lockdown (`securityHeaders`).
 * Hosted web previews (e.g. AI Studio) run inside a cross-origin iframe and
 * route same-origin mutations through an edge proxy that may validate Referer,
 * so keep same-origin Referer intact, allow iframe embedding + mic for VoiceRecorder.
 */
export function resolveServerSecurityHeaders(input: {
  desktopMode: boolean;
  production: boolean;
}): Record<string, string> {
  if (input.desktopMode) return securityHeaders(input.production);
  const headers: Record<string, string> = {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(self), geolocation=(), payment=()',
  };
  if (input.production) {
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
      "frame-ancestors 'self' https://aistudio.google.com https://*.aistudio.google.com https://*.google.com",
    ].join('; ');
  }
  return headers;
}

/** DevTools are a dev aid; in packaged builds they only widen the
 *  surface (bridge inspection, token-adjacent debugging), so block. */
export function shouldBlockDevTools(isPackaged: boolean): boolean {
  return isPackaged === true;
}
