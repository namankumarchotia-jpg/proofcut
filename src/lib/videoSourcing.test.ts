import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildYtDlpArgs,
  buildYouTubeSearchUrl,
  extractInstagramShortcode,
  fetchImgflipMemes,
  findImgflipTemplateForMeme,
  isInstagramUrl,
  isYouTubeWatchUrl,
  parseGiphySearchResponse,
  parseImgflipMemesResponse,
  parseIso8601Duration,
  parseYouTubeSearchResponse,
  rankImgflipTemplatesForQuery,
  searchGiphyMemes,
  searchYouTubeVideos,
  videoSourceLicence,
  type ImgflipTemplate,
} from './videoSourcing';
// Server-side yt-dlp runner: imported so the missing-binary path can be
// tested with a mocked runner and no real download. bun test runs in Node,
// so the server module graph loads here.
import { downloadVideoWithYtDlp } from '../../server/videoSourcing';

// ── Fixtures (mock data only — no real download or network call happens) ──

const YOUTUBE_SEARCH_FIXTURE = {
  items: [
    {
      id: { videoId: 'abc12345678' },
      snippet: {
        title: 'Index funds explained in 60 seconds',
        channelTitle: 'Finance Channel',
        channelId: 'UCtest123',
        publishedAt: '2026-11-01T10:00:00Z',
        thumbnails: {
          high: { url: 'https://i.ytimg.com/vi/abc12345678/hqdefault.jpg' },
        },
      },
    },
    {
      id: { videoId: 'def98765432' },
      snippet: {
        title: 'Why savers lose to inflation',
        channelTitle: 'Money Talks',
        thumbnails: {
          medium: { url: 'https://i.ytimg.com/vi/def98765432/mqdefault.jpg' },
        },
      },
    },
    {
      // No videoId — must be skipped, never crash the parse.
      id: { kind: 'youtube#channel' },
      snippet: { title: 'A channel, not a video' },
    },
  ],
};

const YOUTUBE_DETAILS_FIXTURE = {
  items: [
    { id: 'abc12345678', contentDetails: { duration: 'PT1M30S' } },
    { id: 'def98765432', contentDetails: { duration: 'PT45S' } },
  ],
};

const IMGFLIP_FIXTURE = {
  success: true,
  data: {
    memes: [
      { id: '181913649', name: 'Drake Hotline Bling', url: 'https://i.imgflip.com/30b1gx.jpg', width: 1200, height: 1200, box_count: 2 },
      { id: '112345678', name: 'Anupama Avengers Doomsday', url: 'https://i.imgflip.com/anupama.jpg', width: 800, height: 800, box_count: 2 },
      { id: '135256802', name: 'Aura Farming', url: 'https://i.imgflip.com/aura.jpg', width: 600, height: 600, box_count: 2 },
      { id: '102156234', name: 'Mocking Spongebob', url: 'https://i.imgflip.com/sponge.jpg', width: 500, height: 500, box_count: 2 },
    ],
  },
};

const GIPHY_FIXTURE = {
  data: [
    {
      id: 'giphy1',
      title: 'Funny reaction gif',
      url: 'https://giphy.com/gifs/giphy1',
      username: 'someone',
      images: { original_mp4: { mp4: 'https://media.giphy.com/media/giphy1/giphy.mp4' } },
    },
    {
      id: 'giphy2',
      title: 'No mp4 rendition here',
      url: 'https://giphy.com/gifs/giphy2',
      images: { original: { url: 'https://media.giphy.com/media/giphy2/giphy.gif' } },
    },
  ],
};

function mockFetchForYouTube() {
  return (async (url: string) => {
    if (url.includes('/youtube/v3/search')) {
      return { ok: true, json: async () => YOUTUBE_SEARCH_FIXTURE };
    }
    if (url.includes('/youtube/v3/videos')) {
      return { ok: true, json: async () => YOUTUBE_DETAILS_FIXTURE };
    }
    return { ok: false, json: async () => ({}) };
  }) as unknown as typeof fetch;
}

