/**
 * Batch 31 lane C — ffprobe wiring into upload intake / resolve /
 * approval-render recompute (dry parts, local only).
 *
 * Batch 30 built the probe verdict (server/ffprobeVerify.ts) and
 * specced the wiring points (docs/batch30-ffprobe-dns.md §1). This
 * module is the wiring layer the upload server (server.ts) and the
 * stock download path (server/stockMedia.ts) call:
 *
 *   sniff gate -> digest re-verification -> THIS probe gate -> staged
 *   media is usable. `blocked` rejects intake with a 409 shape in
 *   every mode; `unmeasured` (missing ffprobe / timeout / garbage)
 *   blocks agency and warns disclosed in personal — the same mode
 *   rule as the batch-29 sniff gate. Unmeasured is never a pass.
 *
 * Persistence without touching lane-B files (src/types/studio.ts,
 * server/store.ts): the ProbeSummary lives in a sidecar file beside
 * the staged upload, `<uploadId>.probe.json`, next to the batch-29
 * `<uploadId>.digests.json`. The sidecar binds the summary to the
 * upload id, declared kind, sniffed family, byte size and the
 * whole-file SHA-256 computed at intake, so a summary measured for
 * different bytes reads stale = unmeasured at resolve/approval time,
 * never backfilled. No verdict is trusted from storage: the gate
 * re-derives kind/audio/container facts from the sanitized summary
 * (batch82: sanitize never mints hasMotionVideo; recompute derives
 * motion/audio/image from the sanitized stream list itself).
 *
 * Licence honesty: probing proves decode shape only. Nothing here
 * clears rights; every surface ends at the human approval gate
 * (auto-publish OFF). Tests inject the ffprobe runner — zero live
 * processes, zero quota.
 */
import fs from 'fs';
import path from 'path';
import {
  sanitizeProbeSummary,
  verifyStagedMediaWithFfprobe,
  type DeclaredMediaKind,
  type FfprobeRunner,
  type FfprobeVerification,
  type ProbeSummary,
  type ProbeVerdict,
} from './ffprobeVerify';
import type { SniffedFamily } from '../src/lib/contentSniff';

export const BATCH31_PROBE_WIRING_VERSION = 'batch31-probe-wiring-2026-12-14';
export type ProbeGateMode = 'personal' | 'agency';

export interface ProbeGate {
  /** True only when intake/resolve may proceed (verified, or personal+unmeasured warned). */
  allowed: boolean;
  /** HTTP shape for a refusal: blocked and agency-unmeasured are 409. */
  status: 200 | 409;
  verdict: ProbeVerdict;
  blocks: string[];
  warnings: string[];
  summary: ProbeSummary | null;
  disclosure: string;
  approvalRequired: true;
  autoPublish: false;
}

const gateFrom = (
  verdict: ProbeVerdict, mode: ProbeGateMode, blocks: string[], warnings: string[],
  summary: ProbeSummary | null, disclosure: string,
): ProbeGate => {
  const allowed = verdict === 'verified' || (verdict === 'unmeasured' && mode === 'personal');
  return {
    allowed, status: allowed ? 200 : 409, verdict, blocks, warnings, summary,
    disclosure, approvalRequired: true, autoPublish: false,
  };
};

/**
 * Mode rule over a fresh probe verdict: blocked -> 409 both modes;
 * unmeasured -> agency 409, personal allowed with the warning named.
 */
export function probeGateForVerification(
  verification: FfprobeVerification, mode: ProbeGateMode,
): ProbeGate {
  if (verification.verdict === 'blocked') {
    return gateFrom('blocked', mode, verification.blocks, verification.warnings, null,
      `${verification.disclosure} Intake rejected (409): corrupt/mismatched media is not staged as usable.`);
  }
  if (verification.verdict === 'unmeasured') {
    const reason = verification.warnings.join('; ') || 'probe did not measure the media';
    return gateFrom('unmeasured', mode,
      mode === 'agency' ? [`ffprobe unmeasured (${reason}) — agency intake blocks until media is probe-verified`] : [],
      mode === 'personal' ? [`Personal mode warning (agency would block): ffprobe unmeasured (${reason}) — media is NOT probe-verified; confirm before spending generation quota.`] : [],
      null, verification.disclosure);
  }
  return gateFrom('verified', mode, [], verification.warnings, verification.summary,
    verification.disclosure);
}

/* ------------------------------------------------------------------ */
/* Sidecar persistence (no lane-B type/store edits)                    */
/* ------------------------------------------------------------------ */

