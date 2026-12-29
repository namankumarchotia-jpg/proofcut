/**
 * Batch 10 lane A — specific-stake hook field + premise title-match.
 * B9 evidence: thin/generic hook fields (winner "5 reasons your cash is
 * dying", hook 3) and premise sourcing matching no title in either live
 * run. No live provider/quota calls: YouTube fetch, yt-dlp/ffmpeg spawn,
 * vision caller, quota spender and frame sampler are all fakes.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import {
  ensureSpecificStakeHookCandidates,
  hookTournamentPromptBlock,
  isSpecificStakeCandidate,
  runHookTournament,
  type HookCandidate,
} from '../src/lib/hookTournament';
import { assertHookTitleLength } from '../src/lib/hookGuard';
import {
  buildPremiseSearchQueries,
  rankYouTubeCandidates,
  sourcePremiseClipForHook,
  type SpawnImpl,
} from './videoSourcing';
import type { CreatorWorkspace } from '../src/types/studio';

const DETAIL =
  'I kept ₹40,000 in my savings account for a year and it earned almost nothing while prices rose.';

const generic: HookCandidate = {
  id: 'generic',
  text: '5 reasons your cash is dying',
  family: 'number',
  firstSpokenLine: 'Five reasons your cash is dying.',
  firstVisualDescription: 'Hand holds cash beside a phone, camera pushes in.',
};

/* ------------------------------------------------------------------ */
/* Prompt: >=5 candidates, >=2 specific-stake, buyer detail verbatim  */
/* ------------------------------------------------------------------ */

