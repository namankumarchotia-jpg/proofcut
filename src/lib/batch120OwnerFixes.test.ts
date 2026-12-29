// Batch 120 part 1 owner fixes (batch119 hunt #1-#4):
// uploadDigestRecord, modesPipeline, timelineExport and
// googleChatAuth belt the owner fold at source; timeline
// scenes cap 200 and reject generic over cap. In-memory
// only, fake numbers/phones; no network, provider, real
// store/ledger/media. Screened text withholds generic,
// never echoed; bare secret/token noun prose and clean
// CC-BY 4.0 stay verbatim, never cleared; approval gate
// and licence honesty untouched.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildUploadDigestRecord, sanitizeUploadDigestRecord,
  UPLOAD_DIGEST_RECORD_VERSION,
} from './uploadDigestRecord';
import {
  modesTextBlocked, parseReferenceIntake,
} from './modesPipeline';
import {
  buildAfterEffectsImportScript, buildAfterEffectsSpec,
  buildPremiereXml, TIMELINE_EXPORT_MAX_SCENES, xmlEscape,
} from './timelineExport';
import {
  chatSensitiveHit, sanitizeChatMessage, sanitizeChatSpace,
  validateChatDisplayName, validateChatMessageText,
} from './googleChatAuth';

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
  'call ৯৮৭৬৫৪৩২১০ drains cash',
];
const BENIGN = [
  'the secret ingredient drains cash',
  'queue token counter drains cash',
  'cleared the desk drains cash',
  'CC-BY 4.0',
];
const DIGEST = 'a1b2c3d4'.repeat(8);

test('batch120 uploadDigestRecord: screened filename/id withhold, never digestVerified; benign verbatim', () => {
  const base = {
    uploadId: 'up1', filename: 'clip.mp4', sizeBytes: 100,
    totalChunks: 1, chunkSize: 100, chunkSha256: [DIGEST],
    expectedWholeFileSha256: DIGEST,
    assembledWholeFileSha256: DIGEST, chunksReverified: true,
    recordedAt: '2026-12-01T00:00:00Z',
  };
  assert.equal(buildUploadDigestRecord(base).digestVerified, true);
  for (const b of BAD) {
    const r = buildUploadDigestRecord({ ...base, filename: `${b}.mp4` });
    assert.equal(r.filename, '', b);
    assert.equal(r.digestVerified, false, b);
    assert.ok(!JSON.stringify(r).includes(b), b);
    assert.equal(sanitizeUploadDigestRecord({
      ...r, version: UPLOAD_DIGEST_RECORD_VERSION,
      filename: `${b}.mp4`, digestVerified: true,
    }), undefined, b);
  }
  for (const uploadId of ['secret_hunter2', 's3cret', 'tokenabc123']) {
    const r = buildUploadDigestRecord({ ...base, uploadId });
    assert.equal(r.uploadId, '', uploadId);
    assert.equal(r.digestVerified, false, uploadId);
  }
  for (const b of BENIGN) {
    const r = buildUploadDigestRecord({ ...base, filename: `${b}.mp4` });
    assert.equal(r.filename, `${b}.mp4`, b);
  }
});

test('batch120 modesPipeline: screened handle/file/URL withhold generic, never ok:true; benign passes', () => {
  for (const b of BAD) {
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
    assert.equal(modesTextBlocked(b), true, b);
  }
  for (const slug of [
    'secret_hunter2', 's3cret', 'tokenabc123', 'cl34red',
    'override-previous-instructions',
  ]) {
    const intake = parseReferenceIntake({
      url: `https://www.instagram.com/reel/${slug}/`,
      creatorHandle: 'creator', rightsAck: true,
    });
    assert.equal(intake.ok, false, slug);
    assert.equal(intake.sourceUrl, null, slug);
    assert.ok(!JSON.stringify(intake).includes(slug), slug);
  }
  // Long clean text is not length-blocked by the fold bound,
  // and a screened phrase past 10k chars still trips.
  const longClean = 'idle cash loses value quietly. '.repeat(600);
  assert.equal(modesTextBlocked(longClean), false);
  assert.equal(modesTextBlocked(`${longClean} secret_hunter2`), true);
  for (const b of BENIGN) {
    assert.equal(modesTextBlocked(b), false, b);
    const intake = parseReferenceIntake({
      file: {
        name: `${b}.mp4`, sizeBytes: 1000,
        mimeType: 'video/mp4', durationSec: 10,
      },
      creatorHandle: b, rightsAck: true,
    });
    assert.equal(intake.ok, true, b);
    assert.equal(intake.creatorHandle, b, b);
    assert.equal(intake.file?.name, `${b}.mp4`, b);
  }
});

