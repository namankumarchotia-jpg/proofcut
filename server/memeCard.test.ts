import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import {
  _resetMemeCardCacheForTests,
  detectMemeIntents,
  fetchImgflipMemes,
  memeCardStatus,
  memeTemplateToCandidate,
  rankMemeTemplates,
  rankMemeTemplatesForPoint,
  selectMemeCardForPoint,
  sourceMemeCardsForPoints,
  type MemeTemplate,
} from './memeCard';
import type { CreatorWorkspace } from '../src/types/studio';
import type { RapidListPoint } from '../src/lib/rapidListFormat';

const MEMES: MemeTemplate[] = [
  { id: '1', name: 'Distracted Boyfriend', url: 'https://i.imgflip.com/1.jpg', width: 1200, height: 800 },
  { id: '2', name: 'Robot Face', url: 'https://i.imgflip.com/2.jpg', width: 500, height: 500 },
  { id: '3', name: 'Facepalm', url: 'https://i.imgflip.com/3.jpg', width: 600, height: 400 },
  { id: '4', name: 'Surprised Pikachu', url: 'https://i.imgflip.com/4.jpg', width: 600, height: 600 },
];

describe('rankMemeTemplates', () => {
  it('ranks by name-token overlap and drops zero-overlap templates', () => {
    const ranked = rankMemeTemplates(MEMES, 'robot face reaction');
    assert.equal(ranked[0].name, 'Robot Face');
    assert.ok(ranked.every((m) => m.name !== 'Distracted Boyfriend'));
  });

  it('returns empty when nothing matches — no random meme', () => {
    assert.deepEqual(rankMemeTemplates(MEMES, 'quantum spreadsheet'), []);
    assert.deepEqual(rankMemeTemplates(MEMES, ''), []);
  });
});

describe('memeTemplateToCandidate licence honesty', () => {
  it('records licence unknown, never licensed stock', () => {
    const candidate = memeTemplateToCandidate(MEMES[1]);
    assert.equal(candidate.provider, 'Imgflip Meme');
    assert.equal(candidate.licence, 'licence unknown');
    assert.equal(candidate.mediaType, 'image');
  });
});

describe('fetchImgflipMemes', () => {
  it('parses the keyless catalogue and caches within TTL', async () => {
    _resetMemeCardCacheForTests();
    process.env.PROOFCUT_MEME_CACHE_FILE = `/tmp/imgflip-test-${Date.now()}.json`;
    let calls = 0;
    const fakeFetch = (async () => {
      calls += 1;
      return {
        ok: true,
        json: async () => ({
          success: true,
          data: { memes: MEMES.map((m) => ({ ...m })) },
        }),
      };
    }) as unknown as typeof fetch;
    const first = await fetchImgflipMemes(fakeFetch, 1_000_000);
    assert.equal(first.length, 4);
    const second = await fetchImgflipMemes(fakeFetch, 1_000_000 + 60_000);
    assert.equal(second.length, 4);
    assert.equal(calls, 1);
    _resetMemeCardCacheForTests();
  });

  it('returns empty on fetch failure with no cache — disclosed by caller', async () => {
    _resetMemeCardCacheForTests();
    process.env.PROOFCUT_MEME_CACHE_FILE = `/tmp/imgflip-test-missing-${Date.now()}.json`;
    const failingFetch = (async () => {
      throw new Error('network down');
    }) as unknown as typeof fetch;
    const result = await fetchImgflipMemes(failingFetch, Date.now());
    assert.deepEqual(result, []);
    _resetMemeCardCacheForTests();
    delete process.env.PROOFCUT_MEME_CACHE_FILE;
  });
});

describe('memeCardStatus', () => {
  it('says plainly when Giphy needs a key', () => {
    const saved = process.env.GIPHY_API_KEY;
    delete process.env.GIPHY_API_KEY;
    try {
      const status = memeCardStatus();
      assert.equal(status.imgflip, 'keyless');
      assert.equal(status.giphy, 'needs_key');
      assert.match(status.note, /GIPHY_API_KEY/);
      assert.match(status.note, /licence unknown/);
    } finally {
      if (saved != null) process.env.GIPHY_API_KEY = saved;
    }
  });
});

