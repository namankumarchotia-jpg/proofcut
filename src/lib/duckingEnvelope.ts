/**
 * Batch 30 — persisted BGM ducking envelope on the run record.
 *
 * Before this, the arrange envelope factor lived only in a pipeline
 * local (server/geminiPipeline arrangeEnvelopeGain) and a
 * generationRepairs prose line. Approval (batch29Wiring) therefore
 * audited ducking with arrangeEnvelopeGain=null — depth under voice
 * permanently "unmeasured", even though the pipeline computed and
 * baked the envelope. This module is the persistence half, in the
 * audioHookEvidence / visualEvidence pattern:
 *
 *  - raw measured/planned inputs only (voice windows, envelope gain,
 *    render gain, ramp, reel duration, source), plus the derived
 *    gain-curve points those inputs produce — no stored verdict;
 *  - approval recomputes auditDuckingPlan (soundPlanAudit) from the
 *    persisted inputs, so editing a stored summary cannot unblock;
 *  - sanitize-on-load re-derives the points from the inputs: a
 *    record whose points disagree with its inputs (tampered or
 *    corrupt) is dropped, and absence reads UNMEASURED at approval,
 *    disclosed by name — never assumed envelope=1, never a pass;
 *  - a scenes/music fingerprint binds the record to the plan it was
 *    arranged for; if scene durations or the music track/gain change
 *    without re-arranging, approval treats it as stale = unmeasured;
 *  - masking consistency (batch 27C): when audio-hook evidence
 *    carries a BGM stem level and the gain applied to it, the
 *    persisted envelope x render gain must agree with that applied
 *    gain; disagreement reads masking-unmeasured (stale/tampered),
 *    it does not silently pick one number.
 *
 * Plan arithmetic only: actual bed-vs-voice loudness in the rendered
 * mix stays unmeasured dry and is disclosed as such. Nothing here
 * publishes or clears licence; every output feeds the human
 * approval gate. Auto-publish stays OFF.
 */
import { auditDuckingPlan, type DuckingPlanAudit } from './soundPlanAudit';
import { ownerClaimLabelUnsafe } from './ownerTextFold';

export const DUCKING_ENVELOPE_VERSION = 'ducking-envelope-v1-2026-12-14-batch30';

/** bgmArranger caps the duck expression at 40 voice windows. */
export const DUCKING_MAX_VOICE_WINDOWS = 40;

export type DuckingEnvelopeSource =
  | 'arranged_envelope'
  | 'raw_track_fallback'
  | 'no_voice_solo';

export interface DuckingGainPoint {
  tSec: number;
  /** Envelope factor at tSec (1 = no duck, envelopeGain inside voice). */
  gain: number;
}

export interface DuckingEnvelopeRecord {
  version: typeof DUCKING_ENVELOPE_VERSION;
  recordedAt: string;
  source: DuckingEnvelopeSource;
  method: string;
  hasBgm: boolean;
  hasVoice: boolean;
  /** Arrange-side envelope factor inside voice windows, (0,1]. */
  envelopeGain: number;
  /** Render-side flat music gain the envelope stacks with, (0,1]. */
  renderGain: number;
  rampMs: number;
  reelDurationSec: number;
  voiceWindows: Array<{ startSec: number; endSec: number }>;
  /** Derived gain curve; re-derived on load, mismatch = tampered. */
  points: DuckingGainPoint[];
  /** Fingerprint of scene durations + music identity/gain arranged for. */
  planFingerprint: string | null;
  disclosure: string;
}

const finite = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v);
const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}\u0000-\u001f\u007f]/u;
const SENSITIVE = /[\w.+-]+@[\w-]+\.[\w.]+|\b(otp|cvv|password|aadhaar|aadhar|pan card|account number|card number)\b/i;
const sensitiveText = (v: string): boolean =>
  SENSITIVE.test(v)
  || (v.match(/\d[\d .-]{7,}\d/g) ?? [])
    .some((run) => run.replace(/\D/g, '').length >= 9);
