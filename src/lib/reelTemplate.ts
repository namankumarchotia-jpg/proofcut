/**
 * Batch 21E — CapCut-style template mode (competitor approach, applied
 * honestly): save a generated reel as a reusable template of SLOTS,
 * keep a library, one-tap apply to a new topic/detail/footage.
 *
 * Hard rules (never weakened):
 * - A template carries STRUCTURE only: slot durations/roles/rungs,
 *   text-slot grammar + length caps, number slots bound to buyer
 *   detail fields, a BGM slot (BPM/energy), and a style profile. It
 *   never carries the source reel's literal captions, hook, or
 *   figures — reusing those would republish stale claims as if they
 *   were the new buyer's. Number slots store unit + label shape only.
 * - Applying never invents: buyer figures are copied verbatim from
 *   the NEW detail (parseBuyerFigures); a missing figure, clip, or
 *   text becomes a disclosed placeholder / shot-list instruction and
 *   the plan is marked not-ready. Overflow text is flagged, never
 *   silently truncated.
 * - Licence honesty: a template grants no licence. The BGM slot and
 *   clip slots record what the source used; applying requires the
 *   buyer's own licensed track/footage, and unknown-licence material
 *   is warned and blocks `ready`.
 * - Approval gate unchanged: an applied plan is a draft pending
 *   creator approval; autoPublish is always false.
 * - Corrupt templates are rejected by the sanitizer with reasons,
 *   never repaired into something plausible. The structure hash is
 *   recomputed on load; a mismatch is corruption, not a rename.
 */
import { hasUnsafeClaimText, parseBuyerFigures } from './proofCard';
import type { ReelScene } from '../types/studio';

export const TEMPLATE_SCHEMA_VERSION = 1;
export const TEMPLATE_MAX_SLOTS = 40;
export const TEMPLATE_MIN_SLOT_SEC = 0.3;
export const TEMPLATE_MAX_SLOT_SEC = 60;

export type ClipSlotRole = 'hook' | 'proof' | 'body' | 'payoff';
export type TextSlotKind = 'hook' | 'caption' | 'voiceover';

export interface ClipSlot {
  id: string;
  sceneIndex: number;
  role: ClipSlotRole;
  durationSec: number;
  /** Share of total reel duration, 0..1. */
  shareOfReel: number;
  /** Fallback-ladder rung that supplied the source visual. */
  visualRung: string;
  visualIntent?: string;
  aspect: '9:16';
  transitionIn?: string;
}

export interface TextSlot {
  id: string;
  sceneIndex: number;
  kind: TextSlotKind;
  /** Caption grammar / shape descriptor, never literal source text. */
  grammar: string;
  maxChars: number;
  maxWords: number;
  /** e.g. "6 words, contains a number slot" — shape, not content. */
  shapeNote: string;
  containsNumberSlot: boolean;
}

export interface NumberSlot {
  id: string;
  sceneIndex: number;
  /** Buyer-detail field this slot binds to at apply time, e.g. figure_1. */
  fieldKey: string;
  /** Comparability key from the source figure (inr/usd/percent/plain:x). */
  unitKey: string;
  /** Buyer's own label words from the source detail (shape hint only). */
  labelHint: string;
  required: true;
}

export interface BgmSlot {
  bpm: number | null;
  energy: 'low' | 'mid' | 'high' | 'unknown';
  hasBeatMap: boolean;
  moodTag?: string;
  /** Always states the template itself grants no music licence. */
  licenceNote: string;
}

export interface TemplateStyleProfile {
  captionGrammar: string;
  karaokeStyle?: string;
  layoutZones: string[];
  hookShape: { maxChars: number; firstSceneSec: number; shapeNote: string };
  loopStrategy?: string;
  targetPacingSec?: number;
}

export interface ReelTemplate {
  schemaVersion: typeof TEMPLATE_SCHEMA_VERSION;
  id: string;
  name: string;
  niche: string;
  format: string;
  createdAt: string;
  sourceRunId?: string;
  totalDurationSec: number;
  clipSlots: ClipSlot[];
  textSlots: TextSlot[];
  numberSlots: NumberSlot[];
  bgmSlot: BgmSlot;
  style: TemplateStyleProfile;
  structureHash: string;
  applyCount: number;
  honestyNotes: string[];
}

/** Minimal structural view of a run — avoids coupling to full ReelRun. */
export interface TemplateSourceRun {
  id: string;
  title: string;
  hook: string;
  scenes: ReelScene[];
  buyerDetail?: string;
  karaokeStyle?: string;
  loopStrategy?: string;
  targetPacingSec?: number;
  musicTrack?: {
    bpm: number | null;
    beatTimestampsSec?: number[];
    licence: string;
  };
  brandKitSnapshot?: { defaultMusicMood?: string };
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Batch 59 (batch58 hunt #3): sensitive/guarantee/injection/
 * clearance text must never derive into, serialize out of, or
 * apply through a template. Boolean only — never echoed.
 */
const TEMPLATE_INVISIBLE =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}]/u;
const templateUnsafeText = (v: unknown): boolean =>
  typeof v === 'string' && v.length > 0
  && (hasUnsafeClaimText(v) || TEMPLATE_INVISIBLE.test(v));
/** Any unsafe string anywhere in a (bounded) template value. */
function templateValueUnsafe(v: unknown, depth = 0): boolean {
  // Batch 123 (batch122 hunt #2): throwing getters read unsafe
  // (withheld), never throw echoing.
  try {
    if (depth > 8) return true;
    if (typeof v === 'string') return templateUnsafeText(v);
    if (Array.isArray(v)) {
      return v.length > 500 || v.some((x) => templateValueUnsafe(x, depth + 1));
    }
    if (v && typeof v === 'object') {
      const entries = Object.entries(v as Record<string, unknown>);
      return entries.length > 200
        || entries.some(([k, x]) => templateUnsafeText(k)
          || templateValueUnsafe(x, depth + 1));
    }
    return false;
  } catch { return true; }
}

/**
 * Batch 123 (batch122 hunt #2): createdAt/now must be a real,
 * bounded ISO date — parseable, calendar-valid (no 2999-13-45,
 * no Feb 30), sane year window 2020–2100. Forged dates reject /
 * withhold; the supplied value is never echoed.
 */
export function isValidTemplateCreatedAt(v: unknown): v is string {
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
  if (m[4] !== undefined) {
    const [hh, mm, ss] = [Number(m[4]), Number(m[5]), Number(m[6] ?? 0)];
    if (hh > 23 || mm > 59 || ss > 59) return false;
    const tz = m[7];
    if (tz && tz !== 'Z') {
      const tzDigits = tz.replace(':', '');
      if (Number(tzDigits.slice(1, 3)) > 14
        || Number(tzDigits.slice(3, 5)) > 59) return false;
    }
  }
  return Number.isFinite(Date.parse(v.replace(' ', 'T')));
}

