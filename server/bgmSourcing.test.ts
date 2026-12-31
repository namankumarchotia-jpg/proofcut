import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

// CI runners may lack ffmpeg/ffprobe; tests that shell out to them
// skip there instead of failing. With ffmpeg present nothing skips.
const hasFfmpeg = (() => {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    execFileSync('ffprobe', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();
const ffmpegSkip = !hasFfmpeg && 'ffmpeg/ffprobe not available';

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  assessTempoDetectability,
  buildBgmQueries,
  buildBgmQuery,
  downloadBgmCandidate,
  parseOpenverseAudioResults,
  rankBgmCandidates,
  searchOpenverseAudio,
  sniffAudioKind,
  sourceBgmForReel,
  type BgmCandidate,
  type FetchFn,
} from './bgmSourcing';

/** Minimal valid WAV (sine) so ffprobe verification passes in download tests. */
function syntheticWav(seconds = 1, rate = 8000): Buffer {
  const frames = Math.round(seconds * rate);
  const buf = Buffer.alloc(44 + frames * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + frames * 2, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(frames * 2, 40);
  for (let i = 0; i < frames; i++) {
    buf.writeInt16LE(Math.round(8000 * Math.sin((2 * Math.PI * 440 * i) / rate)), 44 + i * 2);
  }
  return buf;
}

function candidate(overrides: Partial<BgmCandidate>): BgmCandidate {
  return {
    id: 'ova-1',
    title: 'Test Track',
    mediaUrl: 'https://cdn.example.com/track.mp3',
    sourcePageUrl: 'https://example.com/track/1',
    creatorCredit: 'Test Creator',
    provider: 'jamendo',
    licence: 'CC-BY 4.0',
    licenceCode: 'by',
    licenceUrl: 'https://creativecommons.org/licenses/by/4.0/',
    durationSec: 120,
    genres: [],
    tags: [],
    ...overrides,
  };
}

// Shape mirrors the live Openverse Audio response verified 2026-12-12
// (duration in ms, filetype "mp32" from Jamendo, attribution string).
const LIVE_SHAPE = {
  result_count: 3,
  results: [
    {
      id: '7fe500dd-343c-47bc-aa4c-061652bc1d3c',
      title: 'Motionless Land (Instrumental Version)',
      foreign_landing_url: 'https://www.jamendo.com/track/764950',
      url: 'https://prod-1.storage.jamendo.com/?trackid=764950&format=mp32',
      creator: 'Josh Woodward (Instrumental Versions)',
      license: 'by',
      license_version: '3.0',
      license_url: 'https://creativecommons.org/licenses/by/3.0/',
      provider: 'jamendo',
      category: 'music',
      genres: ['folk'],
      filetype: 'mp32',
      duration: 211000,
      attribution: '"Motionless Land" by Josh Woodward is licensed under CC BY 3.0.',
      tags: [{ name: 'upbeat' }, { name: 'instrumental' }],
      mature: false,
    },
    {
      id: 'nc-1',
      title: 'NC Track',
      foreign_landing_url: 'https://example.com/nc',
      url: 'https://cdn.example.com/nc.mp3',
      creator: 'NC Creator',
      license: 'by-nc-sa',
      license_version: '4.0',
      license_url: 'https://creativecommons.org/licenses/by-nc-sa/4.0/',
      provider: 'freesound',
      category: 'music',
      duration: 90000,
      tags: [],
    },
    {
      id: 'bad-1',
      title: 'Unsafe URL track',
      url: 'http://169.254.169.254/latest/meta-data',
      creator: 'Attacker',
      license: 'cc0',
      duration: 60000,
    },
  ],
};

describe('buildBgmQuery (deterministic mood+niche)', () => {
  it('same input, same query; mood phrases pinned', () => {
    assert.equal(buildBgmQuery({ mood: 'punchy', niche: 'finance' }), 'upbeat energetic instrumental corporate');
    assert.equal(buildBgmQuery({ mood: 'calm' }), 'calm ambient instrumental');
    assert.equal(buildBgmQuery({ mood: 'serious', niche: 'education' }), 'cinematic piano instrumental');
    assert.equal(buildBgmQuery({}), 'upbeat energetic instrumental');
    assert.equal(
      buildBgmQuery({ mood: 'playful', niche: 'travel vlog' }),
      buildBgmQuery({ mood: 'playful', niche: 'travel vlog' })
    );
  });

  it('fallback queries are deduplicated, specific first', () => {
    const queries = buildBgmQueries({ mood: 'calm', niche: 'travel' });
    assert.equal(queries[0], 'calm ambient instrumental acoustic');
    assert.ok(queries.includes('instrumental background music'));
    assert.equal(new Set(queries).size, queries.length);
  });
});

describe('parseOpenverseAudioResults (live shape, defensive)', () => {
  it('parses licence/creator/source/duration-ms and drops unsafe URLs', () => {
    const parsed = parseOpenverseAudioResults(LIVE_SHAPE);
    assert.equal(parsed.length, 2); // unsafe http/metadata URL dropped
    const [first, nc] = parsed;
    assert.equal(first.licence, 'CC-BY 3.0');
    assert.equal(first.licenceCode, 'by');
    assert.equal(first.licenceUrl, 'https://creativecommons.org/licenses/by/3.0/');
    assert.equal(first.creatorCredit, 'Josh Woodward (Instrumental Versions)');
    assert.equal(first.sourcePageUrl, 'https://www.jamendo.com/track/764950');
    assert.equal(first.durationSec, 211);
    assert.equal(first.filetype, 'mp32');
    assert.match(first.attribution ?? '', /CC BY 3\.0/);
    assert.equal(nc.licence, 'CC-BY-NC-SA 4.0');
  });

  it('garbage in, empty out', () => {
    assert.deepEqual(parseOpenverseAudioResults(null), []);
    assert.deepEqual(parseOpenverseAudioResults({ results: 'nope' }), []);
    assert.deepEqual(parseOpenverseAudioResults({ results: [{ title: 'no url' }] }), []);
  });
});

describe('rankBgmCandidates (licence gate + duration fit)', () => {
  const pool = [
    candidate({ id: 'nc', licence: 'CC-BY-NC 4.0', licenceCode: 'by-nc' }),
    candidate({ id: 'nd', licence: 'CC-BY-ND 4.0', licenceCode: 'by-nd' }),
    candidate({ id: 'unknown', licence: 'licence unknown', licenceCode: '' }),
    candidate({ id: 'by', licence: 'CC-BY 4.0', licenceCode: 'by' }),
    candidate({ id: 'cc0', licence: 'CC0 1.0 (Public Domain)', licenceCode: 'cc0' }),
    candidate({ id: 'bysa', licence: 'CC-BY-SA 4.0', licenceCode: 'by-sa' }),
  ];

  it('agency mode filters NC, ND and unknown; CC0 ranks first', () => {
    const ranked = rankBgmCandidates([...pool], { mode: 'agency', reelDurationSec: 30 });
    assert.deepEqual(ranked.map((c) => c.id), ['cc0', 'by', 'bysa']);
  });

  it('personal mode keeps NC/ND but ranks them last, licence recorded honestly', () => {
    const ranked = rankBgmCandidates([...pool], { mode: 'personal', reelDurationSec: 30 });
    assert.equal(ranked.length, 6);
    assert.equal(ranked[0].id, 'cc0');
    assert.ok(ranked.findIndex((c) => c.id === 'nc') > ranked.findIndex((c) => c.id === 'bysa'));
  });

  it('batch 4 mood fit: finance does not get a lullaby, licence filter unchanged', () => {
    const ranked = rankBgmCandidates(
      [
        candidate({ id: 'lullaby', title: 'Music box lullaby', licence: 'CC0 1.0 (Public Domain)', licenceCode: 'cc0', tags: ['lullaby', 'sleep'] }),
        candidate({ id: 'corp', title: 'Corporate Motivational', licence: 'CC-BY 4.0', licenceCode: 'by', tags: ['corporate', 'upbeat', '120 bpm'] }),
        candidate({ id: 'nc-corp', title: 'Corporate Upbeat', licence: 'CC-BY-NC 4.0', licenceCode: 'by-nc', tags: ['corporate'] }),
      ],
      { mode: 'agency', reelDurationSec: 30, mood: 'punchy', niche: 'finance', topic: 'why savings lose to inflation' }
    );
    assert.deepEqual(ranked.map((c) => c.id), ['corp', 'lullaby']); // NC still filtered; mood beats CC0
  });

  it('duration: too-short dropped, trim-covering preferred over loopable', () => {
    const ranked = rankBgmCandidates(
      [
        candidate({ id: 'tiny', durationSec: 5 }),
        candidate({ id: 'loopable', durationSec: 25 }),
        candidate({ id: 'covers', durationSec: 90 }),
        candidate({ id: 'unknown-dur', durationSec: null }),
      ],
      { mode: 'agency', reelDurationSec: 30 }
    );
    assert.deepEqual(ranked.map((c) => c.id), ['covers', 'loopable', 'unknown-dur']);
  });
});

describe('searchOpenverseAudio (mocked fetch, no network)', () => {
  it('agency mode sends the cc0,by,by-sa licence filter', async () => {
    let seenUrl = '';
    const fetchFn: FetchFn = async (url) => {
      seenUrl = url;
      return new Response(JSON.stringify(LIVE_SHAPE), { status: 200 });
    };
    const results = await searchOpenverseAudio('upbeat instrumental', { mode: 'agency', fetchFn });
    assert.match(seenUrl, /api\.openverse\.org\/v1\/audio\//);
    assert.match(decodeURIComponent(seenUrl), /license=cc0,by,by-sa/);
    assert.equal(results.length, 2);
  });

  it('HTTP failure returns empty, not a throw', async () => {
    const fetchFn: FetchFn = async () => new Response('nope', { status: 503 });
    assert.deepEqual(await searchOpenverseAudio('x', { fetchFn }), []);
  });
});

describe('downloadBgmCandidate (cache + provenance)', () => {
  it('writes under <dataRoot>/<creator>/audio and records full provenance', { skip: ffmpegSkip }, async () => {
    const dataRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'bgm-test-'));
    const wav = syntheticWav(1);
    const fetchFn: FetchFn = async () =>
      new Response(new Uint8Array(wav), { status: 200, headers: { 'content-type': 'audio/wav' } });
    const { asset, filePath } = await downloadBgmCandidate({
      creatorId: 'creator-1',
      candidate: candidate({ filetype: 'wav' }),
      moodTag: 'punchy',
      dataRoot,
      fetchFn,
    });
    assert.ok(fs.existsSync(filePath));
    assert.match(filePath, /creator-1[/\\]audio[/\\]mat-bgm-.*\.wav$/);
    assert.equal(asset.kind, 'licensed_music_track');
    assert.equal(asset.origin, 'licensed_audio');
    assert.equal(asset.mediaKind, 'audio');
    assert.match(asset.mediaUrl ?? '', /^\/api\/creators\/creator-1\/audio\/mat-bgm-.*\.wav$/);
    assert.equal(asset.licence, 'CC-BY 4.0');
    assert.equal(asset.commercialAllowed, true);
    assert.equal(asset.creatorCredit, 'Test Creator');
    assert.match(asset.source, /creativecommons\.org\/licenses\/by\/4\.0/);
    assert.equal(asset.durationSec, 1); // ffprobe-measured, not API-claimed 120
    fs.rmSync(dataRoot, { recursive: true, force: true });
  });

  it('rejects unsafe URLs, HTML bodies and oversize downloads', async () => {
    const dataRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'bgm-test-'));
    await assert.rejects(
      downloadBgmCandidate({
        creatorId: 'c',
        candidate: candidate({ mediaUrl: 'http://example.com/x.mp3' }),
        dataRoot,
        fetchFn: async () => new Response('x'),
      }),
      /unsafe/
    );
    await assert.rejects(
      downloadBgmCandidate({
        creatorId: 'c',
        candidate: candidate({}),
        dataRoot,
        fetchFn: async () =>
          new Response('<html>not audio</html>'.repeat(500), {
            status: 200,
            headers: { 'content-type': 'text/html' },
          }),
      }),
      /Content-Type/
    );
    await assert.rejects(
      downloadBgmCandidate({
        creatorId: 'c',
        candidate: candidate({ filetype: 'wav' }),
        dataRoot,
        maxBytes: 8192,
        fetchFn: async () =>
          new Response(new Uint8Array(syntheticWav(2)), {
            status: 200,
            headers: { 'content-type': 'audio/wav' },
          }),
      }),
      /exceeds/
    );
    fs.rmSync(dataRoot, { recursive: true, force: true });
  });

  it('sniffAudioKind recognises containers, rejects junk', () => {
    assert.equal(sniffAudioKind(syntheticWav(0.5)), true);
    assert.equal(sniffAudioKind(Buffer.from('ID3' + 'x'.repeat(32))), true);
    assert.equal(sniffAudioKind(Buffer.from('OggS' + 'x'.repeat(32))), true);
    assert.equal(sniffAudioKind(Buffer.from('<html>junk junk junk</html>')), false);
  });
});

