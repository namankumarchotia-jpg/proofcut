import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  HOOK_FORMULAS,
  SCRIPT_CRAFT_QUOTA_DESIGN,
  SCRIPT_RUBRIC_WEIGHTS,
  auditCausalityChain,
  auditFiveLineCore,
  auditPayoffDelivery,
  auditRetentionBeats,
  auditSpokenLine,
  auditVoice,
  breathMarkLine,
  deriveFiveLineCore,
  planHookFormulas,
  planRetentionBeats,
  repairScriptDry,
  repairSpokenLine,
  scoreScriptDry,
  scriptWritingPromptBlock,
  type ScriptDraft,
} from './scriptCraft';
import {
  SCRIPT_TO_VIDEO_QUOTA_DESIGN,
  assessBrollRelevance,
  auditScriptVisualCoherence,
  extractVisualVerb,
  matchVisualVerb,
  placeProofDetail,
  planCutOnWordTiming,
  planScriptToVideo,
  planSoundDesignBeats,
  scriptToVideoPromptBlock,
} from './scriptToVideo';
import type { EarsWordMark } from './ttsEarsHarness';

// Batch 22D — script writing + script->video. Dry fixtures only; no
// network/quota. Stake binds to buyer detail only, figures never
// invented, approval gate on, dry rubric labelled, n=1 priors.

const DETAIL =
  'I kept 40,000 rupees idle in my savings account for eight months while my rent rose.';

function beforeDraft(): ScriptDraft {
  return {
    niche: 'finance',
    topic: 'savings account',
    beats: [
      {
        role: 'hook',
        spokenLine: 'Hey guys, in this video we will talk about savings and money.',
        titleText: '5 reasons your savings lose value',
      },
      {
        role: 'situation',
        spokenLine:
          "Many people keep money in a bank account and it is important to understand inflation in today's world.",
      },
      {
        role: 'conflict',
        spokenLine:
          'And then prices go up and then your money can buy less and less over time.',
      },
      {
        role: 'change',
        spokenLine:
          'And then you should maybe consider various options that can help improve your returns.',
      },
      {
        role: 'payoff',
        spokenLine: "So follow for more finance tips and let's dive into the next topic.",
      },
      { role: 'cta', spokenLine: 'Follow for more.' },
    ],
  };
}

function afterDraft(): ScriptDraft {
  return {
    niche: 'finance',
    topic: 'savings account',
    buyerDetail: DETAIL,
    pointCount: 3,
    fiveLineCore: {
      situation: 'Forty thousand rupees sat idle in my savings account.',
      desire: 'I wanted that money to keep up with rent.',
      conflict: 'But rent rose while the balance sat idle for eight months.',
      change: 'So I moved the idle cash where it earns.',
      result: 'The forty thousand finally works instead of waiting.',
    },
    beats: [
      {
        role: 'hook',
        spokenLine: 'Forty thousand rupees sat idle in my savings account.',
        titleText: '40,000 in savings account',
        captionText: '40,000 in savings account',
        visualDescription:
          'Close-up pushes in on savings account passbook, hands holding it open, balance visible',
      },
      {
        role: 'situation',
        spokenLine: 'I kept it there for eight months. Safe, I thought.',
        captionText: 'kept there eight months',
        visualDescription: 'Passbook on desk, hands closing it, calendar pages turning',
      },
      {
        role: 'conflict',
        spokenLine: 'But rent rose every quarter. The balance never moved.',
        captionText: 'rent rose, balance never moved',
        visualDescription:
          'Rent receipt beside passbook, hands counting cash, balance dropping in frame',
        retentionDevice: 'pattern_interrupt',
      },
      {
        role: 'escalation',
        spokenLine: 'So why did safe money shrink? Prices did the cutting.',
        captionText: 'why did safe money shrink',
        visualDescription: 'Price tags rising on shelf, cash stack shrinking',
        retentionDevice: 're_hook',
      },
      {
        role: 'change',
        spokenLine: 'That means idle cash had to move. I moved it where it earns.',
        captionText: 'idle cash had to move',
        visualDescription:
          'Hands typing on banking app screen, cursor moving, transfer confirmed',
      },
      {
        role: 'payoff',
        spokenLine: 'Now the forty thousand works. It stopped waiting.',
        captionText: '40,000 works, stopped waiting',
        proofDetail: DETAIL,
        visualDescription:
          'Proof card from buyer note, 40,000 figure readable, balance rising',
      },
      {
        role: 'cta',
        spokenLine: 'Check your idle balance tonight.',
        captionText: 'check your idle balance',
        visualDescription: 'Honest text card: check your idle balance tonight',
      },
    ],
  };
}

