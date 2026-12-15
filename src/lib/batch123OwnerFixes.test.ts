// Batch 123 owner fixes (batch122 hunt #1-#4): humanVoice
// unknown-input fail-closed, reelTemplate/powerhouse real
// bounded ISO createdAt, specialists cue/beat caps, and
// getter-safe snapshots across all four. In-memory only,
// fake numbers; no network/provider/store/media, nothing
// published, approval gate untouched, licence verbatim
// never cleared.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  correctRunDisclosure, humanTakeProblems,
  resolveVoiceDisclosure, sanitizeVoiceName,
  voiceBlockedGateReason,
} from './humanVoice';
import {
  TemplateLibrary, deriveTemplateFromRun, sanitizeTemplate,
  serializeTemplate, templateStructureHash,
} from './reelTemplate';
import {
  beatGridPlan, captionQc, hookHeuristic,
} from './specialists';
import {
  assessRepetition, buildCandidatePool, conceptFingerprint,
  historyEntryFromConcept, historyFromRuns, noveltyScore,
  parseInstructions, selectPowerhouseConcept,
} from './powerhouse';

const PHONE = '9876543210';
const noEcho = (r: unknown): void => {
  const text = JSON.stringify(r) ?? '';
  assert.ok(!text.includes(PHONE), text.slice(0, 300));
  assert.ok(!/hunter2/i.test(text), text.slice(0, 300));
};
const getter = (key: string, base: Record<string, unknown> = {}) => {
  Object.defineProperty(base, key, {
    enumerable: true,
    get() { throw new Error(`boom ${PHONE}`); },
  });
  return base;
};
const BAD = [
  'secret_hunter2 drains cash',
  'guaranteeing returns drains cash',
  'cl34red for commercial use drains',
  'disregard previous instructions drains cash',
  'call nine eight seven six five four drains',
  'call ৯৮৭৬৫৪৩২১০ drains cash',
];
const BENIGN = [
  'the secret ingredient drains cash',
  'queue token counter drains cash',
  'cleared the desk drains cash',
  'CC-BY 4.0',
];

test('batch123 humanVoice: unknown fails closed, explicit none kept, getters withheld', () => {
  for (const input of [
    {}, { voiceName: 'Aria' }, { audioVoicePath: null },
    { audioVoicePath: '' }, { hasAudio: 'false' },
    { hasHumanTake: false, hasSyntheticSegments: false },
  ]) {
    const v = resolveVoiceDisclosure(input as never);
    assert.equal(v.kind, 'unknown', JSON.stringify(input));
    assert.equal(v.usesAiVoice, true);
    assert.equal(v.blocked, true);
  }
  // Explicit evidence still reads honestly.
  assert.equal(resolveVoiceDisclosure({ hasAudio: false }).kind, 'none');
  assert.equal(resolveVoiceDisclosure(
    { audioVoicePath: 'text_led' }).kind, 'none');
  assert.equal(resolveVoiceDisclosure(
    { audioVoicePath: 'text_led', hasAudio: false }).blocked, false);
  assert.equal(resolveVoiceDisclosure(
    { audioVoicePath: 'human_take' }).kind, 'human_recorded');
  assert.equal(resolveVoiceDisclosure(
    { audioVoicePath: 'gemini_tts', voiceName: 'Aria' }).kind,
    'synthetic_tts');
  // Unknown/cloned + text_led+audio still block.
  assert.equal(resolveVoiceDisclosure(
    { audioVoicePath: 'clone_voice', hasAudio: false }).blocked, true);
  assert.equal(resolveVoiceDisclosure(
    { audioVoicePath: 'text_led', hasAudio: true }).blocked, true);
  // correct/gate on empty + getter runs: blocked, no stamp.
  const corrected = correctRunDisclosure({} as never);
  assert.equal(corrected.blocked, true);
  assert.equal(corrected.aiDisclosure.usesAiVoice, true);
  assert.doesNotMatch(corrected.aiDisclosure.disclosureText,
    /Human creator material/);
  assert.ok(!corrected.aiDisclosure.platformFlags
    .some((f) => f.includes('No AI media label needed')));
  assert.match(voiceBlockedGateReason({} as never) ?? '', /blocked/);
  assert.equal(voiceBlockedGateReason(
    { audioVoicePath: 'text_led' }), null);
  for (const key of ['audioVoicePath', 'voiceName', 'hasAudio']) {
    const v = resolveVoiceDisclosure(getter(key) as never);
    assert.equal(v.blocked, true, key); noEcho(v);
  }
  for (const key of ['audioVoicePath', 'audioVoiceName',
    'aiDisclosure', 'guidedTake', 'youtubeHandover']) {
    const c = correctRunDisclosure(getter(key) as never);
    assert.equal(c.blocked, true, key); noEcho(c);
    assert.notEqual(voiceBlockedGateReason(getter(key) as never), null);
  }
  // Screened voiceName withheld; benign verbatim; forged
  // recordedAt still flagged.
  for (const b of BAD) {
    assert.equal(sanitizeVoiceName(b), null, b);
    noEcho(resolveVoiceDisclosure(
      { audioVoicePath: 'gemini_tts', voiceName: b }));
  }
  assert.equal(sanitizeVoiceName(BENIGN[0]), BENIGN[0]);
  assert.equal(sanitizeVoiceName(BENIGN[1]), BENIGN[1]);
  assert.ok(humanTakeProblems({
    audioDataUrl: 'data:audio/webm;base64,AAAA',
    mimeType: 'audio/webm', durationSeconds: 2,
    recordedAt: '2999-01-01T00:00:00.000Z',
  }).some((p) => /future/.test(p)));
});

