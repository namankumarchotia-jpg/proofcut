import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  applyLearnedStyleToRecipe,
  buildLearnedStylePromptBlock,
  buildVideoAnalysisPrompt,
  deleteLearnedStyle,
  getLearnedStyle,
  isLearnedEditingStyle,
  isYouTubeUrl,
  LEARNED_PATTERN_KEYS,
  LEARNED_STYLES_STORAGE_KEY,
  listLearnedStyles,
  parseVideoAnalysis,
  saveLearnedStyle,
  type LearnedEditingPatterns,
  type LearnedEditingStyle,
} from './videoLearning';
import { createRecipe } from './reelRecipe';

// bun test runs in Node, where `window` does not exist. The store helpers
// guard on `typeof window === 'undefined'`, so install a small in-memory
// localStorage mock before exercising them.
function installLocalStorageMock(): Map<string, string> {
  const store = new Map<string, string>();
  const mock = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => store.clear(),
  };
  (globalThis as unknown as { window: unknown }).window = { localStorage: mock };
  return store;
}

const VALID_PATTERNS: LearnedEditingPatterns = {
  avgShotLengthSec: 2.4,
  cutsPerMinute: 25,
  pacing: 'fast',
  transitions: ['hard cut', 'whip pan'],
  captionStyle: 'bold white all-caps, 3 words per screen, centred',
  captionAnimation: 'words pop in one at a time',
  effects: ['zoom punch-in', 'beat snap'],
  musicSync: 'on-beat',
  colorLook: 'warm, high contrast',
  hookStyle: 'bold claim on screen in the first second',
  structure: ['hook', 'problem', 'proof', 'payoff'],
  strengths: ['cut lands exactly on the beat drop'],
  replicate: ['cut every 2.4 seconds', 'put the hook text on screen at 0.0s'],
};

function validStyle(overrides: Partial<LearnedEditingStyle> = {}): LearnedEditingStyle {
  return {
    id: 'learned-test-1',
    sourceLabel: 'Test finance reel',
    sourceUrl: 'https://www.youtube.com/watch?v=test1234567',
    analyzedAt: '2026-12-07T10:00:00.000Z',
    model: 'gemini-3-flash-preview',
    patterns: { ...VALID_PATTERNS },
    ...overrides,
  };
}

describe('parseVideoAnalysis', () => {
  it('accepts a valid full JSON style and returns it', () => {
    const style = parseVideoAnalysis(JSON.stringify(validStyle()));
    assert.equal(style.id, 'learned-test-1');
    assert.equal(style.sourceLabel, 'Test finance reel');
    assert.equal(style.patterns.avgShotLengthSec, 2.4);
    assert.equal(style.patterns.pacing, 'fast');
    assert.deepEqual(style.patterns.transitions, ['hard cut', 'whip pan']);
  });

  it('accepts patterns-only JSON and wraps it into a style', () => {
    const style = parseVideoAnalysis(JSON.stringify(VALID_PATTERNS), {
      sourceLabel: 'Wrapped reel',
      sourceUrl: 'https://youtu.be/abc12345678',
      model: 'gemini-3-flash-preview',
    });
    assert.equal(style.sourceLabel, 'Wrapped reel');
    assert.equal(style.sourceUrl, 'https://youtu.be/abc12345678');
    assert.equal(style.model, 'gemini-3-flash-preview');
    assert.ok(style.id.startsWith('learned-'));
    assert.ok(style.analyzedAt.length > 0);
    assert.equal(style.patterns.cutsPerMinute, 25);
  });

  it('rejects invalid JSON', () => {
    assert.throws(() => parseVideoAnalysis('this is not json'), /valid JSON/);
    assert.throws(() => parseVideoAnalysis(''), /empty response/);
    assert.throws(() => parseVideoAnalysis('{"avgShotLengthSec": 2.4,'), /valid JSON/);
  });

  it('rejects JSON missing required pattern fields', () => {
    const missingPacing = { ...VALID_PATTERNS };
    delete (missingPacing as Partial<LearnedEditingPatterns>).pacing;
    assert.throws(() => parseVideoAnalysis(JSON.stringify(missingPacing)), /pacing/);

    const missingReplicate = { ...VALID_PATTERNS };
    delete (missingReplicate as Partial<LearnedEditingPatterns>).replicate;
    assert.throws(() => parseVideoAnalysis(JSON.stringify(missingReplicate)), /replicate/);

    assert.throws(() => parseVideoAnalysis(JSON.stringify({ avgShotLengthSec: 2 })), /pattern fields/);
  });

  it('rejects JSON with invalid pattern values', () => {
    const badPacing = { ...VALID_PATTERNS, pacing: 'blazing' };
    assert.throws(() => parseVideoAnalysis(JSON.stringify(badPacing)), /pacing/);
    const badShot = { ...VALID_PATTERNS, avgShotLengthSec: -1 };
    assert.throws(() => parseVideoAnalysis(JSON.stringify(badShot)), /avgShotLengthSec/);
    const badSync = { ...VALID_PATTERNS, musicSync: 'sometimes' };
    assert.throws(() => parseVideoAnalysis(JSON.stringify(badSync)), /musicSync/);
  });

  it('strips markdown code fences defensively', () => {
    const fenced = '```json\n' + JSON.stringify(validStyle()) + '\n```';
    const style = parseVideoAnalysis(fenced);
    assert.equal(style.id, 'learned-test-1');
  });
});

