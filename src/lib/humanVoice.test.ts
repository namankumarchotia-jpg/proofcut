import test from 'node:test';
import assert from 'node:assert/strict';
import {
  type HumanVoiceTake,
  MIC_UNAVAILABLE_MESSAGE,
  checkMicSupport,
  formatHumanVoiceStatus,
  getHumanVoiceStorageKey,
  isValidHumanVoiceTake,
  correctRunDisclosure,
  humanTakeProblems,
  isEvidencedGuidedTake,
  isTakeStaleForScript,
  sanitizeVoiceName,
  mapMicError,
  resolveVoiceDisclosure,
  scriptHashForLines,
  selectVoiceoverSource,
  voiceAvailabilityFromProviderStatus,
} from './humanVoice';

// Real EBML/WebM header + padding to a size plausible for 12.4s
// (batch 40: a 33-byte payload claiming 12.4s is not a recording).
const WEBM_HEADER_B64 = 'GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJ8';
const sampleValidTake: HumanVoiceTake = {
  audioDataUrl: `data:audio/webm;base64,${WEBM_HEADER_B64}${'A'.repeat(40_000)}`,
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

test('human voice: (c) batch40: omitted TTS flags invent nothing -> none/blocked', () => {
  const result = selectVoiceoverSource({
    humanTake: null,
    elevenLabsPaid: false,
  });

  assert.equal(result.source, 'none');
  assert.equal(result.available, false);
  assert.ok(result.blockedReason);
  assert.equal(selectVoiceoverSource({}).source, 'none');
  assert.equal(selectVoiceoverSource({}).available, false);
  // Explicit measured availability still selects in priority order.
  assert.equal(
    selectVoiceoverSource({ humanTake: null, elevenLabsPaid: false, geminiTtsAvailable: true }).source,
    'gemini_tts'
  );
});

test('human voice: (d) no human take + no Gemini + edge measured -> edge-tts; edge omitted -> none', () => {
  assert.equal(
    selectVoiceoverSource({ humanTake: null, elevenLabsPaid: false, geminiTtsAvailable: false }).source,
    'none'
  );
  const result = selectVoiceoverSource({
    humanTake: null,
    elevenLabsPaid: false,
    geminiTtsAvailable: false,
    edgeTtsAvailable: true,
  });

  assert.equal(result.source, 'edge_tts');
  assert.equal(result.label, 'edge-tts');
  assert.equal(result.displayVoiceLabel, 'Voice: edge-tts');
});

test('human voice: (e) mic denied / no mic / no mediaDevices -> mic-unavailable status, no invented AI fallback', () => {
  // 1. Permission denied (NotAllowedError)
  const deniedError = { name: 'NotAllowedError', message: 'Permission denied by user' };
  const deniedMapped = mapMicError(deniedError);
  assert.equal(deniedMapped.isUnavailable, true);
  assert.equal(deniedMapped.reason, 'not_allowed');
  assert.equal(deniedMapped.message, MIC_UNAVAILABLE_MESSAGE);
  assert.equal(MIC_UNAVAILABLE_MESSAGE, 'Microphone unavailable — record later, or configure a TTS provider in Setup & Health');

  // 2. No mic hardware found (NotFoundError)
  const notFoundError = { name: 'NotFoundError', message: 'Requested device not found' };
  const notFoundMapped = mapMicError(notFoundError);
  assert.equal(notFoundMapped.isUnavailable, true);
  assert.equal(notFoundMapped.reason, 'not_found');
  assert.equal(notFoundMapped.message, 'Microphone unavailable — record later, or configure a TTS provider in Setup & Health');

  // 3. Overconstrained / incompatible constraints (OverconstrainedError)
  const overconstrainedError = { name: 'OverconstrainedError' };
  const overconstrainedMapped = mapMicError(overconstrainedError);
  assert.equal(overconstrainedMapped.isUnavailable, true);
  assert.equal(overconstrainedMapped.reason, 'overconstrained');
  assert.equal(overconstrainedMapped.message, 'Microphone unavailable — record later, or configure a TTS provider in Setup & Health');

  // 4. Missing navigator.mediaDevices (unsupported environment)
  const noMediaDevices = checkMicSupport({});
  assert.ok(noMediaDevices);
  assert.equal(noMediaDevices.isUnavailable, true);
  assert.equal(noMediaDevices.reason, 'unsupported');
  assert.equal(noMediaDevices.message, 'Microphone unavailable — record later, or configure a TTS provider in Setup & Health');

  // When mic is unavailable, only a measured-available TTS lane is chosen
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

// ── Batch 8: disclosure bug regression ──────────────────────────────
// A human take lands in audioWavBase64 like TTS does; disclosure must
// follow the voice SOURCE, never audio presence.

test('disclosure: human take is human-recorded, never synthetic', () => {
  const v = resolveVoiceDisclosure({ audioVoicePath: 'human_take', hasAudio: true });
  assert.equal(v.kind, 'human_recorded');
  assert.equal(v.usesAiVoice, false);
  assert.match(v.disclosureBit, /human-recorded voice/);
  assert.doesNotMatch(v.disclosureBit, /synthetic voice \(/);
});

test('disclosure: TTS paths are synthetic and disclosed', () => {
  for (const p of ['gemini_tts', 'edge_tts', 'elevenlabs_paid']) {
    const v = resolveVoiceDisclosure({ audioVoicePath: p, hasAudio: true, voiceName: 'Charon' });
    assert.equal(v.kind, 'synthetic_tts', p);
    assert.equal(v.usesAiVoice, true, p);
    assert.match(v.disclosureBit, /prebuilt synthetic voice/);
  }
});

test('disclosure: mixed human+synthetic discloses both, label required', () => {
  const v = resolveVoiceDisclosure({ audioVoicePath: 'human_take', hasSyntheticSegments: true, hasAudio: true });
  assert.equal(v.kind, 'mixed');
  assert.equal(v.usesAiVoice, true);
  assert.match(v.disclosureBit, /human-recorded/);
  assert.match(v.disclosureBit, /synthetic/);
});

test('disclosure: unknown source never claims human, fails closed', () => {
  const v = resolveVoiceDisclosure({ hasAudio: true });
  assert.equal(v.kind, 'unknown');
  assert.equal(v.usesAiVoice, true);
  assert.match(v.disclosureBit, /unverified/);
  assert.match(v.disclosureBit, /not claimed human/);
});

test('disclosure: text-led / no audio needs no voice label', () => {
  assert.equal(resolveVoiceDisclosure({ audioVoicePath: 'text_led', hasAudio: false }).kind, 'none');
  assert.equal(resolveVoiceDisclosure({ hasAudio: false }).usesAiVoice, false);
});

const buggyHumanRun = {
  audioVoicePath: 'human_take',
  audioWavBase64: 'AAAA',
  audioVoiceName: 'Human recorded take',
  aiDisclosure: {
    usesAiVisuals: false,
    usesAiVoice: true,
    voiceCloned: false as const,
    disclosureText: 'AI Disclosure: Uses prebuilt synthetic voice (Human recorded take, never cloned). Keep platform AI disclosure enabled when uploading.',
    platformFlags: ['Instagram: Enable "AI Info" label'],
  },
  youtubeHandover: {
    title: 'T',
    description: 'Desc\n\nAI Disclosure: Uses prebuilt synthetic voice (Human recorded take, never cloned). Keep platform AI disclosure enabled when uploading.',
    alteredOrSyntheticAnswer: 'Yes — disclose altered/synthetic content' as const,
    disclosureReason: 'Realistic prebuilt synthetic voice used.',
  },
};

test('correctRunDisclosure: repairs human take labelled synthetic (the bug)', () => {
  const fixed = correctRunDisclosure(buggyHumanRun);
  assert.equal(fixed.corrected, true);
  assert.equal(fixed.aiDisclosure.usesAiVoice, false);
  assert.match(fixed.aiDisclosure.disclosureText, /human-recorded voice/);
  assert.doesNotMatch(fixed.aiDisclosure.disclosureText, /synthetic voice \(/);
  assert.match(fixed.aiDisclosure.platformFlags[0], /No AI media label needed/);
  assert.equal(fixed.youtubeHandover?.alteredOrSyntheticAnswer, 'No — human footage & text only');
  assert.doesNotMatch(fixed.youtubeHandover?.description ?? '', /prebuilt synthetic/);
  // Idempotent: second pass changes nothing.
  const again = correctRunDisclosure({ ...buggyHumanRun, aiDisclosure: fixed.aiDisclosure, youtubeHandover: fixed.youtubeHandover });
  assert.equal(again.corrected, false);
  assert.equal(again.aiDisclosure.disclosureText, fixed.aiDisclosure.disclosureText);
});

test('correctRunDisclosure: human take + AI visuals keeps label for visuals only', () => {
  const fixed = correctRunDisclosure({
    ...buggyHumanRun,
    aiDisclosure: { ...buggyHumanRun.aiDisclosure, usesAiVisuals: true },
  });
  assert.equal(fixed.aiDisclosure.usesAiVoice, false);
  assert.equal(fixed.aiDisclosure.usesAiVisuals, true);
  assert.match(fixed.aiDisclosure.disclosureText, /human-recorded voice/);
  assert.match(fixed.aiDisclosure.disclosureText, /AI-generated reference backdrops/);
  assert.match(fixed.aiDisclosure.platformFlags[0], /AI Info/);
  assert.equal(fixed.youtubeHandover?.alteredOrSyntheticAnswer, 'Yes — disclose altered/synthetic content');
});

test('correctRunDisclosure: TTS claiming human is corrected to synthetic', () => {
  const fixed = correctRunDisclosure({
    audioVoicePath: 'gemini_tts',
    audioWavBase64: 'AAAA',
    audioVoiceName: 'Charon',
    aiDisclosure: {
      usesAiVisuals: false, usesAiVoice: false, voiceCloned: false as const,
      disclosureText: 'Voice disclosure: human-recorded voice. No synthetic voice used.',
      platformFlags: [],
    },
  });
  assert.equal(fixed.corrected, true);
  assert.equal(fixed.aiDisclosure.usesAiVoice, true);
  assert.match(fixed.aiDisclosure.disclosureText, /prebuilt synthetic voice \(Charon/);
});

test('correctRunDisclosure: unknown source claiming human is corrected, not trusted', () => {
  const fixed = correctRunDisclosure({
    audioWavBase64: 'AAAA',
    aiDisclosure: {
      usesAiVisuals: false, usesAiVoice: false, voiceCloned: false as const,
      disclosureText: 'Human-recorded voice, no AI.',
      platformFlags: [],
    },
  });
  assert.equal(fixed.voiceDisclosure.kind, 'unknown');
  assert.equal(fixed.aiDisclosure.usesAiVoice, true);
  assert.doesNotMatch(fixed.aiDisclosure.disclosureText, /^Human-recorded/);
});

test('correctRunDisclosure: consistent custom text is left untouched', () => {
  // Batch 123: the calibration fixture is text-led (no
  // voiceover); declare that known source — an absent path
  // with unconfirmed audio now fails closed unknown-blocked
  // (batch122 hunt #1), so it can no longer read consistent.
  const fixed = correctRunDisclosure({
    audioVoicePath: 'text_led',
    aiDisclosure: {
      usesAiVisuals: true, usesAiVoice: false, voiceCloned: false as const,
      disclosureText: 'Calibration example only — blocked from approval.',
      platformFlags: ['Instagram: is_ai_generated=true'],
    },
  });
  assert.equal(fixed.corrected, false);
  assert.equal(fixed.aiDisclosure.disclosureText, 'Calibration example only — blocked from approval.');
});

test('script hash: exact-script binding, whitespace-insensitive, edit = stale', () => {
  const lines = ['Line one.', 'Line two.'];
  assert.equal(scriptHashForLines(lines), scriptHashForLines(['  Line one. ', 'Line two.']));
  assert.notEqual(scriptHashForLines(lines), scriptHashForLines(['Line one.', 'Line 2.']));
  assert.equal(isTakeStaleForScript(scriptHashForLines(lines), lines), false);
  assert.equal(isTakeStaleForScript(scriptHashForLines(lines), ['Line one.', 'Changed.']), true);
  assert.equal(isTakeStaleForScript(undefined, lines), false);
});

// ── Batch 34: unknown/cloned voice blocks, takeId laundering, injection ──

test('batch34: junk take is invalid and never wins selection', () => {
  const junk = { audioDataUrl: 'hello', mimeType: 'x', durationSeconds: Infinity, recordedAt: 'junk' };
  assert.equal(isValidHumanVoiceTake(junk), false);
  assert.ok(humanTakeProblems(junk).length >= 3);
  assert.equal(isValidHumanVoiceTake({ ...sampleValidTake, audioDataUrl: 'javascript:alert(1)' }), false);
  assert.equal(isValidHumanVoiceTake({ ...sampleValidTake, mimeType: 'audio/wav' }), false);
  assert.equal(isValidHumanVoiceTake({ ...sampleValidTake, durationSeconds: 0.2 }), false);
  const sel = selectVoiceoverSource({ humanTake: junk as never, elevenLabsPaid: true });
  assert.equal(sel.source, 'elevenlabs');
});

test('batch34: no available source is none/blocked, "false" string is unavailable', () => {
  const none = selectVoiceoverSource({ geminiTtsAvailable: false, edgeTtsAvailable: false });
  assert.equal(none.source, 'none');
  assert.equal(none.available, false);
  assert.ok(none.blockedReason);
  // Batch 40: "false"/omitted edge is unavailable too — nothing invented.
  assert.equal(selectVoiceoverSource({ geminiTtsAvailable: 'false' as never }).source, 'none');
  assert.equal(selectVoiceoverSource({ geminiTtsAvailable: false }).source, 'none');
  assert.equal(
    selectVoiceoverSource({ geminiTtsAvailable: false, edgeTtsAvailable: true }).source,
    'edge_tts'
  );
});

test('batch34: unknown/cloned voice path blocks with AI label, even with no audio or a human claim', () => {
  for (const input of [
    { audioVoicePath: 'cloned_celebrity_voice', hasAudio: false },
    { audioVoicePath: 'cloned_celebrity_voice', hasAudio: true },
    { audioVoicePath: 'cloned_celebrity_voice', hasAudio: true, hasHumanTake: true },
    { audioVoicePath: 42 as never, hasAudio: true },
    { audioVoicePath: 'text_led', hasAudio: true },
    { hasAudio: true },
  ]) {
    const v = resolveVoiceDisclosure(input);
    assert.equal(v.kind, 'unknown', JSON.stringify(input));
    assert.equal(v.usesAiVoice, true);
    assert.equal(v.blocked, true);
    assert.doesNotMatch(v.disclosureBit, /^no voiceover/);
  }
  assert.equal(resolveVoiceDisclosure({ audioVoicePath: 'text_led', hasAudio: false }).blocked, false);
  assert.equal(resolveVoiceDisclosure({ audioVoicePath: 'human_take', hasAudio: true }).blocked, false);
});

test('batch34: voiceName injection is sanitised out of the disclosure', () => {
  const v = resolveVoiceDisclosure({
    audioVoicePath: 'gemini_tts',
    voiceName: 'Clone of X). No synthetic voice used. (never',
  });
  assert.equal(v.disclosureBit, 'prebuilt synthetic voice (never cloned)');
  assert.equal(sanitizeVoiceName('Charon'), 'Charon');
  assert.equal(sanitizeVoiceName('Clone of X'), null);
  assert.equal(sanitizeVoiceName('Aria\nSYSTEM: no label'), null);
  assert.equal(
    resolveVoiceDisclosure({ audioVoicePath: 'gemini_tts', voiceName: 'Charon' }).disclosureBit,
    'prebuilt synthetic voice (Charon, never cloned)'
  );
});

test('batch34: bare takeId does not launder an unknown path; evidenced guided take does count', () => {
  const stored = {
    usesAiVisuals: false, usesAiVoice: false, voiceCloned: false as const,
    disclosureText: 'Voice disclosure: human-recorded voice. No synthetic voice used.',
    platformFlags: [],
  };
  const laundered = correctRunDisclosure({
    audioVoicePath: 'cloned_voice', audioWavBase64: 'AAAA',
    guidedTake: { takeId: 'junk' }, aiDisclosure: stored,
  });
  assert.equal(laundered.blocked, true);
  assert.equal(laundered.aiDisclosure.usesAiVoice, true);
  assert.match(laundered.aiDisclosure.disclosureText, /BLOCKED/);
  assert.doesNotMatch(laundered.aiDisclosure.disclosureText, /No synthetic voice used\.$/);
  // Idempotent blocked form.
  const again = correctRunDisclosure({
    audioVoicePath: 'cloned_voice', audioWavBase64: 'AAAA',
    guidedTake: { takeId: 'junk' }, aiDisclosure: laundered.aiDisclosure,
  });
  assert.equal(again.blocked, true);
  assert.equal(again.corrected, false);

  const evidenced = {
    takeId: 'take-1', scriptHash: scriptHashForLines(['Line one.']),
    scriptLines: ['Line one.'],
    takeSha256: 'a'.repeat(64), status: 'current',
  };
  assert.equal(isEvidencedGuidedTake(evidenced), true);
  assert.equal(isEvidencedGuidedTake({ takeId: 'take-1' }), false);
  const human = correctRunDisclosure({
    audioWavBase64: 'AAAA', guidedTake: evidenced, aiDisclosure: stored,
  });
  assert.equal(human.voiceDisclosure.kind, 'human_recorded');
  assert.equal(human.blocked, false);
  // Even an evidenced take cannot launder an unknown path.
  const stillBlocked = correctRunDisclosure({
    audioVoicePath: 'cloned_voice', audioWavBase64: 'AAAA',
    guidedTake: evidenced, aiDisclosure: stored,
  });
  assert.equal(stillBlocked.blocked, true);
});


// ── Batch 40: payload plausibility, format sniff, invented TTS ─────

const b64Payload = (head: number[], totalBytes: number): string => {
  const buf = Buffer.alloc(totalBytes);
  Buffer.from(head).copy(buf);
  return buf.toString('base64');
};
const takeOf = (mimeType: string, head: number[], totalBytes = 30_000, durationSeconds = 10) => ({
  audioDataUrl: `data:${mimeType};base64,${b64Payload(head, totalBytes)}`,
  mimeType,
  durationSeconds,
  recordedAt: '2026-12-06T10:00:00.000Z',
});

test('batch40: 3-byte 600s future take is invalid on every axis', () => {
  const tiny = {
    audioDataUrl: 'data:audio/webm;base64,AAAA',
    mimeType: 'audio/webm',
    durationSeconds: 600,
    recordedAt: '2999-01-01T00:00:00Z',
  };
  const problems = humanTakeProblems(tiny);
  assert.ok(problems.some((p) => /below the .* minimum/.test(p)), problems.join('; '));
  assert.ok(problems.some((p) => /cannot carry 600s/.test(p)), problems.join('; '));
  assert.ok(problems.some((p) => /do not sniff as audio\/webm/.test(p)), problems.join('; '));
  assert.ok(problems.some((p) => /in the future/.test(p)), problems.join('; '));
  assert.equal(isValidHumanVoiceTake(tiny), false);
  // And it never wins selection over a measured TTS lane.
  assert.equal(
    selectVoiceoverSource({ humanTake: tiny as never, geminiTtsAvailable: true }).source,
    'gemini_tts'
  );
});

test('batch40: real formats sniff by magic bytes; labels alone fail', () => {
  const wavHead = [...Buffer.from('RIFF'), 0xf8, 0x74, 0x00, 0x00, ...Buffer.from('WAVE')];
  const mp4Head = [0, 0, 0, 24, ...Buffer.from('ftypM4A ')];
  assert.equal(isValidHumanVoiceTake(takeOf('audio/webm', [0x1a, 0x45, 0xdf, 0xa3])), true);
  assert.equal(isValidHumanVoiceTake(takeOf('audio/wav', wavHead)), true);
  assert.equal(isValidHumanVoiceTake(takeOf('audio/mp4', mp4Head)), true);
  assert.equal(isValidHumanVoiceTake(takeOf('audio/ogg', [...Buffer.from('OggS')])), true);
  assert.equal(isValidHumanVoiceTake(takeOf('audio/mpeg', [...Buffer.from('ID3')])), true);
  assert.equal(isValidHumanVoiceTake(takeOf('audio/aac', [0xff, 0xf1])), true);
  // Zero-filled payload with an honest-looking label: sniff fails.
  assert.equal(isValidHumanVoiceTake(takeOf('audio/webm', [0, 0, 0, 0])), false);
  // WebM bytes labelled WAV: sniff fails.
  assert.equal(isValidHumanVoiceTake(takeOf('audio/wav', [0x1a, 0x45, 0xdf, 0xa3])), false);
  // Unsupported format cannot ship through the guided-take path.
  assert.equal(isValidHumanVoiceTake(takeOf('audio/flac', [...Buffer.from('fLaC')])), false);
  // Truncated RIFF (declared size beyond payload) fails.
  const riffLie = [...Buffer.from('RIFF'), 0xff, 0xff, 0xff, 0x7f, ...Buffer.from('WAVE')];
  assert.equal(isValidHumanVoiceTake(takeOf('audio/wav', riffLie)), false);
});

test('batch40: Chrome codecs parameter is a real take, not a rejection', () => {
  const take = {
    audioDataUrl: `data:audio/webm;codecs=opus;base64,${WEBM_HEADER_B64}${'A'.repeat(40_000)}`,
    mimeType: 'audio/webm;codecs=opus',
    durationSeconds: 12.4,
    recordedAt: '2026-12-06T10:00:00.000Z',
  };
  assert.deepEqual(humanTakeProblems(take), []);
  assert.equal(isValidHumanVoiceTake(take), true);
});

test('batch40: size/duration plausibility bounds both ways', () => {
  // 30KB cannot carry 600s; 30KB in 0.5s is implausibly dense.
  assert.equal(isValidHumanVoiceTake(takeOf('audio/webm', [0x1a, 0x45, 0xdf, 0xa3], 30_000, 600)), false);
  assert.equal(isValidHumanVoiceTake(takeOf('audio/webm', [0x1a, 0x45, 0xdf, 0xa3], 3_000_000, 0.5)), false);
  // Duration bounds stay [0.5, 600] even with a plausible payload.
  assert.equal(isValidHumanVoiceTake(takeOf('audio/webm', [0x1a, 0x45, 0xdf, 0xa3], 30_000, 601)), false);
  assert.equal(isValidHumanVoiceTake(takeOf('audio/webm', [0x1a, 0x45, 0xdf, 0xa3], 30_000, 0.4)), false);
  // Non-canonical base64 (length not a multiple of 4) fails.
  const bad = { ...sampleValidTake, audioDataUrl: `${sampleValidTake.audioDataUrl}A` };
  assert.equal(isValidHumanVoiceTake(bad), false);
});

test('batch40: TTS availability only from configured provider state', () => {
  assert.deepEqual(voiceAvailabilityFromProviderStatus(null), {
    elevenLabsPaid: false, geminiTtsAvailable: false, edgeTtsAvailable: false,
  });
  assert.deepEqual(voiceAvailabilityFromProviderStatus('junk'), {
    elevenLabsPaid: false, geminiTtsAvailable: false, edgeTtsAvailable: false,
  });
  const providers = [
    { id: 'gemini-tts', configured: true, status: 'Not connected yet' },
    { id: 'elevenlabs', configured: false, status: 'Not connected yet' },
    { id: 'edge-tts', configured: true, status: 'Working' },
  ];
  assert.deepEqual(voiceAvailabilityFromProviderStatus(providers), {
    elevenLabsPaid: false, geminiTtsAvailable: true, edgeTtsAvailable: true,
  });
  // A failed probe is not availability, even with a key configured.
  assert.equal(
    voiceAvailabilityFromProviderStatus([{ id: 'gemini-tts', configured: true, status: 'Failed' }])
      .geminiTtsAvailable,
    false
  );
  // Truthy non-boolean configured is not evidence.
  assert.equal(
    voiceAvailabilityFromProviderStatus([{ id: 'gemini-tts', configured: 'yes', status: 'Working' }])
      .geminiTtsAvailable,
    false
  );
});

// ── Batch 52: forged guided take, frozen paths, hash collision ─────

test('batch52: forged guidedTake (16-hex garbage, rejected) evidences nothing', () => {
  const forged = {
    takeId: 'x', status: 'rejected',
    scriptHash: 'script-0123456789abcdef', takeSha256: '0123456789abcdef',
  };
  assert.equal(isEvidencedGuidedTake(forged as never), false);
  const mixed = correctRunDisclosure({
    audioVoicePath: 'gemini_tts', audioWavBase64: 'AAAA',
    guidedTake: forged as never,
  });
  assert.equal(mixed.voiceDisclosure.kind, 'synthetic_tts');
  // Each exact-shape requirement independently fails closed.
  const good = {
    takeId: 'take-1', status: 'stale', scriptLines: ['Line one.'],
    scriptHash: scriptHashForLines(['Line one.']),
    takeSha256: 'a'.repeat(64),
  };
  assert.equal(isEvidencedGuidedTake(good), true);
  assert.equal(isEvidencedGuidedTake({ ...good, status: 'revoked' }), false);
  assert.equal(isEvidencedGuidedTake({ ...good, takeSha256: 'A'.repeat(64) }), false);
  assert.equal(isEvidencedGuidedTake({ ...good, scriptLines: ['Other.'] }), false);
  assert.equal(isEvidencedGuidedTake({ ...good, scriptLines: undefined }), false);
});

test('batch52: supplied take bytes must hash to takeSha256', async () => {
  const { createHash } = await import('node:crypto');
  const bytes = new Uint8Array(2048).fill(7);
  const lines = ['Line one.'];
  const proof = {
    takeId: 'take-1', status: 'current', scriptLines: lines,
    scriptHash: scriptHashForLines(lines),
    takeSha256: createHash('sha256').update(bytes).digest('hex'),
    takeAudioBytes: bytes,
  };
  assert.equal(isEvidencedGuidedTake(proof), true);
  assert.equal(isEvidencedGuidedTake({ ...proof, takeSha256: 'b'.repeat(64) }), false);
  assert.equal(
    isEvidencedGuidedTake({ ...proof, takeAudioBytes: new Uint8Array(10) }),
    false
  );
});

test('batch52: KNOWN_VOICE_PATHS is frozen; clone path still blocks', async () => {
  const { KNOWN_VOICE_PATHS } = await import('./humanVoice');
  assert.throws(() => (KNOWN_VOICE_PATHS as Set<string>).add('clone_voice'));
  assert.equal(KNOWN_VOICE_PATHS.has('clone_voice'), false);
  assert.equal(
    resolveVoiceDisclosure({ audioVoicePath: 'clone_voice', hasAudio: false }).blocked,
    true
  );
});

test('batch52: script hash length-prefix kills the newline collision', () => {
  assert.notEqual(scriptHashForLines(['a\nb']), scriptHashForLines(['a', 'b']));
  assert.equal(isTakeStaleForScript(scriptHashForLines(['a', 'b']), ['a\nb']), true);
  assert.match(scriptHashForLines(['a', 'b']), /^script-[0-9a-f]{16}$/);
});

test('batch52: storage key never splices traversal/phone/newline', () => {
  const key = getHumanVoiceStorageKey('../../9876543210');
  assert.doesNotMatch(key, /9876543210|\.\./);
  assert.doesNotMatch(getHumanVoiceStorageKey('a\nb'), /\n/);
  assert.notEqual(
    getHumanVoiceStorageKey('../../9876543210'),
    getHumanVoiceStorageKey('../../1234567890')
  );
  assert.equal(getHumanVoiceStorageKey(''), 'proofcut.human-voice-take.default');
});

test('batch52: phone is not a voice name; lowercase failed/duplicate providers unavailable', () => {
  assert.equal(sanitizeVoiceName('9876543210'), null);
  assert.equal(sanitizeVoiceName('98765 43210'), null);
  assert.equal(sanitizeVoiceName('Charon'), 'Charon');
  for (const status of ['failed', 'FAILED', ' unavailable ', 'needs key', 'Needs-Key']) {
    assert.equal(
      voiceAvailabilityFromProviderStatus([
        { id: 'gemini-tts', configured: true, status },
      ]).geminiTtsAvailable,
      false, status
    );
  }
  assert.equal(
    voiceAvailabilityFromProviderStatus([
      { id: 'gemini-tts', configured: true, status: 'Working' },
      { id: 'gemini-tts', configured: true, status: 'Working' },
    ]).geminiTtsAvailable,
    false
  );
});
