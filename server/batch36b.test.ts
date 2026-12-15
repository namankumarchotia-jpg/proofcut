// Batch 36 child B — exportManifest owner fixes at source
// (batch35 BATCH35_OWNER_FIXES item 2). Local only, dry: no render,
// no publish, licence text carried verbatim and never cleared.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildExportManifest, finalizeExportManifest, manifestGate,
  renderPlanFingerprint, verifyManifestFingerprint,
} from './exportManifest';
import { resolveVoiceDisclosure } from '../src/lib/humanVoice';
import type { RegistryEntry } from '../src/lib/assetRegistry';

const NOW = new Date('2026-12-14T12:00:00Z');
const SHA = 'a'.repeat(64);
const QA = [
  { id: 'dimensions', label: 'Frame size', status: 'pass' as const, measuredValue: '1080x1920' },
  { id: 'size', label: 'File size', status: 'pass' as const, measuredValue: '100 bytes' },
];
const entry = (o: Partial<RegistryEntry> = {}): RegistryEntry => ({
  id: 'a1', title: 'Clip', origin: 'stock', source: 'pexels',
  licence: 'CC0', commercialAllowed: true, creditName: undefined,
  identityHash: 'h1', flags: [], ...o,
});
const humanVoice = () => ({
  ...resolveVoiceDisclosure({ audioVoicePath: 'human_take', hasAudio: true }),
  disclosureText: 'Voice disclosure: human-recorded voice. No synthetic voice used.',
});
const sealedAgency = (o: Parameters<typeof buildExportManifest>[0] = {
  mode: 'agency', entries: [entry()], qaChecks: QA, now: NOW,
}) => finalizeExportManifest(buildExportManifest(o), {
  outputFilename: 'out.mp4', outputSha256: SHA, qaChecks: QA, now: NOW,
  planFingerprint: `rpf-${'b'.repeat(32)}`,
});

describe('batch36b empty manifest gate', () => {
  it('empty assets + empty qaChecks agency gate is not ok', () => {
    const empty = buildExportManifest({
      mode: 'agency', entries: [], referencedAssetIds: [], qaChecks: [], now: NOW,
    });
    const gate = manifestGate(empty, []);
    assert.equal(gate.ok, false);
    assert.match(gate.blockedReasons.join(' '), /zero assets/);
    assert.match(gate.blockedReasons.join(' '), /no QA checks/);
  });

  it('personal empty warns but does not block; explicit allowances pass agency', () => {
    const personal = buildExportManifest({
      mode: 'personal', entries: [], referencedAssetIds: [], qaChecks: [], now: NOW,
    });
    const pv = manifestGate(personal, []);
    assert.equal(pv.ok, true);
    assert.match(pv.warnings.join(' '), /zero assets/);
    assert.match(pv.warnings.join(' '), /no QA checks/);

    // Pre-render pending check: allowPending waives unmeasured QA
    // only; asset-free still needs its own explicit attestation.
    const pending = buildExportManifest({
      mode: 'agency', entries: [], referencedAssetIds: [], qaChecks: [], now: NOW,
    });
    assert.equal(manifestGate(pending, [], { allowPending: true }).ok, false);
    const okPending = manifestGate(pending, [], { allowPending: true, allowNoAssets: true });
    assert.equal(okPending.ok, true, okPending.blockedReasons.join(' '));
    assert.match(okPending.warnings.join(' '), /asset-free/);
    assert.match(okPending.warnings.join(' '), /not yet measured/);
  });

  it('sealed agency with assets but empty QA blocks (allowPending cannot waive sealed QA)', () => {
    const pending = buildExportManifest({ mode: 'agency', entries: [entry()], qaChecks: QA, now: NOW });
    // Forge a sealed manifest with empty QA under a valid fingerprint.
    const forged = { ...pending, qaChecks: [], outputFilename: 'out.mp4', outputSha256: SHA };
    const resealed = buildExportManifest({ mode: 'agency', entries: [entry()], qaChecks: [], now: NOW });
    const sealedEmptyQa = { ...resealed, outputFilename: 'out.mp4', outputSha256: SHA, fingerprint: '' };
    // Fingerprint covers qa + output, so use finalize-shaped forgery:
    // gate must block on empty QA even before fingerprint trust.
    for (const m of [forged, sealedEmptyQa]) {
      const gate = manifestGate(m as never, [entry()], { fileSha256: SHA, allowPending: true });
      assert.equal(gate.ok, false);
      assert.match(gate.blockedReasons.join(' '), /no QA checks/);
    }
  });

  it('legit sealed agency manifest passes with file hash supplied', () => {
    const gate = manifestGate(sealedAgency(), [entry()], { fileSha256: SHA });
    assert.equal(gate.ok, true, gate.blockedReasons.join(' '));
  });
});

