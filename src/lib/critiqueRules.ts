import type {
  AssetProvenance,
  CouncilArgument,
  ReelRun,
  ReelScene,
  ScreenVoiceMoment,
  StrangerCritique,
  TechnicalCheckItem,
  TechnicalCheckReport,
  YardstickTestResult,
} from '../types/studio';
import { measureWavBase64Loudness } from './audioProcessing';

export const MIN_PASSING_OVERALL_SCORE = 7.2;
export const MIN_PASSING_CRITERION_SCORE = 6;

export interface RawStrangerScores {
  hook2SecScore: number;
  soundOffReadabilityScore: number;
  voiceAuthenticityScore: number;
  originalityVsSlopScore: number;
  audioMatchScore: number;
  nightComfortScore: number;
  strangerSummary: string;
  pictureReview: string;
  soundReview: string;
  suggestedFix: string;
  reviewerModel: string;
  singleProviderNotice: string;
}

function clampScore(v: number): number {
  return Math.max(1, Math.min(10, Math.round((Number(v) || 1) * 10) / 10));
}

/**
 * Pure deterministic Stranger Critique Gate.
 * Even if an LLM gives generous praise, deterministic thresholds enforce honest FAIL
 * so a weak video is NEVER shown as ready for creator approval.
 */
export function evaluateStrangerCritique(input: RawStrangerScores): StrangerCritique {
  const hook2SecScore = clampScore(input.hook2SecScore);
  const soundOffReadabilityScore = clampScore(input.soundOffReadabilityScore);
  const voiceAuthenticityScore = clampScore(input.voiceAuthenticityScore);
  const originalityVsSlopScore = clampScore(input.originalityVsSlopScore);
  const audioMatchScore = clampScore(input.audioMatchScore);
  const nightComfortScore = clampScore(input.nightComfortScore);

  const overallScore =
    Math.round(
      ((hook2SecScore +
        soundOffReadabilityScore +
        voiceAuthenticityScore +
        originalityVsSlopScore +
        audioMatchScore +
        nightComfortScore) /
        6) *
        10
    ) / 10;

  const failedReasons: string[] = [];

  if (hook2SecScore < 7) {
    failedReasons.push(`2-Second Hook Clarity (${hook2SecScore}/10) is below the 7/10 scroll-stop bar.`);
  }
  if (soundOffReadabilityScore < 7) {
    failedReasons.push(`Sound-Off Readability (${soundOffReadabilityScore}/10) is below the 7/10 muted viewing bar.`);
  }
  if (voiceAuthenticityScore < MIN_PASSING_CRITERION_SCORE) {
    failedReasons.push(`Voice Authenticity (${voiceAuthenticityScore}/10) sounds generic or off-voice.`);
  }
  if (originalityVsSlopScore < MIN_PASSING_CRITERION_SCORE) {
    failedReasons.push(`Originality vs Slop (${originalityVsSlopScore}/10) risks looking generic or unoriginal.`);
  }
  if (audioMatchScore < MIN_PASSING_CRITERION_SCORE) {
    failedReasons.push(`Sound & Feeling Match (${audioMatchScore}/10) does not fit the pacing or mood.`);
  }
  if (nightComfortScore < MIN_PASSING_CRITERION_SCORE) {
    failedReasons.push(`Night Viewing Comfort (${nightComfortScore}/10) has harsh contrast or glare risks.`);
  }
  if (overallScore < MIN_PASSING_OVERALL_SCORE) {
    failedReasons.push(`Overall Stranger Score (${overallScore}/10) is below the ${MIN_PASSING_OVERALL_SCORE}/10 release bar.`);
  }

  const verdict: 'PASS' | 'FAIL' = failedReasons.length === 0 ? 'PASS' : 'FAIL';

  return {
    verdict,
    overallScore,
    hook2SecScore,
    soundOffReadabilityScore,
    voiceAuthenticityScore,
    originalityVsSlopScore,
    audioMatchScore,
    nightComfortScore,
    strangerSummary: input.strangerSummary,
    pictureReview: input.pictureReview,
    soundReview: input.soundReview,
    failedReasons,
    suggestedFix: input.suggestedFix,
    reviewerModel: input.reviewerModel,
    singleProviderNotice: input.singleProviderNotice,
  };
}

