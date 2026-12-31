import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  agencyClipApprovalFingerprint,
  agencyClipResetAfterEdit,
  agencyDecisionGate,
  auditFingerprintSafety,
  contentFingerprint,
  decideReelRunDecision,
  findAgencyClipForUploadReel,
  legacyAgencyClipApprovalFingerprint,
  legacyReelRunApprovalFingerprint,
  legacyUploadReelApprovalFingerprint,
  reelContentEditBlock,
  reelRunApprovalContent,
  reelRunApprovalFingerprint,
  stableStringify,
  strictContentFingerprint,
  strictStableStringify,
  uploadReelApprovalFingerprint,
  verifyApprovalBinding,
  verifyApprovalBindingV2,
  verifyReelRunApprovalBinding,
} from './approvalIntegrity';
import type {
  AgencyClipDraftRecord,
  ReelRun,
  UploadReelRecord,
} from '../types/studio';

const NOW = new Date('2026-12-09T12:00:00Z');

function reelRun(overrides: Partial<ReelRun> = {}): ReelRun {
  return {
    title: 'Index Funds',
    hook: 'Most people treat index funds like a casino.',
    caption: 'Slow engine, steady compounding.',
    selectedCaptionId: 'cap-1',
    hashtags: ['#investing'],
    scenes: [
      {
        sceneNumber: 1,
        durationSec: 2.8,
        visualSourceType: 'licensed_stock',
        visualAssetId: 'mat-1',
        visualDescription: 'City skyline at dawn',
        onScreenCaption: 'Slow engine',
        voiceoverLine: 'Compounding rewards patience.',
        soundCue: 'Voice only',
        safeZoneNote: 'ok',
      },
    ],
    karaokeStyle: 'quiet_11pm',
    selectedThumbnailId: 'first_frame',
    aiDisclosure: {
      usesAiVisuals: true,
      usesAiVoice: true,
      voiceCloned: false,
      disclosureText: 'AI-assisted visuals and voice.',
      platformFlags: [],
    },
    ...overrides,
  } as ReelRun;
}

function uploadReel(overrides: Partial<UploadReelRecord> = {}): UploadReelRecord {
  return {
    id: 'upload-reel-1',
    title: 'Client clip',
    hook: 'Watch this moment',
    scenes: [
      {
        sceneNumber: 1,
        startSec: 0,
        endSec: 10,
        durationSec: 10,
        onScreenCaption: 'Watch this moment',
        voiceoverLine: '',
        visualNote: 'Client footage',
      },
    ],
    postCaption: { id: 'c1', style: 'quiet_11pm', label: 'Caption', text: 'Caption', lintPassed: true, lintIssues: [] },
    licenceNote: 'Client-authorized clipping.',
    clip: { outputFilename: 'clip.mp4', mediaUrl: '/media/clip.mp4' },
    totalDurationSec: 10,
    lintPassed: true,
    blockingIssues: [],
    status: 'pending_approval',
    ...overrides,
  } as UploadReelRecord;
}

function agencyClip(overrides: Partial<AgencyClipDraftRecord> = {}): AgencyClipDraftRecord {
  return {
    id: 'agency-clip-1',
    clientId: 'agency-client-1',
    clientName: 'Test Creator',
    libraryItemId: 'agency-lib-1',
    platform: 'youtube',
    sourceUrl: 'https://www.youtube.com/watch?v=abc12345678',
    sourceTitle: 'Long video',
    segmentStartSec: 10,
    segmentEndSec: 40,
    topic: 'Best moment',
    caption: 'Best moment',
    uploadReelId: 'upload-reel-1',
    status: 'pending_internal_approval',
    authorizationSnapshot: {
      authorisedBy: 'Test Creator',
      platforms: ['youtube'],
      expiresAt: '2027-01-31',
    },
    licenceNote: 'Client-authorized clipping.',
    honestyNotes: [],
    descriptionText: 'Best moment',
    autoPublishEnabled: false,
    createdAt: NOW.toISOString(),
    ...overrides,
  };
}

const activeClient = {
  name: 'Test Creator',
  authorization: {
    authorisedBy: 'Test Creator',
    platforms: ['youtube' as const],
    expiresAt: '2027-01-31',
    attestedAt: NOW.toISOString(),
  },
};

