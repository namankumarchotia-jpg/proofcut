/**
 * Preload bridge — the ONLY desktop surface the renderer can see.
 * Keep this list narrow; every method is allowlist-checked in main.
 *
 * Batch 88 owner fixes (batch87 hunt item 3): every argument is
 * validated in preload before invoke (bounded absolute path,
 * extract request exactly path/startSec/endSec with finite
 * in-range numbers, no extra arguments or fields riding along),
 * the onUpdateState callback is typeof-checked with deduped,
 * capped, idempotently-removable listeners, and the sensitive
 * methods (openVideoFile/checkForUpdates/installUpdate) take no
 * arguments at all — main still enforces sender trust, rate
 * limits and the explicit restart-approval state, so no renderer
 * script can drive them beyond what the app UI itself can.
 */
import { contextBridge, ipcRenderer } from 'electron';
import {
  UpdateListenerRegistry,
  assertNoBridgeArgs,
  validateBridgePath,
  validateExtractRequest,
} from './bridgeArgs';

const updateListeners = new UpdateListenerRegistry();
const ipcListeners = new Map<
  (state: unknown) => void,
  (_e: unknown, state: unknown) => void
>();

contextBridge.exposeInMainWorld('proofcutDesktop', {
  openVideoFile: (...args: unknown[]) => {
    assertNoBridgeArgs(args);
    return ipcRenderer.invoke('proofcut:openVideoFile');
  },
  probeLocalFile: (path: unknown, ...rest: unknown[]) => {
    assertNoBridgeArgs(rest);
    return ipcRenderer.invoke('proofcut:probeLocalFile', validateBridgePath(path));
  },
  extractSegment: (req: unknown, ...rest: unknown[]) => {
    assertNoBridgeArgs(rest);
    return ipcRenderer.invoke('proofcut:extractSegment', validateExtractRequest(req));
  },
  revealInFolder: (path: unknown, ...rest: unknown[]) => {
    assertNoBridgeArgs(rest);
    return ipcRenderer.invoke('proofcut:revealInFolder', validateBridgePath(path));
  },
  encoderStatus: (...args: unknown[]) => {
    assertNoBridgeArgs(args);
    return ipcRenderer.invoke('proofcut:encoderStatus');
  },
  appInfo: (...args: unknown[]) => {
    assertNoBridgeArgs(args);
    return ipcRenderer.invoke('proofcut:appInfo');
  },
  updateStatus: (...args: unknown[]) => {
    assertNoBridgeArgs(args);
    return ipcRenderer.invoke('proofcut:updateStatus');
  },
  checkForUpdates: (...args: unknown[]) => {
    assertNoBridgeArgs(args);
    return ipcRenderer.invoke('proofcut:checkForUpdates');
  },
  installUpdate: (...args: unknown[]) => {
    assertNoBridgeArgs(args);
    return ipcRenderer.invoke('proofcut:installUpdate');
  },
  onUpdateState: (cb: unknown, ...rest: unknown[]) => {
    assertNoBridgeArgs(rest);
    const { listener, unsubscribe, isNew } = updateListeners.add(cb);
    let ipcListener = ipcListeners.get(listener);
    if (!ipcListener) {
      ipcListener = (_e: unknown, state: unknown) => listener(state);
      ipcListeners.set(listener, ipcListener);
    }
    if (isNew) {
      ipcRenderer.on('proofcut:updateState', ipcListener as never);
    }
    let removed = false;
    return () => {
      if (removed) return;
      removed = true;
      if (unsubscribe()) {
        ipcListeners.delete(listener);
        ipcRenderer.removeListener('proofcut:updateState', ipcListener as never);
      }
    };
  },
});
