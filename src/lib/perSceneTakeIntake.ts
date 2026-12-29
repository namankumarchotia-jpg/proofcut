/**
 * Per-scene human-take intake (21 Dec panel fix).
 *
 * Panel voice/originality both read 2/10 with disclosed TTS and
 * creator material 0/8. The only honest lift is creator material:
 * a human voice recorded to THIS script. The guided take already
 * covers one whole-script recording; this module is the per-scene
 * path — record/upload one short take per scene line, each bound
 * twice (whole-script hash + that scene's line hash, so a take for
 * scene 2 cannot ship under scene 4, and a take for another
 * cell/run cannot ship under this one), with a measured alignment
 * window that becomes the scene's caption window.
 *
 * Render seam: accepted windows are written to
 * scene.captionOffsetSec/captionDurationSec (+ voiceLineStart/End),
 * which assBuilder.captionWindow/captionBandWindows and the ASS
 * events already consume — captions follow the human speech window
 * instead of the whole scene.
 *
 * Honesty limits, stated not hidden: intake validation is
 * quota-0 and deterministic. It verifies binding, duration and
 * window sanity; it does NOT transcribe the take (no STT quota
 * spent here), so spoken-word verification still belongs to the
 * ears lane. Accepted intake alone never relabels the run voice
 * human — the disclosed TTS stays disclosed until assembled human
 * audio actually replaces it (guided-take assembly seam).
 */
import {
  HUMAN_TAKE_MAX_BYTES,
  HUMAN_TAKE_MIN_BYTES,
  scriptHashForLines,
} from './humanVoice';

export const PER_SCENE_TAKE_INTAKE_VERSION = 'per-scene-take-intake-v1-2026-12-21' as const;

export interface PerSceneTakeSceneLike {
  sceneNumber?: number;
  durationSec?: number;
  voiceoverLine?: string | null;
  captionOffsetSec?: number;
  captionDurationSec?: number;
  voiceLineStartSec?: number;
  voiceLineEndSec?: number;
}

export interface PerSceneTakePlanItem {
  sceneIndex: number;
  sceneNumber: number;
  /** Exact line to record/upload for this scene. */
  line: string;
  /** Hash of this scene's line alone (swap detection). */
  lineHash: string;
  /** Hash of the whole script (cross-run/cell detection). */
  scriptHash: string;
  sceneDurationSec: number;
  instruction: string;
}

export interface PerSceneTakePlan {
  version: typeof PER_SCENE_TAKE_INTAKE_VERSION;
  scriptHash: string;
  items: PerSceneTakePlanItem[];
  label: string;
}

/** One supplied per-scene take (recorded in browser or uploaded). */
export interface PerSceneTakeInput {
  sceneIndex: number;
  source: 'record' | 'upload';
  /** Whole-script hash the take was recorded to (from the plan). */
  scriptHash?: string | null;
  /** This scene's line hash the take was recorded to (from the plan). */
  lineHash?: string | null;
  durationSec?: number | null;
  byteSize?: number | null;
  mimeType?: string | null;
  /**
   * Measured speech window inside the scene slot, seconds from
   * scene start (recorder marks / silence-detect / ears). Absent =
   * window unmeasured; the caption keeps the scene window and the
   * record says so — no sync is invented.
   */
  alignment?: { startSec: number; endSec: number } | null;
  /** Audio bytes (base64 or data URL) for server storage; optional
   *  for descriptor-only validation, required to assemble later. */
  audioBase64?: string | null;
}

export interface PerSceneTakeRecord {
  sceneIndex: number;
  sceneNumber: number;
  source: 'record' | 'upload';
  scriptHash: string;
  lineHash: string;
  durationSec: number;
  byteSize: number | null;
  mimeType: string | null;
  /** Caption window inside the scene; null = unmeasured. */
  captionWindow: { offsetSec: number; durationSec: number } | null;
  /** Stored audio path relative to data/creators/<id>/, when supplied. */
  storedPath?: string;
  takeSha256?: string;
  status: 'accepted';
  note: string;
}

export interface PerSceneTakeAssessment {
  version: typeof PER_SCENE_TAKE_INTAKE_VERSION;
  scriptHash: string;
  accepted: PerSceneTakeRecord[];
  rejected: Array<{ sceneIndex: number | null; reasons: string[] }>;
  /** Scene indexes with no accepted take yet. */
  missingSceneIndexes: number[];
  totalScenes: number;
  /** True only when every scene has an accepted bound take. */
  intakeComplete: boolean;
  label: string;
}

const HASH_SHAPE = /^script-[0-9a-f]{16}$/;
const AUDIO_MIME = /^audio\/(webm|mp4|m4a|x-m4a|mpeg|wav|x-wav|ogg|aac)$/;
const round2 = (n: number) => Math.round(n * 100) / 100;

