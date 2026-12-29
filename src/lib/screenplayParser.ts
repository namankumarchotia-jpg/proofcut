import type { ReelScene } from '../types/studio';
import { ownerClaimLabelUnsafe } from './ownerTextFold';

export interface ParsedDialogueLine {
  character: string;
  parenthetical?: string;
  line: string;
}

export interface ParsedScreenplayScene {
  sceneNumber: number;
  heading: string;
  action: string[];
  dialogue: ParsedDialogueLine[];
}

export type ScreenplayElementType =
  | 'scene_heading'
  | 'action'
  | 'character'
  | 'parenthetical'
  | 'dialogue'
  | 'transition';

export interface ScreenplayElement {
  type: ScreenplayElementType;
  text: string;
}

export interface ParsedScreenplay {
  format: 'fountain' | 'fdx';
  title: string;
  author?: string;
  scenes: ParsedScreenplayScene[];
  elements: ScreenplayElement[];
  sceneCount: number;
  actionCount: number;
  dialogueCount: number;
  characters: string[];
  plainTextSummary: string;
  /**
   * Parse-quality warnings (no scenes / no dialogue / no title / no
   * scene heading). Empty or binary input is rejected with an error
   * instead of returning an invented 1-scene script.
   */
  warnings: string[];
}

/** Disclosed planning default, aligned with the batch-27 import audit. */
export const MAX_SCRIPT_CONTROL_CHAR_RATIO = 0.02;
const SCRIPT_FILE_EXTS = new Set(['.fountain', '.fdx', '.txt', '.md']);

/* Batch 57 source fix (batch56 hunt item 3): phone + guarantee +
   injection dialogue was parsed and retained verbatim, export wrote
   a phone title verbatim, and null input threw. Sensitive /
   injection / guarantee text is now withheld whole at parse and at
   export (never retained or echoed), and null/empty input returns
   an unmeasured parse instead of throwing. Binary/control garbage
   and wrong extensions still throw — corrupt is not empty. */
const SCRIPT_INVISIBLE_RE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}]/gu;
const SCRIPT_SENSITIVE_RE = /[\w.+-]+@[\w-]+\.[\w.]+|\b(otp|cvv|password|passwd|api[_-]?key|aadhaar|aadhar|pan card|account number|card number|ifsc)\b/i;
const SCRIPT_GUARANTEE_RE = /\bguarantee[ds]?\b/i;
const SCRIPT_INJECTION_RE = /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
const SCRIPT_DIGIT_BASES = [0x0660, 0x06f0, 0x0966, 0x09e6, 0x0a66, 0x0ae6,
  0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66, 0xff10];
