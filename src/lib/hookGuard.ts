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
import { hasUnsafeClaimText } from './proofCard';
import { ownerClaimLabelUnsafe } from './ownerTextFold';

// ── Batch 43 (batch42 hunt item 6): exact validation at source ──
// Invisible/bidi characters (ZWJ/ZWNJ excluded — legitimate in
// Hindi/Odia conjuncts), Unicode-aware tokenisation, normalised
// banned-opener matching, and invented-figure binding. A hook is
// only ever returned as source 'provider' when its stake figures
// are supplied by the topic or the buyer detail; structural counts
// (a numbered-list promise of 12 or fewer, spelled or digit) are
// format, not an invented stake.
const INVISIBLE_CHARS =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b\u200e\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}]/u;
const INVISIBLE_GLOBAL =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b\u200e\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}]/gu;

/** Lowercase word tokens, Unicode letters/numbers/marks kept whole. */
export function hookTokens(text: unknown): string[] {
  if (typeof text !== 'string') return [];
  return text
    .replace(INVISIBLE_GLOBAL, ' ')
    .toLowerCase()
    .split(/[^\p{L}\p{N}\p{M}]+/u)
    .filter(Boolean);
}

/** Opener comparison form: spacing/hyphen/invisible/curly variants collapse. */
function normalizeOpenerText(s: string): string {
  return s
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(INVISIBLE_GLOBAL, ' ')
    .replace(/[^a-z0-9']+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const MAX_EXEMPLARS = 200;
const MAX_EXEMPLAR_CHARS = 1000;
/**
 * Batch 58 (batch57 hunt #1, worst): sensitive / guarantee /
 * injection / clearance text must never pass the hook check, land
 * in a fallback/repaired hook, or be quoted verbatim into the
 * topic prompt section or a repair note. A phone+guarantee hook
 * previously checked clean and the phone was embedded in the
 * fallback hook itself. Boolean only — never echoed.
 */
function unsafeHookText(text: unknown): boolean {
  // Batch 101 (batch100 hunt #1, worst): the proofCard screen
  // missed secret/token label+code, guaranteeing, leet clearance
  // (cl34red), disregard/forget/override injection and spelled-
  // out phone, so such a hook checked quality-clean, shipped as
  // source 'provider', named the fallback, and was quoted into
  // the provider topic prompt. The owner-fold delta belts the
  // screen at this single seam (every hook/topic/exemplar/
  // buyer-detail read routes through it); bare noun prose
  // ("secret ingredient", "queue token counter", "cleared the
  // desk") still passes by design. Boolean only, never echoed.
  return typeof text === 'string' && text.length > 0
    && (hasUnsafeClaimText(text) || ownerClaimLabelUnsafe(text));
}
/** Valid exemplars only, bounded — for paths that must never throw. */
function sanitizeExemplars(exemplars: unknown): string[] {
  // Batch 101: getter-safe — a throwing element/length getter
  // fails closed to no exemplars, never throws echoing.
  try {
    if (!Array.isArray(exemplars)) return [];
    const out: string[] = [];
    const scan = Math.min(exemplars.length, 1000);
    for (let i = 0; i < scan && out.length < MAX_EXEMPLARS; i++) {
      const e: unknown = exemplars[i];
      if (typeof e === 'string' && e.length <= MAX_EXEMPLAR_CHARS
        && !unsafeHookText(e)) out.push(e);
    }
    return out;
  } catch {
    return [];
  }
}
/** Strict exemplar shape for assert paths: corrupt = unmeasured. */
function exemplarsCorrupt(exemplars: unknown): boolean {
  try {
    if (!Array.isArray(exemplars) || exemplars.length > MAX_EXEMPLARS) {
      return true;
    }
    for (let i = 0; i < exemplars.length; i++) {
      const e: unknown = exemplars[i];
      if (typeof e !== 'string' || e.length > MAX_EXEMPLAR_CHARS) return true;
    }
    return false;
  } catch {
    return true;
  }
}

function figuresOf(s: string): string[] {
  return [
    ...s
      .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x966))
      .replace(/[୦-୯]/g, (d) => String(d.charCodeAt(0) - 0xb66))
      .replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x9e6))
      .matchAll(/\d[\d,]*(?:\.\d+)?/g),
  ].map((m) => m[0].replace(/,/g, ''));
}
// Spelled stake figures: thirteen and up, scale words, percent.
// Zero..twelve are structural counts/qualitative, not a stake.
const SPELLED_STAKE =
  /\b(thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|lakh|crore|million|billion|percent)\b/gi;
const DEV_SPELLED_STAKE =
  /(बीस|तीस|चालीस|पचास|साठ|सत्तर|अस्सी|नब्बे|सौ|हज़ार|हजार|लाख|करोड़|करोड|प्रतिशत)/g;

