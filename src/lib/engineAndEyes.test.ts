import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PORTABLE_MCP_SPECS,
  PORTABLE_SKILL_PATHS,
  buildEngineRegistrySnapshot,
  resolveEditEngineRoute,
} from './engineRegistry';
import {
  analyzeAudioSegmentsFromPcm16,
  computeTraceableClipScore,
  hasRealEyesAndEarsEvidence,
} from './eyesAndEars';

test('buildEngineRegistrySnapshot honestly marks desktop tools as Desktop only in AI Studio preview and CapCut as no-API handover', () => {
  const snap = buildEngineRegistrySnapshot({
    ffmpegVersion: 'ffmpeg version 4.4.2',
    ffprobeVersion: 'ffprobe version 4.4.2',
    python3Version: 'Python 3.10.12',
    edgeTtsAvailable: false,
    fasterWhisperAvailable: false,
    openCvYuNetAvailable: false,
    numpyAvailable: false,
    remotionAvailable: false,
    manimAvailable: false,
    hyperframesAvailable: false,
    zylcutMcpAvailable: false,
    chatcutDesktopAvailable: false,
    capcutDetected: false,
    davinciDetected: false,
    isAiStudioPreview: true,
  });

  const ffmpeg = snap.engines.find((e) => e.id === 'ffmpeg');
  const cardboard = snap.engines.find((e) => e.id === 'cardboard');
  const zylcut = snap.engines.find((e) => e.id === 'zylcut');
  const chatcut = snap.engines.find((e) => e.id === 'chatcut');
  const capcut = snap.engines.find((e) => e.id === 'capcut');
  const manim = snap.engines.find((e) => e.id === 'manim');

  assert.equal(ffmpeg?.status, 'Connected');
  assert.equal(cardboard?.status, 'Unavailable');
  assert.match(cardboard?.versionOrDetail ?? '', /Not connected — sign in at cardboard\.ai/);
  assert.equal(zylcut?.status, 'Desktop only — not available in AI Studio preview');
  assert.equal(chatcut?.status, 'Desktop only — not available in AI Studio preview');
  assert.match(chatcut?.versionOrDetail ?? '', /single-writer/i);
  assert.equal(capcut?.status, 'Desktop only — not available in AI Studio preview');
  assert.match(capcut?.versionOrDetail ?? '', /no official public API/i);
  assert.equal(manim?.status, 'Unavailable');

  // Verify all 6 script tools appear with honest statuses & built-in script step / FFmpeg fallbacks
  const descript = snap.engines.find((e) => e.id === 'descript');
  const googleDocs = snap.engines.find((e) => e.id === 'google_docs');
  const notion = snap.engines.find((e) => e.id === 'notion');
  const writerduet = snap.engines.find((e) => e.id === 'writerduet');
  const celtx = snap.engines.find((e) => e.id === 'celtx');
  const finalDraft = snap.engines.find((e) => e.id === 'final_draft');

  assert.equal(descript?.status, 'Not connected — sign in / add API key');
  assert.match(descript?.fallbackUsedWhenMissing ?? '', /script step/i);
  assert.equal(googleDocs?.status, 'Not connected — sign in with Google');
  assert.match(googleDocs?.fallbackUsedWhenMissing ?? '', /script step/i);
  assert.equal(notion?.status, 'Not connected — add Notion integration');
  assert.match(notion?.fallbackUsedWhenMissing ?? '', /script step/i);
  assert.equal(writerduet?.status, 'File import only');
  assert.equal(celtx?.status, 'File import only');
  assert.equal(finalDraft?.status, 'File import only');

  // Verify portable MCP transports and skill directories exist
  assert.ok(PORTABLE_MCP_SPECS.some((m) => m.id === 'zylcut'));
  assert.ok(PORTABLE_MCP_SPECS.some((m) => m.id === 'chatcut_desktop'));
  assert.ok(PORTABLE_MCP_SPECS.some((m) => m.endpointOrCommand.includes('http://localhost:8000/mcp')));
  assert.ok(PORTABLE_MCP_SPECS.some((m) => m.endpointOrCommand.includes('https://mcp.buffer.com/mcp')));
  const cardboardMcp = PORTABLE_MCP_SPECS.find((m) => m.id === 'cardboard');
  assert.equal(cardboardMcp?.endpointOrCommand, 'https://mcp.cardboard.ai/mcp');
  assert.equal(cardboardMcp?.transport, 'Streamable HTTP');
  assert.equal(cardboardMcp?.auth, 'OAuth');
  const descriptMcp = PORTABLE_MCP_SPECS.find((m) => m.id === 'descript');
  assert.ok(descriptMcp?.endpointOrCommand.includes('https://api.descript.com/v2/mcp'));
  assert.deepEqual([...PORTABLE_SKILL_PATHS], ['.gemini/config/skills', '.agents/skills', '.claude/skills']);

  // Verify free media downloader engines report honest availability & zero-licence-gating provenance rules
  const dlSnap = buildEngineRegistrySnapshot({
    ffmpegVersion: 'ffmpeg version 4.4.2',
    ffprobeVersion: 'ffprobe version 4.4.2',
    python3Version: 'Python 3.10.12',
    edgeTtsAvailable: false,
    fasterWhisperAvailable: false,
    openCvYuNetAvailable: false,
    numpyAvailable: false,
    remotionAvailable: false,
    manimAvailable: false,
    hyperframesAvailable: false,
    zylcutMcpAvailable: false,
    chatcutDesktopAvailable: false,
    capcutDetected: false,
    davinciDetected: false,
    ytDlpVersion: null,
    galleryDlVersion: null,
    curlVersion: 'curl 7.81.0',
    autoclipAvailable: false,
    postizAvailable: false,
    librosaAvailable: false,
    piperAvailable: false,
    ffmpegActiveFilters: ['xfade', 'zoompan', 'ass', 'loudnorm'],
    blenderAvailable: false,
    pixelfxAvailable: false,
    isAiStudioPreview: true,
  });
  const ytDlp = dlSnap.engines.find((e) => e.id === 'yt_dlp');
  const galleryDl = dlSnap.engines.find((e) => e.id === 'gallery_dl');
  const curlFetch = dlSnap.engines.find((e) => e.id === 'curl_fetch');
  const ffmpegEntry = dlSnap.engines.find((e) => e.id === 'ffmpeg');
  const piperEntry = dlSnap.engines.find((e) => e.id === 'piper');
  const remotionEntry = dlSnap.engines.find((e) => e.id === 'remotion');
  assert.equal(ytDlp?.status, 'Unavailable');
  assert.match(ytDlp?.versionOrDetail ?? '', /licence unknown/i);
  assert.equal(galleryDl?.status, 'Unavailable');
  assert.equal(curlFetch?.status, 'Connected');
  assert.match(curlFetch?.versionOrDetail ?? '', /source URL/i);
  assert.match(ffmpegEntry?.versionOrDetail ?? '', /xfade, zoompan, ass, loudnorm/);
  assert.equal(piperEntry?.status, 'Unavailable');
  assert.match(remotionEntry?.fallbackUsedWhenMissing ?? '', /18 Knowledge Book animations/);

  // Verify AutoClip, Postiz, and Motion-Design repo engines report honest non-faked statuses
  assert.equal(dlSnap.engines.find((e) => e.id === 'autoclip')?.status, 'Desktop only');
  assert.equal(dlSnap.engines.find((e) => e.id === 'postiz')?.status, 'Not installed');
  assert.equal(dlSnap.engines.find((e) => e.id === 'librosa')?.status, 'Not installed');
  assert.equal(dlSnap.engines.find((e) => e.id === 'lemo_opuscar')?.status, 'Evaluated');
  assert.equal(dlSnap.engines.find((e) => e.id === 'video_shotcraft')?.status, 'Evaluated');
  assert.equal(dlSnap.engines.find((e) => e.id === 'blender_mcp')?.status, 'Desktop only');
  assert.equal(dlSnap.engines.find((e) => e.id === 'pixelfx')?.status, 'Not installed');
  assert.equal(dlSnap.engines.find((e) => e.id === 'react_three_rapier')?.status, 'Evaluated');
});

