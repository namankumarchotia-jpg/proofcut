import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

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

import { describe, it } from 'node:test';
import { buildTextCardFilter, renderRunToServerMp4 } from './serverRender';
import { resolveMediaPath, sourceRealVisualsForScenes } from './stockMedia';
import { planCreatorLaneAssignments } from '../src/lib/creatorVisualLane';
import {
  TEXT_CARD_MAX_STATIC_GAP_SEC,
  planTextCardBeats,
  textCardHairlinesVisible,
  textCardLayout,
  textCardRuleFilledSegments,
} from '../src/lib/textCardTreatment';
import type { AssetProvenance, CreatorWorkspace, ReelScene } from '../src/types/studio';

function creatorAsset(id: string, role: string, extra: Partial<AssetProvenance> = {}): AssetProvenance {
  return {
    id, title: `Creator ${id}`, kind: 'stock_fallback', origin: 'creator_original',
    source: 'Creator Upload', creatorCredit: '@x', licence: 'Creator-Owned Original',
    commercialAllowed: true, addedAt: new Date().toISOString(),
    mediaUrl: `/api/creators/ws/media/${id}.mp4`, mimeType: 'video/mp4',
    mediaKind: 'video', durationSec: 12, detectedCutsSec: [0, 4, 8],
    visualRole: role, tags: ['creator-original', role], ...extra,
  } as AssetProvenance;
}
const sceneDefs = (n: number, intent?: string) =>
  Array.from({ length: n }, () => ({ durationSec: 2.4, visualIntent: intent }));

