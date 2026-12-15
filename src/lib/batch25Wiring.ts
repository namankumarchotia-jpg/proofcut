/**
 * Batch 25 wiring: batch-24 modules into approval + surfaces.
 * Batch 26A: the audio-hook audit now recomputes from persisted
 * run evidence (lib/audioHookEvidence) when the run carries it.
 * Pure/dry, no provider calls. Fail blocks agency, warns personal;
 * unmeasured never passes silently (warns, disclosed).
 */
import { auditAudioHook, auditFirstFrame, planChecklistFrame, type AudioHookAudit, type AudioHookInput, type FirstFrameInput } from './batch24aAudits';
import { planSeriesPlaylistChain, planWhiteLabelExport, type SeriesEpisodeInput, type ClientBrandAsset } from './batch24bOptions';
import { auditLocalisationReadiness, planCommentReplyReels, type BuyerComment, type LocalisationScene } from './batch24dOptions';
import { qualityGateForMode, type ProofCutMode } from './personalMode';
import { approvalIntegrityGateForRun, type ApprovalIntegrityGate } from './batch28Wiring';
import { batch29GateForRun, type Batch29Gate, type Batch29RunShape } from './batch29Wiring';
import { batch30GateForRun, type Batch30Gate, type Batch30RunShape } from './batch30Wiring';
import {
  auditAudioHookEvidence,
  auditAudioHookForRun,
  type AudioHookEvidence,
} from './audioHookEvidence';

export type { AudioHookEvidence };

export const BATCH25_WIRING_VERSION = 'batch25-wiring-2026-12-14';

export interface ApprovalAuditInput {
  hook?: string | null;
  audio?: AudioHookInput | null;
  /**
   * Batch 26A persisted audio-hook evidence. When supplied (even
   * as null = old run, none recorded) the audio audit recomputes
   * from these raw measurements and takes precedence over `audio`.
   */
  audioEvidence?: AudioHookEvidence | null;
  firstFrame?: FirstFrameInput | null;
  checklistItems?: readonly string[] | null;
  checklistTitle?: string | null;
}

export function approvalAudits(input: ApprovalAuditInput, mode: ProofCutMode = 'agency') {
  return approvalAuditsWithAudio(
    input,
    mode,
    input.audioEvidence !== undefined
      ? auditAudioHookEvidence(input.audioEvidence)
      : auditAudioHook(input.audio ?? null),
  );
}

function approvalAuditsWithAudio(input: ApprovalAuditInput, mode: ProofCutMode, audio: AudioHookAudit) {
  const firstFrame = auditFirstFrame({ hookText: input.hook ?? null, ...(input.firstFrame ?? {}) });
  const checklist = input.checklistItems?.length
    ? planChecklistFrame({ title: input.checklistTitle ?? null, items: input.checklistItems })
    : null;
  const blocks: string[] = [];
  const warnings: string[] = [];
  for (const [name, a] of [['Audio hook', audio], ['First frame', firstFrame]] as const) {
    if (a.verdict === 'fail') blocks.push(`${name} audit failed: ${a.issues.join(' ') || a.disclosure}`);
    else if (a.verdict !== 'pass') warnings.push(`${name} audit ${a.verdict}: ${a.issues.join(' ') || a.disclosure}`);
  }
  if (checklist && checklist.verdict === 'fail') blocks.push(`Checklist frame failed: ${checklist.issues.join(' ')}`);
  else if (checklist && checklist.verdict !== 'pass') warnings.push(`Checklist frame ${checklist.verdict}: ${checklist.issues.join(' ')}`);
  const gated = qualityGateForMode(mode, blocks);
  return {
    version: BATCH25_WIRING_VERSION, audio, firstFrame, checklist,
    blockedReasons: gated.blockedReasons,
    warnings: [...warnings, ...gated.warnings],
    agencyPassed: blocks.length === 0,
    disclosure: `Approval audits (batch 25): audio-hook ${audio.verdict}, first-frame ${firstFrame.verdict}${checklist ? `, checklist ${checklist.verdict}` : ''}. Fail blocks agency / warns personal; unmeasured is disclosed, never a pass. Human approval required, auto-publish OFF.`,
    approvalRequired: true as const, autoPublish: false as const,
  };
}

