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

import { hasUnsafeClaimText } from './proofCard';
import { ownerDigitPhoneHit } from './ownerTextFold';

export type HookTrigger = 'curiosity_gap' | 'pattern_interrupt' | 'self_relevance' | 'loss_aversion';

export interface HookArchetype {
  id: string;
  name: string;
  triggers: readonly HookTrigger[];
  skeleton: string;
  when: string;
}

// Batch 55 (batch54 hunt #4): sensitive/guarantee/invisible text must
// never be scored, echoed into a send trigger, or carried into a
// prompt block. Screening is local and fail-closed; messages never
// echo the offending text.
const INVISIBLE_RE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const foldDigits = (s: string): string =>
  s.replace(/[٠-٩۰-۹०-९০-৯０-９]/g, (ch) => {
    const cp = ch.codePointAt(0) ?? 48;
    for (const base of [0x660, 0x6f0, 0x966, 0x9e6, 0xff10]) {
      if (cp >= base && cp <= base + 9) return String(cp - base);
    }
    return ch;
  });
export function creativeTextUnsafe(text: unknown, max = 2000): boolean {
  if (typeof text !== 'string') return true;
  if (text.length > max || INVISIBLE_RE.test(text)) return true;
  // Batch 106 (batch105 hunt #4): secret/token label+code incl.
  // squashed/leet forms (secret_hunter2, s3cret, tokenabc123),
  // guaranteeing, cl34red clearance, disregard/forget/override
  // injection and spelled phone read safe, scored >0, A/B-picked,
  // caption-chunked and echoed in the send line verbatim. Belt
  // the proofCard owner fold (hasUnsafeClaimText) plus
  // ownerDigitPhoneHit for every digit script on top of the
  // local screen (defence in depth), so such hooks score 0
  // withheld and are never picked/chunked/echoed. Bare noun
  // prose ("secret ingredient", "queue token counter",
  // "cleared the desk") still passes and scores.
  if (hasUnsafeClaimText(text) || ownerDigitPhoneHit(text)) return true;
  // Batch 69: NFKC + separator-normalised + letter-spacing
  // rejoined fold, so separated/letter-spaced claims screen too.
  const folded = foldDigits(text.normalize('NFKC'))
    .replace(/[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f]/gu, '')
    .replace(/[-_/]+/g, ' ')
    .replace(/\b(?:[a-z] )+[a-z]\b/gi, (m) => m.replace(/ /g, ''));
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)) return true;
  if ((folded.match(/\d[\d .-]{7,}\d/g) ?? [])
    .some((run) => run.replace(/\D/g, '').length >= 9)) return true;
  return /\b(otp|cvv|password|api key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(folded)
    || /\bguarantee[ds]?\b/i.test(folded)
    || /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool call)\s*>/i.test(folded)
    || /\b(all rights cleared|licence cleared|license cleared|commercial use allowed|own all rights|all rights owned|rights cleared|cleared for (commercial|use)|fully cleared|clearance granted)\b/i.test(folded);
}
const cleanText = (v: unknown, max = 2000): string =>
  typeof v === 'string' && !creativeTextUnsafe(v, max) ? v : '';
const finiteIn = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
// Batch 106: getter-safe scene snapshot — an unreadable scene
// field degrades to absent, never throws echoing.
const snapshotScenes = (scenes: unknown): ScriptSceneLike[] => {
  if (!Array.isArray(scenes)) return [];
  const out: ScriptSceneLike[] = [];
  try {
    for (const raw of scenes) {
      if (!raw || typeof raw !== 'object') continue;
      const scene: Record<string, unknown> = {};
      for (const key of ['sceneNumber', 'durationSec', 'onScreenCaption',
        'voiceoverLine', 'visualDescription', 'visualIntent']) {
        try { scene[key] = (raw as Record<string, unknown>)[key]; }
        catch { /* unreadable field absent */ }
      }
      out.push(scene as ScriptSceneLike);
    }
  } catch { return []; }
  return out;
};

