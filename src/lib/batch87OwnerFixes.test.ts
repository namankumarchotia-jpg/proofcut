// Batch 87 owner fixes for the batch86 hunt, ranked:
// server/serverRender, desktop/security, desktop/allowlist,
// desktop/updater. Temp-dir/in-memory probes only, fake
// numbers/phones; no network/provider/real store/ledger/media.
// The creator-symlink probe runs in a child process whose cwd
// is a temp dir, so DATA_ROOT resolves inside temp.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  buildCaptionBandFilter, planScenePunches, planSeamlessLoop,
  planStampVerdict, resolveLocalMediaFile,
} from '../../server/serverRender';
import {
  checkDesktopApiToken, filterChildEnv, isSafeExternalUrl,
  navigationDecision, resolveBindHost, sanitizeExportBase,
} from '../../desktop/security';
import {
  ALLOWLIST_TTL_MS, DesktopPathAllowlist, validateSegment,
} from '../../desktop/allowlist';
import {
  initialUpdateState, reduceUpdate, shouldCheckForUpdate,
  UPDATE_CHECK_INTERVAL_MS, UPDATE_FEED,
} from '../../desktop/updater';

const PHONE = '9876543210';
const noEcho = (r: unknown): void => {
  const text = JSON.stringify(r) ?? '';
  assert.ok(!text.includes(PHONE), text.slice(0, 300));
  assert.ok(!/guaranteed/i.test(text), text.slice(0, 300));
};
const getter = (key: string, base: Record<string, unknown> = {}) => {
  Object.defineProperty(base, key, {
    get() { throw new Error(`boom guaranteed ${PHONE}`); },
  });
  return base;
};
const PNG_HEAD = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const pngUrl = (body = 'synthetic') =>
  `data:image/png;base64,${Buffer.concat([PNG_HEAD, Buffer.from(body)]).toString('base64')}`;

