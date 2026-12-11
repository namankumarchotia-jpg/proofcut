/**
 * Headless-browser capture via the Chrome DevTools Protocol, using only
 * Node built-ins (global WebSocket, child_process) — no Playwright /
 * Puppeteer dependency to install or keep updated.
 *
 * Honesty rules enforced here:
 * - A screenshot is only returned after the screen's marker element is
 *   verified present in the live page.
 * - Returned bytes must carry the PNG magic header, else the capture
 *   fails and nothing is written by the caller.
 * - Optional screens whose data is absent raise ScreenUnavailableError
 *   so the caller can label them, not substitute another screen's shot.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import type { Screen, Viewport } from './config';

export class ScreenUnavailableError extends Error {}
export class ScreenMarkerError extends Error {}

export interface BrowserSearch {
  /** Binary path when found, else null. */
  binary: string | null;
  /** Every location checked, for the labelled NOT RUN report. */
  searched: string[];
  /** Set when an explicit env path was given but does not exist. */
  explicitMissing?: string;
}

const PATH_NAMES = ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'chrome'];

const COMMON_PATHS = [
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/snap/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
];

export interface FindBrowserInput {
  env: Record<string, string | undefined>;
  exists: (path: string) => boolean;
}

/**
 * Locate an installed Chrome/Chromium. An explicit PROOFCUT_CHROME_PATH /
 * CHROME_PATH wins and is NOT silently second-guessed: if it points at a
 * missing file that is reported as the failure, so a typo cannot quietly
 * fall back to a different browser than the one intended.
 */
export function findBrowserBinary(input: FindBrowserInput): BrowserSearch {
  const searched: string[] = [];
  const explicit = input.env.PROOFCUT_CHROME_PATH || input.env.CHROME_PATH;
  if (explicit) {
    searched.push(`$PROOFCUT_CHROME_PATH/$CHROME_PATH = ${explicit}`);
    if (input.exists(explicit)) return { binary: explicit, searched };
    return { binary: null, searched, explicitMissing: explicit };
  }
  const pathDirs = (input.env.PATH ?? '').split(delimiter).filter(Boolean);
  for (const name of PATH_NAMES) {
    for (const dir of pathDirs) {
      const candidate = join(dir, name);
      searched.push(candidate);
      if (input.exists(candidate)) return { binary: candidate, searched };
    }
  }
  for (const candidate of COMMON_PATHS) {
    searched.push(candidate);
    if (input.exists(candidate)) return { binary: candidate, searched };
  }
  return { binary: null, searched };
}

/** PNG signature check — refuse to pass off non-image bytes as a shot. */
export function isPng(bytes: Uint8Array): boolean {
  const magic = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  return bytes.length > magic.length && magic.every((b, i) => bytes[i] === b);
}

/* ------------------------------------------------------------------ */
/* Minimal CDP client                                                  */
/* ------------------------------------------------------------------ */

interface CdpMessage {
  id?: number;
  method?: string;
  sessionId?: string;
  params?: Record<string, unknown>;
  result?: Record<string, unknown>;
  error?: { message?: string };
}

class CdpClient {
  private nextId = 1;
  private pending = new Map<number, { resolve: (v: Record<string, unknown>) => void; reject: (e: Error) => void }>();
  private eventWaiters: { method: string; sessionId?: string; resolve: () => void }[] = [];

  constructor(private ws: WebSocket) {
    ws.addEventListener('message', (event) => {
      let msg: CdpMessage;
      try {
        msg = JSON.parse(String(event.data)) as CdpMessage;
      } catch {
        return;
      }
      if (msg.id !== undefined && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id)!;
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message ?? 'CDP error'));
        else resolve(msg.result ?? {});
      } else if (msg.method) {
        this.eventWaiters = this.eventWaiters.filter((w) => {
          if (w.method === msg.method && (w.sessionId === undefined || w.sessionId === msg.sessionId)) {
            w.resolve();
            return false;
          }
          return true;
        });
      }
    });
  }

  send(method: string, params: Record<string, unknown> = {}, sessionId?: string): Promise<Record<string, unknown>> {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
  }

  waitEvent(method: string, sessionId: string | undefined, timeoutMs: number): Promise<boolean> {
    return new Promise((resolve) => {
      const waiter = { method, sessionId, resolve: () => resolve(true) };
      this.eventWaiters.push(waiter);
      setTimeout(() => {
        this.eventWaiters = this.eventWaiters.filter((w) => w !== waiter);
        resolve(false);
      }, timeoutMs);
    });
  }

  close(): void {
    try {
      this.ws.close();
    } catch {
      /* already closed */
    }
  }
}

