/**
 * The one place that turns a run's scenes into coherence-lint inputs, so the first
 * generation, a targeted edit and a version restore all check the same things.
 *
 * Batch 17B: STT transcript lines are used as measured timing ONLY when
 * script-vs-heard alignment earns it (diffScriptAgainstHeard
 * measuredTimings: every script line matched to its own monotonic heard
 * window). The previous rule — transcript line count equals scene count
 * — relabelled estimated timings 'measured_stt' without retiming and
 * let L1 pass on a same-count transcript saying different words, or on
 * windows the scenes were built from. Now: mismatched artefact fails
 * L1, unaligned timing stays estimated/unknown and L1 is unverified,
 * and an incoming 'measured_stt' label with no alignment behind it is
 * downgraded to honest 'none'.
 *
 * Batch 66 (batch65 hunt #3): scenes/materials/recipe are
 * validated at source — finite durations, timing-source
 * enum, bounded counts, screened caption/voice/noun text
 * (withheld, never echoed) — instead of a NaN cursor,
 * garbage voiceTimingSource and phone echo. isAssetVerified
 * is coerced to a strict boolean; relintRun never returns
 * the stale prior verdict when the recipe is missing and
 * never throws on a null run. Corrupt scene sets return []
 * so coherenceLint reads unmeasured, never passed.
 */
import type { AssetProvenance, ReelRun, ReelScene } from '../types/studio';
import { lintRunCoherence, type CoherenceLintReport, type LintSceneInput } from './coherenceLint';
import { getTransitionDurationSec, isWellFormedVisualAssetId, KEN_BURNS_PRESETS, SCENE_TRANSITIONS } from './editingEffects';
import type { ReelRecipe } from './reelRecipe';
import { isTextCardScene } from './textCardTreatment';
import {
  diffScriptAgainstHeard,
  sanitizeEarsWordMarks,
  type EarsTranscript,
  type ScriptHeardDiff,
} from './ttsEarsHarness';
import { ownerClaimLabelUnsafe, ownerDigitPhoneHit } from './ownerTextFold';

export interface LintInputSource {
  scenes: ReelScene[];
  materials: AssetProvenance[];
  recipe: ReelRecipe;
  eyesAndEars?: ReelRun['eyesAndEars'];
  musicBpm?: number | null;
  voiceTimingSource: NonNullable<ReelRun['voiceTimingSource']>;
  hasVoiceTrack: boolean;
  isAssetVerified: (sceneNumber: number) => boolean;
  /**
   * Optional word-level ears marks when the STT lane provides them;
   * segment transcriptLines remain the zero-extra-quota default.
   */
  earsWordMarks?: EarsTranscript['words'];
}

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const INVISIBLE =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const FORMAT_STRIP =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/gu;
export function lintTextBlocked(v: unknown): boolean {
  if (typeof v !== 'string') return true;
  // Batch 108 owner fix (batch107 hunt #3): belt the shared
  // owner fold — secret/token labels incl. squashed/leet forms
  // (secret_hunter2, s3cret, tokenabc123, label+code with no
  // colon), guaranteeing inflections, leet clearance (cl34red),
  // disregard/forget/override injection, spelled phone — plus
  // digit-script phone folded to ASCII. Such voiceoverLine/
  // onScreenCaption/concreteNouns/assetTags/eyes/recipe text
  // is withheld, never relayed verbatim into lint inputs.
  // Benign bare secret/token noun prose ("secret ingredient",
  // "queue token counter", "cleared the desk") still passes.
  if (ownerClaimLabelUnsafe(v) || ownerDigitPhoneHit(v)) return true;
  if (INVISIBLE.test(v)) return true;
  const norm = v.normalize('NFKC').replace(FORMAT_STRIP, '');
  if (/\b(ignore|disregard|forget)\s+(all\s+)?(previous|prior|above)\b|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i.test(norm)) return true;
  if (/\bguarantee[ds]?\b|\b(all rights cleared|rights cleared|cleared for (commercial|use)|fully cleared)\b/i.test(norm)) return true;
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(norm)) return true;
  if (/\b(otp|cvv|password|passwd|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(norm)) return true;
  return (norm.match(/\+?\d[\d .-]{7,}\d/g) ?? [])
    .some((run) => run.replace(/\D/g, '').length >= 9);
}
const cleanText = (v: unknown, max: number): string | undefined =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max
  && !lintTextBlocked(v) ? v : undefined;
const finiteIn = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const TIMING_SOURCES: readonly string[] = Object.freeze([
  'estimated_from_measured_total', 'measured_stt',
  'segment_aligned_take', 'none',
]);
export const LINT_MAX_SCENES = 100;
export const LINT_MAX_MATERIALS = 500;

