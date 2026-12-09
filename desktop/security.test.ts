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
