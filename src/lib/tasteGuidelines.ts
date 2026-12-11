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

export const TASTE_GUIDELINES: readonly string[] = [
  'Specificity first: name the concrete noun, number or moment ("₹500 SIP", "the 6am train") instead of the category ("investing tips"). If a line could fit any topic, it fits none.',
  'One idea per line. A caption carries one thought a stranger can repeat back; split compound thoughts across scenes instead of stacking clauses.',
  'Rhythm over length: short lines, varied cadence, a pause before the payoff. Read it aloud in your head — if you run out of breath, cut words, not meaning.',
  'No hype: ban empty intensifiers (amazing, incredible, game-changer, secret, hack, ultimate, must-watch). Earn attention with the fact itself, not an adjective about it.',
  'Concrete verbs, present tense: "rent eats half the salary" beats "rent is a significant expense". Prefer the verb you can picture.',
  'Hook = open loop with a stake: promise a specific payoff and withhold it ("the fee nobody reads on page 2"), never a vague tease ("you won\'t believe this").',
  'Captions complement voice, never duplicate it word-for-word: on-screen text is the headline, voice is the sentence underneath.',
  'End on the payoff or a clean loop back to the hook — never trail off, never beg for follows/likes inside the reel.',
];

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
export const HYPE_WORDS: readonly string[] = [
  'amazing', 'incredible', 'game-changer', 'game changer', 'secret', 'hack',
  'ultimate', 'must-watch', 'mind-blowing', 'shocking', 'unbelievable',
  'viral', 'insane', 'crazy', 'perfect', 'best ever',
];

export interface TasteNote {
  kind: 'hype' | 'abstract' | 'long_line';
  line: string;
  note: string;
}

/**
 * Advisory taste check on one line of copy. Returns notes, never a
 * score and never a block — the human decides. Used by suggestions.
 */
export function tasteNotesForLine(line: string): TasteNote[] {
  const text = String(line ?? '').trim();
  if (!text) return [];
  const notes: TasteNote[] = [];
  const lower = ` ${text.toLowerCase()} `;
  const hype = HYPE_WORDS.filter((w) => lower.includes(` ${w}`) || lower.includes(`${w} `) || lower.includes(`${w}!`));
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