/** Getter-safe field snapshot; null when any read throws. */
function snapshotTemplateFields(
  obj: unknown, keys: readonly string[],
): Record<string, unknown> | null {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
  const out: Record<string, unknown> = {};
  try {
    for (const k of keys) out[k] = (obj as Record<string, unknown>)[k];
  } catch { return null; }
  return out;
}

/** Bounded deep snapshot of a JSON-shaped template value;
 *  null on throwing getters / cycles / over-bound shapes. */
function snapshotTemplateValue(v: unknown, depth = 0): unknown {
  if (depth > 8) throw new Error('over-deep');
  if (Array.isArray(v)) {
    if (v.length > 500) throw new Error('over-bound');
    return v.map((x) => snapshotTemplateValue(x, depth + 1));
  }
  if (v && typeof v === 'object') {
    const entries = Object.entries(v as Record<string, unknown>);
    if (entries.length > 200) throw new Error('over-bound');
    const out: Record<string, unknown> = {};
    for (const [k, x] of entries) out[k] = snapshotTemplateValue(x, depth + 1);
    return out;
  }
  // Templates are JSON-shaped; functions/symbols/bigints are
  // corrupt (and their toString could throw echoing).
  if (typeof v === 'function' || typeof v === 'symbol'
    || typeof v === 'bigint') throw new Error('corrupt value');
  return v;
}

