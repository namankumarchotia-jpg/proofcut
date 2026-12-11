import type { CaptionOption } from '../types/studio';

const BANNED_HYPE_WORDS = [
  'unlock',
  'transform',
  'skyrocket',
  'game-changer',
  'game changer',
  'unleash',
  'supercharge',
  'crush your goals',
  'level up your',
  'secret hack',
  'follow for more',
];

export interface CaptionLintResult {
  passed: boolean;
  issues: string[];
  hashtagCount: number;
}

/**
 * Deterministic voice linter enforcing Section 4 & 13 rules for @dead_deeds:
 * - No banned AI/marketing words ("unlock", "transform", "follow for more", etc.)
 * - No numbered lists ("1.", "2.")
 * - No colon headings ("Hook:", "Takeaway:", "Lesson:")
 * - At most 1 hashtag (no hashtag stacks)
 * - Short lines, human 11 PM text feel
 */
export function lintCreatorCaption(rawText: string): CaptionLintResult {
  const text = (rawText || '').trim();
  const issues: string[] = [];

  if (!text) {
    return { passed: false, issues: ['Caption is empty.'], hashtagCount: 0 };
  }

  const lower = text.toLowerCase();
  for (const phrase of BANNED_HYPE_WORDS) {
    if (lower.includes(phrase)) {
      issues.push(`Contains banned AI/sales phrase "${phrase}".`);
    }
  }

  if (/(?:^|\n)\s*\d+[.)]\s+/m.test(text)) {
    issues.push('Contains a numbered list (disallowed — write like texting a friend at 11 PM).');
  }

  if (/(?:^|\n)\s*[A-Za-z][A-Za-z\s]{1,22}:\s+\S/m.test(text)) {
    issues.push('Contains a colon heading (disallowed — remove "Label:" prefixes).');
  }

  const hashtags = text.match(/#[A-Za-z0-9_]+/g) ?? [];
  if (hashtags.length > 1) {
    issues.push(`Contains ${hashtags.length} hashtags (maximum is 1 hashtag).`);
  }

  if (text.length > 420) {
    issues.push('Too long (>420 chars) for a tight 11 PM short-video caption.');
  }

  return {
    passed: issues.length === 0,
    issues,
    hashtagCount: hashtags.length,
  };
}

/**
 * Cleans up a caption to enforce hard rules while preserving the creator's
 * wording, then runs the deterministic linter. v4 guard audit: numbered
 * lists, colon headings, banned hype phrases, hashtag stacks and over-long
 * captions are repaired deterministically (labelled in repairNotes) instead
 * of only failing lint with no repair attempt. Wording is never replaced
 * with invented copy — banned phrases are removed, structure markers are
 * stripped, and an over-long caption is truncated at a line boundary.
 */
export function normalizeAndLintCaption(
  id: string,
  style: CaptionOption['style'],
  label: string,
  rawText: string,
  opts?: { repair?: boolean }
): CaptionOption {
  const repairNotes: string[] = [];
  let cleaned = (rawText || '').trim();
  // Repair is for provider-authored captions. User-authored copy (upload
  // reel topic captions) passes repair:false so a rule break stays a
  // visible blocking issue instead of being silently rewritten.
  const repair = opts?.repair !== false;

  // Numbered list markers ("1. ...", "2) ...") -> plain lines.
  const withoutNumbers = repair ? cleaned.replace(/(^|\n)\s*\d+[.)]\s+/g, '$1') : cleaned;
  if (withoutNumbers !== cleaned) {
    repairNotes.push('Removed numbered-list markers from the post caption.');
    cleaned = withoutNumbers;
  }

  // Colon headings ("Lesson: ...") -> the text after the heading.
  const withoutHeadings = !repair ? cleaned : cleaned.replace(
    /(^|\n)\s*([A-Za-z][A-Za-z\s]{1,22}):\s+/g,
    (m, prefix: string, heading: string) =>
      /^(https?|www)$/i.test(heading.trim()) ? m : prefix
  );
  if (withoutHeadings !== cleaned) {
    repairNotes.push('Removed colon heading(s) from the post caption.');
    cleaned = withoutHeadings;
  }

  // Banned hype phrases are removed, never swapped for invented copy.
  for (const phrase of repair ? BANNED_HYPE_WORDS : []) {
    const re = new RegExp(`\\b${phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi');
    if (re.test(cleaned)) {
      cleaned = cleaned.replace(re, '').replace(/[ \t]{2,}/g, ' ').replace(/\s+([.!?])/g, '$1').trim();
      repairNotes.push(`Removed banned hype phrase "${phrase}" from the post caption.`);
    }
  }

  // Keep at most 1 hashtag if model accidentally stacked them
  const foundTags = cleaned.match(/#[A-Za-z0-9_]+/g) ?? [];
  if (foundTags.length > 1) {
    const keep = foundTags[0];
    cleaned = cleaned.replace(/#[A-Za-z0-9_]+/g, '').replace(/\s{2,}/g, ' ').trim();
    cleaned = `${cleaned}\n${keep}`;
    repairNotes.push(`Trimmed ${foundTags.length} stacked hashtags to 1 in the post caption.`);
  }

  // Over-long: truncate at a line/word boundary, labelled.
  if (repair && cleaned.length > 420) {
    const cut = cleaned.slice(0, 420);
    const boundary = Math.max(cut.lastIndexOf('\n'), cut.lastIndexOf(' '));
    cleaned = (boundary > 200 ? cut.slice(0, boundary) : cut).trim();
    repairNotes.push('Truncated the post caption to the 420-character limit at a word boundary.');
  }

  cleaned = cleaned.replace(/\n{3,}/g, '\n\n').trim();
  const lint = lintCreatorCaption(cleaned);
  return {
    id,
    style,
    label,
    text: cleaned,
    lintPassed: lint.passed,
    lintIssues: lint.issues,
    ...(repairNotes.length ? { repairNotes } : {}),
  };
}
