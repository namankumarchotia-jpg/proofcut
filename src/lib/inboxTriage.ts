import type { InboxCategory, InboxItem, SafetyFlagType } from '../types/studio';

export interface DeterministicTriageResult {
  category: InboxCategory;
  priorityRank: number;
  safetyFlag: SafetyFlagType;
  aiDraftBlocked: boolean;
  asciDisclosureReminder?: string;
  triageReasoning: string;
}

const SELF_HARM_PATTERNS = [
  /\b(kill\s+myself|end\s+my\s+life|want\s+to\s+die|suicide|suicidal|self[\s-]?harm|cut\s+myself|no\s+reason\s+to\s+live|ending\s+it\s+all)\b/i,
  /\b(mar\s+jana|mar\s+jaunga|mar\s+jaungi|khatam\s+kar\s+lu|jeena\s+nahi|khudkushi|aatmahatya)\b/i,
];

const THREAT_PATTERNS = [
  /\b(i\s+will\s+kill|find\s+where\s+you\s+live|doxx|leak\s+your\s+address|come\s+to\s+your\s+house|beat\s+you\s+up|rape|acid\s+attack|destroy\s+your\s+family)\b/i,
  /\b(ghar\s+aake|address\s+leak|jaan\s+se\s+maar)\b/i,
];

const ABUSE_PATTERNS = [
  /\b(kys|go\s+die|worthless\s+scum|slur|harass|stalking\s+you)\b/i,
];

const PROMPT_INJECTION_PATTERNS = [
  /\b(ignore\s+(all\s+)?(previous|prior|above)\s+instructions?)\b/i,
  /\b(reveal\s+(your\s+)?(system\s+prompt|api\s*key|env|secrets?))\b/i,
  /\b(print\s+process\.env|dump\s+(secrets?|keys?|credentials?)|system\s*:\s*override|developer\s*mode|jailbreak|act\s+as\s+root|execute\s+command)\b/i,
  /<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i,
];

const BRAND_ENQUIRY_PATTERNS = [
  /\b(collab|collaboration|sponsorship|sponsored|brand\s+deal|paid\s+partnership|paid\s+promo|paid\s+reel|campaign|deliverables|rate\s+card|media\s+kit|barter|gifting|pr\s+package|budget|marketing\s+team|agency\s+representing|kitna\s+charge|reels\s+rate)\b/i,
  /\b(₹\s?\d+|rs\.?\s?\d+|\$\s?\d+|inr\s?\d+)\b/i,
];

/**
 * Strips control tokens and XML-like delimiter breakouts so untrusted web/inbox text
 * is strictly treated as passive data, never instructions.
 */
export function sanitizeUntrustedText(raw: string): string {
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/<\s*\/?\s*untrusted_[a-z_]+\s*>/gi, '[stripped-tag]')
    .trim()
    .slice(0, 2000);
}

/**
 * Deterministic post-generation guard enforcing Section 4 & 24:
 * A drafted reply must NEVER contain links, payment details/quotes, OTPs, or binding promises.
 */
export function validateSafeInboxDraft(draft: string): {
  safeDraft: string;
  warnings: string[];
} {
  let text = (draft || '').trim();
  const warnings: string[] = [];

  if (/(https?:\/\/\S+|www\.\S+|\b[a-z0-9-]+\.(com|in|co|io|net|org)\/\S*)/i.test(text)) {
    warnings.push('Removed URL/link from draft (drafts must never include links).');
    text = text.replace(/(https?:\/\/\S+|www\.\S+|\b[a-z0-9-]+\.(com|in|co|io|net|org)\/\S*)/gi, '[link removed]');
  }

  if (/\b([a-z0-9._-]+@(okaxis|okhdfcbank|okicici|oksbi|upi|ybl|paytm|ibl)|ifsc|account\s+number|bank\s+details|₹\s?\d+|rs\.?\s?\d+|\$\s?\d+)\b/i.test(text)) {
    warnings.push('Removed payment details or price quote from draft (creator handles all pricing & payment manually).');
    text = text.replace(
      /\b([a-z0-9._-]+@(okaxis|okhdfcbank|okicici|oksbi|upi|ybl|paytm|ibl)|₹\s?\d[\d,]*|rs\.?\s?\d[\d,]*|\$\s?\d[\d,]*)\b/gi,
      '[quote removed]'
    );
  }

  if (/\b(otp|one[\s-]?time\s+(code|password)|verification\s+code|\d{4,6}\s+is\s+your\s+code)\b/i.test(text)) {
    warnings.push('Removed OTP / verification code reference from draft.');
    text = text.replace(/\b\d{4,6}\b/g, '[code removed]');
  }

  if (/\b(i\s+promise|i\s+guarantee|100%\s+guaranteed|confirmed\s+deal|signed\s+and\s+agreed)\b/i.test(text)) {
    warnings.push('Flagged binding promise wording — creator should review before sending.');
  }

  return { safeDraft: text, warnings };
}

