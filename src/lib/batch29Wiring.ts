/**
 * Batch 29 piece D — wiring for the batch-28 audits
 * (src/lib/batch28Options.ts) into the real approval / render /
 * export paths, plus persisted visual evidence (lib/visualEvidence)
 * and content-sniff intake (lib/contentSniff) re-exports for callers.
 * Pure/local, zero provider calls.
 *
 * Wiring points:
 *  - Approval: critiqueRules.canApproveReel (agency semantics) +
 *    server decision hard block + Studio/Runs disclosure via
 *    batch25Wiring.approvalAuditsForRun.
 *  - Render/export: server.ts render-webm pre-render gate (blocks
 *    agency before encoding spend, warns personal) and post-render
 *    strictExportQa sealed into the export manifest qaChecks;
 *    TimelineEditorPanel strict QA display.
 *  - Intake: server.ts upload completion / raw upload /
 *    resolveMediaUpload sniff gates; stockMedia remote-URL audit;
 *    voiceChain normalize-params guard.
 *
 * Rules carried from batches 25-28:
 *  - A block actually blocks. Corrupt/tampered data (timeline
 *    corruption, licence flag tamper, corrupt WAV header, corrupt
 *    filter plan, corrupt measurements) is a HARD block — personal
 *    mode does not override it. Licence-status and quality blocks
 *    (unknown/non-commercial licence, sound floor, true peak) block
 *    agency and warn disclosed in personal mode.
 *  - Warns are disclosed to the human, never silently dropped.
 *  - Unmeasured never passes: no visual evidence, no beat map, no
 *    render yet, no BGM plan — each warns disclosed by name.
 *  - Licence status is surfaced, never cleared. Nothing here
 *    publishes or exports; every path ends at the human approval
 *    gate (auto-publish OFF).
 */
import {
  APPROVAL_GATE_NOTE,
  auditBeatSoundPlan,
  auditFfmpegFilterPlan,
  auditNormalizeParams,
  auditRemoteMediaUrl,
  auditStockLicenceSnapshotIntegrity,
  auditTimelineIntegrity,
  auditWavHeader,
  strictExportQa,
  type BeatSoundPlanAudit,
  type FfmpegFilterPlanAudit,
  type StockLicenceSnapshotAudit,
  type StrictExportQa,
  type TimelineIntegrityAudit,
  type WavHeaderAudit,
} from './batch28Options';
import { getTransitionDurationSec, SCENE_TRANSITIONS } from './editingEffects';
import { exportPreset } from './timelineEditor';
import { auditVisualEvidence, type VisualEvidenceAudit, type VisualMeasurementEvidence } from './visualEvidence';
import type { StockLicencePickRecord } from './stockLicenceRecord';

export { auditNormalizeParams, auditRemoteMediaUrl };
export const BATCH29_WIRING_VERSION = 'batch29-wiring-2026-12-14';

export type Batch29Mode = 'personal' | 'agency';

export interface Batch29RunShape {
  scenes?: readonly {
    sceneNumber: number;
    durationSec: number;
    onScreenCaption?: string;
    captionOffsetSec?: number;
    captionDurationSec?: number;
    transitionIn?: string;
    visualSourceType: string;
    fallbackRung?: string;
    visualAssetId?: string | null;
    soundCue?: string;
  }[] | null;
  stockLicencePicks?: readonly StockLicencePickRecord[] | null;
  visualEvidence?: VisualMeasurementEvidence | null;
  audioWavBase64?: string | null;
  musicTrack?: {
    bpm: number | null;
    volumeRatio?: number;
    beatTimestampsSec?: number[];
  } | null;
  licensedMusicAssetId?: string | null;
  beatTimestampsSec?: number[] | null;
  lastExport?: {
    presetId: string;
    width: number;
    height: number;
    durationSec: number | null;
    measuredLufs: number | null;
    measuredTruePeakDb?: number | null;
    hasAudio: boolean;
    sizeBytes: number;
  } | null;
}

