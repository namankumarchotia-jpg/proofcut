import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { THEME_LIST, THEME_PACKS, type ThemeId } from './themeSystem';
import {
  applyManualThemeSelection,
  buildRunSettingsFromSuggestion,
  createInitialThemeWorkflowState,
  formatAutoThemeDirectiveForPrompt,
  hasReelTopic,
  suggestAutoTheme,
  TopicRequiredError,
  type AutoThemeGoal,
} from './autoTheme';
import {
  assertHookIsFresh,
  assertHookQuality,
  buildTopicPromptSection,
  checkHookQuality,
  collectAllPackExemplars,
  DIRECTIVE_EXEMPLARS_LABEL,
  DIRECTIVE_TOPIC_LABEL,
  extractTopicFromDirective,
  HookFreshnessError,
  isTooSimilar,
  measureSimilarity,
  runWithHookGuard,
  stripStyleExemplarsBlock,
  topicKeywords,
} from './hookGuard';

// Each topic is known to classify to its theme via suggestAutoTheme.
const TOPIC_FOR_THEME: Record<ThemeId, string> = {
  finance: 'personal finance index funds and inflation',
  fitness: 'gym hypertrophy workout form mistakes',
  travel: 'hidden medieval village travel itinerary',
  tech_news: 'AI coding workflow and local LLM news',
  comedy: 'relatable awkward office humor skit',
  education: 'real estate mortgage math and history explainer',
  motivation: 'uncompromising morning routine discipline',
  product_food: '48h sourdough bread recipe and taste test',
  cinematic: '4 am street photography cinematic short film',
  dead_deeds: '11pm founder diary building in public dead deeds',
  true_crime: 'unsolved cold case mystery 1998 timeline',
};

const GOALS: AutoThemeGoal[] = ['balanced', 'saves', 'reach_shares', 'followers'];

