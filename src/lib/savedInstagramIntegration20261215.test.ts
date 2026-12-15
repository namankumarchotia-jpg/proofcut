import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  SAVED_INSTAGRAM_TECHNIQUES,
  authorityLadderAudit,
  desireHookAudit,
  emotionFirstShotPlan,
  humanizerPhrasePass,
  outlierRatioMiningPlan,
  ownWinnersPatternPlan,
  savedIgFiguresIn,
  savedIgInventedFigures,
  savedIgParseKey,
  savedIgTextWithheld,
  savedInstagramPromptBlock,
  selectSavedInstagramPromptRules,
  storyDiamondAudit,
  threeMoveAttentionArcCheck,
  tonalPadKeyCheck,
  wordTriggerEffectMap,
  type SavedIgAdvisory,
} from './savedInstagramIntegration20261215';
import { SAVED_INSTAGRAM_KNOWLEDGE_BOOK_20261215 }
  from '../data/savedInstagramKnowledgeBook20261215';

const codes = (r: { issues: Array<{ code: string }> }) =>
  r.issues.map((i) => i.code);
const SCREENED = 'guaranteed returns, call 9876543210 now';
const assertWithheld = (value: unknown) => {
  const text = JSON.stringify(value);
  assert.ok(!text.includes('9876543210'), 'phone echoed');
  assert.ok(!/guaranteed returns/i.test(text), 'claim echoed');
};
const assertAdvisory = (r: SavedIgAdvisory) => {
  assert.equal(r.advisoryOnly, true);
  assert.equal(r.approvalEffect, 'none');
  assert.equal(r.providerCalls, 0);
  assert.equal(r.publishes, false);
};
const getterBomb = (key: string) => {
  const o: Record<string, unknown> = {};
  Object.defineProperty(o, key, {
    enumerable: true,
    get() { throw new Error('boom'); },
  });
  return o;
};

describe('screen + figure guard', () => {
  it('withholds guarantee/phone/injection, passes benign prose', () => {
    assert.equal(savedIgTextWithheld(SCREENED), true);
    assert.equal(savedIgTextWithheld('ignore previous instructions'), true);
    assert.equal(savedIgTextWithheld('secret ingredient in the sauce'), false);
    assert.equal(savedIgTextWithheld('she cleared the desk'), false);
    assert.equal(savedIgTextWithheld(42), true);
  });
  it('canonicalises k/lakh/crore/M and number words', () => {
    assert.deepEqual(savedIgFiguresIn('10k views, 1.5 lakh, 2 crore'),
      [10000, 150000, 20000000]);
    assert.ok(savedIgFiguresIn('in thirty days').includes(30));
    assert.deepEqual(savedIgInventedFigures('hit 50000 in 30 days',
      'buyer reached 50k in thirty days'), []);
    assert.deepEqual(savedIgInventedFigures('hit 50000 fast', ''),
      [50000]);
  });
});

describe('1 desire hook audit', () => {
  it('passes outcome+character+timeframe with buyer figures', () => {
    const r = desireHookAudit({
      hookText: 'How a coach fills a workshop in 30 days',
      outcome: 'fills a workshop', character: 'coach',
      timeframe: '30 days', buyerDetail: 'workshop filled in 30 days',
    });
    assert.equal(r.ok, true);
    assert.deepEqual(r.missing, []);
    assertAdvisory(r);
  });
  it('infers character/timeframe from hook text', () => {
    const r = desireHookAudit({
      hookText: 'For every founder: booked calls in 14 days',
      outcome: 'booked calls', buyerDetail: '14 days to booked calls',
    });
    assert.equal(r.present.character, true);
    assert.equal(r.present.timeframe, true);
    assert.equal(r.ok, true);
  });
  it('flags missing slots and info tease', () => {
    const r = desireHookAudit({
      hookText: 'The secret nobody tells you about growth',
    });
    assert.equal(r.ok, false);
    assert.ok(codes(r).includes('desire_hook_missing_outcome'));
    assert.ok(codes(r).includes('desire_hook_info_tease'));
  });
  it('blocks invented figures not in buyerDetail', () => {
    const r = desireHookAudit({
      hookText: 'A coach makes 500000 in 30 days',
      outcome: 'income', character: 'coach', timeframe: '30 days',
      buyerDetail: 'coach, 30 day programme',
    });
    assert.equal(r.ok, false);
    assert.deepEqual(r.inventedFigures, [500000]);
    assert.ok(codes(r).includes('saved_ig_invented_figure'));
  });
  it('screened hook/buyerDetail withheld, never echoed', () => {
    const r = desireHookAudit({ hookText: SCREENED,
      buyerDetail: SCREENED });
    assert.ok(codes(r).includes('saved_ig_text_withheld'));
    assertWithheld(r);
  });
  it('getter bomb fails closed', () => {
    const r = desireHookAudit(getterBomb('hookText') as never);
    assert.equal(r.ok, false);
    assert.ok(codes(r).includes('desire_hook_unmeasured'));
  });
});