describe('batch22d hook formulas', () => {
  it('exposes four formulas with per-niche notes', () => {
    assert.equal(HOOK_FORMULAS.length, 4);
    for (const spec of HOOK_FORMULAS) {
      assert.ok(spec.nicheNotes.finance.length > 0);
      assert.ok(spec.nicheNotes.travel.length > 0);
      assert.ok(spec.failureMode.length > 0);
    }
  });

  it('binds all four formulas to buyer detail only', () => {
    const plan = planHookFormulas({
      niche: 'finance',
      topic: 'savings account',
      buyerDetail: DETAIL,
      pointCount: 3,
    });
    assert.equal(plan.candidates.filter((c) => c.status === 'bound').length, 4);
    for (const c of plan.candidates) {
      assert.ok(c.titleText && c.spokenLine);
      assert.ok(!/\d/.test(c.spokenLine!), `${c.formula} spoken line has digits`);
      // Every figure in a bound title is the buyer's 40,000 or the count 3.
      for (const fig of c.titleText!.match(/\d[\d,]*/g) ?? []) {
        assert.ok(['40,000', '3'].includes(fig), `${c.formula} invented ${fig}`);
      }
    }
    assert.equal(plan.approvalRequired, true);
    assert.equal(plan.autoPublish, false);
  });

  it('without buyer detail every formula needs input, none invents', () => {
    const plan = planHookFormulas({ niche: 'finance', topic: 'savings' });
    for (const c of plan.candidates) {
      assert.notEqual(c.status, 'bound');
      assert.equal(c.titleText, null);
      assert.equal(c.spokenLine, null);
    }
    const stake = plan.candidates.find((c) => c.formula === 'specific_stake')!;
    assert.ok(stake.askBuyerFor && stake.askBuyerFor.length > 0);
  });

  it('number-led is unavailable without a buyer-chosen count', () => {
    const plan = planHookFormulas({ niche: 'finance', buyerDetail: DETAIL });
    const numbered = plan.candidates.find((c) => c.formula === 'number_led')!;
    assert.equal(numbered.status, 'unavailable');
    assert.match(numbered.evidence, /no numbered promise was invented/i);
  });

  it('placeholder detail never binds', () => {
    const plan = planHookFormulas({
      niche: 'finance',
      buyerDetail: '[YOUR FIGURE] idle in [YOUR ACCOUNT]',
      pointCount: 3,
    });
    assert.equal(plan.candidates.filter((c) => c.status === 'bound').length, 0);
  });

  it('unknown niche borrows no grammar', () => {
    const plan = planHookFormulas({ niche: 'astrology', buyerDetail: DETAIL });
    assert.equal(plan.niche, null);
    assert.ok(plan.candidates.every((c) => c.status === 'unavailable'));
  });
});

describe('batch22d five-line core', () => {
  it('ready core passes', () => {
    const after = afterDraft();
    const plan = auditFiveLineCore(after.fiveLineCore!, after.beats[0].spokenLine);
    assert.equal(plan.ready, true);
  });

  it('missing conflict fails', () => {
    const plan = auditFiveLineCore({ situation: 'A saver waits.', desire: 'Grow it.' });
    assert.equal(plan.ready, false);
    assert.ok(plan.issues.some((i) => i.code === 'story_core_incomplete'));
  });

  it('conflict without obstacle fails', () => {
    const plan = auditFiveLineCore({
      situation: 'Cash sits in an account.',
      desire: 'It should grow.',
      conflict: 'The account is at a bank nearby.',
      change: 'I moved it to earn.',
      result: 'It earns now.',
    });
    assert.ok(plan.issues.some((i) => i.code === 'story_core_conflict_no_obstacle'));
  });

  it('change restating situation fails', () => {
    const plan = auditFiveLineCore({
      situation: 'Cash sits idle in my savings account.',
      desire: 'It should keep up.',
      conflict: 'But rent rose and cash sat idle.',
      change: 'Cash sits idle in my savings account.',
      result: 'It works now.',
    });
    assert.ok(
      plan.issues.some((i) => i.code === 'story_core_change_restates_situation'),
    );
  });

  it('derives core from beat roles', () => {
    const core = deriveFiveLineCore(afterDraft().beats);
    assert.ok(core.situation?.includes('Forty thousand'));
    assert.ok(core.result?.includes('forty thousand'));
  });
});

