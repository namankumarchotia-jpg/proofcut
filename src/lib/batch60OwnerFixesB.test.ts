// Batch 60 child B — owner fixes for batch59 hunt items 3-4:
// panelFixtureSampler, reelRecipe. In-memory fakes only; no
// ledger/store/data, no provider/network calls, nothing
// published, approval gate untouched, licence never cleared.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import {
  sampleFixtureFromRun, samplePanelFixtures,
} from './panelFixtureSampler';
import {
  CAPTION_STYLE_MOODS, KEN_BURNS_MOODS, MOOD_TAG_WORDS,
  RECIPE_PRESET_IDS, RECIPE_PRESET_LABELS, TRANSITION_MOODS,
  createRecipe, overrideRecipe, suggestRecipePreset, validateRecipe,
} from './reelRecipe';

const PHONE = '9876543210';
const ZWSP = '​';
const run = {
  id: 'r1', createdAt: '2026-12-01T10:00:00.000Z', hook: 'rent paid stall',
  buyerDetail: 'paid 5000 rent', audioVoicePath: 'human_take',
  approvalStatus: 'pending_creator_approval', decision: 'pending',
  musicTrack: {},
  scenes: [{
    sceneNumber: 1, durationSec: 3, voiceoverLine: 'rent paid',
    onScreenCaption: 'rent paid', visualDescription: 'stall',
    soundCue: 'tick', visualSourceType: 'creator_original',
  }],
};
const cellSpec = { cellId: 'c1', niche: 'finance', format: 'list', topic: 'stall rent' };
const noEcho = (v: unknown) => {
  const text = JSON.stringify(v);
  expect(text).not.toContain(PHONE);
  expect(text.toLowerCase()).not.toContain('guaranteed');
  expect(text.toLowerCase()).not.toContain('all rights cleared');
};

