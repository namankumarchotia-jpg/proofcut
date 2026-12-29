/**
 * Editable timeline export (batch 21, workstream D, 14 Dec 2026).
 *
 * The Billu-mode deliverable beyond a rendered video: a timeline
 * the buyer can open and keep editing.
 * - Premiere Pro: FCP7 XML (xmeml v4) — V1 footage, V2 editable
 *   caption text generators, A1 voice, A2 music, sequence markers
 *   per scene (role + licence + placeholder state).
 * - After Effects: JSON project spec (comp / layers / keyframes /
 *   markers) plus a deterministic ExtendScript (.jsx) that builds
 *   the comp from the embedded spec.
 *
 * Deterministic: same input → byte-identical output (no Date.now,
 * no randomness; exportedAt only when the caller supplies it).
 * Escaping is correct for XML text/attributes and for the JSX
 * string embedding. Licence/source is recorded per clip in both
 * formats; unknown licence is forced commercialAllowed=false.
 * Placeholders export as clearly-named offline/placeholder clips
 * with the shot instruction in the marker/comment — never dressed
 * up as real footage. Approval gate travels with the export:
 * approvalRequired true, autoPublish false.
 */
import {
  type CaptionAnimationClass,
  type CaptionPosition,
  type RecreationPlan,
  type SceneRole,
  type VisualRung,
} from './referenceReel';

import { CLEARANCE_CLAIM_SOURCE } from './proofCard';
import { hasHardLicenceRestriction } from './licenceRules';
import { ownerSecretTokenLabelHit } from './ownerTextFold';

/** Batch 120: scene-list cap; over-cap exports reject generic. */
export const TIMELINE_EXPORT_MAX_SCENES = 200;

export interface TimelineClipInput {
  durationSec: number;
  role?: SceneRole | string;
  captionText?: string;
  spokenLine?: string;
  captionPosition?: CaptionPosition;
  captionAnimationClass?: CaptionAnimationClass;
  captionIsPlaceholder?: boolean;
  visual?: {
    rung?: VisualRung;
    assetId?: string | null;
    title?: string | null;
    filePath?: string | null;
    source?: string | null;
    licence?: string;
    commercialAllowed?: boolean;
    isPlaceholder?: boolean;
    placeholderInstruction?: string | null;
  };
}

export interface TimelineExportInput {
  title: string;
  fps?: number;
  width?: number;
  height?: number;
  scenes: TimelineClipInput[];
  voice?: {
    title?: string;
    filePath?: string | null;
    source?: string;
    licence?: string;
    commercialAllowed?: boolean;
  } | null;
  music?: {
    assetId?: string | null;
    title?: string | null;
    filePath?: string | null;
    source?: string | null;
    licence?: string;
    commercialAllowed?: boolean;
    bpm?: number | null;
    isPlaceholder?: boolean;
    note?: string;
  } | null;
  /** Beat times for marker track; empty/absent = no beat markers. */
  beatTimesSec?: number[];
  /** Caller-supplied only; omitted from output when absent. */
  exportedAt?: string;
  referenceNote?: string;
}

export interface LicenceLedgerEntry {
  sceneIndex: number | null;
  kind: 'video' | 'music' | 'voice';
  assetId: string | null;
  title: string | null;
  source: string | null;
  licence: string;
  commercialAllowed: boolean;
  rung: string | null;
  isPlaceholder: boolean;
}

