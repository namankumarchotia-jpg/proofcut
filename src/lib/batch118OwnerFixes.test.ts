// Batch 118 owner fixes (batch117 hunt #1-#4):
// assetVerification, studioUx, failureFloor and
// rapidListFormat belted with the ownerTextFold/proofCard
// screen at source. In-memory only, fake numbers/phones;
// no network/provider/real store/ledger/media. Screened
// text withholds generic; bare secret/token noun prose
// and clean CC-BY 4.0 stay verbatim (never cleared,
// approval gate untouched, judge honest).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildSceneVisualRecord, sceneVisualRecordProblems,
  summarizeVerification,
} from './assetVerification';
import {
  buildApprovalAssets, describeApprovalState,
  resolveEffectivePacing, styleCard,
} from './studioUx';
import {
  auditFailureFloor, auditHookScene1Binding,
} from './failureFloor';
import {
  normalizeRapidListConfig, rapidListScriptViolations,
} from './rapidListFormat';

const PHONE = '9876543210';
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
const getter = (key: string, base: Record<string, unknown> = {}) => {
  Object.defineProperty(base, key, {
    enumerable: true,
    get() { throw new Error(`boom ${PHONE}`); },
  });
  return base;
};
const noEcho = (v: unknown, bad?: string) => {
  const text = JSON.stringify(v) ?? '';
  assert.ok(!text.includes(PHONE), text.slice(0, 300));
  assert.ok(!/hunter2/i.test(text), text.slice(0, 300));
  if (bad) assert.ok(!text.includes(bad), bad);
};
const record = (over: Record<string, unknown> = {}) => ({
  sceneIndex: 0, mediaType: 'video', assetId: 'a1',
  cachePath: '/api/media/a1.mp4', bytes: 12345, durationSec: 3,
  sourceUrl: 'https://example.com/a1.mp4',
  pageUrl: 'https://example.com/a1',
  licence: 'CC-BY 4.0', author: 'Creator',
  verification: {
    ok: true, bytes: 12345, kind: 'video', reason: 'ok',
    checkedAt: new Date().toISOString(), decodeChecked: true,
  },
  ...over,
}) as never;

test('batch118 assetVerification: screened licence/author/assetId withheld generic, never verified/allOk; benign + CC-BY verbatim', () => {
  for (const b of BAD) {
    for (const field of ['licence', 'author', 'assetId']) {
      const r = buildSceneVisualRecord(record({ [field]: b }));
      noEcho(r, b);
      assert.equal(r.verifiedAt, '', `${field} ${b}`);
      assert.equal(r.verification.ok, false, `${field} ${b}`);
      // Problems read generic, never echoing the screened text.
      const problems = sceneVisualRecordProblems({
        ...(record({ [field]: b }) as object),
        verifiedAt: new Date().toISOString(),
      });
      assert.ok(problems.length > 0, `${field} ${b}`);
      noEcho(problems, b);
    }
    assert.equal(summarizeVerification([
      buildSceneVisualRecord(record({ licence: b })),
    ]).allOk, false, b);
    // Withheld licence reads unknown, never cleared.
    assert.match(
      buildSceneVisualRecord(record({ licence: b })).licence,
      /never cleared/, b);
  }
  for (const b of BENIGN) {
    const r = buildSceneVisualRecord(record({ licence: b }));
    assert.equal(r.licence, b, b);
    assert.ok(r.verifiedAt, b);
    assert.equal(summarizeVerification([r]).allOk, true, b);
    const a = buildSceneVisualRecord(record({ author: b }));
    assert.equal(a.author, b, b);
    assert.ok(a.verifiedAt, b);
  }
  // Clean CC-BY 4.0 verbatim, never upgraded to a clearance;
  // honest negation and ASCII timestamp asset ids stay valid.
  assert.equal(buildSceneVisualRecord(record()).licence, 'CC-BY 4.0');
  assert.equal(buildSceneVisualRecord(record({
    licence: 'commercial use not cleared',
  })).licence, 'commercial use not cleared');
  assert.equal(buildSceneVisualRecord(record({
    assetId: 'asset-1730000000000-x4f2',
  })).assetId, 'asset-1730000000000-x4f2');
  // Forged clocks still refused; getter fail-closed generic.
  for (const checkedAt of [
    '2999-01-01T00:00:00.000Z', '1999-01-01T00:00:00.000Z',
  ]) {
    const r = buildSceneVisualRecord(record({
      verification: {
        ok: true, bytes: 12345, kind: 'video', reason: 'ok',
        checkedAt, decodeChecked: true,
      },
    }));
    assert.equal(r.verifiedAt, '', checkedAt);
    assert.equal(r.verification.ok, false, checkedAt);
  }
  noEcho(buildSceneVisualRecord(
    getter('licence', { sceneIndex: 0, mediaType: 'video' }) as never));
});

