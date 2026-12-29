/**
 * Batch 13 lane C: sound regression + premise strength (14 Dec 2026).
 *
 * Live evidence pinned here:
 * - Sound 7 (B10, piano bed attached) -> 6 (B11-live, NO BGM: the
 *   45s sourcing cap was exhausted by two timed-out downloads, one a
 *   .wav; judge "no music to anchor the mood"; fundamentals sound
 *   7 -> 4). Not judge variance — a mechanical starvation bug.
 * - Premise relevance 0.6 partial accepted (presenter clip, in-clip
 *   disclaimer text, advisory-firm channel); hook stayed 3.
 * - Meme card half-white over the premise scene (Drake template
 *   blank text panel centre-cropped into the 4:3 card slot).
 * - Originality 2 -> 4 with proof card + premise together, while
 *   the text-only lint credited neither.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { describe, it } from 'node:test';
import {
  bgmAttemptTimeoutMs,
  bgmDownloadCostRank,
  pickReusableLicensedBgm,
  rankBgmCandidates,
  type BgmCandidate,
} from './bgmSourcing';
import { auditSoundPlan } from '../src/lib/soundPlanAudit';
import {
  buildPremiseSearchQueries,
  premisePresenterMarkers,
  rankYouTubeCandidates,
} from './videoSourcing';
import {
  buildPremiseVisionPrompt,
  parsePremiseVisionResponse,
  PREMISE_PARTIAL_RELEVANCE_FLOOR,
  PREMISE_VISION_THRESHOLD,
} from './stockVision';
import { blankPanelCropRegion, cropMemeCardBlankPanel } from './memeCard';
import { lintOriginality } from '../src/lib/originalityLint';
import type { AssetProvenance } from '../src/types/studio';

/* ------------------------------------------------------------------ */
/* 1. Sound: per-attempt budget share + download-cost ranking          */
/* ------------------------------------------------------------------ */

describe('batch13c bgmAttemptTimeoutMs (one hang cannot starve the cap)', () => {
  it('bounds the first of several attempts well under the old 30s', () => {
    // B11 shape: ~40s left, 5 tempo candidates. Old code gave the
    // first download min(30s, remaining) and it ate the cap.
    const t = bgmAttemptTimeoutMs(40_000, 5);
    assert.ok(t <= 15_000 && t < 30_000, `first attempt share ${t}ms`);
    assert.ok(t * 5 <= 40_000 + 5_000, 'shares leave room for later attempts');
  });

  it('last attempt may use everything left; floor keeps slow hosts a chance', () => {
    assert.equal(bgmAttemptTimeoutMs(20_000, 1), 20_000);
    assert.equal(bgmAttemptTimeoutMs(9_000, 5), 4_000);
    assert.equal(bgmAttemptTimeoutMs(45_000, 2), 15_000);
  });
});

function bgmCandidate(overrides: Partial<BgmCandidate>): BgmCandidate {
  return {
    id: 'ova-1',
    title: 'Calm Ambient Piano',
    mediaUrl: 'https://cdn.example.com/track.mp3',
    sourcePageUrl: 'https://example.com/track/1',
    creatorCredit: 'Test Creator',
    provider: 'freesound',
    licence: 'CC-BY 4.0',
    licenceCode: 'by',
    durationSec: 120,
    genres: [],
    tags: [],
    ...overrides,
  };
}

describe('batch13c BGM download-cost ranking', () => {
  it('compressed formats rank below wav/flac at equal fit and licence', () => {
    assert.equal(bgmDownloadCostRank(bgmCandidate({ filetype: 'mp3' })), 0);
    assert.equal(bgmDownloadCostRank(bgmCandidate({ filetype: 'wav' })), 3);
    assert.equal(bgmDownloadCostRank(bgmCandidate({ filetype: 'flac' })), 2);
    assert.equal(
      bgmDownloadCostRank(
        bgmCandidate({ filetype: undefined, mediaUrl: 'https://x.example/mellow_chill_song23.wav' })
      ),
      3
    );
    const ranked = rankBgmCandidates(
      [
        bgmCandidate({ id: 'wav', title: 'Calm Ambient Piano', filetype: 'wav' }),
        bgmCandidate({ id: 'mp3', title: 'Calm Ambient Piano', filetype: 'mp3' }),
      ],
      { mode: 'agency', mood: 'calm', reelDurationSec: 18 }
    );
    assert.equal(ranked[0].id, 'mp3', 'mp3 tried before the wav that timed out live');
  });

  it('mood fit still outranks format (ranking only, no filter change)', () => {
    const ranked = rankBgmCandidates(
      [
        bgmCandidate({ id: 'mp3-plain', title: 'Untitled Loop', filetype: 'mp3' }),
        bgmCandidate({ id: 'wav-fit', title: 'Calm Ambient Piano Meditation', filetype: 'wav' }),
      ],
      { mode: 'agency', mood: 'calm', reelDurationSec: 18 }
    );
    assert.equal(ranked[0].id, 'wav-fit');
  });
});

