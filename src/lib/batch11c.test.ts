import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  buildCreatorShotList,
  creatorPlaceholderForScene,
  creatorShotKindForScene,
  formatCreatorShotListText,
  CREATOR_SHOT_LIST_BUDGET_SEC,
} from './creatorShotList';
import { planCreatorLaneAssignments } from './creatorVisualLane';
import type { AssetProvenance } from '../types/studio';

// Batch 11 lane C: creator-material intake shot list. B10 finance
// script shape (verdict_5, 5 scenes, enriched test detail) as fixture;
// lines below are a test fixture in that shape, not a live script.
const BUYER_DETAIL =
  'I kept 40,000 rupees idle in my savings account for two years, earned 1,600 rupees interest, and my rent hike ate my entire yearly raise.';
const SCENES = [
  { sceneNumber: 1, durationSec: 2.4, voiceoverLine: 'Your savings are quietly losing.', onScreenCaption: '5 reasons 40,000 rupees idle', concreteNouns: ['savings account'] },
  { sceneNumber: 2, durationSec: 2.4, voiceoverLine: '40,000 sat idle for two years.', onScreenCaption: '40,000 idle', concreteNouns: ['bank balance'] },
  { sceneNumber: 3, durationSec: 2.4, voiceoverLine: 'It earned only 1,600 in interest.', onScreenCaption: '1,600 interest', concreteNouns: ['interest'] },
  { sceneNumber: 4, durationSec: 2.4, voiceoverLine: 'Meanwhile rent ate the whole raise.', onScreenCaption: 'rent ate the raise', concreteNouns: ['rent bill'] },
  { sceneNumber: 5, durationSec: 2.4, voiceoverLine: 'Stop calling idle cash safe.', onScreenCaption: 'idle cash is not safe', concreteNouns: ['cash'] },
];

function creatorAsset(id: string, role: string, extra: Partial<AssetProvenance> = {}): AssetProvenance {
  return {
    id, title: `Creator ${id}`, kind: 'stock_fallback', origin: 'creator_original',
    source: 'Creator Upload', creatorCredit: '@x', licence: 'Creator-Owned Original',
    commercialAllowed: true, addedAt: new Date().toISOString(),
    mediaUrl: `/api/creators/ws/media/${id}.mp4`, mimeType: 'video/mp4',
    mediaKind: 'video', durationSec: 12, detectedCutsSec: [0, 4, 8],
    visualRole: role, tags: ['creator-original', role], ...extra,
  } as AssetProvenance;
}

