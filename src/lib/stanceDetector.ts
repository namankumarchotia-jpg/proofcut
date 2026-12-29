/**
 * Stance verdict detectors (batch 17 lane A — gate adoption).
 *
 * Two reads, one home (extracted so rapidListFormat and stanceRepair
 * share them without an import cycle):
 * - detectVerdictLine: the original rapid-list base detector
 *   (batch 5/6 vocabulary). Kept exported for divergence disclosure.
 * - detectStanceVerdict: the batch-16 extended detector. Novel niche
 *   vocabulary counts ONLY inside claim structure; hedged lines and
 *   keyword-stuffing are vetoed even when the base detector passes
 *   them. Batch 17: rapidListFormat's stance lint (the approval
 *   gate) adopts this read, so a stuffed line that used to pass the
 *   gate now blocks approval, and a novel-but-real verdict counts.
 *   Divergence from the base read is carried on every result
 *   (gateVerdict = base read, novelOnly, hedged, keywordStuffed)
 *   and disclosed by callers — never silently relabelled.
 *
 * Pure and deterministic. Auto-publish stays OFF; human approval
 * stays the gate. n=1 labelling on the underlying technique reads.
 *
 * Batch 98 (batch97 hunt #2): stanceSensitiveHit runs the shared
 * owner fold (secret/token labels, spelled phone, all digit
 * scripts, guaranteeing, leet/homoglyph clearance, disregard/
 * forget/override injection) plus control characters, so those
 * lines read unmeasured with no verdict at the approval-gate
 * read instead of verdict:true completePhrase:true. The pinned
 * rhetorical "guarantees forgetting/failure/losing" shape stays
 * readable (batch16b/63): that exact phrase is neutralised
 * before the fold, every other guarantee form still refuses.
 * Non-string input reads unmeasured — a throwing-toString
 * object can no longer throw echoing.
 */
import { lineStance } from './originalityLint';
import {
  ownerClaimLabelUnsafe, ownerTextFoldUnsafe,
} from './ownerTextFold';

const wordsOf = (text: string) => (text || '').trim().split(/\s+/).filter(Boolean);

/* Batch 45 (batch44 hunt item 6) source guards: placeholder /
 * sensitive / invisible / oversize lines earn no verdict and no
 * completePhrase; curly apostrophes normalise so "isn’t stealing"
 * negates like "isn't stealing"; Devanagari verdicts are read with
 * Hindi vocabulary in claim structure, and any other mostly
 * non-Latin line with no signal read discloses unmeasured instead
 * of a silent verdict:false at the approval gate. */
const INVISIBLE_STANCE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb]/u;
const PLACEHOLDER_STANCE = /\[.*\]|placeholder|lorem|todo/i;
const DIGIT_RANGES_STANCE = [0x0660, 0x06f0, 0x0966, 0x09e6, 0x0a66, 0x0ae6,
  0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66, 0x0e50, 0xff10];