describe('batch36b duplicate registry ids / licence launder', () => {
  it('duplicate ids seal first licence verbatim + conflict, never the CC0 launder', () => {
    const dup = [
      entry({ licence: 'unknown', commercialAllowed: false }),
      entry({ licence: 'CC0', commercialAllowed: true }),
    ];
    const m = buildExportManifest({
      mode: 'agency', entries: dup, referencedAssetIds: ['a1'], qaChecks: QA, now: NOW,
    });
    assert.equal(m.assets[0].licence, 'unknown');
    assert.equal(m.assets[0].commercialAllowed, false);
    assert.ok(m.assets[0].flags.includes('asset_identity_conflict'));
    assert.equal(manifestGate(m, dup).ok, false);
    // Even if the registry is later deduped to the CC0 entry, the
    // sealed conflict keeps agency blocked.
    assert.equal(manifestGate(m, [entry()]).ok, false);
  });

  it('duplicate current ids fail agency even when sealed asset looks clean', () => {
    const m = buildExportManifest({ mode: 'agency', entries: [entry()], qaChecks: QA, now: NOW });
    const gate = manifestGate(m, [entry(), entry({ licence: 'unknown', commercialAllowed: false })]);
    assert.equal(gate.ok, false);
    assert.match(gate.blockedReasons.join(' '), /Duplicate registry id/);
    const personal = buildExportManifest({ mode: 'personal', entries: [entry()], qaChecks: QA, now: NOW });
    const pv = manifestGate(personal, [entry(), entry()]);
    assert.equal(pv.ok, true);
    assert.match(pv.warnings.join(' '), /Duplicate registry id/);
  });
});

describe('batch36b identity drift beyond identityHash', () => {
  it('same-hash licence swap to CC BY-NC blocks agency, licence verbatim in reason', () => {
    const m = sealedAgency();
    const swapped = entry({ licence: 'CC BY-NC', commercialAllowed: false }); // same identityHash h1
    const gate = manifestGate(m, [swapped], { fileSha256: SHA });
    assert.equal(gate.ok, false);
    assert.match(gate.blockedReasons.join(' '), /licence/);
    assert.match(gate.blockedReasons.join(' '), /CC BY-NC/);
    assert.match(gate.blockedReasons.join(' '), /never cleared/);
  });

  it('commercial flag, credit and flags drift each block agency', () => {
    const m = buildExportManifest({
      mode: 'agency', entries: [entry({ creditName: 'Jane' })], qaChecks: QA, now: NOW,
    });
    for (const drifted of [
      entry({ creditName: 'Jane', commercialAllowed: false }),
      entry({ creditName: 'Someone Else' }),
      entry({ creditName: undefined }),
      entry({ creditName: 'Jane', flags: ['asset_identity_conflict'] }),
      entry({ creditName: 'Jane', source: 'other-source' }),
    ]) {
      assert.equal(manifestGate(m, [drifted]).ok, false, JSON.stringify(drifted));
    }
    assert.equal(manifestGate(m, [entry({ creditName: 'Jane' })]).ok, true);
  });
});

describe('batch36b finalize rejects traversal / non-hash / corrupt seals', () => {
  const pending = () => buildExportManifest({ mode: 'agency', entries: [entry()], qaChecks: QA, now: NOW });
  it('path traversal and non-bare filenames throw', () => {
    for (const outputFilename of ['../../etc/passwd', 'a/b.mp4', 'a\\b.mp4', '/tmp/out.mp4', '..', 'out.mp4 ', '']) {
      assert.throws(
        () => finalizeExportManifest(pending(), { outputFilename, outputSha256: SHA, qaChecks: QA }),
        /bare filename/, outputFilename,
      );
    }
  });
  it('non-hash sha throws; uppercase hex is non-canonical and throws', () => {
    for (const outputSha256 of ['not-a-hash', 'abc', '', 'A'.repeat(64), 'g'.repeat(64)]) {
      assert.throws(
        () => finalizeExportManifest(pending(), { outputFilename: 'out.mp4', outputSha256, qaChecks: QA }),
        /SHA-256/, outputSha256,
      );
    }
  });
  it('empty QA, NaN loudness and tampered pending manifest throw', () => {
    assert.throws(
      () => finalizeExportManifest(pending(), { outputFilename: 'out.mp4', outputSha256: SHA, qaChecks: [] }),
      /qaChecks is empty/,
    );
    assert.throws(
      () => finalizeExportManifest(pending(), {
        outputFilename: 'out.mp4', outputSha256: SHA, qaChecks: QA,
        measuredLoudness: { measuredLufs: NaN, measuredTruePeakDb: -1, source: 'export_measured' },
      }),
      /loudness/,
    );
    const tampered = { ...pending(), assets: [] };
    assert.throws(
      () => finalizeExportManifest(tampered, { outputFilename: 'out.mp4', outputSha256: SHA, qaChecks: QA }),
      /fingerprint does not verify/,
    );
  });
});

