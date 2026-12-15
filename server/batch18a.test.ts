import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildExportManifest,
  finalizeExportManifest,
  manifestGate,
  renderPlanFingerprint,
  verifyManifestFingerprint,
} from './exportManifest';
import { parseRenderProbeJson, planStampVerdict } from './serverRender';
import type { RegistryEntry } from '../src/lib/assetRegistry';

// Batch 18A server — render-plan fingerprint stamp, manifest
// sealing of plan + export-measured loudness, probe stamp readback.

const PLAN_RUN = {
  title: 'Idle cash',
  hook: '₹40,000 sat idle',
  scenes: [
    {
      sceneNumber: 1,
      durationSec: 2.4,
      onScreenCaption: '₹40,000 idle',
      voiceoverLine: 'forty thousand idle',
      visualAssetId: 'asset-1',
      visualSourceType: 'licensed_stock',
    },
    {
      sceneNumber: 2,
      durationSec: 2.4,
      onScreenCaption: 'move it',
      voiceoverLine: 'move it now',
      visualAssetId: 'asset-2',
      visualSourceType: 'text_card',
    },
  ],
  karaokeStyle: 'quiet_11pm',
  licensedMusicAssetId: 'music-1',
  audioVoiceName: 'voice-a',
  audioVoicePath: 'gemini_tts',
};

describe('batch18a render plan fingerprint', () => {
  it('deterministic for same plan, changes on any content edit', () => {
    const a = renderPlanFingerprint({ run: PLAN_RUN, width: 1080, height: 1920 });
    const b = renderPlanFingerprint({ run: structuredClone(PLAN_RUN), width: 1080, height: 1920 });
    assert.equal(a, b);
    assert.match(a, /^rpf-[0-9a-f]{32}$/);
    const edited = structuredClone(PLAN_RUN);
    edited.scenes[0].onScreenCaption = '₹50,000 idle';
    assert.notEqual(renderPlanFingerprint({ run: edited }), a);
    const retimed = structuredClone(PLAN_RUN);
    retimed.scenes[1].durationSec = 3.1;
    assert.notEqual(renderPlanFingerprint({ run: retimed }), a);
    assert.notEqual(
      renderPlanFingerprint({ run: PLAN_RUN, width: 1080, height: 1080 }),
      a,
      'frame size is part of the plan',
    );
    assert.notEqual(
      renderPlanFingerprint({ run: PLAN_RUN, includeMusic: false }),
      a,
      'music inclusion is part of the plan',
    );
  });

  it('probe parses the stamp from format tags case-insensitively', () => {
    const raw = JSON.stringify({
      streams: [
        { codec_type: 'video', codec_name: 'h264', width: 1080, height: 1920 },
        { codec_type: 'audio', codec_name: 'aac' },
      ],
      format: {
        duration: '12.00',
        tags: { PROOFCUT_PLAN_FINGERPRINT: 'rpf-abc123', proofcut_run_id: 'run-1' },
      },
    });
    const probe = parseRenderProbeJson(raw);
    assert.equal(probe.stampedPlanFingerprint, 'rpf-abc123');
    const unstamped = parseRenderProbeJson(
      JSON.stringify({ streams: [], format: { duration: '1' } }),
    );
    assert.equal(unstamped.stampedPlanFingerprint, null);
  });

  it('stamp verdict: match verifies, mismatch/missing fails, no expectation reports only', () => {
    // Batch 87: expected/stamped fingerprints must be well-formed
    // (rpf-<hex>); 'rpf-x' style placeholders no longer verify.
    const fpA = `rpf-${'a'.repeat(32)}`;
    const fpB = `rpf-${'b'.repeat(32)}`;
    assert.deepEqual(planStampVerdict(fpA, undefined), { verified: null, note: null });
    assert.equal(planStampVerdict(fpA, fpA).verified, true);
    const mismatch = planStampVerdict(fpA, fpB);
    assert.equal(mismatch.verified, false);
    assert.match(mismatch.note!, /MISMATCH/);
    const missing = planStampVerdict(null, fpB);
    assert.equal(missing.verified, false);
    assert.match(missing.note!, /MISSING/);
  });
});