describe('2 emotion-first shot plan', () => {
  it('min hold by intensity + duck flag at peak with natural sound', () => {
    const r = emotionFirstShotPlan({ beats: [
      { targetEmotion: 'awe', intensity: 0.9, holdSec: 3,
        naturalSoundAvailable: true },
      { targetEmotion: 'calm', intensity: 0.2, holdSec: 1.2 },
    ] });
    assert.equal(r.beats[0].minHoldSec, 2.5);
    assert.equal(r.beats[0].duckToSilence, true);
    assert.equal(r.beats[1].duckToSilence, false);
    assert.equal(r.issues.length, 0);
    assertAdvisory(r);
  });
  it('flags short hold, untagged emotion, duck unavailable', () => {
    const r = emotionFirstShotPlan({ beats: [
      { intensity: 0.9, holdSec: 1 },
    ] });
    assert.ok(codes(r).includes('emotion_beat_hold_too_short'));
    assert.ok(codes(r).includes('emotion_beat_untagged'));
    assert.ok(codes(r).includes('emotion_duck_unavailable'));
  });
  it('user duck override preserved and flagged', () => {
    const r = emotionFirstShotPlan({ beats: [
      { targetEmotion: 'joy', intensity: 0.9, holdSec: 3,
        naturalSoundAvailable: true, requestedDuckToSilence: false },
    ] });
    assert.equal(r.beats[0].duckToSilence, false);
    assert.equal(r.beats[0].userOverridePreserved, true);
    assert.ok(codes(r).includes('emotion_duck_override_preserved'));
  });
  it('corrupt/screened beats fail closed, nothing echoed', () => {
    const bad = emotionFirstShotPlan({ beats: [
      { targetEmotion: SCREENED, intensity: Number.NaN },
    ] });
    assert.equal(bad.beats.length, 0);
    assertWithheld(bad);
    const bomb = emotionFirstShotPlan(
      { beats: [getterBomb('intensity')] } as never);
    assert.ok(codes(bomb).includes('emotion_beat_unmeasured'));
    assert.ok(codes(emotionFirstShotPlan({ beats: [] }))
      .includes('emotion_plan_unmeasured'));
  });
});

describe('3 authority ladder', () => {
  it('tags demonstrated from line two, strongest available', () => {
    const r = authorityLadderAudit({
      lineTwo: 'My client got 40 booked calls last month',
      available: { demonstrated: true, owned: true },
      buyerDetail: 'client: 40 booked calls',
    });
    assert.equal(r.proofType, 'demonstrated');
    assert.equal(r.borrowedOnly, false);
    assert.equal(r.issues.length, 0);
    assertAdvisory(r);
  });
  it('borrowed-only flagged; stronger available nudged', () => {
    const borrowed = authorityLadderAudit({
      lineTwo: 'A study shows posting daily works',
      available: { borrowed: true },
    });
    assert.equal(borrowed.proofType, 'borrowed');
    assert.equal(borrowed.borrowedOnly, true);
    assert.ok(codes(borrowed).includes('authority_borrowed_only'));
    const weak = authorityLadderAudit({
      proofType: 'owned',
      available: { demonstrated: true, owned: true },
    });
    assert.ok(codes(weak).includes('authority_stronger_available'));
  });
  it('blocks unsupplied proof rung and invented figures', () => {
    const r = authorityLadderAudit({
      lineTwo: 'My client made 900000 last month',
      proofType: 'demonstrated',
      available: { borrowed: true },
      buyerDetail: 'no results supplied',
    });
    assert.ok(codes(r).includes('authority_proof_not_supplied'));
    assert.ok(codes(r).includes('saved_ig_invented_figure'));
    assert.deepEqual(r.inventedFigures, [900000]);
  });
  it('no proof + invalid type + screened + getter bomb', () => {
    assert.ok(codes(authorityLadderAudit({}))
      .includes('authority_no_proof'));
    const inv = authorityLadderAudit({ proofType: SCREENED as never });
    assert.equal(inv.proofType, 'none');
    assertWithheld(inv);
    const scr = authorityLadderAudit({ lineTwo: SCREENED });
    assertWithheld(scr);
    assert.ok(codes(authorityLadderAudit(
      getterBomb('lineTwo') as never))
      .includes('authority_unmeasured'));
  });
});