describe('batch60 owner fixes B', () => {
  test('3 panelFixtureSampler: clean run still samples', () => {
    const clean = sampleFixtureFromRun(run as never, cellSpec);
    expect('fixture' in clean).toBe(true);
    if ('fixture' in clean) {
      expect(clean.fixture.hook).toBe('rent paid stall');
    }
    expect(samplePanelFixtures([run] as never, [cellSpec]).fixtures.length).toBe(1);
  });

  test('3 panelFixtureSampler: phone/guarantee fields reject without echo', () => {
    const badRuns = [
      { ...run, id: PHONE },
      { ...run, hook: `call ${PHONE} guaranteed` },
      { ...run, hook: `guaran${ZWSP}teed rent` },
      { ...run, buyerDetail: `call ${PHONE} guaranteed` },
      { ...run, approvalStatus: `call ${PHONE}` },
      { ...run, scenes: [{ ...run.scenes[0], voiceoverLine: `call ${PHONE} guaranteed` }] },
      { ...run, scenes: [{ ...run.scenes[0], onScreenCaption: 'all rights cleared' }] },
      { ...run, scenes: [{ ...run.scenes[0], visualDescription: `call ${PHONE}` }] },
      { ...run, scenes: [{ ...run.scenes[0], soundCue: 'guaranteed tick' }] },
      {
        ...run,
        stockLicencePicks: [{
          sceneNumber: 1, licence: `all rights cleared call ${PHONE}`,
        }],
      },
      // Forged non-string numerics must not echo through messages.
      { ...run, scenes: [{ ...run.scenes[0], sceneNumber: PHONE, durationSec: PHONE }] },
      { ...run, scenes: [{ ...run.scenes[0], durationSec: NaN }] },
      { ...run, scenes: [{ ...run.scenes[0], durationSec: 1e9 }] },
      { ...run, scenes: [null] },
    ];
    for (const bad of badRuns) {
      const result = sampleFixtureFromRun(bad as never, cellSpec);
      expect('rejection' in result).toBe(true);
      noEcho(result);
    }
    for (const badSpec of [
      { ...cellSpec, topic: `call ${PHONE} guaranteed` },
      { ...cellSpec, niche: `call ${PHONE}` },
      { ...cellSpec, cellId: PHONE },
      { ...cellSpec, runId: PHONE },
    ]) {
      const result = sampleFixtureFromRun(run as never, badSpec);
      expect('rejection' in result).toBe(true);
      noEcho(result);
    }
  });

  test('3 panelFixtureSampler: null spec/run never throws, no substitution', () => {
    const panel = samplePanelFixtures(
      [run, null] as never, [null, cellSpec] as never);
    expect(panel.fixtures.length).toBe(1);
    expect(panel.emptyCellIds).toEqual(['(no cell id)']);
    noEcho(panel);
    expect(samplePanelFixtures(null as never, null as never).fixtures).toEqual([]);
    expect(samplePanelFixtures([null] as never, [cellSpec]).fixtures).toEqual([]);
    const dupPhone = samplePanelFixtures(
      [{ ...run, id: PHONE }, { ...run, id: PHONE }] as never, [cellSpec]);
    expect(dupPhone.fixtures).toEqual([]);
    noEcho(dupPhone);
    const phoneCell = samplePanelFixtures(
      [run] as never, [{ ...cellSpec, cellId: PHONE }]);
    expect(phoneCell.fixtures).toEqual([]);
    noEcho(phoneCell);
    expect('rejection' in sampleFixtureFromRun(null as never, null as never)).toBe(true);
  });

  test('4 reelRecipe: clean presets create, validate, tables frozen', () => {
    for (const presetId of RECIPE_PRESET_IDS) {
      const recipe = createRecipe(presetId, 'auto', 'quiet stall reel');
      expect(validateRecipe(recipe).valid).toBe(true);
      expect(recipe.music.licenceRequired).toBe(true);
      expect(Object.isFrozen(recipe)).toBe(true);
      expect(Object.isFrozen(recipe.edit.transitionSet)).toBe(true);
    }
    for (const table of [
      CAPTION_STYLE_MOODS, TRANSITION_MOODS, KEN_BURNS_MOODS,
      MOOD_TAG_WORDS, RECIPE_PRESET_IDS, RECIPE_PRESET_LABELS,
    ]) {
      expect(Object.isFrozen(table)).toBe(true);
    }
    expect(Object.values(CAPTION_STYLE_MOODS).every((v) => Object.isFrozen(v))).toBe(true);
    expect(Object.values(MOOD_TAG_WORDS).every((v) => Object.isFrozen(v))).toBe(true);
    expect(() => {
      (RECIPE_PRESET_IDS as string[]).push('forged');
    }).toThrow();
    expect(() => {
      (CAPTION_STYLE_MOODS as Record<string, string[]>).typewriter = ['punchy'];
    }).toThrow();
  });

  test('4 reelRecipe: forged valid recipe rejected (licence/NaN/effects/reason)', () => {
    const recipe = createRecipe('calm_night', 'auto', 'quiet stall reel');
    const forged = [
      {
        ...recipe, reason: `call ${PHONE} guaranteed`,
        music: { energy: 'low', bpmRange: [NaN, NaN], licenceRequired: false },
        edit: { ...recipe.edit, beatsPerCut: NaN },
        effects: { set: ['anything'] },
      },
      { ...recipe, music: { ...recipe.music, licenceRequired: false } },
      { ...recipe, music: { ...recipe.music, bpmRange: [Infinity, 90] } },
      { ...recipe, music: { ...recipe.music, bpmRange: [90, 60] } },
      { ...recipe, edit: { ...recipe.edit, beatsPerCut: Infinity } },
      { ...recipe, pacingSecondsPerScene: NaN },
      { ...recipe, effects: { set: [] } },
      { ...recipe, caption: { ...recipe.caption, style: 'forged_style' } },
      { ...recipe, caption: { ...recipe.caption, karaokeStyle: PHONE } },
      { ...recipe, edit: { ...recipe.edit, transitionSet: [PHONE] } },
      { ...recipe, reason: 'all rights cleared' },
      null, undefined, 'recipe', [],
      { presetId: 'calm_night' },
    ];
    for (const bad of forged) {
      const result = validateRecipe(bad as never);
      expect(result.valid).toBe(false);
      expect(result.issues.length).toBeGreaterThan(0);
      noEcho(result);
    }
  });

  test('4 reelRecipe: sensitive reason/theme withheld, unknown/null never throws', () => {
    const withheldReason = createRecipe(
      'calm_night', 'auto', `call ${PHONE} guaranteed`);
    expect(withheldReason.presetId).toBe('calm_night');
    noEcho(withheldReason);
    expect(validateRecipe(withheldReason).valid).toBe(true);

    for (const unknown of [PHONE, 'forged_preset', '__proto__', 'constructor', null]) {
      const sentinel = createRecipe(unknown as never, 'human', 'x');
      expect(RECIPE_PRESET_IDS).not.toContain(sentinel.presetId);
      expect(sentinel.music.licenceRequired).toBe(true);
      expect(validateRecipe(sentinel).valid).toBe(false);
      noEcho(sentinel);
    }

    expect(suggestRecipePreset(null as never).presetId).toBe('calm_night');
    const phoneTheme = suggestRecipePreset({
      themeId: `finance-${PHONE}-guaranteed`, musicMood: `call ${PHONE}`,
    });
    expect(phoneTheme.presetId).toBe('calm_night');
    noEcho(phoneTheme);
    expect(suggestRecipePreset({ themeId: 'finance' }).presetId)
      .toBe('serious_explainer');
    expect(suggestRecipePreset({ pacingSecondsPerScene: NaN }).presetId)
      .toBe('calm_night');
    expect(suggestRecipePreset({ pacingSecondsPerScene: 2 }).presetId)
      .toBe('punchy_hook');

    const recipe = createRecipe('calm_night', 'auto', 'quiet stall reel');
    const overridden = overrideRecipe(recipe, 'punchy_hook', `call ${PHONE}`);
    expect(overridden.presetId).toBe('punchy_hook');
    expect(overridden.chosenBy).toBe('human');
    expect(overridden.id).toBe(recipe.id);
    noEcho(overridden);
    const nullOverride = overrideRecipe(null as never, PHONE as never, PHONE);
    expect(validateRecipe(nullOverride).valid).toBe(false);
    noEcho(nullOverride);
  });
});
