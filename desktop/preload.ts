/**
 * Preload bridge — the ONLY desktop surface the renderer can see.
 * Keep this list narrow; every method is allowlist-checked in main.
 */
import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('proofcutDesktop', {
  openVideoFile: () => ipcRenderer.invoke('proofcut:openVideoFile'),
  probeLocalFile: (path: string) => ipcRenderer.invoke('proofcut:probeLocalFile', path),
  extractSegment: (req: { path: string; startSec: number; endSec: number }) =>
    ipcRenderer.invoke('proofcut:extractSegment', req),
  revealInFolder: (path: string) => ipcRenderer.invoke('proofcut:revealInFolder', path),
  encoderStatus: () => ipcRenderer.invoke('proofcut:encoderStatus'),
  appInfo: () => ipcRenderer.invoke('proofcut:appInfo'),
  updateStatus: () => ipcRenderer.invoke('proofcut:updateStatus'),
  checkForUpdates: () => ipcRenderer.invoke('proofcut:checkForUpdates'),
  installUpdate: () => ipcRenderer.invoke('proofcut:installUpdate'),
  onUpdateState: (cb: (state: unknown) => void) => {
    const listener = (_e: unknown, state: unknown) => cb(state);
    ipcRenderer.on('proofcut:updateState', listener as never);
    return () => ipcRenderer.removeListener('proofcut:updateState', listener as never);
  },
});
