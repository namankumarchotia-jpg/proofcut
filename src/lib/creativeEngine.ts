/**
 * Creative engine: script, hook and edit-directing craft (11 Dec 2026).
 *
 * Research priors (correlational platform/creator guidance, not ProofCut
 * measurements — labelled as such wherever shown):
 * - The hook is the first ~1.5s as a triple: visual + spoken + on-screen
 *   text together; each beat (1.5s/3s/5s) must re-earn the next second.
 * - Strong hooks stack two triggers: curiosity gap, pattern interrupt,
 *   self-relevance, loss aversion.
 * - One idea per reel; open a loop in the hook, close it last; re-hook
 *   mid-reel; pattern interrupt every scene / ~3–5s; end on payoff or a
 *   loop echo of the hook, never a follow-beg.
 * ProofCut's own measured pacing (Knowledge Book, n cited at call site)
 * still sets scene count/durations — this module directs within that plan,
 * it never invents metrics, numbers or claims.
 */

export type HookTrigger = 'curiosity_gap' | 'pattern_interrupt' | 'self_relevance' | 'loss_aversion';

export interface HookArchetype {
  id: string;
  name: string;
  triggers: HookTrigger[];
  skeleton: string;
  when: string;
}

export const HOOK_ARCHETYPES: readonly HookArchetype[] = [
  { id: 'untold-thing', name: 'The untold thing', triggers: ['curiosity_gap', 'loss_aversion'], skeleton: 'The one thing nobody tells you about [topic]: [tease, not answer]', when: 'Topic has a non-obvious cost or mechanism.' },
  { id: 'quiet-cost', name: 'The quiet cost', triggers: ['loss_aversion', 'self_relevance'], skeleton: 'Stop [common habit]. It is quietly costing you [stake].', when: 'Audience does the habit daily.' },
  { id: 'contrarian', name: 'Contrarian flip', triggers: ['pattern_interrupt', 'curiosity_gap'], skeleton: '[Popular advice] is backwards. Do [flip] instead.', when: 'A real, defensible flip exists — never fake controversy.' },
  { id: 'mid-story', name: 'Mid-story open loop', triggers: ['curiosity_gap', 'self_relevance'], skeleton: 'I [dramatic setup] before I figured out [withheld lesson].', when: 'Creator has a true story beat.' },
  { id: 'specific-moment', name: 'Specific moment', triggers: ['self_relevance', 'pattern_interrupt'], skeleton: 'It is [exact time/place] and [concrete moment].', when: 'Relatable night/routine content; specificity is the interrupt.' },
  { id: 'mistake-audit', name: 'Mistake audit', triggers: ['loss_aversion', 'curiosity_gap'], skeleton: 'Your [thing] has [flaw]. Here is the fix.', when: 'Fix is demonstrable on screen in one scene.' },
  { id: 'before-after', name: 'Before / after', triggers: ['pattern_interrupt', 'self_relevance'], skeleton: 'Same [thing], [time gap] apart. Watch [detail].', when: 'Visual proof exists; show result frame first.' },
  { id: 'question-stake', name: 'Question with stake', triggers: ['curiosity_gap', 'self_relevance'], skeleton: 'Why does [familiar thing] always [annoying outcome]?', when: 'Answer is one clear mechanism, paid off last.' },
];

const TRIGGER_PATTERNS: Record<HookTrigger, RegExp> = {
  curiosity_gap: /\b(nobody|no one|never told|secret|why|what if|the real reason|before i|until)\b|\?/i,
  pattern_interrupt: /\b(stop|backwards|wrong|instead|not|never|quit|opposite)\b/i,
  self_relevance: /\b(you|your|we|i|my|us)\b/i,
  loss_aversion: /\b(cost|costing|losing|lose|mistake|waste|wasting|leak|drain|quietly|risk)\b/i,
};

export function hookTriggers(hook: string): HookTrigger[] {
  const text = String(hook ?? '');
  return (Object.keys(TRIGGER_PATTERNS) as HookTrigger[]).filter((t) => TRIGGER_PATTERNS[t].test(text));
}

