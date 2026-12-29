// Batch 86 hunt — defect evidence, FLIPPED in batch 87 to the
// fixed owner behaviour (each pin now asserts the refusal the
// hunt demanded, with the strict guards kept as defence in
// depth). In-memory/temp only, fake numbers/phones; no binary
// exec, network, provider or real store/ledger/media.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  BATCH86_HUNT_QUALITY_SPECS, BATCH86_OWNER_FIXES,
  strictDesktopAllowlistPlan, strictDesktopSecurityPlan,
  strictDesktopUpdaterPlan, strictServerRenderPlan,
} from './batch86HuntOptions';
import {
  buildCaptionBandFilter, planScenePunches, planSeamlessLoop,
  planStampVerdict, resolveLocalMediaFile,
} from '../../server/serverRender';
import {
  checkDesktopApiToken, filterChildEnv, isSafeExternalUrl,
  navigationDecision, resolveBindHost, sanitizeExportBase,
} from '../../desktop/security';
import {
  DesktopPathAllowlist, validateSegment,
} from '../../desktop/allowlist';
import {
  initialUpdateState, reduceUpdate, shouldCheckForUpdate,
  UPDATE_FEED,
} from '../../desktop/updater';

const PHONE = '9876543210';
const BEN = '৯৮৭৬৫৪৩২১০১';
const DEV = '९८७६५४३२१०१';
const SPELLED = 'nine eight seven six five four three two one zero';
const noEcho = (r: unknown): void => {
  const text = JSON.stringify(r);
  assert.ok(!text.includes(PHONE), text.slice(0, 300));
  assert.ok(!text.includes(BEN), text.slice(0, 300));
  assert.ok(!text.includes(DEV), text.slice(0, 300));
  assert.ok(!/guaranteed|gu4r4nteed/i.test(text), text.slice(0, 300));
};
const getter = (key: string, base: Record<string, unknown> = {}) => {
  Object.defineProperty(base, key, {
    get() { throw new Error(`boom ${PHONE}`); },
  });
  return base;
};