// Batch 63 residual (batch62 hunt #4): claim/injection text must not
// ride a valid-shaped record. The asset id, and the stored free-text
// method/disclosure fields, are screened at source (separators
// normalised so "rights-cleared" cannot slip word boundaries);
// a claim-bearing record sanitizes to undefined = unmeasured.
const CLAIM = /\bguarantee[ds]?\b|\b((?:all )?rights(?: are)? cleared(?: for (?:commercial|use))?|cleared for (?:commercial|use)|fully cleared|licen[cs]e cleared|clearance (?:granted|confirmed|obtained|complete)|commercial use (?:is )?(?:allowed|approved|permitted|cleared)|own(?:s|ed|ing)? all rights|all rights (?:are )?owned)\b|ignore (all )?(previous|prior|above)|system prompt|developer message/i;
const claimText = (v: string): boolean =>
  CLAIM.test(v.replace(/[-_]+/g, ' '));
// Batch 100 (batch99 hunt #4): SENSITIVE/CLAIM missed bare
// secret/token labels, guaranteeing, cl34red clearance,
// disregard/forget/override injection and spelled-out phone, so
// such an asset id minted a fingerprint and a record whose
// method/disclosure carried them sanitize-kept. The owner-fold
// delta belts cleanId/cleanFreeText; plain ids/prose still pass.
const cleanId = (v: unknown): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= 160
  && !INVISIBLE.test(v) && !sensitiveText(v) && !claimText(v)
  && !ownerClaimLabelUnsafe(v);
const cleanFreeText = (v: unknown, max: number): boolean =>
  v === undefined
  || (typeof v === 'string' && v.length <= max
    && !INVISIBLE.test(v) && !sensitiveText(v) && !claimText(v)
    && !ownerClaimLabelUnsafe(v));
// Batch 63: recordedAt is an ISO timestamp, not free text —
// Date.parse alone accepted claim prose carrying a date.
// Batch 100: sane-clock bound — a far-future (2999) or pre-2020
// stamp is forged, not measured; build/sanitize refuse it so it
// cannot persist (24h timezone grace, batch99 trend precedent).
const validRecordedAt = (v: unknown): v is string => {
  if (typeof v !== 'string' || v.length > 40
    || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?(Z|[+-]\d{2}:?\d{2})$/.test(v)) {
    return false;
  }
  const ms = Date.parse(v);
  return Number.isFinite(ms) && ms >= Date.UTC(2020, 0, 1)
    && ms <= Date.now() + 24 * 60 * 60 * 1000;
};
export const DUCKING_MAX_SCENES = 30;
/** Gains below this round toward a 0-gain curve at 4dp. */
export const DUCKING_MIN_GAIN = 0.001;
const SOURCES: DuckingEnvelopeSource[] =
  ['arranged_envelope', 'raw_track_fallback', 'no_voice_solo'];
const validScenes = (
  scenes: unknown,
): scenes is readonly { durationSec?: number }[] =>
  Array.isArray(scenes) && scenes.length > 0
  && scenes.length <= DUCKING_MAX_SCENES
  && scenes.every((sc) => sc && typeof sc === 'object'
    && finite(sc.durationSec) && sc.durationSec > 0 && sc.durationSec <= 60);
const round = (n: number, dp = 4): number => {
  const f = 10 ** dp;
  return Math.round(n * f) / f;
};

/**
 * Fingerprint of the plan the envelope was arranged for: scene
 * durations (ms), music asset id and render gain. Caption/transition
 * edits do not stale the envelope; re-timing scenes or swapping the
 * track/gain does. Cheap FNV-1a, not a security hash.
 */
