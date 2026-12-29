/**
 * Guided recording complete flow (batch 8).
 *
 * Batch 7 shipped the teleprompter + alignment assessment only: a
 * browser-recorded take lived in localStorage and never reached the
 * server, so it could not drive a render, was not bound to the script
 * it was read from, and replacing the voice did not reset approval.
 *
 * This module closes the loop for an existing run:
 *   upload (base64 JSON, size-capped) -> stored under
 *   data/creators/<id>/voice-takes/<runId>/ -> script-hash binding
 *   (take recorded to a different script is refused, 409) ->
 *   segment alignment via voiceTakeImport, persisted on the run ->
 *   run voice replaced (aligned WAV, human_take path, corrected
 *   disclosure, scene durations from alignment slots) -> approval
 *   reset (a new voice is never covered by an old approval) ->
 *   stale render/export cleared so re-render uses the take.
 *
 * Script edits after recording mark the take stale (store normalize +
 * GET status here); stale takes still disclose as human-recorded —
 * staleness is a script-match problem, not a synthetic-voice one.
 * Auto-publish stays OFF; nothing here publishes or approves.
 *
 * Batch 42 (batch41 hunt item 1): run.id/workspace.id validated as
 * safe path segments before any write; posted lock is case/padding
 * insensitive; mime+filename extension must agree and bytes must
 * magic-sniff as the claimed audio; failed alignment discards the
 * uploaded bytes instead of keeping garbage; null scenes degrade.
 *
 * Batch 97 (batch96 hunt item 1, WORST): containment is REALPATH,
 * not lexical — voice-takes/<runId> must realpath to exactly
 * <creatorReal>/voice-takes/<runId> before any write, symlinked
 * take/aligned targets are refused, and discard only deletes
 * files this call created inside the verified dir (a symlinked
 * run dir previously wrote then deleted outside the creator dir).
 * The unsupported-format error no longer echoes the caller mime;
 * input.now is bounded to a sane clock (no year-2999 takeId);
 * throwing input/run/record getters refuse generic, no echo.
 */
import fs from 'fs';
import path from 'path';
import { createHash } from 'crypto';
import type { CreatorWorkspace, ReelRun } from '../src/types/studio';
import {
  buildVoiceScriptBinding,
  canonicalScriptLines,
  correctRunDisclosure,
  resolveVoiceCeiling,
  scriptHashForLines,
} from '../src/lib/humanVoice';
import {
  applyPerSceneTakeWindows,
  assessPerSceneTakes,
  buildPerSceneTakePlan,
  type PerSceneTakeAssessment,
  type PerSceneTakeInput,
} from '../src/lib/perSceneTakeIntake';
import { assessGuidedTakeAlignment, type GuidedAlignmentAssessment } from '../src/lib/guidedRecording';
import { importVoiceTake, type VoiceTakeAlignmentReport } from './voiceTakeImport';
import { appendAuditEvent, loadCreatorWorkspace, saveCreatorWorkspace } from './store';
import { measureAudioHookEvidenceForRun } from '../src/lib/audioHookEvidence';
import { decodeBgmStemForHookMeasureSync } from './audioHookStemMeasure';
import { resolveMediaPath } from './stockMedia';
import { ownerTextUnsafe } from './ownerTextScreen';

/** Raw audio cap; base64 JSON body limit is 16mb in server.ts. */
export const MAX_GUIDED_TAKE_BYTES = 10 * 1024 * 1024;

const EXT_BY_MIME: Record<string, string> = {
  'audio/webm': '.webm',
  'audio/mp4': '.m4a',
  'audio/m4a': '.m4a',
  'audio/x-m4a': '.m4a',
  'audio/mpeg': '.mp3',
  'audio/wav': '.wav',
  'audio/x-wav': '.wav',
  'audio/ogg': '.ogg',
  'audio/aac': '.aac',
};

// Batch 42 (batch41 hunt item 1): run.id/workspace.id choose where
// uploaded bytes are written, so both must be single safe path
// segments BEFORE any filesystem write — a traversal id must never
// escape voice-takes/ (or the creator dir). Same segment rule as
// the batch41 strict preflight.
const SAFE_SEGMENT = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
function isSafePathSegment(v: unknown): v is string {
  return typeof v === 'string' && v.length > 0 && v.length <= 120
    && SAFE_SEGMENT.test(v) && !v.includes('..') && !v.endsWith('.');
}
const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}]/u;

/** Magic-byte sniff: bytes must actually be the claimed audio type. */
function takeMagicOk(ext: string, b: Uint8Array): boolean {
  if (b.length < 12) return false;
  const ascii = (from: number, to: number) =>
    String.fromCharCode(...b.subarray(from, to));
  switch (ext) {
    case '.wav': return ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WAVE';
    case '.mp3': return ascii(0, 3) === 'ID3'
      || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0);
    case '.ogg': return ascii(0, 4) === 'OggS';
    case '.webm': return b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3;
    case '.m4a': return ascii(4, 8) === 'ftyp';
    case '.aac': return b[0] === 0xff && (b[1] & 0xf6) === 0xf0;
    default: return false;
  }
}