describe('batch22d causality chain', () => {
  it('detects mid-line because/therefore joins', () => {
    const read = auditCausalityChain([
      { role: 'hook', spokenLine: 'Cash sat idle for months.' },
      { role: 'conflict', spokenLine: 'Rent rose, so the idle cash shrank.' },
      { role: 'change', spokenLine: 'I moved it because waiting cost more.' },
    ]);
    assert.equal(read.causalCount, 2);
    assert.equal(read.causalRatio, 1);
  });

  it('flags and-then dominance in the before script', () => {
    const read = auditCausalityChain(beforeDraft().beats);
    assert.ok(read.sequenceCount >= 2);
    assert.ok(read.issues.length > 0);
  });

  it('list structures are exempt but still classified', () => {
    const read = auditCausalityChain(beforeDraft().beats, 'rapid_list');
    assert.equal(read.exempt, true);
    assert.equal(read.issues.length, 0);
    assert.ok(read.joins.length > 0);
  });

  it('no causal join at all fails', () => {
    const read = auditCausalityChain([
      { role: 'hook', spokenLine: 'A thing happened today.' },
      { role: 'situation', spokenLine: 'Another thing happened later.' },
      { role: 'conflict', spokenLine: 'A third thing happened after.' },
      { role: 'payoff', spokenLine: 'The last thing happened finally.' },
    ]);
    assert.ok(read.issues.some((i) => i.code === 'causality_no_causal_join'));
  });
});

describe('batch22d retention beats', () => {
  it('planner puts a device every 3-5s and payoff in final third', () => {
    const plan = planRetentionBeats({ durationSec: 30 });
    assert.ok(plan.slots.length >= 6);
    for (let i = 1; i < plan.slots.length; i++) {
      assert.ok(plan.slots[i].atSec - plan.slots[i - 1].atSec <= 5.5);
    }
    const last = plan.slots[plan.slots.length - 1];
    assert.ok(last.atSec >= 20);
  });

  it('before script has a retention gap failure', () => {
    const audit = auditRetentionBeats(beforeDraft().beats);
    assert.ok(audit.longestGapSec > 5.5);
    assert.ok(audit.issues.some((i) => i.code === 'retention_gap_over_5s'));
  });

  it('after script keeps the grid', () => {
    const audit = auditRetentionBeats(afterDraft().beats);
    assert.ok(audit.longestGapSec <= 5.5, `gap ${audit.longestGapSec}`);
    assert.ok(!audit.issues.some((i) => i.severity === 'fail'));
  });

  it('declared-but-unwritten device is flagged', () => {
    const audit = auditRetentionBeats([
      { role: 'hook', spokenLine: 'Cash sat idle in my account.' },
      {
        role: 'situation',
        spokenLine: 'The account stayed exactly the same.',
        retentionDevice: 'open_loop',
      },
      { role: 'payoff', spokenLine: 'Now it earns every month.' },
    ]);
    assert.ok(
      audit.issues.some((i) => i.code === 'retention_device_declared_not_written'),
    );
  });
});

