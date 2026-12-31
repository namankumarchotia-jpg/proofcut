// Supplied-script mode (29 Dec 2026).
//
// Why this exists: instructions alone cannot lock the engine to a
// recorded take. The 29 Dec best-video run instructed Stage 2 to use
// Naman's four recorded lines verbatim; the model ignored it,
// generated placeholders ([YOUR NUMBER]), and the 20 Dec script-hash
// binding then correctly refused his take — TTS fallback, voice 2
// instead of the human take's voice 7 (live best 6.2/10).
//
// Supplied-script mode removes the LLM from script authorship: the
// caller supplies exact lines (optionally per-scene caption/visual
// direction), the engine uses them VERBATIM as the run script, and a
// recorded take binds through the existing script-hash mechanism
// (hash of the exact supplied lines). Nothing here weakens binding:
// mismatched or unbound audio is still refused downstream, and
// generated-script runs are completely unchanged.
//
// Fail-closed rules:
// - 1..12 non-empty lines; every line bounded.
// - A placeholder token in a supplied line ([YOUR NUMBER], {{name}},
//   TBD, XXX, <insert ...>) rejects the whole script with an error
//   naming the offending line. Placeholders are never rendered.
// - Hook = supplied first line, verbatim. Hook gates downstream may
//   audit/disclose; they must not rewrite or substitute it (the
//   pipeline guards its repair stages for supplied runs).

import type { NormalizedStage2 } from './providerOutputRepair';
import type { ReelScene } from '../types/studio';
import { scriptHashForLines } from './humanVoice';

export const SUPPLIED_SCRIPT_VERSION = 'supplied-script-v1-2026-12-29' as const;

export interface SuppliedScriptSceneInput {
  /** Exact spoken line for this scene. Used verbatim. */
  line: string;
  /** Optional on-screen caption (spoken-content phrase). Derived
   * deterministically from the line when omitted. */
  caption?: string;
  /** Optional visual direction for sourcing this scene. */
  visualDescription?: string;
  /** Optional concrete nouns the footage must show. */
  concreteNouns?: string[];
}

export interface SuppliedScriptInput {
  /** Exact spoken lines, one per scene. Mutually exclusive with scenes. */
  lines?: string[];
  /** Per-scene supplied script with optional caption/visual direction. */
  scenes?: SuppliedScriptSceneInput[];
  /** Reel title. Defaults to the first supplied line (no invented text
   * beyond truncation for display, disclosed in repairs). */
  title?: string;
  /** Post caption options; derived from supplied lines when omitted. */
  caption?: string;
}

export interface SuppliedScriptRecord {
  version: typeof SUPPLIED_SCRIPT_VERSION;
  source: 'supplied_script';
  /** Exact lines used as the run script, verbatim. */
  lines: string[];
  scriptHash: string;
  disclosure: string;
}

export class SuppliedScriptError extends Error {
  readonly lineIndex: number | null;
  constructor(message: string, lineIndex: number | null = null) {
    super(message);
    this.name = 'SuppliedScriptError';
    this.lineIndex = lineIndex;
  }
}

const PLACEHOLDER_PATTERNS: RegExp[] = [
  /\[[^\]\n]{1,80}\]/, // [YOUR NUMBER], [insert hook]
  /\{\{[^}\n]{1,80}\}\}/, // {{name}}
  /<[^>\n]{1,80}>/, // <your number>
  /\bYOUR\s+(NUMBER|MISTAKE|NAME|HANDLE|DETAIL|EXAMPLE|STORY|AMOUNT|FIGURE)\b/i,
  /\b(TBD|TODO|FIXME|XXX+|Lorem ipsum)\b/i,
  /\b(insert|add|fill in)\s+(your|a|the)\b[^.\n]{0,40}\b(here|number|detail|example)\b/i,
];

export function findPlaceholderToken(line: string): string | null {
  for (const pattern of PLACEHOLDER_PATTERNS) {
    const match = line.match(pattern);
    if (match) return match[0];
  }
  return null;
}

const MAX_SUPPLIED_SCENES = 12;
const MAX_LINE_CHARS = 500;