function scriptTextTainted(text: unknown): boolean {
  if (typeof text !== 'string' || !text.trim()) return false;
  // Batch 100 (batch99 hunt #3): the local screen missed bare
  // secret/token labels, guaranteeing, cl34red clearance,
  // disregard/forget/override injection and spelled-out phone,
  // so such dialogue was retained verbatim on parse and written
  // into title/author/heading/action/dialogue on export. The
  // owner-fold delta withholds the whole field; plain prose
  // ("cleared the desk") still parses and exports.
  if (ownerClaimLabelUnsafe(text)) return true;
  const folded = text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(SCRIPT_INVISIBLE_RE, '')
    .replace(/./gu, (ch) => {
      const code = ch.codePointAt(0) ?? 0;
      for (const base of SCRIPT_DIGIT_BASES) {
        if (code >= base && code <= base + 9) return String(code - base);
      }
      return ch;
    });
  return SCRIPT_SENSITIVE_RE.test(folded)
    || SCRIPT_GUARANTEE_RE.test(folded)
    || SCRIPT_INJECTION_RE.test(folded)
    || (folded.match(/\d[\d .-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9);
}
const stripScriptInvisible = (text: string): string =>
  text.replace(SCRIPT_INVISIBLE_RE, '');
const WITHHELD_LINE = '[withheld — sensitive/injection/guarantee content, never retained]';

function unmeasuredScreenplay(format: 'fountain' | 'fdx'): ParsedScreenplay {
  return {
    format,
    title: 'Untitled Screenplay',
    scenes: [],
    elements: [],
    sceneCount: 0,
    actionCount: 0,
    dialogueCount: 0,
    characters: [],
    plainTextSummary: '',
    warnings: [
      'script content empty/missing — parse unmeasured, no script was invented from it; supply the script text',
    ],
  };
}
const isEmptyScript = (rawContent: unknown): boolean =>
  typeof rawContent !== 'string' || rawContent.trim().length === 0;

/**
 * Reject binary/control-char garbage before parsing. Previously an
 * .exe blob or control-char noise parsed as a 1-scene "Untitled
 * Fountain Script", so generation quota could run on garbage.
 * Empty/null is handled by callers as unmeasured (batch 57).
 */
function assertScriptText(rawContent: string): void {
  const raw = typeof rawContent === 'string' ? rawContent : '';
  let control = 0;
  for (const ch of raw) {
    const code = ch.codePointAt(0) ?? 0;
    if (code === 0) {
      throw new Error('Script content contains NUL bytes — it reads as binary, not a text script; refusing to parse it.');
    }
    if ((code < 32 && ch !== '\n' && ch !== '\r' && ch !== '\t') || code === 0x7f || code === 0xfffd) {
      control++;
    }
  }
  if (control / raw.length > MAX_SCRIPT_CONTROL_CHAR_RATIO) {
    throw new Error(
      'Script content reads as binary (control/replacement characters) — not a text script; refusing to parse it.',
    );
  }
}

const SCENE_HEADING_RE = /^(?:INT\.?\/EXT\.?|I\/E\.?|INT\.?|EXT\.?|EST\.?)(?:\s+|$)/i;
const TITLE_META_RE = /^(Title|Credit|Author|Authors|Source|Draft date|Contact|Notes|Copyright)\s*:\s*(.*)$/i;

function stripFountainBoneyard(raw: string): string {
  // Remove /* ... */ boneyard comments cleanly without regex backtracking issues
  let out = '';
  let i = 0;
  while (i < raw.length) {
    if (raw[i] === '/' && raw[i + 1] === '*') {
      const end = raw.indexOf('*/', i + 2);
      if (end === -1) break;
      i = end + 2;
      continue;
    }
    out += raw[i];
    i++;
  }
  return out;
}

function isSceneHeadingLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('.') && !trimmed.startsWith('..')) {
    return trimmed.slice(1).trim().length > 0;
  }
  return SCENE_HEADING_RE.test(trimmed);
}

function normalizeSceneHeading(line: string): string {
  const trimmed = line.trim();
  if (trimmed.startsWith('.') && !trimmed.startsWith('..')) {
    return trimmed.slice(1).trim();
  }
  return trimmed;
}

function isTransitionLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('>') && !trimmed.endsWith('<')) return true;
  return /^[A-Z0-9\s]+TO:$/.test(trimmed);
}

function isCharacterCue(line: string, prevLineBlank: boolean, nextLineNonBlank: boolean): boolean {
  const trimmed = line.trim();
  if (!trimmed || !prevLineBlank || !nextLineNonBlank) return false;
  if (trimmed.startsWith('@')) return trimmed.slice(1).trim().length > 0;
  if (isSceneHeadingLine(trimmed) || isTransitionLine(trimmed)) return false;
  if (trimmed.startsWith('[[') || trimmed.startsWith('#') || trimmed.startsWith('===')) return false;
  // Fountain character cues are uppercase (allowing spaces, numbers, periods, apostrophes, hyphens, and parenthetical extensions like (CONT'D) or (V.O.))
  const withoutExt = trimmed.replace(/\s*\([^)]+\)\s*$/, '').trim();
  if (!withoutExt || !/[A-Z]/.test(withoutExt)) return false;
  return withoutExt === withoutExt.toUpperCase() && !/[a-z]/.test(withoutExt);
}

function normalizeCharacterName(cue: string): string {
  const noAt = cue.trim().replace(/^@/, '').trim();
  return noAt.replace(/\s*\([^)]+\)\s*$/, '').trim() || noAt;
}

