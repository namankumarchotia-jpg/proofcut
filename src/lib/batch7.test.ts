import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isNounLabelCaption } from './captionLint';
import { registerCreatorVisualMaterial, visualShareSummary } from './creatorVisualLane';
import { assessGuidedTakeAlignment, buildGuidedRecordingPlan, guidedSegmentAtElapsed } from './guidedRecording';
import { auditRapidListTempo } from './rapidListFormat';
import { assignEditingCraftToScenes } from './editingEffects';
import { captionBandWindows } from './assBuilder';
import type { AssetProvenance, ReelRun, ReelScene, ReframedClipRecord } from '../types/studio';

describe('batch 7 noun labels', () => {
  it('noun labels fail, verdict/sharp labels pass', () => {
    for (const bad of ['passbook · table', 'idle cash', 'savings account safety', 'ice · water']) assert.equal(isNounLabelCaption(bad), true, bad);
    for (const good of ['rent ate the raise', '₹4,000 gone monthly', 'banks profit, you wait', 'follow for the fix']) assert.equal(isNounLabelCaption(good), false, good);
  });
});

describe('batch 7 creator visual lane', () => {
  it('upload registers creator material once with declared role', () => {
    const materials: AssetProvenance[] = [];
    const clip = { id:'c1', sourceFilename:'me.mp4', outputFilename:'me-916.mp4', mediaUrl:'/api/creators/x/media/me.mp4', mimeType:'video/mp4', sourceWidth:1920, sourceHeight:1080, outputWidth:1080, outputHeight:1920, subjectXNorm:.5, subjectYNorm:.5, trackingMode:'manual_focal_point_ffmpeg', trackingHonestNote:'', durationSec:12, detectedCutsSec:[0,4,8], createdAt:new Date().toISOString() } as ReframedClipRecord;
    const a = registerCreatorVisualMaterial({ materials, clip, handle:'@x', role:'on_camera', creatorOwnedAttested:true });
    const b = registerCreatorVisualMaterial({ materials, clip, handle:'@x', role:'screen_proof', creatorOwnedAttested:true });
    assert.equal(materials.length, 1);
    assert.ok(a && b); assert.equal(a.id, b.id);
    assert.equal(b.visualRole, 'screen_proof');
    assert.equal(b.origin, 'creator_original');
  });
  it('visual shares measured', () => {
    const scenes = [
      { visualSourceType:'creator_original', fallbackRung:'creator' },
      { visualSourceType:'licensed_stock', fallbackRung:'candidate' },
      { visualSourceType:'text_card', fallbackRung:'text_card' },
      { visualSourceType:'third_party_reference', fallbackRung:'premise_youtube' },
    ] as ReelScene[];
    const s = visualShareSummary(scenes);
    assert.equal(s.stockShare, 0.25);
    assert.equal(s.sceneOneSource, 'creator visual');
    assert.match(s.note, /creator 1\/4/);
  });
});

describe('batch 7 guided recording', () => {
  it('plan cues lines with pauses and drift assessment', () => {
    const plan = buildGuidedRecordingPlan({ lines:['one two three four','five six seven eight'], durationsSec:[2.4,2.4] });
    assert.equal(plan.segments[1].cueStartSec, 2.9);
    assert.equal(guidedSegmentAtElapsed(plan, 3), 1);
    assert.equal(assessGuidedTakeAlignment([{driftSec:.2},{driftSec:-.4}]).withinTarget, true);
    assert.equal(assessGuidedTakeAlignment([{driftSec:.6}]).withinTarget, false);
  });
});

describe('batch 7 interrupts + caption band windows', () => {
  it('verdict scenes get midpoint punches; tempo gap halves', () => {
    const scenes = [1,2,3].map((n)=>({ sceneNumber:n, durationSec:2.4, visualSourceType:'licensed_stock', visualDescription:'x', onScreenCaption:'rent rises fast', voiceoverLine:'rent rises', soundCue:'', safeZoneNote:'' })) as ReelScene[];
    const out = assignEditingCraftToScenes({ scenes, karaokeStyle:'quiet_11pm', midPointInterrupts:true });
    assert.deepEqual(out.map((s)=>s.punchInAtSec), [1.2,1.2,1.2]);
    const audit = auditRapidListTempo({ durationsSec:[2.4,2.4], punchInAtSec:[1.2,1.2] });
    assert.equal(audit.maxGapSec, 1.2);
  });
  it('band windows only where caption text exists', () => {
    const run = { rapidList:{}, karaokeStyle:'quiet_11pm', scenes:[
      { sceneNumber:1, durationSec:2, voiceoverLine:'rent rises', onScreenCaption:'rent rises', captionOffsetSec:.5, captionDurationSec:1 },
      { sceneNumber:2, durationSec:2, voiceoverLine:'', onScreenCaption:'x' },
      { sceneNumber:3, durationSec:2, voiceoverLine:'banks profit', onScreenCaption:'banks profit' },
    ] } as unknown as ReelRun;
    const w = captionBandWindows({ run });
    assert.deepEqual(w.map((x)=>[x.startSec,x.endSec]), [[0.5,1.5],[4,6]]);
  });
});
