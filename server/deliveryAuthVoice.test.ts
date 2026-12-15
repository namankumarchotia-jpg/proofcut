// deliveryAuth voice recompute — deliveryGate must pass the voice
// disclosure recomputed from the run record (correctRunDisclosure)
// to manifestUnlockGate as currentVoiceDisclosure. Before this,
// agency delivery blocked every sealed human_recorded/none claim
// as unverified and never checked a sealed synthetic claim against
// the run. In-memory only; nothing approves/posts/publishes.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { deliveryGate } from './deliveryAuth';
import { buildExportManifest, finalizeExportManifest } from './exportManifest';
import { correctRunDisclosure } from '../src/lib/humanVoice';

const QA = [
  { id: 'dimensions', label: 'Frame size', status: 'pass' as const, measuredValue: '1080x1920' },
  { id: 'size', label: 'File size', status: 'pass' as const, measuredValue: '100 bytes' },
];
const SHA = 'a'.repeat(64);

const HUMAN = { audioVoicePath: 'human_take', audioWavBase64: 'AAAA' };
const TTS = { audioVoicePath: 'gemini_tts', audioWavBase64: 'AAAA', audioVoiceName: 'Aria' };
const TEXT_LED = { audioVoicePath: 'text_led' };
const NO_VOICE_EVIDENCE = {};

/** Seal a manifest exactly as server.ts does at export time. */
function sealedManifest(mode: 'agency' | 'personal', sealFrom: object | null) {
  const disclosure = sealFrom ? correctRunDisclosure(sealFrom as never) : null;
  return finalizeExportManifest(
    buildExportManifest({
      mode, entries: [], qaChecks: QA,
      ...(disclosure
        ? {
          voiceDisclosure: {
            ...disclosure.voiceDisclosure,
            disclosureText: disclosure.aiDisclosure.disclosureText,
          },
        }
        : {}),
    }),
    { outputFilename: 'out.mp4', outputSha256: SHA, qaChecks: QA },
  );
}

function runWith(manifest: unknown, voiceFields: object, id = 'run1') {
  return {
    id,
    approvalStatus: 'approved_ready_to_post',
    approvedAt: new Date().toISOString(),
    approvedContentFingerprint: 'b'.repeat(32),
    ...voiceFields,
    lastExport: { manifest },
  };
}

const wsWith = (runs: unknown[]) => ({
  agencyClipDrafts: [], uploadReels: [], agencyClients: [],
  materials: [], reelRuns: runs,
}) as never;

const gate = (runs: unknown[]) =>
  deliveryGate(wsWith(runs), 'out.mp4', new Date(), { fileSha256: SHA });

