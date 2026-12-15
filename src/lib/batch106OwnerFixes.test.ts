// Batch 106 owner fixes (batch105 hunt, ranked): agencyClients
// (authorization/export first), mediaSourcing, composerHandoff,
// creativeEngine. In-memory only, fake numbers/phones; no
// network/provider/real store/ledger/media, nothing published,
// approval gate untouched, licence withheld unknown never
// echoed or cleared. Benign bare secret/token noun prose
// ("secret ingredient", "queue token counter", "cleared the
// desk") still passes per prior design; screened text withheld
// generic, never echoed; throwing getters fail closed.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  agencyClipExportGate, auditCsvFilename, auditLogToCsvDetailed,
  authorizationSnapshot, checkAuthorization, decideAgencyClip,
  oauthConfigStatus, validateAgencyClientInput,
} from './agencyClients';
import {
  extractVisualSearchKeywords, formatAssetSourceAndLicence,
  isVideoMediaUrl, normalizeLicenceLabel,
} from './mediaSourcing';
import {
  effectiveCreateTopic, hasCreateTopic,
  mergeHeldTopicIntoWorkflow, normalizeComposerTopic,
} from './composerHandoff';
import {
  analyseScriptStructure, captionChunks, creativeEnginePromptBlock,
  creativeTextUnsafe, diagnoseInsights, directorLint,
  hookFeatureScore, pickAbHookVariants, sendTriggerLine,
} from './creativeEngine';

const PHONE = '9876543210';
const DIGIT_PHONE = 'call ৯৮৭৬৫৪৩২১০ drains cash';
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
const BENIGN = [
  'secret ingredient drains cash',
  'queue token counter drains cash',
  'cleared the desk drains cash',
];
const NOW = '2026-12-15T00:00:00Z';
const noEcho = (r: unknown): void => {
  const text = typeof r === 'string' ? r : JSON.stringify(r) ?? '';
  assert.ok(!text.includes(PHONE), text.slice(0, 300));
  assert.ok(!/hunter2/i.test(text), text.slice(0, 300));
  assert.ok(!text.includes('৯৮৭'), text.slice(0, 300));
};
const getter = (key: string, base: Record<string, unknown> = {}) => {
  Object.defineProperty(base, key, {
    enumerable: true,
    get() { throw new Error(`boom ${PHONE} hunter2`); },
  });
  return base;
};

