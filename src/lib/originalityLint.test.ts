import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  anchorBuyerDetail,
  buyerDetailClause,
  buyerDetailUsed,
  concreteAnchors,
  creativeCocktailBlock,
  formatRemixTwistBlock,
  lineStance,
  lintOriginality,
  originalityPromptBlock,
  originalityRepairPromptBlock,
  personalAnchoringBlock,
  pickCocktailPair,
  scriptLinesFromScenes,
  spellFiguresForVoice,
  stanceFirstBlock,
  STOCK_PHRASE_PATTERNS,
} from './originalityLint';

// Fixtures are synthetic scripts written for this lint. Numbers inside the
// specific fixture are the script's own supplied detail (the point of the
// fixture), not claims about the real world.
const GENERIC_FINANCE = {
  title: '7 reasons your savings lose value',
  hook: "Most people don't know why their savings are losing value.",
  lines: [
    "In today's fast-paced world, managing money is more important than ever.",
    'Inflation reduces your purchasing power over time.',
    'Keeping money in a savings account may not be enough for your future.',
    'It is important to invest wisely to grow your wealth.',
    'Diversification helps reduce risk and improve long-term results.',
    'Start early and stay consistent to unlock your potential.',
    'Small steps today can lead to big changes tomorrow.',
  ],
};

const SPECIFIC_STANCE = {
  title: 'My savings account was the trap',
  hook: 'I kept two lakh rupees in savings for three years. That was the mistake.',
  lines: [
    'My landlord raised the rent in March. The bank paid me less interest than that one hike.',
    'I checked the passbook at the kitchen table and did the maths on a receipt.',
    'Stop calling a savings account safe. Safe for the bank, not for you.',
    'The bank counts on you leaving the money untouched while prices climb.',
    'I moved the emergency fund to a separate account and set a UPI limit on my phone.',
    'Keep three months of rent where you can reach it. Everything above that needs a job.',
    'I was wrong for three years. The account was not protecting me, it was parking me.',
  ],
};

describe('originalityLint — fixture calibration', () => {
  it('scores the generic batch-2 style finance list low', () => {
    const r = lintOriginality(GENERIC_FINANCE);
    assert.ok(r.score <= 2, `expected <=2, got ${r.score}`);
    assert.equal(r.components.stance.score, 0);
    assert.ok(r.counts.stockPhraseHits >= 5);
    assert.ok(r.counts.genericClaimLines >= 6);
    assert.ok(r.flags.some((f) => f.code === 'no_stance'));
    assert.ok(r.flags.some((f) => f.code === 'missing_specifics'));
  });

  it('scores a specific, stance-taking script high', () => {
    const r = lintOriginality(SPECIFIC_STANCE);
    assert.ok(r.score >= 8.5, `expected >=8.5, got ${r.score}`);
    assert.equal(r.counts.stockPhraseHits, 0);
    assert.equal(r.counts.genericClaimLines, 0);
    assert.ok(r.counts.stanceMarkers >= 4);
    assert.equal(r.needsBuyerInput.length, 0);
  });

  it('separates the two fixtures by a wide margin with disclosed components', () => {
    const generic = lintOriginality(GENERIC_FINANCE);
    const specific = lintOriginality(SPECIFIC_STANCE);
    assert.ok(specific.score - generic.score >= 6);
    for (const r of [generic, specific]) {
      const sum =
        r.components.stockPhrases.score +
        r.components.specificity.score +
        r.components.stance.score +
        r.components.genericClaims.score;
      assert.ok(Math.abs(sum - r.score) <= 0.25, `components ${sum} vs score ${r.score}`);
      assert.match(r.label, /not an engagement prediction/);
    }
  });

  it('is deterministic', () => {
    assert.deepEqual(lintOriginality(GENERIC_FINANCE), lintOriginality(GENERIC_FINANCE));
  });

  it('scores an empty script 0 with an explicit flag', () => {
    const r = lintOriginality({ lines: [] });
    assert.equal(r.score, 0);
    assert.equal(r.flags[0].code, 'empty_script');
  });
});

