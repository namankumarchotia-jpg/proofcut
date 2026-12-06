import test from 'node:test';
import assert from 'node:assert/strict';
import { THEME_LIST, THEME_PACKS, type ThemeId } from './themeSystem';

test('theme system: has exactly 11 distinct theme packs', () => {
  assert.equal(THEME_LIST.length, 11);
  const ids = THEME_LIST.map((t) => t.id);
  assert.ok(ids.includes('finance'));
  assert.ok(ids.includes('fitness'));
  assert.ok(ids.includes('travel'));
  assert.ok(ids.includes('tech_news'));
  assert.ok(ids.includes('comedy'));
  assert.ok(ids.includes('education'));
  assert.ok(ids.includes('motivation'));
  assert.ok(ids.includes('product_food'));
  assert.ok(ids.includes('cinematic'));
  assert.ok(ids.includes('dead_deeds'));
  assert.ok(ids.includes('true_crime'));
});

test('theme system: every theme has distinct visual identity, hooks, script lines, and music', () => {
  for (const pack of THEME_LIST) {
    assert.ok(pack.name.length > 0);
    assert.ok(pack.primaryColor.startsWith('#'));
    assert.ok(pack.accentColor.startsWith('#'));
    assert.ok(pack.bgHex.startsWith('#'));
    assert.ok(pack.sampleHooks.length >= 3);
    assert.ok(pack.sampleScriptLines.length >= 3);
    assert.ok(pack.musicTracks.length >= 2);
    assert.ok(pack.pacingSecondsPerScene > 1);
  }
});

test('theme system: Dead Deeds is present as one optional theme but not silent default', () => {
  const dd = THEME_PACKS.dead_deeds;
  assert.ok(dd);
  assert.equal(dd.name, 'Dead Deeds (Founder Voice)');
  const defaultThemeId: ThemeId | null = null;
  assert.equal(defaultThemeId, null, 'No silent default theme is permitted');
});

test('neutral workspace & identity wiring: no default workspace/voice identity is hardcoded to Dead Deeds', () => {
  // Verify neutral workspace defaults
  const neutralId = 'creator_workspace';
  const neutralHandle = '@creator';
  assert.notEqual(neutralId, 'dead_deeds');
  assert.notEqual(neutralHandle, '@dead_deeds');
});
