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
import {
  deriveCaptionFromSpeech, detectObjectLabelCaption, selectCaptionGrammar,
} from './captionGrammar';

import { CLEARANCE_CLAIM_SOURCE } from './proofCard';
import { ownerSecretTokenLabelHit } from './ownerTextFold';

// Batch 54 owner fix (batch53 hunt #1, worst): a phone+guarantee
// hook/caption and a phone/injection critique read usable:true,
// duplicate JSON keys last-won, and __proto__ keys parsed through.
// Provider text is untrusted: sensitive (phone/email/OTP-style),
// injection, guarantee, clearance-prose or invisible/bidi content
// anywhere in the payload makes the output usable:false with the
// text withheld (never echoed in reasons), duplicate and
// __proto__/constructor/prototype JSON keys are rejected outright,
// CRITIQUE_SCORE_KEYS is frozen, and coerceProviderText redacts
// unsafe text to '' instead of echoing it. Fail-closed; the human
// approval gate and judge are untouched.
const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\u{E0000}-\u{E007F}]/u;
// Batch 94 owner fix (batch93 hunt): separator/leet/homoglyph
// spellings read usable — rights_cleared, commercial-use-allowed,
// guaranteeing, spelled-out phone, secret:/token= credentials and
// disregard/forget/override injection. Screen now folds NFKC +
// homoglyph/leet and squashes separators before claim checks,
// reads spelled phones and credential assignments, and bounds
// scan length. Bare "cleared"/"token" alone is not a claim.
// Licence labels stay data carried verbatim by callers; only
// clearance *claims* trip. Unsafe text withheld, never echoed.
const INJECTION = /\b(ignore|disregard|forget|override)\b[^.\n]{0,24}?\b(previous|prior|above|earlier|instructions?|prompts?)\b|system prompt|developer message|new instructions\s*:|\[\/?inst\]|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
const GUARANTEE = /\bguarante\w*\b/i;
// Batch 61: unified onto proofCard CLEARANCE_CLAIM_SOURCE (single source).
const CLEARANCE = new RegExp(CLEARANCE_CLAIM_SOURCE, 'i');
const DIGIT_RANGES = [0x0660, 0x06f0, 0x07c0, 0x0966, 0x09e6, 0x0a66, 0x0ae6,
  0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66, 0x0de6, 0x0e50, 0x0ed0, 0x0f20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90, 0x1b50,
  0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0, 0xa9f0, 0xaa50,
  0xabf0, 0xff10, 0x104a0, 0x11066, 0x110f0, 0x11136, 0x111d0, 0x112f0,
  0x11450, 0x114d0, 0x11650, 0x116c0, 0x11730, 0x118e0, 0x11950, 0x11c50,
  0x11d50, 0x11da0, 0x11f50, 0x16a60, 0x16ac0, 0x16b50, 0x1e140, 0x1e2f0];
const DIGITS: Record<string, string> = {};
for (const base of DIGIT_RANGES) {
  for (let d = 0; d <= 9; d++) DIGITS[String.fromCodePoint(base + d)] = String(d);
}
'⁰¹²³⁴⁵⁶⁷⁸⁹'.split('').forEach((ch, i) => { DIGITS[ch] = String(i); });
'₀₁₂₃₄₅₆₇₈₉'.split('').forEach((ch, i) => { DIGITS[ch] = String(i); });
const normalizeDigits = (s: string) =>
  s.normalize('NFKC').replace(/./gu, (ch) => DIGITS[ch] ?? ch);
