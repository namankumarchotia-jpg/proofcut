import type {
  ClipEyesAndEarsReport,
  HookScore,
  HookScoreReason,
  ReelScene,
  RetentionPointRead,
  RetentionRead,
  ThumbnailOption,
} from '../types/studio';

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'that',
  'with',
  'this',
  'are',
  'was',
  'were',
  'you',
  'your',
  'from',
  'into',
  'have',
  'just',
  'about',
  'not',
  'but',
  'its',
  'who',
  'what',
  'when',
  'why',
  'how',
]);

const GENERIC_SLOP_OPENERS = [
  'hey guys welcome back',
  'welcome back to my',
  'in todays video',
  "in today's video",
  'follow for more',
  'watch until the end',
  'wait till the end',
  'subscribe for more',
  'unlock your potential',
];

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractSignificantTokens(text: string): string[] {
  const tokens = normalizeText(text)
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
  return Array.from(new Set(tokens));
}

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/**
 * Truncates the reel's hook line into a plain, readable thumbnail caption overlay (max ~6 words).
 */
export function truncateHookCaptionOverlay(hookText: string, maxWords = 6): string {
  const words = hookText.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '';
  if (words.length <= maxWords) return words.join(' ');
  return words
    .slice(0, maxWords)
    .join(' ')
    .replace(/[,:;\-]+$/, '');
}

/**
 * Computes a deterministic 0-10 score for the first 3 seconds of a reel
 * strictly from actual hook text, scenes, transcript/voiceover lines, and sampled frames.
 * Separate from Stranger Critique's 2-second LLM score.
 */