describe('content fingerprint', () => {
  it('is deterministic and key-order independent', () => {
    assert.equal(stableStringify({ b: 1, a: [2, { d: 4, c: 3 }] }), stableStringify({ a: [2, { c: 3, d: 4 }], b: 1 }));
    assert.equal(contentFingerprint({ a: 1 }), contentFingerprint({ a: 1 }));
    assert.notEqual(contentFingerprint({ a: 1 }), contentFingerprint({ a: 2 }));
    assert.match(contentFingerprint({ a: 1 }), /^[0-9a-f]{16}$/);
  });

  it('binding states distinguish match, mismatch and legacy', () => {
    const fp = contentFingerprint({ a: 1 });
    assert.equal(verifyApprovalBinding(fp, fp), 'bound_match');
    assert.equal(verifyApprovalBinding(fp, contentFingerprint({ a: 2 })), 'bound_mismatch');
    // Batch 51: equal garbage strings are not a binding.
    assert.equal(verifyApprovalBinding('abc', 'abc'), 'bound_mismatch');
    assert.equal(verifyApprovalBinding(undefined, fp), 'unbound_legacy');
  });
});

describe('reel run fingerprint', () => {
  it('changes on any approvable-content edit', () => {
    const base = reelRunApprovalFingerprint(reelRun());
    assert.notEqual(reelRunApprovalFingerprint(reelRun({ hook: 'Different hook' })), base);
    assert.notEqual(reelRunApprovalFingerprint(reelRun({ caption: 'Different caption' })), base);
    assert.notEqual(reelRunApprovalFingerprint(reelRun({ karaokeStyle: 'bold_pop' })), base);
    assert.notEqual(reelRunApprovalFingerprint(reelRun({ selectedThumbnailId: 'hook_moment' })), base);
    const sceneEdited = reelRun();
    sceneEdited.scenes = [{ ...sceneEdited.scenes[0], onScreenCaption: 'Changed' }];
    assert.notEqual(reelRunApprovalFingerprint(sceneEdited), base);
    const assetSwapped = reelRun();
    assetSwapped.scenes = [{ ...assetSwapped.scenes[0], visualAssetId: 'mat-2' }];
    assert.notEqual(reelRunApprovalFingerprint(assetSwapped), base);
  });

  it('is stable for identical content', () => {
    assert.equal(reelRunApprovalFingerprint(reelRun()), reelRunApprovalFingerprint(reelRun()));
  });
});

describe('upload reel + agency clip fingerprints', () => {
  it('upload fingerprint changes when hook or caption changes', () => {
    const base = uploadReelApprovalFingerprint(uploadReel());
    assert.notEqual(uploadReelApprovalFingerprint(uploadReel({ hook: 'New hook' })), base);
    assert.notEqual(uploadReelApprovalFingerprint(uploadReel({ licenceNote: 'Other' })), base);
  });

  it('agency fingerprint binds segment, authorization snapshot and linked draft', () => {
    const linked = uploadReelApprovalFingerprint(uploadReel());
    const base = agencyClipApprovalFingerprint(agencyClip(), linked);
    assert.notEqual(agencyClipApprovalFingerprint(agencyClip({ segmentEndSec: 45 }), linked), base);
    assert.notEqual(
      agencyClipApprovalFingerprint(
        agencyClip({
          authorizationSnapshot: { authorisedBy: 'Someone Else', platforms: ['youtube'], expiresAt: '2027-01-31' },
        }),
        linked
      ),
      base
    );
    const editedLinked = uploadReelApprovalFingerprint(uploadReel({ hook: 'Edited after internal approval' }));
    assert.notEqual(agencyClipApprovalFingerprint(agencyClip(), editedLinked), base);
  });
});

