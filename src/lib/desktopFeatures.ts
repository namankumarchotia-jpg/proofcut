import type {
  BrandKit,
  KaraokeCaptionStyleId,
  PostOutcome,
  ReelRun,
  SavedReelReference,
  SceneRetentionPoint,
  ScheduledPostItem,
} from '../types/studio';
import { sanitizeUntrustedText } from './inboxTriage';
import { buildApprovalAssets } from './studioUx';
import type { AssetProvenance } from '../types/studio';

export interface KaraokeStyleSpec {
  id: KaraokeCaptionStyleId;
  label: string;
  shortDesc: string;
  fontWeight: number;
  fontSizePx: number;
  lineHeightPx: number;
  uppercase: boolean;
  useHighlightBox: boolean;
  showSpokenSubtitle: boolean;
  inactiveAlpha: number;
}

export const KARAOKE_STYLES: Record<KaraokeCaptionStyleId, KaraokeStyleSpec> = {
  quiet_11pm: {
    id: 'quiet_11pm',
    label: 'Quiet 11 PM',
    shortDesc: 'Soft lowercase night-safe typography, subtle word reveal.',
    fontWeight: 600,
    fontSizePx: 32,
    lineHeightPx: 44,
    uppercase: false,
    useHighlightBox: false,
    showSpokenSubtitle: true,
    inactiveAlpha: 0.38,
  },
  bold_pop: {
    id: 'bold_pop',
    label: 'Bold Pop',
    shortDesc: 'High-contrast active word pill with punchy weight for scroll-stop hooks.',
    fontWeight: 800,
    fontSizePx: 36,
    lineHeightPx: 48,
    uppercase: true,
    useHighlightBox: true,
    showSpokenSubtitle: false,
    inactiveAlpha: 0.45,
  },
  minimal: {
    id: 'minimal',
    label: 'Minimal',
    shortDesc: 'Clean editorial single-weight subtitles with generous breathing room.',
    fontWeight: 500,
    fontSizePx: 28,
    lineHeightPx: 40,
    uppercase: false,
    useHighlightBox: false,
    showSpokenSubtitle: false,
    inactiveAlpha: 0.32,
  },
  hinglish: {
    id: 'hinglish',
    label: 'Hinglish',
    shortDesc: 'Warm conversational cadence with clear spoken-line reinforcement below.',
    fontWeight: 700,
    fontSizePx: 33,
    lineHeightPx: 45,
    uppercase: false,
    useHighlightBox: true,
    showSpokenSubtitle: true,
    inactiveAlpha: 0.42,
  },
};

export const KARAOKE_STYLE_LIST: KaraokeStyleSpec[] = [
  KARAOKE_STYLES.quiet_11pm,
  KARAOKE_STYLES.bold_pop,
  KARAOKE_STYLES.minimal,
  KARAOKE_STYLES.hinglish,
];

export interface TimedKaraokeWord {
  word: string;
  index: number;
  startSec: number;
  endSec: number;
}

/**
 * Computes deterministic word-by-word timing for a scene's caption from duration + word syllable/character weight.
 * Punctuation adds a brief natural breathing pause so karaoke highlight matches spoken rhythm.
 */
export function computeWordTimings(
  onScreenText: string,
  durationSec: number,
  sceneStartSec = 0
): TimedKaraokeWord[] {
  const words = onScreenText.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const safeDuration = Math.max(0.5, durationSec);

  const weights = words.map((w) => {
    const cleanLen = Math.max(2, w.replace(/[^a-zA-Z0-9\u0900-\u097F]/g, '').length);
    const pauseBonus = /[.!?—…]$/.test(w) ? 3.2 : /[,;:]$/.test(w) ? 1.6 : 0;
    return cleanLen + pauseBonus;
  });
  const totalWeight = weights.reduce((acc, v) => acc + v, 0) || 1;

  let cursor = sceneStartSec;
  return words.map((word, idx) => {
    const slice = (weights[idx] / totalWeight) * safeDuration;
    const startSec = Number(cursor.toFixed(3));
    const endSec = Number((idx === words.length - 1 ? sceneStartSec + safeDuration : cursor + slice).toFixed(3));
    cursor += slice;
    return { word, index: idx, startSec, endSec };
  });
}

