import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  addFailureToManifest,
  addProfileToManifest,
  aggregateStyles,
  buildAggregatePromptBlock,
  countValues,
  createEmptyManifest,
  formatCitation,
  generateKnowledgeBookEntries,
  insufficientDataReason,
  manifestToJson,
  MIN_VIDEOS_FOR_RULE,
  parseManifest,
  profileFileName,
  profileRelativePath,
  videoIdFromUrl,
  type LearnedEditingStyle,
} from './distillation';

// All fixtures in this file are SYNTHETIC test data, invented only to
// exercise the maths. They are not real videos and must never be presented
// as analysed results.
function syntheticStyle(id: string, overrides: Partial<LearnedEditingStyle['patterns']> = {}): LearnedEditingStyle {
  return {
    id,
    sourceLabel: `SYNTHETIC fixture ${id} — not a real video`,
    sourceUrl: `https://www.youtube.com/watch?v=${id}1234567`,
    analyzedAt: '2026-12-08T10:00:00.000Z',
    model: 'gemini-3-flash-preview',
    patterns: {
      avgShotLengthSec: 2,
      cutsPerMinute: 20,
      pacing: 'medium',
      transitions: ['hard cut'],
      captionStyle: 'bold white all-caps',
      captionAnimation: 'words pop in one at a time',
      effects: ['zoom punch-in'],
      musicSync: 'on-beat',
      colorLook: 'warm, high contrast',
      hookStyle: 'bold claim on screen',
      structure: ['hook', 'problem', 'proof', 'payoff'],
      strengths: ['cut lands on the beat'],
      replicate: ['cut every 2 seconds'],
      ...overrides,
    },
  };
}

describe('aggregateStyles — mean and median', () => {
  it('computes mean and median over three styles', () => {
    const styles = [
      syntheticStyle('aaa', { avgShotLengthSec: 1, cutsPerMinute: 10 }),
      syntheticStyle('bbb', { avgShotLengthSec: 2, cutsPerMinute: 20 }),
      syntheticStyle('ccc', { avgShotLengthSec: 3, cutsPerMinute: 30 }),
    ];
    const agg = aggregateStyles(styles, { source: 'youtube', category: 'finance' });
    assert.equal(agg.n, 3);
    assert.equal(agg.avgShotLengthSec.mean, 2);
    assert.equal(agg.avgShotLengthSec.median, 2);
    assert.equal(agg.cutsPerMinute.mean, 20);
    assert.equal(agg.cutsPerMinute.median, 20);
  });

  it('median of an even count is the midpoint of the middle two', () => {
    const styles = [1, 2, 3, 4].map((s, i) =>
      syntheticStyle(`s${i}`, { avgShotLengthSec: s, cutsPerMinute: s * 10 })
    );
    const agg = aggregateStyles(styles, { source: 'youtube', category: 'finance' });
    assert.equal(agg.avgShotLengthSec.median, 2.5);
    assert.equal(agg.avgShotLengthSec.mean, 2.5);
    assert.equal(agg.cutsPerMinute.median, 25);
  });

  it('rounds means to one decimal place', () => {
    const styles = [
      syntheticStyle('aaa', { avgShotLengthSec: 1, cutsPerMinute: 10 }),
      syntheticStyle('bbb', { avgShotLengthSec: 2, cutsPerMinute: 20 }),
      syntheticStyle('ccc', { avgShotLengthSec: 2, cutsPerMinute: 20 }),
    ];
    const agg = aggregateStyles(styles, { source: 'youtube', category: 'finance' });
    assert.equal(agg.avgShotLengthSec.mean, 1.7);
  });
});

