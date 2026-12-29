// Batch 40 hunt, flipped in batch41: owner defects fixed at source;
// strict guards remain defence-in-depth. Quality specs unchanged.
// In-memory only; no real ledger/store/data file touched.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import {
  agencyClipExportGate, auditLogToCsv, authorizationSnapshot,
  checkAuthorization, nextImportStatus, normalizeInstagramHandle,
  oauthConfigStatus,
} from '../src/lib/agencyClients';
import {
  buildSceneVisualRecord, formatVerificationLine, summarizeVerification,
} from '../src/lib/assetVerification';
import {
  manifestComplete, normalizeSha256Hex, verifyChecksumHex,
} from '../src/lib/uploadChecksum';
import {
  buildUploadDigestRecord, digestDisclosure,
  sanitizeUploadDigestRecord, UPLOAD_DIGEST_RECORD_VERSION,
} from '../src/lib/uploadDigestRecord';
import {
  referencedAssetIdsForRun, selectUsedMaterialsForRun,
} from '../src/lib/runAssetReferences';
import { computeProofSummary, interpretPostOutcome } from '../src/lib/proofStats';
import {
  buildGroundingRunRecord, buildGroundingTopicKey,
  createMemoryGroundingStore, describeGroundingProbe,
  GroundingState, scanUnverifiedClaims,
} from '../src/lib/groundingPolicy';
import {
  BATCH40_HUNT_QUALITY_SPECS, BATCH40_OWNER_FIXES,
  planDoorstepOneStepDemo, planPaperAnswerFoldOpen,
  planPriceTagCoverReveal, planShelfScanThreeSeconds,
  strictAgencyAuditCsv, strictAgencyClipExportGate,
  strictAuthorizationSnapshot, strictBuildUploadDigestRecord,
  strictCheckAuthorization, strictChecksumManifest,
  strictDescribeGroundingProbe, strictDigestDisclosure,
  strictGroundingCachedResult, strictGroundingRunRecord,
  strictGroundingTopicKey, strictInterpretPostOutcome,
  strictNextImportStatus, strictOauthConfigStatus,
  strictProofSummary, strictReferencedAssetIds,
  strictScanUnverifiedClaims, strictSummarizeVerification,
  strictUploadDigestRecord, strictVerifyChecksumHex,
} from './batch40HuntOptions';

const NOW = Date.parse('2026-12-14T12:00:00Z');
const H = 'b'.repeat(64);
const goodClient = {
  name: 'Creator', instagramHandle: 'creator.one', campaignName: 'Camp',
  authorization: {
    authorisedBy: 'Creator', platforms: ['youtube', 'instagram'],
    expiresAt: '2027-06-01', attestedAt: '2026-12-01T00:00:00Z',
  },
};

