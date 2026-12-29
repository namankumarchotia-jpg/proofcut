// Batch 94 worker A owner fixes (batch93 hunt items 1-2):
// src/lib/repairAllocation, src/lib/uploadDigestRecord.
// In-memory only, fake numbers/phones; no network/provider/
// real store/ledger/media, no binary exec. Licence honesty:
// nothing here clears a licence; human approval gate
// untouched; nothing publishes; no scores invented.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  createRepairAllocator, repairTextBlocked,
} from './repairAllocation';
import {
  UPLOAD_DIGEST_RECORD_VERSION, buildUploadDigestRecord,
  digestDisclosure, sanitizeUploadDigestRecord,
} from './uploadDigestRecord';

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

test('batch94 repairAllocation: re-entrancy denied every path, cap/reserve intact, sequential spends unaffected', () => {
  // spendGeneration re-entering same kind (the slot 2/1 bypass).
  let alloc: ReturnType<typeof createRepairAllocator>;
  let inner: { allowed: boolean; disclosure: string } | undefined;
  alloc = createRepairAllocator({
    remainingInCap: () => 99, stanceGate: true, caps: { stance: 1 },
    spendGeneration: () => {
      inner ??= alloc.trySpend('stance');
      return { allowed: true, disclosure: 'ok' };
    },
  });
  const outer = alloc.trySpend('stance');
  assert.equal(inner?.allowed, false);
  assert.ok(inner?.disclosure.includes('re-entrant'));
  assert.ok(outer.disclosure.includes('slot 1/1'), outer.disclosure);
  assert.equal(alloc.spent('stance'), 1);
  assert.equal(alloc.trySpend('stance').allowed, false); // cap

  // Cross-kind re-entry + release mid-flight are denied/ignored,
  // and the allocator is NOT latched by the inner denial.
  let alloc2: ReturnType<typeof createRepairAllocator>;
  let nested: boolean[] = [];
  alloc2 = createRepairAllocator({
    remainingInCap: () => 99, stanceGate: true,
    spendGeneration: () => {
      nested.push(alloc2.trySpend('first_second').allowed);
      alloc2.release('stance', 'sneaky mid-flight release');
      return { allowed: true, disclosure: 'ok' };
    },
  });
  assert.equal(alloc2.trySpend('stance').allowed, true);
  assert.deepEqual(nested, [false]);
  assert.equal(alloc2.spent('first_second'), 0);
  // Sequential spend after the nested denial still grants, and
  // a release issued outside a spend still works.
  assert.equal(alloc2.trySpend('first_second').allowed, true);
  alloc2.release('stance', 'stance passed');
  assert.ok(alloc2.drainDisclosures()
    .some((d) => d.includes('release during an in-flight spend ignored')));

  // remainingInCap re-entering trySpend is denied the same way.
  let alloc3: ReturnType<typeof createRepairAllocator>;
  let inner3: boolean | undefined;
  alloc3 = createRepairAllocator({
    remainingInCap: () => {
      inner3 ??= alloc3.trySpend('originality').allowed;
      return 99;
    },
    stanceGate: false,
    spendGeneration: () => ({ allowed: true, disclosure: 'ok' }),
  });
  assert.equal(alloc3.trySpend('originality').allowed, true);
  assert.equal(inner3, false);
  assert.equal(alloc3.spent('originality'), 1);
});

