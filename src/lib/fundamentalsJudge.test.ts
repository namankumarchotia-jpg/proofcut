import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  FUNDAMENTALS_DIMENSIONS,
  fundamentalsGate,
  fundamentalsJudgePromptBlock,
  scoreFundamentals,
  type FundamentalsScores,
} from './fundamentalsJudge';
import { selectBrainPlan } from './brainRules';
import type { ReelScene } from '../types/studio';

function scene(partial: Partial<ReelScene>): ReelScene {
  return {
    sceneNumber: 1,
    durationSec: 2.5,
    visualSourceType: 'licensed_stock',
    visualDescription: 'person walking toward camera, tracking movement',
    onScreenCaption: 'short caption',
    voiceoverLine: 'You are losing money every single month',
    soundCue: 'soft whoosh on the cut',
    safeZoneNote: '',
    ...partial,
  } as ReelScene;
}

function goodScenes(): ReelScene[] {
  return [
    scene({ sceneNumber: 1, durationSec: 1.4, transitionIn: 'zoom_cut' }),
    scene({ sceneNumber: 2, durationSec: 2.8, transitionIn: 'whip_pan' }),
    scene({ sceneNumber: 3, durationSec: 1.6, kenBurnsPreset: 'zoom_in_center' }),
    scene({ sceneNumber: 4, durationSec: 3.2, transitionIn: 'crossfade' }),
    scene({
      sceneNumber: 5,
      durationSec: 2.2,
      onScreenCaption: 'comment PRESET for the checklist',
      voiceoverLine: 'Comment the keyword and I will send the checklist',
    }),
  ];
}

const allScores = (overrides: Partial<FundamentalsScores>): FundamentalsScores => ({
  cuts: 8,
  pacing: 8,
  captions: 8,
  sound: 8,
  grade: 8,
  motion: 8,
  story: 8,
  finish: 8,
  ...overrides,
});

describe('FUNDAMENTALS_DIMENSIONS', () => {
  it('lists the eight stack dimensions in order with core flags', () => {
    assert.deepEqual(
      FUNDAMENTALS_DIMENSIONS.map((d) => d.id),
      ['cuts', 'pacing', 'captions', 'sound', 'grade', 'motion', 'story', 'finish']
    );
    assert.deepEqual(
      FUNDAMENTALS_DIMENSIONS.filter((d) => d.core).map((d) => d.id),
      ['cuts', 'pacing', 'captions', 'sound']
    );
    for (const dimension of FUNDAMENTALS_DIMENSIONS) {
      assert.ok(dimension.check.length > 20);
    }
  });
});

describe('scoreFundamentals', () => {
  it('scores observable dimensions and leaves grade/finish unmeasured', () => {
    const result = scoreFundamentals({
      scenes: goodScenes(),
      title: '7 mistakes killing your savings',
      plan: selectBrainPlan({ topic: 'index fund investing for beginners' }),
      hasBgm: true,
      hasSfx: true,
    });
    assert.equal(result.scores.grade, null);
    assert.equal(result.scores.finish, null);
    assert.deepEqual(result.unmeasured, ['grade', 'finish']);
    assert.equal(result.dimensions.grade.status, 'unmeasured');
    for (const id of ['cuts', 'pacing', 'captions', 'sound', 'motion', 'story'] as const) {
      const value = result.scores[id];
      assert.ok(value !== null && value >= 0 && value <= 10, `${id} scored in range`);
    }
  });

  it('uses supplied measured grade/finish scores instead of estimating', () => {
    const result = scoreFundamentals({
      scenes: goodScenes(),
      hasBgm: true,
      hasSfx: false,
      gradeScore: 7.5,
      finishScore: 9,
    });
    assert.equal(result.scores.grade, 7.5);
    assert.equal(result.scores.finish, 9);
    assert.deepEqual(result.unmeasured, []);
  });

  it('marks sound unmeasured when no sound metadata exists at all', () => {
    const silent = goodScenes().map((s) => ({ ...s, soundCue: '' }));
    const result = scoreFundamentals({ scenes: silent });
    assert.equal(result.scores.sound, null);
    assert.ok(result.unmeasured.includes('sound'));
    const declared = scoreFundamentals({ scenes: silent, hasBgm: false, hasSfx: false });
    assert.equal(declared.scores.sound, 0);
  });

  it('punishes missing captions and unreadable caption pace', () => {
    const noCaptions = goodScenes().map((s) => ({ ...s, onScreenCaption: '' }));
    assert.equal(scoreFundamentals({ scenes: noCaptions }).scores.captions, 0);
    const rushed = goodScenes().map((s) => ({
      ...s,
      // Batch 110: digit-word runs read as spelled phones and
      // score unmeasured, so pace uses plain words here.
      onScreenCaption: 'alpha bravo charlie delta echo foxtrot golf hotel india juliet',
      durationSec: 1,
    }));
    const rushedScore = scoreFundamentals({ scenes: rushed }).scores.captions;
    assert.ok(rushedScore !== null && rushedScore < 6);
  });

  it('empty input measures nothing', () => {
    const result = scoreFundamentals({ scenes: [] });
    assert.equal(result.unmeasured.length, 8);
    assert.ok(Object.values(result.scores).every((v) => v === null));
  });
});

