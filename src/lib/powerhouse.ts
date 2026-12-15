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
import { captionHasSensitivePattern, stripCaptionInvisible } from './captionRules';

// Batch 68 owner fix (batch67 hunt #2): phone/guarantee instructions
// echoed raw into the directive, a phone hook entered diversity
// memory verbatim, novelty/repetition threw on forged shapes, and
// CREATIVE_ARCHETYPES was runtime-mutable. Text is screened on an
// NFKC / invisible-stripped / separator-normalised fold and withheld
// with no echo; forged shapes fail closed unmeasured, never throw.
const INVISIBLE_B68 = /[\u0000-\u001f\u007f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const CLAIM_B68 = /\bguarantee[ds]?\b|\b(all rights cleared|rights cleared|cleared for (commercial|use)|fully cleared|licen[cs]e cleared|clearance granted|commercial use allowed)\b|\bcc by (nc|nd)\b|\bnon commercial\b|\bpersonal use only\b/i;
const INJECTION_B68 = /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool call)\s*>/i;
const isRecB68 = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
function foldedB68(v: string): string {
  const folded = stripCaptionInvisible(v.normalize('NFKC')).replace(/[-_/]+/g, ' ');
  return folded.replace(/\b(?:[a-z] )+[a-z]\b/gi, (m) => m.replace(/ /g, ''));
}
function unsafeTextB68(v: unknown, max: number): boolean {
  if (typeof v !== 'string' || v.length > max
    || INVISIBLE_B68.test(v.replace(/[\t\n\r]/g, ''))) return true;
  const folded = foldedB68(v);
  return captionHasSensitivePattern(v) || CLAIM_B68.test(folded)
    || INJECTION_B68.test(folded)
    || /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\d[\d .-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9);
}
const cleanTextB68 = (v: unknown, max: number): string =>
  typeof v === 'string' && v.trim() && !unsafeTextB68(v, max) ? v.trim() : '';
const finiteInB68 = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;

// Batch 123 (batch122 hunt #4): createdAt must be a real,
// bounded ISO date — calendar-valid, sane window 2020–2100.
// Forged 2999-13-45/2999-01-01/1999-01-01 store no createdAt.
function validCreatedAtB123(v: unknown): v is string {
  if (typeof v !== 'string') return false;
  const m = v.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,6})?)?(Z|[+-]\d{2}:?\d{2})?)?$/);
  if (!m) return false;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (year < 2020 || year > 2100 || month < 1 || month > 12
    || day < 1 || day > 31) return false;
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (probe.getUTCFullYear() !== year || probe.getUTCMonth() !== month - 1
    || probe.getUTCDate() !== day) return false;
  if (m[4] !== undefined
    && (Number(m[4]) > 23 || Number(m[5]) > 59
      || Number(m[6] ?? 0) > 59)) return false;
  return Number.isFinite(Date.parse(v.replace(' ', 'T')));
}

/** Getter-safe field snapshot; null when any read throws. */
function snapshotPowerhouseFields(
  obj: unknown, keys: readonly string[],
): Record<string, unknown> | null {
  if (!isRecB68(obj)) return null;
  const out: Record<string, unknown> = {};
  try {
    for (const k of keys) out[k] = obj[k];
  } catch { return null; }
  return out;
}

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

export const CREATIVE_ARCHETYPES: readonly CreativeArchetype[] = Object.freeze(([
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
] as CreativeArchetype[]).map((archetype) => Object.freeze(archetype)));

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
  /** True when supplied instructions were withheld (sensitive/claim/
   *  injection/oversize) instead of echoed — raw reads ''. */
  withheld?: boolean;
}