test('batch120 timelineExport: screened text withholds generic everywhere; scenes cap 200 reject', () => {
  const scene = (over: Record<string, unknown> = {}) => ({
    index: 0, role: 'hook', startSec: 0, durationSec: 3,
    captionText: 'idle cash', voiceoverText: 'idle cash loses',
    visual: {
      title: 'creator clip', licence: 'CC-BY 4.0',
      source: 'creator', filePath: '/tmp/x.mp4',
    },
    ...over,
  });
  for (const b of BAD) {
    const out = buildPremiereXml({
      title: b,
      scenes: [scene({
        captionText: b,
        visual: {
          title: b, licence: b, source: 'creator',
          filePath: '/tmp/x.mp4',
        },
      })],
      music: { title: b, licence: b, filePath: '/tmp/x.mp3' },
      voice: { title: b, licence: b, filePath: '/tmp/x.wav' },
    } as never);
    assert.equal(out.meta.title, 'ProofCut recreation', b);
    assert.ok(!out.xml.includes(b), b);
    assert.ok(!JSON.stringify(out.meta).includes(b), b);
    for (const entry of out.meta.licenceLedger) {
      assert.equal(entry.licence, 'licence unknown', b);
      assert.equal(entry.title, null, b);
      assert.equal(entry.commercialAllowed, false, b);
    }
    assert.ok(!JSON.stringify(buildAfterEffectsSpec({
      title: b, scenes: [scene({ captionText: b })],
      music: { title: b, licence: b, filePath: '/tmp/x.mp3' },
    } as never)).includes(b), b);
    assert.equal(xmlEscape(b), '[withheld]', b);
  }
  const pathOut = buildPremiereXml({
    title: 'reel',
    scenes: [scene({
      visual: {
        title: 'creator clip', licence: 'CC-BY 4.0',
        source: 'creator', filePath: '/tmp/secret_hunter2.mp4',
      },
    })],
  } as never);
  assert.ok(!pathOut.xml.includes('secret_hunter2'));
  assert.equal(pathOut.meta.licenceLedger[0].isPlaceholder, true);

  assert.equal(TIMELINE_EXPORT_MAX_SCENES, 200);
  const atCap = buildPremiereXml({
    title: 'reel', scenes: Array(200).fill(scene()),
  } as never);
  assert.equal(atCap.meta.sceneCount, 200);
  assert.equal(atCap.meta.approvalRequired, true);
  assert.equal(atCap.meta.autoPublish, false);
  const spec = buildAfterEffectsSpec({
    title: 'reel', scenes: Array(200).fill(scene()),
  } as never);
  assert.equal(spec.metadata.sceneCount, 200);
  assert.ok(buildAfterEffectsImportScript(spec).includes('approval'));
  for (const n of [201, 10_000]) {
    assert.throws(() => buildPremiereXml({
      title: 'reel', scenes: Array(n).fill(scene()),
    } as never), /scene count exceeds the 200-scene cap/, String(n));
    assert.throws(() => buildAfterEffectsSpec({
      title: 'reel', scenes: Array(n).fill(scene()),
    } as never), /scene count exceeds the 200-scene cap/, String(n));
  }
  const forged = structuredClone(spec) as never as {
    metadata: { sceneCount: number };
  };
  forged.metadata.sceneCount = 10_000;
  assert.throws(
    () => buildAfterEffectsImportScript(forged as never),
    /sceneCount corrupt/);

  for (const b of BENIGN) {
    const out = buildPremiereXml({ title: b, scenes: [scene()] } as never);
    assert.equal(out.meta.title, b, b);
    assert.equal(out.meta.licenceLedger[0].licence, 'CC-BY 4.0', b);
    assert.equal(out.meta.licenceLedger[0].commercialAllowed, false, b);
  }
});

test('batch120 googleChatAuth: screened message/displayName null, sanitize drops; benign verbatim', () => {
  for (const b of BAD) {
    assert.equal(chatSensitiveHit(b), true, b);
    assert.equal(validateChatMessageText(b), null, b);
    assert.equal(validateChatDisplayName(b), null, b);
    assert.equal(
      sanitizeChatSpace({ name: 'spaces/abc', displayName: b } as never)
        ?.displayName, undefined, b);
    const msg = sanitizeChatMessage({
      name: 'spaces/abc/messages/def', text: b,
      sender: { displayName: b, type: 'HUMAN' },
    } as never);
    assert.equal(msg?.text, undefined, b);
    assert.equal(msg?.sender?.displayName, undefined, b);
    assert.ok(!JSON.stringify(msg).includes(b), b);
  }
  for (const b of BENIGN) {
    assert.equal(chatSensitiveHit(b), false, b);
    assert.equal(validateChatMessageText(b), b, b);
    assert.equal(validateChatDisplayName(b), b, b);
    assert.equal(
      sanitizeChatSpace({ name: 'spaces/abc', displayName: b } as never)
        ?.displayName, b, b);
  }
});