describe('batch40 agencyClients', () => {
  test('batch41 fixed: future attestation + 9999 expiry blocked; placeholder oauth; garbage import mints nothing', () => {
    const future = {
      name: 'X',
      authorization: {
        authorisedBy: 'A', platforms: ['youtube'],
        expiresAt: '9999-12-31', attestedAt: '2999-01-01T00:00:00Z',
      },
    };
    expect(checkAuthorization(future as never, 'youtube', new Date(NOW)).ok).toBe(false);
    expect(strictCheckAuthorization(future, 'youtube', NOW).verdict).toBe('block');
    expect(strictCheckAuthorization(goodClient, 'youtube', NOW).verdict).toBe('pass');
    expect(oauthConfigStatus({
      YOUTUBE_OAUTH_CLIENT_ID: 'false', YOUTUBE_OAUTH_CLIENT_SECRET: 'TODO',
    })[0].configured).toBe(false);
    expect(strictOauthConfigStatus({
      YOUTUBE_OAUTH_CLIENT_ID: 'false', YOUTUBE_OAUTH_CLIENT_SECRET: 'TODO',
    }).value?.platforms[0].configured).toBe(false);
    expect(oauthConfigStatus(null as never)[0].configured).toBe(false);
    expect(strictOauthConfigStatus(null).verdict).toBe('block');
    expect(strictOauthConfigStatus({ YOUTUBE_OAUTH_CLIENT_ID: 123 }).verdict).toBe('block');
    expect(nextImportStatus('garbage' as never, 'draft_built')).toBe('metadata_only');
    expect(nextImportStatus('metadata_only', 'garbage' as never)).toBe('metadata_only');
    expect(nextImportStatus('metadata_only', 'draft_built')).toBe('metadata_only');
    expect(nextImportStatus('metadata_only', 'draft_built', { fileSupplied: true })).toBe('draft_built');
    expect(strictNextImportStatus('garbage', 'draft_built').verdict).toBe('block');
    expect(strictNextImportStatus('metadata_only', 'garbage').verdict).toBe('block');
    expect(strictNextImportStatus('metadata_only', 'draft_built').verdict).toBe('block');
    expect(strictNextImportStatus('file_supplied', 'draft_built').value?.status).toBe('draft_built');
    expect(normalizeInstagramHandle('..')).toBe('');
    expect(normalizeInstagramHandle('a..b')).toBe('');
    expect(strictCheckAuthorization(
      { ...goodClient, instagramHandle: 'a..b' }, 'instagram', NOW,
    ).verdict).toBe('block');
  });
  test('batch41 fixed: export gate null-safe, CSV formula/NaN, revoked snapshot flagged', () => {
    expect(agencyClipExportGate(null as never, null).ok).toBe(false);
    expect(strictAgencyClipExportGate(null, null, NOW).verdict).toBe('block');
    expect(strictAgencyClipExportGate(
      { status: 'approved', platform: 'youtube' }, goodClient, NOW,
    ).verdict).toBe('pass');
    const csv = auditLogToCsv([{
      timestamp: '2026-01-01', stage: 's', action: '\u200b=cmd', why: '|calc',
      evidence: '', costUsd: Number.NaN, costInr: Number.POSITIVE_INFINITY,
    } as never]);
    // Owner CSV was hardened by a sibling batch40 child mid-run
    // (probe-time it shipped the invisible formula + NaN verbatim);
    // the strict guard remains stricter: corrupt costs block.
    expect(csv).not.toContain('\u200b');
    expect(csv).not.toContain('NaN');
    expect(strictAgencyAuditCsv([{
      timestamp: '2026-01-01T00:00:00Z', stage: 's', action: '\u200b=cmd',
      why: '|calc', evidence: '', costUsd: Number.NaN,
    }]).verdict).toBe('block');
    const clean = strictAgencyAuditCsv([{
      timestamp: '2026-01-01T00:00:00Z', stage: 's', action: '\u200b=cmd',
      why: '|calc', evidence: '', costUsd: 1,
    }]);
    expect(clean.verdict).toBe('pass');
    expect(clean.value?.csv).not.toContain('\u200b');
    expect(clean.value?.csv).toContain("'=cmd");
    expect(clean.value?.csv).toContain("'|calc");
    expect(strictAgencyAuditCsv(null).verdict).toBe('block');
    const revoked = {
      ...goodClient,
      authorization: { ...goodClient.authorization, revokedAt: '2026-12-10T00:00:00Z' },
    };
    expect(authorizationSnapshot(revoked as never).revokedAt).toBe('2026-12-10T00:00:00Z');
    expect(strictAuthorizationSnapshot(revoked, NOW).verdict).toBe('block');
    expect(strictAuthorizationSnapshot(goodClient, NOW).verdict).toBe('pass');
  });
});

describe('batch40 assetVerification', () => {
  const good = {
    sceneIndex: 0, mediaType: 'video', assetId: 'a1',
    cachePath: 'data/creators/c1/media/clip.mp4', sha256: H, bytes: 1234,
    durationSec: 5, sourceUrl: 'https://example.test/v', pageUrl: '',
    licence: 'CC BY as supplied', author: 'Creator',
    // Batch 91 flip: verifiedAt presence/sanity/agreement now
    // checked; fixture carries the stamp build would write.
    verifiedAt: '2026-12-14T11:00:00Z',
    verification: {
      ok: true, bytes: 1234, kind: 'video', reason: 'ok',
      checkedAt: '2026-12-14T11:00:00Z', decodeChecked: true,
    },
  };
  test('batch41 fixed: empty unmeasured, contradictory record never verified', () => {
    expect(summarizeVerification([]).allOk).toBe(false);
    expect(summarizeVerification(null as never).allOk).toBe(false);
    expect(strictSummarizeVerification([], NOW).verdict).toBe('block');
    expect(strictSummarizeVerification(null, NOW).verdict).toBe('block');
    const bad = buildSceneVisualRecord({
      sceneIndex: -1, mediaType: 'video', assetId: '',
      cachePath: '../../etc/passwd', sha256: 'junk', bytes: 0,
      sourceUrl: '', pageUrl: '', licence: '', author: '',
      verification: {
        ok: true, bytes: 0, kind: 'image', reason: 'missing',
        checkedAt: 'garbage', decodeChecked: false,
      },
    } as never);
    expect(summarizeVerification([bad]).allOk).toBe(false);
    expect(formatVerificationLine(bad)).not.toContain('verified (0 bytes)');
    expect(strictSummarizeVerification([bad], NOW).verdict).toBe('block');
    expect(strictSummarizeVerification([good], NOW, 1).verdict).toBe('pass');
    expect(strictSummarizeVerification([good], NOW, 2).verdict).toBe('block');
    expect(strictSummarizeVerification([good, good], NOW).verdict).toBe('block');
  });
});

