/**
 * Pure argument validation for the preload bridge (batch 88 owner
 * fixes, batch87 hunt item 3). The preload forwards nothing to IPC
 * until these pass: paths are bounded absolute strings with no
 * control/invisible text, extract requests are plain objects with
 * exactly path/startSec/endSec and finite in-range numbers, extra
 * arguments are refused, and update-state listeners are
 * typeof-checked, deduped and capped. Main re-checks everything
 * (allowlist, sender, rate limits) — this is defence in depth so
 * a stray renderer script cannot drive the bridge with garbage.
 * Errors never echo the offending value.
 *
 * Batch 93 owner fixes (batch92 hunt item 3): validateBridgePath
 * confines to dialog-picked media — media extension required,
 * traversal/dot segments, ADS colons, trailing dot/space,
 * system roots and guarantee/phone names refused (main's
 * allowlist re-check remains, now defence in depth rather than
 * the only barrier); each UpdateListenerRegistry registration's
 * unsubscribe is idempotent per registration, so a second call
 * cannot decrement another registration.
 */

const INVISIBLE = /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
/** Dialog-picked media extensions (mirrors mainGuards pick list). */
const BRIDGE_MEDIA_EXTENSIONS = new Set([
  'mp4', 'mov', 'mkv', 'webm', 'avi', 'm4v', '3gp', 'mpg', 'mpeg',
  'png', 'jpg', 'jpeg', 'webp', 'heic', 'heif',
]);
const CLAIM_SQUASHED =
  /guarantee|rightscleared|allrightsclear|fullycleared|commercialuseallowed|licencecleared|licensecleared|clearancegranted/;
/** Guarantee/clearance/phone/credential name screen (batch93). */
function bridgeNameUnsafe(p: string): boolean {
  const squashed = p.normalize('NFKC').toLowerCase()
    .replace(/4/g, 'a').replace(/3/g, 'e').replace(/0/g, 'o')
    .replace(/[^a-z]/g, '');
  if (CLAIM_SQUASHED.test(squashed)) return true;
  if (/\b(secret|token|password|passwd|api[_-]?key)\s*[:=]/i.test(p)) return true;
  return (p.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
    .some((run) => run.replace(/\D/g, '').length >= 9);
}
export const MAX_BRIDGE_PATH_CHARS = 4096;
export const MAX_BRIDGE_SEGMENT_SEC = 600;
export const MAX_UPDATE_LISTENERS = 8;

function fail(what: string): never {
  throw new Error(`That ${what} is not usable (withheld).`);
}

/** No-argument bridge methods refuse smuggled extra arguments. */
export function assertNoBridgeArgs(args: readonly unknown[]): void {
  if (args.length !== 0) fail('request');
}

export function validateBridgePath(value: unknown): string {
  try {
    if (typeof value !== 'string' || !value
      || value.length > MAX_BRIDGE_PATH_CHARS || INVISIBLE.test(value)) {
      fail('file path');
    }
    const p = value as string;
    // Dialog-picked files are absolute: POSIX /... or Windows C:\...
    // UNC/device spellings are refused here as in the allowlist.
    if (/^[\\/]{2}/.test(p)) fail('file path');
    const windows = /^[A-Za-z]:[\\/]/.test(p);
    if (!p.startsWith('/') && !windows) fail('file path');
    // ADS / alternate-stream colons: only the drive colon may
    // appear, and only in drive position.
    if (p.slice(windows ? 2 : 0).includes(':')) fail('file path');
    const segments = p.split(/[\\/]/);
    // Traversal, dot segments, empty segments (double separators)
    // and trailing dot/space segment spellings are refused —
    // a dialog pick never needs them, and they alias other files.
    const body = windows ? segments.slice(1) : segments.slice(1);
    if (body.length === 0 || body.some((seg) => !seg
      || seg === '.' || seg === '..' || /[.\s]$/.test(seg))) {
      fail('file path');
    }
    // System roots are never dialog-picked creator media.
    const lowerSegs = body.map((seg) => seg.toLowerCase());
    if (!windows && ['etc', 'proc', 'sys', 'dev', 'boot', 'root']
      .includes(lowerSegs[0])) fail('file path');
    if (windows && (lowerSegs[0] === 'windows'
      || lowerSegs.includes('system32'))) fail('file path');
    // Media extension required: probe/extract/reveal only ever
    // receive dialog-picked video/image files.
    const name = body[body.length - 1];
    const dot = name.lastIndexOf('.');
    if (dot <= 0 || !BRIDGE_MEDIA_EXTENSIONS
      .has(name.slice(dot + 1).toLowerCase())) fail('file path');
    if (bridgeNameUnsafe(p)) fail('file path');
    return p;
  } catch (err) {
    if (err instanceof Error && err.message.includes('(withheld)')) throw err;
    fail('file path');
  }
}

export interface BridgeExtractRequest {
  path: string;
  startSec: number;
  endSec: number;
}

export function validateExtractRequest(value: unknown): BridgeExtractRequest {
  try {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      fail('segment request');
    }
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) fail('segment request');
    const keys = Object.keys(value as Record<string, unknown>).sort();
    if (keys.length !== 3 || keys[0] !== 'endSec'
      || keys[1] !== 'path' || keys[2] !== 'startSec') {
      fail('segment request');
    }
    const rec = value as Record<string, unknown>;
    const own = (k: string): unknown => {
      const desc = Object.getOwnPropertyDescriptor(rec, k);
      return desc && 'value' in desc ? desc.value : undefined;
    };
    const path = validateBridgePath(own('path'));
    const startSec = own('startSec');
    const endSec = own('endSec');
    if (typeof startSec !== 'number' || typeof endSec !== 'number'
      || !Number.isFinite(startSec) || !Number.isFinite(endSec)
      || startSec < 0 || endSec <= startSec || endSec > 86_400
      || endSec - startSec > MAX_BRIDGE_SEGMENT_SEC) {
      fail('segment request');
    }
    return { path, startSec: startSec as number, endSec: endSec as number };
  } catch (err) {
    if (err instanceof Error && err.message.includes('(withheld)')) throw err;
    fail('segment request');
  }
}

