// Batch 117 owner fixes (batch116 hunt #1-#4): themeSystem,
// figmaUi, soundPlanAudit and repairAllocation belted with
// the ownerTextFold/proofCard category screen at source.
// In-memory only, fake numbers/phones; no network/provider/
// real store/ledger/media. Screened text withholds generic;
// bare secret/token noun prose and clean CC-BY 4.0 stay
// stateable/verbatim (never cleared, approval gate untouched).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { themeTextBlocked, validateCustomTheme } from './themeSystem';
import {
  authorizationTimeline, confidenceRows, confidenceSummary,
  filterCommands, sortDraftWall,
} from './figmaUi';
import { auditDuckingPlan, auditSoundPlan } from './soundPlanAudit';
import { createRepairAllocator, repairTextBlocked } from './repairAllocation';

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
const theme = (name: string) => validateCustomTheme({
  name, primaryColor: '#112233', accentColor: '#445566',
  bgHex: '#ffffff', musicMood: name, pacingSecondsPerScene: 3,
});
const sound = (bgmLicenceNote: string) => auditSoundPlan({
  hasBgm: true, bpm: 70, mood: 'calm', hasVoice: true,
  duckGain: 0.07, sceneCount: 5, soundCueCount: 5,
  bgmLicenceNote,
} as never);
const soon = new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10);

test('batch117 themeSystem: screened name/mood withheld generic, benign stateable, getter fail-closed', () => {
  for (const b of BAD) {
    assert.equal(themeTextBlocked(b), true, b);
    const r = theme(b);
    assert.equal(r.ok, false, b);
    noEcho(r, b);
    // Screened mood alone also fails.
    assert.equal(validateCustomTheme({
      name: 'Calm', primaryColor: '#112233', accentColor: '#445566',
      bgHex: '#ffffff', musicMood: b, pacingSecondsPerScene: 3,
    }).ok, false, b);
  }
  for (const b of BENIGN) {
    assert.equal(themeTextBlocked(b), false, b);
    const r = theme(b);
    assert.equal(r.ok, true, b);
    if (r.ok) assert.equal(r.theme.name, b, b);
  }
  // Oversize/pacing bounds kept; throwing getters fail
  // closed generic, never throw echoing.
  assert.equal(theme('x'.repeat(5000)).ok, false);
  assert.equal(validateCustomTheme({
    name: 'Calm', primaryColor: '#112233', accentColor: '#445566',
    bgHex: '#ffffff', musicMood: 'calm', pacingSecondsPerScene: 2999,
  }).ok, false);
  for (const key of ['name', 'musicMood', 'primaryColor', 'pacingSecondsPerScene']) {
    const r = validateCustomTheme(getter(key, {
      name: 'Calm', primaryColor: '#112233', accentColor: '#445566',
      bgHex: '#ffffff', musicMood: 'calm', pacingSecondsPerScene: 3,
    }) as never);
    assert.equal(r.ok, false, key);
    noEcho(r);
  }
});

test('batch117 figmaUi: screened rows/authoriser/commands withheld, forged Pass + expired expiry blocked, benign stateable', () => {
  for (const b of BAD) {
    const rows = confidenceRows(
      [{ label: b, status: 'pass', detail: b }] as never,
      [{ label: b, detail: b, state: 'Pass' }] as never);
    assert.ok(rows.every((r) => r.state === 'Blocked'), b);
    noEcho(rows, b);
    // A forged Pass row never reads all checks pass.
    assert.doesNotMatch(confidenceSummary(
      [{ label: b, detail: b, state: 'Pass' }] as never),
    /All checks pass/, b);
    const timeline = authorizationTimeline({
      hasAuthorization: true, authorizationValid: true,
      authorisedBy: b, expiresAt: soon, clipStatus: 'approved',
    });
    assert.equal(timeline[0].state, 'blocked', b);
    assert.ok(timeline.every((s) => s.state !== 'done'), b);
    noEcho(timeline, b);
    assert.equal(filterCommands(
      [{ id: 'a', group: 'Create', label: b, hint: b }] as never, '',
    ).length, 0, b);
    const wall = sortDraftWall(
      [{ id: 'x', title: b, kind: 'Draft', statusLabel: 'Ready', blocked: false }] as never);
    assert.equal(wall[0].blocked, true, b);
    noEcho(wall, b);
  }
  for (const b of BENIGN) {
    const rows = confidenceRows(
      [{ label: b, status: 'pass', detail: b }] as never);
    assert.equal(rows[0].state, 'Pass', b);
    assert.equal(rows[0].label, b, b);
    assert.match(confidenceSummary(rows), /All checks pass/, b);
    assert.match(confidenceSummary(rows), /approval is still required/, b);
    const timeline = authorizationTimeline({
      hasAuthorization: true, authorizationValid: true,
      authorisedBy: b, expiresAt: soon, clipStatus: 'approved',
    });
    assert.ok(timeline.every((s) => s.state === 'done'), b);
    assert.ok(JSON.stringify(timeline).includes(b), b);
    assert.equal(filterCommands(
      [{ id: 'a', group: 'Create', label: b, hint: b }] as never, '',
    ).length, 1, b);
    assert.ok(JSON.stringify(sortDraftWall(
      [{ id: 'x', title: b, kind: 'Draft', statusLabel: 'Ready', blocked: false }] as never,
    )).includes(b), b);
  }
  // Pre-2020, already-expired and 2999 expiries block; a
  // plausible future expiry still completes.
  for (const expiresAt of [
    '1999-01-01',
    new Date(Date.now() - 7 * 86400_000).toISOString().slice(0, 10),
    '2999-01-01',
  ]) {
    const steps = authorizationTimeline({
      hasAuthorization: true, authorizationValid: true,
      authorisedBy: 'Creator', expiresAt, clipStatus: 'approved',
    });
    assert.equal(steps[0].state, 'blocked', expiresAt);
    assert.ok(steps.every((s) => s.state !== 'done'), expiresAt);
    assert.match(steps[3].detail, /locked/, expiresAt);
  }
  assert.ok(authorizationTimeline({
    hasAuthorization: true, authorizationValid: true,
    authorisedBy: 'Creator', expiresAt: soon, clipStatus: 'approved',
  }).every((s) => s.state === 'done'));
  // Screened slug id dropped too; list bounds + getter
  // fail-closed kept.
  assert.equal(filterCommands(
    [{ id: 'secret_hunter2', group: 'Create', label: 'Make reel', hint: 'h' }] as never,
    '').length, 0);
  assert.equal(filterCommands(Array.from({ length: 500 }, (_, i) => ({
    id: `c${i}`, group: 'Create' as const, label: 'Make reel', hint: 'h',
  })), '').length, 200);
  noEcho(confidenceRows(
    [getter('label', { status: 'pass', detail: 'd' })] as never));
  noEcho(authorizationTimeline(getter('authorisedBy', {
    hasAuthorization: true, authorizationValid: true, expiresAt: soon,
  }) as never));
  noEcho(sortDraftWall(
    [getter('title', { id: 'x', blocked: false })] as never));
});

