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
import { buildProofCardFilter, renderRunToServerMp4 } from './serverRender';
import { sourceRealVisualsForScenes } from './stockMedia';
import {
  buildProofCardAssEvents,
  decideProofCard,
  isProofCardScene,
  parseBuyerFigures,
  planProofCard,
  proofCardLayout,
} from '../src/lib/proofCard';
import type { CreatorWorkspace, ReelScene } from '../src/types/studio';

const DETAIL = 'Rent went from ₹12,000 to ₹15,500 in March; deposit was ₹30,000.';

describe('batch 10b proof-card parsing (buyer figures only, never invented)', () => {
  it('copies figures verbatim, labels from buyer words, bars proportional', () => {
    const plan = planProofCard(DETAIL)!;
    assert.ok(plan);
    assert.deepEqual(plan.lines.map((l) => l.display), ['₹12,000', '₹15,500', '₹30,000']);
    for (const line of plan.lines) {
      assert.ok(DETAIL.includes(line.display), `display ${line.display} must be verbatim`);
      for (const w of line.label.split(/\s+/).filter(Boolean)) {
        assert.ok(DETAIL.toLowerCase().includes(w.toLowerCase()), `label word ${w} must be buyer's`);
      }
    }
    assert.equal(plan.comparable, true);
    assert.deepEqual(plan.lines.map((l) => l.barFrac), [0.4, 0.517, 1]);
    assert.match(plan.note, /buyer-supplied figures only/);
  });

  it('single figure and mixed units get lines only, no implied comparison', () => {
    const single = planProofCard('I paid ₹4,000 in March.')!;
    assert.equal(single.comparable, false);
    assert.deepEqual(single.lines.map((l) => l.barFrac), [null]);
    const mixed = planProofCard('Saved 40% and paid ₹4,000 extra.')!;
    assert.equal(mixed.lines.length, 2);
    assert.equal(mixed.comparable, false);
    assert.ok(mixed.lines.every((l) => l.barFrac === null));
    // Largest comparable group bars; the odd unit out stays bar-less.
    const grouped = planProofCard('Fees ₹2,000, books ₹1,000, saved 40%.')!;
    assert.equal(grouped.comparable, true);
    assert.deepEqual(grouped.lines.map((l) => l.barFrac), [1, 0.5, null]);
  });

  it('scale suffixes proportion correctly while display stays verbatim', () => {
    const plan = planProofCard('Loan was ₹2 lakh, repaid ₹50,000 so far.')!;
    assert.deepEqual(plan.lines.map((l) => l.display), ['₹2 lakh', '₹50,000']);
    assert.deepEqual(plan.lines.map((l) => l.barFrac), [1, 0.25]);
  });

  it('placeholder, empty, year-only and figure-free detail yield no card', () => {
    assert.equal(planProofCard(''), null);
    assert.equal(planProofCard(undefined), null);
    assert.equal(planProofCard('I saved [your number] last year.'), null);
    assert.equal(planProofCard('Add your result here: X% growth.'), null);
    assert.equal(planProofCard('In 2024 I moved cities with 2 bags.'), null);
    assert.equal(planProofCard('I checked the passbook at the kitchen table.'), null);
    assert.deepEqual(parseBuyerFigures('No numbers at all.'), []);
  });

  it('caps lines and discloses truncation', () => {
    const plan = planProofCard('₹100, ₹200, ₹300, ₹400, ₹500, ₹600 all in fees.')!;
    assert.equal(plan.lines.length, 4);
    assert.equal(plan.truncatedCount, 2);
  });
});

