import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  auditChecksumManifest, auditCritiqueScores, auditPostOutcomePlausibility,
  auditSceneDurationsForScoring, auditScriptImport, auditUploadIntake,
  auditVisualMeasurements, strictTruncateHookCaption,
} from './batch27Options';
import { normalizeCritiqueOutput } from './providerOutputRepair';
import { validateUploadMedia } from './uploadReel';
import { emptyChecksumManifest, manifestComplete } from './uploadChecksum';

// Batch 27 piece D — dry fixtures only; no network/quota/publish.
// Each block pins a probed defect from docs/batch27-new-options.md.

describe('auditUploadIntake (uploadReel ext-OR-mime fail-open)', () => {
  it('batch28 source fix: owner blocks renamed exe/html; audit blocks both', () => {
    assert.equal(validateUploadMedia({ filename: 'a.mp4.exe', mimeType: 'video/mp4', sizeBytes: 1000 }).ok, false);
    assert.equal(validateUploadMedia({ filename: 'x.html', mimeType: 'video/mp4', sizeBytes: 1000 }).ok, false);
    assert.equal(auditUploadIntake({ filename: 'a.mp4.exe', mimeType: 'video/mp4', sizeBytes: 1000 }).verdict, 'block');
    assert.equal(auditUploadIntake({ filename: 'x.html', mimeType: 'video/mp4', sizeBytes: 1000 }).verdict, 'block');
  });
  it('blocks ext/mime family mismatch and corrupt sizes', () => {
    assert.equal(auditUploadIntake({ filename: 'a.mp4', mimeType: 'image/png', sizeBytes: 1000 }).verdict, 'block');
    for (const sizeBytes of [NaN, Infinity, 0, -5]) {
      const r = auditUploadIntake({ filename: 'a.mp4', mimeType: 'video/mp4', sizeBytes });
      assert.equal(r.verdict, 'block');
      assert.equal(r.chunkPlan, null);
    }
  });
  it('passes a clean upload with a chunk plan; unverified mime warns', () => {
    const ok = auditUploadIntake({ filename: 'clip.mp4', mimeType: 'video/mp4', sizeBytes: 20 * 1024 * 1024 });
    assert.equal(ok.verdict, 'pass');
    assert.equal(ok.intakeReady, true);
    assert.ok((ok.chunkPlan?.totalChunks ?? 0) >= 1);
    const unverified = auditUploadIntake({ filename: 'clip.mp4', mimeType: 'application/octet-stream', sizeBytes: 1000 });
    assert.equal(unverified.verdict, 'warn');
    assert.match(unverified.requiredVerification ?? '', /[Ss]niff/);
  });
});

describe('auditChecksumManifest (NaN manifest reads complete)', () => {
  it('batch28 source fix: NaN size manifest not complete; audit blocks it', () => {
    assert.equal(manifestComplete(emptyChecksumManifest(NaN, 8)), false);
    const r = auditChecksumManifest(emptyChecksumManifest(NaN, 8));
    assert.equal(r.verdict, 'block');
    assert.equal(r.complete, false);
  });
  it('missing/malformed chunks and missing whole-file digest are honest', () => {
    const man = emptyChecksumManifest(16, 8);
    let r = auditChecksumManifest(man);
    assert.equal(r.complete, false);
    assert.deepEqual(r.missingChunks, [0, 1]);
    man.chunkSha256 = ['zz', 'a'.repeat(64)];
    r = auditChecksumManifest(man);
    assert.equal(r.verdict, 'block');
    man.chunkSha256 = ['a'.repeat(64), 'b'.repeat(64)];
    r = auditChecksumManifest(man);
    assert.equal(r.chunksComplete, true);
    assert.equal(r.complete, false); // no whole-file digest yet
    man.wholeFileSha256 = 'c'.repeat(64);
    r = auditChecksumManifest(man);
    assert.equal(r.complete, true);
    assert.equal(r.verdict, 'pass');
  });
});

describe('auditCritiqueScores (99/-5 usable on 0-10 scale)', () => {
  const good = {
    hook2SecScore: 8, soundOffReadabilityScore: 8, voiceAuthenticityScore: 8,
    originalityVsSlopScore: 8, audioMatchScore: 8, nightComfortScore: 8,
  };
  it('batch28 source fix: normalize unusable with 99/-5; audit blocks, never clamps', () => {
    assert.equal(normalizeCritiqueOutput({ ...good, hook2SecScore: 99, soundOffReadabilityScore: -5 }).usable, false);
    const r = auditCritiqueScores({ ...good, hook2SecScore: 99, soundOffReadabilityScore: -5 });
    assert.equal(r.verdict, 'block');
    assert.equal(r.usable, false);
    assert.equal(r.componentMean, null);
    assert.equal(r.scores.hook2SecScore, undefined);
  });
  it('accepts in-range numbers and "9/10" text; percent is ambiguous', () => {
    assert.equal(auditCritiqueScores(good).usable, true);
    assert.equal(auditCritiqueScores({ ...good, hook2SecScore: '9/10' }).scores.hook2SecScore, 9);
    assert.equal(auditCritiqueScores({ ...good, hook2SecScore: '85%' }).verdict, 'block');
    assert.equal(auditCritiqueScores(null).verdict, 'block');
  });
  it('warns when overall diverges from component mean', () => {
    const r = auditCritiqueScores(good, { overallScore: 3 });
    assert.equal(r.verdict, 'warn');
    assert.equal(r.usable, true);
  });
});