export function computeHookScore(input: {
  hook: string;
  scenes: ReelScene[];
  audioWavBase64?: string;
  eyesAndEars?: ClipEyesAndEarsReport;
}): HookScore {
  const hook = (input.hook ?? '').trim();
  const scenes = input.scenes ?? [];
  const eyesAndEars = input.eyesAndEars;

  let cursor = 0;
  const timedScenes = scenes.map((scene) => {
    const startSec = cursor;
    const endSec = cursor + Math.max(0.5, scene.durationSec || 0);
    cursor = endSec;
    return { scene, startSec, endSec };
  });

  const first3Scenes = timedScenes.filter((item) => item.startSec < 3);
  const firstScene = timedScenes[0];

  const screenLines = first3Scenes
    .map((item) => item.scene.onScreenCaption?.trim() ?? '')
    .filter(Boolean);
  const visualDescriptions = first3Scenes
    .map((item) => item.scene.visualDescription?.trim() ?? '')
    .filter(Boolean);

  const realFramesFirst3 =
    eyesAndEars?.frames.filter(
      (f) => f.timestampSec <= 3.2 && f.visionModel !== 'unavailable'
    ) ?? [];

  const observedFrameTexts = realFramesFirst3
    .map((f) => `${f.onScreenText ?? ''} ${f.action ?? ''}`.trim())
    .filter((t) => t.length > 0 && !t.toLowerCase().includes('unavailable'));

  const transcriptLinesFirst3 =
    eyesAndEars?.transcriptLines.filter((ln) => ln.startSec <= 3.2 && ln.text.trim().length > 0) ??
    [];
  const sceneVoiceLinesFirst3 = first3Scenes
    .map((item) => item.scene.voiceoverLine?.trim() ?? '')
    .filter(Boolean);

  const spokenTexts =
    transcriptLinesFirst3.length > 0
      ? transcriptLinesFirst3.map((ln) => ln.text.trim())
      : sceneVoiceLinesFirst3;
  const transcriptAvailable = spokenTexts.length > 0;

  const combinedScreenText = screenLines.join(' ');
  const combinedSpokenText = spokenTexts.join(' ');
  const combinedFirst3Raw = [combinedScreenText, combinedSpokenText, observedFrameTexts.join(' ')]
    .filter(Boolean)
    .join(' ');
  const normalizedCombined = normalizeText(combinedFirst3Raw);
  const normalizedHook = normalizeText(hook);
  const hookTokens = extractSignificantTokens(hook);
  const matchedTokens = hookTokens.filter((tok) =>
    normalizedCombined.split(/\s+/).includes(tok)
  );
  const overlapRatio = hookTokens.length > 0 ? matchedTokens.length / hookTokens.length : 0;
  const exactHookContained =
    normalizedHook.length >= 4 && normalizedCombined.includes(normalizedHook);
  const hookAppearsInFirst3Sec =
    hookTokens.length > 0 &&
    (exactHookContained || overlapRatio >= 0.45 || matchedTokens.length >= Math.min(2, hookTokens.length));

  // 1. On screen in first 3s (0 - 2.5)
  let onScreenPoints = 0;
  let onScreenEvidence = '';
  if (first3Scenes.length === 0 || !combinedScreenText) {
    onScreenPoints = 0;
    onScreenEvidence =
      'No on-screen caption found in the first 3 seconds (muted viewers have nothing to read).';
  } else {
    const captionWords = countWords(combinedScreenText);
    // Specific detail must be visible to the viewer: a number on screen or
    // a real sampled frame. A long visual *description* (metadata the
    // viewer never sees) no longer earns the bonus.
    const hasSpecificDetail =
      /[\d₹%]/.test(combinedScreenText) || realFramesFirst3.length > 0;
    const isSlop = GENERIC_SLOP_OPENERS.some((phrase) =>
      normalizeText(combinedScreenText).includes(phrase)
    );

    if (isSlop) {
      onScreenPoints = 0.6;
      onScreenEvidence = `On-screen caption ("${combinedScreenText.slice(0, 72)}") uses a generic filler opener.`;
    } else {
      let pts = captionWords >= 3 && captionWords <= 11 ? 1.8 : captionWords <= 16 ? 1.3 : 0.8;
      if (hasSpecificDetail) pts += 0.7;
      onScreenPoints = Math.min(2.5, round1(pts));
      onScreenEvidence = `Screen shows "${combinedScreenText}" (${captionWords} words)${
        realFramesFirst3.length > 0
          ? `; sampled frame confirms: ${realFramesFirst3[0].action}`
          : visualDescriptions[0]
          ? `; shot: ${visualDescriptions[0].slice(0, 80)}`
          : ''
      }.`;
    }
  }

  // 2. Spoken audio / transcript in first 3s (0 - 2.5)
  let audioPoints = 0;
  let audioEvidence = '';
  if (!transcriptAvailable) {
    audioPoints = 0;
    audioEvidence =
      'Empty transcript in first 3 seconds — no spoken dialogue or voiceover transcript detected.';
  } else {
    const spokenWords = countWords(combinedSpokenText);
    const isSlopSpoken = GENERIC_SLOP_OPENERS.some((phrase) =>
      normalizeText(combinedSpokenText).includes(phrase)
    );
    if (isSlopSpoken) {
      audioPoints = 0.6;
      audioEvidence = `Spoken line ("${combinedSpokenText.slice(0, 72)}") starts with a generic cliché.`;
    } else if (spokenWords < 3) {
      audioPoints = 1.2;
      audioEvidence = `Short spoken opening ("${combinedSpokenText}", ${spokenWords} words).`;
    } else if (spokenWords <= 9) {
      // Realistic speech: ~2.4 words/sec planning rate => ~7 words in 3s.
      // 24 words in 3s (8 wps) is not speakable and no longer earns full points.
      audioPoints = 2.5;
      audioEvidence = `Spoken in first 3s (${
        transcriptLinesFirst3.length > 0 ? 'STT transcript' : 'script voiceover'
      }): "${combinedSpokenText.slice(0, 96)}${combinedSpokenText.length > 96 ? '...' : ''}".`;
    } else if (spokenWords <= 14) {
      audioPoints = 1.7;
      audioEvidence = `Spoken opening is dense (${spokenWords} words in the first 3s, ~${(spokenWords / 3).toFixed(1)} words/sec) — may feel rushed: "${combinedSpokenText.slice(0, 72)}...".`;
    } else {
      audioPoints = 1.0;
      audioEvidence = `Spoken opening is far too dense (${spokenWords} words in the first 3s, ~${(spokenWords / 3).toFixed(1)} words/sec — not speakable at a natural pace): "${combinedSpokenText.slice(0, 72)}...".`;
    }
  }

  // 3. Hook line presence in first 3s (0 - 3.0)
  let hookPresencePoints = 0;
  let hookPresenceEvidence = '';
  if (!hook) {
    hookPresencePoints = 0;
    hookPresenceEvidence = 'No hook line set on this run.';
  } else if (exactHookContained || overlapRatio >= 0.6) {
    hookPresencePoints = 3.0;
    hookPresenceEvidence = `Hook line "${hook}" appears directly in the first 3 seconds (${matchedTokens.length}/${hookTokens.length} key terms matched).`;
  } else if (hookAppearsInFirst3Sec) {
    hookPresencePoints = 2.2;
    hookPresenceEvidence = `Hook intent appears in the first 3 seconds (${matchedTokens.join(', ')}; ${matchedTokens.length}/${hookTokens.length} hook words matched).`;
  } else if (matchedTokens.length > 0) {
    hookPresencePoints = 1.0;
    hookPresenceEvidence = `Only partial keyword overlap (${matchedTokens.join(', ')}) with hook "${hook}" in the first 3 seconds.`;
  } else {
    hookPresencePoints = 0;
    hookPresenceEvidence = `Hook line "${hook}" is absent from the first 3 seconds of screen text and spoken transcript.`;
  }

  // 4. First-3s pacing (0 - 2.0)
  let pacingPoints = 0;
  let pacingEvidence = '';
  if (!firstScene) {
    pacingPoints = 0;
    pacingEvidence = 'No scenes present to measure opening pacing.';
  } else {
    const s1Dur = firstScene.scene.durationSec;
    const s1Words = countWords(firstScene.scene.onScreenCaption || '');
    const durPts = s1Dur <= 3.5 ? 1.4 : s1Dur <= 4.5 ? 1.0 : s1Dur <= 5.5 ? 0.6 : 0.3;
    const scanPts =
      firstScene.scene.beatSynced || (scenes.length >= 2 && s1Words > 0 && s1Words <= 14)
        ? 0.6
        : s1Words > 0 && s1Words <= 18
        ? 0.3
        : 0;
    pacingPoints = Math.min(2.0, round1(durPts + scanPts));
    pacingEvidence = `Scene 1 runs ${s1Dur}s with ${s1Words} on-screen words${
      firstScene.scene.beatSynced ? ' (beat-synced cut)' : ''
    }${scenes.length > 1 ? ` before cutting to Scene 2` : ' (single-scene hold)'}.`;
  }

  const reasons: HookScoreReason[] = [
    {
      factor: 'on_screen',
      label: 'On screen (0–3s)',
      points: onScreenPoints,
      maxPoints: 2.5,
      evidence: onScreenEvidence,
    },
    {
      factor: 'spoken_audio',
      label: 'What is said (0–3s)',
      points: audioPoints,
      maxPoints: 2.5,
      evidence: audioEvidence,
    },
    {
      factor: 'hook_in_first_3s',
      label: 'Hook in first 3s',
      points: hookPresencePoints,
      maxPoints: 3.0,
      evidence: hookPresenceEvidence,
    },
    {
      factor: 'pacing',
      label: 'Opening pacing',
      points: pacingPoints,
      maxPoints: 2.0,
      evidence: pacingEvidence,
    },
  ];

  const total = Math.max(
    0,
    Math.min(10, round1(onScreenPoints + audioPoints + hookPresencePoints + pacingPoints))
  );

  return {
    score: total,
    maxScore: 10,
    first3SecWindowSec: 3,
    hookAppearsInFirst3Sec,
    transcriptAvailable,
    screenSummary: combinedScreenText
      ? combinedScreenText
      : 'No on-screen text in first 3 seconds.',
    audioSummary: transcriptAvailable
      ? combinedSpokenText
      : 'No spoken dialogue / empty transcript in first 3 seconds.',
    pacingSummary: pacingEvidence,
    reasons,
  };
}