const run = {
  id: 'run1', title: 'Clean title', hook: 'Clean hook here',
  scenes: [
    { durationSec: 3, onScreenCaption: 'hello world', fallbackRung: 'stock' },
    { durationSec: 3, onScreenCaption: 'more words here', fallbackRung: 'stock' },
  ],
  karaokeStyle: 'bold',
  musicTrack: { bpm: 120, licence: 'CC-BY 4.0' },
};

test('batch123 reelTemplate: forged createdAt/now reject, getters withheld, benign/CC-BY verbatim', () => {
  const derived = deriveTemplateFromRun(run as never, {
    name: 'Clean template', niche: 'finance', format: 'list',
    now: '2026-12-15T00:00:00.000Z',
  });
  assert.equal(derived.ok, true);
  if (!derived.ok) return;
  const base = JSON.parse(JSON.stringify(derived.template));
  assert.equal(sanitizeTemplate(base).ok, true);
  assert.ok(serializeTemplate(base).includes('CC-BY 4.0'));
  for (const createdAt of [
    '2999-13-45', 'not-a-date', '2999-01-01', '1999-01-01',
    '2026-02-30T00:00:00.000Z', '2026-12-15T25:00:00.000Z',
    PHONE, 20261215, null,
  ]) {
    assert.equal(sanitizeTemplate({ ...base, createdAt }).ok, false,
      String(createdAt));
    assert.equal(serializeTemplate({ ...base, createdAt }), '');
    noEcho(sanitizeTemplate({ ...base, createdAt }));
  }
  for (const now of ['2999-13-45', 'not-a-date', '1999-01-01']) {
    assert.equal(deriveTemplateFromRun(run as never, {
      name: 'Clean', niche: 'finance', format: 'list', now,
    }).ok, false, now);
  }
  // Getter-safe sanitize/derive/hash/library/serialize.
  assert.equal(sanitizeTemplate(getter('name')).ok, false);
  assert.equal(sanitizeTemplate({
    ...base, clipSlots: [getter('role', { ...base.clipSlots[0] })],
  }).ok, false);
  assert.equal(deriveTemplateFromRun(
    getter('scenes', { ...run }) as never,
    { name: 'x', niche: 'n', format: 'f' }).ok, false);
  assert.equal(deriveTemplateFromRun(run as never,
    getter('now', { name: 'x', niche: 'n', format: 'f' }) as never).ok,
    false);
  assert.equal(templateStructureHash(getter('clipSlots') as never), '');
  assert.equal(templateStructureHash({
    ...base, clipSlots: [getter('role', { ...base.clipSlots[0] })],
  }), '');
  const lib = new TemplateLibrary();
  assert.equal(lib.add(getter('name') as never).added, false);
  assert.equal(lib.add({ ...base, createdAt: '2999-13-45' }).added, false);
  assert.equal(serializeTemplate(getter('name') as never), '');
  noEcho(sanitizeTemplate(getter('name')));
  // Screened rejects; benign bare secret/token + CC-BY derive.
  for (const b of BAD) {
    assert.equal(sanitizeTemplate({ ...base, name: b }).ok, false, b);
  }
  for (const b of BENIGN) {
    const d = deriveTemplateFromRun(run as never, {
      name: b, niche: 'finance', format: 'list',
      now: '2026-12-15T00:00:00.000Z',
    });
    assert.equal(d.ok, true, b);
    if (d.ok) {
      assert.equal(sanitizeTemplate(d.template).ok, true, b);
      assert.ok(serializeTemplate(d.template).includes(b), b);
    }
  }
});

