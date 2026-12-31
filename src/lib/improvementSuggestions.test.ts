import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  buildImprovementSuggestions,
  handledSuggestionIds,
  parseSuggestionState,
  recordSuggestionDecision,
  type SuggestionRunSignal,
} from './improvementSuggestions';
import { tasteCritiqueBlock, tasteNotesForLine, tastePromptBlock } from './tasteGuidelines';

const run = (extra: Partial<SuggestionRunSignal> = {}): SuggestionRunSignal => ({
  id: 'r1', title: 'Index funds', hook: 'Your ₹500 SIP fee nobody reads',
  approvalStatus: 'approved_ready_to_post', ...extra,
});

describe('improvement suggestions engine', () => {
  test('no signals -> no suggestions (never invented)', () => {
    assert.deepEqual(buildImprovementSuggestions({ runs: [] }), []);
    assert.deepEqual(
      buildImprovementSuggestions({ runs: [run({ lastExport: { presetId: 'vertical', durationSec: 24, measuredLufs: -14.1, hasAudio: true } })], providers: [{ id: 'g', name: 'Gemini', status: 'Working' }] }),
      [],
    );
  });

  test('blocked + pending drafts surface with real reasons, needs_you first', () => {
    const s = buildImprovementSuggestions({
      runs: [
        run({ id: 'b1', title: 'Blocked one', approvalStatus: 'blocked_failed_critique', critique: { verdict: 'FAIL', failedReasons: ['Hook clarity 5/10'] } }),
        run({ id: 'p1', title: 'Waiting one', approvalStatus: 'pending_creator_approval' }),
      ],
    });
    assert.equal(s[0].source, 'blocked_draft');
    assert.match(s[0].why, /Hook clarity 5\/10/);
    assert.equal(s[0].action.runId, 'b1');
    assert.ok(s.some((x) => x.source === 'pending_draft'));
  });

  test('personal mode downgrades blocked runs and failed uploads to warnings', () => {
    const s = buildImprovementSuggestions({
      mode: 'personal',
      runs: [
        run({ id: 'b1', title: 'Finance tip', approvalStatus: 'blocked_failed_critique', critique: { verdict: 'FAIL', failedReasons: ['Hook 6/10'] } }),
      ],
      uploadDrafts: [
        { id: 'u1', title: 'Clip 1', status: 'pending_approval', lintPassed: false, blockingIssues: ['Needs check'] },
      ],
    });
    const runItem = s.find((x) => x.id === 'blocked:b1');
    const uploadItem = s.find((x) => x.id === 'upload-blocked:u1');
    assert.ok(runItem);
    assert.equal(runItem.severity, 'worth_fixing');
    assert.doesNotMatch(runItem.title.toLowerCase(), /blocked/);
    assert.doesNotMatch(runItem.why.toLowerCase(), /blocked/);
    assert.ok(uploadItem);
    assert.equal(uploadItem.severity, 'worth_fixing');
    assert.doesNotMatch(uploadItem.title.toLowerCase(), /blocked/);
  });

  test('recurring repairs/critique/lint group by normalised signal, singletons ignored', () => {
    const s = buildImprovementSuggestions({
      runs: [
        run({ id: 'a', generationRepairs: ['Trimmed scene 2 from 9.5s to 8.5s'], critique: { verdict: 'FAIL', failedReasons: ['Hook 5/10 below bar'] }, coherenceLint: { allPassed: false, failedRules: [{ rule: 'L2', reason: 'noun missing' }] } }),
        run({ id: 'b', generationRepairs: ['Trimmed scene 4 from 10s to 8.5s', 'One-off repair'], critique: { verdict: 'FAIL', failedReasons: ['Hook 6/10 below bar'] }, coherenceLint: { allPassed: false, failedRules: [{ rule: 'L2', reason: 'noun missing again' }] } }),
      ],
    });
    assert.ok(s.some((x) => x.source === 'generation_repair' && /2 times/.test(x.why)));
    assert.ok(s.some((x) => x.source === 'critique'));
    assert.ok(s.some((x) => x.source === 'failed_check' && /L2/.test(x.title)));
    assert.ok(!s.some((x) => /One-off/.test(x.why)));
  });

  test('provider down (non-optional only) and measured export QA', () => {
    const s = buildImprovementSuggestions({
      runs: [
        run({ id: 'e1', lastExport: { presetId: 'vertical', durationSec: 20, measuredLufs: -22, hasAudio: true } }),
        run({ id: 'e2', title: 'Silent', lastExport: { presetId: 'vertical', durationSec: 20, measuredLufs: null, hasAudio: false } }),
        run({ id: 'e3', title: 'Not exported' }),
      ],
      providers: [
        { id: 'gemini', name: 'Gemini', status: 'Needs key' },
        { id: 'opt', name: 'Optional thing', status: 'Unavailable', optional: true },
      ],
    });
    assert.ok(s.some((x) => x.source === 'provider' && /Gemini/.test(x.title)));
    assert.ok(!s.some((x) => /Optional thing/.test(x.title)));
    assert.ok(s.some((x) => /-22 LUFS/.test(x.why)));
    assert.ok(s.some((x) => /no audio/.test(x.title)));
    assert.ok(s.some((x) => /not exported yet/.test(x.title)));
  });

  test('taste note on pending hook is advisory; handled ids filtered; limit respected', () => {
    const runs = [run({ id: 't1', approvalStatus: 'pending_creator_approval', hook: 'Amazing secret hack for success' })];
    const s = buildImprovementSuggestions({ runs });
    const taste = s.find((x) => x.source === 'taste');
    assert.ok(taste && /Advisory only/.test(taste.why));
    assert.equal(buildImprovementSuggestions({ runs, handledIds: s.map((x) => x.id) }).length, 0);
    assert.equal(buildImprovementSuggestions({ runs, limit: 1 }).length, 1);
  });

  test('signal integrity: duplicates flagged, corrupt QA/limit disclosed, state conflicts resolved', () => {
    const pending = run({ id: 'p1', approvalStatus: 'pending_creator_approval' });
    // Batch 69 flip: duplicate run ids flag as corrupt instead of
    // silently deduping (batch68 hunt #7).
    assert.match(buildImprovementSuggestions({ runs: [pending, pending] })[0].title, /corrupt/);
    const conflict = buildImprovementSuggestions({ runs: [pending, { ...pending, title: 'Other' }] });
    assert.equal(conflict.length, 1);
    assert.match(conflict[0].title, /corrupt/);
    const repair = run({ id: 'r9', generationRepairs: ['fixed hook 3', 'fixed hook 5'] });
    assert.ok(!buildImprovementSuggestions({ runs: [repair] }).some((x) => x.source === 'generation_repair'));
    const lufs = run({ id: 'e9', lastExport: { presetId: 'vertical', durationSec: NaN, measuredLufs: NaN, hasAudio: true } });
    const qa = buildImprovementSuggestions({ runs: [lufs] });
    assert.ok(qa.some((x) => /loudness QA is unmeasured/.test(x.title)));
    assert.ok(qa.some((x) => /duration QA is unmeasured/.test(x.title)));
    assert.match(buildImprovementSuggestions({ runs: [pending], limit: NaN })[0].title, /corrupt/);
    assert.deepEqual(parseSuggestionState('{"dismissed":["x"],"accepted":["x"]}'), { dismissed: ['x'], accepted: [] });
    assert.deepEqual(parseSuggestionState(JSON.stringify({ dismissed: ['y'.repeat(301)], accepted: [] })), { dismissed: [], accepted: [] });
  });

  test('dismiss/accept state round-trips and tolerates garbage', () => {
    let state = parseSuggestionState('not json');
    assert.deepEqual(state, { dismissed: [], accepted: [] });
    state = recordSuggestionDecision(state, 'blocked:r1', 'dismissed');
    state = recordSuggestionDecision(state, 'blocked:r1', 'accepted');
    assert.deepEqual(state.dismissed, []);
    assert.deepEqual(state.accepted, ['blocked:r1']);
    assert.ok(handledSuggestionIds(parseSuggestionState(JSON.stringify(state))).has('blocked:r1'));
  });
});