const KNOWN_APPROVAL_STATUSES = new Set([
  'pending_creator_approval', 'approved_ready_to_post', 'posted_manually',
  'rework_requested', 'rejected', 'rejected_by_creator',
  'passed_no_reel', 'stopped_cost_limit',
]);
/** Case/padding-insensitive status read; blocked_* variants stay known. */
function normalizedApprovalStatus(run: ReelRun): string {
  return typeof run?.approvalStatus === 'string'
    ? run.approvalStatus.trim().toLowerCase() : '';
}

export interface GuidedTakeRecord {
  takeId: string;
  runId: string;
  /** Hash of the exact script lines this take was recorded to. */
  scriptHash: string;
  scriptLines: string[];
  status: 'current' | 'stale';
  uploadedAt: string;
  mimeType: string;
  sourceFilename: string;
  /** Path relative to data/creators/<creatorId>/ */
  storedPath: string;
  alignedWavPath: string;
  /** SHA-256 of the uploaded audio bytes. */
  takeSha256: string;
  durationSec: number;
  alignment: {
    assessment: GuidedAlignmentAssessment;
    sourceDurationSec: number;
    alignedDurationSec: number;
    segmentCount: number;
    scenes: Array<{
      sceneNumber: number;
      driftSec: number;
      trimmedSec: number;
      slotDurationSec: number;
      status: string;
    }>;
    warnings: string[];
    limits: string[];
    loudness: VoiceTakeAlignmentReport['loudness'];
  };
  /** Approval state before this take replaced the voice. */
  approvalResetFrom: string | null;
}

type RunWithGuidedTake = ReelRun & { guidedTake?: GuidedTakeRecord };

export function runScriptLines(run: ReelRun): string[] {
  // Null/corrupt scenes degrade to no line — never a throw
  // (batch97: throwing scene/run getters degrade the same way).
  try {
    const scenes = Array.isArray(run?.scenes) ? run.scenes : [];
    return canonicalScriptLines(scenes.map((s) =>
      s && typeof s === 'object' && typeof s.voiceoverLine === 'string'
        ? s.voiceoverLine : ''));
  } catch {
    return [];
  }
}

/** Recompute staleness against the run's current script. Mutates status. */
export function refreshGuidedTakeStaleness(run: ReelRun): GuidedTakeRecord | null {
  // Batch 97: throwing guidedTake/scriptHash getters (or a frozen
  // record whose status cannot be recomputed) withhold the record
  // as null — never throw echoing, never report unverified current.
  try {
    if (!run || typeof run !== 'object') return null;
    const gt = (run as RunWithGuidedTake).guidedTake;
    if (!gt || typeof gt !== 'object') return null;
    // A corrupt hash record is stale, never current.
    gt.status = typeof gt.scriptHash === 'string' && gt.scriptHash.length > 0
      && gt.scriptHash === scriptHashForLines(runScriptLines(run))
      ? 'current' : 'stale';
    return gt;
  } catch {
    return null;
  }
}

export interface ApplyGuidedTakeInput {
  workspace: CreatorWorkspace;
  run: ReelRun;
  audioBytes: Buffer;
  mimeType: string;
  filename?: string;
  /** Script lines the take was recorded to; defaults to the run script. */
  scriptLines?: string[];
  /** Client-computed hash; verified against scriptLines when supplied. */
  scriptHash?: string;
  /** Override for tests/proof; defaults to data/creators/<id>. */
  creatorDataDir?: string;
  now?: Date;
}

export type ApplyGuidedTakeResult =
  | { ok: true; record: GuidedTakeRecord; approvalReset: boolean }
  | { ok: false; status: number; error: string; code: string };

export function applyGuidedTakeToRun(input: ApplyGuidedTakeInput): ApplyGuidedTakeResult {
  // Batch 97: any throwing getter anywhere in input/run/workspace
  // refuses generic — the getter's message (which may carry a
  // phone/secret) is never echoed and no partial result returns.
  try {
    return applyGuidedTakeInner(input);
  } catch {
    return { ok: false, status: 400, code: 'TAKE_INVALID', error: 'Guided take input is corrupt; upload refused.' };
  }
}

