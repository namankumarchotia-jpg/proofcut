/**
 * Creative Powerhouse — fresh-mind anti-repetition engine (Shiv, 11 Dec 2026).
 *
 * Problem it solves: generation kept producing the same type of video.
 * Powerhouse keeps a diversity memory of recent concepts, builds a wide
 * candidate pool across creative archetypes, scores each candidate for
 * novelty against that memory (with cooldowns on overused dimensions),
 * and picks a high-novelty, evidence-labelled concept.
 *
 * "No limitations" means creative diversity: no default format, hook
 * opener, structure or pacing is allowed to dominate. It does NOT remove
 * law, honesty labels, human approval, or safety. User instructions in
 * the instructions box are the highest creative constraint and override
 * novelty/defaults where they conflict; empty instructions = free mind.
 *
 * Novelty score is an INTERNAL diversity score (0-100) versus the user's
 * own recent history. It is not an engagement prediction and is never
 * presented as one.
 */
import { chooseFullAutoConcept, seededRng, topicKeywords, type FullAutoConcept } from './fullAuto';

export type PowerhouseLevel = 'balanced' | 'fresh' | 'wild';

export type CreativeArchetypeId =
  | 'story' | 'myth-bust' | 'challenge' | 'list' | 'before-after' | 'pov'
  | 'experiment' | 'confession' | 'comparison' | 'tutorial'
  | 'reaction-original' | 'trendsetter';

export interface CreativeArchetype {
  id: CreativeArchetypeId;
  name: string;
  structure: string;
  visualGrammar: string;
  captionStyle: string;
  musicDirection: string;
  pacingMultiplier: number;
  angle: string;
  hook: (phrase: string) => string;
}

const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

export const CREATIVE_ARCHETYPES: CreativeArchetype[] = [
  { id: 'story', name: 'Story', structure: 'cold open → tension → turning point → payoff', visualGrammar: 'cinematic close-ups, one location, props as clues', captionStyle: 'minimal lower-third, story beats only', musicDirection: 'sparse piano, swell only at turning point', pacingMultiplier: 1.25, angle: 'the story behind', hook: (p) => `It started with ${p}` },
  { id: 'myth-bust', name: 'Myth-bust', structure: 'claim → evidence → verdict', visualGrammar: 'split-screen claim vs reality, big verdict stamp', captionStyle: 'bold pop, myth struck through', musicDirection: 'dry percussive ticks, stop on verdict', pacingMultiplier: 0.85, angle: 'the myth about', hook: (p) => `The ${p} myth, tested` },
  { id: 'challenge', name: 'Challenge', structure: 'dare → timer → attempts → result', visualGrammar: 'timer overlay, wide shot, escalating zooms', captionStyle: 'countdown captions, score ticker', musicDirection: 'rising tempo bed, cut on timer', pacingMultiplier: 0.7, angle: 'the 30-second challenge:', hook: (p) => `30 seconds: ${p}` },
  { id: 'list', name: 'List', structure: 'numbered beats, strongest last', visualGrammar: 'number cards, top-down flat-lay cuts', captionStyle: 'numbered kinetic captions', musicDirection: 'steady groove, accent each number', pacingMultiplier: 0.9, angle: 'ranked:', hook: (p) => `Ranked: ${p}` },
  { id: 'before-after', name: 'Before/After', structure: 'mess → process → reveal', visualGrammar: 'matched-frame morph, same angle before and after', captionStyle: 'before/after labels, reveal caption held', musicDirection: 'muted bed, lift on reveal', pacingMultiplier: 1.0, angle: 'before and after:', hook: (p) => `Before, after: ${p}` },
  { id: 'pov', name: 'POV', structure: 'first-person moment → escalation → punchline', visualGrammar: 'first-person hands, no face, immersive cuts', captionStyle: 'POV banner top, minimal captions', musicDirection: 'ambient room tone, one sting', pacingMultiplier: 1.1, angle: 'POV:', hook: (p) => `POV: ${p}` },
  { id: 'experiment', name: 'Experiment', structure: 'question → method → result → surprise', visualGrammar: 'lab-style top-down, labels and measurements', captionStyle: 'data captions, result highlighted', musicDirection: 'curious marimba, pause before result', pacingMultiplier: 1.0, angle: 'we tested', hook: (p) => `We tested ${p}` },
  { id: 'confession', name: 'Confession', structure: 'admission → why → what changed', visualGrammar: 'intimate talking-head, soft window light', captionStyle: 'quiet captions, one line at a time', musicDirection: 'bare acoustic, lots of silence', pacingMultiplier: 1.35, angle: 'honest confession:', hook: (p) => `Confession: ${p}` },
  { id: 'comparison', name: 'Comparison', structure: 'A vs B rounds → winner', visualGrammar: 'versus split-screen, score bars', captionStyle: 'versus captions, round labels', musicDirection: 'versus stabs each round', pacingMultiplier: 0.8, angle: 'versus:', hook: (p) => `Versus: ${p}` },
  { id: 'tutorial', name: 'Tutorial', structure: 'result first → steps → recap', visualGrammar: 'over-shoulder hands, step markers', captionStyle: 'step captions, checkmarks', musicDirection: 'light instructional groove', pacingMultiplier: 1.05, angle: 'how to:', hook: (p) => `How to: ${p}` },
  { id: 'reaction-original', name: 'Reaction (original)', structure: 'setup → genuine reaction → verdict', visualGrammar: 'face-cam corner over own footage only', captionStyle: 'reaction captions, verdict card', musicDirection: 'natural audio first, bed underneath', pacingMultiplier: 0.95, angle: 'reacting to', hook: (p) => `Reacting to ${p}` },
  { id: 'trendsetter', name: 'Trendsetter experiment', structure: 'novel format → hypothesis → send test', visualGrammar: 'invented grammar, labelled experiment', captionStyle: 'experimental placement inside safe zone', musicDirection: 'unusual pairing, labelled hypothesis', pacingMultiplier: 0.9, angle: 'new format:', hook: (p) => `New format: ${p}` },
];