export interface ScriptSceneLike {
  sceneNumber?: number;
  durationSec?: number;
  onScreenCaption?: string;
  voiceoverLine?: string;
  visualDescription?: string;
  visualIntent?: string;
}

export type SceneRole = 'hook' | 'setup' | 'build' | 'rehook' | 'payoff' | 'loop';

export function sceneRole(index: number, count: number): SceneRole {
  if (count <= 1) return 'hook';
  if (index === 0) return 'hook';
  if (index === count - 1) return count >= 4 ? 'loop' : 'payoff';
  if (index === count - 2 && count >= 4) return 'payoff';
  const mid = Math.floor(count / 2);
  if (index === mid && count >= 5) return 'rehook';
  return index === 1 ? 'setup' : 'build';
}

const INTERRUPTS = ['cut to tighter shot scale', 'push-in / motion in frame', 'new visual intent (literal↔metaphor↔text card)', 'caption style shift on the key word', 'brief silence beat before the line', 'angle / location change'] as const;

export interface DirectedScene {
  sceneNumber: number;
  role: SceneRole;
  interrupt: string;
  directing: string;
}

/** Edit-directing plan per scene: role, pattern interrupt, sound/caption cue. */
export function directEditPlan(scenes: ScriptSceneLike[]): DirectedScene[] {
  return scenes.map((s, i) => {
    const role = sceneRole(i, scenes.length);
    const interrupt = INTERRUPTS[i % INTERRUPTS.length];
    const directing =
      role === 'hook'
        ? 'Frame 1 already moving; hook as visual + spoken + on-screen text together; no logo/intro card.'
        : role === 'rehook'
          ? 'Re-open curiosity: new question or raised stake; interrupt must be visible, not just a cut.'
          : role === 'payoff'
            ? 'Close the hook loop explicitly; hold a beat of silence before the payoff line; music ducks under voice.'
            : role === 'loop'
              ? 'Echo hook wording/visual so replay feels continuous; end clean, no follow-beg.'
              : 'One idea; caption is the headline, voice is the sentence under it — never word-for-word.';
    return { sceneNumber: s.sceneNumber ?? i + 1, role, interrupt, directing };
  });
}

export interface StructureNote { kind: string; note: string }
export interface StructureRead {
  /** Heuristic craft read 0–100. NOT an engagement/retention prediction. */
  score: number;
  label: string;
  triggers: HookTrigger[];
  notes: StructureNote[];
  plan: DirectedScene[];
}

const STOP = new Set('the a an and or to of in on for with your you it is this that'.split(' '));
const tokens = (t: string) => new Set(t.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)));
const overlap = (a: Set<string>, b: Set<string>) => [...a].filter((w) => b.has(w)).length;

