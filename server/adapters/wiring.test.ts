import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  getAdapterStatuses,
  materialsToLicenceAssets,
  resolveFasterWhisperRunner,
  runExportQaWiring,
  runLicenceWiring,
  runRenderLogWiring,
  type CommandRunner,
} from './wiring';

const REGISTER = [
  'date,project,asset_type,asset_name,source,source_url,licence,licence_proof_url,commercial_use,client_use,ai_training_allowed,attribution_required,used_in,notes',
  '2026-12-31,proofcut,stock,Harbour Clip,Pexels,https://pexels.example/harbour,Pexels Licence,https://pexels.example/licence,yes,yes,no,no,reel-1,',
  '2026-12-31,EXAMPLE,stock,Example Clip,Example,https://example.com/clip,Example,https://example.com/proof,yes,yes,no,no,,template',
].join('\n');

describe('adapter wiring flags', () => {
  test('all flags off: every status disabled, nothing probed', () => {
    const statuses = getAdapterStatuses({});
    for (const status of Object.values(statuses)) {
      assert.equal(status.status, 'disabled');
    }
  });

  test('export QA flag off returns disabled without running commands', async () => {
    let ran = false;
    const runner: CommandRunner = async () => {
      ran = true;
      return { stdout: '', stderr: '' };
    };
    const result = await runExportQaWiring({ inputPath: '/tmp/x.mp4', env: {}, runner });
    assert.equal(result.status, 'disabled');
    assert.equal(ran, false);
  });
});

describe('licence wiring', () => {
  const env = { PROOFCUT_ADAPTER_LICENCE_GATE: '1' };

  test('agency blocks unknown asset, personal warns', () => {
    const assets = [{ assetName: 'Mystery Clip' }];
    assert.equal(
      runLicenceWiring({ assets, mode: 'agency', env, registerCsvText: REGISTER }).decision,
      'block',
    );
    assert.equal(
      runLicenceWiring({ assets, mode: 'personal', env, registerCsvText: REGISTER }).decision,
      'warn',
    );
  });

  test('EXAMPLE row never clears; real row with proof allows', () => {
    assert.equal(
      runLicenceWiring({
        assets: [{ assetName: 'Example Clip' }],
        mode: 'agency',
        env,
        registerCsvText: REGISTER,
      }).decision,
      'block',
    );
    assert.equal(
      runLicenceWiring({
        assets: [{ assetName: 'Harbour Clip', sourceUrl: 'https://pexels.example/harbour' }],
        mode: 'agency',
        env,
        registerCsvText: REGISTER,
      }).decision,
      'allow',
    );
  });

  test('missing register file blocks agency, warns personal', () => {
    const missingEnv = { ...env, PROOFCUT_LICENCE_REGISTER: '/tmp/no-such-register-xyz.csv' };
    const assets = [{ assetName: 'Harbour Clip' }];
    assert.equal(runLicenceWiring({ assets, mode: 'agency', env: missingEnv }).decision, 'block');
    assert.equal(runLicenceWiring({ assets, mode: 'personal', env: missingEnv }).decision, 'warn');
  });

  test('materials mapping uses referenced ids and source page url', () => {
    const assets = materialsToLicenceAssets(
      [
        { id: 'a', title: 'Harbour Clip', sourcePageUrl: 'https://pexels.example/harbour', kind: 'stock' },
        { id: 'b', title: 'Unused' },
      ],
      ['a'],
    );
    assert.deepEqual(assets, [
      { assetName: 'Harbour Clip', sourceUrl: 'https://pexels.example/harbour', assetType: 'stock' },
    ]);
  });
});

describe('render log wiring', () => {
  test('flag off writes nothing; flag on appends experiment row', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-wiring-'));
    const logPath = path.join(dir, 'experiment-log.csv');
    const off = runRenderLogWiring({ project: 'p' }, { PROOFCUT_EXPERIMENT_LOG: logPath });
    assert.equal(off.status, 'disabled');
    assert.equal(fs.existsSync(logPath), false);

    const on = runRenderLogWiring(
      { project: 'reel-1', format: 'vertical_9_16', qaPass: true, toolsUsed: ['ffmpeg-qa'] },
      { PROOFCUT_ADAPTER_RENDER_LOG: '1', PROOFCUT_EXPERIMENT_LOG: logPath },
    );
    assert.equal(on.status, 'appended');
    const text = fs.readFileSync(logPath, 'utf8');
    assert.match(text, /^date,project,platform,format,/);
    assert.match(text, /reel-1/);
    assert.match(text, /ffmpeg-qa/);
  });
});

describe('faster-whisper runner resolution', () => {
  test('no venv configured: undefined runner, clean skip', () => {
    assert.equal(resolveFasterWhisperRunner({}), undefined);
    assert.equal(
      resolveFasterWhisperRunner({ PROOFCUT_VIDEO_TOOLS_VENV: '/tmp/no-such-venv-xyz' }),
      undefined,
    );
  });

  test('venv python found: runner injects it', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-venv-'));
    fs.mkdirSync(path.join(dir, 'bin'));
    fs.writeFileSync(path.join(dir, 'bin', 'python'), '');
    let seenPython = '';
    const runner = resolveFasterWhisperRunner(
      { PROOFCUT_VIDEO_TOOLS_VENV: dir },
      async (python) => {
        seenPython = python;
        return { language: 'hi', segments: [{ text: 'namaste', words: [{ word: 'namaste', start: 0, end: 0.5 }] }] };
      },
    );
    assert.ok(runner);
    const raw = await runner({
      inputPath: '/tmp/a.wav',
      model: 'small',
      language: 'hi',
      task: 'transcribe',
      wordTimestamps: true,
      vadFilter: true,
    });
    assert.equal(seenPython, path.join(dir, 'bin', 'python'));
    assert.equal(raw.segments?.[0]?.words?.[0]?.word, 'namaste');
  });
});

describe('export QA wiring with fake runner', () => {
  test('preset re-encode then QA pass on probe', async () => {
    const calls: string[][] = [];
    const probeJson = JSON.stringify({
      format: { duration: '17.4', format_name: 'mov,mp4' },
      streams: [
        { codec_type: 'video', codec_name: 'h264', width: 1080, height: 1920, avg_frame_rate: '30/1' },
        { codec_type: 'audio', codec_name: 'aac', sample_rate: '48000', channels: 2 },
      ],
    });
    const runner: CommandRunner = async (binary, args) => {
      calls.push([binary, ...args]);
      if (binary === 'ffprobe') return { stdout: probeJson, stderr: '' };
      return { stdout: '', stderr: '' };
    };
    const result = await runExportQaWiring({
      inputPath: '/tmp/in.mp4',
      presetOutputPath: '/tmp/out.mp4',
      env: { PROOFCUT_ADAPTER_FFMPEG_QA: '1' },
      runner,
    });
    // Availability probe uses real ffmpeg on PATH; in CI without it
    // the honest answer is missing and no command runs.
    if (result.status === 'missing') {
      assert.equal(calls.length, 0);
      return;
    }
    assert.equal(result.status, 'pass');
    assert.equal(result.presetOutputPath, '/tmp/out.mp4');
    assert.ok(calls.some((c) => c.includes('libx264') && c.includes('+faststart')));
  });
});