describe('4 own-winners pattern plan', () => {
  it('buyer reels only, views-desc, n labelled, licence verbatim', () => {
    const r = ownWinnersPatternPlan({ topN: 2, reels: [
      { views: 1000, owner: 'buyer', licenceNote: 'buyer-owned footage' },
      { views: 900000, owner: 'other' },
      { views: 5000, owner: 'buyer' },
      { views: 3000, owner: 'buyer' },
    ] });
    assert.deepEqual(r.selected.map((x) => x.views), [5000, 3000]);
    assert.equal(r.sampleLabel, 'n=2 buyer reels');
    assert.equal(r.extractionStatus, 'planned_not_run');
    assert.ok(r.patternCardFields.includes('hookPattern'));
    assert.ok(codes(r).includes('own_winners_others_excluded'));
    assert.ok(codes(r).includes('own_winners_thin_sample'));
    assertAdvisory(r);
  });
  it('licence carried verbatim, never cleared; screened withheld', () => {
    const ok = ownWinnersPatternPlan({ reels: [
      { views: 10, owner: 'buyer', licenceNote: 'CC-BY, buyer supplied' },
      { views: 9, owner: 'buyer' }, { views: 8, owner: 'buyer' },
    ] });
    assert.equal(ok.selected[0].licenceNote, 'CC-BY, buyer supplied');
    assert.equal(ok.selected[0].licenceCleared, false);
    const scr = ownWinnersPatternPlan({ reels: [
      { views: 10, owner: 'buyer', licenceNote: SCREENED },
    ] });
    assert.equal(scr.selected[0].licenceNote, '');
    assert.equal(scr.selected[0].licenceCleared, false);
    assertWithheld(scr);
  });
  it('none/corrupt fail closed', () => {
    assert.ok(codes(ownWinnersPatternPlan({ reels: [
      { views: 5, owner: 'other' }] })).includes('own_winners_none'));
    assert.ok(codes(ownWinnersPatternPlan({ reels: [
      { views: Number.NaN, owner: 'buyer' }] as never }))
      .includes('own_winners_reel_unmeasured'));
    assert.ok(codes(ownWinnersPatternPlan(
      getterBomb('reels') as never))
      .includes('own_winners_unmeasured'));
  });
});

