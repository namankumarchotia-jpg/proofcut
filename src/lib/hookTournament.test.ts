import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  HOOK_TOURNAMENT_WEIGHTS,
  hookTournamentPromptBlock,
  runHookTournament,
  scoreHookCandidate,
  scoreVisualMatch,
  type HookCandidate,
} from './hookTournament';

// Synthetic candidates for a savings topic. The specific curiosity hook
// must beat the generic number hook — that inversion is the lane's point.
const CANDIDATES: HookCandidate[] = [
  {
    id: 'num',
    text: '7 reasons your savings lose value',
    family: 'number',
    firstSpokenLine: 'Seven reasons your savings are losing value.',
    firstVisualDescription: 'Person sitting at a desk looking at a laptop.',
  },
  {
    id: 'cur',
    text: 'Rent hike vs bank interest',
    family: 'curiosity',
    firstSpokenLine: "Why did your landlord's rent hike beat your bank interest?",
    firstVisualDescription:
      'Hand tears a rent receipt in close-up, passbook open beside it, camera pushes in.',
  },
  {
    id: 'greet',
    text: 'Welcome to my channel',
    family: 'relatable',
    firstSpokenLine: 'Hey guys, welcome back to my channel, today we will talk about savings.',
    firstVisualDescription: 'Creator smiling at camera in a room.',
  },
  {
    id: 'hype',
    text: 'Unlock your financial potential',
    family: 'transformation',
    firstSpokenLine: "Most people don't know this game changer for money.",
    firstVisualDescription: 'Stock chart going up on a screen.',
  },
];

describe('hookTournament — ranking', () => {
  it('specific curiosity hook beats generic number hook', () => {
    const t = runHookTournament(CANDIDATES);
    assert.equal(t.winner.candidate.id, 'cur');
    assert.equal(t.ranked[0].candidate.id, 'cur');
    const num = t.ranked.find((r) => r.candidate.id === 'num')!;
    assert.ok(t.winner.total > num.total, `${t.winner.total} vs ${num.total}`);
    // The margin comes from originality, disclosed in the reasoning.
    assert.ok(
      t.winner.components.originality.score > num.components.originality.score
    );
    assert.match(t.reasoning, /Rent hike vs bank interest/);
    assert.match(t.reasoning, /originality/);
  });

  it('greeting and hype hooks finish last with named failures', () => {
    const t = runHookTournament(CANDIDATES);
    const ids = t.ranked.map((r) => r.candidate.id);
    // 19 Dec gate: the generic number hook is eliminated before
    // ranking and finishes behind every eligible candidate.
    assert.deepEqual(ids.slice(1, 3).sort(), ['greet', 'hype']);
    assert.equal(ids[3], 'num');
    assert.equal(t.ranked[3].eligibility.eligible, false);
    assert.equal(t.ranked[3].genericHook.generic, true);
    const greet = t.losers.find((l) => l.scored.candidate.id === 'greet')!;
    assert.match(greet.whyLost, /Four-mistake failures:.*delay/);
    const hype = t.losers.find((l) => l.scored.candidate.id === 'hype')!;
    assert.match(hype.whyLost, /stock phrase/);
  });

  it('every loser gets a why-they-lost with component gaps', () => {
    const t = runHookTournament(CANDIDATES);
    assert.equal(t.losers.length, CANDIDATES.length - 1);
    for (const loser of t.losers) {
      assert.match(loser.whyLost, /Scored [\d.]+\/10 vs winner [\d.]+\/10/);
      assert.match(loser.whyLost, /Lost ground on:/);
    }
  });

  it('component scores sum to the total and stay within maxima', () => {
    for (const c of CANDIDATES) {
      const s = scoreHookCandidate(c);
      const sum = Object.values(s.components).reduce((acc, comp) => acc + comp.score, 0);
      assert.ok(Math.abs(sum - s.total) <= 0.3, `${c.id}: ${sum} vs ${s.total}`);
      for (const comp of Object.values(s.components)) {
        assert.ok(comp.score >= 0 && comp.score <= comp.max);
        assert.ok(comp.evidence.length > 10);
      }
      assert.ok(s.total >= 0 && s.total <= 10);
    }
  });

  it('is deterministic, including order', () => {
    const a = runHookTournament(CANDIDATES);
    const b = runHookTournament(CANDIDATES);
    assert.deepEqual(
      a.ranked.map((r) => [r.candidate.id, r.total]),
      b.ranked.map((r) => [r.candidate.id, r.total])
    );
    assert.equal(a.reasoning, b.reasoning);
  });

  it('breaks exact ties deterministically and discloses the rung', () => {
    const twin = (id: string): HookCandidate => ({
      id,
      text: 'Rent hike vs bank interest',
      family: 'curiosity',
      firstSpokenLine: "Why did your landlord's rent hike beat your bank interest?",
      firstVisualDescription: 'Hand tears a rent receipt in close-up, camera pushes in.',
    });
    const t = runHookTournament([twin('zeta'), twin('alpha'), twin('mid')]);
    assert.equal(t.winner.candidate.id, 'alpha');
    assert.match(t.reasoning, /tie-break/);
    // Input order must not change the winner.
    const reversed = runHookTournament([twin('mid'), twin('alpha'), twin('zeta')]);
    assert.equal(reversed.winner.candidate.id, 'alpha');
  });
});

