import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildExportManifest, manifestGate, verifyManifestFingerprint } from './exportManifest';
import { resolveVoiceDisclosure } from '../src/lib/humanVoice';
import type { RegistryEntry } from '../src/lib/assetRegistry';

// Batch 8: voice-source disclosure sealed into agency + personal
// export manifests. Human take must never ship labelled synthetic;
// unknown voice fails closed for agency, warns for personal.
//
// Batch 36 note: the previous version of this file asserted that an
// agency manifest with zero assets + zero QA checks passed the gate
// (and that a sealed human claim passed unverified). Those were the
// batch35 owner-fix-2 defects, so the fixtures below carry a real
// asset + QA checks and agency human claims supply the disclosure
// recomputed from the run (currentVoiceDisclosure).
describe('export manifest voice disclosure (batch 8)', () => {
  const entries: RegistryEntry[] = [{
    id: 'a1', title: 'Clip', origin: 'stock', source: 'pexels',
    licence: 'CC0', commercialAllowed: true, identityHash: 'h1', flags: [],
  }];
  const qaChecks = [
    { id: 'dimensions', label: 'Frame size', status: 'pass' as const, measuredValue: '1080x1920' },
    { id: 'size', label: 'File size', status: 'pass' as const, measuredValue: '100 bytes' },
  ];
  const voice = (path: string | undefined, text: string) => ({
    ...resolveVoiceDisclosure({ audioVoicePath: path, hasAudio: true, voiceName: 'Charon' }),
    disclosureText: text,
  });

  it('human take: sealed as human-recorded in both modes, gate passes with run evidence', () => {
    for (const mode of ['agency', 'personal'] as const) {
      const m = buildExportManifest({
        mode,
        entries,
        qaChecks,
        voiceDisclosure: voice('human_take', 'Voice disclosure: human-recorded voice. No synthetic voice used.'),
      });
      assert.equal(m.voiceDisclosure?.kind, 'human_recorded', mode);
      assert.equal(m.voiceDisclosure?.usesAiVoice, false, mode);
      assert.equal(verifyManifestFingerprint(m), true, mode);
      const gate = manifestGate(m, entries, {
        currentVoiceDisclosure: resolveVoiceDisclosure({ audioVoicePath: 'human_take', hasAudio: true }),
      });
      assert.equal(gate.ok, true, `${mode}: ${gate.blockedReasons.join(' ')}`);
    }
    // Without run-recomputed evidence the agency human claim is
    // unverified and blocks; personal warns (batch 36).
    const agency = buildExportManifest({
      mode: 'agency', entries, qaChecks,
      voiceDisclosure: voice('human_take', 'Voice disclosure: human-recorded voice.'),
    });
    assert.equal(manifestGate(agency, entries).ok, false);
    const personal = buildExportManifest({
      mode: 'personal', entries, qaChecks,
      voiceDisclosure: voice('human_take', 'Voice disclosure: human-recorded voice.'),
    });
    const pv = manifestGate(personal, entries);
    assert.equal(pv.ok, true);
    assert.match(pv.warnings.join(' '), /unverified/);
  });

  it('TTS: sealed as synthetic-disclosed in both modes', () => {
    for (const mode of ['agency', 'personal'] as const) {
      const m = buildExportManifest({
        mode,
        entries,
        qaChecks,
        voiceDisclosure: voice('gemini_tts', 'AI Disclosure: Uses prebuilt synthetic voice (Charon, never cloned).'),
      });
      assert.equal(m.voiceDisclosure?.kind, 'synthetic_tts', mode);
      assert.equal(m.voiceDisclosure?.usesAiVoice, true, mode);
      assert.equal(manifestGate(m, entries).ok, true, mode);
    }
  });

  it('unknown voice: agency AND personal block (batch 35 — gate itself refuses, never claims human)', () => {
    const agency = buildExportManifest({
      mode: 'agency', entries, qaChecks,
      voiceDisclosure: voice(undefined, 'Voiceover of unverified source.'),
    });
    const agencyGate = manifestGate(agency, entries);
    assert.equal(agencyGate.ok, false);
    assert.match(agencyGate.blockedReasons.join(' '), /unverified/);

    const personal = buildExportManifest({
      mode: 'personal', entries, qaChecks,
      voiceDisclosure: voice(undefined, 'Voiceover of unverified source.'),
    });
    const personalGate = manifestGate(personal, entries);
    assert.equal(personalGate.ok, false, 'personal mode no longer warns-and-ships a blocked voice');
    assert.match(personalGate.blockedReasons.join(' '), /unverified/);
  });

  it('tampering with sealed voice disclosure breaks the fingerprint', () => {
    const m = buildExportManifest({
      mode: 'agency', entries, qaChecks,
      voiceDisclosure: voice('gemini_tts', 'AI Disclosure: Uses prebuilt synthetic voice.'),
    });
    const tampered = {
      ...m,
      voiceDisclosure: { ...m.voiceDisclosure!, kind: 'human_recorded' as const, usesAiVoice: false },
    };
    assert.equal(verifyManifestFingerprint(tampered), false);
    assert.equal(manifestGate(tampered, entries).ok, false);
  });

  it('pre-batch-8 manifest without voiceDisclosure still verifies', () => {
    const m = buildExportManifest({ mode: 'personal', entries: [], qaChecks: [] });
    assert.equal(m.voiceDisclosure, undefined);
    assert.equal(verifyManifestFingerprint(m), true);
  });
});
