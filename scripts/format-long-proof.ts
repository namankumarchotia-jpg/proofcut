/**
 * Dry proof: full-reel 45s chunked format + caption-band split
 * through renderRunToServerMp4 (synthetic only, zero quota).
 * Outputs MP4 + frames + proof-report.json under
 * ~/workspace/proofcut-format-long-proof-2026-12-15/.
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { renderRunToServerMp4 } from '../server/serverRender';

const outDir = path.join(os.homedir(), 'workspace',
  'proofcut-format-long-proof-2026-12-15');
fs.mkdirSync(outDir, { recursive: true });
const creatorId = 'synthetic-fmtlong-proof';
const dataDir = path.resolve(process.cwd(), 'data', 'creators', creatorId);
const scene = (n: number) => ({
  sceneNumber: n, durationSec: 3, visualSourceType: 'text_card',
  visualDescription: 'synthetic', onScreenCaption: `synthetic caption ${n}`,
  voiceoverLine: 'Synthetic voice line for caption band check.',
  soundCue: 'none', safeZoneNote: 'center', transitionIn: 'crossfade',
  captionAnimation: 'word_stagger',
});
const workspace = { id: creatorId, materials: [] } as never;
const cases: Array<{ name: string; scenes: number; formatSeam: never;
  framesAt: string[] }> = [
  { name: 'relight_full_reel_45s_chunked', scenes: 15,
    framesAt: ['1.0', '22.4', '22.6', '44.0'],
    formatSeam: { approved: true, userOverrideFormat: 'relight_pass',
      placement: { mode: 'full_reel' },
      formatPlan: { style: 'golden_hour', disclosed: true,
        comparePlainGrade: true } } as never },
  { name: 'sorted_bars_caption_band_split', scenes: 2,
    framesAt: ['2.0', '5.0'],
    formatSeam: { approved: true, userOverrideFormat: 'sorted_bar_reveal',
      placement: { mode: 'full_reel' },
      formatPlan: {
        chartTitle: 'Synthetic ranking',
        rows: [{ label: 'Alpha', value: 2 }, { label: 'Beta', value: 5 },
          { label: 'Gamma', value: 3 }],
        sourceLabel: 'Synthetic fixture', sourceDate: '2026-12-15',
      } } as never },
];
const report: unknown[] = [];
for (const c of cases) {
  const run = { id: `fmtlong-${c.name}`, title: 'synthetic',
    scenes: Array.from({ length: c.scenes }, (_v, i) => scene(i + 1)) } as never;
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
  report.push({
    case: c.name, applied: rendered.formatSeam?.applied,
    format: rendered.formatSeam?.format,
    placementMode: rendered.formatSeam?.placementMode,
    startSec: rendered.formatSeam?.startSec,
    endSec: rendered.formatSeam?.endSec,
    durationSec: rendered.formatSeam?.durationSec,
    chunks: rendered.formatSeam?.chunks,
    captionBandMode: rendered.formatSeam?.captionBandMode,
    captionReserve: { topY: 880, bottomY: 1280 },
    totalDurationSec: rendered.totalDurationSec,
    fingerprint: rendered.formatSeam?.fingerprint,
    probe, frames, sizeBytes: rendered.sizeBytes,
    disclosures: rendered.formatSeam?.disclosures,
  });
  console.log(c.name, rendered.formatSeam?.durationSec,
    'chunks', rendered.formatSeam?.chunks.length,
    rendered.formatSeam?.captionBandMode,
    `${probe.streams[0].width}x${probe.streams[0].height}`,
    probe.format.duration);
}
fs.writeFileSync(path.join(outDir, 'proof-report.json'),
  JSON.stringify(report, null, 2));
fs.rmSync(dataDir, { recursive: true, force: true });
console.log('proof written', outDir);