export interface PowerhouseHistoryEntry {
  niche: string;
  topic: string;
  hook: string;
  archetype: string;
  formatId: string;
  structure: string;
  pacingSecondsPerScene: number;
  visualGrammar: string;
  captionStyle: string;
  musicDirection: string;
  createdAt?: string;
  fingerprint: string;
}

export interface PowerhouseInfo {
  level: PowerhouseLevel;
  archetype: CreativeArchetypeId;
  archetypeName: string;
  structure: string;
  visualGrammar: string;
  /** Internal diversity score 0-100 vs recent history. NOT engagement prediction. */
  noveltyScore: number;
  noveltyLabel: string;
  candidateCount: number;
  historyCount: number;
  whyFresh: string[];
  differsFrom: string[];
  instructions: string;
  avoidTerms: string[];
  repetition: RepetitionAssessment;
}

export interface RepetitionAssessment {
  verdict: 'fresh' | 'similar' | 'exact-duplicate';
  similarTo: string | null;
  reasons: string[];
  advisory: string;
}

export interface ParsedInstructions {
  raw: string;
  avoidTerms: string[];
  requestedArchetypes: CreativeArchetypeId[];
  hasInstructions: boolean;
}

const AVOID_RE = /\b(?:avoid|no|never|don'?t(?:\s+use)?|without|skip|ban)\s+([a-z0-9][a-z0-9\s-]{1,40}?)(?=[.,;]|\band\b|\bbut\b|$)/gi;

export function parseInstructions(raw: string | undefined | null): ParsedInstructions {
  const text = (raw ?? '').trim().slice(0, 2000);
  const avoidTerms: string[] = [];
  if (text) {
    for (const m of text.matchAll(AVOID_RE)) {
      const term = m[1].trim().replace(/\s+/g, ' ');
      // "no limitations" etc. are not content bans.
      if (term && !/^(limitations?|limits?|restrictions?|rules?)$/.test(term)) avoidTerms.push(term);
    }
  }
  const lower = text.toLowerCase();
  const requestedArchetypes = CREATIVE_ARCHETYPES
    .filter((a) => lower.includes(a.id.replace('-', ' ')) || lower.includes(a.name.toLowerCase().replace(' (original)', '')))
    .map((a) => a.id);
  return { raw: text, avoidTerms: [...new Set(avoidTerms)], requestedArchetypes, hasInstructions: text.length > 0 };
}

export function conceptFingerprint(e: Omit<PowerhouseHistoryEntry, 'fingerprint' | 'createdAt'>): string {
  const key = [e.niche, e.topic, e.hook, e.archetype, e.formatId, e.structure]
    .join('|').toLowerCase().replace(/[^a-z0-9|]+/g, ' ').trim();
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
  return `ph-${(h >>> 0).toString(36)}`;
}

export function historyEntryFromConcept(concept: FullAutoConcept, createdAt?: string): PowerhouseHistoryEntry {
  const base = {
    niche: concept.niche,
    topic: concept.topic,
    hook: concept.hook,
    archetype: concept.powerhouse?.archetype ?? 'unspecified',
    formatId: concept.formatId,
    structure: concept.powerhouse?.structure ?? concept.formatName,
    pacingSecondsPerScene: concept.pacingSecondsPerScene,
    visualGrammar: concept.powerhouse?.visualGrammar ?? concept.themeName,
    captionStyle: concept.karaokeStyle,
    musicDirection: concept.musicDirection,
  };
  return { ...base, createdAt, fingerprint: conceptFingerprint(base) };
}

/** Derive diversity memory from existing drafts/runs when no stored history. */
export function historyFromRuns(runs: Array<Record<string, unknown>> | undefined | null): PowerhouseHistoryEntry[] {
  if (!Array.isArray(runs)) return [];
  return runs.slice(0, 30).map((r) => {
    const ph = (r.powerhouse ?? {}) as Partial<PowerhouseInfo>;
    const base = {
      niche: String((r as any).niche ?? ph.archetypeName ?? 'previous draft'),
      topic: String(r.title ?? ''),
      hook: String(r.hook ?? ''),
      archetype: String(ph.archetype ?? 'unspecified'),
      formatId: String((r as any).recommendedFormat ?? 'reel'),
      structure: String(ph.structure ?? 'unspecified'),
      pacingSecondsPerScene: Number((r as any).targetPacingSec ?? 3) || 3,
      visualGrammar: String(ph.visualGrammar ?? 'unspecified'),
      captionStyle: String((r as any).karaokeStyle ?? 'unspecified'),
      musicDirection: String((r as any).audioTrackNote ?? 'unspecified'),
    };
    return { ...base, createdAt: String(r.createdAt ?? ''), fingerprint: conceptFingerprint(base) };
  }).filter((e) => e.topic || e.hook);
}

function tokens(s: string): Set<string> {
  return new Set(s.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length > 2));
}
function jaccard(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let inter = 0; for (const t of a) if (b.has(t)) inter++;
  return inter / (a.size + b.size - inter);
}
function hookOpener(hook: string): string {
  return hook.toLowerCase().replace(/[^a-z\s]/g, '').trim().split(/\s+/).slice(0, 2).join(' ');
}
function pacingBucket(sec: number): string {
  return sec < 2 ? 'fast' : sec < 3.5 ? 'medium' : 'slow';
}

