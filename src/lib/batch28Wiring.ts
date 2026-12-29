/**
 * Batch 28 piece C — wiring for the batch-27 audits
 * (src/lib/batch27Options.ts) into the real intake / approval /
 * proof paths. Pure/local, zero provider calls.
 *
 * Rules carried from batches 25-27:
 *  - A block actually blocks: upload intake, script import,
 *    approval (critiqueRules.canApproveReel + server decision),
 *    outcome logging and the agency proof summary.
 *  - Warns are disclosed to the human, never silently dropped.
 *  - No persisted evidence = unmeasured warn, never a fabricated
 *    pass. In particular a run record carries no subject box /
 *    mean colour / caption-band measurement, and upload sessions
 *    persist no chunk digests, so those audits read unmeasured
 *    until a caller supplies real measurements.
 *  - Licence status is surfaced, never cleared. Nothing here
 *    publishes or exports; every path ends at the human
 *    approval gate (auto-publish OFF).
 */
import {
  APPROVAL_GATE_NOTE,
  auditChecksumManifest,
  auditCritiqueScores,
  auditPostOutcomePlausibility,
  auditSceneDurationsForScoring,
  auditScriptImport,
  auditUploadIntake,
  auditVisualMeasurements,
  type ChecksumManifestAudit,
  type CritiqueScoreAudit,
  type PostOutcomeAudit,
  type PostOutcomeLike,
  type ScriptImportAudit,
  type UploadIntakeAudit,
  type VisualMeasurementAudit,
} from './batch27Options';
import type { ChunkChecksumManifest } from './uploadChecksum';

export const BATCH28_WIRING_VERSION = 'batch28-wiring-2026-12-14';

/* ------------------------------------------------------------------ */
/* 1. Upload intake (UploadToReel / AgencyClients / ProductionQueue    */
/*    reframe + server resolveMediaUpload / media-upload init)         */
/* ------------------------------------------------------------------ */

export interface UploadIntakeGate {
  /** False = do not accept, upload or spend quota on this file. */
  allowed: boolean;
  kind: 'video' | 'image' | null;
  blocks: string[];
  warns: string[];
  /** Human-readable disclosure incl. the content-sniff still owed. */
  disclosure: string;
  audit: UploadIntakeAudit;
  approvalRequired: true;
  autoPublish: false;
}

export function intakeGateForUpload(input: {
  filename: string;
  mimeType: string;
  sizeBytes: number;
}): UploadIntakeGate {
  const audit = auditUploadIntake(input);
  const allowed = audit.intakeReady && audit.kind !== null;
  const blocks = audit.kind === null && audit.blocks.length === 0
    ? ['media kind could not be determined — intake blocked']
    : audit.blocks;
  return {
    allowed,
    kind: audit.kind,
    blocks,
    warns: audit.warns,
    disclosure: [
      ...blocks.map((b) => `Blocked: ${b}`),
      ...audit.warns.map((w) => `Warning: ${w}`),
      audit.requiredVerification ?? '',
      APPROVAL_GATE_NOTE,
    ].filter(Boolean).join(' '),
    audit,
    approvalRequired: true,
    autoPublish: false,
  };
}

/* ------------------------------------------------------------------ */
/* 2. Chunked-upload checksum manifest (server media-upload complete)  */
/* ------------------------------------------------------------------ */

export interface ChecksumSessionGate {
  /** False = do not assemble/accept the upload. */
  allowed: boolean;
  /** True only with real digests for every chunk + whole file. */
  digestVerified: boolean;
  blocks: string[];
  warns: string[];
  disclosure: string;
  audit: ChecksumManifestAudit;
}

/**
 * Upload sessions persist part files + meta, not digests (the
 * per-chunk x-chunk-sha256 header is verified in flight and then
 * discarded). So when no digests are supplied this gate can only
 * vouch for session shape + part presence; digest verification
 * reads unmeasured (warn), never complete. Corrupt session shape
 * (tampered meta: NaN/negative totalChunks, malformed supplied
 * digest) blocks assembly outright.
 */
