/**
 * Batch 12A — sourcing deadline resilience.
 *
 * Live defect (14 Dec 2026): batch 11 live run died JOB_TIMEOUT
 * (600s) at stage 2A, no draft saved; premise YouTube download hung
 * on the googlevideo host, critique spend 0. Per-call timeouts
 * existed but queries x candidates x scenes stacked with no overall
 * deadline.
 *
 * Covers: deadline cap math (premise <=90s child of total <=240s,
 * per-scene YouTube <=60s), per-download timeout =
 * min(existing cap, remaining), host-class circuit breaker on
 * download/search hangs only (ordinary failures keep fallthrough),
 * and fallthrough disclosure into visualFallbackNotes (which the
 * pipeline copies to generationRepairs). All spawn/fetch/vision
 * mocked — no live network, no quota.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import {
  capTimeoutMs,
  createSourcingBudget,
  HOST_CLASS_YOUTUBE_DOWNLOAD,
  hostClassForUrl,
  isDownloadTimeoutError,
  SOURCING_MIN_ATTEMPT_MS,
  SOURCING_PER_SCENE_YOUTUBE_BUDGET_MS,
  SOURCING_PREMISE_BUDGET_MS,
  SOURCING_TOTAL_BUDGET_MS,
} from './sourcingDeadline';
import {
  defaultSpawn,
  searchYouTubeCandidates,
  sourcePremiseClipForHook,
  type SpawnImpl,
} from './videoSourcing';
import { searchOpenverseImages, sourceRealVisualsForScenes } from './stockMedia';
import type { CreatorWorkspace, ReelScene } from '../src/types/studio';

/* ------------------------------------------------------------------ */
/* Deadline cap math                                                   */
/* ------------------------------------------------------------------ */

describe('batch12a sourcing deadline cap math', () => {
  it('budget values: premise 75s inside total 120s, per-scene YouTube 45s (16 Dec)', () => {
    assert.equal(SOURCING_PREMISE_BUDGET_MS, 75_000);
    assert.equal(SOURCING_TOTAL_BUDGET_MS, 120_000);
    assert.equal(SOURCING_PER_SCENE_YOUTUBE_BUDGET_MS, 45_000);
    // Sourcing (240s) + critique floor (22s) ends well before the
    // 600s job watchdog even after ~2min of script stages.
    assert.ok(SOURCING_TOTAL_BUDGET_MS + 22_000 + 120_000 < 600_000);
    assert.ok(SOURCING_PREMISE_BUDGET_MS < SOURCING_TOTAL_BUDGET_MS);
  });

  it('per-call timeout is min(existing cap, remaining budget)', () => {
    let now = 1_000_000;
    const budget = createSourcingBudget({ budgetMs: 90_000, label: 'premise sourcing', now: () => now });
    assert.equal(budget.capTimeoutMs(180_000), 90_000, 'remaining caps the 180s download cap');
    assert.equal(budget.capTimeoutMs(10_000), 10_000, 'existing smaller cap kept');
    now += 80_000;
    assert.equal(budget.remainingMs(), 10_000);
    assert.equal(budget.capTimeoutMs(180_000), 10_000);
    assert.equal(capTimeoutMs(undefined, 180_000), 180_000, 'no budget = existing cap unchanged');
    now += 9_500;
    assert.equal(budget.exhausted(), true, 'under min-attempt remaining = exhausted');
    assert.ok(budget.remainingMs() < SOURCING_MIN_ATTEMPT_MS);
    now += 10_000;
    assert.equal(budget.remainingMs(), 0);
    assert.equal(budget.capTimeoutMs(180_000), 0);
  });

  it('child budget is clamped by the parent deadline and shares the breaker', () => {
    let now = 0;
    const total = createSourcingBudget({ now: () => now });
    now = 80_000; // 40s of 120s total left (16 Dec cap)
    const premise = total.child(SOURCING_PREMISE_BUDGET_MS, 'premise sourcing');
    assert.equal(premise.budgetMs, 40_000, 'premise child cannot outlive the total');
    assert.equal(premise.deadlineAtMs, total.deadlineAtMs);
    const note = premise.trip(HOST_CLASS_YOUTUBE_DOWNLOAD, 'hung');
    assert.match(note ?? '', /circuit breaker/);
    assert.equal(total.isTripped(HOST_CLASS_YOUTUBE_DOWNLOAD), true, 'breaker shared with parent');
    assert.equal(premise.trip(HOST_CLASS_YOUTUBE_DOWNLOAD, 'again'), null, 'trips once, disclosed once');
    assert.equal(total.consumeNotes().length, 1);
    assert.equal(total.consumeNotes().length, 0, 'consumed notes are not repeated');
  });

  it('only hang-class errors trip; ordinary failures do not', () => {
    assert.equal(isDownloadTimeoutError(Object.assign(new Error('x'), { name: 'TimeoutError' })), true);
    assert.equal(isDownloadTimeoutError(Object.assign(new Error('x'), { name: 'AbortError' })), true);
    assert.equal(isDownloadTimeoutError(new Error('HTTP 500 from provider')), false);
    assert.equal(isDownloadTimeoutError(new Error('socket hang up')), false);
    assert.equal(isDownloadTimeoutError(new Error('Downloaded file failed verification')), false);
  });

  it('host classes are narrow: googlevideo != googleapis != stock hosts', () => {
    assert.equal(hostClassForUrl('https://rr1---sn.googlevideo.com/videoplayback'), HOST_CLASS_YOUTUBE_DOWNLOAD);
    assert.equal(hostClassForUrl('https://cdn.pixabay.com/video/x.mp4', 'Pixabay Video'), 'pixabay (cdn.pixabay.com)');
    assert.equal(hostClassForUrl('https://images.example.com/a.jpg', 'Openverse Image'), 'example.com');
    assert.equal(hostClassForUrl('https://live.staticflickr.com/a.jpg', 'Openverse Image'), 'staticflickr.com');
  });

  it('defaultSpawn flags its own timeout kill as timedOut (hang), fast exit is not', async () => {
    const hung = await defaultSpawn(
      process.execPath,
      ['-e', 'setTimeout(() => {}, 5000)'],
      { timeoutMs: 60 }
    );
    assert.equal(hung.timedOut, true);
    const fast = await defaultSpawn(process.execPath, ['-e', 'process.exit(3)'], { timeoutMs: 5_000 });
    assert.equal(fast.code, 3);
    assert.equal(fast.timedOut, false, 'ordinary non-zero exit must not look like a hang');
  });
});