describe('batch11c creator shot list (B10 finance shape)', () => {
  it('builds a ~10s phone shot list: on-camera hook/verdict + screen-proof figures', () => {
    const list = buildCreatorShotList({ scenes: SCENES, buyerDetail: BUYER_DETAIL });
    assert.equal(list.budgetSec, CREATOR_SHOT_LIST_BUDGET_SEC);
    assert.ok(list.totalRecordSec <= 10, `total ${list.totalRecordSec}`);
    assert.equal(list.totalRecordSec, 10);
    assert.deepEqual(list.takes.map((t) => t.kind), ['on_camera', 'screen_proof']);
    assert.deepEqual(list.takes[0].sceneNumbers, [1, 5]);
    assert.deepEqual(list.takes[1].sceneNumbers, [2, 3, 4]);
    assert.equal(list.takes[0].recordSec, 5);
    assert.equal(list.takes[1].recordSec, 5);
    // Exact script lines to say; buyer figures verbatim, never invented.
    assert.match(list.takes[0].sayOrShow.join(' '), /Your savings are quietly losing/);
    assert.match(list.takes[0].sayOrShow.join(' '), /Stop calling idle cash safe/);
    assert.match(list.takes[1].filmWhat, /40,000/);
    assert.match(list.takes[1].filmWhat, /1,600/);
    assert.match(list.takes[1].filmWhat, /from your note/);
    // Plain phone instructions: framing + steps + privacy on screen take.
    for (const take of list.takes) {
      assert.match(take.framing, /portrait/i);
      assert.ok(take.phoneSteps.length >= 3);
      assert.equal(take.uploadRole, take.kind);
    }
    assert.match(list.takes[1].privacyNote!, /account number/);
    assert.match(list.takes[1].privacyNote!, /Never type, edit, or invent a number/);
    assert.match(list.uploadInstruction, /Upload-to-Reel/);
  });

  it('every uncovered scene is a needs-buyer-input placeholder with exact on-frame instruction', () => {
    const list = buildCreatorShotList({ scenes: SCENES, buyerDetail: BUYER_DETAIL });
    assert.equal(list.placeholderScenes.length, 5);
    for (const p of list.placeholderScenes) {
      assert.equal(p.label, 'needs-buyer-input');
      assert.match(p.onFrameText, /^NEEDS YOUR CLIP — scene \d:/);
      assert.match(p.onFrameText, /No footage was invented/);
      assert.match(p.instruction, /disclosed stock\/text-card fallback/);
    }
    const scene2 = creatorPlaceholderForScene(list, 1)!;
    assert.equal(scene2.kind, 'screen_proof');
    assert.match(scene2.onFrameText, /40,000/);
    assert.match(scene2.instruction, /40,000 sat idle/);
    assert.equal(creatorPlaceholderForScene(list, 99), null);
    assert.equal(creatorPlaceholderForScene(null, 0), null);
  });

  it('no buyer detail: screen take names no figure and forbids creating one', () => {
    const list = buildCreatorShotList({ scenes: SCENES });
    const screen = list.takes.find((t) => t.kind === 'screen_proof')!;
    assert.doesNotMatch(screen.filmWhat, /40,000|1,600/);
    assert.match(screen.filmWhat, /none is named here/);
    assert.match(screen.privacyNote!, /invent a number/);
    // The quoted script line may contain the script's own figure; the
    // instruction itself (before "Line:") must name no figure.
    for (const p of list.placeholderScenes) {
      assert.doesNotMatch(p.onFrameText.split(' Line:')[0], /40,000|1,600/);
    }
  });

  it('covered scenes are not asked again; stock_ok and fully covered ask nothing', () => {
    const partial = buildCreatorShotList({ scenes: SCENES, coveredSceneIndexes: [0, 1], buyerDetail: BUYER_DETAIL });
    assert.deepEqual(partial.coveredSceneNumbers, [1, 2]);
    assert.deepEqual(partial.placeholderScenes.map((p) => p.sceneNumber), [3, 4, 5]);
    assert.ok(partial.totalRecordSec <= 10);
    const stockOk = buildCreatorShotList({ scenes: SCENES, lane: 'stock_ok' });
    assert.equal(stockOk.takes.length, 0);
    assert.match(stockOk.note, /Stock lane chosen/);
    const covered = buildCreatorShotList({ scenes: SCENES, coveredSceneIndexes: [0, 1, 2, 3, 4] });
    assert.equal(covered.takes.length, 0);
    assert.equal(covered.placeholderScenes.length, 0);
  });

  it('kind rules: hook on-camera, figures screen, stance on-camera, else own b-roll; lanes override', () => {
    assert.equal(creatorShotKindForScene({ scene: SCENES[1], sceneIndex: 1, isFirstUncovered: true }), 'on_camera');
    assert.equal(creatorShotKindForScene({ scene: SCENES[1], sceneIndex: 1, isFirstUncovered: false }), 'screen_proof');
    assert.equal(creatorShotKindForScene({ scene: { voiceoverLine: 'That advice is a myth.' }, sceneIndex: 2, isFirstUncovered: false }), 'on_camera');
    assert.equal(creatorShotKindForScene({ scene: { voiceoverLine: 'Rain on the workshop roof.', concreteNouns: ['workshop roof'] }, sceneIndex: 2, isFirstUncovered: false }), 'b_roll');
    const human = buildCreatorShotList({ scenes: SCENES, lane: 'human', buyerDetail: BUYER_DETAIL });
    assert.deepEqual(human.takes.map((t) => t.kind), ['on_camera']);
    assert.ok(human.totalRecordSec <= 10);
    const screen = buildCreatorShotList({ scenes: SCENES, lane: 'screen', buyerDetail: BUYER_DETAIL });
    assert.ok(screen.takes.some((t) => t.kind === 'screen_proof'));
  });

  it('three kinds still fit the budget (4/4/2) and format as plain text', () => {
    const scenes = [
      { sceneNumber: 1, durationSec: 2.4, voiceoverLine: 'Watch this first.' },
      { sceneNumber: 2, durationSec: 2.4, voiceoverLine: 'The balance says it all.', concreteNouns: ['bank balance'] },
      { sceneNumber: 3, durationSec: 2.4, voiceoverLine: 'Rain on the workshop roof.', concreteNouns: ['workshop roof'] },
    ];
    const list = buildCreatorShotList({ scenes });
    assert.deepEqual(list.takes.map((t) => [t.kind, t.recordSec]), [
      ['on_camera', 4], ['screen_proof', 4], ['b_roll', 2],
    ]);
    assert.equal(list.totalRecordSec, 10);
    const text = formatCreatorShotListText(list);
    assert.match(text, /Take 1 \(on camera, about 4s, scenes 1\)/);
    assert.match(text, /Take 3 \(b roll, about 2s, scenes 3\)/);
    assert.doesNotMatch(text, /gradient|neon/i);
  });
});

