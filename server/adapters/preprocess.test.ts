import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildAutoEditorArgs,
  buildPySceneDetectArgs,
  discoverExternalTool,
  getPreprocessStatus,
  parsePySceneDetectCsv,
  planAutoEditorCut,
  planSceneDetection,
  planSilenceCut,
} from './preprocess';

const ENABLED = { PROOFCUT_ADAPTER_PREPROCESS: '1' };

describe('preprocess discovery (mock filesystem)', () => {
  it('finds a binary on PATH and reports missing honestly otherwise', () => {
    const found = discoverExternalTool('pyscenedetect', {
      env: { PATH: '/opt/venv/bin:/usr/bin' },
      platform: 'linux',
      exists: (candidate) => candidate === '/opt/venv/bin/scenedetect',
    });
    assert.equal(found.status, 'available');
    assert.equal(found.binaryPath, '/opt/venv/bin/scenedetect');

    const missing = discoverExternalTool('auto-editor', {
      env: { PATH: '/usr/bin' },
      platform: 'linux',
      exists: () => false,
    });
    assert.equal(missing.status, 'missing');
    assert.match(missing.detail, /auto-editor not found on PATH/);
    assert.match(missing.detail, /pip install auto-editor/);
  });

  it('env override wins, and a dangling override reads missing', () => {
    const ok = discoverExternalTool('pyscenedetect', {
      env: { PATH: '', PROOFCUT_SCENEDETECT_BIN: 'C:\\venv\\scenedetect.exe' },
      platform: 'win32',
      exists: () => true,
    });
    assert.equal(ok.binaryPath, 'C:\\venv\\scenedetect.exe');
    const dangling = discoverExternalTool('pyscenedetect', {
      env: { PATH: '/usr/bin', PROOFCUT_SCENEDETECT_BIN: '/nope/scenedetect' },
      platform: 'linux',
      exists: () => false,
    });
    assert.equal(dangling.status, 'missing');
    assert.match(dangling.detail, /does not exist/);
  });

  it('windows PATH search tries .exe suffixes', () => {
    const found = discoverExternalTool('auto-editor', {
      env: { PATH: 'C:\\venv\\Scripts' },
      platform: 'win32',
      exists: (candidate) => candidate.endsWith('auto-editor.exe'),
    });
    assert.equal(found.status, 'available');
  });

  it('status is disabled when flag off, missing when no tools, available with one', () => {
    assert.equal(getPreprocessStatus({}, { exists: () => true }).status, 'disabled');
    const none = getPreprocessStatus(
      { ...ENABLED, PATH: '/usr/bin' },
      { platform: 'linux', exists: () => false },
    );
    assert.equal(none.status, 'missing');
    const one = getPreprocessStatus(
      { ...ENABLED, PATH: '/usr/bin' },
      { platform: 'linux', exists: (candidate) => candidate.endsWith('scenedetect') },
    );
    assert.equal(one.status, 'available');
    assert.match(one.detail, /pyscenedetect: available; auto-editor: missing/);
  });
});

describe('preprocess invocation specs', () => {
  it('builds PySceneDetect and Auto-Editor argument arrays', () => {
    assert.deepEqual(buildPySceneDetectArgs({ inputPath: 'talk.mp4' }), [
      '-i', 'talk.mp4', 'detect-content', '--threshold', '27',
      '--min-scene-len', '0.6s', 'list-scenes',
    ]);
    assert.deepEqual(
      buildAutoEditorArgs({ inputPath: 'talk.mp4', outputPath: 'talk-cut.mp4' }),
      ['talk.mp4', '--edit', 'audio:threshold=0.04', '--margin', '0.2s', '-o', 'talk-cut.mp4'],
    );
    assert.throws(
      () => buildAutoEditorArgs({ inputPath: 'a.mp4', outputPath: 'a.mp4' }),
      /never overwritten/,
    );
    assert.throws(() => buildPySceneDetectArgs({ inputPath: '-x.mp4' }), /inputPath/);
  });

  it('plans are flag-gated, then missing-gated, then ready with a spec', () => {
    assert.equal(planSceneDetection({ inputPath: 'a.mp4' }, { env: {} }).status, 'disabled');
    const missing = planAutoEditorCut(
      { inputPath: 'a.mp4', outputPath: 'b.mp4' },
      { env: { ...ENABLED, PATH: '/usr/bin' }, platform: 'linux', exists: () => false },
    );
    assert.equal(missing.status, 'missing');
    const ready = planSceneDetection(
      { inputPath: 'a.mp4' },
      {
        env: { ...ENABLED, PATH: '/opt/venv/bin' },
        platform: 'linux',
        exists: () => true,
      },
    );
    assert.equal(ready.status, 'ready');
    if (ready.status === 'ready') {
      assert.equal(ready.spec.binary, '/opt/venv/bin/scenedetect');
      assert.equal(ready.spec.tool, 'pyscenedetect');
    }
  });
});

describe('preprocess result parsing and planning', () => {
  it('parses PySceneDetect list-scenes CSV by header name', () => {
    const csv = [
      'Scene Number,Start Frame,Start Timecode,Start Time (seconds),End Frame,End Timecode,End Time (seconds),Length (frames),Length (timecode),Length (seconds)',
      '1,1,00:00:00.000,0.000,90,00:00:03.000,3.000,90,00:00:03.000,3.000',
      '2,91,00:00:03.033,3.033,210,00:00:07.000,7.000,120,00:00:03.967,3.967',
    ].join('\n');
    assert.deepEqual(parsePySceneDetectCsv(csv), [
      { index: 1, startSec: 0, endSec: 3, durationSec: 3 },
      { index: 2, startSec: 3.033, endSec: 7, durationSec: 3.967 },
    ]);
    // Real 0.7.4 output starts with a Timecode List preamble line.
    assert.deepEqual(parsePySceneDetectCsv(`Timecode List:,00:00:03.000\n${csv}`), [
      { index: 1, startSec: 0, endSec: 3, durationSec: 3 },
      { index: 2, startSec: 3.033, endSec: 7, durationSec: 3.967 },
    ]);
    assert.deepEqual(parsePySceneDetectCsv('unexpected,header\n1,2'), []);
    assert.deepEqual(parsePySceneDetectCsv(''), []);
  });

  it('silence-cut plan shows before/after duration with margin padding', () => {
    const plan = planSilenceCut(
      [{ startSec: 2, endSec: 5, durationSec: 3 }],
      10,
      0.2,
    );
    assert.equal(plan.originalSec, 10);
    assert.deepEqual(plan.keptSegments, [
      { startSec: 0, endSec: 2.2, durationSec: 2.2 },
      { startSec: 4.8, endSec: 10, durationSec: 5.2 },
    ]);
    assert.equal(plan.outputSec, 7.4);
    assert.equal(plan.removedSec, 2.6);
    // Silence shorter than twice the margin cuts nothing.
    const untouched = planSilenceCut([{ startSec: 2, endSec: 2.3, durationSec: 0.3 }], 10, 0.2);
    assert.equal(untouched.removedSec, 0);
  });
});
