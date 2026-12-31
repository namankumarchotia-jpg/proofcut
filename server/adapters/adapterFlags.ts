/**
 * Phase 4 adapter feature flags.
 *
 * Every Phase 4 adapter is optional and OFF by default. A flag only
 * turns an adapter on when its env var is explicitly set to one of
 * 1 / true / yes / on (case-insensitive). Anything else — unset,
 * empty, 0, false, or a typo — keeps the adapter disabled, so a
 * missing binary or missing API key can never break a render or CI.
 * This mirrors the existing yt-dlp rung: lazy, external, and honest
 * about being unavailable.
 */

export type AdapterName =
  | 'ffmpegQa'
  | 'preprocess'
  | 'captions'
  | 'licenceGate'
  | 'renderLog';

export const ADAPTER_FLAG_ENV: Record<AdapterName, string> = {
  ffmpegQa: 'PROOFCUT_ADAPTER_FFMPEG_QA',
  preprocess: 'PROOFCUT_ADAPTER_PREPROCESS',
  captions: 'PROOFCUT_ADAPTER_CAPTIONS',
  licenceGate: 'PROOFCUT_ADAPTER_LICENCE_GATE',
  renderLog: 'PROOFCUT_ADAPTER_RENDER_LOG',
};

const TRUTHY = new Set(['1', 'true', 'yes', 'on']);

/** True only when the adapter's flag env var is explicitly truthy. */
export function isAdapterEnabled(
  name: AdapterName,
  env: Record<string, string | undefined> = process.env,
): boolean {
  const raw = env[ADAPTER_FLAG_ENV[name]];
  if (typeof raw !== 'string') return false;
  return TRUTHY.has(raw.trim().toLowerCase());
}

/**
 * Honest adapter status. `disabled` = flag off (nothing was probed).
 * `missing` = flag on but the external tool/key is absent; the
 * feature skips cleanly and says why. `available` = flag on and the
 * tool/key was found. Never report `available` without a check.
 */
export type DisabledStatus = { status: 'disabled'; detail: string };

export type AdapterStatus =
  | DisabledStatus
  | { status: 'missing'; detail: string }
  | { status: 'available'; detail: string };

export function disabledStatus(name: AdapterName): DisabledStatus {
  return {
    status: 'disabled',
    detail: `Adapter "${name}" is off. Set ${ADAPTER_FLAG_ENV[name]}=1 to enable it.`,
  };
}