describe('batch10a hook prompt stake field', () => {
  it('count floor is 5 even when caller asks for 3', () => {
    const block = hookTournamentPromptBlock({ topic: 'savings', count: 3 });
    assert.match(block, /GENERATE 5 CANDIDATES/);
    assert.match(block, /AT LEAST 2 of the 5 candidates MUST be specific-stake/);
  });

  it('buyer detail is quoted and stake candidates must use it verbatim', () => {
    const block = hookTournamentPromptBlock({
      topic: 'bank savings lose to inflation',
      count: 5,
      maxTitleChars: 28,
      pointCount: 5,
      buyerDetail: DETAIL,
    });
    assert.ok(block.includes(DETAIL), 'detail quoted in prompt');
    assert.match(block, /AT LEAST 2 of the 5 candidates MUST be specific-stake candidates built from that buyer detail/);
    assert.match(block, /amount, object, or cost verbatim/);
    assert.match(block, /Never invent, round, or extend the buyer's figure/);
    assert.match(block, /HARD maximum 28 characters/);
  });

  it('no buyer detail: stake candidates use placeholders, never invented figures', () => {
    const block = hookTournamentPromptBlock({ topic: 'rent', count: 5 });
    assert.match(block, /AT LEAST 2 of the 5 candidates MUST be specific-stake/);
    assert.match(block, /marked placeholder \(\[YOUR NUMBER:/);
    assert.doesNotMatch(block, /BUYER DETAIL/);
  });

  it('pipeline wires count 5 + buyerDetail + ensure before both tournaments', () => {
    const pipeline = fs.readFileSync(
      path.resolve(process.cwd(), 'server', 'geminiPipeline.ts'),
      'utf8'
    );
    assert.match(pipeline, /hookTournamentPromptBlock\(\{[^}]*count: 5/);
    assert.match(pipeline, /buyerDetail: params\.buyerDetail\?\.trim\(\) \|\| undefined/);
    const ensureCalls = pipeline.match(/ensureSpecificStakeHookCandidates\(providerCandidates/g) ?? [];
    assert.equal(ensureCalls.length, 2, 'ensure runs before in-loop and post-loop tournaments');
  });
});

/* ------------------------------------------------------------------ */
/* ensureSpecificStakeHookCandidates                                   */
/* ------------------------------------------------------------------ */

describe('batch10a ensureSpecificStakeHookCandidates', () => {
  it('generic numbered field is not a stake field', () => {
    assert.equal(isSpecificStakeCandidate(generic), false);
    assert.equal(
      isSpecificStakeCandidate({ ...generic, text: '40,000 idle, losing value' }),
      true
    );
    assert.equal(
      isSpecificStakeCandidate({
        ...generic,
        text: 'Stop holding cash in a zero-yield account',
        firstSpokenLine: 'Stop holding cash in a zero-yield account.',
      }),
      true
    );
  });

  it('injects 2 <=28-char stake candidates from buyer detail only (numbered dropped, 20 Dec)', () => {
    const result = ensureSpecificStakeHookCandidates([generic], {
      buyerDetail: DETAIL,
      maxTitleChars: 28,
      pointCount: 5,
    });
    assert.equal(result.injected.length, 2);
    for (const c of result.injected) {
      assert.ok(c.text.length <= 28, `"${c.text}" is ${c.text.length} chars`);
      // 20 Dec gate: numbered+stake alone is generic-eliminated, so
      // injection ships non-numbered specific stake titles instead.
      assert.doesNotMatch(c.text, /^5 reasons /, 'generic numbered shape not injected');
      // Amount-led or object-led, both from the buyer detail only.
      assert.ok(
        c.text.includes('₹40,000') || /savings/i.test(c.text),
        `buyer stake verbatim: ${c.text}`,
      );
      assert.ok(isSpecificStakeCandidate(c));
      assert.doesNotMatch(c.firstSpokenLine, /\d/, 'spoken line has no digits');
      assert.ok(c.firstSpokenLine.split(/\s+/).length <= 9, 'spoken line <=9 words');
    }
    assert.match(result.note, /derived only from the buyer detail/);
    assert.match(result.note, /Numbered promise dropped/);
    assert.ok(
      result.injected.some((c) => c.text.includes('₹40,000')),
      'at least one injected title carries the buyer amount verbatim',
    );
    assert.match(result.note, /No amount, object, or cost was invented/);
    // Injected candidates beat the B9 generic shape in the tournament
    // under the same title-cap eligibility (injection, not coronation).
    const t = runHookTournament(result.candidates, {
      // 20 Dec gate: buyer detail supplied; injected non-numbered
      // stake titles are not generic and can win.
      buyerDetail: DETAIL,
      eligibility: (c) => {
        try {
          assertHookTitleLength(c.text);
          return { eligible: true };
        } catch (err) {
          return { eligible: false, reason: err instanceof Error ? err.message : 'over cap' };
        }
      },
    });
    assert.notEqual(t.winner.candidate.id, 'generic');
    assert.ok(isSpecificStakeCandidate(t.winner.candidate));
  });

  it('non-numbered injection names amount + cost from the detail', () => {
    const result = ensureSpecificStakeHookCandidates([generic], { buyerDetail: DETAIL });
    assert.equal(result.injected.length, 2);
    assert.equal(result.injected[0].text, '₹40,000 earned nothing');
    assert.ok(result.injected.every((c) => c.text.length <= 28));
  });

  it('field with 2 stake candidates is left alone; 1 stake gets 1 injected', () => {
    const stakeA: HookCandidate = { ...generic, id: 'a', text: '40,000 idle, losing value' };
    const stakeB: HookCandidate = { ...generic, id: 'b', text: 'Stop holding cash, zero-yield' };
    const full = ensureSpecificStakeHookCandidates([generic, stakeA, stakeB], {
      buyerDetail: DETAIL,
      pointCount: 5,
    });
    assert.equal(full.injected.length, 0);
    assert.equal(full.candidates.length, 3);
    const thin = ensureSpecificStakeHookCandidates([generic, stakeA], {
      buyerDetail: DETAIL,
      pointCount: 5,
    });
    assert.equal(thin.injected.length, 1);
  });

  it('never invents: no detail, or detail without stake tokens, injects nothing', () => {
    assert.equal(ensureSpecificStakeHookCandidates([generic], {}).injected.length, 0);
    const vague = ensureSpecificStakeHookCandidates([generic], {
      buyerDetail: 'I have been thinking about money a lot lately and it feels hard.',
    });
    assert.equal(vague.injected.length, 0);
    assert.match(vague.note, /nothing was injected rather than inventing/);
    // A bare year is not an amount.
    const year = ensureSpecificStakeHookCandidates([generic], {
      buyerDetail: 'In 2024 I started thinking about my savings every month.',
    });
    assert.equal(year.injected.length, 0);
  });

  it('rent detail injects its own amount/object/cost, not finance defaults', () => {
    const result = ensureSpecificStakeHookCandidates([generic], {
      buyerDetail: 'My landlord raised the rent to ₹18,000 in March and kept the deposit.',
      pointCount: 5,
    });
    assert.equal(result.injected.length, 2);
    assert.ok(result.injected[0].text.includes('₹18,000'));
    assert.ok(result.injected.every((c) => c.text.length <= 28));
    assert.ok(result.injected.every((c) => !/40,000|savings/.test(c.text)));
  });
});

/* ------------------------------------------------------------------ */
/* Premise search queries + title ranking                              */
/* ------------------------------------------------------------------ */

describe('batch10a buildPremiseSearchQueries', () => {
  const queries = buildPremiseSearchQueries({
    query: 'bank savings inflation passbook phone',
    premiseText: '5 reasons your cash is dying bank savings inflation passbook phone',
    concreteNouns: ['passbook', 'phone'],
  });

  it('tries base, concrete-noun, synonym, and #shorts variants, capped', () => {
    assert.ok(queries[0].startsWith('bank savings inflation passbook phone -podcast'), `batch 13C exclusion-first: ${queries[0]}`);
    assert.ok(queries.includes('bank savings inflation passbook phone'), 'plain base kept as fallback');
    assert.ok(queries.length >= 4 && queries.length <= 5, `queries: ${queries.join(' | ')}`);
    assert.ok(queries.some((q) => q.startsWith('passbook phone')), 'concrete nouns first');
    assert.ok(queries.some((q) => /#shorts/.test(q)), 'shorts variant');
    assert.ok(
      queries.some((q) => /\b(money|idle|yield|account)\b/.test(q) && q !== queries[0]),
      'synonym-expanded variant'
    );
    assert.equal(new Set(queries.map((q) => q.toLowerCase())).size, queries.length, 'deduped');
  });

  it('respects maxQueries and drops token-set duplicates', () => {
    assert.equal(
      buildPremiseSearchQueries({ query: 'rent landlord', premiseText: 'rent landlord', maxQueries: 2 }).length,
      2
    );
    const same = buildPremiseSearchQueries({
      query: 'passbook phone',
      premiseText: 'passbook phone',
      concreteNouns: ['passbook', 'phone'],
    });
    assert.equal(same.filter((q) => q === 'passbook phone').length, 1);
  });
});

describe('batch10a premise title ranking (stem/synonym concepts)', () => {
  const cand = (videoId: string, title: string) => ({
    videoId,
    title,
    channelTitle: 'Chan',
    url: `https://youtube.com/watch?v=${videoId}`,
  });

  it('synonym/stem title matches 2+ premise concepts', () => {
    const ranked = rankYouTubeCandidates(
      [cand('a', 'Cash sitting idle in bank #shorts'), cand('b', 'Cooking pasta at home')],
      'bank savings lose inflation passbook phone'
    );
    assert.equal(ranked.length, 1);
    assert.equal(ranked[0].candidate.videoId, 'a');
    assert.ok(ranked[0].overlap >= 2);
    assert.ok(ranked[0].matched.some((m) => m.includes('~')), 'synonym match disclosed');
  });

  it('one title word cannot satisfy two concepts; threshold unchanged', () => {
    // "cash" alone is one concept however many premise words cluster with it.
    assert.equal(
      rankYouTubeCandidates([cand('a', 'Cash')], 'savings inflation').length,
      0
    );
    assert.equal(
      rankYouTubeCandidates([cand('a', 'Quantum telescope orbit')], 'bank savings inflation').length,
      0
    );
  });
});

/* ------------------------------------------------------------------ */
/* Premise sourcing: multiple queries, vision gate still the gate      */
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
  const id = `test-creator-batch10a-${wsCounter}`;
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

/** Fetch fake: ranked title only for #shorts queries, unrelated otherwise. */
function queryAwareFetch(seen: string[]): typeof fetch {
  let call = 0;
  return (async (url: string) => {
    call += 1;
    const q = decodeURIComponent(new URL(url).searchParams.get('q') ?? '');
    seen.push(q);
    const title = q.includes('#shorts')
      ? 'Cash sitting idle in bank passbook #shorts'
      : `Cooking pasta at home part ${call}`;
    return new Response(
      JSON.stringify({
        items: [{ id: { videoId: `vid${call}` }, snippet: { title, channelTitle: 'Chan' } }],
      }),
      { status: 200 }
    );
  }) as unknown as typeof fetch;
}

const premiseDeps = (over: Record<string, unknown> = {}) => ({
  spawnImpl: fakeSpawn(),
  apiKey: 'fake-key',
  allowYtDlpDownload: false,
  premiseFrameSampler: async () => [{ mimeType: 'image/jpeg', dataBase64: 'AAAA' }],
  premiseQuotaSpend: () => ({ allowed: true, disclosure: 'vision lane counted (fake)' }),
  ...over,
});

describe('batch10a premise sourcing tries expanded queries', () => {
  it('finds title-ranked candidate on a later query; vision-verified credit only', async () => {
    const { workspace, cleanup } = fakeWorkspace();
    const seen: string[] = [];
    try {
      const result = await sourcePremiseClipForHook({
        workspace,
        query: 'bank savings inflation passbook phone',
        hookText: '5 reasons your cash is dying',
        durationSec: 2.5,
        concreteNouns: ['passbook', 'phone'],
        deps: premiseDeps({
          fetchImpl: queryAwareFetch(seen),
          premiseVisionCaller: async () =>
            JSON.stringify({
              match: 'premise',
              relevance: 0.9,
              visibleSubjects: ['passbook', 'bank balance'],
              reason: 'shows idle balance',
            }),
        }),
      });
      assert.ok(seen.length >= 3, `tried multiple queries: ${seen.join(' | ')}`);
      assert.ok(result.asset, result.note);
      assert.equal(result.premiseVerification?.status, 'verified');
      assert.ok(result.asset!.tags?.includes('premise_vision_verified'));
      assert.equal(result.asset!.licence, 'licence unknown');
      assert.match(result.note, /Premise search tried \d+ queries/);
      assert.match(result.note, /title-ranked candidates found via/);
      assert.match(result.note, /licence unknown/);
    } finally {
      cleanup();
    }
  });

  it('expanded-query candidate still dies at the vision gate on mismatch', async () => {
    const { workspace, cleanup } = fakeWorkspace();
    const seen: string[] = [];
    try {
      const result = await sourcePremiseClipForHook({
        workspace,
        query: 'bank savings inflation passbook phone',
        hookText: '5 reasons your cash is dying',
        durationSec: 2.5,
        concreteNouns: ['passbook', 'phone'],
        deps: premiseDeps({
          fetchImpl: queryAwareFetch(seen),
          premiseVisionCaller: async () =>
            JSON.stringify({
              match: 'none',
              relevance: 0.05,
              visibleSubjects: ['felt squirrel'],
              reason: 'animation mismatch',
            }),
        }),
      });
      assert.equal(result.asset, null);
      assert.equal(result.premiseMatch, 'none');
      assert.equal(result.premiseVerification?.status, 'rejected_mismatch');
      assert.match(result.note, /premise clip NOT accepted/);
      assert.match(result.note, /no premise credit claimed/);
      assert.equal(workspace.materials.length, 0);
    } finally {
      cleanup();
    }
  });

  it('no title match on any query: all queries tried, no credit', async () => {
    const { workspace, cleanup } = fakeWorkspace();
    const seen: string[] = [];
    let call = 0;
    const fetchImpl = (async (url: string) => {
      call += 1;
      seen.push(decodeURIComponent(new URL(url).searchParams.get('q') ?? ''));
      return new Response(
        JSON.stringify({
          items: [{
            id: { videoId: `vid${call}` },
            snippet: { title: `Cooking pasta at home part ${call}`, channelTitle: 'Chan' },
          }],
        }),
        { status: 200 }
      );
    }) as unknown as typeof fetch;
    try {
      const result = await sourcePremiseClipForHook({
        workspace,
        query: 'bank savings inflation passbook phone',
        hookText: '5 reasons your cash is dying',
        durationSec: 2.5,
        concreteNouns: ['passbook', 'phone'],
        deps: premiseDeps({ fetchImpl }),
      });
      assert.equal(result.asset, null);
      assert.equal(result.premiseMatch, 'none');
      assert.ok(seen.length >= 4 && seen.length <= 5, `queries tried: ${seen.join(' | ')}`);
      assert.match(result.note, /no YouTube candidate title matched/);
      assert.match(result.note, /Premise search tried/);
      assert.equal(workspace.materials.length, 0);
    } finally {
      cleanup();
    }
  });
});
