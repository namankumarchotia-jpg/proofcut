/**
 * Batch 31B — night-luminance sampler (pure half).
 *
 * Batch 30 wired the strict night audit into approval/render, but no
 * sampler wrote `ReelRun.nightLuminanceSamples`, so night read
 * unmeasured on every real run. This module is the deterministic
 * plan + assembly half; `server/nightFrameSampler.ts` is the local
 * ffmpeg extraction half that feeds it real pixels. Zero provider
 * quota: frame extraction is local ffmpeg over files already on
 * disk, card colour is arithmetic over the recorded brand hex.
 *
 * Honesty contract (binding, same as nightLuminance/framePixelSampling):
 * - A scene is measured only from extracted frame pixels
 *   (`frame_sample`, via sceneLuminanceSamplesFromFrames) or from a
 *   known designed-card surface colour (`card_colour`). Everything
 *   else stays `declared_only` with no values = unmeasured in the
 *   strict audit, which then cannot pass. Absent pixels are never
 *   assumed dark.
 * - Frame samples measure the SOURCE asset frame at the scene's
 *   midpoint, not the rendered composite (captions/scrim/crop are
 *   not in the pixels). The disclosure says so every time; the
 *   rendered-frame read remains owed at render time.
 * - Card colour is the brand background hex the canvas/ASS renderer
 *   fills behind card scenes; text ink luminance is not measured.
 * - Corrupt scene identity/duration is carried through unrepaired
 *   so the strict audit hard-blocks it at approval instead of the
 *   sampler quietly fixing (or hiding) it.
 *
 * Batch 53 source fix (batch52 hunt item 4): assemble only trusts
 * plans THIS module issued (WeakMap registry + snapshot, like
 * uploadLicenceAck) — a forged/spread/serialized card_colour plan
 * previously read measured/pass, phone reason and all. A frame
 * needs at least 64 valid luminance samples at >=50% coverage
 * (ONE sample previously read measured/pass). Sanitize-on-load
 * consistency-checks records (measured-on-unmeasured, banana
 * measuredAt, phone/licence-cleared disclosures, composite
 * scene/sample mismatch, traversal filenames and absurd geometry
 * previously survived). Scenes past the 24 cap are carried as
 * disclosed unmeasured items, never silently truncated. Duplicate
 * scenes/assets degrade by name instead of first-wins. Asset mime
 * types are allowlisted (video/evil previously planned frame
 * extraction) and asset ids are validated before they can echo
 * into a reason. Every entry point is null/accessor-safe.
 */
import {
  auditNightLuminance,
  relativeLuminanceOfHex,
  type NightLuminanceAudit,
  type SceneLuminanceSample,
} from './nightLuminance';
import {
  sceneLuminanceSamplesFromFrames,
  type PixelGrid,
  type SceneFrameInput,
} from './framePixelSampling';

import { CLEARANCE_CLAIM_SOURCE } from './proofCard';

export const NIGHT_SAMPLER_VERSION = 'night-sampler-v1-2026-12-14-batch31';
/** Hard cap on scenes sampled per run (pipeline caps scenes at 12). */
export const NIGHT_SAMPLER_MAX_SCENES = 24;
/** Minimum valid frame luminance samples for a measured scene. */
export const NIGHT_MIN_FRAME_SAMPLES = 64;
/** Upper bound on supplied frame cells/samples per scene (DoS cap). */
export const NIGHT_MAX_FRAME_CELLS = 1_000_000;

export interface NightSamplerScene {
  sceneNumber: number;
  durationSec: number;
  visualAssetId?: string | null;
  visualSourceType?: string | null;
  visualIntent?: string | null;
  fallbackRung?: string | null;
  /** Start offset inside the source clip, when recorded. */
  sourceStartSec?: number | null;
  creatorPlaceholder?: unknown;
}

export interface NightSamplerAsset {
  id: string;
  mediaKind?: 'image' | 'video' | 'audio' | string | null;
  mimeType?: string | null;
  durationSec?: number | null;
}

export type NightSampleAction = 'frame_extract' | 'card_colour' | 'unmeasured';

export interface NightSamplePlanItem {
  sceneNumber: number;
  durationSec: number;
  action: NightSampleAction;
  assetId: string | null;
  /** Seek inside the source asset for frame_extract; null otherwise. */
  seekSec: number | null;
  /** Card surface hex for card_colour; null otherwise. */
  cardSurfaceHex: string | null;
  reason: string;
}

const CARD_RUNGS = new Set(['text_card', 'proof_card', 'hook_card']);
const CARD_SOURCES = new Set(['text_card', 'proof_card']);

/** Mime allowlist: only decodable still/video/audio types plan extraction. */
const MIME_KIND: Record<string, 'image' | 'video' | 'audio'> = {
  'image/png': 'image', 'image/jpeg': 'image', 'image/jpg': 'image',
  'image/webp': 'image', 'image/gif': 'image', 'image/heic': 'image',
  'image/heif': 'image', 'image/avif': 'image', 'image/bmp': 'image',
  'image/tiff': 'image',
  'video/mp4': 'video', 'video/webm': 'video', 'video/quicktime': 'video',
  'video/x-m4v': 'video', 'video/mpeg': 'video', 'video/x-msvideo': 'video',
  'video/3gpp': 'video', 'video/x-matroska': 'video',
  'video/x-ms-wmv': 'video', 'video/x-flv': 'video',
  'audio/mpeg': 'audio', 'audio/wav': 'audio', 'audio/x-wav': 'audio',
  'audio/ogg': 'audio', 'audio/mp4': 'audio', 'audio/aac': 'audio',
  'audio/x-m4a': 'audio', 'audio/m4a': 'audio', 'audio/flac': 'audio',
  'audio/webm': 'audio',
};

const ASSET_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,199}$/;
function saneAssetId(id: unknown): id is string {
  return typeof id === 'string' && ASSET_ID.test(id) && !/^\d{9,}$/.test(id);
}

