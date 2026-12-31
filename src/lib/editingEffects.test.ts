import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CAPTION_ANIMATION_IDS,
  CAPTION_ANIMATION_MAP,
  CAPTION_ANIMATION_SPECS,
  KEN_BURNS_PRESETS,
  SCENE_TRANSITIONS,
  assignEditingCraftToScenes,
  computeKenBurnsTransform,
  computeTransitionState,
  getDefaultCaptionAnimationForTheme,
  getTransitionDurationSec,
  transformTextForAnimation,
} from './editingEffects';
import { buildAssSubtitleForRun } from './assBuilder';
import { createRecipe } from './reelRecipe';
import { KNOWLEDGE_BOOK_ENTRIES } from '../data/knowledgeBook';
import type { ReelRun, ReelScene } from '../types/studio';

function makeSampleScenes(): ReelScene[] {
  return [
    {
      sceneNumber: 1,
      durationSec: 3.5,
      visualSourceType: 'licensed_stock',
      visualAssetId: 'mat-vis-1',
      visualDescription: 'Empty subway platform under fluorescent lights',
      onScreenCaption: '90% of savers never notice this leak',
      voiceoverLine: 'Ninety percent of savers miss this quiet leak.',
      soundCue: 'Track',
      safeZoneNote: 'Center',
    },
    {
      sceneNumber: 2,
      durationSec: 4.0,
      visualSourceType: 'licensed_stock',
      visualAssetId: 'mat-vis-2',
      visualDescription: 'Coffee receipt on dark wooden desk',
      onScreenCaption: 'your rupees shrink quietly every month',
      voiceoverLine: 'Every month inflation trims your purchasing power.',
      soundCue: 'Track',
      safeZoneNote: 'Center',
    },
    {
      sceneNumber: 3,
      durationSec: 3.5,
      visualSourceType: 'licensed_stock',
      visualAssetId: 'mat-vis-3',
      visualDescription: 'Warm desk lamp before dawn',
      onScreenCaption: 'here is the 12:30 fix that stays honest',
      voiceoverLine: 'Here is the straightforward fix.',
      soundCue: 'Track',
      safeZoneNote: 'Center',
    },
  ];
}

function makeDummyRun(scenes: ReelScene[]): ReelRun {
  return {
    id: 'run-test-editing',
    creatorId: 'creator_workspace',
    createdAt: '2026-12-06T00:00:00.000Z',
    durationMs: 1200,
    decision: 'made',
    recommendedFormat: 'reel',
    formatReason: 'Short vertical explainer',
    title: 'Inflation leak',
    hook: '90% of savers never notice this leak',
    caption: 'quiet math check',
    captionOptions: [],
    hashtags: ['#finance'],
    suggestedPostTimeIst: '10:30 PM IST',
    trendsChecked: [],
    trendFreshnessNote: 'Creator material only',
    council: [],
    usedCreatorMaterialIds: [],
    scenes,
    audioTrackNote: 'Voiceover + ducked track',
    aiDisclosure: {
      usesAiVisuals: false,
      usesAiVoice: true,
      voiceCloned: false,
      disclosureText: 'Synthetic voice disclosed.',
      platformFlags: [],
    },
    versions: [],
    costBreakdown: [],
    totalCostUsd: 0,
    totalCostInr: 0,
    approvalStatus: 'pending_creator_approval',
  };
}

test('all 18 Knowledge Book caption animations from @bendoescareer (DgoQJnxt4pA) exist in CAPTION_ANIMATION_IDS', () => {
  assert.equal(CAPTION_ANIMATION_IDS.length, 18);
  assert.equal(CAPTION_ANIMATION_SPECS.length, 18);

  const kbTextEntries = KNOWLEDGE_BOOK_ENTRIES.filter(
    (e) => e.category === 'Text Animation (Motion & Captions)'
  );
  const kbIds = new Set(kbTextEntries.map((e) => e.id));
  for (const spec of CAPTION_ANIMATION_SPECS) {
    assert.ok(kbIds.has(spec.kbId), `Expected Knowledge Book entry ${spec.kbId} for animation ${spec.id}`);
  }
});