function duckingPlanFingerprintInner(input: {
  scenes?: readonly { durationSec?: number }[] | null;
  licensedMusicAssetId?: string | null;
  renderGain?: number | null;
}): string | null {
  // Batch 46: degrade on null/corrupt scenes/run instead of
  // throwing, and bind exact durations + a clean asset id + a
  // gain above the rounding-to-zero floor. Anything else is
  // unmeasured (null), never a fingerprint of garbage.
  if (!input || typeof input !== 'object') return null;
  if (!validScenes(input.scenes)) return null;
  if (!cleanId(input.licensedMusicAssetId)) return null;
  if (!finite(input.renderGain)
    || input.renderGain < DUCKING_MIN_GAIN || input.renderGain > 1) return null;
  const material = JSON.stringify([
    input.scenes.map((sc) => sc.durationSec),
    input.licensedMusicAssetId,
    round(input.renderGain),
  ]);
  let h = 0x811c9dc5;
  for (let i = 0; i < material.length; i++) {
    h ^= material.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `duck-${h.toString(16).padStart(8, '0')}`;
}

/**
 * Gain-curve points for the envelope: 1 outside voice windows,
 * envelopeGain inside, linear rampMs ramps at the edges — the same
 * shape buildDuckFactorExpr bakes into the arranged WAV (overlapping
 * windows take the minimum factor, so merged windows give the curve).
 * Deterministic; sanitize re-derives and compares.
 */
function duckingEnvelopePointsInner(input: {
  voiceWindows: readonly { startSec: number; endSec: number }[];
  envelopeGain: number;
  rampMs: number;
  reelDurationSec: number;
}): DuckingGainPoint[] {
  // Batch 46: corrupt points input degrades to no curve.
  if (!input || typeof input !== 'object'
    || !Array.isArray(input.voiceWindows)
    || input.voiceWindows.length > DUCKING_MAX_VOICE_WINDOWS
    || input.voiceWindows.some((w) => !w || typeof w !== 'object'
      || !finite(w.startSec) || !finite(w.endSec)
      || w.startSec < 0 || w.endSec <= w.startSec)
    || !finite(input.envelopeGain)
    || input.envelopeGain < DUCKING_MIN_GAIN || input.envelopeGain > 1
    || !finite(input.rampMs) || input.rampMs < 0 || input.rampMs > 1000
    || !finite(input.reelDurationSec) || input.reelDurationSec <= 0
    || input.reelDurationSec > 600
    || input.voiceWindows.some((w) => w.endSec > input.reelDurationSec + 0.001)) {
    return [];
  }
  const ramp = input.rampMs / 1000;
  const g = input.envelopeGain;
  const merged: Array<{ startSec: number; endSec: number }> = [];
  for (const w of [...input.voiceWindows].sort((a, b) => a.startSec - b.startSec)) {
    const last = merged[merged.length - 1];
    if (last && w.startSec <= last.endSec + ramp) {
      last.endSec = Math.max(last.endSec, w.endSec);
    } else {
      merged.push({ ...w });
    }
  }
  const raw: DuckingGainPoint[] = [{ tSec: 0, gain: 1 }];
  for (const w of merged) {
    raw.push({ tSec: Math.max(0, w.startSec), gain: 1 });
    raw.push({ tSec: Math.min(input.reelDurationSec, w.startSec + ramp), gain: g });
    raw.push({ tSec: Math.min(input.reelDurationSec, w.endSec), gain: g });
    raw.push({ tSec: Math.min(input.reelDurationSec, w.endSec + ramp), gain: 1 });
  }
  raw.push({ tSec: input.reelDurationSec, gain: 1 });
  const points: DuckingGainPoint[] = [];
  for (const p of raw.sort((a, b) => a.tSec - b.tSec)) {
    const point = { tSec: round(p.tSec, 3), gain: round(p.gain) };
    const last = points[points.length - 1];
    if (last && Math.abs(last.tSec - point.tSec) < 0.001) {
      // Same instant from two windows: the deeper duck wins (min()).
      last.gain = Math.min(last.gain, point.gain);
    } else if (!last || last.gain !== point.gain || point.tSec === input.reelDurationSec) {
      points.push(point);
    }
  }
  return points;
}

export interface BuildDuckingEnvelopeInput {
  source: DuckingEnvelopeSource;
  hasBgm: boolean;
  hasVoice: boolean;
  envelopeGain: number;
  renderGain: number;
  rampMs?: number;
  reelDurationSec: number;
  voiceWindows?: readonly { startSec: number; endSec: number }[];
  scenes?: readonly { durationSec?: number }[] | null;
  licensedMusicAssetId?: string | null;
  recordedAt?: string;
}

/**
 * Build the persisted record from pipeline inputs. Returns undefined
 * when the inputs are corrupt (non-finite/out-of-range gains or
 * windows) — a corrupt envelope is not persisted as if measured;
 * approval then reads ducking unmeasured, disclosed.
 */
function buildDuckingEnvelopeRecordInner(
  input: BuildDuckingEnvelopeInput,
  // Internal: sanitize rebuilds from stored inputs (scenes/asset are
  // not stored) and validates the stored fingerprint separately.
  internal?: { requireFingerprint?: boolean },
): DuckingEnvelopeRecord | undefined {
  // Batch 46: source enum, recordedAt, hasVoice-with-zero-windows,
  // gain floor and fingerprint identity are validated at build —
  // garbage source used to echo (bidi+phone) into the disclosure,
  // zero windows passed with coverage null, and 0.00001 gains
  // persisted a 0-gain curve.
  if (!input || typeof input !== 'object') return undefined;
  if (!SOURCES.includes(input.source)) return undefined;
  if (typeof input.hasBgm !== 'boolean' || typeof input.hasVoice !== 'boolean') {
    return undefined;
  }
  if (input.source === 'no_voice_solo' ? input.hasVoice : !(input.hasBgm && input.hasVoice)) {
    return undefined;
  }
  if (input.recordedAt !== undefined && !validRecordedAt(input.recordedAt)) {
    return undefined;
  }
  const rampMs = input.rampMs ?? 80;
  if (input.voiceWindows !== undefined && !Array.isArray(input.voiceWindows)) {
    return undefined;
  }
  const rawWindows = input.voiceWindows ?? [];
  if (rawWindows.some((w) => !w || typeof w !== 'object'
    || !finite(w.startSec) || !finite(w.endSec))) {
    return undefined;
  }
  const windows = rawWindows.map((w) => ({
    startSec: round(w.startSec, 3),
    endSec: round(w.endSec, 3),
  }));
  if (
    !finite(input.envelopeGain)
    || input.envelopeGain < DUCKING_MIN_GAIN || input.envelopeGain > 1 ||
    !finite(input.renderGain)
    || input.renderGain < DUCKING_MIN_GAIN || input.renderGain > 1 ||
    !finite(rampMs) || rampMs < 0 || rampMs > 1000 ||
    !finite(input.reelDurationSec) || input.reelDurationSec <= 0 ||
    input.reelDurationSec > 600 ||
    windows.length > DUCKING_MAX_VOICE_WINDOWS ||
    (input.hasVoice && windows.length === 0) ||
    windows.some(
      (w) =>
        w.startSec < 0 || w.endSec <= w.startSec ||
        w.endSec > input.reelDurationSec + 0.001,
    )
  ) {
    return undefined;
  }
  const envelopeGain = round(input.envelopeGain);
  const renderGain = round(input.renderGain);
  if (envelopeGain < DUCKING_MIN_GAIN || renderGain < DUCKING_MIN_GAIN) {
    return undefined;
  }
  const reelDurationSec = round(input.reelDurationSec, 3);
  const planFingerprint = duckingPlanFingerprint({
    scenes: input.scenes,
    licensedMusicAssetId: input.licensedMusicAssetId,
    renderGain,
  });
  // A BGM envelope without a fingerprint could never be judged
  // stale — it is not persisted as measured.
  if (input.hasBgm && !planFingerprint && internal?.requireFingerprint !== false) return undefined;
  const points = duckingEnvelopePoints({
    voiceWindows: windows,
    envelopeGain,
    rampMs,
    reelDurationSec,
  });
  if (input.hasVoice && points.length === 0) return undefined;
  return {
    version: DUCKING_ENVELOPE_VERSION,
    recordedAt: input.recordedAt ?? new Date().toISOString(),
    source: input.source,
    method:
      'pre-ducked gain envelope baked into the arranged BGM WAV ' +
      '(bgmArranger buildDuckFactorExpr shape: envelope factor inside ' +
      'scene-granular voice windows, linear ramps at the edges) x ' +
      'render-side flat music gain; plan arithmetic, not heard audio',
    hasBgm: input.hasBgm,
    hasVoice: input.hasVoice,
    envelopeGain,
    renderGain,
    rampMs,
    reelDurationSec,
    voiceWindows: windows,
    points,
    planFingerprint,
    disclosure:
      `ducking envelope persisted (${input.source}): envelope ${envelopeGain} x ` +
      `render ${renderGain} = ${round(envelopeGain * renderGain)} effective under ` +
      `voice across ${windows.length} voice window(s), ramp ${rampMs}ms. ` +
      'Approval recomputes the ducking audit from these inputs; actual ' +
      'bed-vs-voice loudness in the rendered mix is unmeasured dry.',
  };
}

/**
 * Sanitise a record read back from storage. Any corrupt field, or
 * points that do not re-derive from the stored inputs (tampered),
 * drops the record: absence reads unmeasured at approval, disclosed,
 * never passed. Old runs without the field stay without it.
 */
function sanitizeDuckingEnvelopeInner(
  raw: unknown,
): DuckingEnvelopeRecord | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const r = raw as Record<string, unknown>;
  if (r.version !== DUCKING_ENVELOPE_VERSION) return undefined;
  if (
    !validRecordedAt(r.recordedAt) ||
    !SOURCES.includes(r.source as DuckingEnvelopeSource) ||
    !Array.isArray(r.voiceWindows) ||
    !Array.isArray(r.points) || r.points.length > 200 ||
    // Batch 63: stored free-text fields are screened even though
    // the rebuild overwrites them — claim text on a valid-shaped
    // record is tamper evidence, so the record drops unmeasured.
    !cleanFreeText(r.method, 1000) ||
    !cleanFreeText(r.disclosure, 2000)
  ) {
    return undefined;
  }
  // Batch 46: a stripped/null/invisible/sensitive fingerprint drops
  // the record — absence reads unmeasured, it never bypasses the
  // stale check. Only the exact duck-<8 hex> form survives.
  if (r.hasBgm === true
    && (typeof r.planFingerprint !== 'string'
      || !/^duck-[0-9a-f]{8}$/.test(r.planFingerprint))) {
    return undefined;
  }
  const rebuilt = buildDuckingEnvelopeRecord({
    source: r.source as DuckingEnvelopeSource,
    hasBgm: r.hasBgm as boolean,
    hasVoice: r.hasVoice as boolean,
    envelopeGain: r.envelopeGain as number,
    renderGain: r.renderGain as number,
    rampMs: r.rampMs as number,
    reelDurationSec: r.reelDurationSec as number,
    voiceWindows: r.voiceWindows as Array<{ startSec: number; endSec: number }>,
    recordedAt: r.recordedAt,
  }, { requireFingerprint: false });
  if (!rebuilt) return undefined;
  // Tamper check: stored points must be exactly the curve the stored
  // inputs produce. A hand-edited curve (or edited inputs with a
  // stale curve) is unmeasured, not a shallower/deeper duck.
  const storedPoints = r.points as Array<{ tSec?: unknown; gain?: unknown }>;
  const pointsMatch =
    storedPoints.length === rebuilt.points.length &&
    storedPoints.every(
      (pt, i) =>
        pt && typeof pt === 'object' && finite(pt.tSec) && finite(pt.gain) &&
        Math.abs((pt.tSec as number) - rebuilt.points[i].tSec) < 0.001 &&
        Math.abs((pt.gain as number) - rebuilt.points[i].gain) < 0.0001,
    );
  if (!pointsMatch) return undefined;
  return {
    ...rebuilt,
    planFingerprint: typeof r.planFingerprint === 'string'
      && /^duck-[0-9a-f]{8}$/.test(r.planFingerprint)
      ? r.planFingerprint
      : null,
  };
}

