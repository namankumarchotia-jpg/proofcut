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
 *  - assertHookIsFresh (post-generation guard) and ensureFreshHook /
 *    runWithHookGuard (one provider retry with the keyword requirement
 *    explicit, then deterministic repair, then a labelled fallback
 *    template hook — generation never hard-fails on hook freshness).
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

// ── Deterministic repair + labelled fallback (11 Dec live failure) ──
//
// Generation must never hard-fail because a provider hook missed a topic
// keyword (live: Stage 2 HOOK_NOT_FRESH 502, rejected hook "Stop hauling
// massive bags you never actually use."). The guard stays a quality
// check; on failure we (1) retry the provider once with the keyword
// requirement spelled out, (2) deterministically repair the hook by
// naming the topic inside it, and (3) fall back to a labelled
// topic-naming template hook. The draft then waits for human approval
// like any other — a repaired/fallback hook is disclosed, never hidden.

export type HookSource = 'provider' | 'repaired' | 'fallback_template';
export interface EnsuredHook {
  hook: string;
  source: HookSource;
  /** Plain-language disclosure for generationRepairs / audit. */
  note?: string;
  rejectedHook?: string;
  rejectedReason?: string;
}

const hookWords = (t: string) => t.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
const stripEndPunct = (t: string) => t.replace(/[.!?]+$/, '').trim();
const capFirst = (t: string) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : t);
const WEAK_TAIL = new Set([
  'you', 'your', 'never', 'actually', 'really', 'just', 'very', 'too', 'it',
  'this', 'that', 'the', 'a', 'an', 'to', 'for', 'with', 'and', 'or', 'so',
  'my', 'our', 'is', 'are', 'be', 'of', 'in', 'on', 'at', 'by',
]);

function trimHookWords(text: string, maxWords: number): string {
  let words = hookWords(stripEndPunct(text)).slice(0, Math.max(1, maxWords));
  while (words.length > 2 && WEAK_TAIL.has(words[words.length - 1].toLowerCase().replace(/[^a-z]/g, ''))) {
    words = words.slice(0, -1);
  }
  return words.join(' ');
}

function hookPasses(hook: string, exemplars: string[], topic: string): boolean {
  try {
    assertHookIsFresh(hook, exemplars, topic);
    assertHookQuality(hook);
    return true;
  } catch {
    return false;
  }
}

/** Topic-naming template hook, <=9 words, labelled as a template. */
export function fallbackHookFromTopic(topic: string, exemplars: string[] = []): string {
  const keywords = topicKeywords(topic);
  const phrase = keywords.slice(0, 2).join(' ');
  const single = keywords[0] ?? '';
  const candidates = phrase
    ? [
        `${capFirst(phrase)}: what nobody tells you`,
        `The truth about ${phrase}`,
        `${capFirst(phrase)}, explained simply`,
        `Stop getting ${single} wrong`,
        `${capFirst(single)} mistakes that cost you`,
      ]
    : ['Watch this before you start', 'The part nobody shows you'];
  for (const c of candidates) {
    if (hookWords(c).length <= HOOK_MAX_WORDS && hookPasses(c, exemplars, topic)) return c;
  }
  // Last resort: first candidate trimmed to fit (still names the topic).
  return trimHookWords(candidates[0], HOOK_MAX_WORDS);
}

/**
 * Deterministically repair a rejected hook: strip a banned opener,
 * shorten to <=9 words, and name the topic inside the hook itself.
 * Returns source 'repaired' when the provider's words survive, or
 * 'fallback_template' when they cannot (empty/generic/too similar).
 */
export function repairHook(hookIn: string, exemplars: string[], topic: string): EnsuredHook {
  const original = (hookIn ?? '').trim();
  if (original && hookPasses(original, exemplars, topic)) {
    return { hook: original, source: 'provider' };
  }
  const keywords = topicKeywords(topic);
  const phrase = keywords.slice(0, 2).join(' ');
  let base = stripEndPunct(original);
  const lower = base.toLowerCase();
  for (const opener of BANNED_HOOK_OPENERS) {
    if (lower.startsWith(opener)) {
      base = capFirst(base.slice(opener.length).replace(/^[\s,:-]+/, ''));
      break;
    }
  }
  const candidates: string[] = [];
  if (base && phrase) {
    const phraseWords = hookWords(phrase).length;
    // "Stop hauling massive bags you never use — packing light"
    candidates.push(`${trimHookWords(base, HOOK_MAX_WORDS - phraseWords)} — ${phrase}`);
    // "Packing light: stop hauling massive bags"
    candidates.push(`${capFirst(phrase)}: ${trimHookWords(base.charAt(0).toLowerCase() + base.slice(1), HOOK_MAX_WORDS - phraseWords)}`);
    if (keywords[0] && phraseWords > 1) {
      candidates.push(`${trimHookWords(base, HOOK_MAX_WORDS - 1)} — ${keywords[0]}`);
    }
  } else if (base) {
    candidates.push(trimHookWords(base, HOOK_MAX_WORDS));
  }
  for (const c of candidates) {
    if (hookWords(c).length <= HOOK_MAX_WORDS && hookPasses(c, exemplars, topic)) {
      return {
        hook: c,
        source: 'repaired',
        rejectedHook: original,
        note: `Hook repaired deterministically (provider hook "${original}" failed the freshness/quality guard); topic named in the hook: "${c}". Review it before approving.`,
      };
    }
  }
  const fallback = fallbackHookFromTopic(topic, exemplars);
  return {
    hook: fallback,
    source: 'fallback_template',
    rejectedHook: original,
    note: `Fallback template hook used (provider hook "${original || '(empty)'}" could not be repaired): "${fallback}". It is a template naming the topic, not provider copy — review or replace it before approving.`,
  };
}

/**
 * Full ensure path: provider hook -> one provider retry with the keyword
 * requirement explicit -> deterministic repair -> labelled fallback.
 * Never throws HookFreshnessError; non-guard provider errors propagate.
 */
export async function ensureFreshHook(
  generate: (rejectedHook?: string, retryInstruction?: string) => Promise<string> | string,
  exemplars: string[],
  topic: string
): Promise<EnsuredHook> {
  let first = '';
  try {
    first = await generate();
    assertHookIsFresh(first, exemplars, topic);
    assertHookQuality(first);
    return { hook: first, source: 'provider' };
  } catch (err) {
    if (!(err instanceof HookFreshnessError)) throw err;
    const keywords = topicKeywords(topic);
    const instruction =
      `Write a NEW hook of at most ${HOOK_MAX_WORDS} words` +
      (keywords.length
        ? ` that contains at least one of these topic keywords verbatim: ${keywords.join(', ')}`
        : '') +
      `. Do not repeat "${first}" (${err.reason}) and do not copy any style exemplar.`;
    let second = '';
    try {
      second = await generate(first, instruction);
      assertHookIsFresh(second, exemplars, topic);
      assertHookQuality(second);
      return { hook: second, source: 'provider', rejectedHook: first, rejectedReason: err.reason };
    } catch (err2) {
      if (!(err2 instanceof HookFreshnessError)) throw err2;
      const ensured = repairHook(second || first, exemplars, topic);
      return { ...ensured, rejectedReason: err2.reason };
    }
  }
}

export async function runWithHookGuard(
  generate: (rejectedHook?: string, retryInstruction?: string) => Promise<string> | string,
  exemplars: string[],
  topic: string,
  onEnsured?: (ensured: EnsuredHook) => void
): Promise<string> {
  const ensured = await ensureFreshHook(generate, exemplars, topic);
  onEnsured?.(ensured);
  return ensured.hook;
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
