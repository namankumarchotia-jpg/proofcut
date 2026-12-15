/**
 * Renderer-side view of the Electron preload bridge.
 * In the web app `window.proofcutDesktop` is undefined and every
 * desktop affordance stays hidden — web behaviour is unchanged.
 *
 * Batch 53 source fix (batch52 hunt item 6): the bridge is trusted
 * only when it is a plain object carrying every method as an own
 * data property (before this, any object — even an array — with 10
 * functions passed, inherited/accessor methods counted, and a
 * throwing getter crashed detection). getDesktopBridge returns a
 * frozen snapshot, so page code cannot swap methods after
 * detection. Bridge RETURN shapes are validated by the
 * validateDesktop* functions below before any component states
 * them as facts (percent 999 / banana phase / NaN duration used to
 * render verbatim), and formatFileSize only formats integer byte
 * counts inside a sane bound.
 */
import { ownerClaimLabelUnsafe } from './ownerTextFold';
export interface DesktopLocalFile {
  path: string;
  name: string;
  sizeBytes: number;
}

export interface DesktopProbe {
  path: string;
  durationSec: number | null;
  width: number | null;
  height: number | null;
  videoCodec: string | null;
  hasAudio: boolean;
}

export interface DesktopEncoderStatus {
  available: string[];
  selected: string | null;
  hardware: boolean;
  label: string;
}

export interface DesktopUpdateState {
  phase: 'idle' | 'checking' | 'available' | 'downloading' | 'downloaded' | 'error' | 'disabled';
  currentVersion: string;
  availableVersion: string | null;
  percent: number | null;
  message: string;
  canRestartToUpdate: boolean;
  lastCheckedAt: number | null;
}

export interface ProofCutDesktopBridge {
  openVideoFile: () => Promise<DesktopLocalFile | null>;
  probeLocalFile: (path: string) => Promise<DesktopProbe>;
  extractSegment: (req: {
    path: string;
    startSec: number;
    endSec: number;
  }) => Promise<{ outputPath: string; encoderUsed: string; hardware: boolean }>;
  revealInFolder: (path: string) => Promise<void>;
  encoderStatus: () => Promise<DesktopEncoderStatus>;
  appInfo: () => Promise<{ version: string; platform: string; desktop: true }>;
  updateStatus: () => Promise<DesktopUpdateState>;
  checkForUpdates: () => Promise<DesktopUpdateState>;
  installUpdate: () => Promise<boolean>;
  onUpdateState: (cb: (state: DesktopUpdateState) => void) => () => void;
}

const BRIDGE_METHODS = [
  'openVideoFile',
  'probeLocalFile',
  'extractSegment',
  'revealInFolder',
  'encoderStatus',
  'appInfo',
  'updateStatus',
  'checkForUpdates',
  'installUpdate',
  'onUpdateState',
] as const;

/** Sane bound for a local video file: 2 TiB. Above it the size is corrupt. */
export const DESKTOP_MAX_FILE_BYTES = 2 * 1024 ** 4;

const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const CONTROL = /[\u0000-\u001f\u007f]/;
// Batch 73 owner fix (batch72 hunt #7): digit scripts fold to
// ASCII and dotted separators count, so a Devanagari or
// 98765.43210 phone in a path/label is refused like a plain one;
// guarantee/clearance claims in any label/message are refused.
const PHONE_LIKE = /(?<![\w.-])\+?\d(?:[ .-]?\d){8,}(?![\w-])/;
const EMAIL_LIKE = /[\w.+-]+@[\w-]+\.[\w.]+/;
const GUARANTEE_CLEARANCE = /\bguarantee[ds]?\b|guar[a4]nteed|\b(all rights cleared|rights cleared|rights-clear|clearance granted|cleared for (commercial|use)|fully cleared|licen[cs]e cleared)\b/i;
const DIGIT_BASES = [0x0660, 0x06f0, 0x07c0, 0x0966, 0x09e6, 0x0a66, 0x0ae6,
  0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66, 0x0de6, 0x0e50, 0x0ed0, 0x0f20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90, 0x1b50,
  0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0, 0xa9f0, 0xaa50,
  0xabf0, 0xff10, 0x104a0, 0x11066, 0x110f0, 0x11136, 0x111d0, 0x112f0,
  0x11450, 0x114d0, 0x11650, 0x116c0, 0x11730, 0x118e0, 0x11950, 0x11c50,
  0x11d50, 0x11da0, 0x11f50, 0x16a60, 0x16ac0, 0x16b50, 0x1e140, 0x1e2f0];
const DIGIT_FOLD: Record<string, string> = {};
for (const base of DIGIT_BASES) {
  for (let d = 0; d <= 9; d++) DIGIT_FOLD[String.fromCodePoint(base + d)] = String(d);
}
'⁰¹²³⁴⁵⁶⁷⁸⁹'.split('').forEach((ch, i) => { DIGIT_FOLD[ch] = String(i); });
'₀₁₂₃₄₅₆₇₈₉'.split('').forEach((ch, i) => { DIGIT_FOLD[ch] = String(i); });
const foldDigits = (t: string): string =>
  t.normalize('NFKC').replace(/./gu, (ch) => DIGIT_FOLD[ch] ?? ch);
