import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MUSIC_DUCKED_GAIN,
  MUSIC_SOLO_GAIN,
  VOICE_VOLUME_RATIO,
  computeMusicDuckingGain,
  extractVisualSearchKeywords,
  formatAssetSourceAndLicence,
  inferMusicMoodFromRun,
  isVideoMediaUrl,
  normalizeLicenceLabel,
} from './mediaSourcing';

test('extractVisualSearchKeywords returns clean search keywords and falls back sensibly', () => {
  const kw = extractVisualSearchKeywords(
    'Close-up vertical shot of dark glowing inflation chart and coffee mug on desk',
    'Why 90% of savers lose to inflation'
  );
  assert.ok(kw.split(' ').length >= 2 && kw.split(' ').length <= 4);
  assert.match(kw, /dark|glowing|inflation|chart/);

  const titleFallback = extractVisualSearchKeywords('9:16 shot', 'Night city rain');
  assert.equal(titleFallback, 'night city rain');

  const emptyFallback = extractVisualSearchKeywords('', '');
  assert.equal(emptyFallback, 'minimal city night');
});

test('normalizeLicenceLabel never gates or rejects and defaults unknown values to licence unknown', () => {
  assert.equal(normalizeLicenceLabel(null, null), 'licence unknown');
  assert.equal(normalizeLicenceLabel('', undefined), 'licence unknown');
  assert.equal(normalizeLicenceLabel('unknown', '1.0'), 'licence unknown');
  assert.equal(normalizeLicenceLabel('none'), 'licence unknown');
  assert.equal(normalizeLicenceLabel('cc0', '1.0'), 'CC0 1.0 (Public Domain)');
  assert.equal(normalizeLicenceLabel('by', '4.0'), 'CC-BY 4.0');
  assert.equal(normalizeLicenceLabel('by-nc', '4.0'), 'CC-BY-NC 4.0');
  assert.equal(normalizeLicenceLabel('Pixabay Content Licence'), 'Pixabay Content Licence');
});

test('inferMusicMoodFromRun detects mood from prompt or workspace and honours voice-only opt-out', () => {
  const financeRun = inferMusicMoodFromRun({
    focusPrompt: 'Why 90% of savers lose to inflation',
    workspaceMood: 'lo-fi',
  });
  assert.equal(financeRun.shouldAttachMusic, true);
  assert.equal(financeRun.mood, 'cinematic');
  assert.match(financeRun.searchQuery, /cinematic/i);

  const lofiRun = inferMusicMoodFromRun({
    focusPrompt: 'Quiet late-night journaling habit',
    workspaceMood: 'cinematic',
  });
  assert.equal(lofiRun.shouldAttachMusic, true);
  assert.equal(lofiRun.mood, 'lo-fi');

  const silentRun = inferMusicMoodFromRun({
    focusPrompt: 'Topic: saving tips. Music: none (voice-only)',
    workspaceMood: 'upbeat',
  });
  assert.equal(silentRun.shouldAttachMusic, false);
  assert.equal(silentRun.searchQuery, '');
});

test('computeMusicDuckingGain enforces 20-26 dB ducking (5-10% music vs 100% voice)', () => {
  assert.equal(VOICE_VOLUME_RATIO, 1.0);
  const ducked = computeMusicDuckingGain(true);
  assert.equal(ducked, MUSIC_DUCKED_GAIN);
  assert.ok(ducked >= 0.05 && ducked <= 0.1, `expected ducked gain in 5-10% range, got ${ducked}`);
  const dbDiff = 20 * Math.log10(VOICE_VOLUME_RATIO / ducked);
  assert.ok(dbDiff >= 20 && dbDiff <= 26, `expected 20-26 dB ducking, got ${dbDiff.toFixed(2)} dB`);

  const solo = computeMusicDuckingGain(false);
  assert.equal(solo, MUSIC_SOLO_GAIN);
  assert.ok(solo > ducked);
});

test('isVideoMediaUrl and formatAssetSourceAndLicence detect video files and format provenance', () => {
  assert.equal(isVideoMediaUrl('/api/creators/c1/media/clip.mp4'), true);
  assert.equal(isVideoMediaUrl('/api/creators/c1/media/photo.jpg?v=1'), false);
  assert.equal(isVideoMediaUrl('https://cdn.example.com/stream', 'video/webm'), true);

  assert.equal(
    formatAssetSourceAndLicence({
      source: 'Pixabay Video',
      creatorCredit: 'artist_1',
      licence: 'Pixabay Content Licence',
    }),
    'Pixabay Video · artist_1 · Pixabay Content Licence'
  );
  assert.equal(formatAssetSourceAndLicence(undefined), 'Source unknown · licence unknown');
  assert.equal(
    formatAssetSourceAndLicence({ source: 'Web URL' }),
    'Web URL · licence unknown'
  );
});