describe('deliveryAuth voice recompute (manifestUnlockGate currentVoiceDisclosure)', () => {
  test('agency human seal + human-take run passes the voice check', () => {
    const v = gate([runWith(sealedManifest('agency', HUMAN), HUMAN)]);
    expect(v).toMatchObject({ ok: true, agencyLinked: true, cacheControl: 'no-store' });
  });

  test('agency human seal + TTS run blocks as sealed/recomputed mismatch', () => {
    const v = gate([runWith(sealedManifest('agency', HUMAN), TTS)]);
    expect(v.ok).toBe(false);
    expect(v.code).toBe('MANIFEST_GATE_BLOCKED');
    expect(v.error).toMatch(/does not match the disclosure recomputed from the run/);
  });

  test('agency synthetic seal + run with no voice evidence blocks unknown (fail closed)', () => {
    // No voice fields on the run recomputes unknown-blocked; the
    // synthetic seal no longer warn-passes unverified.
    const v = gate([runWith(sealedManifest('agency', TTS), NO_VOICE_EVIDENCE)]);
    expect(v.ok).toBe(false);
    expect(v.code).toBe('MANIFEST_GATE_BLOCKED');
    expect(v.error).toMatch(/Voice source is unverified/);
  });

  test('agency synthetic seal + matching TTS run passes', () => {
    const v = gate([runWith(sealedManifest('agency', TTS), TTS)]);
    expect(v.ok).toBe(true);
  });

  test('agency none seal + text-led run passes; + TTS run blocks mismatch', () => {
    expect(gate([runWith(sealedManifest('agency', TEXT_LED), TEXT_LED)]).ok).toBe(true);
    const v = gate([runWith(sealedManifest('agency', TEXT_LED), TTS)]);
    expect(v.ok).toBe(false);
    expect(v.error).toMatch(/does not match/);
  });

  test('personal synthetic seal + matching TTS run is ok', () => {
    const v = gate([runWith(sealedManifest('personal', TTS), TTS)]);
    expect(v.ok).toBe(true);
    expect(v.cacheControl).toBe('no-store');
  });

  test('personal human seal + TTS run warns via the gate, does not block', () => {
    const v = gate([runWith(sealedManifest('personal', HUMAN), TTS)]);
    expect(v.ok).toBe(true);
  });

  test('personal synthetic seal + unknown-voice run still blocks (both modes)', () => {
    const v = gate([runWith(sealedManifest('personal', TTS), NO_VOICE_EVIDENCE)]);
    expect(v.ok).toBe(false);
    expect(v.error).toMatch(/Voice source is unverified/);
  });

  test('agency manifest with no voice seal + known-voice run blocks until resealed', () => {
    const v = gate([runWith(sealedManifest('agency', null), HUMAN)]);
    expect(v.ok).toBe(false);
    expect(v.error).toMatch(/never sealed into the export manifest/);
  });

  test('getter-corrupt run fails closed generically, never throws or echoes', () => {
    const MARKER = 'getter-secret-marker-9876543210';
    const run: Record<string, unknown> = runWith(sealedManifest('agency', HUMAN), HUMAN);
    Object.defineProperty(run, 'audioVoicePath', {
      enumerable: true,
      get() { throw new Error(MARKER); },
    });
    let v: ReturnType<typeof gate> | undefined;
    expect(() => { v = gate([run]); }).not.toThrow();
    expect(v!.ok).toBe(false);
    expect(v!.code).toBe('MANIFEST_GATE_BLOCKED');
    expect(JSON.stringify(v)).not.toContain(MARKER);
    expect(v!.error).toMatch(/Voice source is unverified/);
  });

  test('orphan manifest (no carrying run) blocks agency human seal as unverified', () => {
    // Manifests are only reachable via a run's lastExport in current
    // storage, so an orphan can only arise if the record changes
    // between the manifest scan and the run scan. A flipping
    // outputFilename getter simulates that: found as out.mp4, then
    // no run carries it. No recompute is passed, so the gate must
    // refuse the human claim unverified rather than trust the seal.
    const manifest = sealedManifest('agency', HUMAN);
    const orphan: Record<string, unknown> = { ...manifest };
    // findExportManifests reads outputFilename twice (typeof +
    // normalize); every later read (carrying-run scan, gate) sees
    // the changed name, so no run carries the found manifest.
    let reads = 0;
    Object.defineProperty(orphan, 'outputFilename', {
      enumerable: true,
      get() { reads += 1; return reads <= 2 ? 'out.mp4' : 'other.mp4'; },
    });
    const v = gate([runWith(orphan, HUMAN)]);
    expect(v.ok).toBe(false);
    expect(v.code).toBe('MANIFEST_GATE_BLOCKED');
    expect(v.error).toMatch(/no disclosure recomputed from the run was supplied/);
  });

  test('identical duplicate manifests: agreeing voice runs pass, conflicting block', () => {
    const manifest = sealedManifest('agency', HUMAN);
    expect(gate([
      runWith(manifest, HUMAN, 'run1'),
      runWith(manifest, HUMAN, 'run2'),
    ]).ok).toBe(true);
    const v = gate([
      runWith(manifest, HUMAN, 'run1'),
      runWith(manifest, TTS, 'run2'),
    ]);
    expect(v.ok).toBe(false);
    expect(v.code).toBe('MANIFEST_GATE_BLOCKED');
    expect(v.error).toMatch(/Voice source is unverified/);
  });
});