export interface ApprovalAuditRunShape {
  hook?: string;
  scenes?: readonly {
    onScreenCaption?: string;
    durationSec?: number;
    focalPoint?: { x: number; y: number } | null;
    visionRelevance?: number | null;
    /** Batch 29 audit fields (present on real run records). */
    sceneNumber?: number;
    captionOffsetSec?: number;
    captionDurationSec?: number;
    transitionIn?: string;
    visualSourceType?: string;
    fallbackRung?: string;
    visualAssetId?: string | null;
    soundCue?: string;
  }[];
  /** Batch 26A persisted audio evidence; absent on older runs. */
  audioHookEvidence?: AudioHookEvidence | null;
  /** Voice WAV, used only to detect stale evidence (fingerprint). */
  audioWavBase64?: string | null;
  /** Batch 28: persisted critique scores, integrity-audited at approval. */
  critique?: object | null;
  /** Batch 29: fields the batch-28 audits recompute from. */
  stockLicencePicks?: Batch29RunShape['stockLicencePicks'];
  visualEvidence?: Batch29RunShape['visualEvidence'];
  musicTrack?: Batch29RunShape['musicTrack'];
  licensedMusicAssetId?: string | null;
  beatTimestampsSec?: number[] | null;
  lastExport?: Batch29RunShape['lastExport'];
  /** Batch 30: night samples + persisted ducking envelope. */
  nightLuminanceSamples?: Batch30RunShape['nightLuminanceSamples'];
  duckingEnvelope?: Batch30RunShape['duckingEnvelope'];
}

/**
 * Run-shaped convenience (batch 26A): hook + persisted audio
 * evidence from the run record. The audio audit is recomputed
 * from the persisted measurements at approval time — a measured
 * fail blocks agency / warns personal, unmeasured (including old
 * runs with no evidence, and stale evidence measured from a
 * replaced voice take) warns disclosed, pass passes. Explicit
 * `evidence` overrides win for callers that measured the mix.
 */
export function approvalAuditsForRun(
  run: ApprovalAuditRunShape,
  evidence: Omit<ApprovalAuditInput, 'hook'> = {},
  mode: ProofCutMode = 'agency',
) {
  const input: ApprovalAuditInput = { hook: run.hook ?? null, ...evidence };
  const base = evidence.audioEvidence === undefined && evidence.audio === undefined
    ? approvalAuditsWithAudio(input, mode, auditAudioHookForRun(run))
    : approvalAudits(input, mode);
  // Batch 28: batch-27 integrity audits (critique scores, scene
  // durations, persisted visual measurements) recomputed from the
  // run record. Blocks are enforced by canApproveReel + the server
  // decision hard block; here they are disclosed alongside the
  // batch-25 audits so Studio/Runs never show a clean surface over
  // corrupt data. Unmeasured visual evidence warns, never passes.
  const integrity: ApprovalIntegrityGate = approvalIntegrityGateForRun({
    critique: run.critique ?? null,
    scenes: (run.scenes ?? []).map((s) => ({
      durationSec: s.durationSec as number,
      focalPoint: s.focalPoint,
      visionRelevance: s.visionRelevance,
    })),
  });
  // Batch 29: batch-28 audits (timeline, licence snapshot, FFmpeg
  // plan, beat/sound, persisted visual evidence, WAV header, strict
  // export QA) recomputed from the run record in the caller's mode.
  // Blocks are enforced by canApproveReel + the server decision hard
  // block; here they are disclosed so Studio/Runs never show a clean
  // surface over a blocked audit. Unmeasured warns, never passes.
  const batch29: Batch29Gate = batch29GateForRun(
    {
      scenes: (run.scenes ?? []).map((s, i) => ({
        sceneNumber: s.sceneNumber ?? i + 1,
        durationSec: s.durationSec as number,
        onScreenCaption: s.onScreenCaption,
        captionOffsetSec: s.captionOffsetSec,
        captionDurationSec: s.captionDurationSec,
        transitionIn: s.transitionIn,
        visualSourceType: s.visualSourceType ?? 'unknown',
        fallbackRung: s.fallbackRung,
        visualAssetId: s.visualAssetId ?? null,
        soundCue: s.soundCue,
      })),
      stockLicencePicks: run.stockLicencePicks ?? null,
      visualEvidence: run.visualEvidence ?? null,
      audioWavBase64: run.audioWavBase64 ?? null,
      musicTrack: run.musicTrack ?? null,
      licensedMusicAssetId: run.licensedMusicAssetId ?? null,
      beatTimestampsSec: run.beatTimestampsSec ?? null,
      lastExport: run.lastExport ?? null,
    },
    { mode },
  );
  // Batch 30: strict night luminance + persisted ducking envelope
  // recomputed from the run record. Corrupt night samples hard-
  // block; glare/ducking-depth fail blocks agency, warns personal;
  // absent samples/envelope warn unmeasured by name, never pass.
  const batch30: Batch30Gate = batch30GateForRun(
    {
      scenes: (run.scenes ?? []).map((s, i) => ({
        sceneNumber: s.sceneNumber ?? i + 1,
        durationSec: s.durationSec,
      })),
      nightLuminanceSamples: run.nightLuminanceSamples ?? null,
      duckingEnvelope: run.duckingEnvelope ?? null,
      licensedMusicAssetId: run.licensedMusicAssetId ?? null,
      musicTrack: run.musicTrack ?? null,
      audioWavBase64: run.audioWavBase64 ?? null,
      audioHookEvidence: run.audioHookEvidence ?? null,
    },
    { mode },
  );
  return {
    ...base,
    integrity,
    batch29,
    batch30,
    warnings: [...base.warnings, ...integrity.warnings, ...batch29.warnings, ...batch30.warnings],
    agencyPassed:
      base.agencyPassed
      && integrity.blockedReasons.length === 0
      && batch29.blockedReasons.length === 0
      && batch30.blockedReasons.length === 0,
    disclosure: `${base.disclosure} ${integrity.disclosure} ${batch29.disclosure} ${batch30.disclosure}`,
  };
}

