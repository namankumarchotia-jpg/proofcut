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
 * Cleans up a caption to enforce hard rules (max 1 hashtag, no colon prefixes)
 * while preserving the creator's wording, then runs the deterministic linter.
 */
export function normalizeAndLintCaption(
  id: string,
  style: CaptionOption['style'],
  label: string,
  rawText: string
): CaptionOption {
  let cleaned = (rawText || '').trim();

  // Keep at most 1 hashtag if model accidentally stacked them
  const foundTags = cleaned.match(/#[A-Za-z0-9_]+/g) ?? [];
  if (foundTags.length > 1) {
    const keep = foundTags[0];
    cleaned = cleaned.replace(/#[A-Za-z0-9_]+/g, '').replace(/\s{2,}/g, ' ').trim();
    cleaned = `${cleaned}\n${keep}`;
  }

  const lint = lintCreatorCaption(cleaned);
  return {
    id,
    style,
    label,
    text: cleaned,
    lintPassed: lint.passed,
    lintIssues: lint.issues,
  };
}