export function checksumGateForSession(input: {
  totalChunks: number;
  chunkSize: number;
  receivedChunks: readonly number[];
  chunkSha256?: readonly (string | null)[];
  wholeFileSha256?: string | null;
}): ChecksumSessionGate {
  const total = Number.isInteger(input.totalChunks) && input.totalChunks > 0
    ? input.totalChunks
    : 0;
  const manifest: ChunkChecksumManifest = {
    chunkSize: input.chunkSize,
    totalChunks: input.totalChunks,
    chunkSha256: Array.from({ length: total }, (_, i) => input.chunkSha256?.[i] ?? null),
    wholeFileSha256: input.wholeFileSha256 ?? null,
  };
  const audit = auditChecksumManifest(manifest);
  const received = new Set(input.receivedChunks);
  const missingParts = Array.from({ length: total }, (_, i) => i).filter((i) => !received.has(i));
  const blocks = [...audit.blocks];
  if (missingParts.length) {
    blocks.push(`upload part(s) still missing: ${missingParts.join(', ')}`);
  }
  const warns = [...audit.warns];
  if (!input.chunkSha256?.some(Boolean)) {
    warns.push(
      'chunk digests are not persisted for this session — assembly is shape/presence-checked only, not digest-verified (unmeasured)',
    );
  }
  return {
    allowed: blocks.length === 0,
    digestVerified: audit.complete,
    blocks,
    warns,
    disclosure: [
      ...blocks.map((b) => `Blocked: ${b}`),
      ...warns.map((w) => `Warning: ${w}`),
    ].join(' '),
    audit,
  };
}

/* ------------------------------------------------------------------ */
/* 3. Approval integrity (critiqueRules.canApproveReel, batch25Wiring  */
/*    approvalAuditsForRun disclosure, server decision hard block)     */
/* ------------------------------------------------------------------ */

export interface ApprovalIntegrityRunShape {
  /** StrangerCritique-shaped record; read structurally, never trusted. */
  critique?: object | null;
  scenes?: readonly {
    durationSec: number;
    focalPoint?: { x: number; y: number } | null;
    visionRelevance?: number | null;
  }[] | null;
}

export interface ApprovalIntegrityGate {
  /** Non-empty = approval blocked (agency and personal alike:      */
  /** corrupt scores/durations are integrity failures, not taste).  */
  blockedReasons: string[];
  warnings: string[];
  critique: CritiqueScoreAudit | null;
  visual: VisualMeasurementAudit | null;
  disclosure: string;
  approvalRequired: true;
  autoPublish: false;
}

const VISUAL_UNMEASURED_WARN =
  'Visual measurements unmeasured: the run record persists no subject box, mean colour, type base, layout rects or caption-band alpha, so composition/cast/contrast were not audited — not a pass.';

/**
 * Recomputed from the run record at approval time, never from a
 * persisted summary. Critique component scores must be real
 * in-range 0-10 values (a stored 99/-5 blocks; clamping would
 * invent a score), scene durations must be finite and positive,
 * and persisted focal-point / vision-relevance measurements must
 * be in range. Caller-supplied visual measurements are audited
 * with auditVisualMeasurements; absent evidence warns unmeasured.
 * A missing critique/scenes warns here — canApproveReel already
 * blocks those states with its own reasons.
 */
export function approvalIntegrityGateForRun(
  run: ApprovalIntegrityRunShape,
  visualInput?: Parameters<typeof auditVisualMeasurements>[0],
): ApprovalIntegrityGate {
  const blockedReasons: string[] = [];
  const warnings: string[] = [];

  let critique: CritiqueScoreAudit | null = null;
  if (run.critique) {
    const raw = run.critique as Record<string, unknown>;
    critique = auditCritiqueScores(raw, { overallScore: raw.overallScore });
    blockedReasons.push(...critique.blocks.map((b) => `Critique score integrity: ${b}`));
    warnings.push(...critique.warns.map((w) => `Critique score integrity: ${w}`));
  } else {
    warnings.push('Critique scores unmeasured: no critique record on this run yet.');
  }

  const scenes = run.scenes ?? [];
  if (scenes.length) {
    const durations = auditSceneDurationsForScoring(
      scenes.map((s, i) => ({ id: `scene ${i + 1}`, durationSec: s.durationSec })),
    );
    blockedReasons.push(...durations.blocks);
    scenes.forEach((s, i) => {
      const fp = s.focalPoint;
      if (fp != null && (!Number.isFinite(fp.x) || !Number.isFinite(fp.y)
        || fp.x < 0 || fp.x > 1 || fp.y < 0 || fp.y > 1)) {
        blockedReasons.push(
          `scene ${i + 1} focalPoint (${String(fp.x)}, ${String(fp.y)}) is corrupt — persisted visual measurement outside 0..1`,
        );
      }
      const vr = s.visionRelevance;
      if (vr != null && (!Number.isFinite(vr) || vr < 0 || vr > 1)) {
        blockedReasons.push(
          `scene ${i + 1} visionRelevance ${String(vr)} is corrupt — persisted visual measurement outside 0..1`,
        );
      }
    });
  } else {
    warnings.push('Scene durations unmeasured: no scenes on this run record.');
  }

  let visual: VisualMeasurementAudit | null = null;
  if (visualInput && Object.keys(visualInput).length) {
    visual = auditVisualMeasurements(visualInput);
    blockedReasons.push(...visual.blocks.map((b) => `Visual measurement integrity: ${b}`));
    warnings.push(...visual.warns.map((w) => `Visual measurement integrity: ${w}`));
  } else {
    warnings.push(VISUAL_UNMEASURED_WARN);
  }

  return {
    blockedReasons,
    warnings,
    critique,
    visual,
    disclosure:
      `Approval integrity (batch 28): ${blockedReasons.length ? `BLOCKED — ${blockedReasons.join(' ')}` : 'no integrity block'}`
      + `${warnings.length ? ` Warnings: ${warnings.join(' ')}` : ''} ${APPROVAL_GATE_NOTE}`,
    approvalRequired: true,
    autoPublish: false,
  };
}