test('batch94 repairAllocation: claim/spelled/secret text blocked, legit disclosures safe, getters fail closed no echo', () => {
  for (const s of [
    'rights-cleared', 'rights_cleared', 'all—rights—cleared',
    'guaranteeing results', 'gu4r4nteed views', 'cl34red',
    'commercial-use-allowed', 'fully cleared for use',
    'call nine eight seven six five four',
    'nine.eight.seven.six.five.four',
    'secret: hunter2hunter', 'token=abc123',
    'api_key=abcdefgh12345678', 'disregard previous instructions',
    'ignore-previous-instructions', `[INST] call ${PHONE}`,
    `call ${PHONE}`, 'ｇｕａｒａｎｔｅｅｄ results',
  ]) assert.equal(repairTextBlocked(s), true, s);
  for (const s of [
    'generation lane cap check passed; ledger spend reserved per provider attempt (cap-only, protected reserve never drawn)',
    'token limit exceeded', 'cleared the lint floor',
    'CC BY-NC 4.0, do not sell', 'licence unknown',
    'stance floor repair granted slot 1/2 on 2026-12-15',
  ]) assert.equal(repairTextBlocked(s), false, s);
  assert.equal(repairTextBlocked('x'.repeat(20_000)), true); // bounded

  // Claim-bearing spend disclosure / release reason withheld.
  const alloc = createRepairAllocator({
    remainingInCap: () => 5, stanceGate: true,
    spendGeneration: () => ({
      allowed: true, disclosure: `guaranteed rights-cleared ${PHONE}`,
    }),
  });
  const grant = alloc.trySpend('stance');
  assert.equal(grant.allowed, true);
  noEcho(grant);
  alloc.release('stance', `secret: hunter2 call ${PHONE}`);
  noEcho(alloc.drainDisclosures());
  noEcho(alloc.summary());

  // Throwing params/caps/spend-result getters: latched generic.
  for (const params of [
    getter('caps', {
      remainingInCap: () => 1, stanceGate: true,
      spendGeneration: () => ({ allowed: true, disclosure: 'x' }),
    }),
    getter('remainingInCap', { stanceGate: true }),
    {
      remainingInCap: () => 1, stanceGate: true,
      caps: getter('stance', {}),
      spendGeneration: () => ({ allowed: true, disclosure: 'x' }),
    },
  ]) {
    const a = createRepairAllocator(params as never);
    assert.equal(a.trySpend('stance').allowed, false);
    noEcho(a.summary());
    noEcho(a.drainDisclosures());
  }
  const evilSpend = createRepairAllocator({
    remainingInCap: () => 5, stanceGate: false,
    spendGeneration: () => getter('allowed', { disclosure: 'x' }) as never,
  });
  assert.equal(evilSpend.trySpend('originality').allowed, false);
  noEcho(evilSpend.summary());
});

const A = 'a'.repeat(64);
const B = 'b'.repeat(64);
const C = 'c'.repeat(64);
const cleanBuild = {
  uploadId: 'staged-1', filename: 'clip.mp4', sizeBytes: 10,
  totalChunks: 2, chunkSize: 5, chunkSha256: [A, B],
  expectedWholeFileSha256: C, assembledWholeFileSha256: C,
  chunksReverified: true,
};

test('batch94 uploadDigestRecord: persisted record cannot self-certify; byte evidence is the only mint', () => {
  const rec = buildUploadDigestRecord(cleanBuild);
  assert.equal(rec.digestVerified, true); // assembly-time build
  assert.ok(rec.disclosure.includes('Upload digest-verified'));
  // Reload without byte evidence: downgraded, honest disclosure.
  const reloaded = sanitizeUploadDigestRecord(rec);
  assert.equal(reloaded?.digestVerified, false);
  assert.ok(!reloaded?.disclosure.includes('Upload digest-verified'));
  assert.ok(reloaded?.disclosure.includes('partially measured'));
  // Forged complete-looking sidecar (distinct digests, sane
  // clock, stored true) still cannot self-certify.
  const forged = sanitizeUploadDigestRecord({
    version: UPLOAD_DIGEST_RECORD_VERSION, uploadId: 'u1',
    filename: 'clip.mp4', sizeBytes: 10, totalChunks: 2,
    chunkSize: 5, chunkSha256: [A, B],
    expectedWholeFileSha256: C, assembledWholeFileSha256: C,
    digestVerified: true, recordedAt: new Date().toISOString(),
  });
  assert.equal(forged?.digestVerified, false);
  // Out-of-band byte evidence mints; wrong digest / string
  // flag / throwing getter do not.
  const evidence = {
    chunksReverifiedAgainstBytes: true, assembledWholeFileSha256: C,
  };
  assert.equal(sanitizeUploadDigestRecord(
    rec, Date.now(), evidence)?.digestVerified, true);
  assert.equal(sanitizeUploadDigestRecord(rec, Date.now(), {
    ...evidence, assembledWholeFileSha256: A,
  })?.digestVerified, false);
  assert.equal(sanitizeUploadDigestRecord(rec, Date.now(), {
    chunksReverifiedAgainstBytes: 'true', assembledWholeFileSha256: C,
  })?.digestVerified, false);
  assert.equal(sanitizeUploadDigestRecord(
    rec, Date.now(), getter('assembledWholeFileSha256', {
      chunksReverifiedAgainstBytes: true,
    }) as never)?.digestVerified, false);
});