describe('sourceBgmForReel (honest null + fallback)', () => {
  it('falls through a failed download to the next candidate', async () => {
    const dataRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'bgm-test-'));
    const wav = syntheticWav(1);
    const searchBody = {
      results: [
        {
          id: 'a', title: 'Broken CC0', url: 'https://cdn.example.com/broken.wav',
          foreign_landing_url: 'https://example.com/a', creator: 'A',
          license: 'cc0', license_version: '1.0', duration: 120000, filetype: 'wav',
        },
        {
          id: 'b', title: 'Working BY', url: 'https://cdn.example.com/working.wav',
          foreign_landing_url: 'https://example.com/b', creator: 'B',
          license: 'by', license_version: '4.0', duration: 120000, filetype: 'wav',
        },
      ],
    };
    const fetchFn: FetchFn = async (url) => {
      if (url.includes('api.openverse.org')) return new Response(JSON.stringify(searchBody), { status: 200 });
      if (url.includes('broken')) return new Response('gone', { status: 404 });
      return new Response(new Uint8Array(wav), { status: 200, headers: { 'content-type': 'audio/wav' } });
    };
    const result = await sourceBgmForReel({
      creatorId: 'creator-2', mood: 'punchy', niche: 'finance',
      mode: 'agency', reelDurationSec: 30, dataRoot, fetchFn,
    });
    assert.ok(result.asset);
    assert.equal(result.asset.title, 'Working BY');
    assert.match(result.note, /CC-BY 4\.0/);
    fs.rmSync(dataRoot, { recursive: true, force: true });
  });

  it('agency mode with only NC results returns honest null + reason, no AI substitute', async () => {
    const fetchFn: FetchFn = async () =>
      new Response(
        JSON.stringify({
          results: [{
            id: 'nc', title: 'NC only', url: 'https://cdn.example.com/nc.mp3',
            foreign_landing_url: 'https://example.com/nc', creator: 'NC',
            license: 'by-nc', license_version: '4.0', duration: 120000,
          }],
        }),
        { status: 200 }
      );
    const result = await sourceBgmForReel({
      creatorId: 'creator-3', mood: 'calm', mode: 'agency', reelDurationSec: 30, fetchFn,
    });
    assert.equal(result.asset, null);
    if (result.asset === null) {
      assert.match(result.reason, /No usable licensed BGM/);
      assert.match(result.reason, /no AI music substituted/);
    }
  });
});