function applyGuidedTakeInner(input: ApplyGuidedTakeInput): ApplyGuidedTakeResult {
  if (!input || typeof input !== 'object'
    || !input.workspace || typeof input.workspace !== 'object'
    || !input.run || typeof input.run !== 'object') {
    return { ok: false, status: 400, code: 'TAKE_INVALID', error: 'Guided take input is corrupt; upload refused.' };
  }
  const { workspace: ws, run } = input;
  // Batch 97 getter snapshot: every caller field read below is
  // read ONCE here, before any filesystem write, so a throwing
  // getter refuses (wrapper) with nothing stored.
  const audioBytes = input.audioBytes;
  const mimeTypeIn = input.mimeType;
  const filenameIn = input.filename;
  const scriptLinesIn = input.scriptLines;
  const scriptHashIn = input.scriptHash;
  const creatorDataDirIn = input.creatorDataDir;
  const nowIn = input.now;
  // Traversal FIRST, before any write: both ids must be safe single
  // path segments or uploaded bytes could land outside voice-takes/.
  if (!isSafePathSegment(run.id) || !isSafePathSegment(ws.id)) {
    return { ok: false, status: 400, code: 'TAKE_ID_UNSAFE', error: 'Run/workspace id is not a safe path segment; take upload refused before any file was written.' };
  }
  const rawApprovalStatus = run.approvalStatus;
  const status = normalizedApprovalStatus(run);
  if (status === 'posted_manually') {
    return { ok: false, status: 409, code: 'RUN_POSTED', error: 'This reel was already marked posted; its voice is locked. Build a new version for a new take.' };
  }
  if (!KNOWN_APPROVAL_STATUSES.has(status) && !status.startsWith('blocked')) {
    return { ok: false, status: 409, code: 'TAKE_STATUS_UNKNOWN', error: 'This run has an unknown approval status; voice replacement refused.' };
  }
  if (!Array.isArray(run.scenes) || run.scenes.length === 0
    || run.scenes.some((s) => !s || typeof s !== 'object'
      || typeof s.voiceoverLine !== 'string'
      || !Number.isInteger(s.sceneNumber) || s.sceneNumber < 1
      || !Number.isFinite(s.durationSec) || s.durationSec <= 0 || s.durationSec > 600)) {
    return { ok: false, status: 400, code: 'TAKE_SCENES_CORRUPT', error: 'This run has corrupt scenes/script lines; take upload refused.' };
  }
  if (!(audioBytes instanceof Uint8Array) || audioBytes.length === 0) {
    return { ok: false, status: 400, code: 'TAKE_EMPTY', error: 'No audio was uploaded for the guided take.' };
  }
  if (audioBytes.length > MAX_GUIDED_TAKE_BYTES) {
    return { ok: false, status: 413, code: 'TAKE_TOO_LARGE', error: `Guided take is larger than ${Math.round(MAX_GUIDED_TAKE_BYTES / 1024 / 1024)} MB. Record a shorter take or upload a compressed m4a/mp3.` };
  }
  // Mime is authoritative and must agree with the filename extension;
  // extension alone never admits a take, and bytes must magic-sniff
  // as the claimed type — garbage is refused before storage.
  const mime = typeof mimeTypeIn === 'string'
    ? mimeTypeIn.split(';')[0].trim().toLowerCase() : '';
  const ext = Object.hasOwn(EXT_BY_MIME, mime) ? EXT_BY_MIME[mime] : undefined;
  if (!ext) {
    // Batch 97: never echo the caller mime (it can carry a secret
    // label / phone verbatim into the error response).
    return { ok: false, status: 400, code: 'TAKE_FORMAT', error: 'Unsupported take format. Use webm/mp4 from the browser recorder, or m4a/mp3/wav/ogg/aac.' };
  }
  if (filenameIn !== undefined && filenameIn !== null) {
    const name = filenameIn;
    if (typeof name !== 'string' || name.trim().length === 0 || name.length > 200
      || name.includes('/') || name.includes('\\') || INVISIBLE.test(name)
      || !name.toLowerCase().endsWith(ext)
      || ownerTextUnsafe(name)
      || name.slice(0, -ext.length).trim().length === 0) {
      return { ok: false, status: 400, code: 'TAKE_FORMAT', error: 'Take filename does not agree with its audio type; upload refused.' };
    }
  }
  if (!takeMagicOk(ext, audioBytes)) {
    return { ok: false, status: 400, code: 'TAKE_FORMAT', error: `Uploaded bytes do not sniff as ${ext} audio; take refused and not stored.` };
  }

  // Script-hash binding: the take must have been recorded to THIS
  // run's current script. A mismatch means the script changed after
  // recording (or the wrong script was read) — refuse, never guess.
  const currentLines = runScriptLines(run);
  if (currentLines.length === 0) {
    return { ok: false, status: 400, code: 'NO_SCRIPT', error: 'This run has no voiceover script lines to record to.' };
  }
  if (scriptLinesIn !== undefined && scriptLinesIn !== null
    && !Array.isArray(scriptLinesIn)) {
    return { ok: false, status: 400, code: 'SCRIPT_HASH_MISMATCH', error: 'Supplied script lines are corrupt. Re-record to the current script.' };
  }
  const recordedLines = scriptLinesIn ? canonicalScriptLines(scriptLinesIn) : currentLines;
  const recordedHash = scriptHashForLines(recordedLines);
  if (scriptHashIn !== undefined && scriptHashIn !== null
    && (typeof scriptHashIn !== 'string' || scriptHashIn !== recordedHash)) {
    return { ok: false, status: 400, code: 'SCRIPT_HASH_MISMATCH', error: 'The supplied script hash does not match the supplied script lines. Re-record to the current script.' };
  }
  const currentHash = scriptHashForLines(currentLines);
  if (recordedHash !== currentHash) {
    return {
      ok: false, status: 409, code: 'TAKE_SCRIPT_STALE',
      error: 'This take was recorded to a different script than the run now has (the script changed after recording). Re-record to the current lines so voice and script match.',
    };
  }

  // Batch 97: a supplied clock must be sane — a year-2999 (or
  // pre-2020 / invalid) now refuses instead of minting a takeId
  // and uploadedAt in the far future.
  if (nowIn !== undefined && nowIn !== null
    && (!(nowIn instanceof Date) || !Number.isFinite(nowIn.getTime())
      || nowIn.getTime() < Date.UTC(2020, 0, 1)
      || nowIn.getTime() > Date.now() + 5 * 60_000)) {
    return { ok: false, status: 400, code: 'TAKE_CLOCK', error: 'Guided take clock is not sane; upload refused.' };
  }
  const now = nowIn instanceof Date ? nowIn : new Date();
  const takeSha256 = createHash('sha256').update(audioBytes).digest('hex');
  const takeId = `take-${now.getTime().toString(36)}-${takeSha256.slice(0, 8)}`;
  // Batch 97 getter pre-read: fields the post-write section
  // touches are read once BEFORE any file is written, so a
  // throwing getter refuses with nothing stored.
  void run.title;
  void run.licensedMusicAssetId;
  void run.audioVoicePath;
  void run.audioVoiceName;
  void run.audioWavBase64;
  void (run as RunWithGuidedTake).guidedTake;
  void run.aiDisclosure?.usesAiVisuals;
  void run.aiDisclosure?.usesAiVoice;
  void run.aiDisclosure?.disclosureText;
  if (run.musicTrack && typeof run.musicTrack === 'object') {
    void run.musicTrack.volumeRatio;
  }
  if (Array.isArray(ws.materials)) {
    for (const m of ws.materials) {
      if (m && typeof m === 'object') { void m.id; void m.mediaUrl; }
    }
  }
  for (const sc of run.scenes) void { ...sc };
  void ws.auditLog;

  const creatorDir = path.resolve(
    typeof creatorDataDirIn === 'string' && creatorDataDirIn
      ? creatorDataDirIn
      : path.resolve(process.cwd(), 'data', 'creators', ws.id));
  // Batch 97 REALPATH containment (was lexical only): the creator
  // dir is realpathed first, then voice-takes and voice-takes/
  // <runId> are created/checked one level at a time — an existing
  // symlink (or non-directory) at either level refuses, and each
  // level must realpath to exactly itself under the real creator
  // dir. A symlinked run dir can therefore never redirect the
  // write (or the discard-delete) outside the creator dir.
  const escapeRefusal: ApplyGuidedTakeResult = {
    ok: false, status: 400, code: 'TAKE_ID_UNSAFE',
    error: 'Take directory escapes the creator directory; upload refused before any file was written.',
  };
  let creatorReal: string;
  try {
    fs.mkdirSync(creatorDir, { recursive: true });
    creatorReal = fs.realpathSync(creatorDir);
    if (!fs.lstatSync(creatorReal).isDirectory()) return escapeRefusal;
  } catch {
    return escapeRefusal;
  }
  const voiceTakesDir = path.join(creatorReal, 'voice-takes');
  const takeDir = path.join(voiceTakesDir, run.id);
  for (const dir of [voiceTakesDir, takeDir]) {
    try {
      const st = fs.lstatSync(dir);
      if (st.isSymbolicLink() || !st.isDirectory()) return escapeRefusal;
    } catch (err) {
      if ((err as NodeJS.ErrnoException)?.code !== 'ENOENT') return escapeRefusal;
      try { fs.mkdirSync(dir); } catch { return escapeRefusal; }
    }
    try {
      if (fs.realpathSync(dir) !== dir) return escapeRefusal;
    } catch {
      return escapeRefusal;
    }
  }
  const storedFilename = `${takeId}${ext}`;
  const storedAbs = path.join(takeDir, storedFilename);
  const alignedFilename = `${takeId}-aligned.wav`;
  const alignedAbs = path.join(takeDir, alignedFilename);
  // Batch 97: never write through (or overwrite/delete) a
  // pre-existing target — a planted symlink at the predicted
  // take/aligned path refuses before any write.
  for (const target of [storedAbs, alignedAbs]) {
    try {
      fs.lstatSync(target);
      return { ok: false, status: 409, code: 'TAKE_EXISTS', error: 'A file already exists at the take path; upload refused before any file was written.' };
    } catch (err) {
      if ((err as NodeJS.ErrnoException)?.code !== 'ENOENT') return escapeRefusal;
    }
  }
  // Garbage is never kept: any store/alignment failure removes the
  // uploaded bytes (and partial aligned output) again — but only
  // inside the verified take dir: if the dir no longer realpaths
  // to itself, nothing is deleted through it.
  const discardTakeFiles = () => {
    try {
      if (fs.realpathSync(takeDir) !== takeDir) return;
    } catch { return; }
    for (const f of [storedAbs, alignedAbs]) {
      try {
        const st = fs.lstatSync(f);
        // Regular file we created, or a symlink whose LINK alone
        // is unlinked (rmSync never follows it to its target).
        if (st.isFile() || st.isSymbolicLink()) fs.rmSync(f, { force: true });
      } catch { /* already gone */ }
    }
    try { fs.rmdirSync(takeDir); } catch { /* non-empty or gone */ }
  };
  let imported: ReturnType<typeof importVoiceTake>;
  try {
    fs.writeFileSync(storedAbs, audioBytes, { flag: 'wx' });
    imported = importVoiceTake(
      storedAbs,
      run.scenes.map((s) => ({ sceneNumber: s.sceneNumber, durationSec: s.durationSec, voiceoverLine: s.voiceoverLine })),
      { outputWavPath: alignedAbs }
    );
  } catch {
    discardTakeFiles();
    // Batch 97: no err.message echo (paths/caller text ride it).
    return { ok: false, status: 422, code: 'TAKE_ALIGNMENT_FAILED', error: 'Guided take could not be stored/aligned. The previous voice is unchanged and the uploaded bytes were discarded.' };
  }
  if (!imported.ok) {
    discardTakeFiles();
    const reason = typeof imported.reason === 'string'
      && imported.reason.length <= 300 && !ownerTextUnsafe(imported.reason)
      ? imported.reason : 'alignment failed';
    return { ok: false, status: 422, code: 'TAKE_ALIGNMENT_FAILED', error: `Guided take could not be aligned: ${reason} The previous voice is unchanged and the uploaded bytes were discarded.` };
  }
  // Batch 97: both artifacts must still be regular files directly
  // inside the verified take dir before the run points at them.
  for (const f of [storedAbs, alignedAbs]) {
    let contained = false;
    try {
      const st = fs.lstatSync(f);
      contained = st.isFile() && !st.isSymbolicLink()
        && fs.realpathSync(f) === f;
    } catch { contained = false; }
    if (!contained) {
      discardTakeFiles();
      return escapeRefusal;
    }
  }
  try {
    const report = imported.report;
    const assessment = assessGuidedTakeAlignment(report.scenes);

    // ── Replace the run voice with the aligned human take ──
    const approvalResetFrom = status === 'approved_ready_to_post' ? rawApprovalStatus : null;
    run.audioWavBase64 = imported.alignedWavBase64;
    run.audioMimeType = 'audio/wav';
    run.audioVoiceName = 'Human recorded take';
    run.audioVoicePath = 'human_take';
    run.audioVoicePathDetail = `Guided human take ${takeId}, segment-aligned (${report.segments.length} speech segment(s)); ${assessment.note}`;
    run.audioLoudness = {
      preRmsDb: report.loudness.rmsDb,
      prePeakDb: report.loudness.peakDb,
      preClipped: report.loudness.clippedSamples,
      rmsDb: report.loudness.rmsDb,
      estimatedLufs: report.loudness.estimatedLufs,
      peakDb: report.loudness.peakDb,
      clippedSamples: report.loudness.clippedSamples,
      normalized: true,
      durationSec: report.alignedDurationSec,
    };
    run.voiceTimingSource = 'segment_aligned_take';
    // Batch 26A: the voice changed, so re-measure audio-hook evidence
    // from the aligned take. Ears word marks belong to the old voice
    // and are NOT carried over — first-word time is unmeasured until
    // ears run again, disclosed in the evidence record.
    // Batch 27C: re-measure BGM stem + premix against the new voice
    // when the run's music stem file resolves (arranged stem recorded
    // on the material when arrangement ran, else the raw track looped
    // as render loops it). Unresolvable stem = masking/mix unmeasured,
    // disclosed in the evidence record, never carried from the old take.
    const musicMaterial = run.licensedMusicAssetId
      ? (Array.isArray(ws.materials) ? ws.materials : [])
        .find((m) => m && typeof m === 'object' && m.id === run.licensedMusicAssetId)
      : undefined;
    const bgmStemDecode = run.musicTrack
      ? decodeBgmStemForHookMeasureSync({
          filePath: resolveMediaPath(ws.id, musicMaterial?.mediaUrl),
        })
      : null;
    run.audioHookEvidence = measureAudioHookEvidenceForRun(
      { audioWavBase64: run.audioWavBase64, musicTrack: run.musicTrack, licensedMusicAssetId: run.licensedMusicAssetId, audioLoudness: run.audioLoudness },
      {
        measuredAt: now.toISOString(),
        bgmWavBase64: bgmStemDecode?.bgmWavBase64 ?? null,
        bgmGain: run.musicTrack?.volumeRatio ?? null,
        voiceGain: 1,
      },
    );
    let cursor = 0;
    run.voiceLineTimings = report.scenes.map((sc) => {
      const dur = sc.slotDurationSec ?? sc.targetDurationSec;
      const timing = {
        text: sc.voiceoverLine,
        startSec: Math.round(cursor * 100) / 100,
        endSec: Math.round((cursor + dur) * 100) / 100,
        estimated: false,
      };
      cursor += dur;
      return timing;
    });
    run.scenes = run.scenes.map((sc, i) => {
      const dur = report.scenes[i]?.slotDurationSec ?? report.scenes[i]?.targetDurationSec ?? sc.durationSec;
      return {
        ...sc,
        durationSec: dur,
        voiceLineStartSec: run.voiceLineTimings?.[i]?.startSec,
        voiceLineEndSec: run.voiceLineTimings?.[i]?.endSec,
        ...(sc.punchInAtSec !== undefined && sc.punchInAtSec !== null
          ? { punchInAtSec: dur >= 2.0 ? Math.round((dur / 2) * 100) / 100 : Math.max(0.3, Math.min(dur - 0.3, sc.punchInAtSec)) }
          : {}),
      };
    });

    const record: GuidedTakeRecord = {
      takeId,
      runId: run.id,
      scriptHash: currentHash,
      scriptLines: currentLines,
      status: 'current',
      uploadedAt: now.toISOString(),
      mimeType: mime,
      sourceFilename: path.basename(filenameIn ?? storedFilename),
      storedPath: path.join('voice-takes', run.id, storedFilename),
      alignedWavPath: path.join('voice-takes', run.id, alignedFilename),
      takeSha256,
      durationSec: report.sourceDurationSec,
      alignment: {
        assessment,
        sourceDurationSec: report.sourceDurationSec,
        alignedDurationSec: report.alignedDurationSec,
        segmentCount: report.segments.length,
        scenes: report.scenes.map((sc) => ({
          sceneNumber: sc.sceneNumber,
          driftSec: sc.driftSec,
          trimmedSec: sc.trimmedSec,
          slotDurationSec: sc.slotDurationSec ?? sc.targetDurationSec,
          status: sc.status,
        })),
        warnings: report.warnings,
        limits: report.limits,
        loudness: report.loudness,
      },
      approvalResetFrom,
    };
    (run as RunWithGuidedTake).guidedTake = record;
    // 20 Dec panel fix: the guided take is the matched human binding
    // on the run record too, so approval/render read one gate.
    run.voiceScriptBinding = buildVoiceScriptBinding({
      source: 'human_take',
      boundScriptHash: currentHash,
      runLines: currentLines,
    });

    // Disclosure follows the new voice source (human, not synthetic).
    const fixed = correctRunDisclosure(run as Parameters<typeof correctRunDisclosure>[0]);
    run.aiDisclosure = fixed.aiDisclosure;
    if (fixed.youtubeHandover) run.youtubeHandover = fixed.youtubeHandover;

    // Approval never carries over to a voice nobody approved. Blocked
    // runs stay blocked (a take does not unblock critique/pacing/lint);
    // only a live approval is withdrawn back to pending.
    let approvalReset = false;
    if (approvalResetFrom) {
      run.approvalStatus = 'pending_creator_approval';
      run.approvedAt = undefined;
      run.approvedContentFingerprint = undefined;
      approvalReset = true;
    }

    // Any previous render/export used the old voice: clear it so the
    // next render provably uses this take.
    run.serverRenderedWebmUrl = undefined;
    run.serverRenderedAt = undefined;
    run.lastExport = undefined;
    (run as { pendingExportManifest?: unknown }).pendingExportManifest = undefined;

    appendAuditEvent(ws, {
      stage: 'Guided Voice Take',
      action: `Guided human take ${takeId} applied to "${run.title}" (${report.alignedDurationSec}s aligned, ${report.segments.length} segment(s))`,
      why: approvalReset
        ? 'Voice replaced after approval, so approval was withdrawn — the new voice must be reviewed and approved again.'
        : 'Creator recorded to the script; take is hash-bound to the exact script lines and alignment is persisted.',
      evidence: `scriptHash ${currentHash} · takeSha256 ${takeSha256.slice(0, 12)} · ${assessment.note}`,
      costUsd: 0,
      costInr: 0,
    }, { runId: run.id });

    return { ok: true, record, approvalReset };
  } catch {
    // Batch 97: a post-write throw (second-read getter,
    // audit/disclosure failure) discards the take files and
    // refuses generic — no echo, approval never half-reset
    // in any saved state (the route saves only on ok).
    discardTakeFiles();
    return { ok: false, status: 422, code: 'TAKE_ALIGNMENT_FAILED', error: 'Guided take could not be applied. The previous voice is unchanged and the uploaded bytes were discarded.' };
  }
}