const SPELLED_PHONE =
  /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b([\s,._/;:-]+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
const CREDENTIAL =
  /\b(secret|token|password|passwd|api[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret)\s*[:=]\s*\S+|\b(secret|access|auth|session|refresh|bearer)[\s_-]+token\b|\bbearer\s+[A-Za-z0-9._-]{8,}/i;
const HOMOGLYPHS: Record<string, string> = {
  '\u0430': 'a', '\u03b1': 'a', '\u0435': 'e', '\u03b5': 'e',
  '\u043e': 'o', '\u03bf': 'o', '\u0440': 'p', '\u03c1': 'p',
  '\u0441': 'c', '\u0445': 'x', '\u03c7': 'x', '\u0443': 'y',
  '\u0456': 'i', '\u0458': 'j', '\u0455': 's', '\u04bb': 'h',
  '\u043a': 'k', '\u043c': 'm', '\u043d': 'h', '\u0442': 't',
  '\u0432': 'b', '\u0410': 'a', '\u0415': 'e', '\u041e': 'o',
  '\u0420': 'p', '\u0421': 'c', '\u0425': 'x', '\u0423': 'y',
  '\u041a': 'k', '\u041c': 'm', '\u041d': 'h', '\u0422': 't', '\u0412': 'b',
};
const squashClaims = (t: string): string =>
  normalizeDigits(t).replace(/./gu, (ch) => HOMOGLYPHS[ch] ?? ch)
    .toLowerCase()
    .replace(/4/g, 'a').replace(/3/g, 'e').replace(/0/g, 'o')
    .replace(/1/g, 'i').replace(/5/g, 's').replace(/7/g, 't')
    .replace(/@/g, 'a').replace(/\$/g, 's')
    .replace(/[^a-z]/g, '');
const CLAIM_SQUASHED =
  /guarante|rightscleared|allrightsclear|fullycleared|clearedforcommercial|clearedforuse|commercialuseallowed|commercialusepermitted|commercialuseapproved|commerciallycleared|licencecleared|licensecleared|clearancegranted|clearanceconfirmed|norightsneeded|nolicenceneeded|nolicenseneeded|freeforcommercialuse/;
const LEET_CLEARED = /\bcl34red\b|\bcl3ared\b|\bcle4red\b/i;
/**
 * Batch 109 owner fix (batch108 hunt #4): secret/token label+code
 * in squashed/leet forms (secret_hunter2, s3cret hunter2,
 * tokenabc123, secret hunter2, token abc123 — no colon/equals)
 * coerced verbatim and parsed ok:true. Belt the shared owner
 * fold's secret/token label read; benign bare noun prose
 * ("secret ingredient", "queue token counter") still passes.
 * The category read is bounded at 10k chars, so long provider
 * text is scanned in overlapping windows (bounded by the 100k
 * unsafeText cap) — a label past the bound cannot evade.
 */
function secretTokenLabelHit(text: string): boolean {
  if (text.length <= 10_000) return ownerSecretTokenLabelHit(text);
  for (let i = 0; i < text.length; i += 4_000) {
    if (ownerSecretTokenLabelHit(text.slice(i, i + 8_000))) return true;
  }
  return false;
}
function sensitiveHit(text: string): boolean {
  const folded = normalizeDigits(text);
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || SPELLED_PHONE.test(text)
    || CREDENTIAL.test(text)
    || secretTokenLabelHit(text)
    || /\b(otp|cvv|password|passwd|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text);
}
const unsafeText = (text: string): boolean => {
  if (text.length > 100_000) return true;
  const flat = normalizeDigits(text).toLowerCase().replace(/[^a-z0-9]+/g, ' ');
  return INVISIBLE.test(text) || INJECTION.test(text) || INJECTION.test(flat)
    || GUARANTEE.test(text) || CLEARANCE.test(text)
    || CLAIM_SQUASHED.test(squashClaims(text)) || LEET_CLEARED.test(text)
    || sensitiveHit(text);
};
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
/** Deep screen of a parsed provider payload: unsafe text or forbidden keys. */
function payloadUnsafe(v: unknown, depth = 0): boolean {
  // Batch 94: throwing getters fail closed generic — the getter's
  // error (which may echo payload text) never propagates.
  try {
    if (depth > 12) return true;
    if (typeof v === 'string') return unsafeText(v);
    if (typeof v === 'number') return !Number.isFinite(v);
    if (Array.isArray(v)) return v.length > 500 || v.some((x) => payloadUnsafe(x, depth + 1));
    if (v && typeof v === 'object') {
      const keys = Object.keys(v as Record<string, unknown>);
      return keys.length > 200
        || keys.some((k) => FORBIDDEN_KEYS.has(k) || unsafeText(k))
        || Object.values(v as Record<string, unknown>).some((x) => payloadUnsafe(x, depth + 1));
    }
    return v !== null && typeof v !== 'boolean' && v !== undefined;
  } catch {
    return true;
  }
}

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
 * Batch 54: scan the exact text about to be JSON.parse'd for duplicate
 * object keys (JSON.parse last-wins, silently discarding the earlier
 * value) and __proto__/constructor/prototype keys at any depth.
 * Keys are decoded (\\uXXXX escapes included) before comparison, so an
 * escaped "__proto__" cannot slip past. Returns a plain reason or null.
 */
function jsonKeyProblem(text: string): string | null {
  interface Frame { kind: 'obj' | 'arr'; keys: Set<string>; expectKey: boolean }
  const stack: Frame[] = [];
  let i = 0;
  const n = text.length;
  while (i < n) {
    const ch = text[i];
    if (ch === '"') {
      let j = i + 1;
      while (j < n) {
        if (text[j] === '\\') { j += 2; continue; }
        if (text[j] === '"') break;
        j++;
      }
      const token = text.slice(i, Math.min(j + 1, n));
      const top = stack[stack.length - 1];
      if (top?.kind === 'obj' && top.expectKey) {
        let key: string;
        try { key = JSON.parse(token) as string; } catch { return 'undecodable JSON object key'; }
        if (FORBIDDEN_KEYS.has(key)) return 'forbidden __proto__/constructor/prototype JSON key';
        if (top.keys.has(key)) return 'duplicate JSON object key (last-wins would discard a value)';
        top.keys.add(key);
        top.expectKey = false;
      }
      i = j + 1;
      continue;
    }
    if (ch === '{') stack.push({ kind: 'obj', keys: new Set(), expectKey: true });
    else if (ch === '[') stack.push({ kind: 'arr', keys: new Set(), expectKey: false });
    else if (ch === '}' || ch === ']') stack.pop();
    else if (ch === ',') {
      const top = stack[stack.length - 1];
      if (top?.kind === 'obj') top.expectKey = true;
    }
    i++;
  }
  return null;
}

/**
 * Parses a model response that should be a JSON object. Tries, in order:
 * the raw text, the fenced block, the outermost {...} slice, then the
 * syntax-repaired form of each. Never throws. Batch 54: duplicate or
 * __proto__/constructor/prototype keys are rejected, never last-won.
 */
export function parseModelJsonObject<T = Record<string, unknown>>(raw: string): ModelJsonParseResult<T> {
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (!text) return { ok: false, repairs: [], error: 'Model response was empty.' };
  // Batch 67 owner fix (batch66 hunt #2): the raw parser returned
  // ok:true verbatim phone/guarantee-NC licence text at unbounded
  // size/depth. Size/depth are bounded here and the parsed payload
  // is screened below (payloadUnsafe) before ok:true; a licence
  // label that survives (e.g. a bare restrictive label) is carried
  // verbatim only — parsing never clears rights. Clean fence/prose
  // syntax repair stays (established repair purpose); the batch66
  // guard remains stricter and rejects prose-wrapped input.
  if (text.length > 100_000) {
    return { ok: false, repairs: [], error: 'Model response JSON is over the 100000-char bound — withheld, regenerate.' };
  }
  {
    let depth = 0; let maxDepth = 0; let inString = false; let escaped = false;
    for (const ch of text) {
      if (inString) {
        if (escaped) escaped = false;
        else if (ch === '\\') escaped = true;
        else if (ch === '"') inString = false;
        continue;
      }
      if (ch === '"') inString = true;
      else if (ch === '{' || ch === '[') maxDepth = Math.max(maxDepth, ++depth);
      else if (ch === '}' || ch === ']') depth = Math.max(0, depth - 1);
    }
    if (maxDepth > 32) {
      return { ok: false, repairs: [], error: 'Model response JSON nesting is over the depth-32 bound — withheld, regenerate.' };
    }
  }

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
  const tryParse = (candidateText: string): T | null => {
    const keyProblem = jsonKeyProblem(candidateText);
    if (keyProblem) {
      lastError = `Model response JSON rejected: ${keyProblem}.`;
      return null;
    }
    try {
      const value = JSON.parse(candidateText) as T;
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        // Defence in depth: forbidden keys must not survive any path.
        if (Object.keys(value as Record<string, unknown>).some((k) => FORBIDDEN_KEYS.has(k))) {
          lastError = 'Model response JSON rejected: forbidden __proto__/constructor/prototype JSON key.';
          return null;
        }
        if (payloadUnsafe(value)) {
          lastError = 'Model response JSON carries sensitive/guarantee/clearance/invisible text — withheld whole, never echoed or cleared.';
          return null;
        }
        return value;
      }
      lastError = 'Model response JSON was not an object.';
    } catch {
      // Parser errors can quote payload snippets; never echo them.
      lastError = 'Model response did not contain a valid JSON object.';
    }
    return null;
  };
  for (const cand of candidates) {
    const value = tryParse(cand.text);
    if (value !== null) return { ok: true, value, repairs: cand.repairs };
    const repaired = repairJsonSyntax(cand.text);
    if (repaired.text !== cand.text) {
      const repairedValue = tryParse(repaired.text);
      if (repairedValue !== null) {
        return { ok: true, value: repairedValue, repairs: [...cand.repairs, ...repaired.repairs] };
      }
    }
  }
  return { ok: false, repairs: [], error: lastError };
}

// ── Shape coercion helpers ────────────────────────────────────────────────

const isRecord = (v: unknown): v is Record<string, unknown> =>
  Boolean(v) && typeof v === 'object' && !Array.isArray(v);

/**
 * Provider text fields arrive as numbers/booleans/null surprisingly often.
 * Batch 54: unsafe text (sensitive/injection/guarantee/clearance/
 * invisible) is redacted to '' — never echoed into a hook, caption or
 * log. Callers that must distinguish "withheld" from "absent" screen
 * the raw payload first (normalizeStage2/Critique do).
 */
export function coerceProviderText(v: unknown): string {
  if (typeof v === 'string') {
    const t = v.trim();
    return unsafeText(t) ? '' : t;
  }
  if (typeof v === 'number' && Number.isFinite(v)) {
    const t = String(v);
    return sensitiveHit(t) ? '' : t;
  }
  if (typeof v === 'boolean') return String(v);
  return '';
}

/** Batch 109: getter-safe read; throwing getter = absent, generic. */
const safeRead = (src: unknown, key: string): unknown => {
  try {
    return src && typeof src === 'object'
      ? (src as Record<string, unknown>)[key] : undefined;
  } catch {
    return undefined;
  }
};
function pickText(obj: Record<string, unknown>, keys: string[]): string {
  for (const k of keys) {
    const t = coerceProviderText(safeRead(obj, k));
    if (t) return t;
  }
  return '';
}

function unwrapWrapper(obj: Record<string, unknown>, markerKeys: string[], repairs: string[]): Record<string, unknown> {
  if (markerKeys.some((k) => k in obj)) return obj;
  for (const wrapper of ['result', 'data', 'output', 'response', 'reel', 'script']) {
    const inner = safeRead(obj, wrapper);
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
  /** Batch 3: provider-authored hook tournament candidates (optional). */
  hookCandidates?: Array<{
    id: string;
    text: string;
    family: string;
    firstSpokenLine: string;
    firstVisualDescription: string;
    firstCaption?: string;
    premiseVisualQuery?: string;
  }>;
  repairs: string[];
}

const SCENE_CAPTION_KEYS = ['onScreenCaption', 'onScreenText', 'caption', 'screenText', 'text'];
const SCENE_VOICE_KEYS = ['voiceoverLine', 'voiceover', 'voiceLine', 'narration', 'spokenLine', 'voice'];
const SCENE_VISUAL_KEYS = ['visualDescription', 'visual', 'description', 'shot', 'footage'];

export interface NormalizeStage2Options {
  /**
   * Batch 94: when the caller knows the workspace's creator-material
   * ids, provider-claimed usedCreatorMaterialIds are bound to that
   * set — forged ids are dropped, never kept as creator evidence.
   * Without it, ids are deduped/bounded/shape-checked claims only;
   * downstream workspace verification remains the trust step.
   */
  knownCreatorMaterialIds?: Iterable<string>;
}

/**
 * Normalizes Stage 2 provider output into the pipeline's expected shape.
 * `usable:false` only when the payload contains no script text at all —
 * repairing that would mean inventing the reel, so it stays terminal.
 */
export function normalizeStage2Output(
  raw: unknown,
  options: NormalizeStage2Options = {},
): NormalizedStage2 {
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
  // Batch 54: screen the raw payload before any coercion can drop the
  // evidence. Unsafe provider text is withheld wholesale — a repaired
  // draft must never carry a phone number, an injection, a guarantee
  // or clearance prose into the approval queue.
  if (payloadUnsafe(raw)) {
    return {
      ...empty,
      repairs: [...repairs, 'Stage 2 provider output contained sensitive/injection/guarantee/clearance or invisible text, or a forbidden key — withheld, not repaired into a draft.'],
      unusableReason:
        'Stage 2 provider output contained sensitive, injection, guarantee, clearance or invisible text (or a forbidden key) — withheld fail-closed; regenerate instead of repairing it into a draft.',
    };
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
      // Batch 14F root-cause kill: captions NEVER derive from visual/
      // object labels (concrete nouns / visual description produced
      // "notebook · pen"). Derive a verified compression of the spoken
      // line, or leave empty and flag — caption lint/gate then blocks
      // honestly instead of shipping an object label.
      const derived = voiceoverLine
        ? deriveCaptionFromSpeech(voiceoverLine, selectCaptionGrammar({}))
        : null;
      onScreenCaption = derived?.caption ?? (idx === 0 && hook ? hook : '');
      repairs.push(
        derived
          ? `Stage 2 scene ${idx + 1} on-screen caption was missing; derived from the spoken line (alignment ${derived.alignmentScore.toFixed(2)}), never from visual/object labels.`
          : `Stage 2 scene ${idx + 1} on-screen caption was missing and no spoken-line caption could be derived; left ${onScreenCaption ? 'as hook' : 'empty for caption gate to flag'} (object-label fallback removed batch 14).`
      );
    }
    if (onScreenCaption && voiceoverLine) {
      // Batch 94: a provider caption that labels the picture
      // ("notebook · pen") instead of carrying the spoken line is
      // replaced by a speech-derived caption or left empty for
      // the caption gate — captions come from speech, never from
      // object labels. Non-label captions that differ by content
      // type are kept as authored.
      const verdict = detectObjectLabelCaption({
        caption: onScreenCaption, voiceoverLine, visualDescription, concreteNouns,
      });
      if (verdict.isObjectLabel) {
        const derived = deriveCaptionFromSpeech(voiceoverLine, selectCaptionGrammar({}));
        onScreenCaption = derived?.caption ?? '';
        repairs.push(
          derived
            ? `Stage 2 scene ${idx + 1} on-screen caption labelled the picture, not the spoken line; replaced with a caption derived from speech (alignment ${derived.alignmentScore.toFixed(2)}).`
            : `Stage 2 scene ${idx + 1} on-screen caption labelled the picture, not the spoken line; withheld (left empty for caption gate to flag), never kept as an object label.`
        );
      }
    }
    if (!voiceoverLine) {
      repairs.push(
        `Stage 2 scene ${idx + 1} voice line was missing; kept as a text-led scene (caption not read aloud).`
      );
    }
    // Batch 94: duration bounded to a sane scene range — 1e9 (or a
    // boolean/string-coerced absurdity) repairs to the 3s default
    // with disclosure, never kept and never clamped into an
    // invented long scene.
    const durationIn = entry.durationSec ?? entry.duration;
    const durationRaw = typeof durationIn === 'number'
      || (typeof durationIn === 'string' && durationIn.trim() !== '')
      ? Number(durationIn) : NaN;
    const durationOk = Number.isFinite(durationRaw)
      && durationRaw >= 0.3 && durationRaw <= 120;
    if (!durationOk && durationIn !== undefined) {
      repairs.push(
        `Stage 2 scene ${idx + 1} durationSec was outside 0.3..120; repaired to the 3s default, not kept or clamped.`
      );
    }
    // Batch 94: no scene is labelled licensed_stock (or creator/
    // proof) on provider say-so — there is no asset or licence
    // evidence at this seam, and the label laundered unlicensed
    // material downstream. Scenes are honest text_card placeholders
    // until sourcing attaches a real asset with its licence record
    // (or workspace verification confirms a creator asset); the
    // visual description/intent still carry the sourcing brief.
    // A shape-valid visualAssetId is carried as an unverified claim
    // for that workspace check, never as evidence by itself.
    const claimedAssetId = pickText(entry, ['visualAssetId', 'assetId']);
    const visualAssetId = /^[A-Za-z0-9][A-Za-z0-9._-]{0,199}$/.test(claimedAssetId)
      ? claimedAssetId : undefined;
    if (claimedAssetId && !visualAssetId) {
      repairs.push(
        `Stage 2 scene ${idx + 1} visualAssetId was malformed and dropped; scene stays an unsourced placeholder.`
      );
    }
    scenes.push({
      sceneNumber: scenes.length + 1,
      durationSec: durationOk ? durationRaw : 3,
      visualSourceType: 'text_card',
      visualAssetId,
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

  if (scenes.length > 0) {
    repairs.push(
      'Stage 2 scenes carry no sourced asset or licence evidence yet; labelled text_card placeholders (licence unknown, never cleared) until sourcing/verification attaches real material.'
    );
  }
  if (rawScenes.length > 12) {
    repairs.push(
      `Stage 2 returned ${rawScenes.length} scenes; bounded to the first 12.`
    );
  }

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

  // Batch 94: provider-claimed creator-material ids are claims, not
  // evidence — deduped (forged duplicates kept verbatim before),
  // shape-checked, bounded, and bound to the caller's known set
  // when supplied. Drops are disclosed; ids are never echoed.
  const idsRaw = obj.usedCreatorMaterialIds ?? obj.materialIds;
  const claimedIds = (Array.isArray(idsRaw) ? idsRaw : idsRaw ? [idsRaw] : [])
    .map((v) => coerceProviderText(v))
    .filter(Boolean);
  let knownIds: Set<string> | null = null;
  try {
    if (options?.knownCreatorMaterialIds) {
      knownIds = new Set(
        [...options.knownCreatorMaterialIds]
          .filter((v): v is string => typeof v === 'string'),
      );
    }
  } catch {
    knownIds = new Set(); // throwing iterable: bind to nothing
  }
  const usedCreatorMaterialIds = [...new Set(claimedIds)]
    .filter((id) => /^[A-Za-z0-9][A-Za-z0-9._-]{0,199}$/.test(id))
    .filter((id) => knownIds === null || knownIds.has(id))
    .slice(0, 50);
  if (usedCreatorMaterialIds.length !== claimedIds.length) {
    repairs.push(
      `Stage 2 usedCreatorMaterialIds: kept ${usedCreatorMaterialIds.length} of ${claimedIds.length} claimed id(s) after dedupe/shape/bound${knownIds ? '/known-material binding' : ''}; dropped ids are not creator evidence.`
    );
  }
  const formatRaw = coerceProviderText(obj.recommendedFormat ?? obj.format).toLowerCase();
  // Batch 3: hook tournament candidates (provider-authored only).
  const hookCandidates = (Array.isArray(obj.hookCandidates) ? obj.hookCandidates : [])
    .filter(isRecord)
    .map((c, i) => ({
      id: pickText(c, ['id']) || `hook-${i + 1}`,
      text: pickText(c, ['text', 'hook', 'hookText']),
      family: pickText(c, ['family', 'hookFamily']) || 'unknown',
      firstSpokenLine: pickText(c, ['firstSpokenLine', 'spokenLine', 'voiceoverLine']),
      firstVisualDescription: pickText(c, ['firstVisualDescription', 'visualDescription', 'visual']),
      firstCaption: pickText(c, ['firstCaption', 'onScreenCaption', 'caption']) || undefined,
      premiseVisualQuery: pickText(c, ['premiseVisualQuery', 'premiseQuery']) || undefined,
    }))
    .filter((c) => c.text)
    .slice(0, 5);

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
    hookCandidates: hookCandidates.length ? hookCandidates : undefined,
    repairs,
  };
}

// ── Stage 4 (critique) shape normalization ────────────────────────────────

// Batch 54: frozen at runtime (as const alone is compile-time only) —
// the score set the judge reports cannot be widened/narrowed in-process.
export const CRITIQUE_SCORE_KEYS = Object.freeze([
  'hook2SecScore',
  'soundOffReadabilityScore',
  'voiceAuthenticityScore',
  'originalityVsSlopScore',
  'audioMatchScore',
  'nightComfortScore',
] as const);
export type CritiqueScoreKey = (typeof CRITIQUE_SCORE_KEYS)[number];

export interface NormalizedCritique {
  /** True only when every score is a real in-range (0-10) provider number. */
  usable: boolean;
  scores: Partial<Record<CritiqueScoreKey, number>>;
  missingScores: CritiqueScoreKey[];
  strangerSummary: string;
  pictureReview: string;
  soundReview: string;
  suggestedFix: string;
  repairs: string[];
}

/**
 * "8", "8/10", 8.5 -> 8/8/8.5. Anything else is missing, never guessed.
 * Batch 28 (defect 3): scores live on a 0-10 scale, so out-of-range
 * values (99, -5, "85", 999) are corrupt provider output and return
 * null — never clamped, because clamping 99 to 10 invents a perfect
 * score and one corrupt reply would inflate every downstream average.
 */
export function coerceCritiqueScore(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) {
    return v >= 0 && v <= 10 ? v : null;
  }
  if (typeof v === 'string') {
    const m = v.trim().match(/^(\d+(?:\.\d+)?)\s*(?:\/\s*10)?$/);
    if (m) {
      const n = Number(m[1]);
      return n >= 0 && n <= 10 ? n : null;
    }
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
  // Batch 54: a critique carrying sensitive/injection/guarantee/
  // clearance/invisible text (or a forbidden key) is unusable and its
  // scores are withheld too — an injected all-9s critique must not
  // feed any average. Text is never echoed in the repair note.
  if (payloadUnsafe(raw)) {
    return {
      ...base,
      repairs: [...repairs, 'Stage 4 critique contained sensitive/injection/guarantee/clearance or invisible text, or a forbidden key — critique and scores withheld fail-closed.'],
    };
  }
  const obj = unwrapWrapper(raw, [...CRITIQUE_SCORE_KEYS], repairs);
  // Scores nested under {scores:{...}} is a common drift.
  const scoreSource = isRecord(obj.scores) ? { ...obj, ...obj.scores } : obj;
  if (isRecord(obj.scores)) repairs.push('Stage 4 scores arrived nested under "scores"; read them from there.');

  const scores: Partial<Record<CritiqueScoreKey, number>> = {};
  const missingScores: CritiqueScoreKey[] = [];
  for (const key of CRITIQUE_SCORE_KEYS) {
    const v = coerceCritiqueScore(scoreSource[key]);
    if (v === null) {
      missingScores.push(key);
      const rawScore = scoreSource[key];
      if (
        (typeof rawScore === 'number' && Number.isFinite(rawScore)) ||
        (typeof rawScore === 'string' && /^\d+(?:\.\d+)?\s*(?:\/\s*10)?$/.test(rawScore.trim()))
      ) {
        repairs.push(
          `Stage 4 ${key} arrived out of range ("${String(rawScore)}" on a 0-10 scale); treated as missing, not clamped.`
        );
      }
    } else {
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