describe('generated-reel decision transitions', () => {
  it('only pending reels can be decided', () => {
    assert.equal(decideReelRunDecision('pending_creator_approval', 'approve').ok, true);
    assert.equal(decideReelRunDecision('pending_creator_approval', 'reject').ok, true);
    assert.equal(decideReelRunDecision('approved_ready_to_post', 'approve').ok, false);
    assert.equal(decideReelRunDecision('approved_ready_to_post', 'reject').ok, false);
    assert.equal(decideReelRunDecision('posted_manually', 'reject').ok, false);
    assert.equal(decideReelRunDecision('rejected_by_creator', 'approve').ok, false);
    assert.equal(decideReelRunDecision('blocked_failed_critique', 'approve').ok, false);
    assert.equal(decideReelRunDecision('blocked_failed_critique', 'approve', 'personal').ok, true);
    assert.equal(decideReelRunDecision('blocked_failed_lint', 'approve', 'personal').ok, true);
    assert.equal(decideReelRunDecision('blocked_failed_pacing', 'approve', 'personal').ok, true);
    assert.equal(decideReelRunDecision('blocked_failed_lint', 'approve', 'agency').ok, false);
    assert.equal(decideReelRunDecision('passed_no_reel', 'approve').ok, false);
    assert.equal(decideReelRunDecision('passed_no_reel', 'approve', 'personal').ok, false);
    assert.equal(decideReelRunDecision('stopped_cost_limit', 'approve').ok, false);
    assert.equal(decideReelRunDecision('stopped_cost_limit', 'approve', 'personal').ok, false);
  });

  it('posted reels are content-locked', () => {
    assert.ok(reelContentEditBlock('posted_manually'));
    assert.equal(reelContentEditBlock('approved_ready_to_post'), null);
    assert.equal(reelContentEditBlock('pending_creator_approval'), null);
  });
});

describe('agency decision gate', () => {
  const linked = uploadReel();
  const linkedFp = uploadReelApprovalFingerprint(linked);

  it('happy path: internal binds fingerprint, client must match it', () => {
    const internal = agencyDecisionGate({
      clip: agencyClip(),
      client: activeClient,
      linkedReel: linked,
      linkedReelFingerprint: linkedFp,
      actor: 'internal',
      action: 'approve',
      now: NOW,
    });
    assert.equal(internal.ok, true);
    assert.equal(internal.status, 'pending_client_approval');
    assert.ok(internal.fingerprint);

    const clientStage = agencyClip({
      status: 'pending_client_approval',
      internalApprovedFingerprint: internal.fingerprint,
    });
    const clientOk = agencyDecisionGate({
      clip: clientStage,
      client: activeClient,
      linkedReel: linked,
      linkedReelFingerprint: linkedFp,
      actor: 'client',
      action: 'approve',
      now: NOW,
    });
    assert.equal(clientOk.ok, true);
    assert.equal(clientOk.status, 'approved');
    assert.equal(clientOk.fingerprint, internal.fingerprint);
  });

  it('content edited between stages blocks client approval', () => {
    const internalFp = agencyClipApprovalFingerprint(agencyClip(), linkedFp);
    const editedFp = uploadReelApprovalFingerprint(uploadReel({ hook: 'Sneaky edit' }));
    const out = agencyDecisionGate({
      clip: agencyClip({ status: 'pending_client_approval', internalApprovedFingerprint: internalFp }),
      client: activeClient,
      linkedReel: linked,
      linkedReelFingerprint: editedFp,
      actor: 'client',
      action: 'approve',
      now: NOW,
    });
    assert.equal(out.ok, false);
    assert.match(out.error ?? '', /changed after it was approved/);
  });

  it('authorization expiring between build and approval blocks approval, not rework', () => {
    const expiredClient = {
      name: 'Test Creator',
      authorization: { ...activeClient.authorization, expiresAt: '2026-12-01' },
    };
    const approve = agencyDecisionGate({
      clip: agencyClip(),
      client: expiredClient,
      linkedReel: linked,
      linkedReelFingerprint: linkedFp,
      actor: 'internal',
      action: 'approve',
      now: NOW,
    });
    assert.equal(approve.ok, false);
    assert.match(approve.error ?? '', /expired/);
    const rework = agencyDecisionGate({
      clip: agencyClip(),
      client: expiredClient,
      linkedReel: linked,
      linkedReelFingerprint: linkedFp,
      actor: 'internal',
      action: 'rework',
      now: NOW,
    });
    assert.equal(rework.ok, true);
  });

  it('revoked (removed) authorization and missing client block approval', () => {
    const revoked = agencyDecisionGate({
      clip: agencyClip(),
      client: { name: 'Test Creator', authorization: null },
      linkedReel: linked,
      linkedReelFingerprint: linkedFp,
      actor: 'internal',
      action: 'approve',
      now: NOW,
    });
    assert.equal(revoked.ok, false);
    const missing = agencyDecisionGate({
      clip: agencyClip(),
      client: null,
      linkedReel: linked,
      linkedReelFingerprint: linkedFp,
      actor: 'internal',
      action: 'approve',
      now: NOW,
    });
    assert.equal(missing.ok, false);
  });

  it('failing checks are a hard, non-overridable approval block at both stages', () => {
    const failing = uploadReel({ lintPassed: false, blockingIssues: ['Caption does not fit.'] });
    for (const [status, actor] of [
      ['pending_internal_approval', 'internal'],
      ['pending_client_approval', 'client'],
    ] as const) {
      const out = agencyDecisionGate({
        clip: agencyClip({ status }),
        client: activeClient,
        linkedReel: failing,
        linkedReelFingerprint: uploadReelApprovalFingerprint(failing),
        actor,
        action: 'approve',
        now: NOW,
      });
      assert.equal(out.ok, false);
      assert.match(out.error ?? '', /blocked from approval/);
    }
  });

  it('missing linked draft blocks approval', () => {
    const out = agencyDecisionGate({
      clip: agencyClip(),
      client: activeClient,
      linkedReel: null,
      actor: 'internal',
      action: 'approve',
      now: NOW,
    });
    assert.equal(out.ok, false);
  });
});

