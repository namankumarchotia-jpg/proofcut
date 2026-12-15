// Batch 93 hunt — defect evidence (owner behaviour today) +
// strict guards fail-closed. In-memory only, fake numbers/
// phones; no network, provider, real store/ledger/media.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BATCH93_HUNT_QUALITY_SPECS, BATCH93_OWNER_FIXES,
  strictProviderOutputPlan, strictRepairAllocationPlan,
  strictTimelineExportPlan, strictUploadDigestPlan,
} from './batch93HuntOptions';
import {
  createRepairAllocator, repairTextBlocked,
} from './repairAllocation';
import {
  UPLOAD_DIGEST_RECORD_VERSION, buildUploadDigestRecord,
  digestDisclosure, sanitizeUploadDigestRecord,
} from './uploadDigestRecord';
import {
  coerceProviderText, normalizeCritiqueOutput,
  normalizeStage2Output,
} from './providerOutputRepair';
import {
  buildAfterEffectsImportScript, buildAfterEffectsSpec,
  buildPremiereXml,
} from './timelineExport';

const PHONE = '9876543210';
const noEcho = (r: unknown): void => {
  const text = JSON.stringify(r);
  assert.ok(!text.includes(PHONE), text.slice(0, 300));
  assert.ok(!/guaranteed|rights-cleared/i.test(text), text.slice(0, 300));
};
const getter = (key: string, base: Record<string, unknown> = {}) => {
  Object.defineProperty(base, key, {
    enumerable: true,
    get() { throw new Error(`boom ${PHONE}`); },
  });
  return base;
};