/* ------------------------------------------------------------------ */
/* 1b. Sound: reuse already-licensed track before silence              */
/* ------------------------------------------------------------------ */

function material(overrides: Partial<AssetProvenance>): AssetProvenance {
  return {
    id: 'mat-bgm-1',
    title: 'Soundscape - Cinematic Piano',
    kind: 'licensed_music_track',
    origin: 'licensed_audio',
    source: 'Openverse Audio (freesound)',
    creatorCredit: 'Tri-Tachyon',
    licence: 'CC-BY 4.0',
    commercialAllowed: true,
    addedAt: '2026-12-13T02:00:00.000Z',
    mediaUrl: '/api/creators/creator_workspace/audio/mat-bgm-1.mp3',
    mimeType: 'audio/mpeg',
    mediaKind: 'audio',
    moodTag: 'calm',
    bpm: 94,
    tags: [],
    ...overrides,
  } as AssetProvenance;
}

describe('batch13c pickReusableLicensedBgm', () => {
  it('reuses the B10-shape calm piano track instead of silence', () => {
    const picked = pickReusableLicensedBgm([material({})], { mood: 'calm' });
    assert.equal(picked?.title, 'Soundscape - Cinematic Piano');
  });

  it('never reuses NC/unknown-licence or non-music material', () => {
    assert.equal(
      pickReusableLicensedBgm([material({ licence: 'CC-BY-NC 4.0' })], { mood: 'calm' }),
      null
    );
    assert.equal(
      pickReusableLicensedBgm([material({ licence: 'licence unknown' })], { mood: 'calm' }),
      null
    );
    assert.equal(
      pickReusableLicensedBgm(
        [material({ kind: 'licensed_stock' as AssetProvenance['kind'] })],
        { mood: 'calm' }
      ),
      null
    );
    assert.equal(pickReusableLicensedBgm([], { mood: 'calm' }), null);
  });

  it('mood match and in-band BPM beat a newer lullaby', () => {
    const picked = pickReusableLicensedBgm(
      [
        material({
          id: 'lullaby',
          title: 'Music box lullaby',
          licence: 'CC0 1.0 (Public Domain)',
          bpm: null,
          addedAt: '2026-12-14T01:00:00.000Z',
        }),
        material({ id: 'piano' }),
      ],
      { mood: 'calm' }
    );
    assert.equal(picked?.id, 'piano');
  });
});

/* ------------------------------------------------------------------ */
/* 1c. Sound-plan quality floor                                        */
/* ------------------------------------------------------------------ */

describe('batch13c auditSoundPlan floor', () => {
  const base = {
    hasBgm: true,
    bpm: 94,
    mood: 'calm',
    hasVoice: true,
    duckGain: 0.08,
    sceneCount: 6,
    soundCueCount: 6,
    sfxArcCount: 4,
  };

  it('B10 shape passes: bed attached, 94 BPM near calm band, ducked, cues full', () => {
    const audit = auditSoundPlan(base);
    assert.equal(audit.pass, true, audit.note);
    assert.match(audit.note, /Sound-plan floor PASS/);
    assert.match(audit.note, /no rendered SFX credited/);
  });

  it('B11-live shape fails loudly: no BGM', () => {
    const audit = auditSoundPlan({ ...base, hasBgm: false, bpm: null, duckGain: undefined });
    assert.equal(audit.pass, false);
    assert.match(audit.note, /no BGM attached/);
  });

  it('tempo outside band, bad ducking, missing cues each fail', () => {
    assert.equal(auditSoundPlan({ ...base, bpm: 240 }).pass, false);
    assert.equal(auditSoundPlan({ ...base, duckGain: 0.5 }).pass, false);
    assert.equal(auditSoundPlan({ ...base, soundCueCount: 3 }).pass, false);
    // Half-time equivalence: a 170 read of a calm track counts as 85.
    assert.equal(auditSoundPlan({ ...base, bpm: 170 }).pass, true, '170/2=85 in calm band');
    // Unmeasured BPM is disclosed, never claimed as matched.
    const unmeasured = auditSoundPlan({ ...base, bpm: null });
    assert.match(unmeasured.note, /BPM unmeasured/);
  });
});