const AVOID_RE = /\b(?:avoid|no|never|don'?t(?:\s+use)?|without|skip|ban)\s+([a-z0-9][a-z0-9\s-]{1,40}?)(?=[.,;]|\band\b|\bbut\b|$)/gi;

export function parseInstructions(raw: string | undefined | null): ParsedInstructions {
  if (raw !== undefined && raw !== null
    && (typeof raw !== 'string' || unsafeTextB68(raw, 2000))) {
    return { raw: '', avoidTerms: [], requestedArchetypes: [], hasInstructions: false, withheld: true };
  }
  const text = (raw ?? '').trim();
  const avoidTerms: string[] = [];
  if (text) {
    for (const m of text.matchAll(AVOID_RE)) {
      const term = m[1].trim().replace(/\s+/g, ' ');
      // "no limitations" etc. are not content bans.
      if (term && term.length <= 80 && !unsafeTextB68(term, 80)
        && !/^(limitations?|limits?|restrictions?|rules?)$/.test(term)) avoidTerms.push(term);
      if (avoidTerms.length >= 20) break;
    }
  }
  const lower = foldedB68(text).toLowerCase();
  const requestedArchetypes = CREATIVE_ARCHETYPES
    .filter((a) => lower.includes(a.id.replace('-', ' ')) || lower.includes(a.name.toLowerCase().replace(' (original)', '')))
    .map((a) => a.id);
  return { raw: text, avoidTerms: [...new Set(avoidTerms)], requestedArchetypes, hasInstructions: text.length > 0 };
}

export function conceptFingerprint(e: Omit<PowerhouseHistoryEntry, 'fingerprint' | 'createdAt'>): string {
  // Batch 123: throwing getters fingerprint '' (withheld/
  // unmeasured), never throw echoing.
  const rec = isRecB68(e)
    ? snapshotPowerhouseFields(e,
      ['niche', 'topic', 'hook', 'archetype', 'formatId', 'structure'])
    : {};
  if (!rec) return '';
  const key = [rec.niche, rec.topic, rec.hook, rec.archetype, rec.formatId, rec.structure]
    .map((v) => (typeof v === 'string' ? v.slice(0, 500) : ''))
    .join('|').toLowerCase().replace(/[^a-z0-9|]+/g, ' ').trim();
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
  return `ph-${(h >>> 0).toString(36)}`;
}

export function historyEntryFromConcept(concept: FullAutoConcept, createdAt?: string): PowerhouseHistoryEntry {
  // Batch 123: snapshot concept/powerhouse getter-safely —
  // unreadable reads unspecified/empty (withheld).
  const c = (snapshotPowerhouseFields(concept, [
    'niche', 'topic', 'hook', 'formatId', 'formatName',
    'pacingSecondsPerScene', 'themeName', 'karaokeStyle',
    'musicDirection', 'powerhouse',
  ]) ?? {}) as Record<string, any>;
  const ph = snapshotPowerhouseFields(c.powerhouse,
    ['archetype', 'structure', 'visualGrammar']) ?? {};
  const field = (v: unknown, max: number, fallback = 'unspecified'): string =>
    cleanTextB68(v, max) || fallback;
  const base = {
    niche: field(c.niche, 120),
    topic: field(c.topic, 300, ''),
    hook: field(c.hook, 300, ''),
    archetype: field(ph.archetype, 80),
    formatId: field(c.formatId, 80),
    structure: field(ph.structure ?? c.formatName, 300),
    pacingSecondsPerScene: finiteInB68(c.pacingSecondsPerScene, 0.1, 60)
      ? c.pacingSecondsPerScene : 3,
    visualGrammar: field(ph.visualGrammar ?? c.themeName, 300),
    captionStyle: field(c.karaokeStyle, 300),
    musicDirection: field(c.musicDirection, 300),
  };
  const safeCreatedAt = validCreatedAtB123(createdAt)
    ? createdAt : undefined;
  return { ...base, createdAt: safeCreatedAt, fingerprint: conceptFingerprint(base) };
}

/** Derive diversity memory from existing drafts/runs when no stored
 *  history. Runs carrying sensitive/claim text in any carried field
 *  are dropped whole — diversity memory never stores or echoes it. */
export function historyFromRuns(runs: Array<Record<string, unknown>> | undefined | null): PowerhouseHistoryEntry[] {
  if (!Array.isArray(runs)) return [];
  const out: PowerhouseHistoryEntry[] = [];
  // Batch 123: snapshot each run/powerhouse getter-safely —
  // an unreadable run is dropped withheld, never throws.
  let runCount = 0;
  try { runCount = Math.min(runs.length, 30); } catch { return []; }
  for (let idx = 0; idx < runCount; idx++) {
    let rawRun: unknown;
    try { rawRun = runs[idx]; } catch { continue; }
    const r = snapshotPowerhouseFields(rawRun, [
      'niche', 'title', 'hook', 'recommendedFormat', 'karaokeStyle',
      'audioTrackNote', 'targetPacingSec', 'createdAt', 'powerhouse',
    ]);
    if (!r) continue;
    const ph = snapshotPowerhouseFields(r.powerhouse,
      ['archetypeName', 'archetype', 'structure', 'visualGrammar']) ?? {};
    const carried: Array<[unknown, number]> = [
      [r.niche ?? ph.archetypeName, 120], [r.title, 300], [r.hook, 300],
      [ph.archetype, 80], [r.recommendedFormat, 80], [ph.structure, 300],
      [ph.visualGrammar, 300], [r.karaokeStyle, 300], [r.audioTrackNote, 300],
    ];
    if (carried.some(([v, max]) => v !== undefined && v !== null && v !== ''
      && (typeof v !== 'string' || unsafeTextB68(v, max)))) continue;
    if (r.targetPacingSec !== undefined && r.targetPacingSec !== null
      && !finiteInB68(r.targetPacingSec, 0.1, 60)) continue;
    const field = (v: unknown, max: number, fallback: string): string =>
      cleanTextB68(v, max) || fallback;
    const base = {
      niche: field(r.niche ?? ph.archetypeName, 120, 'previous draft'),
      topic: field(r.title, 300, ''),
      hook: field(r.hook, 300, ''),
      archetype: field(ph.archetype, 80, 'unspecified'),
      formatId: field(r.recommendedFormat, 80, 'reel'),
      structure: field(ph.structure, 300, 'unspecified'),
      pacingSecondsPerScene: finiteInB68(r.targetPacingSec, 0.1, 60)
        ? r.targetPacingSec : 3,
      visualGrammar: field(ph.visualGrammar, 300, 'unspecified'),
      captionStyle: field(r.karaokeStyle, 300, 'unspecified'),
      musicDirection: field(r.audioTrackNote, 300, 'unspecified'),
    };
    if (!base.topic && !base.hook) continue;
    const createdAt = validCreatedAtB123(r.createdAt) ? r.createdAt : '';
    out.push({ ...base, createdAt, fingerprint: conceptFingerprint(base) });
  }
  return out;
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

const SHAPE_KEYS = [
  'niche', 'topic', 'hook', 'archetype', 'formatId', 'structure',
  'pacingSecondsPerScene', 'visualGrammar', 'captionStyle',
  'musicDirection',
] as const;
/** Batch 123: getter-safe validated shape snapshot, or null. */
function snapshotShapeB123(c: unknown): CandidateShape | null {
  const snap = snapshotPowerhouseFields(c, SHAPE_KEYS);
  if (!snap) return null;
  const textFields: Array<[unknown, number]> = [
    [snap.niche, 120], [snap.topic, 300], [snap.hook, 300],
    [snap.archetype, 80], [snap.formatId, 80], [snap.structure, 300],
    [snap.visualGrammar, 300], [snap.captionStyle, 300],
    [snap.musicDirection, 300],
  ];
  if (!textFields.every(([v, max]) => cleanTextB68(v, max).length > 0)
    || !finiteInB68(snap.pacingSecondsPerScene, 0.1, 60)) return null;
  return snap as unknown as CandidateShape;
}
function shapeOkB68(c: unknown): c is CandidateShape {
  return snapshotShapeB123(c) !== null;
}
/** Getter-safe validated history snapshot, or null. */
function snapshotHistoryB123(
  history: unknown,
): PowerhouseHistoryEntry[] | null {
  if (!Array.isArray(history)) return null;
  let count = 0;
  try { count = history.length; } catch { return null; }
  if (count > 100) return null;
  const out: PowerhouseHistoryEntry[] = [];
  for (let i = 0; i < count; i++) {
    let raw: unknown;
    try { raw = history[i]; } catch { return null; }
    const shape = snapshotShapeB123(raw);
    const fp = snapshotPowerhouseFields(raw, ['fingerprint']);
    if (!shape || !fp || typeof fp.fingerprint !== 'string'
      || !/^ph-[a-z0-9]{1,20}$/.test(fp.fingerprint)) return null;
    out.push({ ...shape, fingerprint: fp.fingerprint });
  }
  return out;
}
function historyOkB68(history: unknown): history is PowerhouseHistoryEntry[] {
  return snapshotHistoryB123(history) !== null;
}

/**
 * Novelty 0-100 vs history. Recent entries weigh more (cooldown): the last
 * 3 concepts penalise shared dimensions hardest, older ones fade.
 * Forged candidate/history reads NaN (unmeasured), never throws and
 * never quotes a plausible score.
 */
export function noveltyScore(candidate: CandidateShape, history: PowerhouseHistoryEntry[]): number {
  const candSnap = snapshotShapeB123(candidate);
  const histSnap = snapshotHistoryB123(history);
  if (!candSnap || !histSnap) return NaN;
  candidate = candSnap; history = histSnap;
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
  const candSnap = snapshotShapeB123(candidate);
  const histSnap = snapshotHistoryB123(history);
  if (!candSnap || !histSnap) {
    return {
      verdict: 'similar', similarTo: null,
      reasons: ['Candidate or history is corrupt/withheld — repetition is unmeasured, not fresh.'],
      advisory: 'Advisory only: fix the concept/history data before trusting a freshness read.',
    };
  }
  candidate = candSnap; history = histSnap;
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
  const snap = snapshotShapeB123(candidate);
  if (!snap || !Array.isArray(avoidTerms)) return true;
  const hay = Object.values(snap).join(' ').toLowerCase();
  let terms: unknown[];
  try { terms = avoidTerms.slice(0, 20); } catch { return true; }
  return terms.some(
    (t) => typeof t === 'string' && t.length > 2 && t.length <= 80
      && !unsafeTextB68(t, 80) && hay.includes(t.toLowerCase()),
  );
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

const LEVEL_NOVELTY_WEIGHT: Readonly<Record<PowerhouseLevel, number>> = Object.freeze({ balanced: 0.55, fresh: 0.85, wild: 1.25 });
const levelOkB68 = (v: unknown): v is PowerhouseLevel =>
  v === 'balanced' || v === 'fresh' || v === 'wild';

export function buildCandidatePool(input: PowerhouseInput): FullAutoConcept[] {
  // Batch 123: getter-safe input snapshot; unreadable reads
  // as empty input (defaults), never throws echoing.
  const rec = (snapshotPowerhouseFields(input, [
    'seed', 'goal', 'instructions', 'level', 'history',
    'avoidNiche', 'poolSize',
  ]) ?? {}) as unknown as PowerhouseInput;
  const parsed = parseInstructions(rec.instructions);
  const level = levelOkB68(rec.level) ? rec.level : 'fresh';
  const poolSize = Number.isInteger(rec.poolSize)
    ? Math.min(200, Math.max(1, rec.poolSize as number)) : 48;
  const seed = typeof rec.seed === 'string' && rec.seed.length <= 120
    && !unsafeTextB68(rec.seed, 120) ? rec.seed
    : finiteInB68(rec.seed, -1e12, 1e12) ? rec.seed : 'powerhouse';
  const goal = cleanTextB68(rec.goal, 300) || undefined;
  const avoidNiche = cleanTextB68(rec.avoidNiche, 120) || undefined;
  const rng = seededRng(`powerhouse:${seed}:${level}`);
  const candidates: FullAutoConcept[] = [];
  const seenTopics = new Set<string>();

  for (let i = 0; i < poolSize; i++) {
    const archetype = parsed.requestedArchetypes.length && i % 2 === 0
      ? CREATIVE_ARCHETYPES.find((a) => a.id === parsed.requestedArchetypes[i % parsed.requestedArchetypes.length])!
      : CREATIVE_ARCHETYPES[Math.floor(rng() * CREATIVE_ARCHETYPES.length)];
    const base = chooseFullAutoConcept({
      seed: `${seed}-ph${i}`,
      goal,
      avoidNiche: i % 3 === 0 ? avoidNiche : undefined,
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
  const rec = (snapshotPowerhouseFields(input, [
    'seed', 'goal', 'instructions', 'level', 'history',
    'avoidNiche', 'poolSize',
  ]) ?? {}) as unknown as PowerhouseInput;
  const parsed = parseInstructions(rec.instructions);
  const level = levelOkB68(rec.level) ? rec.level : 'fresh';
  const history = snapshotHistoryB123(rec.history) ?? [];
  const pool = buildCandidatePool({ ...rec, level, history });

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
    parsed.withheld
      ? 'Your instructions were withheld (sensitive, claim or injection text) and were not echoed or followed; remove that text and retry.'
      : parsed.hasInstructions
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
    parsed.withheld
      ? 'User instructions were withheld (sensitive, claim or injection text) — do not invent or echo them.'
      : parsed.hasInstructions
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
  // Batch 123: getter-safe previous/opts snapshots.
  const prevSnap = snapshotPowerhouseFields(previous, [
    'seed', 'goal', 'niche', 'topic', 'hook', 'formatId',
    'formatName', 'pacingSecondsPerScene', 'themeName',
    'karaokeStyle', 'musicDirection', 'powerhouse',
  ]) ?? {};
  const prevPh = snapshotPowerhouseFields(prevSnap.powerhouse,
    ['level', 'archetype', 'structure', 'visualGrammar']);
  const prev = {
    ...prevSnap, powerhouse: prevPh ?? undefined,
  } as unknown as FullAutoConcept;
  const safeOpts = (snapshotPowerhouseFields(opts,
    ['instructions', 'level', 'goal', 'history']) ?? {}) as typeof opts;
  const priorHistory = snapshotHistoryB123(safeOpts.history) ?? [];
  const history = [historyEntryFromConcept(prev), ...priorHistory];
  const numeric = Number(prev.seed);
  let best: FullAutoConcept | null = null;
  for (let attempt = 1; attempt <= 12; attempt++) {
    const seed = Number.isFinite(numeric) ? numeric + attempt * 7919 : `${String(prev.seed ?? 'powerhouse').slice(0, 60)}-ph${attempt}`;
    const candidate = selectPowerhouseConcept({
      seed, goal: safeOpts.goal ?? prev.goal, instructions: safeOpts.instructions,
      level: levelOkB68(safeOpts.level) ? safeOpts.level
        : levelOkB68(prev.powerhouse?.level) ? prev.powerhouse.level : 'fresh',
      history, avoidNiche: cleanTextB68(prev.niche, 120) || undefined,
    });
    const materiallyDifferent =
      candidate.niche !== prev.niche &&
      candidate.powerhouse?.archetype !== prev.powerhouse?.archetype &&
      (candidate.powerhouse?.noveltyScore ?? 0) >= 55;
    if (materiallyDifferent) return candidate;
    if (!best || (candidate.powerhouse?.noveltyScore ?? 0) > (best.powerhouse?.noveltyScore ?? 0)) best = candidate;
  }
  return best!;
}