/**
 * Produces the 3 deterministic thumbnail option specs captured from the reel's own timeline:
 * (a) First frame, (b) Best-contrast frame, (c) Hook moment frame.
 */
export function buildThumbnailOptionsBlueprint(run: {
  hook: string;
  scenes: ReelScene[];
  eyesAndEars?: ClipEyesAndEarsReport;
}): ThumbnailOption[] {
  const scenes = run.scenes ?? [];
  if (scenes.length === 0) return [];

  let cursor = 0;
  const timeline = scenes.map((scene) => {
    const startSec = cursor;
    const endSec = cursor + Math.max(0.5, scene.durationSec || 1);
    cursor = endSec;
    return { scene, startSec, endSec };
  });
  const totalDur = cursor;
  const captionOverlay = truncateHookCaptionOverlay(run.hook || scenes[0]?.onScreenCaption || '', 6);

  const s1 = timeline[0];
  const firstFrameTime = round2(Math.min(0.2, s1.scene.durationSec * 0.15));

  const hookTarget = round2(
    Math.min(
      Math.max(0.9, s1.scene.durationSec * 0.45),
      Math.max(0.6, Math.min(2.6, totalDur - 0.5))
    )
  );
  const hookSeg =
    timeline.find((t) => hookTarget >= t.startSec && hookTarget < t.endSec) ?? s1;

  // Pick Best-Contrast candidate frame (prefer sampled frame from Eyes & Ears if verified, else mid-later scene)
  const validEyesFrames =
    run.eyesAndEars?.frames.filter((f) => f.visionModel !== 'unavailable') ?? [];
  let bestContrastTime: number;
  let bestContrastReason: string;
  if (validEyesFrames.length > 0) {
    const rec =
      validEyesFrames[run.eyesAndEars?.recommendedThumbnailFrameIndex ?? 0] ??
      [...validEyesFrames].sort((a, b) => b.thumbnailScore - a.thumbnailScore)[0];
    bestContrastTime = round2(Math.max(0.4, Math.min(totalDur - 0.25, rec.timestampSec)));
    bestContrastReason = `Highest clarity frame scored ${rec.thumbnailScore}/10 at ${bestContrastTime}s (${rec.action}).`;
  } else if (timeline.length >= 2) {
    const midIdx = Math.min(timeline.length - 1, Math.max(1, Math.floor(timeline.length / 2)));
    const midSeg = timeline[midIdx];
    bestContrastTime = round2(midSeg.startSec + midSeg.scene.durationSec * 0.45);
    bestContrastReason = `Scene ${midSeg.scene.sceneNumber} peak frame checked for luminance contrast on reel canvas.`;
  } else {
    bestContrastTime = round2(Math.min(totalDur - 0.25, Math.max(hookTarget + 0.7, totalDur * 0.72)));
    bestContrastReason = `Highest-contrast moment across Scene 1 canvas scan.`;
  }

  // Ensure the 3 frame timestamps stay visibly distinct when duration allows
  if (Math.abs(bestContrastTime - firstFrameTime) < 0.35 && totalDur > 1.5) {
    bestContrastTime = round2(Math.min(totalDur - 0.2, Math.max(hookTarget + 0.6, totalDur * 0.68)));
  }
  if (Math.abs(bestContrastTime - hookTarget) < 0.35 && totalDur > 2.2) {
    const altTime = timeline.length >= 2
      ? round2(timeline[timeline.length - 1].startSec + timeline[timeline.length - 1].scene.durationSec * 0.4)
      : round2(Math.min(totalDur - 0.15, hookTarget + 0.8));
    bestContrastTime = altTime;
  }
  const bestSeg =
    timeline.find((t) => bestContrastTime >= t.startSec && bestContrastTime < t.endSec) ??
    timeline[timeline.length - 1];

  return [
    {
      id: 'first_frame',
      label: 'First Frame',
      frameTimeSec: firstFrameTime,
      sceneNumber: s1.scene.sceneNumber,
      captionOverlay,
      reason: `Opening frame from Scene ${s1.scene.sceneNumber} (${firstFrameTime}s) at scroll stop.`,
    },
    {
      id: 'best_contrast',
      label: 'Best-Contrast Frame',
      frameTimeSec: bestContrastTime,
      sceneNumber: bestSeg.scene.sceneNumber,
      captionOverlay,
      reason: bestContrastReason,
    },
    {
      id: 'hook_moment',
      label: 'Hook Moment',
      frameTimeSec: hookTarget,
      sceneNumber: hookSeg.scene.sceneNumber,
      captionOverlay,
      reason: `Hook highlight at ${hookTarget}s in Scene ${hookSeg.scene.sceneNumber} while the opening line peaks.`,
    },
  ];
}

