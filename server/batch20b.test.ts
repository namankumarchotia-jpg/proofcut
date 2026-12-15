/**
 * Batch 20B — run records, layout overlap, Files-API quota.
 *
 * 1. Run records persist buyerDetail (exact sendableDetail used);
 *    Studio shot list reads the selected run's persisted detail,
 *    never current intake; old records degrade disclosed.
 * 2. Proof-lower / hook paper vs rapid stack: overlap audit
 *    catches it, ASS renderer sequences stack elements around
 *    card scenes (no text over paper, thresholds unchanged).
 * 3. Transient caption-animation offsets stay inside safe insets
 *    at every frame (ASS \clip + canvas safe-box clip).
 * 4. Files API upload/poll/delete count on a dedicated
 *    sub-ledger, reserve-before-attempt, denial = no call
 *    disclosed, 429 stops the lane, polling bounded.
 *
 * Mocked only: no live API calls, no quota spent (in-memory /
 * temp ledgers, fake clients).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  buildAssSubtitleForRun,
  captionBandWindows,
  measureRenderGeometry,
  planRapidCardScenes,
} from '../src/lib/assBuilder';
import { buildHookCardPlan } from '../src/lib/hookVisualMatch';
import {
  auditLayoutOverlaps,
  coverSafeViolations,
  planCardSceneSequencing,
  subtractTimeWindows,
  transientCaptionClipBox,
} from '../src/lib/layoutSafeZones';
import { planProofCard } from '../src/lib/proofCard';
import {
  RAPID_LIST_DEFAULT_CONFIG,
  buildRapidListRecord,
  rapidListLayout,
} from '../src/lib/rapidListFormat';
import { resolveShotListBuyerDetail } from '../src/components/CreatorShotListPanel.tsx';
import { buildCreatorShotList } from '../src/lib/creatorShotList';
import {
  FILES_API_DAILY_CAP,
  createQuotaBudget,
} from './quotaBudget';
import { MAX_FILE_ACTIVE_POLLS, analyzeVideoWithGemini } from './videoLearning';

const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');
const DAY = Date.UTC(2026, 11, 14, 10, 0, 0);

/* ------------------------------------------------------------------ */
/* 1. Run records persist buyerDetail; shot list uses the run's own   */
/* ------------------------------------------------------------------ */

