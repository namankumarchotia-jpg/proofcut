import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  approvalIntegrityGateForRun,
  batch28ApprovalBlockReason,
  checksumGateForSession,
  intakeGateForUpload,
  outcomeGate,
  proofGateForOutcomes,
  scriptImportGate,
} from './batch28Wiring';
import { canApproveReel } from './critiqueRules';

const goodCritique = {
  verdict: 'PASS',
  overallScore: 8,
  hook2SecScore: 8,
  soundOffReadabilityScore: 8,
  voiceAuthenticityScore: 8,
  originalityVsSlopScore: 8,
  audioMatchScore: 8,
  nightComfortScore: 8,
};

describe('batch28 upload intake gate', () => {
  it('blocks renamed executable / double extension / mime mismatch', () => {
    assert.equal(intakeGateForUpload({ filename: 'a.mp4.exe', mimeType: 'video/mp4', sizeBytes: 1000 }).allowed, false);
    assert.equal(intakeGateForUpload({ filename: 'x.html', mimeType: 'video/mp4', sizeBytes: 1000 }).allowed, false);
    assert.equal(intakeGateForUpload({ filename: 'clip.mp4', mimeType: 'image/png', sizeBytes: 1000 }).allowed, false);
    assert.equal(intakeGateForUpload({ filename: 'clip.mp4', mimeType: 'video/mp4', sizeBytes: Number.NaN }).allowed, false);
  });
  it('allows agreeing ext+mime, warns (disclosed) when mime missing', () => {
    const ok = intakeGateForUpload({ filename: 'clip.mp4', mimeType: 'video/mp4', sizeBytes: 1000 });
    assert.equal(ok.allowed, true);
    assert.equal(ok.kind, 'video');
    const warn = intakeGateForUpload({ filename: 'clip.mov', mimeType: '', sizeBytes: 1000 });
    assert.equal(warn.allowed, true);
    assert.ok(warn.warns.length > 0);
    assert.match(warn.disclosure, /Warning:/);
    assert.equal(warn.autoPublish, false);
  });
});

describe('batch28 checksum session gate', () => {
  it('blocks corrupt session shape and missing parts', () => {
    assert.equal(checksumGateForSession({ totalChunks: Number.NaN, chunkSize: 8, receivedChunks: [] }).allowed, false);
    const missing = checksumGateForSession({ totalChunks: 3, chunkSize: 8, receivedChunks: [0, 2] });
    assert.equal(missing.allowed, false);
    assert.match(missing.blocks.join(' '), /missing: 1/);
  });
  it('complete parts without persisted digests: allowed, digest-unverified warn', () => {
    const g = checksumGateForSession({ totalChunks: 2, chunkSize: 8, receivedChunks: [0, 1] });
    assert.equal(g.allowed, true);
    assert.equal(g.digestVerified, false);
    assert.ok(g.warns.some((w) => /not digest-verified/.test(w)));
  });
  it('real digests verify; malformed digest blocks', () => {
    const hex = 'a'.repeat(64);
    const g = checksumGateForSession({
      totalChunks: 1, chunkSize: 8, receivedChunks: [0],
      chunkSha256: [hex], wholeFileSha256: hex,
    });
    assert.equal(g.allowed, true);
    assert.equal(g.digestVerified, true);
    assert.equal(checksumGateForSession({
      totalChunks: 1, chunkSize: 8, receivedChunks: [0], chunkSha256: ['nope'],
    }).allowed, false);
  });
});

