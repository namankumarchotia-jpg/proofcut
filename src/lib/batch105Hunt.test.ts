// Batch 105 hunt (part 3) — defect evidence + strict guards
// fail-closed. Batch 106 owner fixes flipped the defect pins
// below to the fixed behaviour (screened text withheld/
// invalid/blocked, never echoed; getters fail closed generic);
// guards kept as defence-in-depth. In-memory only, fake
// numbers/phones; no network, provider, real store/ledger/media.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BATCH105_HUNT_QUALITY_SPECS, BATCH105_OWNER_FIXES,
  strictAgencyClientsPlan, strictComposerHandoffPlan,
  strictCreativeEnginePlan, strictMediaSourcingPlan,
} from './batch105HuntOptions';
import {
  agencyClipExportGate, auditLogToCsvDetailed,
  authorizationSnapshot, checkAuthorization,
  validateAgencyClientInput,
} from './agencyClients';
import {
  extractVisualSearchKeywords, formatAssetSourceAndLicence,
  normalizeLicenceLabel,
} from './mediaSourcing';
import {
  effectiveCreateTopic, mergeHeldTopicIntoWorkflow,
  normalizeComposerTopic,
} from './composerHandoff';
import {
  captionChunks, creativeTextUnsafe, hookFeatureScore,
  pickAbHookVariants, sendTriggerLine,
} from './creativeEngine';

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
// Batch 106 flip: every screened item now withholds at every
// owner (previously agency refused only guaranteeing/cl34red/
// digit-script, media/composer withheld only guaranteeing/
// spelled/digit-script, creative only digit-script).
const AGENCY_BAD = BAD;
const MEDIA_BAD = BAD;
const CREATIVE_BAD = BAD;
const NOW = '2026-12-15T00:00:00Z';
const agencyInput = (b: string) => ({
  name: b, instagramHandle: 'viewer', campaignName: b,
  authorization: {
    authorisedBy: b, platforms: ['instagram'], campaignName: b,
    expiresAt: '2027-12-15', note: b,
  },
});