function scenesValid(scenes: unknown): scenes is ReelScene[] {
  if (!Array.isArray(scenes) || scenes.length === 0
    || scenes.length > LINT_MAX_SCENES) return false;
  const seen = new Set<number>();
  for (const sc of scenes) {
    if (!isRec(sc) || !Number.isInteger(sc.sceneNumber)
      || (sc.sceneNumber as number) < 1 || (sc.sceneNumber as number) > 10_000
      || seen.has(sc.sceneNumber as number)
      || !finiteIn(sc.durationSec, 0.01, 600)
      || (sc.transitionIn !== undefined && sc.transitionIn !== null
        && !SCENE_TRANSITIONS.some((t) => t.id === sc.transitionIn))) return false;
    seen.add(sc.sceneNumber as number);
  }
  return true;
}
function recipeValid(recipe: unknown): recipe is ReelRecipe {
  if (!isRec(recipe) || !isRec(recipe.caption)
    || !cleanText(recipe.caption.style, 80)) return false;
  // Any other authored recipe text present must screen clean,
  // or the recipe would be echoed into lint inputs verbatim.
  // Batch 108: the recipe object is relayed wholesale, so
  // every string present screens recursively (known fields
  // and hostile extra keys alike) — a screened presetId/
  // mood/karaokeStyle/transition/effect/extra string must
  // not ride into lint inputs inside the recipe. Bounded
  // depth/width; over-bound reads corrupt.
  const cleanValue = (v: unknown, depth: number): boolean => {
    if (v === undefined || v === null || v === ''
      || typeof v === 'number' || typeof v === 'boolean') return true;
    if (typeof v === 'string') return !!cleanText(v, 500);
    if (depth > 4) return false;
    if (Array.isArray(v)) {
      return v.length <= 50 && v.every((x) => cleanValue(x, depth + 1));
    }
    if (isRec(v)) {
      const entries = Object.entries(v);
      return entries.length <= 50 && entries.every(([k, x]) =>
        !lintTextBlocked(k)
        // chosenAt is an ISO timestamp: its digit runs are a
        // date, not a phone, so it screens on the claim fold
        // + digit-script phone (which scrubs ISO dates).
        && (k === 'chosenAt'
          ? x === undefined || x === null || x === ''
            || (typeof x === 'string' && x.length <= 40
              && !ownerClaimLabelUnsafe(x) && !ownerDigitPhoneHit(x))
          : cleanValue(x, depth + 1)));
    }
    return false;
  };
  return cleanValue(recipe, 0);
}
function safeMaterials(materials: unknown): AssetProvenance[] {
  if (!Array.isArray(materials) || materials.length > LINT_MAX_MATERIALS) return [];
  return materials.filter((m): m is AssetProvenance => isRec(m)
    // Material ids embed epoch-ms timestamps; id-shape validation,
    // not the prose phone screen (18 Dec panel fix).
    && isWellFormedVisualAssetId(m.id)
    && (m.tags === undefined || m.tags === null
      || (Array.isArray(m.tags) && m.tags.length <= 50
        && m.tags.every((t) => !!cleanText(t, 100))))
    && (m.moodTag === undefined || m.moodTag === null || m.moodTag === ''
      || !!cleanText(m.moodTag, 100)));
}

/**
 * Script-vs-heard evidence for a lint pass. Exported so pipeline
 * wiring can retime scenes from measuredTimings and set the run's
 * voiceTimingSource from the same verdict the lint used — one source
 * of truth, no unconditional relabel.
 */
export function voiceEvidenceForLint(src: LintInputSource): ScriptHeardDiff | null {
  // Batch 108: getter-safe — a throwing src/scenes/ears getter
  // fails closed to no evidence, never echoing.
  try {
    return voiceEvidenceForLintInner(src);
  } catch {
    return null;
  }
}

function voiceEvidenceForLintInner(src: LintInputSource): ScriptHeardDiff | null {
  if (!isRec(src) || src.hasVoiceTrack !== true || !scenesValid(src.scenes)) return null;
  const ears = isRec(src.eyesAndEars) ? src.eyesAndEars : undefined;
  const rawLines = Array.isArray(ears?.transcriptLines)
    ? ears.transcriptLines.slice(0, 200) : [];
  const lines = rawLines.filter((l) => isRec(l)
    && finiteIn(l.startSec, 0, 3600) && finiteIn(l.endSec, 0, 3600)
    && typeof l.text === 'string' && l.text.length <= 2000
    && !lintTextBlocked(l.text));
  // Batch 18A: persisted word marks (sanitized) are evidence on
  // re-lint after save/load, not only when a caller passes them in.
  const wordMarks = sanitizeEarsWordMarks(src.earsWordMarks ?? ears?.wordMarks);
  if (!lines.length && !wordMarks?.length) return null;
  return diffScriptAgainstHeard({
    scriptLines: src.scenes.map((sc) => cleanText(sc.voiceoverLine, 2000) ?? ''),
    transcript: {
      engine: cleanText(ears?.sttEngineUsed, 100) ?? 'ears transcript',
      segments: lines.map((l) => ({
        startSec: l.startSec,
        endSec: l.endSec,
        text: l.text,
        sttEngine: cleanText(l.sttEngine, 100),
      })),
      words: wordMarks,
    },
  });
}