describe('batch18a manifest plan + loudness sealing', () => {
  const entries: RegistryEntry[] = [];
  const qa = [
    { id: 'dimensions', label: 'Frame size', status: 'pass' as const, measuredValue: '1080x1920' },
    { id: 'size', label: 'File size', status: 'pass' as const, measuredValue: '100 bytes' },
  ];

  it('finalize seals plan fingerprint + measured loudness under manifest fingerprint', () => {
    const pending = buildExportManifest({
      mode: 'personal',
      entries,
      referencedAssetIds: [],
      qaChecks: [],
    });
    const sealed = finalizeExportManifest(pending, {
      outputFilename: 'run-1-1080x1920.mp4',
      outputSha256: 'a'.repeat(64),
      qaChecks: qa,
      planFingerprint: 'rpf-abc123',
      measuredLoudness: {
        measuredLufs: -14.8,
        measuredTruePeakDb: -1.6,
        source: 'export_measured',
      },
    });
    assert.equal(sealed.planFingerprint, 'rpf-abc123');
    assert.equal(sealed.measuredLoudness?.measuredLufs, -14.8);
    assert.equal(verifyManifestFingerprint(sealed), true);
    const tampered = { ...sealed, planFingerprint: 'rpf-other' };
    assert.equal(verifyManifestFingerprint(tampered), false);
  });

  it('pre-batch-18 manifests without plan/loudness still verify', () => {
    const pending = buildExportManifest({
      mode: 'personal',
      entries,
      referencedAssetIds: [],
      qaChecks: [],
    });
    const sealed = finalizeExportManifest(pending, {
      outputFilename: 'run-1.mp4',
      outputSha256: 'a'.repeat(64),
      qaChecks: qa,
    });
    assert.equal(sealed.planFingerprint, undefined);
    assert.equal(verifyManifestFingerprint(sealed), true);
  });

  it('gate detects stale plan and swapped/unstamped file', () => {
    const pending = buildExportManifest({
      mode: 'agency',
      entries,
      referencedAssetIds: [],
      qaChecks: [],
    });
    const sealed = finalizeExportManifest(pending, {
      outputFilename: 'run-1.mp4',
      outputSha256: 'a'.repeat(64),
      qaChecks: qa,
      planFingerprint: 'rpf-current',
      measuredLoudness: { measuredLufs: -15, measuredTruePeakDb: -2, source: 'export_measured' },
    });
    const ok = manifestGate(sealed, entries, {
      fileSha256: 'a'.repeat(64),
      allowNoAssets: true,
      expectedPlanFingerprint: 'rpf-current',
      stampedPlanFingerprint: 'rpf-current',
    });
    assert.equal(ok.ok, true, ok.blockedReasons.join(' '));
    const stale = manifestGate(sealed, entries, {
      fileSha256: 'a'.repeat(64),
      allowNoAssets: true,
      expectedPlanFingerprint: 'rpf-edited',
      stampedPlanFingerprint: 'rpf-current',
    });
    assert.equal(stale.ok, false);
    assert.ok(stale.blockedReasons.some((r) => /different plan/.test(r)));
    const swapped = manifestGate(sealed, entries, {
      fileSha256: 'a'.repeat(64),
      allowNoAssets: true,
      expectedPlanFingerprint: 'rpf-current',
      stampedPlanFingerprint: 'rpf-someone-else',
    });
    assert.equal(swapped.ok, false);
    assert.ok(swapped.blockedReasons.some((r) => /metadata plan fingerprint does not match/.test(r)));
    const unstamped = manifestGate(sealed, entries, {
      fileSha256: 'a'.repeat(64),
      allowNoAssets: true,
      expectedPlanFingerprint: 'rpf-current',
      stampedPlanFingerprint: null,
    });
    assert.equal(unstamped.ok, false);
    assert.ok(unstamped.blockedReasons.some((r) => /no plan fingerprint stamp/.test(r)));
  });
});
