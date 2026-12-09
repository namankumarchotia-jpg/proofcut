/**
 * Round 15 — canned-hook fix.
 *
 * Principle: theme-pack hook/script samples are STYLE EXEMPLARS shown to the LLM.
 * They never become the hook, an on-screen caption, a voiceover line, or any
 * other field the user sees. This module holds the pieces that enforce that and
 * that must be testable without the full server:
 *
 *  - the directive labels + helpers shared by autoTheme.ts and the pipeline,
 *  - the Stage 2 "TOPIC" prompt section,
 *  - assertHookIsFresh (post-generation guard) and runWithHookGuard
 *    (one retry with the rejected hook quoted as "do not repeat", then fail closed).
 *
 * Pure functions only — no network, no Gemini client — so the regression tests
 * can drive them with a deterministic fake LLM.
 */
import { THEME_PACKS } from './themeSystem';
// ── Directive labels (shared by formatAutoThemeDirectiveForPrompt and the pipeline) ──

export const DIRECTIVE_TOPIC_LABEL = 'TOPIC (required, subject of the reel):';

export const DIRECTIVE_EXEMPLARS_LABEL =
'STYLE EXEMPLARS — imitate the technique only; NEVER reuse, quote or paraphrase these, and the hook must be about the TOPIC:';

/** Returns the topic from a Studio directive's TOPIC line, or '' when there is none. */
export function extractTopicFromDirective(directive?: string | null): string {
  if (!directive) return '';
  for (const line of directive.split('\n')) {
    const trimmed = line.trim();
    if (trimmed.startsWith(DIRECTIVE_TOPIC_LABEL)) {
      return trimmed.slice(DIRECTIVE_TOPIC_LABEL.length).trim();
    }
  }
  return '';
}

/** Removes the TOPIC line (the topic is sent to the model once, as its own block). */
export function stripTopicLineFromDirective(directive?: string | null): string {
  if (!directive) return '';
  return directive
    .split('\n')
    .filter((line) => !line.trim().startsWith(DIRECTIVE_TOPIC_LABEL))
    .join('\n')
    .trim();
}

/**
 * Removes the STYLE EXEMPLARS block (label line + its "- " bullet lines). Used for
 * helpers that scan the directive for keywords (music mood, Knowledge Book) so the
 * exemplar text cannot steer them.
 */
export function stripStyleExemplarsBlock(directive?: string | null): string {
  if (!directive) return '';
  const out: string[] = [];
  let inBlock = false;
  for (const line of directive.split('\n')) {
    const trimmed = line.trim();
    if (trimmed.startsWith(DIRECTIVE_EXEMPLARS_LABEL)) {
      inBlock = true;
      continue;
    }
    if (inBlock && trimmed.startsWith('- ')) continue;
    inBlock = false;
    out.push(line);
  }
  return out.join('\n').trim();
}

// ── Exemplar inventory ──────────────────────────────────────────────────────────
/** Every pack's hook + script exemplars (the guard checks output against all of them). */
export function collectAllPackExemplars(): string[] {
  const all = new Set<string>();
  for (const pack of Object.values(THEME_PACKS)) {
    for (const t of pack.hookExemplars) if (t.trim()) all.add(t);
    for (const t of pack.scriptStyleExemplars) if (t.trim()) all.add(t);
  }
  return Array.from(all);
}

export function measureSimilarity(a: string, b: string): number {
  const tokensA = new Set(a.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean));
  const tokensB = new Set(b.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean));
  if (tokensA.size === 0 && tokensB.size === 0) return 0;
  let intersection = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) intersection++;
  }
  const union = tokensA.size + tokensB.size - intersection;
  return intersection / union;
}

export const HOOK_SIMILARITY_THRESHOLD = 0.5;
export const HOOK_MIN_SHARED_WORD_RUN = 6;

export function longestCommonWordRun(a: string, b: string): number {
  const tokensA = a.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const tokensB = b.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const n = tokensA.length;
  const m = tokensB.length;
  let maxLen = 0;
  const dp = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      if (tokensA[i - 1] === tokensB[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
        if (dp[i][j] > maxLen) maxLen = dp[i][j];
      } else {
        dp[i][j] = 0;
      }
    }
  }
  return maxLen;
}

export function isTooSimilar(hook: string, exemplar: string): boolean {
  return (
    measureSimilarity(hook, exemplar) >= HOOK_SIMILARITY_THRESHOLD ||
    longestCommonWordRun(hook, exemplar) >= HOOK_MIN_SHARED_WORD_RUN
  );
}

export class HookFreshnessError extends Error {
  reason: string;
  offendingExemplar?: string;
  constructor(reason: string, offendingExemplar?: string) {
    super(offendingExemplar ? `${reason}: ${offendingExemplar}` : reason);
    this.name = 'HookFreshnessError';
    this.reason = reason;
    this.offendingExemplar = offendingExemplar;
  }
}

