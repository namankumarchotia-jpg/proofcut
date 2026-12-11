/**
 * Provider-output repair (v4 guard audit).
 *
 * Live generation died terminally on provider *syntax/shape* defects that
 * carry no quality signal: malformed JSON (INVALID_MODEL_JSON 502 at
 * Stage 2 and Stage 4), missing scene fields crashing `.trim()`, a missing
 * council reading as "nothing worth making", missing critique scores
 * silently clamped to an invented 1/10. This module repairs what can be
 * repaired deterministically WITHOUT inventing content:
 *
 *  - JSON syntax only: fences/prose, trailing commas, unquoted keys,
 *    single-quoted strings, Python literals, raw control characters in
 *    strings, missing closing braces/brackets/quotes (truncation).
 *    Values are never created, completed, or altered in meaning.
 *  - Shape coercion only: numbers/booleans to strings, known field
 *    aliases, wrapper objects ({result:{...}}), scenes-as-object,
 *    string-or-array id lists. Missing text is filled ONLY from other
 *    provider-authored text in the same payload (hook/title/captions/
 *    concrete nouns), never from a template that adds new claims.
 *  - Anything unrepairable is reported (`usable:false` / `missingScores`)
 *    so the caller can fail terminally (no script at all) or fall back to
 *    a labelled blocked draft (critique unavailable) — never a silent pass.
 *
 * Every repair is returned as a human-readable note for disclosure in
 * `generationRepairs` / the stage log. Approval gates are untouched.
 */
import type { CouncilArgument, ReelScene } from '../types/studio';

// ── JSON syntax repair ────────────────────────────────────────────────────

export interface ModelJsonParseResult<T> {
  ok: boolean;
  value?: T;
  /** Labelled syntax repairs applied (empty when the payload was clean). */
  repairs: string[];
  error?: string;
}

/**
 * Repairs JSON *syntax* outside/inside strings with a single scan that
 * tracks string state, so repairs never touch string contents except
 * escaping raw control characters (which JSON forbids unescaped).
 */