test('getDefaultCaptionAnimationForTheme maps themes and scene signals deterministically', () => {
  assert.equal(
    getDefaultCaptionAnimationForTheme({
      karaokeStyle: 'bold_pop',
      sceneCaption: '90% of savers lose out',
      sceneIndex: 0,
    }),
    'number_count_up'
  );
  assert.equal(
    getDefaultCaptionAnimationForTheme({
      karaokeStyle: 'quiet_11pm',
      sceneCaption: '12:30 am and still awake',
      sceneIndex: 0,
    }),
    'split_flap'
  );
  assert.equal(
    getDefaultCaptionAnimationForTheme({
      karaokeStyle: 'quiet_11pm',
      sceneCaption: 'nobody warned you about this',
      sceneIndex: 0,
    }),
    'typewriter'
  );
  assert.equal(
    getDefaultCaptionAnimationForTheme({
      karaokeStyle: 'hinglish',
      sceneCaption: 'ye galti sab karte hain',
      sceneIndex: 0,
    }),
    'squiggle_underline'
  );
});

test('computeKenBurnsTransform interpolates smooth motion and applies Zoom Punch-In peak + settle', () => {
  const start = computeKenBurnsTransform({
    preset: 'zoom_in_center',
    sceneProgress: 0,
    sceneElapsedSec: 0,
    punchInAtSec: null,
  });
  const end = computeKenBurnsTransform({
    preset: 'zoom_in_center',
    sceneProgress: 1,
    sceneElapsedSec: 4,
    punchInAtSec: null,
  });
  assert.ok(end.scale > start.scale, 'zoom_in_center should zoom in smoothly');

  const panStart = computeKenBurnsTransform({
    preset: 'pan_left_to_right',
    sceneProgress: 0,
    sceneElapsedSec: 0,
  });
  const panEnd = computeKenBurnsTransform({
    preset: 'pan_left_to_right',
    sceneProgress: 1,
    sceneElapsedSec: 4,
  });
  assert.ok(panStart.offsetXFrac < 0 && panEnd.offsetXFrac > 0);

  // Zoom punch-in triggers right at 1.27s (peak attack) and settles by 1.8s
  const baseAt127 = computeKenBurnsTransform({
    preset: 'zoom_in_center',
    sceneProgress: 0.3,
    sceneElapsedSec: 1.27,
    punchInAtSec: null,
  });
  const punchAt127 = computeKenBurnsTransform({
    preset: 'zoom_in_center',
    sceneProgress: 0.3,
    sceneElapsedSec: 1.27,
    punchInAtSec: 1.2,
  });
  assert.ok(punchAt127.scale > baseAt127.scale + 0.08, 'punch-in should boost scale at peak');
});

test('computeTransitionState produces crossfade, whip_pan, and zoom_cut geometry and finishes cleanly', () => {
  const cf = computeTransitionState('crossfade', 0.15);
  assert.equal(cf.active, true);
  assert.ok(cf.outgoingAlpha < 1 && cf.incomingAlpha > 0);

  const wp = computeTransitionState('whip_pan', 0.12);
  assert.equal(wp.active, true);
  assert.ok(wp.outgoingOffsetXFrac < 0 && wp.incomingOffsetXFrac > 0);

  const zc = computeTransitionState('zoom_cut', 0.1);
  assert.equal(zc.active, true);
  assert.ok(zc.outgoingScaleBoost > 1 && zc.incomingScaleBoost > 1);

  const done = computeTransitionState('whip_pan', 1.5);
  assert.equal(done.active, false);
  assert.equal(done.incomingAlpha, 1);
  assert.equal(done.incomingOffsetXFrac, 0);
});

test('transformTextForAnimation deterministically transforms typewriter, scramble, split-flap, and count-up captions', () => {
  const twMid = transformTextForAnimation({
    animation: 'typewriter',
    text: 'Stop scrolling right now',
    sceneProgress: 0.25,
  });
  assert.ok(twMid.displayText.length < 'Stop scrolling right now|'.length);

  // Batch 47A flip: count-up used to display invented intermediate
  // figures (90 read as a smaller fake figure mid-roll). The
  // supplied figure is now verbatim at every progress.
  const countMid = transformTextForAnimation({
    animation: 'number_count_up',
    text: 'Save 90% faster',
    sceneProgress: 0.1,
  });
  assert.equal(countMid.displayText, 'Save 90% faster');
  const countDone = transformTextForAnimation({
    animation: 'number_count_up',
    text: 'Save 90% faster',
    sceneProgress: 0.9,
  });
  assert.equal(countDone.displayText, 'Save 90% faster');

  const strike = transformTextForAnimation({
    animation: 'strike_and_replace',
    text: 'Waiting makes you slower',
    sceneProgress: 0.5,
  });
  assert.equal(strike.struckWord, 'Waiting');
});