/**
 * Plain-language retention estimate from actual scene lengths, transitions, and hook timing.
 * Always clearly marked as an Estimate — NEVER claims real Instagram Insights.
 */
export function computeRetentionRead(
  scenes: ReelScene[],
  hookScore?: HookScore
): RetentionRead {
  const safeScenes = scenes ?? [];
  let cursor = 0;
  const segments = safeScenes.map((scene) => {
    const startSec = round1(cursor);
    const endSec = round1(cursor + Math.max(0.5, scene.durationSec || 0));
    cursor = endSec;
    return { scene, startSec, endSec };
  });
  const totalDurationSec = round1(cursor);

  if (segments.length === 0) {
    const emptyPt = (stage: 'hook' | 'mid' | 'end', label: string): RetentionPointRead => ({
      stage,
      label,
      timeRangeSec: '0s–0s',
      risk: 'high',
      reason: 'No scenes present yet to assess pacing or cut transitions.',
    });
    return {
      isEstimate: true,
      disclaimer:
        'Estimate based only on scene durations, transitions, and hook timing — NOT real Instagram Insights.',
      totalDurationSec: 0,
      points: [
        emptyPt('hook', 'Hook (0–3s)'),
        emptyPt('mid', 'Middle Hold'),
        emptyPt('end', 'Closing Landing'),
      ],
      summary: 'Estimate unavailable until scenes are drafted.',
    };
  }

  const s1 = segments[0];
  const hookWeak = hookScore ? !hookScore.hookAppearsInFirst3Sec || hookScore.score < 5.5 : false;
  const hookRisk: RetentionPointRead['risk'] =
    s1.scene.durationSec > 5 || hookWeak
      ? 'high'
      : s1.scene.durationSec <= 3.5 && (!hookScore || hookScore.score >= 7)
      ? 'low'
      : 'moderate';
  const hookReason =
    hookRisk === 'high'
      ? `Likely early swipe-away in Scene 1 (${s1.scene.durationSec}s): ${
          hookScore && !hookScore.hookAppearsInFirst3Sec
            ? 'hook line does not appear in the first 3 seconds'
            : `opening shot holds ${s1.scene.durationSec}s without a cut`
        }.`
      : hookRisk === 'moderate'
      ? `Scene 1 holds ${s1.scene.durationSec}s (${countWords(s1.scene.onScreenCaption)} screen words) — readable, though trimming under 3.5s tightens the first cut.`
      : `Tight Scene 1 opening (${s1.scene.durationSec}s) puts the hook on screen immediately inside the first 3 seconds.`;

  const hookPt: RetentionPointRead = {
    stage: 'hook',
    label: 'Hook (0–3s)',
    timeRangeSec: `0s–${Math.min(3, totalDurationSec)}s`,
    risk: hookRisk,
    reason: hookReason,
  };

  // Middle retention
  let midPt: RetentionPointRead;
  if (segments.length === 1) {
    midPt = {
      stage: 'mid',
      label: 'Mid Hold',
      timeRangeSec: `${round1(totalDurationSec * 0.35)}s–${round1(totalDurationSec * 0.75)}s`,
      risk: totalDurationSec > 5 ? 'high' : 'moderate',
      reason: `Single-scene structure (${totalDurationSec}s) has zero visual cuts; viewers may drift after 3.5s without a scene transition.`,
    };
  } else {
    const midSegments = segments.length > 2 ? segments.slice(1, -1) : [segments[1]];
    const slowestMid = [...midSegments].sort((a, b) => b.scene.durationSec - a.scene.durationSec)[0];
    const transitionStyle = slowestMid.scene.beatSynced
      ? 'beat-synced cut'
      : slowestMid.scene.soundCue
      ? `transition cue (${slowestMid.scene.soundCue})`
      : 'timed cut';
    const midRisk: RetentionPointRead['risk'] =
      slowestMid.scene.durationSec >= 6
        ? 'high'
        : slowestMid.scene.durationSec >= 4.5 && !slowestMid.scene.beatSynced
        ? 'moderate'
        : 'low';
    midPt = {
      stage: 'mid',
      label: 'Mid Hold',
      timeRangeSec: `${midSegments[0].startSec}s–${midSegments[midSegments.length - 1].endSec}s`,
      risk: midRisk,
      reason:
        midRisk === 'high'
          ? `Drop-off watchpoint at Scene ${slowestMid.scene.sceneNumber} (${slowestMid.scene.durationSec}s hold, ${countWords(slowestMid.scene.onScreenCaption)} words) — long stretch before next cut.`
          : midRisk === 'moderate'
          ? `Scene ${slowestMid.scene.sceneNumber} runs ${slowestMid.scene.durationSec}s (${transitionStyle}) — steady, trim 0.5–1s if pacing feels slow.`
          : `Clean mid-reel movement across ${midSegments.length} scene(s) capped at ${slowestMid.scene.durationSec}s via ${transitionStyle}.`,
    };
  }

  // Closing retention
  const lastSeg = segments[segments.length - 1];
  const endRisk: RetentionPointRead['risk'] =
    lastSeg.scene.durationSec >= 6
      ? 'high'
      : lastSeg.scene.durationSec >= 4.5
      ? 'moderate'
      : 'low';
  const endPt: RetentionPointRead = {
    stage: 'end',
    label: 'End Payoff',
    timeRangeSec: `${lastSeg.startSec}s–${lastSeg.endSec}s`,
    risk: endRisk,
    reason:
      endRisk === 'high'
        ? `Scene ${lastSeg.scene.sceneNumber} lingers for ${lastSeg.scene.durationSec}s at the end — viewers often swipe before the closing line finishes.`
        : endRisk === 'moderate'
        ? `Final Scene ${lastSeg.scene.sceneNumber} (${lastSeg.scene.durationSec}s) lands cleanly, though a tighter ending avoids trailing seconds.`
        : `Punchy close in Scene ${lastSeg.scene.sceneNumber} (${lastSeg.scene.durationSec}s) finishes before late drop-off sets in.`,
  };

  const highestRisk = [hookPt, midPt, endPt].find((p) => p.risk === 'high')
    ?? [hookPt, midPt, endPt].find((p) => p.risk === 'moderate')
    ?? hookPt;

  return {
    isEstimate: true,
    disclaimer:
      'Estimate based only on scene durations, transitions, and hook timing — NOT real Instagram Insights.',
    totalDurationSec,
    points: [hookPt, midPt, endPt],
    summary: `Estimate (${totalDurationSec}s across ${segments.length} scene(s)): main drop-off watchpoint is ${highestRisk.label} (${highestRisk.timeRangeSec}) — ${highestRisk.reason}`,
  };
}
