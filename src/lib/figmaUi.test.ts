import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  authorizationTimeline,
  confidenceRows,
  confidenceSummary,
  evidenceBadge,
  filterCommands,
  pacingBlocks,
  sortDraftWall,
} from './figmaUi';

describe('evidenceBadge', () => {
  it('labels sample size honestly', () => {
    assert.equal(evidenceBadge({ sampleSize: 3 }).label, 'Measured · n=3');
    assert.ok(evidenceBadge({ sampleSize: 1 }).label.includes('n=1'));
    assert.equal(evidenceBadge({ licenceUnknown: true }).label, 'Licence unknown');
    assert.ok(evidenceBadge({ tbd: true }).label.includes('TBD'));
    assert.equal(evidenceBadge({}).label, 'Evidence not recorded');
  });
});

describe('pacingBlocks', () => {
  it('9 x 2.8s visualiser example totals 25.2s', () => {
    const p = pacingBlocks({ secondsPerShot: 2.8, shotCount: 9 });
    assert.equal(p.blocks.length, 9);
    assert.equal(p.totalSeconds, 25.2);
    assert.ok(p.label.includes('25.2s'));
  });
  it('derives count from target length and clamps', () => {
    assert.equal(pacingBlocks({ secondsPerShot: 2.5, targetSeconds: 25 }).blocks.length, 10);
    assert.ok(pacingBlocks({ secondsPerShot: 0.1, targetSeconds: 600 }).blocks.length <= 40);
  });
});

describe('approval confidence', () => {
  it('maps real checks to Pass/Check/Blocked, never a score', () => {
    const rows = confidenceRows([
      { label: 'Cuts', status: 'pass', detail: 'detected' },
      { label: 'Loudness', status: 'warn', detail: 'check file' },
      { label: 'Licence', status: 'fail', detail: 'unknown' },
    ]);
    assert.deepEqual(rows.map((r) => r.state), ['Pass', 'Check', 'Blocked']);
    assert.ok(confidenceSummary(rows).includes('blocked'));
    assert.ok(confidenceSummary(rows.slice(0, 1)).includes('approval is still required'));

    const personalRows = confidenceRows(
      [
        { label: 'Cuts', status: 'pass', detail: 'detected' },
        { label: 'Licence', status: 'fail', detail: 'unknown' },
      ],
      [],
      'personal',
    );
    assert.deepEqual(personalRows.map((r) => r.state), ['Pass', 'Check']);
    assert.match(confidenceSummary(personalRows), /nothing blocked/);
  });
});

describe('authorizationTimeline', () => {
  it('missing authorization blocks the first step', () => {
    const steps = authorizationTimeline({ hasAuthorization: false, authorizationValid: false });
    assert.equal(steps[0].state, 'blocked');
    assert.ok(steps[3].detail.includes('locked'));
  });
  it('approved clip completes every step', () => {
    const steps = authorizationTimeline({
      hasAuthorization: true,
      authorizationValid: true,
      authorisedBy: 'Creator',
      expiresAt: '2027-01-01',
      clipStatus: 'approved',
    });
    assert.ok(steps.every((s) => s.state === 'done'));
  });
});

describe('command palette + draft wall', () => {
  it('filters by label, hint and group', () => {
    const items = [
      { id: 'a', group: 'Create' as const, label: 'Create from a topic', hint: 'Type an idea' },
      { id: 'b', group: 'Go to' as const, label: 'Results', hint: 'Past reels' },
    ];
    assert.equal(filterCommands(items, 'topic').length, 1);
    assert.equal(filterCommands(items, 'go to').length, 1);
    assert.equal(filterCommands(items, '').length, 2);
  });
  it('blocked drafts sort first', () => {
    const sorted = sortDraftWall([
      { id: 'ok', blocked: false },
      { id: 'bad', blocked: true },
    ]);
    assert.equal(sorted[0].id, 'bad');
  });
});
