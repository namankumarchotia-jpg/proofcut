import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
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

export const CHAT_PROJECT_ID: string = firebaseConfig.projectId;
export const CHAT_CONSOLE_CONFIG_URL: string = buildChatConsoleConfigUrl(CHAT_PROJECT_ID);

let appInstance: FirebaseApp | null = null;
function getFirebaseApp(): FirebaseApp {
  if (!appInstance) {
    appInstance = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
  }
  return appInstance;
}

export const auth = getAuth(getFirebaseApp());

// Strict in-memory OAuth access token cache — NEVER persisted to localStorage or sessionStorage.
let cachedAccessToken: string | null = null;

export function hasInMemoryChatToken(): boolean {
  return Boolean(cachedAccessToken);
}

export function clearInMemoryChatToken(): void {
  cachedAccessToken = null;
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
  return onAuthStateChanged(auth, (user) => {
    if (!user) {
      cachedAccessToken = null;
    }
    callback(user);
  });
}

export async function signInWithGoogleChat(): Promise<{ user: User; accessToken: string }> {
  const provider = createGoogleChatProvider();
  const result = await signInWithPopup(auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  const accessToken = credential?.accessToken ?? null;
  if (!accessToken) {
    throw new Error(
      'Google sign-in succeeded, but no Google Chat OAuth access token was returned. Please try again and grant Google Chat permissions.'
    );
  }
  cachedAccessToken = accessToken;
  return { user: result.user, accessToken };
}

export async function getChatAccessToken(): Promise<string> {
  if (cachedAccessToken) {
    return cachedAccessToken;
  }
  const { accessToken } = await signInWithGoogleChat();
  return accessToken;
}

export async function logoutGoogleChat(): Promise<void> {
  cachedAccessToken = null;
  await signOut(auth);
}

export class GoogleChatApiError extends Error {
  parsed: ParsedChatError;

  constructor(parsed: ParsedChatError) {
    super(parsed.message);
    this.name = 'GoogleChatApiError';
    this.parsed = parsed;
  }
}

async function chatFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const token = await getChatAccessToken();
  const resp = await fetch(`${CHAT_API_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers ?? {}),
    },
  });

  if (!resp.ok) {
    const raw = await resp.text();
    const parsed = parseGoogleChatError(resp.status, raw, CHAT_PROJECT_ID);
    if (parsed.isAuthExpired) {
      cachedAccessToken = null;
    }
    throw new GoogleChatApiError(parsed);
  }

  if (resp.status === 204) {
    return {} as T;
  }
  const text = await resp.text();
  if (!text) return {} as T;
  return JSON.parse(text) as T;
}

export async function listChatSpaces(): Promise<GoogleChatSpace[]> {
  const data = await chatFetch<{ spaces?: GoogleChatSpace[] }>('/spaces?pageSize=50');
  return data.spaces ?? [];
}

export async function listSpaceMessages(spaceName: string): Promise<GoogleChatMessage[]> {
  const cleanName = spaceName.replace(/^\/+/, '');
  const data = await chatFetch<{ messages?: GoogleChatMessage[] }>(
    `/${cleanName}/messages?pageSize=30&orderBy=createTime%20desc`
  );
  return data.messages ?? [];
}

export async function sendChatMessage(
  spaceName: string,
  text: string
): Promise<GoogleChatMessage> {
  const cleanName = spaceName.replace(/^\/+/, '');
  return chatFetch<GoogleChatMessage>(`/${cleanName}/messages`, {
    method: 'POST',
    body: JSON.stringify({ text }),
  });
}

export async function createChatSpace(displayName: string): Promise<GoogleChatSpace> {
  return chatFetch<GoogleChatSpace>('/spaces', {
    method: 'POST',
    body: JSON.stringify({
      spaceType: 'SPACE',
      displayName,
    }),
  });
}

export async function deleteChatMessage(messageName: string): Promise<void> {
  const cleanName = messageName.replace(/^\/+/, '');
  await chatFetch<Record<string, never>>(`/${cleanName}`, {
    method: 'DELETE',
  });
}
