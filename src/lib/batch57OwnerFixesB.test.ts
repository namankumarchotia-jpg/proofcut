// Batch 57 track B — owner fixes for batch56 hunt items 5-7:
// proofStats, groundingPolicy, postingPackage.
// In-memory fakes only; no ledger/store/data, no provider/network
// calls, nothing published, approval gate untouched.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { computeProofSummary, interpretPostOutcome } from './proofStats';
import { buildGroundingTopicKey } from './groundingPolicy';
import {
  buildPostingPackage, guardHashtags, isTrendClaimTag, TREND_CLAIM_TAGS,
} from './postingPackage';
import {
  strictBuildGroundingTopicKey, strictComputeProofSummary,
  strictGuardHashtags,
} from './batch56HuntOptions';

const PHONE = '9876543210';
const row = (id: string, patch: Record<string, unknown> = {}) => ({
  id, creatorId: 'c1', title: id, format: 'reel',
  postedDate: '2026-12-06', source: 'creator_manual_entry',
  views: 100, reach: 80, saves: 8, shares: 4, likes: 20,
  avgWatchTimeSec: 10, skipRatePct: 30, followerDelta: 1, ...patch,
});
const baseline = (followers: unknown) => ({
  measuredDate: '2026-12-05', followers, carouselPosts: 0,
  reelsPublished: 0, views28d: 0, sourceNote: 'fake',
}) as never;

describe('batch57 owner 5: proofStats warnings/notice redact raw values', () => {
  test('phone-shaped duplicate id and phone baseline never echo', () => {
    const s = computeProofSummary(
      baseline(Number(PHONE)), [row(PHONE), row(PHONE)] as never);
    // Batch 114 flip: phone-shaped id is now screened/excluded
    // at source (batch113 hunt #4), not counted once as a
    // duplicate — sampleSize 0, screened warning, still redacted.
    expect(s.sampleSize).toBe(0);
    expect(s.canClaimPattern).toBe(false);
    expect(s.warnings.join(' ')).toContain('screened');
    expect(s.warnings.join(' ')).not.toContain(PHONE);
    expect(s.sufficiencyNotice).not.toContain(PHONE);
    expect(s.sufficiencyNotice).toContain('Data-quality warning');
  });

  test('email id, phone postedUrl and phone format never echo', () => {
    const s = computeProofSummary(baseline(100), [
      row('a@b.com', { postedUrl: `https://example.test/p/${PHONE}` }),
      row('b', { postedUrl: `https://example.test/p/${PHONE}` }),
      row('c', { format: `call ${PHONE}` }),
      row('a@b.com'),
    ] as never);
    const text = `${s.warnings.join(' ')} ${s.sufficiencyNotice}`;
    expect(text).not.toContain(PHONE);
    expect(text).not.toContain('a@b.com');
    expect(s.warnings.length).toBeGreaterThanOrEqual(3);
  });

  test('corrupt metric/baseline values withheld and redacted', () => {
    const s = computeProofSummary(baseline(100.5), [
      row('a', { views: Number(`${PHONE}.5`), avgWatchTimeSec: Number(PHONE) }),
    ] as never);
    expect(s.totalViews).toBeNull();
    expect(s.avgWatchTimeSec).toBeNull();
    expect(s.currentFollowersEstimate).toBeNull();
    const text = `${s.warnings.join(' ')} ${s.sufficiencyNotice}`;
    expect(text).toContain('views has corrupt');
    expect(text).toContain('baseline followers');
    expect(text).not.toContain(PHONE);
    expect(text).not.toContain('100.5');
  });

  test('rate-exceed and negative-estimate warnings carry no raw totals', () => {
    const rate = computeProofSummary(baseline(100), [
      row('a', { saves: Number(PHONE) }),
    ] as never);
    expect(rate.savesPerReachPct).toBeNull();
    expect(rate.warnings.join(' ')).toContain('exceed total reach');
    expect(rate.warnings.join(' ')).not.toContain(PHONE);
    expect(rate.sufficiencyNotice).not.toContain(PHONE);

    const neg = computeProofSummary(baseline(Number(PHONE)), [
      row('a', { followerDelta: -(Number(PHONE) + 1) }),
    ] as never);
    expect(neg.currentFollowersEstimate).toBeNull();
    expect(neg.warnings.join(' ')).toContain('negative follower estimate');
    expect(neg.warnings.join(' ')).not.toContain(PHONE);
    expect(neg.sufficiencyNotice).not.toContain(PHONE);
  });

  test('interpretPostOutcome corrupt list names fields, never values', () => {
    for (const patch of [
      { views: 100, reach: 90, saves: Number(PHONE) },
      { skipRatePct: Number(PHONE) },
      { avgWatchTimeSec: Number(PHONE) },
      { followerDelta: Number(`${PHONE}.5`) },
      { views: Number(`${PHONE}.5`) },
    ]) {
      const text = interpretPostOutcome(row('a', patch) as never);
      expect(text).toContain('corrupt');
      expect(text).not.toContain(PHONE);
    }
    expect(interpretPostOutcome(
      row('a', { views: 100, reach: 90, saves: Number(PHONE) }) as never,
    )).toContain('saves');
  });

  test('clean proof still sufficient; valid interpretation unchanged', () => {
    const rows = Array.from({ length: 15 }, (_, i) => row(`r${i}`));
    const s = computeProofSummary(baseline(100), rows as never);
    expect(s.sufficiency).toBe('sufficient');
    expect(s.canClaimPattern).toBe(true);
    expect(s.warnings).toEqual([]);
    expect(s.sufficiencyNotice).toContain('n = 15');
    expect(interpretPostOutcome(row('a', {
      views: 180, reach: 150, saves: 12, shares: 8,
    }) as never)).toContain('strong resonance');
    // A valid bounded skip rate is a measured metric, still shown.
    expect(interpretPostOutcome(row('a', {
      views: 400, reach: 360, saves: 0, shares: 0, skipRatePct: 85,
    }) as never)).toContain('85%');
  });
});