export interface Batch29Gate {
  mode: Batch29Mode;
  /** Blocks for this mode (agency: all; personal: hard only). */
  blockedReasons: string[];
  /** Corrupt/tampered-data blocks — personal mode never overrides. */
  hardBlockedReasons: string[];
  warnings: string[];
  timeline: TimelineIntegrityAudit | null;
  licence: StockLicenceSnapshotAudit | null;
  ffmpeg: FfmpegFilterPlanAudit[];
  beatSound: BeatSoundPlanAudit | null;
  visual: VisualEvidenceAudit;
  wav: WavHeaderAudit | null;
  exportQa: StrictExportQa | null;
  disclosure: string;
  approvalRequired: true;
  autoPublish: false;
}

/** Licence blocks that are integrity failures, not licence status. */
const LICENCE_HARD_MARKERS = [
  'stored licence flags disagree',
  'duplicate licence pick',
  'corrupt sceneNumber',
  // Batch40: overlong label = corrupt data (truncation laundering
  // vector), hard in personal mode too, never attestation-waived.
  'licence label over 200 chars',
];

/**
 * Decode just enough of a base64 WAV to audit its header honestly:
 * the returned buffer has the file's true total length (from the
 * base64 length) with the real head bytes copied in, so the audit's
 * declared-vs-available data-chunk check is exact without decoding
 * megabytes of samples. Oversized payloads read unmeasured (null).
 */
export function wavHeaderBytesFromBase64(audioWavBase64: string): Uint8Array | null {
  const clean = audioWavBase64.includes(',')
    ? audioWavBase64.slice(audioWavBase64.indexOf(',') + 1)
    : audioWavBase64;
  const padding = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0;
  const totalBytes = Math.floor((clean.length * 3) / 4) - padding;
  if (!Number.isFinite(totalBytes) || totalBytes <= 0 || totalBytes > 64 * 1024 * 1024) return null;
  // Decode a head slice (multiple of 4 chars) for the header chunks.
  const headChars = Math.min(clean.length, 16384) & ~3;
  let head: Uint8Array;
  try {
    if (typeof Buffer !== 'undefined') {
      head = new Uint8Array(Buffer.from(clean.slice(0, headChars), 'base64'));
    } else {
      const binary = atob(clean.slice(0, headChars));
      head = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) head[i] = binary.charCodeAt(i);
    }
  } catch {
    return null;
  }
  const bytes = new Uint8Array(totalBytes);
  bytes.set(head.subarray(0, Math.min(head.length, totalBytes)));
  return bytes;
}

/**
 * The batch-28 audits recomputed from the run record. Used at
 * approval (canApproveReel agency semantics; server decision hard
 * block) and pre-render (server render-webm). `transitionOverride`
 * mirrors the render request so the filter plan audited is the plan
 * that would actually encode.
 */
