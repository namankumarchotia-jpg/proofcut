/**
 * Batch 9 worker A — hook + premise vision verification.
 * No live provider/quota calls: vision caller, quota spender, frame
 * sampler, yt-dlp/ffmpeg spawn and YouTube fetch are all fakes
 * (sampleClipFrames uses local ffmpeg on a lavfi clip only).
 */
import { describe, it } from 'node:test';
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

import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  assertHookIsFresh,
  assertHookTitleLength,
  checkHookTitleLength,
  expandedTopicKeywords,
  hookMatchesTopic,
  hookTitleDisplayLength,
  HOOK_TITLE_MAX_CHARS,
  shortenHookTitle,
} from '../src/lib/hookGuard';
import {
  hookTournamentPromptBlock,
  runHookTournament,
  scoreHookCandidate,
  scoreSpecificStake,
  type HookCandidate,
} from '../src/lib/hookTournament';
import {
  buildPremiseVisionPrompt,
  parsePremiseVisionResponse,
  verifyPremiseFrames,
} from './stockVision';
import {
  sampleClipFrames,
  sourcePremiseClipForHook,
  type SpawnImpl,
} from './videoSourcing';
import { parseProviderHooks } from './hookVariants';
import type { CreatorWorkspace } from '../src/types/studio';

/* ------------------------------------------------------------------ */
/* Freshness guard: synonym/stem widening                              */
/* ------------------------------------------------------------------ */

describe('batch9a freshness guard widening', () => {
  const topic = 'bank savings lose to inflation';

  it('B7 fresher hooks now pass: cash / idle / yield count as topic stake', () => {
    assertHookIsFresh('Stop holding cash in a zero-yield account.', [], topic);
    assertHookIsFresh('I kept 40,000 idle and lost value.', [], topic);
    assert.equal(hookMatchesTopic('cash sitting idle', topic), true);
    const expanded = expandedTopicKeywords(topic);
    for (const w of ['cash', 'idle', 'yield', 'savings']) {
      assert.ok(expanded.includes(w), `expanded keywords include ${w}`);
    }
  });

  it('stems match: save~savings, losing~lose, yields~yield', () => {
    assert.equal(hookMatchesTopic('Save before you spend', 'savings account'), true);
    assert.equal(hookMatchesTopic('Losing value monthly', 'lose to inflation'), true);
    assert.equal(hookMatchesTopic('It yields nothing', 'yield on deposits'), true);
  });

  it('unrelated hook still fails; exemplar similarity still enforced', () => {
    assert.throws(
      () => assertHookIsFresh('Cooking pasta for beginners', [], topic),
      /does not contain a topic keyword/
    );
    const exemplar = 'Stop holding cash in a zero-yield account today';
    assert.throws(
      () => assertHookIsFresh('Stop holding cash in a zero-yield account.', [exemplar], topic),
      /too similar/
    );
  });
});

/* ------------------------------------------------------------------ */
/* Hook title cap (pre-tournament)                                     */
/* ------------------------------------------------------------------ */

describe('batch9a hook title cap', () => {
  it('B7 45-char title fails the 28-char cap; short stake title passes', () => {
    const b7 = '5 reasons your bank savings lose to inflation.';
    assert.equal(hookTitleDisplayLength(b7), 45);
    assert.equal(checkHookTitleLength(b7).length, 1);
    assert.throws(() => assertHookTitleLength(b7), /45 characters on screen \(max 28\)/);
    assert.deepEqual(checkHookTitleLength('40,000 idle, losing value'), []);
    assert.equal(HOOK_TITLE_MAX_CHARS, 28);
  });

  it('display length mirrors rapid-list shortening (count word -> digit)', () => {
    // Raw 30 chars, display "5 reasons your savings lose" = 27.
    assert.equal(hookTitleDisplayLength('Five reasons your savings lose'), 27);
    assert.deepEqual(checkHookTitleLength('Five reasons your savings lose'), []);
  });

  it('over-cap candidate is disqualified pre-tournament and cannot win', () => {
    const generic: HookCandidate = {
      id: 'generic',
      text: '5 reasons your bank savings lose to inflation.',
      family: 'number',
      firstSpokenLine: 'Five reasons your bank savings lose to inflation.',
      firstVisualDescription: 'Hand holds a bank passbook beside a rising grocery bill, camera pushes in.',
    };
    const stake: HookCandidate = {
      id: 'stake',
      text: '40,000 idle, losing value',
      family: 'call_out',
      firstSpokenLine: 'I kept forty thousand idle and lost value.',
      firstVisualDescription: 'Phone screen shows an idle savings balance, hand scrolls.',
    };
    const t = runHookTournament([generic, stake], {
      eligibility: (c) => {
        try {
          assertHookTitleLength(c.text);
          return { eligible: true };
        } catch (err) {
          return { eligible: false, reason: err instanceof Error ? err.message : 'over cap' };
        }
      },
    });
    assert.equal(t.winner.candidate.id, 'stake');
    assert.match(t.reasoning, /Eliminated before ranking/);
    assert.match(t.losers[0].whyLost, /45 characters/);
  });

  it('provider hook variants over the cap are dropped when cap is set', () => {
    const raw = JSON.stringify({
      hooks: ['40,000 idle, losing value', '5 reasons your bank savings lose to inflation'],
    });
    // Batch 38: figures bind to the buyerDetail ledger only.
    const ledger = { hook: '40,000 idle', buyerDetail: 'I kept 40,000 idle across 5 accounts' };
    const capped = parseProviderHooks(raw, { ...ledger, maxTitleChars: 28 });
    assert.deepEqual(capped, ['40,000 idle, losing value']);
    const uncapped = parseProviderHooks(raw, ledger);
    assert.equal(uncapped.length, 2);
  });
});