describe('buildVideoAnalysisPrompt', () => {
  it('contains every required JSON key and asks for measurable observations', () => {
    const prompt = buildVideoAnalysisPrompt('My favourite finance reel');
    for (const key of LEARNED_PATTERN_KEYS) {
      assert.ok(prompt.includes(`"${key}"`), `prompt is missing key ${key}`);
    }
    assert.ok(prompt.includes('My favourite finance reel'));
    // Measurable, not vague praise.
    assert.ok(/counting cuts|measured|measure/i.test(prompt));
    assert.ok(prompt.includes('seconds per shot') || prompt.includes('average seconds per shot'));
    assert.ok(prompt.includes('cuts per minute') || prompt.includes('cutsPerMinute'));
    assert.ok(prompt.includes('ONLY a JSON object'));
    assert.ok(prompt.includes('never invent a number'));
  });
});

describe('buildLearnedStylePromptBlock', () => {
  it('summarises pacing, transitions, captions and replicate list', () => {
    const block = buildLearnedStylePromptBlock(validStyle());
    assert.ok(block.includes('2.4s per shot'));
    assert.ok(block.includes('25 cuts/min'));
    assert.ok(block.includes('hard cut, whip pan'));
    assert.ok(block.includes('bold white all-caps'));
    assert.ok(block.includes('cut every 2.4 seconds'));
    assert.ok(block.includes('LEARNED STYLE'));
  });
});

describe('applyLearnedStyleToRecipe', () => {
  it('overrides pacing, transitions, caption style and effects from the style', () => {
    const base = createRecipe('serious_explainer', 'auto', 'base recipe');
    const next = applyLearnedStyleToRecipe(base, validStyle());
    // Pacing from the style, clamped to the pipeline range.
    assert.equal(next.pacingSecondsPerScene, 2.4);
    // Transitions mapped onto the recipe's closed list.
    assert.deepEqual(next.edit.transitionSet, ['zoom_cut', 'whip_pan']);
    // Caption animation mapped ("words pop in one at a time" has no exact id,
    // so the recipe keeps its own animation) but karaoke maps from bold caps.
    assert.equal(next.caption.karaokeStyle, 'bold_pop');
    // Effects mapped onto the closed allow-list.
    assert.ok(next.effects.set.includes('zoom_punch_in'));
    assert.ok(next.effects.set.includes('beat_snap'));
    // The original recipe object is untouched.
    assert.equal(base.pacingSecondsPerScene, undefined);
    assert.deepEqual(base.edit.transitionSet, ['crossfade', 'zoom_cut']);
  });

  it('leaves other recipe fields unchanged', () => {
    const base = createRecipe('calm_night', 'auto', 'base recipe');
    const next = applyLearnedStyleToRecipe(base, validStyle());
    assert.equal(next.id, base.id);
    assert.equal(next.presetId, base.presetId);
    assert.equal(next.mood, base.mood);
    assert.equal(next.music.energy, base.music.energy);
    assert.deepEqual(next.music.bpmRange, base.music.bpmRange);
    assert.equal(next.visual.defaultIntent, base.visual.defaultIntent);
    assert.deepEqual(next.edit.kenBurns, base.edit.kenBurns);
    assert.equal(next.edit.punchIns, base.edit.punchIns);
  });

  it('maps an exact caption-animation id and drops unmapped values', () => {
    const style = validStyle({
      patterns: {
        ...VALID_PATTERNS,
        transitions: ['sparkle wipe', 'crossfade'],
        captionAnimation: 'typewriter',
        captionStyle: 'plain minimal text',
        effects: ['lens flare', 'ken burns slow zoom'],
      },
    });
    const base = createRecipe('serious_explainer', 'auto', 'base recipe');
    const next = applyLearnedStyleToRecipe(base, style);
    assert.equal(next.caption.style, 'typewriter');
    assert.equal(next.caption.karaokeStyle, 'minimal');
    assert.deepEqual(next.edit.transitionSet, ['crossfade']);
    assert.deepEqual(next.effects.set, ['ken_burns']);
  });

  it('clamps pacing into the pipeline range', () => {
    const slow = validStyle({ patterns: { ...VALID_PATTERNS, avgShotLengthSec: 25 } });
    assert.equal(applyLearnedStyleToRecipe(createRecipe('calm_night', 'auto', 'x'), slow).pacingSecondsPerScene, 8.5);
    const fast = validStyle({ patterns: { ...VALID_PATTERNS, avgShotLengthSec: 0.4 } });
    assert.equal(applyLearnedStyleToRecipe(createRecipe('calm_night', 'auto', 'x'), fast).pacingSecondsPerScene, 1.5);
  });
});