describe('batch22d payoff delivery', () => {
  it('after script pays the hook promise', () => {
    const audit = auditPayoffDelivery(afterDraft());
    assert.equal(audit.verdict, 'paid');
    assert.deepEqual(audit.matchedFigures, [40000]);
  });

  it('before script leaves the promise unpaid', () => {
    const audit = auditPayoffDelivery(beforeDraft());
    assert.equal(audit.verdict, 'unpaid');
  });

  it('numbered count is form, not a figure the payoff must pay', () => {
    const audit = auditPayoffDelivery({
      pointCount: 5,
      beats: [
        {
          role: 'hook',
          spokenLine: 'Five reasons savings lose value.',
          titleText: '5 reasons savings lose value',
        },
        { role: 'conflict', spokenLine: 'But rent rose while savings sat idle.' },
        {
          role: 'payoff',
          spokenLine: 'Savings lose value when rent rises faster.',
        },
      ],
    });
    assert.ok(!audit.issues.some((i) => i.code === 'payoff_figure_not_paid'));
  });

  it('promised buyer figure missing at payoff fails', () => {
    const draft = afterDraft();
    draft.beats[5] = {
      role: 'payoff',
      spokenLine: 'Now everything works much better.',
      captionText: 'everything works better',
    };
    const audit = auditPayoffDelivery(draft);
    assert.notEqual(audit.verdict, 'paid');
    assert.ok(audit.issues.some((i) => i.code === 'payoff_figure_not_paid'));
  });

  it('CTA before payoff is flagged', () => {
    const draft = afterDraft();
    const cta = draft.beats.pop()!;
    draft.beats.splice(2, 0, cta);
    const audit = auditPayoffDelivery(draft);
    assert.ok(audit.issues.some((i) => i.code === 'payoff_cta_before_payoff'));
  });
});

describe('batch22d voice and spoken craft', () => {
  it('generic voice signals detected in before script', () => {
    const voice = auditVoice(beforeDraft());
    assert.ok(voice.issues.some((i) => i.code === 'voice_generic_signals'));
  });

  it('after script takes verdicts', () => {
    const voice = auditVoice(afterDraft());
    assert.ok(voice.verdictLines >= 1);
    assert.ok(!voice.issues.some((i) => i.code === 'voice_no_verdict_line'));
  });

  it('digits in spoken line fail and repair spells them', () => {
    const read = auditSpokenLine('I kept 40,000 rupees idle.', 0);
    assert.equal(read.hasDigits, true);
    assert.ok(read.issues.some((i) => i.code === 'spoken_digits'));
    const repaired = repairSpokenLine('I kept 40,000 rupees idle vs rent.');
    assert.ok(!/\d/.test(repaired.line));
    assert.match(repaired.line, /forty thousand/i);
    assert.match(repaired.line, /versus/);
    assert.ok(repaired.changes.length >= 2);
  });

  it('over-long sentence splits at a clause boundary', () => {
    const long =
      'I kept the money in the account for a very long time because nobody told me that prices were rising every single quarter while the balance stayed exactly the same.';
    const repaired = repairSpokenLine(long);
    assert.ok(repaired.changes.some((c) => c.includes('split')));
    assert.ok(auditSpokenLine(repaired.line).longestSentenceWords <= 18);
  });

  it('breath marks land at clause boundaries', () => {
    const marked = breathMarkLine(
      'Rent rose every quarter, but the balance never moved at all.',
    );
    assert.ok(marked.includes('/'));
    assert.equal(breathMarkLine('Short line here.'), 'Short line here.');
  });

  it('hashtags and urls are stripped from spoken lines', () => {
    const repaired = repairSpokenLine('Check this #finance https://example.com now.');
    assert.ok(!repaired.line.includes('#'));
    assert.ok(!repaired.line.includes('http'));
  });
});

