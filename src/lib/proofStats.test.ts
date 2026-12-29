import test from 'node:test';
import assert from 'node:assert/strict';
import { computeProofSummary, interpretPostOutcome } from './proofStats';
import type { CreatorBaseline, PostOutcome } from '../types/studio';

const baseline: CreatorBaseline = {
  measuredDate: '2026-12-05',
  followers: 3,
  carouselPosts: 2,
  reelsPublished: 0,
  views28d: 15,
  sourceNote: 'Typed by creator',
};

test('computeProofSummary keeps missing metrics null (never zero) and refuses conclusions below 5 Reels', () => {
  const pendingPost: PostOutcome = {
    id: 'o1',
    creatorId: 'dead_deeds',
    title: 'First Reel',
    format: 'reel',
    postedDate: '2026-12-06',
    source: 'creator_manual_entry',
    views: null,
    reach: null,
    saves: null,
    shares: null,
    likes: null,
    avgWatchTimeSec: null,
    skipRatePct: null,
    followerDelta: null,
  };
  const s = computeProofSummary(baseline, [pendingPost]);
  assert.equal(s.totalViews, null);
  assert.equal(s.sendsPerReachPct, null);
  assert.equal(s.sufficiency, 'insufficient');
  assert.equal(s.canClaimPattern, false);
});

test('interpretPostOutcome distinguishes high views without sends from modest views with strong sends', () => {
  const highViewsNoSends = interpretPostOutcome({
    id: 'a',
    creatorId: 'dead_deeds',
    title: 'A',
    format: 'reel',
    postedDate: '2026-12-06',
    source: 'creator_manual_entry',
    views: 1200,
    reach: 1000,
    saves: 0,
    shares: 0,
    likes: 40,
    avgWatchTimeSec: 6,
    skipRatePct: 45,
    followerDelta: 0,
  });
  assert.match(highViewsNoSends, /without saves or DM sends/i);

  const smallViewsHighSends = interpretPostOutcome({
    id: 'b',
    creatorId: 'dead_deeds',
    title: 'B',
    format: 'reel',
    postedDate: '2026-12-07',
    source: 'creator_manual_entry',
    views: 180,
    reach: 150,
    saves: 12,
    shares: 8,
    likes: 20,
    avgWatchTimeSec: 15,
    skipRatePct: 28,
    followerDelta: 4,
  });
  assert.match(smallViewsHighSends, /high sends\/saves per reach/i);
});

// Batch 33 regressions: batch32 proof defects fixed at source —
// duplicate/fractional rows reached 'sufficient' + pattern claim.
function reel(id: string, patch: Partial<PostOutcome> = {}): PostOutcome {
  return {
    id,
    creatorId: 'dead_deeds',
    title: id,
    format: 'reel',
    postedDate: '2026-12-06',
    source: 'creator_manual_entry',
    views: 100,
    reach: 80,
    saves: 8,
    shares: 4,
    likes: 20,
    avgWatchTimeSec: 10,
    skipRatePct: 30,
    followerDelta: 1,
    ...patch,
  };
}
const bigBaseline: CreatorBaseline = { ...baseline, followers: 100 };

test('batch33: 15 copies of one fractional row are n=1, insufficient, no pattern', () => {
  const row = reel('a', { views: 100.5, followerDelta: 1.5 });
  const s = computeProofSummary(bigBaseline, Array(15).fill(row));
  assert.equal(s.sampleSize, 1);
  assert.equal(s.reelsCount, 1);
  assert.equal(s.sufficiency, 'insufficient');
  assert.equal(s.canClaimPattern, false);
  assert.equal(s.totalViews, null); // fractional count withheld, not 1507.5
  assert.equal(s.netFollowerDelta, null);
  assert.ok(s.warnings.some((w) => /duplicated/.test(w)));
  assert.ok(s.warnings.some((w) => /views has corrupt/.test(w)));
});

test('batch33: 15 distinct fractional rows still never reach sufficient/pattern', () => {
  const rows = Array.from({ length: 15 }, (_, i) => reel(`r${i}`, { saves: 8.5 }));
  const s = computeProofSummary(bigBaseline, rows);
  assert.equal(s.reelsCount, 15);
  assert.equal(s.sufficiency, 'directional'); // capped by data-quality warning
  assert.equal(s.canClaimPattern, false);
  assert.equal(s.totalSaves, null);
  assert.equal(s.savesPerReachPct, null);
});

test('batch33: dedupe by id and postedUrl, first row wins; missing id not counted', () => {
  const rows = [
    reel('a', { postedUrl: 'https://example.test/p/1', views: 100 }),
    reel('a', { postedUrl: 'https://example.test/p/2', views: 999 }), // dup id
    reel('b', { postedUrl: 'https://example.test/p/1', views: 999 }), // dup url
    reel('  ', { views: 999 }), // no usable id
    reel('c', { views: 50 }),
  ];
  const s = computeProofSummary(bigBaseline, rows);
  assert.equal(s.sampleSize, 2);
  assert.equal(s.totalViews, 150);
  assert.equal(s.canClaimPattern, false);
  assert.ok(s.warnings.length >= 3);
});

test('batch33: 15 distinct clean Reels still reach sufficient + pattern', () => {
  const rows = Array.from({ length: 15 }, (_, i) => reel(`r${i}`));
  const s = computeProofSummary(bigBaseline, rows);
  assert.equal(s.sufficiency, 'sufficient');
  assert.equal(s.canClaimPattern, true);
  assert.deepEqual(s.warnings, []);
  assert.equal(s.totalViews, 1500);
});

test('batch33: fractional baseline/delta withheld; fractional outcome is corrupt to interpret', () => {
  const s = computeProofSummary({ ...bigBaseline, followers: 100.5 }, [reel('a')]);
  assert.equal(s.currentFollowersEstimate, null);
  assert.ok(s.warnings.some((w) => /baseline followers/.test(w)));
  assert.match(interpretPostOutcome(reel('a', { views: 100.5 })), /corrupt/);
  assert.match(interpretPostOutcome(reel('a', { followerDelta: 0.5 })), /corrupt/);
});
