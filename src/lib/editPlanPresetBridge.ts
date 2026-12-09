/**
 * Bridge between W3's manual effect presets (EffectPresetPanel:
 * TechniqueRecipeStep) and the edit-plan DSL (TechniqueNode).
 *
 * Parity contract: a technique dialled in manually and the same
 * technique emitted by code must be the same recipe, compile to the
 * same execution steps, and round-trip without loss. Mappings:
 *   zoom_keyframes -> keyframed-transform (fromScale/toScale/easing/anchor)
 *   caption_style  -> kinetic-captions (style/wordsPerLine/position/colour)
 *   transition     -> hard-cut | crossfade | whip-pan | zoom-transition
 *                     (+ beat-snapped-cuts node when onBeat)
 *   speed_ramp     -> speed-ramp (startSpeed/endSpeed/rampAt)
 * Easing spelling differs (ease_in_out vs ease-in-out) and transition
 * duration is ms manually vs seconds in the DSL; both conversions are
 * exact and tested against the real EFFECT_PRESETS.
 */
import type {
  CaptionParams,
  SpeedRampParams,
  TechniqueRecipeStep,
  TransitionParams,
  ZoomParams,
} from './effectPresets';
import type { TechniqueNode } from './editPlan';

export function presetStepToTechniqueNodes(step: TechniqueRecipeStep): TechniqueNode[] {
  switch (step.techniqueId) {
    case 'zoom_keyframes': {
      const p = step.params as ZoomParams;
      return [{
        techniqueId: 'keyframed-transform',
        params: {
          scaleFrom: p.fromScale,
          scaleTo: p.toScale,
          easing: p.easing.replace(/_/g, '-'),
          anchor: p.anchor,
        },
      }];
    }
    case 'caption_style': {
      const p = step.params as CaptionParams;
      return [{
        techniqueId: 'kinetic-captions',
        params: {
          style: p.style,
          wordsPerLine: p.wordsPerLine,
          position: p.position,
          highlightColour: p.highlightColour,
        },
      }];
    }
    case 'transition': {
      const p = step.params as TransitionParams;
      const byKind: Record<TransitionParams['kind'], TechniqueNode> = {
        cut: { techniqueId: 'hard-cut', params: {} },
        crossfade: { techniqueId: 'crossfade', params: { durationSec: p.durationMs / 1000 } },
        whip: { techniqueId: 'whip-pan', params: { durationSec: p.durationMs / 1000 } },
        zoom_through: { techniqueId: 'zoom-transition', params: { durationSec: p.durationMs / 1000 } },
      };
      const nodes = [byKind[p.kind]];
      if (p.onBeat) nodes.push({ techniqueId: 'beat-snapped-cuts', params: {} });
      return nodes;
    }
    case 'speed_ramp': {
      const p = step.params as SpeedRampParams;
      return [{
        techniqueId: 'speed-ramp',
        params: { speedFrom: p.startSpeed, speedTo: p.endSpeed, rampAt: p.rampAt },
      }];
    }
  }
}

/** Inverse for a single node (+ optional beat node) back to manual state. */
export function techniqueNodesToPresetStep(
  nodes: TechniqueNode[]
): TechniqueRecipeStep | null {
  const [node, ...rest] = nodes;
  if (!node) return null;
  const onBeat = rest.some((n) => n.techniqueId === 'beat-snapped-cuts');
  const num = (name: string, fallback: number) =>
    typeof node.params[name] === 'number' ? (node.params[name] as number) : fallback;
  const str = (name: string, fallback: string) =>
    typeof node.params[name] === 'string' ? (node.params[name] as string) : fallback;
  switch (node.techniqueId) {
    case 'keyframed-transform':
      return {
        techniqueId: 'zoom_keyframes',
        source: 'code',
        params: {
          fromScale: num('scaleFrom', 1),
          toScale: num('scaleTo', 1.1),
          easing: str('easing', 'ease-in-out').replace(/-/g, '_') as ZoomParams['easing'],
          anchor: str('anchor', 'centre') as ZoomParams['anchor'],
        },
      };
    case 'kinetic-captions':
      return {
        techniqueId: 'caption_style',
        source: 'code',
        params: {
          style: str('style', 'karaoke_word') as CaptionParams['style'],
          wordsPerLine: num('wordsPerLine', 4),
          position: str('position', 'bottom_safe') as CaptionParams['position'],
          highlightColour: str('highlightColour', 'indigo') as CaptionParams['highlightColour'],
        },
      };
    case 'hard-cut':
      return { techniqueId: 'transition', source: 'code', params: { kind: 'cut', durationMs: 0, onBeat } };
    case 'crossfade':
    case 'whip-pan':
    case 'zoom-transition': {
      const kind = node.techniqueId === 'crossfade'
        ? 'crossfade'
        : node.techniqueId === 'whip-pan'
          ? 'whip'
          : 'zoom_through';
      return {
        techniqueId: 'transition',
        source: 'code',
        params: { kind, durationMs: Math.round(num('durationSec', 0.3) * 1000), onBeat },
      };
    }
    case 'speed-ramp':
      return {
        techniqueId: 'speed_ramp',
        source: 'code',
        params: {
          startSpeed: num('speedFrom', 1),
          endSpeed: num('speedTo', 0.5),
          rampAt: str('rampAt', 'middle') as SpeedRampParams['rampAt'],
        },
      };
    default:
      return null;
  }
}