describe('taste guidelines', () => {
  test('prompt + critique blocks carry specificity/rhythm/no-hype', () => {
    assert.match(tastePromptBlock(), /concrete noun/);
    assert.match(tastePromptBlock(), /No hype/);
    assert.match(tasteCritiqueBlock(), /TASTE RUBRIC/);
    assert.match(tasteCritiqueBlock(), /suggestedFix/);
  });

  test('taste notes flag hype/abstract/long, clean line gets none', () => {
    assert.equal(tasteNotesForLine('Your ₹500 SIP fee nobody reads').length, 0);
    assert.ok(tasteNotesForLine('Amazing game-changer tips').some((n) => n.kind === 'hype'));
    assert.ok(tasteNotesForLine('').length === 0);
  });
});

import { applyTimelineOp, MAX_CAPTION_CHARS, MAX_SCENE_SEC } from './timelineEditor';
import { planUploadScenes, UPLOAD_REEL_MAX_SCENES } from './uploadReel';
import type { ReelScene } from '../types/studio';

describe('restriction audit softening', () => {
  const scene = (n: number, durationSec: number): ReelScene => ({
    sceneNumber: n, durationSec, visualSourceType: 'text_card', visualDescription: 'card',
    onScreenCaption: 'caption words here', voiceoverLine: 'voice line spoken', soundCue: '', safeZoneNote: '',
  });

  test('editor allows a 30s held scene and 300-char caption; runaway still rejected', () => {
    assert.equal(applyTimelineOp([scene(1, 4)], { type: 'trim', sceneIndex: 0, durationSec: 30 }).ok, true);
    assert.equal(applyTimelineOp([scene(1, 4)], { type: 'trim', sceneIndex: 0, durationSec: MAX_SCENE_SEC + 1 }).ok, false);
    const longCaption = 'word '.repeat(60).trim(); // ~299 chars, was truncated at 160
    const r = applyTimelineOp([scene(1, 4)], { type: 'caption_text', sceneIndex: 0, text: longCaption });
    assert.equal(r.ok, true);
    assert.equal(r.scenes[0].onScreenCaption.length, longCaption.length);
    assert.ok(MAX_CAPTION_CHARS >= 400);
  });

  test('upload plan no longer merges fast-paced scenes at 12', () => {
    const plan = planUploadScenes({ isImage: false, durationSec: 30, avgShotLengthSec: 1.5 });
    assert.ok(plan.sceneCount > 12, `expected >12 scenes, got ${plan.sceneCount}`);
    assert.ok(plan.sceneCount <= UPLOAD_REEL_MAX_SCENES);
  });
});
