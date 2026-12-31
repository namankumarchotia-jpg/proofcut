import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

// CI runners may lack ffmpeg/ffprobe; tests that shell out to them
// skip there instead of failing. With ffmpeg present nothing skips.
const hasFfmpeg = (() => {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    execFileSync('ffprobe', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();
const ffmpegSkip = !hasFfmpeg && 'ffmpeg/ffprobe not available';

import { describe, it } from 'node:test';
import { rankYouTubeCandidates } from './videoSourcing';
import { buildCaptionBandFilter, buildMasterAudioChain, loudnessWithinExportBand } from './serverRender';
import { sourceRealVisualsForScenes } from './stockMedia';
import { importVoiceTake } from './voiceTakeImport';
import { measureLoudnessWithFfmpeg } from './loudnessMeasure';
import type { AssetProvenance, CreatorWorkspace, ReelScene } from '../src/types/studio';

describe('batch 7 premise ranking + band filter', () => {
  it('ranks premise overlap and rejects unrelated', () => {
    const cands = [
      { videoId:'a', title:'Cooking pasta at home', channelTitle:'Food', url:'https://youtube.com/watch?v=a' },
      { videoId:'b', title:'Savings account inflation bank profit explained', channelTitle:'Money', url:'https://youtube.com/watch?v=b' },
    ];
    const ranked = rankYouTubeCandidates(cands, 'savings account bank profit inflation');
    assert.equal(ranked[0].candidate.videoId, 'b');
    assert.equal(rankYouTubeCandidates(cands, 'quantum telescope orbit').length, 0);
  });
  it('band filter enabled only in windows, null when empty', () => {
    assert.equal(buildCaptionBandFilter({ inputLabel:'[v]', backing:{xFrac:0,yFrac:.8,wFrac:1,hFrac:.1}, alpha:'0.58', windows:[] }), null);
    const f = buildCaptionBandFilter({ inputLabel:'[v]', backing:{xFrac:0,yFrac:.8,wFrac:1,hFrac:.1}, alpha:'0.58', windows:[{startSec:.5,endSec:1.5,sceneNumber:1,text:'x'}] });
    assert.match(f!, /enable='between\(t,0\.500,1\.500\)'/);
  });
});

describe('batch 7 visual lane sourcing', () => {
  it('creator on-camera clip assigned deterministically with distinct segments, no stock search', { skip: ffmpegSkip }, async () => {
    const wsId = 'test-batch7-creator';
    const mediaDir = path.resolve(process.cwd(), 'data', 'creators', wsId, 'media');
    fs.mkdirSync(mediaDir, { recursive: true });
    execFileSync('ffmpeg', ['-y','-v','error','-f','lavfi','-i','color=c=red:s=64x64:d=12:r=10','-c:v','libx264','-pix_fmt','yuv420p', path.join(mediaDir,'me.mp4')], { timeout: 30_000 });
    const realFetch = globalThis.fetch;
    let fetches = 0;
    globalThis.fetch = (async () => { fetches++; return new Response(JSON.stringify({hits:[],results:[]}), {status:200}); }) as typeof fetch;
    try {
      const asset = { id:'creator-1', title:'Me on camera', kind:'stock_fallback', origin:'creator_original', source:'Creator Upload', creatorCredit:'@x', licence:'Creator-Owned Original', commercialAllowed:true, addedAt:new Date().toISOString(), mediaUrl:`/api/creators/${wsId}/media/me.mp4`, mimeType:'video/mp4', mediaKind:'video', durationSec:12, detectedCutsSec:[0,4,8], visualRole:'on_camera', tags:['creator-original','on_camera'] } as AssetProvenance;
      const workspace = { id: wsId, materials:[asset] } as unknown as CreatorWorkspace;
      const scenes = [1,2,3].map((n)=>({ sceneNumber:n, durationSec:2.4, visualSourceType:'licensed_stock', visualDescription:'desk', onScreenCaption:'rent rises', voiceoverLine:'rent rises', soundCue:'', safeZoneNote:'', concreteNouns:['desk'] })) as ReelScene[];
      const out = await sourceRealVisualsForScenes({ workspace, scenes, reelTitle:'Money', visualPolicy:{lane:'human'} });
      assert.deepEqual(out.scenes.map((s)=>s.fallbackRung), ['creator','creator','creator']);
      assert.deepEqual(out.scenes.map((s)=>s.sourceStartSec), [0,4,8]);
      assert.equal(fetches, 0);
      assert.ok(out.visualFallbackNotes.some((n)=>/Visual shares: creator 3\/3/.test(n)));
    } finally {
      globalThis.fetch = realFetch;
      fs.rmSync(path.resolve(process.cwd(), 'data', 'creators', wsId), { recursive:true, force:true });
    }
  });

  it('premise clip opens scene 1 and stock is capped', { skip: ffmpegSkip }, async () => {
    const wsId = 'test-batch7-premise';
    const mediaDir = path.resolve(process.cwd(), 'data', 'creators', wsId, 'media');
    fs.mkdirSync(mediaDir, { recursive: true });
    execFileSync('ffmpeg', ['-y','-v','error','-f','lavfi','-i','color=c=blue:s=64x64:d=3:r=10','-c:v','libx264','-pix_fmt','yuv420p', path.join(mediaDir,'premise.mp4')], { timeout: 30_000 });
    const jpeg = Buffer.concat([Buffer.from([0xff,0xd8,0xff,0xe0]), Buffer.alloc(1024,7), Buffer.from([0xff,0xd9])]); // batch89 EOI
    const realFetch = globalThis.fetch;
    const saved = process.env.PIXABAY_API_KEY; delete process.env.PIXABAY_API_KEY;
    let ovCount = 0;
    globalThis.fetch = (async (input: unknown) => {
      const url = new URL(String(input));
      if (url.hostname === 'api.openverse.org') return new Response(JSON.stringify({ results:[{ id:`cash${++ovCount}`, title:'Cash money banknotes', creator:'T', license:'by', license_version:'4.0', foreign_landing_url:`https://example.com/cash${ovCount}`, url:`https://images.example.com/cash${ovCount}.jpg`, tags:[{name:'cash'},{name:'money'}] }] }), {status:200});
      return new Response(jpeg, { status:200, headers:{'content-type':'image/jpeg'} });
    }) as typeof fetch;
    try {
      const premiseAsset = { id:'premise-1', title:'Savings bank clip', kind:'stock_fallback', origin:'third_party_reference', source:'YouTube Video (https://www.youtube.com/watch?v=x)', creatorCredit:'Chan', licence:'licence unknown', commercialAllowed:false, addedAt:new Date().toISOString(), mediaUrl:`/api/creators/${wsId}/media/premise.mp4`, mimeType:'video/mp4', mediaKind:'video', tags:['youtube_video','premise_clip'] } as AssetProvenance;
      const workspace = { id: wsId, materials:[] } as unknown as CreatorWorkspace;
      const scenes = [1,2,3,4,5].map((n)=>({ sceneNumber:n, durationSec:2.4, visualSourceType:'licensed_stock', visualDescription:'cash money desk', onScreenCaption:'cash loses value', voiceoverLine:'cash loses value', soundCue:'', safeZoneNote:'', concreteNouns:['cash','money'] })) as ReelScene[];
      const out = await sourceRealVisualsForScenes({ workspace, scenes, reelTitle:'Savings', videoSourcing:true, premiseHook:{query:'savings bank', hookText:'5 savings verdicts'}, fetchImpl: globalThis.fetch, premiseRung: async () => ({ asset: premiseAsset, note:'Scene 1: premise clip sourced; licence unknown.', premiseMatch:'premise', matchedTerms:['savings','bank'] }) });
      assert.equal(out.scenes[0].fallbackRung, 'premise_youtube');
      const stock = out.scenes.filter((s)=>s.visualSourceType==='licensed_stock').length;
      assert.ok(stock <= 2, `stock ${stock} exceeds cap 2: ${out.scenes.map((s)=>s.visualSourceType).join(',')}`);
      assert.ok(out.visualFallbackNotes.some((n)=>/stock demoted/.test(n)));
    } finally {
      globalThis.fetch = realFetch;
      if (saved != null) process.env.PIXABAY_API_KEY = saved;
      fs.rmSync(path.resolve(process.cwd(), 'data', 'creators', wsId), { recursive:true, force:true });
    }
  });
});

describe('batch 7 take overflow + quiet LUFS', () => {
  it('overflow extends scene slot, speech not cut', { skip: ffmpegSkip }, () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-b7-'));
    try {
      const wav = path.join(tmp, 'take.wav');
      execFileSync('ffmpeg', ['-y','-v','error','-f','lavfi','-i','sine=frequency=220:duration=3','-f','lavfi','-i','anullsrc=r=24000:cl=mono','-f','lavfi','-i','sine=frequency=330:duration=1','-filter_complex','[0:a]aresample=24000,volume=0.5[a0];[1:a]atrim=0:0.6[a1];[2:a]aresample=24000,volume=0.5[a2];[a0][a1][a2]concat=n=3:v=0:a=1[out]','-map','[out]','-ac','1','-ar','24000',wav], { timeout: 30_000 });
      const result = importVoiceTake(wav, [{sceneNumber:1,durationSec:1,voiceoverLine:'one'},{sceneNumber:2,durationSec:1,voiceoverLine:'two'}]);
      assert.equal(result.ok, true, result.ok ? '' : result.reason);
      if (result.ok) {
        assert.equal(result.report.scenes[0].trimmedSec, 0);
        assert.ok((result.report.scenes[0].extendedSec ?? 0) > 0.5, JSON.stringify(result.report.scenes[0]));
        assert.ok(result.report.alignedDurationSec > 2.2, `aligned ${result.report.alignedDurationSec}`);
      }
    } finally { fs.rmSync(tmp, {recursive:true, force:true}); }
  });

  it('quiet take two-pass chain lands -14..-16 LUFS, TP <= -1', { skip: ffmpegSkip }, () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-b7-lufs-'));
    try {
      const quiet = path.join(tmp, 'quiet.wav');
      execFileSync('ffmpeg', ['-y','-v','error','-f','lavfi','-i','sine=frequency=220:duration=8','-af','volume=-28dB','-ac','1','-ar','48000',quiet], { timeout: 30_000 });
      const premix = measureLoudnessWithFfmpeg(quiet, 'quiet premix');
      assert.ok(premix.measurement, premix.note);
      const out = path.join(tmp, 'mastered.m4a');
      execFileSync('ffmpeg', ['-y','-v','error','-i',quiet,'-af',buildMasterAudioChain(premix.measurement),'-c:a','aac','-b:a','160k','-ar','48000',out], { timeout: 30_000 });
      const loud = measureLoudnessWithFfmpeg(out, 'mastered quiet');
      assert.ok(loud.measurement, loud.note);
      console.log(`batch7 quiet fixture: premix ${premix.measurement!.integratedLufs} -> ${loud.measurement!.integratedLufs} LUFS / ${loud.measurement!.truePeakDb} dBTP`);
      assert.ok(loud.measurement!.integratedLufs >= -16.5 && loud.measurement!.integratedLufs <= -13.5, `${loud.measurement!.integratedLufs}`);
      assert.ok(loud.measurement!.truePeakDb <= -1, `${loud.measurement!.truePeakDb}`);
      assert.equal(loudnessWithinExportBand(-16.7), false);
      assert.equal(loudnessWithinExportBand(-15), true);
    } finally { fs.rmSync(tmp, {recursive:true, force:true}); }
  });
});
