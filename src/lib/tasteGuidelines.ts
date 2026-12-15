/**
 * Taste guidelines for hooks, captions and critique (v4, 11 Dec 2026).
 *
 * One shared, plain-language rubric so generation prompts, the stranger
 * critique and the in-app suggestions all judge copy the same way.
 * These are craft guidelines, not restrictions: they steer wording,
 * they never block a draft on their own. Approval gates stay where
 * they are (critique/lint/pacing + human approval, auto-publish off).
 *
 * Research basis (see IMPROVEMENT_SUGGESTIONS_2026-12-11.md):
 * concrete nouns and specific numbers beat abstractions for recall;
 * short rhythmic lines are read on mute in ~2s; hype words ("amazing",
 * "game-changer") signal generic AI copy and erode trust.
 */

// Batch 50A owner fix (batch49 hunt #3): runtime-frozen (readonly
// types alone let a pushed line inject into the generation prompt),
// word-boundary hype detection, sensitive lines return no notes.
import {
  ownerClaimLabelUnsafe, ownerDigitPhoneHit,
} from './ownerTextFold';

export const TASTE_GUIDELINES: readonly string[] = Object.freeze([
  'Specificity first: name the concrete noun, number or moment ("₹500 SIP", "the 6am train") instead of the category ("investing tips"). If a line could fit any topic, it fits none.',
  'One idea per line. A caption carries one thought a stranger can repeat back; split compound thoughts across scenes instead of stacking clauses.',
  'Rhythm over length: short lines, varied cadence, a pause before the payoff. Read it aloud in your head — if you run out of breath, cut words, not meaning.',
  'No hype: ban empty intensifiers (amazing, incredible, game-changer, secret, hack, ultimate, must-watch). Earn attention with the fact itself, not an adjective about it.',
  'Concrete verbs, present tense: "rent eats half the salary" beats "rent is a significant expense". Prefer the verb you can picture.',
  'Hook = open loop with a stake: promise a specific payoff and withhold it ("the fee nobody reads on page 2"), never a vague tease ("you won\'t believe this").',
  'Captions complement voice, never duplicate it word-for-word: on-screen text is the headline, voice is the sentence underneath.',
  'End on the payoff or a clean loop back to the hook — never trail off, never beg for follows/likes inside the reel.',
]);

/** Compact block for generation prompts (hook/caption writing). */
export function tastePromptBlock(): string {
  return ['TASTE (craft guidelines — steer wording, never invent facts):', ...TASTE_GUIDELINES.map((g) => `- ${g}`)].join('\n');
}

/** Compact block for the critique rubric: judge copy against taste. */
export function tasteCritiqueBlock(): string {
  return [
    'TASTE RUBRIC — when scoring hook clarity, sound-off readability and originality, also judge:',
    '- Specificity: concrete nouns/numbers/moments present, or generic category talk?',
    '- Hype: empty intensifiers (amazing/game-changer/secret/hack) count against originality.',
    '- Rhythm: lines readable on mute in ~2s each, one idea per caption, payoff not buried.',
    '- Caption vs voice: complementary, not word-for-word duplication.',
    'Name the exact line that fails taste in suggestedFix, and rewrite that one line as the fix.',
  ].join('\n');
}

/** Words that flag hype in a hook/caption. Advisory only — never a gate. */
export const HYPE_WORDS: readonly string[] = Object.freeze([
  'amazing', 'incredible', 'game-changer', 'game changer', 'secret', 'hack',
  'ultimate', 'must-watch', 'mind-blowing', 'shocking', 'unbelievable',
  'viral', 'insane', 'crazy', 'perfect', 'best ever',
]);

export interface TasteNote {
  kind: 'hype' | 'abstract' | 'long_line';
  line: string;
  note: string;
}