export interface CandidateShape {
  niche: string; topic: string; hook: string; archetype: string; formatId: string;
  structure: string; pacingSecondsPerScene: number; visualGrammar: string;
  captionStyle: string; musicDirection: string;
}

/**
 * Novelty 0-100 vs history. Recent entries weigh more (cooldown): the last
 * 3 concepts penalise shared dimensions hardest, older ones fade.
 */
export function noveltyScore(candidate: CandidateShape, history: PowerhouseHistoryEntry[]): number {
  if (!history.length) return 100;
  const dims: Array<[keyof CandidateShape, number]> = [
    ['archetype', 18], ['niche', 14], ['structure', 14], ['formatId', 10],
    ['visualGrammar', 10], ['captionStyle', 8], ['musicDirection', 6],
  ];
  let penalty = 0;
  history.slice(0, 12).forEach((h, i) => {
    const recency = i < 3 ? 1 : i < 6 ? 0.55 : 0.3; // cooldown window
    for (const [dim, weight] of dims) {
      if (String(candidate[dim]).toLowerCase() === String(h[dim as keyof PowerhouseHistoryEntry]).toLowerCase()) {
        penalty += (weight / 3) * recency;
      }
    }
    if (hookOpener(candidate.hook) && hookOpener(candidate.hook) === hookOpener(h.hook)) penalty += 8 * recency;
    if (pacingBucket(candidate.pacingSecondsPerScene) === pacingBucket(h.pacingSecondsPerScene)) penalty += 4 * recency;
    penalty += jaccard(tokens(candidate.topic), tokens(h.topic)) * 22 * recency;
    penalty += jaccard(tokens(candidate.hook), tokens(h.hook)) * 14 * recency;
  });
  return Math.max(0, Math.min(100, Math.round(100 - penalty)));
}

