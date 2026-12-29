import type { AssetProvenance, ReelRun } from '../types/studio';
import {
  ownerClaimLabelUnsafe, ownerDigitScriptPhoneHit,
} from './ownerTextFold';

/**
 * The single derivation for assets a reel actually uses.
 *
 * `usedCreatorMaterialIds` is model-authored during generation and can be
 * stale on older persisted runs. It is therefore only trusted for material
 * that is genuinely creator-owned. Scene visuals, rapid-list cards and music
 * are direct run references and are always included, even when their licence
 * is unknown or non-commercial: rights gates must see them and fail closed.
 *
 * Batch41 (batch40 hunt): duplicate material ids are ambiguous — a
 * claimed id with a creator_original row AND a stock twin previously
 * selected BOTH, riding an NC stock row on a creator claim. A claim
 * is now trusted only when exactly one row carries the id and it is
 * creator_original; a direct scene/card/music reference to a
 * duplicated id still selects every twin so rights gates see the
 * worst row and fail closed. Corrupt scenes/points/claimed-ids/
 * materials degrade instead of throwing, and non-string/invisible
 * ids are refused instead of returned as references.
 *
 * Batch 112 owner fix 3 (batch111 hunt #3): screened ids
 * (secret/token label+code incl. squashed/leet, guaranteeing,
 * cl34red, disregard/forget/override injection, spelled and
 * digit-script phone) are refused in cleanAssetId, so they earn
 * no direct-reference, creator-owned or claimed-creator trust
 * and selectUsedMaterialsForRun never selects them. The belt is
 * ownerClaimLabelUnsafe + ownerDigitScriptPhoneHit, deliberately
 * not the lumped phone screen: timestamp ids
 * ('mat-1735689600000') and bare secret/token noun ids stay
 * usable, and the ASCII phone-like refusal below is unchanged.
 *
 * Batch 72 owner fix 2 (batch71 hunt #2): duplicate detection is
 * case/padding-insensitive ('A1' creator_original beside 'a1'
 * stock previously trusted the creator claim, and a direct 'A1'
 * reference hid the stock twin from selection). Phone-like ids
 * are refused as references, scenes/points/materials/claims are
 * bounded before scanning, and throwing getters degrade instead
 * of crashing. Over-bound input earns no creator trust; direct
 * references are still collected up to the cap so rights gates
 * see them (the strict guard blocks over-bound input upstream).
 */
export type RunAssetReferenceSource = Pick<
  ReelRun,
  'scenes' | 'usedCreatorMaterialIds' | 'licensedMusicAssetId' | 'musicTrack' | 'rapidList'
>;

const INVISIBLE = /[\u0000-\u001f\u007f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}]/u;

const MAX_MATERIALS = 5000;
const MAX_SCENES = 100;
const MAX_POINTS = 100;
const MAX_CLAIMS = 500;
const MAX_REFERENCED_IDS = 500;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Read a property without letting a throwing getter crash us. */
function safeGet(obj: unknown, key: string): unknown {
  try {
    return isRecord(obj) ? obj[key] : undefined;
  } catch {
    return undefined;
  }
}

/** Bounded array view; null when absent/corrupt/over the cap. */
function boundedArray(v: unknown, max: number): unknown[] | null {
  try {
    if (!Array.isArray(v) || v.length > max) return null;
    return v;
  } catch {
    return null;
  }
}

/**
 * A usable asset id, trimmed; null for corrupt/non-string/
 * invisible/phone-like. Phone-like = 9+ digits dressed with at
 * most two letters ('9876543210', '98765-43210', '9876543210a');
 * real ids like 'mat-1735689600000' or a UUID carry more letters
 * and stay usable.
 */
function cleanAssetId(v: unknown): string | null {
  if (typeof v !== 'string' || INVISIBLE.test(v)) return null;
  const id = v.trim();
  if (!id || id.length > 200) return null;
  // Batch 112: screened id text earns no trust of any kind.
  if (ownerClaimLabelUnsafe(id) || ownerDigitScriptPhoneHit(id)) {
    return null;
  }
  const digits = id.replace(/\D/g, '').length;
  const letters = id.replace(/[^A-Za-z]/g, '').length;
  if (digits >= 9 && letters <= 2) return null;
  return id;
}

/** Ambiguity key: case/padding twins are the same id. */
const idKey = (id: string): string => id.trim().toLowerCase();

function materialRows<T extends Pick<AssetProvenance, 'id' | 'origin'>>(
  materials: readonly T[] | null | undefined
): T[] {
  const rows = boundedArray(materials, MAX_MATERIALS);
  if (!rows) return [];
  const out: T[] = [];
  for (let i = 0; i < rows.length; i++) {
    try {
      const m = rows[i];
      if (isRecord(m) && cleanAssetId(safeGet(m, 'id')) !== null
        && typeof safeGet(m, 'origin') === 'string') {
        out.push(m as T);
      }
    } catch {
      // Throwing element getter: row is unreadable, skip it.
    }
  }
  return out;
}