describe('agency linkage helpers', () => {
  it('finds the owning agency clip for an upload reel', () => {
    const clip = agencyClip();
    assert.equal(findAgencyClipForUploadReel([clip], 'upload-reel-1'), clip);
    assert.equal(findAgencyClipForUploadReel([clip], 'other'), undefined);
    assert.equal(findAgencyClipForUploadReel(undefined, 'upload-reel-1'), undefined);
  });

  it('edit reset sends approved/pending clips back to internal stage, keeps rejected terminal', () => {
    const reset = agencyClipResetAfterEdit(agencyClip({ status: 'approved' }));
    assert.equal(reset?.status, 'pending_internal_approval');
    assert.equal(reset?.internalApprovedFingerprint, undefined);
    assert.equal(reset?.approvedContentFingerprint, undefined);
    assert.equal(agencyClipResetAfterEdit(agencyClip({ status: 'rejected' })), null);
    assert.equal(agencyClipResetAfterEdit(agencyClip({ status: 'clip_plan' })), null);
  });
});

// ── Batch 8: voice replacement must break the approval binding ──────
describe('guided take in approval fingerprint (batch 8)', () => {
  it('adding a guided take changes the fingerprint', () => {
    const before = reelRunApprovalFingerprint(reelRun());
    const after = reelRunApprovalFingerprint({
      ...reelRun(),
      guidedTake: { takeId: 'take-1', scriptHash: 'script-abc', takeSha256: 'deadbeef' },
    } as ReelRun);
    assert.notEqual(after, before);
  });

  it('replacing one take with another changes the fingerprint', () => {
    const a = reelRunApprovalFingerprint({
      ...reelRun(),
      guidedTake: { takeId: 'take-1', scriptHash: 'script-abc', takeSha256: 'aaaa' },
    } as ReelRun);
    const b = reelRunApprovalFingerprint({
      ...reelRun(),
      guidedTake: { takeId: 'take-2', scriptHash: 'script-abc', takeSha256: 'bbbb' },
    } as ReelRun);
    assert.notEqual(a, b);
  });

  it('same take is stable; legacy runs without a take keep their fingerprint', () => {
    const run = reelRun();
    assert.equal(reelRunApprovalFingerprint(run), reelRunApprovalFingerprint(reelRun()));
    const withTake = { ...run, guidedTake: { takeId: 'take-1', scriptHash: 's', takeSha256: 'h' } } as ReelRun;
    assert.equal(
      reelRunApprovalFingerprint(withTake),
      reelRunApprovalFingerprint({ ...reelRun(), guidedTake: { takeId: 'take-1', scriptHash: 's', takeSha256: 'h' } } as ReelRun)
    );
  });
});