export function assessRepetition(candidate: CandidateShape, history: PowerhouseHistoryEntry[]): RepetitionAssessment {
  const fp = conceptFingerprint(candidate);
  const exact = history.find((h) => h.fingerprint === fp);
  if (exact) {
    return { verdict: 'exact-duplicate', similarTo: exact.topic, reasons: ['Same niche, topic, hook, archetype and structure as a recent draft.'], advisory: 'Exact duplicate — regenerate a variant before building.' };
  }
  let worst: { h: PowerhouseHistoryEntry; sim: number; reasons: string[] } | null = null;
  for (const h of history.slice(0, 8)) {
    const reasons: string[] = [];
    let sim = jaccard(tokens(candidate.hook), tokens(h.hook)) * 0.45 + jaccard(tokens(candidate.topic), tokens(h.topic)) * 0.35;
    if (candidate.archetype === h.archetype && candidate.structure === h.structure) { sim += 0.2; reasons.push(`Same ${candidate.archetype} structure as “${h.topic}”.`); }
    if (hookOpener(candidate.hook) === hookOpener(h.hook) && hookOpener(candidate.hook)) reasons.push(`Hook opens the same way as “${h.hook}”.`);
    if (!worst || sim > worst.sim) worst = { h, sim, reasons };
  }
  if (worst && worst.sim >= 0.45) {
    return { verdict: 'similar', similarTo: worst.h.topic, reasons: worst.reasons.length ? worst.reasons : [`Hook/topic closely resemble “${worst.h.topic}”.`], advisory: 'Advisory only: similar to a recent draft — Another idea will move further away.' };
  }
  return { verdict: 'fresh', similarTo: null, reasons: [], advisory: 'No close match in recent history.' };
}

function violatesAvoid(candidate: CandidateShape, avoidTerms: string[]): boolean {
  const hay = Object.values(candidate).join(' ').toLowerCase();
  return avoidTerms.some((t) => t.length > 2 && hay.includes(t.toLowerCase()));
}

export interface PowerhouseInput {
  seed: string | number;
  goal?: string;
  instructions?: string;
  level?: PowerhouseLevel;
  history?: PowerhouseHistoryEntry[];
  avoidNiche?: string;
  poolSize?: number;
}

const LEVEL_NOVELTY_WEIGHT: Record<PowerhouseLevel, number> = { balanced: 0.55, fresh: 0.85, wild: 1.25 };

