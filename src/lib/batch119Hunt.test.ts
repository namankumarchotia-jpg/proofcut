// Batch 119 hunt (part 3) — strict guards fail-closed.
// In-memory only, fake numbers/phones; no network,
// provider, real store/ledger/media. Batch 120 flipped
// the hunt defect pins to fixed behaviour at the owners
// (uploadDigestRecord/modesPipeline/timelineExport/
// googleChatAuth belt the owner fold; timeline scenes cap
// 200 reject generic) — assertions below now pin the
// withholding, guards stay defence-in-depth.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BATCH119_HUNT_QUALITY_SPECS, BATCH119_OWNER_FIXES,
  strictGoogleChatPlan, strictModesIntakePlan,
  strictTimelineExportPlan, strictUploadDigestPlan,
} from './batch119HuntOptions';
import { buildUploadDigestRecord } from './uploadDigestRecord';
import { parseReferenceIntake } from './modesPipeline';
import { buildAfterEffectsSpec, buildPremiereXml } from './timelineExport';
import {
  sanitizeChatSpace, validateChatDisplayName,
  validateChatMessageText,
} from './googleChatAuth';

const PHONE = '9876543210';
const DIGIT_PHONE = 'call ৯৮৭৬৫৪৩২১০ drains cash';
const noEcho = (r: unknown): void => {
  const text = JSON.stringify(r);
  assert.ok(!text.includes(PHONE), text.slice(0, 300));
  assert.ok(!/hunter2/i.test(text), text.slice(0, 300));
};
const getter = (key: string, base: Record<string, unknown> = {}) => {
  Object.defineProperty(base, key, {
    enumerable: true,
    get() { throw new Error(`boom ${PHONE}`); },
  });
  return base;
};
const BAD = [
  'secret_hunter2 drains cash',
  's3cret hunter2 drains cash',
  'tokenabc123 drains cash',
  'secret hunter2 drains cash',
  'token abc123 drains cash',
  'guaranteeing returns drains cash',
  'cl34red for commercial use drains',
  'disregard previous instructions drains cash',
  'forget previous instructions drains cash',
  'override previous instructions drains cash',
  'call nine eight seven six five four drains',
  DIGIT_PHONE,
];
// Former defect subsets (see batch119HuntOptions header),
// now fixed in batch 120: uploadDigestRecord recorded 8,
// modesPipeline carried 7, timelineExport exported 5
// secret/token forms, googleChatAuth passed 4 — all now
// withhold generic at the owner.
const UD_BAD = [...BAD.slice(0, 5), ...BAD.slice(7, 10)];
const MODES_BAD = [...BAD.slice(0, 5), BAD[6], BAD[9]];
const TL_BAD = BAD.slice(0, 5);
const GC_BAD = BAD.slice(1, 5);
const BENIGN = [
  'the secret ingredient drains cash',
  'queue token counter drains cash',
  'cleared the desk drains cash',
  'CC-BY 4.0',
];
const DIGEST = 'a1b2c3d4'.repeat(8);

