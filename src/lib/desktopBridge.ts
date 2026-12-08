/**
 * Renderer-side view of the Electron preload bridge.
 * In the web app `window.proofcutDesktop` is undefined and every
 * desktop affordance stays hidden — web behaviour is unchanged.
 */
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
  selected: string;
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

/** Shape-check an unknown bridge object (used by tests + detection). */
export function isDesktopBridge(value: unknown): value is ProofCutDesktopBridge {
  if (!value || typeof value !== 'object') return false;
  const obj = value as Record<string, unknown>;
  return BRIDGE_METHODS.every((m) => typeof obj[m] === 'function');
}

export function getDesktopBridge(
  win: { proofcutDesktop?: unknown } | undefined =
    typeof window !== 'undefined' ? (window as { proofcutDesktop?: unknown }) : undefined,
): ProofCutDesktopBridge | null {
  return win && isDesktopBridge(win.proofcutDesktop) ? win.proofcutDesktop : null;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return 'unknown size';
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${bytes} B`;
}