describe('videoSourcing — YouTube search', () => {
  it('builds a search URL with snippet, type=video, query and key', () => {
    const url = buildYouTubeSearchUrl('index funds', 'KEY123', 5);
    assert.ok(url.startsWith('https://www.googleapis.com/youtube/v3/search'));
    const parsed = new URL(url);
    assert.equal(parsed.searchParams.get('part'), 'snippet');
    assert.equal(parsed.searchParams.get('type'), 'video');
    assert.equal(parsed.searchParams.get('q'), 'index funds');
    assert.equal(parsed.searchParams.get('key'), 'KEY123');
    assert.equal(parsed.searchParams.get('maxResults'), '5');
  });

  it('parses search results into candidates and skips items without a videoId', () => {
    const out = parseYouTubeSearchResponse(YOUTUBE_SEARCH_FIXTURE);
    assert.equal(out.length, 2);
    assert.equal(out[0].videoId, 'abc12345678');
    assert.equal(out[0].watchUrl, 'https://www.youtube.com/watch?v=abc12345678');
    assert.equal(out[0].channelTitle, 'Finance Channel');
    assert.equal(
      out[0].thumbnailUrl,
      'https://i.ytimg.com/vi/abc12345678/hqdefault.jpg'
    );
    // Second item falls back to the medium thumbnail.
    assert.equal(out[1].thumbnailUrl, 'https://i.ytimg.com/vi/def98765432/mqdefault.jpg');
  });

  it('returns [] without calling fetch when no API key is configured', async () => {
    let called = false;
    const neverFetch = (async () => {
      called = true;
      throw new Error('fetch must not be called without a key');
    }) as unknown as typeof fetch;
    const out = await searchYouTubeVideos('index funds', { apiKey: null, fetchImpl: neverFetch });
    assert.deepEqual(out, []);
    assert.equal(called, false);
  });

  it('returns [] gracefully when the network throws', async () => {
    const throwingFetch = (async () => {
      throw new Error('network down');
    }) as unknown as typeof fetch;
    const out = await searchYouTubeVideos('index funds', {
      apiKey: 'KEY123',
      fetchImpl: throwingFetch,
    });
    assert.deepEqual(out, []);
  });

  it('attaches durations from the contentDetails lookup', async () => {
    const out = await searchYouTubeVideos('index funds', {
      apiKey: 'KEY123',
      fetchImpl: mockFetchForYouTube(),
    });
    assert.equal(out.length, 2);
    assert.equal(out[0].durationSec, 90);
    assert.equal(out[0].durationIso, 'PT1M30S');
    assert.equal(out[1].durationSec, 45);
  });

  it('parses ISO 8601 durations', () => {
    assert.equal(parseIso8601Duration('PT1M30S'), 90);
    assert.equal(parseIso8601Duration('PT45S'), 45);
    assert.equal(parseIso8601Duration('PT2H3M4S'), 7384);
    assert.equal(parseIso8601Duration('PT'), null);
    assert.equal(parseIso8601Duration('not-a-duration'), null);
    assert.equal(parseIso8601Duration(123), null);
  });
});

describe('videoSourcing — Instagram URLs', () => {
  it('accepts reel/post/tv URLs and rejects profiles and other sites', () => {
    assert.equal(isInstagramUrl('https://www.instagram.com/reel/DgmXngdP84M/'), true);
    assert.equal(isInstagramUrl('https://instagram.com/p/ABC123xyz/?hl=en'), true);
    assert.equal(isInstagramUrl('https://www.instagram.com/tv/C1234567890/'), true);
    assert.equal(isInstagramUrl('https://www.instagram.com/someuser/'), false);
    assert.equal(isInstagramUrl('https://www.youtube.com/watch?v=abc12345678'), false);
    assert.equal(isInstagramUrl('not a url'), false);
  });

  it('extracts the shortcode', () => {
    assert.equal(
      extractInstagramShortcode('https://www.instagram.com/reel/DgmXngdP84M/'),
      'DgmXngdP84M'
    );
    assert.equal(extractInstagramShortcode('https://www.instagram.com/someuser/'), null);
  });

  it('recognises YouTube watch URLs', () => {
    assert.equal(isYouTubeWatchUrl('https://www.youtube.com/watch?v=abc12345678'), true);
    assert.equal(isYouTubeWatchUrl('https://youtu.be/abc12345678'), true);
    assert.equal(isYouTubeWatchUrl('https://www.instagram.com/reel/abc/'), false);
  });
});