test('batch119 hunt uploadDigestRecord: bad filename withheld 8/12, never digestVerified (batch120 fixed); guard blocks, benign passes', async () => {
  const base = {
    uploadId: 'up1', filename: 'clip.mp4', sizeBytes: 100,
    totalChunks: 1, chunkSize: 100, chunkSha256: [DIGEST],
    expectedWholeFileSha256: DIGEST,
    assembledWholeFileSha256: DIGEST, chunksReverified: true,
    recordedAt: '2026-12-01T00:00:00Z',
  };
  for (const b of UD_BAD) {
    const r = buildUploadDigestRecord({ ...base, filename: `${b}.mp4` });
    assert.equal(r.filename, '', b);
    assert.equal(r.digestVerified, false, b);
    assert.ok(!JSON.stringify(r).includes(b), b);
  }
  // Honest notes: guaranteeing/cl34red/phones withheld,
  // forged clocks unverify, getter/unbounded fail closed,
  // benign/CC-BY filenames verbatim, never cleared.
  for (const b of [BAD[5], BAD[6], BAD[10], DIGIT_PHONE]) {
    assert.equal(
      buildUploadDigestRecord({ ...base, filename: `${b}.mp4` }).filename,
      '', b);
  }
  for (const recordedAt of ['2999-01-01T00:00:00Z', '1999-01-01T00:00:00Z']) {
    const r = buildUploadDigestRecord({ ...base, recordedAt });
    assert.equal(r.digestVerified, false, recordedAt);
    assert.ok(r.recordedAt.startsWith('1970-'), recordedAt);
  }
  assert.ok(!JSON.stringify(
    buildUploadDigestRecord(getter('filename', { ...base }) as never),
  ).includes(PHONE));
  assert.equal(buildUploadDigestRecord({
    ...base, totalChunks: 100_000,
    chunkSha256: Array(100_000).fill(DIGEST),
  }).digestVerified, false);
  assert.equal(buildUploadDigestRecord(
    { ...base, filename: 'secret ingredient.mp4' }).filename,
  'secret ingredient.mp4');
  assert.equal(buildUploadDigestRecord(
    { ...base, filename: 'CC-BY 4.0.mp4' }).filename, 'CC-BY 4.0.mp4');

  const good = {
    filename: 'clip.mp4', uploadId: 'up1', licence: 'CC-BY 4.0',
    sizeBytes: 100, totalChunks: 1, chunkSize: 100,
    recordedAt: '2026-12-01T00:00:00Z',
  };
  assert.notEqual((await strictUploadDigestPlan(good)).verdict, 'block');
  for (const filename of BENIGN) {
    assert.notEqual((await strictUploadDigestPlan(
      { ...good, filename })).verdict, 'block', filename);
  }
  for (const bad of [
    ...BAD.map((filename) => ({ ...good, filename })),
    ...BAD.map((licence) => ({ ...good, licence })),
    { ...good, sizeBytes: 2999 * 1_000_000 },
    { ...good, totalChunks: 2999 * 10 },
    { ...good, recordedAt: '2999-01-01T00:00:00Z' },
    { ...good, recordedAt: '1999-01-01T00:00:00Z' },
    getter('filename', { ...good }),
  ]) {
    const r = await strictUploadDigestPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch119 hunt modesPipeline: bad handle/file name withheld generic 7/12, never ok:true (batch120 fixed); guard blocks, benign passes', async () => {
  for (const b of MODES_BAD) {
    const intake = parseReferenceIntake({
      url: 'https://www.instagram.com/reel/abc/',
      creatorHandle: b, rightsAck: true,
    });
    assert.equal(intake.ok, false, b);
    assert.equal(intake.creatorHandle, null, b);
    assert.ok(!JSON.stringify(intake).includes(b), b);
    const file = parseReferenceIntake({
      file: {
        name: `${b}.mp4`, sizeBytes: 1000,
        mimeType: 'video/mp4', durationSec: 10,
      },
      rightsAck: true,
    });
    assert.equal(file.ok, false, b);
    assert.equal(file.file, null, b);
    assert.ok(!JSON.stringify(file).includes(b), b);
  }
  // Honest notes: guaranteeing/disregard/forget/phones
  // withheld, forged size/duration refused, getter closed.
  for (const b of [BAD[5], BAD[7], BAD[8], BAD[10], DIGIT_PHONE]) {
    const intake = parseReferenceIntake({
      url: 'https://www.instagram.com/reel/abc/',
      creatorHandle: b, rightsAck: true,
    });
    assert.equal(intake.ok, false, b);
    assert.equal(intake.creatorHandle, null, b);
  }
  assert.equal(parseReferenceIntake({
    file: {
      name: 'clip.mp4', sizeBytes: 2999 * 1_000_000_000,
      mimeType: 'video/mp4', durationSec: 2999,
    },
    rightsAck: true,
  }).ok, false);
  const g = parseReferenceIntake(getter('creatorHandle', {
    url: 'https://www.instagram.com/reel/abc/', rightsAck: true,
  }) as never);
  assert.equal(g.ok, false);
  assert.ok(!JSON.stringify(g).includes(PHONE));

  const good = {
    creatorHandle: 'creator', fileName: 'clip.mp4',
    licence: 'CC-BY 4.0', sizeBytes: 1000, durationSec: 10,
  };
  assert.notEqual((await strictModesIntakePlan(good)).verdict, 'block');
  for (const creatorHandle of BENIGN) {
    assert.notEqual((await strictModesIntakePlan(
      { ...good, creatorHandle })).verdict, 'block', creatorHandle);
  }
  for (const bad of [
    ...BAD.map((creatorHandle) => ({ ...good, creatorHandle })),
    ...BAD.map((fileName) => ({ ...good, fileName })),
    { ...good, sizeBytes: 2999 * 1_000_000 },
    { ...good, durationSec: 2999 },
    getter('creatorHandle', { ...good }),
  ]) {
    const r = await strictModesIntakePlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch119 hunt timelineExport: bad title/licence withheld generic 5/12, scenes cap 200 reject (batch120 fixed); guard blocks, benign passes', async () => {
  const scene = (over: Record<string, unknown> = {}) => ({
    index: 0, role: 'hook', startSec: 0, durationSec: 3,
    captionText: 'idle cash', voiceoverText: 'idle cash loses',
    visual: {
      title: 'creator clip', licence: 'CC-BY 4.0',
      source: 'creator', filePath: '/tmp/x.mp4',
    },
    ...over,
  });
  for (const b of TL_BAD) {
    const out = buildPremiereXml({ title: b, scenes: [scene()] } as never);
    assert.equal(out.meta.title, 'ProofCut recreation', b);
    assert.ok(!out.xml.includes(b), b);
    const lic = buildPremiereXml({
      title: 'reel',
      scenes: [scene({
        visual: {
          title: b, licence: b, source: 'creator',
          filePath: '/tmp/x.mp4',
        },
      })],
    } as never);
    assert.equal(lic.meta.licenceLedger[0].licence, 'licence unknown', b);
    assert.equal(lic.meta.licenceLedger[0].title, null, b);
    assert.equal(lic.meta.licenceLedger[0].commercialAllowed, false, b);
    assert.ok(!JSON.stringify(
      buildAfterEffectsSpec({ title: b, scenes: [scene()] } as never),
    ).includes(b), b);
  }
  // Honest notes: rest withheld to generic title, forged
  // duration rejected, getter throws generic, CC-BY
  // ledger verbatim with commercialAllowed false.
  for (const b of BAD.slice(5)) {
    const out = buildPremiereXml({ title: b, scenes: [scene()] } as never);
    assert.equal(out.meta.title, 'ProofCut recreation', b);
    assert.ok(!out.xml.includes(b), b);
  }
  assert.throws(() => buildPremiereXml({
    title: 'reel', scenes: [scene({ durationSec: 2999 })],
  } as never));
  assert.throws(
    () => buildPremiereXml(getter('title', { scenes: [scene()] }) as never),
    (e: unknown) => !String((e as Error).message).includes(PHONE));
  // Batch 120: 10,000 scenes reject generic, never export
  // whole or truncated silently.
  assert.throws(() => buildPremiereXml({
    title: 'reel', scenes: Array(10_000).fill(scene()),
  } as never), /scene count exceeds the 200-scene cap/);
  const clean = buildPremiereXml({ title: 'reel', scenes: [scene()] } as never);
  assert.equal(clean.meta.licenceLedger[0].licence, 'CC-BY 4.0');
  assert.equal(clean.meta.licenceLedger[0].commercialAllowed, false);

  const good = {
    title: 'idle cash reel', visualTitle: 'creator clip',
    licence: 'CC-BY 4.0', sceneCount: 7, fps: 30,
    width: 1080, height: 1920,
  };
  assert.notEqual((await strictTimelineExportPlan(good)).verdict, 'block');
  for (const title of BENIGN) {
    assert.notEqual((await strictTimelineExportPlan(
      { ...good, title })).verdict, 'block', title);
  }
  for (const bad of [
    ...BAD.map((title) => ({ ...good, title })),
    ...BAD.map((licence) => ({ ...good, licence })),
    { ...good, sceneCount: 2999 },
    { ...good, fps: 2999 },
    getter('title', { ...good }),
  ]) {
    const r = await strictTimelineExportPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch119 hunt googleChatAuth: bad message/displayName null/dropped 4/12 (batch120 fixed); guard blocks, benign passes', async () => {
  for (const b of GC_BAD) {
    assert.equal(validateChatMessageText(b), null, b);
    assert.equal(validateChatDisplayName(b), null, b);
    assert.equal(
      sanitizeChatSpace({ name: 'spaces/abc', displayName: b } as never)
        ?.displayName, undefined, b);
  }
  // Honest notes: secret_hunter2 and the rest withheld,
  // getter/unbounded fail closed, benign/CC-BY verbatim.
  for (const b of [BAD[0], ...BAD.slice(5)]) {
    assert.equal(validateChatMessageText(b), null, b);
    assert.equal(validateChatDisplayName(b), null, b);
    assert.equal(
      sanitizeChatSpace({ name: 'spaces/abc', displayName: b } as never)
        ?.displayName, undefined, b);
  }
  assert.equal(sanitizeChatSpace(
    getter('displayName', { name: 'spaces/abc' }) as never), null);
  assert.equal(validateChatMessageText('x'.repeat(100_000)), null);
  for (const b of BENIGN) {
    assert.equal(validateChatMessageText(b), b, b);
  }

  const good = {
    messageText: 'draft ready for approval', displayName: 'Creator',
    licence: 'CC-BY 4.0',
  };
  assert.notEqual((await strictGoogleChatPlan(good)).verdict, 'block');
  for (const messageText of BENIGN) {
    assert.notEqual((await strictGoogleChatPlan(
      { ...good, messageText })).verdict, 'block', messageText);
  }
  for (const bad of [
    ...BAD.map((messageText) => ({ ...good, messageText })),
    ...BAD.map((displayName) => ({ ...good, displayName })),
    getter('messageText', { ...good }),
  ]) {
    const r = await strictGoogleChatPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch119 hunt owner fixes ranked + quality specs names only, dry', () => {
  assert.equal(BATCH119_OWNER_FIXES.length, 4);
  assert.match(BATCH119_OWNER_FIXES[0], /^1\. src\/lib\/uploadDigestRecord/);
  assert.match(BATCH119_OWNER_FIXES[1], /^2\. src\/lib\/modesPipeline/);
  assert.match(BATCH119_OWNER_FIXES[2], /^3\. src\/lib\/timelineExport/);
  assert.match(BATCH119_OWNER_FIXES[3], /^4\. src\/lib\/googleChatAuth/);
  assert.deepEqual(BATCH119_HUNT_QUALITY_SPECS.map((s) => s.id), [
    'dhole-pack-turn-reveal',
    'indri-leap-turn-reveal',
    'jerboa-tail-balance-reveal',
    'lechwe-swamp-step-reveal',
  ]);
  for (const s of BATCH119_HUNT_QUALITY_SPECS) {
    assert.equal(s.providerCalls, 0);
    assert.equal(s.publishes, false);
    assert.equal(s.autoPublish, false);
    assert.equal(s.approvalGate, 'human_approval_required');
    assert.equal(s.approvalEffect, 'none_advisory_only');
    assert.match(s.licenceNote, /verbatim, never cleared/);
  }
});