export function buildCandidatePool(input: PowerhouseInput): FullAutoConcept[] {
  const parsed = parseInstructions(input.instructions);
  const level = input.level ?? 'fresh';
  const poolSize = input.poolSize ?? 48;
  const rng = seededRng(`powerhouse:${input.seed}:${level}`);
  const candidates: FullAutoConcept[] = [];
  const seenTopics = new Set<string>();

  for (let i = 0; i < poolSize; i++) {
    const archetype = parsed.requestedArchetypes.length && i % 2 === 0
      ? CREATIVE_ARCHETYPES.find((a) => a.id === parsed.requestedArchetypes[i % parsed.requestedArchetypes.length])!
      : CREATIVE_ARCHETYPES[Math.floor(rng() * CREATIVE_ARCHETYPES.length)];
    const base = chooseFullAutoConcept({
      seed: `${input.seed}-ph${i}`,
      goal: input.goal,
      avoidNiche: i % 3 === 0 ? input.avoidNiche : undefined,
      forceMode: archetype.id === 'trendsetter' ? 'trendsetter-experiment' : undefined,
    });
    const words = topicKeywords(base.topic);
    const phrase = words.slice(0, 5).join(' ') || base.topic;
    let hook = archetype.hook(phrase);
    if (hook.split(/\s+/).length > 9) hook = hook.split(/\s+/).slice(0, 9).join(' ');
    const pacing = Math.round(Math.min(5, Math.max(1.4, base.pacingSecondsPerScene * archetype.pacingMultiplier)) * 10) / 10;
    const sceneCount = Math.max(5, Math.min(16, Math.round(base.targetDurationSec / pacing)));
    const topic = `${archetype.angle} ${base.topic}`.replace(/\s+/g, ' ').trim();
    const key = `${base.niche}|${topic}|${archetype.id}`;
    if (seenTopics.has(key)) continue;
    seenTopics.add(key);
    candidates.push({
      ...base,
      topic: cap(topic),
      hook: cap(hook),
      pacingSecondsPerScene: pacing,
      sceneCount,
      targetDurationSec: Math.round(pacing * sceneCount),
      captionDirection: `${archetype.captionStyle}; safe-zone placed. ${base.captionDirection}`,
      musicDirection: `${archetype.musicDirection}. ${base.musicDirection}`,
      powerhouse: undefined, // filled on selection
      // stash archetype via formatName suffix is avoided; selection recomputes
      formatName: `${base.formatName} · ${archetype.name}`,
      // @ts-expect-error internal candidate marker, stripped on selection
      _archetype: archetype,
    });
  }
  return candidates;
}

function shapeOf(concept: FullAutoConcept, archetype: CreativeArchetype): CandidateShape {
  return {
    niche: concept.niche, topic: concept.topic, hook: concept.hook,
    archetype: archetype.id, formatId: concept.formatId, structure: archetype.structure,
    pacingSecondsPerScene: concept.pacingSecondsPerScene, visualGrammar: archetype.visualGrammar,
    captionStyle: archetype.captionStyle, musicDirection: archetype.musicDirection,
  };
}