/** Normalize + validate caller input. Throws SuppliedScriptError
 * (fail closed) on any problem; never repairs supplied words. */
export function normalizeSuppliedScript(
  input: SuppliedScriptInput | undefined | null,
): { scenes: SuppliedScriptSceneInput[]; lines: string[] } {
  if (!input || typeof input !== 'object') {
    throw new SuppliedScriptError('Supplied-script mode needs a suppliedScript object with lines or scenes.');
  }
  const rawScenes: SuppliedScriptSceneInput[] = Array.isArray(input.scenes) && input.scenes.length
    ? input.scenes
    : Array.isArray(input.lines)
      ? input.lines.map((line) => ({ line }))
      : [];
  if (!rawScenes.length) {
    throw new SuppliedScriptError('Supplied script is empty: supply at least one exact spoken line.');
  }
  if (rawScenes.length > MAX_SUPPLIED_SCENES) {
    throw new SuppliedScriptError(
      `Supplied script has ${rawScenes.length} scenes; the engine renders at most ${MAX_SUPPLIED_SCENES}. Split the script or shorten it — lines are never dropped silently.`,
    );
  }
  const scenes = rawScenes.map((scene, idx) => {
    const line = typeof scene?.line === 'string' ? scene.line.trim() : '';
    if (!line) {
      throw new SuppliedScriptError(`Supplied script line ${idx + 1} is empty. Every scene needs its exact spoken line.`, idx);
    }
    if (line.length > MAX_LINE_CHARS) {
      throw new SuppliedScriptError(
        `Supplied script line ${idx + 1} is ${line.length} chars (max ${MAX_LINE_CHARS}): "${line.slice(0, 80)}…"`,
        idx,
      );
    }
    const placeholder = findPlaceholderToken(line);
    if (placeholder) {
      throw new SuppliedScriptError(
        `Supplied script line ${idx + 1} contains placeholder "${placeholder}": "${line}". ` +
          'Replace it with the exact words to speak — supplied-script mode never renders placeholders.',
        idx,
      );
    }
    const caption = typeof scene.caption === 'string' ? scene.caption.trim() : undefined;
    if (caption && findPlaceholderToken(caption)) {
      throw new SuppliedScriptError(
        `Supplied caption for scene ${idx + 1} contains placeholder "${findPlaceholderToken(caption)}": "${caption}".`,
        idx,
      );
    }
    return {
      line,
      caption: caption || undefined,
      visualDescription:
        typeof scene.visualDescription === 'string' && scene.visualDescription.trim()
          ? scene.visualDescription.trim().slice(0, 400)
          : undefined,
      concreteNouns: Array.isArray(scene.concreteNouns)
        ? scene.concreteNouns
            .filter((n): n is string => typeof n === 'string')
            .map((n) => n.trim().toLowerCase())
            .filter(Boolean)
            .slice(0, 4)
        : undefined,
    };
  });
  return { scenes, lines: scenes.map((s) => s.line) };
}

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'is', 'are', 'was', 'were', 'it', 'its',
  'your', 'you', 'yours', 'to', 'of', 'in', 'on', 'for', 'with', 'that', 'this',
  'not', 'no', 'do', 'does', 'just', 'every', 'single', 'whether', 'whether',
  'whether', 'into', 'from', 'they', 'them', 'their', 'will', 'would', 'can',
]);

/** Deterministic concrete-noun candidates from a supplied line, used
 * only when the caller gave no visual direction. Sourcing relevance
 * floors still judge every candidate; this invents no claims. */
export function deriveConcreteNouns(line: string): string[] {
  const words = line.toLowerCase().replace(/[^a-z0-9\s-]/g, ' ').split(/\s+/).filter(Boolean);
  const nouns: string[] = [];
  for (const word of words) {
    if (word.length < 4 || STOP_WORDS.has(word) || nouns.includes(word)) continue;
    nouns.push(word);
    if (nouns.length >= 4) break;
  }
  return nouns;
}


/** Deterministic spoken-content caption: the line's first complete
 * clause (<= 9 words), never object labels or invented words. The
 * downstream caption lint still audits/repairs captions; the spoken
 * line itself is never touched. */