/** True when the materials list itself is corrupt/over-bound. */
const materialsUnbounded = (materials: unknown): boolean =>
  materials !== null && materials !== undefined
  && boundedArray(materials, MAX_MATERIALS) === null;

/** Id keys carried by more than one material row (ambiguous origin). */
function duplicateMaterialIdKeys(
  materials: readonly Pick<AssetProvenance, 'id' | 'origin'>[]
): Set<string> {
  const counts = new Map<string, number>();
  for (const m of materialRows(materials)) {
    const key = idKey(cleanAssetId(safeGet(m, 'id')) as string);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return new Set([...counts].filter(([, n]) => n > 1).map(([key]) => key));
}

export function creatorOwnedMaterials<T extends Pick<AssetProvenance, 'id' | 'origin'>>(
  materials: readonly T[],
): T[] {
  // Over-bound/corrupt list: no creator trust can be established.
  if (materialsUnbounded(materials)) return [];
  const duplicates = duplicateMaterialIdKeys(materials ?? []);
  return materialRows(materials).filter(
    (material) => safeGet(material, 'origin') === 'creator_original'
      && !duplicates.has(idKey(cleanAssetId(safeGet(material, 'id')) as string))
  );
}

export function sanitizedClaimedCreatorMaterialIds(
  claimedIds: readonly string[] | null | undefined,
  materials: readonly Pick<AssetProvenance, 'id' | 'origin'>[],
): string[] {
  const claims = boundedArray(claimedIds, MAX_CLAIMS);
  if (!claims || materialsUnbounded(materials)) return [];
  const creatorIds = new Set(
    creatorOwnedMaterials(materials ?? []).map(
      (m) => cleanAssetId(safeGet(m, 'id')) as string)
  );
  const out: string[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < claims.length; i++) {
    let id: string | null = null;
    try {
      id = cleanAssetId(claims[i]);
    } catch {
      id = null;
    }
    if (id && creatorIds.has(id) && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

export function referencedAssetIdsForRun(
  run: Partial<RunAssetReferenceSource> | null | undefined,
  materials: readonly Pick<AssetProvenance, 'id' | 'origin'>[] = [],
): string[] {
  if (!isRecord(run)) return [];
  // Over-bound scenes/points: collect direct references up to the
  // cap (rights gates must see them); creator claims earn no
  // trust from an over-bound run (see claimed handling below).
  const capped = (v: unknown, max: number): { items: unknown[]; over: boolean } => {
    try {
      if (!Array.isArray(v)) return { items: [], over: false };
      return { items: v.slice(0, max), over: v.length > max };
    } catch {
      return { items: [], over: true };
    }
  };
  const sceneView = capped(safeGet(run, 'scenes'), MAX_SCENES);
  const scenes = sceneView.items;
  const rapid = safeGet(run, 'rapidList');
  const pointView = capped(
    isRecord(rapid) ? safeGet(rapid, 'points') : undefined, MAX_POINTS);
  const points = pointView.items;
  const musicTrack = safeGet(run, 'musicTrack');
  const direct: unknown[] = [];
  for (let i = 0; i < scenes.length; i++) {
    try { direct.push(safeGet(scenes[i], 'visualAssetId')); } catch { /* unreadable scene */ }
  }
  for (let i = 0; i < points.length; i++) {
    try { direct.push(safeGet(points[i], 'cardAssetId')); } catch { /* unreadable point */ }
  }
  direct.push(safeGet(run, 'licensedMusicAssetId'));
  direct.push(isRecord(musicTrack) ? safeGet(musicTrack, 'assetId') : undefined);

  const ids: string[] = [];
  const seen = new Set<string>();
  const push = (raw: unknown) => {
    let id: string | null = null;
    try {
      id = cleanAssetId(raw);
    } catch {
      id = null;
    }
    if (id && !seen.has(id) && ids.length < MAX_REFERENCED_IDS) {
      seen.add(id);
      ids.push(id);
    }
  };
  for (const raw of direct) push(raw);
  const overBoundRun = sceneView.over || pointView.over;
  if (!overBoundRun) {
    for (const id of sanitizedClaimedCreatorMaterialIds(
      safeGet(run, 'usedCreatorMaterialIds') as readonly string[] | null | undefined,
      materials ?? []
    )) {
      push(id);
    }
  }
  return ids;
}

export function selectUsedMaterialsForRun<T extends Pick<AssetProvenance, 'id' | 'origin'>>(
  run: Partial<RunAssetReferenceSource> | null | undefined,
  materials: readonly T[],
): T[] {
  const referencedKeys = new Set(
    referencedAssetIdsForRun(run, materials ?? []).map(idKey));
  // Direct references to a duplicated id select every twin —
  // including case/padding twins — so the rights gate sees the
  // worst origin; claimed duplicates never reach `referenced`
  // (see sanitizedClaimedCreatorMaterialIds).
  return materialRows(materials).filter(
    (material) => referencedKeys.has(
      idKey(cleanAssetId(safeGet(material, 'id')) as string))
  );
}
