import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  filterChildEnv,
  isSafeExternalUrl,
  isTrustedAppUrl,
  navigationDecision,
  parseDesktopPort,
  sanitizeExportBase,
} from './security';

const PORT = 47831;

describe('desktop navigation boundary', () => {
  it('trusts only the exact loopback origin', () => {
    assert.equal(isTrustedAppUrl(`http://127.0.0.1:${PORT}/`, PORT), true);
    assert.equal(isTrustedAppUrl(`http://127.0.0.1:${PORT}/drafts?x=1`, PORT), true);
    // Prefix lookalikes and credential tricks must not pass.
    assert.equal(isTrustedAppUrl(`http://127.0.0.1:${PORT}@evil.example/`, PORT), false);
    assert.equal(isTrustedAppUrl(`http://127.0.0.1:${PORT}.evil.example/`, PORT), false);
    assert.equal(isTrustedAppUrl('http://127.0.0.1:9999/', PORT), false);
    assert.equal(isTrustedAppUrl(`https://127.0.0.1:${PORT}/`, PORT), false);
    assert.equal(isTrustedAppUrl('http://localhost:47831/', PORT), false);
    assert.equal(isTrustedAppUrl('not a url', PORT), false);
  });

  it('sends web links to the OS browser and denies the rest', () => {
    assert.equal(navigationDecision(`http://127.0.0.1:${PORT}/`, PORT), 'allow');
    assert.equal(navigationDecision('https://example.com/help', PORT), 'external');
    assert.equal(navigationDecision('mailto:hello@example.com', PORT), 'external');
    for (const bad of [
      'file:///etc/passwd',
      'javascript:alert(1)',
      'data:text/html,<script>1</script>',
      'ms-msdt:/id',
      'https://user:pass@example.com/',
      'mailto:not-an-address',
    ]) {
      assert.equal(navigationDecision(bad, PORT), 'deny', bad);
      assert.equal(isSafeExternalUrl(bad), false, bad);
    }
  });

  it('parses the desktop port defensively', () => {
    assert.equal(parseDesktopPort('51234'), 51234);
    for (const bad of [undefined, '', 'abc', '80', '0', '-1', '65536', '47831.5']) {
      assert.equal(parseDesktopPort(bad), PORT, String(bad));
    }
  });
});

describe('desktop export naming + child env', () => {
  it('sanitizes export stems for Windows and POSIX', () => {
    assert.equal(sanitizeExportBase('My Reel.mp4'), 'My Reel');
    assert.equal(sanitizeExportBase('a/b\\c:d*e?.mkv'), 'a-b-c-d-e-');
    assert.equal(sanitizeExportBase('CON.mp4'), 'proofcut-segment');
    assert.equal(sanitizeExportBase('...mp4'), 'proofcut-segment');
    assert.equal(sanitizeExportBase('name... .mp4'), 'name');
    assert.ok(sanitizeExportBase(`${'x'.repeat(200)}.mp4`).length <= 80);
  });

  it('keeps signing/publishing secrets out of the server child', () => {
    const env = filterChildEnv({
      PATH: '/usr/bin',
      GROQ_API_KEY: 'provider-key',
      GH_TOKEN: 'nope',
      CSC_KEY_PASSWORD: 'nope',
      APPLE_APP_SPECIFIC_PASSWORD: 'nope',
      UNSET: undefined,
    });
    assert.deepEqual(env, { PATH: '/usr/bin', GROQ_API_KEY: 'provider-key' });
  });
});

import {
  DESKTOP_TOKEN_COOKIE,
  checkDesktopApiToken,
  desktopHandshakeResponse,
  parseCookieHeader,
  resolveBindHost,
  resolveServerSecurityHeaders,
  securityHeaders,
  verifyDesktopHandshake,
} from './security';

