import type { ReelRun } from '../types/studio';
import {
  ownerClearanceClaimHit, ownerDigitPhoneHit,
  ownerGuaranteeClaimHit, ownerInjectionClaimHit,
  ownerLeetClearanceHit, ownerSecretTokenLabelHit,
  ownerSpelledPhoneHit,
} from './ownerTextFold';

export const CHAT_API_BASE = 'https://chat.googleapis.com/v1';

// Batch 52 owner fix: frozen — a runtime push must never widen the
// scopes chat access is requested with.
export const GOOGLE_CHAT_SCOPES = Object.freeze([
  'https://www.googleapis.com/auth/chat.spaces',
  'https://www.googleapis.com/auth/chat.spaces.readonly',
  'https://www.googleapis.com/auth/chat.spaces.create',
  'https://www.googleapis.com/auth/chat.messages',
  'https://www.googleapis.com/auth/chat.messages.readonly',
  'https://www.googleapis.com/auth/chat.messages.create',
  'https://www.googleapis.com/auth/chat.messages.reactions.create',
  'https://www.googleapis.com/auth/chat.memberships.readonly',
] as const);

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

/** Batch 52: phone/email/secret-shaped, injection or invisible text
 * is withheld wherever a handover/error could echo it; newlines are
 * collapsed so no field can forge extra handover lines. */
const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const INJECTION = /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
// Batch 73 owner fix 3: fold digit scripts in the sensitive screen
// and screen guarantee/clearance in safeText — a guarantee +
// Devanagari-phone title and a year-2999 slot were stated in the
// handover, and a guarantee provider error echoed verbatim.
const DIGIT_BASES = [0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66, 0xae6,
  0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xde6, 0xe50, 0xed0, 0xf20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90,
  0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0,
  0xa9f0, 0xaa50, 0xabf0, 0xff10, 0x104a0, 0x11066, 0x110f0, 0x11136,
  0x111d0, 0x112f0, 0x11450, 0x114d0, 0x11650, 0x116c0, 0x11730,
  0x118e0, 0x11950, 0x11c50, 0x11d50, 0x11da0, 0x11f50, 0x16a60,
  0x16ac0, 0x16b50, 0x1e140, 0x1e2f0];
const foldDigits = (t: string): string =>
  t.normalize('NFKC').replace(/./gu, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    for (const base of DIGIT_BASES) {
      if (cp >= base && cp <= base + 9) return String(cp - base);
    }
    return ch;
  });
const GUARANTEE = /\bguarantee[ds]?\b|guar[a4]nteed/i;
const CLEARANCE = /\b(all rights cleared|rights[- ]clear(ed)?|clearance( granted)?|cleared for (commercial|use)|fully cleared|licen[cs]e cleared)\b/i;
function sensitiveHit(text: string): boolean {
  const folded = foldDigits(text);
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || /\b(otp|cvv|password|passwd|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text)
    || /\b(bearer\s+\S+|sk-[A-Za-z0-9]{8,})/i.test(text);
}
/** Clean single-line text within cap, or null when withheld.
 * `allowLicenceClaim` is only for the audio note, whose licence
 * claim gets its own explicit withheld line downstream. */
function safeText(
  v: unknown, max: number, allowLicenceClaim = false,
): string | null {
  if (typeof v !== 'string' || v.length > max + 100 || INVISIBLE.test(v)) return null;
  const collapsed = v.replace(/[\r\n]+/g, ' ').trim();
  if (!collapsed || collapsed.length > max) return null;
  if (sensitiveHit(collapsed) || INJECTION.test(collapsed)) return null;
  if (GUARANTEE.test(collapsed)) return null;
  if (!allowLicenceClaim && CLEARANCE.test(collapsed)) return null;
  // Batch 115 owner fix 1 (batch114 hunt): belt the older screen
  // with the ownerTextFold category screen — secret/token
  // label+code incl. squashed/leet forms (secret_hunter2,
  // s3cret, tokenabc123), guaranteeing and other guarantee
  // inflections, leet clearance (cl34red), disregard/forget/
  // override injection, spelled phone, digit-script phone.
  // Bare secret/token noun prose ("secret ingredient", "queue
  // token counter", "cleared the desk") and a clean CC-BY 4.0
  // label stay stateable, never cleared. The audio note keeps
  // its own licence-claim line for plain clearance claims, so
  // only the leet spelling withholds there.
  if (ownerSecretTokenLabelHit(collapsed)
    || ownerSpelledPhoneHit(collapsed)
    || ownerDigitPhoneHit(collapsed)
    || ownerGuaranteeClaimHit(collapsed)
    || ownerInjectionClaimHit(collapsed)
    || ownerLeetClearanceHit(collapsed)) return null;
  if (!allowLicenceClaim && ownerClearanceClaimHit(collapsed)) return null;
  return collapsed;
}
/** Batch 115: an implausible year (pre-2020 or beyond next year,
 * any century — 2999 included, digit scripts folded) in a
 * title/slot is not stated as a real title/slot. */
