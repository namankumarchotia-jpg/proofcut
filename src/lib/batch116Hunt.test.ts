// Batch 116 hunt (part 3) — strict guards fail-closed.
// In-memory only, fake numbers/phones; no network,
// provider, real store/ledger/media. Batch 117 flipped
// the hunt defect pins to the fixed owner behaviour
// (screened text withheld generic at source, forged Pass
// never all-pass, pre-2020 expiry blocked, throwing
// getters fail closed generic); guard assertions kept.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BATCH116_HUNT_QUALITY_SPECS, BATCH116_OWNER_FIXES,
  strictFigmaUiPlan, strictRepairAllocationPlan,
  strictSoundPlanAuditPlan, strictThemeSystemPlan,
} from './batch116HuntOptions';
import { validateCustomTheme } from './themeSystem';
import {
  authorizationTimeline, confidenceRows, confidenceSummary,
  filterCommands, sortDraftWall,
} from './figmaUi';
import { auditSoundPlan } from './soundPlanAudit';
import { createRepairAllocator } from './repairAllocation';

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
// Batch 117 flip: every owner now withholds the full
// screened set (previously themeSystem echoed 10, figmaUi
// 10, soundPlanAudit 6, repairAllocation 5).
const THEME_BAD = BAD;
const FIGMA_BAD = BAD;
const SOUND_BAD = BAD;
const REPAIR_BAD = BAD;
const BENIGN = [
  'the secret ingredient drains cash',
  'queue token counter drains cash',
  'cleared the desk drains cash',
  'CC-BY 4.0',
];
const theme = (name: string) => validateCustomTheme({
  name, primaryColor: '#112233', accentColor: '#445566',
  bgHex: '#ffffff', musicMood: name, pacingSecondsPerScene: 3,
});
const sound = (bgmLicenceNote: string) => auditSoundPlan({
  hasBgm: true, bpm: 70, mood: 'calm', hasVoice: true,
  duckGain: 0.07, sceneCount: 5, soundCueCount: 5,
  bgmLicenceNote,
} as never);

