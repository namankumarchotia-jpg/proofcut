/**
 * Batch 11A — premise vision quota-first + hook visual match.
 * B10 evidence: stake hook shipped over an irrelevant printer after
 * premise vision provider 429 (no retry), judge hook 3; unscored
 * stock could still fill scene 1. No live provider/quota calls:
 * YouTube fetch, yt-dlp/ffmpeg spawn, vision caller, quota spender,
 * frame sampler and retry sleep are all fakes.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import {
  isProvider429Error,
  sourcePremiseClipForHook,
  type SpawnImpl,
} from './videoSourcing';
import { buildHookCardFilter } from './serverRender';
import {
  applyHookCardToScene,
  buildHookCardAssEvents,
  buildHookCardPlan,
  decideHookVisualMatch,
  hookCardLayout,
  hookStakeFigure,
  isHookCardScene,
} from '../src/lib/hookVisualMatch';
import type { CreatorWorkspace } from '../src/types/studio';

const HOOK = '5 reasons 40,000 rupees idle';

/* ------------------------------------------------------------------ */
/* Hook visual match decision                                          */
/* ------------------------------------------------------------------ */

describe('batch11a hook visual match decision', () => {
  it('unscored stock on scene 1 becomes a hook card (unknown is not a match)', () => {
    const d = decideHookVisualMatch({
      hookText: HOOK,
      premiseAttempted: true,
      scene1: { visualSourceType: 'licensed_stock', fallbackRung: 'candidate' },
    });
    assert.equal(d.kind, 'hook_card');
    if (d.kind === 'hook_card') {
      assert.equal(d.plan.stakeFigure, '40,000');
      assert.match(d.note, /vision-unscored/);
      assert.match(d.note, /no stock\/premise credit/);
    }
  });

  it('generic YouTube footage unscored becomes a hook card (B10 printer case)', () => {
    const d = decideHookVisualMatch({
      hookText: HOOK,
      premiseAttempted: true,
      scene1: { visualSourceType: 'stock_fallback', fallbackRung: 'youtube' },
    });
    assert.equal(d.kind, 'hook_card');
  });

  it('low vision relevance stock becomes a hook card; threshold stock keeps', () => {
    const low = decideHookVisualMatch({
      hookText: HOOK,
      premiseAttempted: false,
      scene1: { visualSourceType: 'licensed_stock', fallbackRung: 'candidate', visionRelevance: 0.2 },
    });
    assert.equal(low.kind, 'hook_card');
    const ok = decideHookVisualMatch({
      hookText: HOOK,
      premiseAttempted: false,
      scene1: { visualSourceType: 'licensed_stock', fallbackRung: 'candidate', visionRelevance: 0.45 },
    });
    assert.equal(ok.kind, 'keep');
    if (ok.kind === 'keep') {
      assert.equal(ok.scoreSource, 'stock_vision');
      assert.match(ok.note, /not the hook stake directly/);
    }
  });

  it('vision-verified premise keeps with no second call; unverified premise cards', () => {
    const verified = decideHookVisualMatch({
      hookText: HOOK,
      premiseAttempted: true,
      scene1: { visualSourceType: 'stock_fallback', fallbackRung: 'premise_youtube' },
      premiseVisionVerified: true,
      premiseRelevance: 0.9,
    });
    assert.equal(verified.kind, 'keep');
    if (verified.kind === 'keep') assert.equal(verified.scoreSource, 'premise_vision');
    const unverified = decideHookVisualMatch({
      hookText: HOOK,
      premiseAttempted: true,
      scene1: { visualSourceType: 'stock_fallback', fallbackRung: 'premise_youtube' },
      premiseVisionVerified: false,
    });
    assert.equal(unverified.kind, 'hook_card');
  });

  it('declared creator, proof card and text card keep; lone markers card', () => {
    // FLIP (batch46): a lone marker string used to keep footage;
    // declarations (pipeline evidence) are now required.
    for (const [scene1, declared] of [
      [{ visualSourceType: 'creator_original', fallbackRung: 'creator' },
        { creatorMaterialDeclared: true }],
      [{ visualSourceType: 'proof_card', fallbackRung: 'proof_card' },
        { proofCardDeclared: true }],
      [{ visualSourceType: 'text_card', fallbackRung: 'text_card', visualIntent: 'textCard' },
        { textCardDeclared: true }],
    ] as const) {
      const d = decideHookVisualMatch({
        hookText: HOOK, premiseAttempted: true, scene1, ...declared,
      });
      assert.equal(d.kind, 'keep', JSON.stringify(scene1));
      const lone = decideHookVisualMatch({
        hookText: HOOK, premiseAttempted: true, scene1,
      });
      assert.equal(lone.kind, 'hook_card', `lone marker ${JSON.stringify(scene1)}`);
    }
  });

  it('applyHookCardToScene clears the footage binding, keeps speech fields', () => {
    const plan = buildHookCardPlan(HOOK, 'test reason');
    const scene = applyHookCardToScene(
      {
        sceneNumber: 1,
        visualSourceType: 'licensed_stock',
        fallbackRung: 'candidate',
        visualAssetId: 'asset-1',
        visionRelevance: 0.1,
        voiceoverLine: 'Five reasons your money sits idle.',
        onScreenCaption: HOOK,
      },
      plan,
    );
    assert.equal(scene.visualSourceType, 'text_card');
    assert.equal(scene.visualAssetId, undefined);
    assert.equal(scene.visionRelevance, undefined);
    assert.equal(scene.voiceoverLine, 'Five reasons your money sits idle.');
    assert.ok(isHookCardScene(scene));
  });
});