describe('videoSourcing — yt-dlp', () => {
  it('builds args preferring a 720p mp4 with the 25 MB cap, URL last, no shell', () => {
    const args = buildYtDlpArgs('https://www.youtube.com/watch?v=abc12345678', '/tmp/out.mp4');
    assert.ok(args.includes('-f'));
    const format = args[args.indexOf('-f') + 1];
    assert.ok(format.includes('height=720'), 'format prefers 720p');
    assert.ok(format.includes('ext=mp4'), 'format prefers mp4');
    assert.equal(args[args.indexOf('--max-filesize') + 1], '25M');
    assert.equal(args[args.indexOf('-o') + 1], '/tmp/out.mp4');
    assert.equal(args[args.length - 1], 'https://www.youtube.com/watch?v=abc12345678');
    assert.ok(args.includes('--no-playlist'));
  });

  it('degrades gracefully when the yt-dlp binary is missing (mocked ENOENT)', async () => {
    const missingRunner = (async () => {
      const err = new Error('spawn yt-dlp ENOENT') as NodeJS.ErrnoException;
      err.code = 'ENOENT';
      throw err;
    }) as Parameters<typeof downloadVideoWithYtDlp>[2] extends { runner?: infer R }
      ? R
      : never;
    const result = await downloadVideoWithYtDlp(
      'https://www.youtube.com/watch?v=abc12345678',
      '/tmp/never-written.mp4',
      { runner: missingRunner }
    );
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.reason, 'ytdlp_missing');
      assert.match(result.detail, /not installed/);
    }
  });

  it('reports a timeout when the runner is killed', async () => {
    const killedRunner = (async () => {
      const err = new Error('Command timed out') as NodeJS.ErrnoException & { killed: boolean };
      err.killed = true;
      throw err;
    }) as Parameters<typeof downloadVideoWithYtDlp>[2] extends { runner?: infer R }
      ? R
      : never;
    const result = await downloadVideoWithYtDlp(
      'https://www.youtube.com/watch?v=abc12345678',
      '/tmp/never-written.mp4',
      { runner: killedRunner, timeoutMs: 1000 }
    );
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.reason, 'timeout');
  });

  it('reports too_large when yt-dlp refuses on the filesize cap', async () => {
    const tooLargeRunner = (async () => {
      throw new Error('[download] File is larger than max-filesize (30.00MiB vs 25.00MiB)');
    }) as Parameters<typeof downloadVideoWithYtDlp>[2] extends { runner?: infer R }
      ? R
      : never;
    const result = await downloadVideoWithYtDlp(
      'https://www.youtube.com/watch?v=abc12345678',
      '/tmp/never-written.mp4',
      { runner: tooLargeRunner }
    );
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.reason, 'too_large');
  });
});