describe('Round 15 canned-hook fix', () => {
  it('TEST 1 — no sample leakage in the directive', () => {
    const allExemplars = collectAllPackExemplars();
    assert.ok(allExemplars.length > 0, 'expected pack exemplars to exist');
    for (const pack of THEME_LIST) {
      const topic = TOPIC_FOR_THEME[pack.id];
      for (const goal of GOALS) {
        for (const emotion of ['low_arousal', 'auto'] as const) {
          const suggestion = suggestAutoTheme({ topicOrNiche: topic, goal, emotion })!; // clean canned topics
          assert.equal(
            suggestion.themeId,
            pack.id,
            `topic "${topic}" should classify to ${pack.id} (goal ${goal}, emotion ${emotion})`
          );
          const settings = buildRunSettingsFromSuggestion(suggestion)!;
          assert.ok(!('primaryHookTemplate' in settings), 'primaryHookTemplate must be gone');
          assert.equal(settings.sourceTopic, topic);
          assert.ok(Array.isArray(settings.hookStyleExemplars));
          assert.ok(settings.hookStyleExemplars.length > 0, 'expected non-empty hookStyleExemplars');
          assert.equal(typeof settings.hookAngle, 'string');
          assert.ok(settings.hookAngle.length > 0, 'expected a non-empty hookAngle');
          for (const ex of pack.hookExemplars) {
            assert.ok(!settings.hookAngle.includes(ex), 'hookAngle must not contain a pack exemplar');
          }
          const directive = formatAutoThemeDirectiveForPrompt(settings, pack.name);
          assert.ok(directive.includes(DIRECTIVE_TOPIC_LABEL), 'directive must carry the TOPIC label');
          assert.ok(directive.includes(topic), 'directive must contain the topic');
          assert.ok(directive.includes(DIRECTIVE_EXEMPLARS_LABEL), 'directive must carry the STYLE EXEMPLARS label');
          // At least one exemplar is present in the full directive (inside the block),
          // so the stripped-directive check below is meaningful.
          assert.ok(
            allExemplars.some((ex) => directive.includes(ex)),
            'directive must include at least one exemplar inside the STYLE EXEMPLARS block'
          );
          const stripped = stripStyleExemplarsBlock(directive);
          for (const ex of allExemplars) {
            assert.ok(!stripped.includes(ex), `exemplar must not leak outside the STYLE EXEMPLARS block: "${ex}"`);
          }
          assert.equal(extractTopicFromDirective(directive), topic);
        }
      }
    }
  });

  it('TEST 2 — a new topic gives a new hook', async () => {
    const exemplars = collectAllPackExemplars();
    const makeFakeHook = (topic: string) => {
      const keyword = topicKeywords(topic)[0] ?? 'topic';
      return `Your ${keyword} habit quietly beats motivation.`;
    };
    const topicA = 'personal finance index funds and inflation';
    const topicB = 'sleep hygiene morning light routine';
    const hookA = await runWithHookGuard(async () => makeFakeHook(topicA), exemplars, topicA);
    const hookB = await runWithHookGuard(async () => makeFakeHook(topicB), exemplars, topicB);
    assert.notEqual(hookA, hookB, 'two topics must give different hooks');
    for (const [hook, topic] of [
      [hookA, topicA],
      [hookB, topicB],
    ] as const) {
      const keywords = topicKeywords(topic);
      assert.ok(
        keywords.some((k) => hook.toLowerCase().includes(k)),
        `hook must contain a topic keyword: "${hook}"`
      );
      for (const ex of exemplars) {
        assert.ok(!isTooSimilar(hook, ex), `hook must differ from exemplar: "${ex}"`);
        assert.ok(measureSimilarity(hook, ex) < 0.5, `hook similarity to exemplar must be < 0.5: "${ex}"`);
      }
    }
    // The TOPIC appears exactly once in the topic prompt section, as the TOPIC line,
    // and every exemplar appears only after the STYLE EXEMPLARS label.
    const section = buildTopicPromptSection(topicA, exemplars);
    const topicOccurrences = section.split(topicA).length - 1;
    assert.equal(topicOccurrences, 1, 'topic must appear exactly once in the topic prompt section');
    const exemplarsBlock = section.slice(section.indexOf(DIRECTIVE_EXEMPLARS_LABEL));
    for (const ex of exemplars) {
      assert.ok(exemplarsBlock.includes(ex), 'exemplar must appear after the STYLE EXEMPLARS label');
    }
    // The directives for the two topics differ and each contains its own topic.
    const directiveA = formatAutoThemeDirectiveForPrompt(
      buildRunSettingsFromSuggestion(suggestAutoTheme({ topicOrNiche: topicA, goal: 'balanced' })!)!,
      THEME_PACKS.finance.name
    );
    const directiveB = formatAutoThemeDirectiveForPrompt(
      buildRunSettingsFromSuggestion(suggestAutoTheme({ topicOrNiche: topicB, goal: 'balanced' })!)!,
      THEME_PACKS.fitness.name
    );
    assert.notEqual(directiveA, directiveB, 'directives for two topics must differ');
    assert.ok(directiveA.includes(topicA));
    assert.ok(directiveB.includes(topicB));
  });

  it('TEST 3 — the guard rejects canned output', async () => {
    const exemplars = collectAllPackExemplars();
    const topic = 'personal finance index funds and inflation';
    const financeExemplar = THEME_PACKS.finance.hookExemplars[0];
    assert.ok(financeExemplar && financeExemplar.length > 0, 'expected a finance exemplar');
    assert.throws(
      () => assertHookIsFresh(financeExemplar, exemplars, topic),
      (err: unknown) => err instanceof HookFreshnessError
    );
    // 11 Dec: generation must not hard-fail on hook freshness. Canned
    // output twice -> one retry, then deterministic repair / labelled
    // fallback that passes the guard and is disclosed via onEnsured.
    let calls = 0;
    let ensuredSource = '';
    const ensuredHook = await runWithHookGuard(
      async () => {
        calls += 1;
        return financeExemplar;
      },
      exemplars,
      topic,
      (ensured) => { ensuredSource = ensured.source; }
    );
    assert.equal(calls, 2, 'guard must retry exactly once (two calls total)');
    assert.notEqual(ensuredHook, financeExemplar, 'canned exemplar must never ship as the hook');
    assert.ok(ensuredSource === 'repaired' || ensuredSource === 'fallback_template', ensuredSource);
    assertHookIsFresh(ensuredHook, exemplars, topic);
    // No topic keyword.
    assert.throws(
      () => assertHookIsFresh('Something completely unrelated about cooking pasta', exemplars, topic),
      (err: unknown) => err instanceof HookFreshnessError
    );
    // Empty hook.
    assert.throws(
      () => assertHookIsFresh('', exemplars, topic),
      (err: unknown) => err instanceof HookFreshnessError
    );
    assert.throws(
      () => assertHookIsFresh('   ', exemplars, topic),
      (err: unknown) => err instanceof HookFreshnessError
    );
  });

  it('TEST 4 — manual path keeps the topic', () => {
    const topic = 'personal finance index funds and inflation';
    const state = applyManualThemeSelection(
      createInitialThemeWorkflowState(),
      'finance',
      undefined,
      topic
    );
    assert.equal(state.runSettings?.sourceTopic, topic);
    assert.equal(hasReelTopic(state), true);
    const directive = formatAutoThemeDirectiveForPrompt(state.runSettings ?? null, THEME_PACKS.finance.name);
    assert.equal(
      extractTopicFromDirective(directive),
      topic,
      'directive TOPIC must be the topic, not the theme name'
    );
    assert.ok(!directive.includes('Finance Explainers') || directive.includes(topic));

    // Switch theme with no new topic: topic carries forward, exemplars/angle reset.
    const switched = applyManualThemeSelection(state, 'fitness');
    assert.equal(switched.runSettings?.sourceTopic, topic, 'topic must carry forward on theme switch');
    assert.deepEqual(switched.runSettings?.hookStyleExemplars, [...THEME_PACKS.fitness.hookExemplars]);
    assert.ok(
      !(switched.runSettings?.hookAngle ?? '').includes('Finance Explainers'),
      'hookAngle must not reference the finance pack name'
    );
    for (const ex of THEME_PACKS.finance.hookExemplars) {
      assert.ok(
        !(switched.runSettings?.hookAngle ?? '').includes(ex),
        'hookAngle must not contain a finance exemplar after switching'
      );
    }

    // No prior settings and no topic: empty sourceTopic, no topic, directive throws.
    const noTopic = applyManualThemeSelection(createInitialThemeWorkflowState(), 'finance');
    assert.equal(noTopic.runSettings?.sourceTopic, '');
    assert.equal(hasReelTopic(noTopic), false);
    assert.throws(
      () => formatAutoThemeDirectiveForPrompt(noTopic.runSettings ?? null, THEME_PACKS.finance.name),
      (err: unknown) => err instanceof TopicRequiredError
    );

    // Custom theme with a topic keeps the topic and has empty exemplars.
    const custom = applyManualThemeSelection(
      createInitialThemeWorkflowState(),
      'custom',
      {
        name: 'My Custom Theme',
        primaryColor: '#ffffff',
        accentColor: '#000000',
        bgHex: '#111111',
        musicMood: 'Custom ambient groove',
        pacingSecondsPerScene: 3.5,
      },
      topic
    );
    assert.equal(custom.runSettings?.sourceTopic, topic);
    assert.deepEqual(custom.runSettings?.hookStyleExemplars, []);
    assert.equal(hasReelTopic(custom), true);
  });
});