/* ------------------------------------------------------------------ */
/* Premise rung: hang vs ordinary failure vs deadline                  */
/* ------------------------------------------------------------------ */

const FTYP = Buffer.concat([
  Buffer.from([0, 0, 0, 24]),
  Buffer.from('ftypisom'),
  Buffer.alloc(2048, 1),
]);
const HOOK = '5 reasons 40,000 rupees idle';

let wsCounter = 0;
function fakeWorkspace(): { workspace: CreatorWorkspace; cleanup: () => void } {
  wsCounter += 1;
  const id = `test-creator-batch12a-${wsCounter}`;
  return {
    workspace: { id, materials: [] } as unknown as CreatorWorkspace,
    cleanup: () =>
      fs.rmSync(path.resolve(process.cwd(), 'data', 'creators', id), {
        recursive: true,
        force: true,
      }),
  };
}

const threeCandidatesFetch = (onSearch?: () => void) =>
  (async () => {
    onSearch?.();
    return new Response(
      JSON.stringify({
        items: ['vid1', 'vid2', 'vid3'].map((videoId) => ({
          id: { videoId },
          snippet: { title: 'Cash sitting idle in bank passbook', channelTitle: 'Chan' },
        })),
      }),
      { status: 200 }
    );
  }) as unknown as typeof fetch;

function premiseSpawn(
  download: (videoId: string, dest: string) => { code: number; stdout: string; stderr: string; timedOut?: boolean },
  seen?: { downloadTimeouts: Array<number | undefined> }
): SpawnImpl {
  return async (cmd, args, options) => {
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
      seen?.downloadTimeouts.push(options?.timeoutMs);
      const dest = args[tplIdx + 1].replace('.%(ext)s', '.mp4');
      const videoId = /youtube-scene1-(vid\d)/.exec(dest)?.[1] ?? 'vid?';
      return download(videoId, dest);
    }
    return { code: 0, stdout: '', stderr: '' };
  };
}