/** FNV-1a over the canonical structure string. Name/id/text excluded. */
export function templateStructureHash(
  t: Pick<ReelTemplate, 'clipSlots' | 'textSlots' | 'numberSlots' | 'bgmSlot' | 'format'>,
): string {
  // Batch 59: null/corrupt template hashes to '' (unmeasured),
  // never throws. Batch 123: slot/bgm fields are snapshotted
  // getter-safely — a throwing getter hashes '' (withheld).
  const top = snapshotTemplateFields(t,
    ['clipSlots', 'textSlots', 'numberSlots', 'bgmSlot', 'format']);
  if (!top || !Array.isArray(top.clipSlots)
    || !Array.isArray(top.textSlots) || !Array.isArray(top.numberSlots)
    || top.clipSlots.length > 500 || top.textSlots.length > 500
    || top.numberSlots.length > 500
    || typeof top.format !== 'string') {
    return '';
  }
  let clipSlots: (Record<string, unknown> | null)[];
  let textSlots: (Record<string, unknown> | null)[];
  let numberSlots: (Record<string, unknown> | null)[];
  try {
    clipSlots = top.clipSlots.map((s) =>
      snapshotTemplateFields(s, ['role', 'durationSec', 'visualRung']));
    textSlots = top.textSlots.map((s) =>
      snapshotTemplateFields(s, ['kind', 'maxChars', 'containsNumberSlot']));
    numberSlots = top.numberSlots.map((s) =>
      snapshotTemplateFields(s, ['sceneIndex', 'unitKey']));
  } catch { return ''; }
  const bgmSlot = snapshotTemplateFields(top.bgmSlot, ['bpm', 'energy']);
  if (!bgmSlot || [...clipSlots, ...textSlots, ...numberSlots]
    .some((slot) => !slot)) {
    return '';
  }
  const canonical = [
    top.format,
    ...clipSlots.map(
      (s) => `c:${s!.role}:${round1(s!.durationSec as number)}:${s!.visualRung}`,
    ),
    ...textSlots.map((s) => `t:${s!.kind}:${s!.maxChars}:${s!.containsNumberSlot ? 1 : 0}`),
    ...numberSlots.map((s) => `n:${s!.sceneIndex}:${s!.unitKey}`),
    `bgm:${bgmSlot.bpm == null ? 'none' : Math.round((bgmSlot.bpm as number) / 5) * 5}:${bgmSlot.energy}`,
  ].join('|');
  let h = 0x811c9dc5;
  for (let i = 0; i < canonical.length; i++) {
    h ^= canonical.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `tpl-${h.toString(16).padStart(8, '0')}`;
}

function roleFor(scene: ReelScene, index: number, total: number): ClipSlotRole {
  if (index === 0) return 'hook';
  if (scene.fallbackRung === 'proof_card' || scene.proofCard) return 'proof';
  if (index === total - 1) return 'payoff';
  return 'body';
}

function shapeNote(text: string, hasNumber: boolean): string {
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  return `${words} word${words === 1 ? '' : 's'}${hasNumber ? ', contains a number slot' : ''}`;
}

export type DeriveResult =
  | { ok: true; template: ReelTemplate }
  | { ok: false; errors: string[] };

export function deriveTemplateFromRun(
  run: TemplateSourceRun,
  opts: { name: string; niche: string; format: string; now?: string },
): DeriveResult {
  const errors: string[] = [];
  // Batch 123 (batch122 hunt #2): snapshot run/opts/scene fields
  // getter-safely first — throwing getters reject withheld,
  // never throw echoing; opts.now is validated below.
  const runSnap = snapshotTemplateFields(run, [
    'id', 'title', 'hook', 'scenes', 'buyerDetail', 'karaokeStyle',
    'loopStrategy', 'targetPacingSec', 'musicTrack', 'brandKitSnapshot',
  ]);
  const optsSnap = snapshotTemplateFields(opts,
    ['name', 'niche', 'format', 'now']);
  if (!runSnap || !optsSnap) {
    return { ok: false, errors: ['source run/options are unreadable (withheld) — template not derived'] };
  }
  opts = optsSnap as typeof opts;
  const rawScenes = runSnap.scenes;
  if (!Array.isArray(rawScenes) || rawScenes.length === 0) {
    return { ok: false, errors: ['source run has no scenes — nothing to template'] };
  }
  if (rawScenes.length > TEMPLATE_MAX_SLOTS) {
    return { ok: false, errors: [`source has ${rawScenes.length} scenes, over the ${TEMPLATE_MAX_SLOTS}-slot cap`] };
  }
  let scenes: Record<string, unknown>[];
  try {
    scenes = rawScenes.map((s) => {
      const snap = snapshotTemplateFields(s, [
        'durationSec', 'fallbackRung', 'proofCard', 'voiceoverLine',
        'onScreenCaption', 'visualIntent', 'visualSourceType',
        'transitionIn', 'captionAnimation', 'safeZoneNote',
      ]);
      if (!snap) throw new Error('unreadable scene');
      return snap;
    });
  } catch {
    return { ok: false, errors: ['source scene is unreadable (withheld) — template not derived'] };
  }
  const musicSnap = runSnap.musicTrack == null ? runSnap.musicTrack
    : snapshotTemplateFields(runSnap.musicTrack,
      ['bpm', 'beatTimestampsSec', 'licence']);
  const brandSnap = runSnap.brandKitSnapshot == null
    ? runSnap.brandKitSnapshot
    : snapshotTemplateFields(runSnap.brandKitSnapshot, ['defaultMusicMood']);
  if ((runSnap.musicTrack != null && !musicSnap)
    || (runSnap.brandKitSnapshot != null && !brandSnap)) {
    return { ok: false, errors: ['source music/brand fields are unreadable (withheld) — template not derived'] };
  }
  if (musicSnap && Array.isArray(musicSnap.beatTimestampsSec)) {
    // Only the beat-map presence is carried; bound the read.
    try {
      musicSnap.beatTimestampsSec =
        musicSnap.beatTimestampsSec.length > 0 ? [0] : [];
    } catch {
      return { ok: false, errors: ['source beat map is unreadable (withheld) — template not derived'] };
    }
  }
  run = {
    ...runSnap, scenes, musicTrack: musicSnap,
    brandKitSnapshot: brandSnap,
  } as unknown as TemplateSourceRun;
  if (opts.now !== undefined && opts.now !== null
    && !isValidTemplateCreatedAt(opts.now)) {
    errors.push('template now/createdAt is not a real bounded ISO date (supplied value withheld) — template not derived');
  }
  // Batch 59: a phone id/name/niche/sourceRunId derived ok:true.
  // Unsafe identity/title/hook/option/scene/licence text rejects
  // the derive, withheld without echo.
  const deriveTextFields: [string, unknown][] = [
    ['run id', run.id], ['run title', run.title], ['run hook', run.hook],
    ['template name', opts.name], ['template niche', opts.niche],
    ['template format', opts.format], ['buyer detail', run.buyerDetail],
    ['karaoke style', run.karaokeStyle], ['loop strategy', run.loopStrategy],
    ['music licence', run.musicTrack?.licence],
    ['music mood', run.brandKitSnapshot?.defaultMusicMood],
  ];
  for (const [label, value] of deriveTextFields) {
    if (value !== undefined && value !== null && typeof value !== 'string') {
      errors.push(`${label} is corrupt (not text) — template not derived`);
    } else if (templateUnsafeText(value)) {
      errors.push(`${label} carries sensitive/guarantee/injection/clearance text — withheld without echo; template not derived`);
    }
  }
  if (typeof run.id !== 'string' || !run.id.trim()
    || typeof opts.name !== 'string' || typeof opts.niche !== 'string'
    || typeof opts.format !== 'string') {
    errors.push('run id and template name/niche/format must be text — template not derived');
  }
  if (run.scenes.length > TEMPLATE_MAX_SLOTS) {
    errors.push(`source has ${run.scenes.length} scenes, over the ${TEMPLATE_MAX_SLOTS}-slot cap`);
  }
  for (const [i, s] of run.scenes.entries()) {
    if (!s || typeof s !== 'object') {
      errors.push(`scene ${i + 1} is corrupt — template not derived`);
      continue;
    }
    if (!Number.isFinite(s.durationSec) || s.durationSec < TEMPLATE_MIN_SLOT_SEC || s.durationSec > TEMPLATE_MAX_SLOT_SEC) {
      errors.push(`scene ${i + 1} duration ${s.durationSec}s is outside ${TEMPLATE_MIN_SLOT_SEC}–${TEMPLATE_MAX_SLOT_SEC}s`);
    }
    for (const value of [s.voiceoverLine, s.onScreenCaption, s.visualIntent,
      s.fallbackRung, s.visualSourceType, s.transitionIn,
      s.captionAnimation, s.safeZoneNote]) {
      if (templateUnsafeText(value)) {
        errors.push(`scene ${i + 1} text carries sensitive/guarantee/injection/clearance text — withheld without echo; template not derived`);
        break;
      }
    }
  }
  if (errors.length) return { ok: false, errors };

  run = { ...run, title: typeof run.title === 'string' ? run.title : '',
    hook: typeof run.hook === 'string' ? run.hook : '' };
  const total = run.scenes.reduce((a, s) => a + round1(s.durationSec), 0);
  const notes: string[] = [
    'Template carries structure only — no source captions, hook, or figures are stored or reused.',
    'Template grants no licence: applying needs your own licensed music and footage.',
  ];

  // Number slots: only figures that actually appear verbatim in a scene.
  const figures = parseBuyerFigures(run.buyerDetail);
  const numberSlots: NumberSlot[] = [];
  figures.forEach((fig, fi) => {
    const sceneIndex = run.scenes.findIndex(
      (s) => (typeof s.onScreenCaption === 'string' && s.onScreenCaption.includes(fig.display))
        || (typeof s.voiceoverLine === 'string' && s.voiceoverLine.includes(fig.display)),
    );
    if (sceneIndex === -1) {
      notes.push(`Buyer figure "${fig.display}" never appears in a scene — no number slot created for it.`);
      return;
    }
    numberSlots.push({
      id: `num-${numberSlots.length + 1}`,
      sceneIndex,
      fieldKey: `figure_${fi + 1}`,
      unitKey: fig.unitKey,
      // Structure only: a label carrying a literal figure would
      // ride a stale claim into every apply (batch 35).
      labelHint: fig.label.replace(/[\p{Nd}][\p{L}\p{M}\p{N},.]*/gu, '').replace(/\s+/g, ' ').trim(),
      required: true,
    });
  });
  const numberScenes = new Set(numberSlots.map((n) => n.sceneIndex));

  const clipSlots: ClipSlot[] = run.scenes.map((s, i) => ({
    id: `clip-${i + 1}`,
    sceneIndex: i,
    role: roleFor(s, i, run.scenes.length),
    durationSec: round1(s.durationSec),
    shareOfReel: total > 0 ? round1(s.durationSec) / total : 0,
    visualRung: s.fallbackRung ?? s.visualSourceType,
    visualIntent: s.visualIntent && !/\p{Nd}/u.test(s.visualIntent) ? s.visualIntent : undefined,
    aspect: '9:16',
    transitionIn: s.transitionIn,
  }));

  const textSlots: TextSlot[] = [];
  run.scenes.forEach((s, i) => {
    const hasNumber = numberScenes.has(i);
    if (i === 0 && run.hook.trim()) {
      textSlots.push({
        id: `text-hook`, sceneIndex: 0, kind: 'hook',
        grammar: 'hook', maxChars: Math.max(20, run.hook.trim().length),
        maxWords: Math.max(4, run.hook.trim().split(/\s+/).length),
        shapeNote: shapeNote(run.hook, hasNumber), containsNumberSlot: hasNumber,
      });
    }
    if (typeof s.onScreenCaption === 'string' && s.onScreenCaption.trim()) {
      textSlots.push({
        id: `text-cap-${i + 1}`, sceneIndex: i, kind: 'caption',
        grammar: s.captionAnimation ?? 'plain_caption',
        maxChars: Math.max(16, s.onScreenCaption.trim().length),
        maxWords: Math.max(3, s.onScreenCaption.trim().split(/\s+/).length),
        shapeNote: shapeNote(s.onScreenCaption, hasNumber),
        containsNumberSlot: hasNumber,
      });
    }
    if (typeof s.voiceoverLine === 'string' && s.voiceoverLine.trim()) {
      textSlots.push({
        id: `text-vo-${i + 1}`, sceneIndex: i, kind: 'voiceover',
        grammar: 'spoken_line',
        maxChars: Math.max(24, s.voiceoverLine.trim().length),
        maxWords: Math.max(4, s.voiceoverLine.trim().split(/\s+/).length),
        shapeNote: shapeNote(s.voiceoverLine, hasNumber),
        containsNumberSlot: hasNumber,
      });
    }
  });

  const bpm = run.musicTrack?.bpm ?? null;
  const bgmSlot: BgmSlot = {
    bpm: bpm != null && Number.isFinite(bpm) ? bpm : null,
    energy: bpm == null ? 'unknown' : bpm < 90 ? 'low' : bpm < 125 ? 'mid' : 'high',
    hasBeatMap: (run.musicTrack?.beatTimestampsSec?.length ?? 0) > 0,
    moodTag: run.brandKitSnapshot?.defaultMusicMood,
    licenceNote: run.musicTrack
      ? `Source used a track under: ${run.musicTrack.licence}. That licence does not transfer with this template — supply your own licensed track.`
      : 'Source had no licensed music track. Supply your own licensed track when applying.',
  };

  const layoutZones = [...new Set(run.scenes.map((s) => s.safeZoneNote).filter(Boolean))];
  const draft: Omit<ReelTemplate, 'structureHash'> = {
    schemaVersion: TEMPLATE_SCHEMA_VERSION,
    id: `template-${run.id}`,
    name: opts.name.trim() || run.title.trim() || 'Untitled template',
    niche: opts.niche.trim().toLowerCase(),
    format: opts.format.trim().toLowerCase(),
    createdAt: opts.now ?? new Date().toISOString(),
    sourceRunId: run.id,
    totalDurationSec: round1(total),
    clipSlots, textSlots, numberSlots, bgmSlot,
    style: {
      captionGrammar: run.karaokeStyle ?? 'plain_caption',
      karaokeStyle: run.karaokeStyle,
      layoutZones,
      hookShape: {
        maxChars: Math.max(20, run.hook.trim().length),
        firstSceneSec: round1(run.scenes[0].durationSec),
        shapeNote: shapeNote(run.hook, numberScenes.has(0)),
      },
      loopStrategy: run.loopStrategy,
      targetPacingSec: run.targetPacingSec,
    },
    applyCount: 0,
    honestyNotes: notes,
  };
  return { ok: true, template: { ...draft, structureHash: templateStructureHash(draft) } };
}

// ── Serialize / sanitize ─────────────────────────────────────────────

export function serializeTemplate(t: ReelTemplate): string {
  // Batch 59: a forged sensitive template serialized verbatim.
  // Only a template that passes sanitize (incl. the unsafe-text
  // scan) exports; anything else withholds as ''.
  const clean = sanitizeTemplate(t);
  if (!clean.ok) return '';
  // Batch 123: a throwing getter / circular extra field
  // withholds the export ('') instead of throwing echoing.
  try {
    const json = JSON.stringify(clean.template);
    return templateValueUnsafe(clean.template) ? '' : json;
  } catch { return ''; }
}

export type SanitizeResult =
  | { ok: true; template: ReelTemplate }
  | { ok: false; errors: string[] };

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
// Batch 35 (batch34 hunt): sanitize was blind to sceneIndex/share/
// total/maxWords and literal figures in grammar/shapeNote/labelHint/
// visualIntent, and a licenceNote could claim "fully cleared" — the
// structure hash excludes all of them, so they are checked here.
const RESTRICTIVE_LICENCE = /\b(unknown|unlicensed|no licen[cs]e|non[-]?commercial|\bnc\b|editorial|personal use only|no commercial|proprietary)\b/i;
const PLACEHOLDER_TEXT = /\[[^\]]*\]|\{[^}]*\}|【[^】]*】|〔[^〕]*〕|〈[^〉]*〉|_{2,}|\b(x{2,}|n\/a|tbd|todo|placeholder)\b/i;
const INVISIBLE_TEXT = /[\u00ad\u034f\u061c\u180b-\u180f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\uffa0]/;
const hasLiteralFigure = (v: unknown): boolean => isStr(v) && /\p{Nd}/u.test(v);
const shapeNoteHasLiteral = (v: unknown): boolean =>
  isStr(v) && /\p{Nd}/u.test(v.replace(/^\p{Nd}+ words?/u, ''));

