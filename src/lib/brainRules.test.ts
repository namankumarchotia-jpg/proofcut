import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  auditBrain,
  auditHookStack,
  brainPromptBlock,
  captionModeAudit,
  captionReadabilityAudit,
  captionRevealMode,
  detectCaptionScript,
  firstSecondChecklist,
  fourMistakeHookDiagnostic,
  openLoopAudit,
  patternInterruptCadenceAudit,
  promiseMatchedCta,
  safeZoneViolations,
  selectBrainPlan,
} from './brainRules';
import type { ReelScene } from '../types/studio';

function scene(partial: Partial<ReelScene>): ReelScene {
  return {
    sceneNumber: 1,
    durationSec: 3,
    visualSourceType: 'licensed_stock',
    visualDescription: 'person at a desk',
    onScreenCaption: 'short caption',
    voiceoverLine: 'You are losing money every single month',
    soundCue: '',
    safeZoneNote: '',
    ...partial,
  } as ReelScene;
}

describe('selectBrainPlan', () => {
  it('picks rapid list + number hook for list topics automatically', () => {
    const plan = selectBrainPlan({ topic: '7 mistakes killing your Instagram growth' });
    assert.equal(plan.suggestedFormat, 'rapid_list');
    assert.equal(plan.hookFamily, 'number');
    assert.equal(plan.cadenceProfile, 'rapid');
    assert.ok(plan.reasons.length > 0);
  });

  it('picks mistake hook + recognition-proof for finance', () => {
    const plan = selectBrainPlan({ topic: 'index fund investing for beginners' });
    assert.equal(plan.hookFamily, 'mistake');
    assert.deepEqual(plan.hookTriggers, ['loss_aversion', 'curiosity_gap']);
    assert.equal(plan.structure, 'recognition_proof');
  });

  it('keeps user caption mode and locks style choices', () => {
    const plan = selectBrainPlan({ topic: 'gym tips', captionMode: 'roman_hinglish' });
    assert.equal(plan.captionMode, 'roman_hinglish');
    assert.equal(plan.styleLock.captionMode, 'roman_hinglish');
  });
});

describe('promiseMatchedCta', () => {
  it('matches one CTA to the promise', () => {
    assert.equal(promiseMatchedCta('grow series followers', 'Day 3 of my series').type, 'follow_series');
    assert.equal(promiseMatchedCta('get WhatsApp enquiries', 'salon offer').type, 'link');
    assert.equal(promiseMatchedCta(undefined, 'how to edit reels').type, 'save');
    assert.equal(promiseMatchedCta(undefined, 'funny gym transformation').type, 'loop');
  });
});

describe('brainPromptBlock', () => {
  it('carries distilled rules without invented metrics', () => {
    const block = brainPromptBlock(selectBrainPlan({ topic: 'finance mistakes' }));
    assert.match(block, /Hook stack/);
    assert.match(block, /First second/);
    assert.match(block, /One CTA only/);
    assert.doesNotMatch(block, /\d+(\.\d+)?x\b|proven|guaranteed/i);
  });

  it('asks for Roman Hinglish captions in that mode', () => {
    const block = brainPromptBlock(
      selectBrainPlan({ topic: 'editing tips', captionMode: 'roman_hinglish' })
    );
    assert.match(block, /Roman Hinglish/);
  });
});

describe('hook audits', () => {
  it('flags title duplicating the caption', () => {
    const issues = auditHookStack({
      spokenLine: 'Stop posting like this',
      titleText: 'Posting mistakes to avoid',
      firstCaption: 'Posting mistakes to avoid',
      firstVisualDescription: 'phone in hand',
    });
    assert.ok(issues.some((i) => i.code === 'hook_title_duplicates_caption'));
  });

  it('four-mistake diagnostic catches greeting delay and missing audience', () => {
    const result = fourMistakeHookDiagnostic('Hey guys welcome back to my channel');
    assert.equal(result.delay.pass, false);
    const good = fourMistakeHookDiagnostic('You are paying tax wrong every year');
    assert.equal(good.delay.pass, true);
    assert.equal(good.irrelevance.pass, true);
    assert.equal(good.disinterest.pass, true);
  });

  it('first-second checklist flags greeting, missing title, static open', () => {
    const issues = firstSecondChecklist({
      firstSpokenLine: 'Hello everyone, today we will learn editing',
      titleAtZero: false,
      firstSceneHasMotion: false,
    });
    assert.equal(issues.length, 3);
  });
});

describe('structure audits', () => {
  it('open-loop audit flags a very long stretch', () => {
    const issues = openLoopAudit([scene({ durationSec: 14 }), scene({ sceneNumber: 2, durationSec: 3 })]);
    assert.ok(issues.some((i) => i.code === 'open_loop_long_stretch'));
  });

  it('cadence audit uses the format profile, not a universal rule', () => {
    const slow = [1, 2, 3, 4].map((n) => scene({ sceneNumber: n, durationSec: 6 }));
    assert.ok(
      patternInterruptCadenceAudit(slow, 'explainer').some((i) => i.code === 'cadence_too_slow')
    );
    assert.equal(patternInterruptCadenceAudit(slow, 'cinematic').length, 0);
    const frantic = [1, 2, 3, 4].map((n) => scene({ sceneNumber: n, durationSec: 0.8 }));
    assert.ok(
      patternInterruptCadenceAudit(frantic, 'story').some((i) => i.code === 'cadence_too_frantic')
    );
  });
});

describe('caption guards', () => {
  it('flags captions below minimum reading time', () => {
    const issues = captionReadabilityAudit([
      scene({ onScreenCaption: 'one two three four five six seven eight', durationSec: 1.5 }),
    ]);
    assert.ok(issues.some((i) => i.code === 'caption_reading_rate'));
  });

  it('reveal mode follows speech pace', () => {
    assert.equal(captionRevealMode({ wordsPerSecond: 3.6 }), 'per_word');
    assert.equal(captionRevealMode({ wordsPerSecond: 2.2, niche: 'finance' }), 'per_phrase');
  });

  it('caption mode audit discloses script mismatch honestly', () => {
    assert.equal(detectCaptionScript('नमस्ते दुनिया'), 'devanagari');
    assert.equal(detectCaptionScript('yeh galti mat karo'), 'latin');
    const issues = captionModeAudit(
      [scene({ onScreenCaption: 'yeh galti mat karo' })],
      'devanagari_hindi'
    );
    assert.ok(issues.some((i) => i.code === 'caption_mode_mismatch'));
    assert.match(issues[0].message, /No transliteration engine/);
  });
});

describe('safe zones', () => {
  it('flags boxes inside platform unsafe zones', () => {
    const violations = safeZoneViolations({ x: 900, y: 1500, width: 150, height: 80 }, 'all');
    assert.ok(violations.length >= 2);
    assert.deepEqual(
      safeZoneViolations({ x: 150, y: 400, width: 600, height: 100 }, 'all'),
      []
    );
  });
});

describe('auditBrain aggregate', () => {
  it('runs all audits and returns advisory issues', () => {
    const plan = selectBrainPlan({ topic: 'finance mistakes' });
    const issues = auditBrain({
      scenes: [
        scene({ voiceoverLine: 'Hey guys welcome', onScreenCaption: 'welcome' }),
        scene({ sceneNumber: 2, durationSec: 12 }),
      ],
      title: '',
      plan,
    });
    assert.ok(issues.length >= 3);
    assert.ok(issues.every((i) => i.severity === 'warn' || i.severity === 'fail'));
  });
});
