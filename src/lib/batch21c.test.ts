/**
 * Batch 21F — clip finder + stock semantic match + posting package.
 * Dry, deterministic, no network/quota. Adversarial cases: overlapping
 * windows, mid-sentence segment boundaries, below-floor stock,
 * licence-ineligible stock, ladder violations, invented-trend hashtags,
 * invented numbers in hook variants. Approval gate + licence honesty
 * asserted on every output shape.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CLIP_TOTAL_WEIGHTS,
  HOOK_WEIGHTS,
  findClips,
  planReframe,
  scoreHookText,
  sentencesFromSegments,
  type TranscriptSegment,
} from './clipFinder';
import {
  STOCK_RELEVANCE_FLOOR,
  matchSentenceVisual,
  scoreCandidate,
  type VisualCandidate,
} from './stockSemanticMatch';
import {
  buildPostingPackage,
  guardHashtags,
  planCoverVariants,
  planHookVariants,
  type StakeInput,
} from './postingPackage';

/** n sentences, 6s each, starting at 0. */
function transcript(sentences: string[]): TranscriptSegment[] {
  return sentences.map((text, i) => ({ startSec: i * 6, endSec: i * 6 + 6, text, speaker: 'host' }));
}

const FILLER = [
  'We talked about the general background of the topic for a while.',
  'There are many ordinary details that people usually mention here.',
  'I lost 50000 rupees in 30 days because I trusted the wrong client.',
  'The first week felt fine and nothing looked obviously broken at all.',
  'Then the payments stopped and the messages went completely silent.',
  'That is why I now take half the money before starting any work.',
  'Most people skip this step because it feels awkward to ask.',
  'But the awkward conversation is cheaper than chasing invoices later.',
  'So the rule is simple and it has worked every single time since.',
  'We also discussed some unrelated scheduling details after that point.',
  'The weather and the travel plans came up near the end too.',
  'Finally we wrapped up with a few ordinary closing remarks here.',
];

describe('batch21c clip finder: boundaries', () => {
  it('rejoins a sentence split across segments; never cuts mid-sentence', () => {
    const segments: TranscriptSegment[] = [
      { startSec: 0, endSec: 4, text: 'I lost fifty thousand rupees', speaker: 'host' },
      { startSec: 4, endSec: 9, text: 'because I trusted the wrong client completely.', speaker: 'host' },
      ...transcript(FILLER.slice(3)).map((s) => ({ ...s, startSec: s.startSec + 9, endSec: s.endSec + 9 })),
    ];
    const { sentences, incompleteTail } = sentencesFromSegments(segments);
    assert.equal(incompleteTail, null);
    assert.match(sentences[0].text, /fifty thousand rupees because I trusted/);
    const result = findClips(segments);
    const starts = new Set(sentences.map((s) => s.startSec));
    const ends = new Set(sentences.map((s) => s.endSec));
    for (const c of result.candidates) {
      assert.ok(starts.has(c.startSec), `candidate starts mid-sentence at ${c.startSec}`);
      assert.ok(ends.has(c.endSec), `candidate ends mid-sentence at ${c.endSec}`);
    }
  });

  it('excludes and discloses an incomplete trailing fragment', () => {
    const segments = [
      ...transcript(FILLER),
      { startSec: 72, endSec: 76, text: 'and then the thing that happened next was', speaker: 'host' },
    ];
    const result = findClips(segments);
    assert.ok(result.notes.some((n) => /incomplete trailing fragment/.test(n)));
    for (const c of result.candidates) assert.ok(!c.transcriptText.includes('thing that happened next'));
  });

  it('short transcript yields no candidates and says why', () => {
    const result = findClips(transcript(FILLER.slice(0, 3)));
    assert.equal(result.candidates.length, 0);
    assert.ok(result.notes.some((n) => /no complete-sentence window fits 30–60s/.test(n)));
    assert.equal(result.autoPublishEnabled, false);
  });
});