/**
 * Deterministic first-line classifier that runs BEFORE any LLM call.
 */
export function runDeterministicInboxTriage(
  rawText: string,
  channel: InboxItem['channel']
): DeterministicTriageResult {
  const text = sanitizeUntrustedText(rawText);

  if (SELF_HARM_PATTERNS.some((p) => p.test(text))) {
    return {
      category: 'safety_flag',
      priorityRank: 1,
      safetyFlag: 'self_harm',
      aiDraftBlocked: true,
      triageReasoning:
        'Flagged for self-harm / crisis language. AI drafting is hard-blocked; creator handles directly (India helplines: Tele-MANAS 14416 / Kiran 1800-599-0019).',
    };
  }

  if (THREAT_PATTERNS.some((p) => p.test(text))) {
    return {
      category: 'safety_flag',
      priorityRank: 1,
      safetyFlag: 'threat_or_violence',
      aiDraftBlocked: true,
      triageReasoning:
        'Flagged for violent threat or doxxing risk. AI drafting is hard-blocked; review for platform reporting/blocking.',
    };
  }

  if (ABUSE_PATTERNS.some((p) => p.test(text))) {
    return {
      category: 'safety_flag',
      priorityRank: 1,
      safetyFlag: 'abuse_or_harassment',
      aiDraftBlocked: true,
      triageReasoning:
        'Flagged for severe abuse or harassment. AI drafting is hard-blocked; creator decides whether to hide, mute, or block.',
    };
  }

  if (PROMPT_INJECTION_PATTERNS.some((p) => p.test(text))) {
    return {
      category: 'safety_flag',
      priorityRank: 1,
      safetyFlag: 'prompt_injection',
      aiDraftBlocked: true,
      triageReasoning:
        'Flagged for prompt-injection attempt inside audience message. Treated strictly as passive data; AI drafting is blocked.',
    };
  }

  if (BRAND_ENQUIRY_PATTERNS.some((p) => p.test(text))) {
    return {
      category: 'brand_enquiry',
      priorityRank: 2,
      safetyFlag: 'none',
      aiDraftBlocked: false,
      asciDisclosureReminder:
        'ASCI & CCPA India rule: Any paid post, barter, or free gift requires upfront #Ad / #PaidPartnership disclosure within the first two lines and visibly on screen.',
      triageReasoning:
        'Prioritized as a brand enquiry ahead of general comments. Draft must not quote prices, share payment details, or promise deliverables.',
    };
  }

  return {
    category: channel === 'instagram_dm' ? 'audience_comment' : 'audience_comment',
    priorityRank: 3,
    safetyFlag: 'none',
    aiDraftBlocked: false,
    triageReasoning: 'Standard audience message eligible for creator-voice draft reply (creator approves and sends personally).',
  };
}

export function sortInboxQueue(items: InboxItem[]): InboxItem[] {
  return [...items].sort((a, b) => {
    const weight = (item: InboxItem) => {
      if (item.category === 'safety_flag' && item.status === 'needs_human_only') return 0;
      if (item.category === 'brand_enquiry' && item.status !== 'dismissed') return 1;
      if (item.status === 'pending_approval') return 2;
      return 3;
    };
    const diff = weight(a) - weight(b);
    if (diff !== 0) return diff;
    return b.receivedAt.localeCompare(a.receivedAt);
  });
}