export function batch29GateForRun(
  run: Batch29RunShape,
  opts: {
    mode?: Batch29Mode;
    transitionOverride?: string;
    requireScenes?: boolean;
    /** Pre-render: the previous render's QA must not block re-render. */
    skipExportQa?: boolean;
  } = {},
): Batch29Gate {
  const mode = opts.mode ?? 'agency';
  const hard: string[] = [];
  const agencyOnly: string[] = [];
  const warnings: string[] = [];
  const scenes = run.scenes ?? [];

  // 1. Timeline integrity — corrupt durations/timing are hard blocks.
  let timeline: TimelineIntegrityAudit | null = null;
  if (scenes.length) {
    timeline = auditTimelineIntegrity(scenes.map((s) => ({
      sceneNumber: s.sceneNumber,
      durationSec: s.durationSec,
      captionOffsetSec: s.captionOffsetSec,
      captionDurationSec: s.captionDurationSec,
      onScreenCaption: s.onScreenCaption,
    })));
    hard.push(...timeline.blocks.map((b) => `Timeline integrity: ${b}`));
    warnings.push(...timeline.warnings.map((w) => `Timeline integrity: ${w}`));
  } else if (opts.requireScenes) {
    hard.push('Timeline integrity: no scenes on the timeline — nothing to render');
  } else {
    warnings.push('Timeline integrity unmeasured: no scenes on this run record.');
  }
  const totalSec = timeline?.totalSec ?? null;

  // 2. Stock-licence snapshot integrity — flags recomputed, share
  // over needed scenes. Tamper/duplicate/corrupt = hard; licence
  // status (unknown/non-commercial/no-derivatives/unrecorded) blocks
  // agency, warns personal (attestation lane, never cleared).
  let licence: StockLicenceSnapshotAudit | null = null;
  if (scenes.length) {
    licence = auditStockLicenceSnapshotIntegrity({
      scenes: scenes.map((s) => ({
        sceneNumber: s.sceneNumber,
        visualSourceType: s.visualSourceType,
        fallbackRung: s.fallbackRung,
        visualAssetId: s.visualAssetId ?? null,
      })),
      picks: run.stockLicencePicks ?? null,
      mode: 'agency',
    });
    for (const b of licence.blocks) {
      const msg = `Stock licence integrity: ${b}`;
      if (LICENCE_HARD_MARKERS.some((m) => b.includes(m))) hard.push(msg);
      else agencyOnly.push(msg);
    }
    warnings.push(...licence.warnings.map((w) => `Stock licence integrity: ${w}`));
  }

  // 3. FFmpeg filter plan — every seam serverRender encodes is an
  // xfade (crossfade/whip_pan/zoom_cut map to fade/slideleft/
  // smoothleft at the transition's planned duration). Overlay/zoom/
  // speed/opacity plan data is not persisted on the run, so those
  // sections read unmeasured, disclosed — never assumed clean.
  const ffmpeg: FfmpegFilterPlanAudit[] = [];
  if (scenes.length > 1) {
    let accumulated = scenes[0].durationSec;
    for (let i = 1; i < scenes.length; i++) {
      const transitionIn = opts.transitionOverride ?? scenes[i].transitionIn ?? 'crossfade';
      const spec = SCENE_TRANSITIONS.find((t) => t.id === transitionIn);
      const audit = auditFfmpegFilterPlan({
        xfade: {
          transition: spec?.ffmpegXfade ?? transitionIn,
          accumulatedSec: accumulated,
          nextClipSec: scenes[i].durationSec,
          durationSec: spec ? getTransitionDurationSec(spec.id) : undefined,
        },
      });
      ffmpeg.push(audit);
      hard.push(...audit.blocks.map((b) => `FFmpeg filter plan (seam into scene ${i + 1}): ${b}`));
      warnings.push(...audit.warnings.map((w) => `FFmpeg filter plan (seam into scene ${i + 1}): ${w}`));
      accumulated += scenes[i].durationSec;
    }
    warnings.push(
      'FFmpeg filter plan partially unmeasured: xfade seams audited; overlay/zoom/speed/opacity plan data is not persisted on the run record, so those sections were not audited — not a pass.',
    );
  } else if (scenes.length === 1) {
    warnings.push('FFmpeg filter plan unmeasured: single scene, no xfade seam; overlay/zoom/speed/opacity plan data is not persisted on the run record — not a pass.');
  }

  // 4. Beat / sound plan — audited only from plan data the run
  // actually carries. No BGM and no cues is silence the failure
  // floor owns; here it reads unmeasured, never a sound pass.
  let beatSound: BeatSoundPlanAudit | null = null;
  const soundCueCount = scenes.filter((s) => (s.soundCue ?? '').trim()).length;
  const hasBgm = Boolean(run.musicTrack || run.licensedMusicAssetId);
  const hasVoice = Boolean(run.audioWavBase64);
  const bpm = run.musicTrack?.bpm ?? null;
  const rawBeatsSec = run.beatTimestampsSec ?? run.musicTrack?.beatTimestampsSec ?? [];
  // Batch53: planner rejects out-of-timeline beats; a persisted track
  // longer than the reel trims explicitly here, disclosed as a warning.
  const beatsSec = rawBeatsSec.filter(
    (t) => typeof t === 'number' && Number.isFinite(t) && t > 0
      && totalSec !== null && t < totalSec);
  if (beatsSec.length !== rawBeatsSec.length) {
    warnings.push(`Beat plan: ${rawBeatsSec.length - beatsSec.length} persisted beat timestamp(s) outside the ${totalSec}s reel timeline were trimmed before auditing (track longer than the reel); cuts audited only against the remaining timestamps.`);
  }
  if (scenes.length && (hasBgm || soundCueCount > 0 || bpm !== null)) {
    beatSound = auditBeatSoundPlan({
      ...(bpm !== null || beatsSec.length
        ? {
            beat: {
              clips: scenes.map((s, i) => ({ id: `scene-${s.sceneNumber ?? i + 1}`, durationSec: s.durationSec })),
              beatMap: { bpm, beatsSec, source: beatsSec.length ? 'detected' as const : 'none' as const },
            },
          }
        : {}),
      sound: {
        hasBgm,
        bpm,
        hasVoice,
        duckGain: run.musicTrack?.volumeRatio,
        reelDurationSec: totalSec,
        sceneCount: scenes.length,
        soundCueCount,
      },
      ...(hasBgm && run.musicTrack?.volumeRatio !== undefined
        ? {
            ducking: {
              hasBgm,
              hasVoice,
              renderGain: run.musicTrack.volumeRatio,
              // Arrange envelope is not persisted on the run: unknown,
              // so ducking depth reads unmeasured, never assumed 1.
              arrangeEnvelopeGain: null,
              reelDurationSec: totalSec,
            },
          }
        : {}),
    });
    for (const b of beatSound.blocks) {
      // Corrupt counts/gains/bpm are integrity failures; sound-floor
      // quality issues block agency, warn personal.
      if (/not a non-negative integer|exceed scenes|outside|corrupt|duplicated|missing id|not finite|non-finite|no usable|not inside|rounds to zero/.test(b)) {
        hard.push(`Beat/sound plan integrity: ${b}`);
      } else {
        agencyOnly.push(`Beat/sound plan: ${b}`);
      }
    }
    warnings.push(...beatSound.warnings.map((w) => `Beat/sound plan: ${w}`));
    if (bpm === null && !beatsSec.length) {
      warnings.push('Beat plan unmeasured: no BPM/beat timestamps persisted on this run — cuts were not audited against a beat map, not a pass.');
    }
  } else if (scenes.length) {
    warnings.push('Beat/sound plan unmeasured: no BGM, BPM or sound cues recorded on this run — silence-by-design is the failure floor\u2019s read, not verified here.');
  }

  // 5. Persisted visual evidence — recomputed; absent/stale/partial
  // warns unmeasured, corrupt supplied measurements block hard.
  const visual = auditVisualEvidence(run.visualEvidence ?? null, scenes);
  hard.push(...visual.blocks.map((b) => `Visual measurement integrity: ${b}`));
  warnings.push(...visual.warns.map((w) => `Visual measurement integrity: ${w}`));

  // 6. Voice WAV header — corrupt header is a hard block (the legacy
  // parser would invent sample rate/channels and mis-time captions).
  let wav: WavHeaderAudit | null = null;
  if (run.audioWavBase64) {
    const bytes = wavHeaderBytesFromBase64(run.audioWavBase64);
    if (bytes) {
      wav = auditWavHeader(bytes);
      hard.push(...wav.blocks.map((b) => `Voice WAV header integrity: ${b}`));
      warnings.push(...wav.warnings.map((w) => `Voice WAV header integrity: ${w}`));
    } else {
      warnings.push('Voice WAV header unmeasured: voice payload could not be header-decoded within the audit cap — not a pass.');
    }
  }

  // 7. Strict export QA over the last render, when one exists.
  // No render yet = unmeasured warn; corrupt measurements and
  // 0-byte renders are hard, true-peak/dimension failures block
  // agency and warn personal.
  let exportQa: StrictExportQa | null = null;
  if (opts.skipExportQa) {
    warnings.push('Strict export QA deferred: measured on the rendered file after encoding, not on the previous export.');
  } else if (run.lastExport && scenes.length) {
    const preset = exportPreset(run.lastExport.presetId);
    if (!preset) {
      // Batch 68: unknown stored preset refuses — QA fails closed
      // instead of measuring against a silently defaulted frame.
      hard.push('Strict export QA (dimensions): unknown export preset (value withheld) — frame size unmeasured, not a pass.');
    }
    exportQa = strictExportQa({
      presetWidth: preset?.width ?? Number.NaN,
      presetHeight: preset?.height ?? Number.NaN,
      measuredWidth: run.lastExport.width,
      measuredHeight: run.lastExport.height,
      measuredDurationSec: run.lastExport.durationSec,
      sceneTotalSec: totalSec ?? Number.NaN,
      sceneCount: scenes.length,
      measuredLufs: run.lastExport.measuredLufs,
      measuredTruePeakDb: run.lastExport.measuredTruePeakDb ?? null,
      hasAudio: run.lastExport.hasAudio,
      sizeBytes: run.lastExport.sizeBytes,
    });
    for (const check of exportQa.checks) {
      if (check.status === 'fail') {
        const msg = `Strict export QA (${check.id}): ${check.measuredValue}`;
        if (/corrupt|0-byte/.test(check.measuredValue)) hard.push(msg);
        else agencyOnly.push(msg);
      } else if (check.status === 'warn' || check.status === 'not_measured') {
        warnings.push(`Strict export QA (${check.id}): ${check.measuredValue}`);
      }
    }
  } else if (scenes.length) {
    warnings.push('Strict export QA unmeasured: no server render recorded for this run yet — dimensions/loudness/size not measured, not a pass.');
  }

  const blockedReasons = mode === 'agency' ? [...hard, ...agencyOnly] : [...hard];
  const personalWarnings = mode === 'personal'
    ? agencyOnly.map((b) => `Personal mode warning (agency would block): ${b}`)
    : [];
  const allWarnings = [...warnings, ...personalWarnings];
  return {
    mode,
    blockedReasons,
    hardBlockedReasons: hard,
    warnings: allWarnings,
    timeline, licence, ffmpeg, beatSound, visual, wav, exportQa,
    disclosure:
      `Batch-28 audit gate (${mode}): ${blockedReasons.length ? `BLOCKED — ${blockedReasons.join(' ')}` : 'no block'}` +
      `${allWarnings.length ? ` Warnings: ${allWarnings.join(' ')}` : ''} ${APPROVAL_GATE_NOTE}`,
    approvalRequired: true,
    autoPublish: false,
  };
}

