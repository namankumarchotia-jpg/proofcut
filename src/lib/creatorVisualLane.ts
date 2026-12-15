import type { AssetProvenance, ReelScene, ReframedClipRecord } from '../types/studio';
import {
  buildCreatorShotList,
  formatCreatorShotListText,
  type CreatorPlaceholderScene,
  type CreatorShotList,
  type CreatorShotSceneInput,
} from './creatorShotList';
import {
  ownerClaimLabelUnsafe, ownerDigitPhoneHit,
} from './ownerTextFold';

export type { CreatorPlaceholderScene, CreatorShotList } from './creatorShotList';

export type CreatorVisualRole = NonNullable<AssetProvenance['visualRole']>;

// Batch 49A owner fix (batch48 hunt item 1): licence laundering.
// A creator-owned stamp requires explicit attestation plus a local
// upload provenance shape; external/NC-twin/garbage/sensitive input
// fails closed (null / no assignment / withheld) instead of being
// stamped Creator-Owned Original commercialAllowed:true.
const INVISIBLE_RE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}]/u;
const DIGIT_RANGES = [0x0660,0x06f0,0x07c0,0x0966,0x09e6,0x0a66,0x0ae6,0x0b66,0x0be6,0x0c66,0x0ce6,0x0d66,0x0de6,0x0e50,0x0ed0,0x0f20,0x1040,0x1090,0x17e0,0x1810,0x1946,0x19d0,0x1a80,0x1a90,0x1b50,0x1bb0,0x1c40,0x1c50,0xa620,0xa8d0,0xa900,0xa9d0,0xa9f0,0xaa50,0xabf0,0xff10];
const DIGITS: Record<string,string> = {};
for (const base of DIGIT_RANGES) for (let d=0;d<=9;d++) DIGITS[String.fromCodePoint(base+d)]=String(d);
'⁰¹²³⁴⁵⁶⁷⁸⁹'.split('').forEach((ch,i)=>{DIGITS[ch]=String(i);});
'₀₁₂₃₄₅₆₇₈₉'.split('').forEach((ch,i)=>{DIGITS[ch]=String(i);});
export function creatorLaneSensitiveHit(text: unknown): boolean {
  if (typeof text !== 'string') return true;
  const normalized = text.replace(/./gu,(ch)=>DIGITS[ch]??ch);
  // Batch 107 owner fix (batch106 hunt #1, worst): belt the shared
  // owner fold — secret/token labels incl. squashed/leet forms
  // (secret_hunter2, s3cret, tokenabc123, label+code without a
  // colon), guaranteeing inflections, leet clearance (cl34red),
  // disregard/forget/override injection, spelled phone — plus
  // digit-script phone folded to ASCII. Such handle/sourceLabel/
  // sourceFilename text is withheld and never rides an asset
  // stamped Creator-Owned Original commercialAllowed:true. Bare
  // noun prose ("secret ingredient", "queue token counter",
  // "cleared the desk") still passes per prior design.
  return ownerClaimLabelUnsafe(text) || ownerDigitPhoneHit(text)
    || /[\w.+-]+@[\w-]+\.[\w.]+/.test(text)
    || (normalized.match(/\d[\d -]{7,}\d/g) ?? []).some((r)=>r.replace(/\D/g,'').length>=9)
    || /\b(otp|cvv|password|passwd|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text)
    || /\b(secret|token|api[_-]?key)\b\s*[:=]\s*\S+/i.test(text);
}
const cleanText = (v: unknown, max: number): v is string =>
  typeof v==='string' && v.trim().length>0 && v.length<=max && !INVISIBLE_RE.test(v);
