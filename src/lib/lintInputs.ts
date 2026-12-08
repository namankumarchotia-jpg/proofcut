/**
 * The one place that turns a run's scenes into coherence-lint inputs, so the first
 * generation, a targeted edit and a version restore all check the same things.
 */
import type { AssetProvenance, ReelRun, ReelScene } from '../types/studio';
import { lintRunCoherence, type CoherenceLintReport, type LintSceneInput } from './coherenceLint';
import { getTransitionDurationSec } from './editingEffects';
import type { ReelRecipe } from './reelRecipe';

export interface LintInputSource {
  scenes: ReelScene[];
  materials: AssetProvenance[];
  recipe: ReelRecipe;
  eyesAndEars?: ReelRun['eyesAndEars'];
  musicBpm?: number | null;
  voiceTimingSource: NonNullable<ReelRun['voiceTimingSource']>;
  hasVoiceTrack: boolean;
  isAssetVerified: (sceneNumber: number) => boolean;
}

export function buildLintInputs(src: LintInputSource): LintSceneInput[] {
  const lines = src.eyesAndEars?.transcriptLines ?? [];
  // STT lines are used only when there is exactly one per scene.
  const useStt = src.hasVoiceTrack && lines.length === src.scenes.length;
  let cursor = 0;
  return src.scenes.map((sc, i) => {
    const sceneStartSec = cursor;
    cursor += sc.durationSec;
    const next = src.scenes[i + 1];
    const asset = sc.visualAssetId ? src.materials.find((m) => m.id === sc.visualAssetId) : undefined;
    const frame = src.eyesAndEars?.frames.find((f) => f.sceneNumber === sc.sceneNumber);
    const isTextCard = sc.visualSourceType === 'text_card';
    return {
      sceneNumber: sc.sceneNumber,
      sceneStartSec,
      sceneEndSec: cursor,
      voiceLineStartSec: useStt ? lines[i].startSec : sc.voiceLineStartSec,
      voiceLineEndSec: useStt ? lines[i].endSec : sc.voiceLineEndSec,
      voiceTimingSource: useStt ? 'measured_stt' : src.voiceTimingSource,
      hasVoiceTrack: src.hasVoiceTrack,
      voiceStale: sc.voiceStale,
      concreteNouns: sc.concreteNouns ?? [],
      assetTags: asset?.tags ?? [],
      eyesDescription: frame ? `${frame.action} ${frame.onScreenText}`.trim() : undefined,
      assetMoodTag: asset?.moodTag,
      captionStyle: sc.captionAnimation ?? src.recipe.caption.style,
      transitionIn: sc.transitionIn,
      transitionDurationSec: i > 0 && sc.transitionIn ? getTransitionDurationSec(sc.transitionIn) : undefined,
      nextTransitionDurationSec: next?.transitionIn ? getTransitionDurationSec(next.transitionIn) : undefined,
      kenBurnsPreset: sc.kenBurnsPreset,
      musicBpm: src.musicBpm ?? null,
      assetVerified: isTextCard || src.isAssetVerified(sc.sceneNumber),
      isTextCard,
      onScreenCaption: sc.onScreenCaption,
      voiceoverLine: sc.voiceoverLine,
      recipe: src.recipe,
    };
  });
}

/** Re-lints an already generated run after its text or scenes changed. */
export function relintRun(run: ReelRun, materials: AssetProvenance[]): CoherenceLintReport | undefined {
  if (!run.recipe) return run.coherenceLint;
  // A text edit does not change the files, so the earlier on-disk verdict still applies.
  const verified = new Set(
    (run.coherenceLint?.scenes ?? [])
      .filter((s) => s.results.some((r) => r.rule === 'L6' && r.passed))
      .map((s) => s.sceneNumber)
  );
  return lintRunCoherence(
    buildLintInputs({
      scenes: run.scenes,
      materials,
      recipe: run.recipe,
      eyesAndEars: run.eyesAndEars,
      musicBpm: run.musicTrack?.bpm,
      voiceTimingSource: run.voiceTimingSource ?? 'none',
      hasVoiceTrack: Boolean(run.audioWavBase64),
      isAssetVerified: (n) => verified.has(n),
    })
  );
}