describe('batch40 uploadChecksum', () => {
  test('batch41 fixed: non-string digest degrades, fractional manifest incomplete', () => {
    expect(verifyChecksumHex(123 as never, H)).toBe(false);
    expect(normalizeSha256Hex(123 as never)).toBeNull();
    expect(strictVerifyChecksumHex(123, H).verdict).toBe('block');
    expect(strictVerifyChecksumHex(H, H).verdict).toBe('pass');
    expect(strictVerifyChecksumHex(H, 'c'.repeat(64)).verdict).toBe('block');
    expect(manifestComplete({
      chunkSize: 0.5, totalChunks: 1, chunkSha256: [H], wholeFileSha256: H,
    })).toBe(false);
    expect(strictChecksumManifest({
      chunkSize: 0.5, totalChunks: 1, chunkSha256: [H], wholeFileSha256: H,
    }).verdict).toBe('block');
    expect(strictChecksumManifest({
      chunkSize: 8, totalChunks: 1, chunkSha256: [H, H], wholeFileSha256: H,
    }).verdict).toBe('block');
    expect(strictChecksumManifest({
      chunkSize: 8, totalChunks: 2, chunkSha256: [H, 'c'.repeat(64)],
      wholeFileSha256: 'd'.repeat(64),
    }, 16).verdict).toBe('pass');
    const dup = strictChecksumManifest({
      chunkSize: 8, totalChunks: 2, chunkSha256: [H, H],
      wholeFileSha256: 'd'.repeat(64),
    }, 16);
    // Batch65 flip: manifestComplete now incorporates its own
    // duplicate-digest warnings, so the guard blocks instead of
    // warning over a complete verdict.
    expect(dup.verdict).toBe('block');
  });
});

describe('batch40 uploadDigestRecord (worst)', () => {
  const base = {
    version: UPLOAD_DIGEST_RECORD_VERSION, uploadId: 'u1',
    filename: 'clip.mp4', sizeBytes: 16, totalChunks: 2, chunkSize: 8,
    chunkSha256: [H, 'c'.repeat(64)],
    expectedWholeFileSha256: 'd'.repeat(64),
    assembledWholeFileSha256: 'd'.repeat(64),
    digestVerified: true, recordedAt: '2026-12-14T11:00:00Z',
  };
  test('batch41 fixed: zero-chunk record rejected, disclosure never claims verified', () => {
    const forged = sanitizeUploadDigestRecord({
      ...base, totalChunks: 2_000_000, chunkSha256: [],
      expectedWholeFileSha256: null,
    });
    expect(forged).toBeUndefined();
    expect(strictUploadDigestRecord({
      ...base, totalChunks: 2_000_000, chunkSha256: [],
      expectedWholeFileSha256: null,
    }, NOW).verdict).toBe('block');
    expect(digestDisclosure({
      chunkSha256: [], expectedWholeFileSha256: null,
      assembledWholeFileSha256: H, digestVerified: true,
    })).not.toContain('Upload digest-verified');
    expect(strictDigestDisclosure({
      chunkSha256: [], expectedWholeFileSha256: null,
      assembledWholeFileSha256: H, digestVerified: true,
    }).verdict).toBe('block');
  });
  test('batch41 fixed: expected-whole absent unverified, "false" string unverified, no throw', () => {
    expect(sanitizeUploadDigestRecord({
      ...base, expectedWholeFileSha256: null,
    })?.digestVerified).toBe(false);
    expect(strictUploadDigestRecord({
      ...base, expectedWholeFileSha256: null,
    }, NOW).verdict).toBe('block');
    expect(buildUploadDigestRecord({
      uploadId: 'u', filename: 'x.mp4', sizeBytes: 16, totalChunks: 2,
      chunkSize: 8, chunkSha256: [H, 'c'.repeat(64)],
      expectedWholeFileSha256: 'd'.repeat(64),
      assembledWholeFileSha256: 'd'.repeat(64),
      chunksReverified: 'false' as never,
    }).digestVerified).toBe(false);
    expect(strictBuildUploadDigestRecord({
      uploadId: 'u', filename: 'x.mp4', sizeBytes: 16, totalChunks: 2,
      chunkSize: 8, chunkSha256: [H, 'c'.repeat(64)],
      expectedWholeFileSha256: 'd'.repeat(64),
      assembledWholeFileSha256: 'd'.repeat(64),
      chunksReverified: 'false',
    }, NOW).verdict).toBe('block');
    const noThrow = buildUploadDigestRecord({
      uploadId: 'u', filename: 2 as never, sizeBytes: 16, totalChunks: 2,
      chunkSize: 8, chunkSha256: [H, H], chunksReverified: true,
    });
    expect(noThrow.digestVerified).toBe(false);
    expect(noThrow.filename).toBe('');
    // Batch94 flip: a complete-looking stored record now
    // sanitizes unverified without out-of-band byte evidence,
    // so the guard warns (record honest-unmeasured) instead of
    // passing it as verified.
    const baseStrict = strictUploadDigestRecord(base, NOW);
    expect(baseStrict.verdict).toBe('warn');
    expect(baseStrict.value?.record?.digestVerified).toBe(false);
    expect(strictUploadDigestRecord({ ...base, sizeBytes: 1 }, NOW).verdict).toBe('block');
    expect(strictUploadDigestRecord({ ...base, filename: '../../x.mp4' }, NOW).verdict).toBe('block');
    expect(strictUploadDigestRecord(
      { ...base, recordedAt: '2999-01-01T00:00:00Z' }, NOW,
    ).verdict).toBe('block');
  });
});