test('batch87 serverRender: owned-dir O_EXCL write, symlink/root/sniff/caps, creator confinement', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'b87-render-'));
  try {
    const tmp = path.join(root, 'tmp');
    fs.mkdirSync(tmp);
    // Pre-planted symlink + existing file: neither is written.
    const victim = path.join(root, 'victim.txt');
    fs.writeFileSync(victim, 'ORIGINAL');
    fs.symlinkSync(victim, path.join(tmp, 'scene-0.png'));
    fs.writeFileSync(path.join(tmp, 'scene-1.png'), 'KEEP');
    const r = resolveLocalMediaFile('creator1', pngUrl(), tmp, 0);
    assert.ok(r && r.isVideo === false);
    assert.equal(fs.readFileSync(victim, 'utf8'), 'ORIGINAL');
    assert.equal(fs.readFileSync(path.join(tmp, 'scene-1.png'), 'utf8'), 'KEEP');
    assert.ok(path.dirname(r.filePath).startsWith(tmp + path.sep));
    assert.equal(fs.lstatSync(r.filePath).isSymbolicLink(), false);
    // Re-resolving the same idx never overwrites: fresh owned dir.
    const r2 = resolveLocalMediaFile('creator1', pngUrl('second'), tmp, 0);
    assert.ok(r2 && r2.filePath !== r.filePath);
    assert.ok(fs.readFileSync(r.filePath).includes('synthetic'));
    // Dangling symlink at the scene name is equally inert.
    fs.symlinkSync(path.join(root, 'nope.txt'), path.join(tmp, 'scene-2.png'));
    assert.ok(resolveLocalMediaFile('creator1', pngUrl(), tmp, 2));
    assert.equal(fs.existsSync(path.join(root, 'nope.txt')), false);
    // tempDir symlink escaping the OS temp root refuses; a
    // symlink staying inside it resolves to its real root.
    const escape = path.join(root, 'escape');
    fs.symlinkSync(process.cwd(), escape);
    assert.equal(resolveLocalMediaFile('creator1', pngUrl(), escape, 0), null);
    const inside = path.join(root, 'inside-link');
    fs.symlinkSync(tmp, inside);
    assert.ok(resolveLocalMediaFile('creator1', pngUrl(), inside, 3));
    assert.equal(resolveLocalMediaFile('creator1', pngUrl(), os.tmpdir(), 0), null);
    assert.equal(resolveLocalMediaFile('creator1', pngUrl(), '/etc', 0), null);
    // Sniff vs declared mime; strict base64.
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
    assert.ok(resolveLocalMediaFile('creator1',
      `data:image/jpeg;base64,${jpeg.toString('base64')}`, tmp, 4));
    assert.equal(resolveLocalMediaFile('creator1',
      `data:image/png;base64,${jpeg.toString('base64')}`, tmp, 4), null);
    const webp = Buffer.concat([
      Buffer.from('RIFF'), Buffer.from([4, 0, 0, 0]), Buffer.from('WEBP'),
    ]);
    assert.ok(resolveLocalMediaFile('creator1',
      `data:image/webp;base64,${webp.toString('base64')}`, tmp, 5));
    assert.equal(resolveLocalMediaFile('creator1',
      'data:image/png;base64,AAA', tmp, 5), null); // length % 4
    assert.equal(resolveLocalMediaFile('creator1',
      'data:image/png;base64,AA=A', tmp, 5), null); // padding mid-stream
    assert.equal(resolveLocalMediaFile('creator1',
      `data:image/gif;base64,${jpeg.toString('base64')}`, tmp, 5), null);
    // Aggregate cap per temp root: 4 x 11MiB fits, the 5th refuses.
    const aggTmp = path.join(root, 'agg');
    fs.mkdirSync(aggTmp);
    const big = Buffer.alloc(11 * 1024 * 1024, 7);
    PNG_HEAD.copy(big);
    const bigUrl = `data:image/png;base64,${big.toString('base64')}`;
    for (let i = 0; i < 4; i++) {
      assert.ok(resolveLocalMediaFile('creator1', bigUrl, aggTmp, i), `write ${i}`);
    }
    assert.equal(resolveLocalMediaFile('creator1', bigUrl, aggTmp, 4), null);
    // Creator branches: traversal/missing refuse without echo.
    assert.equal(resolveLocalMediaFile('creator1',
      '/api/creators/creator1/images/../workspace.json', tmp, 0), null);
    assert.equal(resolveLocalMediaFile('creator1',
      '/api/creators/creator1/media/missing-87.mp4', tmp, 0), null);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
  // Creator-file symlink confinement, DATA_ROOT inside temp via
  // a child process cwd: a planted symlink out of the creator
  // dir refuses; a real file inside resolves to its real path.
  const childRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'b87-creator-'));
  try {
    const images = path.join(childRoot, 'data', 'creators', 'c1', 'images');
    fs.mkdirSync(images, { recursive: true });
    fs.writeFileSync(path.join(images, 'real.png'), PNG_HEAD);
    const outside = path.join(childRoot, 'outside.png');
    fs.writeFileSync(outside, PNG_HEAD);
    fs.symlinkSync(outside, path.join(images, 'escape.png'));
    const mod = path.resolve(process.cwd(), 'server', 'serverRender.ts');
    const script = `
      const { resolveLocalMediaFile } = await import(${JSON.stringify(mod)});
      const tmp = ${JSON.stringify(childRoot)};
      console.log(JSON.stringify({
        real: resolveLocalMediaFile('c1', '/api/creators/c1/images/real.png', tmp, 0),
        escape: resolveLocalMediaFile('c1', '/api/creators/c1/images/escape.png', tmp, 0),
      }));`;
    const out = execFileSync('bun', ['-e', script],
      { cwd: childRoot, encoding: 'utf8', timeout: 60_000 });
    const parsed = JSON.parse(out.trim().split('\n').pop() ?? '{}');
    assert.ok(parsed.real?.filePath.endsWith('real.png'));
    assert.equal(parsed.escape, null);
  } finally {
    fs.rmSync(childRoot, { recursive: true, force: true });
  }
});

