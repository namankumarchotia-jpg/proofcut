import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  TEXT_ANIMATION_PRESETS,
  auditBrain,
  breakdownAudit,
  breakingBeliefGate,
  commentKeywordGate,
  formatRemixGate,
  productHeroAudit,
  selectSoundPlan,
  selectTextAnimation,
  tempoContrastAudit,
  auditHookStack,
  brainPromptBlock,
  captionModeAudit,
  captionReadabilityAudit,
  captionRevealMode,
  detectCaptionScript,
  firstSecondChecklist,
  fourMistakeHookDiagnostic,
  openLoopAudit,
  patternInterruptCadenceAudit,
  promiseMatchedCta,
  safeZoneViolations,
  selectBrainPlan,
  selectRapidListVariant,
  selectVerdictBudgetMode,
} from './brainRules';
import type { ReelScene } from '../types/studio';

function scene(partial: Partial<ReelScene>): ReelScene {
  return {
    sceneNumber: 1,
    durationSec: 3,
    visualSourceType: 'licensed_stock',
    visualDescription: 'person at a desk',
    onScreenCaption: 'short caption',
    voiceoverLine: 'You are losing money every single month',
    soundCue: '',
    safeZoneNote: '',
    ...partial,
  } as ReelScene;
}

describe('selectBrainPlan', () => {
  it('picks rapid list + number hook for list topics automatically', () => {
    const plan = selectBrainPlan({ topic: '7 mistakes killing your Instagram growth' });
    assert.equal(plan.suggestedFormat, 'rapid_list');
    assert.equal(plan.hookFamily, 'number');
    assert.equal(plan.cadenceProfile, 'rapid');
    assert.ok(plan.reasons.length > 0);
  });

  it('picks mistake hook + recognition-proof for finance', () => {
    const plan = selectBrainPlan({ topic: 'index fund investing for beginners' });
    assert.equal(plan.hookFamily, 'mistake');
    assert.deepEqual(plan.hookTriggers, ['loss_aversion', 'curiosity_gap']);
    assert.equal(plan.structure, 'recognition_proof');
  });

  it('keeps user caption mode and locks style choices', () => {
    const plan = selectBrainPlan({ topic: 'gym tips', captionMode: 'roman_hinglish' });
    assert.equal(plan.captionMode, 'roman_hinglish');
    assert.equal(plan.styleLock.captionMode, 'roman_hinglish');
  });
});

describe('promiseMatchedCta', () => {
  it('matches one CTA to the promise', () => {
    assert.equal(promiseMatchedCta('grow series followers', 'Day 3 of my series').type, 'follow_series');
    assert.equal(promiseMatchedCta('get WhatsApp enquiries', 'salon offer').type, 'link');
    assert.equal(promiseMatchedCta(undefined, 'how to edit reels').type, 'save');
    assert.equal(promiseMatchedCta(undefined, 'funny gym transformation').type, 'loop');
  });
});

describe('brainPromptBlock', () => {
  it('carries distilled rules without invented metrics', () => {
    const block = brainPromptBlock(selectBrainPlan({ topic: 'finance mistakes' }));
    assert.match(block, /Hook stack/);
    assert.match(block, /First second/);
    assert.match(block, /One CTA only/);
    assert.doesNotMatch(block, /\d+(\.\d+)?x\b|proven|guaranteed/i);
  });

  it('asks for Roman Hinglish captions in that mode', () => {
    const block = brainPromptBlock(
      selectBrainPlan({ topic: 'editing tips', captionMode: 'roman_hinglish' })
    );
    assert.match(block, /Roman Hinglish/);
  });
});