describe('hook quality gate (<=9 words, no banned generic opener)', () => {
  it('rejects the live 8 Dec hook shape: 12 words opening "Most people"', () => {
    const live = 'Most people treat index funds like a casino rather than a machine.';
    const issues = checkHookQuality(live);
    assert.equal(issues.length, 2, issues.join('; '));
    assert.match(issues[0], /12 words \(max 9\)/);
    assert.match(issues[1], /most people/);
    assert.throws(() => assertHookQuality(live), HookFreshnessError);
  });

  it('accepts a short specific hook and rejects empty/generic ones', () => {
    assert.deepEqual(checkHookQuality('Your index fund is not a casino'), []);
    assert.deepEqual(checkHookQuality(''), ['empty hook']);
    assert.match(checkHookQuality('Did you know saving works')[0], /did you know/);
    // Banned phrase mid-hook is not an opener.
    assert.deepEqual(checkHookQuality('Why most people quit saving early'), []);
  });

  it('runWithHookGuard retries once on a quality failure, then accepts the fix', async () => {
    const topic = 'personal finance index funds and inflation';
    let calls = 0;
    const hook = await runWithHookGuard(
      async () => {
        calls += 1;
        return calls === 1
          ? 'Most people treat index funds like a casino rather than a machine.'
          : 'Your index fund is not a casino';
      },
      collectAllPackExemplars(),
      topic
    );
    assert.equal(calls, 2);
    assert.equal(hook, 'Your index fund is not a casino');
  });
});