describe('batch20b run-record buyerDetail persistence', () => {
  it('pipeline persists the exact detail on every run return; store sanitizes, never backfills', () => {
    const pipeline = read('server/geminiPipeline.ts');
    assert.match(pipeline, /const persistedBuyerDetail = params\.buyerDetail\?\.trim\(\)\.slice\(0, 600\) \|\| undefined/);
    const returns = pipeline.match(/buyerDetail: persistedBuyerDetail/g) ?? [];
    assert.ok(returns.length >= 5, `all run returns persist (got ${returns.length})`);
    const store = read('server/store.ts');
    assert.match(store, /r\.buyerDetail\.trim\(\)\.slice\(0, 600\)/);
    assert.match(store, /delete r\.buyerDetail/);
    const types = read('src/types/studio.ts');
    assert.match(types, /buyerDetail\?: string;/);
  });

  it('Studio shot list wiring passes the selected run detail, not current intake', () => {
    const studio = read('src/components/StudioView.tsx');
    assert.match(studio, /runBuyerDetail=\{selectedRun\.buyerDetail \?\? null\}/);
    assert.match(studio, /buyerDetailSupplied=\{selectedRun\.originality\?\.buyerDetailSupplied \?\? null\}/);
    assert.doesNotMatch(
      studio,
      /CreatorShotListPanel[^>]*stakeIntake=\{stakeIntake\}/,
      'current intake must not reach the shot list',
    );
  });

  it('resolution: persisted wins; old/none/unknown degrade disclosed with no figure detail', () => {
    const persisted = resolveShotListBuyerDetail({
      runBuyerDetail: 'I kept 40,000 rupees idle and earned 1,600 rupees.',
      buyerDetailSupplied: true,
    });
    assert.equal(persisted.source, 'persisted_run');
    assert.match(persisted.detail, /40,000/);
    assert.equal(persisted.disclosure, null);

    const oldRun = resolveShotListBuyerDetail({ runBuyerDetail: null, buyerDetailSupplied: true });
    assert.equal(oldRun.source, 'not_recorded_old_run');
    assert.equal(oldRun.detail, '');
    assert.match(oldRun.disclosure!, /not recorded on it \(older run\)/);
    assert.match(oldRun.disclosure!, /rather than borrowing your current intake/);

    const none = resolveShotListBuyerDetail({ runBuyerDetail: undefined, buyerDetailSupplied: false });
    assert.equal(none.source, 'none_supplied');
    assert.equal(none.detail, '');

    const unknown = resolveShotListBuyerDetail({});
    assert.equal(unknown.source, 'unknown');
    assert.equal(unknown.detail, '');
    assert.ok(unknown.disclosure);

    // Corrupt persisted values never crash and never leak raw.
    for (const bad of [42, {}, [], '   ', 'x'.repeat(5000)] as unknown[]) {
      const r = resolveShotListBuyerDetail({
        runBuyerDetail: bad as string,
        buyerDetailSupplied: true,
      });
      assert.ok(r.detail.length <= 600);
    }
  });

  it('shot-list figures come from the run detail only (cross-run leak adversarial)', () => {
    const scenes = [
      { sceneNumber: 1, onScreenCaption: 'idle cash loses', voiceoverLine: 'idle cash loses value' },
      { sceneNumber: 2, onScreenCaption: 'show the screen', voiceoverLine: 'show your screen proof' },
      { sceneNumber: 3, onScreenCaption: 'fix it now', voiceoverLine: 'fix it this week' },
    ] as never[];
    const runDetail = resolveShotListBuyerDetail({
      runBuyerDetail: 'I kept 40,000 rupees idle and earned 1,600 rupees.',
      buyerDetailSupplied: true,
    });
    const list = buildCreatorShotList({
      scenes,
      buyerDetail: runDetail.detail,
      stakeIntake: { sendableDetail: runDetail.detail },
    });
    const text = JSON.stringify(list);
    assert.match(text, /40,000/);
    // A different (current-intake) figure must never appear.
    assert.doesNotMatch(text, /99,999/);

    const oldRun = resolveShotListBuyerDetail({ runBuyerDetail: null, buyerDetailSupplied: true });
    const oldList = buildCreatorShotList({ scenes, buyerDetail: oldRun.detail || undefined });
    assert.doesNotMatch(JSON.stringify(oldList), /40,000|99,999/);
  });
});

/* ------------------------------------------------------------------ */
/* 2. Proof-lower / hook overlap in the rapid stack                   */
/* ------------------------------------------------------------------ */

function rapidRunWithCard(cardSceneIdx: number, kind: 'proof' | 'hook' | 'both') {
  const labels = [
    'idle cash loses value',
    'rent eats the raise',
    'fees hide in fine print',
    'emergency fund is thin',
    'follow for the fix',
  ];
  const points = labels.map((label, i) => ({
    index: i + 1,
    kind: i === 4 ? ('cta' as const) : ('point' as const),
    spokenLine: i === 4 ? 'follow for the fix' : `spoken point ${i + 1} here`,
    label,
    visualQuery: `reaction ${i + 1}`,
  }));
  const record = buildRapidListRecord({
    config: { ...RAPID_LIST_DEFAULT_CONFIG, pointCount: 5 },
    titleHook: '5 reasons your savings lose',
    handle: '@creator',
    points,
    cardLaneNote: 'test',
  });
  const proofPlan = planProofCard(
    'I kept 40,000 rupees idle, earned 1,600 rupees, paid 18,000 rupees rent and 2,500 rupees fees.',
  );
  assert.ok(proofPlan && proofPlan.lines.length >= 3, 'proof fixture has lines');
  const hookPlan = buildHookCardPlan('₹40,000 sat idle for a year', 'test');
  const scenes = points.map((pt, i) => ({
    sceneNumber: i + 1,
    durationSec: 2,
    onScreenCaption: pt.label,
    voiceoverLine: pt.spokenLine,
    ...(i === cardSceneIdx && kind !== 'hook'
      ? { visualSourceType: 'proof_card', fallbackRung: 'proof_card', proofCard: proofPlan }
      : {}),
    ...(i === cardSceneIdx && kind !== 'proof' ? { hookCard: hookPlan } : {}),
  }));
  return {
    run: { title: 'Rapid card overlap', karaokeStyle: 'quiet_11pm', rapidList: record, scenes } as never,
    record,
    scenes,
  };
}