describe('hook audits', () => {
  it('flags title duplicating the caption', () => {
    const issues = auditHookStack({
      spokenLine: 'Stop posting like this',
      titleText: 'Posting mistakes to avoid',
      firstCaption: 'Posting mistakes to avoid',
      firstVisualDescription: 'phone in hand',
    });
    assert.ok(issues.some((i) => i.code === 'hook_title_duplicates_caption'));
  });

  it('four-mistake diagnostic catches greeting delay and missing audience', () => {
    const result = fourMistakeHookDiagnostic('Hey guys welcome back to my channel');
    assert.equal(result.delay.pass, false);
    const good = fourMistakeHookDiagnostic('You are paying tax wrong every year');
    assert.equal(good.delay.pass, true);
    assert.equal(good.irrelevance.pass, true);
    assert.equal(good.disinterest.pass, true);
  });

  it('first-second checklist flags greeting, missing title, static open', () => {
    const issues = firstSecondChecklist({
      firstSpokenLine: 'Hello everyone, today we will learn editing',
      titleAtZero: false,
      firstSceneHasMotion: false,
    });
    assert.equal(issues.length, 3);
  });
});

describe('structure audits', () => {
  it('open-loop audit flags a very long stretch', () => {
    const issues = openLoopAudit([scene({ durationSec: 14 }), scene({ sceneNumber: 2, durationSec: 3 })]);
    assert.ok(issues.some((i) => i.code === 'open_loop_long_stretch'));
  });

  it('cadence audit uses the format profile, not a universal rule', () => {
    const slow = [1, 2, 3, 4].map((n) => scene({ sceneNumber: n, durationSec: 6 }));
    assert.ok(
      patternInterruptCadenceAudit(slow, 'explainer').some((i) => i.code === 'cadence_too_slow')
    );
    assert.equal(patternInterruptCadenceAudit(slow, 'cinematic').length, 0);
    const frantic = [1, 2, 3, 4].map((n) => scene({ sceneNumber: n, durationSec: 0.8 }));
    assert.ok(
      patternInterruptCadenceAudit(frantic, 'story').some((i) => i.code === 'cadence_too_frantic')
    );
  });
});

describe('caption guards', () => {
  it('flags captions below minimum reading time', () => {
    const issues = captionReadabilityAudit([
      scene({ onScreenCaption: 'one two three four five six seven eight', durationSec: 1.5 }),
    ]);
    assert.ok(issues.some((i) => i.code === 'caption_reading_rate'));
  });

  it('reveal mode follows speech pace', () => {
    assert.equal(captionRevealMode({ wordsPerSecond: 3.6 }), 'per_word');
    assert.equal(captionRevealMode({ wordsPerSecond: 2.2, niche: 'finance' }), 'per_phrase');
  });

  it('caption mode audit discloses script mismatch honestly', () => {
    assert.equal(detectCaptionScript('नमस्ते दुनिया'), 'devanagari');
    assert.equal(detectCaptionScript('yeh galti mat karo'), 'latin');
    const issues = captionModeAudit(
      [scene({ onScreenCaption: 'yeh galti mat karo' })],
      'devanagari_hindi'
    );
    assert.ok(issues.some((i) => i.code === 'caption_mode_mismatch'));
    assert.match(issues[0].message, /No transliteration engine/);
  });
});

describe('safe zones', () => {
  it('flags boxes inside platform unsafe zones', () => {
    const violations = safeZoneViolations({ x: 900, y: 1500, width: 150, height: 80 }, 'all');
    assert.ok(violations.length >= 2);
    assert.deepEqual(
      safeZoneViolations({ x: 150, y: 400, width: 600, height: 100 }, 'all'),
      []
    );
  });
});

describe('auditBrain aggregate', () => {
  it('runs all audits and returns advisory issues', () => {
    const plan = selectBrainPlan({ topic: 'finance mistakes' });
    const issues = auditBrain({
      scenes: [
        scene({ voiceoverLine: 'Hey guys welcome', onScreenCaption: 'welcome' }),
        scene({ sceneNumber: 2, durationSec: 12 }),
      ],
      title: '',
      plan,
    });
    assert.ok(issues.length >= 3);
    assert.ok(issues.every((i) => i.severity === 'warn' || i.severity === 'fail'));
  });
});