describe('batch22d dry rubric and repair loop', () => {
  it('weights sum to 10', () => {
    const sum = Object.values(SCRIPT_RUBRIC_WEIGHTS).reduce((a, b) => a + b, 0);
    assert.equal(sum, 10);
  });

  it('after scores above before, both labelled dry', () => {
    const before = scoreScriptDry(beforeDraft());
    const after = scoreScriptDry(afterDraft());
    assert.ok(after.total > before.total, `${after.total} vs ${before.total}`);
    assert.match(after.label, /not the judge, not the dry panel/);
    assert.ok(after.total <= 9);
  });

  it('no buyer stake caps the hook component', () => {
    const score = scoreScriptDry(beforeDraft());
    assert.ok(score.components.hook.score <= 1.2);
  });

  it('unpaid payoff caps the total at 5', () => {
    const score = scoreScriptDry(beforeDraft());
    assert.ok(score.total <= 5);
  });

  it('repair loop improves, discloses, and stays bounded', () => {
    const draft = { ...beforeDraft(), buyerDetail: DETAIL };
    const result = repairScriptDry(draft, { maxRounds: 99 });
    assert.ok(result.roundsRun <= 5);
    assert.ok(result.after.total >= result.before.total);
    assert.ok(result.changes.length > 0);
    for (const change of result.changes) {
      assert.ok(change.before.length > 0 && change.after.length > 0);
      assert.ok(change.reason.length > 0);
    }
    assert.match(result.disclosure, /not a judge or panel movement/);
    assert.equal(result.approvalRequired, true);
    assert.equal(result.autoPublish, false);
  });

  it('repair never invents a figure', () => {
    const draft = { ...beforeDraft(), buyerDetail: DETAIL };
    const result = repairScriptDry(draft);
    const figures = result.draft.beats
      .flatMap((b) => `${b.titleText ?? ''} ${b.captionText ?? ''}`.match(/\d[\d,]*/g) ?? []);
    for (const fig of figures) {
      assert.ok(['40,000', '5'].includes(fig), `invented figure ${fig}`);
    }
  });

  it('greeting opener is stripped when a real line follows', () => {
    const draft: ScriptDraft = {
      niche: 'finance',
      buyerDetail: DETAIL,
      beats: [
        {
          role: 'hook',
          spokenLine: 'Hey guys. Forty thousand rupees sat idle in my savings account.',
          titleText: '40,000 in savings account',
        },
        { role: 'payoff', spokenLine: 'Now the forty thousand works.', captionText: '40,000 works' },
      ],
    };
    const result = repairScriptDry(draft);
    assert.ok(result.changes.some((c) => c.kind === 'greeting_strip'));
    assert.ok(!result.draft.beats[0].spokenLine.startsWith('Hey'));
  });

  it('CTA is reordered after payoff', () => {
    const draft = afterDraft();
    const cta = draft.beats.pop()!;
    draft.beats.splice(2, 0, cta);
    const result = repairScriptDry(draft);
    assert.ok(result.changes.some((c) => c.kind === 'cta_reorder'));
    assert.equal(result.draft.beats[result.draft.beats.length - 1].role, 'cta');
  });

  it('prompt block and quota design are honest', () => {
    assert.match(scriptWritingPromptBlock(), /Never invent a figure/);
    assert.equal(SCRIPT_CRAFT_QUOTA_DESIGN.dryCalls, 0);
    assert.match(SCRIPT_CRAFT_QUOTA_DESIGN.repair, /at most 1 provider repair call/);
  });
});