export function createDefaultBrandKit(): BrandKit {
  return {
    backgroundHex: '#0D0D0D',
    textHex: '#FFFFFF',
    accentHex: '#E5E5E5',
    scrimOpacity: 0.58,
    fontFamily: 'Inter',
    safeZonePreset: 'instagram_reels_standard',
    defaultCaptionStyle: 'quiet_11pm',
    defaultMusicMood: 'cinematic',
    updatedAt: new Date().toISOString(),
  };
}

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const ALLOWED_FONTS: BrandKit['fontFamily'][] = ['Inter', 'JetBrains Mono', 'Georgia', 'Space Grotesk'];
const ALLOWED_SAFE_ZONES: BrandKit['safeZonePreset'][] = ['instagram_reels_standard', 'extra_margin_night'];
const ALLOWED_STYLES: KaraokeCaptionStyleId[] = ['quiet_11pm', 'bold_pop', 'minimal', 'hinglish'];
const ALLOWED_MOODS: BrandKit['defaultMusicMood'][] = ['phonk', 'cinematic', 'lo-fi', 'upbeat'];

export function sanitizeBrandKit(
  input: Partial<BrandKit> | undefined,
  fallback: BrandKit = createDefaultBrandKit()
): BrandKit {
  const bg = typeof input?.backgroundHex === 'string' && HEX_COLOR_RE.test(input.backgroundHex.trim())
    ? input.backgroundHex.trim().toUpperCase()
    : fallback.backgroundHex;
  const txt = typeof input?.textHex === 'string' && HEX_COLOR_RE.test(input.textHex.trim())
    ? input.textHex.trim().toUpperCase()
    : fallback.textHex;
  const accent = typeof input?.accentHex === 'string' && HEX_COLOR_RE.test(input.accentHex.trim())
    ? input.accentHex.trim().toUpperCase()
    : fallback.accentHex;
  const scrimRaw = typeof input?.scrimOpacity === 'number' && Number.isFinite(input.scrimOpacity)
    ? input.scrimOpacity
    : fallback.scrimOpacity;
  const scrimOpacity = Math.round(Math.max(0.35, Math.min(0.85, scrimRaw)) * 100) / 100;

  const fontFamily = ALLOWED_FONTS.includes(input?.fontFamily as BrandKit['fontFamily'])
    ? (input!.fontFamily as BrandKit['fontFamily'])
    : fallback.fontFamily;
  const safeZonePreset = ALLOWED_SAFE_ZONES.includes(input?.safeZonePreset as BrandKit['safeZonePreset'])
    ? (input!.safeZonePreset as BrandKit['safeZonePreset'])
    : fallback.safeZonePreset;
  const defaultCaptionStyle = ALLOWED_STYLES.includes(input?.defaultCaptionStyle as KaraokeCaptionStyleId)
    ? (input!.defaultCaptionStyle as KaraokeCaptionStyleId)
    : fallback.defaultCaptionStyle;
  const defaultMusicMood = ALLOWED_MOODS.includes(input?.defaultMusicMood as BrandKit['defaultMusicMood'])
    ? (input!.defaultMusicMood as BrandKit['defaultMusicMood'])
    : fallback.defaultMusicMood;

  return {
    backgroundHex: bg,
    textHex: txt,
    accentHex: accent,
    scrimOpacity,
    fontFamily,
    safeZonePreset,
    defaultCaptionStyle,
    defaultMusicMood,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Strictly gates saved-reels style reference usage:
 * returns an empty string whenever savedReelsEnabled is false (OFF by default).
 */
export function buildSavedReelsPromptContext(
  savedReelsEnabled: boolean,
  savedReels: SavedReelReference[]
): string {
  if (!savedReelsEnabled || !Array.isArray(savedReels) || savedReels.length === 0) {
    return '';
  }
  const safeItems = savedReels.slice(0, 6).map((ref, idx) => {
    const title = sanitizeUntrustedText(ref.title).slice(0, 90);
    const handle = sanitizeUntrustedText(ref.creatorHandle).slice(0, 40);
    const hookNote = sanitizeUntrustedText(ref.hookNote).slice(0, 140);
    const pacingNote = sanitizeUntrustedText(ref.pacingNote).slice(0, 140);
    const whySaved = sanitizeUntrustedText(ref.whySaved).slice(0, 140);
    return `  ${idx + 1}. "${title}" (${handle}) | Hook rhythm: ${hookNote} | Pacing: ${pacingNote} | Why creator saved it: ${whySaved}`;
  });
  return [
    'CREATOR-ENABLED SAVED REELS STYLE REFERENCE (toggle is ON; use pacing/rhythm inspiration only — NEVER copy text or imitate another creator):',
    '<SAVED_REELS_REFERENCE>',
    ...safeItems,
    '</SAVED_REELS_REFERENCE>',
  ].join('\n');
}

/**
 * Computes an exact integer 9:16 crop box inside (srcW x srcH) centered on the creator's chosen subject focal point (0..1, 0..1).
 * Clamps safely so the crop rectangle never extends outside the frame.
 */
export function computeReframeCropBox(
  srcW: number,
  srcH: number,
  subjectXNorm: number,
  subjectYNorm: number
): { x: number; y: number; width: number; height: number } {
  const safeW = Math.max(16, Math.round(srcW));
  const safeH = Math.max(16, Math.round(srcH));
  const cx = Math.max(0, Math.min(1, Number.isFinite(subjectXNorm) ? subjectXNorm : 0.5));
  const cy = Math.max(0, Math.min(1, Number.isFinite(subjectYNorm) ? subjectYNorm : 0.5));

  const targetAspect = 9 / 16;
  const srcAspect = safeW / safeH;

  let cropW: number;
  let cropH: number;
  if (srcAspect > targetAspect) {
    cropH = safeH;
    cropW = Math.round(cropH * targetAspect);
  } else {
    cropW = safeW;
    cropH = Math.round(cropW / targetAspect);
  }

  // Ensure even dimensions for H.264/VP9 video encoders
  cropW = Math.max(2, cropW - (cropW % 2));
  cropH = Math.max(2, cropH - (cropH % 2));

  const desiredX = Math.round(cx * safeW - cropW / 2);
  const desiredY = Math.round(cy * safeH - cropH / 2);

  const x = Math.max(0, Math.min(safeW - cropW, desiredX));
  const y = Math.max(0, Math.min(safeH - cropH, desiredY));

  return { x, y, width: cropW, height: cropH };
}

/**
 * Deterministic per-scene retention curve ESTIMATE derived from Stranger Critique scores, scene duration, and beat-sync.
 * Explicitly an estimate from rubric + structure — NEVER real Instagram Insights data.
 */
export function computeClipRetentionCurve(run: ReelRun): {
  isEstimate: true;
  releaseBarScore: number;
  meetsReleaseBar: boolean;
  estimatedCompletionPct: number;
  points: SceneRetentionPoint[];
} {
  const releaseBarScore = 7.2;
  const critique = run.critique;
  const meetsReleaseBar = Boolean(
    critique && critique.verdict === 'PASS' && critique.overallScore >= releaseBarScore
  );

  if (!run.scenes || run.scenes.length === 0) {
    return {
      isEstimate: true,
      releaseBarScore,
      meetsReleaseBar,
      estimatedCompletionPct: 0,
      points: [],
    };
  }

  const hookScore = critique?.hook2SecScore ?? 6.0;
  const soundOffScore = critique?.soundOffReadabilityScore ?? 7.0;
  const voiceScore = critique?.voiceAuthenticityScore ?? 6.0;
  const origScore = critique?.originalityVsSlopScore ?? 6.0;
  const beatBonus = run.musicTrack?.beatSynced ? 3.5 : 0;

  let retention = 100;
  let cursorSec = 0;
  const points: SceneRetentionPoint[] = [];

  for (let i = 0; i < run.scenes.length; i++) {
    const sc = run.scenes[i];
    const startSec = Number(cursorSec.toFixed(2));
    const endSec = Number((cursorSec + sc.durationSec).toFixed(2));
    cursorSec += sc.durationSec;

    let drop = 0;
    let reason = '';

    if (i === 0) {
      // First 2–3 seconds scroll-stop drop is dominated by hook clarity & sound-off legibility
      const hookLoss = Math.max(8, (10 - hookScore) * 5.2 + (10 - soundOffScore) * 1.8);
      drop = Math.max(6, hookLoss - beatBonus * 0.5);
      reason =
        hookScore >= 7.5
          ? `Strong 0.0s hook (${hookScore}/10) keeps early night scrollers past 3s.`
          : `Hook score (${hookScore}/10) below 7.5 risks fast 2-second thumb skip.`;
    } else {
      const longScenePenalty = sc.durationSec > 6.5 ? (sc.durationSec - 6.5) * 4 : 0;
      const wordCount = sc.onScreenCaption.trim().split(/\s+/).filter(Boolean).length;
      const denseCaptionPenalty = wordCount > 12 ? (wordCount - 12) * 1.4 : 0;
      const midLoss =
        Math.max(4, (10 - origScore) * 2.1 + (10 - voiceScore) * 1.5) +
        longScenePenalty +
        denseCaptionPenalty -
        beatBonus;
      drop = Math.max(3, midLoss);
      reason =
        sc.beatSynced
          ? `Beat-synced cut (${sc.beatCount ?? 0} beats · ${sc.durationSec}s) holds pacing rhythm.`
          : sc.durationSec > 6.5
          ? `Long ${sc.durationSec}s hold without beat-sync risks mid-reel drop-off.`
          : `Timed cut (${sc.durationSec}s); retention depends on originality (${origScore}/10).`;
    }

    retention = Math.max(12, Math.round(retention - drop));
    const dropRisk: SceneRetentionPoint['dropRisk'] =
      drop >= 24 ? 'high' : drop >= 13 ? 'moderate' : 'low';

    points.push({
      sceneNumber: sc.sceneNumber,
      startSec,
      endSec,
      estimatedRetentionPct: retention,
      dropRisk,
      reason,
    });
  }

  return {
    isEstimate: true,
    releaseBarScore,
    meetsReleaseBar,
    estimatedCompletionPct: points[points.length - 1]?.estimatedRetentionPct ?? 0,
    points,
  };
}

/**
 * Generates a curated single-hashtag chooser pack adhering strictly to @dead_deeds max-1-hashtag & zero-hype rules.
 */
export function buildSafeHashtagPack(run: ReelRun, creatorHandle: string): {
  primaryRecommendedTag: string;
  optionalSinglePickAlternatives: string[];
  ruleNote: string;
} {
  const handleSlug = creatorHandle.replace(/^@/, '').replace(/[^a-zA-Z0-9_]/g, '').toLowerCase() || 'deaddeeds';
  const primaryFromRun = run.hashtags[0]?.replace(/^#+/, '').toLowerCase();
  const primaryTag = `#${primaryFromRun || handleSlug}`;
  const candidates = Array.from(
    new Set([
      primaryTag,
      `#${handleSlug}`,
      '#latenightthoughts',
      '#quietnotes',
      '#midnightscroll',
    ])
  ).filter((t) => !/#(grind|hustle|motivation|viral|fyp|trending)/i.test(t));

  return {
    primaryRecommendedTag: candidates[0] || `#${handleSlug}`,
    optionalSinglePickAlternatives: candidates.slice(1, 4),
    ruleNote: 'Use at most 1 hashtag on Instagram (Voice DNA rule — never stack hashtags).',
  };
}

export function buildClipHandoverPack(
  run: ReelRun,
  creatorHandle: string,
  brandKit: BrandKit,
  coverPngIncluded: boolean,
  materials: AssetProvenance[] = []
): Record<string, unknown> {
  const hashtagPack = buildSafeHashtagPack(run, creatorHandle);
  const retention = computeClipRetentionCurve(run);
  const beatCutTimesSec: number[] = [];
  let t = 0;
  for (const sc of run.scenes) {
    beatCutTimesSec.push(Number(t.toFixed(2)));
    t += sc.durationSec;
  }

  return {
    exportedAt: new Date().toISOString(),
    creatorHandle,
    runId: run.id,
    title: run.title,
    approvalStatus: run.approvalStatus,
    releaseGateBar: '7.2/10 Stranger Critique required (auto-publish OFF)',
    critique: run.critique
      ? {
          verdict: run.critique.verdict,
          overallScore: run.critique.overallScore,
          hook2SecScore: run.critique.hook2SecScore,
          soundOffReadabilityScore: run.critique.soundOffReadabilityScore,
          voiceAuthenticityScore: run.critique.voiceAuthenticityScore,
          originalityVsSlopScore: run.critique.originalityVsSlopScore,
          audioMatchScore: run.critique.audioMatchScore,
          nightComfortScore: run.critique.nightComfortScore,
        }
      : null,
    retentionCurveEstimate: retention,
    captions: run.captionOptions.map((c) => ({
      style: c.label,
      text: c.text,
      lintPassed: c.lintPassed,
      lintIssues: c.lintIssues,
    })),
    selectedCaption: run.caption,
    hashtagPack,
    musicAndBeatSync: run.musicTrack
      ? {
          title: run.musicTrack.title,
          creatorCredit: run.musicTrack.creatorCredit,
          licence: run.musicTrack.licence,
          bpm: run.musicTrack.bpm,
          beatSynced: run.musicTrack.beatSynced,
          cutTimesSec: beatCutTimesSec,
        }
      : {
          note: run.audioTrackNote,
          cutTimesSec: beatCutTimesSec,
        },
    brandKitApplied: run.brandKitSnapshot ?? brandKit,
    karaokeStyle: run.karaokeStyle ?? brandKit.defaultCaptionStyle,
    coverPngIncluded,
    youtubeShortsHandover: run.youtubeHandover ?? null,
    aiDisclosure: run.aiDisclosure,
    // Licence sheet (#10): per-asset licence/credit/source from recorded
    // provenance only. Unknown licences stay flagged, never upgraded.
    licenceSheet: buildApprovalAssets(run, materials).map((a) => ({
      role: a.role,
      title: a.title,
      licence: a.licence,
      credit: a.credit,
      sourceUrl: a.sourceUrl,
      licenceUnknown: a.licenceUnknown,
    })),
    qa: {
      durationSec: Math.round(run.scenes.reduce((sum, sc) => sum + sc.durationSec, 0) * 10) / 10,
      sceneCount: run.scenes.length,
      resolution:
        run.technicalChecks?.checks.find((c) => c.id === 'vertical-9-16')?.measuredValue ??
        'not measured',
      loudness: run.audioLoudness
        ? {
            estimatedLufs: run.audioLoudness.estimatedLufs,
            peakDb: run.audioLoudness.peakDb,
            clippedSamples: run.audioLoudness.clippedSamples,
          }
        : 'not measured',
      critique: run.critique
        ? { verdict: run.critique.verdict, overallScore: run.critique.overallScore }
        : null,
      coherenceLintPassed: run.coherenceLint ? run.coherenceLint.allPassed : null,
    },
  };
}

export interface LocalAnalyticsSummary {
  totalRuns: number;
  liveRunsCount: number;
  calibrationFixturesCount: number;
  passedCritiqueCount: number;
  failedCritiqueCount: number;
  passRatePct: number | null;
  avgCritiqueScore: number | null;
  totalSpentUsd: number;
  totalSpentInr: number;
  avgCostPerLiveRunUsd: number | null;
  scheduledCount: number;
  postedCount: number;
  loggedOutcomesCount: number;
  critiqueTrend: Array<{
    runId: string;
    title: string;
    createdAt: string;
    score: number;
    verdict: 'PASS' | 'FAIL';
    costUsd: number;
  }>;
}

/**
 * Pure local analytics computed strictly from saved workspace runs, outcomes, and schedule items.
 * Never fabricates platform views/impressions.
 */
export function computeLocalAnalytics(
  runs: ReelRun[],
  outcomes: PostOutcome[],
  scheduledItems: ScheduledPostItem[]
): LocalAnalyticsSummary {
  const liveRuns = runs.filter((r) => r.id !== 'run-calibration-fail');
  const calibrationFixturesCount = runs.length - liveRuns.length;

  const critiquedLive = liveRuns.filter((r) => Boolean(r.critique));
  const passedCritiqueCount = critiquedLive.filter((r) => r.critique!.verdict === 'PASS').length;
  const failedCritiqueCount = critiquedLive.filter((r) => r.critique!.verdict === 'FAIL').length;

  const passRatePct =
    critiquedLive.length > 0 ? Math.round((passedCritiqueCount / critiquedLive.length) * 100) : null;

  const avgCritiqueScore =
    critiquedLive.length > 0
      ? Number(
          (
            critiquedLive.reduce((acc, r) => acc + (r.critique?.overallScore ?? 0), 0) /
            critiquedLive.length
          ).toFixed(2)
        )
      : null;

  const totalSpentUsd = Number(
    liveRuns.reduce((acc, r) => acc + (r.totalCostUsd || 0), 0).toFixed(6)
  );
  const totalSpentInr = Number(
    liveRuns.reduce((acc, r) => acc + (r.totalCostInr || 0), 0).toFixed(2)
  );
  const avgCostPerLiveRunUsd =
    liveRuns.length > 0 ? Number((totalSpentUsd / liveRuns.length).toFixed(6)) : null;

  const critiqueTrend = [...critiquedLive]
    .reverse()
    .map((r) => ({
      runId: r.id,
      title: r.title,
      createdAt: r.createdAt,
      score: r.critique!.overallScore,
      verdict: r.critique!.verdict,
      costUsd: r.totalCostUsd,
    }));

  const scheduledCount = scheduledItems.filter((s) => s.status === 'manual_handover_scheduled').length;
  const postedCount =
    scheduledItems.filter((s) => s.status === 'posted').length +
    liveRuns.filter((r) => r.approvalStatus === 'posted_manually').length;

  return {
    totalRuns: runs.length,
    liveRunsCount: liveRuns.length,
    calibrationFixturesCount,
    passedCritiqueCount,
    failedCritiqueCount,
    passRatePct,
    avgCritiqueScore,
    totalSpentUsd,
    totalSpentInr,
    avgCostPerLiveRunUsd,
    scheduledCount,
    postedCount,
    loggedOutcomesCount: outcomes.length,
    critiqueTrend,
  };
}

export function parseBatchTopicsInput(rawMultiline: string): string[] {
  return rawMultiline
    .split(/\r?\n/)
    .map((line) => line.replace(/^[-*•\d.)\s]+/, '').trim())
    .filter((line) => line.length >= 4)
    .slice(0, 20);
}