describe('desktop per-launch token', () => {
  const base = {
    desktopMode: true,
    expectedToken: 'launch-token-abc',
    method: 'POST',
    path: '/api/creators',
  };

  it('requires the token for mutating /api in desktop mode', () => {
    assert.equal(checkDesktopApiToken(base).allowed, false);
    assert.equal(
      checkDesktopApiToken({ ...base, cookieHeader: `${DESKTOP_TOKEN_COOKIE}=launch-token-abc` })
        .allowed,
      true,
    );
    assert.equal(
      checkDesktopApiToken({ ...base, headerToken: 'launch-token-abc' }).allowed,
      true,
    );
    assert.equal(
      checkDesktopApiToken({ ...base, cookieHeader: `${DESKTOP_TOKEN_COOKIE}=wrong` }).allowed,
      false,
    );
    assert.equal(
      checkDesktopApiToken({ ...base, cookieHeader: 'other=launch-token-abc' }).allowed,
      false,
    );
  });

  it('fails closed when desktop mode has no token, open otherwise', () => {
    assert.equal(
      checkDesktopApiToken({ ...base, expectedToken: '', headerToken: '' }).allowed,
      false,
    );
    assert.equal(checkDesktopApiToken({ ...base, desktopMode: false }).allowed, true);
    assert.equal(checkDesktopApiToken({ ...base, method: 'GET' }).allowed, true);
    assert.equal(checkDesktopApiToken({ ...base, path: '/assets/app.js' }).allowed, true);
    for (const method of ['PUT', 'PATCH', 'DELETE', 'post']) {
      assert.equal(checkDesktopApiToken({ ...base, method }).allowed, false, method);
    }
  });

  it('handshake proves token possession without revealing it', () => {
    const proof = desktopHandshakeResponse('launch-token-abc', 'aabbccddeeff0011');
    assert.equal(verifyDesktopHandshake('launch-token-abc', 'aabbccddeeff0011', proof), true);
    assert.equal(verifyDesktopHandshake('launch-token-abc', '0011223344556677', proof), false);
    assert.equal(verifyDesktopHandshake('other-token', 'aabbccddeeff0011', proof), false);
    assert.equal(verifyDesktopHandshake('', 'aabbccddeeff0011', proof), false);
    assert.ok(!proof.includes('launch-token'));
  });

  it('parses cookies exactly', () => {
    assert.equal(parseCookieHeader('a=1; proofcut_desktop_token=xyz; b=2', DESKTOP_TOKEN_COOKIE), 'xyz');
    assert.equal(parseCookieHeader('proofcut_desktop_token2=xyz', DESKTOP_TOKEN_COOKIE), null);
    assert.equal(parseCookieHeader(undefined, DESKTOP_TOKEN_COOKIE), null);
  });
});

describe('bind host + security headers', () => {
  it('desktop binds loopback unless LAN is explicitly opted in', () => {
    assert.equal(resolveBindHost({ desktopMode: true }).host, '127.0.0.1');
    assert.equal(resolveBindHost({ desktopMode: true, hostEnv: '127.0.0.1' }).host, '127.0.0.1');
    assert.equal(resolveBindHost({ desktopMode: true, hostEnv: '::1' }).host, '::1');
    const denied = resolveBindHost({ desktopMode: true, hostEnv: '0.0.0.0' });
    assert.equal(denied.host, '127.0.0.1');
    assert.match(denied.warning ?? '', /ALLOW_LAN/);
    const lan = resolveBindHost({ desktopMode: true, hostEnv: '0.0.0.0', allowLan: true });
    assert.equal(lan.host, '0.0.0.0');
    assert.match(lan.warning ?? '', /LAN opt-in/);
  });

  it('hosted/web default is unchanged, HOST honoured', () => {
    assert.equal(resolveBindHost({ desktopMode: false }).host, '0.0.0.0');
    assert.equal(resolveBindHost({ desktopMode: false, hostEnv: '127.0.0.1' }).host, '127.0.0.1');
  });

  it('CSP is production-only, baseline headers always set', () => {
    const prod = securityHeaders(true);
    assert.match(prod['Content-Security-Policy'], /default-src 'self'/);
    assert.match(prod['Content-Security-Policy'], /frame-ancestors 'none'/);
    assert.match(prod['Content-Security-Policy'], /fonts\.googleapis\.com/);
    assert.equal(prod['X-Frame-Options'], 'DENY');
    const dev = securityHeaders(false);
    assert.equal(dev['Content-Security-Policy'], undefined);
    assert.equal(dev['X-Content-Type-Options'], 'nosniff');
  });

  it('resolveServerSecurityHeaders locks desktop mode and keeps web-preview Referer/iframe compatible', () => {
    const desktopHeaders = resolveServerSecurityHeaders({ desktopMode: true, production: false });
    assert.equal(desktopHeaders['Referrer-Policy'], 'no-referrer');
    assert.equal(desktopHeaders['X-Frame-Options'], 'DENY');

    const previewDev = resolveServerSecurityHeaders({ desktopMode: false, production: false });
    assert.equal(previewDev['Referrer-Policy'], 'strict-origin-when-cross-origin');
    assert.equal(previewDev['X-Frame-Options'], undefined);
    assert.equal(previewDev['Cross-Origin-Opener-Policy'], undefined);
    assert.match(previewDev['Permissions-Policy'], /microphone=\(self\)/);

    const previewProd = resolveServerSecurityHeaders({ desktopMode: false, production: true });
    assert.match(previewProd['Content-Security-Policy'] ?? '', /frame-ancestors 'self' https:\/\/aistudio\.google\.com/);
    assert.doesNotMatch(previewProd['Content-Security-Policy'] ?? '', /frame-ancestors 'none'/);
  });
});