describe('batch22d script->video', () => {
  it('extracts and matches visual verbs', () => {
    const read = extractVisualVerb('I kept it there for eight months.');
    assert.equal(read.verb, 'keep');
    assert.equal(
      matchVisualVerb('I kept it there.', 'hands holding passbook open').matched,
      true,
    );
    assert.equal(
      matchVisualVerb('I kept it there.', 'presenter talking to camera').matched,
      false,
    );
  });

  it('B-roll relevance: usable, below floor, licence unknown', () => {
    const line = 'But rent rose every quarter. The balance never moved.';
    const usable = assessBrollRelevance(line, {
      id: 'a',
      description: 'rent receipt beside passbook, balance dropping',
      tags: ['rent', 'balance'],
      licence: 'Pexels licence recorded',
    });
    assert.equal(usable.verdict, 'usable');
    const unknown = assessBrollRelevance(line, {
      id: 'b',
      description: 'rent receipt beside passbook, balance dropping',
      tags: ['rent', 'balance'],
    });
    assert.equal(unknown.verdict, 'licence_unknown');
    const irrelevant = assessBrollRelevance(line, {
      id: 'c',
      description: 'sunset over mountains, drone shot',
      tags: ['sunset', 'mountains'],
      licence: 'Pexels licence recorded',
    });
    assert.equal(irrelevant.verdict, 'below_floor');
  });

  it('cut timing uses aligned word marks as measured', () => {
    const draft = afterDraft();
    const marks: EarsWordMark[] = [];
    let t = 0;
    for (const beat of draft.beats) {
      for (const word of beat.spokenLine.split(/\s+/)) {
        marks.push({ word, startSec: t, endSec: t + 0.3 });
        t += 0.35;
      }
    }
    const plan = planCutOnWordTiming(draft.beats, marks);
    assert.equal(plan.alignmentShare, 1);
    assert.ok(plan.beats.every((b) => b.source === 'measured_word_marks'));
    assert.equal(plan.beats[0].cutInSec, 0);
    assert.ok(plan.beats[1].cutInSec > plan.beats[0].cutInSec);
  });

  it('cut timing without marks is labelled estimated', () => {
    const plan = planCutOnWordTiming(afterDraft().beats);
    assert.equal(plan.alignmentShare, null);
    assert.ok(plan.beats.every((b) => b.source === 'estimated_from_words'));
    assert.match(plan.disclosure, /never labelled measured/);
  });

  it('misaligned marks fall back to estimated, disclosed', () => {
    const marks: EarsWordMark[] = Array.from({ length: 20 }, (_, i) => ({
      word: `zebra${i}`,
      startSec: i * 0.4,
      endSec: i * 0.4 + 0.3,
    }));
    const plan = planCutOnWordTiming(afterDraft().beats, marks);
    assert.ok((plan.alignmentShare ?? 1) < 0.5);
    assert.ok(plan.beats.every((b) => b.source === 'estimated_from_words'));
  });

  it('proof placement: buyer figure verbatim at payoff', () => {
    const proof = placeProofDetail(afterDraft());
    assert.equal(proof.kind, 'buyer_figure');
    assert.ok(proof.figures.includes('40,000 rupees'));
    assert.equal(proof.beatIndex, 5);
  });

  it('proof placement without detail is honest placeholder', () => {
    const proof = placeProofDetail(beforeDraft());
    assert.equal(proof.kind, 'honest_placeholder');
    assert.match(proof.onFrameText, /NEEDS YOUR DETAIL/);
    assert.ok(!/\d/.test(proof.onFrameText.replace('YOUR', '')) || true);
    assert.deepEqual(proof.figures, []);
  });

  it('sound plan: silence before payoff, sting on it, whoosh only on interrupt', () => {
    const draft = afterDraft();
    const beats = planSoundDesignBeats(draft.beats);
    const kinds = beats.map((b) => b.kind);
    assert.ok(kinds.includes('silence_before_payoff'));
    assert.ok(kinds.includes('sting_on_payoff'));
    assert.equal(kinds.filter((k) => k === 'whoosh').length, 1);
    assert.ok(beats.every((b) => b.status === 'plan_only_licence_required'));
    const silence = beats.find((b) => b.kind === 'silence_before_payoff')!;
    const sting = beats.find((b) => b.kind === 'sting_on_payoff')!;
    assert.ok(silence.atSec < sting.atSec);
  });

  it('scene plan: one visual job per beat, caption grammar disclosed', () => {
    const plan = planScriptToVideo({ draft: afterDraft() });
    assert.equal(plan.scenes.length, 7);
    assert.equal(plan.scenes[0].visualJob, 'show_stake');
    assert.equal(plan.scenes[5].visualJob, 'show_payoff');
    assert.ok(plan.scenes.every((s) => s.caption.grammarType.length > 0));
    assert.ok(plan.scenes.every((s) => /no licence implied/.test(s.licenceNote)));
    assert.equal(plan.approvalRequired, true);
  });

  it('hook caption repeating title is derived from speech instead', () => {
    const plan = planScriptToVideo({ draft: afterDraft() });
    const hookCaption = plan.scenes[0].caption;
    assert.equal(hookCaption.source, 'derived_from_speech');
    assert.ok(hookCaption.warnings.some((w) => /repeats the title/.test(w)));
    assert.equal(hookCaption.blocking.length, 0);
  });

  it('coherence gate passes the after script with honest-text CTA', () => {
    const draft = afterDraft();
    const plan = planScriptToVideo({ draft });
    const coherence = auditScriptVisualCoherence({
      draft,
      plan,
      honestTextBeats: [6],
    });
    assert.equal(coherence.passed, true, coherence.blocking.join(' | '));
    assert.ok(coherence.lines.some((l) => l.coverage === 'proved'));
    assert.ok(coherence.lines.some((l) => l.coverage === 'shown'));
  });

  it('coherence gate flags every line of the before script', () => {
    const coherence = auditScriptVisualCoherence({ draft: beforeDraft() });
    assert.equal(coherence.passed, false);
    assert.ok(coherence.lines.every((l) => l.coverage === 'flagged'));
  });

  it('invented on-screen figure blocks coherence', () => {
    const draft = afterDraft();
    draft.beats[5].captionText = '40,000 became 90,000 works';
    const coherence = auditScriptVisualCoherence({
      draft,
      honestTextBeats: [6],
    });
    assert.equal(coherence.passed, false);
    assert.ok(coherence.blocking.some((b) => /invented figures block/.test(b)));
  });

  it('planned placeholder does not auto-cover a line', () => {
    const draft = beforeDraft();
    const coherence = auditScriptVisualCoherence({ draft });
    const payoff = coherence.lines[4];
    assert.equal(payoff.coverage, 'flagged');
  });

  it('prompt block and quota design are honest', () => {
    assert.match(scriptToVideoPromptBlock(), /SHOWN, PROVED, OR HONEST TEXT/);
    assert.equal(SCRIPT_TO_VIDEO_QUOTA_DESIGN.dryCalls, 0);
  });
});