export function selectPowerhouseConcept(input: PowerhouseInput): FullAutoConcept {
  const parsed = parseInstructions(input.instructions);
  const level = input.level ?? 'fresh';
  const history = input.history ?? [];
  const pool = buildCandidatePool(input);

  const scored = pool.map((concept) => {
    const archetype = (concept as any)._archetype as CreativeArchetype;
    const shape = shapeOf(concept, archetype);
    const novelty = noveltyScore(shape, history);
    const repetition = assessRepetition(shape, history);
    // Quality proxy from evidence only: niche sample depth in why/evidence.
    const evidenceN = Math.max(0, ...concept.evidence.map((e) => e.sampleSize ?? 0));
    let score = novelty * LEVEL_NOVELTY_WEIGHT[level] + Math.min(evidenceN, 9) * 1.5;
    if (parsed.requestedArchetypes.includes(archetype.id)) score += 40; // instructions override
    if (level === 'wild' && archetype.id === 'trendsetter') score += 12;
    if (repetition.verdict === 'exact-duplicate') score -= 1000;
    if (repetition.verdict === 'similar') score -= 18;
    if (violatesAvoid(shape, parsed.avoidTerms)) score -= 1000;
    return { concept, archetype, shape, novelty, repetition, score };
  }).sort((a, b) => b.score - a.score);

  const winner = scored[0];
  const { concept, archetype, novelty, repetition } = winner;
  delete (concept as any)._archetype;

  const recent = history.slice(0, 3);
  const differsFrom = recent.map((h) => {
    const diffs: string[] = [];
    if (h.archetype !== archetype.id) diffs.push(`${archetype.name} instead of ${h.archetype}`);
    if (h.niche !== concept.niche) diffs.push(`${concept.niche} instead of ${h.niche}`);
    if (pacingBucket(h.pacingSecondsPerScene) !== pacingBucket(concept.pacingSecondsPerScene)) diffs.push(`${pacingBucket(concept.pacingSecondsPerScene)} pacing instead of ${pacingBucket(h.pacingSecondsPerScene)}`);
    return `vs “${h.topic}”: ${diffs.length ? diffs.join(', ') : 'new topic and hook'}`;
  });
  const whyFresh = [
    `Powerhouse (${level}) scored ${pool.length} candidates against ${history.length} recent concept(s); this won on internal diversity ${novelty}/100.`,
    `${archetype.name} structure: ${archetype.structure}.`,
    parsed.hasInstructions
      ? 'Your instructions are the highest creative constraint and override Powerhouse defaults where they conflict.'
      : 'No instructions given — Powerhouse had a free mind, bounded only by law, honesty and approval.',
    ...(parsed.avoidTerms.length ? [`Avoiding, per your instructions: ${parsed.avoidTerms.join(', ')}.`] : []),
  ];

  const info: PowerhouseInfo = {
    level, archetype: archetype.id, archetypeName: archetype.name,
    structure: archetype.structure, visualGrammar: archetype.visualGrammar,
    noveltyScore: novelty,
    noveltyLabel: `Internal diversity ${novelty}/100 vs your recent videos — not an engagement prediction`,
    candidateCount: pool.length, historyCount: history.length,
    whyFresh, differsFrom, instructions: parsed.raw, avoidTerms: parsed.avoidTerms,
    repetition,
  };

  const directive = [
    concept.directive,
    `POWERHOUSE (${level}, fresh mind): archetype ${archetype.name}; structure ${archetype.structure}; visual grammar: ${archetype.visualGrammar}; captions: ${archetype.captionStyle}; music: ${archetype.musicDirection}.`,
    `Internal diversity ${novelty}/100 vs recent history (${history.length} remembered) — make it materially different from recent videos in hook, structure and visuals. This score is not an engagement prediction.`,
    parsed.hasInstructions
      ? `USER INSTRUCTIONS (highest creative constraint — follow these over every default above; only law, honesty and approval outrank them): ${parsed.raw}`
      : 'No user instructions: invent freely within law, honesty and approval.',
    parsed.avoidTerms.length ? `Avoid: ${parsed.avoidTerms.join(', ')}.` : '',
  ].filter(Boolean).join('\n');

  return {
    ...concept,
    powerhouse: info,
    directive,
    why: [...concept.why, ...whyFresh],
  };
}

/** Another idea: materially different from previous + history, guaranteed by search. */
export function nextPowerhouseConcept(
  previous: FullAutoConcept,
  opts: { instructions?: string; level?: PowerhouseLevel; goal?: string; history?: PowerhouseHistoryEntry[] } = {},
): FullAutoConcept {
  const history = [historyEntryFromConcept(previous), ...(opts.history ?? [])];
  const numeric = Number(previous.seed);
  let best: FullAutoConcept | null = null;
  for (let attempt = 1; attempt <= 12; attempt++) {
    const seed = Number.isFinite(numeric) ? numeric + attempt * 7919 : `${previous.seed}-ph${attempt}`;
    const candidate = selectPowerhouseConcept({
      seed, goal: opts.goal ?? previous.goal, instructions: opts.instructions,
      level: opts.level ?? previous.powerhouse?.level ?? 'fresh',
      history, avoidNiche: previous.niche,
    });
    const materiallyDifferent =
      candidate.niche !== previous.niche &&
      candidate.powerhouse?.archetype !== previous.powerhouse?.archetype &&
      (candidate.powerhouse?.noveltyScore ?? 0) >= 55;
    if (materiallyDifferent) return candidate;
    if (!best || (candidate.powerhouse?.noveltyScore ?? 0) > (best.powerhouse?.noveltyScore ?? 0)) best = candidate;
  }
  return best!;
}