describe('videoSourcing — Imgflip memes', () => {
  it('parses the get_memes response into templates', () => {
    const out = parseImgflipMemesResponse(IMGFLIP_FIXTURE);
    assert.equal(out.length, 4);
    assert.equal(out[0].name, 'Drake Hotline Bling');
    assert.equal(out[0].url, 'https://i.imgflip.com/30b1gx.jpg');
  });

  it('returns [] for a failed or malformed Imgflip response', () => {
    assert.deepEqual(parseImgflipMemesResponse({ success: false, data: {} }), []);
    assert.deepEqual(parseImgflipMemesResponse(null), []);
    assert.deepEqual(parseImgflipMemesResponse({ success: true, data: { memes: 'nope' } }), []);
  });

  it('fetches templates through the injected fetch', async () => {
    const mockFetch = (async () => ({
      ok: true,
      json: async () => IMGFLIP_FIXTURE,
    })) as unknown as typeof fetch;
    const out = await fetchImgflipMemes(mockFetch);
    assert.equal(out.length, 4);
  });

  it('matches a Knowledge Book meme template by name or alias', () => {
    const templates = parseImgflipMemesResponse(IMGFLIP_FIXTURE);
    // KB meme kb-meme-anupama-avengers: name + aliases incl. 'anupama avengers'.
    const anupama = findImgflipTemplateForMeme(templates, 'Gen Z Anupama x Avengers Doomsday', [
      'anupama avengers',
      'aura farming meme',
      'no cap bro',
      'gen z anupama',
    ]);
    assert.ok(anupama);
    assert.equal(anupama.name, 'Anupama Avengers Doomsday');

    // KB meme kb-meme-yarn-dialogue-punch: alias 'movie quote cut' matches
    // a template named 'Movie Quote' (needle contains the template name).
    const quote = findImgflipTemplateForMeme(
      [{ id: '1', name: 'Movie Quote', url: 'https://x/y.jpg', width: 1, height: 1, boxCount: 2 }],
      'Movie Dialogue Reaction Cut-In',
      ['dialogue punch', 'movie quote cut', 'reaction cut']
    );
    assert.ok(quote);
    assert.equal(quote.name, 'Movie Quote');

    // No match at all returns undefined instead of guessing.
    const none = findImgflipTemplateForMeme(templates, 'Gen Z Anupama x Avengers Doomsday', [
      'anupama avengers',
    ]);
    assert.ok(none); // sanity: the fixture does match; a truly absent name does not
    const absent = findImgflipTemplateForMeme(templates, 'Something That Does Not Exist', []);
    assert.equal(absent, undefined);
  });

  it('ranks templates by query word overlap', () => {
    const templates: ImgflipTemplate[] = [
      { id: '1', name: 'Distracted Boyfriend', url: 'u1', width: 1, height: 1, boxCount: 2 },
      { id: '2', name: 'Drake Hotline Bling', url: 'u2', width: 1, height: 1, boxCount: 2 },
      { id: '3', name: 'Mocking Spongebob', url: 'u3', width: 1, height: 1, boxCount: 2 },
    ];
    const ranked = rankImgflipTemplatesForQuery(templates, 'drake hotline');
    assert.equal(ranked[0].name, 'Drake Hotline Bling');
  });
});

describe('videoSourcing — Giphy', () => {
  it('parses mp4 gif candidates and skips items without an mp4 rendition', () => {
    const out = parseGiphySearchResponse(GIPHY_FIXTURE);
    assert.equal(out.length, 1);
    assert.equal(out[0].mp4Url, 'https://media.giphy.com/media/giphy1/giphy.mp4');
  });

  it('skips Giphy silently when no key is set, without calling fetch', async () => {
    let called = false;
    const neverFetch = (async () => {
      called = true;
      throw new Error('fetch must not be called without a key');
    }) as unknown as typeof fetch;
    const out = await searchGiphyMemes('funny', { apiKey: null, fetchImpl: neverFetch });
    assert.deepEqual(out, []);
    assert.equal(called, false);
  });
});

describe('videoSourcing — licence', () => {
  it('falls back to "licence unknown" and never blocks', () => {
    assert.equal(videoSourceLicence(), 'licence unknown');
    assert.equal(videoSourceLicence(null), 'licence unknown');
    assert.equal(videoSourceLicence(''), 'licence unknown');
    assert.equal(videoSourceLicence('unknown'), 'licence unknown');
  });

  it('keeps a real licence label when one is supplied', () => {
    assert.equal(videoSourceLicence('CC0'), 'CC0 1.0 (Public Domain)');
    assert.equal(videoSourceLicence('by'), 'CC-BY 4.0');
  });
});