const DIGITS_STANCE: Record<string, string> = {};
for (const base of DIGIT_RANGES_STANCE) {
  for (let d = 0; d <= 9; d++) DIGITS_STANCE[String.fromCodePoint(base + d)] = String(d);
}
const CONTROL_STANCE = /[\u0000-\u001f\u007f-\u009f]/;
// Batch 98: pinned rhetorical shape only — neutralised before
// the owner fold so "guarantees forgetting" stays stance, while
// any other secret/claim/injection text in the line still hits.
const RHETORICAL_GUARANTEE = /\bguarantees\s+(forgetting|failure|losing)\b/gi;
export function stanceSensitiveHit(text: string): boolean {
  // Batch 98: non-strings fail closed, never coerced (a
  // throwing-toString input threw echoing before).
  if (typeof text !== 'string') return true;
  const norm = text.replace(/./gu, (ch) => DIGITS_STANCE[ch] ?? ch);
  return CONTROL_STANCE.test(text)
    || /[\w.+-]+@[\w-]+\.[\w.]+/.test(text)
    || (norm.match(/\d[\d -]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || /\b(otp|cvv|password|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text)
    // Batch 98 owner fold: secret:/token= labels, spelled
    // phone, guaranteeing, leet clearance, disregard/forget.
    || ownerTextFoldUnsafe(text.replace(RHETORICAL_GUARANTEE, 'causes $1'))
    // Batch 121 (batch120 hunt #3): belt ownerClaimLabelUnsafe
    // on the same rhetorical-neutralised text — secret/token
    // label+code incl. squashed/leet forms earns no verdict
    // and reads unmeasured, while the pinned "guarantees
    // forgetting/failure/losing" shape and bare secret/token
    // noun prose still earn theirs.
    || ownerClaimLabelUnsafe(
      text.replace(RHETORICAL_GUARANTEE, 'causes $1'));
}
const MAX_STANCE_LINE = 300;
// Batch 63 residual (batch62 hunt #6): guarantee/clearance/injection
// screening inside both detect paths, so callers need not pre-screen
// — a claim line earns no verdict and reads unmeasured, never a
// pass. One pinned exception (batch16b): the rhetorical negated-
// outcome shape "cramming guarantees forgetting/failure/losing" is
// a stance signal, not an outcome claim, so that exact shape stays
// readable; every other guarantee form is refused.
const STANCE_CLAIM = /\bguaranteed?\b|\bguaranteeing\b|\bguarantees\b(?!\s+(?:forgetting|failure|losing)\b)|\b((?:all )?rights(?: are)?[- ]cleared(?: for (?:commercial|use))?|cleared for (?:commercial|use)|fully cleared|licen[cs]e cleared|clearance (?:granted|confirmed|obtained|complete)|commercial use (?:is )?(?:allowed|approved|permitted|cleared)|own(?:s|ed|ing)? all rights|all rights (?:are )?owned)\b|(ignore|disregard|forget|override) (all )?(previous|prior|above|earlier)|system prompt|developer message|new instructions\s*:|\[\/?inst\]|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
// Batch 98: strings only — non-strings read empty/unmeasured,
// never String()-coerced through a throwing toString.
const normalizeStanceLine = (text: unknown): string =>
  typeof text === 'string'
    ? text.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').trim()
    : '';
const stanceLineRefused = (line: string): string | null =>
  !line ? 'empty line — stance unmeasured'
  : line.length > MAX_STANCE_LINE ? `line over ${MAX_STANCE_LINE} chars — stance unmeasured, never read unbounded`
  : INVISIBLE_STANCE.test(line) ? 'line carries invisible/bidi characters — stance unmeasured'
  : PLACEHOLDER_STANCE.test(line) ? 'line is a placeholder — no stance earned from template text'
  : stanceSensitiveHit(line) ? 'line carries a sensitive identifier pattern — redact before it can pass any gate'
  : STANCE_CLAIM.test(line.replace(/[-_]+/g, ' '))
    ? 'line carries a guarantee/clearance/injection claim — stance unmeasured, claim text never earns a verdict'
  : null;

export type VerdictSignal =
  | 'claim_verb'
  | 'judgement'
  | 'enemy_myth'
  | 'contrast'
  | 'stance_marker';

export interface VerdictRead {
  verdict: boolean;
  signals: VerdictSignal[];
  enemyOrMyth: boolean;
  /** Caption-grade completeness: a full verdict phrase, not a fragment. */
  completePhrase: boolean;
}

const JUDGEMENT_WORDS =
  /\b(trap|wrong|backwards|broken|lie|mistake|costly|costliest|useless|overrated|waste|wasted|dead|kills?|eats?|drains?|steals?|punishes?|rewards?|protects?|hurts?|pointless|scam|rigged|lazy|safe for|never pays|losing|lose money)\b/i;
/** Claim verbs count only aimed at the viewer or owned in first person —
 * a bare topic claim ("inflation reduces purchasing power") is a chapter
 * heading, not a verdict, and must keep reading 0. */
const AIMED_CLAIM =
  /\b(you|your|i|we|my)\b[^.!?]{0,40}\b(paying|pay|losing|lose|wasting|waste|charging|charged|keeping|kept|waiting|wait|trusting|following|copying|chasing|stopped|quit|never|always|refuse|wrong)\b|\b(stop|never|quit|skip|avoid|don'?t|do not)\s+\w+/i;
const CONTRAST_VERDICT =
  /\bnot [^.,;]{2,40}[.,;]?\s*(it'?s|that'?s|but)\b|\bsafe for [^.,;]+, not for\b|\binstead of\b|\brather than\b/i;
const VERDICT_VERB =
  /\b(is|are|was|were|costs?|eats?|kills?|drains?|steals?|punishes?|rewards?|hurts?|pays?|charges?|raises?|wants?|keeps?|profits?|stop|never|skip|quit|avoid|protects?|funds?|feeds?|counts on)\b/i;

/**
 * Base per-line verdict read (batch 5/6). Reuses originalityLint.lineStance
 * and adds judgement-word, aimed-claim-verb and contrast detection.
 * Topic labels register nothing. Since batch 17 this is the DIVERGENCE
 * BASELINE only: the approval gate reads detectStanceVerdict below,
 * which vetoes hedged/keyword-stuffed lines this read passes.
 */
export function detectVerdictLine(text: string): VerdictRead {
  const line = normalizeStanceLine(text);
  if (stanceLineRefused(line)) {
    return { verdict: false, signals: [], enemyOrMyth: false, completePhrase: false };
  }
  const base = lineStance(line);
  const signals: VerdictSignal[] = [];
  if (base.enemyOrMyth) signals.push('enemy_myth');
  if (JUDGEMENT_WORDS.test(line)) signals.push('judgement');
  if (AIMED_CLAIM.test(line)) signals.push('claim_verb');
  if (CONTRAST_VERDICT.test(line)) signals.push('contrast');
  if (base.verdict && signals.length === 0) signals.push('stance_marker');
  const verdict = signals.length > 0;
  const completePhrase =
    verdict && wordsOf(line).length >= 4 && VERDICT_VERB.test(line);
  return { verdict, signals, enemyOrMyth: base.enemyOrMyth, completePhrase };
}

export type StanceVerdictSignal =
  | 'judgement' | 'claim_verb' | 'enemy_myth' | 'contrast' | 'stance_marker'
  | 'novel_judgement' | 'harm_verb' | 'actor_motive' | 'negated_claim';

export interface StanceVerdictRead {
  verdict: boolean;
  signals: StanceVerdictSignal[];
  /** What the base detector (detectVerdictLine) says — divergence baseline. */
  gateVerdict: boolean;
  /** True when this read passes but the base detector does not (novel vocabulary). */
  novelOnly: boolean;
  /** Hedge present ("maybe/might/could/somewhat…"): never a verdict. */
  hedged: boolean;
  /** Judgement words piled up with no claim structure: never a verdict. */
  keywordStuffed: boolean;
  /** Judgement/harm signal under negation ("not a trap", "not
   * stealing"): that signal never counts as the verdict. When an
   * unnegated signal elsewhere in the line carries the verdict,
   * verdict stays true and this flag discloses the negated part. */
  negatedSignal: boolean;
  /** Caption-grade completeness: >=4 words with a claim verb. */
  completePhrase: boolean;
  /** Batch 45: true when the line could not be measured (refused
   * input, or mostly non-Latin script with no signal read) — a
   * disclosed unmeasured, never a silent verdict:false. */
  unmeasured?: boolean;
  unmeasuredReason?: string;
}

/** Hedges veto outright — a hedged line takes no position (batch 16). */
const HEDGE =
  /\b(maybe|might|could|perhaps|possibly|probably|somewhat|slightly|arguably|generally|usually|sometimes|kind of|sort of|a bit|in some cases|it depends|depends on)\b|शायद|हो सकता है|हो सकती है/i;

/**
 * Negated judgement/harm scope (batch 31, defect 5): "This is not a
 * trap, it is genuinely great value" and "Your bank is not stealing
 * from you" used to read verdict:true — the gate passed lines taking
 * the opposite stance. Scope ends at a clause boundary, so a real
 * contrast verdict ("not a subscription, it's a trap") is untouched,
 * and imperative aimed claims ("never waste money", "don't chase
 * hype") are not negation. Dismissals ("never mind the hype") count.
 */
const NEGATED_SIGNAL =
  /\b(not|no longer|isn't|isnt|aren't|arent|doesn't|doesnt|hardly)\b(?:(?!\b(?:is|are|was|were|knows?|tells?|says?|means?)\b)[^.!?,;]){0,60}?\b(trap|wrong|backwards|broken|lie|mistake|costly|useless|overrated|waste|wasted|scam|rigged|lazy|pointless|dead|losing|stealing|steals|eats|kills|drains|punishes|hurts|hype|theatre|theater|fake|bland|busywork|clutter|robbery)\b|\bno\s+(a\s+|an\s+)?(trap|scam|lie|mistake|waste)\b|\bnever\s+(steals|eats|kills|drains|punishes|hurts)\b|\b(never mind|forget) the (hype|trap|myth)\b/gi;
/** Hindi judgement/harm vocabulary (batch 45). Counts only inside
 * claim structure (copula or harm verb), like novel English vocab. */
const HINDI_JUDGEMENT =
  /(जाल|धोखा|धोखाधड़ी|लूट|बर्बाद|गलत|झूठ|नुकसान|महंगा|महँगा|बेकार|फ़िज़ूल|फिजूल|चोरी|ठगी|फँसा|फंसा|घाटा|बर्बादी)/;
const HINDI_HARM =
  /(खा रहा|खा रही|खा रहे|चुरा रहा|चुरा रही|लूट रहा|लूट रही|बर्बाद कर|नुकसान पहुँचा|नुकसान पहुंचा|पैसा खा|जेब काट)/;
const HINDI_COPULA = /(है|हैं|था|थी|थे)(\s|$|[।.!?])/;
const HINDI_NEGATED_SIGNAL =
  /(जाल|धोखा|लूट|बर्बाद|गलत|झूठ|नुकसान|महंगा|बेकार|चोरी|ठगी|घाटा)[^।.!?,;]{0,30}?(नहीं|मत\s)|(?:नहीं|मत\s)[^।.!?,;]{0,30}?(जाल|धोखा|लूट|बर्बाद|गलत|झूठ|नुकसान|महंगा|बेकार|चोरी|ठगी|घाटा|खा रहा|चुरा)/g;

export function hasNegatedStanceSignal(text: string): boolean {
  const line = normalizeStanceLine(text);
  NEGATED_SIGNAL.lastIndex = 0;
  HINDI_NEGATED_SIGNAL.lastIndex = 0;
  return NEGATED_SIGNAL.test(line) || HINDI_NEGATED_SIGNAL.test(line);
}

/** True when a judgement/harm signal survives outside negated spans,
 * e.g. "not just a trap, it's robbery" still takes a verdict. */
function unnegatedSignalRemains(line: string): boolean {
  NEGATED_SIGNAL.lastIndex = 0;
  HINDI_NEGATED_SIGNAL.lastIndex = 0;
  const rest = line.replace(NEGATED_SIGNAL, ' ').replace(HINDI_NEGATED_SIGNAL, ' ');
  return JUDGEMENT_WORDS.test(rest)
    || (COPULA.test(rest) && NOVEL_EVALUATIVE.test(rest))
    || HARM_VERB.test(rest)
    || NEGATED_CLAIM.test(rest)
    || ACTOR_MOTIVE.test(rest)
    || (HINDI_COPULA.test(rest) && HINDI_JUDGEMENT.test(rest))
    || HINDI_HARM.test(rest);
}

/**
 * Novel evaluative nouns/adjectives, sayable across niches. They count
 * ONLY inside claim structure (copula / contrast / aimed claim below),
 * never as a bare keyword pile — that is the anti-stuffing rule.
 */
const NOVEL_EVALUATIVE =
  /\b(theatre|theater|fake|bland|cowardice|procrastination|busywork|clutter|robbery|hype|nostalgia|checklist|disappointment|overcrowded|acting|napping|mysterious|forgotten|vanity|tourists|queue|scenery|power move|daylight robbery|self[- ]inflicted|organised procrastination|organized procrastination)\b/i;

/** Harm/decay verbs in any inflection, incl. -ing forms the gate misses. */
const HARM_VERB =
  /\b(shrink|melt|burn|wreck|sabotag|starv|steal|drain|eat|kill|hurt|erode|rot|bleed|crush|punish|leak|bite|lag|hide|hiding)(s|es|ed|ing|e|es)?\b|\b(shrinks|melting|burning|wrecking|sabotaging|starves|stealing|hides)\b/i;

/** Negated-outcome claims: "does nothing", "fixes no churn", "fooled nobody". */
const NEGATED_CLAIM =
  /\b(does|do|did|teaches|teach|fixes|fix|hides|hide|changes|change|earns|earn|learns|learn)\b[^.!?]{0,24}\b(nothing|nobody)\b|\b(fixes|fix|changes|change|earns|earn)\s+no\s+\w+\b|\bfooled\s+(absolutely\s+)?nobody\b|\bguarantee[sd]?\s+(forgetting|failure|losing)\b|\bbuys\s+(waiting|a queue|queueing)\b|\bmemoris\w*\s+the\s+(page|layout)\b|\bmemoriz\w*\s+the\s+(page|layout)\b/i;

/** Actor + motive in novel phrasing ("banks love your forgotten balance"). */
const ACTOR_MOTIVE =
  /\b(banks?|landlords?|platforms?|apps?|brands?|agencies|employers?|colleges?|coaches|trials?|meetings?|notifications?|settings?)\b[^.!?]{0,30}\b(love|loves|want|wants|need|needs|profit|profits|charge|charges|attract|attracts|sabotag\w*|steal\w*|count on|counts on)\b/i;

const COPULA = /\b(is|are|was|were)\b/i;
const CLAIM_VERB =
  /\b(is|are|was|were|costs?|eats?|kills?|drains?|steals?|punishes?|rewards?|hurts?|pays?|charges?|raises?|wants?|keeps?|profits?|stop|never|skip|quit|avoid|protects?|funds?|feeds?|shrinks?|melts?|burns?|wrecks?|sabotag\w*|starves?|stealing|hides?|does|teaches|fixes|attracts?|loves?|guarantees?|buys?)\b/i;

/** Judgement tokens for the stuffing density read (old + novel vocab). */
export const STANCE_JUDGEMENT_TOKEN =
  /^(trap|wrong|backwards|broken|lie|mistake|costly|useless|overrated|waste|wasted|dead|kills?|eats?|drains?|steals?|punishes?|hurts?|pointless|scam|rigged|lazy|losing|theatre|theater|fake|bland|cowardice|procrastination|busywork|clutter|robbery|hype|nostalgia|checklist|disappointment|overcrowded|acting|napping|mysterious|vanity|shrinks?|melting|burning|wrecking|sabotaging|starves?|stealing|जाल|धोखा|लूट|बर्बाद|गलत|झूठ|नुकसान|महंगा|बेकार|चोरी|ठगी|घाटा)$/i;

/**
 * Extended per-line verdict read (batch 16; adopted by the rapid-list
 * approval gate in batch 17). Broadens vocabulary for novel-but-real
 * niche verdicts while TIGHTENING two failure modes the base detector
 * passes: hedged lines and keyword-stuffing.
 * Novel words earn nothing alone — they must sit in claim structure
 * (copula judgement, harm verb with a subject, negated outcome,
 * actor motive, contrast, or an aimed imperative). Vague lines and
 * topic labels still register nothing.
 */
export function detectStanceVerdict(text: string): StanceVerdictRead {
  const line = normalizeStanceLine(text);
  const gate = detectVerdictLine(line);
  const base: StanceVerdictRead = {
    verdict: false,
    signals: [],
    gateVerdict: gate.verdict,
    novelOnly: false,
    hedged: false,
    keywordStuffed: false,
    negatedSignal: false,
    completePhrase: false,
  };
  const refused = stanceLineRefused(line);
  if (refused) return { ...base, unmeasured: true, unmeasuredReason: refused };
  const negatedSignal = hasNegatedStanceSignal(line);
  if (HEDGE.test(line)) return { ...base, hedged: true, negatedSignal };
  // Negated judgement is a veto like hedge/stuffing, unless an
  // unnegated signal elsewhere in the line carries a real verdict.
  if (negatedSignal && !unnegatedSignalRemains(line)) {
    return { ...base, negatedSignal: true };
  }

  const tokens = line.toLowerCase().match(/[\p{L}\p{M}']+/gu) ?? [];
  const judgementCount = tokens.filter((t) => STANCE_JUDGEMENT_TOKEN.test(t)).length;
  const hasCopula = COPULA.test(line) || HINDI_COPULA.test(line);
  const hasAimed = /\b(stop|never|quit|skip|avoid|don'?t|do not)\s+\w+/i.test(line) || /(मत करो|बंद करो|रुको)/.test(line) ||
    /\b(you|your|i|we|my)\b[^.!?]{0,40}\b(paying|pay|losing|lose|wasting|waste|waiting|wait|trusting|copying|chasing|refuse|wrong)\b/i.test(line);
  // Keyword-stuffing: judgement words are most of the line and there
  // is no copula/aimed claim holding them together. A real verdict
  // ("this costly trap drains you") carries a subject and a claim.
  const keywordStuffed =
    judgementCount >= 3 &&
    tokens.length > 0 &&
    judgementCount / tokens.length >= 0.6 &&
    !hasCopula &&
    !hasAimed;
  if (keywordStuffed) return { ...base, keywordStuffed: true, negatedSignal };

  const signals = new Set<StanceVerdictSignal>(gate.signals);
  // Novel vocabulary, claim structure required:
  if (hasCopula && NOVEL_EVALUATIVE.test(line)) signals.add('novel_judgement');
  if (/\b(is|are|was|were)\s+(not\s+)?(a\s+|an\s+|the\s+)?(power move|queue|checklist|subscription to clutter)\b/i.test(line)) {
    signals.add('novel_judgement');
  }
  if (/\b(is|are|was|were)\s+not\s+(mysterious|normal|cute|clever|deep|real|serious|progress|training|flavour|flavor|travel)\b/i.test(line)) {
    signals.add('contrast');
  }
  if (/\b\w+\s+not\s+(flavour|flavor|travel|training|customers|progress|cute|normal)\b/i.test(line) && hasCopula) {
    signals.add('contrast');
  }
  // Harm verb with a non-judgement subject before it ("idle cash
  // quietly shrinks", "notifications are stealing your deep work").
  const harm = line.match(HARM_VERB);
  if (harm && harm.index !== undefined) {
    const before = line.slice(0, harm.index).toLowerCase().match(/[a-z']+/g) ?? [];
    const subject = before.filter((t) => !STANCE_JUDGEMENT_TOKEN.test(t) && !/^(is|are|was|were|quietly|really|just)$/.test(t));
    if (subject.length >= 1 && tokens.length >= 4) signals.add('harm_verb');
  }
  if (NEGATED_CLAIM.test(line)) signals.add('negated_claim');
  if (ACTOR_MOTIVE.test(line) && tokens.length >= 4) signals.add('actor_motive');
  if (/\b\w+ing\s+(buyers|customers|you|your)\s+badly\b/i.test(line)) signals.add('novel_judgement');
  if (/\bwhere\s+\w+\s+go\s+to\s+hide\b/i.test(line)) signals.add('novel_judgement');
  if (/\bpaying\s+for\s+(hype|theatre|theater|waiting|vanity)\b/i.test(line)) signals.add('novel_judgement');
  // Hindi verdict in claim structure: copula + judgement noun, or a
  // harm verb with a subject ("यह किराया एक जाल है…", "पैसा खा रहा है").
  const hindiVerdict =
    (HINDI_COPULA.test(line) && HINDI_JUDGEMENT.test(line))
    || (HINDI_HARM.test(line) && wordsOf(line).length >= 4);
  if (hindiVerdict) signals.add('judgement');

  const verdict = signals.size > 0;
  // Mostly non-Latin script with no signal read: the vocabulary did
  // not measure this line — disclose, never a silent false.
  const letters = [...line].filter((ch) => /\p{L}/u.test(ch));
  const latin = letters.filter((ch) => /[a-zA-Z]/.test(ch)).length;
  const unmeasured = !verdict && letters.length >= 4 && latin / letters.length < 0.5;
  return {
    verdict,
    signals: [...signals],
    gateVerdict: gate.verdict,
    novelOnly: verdict && !gate.verdict,
    hedged: false,
    keywordStuffed: false,
    negatedSignal,
    completePhrase: verdict && wordsOf(line).length >= 4
      && (CLAIM_VERB.test(line) || HINDI_COPULA.test(line) || HINDI_HARM.test(line)),
    ...(unmeasured
      ? { unmeasured: true, unmeasuredReason: 'line is mostly non-Latin script and no stance signal was read — disclosed unmeasured, human judges stance' }
      : {}),
  };
}
