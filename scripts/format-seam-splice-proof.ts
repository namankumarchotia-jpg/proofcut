/**
 * Dry end-to-end proof: every format seam spliced through
 * renderRunToServerMp4 (synthetic/owned media only, zero quota).
 * Outputs MP4 + frames + proof-report.json under
 * ~/workspace/proofcut-format-splice-proof-2026-12-15/.
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { renderRunToServerMp4 } from '../server/serverRender';

const outDir = path.join(os.homedir(), 'workspace',
  'proofcut-format-splice-proof-2026-12-15');
fs.mkdirSync(outDir, { recursive: true });
const creatorId = `synthetic-fmtsplice-proof`;
const dataDir = path.resolve(process.cwd(), 'data', 'creators', creatorId);
const imgDir = path.join(dataDir, 'images');
fs.mkdirSync(imgDir, { recursive: true });
const colors = ['334455', '553344', '445533', '555533', '335555', '553355'];
const materials = colors.map((c, i) => {
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi',
    '-i', `gradients=s=540x960:c0=0x${c}:c1=0x111111:nb_colors=2`,
    '-frames:v', '1', path.join(imgDir, `asset${i}.png`)]);
  return { id: `asset${i}`, mediaUrl: `/api/creators/${creatorId}/images/asset${i}.png` };
});
const scene = (n: number) => ({
  sceneNumber: n, durationSec: 2, visualSourceType: 'text_card',
  visualDescription: 'synthetic', onScreenCaption: `synthetic caption ${n}`,
  voiceoverLine: 'Synthetic voice line.', soundCue: 'none',
  safeZoneNote: 'center', transitionIn: 'crossfade',
  captionAnimation: 'word_stagger',
});
const workspace = { id: creatorId, materials } as never;

const cases: Array<{ name: string; formatSeam: never }> = [
  { name: 'pip_zoom_photo', formatSeam: { approved: true,
    userOverrideFormat: 'pip_zoom_photo',
    assetIds: ['asset0', 'asset1', 'asset2', 'asset3'],
    formatPlan: { photosBuyerOwned: true, flashSec: 0.5,
      licenceNote: 'synthetic buyer photos' } } as never },
  { name: 'diegetic_wall_text', formatSeam: { approved: true,
    niche: 'brand storefront', goal: 'wall title card',
    formatPlan: { titleText: 'Morning Market', flatSurface: true,
      negativeSpaceReserved: true } } as never },
  { name: 'depth_transition', formatSeam: { approved: true,
    userOverrideFormat: 'depth_transition',
    formatPlan: { durationSec: 0.6, strength: 0.5, depthAvailable: true } } as never },
  { name: 'manga_panel', formatSeam: { approved: true,
    niche: 'anime manga', goal: 'comic panel reveal',
    assetIds: ['asset0', 'asset1', 'asset2', 'asset3'],
    formatPlan: { artBuyerOwned: true, beatSec: 0.5,
      licenceNote: 'synthetic buyer art' } } as never },
  { name: 'relight_pass', formatSeam: { approved: true,
    niche: 'film cinematic', goal: 'relight mood',
    formatPlan: { style: 'golden_hour', disclosed: true,
      comparePlainGrade: true } } as never },
  { name: 'sorted_bar_reveal', formatSeam: { approved: true,
    niche: 'finance data', goal: 'rank compare benchmark',
    formatPlan: { rows: [{ label: 'Alpha', value: 2 },
      { label: 'Beta', value: 5 }, { label: 'Gamma', value: 3 }],
      benchmarkLabel: 'Beta', sourceLabel: 'Synthetic fixture',
      sourceDate: '2026-12-15' } } as never },
];

const report: unknown[] = [];
for (const c of cases) {
  const run = { id: `fmtsplice-${c.name}`, title: 'synthetic',
    scenes: [scene(1), scene(2)] } as never;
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
  for (const [label, at] of [['a', '0.6'], ['b', '1.8']] as const) {
    const frame = path.join(outDir, `${c.name}-${label}.jpg`);
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-ss', at, '-i', dest,
      '-frames:v', '1', '-q:v', '3', frame]);
    frames.push(path.basename(frame));
  }
  report.push({
    format: c.name, applied: rendered.formatSeam?.applied,
    selectionSource: rendered.formatSeam?.selectionSource,
    durationSec: rendered.formatSeam?.durationSec,
    inputCount: rendered.formatSeam?.inputCount,
    fingerprint: rendered.formatSeam?.fingerprint,
    planFingerprint: rendered.planFingerprint,
    probe, frames, sizeBytes: rendered.sizeBytes,
    disclosures: rendered.formatSeam?.disclosures,
  });
  console.log(c.name, rendered.formatSeam?.applied,
    `${probe.streams[0].width}x${probe.streams[0].height}`,
    probe.format.duration);
}
fs.writeFileSync(path.join(outDir, 'proof-report.json'),
  JSON.stringify(report, null, 2));
fs.rmSync(dataDir, { recursive: true, force: true });
console.log('proof written', outDir);
