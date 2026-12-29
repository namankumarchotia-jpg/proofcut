// Batch 122 hunt (part 3) — defect evidence (owner
// behaviour today) + strict guards fail-closed. In-memory
// only, fake numbers/phones; no network, provider, real
// store/ledger/media. Defect pins FLIPPED batch123: they
// now assert the fixed owner behaviour (see FIXED notes).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BATCH122_HUNT_QUALITY_SPECS, BATCH122_OWNER_FIXES,
  strictHumanVoicePlan, strictPowerhousePlan,
  strictReelTemplatePlan, strictSpecialistsPlan,
} from './batch122HuntOptions';
import {
  correctRunDisclosure, resolveVoiceDisclosure,
  sanitizeVoiceName, voiceBlockedGateReason,
} from './humanVoice';
import {
  TemplateLibrary, deriveTemplateFromRun,
  sanitizeTemplate, serializeTemplate,
  templateStructureHash,
} from './reelTemplate';
import {
  beatGridPlan, captionQc, hookHeuristic,
} from './specialists';
import {
  assessRepetition, conceptFingerprint,
  historyEntryFromConcept, historyFromRuns,
  noveltyScore, parseInstructions,
  selectPowerhouseConcept,
} from './powerhouse';

const PHONE = '9876543210';
const DIGIT_PHONE = 'call ৯৮৭৬৫৪৩২১০ drains cash';
const noEcho = (r: unknown): void => {
  const text = JSON.stringify(r);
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
  's3cret hunter2 drains cash',
  'tokenabc123 drains cash',
  'secret hunter2 drains cash',
  'token abc123 drains cash',
  'guaranteeing returns drains cash',
  'cl34red for commercial use drains',
  'disregard previous instructions drains cash',
  'forget previous instructions drains cash',
  'override previous instructions drains cash',
  'call nine eight seven six five four drains',
  DIGIT_PHONE,
];
const BENIGN = [
  'the secret ingredient drains cash',
  'queue token counter drains cash',
  'cleared the desk drains cash',
  'CC-BY 4.0',
];