describe('sourceBgmForReel audio analysis (batch 5C)', () => {
  it('measured mismatch tries next candidate; bpm/beats recorded on asset', async () => {
    const dataRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'bgm-audio-test-'));
    const wav = syntheticWav(2);
    const searchBody = {
      results: [
        {
          id: 'one', title: 'Corporate Upbeat One', url: 'https://cdn.example.com/one.wav',
          foreign_landing_url: 'https://example.com/one', creator: 'A',
          license: 'cc0', license_version: '1.0', duration: 120000, filetype: 'wav',
          tags: [{ name: 'corporate' }, { name: 'upbeat' }],
        },
        {
          id: 'two', title: 'Corporate Upbeat Two', url: 'https://cdn.example.com/two.wav',
          foreign_landing_url: 'https://example.com/two', creator: 'B',
          license: 'by', license_version: '4.0', duration: 120000, filetype: 'wav',
          tags: [{ name: 'corporate' }, { name: 'upbeat' }],
        },
      ],
    };
    const fetchFn: FetchFn = async (url) => {
      if (url.includes('api.openverse.org')) return new Response(JSON.stringify(searchBody), { status: 200 });
      return new Response(new Uint8Array(wav), { status: 200, headers: { 'content-type': 'audio/wav' } });
    };
    let analyses = 0;
    const result = await sourceBgmForReel({
      creatorId: 'creator-audio', mood: 'punchy', niche: 'finance',
      mode: 'agency', reelDurationSec: 30, dataRoot, fetchFn,
      audioAnalyzer: async () => {
        analyses += 1;
        // First download measures as a slow quiet track (metadata lied);
        // second measures punchy.
        return analyses === 1
          ? {
              bpm: 55, bpmConfidence: 0.95, beatIntervalSec: 1.09,
              beatTimestampsSec: [0, 1.09], rmsDb: -34, crestDb: 8,
              energy01: 0.07, onsetDensityPerSec: 0.9, brightnessZcr: 0.02,
              analyzedSec: 14, method: 'test', note: 'Detected 55 BPM',
            }
          : {
              bpm: 122, bpmConfidence: 0.9, beatIntervalSec: 0.49,
              beatTimestampsSec: [0, 0.49, 0.98], rmsDb: -11, crestDb: 9,
              energy01: 0.83, onsetDensityPerSec: 2.1, brightnessZcr: 0.06,
              analyzedSec: 14, method: 'test', note: 'Detected 122 BPM',
            };
      },
    });
    assert.ok(result.asset);
    if (result.asset) {
      assert.equal(result.candidate.title, 'Corporate Upbeat Two');
      assert.equal(result.asset.bpm, 122);
      assert.deepEqual(result.asset.beatTimestampsSec, [0, 0.49, 0.98]);
      assert.match(result.note, /audio analysis: 122 BPM/);
      assert.match(result.note, /metadata \d+/);
      assert.equal(result.analysis?.bpm, 122);
    }
    fs.rmSync(dataRoot, { recursive: true, force: true });
  });

  it('analysis failure keeps the track, disclosed as metadata-only', async () => {
    const dataRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'bgm-audio-test-'));
    const wav = syntheticWav(2);
    const fetchFn: FetchFn = async (url) => {
      if (url.includes('api.openverse.org')) {
        return new Response(JSON.stringify({
          results: [{
            id: 'x', title: 'Corporate Upbeat', url: 'https://cdn.example.com/x.wav',
            foreign_landing_url: 'https://example.com/x', creator: 'A',
            license: 'cc0', license_version: '1.0', duration: 120000, filetype: 'wav',
            tags: [{ name: 'corporate' }],
          }],
        }), { status: 200 });
      }
      return new Response(new Uint8Array(wav), { status: 200, headers: { 'content-type': 'audio/wav' } });
    };
    const result = await sourceBgmForReel({
      creatorId: 'creator-audio-2', mood: 'punchy', niche: 'finance',
      mode: 'agency', reelDurationSec: 30, dataRoot, fetchFn,
      audioAnalyzer: async () => { throw new Error('ffmpeg missing'); },
    });
    assert.ok(result.asset);
    if (result.asset) {
      assert.equal(result.analysis, null);
      assert.match(result.note, /audio analysis unavailable \(ffmpeg missing\); metadata-only read/);
    }
    fs.rmSync(dataRoot, { recursive: true, force: true });
  });
});

