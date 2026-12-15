import type { CreatorWorkspace, SetupServiceCheck } from '../types/studio';
import {
  ownerClearanceClaimHit, ownerDigitPhoneHit,
  ownerGuaranteeClaimHit, ownerInjectionClaimHit,
  ownerSecretTokenLabelHit, ownerSpelledPhoneHit,
} from './ownerTextFold';

/**
 * Plain-language navigation for ProofCut.
 *
 * Internal tab/sub-tab ids never change (saved state, deep links and tests
 * depend on them); only the words a person reads change. One place owns
 * those words so Home, the top nav and Production sub-tabs can never
 * disagree about what a screen is called or where a job starts.
 */

// Batch 65 (batch64 hunt #6): nav tables are deep-frozen and
// rows handed out as copies; an unknown sub-tab id is labelled
// unknown (never silently the upload screen, never echoed);
// plainError/plainSetupSummary screen sensitive echo and garbage
// statuses; counters/steps never throw on null/corrupt input.
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const INVISIBLE =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const sensitiveHit = (text: string): boolean =>
  /[\w.+-]+@[\w-]+\.[\w.]+/.test(text)
  || (text.match(/\d[\d .-]{7,}\d/g) ?? [])
    .some((run) => run.replace(/\D/g, '').length >= 9)
  || /\b(otp|cvv|password|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text)
  || /\b(bearer\s+\S+|sk-[A-Za-z0-9]{8,})/i.test(text);
// Batch 116 owner fix 1 (batch115 hunt #1, WORST): belt the
// older claimHit/sensitiveHit copy with the ownerTextFold/
// proofCard category screen — secret/token label+code incl.
// squashed/leet forms (secret_hunter2, s3cret, tokenabc123),
// guaranteeing, leet clearance (cl34red), disregard/forget/
// override injection, spelled phone, digit-script phone.
// Such error text reads the generic plainError and such
// setup name/missingRequirement withholds generic instead of
// echoing verbatim. Bare secret/token noun prose ("secret
// ingredient", "queue token counter", "cleared the desk"),
// a clean CC-BY 4.0 label and bare secret NAMES
// (OPENAI_API_KEY, CLOUDFLARE_API_TOKEN) stay stateable:
// names are stripped before the belt, but a name followed
// by a code carrying a digit is a value, never stripped.
const SECRET_NAME =
  /\b[A-Za-z][A-Za-z0-9]*(?:_[A-Za-z0-9]+)*_(?:API_KEY|API_TOKEN|ACCESS_TOKEN|AUTH_TOKEN|CLIENT_SECRET|SECRET|TOKEN|KEY)\b/g;
const SECRET_NAME_WITH_CODE =
  /\b[A-Za-z][A-Za-z0-9]*(?:_[A-Za-z0-9]+)*_(?:API_KEY|API_TOKEN|ACCESS_TOKEN|AUTH_TOKEN|CLIENT_SECRET|SECRET|TOKEN|KEY)\b\s*[:=]?\s*[A-Za-z]*\d/;
const ownerBeltHit = (text: string): boolean => {
  if (SECRET_NAME_WITH_CODE.test(text)) return true;
  const stripped = text.replace(SECRET_NAME, 'keyname');
  return ownerSecretTokenLabelHit(stripped)
    || ownerSpelledPhoneHit(stripped)
    || ownerDigitPhoneHit(stripped)
    || ownerGuaranteeClaimHit(stripped)
    || ownerInjectionClaimHit(stripped)
    || ownerClearanceClaimHit(stripped);
};
const claimHit = (text: string): boolean =>
  INVISIBLE.test(text) || sensitiveHit(text) || ownerBeltHit(text)
  || /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i.test(text)
  || /\bguarantee[ds]?\b/i.test(text)
  || /\b((?:all )?rights(?: are)?[- ]cleared|cleared for (?:commercial|use)|fully cleared|licen[cs]e cleared|clearance (?:granted|confirmed|obtained|complete))\b/i.test(text);
/** Echoable setup/error text. Secret NAMES (OPENAI_API_KEY) stay
 *  allowed — only values/shapes above are withheld. */
const cleanText = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max
  && !/[\r\n]/.test(v) && !claimHit(v);
const freezeRows = <T extends object>(rows: T[]): T[] =>
  Object.freeze(rows.map((r) => Object.freeze(r))) as T[];

