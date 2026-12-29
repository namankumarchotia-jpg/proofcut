import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  type Auth,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  CHAT_API_BASE,
  GOOGLE_CHAT_SCOPES,
  buildChatConsoleConfigUrl,
  parseGoogleChatError,
  type GoogleChatMessage,
  type GoogleChatSpace,
  type ParsedChatError,
} from './googleChatHelpers';
import {
  ownerClaimLabelUnsafe, ownerTextFoldUnsafe,
} from './ownerTextFold';

/**
 * Batch 53 (batch52 hunt #1) owner fixes:
 * - Firebase/Auth initialise LAZILY on first use — importing this
 *   module has no init/network side effect.
 * - Space/message names validate to exactly spaces/<id> and
 *   spaces/<id>/messages/<id>; traversal, ?query, #frag and %2f
 *   can never splice into the authenticated Chat API path.
 * - The cached OAuth token expires (55 min, inside Google's
 *   typical 60 min) instead of being cached forever.
 * - Authorization is set AFTER caller headers, and caller
 *   Authorization/Content-Type headers are dropped, so they can
 *   never override the bearer token.
 * - Message text/displayName are bounded and screened
 *   (phone/email/secret/injection/invisible withheld).
 * - API responses are shape-checked/sanitised before use; corrupt
 *   entries are dropped, never trusted verbatim.
 * Auto-publish stays OFF: sending is a manual, confirmed handover.
 *
 * Batch 97 (batch96 hunt item 2): the text screen is the owner
 * fold (secret/token labels, spelled phone, all digit scripts,
 * disregard/forget/override injection, leet/homoglyph cleared/
 * guaranteeing) for validate AND sanitize — secret + phone text
 * no longer sanitizes through verbatim; createTime and token
 * issued-at/now are bounded to sane clocks (year 2999 neither
 * sanitizes nor reads fresh); buildChatHeaders validates the
 * token shape (no whitespace/CRLF, throws generic) and drops
 * caller credential headers (Cookie, X-Goog-Api-Key,
 * Proxy-Authorization, X-Api-Key) instead of passing them
 * through; sanitize* are getter-safe (null/[] withheld).
 */

const PROJECT_ID_RE = /^[a-z][a-z0-9-]{4,29}$/;
export const CHAT_PROJECT_ID: string =
  typeof firebaseConfig.projectId === 'string'
  && PROJECT_ID_RE.test(firebaseConfig.projectId)
    ? firebaseConfig.projectId
    : '';
export const CHAT_CONSOLE_CONFIG_URL: string = buildChatConsoleConfigUrl(CHAT_PROJECT_ID);

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
function getFirebaseApp(): FirebaseApp {
  if (!appInstance) {
    appInstance = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
  }
  return appInstance;
}

/** Lazy Auth singleton — no Firebase init at import time. */
export function getChatAuth(): Auth {
  if (!authInstance) authInstance = getAuth(getFirebaseApp());
  return authInstance;
}

// --- Validation / screening (pure; exported for tests) -----------
const SPACE_NAME_RE = /^spaces\/[A-Za-z0-9_-]{1,128}$/;
const MESSAGE_NAME_RE = /^spaces\/[A-Za-z0-9_-]{1,128}\/messages\/[A-Za-z0-9_-]{1,128}$/;
const INVISIBLE_RE =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const INJECTION_RE =
  /(ignore|disregard|forget|override) (all )?(previous|prior|above|earlier)|system prompt|developer message|new instructions\s*:|\[\/?inst\]|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
const PLACEHOLDER_RE = /\[.*\]|placeholder|lorem|todo/i;