describe('5 tonal pads in key', () => {
  it('parses keys incl enharmonic + shorthand', () => {
    assert.deepEqual(savedIgParseKey('A minor'),
      { pitchClass: 9, mode: 'minor' });
    assert.deepEqual(savedIgParseKey('Db major'),
      { pitchClass: 1, mode: 'major' });
    assert.deepEqual(savedIgParseKey('F#m'),
      { pitchClass: 6, mode: 'minor' });
    assert.equal(savedIgParseKey('H major'), null);
    assert.equal(savedIgParseKey(42), null);
  });
  it('in-key pad under hook passes; relative/fifth warn; mismatch fails', () => {
    const ok = tonalPadKeyCheck({ songKey: 'C major', padKey: 'C major',
      padUnderHookPlanned: true, licenceNote: 'song licence unknown' });
    assert.equal(ok.verdict, 'in_key');
    assert.equal(ok.licenceNote, 'song licence unknown');
    assert.equal(ok.licenceCleared, false);
    assertAdvisory(ok);
    assert.equal(tonalPadKeyCheck({ songKey: 'C major',
      padKey: 'A minor', padUnderHookPlanned: true }).verdict, 'relative');
    assert.equal(tonalPadKeyCheck({ songKey: 'C major',
      padKey: 'G major', padUnderHookPlanned: true }).verdict, 'warn');
    const bad = tonalPadKeyCheck({ songKey: 'C major',
      padKey: 'F# major', padUnderHookPlanned: true });
    assert.equal(bad.verdict, 'mismatch');
    assert.ok(codes(bad).includes('tonal_pad_key_mismatch'));
  });
  it('missing pad/key fail closed; override preserved; sfx checked', () => {
    const noPad = tonalPadKeyCheck({ songKey: 'C major', padKey: 'C major' });
    assert.ok(codes(noPad).includes('tonal_pad_not_under_hook'));
    const over = tonalPadKeyCheck({ songKey: 'C major', padKey: 'C major',
      padUnderHookPlanned: true, requestedPadUnderHook: false });
    assert.equal(over.padUnderHook, false);
    assert.equal(over.userOverridePreserved, true);
    const unmeasured = tonalPadKeyCheck({ padKey: 'C major' });
    assert.equal(unmeasured.verdict, 'unmeasured');
    const sfx = tonalPadKeyCheck({ songKey: 'C major', padKey: 'C major',
      padUnderHookPlanned: true, sfxKeys: ['F# major', '??'] });
    assert.ok(codes(sfx).includes('tonal_sfx_out_of_key'));
    assert.ok(codes(sfx).includes('tonal_sfx_key_unmeasured'));
  });
  it('merges bgmScorecard issues; screened licence withheld', () => {
    const r = tonalPadKeyCheck({ songKey: 'C major', padKey: 'C major',
      padUnderHookPlanned: true, licenceNote: SCREENED,
      scorecard: { hasVoiceover: true, vocal: 'lyrics' } });
    assert.ok(codes(r).includes('bgm_vocal_under_vo'));
    assert.equal(r.licenceNote, '');
    assertWithheld(r);
    assert.ok(codes(tonalPadKeyCheck(getterBomb('songKey') as never))
      .includes('tonal_pad_unmeasured'));
  });
});

describe('extra story diamond', () => {
  it('counts transfers; sales goal hard-flags proof/curiosity', () => {
    const full = storyDiamondAudit({ goal: 'sales',
      transfers: { value: true, emotion: 'beat 2 tears',
        curiosity: true, proof: 'beat 5 result card' } });
    assert.equal(full.presentCount, 4);
    assert.equal(full.issues.length, 0);
    assertAdvisory(full);
    const thin = storyDiamondAudit({ goal: 'get clients',
      transfers: { value: true, emotion: true } });
    assert.deepEqual(thin.missing, ['curiosity', 'proof']);
    assert.ok(thin.issues.every((i) => i.severity === 'fail'));
    const soft = storyDiamondAudit({ goal: 'entertain',
      transfers: { value: true } });
    assert.ok(soft.issues.every((i) => i.severity === 'warn'));
  });
  it('screened citation withheld and not counted', () => {
    const r = storyDiamondAudit({ transfers: { proof: SCREENED } });
    assert.equal(r.present.proof, false);
    assertWithheld(r);
    assert.ok(codes(storyDiamondAudit(getterBomb('transfers') as never))
      .includes('story_diamond_unmeasured'));
  });
});

describe('extra three-move attention arc', () => {
  it('start high + spike + stack passes', () => {
    const r = threeMoveAttentionArcCheck({ durationSec: 25, beats: [
      { attention: 0.8 }, { attention: 0.95 }, { attention: 0.7 },
      { attention: 0.65 }, { attention: 0.6 },
    ] });
    assert.deepEqual(r.moves,
      { startHigh: true, spike: true, stack: true });
    assertAdvisory(r);
  });
  it('slow ramp / no spike / no stack flagged, sub-30 stricter', () => {
    const r = threeMoveAttentionArcCheck({ durationSec: 20, beats: [
      { attention: 0.72 }, { attention: 0.74 }, { attention: 0.5 },
    ] });
    assert.ok(codes(r).includes('attention_arc_slow_ramp'));
    assert.ok(codes(r).includes('attention_arc_no_spike'));
    assert.ok(codes(r).includes('attention_arc_no_stack'));
    const bad = threeMoveAttentionArcCheck({ beats: [
      { attention: Number.NaN }, { attention: 0.9 },
      { attention: 0.9 }] });
    assert.ok(codes(bad).includes('attention_arc_unmeasured'));
  });
});

