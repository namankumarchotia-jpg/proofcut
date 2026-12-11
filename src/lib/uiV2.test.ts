import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  approvalEffectText, checkBeforeGenerate, draftCardAction, isTypingTarget,
  nextQueueIndex, parseSidebarCollapsed, shortcutAction, stateCopy, PLAIN_COPY,
} from './uiV2';

describe('uiV2 shortcuts', () => {
  it('single keys are guarded while typing; palette is not', () => {
    assert.equal(shortcutAction({ key: '?', typing: false }), 'shortcuts');
    assert.equal(shortcutAction({ key: '[', typing: false }), 'sidebar');
    assert.equal(shortcutAction({ key: '?', typing: true }), null);
    assert.equal(shortcutAction({ key: '[', typing: true }), null);
    assert.equal(shortcutAction({ key: 'k', ctrlKey: true, typing: true }), 'palette');
    assert.equal(shortcutAction({ key: 'a', typing: false }), null);
  });
  it('typing target detection', () => {
    assert.equal(isTypingTarget({ tagName: 'INPUT' }), true);
    assert.equal(isTypingTarget({ tagName: 'DIV', isContentEditable: true }), true);
    assert.equal(isTypingTarget({ tagName: 'BUTTON' }), false);
    assert.equal(isTypingTarget(null), false);
  });
  it('J/K clamps at queue ends', () => {
    assert.equal(nextQueueIndex(0, 'j', 3), 1);
    assert.equal(nextQueueIndex(2, 'j', 3), 2);
    assert.equal(nextQueueIndex(0, 'k', 3), 0);
  });
  it('sidebar persisted parse', () => {
    assert.equal(parseSidebarCollapsed('1'), true);
    assert.equal(parseSidebarCollapsed(null), false);
    assert.equal(parseSidebarCollapsed('0'), false);
  });
});

describe('uiV2 copy and cards', () => {
  it('approval states exact effect, never publishing', () => {
    assert.match(approvalEffectText(), /unlocks export\. It does not publish/);
    assert.match(approvalEffectText({ blocked: true }), /Blocked by checks/);
    assert.match(approvalEffectText({ approved: true }), /Nothing was published/);
  });
  it('plain copy has no virality score claim', () => {
    assert.match(PLAIN_COPY.resultsNoScore, /No virality score/);
    assert.match(PLAIN_COPY.smallSample, /treat the pacing as a guess/);
  });
  it('state variants differ (empty vs filtered vs error)', () => {
    assert.notEqual(stateCopy('empty').title, stateCopy('filtered').title);
    assert.match(stateCopy('filtered').detail, /Nothing was deleted/);
    assert.match(stateCopy('error').detail, /saved/);
  });
  it('check-before-generate reflects real blockers', () => {
    const rows = checkBeforeGenerate({ topic: '', themeConfirmed: false, systemPaused: true, generateHint: 'Add a topic.' });
    assert.deepEqual(rows.map((r) => r.ok), [false, false, false, true]);
    assert.match(rows[3].value, /nothing publishes/);
  });
  it('card action: blocker first, one primary action', () => {
    assert.deepEqual(draftCardAction({ blocked: true, statusLabel: 'pending' }), { statusWord: 'Blocked', primaryAction: 'Fix blocker' });
    assert.equal(draftCardAction({ blocked: false, statusLabel: 'pending approval' }).primaryAction, 'Review');
  });
});