export const HOOK_ARCHETYPES: readonly HookArchetype[] = Object.freeze([
  { id: 'untold-thing', name: 'The untold thing', triggers: ['curiosity_gap', 'loss_aversion'], skeleton: 'The one thing nobody tells you about [topic]: [tease, not answer]', when: 'Topic has a non-obvious cost or mechanism.' },
  { id: 'quiet-cost', name: 'The quiet cost', triggers: ['loss_aversion', 'self_relevance'], skeleton: 'Stop [common habit]. It is quietly costing you [stake].', when: 'Audience does the habit daily.' },
  { id: 'contrarian', name: 'Contrarian flip', triggers: ['pattern_interrupt', 'curiosity_gap'], skeleton: '[Popular advice] is backwards. Do [flip] instead.', when: 'A real, defensible flip exists — never fake controversy.' },
  { id: 'mid-story', name: 'Mid-story open loop', triggers: ['curiosity_gap', 'self_relevance'], skeleton: 'I [dramatic setup] before I figured out [withheld lesson].', when: 'Creator has a true story beat.' },
  { id: 'specific-moment', name: 'Specific moment', triggers: ['self_relevance', 'pattern_interrupt'], skeleton: 'It is [exact time/place] and [concrete moment].', when: 'Relatable night/routine content; specificity is the interrupt.' },
  { id: 'mistake-audit', name: 'Mistake audit', triggers: ['loss_aversion', 'curiosity_gap'], skeleton: 'Your [thing] has [flaw]. Here is the fix.', when: 'Fix is demonstrable on screen in one scene.' },
  { id: 'before-after', name: 'Before / after', triggers: ['pattern_interrupt', 'self_relevance'], skeleton: 'Same [thing], [time gap] apart. Watch [detail].', when: 'Visual proof exists; show result frame first.' },
  { id: 'question-stake', name: 'Question with stake', triggers: ['curiosity_gap', 'self_relevance'], skeleton: 'Why does [familiar thing] always [annoying outcome]?', when: 'Answer is one clear mechanism, paid off last.' },
].map((a): HookArchetype => Object.freeze({ ...a, triggers: Object.freeze([...a.triggers]) as readonly HookTrigger[] })));

const TRIGGER_PATTERNS: Record<HookTrigger, RegExp> = {
  curiosity_gap: /\b(nobody|no one|never told|secret|why|what if|the real reason|before i|until)\b|\?/i,
  pattern_interrupt: /\b(stop|backwards|wrong|instead|not|never|quit|opposite)\b/i,
  self_relevance: /\b(you|your|we|i|my|us)\b/i,
  loss_aversion: /\b(cost|costing|losing|lose|mistake|waste|wasting|leak|drain|quietly|risk)\b/i,
};

