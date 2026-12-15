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
 *
 * Batch 75 owner fix (batch74 hunt #2): forged params fail closed
 * at source — NaN/Infinity scale/duration, guarantee easing/anchor
 * and unknown transition kinds return [] (never a [null] node,
 * never verbatim), and the inverse validates node params against
 * the taxonomy ranges/enums (forged style/position and
 * wordsPerLine 1e9 return null). Valid preset round-trips are
 * preserved exactly; throwing getters degrade to []/null.
 */
import {
  isValidTechniqueParams,
  type CaptionParams,
  type SpeedRampParams,
  type TechniqueRecipeStep,
  type TransitionParams,
  type ZoomParams,
} from './effectPresets';
import type { TechniqueNode } from './editPlan';

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const finiteIn = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;

export function presetStepToTechniqueNodes(step: TechniqueRecipeStep): TechniqueNode[] {
  try {
    if (!isRec(step) || !isValidTechniqueParams(step.techniqueId, step.params)) {
      return [];
    }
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
        const node = byKind[p.kind];
        if (!node) return [];
        const nodes = [node];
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
      default:
        return [];
    }
  } catch {
    return [];
  }
}

/**
 * Inverse for a single node (+ optional beat node) back to manual
 * state. A param that is present but forged (wrong type, NaN,
 * out of taxonomy range, unknown enum) returns null instead of
 * falling back or passing verbatim; absent params keep their
 * historical defaults so valid partial nodes still convert.
 */
export function techniqueNodesToPresetStep(
  nodes: TechniqueNode[]
): TechniqueRecipeStep | null {
  try {
    if (!Array.isArray(nodes) || nodes.length < 1 || nodes.length > 10) return null;
    const [node, ...rest] = nodes;
    if (!isRec(node) || !isRec(node.params)
      || Object.keys(node.params).length > 20) return null;
    let onBeat = false;
    for (const extra of rest) {
      if (!isRec(extra) || extra.techniqueId !== 'beat-snapped-cuts'
        || !isRec(extra.params) || onBeat
        || Object.keys(extra.params).some((k) => k !== 'toleranceSec')
        || (extra.params.toleranceSec !== undefined
          && !finiteIn(extra.params.toleranceSec, 0, 0.5))) {
        return null;
      }
      onBeat = true;
    }
    const params = node.params as Record<string, unknown>;
    const onlyKeys = (keys: string[]): boolean =>
      Object.keys(params).every((k) => keys.includes(k));
    // Present-but-invalid => null (signalled by undefined sentinel
    // only when the caller checks `bad`); absent => fallback.
    let bad = false;
    const num = (name: string, fallback: number, lo: number, hi: number): number => {
      const v = params[name];
      if (v === undefined) return fallback;
      if (!finiteIn(v, lo, hi)) { bad = true; return fallback; }
      return v;
    };
    const int = (name: string, fallback: number, lo: number, hi: number): number => {
      const v = params[name];
      if (v === undefined) return fallback;
      if (!Number.isInteger(v) || (v as number) < lo || (v as number) > hi) {
        bad = true; return fallback;
      }
      return v as number;
    };
    const str = (name: string, fallback: string, options: string[]): string => {
      const v = params[name];
      if (v === undefined) return fallback;
      if (typeof v !== 'string' || !options.includes(v)) { bad = true; return fallback; }
      return v;
    };
    switch (node.techniqueId) {
      case 'keyframed-transform': {
        if (!onlyKeys(['scaleFrom', 'scaleTo', 'opacityFrom', 'opacityTo', 'easing', 'anchor'])) return null;
        num('opacityFrom', 1, 0, 1);
        num('opacityTo', 1, 0, 1);
        const step: TechniqueRecipeStep = {
          techniqueId: 'zoom_keyframes',
          source: 'code',
          params: {
            fromScale: num('scaleFrom', 1, 0.2, 3),
            toScale: num('scaleTo', 1.1, 0.2, 3),
            easing: str('easing', 'ease-in-out',
              ['linear', 'ease-in', 'ease-out', 'ease-in-out'])
              .replace(/-/g, '_') as ZoomParams['easing'],
            anchor: str('anchor', 'centre', ['centre', 'subject']) as ZoomParams['anchor'],
          },
        };
        return bad ? null : step;
      }
      case 'kinetic-captions': {
        if (!onlyKeys(['style', 'wordsPerLine', 'position', 'highlightColour'])) return null;
        const step: TechniqueRecipeStep = {
          techniqueId: 'caption_style',
          source: 'code',
          params: {
            style: str('style', 'karaoke_word',
              ['word_stagger', 'typewriter', 'mask_rise', 'marker_highlight',
                'split_flap', 'karaoke_word', 'line_by_line', 'static']) as CaptionParams['style'],
            wordsPerLine: int('wordsPerLine', 4, 1, 12),
            position: str('position', 'bottom_safe',
              ['bottom_safe', 'centre']) as CaptionParams['position'],
            highlightColour: str('highlightColour', 'indigo',
              ['indigo', 'white']) as CaptionParams['highlightColour'],
          },
        };
        return bad ? null : step;
      }
      case 'hard-cut':
        if (!onlyKeys([])) return null;
        return { techniqueId: 'transition', source: 'code', params: { kind: 'cut', durationMs: 0, onBeat } };
      case 'crossfade':
      case 'whip-pan':
      case 'zoom-transition': {
        if (!onlyKeys(['durationSec', 'scaleTo'])) return null;
        if (node.techniqueId !== 'zoom-transition' && params.scaleTo !== undefined) return null;
        num('scaleTo', 1.25, 1, 2);
        const kind = node.techniqueId === 'crossfade'
          ? 'crossfade'
          : node.techniqueId === 'whip-pan'
            ? 'whip'
            : 'zoom_through';
        // 0..2s mirrors the manual durationMs bound (0..2000) so a
        // valid manual crossfade round-trips; NaN/forged => null.
        const durationMs = Math.round(num('durationSec', 0.3, 0, 2) * 1000);
        return bad ? null : {
          techniqueId: 'transition',
          source: 'code',
          params: { kind, durationMs, onBeat },
        };
      }
      case 'speed-ramp': {
        if (!onlyKeys(['speedFrom', 'speedTo', 'rampAt'])) return null;
        const step: TechniqueRecipeStep = {
          techniqueId: 'speed_ramp',
          source: 'code',
          params: {
            startSpeed: num('speedFrom', 1, 0.1, 4),
            endSpeed: num('speedTo', 0.5, 0.1, 4),
            rampAt: str('rampAt', 'middle',
              ['start', 'middle', 'end']) as SpeedRampParams['rampAt'],
          },
        };
        return bad ? null : step;
      }
      default:
        return null;
    }
  } catch {
    return null;
  }
}
