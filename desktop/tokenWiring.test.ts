import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  DESKTOP_TOKEN_COOKIE,
  checkDesktopApiToken,
  desktopHandshakeResponse,
  shouldBlockDevTools,
  verifyDesktopHandshake,
} from './security';

/**
 * End-to-end token wiring, verified in code: main generates the token,
 * passes it to the server child env, sets the HttpOnly cookie before
 * loadURL; server enforces it; preload/renderer never see it. Source
 * assertions pin the wiring so a refactor cannot silently unwire it;
 * the flow test simulates exactly what the browser sends.
 */
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mainSrc = fs.readFileSync(path.join(root, 'desktop/main.ts'), 'utf8');
const serverSrc = fs.readFileSync(path.join(root, 'server.ts'), 'utf8');
const preloadSrc = fs.readFileSync(path.join(root, 'desktop/preload.ts'), 'utf8');

describe('desktop token wiring (end-to-end in code)', () => {
  it('main generates, passes, and cookie-sets the token before load', () => {
    assert.match(mainSrc, /randomBytes\(32\)/);
    assert.match(mainSrc, /PROOFCUT_DESKTOP_TOKEN: DESKTOP_TOKEN/);
    assert.match(mainSrc, /cookies\.set\(\{/);
    assert.match(mainSrc, /httpOnly: true/);
    assert.match(mainSrc, /sameSite: 'strict'/);
    assert.ok(
      mainSrc.indexOf('cookies.set') < mainSrc.indexOf('loadURL'),
      'cookie must be set before the page loads',
    );
    // Token is never logged.
    assert.doesNotMatch(mainSrc, /console\.\w+\([^)]*DESKTOP_TOKEN/);
  });

  it('server enforces the token and answers the handshake', () => {
    assert.match(serverSrc, /checkDesktopApiToken\(\{/);
    assert.match(serverSrc, /DESKTOP_TOKEN_REQUIRED/);
    assert.match(serverSrc, /\/api\/desktop\/handshake/);
    assert.match(serverSrc, /desktopHandshakeResponse\(token, nonce\)/);
    assert.match(mainSrc, /verifyDesktopHandshake\(DESKTOP_TOKEN, nonce, proof\)/);
  });

  it('preload/renderer never receive the token', () => {
    assert.doesNotMatch(preloadSrc, /TOKEN|token/);
  });

  it('simulated browser flow: cookie carries mutating calls only', () => {
    const token = 'per-launch-token';
    // What Chromium sends on same-origin fetch after cookies.set:
    const cookieHeader = `other=1; ${DESKTOP_TOKEN_COOKIE}=${token}`;
    const mutating = {
      desktopMode: true,
      expectedToken: token,
      method: 'POST',
      path: '/api/creators',
      cookieHeader,
    };
    assert.equal(checkDesktopApiToken(mutating).allowed, true);
    // Cross-site page: SameSite=Strict means no cookie is sent.
    assert.equal(
      checkDesktopApiToken({ ...mutating, cookieHeader: undefined }).allowed,
      false,
    );
    // Handshake round-trip as main<->server perform it.
    const nonce = '0123456789abcdef';
    const proof = desktopHandshakeResponse(token, nonce);
    assert.equal(verifyDesktopHandshake(token, nonce, proof), true);
  });

  it('DevTools blocked only in packaged builds', () => {
    assert.equal(shouldBlockDevTools(true), true);
    assert.equal(shouldBlockDevTools(false), false);
    assert.match(mainSrc, /devtools-opened/);
    assert.match(mainSrc, /closeDevTools/);
  });
});