describe('batch40 runAssetReferences', () => {
  test('batch41 fixed: duplicate-id claim selects nothing, corrupt shapes degrade', () => {
    const mats = [
      { id: 'a', origin: 'creator_original' },
      { id: 'a', origin: 'stock' },
    ];
    expect(selectUsedMaterialsForRun(
      { usedCreatorMaterialIds: ['a'] } as never, mats as never,
    )).toHaveLength(0);
    expect(strictReferencedAssetIds(
      { usedCreatorMaterialIds: ['a'] }, mats,
    ).verdict).toBe('block');
    expect(referencedAssetIdsForRun({ scenes: 'junk' } as never, [])).toEqual([]);
    expect(referencedAssetIdsForRun({ scenes: [null] } as never, [])).toEqual([]);
    expect(referencedAssetIdsForRun(
      { licensedMusicAssetId: 123, scenes: [{ visualAssetId: {} }] } as never, [],
    )).toEqual([]);
    expect(strictReferencedAssetIds({ scenes: 'junk' }, []).verdict).toBe('block');
    expect(strictReferencedAssetIds({ licensedMusicAssetId: 123 }, []).verdict).toBe('block');
    const ok = strictReferencedAssetIds(
      { scenes: [{ visualAssetId: 's1' }], usedCreatorMaterialIds: ['a'] },
      [{ id: 'a', origin: 'creator_original' }, { id: 's1', origin: 'stock' }],
    );
    expect(ok.verdict).toBe('pass');
    expect(ok.value?.ids).toEqual(['s1', 'a']);
    const unknown = strictReferencedAssetIds({ scenes: [{ visualAssetId: 'ghost' }] }, []);
    expect(unknown.verdict).toBe('warn');
    expect(unknown.warnings.join(' ')).toContain('licence unknown');
  });
});