test('resolveEditEngineRoute falls back cleanly to FFmpeg when desktop MCP editors are unavailable', () => {
  const snap = buildEngineRegistrySnapshot({
    ffmpegVersion: 'ffmpeg version 4.4.2',
    ffprobeVersion: 'ffprobe version 4.4.2',
    python3Version: 'Python 3.10.12',
    edgeTtsAvailable: false,
    fasterWhisperAvailable: false,
    openCvYuNetAvailable: false,
    numpyAvailable: false,
    remotionAvailable: false,
    manimAvailable: false,
    hyperframesAvailable: false,
    zylcutMcpAvailable: false,
    chatcutDesktopAvailable: false,
    capcutDetected: false,
    davinciDetected: false,
    cardboardConnected: false,
    descriptConnected: false,
    isAiStudioPreview: true,
  });

  const reframeRoute = resolveEditEngineRoute('reframe', snap.engines);
  assert.equal(reframeRoute.selectedEngineId, 'ffmpeg');
  assert.equal(reframeRoute.usedFallback, true);
  assert.match(reframeRoute.reason, /Cardboard/i);

  const scriptEditRoute = resolveEditEngineRoute('script_edit', snap.engines);
  assert.equal(scriptEditRoute.selectedEngineId, 'ffmpeg');
  assert.equal(scriptEditRoute.usedFallback, true);
  assert.match(scriptEditRoute.reason, /Descript/i);

  // When Cardboard OAuth is connected, edits route directly through Cardboard
  const connectedSnap = buildEngineRegistrySnapshot({
    ffmpegVersion: 'ffmpeg version 4.4.2',
    ffprobeVersion: 'ffprobe version 4.4.2',
    python3Version: 'Python 3.10.12',
    edgeTtsAvailable: false,
    fasterWhisperAvailable: false,
    openCvYuNetAvailable: false,
    numpyAvailable: false,
    remotionAvailable: false,
    manimAvailable: false,
    hyperframesAvailable: false,
    zylcutMcpAvailable: false,
    chatcutDesktopAvailable: false,
    capcutDetected: false,
    davinciDetected: false,
    cardboardConnected: true,
    isAiStudioPreview: true,
  });
  const connectedReframe = resolveEditEngineRoute('reframe', connectedSnap.engines);
  assert.equal(connectedReframe.selectedEngineId, 'cardboard');
  assert.equal(connectedReframe.usedFallback, false);
});