export type TabId = 'overview' | 'studio' | 'production' | 'voice' | 'runs' | 'setup' | 'brief';
export type ProductionSubTabId =
  | 'batch'
  | 'upload'
  | 'agency'
  | 'modes'
  | 'reframe'
  | 'brand'
  | 'schedule';

export interface NavTab {
  id: TabId;
  label: string;
  /** One line: what this screen does, in plain words. */
  subtitle: string;
}

export const NAV_TABS: NavTab[] = freezeRows([
  { id: 'overview', label: 'Home', subtitle: 'Start here — pick what you want to make' },
  { id: 'studio', label: 'Create from a topic', subtitle: 'Type a topic, ProofCut drafts the reel' },
  { id: 'production', label: 'Your videos & drafts', subtitle: 'Uploads, client clips and approvals' },
  { id: 'voice', label: 'Voice & messages', subtitle: 'Your voice, material and inbox' },
  { id: 'runs', label: 'Results', subtitle: 'Past reels and how they did' },
  { id: 'setup', label: 'Settings & connections', subtitle: 'AI keys, limits and health checks' },
  { id: 'brief', label: 'Brief & answers', subtitle: 'Your brief, fixes and open questions' },
]);

export interface ProductionSubTab {
  id: ProductionSubTabId;
  label: string;
  subtitle: string;
}

export const PRODUCTION_SUBTABS: ProductionSubTab[] = freezeRows([
  { id: 'upload', label: 'Turn my video into a reel', subtitle: 'Upload a video or photo; get a vertical reel draft to approve' },
  { id: 'agency', label: 'Clip a client’s video', subtitle: 'Agency: clip an authorised client’s video for social media' },
  { id: 'modes', label: 'Reference, templates & clips', subtitle: 'Recreate a reference structure, refill a template, or find clip moments — each waits for your approval' },
  { id: 'batch', label: 'Make several at once', subtitle: 'Queue a list of topics; drafts are made one at a time' },
  { id: 'reframe', label: 'Make it vertical (9:16)', subtitle: 'Just crop a video/photo to vertical — no captions added' },
  { id: 'brand', label: 'Brand & saved styles', subtitle: 'Your colours, caption style and saved reference reels' },
  { id: 'schedule', label: 'Posting plan', subtitle: 'Plan when approved reels go out — you post them yourself' },
]);

export function productionSubTab(id: ProductionSubTabId): ProductionSubTab {
  const row = PRODUCTION_SUBTABS.find((t) => t.id === id);
  if (!row) {
    // Unknown id: labelled unknown, id never echoed (it may be
    // sensitive/corrupt text), never silently the upload screen.
    return Object.freeze({
      id: 'unknown' as ProductionSubTabId,
      label: 'Unknown screen',
      subtitle: 'That screen is not recognised — pick a job above. Nothing was approved or posted.',
    });
  }
  return Object.freeze({ ...row });
}

export interface HomeAction {
  id: 'topic' | 'upload' | 'agency';
  title: string;
  detail: string;
  example: string;
  tab: TabId;
  subTab?: ProductionSubTabId;
}

/** The jobs a new user actually comes to do, each one click from Home. */
export const HOME_ACTIONS: HomeAction[] = freezeRows([
  {
    id: 'topic',
    title: 'Create a reel from a topic',
    detail: 'Type an idea. ProofCut writes the hook, scenes and captions, then waits for your approval.',
    example: 'Example: “index funds for beginners”',
    tab: 'studio',
  },
  {
    id: 'upload',
    title: 'Turn my video into a reel',
    detail: 'Upload your own video or photo. It becomes a vertical reel with captions.',
    example: 'Example: a landscape clip from your phone',
    tab: 'production',
    subTab: 'upload',
  },
  {
    id: 'agency',
    title: 'Clip a client’s video (agency)',
    detail: 'For PR agencies: clip an authorised client’s video and send the draft for their approval.',
    example: 'Example: a 20-second moment from a client’s long video',
    tab: 'production',
    subTab: 'agency',
  },
]);

export interface DraftsWaiting {
  /** Reels created from a topic, waiting in Create. */
  topicReels: number;
  /** Uploaded-media drafts waiting. */
  uploads: number;
  /** Agency clips waiting on agency or client approval. */
  agencyClips: number;
  total: number;
  /** Where the most urgent queue lives, for the Home banner link. */
  target: { tab: TabId; subTab?: ProductionSubTabId };
}