export function topicKeywords(topic: string): string[] {
  if (!topic) return [];
  const stopwords = new Set([
    'a', 'an', 'the', 'and', 'or', 'of', 'to', 'in', 'on', 'for', 'with', 'your',
    'you', 'how', 'why', 'what', 'when', 'is', 'are', 'was', 'were', 'be', 'been',
    'it', 'its', 'this', 'that', 'these', 'those', 'as', 'at', 'by', 'from', 'into',
    'about', 'over', 'under', 'after', 'before', 'not', 'no', 'do', 'does', 'did',
    'can', 'could', 'will', 'would', 'should', 'my', 'our', 'their', 'his', 'her',
    'but', 'so', 'if', 'than', 'then', 'there', 'here'
  ]);
  const tokens = topic.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const result: string[] = [];
  const seen = new Set<string>();
  for (const t of tokens) {
    if (t.length >= 3 && !stopwords.has(t) && !seen.has(t)) {
      result.push(t);
      seen.add(t);
    }
  }
  return result;
}

// ── Hook quality (Claude review #2: hooks capped at nine words, banned openers) ──

/** A hook a stranger cannot read in ~2s is not a hook. Hard cap, prompt + guard. */
export const HOOK_MAX_WORDS = 9;

/**
 * Generic openers that mark a hook as slop before the topic even lands.
 * Matched at the start of the hook, case-insensitive. "Most people..." is
 * the live 8 Dec failure ("Most people treat index funds like a casino
 * rather than a machine." — 12 words on the blocked first reel).
 */
export const BANNED_HOOK_OPENERS = [
  'most people',
  'hey guys',
  'welcome back',
  "in today's video",
  'in todays video',
  'did you know',
  'follow for more',
  'watch till the end',
  'watch until the end',
  'wait till the end',
  'unlock your',
  'transform your',
  'in this video',
  'today we will',
  "let's talk about",
  'lets talk about',
] as const;

export function checkHookQuality(hook: string): string[] {
  const issues: string[] = [];
  const text = (hook ?? '').trim();
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return ['empty hook'];
  if (words.length > HOOK_MAX_WORDS) {
    issues.push(
      `hook is ${words.length} words (max ${HOOK_MAX_WORDS}) — a stranger must read it in about 2 seconds`
    );
  }
  const normalized = text.toLowerCase().replace(/^[^a-z0-9]+/, '');
  for (const opener of BANNED_HOOK_OPENERS) {
    if (
      normalized === opener ||
      normalized.startsWith(`${opener} `) ||
      normalized.startsWith(`${opener},`)
    ) {
      issues.push(
        `hook opens with the banned generic opener "${opener}" — start on the specific conflict`
      );
      break;
    }
  }
  return issues;
}

export function assertHookQuality(hook: string): void {
  const issues = checkHookQuality(hook);
  if (issues.length > 0) throw new HookFreshnessError(issues.join('; '));
}

export function assertHookIsFresh(hook: string, exemplars: string[], topic: string): void {
  const hookTokens = hook.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  if (hookTokens.length === 0) {
    throw new HookFreshnessError('empty hook');
  }
  const keywords = topicKeywords(topic);
  if (keywords.length > 0) {
    const hookTokenSet = new Set(hookTokens);
    if (!keywords.some(k => hookTokenSet.has(k))) {
      throw new HookFreshnessError('hook does not contain a topic keyword');
    }
  }
  for (const exemplar of exemplars) {
    if (isTooSimilar(hook, exemplar)) {
      throw new HookFreshnessError('hook is too similar to a style exemplar', exemplar);
    }
  }
}

export async function runWithHookGuard(
  generate: (rejectedHook?: string) => Promise<string> | string,
  exemplars: string[],
  topic: string
): Promise<string> {
  let hook: string;
  try {
    hook = await generate();
    assertHookIsFresh(hook, exemplars, topic);
    assertHookQuality(hook);
    return hook;
  } catch (err) {
    if (!(err instanceof HookFreshnessError)) throw err;
    const secondHook = await generate(hook!);
    assertHookIsFresh(secondHook, exemplars, topic);
    assertHookQuality(secondHook);
    return secondHook;
  }
}

export function buildTopicPromptSection(topic: string, exemplars: string[]): string {
  const lines = [
    `${DIRECTIVE_TOPIC_LABEL} ${topic}`,
    `The hook MUST be written fresh for TOPIC in the theme's hook style, at most ${HOOK_MAX_WORDS} words, and must not open with a generic opener (${BANNED_HOOK_OPENERS.slice(0, 6).join(' / ')}). It must not copy or closely paraphrase any exemplar. Hook, on-screen captions and voiceover must be original to this topic.`,
    DIRECTIVE_EXEMPLARS_LABEL
  ];
  for (const ex of exemplars) {
    if (ex.trim()) {
      lines.push(`- ${ex}`);
    }
  }
  return lines.join('\n');
}