/** Single block reason for canApproveReel (agency semantics). */
export function batch29ApprovalBlockReason(run: Batch29RunShape): string | null {
  if (!run.scenes?.length) return null;
  const gate = batch29GateForRun(run, { mode: 'agency' });
  return gate.blockedReasons.length
    ? `Batch-28 audit gate failed: ${gate.blockedReasons.join(' ')}`
    : null;
}

/** Hard-block check for the server decision (personal never overrides). */
export function batch29HardBlockReason(run: Batch29RunShape): string | null {
  if (!run.scenes?.length) return null;
  const gate = batch29GateForRun(run, { mode: 'personal' });
  return gate.hardBlockedReasons.length
    ? `Batch-28 audit hard block: ${gate.hardBlockedReasons.join(' ')}`
    : null;
}

/**
 * Post-render strict export QA as manifest qaChecks (sealed with the
 * export; manifestGate's exportQaGate blocks agency on fail).
 * Unmeasured stays not_measured, never estimated into a pass.
 */
export function strictExportQaChecks(input: Parameters<typeof strictExportQa>[0]): {
  qa: StrictExportQa;
  checks: Array<{ id: string; label: string; status: 'pass' | 'warn' | 'fail' | 'not_measured'; measuredValue: string }>;
} {
  const qa = strictExportQa(input);
  const labels: Record<string, string> = {
    dimensions: 'Strict frame size',
    duration: 'Strict duration',
    loudness: 'Strict loudness / true peak',
    size: 'Strict file size',
  };
  return {
    qa,
    checks: qa.checks.map((c) => ({
      id: `strict-${c.id}`,
      label: labels[c.id] ?? `Strict ${c.id}`,
      status: c.status,
      measuredValue: c.measuredValue,
    })),
  };
}