export function buildLintInputs(src: LintInputSource): LintSceneInput[] {
  // Batch 108: getter-safe — a throwing src/scenes getter
  // fails closed to [] (coherenceLint reads unmeasured),
  // never echoing the getter's error.
  try {
    return buildLintInputsInner(src);
  } catch {
    return [];
  }
}

function buildLintInputsInner(src: LintInputSource): LintSceneInput[] {
  if (!isRec(src) || !scenesValid(src.scenes) || !recipeValid(src.recipe)) {
    return []; // coherenceLint reads [] as unmeasured, never passed
  }
  const materials = safeMaterials(src.materials);
  const hasVoiceTrack = src.hasVoiceTrack === true;
  const verify = typeof src.isAssetVerified === 'function'
    ? src.isAssetVerified : () => false;
  const musicBpm = finiteIn(src.musicBpm, 20, 300) ? src.musicBpm : null;
  const ears = isRec(src.eyesAndEars) ? src.eyesAndEars : undefined;
  const frames = Array.isArray(ears?.frames) ? ears.frames.slice(0, 200) : [];
  const diff = voiceEvidenceForLint({ ...src, hasVoiceTrack });
  const measured = diff?.measuredTimings ?? null;
  // Honest label: measured only with alignment; an unverified incoming
  // measured_stt downgrades to unknown; estimates keep their label.
  const incomingTiming = TIMING_SOURCES.includes(src.voiceTimingSource)
    ? src.voiceTimingSource : 'none';
  const voiceTimingSource: LintSceneInput['voiceTimingSource'] = measured
    ? 'measured_stt'
    : incomingTiming === 'measured_stt'
      ? 'none'
      : incomingTiming;
  const voiceScriptMatch: LintSceneInput['voiceScriptMatch'] = !diff
    ? undefined
    : diff.status === 'script_mismatch'
      ? 'mismatch'
      : diff.status === 'matched'
        ? 'matched'
        : 'unknown';
  let cursor = 0;
  return src.scenes.map((sc, i) => {
    const sceneStartSec = cursor;
    cursor += sc.durationSec;
    const next = src.scenes[i + 1];
    // Asset ids are registry keys, not prose: a sourced id's
    // epoch-ms timestamp segment (mat-stock-<ts>-xxxx) is not a
    // phone number. Id-shaped validation only (18 Dec panel fix);
    // a malformed id still resolves to no asset, fail-closed.
    const assetId = isWellFormedVisualAssetId(sc.visualAssetId)
      ? sc.visualAssetId : undefined;
    const asset = assetId ? materials.find((m) => m.id === assetId) : undefined;
    const frame = frames.find((f) => isRec(f) && f.sceneNumber === sc.sceneNumber);
    const voiceWindowOk = finiteIn(sc.voiceLineStartSec, 0, 3600)
      && finiteIn(sc.voiceLineEndSec, 0, 3600)
      && (sc.voiceLineEndSec as number) >= (sc.voiceLineStartSec as number);
    const transitionIn = SCENE_TRANSITIONS.some((t) => t.id === sc.transitionIn)
      ? sc.transitionIn : undefined;
    const nextTransition = next
      && SCENE_TRANSITIONS.some((t) => t.id === next.transitionIn)
      ? next.transitionIn : undefined;
    let verified = false;
    try { verified = verify(sc.sceneNumber) === true; } catch { verified = false; }
    const isTextCard = isTextCardScene(sc) && sc.visualSourceType !== 'proof_card';
    const lineDiff = diff?.perLine[i];
    return {
      sceneNumber: sc.sceneNumber,
      sceneStartSec,
      sceneEndSec: cursor,
      // Measured windows only from alignment. On mismatch, still show
      // the heard window (when marks gave one) so the failure reason
      // and any repair see real timing — but the source label and
      // script-match verdict keep L1 failing, never passing.
      voiceLineStartSec: measured
        ? measured[i].startSec
        : diff?.status === 'script_mismatch' && lineDiff?.window
          ? lineDiff.window.startSec
          : voiceWindowOk ? sc.voiceLineStartSec : undefined,
      voiceLineEndSec: measured
        ? measured[i].endSec
        : diff?.status === 'script_mismatch' && lineDiff?.window
          ? lineDiff.window.endSec
          : voiceWindowOk ? sc.voiceLineEndSec : undefined,
      voiceTimingSource,
      voiceScriptMatch,
      voiceScriptMatchDetail: diff
        ? `WER ${diff.wordErrorRate ?? 'unknown'}, line ${i + 1} matched ${lineDiff?.matchedWords ?? 0}/${lineDiff?.scriptWords ?? 0} words`
        : undefined,
      hasVoiceTrack,
      voiceStale: typeof sc.voiceStale === 'boolean' ? sc.voiceStale : undefined,
      concreteNouns: (Array.isArray(sc.concreteNouns) ? sc.concreteNouns : [])
        .slice(0, 50)
        .filter((n) => !!cleanText(n, 100)),
      assetTags: (asset?.tags ?? []).filter((t) => !!cleanText(t, 100)),
      eyesDescription: frame
        ? cleanText(`${cleanText(frame.action, 500) ?? ''} ${cleanText(frame.onScreenText, 500) ?? ''}`.trim(), 1000)
        : undefined,
      assetMoodTag: cleanText(asset?.moodTag, 100),
      captionStyle: (cleanText(sc.captionAnimation, 80)
        ?? src.recipe.caption.style) as LintSceneInput['captionStyle'],
      transitionIn,
      // Batch 45: explicit 0 when there is no transition — T1 is
      // measured absence, never omitted evidence (omitted durations
      // are unverified in coherenceLint and block approval).
      transitionDurationSec: i > 0 && transitionIn ? getTransitionDurationSec(transitionIn) : 0,
      nextTransitionDurationSec: nextTransition ? getTransitionDurationSec(nextTransition) : 0,
      kenBurnsPreset: (KEN_BURNS_PRESETS as readonly unknown[]).includes(sc.kenBurnsPreset)
        ? sc.kenBurnsPreset : undefined,
      musicBpm,
      assetVerified: isTextCard || verified,
      isTextCard,
      onScreenCaption: cleanText(sc.onScreenCaption, 500),
      voiceoverLine: cleanText(sc.voiceoverLine, 2000),
      recipe: src.recipe,
    };
  });
}