const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const CONTROL = /[\u0000-\u001f\u007f]/;
const PHONE_LIKE = /(?<![\w.-])\+?\d(?:[ -]?\d){8,}(?![\w-])/;
const EMAIL_LIKE = /[\w.+-]+@[\w-]+\.[\w.]+/;
const SECRET_WORD = /\b(otp|cvv|password|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i;
const INJECTION = /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
// Batch 61: unified onto proofCard CLEARANCE_CLAIM_SOURCE (single source).
const CLEARANCE_CLAIM = new RegExp(CLEARANCE_CLAIM_SOURCE, 'i');
// Batch 90 (batch89 hunt #4): guarantee claims, spelled phones
// and phones in any digit script join the record screen.
const GUARANTEE_CLAIM = /\bguarantee[ds]?\b|gu[a4]r[a4]ntee[ds]?\b/i;
const SPELLED_PHONE = /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b([\s_-]+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
const DIGIT_BASES = [0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66, 0xae6,
  0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xde6, 0xe50, 0xed0, 0xf20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90,
  0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0,
  0xa9f0, 0xaa50, 0xabf0, 0xff10, 0x104a0, 0x11066, 0x110f0, 0x11136,
  0x111d0, 0x112f0, 0x11450, 0x114d0, 0x11650, 0x116c0, 0x11730,
  0x118e0, 0x11950, 0x11c50, 0x11d50, 0x11da0, 0x11f50, 0x16a60,
  0x16ac0, 0x16b50, 0x1e140, 0x1e2f0];
const foldNightDigits = (t: string): string =>
  t.normalize('NFKC').replace(/./gu, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    for (const base of DIGIT_BASES) {
      if (cp >= base && cp <= base + 9) return String(cp - base);
    }
    return ch;
  });

/** Text that may persist in a record/disclosure: clean, never sensitive. */
function cleanRecordText(value: unknown, max: number): value is string {
  if (typeof value !== 'string' || value.trim().length === 0
    || value.length > max) return false;
  const folded = foldNightDigits(value)
    .replace(/\d{4}-\d{2}-\d{2}([ T]\d{2}:\d{2}(:\d{2})?)?/g, ' ');
  return !INVISIBLE.test(value)
    && !CONTROL.test(value)
    && !PHONE_LIKE.test(folded)
    && !(folded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    && !SPELLED_PHONE.test(value)
    && !GUARANTEE_CLAIM.test(value)
    && !EMAIL_LIKE.test(folded)
    && !SECRET_WORD.test(folded)
    && !INJECTION.test(value)
    && !CLEARANCE_CLAIM.test(value);
}

/** Disclosures carry version/date digit runs; strip before screening. */
function cleanDisclosure(value: unknown): value is string {
  if (typeof value !== 'string' || value.trim().length === 0 || value.length > 4000) return false;
  const stripped = value
    .replace(/(night-sampler|composite-night)-v1-\d{4}-\d{2}-\d{2}-batch\d+/g, '')
    .replace(/\d{4}-\d{2}-\d{2}/g, '');
  return cleanRecordText(stripped, 4000) && !INVISIBLE.test(value) && !CONTROL.test(value);
}

const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;
/** Batch 90: sane clock window — 2999 previously read measured/
 * pass in assemble and survived sanitize. */
function validMeasuredAt(value: unknown): value is string {
  if (typeof value !== 'string' || !ISO_TIME.test(value)) return false;
  const ms = Date.parse(value);
  return Number.isFinite(ms) && ms >= Date.UTC(2020, 0, 1)
    && ms <= Date.now() + 5 * 60_000;
}

const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const round3 = (n: number) => Math.round(n * 1000) / 1000;

/** Own data-property value; accessors/inherited values do not count. */
function ownData(obj: object, key: string): unknown {
  const desc = Object.getOwnPropertyDescriptor(obj, key);
  return desc && 'value' in desc ? desc.value : undefined;
}
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/* Issued-plan registries: assemble recomputes from the snapshot of
 * the plan this module issued, ignoring every supplied field. */
const issuedNightPlans = new WeakMap<object, NightSamplePlanItem[]>();
const issuedCompositePlans = new WeakMap<object, CompositeNightPlanItem[]>();

function issueNightPlan(items: NightSamplePlanItem[]): NightSamplePlanItem[] {
  const snapshot = items.map((item) => ({ ...item }));
  for (const item of items) Object.freeze(item);
  Object.freeze(items);
  issuedNightPlans.set(items, snapshot);
  return items;
}
function issueCompositePlan(items: CompositeNightPlanItem[]): CompositeNightPlanItem[] {
  const snapshot = items.map((item) => ({ ...item }));
  for (const item of items) Object.freeze(item);
  Object.freeze(items);
  issuedCompositePlans.set(items, snapshot);
  return items;
}

type AssetKindResult =
  | { kind: 'image' | 'video' | 'audio' }
  | { kind: null; problem: string };

function assetMediaKind(asset: NightSamplerAsset): AssetKindResult {
  const declared = asset.mediaKind;
  const declaredKind = declared === 'image' || declared === 'video' || declared === 'audio'
    ? declared
    : null;
  if (declared !== undefined && declared !== null && declaredKind === null) {
    return { kind: null, problem: 'media kind is not image/video/audio' };
  }
  const mime = asset.mimeType;
  if (mime !== undefined && mime !== null) {
    const mimeKind = typeof mime === 'string' ? MIME_KIND[mime.toLowerCase()] : undefined;
    if (!mimeKind) {
      return { kind: null, problem: 'mime type is not on the extraction allowlist' };
    }
    if (declaredKind && declaredKind !== mimeKind) {
      return { kind: null, problem: 'media kind and mime type disagree' };
    }
    return { kind: mimeKind };
  }
  if (declaredKind) return { kind: declaredKind };
  return { kind: null, problem: 'media kind unrecorded' };
}

/**
 * Decide, per scene, how night luminance will be measured. Pure:
 * no I/O, no quota. The server half executes frame_extract items
 * against local files; a missing/undecodable file degrades that
 * scene to unmeasured at assembly, never to an assumed value.
 */
export function planNightSampling(
  scenes: readonly NightSamplerScene[],
  assets: readonly NightSamplerAsset[],
  opts: { cardSurfaceHex?: string | null } = {},
): NightSamplePlanItem[] {
  const byId = new Map<string, NightSamplerAsset>();
  const duplicateAssetIds = new Set<string>();
  try {
    for (const a of (Array.isArray(assets) ? assets.slice(0, 10_000) : [])) {
      try {
        if (!a || !saneAssetId(a.id)) continue;
        if (byId.has(a.id)) duplicateAssetIds.add(a.id);
        else byId.set(a.id, a);
      } catch { /* unreadable asset entry: not in materials */ }
    }
  } catch { /* assets unreadable: every scene unmeasured below */ }
  let cardHex: string | null = null;
  try {
    const hex = opts && typeof opts === 'object' ? opts.cardSurfaceHex : null;
    cardHex = typeof hex === 'string' && /^#[0-9a-fA-F]{6}$/.test(hex.trim())
      && relativeLuminanceOfHex(hex) !== null
      ? hex.trim()
      : null;
  } catch { cardHex = null; }

  const list = Array.isArray(scenes) ? scenes : [];
  const overCap = list.length > NIGHT_SAMPLER_MAX_SCENES;
  const seenScenes = new Set<number>();
  // Batch 90: cap before mapping — 100k scenes previously mapped
  // whole despite the 24-scene cap. Over-cap items stay
  // unmeasured and name the total; excess is never sampled.
  const items = list.slice(0, NIGHT_SAMPLER_MAX_SCENES).map((scene) => {
    let sceneNumber: number;
    let durationSec: number;
    let rawAssetId: unknown;
    let visualIntent: unknown;
    let fallbackRung: unknown;
    let visualSourceType: unknown;
    let sourceStartSec: unknown;
    let creatorPlaceholder: unknown;
    try {
      sceneNumber = scene?.sceneNumber as number;
      durationSec = scene?.durationSec as number;
      rawAssetId = scene?.visualAssetId;
      visualIntent = scene?.visualIntent;
      fallbackRung = scene?.fallbackRung;
      visualSourceType = scene?.visualSourceType;
      sourceStartSec = scene?.sourceStartSec;
      creatorPlaceholder = scene?.creatorPlaceholder;
    } catch {
      return {
        sceneNumber: Number.NaN, durationSec: Number.NaN,
        action: 'unmeasured' as const, assetId: null, seekSec: null,
        cardSurfaceHex: null,
        reason: 'scene record unreadable — sample carried unrepaired so the strict night audit hard-blocks it; not measured, not fixed here',
      };
    }
    const assetId = saneAssetId(rawAssetId) ? rawAssetId : null;
    const base = {
      sceneNumber,
      durationSec,
      assetId,
      seekSec: null as number | null,
      cardSurfaceHex: null as string | null,
    };
    if (overCap) {
      return {
        ...base, action: 'unmeasured' as const,
        reason: `${list.length} scenes exceeds the ${NIGHT_SAMPLER_MAX_SCENES}-scene sampler cap — capped before sampling, carried unmeasured by name, excess never sampled or assumed dark`,
      };
    }
    if (
      !Number.isInteger(sceneNumber) ||
      sceneNumber <= 0 ||
      sceneNumber > 10_000 ||
      !fin(durationSec) ||
      durationSec <= 0 ||
      durationSec > 600
    ) {
      return {
        ...base,
        action: 'unmeasured' as const,
        reason:
          'scene number/duration corrupt — sample carried unrepaired so the strict night audit hard-blocks it; not measured, not fixed here',
      };
    }
    if (seenScenes.has(sceneNumber)) {
      return {
        ...base, action: 'unmeasured' as const,
        reason: `duplicate scene ${sceneNumber} — frame results are keyed by scene number, so a duplicate cannot be measured unambiguously; unmeasured, not first-wins`,
      };
    }
    seenScenes.add(sceneNumber);
    if (rawAssetId !== undefined && rawAssetId !== null && rawAssetId !== '' && !assetId) {
      return {
        ...base, action: 'unmeasured' as const,
        reason: 'visual asset id is not a sane identifier — frame cannot be traced to a workspace material, night luminance unmeasured (the corrupt id is not echoed)',
      };
    }
    const isCard =
      visualIntent === 'textCard' ||
      (typeof fallbackRung === 'string' && CARD_RUNGS.has(fallbackRung)) ||
      (typeof visualSourceType === 'string' && CARD_SOURCES.has(visualSourceType));
    if (isCard && !assetId) {
      if (cardHex) {
        return {
          ...base,
          action: 'card_colour' as const,
          cardSurfaceHex: cardHex,
          reason: `designed card scene; surface colour is the recorded brand background ${cardHex} (text ink not measured)`,
        };
      }
      return {
        ...base,
        action: 'unmeasured' as const,
        reason: 'designed card scene but no valid card surface hex recorded — card luminance unmeasured, not assumed dark',
      };
    }
    if (!assetId) {
      return {
        ...base,
        action: 'unmeasured' as const,
        reason: creatorPlaceholder
          ? 'creator placeholder scene — no footage exists yet, night luminance unmeasured until the take is supplied'
          : 'no visual asset recorded for this scene — night luminance unmeasured, not assumed dark',
      };
    }
    if (duplicateAssetIds.has(assetId)) {
      return {
        ...base, action: 'unmeasured' as const,
        reason: `visual asset ${assetId} is duplicated in the workspace materials — which file would be extracted is ambiguous, night luminance unmeasured (not first-wins)`,
      };
    }
    const asset = byId.get(assetId);
    if (!asset) {
      return {
        ...base,
        action: 'unmeasured' as const,
        reason: `visual asset ${assetId} not in the workspace materials — frame cannot be extracted, night luminance unmeasured`,
      };
    }
    let kindResult: AssetKindResult;
    let assetDuration: unknown;
    try {
      kindResult = assetMediaKind(asset);
      assetDuration = asset.durationSec;
    } catch {
      kindResult = { kind: null, problem: 'asset record unreadable' };
      assetDuration = undefined;
    }
    if (kindResult.kind === null) {
      return {
        ...base,
        action: 'unmeasured' as const,
        reason: `visual asset ${assetId} ${kindResult.problem} — frame extraction not attempted, night luminance unmeasured`,
      };
    }
    const kind = kindResult.kind;
    if (kind === 'audio') {
      return {
        ...base,
        action: 'unmeasured' as const,
        reason: `visual asset ${assetId} is audio — no frame exists, night luminance unmeasured`,
      };
    }
    let seekSec = 0;
    if (kind === 'video') {
      if (sourceStartSec !== undefined && sourceStartSec !== null
        && (!fin(sourceStartSec) || sourceStartSec < 0 || sourceStartSec > 86_400)) {
        return {
          ...base, action: 'unmeasured' as const,
          reason: `visual asset ${assetId} source start offset is corrupt — seek point unmeasured, frame not extracted at a guessed time`,
        };
      }
      if (assetDuration !== undefined && assetDuration !== null
        && (!fin(assetDuration) || assetDuration <= 0 || assetDuration > 86_400)) {
        return {
          ...base, action: 'unmeasured' as const,
          reason: `visual asset ${assetId} duration is corrupt — seek point cannot be bounded, night luminance unmeasured`,
        };
      }
      const start = fin(sourceStartSec) ? sourceStartSec : 0;
      seekSec = start + durationSec / 2;
      const assetDur = fin(assetDuration) ? assetDuration : null;
      if (assetDur !== null && seekSec >= assetDur) seekSec = Math.max(0, assetDur - 0.05);
      seekSec = round3(seekSec);
    }
    return {
      ...base,
      action: 'frame_extract' as const,
      seekSec,
      reason:
        kind === 'video'
          ? `source-frame pixels at ${seekSec}s inside asset ${assetId} (scene midpoint; rendered composite/captions/scrim not in these pixels)`
          : `source-image pixels of asset ${assetId} (rendered composite/captions/scrim not in these pixels)`,
    };
  });
  return issueNightPlan(items);
}

export interface NightFrameResult {
  grid?: PixelGrid | null;
  luminanceSamples?: readonly (number | null)[] | null;
  /** Batch 90: frame provenance for raw samples (grids carry
   * their own). Raw samples without clean provenance are
   * unmeasured — 64 provenance-free zeros previously passed. */
  provenance?: string | null;
  /** Extraction failure reason, when no pixels were produced. */
  error?: string | null;
}

export interface NightSamplerSceneRecord {
  sceneNumber: number;
  action: NightSampleAction;
  assetId: string | null;
  seekSec: number | null;
  status: 'measured' | 'unmeasured';
  reason: string;
  /** Batch 90: card evidence — a measured card_colour scene
   * must carry the surface hex + its luminance, recomputed on
   * sanitize. Null/absent on frame/unmeasured scenes. */
  cardSurfaceHex?: string | null;
  cardSurfaceLuminance?: number | null;
}

export interface NightSamplerRecord {
  version: string;
  measuredAt: string;
  /** Local ffmpeg + arithmetic only; no provider call was made. */
  quota: 'zero_provider_quota_local_only';
  scenes: NightSamplerSceneRecord[];
  disclosure: string;
}

export interface NightSamplerResult {
  /** Raw per-scene samples for ReelRun.nightLuminanceSamples. */
  samples: SceneLuminanceSample[];
  record: NightSamplerRecord;
  /** Strict audit over the samples (expected-scene completeness). */
  audit: NightLuminanceAudit;
  measuredScenes: number;
  totalScenes: number;
  disclosure: string;
}

const validLum = (v: unknown): v is number => fin(v) && v >= 0 && v <= 1;

/**
 * A frame counts as pixels only with at least
 * NIGHT_MIN_FRAME_SAMPLES valid luminance values at >=50%
 * coverage, exact grid geometry, and clean provenance. Anything
 * less is unmeasured — one dark sample is not a night read.
 */
function usableFrameInput(
  item: { sceneNumber: number; durationSec: number },
  result: NightFrameResult | undefined,
): SceneFrameInput | null {
  if (!result || typeof result !== 'object') return null;
  let grid: unknown;
  let samples: unknown;
  let provenance: unknown;
  try {
    grid = result.grid;
    samples = result.luminanceSamples;
    provenance = result.provenance;
  } catch {
    return null;
  }
  if (isRecord(grid)) {
    try {
      const width = grid.width;
      const height = grid.height;
      const luminance = grid.luminance;
      const provenance = grid.provenance;
      if (Number.isInteger(width) && Number.isInteger(height)
        && (width as number) >= 1 && (width as number) <= 7680
        && (height as number) >= 1 && (height as number) <= 7680
        && (width as number) * (height as number) >= NIGHT_MIN_FRAME_SAMPLES
        && (width as number) * (height as number) <= NIGHT_MAX_FRAME_CELLS
        && Array.isArray(luminance)
        && luminance.length === (width as number) * (height as number)
        && cleanRecordText(provenance, 200)) {
        let valid = 0;
        let forged = false;
        for (const v of luminance) {
          if (v === null) continue;
          if (!validLum(v)) { forged = true; break; }
          valid += 1;
        }
        if (!forged && valid >= NIGHT_MIN_FRAME_SAMPLES
          && valid >= luminance.length / 2) {
          return {
            sceneNumber: item.sceneNumber,
            durationSec: item.durationSec,
            grid: grid as unknown as PixelGrid,
          };
        }
      }
    } catch { /* fall through to raw samples */ }
  }
  if (Array.isArray(samples)
    && cleanRecordText(provenance, 200)
    && samples.length >= NIGHT_MIN_FRAME_SAMPLES
    && samples.length <= NIGHT_MAX_FRAME_CELLS) {
    let valid = 0;
    let forged = false;
    for (const v of samples) {
      if (v === null) continue;
      if (!validLum(v)) { forged = true; break; }
      valid += 1;
    }
    if (!forged && valid >= NIGHT_MIN_FRAME_SAMPLES && valid >= samples.length / 2) {
      return {
        sceneNumber: item.sceneNumber,
        durationSec: item.durationSec,
        luminanceSamples: samples as (number | null)[],
      };
    }
  }
  return null;
}

/** Extraction error text that may persist; anything else is withheld. */
function cleanFrameError(result: NightFrameResult | undefined): string | null {
  try {
    const error = result?.error;
    if (error === undefined || error === null) return null;
    return cleanRecordText(error, 300) ? error : 'extraction error withheld (invalid/sensitive)';
  } catch {
    return 'extraction error withheld (unreadable)';
  }
}

function frameResultMap(
  frameResults: ReadonlyMap<number, NightFrameResult>,
): { map: Map<number, NightFrameResult>; corrupt: boolean } {
  if (frameResults instanceof Map) return { map: frameResults, corrupt: false };
  return { map: new Map(), corrupt: true };
}

/** Degraded plan items for an unissued/corrupt supplied plan. */
function unissuedNightItems(plan: unknown): NightSamplePlanItem[] {
  const list = Array.isArray(plan) ? plan.slice(0, NIGHT_SAMPLER_MAX_SCENES) : [];
  if (!list.length) return [];
  return list.map((entry) => {
    let sceneNumber = Number.NaN;
    let durationSec = Number.NaN;
    try {
      if (isRecord(entry)) {
        if (Number.isInteger(entry.sceneNumber)) sceneNumber = entry.sceneNumber as number;
        if (fin(entry.durationSec)) durationSec = entry.durationSec;
      }
    } catch { /* identity unreadable: carried corrupt */ }
    return {
      sceneNumber, durationSec, action: 'unmeasured' as const,
      assetId: null, seekSec: null, cardSurfaceHex: null,
      reason: 'plan was not issued by planNightSampling (forged, copied or serialized) — no scene is measured from an unverifiable plan',
    };
  });
}

/**
 * Assemble raw samples from a plan + extracted frame results.
 * Frame items go through sceneLuminanceSamplesFromFrames (coverage
 * floor included); card items use relativeLuminanceOfHex; anything
 * without usable pixels stays declared_only = unmeasured.
 *
 * Batch 53: only a plan issued by planNightSampling in this module
 * instance assembles as measured, recomputed from its registered
 * snapshot. A forged/copied/serialized/null plan degrades every
 * scene to unmeasured with the reason disclosed.
 */
export function assembleNightSamples(
  plan: readonly NightSamplePlanItem[],
  frameResults: ReadonlyMap<number, NightFrameResult>,
  opts: { measuredAt: string },
): NightSamplerResult {
  const notes: string[] = [];
  const snapshot = (typeof plan === 'object' && plan !== null)
    ? issuedNightPlans.get(plan as object)
    : undefined;
  const items = snapshot ?? unissuedNightItems(plan);
  if (!snapshot) {
    notes.push('Plan not issued by planNightSampling — assembly withheld, every scene unmeasured (a forged card_colour/frame plan never reads measured).');
  }
  let measuredAt = 'unrecorded';
  try {
    if (validMeasuredAt(opts?.measuredAt)) measuredAt = opts.measuredAt;
    else notes.push('measuredAt is not a valid ISO timestamp — provenance unrecorded and every scene reads unmeasured rather than stamping a corrupt date into the record.');
  } catch {
    notes.push('measuredAt unreadable — provenance unrecorded and every scene reads unmeasured.');
  }
  const provenanceOk = !!snapshot && measuredAt !== 'unrecorded';
  const { map: results, corrupt: resultsCorrupt } = frameResultMap(frameResults);
  if (resultsCorrupt) {
    notes.push('Frame results were not a Map — no frame pixels are claimed.');
  }

  const frameInputs: SceneFrameInput[] = [];
  let insufficientFrames = 0;
  for (const item of items) {
    if (item.action !== 'frame_extract') continue;
    const usable = provenanceOk
      ? usableFrameInput(item, results.get(item.sceneNumber))
      : null;
    if (!usable && provenanceOk && results.has(item.sceneNumber)) insufficientFrames += 1;
    frameInputs.push(usable ?? {
      sceneNumber: item.sceneNumber,
      durationSec: item.durationSec,
      grid: null,
      luminanceSamples: null,
    });
  }
  if (insufficientFrames) {
    notes.push(`${insufficientFrames} frame result(s) carried fewer than ${NIGHT_MIN_FRAME_SAMPLES} valid luminance samples (or forged geometry/provenance) — those scenes are unmeasured, not measured on a handful of pixels.`);
  }
  const { samples: frameSamples } = sceneLuminanceSamplesFromFrames(frameInputs);
  const frameByScene = new Map(frameSamples.map((s) => [s.sceneNumber, s]));

  const samples: SceneLuminanceSample[] = [];
  const sceneRecords: NightSamplerSceneRecord[] = [];
  for (const item of items) {
    let sample: SceneLuminanceSample;
    let status: 'measured' | 'unmeasured';
    let reason = item.reason;
    if (!provenanceOk) {
      sample = {
        sceneNumber: item.sceneNumber,
        durationSec: item.durationSec,
        meanLuminance: null,
        p95Luminance: null,
        source: 'declared_only',
      };
      status = 'unmeasured';
      if (snapshot) {
        reason = 'assembly provenance invalid (measuredAt) — scene unmeasured, not assumed dark';
      }
    } else if (item.action === 'frame_extract') {
      sample = frameByScene.get(item.sceneNumber) ?? {
        sceneNumber: item.sceneNumber,
        durationSec: item.durationSec,
        meanLuminance: null,
        p95Luminance: null,
        source: 'declared_only',
      };
      status = sample.source === 'frame_sample' ? 'measured' : 'unmeasured';
      if (status === 'unmeasured') {
        const err = cleanFrameError(results.get(item.sceneNumber));
        reason = `frame extraction produced no usable pixels${err ? ` (${err})` : ''} — scene unmeasured, not assumed dark`;
      }
    } else if (item.action === 'card_colour') {
      const lum = item.cardSurfaceHex ? relativeLuminanceOfHex(item.cardSurfaceHex) : null;
      if (lum !== null) {
        sample = {
          sceneNumber: item.sceneNumber,
          durationSec: item.durationSec,
          meanLuminance: null,
          p95Luminance: null,
          cardSurfaceLuminance: lum,
          source: 'card_colour',
        };
        status = 'measured';
      } else {
        sample = {
          sceneNumber: item.sceneNumber,
          durationSec: item.durationSec,
          meanLuminance: null,
          p95Luminance: null,
          cardSurfaceLuminance: null,
          source: 'declared_only',
        };
        status = 'unmeasured';
        reason = 'card surface hex invalid at assembly — scene unmeasured, not assumed dark';
      }
    } else {
      sample = {
        sceneNumber: item.sceneNumber,
        durationSec: item.durationSec,
        meanLuminance: null,
        p95Luminance: null,
        source: 'declared_only',
      };
      status = 'unmeasured';
    }
    samples.push(sample);
    sceneRecords.push({
      sceneNumber: item.sceneNumber,
      action: provenanceOk ? item.action : 'unmeasured',
      assetId: provenanceOk ? item.assetId : null,
      seekSec: provenanceOk ? item.seekSec : null,
      status,
      reason,
      cardSurfaceHex: provenanceOk && item.action === 'card_colour'
        ? item.cardSurfaceHex : null,
      cardSurfaceLuminance: provenanceOk && item.action === 'card_colour'
        && status === 'measured'
        && typeof sample.cardSurfaceLuminance === 'number'
        ? sample.cardSurfaceLuminance : null,
    });
  }

  const expected = items.map((p) => p.sceneNumber);
  const audit = auditNightLuminance(samples, expected);
  const measuredScenes = sceneRecords.filter((s) => s.status === 'measured').length;
  const disclosure =
    `Night luminance sampler (${NIGHT_SAMPLER_VERSION}, zero provider quota — local ffmpeg frame extraction + card-colour arithmetic only): ` +
    `${measuredScenes}/${items.length} scene(s) measured ` +
    `(${sceneRecords.filter((s) => s.action === 'frame_extract' && s.status === 'measured').length} frame_sample, ` +
    `${sceneRecords.filter((s) => s.action === 'card_colour' && s.status === 'measured').length} card_colour, ` +
    `${items.length - measuredScenes} unmeasured). ` +
    (notes.length ? `${notes.join(' ')} ` : '') +
    `Strict audit verdict ${audit.verdict}` +
    `${audit.brightShare === null ? ', glare share unmeasured' : `, duration-weighted glare share ${audit.brightShare}`}` +
    `${audit.issues.length ? `; issues: ${audit.issues.join(' ')}` : ''}. ` +
    'Frame samples are source-asset pixels at the scene midpoint, not the rendered composite (captions/scrim/crop unmeasured); ' +
    'card colour is the recorded brand background (text ink unmeasured); unmeasured scenes are never assumed dark and cannot pass.';
  return {
    samples,
    record: {
      version: NIGHT_SAMPLER_VERSION,
      measuredAt,
      quota: 'zero_provider_quota_local_only',
      scenes: sceneRecords,
      disclosure,
    },
    audit,
    measuredScenes,
    totalScenes: items.length,
    disclosure,
  };
}

/**
 * Sanitize-on-load for the sampler provenance record. Strict shape:
 * a corrupt/tampered record drops whole (absence = provenance
 * unrecorded; the raw samples still face the strict audit, which is
 * the gate that matters). Never backfilled.
 *
 * Batch 53: consistency is checked, not just shape — measured
 * status only on a measuring action with its asset/seek present,
 * a real ISO measuredAt, unique scenes, and clean reason/disclosure
 * text (no phone, injection, invisible chars or licence-cleared
 * claims) are all required.
 */
export function sanitizeNightSamplerRecord(raw: unknown): NightSamplerRecord | null {
  try {
    if (!isRecord(raw)) return null;
    if (ownData(raw, 'version') !== NIGHT_SAMPLER_VERSION) return null;
    const measuredAt = ownData(raw, 'measuredAt');
    if (!validMeasuredAt(measuredAt)) return null;
    if (ownData(raw, 'quota') !== 'zero_provider_quota_local_only') return null;
    const rawScenes = ownData(raw, 'scenes');
    if (!Array.isArray(rawScenes) || rawScenes.length === 0
      || rawScenes.length > NIGHT_SAMPLER_MAX_SCENES) return null;
    const disclosure = ownData(raw, 'disclosure');
    if (!cleanDisclosure(disclosure)) return null;
    const scenes: NightSamplerSceneRecord[] = [];
    const seen = new Set<number>();
    for (const entry of rawScenes) {
      if (!isRecord(entry)) return null;
      const sceneNumber = ownData(entry, 'sceneNumber');
      const action = ownData(entry, 'action');
      const status = ownData(entry, 'status');
      const assetId = ownData(entry, 'assetId');
      const seekSec = ownData(entry, 'seekSec');
      const reason = ownData(entry, 'reason');
      const cardHex = ownData(entry, 'cardSurfaceHex');
      const cardLum = ownData(entry, 'cardSurfaceLuminance');
      if (!Number.isInteger(sceneNumber) || (sceneNumber as number) <= 0
        || (sceneNumber as number) > 10_000 || seen.has(sceneNumber as number)) return null;
      seen.add(sceneNumber as number);
      if (action !== 'frame_extract' && action !== 'card_colour' && action !== 'unmeasured') return null;
      if (status !== 'measured' && status !== 'unmeasured') return null;
      if (!(assetId === null || saneAssetId(assetId))) return null;
      if (!(seekSec === null || (fin(seekSec) && seekSec >= 0 && seekSec <= 86_400))) return null;
      if (!cleanRecordText(reason, 600)) return null;
      // Action/status/asset/seek consistency: a measured claim must
      // carry the evidence its action implies.
      if (action === 'unmeasured' && (status !== 'unmeasured' || seekSec !== null)) return null;
      if (action === 'frame_extract' && (assetId === null || seekSec === null)) return null;
      if (action === 'card_colour' && (assetId !== null || seekSec !== null)) return null;
      // Batch 90: card evidence. A measured card_colour scene
      // must carry a valid surface hex whose recomputed
      // luminance matches the recorded value; frame/unmeasured
      // scenes carry no card evidence. Evidence-free measured
      // card records previously survived sanitize whole.
      const hexOk = typeof cardHex === 'string'
        && /^#[0-9a-fA-F]{6}$/.test(cardHex)
        && relativeLuminanceOfHex(cardHex) !== null;
      const expectedLum = hexOk ? relativeLuminanceOfHex(cardHex as string) : null;
      const lumOk = typeof cardLum === 'number' && Number.isFinite(cardLum)
        && cardLum >= 0 && cardLum <= 1 && expectedLum !== null
        && Math.abs(cardLum - expectedLum) <= 0.001;
      if (action === 'card_colour' && status === 'measured'
        && !(hexOk && lumOk)) return null;
      if (action === 'card_colour' && status === 'unmeasured'
        && !((cardHex === null || cardHex === undefined || hexOk)
          && (cardLum === null || cardLum === undefined || lumOk))) return null;
      if (action !== 'card_colour'
        && !((cardHex === null || cardHex === undefined)
          && (cardLum === null || cardLum === undefined))) return null;
      scenes.push({
        sceneNumber: sceneNumber as number,
        action,
        assetId: assetId as string | null,
        seekSec: seekSec as number | null,
        status,
        reason,
        cardSurfaceHex: hexOk ? (cardHex as string) : null,
        cardSurfaceLuminance: lumOk ? (cardLum as number) : null,
      });
    }
    return {
      version: NIGHT_SAMPLER_VERSION,
      measuredAt,
      quota: 'zero_provider_quota_local_only',
      scenes,
      disclosure,
    };
  } catch {
    return null;
  }
}

/* ── Batch 32: rendered-composite night read ───────────────────────
 * The batch-31 sampler measures SOURCE-asset frames (captions,
 * scrim, crop, cards and LUT are not in those pixels) — that limit
 * is disclosed on every source read. This is the rendered-output
 * counterpart: sample the finished MP4 at each scene's midpoint on
 * the OUTPUT timeline, so burned captions/scrim/cards/grade are in
 * the pixels. Same honesty contract: a scene is measured only from
 * extracted composite pixels; missing/corrupt/timeline-mismatched
 * scenes stay declared_only = unmeasured, partial measurement
 * fails the strict audit, unmeasured never passes. Provenance
 * (rendered file identity + per-scene seek/status + source-vs-
 * composite delta where both were measured) persists with the raw
 * samples; sanitize-on-load drops a corrupt record whole and never
 * repairs sample values. Local ffmpeg only, zero provider quota. */
export const COMPOSITE_NIGHT_VERSION = 'composite-night-v1-2026-12-14-batch32';

export interface CompositeNightScene {
  sceneNumber: number;
  durationSec: number;
  /** Start on the rendered timeline; absent = cumulative durations. */
  startSec?: number | null;
}

export interface CompositeNightPlanItem {
  sceneNumber: number;
  durationSec: number;
  startSec: number | null;
  /** Seek inside the rendered file; null = do not extract. */
  seekSec: number | null;
  reason: string;
}

export function planCompositeNightSampling(
  scenes: readonly CompositeNightScene[],
  opts: { renderedDurationSec?: number | null } = {},
): CompositeNightPlanItem[] {
  const rawList = Array.isArray(scenes) ? scenes : [];
  const list = rawList.slice(0, NIGHT_SAMPLER_MAX_SCENES);
  const overCap = rawList.length > NIGHT_SAMPLER_MAX_SCENES;
  let renderedDur: number | null = null;
  let renderedDurCorrupt = false;
  try {
    const raw = opts && typeof opts === 'object' ? opts.renderedDurationSec : undefined;
    if (raw !== undefined && raw !== null) {
      if (fin(raw) && raw > 0 && raw <= 86_400) renderedDur = raw;
      else renderedDurCorrupt = true;
    }
  } catch {
    renderedDurCorrupt = true;
  }
  let cursor = 0;
  let cursorValid = true;
  const seenScenes = new Set<number>();
  const items = list.map((scene) => {
    let sceneNumber: number;
    let dur: number;
    let rawStart: unknown;
    try {
      sceneNumber = scene?.sceneNumber as number;
      dur = scene?.durationSec as number;
      rawStart = scene?.startSec;
    } catch {
      cursorValid = false;
      return {
        sceneNumber: Number.NaN, durationSec: Number.NaN, startSec: null,
        seekSec: null,
        reason: 'scene record unreadable — composite sample carried unrepaired so the strict night audit hard-blocks it; not measured, not fixed here',
      };
    }
    const expectedStart = cursorValid ? cursor : null;
    const start = fin(rawStart) && rawStart >= 0
      ? rawStart
      : rawStart === undefined || rawStart === null
        ? expectedStart
        : null;
    if (fin(dur) && dur > 0 && cursorValid) cursor += dur;
    else cursorValid = false;
    if (overCap) {
      return {
        sceneNumber, durationSec: dur, startSec: start, seekSec: null,
        reason: `${rawList.length} scenes exceeds the ${NIGHT_SAMPLER_MAX_SCENES}-scene sampler cap — capped before sampling, carried unmeasured by name, excess never sampled or assumed dark`,
      };
    }
    if (
      !Number.isInteger(sceneNumber) ||
      sceneNumber <= 0 ||
      sceneNumber > 10_000 ||
      !fin(dur) ||
      dur <= 0 ||
      dur > 600 ||
      start === null ||
      !fin(start)
    ) {
      return {
        sceneNumber,
        durationSec: dur,
        startSec: start,
        seekSec: null,
        reason:
          'scene number/duration/start corrupt — composite sample carried unrepaired so the strict night audit hard-blocks it; not measured, not fixed here',
      };
    }
    if (seenScenes.has(sceneNumber)) {
      return {
        sceneNumber, durationSec: dur, startSec: start, seekSec: null,
        reason: `duplicate scene ${sceneNumber} — composite frame results are keyed by scene number, so a duplicate cannot be measured unambiguously; unmeasured, not first-wins`,
      };
    }
    seenScenes.add(sceneNumber);
    if (expectedStart === null || Math.abs(start - expectedStart) > 0.001) {
      return {
        sceneNumber, durationSec: dur, startSec: start, seekSec: null,
        reason: `scene start ${round3(start)}s does not match the cumulative rendered timeline (${expectedStart === null ? 'broken by an earlier corrupt scene' : `${round3(expectedStart)}s`}) — overlapping/gapped timeline, composite frame unmeasured`,
      };
    }
    if (renderedDurCorrupt) {
      return {
        sceneNumber, durationSec: dur, startSec: start, seekSec: null,
        reason: 'rendered duration is corrupt — composite seek cannot be bounded against the finished file, scene unmeasured',
      };
    }
    const seekSec = round3(start + dur / 2);
    if (renderedDur !== null && seekSec >= renderedDur) {
      return {
        sceneNumber,
        durationSec: dur,
        startSec: start,
        seekSec: null,
        reason: `scene midpoint ${seekSec}s is at/past the rendered duration ${renderedDur}s — timeline mismatch, composite frame unmeasured (not clamped to the last frame)`,
      };
    }
    return {
      sceneNumber,
      durationSec: dur,
      startSec: start,
      seekSec,
      reason: `rendered-composite pixels at ${seekSec}s in the finished file (scene midpoint; captions/scrim/crop/cards/grade in frame)`,
    };
  });
  return issueCompositePlan(items);
}

export interface CompositeNightSceneRecord {
  sceneNumber: number;
  seekSec: number | null;
  status: 'measured' | 'unmeasured';
  reason: string;
  /** Composite mean − source-frame mean, only when BOTH measured. */
  sourceDeltaMean: number | null;
}

export interface CompositeNightRecord {
  version: string;
  kind: 'rendered_composite';
  measuredAt: string;
  quota: 'zero_provider_quota_local_only';
  renderedFile: {
    filename: string;
    sha256: string | null;
    width: number | null;
    height: number | null;
    durationSec: number | null;
  };
  /** Raw composite samples (frame_sample = rendered pixels here;
   * declared_only = unmeasured). Re-auditable on load. */
  samples: SceneLuminanceSample[];
  scenes: CompositeNightSceneRecord[];
  verdict: 'pass' | 'fail' | 'unmeasured';
  brightShare: number | null;
  disclosure: string;
}

export interface CompositeNightResult {
  record: CompositeNightRecord;
  audit: NightLuminanceAudit;
  measuredScenes: number;
  totalScenes: number;
  disclosure: string;
}

const RENDERED_FILENAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,199}\.(mp4|mov|webm)$/i;
function validRenderedFile(
  file: unknown,
): CompositeNightRecord['renderedFile'] | null {
  try {
    if (!isRecord(file)) return null;
    const filename = ownData(file, 'filename');
    const sha256 = ownData(file, 'sha256');
    const width = ownData(file, 'width');
    const height = ownData(file, 'height');
    const durationSec = ownData(file, 'durationSec');
    if (typeof filename !== 'string' || !RENDERED_FILENAME.test(filename)
      || filename.includes('..')) return null;
    if (!(sha256 === null
      || (typeof sha256 === 'string' && /^[0-9a-f]{64}$/.test(sha256)))) return null;
    const dim = (v: unknown): v is number | null =>
      v === null || (Number.isInteger(v) && (v as number) >= 16 && (v as number) <= 7680);
    if (!dim(width) || !dim(height)) return null;
    if (!(durationSec === null
      || (fin(durationSec) && durationSec > 0 && durationSec <= 86_400))) return null;
    return {
      filename,
      sha256: sha256 as string | null,
      width: width as number | null,
      height: height as number | null,
      durationSec: durationSec as number | null,
    };
  } catch {
    return null;
  }
}

function unissuedCompositeItems(plan: unknown): CompositeNightPlanItem[] {
  const list = Array.isArray(plan) ? plan.slice(0, NIGHT_SAMPLER_MAX_SCENES) : [];
  return list.map((entry) => {
    let sceneNumber = Number.NaN;
    let durationSec = Number.NaN;
    try {
      if (isRecord(entry)) {
        if (Number.isInteger(entry.sceneNumber)) sceneNumber = entry.sceneNumber as number;
        if (fin(entry.durationSec)) durationSec = entry.durationSec;
      }
    } catch { /* identity unreadable: carried corrupt */ }
    return {
      sceneNumber, durationSec, startSec: null, seekSec: null,
      reason: 'plan was not issued by planCompositeNightSampling (forged, copied or serialized) — no scene is measured from an unverifiable plan',
    };
  });
}

export function assembleCompositeNightSamples(
  plan: readonly CompositeNightPlanItem[],
  frameResults: ReadonlyMap<number, NightFrameResult>,
  opts: {
    measuredAt: string;
    renderedFile: CompositeNightRecord['renderedFile'];
    /** Batch-31 source-frame samples, for the disclosed delta. */
    sourceSamples?: readonly SceneLuminanceSample[] | null;
  },
): CompositeNightResult {
  const notes: string[] = [];
  const snapshot = (typeof plan === 'object' && plan !== null)
    ? issuedCompositePlans.get(plan as object)
    : undefined;
  const items = snapshot ?? unissuedCompositeItems(plan);
  if (!snapshot) {
    notes.push('Plan not issued by planCompositeNightSampling — assembly withheld, every scene unmeasured (a forged composite plan never reads measured).');
  }
  let measuredAt = 'unrecorded';
  let renderedFile: CompositeNightRecord['renderedFile'] | null = null;
  let sourceSamples: readonly SceneLuminanceSample[] | null = null;
  try {
    if (validMeasuredAt(opts?.measuredAt)) measuredAt = opts.measuredAt;
    else notes.push('measuredAt is not a valid ISO timestamp — provenance unrecorded and every scene reads unmeasured.');
    renderedFile = validRenderedFile(opts?.renderedFile);
    if (!renderedFile) {
      notes.push('Rendered-file provenance is corrupt (filename/sha/geometry) — composite read withheld, every scene unmeasured.');
    }
    sourceSamples = Array.isArray(opts?.sourceSamples) ? opts.sourceSamples : null;
  } catch {
    notes.push('Assembly options unreadable — composite read withheld, every scene unmeasured.');
  }
  const provenanceOk = !!snapshot && measuredAt !== 'unrecorded' && !!renderedFile;
  const { map: results, corrupt: resultsCorrupt } = frameResultMap(frameResults);
  if (resultsCorrupt) notes.push('Frame results were not a Map — no frame pixels are claimed.');

  let insufficientFrames = 0;
  const frameInputs: SceneFrameInput[] = items.map((item) => {
    const usable = provenanceOk && item.seekSec !== null
      ? usableFrameInput(item, results.get(item.sceneNumber))
      : null;
    if (!usable && provenanceOk && item.seekSec !== null
      && results.has(item.sceneNumber)) insufficientFrames += 1;
    return usable ?? {
      sceneNumber: item.sceneNumber,
      durationSec: item.durationSec,
      grid: null,
      luminanceSamples: null,
    };
  });
  if (insufficientFrames) {
    notes.push(`${insufficientFrames} frame result(s) carried fewer than ${NIGHT_MIN_FRAME_SAMPLES} valid luminance samples (or forged geometry/provenance) — those scenes are unmeasured, not measured on a handful of pixels.`);
  }
  const { samples } = sceneLuminanceSamplesFromFrames(frameInputs);
  const sourceByScene = new Map<number, SceneLuminanceSample>();
  for (const s of sourceSamples ?? []) {
    try {
      // Delta only against a genuinely measured source frame sample.
      if (s && Number.isInteger(s.sceneNumber) && s.source === 'frame_sample'
        && validLum(s.meanLuminance) && !sourceByScene.has(s.sceneNumber)) {
        sourceByScene.set(s.sceneNumber, s);
      }
    } catch { /* unreadable source sample: no delta claimed */ }
  }
  const sceneRecords: CompositeNightSceneRecord[] = items.map((item, i) => {
    const sample = samples[i];
    const measured = provenanceOk && sample?.source === 'frame_sample';
    const sourceMean = sourceByScene.get(item.sceneNumber)?.meanLuminance;
    const delta =
      measured &&
      typeof sample.meanLuminance === 'number' &&
      typeof sourceMean === 'number' &&
      Number.isFinite(sourceMean)
        ? round3(sample.meanLuminance - sourceMean)
        : null;
    let reason = item.reason;
    if (!provenanceOk && snapshot) {
      reason = 'assembly provenance invalid (measuredAt/rendered file) — scene unmeasured, not assumed dark';
    } else if (!measured && item.seekSec !== null) {
      const err = cleanFrameError(results.get(item.sceneNumber));
      reason = `rendered-composite extraction produced no usable pixels${err ? ` (${err})` : ''} — scene unmeasured, not assumed dark`;
    }
    return {
      sceneNumber: item.sceneNumber,
      seekSec: provenanceOk ? item.seekSec : null,
      status: measured ? 'measured' : 'unmeasured',
      reason,
      sourceDeltaMean: delta,
    };
  });
  const audit = auditNightLuminance(samples, items.map((p) => p.sceneNumber));
  const measuredScenes = sceneRecords.filter((s) => s.status === 'measured').length;
  const deltas = sceneRecords.filter((s) => s.sourceDeltaMean !== null);
  const disclosure =
    `Rendered-composite night read (${COMPOSITE_NIGHT_VERSION}, zero provider quota — local ffmpeg over the finished file): ` +
    `${measuredScenes}/${items.length} scene(s) measured from rendered pixels (captions/scrim/crop/cards/grade in frame, ` +
    `unlike the batch-31 source-frame read). Strict audit verdict ${audit.verdict}` +
    `${audit.brightShare === null ? ', glare share unmeasured' : `, duration-weighted glare share ${audit.brightShare}`}` +
    `${audit.issues.length ? `; issues: ${audit.issues.join(' ')}` : ''}. ` +
    (notes.length ? `${notes.join(' ')} ` : '') +
    (deltas.length
      ? `Composite-vs-source mean-luminance delta on ${deltas.length} scene(s) measured both ways: ` +
        `${deltas.map((d) => `scene ${d.sceneNumber} ${d.sourceDeltaMean! > 0 ? '+' : ''}${d.sourceDeltaMean}`).join(', ')}. `
      : 'No scene was measured both as source frame and rendered composite — delta unmeasured, not assumed zero. ') +
    'Unmeasured/partial composite scenes are never assumed dark and cannot pass; display brightness/ambient light unmeasured. ' +
    'Human approval gate applies; auto-publish OFF.';
  const record: CompositeNightRecord = {
    version: COMPOSITE_NIGHT_VERSION,
    kind: 'rendered_composite',
    measuredAt,
    quota: 'zero_provider_quota_local_only',
    renderedFile: renderedFile ?? {
      filename: 'unrecorded.mp4', sha256: null, width: null, height: null, durationSec: null,
    },
    samples,
    scenes: sceneRecords,
    verdict: audit.verdict,
    brightShare: audit.brightShare,
    disclosure,
  };
  return { record, audit, measuredScenes, totalScenes: items.length, disclosure };
}

/**
 * Sanitize-on-load for the persisted composite record. Strict
 * shape: corrupt provenance drops whole (absence = composite
 * unmeasured, never a pass); sample values are shape-capped only,
 * NOT repaired, so corrupt samples still hard-block in the strict
 * audit when re-read. Verdict/brightShare are recomputed from the
 * samples — a tampered stored verdict cannot survive a reload.
 *
 * Batch 53: scenes and samples must agree scene-by-scene (a
 * measured scene over a declared_only sample, or scene 99 over
 * sample 1, drops whole), the filename must be a plain rendered
 * filename (no traversal), geometry/duration are bounded, the
 * measuredAt is a real ISO timestamp, and reason/disclosure text
 * is clean (no phone/injection/clearance claims).
 */
export function sanitizeCompositeNightRecord(raw: unknown): CompositeNightRecord | null {
  try {
    if (!isRecord(raw)) return null;
    if (ownData(raw, 'version') !== COMPOSITE_NIGHT_VERSION
      || ownData(raw, 'kind') !== 'rendered_composite') return null;
    const measuredAt = ownData(raw, 'measuredAt');
    if (!validMeasuredAt(measuredAt)) return null;
    if (ownData(raw, 'quota') !== 'zero_provider_quota_local_only') return null;
    const renderedFile = validRenderedFile(ownData(raw, 'renderedFile'));
    if (!renderedFile) return null;
    const disclosure = ownData(raw, 'disclosure');
    if (!cleanDisclosure(disclosure)) return null;
    const rawSamples = ownData(raw, 'samples');
    const rawScenes = ownData(raw, 'scenes');
    if (!Array.isArray(rawSamples) || !Array.isArray(rawScenes)
      || rawSamples.length === 0 || rawSamples.length !== rawScenes.length
      || rawSamples.length > NIGHT_SAMPLER_MAX_SCENES) return null;
    const samples: SceneLuminanceSample[] = [];
    const scenes: CompositeNightSceneRecord[] = [];
    const seen = new Set<number>();
    for (let i = 0; i < rawSamples.length; i++) {
      const sampleEntry = rawSamples[i];
      const sceneEntry = rawScenes[i];
      if (!isRecord(sampleEntry) || !isRecord(sceneEntry)) return null;
      const sceneNumber = ownData(sceneEntry, 'sceneNumber');
      const sampleScene = ownData(sampleEntry, 'sceneNumber');
      const durationSec = ownData(sampleEntry, 'durationSec');
      const mean = ownData(sampleEntry, 'meanLuminance');
      const p95 = ownData(sampleEntry, 'p95Luminance');
      const card = ownData(sampleEntry, 'cardSurfaceLuminance');
      const source = ownData(sampleEntry, 'source');
      const status = ownData(sceneEntry, 'status');
      const seekSec = ownData(sceneEntry, 'seekSec');
      const delta = ownData(sceneEntry, 'sourceDeltaMean');
      const reason = ownData(sceneEntry, 'reason');
      if (!Number.isInteger(sceneNumber) || (sceneNumber as number) <= 0
        || (sceneNumber as number) > 10_000 || seen.has(sceneNumber as number)) return null;
      seen.add(sceneNumber as number);
      // Scene/sample identity must agree positionally.
      if (sampleScene !== sceneNumber) return null;
      if (!fin(durationSec) || durationSec <= 0 || durationSec > 86_400) return null;
      if (status !== 'measured' && status !== 'unmeasured') return null;
      if (!(seekSec === null || (fin(seekSec) && seekSec >= 0 && seekSec <= 86_400))) return null;
      if (!(delta === null || (fin(delta) && delta >= -1 && delta <= 1))) return null;
      if (!cleanRecordText(reason, 600)) return null;
      // Status/source/value consistency: measured means rendered
      // frame pixels with values; unmeasured means declared_only
      // with no values. Card colour is not a composite source.
      if (status === 'measured') {
        if (source !== 'frame_sample' || !validLum(mean) || !validLum(p95)
          || !(card === null || card === undefined) || seekSec === null) return null;
      } else {
        if (source !== 'declared_only' || mean !== null || p95 !== null
          || !(card === null || card === undefined) || delta !== null) return null;
      }
      samples.push({
        sceneNumber: sceneNumber as number,
        durationSec,
        meanLuminance: mean as number | null,
        p95Luminance: p95 as number | null,
        cardSurfaceLuminance: (card ?? null) as number | null,
        source: source as SceneLuminanceSample['source'],
      });
      scenes.push({
        sceneNumber: sceneNumber as number,
        seekSec: seekSec as number | null,
        status,
        reason,
        sourceDeltaMean: delta as number | null,
      });
    }
    const audit = auditNightLuminance(samples, scenes.map((s) => s.sceneNumber));
    return {
      version: COMPOSITE_NIGHT_VERSION,
      kind: 'rendered_composite',
      measuredAt,
      quota: 'zero_provider_quota_local_only',
      renderedFile,
      samples,
      scenes,
      verdict: audit.verdict,
      brightShare: audit.brightShare,
      disclosure,
    };
  } catch {
    return null;
  }
}