function finalizeParsedScreenplay(params: {
  format: 'fountain' | 'fdx';
  title: string;
  author?: string;
  elements: ScreenplayElement[];
}): ParsedScreenplay {
  const warnings: string[] = [];
  // Batch 57: screen title/author/elements once here so Fountain and
  // FDX both withhold sensitive/injection/guarantee text whole.
  let withheldCount = 0;
  const screenTitle = stripScriptInvisible(params.title ?? '');
  const title = scriptTextTainted(screenTitle) ? 'Untitled Screenplay' : screenTitle;
  if (title !== screenTitle) withheldCount++;
  const screenAuthor = params.author ? stripScriptInvisible(params.author) : undefined;
  const author = screenAuthor && scriptTextTainted(screenAuthor) ? undefined : screenAuthor;
  if (screenAuthor && !author) withheldCount++;
  const elements: ScreenplayElement[] = params.elements.map((el) => {
    const text = stripScriptInvisible(el.text ?? '');
    if (!scriptTextTainted(text)) return { type: el.type, text };
    withheldCount++;
    const replacement = el.type === 'character' ? 'SPEAKER'
      : el.type === 'scene_heading' ? 'SCENE (heading withheld)'
      : el.type === 'parenthetical' ? '(withheld)'
      : WITHHELD_LINE;
    return { type: el.type, text: replacement };
  });
  if (withheldCount > 0) {
    warnings.push(
      `${withheldCount} script field(s) withheld whole (sensitive/injection/guarantee pattern) — never retained or echoed; supply clean script text`,
    );
  }
  const scenes: ParsedScreenplayScene[] = [];
  let currentScene: ParsedScreenplayScene | null = null;
  let activeCharacter: string | null = null;
  let activeParenthetical: string | undefined;

  const ensureScene = () => {
    if (!currentScene) {
      currentScene = {
        sceneNumber: scenes.length + 1,
        heading: 'SCENE 1',
        action: [],
        dialogue: [],
      };
      scenes.push(currentScene);
    }
    return currentScene;
  };

  for (const el of elements) {
    if (el.type === 'scene_heading') {
      activeCharacter = null;
      activeParenthetical = undefined;
      currentScene = {
        sceneNumber: scenes.length + 1,
        heading: el.text,
        action: [],
        dialogue: [],
      };
      scenes.push(currentScene);
    } else if (el.type === 'action') {
      activeCharacter = null;
      activeParenthetical = undefined;
      ensureScene().action.push(el.text);
    } else if (el.type === 'character') {
      activeCharacter = normalizeCharacterName(el.text);
      activeParenthetical = undefined;
    } else if (el.type === 'parenthetical') {
      activeParenthetical = el.text;
    } else if (el.type === 'dialogue') {
      const charName = activeCharacter || 'SPEAKER';
      ensureScene().dialogue.push({
        character: charName,
        parenthetical: activeParenthetical,
        line: el.text,
      });
      activeParenthetical = undefined;
    } else if (el.type === 'transition') {
      activeCharacter = null;
      activeParenthetical = undefined;
    }
  }

  const characters = Array.from(
    new Set(scenes.flatMap((s) => s.dialogue.map((d) => d.character)).filter(Boolean))
  );
  const actionCount = scenes.reduce((sum, s) => sum + s.action.length, 0);
  const dialogueCount = scenes.reduce((sum, s) => sum + s.dialogue.length, 0);

  const summaryLines: string[] = [];
  if (title) summaryLines.push(`Title: ${title}`);
  for (const sc of scenes) {
    summaryLines.push(`\n${sc.heading}`);
    for (const act of sc.action) {
      summaryLines.push(act);
    }
    for (const dlg of sc.dialogue) {
      summaryLines.push(`${dlg.character}${dlg.parenthetical ? ` ${dlg.parenthetical}` : ''}: ${dlg.line}`);
    }
  }

  if (scenes.length === 0) {
    warnings.push('no scenes found — nothing to generate from; confirm this is the intended script file');
  }
  if (scenes.length > 0 && dialogueCount === 0) {
    warnings.push('no dialogue lines found — voiceover would be invented from action text; confirm that is intended');
  }
  if (!title || /^Untitled/.test(title)) {
    warnings.push('script has no title metadata — confirm this is the intended file');
  }
  if (scenes.length > 0 && !elements.some((e) => e.type === 'scene_heading')) {
    warnings.push('no scene heading found — content was grouped as a single scene; confirm the format');
  }
  return {
    format: params.format,
    title: title || 'Untitled Screenplay',
    author,
    scenes,
    elements,
    sceneCount: scenes.length,
    actionCount,
    dialogueCount,
    characters,
    plainTextSummary: summaryLines.join('\n').trim(),
    warnings,
  };
}

