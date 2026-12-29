import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { THEME_LIST, THEME_PACKS, type ThemeId } from './themeSystem';
import {
  AUTO_THEME_DECISION_RULES,
  applyAutoThemeAcceptance,
  applyManualThemeSelection,
  canStartGeneration,
  confirmThemeWorkflowState,
  createInitialThemeWorkflowState,
  formatAutoThemeDirectiveForPrompt,
  suggestAutoTheme,
  updateRunSettingsManually,
} from './autoTheme';

describe('Auto Theme knowledge base & existing theme pack constraints', () => {
  it('encodes all 15 decision rules from report_0a923f2c.md without altering the 11 existing theme packs', () => {
    assert.equal(AUTO_THEME_DECISION_RULES.length, 15);
    assert.deepEqual(
      AUTO_THEME_DECISION_RULES.map((r) => r.ruleNumber),
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]
    );
    assert.equal(THEME_LIST.length, 11);
    assert.ok(THEME_PACKS.dead_deeds);
    assert.equal(THEME_PACKS.dead_deeds.name, 'Dead Deeds (Founder Voice)');
  });
});

describe('suggestAutoTheme deterministic topic/niche mapping & rule reasons', () => {
  const nicheCases: Array<{ topic: string; expectedTheme: ThemeId }> = [
    { topic: 'personal finance index funds and inflation', expectedTheme: 'finance' },
    { topic: 'gym hypertrophy workout form mistakes', expectedTheme: 'fitness' },
    { topic: 'hidden medieval village travel itinerary', expectedTheme: 'travel' },
    { topic: 'AI coding workflow and local LLM news', expectedTheme: 'tech_news' },
    { topic: 'relatable awkward office humor skit', expectedTheme: 'comedy' },
    { topic: 'real estate mortgage math and history explainer', expectedTheme: 'education' },
    { topic: 'uncompromising morning routine discipline', expectedTheme: 'motivation' },
    { topic: '48h sourdough bread recipe and taste test', expectedTheme: 'product_food' },
    { topic: '4 am street photography cinematic short film', expectedTheme: 'cinematic' },
    { topic: '11pm founder diary building in public dead deeds', expectedTheme: 'dead_deeds' },
    { topic: 'unsolved cold case mystery 1998 timeline', expectedTheme: 'true_crime' },
  ];

  for (const tc of nicheCases) {
    it(`maps "${tc.topic}" to existing pack "${tc.expectedTheme}" with full rule-cited reasons`, () => {
      const suggestion = suggestAutoTheme({ topicOrNiche: tc.topic })!; // clean topic: batch69 null only on corrupt/sensitive
      assert.equal(suggestion.themeId, tc.expectedTheme);
      assert.ok(Object.prototype.hasOwnProperty.call(THEME_PACKS, suggestion.themeId));
      assert.ok(suggestion.themeReasons.length >= 1);
      assert.ok(suggestion.hookStyle.reasons.length >= 2);
      assert.ok(suggestion.pacing.reasons.length >= 2);
      assert.ok(suggestion.captionRules.reasons.length >= 2);
      assert.ok(suggestion.musicRules.reasons.length >= 1);
      assert.ok(suggestion.testingAndCrossPostNotes.length >= 2);

      for (const cit of suggestion.appliedRules) {
        assert.ok(cit.ruleNumber >= 1 && cit.ruleNumber <= 15);
        assert.ok(cit.reason.trim().length > 10);
      }
    });
  }

  it('applies Rule 4 (<15s + Hormozi captions + seamless loop) to short-hit finance niche', () => {
    const res = suggestAutoTheme({
      topicOrNiche: 'personal finance tax saving mistake',
      platform: 'tiktok',
      format: 'talking_head',
    })!;

    assert.equal(res.themeId, 'finance');
    assert.match(res.pacing.targetLengthLabel, /<15s/);
    assert.equal(res.pacing.loopStrategy, 'seamless_loop');
    assert.equal(res.captionRules.karaokeStyle, 'bold_pop');
    assert.match(res.captionRules.wordsPerScreen, /3 words/i);
    assert.ok(res.pacing.reasons.some((r) => r.ruleNumber === 4));
    assert.ok(res.pacing.reasons.some((r) => r.ruleNumber === 6));
    assert.ok(res.pacing.reasons.some((r) => r.ruleNumber === 12));
  });

  it('applies Rule 5 (1-3 min + 10-15s micro-payoffs + clean ending) to deep education / real estate / pets niches', () => {
    const res = suggestAutoTheme({
      topicOrNiche: 'real estate house tour and pet friendly home garden guide',
      platform: 'tiktok',
    })!;

    assert.equal(res.themeId, 'education');
    assert.match(res.pacing.targetLengthLabel, /1–3 min/);
    assert.ok((res.pacing.microPayoffIntervalSec ?? 0) >= 10 && (res.pacing.microPayoffIntervalSec ?? 0) <= 15);
    assert.equal(res.pacing.loopStrategy, 'clean_payoff_end');
    assert.ok(res.pacing.reasons.some((r) => r.ruleNumber === 5));
    assert.ok(res.pacing.reasons.some((r) => r.ruleNumber === 12));
  });

  it('applies Rule 2 for non-follower reach and Rule 3 for saves goal', () => {
    const reach = suggestAutoTheme({
      topicOrNiche: 'productivity habit reset',
      goal: 'reach_shares',
    })!;
    assert.match(reach.hookStyle.ctaDirective, /DM|send/i);
    assert.ok(reach.hookStyle.reasons.some((r) => r.ruleNumber === 2));

    const savesTikTok = suggestAutoTheme({
      topicOrNiche: 'AI workflow prompts',
      goal: 'saves',
      platform: 'tiktok',
    })!;
    assert.match(savesTikTok.pacing.targetLengthLabel, /<15s/);
    assert.ok(savesTikTok.hookStyle.reasons.some((r) => r.ruleNumber === 3));
    assert.ok(savesTikTok.pacing.reasons.some((r) => r.ruleNumber === 3));
  });

  it('applies Rule 7 high-arousal reframe when low-arousal sadness/contentment is detected', () => {
    const res = suggestAutoTheme({
      topicOrNiche: 'feeling lonely and peaceful burnout recovery',
      emotion: 'low_arousal',
    })!;
    assert.match(res.hookStyle.emotionFramingNote, /reframe|awe|amusement|practical/i);
    assert.ok(res.hookStyle.reasons.some((r) => r.ruleNumber === 7));
  });

  it('applies Rule 8 trend velocity gate and Rule 15 music mix (voice 100% / music 5-10%)', () => {
    const saturated = suggestAutoTheme({
      topicOrNiche: 'coffee brewing gear review',
      trendStatus: 'saturated_over_500k',
    })!;
    assert.match(saturated.musicRules.strategyLabel, /skip saturated/i);
    assert.equal(saturated.musicRules.voiceMixPct, 100);
    assert.equal(saturated.musicRules.musicMixRangePct, '5–10%');
    assert.ok(saturated.musicRules.reasons.some((r) => r.ruleNumber === 8));
    assert.ok(saturated.musicRules.reasons.some((r) => r.ruleNumber === 15));

    const rising = suggestAutoTheme({
      topicOrNiche: 'coffee brewing gear review',
      trendStatus: 'rising_early',
    })!;
    assert.match(rising.musicRules.strategyLabel, /rising trend/i);
    assert.ok(rising.musicRules.reasons.some((r) => r.ruleNumber === 8));
  });

  it('applies Rule 9 seasonality (4-6 weeks blend vs <1 week skip) and Rule 11 transformation hold', () => {
    const blend = suggestAutoTheme({
      topicOrNiche: 'skincare winter barrier transformation',
      format: 'transformation',
      seasonalTiming: '4_to_6_weeks',
    })!;
    assert.ok(blend.themeReasons.some((r) => r.ruleNumber === 9));
    assert.match(blend.themeReasons.find((r) => r.ruleNumber === 9)!.reason, /70% evergreen/i);
    assert.ok(blend.pacing.pacingSecondsPerScene >= 4.0);
    assert.ok(blend.pacing.reasons.some((r) => r.ruleNumber === 11));
    assert.equal(blend.captionRules.karaokeStyle, 'minimal');

    const skip = suggestAutoTheme({
      topicOrNiche: 'tax deadline filing tips',
      seasonalTiming: 'under_1_week_unshot',
    })!;
    assert.match(skip.themeReasons.find((r) => r.ruleNumber === 9)!.reason, /skip/i);
  });
});