describe('batch40 proofStats', () => {
  const row = (i: number, extra: Record<string, unknown> = {}) => ({
    id: `p${i}`, format: 'reel',
    postedUrl: `https://instagram.com/reel/R${i}`,
    views: null, reach: null, saves: null, shares: null, likes: null,
    avgWatchTimeSec: null, skipRatePct: null, followerDelta: null, ...extra,
  });
  test('batch41 fixed: 15 empty reels directional, no pattern; utm copies n=1', () => {
    const empty = computeProofSummary(
      { followers: 100 } as never,
      Array.from({ length: 15 }, (_, i) => row(i)) as never,
    );
    expect(empty.sufficiency).toBe('directional');
    expect(empty.canClaimPattern).toBe(false);
    expect(empty.totalViews).toBeNull();
    const capped = strictProofSummary(
      { followers: 100 }, Array.from({ length: 15 }, (_, i) => row(i)),
    );
    expect(capped.value?.summary.sufficiency).toBe('directional');
    expect(capped.value?.summary.canClaimPattern).toBe(false);
    const copies = Array.from({ length: 15 }, (_, i) => row(i, {
      postedUrl: `https://instagram.com/reel/ABC?utm=${i}`,
      views: 100, reach: 100, saves: 5, shares: 5,
    }));
    const owner = computeProofSummary({ followers: 100 } as never, copies as never);
    expect(owner.reelsCount).toBe(1);
    expect(owner.sufficiency).toBe('insufficient');
    expect(owner.canClaimPattern).toBe(false);
    const strict = strictProofSummary({ followers: 100 }, copies);
    expect(strict.value?.summary.sufficiency).toBe('insufficient');
    expect(strict.value?.summary.canClaimPattern).toBe(false);
    const measured = Array.from({ length: 15 }, (_, i) => row(i, {
      views: 100, reach: 100, saves: 5, shares: 5,
    }));
    expect(strictProofSummary({ followers: 100 }, measured)
      .value?.summary.sufficiency).toBe('sufficient');
  });
  test('batch41 fixed: interpret null-safe, implausible watch/likes corrupt', () => {
    expect(interpretPostOutcome(null as never)).toContain('corrupt');
    expect(interpretPostOutcome(row(1, { views: 100, reach: 100, avgWatchTimeSec: 1e9 }) as never)).toContain('corrupt');
    expect(interpretPostOutcome(row(1, { views: 100, reach: 100, likes: 9999 }) as never)).toContain('corrupt');
    expect(strictInterpretPostOutcome(null).verdict).toBe('block');
    expect(strictInterpretPostOutcome(row(1, {
      views: 100, reach: 100, avgWatchTimeSec: 1e9,
    })).verdict).toBe('block');
    expect(strictInterpretPostOutcome(row(1, {
      views: 100, reach: 100, likes: 9999,
    })).verdict).toBe('warn');
  });
});