/** Re-lints an already generated run after its text or scenes changed.
 * Batch 66: a missing/corrupt recipe or null run yields a fresh
 * unmeasured report (or undefined for no run at all) — never the
 * stale prior verdict, which described different content. */
export function relintRun(run: ReelRun, materials: AssetProvenance[]): CoherenceLintReport | undefined {
  // Batch 108: getter-safe — a throwing run getter yields a
  // fresh unmeasured report, never the stale verdict and
  // never echoing.
  try {
    return relintRunInner(run, materials);
  } catch {
    return lintRunCoherence([]);
  }
}

function relintRunInner(run: ReelRun, materials: AssetProvenance[]): CoherenceLintReport | undefined {
  if (!isRec(run)) return undefined;
  if (!recipeValid(run.recipe) || !scenesValid(run.scenes)) {
    return lintRunCoherence([]);
  }
  // A text edit does not change the files, so the earlier on-disk verdict still applies.
  const priorScenes = isRec(run.coherenceLint) && Array.isArray(run.coherenceLint.scenes)
    ? run.coherenceLint.scenes.slice(0, LINT_MAX_SCENES) : [];
  const verified = new Set(
    priorScenes
      .filter((sc) => isRec(sc) && Number.isInteger(sc.sceneNumber)
        && Array.isArray(sc.results)
        && sc.results.some((r) => isRec(r) && r.rule === 'L6' && r.passed === true))
      .map((sc) => sc.sceneNumber as number)
  );
  return lintRunCoherence(
    buildLintInputs({
      scenes: run.scenes,
      materials: Array.isArray(materials) ? materials : [],
      recipe: run.recipe,
      eyesAndEars: isRec(run.eyesAndEars) ? run.eyesAndEars : undefined,
      musicBpm: isRec(run.musicTrack) ? run.musicTrack.bpm : undefined,
      voiceTimingSource: TIMING_SOURCES.includes(run.voiceTimingSource as string)
        ? (run.voiceTimingSource as NonNullable<ReelRun['voiceTimingSource']>)
        : 'none',
      hasVoiceTrack: typeof run.audioWavBase64 === 'string'
        && run.audioWavBase64.length > 0,
      isAssetVerified: (n) => verified.has(n),
    })
  );
}