describe('fundamentalsGate', () => {
  it('caps the overall below pass when a core dimension fails, whatever motion scored', () => {
    const gate = fundamentalsGate(allScores({ captions: 2, motion: 10, grade: 10, finish: 10 }));
    assert.equal(gate.pass, false);
    assert.equal(gate.capped, true);
    assert.ok(gate.overall !== null && gate.overall < gate.passThreshold);
    assert.deepEqual(gate.failingCore, ['captions']);
    assert.equal(gate.weakest, 'captions');
    assert.match(gate.message, /capped/i);
  });

  it('passes when core dimensions hold, excluding unmeasured grade/finish', () => {
    const gate = fundamentalsGate(allScores({ grade: null, finish: null }));
    assert.equal(gate.pass, true);
    assert.equal(gate.capped, false);
    assert.equal(gate.overall, 8);
  });

  it('does not pass with an unmeasured core dimension', () => {
    const gate = fundamentalsGate(allScores({ sound: null }));
    assert.equal(gate.pass, false);
    assert.equal(gate.capped, false);
    assert.deepEqual(gate.unmeasuredCore, ['sound']);
    assert.match(gate.message, /unmeasured/i);
  });

  it('accepts a full scoreFundamentals result and names the weakest first', () => {
    const result = scoreFundamentals({
      scenes: goodScenes(),
      title: '7 mistakes killing your savings',
      hasBgm: true,
      hasSfx: true,
    });
    const gate = fundamentalsGate(result);
    assert.ok(gate.overall !== null);
    assert.ok(gate.weakest !== null);
    const weakestScore = result.scores[gate.weakest];
    for (const value of Object.values(result.scores)) {
      if (value !== null && weakestScore !== null) assert.ok(weakestScore <= value);
    }
  });

  it('nothing measured cannot pass', () => {
    const gate = fundamentalsGate({
      cuts: null,
      pacing: null,
      captions: null,
      sound: null,
      grade: null,
      motion: null,
      story: null,
      finish: null,
    });
    assert.equal(gate.pass, false);
    assert.equal(gate.overall, null);
  });
});

describe('fundamentalsJudgePromptBlock', () => {
  it('asks for separate scores, honest unmeasured labels and weakest-first repair', () => {
    const block = fundamentalsJudgePromptBlock();
    for (const id of ['cuts', 'pacing', 'captions', 'sound', 'grade', 'motion', 'story', 'finish']) {
      assert.match(block, new RegExp(`- ${id} \\(`));
    }
    assert.match(block, /unmeasured/i);
    assert.match(block, /weakest fundamental first/i);
    assert.match(block, /cannot pass on motion/i);
    assert.doesNotMatch(block, /proven|guaranteed/i);
  });
});