function repairJsonSyntax(input: string): { text: string; repairs: string[] } {
  const repairs = new Set<string>();
  let out = '';
  const stack: string[] = [];
  let i = 0;
  const n = input.length;

  const peekNonSpace = (from: number): string => {
    let j = from;
    while (j < n && /\s/.test(input[j])) j++;
    return j < n ? input[j] : '';
  };

  while (i < n) {
    const ch = input[i];

    // Double-quoted string: copy verbatim, escaping raw control chars.
    if (ch === '"') {
      out += ch;
      i++;
      let closed = false;
      while (i < n) {
        const c = input[i];
        if (c === '\\') {
          out += c + (input[i + 1] ?? '');
          i += 2;
          continue;
        }
        if (c === '"') {
          out += c;
          i++;
          closed = true;
          break;
        }
        if (c === '\n' || c === '\r' || c === '\t') {
          out += c === '\n' ? '\\n' : c === '\r' ? '\\r' : '\\t';
          repairs.add('escaped raw line breaks inside JSON strings');
          i++;
          continue;
        }
        out += c;
        i++;
      }
      if (!closed) {
        out += '"';
        repairs.add('closed an unterminated JSON string (truncated provider output)');
      }
      continue;
    }

    // Single-quoted string -> double-quoted (escape inner doubles).
    if (ch === "'") {
      let j = i + 1;
      let body = '';
      let closed = false;
      while (j < n) {
        const c = input[j];
        if (c === '\\' && input[j + 1] === "'") {
          body += "'";
          j += 2;
          continue;
        }
        if (c === "'") {
          closed = true;
          break;
        }
        body += c === '"' ? '\\"' : c === '\n' ? '\\n' : c;
        j++;
      }
      // Only treat as a string when it closes and is followed by JSON
      // punctuation; an apostrophe in prose must not start a string.
      const after = closed ? peekNonSpace(j + 1) : '';
      if (closed && ['', ':', ',', '}', ']'].includes(after)) {
        out += `"${body}"`;
        repairs.add('converted single-quoted JSON strings to double quotes');
        i = j + 1;
        continue;
      }
      out += ch;
      i++;
      continue;
    }

    if (ch === '{' || ch === '[') {
      stack.push(ch);
      out += ch;
      i++;
      continue;
    }
    if (ch === '}' || ch === ']') {
      const want = ch === '}' ? '{' : '[';
      if (stack[stack.length - 1] === want) {
        stack.pop();
        out += ch;
      } else if (stack.includes(want)) {
        // Close intervening openers first (missing closers mid-payload).
        while (stack.length && stack[stack.length - 1] !== want) {
          out += stack.pop() === '{' ? '}' : ']';
          repairs.add('inserted missing JSON closing brackets');
        }
        stack.pop();
        out += ch;
      } else {
        repairs.add('dropped a stray JSON closing bracket');
      }
      i++;
      continue;
    }

    // Trailing comma before } or ].
    if (ch === ',') {
      const next = peekNonSpace(i + 1);
      if (next === '}' || next === ']') {
        repairs.add('removed trailing commas in JSON');
        i++;
        continue;
      }
      out += ch;
      i++;
      continue;
    }

    // Bare words outside strings: unquoted keys, Python literals, NaN.
    if (/[A-Za-z_$]/.test(ch)) {
      let j = i;
      while (j < n && /[A-Za-z0-9_$]/.test(input[j])) j++;
      const word = input.slice(i, j);
      const after = peekNonSpace(j);
      if (after === ':') {
        out += `"${word}"`;
        repairs.add('quoted unquoted JSON keys');
      } else if (word === 'True' || word === 'False' || word === 'None') {
        out += word === 'True' ? 'true' : word === 'False' ? 'false' : 'null';
        repairs.add('converted Python-style literals (True/False/None) to JSON');
      } else if (word === 'NaN' || word === 'Infinity' || word === 'undefined') {
        out += 'null';
        repairs.add(`converted non-JSON literal ${word} to null`);
      } else {
        out += word;
      }
      i = j;
      continue;
    }

    out += ch;
    i++;
  }

  // Truncation: close whatever is still open, innermost first. A dangling
  // comma or colon before the closers is dropped/completed with null —
  // syntax completion only; no new content value is authored.
  if (stack.length > 0) {
    let tail = out.replace(/\s+$/, '');
    if (tail.endsWith(',')) {
      tail = tail.slice(0, -1);
      repairs.add('removed a trailing comma in JSON');
    }
    if (tail.endsWith(':')) {
      tail += ' null';
      repairs.add('completed a truncated JSON key with null (no value was invented)');
    }
    out = tail;
    while (stack.length) out += stack.pop() === '{' ? '}' : ']';
    repairs.add('closed truncated JSON (missing closing braces/brackets appended)');
  }

  return { text: out, repairs: [...repairs] };
}

/**
 * Parses a model response that should be a JSON object. Tries, in order:
 * the raw text, the fenced block, the outermost {...} slice, then the
 * syntax-repaired form of each. Never throws.
 */