/* ------------------------------------------------------------------ */
/* 2. Premise strength                                                 */
/* ------------------------------------------------------------------ */

describe('batch13c premise search exclusions', () => {
  it('first query excludes talking-head formats; plain query stays as fallback', () => {
    const queries = buildPremiseSearchQueries({
      query: 'why savings lose to inflation person looking at phone night',
      premiseText: '5 reasons your cash is dying',
      concreteNouns: ['passbook', 'phone'],
    });
    assert.match(queries[0], /-podcast/);
    assert.match(queries[0], /-interview/);
    assert.match(queries[0], /-disclaimer/);
    assert.ok(
      queries.includes('why savings lose to inflation person looking at phone night'),
      `plain fallback kept: ${queries.join(' | ')}`
    );
    assert.ok(queries.length <= 5);
  });
});

describe('batch13c premise title-rank presenter penalties', () => {
  const cand = (videoId: string, title: string, channelTitle = 'Chan') => ({
    videoId,
    title,
    channelTitle,
    url: `https://youtube.com/watch?v=${videoId}`,
  });

  it('advisory-firm channel is marked and penalised (B11-live shape)', () => {
    const live = cand(
      'live',
      'How Inflation Affects Your Retirement Savings and What You Can Do About It',
      'Preservation Financial Group'
    );
    assert.deepEqual(premisePresenterMarkers(live), ['financial group']);
    const ranked = rankYouTubeCandidates(
      [live, cand('clean', 'Inflation eating savings account cash close up')],
      'savings inflation cash dying'
    );
    assert.equal(ranked.length, 2, 'penalty ranks, never excludes');
    const liveRanked = ranked.find((r) => r.candidate.videoId === 'live')!;
    assert.equal(liveRanked.penalty, 0.5);
    assert.ok(liveRanked.score < liveRanked.overlap);
  });

  it('clean candidate outranks presenter candidate at equal overlap', () => {
    const ranked = rankYouTubeCandidates(
      [
        cand('presenter', 'Savings inflation podcast interview', 'Money Talks'),
        cand('clean', 'Savings inflation cash shrinking'),
      ],
      'savings inflation cash'
    );
    assert.equal(ranked[0].candidate.videoId, 'clean');
    // Threshold unchanged: one concept still ranks nothing.
    assert.equal(rankYouTubeCandidates([cand('a', 'Cash podcast')], 'savings inflation').length, 0);
  });
});

describe('batch13c premise vision floor (partial raised, disclosed)', () => {
  const verdict = (match: string, relevance: number) =>
    parsePremiseVisionResponse(
      JSON.stringify({ match, relevance, visibleSubjects: ['presenters'], reason: 'x' })
    );

  it('B11-live 0.6 partial is now rejected; strong partial still passes', () => {
    assert.equal(PREMISE_PARTIAL_RELEVANCE_FLOOR, 0.65);
    assert.equal(verdict('partial', 0.6)?.accepted, false);
    assert.equal(verdict('partial', 0.65)?.accepted, true);
    assert.equal(verdict('partial', 0.9)?.accepted, true);
  });

  it('clear premise match keeps the 0.45 floor; none never passes', () => {
    assert.equal(PREMISE_VISION_THRESHOLD, 0.45);
    assert.equal(verdict('premise', 0.45)?.accepted, true);
    assert.equal(verdict('premise', 0.44)?.accepted, false);
    assert.equal(verdict('none', 0.95)?.accepted, false);
  });

  it('vision prompt names presenter/disclaimer frames as weak', () => {
    const prompt = buildPremiseVisionPrompt({
      premiseText: 'cash dying',
      concreteNouns: ['passbook'],
      frameCount: 3,
    });
    assert.match(prompt, /presenter \/ talking head/);
    assert.match(prompt, /disclaimer\/legal overlay/);
  });
});

/* ------------------------------------------------------------------ */
/* 2b. Meme card blank panel                                           */
/* ------------------------------------------------------------------ */

