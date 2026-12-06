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