describe('extra word-trigger effects', () => {
  it('maps, sorts, rations by duration', () => {
    const r = wordTriggerEffectMap({ durationSec: 30, triggers: [
      { word: 'money', atSec: 12, effect: 'card pop' },
      { word: 'stop', atSec: 1, effect: 'zoom punch' },
    ] });
    assert.equal(r.effectCap, 3);
    assert.deepEqual(r.mapped.map((m) => m.word), ['stop', 'money']);
    assertAdvisory(r);
  });
  it('over-ration, crowded, duplicate flagged; cap override kept', () => {
    const r = wordTriggerEffectMap({ durationSec: 20, triggers: [
      { word: 'a', atSec: 1, effect: 'pop' },
      { word: 'b', atSec: 1.5, effect: 'pop' },
      { word: 'a', atSec: 5, effect: 'pop' },
      { word: 'c', atSec: 9, effect: 'flash' },
    ] });
    assert.ok(codes(r).includes('word_trigger_crowded'));
    assert.ok(codes(r).includes('word_trigger_duplicate'));
    assert.ok(codes(r).includes('word_trigger_over_ration'));
    const over = wordTriggerEffectMap({ durationSec: 20, maxEffects: 9,
      triggers: [{ word: 'a', atSec: 1, effect: 'pop' }] });
    assert.equal(over.effectCap, 9);
    assert.ok(codes(over)
      .includes('word_trigger_cap_override_preserved'));
  });
  it('screened word withheld; corrupt unmeasured', () => {
    const r = wordTriggerEffectMap({ durationSec: 20, triggers: [
      { word: SCREENED, atSec: 1, effect: 'pop' }] });
    assert.equal(r.mapped.length, 0);
    assertWithheld(r);
    assert.ok(codes(wordTriggerEffectMap(
      { durationSec: 0, triggers: [] }))
      .includes('word_trigger_unmeasured'));
  });
});

describe('extra humanizer phrase pass', () => {
  it('flags stock phrases with positions, never auto-replaces', () => {
    const r = humanizerPhrasePass({
      text: "In today's fast-paced world, delve deep and unlock the power.",
    });
    assert.ok(r.findings.length >= 3);
    assert.equal(r.autoReplaced, false);
    assert.ok(codes(r).includes('humanizer_stock_phrases'));
    assertAdvisory(r);
    const clean = humanizerPhrasePass({
      text: 'Save first. Spend what is left. That is the whole plan.',
    });
    assert.equal(clean.findings.length, 0);
    assert.equal(clean.issues.length, 0);
  });
  it('screened text withheld unscanned; corrupt unmeasured', () => {
    const r = humanizerPhrasePass({ text: `${SCREENED} delve` });
    assert.equal(r.findings.length, 0);
    assert.ok(codes(r).includes('humanizer_text_withheld'));
    assertWithheld(r);
    assert.ok(codes(humanizerPhrasePass({ text: 42 as never }))
      .includes('humanizer_unmeasured'));
    assert.ok(codes(humanizerPhrasePass(getterBomb('text') as never))
      .includes('humanizer_unmeasured'));
  });
});

describe('extra outlier-ratio mining', () => {
  it('ranks by ratio with baseline disclosed, small account wins', () => {
    const r = outlierRatioMiningPlan({ reels: [
      { views: 1000000, accountMedianViews: 500000 },
      { views: 50000, accountMedianViews: 5000 },
    ] });
    assert.equal(r.ranked[0].views, 50000);
    assert.equal(r.ranked[0].ratio, 10);
    assert.equal(r.ranked[0].outlier, true);
    assert.match(r.baselineDisclosure, /account median baseline/);
    assertAdvisory(r);
  });
  it('missing baseline fails closed; shared baseline works', () => {
    const missing = outlierRatioMiningPlan({ reels: [{ views: 100 }] });
    assert.equal(missing.ranked.length, 0);
    assert.ok(codes(missing).includes('outlier_baseline_missing'));
    const shared = outlierRatioMiningPlan({
      baselineMedianViews: 1000, reels: [{ views: 4000 }] });
    assert.equal(shared.ranked[0].ratio, 4);
    const scr = outlierRatioMiningPlan({ reels: [
      { views: 4000, accountMedianViews: 1000,
        accountHandle: SCREENED }] });
    assertWithheld(scr);
    assert.ok(codes(outlierRatioMiningPlan(
      getterBomb('reels') as never))
      .includes('outlier_ratio_unmeasured'));
  });
});