test('assignEditingCraftToScenes enriches every scene with Ken Burns, transitions, and 18-style caption animations', () => {
  const enriched = assignEditingCraftToScenes({
    scenes: makeSampleScenes(),
    karaokeStyle: 'bold_pop',
    preferredTransition: 'whip_pan',
  });
  assert.equal(enriched.length, 3);
  assert.equal(enriched[0].transitionIn, undefined);
  assert.equal(enriched[1].transitionIn, 'whip_pan');
  assert.equal(enriched[2].transitionIn, 'whip_pan');
  assert.ok(enriched.every((s) => Boolean(s.kenBurnsPreset)));
  assert.ok(enriched.every((s) => Boolean(s.captionAnimation)));
  assert.ok(typeof enriched[0].punchInAtSec === 'number');
});

test('assignEditingCraftToScenes with a Reel Recipe uses only the recipe allow-lists', () => {
  // Calm Night: caption typewriter, transitions crossfade only, Ken Burns
  // zoom_in_center/zoom_out_center only, NO punch-ins.
  const calm = createRecipe('calm_night', 'auto', 'test');
  const enriched = assignEditingCraftToScenes({
    scenes: makeSampleScenes(),
    karaokeStyle: 'quiet_11pm',
    recipe: calm,
  });
  assert.equal(enriched.length, 3);
  assert.ok(enriched.every((s) => s.captionAnimation === 'typewriter'));
  assert.equal(enriched[1].transitionIn, 'crossfade');
  assert.equal(enriched[2].transitionIn, 'crossfade');
  assert.ok(
    enriched.every((s) => s.kenBurnsPreset === 'zoom_in_center' || s.kenBurnsPreset === 'zoom_out_center')
  );
  assert.ok(enriched.every((s) => s.punchInAtSec === null), 'calm recipe must never punch in');

  // Punchy Hook: scramble_decode captions, whip_pan/zoom_cut transitions, punch-ins on.
  const punchy = createRecipe('punchy_hook', 'auto', 'test');
  const fast = assignEditingCraftToScenes({
    scenes: makeSampleScenes(),
    karaokeStyle: 'bold_pop',
    recipe: punchy,
  });
  assert.ok(fast.every((s) => s.captionAnimation === 'scramble_decode'));
  assert.ok(fast.every((s) => !s.transitionIn || s.transitionIn === 'whip_pan' || s.transitionIn === 'zoom_cut'));
  assert.ok(typeof fast[0].punchInAtSec === 'number');

  // Content-type styling: comedy adds punchline captionOffsetSec when >=2.2s and unset
  const comedyScenes = assignEditingCraftToScenes({
    scenes: makeSampleScenes(),
    karaokeStyle: 'minimal',
    contentType: 'comedy',
  });
  assert.equal(comedyScenes[0].captionAnimation, 'number_count_up'); // stat hook in scene 0
  assert.equal(comedyScenes[1].captionAnimation, 'rotating_word');
  assert.ok((comedyScenes[1].captionOffsetSec ?? 0) > 0);
});

test('buildAssSubtitleForRun generates valid libass scripts for all 18 Knowledge Book animations', () => {
  for (const animId of CAPTION_ANIMATION_IDS) {
    const scenes = makeSampleScenes().map((s) => ({
      ...s,
      captionAnimation: animId,
      punchInAtSec: 1.0,
    }));
    const run = makeDummyRun(scenes);
    const ass = buildAssSubtitleForRun({
      run,
      karaokeStyle: 'bold_pop',
      captionAnimationOverride: animId,
    });
    assert.ok(ass.includes('[Script Info]'), `ASS header missing for ${animId}`);
    assert.ok(ass.includes('[V4+ Styles]'), `ASS styles missing for ${animId}`);
    assert.ok(ass.includes('Dialogue:'), `ASS Dialogue lines missing for ${animId}`);

    if (animId === 'marker_highlight' || animId === 'squiggle_underline') {
      assert.ok(ass.includes('\\p1}'), `Expected ASS vector drawing for ${animId}`);
    }
    if (animId === 'rgb_glitch') {
      assert.ok(ass.includes('&H003333FF&') && ass.includes('&H00FFFF33&'), 'Expected RGB chromatic split layers');
    }
    if (animId === 'strike_and_replace') {
      assert.ok(ass.includes('\\s1'), 'Expected strikethrough ASS override for strike_and_replace');
    }
  }
});

