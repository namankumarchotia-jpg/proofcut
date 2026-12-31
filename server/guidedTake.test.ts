import assert from 'node:assert/strict';
import { describe, it, before } from 'node:test';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';

// CI runners may lack ffmpeg/ffprobe; tests that shell out to them
// skip there instead of failing. With ffmpeg present nothing skips.
const hasFfmpeg = (() => {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    execFileSync('ffprobe', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();
const ffmpegSkip = !hasFfmpeg && 'ffmpeg/ffprobe not available';

import { applyGuidedTakeToRun, refreshGuidedTakeStaleness, runScriptLines } from './guidedTake';
import { scriptHashForLines } from '../src/lib/humanVoice';
import { reelRunApprovalFingerprint } from '../src/lib/approvalIntegrity';
import type { CreatorWorkspace, ReelRun } from '../src/types/studio';

// Batch 8 guided flow: upload -> hash bind -> alignment persisted ->
// approval reset -> stale on script change. Synthetic speech-like
// bursts (sine + silent pauses, the guided-recording shape); the real
// human take proof is the scripted end-to-end run, not this fixture.
let takeBytes: Buffer;

before(() => {
  if (!hasFfmpeg) return;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-guided-fixture-'));
  const wav = path.join(dir, 'take.wav');
  // 2.4s tone, 0.6s silence, 2.4s tone, 0.6s silence, 2.4s tone.
  execFileSync('ffmpeg', [
    '-y', '-v', 'error',
    '-f', 'lavfi', '-i', 'sine=frequency=220:sample_rate=24000:duration=2.4',
    '-f', 'lavfi', '-i', 'anullsrc=r=24000:cl=mono:d=0.6',
    '-f', 'lavfi', '-i', 'sine=frequency=330:sample_rate=24000:duration=2.4',
    '-f', 'lavfi', '-i', 'anullsrc=r=24000:cl=mono:d=0.6',
    '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=24000:duration=2.4',
    '-filter_complex', '[0][1][2][3][4]concat=n=5:v=0:a=1,volume=0.5[out]',
    '-map', '[out]', '-ac', '1', '-ar', '24000', wav,
  ]);
  takeBytes = fs.readFileSync(wav);
});

const LINES = ['First line here.', 'Second line here.', 'Third line here.'];

function makeRun(over: Partial<ReelRun> = {}): ReelRun {
  return {
    id: 'run-guided-1',
    title: 'Guided test reel',
    hook: 'Hook',
    caption: 'Caption',
    hashtags: [],
    scenes: LINES.map((line, i) => ({
      sceneNumber: i + 1,
      durationSec: 3,
      visualSourceType: 'licensed_stock',
      visualDescription: 'scene',
      onScreenCaption: line,
      voiceoverLine: line,
      soundCue: 'Voice only',
      safeZoneNote: 'ok',
    })),
    audioWavBase64: 'AAAA',
    audioVoicePath: 'gemini_tts',
    audioVoiceName: 'Charon',
    audioTrackNote: 'Voice only',
    aiDisclosure: {
      usesAiVisuals: false,
      usesAiVoice: true,
      voiceCloned: false,
      disclosureText: 'AI Disclosure: Uses prebuilt synthetic voice (Charon, never cloned). Keep platform AI disclosure enabled when uploading.',
      platformFlags: ['Instagram: Enable "AI Info" label'],
    },
    approvalStatus: 'approved_ready_to_post',
    approvedAt: '2026-12-12T00:00:00.000Z',
    approvedContentFingerprint: 'old-fingerprint',
    serverRenderedWebmUrl: '/media/old.mp4',
    lastExport: { presetId: 'x' } as ReelRun['lastExport'],
    versions: [],
    ...over,
  } as ReelRun;
}

function makeWs(run: ReelRun): CreatorWorkspace {
  return {
    id: 'creator_workspace',
    materials: [],
    reelRuns: [run],
    auditLog: [],
  } as unknown as CreatorWorkspace;
}

describe('applyGuidedTakeToRun (batch 8)', () => {
  it('upload replaces voice, persists alignment, resets approval, fixes disclosure', { skip: ffmpegSkip }, () => {
    const run = makeRun();
    const ws = makeWs(run);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-guided-'));
    const fpBefore = reelRunApprovalFingerprint(run);
    const result = applyGuidedTakeToRun({
      workspace: ws,
      run,
      audioBytes: takeBytes,
      mimeType: 'audio/wav',
      filename: 'take.wav',
      scriptLines: LINES,
      scriptHash: scriptHashForLines(LINES),
      creatorDataDir: dir,
    });
    assert.equal(result.ok, true, result.ok ? '' : result.error);
    if (!result.ok) return;
    assert.equal(result.approvalReset, true);
    assert.equal(run.approvalStatus, 'pending_creator_approval');
    assert.equal(run.approvedAt, undefined);
    assert.equal(run.approvedContentFingerprint, undefined);
    assert.equal(run.audioVoicePath, 'human_take');
    assert.equal(run.aiDisclosure.usesAiVoice, false);
    assert.match(run.aiDisclosure.disclosureText, /human-recorded voice/);
    assert.equal(run.serverRenderedWebmUrl, undefined);
    assert.equal(run.lastExport, undefined);
    // Alignment persisted on the run + files stored.
    assert.equal(result.record.scriptHash, scriptHashForLines(LINES));
    assert.equal(result.record.status, 'current');
    assert.ok(result.record.alignment.segmentCount >= 3);
    assert.equal(result.record.alignment.scenes.length, 3);
    assert.ok(fs.existsSync(path.join(dir, result.record.storedPath)));
    assert.ok(fs.existsSync(path.join(dir, result.record.alignedWavPath)));
    assert.ok((run.audioWavBase64?.length ?? 0) > 1000);
    // Approval fingerprint changed: old approval cannot cover new voice.
    assert.notEqual(reelRunApprovalFingerprint(run as ReelRun), fpBefore);
    // Scene durations now come from alignment slots.
    const total = run.scenes.reduce((a, s) => a + s.durationSec, 0);
    assert.ok(Math.abs(total - result.record.alignment.alignedDurationSec) < 0.6, `${total} vs ${result.record.alignment.alignedDurationSec}`);
  });

  it('take recorded to a different script is refused (409), voice untouched', { skip: ffmpegSkip }, () => {
    const run = makeRun({ approvalStatus: 'pending_creator_approval' });
    const ws = makeWs(run);
    const result = applyGuidedTakeToRun({
      workspace: ws,
      run,
      audioBytes: takeBytes,
      mimeType: 'audio/wav',
      scriptLines: ['A different script entirely.'],
      creatorDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-guided-')),
    });
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.status, 409);
    assert.equal(result.code, 'TAKE_SCRIPT_STALE');
    assert.equal(run.audioVoicePath, 'gemini_tts');
  });

  it('posted run refuses a new take; blocked run stays blocked', { skip: ffmpegSkip }, () => {
    const posted = makeRun({ approvalStatus: 'posted_manually' });
    const r1 = applyGuidedTakeToRun({
      workspace: makeWs(posted), run: posted, audioBytes: takeBytes, mimeType: 'audio/wav',
      creatorDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-guided-')),
    });
    assert.equal(r1.ok, false);

    const blocked = makeRun({ approvalStatus: 'blocked_failed_critique' });
    const r2 = applyGuidedTakeToRun({
      workspace: makeWs(blocked), run: blocked, audioBytes: takeBytes, mimeType: 'audio/wav',
      scriptLines: LINES,
      creatorDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-guided-')),
    });
    assert.equal(r2.ok, true, r2.ok ? '' : r2.error);
    assert.equal(blocked.approvalStatus, 'blocked_failed_critique');
    if (r2.ok) assert.equal(r2.approvalReset, false);
  });

  it('script edit after recording marks the take stale', { skip: ffmpegSkip }, () => {
    const run = makeRun({ approvalStatus: 'pending_creator_approval' });
    const result = applyGuidedTakeToRun({
      workspace: makeWs(run), run, audioBytes: takeBytes, mimeType: 'audio/wav',
      scriptLines: LINES,
      creatorDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-guided-')),
    });
    assert.equal(result.ok, true);
    assert.equal(refreshGuidedTakeStaleness(run)?.status, 'current');
    run.scenes[1].voiceoverLine = 'Second line rewritten.';
    assert.equal(refreshGuidedTakeStaleness(run)?.status, 'stale');
  });

  it('rejects empty, oversized and unknown-format uploads', () => {
    const run = makeRun();
    const base = { workspace: makeWs(run), run, creatorDataDir: os.tmpdir() };
    assert.equal(applyGuidedTakeToRun({ ...base, audioBytes: Buffer.alloc(0), mimeType: 'audio/wav' }).ok, false);
    assert.equal(
      applyGuidedTakeToRun({ ...base, audioBytes: Buffer.alloc(11 * 1024 * 1024), mimeType: 'audio/wav' }).ok,
      false
    );
    assert.equal(
      applyGuidedTakeToRun({ ...base, audioBytes: takeBytes, mimeType: 'application/pdf', filename: 'x.pdf' }).ok,
      false
    );
  });
});

describe('batch42 guidedTake owner fixes', () => {
  it('traversal id refused before any write; posted lock case/padding-insensitive', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-guided42-'));
    const creatorDir = path.join(dir, 'creator');
    const run = makeRun({ id: '../escape-run' });
    const r = applyGuidedTakeToRun({
      workspace: makeWs(run), run, audioBytes: takeBytes,
      mimeType: 'audio/wav', filename: 'take.wav', creatorDataDir: creatorDir,
    });
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.code, 'TAKE_ID_UNSAFE');
    assert.equal(fs.existsSync(creatorDir), false);
    const posted = makeRun({
      approvalStatus: ' Posted_Manually ' as ReelRun['approvalStatus'],
    });
    const r2 = applyGuidedTakeToRun({
      workspace: makeWs(posted), run: posted, audioBytes: takeBytes,
      mimeType: 'audio/wav', creatorDataDir: creatorDir,
    });
    assert.equal(r2.ok, false);
    if (!r2.ok) assert.equal(r2.code, 'RUN_POSTED');
  });

  it('mime/ext must agree and bytes must magic-sniff; alignment failure discards garbage', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-guided42-'));
    const run = makeRun({ approvalStatus: 'pending_creator_approval' });
    const base = {
      workspace: makeWs(run), run, scriptLines: LINES, creatorDataDir: dir,
    };
    assert.equal(applyGuidedTakeToRun({
      ...base, audioBytes: takeBytes, mimeType: 'video/mp4', filename: 'take.wav',
    }).ok, false);
    assert.equal(applyGuidedTakeToRun({
      ...base, audioBytes: takeBytes, mimeType: 'audio/wav', filename: 'take.exe',
    }).ok, false);
    assert.equal(applyGuidedTakeToRun({
      ...base, audioBytes: Buffer.from('garbage garbage garbage'),
      mimeType: 'audio/wav', filename: 'take.wav',
    }).ok, false);
    assert.equal(fs.existsSync(path.join(dir, 'voice-takes')), false);
    // Magic-ok but undecodable WAV: alignment fails, bytes discarded.
    const fakeWav = Buffer.alloc(64);
    fakeWav.write('RIFF', 0); fakeWav.write('WAVE', 8);
    const r = applyGuidedTakeToRun({
      ...base, audioBytes: fakeWav, mimeType: 'audio/wav', filename: 'take.wav',
    });
    assert.equal(r.ok, false);
    const takeDir = path.join(dir, 'voice-takes', run.id);
    assert.ok(!fs.existsSync(takeDir) || fs.readdirSync(takeDir).length === 0);
    assert.equal(run.audioVoicePath, 'gemini_tts');
  });

  it('null scenes degrade instead of throwing', () => {
    assert.deepEqual(
      runScriptLines({ scenes: [null, { voiceoverLine: 'Hi.' }] } as never),
      ['Hi.']);
    assert.equal(refreshGuidedTakeStaleness(null as never), null);
  });
});