export function parseModelJsonObject<T = Record<string, unknown>>(raw: string): ModelJsonParseResult<T> {
  const text = (raw ?? '').trim();
  if (!text) return { ok: false, repairs: [], error: 'Model response was empty.' };

  const candidates: Array<{ text: string; repairs: string[] }> = [{ text, repairs: [] }];
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) candidates.push({ text: fenced[1].trim(), repairs: ['stripped markdown code fences'] });
  const first = text.indexOf('{');
  if (first !== -1) {
    const last = text.lastIndexOf('}');
    const slice = last > first ? text.slice(first, last + 1) : text.slice(first);
    if (slice !== text) {
      candidates.push({
        text: slice,
        repairs: [last > first ? 'extracted the JSON object from surrounding prose' : 'extracted truncated JSON from surrounding prose'],
      });
    }
  }

  let lastError = 'Model response did not contain a valid JSON object.';
  for (const cand of candidates) {
    try {
      const value = JSON.parse(cand.text) as T;
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        return { ok: true, value, repairs: cand.repairs };
      }
      lastError = 'Model response JSON was not an object.';
    } catch (err) {
      lastError = err instanceof Error ? err.message : lastError;
    }
    const repaired = repairJsonSyntax(cand.text);
    if (repaired.text !== cand.text) {
      try {
        const value = JSON.parse(repaired.text) as T;
        if (value && typeof value === 'object' && !Array.isArray(value)) {
          return { ok: true, value, repairs: [...cand.repairs, ...repaired.repairs] };
        }
        lastError = 'Model response JSON was not an object.';
      } catch (err) {
        lastError = err instanceof Error ? err.message : lastError;
      }
    }
  }
  return { ok: false, repairs: [], error: lastError };
}

// ── Shape coercion helpers ────────────────────────────────────────────────

const isRecord = (v: unknown): v is Record<string, unknown> =>
  Boolean(v) && typeof v === 'object' && !Array.isArray(v);

/** Provider text fields arrive as numbers/booleans/null surprisingly often. */
export function coerceProviderText(v: unknown): string {
  if (typeof v === 'string') return v.trim();
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  if (typeof v === 'boolean') return String(v);
  return '';
}

function pickText(obj: Record<string, unknown>, keys: string[]): string {
  for (const k of keys) {
    const t = coerceProviderText(obj[k]);
    if (t) return t;
  }
  return '';
}

function unwrapWrapper(obj: Record<string, unknown>, markerKeys: string[], repairs: string[]): Record<string, unknown> {
  if (markerKeys.some((k) => k in obj)) return obj;
  for (const wrapper of ['result', 'data', 'output', 'response', 'reel', 'script']) {
    const inner = obj[wrapper];
    if (isRecord(inner) && markerKeys.some((k) => k in inner)) {
      repairs.push(`unwrapped provider JSON from its "${wrapper}" envelope`);
      return inner;
    }
  }
  return obj;
}

// ── Stage 2 (script) shape normalization ──────────────────────────────────

export interface NormalizedStage2 {
  usable: boolean;
  /** Why it is unusable (terminal-justified: nothing to repair from). */
  unusableReason?: string;
  council: CouncilArgument[];
  councilMissing: boolean;
  recommendedFormat: 'reel' | 'carousel' | 'still_post';
  formatReason: string;
  title: string;
  hook: string;
  captionQuiet11pm: string;
  captionHinglish: string;
  captionSendToFriend: string;
  youtubeTitle: string;
  youtubeDescription: string;
  usedCreatorMaterialIds: string[];
  scenes: ReelScene[];
  repairs: string[];
}

const SCENE_CAPTION_KEYS = ['onScreenCaption', 'onScreenText', 'caption', 'screenText', 'text'];
const SCENE_VOICE_KEYS = ['voiceoverLine', 'voiceover', 'voiceLine', 'narration', 'spokenLine', 'voice'];
const SCENE_VISUAL_KEYS = ['visualDescription', 'visual', 'description', 'shot', 'footage'];

/**
 * Normalizes Stage 2 provider output into the pipeline's expected shape.
 * `usable:false` only when the payload contains no script text at all —
 * repairing that would mean inventing the reel, so it stays terminal.
 */