test('batch116 hunt themeSystem: bad name/mood withheld (batch117 flip); guard blocks, benign passes', async () => {
  for (const b of THEME_BAD) {
    const r = theme(b);
    assert.equal(r.ok, false, b);
    assert.ok(!JSON.stringify(r).includes(b), b);
  }
  // Oversize and forged pacing refused; throwing name
  // getter fails closed generic, never throws echoing.
  assert.equal(theme('x'.repeat(5000)).ok, false);
  assert.equal(validateCustomTheme({
    name: 'Calm', primaryColor: '#112233', accentColor: '#445566',
    bgHex: '#ffffff', musicMood: 'calm', pacingSecondsPerScene: 2999,
  }).ok, false);
  const getterTheme = validateCustomTheme(getter('name', {
    primaryColor: '#112233', accentColor: '#445566',
    bgHex: '#ffffff', musicMood: 'calm', pacingSecondsPerScene: 3,
  }) as never);
  assert.equal(getterTheme.ok, false);
  assert.ok(!JSON.stringify(getterTheme).includes(PHONE));

  const good = {
    name: 'idle cash', musicMood: 'calm',
    primaryColor: '#112233', pacingSecondsPerScene: 3,
  };
  assert.notEqual((await strictThemeSystemPlan(good)).verdict, 'block');
  for (const name of BENIGN) {
    assert.notEqual((await strictThemeSystemPlan(
      { ...good, name })).verdict, 'block', name);
  }
  for (const bad of [
    ...BAD.map((name) => ({ ...good, name })),
    { ...good, pacingSecondsPerScene: 2999 },
    getter('name', { ...good }),
  ]) {
    const r = await strictThemeSystemPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch116 hunt figmaUi: bad rows/authoriser/commands withheld, forged Pass blocked, 1999 expiry blocked (batch117 flip); guard blocks, benign passes', async () => {
  for (const b of FIGMA_BAD) {
    assert.ok(!JSON.stringify(confidenceRows(
      [{ label: b, status: 'pass', detail: b }] as never)).includes(b), b);
    assert.ok(!JSON.stringify(authorizationTimeline({
      hasAuthorization: true, authorizationValid: true,
      authorisedBy: b, expiresAt: '2027-01-01',
    })).includes(b), b);
    assert.ok(!JSON.stringify(filterCommands(
      [{ id: 'a', group: 'Create', label: b, hint: b }] as never,
      '')).includes(b), b);
    assert.ok(!JSON.stringify(sortDraftWall(
      [{ id: 'x', title: b, kind: 'Draft', statusLabel: 'Ready', blocked: false }] as never,
    )).includes(b), b);
  }
  assert.doesNotMatch(confidenceSummary(
    [{ label: BAD[0], detail: BAD[0], state: 'Pass' }] as never,
  ), /All checks pass/);
  assert.equal(authorizationTimeline({
    hasAuthorization: true, authorizationValid: true,
    authorisedBy: 'Creator', expiresAt: '1999-01-01',
  })[0].state, 'blocked');
  // Honest notes: spelled/digit-script phone withheld,
  // 2999 expiry blocked, command list bounded at 200,
  // throwing getter fail-closed generic.
  for (const b of [BAD[10], DIGIT_PHONE]) {
    assert.ok(!JSON.stringify(confidenceRows(
      [{ label: b, status: 'pass', detail: b }] as never)).includes(b), b);
  }
  assert.equal(authorizationTimeline({
    hasAuthorization: true, authorizationValid: true,
    authorisedBy: 'Creator', expiresAt: '2999-01-01',
  })[0].state, 'blocked');
  assert.equal(filterCommands(Array.from({ length: 500 }, (_, i) => ({
    id: `c${i}`, group: 'Create' as const, label: 'Make reel', hint: 'h',
  })), '').length, 200);
  assert.ok(!JSON.stringify(confidenceRows(
    [getter('label', { status: 'pass', detail: 'd' })] as never,
  )).includes(PHONE));

  const good = {
    label: 'idle cash', detail: 'idle cash loses value',
    authorisedBy: 'Creator',
    expiresAt: new Date(Date.now() + 86400_000).toISOString(),
    checkCount: 3,
  };
  assert.notEqual((await strictFigmaUiPlan(good)).verdict, 'block');
  for (const label of BENIGN) {
    assert.notEqual((await strictFigmaUiPlan(
      { ...good, label })).verdict, 'block', label);
  }
  for (const bad of [
    ...BAD.map((label) => ({ ...good, label })),
    { ...good, expiresAt: '2999-01-01T00:00:00.000Z' },
    { ...good, expiresAt: '1999-01-01T00:00:00.000Z' },
    { ...good, checkCount: 5000 },
    getter('label', { ...good }),
  ]) {
    const r = await strictFigmaUiPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch116 hunt soundPlanAudit: screened licence note withheld (batch117 flip); guard blocks, benign passes', async () => {
  for (const b of SOUND_BAD) {
    const r = sound(b);
    assert.equal(r.licenceNote, null, b);
    assert.equal(r.licenceCleared, false, b);
    assert.equal(r.pass, false, b);
    assert.ok(!JSON.stringify(r).includes(b), b);
  }
  // Forged BPM/counts fail, clean CC-BY 4.0 verbatim never
  // cleared; throwing licence-note getter fails the floor
  // generic, never throws echoing.
  assert.equal(auditSoundPlan({
    hasBgm: true, bpm: 2999, mood: 'calm', hasVoice: true,
    sceneCount: 999999, soundCueCount: 999999,
    bgmLicenceNote: 'CC-BY 4.0',
  } as never).pass, false);
  assert.equal(sound('CC-BY 4.0').licenceNote, 'CC-BY 4.0');
  assert.equal(sound('CC-BY 4.0').licenceCleared, false);
  const getterSound = auditSoundPlan(getter('bgmLicenceNote', {
    hasBgm: true, sceneCount: 5, soundCueCount: 5,
  }) as never);
  assert.equal(getterSound.pass, false);
  assert.equal(getterSound.licenceNote, null);
  assert.ok(!JSON.stringify(getterSound).includes(PHONE));

  const good = {
    licenceNote: 'CC-BY 4.0', mood: 'calm', bpm: 70, sceneCount: 5,
  };
  assert.notEqual((await strictSoundPlanAuditPlan(good)).verdict, 'block');
  for (const licenceNote of BENIGN) {
    assert.notEqual((await strictSoundPlanAuditPlan(
      { ...good, licenceNote })).verdict, 'block', licenceNote);
  }
  for (const bad of [
    ...BAD.map((licenceNote) => ({ ...good, licenceNote })),
    { ...good, bpm: 2999 },
    { ...good, sceneCount: 999999 },
    getter('licenceNote', { ...good }),
  ]) {
    const r = await strictSoundPlanAuditPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch116 hunt repairAllocation: screened reason/disclosure withheld (batch117 flip); guard blocks, benign passes', async () => {
  for (const b of REPAIR_BAD) {
    const a = createRepairAllocator({
      remainingInCap: () => 5,
      spendGeneration: () => ({ allowed: true, disclosure: b }),
      stanceGate: true,
    });
    a.release('stance' as never, b);
    assert.ok(!JSON.stringify(a.drainDisclosures()).includes(b), b);
    const c = createRepairAllocator({
      remainingInCap: () => 5,
      spendGeneration: () => ({ allowed: true, disclosure: b }),
      stanceGate: false,
    });
    assert.ok(!JSON.stringify(
      c.trySpend('originality' as never)).includes(b), b);
  }
  // Forged cap latches shut, throwing getter params fail
  // closed with no echo.
  for (const b of BAD) {
    const a = createRepairAllocator({
      remainingInCap: () => 5,
      spendGeneration: () => ({ allowed: true, disclosure: 'ok' }),
      stanceGate: true,
    });
    a.release('stance' as never, b);
    assert.ok(!JSON.stringify(a.drainDisclosures()).includes(b), b);
  }
  const forged = createRepairAllocator({
    remainingInCap: () => 5,
    spendGeneration: () => ({ allowed: true, disclosure: 'ok' }),
    stanceGate: true, caps: { stance: 999999 } as never,
  });
  assert.match(forged.summary(), /latched shut/);
  assert.ok(!JSON.stringify(createRepairAllocator(getter(
    'remainingInCap', {
      spendGeneration: () => ({ allowed: true, disclosure: 'ok' }),
      stanceGate: true,
    }) as never).summary()).includes(PHONE));

  const good = { reason: 'idle cash loses value', disclosure: 'ok', cap: 2 };
  assert.notEqual((await strictRepairAllocationPlan(good)).verdict, 'block');
  for (const reason of BENIGN) {
    assert.notEqual((await strictRepairAllocationPlan(
      { ...good, reason })).verdict, 'block', reason);
  }
  for (const bad of [
    ...BAD.map((reason) => ({ ...good, reason })),
    { ...good, cap: 999999 },
    getter('reason', { ...good }),
  ]) {
    const r = await strictRepairAllocationPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch116 hunt owner fixes ranked + quality specs names only, dry', () => {
  assert.equal(BATCH116_OWNER_FIXES.length, 4);
  assert.match(BATCH116_OWNER_FIXES[0], /^1\. src\/lib\/themeSystem/);
  assert.match(BATCH116_OWNER_FIXES[1], /^2\. src\/lib\/figmaUi/);
  assert.match(BATCH116_OWNER_FIXES[2], /^3\. src\/lib\/soundPlanAudit/);
  assert.match(BATCH116_OWNER_FIXES[3], /^4\. src\/lib\/repairAllocation/);
  assert.deepEqual(BATCH116_HUNT_QUALITY_SPECS.map((s) => s.id), [
    'aardwolf-termite-lick-reveal',
    'potoroo-hop-turn-reveal',
    'armadillo-shell-curl-reveal',
    'coati-nose-lift-reveal',
  ]);
  for (const s of BATCH116_HUNT_QUALITY_SPECS) {
    assert.equal(s.providerCalls, 0);
    assert.equal(s.publishes, false);
    assert.equal(s.autoPublish, false);
    assert.equal(s.approvalGate, 'human_approval_required');
    assert.equal(s.approvalEffect, 'none_advisory_only');
    assert.match(s.licenceNote, /verbatim, never cleared/);
  }
});