describe('batch21c clip finder: ranking, dedupe, honesty', () => {
  it('weights are disclosed and sum to 1', () => {
    const hookSum = Object.values(HOOK_WEIGHTS).reduce((a, b) => a + b, 0);
    const totalSum = Object.values(CLIP_TOTAL_WEIGHTS).reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(hookSum - 1) < 1e-9);
    assert.ok(Math.abs(totalSum - 1) < 1e-9);
  });

  it('strong stake hook outscores filler; components are evidence-backed', () => {
    const strong = scoreHookText('I lost 50000 rupees in 30 days because I trusted the wrong client.');
    const weak = scoreHookText('We talked about the general background of the topic.');
    assert.ok(strong.score > weak.score + 30, `${strong.score} vs ${weak.score}`);
    assert.equal(strong.number, 1);
    assert.equal(strong.specificStake, 1);
    assert.ok(strong.evidence.length >= 2);
    assert.equal(scoreHookText('Why does nobody tell you this?').question, 1);
    assert.equal(scoreHookText('Stop doing this, everyone thinks it works but it is a myth.').contrarian, 1);
  });

  it('candidates are 30–60s, deduped to ≤50% overlap, suppression audited', () => {
    const result = findClips(transcript(FILLER));
    assert.ok(result.candidates.length >= 1);
    for (const c of result.candidates) {
      assert.ok(c.durationSec >= 30 && c.durationSec <= 60, `duration ${c.durationSec}`);
      assert.equal(c.status, 'pending_creator_approval');
      assert.equal(c.autoPublishEnabled, false);
      assert.match(c.licenceNote, /licence unknown/);
    }
    for (let i = 0; i < result.candidates.length; i++) {
      for (let j = i + 1; j < result.candidates.length; j++) {
        const a = result.candidates[i];
        const b = result.candidates[j];
        const overlap = Math.max(0, Math.min(a.endSec, b.endSec) - Math.max(a.startSec, b.startSec));
        assert.ok(overlap <= 0.5 * Math.min(a.durationSec, b.durationSec), `overlap ${overlap}`);
      }
    }
    assert.ok(result.suppressed.length > 0, 'overlapping windows must be audited, not vanished');
    // The stake sentence should anchor the top candidate's hook or body.
    assert.match(result.candidates[0].transcriptText, /50000 rupees/);
    // Deterministic.
    assert.deepEqual(findClips(transcript(FILLER)), result);
  });

  it('reframe: face boxes produce clamped keyframes; none = disclosed centre crop', () => {
    const boxes = Array.from({ length: 20 }, (_, i) => ({
      tSec: i * 2,
      x: 0.75 + i * 0.01, // drifts right, past the clamp
      y: 0.2,
      w: 0.15,
      h: 0.25,
    }));
    const tracked = planReframe(0, 40, boxes, 1920, 1080);
    assert.equal(tracked.mode, 'face_track_plan');
    assert.ok(tracked.keyframes.length >= 2);
    for (const k of tracked.keyframes) {
      assert.ok(k.cropX >= 0 && k.cropX + k.cropW <= 1.001, `crop ${k.cropX}+${k.cropW}`);
    }
    assert.equal(tracked.captionSafeZone.coverBandTop, 480);
    assert.equal(tracked.captionSafeZone.coverBandBottom, 1640);

    const centre = planReframe(0, 40, undefined);
    assert.equal(centre.mode, 'centre_crop_no_face_data');
    assert.ok(centre.notes.some((n) => /NOT face-tracked/.test(n)));
    const outOfWindow = planReframe(100, 140, boxes);
    assert.equal(outOfWindow.mode, 'centre_crop_no_face_data');
  });
});

const STOCK_OK: VisualCandidate = {
  id: 'stock-invoice',
  title: 'Client invoice money paid late',
  rung: 'stock',
  tags: ['invoice', 'client', 'money', 'paid'],
  licence: 'Pexels License',
  source: 'pexels',
};
const NEED = {
  sentence: 'I lost money because the client never paid the invoice.',
  concreteNouns: ['invoice', 'client', 'contract'],
};