/** Deterministic advisory read of script structure. Never a gate. */
export function analyseScriptStructure(hook: string, scenes: ScriptSceneLike[]): StructureRead {
  const notes: StructureNote[] = [];
  let score = 100;
  const triggers = hookTriggers(hook);
  if (triggers.length < 2) { score -= 18; notes.push({ kind: 'hook_triggers', note: `Hook stacks ${triggers.length} trigger(s); strongest hooks stack two (curiosity, interrupt, self-relevance, loss).` }); }
  if (!scenes.length) return { score: 0, label: 'Heuristic craft read — not a retention prediction', triggers, notes: [{ kind: 'empty', note: 'No scenes to direct.' }], plan: [] };

  const hookTokens = tokens(hook);
  const last = scenes[scenes.length - 1];
  const lastText = `${last.onScreenCaption ?? ''} ${last.voiceoverLine ?? ''}`;
  if (scenes.length >= 3 && overlap(hookTokens, tokens(lastText)) === 0) {
    score -= 16; notes.push({ kind: 'loop_unclosed', note: 'Last scene never echoes the hook — open loop may feel unclosed / no loop-back.' });
  }
  const mid = scenes[Math.floor(scenes.length / 2)];
  if (scenes.length >= 5 && !/\?|\b(but|wait|then|until|actually)\b/i.test(`${mid.onScreenCaption ?? ''} ${mid.voiceoverLine ?? ''}`)) {
    score -= 12; notes.push({ kind: 'no_rehook', note: 'Mid-reel scene has no re-hook (question/turn) — attention reset missing where drop-off peaks.' });
  }
  const intents = new Set(scenes.map((s) => s.visualIntent).filter(Boolean));
  if (scenes.length >= 4 && intents.size <= 1) {
    score -= 12; notes.push({ kind: 'flat_visuals', note: 'Every scene uses the same visual intent — no pattern interrupt variety.' });
  }
  scenes.forEach((s, i) => {
    const cap = (s.onScreenCaption ?? '').trim().toLowerCase();
    const voice = (s.voiceoverLine ?? '').trim().toLowerCase();
    if (cap && voice && cap === voice) { score -= 8; notes.push({ kind: 'caption_voice_dup', note: `Scene ${i + 1}: caption duplicates voice word-for-word.` }); }
    if ((s.durationSec ?? 0) > 6) { score -= 6; notes.push({ kind: 'dead_zone', note: `Scene ${i + 1} runs ${s.durationSec}s — long scene risks a dead zone; split or add an interrupt.` }); }
  });
  if (/\b(follow for more|like and subscribe)\b/i.test(lastText)) {
    score -= 10; notes.push({ kind: 'follow_beg', note: 'Ending begs for follows instead of payoff/loop.' });
  }
  return { score: Math.max(0, score), label: 'Heuristic craft read — not a retention prediction', triggers, notes, plan: directEditPlan(scenes) };
}

/** Prompt block for Stage-2 script generation. */
export function creativeEnginePromptBlock(plan: { targetSceneCount: number; targetTotalSec: number; perSceneSec: number }, opts: { topic?: string; format?: string } = {}): string {
  const structure = chooseScriptStructure(opts.topic ?? '', opts.format);
  const budget = spokenWordBudget(plan.targetTotalSec);
  const beats = beatSheet(structure, plan.targetTotalSec).map((b) => `${b.atSec}s ${b.beat} [${b.tag}]`).join(' → ');
  const archetypes = HOOK_ARCHETYPES.map((a) => `  - ${a.name} [${a.triggers.join('+')}]: ${a.skeleton}`).join('\n');
  return [
    'CREATIVE ENGINE — SCRIPT, HOOK & EDIT DIRECTING (craft priors, never invent facts/numbers):',
    '- One idea per reel. Open a loop in the hook, close it in the payoff scene, echo it in the final loop scene.',
    '- Hook = first ~1.5s as a triple: moving visual + spoken line + on-screen text saying the same promise three ways. No logo/intro card, motion in frame 1.',
    '- Stack TWO hook triggers (curiosity gap, pattern interrupt, self-relevance, loss aversion). Pick ONE archetype, adapt its skeleton to this topic — never copy example wording:',
    archetypes,
    `- Retention contract for ${plan.targetSceneCount} scenes / ~${plan.targetTotalSec}s: hook earns 3s, setup earns the build, a RE-HOOK (new question or raised stake) sits mid-reel, payoff closes the loop last-but-one, final scene loops back to the hook.`,
    `- Edit directing, every scene (~${plan.perSceneSec}s): change something visible — shot scale, motion, visual intent (literal/metaphor/textCard), or caption emphasis. No two adjacent scenes share the same visual intent and framing.`,
    '- Sound directing: voice carries meaning, music ducks under voice, silence beat before the payoff line, sound effects only on a real interrupt — never decoration.',
    '- Captions are headlines, voice is the sentence underneath; a muted viewer must get the promise from captions alone.',
    structure === 'rapid_list'
      ? '- Rapid list ending: strongest point last, final point is the follow CTA written as the biggest numbered reason — never the phrase "follow for more", never give the payoff early.'
      : '- Never answer the hook question early; never end on follow/like begging.',
    `- STRUCTURE (chosen before wording): ${SCRIPT_STRUCTURES[structure].name} — ${beats}. Declare this structure + one target emotion; do not drift to a generic list.`,
    `- SPOKEN WORD BUDGET: ${budget.min}–${budget.max} voiceover words total (2.2–2.5 wps, 140–160wpm). Count them; over-budget voice cannot fit the cuts.`,
    '- HOOK TRIPLE, layers must differ: frame-1 visual shows the stake, spoken hook ≤9 words completes by ~2.5s, on-screen overlay ≤8 words and NOT a copy of the spoken line. Fair open loop: name the specific missing thing, pay it off in this reel.',
    '- PARTIAL PAYOFF by ~5s (a proof, number already in source, or visible result), full payoff last-but-one; max two open loops at once, every beat adds new information.',
    '- SEND TRIGGER: final line gives one specific person a reason to send/save this (labelled hypothesis until Insights confirm). Captions in 1–4 word chunks, headline not transcript.',
  ].join('\n');
}

