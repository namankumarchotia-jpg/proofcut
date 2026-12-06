import test from 'node:test';
import assert from 'node:assert/strict';
import {
  type HumanVoiceTake,
  MIC_UNAVAILABLE_MESSAGE,
  checkMicSupport,
  formatHumanVoiceStatus,
  getHumanVoiceStorageKey,
  isValidHumanVoiceTake,
  mapMicError,
  selectVoiceoverSource,
} from './humanVoice';

const sampleValidTake: HumanVoiceTake = {
  audioDataUrl: 'data:audio/webm;base64,GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJ8',
  mimeType: 'audio/webm',
  durationSeconds: 12.4,
  recordedAt: '2026-12-06T10:00:00.000Z',
};

test('human voice: (a) human take wins over ElevenLabs even when ElevenLabs is paid', () => {
  const result = selectVoiceoverSource({
    humanTake: sampleValidTake,
    elevenLabsPaid: true,
    geminiTtsAvailable: true,
    edgeTtsAvailable: true,
  });

  assert.equal(result.source, 'human');
  assert.equal(result.label, 'Human take');
  assert.equal(result.displayVoiceLabel, 'Voice: Human take (recorded, 12s)');
  assert.equal(result.take?.durationSeconds, 12.4);
});

test('human voice: (b) fallback order ElevenLabs (paid) > Gemini TTS > edge-tts when no human take', () => {
  // Step 1: ElevenLabs paid wins when human take is absent
  const res1 = selectVoiceoverSource({
    humanTake: null,
    elevenLabsPaid: true,
    geminiTtsAvailable: true,
    edgeTtsAvailable: true,
  });
  assert.equal(res1.source, 'elevenlabs');
  assert.equal(res1.label, 'ElevenLabs');
  assert.equal(res1.displayVoiceLabel, 'Voice: ElevenLabs (paid)');

  // Step 2: Gemini TTS wins when ElevenLabs is not paid
  const res2 = selectVoiceoverSource({
    humanTake: null,
    elevenLabsPaid: false,
    geminiTtsAvailable: true,
    edgeTtsAvailable: true,
  });
  assert.equal(res2.source, 'gemini_tts');
  assert.equal(res2.label, 'Gemini TTS');
  assert.equal(res2.displayVoiceLabel, 'Voice: Gemini TTS');

  // Step 3: edge-tts wins when neither ElevenLabs (paid) nor Gemini TTS is available
  const res3 = selectVoiceoverSource({
    humanTake: null,
    elevenLabsPaid: false,
    geminiTtsAvailable: false,
    edgeTtsAvailable: true,
  });
  assert.equal(res3.source, 'edge_tts');
  assert.equal(res3.label, 'edge-tts');
  assert.equal(res3.displayVoiceLabel, 'Voice: edge-tts');
});

test('human voice: (c) no human take + ElevenLabs not paid -> Gemini TTS', () => {
  const result = selectVoiceoverSource({
    humanTake: null,
    elevenLabsPaid: false,
  });

  assert.equal(result.source, 'gemini_tts');
  assert.equal(result.label, 'Gemini TTS');
  assert.equal(result.displayVoiceLabel, 'Voice: Gemini TTS');
});

test('human voice: (d) no human take + no Gemini -> edge-tts', () => {
  const result = selectVoiceoverSource({
    humanTake: null,
    elevenLabsPaid: false,
    geminiTtsAvailable: false,
  });

  assert.equal(result.source, 'edge_tts');
  assert.equal(result.label, 'edge-tts');
  assert.equal(result.displayVoiceLabel, 'Voice: edge-tts');
});

