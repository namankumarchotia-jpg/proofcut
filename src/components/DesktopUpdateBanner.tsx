import { useEffect, useState } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import { getDesktopBridge, validateDesktopUpdateState, type DesktopUpdateState } from '../lib/desktopBridge';

/**
 * Desktop-only auto-update banner. Hidden on the web (no bridge).
 * Plain language: downloading in background, restart to update.
 */
export function DesktopUpdateBanner() {
  const [state, setState] = useState<DesktopUpdateState | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const bridge = getDesktopBridge();
    if (!bridge) return;
    let alive = true;
    bridge.updateStatus().then((s) => alive && setState(validateDesktopUpdateState(s))).catch(() => undefined);
    const off = bridge.onUpdateState((s) => alive && setState(validateDesktopUpdateState(s)));
    return () => {
      alive = false;
      off();
    };
  }, []);

  const bridge = getDesktopBridge();
  if (!bridge || !state) return null;
  const show =
    !dismissed &&
    (state.phase === 'available' ||
      state.phase === 'downloading' ||
      state.phase === 'downloaded');
  if (!show) {
    // Quiet footer line so users can see version + check manually.
    return (
      <div className="flex items-center justify-between gap-2 text-xs text-[#454B66]">
        <span>
          Desktop app {state.currentVersion}
          {state.phase === 'disabled' ? ' · updates off in dev build' : ''}
        </span>
        {state.phase !== 'disabled' && (
          <button
            type="button"
            className="inline-flex min-h-11 items-center gap-1 px-2 font-medium text-[#B92C14] hover:underline"
            onClick={() => void bridge.checkForUpdates().then((s) => setState(validateDesktopUpdateState(s))).catch(() => undefined)}
          >
            <RefreshCw className="h-3.5 w-3.5" /> Check for updates
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      role="status"
      className="space-y-2 border border-[#E8A58F] bg-[#FDECE6] px-3 py-2 text-xs text-[#171A2E]"
    >
      <p className="flex items-start gap-1.5">
        <Download className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B92C14]" />
        <span>{state.message}</span>
      </p>
      {state.phase === 'downloading' && state.percent !== null && (
        <div className="h-1.5 w-full bg-[#FFFFFF]" aria-label={`Download ${state.percent}%`}>
          <div className="h-full bg-[#B92C14]" style={{ width: `${state.percent}%` }} />
        </div>
      )}
      {state.canRestartToUpdate && (
        <div className="flex gap-2">
          <button
            type="button"
            className="min-h-11 bg-[#B92C14] px-3 font-semibold text-[#FFFFFF] hover:bg-[#8F210E]"
            onClick={() => void bridge.installUpdate()}
          >
            Restart to update
          </button>
          <button
            type="button"
            className="min-h-11 border border-[#8B93B8] bg-[#FFFFFF] px-3 font-medium"
            onClick={() => setDismissed(true)}
          >
            Later — installs when I quit
          </button>
        </div>
      )}
    </div>
  );
}