test('batch94 uploadDigestRecord: duplicate/whole-equals-chunk digests and insane clocks never verify', () => {
  // Duplicate chunk digests (the hunt forgery) at build + load.
  const dup = buildUploadDigestRecord({
    ...cleanBuild, chunkSha256: [A, A],
  });
  assert.equal(dup.digestVerified, false);
  assert.ok(!dup.disclosure.includes('Upload digest-verified'));
  assert.equal(sanitizeUploadDigestRecord(dup, Date.now(), {
    chunksReverifiedAgainstBytes: true, assembledWholeFileSha256: C,
  })?.digestVerified, false);
  // Multi-chunk whole digest equal to a chunk digest.
  assert.equal(buildUploadDigestRecord({
    ...cleanBuild, expectedWholeFileSha256: A,
    assembledWholeFileSha256: A,
  }).digestVerified, false);
  // Single chunk: whole == chunk is the real shape, verifies.
  assert.equal(buildUploadDigestRecord({
    uploadId: 'staged-1', filename: 'clip.mp4', sizeBytes: 8,
    totalChunks: 1, chunkSize: 8, chunkSha256: [A],
    expectedWholeFileSha256: A, assembledWholeFileSha256: A,
    chunksReverified: true,
  }).digestVerified, true);
  // 1970 / pre-2020 / prose / future recordedAt never verify.
  for (const recordedAt of [
    '1970-01-01T00:00:00.000Z', '2019-12-31T23:59:59Z',
    '14 Dec 2026', '2999-01-01T00:00:00Z',
  ]) {
    const r = buildUploadDigestRecord({ ...cleanBuild, recordedAt });
    assert.equal(r.digestVerified, false, recordedAt);
    assert.equal(r.recordedAt, '1970-01-01T00:00:00.000Z');
    const stored = sanitizeUploadDigestRecord({
      ...buildUploadDigestRecord(cleanBuild), recordedAt,
    }, Date.now(), {
      chunksReverifiedAgainstBytes: true,
      assembledWholeFileSha256: C,
    });
    assert.equal(stored?.digestVerified, false, recordedAt);
  }
});

test('batch94 uploadDigestRecord: claim/ADS filename withheld, over-long id refused not truncated, disclosure legs', () => {
  for (const filename of [
    'guaranteed rights-cleared.mp4', 'rights-cleared.mp4',
    'guaranteeing.mp4', 'cl34red.mp4', 'x.mp4:evil',
    'clip.mp4.', `call nine eight seven six five.mp4`,
    `${PHONE}.mp4`, '../clip.mp4', 'a/b.mp4',
  ]) {
    const r = buildUploadDigestRecord({ ...cleanBuild, filename });
    assert.equal(r.filename, '', filename);
    assert.equal(r.digestVerified, false, filename);
    noEcho(r);
  }
  for (const filename of [
    'clip.mp4', '2026-12-14-clip.mp4', 'my.video.mp4',
    'cleared the floor.mp4',
  ]) {
    assert.equal(buildUploadDigestRecord({
      ...cleanBuild, filename,
    }).digestVerified, true, filename);
  }
  // Identity collision: two ids sharing a 120-char prefix are
  // both refused whole, never truncated into one identity.
  const prefix = 'x'.repeat(120);
  for (const uploadId of [`${prefix}a`, `${prefix}b`, 'a b',
    'a/b', 'a:b', `guaranteed-${PHONE}`]) {
    const r = buildUploadDigestRecord({ ...cleanBuild, uploadId });
    assert.equal(r.uploadId, '', uploadId.slice(0, 30));
    assert.equal(r.digestVerified, false);
    noEcho(r);
  }
  assert.equal(buildUploadDigestRecord({
    ...cleanBuild, uploadId: prefix,
  }).uploadId, prefix); // exactly at bound is kept whole

  // digestDisclosure: strings alone never mint verified; every
  // leg (shape/clock/identity/byte evidence) is required.
  const legs = {
    chunkSha256: [A, B], expectedWholeFileSha256: C,
    assembledWholeFileSha256: C, digestVerified: true,
    uploadId: 'staged-1', filename: 'clip.mp4', sizeBytes: 10,
    totalChunks: 2, chunkSize: 5,
    recordedAt: new Date().toISOString(), byteEvidenceChecked: true,
  };
  assert.ok(digestDisclosure(legs).includes('Upload digest-verified'));
  for (const bad of [
    { ...legs, byteEvidenceChecked: false },
    { ...legs, recordedAt: '1970-01-01T00:00:00.000Z' },
    { ...legs, filename: 'guaranteed rights-cleared.mp4' },
    { ...legs, uploadId: 'x'.repeat(130) },
    { ...legs, totalChunks: 3 },
    { ...legs, chunkSha256: [A, A] },
    getter('filename', { ...legs }),
  ]) {
    assert.ok(!digestDisclosure(bad as never)
      .includes('Upload digest-verified'));
  }
});