describe('batch 2 vocabulary selection', () => {
  it('picks product hero + demo cadence + diegetic arc for product topics', () => {
    const plan = selectBrainPlan({ topic: 'new skincare product launch for our D2C brand' });
    assert.equal(plan.structure, 'product_hero');
    assert.equal(plan.cadenceProfile, 'demo');
    assert.equal(plan.soundPlan.bgmIntro, 'diegetic_arc');
    assert.ok(plan.reasons.some((r) => /product hero/i.test(r)));
  });

  it('picks breakdown for coach/educator breakdown signals', () => {
    const plan = selectBrainPlan({
      topic: 'breakdown of this reel edit',
      niche: 'editing coach',
    });
    assert.equal(plan.structure, 'breakdown');
    assert.equal(plan.cta.type, 'comment');
    assert.equal(plan.cta.placement, 'final');
  });

  it('uses breaking-belief hook only when proof is supplied', () => {
    const withProof = selectBrainPlan({
      topic: 'the myth about posting every day',
      hasProof: true,
    });
    assert.equal(withProof.hookFamily, 'breaking_belief');
    const without = selectBrainPlan({ topic: 'the myth about posting every day' });
    assert.notEqual(without.hookFamily, 'breaking_belief');
    assert.ok(without.reasons.some((r) => /no proof supplied/i.test(r)));
  });

  it('uses comment-keyword CTA only for lead/asset goals with a real asset', () => {
    const plan = selectBrainPlan({
      topic: 'free editing preset walkthrough',
      goal: 'lead generation with a downloadable preset asset',
      hasAssetToSend: true,
    });
    assert.equal(plan.cta.type, 'comment_keyword');
    assert.equal(plan.cta.placement, 'final');
    const noAsset = selectBrainPlan({
      topic: 'free editing preset walkthrough',
      goal: 'lead generation with a downloadable preset asset',
    });
    assert.notEqual(noAsset.cta.type, 'comment_keyword');
    assert.equal(
      promiseMatchedCta('send them the checklist', 'editing', { hasAssetToSend: true }).type,
      'comment_keyword'
    );
  });

  it('picks format remix, red/green flag and blind ranking structures', () => {
    assert.equal(
      selectBrainPlan({ topic: 'my bakery mornings', referenceFormat: 'rapid verdict format' })
        .structure,
      'format_remix'
    );
    assert.equal(
      selectBrainPlan({ topic: 'red flag or green flag: hiring an editor' }).structure,
      'red_green_flag'
    );
    assert.equal(
      selectBrainPlan({ topic: 'blind ranking of editing tools' }).structure,
      'blind_ranking'
    );
  });

  it('user rapid-list request still wins over automatic structure', () => {
    const plan = selectBrainPlan({
      topic: 'product launch',
      rapidListRequested: true,
      referenceFormat: 'verdict format',
    });
    assert.equal(plan.structure, 'rapid_list');
    assert.equal(plan.suggestedFormat, 'rapid_list');
  });

  it('hook-led rapid formats get tonal build-up and never cold-start', () => {
    const plan = selectBrainPlan({ topic: '7 mistakes killing your growth' });
    assert.equal(plan.soundPlan.bgmIntro, 'tonal_buildup');
    assert.equal(plan.soundPlan.neverColdStart, true);
    assert.ok(plan.soundPlan.sfxArc.length >= 3);
    const travel = selectSoundPlan({
      structure: 'open_loop',
      hookFamily: 'curiosity',
      cadenceProfile: 'story',
      haystack: 'travel itinerary for the hills',
    });
    assert.equal(travel.bgmIntro, 'diegetic_arc');
  });
});

describe('batch 2 prompt rules', () => {
  it('carries sound, licence and tempo rules without invented metrics', () => {
    const block = brainPromptBlock(selectBrainPlan({ topic: '7 mistakes killing your growth' }));
    assert.match(block, /never cold-start/i);
    assert.match(block, /licence-unknown/i);
    assert.match(block, /human approval/i);
    assert.match(block, /breather/i);
    assert.doesNotMatch(block, /\d+(\.\d+)?x\b|proven|guaranteed/i);
  });

  it('format remix prompt says structure only, never copy', () => {
    const block = brainPromptBlock(
      selectBrainPlan({ topic: 'bakery mornings', referenceFormat: 'verdict format' })
    );
    assert.match(block, /extract structure only/i);
    assert.match(block, /never copy/i);
  });

  it('breaking-belief prompt demands supplied proof and labels the hypothesis', () => {
    const block = brainPromptBlock(
      selectBrainPlan({ topic: 'the myth about daily posting', hasProof: true })
    );
    assert.match(block, /hypothesis/i);
    assert.match(block, /never fabricate proof/i);
  });

  it('comment-keyword prompt keeps DM automation with the buyer', () => {
    const block = brainPromptBlock(
      selectBrainPlan({
        topic: 'preset walkthrough',
        goal: 'lead asset download',
        hasAssetToSend: true,
      })
    );
    assert.match(block, /short keyword/i);
    assert.match(block, /never auto-DMs/i);
    assert.match(block, /only when a real asset exists/i);
  });
});

