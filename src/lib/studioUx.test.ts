import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  describeApprovalState,
  generateButtonState,
  groupProviders,
  providerCost,
  providerPlainStatus,
  resolveEffectivePacing,
  summarizeProviders,
} from './studioUx.ts';
import type { ProviderProbeResult, ReelRun } from '../types/studio.ts';

describe('resolveEffectivePacing', () => {
  it('learned style wins over theme and says so (the 3.5s vs 2.8s case)', () => {
    const p = resolveEffectivePacing({
      themePacingSec: 3.5,
      learnedStyle: { sourceLabel: 'Vivian Tu', patterns: { avgShotLengthSec: 2.8 } },
    });
    assert.equal(p.seconds, 2.8);
    assert.equal(p.source, 'learned_style');
    assert.match(p.detail, /2\.8s per scene, from the learned style/);
    assert.match(p.detail, /theme pacing \(3\.5s\) is on hold/);
  });

  it('theme pacing applies when no style is picked', () => {
    const p = resolveEffectivePacing({ themePacingSec: 3.5, learnedStyle: null });
    assert.equal(p.seconds, 3.5);
    assert.equal(p.source, 'theme');
  });

  it('clamps an extreme measured pace and discloses the clamp', () => {
    const p = resolveEffectivePacing({
      themePacingSec: 3.5,
      learnedStyle: { sourceLabel: 'Slow', patterns: { avgShotLengthSec: 12 } },
    });
    assert.equal(p.seconds, 8.5);
    assert.equal(p.clamped, true);
    assert.match(p.detail, /measured ~12s/);
  });
});

describe('generateButtonState', () => {
  const base = { generating: false, pipelineUnlocked: true, systemPaused: false, hasTopic: true };
  it('ready state promises approval queue, not auto-posting', () => {
    const s = generateButtonState(base);
    assert.equal(s.disabled, false);
    assert.match(s.hint, /auto-publish is off/);
  });
  it('each blocker explains itself instead of a silent grey button', () => {
    assert.match(generateButtonState({ ...base, pipelineUnlocked: false }).hint, /Confirm Theme/);
    assert.match(generateButtonState({ ...base, hasTopic: false }).hint, /topic/);
    assert.match(generateButtonState({ ...base, systemPaused: true }).hint, /paused/);
  });
  it('generating state shows elapsed time and keep-tab-open guidance', () => {
    const s = generateButtonState({ ...base, generating: true, elapsedSec: 42 });
    assert.equal(s.disabled, true);
    assert.match(s.label, /42s so far/);
    assert.match(s.hint, /keep this tab open/);
  });
});

function runFixture(overrides: Partial<ReelRun>): ReelRun {
  return {
    decision: 'made',
    approvalStatus: 'pending_creator_approval',
    critique: undefined,
    hookScore: undefined,
    selectedThumbnailId: undefined,
    coherenceLint: undefined,
    ...overrides,
  } as ReelRun;
}

const failCritique = {
  verdict: 'FAIL' as const,
  overallScore: 5.2,
  hook2SecScore: 5,
  soundOffReadabilityScore: 5,
  voiceAuthenticityScore: 5,
  originalityVsSlopScore: 5,
  audioMatchScore: 5,
  nightComfortScore: 6,
  strangerSummary: 'Weak.',
  pictureReview: '',
  soundReview: '',
  failedReasons: ['2-Second Hook Clarity (5/10) is below the 7/10 scroll-stop bar.'],
  suggestedFix: 'Open on the payoff line.',
  reviewerModel: 'test',
  singleProviderNotice: '',
};