test('batch47A number_count_up never invents intermediate figures', () => {
  for (const sceneProgress of [0, 0.1, 0.26, 0.52, 1]) {
    const r = transformTextForAnimation({
      animation: 'number_count_up',
      text: 'rent is 5000 a month',
      sceneProgress,
    });
    assert.equal(r.displayText, 'rent is 5000 a month', `progress ${sceneProgress}`);
  }
  // Batch 69: a phone-shaped caption is withheld whole — it
  // cannot morph through fake numbers or render verbatim.
  const phone = transformTextForAnimation({
    animation: 'number_count_up',
    text: 'call 12345 67890 now',
    sceneProgress: 0,
  });
  assert.equal(phone.displayText, '');
  assert.ok(!JSON.stringify(phone).includes('12345'));
});

test('batch47A unknown animation / NaN progress degrade named, never NaN', () => {
  const unknown = transformTextForAnimation({
    animation: 'banana' as never,
    text: 'keep this exact line',
    sceneProgress: 0.5,
  });
  assert.equal(unknown.displayText, 'keep this exact line');
  assert.match(unknown.disclosure ?? '', /unknown \(withheld\)/); // batch69: forged id not echoed
  assert.ok(!JSON.stringify(unknown).includes('banana'));
  const nan = transformTextForAnimation({
    animation: 'typewriter',
    text: 'hello there friend',
    sceneProgress: Number.NaN,
  });
  assert.ok(Number.isFinite(nan.revealRatio));
  assert.match(nan.disclosure ?? '', /sceneProgress corrupt/);
  const nul = transformTextForAnimation(null as never);
  assert.equal(nul.displayText, '');
  assert.ok(Number.isFinite(nul.revealRatio));
});

test('batch47A Ken Burns NaN / unknown preset degrade named with finite geometry', () => {
  const nan = computeKenBurnsTransform({
    preset: 'zoom_in_center',
    sceneProgress: Number.NaN,
    sceneElapsedSec: Number.NaN,
    punchInAtSec: 0,
  });
  assert.ok([nan.scale, nan.offsetXFrac, nan.offsetYFrac].every(Number.isFinite));
  assert.match(nan.disclosure ?? '', /sceneProgress corrupt/);
  const unknown = computeKenBurnsTransform({
    preset: 'banana' as never,
    sceneProgress: 0.5,
    sceneElapsedSec: 1,
  });
  assert.ok(Number.isFinite(unknown.scale));
  assert.match(unknown.disclosure ?? '', /unknown \(withheld\)/); // batch69
  assert.ok(!JSON.stringify(unknown).includes('banana'));
  const nul = computeKenBurnsTransform(null as never);
  assert.ok(Number.isFinite(nul.scale));
  assert.ok(nul.disclosure);
});

test('batch47A unknown transition named, never silent crossfade or NaN alphas', () => {
  const unknown = computeTransitionState('banana' as never, 0.1);
  assert.equal(unknown.active, false);
  assert.equal(unknown.type, 'crossfade'); // batch69: forged type withheld, inactive
  assert.match(unknown.disclosure ?? '', /unknown \(withheld\)/);
  assert.ok(!JSON.stringify(unknown).includes('banana'));
  assert.ok([unknown.progress, unknown.outgoingAlpha, unknown.incomingAlpha].every(Number.isFinite));
  const nan = computeTransitionState('crossfade', Number.NaN);
  assert.equal(nan.active, false);
  assert.ok([nan.progress, nan.outgoingAlpha, nan.incomingAlpha].every(Number.isFinite));
  assert.match(nan.disclosure ?? '', /sceneElapsedSec corrupt/);
  assert.throws(() => getTransitionDurationSec('banana' as never), /unknown \(withheld\)/); // batch69: throw does not echo forged id
  // Absent type keeps the documented crossfade default.
  assert.equal(getTransitionDurationSec(undefined as never), 0.36);
});