// Batch 6: tempo-detectable sourcing preference. The batch-5 live track
// had no pulse and the drop was not beat-aligned; sourcing must now
// look past a pulseless first pick when the plan needs the beat.
describe('assessTempoDetectability (measured pulse, never invented)', () => {
  const analysis = (over: Record<string, unknown>) => ({
    bpm: 122, bpmConfidence: 0.9, beatIntervalSec: 0.49,
    beatTimestampsSec: [0, 0.49, 0.98, 1.47], rmsDb: -11, crestDb: 9,
    energy01: 0.8, onsetDensityPerSec: 2, brightnessZcr: 0.05,
    analyzedSec: 20, method: 'test', note: 'test', ...over,
  }) as never;

  it('usable pulse only inside range/confidence/marker floors', () => {
    assert.equal(assessTempoDetectability(analysis({})).detectable, true);
    assert.equal(assessTempoDetectability(null).detectable, false);
    assert.match(assessTempoDetectability(null).reason, /not verified/);
    const noPulse = assessTempoDetectability(analysis({ bpm: null, beatTimestampsSec: [] }));
    assert.equal(noPulse.detectable, false);
    assert.match(noPulse.reason, /no rhythmic pulse/);
    assert.match(assessTempoDetectability(analysis({ bpm: 240 })).reason, /outside the usable 50–180/);
    assert.match(assessTempoDetectability(analysis({ bpmConfidence: 0.1 })).reason, /confidence 10%/);
    assert.match(assessTempoDetectability(analysis({ beatTimestampsSec: [0] })).reason, /too few/);
  });
});

