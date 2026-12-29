/**
 * Pure, deterministic logic for human voice recording, take persistence,
 * mic availability error mapping, and voiceover track selection.
 */
import { captionHasSensitivePattern, stripCaptionInvisible } from './captionRules';

// Batch 69 owner fix (batch68 hunt #5): a phone audioVoicePath
// echoed in blockedReason, a phone mimeType echoed in take
// problems, and phone/guarantee script lines canonicalised
// verbatim. Forged values are named as a class, never quoted;
// unsafe script lines withhold the whole canonical form.
const INVISIBLE_B69 = /[\u0000-\u001f\u007f\u00ad\u034f\u061c\u180b-\u180f\u200b\u200e\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const CLAIM_B69 = /\bguarantee[ds]?\b|\b(all rights cleared|rights cleared|cleared for (commercial|use)|fully cleared|licen[cs]e cleared|clearance granted|commercial use allowed)\b/i;
const INJECTION_B69 = /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool call)\s*>/i;
function unsafeTextB69(v: unknown, max: number): boolean {
  if (typeof v !== 'string' || v.length > max
    || INVISIBLE_B69.test(v.replace(/[\t\n\r]/g, ''))) return true;
  const folded = stripCaptionInvisible(v.normalize('NFKC'))
    .replace(/[-_/]+/g, ' ')
    .replace(/\b(?:[a-z] )+[a-z]\b/gi, (m) => m.replace(/ /g, ''));
  return captionHasSensitivePattern(v) || CLAIM_B69.test(folded)
    || INJECTION_B69.test(folded)
    || /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\d[\d .-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9);
}

export interface HumanVoiceTake {
  audioDataUrl: string;
  mimeType: string;
  durationSeconds: number;
  recordedAt: string;
  /** Batch 8: script this take was recorded to (guided flow binding). */
  scriptHash?: string;
  scriptLines?: string[];
}

export type VoiceoverSourceId = 'human' | 'elevenlabs' | 'gemini_tts' | 'edge_tts' | 'none';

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
  /** False when no source is actually available — never invent one. */
  available: boolean;
  blockedReason?: string;
}

// Batch 40: no AI-voice promise — a TTS lane exists only when a
// provider is actually configured (see selectVoiceoverSource).
export const MIC_UNAVAILABLE_MESSAGE =
  'Microphone unavailable — record later, or configure a TTS provider in Setup & Health';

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
 * Batch 34: a take is evidence, not a label. Any non-empty string
 * ("hello", "javascript:…", a dummy "file") used to count as a
 * recorded human take and win over paid TTS, with Infinity duration
 * rendering as "recorded — Infinitys".
 *
 * Batch 40: shape alone still lied — a 3-byte base64 payload
 * ("AAAA") claiming 600s recorded in year 2999 was a "valid" take,
 * while a real Chrome take ("audio/webm;codecs=opus") was rejected
 * for its codecs parameter. A valid take now must carry:
 *  - a supported audio mime (the guided-take formats), parameters
 *    like ;codecs=opus allowed, data-URL mime matching mimeType;
 *  - canonical base64 whose decoded bytes sniff as that format
 *    (magic bytes, not the label);
 *  - a payload size plausible for the claimed duration
 *    [500 B/s, 2 MB/s], at least 1 KiB, at most the 10 MiB
 *    guided-take cap;
 *  - a finite duration in [0.5, 600]s and a parseable recordedAt
 *    that is not in the future (5 min clock skew allowed).
 */
export const HUMAN_TAKE_MIN_BYTES = 1024;
export const HUMAN_TAKE_MAX_BYTES = 10 * 1024 * 1024;
export const HUMAN_TAKE_MIN_BYTES_PER_SECOND = 500;
export const HUMAN_TAKE_MAX_BYTES_PER_SECOND = 2_000_000;
export const HUMAN_TAKE_MIN_DURATION_SECONDS = 0.5;
export const HUMAN_TAKE_MAX_DURATION_SECONDS = 600;

/** Formats the guided-take upload accepts; anything else cannot ship. */
const SUPPORTED_TAKE_MIMES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/mpeg',
  'audio/wav',
  'audio/x-wav',
  'audio/ogg',
  'audio/aac',
]);