// Batch 115 owner fix 4 (batch114 hunt): belt the older
// phone/email/plain-claim screen with the ownerTextFold screen
// — secret/token label+code incl. squashed/leet forms
// (secret_hunter2, s3cret, tokenabc123), guaranteeing, leet
// clearance (cl34red), disregard/forget/override injection,
// spelled phone (digit-script phone already folded above).
// Such path/name/codec/encoder/extract/update text fails
// validation generic, never returned verbatim as validated.
// Bare secret/token noun prose and a clean CC-BY 4.0 label
// stay valid, never cleared.
const unsafeText = (value: string): boolean =>
  ownerClaimLabelUnsafe(value)
  || PHONE_LIKE.test(foldDigits(value)) || EMAIL_LIKE.test(value)
  || GUARANTEE_CLEARANCE.test(value);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/** Own data-property value, or undefined for accessor/inherited/missing. */
function ownData(obj: Record<string, unknown>, key: string): unknown {
  const desc = Object.getOwnPropertyDescriptor(obj, key);
  return desc && 'value' in desc ? desc.value : undefined;
}

/** Short clean label (codec, encoder, version text): never echoed sensitive. */
function cleanLabel(value: unknown, max: number): value is string {
  return typeof value === 'string'
    && value.trim().length > 0
    && value.length <= max
    && !INVISIBLE.test(value)
    && !CONTROL.test(value)
    && !unsafeText(value);
}

/** Local path from the bridge: bounded, no invisible/control/sensitive text. */
function cleanPath(value: unknown): value is string {
  return typeof value === 'string'
    && value.length > 0
    && value.length <= 1024
    && !INVISIBLE.test(value)
    && !CONTROL.test(value)
    && !unsafeText(value);
}

const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Shape-check an unknown bridge object (used by tests + detection). */
export function isDesktopBridge(value: unknown): value is ProofCutDesktopBridge {
  try {
    if (!isPlainObject(value)) return false;
    return BRIDGE_METHODS.every((m) => typeof ownData(value, m) === 'function');
  } catch {
    return false;
  }
}

export function getDesktopBridge(
  win: { proofcutDesktop?: unknown } | undefined =
    typeof window !== 'undefined' ? (window as { proofcutDesktop?: unknown }) : undefined,
): ProofCutDesktopBridge | null {
  try {
    // The preload exposes proofcutDesktop as an own data property
    // of window. An accessor/inherited value never counts.
    const bridge = win ? ownData(win as Record<string, unknown>, 'proofcutDesktop') : undefined;
    if (!isDesktopBridge(bridge)) return null;
    // Frozen snapshot: later mutation of the page object cannot
    // swap a method between detection and use.
    const snapshot: Record<string, unknown> = {};
    for (const m of BRIDGE_METHODS) snapshot[m] = ownData(bridge as unknown as Record<string, unknown>, m);
    return Object.freeze(snapshot) as unknown as ProofCutDesktopBridge;
  } catch {
    return null;
  }
}