function sceneLines(scenes: readonly PerSceneTakeSceneLike[]): string[] {
  return scenes.map((s) =>
    s && typeof s.voiceoverLine === 'string' ? s.voiceoverLine : '');
}

/** The record/upload plan: one bound take per scene line. */
export function buildPerSceneTakePlan(
  scenes: readonly PerSceneTakeSceneLike[] | null | undefined,
): PerSceneTakePlan {
  const list = Array.isArray(scenes) ? scenes : [];
  const lines = sceneLines(list);
  const scriptHash = scriptHashForLines(lines);
  const items = list.map((sc, sceneIndex) => {
    const line = lines[sceneIndex].trim();
    const sceneDurationSec =
      typeof sc?.durationSec === 'number' && Number.isFinite(sc.durationSec)
        && sc.durationSec > 0 ? sc.durationSec : 0;
    return {
      sceneIndex,
      sceneNumber: Number.isInteger(sc?.sceneNumber)
        ? (sc.sceneNumber as number) : sceneIndex + 1,
      line,
      lineHash: scriptHashForLines([line]),
      scriptHash,
      sceneDurationSec,
      instruction:
        `Scene ${sceneIndex + 1}: record or upload yourself saying exactly: "${line}" ` +
        `(aim inside the ${sceneDurationSec || '?'}s scene slot). The take is bound to this ` +
        'line and to the whole script; a take for another line/run is refused.',
    };
  });
  return {
    version: PER_SCENE_TAKE_INTAKE_VERSION,
    scriptHash,
    items,
    label:
      `Per-scene human-take intake: ${items.length} scene line(s), script ${scriptHash}. ` +
      'Until every scene has an accepted bound take and the human audio replaces the voice, ' +
      'the run stays disclosed synthetic TTS — never labelled human.',
  };
}

/**
 * Validate supplied per-scene takes against the current scenes.
 * Fail-closed per take: wrong/missing hashes, duplicate scene,
 * implausible duration/size, or an alignment window outside the
 * scene slot each reject that take with reasons; other scenes are
 * unaffected. Nothing here relabels the run voice.
 */
