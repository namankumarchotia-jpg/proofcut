import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  isDistilledStyleId,
  listAllLearnedStyles,
  listDistilledStyles,
} from './distilledStyles';
import {
  buildLearnedStylePromptBlock,
  isLearnedEditingStyle,
  saveLearnedStyle,
} from './videoLearning';

// bun test runs in Node, where `window` does not exist. Install a small
// in-memory localStorage mock (same approach as videoLearning.test.ts).
function installLocalStorageMock(): Map<string, string> {
  const store = new Map<string, string>();
  (globalThis as unknown as { window: unknown }).window = {
    localStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
      clear: () => store.clear(),
    },
  };
  return store;
}

describe('distilled styles loader', () => {
  it('loads 29 of 30 measured profiles (Huberman missing, not invented)', () => {
    const styles = listDistilledStyles();
    assert.equal(styles.length, 29);
    assert.ok(styles.every((s) => isLearnedEditingStyle(s)));
    assert.ok(!styles.some((s) => s.sourceLabel.includes('Huberman')));
    // Every niche exactly once: ids are unique.
    assert.equal(new Set(styles.map((s) => s.id)).size, 29);
  });

  it('loads caption-less profiles with empty captionStyle', () => {
    const captionLess = listDistilledStyles().filter(
      (s) => s.patterns.captionStyle === ''
    );
    // Jiffpom, IShowSpeed, Murad Osmann, Jay Shetty, Dr. Becky Kennedy.
    assert.equal(captionLess.length, 5);
  });

  it('example: Nick DiGiovanni profile loads and builds its prompt block', () => {
    const nick = listDistilledStyles().find((s) =>
      s.sourceLabel.includes('Nick DiGiovanni')
    );
    assert.ok(nick, 'Nick DiGiovanni style should load');
    assert.equal(nick.patterns.avgShotLengthSec, 1.2);
    assert.equal(nick.patterns.cutsPerMinute, 50);
    assert.equal(nick.patterns.pacing, 'fast');
    assert.equal(nick.patterns.musicSync, 'on-beat');
    const block = buildLearnedStylePromptBlock(nick);
    assert.ok(block.includes('1.2s per shot'));
    assert.ok(block.includes('50 cuts/min'));
  });

  it('merges localStorage styles ahead of distilled styles without duplicates', () => {
    installLocalStorageMock();
    const nick = listDistilledStyles().find((s) =>
      s.sourceLabel.includes('Nick DiGiovanni')
    );
    assert.ok(nick);
    // Saving a distilled style locally must not duplicate it in the picker.
    assert.equal(saveLearnedStyle(nick), true);
    const all = listAllLearnedStyles();
    assert.equal(all.length, 29);
    assert.equal(all[0].id, nick.id);
    assert.ok(isDistilledStyleId(nick.id));
    assert.ok(!isDistilledStyleId('learned-not-a-real-id'));
  });
});