/** Subset of the real Imgflip catalogue names (live cache, 12 Dec 2026). */
const CATALOGUE: MemeTemplate[] = [
  'Drake Hotline Bling', 'Two Buttons', 'Distracted Boyfriend', 'UNO Draw 25 Cards',
  'Always Has Been', 'Disaster Girl', 'Epic Handshake', 'Running Away Balloon',
  'Sad Pablo Escobar', 'Waiting Skeleton', 'Change My Mind', 'Woman Yelling At Cat',
  'Trade Offer', "Y'all Got Any More Of That", 'One Does Not Simply',
  'Batman Slapping Robin', 'Mocking Spongebob', 'Squidward window', 'Is This A Pigeon',
  'Expanding Brain', 'This Is Fine', "They're The Same Picture", 'Megamind peeking',
  'Hide the Pain Harold', 'Pawn Stars Best I Can Do', 'Roll Safe Think About It',
  'Buff Doge vs. Cheems', 'Surprised Pikachu', 'Panik Kalm Panik',
  'Clown Applying Makeup', 'Left Exit 12 Off Ramp', 'The Scroll Of Truth',
  'Leonardo Dicaprio Cheers', 'Absolute Cinema', 'Grim Reaper Knocking Door',
  "Gru's Plan", 'Domino Effect', 'Evil Kermit', 'Monkey Puppet',
  'spiderman pointing at spiderman', 'Bernie I Am Once Again Asking For Your Support',
].map((name, i) => ({
  id: String(1000 + i), name, url: `https://i.imgflip.com/${1000 + i}.jpg`, width: 600, height: 600,
}));