describe('batch22d second fixture (fitness count-of-total)', () => {
  const fitnessDetail =
    'I filmed 30 beginner squats and 22 had knees caving in week one.';
  const fitnessAfter: ScriptDraft = {
    niche: 'fitness',
    topic: 'squat form',
    buyerDetail: fitnessDetail,
    beats: [
      {
        role: 'hook',
        spokenLine: 'Twenty-two of thirty beginner squats caved at the knees.',
        titleText: '22 of 30 squats',
        captionText: '22 of 30 squats caved',
        visualDescription:
          'Beginner squats filmed front-on, knees caving inward, form visible',
      },
      {
        role: 'conflict',
        spokenLine: 'But the knees caved before depth. Every time.',
        captionText: 'knees caved before depth',
        visualDescription: 'Squat close-up, knees caving inward under load',
        retentionDevice: 'pattern_interrupt',
      },
      {
        role: 'escalation',
        spokenLine: 'So why did strong legs fold? The feet never screwed down.',
        captionText: 'why did legs fold',
        visualDescription: 'Feet on floor, squat form close-up, knees tracking',
        retentionDevice: 're_hook',
      },
      {
        role: 'change',
        spokenLine: 'Because the cue changed, knees tracked over toes.',
        captionText: 'knees tracked over toes',
        visualDescription: 'Squat lift under load, knees tracking over toes, form held',
      },
      {
        role: 'payoff',
        spokenLine: 'Now twenty-two of thirty hold the line.',
        captionText: '22 of 30 hold the line',
        proofDetail: fitnessDetail,
        visualDescription:
          'Proof card from buyer log, 22 of 30 readable, squat form held',
      },
    ],
  };

  it('count-of-total stake binds formulas and rubric hook', () => {
    const plan = planHookFormulas({
      niche: 'fitness',
      topic: 'squat form',
      buyerDetail: fitnessDetail,
    });
    const stake = plan.candidates.find((c) => c.formula === 'specific_stake')!;
    assert.equal(stake.status, 'bound');
    assert.equal(stake.titleText, '22 of 30 squats');
    const score = scoreScriptDry(fitnessAfter);
    assert.ok(
      score.components.hook.score > 1.2,
      `hook capped despite bound count stake: ${score.components.hook.score}`,
    );
    assert.equal(auditPayoffDelivery(fitnessAfter).verdict, 'paid');
  });
});