export function approvalAuditBlockReason(
  run: ApprovalAuditRunShape,
  evidence: Omit<ApprovalAuditInput, 'hook'> = {},
): string | null {
  const a = approvalAuditsForRun(run, evidence, 'agency');
  return a.blockedReasons.length ? `Approval audit gate failed: ${a.blockedReasons.join(' ')}` : null;
}

/** Surfaces bundle for UI: series / white-label / localisation / comment-reply. */
export function planFinishSurfaces(input: {
  series?: { seriesTitle?: string; episodes: SeriesEpisodeInput[]; seriesComplete?: boolean };
  whiteLabel?: Parameters<typeof planWhiteLabelExport>[0];
  localisation?: { scenes: LocalisationScene[]; targetLocale: string; licenceTerritory: 'cleared' | 'unknown' | 'not-cleared'; headroomSecPerScene?: number };
  comments?: BuyerComment[];
  checklist?: { title?: string | null; items: readonly string[] };
}) {
  const series = input.series ? planSeriesPlaylistChain(input.series) : null;
  const whiteLabel = input.whiteLabel ? planWhiteLabelExport(input.whiteLabel) : null;
  const localisation = input.localisation ? auditLocalisationReadiness(input.localisation) : null;
  const commentReplies = input.comments ? planCommentReplyReels(input.comments) : null;
  const checklist = input.checklist ? planChecklistFrame(input.checklist) : null;
  const blockedReasons: string[] = [
    ...(series?.blockedReasons ?? []),
    ...(whiteLabel?.blockedReasons ?? []),
    ...(localisation?.verdict === 'not-ready' ? [`Localisation not ready for ${localisation.targetLocale}: ${localisation.fixes.join(' ')}`] : []),
    ...(commentReplies?.plans.filter((p) => p.status === 'blocked-safety').map((p) => `Comment ${p.commentId}: ${p.detail}`) ?? []),
  ];
  return {
    version: BATCH25_WIRING_VERSION, series, whiteLabel, localisation, commentReplies, checklist,
    blockedReasons, approvalReady: blockedReasons.length === 0,
    disclosure: 'Finish surfaces (batch 25): plans only, buyer-supplied inputs verbatim, licence records unchanged, nothing auto-posts. Human approval required.',
    approvalRequired: true as const, autoPublish: false as const,
  };
}

export type { ClientBrandAsset };