test('human voice: (e) mic denied / no mic / no mediaDevices -> mic-unavailable status, exact fallback message, and AI fallback selected', () => {
  // 1. Permission denied (NotAllowedError)
  const deniedError = { name: 'NotAllowedError', message: 'Permission denied by user' };
  const deniedMapped = mapMicError(deniedError);
  assert.equal(deniedMapped.isUnavailable, true);
  assert.equal(deniedMapped.reason, 'not_allowed');
  assert.equal(deniedMapped.message, MIC_UNAVAILABLE_MESSAGE);
  assert.equal(MIC_UNAVAILABLE_MESSAGE, 'Microphone unavailable — using AI voice instead');

  // 2. No mic hardware found (NotFoundError)
  const notFoundError = { name: 'NotFoundError', message: 'Requested device not found' };
  const notFoundMapped = mapMicError(notFoundError);
  assert.equal(notFoundMapped.isUnavailable, true);
  assert.equal(notFoundMapped.reason, 'not_found');
  assert.equal(notFoundMapped.message, 'Microphone unavailable — using AI voice instead');

  // 3. Overconstrained / incompatible constraints (OverconstrainedError)
  const overconstrainedError = { name: 'OverconstrainedError' };
  const overconstrainedMapped = mapMicError(overconstrainedError);
  assert.equal(overconstrainedMapped.isUnavailable, true);
  assert.equal(overconstrainedMapped.reason, 'overconstrained');
  assert.equal(overconstrainedMapped.message, 'Microphone unavailable — using AI voice instead');

  // 4. Missing navigator.mediaDevices (unsupported environment)
  const noMediaDevices = checkMicSupport({});
  assert.ok(noMediaDevices);
  assert.equal(noMediaDevices.isUnavailable, true);
  assert.equal(noMediaDevices.reason, 'unsupported');
  assert.equal(noMediaDevices.message, 'Microphone unavailable — using AI voice instead');

  // When mic is unavailable and no human take exists, AI fallback is chosen without blocking
  const fallbackChoice = selectVoiceoverSource({
    humanTake: null,
    elevenLabsPaid: false,
    geminiTtsAvailable: true,
  });
  assert.equal(fallbackChoice.source, 'gemini_tts');
  assert.equal(fallbackChoice.displayVoiceLabel, 'Voice: Gemini TTS');
});

test('human voice: (f) an empty/zero-duration take does not count as recorded', () => {
  // 1. Zero duration
  const zeroDurationTake = {
    audioDataUrl: 'data:audio/webm;base64,AAAA',
    mimeType: 'audio/webm',
    durationSeconds: 0,
    recordedAt: '2026-12-06T10:00:00.000Z',
  };
  assert.equal(isValidHumanVoiceTake(zeroDurationTake), false);

  // 2. Empty audio string
  const emptyAudioTake = {
    audioDataUrl: '   ',
    mimeType: 'audio/webm',
    durationSeconds: 8,
    recordedAt: '2026-12-06T10:00:00.000Z',
  };
  assert.equal(isValidHumanVoiceTake(emptyAudioTake), false);

  // 3. Null / undefined / invalid types
  assert.equal(isValidHumanVoiceTake(null), false);
  assert.equal(isValidHumanVoiceTake(undefined), false);
  assert.equal(isValidHumanVoiceTake({ durationSeconds: -5 }), false);

  // 4. Zero-duration take does not win over AI fallback
  const result = selectVoiceoverSource({
    humanTake: zeroDurationTake as unknown as HumanVoiceTake,
    elevenLabsPaid: false,
    geminiTtsAvailable: true,
  });
  assert.equal(result.source, 'gemini_tts');
  assert.equal(result.displayVoiceLabel, 'Voice: Gemini TTS');

  // 5. Status display honestly reports "not recorded"
  assert.equal(formatHumanVoiceStatus(null), 'Human voice take: not recorded');
  assert.equal(formatHumanVoiceStatus(zeroDurationTake as unknown as HumanVoiceTake), 'Human voice take: not recorded');
  assert.equal(formatHumanVoiceStatus(sampleValidTake), 'Human voice take: recorded — 12s');
});

test('human voice: storage key generator scopes by projectId', () => {
  assert.equal(getHumanVoiceStorageKey('dead_deeds'), 'proofcut.human-voice-take.dead_deeds');
  assert.equal(getHumanVoiceStorageKey('ananya.builds'), 'proofcut.human-voice-take.ananya.builds');
});