/* ------------------------------------------------------------------ */
/* Tournament rebalance: specific stake beats generic numbered         */
/* ------------------------------------------------------------------ */

describe('batch9a tournament specific-stake rebalance (reasoned bet, n=small)', () => {
  // B7 field as diagnosed: generic 8.4 beat cash 7.7 / idle 7.3 under
  // batch 6/7 weights; judge hook stayed 4.
  const generic: HookCandidate = {
    id: 'generic',
    text: '5 reasons your bank savings lose to inflation.',
    family: 'number',
    firstSpokenLine: 'Five reasons your bank savings lose to inflation.',
    firstVisualDescription: 'Hand holds a bank passbook beside a rising grocery bill, camera pushes in.',
  };
  const cash: HookCandidate = {
    id: 'cash',
    text: 'Stop holding cash in a zero-yield account.',
    family: 'mistake',
    firstSpokenLine: 'Stop holding cash in a zero-yield account.',
    firstVisualDescription: 'Hand holds cash beside a phone banking app showing a low balance, camera pushes in.',
  };
  const idle: HookCandidate = {
    id: 'idle',
    text: 'I kept 40,000 idle and lost value.',
    family: 'call_out',
    firstSpokenLine: 'I kept forty thousand idle and lost value.',
    firstVisualDescription: 'Phone screen shows an idle savings balance while grocery prices rise beside it, hand scrolls.',
  };

  it('specific-stake hooks now beat the generic numbered hook', () => {
    const t = runHookTournament([generic, cash, idle]);
    assert.equal(t.winner.candidate.id, 'idle');
    const g = t.ranked.find((r) => r.candidate.id === 'generic')!;
    const c = t.ranked.find((r) => r.candidate.id === 'cash')!;
    assert.ok(c.total > g.total, `cash ${c.total} > generic ${g.total}`);
    assert.equal(t.ranked[t.ranked.length - 1].candidate.id, 'generic');
    // The margin is the stake component, disclosed.
    assert.ok(
      t.winner.components.specificStake.score > g.components.specificStake.score
    );
    assert.match(g.components.specificStake.evidence, /generic numbered form discounted/i);
  });

  it('numbered hook naming a concrete stake earns stake credit (form not banned)', () => {
    const numberedStake: HookCandidate = {
      id: 'numbered-stake',
      text: '5 reasons 40,000 sits idle',
      family: 'number',
      firstSpokenLine: 'Five reasons your money sits idle and loses value.',
      firstVisualDescription: 'Hand holds a bank passbook beside a rising grocery bill, camera pushes in.',
    };
    const stake = scoreSpecificStake(numberedStake);
    assert.ok(stake.score >= 1.2, `stake ${stake.score}`);
    assert.match(stake.evidence, /numbered form, but the stake is named/);
    assert.ok(
      scoreHookCandidate(numberedStake).total > scoreHookCandidate(generic).total
    );
  });

  it('list count alone is not an amount; placeholder is disclosed unfilled', () => {
    const countOnly = scoreSpecificStake({
      id: 'x',
      text: '7 tips for better mornings',
      family: 'number',
      firstSpokenLine: 'Seven tips for better mornings.',
      firstVisualDescription: 'Sunrise over a desk, hand opens a notebook.',
    });
    assert.equal(countOnly.score, 0);
    const placeholder = scoreSpecificStake({
      id: 'y',
      text: '[YOUR NUMBER] sat idle',
      family: 'call_out',
      firstSpokenLine: 'My money sat idle for a year.',
      firstVisualDescription: 'Phone balance screen, hand scrolls.',
    });
    assert.match(placeholder.evidence, /placeholder.*unfilled/);
  });

  it('prompt block states the cap + numbered-stake shape when rapid', () => {
    const block = hookTournamentPromptBlock({
      topic: 'savings',
      count: 3,
      maxTitleChars: 28,
      pointCount: 5,
    });
    assert.match(block, /HARD maximum 28 characters/);
    assert.match(block, /disqualified before ranking/);
    assert.match(block, /numbered promise with the number 5/);
    assert.match(block, /specific stake/);
  });
});