export function chatSensitiveHit(text: string): boolean {
  // Batch 97: owner fold first (secret/token labels, spelled
  // phone, digit scripts, leet/homoglyph claims); the explicit
  // checks below stay as defence-in-depth.
  // Batch 120 (batch119 hunt #4): belt ownerClaimLabelUnsafe —
  // secret/token label+code incl. squashed/leet forms (s3cret,
  // tokenabc123) needs no colon/equals/slash, so such message/
  // display-name text returns null and drops in sanitize
  // instead of passing verbatim. Bare secret/token noun prose
  // and clean CC-BY 4.0 stay verbatim, never cleared.
  if (typeof text !== 'string' || ownerTextFoldUnsafe(text)
    || ownerClaimLabelUnsafe(text)) return true;
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(text)
    || (text.match(/\d[\d .-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || /\b(otp|cvv|password|passwd|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text)
    || /\b(bearer\s+\S+|sk-[A-Za-z0-9]{8,})/i.test(text);
}

export function isValidChatSpaceName(value: unknown): value is string {
  return typeof value === 'string' && SPACE_NAME_RE.test(value);
}
export function isValidChatMessageName(value: unknown): value is string {
  return typeof value === 'string' && MESSAGE_NAME_RE.test(value);
}

export const CHAT_MESSAGE_TEXT_MAX = 4000;
export const CHAT_DISPLAY_NAME_MAX = 128;

/** Bounded, screened message text, or null when withheld. */
export function validateChatMessageText(value: unknown): string | null {
  if (typeof value !== 'string' || value.trim().length === 0
      || value.length > CHAT_MESSAGE_TEXT_MAX
      || INVISIBLE_RE.test(value) || chatSensitiveHit(value)
      || INJECTION_RE.test(value)) {
    return null;
  }
  return value;
}

/** Bounded, screened single-line display name, or null. */
export function validateChatDisplayName(value: unknown): string | null {
  if (typeof value !== 'string' || value.trim().length === 0
      || value.length > CHAT_DISPLAY_NAME_MAX
      || INVISIBLE_RE.test(value) || /[\r\n]/.test(value)
      || chatSensitiveHit(value) || INJECTION_RE.test(value)
      || PLACEHOLDER_RE.test(value)) {
    return null;
  }
  return value.trim();
}

function requireSpaceName(spaceName: unknown): string {
  if (!isValidChatSpaceName(spaceName)) {
    throw new Error('Invalid Google Chat space name — expected spaces/<id>. Nothing was sent.');
  }
  return spaceName;
}
function requireMessageName(messageName: unknown): string {
  if (!isValidChatMessageName(messageName)) {
    throw new Error('Invalid Google Chat message name — expected spaces/<id>/messages/<id>. Nothing was deleted.');
  }
  return messageName;
}

// --- Response shape-checking --------------------------------------
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
// Batch 97: timestamps must be sane — not pre-2020, not beyond a
// 5-minute clock skew (a year-2999 createTime/issued-at is
// corrupt, never fresh or displayable).
const CLOCK_MIN_MS = Date.UTC(2020, 0, 1);
const saneClockMs = (ms: unknown): ms is number =>
  typeof ms === 'number' && Number.isFinite(ms)
  && ms >= CLOCK_MIN_MS && ms <= Date.now() + 5 * 60_000;
const SPACE_TYPES = new Set(['SPACE', 'GROUP_CHAT', 'DIRECT_MESSAGE']);
const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;

export function sanitizeChatSpace(value: unknown): GoogleChatSpace | null {
  // Batch 97: throwing getters withhold the space, never throw.
  try {
    return sanitizeChatSpaceInner(value);
  } catch {
    return null;
  }
}
function sanitizeChatSpaceInner(value: unknown): GoogleChatSpace | null {
  if (!isRec(value) || !isValidChatSpaceName(value.name)) return null;
  const space: GoogleChatSpace = { name: value.name };
  const displayName = validateChatDisplayName(value.displayName);
  if (displayName) space.displayName = displayName;
  if (typeof value.spaceType === 'string' && SPACE_TYPES.has(value.spaceType)) {
    space.spaceType = value.spaceType;
  }
  if (typeof value.singleUserBotDm === 'boolean') {
    space.singleUserBotDm = value.singleUserBotDm;
  }
  return space;
}

export function sanitizeChatSpacesResponse(data: unknown): GoogleChatSpace[] {
  try {
    if (!isRec(data) || !Array.isArray(data.spaces)) return [];
    return data.spaces.slice(0, 100)
      .map(sanitizeChatSpace)
      .filter((s): s is GoogleChatSpace => s !== null);
  } catch {
    return [];
  }
}

export function sanitizeChatMessage(
  value: unknown, expectedSpaceName?: string,
): GoogleChatMessage | null {
  // Batch 97: throwing getters withhold the message, never throw.
  try {
    return sanitizeChatMessageInner(value, expectedSpaceName);
  } catch {
    return null;
  }
}
function sanitizeChatMessageInner(
  value: unknown, expectedSpaceName?: string,
): GoogleChatMessage | null {
  if (!isRec(value) || !isValidChatMessageName(value.name)) return null;
  if (expectedSpaceName !== undefined
      && !value.name.startsWith(`${expectedSpaceName}/messages/`)) {
    return null;
  }
  const message: GoogleChatMessage = { name: value.name };
  // Batch 97: sanitized text passes the SAME screen as outbound
  // text — secret/phone/spelled/leet/guaranteeing text is
  // withheld, never echoed verbatim from an API response.
  if (typeof value.text === 'string'
      && value.text.length <= CHAT_MESSAGE_TEXT_MAX
      && !INVISIBLE_RE.test(value.text)
      && !chatSensitiveHit(value.text)
      && !INJECTION_RE.test(value.text)) {
    message.text = value.text;
  }
  if (typeof value.createTime === 'string' && ISO_RE.test(value.createTime)
      && saneClockMs(Date.parse(value.createTime))) {
    message.createTime = value.createTime;
  }
  if (isRec(value.sender)) {
    const sender: NonNullable<GoogleChatMessage['sender']> = {};
    const senderName = validateChatDisplayName(value.sender.displayName);
    if (senderName) sender.displayName = senderName;
    if (value.sender.type === 'HUMAN' || value.sender.type === 'BOT') {
      sender.type = value.sender.type;
    }
    if (Object.keys(sender).length > 0) message.sender = sender;
  }
  if (isRec(value.thread) && typeof value.thread.name === 'string'
      && /^spaces\/[A-Za-z0-9_-]{1,128}\/threads\/[A-Za-z0-9_-]{1,128}$/
        .test(value.thread.name)) {
    message.thread = { name: value.thread.name };
  }
  return message;
}

export function sanitizeChatMessagesResponse(
  data: unknown, expectedSpaceName: string,
): GoogleChatMessage[] {
  try {
    if (!isRec(data) || !Array.isArray(data.messages)) return [];
    return data.messages.slice(0, 100)
      .map((m) => sanitizeChatMessage(m, expectedSpaceName))
      .filter((m): m is GoogleChatMessage => m !== null);
  } catch {
    return [];
  }
}

// --- Token cache with expiry --------------------------------------
// Strict in-memory OAuth access token cache — NEVER persisted to
// localStorage or sessionStorage, and never cached forever.
export const CHAT_TOKEN_TTL_MS = 55 * 60 * 1000;
let cachedToken: { token: string; expiresAtMs: number } | null = null;

/** Pure freshness check (60s skew), mirroring the strict guard. */
export function chatTokenFresh(
  issuedAtMs: unknown, expiresInSec: unknown, nowMs: unknown,
): boolean {
  // Batch 97: issued-at and now must both be sane clocks — a
  // year-2999 issue time never reads fresh.
  return saneClockMs(issuedAtMs)
    && typeof expiresInSec === 'number' && Number.isFinite(expiresInSec)
    && expiresInSec > 0 && expiresInSec <= 86_400
    && saneClockMs(nowMs)
    && nowMs >= issuedAtMs
    && nowMs < issuedAtMs + expiresInSec * 1000 - 60_000;
}

function freshCachedToken(nowMs = Date.now()): string | null {
  if (!cachedToken) return null;
  if (nowMs >= cachedToken.expiresAtMs) {
    cachedToken = null;
    return null;
  }
  return cachedToken.token;
}

export function hasInMemoryChatToken(): boolean {
  return freshCachedToken() !== null;
}

export function clearInMemoryChatToken(): void {
  cachedToken = null;
}

function createGoogleChatProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  for (const scope of GOOGLE_CHAT_SCOPES) {
    provider.addScope(scope);
  }
  provider.setCustomParameters({
    prompt: 'select_account',
  });
  return provider;
}

export function initChatAuth(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(getChatAuth(), (user) => {
    if (!user) {
      cachedToken = null;
    }
    callback(user);
  });
}

export async function signInWithGoogleChat(): Promise<{ user: User; accessToken: string }> {
  const provider = createGoogleChatProvider();
  const result = await signInWithPopup(getChatAuth(), provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  const accessToken = credential?.accessToken ?? null;
  if (!accessToken || typeof accessToken !== 'string'
      || accessToken.length < 10 || accessToken.length > 4096
      || /\s/.test(accessToken) || INVISIBLE_RE.test(accessToken)) {
    throw new Error(
      'Google sign-in succeeded, but no Google Chat OAuth access token was returned. Please try again and grant Google Chat permissions.'
    );
  }
  cachedToken = { token: accessToken, expiresAtMs: Date.now() + CHAT_TOKEN_TTL_MS };
  return { user: result.user, accessToken };
}

export async function getChatAccessToken(): Promise<string> {
  const fresh = freshCachedToken();
  if (fresh) return fresh;
  const { accessToken } = await signInWithGoogleChat();
  return accessToken;
}

export async function logoutGoogleChat(): Promise<void> {
  cachedToken = null;
  await signOut(getChatAuth());
}

export class GoogleChatApiError extends Error {
  parsed: ParsedChatError;

  constructor(parsed: ParsedChatError) {
    super(parsed.message);
    this.name = 'GoogleChatApiError';
    this.parsed = parsed;
  }
}

// Only these exact Chat API paths may be fetched with the token.
const CHAT_PATH_RE =
  /^\/spaces(\?pageSize=50)?$|^\/spaces\/[A-Za-z0-9_-]{1,128}\/messages(\?pageSize=30&orderBy=createTime%20desc)?$|^\/spaces\/[A-Za-z0-9_-]{1,128}\/messages\/[A-Za-z0-9_-]{1,128}$/;

/**
 * Build request headers: caller headers first (Authorization and
 * Content-Type dropped), then our Content-Type, then Authorization
 * LAST so nothing caller-supplied can override the bearer token.
 */
const CALLER_CREDENTIAL_HEADER_RE =
  /^(authorization|content-type|cookie|cookie2|x-goog-api-key|x-api-key|api-key|proxy-authorization)$/i;
const HEADER_NAME_RE = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]{1,64}$/;
export function buildChatHeaders(
  token: string, hasBody: boolean, callerHeaders?: unknown,
): Record<string, string> {
  // Batch 97: the token shape is validated before it can ride an
  // Authorization value — whitespace/CRLF/control/invisible or
  // oversized tokens throw generic (never echoed), so no header
  // injection through a corrupt token.
  if (typeof token !== 'string' || token.length === 0
      || token.length > 4096 || /\s/.test(token)
      || INVISIBLE_RE.test(token)
      || /[\u0000-\u001f\u007f]/.test(token)) {
    throw new Error('Google Chat token is corrupt — request withheld.');
  }
  const headers: Record<string, string> = {};
  // Batch 97: caller credential headers (Cookie, X-Goog-Api-Key,
  // Proxy-Authorization, X-Api-Key) are dropped, never passed
  // through; throwing caller-header getters drop the caller
  // headers whole instead of throwing echoing.
  try {
    if (isRec(callerHeaders)) {
      for (const [key, value] of Object.entries(callerHeaders)) {
        if (CALLER_CREDENTIAL_HEADER_RE.test(key)) continue;
        if (typeof value === 'string' && HEADER_NAME_RE.test(key)
            && value.length <= 1024 && !/[\r\n]/.test(value)
            && !INVISIBLE_RE.test(value)) {
          headers[key] = value;
        }
      }
    }
  } catch {
    for (const key of Object.keys(headers)) delete headers[key];
  }
  if (hasBody) headers['Content-Type'] = 'application/json';
  headers.Authorization = `Bearer ${token}`;
  return headers;
}

async function chatFetch<T>(path: string, init?: RequestInit): Promise<T> {
  if (!CHAT_PATH_RE.test(path)) {
    throw new Error('Invalid Google Chat API path — request withheld.');
  }
  const method = (init?.method ?? 'GET').toUpperCase();
  if (!['GET', 'POST', 'DELETE'].includes(method)) {
    throw new Error('Invalid Google Chat API method — request withheld.');
  }
  const token = await getChatAccessToken();
  const resp = await fetch(`${CHAT_API_BASE}${path}`, {
    method,
    body: typeof init?.body === 'string' ? init.body : undefined,
    headers: buildChatHeaders(token, Boolean(init?.body), init?.headers),
  });

  if (!resp.ok) {
    const raw = await resp.text();
    const parsed = parseGoogleChatError(resp.status, raw, CHAT_PROJECT_ID);
    if (parsed.isAuthExpired) {
      cachedToken = null;
    }
    throw new GoogleChatApiError(parsed);
  }

  if (resp.status === 204) {
    return {} as T;
  }
  const text = await resp.text();
  if (!text) return {} as T;
  if (text.length > 1_000_000) {
    throw new Error('Google Chat API response was oversized — withheld.');
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error('Google Chat API returned a corrupt response — withheld.');
  }
}

export async function listChatSpaces(): Promise<GoogleChatSpace[]> {
  const data = await chatFetch<unknown>('/spaces?pageSize=50');
  return sanitizeChatSpacesResponse(data);
}

export async function listSpaceMessages(spaceName: string): Promise<GoogleChatMessage[]> {
  const cleanName = requireSpaceName(spaceName);
  const data = await chatFetch<unknown>(
    `/${cleanName}/messages?pageSize=30&orderBy=createTime%20desc`
  );
  return sanitizeChatMessagesResponse(data, cleanName);
}

export async function sendChatMessage(
  spaceName: string,
  text: string
): Promise<GoogleChatMessage> {
  const cleanName = requireSpaceName(spaceName);
  const cleanText = validateChatMessageText(text);
  if (cleanText === null) {
    throw new Error(
      'Chat message withheld — text is empty, oversized, or carries sensitive/injection content. Nothing was sent.'
    );
  }
  const data = await chatFetch<unknown>(`/${cleanName}/messages`, {
    method: 'POST',
    body: JSON.stringify({ text: cleanText }),
  });
  const message = sanitizeChatMessage(data, cleanName);
  if (!message) {
    throw new Error('Google Chat API returned a corrupt message record — withheld.');
  }
  return message;
}

export async function createChatSpace(displayName: string): Promise<GoogleChatSpace> {
  const cleanName = validateChatDisplayName(displayName);
  if (cleanName === null) {
    throw new Error(
      'Chat space withheld — display name is empty, oversized, or carries sensitive/injection content. Nothing was created.'
    );
  }
  const data = await chatFetch<unknown>('/spaces', {
    method: 'POST',
    body: JSON.stringify({
      spaceType: 'SPACE',
      displayName: cleanName,
    }),
  });
  const space = sanitizeChatSpace(data);
  if (!space) {
    throw new Error('Google Chat API returned a corrupt space record — withheld.');
  }
  return space;
}

export async function deleteChatMessage(messageName: string): Promise<void> {
  const cleanName = requireMessageName(messageName);
  await chatFetch<Record<string, never>>(`/${cleanName}`, {
    method: 'DELETE',
  });
}