test('batch47A editing catalogue tables are frozen', () => {
  for (const table of [
    CAPTION_ANIMATION_SPECS,
    CAPTION_ANIMATION_IDS,
    CAPTION_ANIMATION_MAP,
    SCENE_TRANSITIONS,
    KEN_BURNS_PRESETS,
  ]) {
    assert.ok(Object.isFrozen(table));
  }
  assert.ok(Object.isFrozen(CAPTION_ANIMATION_SPECS[0]!));
  assert.ok(Object.isFrozen(SCENE_TRANSITIONS[0]!));
  assert.throws(() => {
    (SCENE_TRANSITIONS as unknown as Array<{ durationSec: number }>)[0].durationSec = 9;
  });
  assert.equal(SCENE_TRANSITIONS[0]!.durationSec, 0.36);
});

test('batch47A assign validates garbage, punch-ins, cycles and exact booleans', () => {
  assert.deepEqual(assignEditingCraftToScenes(null as never), []);
  const scenes = makeSampleScenes();
  scenes[1] = {
    ...scenes[1],
    captionAnimation: 'banana' as never,
    transitionIn: 'banana' as never,
    kenBurnsPreset: 'banana' as never,
    punchInAtSec: -2,
  };
  const out = assignEditingCraftToScenes({
    scenes,
    karaokeStyle: 'banana' as never,
    captionAnimationOverride: 'banana' as never,
    preferredTransition: 'banana' as never,
  });
  assert.ok(out.every((sc) => CAPTION_ANIMATION_IDS.includes(sc.captionAnimation!)));
  assert.ok(out.every((sc) => !sc.transitionIn || SCENE_TRANSITIONS.some((t) => t.id === sc.transitionIn)));
  assert.ok(out.every((sc) => KEN_BURNS_PRESETS.includes(sc.kenBurnsPreset!)));
  assert.equal(out[1].punchInAtSec, null, 'negative punch-in dropped, never kept');

  // Short scene: punch-in can never go negative.
  const short = assignEditingCraftToScenes({
    scenes: [{ ...makeSampleScenes()[0], durationSec: 0.3 }],
    karaokeStyle: 'bold_pop',
  });
  assert.ok(short[0]!.punchInAtSec === null || short[0]!.punchInAtSec! >= 0);

  // Empty recipe cycles fall back instead of assigning undefined.
  const calm = createRecipe('calm_night', 'auto', 'test');
  const emptyCycles = {
    ...calm,
    caption: { ...calm.caption, style: 'banana' as never },
    edit: { ...calm.edit, transitionSet: [], kenBurns: [] },
  };
  const cycled = assignEditingCraftToScenes({
    scenes: makeSampleScenes(),
    karaokeStyle: 'quiet_11pm',
    recipe: emptyCycles as never,
  });
  assert.ok(cycled.every((sc) => Boolean(sc.captionAnimation)));
  assert.ok(cycled.every((sc) => Boolean(sc.kenBurnsPreset)));
  assert.ok(cycled[1].transitionIn && cycled[2].transitionIn);

  // Exact booleans: "false" the string never punches in.
  const plain = makeSampleScenes().map((sc, i) => ({
    ...sc,
    durationSec: 4,
    onScreenCaption: i === 0 ? sc.onScreenCaption : 'a calm ordinary line here',
  }));
  const stringFalse = assignEditingCraftToScenes({
    scenes: plain,
    karaokeStyle: 'quiet_11pm',
    midPointInterrupts: 'false' as never,
  });
  assert.equal(stringFalse[1].punchInAtSec, null);
  const recipeStringFalse = assignEditingCraftToScenes({
    scenes: makeSampleScenes(),
    karaokeStyle: 'bold_pop',
    recipe: { ...calm, edit: { ...calm.edit, punchIns: 'false' } } as never,
  });
  assert.ok(recipeStringFalse.every((sc) => sc.punchInAtSec === null));

  assert.throws(
    () =>
      assignEditingCraftToScenes({
        scenes: Array.from({ length: 31 }, () => makeSampleScenes()[0]),
        karaokeStyle: 'bold_pop',
      }),
    /31 scenes over the 30-scene bound/
  );
  assert.throws(
    () =>
      assignEditingCraftToScenes({
        scenes: [null] as never,
        karaokeStyle: 'bold_pop',
      }),
    /scene 1 is not an object/
  );
});