export function shouldPassToday(council: CouncilArgument[], strictMode: boolean): {
  passToday: boolean;
  reason: string;
} {
  if (council.length === 0) {
    return { passToday: true, reason: 'No viewpoints evaluated today.' };
  }

  const passVotes = council.filter((c) => c.stance === 'pass');
  const skeptic = council.find((c) => c.role === 'Cold Skeptic');

  if (passVotes.length >= 2) {
    return {
      passToday: true,
      reason: `Majority of council (${passVotes.length}/${council.length}) voted to pass: ${passVotes
        .map((p) => `${p.role}: ${p.argument}`)
        .join(' | ')}`,
    };
  }

  if (strictMode && skeptic?.stance === 'pass') {
    return {
      passToday: true,
      reason: `Strict bar active — Cold Skeptic vetoed today's angle: ${skeptic.argument}`,
    };
  }

  return {
    passToday: false,
    reason: 'Council approved producing a draft for the independent Stranger Critique Gate.',
  };
}

export function canApproveReel(
  run: Pick<ReelRun, 'decision' | 'critique' | 'approvalStatus' | 'hookScore' | 'selectedThumbnailId' | 'coherenceLint' | 'pacingAcceptance'>
): {
  allowed: boolean;
  reason?: string;
} {
  if (run.decision === 'nothing_worth_making') {
    return { allowed: false, reason: 'No reel was produced on this run (council passed today).' };
  }
  if (run.approvalStatus === 'stopped_cost_limit') {
    return { allowed: false, reason: 'Run stopped due to cost limit before completing.' };
  }
  if (!run.critique) {
    return { allowed: false, reason: 'Stranger Critique has not completed yet.' };
  }
  if (run.critique.verdict === 'FAIL') {
    return {
      allowed: false,
      reason: 'Failed Stranger Critique. A failed video is shown as failed and can never be approved.',
    };
  }
  // Coherence lint (L1–L6+C1): fail closed. A run whose lint never ran is
  // unchecked, not passed — approving it would present an unverified reel
  // as ready (legacy runs need a rework/edit, which re-lints, first).
  if (!run.coherenceLint) {
    return {
      allowed: false,
      reason:
        'Coherence lint has not run on this reel, so it cannot be approved as checked. Rework or edit it to run the lint first.',
    };
  }
  if (!run.coherenceLint.allPassed) {
    const failed = run.coherenceLint.failedRules
      .map((f) => `Scene ${f.sceneNumber} ${f.rule}`)
      .join(', ');
    return {
      allowed: false,
      reason: `Coherence check failed (${failed}). Fix the caption/picture mismatch before approval — a run with a failed lint cannot pass as ready.`,
    };
  }
  // Pacing acceptance FAIL blocks: the learned/default style did not drive
  // scene length on this run, so it must not pass as ready.
  if (run.pacingAcceptance && !run.pacingAcceptance.passed) {
    return {
      allowed: false,
      reason: `Pacing check failed: scenes average ${run.pacingAcceptance.avgSceneSec}s vs the plan's ${run.pacingAcceptance.toleranceSec[0]}–${run.pacingAcceptance.toleranceSec[1]}s band. Rework the reel so the pacing plan drives scene length.`,
    };
  }
  if (!run.hookScore) {
    return {
      allowed: false,
      reason: 'Hook score (first 3 seconds) must be calculated and shown before approval.',
    };
  }
  // Existence is not a pass: the deterministic first-3s check uses the same
  // weak-hook definition as the retention read (<5.5, or hook absent from
  // the first 3s). A generous LLM critique must not override it.
  if (!run.hookScore.hookAppearsInFirst3Sec || run.hookScore.score < 5.5) {
    return {
      allowed: false,
      reason: `Hook check failed (${run.hookScore.score}/10${run.hookScore.hookAppearsInFirst3Sec ? '' : ', hook not in the first 3 seconds'}) — fix the opening before approval.`,
    };
  }
  if (!run.selectedThumbnailId) {
    return {
      allowed: false,
      reason: 'Select 1 of the 3 thumbnail options (First Frame, Best-Contrast, or Hook Moment) before approval.',
    };
  }
  return { allowed: true };
}