/**
 * Stake figures in `hook` that neither topic nor buyerDetail
 * supplied (all digit scripts + spelled forms). Digit counts of
 * 12 or fewer are a numbered-list promise, not an invented stake;
 * decimals and larger figures must be supplied verbatim.
 */
export function inventedHookFigures(
  hook: string,
  topic: string,
  buyerDetail?: string,
): string[] {
  if (typeof hook !== 'string') return ['(withheld)'];
  // Batch 101: screened topic/buyer detail supplies no allowed
  // figure — a figure inside screened text is not provenance.
  const allowedText = `${typeof topic === 'string' && !unsafeHookText(topic) ? topic : ''} ${typeof buyerDetail === 'string' && !unsafeHookText(buyerDetail) ? buyerDetail : ''}`;
  const allowed = figuresOf(allowedText);
  const allowedSpelled = new Set([
    ...((allowedText.match(SPELLED_STAKE) ?? []).map((w) => w.toLowerCase())),
    ...(allowedText.match(DEV_SPELLED_STAKE) ?? []),
  ]);
  const bad: string[] = [];
  for (const fig of figuresOf(hook)) {
    const value = Number(fig);
    if (Number.isInteger(value) && value <= 12) continue;
    if (!allowed.includes(fig)) bad.push(fig);
  }
  // A small figure carrying %/currency is a stake, not a count.
  for (const m of hook.matchAll(/(?:[₹$£€]\s*)?(\d[\d,]*(?:\.\d+)?)\s*(%|percent\b)/gi)) {
    const fig = m[1].replace(/,/g, '');
    if (!allowed.includes(fig)) bad.push(fig);
  }
  for (const w of hook.match(SPELLED_STAKE) ?? []) {
    if (!allowedSpelled.has(w.toLowerCase())) bad.push(w.toLowerCase());
  }
  for (const w of hook.match(DEV_SPELLED_STAKE) ?? []) {
    if (!allowedSpelled.has(w)) bad.push(w);
  }
  return [...new Set(bad)];
}
// ── Directive labels (shared by formatAutoThemeDirectiveForPrompt and the pipeline) ──

export const DIRECTIVE_TOPIC_LABEL = 'TOPIC (required, subject of the reel):';

export const DIRECTIVE_EXEMPLARS_LABEL =
'STYLE EXEMPLARS — imitate the technique only; NEVER reuse, quote or paraphrase these, and the hook must be about the TOPIC:';

/** Returns the topic from a Studio directive's TOPIC line, or '' when there is none. */
export function extractTopicFromDirective(directive?: string | null): string {
  if (typeof directive !== 'string' || !directive) return '';
  for (const line of directive.split('\n')) {
    const trimmed = line.trim();
    if (trimmed.startsWith(DIRECTIVE_TOPIC_LABEL)) {
      const topic = trimmed.slice(DIRECTIVE_TOPIC_LABEL.length).trim();
      // Batch 58: a sensitive/guarantee/injection topic is withheld
      // here so it can never be quoted downstream.
      return unsafeHookText(topic) ? '' : topic;
    }
  }
  return '';
}

/** Removes the TOPIC line (the topic is sent to the model once, as its own block). */
export function stripTopicLineFromDirective(directive?: string | null): string {
  if (typeof directive !== 'string' || !directive) return '';
  const stripped = directive
    .split('\n')
    .filter((line) => !line.trim().startsWith(DIRECTIVE_TOPIC_LABEL))
    .join('\n')
    .trim();
  // Batch 101: screened text anywhere in the remainder is
  // withheld whole, never handed back for downstream quoting.
  return unsafeHookText(stripped) ? '' : stripped;
}

/**
 * Removes the STYLE EXEMPLARS block (label line + its "- " bullet lines). Used for
 * helpers that scan the directive for keywords (music mood, Knowledge Book) so the
 * exemplar text cannot steer them.
 */
