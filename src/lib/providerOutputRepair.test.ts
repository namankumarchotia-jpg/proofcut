import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeCritiqueOutput,
  normalizeStage2Output,
  parseModelJsonObject,
} from './providerOutputRepair';

test('parseModelJsonObject passes clean JSON through with no repairs', () => {
  const r = parseModelJsonObject<{ a: number }>('{"a": 1}');
  assert.equal(r.ok, true);
  assert.equal(r.value?.a, 1);
  assert.deepEqual(r.repairs, []);
});

test('parseModelJsonObject repairs fences, prose, trailing commas and unquoted keys', () => {
  const r = parseModelJsonObject<{ hook: string; scenes: unknown[] }>(
    'Here is your script:\n```json\n{hook: "rent ate my salary", scenes: [1, 2,],}\n```\nHope that helps!'
  );
  assert.equal(r.ok, true);
  assert.equal(r.value?.hook, 'rent ate my salary');
  assert.deepEqual(r.value?.scenes, [1, 2]);
  assert.ok(r.repairs.length >= 2);
});

test('parseModelJsonObject repairs single quotes and Python literals without touching string contents', () => {
  const r = parseModelJsonObject<{ hook: string; ok: boolean; note: null }>(
    "{'hook': 'it\\'s 12:30 am, {not json}', 'ok': True, 'note': None}"
  );
  assert.equal(r.ok, true);
  assert.equal(r.value?.hook, "it's 12:30 am, {not json}");
  assert.equal(r.value?.ok, true);
  assert.equal(r.value?.note, null);
});

test('parseModelJsonObject repairs truncated JSON by closing structure only', () => {
  const r = parseModelJsonObject<{ hook: string; scenes: Array<{ caption: string }> }>(
    '{"hook": "salary day trap", "scenes": [{"caption": "rent first"'
  );
  assert.equal(r.ok, true);
  assert.equal(r.value?.hook, 'salary day trap');
  assert.equal(r.value?.scenes[0].caption, 'rent first');
  assert.ok(r.repairs.some((n) => n.includes('truncated')));
});

test('parseModelJsonObject escapes raw line breaks inside strings', () => {
  const r = parseModelJsonObject<{ caption: string }>('{"caption": "line one\nline two"}');
  assert.equal(r.ok, true);
  assert.equal(r.value?.caption, 'line one\nline two');
});

test('parseModelJsonObject reports unrecoverable output instead of throwing or inventing', () => {
  for (const raw of ['', 'no json here at all', '[1,2,3]', '{"a": }']) {
    const r = parseModelJsonObject(raw);
    assert.equal(r.ok, false, raw);
    assert.equal(r.value, undefined);
  }
});

test('normalizeStage2Output coerces aliases, wrapper envelope and numeric text fields', () => {
  const out = normalizeStage2Output({
    result: {
      hook: 'rent ate my salary',
      caption: 'posted at 12:40 am.\nstill showed up.',
      scenes: [
        { caption: 'rent first', voiceover: 'rent leaves before food does', visual: 'phone banking app', concreteNouns: 'phone rent' },
        { onScreenCaption: 42, voiceoverLine: 'then the metro card' },
      ],
      usedCreatorMaterialIds: 'mat-1',
    },
  });
  assert.equal(out.usable, true);
  assert.equal(out.title, 'rent ate my salary'); // filled from hook, labelled
  assert.equal(out.scenes.length, 2);
  assert.equal(out.scenes[0].onScreenCaption, 'rent first');
  assert.equal(out.scenes[1].onScreenCaption, '42');
  assert.deepEqual(out.scenes[0].concreteNouns, ['phone', 'rent']);
  assert.deepEqual(out.usedCreatorMaterialIds, ['mat-1']);
  assert.ok(out.repairs.some((n) => n.includes('envelope')));
  assert.ok(out.repairs.some((n) => n.includes('one caption instead of three')));
});

test('normalizeStage2Output missing council is flagged, never invented, draft still usable', () => {
  const out = normalizeStage2Output({
    title: 't',
    hook: 'rent ate my salary',
    scenes: [{ onScreenCaption: 'rent first', voiceoverLine: 'rent leaves first' }],
  });
  assert.equal(out.usable, true);
  assert.equal(out.councilMissing, true);
  assert.deepEqual(out.council, []);
  assert.ok(out.repairs.some((n) => n.includes('council was missing')));
});

test('normalizeStage2Output derives missing caption from spoken line, never object labels (batch 14F)', () => {
  const out = normalizeStage2Output({
    hook: 'rent ate my salary',
    scenes: [
      { voiceoverLine: 'the rent leaves before the food money does', concreteNouns: ['rent', 'phone'] },
      { onScreenCaption: 'metro card math', concreteNouns: [] },
      { visualDescription: 'empty fridge light' },
    ],
  });
  assert.equal(out.usable, true);
  assert.equal(out.scenes.length, 2); // scene with neither caption nor voice dropped
  assert.notEqual(out.scenes[0].onScreenCaption, 'rent · phone'); // object-label fallback killed
  assert.ok(!out.scenes[0].onScreenCaption.includes('·'));
  assert.ok(out.scenes[0].voiceoverLine.toLowerCase().includes(out.scenes[0].onScreenCaption.toLowerCase().split(' ')[0]));
  assert.notEqual(out.scenes[0].onScreenCaption, out.scenes[0].voiceoverLine);
  assert.equal(out.scenes[1].voiceoverLine, ''); // text-led, caption not read aloud
});

test('normalizeStage2Output builds labelled text cards only from provider text when scenes are unusable', () => {
  const out = normalizeStage2Output({
    hook: 'rent ate my salary',
    captionQuiet11pm: 'salary day.\nrent day.\nsame day.',
    scenes: 'not-an-array',
  });
  assert.equal(out.usable, true);
  assert.ok(out.scenes.length >= 3);
  assert.ok(out.scenes.every((s) => s.visualIntent === 'textCard' && s.voiceoverLine === ''));
  assert.ok(out.repairs.some((n) => n.includes('text-card')));
});

test('normalizeStage2Output is unusable only when there is no script text to repair from', () => {
  for (const raw of [null, 'text', {}, { scenes: [] }, { council: [] }]) {
    const out = normalizeStage2Output(raw);
    assert.equal(out.usable, false, JSON.stringify(raw));
    assert.ok(out.unusableReason);
  }
});

test('normalizeCritiqueOutput reads numeric-string and nested scores', () => {
  const out = normalizeCritiqueOutput({
    scores: {
      hook2SecScore: '8/10',
      soundOffReadabilityScore: '7.5',
      voiceAuthenticityScore: 7,
      originalityVsSlopScore: 7,
      audioMatchScore: 7,
      nightComfortScore: 7,
    },
    summary: 'specific and quiet',
  });
  assert.equal(out.usable, true);
  assert.equal(out.scores.hook2SecScore, 8);
  assert.equal(out.strangerSummary, 'specific and quiet');
  assert.ok(out.repairs.length >= 2);
});

test('normalizeCritiqueOutput missing scores are reported, never defaulted', () => {
  const out = normalizeCritiqueOutput({ hook2SecScore: 9, soundOffReadabilityScore: 'great' });
  assert.equal(out.usable, false);
  assert.ok(out.missingScores.includes('soundOffReadabilityScore'));
  assert.equal(out.missingScores.length, 5);
  assert.equal(out.scores.voiceAuthenticityScore, undefined);
});