test('batch105 hunt agencyClients: batch106 fixed — bad identity refused, never active/export-ok, snapshot/CSV withheld; guard blocks', async () => {
  for (const b of AGENCY_BAD) {
    const v = validateAgencyClientInput(agencyInput(b) as never, NOW);
    assert.equal(v.ok, false, b);
    assert.equal(v.client, undefined, b);
    assert.ok(!JSON.stringify(v).includes(b), b); noEcho(v);
    const client = {
      name: b, campaignName: b,
      authorization: {
        authorisedBy: b, platforms: ['instagram'], campaignName: b,
        expiresAt: '2027-12-15',
        attestedAt: '2026-12-01T00:00:00Z', note: b,
      },
    };
    const verdict = checkAuthorization(client as never,
      'instagram' as never, new Date(NOW));
    assert.equal(verdict.state, 'invalid', b);
    assert.equal(verdict.ok, false, b);
    assert.ok(!JSON.stringify(verdict).includes(b), b);
    assert.equal(agencyClipExportGate(
      { status: 'approved', platform: 'instagram' } as never,
      client as never, new Date(NOW)).ok, false, b);
    const snap = authorizationSnapshot(client as never);
    assert.equal(snap.authorisedBy, 'not recorded', b);
    assert.equal(snap.campaignName, undefined, b);
    assert.ok(!JSON.stringify(snap).includes(b), b);
    const csv = auditLogToCsvDetailed([{
      timestamp: NOW, stage: b, action: b, why: b, evidence: b,
      model: b,
    }] as never);
    assert.ok(!csv.csv.includes(b), b); noEcho(csv);
  }
  // Forged expiry/attestation still refused (kept).
  const clean = (patch: Record<string, unknown>) => ({
    name: 'Clean Creator', instagramHandle: 'viewer',
    authorization: {
      authorisedBy: 'Clean Creator', platforms: ['instagram'],
      expiresAt: '2027-12-15', ...patch,
    },
  });
  for (const patch of [
    { expiresAt: '2999-01-01' }, { expiresAt: '2027-02-31' },
    { expiresAt: '2020-01-01' },
    { attestedAt: '2999-01-01T00:00:00Z' },
  ]) {
    assert.equal(validateAgencyClientInput(
      clean(patch) as never, NOW).ok, false, JSON.stringify(patch));
  }
  // Batch 106 flip: throwing getters fail closed generic.
  const gv = validateAgencyClientInput(
    getter('name', { instagramHandle: 'viewer' }) as never, NOW);
  assert.equal(gv.ok, false); noEcho(gv);
  const gc = checkAuthorization(
    getter('authorization', { name: 'Clean' }) as never,
    'instagram' as never, new Date(NOW));
  assert.equal(gc.state, 'invalid'); assert.equal(gc.ok, false);
  noEcho(gc);

  const good = {
    clientName: 'Clean Creator', campaignName: 'Winter clips',
    authorisedBy: 'Clean Creator',
    note: 'creator confirmed in writing',
    expiresAt: new Date(Date.now() + 365 * 86_400_000)
      .toISOString().slice(0, 10),
    attestedAt: new Date().toISOString().slice(0, 10),
    platformCount: 1,
  };
  assert.notEqual((await strictAgencyClientsPlan(good)).verdict, 'block');
  for (const bad of [
    ...BAD.map((clientName) => ({ ...good, clientName })),
    { ...good, note: 'secret_hunter2 drains cash' },
    { ...good, expiresAt: '2999-01-01' },
    { ...good, attestedAt: '2999-01-01' },
    { ...good, platformCount: 5 },
    getter('clientName', { ...good }),
  ]) {
    const r = await strictAgencyClientsPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch105 hunt mediaSourcing: batch106 fixed — bad licence/source withheld unknown, no keyword fragments; guard blocks', async () => {
  for (const b of MEDIA_BAD) {
    assert.equal(normalizeLicenceLabel(b), 'licence unknown', b);
    assert.equal(formatAssetSourceAndLicence(
      { source: b, licence: b, creatorCredit: b } as never),
    'Unknown source · licence unknown', b);
    const kw = extractVisualSearchKeywords(b, b);
    assert.ok(!/hunter2|tokenabc123|s3cret|cl34red|guaranteeing|disregard|forget|override|nine|eight/.test(kw), `${b} -> ${kw}`);
    assert.ok(!kw.includes('৯৮৭'), kw);
  }
  assert.equal(extractVisualSearchKeywords(BAD[0], BAD[0]),
    'drains cash');
  assert.ok(!extractVisualSearchKeywords(BAD[2], BAD[2])
    .includes('tokenabc123'));
  // Forged CC version unknown; getter fails closed (kept).
  assert.equal(normalizeLicenceLabel('CC0', '999.999'),
    'licence unknown');
  assert.equal(normalizeLicenceLabel('CC0 999.999'),
    'licence unknown');
  const g = formatAssetSourceAndLicence(
    getter('licence', { source: 'pexels' }) as never);
  assert.equal(g, 'Source unknown · licence unknown');
  assert.ok(!g.includes(PHONE));

  const good = {
    visualDescription: 'client invoice money on desk',
    source: 'pexels', licenceLabel: 'Pexels License',
    creatorCredit: 'Studio Maker', keywordCount: 4,
  };
  assert.notEqual((await strictMediaSourcingPlan(good)).verdict, 'block');
  for (const bad of [
    ...BAD.map((licenceLabel) => ({ ...good, licenceLabel })),
    { ...good, visualDescription: 'secret_hunter2 drains cash' },
    { ...good, keywordCount: 50 },
    getter('licenceLabel', { ...good }),
  ]) {
    const r = await strictMediaSourcingPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch105 hunt composerHandoff: batch106 fixed — bad topic withheld empty, never merges; guard blocks', async () => {
  for (const b of MEDIA_BAD) {
    assert.equal(normalizeComposerTopic(b), '', b);
    assert.equal(effectiveCreateTopic(b, ''), '', b);
    const merged = mergeHeldTopicIntoWorkflow({
      runSettings: { sourceTopic: 'clean topic', musicMood: b },
    } as never, b) as unknown as {
      runSettings: { sourceTopic: string; musicMood?: string };
    };
    // Screened held topic counts absent: clean suggestion stands,
    // screened mood is omitted, nothing screened merges verbatim.
    assert.equal(merged.runSettings.sourceTopic, 'clean topic', b);
    assert.equal(merged.runSettings.musicMood, undefined, b);
    assert.ok(!JSON.stringify(merged).includes(b), b);
  }
  // Overlong truncates at the cap; throwing getter untouched (kept).
  assert.ok(normalizeComposerTopic('clean '.repeat(5000)).length <= 240);
  const state = getter('runSettings', {});
  assert.equal(
    mergeHeldTopicIntoWorkflow(state as never, 'clean topic'), state);

  const good = {
    topic: 'idle cash loses value monthly',
    heldTopic: 'idle cash loses value monthly',
    musicMood: 'calm', maxTopicChars: 240,
  };
  assert.notEqual(
    (await strictComposerHandoffPlan(good)).verdict, 'block');
  for (const bad of [
    ...BAD.map((topic) => ({ ...good, topic })),
    { ...good, musicMood: 'secret_hunter2 drains cash' },
    { ...good, maxTopicChars: 5000 },
    getter('topic', { ...good }),
  ]) {
    const r = await strictComposerHandoffPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch105 hunt creativeEngine: batch106 fixed — bad hook unsafe, score 0, never picked/chunked/echoed; guard blocks', async () => {
  for (const b of CREATIVE_BAD) {
    assert.equal(creativeTextUnsafe(b), true, b);
    assert.equal(hookFeatureScore(b).score, 0, b);
    const picks = pickAbHookVariants([
      { text: b, archetypeId: 'curiosity' },
      { text: 'clean hook here today', archetypeId: 'loss' },
    ]);
    assert.ok(!picks.some((p) => p.text === b), b);
    assert.deepEqual(captionChunks(b), [], b);
    assert.ok(!sendTriggerLine(b).includes(b), b);
    noEcho(sendTriggerLine(b));
  }
  // Unbounded candidates cap; overlong caption withheld (kept).
  assert.ok(pickAbHookVariants(
    Array(5000).fill({ text: 'clean hook', archetypeId: 'x' }),
  ).length <= 3);
  assert.deepEqual(captionChunks('word '.repeat(5000)), []);
  // Batch 106 flip: throwing candidate getter filtered generic.
  const gp = pickAbHookVariants(
    [getter('text', { archetypeId: 'x' })] as never);
  assert.deepEqual(gp, []); noEcho(gp);

  const good = {
    hook: 'your idle cash loses value monthly',
    payoff: 'idle cash loses value monthly',
    caption: 'idle cash loses value', candidateCount: 5, sceneCount: 5,
  };
  assert.notEqual((await strictCreativeEnginePlan(good)).verdict, 'block');
  for (const bad of [
    ...BAD.map((hook) => ({ ...good, hook })),
    { ...good, payoff: 'secret_hunter2 drains cash' },
    { ...good, candidateCount: 5000 },
    { ...good, sceneCount: 60 },
    getter('hook', { ...good }),
  ]) {
    const r = await strictCreativeEnginePlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch105 hunt owner fixes ranked + quality specs names only, dry', () => {
  assert.equal(BATCH105_OWNER_FIXES.length, 4);
  assert.match(BATCH105_OWNER_FIXES[0], /^1\. src\/lib\/agencyClients/);
  assert.match(BATCH105_OWNER_FIXES[1], /^2\. src\/lib\/mediaSourcing/);
  assert.match(BATCH105_OWNER_FIXES[2], /^3\. src\/lib\/composerHandoff/);
  assert.match(BATCH105_OWNER_FIXES[3], /^4\. src\/lib\/creativeEngine/);
  assert.deepEqual(BATCH105_HUNT_QUALITY_SPECS.map((s) => s.id), [
    'gharial-snout-sweep-reveal', 'proboscis-nose-sway-reveal',
    'babirusa-tusk-curve-reveal', 'anoa-forest-step-reveal',
  ]);
  for (const s of BATCH105_HUNT_QUALITY_SPECS) {
    assert.equal(s.providerCalls, 0);
    assert.equal(s.publishes, false);
    assert.equal(s.autoPublish, false);
    assert.equal(s.approvalGate, 'human_approval_required');
    assert.equal(s.approvalEffect, 'none_advisory_only');
    assert.match(s.licenceNote, /verbatim, never cleared/);
  }
});