/** Strict validation. Anything off-spec is rejected with reasons. */
export function sanitizeTemplate(raw: unknown): SanitizeResult {
  const errors: string[] = [];
  let value: unknown = raw;
  if (typeof raw === 'string') {
    try { value = JSON.parse(raw); } catch { return { ok: false, errors: ['not valid JSON'] }; }
  }
  if (!isObj(value)) return { ok: false, errors: ['template is not an object'] };
  // Batch 123 (batch122 hunt #2): work on a bounded deep
  // snapshot — throwing getters / cycles / over-bound shapes
  // reject withheld instead of throwing echoing, and the
  // returned template is never the caller's live object.
  let snapshot: unknown;
  try { snapshot = snapshotTemplateValue(value); } catch {
    return { ok: false, errors: ['template is unreadable or over-bound (withheld) — not sanitized'] };
  }
  if (!isObj(snapshot)) return { ok: false, errors: ['template is not an object'] };
  const t = snapshot;
  // Batch 59: forged phone/guarantee/clearance text anywhere in
  // the template (id/name/niche/slots/notes) rejects, no echo.
  if (templateValueUnsafe(t)) {
    errors.push('template carries sensitive/guarantee/injection/clearance text — withheld without echo; templates carry structure only');
  }
  if (t.schemaVersion !== TEMPLATE_SCHEMA_VERSION) {
    errors.push(`unsupported schemaVersion ${JSON.stringify(t.schemaVersion)} (expected ${TEMPLATE_SCHEMA_VERSION})`);
  }
  for (const k of ['id', 'name', 'niche', 'format', 'structureHash']) {
    if (!isStr(t[k]) || !(t[k] as string).trim()) errors.push(`${k} must be a non-empty string`);
  }
  // Batch 123: forged createdAt (2999-13-45, not-a-date,
  // 2999-01-01) no longer sanitizes ok:true or serializes.
  if (!isValidTemplateCreatedAt(t.createdAt)) {
    errors.push('createdAt must be a real bounded ISO date (calendar-valid, 2020–2100; supplied value withheld)');
  }
  if (!isNum(t.totalDurationSec) || t.totalDurationSec <= 0) errors.push('totalDurationSec must be a positive number');
  if (!isNum(t.applyCount) || t.applyCount < 0 || !Number.isInteger(t.applyCount)) errors.push('applyCount must be a non-negative integer');

  const clipSlots = Array.isArray(t.clipSlots) ? t.clipSlots : null;
  if (!clipSlots || clipSlots.length === 0) errors.push('clipSlots must be a non-empty array');
  if (clipSlots && clipSlots.length > TEMPLATE_MAX_SLOTS) errors.push(`clipSlots over the ${TEMPLATE_MAX_SLOTS}-slot cap`);
  const ids = new Set<string>();
  const checkId = (id: unknown, where: string) => {
    if (!isStr(id) || !id.trim()) { errors.push(`${where} id missing`); return; }
    if (ids.has(id)) errors.push(`duplicate slot id "${id}"`);
    ids.add(id);
  };
  clipSlots?.forEach((s, i) => {
    if (!isObj(s)) { errors.push(`clipSlots[${i}] is not an object`); return; }
    checkId(s.id, `clipSlots[${i}]`);
    if (s.sceneIndex !== i) errors.push(`clipSlots[${i}] sceneIndex ${String(s.sceneIndex)} !== ${i} — plan order would scramble`);
    if (!['hook', 'proof', 'body', 'payoff'].includes(s.role as string)) errors.push(`clipSlots[${i}] role invalid`);
    if (!isNum(s.durationSec) || s.durationSec < TEMPLATE_MIN_SLOT_SEC || s.durationSec > TEMPLATE_MAX_SLOT_SEC) {
      errors.push(`clipSlots[${i}] durationSec out of range`);
    }
    if (!isNum(s.shareOfReel) || s.shareOfReel < 0 || s.shareOfReel > 1) {
      errors.push(`clipSlots[${i}] shareOfReel ${String(s.shareOfReel)} is outside 0..1`);
    }
    if (s.aspect !== '9:16') errors.push(`clipSlots[${i}] aspect must be 9:16`);
    if (!isStr(s.visualRung) || !s.visualRung.trim()) errors.push(`clipSlots[${i}] visualRung missing`);
    if (s.visualIntent !== undefined && !isStr(s.visualIntent)) errors.push(`clipSlots[${i}] visualIntent must be a string`);
    if (hasLiteralFigure(s.visualIntent)) errors.push(`clipSlots[${i}] visualIntent carries a literal figure — templates carry structure only, not source claims`);
    if (s.transitionIn !== undefined && !isStr(s.transitionIn)) errors.push(`clipSlots[${i}] transitionIn must be a string`);
  });
  if (clipSlots && clipSlots.length && isNum(t.totalDurationSec)) {
    const sum = clipSlots.reduce((a, s) => a + (isObj(s) && isNum(s.durationSec) ? s.durationSec : 0), 0);
    if (Math.abs(t.totalDurationSec - sum) > 0.21) {
      errors.push(`totalDurationSec ${t.totalDurationSec} !== slot sum ${sum.toFixed(1)} — template does not reconcile`);
    }
    const shareSum = clipSlots.reduce((a, s) => a + (isObj(s) && isNum(s.shareOfReel) ? s.shareOfReel : 0), 0);
    if (Math.abs(shareSum - 1) > 0.05) errors.push(`shareOfReel values sum to ${shareSum.toFixed(2)}, not 1`);
  }
  const textSlots = Array.isArray(t.textSlots) ? t.textSlots : null;
  if (!textSlots) errors.push('textSlots must be an array');
  const sceneCount = clipSlots?.length ?? 0;
  textSlots?.forEach((s, i) => {
    if (!isObj(s)) { errors.push(`textSlots[${i}] is not an object`); return; }
    checkId(s.id, `textSlots[${i}]`);
    if (!Number.isInteger(s.sceneIndex) || (s.sceneIndex as number) < 0 || (s.sceneIndex as number) >= sceneCount) {
      errors.push(`textSlots[${i}] sceneIndex ${String(s.sceneIndex)} is outside the reel`);
    }
    if (!['hook', 'caption', 'voiceover'].includes(s.kind as string)) errors.push(`textSlots[${i}] kind invalid`);
    if (!isStr(s.grammar) || !s.grammar.trim()) errors.push(`textSlots[${i}] grammar missing`);
    if (hasLiteralFigure(s.grammar)) errors.push(`textSlots[${i}] grammar carries literal source text/figures — structure only`);
    if (!isStr(s.shapeNote)) errors.push(`textSlots[${i}] shapeNote missing`);
    if (shapeNoteHasLiteral(s.shapeNote)) errors.push(`textSlots[${i}] shapeNote carries literal source text/figures — structure only`);
    if (!isNum(s.maxChars) || !Number.isInteger(s.maxChars) || s.maxChars < 1 || s.maxChars > 2000) errors.push(`textSlots[${i}] maxChars out of range`);
    if (!isNum(s.maxWords) || !Number.isInteger(s.maxWords) || s.maxWords < 1 || s.maxWords > 60) errors.push(`textSlots[${i}] maxWords ${String(s.maxWords)} is implausible`);
    if (typeof s.containsNumberSlot !== 'boolean') errors.push(`textSlots[${i}] containsNumberSlot must be a boolean`);
  });
  const numberSlots = Array.isArray(t.numberSlots) ? t.numberSlots : null;
  if (!numberSlots) errors.push('numberSlots must be an array');
  numberSlots?.forEach((s, i) => {
    if (!isObj(s)) { errors.push(`numberSlots[${i}] is not an object`); return; }
    checkId(s.id, `numberSlots[${i}]`);
    if (!Number.isInteger(s.sceneIndex) || (s.sceneIndex as number) < 0 || (s.sceneIndex as number) >= sceneCount) {
      errors.push(`numberSlots[${i}] sceneIndex ${String(s.sceneIndex)} is outside the reel`);
    }
    if (!isStr(s.fieldKey) || !s.fieldKey.trim() || !isStr(s.unitKey) || !s.unitKey.trim()) errors.push(`numberSlots[${i}] fieldKey/unitKey missing`);
    if (!isStr(s.labelHint)) errors.push(`numberSlots[${i}] labelHint missing`);
    if (hasLiteralFigure(s.labelHint)) errors.push(`numberSlots[${i}] labelHint carries a literal figure — stale claim would ride into every apply`);
    if (s.required !== true) errors.push(`numberSlots[${i}] required must be true`);
  });
  if (!isObj(t.bgmSlot)) errors.push('bgmSlot missing');
  else {
    const b = t.bgmSlot;
    if (!(b.bpm === null || (isNum(b.bpm) && b.bpm >= 40 && b.bpm <= 220))) errors.push('bgmSlot.bpm must be null or 40–220');
    if (!['low', 'mid', 'high', 'unknown'].includes(b.energy as string)) errors.push('bgmSlot.energy invalid');
    if (!isStr(b.licenceNote) || !b.licenceNote.trim()) errors.push('bgmSlot.licenceNote missing — licence honesty is not optional');
    else if (!/does not transfer|no licensed|supply your own/i.test(b.licenceNote)
      || /fully cleared|cleared for commercial/i.test(b.licenceNote)) {
      errors.push('bgmSlot.licenceNote does not state the licence does not transfer (or claims clearance) — a template grants no licence');
    }
    if (typeof b.hasBeatMap !== 'boolean') errors.push('bgmSlot.hasBeatMap must be a boolean');
    if (b.moodTag !== undefined && !isStr(b.moodTag)) errors.push('bgmSlot.moodTag must be a string');
  }
  if (!isObj(t.style)) errors.push('style profile missing');
  else {
    const st = t.style;
    if (!isStr(st.captionGrammar)) errors.push('style.captionGrammar missing');
    if (!Array.isArray(st.layoutZones) || st.layoutZones.some((z) => !isStr(z))) errors.push('style.layoutZones must be strings');
    if (!isObj(st.hookShape) || !isNum(st.hookShape.maxChars) || !isNum(st.hookShape.firstSceneSec)
      || !isStr(st.hookShape.shapeNote) || shapeNoteHasLiteral(st.hookShape.shapeNote)) {
      errors.push('style.hookShape is corrupt or carries literal figures');
    }
    if (st.targetPacingSec !== undefined && (!isNum(st.targetPacingSec) || st.targetPacingSec <= 0)) {
      errors.push('style.targetPacingSec must be finite positive');
    }
  }
  if (t.honestyNotes !== undefined
    && (!Array.isArray(t.honestyNotes) || t.honestyNotes.some((n) => !isStr(n)))) {
    errors.push('honestyNotes must be strings');
  }
  if (errors.length) {
    // Still report a stale hash alongside structural errors so a
    // tampered template reads as tampered, not merely malformed.
    try {
      if (Array.isArray(t.clipSlots) && Array.isArray(t.textSlots) && Array.isArray(t.numberSlots)
        && isObj(t.bgmSlot) && isStr(t.format) && isStr(t.structureHash)) {
        const recomputed = templateStructureHash(t as unknown as ReelTemplate);
        if (recomputed !== t.structureHash) {
          errors.push(`structureHash mismatch (stored ${t.structureHash}, recomputed ${recomputed}) — template is corrupt or was edited outside the slot model`);
        }
      }
    } catch { /* structural errors already recorded */ }
    return { ok: false, errors };
  }

  const template = t as unknown as ReelTemplate;
  const recomputed = templateStructureHash(template);
  if (recomputed !== template.structureHash) {
    return { ok: false, errors: [`structureHash mismatch (stored ${template.structureHash}, recomputed ${recomputed}) — template is corrupt or was edited outside the slot model`] };
  }
  return { ok: true, template };
}