describe('batch20b layout overlap audit + sequencing', () => {
  it('audit catches intersecting rects, ignores edge-touching, flags corrupt rects (batch28)', () => {
    const overlaps = auditLayoutOverlaps([
      { label: 'paper', x: 120, y: 855, w: 762, h: 393 },
      { label: 'subtitle', x: 120, y: 1140, w: 768, h: 108 },
      { label: 'touching', x: 120, y: 1248, w: 768, h: 50 },
      { label: 'corrupt', x: Number.NaN, y: 0, w: 10, h: 10 },
    ]);
    assert.equal(overlaps.length, 2);
    assert.equal((overlaps[0] as { corrupt?: boolean }).corrupt, true);
    assert.match(overlaps[1].disclosure, /must not render at the same time/);
    assert.deepEqual(
      coverSafeViolations({ label: 'x', x: 100, y: 480, w: 800, h: 800 }, 1080, 1920).length,
      3,
    );
    assert.deepEqual(
      coverSafeViolations({ label: 'ok', x: 120, y: 480, w: 768, h: 768 }, 1080, 1920),
      [],
    );
    assert.deepEqual(subtractTimeWindows(0, 10, [{ startSec: 2, endSec: 4 }, { startSec: 8, endSec: 12 }]), [
      { startSec: 0, endSec: 2 },
      { startSec: 4, endSec: 8 },
    ]);
    const seq = planCardSceneSequencing({
      cardLabel: 'hook card',
      cardRect: { label: 'hook card', x: 120, y: 480, w: 762, h: 300 },
      elements: [
        { id: 'title', rect: { label: 'title', x: 120, y: 480, w: 768, h: 90 } },
        { id: 'subtitle', rect: { label: 'subtitle', x: 120, y: 1140, w: 768, h: 108 } },
      ],
    });
    assert.deepEqual(seq.suppressedIds, ['title'], 'non-overlapping subtitle keeps rendering');
  });

  it('measureRenderGeometry audits proof-lower vs stack and records resolutions', () => {
    const { run } = rapidRunWithCard(2, 'proof');
    const geo = measureRenderGeometry({ run });
    assert.ok(geo.overlaps.length >= 2, JSON.stringify(geo.overlaps));
    assert.ok(geo.overlaps.some((o) => /proof card \(lower\)/.test(o.a + o.b)));
    assert.ok(geo.overlaps.some((o) => /spoken subtitle/.test(o.a + o.b)));
    assert.ok(geo.overlapResolutions.length >= 2);
    assert.ok(geo.overlapResolutions.every((r) => /sequenced/.test(r)));
  });

  it('ASS: proof-lower scene has no subtitle/title/label text over paper; stack returns after', () => {
    const { run } = rapidRunWithCard(2, 'proof');
    const ass = buildAssSubtitleForRun({ run });
    const events = ass.split('\n').filter((l) => l.startsWith('Dialogue:'));
    const parse = (l: string) => {
      const m = l.match(/^Dialogue: \d+,(\d+):(\d\d):(\d\d)\.(\d\d),(\d+):(\d\d):(\d\d)\.(\d\d),([^,]+),/);
      assert.ok(m, l);
      const t = (h: string, mi: string, s: string, cs: string) =>
        Number(h) * 3600 + Number(mi) * 60 + Number(s) + Number(cs) / 100;
      return { start: t(m[1], m[2], m[3], m[4]), end: t(m[5], m[6], m[7], m[8]), style: m[9], line: l };
    };
    const parsed = events.map(parse);
    // Card scene is index 2: window 4s..6s (2s scenes).
    const inCard = (e: { start: number; end: number }) => e.start < 6 && e.end > 4;
    assert.equal(
      parsed.filter((e) => e.style === 'SpokenSub' && inCard(e)).length,
      0,
      'subtitle sequenced out of proof-lower scene',
    );
    assert.ok(parsed.some((e) => e.style === 'SpokenSub' && e.start >= 6), 'subtitle returns');
    // Title: proof paper (4 lines) reaches y~855; title at 480 may
    // or may not overlap — whatever the plan says, no title event
    // may span the card window if suppressed, and labels whose
    // rect overlaps paper must not render in the window.
    const layout = rapidListLayout({
      config: { ...RAPID_LIST_DEFAULT_CONFIG, pointCount: 5 },
      titleText: '5 reasons your savings lose',
      labels: ['idle cash loses value', 'rent eats the raise', 'fees hide in fine print', 'emergency fund is thin', 'follow for the fix'],
      handle: '@creator',
      endCardCtaText: 'follow for the fix',
    });
    const plans = planRapidCardScenes({
      scenes: (run as { scenes: never[] }).scenes,
      layout,
      frameW: 1080,
      frameH: 1920,
    });
    assert.equal(plans.length, 1);
    assert.equal(plans[0].suppressSubtitle, true);
    if (plans[0].suppressTitle) {
      assert.equal(parsed.filter((e) => e.style === 'RLTitle' && inCard(e)).length, 0);
    }
    for (const e of parsed.filter((x) => x.style === 'RLLabel' && inCard(x))) {
      const y = Number(e.line.match(/\\pos\(\d+,(\d+)\)/)![1]);
      assert.ok(
        y + 40 <= plans[0].paper.y || y >= plans[0].paper.y + plans[0].paper.h,
        `label at y=${y} renders over proof paper ${plans[0].paper.y}..${plans[0].paper.y + plans[0].paper.h}`,
      );
    }
    // Caption band mirrors the subtitle sequencing.
    const bands = captionBandWindows({ run: run as never });
    assert.equal(bands.filter((b) => b.startSec < 6 && b.endSec > 4).length, 0);
  });

  it('ASS: hook-card scene sequences title/labels; subtitle (no overlap) keeps rendering', () => {
    const { run } = rapidRunWithCard(0, 'hook');
    const ass = buildAssSubtitleForRun({ run });
    const titleEvents = ass.split('\n').filter((l) => l.includes(',RLTitle,'));
    assert.ok(titleEvents.length >= 1);
    for (const l of titleEvents) {
      assert.doesNotMatch(l, /^Dialogue: 4,0:00:00\.00,/, 'title must not render during hook scene 0-2s');
    }
    assert.match(ass, /,SpokenSub,/, 'subtitle still renders (below hook paper)');
  });

  it('scene carrying BOTH plans renders one card plan only (proof wins)', () => {
    const { run, record, scenes } = rapidRunWithCard(1, 'both');
    const plans = planRapidCardScenes({
      scenes: scenes as never[],
      layout: record.layout,
      frameW: 1080,
      frameH: 1920,
    });
    assert.equal(plans.length, 1);
    assert.equal(plans[0].kind, 'proof_card');
    const geo = measureRenderGeometry({ run });
    assert.ok(!geo.overlaps.some((o) => /hook card/.test(o.a + o.b)));
  });

  it('proof-lower on final scene sequences the end card out (disclosed, not over paper)', () => {
    const { run } = rapidRunWithCard(4, 'proof');
    const ass = buildAssSubtitleForRun({ run });
    assert.doesNotMatch(ass, /,RLEndHead,|,RLEndCta,/);
    const geo = measureRenderGeometry({ run });
    assert.ok(geo.overlapResolutions.some((r) => /end card/.test(r)));
  });
});