describe('batch36b gate requires fileSha256 when sealed', () => {
  it('omitted or non-hash fileSha256 blocks agency; mismatch blocks; match passes', () => {
    const m = sealedAgency();
    assert.equal(manifestGate(m, [entry()]).ok, false);
    assert.match(manifestGate(m, [entry()]).blockedReasons.join(' '), /cannot be skipped/);
    assert.equal(manifestGate(m, [entry()], { fileSha256: 'tampered' }).ok, false);
    assert.equal(manifestGate(m, [entry()], { fileSha256: 'c'.repeat(64) }).ok, false);
    assert.equal(manifestGate(m, [entry()], { fileSha256: SHA }).ok, true);
  });
  it('personal sealed without file hash warns, never silently skips', () => {
    const m = finalizeExportManifest(
      buildExportManifest({ mode: 'personal', entries: [entry()], qaChecks: QA, now: NOW }),
      { outputFilename: 'out.mp4', outputSha256: SHA, qaChecks: QA, now: NOW },
    );
    const gate = manifestGate(m, [entry()]);
    assert.equal(gate.ok, true);
    assert.match(gate.warnings.join(' '), /cannot be skipped/);
  });
  it('forged sealed traversal filename blocks agency at the gate', () => {
    const m = { ...sealedAgency(), outputFilename: '../../etc/passwd' };
    const gate = manifestGate(m, [entry()], { fileSha256: SHA });
    assert.equal(gate.ok, false);
    assert.match(gate.blockedReasons.join(' '), /path traversal/);
  });
});

describe('batch36b NaN loudness / contradictory audit', () => {
  it('build rejects pass-with-blockedReasons audit', () => {
    assert.throws(() => buildExportManifest({
      mode: 'agency', entries: [entry()], qaChecks: QA, now: NOW,
      batch29Audit: { verdict: 'pass', blockedReasons: ['licence blocked'], warnings: [], disclosure: 'audit' },
    }), /contradictory audit/);
    assert.throws(() => buildExportManifest({
      mode: 'agency', entries: [entry()], qaChecks: QA, now: NOW,
      batch29Audit: { verdict: 'warn', blockedReasons: ['x'], warnings: [], disclosure: 'audit' },
    }), /contradictory audit/);
  });
  it('gate fails sealed NaN loudness and pass-with-blockedReasons (forged seals)', () => {
    const base = sealedAgency();
    const nanLoud = {
      ...base,
      measuredLoudness: { measuredLufs: NaN, measuredTruePeakDb: -1, source: 'export_measured' as const },
    };
    const g1 = manifestGate(nanLoud, [entry()], { fileSha256: SHA });
    assert.equal(g1.ok, false);
    assert.match(g1.blockedReasons.join(' '), /loudness/);
    const badAudit = {
      ...base,
      batch29Audit: { verdict: 'pass' as const, blockedReasons: ['blocked thing'], warnings: [], disclosure: 'audit' },
    };
    const g2 = manifestGate(badAudit, [entry()], { fileSha256: SHA });
    assert.equal(g2.ok, false);
    assert.match(g2.blockedReasons.join(' '), /contradictory seal/);
    // Personal warns disclosed instead of blocking.
    const personal = { ...nanLoud, mode: 'personal' as const };
    const pv = manifestGate(personal, [entry()], { fileSha256: SHA });
    assert.match(pv.warnings.join(' '), /loudness/);
  });
  it('honest unmeasured loudness and warn audit seal and pass agency', () => {
    const m = finalizeExportManifest(
      buildExportManifest({
        mode: 'agency', entries: [entry()], qaChecks: QA, now: NOW,
        batch29Audit: { verdict: 'warn', blockedReasons: [], warnings: ['beat unmeasured'], disclosure: 'audit disclosed' },
      }),
      {
        outputFilename: 'out.mp4', outputSha256: SHA, qaChecks: QA, now: NOW,
        measuredLoudness: { measuredLufs: null, measuredTruePeakDb: null, source: 'export_unmeasured' },
      },
    );
    const gate = manifestGate(m, [entry()], { fileSha256: SHA });
    assert.equal(gate.ok, true, gate.blockedReasons.join(' '));
    assert.match(gate.warnings.join(' '), /beat unmeasured/);
  });
});