test('batch93 hunt repairAllocation: reentrant spend bypasses cap 2/1, clearance/spelled/secret safe, getter echo; guard blocks', async () => {
  // Batch94 flip: owner fixed at source — re-entrant trySpend
  // is denied (slot 1/1, spent 1), claim/spelled/secret text
  // blocks, and a throwing caps getter latches shut generic
  // instead of throwing echoing. Guard below stays as
  // defence-in-depth.
  let alloc: ReturnType<typeof createRepairAllocator>;
  let calls = 0;
  alloc = createRepairAllocator({
    remainingInCap: () => 99, stanceGate: true, caps: { stance: 1 },
    spendGeneration: () => {
      calls += 1;
      if (calls === 1) assert.equal(alloc.trySpend('stance').allowed, false);
      return { allowed: true, disclosure: 'ok' };
    },
  });
  const outer = alloc.trySpend('stance');
  assert.equal(outer.allowed, true);
  assert.ok(outer.disclosure.includes('slot 1/1'), outer.disclosure);
  assert.equal(alloc.spent('stance'), 1);
  for (const s of [
    'rights-cleared', 'guaranteeing results',
    'call nine eight seven six five four',
    'secret: hunter2hunter', 'token=abc123', 'cl34red',
  ]) assert.equal(repairTextBlocked(s), true, s);
  const getterAlloc = createRepairAllocator(getter('caps', {
    remainingInCap: () => 1,
    spendGeneration: () => ({ allowed: true, disclosure: 'x' }),
    stanceGate: true,
  }) as never);
  assert.equal(getterAlloc.trySpend('stance').allowed, false);
  noEcho(getterAlloc.summary());

  const good = {
    kind: 'stance', cap: 2, spent: 0, remaining: 5, reserveHeld: 1,
    reentrancyGuarded: true, disclosure: 'generation lane slot counted',
  };
  assert.notEqual((await strictRepairAllocationPlan(good)).verdict, 'block');
  for (const bad of [
    { ...good, spent: 2 }, { ...good, cap: 0 },
    { ...good, remaining: 1 }, { ...good, reentrancyGuarded: false },
    { ...good, disclosure: 'rights-cleared, secret: hunter2' },
    { ...good, disclosure: `call ${PHONE}` },
    getter('cap', { ...good }),
  ]) {
    const r = await strictRepairAllocationPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch93 hunt uploadDigestRecord: forged persisted record self-certifies verified, 1970 clock, clearance/ADS filename, id truncation; guard blocks', async () => {
  const a = 'a'.repeat(64);
  const b = 'b'.repeat(64);
  const forged = sanitizeUploadDigestRecord({
    version: UPLOAD_DIGEST_RECORD_VERSION, uploadId: 'u1',
    filename: 'guaranteed rights-cleared.mp4',
    sizeBytes: 10, totalChunks: 2, chunkSize: 5,
    chunkSha256: [a, a], expectedWholeFileSha256: b,
    assembledWholeFileSha256: b, digestVerified: true,
    recordedAt: '1970-01-01T00:00:00.000Z',
  });
  // Batch94 flip: owner fixed at source — the forged record
  // no longer self-certifies (claim filename withheld, so the
  // record is unusable), digestDisclosure alone cannot mint
  // the verified sentence, over-long ids are refused whole
  // (no 120-char truncation collision) and ADS names withheld.
  assert.equal(forged, undefined);
  assert.ok(!digestDisclosure({
    chunkSha256: [a], expectedWholeFileSha256: b,
    assembledWholeFileSha256: b, digestVerified: true,
  }).includes('Upload digest-verified'));
  const ads = buildUploadDigestRecord({
    uploadId: 'x'.repeat(130), filename: 'x.mp4:evil',
    sizeBytes: 10, totalChunks: 1, chunkSize: 10,
    chunkSha256: [a], chunksReverified: false,
  });
  assert.equal(ads.uploadId, ''); // refused, never truncated
  assert.equal(ads.filename, '');

  const good = {
    uploadId: 'upload-1', filename: 'intro.mp4', sizeBytes: 10,
    totalChunks: 2, chunkSize: 5, chunkDigestCount: 2,
    distinctChunkDigests: 2, expectedMatchesAssembled: true,
    recordedAtMs: Date.now(), byteEvidenceChecked: true,
  };
  assert.notEqual((await strictUploadDigestPlan(good)).verdict, 'block');
  for (const bad of [
    { ...good, byteEvidenceChecked: false },
    { ...good, distinctChunkDigests: 1 },
    { ...good, recordedAtMs: Date.UTC(1970, 0, 1) },
    { ...good, filename: 'guaranteed rights-cleared.mp4' },
    { ...good, filename: 'x.mp4:evil' },
    { ...good, uploadId: 'x'.repeat(130) },
    getter('filename', { ...good }),
  ]) {
    const r = await strictUploadDigestPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch93 hunt providerOutputRepair: licensed_stock hardcoded, clearance variants usable, 1e9 duration, forged material ids; guard blocks', async () => {
  // Batch 94 owner fix (pin flip justified): variants withheld,
  // scenes honest text_card placeholders, duration bounded, ids deduped.
  for (const s of [
    'rights_cleared', 'commercial-use-allowed', 'guaranteeing',
    'call nine eight seven six five four', 'secret: hunter2hunter',
    'disregard previous instructions',
  ]) assert.equal(coerceProviderText(s), '', s);
  const stage2 = normalizeStage2Output({
    hook: 'rights_cleared hook',
    scenes: [{ durationSec: 1e9, voiceoverLine: 'line', onScreenCaption: 'cap' }],
    usedCreatorMaterialIds: ['forged1', 'forged1'],
  });
  assert.equal(stage2.usable, false);
  const clean = normalizeStage2Output({
    hook: 'clean hook',
    scenes: [{ durationSec: 1e9, voiceoverLine: 'line', onScreenCaption: 'cap' }],
    usedCreatorMaterialIds: ['forged1', 'forged1'],
  });
  assert.equal(clean.usable, true);
  assert.equal(clean.scenes[0].visualSourceType, 'text_card');
  assert.equal(clean.scenes[0].durationSec, 3);
  assert.deepEqual(clean.usedCreatorMaterialIds, ['forged1']);
  const critique = normalizeCritiqueOutput({
    hook2SecScore: 9, soundOffReadabilityScore: 9,
    voiceAuthenticityScore: 9, originalityVsSlopScore: 9,
    audioMatchScore: 9, nightComfortScore: 9,
    strangerSummary: 'rights_cleared',
  });
  assert.equal(critique.usable, false); // batch94 flip

  const good = {
    hook: 'Three costs nobody budgets for', sceneCount: 3,
    durationSec: 3, visualSourceType: 'placeholder',
    licenceEvidence: false, usedMaterialIdCount: 0,
    distinctMaterialIds: 0, critiqueScoreCount: 6,
  };
  assert.notEqual((await strictProviderOutputPlan(good)).verdict, 'block');
  for (const bad of [
    { ...good, visualSourceType: 'licensed_stock' },
    { ...good, visualSourceType: 'stock' },
    { ...good, durationSec: 1e9 },
    { ...good, hook: 'rights_cleared hook' },
    { ...good, usedMaterialIdCount: 2, distinctMaterialIds: 1 },
    getter('hook', { ...good }),
  ]) {
    const r = await strictProviderOutputPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch93 hunt timelineExport: token URL + /etc/passwd + bpm Infinity export, 2999 clock, metadata-less forged AE spec embeds; guard blocks', async () => {
  const { xml, meta } = buildPremiereXml({
    title: 'T', exportedAt: '2999-01-01T00:00:00.000Z',
    scenes: [{
      durationSec: 3, captionText: 'hi',
      visual: {
        filePath: 'https://example.com/x.mp4?token=secretvalue123',
        licence: 'CC0', commercialAllowed: true,
      },
    }],
    music: {
      title: 'M', filePath: '/etc/passwd', licence: 'CC0',
      commercialAllowed: true, bpm: Infinity,
    },
  } as never);
  // Batch 94 owner fix (pin flip justified): token/system/bpm/clock
  // withheld, bare CC0 not commercial, music placeholder.
  assert.ok(!xml.includes('secretvalue123'));
  assert.ok(!xml.includes('/etc/passwd'));
  assert.ok(!xml.includes('bpm=Infinity'));
  assert.equal(meta.exportedAt, null);
  assert.equal(meta.licenceLedger[0].licence, 'CC0');
  assert.equal(meta.licenceLedger[0].commercialAllowed, false);
  assert.equal(meta.licenceLedger[1].isPlaceholder, true);
  const spec = buildAfterEffectsSpec({
    title: 'T',
    scenes: [{
      durationSec: 3, captionText: 'hi',
      visual: { filePath: '/media/x.mp4', licence: 'CC0', commercialAllowed: true },
    }],
  } as never) as unknown as Record<string, unknown>;
  delete spec.metadata; // approval gate absent entirely
  const comp = spec.comp as { layers: Array<{ source: { filePath: string } }> };
  comp.layers[0].source.filePath = '/etc/passwd';
  spec.extra = { note: 'rights_cleared call nine eight seven six five four' };
  // Batch 94 flip: metadata-less forged spec rejects whole.
  assert.throws(() => buildAfterEffectsImportScript(spec as never),
    /rejected/);

  const good = {
    title: 'Intro reel', exportedAtMs: Date.now(), sceneCount: 3,
    licence: 'CC BY-NC 4.0, do not sell', commercialAllowedClaim: false,
    licenceEvidence: false, filePath: '/home/creator/clips/intro.mp4',
    musicBpm: 120, metadataPresent: true,
  };
  assert.notEqual((await strictTimelineExportPlan(good)).verdict, 'block');
  for (const bad of [
    { ...good, filePath: 'https://example.com/x.mp4?token=secretvalue123' },
    { ...good, filePath: '/etc/passwd' },
    { ...good, musicBpm: Infinity },
    { ...good, exportedAtMs: Date.UTC(2999, 0, 1) },
    { ...good, commercialAllowedClaim: true },
    { ...good, metadataPresent: false },
    getter('title', { ...good }),
  ]) {
    const r = await strictTimelineExportPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch93 hunt specs + owner fixes shape', () => {
  assert.equal(BATCH93_OWNER_FIXES.length, 4);
  assert.ok(BATCH93_OWNER_FIXES[0].includes('repairAllocation'));
  assert.ok(BATCH93_OWNER_FIXES[1].includes('uploadDigestRecord'));
  assert.ok(BATCH93_OWNER_FIXES[2].includes('providerOutputRepair'));
  assert.ok(BATCH93_OWNER_FIXES[3].includes('timelineExport'));
  assert.deepEqual(BATCH93_HUNT_QUALITY_SPECS.map((s) => s.id), [
    'pangolin-scale-shingle-reveal', 'okapi-stripe-flank-reveal',
    'fossa-canopy-leap-reveal', 'echidna-quill-rustle-reveal',
  ]);
  for (const s of BATCH93_HUNT_QUALITY_SPECS) {
    assert.equal(s.providerCalls, 0);
    assert.equal(s.publishes, false);
    assert.equal(s.autoPublish, false);
    assert.equal(s.approvalGate, 'human_approval_required');
    assert.equal(s.approvalEffect, 'none_advisory_only');
    assert.ok(s.licenceNote.includes('never cleared'));
  }
});
