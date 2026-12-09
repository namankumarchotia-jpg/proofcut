import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  agencyClipApprovalFingerprint,
  agencyClipResetAfterEdit,
  agencyDecisionGate,
  contentFingerprint,
  decideReelRunDecision,
  findAgencyClipForUploadReel,
  reelContentEditBlock,
  reelRunApprovalFingerprint,
  stableStringify,
  uploadReelApprovalFingerprint,
  verifyApprovalBinding,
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
    postCaption: { id: 'c1', style: 'quiet_11pm', label: 'Caption', text: 'Caption\n\nCredit: Test Creator', lintPassed: true, lintIssues: [] },
    credit: {
      creditName: 'Test Creator',
      sourceUrl: 'https://www.youtube.com/watch?v=abc12345678',
      overlayText: 'Credit: Test Creator',
      descriptionText: 'Credit: Test Creator\nSource: https://www.youtube.com/watch?v=abc12345678',
    },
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
    descriptionText: 'Best moment\n\nCredit: Test Creator',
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
    assert.equal(verifyApprovalBinding('abc', 'abc'), 'bound_match');
    assert.equal(verifyApprovalBinding('abc', 'xyz'), 'bound_mismatch');
    assert.equal(verifyApprovalBinding(undefined, 'xyz'), 'unbound_legacy');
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
  it('upload fingerprint changes when hook, caption or credit changes', () => {
    const base = uploadReelApprovalFingerprint(uploadReel());
    assert.notEqual(uploadReelApprovalFingerprint(uploadReel({ hook: 'New hook' })), base);
    assert.notEqual(
      uploadReelApprovalFingerprint(
        uploadReel({ credit: { creditName: 'Other', overlayText: 'Credit: Other', descriptionText: 'Credit: Other' } })
      ),
      base
    );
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
    assert.equal(decideReelRunDecision('passed_no_reel', 'approve').ok, false);
    assert.equal(decideReelRunDecision('stopped_cost_limit', 'approve').ok, false);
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
