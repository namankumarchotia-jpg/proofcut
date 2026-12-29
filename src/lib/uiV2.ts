/**
 * UI v2 pure logic (11 Dec 2026 design round 2 + Figma frames 24-37).
 * Real data only: no invented metrics/prices; doubt in words.
 */
import type { TabId } from './uxNav';
import { captionHasSensitivePattern, stripCaptionInvisible } from './captionRules';

// Batch 68 owner fix (batch67 hunt #4): UI tables were runtime-
// mutable, a phone topic read ok:true in checkBeforeGenerate, a
// missing hint rendered "undefined", forged stateCopy kinds
// returned undefined and echoed a phone subject, and queue index
// read NaN. Tables are deep-frozen; text is screened on an NFKC /
// invisible-stripped / separator-normalised fold and withheld with
// no echo; forged input fails closed, never throws.
const INVISIBLE_B68 = /[\u0000-\u001f\u007f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const CLAIM_B68 = /\bguarantee[ds]?\b|\b(all rights cleared|rights cleared|cleared for (commercial|use)|fully cleared|licen[cs]e cleared|clearance granted|commercial use allowed)\b|\bcc by (nc|nd)\b|\bnon commercial\b|\bpersonal use only\b/i;
const INJECTION_B68 = /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool call)\s*>/i;
const isRecB68 = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
function foldedB68(v: string): string {
  const folded = stripCaptionInvisible(v.normalize('NFKC')).replace(/[-_/]+/g, ' ');
  return folded.replace(/\b(?:[a-z] )+[a-z]\b/gi, (m) => m.replace(/ /g, ''));
}
function unsafeTextB68(v: unknown, max: number): boolean {
  if (typeof v !== 'string' || v.length > max
    || INVISIBLE_B68.test(v.replace(/[\t\n\r]/g, ''))) return true;
  const folded = foldedB68(v);
  return captionHasSensitivePattern(v) || CLAIM_B68.test(folded)
    || INJECTION_B68.test(folded)
    || /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\d[\d .-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9);
}
const cleanTextB68 = (v: unknown, max: number): string =>
  typeof v === 'string' && v.trim() && !unsafeTextB68(v, max) ? v.trim() : '';

// Batch 125 (batch124 hunt #2): snapshot input fields getter-
// safely — a throwing topic/hint/theme/approved/tagName/key/
// statusLabel getter fails closed generic, never throws echoing
// the getter's message, per the module never-throws contract.
const CORRUPT_B125 = Symbol('corrupt');
type ReadB125 = unknown | typeof CORRUPT_B125;
const readFieldB125 = (rec: unknown, key: string): ReadB125 => {
  if (!isRecB68(rec)) return undefined;
  try {
    return (rec as Record<string, unknown>)[key];
  } catch {
    return CORRUPT_B125;
  }
};

export const SIDEBAR_STORAGE_KEY = 'proofcut.sidebarCollapsed';
export function parseSidebarCollapsed(raw: string | null): boolean {
  return raw === '1' || raw === 'true';
}

export interface ShortcutDef { keys: string; action: string; guard: string }
export const SHORTCUTS: readonly ShortcutDef[] = Object.freeze([
  { keys: 'Ctrl/⌘ K', action: 'Command palette', guard: 'Anywhere' },
  { keys: '?', action: 'Keyboard shortcuts', guard: 'Not while typing' },
  { keys: '[', action: 'Collapse / expand sidebar', guard: 'Not while typing' },
  { keys: 'J / K', action: 'Next / previous draft card', guard: 'Draft wall focused' },
  { keys: 'Enter', action: 'Open the focused draft', guard: 'Draft card focused' },
  { keys: 'Esc', action: 'Close sheet, palette or overlay', guard: 'Anywhere' },
].map((shortcut) => Object.freeze(shortcut)));

export function isTypingTarget(t: { tagName?: string; isContentEditable?: boolean } | null | undefined): boolean {
  if (!isRecB68(t)) return false;
  const editable = readFieldB125(t, 'isContentEditable');
  const tagName = readFieldB125(t, 'tagName');
  // Unreadable target: fail closed as typing so shortcuts never
  // fire into a field we could not inspect.
  if (editable === CORRUPT_B125 || tagName === CORRUPT_B125) return true;
  return editable === true
    || (typeof tagName === 'string'
      && ['INPUT', 'TEXTAREA', 'SELECT'].includes(tagName.toUpperCase()));
}