describe('describeApprovalState', () => {
  it('critique 5.2 + lint fail lists both reasons and the fix path', () => {
    const s = describeApprovalState(
      runFixture({
        approvalStatus: 'blocked_failed_critique',
        critique: failCritique,
        coherenceLint: {
          scenes: [],
          allPassed: false,
          failedRules: [{ sceneNumber: 4, rule: 'L3' as never, reason: 'Voice line is cut mid-sentence.' }],
          checkedAt: '',
        },
      })
    );
    assert.equal(s.state, 'blocked');
    assert.equal(s.canApprove, false);
    assert.ok(s.reasons.some((r) => r.includes('5.2/10')));
    assert.ok(s.reasons.some((r) => r.includes('Scene 4')));
    assert.ok(s.fixes.some((f) => f.includes('Open on the payoff line')));
    assert.ok(s.fixes.some((f) => /Rework/.test(f)));
  });

  it('passing critique without a cover pick says exactly what is missing', () => {
    const s = describeApprovalState(
      runFixture({
        critique: { ...failCritique, verdict: 'PASS', overallScore: 8.4, failedReasons: [] },
        hookScore: { score: 8 } as ReelRun['hookScore'],
      })
    );
    assert.equal(s.canApprove, false);
    assert.ok(s.reasons.some((r) => /cover\/thumbnail/.test(r)));
  });

  it('approved state keeps auto-publish off explicit', () => {
    const s = describeApprovalState(runFixture({ approvalStatus: 'approved_ready_to_post' }));
    assert.equal(s.state, 'approved');
    assert.match(s.fixes[0], /Auto-publish is off/);
  });

  it('personal mode marks critique/lint flagged runs as ready with warnings instead of blocked', () => {
    const s = describeApprovalState(
      runFixture({
        approvalStatus: 'blocked_failed_critique',
        critique: failCritique,
        coherenceLint: {
          scenes: [],
          allPassed: false,
          failedRules: [{ sceneNumber: 4, rule: 'L3' as never, reason: 'Voice line is cut mid-sentence.' }],
          checkedAt: '',
        },
      }),
      'personal'
    );
    assert.equal(s.state, 'ready');
    assert.equal(s.canApprove, true);
    assert.match(s.headline, /Personal mode/i);
    assert.ok(s.reasons.some((r) => r.includes('5.2/10')));
    assert.ok(s.reasons.some((r) => r.includes('Scene 4')));
  });
});

function provider(overrides: Partial<ProviderProbeResult>): ProviderProbeResult {
  return {
    id: 'x',
    name: 'X',
    category: 'llm',
    status: 'Not connected yet',
    envVar: 'X_KEY',
    configured: false,
    maskedKey: null,
    commercialNote: '',
    detail: '',
    checkedAt: '',
    ...overrides,
  };
}

describe('provider health grouping', () => {
  const providers = [
    provider({ id: 'groq', name: 'Groq (Free fallback #1)', status: 'Working', configured: true, commercialNote: 'Free tier.' }),
    provider({ id: 'meta', name: 'Meta Model API (PAID opt-in)', status: 'Failed', configured: true, commercialNote: 'Paid provider: bills to your account.' }),
    provider({ id: 'pexels', name: 'Pexels', category: 'stock', status: 'Needs key' }),
    provider({ id: 'gemini-tts', name: 'Gemini TTS', category: 'voice', status: 'Not connected yet', configured: true }),
    provider({ id: 'anthropic', name: 'Anthropic', status: 'Not set — intentionally skipped', commercialNote: 'Intentionally skipped (paid model).' }),
    provider({ id: 'mixkit', name: 'Mixkit (Free Stock)', category: 'stock', status: 'Fallback' }),
  ];

  it('cost comes only from what the row itself says', () => {
    assert.equal(providerCost(providers[0]), 'free');
    assert.equal(providerCost(providers[1]), 'paid');
    assert.equal(providerCost(provider({ name: 'OpenAI', commercialNote: 'Takes over if Gemini is rate-limited.' })), 'not_stated');
  });

  it('configured-but-untested is not lumped in with not-connected', () => {
    assert.equal(providerPlainStatus(providers[3]), 'Key set — not tested yet');
    assert.equal(providerPlainStatus(provider({ status: 'Not connected yet', configured: false })), 'Not connected (optional)');
  });

  it('groups working / attention / needs-key / optional and summarises plainly', () => {
    const groups = groupProviders(providers);
    assert.deepEqual(groups.working.map((p) => p.id), ['groq']);
    assert.deepEqual(groups.needs_attention.map((p) => p.id), ['meta']);
    assert.deepEqual(groups.needs_key.map((p) => p.id), ['pexels', 'gemini-tts']);
    assert.deepEqual(groups.optional.map((p) => p.id), ['anthropic', 'mixkit']);
    const s = summarizeProviders(providers);
    assert.match(s.headline, /1 of 6 providers working \(1 free, 0 paid\)/);
    assert.match(s.detail, /1 working text model/);
    assert.match(s.detail, /does not block making reels/);
  });

  it('last-verified label: fresh shows working date, stale asks for retest', () => {
    assert.equal(
      providerPlainStatus(provider({ status: 'Working', configured: true, lastVerifiedAt: '2026-12-08T10:00:00.000Z', verificationStale: false })),
      'Working — last verified 2026-12-08'
    );
    assert.equal(
      providerPlainStatus(provider({ status: 'Not connected yet', configured: true, lastVerifiedAt: '2026-11-01T10:00:00.000Z', verificationStale: true })),
      'Last verified 2026-11-01 — stale, retest'
    );
  });

  it('empty provider list is an honest empty state, not a blank table', () => {
    assert.match(summarizeProviders([]).headline, /not loaded yet/);
  });
});