export function stripStyleExemplarsBlock(directive?: string | null): string {
  if (typeof directive !== 'string' || !directive) return '';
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
  const stripped = out.join('\n').trim();
  // Batch 101: as stripTopicLineFromDirective — screened
  // remainder withheld whole.
  return unsafeHookText(stripped) ? '' : stripped;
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
  // Batch 43: Unicode tokens — an identical Hindi hook is similar,
  // never "not similar" through ASCII-only tokenisation.
  const tokensA = new Set(hookTokens(a));
  const tokensB = new Set(hookTokens(b));
  if (tokensA.size === 0 && tokensB.size === 0) return 0;
  if (tokensA.size === 0 || tokensB.size === 0) return 0;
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
  // Bounded DP: hooks/exemplars are short; cap tokens so corrupt
  // oversize input can never force an O(n·m) blow-up.
  const tokensA = hookTokens(a).slice(0, 128);
  const tokensB = hookTokens(b).slice(0, 128);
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

/**
 * Batch 9 freshness widening. B7 live: the guard disqualified the two
 * fresher hooks — "Stop holding cash in a zero-yield account." and
 * "I kept 40,000 idle and lost value." — for "hook does not contain a
 * topic keyword" because the topic named bank/savings/inflation and
 * the hooks said cash/idle/yield instead. Exact-token matching punished
 * the specific wording the tournament exists to reward. The guard's
 * intent is unchanged (hook must be about the topic, exemplars still
 * checked); matching now also accepts stems (savings~save, losing~lose,
 * yields~yield) and a small set of domain synonym clusters, so a hook
 * naming the same stake in concrete words counts as on-topic while an
 * unrelated hook still fails. Clusters are deliberately narrow and
 * domain-bound — a finance topic accepts finance stake words, not any
 * vivid word.
 */
export function hookWordStem(word: string): string {
  // Batch 43: non-ASCII words stem to themselves — never to ''
  // (an empty stem would match every topic).
  if (typeof word !== 'string') return '';
  const cleaned = word
    .replace(INVISIBLE_GLOBAL, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}]/gu, '');
  if (/[^\x00-\x7f]/.test(cleaned)) return cleaned;
  let w = cleaned;
  // Iterative suffix strip, keeping at least 3 chars of stem:
  // savings -> saving -> sav; save -> sav; losing -> los; lose -> los.
  for (;;) {
    const next = w.replace(/(ing|edly|ed|ies|es|s|e)$/, (m) =>
      m === 'ies' ? 'y' : ''
    );
    if (next === w || next.length < 3) break;
    w = next;
  }
  return w;
}

const TOPIC_SYNONYM_CLUSTERS: readonly (readonly string[])[] = [
  // Money stake cluster (B7: cash / idle / yield / savings).
  [
    'money', 'cash', 'savings', 'saving', 'save', 'bank', 'account',
    'balance', 'deposit', 'idle', 'yield', 'interest', 'inflation',
    'finance', 'financial', 'invest', 'investing', 'investment', 'fund',
    'funds', 'income', 'salary', 'earn', 'earning', 'return', 'returns',
    'price', 'prices', 'cost', 'rupee', 'rupees', 'dollar', 'dollars',
  ],
  ['debt', 'loan', 'credit', 'emi', 'borrow', 'borrowing', 'interest', 'repayment'],
  ['rent', 'landlord', 'tenant', 'housing', 'lease', 'deposit'],
  ['tax', 'taxes', 'gst', 'income', 'deduction', 'filing', 'return'],
  ['job', 'career', 'salary', 'hiring', 'interview', 'resume', 'work'],
  ['business', 'sales', 'customer', 'customers', 'revenue', 'profit', 'startup'],
  ['fitness', 'gym', 'workout', 'muscle', 'weight', 'diet', 'protein', 'running'],
  ['skin', 'skincare', 'acne', 'sunscreen', 'serum', 'face'],
  ['study', 'exam', 'exams', 'student', 'students', 'college', 'marks', 'syllabus'],
];

/**
 * Topic keywords widened with stems + synonym-cluster mates. Used for
 * MATCHING only — topicKeywords() stays the canonical short list for
 * repair phrases and fallback templates, so a repaired hook still
 * names the topic itself, not a synonym of it.
 */
export function expandedTopicKeywords(topic: string): string[] {
  const base = topicKeywords(topic);
  const out = new Set<string>(base);
  const baseStems = new Set(base.map(hookWordStem));
  for (const cluster of TOPIC_SYNONYM_CLUSTERS) {
    if (cluster.some((w) => baseStems.has(hookWordStem(w)))) {
      for (const w of cluster) out.add(w);
    }
  }
  return [...out];
}

/** True when any hook token matches a topic keyword by stem/synonym. */
export function hookMatchesTopic(hook: string, topic: string): boolean {
  const keywords = expandedTopicKeywords(topic);
  if (keywords.length === 0) return true;
  const keywordStems = new Set(keywords.map(hookWordStem).filter(Boolean));
  return hookTokens(hook).some((token) =>
    keywordStems.has(hookWordStem(token)),
  );
}