describe('batch 10b proof-card decision (creator/premise wins)', () => {
  const scenes = [
    { visualIntent: 'literal', onScreenCaption: 'the hook', voiceoverLine: 'watch this', visualDescription: 'street' },
    { visualIntent: 'literal', onScreenCaption: 'rent proof', voiceoverLine: 'the rent jumped', visualDescription: 'receipt' },
    { visualIntent: 'textCard', onScreenCaption: 'the lesson', voiceoverLine: 'check first', visualDescription: 'text' },
  ];
  it('picks the proof scene, never the hook when alternatives exist', () => {
    const d = decideProofCard({ buyerDetail: DETAIL, scenes, coveredSceneIndexes: new Set() });
    assert.equal(d.kind, 'proof_card');
    if (d.kind === 'proof_card') assert.equal(d.sceneIndex, 1);
  });
  it('covered scenes are never taken; all covered = disclosed fallback', () => {
    const d = decideProofCard({ buyerDetail: DETAIL, scenes, coveredSceneIndexes: new Set([1]) });
    assert.equal(d.kind, 'proof_card');
    if (d.kind === 'proof_card') assert.notEqual(d.sceneIndex, 1);
    const all = decideProofCard({ buyerDetail: DETAIL, scenes, coveredSceneIndexes: new Set([0, 1, 2]) });
    assert.deepEqual([all.kind, all.kind === 'fallback' ? all.reason : ''], ['fallback', 'creator_or_premise_covers']);
  });
  it('no detail / placeholder / no figures are distinct fallbacks', () => {
    const none = decideProofCard({ scenes, coveredSceneIndexes: new Set() });
    assert.equal(none.kind === 'fallback' && none.reason, 'no_buyer_detail');
    const ph = decideProofCard({ buyerDetail: '[your number]', scenes, coveredSceneIndexes: new Set() });
    assert.equal(ph.kind === 'fallback' && ph.reason, 'placeholder_only');
    const nf = decideProofCard({ buyerDetail: 'I felt stressed.', scenes, coveredSceneIndexes: new Set() });
    assert.equal(nf.kind === 'fallback' && nf.reason, 'no_figures');
  });
  it('isProofCardScene requires marker + plan (preview precedence)', () => {
    const plan = planProofCard(DETAIL)!;
    assert.equal(isProofCardScene({ visualSourceType: 'proof_card', proofCard: plan }), true);
    assert.equal(isProofCardScene({ visualSourceType: 'proof_card' }), false);
    assert.equal(isProofCardScene({ visualSourceType: 'text_card', proofCard: plan }), false);
  });
});

describe('batch 10b proof card in sourcing (no network)', () => {
  const mkScenes = () => [1, 2, 3].map((n) => ({
    sceneNumber: n, durationSec: 2.4, visualSourceType: 'licensed_stock',
    visualIntent: 'literal', visualDescription: n === 2 ? 'rent receipt' : 'desk',
    onScreenCaption: n === 2 ? 'rent proof' : `caption ${n}`,
    voiceoverLine: n === 2 ? 'the rent jumped' : `line ${n}`,
    soundCue: '', safeZoneNote: '', concreteNouns: ['desk'],
  })) as unknown as ReelScene[];

  // fetchImpl must be passed explicitly: stubbing globalThis.fetch
  // alone does not intercept the DNS-pinned search transport, so
  // CI (no operator proxy) made ~44 real Openverse/Wikimedia
  // searches per test and timed out at 5s.
  async function withStubbedFetch<T>(fn: () => Promise<T>): Promise<T> {
    const realFetch = globalThis.fetch;
    const saved = process.env.PIXABAY_API_KEY; delete process.env.PIXABAY_API_KEY;
    globalThis.fetch = (async () => new Response(JSON.stringify({ hits: [], results: [] }), { status: 200 })) as typeof fetch;
    try { return await fn(); } finally {
      globalThis.fetch = realFetch;
      if (saved != null) process.env.PIXABAY_API_KEY = saved;
    }
  }

  it('assigns one proof-card scene instead of stock/text-card', async () => {
    const wsId = `test-batch10b-${process.pid}`;
    try {
      const out = await withStubbedFetch(() => sourceRealVisualsForScenes({
        workspace: { id: wsId, materials: [] } as unknown as CreatorWorkspace,
        scenes: mkScenes(), reelTitle: 'Rent', stockVision: false, buyerDetail: DETAIL, fetchImpl: globalThis.fetch,
      }));
      assert.deepEqual(out.proofCardScenes, [2]);
      const proof = out.scenes[1];
      assert.equal(proof.visualSourceType, 'proof_card');
      assert.equal(proof.fallbackRung, 'proof_card');
      assert.deepEqual(proof.proofCard?.lines.map((l) => l.display), ['₹12,000', '₹15,500', '₹30,000']);
      assert.ok(out.scenes.filter((s) => s.fallbackRung === 'proof_card').length === 1);
      assert.ok(out.visualFallbackNotes.some((n) => /Proof card from buyer-supplied/.test(n)), out.visualFallbackNotes.join(' | '));
    } finally {
      fs.rmSync(path.resolve(process.cwd(), 'data', 'creators', wsId), { recursive: true, force: true });
    }
  });

  it('figure-free buyer detail keeps the old ladder and discloses why', async () => {
    const wsId = `test-batch10b-none-${process.pid}`;
    try {
      const out = await withStubbedFetch(() => sourceRealVisualsForScenes({
        workspace: { id: wsId, materials: [] } as unknown as CreatorWorkspace,
        scenes: mkScenes(), reelTitle: 'Rent', stockVision: false,
        buyerDetail: 'I checked the passbook at the kitchen table.', fetchImpl: globalThis.fetch,
      }));
      assert.deepEqual(out.proofCardScenes, []);
      assert.ok(out.scenes.every((s) => s.fallbackRung !== 'proof_card'));
      assert.ok(out.visualFallbackNotes.some((n) => /no usable figures; no proof card/.test(n)));
    } finally {
      fs.rmSync(path.resolve(process.cwd(), 'data', 'creators', wsId), { recursive: true, force: true });
    }
  });

  it('creator material covering every scene wins over the proof card', { skip: ffmpegSkip }, async () => {
    const wsId = `test-batch10b-creator-${process.pid}`;
    const mediaDir = path.resolve(process.cwd(), 'data', 'creators', wsId, 'media');
    fs.mkdirSync(mediaDir, { recursive: true });
    try {
      execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'color=c=0x334455:s=64x64:d=12:r=10', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', path.join(mediaDir, 'me.mp4')], { timeout: 30_000 });
      const asset = {
        id: 'me', title: 'Me', kind: 'stock_fallback', origin: 'creator_original',
        source: 'Creator Upload', creatorCredit: '@x', licence: 'Creator-Owned Original',
        commercialAllowed: true, addedAt: new Date().toISOString(),
        mediaUrl: `/api/creators/${wsId}/media/me.mp4`, mimeType: 'video/mp4',
        mediaKind: 'video', durationSec: 12, detectedCutsSec: [0, 4, 8],
        visualRole: 'on_camera', tags: ['creator-original'],
      };
      const out = await withStubbedFetch(() => sourceRealVisualsForScenes({
        workspace: { id: wsId, materials: [asset] } as unknown as CreatorWorkspace,
        scenes: mkScenes(), reelTitle: 'Rent', stockVision: false, buyerDetail: DETAIL, fetchImpl: globalThis.fetch,
      }));
      assert.deepEqual(out.proofCardScenes, []);
      assert.ok(out.scenes.every((s) => s.fallbackRung === 'creator'));
      assert.ok(out.visualFallbackNotes.some((n) => /covers every scene; proof card not used/.test(n)), out.visualFallbackNotes.join(' | '));
    } finally {
      fs.rmSync(path.resolve(process.cwd(), 'data', 'creators', wsId), { recursive: true, force: true });
    }
  });
});

