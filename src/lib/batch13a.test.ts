import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { escapeAssText } from './assBuilder';
import {
  HOOK_TITLE_MAX_CHARS,
  assertHookTitleLength,
  checkHookTitleLength,
  shortenHookTitleWithStake,
} from './hookGuard';
import {
  applyStakeTitleCapShortening,
  isSpecificStakeCandidate,
  runHookTournament,
  type HookCandidate,
} from './hookTournament';
import {
  creatorPlaceholderPreviewState,
  wrapCreatorPlaceholderText,
} from './sceneCardPreview';

// Batch 13 lane A — two live defects from batch 11/12:
// 1. Placeholder on-frame text rendered with literal \N visible
//    (server inserted ASS break, escapeAssText doubled the backslash).
// 2. Specific-stake hook candidates at 29–31 chars disqualified by
//    the 28-char title cap on mechanics; weaker generic hook won.
// Pure tests only — no provider calls, no quota, no live run.

const PLACEHOLDER =
  'NEEDS YOUR CLIP — scene 1: film yourself holding the passbook ' +
  '(about 5s, portrait). Line: "I kept forty thousand idle." ' +
  'No footage was invented for this scene.';

describe('batch13a placeholder line breaks (defect 1)', () => {
  it('wrap returns real newline breaks, never a literal backslash-n/N', () => {
    const wrapped = wrapCreatorPlaceholderText(PLACEHOLDER);
    assert.ok(wrapped.includes('\n'), 'expected real line breaks');
    assert.doesNotMatch(wrapped, /\\[nN]/);
    assert.equal(wrapped.replace(/\n/g, ' '), PLACEHOLDER);
  });

  it('literal backslash sequences stored in onFrameText become real breaks', () => {
    const stored = 'NEEDS YOUR CLIP — scene 1:\\nfilm yourself.\\NNo footage was invented.';
    const wrapped = wrapCreatorPlaceholderText(stored);
    assert.doesNotMatch(wrapped, /\\[nN]/);
    assert.deepEqual(wrapped.split('\n'), [
      'NEEDS YOUR CLIP — scene 1:',
      'film yourself.',
      'No footage was invented.',
    ]);
  });

  it('server ASS input carries single-backslash breaks only (no doubled \\\\N)', () => {
    // Exactly what serverRender now feeds the ASS Dialogue event.
    const assText = escapeAssText(wrapCreatorPlaceholderText(PLACEHOLDER));
    assert.match(assText, /\\N/);
    assert.doesNotMatch(assText, /\\\\N/);
    assert.doesNotMatch(assText, /\\n/);
    // The old construction, for the record, produced the defect:
    const old = escapeAssText(PLACEHOLDER.replace(/(.{34,}?)\s+/g, '$1\\N'));
    assert.match(old, /\\\\N/);
  });

  it('preview lines match the server wrap and show no literal backslashes', () => {
    for (const text of [PLACEHOLDER, PLACEHOLDER.replace(/\. /g, '.\\n')]) {
      const state = creatorPlaceholderPreviewState({ text, width: 1080, height: 1920 });
      assert.deepEqual(state.lines, wrapCreatorPlaceholderText(text).split('\n'));
      assert.ok(state.lines.length > 1);
      for (const line of state.lines) assert.doesNotMatch(line, /\\[nN]/);
    }
  });

  it('serverRender is wired to the shared wrap (no literal-break insert left)', () => {
    const source = fs.readFileSync(
      path.join(process.cwd(), 'server/serverRender.ts'),
      'utf8',
    );
    assert.match(source, /wrapCreatorPlaceholderText\(sc\.creatorPlaceholderText\)/);
    assert.doesNotMatch(source, /creatorPlaceholderText\.replace\(/);
  });
});

function candidate(partial: Partial<HookCandidate> & { id: string; text: string }): HookCandidate {
  return {
    family: 'number',
    firstSpokenLine: 'I kept forty thousand idle and earned nothing.',
    firstVisualDescription:
      'Hand opens a bank passbook beside a rising grocery bill, camera pushes in.',
    ...partial,
  };
}

const BUYER_DETAIL = 'I kept 40,000 in a savings account for a year and it earned nothing.';

// The live shape: specific-stake candidates just over the 28-char cap.
const STAKE_29 = '5 reasons your 40,000 is idle';
const STAKE_30 = '5 reasons your 40,000 sit idle';
const STAKE_31 = '5 reasons 40,000 rupees is idle';

describe('batch13a shorten-with-stake (defect 2)', () => {
  it('cap stays 28 and the live 29–31 char stake titles really are over it', () => {
    assert.equal(HOOK_TITLE_MAX_CHARS, 28);
    assert.deepEqual([STAKE_29.length, STAKE_30.length, STAKE_31.length], [29, 30, 31]);
    for (const t of [STAKE_29, STAKE_30, STAKE_31]) {
      assert.equal(checkHookTitleLength(t).length, 1, t);
    }
  });

  it('29–31 char stake titles shorten inside the cap, figure + promise verbatim', () => {
    for (const t of [STAKE_29, STAKE_30, STAKE_31]) {
      const r = shortenHookTitleWithStake(t);
      assert.equal(r.fits, true, `${t} -> ${r.text}`);
      assert.ok(r.text.length <= 28, r.text);
      assert.match(r.text, /^5 reasons /, 'numbered promise preserved');
      assert.ok(r.text.includes('40,000'), 'stake figure verbatim');
      assert.match(r.text, /idle/, 'named cost preserved');
      assert.deepEqual(checkHookTitleLength(r.text), []);
      // Only filler was dropped — no content word, no invented figure.
      for (const dropped of r.droppedWords) {
        assert.ok(['your', 'is'].includes(dropped), `dropped ${dropped}`);
      }
    }
  });

  it('apply step makes over-cap stake candidates eligible, disclosed', () => {
    const field = [STAKE_29, STAKE_30, STAKE_31].map((text, i) =>
      candidate({ id: `stake-${i}`, text, firstCaption: text }),
    );
    const { candidates, shortenings, note } = applyStakeTitleCapShortening(field, {
      buyerDetail: BUYER_DETAIL,
    });
    assert.equal(shortenings.length, 3);
    for (const c of candidates) {
      assert.ok(isSpecificStakeCandidate(c));
      assert.deepEqual(checkHookTitleLength(c.text), [], c.text);
      assert.equal(c.firstCaption, c.text, 'caption that repeated title follows it');
    }
    assert.match(note, /cap 28 unchanged/);
    assert.match(note, /40,000|stake figure and numbered promise preserved verbatim/);
  });

  it('non-stake over-cap candidate is NOT shortened into eligibility', () => {
    const generic = candidate({
      id: 'generic',
      text: '5 reasons your bank savings lose to inflation.',
      firstSpokenLine: 'Five reasons your bank savings lose to inflation.',
    });
    assert.equal(isSpecificStakeCandidate(generic), false);
    const { candidates, shortenings } = applyStakeTitleCapShortening([generic], {
      buyerDetail: BUYER_DETAIL,
    });
    assert.equal(shortenings.length, 0);
    assert.equal(candidates[0].text, generic.text);
    // Still honestly disqualified by the unchanged cap.
    assert.throws(() => assertHookTitleLength(candidates[0].text), /max 28/);
  });

  it('stake candidate still over cap after shortening stays disqualified', () => {
    const placeholder = candidate({
      id: 'placeholder',
      text: '5 reasons [YOUR NUMBER: amount] idle',
    });
    assert.ok(isSpecificStakeCandidate(placeholder));
    const { candidates, shortenings, note } = applyStakeTitleCapShortening([placeholder]);
    assert.equal(shortenings.length, 0);
    assert.equal(candidates[0].text, placeholder.text);
    assert.match(note, /still subject to disqualification/);
    assert.throws(() => assertHookTitleLength(candidates[0].text), /max 28/);
  });

  it('figure that is not the buyer detail verbatim is not laundered by shortening', () => {
    const invented = candidate({ id: 'invented', text: '5 reasons your 99,000 is idle' });
    const { candidates, shortenings, note } = applyStakeTitleCapShortening([invented], {
      buyerDetail: BUYER_DETAIL,
    });
    assert.equal(shortenings.length, 0);
    assert.equal(candidates[0].text, invented.text);
    assert.match(note, /not the buyer detail's "40,000" verbatim/);
  });

  it('winner selection: shortened stake hook fits cap but numbered+figure alone is generic (20 Dec)', () => {
    const genericWinner = candidate({
      id: 'generic-live-winner',
      text: '5 reasons your cash is dying', // 28 chars — the live winner shape
      firstSpokenLine: 'Five reasons your cash is dying.',
      firstVisualDescription: 'Presenter talks to camera about inflation, text overlay behind.',
    });
    const stake = candidate({ id: 'stake-30', text: STAKE_30 });
    // Before the fix the stake candidate is cap-disqualified and the
    // generic wins by default; after shorten-with-stake it competes.
    const eligibility = (c: HookCandidate) => {
      try {
        assertHookTitleLength(c.text);
        return { eligible: true };
      } catch (err) {
        return { eligible: false, reason: err instanceof Error ? err.message : 'cap' };
      }
    };
    // 19 Dec gate supersedes the live outcome: the generic hook can
    // no longer win by default while the stake hook is cap-blocked —
    // the field has no eligible winner and says so.
    assert.throws(
      () => runHookTournament([genericWinner, stake], { eligibility, buyerDetail: BUYER_DETAIL }),
      /no freshness-eligible candidate/,
    );

    const { candidates } = applyStakeTitleCapShortening([genericWinner, stake], {
      buyerDetail: BUYER_DETAIL,
    });
    // Shortening still does its job: the stake title now fits the
    // 28-char cap with the figure verbatim.
    const shortened = candidates.find((c) => c.id === 'stake-30')!;
    assert.ok(shortened.text.length <= 28, shortened.text);
    assert.ok(shortened.text.includes('40,000'));
    assert.deepEqual(checkHookTitleLength(shortened.text), []);
    // 20 Dec gate supersedes the 19 Dec outcome: a numbered hook
    // carrying only a buyer-traced figure (no specific mechanism in
    // the hook) is generic too, so this field has NO eligible winner
    // — neither generic shape is crowned. A non-generic specific
    // hook in the same field wins instead.
    assert.throws(
      () => runHookTournament(candidates, { eligibility, buyerDetail: BUYER_DETAIL }),
      /no freshness-eligible candidate/,
    );
    const after = runHookTournament(
      [...candidates, candidate({ id: 'specific', text: 'Stop calling savings safe' })],
      { eligibility, buyerDetail: BUYER_DETAIL },
    );
    assert.equal(after.winner.candidate.id, 'specific');
    assert.equal(after.winner.eligibility.eligible, true);
    for (const id of ['generic-live-winner', 'stake-30']) {
      const scored = after.ranked.find((r) => r.candidate.id === id)!;
      assert.equal(scored.genericHook.generic, true, id);
      assert.equal(scored.eligibility.eligible, false, id);
    }
  });

  it('geminiPipeline applies shortening before eligibility at both tournament sites', () => {
    const source = fs.readFileSync(
      path.join(process.cwd(), 'server/geminiPipeline.ts'),
      'utf8',
    );
    const calls = source.match(/applyStakeTitleCapShortening\(ensuredStake\.candidates/g) ?? [];
    assert.equal(calls.length, 2);
    // Cap assertion itself untouched.
    assert.match(source, /if \(rapidListConfig\) assertHookTitleLength\(candidate\.text\);/);
  });
});