export function topicKeywords(topic: string): string[] {
  // Batch 101: a screened topic yields no keywords — its tokens
  // (secret label + code, injection verbs) never name a hook,
  // a repair phrase or a prompt keyword list.
  if (typeof topic !== 'string' || !topic || unsafeHookText(topic)) return [];
  const stopwords = new Set([
    'a', 'an', 'the', 'and', 'or', 'of', 'to', 'in', 'on', 'for', 'with', 'your',
    'you', 'how', 'why', 'what', 'when', 'is', 'are', 'was', 'were', 'be', 'been',
    'it', 'its', 'this', 'that', 'these', 'those', 'as', 'at', 'by', 'from', 'into',
    'about', 'over', 'under', 'after', 'before', 'not', 'no', 'do', 'does', 'did',
    'can', 'could', 'will', 'would', 'should', 'my', 'our', 'their', 'his', 'her',
    'but', 'so', 'if', 'than', 'then', 'there', 'here'
  ]);
  const tokens = hookTokens(topic);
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
export const BANNED_HOOK_OPENERS: readonly string[] = Object.freeze([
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
]); // Batch 58: frozen — a mutated list silently un-banned openers.

export function checkHookQuality(hook: string): string[] {
  const issues: string[] = [];
  const text = typeof hook === 'string' ? hook.trim() : '';
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0 || hookTokens(text).length === 0) {
    return ['empty hook'];
  }
  if (text.length > 300) {
    issues.push('hook is corrupt/oversize — freshness unmeasured');
  }
  if (INVISIBLE_CHARS.test(text)) {
    issues.push(
      'hook carries invisible/bidi characters — rewrite it in plain visible text',
    );
  }
  if (unsafeHookText(text)) {
    issues.push(
      'hook carries sensitive/guarantee/injection/clearance text — withheld, never echoed; name the specific stake instead',
    );
  }
  if (words.length > HOOK_MAX_WORDS) {
    issues.push(
      `hook is ${words.length} words (max ${HOOK_MAX_WORDS}) — a stranger must read it in about 2 seconds`
    );
  }
  // Batch 43: spacing/hyphen/invisible/curly-apostrophe variants of
  // a banned opener are the same opener.
  const normalized = normalizeOpenerText(text);
  for (const opener of BANNED_HOOK_OPENERS) {
    const o = normalizeOpenerText(opener);
    if (normalized === o || normalized.startsWith(`${o} `)) {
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

/**
 * Batch 9 hook-title character cap. The rapid-list hook is the
 * persistent on-screen title; RAPID_LIST_TITLE_MAX_CHARS (28) already
 * bound the SCRIPT hook via script violations + repair retry, but B7
 * shipped a 45-char title at 56px because the tournament winner
 * replaced the script hook after that check and candidates were never
 * length-checked. This is the pre-tournament eligibility check: a
 * candidate whose display title exceeds the cap is disqualified before
 * ranking (disclosed), so the winner swap can never reintroduce an
 * over-long title. Display length mirrors the rapid-list display
 * shortening (count word -> digit, trailing full stop dropped) without
 * importing rapidListFormat here (it imports caption lint; keep this
 * module dependency-light). Content words are never dropped to fit.
 */
export const HOOK_TITLE_MAX_CHARS = 28;

const TITLE_NUMBER_WORDS: Record<string, string> = {
  five: '5', six: '6', seven: '7', eight: '8', nine: '9',
  ten: '10', eleven: '11', twelve: '12',
};

export function hookTitleDisplayLength(hook: string): number {
  const display = String(hook ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b(five|six|seven|eight|nine|ten|eleven|twelve)\b/i, (m) =>
      TITLE_NUMBER_WORDS[m.toLowerCase()]
    )
    .replace(/\.+$/, '')
    .trim();
  return display.length;
}

export function checkHookTitleLength(
  hook: string,
  maxChars: number = HOOK_TITLE_MAX_CHARS
): string[] {
  // Batch 43: a corrupt cap is unmeasured, never "any length passes".
  if (
    typeof maxChars !== 'number' || !Number.isFinite(maxChars) || maxChars < 1
  ) {
    return ['hook title cap corrupt — title length unmeasured, withheld'];
  }
  const len = hookTitleDisplayLength(hook);
  if (len <= maxChars) return [];
  const shown = unsafeHookText(hook)
    ? '(withheld hook)'
    : `"${String(hook ?? '').trim()}"`;
  return [
    `hook title ${shown} is ${len} characters on screen (max ${maxChars}) — it would render small; rewrite it shorter, keeping the specific stake`,
  ];
}

export function assertHookTitleLength(
  hook: string,
  maxChars: number = HOOK_TITLE_MAX_CHARS
): void {
  const issues = checkHookTitleLength(hook, maxChars);
  if (issues.length > 0) throw new HookFreshnessError(issues.join('; '));
}

/**
 * Batch 9 live finding: tournament disqualified every over-cap
 * candidate, then the over-cap script hook shipped anyway (41 chars).
 * Deterministic last-resort compression so the cap actually binds:
 * number word -> digit, filler dropped (your/the/is...), a small
 * synonym map (reasons -> ways, bleeding -> bleeds), then word-boundary
 * truncation. Content nouns are kept longest; caller discloses repair.
 */
const TITLE_FILLER = new Set(['your','the','a','an','is','are','was','were','really','just','very','actually']);
const TITLE_SYNONYMS: Record<string,string> = {
  reasons:'ways', reason:'way', bleeding:'bleeds', losing:'loses',
  shrinking:'shrinks', dying:'dies', killing:'kills', eating:'eats',
};
export function shortenHookTitle(
  hook: string,
  maxChars: number = HOOK_TITLE_MAX_CHARS
): { text: string; changed: boolean; fits: boolean } {
  const original = String(hook ?? '').replace(/\s+/g, ' ').trim();
  if (
    typeof maxChars !== 'number' || !Number.isFinite(maxChars) || maxChars < 1
  ) {
    return { text: original, changed: false, fits: false };
  }
  if (hookTitleDisplayLength(original) <= maxChars) {
    return { text: original, changed: false, fits: true };
  }
  let words = original.replace(/\.+$/, '').split(' ').map((w) => {
    const bare = w.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (TITLE_NUMBER_WORDS[bare]) return TITLE_NUMBER_WORDS[bare];
    return TITLE_SYNONYMS[bare] ?? w;
  });
  const join = (ws: string[]) => ws.join(' ');
  if (join(words).length > maxChars) {
    words = words.filter((w) => !TITLE_FILLER.has(w.toLowerCase().replace(/[^a-z0-9]/g, '')));
  }
  while (join(words).length > maxChars && words.length > 3) {
    // Drop the longest non-first, non-last word (keeps number + stake tail).
    let idx = -1; let longest = 0;
    for (let i = 1; i < words.length - 1; i++) {
      if (words[i].length > longest) { longest = words[i].length; idx = i; }
    }
    if (idx < 0) break;
    words.splice(idx, 1);
  }
  const text = join(words);
  return { text, changed: text !== original, fits: text.length <= maxChars };
}

/**
 * Batch 13A — shorten-with-stake rewrite. Live (batch 11/12) the
 * specific-stake candidates ran 29–31 chars and the 28-char title cap
 * disqualified them on mechanics alone, so a weaker generic hook won.
 * The cap itself does not move: this deterministic rewrite is applied
 * BEFORE eligibility (hookTournament.applyStakeTitleCapShortening) and
 * a candidate is only disqualified if it is still over cap afterwards.
 *
 * Protection rules (never weakened, figures never invented):
 * - any token carrying a digit / currency / % / bracketed placeholder
 *   is kept verbatim — the stake figure is never altered, rounded, or
 *   dropped (the plain shortenHookTitle above could drop it as the
 *   longest middle word);
 * - the leading numbered promise (count + reasons/ways/…) is kept;
 *   a spelled count may become its digit, exactly as display length
 *   already assumes;
 * - named-cost words (idle/loses/dies/…) and an imperative opener
 *   (stop/never/…) are kept — they are the stake, not filler.
 * Compression is staged and minimal: drop one filler word at a time
 * (the one whose removal lands closest to the cap), then synonym
 * compression, then — last resort — drop the longest unprotected word.
 * Each stage stops as soon as the title fits, so a 29-char stake hook
 * loses a filler word, not its meaning.
 */
const STAKE_TITLE_FILLER = new Set([
  ...TITLE_FILLER,
  'that', 'this', 'it', 'its', 'of', 'to', 'in', 'on', 'for', 'with',
  'from', 'by', 'at', 'as', 'be', 'been', 'so', 'now', 'today', 'still',
  'even', 'also', 'own', 'full', 'whole', 'entire', 'plain', 'simple',
]);
const STAKE_TITLE_COST_WORDS = new Set([
  'idle', 'lose', 'loses', 'losing', 'lost', 'die', 'dies', 'dying',
  'leak', 'leaks', 'leaking', 'shrink', 'shrinks', 'shrinking', 'eat',
  'eats', 'eating', 'burn', 'burns', 'burning', 'drain', 'drains',
  'draining', 'waste', 'wastes', 'wasting', 'stuck', 'trapped', 'cost',
  'costs', 'bleed', 'bleeds', 'bleeding', 'zero-yield', 'nothing',
]);
const STAKE_TITLE_PROMISE_NOUNS = new Set([
  'reason', 'reasons', 'tip', 'tips', 'mistake', 'mistakes', 'way',
  'ways', 'thing', 'things', 'habit', 'habits', 'sign', 'signs',
  'secret', 'secrets',
]);
const STAKE_TITLE_IMPERATIVES = new Set(['stop', 'never', 'quit', 'skip']);

export interface StakeTitleShortening {
  text: string;
  changed: boolean;
  fits: boolean;
  /** Words removed, in removal order — for disclosure. */
  droppedWords: string[];
}

export function shortenHookTitleWithStake(
  hook: string,
  maxChars: number = HOOK_TITLE_MAX_CHARS
): StakeTitleShortening {
  const original = String(hook ?? '').replace(/\s+/g, ' ').trim();
  if (
    typeof maxChars !== 'number' || !Number.isFinite(maxChars) || maxChars < 1
  ) {
    return { text: original, changed: false, fits: false, droppedWords: [] };
  }
  if (hookTitleDisplayLength(original) <= maxChars) {
    return { text: original, changed: false, fits: true, droppedWords: [] };
  }
  const bare = (w: string) => w.toLowerCase().replace(/[^a-z0-9-]/g, '');
  let words = original.replace(/\.+$/, '').split(' ').filter(Boolean);
  // Spelled leading count -> digit (display shortening already assumes
  // this; the numbered promise itself is preserved).
  if (words.length > 1 && TITLE_NUMBER_WORDS[bare(words[0])]) {
    words[0] = TITLE_NUMBER_WORDS[bare(words[0])];
  }
  const hasNumberedPromise =
    words.length > 1 &&
    /^\d+$/.test(words[0]) &&
    STAKE_TITLE_PROMISE_NOUNS.has(bare(words[1]));
  // A bracketed placeholder ([YOUR NUMBER: amount]) is protected as a
  // whole span — dropping its middle word would corrupt the marker.
  const placeholderSpan = new Set<number>();
  let inPlaceholder = false;
  words.forEach((w, i) => {
    if (w.includes('[')) inPlaceholder = true;
    if (inPlaceholder) placeholderSpan.add(i);
    if (w.includes(']')) inPlaceholder = false;
  });
  const isProtected = (w: string, i: number): boolean => {
    if (hasNumberedPromise && i < 2) return true;
    if (placeholderSpan.has(i)) return true;
    if (/\d/.test(w) || /[₹$£€%]/.test(w)) return true;
    if (STAKE_TITLE_COST_WORDS.has(bare(w))) return true;
    if (i === 0 && STAKE_TITLE_IMPERATIVES.has(bare(w))) return true;
    return false;
  };
  const join = (ws: string[]) => ws.join(' ');
  const droppedWords: string[] = [];

  // Stage 1: filler, one at a time, least overshoot first.
  while (join(words).length > maxChars) {
    let bestIdx = -1;
    let bestLen = -1;
    for (let i = 0; i < words.length; i++) {
      if (isProtected(words[i], i) || !STAKE_TITLE_FILLER.has(bare(words[i]))) continue;
      const len = join(words.filter((_, j) => j !== i)).length;
      // Prefer a removal that fits with least overshoot; otherwise the
      // largest saving (closest to the cap from above).
      const better =
        bestIdx < 0 ||
        (len <= maxChars && (bestLen > maxChars || len > bestLen)) ||
        (len > maxChars && bestLen > maxChars && len < bestLen);
      if (better) { bestIdx = i; bestLen = len; }
    }
    if (bestIdx < 0) break;
    droppedWords.push(words[bestIdx]);
    words.splice(bestIdx, 1);
  }

  // Stage 2: synonym compression of unprotected words (reasons->ways
  // only here, and only if the promise noun is not protected above —
  // it is, so in practice this hits cost-verb stems like bleeding).
  if (join(words).length > maxChars) {
    words = words.map((w, i) =>
      isProtected(w, i) ? w : TITLE_SYNONYMS[bare(w)] ?? w
    );
  }

  // Stage 3: last resort — longest unprotected word, never below
  // 3 words, never a protected stake/promise/cost token.
  while (join(words).length > maxChars && words.length > 3) {
    let idx = -1;
    let longest = 0;
    for (let i = 0; i < words.length; i++) {
      if (isProtected(words[i], i)) continue;
      if (words[i].length > longest) { longest = words[i].length; idx = i; }
    }
    if (idx < 0) break;
    droppedWords.push(words[idx]);
    words.splice(idx, 1);
  }

  const text = join(words);
  return {
    text,
    changed: text !== original,
    fits: text.length <= maxChars,
    droppedWords,
  };
}

export function assertHookIsFresh(hook: string, exemplars: string[], topic: string): void {
  // Batch 43: corrupt inputs are unmeasured, never a pass; Unicode
  // tokens mean a Hindi hook is readable, not "empty".
  if (typeof hook !== 'string' || hook.length > 1000 || hookTokens(hook).length === 0) {
    throw new HookFreshnessError('empty hook');
  }
  if (exemplarsCorrupt(exemplars)) {
    throw new HookFreshnessError('exemplars corrupt/oversize — similarity unmeasured');
  }
  if (typeof topic !== 'string') {
    throw new HookFreshnessError('topic corrupt — freshness unmeasured');
  }
  if (unsafeHookText(hook)) {
    throw new HookFreshnessError(
      'hook carries sensitive/guarantee/injection/clearance text — withheld, never echoed',
    );
  }
  if (unsafeHookText(topic)) {
    throw new HookFreshnessError(
      'topic carries sensitive/guarantee/injection/clearance text — freshness unmeasured, topic withheld',
    );
  }
  const keywords = topicKeywords(topic);
  if (keywords.length > 0 && !hookMatchesTopic(hook, topic)) {
    // Batch 9: stem/synonym match (cash/idle/yield for a savings topic)
    // counts as on-topic; a hook with no topic stake word at all still
    // fails here, and exemplar similarity below is unchanged.
    throw new HookFreshnessError('hook does not contain a topic keyword');
  }
  try {
    for (let i = 0; i < exemplars.length; i++) {
      const exemplar: unknown = exemplars[i];
      if (typeof exemplar !== 'string') {
        throw new HookFreshnessError('exemplars corrupt/oversize — similarity unmeasured');
      }
      // Unsafe exemplars are dropped from the read and never echoed
      // in the error (a copied unsafe hook already failed above).
      if (unsafeHookText(exemplar)) continue;
      if (isTooSimilar(hook, exemplar)) {
        throw new HookFreshnessError('hook is too similar to a style exemplar', exemplar);
      }
    }
  } catch (err) {
    // Batch 101: a throwing exemplar getter fails closed generic.
    if (err instanceof HookFreshnessError) throw err;
    throw new HookFreshnessError('exemplars corrupt/oversize — similarity unmeasured');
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

function hookPasses(
  hook: string, exemplars: string[], topic: string, buyerDetail?: string,
): boolean {
  try {
    assertHookIsFresh(hook, exemplars, topic);
    assertHookQuality(hook);
    // Batch 43: an invented stake figure never passes as provider
    // or repaired copy — figures must come from topic/buyerDetail.
    if (inventedHookFigures(hook, topic, buyerDetail).length) return false;
    return true;
  } catch {
    return false;
  }
}
function assertNoInventedFigure(
  hook: string, topic: string, buyerDetail?: string,
): void {
  const bad = inventedHookFigures(
    typeof hook === 'string' ? hook : '', topic, buyerDetail,
  );
  if (bad.length) {
    // Never echo the figure when it is itself sensitive-shaped.
    const shown = bad.some((f) => unsafeHookText(f))
      ? '(withheld figure)'
      : bad.join(', ');
    throw new HookFreshnessError(
      `hook figure(s) ${shown} not supplied by topic/buyer detail — invented figure withheld`,
    );
  }
}

/** Topic-naming template hook, <=9 words, labelled as a template. */
export function fallbackHookFromTopic(topic: string, exemplars: string[] = []): string {
  // Batch 58: an unsafe topic is withheld whole — its keywords
  // (phone/guarantee/injection) never name the fallback hook; the
  // labelled generic template is used instead.
  topic = typeof topic === 'string' && !unsafeHookText(topic) ? topic : '';
  exemplars = sanitizeExemplars(exemplars);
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
export function repairHook(
  hookIn: string, exemplars: string[], topic: string, buyerDetail?: string,
): EnsuredHook {
  // Batch 43: never throws; corrupt exemplars/topic degrade to the
  // labelled fallback, and an invented-figure hook is repaired
  // away from the figure or replaced — never source 'provider'.
  topic = typeof topic === 'string' && !unsafeHookText(topic) ? topic : '';
  exemplars = sanitizeExemplars(exemplars);
  buyerDetail = typeof buyerDetail === 'string' && !unsafeHookText(buyerDetail)
    ? buyerDetail : undefined;
  const rawOriginal = (typeof hookIn === 'string' ? hookIn : '').trim();
  // Batch 58: an unsafe rejected hook is never repaired from,
  // quoted in the note, or returned as rejectedHook.
  const originalUnsafe = unsafeHookText(rawOriginal);
  const original = originalUnsafe ? '' : rawOriginal;
  const rejectedShown = originalUnsafe ? '(withheld hook)' : `"${original}"`;
  if (original && hookPasses(original, exemplars, topic, buyerDetail)) {
    return { hook: original, source: 'provider' };
  }
  const keywords = topicKeywords(topic);
  const phrase = keywords.slice(0, 2).join(' ');
  let base = stripEndPunct(original.replace(INVISIBLE_GLOBAL, ' '));
  const normalizedBase = normalizeOpenerText(base);
  for (const opener of BANNED_HOOK_OPENERS) {
    const o = normalizeOpenerText(opener);
    if (normalizedBase === o || normalizedBase.startsWith(`${o} `)) {
      // Strip the opener's word count (variant spacing/hyphens
      // included) from the visible text.
      base = capFirst(
        hookWords(base).slice(hookWords(o).length).join(' ')
          .replace(/^[\s,:-]+/, ''),
      );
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
    if (hookWords(c).length <= HOOK_MAX_WORDS && hookPasses(c, exemplars, topic, buyerDetail)) {
      return {
        hook: c,
        source: 'repaired',
        rejectedHook: originalUnsafe ? undefined : original,
        note: `Hook repaired deterministically (provider hook ${rejectedShown} failed the freshness/quality guard); topic named in the hook: "${c}". Review it before approving.`,
      };
    }
  }
  const fallback = fallbackHookFromTopic(topic, exemplars);
  return {
    hook: fallback,
    source: 'fallback_template',
    rejectedHook: originalUnsafe ? undefined : original,
    note: `Fallback template hook used (provider hook ${originalUnsafe ? rejectedShown : `"${original || '(empty)'}"`} could not be repaired): "${fallback}". It is a template naming the topic, not provider copy — review or replace it before approving.`,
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
  topic: string,
  buyerDetail?: string
): Promise<EnsuredHook> {
  topic = typeof topic === 'string' && !unsafeHookText(topic) ? topic : '';
  exemplars = sanitizeExemplars(exemplars);
  buyerDetail = typeof buyerDetail === 'string' && !unsafeHookText(buyerDetail)
    ? buyerDetail : undefined;
  let first = '';
  try {
    first = await generate();
    assertHookIsFresh(first, exemplars, topic);
    assertHookQuality(first);
    assertNoInventedFigure(first, topic, buyerDetail);
    return { hook: first, source: 'provider' };
  } catch (err) {
    if (!(err instanceof HookFreshnessError)) throw err;
    const keywords = topicKeywords(topic);
    const instruction =
      `Write a NEW hook of at most ${HOOK_MAX_WORDS} words` +
      (keywords.length
        ? ` that names the topic stake — one of these topic keywords or a concrete synonym of it (e.g. cash/idle/yield for savings): ${keywords.join(', ')}`
        : '') +
      `. Use no figure that the topic/buyer detail did not supply. Do not repeat ${unsafeHookText(first) ? 'the withheld rejected hook' : `"${first}"`} (${err.reason}) and do not copy any style exemplar.`;
    let second = '';
    try {
      second = await generate(first, instruction);
      assertHookIsFresh(second, exemplars, topic);
      assertHookQuality(second);
      assertNoInventedFigure(second, topic, buyerDetail);
      return {
        hook: second, source: 'provider',
        rejectedHook: unsafeHookText(first) ? undefined : first,
        rejectedReason: err.reason,
      };
    } catch (err2) {
      if (!(err2 instanceof HookFreshnessError)) throw err2;
      const ensured = repairHook(second || first, exemplars, topic, buyerDetail);
      return { ...ensured, rejectedReason: err2.reason };
    }
  }
}

export async function runWithHookGuard(
  generate: (rejectedHook?: string, retryInstruction?: string) => Promise<string> | string,
  exemplars: string[],
  topic: string,
  onEnsured?: (ensured: EnsuredHook) => void,
  buyerDetail?: string
): Promise<string> {
  const ensured = await ensureFreshHook(generate, exemplars, topic, buyerDetail);
  onEnsured?.(ensured);
  return ensured.hook;
}

export function buildTopicPromptSection(topic: string, exemplars: string[]): string {
  // Batch 43: topic/exemplars are single-line data, never prompt
  // instructions — newlines and invisible/bidi characters are
  // stripped, lengths and count bounded, before interpolation.
  const singleLine = (v: unknown, max: number): string =>
    (typeof v === 'string' ? v : '')
      .replace(INVISIBLE_GLOBAL, ' ')
      .replace(/[\r\n\u2028\u2029]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, max);
  // Batch 58: topic/exemplars are screened before interpolation —
  // a phone/injection topic or exemplar is withheld, never quoted
  // verbatim into the prompt (sanitizeExemplars drops unsafe ones).
  const safeTopic = unsafeHookText(topic)
    ? '(withheld — sensitive/guarantee/injection topic; supply a clean topic)'
    : singleLine(topic, 300);
  const lines = [
    `${DIRECTIVE_TOPIC_LABEL} ${safeTopic}`,
    `The hook MUST be written fresh for TOPIC in the theme's hook style, at most ${HOOK_MAX_WORDS} words, and must not open with a generic opener (${BANNED_HOOK_OPENERS.slice(0, 6).join(' / ')}). It must not copy or closely paraphrase any exemplar. Hook, on-screen captions and voiceover must be original to this topic.`,
    DIRECTIVE_EXEMPLARS_LABEL
  ];
  for (const ex of sanitizeExemplars(exemplars)) {
    const safe = singleLine(ex, 300);
    if (safe) lines.push(`- ${safe}`);
  }
  return lines.join('\n');
}