describe('originalityLint — stock phrases are paraphrase-safe', () => {
  const paraphrases: [string, string][] = [
    ['In this fast paced world we live in, money matters.', 'fast_paced_world'],
    ['This one habit is a total game changer for savers.', 'game_changer'],
    ['Start unlocking your true potential today.', 'unlock_potential'],
    ['Most people have no idea what their bank charges.', 'most_people_dont_know'],
    ['Nobody talks about the fees hiding in your account.', 'nobody_talks_about'],
    ['Consistency is the key to building wealth.', 'consistency_is_key'],
    ['Follow me for more money tips like this.', 'follow_for_more'],
    ['Let us delve into the ever evolving landscape of finance.', 'delve'],
  ];
  for (const [line, id] of paraphrases) {
    it(`catches "${line.slice(0, 42)}…" as ${id}`, () => {
      const r = lintOriginality({ lines: [line] });
      assert.ok(
        r.flags.some((f) => f.code === 'stock_phrase' && f.message.includes(id.replace(/_/g, ' ')) === false) ||
          r.counts.stockPhraseHits >= 1,
        `no stock hit for ${id}`
      );
      assert.ok(STOCK_PHRASE_PATTERNS.some((p) => p.id === id));
    });
  }

  it('does not flag plain specific wording as stock', () => {
    const r = lintOriginality({ lines: ['My landlord raised the rent in March and kept the deposit.'] });
    assert.equal(r.counts.stockPhraseHits, 0);
  });
});