export function deserializeTemplate(json: string): SanitizeResult {
  return sanitizeTemplate(json);
}

// ── Library ──────────────────────────────────────────────────────────

export interface LibraryLoadReport {
  loaded: number;
  rejected: { index: number; errors: string[] }[];
}

export class TemplateLibrary {
  private byId = new Map<string, ReelTemplate>();

  /** Adds, deduping by structure hash: same structure = same template. */
  add(t: ReelTemplate): { added: boolean; dedupedInto?: string; errors?: string[] } {
    const clean = sanitizeTemplate(t);
    if (!clean.ok) return { added: false, errors: clean.errors };
    for (const existing of this.byId.values()) {
      if (existing.structureHash === clean.template.structureHash) {
        return { added: false, dedupedInto: existing.id };
      }
    }
    if (this.byId.has(clean.template.id)) {
      return { added: false, errors: [`id "${clean.template.id}" already in library with different structure`] };
    }
    // Batch 60 (batch59 follow-up): sanitize returns the caller's
    // object by reference, so mutating it after add() used to
    // corrupt the stored template and toJSON() exported the
    // mutation verbatim (serializeTemplate was screened, the
    // library was not). Store a copy; get/list/search hand out
    // copies too, so no outside reference reaches stored state.
    try {
      this.byId.set(clean.template.id, structuredClone(clean.template));
    } catch {
      return { added: false, errors: ['template is unreadable (withheld) — not added'] };
    }
    return { added: true };
  }