describe('sourceBgmForReel tempo preference (batch 6)', () => {
  function tempoFixture(trackCount: number) {
    const wav = syntheticWav(2);
    const results = Array.from({ length: trackCount }, (_, i) => ({
      id: `t${i}`, title: `Corporate Upbeat ${i}`,
      url: `https://cdn.example.com/t${i}.wav`,
      foreign_landing_url: `https://example.com/t${i}`, creator: `Creator ${i}`,
      license: i % 2 === 0 ? 'cc0' : 'by', license_version: i % 2 === 0 ? '1.0' : '4.0',
      license_url: i % 2 === 0
        ? 'https://creativecommons.org/publicdomain/zero/1.0/'
        : 'https://creativecommons.org/licenses/by/4.0/',
      duration: 120000, filetype: 'wav',
      tags: [{ name: 'corporate' }, { name: 'upbeat' }],
    }));
    const fetchFn: FetchFn = async (url) => {
      if (url.includes('api.openverse.org')) {
        return new Response(JSON.stringify({ results }), { status: 200 });
      }
      return new Response(new Uint8Array(wav), { status: 200, headers: { 'content-type': 'audio/wav' } });
    };
    return fetchFn;
  }
  const pulseless = {
    bpm: null, bpmConfidence: 0, beatIntervalSec: null, beatTimestampsSec: [],
    rmsDb: -12, crestDb: 8, energy01: 0.8, onsetDensityPerSec: 1.5,
    brightnessZcr: 0.04, analyzedSec: 20, method: 'test', note: 'no pulse',
  };
  const pulsing = {
    bpm: 122, bpmConfidence: 0.9, beatIntervalSec: 0.49,
    beatTimestampsSec: [0, 0.49, 0.98, 1.47], rmsDb: -11, crestDb: 9,
    energy01: 0.83, onsetDensityPerSec: 2.1, brightnessZcr: 0.06,
    analyzedSec: 20, method: 'test', note: 'Detected 122 BPM',
  };

  it('picks the first candidate WITH a pulse over a higher-ranked pulseless one', async () => {
    const dataRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'bgm-tempo-test-'));
    let analyses = 0;
    const result = await sourceBgmForReel({
      creatorId: 'creator-tempo', mood: 'punchy', niche: 'finance',
      mode: 'agency', reelDurationSec: 30, dataRoot, fetchFn: tempoFixture(3),
      needBeatAlignedDrop: true,
      audioAnalyzer: async () => (++analyses === 1 ? pulseless : pulsing) as never,
    });
    assert.ok(result.asset);
    if (result.asset) {
      // Licence rank puts CC0 tracks 0 and 2 ahead of CC-BY track 1.
      assert.equal(result.candidate.title, 'Corporate Upbeat 2');
      assert.equal(result.asset.bpm, 122);
      assert.equal(result.tempo.needed, true);
      assert.equal(result.tempo.beatAlignedDropPossible, true);
      assert.equal(result.tempo.candidatesAnalysed, 2);
      assert.equal(result.tempo.maxCandidates, 5);
      assert.match(result.tempo.disclosure, /analysed 2 of up to 5/);
      assert.match(result.note, /Tempo: beat-aligned drop requested/);
      // Licence recorded for EVERY candidate considered, loser included.
      assert.equal(result.tempo.considered.length, 2);
      assert.equal(result.tempo.considered[0].licence, 'CC0 1.0 (Public Domain)');
      assert.equal(result.tempo.considered[0].outcome, 'superseded-by-tempo-candidate');
      assert.equal(result.tempo.considered[0].tempoDetectable, false);
      assert.equal(result.tempo.considered[1].licence, 'CC0 1.0 (Public Domain)');
      assert.equal(result.tempo.considered[1].outcome, 'selected-tempo');
      // Superseded fallback file is deleted, selected file remains.
      const files = fs.readdirSync(path.join(dataRoot, 'creator-tempo', 'audio'));
      assert.equal(files.length, 1);
    }
    fs.rmSync(dataRoot, { recursive: true, force: true });
  });

  it('no pulse anywhere: honest fallback, drop disclosed NOT beat-aligned, bound respected', async () => {
    const dataRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'bgm-tempo-test-'));
    let analyses = 0;
    const result = await sourceBgmForReel({
      creatorId: 'creator-tempo-2', mood: 'punchy', niche: 'finance',
      mode: 'agency', reelDurationSec: 30, dataRoot, fetchFn: tempoFixture(6),
      needBeatAlignedDrop: true, maxTempoCandidates: 3,
      audioAnalyzer: async () => { analyses += 1; return pulseless as never; },
    });
    assert.ok(result.asset);
    if (result.asset) {
      assert.equal(analyses, 3); // bound honoured despite 6 ranked candidates
      assert.equal(result.candidate.title, 'Corporate Upbeat 0'); // best-ranked fallback
      assert.equal(result.asset.bpm, null); // never invented
      assert.equal(result.tempo.beatAlignedDropPossible, false);
      assert.equal(result.tempo.candidatesAnalysed, 3);
      assert.match(result.tempo.disclosure, /none of the 3 analysed candidate\(s\) \(bound 3\)/);
      assert.match(result.tempo.disclosure, /drop will NOT be beat-aligned/);
      assert.equal(result.tempo.considered.length, 3);
      assert.ok(result.tempo.considered.every((c) => c.licence.length > 0 && c.licenceUrl));
      const files = fs.readdirSync(path.join(dataRoot, 'creator-tempo-2', 'audio'));
      assert.equal(files.length, 1); // non-selected downloads cleaned up
    }
    fs.rmSync(dataRoot, { recursive: true, force: true });
  });

  it('maxTempoCandidates is hard-capped at 8', async () => {
    const dataRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'bgm-tempo-test-'));
    const result = await sourceBgmForReel({
      creatorId: 'creator-tempo-3', mood: 'punchy', niche: 'finance',
      mode: 'agency', reelDurationSec: 30, dataRoot, fetchFn: tempoFixture(2),
      needBeatAlignedDrop: true, maxTempoCandidates: 99,
      audioAnalyzer: async () => pulsing as never,
    });
    assert.ok(result.asset);
    if (result.asset) assert.equal(result.tempo.maxCandidates, 8);
    fs.rmSync(dataRoot, { recursive: true, force: true });
  });

  it('analysis off + beat requested: tempo unverified, disclosed, first pick stands', async () => {
    const dataRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'bgm-tempo-test-'));
    const result = await sourceBgmForReel({
      creatorId: 'creator-tempo-4', mood: 'punchy', niche: 'finance',
      mode: 'agency', reelDurationSec: 30, dataRoot, fetchFn: tempoFixture(2),
      needBeatAlignedDrop: true, analyzeAudio: false,
    });
    assert.ok(result.asset);
    if (result.asset) {
      assert.equal(result.candidate.title, 'Corporate Upbeat 0');
      assert.equal(result.tempo.beatAlignedDropPossible, false);
      assert.equal(result.tempo.candidatesAnalysed, 0);
      assert.match(result.tempo.disclosure, /audio analysis is off, so tempo was not verified/);
    }
    fs.rmSync(dataRoot, { recursive: true, force: true });
  });

  it('without the beat requirement, batch-5 behaviour stands (first acceptable wins)', async () => {
    const dataRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'bgm-tempo-test-'));
    let analyses = 0;
    const result = await sourceBgmForReel({
      creatorId: 'creator-tempo-5', mood: 'punchy', niche: 'finance',
      mode: 'agency', reelDurationSec: 30, dataRoot, fetchFn: tempoFixture(3),
      audioAnalyzer: async () => { analyses += 1; return pulseless as never; },
    });
    assert.ok(result.asset);
    if (result.asset) {
      assert.equal(analyses, 1);
      assert.equal(result.candidate.title, 'Corporate Upbeat 0');
      assert.equal(result.tempo.needed, false);
      assert.match(result.tempo.disclosure, /beat-aligned drop not requested/);
    }
    fs.rmSync(dataRoot, { recursive: true, force: true });
  });
});