export function hookTriggers(hook: string): HookTrigger[] {
  const text = cleanText(hook, 2000);
  if (!text) return [];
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

export function sceneRole(index: number, count: number): SceneRole | null {
  // Batch 69: NaN/forged/out-of-range reads null (explicit
  // unmeasured), never hook. A single scene is its hook.
  if (!Number.isInteger(index) || !Number.isInteger(count)
    || count < 1 || count > 200 || index < 0 || index >= count) return null;
  if (count === 1) return 'hook';
  if (index === 0) return 'hook';
  if (index === count - 1) return count >= 4 ? 'loop' : 'payoff';
  if (index === count - 2 && count >= 4) return 'payoff';
  const mid = Math.floor(count / 2);
  if (index === mid && count >= 5) return 'rehook';
  return index === 1 ? 'setup' : 'build';
}

const INTERRUPTS = Object.freeze(['cut to tighter shot scale', 'push-in / motion in frame', 'new visual intent (literal↔metaphor↔text card)', 'caption style shift on the key word', 'brief silence beat before the line', 'angle / location change'] as const);

export interface DirectedScene {
  sceneNumber: number;
  role: SceneRole;
  interrupt: string;
  directing: string;
}

/** Edit-directing plan per scene: role, pattern interrupt, sound/caption cue. */
export function directEditPlan(scenes: ScriptSceneLike[]): DirectedScene[] {
  const list = snapshotScenes(scenes);
  return list.map((s, i) => {
    const role = sceneRole(i, list.length) ?? 'build';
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
    return { sceneNumber: finiteIn(s.sceneNumber, 1, 10000) ? Math.round(s.sceneNumber) : i + 1, role, interrupt, directing };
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
  const list = snapshotScenes(scenes);
  scenes = list;
  const hookUnsafe = typeof hook !== 'string' || (hook.trim().length > 0 && creativeTextUnsafe(hook, 2000));
  if (hookUnsafe) notes.push({ kind: 'sensitive_or_guarantee_hook', note: 'Hook carries sensitive, guarantee or invisible text — withheld from scoring, not echoed.' });
  const triggers = hookTriggers(hook);
  if (triggers.length < 2) { score -= 18; notes.push({ kind: 'hook_triggers', note: `Hook stacks ${triggers.length} trigger(s); strongest hooks stack two (curiosity, interrupt, self-relevance, loss).` }); }
  if (!scenes.length) return { score: 0, label: 'Heuristic craft read — not a retention prediction', triggers, notes: [{ kind: 'empty', note: 'No scenes to direct.' }], plan: [] };

  const hookTokens = tokens(cleanText(hook, 2000));
  const last = scenes[scenes.length - 1];
  const lastText = `${cleanText(last.onScreenCaption)} ${cleanText(last.voiceoverLine)}`;
  if (scenes.length >= 3 && overlap(hookTokens, tokens(lastText)) === 0) {
    score -= 16; notes.push({ kind: 'loop_unclosed', note: 'Last scene never echoes the hook — open loop may feel unclosed / no loop-back.' });
  }
  const mid = scenes[Math.floor(scenes.length / 2)];
  if (scenes.length >= 5 && !/\?|\b(but|wait|then|until|actually)\b/i.test(`${cleanText(mid.onScreenCaption)} ${cleanText(mid.voiceoverLine)}`)) {
    score -= 12; notes.push({ kind: 'no_rehook', note: 'Mid-reel scene has no re-hook (question/turn) — attention reset missing where drop-off peaks.' });
  }
  const intents = new Set(scenes.map((s) => cleanText(s.visualIntent, 80)).filter(Boolean));
  if (scenes.length >= 4 && intents.size <= 1) {
    score -= 12; notes.push({ kind: 'flat_visuals', note: 'Every scene uses the same visual intent — no pattern interrupt variety.' });
  }
  scenes.forEach((s, i) => {
    const cap = cleanText(s.onScreenCaption).trim().toLowerCase();
    const voice = cleanText(s.voiceoverLine).trim().toLowerCase();
    if (cap && voice && cap === voice) { score -= 8; notes.push({ kind: 'caption_voice_dup', note: `Scene ${i + 1}: caption duplicates voice word-for-word.` }); }
    if (!finiteIn(s.durationSec, 0, 3600) && s.durationSec !== undefined) { score -= 6; notes.push({ kind: 'corrupt_duration', note: `Scene ${i + 1} duration is non-finite or out of range — unmeasured, not echoed.` }); }
    else if ((s.durationSec ?? 0) > 6) { score -= 6; notes.push({ kind: 'dead_zone', note: `Scene ${i + 1} runs ${s.durationSec}s — long scene risks a dead zone; split or add an interrupt.` }); }
  });
  if (/\b(follow for more|like and subscribe)\b/i.test(lastText)) {
    score -= 10; notes.push({ kind: 'follow_beg', note: 'Ending begs for follows instead of payoff/loop.' });
  }
  return { score: hookUnsafe ? 0 : Math.max(0, Math.min(100, score)), label: 'Heuristic craft read — not a retention prediction', triggers, notes, plan: directEditPlan(scenes) };
}

/** Prompt block for Stage-2 script generation. */
export function creativeEnginePromptBlock(plan: { targetSceneCount: number; targetTotalSec: number; perSceneSec: number }, opts: { topic?: string; format?: string } = {}): string {
  // Batch 106: snapshot plan/opts getter-safely; unreadable
  // input withholds generic, never throws echoing.
  try {
    plan = plan && typeof plan === 'object' ? {
      targetSceneCount: plan.targetSceneCount,
      targetTotalSec: plan.targetTotalSec,
      perSceneSec: plan.perSceneSec,
    } : plan;
    opts = opts && typeof opts === 'object'
      ? { topic: opts.topic, format: opts.format } : opts;
  } catch {
    return 'CREATIVE ENGINE — withheld: pacing plan could not be read; no scene/word budget invented. Fix the plan, then regenerate. Human approval gate applies.';
  }
  if (!plan || typeof plan !== 'object'
    || !Number.isInteger(plan.targetSceneCount) || plan.targetSceneCount < 1 || plan.targetSceneCount > 50
    || !finiteIn(plan.targetTotalSec, 0.1, 600) || !finiteIn(plan.perSceneSec, 0.1, 60)) {
    return 'CREATIVE ENGINE — withheld: pacing plan is corrupt or non-finite; no scene/word budget invented. Fix the plan, then regenerate. Human approval gate applies.';
  }
  const safeOpts = opts && typeof opts === 'object' ? opts : {};
  const structure = chooseScriptStructure(cleanText(safeOpts.topic, 300), cleanText(safeOpts.format, 80) || undefined);
  const budget = spokenWordBudget(plan.targetTotalSec) ?? { min: 0, max: 0 };
  const beats = structure
    ? (beatSheet(structure, plan.targetTotalSec) ?? [])
      .map((b) => `${b.atSec}s ${b.beat} [${b.tag}]`).join(' → ')
    : '';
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
    '- STANCE-FIRST: every point is a verdict, not a topic — position first ("Stop calling X safe", "I was wrong about Y"), then the reason. If a point could be a chapter heading, rewrite it. Name the enemy/myth (whose incentive, or which belief, the verdict argues against — a practice or belief, never a person or group) and ground at least one point in one concrete scene (who/where/when). Positions must be ones the buyer holds; never manufacture controversy or invent the scene.',
    structure
      ? `- STRUCTURE (chosen before wording): ${SCRIPT_STRUCTURES[structure].name} — ${beats}. Declare this structure + one target emotion; do not drift to a generic list.`
      : '- STRUCTURE: no structure signal in the topic/format (explicit no-signal read — no default structure assumed). Declare one structure + one target emotion before wording; do not drift to a generic list.',
    `- SPOKEN WORD BUDGET: ${budget.min}–${budget.max} voiceover words total (2.2–2.5 wps, 140–160wpm). Count them; over-budget voice cannot fit the cuts.`,
    '- HOOK TRIPLE, layers must differ: frame-1 visual shows the stake, spoken hook ≤9 words completes by ~2.5s, on-screen overlay ≤8 words and NOT a copy of the spoken line. Fair open loop: name the specific missing thing, pay it off in this reel.',
    '- PARTIAL PAYOFF by ~5s (a proof, number already in source, or visible result), full payoff last-but-one; max two open loops at once, every beat adds new information.',
    '- SEND TRIGGER: final line gives one specific person a reason to send/save this (labelled hypothesis until Insights confirm). Captions in 1–4 word chunks, headline not transcript.',
  ].join('\n');
}

/** Prompt block for hook-variant generation: force archetype diversity. */
export function hookVariantArchetypeBlock(seedText = ''): string {
  seedText = cleanText(seedText, 500);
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
export const SCRIPT_STRUCTURES: Readonly<Record<ScriptStructure, { name: string; beats: readonly string[]; bestFor: string }>> = Object.freeze({
  map: { name: 'Map / checklist', beats: ['hook: journey + count', 'beat 1', 'beat 2 escalate', 'rehook: the surprising one', 'payoff: best last', 'loop/send'], bestFor: 'educational/list' },
  rapid_list: { name: 'Rapid numbered list', beats: ['hook: numbered promise stays on screen', 'points land fast, list accumulates', 'card swap interrupt every point', 'rehook: the surprising one', 'payoff: strongest point last', 'follow CTA as biggest reason'], bestFor: 'mistakes/reasons list, fast cuts' },
  binary: { name: 'Unresolved binary', beats: ['hook: will it work?', 'stakes', 'attempt escalates', 'rehook: near-fail', 'payoff: answer withheld to end', 'loop/send'], bestFor: 'demo/transformation/test' },
  pas: { name: 'Problem → Agitate → Solution', beats: ['hook: pain named', 'cost of inaction', 'mechanism', 'rehook: hidden cost', 'payoff: proof', 'loop/send'], bestFor: 'finance/fitness/business' },
  mistake_fix: { name: 'Mistake → Fix → Proof', beats: ['hook: negative warning', 'the mistake shown', 'one correction', 'rehook: second-order effect', 'payoff: visible result', 'loop/send'], bestFor: 'tips/how-to' },
});
for (const v of Object.values(SCRIPT_STRUCTURES)) { Object.freeze(v.beats); Object.freeze(v); }

/** Spoken word budget: 2.2–2.5 words/sec (140–160wpm comfort band). */
export function spokenWordBudget(
  totalSec: number,
): { min: number; max: number } | null {
  // Batch 69: corrupt/NaN/negative duration reads null
  // (explicit unmeasured), never a silent {0,0} budget.
  if (!finiteIn(totalSec, 0.1, 3600)) return null;
  return { min: Math.round(totalSec * 2.2), max: Math.round(totalSec * 2.5) };
}

export interface BeatSheetEntry { beat: string; atSec: number; tag: 'loop-open' | 'escalate' | 'partial-payoff' | 'payoff' | 'loop' }
export function beatSheet(
  structure: ScriptStructure,
  totalSec: number,
): BeatSheetEntry[] | null {
  // Batch 69: forged structure / corrupt total reads null
  // (explicit unmeasured), never a silent empty sheet.
  if (!Object.prototype.hasOwnProperty.call(SCRIPT_STRUCTURES, structure)
    || !finiteIn(totalSec, 0.1, 3600)) return null;
  const beats = SCRIPT_STRUCTURES[structure].beats;
  const tags: BeatSheetEntry['tag'][] = ['loop-open', 'partial-payoff', 'escalate', 'escalate', 'payoff', 'loop'];
  return beats.map((beat, i) => ({ beat, atSec: Math.round((totalSec * i) / beats.length * 10) / 10, tag: tags[i] ?? 'escalate' }));
}

/** Upgrade 1: checkable hook features only — no viral score. */
export function hookFeatureScore(hook: string, overlay?: string): { score: number; features: Record<string, boolean>; label: string } {
  if (typeof hook !== 'string' || !hook.trim() || creativeTextUnsafe(hook, 300)
    || (overlay !== undefined && (typeof overlay !== 'string' || creativeTextUnsafe(overlay, 300)))) {
    return {
      score: 0,
      features: { specific: false, audienceFilter: false, fairOpenLoop: false, twoTriggers: false, wordCountOk: false, layersDiffer: false },
      label: 'Checkable hook features — sensitive/guarantee hook withheld, not scored; not a viral/retention prediction',
    };
  }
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
  // Batch 106: snapshot candidates getter-safely — an unreadable
  // candidate is corrupt and filtered, never throws echoing;
  // an unreadable list picks nothing.
  const snapshot: { text: string; archetypeId: string }[] = [];
  if (Array.isArray(candidates)) {
    try {
      for (const raw of candidates) {
        if (!raw || typeof raw !== 'object') continue;
        try {
          snapshot.push({ text: raw.text, archetypeId: raw.archetypeId });
        } catch { /* unreadable candidate filtered */ }
      }
    } catch { return []; }
  }
  const safe = snapshot.filter((c) =>
    c && typeof c === 'object' && typeof c.text === 'string' && c.text.trim()
    && !creativeTextUnsafe(c.text, 300)
    && typeof c.archetypeId === 'string' && c.archetypeId.trim()
    && !creativeTextUnsafe(c.archetypeId, 80));
  const sorted = [...safe].sort((a, b) => hookFeatureScore(b.text).score - hookFeatureScore(a.text).score);
  const seen = new Set<string>(); const out: typeof sorted = [];
  for (const c of sorted) { if (!seen.has(c.archetypeId)) { seen.add(c.archetypeId); out.push(c); } if (out.length >= 3) break; }
  return out.map((c) => ({ ...c, note: 'A/B experiment draft — no winner claimed in advance; test on your account.' }));
}

/** Upgrade 5: explicit send/save reason from payoff, labelled hypothesis. */
export function sendTriggerLine(payoff: string, audience?: string): string {
  const safePayoff = cleanText(payoff, 300).trim();
  const who = cleanText(audience, 120).trim() || 'someone who needs this';
  const what = safePayoff ? safePayoff.replace(/\.$/, '').toLowerCase() : 'the payoff in this reel';
  return `Send this to ${who} — ${what}. (Hypothesis until your Insights confirm sends/reach.)`;
}

/** Upgrade 6: map real Insights shape → diagnosis. Real data only. */
export function diagnoseInsights(input: { skipRate3s?: number; retentionMidSag?: boolean; endRewatchTickUp?: boolean; sendsPerReach?: number }): string[] {
  const out: string[] = [];
  if (!input || typeof input !== 'object') return ['No diagnosis — paste skip rate, retention shape and sends/reach from Insights.'];
  try {
    input = {
      skipRate3s: input.skipRate3s,
      retentionMidSag: input.retentionMidSag,
      endRewatchTickUp: input.endRewatchTickUp,
      sendsPerReach: input.sendsPerReach,
    };
  } catch {
    return ['No diagnosis — paste skip rate, retention shape and sends/reach from Insights.'];
  }
  if (finiteIn(input.skipRate3s, 0, 1) && input.skipRate3s > 0.5) out.push('High 3s skip → hook problem: frame 1 / first sentence, not the body.');
  if (input.retentionMidSag) out.push('Mid-reel sag → structure problem: add re-hook / partial payoff earlier.');
  if (input.endRewatchTickUp) out.push('End tick-up → loop is working; keep this ending pattern.');
  if (finiteIn(input.sendsPerReach, 0, 1) && input.sendsPerReach < 0.005) out.push('Low sends/reach → payoff not send-worthy; sharpen send-trigger/audience filter.');
  if (!out.length) out.push('No diagnosis — paste skip rate, retention shape and sends/reach from Insights.');
  return out;
}

/** Upgrade 3+4: director timeline flags + lint additions. */
export function directorLint(hook: string, scenes: ScriptSceneLike[]): StructureNote[] {
  const notes: StructureNote[] = [];
  scenes = snapshotScenes(scenes);
  if (typeof hook !== 'string' || (hook.trim().length > 0 && creativeTextUnsafe(hook, 2000))) {
    notes.push({ kind: 'sensitive_or_guarantee_hook', note: 'Hook carries sensitive, guarantee or invisible text — withheld, not echoed.' });
  }
  hook = cleanText(hook, 2000);
  if (/you won'?t believe|shocking|mind-blowing|amazing secret/i.test(hook)) notes.push({ kind: 'vague_hook', note: 'Vague clickbait hook — name the specific missing thing (fair open loop).' });
  if (hook.trim().split(/\s+/).filter(Boolean).length > 14) notes.push({ kind: 'hook_long', note: 'Hook over 14 words — first sentence must complete by ~2.5s.' });
  let t = 0; let partialPayoff = false;
  for (const s of scenes) { t += finiteIn(s.durationSec, 0, 3600) ? s.durationSec : 0; if (t <= 5.5 && /\d|₹|%|proof|result|watch/i.test(`${cleanText(s.onScreenCaption)} ${cleanText(s.voiceoverLine)}`)) partialPayoff = true; }
  if (scenes.length >= 3 && !partialPayoff) notes.push({ kind: 'no_partial_payoff', note: 'No partial payoff/proof by ~5s — 3s hold may not convert to 7s hold.' });
  scenes.forEach((s, i) => { if (finiteIn(s.durationSec, 0, 3600) && s.durationSec > 4 && i > 0) notes.push({ kind: 'static_stretch', note: `Scene ${i + 1} static >4s — visual change clock: add overlay mutation/insert (fast formats).` }); });
  const all = scenes.map((s) => `${cleanText(s.onScreenCaption)} ${cleanText(s.voiceoverLine)}`).join(' ');
  if (!/\b(wow|surpris|mistake|cost|risk|save|send|free|wrong|never|first)\b/i.test(all)) notes.push({ kind: 'low_arousal', note: 'Low-arousal script — add stakes, surprise or practical usefulness (awe/anxiety-relief/surprise).' });
  scenes.forEach((s, i) => {
    const dur = finiteIn(s.durationSec, 0, 3600) ? s.durationSec : 0; const vw = cleanText(s.voiceoverLine).trim().split(/\s+/).filter(Boolean).length;
    if (dur > 0 && vw / dur > 2.9) notes.push({ kind: 'voice_rushed', note: `Scene ${i + 1}: voice ${vw} words in ${dur}s (${(vw / dur).toFixed(1)} wps) — over 2.5 wps comfort band; cut words or lengthen scene.` });
    const cw = cleanText(s.onScreenCaption).trim().split(/\s+/).filter(Boolean).length;
    if (cw > 11) notes.push({ kind: 'caption_long', note: `Scene ${i + 1}: caption ${cw} words — headline ≤11, shown in 1–4 word chunks.` });
    if (i > 0 && cleanText(s.visualIntent, 80) && cleanText(s.visualIntent, 80) === cleanText(scenes[i - 1].visualIntent, 80) && cleanText(s.visualDescription) === cleanText(scenes[i - 1].visualDescription) && cleanText(s.visualDescription)) notes.push({ kind: 'adjacent_same_visual', note: `Scenes ${i}–${i + 1}: same visual intent + description — adjacent scenes must change something visible.` });
  });
  const totalVoice = scenes.reduce((n, s) => n + cleanText(s.voiceoverLine).trim().split(/\s+/).filter(Boolean).length, 0);
  const totalSec = scenes.reduce((n, s) => n + (finiteIn(s.durationSec, 0, 3600) ? s.durationSec : 0), 0);
  const budget = spokenWordBudget(totalSec);
  if (budget && totalVoice > budget.max + 5) notes.push({ kind: 'word_budget_over', note: `Voiceover ${totalVoice} words vs budget max ${budget.max} for ${Math.round(totalSec)}s — script will not fit its cuts.` });
  return notes;
}

/* ---- Engine follow-ups (11 Dec 2026, round 2) ---- */

/** Pick structure from topic/format signals; deterministic, explainable. */
export function chooseScriptStructure(
  topic: string,
  format?: string,
): ScriptStructure | null {
  // An explicitly chosen format wins over topic signals: the rapid
  // numbered list is a format decision, not a topic guess.
  // Batch 69: garbage/sensitive/no-signal topics read null
  // (explicit no-signal) instead of defaulting to map; map needs
  // a real list/guide/places signal.
  if (format !== undefined && (typeof format !== 'string'
    || creativeTextUnsafe(format, 80))) return null;
  const safeFormat = cleanText(format, 80);
  if (/rapid|numbered list/i.test(safeFormat)) return 'rapid_list';
  if (typeof topic !== 'string' || !topic.trim()
    || creativeTextUnsafe(topic, 300)) return null;
  const t = `${topic} ${safeFormat}`.toLowerCase();
  if (/\b(test|try|challenge|transform|before|after|demo|build|experiment|will it)\b/.test(t)) return 'binary';
  if (/\b(mistakes?|wrong|fix|fixes|stop|errors?|avoid|tips?|how to|hack)\b/.test(t)) return 'mistake_fix';
  if (/\b(cost|rent|money|fee|debt|salary|price|save|invest|fitness|weight|business|sales)\b/.test(t)) return 'pas';
  if (/\b(map|guide|checklist|list|top|rank|ranking|steps|places|town|city|itinerary|versus|vs|either|story|tutorial|explainer|learn|education)\b/.test(t)) return 'map';
  return null;
}

/** Caption display chunks: 1–4 words, never a transcript dump. */
export function captionChunks(caption: string, maxWords = 4): string[] {
  const safe = cleanText(caption, 500);
  if (!safe.trim()) return [];
  // Bound the step: 0/negative/NaN previously looped forever.
  const step = typeof maxWords === 'number' && Number.isFinite(maxWords)
    ? Math.min(12, Math.max(1, Math.floor(maxWords))) : 4;
  const words = safe.trim().split(/\s+/).filter(Boolean);
  const out: string[] = [];
  for (let i = 0; i < words.length; i += step) out.push(words.slice(i, i + step).join(' '));
  return out;
}

export interface TimelineEntry extends DirectedScene {
  startSec: number; endSec: number; voiceWords: number; voiceWps: number;
  captionChunks: string[]; visualChangeDue: boolean;
}
/** Director timeline: timestamps + visual-change clock + pace per scene. */
export function directorTimeline(scenes: ScriptSceneLike[]): TimelineEntry[] {
  scenes = snapshotScenes(scenes);
  const plan = directEditPlan(scenes);
  let t = 0; let sinceChange = 0;
  return scenes.map((s, i) => {
    const dur = finiteIn(s.durationSec, 0, 3600) ? s.durationSec : 0;
    const changed = i === 0 || cleanText(s.visualIntent, 80) !== cleanText(scenes[i - 1].visualIntent, 80) || cleanText(s.visualDescription) !== cleanText(scenes[i - 1].visualDescription);
    sinceChange = changed ? 0 : sinceChange + dur;
    const vw = cleanText(s.voiceoverLine).trim().split(/\s+/).filter(Boolean).length;
    const entry: TimelineEntry = {
      ...plan[i], startSec: Math.round(t * 10) / 10, endSec: Math.round((t + dur) * 10) / 10,
      voiceWords: vw, voiceWps: dur > 0 ? Math.round((vw / dur) * 100) / 100 : 0,
      captionChunks: captionChunks(cleanText(s.onScreenCaption, 500)), visualChangeDue: sinceChange > 4,
    };
    t += dur; return entry;
  });
}

const REPAIRS: Record<string, string> = Object.freeze({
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
  sensitive_or_guarantee_hook: 'Remove sensitive/guarantee text from the hook; name the specific stake instead.',
  corrupt_duration: 'Fix scene durations to finite measured seconds before directing.',
});
/** Turn lint/structure notes into concrete rewrite directives for repair pass. */
export function scriptRepairDirectives(hook: string, scenes: ScriptSceneLike[]): string[] {
  const notes = [...analyseScriptStructure(hook, scenes).notes, ...directorLint(hook, scenes)];
  return [...new Set(notes.map((n) => REPAIRS[n.kind] ?? n.note))];
}