test('analyzeAudioSegmentsFromPcm16 detects silence, speech/music activity, and emphasis bursts deterministically', () => {
  const sr = 8000;
  // 0.5s silence + 1.0s steady tone (music/bed) + 0.5s loud burst
  const samples = new Int16Array(sr * 2);
  // 0.5s..1.5s steady 220Hz wave at moderate amplitude
  for (let i = Math.floor(sr * 0.5); i < Math.floor(sr * 1.5); i++) {
    samples[i] = Math.round(Math.sin((2 * Math.PI * 220 * i) / sr) * 4500);
  }
  // 1.5s..2.0s high-energy emphasis burst
  for (let i = Math.floor(sr * 1.5); i < sr * 2; i++) {
    samples[i] = Math.round(Math.sin((2 * Math.PI * 660 * i) / sr) * 24000);
  }

  const res = analyzeAudioSegmentsFromPcm16(samples, sr);
  assert.ok(res.segments.length >= 2);
  assert.ok(res.silenceRatioPct >= 20, `expected silence detected, got ${res.silenceRatioPct}%`);
  assert.ok(res.emphasisPeaksCount >= 1, `expected emphasis peak, got ${res.emphasisPeaksCount}`);
});

test('computeTraceableClipScore ties every score dimension to observed frame, transcript, BPM, and loudness evidence', () => {
  const res = computeTraceableClipScore({
    frames: [
      {
        frameIndex: 0,
        timestampSec: 0,
        action: 'Dim bedroom phone glow at 1:15 AM',
        facesAndEmotion: 'No face visible — POV phone screen',
        onScreenText: '1:15 am and you are still here',
        sceneChangeDetected: false,
        thumbnailScore: 8.2,
        visualHookNote: 'High contrast night glow readable on mobile',
        visionModel: 'gemini-3.1-flash-lite',
        visionProvider: 'gemini',
      },
      {
        frameIndex: 1,
        timestampSec: 4.5,
        action: 'Cut to quiet window corridor light',
        facesAndEmotion: 'Calm contemplative silhouette',
        onScreenText: 'nothing new is waiting for you',
        sceneChangeDetected: true,
        thumbnailScore: 8.8,
        visualHookNote: 'Cleanest frame for cover thumbnail',
        visionModel: 'gemini-3.1-flash-lite',
        visionProvider: 'gemini',
      },
    ],
    transcriptLines: [
      {
        startSec: 0,
        endSec: 4.5,
        text: '1:15 am and you are still scrolling hoping something new shows up.',
        sttEngine: 'gemini-3.5-transcribe',
      },
    ],
    bpm: 161,
    beatSynced: true,
    loudness: {
      preRmsDb: -20.2,
      prePeakDb: -1.9,
      preClipped: 0,
      rmsDb: -19.1,
      estimatedLufs: -16.1,
      peakDb: -2.0,
      clippedSamples: 0,
      normalized: true,
      durationSec: 10.2,
    },
    nonSpeech: {
      segments: [],
      silenceRatioPct: 10,
      speechRatioPct: 55,
      musicOrTonalRatioPct: 35,
      emphasisPeaksCount: 2,
      summary: '55% speech, 35% music, 10% silence, 2 emphasis peaks.',
    },
  });

  assert.equal(res.recommendedThumbnailFrameIndex, 1);
  assert.equal(res.citations.length, 4);
  assert.ok(res.overallScore >= 7.5 && res.overallScore <= 10);
  assert.match(res.citations[0].evidenceSource, /Frame @ 0s/);
  assert.match(res.citations[1].evidenceSource, /Transcript @ 0s/);
  assert.match(res.citations[2].evidenceSource, /161 BPM/);
  assert.match(res.citations[3].observedFact, /0 clipped/);
});