describe('batch40 groundingPolicy', () => {
  test('batch41 fixed: stale probe Waiting, stale cache expired, keys cannot collide', () => {
    expect(describeGroundingProbe({
      status: 'available', probedAt: '2020-01-01T00:00:00Z', detail: '',
    }, NOW).status).toBe('Waiting');
    expect(strictDescribeGroundingProbe({
      status: 'available', probedAt: '2020-01-01T00:00:00Z', detail: '',
    }, NOW).value?.status).toBe('Waiting');
    expect(strictDescribeGroundingProbe({
      status: 'available', probedAt: '2026-12-14T11:00:00Z', detail: '',
    }, NOW).value?.status).toBe('Working');
    const store = createMemoryGroundingStore();
    const state = new GroundingState(store, () => NOW);
    const blob = JSON.stringify({
      probes: {},
      results: {
        'c|2020-01-01|topic': {
          cachedAt: '2020-01-01T00:00:00Z', payload: { facts: 'old' },
        },
      },
    });
    store.write(blob);
    expect(state.getCachedResult('c|2020-01-01|topic')).toBeNull();
    expect(strictGroundingCachedResult(blob, 'c|2020-01-01|topic', NOW).verdict).toBe('block');
    const fresh = JSON.stringify({
      probes: {},
      results: {
        'c|2026-12-14|topic': {
          cachedAt: '2026-12-14T11:00:00Z', payload: { facts: 'today' },
        },
      },
    });
    expect(strictGroundingCachedResult(fresh, 'c|2026-12-14|topic', NOW).verdict).toBe('pass');
    expect(buildGroundingTopicKey({ creatorId: 'a|2026-12-14', day: 'x', focus: 'y' }))
      .not.toBe(buildGroundingTopicKey({ creatorId: 'a', day: '2026-12-14', focus: 'x|y' }));
    expect(strictGroundingTopicKey(
      { creatorId: 'a|2026-12-14', day: '2026-12-14', focus: 'y' },
    ).verdict).toBe('block');
    expect(strictGroundingTopicKey(
      { creatorId: 'a', day: '2026-02-31', focus: 'y' },
    ).verdict).toBe('block');
    expect(strictGroundingTopicKey(
      { creatorId: 'a', day: '2026-12-14', focus: 'topic' },
    ).value?.topicKey).toBe('a|2026-12-14|topic');
  });
  test('batch41 fixed: scanner catches Indic/Hindi figures; forged cache unverified', () => {
    expect(scanUnverifiedClaims([
      { where: 'hook', text: 'इसने ५००० रुपये कमाए।' },
    ])).toHaveLength(1);
    expect(scanUnverifiedClaims([
      { where: 'hook', text: 'Paanch hazaar rupaye kamaaye.' },
    ])).toHaveLength(1);
    expect(scanUnverifiedClaims(null as never)).toEqual([]);
    const strict = strictScanUnverifiedClaims([
      { where: 'hook', text: 'इसने ५००० रुपये कमाए।' },
      { where: 'scene 2', text: 'Paanch hazaar rupaye kamaaye.' },
    ]);
    expect(strict.value?.claims).toHaveLength(2);
    expect(strictScanUnverifiedClaims(null).verdict).toBe('block');
    expect(buildGroundingRunRecord({
      status: 'ok', reason: 'cached', callsMade: 0, cachedResult: true,
    }).factsNotSearchVerified).toBe(true);
    expect(buildGroundingRunRecord({
      status: 'ok', reason: 'cached', callsMade: 0, cachedResult: true,
      cacheEvidence: { topicKey: 'c|2026-12-14|topic', cachedAt: '2026-12-14T11:00:00Z' },
      nowMs: NOW,
    }).factsNotSearchVerified).toBe(false);
    expect(strictGroundingRunRecord({
      status: 'ok', reason: 'cached', callsMade: 0, cachedResult: true,
    }, NOW).verdict).toBe('block');
    expect(strictGroundingRunRecord({
      status: 'ok', reason: 'cached', callsMade: 0, cachedResult: true,
      cacheEvidence: { topicKey: 'c|2026-12-14|topic', cachedAt: '2026-12-14T11:00:00Z' },
    }, NOW).verdict).toBe('pass');
    expect(buildGroundingRunRecord({
      status: 'ok', reason: 'x', callsMade: 1,
      kind429: 'quota_zero_or_exhausted',
    }).factsNotSearchVerified).toBe(true);
    expect(strictGroundingRunRecord({
      status: 'ok', reason: 'x', callsMade: 1, kind429: 'quota_zero_or_exhausted',
    }, NOW).verdict).toBe('block');
  });
});

describe('batch40 hunt quality options + owner fixes', () => {
  const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
  test('4 new specs, advisory envelope; fixes ranked uploadDigest first', () => {
    expect(BATCH40_HUNT_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'price-tag-cover-reveal', 'shelf-scan-three-seconds',
      'paper-answer-fold-open', 'doorstep-one-step-demo',
    ]);
    for (const s of BATCH40_HUNT_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
    }
    expect(BATCH40_OWNER_FIXES).toHaveLength(7);
    expect(BATCH40_OWNER_FIXES[0]).toContain('uploadDigestRecord');
    expect(BATCH40_OWNER_FIXES[0]).toContain('digestVerified');
  });
  test('planners pass on supplied stake, block invented/hook stake', () => {
    expect(planPriceTagCoverReveal({
      buyerDetail: STAKE, question: 'guess the rent?',
      priceTag: 'rent 5000 rupees',
    }).verdict).toBe('pass');
    expect(planShelfScanThreeSeconds({
      buyerDetail: STAKE, shelfDetail: 'stall shelf after rent day',
      captionText: 'stall earned 3000 rupees',
    }).verdict).toBe('pass');
    expect(planPaperAnswerFoldOpen({
      buyerDetail: STAKE, question: 'what did the stall earn?',
      answer: 'stall earned 3000 rupees',
    }).verdict).toBe('pass');
    expect(planDoorstepOneStepDemo({
      buyerDetail: STAKE, step: 'show the stall ledger at the door',
    }).verdict).toBe('pass');
    expect(planPriceTagCoverReveal({
      buyerDetail: STAKE, question: 'guess?', priceTag: 'rent ९९९९ rupees',
    }).verdict).toBe('block');
    expect(planPaperAnswerFoldOpen({
      buyerDetail: STAKE, question: 'what?', answer: 'earned five thousand rupees',
    }).verdict).toBe('block');
    expect(planDoorstepOneStepDemo({ hook: STAKE, step: 'show ledger' }).verdict).toBe('block');
    expect(planShelfScanThreeSeconds(null).verdict).toBe('block');
  });
});