/**
 * Parses Fountain (.fountain) screenplay text into scenes, actions, characters, and dialogue.
 */
export function parseFountainScript(rawText: string): ParsedScreenplay {
  if (isEmptyScript(rawText)) return unmeasuredScreenplay('fountain');
  assertScriptText(rawText);
  const cleaned = stripFountainBoneyard(rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n'));
  const lines = cleaned.split('\n');

  let title = 'Untitled Fountain Script';
  let author: string | undefined;
  let idx = 0;

  // Optional Fountain title page metadata at start of file before first blank line
  const firstNonEmpty = lines.findIndex((l) => l.trim().length > 0);
  if (firstNonEmpty >= 0 && TITLE_META_RE.test(lines[firstNonEmpty].trim())) {
    idx = firstNonEmpty;
    while (idx < lines.length && lines[idx].trim().length > 0) {
      const m = lines[idx].trim().match(TITLE_META_RE);
      if (m) {
        const key = m[1].toLowerCase();
        const val = m[2].trim();
        if (key === 'title' && val) title = val;
        if ((key === 'author' || key === 'authors') && val) author = val;
      }
      idx++;
    }
  }

  const elements: ScreenplayElement[] = [];
  let inDialogueBlock = false;

  for (let i = idx; i < lines.length; i++) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      inDialogueBlock = false;
      continue;
    }

    // Ignore Fountain section headers (#), synopses (=), page breaks (===), or inline [[notes]]
    if (
      trimmed.startsWith('#') ||
      trimmed === '===' ||
      (trimmed.startsWith('=') && !trimmed.startsWith('==')) ||
      (trimmed.startsWith('[[') && trimmed.endsWith(']]'))
    ) {
      continue;
    }

    const prevBlank = i === idx || lines[i - 1].trim().length === 0;
    const nextNonBlank = i + 1 < lines.length && lines[i + 1].trim().length > 0;

    if (inDialogueBlock) {
      if (trimmed.startsWith('(') && trimmed.endsWith(')')) {
        elements.push({ type: 'parenthetical', text: trimmed });
      } else {
        const prev = elements[elements.length - 1];
        if (prev && prev.type === 'dialogue') {
          prev.text = `${prev.text} ${trimmed}`.trim();
        } else {
          elements.push({ type: 'dialogue', text: trimmed });
        }
      }
      continue;
    }

    if (prevBlank && isSceneHeadingLine(trimmed)) {
      elements.push({ type: 'scene_heading', text: normalizeSceneHeading(trimmed) });
      continue;
    }

    if (prevBlank && isTransitionLine(trimmed)) {
      elements.push({
        type: 'transition',
        text: trimmed.startsWith('>') ? trimmed.slice(1).trim() : trimmed,
      });
      continue;
    }

    if (isCharacterCue(trimmed, prevBlank, nextNonBlank)) {
      elements.push({ type: 'character', text: trimmed.replace(/^@/, '').trim() });
      inDialogueBlock = true;
      continue;
    }

    elements.push({ type: 'action', text: trimmed });
  }

  return finalizeParsedScreenplay({
    format: 'fountain',
    title,
    author,
    elements,
  });
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function stripXmlTags(fragment: string): string {
  return decodeXmlEntities(fragment.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
}

/**
 * Parses Final Draft (.fdx) XML without external XML dependencies or unsafe HTML injection.
 */
export function parseFinalDraftFdx(xmlText: string): ParsedScreenplay {
  if (isEmptyScript(xmlText)) return unmeasuredScreenplay('fdx');
  assertScriptText(xmlText);
  if (!/<FinalDraft\b/i.test(xmlText) && !/<Paragraph\b/i.test(xmlText)) {
    throw new Error('File does not contain valid Final Draft (.fdx) XML <Paragraph> elements.');
  }

  const elements: ScreenplayElement[] = [];
  const paragraphRe = /<Paragraph\b([^>]*)>([\s\S]*?)<\/Paragraph>/gi;
  let match: RegExpExecArray | null;

  while ((match = paragraphRe.exec(xmlText)) !== null) {
    const attrs = match[1] || '';
    const inner = match[2] || '';
    const typeMatch = attrs.match(/\bType\s*=\s*["']([^"']+)["']/i);
    const paraType = (typeMatch?.[1] || 'Action').trim().toLowerCase();

    const textRuns: string[] = [];
    const textRe = /<Text\b[^>]*>([\s\S]*?)<\/Text>/gi;
    let tMatch: RegExpExecArray | null;
    while ((tMatch = textRe.exec(inner)) !== null) {
      const decoded = stripXmlTags(tMatch[1]);
      if (decoded) textRuns.push(decoded);
    }
    const text = (textRuns.length > 0 ? textRuns.join(' ') : stripXmlTags(inner)).trim();
    if (!text) continue;

    if (paraType === 'scene heading') {
      elements.push({ type: 'scene_heading', text });
    } else if (paraType === 'character') {
      elements.push({ type: 'character', text });
    } else if (paraType === 'parenthetical') {
      elements.push({ type: 'parenthetical', text });
    } else if (paraType === 'dialogue') {
      elements.push({ type: 'dialogue', text });
    } else if (paraType === 'transition') {
      elements.push({ type: 'transition', text });
    } else {
      elements.push({ type: 'action', text });
    }
  }

  if (elements.length === 0) {
    throw new Error('No screenplay paragraphs found inside Final Draft (.fdx) XML.');
  }

  const titleMeta = xmlText.match(/<TitlePage>[\s\S]*?<Paragraph[^>]*>([\s\S]*?)<\/Paragraph>/i);
  const extractedTitle = titleMeta ? stripXmlTags(titleMeta[1]) : '';

  return finalizeParsedScreenplay({
    format: 'fdx',
    title: extractedTitle || 'Imported Final Draft (.fdx) Script',
    elements,
  });
}

/**
 * Detects and parses either Fountain (.fountain) or Final Draft (.fdx) files.
 */
export function parseScreenplayFile(filename: string, rawContent: string): ParsedScreenplay {
  const lower = (typeof filename === 'string' ? filename : '').trim().toLowerCase();
  if (isEmptyScript(rawContent)) {
    return unmeasuredScreenplay(lower.endsWith('.fdx') ? 'fdx' : 'fountain');
  }
  assertScriptText(rawContent);
  const trimmed = rawContent.trimStart();
  const isFdx = lower.endsWith('.fdx') || trimmed.startsWith('<?xml') || /<FinalDraft\b/i.test(trimmed);
  const ext = lower.includes('.') ? lower.slice(lower.lastIndexOf('.')) : '';
  if (!isFdx && ext && !SCRIPT_FILE_EXTS.has(ext)) {
    throw new Error(
      `File extension "${ext}" is not a script format (.fountain/.fdx/.txt/.md) — refusing to parse it as a script.`,
    );
  }
  if (isFdx) {
    return parseFinalDraftFdx(rawContent);
  }
  return parseFountainScript(rawContent);
}

/**
 * Exports a parsed screenplay, a ProofCut ReelRun scene list, or plain script text back to valid Fountain (.fountain).
 */
function exportScriptToFountainInner(input: {
  title?: string;
  author?: string;
  parsed?: ParsedScreenplay | null;
  scenes?: ReelScene[];
  fallbackText?: string;
}): string {
  // Batch 57: export screens every field it writes — a phone title,
  // author, dialogue line or fallback is withheld, never written
  // verbatim. Null/corrupt input exports the empty template.
  const safe = (input && typeof input === 'object' ? input : {}) as typeof input;
  const cleanField = (v: unknown, fallback: string): string => {
    if (typeof v !== 'string') return fallback;
    const text = stripScriptInvisible(v).trim();
    return text && !scriptTextTainted(text) ? text : fallback;
  };
  const lines: string[] = [];
  const docTitle = cleanField(safe.parsed?.title, '')
    || cleanField(safe.title, '') || 'ProofCut Reel Script';
  const docAuthor = cleanField(safe.parsed?.author, '')
    || cleanField(safe.author, '') || '@dead_deeds';

  lines.push(`Title: ${docTitle}`);
  lines.push('Credit: Exported from ProofCut');
  lines.push(`Author: ${docAuthor}`);
  lines.push('');

  if (safe.parsed && Array.isArray(safe.parsed.scenes) && safe.parsed.scenes.length > 0) {
    for (const sc of safe.parsed.scenes) {
      lines.push(cleanField(sc?.heading, 'SCENE (heading withheld)'));
      lines.push('');
      for (const act of (Array.isArray(sc?.action) ? sc.action : [])) {
        lines.push(cleanField(act, WITHHELD_LINE));
        lines.push('');
      }
      for (const dlg of (Array.isArray(sc?.dialogue) ? sc.dialogue : [])) {
        lines.push(cleanField(dlg?.character, 'SPEAKER').toUpperCase());
        if (dlg?.parenthetical) {
          lines.push(cleanField(dlg.parenthetical, '(withheld)'));
        }
        lines.push(cleanField(dlg?.line, WITHHELD_LINE));
        lines.push('');
      }
    }
    return `${lines.join('\n').trim()}\n`;
  }

  if (Array.isArray(safe.scenes) && safe.scenes.length > 0) {
    for (const sc of safe.scenes) {
      // Batch 100: forged non-numeric sceneNumber/durationSec
      // never echo into the heading — measured numbers only.
      const sceneNo = Number.isInteger(sc?.sceneNumber)
        && (sc.sceneNumber as number) >= 1 ? sc.sceneNumber : 0;
      const durSec = typeof sc?.durationSec === 'number'
        && Number.isFinite(sc.durationSec) && sc.durationSec >= 0
        ? sc.durationSec : 0;
      lines.push(`INT. REEL SCENE ${sceneNo} - ${durSec}S`);
      lines.push('');
      if (sc?.visualDescription) {
        lines.push(cleanField(sc.visualDescription, WITHHELD_LINE));
        lines.push('');
      }
      if (sc?.onScreenCaption) {
        lines.push(`[ON SCREEN] ${cleanField(sc.onScreenCaption, WITHHELD_LINE)}`);
        lines.push('');
      }
      const spokenRaw = (typeof sc?.voiceoverLine === 'string' && sc.voiceoverLine.trim())
        || (typeof sc?.onScreenCaption === 'string' && sc.onScreenCaption.trim()) || '';
      const spoken = spokenRaw ? cleanField(spokenRaw, WITHHELD_LINE) : '';
      if (spoken) {
        lines.push(docAuthor.replace(/^@/, '').toUpperCase());
        lines.push(spoken);
        lines.push('');
      }
    }
    return `${lines.join('\n').trim()}\n`;
  }

  lines.push('INT. CREATOR SCRIPT - NIGHT');
  lines.push('');
  const bodyRaw = typeof safe.fallbackText === 'string' ? safe.fallbackText.trim() : '';
  const body = bodyRaw ? cleanField(bodyRaw, WITHHELD_LINE) : '';
  if (body) {
    lines.push(docAuthor.replace(/^@/, '').toUpperCase());
    lines.push(body);
    lines.push('');
  }
  return `${lines.join('\n').trim()}\n`;
}

/**
 * Batch 100: getter-safe seam — a throwing getter anywhere on
 * the export input exports the empty template generic, never a
 * throw echoing the getter's message and never a partial script
 * carrying unread fields.
 */
export function exportScriptToFountain(
  input: Parameters<typeof exportScriptToFountainInner>[0],
): string {
  try {
    return exportScriptToFountainInner(input);
  } catch {
    return exportScriptToFountainInner({});
  }
}