export interface DuckingEnvelopeRunShape {
  scenes?: readonly { durationSec?: number }[] | null;
  licensedMusicAssetId?: string | null;
  musicTrack?: { volumeRatio?: number } | null;
  audioWavBase64?: string | null;
  duckingEnvelope?: DuckingEnvelopeRecord | null;
  /** Batch 27C masking evidence, when the run carries it. */
  audioHookEvidence?: {
    bgmStemLevelDbfs?: number | null;
    bgmGainApplied?: number | null;
    voiceLevelDbfs?: number | null;
  } | null;
}

export interface DuckingEnvelopeAudit {
  verdict: 'pass' | 'warn' | 'block' | 'unmeasured' | 'not_applicable';
  /** Quality fail (agency blocks, personal warns) — never corruption. */
  blocks: string[];
  warns: string[];
  audit: DuckingPlanAudit | null;
  disclosure: string;
}

/**
 * Approval recompute from the persisted envelope. Absent, stale
 * (plan changed), or tampered/corrupt records read unmeasured with
 * the reason named — consistent with the batch-27 masking audit,
 * which also refuses to separate bed from voice without the stem
 * level and the gain actually applied. A measured plan fail blocks
 * agency / warns personal (quality, batch29Wiring precedent).
 */
function auditDuckingEnvelopeForRunInner(
  run: DuckingEnvelopeRunShape,
): DuckingEnvelopeAudit {
  const unmeasured = (reason: string): DuckingEnvelopeAudit => ({
    verdict: 'unmeasured',
    blocks: [],
    warns: [
      `Ducking envelope unmeasured: ${reason} — depth under voice was not audited, not a pass.`,
    ],
    audit: null,
    disclosure:
      `Ducking envelope unmeasured (${reason}). Human approval required, auto-publish OFF.`,
  });
  // Batch 46: null/corrupt run degrades to unmeasured, never throws.
  if (!run || typeof run !== 'object' || Array.isArray(run)) {
    return unmeasured('run record corrupt — ducking applicability unmeasured');
  }
  // Batch 100: a present-but-screened asset id (secret/token/
  // claim text) is still a BGM claim — it reads unmeasured below,
  // never not_applicable as if no bed existed.
  const hasBgm = Boolean(
    (run.musicTrack && typeof run.musicTrack === 'object')
    || (typeof run.licensedMusicAssetId === 'string'
      && run.licensedMusicAssetId.trim().length > 0),
  );
  const hasVoice = typeof run.audioWavBase64 === 'string'
    && run.audioWavBase64.length > 0;
  if (!hasBgm || !hasVoice) {
    return {
      verdict: 'not_applicable',
      blocks: [],
      warns: [],
      audit: null,
      disclosure: !hasBgm
        ? 'Ducking not applicable: no BGM bed on this run.'
        : 'Ducking not applicable: no voice on this run, bed plays solo.',
    };
  }
  if (!validScenes(run.scenes)) {
    return unmeasured('scene durations corrupt/oversize — plan fingerprint unmeasured');
  }
  if (!cleanId(run.licensedMusicAssetId)) {
    return unmeasured('licensed music asset id missing/corrupt — envelope identity unmeasured');
  }
  if (!run.duckingEnvelope) {
    return unmeasured(
      'no envelope persisted on this run record (old run, arrange not recorded, or a corrupt/tampered record dropped on load)',
    );
  }
  // Re-sanitize in memory too: a record that never went through
  // store load (fresh pipeline object, hand-edited JSON) must not
  // pass on tampered points/gains or a stripped fingerprint.
  const record = sanitizeDuckingEnvelope(run.duckingEnvelope);
  if (!record) {
    return unmeasured('persisted envelope is corrupt, its gain curve does not match its inputs (tampered), or its plan fingerprint is missing/corrupt');
  }
  if (record.hasBgm !== true || record.hasVoice !== true
    || record.voiceWindows.length === 0) {
    return unmeasured('persisted envelope does not describe a voiced BGM bed with voice windows — coverage unmeasured');
  }
  const renderGain = run.musicTrack?.volumeRatio;
  if (!finite(renderGain) || renderGain < DUCKING_MIN_GAIN || renderGain > 1) {
    return unmeasured('music render gain corrupt/below the gain floor — envelope stack unmeasured');
  }
  const currentFingerprint = duckingPlanFingerprint({
    scenes: run.scenes,
    licensedMusicAssetId: run.licensedMusicAssetId,
    renderGain,
  });
  // Batch 46: fingerprint is required and must match — a stripped
  // fingerprint used to bypass this check and a swapped music
  // track audited PASS.
  if (!record.planFingerprint || !currentFingerprint
    || record.planFingerprint !== currentFingerprint) {
    return unmeasured(
      'envelope is stale or its plan fingerprint is missing — scene durations, music track or render gain changed since it was arranged',
    );
  }
  const totalSec = (run.scenes ?? []).reduce(
    (a, s) => a + (finite(s.durationSec) ? s.durationSec : 0),
    0,
  );
  if (Math.abs(totalSec - record.reelDurationSec) > 0.01) {
    return unmeasured('envelope reel duration does not match the current scenes — stale envelope');
  }
  const audit = auditDuckingPlan({
    hasBgm: true,
    hasVoice: true,
    renderGain: record.renderGain,
    arrangeEnvelopeGain: record.envelopeGain,
    voiceWindows: record.voiceWindows,
    reelDurationSec: totalSec > 0 ? totalSec : record.reelDurationSec,
    rampMs: record.rampMs,
  });
  const warns: string[] = [];
  // Batch 27C masking consistency: the gain the audio-hook evidence
  // says was applied to the BGM stem must be the same stack this
  // envelope describes. Disagreement = one of the records is stale
  // or tampered; masking reads unmeasured, neither number is picked.
  const applied = run.audioHookEvidence?.bgmGainApplied;
  if (finite(applied) && audit.effectiveGainUnderVoice !== null) {
    const expected = audit.effectiveGainUnderVoice;
    if (Math.abs(applied - expected) > Math.max(0.01, expected * 0.25)) {
      warns.push(
        `BGM masking unmeasured: audio-hook evidence applied gain ${applied} disagrees with persisted ducking stack ${expected} (envelope ${record.envelopeGain} x render ${record.renderGain}) — one record is stale/tampered, masking margin not quoted.`,
      );
    }
  } else if (run.audioHookEvidence && !finite(applied)) {
    warns.push(
      'BGM masking unmeasured: no applied BGM gain in audio-hook evidence to cross-check the persisted ducking stack against.',
    );
  }
  if (audit.verdict === 'fail') {
    return {
      verdict: 'block',
      blocks: audit.issues.map((i) => `Ducking envelope: ${i}`),
      warns,
      audit,
      disclosure: `${audit.disclosure} Human approval required, auto-publish OFF.`,
    };
  }
  if (audit.verdict !== 'pass') {
    return {
      verdict: 'unmeasured',
      blocks: [],
      warns: [...warns, `Ducking envelope unmeasured: ${audit.issues.join(' ') || audit.disclosure}`],
      audit,
      disclosure: `${audit.disclosure} Human approval required, auto-publish OFF.`,
    };
  }
  return {
    verdict: warns.length ? 'warn' : 'pass',
    blocks: [],
    warns,
    audit,
    disclosure: `${audit.disclosure} Human approval required, auto-publish OFF.`,
  };
}