/* ------------------------------------------------------------------ */
/* 3. Transient caption-animation offsets                             */
/* ------------------------------------------------------------------ */

describe('batch20b transient caption offsets stay in safe insets', () => {
  const standardRun = (anim: string) =>
    ({
      title: 'Transient',
      karaokeStyle: 'bold_pop',
      scenes: [
        {
          sceneNumber: 1,
          durationSec: 3,
          onScreenCaption: 'idle cash loses value every single year quietly',
          voiceoverLine: 'idle cash loses value',
          captionAnimation: anim,
        },
      ],
    }) as never;

  it('clip box is the cover∩safe box vertical, margin column otherwise', () => {
    assert.deepEqual(
      transientCaptionClipBox({ frameW: 1080, frameH: 1920, marginL: 120, marginR: 192, vertical: true }),
      { x1: 120, y1: 480, x2: 888, y2: 1248 },
    );
    assert.deepEqual(
      transientCaptionClipBox({ frameW: 1080, frameH: 1080, marginL: 76, marginR: 76, vertical: false }),
      { x1: 76, y1: 0, x2: 1004, y2: 1080 },
    );
  });

  it('offset/scaled ASS animations all carry the safe-box clip', () => {
    for (const anim of [
      'rgb_glitch',
      '3d_extrude',
      'text_mask',
      'variable_weight',
      'text_on_a_path',
      'outline_to_fill',
      'split_flap',
    ]) {
      const ass = buildAssSubtitleForRun({ run: standardRun(anim) });
      assert.ok(
        ass.includes('\\clip(120,480,888,1248)'),
        `${anim} must clip transient offsets to x120..888 y480..1248`,
      );
      // No unclipped event may position text left of the inset.
      for (const line of ass.split('\n').filter((l) => l.startsWith('Dialogue:'))) {
        const pos = line.match(/\\pos\((-?\d+),(-?\d+)\)/);
        if (pos && Number(pos[1]) < 120) {
          assert.ok(line.includes('\\clip(120,480,888,1248)'), `${anim} unclipped left offset: ${line}`);
        }
      }
    }
  });

  it('mask_rise/scroll_reveal clip starts at the inset, not cx-20', () => {
    for (const anim of ['mask_rise', 'scroll_reveal']) {
      const ass = buildAssSubtitleForRun({ run: standardRun(anim) });
      assert.doesNotMatch(ass, /\\clip\(100,/);
      assert.match(ass, /\\clip\(120,\d+,888,\d+\)/);
    }
  });

  it('canvas preview clips animated caption to safe box; backdrop inside column', () => {
    const canvas = read('src/lib/canvasEffectsRenderer.ts');
    assert.match(canvas, /ctx\.rect\(leftPad, safeBox\.y, safeMaxW, safeBox\.h\)/);
    assert.doesNotMatch(canvas, /leftPad - 12/);
    assert.doesNotMatch(canvas, /safeMaxW \+ 24/);
  });
});

/* ------------------------------------------------------------------ */
/* 4. Files API quota counting                                        */
/* ------------------------------------------------------------------ */

describe('batch20b Files API sub-ledger', () => {
  it('reserve-before-attempt counts upload/poll/delete; cap denial disclosed; pool untouched', () => {
    const b = createQuotaBudget({
      stateFile: null,
      now: () => DAY,
      config: {
        totalDaily: 20,
        reserve: 2,
        caps: { generation: 6, critique: 3, vision: 2, stt: 2, tts: 2, setup: 1, video_learning: 1, sweep_ml: 1 },
        filesApiDailyCap: 3,
      },
    });
    assert.equal(b.reserveFilesApiCall('upload').allowed, true);
    assert.equal(b.reserveFilesApiCall('poll').allowed, true);
    assert.equal(b.reserveFilesApiCall('delete').allowed, true);
    const denied = b.reserveFilesApiCall('poll');
    assert.equal(denied.allowed, false);
    assert.match(denied.disclosure, /no provider call made, disclosed/);
    const snap = b.snapshot();
    assert.deepEqual(snap.filesApi, { cap: 3, spentToday: 3, remaining: 0, stopped: false });
    assert.equal(snap.totalSpentToday, 0, 'Files calls never draw the shared generate pool');
    assert.match(snap.disclosure, /Files API 3\/3 dedicated sub-ledger/);
  });

  it('429 stops the lane for the day; next day recovers; cap 0 disables', () => {
    let now = DAY;
    const b = createQuotaBudget({ stateFile: null, now: () => now });
    assert.equal(b.snapshot().filesApi.cap, FILES_API_DAILY_CAP);
    assert.equal(b.reserveFilesApiCall('upload').allowed, true);
    assert.match(b.noteFilesApiRateLimited().disclosure, /stopped for the rest of today/);
    const denied = b.reserveFilesApiCall('delete');
    assert.equal(denied.allowed, false);
    assert.equal(denied.stopped, true);
    now += 24 * 3600 * 1000;
    assert.equal(b.reserveFilesApiCall('upload').allowed, true, 'new UTC day, lane recovers');

    const off = createQuotaBudget({
      stateFile: null,
      now: () => DAY,
      config: { totalDaily: 20, reserve: 2, caps: {}, filesApiDailyCap: 0 },
    });
    assert.match(off.reserveFilesApiCall('upload').disclosure, /disabled \(daily cap 0\)/);
  });

  it('sub-ledger persists across instances; old ledger without filesApi reads as zero', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-files-ledger-'));
    const file = path.join(dir, 'quota.json');
    try {
      // Pre-batch-20 ledger shape.
      fs.writeFileSync(file, JSON.stringify({ version: 1, usage: {}, reserveUsage: {} }));
      const a = createQuotaBudget({ stateFile: file, now: () => DAY });
      assert.equal(a.snapshot().filesApi.spentToday, 0);
      assert.equal(a.reserveFilesApiCall('upload').allowed, true);
      a.noteFilesApiRateLimited();
      const b = createQuotaBudget({ stateFile: file, now: () => DAY });
      assert.equal(b.snapshot().filesApi.spentToday, 1);
      assert.equal(b.snapshot().filesApi.stopped, true);
      assert.equal(b.reserveFilesApiCall('poll').allowed, false);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

const styleJson = JSON.stringify({
  avgShotLengthSec: 1.2, cutsPerMinute: 40, pacing: 'fast', transitions: ['hard cut'],
  captionStyle: 'bold caps', captionAnimation: 'karaoke', effects: ['zoom'],
  musicSync: 'on-beat', colorLook: 'dark', hookStyle: 'verdict',
  structure: ['hook', 'points'], strengths: ['pace'], replicate: ['cuts'],
});

function tempVideo(): string {
  // Batch 85: local video paths are confined to staged creator
  // storage (data/), so the fixture stages there, not in tmp.
  const base = path.join(process.cwd(), 'data', 'test-staging');
  fs.mkdirSync(base, { recursive: true });
  const dir = fs.mkdtempSync(path.join(base, 'proofcut-vid-'));
  const file = path.join(dir, 'ref.mp4');
  fs.writeFileSync(file, Buffer.from([0, 1, 2, 3]));
  return file;
}

describe('batch20b videoLearning Files API wiring', () => {
  it('upload+poll+delete each reserve; success counts exactly the calls made', async () => {
    const budget = createQuotaBudget({ stateFile: null, now: () => DAY });
    const calls: string[] = [];
    let polls = 0;
    const style = await analyzeVideoWithGemini({
      sourceLabel: 'ref',
      filePath: tempVideo(),
      reserveAttempt: () => ({ allowed: true, disclosure: 'counted (fake)' }),
      quotaRemaining: () => 1,
      reserveFilesApiCall: (op) => budget.reserveFilesApiCall(op),
      noteFilesApiRateLimited: () => budget.noteFilesApiRateLimited(),
      filesApiRemaining: () => budget.snapshot().filesApi.remaining,
      filePollIntervalMs: 1,
      clientFactory: () => ({
        models: { generateContent: async () => ({ text: styleJson }) },
        files: {
          upload: async () => { calls.push('upload'); return { uri: 'files/abc', name: 'files/abc' }; },
          get: async () => { calls.push('poll'); polls += 1; return { state: polls >= 2 ? 'ACTIVE' : 'PROCESSING' }; },
          delete: async () => { calls.push('delete'); return {}; },
        },
      }),
    });
    assert.equal(style.patterns.pacing, 'fast');
    assert.deepEqual(calls, ['upload', 'poll', 'poll', 'delete']);
    assert.equal(budget.snapshot().filesApi.spentToday, 4);
    assert.equal(budget.snapshot().totalSpentToday, 0);
  });

  it('denial before upload = no Files call at all, disclosed', async () => {
    const calls: string[] = [];
    await assert.rejects(
      analyzeVideoWithGemini({
        sourceLabel: 'ref',
        filePath: tempVideo(),
        reserveAttempt: () => ({ allowed: true, disclosure: 'counted (fake)' }),
        quotaRemaining: () => 1,
        reserveFilesApiCall: (op) => ({ allowed: false, disclosure: `Files ${op} denied (fake)` }),
        noteFilesApiRateLimited: () => ({ disclosure: 'stopped (fake)' }),
        filesApiRemaining: () => 30,
        clientFactory: () => ({
          models: { generateContent: async () => ({ text: styleJson }) },
          files: {
            upload: async () => { calls.push('upload'); return { uri: 'x', name: 'x' }; },
            get: async () => { calls.push('poll'); return { state: 'ACTIVE' }; },
            delete: async () => { calls.push('delete'); return {}; },
          },
        }),
      }),
      /QUOTA_BUDGET_DENIED|skipped for quota budget/,
    );
    assert.deepEqual(calls, []);
  });

  it('insufficient Files headroom (<3) denies before upload, disclosed', async () => {
    const calls: string[] = [];
    await assert.rejects(
      analyzeVideoWithGemini({
        sourceLabel: 'ref',
        filePath: tempVideo(),
        reserveAttempt: () => ({ allowed: true, disclosure: 'counted (fake)' }),
        quotaRemaining: () => 1,
        reserveFilesApiCall: () => ({ allowed: true, disclosure: 'counted (fake)' }),
        noteFilesApiRateLimited: () => ({ disclosure: 'stopped (fake)' }),
        filesApiRemaining: () => 2,
        clientFactory: () => ({
          models: { generateContent: async () => ({ text: styleJson }) },
          files: {
            upload: async () => { calls.push('upload'); return { uri: 'x', name: 'x' }; },
            get: async () => ({ state: 'ACTIVE' }),
            delete: async () => ({}),
          },
        }),
      }),
      /at least 3/,
    );
    assert.deepEqual(calls, []);
  });

  it('polling is bounded: never-ACTIVE stops at MAX polls and still deletes', async () => {
    const budget = createQuotaBudget({ stateFile: null, now: () => DAY });
    let polls = 0;
    let deletes = 0;
    await assert.rejects(
      analyzeVideoWithGemini({
        sourceLabel: 'ref',
        filePath: tempVideo(),
        reserveAttempt: () => ({ allowed: true, disclosure: 'counted (fake)' }),
        quotaRemaining: () => 1,
        reserveFilesApiCall: (op) => budget.reserveFilesApiCall(op),
        noteFilesApiRateLimited: () => budget.noteFilesApiRateLimited(),
        filesApiRemaining: () => budget.snapshot().filesApi.remaining,
        filePollIntervalMs: 1,
        clientFactory: () => ({
          models: { generateContent: async () => ({ text: styleJson }) },
          files: {
            upload: async () => ({ uri: 'files/x', name: 'files/x' }),
            get: async () => { polls += 1; return { state: 'PROCESSING' }; },
            delete: async () => { deletes += 1; return {}; },
          },
        }),
      }),
      /bounded poll/,
    );
    assert.equal(polls, MAX_FILE_ACTIVE_POLLS);
    assert.equal(deletes, 1, 'cleanup delete still attempted and counted');
    assert.equal(budget.snapshot().filesApi.spentToday, 1 + MAX_FILE_ACTIVE_POLLS + 1);
  });

  it('poll 429 stops lane: no delete attempted on stopped lane, disclosed', async () => {
    const budget = createQuotaBudget({ stateFile: null, now: () => DAY });
    const notes: string[] = [];
    let deletes = 0;
    await assert.rejects(
      analyzeVideoWithGemini({
        sourceLabel: 'ref',
        filePath: tempVideo(),
        reserveAttempt: () => ({ allowed: true, disclosure: 'counted (fake)' }),
        quotaRemaining: () => 1,
        reserveFilesApiCall: (op) => budget.reserveFilesApiCall(op),
        noteFilesApiRateLimited: () => budget.noteFilesApiRateLimited(),
        filesApiRemaining: () => budget.snapshot().filesApi.remaining,
        onFilesApiDisclosure: (n) => notes.push(n),
        filePollIntervalMs: 1,
        clientFactory: () => ({
          models: { generateContent: async () => ({ text: styleJson }) },
          files: {
            upload: async () => ({ uri: 'files/x', name: 'files/x' }),
            get: async () => { throw Object.assign(new Error('429 RESOURCE_EXHAUSTED'), { status: 429 }); },
            delete: async () => { deletes += 1; return {}; },
          },
        }),
      }),
      /429|stopped/,
    );
    assert.equal(deletes, 0, 'no delete call on a 429-stopped lane');
    assert.equal(budget.snapshot().filesApi.stopped, true);
    assert.ok(notes.some((n) => /not attempted: lane stopped by 429/.test(n)));
    // Lane stays stopped for the next attempt today.
    assert.equal(budget.reserveFilesApiCall('upload').allowed, false);
  });

  it('delete denial after success = no delete call, disclosed via sink', async () => {
    const notes: string[] = [];
    let deletes = 0;
    const style = await analyzeVideoWithGemini({
      sourceLabel: 'ref',
      filePath: tempVideo(),
      reserveAttempt: () => ({ allowed: true, disclosure: 'counted (fake)' }),
      quotaRemaining: () => 1,
      reserveFilesApiCall: (op) =>
        op === 'delete'
          ? { allowed: false, disclosure: 'Files delete denied (fake)' }
          : { allowed: true, disclosure: 'counted (fake)' },
      noteFilesApiRateLimited: () => ({ disclosure: 'stopped (fake)' }),
      filesApiRemaining: () => 30,
      onFilesApiDisclosure: (n) => notes.push(n),
      filePollIntervalMs: 1,
      clientFactory: () => ({
        models: { generateContent: async () => ({ text: styleJson }) },
        files: {
          upload: async () => ({ uri: 'files/x', name: 'files/x' }),
          get: async () => ({ state: 'ACTIVE' }),
          delete: async () => { deletes += 1; return {}; },
        },
      }),
    });
    assert.equal(style.patterns.pacing, 'fast');
    assert.equal(deletes, 0);
    assert.ok(notes.some((n) => /48h auto-delete/.test(n)));
  });
});