  get(id: string): ReelTemplate | undefined {
    const t = this.byId.get(id);
    return t ? structuredClone(t) : undefined;
  }
  get size(): number { return this.byId.size; }

  list(filter?: { niche?: string; format?: string }): ReelTemplate[] {
    const niche = typeof filter?.niche === 'string' ? filter.niche.toLowerCase() : '';
    const format = typeof filter?.format === 'string' ? filter.format.toLowerCase() : '';
    return [...this.byId.values()]
      .filter((t) => !niche || t.niche === niche)
      .filter((t) => !format || t.format === format)
      .sort((a, b) => b.applyCount - a.applyCount || a.name.localeCompare(b.name))
      .map((t) => structuredClone(t));
  }

  search(query: string): ReelTemplate[] {
    const q = typeof query === 'string' ? query.trim().toLowerCase() : '';
    if (!q) return this.list();
    return this.list().filter((t) =>
      [t.name, t.niche, t.format].some((f) => f.toLowerCase().includes(q)),
    );
  }

  recordApply(id: string): boolean {
    const t = this.byId.get(id);
    if (!t) return false;
    t.applyCount += 1;
    return true;
  }

  toJSON(): string {
    // Batch 60: defence in depth — re-sanitize on export like
    // serializeTemplate; a stored entry that no longer passes
    // (however it got that way) is withheld, never exported
    // verbatim. Clean entries round-trip unchanged.
    const clean = [...this.byId.values()].flatMap((t) => {
      const s = sanitizeTemplate(t);
      return s.ok && !templateValueUnsafe(s.template) ? [s.template] : [];
    });
    return JSON.stringify(clean);
  }

  static fromJSON(json: string): { library: TemplateLibrary; report: LibraryLoadReport } {
    const library = new TemplateLibrary();
    const report: LibraryLoadReport = { loaded: 0, rejected: [] };
    let arr: unknown;
    try { arr = JSON.parse(json); } catch {
      report.rejected.push({ index: -1, errors: ['library JSON is not valid JSON'] });
      return { library, report };
    }
    if (!Array.isArray(arr)) {
      report.rejected.push({ index: -1, errors: ['library JSON is not an array'] });
      return { library, report };
    }
    arr.forEach((raw, index) => {
      const res = library.add(raw as ReelTemplate);
      if (res.added) report.loaded += 1;
      else report.rejected.push({ index, errors: res.errors ?? [`duplicate structure of ${res.dedupedInto}`] });
    });
    return { library, report };
  }
}

// ── One-tap apply ────────────────────────────────────────────────────

export interface ApplyFootage {
  id: string;
  durationSec: number;
  width: number;
  height: number;
  /** Absent/unknown licence blocks `ready` — never assumed cleared. */
  licence?: string;
  commercialAllowed?: boolean;
}

export interface ApplyInput {
  topic: string;
  buyerDetail?: string;
  footage?: ApplyFootage[];
  /** New text per text-slot id. Missing = disclosed placeholder. */
  texts?: Record<string, string>;
  bgm?: { bpm: number | null; licence?: string; commercialAllowed?: boolean };
}

export interface PlannedScene {
  sceneIndex: number;
  role: ClipSlotRole;
  durationSec: number;
  clipSlotId: string;
  footageId: string | null;
  fill: 'footage' | 'placeholder' | 'text_card';
  captionText: string | null;
  voiceoverText: string | null;
  numberBindings: { slotId: string; display: string | null; placeholder: string | null }[];
  /** Exact instruction when the buyer still owes material. */
  instruction?: string;
}

