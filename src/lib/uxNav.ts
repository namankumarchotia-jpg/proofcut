import type { CreatorWorkspace, SetupServiceCheck } from '../types/studio';

/**
 * Plain-language navigation for ProofCut.
 *
 * Internal tab/sub-tab ids never change (saved state, deep links and tests
 * depend on them); only the words a person reads change. One place owns
 * those words so Home, the top nav and Production sub-tabs can never
 * disagree about what a screen is called or where a job starts.
 */

export type TabId = 'overview' | 'studio' | 'production' | 'voice' | 'runs' | 'setup' | 'brief';
export type ProductionSubTabId =
  | 'batch'
  | 'upload'
  | 'sources'
  | 'agency'
  | 'reframe'
  | 'brand'
  | 'schedule';

export interface NavTab {
  id: TabId;
  label: string;
  /** One line: what this screen does, in plain words. */
  subtitle: string;
}

export const NAV_TABS: NavTab[] = [
  { id: 'overview', label: 'Home', subtitle: 'Start here — pick what you want to make' },
  { id: 'studio', label: 'Create from a topic', subtitle: 'Type a topic, ProofCut drafts the reel' },
  { id: 'production', label: 'Your videos & drafts', subtitle: 'Uploads, client clips, media and approvals' },
  { id: 'voice', label: 'Voice & messages', subtitle: 'Your voice, material and inbox' },
  { id: 'runs', label: 'Results', subtitle: 'Past reels and how they did' },
  { id: 'setup', label: 'Settings & connections', subtitle: 'AI keys, limits and health checks' },
  { id: 'brief', label: 'Brief & answers', subtitle: 'Your brief, fixes and open questions' },
];

export interface ProductionSubTab {
  id: ProductionSubTabId;
  label: string;
  subtitle: string;
}

export const PRODUCTION_SUBTABS: ProductionSubTab[] = [
  { id: 'upload', label: 'Turn my video into a reel', subtitle: 'Upload a video or photo; get a vertical reel draft to approve' },
  { id: 'agency', label: 'Clip a client’s video', subtitle: 'Agency: clip an authorised client’s video for social media' },
  { id: 'sources', label: 'Find media', subtitle: 'Stock clips, meme templates and reference links' },
  { id: 'batch', label: 'Make several at once', subtitle: 'Queue a list of topics; drafts are made one at a time' },
  { id: 'reframe', label: 'Make it vertical (9:16)', subtitle: 'Just crop a video/photo to vertical — no captions added' },
  { id: 'brand', label: 'Brand & saved styles', subtitle: 'Your colours, caption style and saved reference reels' },
  { id: 'schedule', label: 'Posting plan', subtitle: 'Plan when approved reels go out — you post them yourself' },
];

export function productionSubTab(id: ProductionSubTabId): ProductionSubTab {
  return PRODUCTION_SUBTABS.find((t) => t.id === id) ?? PRODUCTION_SUBTABS[0];
}

export interface HomeAction {
  id: 'topic' | 'upload' | 'agency' | 'media';
  title: string;
  detail: string;
  example: string;
  tab: TabId;
  subTab?: ProductionSubTabId;
}

/** The four jobs a new user actually comes to do, each one click from Home. */
export const HOME_ACTIONS: HomeAction[] = [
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
    detail: 'Upload your own video or photo. It becomes a vertical reel with captions and credit.',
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
  {
    id: 'media',
    title: 'Find media (stock / memes)',
    detail: 'Search stock clips and meme templates you are allowed to use, with the licence recorded.',
    example: 'Example: “morning run” stock clip',
    tab: 'production',
    subTab: 'sources',
  },
];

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
  const topicReels = (workspace.reelRuns ?? []).filter(
    (r) => r.approvalStatus === 'pending_creator_approval'
  ).length;
  const uploads = (workspace.uploadReels ?? []).filter(
    (r) => r.status === 'pending_approval'
  ).length;
  const agencyClips = (workspace.agencyClipDrafts ?? []).filter(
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

export const APPROVAL_WORDING = {
  approve: 'Approve',
  askForChanges: 'Ask for changes',
  reject: 'Reject',
  downloadLocked: 'Download unlocks after you approve. Nothing is posted for you — auto-publish is off.',
  downloadReady: 'Approved. Download it and post it yourself — auto-publish is off.',
} as const;

/** Guided-step position for Upload to Reel: 1 add media, 2 style, 3 approve. */
export function uploadStep(input: { hasFile: boolean; hasDraft: boolean }): 1 | 2 | 3 {
  if (input.hasDraft) return 3;
  if (input.hasFile) return 2;
  return 1;
}

export const UPLOAD_STEPS = ['Add your video or photo', 'Style & captions', 'Check & approve'] as const;

/** Guided-step position for the agency clip flow. */
export function agencyStep(input: {
  clientCount: number;
  libraryCount: number;
  clipCount: number;
}): 1 | 2 | 3 {
  if (input.clipCount > 0) return 3;
  if (input.clientCount > 0 && input.libraryCount > 0) return 3;
  if (input.clientCount > 0) return 2;
  return 1;
}

export const AGENCY_STEPS = [
  'Add the client + their permission',
  'Pick a moment from their video',
  'Approve, then send to the client',
] as const;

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
  return SETUP_GROUPS.map((group) => {
    const items = checks.filter((c) => group.categories.includes(c.category));
    if (items.length === 0) {
      return { id: group.id, title: group.title, summary: 'Not checked yet', detail: 'Run the connection test below to check.' };
    }
    const working = items.filter((c) => c.status === 'Working');
    const needsKey = items.filter((c) => c.status === 'Needs key');
    const failed = items.filter((c) => c.status === 'Failed' || c.status === 'Unavailable');
    if (working.length > 0 && needsKey.length === 0 && failed.length === 0) {
      return {
        id: group.id,
        title: group.title,
        summary: 'Ready',
        detail: `Working: ${working.map((c) => c.name).join(', ')}.`,
      };
    }
    if (working.length > 0) {
      const missing = needsKey
        .map((c) => c.missingRequirement || c.name)
        .filter(Boolean)
        .join('; ');
      return {
        id: group.id,
        title: group.title,
        summary: 'Ready, with optional extras missing',
        detail: `Working: ${working.map((c) => c.name).join(', ')}.${missing ? ` Optional, needs a free key: ${missing}.` : ''}`,
      };
    }
    if (needsKey.length > 0) {
      const missing = needsKey.map((c) => c.missingRequirement || c.name).join('; ');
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
        detail: `${failed.map((c) => c.name).join(', ')} — see the detailed checks below for what to do next.`,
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
  const m = message.trim();
  if (!m) return 'Something went wrong. Try again; if it keeps happening, check Settings & connections.';
  if (/429|quota|rate.?limit/i.test(m)) {
    return 'The free AI limit for now is used up. Wait a bit and try again — your draft and settings are saved.';
  }
  if (/401|403|unauthori[sz]ed|api key/i.test(m)) {
    return 'An AI key was rejected. Open Settings & connections to see which key name to check in AI Studio Secrets.';
  }
  if (/failed to fetch|network|econn|timeout/i.test(m)) {
    return 'The connection dropped before this finished. Check your internet, then try once more.';
  }
  if (/too large|12 ?mb|size/i.test(m)) {
    return `${m} Try a shorter clip or a smaller file.`;
  }
  return m;
}