function writeClip(dest: string) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, FTYP);
  return { code: 0, stdout: '', stderr: '' };
}

async function runPremise(deps: Record<string, unknown>) {
  const { workspace, cleanup } = fakeWorkspace();
  try {
    return await sourcePremiseClipForHook({
      workspace,
      query: 'bank savings inflation passbook phone',
      hookText: HOOK,
      durationSec: 2.5,
      concreteNouns: ['passbook', 'phone'],
      deps: {
        allowYtDlpDownload: false,
        apiKey: 'fake-key',
        premiseFrameSampler: async () => [{ mimeType: 'image/jpeg', dataBase64: 'AAAA' }],
        premiseQuotaSpend: () => ({ allowed: true, disclosure: 'vision lane counted (fake)' }),
        premiseVisionCaller: async () =>
          JSON.stringify({
            match: 'premise',
            relevance: 0.9,
            visibleSubjects: ['passbook'],
            reason: 'shows idle balance',
          }),
        ...deps,
      } as never,
    });
  } finally {
    cleanup();
  }
}

describe('batch12a premise download hang / deadline', () => {
  it('hung premise download trips breaker: remaining candidates never tried, fallthrough disclosed', async () => {
    const seen = { downloadTimeouts: [] as Array<number | undefined> };
    let downloads = 0;
    const result = await runPremise({
      fetchImpl: threeCandidatesFetch(),
      spawnImpl: premiseSpawn(() => {
        downloads += 1;
        return { code: -1, stdout: '', stderr: '', timedOut: true };
      }, seen),
    });
    assert.equal(result.asset, null, 'no premise credit for a hung download');
    assert.equal(downloads, 1, 'breaker stops the candidate stack after the first hang');
    assert.match(result.note, /timed out/);
    assert.match(result.note, /circuit breaker/);
    assert.match(result.note, /fall through to the next rung/);
    // Premise budget (90s) caps the 180s per-download timeout.
    assert.ok((seen.downloadTimeouts[0] ?? Infinity) <= SOURCING_PREMISE_BUDGET_MS);
  });

  it('ordinary download failure keeps fallthrough: next candidate succeeds, no breaker', async () => {
    let downloads = 0;
    const result = await runPremise({
      fetchImpl: threeCandidatesFetch(),
      spawnImpl: premiseSpawn((videoId, dest) => {
        downloads += 1;
        if (videoId === 'vid1') return { code: 1, stdout: '', stderr: 'ERROR: video unavailable' };
        return writeClip(dest);
      }),
    });
    assert.ok(result.asset, result.note);
    assert.equal(downloads, 2, 'ordinary failure tries the next candidate');
    assert.doesNotMatch(result.note, /circuit breaker/);
    assert.equal(result.premiseVerification?.status, 'verified');
  });

  it('per-download timeout = remaining budget when searches ate most of it', async () => {
    let now = 5_000_000;
    const budget = createSourcingBudget({
      budgetMs: SOURCING_PREMISE_BUDGET_MS,
      label: 'premise sourcing',
      now: () => now,
    });
    const seen = { downloadTimeouts: [] as Array<number | undefined> };
    const result = await runPremise({
      sourcingBudget: budget,
      fetchImpl: threeCandidatesFetch(() => {
        now += 65_000; // searches consumed 65s of the 75s premise budget
      }),
      spawnImpl: premiseSpawn((_videoId, dest) => writeClip(dest), seen),
    });
    assert.ok(result.asset, result.note);
    assert.equal(seen.downloadTimeouts[0], 10_000, 'min(60s cap, 10s remaining)');
  });

  it('deadline exhausted before candidates: no download attempted, disclosed', async () => {
    let now = 5_000_000;
    const budget = createSourcingBudget({
      budgetMs: SOURCING_PREMISE_BUDGET_MS,
      label: 'premise sourcing',
      now: () => now,
    });
    let downloads = 0;
    const result = await runPremise({
      sourcingBudget: budget,
      fetchImpl: threeCandidatesFetch(() => {
        now += 95_000; // past the premise deadline
      }),
      spawnImpl: premiseSpawn((_videoId, dest) => {
        downloads += 1;
        return writeClip(dest);
      }),
    });
    assert.equal(result.asset, null);
    assert.equal(downloads, 0, 'no candidate download starts after the deadline');
    assert.match(result.note, /sourcing deadline/);
    assert.match(result.note, /exhausted/);
    assert.match(result.note, /critique budget floor is preserved/);
  });

  it('pre-tripped breaker: premise rung starts no probe/search/download at all', async () => {
    const budget = createSourcingBudget();
    budget.trip(HOST_CLASS_YOUTUBE_DOWNLOAD, 'earlier scene download hung (fake)');
    budget.consumeNotes();
    let spawns = 0;
    let fetches = 0;
    const result = await runPremise({
      sourcingBudget: budget,
      fetchImpl: threeCandidatesFetch(() => { fetches += 1; }),
      spawnImpl: (async () => {
        spawns += 1;
        return { code: 0, stdout: '2026.01.01', stderr: '' };
      }) as SpawnImpl,
    });
    assert.equal(result.asset, null);
    assert.equal(spawns, 0);
    assert.equal(fetches, 0);
    assert.match(result.note, /circuit breaker/);
    assert.match(result.note, /falling through/);
  });

  it('YouTube search now has a timeout and trips its own host class on a hang', async () => {
    const budget = createSourcingBudget();
    let fetches = 0;
    let sawSignal = false;
    const hangingFetch = (async (_url: unknown, init?: { signal?: AbortSignal }) => {
      fetches += 1;
      sawSignal = Boolean(init?.signal);
      throw Object.assign(new Error('The operation timed out'), { name: 'TimeoutError' });
    }) as unknown as typeof fetch;
    const first = await searchYouTubeCandidates({
      query: 'cash idle',
      apiKey: 'fake-key',
      fetchImpl: hangingFetch,
      sourcingBudget: budget,
    });
    assert.equal(sawSignal, true, 'search fetch carries an abort timeout (was unbounded)');
    assert.deepEqual(first.candidates, []);
    assert.match(first.note ?? '', /circuit breaker/);
    const second = await searchYouTubeCandidates({
      query: 'cash idle again',
      apiKey: 'fake-key',
      fetchImpl: hangingFetch,
      sourcingBudget: budget,
    });
    assert.equal(fetches, 1, 'tripped search class is skipped, not re-hung');
    assert.match(second.note ?? '', /circuit breaker/);
    assert.equal(budget.isTripped(HOST_CLASS_YOUTUBE_DOWNLOAD), false, 'search hang does not block downloads');
  });
});