/**
 * 21 Dec per-scene human-take intake: validate bound per-scene
 * takes, persist the accepted records, and write measured
 * alignment windows onto scenes (captionOffsetSec/DurationSec —
 * the fields render/ASS consume). This deliberately does NOT
 * change audioVoicePath/disclosure: intake alone never relabels
 * disclosed TTS as human. The voice flips only when assembled
 * human audio replaces it (guided-take lane). Caption-window
 * changes reset a live approval, like any content change.
 */
export function applyPerSceneTakeIntakeToRun(input: {
  workspace: CreatorWorkspace;
  run: ReelRun;
  takes: PerSceneTakeInput[];
}): { ok: true; assessment: PerSceneTakeAssessment; approvalReset: boolean }
  | { ok: false; status: number; error: string; code: string } {
  try {
    const { workspace: ws, run } = input;
    if (!ws || typeof ws !== 'object' || !run || typeof run !== 'object'
      || !Array.isArray(run.scenes) || run.scenes.length === 0) {
      return { ok: false, status: 400, code: 'TAKE_INVALID', error: 'Per-scene take intake input is corrupt; refused.' };
    }
    const status = normalizedApprovalStatus(run);
    if (status === 'posted_manually') {
      return { ok: false, status: 409, code: 'RUN_POSTED', error: 'This reel was already marked posted; its voice/captions are locked. Build a new version for new takes.' };
    }
    const assessment = assessPerSceneTakes({ scenes: run.scenes, takes: input.takes });
    if (assessment.accepted.length === 0) {
      return {
        ok: false, status: 422, code: 'TAKE_INTAKE_REJECTED',
        error: 'No per-scene take was accepted: ' +
          assessment.rejected.map((r) => `scene ${(r.sceneIndex ?? -1) + 1}: ${r.reasons.join('; ')}`).join(' | '),
      };
    }
    // Persist supplied audio bytes before mutating the run, under
    // the same containment rules as the guided take: safe ids,
    // realpath-verified voice-takes/<runId> dir, mime/ext/magic
    // agreement, no overwrite. Descriptor-only takes (no bytes)
    // are recorded as such — assembly later needs the bytes.
    const byScene = new Map(input.takes.map((t) => [t.sceneIndex, t]));
    for (const rec of assessment.accepted) {
      const raw = byScene.get(rec.sceneIndex)?.audioBase64;
      if (typeof raw !== 'string' || !raw) continue;
      if (!isSafePathSegment(run.id) || !isSafePathSegment(ws.id)) {
        return { ok: false, status: 400, code: 'TAKE_ID_UNSAFE', error: 'Run/workspace id is not a safe path segment; take storage refused before any file was written.' };
      }
      const mime = rec.mimeType ?? '';
      const ext = Object.hasOwn(EXT_BY_MIME, mime) ? EXT_BY_MIME[mime] : undefined;
      const base64 = raw.replace(/^data:[^;]+;base64,/, '');
      const bytes = Buffer.from(base64, 'base64');
      if (!ext || bytes.length < 1024 || bytes.length > MAX_GUIDED_TAKE_BYTES
        || !takeMagicOk(ext, bytes)) {
        return { ok: false, status: 422, code: 'TAKE_FORMAT', error: `Scene ${rec.sceneIndex + 1} take bytes do not sniff as supported audio; intake refused, run unchanged.` };
      }
      const creatorDir = path.resolve(process.cwd(), 'data', 'creators', ws.id);
      fs.mkdirSync(creatorDir, { recursive: true });
      const creatorReal = fs.realpathSync(creatorDir);
      const takeDir = path.join(creatorReal, 'voice-takes', run.id);
      for (const dir of [path.join(creatorReal, 'voice-takes'), takeDir]) {
        try {
          const st = fs.lstatSync(dir);
          if (st.isSymbolicLink() || !st.isDirectory()) throw new Error('escape');
        } catch (err) {
          if ((err as NodeJS.ErrnoException)?.code !== 'ENOENT') {
            return { ok: false, status: 400, code: 'TAKE_ID_UNSAFE', error: 'Take directory escapes the creator directory; storage refused.' };
          }
          fs.mkdirSync(dir);
        }
        if (fs.realpathSync(dir) !== dir) {
          return { ok: false, status: 400, code: 'TAKE_ID_UNSAFE', error: 'Take directory escapes the creator directory; storage refused.' };
        }
      }
      const sha = createHash('sha256').update(bytes).digest('hex');
      const filename = `scene-${rec.sceneIndex + 1}-${sha.slice(0, 8)}${ext}`;
      const abs = path.join(takeDir, filename);
      try { fs.writeFileSync(abs, bytes, { flag: 'wx' }); }
      catch (err) {
        if ((err as NodeJS.ErrnoException)?.code !== 'EEXIST') throw err;
      }
      rec.storedPath = path.join('voice-takes', run.id, filename);
      rec.takeSha256 = sha;
      rec.byteSize = bytes.length;
    }
    const prior = new Map((run.perSceneTakes ?? []).map((t) => [t.sceneIndex, t]));
    for (const rec of assessment.accepted) prior.set(rec.sceneIndex, rec);
    // Records bound to an older script hash are stale, never kept.
    run.perSceneTakes = [...prior.values()]
      .filter((t) => t.scriptHash === assessment.scriptHash)
      .sort((a, b) => a.sceneIndex - b.sceneIndex);
    run.perSceneTakeIntakeLabel = assessment.label;
    run.scenes = applyPerSceneTakeWindows(run.scenes, assessment);
    let approvalReset = false;
    if (status === 'approved_ready_to_post') {
      run.approvalStatus = 'pending_creator_approval';
      run.approvedAt = undefined;
      run.approvedContentFingerprint = undefined;
      approvalReset = true;
    }
    appendAuditEvent(ws, {
      stage: 'Per-Scene Human Take Intake',
      action: `Per-scene takes accepted for "${run.title}": ${assessment.accepted.length}/${assessment.totalScenes} scene(s) bound to script ${assessment.scriptHash}`,
      why: 'Creator recorded/uploaded per-scene human takes; measured windows now drive caption timing at render. Voice stays disclosed TTS until assembled human audio replaces it — intake never relabels the voice human.',
      evidence: assessment.label,
      costUsd: 0,
      costInr: 0,
    }, { runId: run.id });
    return { ok: true, assessment, approvalReset };
  } catch {
    return { ok: false, status: 400, code: 'TAKE_INVALID', error: 'Per-scene take intake input is corrupt; refused.' };
  }
}