export interface ApplyResult {
  ok: boolean;
  errors: string[];
  scenePlan: PlannedScene[];
  warnings: string[];
  placeholders: string[];
  licenceNotes: string[];
  /** True only when every required slot is honestly filled. */
  ready: boolean;
  approvalGate: 'pending_creator_approval';
  autoPublish: false;
}

export function applyTemplate(template: ReelTemplate, input: ApplyInput): ApplyResult {
  // Batch 59: null template threw on bgmSlot. Sanitize first;
  // corrupt/unsafe template is an honest ok:false, never a throw.
  const clean = sanitizeTemplate(template);
  const base: ApplyResult = {
    ok: false, errors: [], scenePlan: [], warnings: [], placeholders: [],
    licenceNotes: clean.ok ? [clean.template.bgmSlot.licenceNote] : [],
    ready: false,
    approvalGate: 'pending_creator_approval', autoPublish: false,
  };
  if (!clean.ok) return { ...base, errors: clean.errors };
  template = clean.template;
  const rawInput = (typeof input === 'object' && input !== null ? input : {}) as ApplyInput;
  if (typeof rawInput.topic !== 'string' || !rawInput.topic.trim()) {
    return { ...base, errors: ['a new topic is required to apply a template'] };
  }
  // Batch 59: a phone+guarantee topic spliced into shot
  // instructions. Unsafe topic rejects the apply, no echo.
  if (templateUnsafeText(rawInput.topic)) {
    return { ...base, errors: ['topic carries sensitive/guarantee/injection/clearance text — withheld without echo; supply a clean topic'] };
  }
  input = rawInput;

  const warnings: string[] = [];
  const placeholders: string[] = [];
  let ready = true;
  // Batch 35 (batch34 hunt): apply returned ready=true on a
  // unit-mismatched figure, NaN/Infinity footage, and unknown
  // licence + commercialAllowed:true. Corrupt supplied material
  // now blocks ready at source, disclosed — never silently used.
  const topicWords = input.topic.trim().split(/\s+/).filter(Boolean);
  if (topicWords.length < 2 || PLACEHOLDER_TEXT.test(input.topic) || INVISIBLE_TEXT.test(input.topic)) {
    ready = false;
    warnings.push('topic must be at least 2 real words, no placeholder/invisible characters — plan is not ready');
  }
  if (input.buyerDetail !== undefined && typeof input.buyerDetail !== 'string') {
    ready = false;
    warnings.push('buyerDetail must be text — figures were not read from a corrupt detail');
    input = { ...input, buyerDetail: undefined };
  } else if (templateUnsafeText(input.buyerDetail)) {
    // Batch 59: figures are never read from a sensitive/guarantee
    // detail (a phone must not bind as a buyer figure).
    ready = false;
    warnings.push('buyerDetail carries sensitive/guarantee/injection/clearance text — withheld without echo; figures were not read from it');
    input = { ...input, buyerDetail: undefined };
  }
  if (input.texts !== undefined) {
    if (typeof input.texts !== 'object' || input.texts === null || Array.isArray(input.texts)) {
      ready = false;
      warnings.push('texts must be an object of strings');
      input = { ...input, texts: {} };
    } else {
      for (const [k, v] of Object.entries(input.texts)) {
        const shownKey = templateUnsafeText(k) ? '(withheld slot id)' : k;
        if (typeof v !== 'string') {
          ready = false;
          warnings.push(`text "${shownKey}" is not a string — slot is not filled`);
        } else if (templateUnsafeText(v)) {
          ready = false;
          warnings.push(`text "${shownKey}" carries sensitive/guarantee/injection/clearance text — withheld without echo, slot is not filled`);
        } else if (PLACEHOLDER_TEXT.test(v) || INVISIBLE_TEXT.test(v)) {
          ready = false;
          warnings.push(`text "${shownKey}" contains placeholder/invisible characters — not ready`);
        }
      }
    }
  }
  const licenceBlocksReady = (label: string, licence: unknown, commercial: unknown): void => {
    if (templateUnsafeText(licence)) {
      // Clearance prose is a claim, never evidence (licence
      // honesty): caps ready, withheld without echo.
      ready = false;
      base.licenceNotes.push(`${label}: licence text carries sensitive/guarantee/clearance claims — withheld without echo, not cleared for a commercial reel.`);
    } else if (typeof licence !== 'string' || !licence.trim()) {
      ready = false;
      base.licenceNotes.push(`${label}: licence absent — unknown licence blocks ready — not cleared, never assumed cleared.`);
    } else if (commercial !== true) {
      ready = false;
      base.licenceNotes.push(`${label}: licence "${licence}" carried verbatim, commercial use not confirmed — not cleared for a commercial reel.`);
    } else if (RESTRICTIVE_LICENCE.test(licence)) {
      ready = false;
      base.licenceNotes.push(`${label}: licence "${licence}" is restrictive/unknown yet commercialAllowed=true — contradiction blocks ready; licence carried verbatim, never relabelled.`);
    } else {
      base.licenceNotes.push(`${label}: licence carried verbatim ("${licence}") — applying does not clear rights.`);
    }
  };
  if (input.footage !== undefined && !Array.isArray(input.footage)) {
    ready = false;
    warnings.push('footage must be an array');
    input = { ...input, footage: [] };
  }
  {
    const footageIds = new Set<string>();
    for (const [i, clip] of (input.footage ?? []).entries()) {
      const c = clip as ApplyFootage;
      if (!c || typeof c !== 'object') { ready = false; warnings.push(`footage ${i + 1} is not an object`); continue; }
      if (typeof c.id !== 'string' || !c.id.trim() || footageIds.has(c.id)
        || templateUnsafeText(c.id)) {
        ready = false; warnings.push(`footage ${i + 1} id is missing/duplicated or carries sensitive text (withheld)`);
      } else footageIds.add(c.id);
      if (!Number.isFinite(c.durationSec) || c.durationSec <= 0 || c.durationSec > 3600) {
        ready = false; warnings.push(`footage ${templateUnsafeText(c.id) ? '(withheld id)' : String(c.id)} durationSec ${String(c.durationSec)} is not finite positive — not ready`);
      }
      if (!Number.isInteger(c.width) || !Number.isInteger(c.height) || c.width < 16 || c.height < 16) {
        ready = false; warnings.push(`footage ${templateUnsafeText(c.id) ? '(withheld id)' : String(c.id)} dimensions ${String(c.width)}x${String(c.height)} are not integers >=16 — not ready`);
      }
      licenceBlocksReady(`Footage ${templateUnsafeText(c.id) ? '(withheld id)' : String(c.id)}`, c.licence, c.commercialAllowed);
    }
  }

  // Bind number slots to NEW buyer figures: same unit first, then order.
  const figures = parseBuyerFigures(input.buyerDetail);
  const usedFigures = new Set<number>();
  const bindings = new Map<string, string | null>();
  for (const slot of template.numberSlots) {
    let idx = figures.findIndex((f, i) => !usedFigures.has(i) && f.unitKey === slot.unitKey);
    if (idx === -1) idx = figures.findIndex((_, i) => !usedFigures.has(i));
    if (idx === -1) {
      bindings.set(slot.id, null);
      ready = false;
      const ph = `[your figure${slot.labelHint ? `: ${slot.labelHint}` : ''}]`;
      placeholders.push(`Number slot ${slot.id} (scene ${slot.sceneIndex + 1}) needs your real figure — placeholder ${ph} shown, nothing invented.`);
    } else {
      usedFigures.add(idx);
      bindings.set(slot.id, figures[idx].display); // verbatim, never reformatted
      if (figures[idx].unitKey !== slot.unitKey) {
        // A wrong-unit figure in a number slot is a false claim in
        // the slot's shape — blocks ready, not just a warning.
        ready = false;
        warnings.push(`Number slot ${slot.id} expected unit "${slot.unitKey}" but bound your "${figures[idx].display}" (${figures[idx].unitKey}) — a wrong-unit figure blocks ready; supply a figure in the expected unit.`);
      }
    }
  }
  if (figures.length > usedFigures.size) {
    warnings.push(`${figures.length - usedFigures.size} of your figures had no slot in this template and were not used.`);
  }

  // Footage: assign in order to clip slots that need real footage.
  const footage = [...(input.footage ?? [])];
  const scenePlan: PlannedScene[] = template.clipSlots.map((slot) => {
    const capSlot = template.textSlots.find((s) => s.sceneIndex === slot.sceneIndex && s.kind === 'caption');
    const voSlot = template.textSlots.find((s) => s.sceneIndex === slot.sceneIndex && s.kind === 'voiceover');
    const fillText = (ts: TextSlot | undefined): string | null => {
      if (!ts) return null;
      const rawText = input.texts?.[ts.id];
      const text = typeof rawText === 'string' && !templateUnsafeText(rawText)
        ? rawText.trim() : '';
      if (!text) {
        ready = false;
        placeholders.push(`Text slot ${ts.id} (${ts.kind}, scene ${ts.sceneIndex + 1}, ${ts.shapeNote}, max ${ts.maxChars} chars) is empty — write it for "${input.topic.trim()}".`);
        return null;
      }
      if (text.length > ts.maxChars) {
        ready = false;
        warnings.push(`Text slot ${ts.id} overflows: ${text.length} chars over the ${ts.maxChars}-char cap. Kept in full, not truncated — shorten it or pick a roomier template.`);
      }
      const wordCount = text.split(/\s+/).filter(Boolean).length;
      if (wordCount > ts.maxWords) {
        ready = false;
        warnings.push(`Text slot ${ts.id} exceeds its ${ts.maxWords}-word cap (${wordCount} words) — word overflow blocks ready, kept in full not truncated.`);
      }
      return text;
    };

    let footageId: string | null = null;
    let fill: PlannedScene['fill'] = 'placeholder';
    let instruction: string | undefined;
    if (slot.visualRung === 'text_card' || slot.visualRung === 'hook_card' || slot.visualRung === 'proof_card') {
      fill = 'text_card';
    } else {
      const clip = footage.shift();
      if (!clip) {
        ready = false;
        instruction = `Film or supply a ${slot.durationSec}s vertical (9:16) ${slot.role} clip for scene ${slot.sceneIndex + 1} about "${input.topic.trim()}".`;
        placeholders.push(`Clip slot ${slot.id} (scene ${slot.sceneIndex + 1}, ${slot.role}) has no footage — shot-list instruction issued instead of stock passed off as yours.`);
      } else {
        footageId = templateUnsafeText(clip.id) ? null : clip.id;
        fill = 'footage';
        if (clip.durationSec < slot.durationSec) {
          const factor = clip.durationSec / slot.durationSec;
          warnings.push(`Footage ${templateUnsafeText(clip.id) ? '(withheld id)' : clip.id} is ${clip.durationSec}s for a ${slot.durationSec}s slot (scene ${slot.sceneIndex + 1}) — slow it to ${factor.toFixed(2)}x, loop it, or supply a longer take.`);
          if (factor < 0.5) ready = false;
        } else if (clip.durationSec > slot.durationSec * 1.5) {
          warnings.push(`Footage ${templateUnsafeText(clip.id) ? '(withheld id)' : clip.id} is ${clip.durationSec}s for a ${slot.durationSec}s slot (scene ${slot.sceneIndex + 1}) — it will be trimmed; choose the ${slot.durationSec}s that matters.`);
        }
        const ratio = clip.height > 0 ? clip.width / clip.height : 0;
        if (Math.abs(ratio - 9 / 16) > 0.03) {
          warnings.push(`Footage ${templateUnsafeText(clip.id) ? '(withheld id)' : clip.id} is ${clip.width}x${clip.height}, not 9:16 (scene ${slot.sceneIndex + 1}) — it needs a reframe/crop and may lose edges.`);
        }
        // Licence verdict already recorded for every supplied clip
        // above (licenceBlocksReady) — no second, weaker check here.
      }
    }

    return {
      sceneIndex: slot.sceneIndex,
      role: slot.role,
      durationSec: slot.durationSec,
      clipSlotId: slot.id,
      footageId,
      fill,
      captionText: fillText(capSlot),
      voiceoverText: fillText(voSlot),
      numberBindings: template.numberSlots
        .filter((n) => n.sceneIndex === slot.sceneIndex)
        .map((n) => ({
          slotId: n.id,
          display: bindings.get(n.id) ?? null,
          placeholder: bindings.get(n.id) ? null : `[your figure${n.labelHint ? `: ${n.labelHint}` : ''}]`,
        })),
      instruction,
    };
  });

  if (footage.length) warnings.push(`${footage.length} supplied clip(s) had no slot and were not used.`);
  if (!input.bgm) {
    ready = false;
    placeholders.push(`BGM slot (${template.bgmSlot.energy} energy${template.bgmSlot.bpm ? `, ~${template.bgmSlot.bpm} BPM` : ''}) has no track — supply your own licensed track.`);
  } else if (typeof input.bgm !== 'object') {
    ready = false;
    warnings.push('bgm must be an object — plan is not ready');
  } else {
    licenceBlocksReady('BGM track', input.bgm.licence, input.bgm.commercialAllowed);
    if (input.bgm.bpm == null || !Number.isFinite(input.bgm.bpm) || input.bgm.bpm < 40 || input.bgm.bpm > 220) {
      ready = false;
      warnings.push(`BGM bpm ${String(input.bgm.bpm)} is unmeasured/corrupt — beat-synced cuts cannot be planned, not ready`);
    }
    if (template.bgmSlot.bpm != null && input.bgm.bpm != null && Math.abs(input.bgm.bpm - template.bgmSlot.bpm) > 15) {
      warnings.push(`BGM is ${input.bgm.bpm} BPM vs the template's ${template.bgmSlot.bpm} BPM — beat-synced cuts will land differently; re-plan cuts to the new track.`);
    }
  }

  return {
    ...base, ok: true, scenePlan, warnings, placeholders,
    ready, licenceNotes: base.licenceNotes,
  };
}
