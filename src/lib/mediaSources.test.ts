import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  applyMemeCaptions,
  assertCanUseAsFootage,
  buildLicenceRecord,
  buildMemeTemplateOptions,
  classifyMediaUrl,
  normalizeStockResult,
  resolveRightsLane,
  validateExcerpt,
  validateSegment,
  validateStockCandidateOrigin,
} from './mediaSources';

function expectMatch(actual: Record<string, unknown>, expected: Record<string, unknown>) {
  for (const [k, v] of Object.entries(expected)) assert.deepEqual(actual[k], v, k);
}

describe('classifyMediaUrl', () => {
  it('classifies YouTube watch, shorts and youtu.be', () => {
    expectMatch(classifyMediaUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=4') as unknown as Record<string, unknown>, {
      platform: 'youtube',
      mediaId: 'dQw4w9WgXcQ',
      kind: 'watch',
    });
    expectMatch(classifyMediaUrl('https://youtube.com/shorts/abcDEF123_-') as unknown as Record<string, unknown>, {
      platform: 'youtube',
      kind: 'shorts',
      canonicalUrl: 'https://www.youtube.com/shorts/abcDEF123_-',
    });
    expectMatch(classifyMediaUrl('https://youtu.be/dQw4w9WgXcQ') as unknown as Record<string, unknown>, {
      platform: 'youtube',
      canonicalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    });
  });

  it('classifies Instagram reels and posts', () => {
    expectMatch(classifyMediaUrl('https://www.instagram.com/reel/Cabc123XYZ_/') as unknown as Record<string, unknown>, {
      platform: 'instagram',
      kind: 'reel',
      mediaId: 'Cabc123XYZ_',
    });
    expectMatch(classifyMediaUrl('https://instagram.com/p/Cabc123XYZ_') as unknown as Record<string, unknown>, {
      platform: 'instagram',
      kind: 'post',
    });
  });

  it('rejects profiles, other sites and junk', () => {
    assert.equal(classifyMediaUrl('https://www.youtube.com/@somechannel').mediaId, null);
    assert.equal(classifyMediaUrl('https://www.instagram.com/someuser/').mediaId, null);
    assert.equal(classifyMediaUrl('https://example.com/video.mp4').platform, 'other');
    assert.equal(classifyMediaUrl('not a url').platform, 'invalid');
    assert.equal(classifyMediaUrl('javascript:alert(1)').platform, 'invalid');
  });
});

describe('rights lanes', () => {
  it('reference-only can never become footage', () => {
    for (const platform of ['youtube', 'instagram'] as const) {
      const lane = resolveRightsLane(platform, 'reference_only');
      assert.equal(lane.allowedUse, 'reference_only');
      assert.equal(lane.canBecomeFootage, false);
      const verdict = assertCanUseAsFootage({
        platform,
        allowedUse: lane.allowedUse,
        status: lane.status,
      });
      assert.equal(verdict.ok, false);
    }
  });

  it('own/CC YouTube is import-pending, never faked as ready', () => {
    for (const declaration of ['own', 'creative_commons'] as const) {
      const lane = resolveRightsLane('youtube', declaration);
      assert.equal(lane.status, 'import_pending');
      assert.equal(lane.canUseAsFootageNow, false);
      assert.equal(lane.canBecomeFootage, true);
      assert.equal(
        assertCanUseAsFootage({ platform: 'youtube', allowedUse: lane.allowedUse, status: lane.status }).ok
      , false);
    }
  });

  it('own Instagram requires upload; stock is ready footage', () => {
    assert.equal(resolveRightsLane('instagram', 'own').status, 'upload_required');
    const stock = resolveRightsLane('stock', 'licensed_stock');
    assert.equal(stock.canUseAsFootageNow, true);
    assert.equal(
      assertCanUseAsFootage({ platform: 'stock', allowedUse: 'footage', status: 'ready' }).ok
    , true);
  });

  it('excerpt waits for attestation', () => {
    const lane = resolveRightsLane('excerpt', 'third_party_excerpt');
    assert.equal(lane.status, 'pending_attestation');
    assert.equal(
      assertCanUseAsFootage({ platform: 'excerpt', allowedUse: lane.allowedUse, status: lane.status }).ok
    , false);
  });
});

describe('validateSegment', () => {
  it('accepts empty and sane segments, rejects inverted ones', () => {
    assert.equal(validateSegment(undefined, undefined).ok, true);
    expectMatch(validateSegment(5, 20) as unknown as Record<string, unknown>, { ok: true, startSec: 5, endSec: 20 });
    assert.equal(validateSegment(20, 5).ok, false);
    assert.equal(validateSegment(5, undefined).ok, false);
    assert.equal(validateSegment(0, 9999).ok, false);
  });
});

describe('licence records and stock normalisation', () => {
  it('never upgrades an unknown licence', () => {
    const record = buildLicenceRecord({ provider: 'Openverse Image', verified: true });
    assert.equal(record.licence, 'licence unknown');
    assert.equal(record.licenceVerified, false);
    assert.ok(String(record.attribution).includes('not verified'));
  });

  it('marks known stock providers verified, openverse not', () => {
    const base = {
      id: 'x',
      title: 'City',
      mediaUrl: 'https://cdn.example.com/a.mp4',
      sourcePageUrl: 'https://pixabay.com/videos/1',
      creatorCredit: 'Maker',
      mediaType: 'video' as const,
      licence: 'Pixabay Content License (Free Commercial Use)',
      tags: ['city'],
    };
    expectMatch(normalizeStockResult({ ...base, provider: 'Pixabay Video' }) as unknown as Record<string, unknown>, {
      allowedUse: 'footage',
      licenceVerified: true,
    });
    assert.equal(
      normalizeStockResult({ ...base, provider: 'Openverse Image', mediaType: 'image' })
        .licenceVerified,
      false
    );
  });
});