test('computeTraceableClipScore and hasRealEyesAndEarsEvidence report Unavailable honestly without inventing scores', () => {
  const unavailableFrames = [
    {
      frameIndex: 0,
      timestampSec: 0,
      action: 'Vision inspection unavailable',
      facesAndEmotion: 'Unavailable',
      onScreenText: 'Unavailable',
      sceneChangeDetected: false,
      thumbnailScore: 0,
      visualHookNote: 'Vision model unavailable',
      visionModel: 'unavailable',
      visionProvider: 'local_fallback' as const,
    },
  ];
  const scoreRes = computeTraceableClipScore({
    frames: unavailableFrames,
    transcriptLines: [],
    bpm: null,
    beatSynced: false,
    loudness: null,
    nonSpeech: null,
    visionUnavailableReason: 'Missing GEMINI_API_KEY',
    sttUnavailableReason: 'Missing GEMINI_API_KEY',
    audioExpected: true,
  });

  assert.equal(scoreRes.analysisStatus, 'unavailable');
  assert.equal(scoreRes.overallScore, 0);
  assert.match(scoreRes.unavailableReason ?? '', /Missing GEMINI_API_KEY/);
  assert.ok(scoreRes.citations.every((c) => c.status === 'unavailable'));

  const fakeReport = {
    analyzedAt: new Date().toISOString(),
    analysisStatus: scoreRes.analysisStatus,
    unavailableReason: scoreRes.unavailableReason,
    durationMs: 10,
    visionProviderChain: [],
    visionModelUsed: 'unavailable',
    sttEngineUsed: 'Unavailable',
    desktopEngineStatus: 'Unavailable',
    frames: unavailableFrames,
    recommendedThumbnailFrameIndex: 0,
    transcriptLines: [],
    measuredBpm: null,
    beatSynced: false,
    beatGridNote: 'No music',
    loudness: null,
    nonSpeechSegments: [],
    nonSpeechSummary: 'Unavailable',
    silenceRatioPct: 100,
    speechRatioPct: 0,
    musicRatioPct: 0,
    emphasisPeaksCount: 0,
    traceableOverallScore: scoreRes.overallScore,
    scoreCitations: scoreRes.citations,
    costBreakdown: [],
    totalCostUsd: 0,
    totalCostInr: 0,
  };
  assert.equal(hasRealEyesAndEarsEvidence(fakeReport), false);
});