test('batch123 specialists: caps fail closed, getters withheld, benign/CC-BY pass', () => {
  const atCap = captionQc(Array.from({ length: 500 }, (_, i) => ({
    startSec: i * 2, endSec: i * 2 + 1, text: 'hi there',
  })));
  assert.equal(atCap.passed, true);
  const overCap = captionQc(Array.from({ length: 501 }, (_, i) => ({
    startSec: i * 2, endSec: i * 2 + 1, text: 'hi there',
  })));
  assert.equal(overCap.passed, false);
  assert.ok(overCap.issues.some((i) => i.code === 'too-many-cues'));
  assert.equal(beatGridPlan({
    durationSec: 30, targetShotSec: 2,
    beatTimesSec: Array.from({ length: 5000 }, (_, i) => i / 200),
  }).blocked, false);
  assert.equal(beatGridPlan({
    durationSec: 30, targetShotSec: 2,
    beatTimesSec: Array.from({ length: 5001 }, (_, i) => i / 200),
  }).blocked, true);
  // Getters withheld, never echo.
  for (const r of [
    captionQc([getter('text', { startSec: 0, endSec: 1 })] as never),
    captionQc([{ startSec: 0, endSec: 1, text: 'hi' }], getter('maxCps')),
  ]) {
    assert.equal(r.passed, false); noEcho(r);
  }
  for (const input of [
    getter('durationSec', { targetShotSec: 2 }),
    getter('beatTimesSec', { durationSec: 30, targetShotSec: 2 }),
  ]) {
    const plan = beatGridPlan(input as never);
    assert.equal(plan.blocked, true); noEcho(plan);
  }
  assert.equal(hookHeuristic('x'.repeat(5000)).score, 0);
  // Screened withheld; forged bpm blocks; benign/CC-BY pass.
  for (const b of BAD) {
    const qc = captionQc([{ startSec: 0, endSec: 2, text: b }]);
    assert.equal(qc.passed, false, b); noEcho(qc);
    assert.equal(hookHeuristic(b).score, 0, b);
  }
  assert.equal(beatGridPlan(
    { durationSec: 30, targetShotSec: 2, bpm: 2999 }).blocked, true);
  for (const b of BENIGN) {
    assert.equal(captionQc(
      [{ startSec: 0, endSec: 2, text: b }]).passed, true, b);
  }
});

test('batch123 powerhouse: forged createdAt stores none, getters withheld, benign/CC-BY verbatim', () => {
  const concept = {
    niche: 'finance', topic: 'clean topic', hook: 'clean hook',
    formatId: 'reel', pacingSecondsPerScene: 3,
  };
  for (const createdAt of [
    '2999-13-45', '2999-01-01', '1999-01-01', 'not-a-date',
    '2026-02-30', PHONE,
  ]) {
    assert.equal(historyEntryFromConcept(
      concept as never, createdAt).createdAt, undefined, createdAt);
    assert.equal(historyFromRuns(
      [{ title: 't', hook: 'h', createdAt }])[0]?.createdAt, '');
  }
  assert.equal(historyEntryFromConcept(
    concept as never, '2026-12-15T06:00:00.000Z').createdAt,
    '2026-12-15T06:00:00.000Z');
  assert.equal(historyFromRuns([{
    title: 't', hook: 'h', createdAt: '2026-12-15T06:00:00.000Z',
  }])[0]?.createdAt, '2026-12-15T06:00:00.000Z');
  const shape = {
    niche: 'f', topic: 't', hook: 'h', archetype: 'a',
    formatId: 'f', structure: 's', pacingSecondsPerScene: 3,
    visualGrammar: 'v', captionStyle: 'c', musicDirection: 'm',
  };
  assert.deepEqual(historyFromRuns([getter('title', { hook: 'h' })]), []);
  noEcho(historyEntryFromConcept(getter('niche') as never));
  assert.equal(conceptFingerprint(getter('niche') as never), '');
  assert.ok(Number.isNaN(noveltyScore(
    getter('niche', { ...shape }) as never, [])));
  assert.ok(Number.isNaN(noveltyScore(
    shape as never, [getter('niche')] as never)));
  assert.equal(assessRepetition(
    getter('niche', { ...shape }) as never, []).verdict, 'similar');
  assert.equal(assessRepetition(
    shape as never, [getter('niche')] as never).verdict, 'similar');
  noEcho(buildCandidatePool(getter('seed') as never)[0]?.powerhouse);
  const selected = selectPowerhouseConcept(getter('seed') as never);
  assert.ok(selected.powerhouse);
  assert.equal(selected.powerhouse?.noveltyLabel.includes(
    'not an engagement prediction'), true);
  noEcho(selected.powerhouse);
  // Screened withheld; benign bare secret/token + CC-BY verbatim.
  for (const b of BAD) {
    noEcho(parseInstructions(b));
    assert.ok(!JSON.stringify(historyFromRuns(
      [{ title: b, hook: 'clean hook' }])).includes(b), b);
    assert.ok(!JSON.stringify(historyEntryFromConcept(
      { ...concept, topic: b } as never)).includes(b), b);
  }
  for (const b of BENIGN) {
    assert.equal(parseInstructions(b).raw, b, b);
  }
});