describe('tempo contrast audit', () => {
  const timed = (durations: number[]) =>
    durations.map((d, i) => scene({ sceneNumber: i + 1, durationSec: d }));

  it('flags a sub-second burst with no breather after it', () => {
    const issues = tempoContrastAudit(timed([0.5, 0.6, 0.4, 1.2, 0.5, 0.5, 0.5, 3]));
    assert.ok(issues.some((i) => i.code === 'tempo_no_breather'));
  });

  it('accepts a burst followed by a breather hold or slow-mo cue', () => {
    assert.equal(
      tempoContrastAudit(timed([0.5, 0.6, 0.4, 2.5, 1.4, 3])).filter(
        (i) => i.code === 'tempo_no_breather'
      ).length,
      0
    );
    const slowMo = [
      scene({ durationSec: 0.5 }),
      scene({ sceneNumber: 2, durationSec: 0.5 }),
      scene({ sceneNumber: 3, durationSec: 0.5 }),
      scene({ sceneNumber: 4, durationSec: 1.2, visualDescription: 'slow-mo skyline pause' }),
      scene({ sceneNumber: 5, durationSec: 3 }),
    ];
    assert.equal(
      tempoContrastAudit(slowMo).filter((i) => i.code === 'tempo_no_breather').length,
      0
    );
  });

  it('flags uniformly frantic and uniformly flat pacing', () => {
    assert.ok(
      tempoContrastAudit(timed([0.5, 0.6, 0.4, 0.7, 0.5, 0.6])).some(
        (i) => i.code === 'tempo_uniformly_frantic'
      )
    );
    assert.ok(
      tempoContrastAudit(timed([3, 3, 3, 3, 3, 3])).some(
        (i) => i.code === 'tempo_uniformly_flat'
      )
    );
    assert.equal(tempoContrastAudit(timed([0.8, 2.5, 1.4, 3.5, 1.2, 2.8])).length, 0);
  });

  it('is wired into auditBrain', () => {
    const plan = selectBrainPlan({ topic: 'editing pace' });
    const issues = auditBrain({
      scenes: timed([3, 3, 3, 3, 3, 3]),
      title: 'Why your pacing feels flat',
      plan,
    });
    assert.ok(issues.some((i) => i.code === 'tempo_uniformly_flat'));
  });
});

describe('honesty and originality gates', () => {
  it('format remix gate fails on close wording overlap, warns without reference', () => {
    const reference =
      'stop scrolling because this one trick changed how I edit every single reel forever';
    const copied = formatRemixGate({
      referenceStructure: 'hook, trick, payoff',
      generatedText: 'stop scrolling because this one trick changed how I edit every reel',
      referenceText: reference,
    });
    assert.ok(copied.some((i) => i.code === 'format_remix_wording_overlap' && i.severity === 'fail'));
    const diverged = formatRemixGate({
      referenceStructure: 'hook, trick, payoff',
      generatedText: 'our bakery ovens start before sunrise so the first batch lands warm',
      referenceText: reference,
    });
    assert.equal(diverged.length, 0);
    const missing = formatRemixGate({ generatedText: 'a fresh script about bakery mornings' });
    assert.ok(missing.every((i) => i.severity === 'warn'));
    assert.ok(missing.some((i) => i.code === 'format_remix_missing_reference'));
  });

  it('breaking-belief gate fails without proof and warns when undescribed', () => {
    const noProof = breakingBeliefGate({ hasProof: false });
    assert.equal(noProof[0].severity, 'fail');
    assert.match(noProof[0].message, /fall back/i);
    assert.equal(breakingBeliefGate({ hasProof: true })[0].severity, 'warn');
    assert.equal(
      breakingBeliefGate({ hasProof: true, proofDescription: 'screen recording of results' })
        .length,
      0
    );
  });

  it('comment-keyword gate fails without an asset', () => {
    assert.equal(commentKeywordGate({ hasAssetToSend: false })[0].severity, 'fail');
    assert.equal(commentKeywordGate({ hasAssetToSend: true, keyword: 'PRESET' }).length, 0);
    assert.ok(
      commentKeywordGate({ hasAssetToSend: true, keyword: 'send me the preset please' }).some(
        (i) => i.code === 'comment_keyword_not_short'
      )
    );
  });
});