test('batch86 hunt serverRender: symlink write-through, any tempDir, no sniff, Infinity loop, self-stamp, getter; guard blocks', async () => {
  // Batch 87 flip: writes land O_EXCL|O_NOFOLLOW in an owned
  // mkdtemp subdir of a tmp-confined root, bytes are sniffed,
  // and every defect below now refuses.
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'b86-render-'));
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    Buffer.from('synthetic-png-body'),
  ]);
  try {
    const victim = path.join(root, 'victim.txt');
    fs.writeFileSync(victim, 'ORIGINAL');
    const tmp = path.join(root, 'tmp');
    fs.mkdirSync(tmp);
    fs.symlinkSync(victim, path.join(tmp, 'scene-0.png'));
    const r = resolveLocalMediaFile(
      'creator1', `data:image/png;base64,${png.toString('base64')}`, tmp, 0,
    );
    assert.ok(r);
    // The pre-planted symlink target outside the owned dir is
    // untouched; the write went to a fresh owned subdir.
    assert.equal(fs.readFileSync(victim, 'utf8'), 'ORIGINAL');
    assert.notEqual(r.filePath, path.join(tmp, 'scene-0.png'));
    assert.ok(r.filePath.startsWith(tmp + path.sep));
    assert.deepEqual(fs.readFileSync(r.filePath), png);
    // Existing scene files are not overwritten either.
    fs.writeFileSync(path.join(tmp, 'scene-1.png'), 'KEEP');
    assert.ok(resolveLocalMediaFile(
      'creator1', `data:image/png;base64,${png.toString('base64')}`, tmp, 1,
    ));
    assert.equal(fs.readFileSync(path.join(tmp, 'scene-1.png'), 'utf8'), 'KEEP');
    // Invalid base64, non-PNG bytes and mime mismatch refuse.
    assert.equal(resolveLocalMediaFile(
      'creator1', 'data:image/png;base64,====', tmp, 1,
    ), null);
    const notPng = Buffer.from('not-a-png').toString('base64');
    assert.equal(resolveLocalMediaFile(
      'creator1', `data:image/png;base64,${notPng}`, tmp, 2,
    ), null);
    // Arbitrary tempDir roots refuse, incl. '/'.
    assert.equal(resolveLocalMediaFile(
      'creator1', `data:image/png;base64,${png.toString('base64')}`, '/', 0,
    ), null);
    assert.equal(resolveLocalMediaFile(
      'creator1', `data:image/png;base64,${png.toString('base64')}`,
      process.cwd(), 0,
    ), null);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
  for (const [dur, scenes] of [[Infinity, 2.5], [10, 2.5], [NaN, 4]] as const) {
    const loop = planSeamlessLoop(
      { loopStrategy: 'seamless_loop' } as never, dur, scenes,
    );
    assert.equal(loop.enabled, false);
    assert.ok(Number.isFinite(loop.offsetSec));
    assert.ok(Number.isFinite(loop.blendSec));
  }
  // Forged/empty fingerprints never verify; well-formed does.
  assert.equal(planStampVerdict(PHONE, PHONE).verified, false);
  assert.equal(planStampVerdict('anything', '').verified, false);
  const fpGood = `rpf-${'c'.repeat(32)}`;
  assert.equal(planStampVerdict(fpGood, fpGood).verified, true);
  // Getters fail closed, no guarantee-phone echo.
  assert.deepEqual(
    planScenePunches([getter('punchInAtSec', { durationSec: 5 }) as never]),
    [],
  );
  assert.equal(buildCaptionBandFilter(getter('windows', {
    inputLabel: '[v]', alpha: '0.5',
    backing: { xFrac: 0, yFrac: 0.8, wFrac: 1, hFrac: 0.1 },
  }) as never), null);
  const loopGetter = planSeamlessLoop(
    getter('loopStrategy') as never, 10, 4,
  );
  assert.equal(loopGetter.enabled, false);
  noEcho(loopGetter);
  const fp = 'a'.repeat(64);
  const good = {
    creatorId: 'creator1', sceneCount: 6, totalDurationSec: 24,
    width: 1080, height: 1920, mediaSource: 'staged_creator_file',
    planFingerprint: fp, expectedFingerprint: fp, loopStrategy: 'none',
  };
  const ok = await strictServerRenderPlan(good);
  assert.equal(ok.verdict, 'warn'); noEcho(ok);
  assert.equal((ok.value as { licence: string }).licence, 'licence unknown');
  for (const bad of [
    { ...good, creatorId: `guaranteed-${PHONE}` },
    { ...good, creatorId: BEN },
    { ...good, sceneCount: 2.5 },
    { ...good, sceneCount: 20000 },
    { ...good, totalDurationSec: Infinity },
    { ...good, mediaSource: 'data_image' },
    { ...good, mediaUrl: `data:image/png;base64,${payload0()}` },
    { ...good, tempDir: '/' },
    { ...good, planFingerprint: PHONE, expectedFingerprint: PHONE },
    { ...good, expectedFingerprint: '' },
    getter('creatorId', { ...good }),
  ]) {
    const res = await strictServerRenderPlan(bad);
    assert.equal(res.verdict, 'block'); noEcho(res);
  }
  function payload0(): string { return Buffer.from('x').toString('base64'); }
});