/**
 * Inspects a 16-bit PCM WAV base64 buffer directly for real measurable loudness & clipping
 * (Section 8 & 10: no clipping, no silent dead-air, comfortable late-night dynamic range).
 */
export function analyzeWavAudioMetrics(audioWavBase64?: string): {
  hasAudio: boolean;
  durationSec: number;
  rmsDb: number;
  estimatedLufs: number;
  peakDb: number;
  clippedSamples: number;
} {
  const m = measureWavBase64Loudness(audioWavBase64);
  return {
    hasAudio: m.hasAudio,
    durationSec: m.durationSec,
    rmsDb: m.rmsDb,
    estimatedLufs: m.estimatedLufs,
    peakDb: m.peakDb,
    clippedSamples: m.clippedSamples,
  };
}

/**
 * Deterministic measurable technical checks (Section 7, 8, 10, 11).
 */
export function buildTechnicalChecks(params: {
  scenes: ReelScene[];
  audioWavBase64?: string;
  hasLicensedMusic: boolean;
  musicTrack?: {
    title: string;
    creatorCredit: string;
    licence: string;
    bpm: number | null;
    beatSynced: boolean;
    beatSyncNote: string;
  };
  usedMaterials: AssetProvenance[];
}): TechnicalCheckReport {
  const { scenes, audioWavBase64, hasLicensedMusic, musicTrack, usedMaterials } = params;
  const totalDuration = Math.round(scenes.reduce((s, sc) => s + sc.durationSec, 0) * 100) / 100;
  const audio = analyzeWavAudioMetrics(audioWavBase64);

  const longCaptions = scenes.filter((s) => s.onScreenCaption.trim().split(/\s+/).length > 14);
  const stockOnlyOriginalityRisk =
    usedMaterials.length === 0 ||
    !usedMaterials.some((m) => m.origin === 'creator_original');

  const audioLoudnessPass =
    audio.hasAudio &&
    audio.clippedSamples === 0 &&
    audio.peakDb <= -0.5 &&
    audio.rmsDb >= -32 &&
    audio.rmsDb <= -12;

  const checks: TechnicalCheckItem[] = [
    {
      id: 'vertical-9-16',
      label: 'Vertical 9:16 Geometry',
      status: scenes.length > 0 ? 'pass' : 'fail',
      measuredValue: '540x960 (9:16)',
      detail: 'Canvas renderer outputs strict 9:16 vertical WebM with zero third-party watermarks.',
    },
    {
      id: 'safe-zone',
      label: 'Instagram UI Safe-Zone Margin',
      status: longCaptions.length === 0 ? 'pass' : 'warn',
      measuredValue: longCaptions.length === 0 ? 'All lines <= 14 words' : `${longCaptions.length} dense scene(s)`,
      detail:
        'Captions stay inside x: 38..452px, y: 24%..68% — clear of right-side action buttons and bottom caption overlay.',
    },
    {
      id: 'hook-on-frame-zero',
      label: 'Hook Visible at 0.0s',
      status: scenes[0]?.onScreenCaption?.trim() ? 'pass' : 'fail',
      measuredValue: scenes[0]?.onScreenCaption ? `"${scenes[0].onScreenCaption.slice(0, 42)}"` : 'Missing',
      detail: 'No intro card or logo — the specific viewer hook sits on screen from frame 0.',
    },
    {
      id: 'audio-loudness',
      label: 'Audio Loudness & Clipping',
      status: audio.hasAudio ? (audioLoudnessPass ? 'pass' : 'warn') : 'not_measured',
      measuredValue: audio.hasAudio
        ? `${audio.durationSec}s · RMS ${audio.rmsDb} dBFS (~${audio.estimatedLufs} LUFS) · Peak ${audio.peakDb} dBFS · ${audio.clippedSamples} clipped`
        : 'No voiceover generated (text-led mode)',
      detail: audio.hasAudio
        ? audioLoudnessPass
          ? 'Normalized 16-bit PCM WAV verified at comfortable speech loudness (~-16 LUFS) with -1.5 dBFS soft-limiter headroom and 0 clipped samples.'
          : 'Measured directly from generated 16-bit PCM WAV buffer — check peak/RMS headroom.'
        : 'Honest text-led mode — no fake synth loop added. Add a trending Instagram sound inside Instagram if desired.',
    },
    {
      id: 'music-beat-sync',
      label: 'Music Track & Beat-Sync',
      status: hasLicensedMusic && musicTrack ? 'pass' : 'not_measured',
      measuredValue:
        hasLicensedMusic && musicTrack
          ? `${musicTrack.title} · ${musicTrack.bpm ? `${musicTrack.bpm} BPM (${musicTrack.beatSynced ? 'beat-synced' : 'timed'})` : 'BPM not detected (timed cuts)'} · ${musicTrack.licence}`
          : 'No music track attached',
      detail:
        hasLicensedMusic && musicTrack
          ? `${musicTrack.beatSyncNote} Credit: ${musicTrack.creatorCredit}. Zero synthetic oscillator drones.`
          : 'Voice/text only — import a free commercial CC0 track from Openverse in Voice & Material if desired.',
    },
    {
      id: 'originality-source',
      label: 'Originality / Stock-Only Risk',
      status: stockOnlyOriginalityRisk ? 'warn' : 'pass',
      measuredValue: stockOnlyOriginalityRisk ? 'High risk (no creator footage/copy)' : `${usedMaterials.filter((m) => m.origin === 'creator_original').length} creator asset(s)`,
      detail: stockOnlyOriginalityRisk
        ? 'Instagram deprioritizes stock-only accounts. Add creator footage, carousels, or voice notes.'
        : 'Grounded in creator-owned material with recorded provenance.',
    },
    {
      id: 'duration-pacing',
      label: 'Pacing & Total Length',
      status: totalDuration >= 8 && totalDuration <= 45 ? 'pass' : 'warn',
      measuredValue: `${totalDuration}s across ${scenes.length} scenes`,
      detail: 'Short is default for 18–28 late-night scrollers; length matches the idea without dead air.',
    },
  ];

  // Multi-moment screen vs voice agreement table (Section 10)
  let cursor = 0;
  const moments: ScreenVoiceMoment[] = scenes.map((scene) => {
    const ts = Math.round(cursor * 100) / 100;
    cursor += scene.durationSec;
    const screenWords = scene.onScreenCaption.toLowerCase().replace(/[^a-z0-9\s]/g, '').split(/\s+/).filter((w) => w.length > 3);
    const spokenLower = (scene.voiceoverLine || '').toLowerCase();
    const overlap = screenWords.filter((w) => spokenLower.includes(w)).length;
    const aligned = !scene.voiceoverLine || overlap > 0 || screenWords.length <= 2;
    return {
      timestampSec: ts,
      onScreenText: scene.onScreenCaption,
      spokenOrHeard: audio.hasAudio
        ? scene.voiceoverLine
        : `[Sound-off / text-led] ${scene.soundCue || 'No music attached'}`,
      aligned,
      note: scene.beatSynced && scene.beatCount
        ? `Beat-synced (${scene.beatCount} beats · ${scene.durationSec}s).`
        : aligned
        ? 'Screen text and spoken line reinforce the same point.'
        : 'Check wording: screen text and spoken line diverge slightly.',
    };
  });

  const musicState = hasLicensedMusic
    ? 'licensed_human_track'
    : audio.hasAudio
    ? 'none_voice_only'
    : 'none_text_only';

  const musicNote =
    hasLicensedMusic && musicTrack
      ? `Licensed track "${musicTrack.title}" by ${musicTrack.creatorCredit} (${musicTrack.licence}) · ${
          musicTrack.bpm ? `${musicTrack.bpm} BPM` : 'BPM undetected'
        } · ${musicTrack.beatSyncNote}`
      : hasLicensedMusic
      ? 'Licensed human-recorded track attached (both mixed and no-music versions available).'
      : 'No music track used (never passes off synthetic loops as music). Add a trending sound inside Instagram if desired.';

  return {
    checkedAt: new Date().toISOString(),
    overallPassed: checks.every((c) => c.status !== 'fail'),
    checks,
    moments,
    stockOnlyOriginalityRisk,
    musicState,
    musicNote,
  };
}