// Batch 71A owner fix (batch70 hunt #3): forged roles and null
// plans threw instead of reading unmeasured, and 100k materials
// processed unbounded. Screening folds NFKC, invisible controls
// and separator/spaced-letter evasions; bare licence data
// (e.g. "CC BY-NC") is not a clearance claim — it stays
// verbatim data and, being restrictive, is never assigned or
// cleared.
const CLAIM_B71 = /\bguarantee[ds]?\b|\b((?:all )?rights(?: are)?[- ]cleared(?: for (?:commercial|use))?|cleared for (?:commercial|use)|fully cleared|licen[cs]e cleared|clearance (?:granted|confirmed|obtained|complete)|commercial use (?:is )?(?:allowed|approved|permitted|cleared)|own(?:s|ed|ing)? all rights|all rights (?:are )?owned)\b/i;
const INJECTION_B71 = /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool call)\s*>/i;
function unsafeLaneTextB71(v: unknown, max: number): boolean {
  if (typeof v !== 'string' || v.length > max) return true;
  if (/[\u0000-\u001f\u007f]/.test(v.replace(/\t/g, '')) || INVISIBLE_RE.test(v)) return true;
  const folded = v.normalize('NFKC').replace(INVISIBLE_RE, '')
    .replace(/[-_/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\b(?:[a-z] )+[a-z]\b/gi, (m) => m.replace(/ /g, ''));
  if (creatorLaneSensitiveHit(v) || CLAIM_B71.test(folded) || INJECTION_B71.test(folded)
    || /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || /\b(otp|cvv|password|passwd|aadhaar|aadhar|pan card|account number|card number|api key)\b/i.test(folded)) return true;
  for (const m of folded.matchAll(/\d[\d .()-]{7,}\d/g)) {
    if (m[0].replace(/\D/g, '').length < 9) continue;
    const before = folded.slice(Math.max(0, m.index - 24), m.index);
    const after = folded.slice(m.index + m[0].length, m.index + m[0].length + 16);
    const currencyAnchored = /[₹$€£]\s?$|\b(rs|inr|usd|eur|gbp)\s?$/i.test(before)
      || /^\s?(rupees?|dollars?|lakh|crore|thousand|million|billion)\b/i.test(after);
    if (currencyAnchored && !/\b(account|phone|mobile|whatsapp|call|card|aadhaar|aadhar|otp|cvv|password|upi)\b/i.test(before)) continue;
    return true;
  }
  return false;
}
const safeText = (v: unknown, max: number): v is string =>
  cleanText(v,max) && !unsafeLaneTextB71(v, max) && !/\[.*\]|placeholder|lorem|todo/i.test(v);
const RESTRICTIVE_LICENCE = /non[-\s]?commercial|\bNC\b|do not sell|no[-\s]?derivatives|\bND\b|expired|all rights reserved|personal use only|licence unknown|license unknown/i;
const ROLES: CreatorVisualRole[] = ['on_camera','screen_proof','b_roll','still'];
const isRole = (v: unknown): v is CreatorVisualRole => ROLES.includes(v as CreatorVisualRole);


export function normalizeCreatorVisualRole(
  value: unknown, isImage: unknown = false,
): CreatorVisualRole | null {
  if (isRole(value)) return value;
  // Absent role = plain low-tier default. A declared garbage role is
  // never silently reinterpreted (batch48: 'banana' became b_roll and
  // a garbage visualRole was trusted verbatim downstream).
  if (value === undefined || value === null || value === '') {
    return isImage === true ? 'still' : 'b_roll';
  }
  // Batch 71A: forged role reads unmeasured (null), never throws
  // and never defaults to a credited role.
  return null;
}

/**
 * Batch 7 Upload-to-Reel integration: reframed creator media is also a
 * Studio material, so generation can use it deterministically as a
 * creator_original scene visual. Role is user-declared (or a plain
 * b-roll/still default), never presented as face/human detection.
 * Dedupes by mediaUrl and refreshes role/duration/cuts on re-upload.
 *
 * Batch 107 owner fix (batch106 hunt #1): params/clip are
 * snapshotted getter-safely — a throwing getter fails closed
 * generic (null), never echoing — and clip.createdAt is carried
 * as addedAt only when it is a sane, strict, non-future date
 * against the real clock (a forged 2999 withholds to now).
 */
type RegisterCreatorVisualParams = {
  materials: AssetProvenance[];
  clip: ReframedClipRecord;
  handle: string;
  role?: unknown;
  sourceLabel?: string;
  /**
   * Batch 49A: exact true only, set by an authenticated creator
   * upload route (the creator supplied this file into their own
   * workspace) or an explicit creator attestation. Without it no
   * Creator-Owned Original / commercialAllowed stamp is issued.
   */
  creatorOwnedAttested?: unknown;
};

const saneCreatedAt = (v: unknown): v is string => {
  if (!cleanText(v, 60) || v !== v.trim()
    || creatorLaneSensitiveHit(v)) return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?(Z|[+-]\d{2}:?\d{2})?)?$/
    .exec(v);
  if (!m) return false;
  const datePart = `${m[1]}-${m[2]}-${m[3]}`;
  const day = new Date(`${datePart}T00:00:00Z`);
  if (Number.isNaN(day.getTime())
    || day.toISOString().slice(0, 10) !== datePart) return false;
  if (m[4] !== undefined
    && (+m[4] > 23 || +m[5] > 59 || +(m[6] ?? 0) > 59)) return false;
  const t = Date.parse(v.replace(' ', 'T'));
  return Number.isFinite(t) && t >= Date.UTC(2000, 0, 1)
    && t <= Date.now();
};