test('batch86 hunt desktop/security: env case bypass, token path shapes, loopback external, host/stem echo, getter; guard blocks', async () => {
  // Batch 87 flip: case-insensitive denylist + secret-shaped
  // keys dropped by default; legit/provider keys still pass.
  const env = filterChildEnv({
    gh_token: 'a', Gh_Token: 'b', proofcut_desktop_token: 'c',
    AWS_SECRET_ACCESS_KEY: 'd', MY_API_KEY: 'e', GH_TOKEN: 'f',
    PATH: '/usr/bin', HOME: '/home/x', NODE_ENV: 'production',
    GROQ_API_KEY: 'provider-key',
  });
  assert.deepEqual(Object.keys(env).sort(), [
    'GROQ_API_KEY', 'HOME', 'NODE_ENV', 'PATH',
  ]);
  // Non-canonical paths/methods are canonicalised by the owner:
  // tokenless mutations and encoded media reads now block, and
  // the same requests pass with the token.
  for (const p of ['/%61pi/runs', '//api/runs', '/api\\runs', '/%2561pi/runs']) {
    assert.equal(checkDesktopApiToken({
      desktopMode: true, expectedToken: 'tok', method: 'POST', path: p,
    }).allowed, false, p);
    assert.equal(checkDesktopApiToken({
      desktopMode: true, expectedToken: 'tok', method: 'POST', path: p,
      headerToken: 'tok',
    }).allowed, true, p);
  }
  assert.equal(checkDesktopApiToken({
    desktopMode: true, expectedToken: 'tok', method: ' POST', path: '/api/runs',
  }).allowed, false);
  assert.equal(checkDesktopApiToken({
    desktopMode: true, expectedToken: 'tok', method: 'GET',
    path: '/api/creators/c1/media%2Fsecret.mp4',
  }).allowed, false);
  // Loopback/private externals and mailto injection refuse.
  assert.equal(navigationDecision('http://127.0.0.1:9999/admin', 47831), 'deny');
  assert.equal(navigationDecision('http://localhost:9999/', 47831), 'deny');
  assert.equal(navigationDecision('https://192.168.1.1/admin', 47831), 'deny');
  assert.equal(isSafeExternalUrl('mailto:a@example.com?subject=x%0ABcc:e@example.com'), false);
  assert.equal(isSafeExternalUrl('mailto:hello@example.com'), true);
  // Bind host is shape-validated and never echoed.
  const bind = resolveBindHost({
    desktopMode: true, hostEnv: `guaranteed-${PHONE}`, allowLan: true,
  });
  assert.equal(bind.host, '127.0.0.1');
  noEcho(bind);
  assert.equal(sanitizeExportBase(`\u202E${PHONE}-guaranteed.mp4`), 'proofcut-segment');
  // Getter fails closed instead of throwing echo.
  const verdict = checkDesktopApiToken(getter('path', {
    desktopMode: true, expectedToken: 't', method: 'POST',
  }) as never);
  assert.equal(verdict.allowed, false);
  noEcho(verdict);
  const good = {
    desktopMode: true, method: 'POST', path: '/api/runs',
    tokenPresent: true, envKeys: ['PATH', 'HOME'],
    bindHost: '127.0.0.1', exportStem: 'my-reel',
    externalUrl: 'https://example.com/help',
  };
  const ok = await strictDesktopSecurityPlan(good);
  assert.equal(ok.verdict, 'warn'); noEcho(ok);
  for (const bad of [
    { ...good, method: ' POST' },
    { ...good, path: '/%61pi/runs' },
    { ...good, path: '//api/runs' },
    { ...good, path: '/api\\runs' },
    { ...good, tokenPresent: false },
    { ...good, envKeys: ['gh_token'] },
    { ...good, envKeys: ['AWS_SECRET_ACCESS_KEY'] },
    { ...good, envKeys: [`KEY_${PHONE}`] },
    { ...good, bindHost: `guaranteed-${PHONE}` },
    { ...good, exportStem: `gu4r4nteed-${DEV}` },
    { ...good, externalUrl: 'http://127.0.0.1:9999/admin' },
    { ...good, externalUrl: `https://example.com/${SPELLED.replaceAll(' ', '-')}` },
    getter('path', { ...good }),
  ]) {
    const res = await strictDesktopSecurityPlan(bad);
    assert.equal(res.verdict, 'block'); noEcho(res);
  }
});