const hasFarFutureYear = (v: string | null): boolean =>
  v !== null && [...foldDigits(v).matchAll(/\b(\d{4})\b/g)]
    .some((m) => Number(m[1]) < 2020
      || Number(m[1]) > new Date().getFullYear() + 1);
const safeStatus = (v: unknown): number =>
  Number.isInteger(v) && (v as number) >= 100 && (v as number) <= 599
    ? (v as number)
    : 0;
const PROJECT_ID = /^[a-z][a-z0-9-]{4,29}$/;

export function buildChatConsoleConfigUrl(projectId: string): string {
  const base =
    'https://console.cloud.google.com/apis/api/chat.googleapis.com/hangouts-chat';
  // Only a well-formed project id is spliced into the URL.
  return typeof projectId === 'string' && PROJECT_ID.test(projectId)
    ? `${base}?project=${encodeURIComponent(projectId)}`
    : base;
}

export function parseGoogleChatError(
  status: number,
  rawBody: string,
  projectId: string
): ParsedChatError {
  // Batch 73: getter/corrupt input fails closed to a generic error.
  try {
    return parseGoogleChatErrorInner(status, rawBody, projectId);
  } catch {
    return {
      status: 0,
      message: 'Google Chat API error (HTTP 0).',
      isChatAppNotConfigured: false,
      isWorkspaceAccountRequired: false,
      isAuthExpired: false,
    };
  }
}
function parseGoogleChatErrorInner(
  status: number,
  rawBody: string,
  projectId: string
): ParsedChatError {
  const httpStatus = safeStatus(status);
  // Batch 73: bound the error body before parsing/scanning it; an
  // over-cap body echoes nothing.
  const body = typeof rawBody === 'string' && rawBody.length <= 10_000
    ? rawBody : '';
  let apiMessage = body;
  try {
    const parsed = JSON.parse(body) as { error?: { message?: unknown } };
    // A JSON body without a string message echoes nothing raw.
    apiMessage =
      typeof parsed?.error?.message === 'string' ? parsed.error.message : '';
  } catch {
    // Keep raw text if response is not JSON
  }

  const lower = apiMessage.toLowerCase();
  const isChatAppNotConfigured =
    httpStatus === 404 &&
    (lower.includes('google chat app not found') ||
      lower.includes('configure the app') ||
      lower.includes('chat app'));

  const isWorkspaceAccountRequired =
    (httpStatus === 403 || httpStatus === 400) &&
    (lower.includes('workspace') ||
      lower.includes('consumer') ||
      lower.includes('not enabled for your account') ||
      lower.includes('google chat api has not been used'));

  const isAuthExpired = httpStatus === 401;

  return {
    status: httpStatus,
    // Batch 52: the raw provider message is redacted when it carries
    // phone/secret/injection/invisible text, and bounded otherwise.
    message:
      safeText(apiMessage, 1000) ??
      `Google Chat API error (HTTP ${httpStatus}).`,
    isChatAppNotConfigured,
    isWorkspaceAccountRequired,
    isAuthExpired,
    consoleConfigUrl:
      isChatAppNotConfigured &&
      typeof projectId === 'string' &&
      PROJECT_ID.test(projectId)
        ? buildChatConsoleConfigUrl(projectId)
        : undefined,
  };
}

const REEL_STATUSES = [
  'pending_creator_approval',
  'approved_ready_to_post',
  'posted_manually',
  'rejected_by_creator',
  'blocked_failed_critique',
  'blocked_failed_pacing',
  'blocked_failed_lint',
  'blocked_failed_format',
  'passed_no_reel',
  'stopped_cost_limit',
] as const;
const REEL_FORMATS = ['reel', 'carousel', 'still_post'] as const;
/** A licence-clearance claim in the audio note is never stated as
 * fact in a handover (licence verbatim/unmeasured, never cleared). */
const LICENCE_CLAIM =
  /\b(cc0|public domain|no attribution|cleared|commercial(ly)?\s+(use\s+)?(allowed|ok|cleared|permitted|rights?|projects?|purposes?)|free\s+for\s+commercial|for\s+commercial\s+(use|projects?|purposes?)|royalty[- ]free|unlimited\s+(commercial|use|rights?)|monetis\w*|monetiz\w*)\b/i;
const DISCLOSURE_NONE =
  /\b(none required|no disclosure( required)?|disclosure not required|not required|no ai disclosure)\b/i;

