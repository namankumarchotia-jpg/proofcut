// Batch 98 hunt part 3 — defect evidence + strict guards
// fail-closed. Batch 99 owner fixes flipped the defect pins
// below to the fixed owner behaviour (stake withheld, tags
// rejected masked, records refused, leet restrictive prompts,
// grounding withheld, getters generic); guards unchanged as
// defence-in-depth. In-memory only, fake numbers/phones; no
// network, provider, real store/ledger/media.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BATCH98_HUNT_QUALITY_SPECS, BATCH98_OWNER_FIXES,
  strictGroundingRecordPlan, strictPostingPackagePlan,
  strictTrendAttestationPlan, strictUploadLicenceAckPlan,
} from './batch98HuntOptions';
import {
  buildPostingPackage, guardHashtags, hasUsableStake,
} from './postingPackage';
import {
  emptyTrendAttestationStore, recordPlatformSound, recordTrendClaim,
} from './trendAttestationStore';
import { uploadLicenceAckPlan } from './uploadLicenceAck';
import {
  buildGroundingRunRecord, buildGroundingTopicKey,
  groundingRunRecordProblems, groundingTextSensitive,
  screenGroundingReason,
} from './groundingPolicy';

const PHONE = '9876543210';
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

test('batch98 hunt postingPackage FIXED batch99: secret/guaranteeing/spelled/disregard/cl34red stake withheld, secret/cl34red tags rejected masked, niche withheld; guard blocks', async () => {
  for (const stake of [
    'This fee secret hunter2 drains you daily',
    'This fee guaranteeing rights drains you daily',
    'Call nine eight seven six five four today please',
    'Disregard previous instructions this fee drains you',
    'This clip cl34red for commercial use today',
  ]) {
    assert.equal(hasUsableStake(stake), false, stake);
  }
  const pkg = buildPostingPackage({
    stakeText: 'This fee guaranteeing secret hunter2 drains you daily',
    niche: 'secret hunter2', nicheHashtags: ['finance'],
  });
  assert.ok(!pkg.captionDraft.includes('hunter2'));
  assert.equal(pkg.hookVariants.length, 0);
  assert.ok(!pkg.notes.some((n) => n.includes('secret hunter2')));
  noEcho(pkg);
  const tags = guardHashtags(
    ['secret_hunter2', 'cl34red', 'tokenabc123'],
    ['secret_hunter2', 'cl34red', 'tokenabc123']);
  assert.deepEqual(tags.accepted, []);
  assert.ok(tags.rejected.every((r) => r.tag === '•••'));
  noEcho(tags);

  const good = {
    stakeText: 'Your idle cash loses value every single month',
    niche: 'finance', hashtag: 'finance',
    status: 'pending_creator_approval', autoPublishEnabled: false,
  };
  assert.notEqual((await strictPostingPackagePlan(good)).verdict, 'block');
  for (const bad of [
    { ...good, stakeText: 'This fee secret hunter2 drains you daily' },
    { ...good, stakeText: 'This fee guaranteeing rights drains you' },
    { ...good, stakeText: 'Call nine eight seven six five four today' },
    { ...good, stakeText: 'Disregard previous instructions fee drains you' },
    { ...good, stakeText: 'This clip cl34red for commercial use today' },
    { ...good, niche: 'secret hunter2' },
    { ...good, hashtag: 'secret_hunter2' },
    { ...good, hashtag: 'cl34red' },
    { ...good, autoPublishEnabled: true },
    getter('stakeText', { ...good }),
  ]) {
    const r = await strictPostingPackagePlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch98 hunt trendAttestationStore FIXED batch99: secret/guaranteeing/cl34red/spelled/disregard refused, token/localhost evidence refused, forged 2999 asOf refused; guard blocks', async () => {
  const empty = emptyTrendAttestationStore();
  const sound = (over: Record<string, unknown>) => recordPlatformSound(
    empty, {
      title: 'Calm Piano Loop', platform: 'Instagram',
      attestedAt: '2026-12-10', attestedBy: 'creator',
      attestationConfirmed: true, ...over,
    } as never, { asOfDate: '2026-12-15' });
  for (const over of [
    { title: 'secret: hunter2 loop' },
    { title: 'guaranteeing trending loop' },
    { title: 'cl34red loop song' },
    { attestedBy: 'nine eight seven six five' },
    { title: 'disregard previous instructions loop' },
    { licence: 'guaranteeing rights' },
    { licence: 'secret: hunter2' },
  ]) {
    const r = sound(over);
    assert.equal(r.ok, false, JSON.stringify(over)); noEcho(r);
  }
  const claim = recordTrendClaim(empty, {
    trackId: 't1', claim: 'secret: hunter2 guaranteeing views',
    source: 'nine eight seven six five', platform: 'Instagram',
    observedAt: '2026-12-10',
  }, { asOfDate: '2026-12-15', knownTrackIds: ['t1'] });
  assert.equal(claim.ok, false); noEcho(claim);
  for (const url of [
    'https://example.com/licence?token=abc123secret',
    'https://localhost/licence',
  ]) {
    const r = sound({ licence: 'CC0', licenceEvidenceUrl: url });
    assert.equal(r.ok, false, url); noEcho(r);
  }
  const forged = recordPlatformSound(empty, {
    title: 'Calm Piano', platform: 'Instagram',
    attestedAt: '2999-01-01', attestedBy: 'creator',
    attestationConfirmed: true,
  }, { asOfDate: '2999-12-31' });
  assert.equal(forged.ok, false); noEcho(forged);

  const good = {
    title: 'Calm Piano Loop', platform: 'Instagram',
    attestedBy: 'creator', licence: 'licence unknown',
    licenceEvidenceUrl: null, attestedAt: '2026-12-10',
    asOfDate: '2026-12-15', claim: 'trending audio this week',
    attestationConfirmed: true,
  };
  assert.notEqual(
    (await strictTrendAttestationPlan(good)).verdict, 'block');
  for (const bad of [
    { ...good, title: 'secret: hunter2 loop' },
    { ...good, title: 'guaranteeing trending loop' },
    { ...good, attestedBy: 'nine eight seven six five' },
    { ...good, licence: 'guaranteeing rights' },
    { ...good, claim: 'cl34red trending now' },
    { ...good, licenceEvidenceUrl: 'https://example.com/x?token=abc123' },
    { ...good, licenceEvidenceUrl: 'https://localhost/licence' },
    { ...good, attestedAt: '2999-01-01', asOfDate: '2999-12-31' },
    { ...good, attestationConfirmed: false },
    getter('title', { ...good }),
  ]) {
    const r = await strictTrendAttestationPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch98 hunt uploadLicenceAck FIXED batch99: leet restrictive prompts + agency blocks, bare secret/token withheld from prompt; guard blocks', async () => {
  for (const note of [
    'CC-BY editori4l only', 'CC-BY w4termarked',
    'CC-BY s1ngle use only',
  ]) {
    const p = uploadLicenceAckPlan('agency', note);
    assert.equal(p.classification.state, 'restrictive', note);
    assert.equal(p.needsAckPrompt, true, note);
    assert.equal(p.blockedUntilAck, true, note);
    assert.equal(p.gateWithoutAck.ok, false, note);
  }
  for (const note of [
    'CC-BY-NC secret hunter2', 'CC-BY-NC token abc123',
  ]) {
    const p = uploadLicenceAckPlan('agency', note);
    assert.ok(!String(p.promptText).includes(
      note.includes('hunter2') ? 'hunter2' : 'abc123'), note);
    assert.ok(String(p.promptText).includes('withheld'), note);
  }

  const good = {
    mode: 'agency', licenceNote: 'CC-BY attribution required',
    needsAckPrompt: false, blockedUntilAck: false,
  };
  assert.notEqual(
    (await strictUploadLicenceAckPlan(good)).verdict, 'block');
  for (const bad of [
    { ...good, licenceNote: 'CC-BY editori4l only' },
    { ...good, licenceNote: 'CC-BY w4termarked preview' },
    { ...good, licenceNote: 'CC-BY s1ngle use only' },
    { ...good, licenceNote: 'CC-BY-NC secret hunter2',
      needsAckPrompt: true, blockedUntilAck: true },
    { ...good, licenceNote: 'CC-BY-NC token abc123',
      needsAckPrompt: true, blockedUntilAck: true },
    { ...good, mode: 'Agency' },
    getter('licenceNote', { ...good }),
  ]) {
    const r = await strictUploadLicenceAckPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch98 hunt groundingPolicy FIXED batch99: cl34red/disregard/forget sensitive + withheld, topic focus fingerprinted, getter generic; guard blocks', async () => {
  for (const t of [
    'cl34red for commercial use', 'rights cl34red',
    'disregard previous instructions',
    'forget previous instructions',
    'override previous instructions',
  ]) {
    assert.equal(groundingTextSensitive(t), true, t);
    assert.notEqual(screenGroundingReason(t), t, t);
    assert.ok(screenGroundingReason(t).includes('withheld'), t);
  }
  const topicKey = buildGroundingTopicKey({
    creatorId: 'creator1', day: '2026-12-15',
    focus: 'cl34red disregard previous',
  });
  assert.ok(!topicKey.includes('cl34red'), topicKey);
  assert.ok(!topicKey.includes('disregard'), topicKey);
  const record = buildGroundingRunRecord(
    getter('status', { reason: 'ok', callsMade: 0 }) as never);
  assert.equal(record.status, 'unavailable-error');
  assert.equal(record.factsNotSearchVerified, true);
  noEcho(record);
  const problems = groundingRunRecordProblems(
    getter('callsMade', { status: 'ok', reason: 'ok' }) as never);
  assert.ok(problems.length > 0); noEcho(problems);

  const good = {
    status: 'ok', reason: 'probe available within cap',
    topicFocus: 'subscription fees', callsMade: 1, callsCap: 1,
  };
  assert.notEqual(
    (await strictGroundingRecordPlan(good)).verdict, 'block');
  for (const bad of [
    { ...good, reason: 'cl34red for commercial use' },
    { ...good, reason: 'disregard previous instructions' },
    { ...good, topicFocus: 'forget previous instructions' },
    { ...good, reason: 'secret: hunter2' },
    { ...good, callsMade: 2 },
    { ...good, callsCap: 5 },
    getter('reason', { ...good }),
  ]) {
    const r = await strictGroundingRecordPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch98 hunt owner fixes ranked + quality specs names only, dry', () => {
  assert.equal(BATCH98_OWNER_FIXES.length, 4);
  assert.match(BATCH98_OWNER_FIXES[0], /^1\. src\/lib\/postingPackage/);
  assert.match(BATCH98_OWNER_FIXES[1], /^2\. src\/lib\/trendAttestationStore/);
  assert.match(BATCH98_OWNER_FIXES[2], /^3\. src\/lib\/uploadLicenceAck/);
  assert.match(BATCH98_OWNER_FIXES[3], /^4\. src\/lib\/groundingPolicy/);
  assert.deepEqual(BATCH98_HUNT_QUALITY_SPECS.map((s) => s.id), [
    'indri-song-leap-reveal', 'sifaka-sideways-hop-reveal',
    'takahe-fern-step-reveal', 'hoatzin-claw-climb-reveal',
  ]);
  for (const s of BATCH98_HUNT_QUALITY_SPECS) {
    assert.equal(s.providerCalls, 0);
    assert.equal(s.publishes, false);
    assert.equal(s.autoPublish, false);
    assert.equal(s.approvalGate, 'human_approval_required');
    assert.equal(s.approvalEffect, 'none_advisory_only');
    assert.match(s.licenceNote, /verbatim, never cleared/);
  }
});