describe('text animation catalogue', () => {
  it('has 18 presets with honest renderable flags', () => {
    assert.equal(TEXT_ANIMATION_PRESETS.length, 18);
    assert.equal(new Set(TEXT_ANIMATION_PRESETS.map((p) => p.id)).size, 18);
    for (const preset of TEXT_ANIMATION_PRESETS) {
      assert.ok(preset.nicheFit.length > 0);
      assert.ok(preset.readabilityNote.length > 0);
      assert.equal(preset.renderable, preset.renderPath === 'ass_ffmpeg');
    }
    assert.ok(TEXT_ANIMATION_PRESETS.some((p) => !p.renderable));
  });

  it('picker matches niche signals deterministically', () => {
    assert.equal(selectTextAnimation({ niche: 'tech software', role: 'title' }).id, 'scramble_decode');
    assert.equal(selectTextAnimation({ niche: 'education coach', role: 'title' }).id, 'marker_highlight');
    assert.equal(
      selectTextAnimation({ niche: 'myth busting price flips', role: 'keyword' }).id,
      'strike_and_replace'
    );
    assert.equal(selectTextAnimation({ niche: 'finance stats', role: 'title' }).id, 'number_count_up');
    assert.equal(selectTextAnimation({ niche: 'tech', role: 'caption' }).id, 'word_stagger');
  });

  it('brain plan carries a title text animation and prompt keeps captions readable', () => {
    const plan = selectBrainPlan({ topic: 'index fund investing for beginners' });
    assert.equal(plan.textAnimation.presetId, 'number_count_up');
    assert.equal(plan.textAnimation.role, 'title');
    assert.match(brainPromptBlock(plan), /captions stay plain and readable/i);
  });
});

describe('product hero and breakdown audits', () => {
  it('accepts a full product hero slot sequence in order', () => {
    const scenes = ['detail', 'reveal', 'pop', 'pov', 'closer'].map((slot) => ({
      slot,
      visualDescription: `${slot} shot`,
    }));
    assert.equal(productHeroAudit(scenes).length, 0);
  });

  it('flags missing detail/closer and out-of-order slots from descriptions', () => {
    const issues = productHeroAudit([
      { visualDescription: 'wide shot of the bottle reveal' },
      { visualDescription: 'macro texture detail close-up' },
    ]);
    assert.ok(issues.some((i) => i.code === 'product_hero_missing_slots'));
    assert.ok(issues.some((i) => i.code === 'product_hero_slot_order'));
    assert.match(
      issues.find((i) => i.code === 'product_hero_missing_slots')!.message,
      /closer/
    );
  });

  it('breakdown audit checks PiP, accumulating list and final request CTA', () => {
    const good = [
      { visualDescription: 'talking head with example clip in picture-in-picture' },
      { visualDescription: 'accumulating numbered list builds beside the example' },
      { visualDescription: 'closing shot', voiceoverLine: 'comment which technique I should teach next' },
    ];
    assert.equal(breakdownAudit(good).length, 0);
    const bad = breakdownAudit([{ visualDescription: 'talking head alone' }]);
    assert.ok(bad.some((i) => i.code === 'breakdown_missing_beats'));
    const earlyCta = breakdownAudit([
      { slot: 'request_cta', visualDescription: 'ask' },
      { slot: 'pip_example', visualDescription: 'example' },
      { slot: 'accumulating_list', visualDescription: 'list' },
    ]);
    assert.ok(earlyCta.some((i) => i.code === 'breakdown_cta_not_final'));
    assert.ok(earlyCta.some((i) => i.code === 'breakdown_beat_order'));
  });
});