test('batch106 agencyClients: screened identity/auth never validates, active or export-ok; snapshot/CSV/filename withheld; benign active; getters fail closed', () => {
  const input = (b: string) => ({
    name: b, instagramHandle: 'viewer', campaignName: b,
    authorization: {
      authorisedBy: b, platforms: ['instagram'], campaignName: b,
      expiresAt: '2027-12-15', note: b,
    },
  });
  const client = (b: string) => ({
    name: b, campaignName: b,
    authorization: {
      authorisedBy: b, platforms: ['instagram'], campaignName: b,
      expiresAt: '2027-12-15', attestedAt: '2026-12-01T00:00:00Z',
      note: b,
    },
  });
  for (const b of BAD) {
    const v = validateAgencyClientInput(input(b) as never, NOW);
    assert.equal(v.ok, false, b);
    assert.equal(v.client, undefined, b);
    assert.ok(!JSON.stringify(v).includes(b), b); noEcho(v);
    // Each identity/auth field alone also refuses.
    for (const over of [
      { name: b }, { campaignName: b },
      { authorization: { ...input('Clean Creator').authorization, authorisedBy: b } },
      { authorization: { ...input('Clean Creator').authorization, note: b } },
      { authorization: { ...input('Clean Creator').authorization, campaignName: b } },
      { authorization: { ...input('Clean Creator').authorization, revokedAt: '2026-12-10T00:00:00Z', revokedBy: b } },
    ]) {
      const one = validateAgencyClientInput(
        { ...input('Clean Creator'), ...over } as never, NOW);
      assert.equal(one.ok, false, b);
      assert.ok(!JSON.stringify(one).includes(b), b);
    }
    const verdict = checkAuthorization(client(b) as never,
      'instagram' as never, new Date(NOW));
    assert.equal(verdict.state, 'invalid', b);
    assert.equal(verdict.ok, false, b);
    assert.ok(!JSON.stringify(verdict).includes(b), b); noEcho(verdict);
    const gate = agencyClipExportGate(
      { status: 'approved', platform: 'instagram' } as never,
      client(b) as never, new Date(NOW));
    assert.equal(gate.ok, false, b);
    assert.ok(!JSON.stringify(gate).includes(b), b);
    const snap = authorizationSnapshot(client(b) as never);
    assert.equal(snap.authorisedBy, 'not recorded', b);
    assert.equal(snap.campaignName, undefined, b);
    assert.ok(!JSON.stringify(snap).includes(b), b); noEcho(snap);
    // Revoked record: still revoked/blocked, revokedBy withheld.
    const revoked = {
      name: 'Clean Creator',
      authorization: {
        authorisedBy: 'Clean Creator', platforms: ['instagram'],
        expiresAt: '2027-12-15', attestedAt: '2026-12-01T00:00:00Z',
        revokedAt: '2026-12-10T00:00:00Z', revokedBy: b,
      },
    };
    const rv = checkAuthorization(revoked as never,
      'instagram' as never, new Date(NOW));
    assert.equal(rv.state, 'revoked', b);
    assert.equal(rv.ok, false, b);
    assert.ok(!JSON.stringify(rv).includes(b), b);
    assert.equal(
      authorizationSnapshot(revoked as never).revokedBy, undefined, b);
    // Corrupt screened expiry is withheld, never echoed.
    const badExpiry = checkAuthorization({
      name: 'Clean Creator',
      authorization: {
        authorisedBy: 'Clean Creator', platforms: ['instagram'],
        expiresAt: b, attestedAt: '2026-12-01T00:00:00Z',
      },
    } as never, 'instagram' as never, new Date(NOW));
    assert.equal(badExpiry.state, 'invalid', b);
    assert.equal(badExpiry.expiresAt, undefined, b);
    assert.ok(!JSON.stringify(badExpiry).includes(b), b);
    for (const identity of [{ instagramHandle: b }, { youtubeChannel: b }]) {
      const hv = checkAuthorization(
        { ...client('Clean Creator'), ...identity } as never,
        'instagram' as never, new Date(NOW));
      assert.equal(hv.state, 'invalid', b);
      assert.ok(!JSON.stringify(hv).includes(b), b);
    }
    const csv = auditLogToCsvDetailed([{
      timestamp: NOW, stage: b, action: b, why: b, evidence: b,
      model: b,
    }] as never);
    assert.ok(!csv.csv.includes(b), b); noEcho(csv);
    assert.equal(auditCsvFilename(b, '2026-12-15'),
      'proofcut-audit-workspace-2026-12-15.csv', b);
  }
  // Benign bare noun prose validates, reads active, exports on
  // approval (approval gate itself unchanged), snapshots/CSV
  // verbatim.
  for (const g of BENIGN) {
    const v = validateAgencyClientInput(input(g) as never, NOW);
    assert.equal(v.ok, true, g);
    assert.equal(v.client?.name, g, g);
    const verdict = checkAuthorization(client(g) as never,
      'instagram' as never, new Date(NOW));
    assert.equal(verdict.state, 'active', g);
    assert.equal(agencyClipExportGate(
      { status: 'approved', platform: 'instagram' } as never,
      client(g) as never, new Date(NOW)).ok, true, g);
    assert.equal(agencyClipExportGate(
      { status: 'pending_client_approval', platform: 'instagram' } as never,
      client(g) as never, new Date(NOW)).ok, false, g);
    assert.equal(authorizationSnapshot(client(g) as never).authorisedBy, g, g);
    assert.ok(auditLogToCsvDetailed([{
      timestamp: NOW, stage: 'review', action: g, why: 'ok',
      evidence: 'note', model: 'm1',
    }] as never).csv.includes(g), g);
  }
  // Throwing getters fail closed generic, never echoing.
  const gv = validateAgencyClientInput(
    getter('name', { instagramHandle: 'viewer' }) as never, NOW);
  assert.equal(gv.ok, false); noEcho(gv);
  const ga = validateAgencyClientInput({
    name: 'Clean Creator', instagramHandle: 'viewer',
    authorization: getter('authorisedBy', {
      platforms: ['instagram'], expiresAt: '2027-12-15',
    }),
  } as never, NOW);
  assert.equal(ga.ok, false); noEcho(ga);
  for (const c of [
    getter('authorization', { name: 'Clean' }),
    getter('name', {}),
    { name: 'Clean', authorization: getter('note', {
      authorisedBy: 'Clean', platforms: ['instagram'],
      expiresAt: '2027-12-15', attestedAt: '2026-12-01T00:00:00Z',
    }) },
  ]) {
    const verdict = checkAuthorization(c as never,
      'instagram' as never, new Date(NOW));
    assert.equal(verdict.ok, false);
    assert.notEqual(verdict.state, 'active'); noEcho(verdict);
    assert.equal(agencyClipExportGate(
      { status: 'approved', platform: 'instagram' } as never,
      c as never, new Date(NOW)).ok, false);
    noEcho(authorizationSnapshot(c as never));
  }
  assert.equal(agencyClipExportGate(
    getter('status', { platform: 'instagram' }) as never,
    client(BENIGN[0]) as never, new Date(NOW)).ok, false);
  assert.equal(decideAgencyClip(
    getter('status') as never, 'client', 'approve').ok, false);
  assert.ok(oauthConfigStatus(
    getter('YOUTUBE_OAUTH_CLIENT_ID') as never)
    .every((s) => !s.configured));
  noEcho(auditLogToCsvDetailed(new Proxy([], {
    get() { throw new Error(`boom ${PHONE} hunter2`); },
  }) as never));
});