/** Prompt block for hook-variant generation: force archetype diversity. */
export function hookVariantArchetypeBlock(seedText = ''): string {
  // Rotate through all 8 archetypes deterministically by hook text, so
  // different drafts explore different angles instead of always the first 5.
  let h = 0; for (const c of seedText) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const start = seedText ? h % HOOK_ARCHETYPES.length : 0;
  const picked = Array.from({ length: 5 }, (_, i) => HOOK_ARCHETYPES[(start + i) % HOOK_ARCHETYPES.length]);
  return [
    'Each of the 5 hooks must use a DIFFERENT archetype below and stack two triggers; spoken hook ≤9 words, fair open loop (specific, closable, paid off in-reel), no vague clickbait:',
    ...picked.map((a) => `- ${a.name} [${a.triggers.join('+')}]: ${a.skeleton} (${a.when})`),
  ].join('\n');
}

/* ---- Research upgrades 1–7 (SCRIPT_HOOK_DIRECTING_RESEARCH_2026-12-11) ---- */

export type ScriptStructure = 'map' | 'binary' | 'pas' | 'mistake_fix' | 'rapid_list';
export const SCRIPT_STRUCTURES: Record<ScriptStructure, { name: string; beats: string[]; bestFor: string }> = {
  map: { name: 'Map / checklist', beats: ['hook: journey + count', 'beat 1', 'beat 2 escalate', 'rehook: the surprising one', 'payoff: best last', 'loop/send'], bestFor: 'educational/list' },
  rapid_list: { name: 'Rapid numbered list', beats: ['hook: numbered promise stays on screen', 'points land fast, list accumulates', 'card swap interrupt every point', 'rehook: the surprising one', 'payoff: strongest point last', 'follow CTA as biggest reason'], bestFor: 'mistakes/reasons list, fast cuts' },
  binary: { name: 'Unresolved binary', beats: ['hook: will it work?', 'stakes', 'attempt escalates', 'rehook: near-fail', 'payoff: answer withheld to end', 'loop/send'], bestFor: 'demo/transformation/test' },
  pas: { name: 'Problem → Agitate → Solution', beats: ['hook: pain named', 'cost of inaction', 'mechanism', 'rehook: hidden cost', 'payoff: proof', 'loop/send'], bestFor: 'finance/fitness/business' },
  mistake_fix: { name: 'Mistake → Fix → Proof', beats: ['hook: negative warning', 'the mistake shown', 'one correction', 'rehook: second-order effect', 'payoff: visible result', 'loop/send'], bestFor: 'tips/how-to' },
};

/** Spoken word budget: 2.2–2.5 words/sec (140–160wpm comfort band). */
export function spokenWordBudget(totalSec: number): { min: number; max: number } {
  return { min: Math.round(totalSec * 2.2), max: Math.round(totalSec * 2.5) };
}