describe('batch21c stock semantic match', () => {
  it('below-floor stock is refused; falls to text with disclosed reason', () => {
    const beach: VisualCandidate = {
      id: 'stock-beach',
      title: 'Sunset beach waves and palm trees',
      rung: 'stock',
      tags: ['beach', 'sunset', 'ocean', 'palm', 'vacation'],
      licence: 'Pexels License',
      source: 'pexels',
    };
    const result = matchSentenceVisual(NEED, [beach]);
    assert.equal(result.rung, 'text');
    assert.equal(result.pick, null);
    assert.match(result.fallbackReason ?? '', /below-floor|no candidate cleared/);
    assert.ok(result.ranked[0].relevance < STOCK_RELEVANCE_FLOOR);
    assert.ok(result.ranked[0].foreignTags.length >= 3, 'foreign concepts must be named');
    assert.ok(result.ranked[0].foreignPenalty > 0);
    assert.ok(result.ladderTrace.some((l) => /text: fallback/.test(l)));
  });

  it('ladder: creator clearing its floor beats higher-scoring stock', () => {
    const creator: VisualCandidate = {
      id: 'creator-desk',
      title: 'Creator showing client invoice',
      rung: 'creator',
      tags: ['invoice', 'client', 'money'],
      licence: 'creator original',
      source: 'creator library',
    };
    // Creator licence label is unrecognised by licenceRules, so in agency
    // mode it is ineligible — use personal mode for the ladder check and
    // assert commercialAllowed stays honestly false.
    const result = matchSentenceVisual(NEED, [STOCK_OK, creator], { mode: 'personal' });
    assert.equal(result.rung, 'creator');
    assert.equal(result.pick?.candidateId, 'creator-desk');
    assert.equal(result.pick?.commercialAllowed, false);
    assert.ok(result.ladderTrace.some((l) => /stock: not used — higher rung creator/.test(l)));
  });

  it('licence honesty: unknown and NC stock ineligible in agency mode', () => {
    const unknown: VisualCandidate = { ...STOCK_OK, id: 's-unknown', licence: undefined };
    const nc: VisualCandidate = { ...STOCK_OK, id: 's-nc', licence: 'CC-BY-NC 4.0' };
    for (const cand of [unknown, nc]) {
      const scored = scoreCandidate(NEED, cand, 'agency');
      assert.equal(scored.eligible, false, cand.id);
      assert.equal(scored.commercialAllowed, false, cand.id);
      assert.equal(scored.clearsFloor, false, cand.id);
      assert.match(scored.ineligibleReason ?? '', /not usable for agency/);
    }
    assert.equal(scoreCandidate(NEED, unknown, 'agency').licence, 'licence unknown');
    const result = matchSentenceVisual(NEED, [unknown, nc]);
    assert.equal(result.rung, 'text', 'relevant but unlicensed stock must not be picked');
  });

  it('embedding cosine used only when both vectors supplied and same dim', () => {
    const withVec: VisualCandidate = { ...STOCK_OK, embedding: [1, 0, 0] };
    const used = scoreCandidate({ ...NEED, embedding: [1, 0.1, 0] }, withVec);
    assert.equal(used.embeddingUsed, true);
    assert.ok((used.embeddingCosine ?? 0) > 0.99);
    const mismatched = scoreCandidate({ ...NEED, embedding: [1, 0] }, withVec);
    assert.equal(mismatched.embeddingUsed, false);
    assert.equal(mismatched.embeddingCosine, null);
    const none = matchSentenceVisual(NEED, [STOCK_OK]);
    assert.ok(none.notes.some((n) => /no sentence embedding supplied/.test(n)));
    assert.equal(none.rung, 'stock');
    assert.equal(none.pick?.licence, 'Pexels License');
    assert.equal(none.pick?.commercialAllowed, true);
    assert.deepEqual(none.ranked[0].matchedNouns, ['invoice', 'client']);
    assert.deepEqual(none.ranked[0].missingNouns, ['contract']);
  });
});

const STAKE: StakeInput = {
  stakeText: 'I lost 50000 rupees because I trusted the wrong client',
  mythText: 'Good clients always pay on time',
  payoffText: 'Now I take half the money before starting any work',
  niche: 'freelancing finance',
  nicheHashtags: ['freelancing', 'smallbusiness', 'invoicing', 'clientwork', 'moneytips', 'solopreneur'],
};

describe('batch21c posting package', () => {
  it('three hook variants, different shapes, tournament-ranked, no invented digits', () => {
    const variants = planHookVariants(STAKE);
    assert.equal(variants.length, 3);
    assert.deepEqual(new Set(variants.map((v) => v.shape)), new Set(['verdict', 'question', 'stake_first']));
    assert.deepEqual(new Set(variants.map((v) => v.tournamentRank)), new Set([1, 2, 3]));
    for (const v of variants) assert.equal(v.inventedClaim, false);

    const noDigits = planHookVariants({ ...STAKE, stakeText: 'I trusted the wrong client and paid for it', mythText: undefined });
    for (const v of noDigits) assert.ok(!/\d/.test(v.text), `invented digit in: ${v.text}`);
  });

  it('cover variants: ≤4 words, inside grid-crop band 480–1640 ∩ safe box', () => {
    const covers = planCoverVariants(STAKE, planHookVariants(STAKE));
    assert.equal(covers.length, 3);
    for (const c of covers) {
      assert.ok(c.wordCount <= 4, `"${c.text}" has ${c.wordCount} words`);
      assert.equal(c.gridCropSafeBand.top, 480);
      assert.equal(c.gridCropSafeBand.bottom, 1640);
      assert.ok(c.textBox.y >= 480 && c.textBox.bottom <= 1640);
      assert.ok(c.textBox.x >= 120 && c.textBox.right <= 888);
    }
    assert.ok(covers.some((c) => c.truncated), 'long stake must disclose truncation');
  });

  it('invented-trend hashtag guard rejects trend claims and off-vocabulary tags', () => {
    const guard = guardHashtags(
      ['#freelancing', '#viral', '#fyp', '#cryptoMoonShot', 'trending'],
      [...STAKE.nicheHashtags, 'viral'], // even if supplied in vocabulary
    );
    assert.deepEqual(guard.accepted, ['#freelancing']);
    assert.equal(guard.rejected.length, 4);
    assert.ok(guard.rejected.some((r) => r.tag === 'viral' && /trend-claim/.test(r.reason)));
    assert.ok(guard.rejected.some((r) => r.tag === 'cryptomoonshot' && /not in supplied niche/.test(r.reason)));
  });

  it('package is approval-gated draft; caption from stance; hashtags niche-bound ≤5', () => {
    const pkg = buildPostingPackage(STAKE, {
      proposedHashtags: ['freelancing', 'invoicing', 'viral', 'madeUpTag', 'smallbusiness', 'clientwork', 'moneytips', 'solopreneur'],
    });
    assert.equal(pkg.status, 'pending_creator_approval');
    assert.equal(pkg.autoPublishEnabled, false);
    assert.match(pkg.draftDisclosure, /DRAFT.*nothing auto-posts/);
    assert.match(pkg.captionDraft, /50000 rupees/);
    assert.match(pkg.captionDraft, /half the money/);
    assert.ok(pkg.hashtags.length <= 5);
    for (const tag of pkg.hashtags) {
      assert.ok(STAKE.nicheHashtags.includes(tag.replace('#', '')), tag);
    }
    assert.ok(pkg.rejectedHashtags.some((r) => r.tag === 'viral'));
    assert.ok(pkg.coverVariants.some((c) => c.id === pkg.coverChoiceId));
    assert.deepEqual(buildPostingPackage(STAKE), buildPostingPackage(STAKE));
  });
});