describe('batch28 approval integrity gate', () => {
  it('corrupt critique scores block approval (not clamped)', () => {
    const run = { critique: { ...goodCritique, hook2SecScore: 99 }, scenes: [{ durationSec: 3 }] };
    const gate = approvalIntegrityGateForRun(run);
    assert.ok(gate.blockedReasons.some((r) => /hook2SecScore/.test(r)));
    assert.match(batch28ApprovalBlockReason(run) ?? '', /integrity gate failed/);
  });
  it('corrupt scene duration / focal point / vision relevance block', () => {
    assert.ok(approvalIntegrityGateForRun({ critique: goodCritique, scenes: [{ durationSec: Number.NaN }] }).blockedReasons.length);
    assert.ok(approvalIntegrityGateForRun({
      critique: goodCritique, scenes: [{ durationSec: 3, focalPoint: { x: 2, y: 0.5 } }],
    }).blockedReasons.length);
    assert.ok(approvalIntegrityGateForRun({
      critique: goodCritique, scenes: [{ durationSec: 3, visionRelevance: 7 }],
    }).blockedReasons.length);
  });
  it('clean run: no block, visual evidence honestly unmeasured warn', () => {
    const gate = approvalIntegrityGateForRun({ critique: goodCritique, scenes: [{ durationSec: 3 }] });
    assert.deepEqual(gate.blockedReasons, []);
    assert.ok(gate.warnings.some((w) => /Visual measurements unmeasured/.test(w)));
    assert.equal(batch28ApprovalBlockReason({ critique: goodCritique, scenes: [{ durationSec: 3 }] }), null);
  });
  it('supplied corrupt visual measurement blocks', () => {
    const gate = approvalIntegrityGateForRun(
      { critique: goodCritique, scenes: [{ durationSec: 3 }] },
      { meanColour: { r: Number.NaN, g: 0.5, b: 0.5 } },
    );
    assert.ok(gate.blockedReasons.some((r) => /Visual measurement/.test(r)));
  });
  it('canApproveReel blocks a PASS-verdict run with corrupt scores', () => {
    const verdict = canApproveReel({
      decision: 'make_reel',
      approvalStatus: 'pending_creator_approval',
      critique: { ...goodCritique, originalityVsSlopScore: -5 } as never,
      hookScore: { score: 8, hookAppearsInFirst3Sec: true } as never,
      selectedThumbnailId: 'first_frame',
      coherenceLint: { allPassed: true } as never,
      pacingAcceptance: undefined,
      rapidList: undefined,
      failureFloor: undefined,
      scenes: [] as never,
    } as never);
    assert.equal(verdict.allowed, false);
    assert.match(verdict.reason ?? '', /integrity/);
  });
});

describe('batch28 outcome / proof gate', () => {
  const base = { views: 1000, reach: 900, saves: 50, shares: 20, likes: 100 };
  it('corrupt counts block logging', () => {
    assert.equal(outcomeGate({ ...base, saves: -1 }).allowed, false);
    assert.equal(outcomeGate({ ...base, skipRatePct: 250 }).allowed, false);
    assert.equal(outcomeGate(base).allowed, true);
  });
  it('saves above reach warns disclosed, rate withheld, still loggable', () => {
    const g = outcomeGate({ ...base, saves: 5000 });
    assert.equal(g.allowed, true);
    assert.ok(g.warns.length > 0);
    assert.equal(g.audit.savesPerReachPct, null);
  });
  it('proof gate excludes blocked rows from client numbers', () => {
    const proof = proofGateForOutcomes([
      { id: 'a', title: 'Good', ...base },
      { id: 'b', title: 'Corrupt', ...base, avgWatchTimeSec: -5 },
    ]);
    assert.deepEqual(proof.allowedOutcomes.map((o) => o.id), ['a']);
    assert.equal(proof.blockedOutcomes[0].id, 'b');
    assert.match(proof.disclosure, /excluded from proof/);
  });
});

describe('batch28 script import gate', () => {
  it('blocks binary/exe and empty imports before generation', () => {
    assert.equal(scriptImportGate({ filename: 'x.exe', rawContent: 'MZ garbage' }).allowed, false);
    assert.equal(scriptImportGate({ filename: 'x.fountain', rawContent: '   ' }).allowed, false);
    assert.equal(scriptImportGate({ filename: 'x.txt', rawContent: '\u0001\u0002\u0003'.repeat(50) }).allowed, false);
  });
  it('allows a real fountain script', () => {
    const g = scriptImportGate({
      filename: 'scene.fountain',
      rawContent: 'Title: Test\n\nINT. ROOM - DAY\n\nNARRATOR\nHello there, this is the line.\n',
    });
    assert.equal(g.allowed, true);
    assert.ok((g.script?.sceneCount ?? 0) >= 1);
  });
});