export interface BeatSheetEntry { beat: string; atSec: number; tag: 'loop-open' | 'escalate' | 'partial-payoff' | 'payoff' | 'loop' }
export function beatSheet(structure: ScriptStructure, totalSec: number): BeatSheetEntry[] {
  const beats = SCRIPT_STRUCTURES[structure].beats;
  const tags: BeatSheetEntry['tag'][] = ['loop-open', 'partial-payoff', 'escalate', 'escalate', 'payoff', 'loop'];
  return beats.map((beat, i) => ({ beat, atSec: Math.round((totalSec * i) / beats.length * 10) / 10, tag: tags[i] ?? 'escalate' }));
}

/** Upgrade 1: checkable hook features only — no viral score. */
export function hookFeatureScore(hook: string, overlay?: string): { score: number; features: Record<string, boolean>; label: string } {
  const words = hook.trim().split(/\s+/).filter(Boolean);
  const features = {
    specific: /\d|₹|\$|%/.test(hook) || words.some((w) => /^[A-Z][a-z]+$/.test(w)),
    audienceFilter: /\b(you|your|renters|creators|students|founders|parents|drivers|traders)\b/i.test(hook),
    fairOpenLoop: hookTriggers(hook).includes('curiosity_gap') && !/you won'?t believe|shocking|mind-blowing/i.test(hook),
    twoTriggers: hookTriggers(hook).length >= 2,
    wordCountOk: words.length >= 3 && words.length <= 9,
    layersDiffer: !overlay || overlay.trim().toLowerCase() !== hook.trim().toLowerCase(),
  };
  const score = Math.round((Object.values(features).filter(Boolean).length / 6) * 100);
  return { score, features, label: 'Checkable hook features — not a viral/retention prediction' };
}

/** Upgrade 7: pick 3 A/B hook variants from different archetypes (by feature score). */
export function pickAbHookVariants(candidates: { text: string; archetypeId: string }[]): { text: string; archetypeId: string; note: string }[] {
  const sorted = [...candidates].sort((a, b) => hookFeatureScore(b.text).score - hookFeatureScore(a.text).score);
  const seen = new Set<string>(); const out: typeof sorted = [];
  for (const c of sorted) { if (!seen.has(c.archetypeId)) { seen.add(c.archetypeId); out.push(c); } if (out.length >= 3) break; }
  return out.map((c) => ({ ...c, note: 'A/B experiment draft — no winner claimed in advance; test on your account.' }));
}

/** Upgrade 5: explicit send/save reason from payoff, labelled hypothesis. */
export function sendTriggerLine(payoff: string, audience?: string): string {
  const who = audience?.trim() || 'someone who needs this';
  return `Send this to ${who} — ${payoff.trim().replace(/\.$/, '').toLowerCase()}. (Hypothesis until your Insights confirm sends/reach.)`;
}

/** Upgrade 6: map real Insights shape → diagnosis. Real data only. */
export function diagnoseInsights(input: { skipRate3s?: number; retentionMidSag?: boolean; endRewatchTickUp?: boolean; sendsPerReach?: number }): string[] {
  const out: string[] = [];
  if (input.skipRate3s != null && input.skipRate3s > 0.5) out.push('High 3s skip → hook problem: frame 1 / first sentence, not the body.');
  if (input.retentionMidSag) out.push('Mid-reel sag → structure problem: add re-hook / partial payoff earlier.');
  if (input.endRewatchTickUp) out.push('End tick-up → loop is working; keep this ending pattern.');
  if (input.sendsPerReach != null && input.sendsPerReach < 0.005) out.push('Low sends/reach → payoff not send-worthy; sharpen send-trigger/audience filter.');
  if (!out.length) out.push('No diagnosis — paste skip rate, retention shape and sends/reach from Insights.');
  return out;
}