/* ------------------------------------------------------------------ */
/* Hook card plan: verbatim only                                       */
/* ------------------------------------------------------------------ */

describe('batch11a hook card plan', () => {
  it('stake figure is verbatim; list count is not the stake', () => {
    assert.equal(hookStakeFigure(HOOK), '40,000');
    assert.equal(hookStakeFigure('5 reasons your cash is dying'), null);
    assert.equal(hookStakeFigure('Your ₹40,000 earned 1,600'), '₹40,000');
    assert.equal(hookStakeFigure('Rent ate 38% of my pay'), '38%');
  });

  it('lines preserve every hook word in order', () => {
    const plan = buildHookCardPlan(HOOK, 'r');
    assert.equal(plan.lines.join(' '), HOOK);
    assert.equal(plan.hookText, HOOK);
  });

  it('layout stays above the subtitle band and inside the frame', () => {
    const plan = buildHookCardPlan(HOOK, 'r');
    const layout = hookCardLayout(1080, 1920, plan);
    assert.ok(layout.paper.y > 0);
    assert.ok(layout.paper.y + layout.paper.h <= Math.floor(1920 * 0.855));
    assert.ok(layout.paper.x >= 0 && layout.paper.x + layout.paper.w <= 1080);
    assert.equal(layout.lineYs.length, plan.lines.length);
  });

  it('ASS events carry figure + lines, escaped, no invented text', () => {
    const plan = buildHookCardPlan('5 reasons {40,000} rupees idle', 'r');
    const events = buildHookCardAssEvents({ plan, startSec: 0, endSec: 2.5, width: 1080, height: 1920 });
    assert.ok(events.length >= 2);
    assert.ok(events.join('\n').includes('40,000'));
    assert.ok(!events.join('\n').includes('{40,000}'));
  });

  it('render filter is plain paper/rule drawbox, no gradient chrome', () => {
    const plan = buildHookCardPlan(HOOK, 'r');
    const filter = buildHookCardFilter({ width: 1080, height: 1920, durationSec: 2.5, plan });
    assert.match(filter, /drawbox/);
    assert.match(filter, /0xF4EFE6/);
    assert.match(filter, /0xC8A165/);
    assert.doesNotMatch(filter, /gradient|geq|haldclut/i);
  });
});

/* ------------------------------------------------------------------ */
/* Premise vision 429 discipline (mocked providers)                    */
/* ------------------------------------------------------------------ */

const FTYP = Buffer.concat([
  Buffer.from([0, 0, 0, 24]),
  Buffer.from('ftypisom'),
  Buffer.alloc(2048, 1),
]);

function fakeSpawn(): SpawnImpl {
  return async (cmd, args) => {
    if (args.includes('--version')) return { code: 0, stdout: '2026.01.01', stderr: '' };
    if (cmd === 'ffprobe') {
      const file = args[args.length - 1];
      return { code: 0, stdout: file.includes('-trim') ? '2.5' : '30', stderr: '' };
    }
    if (cmd === 'ffmpeg') {
      const out = args[args.length - 1];
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, FTYP);
      return { code: 0, stdout: '', stderr: '' };
    }
    const tplIdx = args.indexOf('-o');
    if (tplIdx >= 0) {
      const dest = args[tplIdx + 1].replace('.%(ext)s', '.mp4');
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, FTYP);
      return { code: 0, stdout: '', stderr: '' };
    }
    return { code: 0, stdout: '', stderr: '' };
  };
}

let wsCounter = 0;
function fakeWorkspace(): { workspace: CreatorWorkspace; cleanup: () => void } {
  wsCounter += 1;
  const id = `test-creator-batch11a-${wsCounter}`;
  const workspace = { id, materials: [] } as unknown as CreatorWorkspace;
  return {
    workspace,
    cleanup: () =>
      fs.rmSync(path.resolve(process.cwd(), 'data', 'creators', id), {
        recursive: true,
        force: true,
      }),
  };
}

const rankedFetch = (async () =>
  new Response(
    JSON.stringify({
      items: [
        {
          id: { videoId: 'vid1' },
          snippet: { title: 'Cash sitting idle in bank passbook', channelTitle: 'Chan' },
        },
      ],
    }),
    { status: 200 },
  )) as unknown as typeof fetch;