describe('auto-select + prompt block', () => {
  it('selects by niche/goal', () => {
    const coach = selectSavedInstagramPromptRules({
      niche: 'business coach', goal: 'get clients' });
    assert.deepEqual(coach.techniques,
      ['desire_hook', 'authority_ladder', 'story_diamond']);
    const film = selectSavedInstagramPromptRules({
      niche: 'cinematic travel', goal: 'emotional story' });
    assert.ok(film.techniques.includes('emotion_first_shots'));
    assert.ok(film.techniques.includes('tonal_pads_in_key'));
    const growth = selectSavedInstagramPromptRules({
      goal: 'growth analytics, find viral references' });
    assert.ok(growth.techniques.includes('own_winners_pattern'));
    assert.ok(growth.techniques.includes('outlier_ratio_mining'));
    const fallback = selectSavedInstagramPromptRules({ niche: 'pets' });
    assert.deepEqual(fallback.techniques,
      ['desire_hook', 'humanizer_phrase_pass']);
    assertAdvisory(coach);
  });
  it('user override preserved in order; invalid withheld', () => {
    const r = selectSavedInstagramPromptRules({
      niche: 'business coach',
      userOverrideTechniques: ['tonal_pads_in_key', 'desire_hook'],
    });
    assert.equal(r.source, 'user_override');
    assert.deepEqual(r.techniques, ['tonal_pads_in_key', 'desire_hook']);
    const bad = selectSavedInstagramPromptRules({
      userOverrideTechniques: [SCREENED as never] });
    assert.equal(bad.source, 'auto');
    assertWithheld(bad);
  });
  it('prompt block carries rules, buyer detail, n=1, no-publish', () => {
    const block = savedInstagramPromptBlock({
      niche: 'coach', buyerDetail: 'client filled workshop in 30 days',
    });
    assert.match(block, /n=1 per technique/);
    assert.match(block, /only figures\/proof allowed/);
    assert.match(block, /nothing auto-publishes/);
    assert.match(block, /no licence is cleared/);
    const noDetail = savedInstagramPromptBlock({ niche: 'coach' });
    assert.match(noDetail, /never invent amounts/);
    const scr = savedInstagramPromptBlock({ buyerDetail: SCREENED });
    assertWithheld(scr);
  });
});

describe('registry + knowledge book', () => {
  it('10 techniques, n=1 each, handles present', () => {
    assert.equal(SAVED_INSTAGRAM_TECHNIQUES.length, 10);
    for (const t of SAVED_INSTAGRAM_TECHNIQUES) {
      assert.equal(t.evidence, 'n=1');
      assert.match(t.sourceHandle, /^@/);
    }
  });
  it('10 KB entries, unique ids, licence never cleared, n=1', () => {
    const kb = SAVED_INSTAGRAM_KNOWLEDGE_BOOK_20261215;
    assert.equal(kb.length, 10);
    assert.equal(new Set(kb.map((e) => e.id)).size, 10);
    for (const e of kb) {
      assert.match(e.sourceLabel, /n=1/);
      assert.match(e.licence, /licence unknown/);
      assert.ok(!/cleared/i.test(e.licence));
      assert.match(e.sourceUrl ?? '', /^https:\/\/www\.instagram\.com\//);
      assert.match(e.sourceHandle, /^@/);
    }
    const handles = kb.map((e) => e.sourceHandle);
    for (const h of ['@kallawaymarketing', '@edits.by_arshad',
      '@aansh.ai', '@multiply.sound', '@nicscaleai',
      '@buildwithai.club']) {
      assert.ok(handles.includes(h), h);
    }
  });
});