function launchBrowser(binary: string): Promise<{ proc: ChildProcess; wsUrl: string; userDataDir: string }> {
  const userDataDir = mkdtempSync(join(tmpdir(), 'proofcut-visualqa-'));
  const proc = spawn(
    binary,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--hide-scrollbars',
      '--remote-debugging-port=0',
      `--user-data-dir=${userDataDir}`,
      'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  );
  return new Promise((resolve, reject) => {
    let stderr = '';
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error(`Browser did not announce a DevTools endpoint within 20s. stderr: ${stderr.slice(-500)}`));
    }, 20_000);
    const cleanup = () => {
      clearTimeout(timer);
      proc.stderr?.off('data', onData);
    };
    const onData = (chunk: Buffer) => {
      stderr += chunk.toString();
      const match = stderr.match(/DevTools listening on (ws:\/\/\S+)/);
      if (match) {
        cleanup();
        resolve({ proc, wsUrl: match[1], userDataDir });
      }
    };
    proc.stderr?.on('data', onData);
    proc.once('error', (err) => {
      cleanup();
      reject(new Error(`Could not launch browser "${binary}": ${err.message}`));
    });
    proc.once('exit', (code) => {
      cleanup();
      reject(new Error(`Browser "${binary}" exited early (code ${code}). stderr: ${stderr.slice(-500)}`));
    });
  });
}

function connect(wsUrl: string): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    const timer = setTimeout(() => reject(new Error('Timed out connecting to DevTools websocket')), 10_000);
    ws.addEventListener('open', () => {
      clearTimeout(timer);
      resolve(ws);
    });
    ws.addEventListener('error', () => {
      clearTimeout(timer);
      reject(new Error('DevTools websocket connection failed'));
    });
  });
}

/* ------------------------------------------------------------------ */
/* In-page helpers (evaluated in the real app)                         */
/* ------------------------------------------------------------------ */

/** JS expression: is the screen marker present and visible? */
export function markerExpression(screen: Screen): string {
  const { kind, value } = screen.expect;
  const v = JSON.stringify(value);
  if (kind === 'aria-label-prefix') {
    return `[...document.querySelectorAll('[aria-label]')].some(el => (el.getAttribute('aria-label')||'').startsWith(${v}) && el.getClientRects().length > 0)`;
  }
  if (kind === 'heading-prefix') {
    return `[...document.querySelectorAll('h1,h2,h3')].some(el => (el.textContent||'').trim().startsWith(${v}) && el.getClientRects().length > 0)`;
  }
  return `(document.body?.innerText || '').includes(${v})`;
}

function clickNavExpression(label: string): string {
  // aria-label may carry a ", N waiting" badge suffix; match exact or prefix+comma.
  return `(() => {
    const label = ${JSON.stringify(label)};
    const btn = [...document.querySelectorAll('button')].find(b => {
      const aria = b.getAttribute('aria-label') || '';
      return (aria === label || aria.startsWith(label + ',')) && b.getClientRects().length > 0;
    });
    if (!btn) return false;
    btn.click();
    return true;
  })()`;
}

function clickTextExpression(text: string): string {
  return `(() => {
    const text = ${JSON.stringify(text)};
    const el = [...document.querySelectorAll('button, [role="tab"]')].find(b =>
      (b.textContent || '').includes(text) && b.getClientRects().length > 0);
    if (!el) return false;
    el.click();
    return true;
  })()`;
}

const CLICK_FIRST_DRAFT = `(() => {
  const btn = [...document.querySelectorAll('button')].find(b =>
    (b.getAttribute('aria-label') || '').startsWith('Open draft:') && b.getClientRects().length > 0);
  if (!btn) return false;
  btn.click();
  return true;
})()`;

function scrollToAriaExpression(prefix: string): string {
  return `(() => {
    const el = [...document.querySelectorAll('[aria-label]')].find(e =>
      (e.getAttribute('aria-label') || '').startsWith(${JSON.stringify(prefix)}));
    if (!el) return false;
    el.scrollIntoView({ block: 'start' });
    return true;
  })()`;
}

const APPROVE_PRESENT = `[...document.querySelectorAll('button')].some(b =>
  (b.textContent || '').trim() === 'Approve' && b.getClientRects().length > 0)`;

export interface CaptureOutcome {
  png: Buffer;
  note?: string;
}

export interface BrowserSession {
  capture(screen: Screen, viewport: Viewport, url: string, opts: { fullPage: boolean; timeoutMs: number }): Promise<CaptureOutcome>;
  close(): Promise<void>;
}