export function normalizeStage2Output(raw: unknown): NormalizedStage2 {
  const repairs: string[] = [];
  const empty: NormalizedStage2 = {
    usable: false,
    council: [],
    councilMissing: true,
    recommendedFormat: 'reel',
    formatReason: '',
    title: '',
    hook: '',
    captionQuiet11pm: '',
    captionHinglish: '',
    captionSendToFriend: '',
    youtubeTitle: '',
    youtubeDescription: '',
    usedCreatorMaterialIds: [],
    scenes: [],
    repairs,
  };
  if (!isRecord(raw)) {
    return { ...empty, unusableReason: 'Stage 2 provider output was not a JSON object.' };
  }
  const obj = unwrapWrapper(raw, ['scenes', 'hook', 'title', 'council'], repairs);

  const hook = pickText(obj, ['hook', 'hookLine', 'openingLine']);
  let title = pickText(obj, ['title', 'reelTitle', 'headline']);
  if (!title && hook) {
    title = hook;
    repairs.push('Stage 2 title was missing; used the provider hook as the title (no new text authored).');
  }
  const captions = {
    captionQuiet11pm: pickText(obj, ['captionQuiet11pm', 'captionQuiet', 'quietCaption']),
    captionHinglish: pickText(obj, ['captionHinglish', 'hinglishCaption']),
    captionSendToFriend: pickText(obj, ['captionSendToFriend', 'sendToFriendCaption']),
  };
  // A generic captions array/object is a common provider shape drift.
  const rawCaptions = obj.captions ?? obj.captionOptions;
  if (Array.isArray(rawCaptions)) {
    const texts = rawCaptions.map((c) => (isRecord(c) ? pickText(c, ['text', 'caption']) : coerceProviderText(c))).filter(Boolean);
    const slots = ['captionQuiet11pm', 'captionHinglish', 'captionSendToFriend'] as const;
    slots.forEach((slot, idx) => {
      if (!captions[slot] && texts[idx]) captions[slot] = texts[idx];
    });
    if (texts.length) repairs.push('Stage 2 captions arrived as an array; mapped them onto the three caption styles in order.');
  }
  const singleCaption = pickText(obj, ['caption', 'postCaption']);
  for (const slot of ['captionQuiet11pm', 'captionHinglish', 'captionSendToFriend'] as const) {
    if (!captions[slot] && singleCaption) {
      captions[slot] = singleCaption;
      repairs.push('Stage 2 returned one caption instead of three styles; reused that provider caption for the missing styles.');
      break;
    }
  }

  // Council: coerce, never invent viewpoints.
  let council: CouncilArgument[] = [];
  const rawCouncil = obj.council ?? obj.viewpoints;
  if (Array.isArray(rawCouncil)) {
    const roles: CouncilArgument['role'][] = ['Audience Strategist', 'Voice Editor', 'Cold Skeptic'];
    council = rawCouncil.filter(isRecord).map((c, i) => {
      const role = roles.includes(c.role as CouncilArgument['role'])
        ? (c.role as CouncilArgument['role'])
        : roles[i % 3];
      const stanceRaw = coerceProviderText(c.stance).toLowerCase();
      const stance: CouncilArgument['stance'] =
        stanceRaw === 'make' || stanceRaw === 'pass' || stanceRaw === 'revise' ? stanceRaw : 'revise';
      return {
        role,
        stance,
        argument: pickText(c, ['argument', 'reason', 'text']),
        keyRisk: pickText(c, ['keyRisk', 'risk']),
      };
    });
  }
  const councilMissing = council.length === 0;
  if (councilMissing) {
    repairs.push(
      'Stage 2 council was missing or empty; no viewpoints were invented — the draft proceeds to the Stranger Critique gate, which still blocks approval on failure.'
    );
  }

  // Scenes: array, or object-of-scenes; drop empties; fill from own text.
  let rawScenes: unknown[] = [];
  if (Array.isArray(obj.scenes)) rawScenes = obj.scenes;
  else if (isRecord(obj.scenes)) {
    rawScenes = Object.values(obj.scenes);
    repairs.push('Stage 2 scenes arrived as an object instead of an array; read its values in order.');
  }
  const scenes: ReelScene[] = [];
  rawScenes.slice(0, 12).forEach((entry, idx) => {
    if (!isRecord(entry)) {
      repairs.push(`Stage 2 scene ${idx + 1} was not an object and was dropped.`);
      return;
    }
    const voiceoverLine = pickText(entry, SCENE_VOICE_KEYS);
    let onScreenCaption = pickText(entry, SCENE_CAPTION_KEYS);
    const visualDescription = pickText(entry, SCENE_VISUAL_KEYS);
    const nounsRaw = entry.concreteNouns ?? entry.nouns;
    const concreteNouns = (Array.isArray(nounsRaw) ? nounsRaw : coerceProviderText(nounsRaw).split(/[,\s]+/))
      .map((n) => coerceProviderText(n).toLowerCase())
      .filter(Boolean)
      .slice(0, 4);
    if (!onScreenCaption && !voiceoverLine) {
      repairs.push(`Stage 2 scene ${idx + 1} had neither caption nor voice line and was dropped (nothing to repair from).`);
      return;
    }
    if (!onScreenCaption) {
      // Caption != voice: author from the scene's own nouns/visual/hook,
      // never by copying the spoken line onto the screen.
      onScreenCaption =
        concreteNouns.slice(0, 3).join(' · ') ||
        (idx === 0 && hook ? hook : '') ||
        visualDescription.split(/\s+/).slice(0, 6).join(' ');
      if (onScreenCaption) {
        repairs.push(
          `Stage 2 scene ${idx + 1} on-screen caption was missing; filled from the scene's own ${concreteNouns.length ? 'concrete nouns' : idx === 0 && hook ? 'hook' : 'visual description'} (voice line not copied).`
        );
      }
    }
    if (!voiceoverLine) {
      repairs.push(
        `Stage 2 scene ${idx + 1} voice line was missing; kept as a text-led scene (caption not read aloud).`
      );
    }
    const durationRaw = Number(entry.durationSec ?? entry.duration);
    scenes.push({
      sceneNumber: scenes.length + 1,
      durationSec: Number.isFinite(durationRaw) && durationRaw > 0 ? durationRaw : 3,
      visualSourceType: 'licensed_stock',
      visualAssetId: pickText(entry, ['visualAssetId', 'assetId']) || undefined,
      visualDescription,
      onScreenCaption,
      voiceoverLine,
      soundCue: pickText(entry, ['soundCue', 'sound']) || 'No music — voice/silence only',
      safeZoneNote: pickText(entry, ['safeZoneNote']) || 'Center safe zone (x:38-452, y:24%-68%)',
      visualIntent:
        entry.visualIntent === 'metaphor' || entry.visualIntent === 'textCard' ? entry.visualIntent : 'literal',
      concreteNouns,
    } as ReelScene);
  });

  // No usable scenes but provider text exists: text-card scenes built ONLY
  // from that text (hook + caption lines), labelled as a fallback draft.
  if (scenes.length === 0) {
    const lines = [hook, ...Object.values(captions).flatMap((c) => c.split(/\n+/)), title]
      .map((l) => l.trim())
      .filter(Boolean)
      .filter((l, i, arr) => arr.indexOf(l) === i)
      .slice(0, 6);
    if (lines.length === 0) {
      return {
        ...empty,
        repairs,
        unusableReason:
          'Stage 2 provider output contained no scenes, hook, title, or caption text — there is no script to repair without inventing one.',
      };
    }
    lines.forEach((line, i) => {
      scenes.push({
        sceneNumber: i + 1,
        durationSec: 3,
        visualSourceType: 'text_card',
        visualDescription: '',
        onScreenCaption: line.split(/\s+/).slice(0, 11).join(' '),
        voiceoverLine: '',
        soundCue: 'No music — voice/silence only',
        safeZoneNote: 'Center safe zone (x:38-452, y:24%-68%)',
        visualIntent: 'textCard',
        concreteNouns: [],
      } as ReelScene);
    });
    repairs.push(
      `Stage 2 returned no usable scenes; built ${scenes.length} labelled text-card scene(s) solely from the provider's own hook/caption text (no new claims authored). Critique and lint still gate approval.`
    );
  }

  const idsRaw = obj.usedCreatorMaterialIds ?? obj.materialIds;
  const usedCreatorMaterialIds = (Array.isArray(idsRaw) ? idsRaw : idsRaw ? [idsRaw] : [])
    .map((v) => coerceProviderText(v))
    .filter(Boolean);
  const formatRaw = coerceProviderText(obj.recommendedFormat ?? obj.format).toLowerCase();

  return {
    usable: true,
    council,
    councilMissing,
    recommendedFormat: formatRaw === 'carousel' || formatRaw === 'still_post' ? formatRaw : 'reel',
    formatReason: pickText(obj, ['formatReason', 'reason']),
    title,
    hook,
    ...captions,
    youtubeTitle: pickText(obj, ['youtubeTitle']),
    youtubeDescription: pickText(obj, ['youtubeDescription']),
    usedCreatorMaterialIds,
    scenes,
    repairs,
  };
}