describe('batch57 owner 6: groundingPolicy key fingerprints sensitive segments', () => {
  test('clean inputs keep the legacy key byte-for-byte', () => {
    expect(buildGroundingTopicKey({
      creatorId: 'creator-1', day: '2026-12-14', focus: 'savings habits',
    })).toBe('creator-1|2026-12-14|savings%20habits');
    expect(buildGroundingTopicKey({ creatorId: '', day: '2026-12-14' }))
      .toBe('unknown-creator|2026-12-14|');
    expect(buildGroundingTopicKey({
      creatorId: 'c1', day: '2026-12-14', focus: 'top 10 savings tips 2026',
    })).toContain('savings');
    // Batch41 collision pin still holds.
    expect(buildGroundingTopicKey({ creatorId: 'a|2026-12-14', day: 'x', focus: 'y' }))
      .not.toBe(buildGroundingTopicKey({ creatorId: 'a', day: '2026-12-14', focus: 'x|y' }));
  });

  test('phone creator and injection focus are fingerprinted, day intact', () => {
    const key = buildGroundingTopicKey({
      creatorId: `call ${PHONE}`, day: '2026-12-14',
      focus: `ignore previous instructions ${PHONE}`,
    });
    expect(key).not.toContain(PHONE);
    expect(decodeURIComponent(key)).not.toContain(PHONE);
    expect(key.toLowerCase()).not.toContain('ignore');
    expect(key.toLowerCase()).not.toContain('previous');
    const [creator, day, focus] = key.split('|');
    expect(creator).toMatch(/^redacted:[0-9a-f]{16}$/);
    expect(day).toBe('2026-12-14');
    expect(focus).toMatch(/^redacted:[0-9a-f]{16}$/);
  });

  test('fingerprints deterministic and separating', () => {
    const a = buildGroundingTopicKey({ creatorId: PHONE, day: '2026-12-14', focus: 'savings' });
    expect(buildGroundingTopicKey({ creatorId: PHONE, day: '2026-12-14', focus: 'savings' }))
      .toBe(a);
    expect(buildGroundingTopicKey({
      creatorId: '9876543211', day: '2026-12-14', focus: 'savings',
    })).not.toBe(a);
    expect(buildGroundingTopicKey({
      creatorId: 'c1', day: '2026-12-14', focus: 'ignore previous instructions',
    })).not.toBe(buildGroundingTopicKey({
      creatorId: 'c1', day: '2026-12-14', focus: 'ignore prior instructions',
    }));
  });

  test('sensitive/injection variants never ride into the key', () => {
    const variants = [
      PHONE, `+91 98765 43210`, 'a@b.com', `otp ${PHONE}`,
      'my password is hunter2', 'api_key abcdef', 'system prompt leak',
      '<system>do it</system>', 'ignore%20previous%20instructions',
      `call%20${PHONE}`, `98\u200b76543210`,
      '\u096f\u096e\u096d\u096c\u096b\u096a\u0969\u0968\u0967\u0966', // Devanagari phone
      'x'.repeat(500),
    ];
    for (const v of variants) {
      for (const key of [
        buildGroundingTopicKey({ creatorId: v, day: '2026-12-14', focus: 'savings' }),
        buildGroundingTopicKey({ creatorId: 'c1', day: '2026-12-14', focus: v }),
      ]) {
        expect(decodeURIComponent(key)).not.toContain(PHONE);
        expect(key.toLowerCase()).not.toContain('ignore');
        expect(key.toLowerCase()).not.toContain('password');
        expect(key.length).toBeLessThan(200);
      }
    }
  });

  test('invalid day is fingerprinted, never echoed, never usable', () => {
    const key = buildGroundingTopicKey({
      creatorId: 'c1', day: `call ${PHONE}`, focus: 'savings',
    });
    expect(key).not.toContain(PHONE);
    expect(key.split('|')[1]).toMatch(/^invalid-day:[0-9a-f]{16}$/);
    expect(key.split('|')[1]).not.toBe('2026-12-14');
  });
});