import {
  buildApprovalAssets,
  filterStyleCards,
  formatDraftDateTime,
  generationStageIndex,
  getLatestAutoGeneratedRun,
  pacingPreview,
  parseTargetLengthSec,
  providerSetupHint,
  sortByCreatedDesc,
  styleCard,
} from './studioUx.ts';

describe('pacingPreview (#1)', () => {
  it('parses target labels and previews scenes × pacing ≈ total', () => {
    assert.equal(parseTargetLengthSec('15–30s tight hit'), 22.5);
    assert.equal(parseTargetLengthSec('<15s dense reference'), 15);
    assert.equal(parseTargetLengthSec('1–3 min deep-dive'), 120);
    // Preview IS the generation plan (planLearnedPacing): 24s target at
    // 2.8s/scene = 9 scenes, 25.2s — not the label-midpoint 8 × 2.8 = 22.4s.
    const p = pacingPreview(2.8, '15–30s tight hit');
    assert.equal(p?.sceneCount, 9);
    assert.equal(p?.totalSec, 25.2);
    assert.match(p?.label ?? '', /~9 scenes × 2\.8s ≈ 25\.2s/);
    assert.equal(pacingPreview(2.8, 'no length here')?.sceneCount, 9);
    assert.equal(pacingPreview(0, '15–30s'), null);
  });
});

describe('generationStageIndex (#5)', () => {
  it('maps server stage labels onto the five UI stages', () => {
    assert.equal(generationStageIndex('1. Market Radar (US Trends)'), 0);
    assert.equal(generationStageIndex('2. Orchestrator, Council & Script'), 1);
    assert.equal(generationStageIndex('3. Voice Chain'), 2);
    assert.equal(generationStageIndex('3B. Eyes & Ears Inspection'), 3);
    assert.equal(generationStageIndex('4. Independent Stranger Critique'), 4);
    assert.equal(generationStageIndex('Something else'), -1);
    assert.equal(generationStageIndex(undefined), -1);
  });
});

describe('style library cards (#9)', () => {
  const card = styleCard(
    {
      id: 's1',
      sourceLabel: 'Vivian Tu — Personal Finance & Investing',
      sourceUrl: 'https://www.youtube.com/watch?v=x',
      patterns: { avgShotLengthSec: 2.8, cutsPerMinute: 21.5, pacing: 'medium', captionStyle: 'bold keywords' },
    },
    true
  );
  it('splits creator/niche and labels n=1 honestly', () => {
    assert.equal(card.creator, 'Vivian Tu');
    assert.equal(card.niche, 'Personal Finance & Investing');
    assert.match(card.sampleLabel, /n=1/);
    assert.equal(card.sourceUrl, 'https://www.youtube.com/watch?v=x');
  });
  it('filters by search and pacing band', () => {
    assert.equal(filterStyleCards([card], 'finance', 'all').length, 1);
    assert.equal(filterStyleCards([card], 'finance', 'fast').length, 0);
    assert.equal(filterStyleCards([card], 'zzz', 'all').length, 0);
  });
});