export function formatFileSize(bytes: number): string {
  // Integer byte counts only, inside a sane bound: 0.5 B and
  // 931322574615.48 GB are corrupt facts, not sizes.
  if (!Number.isInteger(bytes) || bytes < 0 || bytes > DESKTOP_MAX_FILE_BYTES) {
    return 'unknown size';
  }
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${bytes} B`;
}

/* ── Bridge return-shape validators ────────────────────────────────
 * Each returns a sanitized copy carrying only known fields, or
 * null when the shape is corrupt/forged. Components must state
 * only validated values; null = unmeasured, affordance hidden. */

export function validateDesktopLocalFile(value: unknown): DesktopLocalFile | null {
  try {
    if (!isPlainObject(value)) return null;
    const path = ownData(value, 'path');
    const name = ownData(value, 'name');
    const sizeBytes = ownData(value, 'sizeBytes');
    if (!cleanPath(path)) return null;
    if (!cleanLabel(name, 255) || /[/\\]/.test(name)) return null;
    if (!Number.isInteger(sizeBytes) || (sizeBytes as number) < 0
      || (sizeBytes as number) > DESKTOP_MAX_FILE_BYTES) return null;
    return { path, name, sizeBytes: sizeBytes as number };
  } catch {
    return null;
  }
}

export function validateDesktopProbe(value: unknown): DesktopProbe | null {
  try {
    if (!isPlainObject(value)) return null;
    const path = ownData(value, 'path');
    const durationSec = ownData(value, 'durationSec');
    const width = ownData(value, 'width');
    const height = ownData(value, 'height');
    const videoCodec = ownData(value, 'videoCodec');
    const hasAudio = ownData(value, 'hasAudio');
    const dimOrNull = (v: unknown): v is number | null =>
      v === null || (Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 16_384);
    if (!cleanPath(path)) return null;
    if (!(durationSec === null || (fin(durationSec) && durationSec > 0 && durationSec <= 86_400))) return null;
    if (!dimOrNull(width) || !dimOrNull(height)) return null;
    if (!(videoCodec === null || cleanLabel(videoCodec, 40))) return null;
    if (typeof hasAudio !== 'boolean') return null;
    return { path, durationSec, width, height, videoCodec, hasAudio };
  } catch {
    return null;
  }
}

export function validateDesktopEncoderStatus(value: unknown): DesktopEncoderStatus | null {
  try {
    if (!isPlainObject(value)) return null;
    const available = ownData(value, 'available');
    const selected = ownData(value, 'selected');
    const hardware = ownData(value, 'hardware');
    const label = ownData(value, 'label');
    if (!Array.isArray(available) || available.length > 20
      || available.some((e) => !cleanLabel(e, 40))
      || new Set(available).size !== available.length) return null;
    // Selected must be one of the available encoders; the honest
    // empty state is selected:null with available empty (batch 88).
    if (selected === null) {
      if (available.length > 0) return null;
    } else {
      if (!cleanLabel(selected, 40)) return null;
      if (!available.includes(selected)) return null;
    }
    if (typeof hardware !== 'boolean') return null;
    if (available.length === 0 && hardware) return null;
    if (!cleanLabel(label, 200)) return null;
    return { available: [...available], selected, hardware, label };
  } catch {
    return null;
  }
}

const UPDATE_PHASES = ['idle', 'checking', 'available', 'downloading', 'downloaded', 'error', 'disabled'];
const VERSION = /^\d+\.\d+\.\d+([-.][A-Za-z0-9.-]+)?$/;

export function validateDesktopUpdateState(value: unknown): DesktopUpdateState | null {
  try {
    if (!isPlainObject(value)) return null;
    const phase = ownData(value, 'phase');
    const currentVersion = ownData(value, 'currentVersion');
    const availableVersion = ownData(value, 'availableVersion');
    const percent = ownData(value, 'percent');
    const message = ownData(value, 'message');
    const canRestartToUpdate = ownData(value, 'canRestartToUpdate');
    const lastCheckedAt = ownData(value, 'lastCheckedAt');
    if (typeof phase !== 'string' || !UPDATE_PHASES.includes(phase)) return null;
    if (typeof currentVersion !== 'string' || !VERSION.test(currentVersion)) return null;
    if (!(availableVersion === null
      || (typeof availableVersion === 'string' && VERSION.test(availableVersion)))) return null;
    if (['available', 'downloading', 'downloaded'].includes(phase) && availableVersion === null) return null;
    if (!(percent === null || (fin(percent) && percent >= 0 && percent <= 100))) return null;
    if (!cleanLabel(message, 300)) return null;
    if (typeof canRestartToUpdate !== 'boolean') return null;
    // Restart-to-update is only ever true once the download landed.
    if (canRestartToUpdate && phase !== 'downloaded') return null;
    // Batch 115: lastCheckedAt must sit inside a plausible
    // clock (2020 to now plus small skew) — a 1999/epoch-0 or
    // future check is corrupt, never a validated update fact.
    if (!(lastCheckedAt === null
      || (Number.isInteger(lastCheckedAt)
        && (lastCheckedAt as number) >= Date.UTC(2020, 0, 1)
        && (lastCheckedAt as number) <= Date.now() + 5 * 60_000))) return null;
    return {
      phase: phase as DesktopUpdateState['phase'],
      currentVersion,
      availableVersion: availableVersion as string | null,
      percent: percent as number | null,
      message,
      canRestartToUpdate,
      lastCheckedAt: lastCheckedAt as number | null,
    };
  } catch {
    return null;
  }
}

export function validateDesktopExtractResult(value: unknown): {
  outputPath: string; encoderUsed: string; hardware: boolean;
} | null {
  try {
    if (!isPlainObject(value)) return null;
    const outputPath = ownData(value, 'outputPath');
    const encoderUsed = ownData(value, 'encoderUsed');
    const hardware = ownData(value, 'hardware');
    if (!cleanPath(outputPath) || !cleanLabel(encoderUsed, 40)
      || typeof hardware !== 'boolean') return null;
    return { outputPath, encoderUsed, hardware };
  } catch {
    return null;
  }
}

export function validateDesktopAppInfo(value: unknown): {
  version: string; platform: string; desktop: true;
} | null {
  try {
    if (!isPlainObject(value)) return null;
    const version = ownData(value, 'version');
    const platform = ownData(value, 'platform');
    const desktop = ownData(value, 'desktop');
    if (typeof version !== 'string' || !VERSION.test(version)) return null;
    if (!cleanLabel(platform, 32) || desktop !== true) return null;
    return { version, platform, desktop: true };
  } catch {
    return null;
  }
}
