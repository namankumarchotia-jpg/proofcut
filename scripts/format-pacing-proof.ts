/**
 * Dry proof: caption-band UI modes (server side) + long-sequence
 * beat pacing at 45s (synthetic only, zero quota). Outputs MP4 +
 * frames + proof-report.json under
 * ~/workspace/proofcut-format-pacing-proof-2026-12-15/.
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { renderRunToServerMp4 } from '../server/serverRender';

const outDir = path.join(os.homedir(), 'workspace',
  'proofcut-format-pacing-proof-2026-12-15');
fs.mkdirSync(outDir, { recursive: true });
const creatorId = 'synthetic-fmtpacing-proof';
const dataDir = path.resolve(process.cwd(), 'data', 'creators', creatorId);
const imgDir = path.join(dataDir, 'images');
fs.mkdirSync(imgDir, { recursive: true });
const colors = ['CC2222', '22CC22', '2222CC', 'CCCC22'];
const materials = colors.map((c, i) => {
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi',
    '-i', `color=c=0x${c}:s=540x960`, '-frames:v', '1',
    path.join(imgDir, `asset${i}.png`)]);
  return { id: `asset${i}`,
    mediaUrl: `/api/creators/${creatorId}/images/asset${i}.png` };
});
const scene = (n: number, durationSec = 3) => ({
  sceneNumber: n, durationSec, visualSourceType: 'text_card',
  visualDescription: 'synthetic', onScreenCaption: `synthetic caption ${n}`,
  voiceoverLine: 'Synthetic voice line for caption check.',
  soundCue: 'none', safeZoneNote: 'center', transitionIn: 'crossfade',
  captionAnimation: 'word_stagger',
});
const workspace = { id: creatorId, materials } as never;

// 45s = 15 scenes x 3s, 2 chunks of 22.5s. Beats requested 0.5s
// distribute to 10.267s (pip/manga) / 9s steps (bars).
const cases: Array<{ name: string; scenes: number; sceneSec?: number; formatSeam: never;
  framesAt: string[] }> = [
  { name: 'pip_pacing_45s', scenes: 15,
    framesAt: ['5.0', '15.0', '26.0', '36.0', '44.0'],
    formatSeam: { approved: true, userOverrideFormat: 'pip_zoom_photo',
      assetIds: ['asset0', 'asset1', 'asset2', 'asset3'],
      placement: { mode: 'full_reel' },
      formatPlan: { photosBuyerOwned: true, flashSec: 0.5,
        licenceNote: 'synthetic buyer photos' } } as never },
  { name: 'manga_pacing_split_45s', scenes: 5, sceneSec: 9,
    framesAt: ['5.0', '15.0', '26.0', '36.0', '44.0'],
    formatSeam: { approved: true, userOverrideFormat: 'manga_panel',
      assetIds: ['asset0', 'asset1', 'asset2', 'asset3'],
      placement: { mode: 'full_reel' },
      formatPlan: { artBuyerOwned: true, beatSec: 0.5,
        captionBandMode: 'split_reserve',
        licenceNote: 'synthetic buyer art' } } as never },
  { name: 'bars_pacing_45s', scenes: 5, sceneSec: 9,
    framesAt: ['4.0', '13.0', '22.0', '31.0', '44.0'],
    formatSeam: { approved: true, userOverrideFormat: 'sorted_bar_reveal',
      placement: { mode: 'full_reel' },
      formatPlan: { durationSec: 45, chartTitle: 'Synthetic ranking',
        rows: [{ label: 'Alpha', value: 2 }, { label: 'Beta', value: 5 },
          { label: 'Gamma', value: 3 }, { label: 'Delta', value: 4 }],
        sourceLabel: 'Synthetic fixture', sourceDate: '2026-12-15' } } as never },
  { name: 'depth_split_reserve', scenes: 2,
    framesAt: ['1.0'],
    formatSeam: { approved: true, userOverrideFormat: 'depth_transition',
      formatPlan: { durationSec: 0.6, strength: 0.5,
        depthAvailable: true, captionBandMode: 'split_reserve' } } as never },
];
const report: unknown[] = [];
const only = process.env.PROOF_CASE;
for (const c of cases.filter((x) => !only || x.name === only)) {
  const run = { id: `fmtpacing-${c.name}`, title: 'synthetic',
    scenes: Array.from({ length: c.scenes }, (_v, i) => scene(i + 1, c.sceneSec ?? 3)) } as never;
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
    pacingPlan: rendered.formatSeam?.pacingPlan,
    totalDurationSec: rendered.totalDurationSec,
    fingerprint: rendered.formatSeam?.fingerprint,
    probe, frames, sizeBytes: rendered.sizeBytes,
    disclosures: rendered.formatSeam?.disclosures,
  });
  console.log(c.name, rendered.formatSeam?.durationSec,
    'chunks', rendered.formatSeam?.chunks.length,
    rendered.formatSeam?.captionBandMode,
    'beat', rendered.formatSeam?.pacingPlan?.effectiveBeatSec,
    `${probe.streams[0].width}x${probe.streams[0].height}`,
    probe.format.duration);
}
{
  // Merge per-case runs so heavy 45s cases can render one process
  // at a time (bounded memory) into one proof report.
  const reportPath = path.join(outDir, 'proof-report.json');
  let existing: Array<{ case: string }> = [];
  try { existing = JSON.parse(fs.readFileSync(reportPath, 'utf8')); } catch { /* fresh */ }
  const merged = [...existing.filter((r) =>
    !report.some((n) => (n as { case: string }).case === r.case)), ...report];
  const order = cases.map((c) => c.name);
  merged.sort((a, b) => order.indexOf((a as { case: string }).case)
    - order.indexOf((b as { case: string }).case));
  fs.writeFileSync(reportPath, JSON.stringify(merged, null, 2));
}
fs.rmSync(dataDir, { recursive: true, force: true });
console.log('proof written', outDir);