/** Upgrade 3+4: director timeline flags + lint additions. */
export function directorLint(hook: string, scenes: ScriptSceneLike[]): StructureNote[] {
  const notes: StructureNote[] = [];
  if (/you won'?t believe|shocking|mind-blowing|amazing secret/i.test(hook)) notes.push({ kind: 'vague_hook', note: 'Vague clickbait hook — name the specific missing thing (fair open loop).' });
  if (hook.trim().split(/\s+/).filter(Boolean).length > 14) notes.push({ kind: 'hook_long', note: 'Hook over 14 words — first sentence must complete by ~2.5s.' });
  let t = 0; let partialPayoff = false;
  for (const s of scenes) { t += s.durationSec ?? 0; if (t <= 5.5 && /\d|₹|%|proof|result|watch/i.test(`${s.onScreenCaption ?? ''} ${s.voiceoverLine ?? ''}`)) partialPayoff = true; }
  if (scenes.length >= 3 && !partialPayoff) notes.push({ kind: 'no_partial_payoff', note: 'No partial payoff/proof by ~5s — 3s hold may not convert to 7s hold.' });
  scenes.forEach((s, i) => { if ((s.durationSec ?? 0) > 4 && i > 0) notes.push({ kind: 'static_stretch', note: `Scene ${i + 1} static >4s — visual change clock: add overlay mutation/insert (fast formats).` }); });
  const all = scenes.map((s) => `${s.onScreenCaption ?? ''} ${s.voiceoverLine ?? ''}`).join(' ');
  if (!/\b(wow|surpris|mistake|cost|risk|save|send|free|wrong|never|first)\b/i.test(all)) notes.push({ kind: 'low_arousal', note: 'Low-arousal script — add stakes, surprise or practical usefulness (awe/anxiety-relief/surprise).' });
  scenes.forEach((s, i) => {
    const dur = s.durationSec ?? 0; const vw = (s.voiceoverLine ?? '').trim().split(/\s+/).filter(Boolean).length;
    if (dur > 0 && vw / dur > 2.9) notes.push({ kind: 'voice_rushed', note: `Scene ${i + 1}: voice ${vw} words in ${dur}s (${(vw / dur).toFixed(1)} wps) — over 2.5 wps comfort band; cut words or lengthen scene.` });
    const cw = (s.onScreenCaption ?? '').trim().split(/\s+/).filter(Boolean).length;
    if (cw > 11) notes.push({ kind: 'caption_long', note: `Scene ${i + 1}: caption ${cw} words — headline ≤11, shown in 1–4 word chunks.` });
    if (i > 0 && s.visualIntent && s.visualIntent === scenes[i - 1].visualIntent && (s.visualDescription ?? '') === (scenes[i - 1].visualDescription ?? '') && s.visualDescription) notes.push({ kind: 'adjacent_same_visual', note: `Scenes ${i}–${i + 1}: same visual intent + description — adjacent scenes must change something visible.` });
  });
  const totalVoice = scenes.reduce((n, s) => n + (s.voiceoverLine ?? '').trim().split(/\s+/).filter(Boolean).length, 0);
  const totalSec = scenes.reduce((n, s) => n + (s.durationSec ?? 0), 0);
  if (totalSec > 0 && totalVoice > spokenWordBudget(totalSec).max + 5) notes.push({ kind: 'word_budget_over', note: `Voiceover ${totalVoice} words vs budget max ${spokenWordBudget(totalSec).max} for ${Math.round(totalSec)}s — script will not fit its cuts.` });
  return notes;
}

/* ---- Engine follow-ups (11 Dec 2026, round 2) ---- */

/** Pick structure from topic/format signals; deterministic, explainable. */
export function chooseScriptStructure(topic: string, format?: string): ScriptStructure {
  // An explicitly chosen format wins over topic signals: the rapid
  // numbered list is a format decision, not a topic guess.
  if (/rapid|numbered list/i.test(format ?? '')) return 'rapid_list';
  const t = `${topic} ${format ?? ''}`.toLowerCase();
  if (/\b(test|try|challenge|transform|before|after|demo|build|experiment|will it)\b/.test(t)) return 'binary';
  if (/\b(mistake|wrong|fix|stop|error|avoid|tip|how to|hack)\b/.test(t)) return 'mistake_fix';
  if (/\b(cost|rent|money|fee|debt|salary|price|save|invest|fitness|weight|business|sales)\b/.test(t)) return 'pas';
  return 'map';
}

/** Caption display chunks: 1–4 words, never a transcript dump. */
export function captionChunks(caption: string, maxWords = 4): string[] {
  const words = caption.trim().split(/\s+/).filter(Boolean);
  const out: string[] = [];
  for (let i = 0; i < words.length; i += maxWords) out.push(words.slice(i, i + maxWords).join(' '));
  return out;
}

export interface TimelineEntry extends DirectedScene {
  startSec: number; endSec: number; voiceWords: number; voiceWps: number;
  captionChunks: string[]; visualChangeDue: boolean;
}
/** Director timeline: timestamps + visual-change clock + pace per scene. */
export function directorTimeline(scenes: ScriptSceneLike[]): TimelineEntry[] {
  const plan = directEditPlan(scenes);
  let t = 0; let sinceChange = 0;
  return scenes.map((s, i) => {
    const dur = s.durationSec ?? 0;
    const changed = i === 0 || s.visualIntent !== scenes[i - 1].visualIntent || (s.visualDescription ?? '') !== (scenes[i - 1].visualDescription ?? '');
    sinceChange = changed ? 0 : sinceChange + dur;
    const vw = (s.voiceoverLine ?? '').trim().split(/\s+/).filter(Boolean).length;
    const entry: TimelineEntry = {
      ...plan[i], startSec: Math.round(t * 10) / 10, endSec: Math.round((t + dur) * 10) / 10,
      voiceWords: vw, voiceWps: dur > 0 ? Math.round((vw / dur) * 100) / 100 : 0,
      captionChunks: captionChunks(s.onScreenCaption ?? ''), visualChangeDue: sinceChange > 4,
    };
    t += dur; return entry;
  });
}

const REPAIRS: Record<string, string> = {
  hook_triggers: 'Rewrite hook to stack two triggers (curiosity + loss/self-relevance/interrupt); ≤9 spoken words.',
  loop_unclosed: 'Final scene must echo hook wording/visual and close the loop explicitly.',
  no_rehook: 'Mid scene: add a turn/question that raises stakes (re-hook), not another list item.',
  flat_visuals: 'Vary visualIntent across scenes (literal/metaphor/textCard); adjacent scenes differ visibly.',
  caption_voice_dup: 'Caption = headline (≤11 words), voice = sentence under it; never identical.',
  dead_zone: 'Split long scene or add pattern interrupt (shot scale/motion/insert) inside it.',
  follow_beg: 'Replace follow-beg ending with payoff + loop echo + send-trigger line.',
  vague_hook: 'Name the specific missing thing; delete vague clickbait words.',
  hook_long: 'Cut hook to ≤9 spoken words completing by ~2.5s; overlay ≤8 different words.',
  no_partial_payoff: 'Move a proof/result/visible detail into first ~5s (partial payoff).',
  static_stretch: 'Add overlay mutation, insert, or shot-scale change within 4s.',
  low_arousal: 'Add stakes/surprise/practical usefulness; one declared emotion.',
  voice_rushed: 'Cut voiceover words to ≤2.5 wps for the scene duration.',
  caption_long: 'Shorten caption to ≤11 words, display in 1–4 word chunks.',
  adjacent_same_visual: 'Change shot scale, angle, or visual intent between adjacent scenes.',
  word_budget_over: 'Cut total voiceover to the spoken word budget for the runtime.',
};
/** Turn lint/structure notes into concrete rewrite directives for repair pass. */
export function scriptRepairDirectives(hook: string, scenes: ScriptSceneLike[]): string[] {
  const notes = [...analyseScriptStructure(hook, scenes).notes, ...directorLint(hook, scenes)];
  return [...new Set(notes.map((n) => REPAIRS[n.kind] ?? n.note))];
}