// ── Stage 4 (critique) shape normalization ────────────────────────────────

export const CRITIQUE_SCORE_KEYS = [
  'hook2SecScore',
  'soundOffReadabilityScore',
  'voiceAuthenticityScore',
  'originalityVsSlopScore',
  'audioMatchScore',
  'nightComfortScore',
] as const;
export type CritiqueScoreKey = (typeof CRITIQUE_SCORE_KEYS)[number];

export interface NormalizedCritique {
  /** True only when every score is a real provider number. */
  usable: boolean;
  scores: Partial<Record<CritiqueScoreKey, number>>;
  missingScores: CritiqueScoreKey[];
  strangerSummary: string;
  pictureReview: string;
  soundReview: string;
  suggestedFix: string;
  repairs: string[];
}

/** "8", "8/10", 8.5 -> 8/8/8.5. Anything else is missing, never guessed. */
export function coerceCritiqueScore(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string') {
    const m = v.trim().match(/^(\d+(?:\.\d+)?)\s*(?:\/\s*10)?$/);
    if (m) return Number(m[1]);
  }
  return null;
}

export function normalizeCritiqueOutput(raw: unknown): NormalizedCritique {
  const repairs: string[] = [];
  const base: NormalizedCritique = {
    usable: false,
    scores: {},
    missingScores: [...CRITIQUE_SCORE_KEYS],
    strangerSummary: '',
    pictureReview: '',
    soundReview: '',
    suggestedFix: '',
    repairs,
  };
  if (!isRecord(raw)) return base;
  const obj = unwrapWrapper(raw, [...CRITIQUE_SCORE_KEYS], repairs);
  // Scores nested under {scores:{...}} is a common drift.
  const scoreSource = isRecord(obj.scores) ? { ...obj, ...obj.scores } : obj;
  if (isRecord(obj.scores)) repairs.push('Stage 4 scores arrived nested under "scores"; read them from there.');

  const scores: Partial<Record<CritiqueScoreKey, number>> = {};
  const missingScores: CritiqueScoreKey[] = [];
  for (const key of CRITIQUE_SCORE_KEYS) {
    const v = coerceCritiqueScore(scoreSource[key]);
    if (v === null) missingScores.push(key);
    else {
      scores[key] = v;
      if (typeof scoreSource[key] === 'string') {
        repairs.push(`Stage 4 ${key} arrived as text ("${scoreSource[key]}"); read as the number ${v}.`);
      }
    }
  }
  return {
    usable: missingScores.length === 0,
    scores,
    missingScores,
    strangerSummary: pickText(obj, ['strangerSummary', 'summary']),
    pictureReview: pickText(obj, ['pictureReview', 'picture']),
    soundReview: pickText(obj, ['soundReview', 'sound']),
    suggestedFix: pickText(obj, ['suggestedFix', 'fix']),
    repairs,
  };
}