// ── Batch 27: fingerprint v2 migration ──────────────────────────────
describe('strict fingerprint v2 (batch27)', () => {
  it('strictStableStringify distinguishes NaN/Infinity/-Infinity/-0/undefined/missing/null', () => {
    const forms = [
      strictStableStringify({ a: Number.NaN }),
      strictStableStringify({ a: Number.POSITIVE_INFINITY }),
      strictStableStringify({ a: Number.NEGATIVE_INFINITY }),
      strictStableStringify({ a: -0 }),
      strictStableStringify({ a: 0 }),
      strictStableStringify({ a: undefined }),
      strictStableStringify({}),
      strictStableStringify({ a: null }),
      // Literal strings that look like the special tags must not collide.
      strictStableStringify({ a: '#NaN' }),
      strictStableStringify({ a: '__NaN__' }),
      strictStableStringify({ a: '#undefined' }),
    ];
    assert.equal(new Set(forms).size, forms.length, forms.join(' | '));
    assert.notEqual(strictStableStringify([undefined]), strictStableStringify([]));
    assert.notEqual(strictContentFingerprint({ a: Number.NaN }), strictContentFingerprint({ a: null }));
    // Key order still canonical.
    assert.equal(strictStableStringify({ b: 1, a: 2 }), strictStableStringify({ a: 2, b: 1 }));
  });

  it('strictStableStringify throws on circular/function/bigint/non-plain instead of collapsing', () => {
    const circular: Record<string, unknown> = { a: 1 };
    circular.self = circular;
    assert.throws(() => strictStableStringify(circular), /circular/);
    assert.throws(() => strictStableStringify({ f: () => 1 }), /function/);
    assert.throws(() => strictStableStringify({ n: 10n }), /bigint/);
    assert.throws(() => strictStableStringify({ d: new Date(0) }), /non-plain/);
  });

  it('reel fingerprint is kind reel_run_v2 and sees NaN corruption the legacy form missed', () => {
    assert.equal(reelRunApprovalContent(reelRun(), 'reel_run_v2').kind, 'reel_run_v2');
    const corrupt = reelRun();
    corrupt.scenes = [{ ...corrupt.scenes[0], durationSec: Number.NaN }];
    const nulled = reelRun();
    nulled.scenes = [{ ...nulled.scenes[0], durationSec: null as never }];
    // Legacy collision (the probed defect): NaN and null share a fingerprint.
    assert.equal(legacyReelRunApprovalFingerprint(corrupt), legacyReelRunApprovalFingerprint(nulled));
    // V2 distinguishes them, and differs from the legacy fingerprint.
    assert.notEqual(reelRunApprovalFingerprint(corrupt), reelRunApprovalFingerprint(nulled));
    assert.notEqual(reelRunApprovalFingerprint(reelRun()), legacyReelRunApprovalFingerprint(reelRun()));
    const negZero = reelRun();
    negZero.scenes = [{ ...negZero.scenes[0], captionOffsetSec: -0 }];
    const posZero = reelRun();
    posZero.scenes = [{ ...posZero.scenes[0], captionOffsetSec: 0 }];
    assert.notEqual(reelRunApprovalFingerprint(negZero), reelRunApprovalFingerprint(posZero));
  });

  it('auditFingerprintSafety names legacy-collapsing and corrupt paths', () => {
    const audit = auditFingerprintSafety({ a: Number.NaN, b: undefined, c: -0, d: [1, Number.POSITIVE_INFINITY], e: 'ok' });
    assert.equal(audit.safe, false);
    assert.ok(audit.unsafePaths.some((path) => path.startsWith('$.a')), audit.unsafePaths.join(','));
    assert.ok(audit.unsafePaths.some((path) => path.startsWith('$.b')));
    assert.ok(audit.unsafePaths.some((path) => path.startsWith('$.c')));
    assert.ok(audit.corruptPaths.some((path) => path.startsWith('$.a')));
    assert.ok(audit.corruptPaths.some((path) => path.startsWith('$.d[1]')));
    // undefined/-0 are legacy-unsafe but not corrupt under v2.
    assert.ok(!audit.corruptPaths.some((path) => path.startsWith('$.b') || path.startsWith('$.c')));
    assert.deepEqual(auditFingerprintSafety({ a: 1, b: 'x', c: [null, true] }), {
      safe: true,
      unsafePaths: [],
      corruptPaths: [],
    });
  });

  it('dual-verify: legacy match re-binds once when safety passes; then v2 matches', () => {
    const run = reelRun();
    const legacy = legacyReelRunApprovalFingerprint(run);
    const first = verifyReelRunApprovalBinding(run, legacy);
    assert.equal(first.state, 'bound_match_legacy_rebind');
    assert.equal(first.rebindFingerprint, reelRunApprovalFingerprint(run));
    const second = verifyReelRunApprovalBinding(run, first.rebindFingerprint);
    assert.equal(second.state, 'bound_match_v2');
    assert.equal(second.rebindFingerprint, undefined);
    // Unbound legacy (no fingerprint) trust-on-first-use, safety-gated.
    const unbound = verifyReelRunApprovalBinding(run, undefined);
    assert.equal(unbound.state, 'unbound_legacy_rebind');
    assert.equal(unbound.rebindFingerprint, reelRunApprovalFingerprint(run));
    // Edited content matches neither form.
    assert.equal(verifyReelRunApprovalBinding(reelRun({ hook: 'Edited' }), legacy).state, 'bound_mismatch');
  });

  it('legacy approval over unsafe content must not silently pass or re-bind', () => {
    // durationSec corrupted to NaN after a legacy approval of null:
    // legacy fingerprints collide, so the match proves nothing.
    const corrupt = reelRun();
    corrupt.scenes = [{ ...corrupt.scenes[0], durationSec: Number.NaN }];
    const legacyOfNull = legacyReelRunApprovalFingerprint(
      (() => { const r = reelRun(); r.scenes = [{ ...r.scenes[0], durationSec: null as never }]; return r; })()
    );
    const verdict = verifyReelRunApprovalBinding(corrupt, legacyOfNull);
    assert.equal(verdict.state, 'legacy_unsafe');
    assert.equal(verdict.rebindFingerprint, undefined);
    // Unbound legacy over undefined-bearing content also fails closed.
    const undef = reelRun();
    undef.scenes = [{ ...undef.scenes[0], soundCue: undefined as never }];
    assert.equal(verifyReelRunApprovalBinding(undef, undefined).state, 'legacy_unsafe');
    // But a stored V2 fingerprint over that same content verifies:
    // the strict form distinguishes undefined from missing.
    assert.equal(
      verifyReelRunApprovalBinding(undef, reelRunApprovalFingerprint(undef)).state,
      'bound_match_v2'
    );
  });

  it('agency gate: legacy internal approval dual-verifies + re-binds; unsafe legacy blocks', () => {
    const linked = uploadReel();
    const linkedV2 = uploadReelApprovalFingerprint(linked);
    const legacyInternal = legacyAgencyClipApprovalFingerprint(
      agencyClip(),
      legacyUploadReelApprovalFingerprint(linked)
    );
    const ok = agencyDecisionGate({
      clip: agencyClip({ status: 'pending_client_approval', internalApprovedFingerprint: legacyInternal }),
      client: activeClient,
      linkedReel: linked,
      linkedReelFingerprint: linkedV2,
      legacyLinkedReelFingerprint: legacyUploadReelApprovalFingerprint(linked),
      actor: 'client',
      action: 'approve',
      now: NOW,
    });
    assert.equal(ok.ok, true, ok.error);
    assert.equal(ok.bindingState, 'bound_match_legacy_rebind');
    assert.equal(ok.rebindInternalFingerprint, agencyClipApprovalFingerprint(agencyClip(), linkedV2));
    assert.equal(ok.fingerprint, ok.rebindInternalFingerprint);

    // Segment end corrupted to NaN: corrupt content blocks approval
    // outright (and a legacy match over it could never be trusted).
    const corruptClip = agencyClip({
      status: 'pending_client_approval',
      segmentEndSec: Number.NaN,
      internalApprovedFingerprint: legacyAgencyClipApprovalFingerprint(
        agencyClip({ segmentEndSec: null as never }),
        legacyUploadReelApprovalFingerprint(linked)
      ),
    });
    const blocked = agencyDecisionGate({
      clip: corruptClip,
      client: activeClient,
      linkedReel: linked,
      linkedReelFingerprint: linkedV2,
      legacyLinkedReelFingerprint: legacyUploadReelApprovalFingerprint(linked),
      actor: 'client',
      action: 'approve',
      now: NOW,
    });
    assert.equal(blocked.ok, false);
    assert.match(blocked.error ?? '', /corrupt/);

    // Undefined-bearing (legacy-unsafe, not corrupt) legacy internal
    // approval fails closed at the client stage.
    const undefClip = agencyClip({
      status: 'pending_client_approval',
      caption: undefined as never,
      internalApprovedFingerprint: legacyAgencyClipApprovalFingerprint(
        agencyClip({ caption: undefined as never }),
        legacyUploadReelApprovalFingerprint(linked)
      ),
    });
    const unsafe = agencyDecisionGate({
      clip: undefClip,
      client: activeClient,
      linkedReel: linked,
      linkedReelFingerprint: linkedV2,
      legacyLinkedReelFingerprint: legacyUploadReelApprovalFingerprint(linked),
      actor: 'client',
      action: 'approve',
      now: NOW,
    });
    assert.equal(unsafe.ok, false);
    assert.equal(unsafe.bindingState, 'legacy_unsafe');
  });

  it('agency gate: fresh internal approval refuses corrupt content, binds v2 otherwise', () => {
    const linked = uploadReel();
    const corrupt = agencyDecisionGate({
      clip: agencyClip({ segmentStartSec: Number.POSITIVE_INFINITY }),
      client: activeClient,
      linkedReel: linked,
      linkedReelFingerprint: uploadReelApprovalFingerprint(linked),
      actor: 'internal',
      action: 'approve',
      now: NOW,
    });
    assert.equal(corrupt.ok, false);
    assert.match(corrupt.error ?? '', /corrupt/);
    const fresh = agencyDecisionGate({
      clip: agencyClip(),
      client: activeClient,
      linkedReel: linked,
      linkedReelFingerprint: uploadReelApprovalFingerprint(linked),
      actor: 'internal',
      action: 'approve',
      now: NOW,
    });
    assert.equal(fresh.ok, true, fresh.error);
    assert.equal(
      fresh.fingerprint,
      agencyClipApprovalFingerprint(agencyClip(), uploadReelApprovalFingerprint(linked))
    );
    assert.notEqual(
      fresh.fingerprint,
      legacyAgencyClipApprovalFingerprint(agencyClip(), legacyUploadReelApprovalFingerprint(linked))
    );
  });
});