export type UpdateStateCallback = (state: unknown) => void;

/**
 * Listener registry for onUpdateState: same callback dedupes to
 * one registration, registrations cap at MAX_UPDATE_LISTENERS,
 * unsubscribe is idempotent, and a throwing callback cannot
 * crash the preload (its error stays in the renderer).
 */
export class UpdateListenerRegistry {
  private listeners = new Map<UpdateStateCallback, {
    listener: (state: unknown) => void; refs: number;
  }>();

  get size(): number {
    return this.listeners.size;
  }

  add(cb: unknown): { listener: (state: unknown) => void; unsubscribe: () => boolean; isNew: boolean } {
    if (typeof cb !== 'function') fail('update callback');
    const callback = cb as UpdateStateCallback;
    const existing = this.listeners.get(callback);
    if (existing) {
      existing.refs += 1;
      return {
        listener: existing.listener,
        unsubscribe: this.onceUnsubscribe(callback), isNew: false,
      };
    }
    if (this.listeners.size >= MAX_UPDATE_LISTENERS) fail('update callback');
    const listener = (state: unknown): void => {
      try { callback(state); } catch { /* renderer error, contained */ }
    };
    this.listeners.set(callback, { listener, refs: 1 });
    return {
      listener, unsubscribe: this.onceUnsubscribe(callback), isNew: true,
    };
  }

  /**
   * Per-registration idempotent unsubscribe (batch93): a second
   * call on the same registration is a no-op and can never
   * decrement another registration's refcount.
   */
  private onceUnsubscribe(cb: UpdateStateCallback): () => boolean {
    let done = false;
    return () => {
      if (done) return false;
      done = true;
      return this.remove(cb);
    };
  }

  /** True only when the last reference goes away. */
  private remove(cb: UpdateStateCallback): boolean {
    const entry = this.listeners.get(cb);
    if (!entry) return false;
    entry.refs -= 1;
    if (entry.refs > 0) return false;
    return this.listeners.delete(cb);
  }
}