const VERDICT_OK = JSON.stringify({
  match: 'premise',
  relevance: 0.9,
  visibleSubjects: ['passbook', 'bank balance'],
  reason: 'shows idle balance',
});

function premiseDeps(over: Record<string, unknown> = {}) {
  const sleeps: number[] = [];
  const deps = {
    spawnImpl: fakeSpawn(),
    fetchImpl: rankedFetch,
    apiKey: 'test-key',
    allowYtDlpDownload: false,
    premiseFrameSampler: async () => [{ mimeType: 'image/jpeg', dataBase64: 'AAAA' }],
    premiseQuotaSpend: () => ({ allowed: true, disclosure: 'vision lane counted (fake)' }),
    premiseSleep: async (ms: number) => {
      sleeps.push(ms);
    },
    premiseRetryDelayMs: 1234,
    ...over,
  };
  return { deps, sleeps };
}

async function runPremise(deps: Record<string, unknown>) {
  const { workspace, cleanup } = fakeWorkspace();
  try {
    const result = await sourcePremiseClipForHook({
      workspace,
      query: 'bank savings inflation passbook phone',
      hookText: HOOK,
      durationSec: 2.5,
      concreteNouns: ['passbook', 'phone'],
      deps: deps as never,
    });
    return { result, workspace };
  } finally {
    cleanup();
  }
}

describe('batch11a premise vision 429 discipline (batch 18: 429 never retries)', () => {
  it('429 detection covers status, RESOURCE_EXHAUSTED and rate limit text', () => {
    assert.ok(isProvider429Error(Object.assign(new Error('x'), { status: 429 })));
    assert.ok(isProvider429Error(new Error('RESOURCE_EXHAUSTED: quota')));
    assert.ok(isProvider429Error(new Error('429 Too Many Requests')));
    assert.ok(!isProvider429Error(new Error('socket hang up')));
  });

  it('batch 18: 429 never retries — one attempt, no credit, disclosed', async () => {
    let calls = 0;
    let spends = 0;
    const { deps, sleeps } = premiseDeps({
      premiseQuotaSpend: () => {
        spends += 1;
        return { allowed: true, disclosure: 'vision lane counted (fake)' };
      },
      premiseVisionCaller: async () => {
        calls += 1;
        throw Object.assign(new Error('429 RESOURCE_EXHAUSTED'), { status: 429 });
      },
    });
    const { result, workspace } = await runPremise(deps);
    assert.equal(result.asset, null);
    assert.equal(calls, 1, '429 earns no retry on any key/model');
    assert.equal(spends, 1, 'the single attempt was counted before the call');
    assert.equal(sleeps.length, 0, 'no backoff sleep — no retry exists');
    assert.equal(result.premiseVerification?.status, 'unverified_unavailable');
    assert.equal(result.premiseVerification?.retriedAfter429, false);
    assert.equal(result.premiseVerification?.providerAttempts, 1);
    assert.match(result.premiseVerification?.reason ?? '', /429.*no retry/);
    assert.match(result.note, /no premise credit claimed/);
    assert.equal(workspace.materials.length, 0);
  });

  it('quota exhausted before first call: provider never called, no credit', async () => {
    let calls = 0;
    const { deps } = premiseDeps({
      premiseQuotaSpend: () => ({ allowed: false, disclosure: 'vision lane capped (fake)' }),
      premiseVisionCaller: async () => {
        calls += 1;
        return VERDICT_OK;
      },
    });
    const { result } = await runPremise(deps);
    assert.equal(result.asset, null);
    assert.equal(calls, 0);
    assert.equal(result.premiseVerification?.status, 'unverified_quota');
    assert.equal(result.premiseVerification?.providerAttempts, 0);
  });

  it('non-429 failure is not retried', async () => {
    let calls = 0;
    const { deps, sleeps } = premiseDeps({
      premiseVisionCaller: async () => {
        calls += 1;
        throw new Error('socket hang up');
      },
    });
    const { result } = await runPremise(deps);
    assert.equal(result.asset, null);
    assert.equal(calls, 1);
    assert.equal(sleeps.length, 0);
    assert.equal(result.premiseVerification?.retriedAfter429, false);
  });

  it('mismatch verdict is not retried and hook match records the rejection', async () => {
    let calls = 0;
    const { deps } = premiseDeps({
      premiseVisionCaller: async () => {
        calls += 1;
        return JSON.stringify({
          match: 'none',
          relevance: 0.05,
          visibleSubjects: ['printer'],
          reason: 'unrelated office equipment',
        });
      },
    });
    const { result } = await runPremise(deps);
    assert.equal(result.asset, null);
    assert.equal(calls, 1);
    assert.equal(result.premiseVerification?.status, 'rejected_mismatch');
    assert.equal(result.premiseVerification?.hookVisualMatch?.accepted, false);
  });
});
