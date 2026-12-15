/**
 * Dry proof: caption-safe sorted bars + per-scene/full-reel format
 * placement through renderRunToServerMp4 (synthetic only, zero
 * quota). Outputs MP4 + frames + proof-report.json under
 * ~/workspace/proofcut-format-placement-proof-2026-12-15/.
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { renderRunToServerMp4 } from '../server/serverRender';

const outDir = path.join(os.homedir(), 'workspace',
  'proofcut-format-placement-proof-2026-12-15');
fs.mkdirSync(outDir, { recursive: true });
const creatorId = 'synthetic-fmtplace-proof';
const dataDir = path.resolve(process.cwd(), 'data', 'creators', creatorId);

const scene = (n: number) => ({
  sceneNumber: n, durationSec: 2, visualSourceType: 'text_card',
  visualDescription: 'synthetic',
  onScreenCaption: `synthetic caption ${n}`,
  voiceoverLine: 'Synthetic voice line for caption collision check.',
  soundCue: 'none', safeZoneNote: 'center', transitionIn: 'crossfade',
  captionAnimation: 'word_stagger',
});
const workspace = { id: creatorId, materials: [] } as never;

const cases: Array<{ name: string; formatSeam: never; framesAt: string[] }> = [
  { name: 'sorted_bars_caption_safe', framesAt: ['1.2', '2.2'],
    formatSeam: { approved: true, niche: 'finance data',
      goal: 'rank compare benchmark',
      formatPlan: {
        chartTitle: 'Synthetic ranking',
        rows: [{ label: 'Alpha', value: 2 }, { label: 'Beta', value: 5 },
          { label: 'Gamma', value: 3 }, { label: 'Delta', value: 4 },
          { label: 'Epsilon', value: 1 }],
        benchmarkLabel: 'Beta', sourceLabel: 'Synthetic fixture',
        sourceDate: '2026-12-15' } } as never },
  { name: 'wall_title_scene2', framesAt: ['1.0', '3.0', '5.0'],
    formatSeam: { approved: true,
      userOverrideFormat: 'diegetic_wall_text',
      placement: { mode: 'scene', sceneIndex: 1 },
      formatPlan: { titleText: 'Morning Market' } } as never },
  { name: 'relight_full_reel', framesAt: ['1.0', '5.0'],
    formatSeam: { approved: true, userOverrideFormat: 'relight_pass',
      placement: { mode: 'full_reel' },
      formatPlan: { style: 'golden_hour', disclosed: true,
        comparePlainGrade: true } } as never },
  { name: 'sorted_bars_range_scenes2_3', framesAt: ['1.0', '4.0'],
    formatSeam: { approved: true,
      userOverrideFormat: 'sorted_bar_reveal',
      placement: { mode: 'range', startSceneIndex: 1, endSceneIndex: 2 },
      formatPlan: {
        rows: [{ label: 'Alpha', value: 2 }, { label: 'Beta', value: 5 },
          { label: 'Gamma', value: 3 }],
        sourceLabel: 'Synthetic fixture', sourceDate: '2026-12-15' } } as never },
];

const report: unknown[] = [];
for (const c of cases) {
  const run = { id: `fmtplace-${c.name}`, title: 'synthetic',
    scenes: [scene(1), scene(2), scene(3)] } as never;
  const rendered = await renderRunToServerMp4({
    workspace, run, formatSeam: c.formatSeam,
  });
  const src = path.join(dataDir, 'videos', rendered.filename);
  const dest = path.join(outDir, `${c.name}.mp4`);
  fs.copyFileSync(src, dest);
  const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'error',
    '-select_streams', 'v:0', '-show_entries',
    'stream=codec_name,width,height:format=duration',
    '-of', 'json', dest], { encoding: 'utf8' }));
  const frames: string[] = [];
  for (const at of c.framesAt) {
    const frame = path.join(outDir, `${c.name}-${at}s.jpg`);
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-ss', at, '-i', dest,
      '-frames:v', '1', '-q:v', '3', frame]);
    frames.push(path.basename(frame));
  }
  const assYs = [...(rendered.formatSeam?.assDocument ?? '')
    .matchAll(/\\pos\(\d+,(\d+)\)/g)].map((m) => Number(m[1]));
  report.push({
    case: c.name, applied: rendered.formatSeam?.applied,
    format: rendered.formatSeam?.format,
    placementMode: rendered.formatSeam?.placementMode,
    startSec: rendered.formatSeam?.startSec,
    endSec: rendered.formatSeam?.endSec,
    totalDurationSec: rendered.totalDurationSec,
    formatAssLabelYs: assYs,
    captionReserve: { topY: 880, bottomY: 1280 },
    fingerprint: rendered.formatSeam?.fingerprint,
    probe, frames, sizeBytes: rendered.sizeBytes,
    disclosures: rendered.formatSeam?.disclosures,
  });
  console.log(c.name, rendered.formatSeam?.placementMode,
    `${rendered.formatSeam?.startSec}-${rendered.formatSeam?.endSec}s`,
    `${probe.streams[0].width}x${probe.streams[0].height}`,
    probe.format.duration, 'labelYs', assYs.join(','));
}
fs.writeFileSync(path.join(outDir, 'proof-report.json'),
  JSON.stringify(report, null, 2));
fs.rmSync(dataDir, { recursive: true, force: true });
console.log('proof written', outDir);
