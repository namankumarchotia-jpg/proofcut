/**
 * Asset verification — one record per scene, one source of truth (Round 12,
 * DIAGNOSIS_R12.md §1.5–1.6).
 *
 * The old warning ("2 scene visual file(s) failed to load on disk") was computed in
 * the browser from <video>/<img> preload onerror events. It never checked the disk
 * at all, yet it was worded as a disk failure — and once a URL errored, the warning
 * stuck for the session with no retry. Meanwhile the server already verified files
 * on disk at generation time and threw if any scene lacked one. The two sides
 * disagreed because they used different functions.
 *
 * Now there is one record per scene and one verification result, shared by the
 * writer (server, fs check) and the warning (client, via the server verify-visuals
 * route, which re-runs the same check on the recorded path). A scene's visual is
 * recorded ONLY after it is verified on disk (exists, non-zero size, decodable).
 * A browser preload failure is a different thing — it is shown as "couldn't play in
 * this browser" with a retry, never as a disk failure.
 */
export type AssetVerificationReason =
  | 'ok'
  | 'missing'
  | 'size_0'
  | 'decode_failed'
  | 'path_mismatch'
  | 'not_checked';

export interface AssetVerificationResult {
  ok: boolean;
  bytes: number;
  kind: 'video' | 'image';
  reason: AssetVerificationReason;
  checkedAt: string;
  /** True when ffprobe (video) or a magic-byte signature check (image) ran. */
  decodeChecked: boolean;
}

export interface SceneVisualRecord {
  sceneIndex: number;
  mediaType: 'video' | 'image';
  assetId: string;
  /** Path as recorded (e.g. data/creators/<id>/media/<file>); never a derived path. */
  cachePath: string;
  sha256?: string;
  bytes: number;
  durationSec?: number;
  sourceUrl: string;
  pageUrl: string;
  licence: string;
  author: string;
  verifiedAt: string;
  verification: AssetVerificationResult;
}

export function buildSceneVisualRecord(input: {
  sceneIndex: number;
  mediaType: 'video' | 'image';
  assetId: string;
  cachePath: string;
  sha256?: string;
  bytes: number;
  durationSec?: number;
  sourceUrl: string;
  pageUrl: string;
  licence: string;
  author: string;
  verification: AssetVerificationResult;
}): SceneVisualRecord {
  return {
    ...input,
    verifiedAt: input.verification.checkedAt,
  };
}

/** One plain per-scene warning line: scene, type, path, reason. No jargon. */
export function formatVerificationLine(record: SceneVisualRecord): string {
  const v = record.verification;
  if (v.ok) {
    return `Scene ${record.sceneIndex} · ${record.mediaType} · ${record.cachePath} · verified (${v.bytes} bytes).`;
  }
  const reasonText =
    v.reason === 'missing'
      ? 'file not found on disk'
      : v.reason === 'size_0'
        ? 'file is empty (0 bytes)'
        : v.reason === 'decode_failed'
          ? 'file cannot be decoded (not a real video/photo)'
          : v.reason === 'path_mismatch'
            ? 'recorded path does not match the file on disk'
            : 'not checked yet';
  return `Scene ${record.sceneIndex} · ${record.mediaType} · ${record.cachePath} · ${reasonText}.`;
}

export function summarizeVerification(records: SceneVisualRecord[]): {
  allOk: boolean;
  failed: SceneVisualRecord[];
  lines: string[];
} {
  const failed = records.filter((r) => !r.verification.ok);
  return {
    allOk: failed.length === 0,
    failed,
    lines: records.map((r) => formatVerificationLine(r)),
  };
}

/** A verification result that says "not checked" — never treated as verified. */
export function uncheckedVerification(kind: 'video' | 'image'): AssetVerificationResult {
  return {
    ok: false,
    bytes: 0,
    kind,
    reason: 'not_checked',
    checkedAt: new Date().toISOString(),
    decodeChecked: false,
  };
}