describe('batch51 verifier recompute + exact enums', () => {
  it('forged safety/fingerprints cannot re-bind; content is recomputed', () => {
    // Garbage fingerprints with a forged safe audit never bind.
    assert.equal(
      verifyApprovalBindingV2('legacy123', {
        v2Fingerprint: 'v2x',
        legacyFingerprint: 'legacy123',
        safety: { safe: true, unsafePaths: [], corruptPaths: [] },
      }).state,
      'bound_mismatch'
    );
    // Forged {safe:true} beside real content: the verifier's own
    // audit sees the NaN the legacy form collapses.
    const corrupt = { title: 'rent day', durationSec: NaN };
    const forged = verifyApprovalBindingV2(contentFingerprint(corrupt), {
      v2Content: corrupt,
      legacyContent: corrupt,
      safety: { safe: true, unsafePaths: [], corruptPaths: [] },
    });
    assert.equal(forged.state, 'legacy_unsafe');
    assert.equal(forged.safety.safe, false);
    // Caller fingerprints beside content are ignored.
    const clean = { title: 'rent day', scenes: [{ durationSec: 3 }] };
    const unbound = verifyApprovalBindingV2(undefined, {
      v2Content: clean,
      legacyContent: clean,
      v2Fingerprint: '0000000000000000',
      legacyFingerprint: '1111111111111111',
    });
    assert.equal(unbound.state, 'unbound_legacy_rebind');
    assert.equal(unbound.rebindFingerprint, strictContentFingerprint(clean));
    assert.equal(
      verifyApprovalBindingV2(unbound.rebindFingerprint, {
        v2Content: clean,
        legacyContent: clean,
      }).state,
      'bound_match_v2'
    );
    // Batch62 pinned flip: fingerprint/safety-only calls fail closed
    // as bound_mismatch (content required), never rebind.
    assert.equal(
      verifyApprovalBindingV2(contentFingerprint(clean), {
        v2Fingerprint: strictContentFingerprint({ title: 'other' }),
        legacyFingerprint: contentFingerprint(clean),
        safety: { safe: true, unsafePaths: ['$.x'], corruptPaths: [] },
      }).state,
      'bound_mismatch'
    );
  });

  it('garbage status/action never approves or edits', () => {
    assert.equal(
      decideReelRunDecision('pending_creator_approval', 'banana' as never).ok,
      false
    );
    assert.equal(decideReelRunDecision('banana' as never, 'approve').ok, false);
    assert.equal(decideReelRunDecision('pending_creator_approval', 'approve').ok, true);
    assert.ok(reelContentEditBlock('banana' as never));
    assert.equal(reelContentEditBlock('pending_creator_approval'), null);
    assert.ok(reelContentEditBlock('posted_manually'));
  });
});