describe('Accept / manual edit / no-silent-default workflow state', () => {
  it('keeps generation blocked on initial state (no silent default)', () => {
    const initial = createInitialThemeWorkflowState();
    assert.equal(initial.selectedThemeId, null);
    assert.equal(initial.themeConfirmed, false);
    assert.equal(initial.autoThemeAccepted, false);
    assert.equal(canStartGeneration(initial), false);

    // Attempting to confirm without choosing/accepting a theme still blocks generation
    const stillBlocked = confirmThemeWorkflowState(initial);
    assert.equal(canStartGeneration(stillBlocked), false);
  });

  it('accepting Auto Theme populates ThemePicker + run settings and allows manual changes before confirming', () => {
    const initial = createInitialThemeWorkflowState();
    const suggestion = suggestAutoTheme({ topicOrNiche: 'personal finance investing' })!;

    const accepted = applyAutoThemeAcceptance(initial, suggestion);
    assert.equal(accepted.selectedThemeId, 'finance');
    assert.equal(accepted.autoThemeAccepted, true);
    assert.equal(accepted.themeConfirmed, false);
    assert.equal(accepted.runSettings?.karaokeStyle, 'bold_pop');
    assert.equal(accepted.runSettings?.pacingSecondsPerScene, suggestion.pacing.pacingSecondsPerScene);
    assert.equal(canStartGeneration(accepted), false);

    // User switches theme pack to dead_deeds, then manually overrides pacing + caption style before confirming
    const switchedTheme = applyManualThemeSelection(accepted, 'dead_deeds');
    assert.equal(switchedTheme.selectedThemeId, 'dead_deeds');
    assert.equal(switchedTheme.runSettings?.pacingSecondsPerScene, THEME_PACKS.dead_deeds.pacingSecondsPerScene);
    assert.equal(switchedTheme.themeConfirmed, false);
    assert.equal(canStartGeneration(switchedTheme), false);

    const editedRules = updateRunSettingsManually(switchedTheme, {
      pacingSecondsPerScene: 4.5,
      karaokeStyle: 'quiet_11pm',
    });
    assert.equal(editedRules.runSettings?.pacingSecondsPerScene, 4.5);
    assert.equal(editedRules.runSettings?.karaokeStyle, 'quiet_11pm');
    assert.equal(canStartGeneration(editedRules), false);

    // Explicit confirmation unlocks generation and formats directive cleanly
    const confirmed = confirmThemeWorkflowState(editedRules);
    assert.equal(canStartGeneration(confirmed), true);
    const directive = formatAutoThemeDirectiveForPrompt(confirmed.runSettings, THEME_PACKS.dead_deeds.name);
    assert.match(directive, /Dead Deeds/);
    assert.match(directive, /4\.5s\/scene/);

    // Changing theme later resets confirmation back to blocked until re-confirmed
    const reSwitched = applyManualThemeSelection(confirmed, 'education');
    assert.equal(reSwitched.selectedThemeId, 'education');
    assert.equal(canStartGeneration(reSwitched), false);
  });
});