test('batch87 serverRender: loop/stamp/punch/band validation and getters', () => {
  assert.deepEqual(
    planSeamlessLoop({ loopStrategy: 'seamless_loop' } as never, 10, 4),
    { enabled: true, blendSec: 0.4, offsetSec: 9.6 },
  );
  for (const [dur, scenes] of [
    [Infinity, 4], [-Infinity, 4], [NaN, 4], [0, 4], [3601, 4],
    [10, 2.5], [10, NaN], [10, 201],
  ] as const) {
    const loop = planSeamlessLoop(
      { loopStrategy: 'seamless_loop' } as never, dur, scenes,
    );
    assert.equal(loop.enabled, false, `${dur}/${scenes}`);
    assert.ok(Number.isFinite(loop.offsetSec));
  }
  noEcho(planSeamlessLoop(getter('editPlan') as never, 10, 4));
  const fp = `rpf-${'a'.repeat(32)}`;
  assert.equal(planStampVerdict(fp, fp).verified, true);
  assert.equal(planStampVerdict('a'.repeat(32), 'a'.repeat(32)).verified, true);
  assert.equal(planStampVerdict(fp, '').verified, false);
  assert.equal(planStampVerdict(fp, PHONE).verified, false);
  assert.equal(planStampVerdict(PHONE, PHONE).verified, false);
  assert.deepEqual(planStampVerdict(fp, undefined), { verified: null, note: null });
  noEcho(planStampVerdict(`guaranteed-${PHONE}`, fp));
  assert.deepEqual(planScenePunches(
    [{ durationSec: 4, punchInAtSec: 2 }], getter('verdictVariant') as never,
  ), []);
  assert.equal(planScenePunches([{ durationSec: 4 }], { verdictVariant: true }).length, 1);
  assert.equal(buildCaptionBandFilter(getter('backing', {
    inputLabel: '[v]', alpha: '0.5', windows: [{ startSec: 0, endSec: 1 }],
  }) as never), null);
});

test('batch87 desktop/security: env, token canonicalisation, externals, bind, stem, getters', () => {
  const env = filterChildEnv({
    PATH: '/usr/bin', HOME: '/home/x', NODE_ENV: 'production',
    PORT: '47831', ELEVENLABS_PAID_TIER: '1',
    GEMINI_API_KEY: 'provider', gemini_api_key: 'lowercase-drop',
    gh_token: 'a', AWS_SECRET_ACCESS_KEY: 'b', MY_API_KEY: 'c',
    SOME_SESSION_COOKIE: 'd', SIGNING_CERT: 'e', AUTHOR: 'keep-me',
  });
  assert.deepEqual(Object.keys(env).sort(), [
    'AUTHOR', 'ELEVENLABS_PAID_TIER', 'GEMINI_API_KEY', 'HOME',
    'NODE_ENV', 'PATH', 'PORT',
  ]);
  const getterEnv = filterChildEnv(getter('GH_TOKEN', { PATH: '/usr/bin' }) as never);
  assert.deepEqual(getterEnv, { PATH: '/usr/bin' });

  const tok = { desktopMode: true, expectedToken: 'tok' };
  for (const [method, p] of [
    ['POST', '/%61pi/runs'], ['POST', '//api/runs'],
    ['POST', '/api\\runs'], [' POST', '/api/runs'],
    ['post', '/api/runs'], ['FOO', '/api/runs'],
    ['POST', '/api'], ['POST', '/API/runs'],
    ['GET', '/api/creators/c1/media%2Fsecret.mp4'],
    ['HEAD', '/api/creators/c1/videos/clip.mp4'],
    ['POST', '/api/%2e%2e/api/runs'],
  ] as const) {
    assert.equal(checkDesktopApiToken({ ...tok, method, path: p }).allowed,
      false, `${method} ${p}`);
    assert.equal(checkDesktopApiToken({
      ...tok, method, path: p, headerToken: 'tok',
    }).allowed, true, `${method} ${p} with token`);
  }
  assert.equal(checkDesktopApiToken({ ...tok, method: 'GET', path: '/api/runs' }).allowed, true);
  assert.equal(checkDesktopApiToken({ ...tok, method: 'GET', path: '/assets/app.js' }).allowed, true);
  assert.equal(checkDesktopApiToken({ ...tok, method: 'PO ST', path: '/api/runs', headerToken: 'tok' }).allowed, false);
  assert.equal(checkDesktopApiToken(getter('desktopMode') as never).allowed, false);

  for (const bad of [
    'http://127.0.0.1:9999/admin', 'http://localhost:9999/',
    'http://sub.localhost/', 'https://10.0.0.5/', 'https://172.16.0.5/',
    'https://192.168.1.1/', 'https://169.254.1.1/', 'http://[::1]/',
    'http://[fe80::1]/', 'http://[fd00::1]/', 'http://[::ffff:127.0.0.1]/',
    'http://0x7f.1/', 'http://2130706433/', 'https://printer.local/',
    'mailto:a@example.com,b@example.com',
    'mailto:a@example.com?subject=hi%0ABcc:e@example.com',
    'mailto:not-an-address',
  ]) {
    assert.equal(isSafeExternalUrl(bad), false, bad);
    assert.equal(navigationDecision(bad, 47831), 'deny', bad);
  }
  assert.equal(navigationDecision('https://example.com/help', 47831), 'external');
  assert.equal(navigationDecision('http://127.0.0.1:47831/', 47831), 'allow');

  const lan = resolveBindHost({ desktopMode: true, hostEnv: '192.168.1.20', allowLan: true });
  assert.equal(lan.host, '192.168.1.20');
  assert.ok(!lan.warning?.includes('192.168.1.20'));
  for (const badHost of [`guaranteed-${PHONE}`, PHONE, '999.1.1.1', 'a b', 'http://x', '-bad-']) {
    const r = resolveBindHost({ desktopMode: true, hostEnv: badHost, allowLan: true });
    assert.equal(r.host, '127.0.0.1', badHost);
    noEcho(r);
  }
  assert.equal(resolveBindHost(getter('desktopMode') as never).host, '127.0.0.1');

  assert.equal(sanitizeExportBase('My Reel.mp4'), 'My Reel');
  assert.equal(sanitizeExportBase(`\u202E${PHONE}.mp4`), 'proofcut-segment');
  assert.equal(sanitizeExportBase('৯৮৭৬৫৪৩২১০১.mp4'), 'proofcut-segment');
  assert.equal(sanitizeExportBase('guaranteed-views.mp4'), 'proofcut-segment');
  assert.ok(!/[\u202a-\u202e]/.test(sanitizeExportBase('a\u202Eb.mp4')));
});