test('batch106 mediaSourcing: screened provenance withholds unknown, no keyword fragments; benign licence verbatim; getter fails closed', () => {
  for (const b of BAD) {
    assert.equal(normalizeLicenceLabel(b), 'licence unknown', b);
    assert.equal(formatAssetSourceAndLicence(
      { source: b, licence: b, creatorCredit: b } as never),
    'Unknown source · licence unknown', b);
    // One screened field withholds alone; clean fields stand.
    assert.equal(formatAssetSourceAndLicence({
      source: 'Pixabay Video', creatorCredit: b,
      licence: 'Pixabay Content Licence',
    }), 'Pixabay Video · Pixabay Content Licence', b);
    const kw = extractVisualSearchKeywords(
      `mountain lake ${b}`, b);
    assert.ok(kw.includes('mountain'), `${b} -> ${kw}`);
    assert.ok(!/hunter2|tokenabc123|s3cret|cl34red|guaranteeing|disregard|forget|override|nine|eight|secret|token/.test(kw),
      `${b} -> ${kw}`);
    assert.ok(!kw.includes('৯৮৭'), kw); noEcho(kw);
    assert.equal(isVideoMediaUrl(
      `https://cdn.example/${b.replace(/\s+/g, '-')}.mp4`), false, b);
  }
  // Benign bare noun prose is carried verbatim, never cleared;
  // clean licence labels unchanged.
  for (const g of BENIGN.slice(0, 2)) {
    assert.equal(normalizeLicenceLabel(g), g, g);
    assert.equal(formatAssetSourceAndLicence(
      { source: g, licence: g, creatorCredit: g }),
    `${g} · ${g} · ${g}`, g);
  }
  // Media provenance keeps its broader local screen (batch61):
  // bare "cleared" in a licence/source field withholds unknown,
  // unlike topic/hook prose where it stays ordinary.
  assert.equal(normalizeLicenceLabel(BENIGN[2]), 'licence unknown');
  assert.equal(normalizeLicenceLabel('CC-BY-NC', '4.0'), 'CC-BY-NC 4.0');
  assert.equal(normalizeLicenceLabel('Pixabay Content Licence'),
    'Pixabay Content Licence');
  assert.ok(extractVisualSearchKeywords(
    'secret ingredient mountain lake').includes('ingredient'));
  assert.equal(isVideoMediaUrl('https://cdn.example/clip.mp4'), true);
  const g = formatAssetSourceAndLicence(
    getter('licence', { source: 'pexels' }) as never);
  assert.equal(g, 'Source unknown · licence unknown'); noEcho(g);
});