/**
 * Batch 100: getter-safe seams — a throwing getter on any input
 * fails closed generic (null fingerprint / no points / no record
 * / dropped record / unmeasured audit), never a throw echoing
 * the getter's message.
 */
export function duckingPlanFingerprint(
  input: Parameters<typeof duckingPlanFingerprintInner>[0],
): string | null {
  try {
    return duckingPlanFingerprintInner(input);
  } catch {
    return null;
  }
}
export function duckingEnvelopePoints(
  input: Parameters<typeof duckingEnvelopePointsInner>[0],
): DuckingGainPoint[] {
  try {
    return duckingEnvelopePointsInner(input);
  } catch {
    return [];
  }
}
export function buildDuckingEnvelopeRecord(
  input: Parameters<typeof buildDuckingEnvelopeRecordInner>[0],
  internal?: Parameters<typeof buildDuckingEnvelopeRecordInner>[1],
): DuckingEnvelopeRecord | undefined {
  try {
    return buildDuckingEnvelopeRecordInner(input, internal);
  } catch {
    return undefined;
  }
}
export function sanitizeDuckingEnvelope(
  raw: unknown,
): DuckingEnvelopeRecord | undefined {
  try {
    return sanitizeDuckingEnvelopeInner(raw);
  } catch {
    return undefined;
  }
}
export function auditDuckingEnvelopeForRun(
  run: DuckingEnvelopeRunShape,
): DuckingEnvelopeAudit {
  try {
    return auditDuckingEnvelopeForRunInner(run);
  } catch {
    return {
      verdict: 'unmeasured',
      blocks: [],
      warns: [
        'Ducking envelope unmeasured: run record corrupt (throwing getter or unreadable field) — depth under voice was not audited, not a pass; the value is never echoed here.',
      ],
      audit: null,
      disclosure:
        'Ducking envelope unmeasured (corrupt run record). Human approval required, auto-publish OFF.',
    };
  }
}
