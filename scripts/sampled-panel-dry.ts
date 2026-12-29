/**
 * Authored vs sampled dry panel + rendered-frame night/geometry
 * measurement (batch 23C). Keyless, local, no network, no quota,
 * nothing published; approval gate untouched.
 * Usage: npx tsx scripts/sampled-panel-dry.ts [--allow-spec-asserted]
 *
 * Sampling: run records from data/creators/<workspace>/workspace.json
 * are offered to the 8 authored panel cell specs. Run records do not
 * store niche/format/topic, so a spec match is caller-asserted and
 * unverified against the record — therefore sampled fixtures are
 * SCORED only with --allow-spec-asserted (the caller asserting each
 * run belongs to its cell); without it they are listed unscored.
 * Rejections/empty cells are always reported: today every stored run
 * predates buyerDetail persistence (batch 20B), so the sampled panel
 * is empty and says so — that census is the finding, not a failure
 * of this script.
 *
 * Frames: the newest locally rendered MP4 (data/creators/*\/videos/)
 * is measured dry — one midpoint frame per scene of its run record,
 * extracted with ffmpeg, downscaled to a 108x192 luminance grid,
 * fed to the night luminance audit + pixel geometry check. Own
 * rendered output, measurement only. No render/ffmpeg = unmeasured,
 * disclosed, never a pass.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AVERAGE_PANEL_CELLS } from '../src/lib/averagePanel';
import {
  auditNightFromFrames,
  auditPixelGeometry,
  pixelGridFromRgbBytes,
  type SceneFrameInput,
} from '../src/lib/framePixelSampling';
import {
  formatAuthoredVsSampledReport,
  runAuthoredVsSampledPanel,
} from '../src/lib/sampledPanelScoring';
import { samplePanelFixtures } from '../src/lib/panelFixtureSampler';
import type { ReelRun } from '../src/types/studio';

const allowSpecAsserted = process.argv.includes('--allow-spec-asserted');
const creatorsDir = join(process.cwd(), 'data', 'creators');

interface Workspace {
  id: string;
  niche?: string;
  reelRuns?: ReelRun[];
}

const workspaces: Array<{ dir: string; workspace: Workspace }> = [];
if (existsSync(creatorsDir)) {
  for (const dir of readdirSync(creatorsDir)) {
    const file = join(creatorsDir, dir, 'workspace.json');
    if (!existsSync(file)) continue;
    try {
      workspaces.push({ dir, workspace: JSON.parse(readFileSync(file, 'utf8')) });
    } catch (error) {
      console.error(`workspace ${dir}: unreadable (${String(error)}) — skipped, disclosed`);
    }
  }
}
const runs = workspaces.flatMap((w) => w.workspace.reelRuns ?? []);
const specs = AVERAGE_PANEL_CELLS.map((cell) => ({
  cellId: cell.id,
  niche: cell.niche,
  format: cell.format,
  topic: cell.topic,
}));

console.log(
  `Run records offered: ${runs.length} from ${workspaces.length} workspace(s) ` +
    `(${workspaces.map((w) => `${w.dir}: ${(w.workspace.reelRuns ?? []).length}`).join(', ')})`
);
if (allowSpecAsserted) {
  console.log(
    'Caller asserted spec matches (--allow-spec-asserted): sampled fixtures scored below.'
  );
  console.log(formatAuthoredVsSampledReport(runAuthoredVsSampledPanel(runs, specs)));
} else {
  const sampling = samplePanelFixtures(runs, specs);
  console.log(
    'Spec matches are caller-asserted and unverified (run records store no niche/format/topic); ' +
      'without --allow-spec-asserted sampled fixtures are listed UNSCORED.'
  );
  console.log(sampling.disclosure);
  for (const fixture of sampling.fixtures) {
    console.log(`  unscored sampled ${fixture.cellId}: ${fixture.provenance.disclosure}`);
  }
  const reasonCounts = new Map<string, number>();
  for (const rejection of sampling.rejections) {
    for (const signal of rejection.missingSignals) {
      const key = signal.split(' (')[0];
      reasonCounts.set(key, (reasonCounts.get(key) ?? 0) + 1);
    }
  }
  console.log(`Rejection missing-signal census (sampling attempt x signal; ${runs.length} runs x ${specs.length} specs):`);
  for (const [signal, count] of [...reasonCounts.entries()].sort((a, b) => b[1] - a[1])) {
    console.log(`  ${signal}: ${count}`);
  }
  console.log('');
  // Zero sampled fixtures: scoring the empty set cannot misassign a
  // run, so the full report (with the real rejection census) is safe.
  // If fixtures ever sample without the flag, they stay unscored above
  // and the formatted report is built from no runs instead.
  console.log(
    formatAuthoredVsSampledReport(
      runAuthoredVsSampledPanel(sampling.fixtures.length ? [] : runs, specs)
    )
  );
}

/* ---------------- rendered-frame night + pixel geometry ---------------- */