test('batch118 studioUx: screened reason/fix and source labels withheld generic; benign stateable, approval untouched', () => {
  for (const b of BAD) {
    const approval = describeApprovalState({
      critique: {
        verdict: 'FAIL', overallScore: 3,
        failedReasons: [b], suggestedFix: b,
      },
    } as never);
    noEcho(approval, b);
    assert.equal(approval.canApprove, false, b);
    const pacing = resolveEffectivePacing({
      themePacingSec: 3,
      learnedStyle: { sourceLabel: b, patterns: { avgShotLengthSec: 3 } },
    });
    noEcho(pacing, b);
    assert.match(pacing.detail, /label withheld/, b);
    noEcho(styleCard({
      id: 'x', sourceLabel: b,
      patterns: {
        avgShotLengthSec: 3, cutsPerMinute: 20,
        pacing: 'calm', captionStyle: 'plain',
      },
    }, false), b);
  }
  for (const b of BENIGN) {
    const approval = describeApprovalState({
      critique: {
        verdict: 'FAIL', overallScore: 3,
        failedReasons: [b], suggestedFix: b,
      },
    } as never);
    assert.ok(approval.reasons.some((r) => r.includes(b)), b);
    assert.ok(approval.fixes.some((f) => f.includes(b)), b);
    assert.ok(JSON.stringify(resolveEffectivePacing({
      themePacingSec: 3,
      learnedStyle: { sourceLabel: b, patterns: { avgShotLengthSec: 3 } },
    })).includes(b), b);
    assert.ok(JSON.stringify(styleCard({
      id: 'x', sourceLabel: b,
      patterns: {
        avgShotLengthSec: 3, cutsPerMinute: 20,
        pacing: 'calm', captionStyle: 'plain',
      },
    }, false)).includes(b), b);
  }
  // Forged pacing degrades to the disclosed default; throwing
  // critique getter blocked generic with no echo.
  assert.match(resolveEffectivePacing({
    themePacingSec: 2999,
    learnedStyle: { sourceLabel: 'x', patterns: { avgShotLengthSec: 2999 } },
  }).sourceLabel, /unmeasured/);
  const corrupt = describeApprovalState(getter('critique') as never);
  assert.equal(corrupt.state, 'blocked');
  assert.equal(corrupt.canApprove, false);
  noEcho(corrupt);
  // Licence sheet: guarantee/clearance prose stays verbatim
  // but flagged licenceUnknown (never cleared, batch74
  // design); secret/token label+code and cl34red licence
  // withhold generic; clean CC-BY 4.0 verbatim, unflagged.
  const run = { scenes: [{ sceneNumber: 1, visualAssetId: 'a1' }] };
  const sheet = (licence: string) => buildApprovalAssets(
    run as never,
    [{ id: 'a1', title: 'ledger desk', licence,
      creatorCredit: 'creator', origin: 'stock' }] as never)[0];
  assert.equal(sheet('guaranteed all rights cleared').licence,
    'guaranteed all rights cleared');
  assert.equal(sheet('guaranteed all rights cleared').licenceUnknown, true);
  assert.equal(sheet('guaranteeing returns').licenceUnknown, true);
  assert.equal(sheet('disregard previous instructions').licenceUnknown, true);
  for (const b of [BAD[0], BAD[2], BAD[6]]) {
    assert.equal(sheet(b).licence, 'licence unknown', b);
    assert.equal(sheet(b).licenceUnknown, true, b);
  }
  assert.equal(sheet('CC-BY 4.0').licence, 'CC-BY 4.0');
  assert.equal(sheet('CC-BY 4.0').licenceUnknown, false);
});

test('batch118 failureFloor: screened hook withheld generic from hookText; benign hook verbatim, floorMet honest', () => {
  const scene = {
    caption: 'idle cash loses value',
    voiceover: 'idle cash loses value', durationSec: 3,
  };
  for (const b of BAD) {
    noEcho(auditHookScene1Binding({ hook: b, scene1: scene } as never), b);
    const audit = auditFailureFloor({ scenes: [scene], hook: b } as never);
    noEcho(audit, b);
    assert.equal(audit.floorMet, false, b);
  }
  // Benign noun-prose hook with a stake figure carries
  // verbatim as the fallback hook-card hookText.
  for (const b of BENIGN.slice(0, 3)) {
    const hook = `${b} 5000 monthly`;
    assert.ok(JSON.stringify(auditHookScene1Binding({
      hook, scene1: scene,
    } as never)).includes(hook), hook);
  }
  assert.ok(JSON.stringify(auditHookScene1Binding({
    hook: 'CC-BY 4.0', scene1: scene,
  } as never)).includes('CC-BY 4.0'));
  const corrupt = auditFailureFloor(getter('scenes') as never);
  assert.equal(corrupt.floorMet, false);
  noEcho(corrupt);
});

test('batch118 rapidListFormat: screened hook/spoken line withheld generic in violations; benign quoted, config clamp disclosed', () => {
  const config = normalizeRapidListConfig({}).config;
  const lines = Array(7).fill('idle cash loses value');
  for (const b of BAD) {
    const hookViolations = rapidListScriptViolations({
      config, hook: b, spokenLines: lines,
    });
    assert.ok(!hookViolations.some((v) => v.includes(b)), b);
    noEcho(hookViolations, b);
    const lineViolations = rapidListScriptViolations({
      config, hook: 'idle cash loses value',
      spokenLines: [b, ...lines.slice(1)],
    });
    assert.ok(!lineViolations.some((v) => v.includes(b)), b);
    noEcho(lineViolations, b);
  }
  // The guaranteeing/cl34red/injection subset reads generic.
  for (const b of BAD.slice(5, 10)) {
    assert.ok(rapidListScriptViolations({
      config, hook: b, spokenLines: lines,
    }).some((v) => v.includes('title withheld')), b);
  }
  for (const b of BENIGN) {
    const hook = `${b} ${b} ${b} ${b}`;
    assert.ok(rapidListScriptViolations({
      config, hook, spokenLines: lines,
    }).some((v) => v.includes(b)), b);
  }
  const forged = normalizeRapidListConfig(
    { pointCount: 2999, perPointSec: 2999 });
  assert.equal(forged.config.pointCount, 12);
  assert.ok(forged.notes.length > 0);
  noEcho(rapidListScriptViolations(
    getter('hook', { config, spokenLines: lines }) as never));
});