describe('aggregateStyles — distributions and most-common values', () => {
  it('counts pacing, music sync and most common transitions', () => {
    const styles = [
      syntheticStyle('aaa', { pacing: 'fast', musicSync: 'on-beat', transitions: ['hard cut', 'whip pan'] }),
      syntheticStyle('bbb', { pacing: 'fast', musicSync: 'off-beat', transitions: ['hard cut'] }),
      syntheticStyle('ccc', { pacing: 'slow', musicSync: 'on-beat', transitions: ['crossfade'] }),
    ];
    const agg = aggregateStyles(styles, { source: 'youtube', category: 'finance' });
    assert.deepEqual(agg.pacing, { slow: 1, medium: 0, fast: 2 });
    assert.deepEqual(agg.musicSync, { 'on-beat': 2, 'off-beat': 1 });
    assert.equal(agg.transitions[0].value, 'hard cut');
    assert.equal(agg.transitions[0].count, 2);
    assert.equal(agg.structure.mostCommonFirstBeat[0].value, 'hook');
    assert.equal(agg.structure.mostCommonFirstBeat[0].count, 3);
  });

  it('groups the same transition written with different casing together', () => {
    assert.deepEqual(countValues(['Hard Cut', 'hard cut', '  HARD CUT ', 'crossfade']), [
      { value: 'hard cut', count: 3 },
      { value: 'crossfade', count: 1 },
    ]);
  });

  it('ignores empty strings when counting', () => {
    assert.deepEqual(countValues(['', '  ', 'hard cut']), [{ value: 'hard cut', count: 1 }]);
  });
});

describe('aggregateStyles — invalid and empty input', () => {
  it('returns n=0 for an empty list', () => {
    const agg = aggregateStyles([], { source: 'youtube', category: 'finance' });
    assert.equal(agg.n, 0);
    assert.equal(agg.invalidSkipped, 0);
    assert.equal(agg.avgShotLengthSec.mean, 0);
    assert.equal(agg.analyzedAtRange, null);
  });

  it('skips invalid styles and counts them, without touching the maths', () => {
    const styles: unknown[] = [
      syntheticStyle('aaa', { avgShotLengthSec: 2, cutsPerMinute: 20 }),
      null,
      { id: 'broken' },
      syntheticStyle('bbb', { avgShotLengthSec: 4, cutsPerMinute: 40 }),
      'not a style',
    ];
    const agg = aggregateStyles(styles, { source: 'youtube', category: 'finance' });
    assert.equal(agg.n, 2);
    assert.equal(agg.invalidSkipped, 3);
    assert.equal(agg.avgShotLengthSec.mean, 3);
  });

  it('rejects a style whose patterns fail validation', () => {
    const bad = syntheticStyle('aaa', { pacing: 'blazing' as never });
    const agg = aggregateStyles([bad], { source: 'youtube', category: 'finance' });
    assert.equal(agg.n, 0);
    assert.equal(agg.invalidSkipped, 1);
  });
});

describe('n>=3 rule gate and citations', () => {
  it(`suppresses entries below ${MIN_VIDEOS_FOR_RULE} videos`, () => {
    const two = aggregateStyles(
      [syntheticStyle('aaa'), syntheticStyle('bbb')],
      { source: 'youtube', category: 'finance' }
    );
    assert.equal(generateKnowledgeBookEntries(two).length, 0);
    assert.ok(insufficientDataReason(two)?.includes('2 video(s)'));
    assert.ok(insufficientDataReason(two)?.includes('at least 3'));
    assert.equal(buildAggregatePromptBlock(two), '');
  });

  it('emits cited entries once the threshold is met', () => {
    const three = aggregateStyles(
      [syntheticStyle('aaa'), syntheticStyle('bbb'), syntheticStyle('ccc')],
      { source: 'youtube', category: 'finance' }
    );
    assert.equal(insufficientDataReason(three), null);
    const entries = generateKnowledgeBookEntries(three);
    assert.equal(entries.length, 3);
    for (const e of entries) {
      assert.equal(e.videoCount, 3);
      assert.ok(e.body.includes('Source: youtube (finance), n=3 videos analysed'));
      assert.ok(e.body.includes('gemini-3-flash-preview'));
      assert.ok(e.id.startsWith('distilled-youtube-finance-'));
    }
    assert.ok(formatCitation(three).includes('n=3'));
    const block = buildAggregatePromptBlock(three);
    assert.ok(block.includes('DISTILLED PATTERNS'));
    assert.ok(block.includes('youtube / finance'));
    assert.ok(block.includes('3 videos analysed'));
  });

  it('threshold constant is 3', () => {
    assert.equal(MIN_VIDEOS_FOR_RULE, 3);
  });
});