/* ------------------------------------------------------------------ */
/* Premise vision verdict parsing                                      */
/* ------------------------------------------------------------------ */

describe('batch9a premise vision verdict', () => {
  it('prompt names concrete nouns and rejects animation/scenery mismatch', () => {
    const prompt = buildPremiseVisionPrompt({
      premiseText: 'bank savings lose to inflation',
      concreteNouns: ['phone', 'passbook', 'digits'],
      frameCount: 3,
    });
    assert.match(prompt, /phone, passbook, digits/);
    assert.match(prompt, /Animation, cartoons, mascots/);
    assert.match(prompt, /Judge ONLY what is actually visible/);
  });

  it('squirrel verdict rejects; passbook verdict accepts; garbage is null', () => {
    const squirrel = parsePremiseVisionResponse(
      JSON.stringify({
        match: 'none',
        relevance: 0.05,
        visibleSubjects: ['felt squirrel', 'green hills'],
        reason: 'animation, no banking subject',
      })
    );
    assert.equal(squirrel?.accepted, false);
    const good = parsePremiseVisionResponse(
      JSON.stringify({
        match: 'premise',
        relevance: 0.9,
        visibleSubjects: ['passbook', 'phone banking app'],
        reason: 'shows savings balance',
      })
    );
    assert.equal(good?.accepted, true);
    assert.equal(parsePremiseVisionResponse('not json'), null);
    assert.equal(parsePremiseVisionResponse('{"match":"premise"}'), null);
    // Below threshold rejects even when match claims premise.
    const weak = parsePremiseVisionResponse(
      JSON.stringify({ match: 'premise', relevance: 0.3, visibleSubjects: [], reason: '' })
    );
    assert.equal(weak?.accepted, false);
  });

  it('verifyPremiseFrames uses injected caller only', async () => {
    let calls = 0;
    const verdict = await verifyPremiseFrames({
      images: [{ mimeType: 'image/jpeg', dataBase64: 'AAAA' }],
      premiseText: 'savings',
      concreteNouns: ['passbook'],
      callModel: async () => {
        calls += 1;
        return JSON.stringify({ match: 'partial', relevance: 0.7, visibleSubjects: ['bank'], reason: 'related' }); // batch 13C: partial floor raised to 0.65
      },
    });
    assert.equal(calls, 1);
    assert.equal(verdict?.accepted, true);
    assert.equal(verdict?.match, 'partial');
  });
});

/* ------------------------------------------------------------------ */
/* Premise sourcing gate (fake spawn/fetch/vision/quota)               */
/* ------------------------------------------------------------------ */

const FTYP = Buffer.concat([
  Buffer.from([0, 0, 0, 24]),
  Buffer.from('ftypisom'),
  Buffer.alloc(2048, 1),
]);