describe('batch36b renderPlanFingerprint corrupt durations', () => {
  const run = (durationSec: unknown) => ({
    run: { scenes: [{ sceneNumber: 1, durationSec, onScreenCaption: 'x' }] },
  }) as never;
  it('NaN, Infinity, -Infinity and null durations hash differently', () => {
    const hashes = [NaN, Infinity, -Infinity, null, 2.4, undefined].map(
      (d) => renderPlanFingerprint(run(d)),
    );
    // undefined scene field canonicalises to null by design (missing
    // optional == null); the four corrupt/null values all differ.
    assert.equal(new Set(hashes.slice(0, 5)).size, 5, hashes.join(' '));
    assert.equal(hashes[5], hashes[3]);
    for (const h of hashes) assert.match(h, /^rpf-[0-9a-f]{32}$/);
  });
  it('nested corrupt values in rapidList/brand distinguish; circular throws', () => {
    const a = renderPlanFingerprint({ run: { scenes: [], rapidList: { gap: NaN } } });
    const b = renderPlanFingerprint({ run: { scenes: [], rapidList: { gap: null } } });
    const c = renderPlanFingerprint({ run: { scenes: [], rapidList: { gap: Infinity } } });
    assert.equal(new Set([a, b, c]).size, 3);
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    assert.throws(() => renderPlanFingerprint({ run: { scenes: [], rapidList: circular } }), /circular/);
  });
  it('normal plan fingerprint is deterministic and unchanged in shape', () => {
    const plan = { run: { title: 'T', scenes: [{ sceneNumber: 1, durationSec: 2.4, onScreenCaption: 'x' }] }, width: 1080, height: 1920 };
    assert.equal(renderPlanFingerprint(plan), renderPlanFingerprint(structuredClone(plan)));
  });
});

describe('batch36b forged human voiceDisclosure', () => {
  it('agency human claim without run-recomputed evidence blocks; with matching evidence passes', () => {
    const m = sealedAgency({
      mode: 'agency', entries: [entry()], qaChecks: QA, now: NOW, voiceDisclosure: humanVoice(),
    });
    const unverified = manifestGate(m, [entry()], { fileSha256: SHA });
    assert.equal(unverified.ok, false);
    assert.match(unverified.blockedReasons.join(' '), /unverified/);
    const verified = manifestGate(m, [entry()], {
      fileSha256: SHA,
      currentVoiceDisclosure: resolveVoiceDisclosure({ audioVoicePath: 'human_take', hasAudio: true }),
    });
    assert.equal(verified.ok, true, verified.blockedReasons.join(' '));
  });

  it('sealed human claim contradicted by run disclosure (actually TTS) blocks agency', () => {
    const m = sealedAgency({
      mode: 'agency', entries: [entry()], qaChecks: QA, now: NOW, voiceDisclosure: humanVoice(),
    });
    const gate = manifestGate(m, [entry()], {
      fileSha256: SHA,
      currentVoiceDisclosure: resolveVoiceDisclosure({ audioVoicePath: 'gemini_tts', hasAudio: true }),
    });
    assert.equal(gate.ok, false);
    assert.match(gate.blockedReasons.join(' '), /does not match/);
  });

  it('personal human claim warns unverified; synthetic claim warns in both modes but passes', () => {
    const personal = finalizeExportManifest(
      buildExportManifest({
        mode: 'personal', entries: [entry()], qaChecks: QA, now: NOW, voiceDisclosure: humanVoice(),
      }),
      { outputFilename: 'out.mp4', outputSha256: SHA, qaChecks: QA, now: NOW },
    );
    const pv = manifestGate(personal, [entry()], { fileSha256: SHA });
    assert.equal(pv.ok, true);
    assert.match(pv.warnings.join(' '), /unverified/);

    const tts = {
      ...resolveVoiceDisclosure({ audioVoicePath: 'gemini_tts', hasAudio: true, voiceName: 'Charon' }),
      disclosureText: 'AI Disclosure: Uses prebuilt synthetic voice (Charon, never cloned).',
    };
    const agencyTts = sealedAgency({
      mode: 'agency', entries: [entry()], qaChecks: QA, now: NOW, voiceDisclosure: tts,
    });
    const gate = manifestGate(agencyTts, [entry()], { fileSha256: SHA });
    assert.equal(gate.ok, true, gate.blockedReasons.join(' '));
    assert.match(gate.warnings.join(' '), /not independently verified/);
  });

  it('contradictory human+usesAiVoice seal is rejected at build and gate', () => {
    const forged = { ...humanVoice(), usesAiVoice: true };
    assert.throws(() => buildExportManifest({
      mode: 'agency', entries: [entry()], qaChecks: QA, now: NOW, voiceDisclosure: forged,
    }), /contradictory voice/);
    const m = { ...sealedAgency(), voiceDisclosure: forged };
    assert.equal(manifestGate(m, [entry()], { fileSha256: SHA }).ok, false);
  });

  it('verifyManifestFingerprint still verifies legit seals and rejects tamper', () => {
    const m = sealedAgency();
    assert.equal(verifyManifestFingerprint(m), true);
    assert.equal(verifyManifestFingerprint({ ...m, assets: [] }), false);
    assert.equal(verifyManifestFingerprint(null as never), false);
  });
});