export function deriveSuppliedCaption(line: string): string {
  const clean = line.trim().replace(/\s+/g, ' ');
  const firstSentence = clean.split(/(?<=[.!?])\s+/)[0].replace(/[.!?]+$/, '');
  const clause = firstSentence.split(/[,;:]/)[0].trim();
  const candidate = clause.split(/\s+/).filter(Boolean).length >= 3 ? clause : firstSentence;
  const words = candidate.split(/\s+/).filter(Boolean);
  return words.length <= 9 ? candidate : words.slice(0, 9).join(' ');
}

/** Spoken-pace scene duration estimate (~2.3 words/sec, clamped).
 * The recorded take's segment alignment re-times scenes downstream;
 * this only seeds sourcing/pacing before voice import. */
export function estimateSuppliedSceneSec(line: string): number {
  const words = line.trim().split(/\s+/).filter(Boolean).length;
  return Math.round(Math.min(10, Math.max(2.5, words / 2.3)) * 10) / 10;
}

export function buildSuppliedScriptRecord(lines: string[]): SuppliedScriptRecord {
  const scriptHash = scriptHashForLines(lines);
  return {
    version: SUPPLIED_SCRIPT_VERSION,
    source: 'supplied_script',
    lines: [...lines],
    scriptHash,
    disclosure:
      `Supplied-script mode: ${lines.length} caller-supplied line(s) used verbatim as the run script ` +
      `(no LLM script generation, no rewriting, hash ${scriptHash}). A recorded take binds only if it ` +
      'declares this exact script; mismatched/unbound audio is still refused fail-closed.',
  };
}

/**
 * Build the pipeline's Stage-2-shaped script data deterministically
 * from supplied lines — no provider call. Downstream stages
 * (sourcing, voice binding/import, captions, BGM, critique, approval)
 * run unchanged on this shape.
 */
export function buildSuppliedStage2(input: SuppliedScriptInput): {
  stage2: NormalizedStage2;
  record: SuppliedScriptRecord;
} {
  const { scenes: supplied, lines } = normalizeSuppliedScript(input);
  const record = buildSuppliedScriptRecord(lines);
  const repairs: string[] = [record.disclosure];

  const scenes: ReelScene[] = supplied.map((scene, idx) => {
    const caption = scene.caption ?? deriveSuppliedCaption(scene.line);
    if (!scene.caption) {
      repairs.push(
        `Scene ${idx + 1} caption derived deterministically from the supplied spoken line (no caption supplied).`,
      );
    }
    const concreteNouns = scene.concreteNouns?.length
      ? scene.concreteNouns
      : deriveConcreteNouns(scene.line);
    return {
      sceneNumber: idx + 1,
      durationSec: estimateSuppliedSceneSec(scene.line),
      visualSourceType: 'text_card',
      visualDescription:
        scene.visualDescription ??
        `Real footage that literally shows the spoken line: "${scene.line}"`,
      onScreenCaption: caption,
      voiceoverLine: scene.line,
      soundCue: 'Licensed BGM ducked under the supplied-script voice, or voice only (disclosed downstream).',
      safeZoneNote: 'Center safe zone (x:38-452, y:24%-68%)',
      visualIntent: 'literal',
      concreteNouns,
    };
  });

  const hook = lines[0];
  const suppliedTitle = typeof input.title === 'string' ? input.title.trim() : '';
  const title = suppliedTitle || hook;
  if (!suppliedTitle) {
    repairs.push('No title supplied; the supplied first line is the title (no invented title text).');
  }
  const caption = typeof input.caption === 'string' && input.caption.trim()
    ? input.caption.trim()
    : lines.join(' ');

  return {
    record,
    stage2: {
      usable: true,
      council: [],
      councilMissing: true,
      recommendedFormat: 'reel',
      formatReason: 'Supplied-script mode: caller supplied the exact script; no council/LLM script stage ran.',
      title,
      hook,
      captionQuiet11pm: caption,
      captionHinglish: caption,
      captionSendToFriend: caption,
      youtubeTitle: title,
      youtubeDescription: caption,
      usedCreatorMaterialIds: [],
      scenes,
      repairs,
    },
  };
}