describe('hookTournament — field size honesty', () => {
  it('warns when fewer than 3 candidates compete', () => {
    const t = runHookTournament(CANDIDATES.slice(0, 2));
    assert.match(t.warning ?? '', /3\+/);
    const single = runHookTournament(CANDIDATES.slice(1, 2));
    assert.match(single.reasoning, /no tournament ran/);
    assert.equal(single.losers.length, 0);
  });

  it('throws on an empty field instead of inventing a winner', () => {
    assert.throws(() => runHookTournament([]), /at least one candidate/);
  });

  it('missing channels are penalised through the brain audits', () => {
    const bare = scoreHookCandidate({
      id: 'bare',
      text: '',
      family: 'curiosity',
      firstSpokenLine: '',
      firstVisualDescription: '',
    });
    assert.ok(bare.stackIssues.some((i) => i.severity === 'fail'));
    assert.ok(bare.total < 3, `bare total ${bare.total}`);
  });
});

describe('hookTournament prompt block', () => {
  it('demands different families, complete units, and honesty', () => {
    const block = hookTournamentPromptBlock({ topic: 'savings accounts' });
    assert.match(block, /GENERATE 5 CANDIDATES/);
    assert.match(block, /DIFFERENT hook family/);
    assert.match(block, /firstSpokenLine/);
    assert.match(block, /firstVisualDescription/);
    assert.match(block, /never invent a number/i);
    assert.match(block, /\[YOUR NUMBER:/);
    assert.match(block, /most people don't know/);
  });

  it('respects count floor and custom families', () => {
    const block = hookTournamentPromptBlock({
      topic: 'rent',
      count: 2,
      families: ['enemy', 'paradox'],
    });
    // Batch 10: floor is 5 — B9's thin field made the winner a default.
    assert.match(block, /GENERATE 5 CANDIDATES/);
    assert.match(block, /enemy, paradox/);
  });
});

// Batch 6 reweighting fixtures. Evidence base is thin (hook 2 -> 3 across
// two single-reel critiques); these tests pin the intended ranking
// behaviour of the bet, not a proven retention effect.
describe('hookTournament — batch 6 weights + premise/visual match', () => {
  it('weights sum to 10; batch 9 specificStake funded by form trims', () => {
    const sum = Object.values(HOOK_TOURNAMENT_WEIGHTS).reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(sum - 10) < 1e-9, `weights sum ${sum}`);
    assert.equal(HOOK_TOURNAMENT_WEIGHTS.originality, 2.2); // batch 6 trim from 3.0
    assert.equal(HOOK_TOURNAMENT_WEIGHTS.visualMatch, 1.0); // batch 6
    // Batch 9 (reasoned bet, n=small): stake is joint-heaviest term,
    // form components trimmed so generic numbered hooks stop winning
    // on shape alone (B7: generic 8.4 beat specific-stake 7.7/7.3).
    assert.equal(HOOK_TOURNAMENT_WEIGHTS.specificStake, 1.7);
    assert.equal(HOOK_TOURNAMENT_WEIGHTS.hookStack, 1.0);
    assert.equal(HOOK_TOURNAMENT_WEIGHTS.fourMistake, 1.3);
    assert.equal(HOOK_TOURNAMENT_WEIGHTS.firstSecond, 1.3);
    assert.equal(HOOK_TOURNAMENT_WEIGHTS.hookScore, 0.8);
    assert.equal(HOOK_TOURNAMENT_WEIGHTS.triggers, 0.7);
    assert.ok(
      HOOK_TOURNAMENT_WEIGHTS.specificStake >
        HOOK_TOURNAMENT_WEIGHTS.fourMistake
    );
  });

  const premiseBase: HookCandidate = {
    id: 'premise',
    text: 'Rent hike vs bank interest',
    family: 'premise_clip',
    firstSpokenLine: "Why did your landlord's rent hike beat your bank interest?",
    firstVisualDescription:
      'Hand tears a rent receipt in close-up, passbook open beside it, camera pushes in.',
  };

  it('premise_clip earns the full visual-match term only with a sourced premise clip', () => {
    const sourced = scoreHookCandidate({
      ...premiseBase,
      premiseClip: {
        clipDescription: 'Tenant tears rent receipt beside passbook',
        match: 'premise',
        licence: 'CC-BY 4.0',
      },
    });
    assert.equal(sourced.components.visualMatch.score, 1.0);
    assert.match(sourced.components.visualMatch.evidence, /shows the premise/);
    assert.match(sourced.components.visualMatch.evidence, /licence recorded as CC-BY 4\.0/);

    const unsourced = scoreHookCandidate(premiseBase);
    assert.equal(unsourced.components.visualMatch.score, 0.2);
    assert.match(unsourced.components.visualMatch.evidence, /no sourced clip attached/);
    assert.ok(sourced.total > unsourced.total);
  });

  it('described visual caps below a sourced clip; wrong clip scores worst', () => {
    const described = scoreVisualMatch({ ...premiseBase, family: 'curiosity' });
    assert.equal(described.score, 0.6);
    assert.match(described.evidence, /no sourced clip/);
    const wrong = scoreVisualMatch({
      ...premiseBase,
      premiseClip: { clipDescription: 'Beach sunset drone shot', match: 'none' },
    });
    assert.equal(wrong.score, 0.1);
    assert.match(wrong.evidence, /does not show the premise/);
    // Missing licence is disclosed, never implied clean.
    assert.match(wrong.evidence, /licence not recorded — do not treat as licensed/);
    const partial = scoreVisualMatch({
      ...premiseBase,
      premiseClip: { clipDescription: 'Rent receipt on a desk', match: 'partial', licence: 'CC0 1.0' },
    });
    assert.equal(partial.score, 0.6);
  });

  it('sourced premise clip beats the same hook described-only in a tournament', () => {
    const t = runHookTournament([
      { ...premiseBase, id: 'described', family: 'curiosity' },
      {
        ...premiseBase,
        id: 'sourced',
        premiseClip: {
          clipDescription: 'Tenant tears rent receipt beside passbook',
          match: 'premise',
          licence: 'CC-BY 4.0',
        },
      },
      CANDIDATES[0],
    ]);
    assert.equal(t.winner.candidate.id, 'sourced');
    const loser = t.losers.find((l) => l.scored.candidate.id === 'described')!;
    assert.match(loser.whyLost, /premise\/visual match/);
  });

  it('first-second clarity beats a delayed, static hook of equal originality', () => {
    const clear: HookCandidate = {
      id: 'clear',
      text: 'Your rent rose faster than interest',
      family: 'call_out',
      firstSpokenLine: 'Your rent rose faster than your bank interest.',
      firstVisualDescription: 'Hand tears a rent receipt in close-up, camera pushes in on the new amount.',
    };
    const delayed: HookCandidate = {
      id: 'delayed',
      text: 'The passbook paradox nobody prices',
      family: 'paradox',
      firstSpokenLine: 'Before we begin, consider what the passbook paradox implies eventually.',
      firstVisualDescription: 'Person sitting at a desk.',
    };
    const t = runHookTournament([delayed, clear, CANDIDATES[0]]);
    assert.equal(t.winner.candidate.id, 'clear');
    const clearScored = t.ranked.find((r) => r.candidate.id === 'clear')!;
    const delayedScored = t.ranked.find((r) => r.candidate.id === 'delayed')!;
    assert.ok(
      clearScored.components.firstSecond.score + clearScored.components.fourMistake.score >
        delayedScored.components.firstSecond.score + delayedScored.components.fourMistake.score
    );
  });

  it('prompt block forbids claiming premise_clip without a sourced clip', () => {
    const block = hookTournamentPromptBlock({ topic: 'rent' });
    assert.match(block, /Only claim the premise_clip family when a real sourced clip/);
    assert.match(block, /SHOW the premise in frame one/);
  });
});

describe('hookTournament — batch 7 freshness by construction', () => {
  it('a higher-scoring stale candidate is disqualified before ranking and cannot win', () => {
    const staleWinner: HookCandidate = {
      id: 'stale',
      text: 'Rent hike vs bank interest',
      family: 'curiosity',
      firstSpokenLine: "Why did your landlord's rent hike beat your bank interest?",
      firstVisualDescription: 'Hand tears a rent receipt in close-up, passbook open beside it, camera pushes in.',
    };
    const fresh: HookCandidate = {
      id: 'fresh',
      text: 'Savings lose to inflation',
      family: 'number',
      firstSpokenLine: 'Your savings lose to inflation every single month.',
      firstVisualDescription: 'Passbook balance beside a rising grocery bill, hand points at both.',
    };
    const t = runHookTournament([staleWinner, fresh], {
      eligibility: (candidate) =>
        candidate.id === 'stale'
          ? { eligible: false, reason: 'copies a style exemplar' }
          : { eligible: true },
    });
    assert.equal(t.winner.candidate.id, 'fresh');
    assert.equal(t.ranked[0].candidate.id, 'fresh');
    assert.equal(t.ranked[1].eligibility.eligible, false);
    assert.match(t.reasoning, /Eliminated before ranking/);
    assert.match(t.losers[0].whyLost, /Disqualified before ranking/);
  });

  it('throws honestly when every candidate fails the guard', () => {
    assert.throws(
      () => runHookTournament(CANDIDATES, { eligibility: () => ({ eligible: false, reason: 'stale' }) }),
      /no freshness-eligible candidate/
    );
  });
});