describe('approval assets / licence sheet (#3, #10)', () => {
  it('lists scene + music licences and flags unknown ones', () => {
    const assets = buildApprovalAssets(
      {
        scenes: [
          { sceneNumber: 1, visualAssetId: 'm1' },
          { sceneNumber: 2, fallbackRung: 'text_card' },
        ] as never,
        usedCreatorMaterialIds: [],
        musicTrack: { title: 'Track', licence: 'CC0', creatorCredit: 'Someone' } as never,
        audioTrackNote: '',
      },
      [
        {
          id: 'm1', title: 'Stock clip', licence: 'licence unknown', creatorCredit: '',
          sourcePageUrl: 'https://example.com/clip', origin: 'stock',
        },
      ]
    );
    assert.equal(assets.length, 3);
    assert.equal(assets[0].licenceUnknown, true);
    assert.equal(assets[0].sourceUrl, 'https://example.com/clip');
    assert.match(assets[1].licence, /No third-party footage/);
    assert.equal(assets[2].role, 'Music');
    assert.equal(assets[2].licenceUnknown, false);
  });

  it('includes rapid-list cards and ignores stale non-creator claims', () => {
    const assets = buildApprovalAssets(
      {
        scenes: [{ sceneNumber: 1, visualAssetId: 'scene' }] as never,
        usedCreatorMaterialIds: ['creator', 'stale-nc'],
        rapidList: { points: [{ index: 1, cardAssetId: 'card' }] } as never,
        musicTrack: undefined,
        audioTrackNote: '',
      },
      [
        { id: 'scene', title: 'Scene stock', licence: 'CC0', creatorCredit: '', origin: 'licensed_stock' },
        { id: 'card', title: 'Meme card', licence: 'licence unknown', creatorCredit: '', origin: 'third_party_reference' },
        { id: 'creator', title: 'Creator note', licence: 'Creator owned', creatorCredit: 'Creator', origin: 'creator_original' },
        { id: 'stale-nc', title: 'Stale NC stock', licence: 'CC-BY-NC 2.0', creatorCredit: '', origin: 'licensed_stock' },
      ]
    );
    assert.deepEqual(
      assets.map((asset) => asset.title),
      ['Scene stock', 'Meme card', 'Creator note']
    );
    assert.equal(assets[1].role, 'Rapid-list point 1 card');
    assert.equal(assets[1].licenceUnknown, true);
  });
});

describe('provider setup hints (#4)', () => {
  it('free seats get signup link + exact secret names; working/paid do not', () => {
    const groq = providerSetupHint({ id: 'groq', status: 'Needs key' });
    assert.equal(groq?.signupUrl, 'https://console.groq.com');
    assert.deepEqual(groq?.secretNames, ['GROQ_API_KEY']);
    assert.deepEqual(
      providerSetupHint({ id: 'cloudflare', status: 'Not connected yet' })?.secretNames,
      ['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID']
    );
    assert.equal(providerSetupHint({ id: 'groq', status: 'Working' }), null);
    assert.equal(providerSetupHint({ id: 'meta', status: 'Failed' }), null);
  });
});

describe('draft sorting and latest auto-generated reel selection', () => {
  it('sorts newest createdAt first and skips calibration/nothing_worth_making for Latest reel', () => {
    const runs = [
      { id: 'old-run', createdAt: '2026-12-10T10:00:00.000Z', decision: 'make_reel' },
      { id: 'run-calibration-fail', createdAt: '2026-12-14T10:00:00.000Z', decision: 'make_reel' },
      { id: 'skipped-run', createdAt: '2026-12-13T10:00:00.000Z', decision: 'nothing_worth_making' },
      { id: 'new-run', createdAt: '2026-12-12T10:00:00.000Z', decision: 'make_reel' },
    ] as never[];

    const sorted = sortByCreatedDesc(runs as Array<{ id: string; createdAt?: string }>);
    assert.deepEqual(
      sorted.map((r) => r.id),
      ['run-calibration-fail', 'skipped-run', 'new-run', 'old-run'],
    );
    assert.equal(getLatestAutoGeneratedRun(runs)?.id, 'new-run');
    assert.ok(formatDraftDateTime('2026-12-12T10:00:00.000Z').length > 0);
    assert.equal(formatDraftDateTime(undefined), 'Date unavailable');
  });
});