test('batch117 soundPlanAudit: screened licence note withheld, clean note verbatim never cleared, getter fail-closed', () => {
  for (const b of BAD) {
    const r = sound(b);
    assert.equal(r.licenceNote, null, b);
    assert.equal(r.licenceCleared, false, b);
    assert.equal(r.pass, false, b);
    noEcho(r, b);
  }
  for (const b of BENIGN) {
    const r = sound(b);
    assert.equal(r.licenceNote, b, b);
    assert.equal(r.licenceCleared, false, b);
  }
  // Forged BPM/counts fail the floor.
  assert.equal(auditSoundPlan({
    hasBgm: true, bpm: 2999, mood: 'calm', hasVoice: true,
    sceneCount: 999999, soundCueCount: 999999,
    bgmLicenceNote: 'CC-BY 4.0',
  } as never).pass, false);
  // Throwing getters fail closed generic, never echo.
  for (const key of ['bgmLicenceNote', 'bpm', 'sceneCount']) {
    const r = auditSoundPlan(getter(key, {
      hasBgm: true, bpm: 70, mood: 'calm', hasVoice: true,
      duckGain: 0.07, sceneCount: 5, soundCueCount: 5,
      bgmLicenceNote: 'CC-BY 4.0',
    }) as never);
    assert.equal(r.pass, false, key);
    assert.equal(r.licenceNote, null, key);
    assert.equal(r.licenceCleared, false, key);
    noEcho(r);
  }
  const ducking = auditDuckingPlan(getter('renderGain', {
    hasBgm: true, hasVoice: true, arrangeEnvelopeGain: 1,
  }) as never);
  assert.equal(ducking.verdict, 'fail');
  noEcho(ducking);
});

test('batch117 repairAllocation: screened reason/disclosure withheld generic, benign stateable, forged cap latched', () => {
  for (const b of BAD) {
    assert.equal(repairTextBlocked(b), true, b);
    const a = createRepairAllocator({
      remainingInCap: () => 5,
      spendGeneration: () => ({ allowed: true, disclosure: b }),
      stanceGate: true,
    });
    a.release('stance' as never, b);
    noEcho(a.drainDisclosures(), b);
    const c = createRepairAllocator({
      remainingInCap: () => 5,
      spendGeneration: () => ({ allowed: true, disclosure: b }),
      stanceGate: false,
    });
    noEcho(c.trySpend('originality' as never), b);
  }
  for (const b of BENIGN) {
    assert.equal(repairTextBlocked(b), false, b);
    const a = createRepairAllocator({
      remainingInCap: () => 5,
      spendGeneration: () => ({ allowed: true, disclosure: b }),
      stanceGate: true,
    });
    a.release('stance' as never, b);
    assert.ok(JSON.stringify(a.drainDisclosures()).includes(b), b);
    const c = createRepairAllocator({
      remainingInCap: () => 5,
      spendGeneration: () => ({ allowed: true, disclosure: b }),
      stanceGate: false,
    });
    assert.ok(JSON.stringify(
      c.trySpend('originality' as never)).includes(b), b);
  }
  // Forged cap latches shut; getter params/spend result
  // fail closed with no echo.
  const forged = createRepairAllocator({
    remainingInCap: () => 5,
    spendGeneration: () => ({ allowed: true, disclosure: 'ok' }),
    stanceGate: true, caps: { stance: 999999 } as never,
  });
  assert.match(forged.summary(), /latched shut/);
  noEcho(createRepairAllocator(getter('remainingInCap', {
    spendGeneration: () => ({ allowed: true, disclosure: 'ok' }),
    stanceGate: true,
  }) as never).summary());
  const getterSpend = createRepairAllocator({
    remainingInCap: () => 5,
    spendGeneration: () => getter('disclosure', { allowed: true }) as never,
    stanceGate: false,
  });
  noEcho(getterSpend.trySpend('originality' as never));
  assert.match(getterSpend.summary(), /latched shut/);
});