describe('batch 9b text-card beat plan + filter (pure)', () => {
  it('over-long text cards split into beats, no static stretch over 1.6s', () => {
    // B7's two black cards: 4.31s and 3.91s.
    for (const dur of [4.31, 3.91, 2.4, 6, 0.8]) {
      const plan = planTextCardBeats(dur);
      assert.ok(plan.maxStaticGapSec <= TEXT_CARD_MAX_STATIC_GAP_SEC, `${dur}s gap ${plan.maxStaticGapSec}`);
      assert.equal(plan.beatTimesSec[0], 0);
      assert.equal(plan.beatTimesSec.length, plan.segmentCount);
    }
    assert.deepEqual(planTextCardBeats(4.31).beatTimesSec, [0, 1.437, 2.873]);
    assert.equal(planTextCardBeats(2.4).segmentCount, 2);
    assert.equal(planTextCardBeats(0.8).segmentCount, 1);
    assert.equal(textCardHairlinesVisible(4.31, 0.1), 1);
    assert.equal(textCardHairlinesVisible(4.31, 1.5), 2);
    assert.equal(textCardHairlinesVisible(4.31, 4.3), 3);
    assert.equal(textCardRuleFilledSegments(0), 0);
    assert.equal(textCardRuleFilledSegments(0.5), 6);
    assert.equal(textCardRuleFilledSegments(1), 12);
  });

  it('layout keeps panel inside the cover∩safe box (batch 19)', () => {
    const l = textCardLayout(1080, 1920);
    assert.ok(l.panel.x >= 120 && l.panel.x + l.panel.w <= 888,
      `panel x ${l.panel.x}..${l.panel.x + l.panel.w}`);
    assert.ok(l.panel.y >= 480 && l.panel.y + l.panel.h <= 1248,
      `panel y ${l.panel.y}..${l.panel.y + l.panel.h}`);
  });

  it('filter: warm panel, stepped rule, beat hairlines, slow scale; no pure black', () => {
    const f = buildTextCardFilter({ width: 1080, height: 1920, durationSec: 4.31 });
    assert.doesNotMatch(f, /0x0a0a0a|color=black/);
    assert.match(f, /color=0x221E19/); // panel
    assert.match(f, /color=0xC8A165/); // muted brass rule
    assert.match(f, /color=0x4A4036/); // hairlines
    // 12 top + 12 spine rule steps, each timeline-enabled.
    assert.equal((f.match(/color=0xC8A165/g) ?? []).length, 24);
    assert.match(f, /enable='gte\(t,1\.437\)'/); // beat 2 hairline
    assert.match(f, /enable='gte\(t,2\.873\)'/); // beat 3 hairline
    assert.match(f, /zoompan=z='1\+0\.025/); // continuous centre-anchored slow scale
    assert.match(f, /s=1080x1920/);
  });
});

describe('batch 9b creator lane planner (pure)', () => {
  it('human/screen material demotes stock AND script text cards on every scene', () => {
    const scenes = [
      { durationSec: 2.4 }, { durationSec: 2.4, visualIntent: 'textCard' },
      { durationSec: 2.4 }, { durationSec: 2.4, visualIntent: 'textCard' },
      { durationSec: 2.4 },
    ];
    const plan = planCreatorLaneAssignments({
      materials: [creatorAsset('me', 'on_camera')],
      scenes, lane: 'auto',
    });
    assert.equal(plan.assignments.length, 5);
    assert.deepEqual(plan.assignments.filter((a) => a.demotedTextCard).map((a) => a.sceneIndex), [1, 3]);
    assert.match(plan.assignments[1].note, /demoted script text card/);
    assert.deepEqual(plan.assignments.map((a) => a.sourceStartSec), [0, 4, 8, 0, 4]);
    assert.equal(plan.placeholderNote, null);
  });

  it('tier rotation: on-camera/screen pool wins, still/b-roll do not dilute it', () => {
    const still = creatorAsset('photo', 'still', { mediaKind: 'image', mediaUrl: '/api/creators/ws/images/photo.jpg' });
    const plan = planCreatorLaneAssignments({
      materials: [still, creatorAsset('me', 'on_camera'), creatorAsset('desk', 'b_roll')],
      scenes: sceneDefs(4), lane: 'auto',
    });
    assert.deepEqual(plan.pool.map((m) => m.id), ['me']);
    assert.ok(plan.assignments.every((a) => a.asset.id === 'me'));
    // Screen pool rotates screen_proof + on_camera together.
    const screen = planCreatorLaneAssignments({
      materials: [creatorAsset('bank-app', 'screen_proof'), creatorAsset('me', 'on_camera'), creatorAsset('desk', 'b_roll')],
      scenes: sceneDefs(4), lane: 'screen',
    });
    assert.deepEqual(screen.assignments.map((a) => a.asset.id), ['bank-app', 'me', 'bank-app', 'me']);
  });

  it('unfillable lane is an honest needs-buyer-input placeholder, never invented', () => {
    const screen = planCreatorLaneAssignments({
      materials: [creatorAsset('desk', 'b_roll')],
      scenes: sceneDefs(3), lane: 'screen',
    });
    assert.equal(screen.assignments.length, 0);
    assert.match(screen.placeholderNote!, /Needs buyer input: screen lane/);
    assert.match(screen.placeholderNote!, /never faked/);

    const autoNone = planCreatorLaneAssignments({ materials: [], scenes: sceneDefs(3), lane: 'auto' });
    assert.equal(autoNone.assignments.length, 0);
    assert.match(autoNone.placeholderNote!, /no creator material is registered/);
    assert.match(autoNone.placeholderNote!, /not originality/);

    const humanBroll = planCreatorLaneAssignments({
      materials: [creatorAsset('desk', 'b_roll')], scenes: sceneDefs(2), lane: 'human',
    });
    assert.equal(humanBroll.assignments.length, 2);
    assert.match(humanBroll.placeholderNote!, /no on-camera creator clip/);

    const stockOk = planCreatorLaneAssignments({ materials: [], scenes: sceneDefs(3), lane: 'stock_ok' });
    assert.equal(stockOk.assignments.length, 0);
    assert.equal(stockOk.placeholderNote, null);
  });

  it('single still covers scene 1 only; multiple stills rotate', () => {
    const one = planCreatorLaneAssignments({
      materials: [creatorAsset('photo', 'still', { mediaKind: 'image' })],
      scenes: sceneDefs(4), lane: 'auto',
    });
    assert.deepEqual(one.assignments.map((a) => a.sceneIndex), [0]);
    const many = planCreatorLaneAssignments({
      materials: [
        creatorAsset('p1', 'still', { mediaKind: 'image' }),
        creatorAsset('p2', 'still', { mediaKind: 'image' }),
      ],
      scenes: sceneDefs(4), lane: 'auto',
    });
    assert.deepEqual(many.assignments.map((a) => a.asset.id), ['p1', 'p2', 'p1', 'p2']);
  });
});

describe('batch 9b creator lane in sourcing (synthetic files, no network)', () => {
  it('on-camera clip takes text-card scenes too; zero stock fetches', { skip: ffmpegSkip }, async () => {
    const wsId = `test-batch9b-creator-${process.pid}`;
    const mediaDir = path.resolve(process.cwd(), 'data', 'creators', wsId, 'media');
    fs.mkdirSync(mediaDir, { recursive: true });
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'color=c=0x334455:s=64x64:d=12:r=10', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', path.join(mediaDir, 'me.mp4')], { timeout: 30_000 });
    const realFetch = globalThis.fetch;
    let fetches = 0;
    globalThis.fetch = (async () => { fetches++; return new Response(JSON.stringify({ hits: [], results: [] }), { status: 200 }); }) as typeof fetch;
    try {
      const asset = creatorAsset('me', 'on_camera', { mediaUrl: `/api/creators/${wsId}/media/me.mp4` });
      const workspace = { id: wsId, materials: [asset] } as unknown as CreatorWorkspace;
      const scenes = [1, 2, 3, 4, 5].map((n) => ({
        sceneNumber: n, durationSec: 2.4, visualSourceType: 'licensed_stock',
        visualIntent: n >= 4 ? 'textCard' : 'literal',
        visualDescription: 'desk', onScreenCaption: 'rent rises', voiceoverLine: 'rent rises',
        soundCue: '', safeZoneNote: '', concreteNouns: ['desk'],
      })) as ReelScene[];
      const out = await sourceRealVisualsForScenes({ workspace, scenes, reelTitle: 'Money', visualPolicy: { lane: 'auto' }, fetchImpl: globalThis.fetch });
      assert.deepEqual(out.scenes.map((s) => s.fallbackRung), ['creator', 'creator', 'creator', 'creator', 'creator']);
      assert.deepEqual(out.scenes.map((s) => s.visualSourceType), Array(5).fill('creator_original'));
      assert.ok(out.scenes.every((s) => s.visualIntent !== 'textCard'));
      assert.equal(out.textCardScenes.length, 0);
      assert.equal(fetches, 0);
      assert.ok(out.visualFallbackNotes.some((n) => /Visual shares: creator 5\/5/.test(n)));
      assert.ok(out.visualFallbackNotes.some((n) => /demoted script text card/.test(n)));
    } finally {
      globalThis.fetch = realFetch;
      fs.rmSync(path.resolve(process.cwd(), 'data', 'creators', wsId), { recursive: true, force: true });
    }
  });

  // fetchImpl passed explicitly (see batch10b): a globalThis.fetch
  // stub alone does not intercept the DNS-pinned search transport.
  it('screen lane with no screen material discloses placeholder, invents nothing', async () => {
    const wsId = `test-batch9b-screen-${process.pid}`;
    const realFetch = globalThis.fetch;
    const saved = process.env.PIXABAY_API_KEY; delete process.env.PIXABAY_API_KEY;
    globalThis.fetch = (async () => new Response(JSON.stringify({ hits: [], results: [] }), { status: 200 })) as typeof fetch;
    try {
      const workspace = { id: wsId, materials: [] } as unknown as CreatorWorkspace;
      const scenes = [1, 2].map((n) => ({
        sceneNumber: n, durationSec: 2.4, visualSourceType: 'licensed_stock',
        visualDescription: 'bank app balance', onScreenCaption: 'balance falls', voiceoverLine: 'balance falls',
        soundCue: '', safeZoneNote: '', concreteNouns: ['bank'],
      })) as ReelScene[];
      const out = await sourceRealVisualsForScenes({
        workspace, scenes, reelTitle: 'Money', visualPolicy: { lane: 'screen' }, stockVision: false, fetchImpl: globalThis.fetch,
      });
      assert.ok(out.scenes.every((s) => s.visualSourceType !== 'creator_original'));
      assert.ok(out.visualFallbackNotes.some((n) => /Needs buyer input: screen lane/.test(n)), out.visualFallbackNotes.join(' | '));
      assert.ok(out.visualFallbackNotes.some((n) => /never faked/.test(n)));
    } finally {
      globalThis.fetch = realFetch;
      if (saved != null) process.env.PIXABAY_API_KEY = saved;
      fs.rmSync(path.resolve(process.cwd(), 'data', 'creators', wsId), { recursive: true, force: true });
    }
  });

  it('creator still under images/ resolves (was silently dropped from the lane)', () => {
    const p = resolveMediaPath('ws-x', '/api/creators/ws-x/images/photo.jpg');
    assert.ok(p && p.endsWith(path.join('data', 'creators', 'ws-x', 'images', 'photo.jpg')), String(p));
    assert.equal(resolveMediaPath('ws-x', '/api/creators/ws-x/images/../workspace.json'), null); // batch43: traversal never basename-laundered
  });
});

describe('batch 9b text-card render (synthetic)', () => {
  it('warm panel + growing rule + beat hairlines in the real render; unused creator disclosed', { skip: ffmpegSkip, timeout: 180_000 }, async () => {
    const creatorId = `synthetic-batch9b-${process.pid}`;
    const mediaDir = path.resolve(process.cwd(), 'data', 'creators', creatorId, 'media');
    fs.mkdirSync(mediaDir, { recursive: true });
    try {
      execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'color=c=0x2A3440:s=540x960', '-frames:v', '1', path.join(mediaDir, 'stock.png')], { timeout: 30_000 });
      execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'color=c=0x445533:s=64x64:d=6:r=10', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', path.join(mediaDir, 'me.mp4')], { timeout: 30_000 });
      const scene = (n: number, dur: number, type: string, asset?: string) => ({
        sceneNumber: n, durationSec: dur, visualSourceType: type, visualAssetId: asset,
        visualDescription: 'synthetic proof scene', onScreenCaption: `verdict caption ${n}`,
        voiceoverLine: 'Synthetic voice line for the text card proof.',
        soundCue: 'none', safeZoneNote: 'center', transitionIn: 'crossfade',
        captionAnimation: 'word_stagger', kenBurnsPreset: 'zoom_in_center',
      });
      // Scene 2 is B7's 4.31s black card, now designed.
      const run = {
        id: 'batch9b-run', title: 'Batch 9b proof',
        scenes: [scene(1, 2.4, 'licensed_stock', 'stock-1'), scene(2, 4.31, 'text_card'), scene(3, 2.4, 'text_card')],
      } as never;
      const workspace = {
        id: creatorId,
        materials: [
          { id: 'stock-1', mediaUrl: `/api/creators/${creatorId}/media/stock.png` },
          creatorAsset('me', 'on_camera', { mediaUrl: `/api/creators/${creatorId}/media/me.mp4`, title: 'Me on camera' }),
        ],
      } as never;
      const rendered = await renderRunToServerMp4({ workspace, run, width: 540, height: 960 });
      assert.deepEqual(rendered.textCardTreatment.map((t) => t.sceneIndex), [1, 2]);
      assert.deepEqual(rendered.textCardTreatment[0].beatTimesSec, [0, 1.437, 2.873]);
      assert.ok(rendered.textCardTreatment[0].maxStaticGapSec <= 1.6);
      assert.deepEqual(rendered.unusedCreatorMaterial, ['Me on camera [on_camera]']);
      assert.ok(rendered.qa.notes.some((n) => /Text-card designed treatment/.test(n)));
      assert.ok(rendered.qa.notes.some((n) => /not assigned in this run/.test(n)));

      const outPath = path.resolve(process.cwd(), 'data', 'creators', creatorId, 'videos', rendered.filename);
      const frame = (t: number) => {
        const raw = execFileSync('ffmpeg', ['-v', 'error', '-ss', String(t), '-i', outPath,
          '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 8 * 1024 * 1024 });
        const px = (x: number, y: number) => {
          const i = (y * 540 + x) * 3;
          return [raw[i], raw[i + 1], raw[i + 2]];
        };
        let brass = 0;
        for (let i = 0; i + 2 < raw.length; i += 3) {
          if (raw[i] > 150 && raw[i + 1] > 110 && raw[i + 1] < 190 && raw[i + 2] < 140) brass++;
        }
        return { px, brass };
      };
      const early = frame(2.75); // 0.35s into the 4.31s card
      const late = frame(5.9); // ~3.5s into the card (batch 19: 6.4s probe landed past the grown rule)
      const [mr, mg, mb] = early.px(2, 2);
      console.log(`batch9b matte corner rgb=${mr},${mg},${mb} brass early=${early.brass} late=${late.brass}`);
      // Warm charcoal matte, not pure black, red channel dominant.
      assert.ok(mr > 14 && mr < 40 && mr > mg && mg > mb, `matte ${mr},${mg},${mb}`);
      // Batch 19 panel at 540x960: x 68..436, y 248..616.
      const [pr, pg, pb] = early.px(430, 600);
      assert.ok(pr > mr + 6, `panel ${pr},${pg},${pb} should sit lighter than matte ${mr},${mg},${mb}`);
      // Rule visibly grows across the scene. (20 Dec panel: the
      // spoken subtitle now wraps at the burned font's chars/line,
      // matching the sound-off check, so early-frame brass pixels
      // from caption text are higher; growth is still ~88%.)
      assert.ok(late.brass > early.brass * 1.75, `brass early=${early.brass} late=${late.brass}`);
      // Beat hairline 2 at panel frac 0.42 (y~403 at 960 tall,
      // batch-19 panel, above the caption backing band) appears
      // only after beat 2 (1.437s into the card).
      const hair = (f: ReturnType<typeof frame>) => {
        let n = 0;
        for (let y = 398; y < 410; y++) {
          for (let x = 320; x < 430; x++) {
            const [r, g, b] = f.px(x, y);
            if (r > 42 && r < 85 && r > g && g > b) n++;
          }
        }
        return n;
      };
      console.log(`batch9b hairline px early=${hair(early)} late=${hair(late)}`);
      assert.ok(hair(late) > 25, `hairline late ${hair(late)}`);
      assert.ok(hair(early) < hair(late) / 2, `hairline early ${hair(early)}`);
    } finally {
      fs.rmSync(path.resolve(process.cwd(), 'data', 'creators', creatorId), { recursive: true, force: true });
    }
  });
});