export interface TimelineExportMeta {
  title: string;
  fps: number;
  width: number;
  height: number;
  totalDurationSec: number;
  totalFrames: number;
  sceneCount: number;
  licenceLedger: LicenceLedgerEntry[];
  placeholders: string[];
  disclosures: string[];
  /** Batch 35: corrupt input rejected/corrected at source; non-empty = do not approve the export as-is. */
  inputProblems: string[];
  approvalRequired: true;
  autoPublish: false;
  exportedAt: string | null;
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;

// Batch 54 owner fix (batch53 hunt #3): phone/traversal/clearance
// prose rode into Premiere XML / AE spec verbatim and an empty
// 0-duration sequence exported as a deliverable. Now: sensitive/
// injection/guarantee/clearance/invisible text is screened out of
// every exported field (inputProblems records it, text withheld,
// never echoed), clearance prose is not licence evidence (licence
// unknown, commercialAllowed false), traversal/encoded-traversal/
// sensitive file paths are rejected to placeholder, xmlEscape
// strips control/bidi and withholds unsafe text, and an export
// with no surviving scenes is rejected (throws) instead of
// shipping an empty sequence. Approval gate unchanged.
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
// Batch 120 (batch119 hunt #3): secret/token label+code needs
// no colon/equals — belt the owner fold's label screen incl.
// squashed/leet forms (secret_hunter2, s3cret, tokenabc123,
// "secret hunter2") so such title/caption/visual/music text
// withholds generic instead of exporting verbatim. Overlapping
// windows keep the bounded fold honest on long xmlEscape input.
// Bare secret/token noun prose and clean CC-BY 4.0 pass,
// licence verbatim, never cleared.
function secretTokenLabelHit(text: string): boolean {
  const WINDOW = 8000;
  const STEP = 7000;
  for (let at = 0; at < text.length; at += STEP) {
    if (ownerSecretTokenLabelHit(text.slice(at, at + WINDOW))) {
      return true;
    }
    if (at + WINDOW >= text.length) break;
  }
  return false;
}
function sensitiveHit(text: string): boolean {
  const folded = normalizeDigits(text);
  return secretTokenLabelHit(text)
    || /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || SPELLED_PHONE.test(text)
    || CREDENTIAL.test(text)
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

function cleanText(value: unknown, maxChars: number): string {
  if (typeof value !== 'string') return '';
  const cleaned = value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, maxChars);
  // Batch 54: unsafe text never reaches XML/AE output.
  return unsafeText(cleaned) ? '' : cleaned;
}
/** Record an inputProblem when a raw field carries unsafe text. */
function screenProblem(value: unknown, label: string, problems: string[]): void {
  if (typeof value === 'string' && value.trim() && unsafeText(value)) {
    problems.push(`${label} contained sensitive/injection/guarantee/clearance/invisible text — withheld from the export, not echoed`);
  }
}

// Batch 35 (batch34 hunt): "--" in referenceNote/exportedAt broke
// the XML comment, garbage captionPosition prototype-read the
// anchor map, restrictive licences kept commercialAllowed=true,
// corrupt durations clamped to invented 0.1s scenes, and licence
// truncation at 200 chars could cut off an "unknown" tail.
const INVISIBLE_TEXT = /[\u00ad\u034f\u061c\u180b-\u180f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\uffa0]/;
const CAPTION_POSITIONS = new Set(['top', 'center', 'lower_third', 'bottom', 'unknown']);
const CAPTION_ANIMS = new Set(['pop', 'mask_rise', 'word_stagger', 'karaoke', 'typewriter', 'static', 'unknown']);
function xmlCommentSafe(text: string): string {
  // XML comments must not contain "--" or end in "-".
  return text.replace(/-{2,}/g, '- -').replace(/-$/, '- ');
}
function cleanLicence(value: unknown, label: string, problems: string[]): string {
  if (value !== undefined && typeof value !== 'string') {
    problems.push(`${label} licence must be a string`);
    return 'licence unknown';
  }
  const licence = typeof value === 'string'
    ? value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim()
    : '';
  // Batch 54: clearance prose ("licence cleared", "commercial use
  // allowed") is a claim, not evidence; sensitive/injection/guarantee/
  // invisible licence text likewise. Withheld as licence unknown —
  // commercialAllowed then forces false, never cleared.
  if (licence && unsafeText(licence)) {
    problems.push(`${label} licence contained clearance/sensitive/injection/guarantee/invisible prose — withheld as licence unknown (clearance needs evidence, not prose), commercial use not allowed`);
    return 'licence unknown';
  }
  if (licence.length > 2000) {
    // Batch 62 (batch61 hunt #2): reject as unknown, never
    // truncate — slicing at the cap cut a restrictive tail
    // ("...non-commercial") off a permissive head and the
    // truncated label still read commercialAllowed:true.
    problems.push(`${label} licence is ${licence.length} chars — over the 2000-char verbatim cap; rejected as licence unknown, not truncated (a restrictive tail must not be cut away), commercial use not allowed`);
    return 'licence unknown';
  }
  return licence || 'licence unknown';
}
/** Batch 94: evidence that a licence claim is bound to a real asset. */
function licenceEvidencePresent(evidence: unknown): boolean {
  if (!evidence || typeof evidence !== 'object') return false;
  const e = evidence as Record<string, unknown>;
  return [e.source, e.assetId].some(
    (v) => typeof v === 'string' && v.trim().length > 0 && !unsafeText(v),
  );
}
function honestCommercialAllowed(
  licence: string,
  claimed: unknown,
  label: string,
  problems: string[],
  evidence?: unknown,
): boolean {
  if (claimed !== undefined && typeof claimed !== 'boolean') {
    problems.push(`${label} commercialAllowed must be a boolean`);
  }
  // Batch 62 (batch61 hunt #2): licenceRules is the one read —
  // the old narrow regex missed ND/no-derivatives/all-rights-
  // reserved/expired/educational/personal-only/do-not-monetize,
  // so a claimed commercialAllowed:true survived into Premiere
  // XML and the AE ledger beside those labels.
  const restrictive = hasHardLicenceRestriction(licence);
  if (claimed === true && restrictive) {
    problems.push(`${label} licence "${licence}" is restrictive/unknown yet commercialAllowed=true — forced false, licence carried verbatim, never cleared`);
    return false;
  }
  // Batch 94 (batch93 hunt): a bare permissive label ("CC0") with
  // no source/asset evidence is a claim, not a licence record —
  // commercialAllowed=true needs evidence bound to the asset.
  // Licence text itself is carried verbatim either way.
  if (claimed === true && !licenceEvidencePresent(evidence)) {
    problems.push(`${label} commercialAllowed=true on a bare licence label with no source/asset evidence — forced false, licence carried verbatim, never cleared`);
    return false;
  }
  return !restrictive && claimed === true;
}
/** Batch 94: sane export clock — 2020..now+5min; 2999 is forged. */
function exportedAtSane(value: unknown): value is string {
  if (typeof value !== 'string' || !value.trim()) return false;
  const t = Date.parse(value);
  return Number.isFinite(t)
    && t >= Date.UTC(2020, 0, 1) && t <= Date.now() + 5 * 60_000;
}
/** Batch 94: music bpm finite in a musical range, else withheld. */
function validBpm(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
    && value >= 30 && value <= 240;
}
function cleanFilePath(value: unknown, label: string, problems: string[]): string | null {
  if (value === undefined || value === null) return null;
  // Batch 54: encoded traversal (%2e%2e, double-encoded), backslash
  // traversal, control/invisible and sensitive paths are rejected
  // too — decoding is only for the check, the path is never rewritten.
  let decoded = typeof value === 'string' ? value : '';
  for (let i = 0; i < 3; i++) {
    try {
      const next = decodeURIComponent(decoded);
      if (next === decoded) break;
      decoded = next;
    } catch { break; }
  }
  // Batch 94 (batch93 hunt): an https path carrying ?token= rode
  // verbatim into Premiere XML, and /etc/passwd exported as a real
  // music track. Now: https URLs must parse with no credentials,
  // query or fragment; local paths must not be system roots, ADS
  // streams or trailing dot/space tricks; every path must name a
  // media file by extension. Rejected paths export as placeholder.
  const MEDIA_EXT = /\.(mp4|mov|mkv|webm|m4v|avi|wav|mp3|m4a|aac|flac|ogg|jpg|jpeg|png|webp|gif)$/i;
  let pathOk = typeof value === 'string' && value.length <= 1024
    && !/[\u0000-\u001f\u007f]/.test(value)
    && !unsafeText(value)
    && !value.split(/[\\/]/).includes('..')
    && !decoded.split(/[\\/]/).includes('..');
  if (pathOk && typeof value === 'string' && /^https:\/\//i.test(value)) {
    try {
      const url = new URL(value);
      pathOk = url.protocol === 'https:' && Boolean(url.hostname)
        && !url.username && !url.password && !url.search && !url.hash
        && MEDIA_EXT.test(url.pathname)
        && !url.pathname.split('/').includes('..');
    } catch { pathOk = false; }
  } else if (pathOk && typeof value === 'string') {
    const segments = value.split(/[\\/]/);
    pathOk = /^(\/|[A-Za-z]:[\\/])/.test(value)
      && MEDIA_EXT.test(value)
      && !/[?#]/.test(value)
      && !/^\/(etc|proc|sys|dev|root)(\/|$)/i.test(decoded)
      && !/^[A-Za-z]:[\\/](windows|system32)(\/|\\|$)/i.test(decoded)
      // ADS stream (x.mp4:evil) — colon only as the drive letter.
      && !segments.some((s, i) => s.includes(':') && !(i === 0 && /^[A-Za-z]:$/.test(s)))
      && !segments.some((s) => /[. ]$/.test(s) && s !== '.' && s !== '..');
  }
  if (!pathOk) {
    problems.push(`${label} filePath must be an absolute local media path or a credential/query-free https media URL without ".." (encoded traversal, system paths, ADS and sensitive/invisible paths rejected) — exported as placeholder, not rewritten into a file:// URL`);
    return null;
  }
  return cleanText(value as string, 1024) || null;
}

/**
 * XML text/attribute escaping. Batch 54: null-safe, strips control
 * and invisible/bidi characters, and withholds unsafe text
 * (sensitive/injection/guarantee/clearance) instead of escaping it
 * into the export verbatim.
 */
export function xmlEscape(value: string): string {
  if (typeof value !== 'string') return '';
  const stripped = value
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\u{E0000}-\u{E007F}]/gu, '');
  if (unsafeText(stripped)) return '[withheld]';
  return stripped
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

interface NormalisedScene {
  index: number;
  role: string;
  startSec: number;
  durationSec: number;
  startFrame: number;
  endFrame: number;
  captionText: string;
  spokenLine: string;
  captionPosition: CaptionPosition;
  captionAnimationClass: CaptionAnimationClass;
  captionIsPlaceholder: boolean;
  visual: Required<NonNullable<TimelineClipInput['visual']>>;
}

interface NormalisedExport {
  meta: TimelineExportMeta;
  scenes: NormalisedScene[];
  beatTimesSec: number[];
  voice: TimelineExportInput['voice'];
  music: TimelineExportInput['music'];
  referenceNote: string;
}

function normalise(input: TimelineExportInput): NormalisedExport {
  // Batch 94: throwing getters fail closed generic, never echoing.
  try {
    return normaliseInner(input);
  } catch (e) {
    // Batch 120: the over-cap scene rejection is already generic.
    if (e instanceof Error
      && e.message.startsWith('Timeline export rejected: scene count')) {
      throw e;
    }
    throw new Error('Timeline export rejected: corrupt input (throwing getter) — withheld, not exported. Supply plain export data and re-export.');
  }
}
function normaliseInner(input: TimelineExportInput): NormalisedExport {
  const disclosures: string[] = [
    'Editable timeline export: captions are editable text, clips keep their licence/source record. Human approval required; nothing auto-publishes.',
  ];
  const placeholders: string[] = [];
  const inputProblems: string[] = [];
  if (!input || typeof input !== 'object') inputProblems.push('timeline export input is not an object');
  if (typeof input?.title !== 'string' || !input.title.trim() || INVISIBLE_TEXT.test(input.title)) {
    inputProblems.push('title must be a non-empty string without invisible characters');
  }
  screenProblem(input?.title, 'title', inputProblems);
  screenProblem(input?.referenceNote, 'referenceNote', inputProblems);
  const title = cleanText(input?.title, 300) || 'ProofCut recreation';
  const fpsRaw = typeof input?.fps === 'number' && Number.isFinite(input.fps)
    ? Math.round(input.fps)
    : 30;
  const fps = [24, 25, 30, 60].includes(fpsRaw) ? fpsRaw : 30;
  if (input?.fps !== undefined && fps !== fpsRaw) {
    disclosures.push(`Unsupported fps ${fpsRaw}; exported at 30.`);
    inputProblems.push('fps is unsupported — exported at 30, not silently');
  }
  for (const f of ['width', 'height'] as const) {
    const v = input?.[f];
    if (v !== undefined && (!Number.isInteger(v) || (v as number) < 16 || (v as number) > 7680 || (v as number) % 2 !== 0)) {
      inputProblems.push(`${f} must be an even integer in 16..7680`);
    }
  }
  const width = clampInt(input?.width, 1080, 16, 7680) & ~1;
  const height = clampInt(input?.height, 1920, 16, 7680) & ~1;
  for (const f of ['referenceNote', 'exportedAt'] as const) {
    const v = input?.[f];
    if (v !== undefined && typeof v !== 'string') inputProblems.push(`${f} must be a string`);
    else if (typeof v === 'string' && v.includes('--')) {
      inputProblems.push(`${f} contains "--" — sanitised in the XML comment so the export stays valid XML`);
    }
  }
  // Batch 94: exportedAt 2999 was accepted verbatim. Sane clock
  // only (2020..now+5min); forged/unparseable is omitted, disclosed.
  if (typeof input?.exportedAt === 'string' && input.exportedAt
    && !exportedAtSane(input.exportedAt)) {
    inputProblems.push('exportedAt is not a sane export time (2020..now) — omitted from the export, not carried as a forged clock');
  }
  if (input?.music && typeof input.music === 'object'
    && input.music.bpm !== undefined && input.music.bpm !== null
    && !validBpm(input.music.bpm)) {
    inputProblems.push('music bpm is not finite in 30..240 — withheld from the export, never printed as bpm=Infinity');
  }

  const rawScenes = Array.isArray(input?.scenes) ? input.scenes : [];
  // Batch 120 (batch119 hunt #3): unbounded scene lists reject
  // generic whole — never exported whole, never truncated
  // silently to a cap the caller did not ask for.
  if (rawScenes.length > TIMELINE_EXPORT_MAX_SCENES) {
    throw new Error(`Timeline export rejected: scene count exceeds the ${TIMELINE_EXPORT_MAX_SCENES}-scene cap — withheld, not exported or truncated. Split the export and re-export.`);
  }
  if (!Array.isArray(input?.scenes) || rawScenes.length === 0) {
    inputProblems.push(`scenes must be a non-empty array (<=${TIMELINE_EXPORT_MAX_SCENES}) — an empty sequence is not a deliverable`);
  }
  const scenes: NormalisedScene[] = [];
  let cursorSec = 0;
  rawScenes.slice(0, TIMELINE_EXPORT_MAX_SCENES).forEach((raw, index) => {
    if (!raw || typeof raw !== 'object') {
      inputProblems.push(`scene ${index + 1} is not an object — excluded, no scene invented`);
      return;
    }
    // Corrupt duration excludes the scene: clamping 0/Infinity to
    // an invented 0.1s scene fabricated timeline material.
    if (!Number.isFinite(raw.durationSec) || raw.durationSec < 0.3 || raw.durationSec > 120) {
      inputProblems.push(`scene ${index + 1} durationSec is outside 0.3..120 — scene excluded, not clamped into an invented scene`);
      placeholders.push(`Scene ${index + 1} excluded: corrupt duration.`);
      return;
    }
    const durationSec = round3(raw.durationSec);
    for (const f of ['captionText', 'spokenLine', 'role'] as const) {
      const v = (raw as unknown as Record<string, unknown>)[f];
      if (v !== undefined && typeof v !== 'string') inputProblems.push(`scene ${index + 1} ${f} must be a string`);
      else if (typeof v === 'string' && INVISIBLE_TEXT.test(v)) inputProblems.push(`scene ${index + 1} ${f} contains invisible/bidi characters`);
      screenProblem(v, `scene ${index + 1} ${f}`, inputProblems);
    }
    if (raw.captionPosition !== undefined && !CAPTION_POSITIONS.has(raw.captionPosition as string)) {
      inputProblems.push(`scene ${index + 1} captionPosition is unknown — exported as unknown, anchor never prototype-read`);
    }
    if (raw.captionAnimationClass !== undefined && !CAPTION_ANIMS.has(raw.captionAnimationClass as string)) {
      inputProblems.push(`scene ${index + 1} captionAnimationClass is unknown — exported as unknown`);
    }
    if (raw.captionIsPlaceholder !== undefined && typeof raw.captionIsPlaceholder !== 'boolean') {
      inputProblems.push(`scene ${index + 1} captionIsPlaceholder must be a boolean`);
    }
    if (raw.visual !== undefined && (typeof raw.visual !== 'object' || raw.visual === null)) {
      inputProblems.push(`scene ${index + 1} visual must be an object`);
    }
    const startSec = round3(cursorSec);
    cursorSec = round3(cursorSec + durationSec);
    // Frame boundaries from cumulative seconds: total frames are the
    // rounded total, scene frames partition it exactly (no drift).
    const startFrame = Math.round(startSec * fps);
    const endFrame = Math.max(startFrame + 1, Math.round(cursorSec * fps));
    const v = (typeof raw.visual === 'object' && raw.visual !== null ? raw.visual : {}) as NonNullable<TimelineClipInput['visual']>;
    for (const f of ['assetId', 'title', 'source', 'placeholderInstruction'] as const) {
      screenProblem(v[f], `scene ${index + 1} visual ${f}`, inputProblems);
    }
    if (v.rung !== undefined && !['creator', 'premise', 'proof', 'stock', 'text'].includes(v.rung as string)) {
      inputProblems.push(`scene ${index + 1} visual rung is unknown — exported as text, never echoed`);
    }
    const licence = cleanLicence(v.licence, `scene ${index + 1} visual`, inputProblems);
    const filePath = cleanFilePath(v.filePath, `scene ${index + 1} visual`, inputProblems);
    if (filePath && licence === 'licence unknown' && !(typeof v.licence === 'string' && v.licence.trim())) {
      inputProblems.push(`scene ${index + 1} visual has a file but no licence text — licence unknown, carried as such, never cleared`);
    }
    const isPlaceholder = v.isPlaceholder === true || !filePath;
    const visual: NormalisedScene['visual'] = {
      rung: (['creator', 'premise', 'proof', 'stock', 'text'].includes(v.rung as string) ? v.rung : 'text') as VisualRung,
      assetId: cleanText(v.assetId, 200) || null,
      title: cleanText(v.title, 300) || null,
      filePath,
      source: cleanText(v.source, 500) || null,
      licence,
      commercialAllowed: honestCommercialAllowed(licence, v.commercialAllowed, `scene ${index + 1} visual`, inputProblems, v),
      isPlaceholder,
      placeholderInstruction: cleanText(v.placeholderInstruction, 500) || null,
    };
    if (isPlaceholder) {
      placeholders.push(
        `Scene ${index + 1} visual placeholder${visual.placeholderInstruction ? `: ${visual.placeholderInstruction}` : ''}`,
      );
    }
    const captionIsPlaceholder = raw?.captionIsPlaceholder === true;
    if (captionIsPlaceholder) {
      placeholders.push(`Scene ${index + 1} caption placeholder (buyer words needed).`);
    }
    scenes.push({
      index,
      role: cleanText(raw?.role, 40) || 'point',
      startSec,
      durationSec,
      startFrame,
      endFrame,
      captionText: cleanText(raw?.captionText, 1000),
      spokenLine: cleanText(raw?.spokenLine, 1000),
      captionPosition: (CAPTION_POSITIONS.has(raw.captionPosition as string)
        ? raw.captionPosition : 'unknown') as CaptionPosition,
      captionAnimationClass: (CAPTION_ANIMS.has(raw.captionAnimationClass as string)
        ? raw.captionAnimationClass : 'unknown') as CaptionAnimationClass,
      captionIsPlaceholder,
      visual,
    });
  });
  if (scenes.length === 0) {
    disclosures.push('No scenes supplied: export contains an empty sequence.');
  }

  const totalDurationSec = round3(cursorSec);
  const totalFrames = scenes.length ? scenes[scenes.length - 1].endFrame : 0;
  if (input?.beatTimesSec !== undefined
    && (!Array.isArray(input.beatTimesSec)
      || input.beatTimesSec.some((t) => !Number.isFinite(t) || t < 0 || t > totalDurationSec))) {
    inputProblems.push('beatTimesSec must be finite times inside the reel — corrupt markers dropped, disclosed');
  }
  // Batch 76: bounded markers — 100k beat times expanded into a
  // 13M-char XML. Excess markers are dropped, disclosed.
  if (Array.isArray(input?.beatTimesSec) && input.beatTimesSec.length > 1000) {
    inputProblems.push('beatTimesSec exceeds 1000 markers — excess markers dropped, disclosed');
  }
  const beatTimesSec = (Array.isArray(input?.beatTimesSec) ? input.beatTimesSec.slice(0, 10000) : [])
    .filter(
      (t): t is number =>
        typeof t === 'number' && Number.isFinite(t) && t >= 0 && t <= totalDurationSec,
    )
    .map(round3)
    .sort((a, b) => a - b)
    .slice(0, 1000);

  const music = input?.music ?? null;
  const voice = input?.voice ?? null;
  for (const [label, asset] of [['voice', voice], ['music', music]] as const) {
    if (asset !== null && (typeof asset !== 'object' || Array.isArray(asset))) {
      inputProblems.push(`${label} must be an object`);
    } else if (asset) {
      for (const f of ['title', 'source', 'assetId', 'note'] as const) {
        screenProblem((asset as Record<string, unknown>)[f], `${label} ${f}`, inputProblems);
      }
      cleanFilePath(asset.filePath, label, inputProblems);
      if (asset.filePath && !(typeof asset.licence === 'string' && asset.licence.trim())) {
        inputProblems.push(`${label} has a file but no licence text — licence unknown, carried as such, never cleared`);
      }
    }
  }
  const licenceLedger: LicenceLedgerEntry[] = scenes.map((s) => ({
    sceneIndex: s.index,
    kind: 'video',
    assetId: s.visual.assetId,
    title: s.visual?.title,
    source: s.visual?.source,
    licence: s.visual?.licence,
    commercialAllowed: s.visual?.commercialAllowed,
    rung: s.visual?.rung,
    isPlaceholder: s.visual?.isPlaceholder,
  }));
  if (music) {
    const licence = cleanLicence(music.licence, 'music', inputProblems);
    licenceLedger.push({
      sceneIndex: null,
      kind: 'music',
      assetId: cleanText(music.assetId, 200) || null,
      title: cleanText(music.title, 300) || null,
      source: cleanText(music.source, 500) || null,
      licence,
      commercialAllowed: honestCommercialAllowed(licence, music.commercialAllowed, 'music', inputProblems, music),
      rung: null,
      isPlaceholder: music.isPlaceholder === true || !cleanFilePath(music.filePath, 'music', []),
    });
    if (music.isPlaceholder || !cleanFilePath(music.filePath, 'music', [])) placeholders.push('Music placeholder (licensed buyer track needed).');
  }
  if (voice) {
    const licence = cleanLicence(voice.licence, 'voice', inputProblems);
    licenceLedger.push({
      sceneIndex: null,
      kind: 'voice',
      assetId: null,
      title: cleanText(voice.title, 300) || null,
      source: cleanText(voice.source, 500) || null,
      licence,
      commercialAllowed: honestCommercialAllowed(licence, voice.commercialAllowed, 'voice', inputProblems, voice),
      rung: null,
      isPlaceholder: !cleanFilePath(voice.filePath, 'voice', []),
    });
  }

  return {
    meta: {
      title,
      fps,
      width,
      height,
      totalDurationSec,
      totalFrames,
      sceneCount: scenes.length,
      licenceLedger,
      placeholders,
      disclosures,
      inputProblems,
      approvalRequired: true,
      autoPublish: false,
      exportedAt: exportedAtSane(input?.exportedAt)
        ? cleanText(input.exportedAt, 60) || null
        : null,
    },
    scenes,
    beatTimesSec,
    voice,
    music,
    referenceNote: cleanText(input?.referenceNote, 500),
  };
}


/** Batch 54: an export with no surviving scenes is rejected, not shipped empty. */
function requireScenes(scenes: NormalisedScene[], format: string): void {
  if (scenes.length === 0) {
    throw new Error(
      `Timeline export rejected (${format}): no usable scenes — an empty 0-duration sequence is not a deliverable. Supply scenes with valid durations and re-export.`,
    );
  }
}

function clampInt(value: unknown, fallback: number, lo: number, hi: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(hi, Math.max(lo, Math.round(value)));
}

/** Adapter: recreation plan → timeline export input. */
export function planToTimelineInput(
  plan: RecreationPlan,
  options: {
    title?: string;
    fps?: number;
    beatTimesSec?: number[];
    exportedAt?: string;
    referenceNote?: string;
    voice?: TimelineExportInput['voice'];
  } = {},
): TimelineExportInput {
  // Batch 94: throwing plan getters degrade to empty scenes,
  // which the builders reject — error text never echoes.
  try {
    return planToTimelineInputInner(plan, options);
  } catch {
    return { title: 'ProofCut recreation', scenes: [], voice: null, music: null };
  }
}
function planToTimelineInputInner(
  plan: RecreationPlan,
  options: {
    title?: string;
    fps?: number;
    beatTimesSec?: number[];
    exportedAt?: string;
    referenceNote?: string;
    voice?: TimelineExportInput['voice'];
  } = {},
): TimelineExportInput {
  // Batch 54: forged/null plan degrades to an empty scene list,
  // which the builders then reject — never a throw here, never invented scenes.
  const safePlan = (plan && typeof plan === 'object' ? plan : {}) as Partial<RecreationPlan>;
  const safeOptions = (options && typeof options === 'object' ? options : {}) as typeof options;
  return {
    title: safeOptions.title ?? (safePlan.topic || 'ProofCut recreation'),
    fps: safeOptions.fps,
    beatTimesSec: safeOptions.beatTimesSec,
    exportedAt: safeOptions.exportedAt,
    referenceNote: safeOptions.referenceNote,
    voice: safeOptions.voice ?? null,
    scenes: (Array.isArray(safePlan.scenes) ? safePlan.scenes : []).filter((s) => s && typeof s === 'object').map((s) => ({
      durationSec: s.durationSec,
      role: s.role,
      captionText: s.captionText,
      spokenLine: s.spokenLine,
      captionPosition: s.captionGrammar?.position,
      captionAnimationClass: s.captionGrammar?.animationClass,
      captionIsPlaceholder: s.captionIsPlaceholder,
      visual: {
        rung: s.visual?.rung,
        assetId: s.visual?.slotId,
        title: s.visual?.title,
        filePath: s.visual?.filePath,
        source: s.visual?.source,
        licence: s.visual?.licence,
        commercialAllowed: s.visual?.commercialAllowed,
        isPlaceholder: s.visual?.isPlaceholder,
        placeholderInstruction: s.visual?.placeholderInstruction,
      },
    })),
    music: {
      assetId: safePlan.music?.assetId,
      title: safePlan.music?.title,
      filePath: safePlan.music?.filePath,
      source: safePlan.music?.source,
      licence: safePlan.music?.licence,
      commercialAllowed: safePlan.music?.commercialAllowed,
      bpm: safePlan.music?.bpm,
      isPlaceholder: safePlan.music?.isPlaceholder,
      note: safePlan.music?.note,
    },
  };
}

// ---------------------------------------------------------------------------
// Premiere: FCP7 XML (xmeml)
// ---------------------------------------------------------------------------

function pathUrl(filePath: string | null, placeholderName: string): string {
  if (!filePath) return `file://localhost/PLACEHOLDER/${encodeURIComponent(placeholderName)}`;
  if (/^https?:\/\//i.test(filePath)) return filePath;
  const normalised = filePath.replace(/\\/g, '/');
  const withSlash = normalised.startsWith('/') ? normalised : `/${normalised}`;
  return `file://localhost${withSlash.split('/').map(encodeURIComponent).join('/')}`;
}

function clipComment(parts: (string | null | undefined)[]): string {
  return parts.filter((p) => p && p.trim()).join(' | ');
}

/**
 * FCP7 XML (xmeml version 4) for Premiere Pro import.
 * V1 footage clipitems, V2 editable text generatoritems,
 * A1 voice, A2 music, sequence markers per scene + beat markers.
 */
export function buildPremiereXml(input: TimelineExportInput): {
  xml: string;
  meta: TimelineExportMeta;
} {
  const { meta, scenes, beatTimesSec, voice, music, referenceNote } =
    normalise(input);
  requireScenes(scenes, 'Premiere XML');
  const { fps, width, height, totalFrames } = meta;
  const rate = `<rate><timebase>${fps}</timebase><ntsc>FALSE</ntsc></rate>`;
  const lines: string[] = [];
  lines.push('<?xml version="1.0" encoding="UTF-8"?>');
  lines.push('<!DOCTYPE xmeml>');
  lines.push('<xmeml version="4">');
  lines.push(
    `  <!-- ProofCut editable timeline. Approval required; auto-publish OFF. Licence/source per clip in comments. Placeholders are named PLACEHOLDER and must be replaced with buyer material. -->`,
  );
  if (referenceNote) lines.push(`  <!-- Reference: ${xmlEscape(xmlCommentSafe(referenceNote))} -->`);
  if (meta.exportedAt) lines.push(`  <!-- Exported: ${xmlEscape(xmlCommentSafe(meta.exportedAt))} -->`);
  lines.push(`  <sequence id="proofcut-sequence">`);
  lines.push(`    <name>${xmlEscape(meta.title)}</name>`);
  lines.push(`    <duration>${totalFrames}</duration>`);
  lines.push(`    ${rate}`);
  lines.push('    <media>');
  lines.push('      <video>');
  lines.push('        <format>');
  lines.push('          <samplecharacteristics>');
  lines.push(`            ${rate}`);
  lines.push(`            <width>${width}</width>`);
  lines.push(`            <height>${height}</height>`);
  lines.push('            <pixelaspectratio>square</pixelaspectratio>');
  lines.push('          </samplecharacteristics>');
  lines.push('        </format>');

  // V1 — footage
  lines.push('        <track>');
  for (const s of scenes) {
    const name = s.visual?.isPlaceholder
      ? `PLACEHOLDER scene ${s.index + 1} (${s.role})`
      : s.visual?.title ?? `Scene ${s.index + 1} (${s.role})`;
    const comment = clipComment([
      `role=${s.role}`,
      `rung=${s.visual?.rung}`,
      `licence=${s.visual?.licence}`,
      `commercialAllowed=${s.visual?.commercialAllowed}`,
      s.visual?.source ? `source=${s.visual?.source}` : null,
      s.visual.assetId ? `assetId=${s.visual.assetId}` : null,
      s.visual?.isPlaceholder
        ? `PLACEHOLDER: ${s.visual?.placeholderInstruction ?? 'buyer footage needed'}`
        : null,
    ]);
    lines.push(`          <clipitem id="v1-clip-${s.index + 1}">`);
    lines.push(`            <name>${xmlEscape(name)}</name>`);
    lines.push(`            <duration>${s.endFrame - s.startFrame}</duration>`);
    lines.push(`            ${rate}`);
    lines.push(`            <start>${s.startFrame}</start>`);
    lines.push(`            <end>${s.endFrame}</end>`);
    lines.push('            <in>0</in>');
    lines.push(`            <out>${s.endFrame - s.startFrame}</out>`);
    lines.push(`            <file id="v1-file-${s.index + 1}">`);
    lines.push(`              <name>${xmlEscape(name)}</name>`);
    lines.push(
      `              <pathurl>${xmlEscape(pathUrl(s.visual?.filePath, `scene-${s.index + 1}.mp4`))}</pathurl>`,
    );
    lines.push(`              ${rate}`);
    lines.push(`              <duration>${s.endFrame - s.startFrame}</duration>`);
    lines.push('              <media><video><samplecharacteristics>');
    lines.push(`                <width>${width}</width><height>${height}</height>`);
    lines.push('              </samplecharacteristics></video></media>');
    lines.push('            </file>');
    lines.push(
      `            <comments><mastercomment1>${xmlEscape(comment)}</mastercomment1></comments>`,
    );
    lines.push('          </clipitem>');
  }
  lines.push('        </track>');

  // V2 — editable caption text generators
  lines.push('        <track>');
  for (const s of scenes) {
    if (!s.captionText) continue;
    const comment = clipComment([
      `caption position=${s.captionPosition}`,
      `animation=${s.captionAnimationClass}`,
      s.captionIsPlaceholder ? 'PLACEHOLDER caption: buyer words needed' : null,
      s.spokenLine ? `spoken: ${s.spokenLine}` : null,
    ]);
    lines.push(`          <generatoritem id="v2-caption-${s.index + 1}">`);
    lines.push(
      `            <name>Caption scene ${s.index + 1}${s.captionIsPlaceholder ? ' (PLACEHOLDER)' : ''}</name>`,
    );
    lines.push(`            <duration>${s.endFrame - s.startFrame}</duration>`);
    lines.push(`            ${rate}`);
    lines.push(`            <start>${s.startFrame}</start>`);
    lines.push(`            <end>${s.endFrame}</end>`);
    lines.push('            <in>0</in>');
    lines.push(`            <out>${s.endFrame - s.startFrame}</out>`);
    lines.push('            <effect>');
    lines.push('              <name>Text</name>');
    lines.push('              <effectid>Text</effectid>');
    lines.push('              <effectcategory>Text</effectcategory>');
    lines.push('              <effecttype>generator</effecttype>');
    lines.push('              <parameter>');
    lines.push('                <parameterid>str</parameterid>');
    lines.push('                <name>Text</name>');
    lines.push(`                <value>${xmlEscape(s.captionText)}</value>`);
    lines.push('              </parameter>');
    lines.push('            </effect>');
    lines.push(
      `            <comments><mastercomment1>${xmlEscape(comment)}</mastercomment1></comments>`,
    );
    lines.push('          </generatoritem>');
  }
  lines.push('        </track>');
  lines.push('      </video>');

  // Audio — A1 voice, A2 music
  lines.push('      <audio>');
  const audioTrack = (
    trackId: string,
    clip: {
      name: string;
      filePath: string | null;
      placeholderFile: string;
      comment: string;
    } | null,
  ) => {
    lines.push('        <track>');
    if (clip && totalFrames > 0) {
      lines.push(`          <clipitem id="${trackId}-clip-1">`);
      lines.push(`            <name>${xmlEscape(clip.name)}</name>`);
      lines.push(`            <duration>${totalFrames}</duration>`);
      lines.push(`            ${rate}`);
      lines.push('            <start>0</start>');
      lines.push(`            <end>${totalFrames}</end>`);
      lines.push('            <in>0</in>');
      lines.push(`            <out>${totalFrames}</out>`);
      lines.push(`            <file id="${trackId}-file-1">`);
      lines.push(`              <name>${xmlEscape(clip.name)}</name>`);
      lines.push(
        `              <pathurl>${xmlEscape(pathUrl(clip.filePath, clip.placeholderFile))}</pathurl>`,
      );
      lines.push(`              ${rate}`);
      lines.push(`              <duration>${totalFrames}</duration>`);
      lines.push('              <media><audio><samplecharacteristics>');
      lines.push('                <depth>16</depth><samplerate>48000</samplerate>');
      lines.push('              </samplecharacteristics><channelcount>2</channelcount></audio></media>');
      lines.push('            </file>');
      lines.push(
        `            <comments><mastercomment1>${xmlEscape(clip.comment)}</mastercomment1></comments>`,
      );
      lines.push('          </clipitem>');
    }
    lines.push('        </track>');
  };

  audioTrack(
    'a1',
    voice
      ? {
          name: cleanText(voice.title, 300) || 'Voice',
          filePath: cleanFilePath(voice.filePath, 'voice', []),
          placeholderFile: 'voice.wav',
          comment: clipComment([
            `licence=${cleanLicence(voice.licence, 'voice', [])}`,
            voice.source ? `source=${cleanText(voice.source, 500)}` : null,
            !cleanFilePath(voice.filePath, 'voice', []) ? 'PLACEHOLDER: buyer voice take needed' : null,
          ]),
        }
      : null,
  );
  audioTrack(
    'a2',
    music
      ? {
          // Batch 94: placeholder naming follows the cleaned path —
          // a rejected /etc/passwd track is not dressed as real.
          name:
            music.isPlaceholder || !cleanFilePath(music.filePath, 'music', [])
              ? 'PLACEHOLDER music (licensed buyer track needed)'
              : cleanText(music.title, 300) || 'Music',
          filePath: cleanFilePath(music.filePath, 'music', []) || null,
          placeholderFile: 'music.wav',
          comment: clipComment([
            `licence=${cleanLicence(music.licence, 'music', [])}`,
            music.source ? `source=${cleanText(music.source, 500)}` : null,
            music.assetId ? `assetId=${cleanText(music.assetId, 200)}` : null,
            validBpm(music.bpm) ? `bpm=${music.bpm}` : null,
            music.note ? cleanText(music.note, 500) : null,
            'Reference music is never reused.',
          ]),
        }
      : null,
  );
  lines.push('      </audio>');
  lines.push('    </media>');

  // Sequence markers: scenes + beats
  for (const s of scenes) {
    lines.push('    <marker>');
    lines.push(
      `      <name>Scene ${s.index + 1} ${xmlEscape(s.role)}${s.visual?.isPlaceholder ? ' PLACEHOLDER' : ''}</name>`,
    );
    lines.push(
      `      <comment>${xmlEscape(
        clipComment([
          `rung=${s.visual?.rung}`,
          `licence=${s.visual?.licence}`,
          `commercialAllowed=${s.visual?.commercialAllowed}`,
          s.captionText ? `caption: ${s.captionText}` : null,
          s.visual?.placeholderInstruction,
        ]),
      )}</comment>`,
    );
    lines.push(`      <in>${s.startFrame}</in>`);
    lines.push(`      <out>${s.endFrame}</out>`);
    lines.push('    </marker>');
  }
  beatTimesSec.forEach((t, i) => {
    const frame = Math.round(t * fps);
    lines.push('    <marker>');
    lines.push(`      <name>Beat ${i + 1}</name>`);
    lines.push(`      <comment>beat at ${t}s</comment>`);
    lines.push(`      <in>${frame}</in>`);
    lines.push(`      <out>${frame}</out>`);
    lines.push('    </marker>');
  });

  lines.push('  </sequence>');
  lines.push('</xmeml>');
  return { xml: lines.join('\n') + '\n', meta };
}

// ---------------------------------------------------------------------------
// After Effects: JSON project spec + ExtendScript importer
// ---------------------------------------------------------------------------

export interface AfterEffectsLayer {
  name: string;
  type: 'footage' | 'text' | 'audio' | 'placeholder_solid';
  sceneIndex: number | null;
  role: string | null;
  inPointSec: number;
  outPointSec: number;
  startTimeSec: number;
  source: {
    assetId: string | null;
    title: string | null;
    filePath: string | null;
    source: string | null;
    licence: string;
    commercialAllowed: boolean;
    rung: string | null;
    isPlaceholder: boolean;
    placeholderInstruction: string | null;
  } | null;
  text: {
    value: string;
    position: CaptionPosition;
    animationClass: CaptionAnimationClass;
    isPlaceholder: boolean;
    /** Frame-fraction anchor for the caption block (x, y). */
    anchor: { x: number; y: number };
  } | null;
  keyframes: {
    property: 'opacity' | 'position' | 'scale';
    timeSec: number;
    value: number | [number, number];
    easing: 'linear' | 'ease_out' | 'hold';
  }[];
}

export interface AfterEffectsSpec {
  format: 'proofcut-ae-project';
  version: 1;
  comp: {
    name: string;
    width: number;
    height: number;
    fps: number;
    durationSec: number;
    layers: AfterEffectsLayer[];
    markers: { name: string; timeSec: number; comment: string }[];
  };
  metadata: TimelineExportMeta & { referenceNote: string };
}

const CAPTION_ANCHOR: Record<CaptionPosition, { x: number; y: number }> = {
  top: { x: 0.5, y: 0.14 },
  center: { x: 0.5, y: 0.5 },
  lower_third: { x: 0.5, y: 0.72 },
  bottom: { x: 0.5, y: 0.86 },
  unknown: { x: 0.5, y: 0.72 },
};

function captionKeyframes(
  s: NormalisedScene,
  width: number,
  height: number,
): AfterEffectsLayer['keyframes'] {
  const anchor = CAPTION_ANCHOR[s.captionPosition] ?? CAPTION_ANCHOR.unknown;
  const x = Math.round(anchor.x * width);
  const y = Math.round(anchor.y * height);
  const start = s.startSec;
  const end = round3(s.startSec + s.durationSec);
  switch (s.captionAnimationClass) {
    case 'pop':
      return [
        { property: 'scale', timeSec: start, value: [80, 80], easing: 'ease_out' },
        { property: 'scale', timeSec: round3(start + 0.18), value: [100, 100], easing: 'linear' },
        { property: 'position', timeSec: start, value: [x, y], easing: 'hold' },
      ];
    case 'mask_rise':
      return [
        { property: 'position', timeSec: start, value: [x, y + 60], easing: 'ease_out' },
        { property: 'position', timeSec: round3(start + 0.3), value: [x, y], easing: 'linear' },
        { property: 'opacity', timeSec: start, value: 0, easing: 'ease_out' },
        { property: 'opacity', timeSec: round3(start + 0.3), value: 100, easing: 'linear' },
      ];
    case 'word_stagger':
    case 'karaoke':
    case 'typewriter':
      // Per-word reveal is applied by the importer via a text animator;
      // keyframes carry the block fade so timing survives either way.
      return [
        { property: 'position', timeSec: start, value: [x, y], easing: 'hold' },
        { property: 'opacity', timeSec: start, value: 0, easing: 'ease_out' },
        { property: 'opacity', timeSec: round3(Math.min(end, start + 0.25)), value: 100, easing: 'linear' },
      ];
    default:
      return [{ property: 'position', timeSec: start, value: [x, y], easing: 'hold' }];
  }
}

export function buildAfterEffectsSpec(input: TimelineExportInput): AfterEffectsSpec {
  const { meta, scenes, beatTimesSec, voice, music, referenceNote } =
    normalise(input);
  requireScenes(scenes, 'After Effects spec');
  const layers: AfterEffectsLayer[] = [];

  for (const s of scenes) {
    layers.push({
      name: s.visual?.isPlaceholder
        ? `PLACEHOLDER scene ${s.index + 1} (${s.role})`
        : s.visual?.title ?? `Scene ${s.index + 1} (${s.role})`,
      type: s.visual?.isPlaceholder ? 'placeholder_solid' : 'footage',
      sceneIndex: s.index,
      role: s.role,
      inPointSec: s.startSec,
      outPointSec: round3(s.startSec + s.durationSec),
      startTimeSec: s.startSec,
      source: {
        assetId: s.visual.assetId,
        title: s.visual?.title,
        filePath: s.visual?.filePath,
        source: s.visual?.source,
        licence: s.visual?.licence,
        commercialAllowed: s.visual?.commercialAllowed,
        rung: s.visual?.rung,
        isPlaceholder: s.visual?.isPlaceholder,
        placeholderInstruction: s.visual?.placeholderInstruction,
      },
      text: null,
      keyframes: [],
    });
    if (s.captionText) {
      layers.push({
        name: `Caption scene ${s.index + 1}${s.captionIsPlaceholder ? ' (PLACEHOLDER)' : ''}`,
        type: 'text',
        sceneIndex: s.index,
        role: s.role,
        inPointSec: s.startSec,
        outPointSec: round3(s.startSec + s.durationSec),
        startTimeSec: s.startSec,
        source: null,
        text: {
          value: s.captionText,
          position: s.captionPosition,
          animationClass: s.captionAnimationClass,
          isPlaceholder: s.captionIsPlaceholder,
          anchor: CAPTION_ANCHOR[s.captionPosition] ?? CAPTION_ANCHOR.unknown,
        },
        keyframes: captionKeyframes(s, meta.width, meta.height),
      });
    }
  }
  if (voice) {
    const licence = cleanLicence(voice.licence, 'voice', []);
    layers.push({
      name: cleanText(voice.title, 300) || 'Voice',
      type: 'audio',
      sceneIndex: null,
      role: 'voice',
      inPointSec: 0,
      outPointSec: meta.totalDurationSec,
      startTimeSec: 0,
      source: {
        assetId: null,
        title: cleanText(voice.title, 300) || null,
        filePath: cleanFilePath(voice.filePath, 'voice', []),
        source: cleanText(voice.source, 500) || null,
        licence,
        commercialAllowed: honestCommercialAllowed(licence, voice.commercialAllowed, 'voice', [], voice),
        rung: null,
        isPlaceholder: !cleanFilePath(voice.filePath, 'voice', []),
        placeholderInstruction: voice.filePath ? null : 'Buyer voice take needed.',
      },
      text: null,
      keyframes: [],
    });
  }
  if (music) {
    const licence = cleanLicence(music.licence, 'music', []);
    const isPlaceholder = music.isPlaceholder === true || !cleanFilePath(music.filePath, 'music', []);
    layers.push({
      name: isPlaceholder
        ? 'PLACEHOLDER music (licensed buyer track needed)'
        : cleanText(music.title, 300) || 'Music',
      type: 'audio',
      sceneIndex: null,
      role: 'music',
      inPointSec: 0,
      outPointSec: meta.totalDurationSec,
      startTimeSec: 0,
      source: {
        assetId: cleanText(music.assetId, 200) || null,
        title: cleanText(music.title, 300) || null,
        filePath: cleanFilePath(music.filePath, 'music', []) || null,
        source: cleanText(music.source, 500) || null,
        licence,
        commercialAllowed: honestCommercialAllowed(licence, music.commercialAllowed, 'music', [], music),
        rung: null,
        isPlaceholder,
        placeholderInstruction: isPlaceholder
          ? 'Supply a licensed track; reference music is never reused.'
          : null,
      },
      text: null,
      keyframes: [],
    });
  }

  const markers = [
    ...scenes.map((s) => ({
      name: `Scene ${s.index + 1} ${s.role}${s.visual?.isPlaceholder ? ' PLACEHOLDER' : ''}`,
      timeSec: s.startSec,
      comment: clipComment([
        `rung=${s.visual?.rung}`,
        `licence=${s.visual?.licence}`,
        `commercialAllowed=${s.visual?.commercialAllowed}`,
        s.visual?.placeholderInstruction,
      ]),
    })),
    ...beatTimesSec.map((t, i) => ({
      name: `Beat ${i + 1}`,
      timeSec: t,
      comment: `beat at ${t}s`,
    })),
  ].sort((a, b) => a.timeSec - b.timeSec || a.name.localeCompare(b.name));

  return {
    format: 'proofcut-ae-project',
    version: 1,
    comp: {
      name: meta.title,
      width: meta.width,
      height: meta.height,
      fps: meta.fps,
      durationSec: meta.totalDurationSec,
      layers,
      markers,
    },
    metadata: { ...meta, referenceNote },
  };
}

/**
 * Deterministic ExtendScript (.jsx) that builds the AE comp from
 * the embedded spec. Run via File > Scripts > Run Script File.
 * Placeholder layers become labelled solids; missing media files
 * are reported, never silently substituted.
 */
export function buildAfterEffectsImportScript(spec: AfterEffectsSpec): string {
  // Batch 94: throwing getters fail closed generic, never echoing.
  try {
    return buildAfterEffectsImportScriptInner(spec);
  } catch (e) {
    if (e instanceof Error
      && e.message.startsWith('After Effects import rejected')) throw e;
    throw new Error('After Effects import rejected: corrupt spec (throwing input) — withheld, not embedded in a script. Rebuild the spec with buildAfterEffectsSpec.');
  }
}
function buildAfterEffectsImportScriptInner(spec: AfterEffectsSpec): string {
  // Batch 54: a forged spec must not smuggle sensitive/clearance/
  // traversal text or an empty comp into a runnable script.
  const comp = (spec as AfterEffectsSpec | null)?.comp;
  if (!spec || typeof spec !== 'object' || !comp
    || !Array.isArray(comp.layers) || comp.layers.length === 0
    || typeof comp.durationSec !== 'number' || !Number.isFinite(comp.durationSec)
    || comp.durationSec <= 0) {
    throw new Error('After Effects import rejected: spec has no layers or no positive duration — an empty comp is not a deliverable.');
  }
  // Batch 62 (batch61 hunt #2): a forged spec must not embed a
  // flipped commercialAllowed, width 1e9 or fps NaN into a
  // runnable script. Validate the whole spec shape fail-closed
  // (throw, consistent with the empty-comp rejection above);
  // values are never echoed in the error.
  const reject = (why: string): never => {
    throw new Error(`After Effects import rejected: forged/corrupt spec (${why}) — withheld, not embedded in a script. Rebuild the spec with buildAfterEffectsSpec.`);
  };
  const isRec = (v: unknown): v is Record<string, unknown> =>
    typeof v === 'object' && v !== null && !Array.isArray(v);
  const specRec = spec as unknown as Record<string, unknown>;
  const compRec = comp as unknown as Record<string, unknown>;
  // Batch 94 (batch93 hunt): unknown extra fields (spec.extra with
  // clearance/spelled-phone text) embedded verbatim into runnable
  // ExtendScript. Every level is allowlisted; extras reject whole.
  const keysOnly = (rec: Record<string, unknown>, allowed: string[]): boolean =>
    Reflect.ownKeys(rec).every(
      (k) => typeof k === 'string' && allowed.includes(k),
    );
  if (!keysOnly(specRec, ['format', 'version', 'comp', 'metadata'])
    || !isRec(compRec)
    || !keysOnly(compRec, ['name', 'width', 'height', 'fps',
      'durationSec', 'layers', 'markers'])) {
    reject('unknown extra spec/comp fields');
  }
  if (specRec.format !== 'proofcut-ae-project' || specRec.version !== 1) {
    reject('format/version is not a ProofCut AE spec');
  }
  if (typeof compRec.name !== 'string' || !compRec.name.trim()
    || compRec.name.length > 300) reject('comp name corrupt');
  for (const f of ['width', 'height'] as const) {
    const v = compRec[f];
    if (!Number.isInteger(v) || (v as number) < 16
      || (v as number) > 7680 || (v as number) % 2 !== 0) {
      reject(`comp ${f} is not an even integer in 16..7680`);
    }
  }
  if (![24, 25, 30, 60].includes(compRec.fps as number)) {
    reject('comp fps is not a supported frame rate');
  }
  // Batch 120: bounds follow the 200-scene cap (200 scenes x
  // 120s; footage+caption per scene plus voice/music layers),
  // so a legitimate at-cap spec still round-trips.
  if ((compRec.durationSec as number) > 24000) reject('comp duration absurd');
  const duration = compRec.durationSec as number;
  if ((comp.layers as unknown[]).length > 402) reject('too many layers');
  if (!Array.isArray(compRec.markers) || compRec.markers.length > 10000) {
    reject('markers corrupt');
  }
  for (const m of compRec.markers as unknown[]) {
    if (!isRec(m) || !keysOnly(m, ['name', 'timeSec', 'comment'])
      || typeof m.name !== 'string' || m.name.length > 500
      || typeof m.comment !== 'string' || m.comment.length > 2000
      || typeof m.timeSec !== 'number' || !Number.isFinite(m.timeSec)
      || m.timeSec < 0 || m.timeSec > duration) reject('marker corrupt');
  }
  const checkLicenceClaim = (
    licence: unknown, claimed: unknown, evidence?: unknown,
  ): void => {
    if (typeof licence !== 'string' || licence.length > 2000
      || typeof claimed !== 'boolean') reject('licence claim corrupt');
    if (claimed === true && hasHardLicenceRestriction(licence as string)) {
      reject('commercialAllowed=true beside a restrictive/unknown licence');
    }
    // Batch 94: bare permissive label without source/asset
    // evidence cannot carry commercialAllowed=true into a script.
    if (claimed === true && !licenceEvidencePresent(evidence)) {
      reject('commercialAllowed=true on a bare licence label with no source/asset evidence');
    }
  };
  const optStr = (v: unknown, max: number): boolean =>
    v === null || v === undefined
    || (typeof v === 'string' && v.length <= max);
  for (const rawLayer of comp.layers as unknown[]) {
    if (!isRec(rawLayer)) reject('layer corrupt');
    const layer = rawLayer as Record<string, unknown>;
    if (!keysOnly(layer, ['name', 'type', 'sceneIndex', 'role',
      'inPointSec', 'outPointSec', 'startTimeSec', 'source', 'text',
      'keyframes'])) reject('unknown extra layer fields');
    if (typeof layer.name !== 'string' || !layer.name.trim()
      || layer.name.length > 500
      || !['footage', 'text', 'audio', 'placeholder_solid']
        .includes(layer.type as string)
      || !(layer.sceneIndex === null
        || (Number.isInteger(layer.sceneIndex)
          && (layer.sceneIndex as number) >= 0))
      || !optStr(layer.role, 40)) reject('layer identity corrupt');
    for (const f of ['inPointSec', 'outPointSec', 'startTimeSec'] as const) {
      const v = layer[f];
      if (typeof v !== 'number' || !Number.isFinite(v)
        || v < 0 || v > duration + 0.001) reject(`layer ${f} corrupt`);
    }
    if ((layer.outPointSec as number) < (layer.inPointSec as number)) {
      reject('layer out-point before in-point');
    }
    if (!Array.isArray(layer.keyframes) || layer.keyframes.length > 100) {
      reject('layer keyframes corrupt');
    }
    for (const kf of layer.keyframes as unknown[]) {
      if (!isRec(kf)
        || !keysOnly(kf, ['property', 'timeSec', 'value', 'easing'])
        || !['opacity', 'position', 'scale'].includes(kf.property as string)
        || !['linear', 'ease_out', 'hold'].includes(kf.easing as string)
        || typeof kf.timeSec !== 'number' || !Number.isFinite(kf.timeSec)
        || kf.timeSec < 0 || kf.timeSec > duration + 1
        || !(typeof kf.value === 'number' && Number.isFinite(kf.value)
          || Array.isArray(kf.value) && kf.value.length === 2
            && kf.value.every((x) => typeof x === 'number'
              && Number.isFinite(x)))) reject('keyframe corrupt');
    }
    if (layer.source !== null && layer.source !== undefined) {
      if (!isRec(layer.source)) reject('layer source corrupt');
      const source = layer.source as Record<string, unknown>;
      if (!keysOnly(source, ['assetId', 'title', 'filePath', 'source',
        'licence', 'commercialAllowed', 'rung', 'isPlaceholder',
        'placeholderInstruction'])) reject('unknown extra layer source fields');
      checkLicenceClaim(source.licence, source.commercialAllowed, source);
      if (!optStr(source.assetId, 200) || !optStr(source.title, 300)
        || !optStr(source.filePath, 1024) || !optStr(source.source, 500)
        || !optStr(source.rung, 40)
        || !optStr(source.placeholderInstruction, 500)
        || (source.isPlaceholder !== undefined
          && typeof source.isPlaceholder !== 'boolean')) {
        reject('layer source fields corrupt');
      }
    }
    if (layer.text !== null && layer.text !== undefined) {
      if (!isRec(layer.text)) reject('layer text corrupt');
      const text = layer.text as Record<string, unknown>;
      if (!keysOnly(text, ['value', 'position', 'animationClass',
        'isPlaceholder', 'anchor'])
        || (isRec(text.anchor) && !keysOnly(text.anchor, ['x', 'y']))) {
        reject('unknown extra layer text fields');
      }
      if (typeof text.value !== 'string' || text.value.length > 1000
        || !CAPTION_POSITIONS.has(text.position as string)
        || !CAPTION_ANIMS.has(text.animationClass as string)
        || typeof text.isPlaceholder !== 'boolean'
        || !isRec(text.anchor)
        || typeof text.anchor.x !== 'number'
        || !Number.isFinite(text.anchor.x)
        || text.anchor.x < 0 || text.anchor.x > 1
        || typeof text.anchor.y !== 'number'
        || !Number.isFinite(text.anchor.y)
        || text.anchor.y < 0 || text.anchor.y > 1) {
        reject('layer text fields corrupt');
      }
    }
  }
  // Batch 94 (batch93 hunt): deleting metadata removed the
  // approval gate entirely and still embedded. Metadata with
  // approvalRequired true / autoPublish false is REQUIRED.
  if (!isRec(specRec.metadata)) {
    reject('metadata missing — approval gate must travel with the export');
  }
  {
    const metadata = specRec.metadata as Record<string, unknown>;
    if (!keysOnly(metadata, ['title', 'fps', 'width', 'height',
      'totalDurationSec', 'totalFrames', 'sceneCount', 'licenceLedger',
      'placeholders', 'disclosures', 'inputProblems', 'approvalRequired',
      'autoPublish', 'exportedAt', 'referenceNote'])) {
      reject('unknown extra metadata fields');
    }
    if (metadata.approvalRequired !== true) {
      reject('approvalRequired is not true — approval gate must travel with the export');
    }
    if (metadata.autoPublish !== false) {
      reject('autoPublish is not false — approval gate must travel with the export');
    }
    if (metadata.exportedAt !== undefined && metadata.exportedAt !== null
      && !exportedAtSane(metadata.exportedAt)) {
      reject('metadata exportedAt is not a sane export time');
    }
    // Batch 120: sceneCount obeys the same 200-scene cap, and
    // placeholder/problem lists are bounded for an at-cap spec
    // (visual+caption placeholder per scene) instead of 300.
    if (metadata.sceneCount !== undefined
      && (!Number.isInteger(metadata.sceneCount)
        || (metadata.sceneCount as number) < 0
        || (metadata.sceneCount as number) > TIMELINE_EXPORT_MAX_SCENES)) {
      reject('metadata sceneCount corrupt');
    }
    for (const f of ['placeholders', 'disclosures', 'inputProblems'] as const) {
      const v = metadata[f];
      if (v !== undefined && (!Array.isArray(v) || v.length > 1000
        || v.some((x) => typeof x !== 'string' || x.length > 2000))) {
        reject(`metadata ${f} corrupt`);
      }
    }
    if (metadata.licenceLedger !== undefined) {
      if (!Array.isArray(metadata.licenceLedger)
        || metadata.licenceLedger.length > 300) reject('licence ledger corrupt');
      for (const entry of metadata.licenceLedger as unknown[]) {
        if (!isRec(entry)
          || !keysOnly(entry, ['sceneIndex', 'kind', 'assetId', 'title',
            'source', 'licence', 'commercialAllowed', 'rung',
            'isPlaceholder'])) {
          reject('licence ledger entry corrupt');
        }
        const rec = entry as Record<string, unknown>;
        checkLicenceClaim(rec.licence, rec.commercialAllowed, rec);
      }
    }
  }
  const walk = (v: unknown, depth: number): boolean => {
    if (depth > 12) return true;
    if (typeof v === 'string') return unsafeText(v);
    if (Array.isArray(v)) return v.some((x) => walk(x, depth + 1));
    if (v && typeof v === 'object') {
      return Object.entries(v as Record<string, unknown>).some(([k, x]) =>
        (k === 'filePath' && typeof x === 'string' && x
          && cleanFilePath(x, 'spec', []) === null)
        || walk(x, depth + 1));
    }
    return false;
  };
  if (walk(spec, 0)) {
    throw new Error('After Effects import rejected: spec contains sensitive/injection/guarantee/clearance/invisible text or a traversal file path — withheld, not embedded in a script.');
  }
  // JSON embedded as a JS literal; escape line separators that are
  // valid JSON but historically broke ExtendScript string parsing.
  const embedded = JSON.stringify(spec)
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
  return [
    '// ProofCut After Effects importer (batch 21). Approval required; auto-publish OFF.',
    '// Licence/source per layer is in the layer comment. PLACEHOLDER layers must be replaced with buyer material.',
    '(function () {',
    `  var spec = ${embedded};`,
    '  app.beginUndoGroup("ProofCut import");',
    '  var comp = app.project.items.addComp(spec.comp.name, spec.comp.width, spec.comp.height, 1, Math.max(spec.comp.durationSec, 0.1), spec.comp.fps);',
    '  var missing = [];',
    '  for (var i = spec.comp.layers.length - 1; i >= 0; i--) {',
    '    var L = spec.comp.layers[i];',
    '    var layer = null;',
    '    if (L.type === "text" && L.text) {',
    '      layer = comp.layers.addText(L.text.value);',
    '    } else if (L.source && L.source.filePath && !L.source.isPlaceholder) {',
    '      var f = new File(L.source.filePath);',
    '      if (f.exists) {',
    '        var item = app.project.importFile(new ImportOptions(f));',
    '        layer = comp.layers.add(item);',
    '      } else { missing.push(L.name + ": " + L.source.filePath); }',
    '    }',
    '    if (!layer) {',
    '      layer = comp.layers.addSolid([0.15, 0.15, 0.15], L.name, spec.comp.width, spec.comp.height, 1, Math.max(L.outPointSec - L.inPointSec, 0.1));',
    '    }',
    '    layer.name = L.name;',
    '    layer.startTime = L.startTimeSec;',
    '    layer.inPoint = L.inPointSec;',
    '    layer.outPoint = L.outPointSec;',
    '    if (L.source) {',
    '      layer.comment = "licence=" + L.source.licence + " | commercialAllowed=" + L.source.commercialAllowed + (L.source.source ? " | source=" + L.source.source : "") + (L.source.placeholderInstruction ? " | PLACEHOLDER: " + L.source.placeholderInstruction : "");',
    '    }',
    '    for (var k = 0; k < L.keyframes.length; k++) {',
    '      var kf = L.keyframes[k];',
    '      var prop = layer.property("Transform").property(kf.property === "opacity" ? "Opacity" : kf.property === "scale" ? "Scale" : "Position");',
    '      if (prop) prop.setValueAtTime(kf.timeSec, kf.value);',
    '    }',
    '  }',
    '  for (var m = 0; m < spec.comp.markers.length; m++) {',
    '    var marker = new MarkerValue(spec.comp.markers[m].name);',
    '    marker.comment = spec.comp.markers[m].comment;',
    '    comp.markerProperty.setValueAtTime(spec.comp.markers[m].timeSec, marker);',
    '  }',
    '  app.endUndoGroup();',
    '  if (missing.length) alert("ProofCut: missing media files (placeholder solids created):\\n" + missing.join("\\n"));',
    '})();',
    '',
  ].join('\n');
}
