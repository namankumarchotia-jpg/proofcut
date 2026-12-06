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
  const zylcut = snap.engines.find((e) => e.id === 'zylcut');
  const chatcut = snap.engines.find((e) => e.id === 'chatcut');
  const capcut = snap.engines.find((e) => e.id === 'capcut');
  const manim = snap.engines.find((e) => e.id === 'manim');

  assert.equal(ffmpeg?.status, 'Connected');
  assert.equal(zylcut?.status, 'Desktop only — not available in AI Studio preview');
  assert.equal(chatcut?.status, 'Desktop only — not available in AI Studio preview');
  assert.match(chatcut?.versionOrDetail ?? '', /single-writer/i);
  assert.equal(capcut?.status, 'Desktop only — not available in AI Studio preview');
  assert.match(capcut?.versionOrDetail ?? '', /no official public API/i);
  assert.equal(manim?.status, 'Unavailable');

  // Verify portable MCP transports and skill directories exist
  assert.ok(PORTABLE_MCP_SPECS.some((m) => m.id === 'zylcut'));
  assert.ok(PORTABLE_MCP_SPECS.some((m) => m.id === 'chatcut_desktop'));
  assert.ok(PORTABLE_MCP_SPECS.some((m) => m.endpointOrCommand.includes('http://localhost:8000/mcp')));
  assert.ok(PORTABLE_MCP_SPECS.some((m) => m.endpointOrCommand.includes('https://mcp.buffer.com/mcp')));
  assert.deepEqual([...PORTABLE_SKILL_PATHS], ['.gemini/config/skills', '.agents/skills', '.claude/skills']);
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
    isAiStudioPreview: true,
  });

  const reframeRoute = resolveEditEngineRoute('reframe', snap.engines);
  assert.equal(reframeRoute.selectedEngineId, 'ffmpeg');
  assert.equal(reframeRoute.usedFallback, true);
  assert.match(reframeRoute.reason, /Zylcut/i);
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