/** Every draft that needs a human decision, across all three pipelines. */
export function countDraftsWaiting(
  workspace: Pick<CreatorWorkspace, 'reelRuns' | 'uploadReels' | 'agencyClipDrafts'>
): DraftsWaiting {
  const ws: Record<string, unknown> = isRec(workspace) ? workspace : {};
  const rows = (v: unknown): Record<string, unknown>[] =>
    Array.isArray(v) ? v.filter(isRec) : [];
  const topicReels = rows(ws.reelRuns).filter(
    (r) => r.approvalStatus === 'pending_creator_approval'
  ).length;
  const uploads = rows(ws.uploadReels).filter(
    (r) => r.status === 'pending_approval'
  ).length;
  const agencyClips = rows(ws.agencyClipDrafts).filter(
    (c) => c.status === 'pending_internal_approval' || c.status === 'pending_client_approval'
  ).length;
  const total = topicReels + uploads + agencyClips;
  const target =
    uploads > 0
      ? { tab: 'production' as TabId, subTab: 'upload' as ProductionSubTabId }
      : agencyClips > 0
        ? { tab: 'production' as TabId, subTab: 'agency' as ProductionSubTabId }
        : { tab: 'studio' as TabId };
  return { topicReels, uploads, agencyClips, total, target };
}

export const APPROVAL_WORDING = Object.freeze({
  approve: 'Approve',
  askForChanges: 'Ask for changes',
  reject: 'Reject',
  downloadLocked: 'Download unlocks after you approve. Nothing is posted for you — auto-publish is off.',
  downloadReady: 'Approved. Download it and post it yourself — auto-publish is off.',
} as const);

/** Guided-step position for Upload to Reel: 1 add media, 2 style, 3 approve. */
export function uploadStep(input: { hasFile: boolean; hasDraft: boolean }): 1 | 2 | 3 {
  if (!isRec(input)) return 1;
  if (input.hasDraft === true) return 3;
  if (input.hasFile === true) return 2;
  return 1;
}

export const UPLOAD_STEPS = Object.freeze(['Add your video or photo', 'Style & captions', 'Check & approve'] as const);

/** Guided-step position for the agency clip flow. */
export function agencyStep(input: {
  clientCount: number;
  libraryCount: number;
  clipCount: number;
}): 1 | 2 | 3 {
  const count = (v: unknown): number =>
    Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 100_000
      ? (v as number) : 0;
  const rec: Record<string, unknown> = isRec(input) ? input : {};
  const clientCount = count(rec.clientCount);
  const libraryCount = count(rec.libraryCount);
  const clipCount = count(rec.clipCount);
  if (clipCount > 0) return 3;
  if (clientCount > 0 && libraryCount > 0) return 3;
  if (clientCount > 0) return 2;
  return 1;
}

export const AGENCY_STEPS = Object.freeze([
  'Add the client + their permission',
  'Pick a moment from their video',
  'Approve, then send to the client',
] as const);

export interface PlainSetupGroup {
  id: 'ai' | 'media' | 'platform' | 'tools';
  title: string;
  /** e.g. "Ready" or "Needs a free key" — never a secret value. */
  summary: string;
  detail: string;
}

const SETUP_GROUPS: { id: PlainSetupGroup['id']; title: string; categories: SetupServiceCheck['category'][] }[] = [
  { id: 'ai', title: 'AI writing & voice', categories: ['model'] },
  { id: 'media', title: 'Stock media & music', categories: ['media'] },
  { id: 'platform', title: 'Social accounts', categories: ['platform'] },
  { id: 'tools', title: 'Built-in tools', categories: ['local_tool'] },
];

/**
 * Setup status in plain language, grouped by what the user is trying to do.
 * Secret NAMES may appear (from missingRequirement); values never do.
 */