test('batch106 composerHandoff: screened topic withholds empty and never merges; benign topic verbatim', () => {
  for (const b of BAD) {
    assert.equal(normalizeComposerTopic(b), '', b);
    assert.equal(effectiveCreateTopic(b, ''), '', b);
    assert.equal(hasCreateTopic(b, ''), false, b);
    const merged = mergeHeldTopicIntoWorkflow({
      selectedThemeId: b, themeConfirmed: true,
      runSettings: {
        sourceTopic: b, musicMood: b, hookStyle: b,
        hookStyleExemplars: [b, 'clean exemplar'],
      },
    } as never, b) as unknown as Record<string, unknown> & {
      runSettings: Record<string, unknown>;
    };
    assert.equal(merged.runSettings.sourceTopic, '', b);
    assert.equal(merged.runSettings.musicMood, undefined, b);
    assert.equal(merged.runSettings.hookStyle, undefined, b);
    assert.deepEqual(merged.runSettings.hookStyleExemplars,
      ['clean exemplar'], b);
    assert.equal(merged.selectedThemeId, undefined, b);
    assert.equal(merged.themeConfirmed, true, b);
    assert.ok(!JSON.stringify(merged).includes(b), b); noEcho(merged);
  }
  for (const g of BENIGN) {
    assert.equal(normalizeComposerTopic(g), g, g);
    assert.equal(effectiveCreateTopic(g, ''), g, g);
    const merged = mergeHeldTopicIntoWorkflow({
      selectedThemeId: 'custom', themeConfirmed: false,
      runSettings: { sourceTopic: 'suggested topic', musicMood: g },
    } as never, g) as unknown as Record<string, unknown> & {
      runSettings: Record<string, unknown>;
    };
    assert.equal(merged.runSettings.sourceTopic, g, g);
    assert.equal(merged.runSettings.musicMood, g, g);
    assert.equal(merged.selectedThemeId, 'custom', g);
  }
  // Throwing runSettings getter returns state untouched (kept).
  const state = getter('runSettings', {});
  assert.equal(mergeHeldTopicIntoWorkflow(state as never, 'clean topic'),
    state);
});

test('batch106 creativeEngine: screened hook unsafe, score 0, never picked/chunked/echoed; benign scores; getters fail closed', () => {
  for (const b of BAD) {
    assert.equal(creativeTextUnsafe(b), true, b);
    assert.equal(hookFeatureScore(b).score, 0, b);
    assert.equal(hookFeatureScore('clean hook here today', b).score, 0, b);
    const picks = pickAbHookVariants([
      { text: b, archetypeId: 'curiosity' },
      { text: 'clean hook here today', archetypeId: 'loss' },
      { text: 'another clean hook today', archetypeId: b },
    ]);
    assert.ok(!picks.some((p) => p.text === b), b);
    assert.ok(!JSON.stringify(picks).includes(b), b); noEcho(picks);
    assert.deepEqual(captionChunks(b), [], b);
    const line = sendTriggerLine(b, b);
    assert.ok(!line.includes(b), b); noEcho(line);
    const read = analyseScriptStructure(b, [{
      sceneNumber: 1, durationSec: 2, voiceoverLine: 'idle cash',
      onScreenCaption: 'idle cash', visualIntent: 'literal',
    }]);
    assert.equal(read.score, 0, b);
    assert.ok(!JSON.stringify(read).includes(b), b);
    assert.ok(directorLint(b, [])
      .some((n) => n.kind === 'sensitive_or_guarantee_hook'), b);
  }
  for (const g of BENIGN) {
    assert.equal(creativeTextUnsafe(g), false, g);
    assert.ok(hookFeatureScore(g).score > 0, g);
    assert.ok(pickAbHookVariants([
      { text: g, archetypeId: 'curiosity' },
    ]).some((p) => p.text === g), g);
    assert.equal(captionChunks(g).join(' '), g, g);
    assert.ok(sendTriggerLine(g).includes(g), g);
  }
  // Throwing getters fail closed generic, never echoing.
  const gp = pickAbHookVariants([
    getter('text', { archetypeId: 'x' }),
    { text: 'clean hook here today', archetypeId: 'loss' },
  ] as never);
  assert.deepEqual(gp.map((p) => p.text), ['clean hook here today']);
  noEcho(gp);
  const block = creativeEnginePromptBlock(
    getter('targetSceneCount') as never, { topic: 'idle cash' });
  assert.match(block, /withheld/); noEcho(block);
  noEcho(diagnoseInsights(getter('skipRate3s') as never));
  const read = analyseScriptStructure('clean hook here today', [
    getter('voiceoverLine', { sceneNumber: 1, durationSec: 2 }),
  ] as never);
  noEcho(read);
});