export type ShortcutAction = 'palette' | 'shortcuts' | 'sidebar' | null;
export function shortcutAction(input: {
  key: string; metaKey?: boolean; ctrlKey?: boolean; altKey?: boolean; typing: boolean;
}): ShortcutAction {
  if (!isRecB68(input)) return null;
  const key = readFieldB125(input, 'key');
  const metaRaw = readFieldB125(input, 'metaKey');
  const ctrlRaw = readFieldB125(input, 'ctrlKey');
  const altRaw = readFieldB125(input, 'altKey');
  const typingRaw = readFieldB125(input, 'typing');
  if ([key, metaRaw, ctrlRaw, altRaw, typingRaw].includes(CORRUPT_B125)
    || typeof key !== 'string'
    || key.length !== 1 || INVISIBLE_B68.test(key)) return null;
  const meta = metaRaw === true;
  const ctrl = ctrlRaw === true;
  const alt = altRaw === true;
  const typing = typingRaw === true;
  if ((meta || ctrl) && key.toLowerCase() === 'k') return 'palette';
  if (typing || meta || ctrl || alt) return null;
  if (key === '?') return 'shortcuts';
  if (key === '[') return 'sidebar';
  return null;
}

/** J/K queue movement, clamped (no wrap past the ends). */
export function nextQueueIndex(current: number, key: string, count: number): number {
  if (!Number.isInteger(count) || count < 1 || count > 10000) return 0;
  const clamped = Number.isInteger(current)
    ? Math.min(count - 1, Math.max(0, current)) : 0;
  if (typeof key !== 'string' || key.length !== 1) return clamped;
  if (key.toLowerCase() === 'j') return Math.min(count - 1, clamped + 1);
  if (key.toLowerCase() === 'k') return Math.max(0, clamped - 1);
  return clamped;
}

export const MOBILE_TABS: readonly { id: TabId | 'more'; label: string }[] = Object.freeze(([
  { id: 'overview', label: 'Home' },
  { id: 'studio', label: 'Create' },
  { id: 'production', label: 'Drafts' },
  { id: 'more', label: 'More' },
] as { id: TabId | 'more'; label: string }[]).map((tab) => Object.freeze(tab)));
export const MOBILE_MORE_TABS: readonly TabId[] = Object.freeze(['voice', 'runs', 'brief', 'setup']);

/** Exact-effect approval copy: what approving does and does not do. */
export function approvalEffectText(input: { blocked?: boolean; approved?: boolean } = {}): string {
  // Batch 125: blocked overrides approved — approved+blocked used
  // to read "export is unlocked". Unreadable state also reads
  // blocked/locked, never unlocked.
  const blocked = readFieldB125(input, 'blocked');
  const approved = readFieldB125(input, 'approved');
  if (blocked === CORRUPT_B125 || approved === CORRUPT_B125
    || blocked === true) {
    return 'Blocked by checks — fix the blocker above before approving. Export stays locked; approving would unlock export, it does not publish anything.';
  }
  if (approved === true) return 'Approved — export is unlocked. Nothing was published; you post it yourself.';
  return 'Approving unlocks export. It does not publish anything — auto-publish is off, you post it yourself.';
}

export const PLAIN_COPY = Object.freeze({
  voice: 'Pick a voice. You can change it after the draft is made.',
  voiceNoClone: "We can't clone this voice — we don't have permission on file. Pick a library voice instead.",
  brief: 'What is this reel about? One or two sentences is enough.',
  briefExample: 'Example: Three mistakes people make with index funds.',
  hookStronger: 'Make the first line stronger',
  resultsReady: 'Draft ready. Check the captions and licence before you approve.',
  resultsNoScore: "No virality score — we can't measure that. Here's what we checked: cuts, captions, framing, loudness, licence.",
  smallSample: 'Based on 1 measured video, so treat the pacing as a guess.',
} as const);

export type StateKind = 'empty' | 'filtered' | 'error' | 'loading' | 'no-permission' | 'offline' | 'blocked';
export function stateCopy(kind: StateKind, subject = 'drafts'): { title: string; detail: string } {
  const safeSubject = cleanTextB68(subject, 80) || 'drafts';
  subject = safeSubject;
  switch (kind) {
    case 'empty': return { title: `No ${subject} yet.`, detail: 'Make your first reel — the draft waits for your approval and nothing posts automatically.' };
    case 'filtered': return { title: `No ${subject} match this filter.`, detail: 'Clear the filter to see everything again. Nothing was deleted.' };
    case 'error': return { title: 'That did not load.', detail: 'Your work is saved. Try again; if it keeps happening, check Settings & connections.' };
    case 'loading': return { title: 'Loading…', detail: 'Showing the shape of the screen while real data loads — no placeholder numbers.' };
    case 'no-permission': return { title: 'You can see this, but not approve it.', detail: 'Only an admin can approve here. Ask them to review this exact version.' };
    case 'offline': return { title: 'You are offline.', detail: 'Your saved work is still here. Reconnect, then retry — nothing was sent or published.' };
    case 'blocked': return { title: 'Blocked by checks.', detail: 'This draft failed a check and cannot be approved yet. Open it to see the issue and any one-click fix.' };
    default: return { title: 'That state is unknown.', detail: 'Nothing was changed or published. Reload the screen; if it keeps happening, check Settings & connections.' };
  }
}