describe('semantic meme matching (live-test 0/7 fix)', () => {
  it('scene nouns alone no longer decide: label/spoken intent does', () => {
    const sel = selectMemeCardForPoint(CATALOGUE, {
      label: 'Inflation eats your savings',
      spokenLine: 'Inflation silently eats your savings every year',
      visualQuery: 'clock time',
    });
    assert.ok(sel);
    assert.ok(['warning_danger', 'money_pain'].includes(sel.intent), sel.intent);
    assert.ok(['Disaster Girl', 'This Is Fine', "Y'all Got Any More Of That"].includes(sel.template.name), sel.template.name);
  });

  it('waiting point finds a waiting template, not a name match', () => {
    const sel = selectMemeCardForPoint(CATALOGUE, {
      label: 'You wait too long to invest',
      spokenLine: 'Waiting too long costs you years of growth',
      visualQuery: 'face camera',
    });
    assert.equal(sel?.template.name, 'Waiting Skeleton');
    assert.equal(sel?.intent, 'waiting_time');
  });

  it('choice and truth points select by meaning', () => {
    assert.equal(
      selectMemeCardForPoint(CATALOGUE, {
        label: 'Choose habits over motivation',
        spokenLine: 'Choose systems instead of motivation every day',
        visualQuery: 'desk notebook',
      })?.intent,
      'choice_dilemma'
    );
    assert.equal(
      selectMemeCardForPoint(CATALOGUE, {
        label: 'Nobody tells you the truth about rent',
        spokenLine: 'Nobody tells you rent eats your salary first',
        visualQuery: 'apartment keys',
      })?.template.name,
      'The Scroll Of Truth'
    );
  });

  it('most rapid-list points get a plausible card', () => {
    const points = [
      { label: 'Inflation eats your savings', spokenLine: 'Inflation eats your savings every year', visualQuery: 'clock time' },
      { label: 'Cash sitting idle loses value', spokenLine: 'Idle cash loses value while prices rise', visualQuery: 'cash fingers' },
      { label: 'Prices rise faster than interest', spokenLine: 'Prices rise faster than bank interest', visualQuery: 'chart graph' },
      { label: 'You wait too long to invest', spokenLine: 'Waiting too long costs years of growth', visualQuery: 'face camera' },
      { label: 'Start small, start today', spokenLine: 'Start small today instead of waiting for a big salary', visualQuery: 'coins jar' },
      { label: 'Compound growth beats timing', spokenLine: 'Compound growth beats timing the market', visualQuery: 'plant growth' },
      { label: 'Keeping cash feels safe', spokenLine: 'Keeping cash feels safe but it is not', visualQuery: 'wallet desk' },
    ];
    const matched = points.filter((p) => selectMemeCardForPoint(CATALOGUE, p));
    assert.ok(matched.length >= 6, `matched ${matched.length}/7`);
  });

  it('neutral factual point gets an honest no-card, never random', () => {
    assert.equal(
      selectMemeCardForPoint(CATALOGUE, {
        label: 'Photosynthesis uses sunlight',
        spokenLine: 'Plants convert sunlight into energy',
        visualQuery: 'leaf sunlight',
      }),
      null
    );
    assert.deepEqual(detectMemeIntents({ label: 'Photosynthesis uses sunlight' }), []);
  });

  it('selections are cached per point text + catalogue', () => {
    _resetMemeCardCacheForTests();
    const point = { label: 'Inflation eats your savings', spokenLine: 'x', visualQuery: 'clock' };
    const first = rankMemeTemplatesForPoint(CATALOGUE, point);
    const second = rankMemeTemplatesForPoint(CATALOGUE, point);
    assert.ok(first.length > 0);
    // Batch 84: cache returns copies (shared objects were
    // poisonable by the first caller), equal but not identical.
    assert.deepEqual(first[0], second[0]);
    assert.notEqual(first[0], second[0]);
  });

  it('sourceMemeCardsForPoints fills distinct cards, licence unknown', async () => {
    _resetMemeCardCacheForTests();
    process.env.PROOFCUT_MEME_CACHE_FILE = `/tmp/imgflip-semantic-${Date.now()}.json`;
    const realFetch = globalThis.fetch;
    const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(1024, 7), Buffer.from([0xff, 0xd9])]) // batch89 EOI tail;
    globalThis.fetch = (async () =>
      new Response(jpeg, { status: 200, headers: { 'content-type': 'image/jpeg' } })) as typeof fetch;
    const catalogueFetch = (async () => ({
      ok: true,
      json: async () => ({ success: true, data: { memes: CATALOGUE } }),
    })) as unknown as typeof fetch;
    const workspace = { id: 'test-ws-meme-semantic', materials: [] } as unknown as CreatorWorkspace;
    const points: RapidListPoint[] = [
      { index: 1, kind: 'point', label: 'Inflation eats your savings', spokenLine: 'Inflation eats your savings', visualQuery: 'clock time' },
      { index: 2, kind: 'point', label: 'You wait too long', spokenLine: 'Waiting too long costs years', visualQuery: 'face camera' },
      { index: 3, kind: 'point', label: 'Choose habits over motivation', spokenLine: 'Choose systems instead', visualQuery: 'desk' },
      { index: 4, kind: 'cta', label: 'Save this', spokenLine: 'Save this', visualQuery: '' },
    ];
    try {
      const out = await sourceMemeCardsForPoints({ workspace, points, fetchImpl: catalogueFetch, downloadFetchImpl: globalThis.fetch });
      assert.equal(out.sourcedCount, 3);
      const cardIds = points.slice(0, 3).map((p) => p.cardAssetId);
      assert.ok(cardIds.every(Boolean));
      assert.equal(new Set(cardIds).size, 3);
      for (const p of points.slice(0, 3)) {
        assert.equal(p.cardLicence, 'licence unknown');
        assert.match(p.cardNote ?? '', /intent|name matches/);
      }
      assert.equal(points[3].cardAssetId, undefined);
      const assets = (workspace as unknown as { materials: Array<{ licence: string; commercialAllowed: boolean; origin: string }> }).materials;
      assert.ok(assets.every((a) => a.licence === 'licence unknown' && a.commercialAllowed === false && a.origin === 'third_party_reference'));
    } finally {
      globalThis.fetch = realFetch;
      _resetMemeCardCacheForTests();
      delete process.env.PROOFCUT_MEME_CACHE_FILE;
      fs.rmSync(path.resolve(process.cwd(), 'data', 'creators', 'test-ws-meme-semantic'), { recursive: true, force: true });
    }
  });
});