describe('hook disinterest false-positive fix', () => {
  it('numbered title plus digit-free voiceover is not disinteresting', () => {
    const result = fourMistakeHookDiagnostic(
      'You are losing money every single month',
      '7 mistakes killing your savings'
    );
    assert.equal(result.disinterest.pass, true);
    assert.equal(result.irrelevance.pass, true);
  });

  it('number words and loss words in the spoken line count as contrast', () => {
    assert.equal(
      fourMistakeHookDiagnostic('Seven reasons your edits lose viewers').disinterest.pass,
      true
    );
    assert.equal(
      fourMistakeHookDiagnostic('This habit will cost you clients').disinterest.pass,
      true
    );
    assert.equal(fourMistakeHookDiagnostic('A video about editing').disinterest.pass, false);
  });

  it('auditBrain passes title plus spoken to the diagnostic', () => {
    const plan = selectBrainPlan({ topic: '7 mistakes killing your savings' });
    const issues = auditBrain({
      scenes: [
        scene({ voiceoverLine: 'You are losing money every single month' }),
        scene({ sceneNumber: 2, durationSec: 2.5 }),
        scene({ sceneNumber: 3, durationSec: 1.4 }),
      ],
      title: '7 mistakes killing your savings',
      plan,
    });
    assert.ok(!issues.some((i) => i.code === 'hook_disinterest'));
  });
});


describe('legacy plan tolerance', () => {
  it('brainPromptBlock does not crash on a plan predating sound/text fields', () => {
    const plan = selectBrainPlan({ topic: 'editing tips' }) as unknown as Record<string, unknown>;
    delete plan.soundPlan;
    delete plan.textAnimation;
    const block = brainPromptBlock(plan as never);
    assert.match(block, /word stagger/i);
    assert.match(block, /music bed/i);
  });
});

describe('rapid-list verdict variant selection (batch 6)', () => {
  it('user override always wins over every signal', () => {
    const sel = selectRapidListVariant({
      topic: 'the myth about saving money, mistakes costing you',
      goal: 'debate and authority',
      userVariant: 'classic_terse',
    });
    assert.equal(sel.variant, 'classic_terse');
    assert.equal(sel.userOverride, true);
    assert.match(sel.reasons[0], /override wins/);
  });

  it('belief/myth and costly finance mistakes pick verdict_5 with reasons', () => {
    const myth = selectRapidListVariant({ topic: 'the myth about posting every day' });
    assert.equal(myth.variant, 'verdict_5');
    assert.match(myth.reasons[0], /4-word spoken budget/);
    const finance = selectRapidListVariant({
      topic: 'mistakes killing your savings',
      niche: 'personal finance',
    });
    assert.equal(finance.variant, 'verdict_5');
    const debate = selectRapidListVariant({
      topic: 'editing habits',
      goal: 'spark debate in the comments',
    });
    assert.equal(debate.variant, 'verdict_5');
  });

  it('big count promise plus stance picks two_tier, count intact', () => {
    const sel = selectRapidListVariant({
      topic: '7 mistakes killing your savings',
      niche: 'personal finance',
    });
    assert.equal(sel.variant, 'two_tier');
    assert.match(sel.reasons[0], /promises 7 points/);
  });

  it('stance niche with list/speed shape picks two_tier; pure tips stay classic', () => {
    const twoTier = selectRapidListVariant({
      topic: 'marketing lessons for coaches',
      goal: 'more views and retention',
    });
    assert.equal(twoTier.variant, 'two_tier');
    const classic = selectRapidListVariant({ topic: 'gym tips and morning habits' });
    assert.equal(classic.variant, 'classic_terse');
    assert.match(classic.reasons[0], /no stance signal/);
  });

  it('plan wiring: rapid-list plans carry variant + reasons, others null', () => {
    const verdictPlan = selectBrainPlan({ topic: 'the myth about daily posting, mistakes costing creators' });
    assert.equal(verdictPlan.structure, 'rapid_list');
    assert.equal(verdictPlan.rapidListVariant.variant, 'verdict_5');
    assert.ok(verdictPlan.reasons.some((r) => /Rapid-list variant verdict_5/.test(r)));
    assert.match(brainPromptBlock(verdictPlan), /Variant: verdict_5/);

    const overridePlan = selectBrainPlan({
      topic: 'my bakery mornings',
      rapidListVariantOverride: 'two_tier',
    });
    assert.equal(overridePlan.structure, 'rapid_list');
    assert.equal(overridePlan.suggestedFormat, 'rapid_list');
    assert.equal(overridePlan.rapidListVariant.variant, 'two_tier');
    assert.equal(overridePlan.rapidListVariant.userOverride, true);
    assert.match(brainPromptBlock(overridePlan), /Variant: two_tier/);

    const normalPlan = selectBrainPlan({ topic: 'index fund investing for beginners' });
    assert.equal(normalPlan.rapidListVariant.variant, null);
  });

  it('legacy plan without rapidListVariant does not crash the prompt block', () => {
    const plan = selectBrainPlan({ topic: '7 mistakes killing your growth' }) as unknown as Record<string, unknown>;
    delete plan.rapidListVariant;
    assert.match(brainPromptBlock(plan as never), /Variant: classic_terse/);
  });
});