describe('profile file names', () => {
  it('uses the YouTube video id in the file name', () => {
    const style = syntheticStyle('aaa');
    assert.equal(profileFileName(style), 'aaa1234567.profile.json');
    assert.equal(
      profileRelativePath(style, 'youtube', 'finance'),
      'youtube/finance/aaa1234567.profile.json'
    );
  });

  it('falls back to a slug of the label for non-YouTube sources', () => {
    const style = syntheticStyle('aaa', {});
    style.sourceUrl = undefined;
    style.sourceLabel = 'AVE scene 42: kitchen dialogue';
    assert.equal(profileFileName(style), 'ave-scene-42-kitchen-dialogue.profile.json');
  });

  it('extracts ids from watch and youtu.be URLs, and null otherwise', () => {
    assert.equal(videoIdFromUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10s'), 'dQw4w9WgXcQ');
    assert.equal(videoIdFromUrl('https://youtu.be/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
    assert.equal(videoIdFromUrl('https://example.com/video.mp4'), null);
    assert.equal(videoIdFromUrl('not a url'), null);
  });

  it('extracts ids from Shorts, embed and live URLs (id is in the path)', () => {
    assert.equal(videoIdFromUrl('https://www.youtube.com/shorts/VE8e9e02AdE'), 'VE8e9e02AdE');
    assert.equal(videoIdFromUrl('https://www.youtube.com/embed/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
    assert.equal(videoIdFromUrl('https://www.youtube.com/live/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  });
});

describe('manifest round-trip', () => {
  it('creates, adds, serialises and parses a manifest', () => {
    const manifest = createEmptyManifest('youtube', 'finance');
    assert.equal(manifest.version, 1);
    assert.equal(manifest.videoCount, 0);
    const entry = addProfileToManifest(manifest, syntheticStyle('aaa'), 'youtube', 'finance');
    assert.equal(entry.profilePath, 'youtube/finance/aaa1234567.profile.json');
    assert.equal(manifest.videoCount, 1);
    assert.deepEqual(manifest.models, ['gemini-3-flash-preview']);
    const parsed = parseManifest(manifestToJson(manifest));
    assert.equal(parsed.videoCount, 1);
    assert.equal(parsed.videos[0].id, 'aaa');
    // Adding the same style id replaces it instead of duplicating.
    addProfileToManifest(manifest, syntheticStyle('aaa'), 'youtube', 'finance');
    assert.equal(manifest.videoCount, 1);
  });

  it('records failures plainly', () => {
    const manifest = createEmptyManifest('youtube', 'finance');
    addFailureToManifest(
      manifest,
      { sourceLabel: 'Bad reel', sourceUrl: 'https://www.youtube.com/watch?v=bad12345678' },
      'Video analysis failed on every model (quota).'
    );
    assert.equal(manifest.failures.length, 1);
    assert.equal(manifest.failures[0].error, 'Video analysis failed on every model (quota).');
    assert.equal(parseManifest(manifestToJson(manifest)).failures.length, 1);
  });

  it('rejects bad manifest JSON and bad path segments', () => {
    assert.throws(() => parseManifest('not json'), /not valid JSON/);
    assert.throws(() => parseManifest(''), /empty/);
    assert.throws(() => parseManifest(JSON.stringify({ version: 2, videos: [], failures: [] })), /invalid shape/);
    const manifest = createEmptyManifest('youtube', 'finance');
    assert.throws(
      () => addProfileToManifest(manifest, syntheticStyle('aaa'), '../escape', 'finance'),
      /lowercase letters/
    );
  });
});