/** Launch one headless browser and capture every screen/viewport in it. */
export async function openBrowserSession(binary: string): Promise<BrowserSession> {
  const { proc, wsUrl, userDataDir } = await launchBrowser(binary);
  let client: CdpClient;
  let sessionId: string;
  try {
    client = new CdpClient(await connect(wsUrl));
    const targets = await client.send('Target.getTargets');
    const infos = (targets.targetInfos as { targetId: string; type: string }[]) ?? [];
    const page = infos.find((t) => t.type === 'page');
    if (!page) throw new Error('Browser opened without a page target');
    const attached = await client.send('Target.attachToTarget', { targetId: page.targetId, flatten: true });
    sessionId = String(attached.sessionId);
    await client.send('Page.enable', {}, sessionId);
    await client.send('Runtime.enable', {}, sessionId);
  } catch (err) {
    proc.kill('SIGKILL');
    rmSync(userDataDir, { recursive: true, force: true });
    throw err;
  }

  async function evaluate(expression: string): Promise<unknown> {
    const res = await client.send(
      'Runtime.evaluate',
      { expression, returnByValue: true, awaitPromise: true },
      sessionId,
    );
    const result = res.result as { value?: unknown; subtype?: string; description?: string } | undefined;
    if (res.exceptionDetails || result?.subtype === 'error') {
      throw new Error(`In-page evaluation failed: ${result?.description ?? 'unknown error'}`);
    }
    return result?.value;
  }

  async function waitFor(expression: string, timeoutMs: number): Promise<boolean> {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      if ((await evaluate(expression)) === true) return true;
      if (Date.now() >= deadline) return false;
      await new Promise((r) => setTimeout(r, 150));
    }
  }

  return {
    async capture(screen, viewport, url, opts) {
      await client.send(
        'Emulation.setDeviceMetricsOverride',
        {
          width: viewport.width,
          height: viewport.height,
          deviceScaleFactor: viewport.deviceScaleFactor,
          mobile: viewport.mobile,
        },
        sessionId,
      );
      await client.send('Emulation.setTouchEmulationEnabled', { enabled: viewport.mobile }, sessionId);
      // Fresh load per screen: tab state resets to Home, so steps are honest.
      const loaded = client.waitEvent('Page.loadEventFired', sessionId, opts.timeoutMs);
      await client.send('Page.navigate', { url }, sessionId);
      await loaded;
      // App shell must render before clicking anything.
      const shellReady = await waitFor(
        `document.querySelectorAll('button').length > 0 && (document.body?.innerText || '').length > 0`,
        opts.timeoutMs,
      );
      if (!shellReady) {
        throw new ScreenMarkerError(
          `App at ${url} did not render any controls within ${opts.timeoutMs}ms — is this the ProofCut app, and is it running?`,
        );
      }

      for (const step of screen.steps) {
        if (step.type === 'click-nav') {
          const label = viewport.mobile ? step.mobileLabel : step.desktopLabel;
          const clicked = await waitFor(clickNavExpression(label), Math.min(opts.timeoutMs, 5_000));
          if (!clicked) {
            throw new ScreenMarkerError(`Nav control "${label}" not found/visible on ${viewport.id} — navigation may have changed.`);
          }
        } else if (step.type === 'click-text') {
          const clicked = await waitFor(clickTextExpression(step.text), Math.min(opts.timeoutMs, 5_000));
          if (!clicked) {
            throw new ScreenMarkerError(`Control containing "${step.text}" not found/visible — the ${screen.id} screen layout may have changed.`);
          }
        } else if (step.type === 'click-first-draft-if-present') {
          await evaluate(CLICK_FIRST_DRAFT); // absence is fine; marker check decides
        } else if (step.type === 'scroll-to-aria') {
          await evaluate(scrollToAriaExpression(step.ariaLabelPrefix));
        }
        await new Promise((r) => setTimeout(r, 250)); // let the view settle
      }

      const markerSeen = await waitFor(markerExpression(screen), opts.timeoutMs);
      if (!markerSeen) {
        const detail = `Marker for ${screen.label} (${screen.expect.kind}: "${screen.expect.value}") never appeared on ${viewport.id}.`;
        if (screen.optional) {
          throw new ScreenUnavailableError(`${detail} ${screen.unavailableReason ?? ''}`.trim());
        }
        throw new ScreenMarkerError(`${detail} No screenshot taken — it would not show the ${screen.label} screen.`);
      }
      // Re-scroll after the marker exists (editor), then a final settle.
      for (const step of screen.steps) {
        if (step.type === 'scroll-to-aria') await evaluate(scrollToAriaExpression(step.ariaLabelPrefix));
      }
      await new Promise((r) => setTimeout(r, 300));

      let note = screen.note;
      if (screen.id === 'approval') {
        const approvePresent = (await evaluate(APPROVE_PRESENT)) === true;
        note = `${screen.note ?? ''} Approve button present in shot: ${approvePresent ? 'yes' : 'no (queue/empty state)'}.`.trim();
      }

      const shot = await client.send(
        'Page.captureScreenshot',
        { format: 'png', captureBeyondViewport: opts.fullPage, fromSurface: true },
        sessionId,
      );
      const png = Buffer.from(String(shot.data ?? ''), 'base64');
      if (!isPng(png)) {
        throw new Error(`Browser returned non-PNG screenshot data (${png.length} bytes) — refusing to save it as a snapshot.`);
      }
      return { png, note };
    },

    async close() {
      client.close();
      proc.kill('SIGTERM');
      await Promise.race([
        new Promise((r) => proc.once('exit', r)),
        new Promise((r) => setTimeout(r, 3_000)),
      ]);
      if (proc.exitCode === null) proc.kill('SIGKILL');
      rmSync(userDataDir, { recursive: true, force: true });
    },
  };
}