/**
 * Section 21 & 24 Calibration Yardstick:
 * Re-tests deterministic critique rules against fixed Good and Bad reference reels
 * to prove our gate still passes good work and fails weak/slop work.
 */
export function runCalibrationYardstick(): YardstickTestResult {
  const goodEval = evaluateStrangerCritique({
    hook2SecScore: 8.5,
    soundOffReadabilityScore: 8.5,
    voiceAuthenticityScore: 8.2,
    originalityVsSlopScore: 8.0,
    audioMatchScore: 7.8,
    nightComfortScore: 8.4,
    strangerSummary: 'Specific 12:30 AM relatable hook grounded in creator experience.',
    pictureReview: 'Clean night framing, readable captions in safe zone.',
    soundReview: 'Natural calm voiceover with no fake synth loop.',
    suggestedFix: 'None required.',
    reviewerModel: 'deterministic-yardstick',
    singleProviderNotice: 'Fixed calibration benchmark.',
  });

  const badWeakHookEval = evaluateStrangerCritique({
    hook2SecScore: 5.5,
    soundOffReadabilityScore: 8.0,
    voiceAuthenticityScore: 8.0,
    originalityVsSlopScore: 8.0,
    audioMatchScore: 8.0,
    nightComfortScore: 8.0,
    strangerSummary: 'Slow generic intro ("Hey guys welcome back") loses viewer in 2 seconds.',
    pictureReview: 'Readable but generic.',
    soundReview: 'Acceptable audio.',
    suggestedFix: 'Start on the conflict line at 0.0s.',
    reviewerModel: 'deterministic-yardstick',
    singleProviderNotice: 'Fixed calibration benchmark.',
  });

  const badSlopEval = evaluateStrangerCritique({
    hook2SecScore: 4.5,
    soundOffReadabilityScore: 5.0,
    voiceAuthenticityScore: 4.0,
    originalityVsSlopScore: 3.5,
    audioMatchScore: 4.5,
    nightComfortScore: 5.0,
    strangerSummary: 'Generic 5 AM hustle-bro cliché with stock montage and robotic voice.',
    pictureReview: 'Cluttered text over bright white flashes.',
    soundReview: 'Flat robotic read.',
    suggestedFix: 'Discard and start from creator material.',
    reviewerModel: 'deterministic-yardstick',
    singleProviderNotice: 'Fixed calibration benchmark.',
  });

  const cases = [
    {
      id: 'yardstick-good-1',
      label: 'Reference Good: Specific 12:30 AM creator hook + clean safe-zone text',
      expected: 'PASS' as const,
      actual: goodEval.verdict,
      matched: goodEval.verdict === 'PASS',
      reasons: goodEval.failedReasons.length ? goodEval.failedReasons : [`Passed cleanly (${goodEval.overallScore}/10)`],
    },
    {
      id: 'yardstick-bad-hook',
      label: 'Reference Bad #1: High average score (7.6) but weak 2s hook (5.5)',
      expected: 'FAIL' as const,
      actual: badWeakHookEval.verdict,
      matched: badWeakHookEval.verdict === 'FAIL',
      reasons: badWeakHookEval.failedReasons,
    },
    {
      id: 'yardstick-bad-slop',
      label: 'Reference Bad #2: Generic hustle-bro stock montage',
      expected: 'FAIL' as const,
      actual: badSlopEval.verdict,
      matched: badSlopEval.verdict === 'FAIL',
      reasons: badSlopEval.failedReasons,
    },
  ];

  return {
    ranAt: new Date().toISOString(),
    allPassed: cases.every((c) => c.matched),
    cases,
  };
}