test('batch87 desktop/allowlist: ttl/clock/path/segment bounds', () => {
  const base = Date.now();
  assert.ok(new DesktopPathAllowlist(ALLOWLIST_TTL_MS, 'linux'));
  assert.throws(() => new DesktopPathAllowlist(ALLOWLIST_TTL_MS + 1, 'linux'));
  assert.throws(() => new DesktopPathAllowlist(-5, 'linux'));
  const list = new DesktopPathAllowlist(1000, 'linux');
  list.add('/tmp/movie.mp4', base);
  assert.equal(list.has('/tmp/movie.mp4', base), true);
  assert.equal(list.has('/tmp/movie.mp4', base + 999), true);
  assert.equal(list.has('/tmp/movie.mp4', base + 1000), false);
  assert.equal(list.has('/tmp/movie.mp4', NaN), false);
  assert.throws(() => list.add('/tmp/movie.mp4', Date.UTC(2999, 0, 1)));
  assert.throws(() => list.add('//evil.test/share/movie.mp4', base));
  assert.throws(() => list.add(`/tmp/${'a'.repeat(5000)}.mp4`, base));
  assert.throws(() => list.add('/tmp/movie\u202E.mp4', base));
  assert.throws(() => list.add(`/tmp/guaranteed-${PHONE}.mp4`, base));
  assert.throws(() => list.add(`/tmp/${PHONE}.mp4`, base));
  // Epoch-ms export stamps (desktop extract filenames) still add.
  const stampList = new DesktopPathAllowlist(10_000, 'linux');
  stampList.add(`/tmp/exports/reel-0s-10s-${base}-abc123.mp4`, base);
  assert.equal(stampList.has(`/tmp/exports/reel-0s-10s-${base}-abc123.mp4`, base), true);
  const win = new DesktopPathAllowlist(10_000, 'win32');
  win.add('C:\\Users\\Shiv\\Video.MP4', base);
  assert.equal(win.has('c:\\users\\shiv\\video.mp4', base), true);
  assert.throws(() => win.add('C:relative\\movie.mp4', base));
  assert.throws(() => win.add('\\root-relative\\movie.mp4', base));
  assert.throws(() => win.add('C:\\media\\CON.mp4', base));
  assert.throws(() => win.add('\\\\.\\C:\\media\\movie.mp4', base));
  assert.equal(validateSegment({ startSec: 5, endSec: 20 }, 60).ok, true);
  assert.equal(validateSegment({ startSec: 60, endSec: 60.4 }, 60).ok, false);
  assert.equal(validateSegment({ startSec: 59, endSec: 60.5 }, 60).ok, true);
  assert.equal(validateSegment({ startSec: 0, endSec: 10 }, 86_401).ok, false);
  assert.equal(validateSegment({ startSec: 0, endSec: 10 }, Infinity).ok, false);
  noEcho(validateSegment({ startSec: 0, endSec: Number(PHONE) }, 60));
});

