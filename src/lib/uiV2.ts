/**
 * UI v2 pure logic (11 Dec 2026 design round 2 + Figma frames 24-37).
 * Real data only: no invented metrics/prices; doubt in words.
 */
import type { TabId } from './uxNav';

export const SIDEBAR_STORAGE_KEY = 'proofcut.sidebarCollapsed';
export function parseSidebarCollapsed(raw: string | null): boolean {
  return raw === '1' || raw === 'true';
}

export interface ShortcutDef { keys: string; action: string; guard: string }
export const SHORTCUTS: ShortcutDef[] = [
  { keys: 'Ctrl/⌘ K', action: 'Command palette', guard: 'Anywhere' },
  { keys: '?', action: 'Keyboard shortcuts', guard: 'Not while typing' },
  { keys: '[', action: 'Collapse / expand sidebar', guard: 'Not while typing' },
  { keys: 'J / K', action: 'Next / previous draft card', guard: 'Draft wall focused' },
  { keys: 'Enter', action: 'Open the focused draft', guard: 'Draft card focused' },
  { keys: 'Esc', action: 'Close sheet, palette or overlay', guard: 'Anywhere' },
];

export function isTypingTarget(t: { tagName?: string; isContentEditable?: boolean } | null | undefined): boolean {
  if (!t) return false;
  return Boolean(t.isContentEditable) || ['INPUT', 'TEXTAREA', 'SELECT'].includes((t.tagName ?? '').toUpperCase());
}

export type ShortcutAction = 'palette' | 'shortcuts' | 'sidebar' | null;
export function shortcutAction(input: {
  key: string; metaKey?: boolean; ctrlKey?: boolean; altKey?: boolean; typing: boolean;
}): ShortcutAction {
  if ((input.metaKey || input.ctrlKey) && input.key.toLowerCase() === 'k') return 'palette';
  if (input.typing || input.metaKey || input.ctrlKey || input.altKey) return null;
  if (input.key === '?') return 'shortcuts';
  if (input.key === '[') return 'sidebar';
  return null;
}

/** J/K queue movement, clamped (no wrap past the ends). */
export function nextQueueIndex(current: number, key: string, count: number): number {
  if (count <= 0) return 0;
  if (key.toLowerCase() === 'j') return Math.min(count - 1, current + 1);
  if (key.toLowerCase() === 'k') return Math.max(0, current - 1);
  return current;
}

export const MOBILE_TABS: { id: TabId | 'more'; label: string }[] = [
  { id: 'overview', label: 'Home' },
  { id: 'studio', label: 'Create' },
  { id: 'production', label: 'Drafts' },
  { id: 'more', label: 'More' },
];
export const MOBILE_MORE_TABS: TabId[] = ['voice', 'runs', 'brief', 'setup'];

/** Exact-effect approval copy: what approving does and does not do. */
export function approvalEffectText(input: { blocked?: boolean; approved?: boolean } = {}): string {
  if (input.approved) return 'Approved — export is unlocked. Nothing was published; you post it yourself.';
  if (input.blocked) return 'Blocked by checks — fix the blocker above before approving. Approving would unlock export; it does not publish anything.';
  return 'Approving unlocks export. It does not publish anything — auto-publish is off, you post it yourself.';
}

export const PLAIN_COPY = {
  voice: 'Pick a voice. You can change it after the draft is made.',
  voiceNoClone: "We can't clone this voice — we don't have permission on file. Pick a library voice instead.",
  brief: 'What is this reel about? One or two sentences is enough.',
  briefExample: 'Example: Three mistakes people make with index funds.',
  hookStronger: 'Make the first line stronger',
  resultsReady: 'Draft ready. Check the captions and licence before you approve.',
  resultsNoScore: "No virality score — we can't measure that. Here's what we checked: cuts, captions, framing, loudness, licence.",
  smallSample: 'Based on 1 measured video, so treat the pacing as a guess.',
} as const;

export type StateKind = 'empty' | 'filtered' | 'error' | 'loading' | 'no-permission' | 'offline' | 'blocked';
export function stateCopy(kind: StateKind, subject = 'drafts'): { title: string; detail: string } {
  switch (kind) {
    case 'empty': return { title: `No ${subject} yet.`, detail: 'Make your first reel — the draft waits for your approval and nothing posts automatically.' };
    case 'filtered': return { title: `No ${subject} match this filter.`, detail: 'Clear the filter to see everything again. Nothing was deleted.' };
    case 'error': return { title: 'That did not load.', detail: 'Your work is saved. Try again; if it keeps happening, check Settings & connections.' };
    case 'loading': return { title: 'Loading…', detail: 'Showing the shape of the screen while real data loads — no placeholder numbers.' };
    case 'no-permission': return { title: 'You can see this, but not approve it.', detail: 'Only an admin can approve here. Ask them to review this exact version.' };
    case 'offline': return { title: 'You are offline.', detail: 'Your saved work is still here. Reconnect, then retry — nothing was sent or published.' };
    case 'blocked': return { title: 'Blocked by checks.', detail: 'This draft failed a check and cannot be approved yet. Open it to see the issue and any one-click fix.' };
  }
}

export const CREATE_STEPS = [
  'What is this reel about?',
  'How should it feel?',
  'Check before you generate',
] as const;

export interface CheckRow { label: string; value: string; ok: boolean }
/** Check-before-generate rows from real current settings only. */
export function checkBeforeGenerate(input: {
  topic?: string; themeConfirmed: boolean; systemPaused: boolean; generateHint: string;
}): CheckRow[] {
  return [
    { label: 'Topic', value: input.topic?.trim() ? input.topic.trim() : 'Not set yet — add a topic first', ok: Boolean(input.topic?.trim()) },
    { label: 'Theme', value: input.themeConfirmed ? 'Confirmed' : 'Not confirmed yet', ok: input.themeConfirmed },
    { label: 'System', value: input.systemPaused ? 'Paused — resume to generate' : 'Ready', ok: !input.systemPaused },
    { label: 'What happens next', value: `${input.generateHint} The draft waits for your approval; nothing publishes.`, ok: true },
  ];
}

/** Reel-card v2 status word + one primary action, from real status. */
export function draftCardAction(input: { blocked: boolean; statusLabel: string }): { statusWord: string; primaryAction: string } {
  if (input.blocked) return { statusWord: 'Blocked', primaryAction: 'Fix blocker' };
  if (/client/i.test(input.statusLabel)) return { statusWord: 'Needs client approval', primaryAction: 'Review' };
  if (/approved/i.test(input.statusLabel) && !/pending|waiting/i.test(input.statusLabel)) {
    return { statusWord: 'Approved', primaryAction: 'Open' };
  }
  return { statusWord: 'Needs approval', primaryAction: 'Review' };
}