export function registerCreatorVisualMaterial(
  params: RegisterCreatorVisualParams,
): AssetProvenance | null {
  try {
    return registerCreatorVisualMaterialInner(params);
  } catch {
    // Throwing getter/proxy in caller input: fail closed generic
    // (null), never echoing the thrown text.
    return null;
  }
}

function registerCreatorVisualMaterialInner(
  params: RegisterCreatorVisualParams,
): AssetProvenance | null {
  if (!params || typeof params !== 'object') return null;
  // Snapshot every caller field once, before any check or stamp.
  const creatorOwnedAttested = params.creatorOwnedAttested;
  const materials = params.materials;
  const clipRaw = params.clip as unknown;
  const handle = params.handle as unknown;
  const sourceLabel = params.sourceLabel as unknown;
  const roleParam = params.role;
  if (creatorOwnedAttested !== true) return null;
  if (!Array.isArray(materials) || materials.length > 500
    || materials.some((m) => !m || typeof m !== 'object')) return null;
  if (!clipRaw || typeof clipRaw !== 'object') return null;
  const clip = clipRaw as Record<string, unknown>;
  const mediaUrl = clip.mediaUrl;
  const mimeType = clip.mimeType;
  const durationRaw = clip.durationSec;
  const detectedCutsRaw = clip.detectedCutsSec;
  const sourceFilename = clip.sourceFilename;
  const createdAt = clip.createdAt;
  // Local upload provenance only: external stock URLs, credential
  // URLs, protocol-relative/traversal/query paths never register.
  if (!cleanText(mediaUrl, 500) || !mediaUrl.startsWith('/')
    || mediaUrl.startsWith('//') || mediaUrl.includes('..')
    || mediaUrl.includes('\\') || /[?#\s]/.test(mediaUrl)
    || /^[a-z][a-z0-9+.-]*:/i.test(mediaUrl)
    || creatorLaneSensitiveHit(mediaUrl)) return null;
  if (!cleanText(mimeType, 80)
    || !/^(video\/(mp4|quicktime|webm)|image\/(png|jpeg|webp))$/.test(mimeType)) return null;
  const isImage = mimeType.startsWith('image/');
  if (durationRaw !== undefined && durationRaw !== null
    && (typeof durationRaw !== 'number' || !Number.isFinite(durationRaw)
      || durationRaw < 0 || durationRaw > 3600)) return null;
  if (detectedCutsRaw !== undefined && detectedCutsRaw !== null
    && (!Array.isArray(detectedCutsRaw) || detectedCutsRaw.length > 500
      || detectedCutsRaw.some((c) => typeof c !== 'number'
        || !Number.isFinite(c) || c < 0 || c > 3600))) return null;
  if (roleParam !== undefined && roleParam !== null && roleParam !== ''
    && !isRole(roleParam)) return null;
  const role = normalizeCreatorVisualRole(roleParam, isImage);
  if (!role) return null;
  // NC/stock twin at the same mediaUrl must never gain a
  // creator-owned duplicate (licence laundering).
  const twin = materials.find((m) => m.mediaUrl === mediaUrl);
  if (twin && twin.origin !== 'creator_original') return null;
  if (twin && (twin.commercialAllowed !== true
    || !cleanText(twin.licence, 300) || RESTRICTIVE_LICENCE.test(twin.licence))) return null;
  const durationSec = typeof durationRaw === 'number' ? durationRaw : undefined;
  const detectedCutsSec = Array.isArray(detectedCutsRaw)
    ? [...detectedCutsRaw] as number[] : undefined;
  if (twin) {
    // Read tags before mutating, so a throwing tags getter cannot
    // leave a half-refreshed twin behind the generic null.
    const priorTags = Array.isArray(twin.tags)
      ? twin.tags.filter((t) => typeof t === 'string') : [];
    twin.visualRole = role;
    twin.mediaKind = isImage ? 'image' : 'video';
    twin.mimeType = mimeType;
    twin.durationSec = durationSec;
    twin.detectedCutsSec = detectedCutsSec;
    twin.tags = Array.from(new Set([...priorTags, 'creator-original', role]));
    return twin;
  }
  // Sensitive filename/handle/source label are withheld, not kept.
  const filename = safeText(sourceFilename, 200) ? sourceFilename : null;
  const asset: AssetProvenance = {
    id: `mat-creator-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: filename ? `Creator visual — ${filename}` : 'Creator visual — uploaded clip (filename withheld)',
    kind: isImage ? 'image_frame' : 'stock_fallback',
    origin: 'creator_original',
    source: safeText(sourceLabel, 200)
      ? sourceLabel
      : 'Creator Upload (Upload-to-Reel / 9:16 reframe)',
    creatorCredit: safeText(handle, 80) ? handle : 'Creator (handle withheld)',
    licence: 'Creator-Owned Original',
    commercialAllowed: true,
    addedAt: saneCreatedAt(createdAt)
      ? createdAt : new Date().toISOString(),
    mediaUrl,
    mimeType,
    mediaKind: isImage ? 'image' : 'video',
    durationSec,
    detectedCutsSec,
    visualRole: role,
    tags: ['creator-original', 'reframed-9x16', role],
  };
  materials.unshift(asset);
  return asset;
}

export type CreatorVisualLane = 'auto' | 'human' | 'screen' | 'stock_ok';

/** Role of a material: user-declared visualRole, else tag, else kind
 * default. Never face/human detection. */
export function creatorMaterialRole(m: AssetProvenance): CreatorVisualRole {
  if (!m || typeof m !== 'object') return 'b_roll';
  if (isRole(m.visualRole)) return m.visualRole;
  // Garbage visualRole is ignored, never trusted verbatim; tags only
  // count when they are a real string array.
  const tags = Array.isArray(m.tags) ? m.tags : [];
  if (tags.includes('on_camera')) return 'on_camera';
  if (tags.includes('screen_proof')) return 'screen_proof';
  return m.mediaKind === 'image' ? 'still' : 'b_roll';
}

export interface CreatorLaneAssignment {
  sceneIndex: number;
  asset: AssetProvenance;
  role: CreatorVisualRole;
  sourceStartSec: number;
  /** True when this assignment demoted a script-marked text card. */
  demotedTextCard: boolean;
  note: string;
}

export interface CreatorLanePlan {
  assignments: CreatorLaneAssignment[];
  /** Materials actually rotated across scenes (empty = none qualified). */
  pool: AssetProvenance[];
  /**
   * Honest needs-buyer-input disclosure when the lane cannot be filled
   * with real creator material. Null when the lane is filled or the
   * user explicitly chose stock. Material is never invented to fill
   * the lane and screen numbers are never faked.
   */
  placeholderNote: string | null;
  /**
   * Batch 11C: concrete ~10s phone shot list for the scenes real
   * creator material does not cover (or an upgrade ask when only
   * b-roll/stills cover them). Null when the lane is filled with
   * on-camera/screen-proof material or stock was chosen.
   */
  shotList: CreatorShotList | null;
  /**
   * Per-scene needs-buyer-input placeholders carrying the exact shot
   * instruction. Render/coordinator: stamp onto unresolved scenes as
   * `creatorPlaceholder` and render `onFrameText` plainly (see wiring
   * note in creatorShotList.ts). Empty for upgrade asks, where real
   * b-roll already covers the frame.
   */
  placeholderScenes: CreatorPlaceholderScene[];
}

/**
 * Batch 9 creator-material lane planner (pure; caller pre-verifies
 * files on disk). Fixes three batch 7 gaps:
 * 1. Script-marked text-card scenes were skipped by the lane, so
 *    registered human/screen material demoted stock but NOT text
 *    cards. Now every scene is eligible: real creator material wins
 *    over both stock and text cards.
 * 2. Round-robin across all roles diluted human presence (one
 *    on-camera clip + one still alternated 50/50). Assignment now
 *    rotates only inside the best available tier: on_camera /
 *    screen_proof first, then b_roll, then stills. An explicit
 *    'screen' lane never silently substitutes b_roll/still for the
 *    screen recording it asked for; an explicit 'human' lane uses
 *    b_roll only when no on-camera clip exists, disclosed.
 * 3. A lane with no qualifying material fell through to stock
 *    silently. It now returns a needs-buyer-input placeholder note
 *    naming exactly what to supply; scenes keep the existing
 *    stock/text-card fallback, disclosed as not-originality.
 * A single still covers only scene 1 (repeating one photograph for a
 * whole reel is a static card with extra steps); multiple stills
 * rotate across all scenes. Video segments rotate through detected
 * cuts so repeats of one clip show different moments.
 */
export function planCreatorLaneAssignments(params: {
  /** Pre-verified creator_original materials (files checked by caller). */
  materials: AssetProvenance[];
  scenes: Array<{ durationSec: number; visualIntent?: string } & CreatorShotSceneInput>;
  lane?: CreatorVisualLane;
  /** Buyer detail; figures quoted verbatim in screen-proof takes. */
  buyerDetail?: string;
  /** Batch 19C: assessed intake; sendableDetail wins over raw detail. */
  stakeIntake?: { sendableDetail: string; withheldSegments?: string[] };
}): CreatorLanePlan {
  // Batch 71A: null/corrupt params read unmeasured, never throw;
  // materials/scenes are bounded before any processing.
  if (!params || typeof params !== 'object' || Array.isArray(params)) {
    return {
      assignments: [], pool: [], shotList: null, placeholderScenes: [],
      placeholderNote: 'Needs buyer input: creator lane request was missing or corrupt, so no creator material was assigned — lane unmeasured, nothing assigned by default.',
    };
  }
  const lane = params.lane ?? 'auto';
  if (!['auto', 'human', 'screen', 'stock_ok'].includes(lane as string)) {
    // Garbage lane is withheld, never silently treated as auto
    // (which assigned licensed_stock NC material in batch48).
    return {
      assignments: [], pool: [], shotList: null, placeholderScenes: [],
      placeholderNote: 'Needs buyer input: creator visual lane was not recognised, so no creator material was assigned. Choose auto, human, screen or stock and generate again — nothing was assigned by default.',
    };
  }
  if (!Array.isArray(params.materials) || params.materials.length > 500) {
    return {
      assignments: [], pool: [], shotList: null, placeholderScenes: [],
      placeholderNote: 'Needs buyer input: creator materials were missing, corrupt or unbounded, so no creator material was assigned — materials unmeasured, nothing assigned by default.',
    };
  }
  if (Array.isArray(params.scenes) && params.scenes.length === 0) {
    return { assignments: [], pool: [], placeholderNote: null, shotList: null, placeholderScenes: [] };
  }
  const sceneTextBad = (sc: Record<string, unknown>): boolean =>
    ['voiceoverLine', 'onScreenCaption', 'visualDescription', 'visualIntent']
      .some((f) => sc[f] !== undefined && sc[f] !== null
        && (typeof sc[f] !== 'string' || (sc[f] as string).length > 1000))
    || (sc.sceneNumber !== undefined && sc.sceneNumber !== null
      && (typeof sc.sceneNumber !== 'number' || !Number.isFinite(sc.sceneNumber)))
    || (sc.concreteNouns !== undefined && sc.concreteNouns !== null
      && (!Array.isArray(sc.concreteNouns) || sc.concreteNouns.length > 100
        || sc.concreteNouns.some((n) => typeof n !== 'string' || n.length > 200)));
  if (!Array.isArray(params.scenes) || params.scenes.length > 100 || params.scenes.some((sc) => !sc
    || typeof sc !== 'object' || Array.isArray(sc)
    || typeof sc.durationSec !== 'number' || !Number.isFinite(sc.durationSec)
    || sc.durationSec <= 0 || sc.durationSec > 600
    || sceneTextBad(sc as unknown as Record<string, unknown>))) {
    return {
      assignments: [], pool: [], shotList: null, placeholderScenes: [],
      placeholderNote: 'Needs buyer input: scene durations were not measured, so no creator material was assigned. Fix the scene timing and generate again.',
    };
  }
  // Only verified creator_original + commercial + non-restrictive
  // licence material may fill the lane. Licensed-stock/NC/forged
  // rows are excluded, duplicate ids keep the first only.
  const seenIds = new Set<string>();
  const optUnsafe = (v: unknown, max: number): boolean =>
    v !== undefined && v !== null && v !== '' && unsafeLaneTextB71(v, max);
  const verifiedMaterials = params.materials
    .filter((m) => {
      if (!m || typeof m !== 'object' || Array.isArray(m) || m.origin !== 'creator_original'
        || m.commercialAllowed !== true || !cleanText(m.id, 120)
        || seenIds.has(m.id) || !cleanText(m.licence, 300)
        || RESTRICTIVE_LICENCE.test(m.licence) || unsafeLaneTextB71(m.licence, 300)
        || optUnsafe(m.title, 300) || optUnsafe(m.source, 300)
        || optUnsafe(m.creatorCredit, 200) || optUnsafe(m.mediaUrl, 500)
        || (m.tags !== undefined && m.tags !== null
          && (!Array.isArray(m.tags) || m.tags.length > 50
            || m.tags.some((t) => typeof t !== 'string' || t.length > 80)))
        || (m.detectedCutsSec !== undefined && m.detectedCutsSec !== null
          && (!Array.isArray(m.detectedCutsSec) || m.detectedCutsSec.length > 500
            || m.detectedCutsSec.some((c) => typeof c !== 'number'
              || !Number.isFinite(c) || c < 0 || c > 3600)))
        || (m.visualRole !== undefined && m.visualRole !== null && !isRole(m.visualRole))
        || (m.durationSec !== undefined && m.durationSec !== null
          && (typeof m.durationSec !== 'number' || !Number.isFinite(m.durationSec)
            || m.durationSec < 0 || m.durationSec > 3600))) return false;
      seenIds.add(m.id);
      return true;
    });
  if (lane === 'stock_ok') {
    return { assignments: [], pool: [], placeholderNote: null, shotList: null, placeholderScenes: [] };
  }
  const byRole = (roles: CreatorVisualRole[]) =>
    verifiedMaterials.filter((m) => roles.includes(creatorMaterialRole(m)));
  const humanScreen = byRole(['on_camera', 'screen_proof']);
  const onCamera = byRole(['on_camera']);
  const bRoll = byRole(['b_roll']);
  const stills = byRole(['still']);

  let pool: AssetProvenance[] = [];
  let placeholderNote: string | null = null;
  if (lane === 'human') {
    if (onCamera.length) pool = onCamera;
    else if (bRoll.length) {
      pool = bRoll;
      placeholderNote =
        'Needs buyer input: human lane requested but no on-camera creator clip is registered; creator b-roll fills the lane meanwhile. Supply a short on-camera clip (face to camera, your own footage) for real human presence — none was invented.';
    } else {
      placeholderNote =
        'Needs buyer input: human lane requested but no on-camera creator clip is registered, so scenes fall back to stock/text cards (disclosed, not originality). Supply a short on-camera clip (face to camera, your own footage) — no human presence was invented.';
    }
  } else if (lane === 'screen') {
    if (humanScreen.length) pool = humanScreen;
    else {
      placeholderNote =
        'Needs buyer input: screen lane requested but no screen-proof recording (or on-camera clip) is registered, so scenes fall back to stock/text cards (disclosed, not originality). Supply a screen recording of your real numbers/app — screen numbers are never faked.';
    }
  } else {
    // auto
    if (humanScreen.length) pool = humanScreen;
    else if (bRoll.length) pool = bRoll;
    else if (stills.length) pool = stills;
    else {
      placeholderNote =
        'Needs buyer input: no creator material is registered, so this reel is stock/text-card only (disclosed shares; that is not originality). Supply an on-camera clip or a screen recording of your real numbers to lift originality — none was invented.';
    }
    if (pool.length && !humanScreen.length) {
      placeholderNote =
        'Needs buyer input: only creator b-roll/still material is registered — no on-camera clip or screen recording. Supply one for human presence / screen proof; none was invented.';
    }
  }

  const assignments: CreatorLaneAssignment[] = [];
  if (pool.length) {
    const singleStill = pool.length === 1 && creatorMaterialRole(pool[0]) === 'still';
    const useCount = new Map<string, number>();
    let rotation = 0;
    params.scenes.forEach((sc, sceneIndex) => {
      if (singleStill && sceneIndex > 0) return;
      const asset = pool[rotation % pool.length];
      rotation += 1;
      const role = creatorMaterialRole(asset);
      const seen = useCount.get(asset.id) ?? 0;
      useCount.set(asset.id, seen + 1);
      let sourceStartSec = 0;
      if (asset.mediaKind === 'video' && asset.durationSec && asset.durationSec > sc.durationSec) {
        const maxStart = Math.max(0, asset.durationSec - sc.durationSec);
        const cuts = (asset.detectedCutsSec ?? []).filter((c) => c >= 0 && c <= maxStart);
        sourceStartSec = cuts.length
          ? cuts[seen % cuts.length]
          : Math.min(maxStart, seen * Math.max(1, sc.durationSec));
      }
      const demotedTextCard = sc.visualIntent === 'textCard';
      assignments.push({
        sceneIndex,
        asset,
        role,
        sourceStartSec: Math.round(sourceStartSec * 100) / 100,
        demotedTextCard,
        note: `creator ${role.replace('_', ' ')} visual assigned deterministically (user-declared role, not face detection)${demotedTextCard ? '; demoted script text card — real creator material wins over a text card' : ''}`,
      });
    });
  }
  // Batch 11C: turn the placeholder disclosure into a concrete
  // ~10-second phone shot list from the script itself. Uncovered
  // scenes carry needs-buyer-input placeholders with the exact shot
  // instruction; a fully b-roll/still-covered reel gets an upgrade
  // ask with no placeholders (real material stays on frame).
  let shotList: CreatorShotList | null = null;
  const coveredIndexes = assignments.map((a) => a.sceneIndex);
  const uncoveredCount = params.scenes.length - coveredIndexes.length;
  if (placeholderNote || uncoveredCount > 0) {
    const upgradeAsk = uncoveredCount === 0;
    shotList = buildCreatorShotList({
      scenes: params.scenes,
      lane,
      coveredSceneIndexes: upgradeAsk ? [] : coveredIndexes,
      placeholderSceneIndexes: upgradeAsk ? [] : undefined,
      buyerDetail: safeText(params.buyerDetail, 500) ? params.buyerDetail : undefined,
      stakeIntake: params.stakeIntake && safeText(params.stakeIntake.sendableDetail, 500)
        ? params.stakeIntake : undefined,
    });
    if (shotList.takes.length) {
      const shotText = formatCreatorShotListText(shotList);
      placeholderNote = placeholderNote
        ? `${placeholderNote} ${shotText}`
        : `Needs buyer input: creator material covers ${coveredIndexes.length}/${params.scenes.length} scene(s); the rest stay disclosed stock/text-card fallback. ${shotText}`;
    } else {
      shotList = null;
    }
  }
  return {
    assignments,
    pool,
    placeholderNote,
    shotList,
    placeholderScenes: shotList?.placeholderScenes ?? [],
  };
}

export interface VisualShareSummary {
  total: number;
  creator: number;
  premise: number;
  stock: number;
  textCard: number;
  proofCard: number;
  youtube: number;
  instagram: number;
  other: number;
  stockShare: number;
  sceneOneSource: string;
  note: string;
}

/** Measured scene-visual shares for critique/approval disclosure. */
export function visualShareSummary(scenes: ReelScene[]): VisualShareSummary {
  const list = Array.isArray(scenes) ? scenes.slice(0, 100) : [];
  const total = list.length;
  let creator = 0, premise = 0, stock = 0, textCard = 0, proofCard = 0, youtube = 0, instagram = 0, other = 0;
  for (const sc of list) {
    if (!sc || typeof sc !== 'object') { other++; continue; }
    if (sc.fallbackRung === 'premise_youtube') premise++;
    else if (sc.fallbackRung === 'instagram') instagram++;
    else if (sc.fallbackRung === 'youtube') youtube++;
    else if (sc.visualSourceType === 'creator_original' || sc.fallbackRung === 'creator') creator++;
    else if (sc.visualSourceType === 'proof_card' || sc.fallbackRung === 'proof_card') proofCard++;
    else if (sc.visualSourceType === 'text_card' || sc.fallbackRung === 'text_card' || sc.visualIntent === 'textCard') textCard++;
    else if (sc.visualSourceType === 'licensed_stock') stock++;
    else other++;
  }
  const pct = (n: number) => total ? Math.round((n / total) * 100) : 0;
  // Unknown/garbage source types are disclosed as 'other' only —
  // never echoed (batch48 echoed a phone-number visualSourceType).
  const first = list[0] && typeof list[0] === 'object' ? list[0] : null;
  const sceneOneSource = !first ? 'none'
    : first.fallbackRung === 'premise_youtube' ? 'premise clip'
      : first.visualSourceType === 'creator_original' || first.fallbackRung === 'creator' ? 'creator visual'
      : first.visualSourceType === 'proof_card' || first.fallbackRung === 'proof_card' ? 'proof card'
      : first.visualSourceType === 'text_card' || first.fallbackRung === 'text_card' || first.visualIntent === 'textCard' ? 'text card'
      : first.visualSourceType === 'licensed_stock' ? 'stock'
      : first.fallbackRung === 'youtube' ? 'youtube'
      : first.fallbackRung === 'instagram' ? 'instagram'
      : 'other';
  return {
    total, creator, premise, stock, textCard, proofCard, youtube, instagram, other,
    stockShare: total ? stock / total : 0,
    sceneOneSource,
    note: total === 0
      ? 'Visual shares: no scenes measured.'
      : `Visual shares: creator ${creator}/${total} (${pct(creator)}%), premise ${premise}/${total} (${pct(premise)}%), stock ${stock}/${total} (${pct(stock)}%), text card ${textCard}/${total} (${pct(textCard)}%), proof card ${proofCard}/${total} (${pct(proofCard)}%)${youtube ? `, youtube ${youtube}/${total}` : ''}${instagram ? `, instagram ${instagram}/${total}` : ''}${other ? `, other ${other}/${total}` : ''}; scene 1 is ${sceneOneSource}.`,
  };
}