export function formatReelHandoverForChat(handle: string, run: ReelRun): string {
  // Batch 73: a getter run fails closed to the withheld handover.
  try {
    return formatReelHandoverForChatInner(handle, run);
  } catch {
    return [
      'Reel Review Handover withheld — run facts unmeasured.',
      'AI Disclosure: unmeasured — do not post until disclosure is confirmed.',
      '',
      'Note: Auto-publish is OFF. Creator must approve and upload manually.',
    ].join('\n');
  }
}
function formatReelHandoverForChatInner(handle: string, run: ReelRun): string {
  const note =
    'Note: Auto-publish is OFF. Creator must approve and upload manually.';
  // Batch 52: a null/corrupt run withholds the handover, never throws
  // and never states forged facts.
  if (!run || typeof run !== 'object') {
    return [
      'Reel Review Handover withheld — run facts unmeasured.',
      'AI Disclosure: unmeasured — do not post until disclosure is confirmed.',
      '',
      note,
    ].join('\n');
  }
  const r = run as unknown as Record<string, unknown>;
  const safeHandle = safeText(handle, 80) ?? '[handle withheld]';
  const rawTitle = safeText(r.title, 200);
  const title = rawTitle && !hasFarFutureYear(rawTitle)
    ? rawTitle : '(title withheld)';
  const format = REEL_FORMATS.includes(r.recommendedFormat as never)
    ? (r.recommendedFormat as string)
    : 'format unmeasured';
  const rawSlot = safeText(r.suggestedPostTimeIst, 80);
  const slot = rawSlot && !hasFarFutureYear(rawSlot)
    ? rawSlot : 'slot unmeasured';
  const status = REEL_STATUSES.includes(r.approvalStatus as never)
    ? (r.approvalStatus as string).replace(/_/g, ' ')
    : 'status unmeasured (withheld)';

  // Critique fact: exact verdict + finite score 1–10, else unmeasured
  // (never "999/10").
  let critiqueSummary = 'Not scored';
  const critique = r.critique as Record<string, unknown> | null | undefined;
  if (critique !== undefined && critique !== null) {
    const score = critique.overallScore;
    critiqueSummary =
      (critique.verdict === 'PASS' || critique.verdict === 'FAIL') &&
      typeof score === 'number' &&
      Number.isFinite(score) &&
      score >= 1 &&
      score <= 10
        ? `${critique.verdict} (${score}/10)`
        : 'Not scored (critique unmeasured)';
  }

  const audioRaw = safeText(r.audioTrackNote, 300, true);
  const audio =
    audioRaw === null
      ? 'audio note withheld (unmeasured)'
      : LICENCE_CLAIM.test(audioRaw)
        ? 'licence note withheld — licence unmeasured, never cleared here'
        : audioRaw;

  // Disclosure fact: missing/forged "None required" never states no
  // disclosure is needed.
  const disclosure = r.aiDisclosure as Record<string, unknown> | null | undefined;
  const disclosureText =
    disclosure && typeof disclosure === 'object'
      ? safeText(disclosure.disclosureText, 500)
      : null;
  const disclosureLine =
    disclosureText && !DISCLOSURE_NONE.test(disclosureText)
      ? disclosureText
      : 'unmeasured — do not post until disclosure is confirmed';

  // Batch 73: bound captionOptions before scanning — 200k captions
  // are not searched; an over-cap list withholds the caption.
  const captionsOverCap = Array.isArray(r.captionOptions)
    && r.captionOptions.length > 20;
  const captions = Array.isArray(r.captionOptions) && !captionsOverCap
    ? r.captionOptions : [];
  const chosen =
    captions.find(
      (c) =>
        c &&
        typeof c === 'object' &&
        (c as Record<string, unknown>).id === r.selectedCaptionId,
    ) ?? captions[0];
  let captionLine = captionsOverCap
    ? '(Caption withheld — caption list over the 20 cap, unmeasured.)'
    : '(No caption selected)';
  if (chosen && typeof chosen === 'object') {
    const text = safeText((chosen as Record<string, unknown>).text, 2200);
    captionLine =
      text ?? '(Caption withheld — sensitive/injection or overlong text.)';
  }

  const lines = [
    `[${safeHandle}] Reel Review Handover — "${title}"`,
    `Format: ${format} | Suggested Slot: ${slot}`,
    `Stranger Critique: ${critiqueSummary} | Status: ${status}`,
    `Audio: ${audio}`,
    `AI Disclosure: ${disclosureLine}`,
    '',
    'Selected Caption:',
    captionLine,
    '',
    note,
  ];

  return lines.join('\n');
}