test('batch86 hunt desktop/allowlist: forged/NaN clocks, UNC/ADS paths, unbounded segment, getter; guard blocks', async () => {
  // Batch 87 flip: sane clocks + ttl bounds, path-shape refusals,
  // finite probed duration required.
  const base = Date.now();
  for (const now of [NaN, -Infinity, 0, base - 1000]) {
    const list = new DesktopPathAllowlist(1000, 'linux');
    list.add('/tmp/movie.mp4', base);
    assert.equal(list.has('/tmp/movie.mp4', now), false, String(now));
  }
  const forged = new DesktopPathAllowlist(1000, 'linux');
  assert.throws(() => forged.add('/tmp/movie.mp4', Date.UTC(2999, 0, 1)));
  assert.throws(() => new DesktopPathAllowlist(NaN, 'linux'));
  assert.throws(() => new DesktopPathAllowlist(Infinity, 'linux'));
  assert.throws(() => new DesktopPathAllowlist(0, 'linux'));
  const win = new DesktopPathAllowlist(10_000, 'win32');
  assert.throws(() => win.add('\\\\evil.test\\share\\movie.mp4', base));
  assert.throws(() => win.add('C:\\media\\movie.mp4:evil', base));
  assert.throws(() => win.add('C:\\media\\movie.mp4.', base));
  assert.equal(win.has('C:\\media\\movie.mp4.', base), false);
  assert.throws(() => win.add(`C:\\media\\guaranteed-${PHONE}.mp4`, base));
  assert.equal(validateSegment({ startSec: 1e12, endSec: 1e12 + 10 }, null).ok, false);
  assert.equal(validateSegment({ startSec: 0, endSec: 10 }, NaN).ok, false);
  assert.equal(validateSegment({ startSec: 50, endSec: 55 }, 40).ok, false);
  const seg = validateSegment(getter('startSec') as never, 10);
  assert.equal(seg.ok, false);
  noEcho(seg);
  const now = Date.now();
  const good = {
    platform: 'linux', ttlMs: 60_000, addedAtMs: now - 1000, nowMs: now,
    filePath: '/tmp/creator/movie.mp4',
    durationSec: 120, startSec: 5, endSec: 15,
  };
  const ok = await strictDesktopAllowlistPlan(good);
  assert.equal(ok.verdict, 'warn'); noEcho(ok);
  for (const bad of [
    { ...good, ttlMs: NaN },
    { ...good, ttlMs: Infinity },
    { ...good, addedAtMs: Date.UTC(2999, 0, 1) },
    { ...good, nowMs: NaN },
    { ...good, filePath: `\\\\evil.test\\share\\${PHONE}.mp4` },
    { ...good, platform: 'win32', filePath: 'C:\\media\\movie.mp4:evil' },
    { ...good, filePath: `/tmp/guaranteed-${BEN}.mp4` },
    { ...good, filePath: `/tmp/${'a'.repeat(5000)}.mp4` },
    { ...good, startSec: 1e12, endSec: 1e12 + 10 },
    { ...good, durationSec: NaN },
    getter('filePath', { ...good }),
  ]) {
    const res = await strictDesktopAllowlistPlan(bad);
    assert.equal(res.verdict, 'block'); noEcho(res);
  }
});