export function plainSetupSummary(checks: SetupServiceCheck[]): PlainSetupGroup[] {
  const KNOWN_STATUS = [
    'Working', 'Needs key', 'Fallback', 'Unavailable', 'Waiting',
    'Failed', 'Not connected yet', 'Optional / Not connected',
    'Not set — intentionally skipped',
  ];
  // Batch 116: getter-safe snapshot — each field read once
  // inside a try; a throwing getter fails closed generic
  // (name withheld / garbage status counts failed), never
  // throws echoing. List bound (1000) kept.
  let rawList: unknown[] = [];
  try {
    rawList = (Array.isArray(checks) ? checks : []).slice(0, 1000);
  } catch { rawList = []; }
  const readField = (c: Record<string, unknown>, k: string): unknown => {
    try { return c[k]; } catch { return undefined; }
  };
  const list: Record<string, unknown>[] = rawList
    .filter(isRec)
    .map((c) => ({
      category: readField(c, 'category'),
      status: readField(c, 'status'),
      name: readField(c, 'name'),
      missingRequirement: readField(c, 'missingRequirement'),
    }));
  const nameOf = (c: Record<string, unknown>): string =>
    cleanText(c.name, 200) ? (c.name as string).trim() : 'a connection (name withheld)';
  const missingOf = (c: Record<string, unknown>): string =>
    cleanText(c.missingRequirement, 300)
      ? (c.missingRequirement as string).trim() : nameOf(c);
  return SETUP_GROUPS.map((group) => {
    const items = list.filter((c) =>
      group.categories.includes(
        c.category as SetupServiceCheck['category']));
    if (items.length === 0) {
      return { id: group.id, title: group.title, summary: 'Not checked yet', detail: 'Run the connection test below to check.' };
    }
    const working = items.filter((c) => c.status === 'Working');
    const needsKey = items.filter((c) => c.status === 'Needs key');
    // Batch 65: a garbage status is a failed/corrupt check, not
    // "optional" — it must not hide behind a Ready summary.
    const failed = items.filter((c) => c.status === 'Failed'
      || c.status === 'Unavailable' || !KNOWN_STATUS.includes(c.status as string));
    if (working.length > 0 && needsKey.length === 0 && failed.length === 0) {
      return {
        id: group.id,
        title: group.title,
        summary: 'Ready',
        detail: `Working: ${working.map(nameOf).join(', ')}.`,
      };
    }
    if (working.length > 0 && failed.length === 0) {
      const missing = needsKey.map(missingOf).join('; ');
      return {
        id: group.id,
        title: group.title,
        summary: 'Ready, with optional extras missing',
        detail: `Working: ${working.map(nameOf).join(', ')}.${missing ? ` Optional, needs a free key: ${missing}.` : ''}`,
      };
    }
    if (needsKey.length > 0 && working.length === 0 && failed.length === 0) {
      const missing = needsKey.map(missingOf).join('; ');
      return {
        id: group.id,
        title: group.title,
        summary: 'Needs a free key',
        detail: `Add this in AI Studio Secrets (you create it, never paste it in chat): ${missing}.`,
      };
    }
    if (failed.length > 0) {
      return {
        id: group.id,
        title: group.title,
        summary: 'Something failed its test',
        detail: `${failed.map(nameOf).join(', ')} — see the detailed checks below for what to do next.`,
      };
    }
    if (needsKey.length > 0) {
      const missing = needsKey.map(missingOf).join('; ');
      return {
        id: group.id,
        title: group.title,
        summary: 'Needs a free key',
        detail: `Add this in AI Studio Secrets (you create it, never paste it in chat): ${missing}.`,
      };
    }
    return {
      id: group.id,
      title: group.title,
      summary: 'Optional — not connected',
      detail: 'Not needed to make reels. Connect it only if you want this extra.',
    };
  });
}

/** Error text a new user can act on: what happened + what to do next. */
export function plainError(message: string): string {
  const generic = 'Something went wrong. Try again; if it keeps happening, check Settings & connections.';
  if (typeof message !== 'string') return generic;
  const m = message.trim();
  if (!m) return generic;
  // Known classes answer canned text first, so a sensitive tail
  // (phone/key value) in the raw error is never echoed.
  if (/429|quota|rate.?limit/i.test(m)) {
    return 'The free AI limit for now is used up. Wait a bit and try again — your draft and settings are saved.';
  }
  if (/401|403|unauthori[sz]ed|api key/i.test(m)) {
    return 'An AI key was rejected. Open Settings & connections to see which key name to check in AI Studio Secrets.';
  }
  if (/failed to fetch|network|econn|timeout/i.test(m)) {
    return 'The connection dropped before this finished. Check your internet, then try once more.';
  }
  // Batch 65: unknown errors pass through only when clean;
  // sensitive/invisible/claim/oversize text is withheld whole.
  if (!cleanText(m, 2000)) return generic;
  if (/too large|12 ?mb|size/i.test(m)) {
    return `${m} Try a shorter clip or a smaller file.`;
  }
  return m;
}