export const CREATE_STEPS = Object.freeze([
  'What is this reel about?',
  'How should it feel?',
  'Check before you generate',
] as const);

export interface CheckRow { label: string; value: string; ok: boolean }
/** Check-before-generate rows from real current settings only. */
export function checkBeforeGenerate(input: {
  topic?: string; themeConfirmed: boolean; systemPaused: boolean; generateHint: string;
}): CheckRow[] {
  const rawTopic = readFieldB125(input, 'topic');
  const rawTheme = readFieldB125(input, 'themeConfirmed');
  const rawPaused = readFieldB125(input, 'systemPaused');
  const rawHint = readFieldB125(input, 'generateHint');
  const topic = cleanTextB68(rawTopic, 300);
  const topicWithheld = rawTopic === CORRUPT_B125
    || (typeof rawTopic === 'string'
      && rawTopic.trim().length > 0 && !topic);
  const themeConfirmed = rawTheme === true;
  const systemKnown = typeof rawPaused === 'boolean';
  const systemPaused = rawPaused === true;
  const hint = cleanTextB68(rawHint, 500);
  return [
    {
      label: 'Topic',
      value: topic || (topicWithheld
        ? 'Topic withheld — remove sensitive or claim text first'
        : 'Not set yet — add a topic first'),
      ok: Boolean(topic),
    },
    { label: 'Theme', value: themeConfirmed ? 'Confirmed' : 'Not confirmed yet', ok: themeConfirmed },
    {
      label: 'System',
      value: !systemKnown ? 'System state unknown — check before generating'
        : systemPaused ? 'Paused — resume to generate' : 'Ready',
      ok: systemKnown && !systemPaused,
    },
    {
      label: 'What happens next',
      value: hint
        ? `${hint} The draft waits for your approval; nothing publishes.`
        : 'Generate creates a draft. The draft waits for your approval; nothing publishes.',
      ok: Boolean(hint),
    },
  ];
}

/** Reel-card v2 status word + one primary action, from real status. */
export function draftCardAction(input: { blocked: boolean; statusLabel: string }): { statusWord: string; primaryAction: string } {
  const blocked = readFieldB125(input, 'blocked');
  const rawLabel = readFieldB125(input, 'statusLabel');
  if (blocked === true || blocked === CORRUPT_B125) {
    return { statusWord: 'Blocked', primaryAction: 'Fix blocker' };
  }
  const label = cleanTextB68(rawLabel, 200);
  if (/\bclient\b/i.test(label)
    && !/\bapproved\b/i.test(label.replace(/\b(un|dis|non)[-\s]?approved\b/gi, ''))) {
    return { statusWord: 'Needs client approval', primaryAction: 'Review' };
  }
  // Batch 125: negation-aware, word-bounded approval matching —
  // "not approved"/"unapproved"/"disapproved" used to substring-
  // match "approved" and read Approved/Open. Negated, pending or
  // awaiting labels always read Needs approval/Review.
  const negated = /\b(un|dis|non)[-\s]?approved\b/i.test(label)
    || /\b(not|never|no longer|not yet|isn'?t|wasn'?t|hasn'?t been|haven'?t been)\b[^.;]{0,24}\bapproved\b/i.test(label)
    || /\bapproved\s*[:\-?]\s*(no|false|pending|not yet)\b/i.test(label)
    || /\b(pending|waiting|awaiting|needs?|requires?)\b[^.;]{0,24}\b(approval|approved)\b/i.test(label)
    || /\bapproval\s+(pending|required|needed)\b/i.test(label);
  if (!negated && /\bapproved\b/i.test(label)) {
    return { statusWord: 'Approved', primaryAction: 'Open' };
  }
  if (/\bclient\b/i.test(label)) {
    return { statusWord: 'Needs client approval', primaryAction: 'Review' };
  }
  return { statusWord: 'Needs approval', primaryAction: 'Review' };
}