describe('batch13c meme blank-panel crop', () => {
  const gray = (w: number, h: number, fill: (x: number, y: number) => number) => {
    const buf = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) buf[y * w + x] = fill(x, y);
    return buf;
  };

  it('Drake shape: right white half detected and cropped', () => {
    const region = blankPanelCropRegion(
      gray(64, 64, (x) => (x < 32 ? 90 : 255)),
      64,
      64
    );
    assert.ok(region);
    assert.equal(region!.w, 0.5);
    assert.match(region!.removed.join(' '), /right blank panel 50%/);
  });

  it('full-bleed photo and mostly-white image are left alone', () => {
    assert.equal(blankPanelCropRegion(gray(64, 64, () => 90), 64, 64), null);
    assert.equal(
      blankPanelCropRegion(gray(64, 64, (x) => (x < 8 ? 90 : 255)), 64, 64),
      null,
      'remaining sliver under 30% is not cropped'
    );
    // Small white margin under the 20% panel floor stays.
    assert.equal(
      blankPanelCropRegion(gray(64, 64, (x) => (x < 56 ? 90 : 255)), 64, 64),
      null
    );
  });

  it('crops a real half-white jpg in place (ffmpeg)', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-batch13c-'));
    const file = path.join(tmp, 'drake.jpg');
    try {
      execFileSync('ffmpeg', [
        '-y', '-v', 'error',
        '-f', 'lavfi', '-i', 'color=c=yellow:s=200x200',
        '-f', 'lavfi', '-i', 'color=c=white:s=200x200',
        '-filter_complex', '[0][1]hstack', '-frames:v', '1',
        file,
      ]);
    } catch {
      return; // ffmpeg unavailable in this environment; pure tests above stand
    }
    const note = await cropMemeCardBlankPanel(file);
    assert.ok(note && /right blank panel/.test(note), `note: ${note}`);
    const dims = execFileSync('ffprobe', [
      '-v', 'error', '-select_streams', 'v:0',
      '-show_entries', 'stream=width,height', '-of', 'csv=p=0', file,
    ]).toString().trim();
    const [w, h] = dims.split(',').map(Number);
    assert.ok(w < 260 && h === 200, `cropped dims ${w}x${h}, white half gone`);
    fs.rmSync(tmp, { recursive: true, force: true });
  });
});

/* ------------------------------------------------------------------ */
/* 3. Proof+premise originality combination credit                     */
/* ------------------------------------------------------------------ */

describe('batch13c originality proof+premise credit', () => {
  const input = {
    hook: '5 reasons your cash is dying',
    title: 'The Savings Inflation Trap',
    lines: [
      'Stop keeping cash in banks while value shrinks.',
      'I kept 40,000 rupees idle for two years.',
      'Rent hike ate my entire yearly raise.',
      'Banks profit while you watch.',
      'Follow to stop losing cash.',
    ],
    buyerDetail: 'I kept 40,000 rupees idle in my savings account for two years.',
  };

  it('no visual evidence supplied = no credit (script-stage lint unchanged)', () => {
    const plain = lintOriginality(input);
    assert.equal(plain.counts.visualEvidenceCredit, 0);
    assert.equal(plain.counts.proofCardScenes, 0);
  });

  it('proof alone and premise alone each credit; together credit more', () => {
    const plain = lintOriginality(input);
    const proof = lintOriginality({
      ...input,
      visualEvidence: { proofCardScenes: 1, premiseScenes: 0, totalScenes: 6 },
    });
    const premise = lintOriginality({
      ...input,
      visualEvidence: { proofCardScenes: 0, premiseScenes: 1, totalScenes: 6 },
    });
    const both = lintOriginality({
      ...input,
      visualEvidence: { proofCardScenes: 1, premiseScenes: 1, totalScenes: 6 },
    });
    assert.ok(proof.score > plain.score, `proof ${proof.score} > plain ${plain.score}`);
    assert.ok(premise.score > plain.score);
    assert.ok(both.score > proof.score, `both ${both.score} > proof-only ${proof.score}`);
    assert.equal(both.counts.visualEvidenceCredit, 0.8);
    assert.match(both.components.specificity.evidence, /proof\+premise combination/);
    assert.match(both.components.specificity.evidence, /licence unknown/);
  });

  it('credit stays inside the specificity cap; total never exceeds 10', () => {
    const both = lintOriginality({
      ...input,
      visualEvidence: { proofCardScenes: 3, premiseScenes: 3, totalScenes: 6 },
    });
    assert.ok(both.components.specificity.score <= both.components.specificity.max);
    assert.ok(both.score <= 10);
    assert.ok(both.counts.visualEvidenceCredit <= 0.8);
  });
});