test('batch87 desktop/updater: transition table, semver, feed, clocks, getters', () => {
  const now = Date.now();
  // Illegal transitions are ignored, state always returned.
  let s = initialUpdateState('1.0.0');
  assert.equal(reduceUpdate(s, { type: 'progress', percent: 50 }).phase, 'idle');
  assert.equal(reduceUpdate(s, { type: 'downloaded', version: '2.0.0' }).canRestartToUpdate, false);
  assert.equal(reduceUpdate(s, { type: 'available', version: '1.0.0' }).phase, 'idle');
  assert.equal(reduceUpdate(s, { type: 'available', version: `guaranteed-${PHONE}` }).phase, 'idle');
  s = reduceUpdate(s, { type: 'checking', at: now });
  s = reduceUpdate(s, { type: 'available', version: '2.0.0' });
  assert.equal(reduceUpdate(s, { type: 'downloaded', version: '2.0.0' }).phase, 'available');
  s = reduceUpdate(s, { type: 'progress', percent: 80 });
  assert.equal(reduceUpdate(s, { type: 'downloaded', version: '2.0.1' }).phase, 'downloading');
  assert.equal(reduceUpdate(s, { type: 'checking', at: now }).phase, 'downloading');
  s = reduceUpdate(s, { type: 'downloaded', version: '2.0.0' });
  assert.equal(s.canRestartToUpdate, true);
  assert.equal(reduceUpdate(s, { type: 'disabled', reason: 'off' }).phase, 'downloaded');
  assert.equal(reduceUpdate(s, { type: 'error', message: 'late' }).canRestartToUpdate, true);
  // Prerelease of a newer core counts as newer; same-core release
  // beats its prerelease.
  assert.equal(reduceUpdate(initialUpdateState('1.0.0'),
    { type: 'available', version: '2.0.0-beta.1' }).phase, 'available');
  assert.equal(reduceUpdate(initialUpdateState('2.0.0-beta.1'),
    { type: 'available', version: '2.0.0' }).phase, 'available');
  // Forged armed state is disarmed by sanitisation.
  const forged = {
    ...initialUpdateState('9.9.9'), phase: 'downloaded' as const,
    availableVersion: '0.0.1', canRestartToUpdate: true,
  };
  const disarmed = reduceUpdate(forged, { type: 'error', message: 'x' });
  assert.equal(disarmed.canRestartToUpdate, false);
  assert.notEqual(disarmed.phase, 'downloaded');
  // Error text screened + bounded; unknown events return state.
  const err = reduceUpdate(initialUpdateState('1.0.0'),
    { type: 'error', message: `guaranteed ${PHONE} ${'x'.repeat(5000)}` });
  assert.ok(err.message.length <= 300);
  noEcho(err);
  assert.equal(reduceUpdate(s, { type: 'nope' } as never).phase, 'downloaded');
  assert.equal(reduceUpdate(getter('phase') as never,
    { type: 'checking', at: now }).phase, 'checking');
  assert.equal(initialUpdateState(`guaranteed-${PHONE}`).currentVersion, '0.0.0');
  // Feed frozen.
  assert.equal(Object.isFrozen(UPDATE_FEED), true);
  assert.throws(() => { (UPDATE_FEED as { repo: string }).repo = 'evil'; });
  // shouldCheck bounds.
  const idle = initialUpdateState('1.0.0');
  assert.equal(shouldCheckForUpdate(idle, now), true);
  assert.equal(shouldCheckForUpdate(idle, NaN), false);
  assert.equal(shouldCheckForUpdate(idle, 0), false);
  assert.equal(shouldCheckForUpdate(idle, now, -1), false);
  assert.equal(shouldCheckForUpdate(idle, now, Infinity), false);
  assert.equal(shouldCheckForUpdate(
    { ...idle, lastCheckedAt: Date.UTC(2999, 0, 1) }, now), true);
  assert.equal(shouldCheckForUpdate(
    { ...idle, lastCheckedAt: now - 1000 }, now), false);
  assert.equal(shouldCheckForUpdate(
    { ...idle, lastCheckedAt: now - UPDATE_CHECK_INTERVAL_MS }, now), true);
  assert.equal(shouldCheckForUpdate(idle, now, undefined, true), true);
  assert.equal(shouldCheckForUpdate(getter('phase') as never, now), false);
});
