import { Component, type ErrorInfo, type ReactNode } from 'react';

interface TabErrorBoundaryProps {
  resetKey: string;
  children: ReactNode;
}

interface TabErrorBoundaryState {
  error: Error | null;
}

const RELOAD_STORAGE_KEY = 'proofcut-stale-module-reload';
const RELOAD_COOLDOWN_MS = 10_000;

export function isStaleModuleError(error: Error): boolean {
  const msg = `${error.name}: ${error.message}`;
  return /Invalid hook call|Cannot read properties of null \(reading 'use|Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module/i.test(
    msg,
  );
}

export class TabErrorBoundary extends Component<TabErrorBoundaryProps, TabErrorBoundaryState> {
  state: TabErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): TabErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, _info: ErrorInfo) {
    if (!isStaleModuleError(error)) return;
    try {
      const lastReload = Number(window.sessionStorage.getItem(RELOAD_STORAGE_KEY) || '0');
      const now = Date.now();
      if (!Number.isFinite(lastReload) || now - lastReload > RELOAD_COOLDOWN_MS) {
        window.sessionStorage.setItem(RELOAD_STORAGE_KEY, String(now));
        window.location.reload();
      }
    } catch {
      // sessionStorage unavailable — render manual reload button instead
    }
  }

  componentDidUpdate(prevProps: TabErrorBoundaryProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.error) {
      this.setState({ error: null });
    }
  }

  render() {
    if (!this.state.error) {
      return this.props.children;
    }

    const stale = isStaleModuleError(this.state.error);
    return (
      <div role="alert" className="border border-[#991B1B] bg-[#FDECEA] p-5 space-y-3 text-sm text-[#171A2E]">
        <p className="font-semibold text-[#991B1B]">
          {stale ? 'This screen needs a quick refresh to match the updated app.' : 'Something went wrong loading this screen.'}
        </p>
        <p className="text-xs text-[#454B66]">{this.state.error.message}</p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="min-h-11 px-4 py-2 text-xs font-semibold bg-[#B92C14] text-[#FFFFFF] border border-[#B92C14] hover:bg-[#8F210E] cursor-pointer"
          >
            Reload page
          </button>
          <button
            type="button"
            onClick={() => this.setState({ error: null })}
            className="min-h-11 px-4 py-2 text-xs font-medium border border-[#C6CCE4] bg-[#FFFFFF] text-[#171A2E] hover:border-[#B92C14] cursor-pointer"
          >
            Try again
          </button>
        </div>
      </div>
    );
  }
}