describe('batch 10b proof-card render (filter, ASS, synthetic pixels)', () => {
  it('filter: paper + proportional stepped bars, plain colours only', () => {
    const plan = planProofCard(DETAIL)!;
    const f = buildProofCardFilter({ width: 1080, height: 1920, durationSec: 2.4, plan });
    assert.match(f, /0xF4EFE6/); // paper
    assert.doesNotMatch(f, /gradient|neon/i);
    const layout = proofCardLayout(1080, 1920, plan.lines, 'upper');
    // Bar widths proportional to values (12k : 15.5k : 30k).
    const widths = layout.rows.map((r) => r.bar!.w);
    assert.ok(Math.abs(widths[0] / widths[2] - 0.4) < 0.02, widths.join(','));
    assert.ok(Math.abs(widths[1] / widths[2] - 15500 / 30000) < 0.02, widths.join(','));
    // Batch 19: paper in the card zone (480..880), clear of the
    // caption block (centre 1020); lower bottom at safe edge 1248.
    assert.equal(layout.paper.y, 480);
    assert.ok(layout.paper.y + layout.paper.h <= 880);
    const lower = proofCardLayout(1080, 1920, plan.lines, 'lower');
    assert.equal(lower.paper.y + lower.paper.h, 1248);
    // ASS events carry verbatim figures + header, staggered.
    const events = buildProofCardAssEvents({ plan, startSec: 2.4, endSec: 4.8, width: 1080, height: 1920 });
    assert.ok(events.some((e) => e.includes('FROM YOUR NOTE')));
    for (const d of ['₹12,000', '₹15,500', '₹30,000']) {
      assert.ok(events.some((e) => e.includes(d)), `ASS missing ${d}`);
    }
  });

  it('renders paper receipt with ink text/bars; plan-less proof scene falls back to text card', { skip: ffmpegSkip, timeout: 180_000 }, async () => {
    const creatorId = `synthetic-batch10b-${process.pid}`;
    fs.mkdirSync(path.resolve(process.cwd(), 'data', 'creators', creatorId, 'media'), { recursive: true });
    try {
      const plan = planProofCard(DETAIL)!;
      const scene = (n: number, dur: number, extra: Record<string, unknown>) => ({
        sceneNumber: n, durationSec: dur, visualDescription: 'synthetic',
        onScreenCaption: `caption ${n}`, voiceoverLine: 'Synthetic spoken line.',
        soundCue: 'none', safeZoneNote: 'center', transitionIn: 'crossfade',
        captionAnimation: 'word_stagger', kenBurnsPreset: 'zoom_in_center', ...extra,
      });
      const run = {
        id: 'batch10b-run', title: 'Batch 10b proof',
        scenes: [
          scene(1, 1.2, { visualSourceType: 'text_card', fallbackRung: 'text_card' }),
          scene(2, 2.4, { visualSourceType: 'proof_card', fallbackRung: 'proof_card', visualIntent: 'textCard', proofCard: plan }),
          scene(3, 1.2, { visualSourceType: 'proof_card', fallbackRung: 'proof_card' }), // no plan
        ],
      } as never;
      const workspace = { id: creatorId, materials: [] } as never;
      const rendered = await renderRunToServerMp4({ workspace, run, width: 540, height: 960 });
      assert.deepEqual(rendered.proofCardTreatment.map((t) => t.sceneIndex), [1]);
      assert.deepEqual(rendered.proofCardTreatment[0].figures, ['₹12,000', '₹15,500', '₹30,000']);
      assert.equal(rendered.proofCardTreatment[0].comparable, true);
      assert.ok(rendered.textCardTreatment.some((t) => t.sceneIndex === 2), 'plan-less proof scene = text card');
      assert.ok(rendered.qa.notes.some((n) => /Proof card on scene\(s\) 2/.test(n)));

      const outPath = path.resolve(process.cwd(), 'data', 'creators', creatorId, 'videos', rendered.filename);
      const raw = execFileSync('ffmpeg', ['-v', 'error', '-ss', '3.0', '-i', outPath,
        '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 8 * 1024 * 1024 });
      const px = (x: number, y: number) => {
        const i = (y * 540 + x) * 3;
        return [raw[i], raw[i + 1], raw[i + 2]];
      };
      const layout = proofCardLayout(540, 960, plan.lines, 'upper');
      const [pr, pg, pb] = px(layout.paper.x + 4, layout.paper.y + 4);
      console.log(`batch10b paper rgb=${pr},${pg},${pb}`);
      assert.ok(pr > 220 && pg > 205 && pb > 190 && pr >= pg && pg >= pb, `paper ${pr},${pg},${pb}`);
      // Ink pixels inside the paper (ASS text + bars) must exist.
      let ink = 0;
      for (let y = layout.paper.y; y < layout.paper.y + layout.paper.h; y++) {
        for (let x = layout.paper.x; x < layout.paper.x + layout.paper.w; x++) {
          const [r, g, b] = px(x, y);
          if (r < 110 && g < 100 && b < 90) ink++;
        }
      }
      console.log(`batch10b ink pixels in paper=${ink}`);
      assert.ok(ink > 400, `ink ${ink}`);
      // Bar ink run lengths proportional: row3 bar ~2.5x row1 bar.
      const barRun = (rowIdx: number) => {
        const bar = layout.rows[rowIdx].bar!;
        let n = 0;
        for (let x = bar.x; x < bar.x + bar.w + 30; x++) {
          const [r, g, b] = px(x, bar.y + Math.floor(bar.h / 2));
          if (r < 130 && g < 115 && b < 100) n++;
        }
        return n;
      };
      const runs = [barRun(0), barRun(1), barRun(2)];
      console.log(`batch10b bar runs=${runs.join(',')} expected widths=${layout.rows.map((r) => r.bar!.w).join(',')}`);
      assert.ok(runs[2] > runs[0] * 1.8, `bars not proportional: ${runs.join(',')}`);
      assert.ok(runs[1] > runs[0] && runs[2] > runs[1], `bar order ${runs.join(',')}`);
    } finally {
      fs.rmSync(path.resolve(process.cwd(), 'data', 'creators', creatorId), { recursive: true, force: true });
    }
  });
});