const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}]/u;
const SENSITIVE = /[\w.+-]+@[\w-]+\.[\w.]+|\d[\d -]{7,}\d|\b(otp|cvv|password|aadhaar|aadhar|pan card|account number|card number)\b/i;
const INJECTION = /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
/**
 * Batch 74 owner fix (batch73 hunt #7): notes echo the line verbatim,
 * so guarantee/clearance claims (incl. leet guar4nteed), dotted/
 * digit-folded/spelled phones and over-long lines must get no notes
 * at all — before this, a leet-guarantee clearance line and a
 * 100k-word line echoed whole in hype/long-line notes. The length
 * bound is checked before any screening or echo work.
 */
export const TASTE_MAX_LINE_CHARS = 280;
const GUARANTEE = /\bgu[a4]r[a4]nt[e3]{1,2}[ds]?\b/i;
const CLEARANCE =
  /\b(all rights cleared|rights cleared|rights-clear(?:ed)?|clearance granted|cleared for (?:commercial|use)|fully cleared|licen[cs]e cleared)\b/i;
const SPELLED_DIGITS =
  /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b(?:[\s,-]+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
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
function tasteLineUnsafe(text: string): boolean {
  // Batch 107 owner fix (batch106 hunt #4): belt the shared owner
  // fold — secret/token labels incl. squashed/leet forms
  // (secret_hunter2, s3cret, tokenabc123, label+code without a
  // colon), guaranteeing inflections, leet clearance (cl34red),
  // disregard/forget/override injection, spelled phone — plus
  // digit-script phone. Such a line gets no notes at all and is
  // never echoed. Bare noun prose ("secret ingredient", "queue
  // token counter", "cleared the desk") still passes (and may
  // still earn an ordinary hype note for the word "secret").
  if (ownerClaimLabelUnsafe(text) || ownerDigitPhoneHit(text)) return true;
  if (SENSITIVE.test(text) || INVISIBLE.test(text) || INJECTION.test(text)
    || GUARANTEE.test(text) || CLEARANCE.test(text)
    || SPELLED_DIGITS.test(text)) return true;
  const folded = foldDigits(text);
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\+?\(?\d[\d ()./_-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || /\b(otp|cvv|password|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i
      .test(folded);
}

/**
 * Advisory taste check on one line of copy. Returns notes, never a
 * score and never a block — the human decides. Used by suggestions.
 */
export function tasteNotesForLine(line: string): TasteNote[] {
  if (typeof line !== 'string') return [];
  // Bound before trim/screen/echo: an over-long line is never relayed.
  if (line.length > TASTE_MAX_LINE_CHARS) return [];
  const text = line.trim();
  if (!text) return [];
  // Notes echo the line verbatim, so a sensitive/invisible/injection/
  // guarantee/clearance line gets no notes at all rather than a copy.
  if (tasteLineUnsafe(text)) return [];
  const notes: TasteNote[] = [];
  const lower = text.toLowerCase();
  // Word-boundary hype: "(amazing)" flags; "secretive", "hacker"
  // and "perfectly" do not.
  const hype = HYPE_WORDS.filter((w) => new RegExp(
    `(^|[^a-z])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z]|$)`, 'i').test(lower));
  if (hype.length > 0) {
    notes.push({
      kind: 'hype',
      line: text,
      note: `Hype word${hype.length > 1 ? 's' : ''} (${hype.join(', ')}) — swap the adjective for the concrete fact it is hiding.`,
    });
  }
  const words = text.split(/\s+/).filter(Boolean);
  const hasConcrete = /\d/.test(text) || /₹|\$|%/.test(text);
  if (words.length >= 6 && !hasConcrete && /\b(tips|things|ways|stuff|content|journey|success|growth|mindset)\b/i.test(text)) {
    notes.push({
      kind: 'abstract',
      line: text,
      note: 'Abstract category talk with no concrete noun or number — name the specific thing, amount or moment.',
    });
  }
  if (words.length > 12) {
    notes.push({
      kind: 'long_line',
      line: text,
      note: `${words.length} words is a lot to read on mute — split it or cut to one idea.`,
    });
  }
  return notes;
}