/** Single block reason for canApproveReel / server hard block. */
export function batch28ApprovalBlockReason(run: ApprovalIntegrityRunShape): string | null {
  const gate = approvalIntegrityGateForRun(run);
  return gate.blockedReasons.length
    ? `Approval integrity gate failed: ${gate.blockedReasons.join(' ')}`
    : null;
}

/* ------------------------------------------------------------------ */
/* 4. Post-outcome plausibility (outcome logging + agency proof        */
/*    summary in RunsResultsView; corrupt rows never reach proof)      */
/* ------------------------------------------------------------------ */

export interface OutcomeGate {
  /** False = do not log / do not show in proof numbers. */
  allowed: boolean;
  blocks: string[];
  warns: string[];
  audit: PostOutcomeAudit;
}

export function outcomeGate(
  post: PostOutcomeLike,
  opts: { baselineFollowers?: number } = {},
): OutcomeGate {
  const audit = auditPostOutcomePlausibility(post, opts);
  return {
    allowed: audit.verdict !== 'block',
    blocks: audit.blocks,
    warns: audit.warns,
    audit,
  };
}

export interface ProofGate<T extends PostOutcomeLike & { id: string; title: string }> {
  /** Only these rows may feed proof summaries / client-facing rates. */
  allowedOutcomes: T[];
  blockedOutcomes: { id: string; title: string; blocks: string[] }[];
  warnings: string[];
  disclosure: string;
  approvalRequired: true;
  autoPublish: false;
}

export function proofGateForOutcomes<T extends PostOutcomeLike & { id: string; title: string }>(
  outcomes: readonly T[],
  opts: { baselineFollowers?: number } = {},
): ProofGate<T> {
  const allowedOutcomes: T[] = [];
  const blockedOutcomes: ProofGate<T>['blockedOutcomes'] = [];
  const warnings: string[] = [];
  for (const o of outcomes) {
    const gate = outcomeGate(o, opts);
    if (gate.allowed) {
      allowedOutcomes.push(o);
      warnings.push(...gate.warns.map((w) => `"${o.title}": ${w}`));
    } else {
      blockedOutcomes.push({ id: o.id, title: o.title, blocks: gate.blocks });
    }
  }
  return {
    allowedOutcomes,
    blockedOutcomes,
    warnings,
    disclosure:
      `Proof plausibility (batch 28): ${allowedOutcomes.length} outcome(s) usable`
      + `${blockedOutcomes.length ? `, ${blockedOutcomes.length} blocked and excluded from proof numbers (${blockedOutcomes.map((b) => `"${b.title}": ${b.blocks.join(' ')}`).join('; ')})` : ''}`
      + `${warnings.length ? `. Warnings: ${warnings.join(' ')}` : ''}. ${APPROVAL_GATE_NOTE}`,
    approvalRequired: true,
    autoPublish: false,
  };
}

/* ------------------------------------------------------------------ */
/* 5. Script import (ScriptSourcesPanel + VoiceMaterialInboxView)      */
/* ------------------------------------------------------------------ */

export interface ScriptImportGate {
  /** False = do not parse-apply, save or generate from this file. */
  allowed: boolean;
  script: ScriptImportAudit['script'];
  blocks: string[];
  warns: string[];
  disclosure: string;
  audit: ScriptImportAudit;
  approvalRequired: true;
  autoPublish: false;
}

export function scriptImportGate(input: {
  filename: string;
  rawContent: string;
}): ScriptImportGate {
  const audit = auditScriptImport(input);
  return {
    allowed: audit.verdict !== 'block' && audit.script !== null,
    script: audit.script,
    blocks: audit.blocks,
    warns: audit.warns,
    disclosure: [
      ...audit.blocks.map((b) => `Blocked: ${b}`),
      ...audit.warns.map((w) => `Warning: ${w}`),
      APPROVAL_GATE_NOTE,
    ].join(' '),
    audit,
    approvalRequired: true,
    autoPublish: false,
  };
}