function fakeSpawn(): SpawnImpl {
  return async (cmd, args) => {
    if (args.includes('--version')) {
      return { code: 0, stdout: '2026.01.01', stderr: '' };
    }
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
    // yt-dlp download: -o template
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

function fakeFetch(titles: string[]): typeof fetch {
  return (async () =>
    new Response(
      JSON.stringify({
        items: titles.map((title, i) => ({
          id: { videoId: `vid${i + 1}` },
          snippet: { title, channelTitle: 'Chan' },
        })),
      }),
      { status: 200 }
    )) as unknown as typeof fetch;
}

let wsCounter = 0;
function fakeWorkspace(): { workspace: CreatorWorkspace; cleanup: () => void } {
  wsCounter += 1;
  const id = `test-creator-batch9a-${wsCounter}`;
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

const FAKE_FRAMES = [{ mimeType: 'image/jpeg', dataBase64: 'AAAA' }];
const premiseDeps = (over: Record<string, unknown> = {}) => ({
  spawnImpl: fakeSpawn(),
  fetchImpl: fakeFetch(['Bank savings inflation balance explained']),
  apiKey: 'test-key',
  allowYtDlpDownload: false,
  premiseFrameSampler: async () => FAKE_FRAMES,
  premiseQuotaSpend: () => ({ allowed: true, disclosure: 'vision lane counted (fake)' }),
  ...over,
});

describe('batch9a premise sourcing vision gate', () => {
  it('verified frames accept the clip, tagged + disclosed, 1 quota call', async () => {
    const { workspace, cleanup } = fakeWorkspace();
    let quotaSpends = 0;
    try {
      const result = await sourcePremiseClipForHook({
        workspace,
        query: 'bank savings inflation',
        hookText: '40,000 idle, losing value',
        durationSec: 2.5,
        concreteNouns: ['passbook', 'phone'],
        deps: premiseDeps({
          premiseQuotaSpend: () => {
            quotaSpends += 1;
            return { allowed: true, disclosure: 'vision lane counted (fake)' };
          },
          premiseVisionCaller: async () =>
            JSON.stringify({
              match: 'premise',
              relevance: 0.9,
              visibleSubjects: ['passbook', 'phone'],
              reason: 'shows balance',
            }),
        }),
      });
      assert.ok(result.asset);
      assert.equal(result.premiseVerification?.status, 'verified');
      assert.equal(result.premiseVerification?.callsUsed, 1);
      assert.equal(quotaSpends, 1);
      assert.ok(result.asset!.tags?.includes('premise_vision_verified'));
      assert.match(result.note, /vision-verified against \[passbook, phone\]/);
      assert.equal(workspace.materials.length, 1);
    } finally {
      cleanup();
    }
  });

  it('mismatch (squirrel) rejects candidate, next candidate verified wins', async () => {
    const { workspace, cleanup } = fakeWorkspace();
    let visionCalls = 0;
    try {
      const result = await sourcePremiseClipForHook({
        workspace,
        query: 'bank savings inflation',
        hookText: '40,000 idle, losing value',
        durationSec: 2.5,
        concreteNouns: ['passbook', 'phone', 'digits'],
        deps: premiseDeps({
          fetchImpl: fakeFetch([
            'Bank savings inflation balance cartoon',
            'Bank savings inflation balance passbook',
          ]),
          premiseVisionCaller: async () => {
            visionCalls += 1;
            return visionCalls === 1
              ? JSON.stringify({
                  match: 'none',
                  relevance: 0.05,
                  visibleSubjects: ['felt squirrel', 'green hills'],
                  reason: 'animation mismatch',
                })
              : JSON.stringify({
                  match: 'premise',
                  relevance: 0.85,
                  visibleSubjects: ['passbook'],
                  reason: 'shows passbook',
                });
          },
        }),
      });
      assert.ok(result.asset);
      assert.match(result.asset!.sourcePageUrl ?? '', /vid2/);
      assert.equal(result.premiseVerification?.callsUsed, 2);
      assert.equal(workspace.materials.length, 1);
      // Rejected candidate files removed.
      const mediaDir = path.resolve(
        process.cwd(), 'data', 'creators', workspace.id, 'media'
      );
      assert.equal(
        fs.readdirSync(mediaDir).filter((f) => f.includes('vid1')).length,
        0
      );
    } finally {
      cleanup();
    }
  });

  it('quota capped: verification skipped disclosed, clip NOT shipped', async () => {
    const { workspace, cleanup } = fakeWorkspace();
    let visionCalls = 0;
    try {
      const result = await sourcePremiseClipForHook({
        workspace,
        query: 'bank savings inflation',
        hookText: '40,000 idle, losing value',
        durationSec: 2.5,
        concreteNouns: ['passbook'],
        deps: premiseDeps({
          premiseQuotaSpend: () => ({
            allowed: false,
            disclosure: 'stock vision skipped for quota budget: lane 3/3 used today (fake)',
          }),
          premiseVisionCaller: async () => {
            visionCalls += 1;
            return '{}';
          },
        }),
      });
      assert.equal(result.asset, null);
      assert.equal(visionCalls, 0);
      assert.equal(result.premiseVerification?.status, 'unverified_quota');
      assert.equal(result.premiseVerification?.callsUsed, 0);
      assert.match(result.note, /premise clip NOT accepted/);
      assert.match(result.note, /skipped for quota/);
      assert.match(result.note, /Title-matched-only clip not shipped as verified/);
      assert.equal(workspace.materials.length, 0);
    } finally {
      cleanup();
    }
  });

  it('vision failure / unparseable reply rejects disclosed, never passes', async () => {
    for (const caller of [
      async () => {
        throw new Error('429 quota');
      },
      async () => 'garbage reply',
    ]) {
      const { workspace, cleanup } = fakeWorkspace();
      try {
        const result = await sourcePremiseClipForHook({
          workspace,
          query: 'bank savings inflation',
          hookText: '40,000 idle, losing value',
          durationSec: 2.5,
          deps: premiseDeps({ premiseVisionCaller: caller }),
        });
        assert.equal(result.asset, null);
        assert.equal(result.premiseVerification?.status, 'unverified_unavailable');
        assert.match(result.note, /NOT accepted/);
        assert.equal(workspace.materials.length, 0);
      } finally {
        cleanup();
      }
    }
  });

  it('max 2 vision calls per attempt even with 3 mismatched candidates', async () => {
    const { workspace, cleanup } = fakeWorkspace();
    let visionCalls = 0;
    try {
      const result = await sourcePremiseClipForHook({
        workspace,
        query: 'bank savings inflation',
        hookText: '40,000 idle, losing value',
        durationSec: 2.5,
        deps: premiseDeps({
          fetchImpl: fakeFetch([
            'Bank savings inflation one',
            'Bank savings inflation two',
            'Bank savings inflation three',
          ]),
          premiseVisionCaller: async () => {
            visionCalls += 1;
            return JSON.stringify({
              match: 'none',
              relevance: 0.1,
              visibleSubjects: ['squirrel'],
              reason: 'mismatch',
            });
          },
        }),
      });
      assert.equal(result.asset, null);
      assert.equal(visionCalls, 2);
      assert.equal(result.premiseVerification?.callsUsed, 2);
      assert.match(result.note, /NOT accepted/);
    } finally {
      cleanup();
    }
  });

  it('no scene nouns supplied: derived from premise text, disclosed', async () => {
    const { workspace, cleanup } = fakeWorkspace();
    try {
      const result = await sourcePremiseClipForHook({
        workspace,
        query: 'bank savings inflation passbook',
        hookText: '40,000 idle, losing value',
        durationSec: 2.5,
        deps: premiseDeps({
          premiseVisionCaller: async () =>
            JSON.stringify({
              match: 'partial',
              relevance: 0.7, // batch 13C: partial floor raised to 0.65
              visibleSubjects: ['bank'],
              reason: 'related',
            }),
        }),
      });
      assert.ok(result.asset);
      assert.equal(result.premiseVerification?.nounsDerived, true);
      assert.match(result.note, /nouns derived from premise text/);
      assert.equal(result.premiseMatch, 'partial');
    } finally {
      cleanup();
    }
  });
});

describe('batch9a sampleClipFrames (local ffmpeg only)', () => {
  it('samples jpeg frames from a real clip; empty on missing file', { skip: ffmpegSkip }, async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-batch9a-'));
    const clip = path.join(tmp, 'clip.mp4');
    const { execFileSync } = await import('child_process');
    execFileSync(
      'ffmpeg',
      [
        '-y', '-f', 'lavfi', '-i', 'color=c=blue:s=128x128:d=1:r=10',
        '-c:v', 'libx264', '-pix_fmt', 'yuv420p', clip,
      ],
      { stdio: 'ignore', timeout: 30_000 }
    );
    try {
      const frames = await sampleClipFrames({ filePath: clip, durationSec: 1 });
      assert.ok(frames.length >= 1, `frames ${frames.length}`);
      assert.equal(frames[0].mimeType, 'image/jpeg');
      assert.ok(frames[0].dataBase64.length > 100);
      const none = await sampleClipFrames({
        filePath: path.join(tmp, 'missing.mp4'),
        durationSec: 1,
      });
      assert.deepEqual(none, []);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe('batch9 hook title cap fallback (live finding)', () => {
  it('shortens the exact live 41-char hook under the cap, keeping number+stake', () => {
    const r = shortenHookTitle('5 reasons your bank balance is bleeding.');
    assert.equal(r.changed, true);
    assert.equal(r.fits, true);
    assert.ok(r.text.length <= 28, r.text);
    assert.match(r.text, /^5 /);
    assert.match(r.text, /balance|bank/);
  });
  it('leaves an in-cap hook untouched', () => {
    const r = shortenHookTitle('5 ways savings lose value');
    assert.deepEqual(r, { text: '5 ways savings lose value', changed: false, fits: true });
  });
});