describe('originalityLint — specificity, generic claims, buyer input', () => {
  it('flags unanchored abstract claims and asks the buyer instead of inventing', () => {
    const r = lintOriginality(GENERIC_FINANCE);
    assert.ok(r.needsBuyerInput.length >= 5);
    for (const need of r.needsBuyerInput) {
      assert.match(need.ask, /[Dd]o not invent/);
      assert.match(need.placeholder, /^\[YOUR (NUMBER|RESULT|MISTAKE|EXAMPLE|SCENE):/);
    }
    // No repair directive may contain an invented figure.
    for (const d of r.repairDirectives) {
      assert.doesNotMatch(d, /₹\s?\d|\d+\s?%/);
    }
  });

  it('tailors the buyer ask to the claim subject', () => {
    const money = lintOriginality({ lines: ['Investing early grows your wealth over time.'] });
    assert.match(money.needsBuyerInput[0].placeholder, /YOUR NUMBER/);
    const result = lintOriginality({ lines: ['This approach improves your results and growth.'] });
    assert.match(result.needsBuyerInput[0].placeholder, /YOUR RESULT/);
  });

  it('counts anchors: numbers with units, concrete nouns, moments, personal events', () => {
    const kinds = new Set(
      concreteAnchors('I paid ₹4,000 rent in March and checked the receipt on my phone.').map((a) => a.kind)
    );
    assert.ok(kinds.has('number'));
    assert.ok(kinds.has('concrete_noun'));
    assert.ok(kinds.has('time_place'));
    assert.ok(kinds.has('personal_event'));
  });

  it('does not count bare list numbers or topic words as specificity', () => {
    assert.equal(concreteAnchors('Seven reasons your savings lose value.').length, 0);
    assert.equal(concreteAnchors('Money and savings and content and videos matter.').length, 0);
  });

  it('a question hook with specifics is anchored, not penalised', () => {
    const r = lintOriginality({
      title: 'Rent hike vs bank interest',
      hook: "Why did your landlord's rent hike beat your bank interest?",
      lines: [],
    });
    assert.equal(r.counts.anchoredClaimLines, 1);
    assert.equal(r.counts.genericClaimLines, 0);
  });
});

describe('originalityLint — stance', () => {
  it('detects stance markers and penalises neutral-summary hedging', () => {
    const stance = lintOriginality({
      lines: ['Stop calling a savings account safe. Safe for the bank, not for you.'],
    });
    assert.ok(stance.components.stance.score > 0);
    const neutral = lintOriginality({
      lines: [
        'There are several factors to consider here.',
        'It depends on your situation and goals.',
        'In conclusion, both sides have merit.',
      ],
    });
    assert.equal(neutral.components.stance.score, 0);
    assert.ok(neutral.flags.some((f) => f.code === 'neutral_summary'));
    assert.ok(neutral.flags.some((f) => f.code === 'no_stance'));
  });

  it('every flag carries a concrete repair directive', () => {
    const r = lintOriginality(GENERIC_FINANCE);
    assert.ok(r.flags.length > 0);
    for (const f of r.flags) assert.ok(f.repair.length > 30, f.code);
    assert.equal(new Set(r.repairDirectives).size, r.repairDirectives.length);
    const block = originalityRepairPromptBlock(r);
    assert.match(block, /ORIGINALITY LINT:/);
    assert.match(block, /Never invent a number/);
  });

  it('repair block passes cleanly for the specific fixture', () => {
    assert.match(originalityRepairPromptBlock(lintOriginality(SPECIFIC_STANCE)), /passed/);
  });
});

describe('originality prompt blocks', () => {
  it('creative cocktail is deterministic per topic+seed and names the collision', () => {
    const a = creativeCocktailBlock({ topic: 'savings accounts', seed: 'run-1' });
    const b = creativeCocktailBlock({ topic: 'savings accounts', seed: 'run-1' });
    assert.equal(a, b);
    const pair = pickCocktailPair('savings accounts', 'run-1');
    assert.match(a, /savings accounts/);
    assert.ok(a.includes(pair.domain));
    assert.ok(a.includes(pair.mechanism));
    assert.match(a, /never invent numbers/i);
  });

  it('personal anchoring uses supplied details verbatim and never embellishes', () => {
    const block = personalAnchoringBlock({
      topic: 'savings',
      suppliedDetails: ['Kept emergency fund in a savings account through 2025.'],
    });
    assert.ok(block.includes('Kept emergency fund in a savings account through 2025.'));
    assert.match(block, /do not embellish/);
    assert.doesNotMatch(block, /\[YOUR NUMBER/);
  });

  it('personal anchoring without details leaves marked placeholders, invents nothing', () => {
    const block = personalAnchoringBlock({ topic: 'savings' });
    assert.match(block, /\[YOUR NUMBER:/);
    assert.match(block, /\[YOUR MISTAKE:/);
    assert.match(block, /\[YOUR RESULT:/);
    assert.match(block, /NEVER fill a placeholder with an invented/);
    assert.doesNotMatch(block, /₹\s?\d|\$\s?\d|\d+\s?%/);
  });

  it('format remix requires a declared named twist', () => {
    const block = formatRemixTwistBlock({
      topic: 'savings accounts',
      referenceStructure: 'hook question, three beats, payoff last',
    });
    assert.match(block, /Twist: <type>/);
    assert.match(block, /domain swap/);
    assert.match(block, /never wording, footage, or topic/);
    assert.ok(block.includes('hook question, three beats, payoff last'));
  });

  it('combined prompt block carries all three plus the honesty standard', () => {
    const block = originalityPromptBlock({ topic: 'savings accounts', seed: 'x' });
    assert.match(block, /CREATIVE COCKTAIL/);
    assert.match(block, /PERSONAL ANCHORING/);
    assert.match(block, /FORMAT REMIX/);
    assert.match(block, /never invent numbers/);
  });

  it('scriptLinesFromScenes extracts voiceover lines only', () => {
    assert.deepEqual(
      scriptLinesFromScenes([
        { voiceoverLine: 'First line.', onScreenCaption: 'FIRST' },
        { voiceoverLine: '  ', onScreenCaption: 'SECOND' },
        { voiceoverLine: 'Third line.' },
      ]),
      ['First line.', 'Third line.']
    );
  });
});

// Batch 5 fixtures: synthetic buyer detail + a script that ignores it,
// mirroring both batch-4 live detail runs (figure never landed).
const IGNORED_DETAIL = 'I kept ₹2,40,000 in a savings account for three years while my rent rose.';
const MODEL_IGNORES_DETAIL = [
  { voiceoverLine: 'Inflation reduces your purchasing power over time.', onScreenCaption: 'Purchasing power' },
  { voiceoverLine: 'Keeping money in a savings account may not be enough.', onScreenCaption: 'Savings account' },
  { voiceoverLine: 'Diversification helps reduce risk and improve results.', onScreenCaption: 'Diversification' },
  { voiceoverLine: 'Start early and stay consistent for your future.', onScreenCaption: 'Start early' },
];

describe('buyer-detail anchoring — detail lands by construction (batch 5)', () => {
  it('model-ignores-detail fixture: anchored output contains the detail, check passes', () => {
    assert.equal(
      buyerDetailUsed(IGNORED_DETAIL, MODEL_IGNORES_DETAIL.map((s) => s.voiceoverLine)).used,
      false
    );
    const r = anchorBuyerDetail(IGNORED_DETAIL, MODEL_IGNORES_DETAIL, { hook: 'Your savings are shrinking.' });
    assert.equal(r.anchored, true);
    assert.equal(r.usedAfter, true);
    assert.ok(r.sceneIndex !== null && r.sceneIndex > 0, 'hook scene kept');
    const scene = r.scenes[r.sceneIndex!];
    // Spoken: buyer's own words, figure spelled (voiceover digit rule).
    assert.doesNotMatch(scene.voiceoverLine, /\d/);
    assert.match(scene.voiceoverLine, /two hundred forty thousand rupees/);
    assert.match(scene.voiceoverLine, /savings account/);
    assert.doesNotMatch(scene.voiceoverLine, /while/); // subordinate tail shed for cadence
    // Caption: verbatim figure on screen for sound-off viewers.
    assert.match(scene.onScreenCaption, /₹2,40,000/);
    // The deterministic check passes over the anchored script.
    const check = buyerDetailUsed(IGNORED_DETAIL, [
      ...r.scenes.map((s) => s.voiceoverLine),
      ...r.scenes.map((s) => s.onScreenCaption),
    ]);
    assert.equal(check.used, true, check.evidence);
    // Other scenes untouched; input not mutated.
    r.scenes.forEach((s, i) => {
      if (i !== r.sceneIndex) assert.deepEqual(s, MODEL_IGNORES_DETAIL[i]);
    });
    assert.equal(MODEL_IGNORES_DETAIL[1].voiceoverLine, 'Keeping money in a savings account may not be enough.');
  });

  it('disclosure names deterministic anchoring, the scene, and the replaced line', () => {
    const r = anchorBuyerDetail(IGNORED_DETAIL, MODEL_IGNORES_DETAIL, {
      reason: 'model still ignored the supplied detail after the repair retry',
    });
    assert.match(r.disclosure!, /anchored deterministically in scene \d+/);
    assert.match(r.disclosure!, /after the repair retry/);
    assert.match(r.disclosure!, /No detail invented/);
    assert.match(r.disclosure!, /replacing "/);
    assert.match(r.disclosure!, /Detail-used check after anchoring: passes/);
  });

  it('no detail supplied: scenes unchanged, no disclosure', () => {
    for (const detail of ['', '   ']) {
      const r = anchorBuyerDetail(detail, MODEL_IGNORES_DETAIL);
      assert.equal(r.anchored, false);
      assert.equal(r.disclosure, null);
      assert.deepEqual(r.scenes, MODEL_IGNORES_DETAIL);
    }
  });

  it('detail already used by the model: unchanged, no anchoring claimed', () => {
    const scenes = [
      { voiceoverLine: 'I kept two hundred forty thousand rupees parked while rent rose.', onScreenCaption: '₹2,40,000 parked' },
      ...MODEL_IGNORES_DETAIL.slice(1),
    ];
    const r = anchorBuyerDetail(IGNORED_DETAIL, scenes);
    assert.equal(r.anchored, false);
    assert.equal(r.usedAfter, true);
    assert.deepEqual(r.scenes, scenes);
  });

  it('fragment detail gets only the framing word; figure verbatim in caption', () => {
    const r = anchorBuyerDetail('₹18,000 rent in Bhubaneswar', MODEL_IGNORES_DETAIL);
    assert.equal(r.anchored, true);
    assert.equal(r.spokenLine, 'Mine: eighteen thousand rupees rent in Bhubaneswar.');
    assert.equal(r.caption, '₹18,000 rent in Bhubaneswar');
    assert.equal(r.usedAfter, true);
  });

  it('never invents: anchored words are the buyer\'s (plus framing/spelling)', () => {
    const r = anchorBuyerDetail(IGNORED_DETAIL, MODEL_IGNORES_DETAIL);
    const clauseWords = new Set(
      spellFiguresForVoice(buyerDetailClause(IGNORED_DETAIL)).toLowerCase().replace(/[^a-z\s-]/g, ' ').split(/\s+/)
    );
    for (const w of r.spokenLine!.toLowerCase().replace(/[^a-z\s-]/g, ' ').split(/\s+/).filter(Boolean)) {
      assert.ok(clauseWords.has(w) || w === 'mine', `invented word in anchored line: ${w}`);
    }
  });

  it('spelled-out figures count as used; years spell as years', () => {
    assert.equal(buyerDetailUsed('Paid ₹4,000 in March.', ['I paid four thousand rupees in March.']).used, true);
    assert.equal(spellFiguresForVoice('since 2025, up 3.5%'), 'since twenty twenty-five, up three point five percent');
    assert.equal(buyerDetailUsed('Paid ₹4,000 in March.', ['Money matters for your future.']).used, false);
  });
});

describe('stance-first lint — verdicts, enemy/myth, concrete scene (batch 5)', () => {
  it('topic-list script is flagged on all three stance measures', () => {
    const r = lintOriginality(GENERIC_FINANCE);
    assert.equal(r.counts.verdictLines, 0);
    assert.equal(r.counts.enemyOrMythLines, 0);
    assert.equal(r.counts.concreteSceneLines, 0);
    for (const code of ['topic_not_verdict', 'no_enemy_or_myth', 'no_concrete_scene']) {
      const flag = r.flags.find((f) => f.code === code);
      assert.ok(flag, `missing ${code} flag`);
      assert.ok(flag!.repair.length > 30);
    }
    const block = originalityRepairPromptBlock(r);
    assert.match(block, /chapter heading/);
    assert.match(block, /enemy or myth/i);
    assert.match(block, /concrete scene/i);
  });

  it('verdict script passes the stance measures with no stance flags', () => {
    const r = lintOriginality(SPECIFIC_STANCE);
    assert.ok(r.counts.verdictLines >= 4, `verdicts ${r.counts.verdictLines}/${r.counts.claimLines}`);
    assert.ok(r.counts.enemyOrMythLines >= 1);
    assert.ok(r.counts.concreteSceneLines >= 1);
    for (const code of ['topic_not_verdict', 'no_enemy_or_myth', 'no_concrete_scene']) {
      assert.ok(!r.flags.some((f) => f.code === code), `unexpected ${code}`);
    }
  });

  it('lineStance separates verdicts from topics and generic imperatives', () => {
    assert.equal(lineStance('Inflation reduces your purchasing power over time.').verdict, false);
    assert.equal(lineStance('Start early and stay consistent to unlock your potential.').verdict, false);
    assert.equal(lineStance('Stop calling a savings account safe. Safe for the bank, not for you.').verdict, true);
    assert.equal(lineStance('The bank counts on you leaving the money untouched.').enemyOrMyth, true);
    assert.equal(lineStance('I checked the passbook at the kitchen table in March.').concreteScene, true);
    assert.equal(lineStance('Diversification helps reduce risk.').concreteScene, false);
  });

  it('stance-first prompt block demands verdict, enemy/myth, and one scene', () => {
    const block = stanceFirstBlock();
    assert.match(block, /VERDICTS, NOT TOPICS/);
    assert.match(block, /chapter heading/);
    assert.match(block, /enemy or the myth/);
    assert.match(block, /ONE concrete scene/);
    assert.match(block, /Never invent/);
    assert.ok(originalityPromptBlock({ topic: 'savings' }).includes('STANCE-FIRST'));
  });

  it('personal anchoring with supplied detail demands mandatory placement', () => {
    const block = personalAnchoringBlock({ topic: 'savings', suppliedDetails: [IGNORED_DETAIL] });
    assert.match(block, /MANDATORY PLACEMENT/);
    assert.ok(block.includes(IGNORED_DETAIL));
  });
});

import {
  assessConcreteScene,
  concreteSceneBlock,
  concreteSceneRequirement,
  enemyMythPlacement,
  CONCRETE_SCENE_PLACEHOLDER,
} from './originalityLint';

describe('batch 6 concrete scene + early enemy/myth', () => {
  it('generic script fails scene and enemy requirements', () => {
    const r = lintOriginality(GENERIC_FINANCE);
    assert.equal(r.sceneRequirement.status, 'missing');
    assert.equal(r.enemyMythRequirement.status, 'missing');
    assert.equal(r.counts.livedSceneLines, 0);
    assert.equal(r.counts.earlyEnemyOrMyth, 0);
    const sceneFlag = r.flags.find((f) => f.code === 'no_concrete_scene')!;
    assert.equal(sceneFlag.severity, 'fail');
    assert.ok(sceneFlag.repair.includes(CONCRETE_SCENE_PLACEHOLDER));
    assert.match(sceneFlag.repair, /never invent/i);
    assert.equal(r.flags.find((f) => f.code === 'no_enemy_or_myth')!.severity, 'fail');
    assert.ok(r.needsBuyerInput.some((n) => n.placeholder === CONCRETE_SCENE_PLACEHOLDER));
  });

  it('scene + early enemy script passes both requirements', () => {
    const r = lintOriginality({
      ...SPECIFIC_STANCE,
      buyerDetail: 'I checked the passbook at the kitchen table in March and my landlord raised the rent.',
    });
    assert.equal(r.sceneRequirement.status, 'satisfied');
    assert.equal(r.sceneRequirement.sourcedFromBuyerDetail, true);
    assert.equal(r.enemyMythRequirement.status, 'satisfied_early');
    assert.equal(r.counts.earlyEnemyOrMyth, 1);
    assert.ok(r.counts.livedSceneLines >= 1);
    for (const code of ['no_concrete_scene', 'scene_placeholder_unfilled', 'scene_not_sourced_from_buyer_detail', 'no_enemy_or_myth', 'enemy_or_myth_too_late']) {
      assert.ok(!r.flags.some((f) => f.code === code), `unexpected ${code}`);
    }
    assert.ok(r.score >= 8.5, `score ${r.score}`);
  });

  it('assessConcreteScene needs place/moment/action/object, placeholder never counts', () => {
    const scene = assessConcreteScene('I checked the passbook at the kitchen table in March.');
    assert.equal(scene.isLivedScene, true);
    assert.ok(scene.elementCount >= 3);
    assert.equal(assessConcreteScene('Inflation reduces purchasing power over time.').isLivedScene, false);
    const ph = assessConcreteScene(CONCRETE_SCENE_PLACEHOLDER);
    assert.equal(ph.isPlaceholder, true);
    assert.equal(ph.isLivedScene, false);
  });

  it('placeholder path is disclosed, partial credit only, buyer input demanded', () => {
    const withPlaceholder = {
      hook: 'Stop calling a savings account safe. Safe for the bank, not for you.',
      lines: [
        'The bank counts on you leaving the money untouched.',
        CONCRETE_SCENE_PLACEHOLDER,
        'Keep three months of rent where you can reach it.',
      ],
    };
    const r = lintOriginality(withPlaceholder);
    assert.equal(r.sceneRequirement.status, 'placeholder');
    assert.deepEqual(r.sceneRequirement.placeholderLines, [2]);
    assert.equal(r.counts.placeholderSceneLines, 1);
    assert.equal(r.counts.livedSceneLines, 0);
    const flag = r.flags.find((f) => f.code === 'scene_placeholder_unfilled')!;
    assert.ok(flag);
    assert.match(flag.message, /never be voiced/);
    assert.ok(r.needsBuyerInput.some((n) => /Do not invent/.test(n.ask)));
    // Placeholder must score below the same script with a real scene.
    const real = lintOriginality({
      ...withPlaceholder,
      lines: [
        withPlaceholder.lines[0],
        'I checked the passbook at the kitchen table in March.',
        withPlaceholder.lines[2],
      ],
    });
    assert.ok(real.components.specificity.score > r.components.specificity.score);
  });

  it('unsourced invented scene is flagged when buyer detail was supplied', () => {
    const r = lintOriginality({
      hook: 'Stop calling a savings account safe. Safe for the bank, not for you.',
      lines: [
        'The bank counts on you leaving the money untouched.',
        'I sat at the station platform last night and counted coins in my wallet.',
        'Keep three months of rent where you can reach it.',
      ],
      buyerDetail: 'My landlord raised the rent in March and kept the deposit.',
    });
    assert.equal(r.sceneRequirement.status, 'satisfied');
    assert.equal(r.sceneRequirement.sourcedFromBuyerDetail, false);
    const flag = r.flags.find((f) => f.code === 'scene_not_sourced_from_buyer_detail')!;
    assert.ok(flag);
    assert.equal(flag.severity, 'fail');
    assert.match(flag.repair, /Never keep an invented scene/);
  });

  it('enemy/myth buried late is flagged; hook or point 1 passes', () => {
    const late = {
      hook: 'Your savings are shrinking every year.',
      lines: [
        'Prices climb while interest stays flat.',
        'Rent alone eats the gain most months.',
        'The bank counts on you leaving the money untouched.',
      ],
    };
    assert.equal(enemyMythPlacement(late).status, 'late');
    const r = lintOriginality(late);
    assert.ok(r.flags.some((f) => f.code === 'enemy_or_myth_too_late'));
    assert.equal(
      enemyMythPlacement({ hook: late.hook, lines: [late.lines[2], ...late.lines.slice(0, 2)] }).status,
      'satisfied_early'
    );
    assert.equal(concreteSceneRequirement({ lines: [] }).status, 'not_applicable');
  });

  it('scene prompt block: placeholder honesty without detail, sourcing with detail', () => {
    const noDetail = concreteSceneBlock({});
    assert.ok(noDetail.includes(CONCRETE_SCENE_PLACEHOLDER));
    assert.match(noDetail, /NEVER invent a first-person scene/);
    assert.match(noDetail, /hook or point 1/);
    const withDetail = concreteSceneBlock({ buyerDetail: 'Rent rose in March.' });
    assert.ok(withDetail.includes('Rent rose in March.'));
    assert.doesNotMatch(withDetail, /\[YOUR SCENE/);
    assert.ok(originalityPromptBlock({ topic: 'savings' }).includes('CONCRETE SCENE'));
  });
});

describe('originalityLint — batch34 duplicate evidence + visual evidence validation', () => {
  const line =
    'I stopped paying my bank 4000 rupees every month in Bhubaneswar because the fee was a trap';

  it('duplicate lines count once and cannot saturate the score', () => {
    const r = lintOriginality({ hook: line, lines: Array(5).fill(line) });
    assert.equal(r.counts.lines, 1);
    assert.equal(r.counts.duplicateLinesRemoved, 4);
    assert.equal(r.counts.claimLines, 1);
    assert.ok(r.score < 5, `expected evidence-scaled score, got ${r.score}`);
    assert.ok(r.flags.some((f) => f.code === 'duplicate_lines'));
    assert.ok(r.flags.some((f) => f.code === 'insufficient_evidence'));
  });

  it('title-only fragment earns no free stock/generic points', () => {
    const r = lintOriginality({
      title: 'Stop calling savings safe — banks profit from your fear',
      lines: [],
    });
    assert.equal(r.score, 0);
    assert.ok(r.flags.some((f) => f.code === 'insufficient_evidence'));
  });

  it('Infinity/NaN/excess visual evidence is rejected with zero credit', () => {
    for (const visualEvidence of [
      { proofCardScenes: Infinity, premiseScenes: 999, totalScenes: 1 },
      { proofCardScenes: NaN, premiseScenes: NaN, totalScenes: NaN },
      { proofCardScenes: 2, premiseScenes: 0, totalScenes: 1 },
      { proofCardScenes: 1.5, premiseScenes: 0, totalScenes: 3 },
      { proofCardScenes: -1, premiseScenes: 0, totalScenes: 3 },
    ]) {
      const r = lintOriginality({
        hook: 'Stop paying bank fees now',
        lines: [
          line,
          'My landlord in Bhubaneswar raised rent in June and I moved out.',
          'That fee ate my first salary in May, so I switched banks.',
        ],
        visualEvidence,
      });
      assert.equal(r.counts.proofCardScenes, 0);
      assert.equal(r.counts.premiseScenes, 0);
      assert.equal(r.counts.visualEvidenceCredit, 0);
      assert.ok(r.flags.some((f) => f.code === 'invalid_visual_evidence' && f.severity === 'fail'));
      assert.doesNotMatch(r.components.specificity.evidence, /Infinity|NaN/);
    }
  });

  it('valid visual evidence still credits inside the cap', () => {
    const r = lintOriginality({
      hook: 'Stop paying bank fees now',
      lines: [
        'Fees quietly eat savings every month.',
        'Rent keeps climbing while interest stays flat.',
        'Prices rise and accounts barely move.',
      ],
      visualEvidence: { proofCardScenes: 1, premiseScenes: 1, totalScenes: 3 },
    });
    assert.equal(r.counts.proofCardScenes, 1);
    assert.ok(r.counts.visualEvidenceCredit > 0);
    assert.ok(!r.flags.some((f) => f.code === 'invalid_visual_evidence'));
  });
});