/* ------------------------------------------------------------------ */
/* Stock loop: breaker / ordinary / deadline fallthrough               */
/* ------------------------------------------------------------------ */

const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(1024, 7), Buffer.from([0xff, 0xd9])]) // batch89 EOI tail;

function stockScene(): ReelScene {
  return {
    sceneNumber: 1,
    durationSec: 3,
    visualSourceType: 'licensed_stock',
    visualDescription: 'cash money closeup',
    onScreenCaption: 'idle cash',
    voiceoverLine: 'idle cash loses value',
    soundCue: '',
    safeZoneNote: '',
    concreteNouns: ['cash', 'money'],
  } as ReelScene;
}

function openverseFetch(params: {
  candidates: Array<{ id: string; url: string }>;
  onDownload: (url: string) => Promise<Response>;
  onSearch?: () => void;
  downloadUrls: string[];
}): typeof fetch {
  return (async (input: unknown) => {
    const url = new URL(String(input));
    if (url.hostname === 'commons.wikimedia.org') {
      return new Response(JSON.stringify({ query: { pages: {} } }), { status: 200 });
    }
    if (url.hostname === 'api.openverse.org') {
      params.onSearch?.();
      return new Response(
        JSON.stringify({
          results: params.candidates.map((c) => ({
            id: c.id,
            title: 'Cash money closeup',
            creator: 'Test Creator',
            license: 'by',
            license_version: '4.0',
            foreign_landing_url: `https://example.com/photos/${c.id}`,
            url: c.url,
            thumbnail: c.url,
            tags: [{ name: 'cash' }, { name: 'money' }],
          })),
        }),
        { status: 200 }
      );
    }
    if (url.hostname.includes('pixabay.com')) {
      return new Response(JSON.stringify({ hits: [] }), { status: 200 });
    }
    params.downloadUrls.push(String(input));
    return params.onDownload(String(input));
  }) as unknown as typeof fetch;
}

