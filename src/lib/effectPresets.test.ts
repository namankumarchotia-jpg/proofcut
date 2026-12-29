import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EFFECT_PRESETS,
  isValidTechniqueParams,
  presetToRecipe,
  recipeToPresetState,
} from './effectPresets';

test('batch47: EFFECT_PRESETS deep-frozen, mutation cannot redefine a match', () => {
  assert.ok(Object.isFrozen(EFFECT_PRESETS));
  for (const preset of EFFECT_PRESETS) {
    assert.ok(Object.isFrozen(preset), preset.id);
    assert.ok(Object.isFrozen(preset.step), preset.id);
    assert.ok(Object.isFrozen(preset.step.params), preset.id);
  }
  const zoom = EFFECT_PRESETS[0];
  assert.throws(() => {
    (zoom.step.params as { toScale: number }).toScale = 9;
  });
  assert.equal(recipeToPresetState({
    techniqueId: 'zoom_keyframes',
    params: { fromScale: 1, toScale: 1.15, easing: 'ease_in_out', anchor: 'subject' },
    source: 'code',
  }).presetId, 'slow-push-in');
});

test('batch47: presetToRecipe validates params against the preset technique', () => {
  const zoom = EFFECT_PRESETS.find((p) => p.id === 'slow-push-in')!;
  const caption = EFFECT_PRESETS.find((p) => p.id === 'karaoke-captions')!;
  const cut = EFFECT_PRESETS.find((p) => p.id === 'beat-cut')!;
  const ramp = EFFECT_PRESETS.find((p) => p.id === 'speed-ramp-in')!;
  // Caption params must not ride a zoom preset.
  assert.equal(presetToRecipe(zoom, caption.step.params), null);
  // Garbage values never become a manual recipe.
  assert.equal(presetToRecipe(ramp, { startSpeed: -1, endSpeed: 1, rampAt: 'start' }), null);
  assert.equal(presetToRecipe(ramp, { startSpeed: 1.8, endSpeed: 1, rampAt: 'whenever' } as never), null);
  assert.equal(presetToRecipe(cut, { kind: 'cut', durationMs: -5, onBeat: true }), null);
  assert.equal(presetToRecipe(cut, { kind: 'cut', durationMs: 0, onBeat: 'false' } as never), null);
  assert.equal(presetToRecipe(cut, { kind: 'cut', durationMs: 250, onBeat: true }), null);
  assert.equal(presetToRecipe(zoom, { fromScale: Number.NaN, toScale: 1.2, easing: 'linear', anchor: 'centre' }), null);
  // Forged/unknown preset and null degrade, never throw.
  assert.equal(presetToRecipe({ ...zoom, id: 'forged' }, zoom.step.params), null);
  assert.equal(presetToRecipe(null as never, zoom.step.params), null);
  assert.equal(presetToRecipe(zoom, null as never), null);
  // Valid tweaks still work and are cloned.
  const params = { fromScale: 1, toScale: 1.2, easing: 'ease_out' as const, anchor: 'centre' as const };
  const step = presetToRecipe(zoom, params);
  assert.deepEqual(step, { techniqueId: 'zoom_keyframes', params, source: 'manual' });
  params.toScale = 1.9;
  assert.equal((step!.params as typeof params).toScale, 1.2);
});

test('batch47: recipeToPresetState matches order-insensitively, null degrades', () => {
  const reordered = JSON.parse(
    '{"anchor":"subject","easing":"ease_in_out","toScale":1.15,"fromScale":1}',
  );
  assert.equal(recipeToPresetState({
    techniqueId: 'zoom_keyframes', params: reordered, source: 'code',
  }).presetId, 'slow-push-in');
  // Valid custom params: no preset, params cloned through.
  const custom = recipeToPresetState({
    techniqueId: 'speed_ramp',
    params: { startSpeed: 2, endSpeed: 0.5, rampAt: 'middle' },
    source: 'manual',
  });
  assert.equal(custom.presetId, null);
  assert.deepEqual(custom.params, { startSpeed: 2, endSpeed: 0.5, rampAt: 'middle' });
  // Null/garbage degrade instead of throwing or echoing invalid params.
  assert.deepEqual(recipeToPresetState(null as never), { presetId: null, params: null });
  assert.deepEqual(recipeToPresetState(undefined as never), { presetId: null, params: null });
  assert.deepEqual(recipeToPresetState({
    techniqueId: 'transition',
    params: { kind: 'crossfade', durationMs: 250, onBeat: 'false' } as never,
    source: 'code',
  }), { presetId: null, params: null });
  assert.equal(isValidTechniqueParams('nope', {}), false);
  assert.equal(isValidTechniqueParams('caption_style', {
    style: 'static', wordsPerLine: 4.5, position: 'centre', highlightColour: 'white',
  }), false);
});