test('batch86 hunt desktop/updater: bare downloaded, downgrade, mutable feed, forged clock, echo, getter; guard blocks', async () => {
  // Batch 87 flip: transition table + semver-newer + frozen feed
  // + bounded clocks/text.
  const bare = reduceUpdate(initialUpdateState('1.0.0'), {
    type: 'downloaded', version: `guaranteed-${PHONE}`,
  });
  assert.equal(bare.phase, 'idle');
  assert.equal(bare.canRestartToUpdate, false);
  noEcho(bare);
  const down = reduceUpdate(initialUpdateState('9.9.9'), {
    type: 'available', version: '0.0.1',
  });
  assert.equal(down.phase, 'idle');
  assert.equal(down.availableVersion, null);
  // Legally armed restart survives (ignores) a downgrade event.
  let armed = reduceUpdate(initialUpdateState('1.0.0'), {
    type: 'available', version: '2.0.0',
  });
  armed = reduceUpdate(armed, { type: 'progress', percent: 100 });
  armed = reduceUpdate(armed, { type: 'downloaded', version: '2.0.0' });
  assert.equal(armed.canRestartToUpdate, true);
  const afterDown = reduceUpdate(armed, { type: 'available', version: '0.0.1' });
  assert.equal(afterDown.phase, 'downloaded');
  assert.equal(afterDown.availableVersion, '2.0.0');
  assert.equal(afterDown.canRestartToUpdate, true);
  const err = reduceUpdate(initialUpdateState('1.0.0'), {
    type: 'error', message: `guaranteed ${PHONE} ${'x'.repeat(5000)}`,
  });
  assert.ok(err.message.length <= 300);
  noEcho(err);
  const unknown = reduceUpdate(
    initialUpdateState('1.0.0'), { type: 'nope' } as never,
  );
  assert.equal(unknown.phase, 'idle');
  const future = {
    ...initialUpdateState('1.0.0'), lastCheckedAt: Date.UTC(2999, 0, 1),
  };
  // Forged future lastCheckedAt no longer suppresses checks.
  assert.equal(shouldCheckForUpdate(future, Date.now()), true);
  assert.equal(shouldCheckForUpdate(
    { ...future, lastCheckedAt: Date.now() - 1000 }, Date.now(), -1,
  ), false);
  // UPDATE_FEED is frozen: mutation throws, owner unchanged.
  assert.equal(Object.isFrozen(UPDATE_FEED), true);
  assert.throws(() => {
    (UPDATE_FEED as { owner: string }).owner = 'evil';
  });
  assert.equal(UPDATE_FEED.owner, 'namankumarchotia-jpg');
  const getterState = reduceUpdate(
    initialUpdateState('1.0.0'), getter('type') as never,
  );
  assert.equal(getterState.phase, 'idle');
  noEcho(getterState);
  const now = Date.now();
  const good = {
    currentVersion: '1.0.0', phase: 'downloading',
    eventType: 'downloaded', availableVersion: '2.0.0',
    percent: 100, lastCheckedAtMs: now - 1000, nowMs: now,
    intervalMs: 4 * 60 * 60 * 1000,
  };
  const ok = await strictDesktopUpdaterPlan(good);
  assert.equal(ok.verdict, 'warn'); noEcho(ok);
  assert.equal((ok.value as { canRestartToUpdate: boolean }).canRestartToUpdate, true);
  for (const bad of [
    { ...good, phase: 'idle' },
    { ...good, currentVersion: '9.9.9', availableVersion: '0.0.1' },
    { ...good, availableVersion: `guaranteed-${PHONE}` },
    { ...good, availableVersion: DEV },
    { ...good, lastCheckedAtMs: Date.UTC(2999, 0, 1) },
    { ...good, intervalMs: -1 },
    { ...good, eventType: 'error', errorMessage: `gu4r4nteed ${SPELLED}` },
    { ...good, percent: 999 },
    getter('phase', { ...good }),
  ]) {
    const res = await strictDesktopUpdaterPlan(bad);
    assert.equal(res.verdict, 'block'); noEcho(res);
  }
});

test('batch86 hunt specs: 4 nature-reveal names, dry, approval gate, licence verbatim', () => {
  assert.deepEqual(BATCH86_HUNT_QUALITY_SPECS.map((s) => s.id), [
    'firefly-lantern-glow-reveal',
    'monsoon-puddle-ripple-reveal',
    'osprey-nest-return-reveal',
    'birch-catkin-fall-reveal',
  ]);
  for (const s of BATCH86_HUNT_QUALITY_SPECS) {
    assert.equal(s.providerCalls, 0);
    assert.equal(s.publishes, false);
    assert.equal(s.autoPublish, false);
    assert.equal(s.approvalGate, 'human_approval_required');
    assert.equal(s.approvalEffect, 'none_advisory_only');
    assert.ok(s.licenceNote.includes('never cleared'));
  }
  assert.equal(BATCH86_OWNER_FIXES.length, 4);
  assert.ok(BATCH86_OWNER_FIXES[0].startsWith('1. serverRender'));
});