async function runStock(params: {
  workspaceId: string;
  fetchImpl: typeof fetch;
  sourcingBudget?: ReturnType<typeof createSourcingBudget>;
  videoSourcing?: boolean;
  youtubeRung?: never;
  premiseHook?: { query: string; hookText: string };
  premiseRung?: never;
}) {
  const workspace = { id: params.workspaceId, materials: [] } as unknown as CreatorWorkspace;
  try {
    return await sourceRealVisualsForScenes({
      workspace,
      scenes: [stockScene()],
      reelTitle: 'Savings',
      stockVision: false,
      fetchImpl: params.fetchImpl,
      sourcingBudget: params.sourcingBudget,
      videoSourcing: params.videoSourcing,
      youtubeRung: params.youtubeRung,
      premiseHook: params.premiseHook,
      premiseRung: params.premiseRung,
    });
  } finally {
    fs.rmSync(path.resolve(process.cwd(), 'data', 'creators', params.workspaceId), {
      recursive: true,
      force: true,
    });
  }
}

describe('batch12a stock sourcing breaker / deadline fallthrough', () => {
  it('hung stock download trips its host class: same-host candidate skipped, text card disclosed', async () => {
    const downloadUrls: string[] = [];
    const out = await runStock({
      workspaceId: 'test-ws-12a-stock-hang',
      fetchImpl: openverseFetch({
        candidates: [
          { id: 'a', url: 'https://images.example.com/a.jpg' },
          { id: 'b', url: 'https://images.example.com/b.jpg' },
        ],
        downloadUrls,
        onDownload: async () => {
          throw Object.assign(new Error('The operation timed out'), { name: 'TimeoutError' });
        },
      }),
    });
    assert.equal(downloadUrls.length, 1, 'second same-host candidate not attempted after the hang');
    assert.deepEqual(out.textCardScenes, [1]);
    assert.equal(out.scenes[0].fallbackRung, 'text_card');
    assert.ok(
      out.visualFallbackNotes.some((n) => n.includes('circuit breaker')),
      out.visualFallbackNotes.join(' | ')
    );
    assert.ok(out.visualFallbackNotes.some((n) => n.includes('labelled text card')));
  });

  it('ordinary stock download failure (HTTP 500) tries the next candidate, no breaker', async () => {
    const downloadUrls: string[] = [];
    const out = await runStock({
      workspaceId: 'test-ws-12a-stock-500',
      fetchImpl: openverseFetch({
        candidates: [
          { id: 'a', url: 'https://images.example.com/a.jpg' },
          { id: 'b', url: 'https://images.example.com/b.jpg' },
        ],
        downloadUrls,
        onDownload: async (url) =>
          url.endsWith('/a.jpg')
            ? new Response('nope', { status: 500 })
            : new Response(JPEG, { status: 200, headers: { 'content-type': 'image/jpeg' } }),
      }),
    });
    assert.equal(downloadUrls.length, 2);
    assert.equal(out.fetchedAssets.length, 1);
    assert.deepEqual(out.textCardScenes, []);
    assert.ok(!out.visualFallbackNotes.some((n) => n.includes('circuit breaker')));
  });

  it('total deadline exhausted during search: no download, text card + deadline disclosure', async () => {
    let now = 9_000_000;
    const budget = createSourcingBudget({ now: () => now });
    const downloadUrls: string[] = [];
    const out = await runStock({
      workspaceId: 'test-ws-12a-stock-deadline',
      sourcingBudget: budget,
      fetchImpl: openverseFetch({
        candidates: [{ id: 'a', url: 'https://images.example.com/a.jpg' }],
        downloadUrls,
        onSearch: () => {
          now += SOURCING_TOTAL_BUDGET_MS + 1_000;
        },
        onDownload: async () =>
          new Response(JPEG, { status: 200, headers: { 'content-type': 'image/jpeg' } }),
      }),
    });
    assert.equal(downloadUrls.length, 0, 'no download starts after the total deadline');
    assert.deepEqual(out.textCardScenes, [1]);
    assert.ok(
      out.visualFallbackNotes.some((n) => n.includes('Sourcing deadline')),
      out.visualFallbackNotes.join(' | ')
    );
  });

  it('tripped youtube-download class skips the per-scene YouTube rung entirely', async () => {
    const budget = createSourcingBudget();
    budget.trip(HOST_CLASS_YOUTUBE_DOWNLOAD, 'premise download hung (fake)');
    budget.consumeNotes();
    let rungCalls = 0;
    const downloadUrls: string[] = [];
    const out = await runStock({
      workspaceId: 'test-ws-12a-yt-skip',
      sourcingBudget: budget,
      videoSourcing: true,
      youtubeRung: (async () => {
        rungCalls += 1;
        return { asset: null, note: 'should not run' };
      }) as never,
      fetchImpl: openverseFetch({
        candidates: [],
        downloadUrls,
        onDownload: async () => new Response(JPEG, { status: 200 }),
      }),
    });
    assert.equal(rungCalls, 0, 'rung not entered after its host class hung');
    assert.deepEqual(out.textCardScenes, [1]);
    assert.ok(out.visualFallbackNotes.some((n) => n.includes('YouTube rung skipped')));
  });

  it('premise rung receives a 75s child of the total; YouTube rung a 45s child', async () => {
    const seen: Array<{ label: string; budgetMs: number }> = [];
    const downloadUrls: string[] = [];
    await runStock({
      workspaceId: 'test-ws-12a-child-budgets',
      videoSourcing: true,
      premiseHook: { query: 'cash idle', hookText: HOOK },
      premiseRung: (async (args: { sourcingBudget: { label: string; budgetMs: number } }) => {
        seen.push({ label: args.sourcingBudget.label, budgetMs: args.sourcingBudget.budgetMs });
        return { asset: null, note: 'Scene 1: premise not sourced (fake).' };
      }) as never,
      youtubeRung: (async (args: { sourcingBudget: { label: string; budgetMs: number } }) => {
        seen.push({ label: args.sourcingBudget.label, budgetMs: args.sourcingBudget.budgetMs });
        return { asset: null, note: 'Scene 1: YouTube not sourced (fake).' };
      }) as never,
      fetchImpl: openverseFetch({
        candidates: [],
        downloadUrls,
        onDownload: async () => new Response(JPEG, { status: 200 }),
      }),
    });
    // Scene 1 generic YouTube is skipped after a premise attempt, so
    // only the premise child is observed in that run.
    assert.equal(seen.length, 1);
    assert.equal(seen[0].label, 'premise sourcing');
    assert.ok(seen[0].budgetMs <= SOURCING_PREMISE_BUDGET_MS && seen[0].budgetMs > 65_000);
    // Without a premise attempt, the per-scene YouTube rung receives
    // its own 60s child of the shared total.
    const seenScene: Array<{ label: string; budgetMs: number }> = [];
    await runStock({
      workspaceId: 'test-ws-12a-child-budgets-yt',
      videoSourcing: true,
      youtubeRung: (async (args: { sourcingBudget: { label: string; budgetMs: number } }) => {
        seenScene.push({ label: args.sourcingBudget.label, budgetMs: args.sourcingBudget.budgetMs });
        return { asset: null, note: 'Scene 1: YouTube not sourced (fake).' };
      }) as never,
      fetchImpl: openverseFetch({
        candidates: [],
        downloadUrls: [],
        onDownload: async () => new Response(JPEG, { status: 200 }),
      }),
    });
    assert.equal(seenScene.length, 1);
    assert.match(seenScene[0].label, /YouTube sourcing/);
    assert.ok(
      seenScene[0].budgetMs <= SOURCING_PER_SCENE_YOUTUBE_BUDGET_MS && seenScene[0].budgetMs > 35_000
    );
  });

  it('stock search hang trips its class; later searches skip without fetching', async () => {
    const budget = createSourcingBudget();
    let fetches = 0;
    const hangingFetch = (async () => {
      fetches += 1;
      throw Object.assign(new Error('The operation timed out'), { name: 'TimeoutError' });
    }) as unknown as typeof fetch;
    await assert.rejects(
      searchOpenverseImages('cash', { sourcingBudget: budget, fetchImpl: hangingFetch })
    );
    const second = await searchOpenverseImages('cash again', {
      sourcingBudget: budget,
      fetchImpl: hangingFetch,
    });
    assert.deepEqual(second, []);
    assert.equal(fetches, 1);
    assert.ok(budget.consumeNotes().some((n) => n.includes('circuit breaker')));
  });
});
