/**
 * Pure, deterministic logic for human voice recording, take persistence,
 * mic availability error mapping, and voiceover track selection.
 */

export interface HumanVoiceTake {
  audioDataUrl: string;
  mimeType: string;
  durationSeconds: number;
  recordedAt: string;
}

export type VoiceoverSourceId = 'human' | 'elevenlabs' | 'gemini_tts' | 'edge_tts';

export interface VoiceoverSelectionOptions {
  humanTake?: HumanVoiceTake | null;
  elevenLabsPaid?: boolean;
  geminiTtsAvailable?: boolean;
  edgeTtsAvailable?: boolean;
}

export interface VoiceoverSelectionResult {
  source: VoiceoverSourceId;
  label: string;
  displayVoiceLabel: string;
  take?: HumanVoiceTake;
}

export const MIC_UNAVAILABLE_MESSAGE = 'Microphone unavailable — using AI voice instead';

export type MicAvailabilityErrorReason =
  | 'not_allowed'
  | 'not_found'
  | 'overconstrained'
  | 'unsupported'
  | 'unknown';

export interface MicErrorResult {
  isUnavailable: boolean;
  reason: MicAvailabilityErrorReason;
  message: string;
}

/**
 * Validates that a take genuinely exists: non-empty audio data and duration > 0.
 * Never claims a recording exists when it does not.
 */
export function isValidHumanVoiceTake(take: unknown): take is HumanVoiceTake {
  if (!take || typeof take !== 'object') return false;
  const t = take as Partial<HumanVoiceTake>;
  return (
    typeof t.audioDataUrl === 'string' &&
    t.audioDataUrl.trim().length > 0 &&
    typeof t.durationSeconds === 'number' &&
    !Number.isNaN(t.durationSeconds) &&
    t.durationSeconds > 0
  );
}

/**
 * Key format: proofcut.human-voice-take.<projectId>
 */
export function getHumanVoiceStorageKey(projectId: string): string {
  const safeId = (projectId || 'default').trim();
  return `proofcut.human-voice-take.${safeId}`;
}

/**
 * Loads a saved human take from localStorage for a given project/workspace.
 */
export function loadHumanVoiceTake(projectId: string): HumanVoiceTake | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(getHumanVoiceStorageKey(projectId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return isValidHumanVoiceTake(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Persists a validated human take to localStorage for a project.
 */
export function saveHumanVoiceTake(projectId: string, take: HumanVoiceTake): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  if (!isValidHumanVoiceTake(take)) return false;
  try {
    window.localStorage.setItem(getHumanVoiceStorageKey(projectId), JSON.stringify(take));
    return true;
  } catch {
    return false;
  }
}

/**
 * Removes a kept human voice take from localStorage.
 */
export function removeHumanVoiceTake(projectId: string): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(getHumanVoiceStorageKey(projectId));
  } catch {
    // Ignore storage errors
  }
}

/**
 * Formats the live voice status for display:
 * "Human voice take: recorded — 12s" or "Human voice take: not recorded"
 */
export function formatHumanVoiceStatus(take?: HumanVoiceTake | null): string {
  if (isValidHumanVoiceTake(take)) {
    const sec = Math.max(1, Math.round(take.durationSeconds));
    return `Human voice take: recorded — ${sec}s`;
  }
  return 'Human voice take: not recorded';
}

/**
 * Maps browser getUserMedia / mediaDevices errors to the honest unavailable message.
 */
export function mapMicError(error: unknown): MicErrorResult {
  const errName =
    error && typeof error === 'object' && 'name' in error
      ? String((error as { name?: unknown }).name)
      : error instanceof Error
      ? error.name
      : typeof error === 'string'
      ? error
      : '';

  let reason: MicAvailabilityErrorReason = 'unknown';

  if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
    reason = 'not_allowed';
  } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
    reason = 'not_found';
  } else if (errName === 'OverconstrainedError' || errName === 'ConstraintNotSatisfiedError') {
    reason = 'overconstrained';
  } else if (errName === 'UnsupportedError' || !error) {
    reason = 'unsupported';
  }

  return {
    isUnavailable: true,
    reason,
    message: MIC_UNAVAILABLE_MESSAGE,
  };
}

/**
 * Checks whether the browser navigator object provides mediaDevices.getUserMedia.
 */
export function checkMicSupport(nav?: Partial<Navigator>): MicErrorResult | null {
  if (!nav || !nav.mediaDevices || typeof nav.mediaDevices.getUserMedia !== 'function') {
    return {
      isUnavailable: true,
      reason: 'unsupported',
      message: MIC_UNAVAILABLE_MESSAGE,
    };
  }
  return null;
}

/**
 * Selects the voiceover source in strict priority order:
 * 1. Human take (if valid take exists with duration > 0)
 * 2. ElevenLabs (if paid commercial tier)
 * 3. Gemini TTS (if available)
 * 4. edge-tts (local free fallback)
 */
export function selectVoiceoverSource(
  options: VoiceoverSelectionOptions = {}
): VoiceoverSelectionResult {
  if (isValidHumanVoiceTake(options.humanTake)) {
    const sec = Math.max(1, Math.round(options.humanTake.durationSeconds));
    return {
      source: 'human',
      label: 'Human take',
      displayVoiceLabel: `Voice: Human take (recorded, ${sec}s)`,
      take: options.humanTake,
    };
  }

  if (options.elevenLabsPaid === true) {
    return {
      source: 'elevenlabs',
      label: 'ElevenLabs',
      displayVoiceLabel: 'Voice: ElevenLabs (paid)',
    };
  }

  const geminiAvailable = options.geminiTtsAvailable ?? true;
  if (geminiAvailable) {
    return {
      source: 'gemini_tts',
      label: 'Gemini TTS',
      displayVoiceLabel: 'Voice: Gemini TTS',
    };
  }

  return {
    source: 'edge_tts',
    label: 'edge-tts',
    displayVoiceLabel: 'Voice: edge-tts',
  };
}