// ── Routes (mounted from server.ts) ─────────────────────────────────

interface GuidedTakeRouteApp {
  post: (path: string, handler: (req: any, res: any) => void) => void;
  get: (path: string, handler: (req: any, res: any) => void) => void;
}

export function registerGuidedTakeRoutes(app: GuidedTakeRouteApp): void {
  app.post('/api/creators/:id/reels/:runId/guided-take', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) { res.status(404).json({ error: 'Creator workspace not found.' }); return; }
      if (ws.systemPaused) { res.status(423).json({ error: 'System is PAUSED. Resume before uploading a take.' }); return; }
      const run = ws.reelRuns.find((r) => r.id === req.params.runId);
      if (!run) { res.status(404).json({ error: 'Reel run not found.' }); return; }

      const raw = typeof req.body?.audioBase64 === 'string' ? req.body.audioBase64 : '';
      const dataUrlMatch = raw.match(/^data:([^;]+);base64,(.*)$/s);
      const base64 = dataUrlMatch ? dataUrlMatch[2] : raw;
      if (!base64) {
        res.status(400).json({ error: 'audioBase64 (or a data URL) is required for the guided take upload.', code: 'TAKE_EMPTY' });
        return;
      }
      const audioBytes = Buffer.from(base64, 'base64');
      const result = applyGuidedTakeToRun({
        workspace: ws,
        run,
        audioBytes,
        mimeType: typeof req.body?.mimeType === 'string' ? req.body.mimeType : (dataUrlMatch?.[1] ?? ''),
        filename: typeof req.body?.filename === 'string' ? req.body.filename : undefined,
        scriptLines: Array.isArray(req.body?.scriptLines) ? req.body.scriptLines.map(String) : undefined,
        scriptHash: typeof req.body?.scriptHash === 'string' ? req.body.scriptHash : undefined,
      });
      if (!result.ok) {
        res.status(result.status).json({ error: result.error, code: result.code });
        return;
      }
      saveCreatorWorkspace(ws);
      res.status(201).json({
        guidedTake: result.record,
        approvalReset: result.approvalReset,
        approvalStatus: run.approvalStatus,
        aiDisclosure: run.aiDisclosure,
        run,
        workspace: ws,
      });
    } catch (err) {
      res.status(500).json({ error: 'Guided take upload failed.' });
    }
  });

  app.get('/api/creators/:id/reels/:runId/guided-take', (req, res) => {
    const ws = loadCreatorWorkspace(req.params.id);
    if (!ws) { res.status(404).json({ error: 'Creator workspace not found.' }); return; }
    const run = ws.reelRuns.find((r) => r.id === req.params.runId);
    if (!run) { res.status(404).json({ error: 'Reel run not found.' }); return; }
    const record = refreshGuidedTakeStaleness(run);
    res.json({
      guidedTake: record,
      scriptHash: scriptHashForLines(runScriptLines(run)),
      scriptLines: runScriptLines(run),
      approvalStatus: run.approvalStatus,
    });
  });
  // 21 Dec per-scene intake: plan (GET) + bound takes (POST).
  app.get('/api/creators/:id/reels/:runId/per-scene-takes', (req, res) => {
    const ws = loadCreatorWorkspace(req.params.id);
    if (!ws) { res.status(404).json({ error: 'Creator workspace not found.' }); return; }
    const run = ws.reelRuns.find((r) => r.id === req.params.runId);
    if (!run) { res.status(404).json({ error: 'Reel run not found.' }); return; }
    res.json({
      plan: buildPerSceneTakePlan(run.scenes),
      perSceneTakes: run.perSceneTakes ?? [],
      intakeLabel: run.perSceneTakeIntakeLabel ?? null,
      voiceCeiling: resolveVoiceCeiling({
        audioVoicePath: run.audioVoicePath,
        hasAudio: Boolean(run.audioWavBase64),
        voiceName: run.audioVoiceName,
        scenes: run.scenes,
      }),
    });
  });

  app.post('/api/creators/:id/reels/:runId/per-scene-takes', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) { res.status(404).json({ error: 'Creator workspace not found.' }); return; }
      if (ws.systemPaused) { res.status(423).json({ error: 'System is PAUSED. Resume before uploading takes.' }); return; }
      const run = ws.reelRuns.find((r) => r.id === req.params.runId);
      if (!run) { res.status(404).json({ error: 'Reel run not found.' }); return; }
      const takes = Array.isArray(req.body?.takes) ? req.body.takes : null;
      if (!takes) {
        res.status(400).json({ error: 'takes[] (per-scene record/upload descriptors bound to the plan hashes) is required.', code: 'TAKE_EMPTY' });
        return;
      }
      const result = applyPerSceneTakeIntakeToRun({ workspace: ws, run, takes });
      if (!result.ok) {
        res.status(result.status).json({ error: result.error, code: result.code });
        return;
      }
      saveCreatorWorkspace(ws);
      res.status(201).json({
        assessment: result.assessment,
        approvalReset: result.approvalReset,
        approvalStatus: run.approvalStatus,
        // Voice unchanged by intake: still disclosed, never human.
        audioVoicePath: run.audioVoicePath,
        aiDisclosure: run.aiDisclosure,
        run,
        workspace: ws,
      });
    } catch {
      res.status(500).json({ error: 'Per-scene take intake failed.' });
    }
  });
}