/** Base mime of "audio/webm;codecs=opus" -> "audio/webm", else null. */
function baseAudioMime(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const m = value.trim().toLowerCase().match(
    /^(audio\/[a-z0-9.+-]+)((?:\s*;\s*[a-z0-9-]+=[a-z0-9.,"_-]+)*)$/
  );
  return m ? m[1] : null;
}

const B64_VALUES: Record<string, number> = Object.fromEntries(
  [...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'].map((c, i) => [c, i])
);

/** Decode only the head of a base64 payload (magic-byte sniffing). */
function decodeBase64Head(b64: string, maxBytes: number): number[] {
  const bytes: number[] = [];
  const chars = Math.min(b64.length, Math.ceil(maxBytes / 3) * 4);
  for (let i = 0; i + 4 <= chars && bytes.length < maxBytes; i += 4) {
    const v = [0, 1, 2, 3].map((j) => B64_VALUES[b64[i + j]] ?? 0);
    bytes.push((v[0] << 2) | (v[1] >> 4), ((v[1] & 15) << 4) | (v[2] >> 2), ((v[2] & 3) << 6) | v[3]);
  }
  return bytes.slice(0, maxBytes);
}

const asciiAt = (bytes: number[], offset: number, text: string): boolean =>
  [...text].every((c, i) => bytes[offset + i] === c.charCodeAt(0));

/** Magic bytes must agree with the claimed format — labels lie. */
function sniffTakeFormat(mime: string, head: number[], decodedBytes: number): boolean {
  switch (mime) {
    case 'audio/webm': // EBML header
      return head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3;
    case 'audio/mp4':
    case 'audio/m4a':
    case 'audio/x-m4a': { // ISO-BMFF ftyp box, not truncated
      if (!asciiAt(head, 4, 'ftyp')) return false;
      const boxSize = ((head[0] << 24) | (head[1] << 16) | (head[2] << 8) | head[3]) >>> 0;
      return boxSize === 0 || boxSize === 1 || (boxSize >= 8 && boxSize <= decodedBytes);
    }
    case 'audio/mpeg': // ID3 tag or MPEG audio frame sync
      return asciiAt(head, 0, 'ID3') || (head[0] === 0xff && (head[1] & 0xe0) === 0xe0 && (head[1] & 0x06) !== 0);
    case 'audio/wav':
    case 'audio/x-wav': { // RIFF/WAVE, declared size must fit the payload
      if (!asciiAt(head, 0, 'RIFF') || !asciiAt(head, 8, 'WAVE')) return false;
      const riffSize = (head[4] | (head[5] << 8) | (head[6] << 16) | (head[7] << 24)) >>> 0;
      return riffSize === 0xffffffff || riffSize + 8 <= decodedBytes;
    }
    case 'audio/ogg': // Ogg capture pattern
      return asciiAt(head, 0, 'OggS');
    case 'audio/aac': // ADTS frame sync (layer bits always 00)
      return head[0] === 0xff && (head[1] & 0xf6) === 0xf0;
    default:
      return false;
  }
}

export function humanTakeProblems(take: unknown, nowMs: number = Date.now()): string[] {
  if (!take || typeof take !== 'object' || Array.isArray(take)) {
    return ['human take is not an object'];
  }
  const t = take as Partial<HumanVoiceTake>;
  const problems: string[] = [];
  const mime = baseAudioMime(t.mimeType);
  if (!mime) {
    problems.push('mimeType (withheld) is not an audio/* type');
  } else if (!SUPPORTED_TAKE_MIMES.has(mime)) {
    problems.push(`mimeType is not a supported take format (${[...SUPPORTED_TAKE_MIMES].join(', ')}) — supplied value withheld`);
  }

  const durationOk =
    typeof t.durationSeconds === 'number' &&
    Number.isFinite(t.durationSeconds) &&
    t.durationSeconds >= HUMAN_TAKE_MIN_DURATION_SECONDS &&
    t.durationSeconds <= HUMAN_TAKE_MAX_DURATION_SECONDS;
  if (!durationOk) {
    problems.push(
      `durationSeconds is not finite in [${HUMAN_TAKE_MIN_DURATION_SECONDS},${HUMAN_TAKE_MAX_DURATION_SECONDS}] — supplied value withheld`
    );
  }

  const dataUrl = typeof t.audioDataUrl === 'string' ? t.audioDataUrl.trim() : '';
  const match = dataUrl.match(/^data:([^;,]+(?:;[^;,=]+=[^;,]+)*);base64,([A-Za-z0-9+/]+={0,2})$/i);
  if (!match) {
    problems.push('audioDataUrl is not a base64 audio data URL — a bare string is not a recorded take');
  } else {
    const urlMime = baseAudioMime(match[1]);
    if (!urlMime) {
      problems.push('audioDataUrl is not a base64 audio data URL — a bare string is not a recorded take');
    } else if (mime && urlMime !== mime) {
      problems.push('audioDataUrl mime does not match mimeType');
    }
    const b64 = match[2];
    if (b64.length % 4 !== 0) {
      problems.push('audioDataUrl base64 is not canonical (length not a multiple of 4)');
    } else {
      const padding = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
      const decodedBytes = (b64.length / 4) * 3 - padding;
      if (decodedBytes < HUMAN_TAKE_MIN_BYTES) {
        problems.push(`take payload ${decodedBytes}B is below the ${HUMAN_TAKE_MIN_BYTES}B minimum — not a recording`);
      }
      if (decodedBytes > HUMAN_TAKE_MAX_BYTES) {
        problems.push(`take payload ${decodedBytes}B exceeds the ${HUMAN_TAKE_MAX_BYTES}B guided-take cap`);
      }
      if (durationOk) {
        const duration = t.durationSeconds as number;
        if (decodedBytes < duration * HUMAN_TAKE_MIN_BYTES_PER_SECOND) {
          problems.push(
            `take payload ${decodedBytes}B cannot carry ${duration}s of audio (<${HUMAN_TAKE_MIN_BYTES_PER_SECOND} B/s) — duration claim withheld`
          );
        }
        if (decodedBytes > duration * HUMAN_TAKE_MAX_BYTES_PER_SECOND) {
          problems.push(
            `take payload ${decodedBytes}B is implausibly large for ${duration}s of audio (>${HUMAN_TAKE_MAX_BYTES_PER_SECOND} B/s) — duration claim withheld`
          );
        }
      }
      if (mime && SUPPORTED_TAKE_MIMES.has(mime) && urlMime === mime) {
        if (!sniffTakeFormat(mime, decodeBase64Head(b64, 16), decodedBytes)) {
          problems.push(`take payload bytes do not sniff as ${mime} — format label withheld`);
        }
      }
    }
  }

  if (t.scriptLines !== undefined
    && (!Array.isArray(t.scriptLines) || t.scriptLines.length > 200
      || t.scriptLines.some((l) => typeof l !== 'string'
        || unsafeTextB69(l, 2000)))) {
    problems.push('scriptLines corrupt or carry sensitive/guarantee text — withheld, take not bound to that script');
  }
  if (t.scriptHash !== undefined
    && (typeof t.scriptHash !== 'string'
      || !/^script-[0-9a-f]{16}$/.test(t.scriptHash))) {
    problems.push('scriptHash is not a script-<16 hex> binding — supplied value withheld');
  }
  const recordedMs = typeof t.recordedAt === 'string' ? Date.parse(t.recordedAt) : NaN;
  if (!Number.isFinite(recordedMs)) {
    problems.push('recordedAt is not a parseable date');
  } else if (Number.isFinite(nowMs) && recordedMs > nowMs + 5 * 60_000) {
    problems.push('recordedAt is in the future — take evidence corrupt');
  }
  return problems;
}

/** Never claims a recording exists when it does not. */
export function isValidHumanVoiceTake(take: unknown): take is HumanVoiceTake {
  return humanTakeProblems(take).length === 0;
}

/**
 * Key format: proofcut.human-voice-take.<projectId>
 */
export function getHumanVoiceStorageKey(projectId: string): string {
  // Batch 52: never splice a raw projectId into the key — a
  // traversal/newline/phone-shaped id must not become key material
  // or collide with another project's take. Plain ids (the shape
  // workspace ids actually take) pass through unchanged; anything
  // else maps to a deterministic hash bucket, so distinct corrupt
  // ids still get distinct keys without echoing their content.
  const raw = typeof projectId === 'string' ? projectId.trim() : '';
  if (/^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/.test(raw) && !raw.includes('..')) {
    return `proofcut.human-voice-take.${raw}`;
  }
  if (!raw) return 'proofcut.human-voice-take.default';
  let hash = 0xcbf29ce484222325n;
  for (const byte of new TextEncoder().encode(raw)) {
    hash ^= BigInt(byte);
    hash = (hash * 0x100000001b3n) & ((1n << 64n) - 1n);
  }
  return `proofcut.human-voice-take.invalid-${hash.toString(16).padStart(16, '0')}`;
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
 * 1. Human take (only a validated take — see humanTakeProblems)
 * 2. ElevenLabs (if paid commercial tier)
 * 3. Gemini TTS (if available)
 * 4. edge-tts (free fallback: Microsoft online service via local CLI, not local synthesis)
 * Batch 34: availability is boolean-exact (the string "false" is not
 * available), and when every source is unavailable the verdict is
 * 'none' / blocked — legacy still returned edge-tts.
 * Batch 40: an omitted flag is unavailable, never assumed available
 * (selectVoiceoverSource({}) used to invent Gemini TTS). Callers
 * must pass availability measured from real configured provider
 * state — see voiceAvailabilityFromProviderStatus.
 */
export function selectVoiceoverSource(
  options: VoiceoverSelectionOptions = {}
): VoiceoverSelectionResult {
  if (!options || typeof options !== 'object' || Array.isArray(options)) {
    options = {};
  }
  if (isValidHumanVoiceTake(options.humanTake)) {
    const sec = Math.max(1, Math.round(options.humanTake.durationSeconds));
    return {
      source: 'human',
      label: 'Human take',
      displayVoiceLabel: `Voice: Human take (recorded, ${sec}s)`,
      take: options.humanTake,
      available: true,
    };
  }

  if (options.elevenLabsPaid === true) {
    return {
      source: 'elevenlabs',
      label: 'ElevenLabs',
      displayVoiceLabel: 'Voice: ElevenLabs (paid)',
      available: true,
    };
  }

  if (options.geminiTtsAvailable === true) {
    return {
      source: 'gemini_tts',
      label: 'Gemini TTS',
      displayVoiceLabel: 'Voice: Gemini TTS',
      available: true,
    };
  }

  if (options.edgeTtsAvailable === true) {
    return {
      source: 'edge_tts',
      label: 'edge-tts',
      displayVoiceLabel: 'Voice: edge-tts',
      available: true,
    };
  }

  return {
    source: 'none',
    label: 'No voice source',
    displayVoiceLabel: 'Voice: none available — record a take or enable a TTS source',
    available: false,
    blockedReason:
      'no voice source is available (no valid human take and no TTS provider is configured/available: ElevenLabs paid, Gemini TTS and edge-tts all unconfirmed)',
  };
}


/**
 * Batch 40: derive TTS availability from real configured provider
 * state (GET /api/providers/status entries), never from a default.
 * A lane is available only when its provider entry exists, reports
 * configured === true, and its last probe did not fail. ElevenLabs
 * "configured" on the server already means key + paid-tier flag.
 * Unknown/missing/corrupt state is unavailable.
 */
export function voiceAvailabilityFromProviderStatus(providers: unknown): {
  elevenLabsPaid: boolean;
  geminiTtsAvailable: boolean;
  edgeTtsAvailable: boolean;
} {
  const configured = (id: string): boolean => {
    if (!Array.isArray(providers)) return false;
    const entries = providers.filter(
      (p): p is Record<string, unknown> =>
        typeof p === 'object' && p !== null && !Array.isArray(p) &&
        (p as Record<string, unknown>).id === id
    );
    // Batch 52: duplicate entries for one provider are corrupt
    // state — fail closed instead of reading whichever came first.
    if (entries.length !== 1) return false;
    const entry = entries[0];
    if (entry.configured !== true) return false;
    if (entry.status === undefined || entry.status === null) return true;
    if (typeof entry.status !== 'string') return false;
    // Case/whitespace-insensitive: 'failed' is as unavailable as
    // 'Failed' (batch 51 hunt: lowercase read as available).
    const status = entry.status.trim().toLowerCase().replace(/[_-]+/g, ' ');
    return status !== 'failed' && status !== 'unavailable' &&
      status !== 'needs key';
  };
  return {
    elevenLabsPaid: configured('elevenlabs'),
    geminiTtsAvailable: configured('gemini-tts'),
    edgeTtsAvailable: configured('edge-tts'),
  };
}

// ── Batch 8: script-hash binding ────────────────────────────────────

/** Canonical script form: trimmed non-empty lines, order preserved. */
export function canonicalScriptLines(lines: readonly string[] | undefined | null): string[] {
  // Any corrupt/sensitive/guarantee/unbounded line withholds the
  // whole canonical form ([]): dropping just that line would let
  // an edited script hash as the recorded one.
  if (!Array.isArray(lines) || lines.length > 200
    || lines.some((l) => typeof l !== 'string' || unsafeTextB69(l, 2000))) {
    return [];
  }
  return lines.map((l) => l.trim()).filter(Boolean);
}

/**
 * Deterministic hash of the exact script a guided take was recorded
 * to. FNV-1a 64-bit (same tamper-evidence level as the approval
 * fingerprint — detects script edits, not a cryptographic signature).
 * Shared by browser and server so both sides agree on staleness.
 */
export function scriptHashForLines(lines: readonly string[] | undefined | null): string {
  // Batch 52: length-prefix every line. The old '\n' join made
  // ['a\nb'] collide with ['a', 'b'], so an edited script could
  // read as the script a take was recorded to. The output format
  // stays script-<16 hex> (stored-shape compatible); hashes minted
  // before this change simply read as stale against the new
  // encoding — fail-safe, never falsely current.
  const canonical = canonicalScriptLines(lines);
  const encoder = new TextEncoder();
  const framed = `${canonical.length}:` + canonical
    .map((line) => `${encoder.encode(line).length}:${line}`)
    .join('');
  const bytes = encoder.encode(framed);
  let hash = 0xcbf29ce484222325n;
  for (const byte of bytes) {
    hash ^= BigInt(byte);
    hash = (hash * 0x100000001b3n) & ((1n << 64n) - 1n);
  }
  return `script-${hash.toString(16).padStart(16, '0')}`;
}

/** True when a take bound to `boundHash` no longer matches the script. */
export function isTakeStaleForScript(
  boundHash: string | undefined | null,
  currentLines: readonly string[] | undefined | null
): boolean {
  if (!boundHash) return false; // unbound legacy take: unknown, not stale
  return boundHash !== scriptHashForLines(currentLines);
}

// ── Per-cell take/TTS script binding (20 Dec panel fix) ──────────────
//
// Root cause: the 20 Dec fitness panel cell heard the finance human
// take under a squat script. The headless voiceTakeFilePath lane
// accepted a bare audio file with no declaration of which script it
// reads, segment-aligned it to whatever scenes were generated, and
// labelled it human_take — so one fixture take could serve every
// cell and nothing compared audio to script. The guided-take lane
// already hash-binds; this extends the same binding to every voice
// source: audio carries the hash of the normalized lines it reads,
// the run stores the binding, and a mismatch (or unbound human
// audio) blocks approval/render fail-closed, disclosed. Matching
// passes. TTS generated from the run narration is bound by
// construction; a refused take falls to disclosed TTS/text-led,
// never to a fabricated "human" label.

export const VOICE_SCRIPT_BINDING_VERSION = 'voice-script-binding-v1-2026-12-20' as const;

export interface VoiceScriptBindingRecord {
  version: typeof VOICE_SCRIPT_BINDING_VERSION;
  source: 'human_take' | 'tts' | 'none';
  scriptHash: string;
  runScriptHash: string;
  status: 'matched' | 'mismatched' | 'unbound' | 'no_audio';
  disclosure: string;
  rejectedTake?: { boundScriptHash: string | null; reason: string };
}

const SCRIPT_HASH_SHAPE = /^script-[0-9a-f]{16}$/;

/**
 * Resolve the script hash a supplied human take declares it reads,
 * from declared lines and/or a declared hash. Both supplied and
 * disagreeing, a malformed hash, or lines that canonicalise to
 * nothing all read as unbound (null) — fail closed, never guessed.
 */
export function declaredTakeScriptHash(input: {
  scriptLines?: readonly string[] | null;
  scriptHash?: string | null;
}): string | null {
  const linesHash =
    input.scriptLines && canonicalScriptLines(input.scriptLines).length > 0
      ? scriptHashForLines(input.scriptLines)
      : null;
  const hash =
    typeof input.scriptHash === 'string' && SCRIPT_HASH_SHAPE.test(input.scriptHash.trim())
      ? input.scriptHash.trim()
      : null;
  if (linesHash && hash && linesHash !== hash) return null;
  return linesHash ?? hash;
}

export interface TakeBindingAssessment {
  /** True only when the take's declared hash equals the run script hash. */
  matched: boolean;
  boundScriptHash: string | null;
  runScriptHash: string;
  reason: string;
}

/** Compare a take's declared script binding against the run script. */
export function assessTakeScriptBinding(input: {
  boundScriptHash: string | null;
  runLines: readonly string[] | undefined | null;
}): TakeBindingAssessment {
  const runScriptHash = scriptHashForLines(input.runLines);
  if (!input.boundScriptHash) {
    return {
      matched: false,
      boundScriptHash: null,
      runScriptHash,
      reason:
        'Human take is unbound: it declares no script hash/lines, so which script the audio reads is unverified. ' +
        'Refused fail-closed — declare the exact lines the take was recorded to (voiceTakeScriptLines/voiceTakeScriptHash), ' +
        'record a guided take to this script, or use the disclosed TTS path. No human voice is fabricated.',
    };
  }
  if (input.boundScriptHash !== runScriptHash) {
    return {
      matched: false,
      boundScriptHash: input.boundScriptHash,
      runScriptHash,
      reason:
        `Human take script mismatch: take is bound to ${input.boundScriptHash} but this run's script hashes to ` +
        `${runScriptHash}. The audio reads a different script than these scenes claim, so it is refused for this ` +
        'run/cell — supply a take recorded to this exact script, or use the disclosed TTS path.',
    };
  }
  return {
    matched: true,
    boundScriptHash: input.boundScriptHash,
    runScriptHash,
    reason: `Human take bound to this run's script (${runScriptHash}); script hash matches.`,
  };
}

/** Binding record for audio that is on the run (or text-led none). */
export function buildVoiceScriptBinding(input: {
  source: 'human_take' | 'tts' | 'none';
  /** Hash of the lines the audio reads; defaults to the run hash for TTS. */
  boundScriptHash?: string | null;
  runLines: readonly string[] | undefined | null;
  rejectedTake?: { boundScriptHash: string | null; reason: string };
}): VoiceScriptBindingRecord {
  const runScriptHash = scriptHashForLines(input.runLines);
  if (input.source === 'none') {
    return {
      version: VOICE_SCRIPT_BINDING_VERSION,
      source: 'none',
      scriptHash: runScriptHash,
      runScriptHash,
      status: 'no_audio',
      disclosure: input.rejectedTake
        ? `Text-led (no voice audio). ${input.rejectedTake.reason}`
        : 'Text-led (no voice audio); nothing to bind.',
      ...(input.rejectedTake ? { rejectedTake: input.rejectedTake } : {}),
    };
  }
  const scriptHash = input.boundScriptHash ?? runScriptHash;
  const matched = scriptHash === runScriptHash;
  return {
    version: VOICE_SCRIPT_BINDING_VERSION,
    source: input.source,
    scriptHash,
    runScriptHash,
    status: matched ? 'matched' : 'mismatched',
    disclosure:
      (input.source === 'tts'
        ? `Disclosed synthetic TTS generated from this run's narration, bound to script ${scriptHash}. ` +
          'Disclosed-TTS ceiling: synthetic voice, never a human take — it cannot earn human-voice ' +
          'authenticity, and voice/originality stay capped by the disclosed TTS (and by missing ' +
          'creator material) until a script-bound human take replaces it.'
        : matched
          ? `Human take bound to this run's script (${scriptHash}); script hash matches.`
          : `Human take bound to ${scriptHash} does not match this run's script ${runScriptHash}.`) +
      (input.rejectedTake ? ` ${input.rejectedTake.reason}` : ''),
    ...(input.rejectedTake ? { rejectedTake: input.rejectedTake } : {}),
  };
}

export interface VoiceBindingRunLike {
  scenes?: ReadonlyArray<{ voiceoverLine?: string | null }> | null;
  audioWavBase64?: string | null;
  audioVoicePath?: string | null;
  voiceScriptBinding?: Partial<VoiceScriptBindingRecord> | null;
  guidedTake?: { scriptHash?: string | null; status?: string | null } | null;
}

/**
 * The approval/render gate: recomputed from the run record, never
 * trusting a stored status flag. Returns the refusal reason, or null
 * when the voice may ship. Blocks, fail-closed and disclosed:
 *  - a stored binding whose scriptHash != current scenes hash
 *    (audio reads a different script, or script edited after voicing);
 *  - a stored binding with status mismatched/unbound on voiced audio;
 *  - human_take audio with no binding and no current guided take
 *    (legacy/unbound external audio — which script it reads is
 *    unverified, the exact 20 Dec fitness shape);
 *  - a guided take whose hash no longer matches the scenes.
 * Legacy TTS/text-led runs without a binding pass: TTS is generated
 * from the narration in-pipeline, and new runs always store a
 * binding. No audio passes (text-led is disclosed elsewhere).
 */
export function voiceScriptBindingBlockReason(run: VoiceBindingRunLike): string | null {
  if (!run || typeof run !== 'object') {
    return 'Run record corrupt — voice script binding unmeasured; approval/render blocked until the record is repaired.';
  }
  const lines = Array.isArray(run.scenes)
    ? run.scenes.map((s) => (typeof s?.voiceoverLine === 'string' ? s.voiceoverLine : ''))
    : [];
  const runScriptHash = scriptHashForLines(lines);
  const binding = run.voiceScriptBinding;
  const hasAudio = typeof run.audioWavBase64 === 'string' && run.audioWavBase64.length > 0;
  if (binding && typeof binding === 'object') {
    if (binding.status === 'no_audio' && !hasAudio) return null;
    if (
      typeof binding.scriptHash !== 'string' ||
      !SCRIPT_HASH_SHAPE.test(binding.scriptHash) ||
      binding.scriptHash !== runScriptHash ||
      binding.status !== 'matched'
    ) {
      return (
        'Voice script binding mismatch — approval and render are blocked fail-closed. ' +
        `Audio is bound to ${typeof binding.scriptHash === 'string' && SCRIPT_HASH_SHAPE.test(binding.scriptHash) ? binding.scriptHash : 'an unrecorded/corrupt script hash'} ` +
        `but this run's scenes hash to ${runScriptHash}: the voice does not read the script these scenes claim ` +
        '(wrong take for this cell/run, or the script changed after voicing). Supply a take recorded to this ' +
        'exact script or regenerate with the disclosed TTS path; no approval/render can waive this.'
      );
    }
    return null;
  }
  const guidedHash =
    run.guidedTake && typeof run.guidedTake.scriptHash === 'string'
      ? run.guidedTake.scriptHash
      : null;
  if (guidedHash) {
    return guidedHash === runScriptHash
      ? null
      : 'Guided human take script mismatch — approval and render are blocked fail-closed. ' +
          `Take is bound to ${guidedHash} but this run's scenes hash to ${runScriptHash}; ` +
          're-record to the current script or regenerate with the disclosed TTS path.';
  }
  if (run.audioVoicePath === 'human_take' && hasAudio) {
    return (
      'Unbound human voice audio — approval and render are blocked fail-closed. This run carries a human ' +
      'take with no script-hash binding, so which script the audio reads is unverified (a take recorded for ' +
      'another script/cell must not ship under this one). Rebind by recording a guided take to this script, ' +
      'supply the take with its declared script lines/hash matching this run, or regenerate with the ' +
      'disclosed TTS path.'
    );
  }
  return null;
}

// ── Batch 8: voice disclosure (the synthetic-labelling bug) ─────────
//
// Root cause: the pipeline set `usesAiVoice = Boolean(audioWavBase64)`,
// so a recorded human take (which also lands in audioWavBase64) was
// disclosed as "prebuilt synthetic voice". Disclosure must derive
// from the voice SOURCE, never from the mere presence of audio.
// This resolver is the single canonical derivation; store repair,
// export pack and export manifest all go through it.

export type VoiceDisclosureKind =
  | 'human_recorded'
  | 'synthetic_tts'
  | 'mixed'
  | 'unknown'
  | 'none';

export interface VoiceDisclosureInput {
  /** VoicePathId of the run, when recorded. */
  audioVoicePath?: string | null;
  /** A guided/uploaded human take is attached to the run. */
  hasHumanTake?: boolean;
  /** Some scenes/segments are TTS while others are human. */
  hasSyntheticSegments?: boolean;
  /** Voice audio exists on the run at all. */
  hasAudio?: boolean;
  /** Display name of the TTS voice, for the disclosure text. */
  voiceName?: string | null;
}

export interface VoiceDisclosure {
  kind: VoiceDisclosureKind;
  /** Platform AI-voice label required? Unknown fails closed (true). */
  usesAiVoice: boolean;
  /**
   * Batch 34: true when the voice source is unknown/contradictory
   * (e.g. an unrecognised or cloned-voice path). A blocked voice must
   * not ship — labelling alone does not clear an unverified source,
   * and no human-take claim launders it.
   */
  blocked: boolean;
  blockedReason?: string;
  /** Short noun phrase for disclosure sentences. */
  disclosureBit: string;
  /** Plain label, e.g. "Human-recorded voice". */
  label: string;
}

const TTS_VOICE_PATHS = new Set(['elevenlabs_paid', 'gemini_tts', 'edge_tts']);
// Batch 52: the exported set used to be the live logic set, so
// KNOWN_VOICE_PATHS.add('clone_voice') made a cloned voice read as
// a known no-voice/no-label path. Logic consults a private set;
// the export is a frozen copy whose mutators throw.
const KNOWN_VOICE_PATH_SET = new Set(['human_take', ...TTS_VOICE_PATHS, 'text_led']);
class FrozenVoicePaths extends Set<string> {
  add(): this {
    throw new TypeError('KNOWN_VOICE_PATHS is frozen — voice paths are fixed at build time');
  }
  delete(): boolean {
    throw new TypeError('KNOWN_VOICE_PATHS is frozen — voice paths are fixed at build time');
  }
  clear(): void {
    throw new TypeError('KNOWN_VOICE_PATHS is frozen — voice paths are fixed at build time');
  }
}
export const KNOWN_VOICE_PATHS: ReadonlySet<string> = (() => {
  const frozen = new FrozenVoicePaths();
  for (const path of KNOWN_VOICE_PATH_SET) Set.prototype.add.call(frozen, path);
  return Object.freeze(frozen);
})();

/**
 * Batch 34: voiceName was spliced verbatim into the disclosure
 * sentence, so "Clone of X). No synthetic voice used. (never" rewrote
 * the disclosure. Only a plain display name survives; anything with
 * punctuation, claim words (clone/human/synthetic/never/no…), or
 * invisible characters is dropped, never quoted.
 */
export function sanitizeVoiceName(name: unknown): string | null {
  if (typeof name !== 'string') return null;
  const trimmed = name.trim();
  if (!/^[\p{L}\p{N}][\p{L}\p{N} _-]{0,39}$/u.test(trimmed)) return null;
  if (/\b(clone|cloned|cloning|human|synthetic|never|not|no|ai|real|recorded|voice|guarantee[ds]?|cleared|rights)\b/i
    .test(trimmed.normalize('NFKC').replace(/[-_]+/g, ' '))) {
    return null;
  }
  if (unsafeTextB69(trimmed, 80)) return null;
  // Batch 52: a phone number is not a voice name — an all-digit
  // name, or any 7+ digit run, is dropped rather than disclosed.
  if (/^[\d _-]+$/.test(trimmed) || /\d{7,}/.test(trimmed.replace(/[ _-]/g, ''))) {
    return null;
  }
  return trimmed;
}

const unknownBlocked = (reason: string): VoiceDisclosure => ({
  kind: 'unknown',
  usesAiVoice: true,
  blocked: true,
  blockedReason: reason,
  disclosureBit:
    'voiceover of unverified source (not claimed human-recorded, not claimed uncloned; BLOCKED — do not ship until the voice source is verified and the platform AI disclosure is enabled)',
  label: 'Voice source unverified — BLOCKED, do not ship unlabelled',
});

// Batch 123 owner fix (batch122 hunt #1): snapshot fields
// getter-safely — a throwing getter reads unknown-blocked
// (withheld), never throws echoing its error text.
function snapshotFields<T extends object>(
  obj: T, keys: readonly string[],
): Record<string, unknown> | null {
  const out: Record<string, unknown> = {};
  try {
    for (const k of keys) out[k] = (obj as Record<string, unknown>)[k];
  } catch { return null; }
  return out;
}

export function resolveVoiceDisclosure(input: VoiceDisclosureInput): VoiceDisclosure {
  if (!input || typeof input !== 'object') {
    return unknownBlocked('voice disclosure input is missing — source unverified');
  }
  const snap = snapshotFields(input,
    ['audioVoicePath', 'hasHumanTake', 'hasSyntheticSegments', 'hasAudio', 'voiceName']);
  if (!snap) {
    return unknownBlocked('voice disclosure input is unreadable (withheld) — source unverified');
  }
  input = snap as VoiceDisclosureInput;
  const rawPath = input.audioVoicePath;
  const path = typeof rawPath === 'string' && rawPath.trim() ? rawPath.trim() : undefined;
  // An unrecognised path (cloned/unknown voice, corrupt value) blocks
  // outright — legacy fell through to "no voiceover, no AI label",
  // and a hasHumanTake claim must not launder it into human-recorded.
  if ((rawPath !== undefined && rawPath !== null && path === undefined && typeof rawPath !== 'string') ||
      (path !== undefined && !KNOWN_VOICE_PATH_SET.has(path))) {
    return unknownBlocked(
      'audioVoicePath is not a known voice path (supplied value withheld) — an unknown/cloned voice must not ship unlabelled'
    );
  }
  const human = input.hasHumanTake === true || path === 'human_take';
  const synthetic = input.hasSyntheticSegments === true || (path !== undefined && TTS_VOICE_PATHS.has(path));
  const safeName = sanitizeVoiceName(input.voiceName);
  const voiceName = safeName ? ` (${safeName}, never cloned)` : ' (never cloned)';

  if (human && synthetic) {
    return {
      kind: 'mixed',
      usesAiVoice: true,
      blocked: false,
      disclosureBit: `human-recorded voice mixed with prebuilt synthetic voice${voiceName}`,
      label: 'Mixed human-recorded and synthetic voice',
    };
  }
  if (human) {
    // A text_led path with actual audio contradicts the human claim.
    if (path === 'text_led' && input.hasAudio === true) {
      return unknownBlocked('text_led voice path contradicts attached voice audio — source unverified');
    }
    return {
      kind: 'human_recorded',
      usesAiVoice: false,
      blocked: false,
      disclosureBit: 'human-recorded voice (recorded by the creator, not synthetic, never cloned)',
      label: 'Human-recorded voice',
    };
  }
  if (synthetic) {
    return {
      kind: 'synthetic_tts',
      usesAiVoice: true,
      blocked: false,
      disclosureBit: `prebuilt synthetic voice${voiceName}`,
      label: 'Synthetic voice (disclosed)',
    };
  }
  if (path === 'text_led') {
    // Text-led means no voice audio; audio on a text-led run is an
    // unverified voice, not "no voiceover".
    if (input.hasAudio === true) {
      return unknownBlocked('text_led voice path but voice audio is attached — source unverified');
    }
    return { kind: 'none', usesAiVoice: false, blocked: false, disclosureBit: 'no voiceover', label: 'No voiceover' };
  }
  if (input.hasAudio === true) {
    // Audio exists but its source was never recorded. Never claim
    // human; fail closed on the platform label and block shipping.
    return unknownBlocked('voice audio exists but its source was never recorded');
  }
  if (input.hasAudio === false) {
    return { kind: 'none', usesAiVoice: false, blocked: false, disclosureBit: 'no voiceover', label: 'No voiceover' };
  }
  // Batch 123 (batch122 hunt #1, worst): absent path, hasAudio
  // not explicitly false, and no human/synthetic evidence is
  // UNKNOWN, not "no voiceover" — the old fallthrough stamped
  // kind none / no AI label on a completely unverified voice.
  // Explicit hasAudio:false and text_led above stay none.
  return unknownBlocked(
    'voice source was never recorded (no voice path, audio presence unconfirmed) — unverified voices must not ship unlabelled'
  );
}

/**
 * 21 Dec panel fix (voice 2/10, originality 2/10 on both cells,
 * creator material 0/8): disclosed TTS was labelled synthetic, but
 * nothing on the run or critique said WHY the scores were capped or
 * what lifts the cap — so a TTS run read like a failed human run.
 * This is the one ceiling label every surface (run disclosure,
 * critique, Studio) derives from the voice source. It never claims
 * human for synthetic/mixed/unknown/none, never invents a numeric
 * cap (2/10 was the observed panel read, not a rule), and names
 * creator-material coverage only when scene evidence is supplied.
 */
export interface VoiceCeiling {
  kind: VoiceDisclosureKind;
  /** True when disclosed TTS / no human take caps voice+originality. */
  ceilingApplies: boolean;
  /** True only for an evidenced human-recorded voice. */
  humanClaimAllowed: boolean;
  /** Creator-material scenes / total, when scene evidence supplied. */
  creatorMaterialScenes: number | null;
  totalScenes: number | null;
  label: string;
  /** The concrete step that lifts the ceiling. */
  nextStep: string;
}

export function resolveVoiceCeiling(input: VoiceDisclosureInput & {
  scenes?: ReadonlyArray<{ fallbackRung?: string | null }> | null;
  creatorMaterialScenes?: number | null;
  totalScenes?: number | null;
}): VoiceCeiling {
  const voice = resolveVoiceDisclosure(input ?? ({} as VoiceDisclosureInput));
  const scenes = Array.isArray(input?.scenes) ? input.scenes : null;
  const totalScenes = scenes
    ? scenes.length
    : Number.isInteger(input?.totalScenes) && (input.totalScenes as number) >= 0
      ? (input.totalScenes as number) : null;
  const creatorMaterialScenes = scenes
    ? scenes.filter((s) => s?.fallbackRung === 'creator').length
    : Number.isInteger(input?.creatorMaterialScenes)
      && (input.creatorMaterialScenes as number) >= 0
      && totalScenes !== null
      && (input.creatorMaterialScenes as number) <= totalScenes
      ? (input.creatorMaterialScenes as number) : null;
  const creatorBit = creatorMaterialScenes !== null && totalScenes !== null
    ? ` Creator material covers ${creatorMaterialScenes}/${totalScenes} scene(s)` +
      (creatorMaterialScenes === 0
        ? ' — no creator footage/proof on the reel, which also caps originality.'
        : '.')
    : '';
  const intakeStep =
    'Record or upload a human take per scene (each bound to that scene line + the whole-script hash), ' +
    'or one guided take to the full script; add creator footage/proof for originality.';
  switch (voice.kind) {
    case 'human_recorded':
      return {
        kind: voice.kind, ceilingApplies: false, humanClaimAllowed: true,
        creatorMaterialScenes, totalScenes,
        label: `Human-recorded voice — no disclosed-TTS ceiling.${creatorBit}`,
        nextStep: creatorMaterialScenes === 0
          ? 'Add creator footage/proof scenes to lift the originality cap.'
          : 'No voice step needed; keep the take bound to the current script.',
      };
    case 'synthetic_tts':
      return {
        kind: voice.kind, ceilingApplies: true, humanClaimAllowed: false,
        creatorMaterialScenes, totalScenes,
        label:
          'Disclosed-TTS ceiling: this voice is synthetic TTS, never a human take. It cannot earn ' +
          'human-voice authenticity, and voice/originality stay capped by the disclosed TTS until a ' +
          `script-bound human take replaces it.${creatorBit}`,
        nextStep: intakeStep,
      };
    case 'mixed':
      return {
        kind: voice.kind, ceilingApplies: true, humanClaimAllowed: false,
        creatorMaterialScenes, totalScenes,
        label:
          'Mixed-voice ceiling: part human-recorded, part disclosed synthetic TTS — never label the ' +
          `whole voice human. Voice/originality stay capped by the synthetic scenes.${creatorBit}`,
        nextStep: intakeStep,
      };
    case 'none':
      return {
        kind: voice.kind, ceilingApplies: true, humanClaimAllowed: false,
        creatorMaterialScenes, totalScenes,
        label:
          `Text-led ceiling: no voice audio, so no human-voice authenticity can be earned.${creatorBit}`,
        nextStep: intakeStep,
      };
    default:
      return {
        kind: voice.kind, ceilingApplies: true, humanClaimAllowed: false,
        creatorMaterialScenes, totalScenes,
        label:
          'Voice source unverified — BLOCKED. Never label this voice human or synthetic until the ' +
          `source is identified and disclosed.${creatorBit}`,
        nextStep: intakeStep,
      };
  }
}

export interface RunDisclosureFields {
  aiDisclosure: {
    usesAiVisuals: boolean;
    usesAiVoice: boolean;
    voiceCloned: false;
    disclosureText: string;
    platformFlags: string[];
  };
  youtubeHandover?: {
    title: string;
    description: string;
    alteredOrSyntheticAnswer: 'Yes — disclose altered/synthetic content' | 'No — human footage & text only';
    disclosureReason: string;
  };
  voiceDisclosure: VoiceDisclosure;
  /** Disclosed-TTS ceiling label derived from the voice source (21 Dec). */
  voiceCeiling: VoiceCeiling;
  /** True when the voice source is unverified — must not ship. */
  blocked: boolean;
  /** True when the stored fields contradicted the voice source. */
  corrected: boolean;
}

interface DisclosureRunLike {
  scenes?: ReadonlyArray<{ fallbackRung?: string | null }> | null;
  audioVoicePath?: string | null;
  audioWavBase64?: string | null;
  audioVoiceName?: string | null;
  aiDisclosure?: {
    usesAiVisuals?: boolean;
    usesAiVoice?: boolean;
    voiceCloned?: false;
    disclosureText?: string;
    platformFlags?: string[];
  } | null;
  youtubeHandover?: RunDisclosureFields['youtubeHandover'] | null;
  guidedTake?: {
    takeId?: string;
    status?: string;
    scriptHash?: string;
    scriptLines?: string[];
    takeSha256?: string;
    /** Optional in-memory proof bytes; persisted records omit them. */
    takeAudioBytes?: Uint8Array;
  } | null;
}

/**
 * Batch 34: a bare guidedTake.takeId used to launder any voice path
 * (including an unknown/clone path) into "human-recorded, never
 * cloned, no label needed". A guided take only evidences a human
 * voice with its script binding and take hash attached — the shape
 * the server actually records. A junk takeId alone evidences nothing.
 *
 * Batch 52: that shape was still forgeable — 16 hex chars of
 * garbage as takeSha256 and status 'rejected' (ignored) evidenced
 * a human voice, laundering synthetic audio into mixed/human.
 * Evidence now requires the exact record shape the server writes
 * (server/guidedTake GuidedTakeRecord): status current/stale, a
 * full 64-hex lowercase SHA-256, a script-<16 hex> hash that
 * recomputes from the bound scriptLines, and a plain takeId.
 * Persisted records carry no audio bytes (only storedPath), so
 * bytes cannot be demanded here without breaking every real run;
 * when takeAudioBytes ARE supplied in memory, their SHA-256 must
 * match takeSha256 and their size must sit in the guided-take
 * bounds — a mismatch evidences nothing.
 */
const SHA256_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
  0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
  0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
  0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
  0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
  0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

/** Synchronous SHA-256 hex (browser + server share this module). */
function sha256Hex(bytes: Uint8Array): string {
  const rotr = (x: number, n: number) => ((x >>> n) | (x << (32 - n))) >>> 0;
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const msg = new Uint8Array(paddedLen);
  msg.set(bytes);
  msg[bytes.length] = 0x80;
  const view = new DataView(msg.buffer);
  view.setUint32(paddedLen - 4, bitLen >>> 0);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 2 ** 32));
  let h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const w = new Uint32Array(64);
  for (let block = 0; block < paddedLen; block += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(block + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const sum1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (hh + sum1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const sum0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (sum0 + maj) >>> 0;
      hh = g; g = f; f = e; e = (d + temp1) >>> 0;
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    h = h.map((v, i) => (v + [a, b, c, d, e, f, g, hh][i]) >>> 0);
  }
  return h.map((v) => v.toString(16).padStart(8, '0')).join('');
}

export function isEvidencedGuidedTake(
  guidedTake: DisclosureRunLike['guidedTake']
): boolean {
  if (!guidedTake || typeof guidedTake !== 'object' || Array.isArray(guidedTake)) {
    return false;
  }
  if (typeof guidedTake.takeId !== 'string' ||
      !/^[A-Za-z0-9][A-Za-z0-9_-]{0,119}$/.test(guidedTake.takeId)) return false;
  if (guidedTake.status !== 'current' && guidedTake.status !== 'stale') return false;
  if (typeof guidedTake.scriptHash !== 'string' ||
      !/^script-[0-9a-f]{16}$/.test(guidedTake.scriptHash)) return false;
  if (typeof guidedTake.takeSha256 !== 'string' ||
      !/^[0-9a-f]{64}$/.test(guidedTake.takeSha256)) return false;
  const lines = guidedTake.scriptLines;
  if (!Array.isArray(lines) || lines.length === 0 || lines.length > 200 ||
      lines.some((l) => typeof l !== 'string' || l.length > 2000)) return false;
  if (canonicalScriptLines(lines).length === 0 ||
      scriptHashForLines(lines) !== guidedTake.scriptHash) return false;
  if (guidedTake.takeAudioBytes !== undefined) {
    const bytes = guidedTake.takeAudioBytes;
    if (!(bytes instanceof Uint8Array) ||
        bytes.length < HUMAN_TAKE_MIN_BYTES ||
        bytes.length > HUMAN_TAKE_MAX_BYTES ||
        sha256Hex(bytes) !== guidedTake.takeSha256) return false;
  }
  return true;
}

/**
 * Recompute a run's disclosure fields from its voice source.
 * Only rewrites when the stored fields contradict the source (so
 * custom/blocked texts like the calibration example stay untouched),
 * and is idempotent. A stale guided take still counts as the human
 * voice actually on the reel — staleness is a script-match problem,
 * not a synthetic-voice problem.
 */
const blockedRunDisclosure = (reason: string): RunDisclosureFields => ({
  aiDisclosure: {
    usesAiVisuals: false,
    usesAiVoice: true,
    voiceCloned: false,
    disclosureText:
      'AI Disclosure: BLOCKED — voiceover of unverified source. Do not publish until the voice source is verified; keep platform AI disclosure enabled.',
    platformFlags: ['BLOCKED: voice source unverified — do not publish unlabelled'],
  },
  voiceDisclosure: unknownBlocked(reason),
  voiceCeiling: resolveVoiceCeiling({}),
  blocked: true,
  corrected: true,
});

/** Getter-safe plain snapshot of a run's disclosure fields;
 *  null when any read throws (batch 123, batch122 hunt #1). */
function snapshotDisclosureRun(run: DisclosureRunLike): DisclosureRunLike | null {
  const top = snapshotFields(run, [
    'audioVoicePath', 'audioWavBase64', 'audioVoiceName',
    'aiDisclosure', 'youtubeHandover', 'guidedTake', 'scenes',
  ]);
  if (!top) return null;
  const nested = (
    v: unknown, keys: readonly string[],
  ): Record<string, unknown> | null | undefined => {
    if (v === undefined || v === null) return v as null | undefined;
    if (typeof v !== 'object' || Array.isArray(v)) return null;
    return snapshotFields(v as object, keys);
  };
  const ai = nested(top.aiDisclosure,
    ['usesAiVisuals', 'usesAiVoice', 'voiceCloned', 'disclosureText', 'platformFlags']);
  const yt = nested(top.youtubeHandover,
    ['title', 'description', 'alteredOrSyntheticAnswer', 'disclosureReason']);
  const gt = nested(top.guidedTake,
    ['takeId', 'status', 'scriptHash', 'scriptLines', 'takeSha256', 'takeAudioBytes']);
  if (ai === null && top.aiDisclosure != null) return null;
  if (yt === null && top.youtubeHandover != null) return null;
  if (gt === null && top.guidedTake != null) return null;
  try {
    // Copy arrays so element getters fire here, inside the guard,
    // not later in disclosure logic.
    if (ai && Array.isArray(ai.platformFlags)) {
      ai.platformFlags = [...(ai.platformFlags as unknown[])];
    }
    if (gt && Array.isArray(gt.scriptLines)) {
      gt.scriptLines = [...(gt.scriptLines as unknown[])];
    }
    // Scene fallback rungs only (creator-material coverage); a
    // throwing scene getter withholds the whole record above.
    if (Array.isArray(top.scenes)) {
      top.scenes = (top.scenes as unknown[]).slice(0, 100).map((sc) => ({
        fallbackRung: sc && typeof sc === 'object'
          && typeof (sc as { fallbackRung?: unknown }).fallbackRung === 'string'
          ? (sc as { fallbackRung: string }).fallbackRung : null,
      }));
    } else if (top.scenes != null) {
      top.scenes = null;
    }
  } catch { return null; }
  return {
    scenes: top.scenes as DisclosureRunLike['scenes'],
    audioVoicePath: top.audioVoicePath as DisclosureRunLike['audioVoicePath'],
    audioWavBase64: top.audioWavBase64 as DisclosureRunLike['audioWavBase64'],
    audioVoiceName: top.audioVoiceName as DisclosureRunLike['audioVoiceName'],
    aiDisclosure: (ai ?? undefined) as DisclosureRunLike['aiDisclosure'],
    youtubeHandover: (yt ?? undefined) as DisclosureRunLike['youtubeHandover'],
    guidedTake: (gt ?? undefined) as DisclosureRunLike['guidedTake'],
  };
}

export function correctRunDisclosure(run: DisclosureRunLike): RunDisclosureFields {
  if (!run || typeof run !== 'object') {
    return blockedRunDisclosure('run record is missing — voice source unverified');
  }
  const snap = snapshotDisclosureRun(run);
  if (!snap) {
    return blockedRunDisclosure('run record is unreadable (withheld) — voice source unverified');
  }
  run = snap;
  const usesAiVisuals = run.aiDisclosure?.usesAiVisuals === true;
  const voice = resolveVoiceDisclosure({
    audioVoicePath: run.audioVoicePath,
    hasHumanTake: isEvidencedGuidedTake(run.guidedTake),
    // Batch 123: absent audio on a run is UNCONFIRMED, not an
    // explicit hasAudio:false — correctRunDisclosure({}) used to
    // stamp human-only/no-label. A known text_led path still
    // reads none; evidenced human/TTS paths are unaffected.
    hasAudio: run.audioWavBase64 ? true : undefined,
    voiceName: run.audioVoiceName,
  });
  const voiceCeiling = resolveVoiceCeiling({
    audioVoicePath: run.audioVoicePath,
    hasHumanTake: isEvidencedGuidedTake(run.guidedTake),
    hasAudio: run.audioWavBase64 ? true : undefined,
    voiceName: run.audioVoiceName,
    scenes: run.scenes,
  });
  const stored = run.aiDisclosure;
  const storedText = typeof stored?.disclosureText === 'string'
    ? stored.disclosureText : '';
  // Negations ("No synthetic voice used", "not synthetic") are not claims.
  const claimText = storedText.replace(/\b(no|not|never)\s+(a\s+)?synthetic\b/gi, '');
  const claimsSyntheticVoice = /synthetic voice|AI voice/i.test(claimText);
  const claimsHumanVoice = /human-recorded voice|human voice/i.test(storedText);
  const alreadyBlockedText =
    voice.blocked && stored?.usesAiVoice === true && /\bBLOCKED\b/.test(storedText);
  const contradicts =
    !alreadyBlockedText &&
    (!stored ||
      stored.usesAiVoice !== voice.usesAiVoice ||
      voice.blocked ||
      (voice.kind === 'human_recorded' && claimsSyntheticVoice) ||
      (voice.kind === 'synthetic_tts' && claimsHumanVoice && !claimsSyntheticVoice) ||
      ((voice.kind === 'unknown' || voice.kind === 'mixed') &&
        claimsHumanVoice &&
        !claimsSyntheticVoice) ||
      // 21 Dec: a synthetic/mixed run whose stored text never
      // labels the disclosed-TTS ceiling is incomplete — repair
      // it so legacy TTS runs carry the ceiling, never human.
      ((voice.kind === 'synthetic_tts' || voice.kind === 'mixed') &&
        !/ceiling/i.test(storedText)));

  if (!contradicts && stored) {
    return {
      aiDisclosure: {
        usesAiVisuals,
        usesAiVoice: stored.usesAiVoice === true,
        voiceCloned: false,
        disclosureText: storedText,
        platformFlags: Array.isArray(stored.platformFlags)
          ? stored.platformFlags.filter((f) => typeof f === 'string') : [],
      },
      youtubeHandover: run.youtubeHandover
        && typeof run.youtubeHandover.description === 'string'
        ? run.youtubeHandover : undefined,
      voiceDisclosure: voice,
      voiceCeiling,
      blocked: voice.blocked,
      corrected: false,
    };
  }

  const bits: string[] = [];
  if (voice.kind !== 'none') bits.push(voice.disclosureBit);
  if (usesAiVisuals) bits.push('AI-generated reference backdrops');
  const needsPlatformLabel = voice.usesAiVoice || usesAiVisuals;
  const disclosureText = voice.blocked
    ? `AI Disclosure: BLOCKED — ${bits.join(' and ')}. Do not publish until the voice source is verified; keep platform AI disclosure enabled.`
    : bits.length > 0
      ? voice.kind === 'human_recorded' && !usesAiVisuals
        ? 'Voice disclosure: human-recorded voice (recorded by the creator, not synthetic, never cloned). No synthetic voice used.'
        : `AI Disclosure: Uses ${bits.join(' and ')}. Keep platform AI disclosure enabled when uploading.` +
          (voiceCeiling.ceilingApplies &&
            (voice.kind === 'synthetic_tts' || voice.kind === 'mixed')
            ? ` ${voiceCeiling.label} Next step: ${voiceCeiling.nextStep}`
            : '')
      : 'Human creator material & text only — no synthetic visuals or voice used.';
  const altered: RunDisclosureFields['youtubeHandover'] = run.youtubeHandover
    ? {
        ...run.youtubeHandover,
        title: typeof run.youtubeHandover.title === 'string'
          ? run.youtubeHandover.title : '',
        description: replaceDisclosureInDescription(
          typeof run.youtubeHandover.description === 'string'
            ? run.youtubeHandover.description : '', disclosureText),
        alteredOrSyntheticAnswer: needsPlatformLabel
          ? 'Yes — disclose altered/synthetic content'
          : 'No — human footage & text only',
        disclosureReason: voice.blocked
          ? `Voice source unverified (${voice.blockedReason ?? 'unknown path'}); BLOCKED — do not publish unlabelled.`
          : needsPlatformLabel
            ? `Realistic ${bits.join(' & ')} used; YouTube altered/synthetic disclosure recommended.`
            : voice.kind === 'human_recorded'
            ? 'Human-recorded voice and creator material only; no synthetic voice (YouTube production-assist exemption applies).'
            : 'Only creator text/footage used (YouTube production-assist exemption applies).',
      }
    : undefined;
  return {
    aiDisclosure: {
      usesAiVisuals,
      usesAiVoice: voice.usesAiVoice,
      voiceCloned: false,
      disclosureText,
      platformFlags: [
        `Instagram: ${needsPlatformLabel ? 'Enable "AI Info" label' : 'No AI media label needed'}`,
        ...(voice.blocked ? ['BLOCKED: voice source unverified — do not publish unlabelled'] : []),
        ...(altered ? [`YouTube Shorts: ${altered.alteredOrSyntheticAnswer}`] : []),
      ],
    },
    youtubeHandover: altered,
    voiceDisclosure: voice,
    voiceCeiling,
    blocked: voice.blocked,
    corrected: true,
  };
}

/** Swap an old disclosure paragraph in a YouTube description, if present. */
function replaceDisclosureInDescription(description: string, disclosureText: string): string {
  const lines = (description ?? '').split('\n');
  const idx = lines.findIndex((l) => /^(AI Disclosure:|Voice disclosure:|Human creator material)/.test(l.trim()));
  if (idx === -1) return `${description}\n\n${disclosureText}`.trim();
  lines[idx] = disclosureText;
  return lines.join('\n').trim();
}

/**
 * Batch 35: the approval/export gate itself. Batch 34 made an
 * unknown/cloned voice BLOCKED in the disclosure and surfaced
 * releaseBlocked in the export pack, but approval and render still
 * went through — the pack warned while the gate waved it past.
 * This is the one recomputed check every gate (canApproveReel,
 * server decision, render/export, manifest delivery, mark-posted)
 * consults: blocked voice = refuse, in personal mode too. An
 * unlabelled/cloned voice is an honesty failure, not a taste gate
 * the owner can waive; labelling alone does not clear it. Returns
 * the refusal reason, or null when the voice may ship.
 */
export function voiceBlockedGateReason(run: DisclosureRunLike): string | null {
  const disclosure = correctRunDisclosure(run);
  if (!disclosure.blocked) return null;
  return (
    'Voice source is unverified (unknown or possibly cloned voice) — approval and export are blocked ' +
    `until the voice is identified and disclosed. ${disclosure.voiceDisclosure.blockedReason ?? ''} ` +
    'Record a guided human take or regenerate with a disclosed synthetic voice; ' +
    'no approval, export or posting can waive this.'
  ).trim();
}