describe('learned-styles store', () => {
  it('round-trips: save then list returns it, get finds it, delete removes it', () => {
    const store = installLocalStorageMock();
    store.clear();
    assert.deepEqual(listLearnedStyles(), []);
    assert.equal(saveLearnedStyle(validStyle()), true);
    const listed = listLearnedStyles();
    assert.equal(listed.length, 1);
    assert.equal(listed[0].id, 'learned-test-1');
    assert.deepEqual(getLearnedStyle('learned-test-1')?.patterns.structure, ['hook', 'problem', 'proof', 'payoff']);
    assert.equal(getLearnedStyle('missing'), null);
    // Saving the same id replaces, it does not duplicate.
    assert.equal(saveLearnedStyle(validStyle({ sourceLabel: 'Updated label' })), true);
    assert.equal(listLearnedStyles().length, 1);
    assert.equal(listLearnedStyles()[0].sourceLabel, 'Updated label');
    assert.equal(deleteLearnedStyle('learned-test-1'), true);
    assert.deepEqual(listLearnedStyles(), []);
    assert.equal(deleteLearnedStyle('learned-test-1'), false);
  });

  it('returns [] for corrupted storage instead of throwing', () => {
    const store = installLocalStorageMock();
    store.set(LEARNED_STYLES_STORAGE_KEY, 'not-json{{{');
    assert.deepEqual(listLearnedStyles(), []);
    assert.equal(getLearnedStyle('x'), null);
    store.set(LEARNED_STYLES_STORAGE_KEY, JSON.stringify({ not: 'an array' }));
    assert.deepEqual(listLearnedStyles(), []);
  });

  it('rejects invalid styles on save', () => {
    installLocalStorageMock();
    assert.equal(saveLearnedStyle({ id: 'x' } as unknown as LearnedEditingStyle), false);
    assert.deepEqual(listLearnedStyles(), []);
  });

  it('isLearnedEditingStyle accepts a valid style and rejects the rest', () => {
    assert.equal(isLearnedEditingStyle(validStyle()), true);
    assert.equal(isLearnedEditingStyle(null), false);
    assert.equal(isLearnedEditingStyle({ ...validStyle(), patterns: { avgShotLengthSec: 1 } }), false);
    assert.equal(isLearnedEditingStyle({ ...validStyle(), id: '' }), false);
  });
});


describe('empty caption fields (caption-less videos)', () => {
  it('accepts empty captionStyle/captionAnimation as a valid measurement', () => {
    const style = validStyle({
      patterns: { ...VALID_PATTERNS, captionStyle: '', captionAnimation: '' },
    });
    assert.equal(isLearnedEditingStyle(style), true);
    const parsed = parseVideoAnalysis(
      JSON.stringify({ ...VALID_PATTERNS, captionStyle: '', captionAnimation: '' }),
      { sourceLabel: 'Caption-less dog video', model: 'gemini-3-flash-preview' }
    );
    assert.equal(parsed.patterns.captionStyle, '');
  });

  it('still rejects non-string caption fields', () => {
    const bad = validStyle({
      patterns: { ...VALID_PATTERNS, captionStyle: 42 as unknown as string },
    });
    assert.equal(isLearnedEditingStyle(bad), false);
  });
});

describe('isYouTubeUrl', () => {
  it('accepts watch, Shorts, embed, live and youtu.be URLs', () => {
    assert.equal(isYouTubeUrl('https://www.youtube.com/watch?v=gl5IyDR9s5U'), true);
    assert.equal(isYouTubeUrl('https://www.youtube.com/shorts/VE8e9e02AdE'), true);
    assert.equal(isYouTubeUrl('https://youtube.com/shorts/VE8e9e02AdE?feature=share'), true);
    assert.equal(isYouTubeUrl('https://www.youtube.com/embed/gl5IyDR9s5U'), true);
    assert.equal(isYouTubeUrl('https://youtu.be/gl5IyDR9s5U'), true);
  });

  it('rejects non-YouTube and profile URLs', () => {
    assert.equal(isYouTubeUrl('https://www.instagram.com/your.richbff'), false);
    assert.equal(isYouTubeUrl('https://www.youtube.com/@yourrichbff'), false);
    assert.equal(isYouTubeUrl('not a url'), false);
  });
});
