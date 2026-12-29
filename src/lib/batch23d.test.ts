import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  CAPTION_A11Y, CLIFF_THRESHOLD, ENDING_WEIGHTS, PLATFORM_PRESETS,
  auditCaptionAccessibility, auditCommentEnding, compareVersions,
  planPlatformExports, predictRetentionCliffs,
} from './reelFinishOptions';

// Batch 23D — dry fixtures only; no network/quota/publish.

describe('version compare (approval diff)', () => {
  const v1 = [
    { id: 's1', spokenLine: 'Hook line', captionText: 'hook', durationSec: 3, licenceLabel: 'buyer clip' },
    { id: 's2', spokenLine: 'Payoff', captionText: 'payoff', durationSec: 4, licenceLabel: 'stock:pexels' },
  ];
  it('identical versions need no re-approval', () => {
    const d = compareVersions(v1, v1.map((s) => ({ ...s })));
    assert.equal(d.changes.length, 0);
    assert.equal(d.requiresReapproval, false);
    assert.deepEqual(d.unchangedSceneIds, ['s1', 's2']);
  });
  it('licence change is material and forces re-approval', () => {
    const d = compareVersions(v1, [v1[0], { ...v1[1], licenceLabel: 'youtube:unknown' }]);
    assert.equal(d.requiresReapproval, true);
    assert.ok(d.changes[0].kinds.includes('licence'));
    assert.match(d.changes[0].detail, /re-verify rights/);
  });
  it('caption-only change is cosmetic; add/remove and duration tracked', () => {
    const d = compareVersions(v1, [{ ...v1[0], captionText: 'HOOK', durationSec: 5 }, { id: 's3', spokenLine: 'New' }]);
    assert.equal(d.changes.find((c) => c.sceneId === 's1')?.material, false);
    assert.ok(d.changes.some((c) => c.kinds.includes('added')));
    assert.ok(d.changes.some((c) => c.kinds.includes('removed')));
    assert.equal(d.totalDurationDeltaSec, -2);
    assert.equal(d.requiresReapproval, true); // add/remove are material
  });
  it('stake edit flagged as buyer-supplied check', () => {
    const d = compareVersions([{ id: 's1', stakeText: 'my rent rose' }], [{ id: 's1', stakeText: 'invented figure' }]);
    assert.match(d.changes[0].detail, /never invented/);
  });
});

describe('retention cliff predictor', () => {
  it('flags a long setup stretch with no device/payoff', () => {
    const r = predictRetentionCliffs([
      { id: 'hook', startSec: 0, endSec: 3, hasRetentionDevice: true, deliversPayoff: true },
      { id: 'setup', startSec: 3, endSec: 16, isSetupOnly: true, spokenWords: 30 },
      { id: 'payoff', startSec: 16, endSec: 20, hasRetentionDevice: true, deliversPayoff: true },
    ]);
    assert.ok(r.cliffs.some((c) => c.beatId === 'setup'));
    assert.ok(r.cliffs[0].hazard >= CLIFF_THRESHOLD);
    assert.match(r.label, /not measured retention/);
  });
  it('regular devices + payoffs produce no cliffs', () => {
    const beats = [0, 5, 10, 15].map((t, i) => ({
      id: `b${i}`, startSec: t, endSec: t + 5, hasRetentionDevice: i % 2 === 0, deliversPayoff: true, spokenWords: 12,
    }));
    assert.equal(predictRetentionCliffs(beats).cliffs.length, 0);
  });
  it('empty input is safe', () => {
    assert.deepEqual(predictRetentionCliffs([]).cliffs, []);
  });
});

describe('accessibility caption audit', () => {
  it('passes a readable, high-contrast cue', () => {
    const r = auditCaptionAccessibility([
      { id: 'c1', startSec: 0, endSec: 2, text: 'Rent rose again', textHex: '#ffffff', backgroundHex: '#000000' },
    ]);
    assert.equal(r.verdict, 'pass');
  });
  it('fails fast, short, low-contrast and overlapping cues', () => {
    const r = auditCaptionAccessibility([
      { id: 'c1', startSec: 0, endSec: 0.5, text: 'This caption is far too long to read in half a second flat', textHex: '#888888', backgroundHex: '#999999' },
      { id: 'c2', startSec: 0.4, endSec: 2, text: 'overlap', textHex: '#ffffff', backgroundHex: '#000000' },
    ]);
    assert.equal(r.verdict, 'fail');
    assert.ok(r.cues[0].charsPerSec > CAPTION_A11Y.failCps);
    assert.ok(r.cues[0].issues.some((i) => i.includes('contrast')));
    assert.ok(r.cues[0].issues.some((i) => i.includes('overlaps')));
  });
  it('missing contrast is warn/unverified, never assumed pass', () => {
    const r = auditCaptionAccessibility([{ id: 'c1', startSec: 0, endSec: 2, text: 'Hello there' }]);
    assert.equal(r.verdict, 'warn');
    assert.match(r.cues[0].issues.join(' '), /unverified/);
  });
});

describe('platform export presets', () => {
  it('presets differ per platform and carry verify notes', () => {
    assert.notEqual(PLATFORM_PRESETS.tiktok.insets.right, PLATFORM_PRESETS.instagram_reels.insets.right);
    for (const p of Object.values(PLATFORM_PRESETS)) assert.match(p.verifyNote, /Planning defaults/);
  });
  it('blocks unapproved or licence-incomplete exports', () => {
    const r = planPlatformExports({ slug: 'My Reel!', platforms: ['tiktok', 'youtube_shorts'], licenceLedgerComplete: false, approved: false });
    assert.equal(r.blocked.length, 2);
    assert.equal(r.exports[0].filename, 'my-reel-tiktok-1080x1920.mp4');
  });
  it('approved + ledger complete has no blocks', () => {
    const r = planPlatformExports({ slug: 'x', platforms: ['instagram_reels'], licenceLedgerComplete: true, approved: true });
    assert.deepEqual(r.blocked, []);
  });
});

describe('comment-inviting ending audit', () => {
  it('rewards specific binary question addressed to viewer', () => {
    const r = auditCommentEnding({ endingLine: 'Would you keep cash in savings or move it?', topicNoun: 'savings' });
    assert.equal(r.score, 1);
    assert.deepEqual(r.problems, []);
  });
  it('penalises engagement bait and generic follow endings', () => {
    const r = auditCommentEnding({ endingLine: 'Follow for more and tag a friend', topicNoun: 'savings' });
    assert.ok(r.score < ENDING_WEIGHTS.question);
    assert.ok(r.problems.some((p) => p.includes('engagement-bait')));
  });
});