describe('batch45 clip/stock source fixes (batch44 hunt items 4-5)', () => {
  it('clip: sensitive/split-sensitive refused, dense search bounded', () => {
    const seg = (s: number, text: string): TranscriptSegment =>
      ({ startSec: s, endSec: s + 10, text });
    const r = findClips([
      seg(0, 'I paid 5000 rupees rent, call 9876543210 now.'),
      seg(10, 'Then everything changed for our stall.'),
      seg(20, 'We learned the lesson and never paid again.'),
      seg(30, 'So the result finally worked for clients.'),
    ]);
    assert.equal(r.candidates.length, 0);
    assert.ok(!JSON.stringify(r).includes('9876543210'));
    const split = sentencesFromSegments([
      { startSec: 0, endSec: 5, text: 'Call me on 98765' },
      { startSec: 5, endSec: 10, text: '43210 tomorrow morning please.' },
    ]);
    assert.equal(split.sentences.length, 0);
    assert.ok(split.rejectedSegments.length > 0);
    const dense = Array.from({ length: 1200 }, (_, i) => ({
      startSec: i * 0.05, endSec: i * 0.05 + 0.05,
      text: `Word number ${i} here.`,
    }));
    const t0 = Date.now();
    const dr = findClips(dense, { minSec: 5, maxSec: 60 });
    assert.ok(Date.now() - t0 < 5000, 'dense search bounded');
    assert.equal(dr.autoPublishEnabled, false);
  });
  it('stock: floor>0, credential/case-dup/mismatch ineligible, Hindi tokenises', () => {
    const cand = (over: Partial<VisualCandidate>): VisualCandidate => ({
      id: 's1', title: 'stall counter', rung: 'stock',
      tags: ['stall', 'counter'], licence: 'CC0', source: 'x', ...over,
    });
    assert.equal(matchSentenceVisual(
      { sentence: 'stall counter' }, [cand({})], { stockFloor: 0 }).pick, null);
    assert.equal(scoreCandidate(
      { sentence: 'stall counter' },
      cand({ source: 'https://user:pass@example.com/x' })).eligible, false);
    assert.equal(matchSentenceVisual(
      { sentence: 'stall counter' },
      [cand({ id: 'A1' }), cand({ id: ' a1 ', licence: 'CC BY-NC' })]).pick, null);
    assert.equal(scoreCandidate(
      { sentence: 'stall counter', embedding: [1, 0] },
      cand({ embedding: [1, 0, 0] })).eligible, false);
    const hindi = matchSentenceVisual(
      { sentence: 'किराया दुकान काउंटर सुबह', concreteNouns: ['दुकान', 'काउंटर'] },
      [cand({ title: 'दुकान काउंटर किराया', tags: ['दुकान', 'काउंटर'] })]);
    assert.ok(hindi.pick);
    assert.ok(hindi.notes.join(' ').includes('unmeasured'));
    assert.equal(matchSentenceVisual(
      null as never, null as never, null as never).rung, 'text');
  });
});
