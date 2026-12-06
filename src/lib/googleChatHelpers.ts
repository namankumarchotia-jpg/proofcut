import type { ReelRun } from '../types/studio';

export const CHAT_API_BASE = 'https://chat.googleapis.com/v1';

export const GOOGLE_CHAT_SCOPES = [
  'https://www.googleapis.com/auth/chat.spaces',
  'https://www.googleapis.com/auth/chat.spaces.readonly',
  'https://www.googleapis.com/auth/chat.spaces.create',
  'https://www.googleapis.com/auth/chat.messages',
  'https://www.googleapis.com/auth/chat.messages.readonly',
  'https://www.googleapis.com/auth/chat.messages.create',
  'https://www.googleapis.com/auth/chat.messages.reactions.create',
  'https://www.googleapis.com/auth/chat.memberships.readonly',
] as const;

export interface GoogleChatSpace {
  name: string;
  displayName?: string;
  spaceType?: 'SPACE' | 'GROUP_CHAT' | 'DIRECT_MESSAGE' | string;
  singleUserBotDm?: boolean;
  spaceThreadingState?: string;
  spaceDetails?: {
    description?: string;
    guidelines?: string;
  };
}

export interface GoogleChatMessage {
  name: string;
  sender?: {
    name?: string;
    displayName?: string;
    type?: string;
  };
  createTime?: string;
  text?: string;
  formattedText?: string;
  thread?: {
    name?: string;
  };
}

export interface ParsedChatError {
  status: number;
  message: string;
  isChatAppNotConfigured: boolean;
  isWorkspaceAccountRequired: boolean;
  isAuthExpired: boolean;
  consoleConfigUrl?: string;
}

export function buildChatConsoleConfigUrl(projectId: string): string {
  return `https://console.cloud.google.com/apis/api/chat.googleapis.com/hangouts-chat?project=${encodeURIComponent(
    projectId
  )}`;
}

export function parseGoogleChatError(
  status: number,
  rawBody: string,
  projectId: string
): ParsedChatError {
  let apiMessage = rawBody;
  try {
    const parsed = JSON.parse(rawBody) as { error?: { message?: string } };
    if (parsed?.error?.message) {
      apiMessage = parsed.error.message;
    }
  } catch {
    // Keep raw text if response is not JSON
  }

  const lower = apiMessage.toLowerCase();
  const isChatAppNotConfigured =
    status === 404 &&
    (lower.includes('google chat app not found') ||
      lower.includes('configure the app') ||
      lower.includes('chat app'));

  const isWorkspaceAccountRequired =
    (status === 403 || status === 400) &&
    (lower.includes('workspace') ||
      lower.includes('consumer') ||
      lower.includes('not enabled for your account') ||
      lower.includes('google chat api has not been used'));

  const isAuthExpired = status === 401;

  return {
    status,
    message: apiMessage || `Google Chat API error (HTTP ${status}).`,
    isChatAppNotConfigured,
    isWorkspaceAccountRequired,
    isAuthExpired,
    consoleConfigUrl: isChatAppNotConfigured ? buildChatConsoleConfigUrl(projectId) : undefined,
  };
}

export function formatReelHandoverForChat(handle: string, run: ReelRun): string {
  const chosenCaption =
    run.captionOptions.find((c) => c.id === run.selectedCaptionId) ?? run.captionOptions[0];
  const critiqueSummary = run.critique
    ? `${run.critique.verdict} (${run.critique.overallScore}/10)`
    : 'Not scored';

  const lines = [
    `[${handle}] Reel Review Handover — "${run.title}"`,
    `Format: ${run.recommendedFormat} | Suggested Slot: ${run.suggestedPostTimeIst}`,
    `Stranger Critique: ${critiqueSummary} | Status: ${run.approvalStatus.replace(/_/g, ' ')}`,
    `Audio: ${run.audioTrackNote}`,
    `AI Disclosure: ${run.aiDisclosure?.disclosureText || 'None required'}`,
    '',
    'Selected Caption:',
    chosenCaption ? chosenCaption.text : '(No caption selected)',
    '',
    'Note: Auto-publish is OFF. Creator must approve and upload manually.',
  ];

  return lines.join('\n');
}