export interface ProbeSidecarRecord {
  version: typeof BATCH31_PROBE_WIRING_VERSION;
  uploadId: string;
  filename: string;
  declaredKind: DeclaredMediaKind;
  sniffedFamily: SniffedFamily | null;
  sizeBytes: number;
  /** Whole-file SHA-256 computed at intake; null when intake had none. */
  wholeFileSha256: string | null;
  /** Null when the probe was unmeasured at intake (reason recorded). */
  summary: ProbeSummary | null;
  unmeasuredReason: string | null;
  recordedAt: string;
}

const UPLOAD_ID_RE = /^[a-z0-9][a-z0-9-]*$/i;
export function probeSidecarPath(dir: string, uploadId: string): string | null {
  if (!UPLOAD_ID_RE.test(uploadId)) return null;
  return path.join(dir, `${uploadId}.probe.json`);
}

/** Write the sidecar atomically (tmp + rename). Returns false on failure. */
export function writeProbeSidecar(dir: string, record: ProbeSidecarRecord): boolean {
  const dest = probeSidecarPath(dir, record.uploadId);
  if (!dest) return false;
  try {
    const tmp = `${dest}.tmp-${Math.random().toString(36).slice(2, 8)}`;
    fs.writeFileSync(tmp, JSON.stringify(record));
    fs.renameSync(tmp, dest);
    return true;
  } catch { return false; }
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const SHA256_RE = /^[a-f0-9]{64}$/;

/** Sanitize a sidecar on load; anything malformed -> null (unmeasured). */
export function sanitizeProbeSidecar(raw: unknown): ProbeSidecarRecord | null {
  if (!isObj(raw) || raw.version !== BATCH31_PROBE_WIRING_VERSION) return null;
  if (typeof raw.uploadId !== 'string' || !UPLOAD_ID_RE.test(raw.uploadId)) return null;
  if (typeof raw.filename !== 'string' || !raw.filename) return null;
  if (raw.declaredKind !== 'video' && raw.declaredKind !== 'image' && raw.declaredKind !== 'audio') return null;
  if (typeof raw.sizeBytes !== 'number' || !Number.isFinite(raw.sizeBytes) || raw.sizeBytes <= 0) return null;
  if (typeof raw.recordedAt !== 'string' || Number.isNaN(Date.parse(raw.recordedAt))) return null;
  const sanitized = raw.summary == null ? null : sanitizeProbeSummary(raw.summary);
  // Derive motion from the stream list (never the stored boolean).
  const summary = sanitized && {
    ...sanitized,
    hasMotionVideo: sanitized.streams.some((st) => st.codecType === 'video' && !st.attachedPic
      && (['h264','hevc','vp8','vp9','av1','mpeg4','mpeg2video','prores','dnxhd'].includes(st.codecName)
        || (st.codecName === 'mjpeg' && (st.durationSec ?? sanitized.durationSec ?? 0) > 1))),
  };
  if (raw.summary != null && summary === null) return null; // tampered summary poisons the record
  return {
    version: BATCH31_PROBE_WIRING_VERSION,
    uploadId: raw.uploadId,
    filename: raw.filename,
    declaredKind: raw.declaredKind,
    sniffedFamily: typeof raw.sniffedFamily === 'string'
      ? (raw.sniffedFamily as SniffedFamily) : null,
    sizeBytes: raw.sizeBytes,
    wholeFileSha256: typeof raw.wholeFileSha256 === 'string' && SHA256_RE.test(raw.wholeFileSha256)
      ? raw.wholeFileSha256 : null,
    summary,
    unmeasuredReason: typeof raw.unmeasuredReason === 'string' ? raw.unmeasuredReason : null,
    recordedAt: raw.recordedAt,
  };
}

export function readProbeSidecar(dir: string, uploadId: string): ProbeSidecarRecord | null {
  const file = probeSidecarPath(dir, uploadId);
  if (!file) return null;
  try { return sanitizeProbeSidecar(JSON.parse(fs.readFileSync(file, 'utf8'))); }
  catch { return null; } // absent/corrupt sidecar = unmeasured, never backfilled
}

export function removeProbeSidecar(dir: string, uploadId: string): void {
  const file = probeSidecarPath(dir, uploadId);
  if (file) { try { fs.rmSync(file, { force: true }); } catch { /* best effort */ } }
}

/* ------------------------------------------------------------------ */
/* Intake: probe the assembled/staged file and persist the sidecar     */
/* ------------------------------------------------------------------ */

export async function probeStagedUpload(input: {
  dir: string;
  uploadId: string;
  stagedPath: string;
  filename: string;
  declaredKind: DeclaredMediaKind;
  sniffedFamily?: SniffedFamily | null;
  sizeBytes: number;
  wholeFileSha256?: string | null;
  mode: ProbeGateMode;
  expectAudio?: boolean;
  runner?: FfprobeRunner;
  ffprobePath?: string;
  nowISO?: string;
}): Promise<ProbeGate & { sidecarWritten: boolean }> {
  const verification = await verifyStagedMediaWithFfprobe({
    stagedPath: input.stagedPath,
    declaredKind: input.declaredKind,
    filename: input.filename,
    sniffedFamily: input.sniffedFamily ?? null,
    expectAudio: input.expectAudio,
    runner: input.runner,
    ffprobePath: input.ffprobePath,
    nowISO: input.nowISO,
  });
  const gate = probeGateForVerification(verification, input.mode);
  // Persist only non-blocked outcomes: a blocked file is deleted by
  // the caller, and a sidecar for deleted bytes would be stale bait.
  let sidecarWritten = false;
  if (verification.verdict !== 'blocked') {
    sidecarWritten = writeProbeSidecar(input.dir, {
      version: BATCH31_PROBE_WIRING_VERSION,
      uploadId: input.uploadId,
      filename: input.filename,
      declaredKind: input.declaredKind,
      sniffedFamily: input.sniffedFamily ?? null,
      sizeBytes: input.sizeBytes,
      wholeFileSha256: input.wholeFileSha256 && SHA256_RE.test(input.wholeFileSha256)
        ? input.wholeFileSha256 : null,
      summary: verification.summary,
      unmeasuredReason: verification.verdict === 'unmeasured'
        ? (verification.warnings.join('; ') || 'probe unmeasured') : null,
      recordedAt: input.nowISO ?? new Date().toISOString(),
    });
  }
  return { ...gate, sidecarWritten };
}

/* ------------------------------------------------------------------ */
/* Resolve / approval / render recompute from the persisted summary    */
/* ------------------------------------------------------------------ */

export interface ProbeRecomputeExpectation {
  declaredKind: DeclaredMediaKind;
  mode: ProbeGateMode;
  expectAudio?: boolean;
  /** Current staged size; a mismatch means the bytes changed since probing. */
  sizeBytes?: number;
  /** Current whole-file digest when the caller recomputed one. */
  wholeFileSha256?: string | null;
  /** Summary measured before this instant is stale (scene/file changed after). */
  staleBeforeISO?: string;
}

/**
 * Recompute the gate from a persisted sidecar (resolve path, approval
 * and pre-render surfaces). No sidecar / stale binding / unmeasured
 * summary follows the mode rule; a summary whose re-derived stream
 * facts contradict the declared kind BLOCKS (409) — storage never
 * gets to upgrade a verdict.
 */
export function recomputeProbeGate(
  sidecar: ProbeSidecarRecord | null, expect: ProbeRecomputeExpectation,
): ProbeGate {
  const unmeasured = (reason: string): ProbeGate => gateFrom('unmeasured', expect.mode,
    expect.mode === 'agency' ? [`ffprobe unmeasured: ${reason} — agency blocks until the media is probe-verified`] : [],
    expect.mode === 'personal' ? [`Personal mode warning (agency would block): ffprobe unmeasured: ${reason} — media is NOT probe-verified.`] : [],
    null,
    `ffprobe unmeasured: ${reason}. Decode shape and licence are not proven. Human approval gate applies; auto-publish OFF.`);
  if (!sidecar) return unmeasured('no probe sidecar for this upload (old upload or probe never ran) — not backfilled');
  if (sidecar.declaredKind !== expect.declaredKind) {
    return gateFrom('blocked', expect.mode,
      ['probe sidecar kind differs from the declared kind (withheld) — kind changed after probing, re-probe required'],
      [], null, 'ffprobe BLOCKED: declared kind changed after probing. Human approval gate applies; auto-publish OFF.');
  }
  if (expect.sizeBytes !== undefined && expect.sizeBytes !== sidecar.sizeBytes) {
    return unmeasured(`staged size ${expect.sizeBytes}B differs from probed size ${sidecar.sizeBytes}B — bytes changed since probing (stale summary)`);
  }
  if (expect.wholeFileSha256 && sidecar.wholeFileSha256
    && expect.wholeFileSha256 !== sidecar.wholeFileSha256) {
    return unmeasured('whole-file digest differs from the probed bytes (stale summary)');
  }
  if (!sidecar.summary) {
    return unmeasured(sidecar.unmeasuredReason ?? 'probe was unmeasured at intake');
  }
  const s = sidecar.summary;
  if (expect.staleBeforeISO && Date.parse(s.measuredAt) < Date.parse(expect.staleBeforeISO)) {
    return unmeasured(`probe measured at ${s.measuredAt}, before the last scene/file change at ${expect.staleBeforeISO} (stale summary)`);
  }
  // Batch 82: derive facts from the stream list, never the stored
  // booleans (sanitizeProbeSummary no longer mints hasMotionVideo;
  // only a verified probe sets it). Motion codec set mirrors
  // ffprobeVerify (mjpeg counts only past 1s).
  const MOTION_CODECS = new Set(['h264', 'hevc', 'vp8', 'vp9', 'av1', 'mpeg4', 'mpeg2video', 'prores', 'dnxhd']);
  const derivedMotion = s.streams.some((st) => st.codecType === 'video' && !st.attachedPic
    && (MOTION_CODECS.has(st.codecName)
      || (st.codecName === 'mjpeg' && (st.durationSec ?? s.durationSec ?? 0) > 1)));
  const derivedAudio = s.streams.some((st) => st.codecType === 'audio');
  const derivedImage = s.streams.some((st) => st.codecType === 'video'
    && (st.attachedPic || ['png', 'mjpeg', 'webp', 'gif', 'bmp', 'tiff', 'avif', 'heic', 'jpeg2000'].includes(st.codecName)));
  const blocks: string[] = [];
  if (expect.declaredKind === 'video' && !derivedMotion) {
    blocks.push('persisted probe summary has no motion video stream for a declared video (attached-pic/audio only)');
  }
  if (expect.declaredKind === 'audio' && !derivedAudio) blocks.push('persisted probe summary has no audio stream for declared audio');
  if (expect.declaredKind === 'audio' && derivedMotion) blocks.push('persisted probe summary carries motion video for declared audio');
  if (expect.declaredKind === 'image' && derivedMotion) {
    blocks.push('persisted probe summary carries motion video for a declared image');
  }
  if (expect.declaredKind === 'image' && !derivedImage) {
    blocks.push('persisted probe summary has no image stream for a declared image');
  }
  if (expect.expectAudio === true && !derivedAudio) blocks.push('run expects audio but the probed media has no audio stream');
  if (blocks.length) {
    return gateFrom('blocked', expect.mode, blocks, [], null,
      `ffprobe BLOCKED on recompute: ${blocks.join('; ')}. Human approval gate applies; auto-publish OFF.`);
  }
  const warnings: string[] = [];
  if (expect.expectAudio === undefined && expect.declaredKind === 'video' && !derivedAudio) {
    warnings.push('probed video has no audio stream — silent source; confirm that is intended');
  }
  return gateFrom('verified', expect.mode, [], warnings, s,
    `ffprobe verified (recomputed from sidecar measured ${s.measuredAt}): ${s.container} container, ` +
    `${s.streams.length} stream(s), duration ${s.durationSec ?? 'n/a'}s. Decode-shape only — licence and ` +
    'content quality are not proven. Human approval gate applies; auto-publish OFF.');
}

/**
 * Approval/render surface: aggregate recompute over every asset a run
 * references. Any blocked asset blocks; any unmeasured asset blocks
 * agency / warns personal. Licence is surfaced by the caller, never
 * cleared here.
 */
export function probeApprovalSurface(input: {
  assets: Array<{ assetId: string; sidecar: ProbeSidecarRecord | null; expect: ProbeRecomputeExpectation }>;
}): ProbeGate & { perAsset: Array<{ assetId: string; gate: ProbeGate }> } {
  const perAsset = input.assets.map((a) => ({ assetId: a.assetId, gate: recomputeProbeGate(a.sidecar, a.expect) }));
  const blocked = perAsset.filter((p) => p.gate.verdict === 'blocked');
  const unmeasured = perAsset.filter((p) => p.gate.verdict === 'unmeasured');
  const mode: ProbeGateMode = input.assets[0]?.expect.mode ?? 'agency';
  const verdict: ProbeVerdict = blocked.length ? 'blocked' : unmeasured.length ? 'unmeasured' : 'verified';
  const gate = gateFrom(verdict, mode,
    perAsset.flatMap((p) => p.gate.blocks.map((b) => `${p.assetId}: ${b}`)),
    perAsset.flatMap((p) => p.gate.warnings.map((w) => `${p.assetId}: ${w}`)),
    null,
    `Probe approval surface: ${perAsset.length} asset(s), ${blocked.length} blocked, ` +
    `${unmeasured.length} unmeasured. Human approval gate applies; auto-publish OFF.`);
  // An empty asset list proves nothing — unmeasured, not verified.
  if (perAsset.length === 0) {
    return { ...gateFrom('unmeasured', mode,
      mode === 'agency' ? ['probe approval surface has no assets to recompute — nothing is probe-verified'] : [],
      mode === 'personal' ? ['Personal mode warning (agency would block): probe approval surface has no assets — nothing is probe-verified.'] : [],
      null, gate.disclosure), perAsset };
  }
  return { ...gate, perAsset };
}