const GRID_W = 108;
const GRID_H = 192;

function extractFrameGrid(videoPath: string, atSec: number, provenance: string) {
  const bytes = execFileSync(
    'ffmpeg',
    [
      '-v', 'error',
      '-ss', String(atSec),
      '-i', videoPath,
      '-frames:v', '1',
      '-vf', `scale=${GRID_W}:${GRID_H}`,
      '-f', 'rawvideo',
      '-pix_fmt', 'rgb24',
      '-',
    ],
    { maxBuffer: GRID_W * GRID_H * 3 * 4 }
  );
  return pixelGridFromRgbBytes({
    width: GRID_W,
    height: GRID_H,
    bytes: new Uint8Array(bytes),
    provenance,
  });
}

const rendered = runs
  .filter((run) => run.serverRenderedWebmUrl)
  .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

let measuredFrames = false;
for (const run of rendered) {
  const owner = workspaces.find((w) =>
    (w.workspace.reelRuns ?? []).some((r) => r.id === run.id)
  );
  if (!owner) continue;
  const videoPath = join(
    creatorsDir,
    owner.dir,
    'videos',
    `${run.id}-1080x1920.mp4`
  );
  if (!existsSync(videoPath)) continue;
  try {
    const frames: SceneFrameInput[] = [];
    let cursor = 0;
    run.scenes.forEach((scene, i) => {
      const mid = cursor + scene.durationSec / 2;
      cursor += scene.durationSec;
      frames.push({
        sceneNumber: i + 1,
        durationSec: scene.durationSec,
        grid: extractFrameGrid(
          videoPath,
          mid,
          `ffmpeg midpoint frame scene ${i + 1} at ${mid.toFixed(2)}s of ${run.id} render, downscaled ${GRID_W}x${GRID_H}`
        ),
      });
    });
    const { audit: night, perScene } = auditNightFromFrames(frames);
    console.log('');
    console.log(
      `Rendered-frame measurement (dry, own render, measurement only): run ${run.id} ` +
        `(${run.createdAt}, ${run.approvalStatus}), ${frames.length} scene midpoint frame(s)`
    );
    frames.forEach((frame, i) => {
      const stats = perScene[i];
      const geometry = auditPixelGeometry(frame.grid);
      console.log(
        `  scene ${frame.sceneNumber}: mean luminance ${stats.mean ?? 'unmeasured'} p95 ${stats.p95 ?? 'unmeasured'}; ` +
          `pixel geometry ${geometry.verdict} (text zones: ${geometry.textZones.join(', ') || 'none'}; ` +
          `ink outside safe box ${geometry.inkOutsideSafeShare ?? 'n/a'})`
      );
      for (const issue of geometry.issues) console.log(`    issue: ${issue}`);
    });
    console.log(`  night luminance: ${night.verdict} — ${night.disclosure}`);
    for (const issue of night.issues) console.log(`    issue: ${issue}`);
    measuredFrames = true;
    break;
  } catch (error) {
    console.log(
      `Rendered-frame measurement UNMEASURED for run ${run.id}: ffmpeg extraction failed (${String(error).slice(0, 200)})`
    );
  }
}
if (!measuredFrames) {
  console.log(
    'Rendered-frame night/geometry UNMEASURED: no local render with an extractable frame found ' +
      '(never a pass by default).'
  );
}