describe('meme templates', () => {
  it('builds options only from meme entries, licence unverified', () => {
    const options = buildMemeTemplateOptions([
      { id: 'a', name: 'Split', entryType: 'meme_template', licence: 'format pattern' },
      { id: 'b', name: 'Song', entryType: 'bgm_music_sfx', licence: 'unknown' },
    ]);
    assert.equal((options).length, 1);
    assert.equal(options[0].licenceVerified, false);
    assert.ok(String(options[0].topSlotLabel).includes('Top'));
  });

  it('applies captions through the guard', () => {
    const ok = applyMemeCaptions({
      templateName: 'Split',
      topText: 'How you think savings grow',
      bottomText: 'Your balance vs inflation',
    });
    assert.equal(ok.lintPassed, true);
    assert.equal(/\d/.test(ok.voiceoverLine), false);
    assert.ok(!ok.voiceoverLine.toLowerCase().includes('savings'));

    const bad = applyMemeCaptions({ templateName: 'Split', topText: '', bottomText: '' });
    assert.equal(bad.lintPassed, false);
    assert.ok(bad.issues.length > 0);
  });
});

describe('validateExcerpt', () => {
  const good = {
    sourceName: 'Example Creator',
    sourceUrl: 'https://www.instagram.com/reel/Cabc123XYZ_/',
    purpose: 'meme',
    commentary: 'My take: this reaction is exactly rent day energy.',
    attested: true,
    durationSec: 8,
  };

  it('accepts an attested, attributed, transformative excerpt', () => {
    expectMatch(validateExcerpt(good) as unknown as Record<string, unknown>, { ok: true, warnings: [] });
  });

  it('requires source, link, purpose, commentary and attestation', () => {
    const bad = validateExcerpt({
      sourceName: '',
      sourceUrl: '',
      purpose: 'reupload',
      commentary: 'lol',
      attested: false,
    });
    assert.equal(bad.ok, false);
    assert.equal(bad.errors.length, 5);
  });

  it('warns on long excerpts without blocking', () => {
    const long = validateExcerpt({ ...good, durationSec: 45 });
    assert.equal(long.ok, true);
    assert.ok(String(long.warnings[0]).includes('15s guidance'));
  });
});

describe('validateStockCandidateOrigin (licence-laundering guard)', () => {
  it('accepts genuine Pixabay/Pexels hosted media', () => {
    assert.equal(
      validateStockCandidateOrigin({
        provider: 'Pixabay Video',
        mediaUrl: 'https://cdn.pixabay.com/video/2024/01/01/clip.mp4',
        sourcePageUrl: 'https://pixabay.com/videos/clip-123/',
      }).ok,
      true
    );
    assert.equal(
      validateStockCandidateOrigin({
        provider: 'Pexels Video',
        mediaUrl: 'https://videos.pexels.com/video-files/123/clip.mp4',
        sourcePageUrl: 'https://www.pexels.com/video/clip-123/',
      }).commercialAllowed,
      true
    );
  });

  it('rejects arbitrary URLs labelled as licensed stock', () => {
    const out = validateStockCandidateOrigin({
      provider: 'Pixabay Video',
      mediaUrl: 'https://example.com/someone-elses-movie.mp4',
      sourcePageUrl: 'https://pixabay.com/videos/fake-1/',
    });
    assert.equal(out.ok, false);
    assert.match(out.error ?? '', /not hosted by Pixabay/);
    assert.equal(
      validateStockCandidateOrigin({
        provider: 'Pexels Photo',
        mediaUrl: 'https://images.pexels.com/photos/1.jpg',
        sourcePageUrl: 'https://example.com/fake-source',
      }).ok,
      false
    );
    // Lookalike hosts do not pass.
    assert.equal(
      validateStockCandidateOrigin({
        provider: 'Pixabay Photo',
        mediaUrl: 'https://cdn.pixabay.com.evil.example/photo.jpg',
      }).ok,
      false
    );
  });

  it('Openverse commercial use only for plain CC0/CC-BY, never unknown or NC/ND', () => {
    const base = { provider: 'Openverse Image', mediaUrl: 'https://live.staticflickr.com/photo.jpg' };
    assert.equal(validateStockCandidateOrigin({ ...base, licence: 'CC0 1.0' }).commercialAllowed, true);
    assert.equal(validateStockCandidateOrigin({ ...base, licence: 'CC BY 4.0' }).commercialAllowed, true);
    assert.equal(validateStockCandidateOrigin({ ...base, licence: 'CC BY-NC 4.0' }).commercialAllowed, false);
    assert.equal(validateStockCandidateOrigin({ ...base, licence: 'CC BY-ND 4.0' }).commercialAllowed, false);
    assert.equal(validateStockCandidateOrigin({ ...base, licence: 'licence unknown' }).commercialAllowed, false);
    assert.equal(validateStockCandidateOrigin({ ...base }).ok, true);
  });
});