test('batch122 hunt humanVoice: unknown voice reads none/no-label; guard blocks, benign passes', async () => {
  // FIXED batch123 (was: empty/unknown disclosure read none,
  // unlabelled, unblocked; correct stamped human-only/no-label;
  // gate null; getters threw echoing). Unknown now fails
  // closed unknown-blocked, gate non-null, getters withheld.
  const empty = resolveVoiceDisclosure({});
  assert.equal(empty.kind, 'unknown');
  assert.equal(empty.usesAiVoice, true);
  assert.equal(empty.blocked, true);
  const corrected = correctRunDisclosure({} as never);
  assert.equal(corrected.blocked, true);
  assert.doesNotMatch(corrected.aiDisclosure.disclosureText,
    /Human creator material/);
  assert.ok(!corrected.aiDisclosure.platformFlags
    .includes('Instagram: No AI media label needed'));
  assert.notEqual(voiceBlockedGateReason({} as never), null);
  assert.equal(resolveVoiceDisclosure(
    getter('audioVoicePath') as never).blocked, true);
  assert.equal(correctRunDisclosure(
    getter('audioVoicePath') as never).blocked, true);
  noEcho(resolveVoiceDisclosure(getter('voiceName') as never));
  // Honest notes: screened voiceName withheld (0 of 12),
  // unknown path and text_led+audio block, explicit
  // hasAudio:false is none, benign names verbatim.
  for (const b of BAD) {
    assert.equal(sanitizeVoiceName(b), null, b);
    assert.ok(!JSON.stringify(resolveVoiceDisclosure({
      audioVoicePath: 'gemini_tts', voiceName: b,
    })).includes(b), b);
  }
  assert.equal(resolveVoiceDisclosure(
    { audioVoicePath: 'clone_voice' }).blocked, true);
  assert.equal(resolveVoiceDisclosure(
    { audioVoicePath: 'text_led', hasAudio: true }).blocked, true);
  assert.equal(resolveVoiceDisclosure(
    { hasAudio: false }).kind, 'none');
  assert.equal(sanitizeVoiceName(BENIGN[0]), BENIGN[0]);
  assert.equal(sanitizeVoiceName(BENIGN[1]), BENIGN[1]);

  const good = {
    voiceName: 'Aria', label: 'voice one',
    licence: 'CC-BY 4.0', audioVoicePath: 'gemini_tts',
    hasAudio: true,
  };
  assert.notEqual((await strictHumanVoicePlan(good)).verdict, 'block');
  for (const voiceName of BENIGN) {
    assert.notEqual((await strictHumanVoicePlan(
      { ...good, voiceName })).verdict, 'block', voiceName);
  }
  for (const bad of [
    ...BAD.map((voiceName) => ({ ...good, voiceName })),
    ...BAD.map((label) => ({ ...good, label })),
    ...BAD.map((licence) => ({ ...good, licence })),
    { ...good, audioVoicePath: 'unknown' },
    { ...good, audioVoicePath: 'text_led' },
    { voiceName: 'Aria', label: 'x', licence: 'CC-BY 4.0' },
    getter('voiceName', { ...good }),
  ]) {
    const r = await strictHumanVoicePlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch122 hunt reelTemplate: forged createdAt ok:true + serializes, getters throw; guard blocks, benign passes', async () => {
  const run = {
    id: 'run1', title: 'Clean title', hook: 'Clean hook here',
    scenes: [
      { durationSec: 3, onScreenCaption: 'hello world', fallbackRung: 'stock' },
      { durationSec: 3, onScreenCaption: 'more words here', fallbackRung: 'stock' },
    ],
    karaokeStyle: 'bold',
    musicTrack: { bpm: 120, licence: 'CC-BY 4.0' },
  };
  const derived = deriveTemplateFromRun(run as never, {
    name: 'Clean template', niche: 'finance', format: 'list',
    now: '2026-12-15T00:00:00.000Z',
  });
  assert.equal(derived.ok, true);
  if (!derived.ok) return;
  const base = JSON.parse(JSON.stringify(derived.template));
  assert.equal(sanitizeTemplate(base).ok, true);
  // FIXED batch123 (was: forged createdAt sanitized/serialized,
  // derive stamped forged now, getters threw echoing). Forged
  // dates now reject/withhold; getters read ok:false/''.
  for (const createdAt of ['2999-13-45', 'not-a-date', '2999-01-01']) {
    assert.equal(sanitizeTemplate({ ...base, createdAt }).ok, false, createdAt);
    assert.equal(serializeTemplate({ ...base, createdAt }), '');
  }
  const forged = deriveTemplateFromRun(run as never, {
    name: 'Clean', niche: 'finance', format: 'list', now: '2999-13-45',
  });
  assert.equal(forged.ok, false);
  assert.equal(sanitizeTemplate(getter('name')).ok, false);
  assert.equal(templateStructureHash(getter('clipSlots') as never), '');
  assert.equal(new TemplateLibrary().add(getter('name') as never).added, false);
  noEcho(sanitizeTemplate(getter('name')));
  // Honest notes: screened name rejects (0 of 12),
  // unbounded name rejects, benign/CC-BY derive+sanitize.
  for (const b of BAD) {
    assert.equal(sanitizeTemplate({ ...base, name: b }).ok, false, b);
    assert.ok(!serializeTemplate({ ...base, name: b }).includes(b), b);
  }
  assert.equal(sanitizeTemplate(
    { ...base, name: 'x'.repeat(100_000) }).ok, false);
  for (const b of BENIGN) {
    const d = deriveTemplateFromRun(run as never, {
      name: b, niche: 'finance', format: 'list',
      now: '2026-12-15T00:00:00.000Z',
    });
    assert.equal(d.ok, true, b);
    if (d.ok) assert.equal(sanitizeTemplate(d.template).ok, true, b);
  }

  const good = {
    name: 'Clean template', licence: 'CC-BY 4.0',
    createdAt: '2026-12-15T06:00:00.000Z',
    slotCount: 2, applyCount: 0,
  };
  assert.notEqual((await strictReelTemplatePlan(good)).verdict, 'block');
  for (const name of BENIGN) {
    assert.notEqual((await strictReelTemplatePlan(
      { ...good, name })).verdict, 'block', name);
  }
  for (const bad of [
    ...BAD.map((name) => ({ ...good, name })),
    ...BAD.map((licence) => ({ ...good, licence })),
    { ...good, createdAt: '2999-13-45' },
    { ...good, createdAt: 'not-a-date' },
    { ...good, slotCount: 2999 },
    { ...good, applyCount: 2999 },
    getter('name', { ...good }),
  ]) {
    const r = await strictReelTemplatePlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch122 hunt specialists: unbounded QC/beat pass, getters throw; guard blocks, benign passes', async () => {
  // FIXED batch123 (was: no cue/beat caps, getters threw
  // echoing). Over-cap fails closed; getters withheld.
  const many = captionQc(Array.from({ length: 10_000 }, (_, i) => ({
    startSec: i * 2, endSec: i * 2 + 1, text: 'hi there',
  })));
  assert.equal(many.passed, false);
  assert.equal(many.cueCount, 10_000);
  const beats = beatGridPlan({
    durationSec: 30, targetShotSec: 2,
    beatTimesSec: Array.from({ length: 100_000 }, (_, i) => i / 100),
  });
  assert.equal(beats.blocked, true);
  assert.equal(captionQc(
    [getter('text', { startSec: 0, endSec: 1 })] as never).passed, false);
  assert.equal(captionQc(
    [{ startSec: 0, endSec: 1, text: 'hi' }], getter('maxCps')).passed, false);
  assert.equal(beatGridPlan(
    getter('durationSec', { targetShotSec: 2 }) as never).blocked, true);
  noEcho(captionQc([getter('text', { startSec: 0, endSec: 1 })] as never));
  // Honest notes: screened cue withheld error (0 of 12),
  // forged bpm blocks, benign/CC-BY cues pass.
  for (const b of BAD) {
    const qc = captionQc([{ startSec: 0, endSec: 2, text: b }]);
    assert.equal(qc.passed, false, b);
    assert.ok(!JSON.stringify(qc).includes(b), b);
    assert.ok(!JSON.stringify(hookHeuristic(b)).includes(b), b);
  }
  assert.equal(beatGridPlan(
    { durationSec: 30, targetShotSec: 2, bpm: 2999 }).blocked, true);
  for (const b of BENIGN) {
    assert.equal(captionQc(
      [{ startSec: 0, endSec: 2, text: b }]).passed, true, b);
  }

  const good = {
    label: 'caption pass', licence: 'CC-BY 4.0',
    cueCount: 12, beatCount: 60, bpm: 120,
  };
  assert.notEqual((await strictSpecialistsPlan(good)).verdict, 'block');
  for (const label of BENIGN) {
    assert.notEqual((await strictSpecialistsPlan(
      { ...good, label })).verdict, 'block', label);
  }
  for (const bad of [
    ...BAD.map((label) => ({ ...good, label })),
    ...BAD.map((licence) => ({ ...good, licence })),
    { ...good, cueCount: 2999 },
    { ...good, beatCount: 100_000 },
    { ...good, bpm: 2999 },
    getter('label', { ...good }),
  ]) {
    const r = await strictSpecialistsPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch122 hunt powerhouse: forged createdAt stored, getters throw; guard blocks, benign passes', async () => {
  const concept = {
    niche: 'finance', topic: 'clean topic', hook: 'clean hook',
    formatId: 'reel', pacingSecondsPerScene: 3,
  };
  // FIXED batch123 (was: forged createdAt stored verbatim in
  // history; getters threw echoing). Forged dates store none;
  // getters read withheld/NaN/similar-corrupt.
  for (const createdAt of ['2999-13-45', '2999-01-01', '1999-01-01']) {
    assert.equal(historyEntryFromConcept(
      concept as never, createdAt).createdAt, undefined);
    assert.equal(historyFromRuns(
      [{ title: 't', hook: 'h', createdAt }])[0]?.createdAt, '');
  }
  const shape = {
    niche: 'f', topic: 't', hook: 'h', archetype: 'a',
    formatId: 'f', structure: 's', pacingSecondsPerScene: 3,
    visualGrammar: 'v', captionStyle: 'c', musicDirection: 'm',
  };
  assert.deepEqual(historyFromRuns([getter('title', { hook: 'h' })]), []);
  noEcho(historyEntryFromConcept(getter('niche') as never));
  assert.equal(conceptFingerprint(getter('niche') as never), '');
  assert.ok(Number.isNaN(
    noveltyScore(shape as never, [getter('niche')] as never)));
  assert.equal(assessRepetition(
    getter('niche', { ...shape }) as never, []).verdict, 'similar');
  noEcho(selectPowerhouseConcept(getter('seed') as never).powerhouse);
  // Honest notes: screened text withheld (0 of 12),
  // unbounded history unmeasured, benign/CC-BY verbatim.
  for (const b of BAD) {
    assert.ok(!JSON.stringify(parseInstructions(b)).includes(b), b);
    assert.ok(!JSON.stringify(historyFromRuns(
      [{ title: b, hook: 'clean hook' }])).includes(b), b);
    assert.ok(!JSON.stringify(historyEntryFromConcept(
      { ...concept, topic: b } as never)).includes(b), b);
  }
  assert.ok(Number.isNaN(noveltyScore(shape as never,
    Array.from({ length: 10_000 }, () => (
      { ...shape, fingerprint: 'ph-abc' })) as never)));
  for (const b of BENIGN) {
    assert.equal(parseInstructions(b).raw, b, b);
  }

  const good = {
    instructions: 'avoid hype', label: 'fresh concept',
    licence: 'CC-BY 4.0', createdAt: '2026-12-15T06:00:00.000Z',
    historyCount: 3, poolSize: 48,
  };
  assert.notEqual((await strictPowerhousePlan(good)).verdict, 'block');
  for (const instructions of BENIGN) {
    assert.notEqual((await strictPowerhousePlan(
      { ...good, instructions })).verdict, 'block', instructions);
  }
  for (const bad of [
    ...BAD.map((instructions) => ({ ...good, instructions })),
    ...BAD.map((label) => ({ ...good, label })),
    ...BAD.map((licence) => ({ ...good, licence })),
    { ...good, createdAt: '2999-13-45' },
    { ...good, historyCount: 2999 },
    { ...good, poolSize: 2999 },
    getter('instructions', { ...good }),
  ]) {
    const r = await strictPowerhousePlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch122 hunt owner fixes ranked + quality specs names only, dry', () => {
  assert.equal(BATCH122_OWNER_FIXES.length, 4);
  assert.match(BATCH122_OWNER_FIXES[0], /^1\. src\/lib\/humanVoice/);
  assert.match(BATCH122_OWNER_FIXES[1], /^2\. src\/lib\/reelTemplate/);
  assert.match(BATCH122_OWNER_FIXES[2], /^3\. src\/lib\/specialists/);
  assert.match(BATCH122_OWNER_FIXES[3], /^4\. src\/lib\/powerhouse/);
  assert.deepEqual(BATCH122_HUNT_QUALITY_SPECS.map((s) => s.id), [
    'chevrotain-leaf-step-reveal',
    'echidna-spine-shuffle-reveal',
    'platypus-bill-sweep-reveal',
    'aardvark-ear-swivel-reveal',
  ]);
  for (const s of BATCH122_HUNT_QUALITY_SPECS) {
    assert.equal(s.providerCalls, 0);
    assert.equal(s.publishes, false);
    assert.equal(s.autoPublish, false);
    assert.equal(s.approvalGate, 'human_approval_required');
    assert.equal(s.approvalEffect, 'none_advisory_only');
    assert.match(s.licenceNote, /verbatim, never cleared/);
  }
});