export function assessPerSceneTakes(input: {
  scenes: readonly PerSceneTakeSceneLike[] | null | undefined;
  takes: readonly PerSceneTakeInput[] | null | undefined;
}): PerSceneTakeAssessment {
  const plan = buildPerSceneTakePlan(input?.scenes);
  const accepted: PerSceneTakeRecord[] = [];
  const rejected: PerSceneTakeAssessment['rejected'] = [];
  const seen = new Set<number>();
  const takes = Array.isArray(input?.takes) ? input.takes.slice(0, 60) : [];

  for (const take of takes) {
    const reasons: string[] = [];
    const idx = take && Number.isInteger(take.sceneIndex) ? take.sceneIndex : null;
    const item = idx !== null ? plan.items[idx] : undefined;
    if (!item) {
      rejected.push({ sceneIndex: idx, reasons: ['sceneIndex does not name a scene in this run'] });
      continue;
    }
    if (seen.has(item.sceneIndex)) {
      rejected.push({
        sceneIndex: item.sceneIndex,
        reasons: ['duplicate take for this scene — keep one bound take per scene'],
      });
      continue;
    }
    seen.add(item.sceneIndex);
    if (take.source !== 'record' && take.source !== 'upload') {
      reasons.push('source must be record or upload');
    }
    if (typeof take.scriptHash !== 'string' || !HASH_SHAPE.test(take.scriptHash)) {
      reasons.push('take declares no whole-script hash — unbound takes are refused');
    } else if (take.scriptHash !== plan.scriptHash) {
      reasons.push(
        `script hash mismatch: take bound to ${take.scriptHash}, this run's script is ` +
        `${plan.scriptHash} (take recorded for another script/cell, or script edited since)`);
    }
    if (typeof take.lineHash !== 'string' || !HASH_SHAPE.test(take.lineHash)) {
      reasons.push('take declares no scene-line hash — unbound takes are refused');
    } else if (take.lineHash !== item.lineHash) {
      reasons.push(
        `line hash mismatch: take bound to ${take.lineHash}, scene ${item.sceneIndex + 1} ` +
        `line is ${item.lineHash} (take reads a different scene's line)`);
    }
    const durationSec = typeof take.durationSec === 'number'
      && Number.isFinite(take.durationSec) ? take.durationSec : null;
    if (durationSec === null || durationSec < 0.3) {
      reasons.push('take duration unmeasured or under 0.3s — measure it before intake');
    } else if (item.sceneDurationSec > 0 && durationSec > item.sceneDurationSec * 1.5 + 1) {
      reasons.push(
        `take is ${round2(durationSec)}s for a ${round2(item.sceneDurationSec)}s scene slot — ` +
        'too long to fit this scene; re-record the line tighter');
    }
    const byteSize = typeof take.byteSize === 'number'
      && Number.isFinite(take.byteSize) ? take.byteSize : null;
    if (byteSize !== null && (byteSize < HUMAN_TAKE_MIN_BYTES || byteSize > HUMAN_TAKE_MAX_BYTES)) {
      reasons.push('take byte size outside the human-take bounds (1 KB–10 MB)');
    }
    const mimeType = typeof take.mimeType === 'string'
      ? take.mimeType.split(';')[0].trim().toLowerCase() : null;
    if (mimeType !== null && !AUDIO_MIME.test(mimeType)) {
      reasons.push('take mime type is not a supported audio type (value withheld)');
    }
    let captionWindow: PerSceneTakeRecord['captionWindow'] = null;
    if (take.alignment != null) {
      const { startSec, endSec } = take.alignment;
      if (!Number.isFinite(startSec) || !Number.isFinite(endSec)
        || startSec < 0 || endSec <= startSec
        || (item.sceneDurationSec > 0 && endSec > item.sceneDurationSec + 0.05)) {
        reasons.push(
          'alignment window is outside the scene slot or empty — caption window refused, ' +
          'never clamped into fake sync');
      } else {
        captionWindow = {
          offsetSec: round2(startSec),
          durationSec: round2(endSec - startSec),
        };
      }
    }
    if (reasons.length > 0) {
      rejected.push({ sceneIndex: item.sceneIndex, reasons });
      continue;
    }
    accepted.push({
      sceneIndex: item.sceneIndex,
      sceneNumber: item.sceneNumber,
      source: take.source,
      scriptHash: plan.scriptHash,
      lineHash: item.lineHash,
      durationSec: round2(durationSec as number),
      byteSize,
      mimeType,
      captionWindow,
      status: 'accepted',
      note: captionWindow
        ? `Bound human take for scene ${item.sceneIndex + 1}; measured speech window ` +
          `${captionWindow.offsetSec}s–${round2(captionWindow.offsetSec + captionWindow.durationSec)}s ` +
          'drives the caption window at render.'
        : `Bound human take for scene ${item.sceneIndex + 1}; speech window unmeasured, ` +
          'caption keeps the scene window (no sync invented).',
    });
  }

  const acceptedIdx = new Set(accepted.map((a) => a.sceneIndex));
  const missingSceneIndexes = plan.items
    .map((i) => i.sceneIndex)
    .filter((i) => !acceptedIdx.has(i));
  const intakeComplete = plan.items.length > 0 && missingSceneIndexes.length === 0;
  return {
    version: PER_SCENE_TAKE_INTAKE_VERSION,
    scriptHash: plan.scriptHash,
    accepted,
    rejected,
    missingSceneIndexes,
    totalScenes: plan.items.length,
    intakeComplete,
    label: intakeComplete
      ? `Per-scene human-take intake complete: ${accepted.length}/${plan.items.length} scene(s) ` +
        'bound to this script. Voice stays disclosed TTS until the assembled human audio ' +
        'replaces it — intake alone never relabels the voice human.'
      : `Per-scene human-take intake: ${accepted.length}/${plan.items.length} scene(s) accepted` +
        (missingSceneIndexes.length
          ? `; still missing scene(s) ${missingSceneIndexes.map((i) => i + 1).join(', ')}`
          : '') +
        '. The disclosed-TTS ceiling stays until the human audio replaces the voice.',
  };
}

/**
 * Write accepted alignment windows onto scenes (new array; inputs
 * untouched). captionOffsetSec/captionDurationSec are the fields
 * assBuilder's caption window + ASS events consume; voiceLine
 * start/end are the cumulative-timeline form of the same window.
 * Scenes without an accepted measured window are unchanged.
 */
export function applyPerSceneTakeWindows<T extends PerSceneTakeSceneLike>(
  scenes: readonly T[],
  assessment: PerSceneTakeAssessment,
): T[] {
  // Spread copies keep every scene field; only window fields change.
  const byIndex = new Map(
    (assessment?.accepted ?? [])
      .filter((a) => a.captionWindow)
      .map((a) => [a.sceneIndex, a.captionWindow as { offsetSec: number; durationSec: number }]),
  );
  let cursor = 0;
  return (Array.isArray(scenes) ? scenes : []).map((sc, i) => {
    const dur = typeof sc?.durationSec === 'number' && Number.isFinite(sc.durationSec)
      && sc.durationSec > 0 ? sc.durationSec : 0;
    const win = byIndex.get(i);
    const start = cursor;
    cursor += dur;
    if (!win) return sc;
    return {
      ...sc,
      captionOffsetSec: win.offsetSec,
      captionDurationSec: win.durationSec,
      voiceLineStartSec: round2(start + win.offsetSec),
      voiceLineEndSec: round2(start + win.offsetSec + win.durationSec),
    };
  });
}