describe('scoring durations + strict hook truncation', () => {
  it('blocks NaN/Infinity/negative scene durations before scoring', () => {
    for (const durationSec of [NaN, Infinity, -5, 0]) {
      assert.equal(auditSceneDurationsForScoring([{ durationSec }]).verdict, 'block');
    }
    assert.equal(auditSceneDurationsForScoring([]).verdict, 'block');
    assert.equal(auditSceneDurationsForScoring([{ durationSec: 3 }, { durationSec: 4 }]).totalSec, 7);
  });
  it('NaN/negative word limit blocks instead of returning ""/one word', () => {
    assert.equal(strictTruncateHookCaption('one two three', NaN).text, null);
    assert.equal(strictTruncateHookCaption('one two three', -2).verdict, 'block');
    const r = strictTruncateHookCaption('one two three four', 2);
    assert.equal(r.text, 'one two');
    assert.equal(r.truncated, true);
  });
});

describe('auditVisualMeasurements (clamped/corrupt visual scores)', () => {
  it('negative-size box and NaN cast read unmeasured, no correction', () => {
    const r = auditVisualMeasurements({
      subjectBox: { x: 0.4, y: 0.4, w: -0.5, h: -0.5 },
      meanColour: { r: NaN, g: 128, b: 128 },
    });
    assert.equal(r.verdict, 'block');
    assert.equal(r.composition, null);
    assert.equal(r.cast, null);
    assert.equal(r.correctionAllowed, false);
  });
  it('NaN type base, corrupt rects, alpha 2 all block their section', () => {
    const r = auditVisualMeasurements({
      typeBasePx: NaN,
      layoutRects: [
        { label: 'caption', x: 0, y: 0, w: NaN, h: 100 },
        { label: 'card', x: 0, y: 0, w: 100, h: 100 },
      ],
      captionBand: { alpha: 2 },
    });
    assert.equal(r.verdict, 'block');
    assert.equal(r.typeScale, null);
    assert.equal(r.overlaps, null); // unmeasured, not "no overlaps"
    assert.equal(r.captionBandContrast, null); // not a perfect 21
  });
  it('valid measurements delegate and pass', () => {
    const r = auditVisualMeasurements({
      subjectBox: { x: 0.23, y: 0.23, w: 0.2, h: 0.2 },
      meanColour: { r: 128, g: 128, b: 128 },
      typeBasePx: 40,
      layoutRects: [{ label: 'a', x: 0, y: 0, w: 10, h: 10 }],
      captionBand: { alpha: 0.8 },
    });
    assert.equal(r.verdict, 'pass');
    assert.ok(r.composition && r.cast && r.typeScale);
    assert.equal(r.correctionAllowed, true);
    assert.deepEqual(r.overlaps, []);
    assert.ok((r.captionBandContrast ?? 0) > 1);
  });
});

describe('auditPostOutcomePlausibility (500% proof rates)', () => {
  const base = { views: 1000, reach: 1000, saves: 50, shares: 20, likes: 100 };
  it('saves/shares far above reach warn and withhold the rate', () => {
    const r = auditPostOutcomePlausibility({ ...base, views: 100, reach: 100, saves: 5000, shares: 5000 });
    assert.equal(r.verdict, 'warn');
    assert.equal(r.savesPerReachPct, null);
    assert.equal(r.sharesPerReachPct, null);
  });
  it('impossible values block: skip >100, negative watch, NaN count', () => {
    assert.equal(auditPostOutcomePlausibility({ ...base, skipRatePct: 250 }).verdict, 'block');
    assert.equal(auditPostOutcomePlausibility({ ...base, avgWatchTimeSec: -5 }).verdict, 'block');
    assert.equal(auditPostOutcomePlausibility({ ...base, saves: NaN }).verdict, 'block');
    assert.equal(auditPostOutcomePlausibility(base, { baselineFollowers: -5 }).verdict, 'block');
  });
  it('plausible numbers pass with real rates; missing stays missing', () => {
    const r = auditPostOutcomePlausibility(base);
    assert.equal(r.verdict, 'pass');
    assert.equal(r.savesPerReachPct, 5);
    const missing = auditPostOutcomePlausibility({ views: null, reach: null, saves: null, shares: null, likes: null });
    assert.equal(missing.savesPerReachPct, null);
  });
});

describe('auditScriptImport (binary parsed as a script)', () => {
  it('blocks exe/binary/empty instead of inventing a 1-scene script', () => {
    assert.equal(auditScriptImport({ filename: 'x.exe', rawContent: 'MZ binary stuff' }).verdict, 'block');
    assert.equal(auditScriptImport({ filename: 's.fountain', rawContent: '\x00\x01\x02\xff\xfe binary' }).verdict, 'block');
    assert.equal(auditScriptImport({ filename: 's.fountain', rawContent: '   ' }).verdict, 'block');
    assert.equal(auditScriptImport({ filename: 'x.exe', rawContent: 'MZ' }).script, null);
  });
  it('passes a real fountain script with dialogue', () => {
    const r = auditScriptImport({
      filename: 'reel.fountain',
      rawContent: 'Title: Money Reel\n\nINT. ROOM - DAY\n\nNARRATOR\nStop wasting money today.\n',
    });
    assert.notEqual(r.verdict, 'block');
    assert.ok((r.script?.sceneCount ?? 0) >= 1);
  });
});
