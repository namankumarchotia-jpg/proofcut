import type { ReelScene } from '../types/studio';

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

  for (const el of params.elements) {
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
  if (params.title) summaryLines.push(`Title: ${params.title}`);
  for (const sc of scenes) {
    summaryLines.push(`\n${sc.heading}`);
    for (const act of sc.action) {
      summaryLines.push(act);
    }
    for (const dlg of sc.dialogue) {
      summaryLines.push(`${dlg.character}${dlg.parenthetical ? ` ${dlg.parenthetical}` : ''}: ${dlg.line}`);
    }
  }

  return {
    format: params.format,
    title: params.title || 'Untitled Screenplay',
    author: params.author,
    scenes,
    elements: params.elements,
    sceneCount: scenes.length,
    actionCount,
    dialogueCount,
    characters,
    plainTextSummary: summaryLines.join('\n').trim(),
  };
}

/**
 * Parses Fountain (.fountain) screenplay text into scenes, actions, characters, and dialogue.
 */
export function parseFountainScript(rawText: string): ParsedScreenplay {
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
  const lower = filename.trim().toLowerCase();
  const trimmed = rawContent.trimStart();
  if (lower.endsWith('.fdx') || trimmed.startsWith('<?xml') || /<FinalDraft\b/i.test(trimmed)) {
    return parseFinalDraftFdx(rawContent);
  }
  return parseFountainScript(rawContent);
}

/**
 * Exports a parsed screenplay, a ProofCut ReelRun scene list, or plain script text back to valid Fountain (.fountain).
 */
export function exportScriptToFountain(input: {
  title?: string;
  author?: string;
  parsed?: ParsedScreenplay | null;
  scenes?: ReelScene[];
  fallbackText?: string;
}): string {
  const lines: string[] = [];
  const docTitle = input.parsed?.title || input.title?.trim() || 'ProofCut Reel Script';
  const docAuthor = input.parsed?.author || input.author?.trim() || '@dead_deeds';

  lines.push(`Title: ${docTitle}`);
  lines.push('Credit: Exported from ProofCut');
  lines.push(`Author: ${docAuthor}`);
  lines.push('');

  if (input.parsed && input.parsed.scenes.length > 0) {
    for (const sc of input.parsed.scenes) {
      lines.push(sc.heading);
      lines.push('');
      for (const act of sc.action) {
        lines.push(act);
        lines.push('');
      }
      for (const dlg of sc.dialogue) {
        lines.push(dlg.character.toUpperCase());
        if (dlg.parenthetical) {
          lines.push(dlg.parenthetical);
        }
        lines.push(dlg.line);
        lines.push('');
      }
    }
    return `${lines.join('\n').trim()}\n`;
  }

  if (input.scenes && input.scenes.length > 0) {
    for (const sc of input.scenes) {
      lines.push(`INT. REEL SCENE ${sc.sceneNumber} - ${sc.durationSec}S`);
      lines.push('');
      if (sc.visualDescription) {
        lines.push(sc.visualDescription);
        lines.push('');
      }
      if (sc.onScreenCaption) {
        lines.push(`[ON SCREEN] ${sc.onScreenCaption}`);
        lines.push('');
      }
      const spoken = sc.voiceoverLine?.trim() || sc.onScreenCaption?.trim();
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
  const body = (input.fallbackText || '').trim();
  if (body) {
    lines.push(docAuthor.replace(/^@/, '').toUpperCase());
    lines.push(body);
    lines.push('');
  }
  return `${lines.join('\n').trim()}\n`;
}
