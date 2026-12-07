import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  RECIPE_PRESET_IDS,
  createRecipe,
  overrideRecipe,
  suggestRecipePreset,
  validateRecipe,
} from './reelRecipe';

describe('Reel Recipe — one coherent combination per reel', () => {
  it('ships exactly 4 closed presets and every one validates', () => {
    assert.deepEqual(RECIPE_PRESET_IDS, ['calm_night', 'punchy_hook', 'serious_explainer', 'playful_hook']);
    for (const presetId of RECIPE_PRESET_IDS) {
      const recipe = createRecipe(presetId, 'auto', 'test');
      const check = validateRecipe(recipe);
      assert.equal(check.valid, true, `${presetId} should validate: ${check.issues.join('; ')}`);
      assert.equal(recipe.music.licenceRequired, true);
      assert.equal(recipe.visual.textCardAllowed, true);
      assert.equal(recipe.visual.searchStyle, 'concrete_nouns');
    }
  });

  it('compatibility rule rejects a caption style that does not fit the mood', () => {
    const recipe = createRecipe('calm_night', 'auto', 'test');
    // rgb_glitch is a punchy style; it must not appear in a calm recipe.
    const broken = { ...recipe, caption: { ...recipe.caption, style: 'rgb_glitch' as const } };
    const check = validateRecipe(broken);
    assert.equal(check.valid, false);
    assert.ok(check.issues.some((i) => i.includes('rgb_glitch')));
  });

  it('compatibility rule rejects a transition that does not fit the mood', () => {
    const recipe = createRecipe('calm_night', 'auto', 'test');
    const broken = { ...recipe, edit: { ...recipe.edit, transitionSet: ['whip_pan' as const] } };
    const check = validateRecipe(broken);
    assert.equal(check.valid, false);
    assert.ok(check.issues.some((i) => i.includes('whip_pan')));
  });

  it('compatibility rule rejects punch-ins in a calm recipe', () => {
    const recipe = createRecipe('calm_night', 'auto', 'test');
    const broken = { ...recipe, edit: { ...recipe.edit, punchIns: true } };
    const check = validateRecipe(broken);
    assert.equal(check.valid, false);
  });

  it('suggests the serious preset for finance themes and the calm preset by default', () => {
    const finance = suggestRecipePreset({ themeId: 'finance_explainers', emotion: 'auto' });
    assert.equal(finance.presetId, 'serious_explainer');
    const fallback = suggestRecipePreset({ themeId: 'travel' });
    assert.equal(fallback.presetId, 'calm_night');
    const high = suggestRecipePreset({ themeId: 'travel', emotion: 'high_arousal' });
    assert.equal(high.presetId, 'punchy_hook');
    const comedy = suggestRecipePreset({ themeId: 'comedy' });
    assert.equal(comedy.presetId, 'playful_hook');
  });

  it('a human override is logged as chosenBy human with the reason kept', () => {
    const auto = createRecipe('calm_night', 'auto', 'Auto Theme suggestion');
    assert.equal(auto.chosenBy, 'auto');
    const overridden = overrideRecipe(auto, 'punchy_hook', 'Creator wants a faster cut for this topic.');
    assert.equal(overridden.chosenBy, 'human');
    assert.equal(overridden.presetId, 'punchy_hook');
    assert.equal(overridden.reason, 'Creator wants a faster cut for this topic.');
    assert.equal(validateRecipe(overridden).valid, true);
  });
});