describe('batch11c lane planner integration', () => {
  it('no material: placeholder note carries the shot list, scenes labelled needs-buyer-input', () => {
    const plan = planCreatorLaneAssignments({ materials: [], scenes: SCENES, lane: 'auto', buyerDetail: BUYER_DETAIL });
    assert.equal(plan.assignments.length, 0);
    assert.match(plan.placeholderNote!, /no creator material is registered/);
    assert.match(plan.placeholderNote!, /Shot list: 2 takes, about 10s/);
    assert.match(plan.placeholderNote!, /Take 2 \(screen proof, about 5s, scenes 2, 3, 4\)/);
    assert.equal(plan.shotList!.totalRecordSec, 10);
    assert.equal(plan.placeholderScenes.length, 5);
    assert.ok(plan.placeholderScenes.every((p) => p.label === 'needs-buyer-input'));
  });

  it('on-camera material fills the lane: no shot list, no placeholder', () => {
    const plan = planCreatorLaneAssignments({
      materials: [creatorAsset('a', 'on_camera')], scenes: SCENES, lane: 'auto', buyerDetail: BUYER_DETAIL,
    });
    assert.equal(plan.assignments.length, 5);
    assert.equal(plan.placeholderNote, null);
    assert.equal(plan.shotList, null);
    assert.deepEqual(plan.placeholderScenes, []);
  });

  it('b-roll only: upgrade ask, but placeholders never displace real material', () => {
    const plan = planCreatorLaneAssignments({
      materials: [creatorAsset('b', 'b_roll')], scenes: SCENES, lane: 'auto', buyerDetail: BUYER_DETAIL,
    });
    assert.equal(plan.assignments.length, 5);
    assert.match(plan.placeholderNote!, /only creator b-roll\/still/);
    assert.ok(plan.shotList!.takes.length > 0);
    assert.deepEqual(plan.placeholderScenes, []);
  });

  it('single still covers scene 1; remaining scenes get placeholders + disclosure', () => {
    const still = creatorAsset('s', 'still', { mediaKind: 'image', mimeType: 'image/png', mediaUrl: '/api/creators/ws/media/s.png' });
    const plan = planCreatorLaneAssignments({ materials: [still], scenes: SCENES, lane: 'auto', buyerDetail: BUYER_DETAIL });
    assert.equal(plan.assignments.length, 1);
    assert.match(plan.placeholderNote!, /only creator b-roll\/still/);
    assert.match(plan.placeholderNote!, /covers scenes 2, 3, 4, 5/);
    assert.deepEqual(plan.placeholderScenes.map((p) => p.sceneNumber), [2, 3, 4, 5]);
  });

  it('stock_ok unchanged: no assignments, no shot list, no placeholder', () => {
    const plan = planCreatorLaneAssignments({ materials: [], scenes: SCENES, lane: 'stock_ok' });
    assert.equal(plan.placeholderNote, null);
    assert.equal(plan.shotList, null);
    assert.deepEqual(plan.placeholderScenes, []);
  });

  it('UI panel is plain human design (no gradients/neon/pills/template chrome)', () => {
    const src = fs.readFileSync(
      path.join(process.cwd(), 'src/components/CreatorShotListPanel.tsx'), 'utf8',
    );
    const code = src.replace(/\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(code, /gradient|neon|rounded-full|shadow-|backdrop-blur/i);
    assert.match(src, /list-decimal/);
    assert.match(src, /Film this on your phone/);
  });
});