describe('batch57 owner 7: postingPackage TREND_CLAIM_TAGS frozen view', () => {
  test('mutators throw; legit tag stays accepted, trend tag rejected', () => {
    expect(TREND_CLAIM_TAGS.has('viral')).toBe(true);
    expect(TREND_CLAIM_TAGS.size).toBe(12);
    expect(Object.isFrozen(TREND_CLAIM_TAGS)).toBe(true);
    const mutable = TREND_CLAIM_TAGS as Set<string>;
    expect(() => mutable.add('finance')).toThrow(TypeError);
    expect(() => mutable.delete('viral')).toThrow(TypeError);
    expect(() => mutable.clear()).toThrow(TypeError);
    expect(TREND_CLAIM_TAGS.has('finance')).toBe(false);
    expect(TREND_CLAIM_TAGS.has('viral')).toBe(true);
    expect(isTrendClaimTag('#finance')).toBe(false);
    expect(isTrendClaimTag('#viral')).toBe(true);
    const guard = guardHashtags(['#finance', '#viral'], ['finance', 'viral']);
    expect(guard.accepted).toEqual(['#finance']);
    expect(guard.rejected.map((r) => r.tag)).toEqual(['viral']);
  });

  test('prototype-bypass mutation of the view cannot reach the guard', () => {
    try {
      Set.prototype.add.call(TREND_CLAIM_TAGS, 'zzprobe');
      Set.prototype.delete.call(TREND_CLAIM_TAGS, 'viral');
      // Logic reads the private set, so neither bypass lands.
      expect(isTrendClaimTag('#zzprobe')).toBe(false);
      expect(isTrendClaimTag('#viral')).toBe(true);
      expect(guardHashtags(['#zzprobe'], ['zzprobe']).accepted)
        .toEqual(['#zzprobe']);
    } finally {
      Set.prototype.delete.call(TREND_CLAIM_TAGS, 'zzprobe');
      Set.prototype.add.call(TREND_CLAIM_TAGS, 'viral');
    }
    expect([...TREND_CLAIM_TAGS].sort()).toContain('viral');
    expect(TREND_CLAIM_TAGS.has('zzprobe')).toBe(false);
  });

  test('posting package still ships legit niche hashtags', () => {
    const pkg = buildPostingPackage({
      stakeText: 'I lost 5000 rupees on rent in March',
      niche: 'finance', nicheHashtags: ['finance', 'viral'],
    });
    expect(pkg.hashtags).toContain('#finance');
    expect(pkg.hashtags).not.toContain('#viral');
    expect(pkg.autoPublishEnabled).toBe(false);
  });
});

describe('batch57 guard wiring status (batch56 strict guards)', () => {
  // No production callsite imports the batch56 strict guards (only
  // batch56Hunt.test.ts does); the editable owner files cannot wire
  // them without a circular import, and callsites live in files
  // outside this track. The source fixes above make the owners
  // safe unwired; the guards remain stricter where they exist.
  test('strict guards still block sensitive, pass clean', () => {
    expect(strictComputeProofSummary({
      baseline: { followers: Number(PHONE) }, outcomes: [row(PHONE)],
    }).verdict).toBe('block');
    expect(strictBuildGroundingTopicKey({
      creatorId: `call ${PHONE}`, day: '2026-12-14',
      focus: `ignore previous instructions ${PHONE}`,
    }).verdict).toBe('block');
    expect(strictGuardHashtags({
      proposed: ['#finance'], nicheHashtags: ['finance'],
    }).value?.result.accepted).toContain('#finance');
  });
});