describe('verdict budget mode selection (batch 8)', () => {
  it('depth/debate/authority picks long_scenes with disclosed reason', () => {
    const sel = selectRapidListVariant({
      topic: 'mistakes killing your savings', niche: 'personal finance', goal: 'build authority and debate',
    });
    assert.equal(sel.variant, 'verdict_5');
    assert.equal(sel.verdictBudgetMode, 'long_scenes');
    assert.match(sel.reasons[0], /Budget mode long_scenes/);
    const belief = selectVerdictBudgetMode({ topic: 'the myth about daily posting', niche: 'creator coach' });
    assert.equal(belief.mode, 'long_scenes');
  });

  it('speed/retention and default pick tight_words; user mode override wins', () => {
    const speed = selectVerdictBudgetMode({
      topic: 'mistakes killing your savings', niche: 'personal finance', goal: 'more views and retention',
    });
    assert.equal(speed.mode, 'tight_words');
    assert.match(speed.reasons[0], /5–6 words/);
    const dflt = selectRapidListVariant({ topic: 'mistakes killing your savings', niche: 'personal finance' });
    assert.equal(dflt.verdictBudgetMode, 'tight_words');
    const user = selectRapidListVariant({
      topic: 'mistakes killing your savings', niche: 'personal finance',
      goal: 'build authority', userVerdictBudgetMode: 'tight_words',
    });
    assert.equal(user.verdictBudgetMode, 'tight_words');
    assert.equal(user.userOverride, true);
    const userVariant = selectRapidListVariant({ topic: 'anything', userVariant: 'verdict_5', userVerdictBudgetMode: 'long_scenes' });
    assert.equal(userVariant.verdictBudgetMode, 'long_scenes');
  });

  it('non-verdict variants carry no budget mode; plan + prompt disclose it', () => {
    assert.equal(selectRapidListVariant({ topic: 'gym tips and habits' }).verdictBudgetMode, null);
    const plan = selectBrainPlan({
      topic: 'the myth about saving money, mistakes costing you', goal: 'authority and debate',
    });
    assert.equal(plan.rapidListVariant.variant, 'verdict_5');
    assert.equal(plan.rapidListVariant.verdictBudgetMode, 'long_scenes');
    assert.match(brainPromptBlock(plan), /7–9 words in longer 2\.8–3\.2s scenes/);
    const normal = selectBrainPlan({ topic: 'index fund investing for beginners' });
    assert.equal(normal.rapidListVariant.verdictBudgetMode, null);
  });
});
