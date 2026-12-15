/**
 * Dry proof: chunk beat continuity + relight band feather +
 * manga/depth caption-band (synthetic only, zero quota).
 * Outputs MP4 + frames + proof-report.json under
 * ~/workspace/proofcut-format-continuity-proof-2026-12-15/.
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { renderRunToServerMp4 } from '../server/serverRender';

const outDir = path.join(os.homedir(), 'workspace',
  'proofcut-format-continuity-proof-2026-12-15');
fs.mkdirSync(outDir, { recursive: true });
const creatorId = 'synthetic-fmtcont-proof';
const dataDir = path.resolve(process.cwd(), 'data', 'creators', creatorId);
const imgDir = path.join(dataDir, 'images');
fs.mkdirSync(imgDir, { recursive: true });
// Solid distinct colours so continuity is pixel-checkable.
const colors = ['CC2222', '22CC22', '2222CC', 'CCCC22'];
const materials = colors.map((c, i) => {
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi',
    '-i', `color=c=0x${c}:s=540x960`, '-frames:v', '1',
    path.join(imgDir, `asset${i}.png`)]);
  return { id: `asset${i}`,
    mediaUrl: `/api/creators/${creatorId}/images/asset${i}.png` };
});
const scene = (n: number) => ({
  sceneNumber: n, durationSec: 2, visualSourceType: 'text_card',
  visualDescription: 'synthetic', onScreenCaption: `synthetic caption ${n}`,
  voiceoverLine: 'Synthetic voice line for caption check.',
  soundCue: 'none', safeZoneNote: 'center', transitionIn: 'crossfade',
  captionAnimation: 'word_stagger',
});
const workspace = { id: creatorId, materials } as never;

const cases: Array<{ name: string; scenes: number; formatSeam: never;
  framesAt: string[] }> = [
  // 32s = 2 chunks of 16s. Flashes (2s cap) end at 8s globally:
  // frame 16.1 must show NO PiP window (sequence finished), not
  // a restarted photo 0 (red) in chunk 2.
  { name: 'pip_chunk_continuity_32s', scenes: 16,
    framesAt: ['7.9', '16.1', '21.0'],
    formatSeam: { approved: true, userOverrideFormat: 'pip_zoom_photo',
      assetIds: ['asset0', 'asset1', 'asset2', 'asset3'],
      placement: { mode: 'full_reel' },
      formatPlan: { photosBuyerOwned: true, flashSec: 2,
        licenceNote: 'synthetic buyer photos' } } as never },
  // Reveals 0/2/4/6 all before boundary: frame 16.1 must show
  // all 4 panels (restart would show only panel 0). Full-frame
  // disclosed; spoken caption burns on top in the band.
  { name: 'manga_chunk_continuity_32s', scenes: 16,
    framesAt: ['4.0', '15.9', '16.1'],
    formatSeam: { approved: true, userOverrideFormat: 'manga_panel',
      assetIds: ['asset0', 'asset1', 'asset2', 'asset3'],
      placement: { mode: 'full_reel' },
      formatPlan: { artBuyerOwned: true, beatSec: 2,
        licenceNote: 'synthetic buyer art' } } as never },
  // Global step 32/4=8s: bars reveal 0/8/16 across boundary.
  { name: 'bars_chunk_continuity_32s', scenes: 16,
    framesAt: ['15.9', '16.1', '31.0'],
    formatSeam: { approved: true, userOverrideFormat: 'sorted_bar_reveal',
      placement: { mode: 'full_reel' },
      formatPlan: { durationSec: 32, chartTitle: 'Synthetic ranking',
        rows: [{ label: 'Alpha', value: 2 }, { label: 'Beta', value: 5 },
          { label: 'Gamma', value: 3 }],
        sourceLabel: 'Synthetic fixture', sourceDate: '2026-12-15' } } as never },
  { name: 'relight_band_feather', scenes: 3,
    framesAt: ['3.0'],
    formatSeam: { approved: true, userOverrideFormat: 'relight_pass',
      placement: { mode: 'full_reel' },
      formatPlan: { style: 'golden_hour', disclosed: true,
        comparePlainGrade: true } } as never },
  { name: 'manga_split_reserve_variant', scenes: 3,
    framesAt: ['3.0'],
    formatSeam: { approved: true, userOverrideFormat: 'manga_panel',
      assetIds: ['asset0', 'asset1', 'asset2', 'asset3'],
      placement: { mode: 'full_reel' },
      formatPlan: { artBuyerOwned: true, beatSec: 0.5,
        captionBandMode: 'split_reserve',
        licenceNote: 'synthetic buyer art' } } as never },
  { name: 'depth_caption_on_top', scenes: 2,
    framesAt: ['1.0'],
    formatSeam: { approved: true, userOverrideFormat: 'depth_transition',
      formatPlan: { durationSec: 0.6, strength: 0.5,
        depthAvailable: true } } as never },
];
const report: unknown[] = [];
const only = process.env.PROOF_CASE;
for (const c of cases.filter((x) => !only || x.name === only)) {
  const run = { id: `fmtcont-${c.name}`, title: 'synthetic',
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
    const frame = path.join(outDir, `${c.name}-${at}s.png`);
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-ss', at, '-i', dest,
      '-frames:v', '1', frame]);
    frames.push(path.basename(frame));
  }
  report.push({
    case: c.name, applied: rendered.formatSeam?.applied,
    format: rendered.formatSeam?.format,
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
if (!only) {
  fs.writeFileSync(path.join(outDir, 'proof-report.json'),
    JSON.stringify(report, null, 2));
}
fs.rmSync(dataDir, { recursive: true, force: true });
console.log('proof written', outDir);
