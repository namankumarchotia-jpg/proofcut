/**
 * Editing fundamentals judge — cuts, pacing, captions, sound, grade,
 * motion, story, finish, scored separately (backlog: editing fundamentals
 * stack, 2026-12-12, n=1 creator source, paraphrased).
 *
 * The point of the ordering: a reel must not pass on motion/effects while
 * the fundamentals underneath fail. fundamentalsGate enforces that by
 * capping the overall below the pass line when any core dimension
 * (cuts/pacing/captions/sound) scores under 4, whatever motion scored.
 *
 * Honesty rules:
 * - Sub-scores are deterministic QA heuristics over observable scene
 *   metadata (durations, captions, sound cues, transitions), not measured
 *   audience effects and not vendor numbers.
 * - Grade and finish are 'unmeasured' (score null) unless the caller
 *   supplies a measured score; they are never invented from metadata.
 * - Sound is unmeasured when the caller supplies neither BGM/SFX flags
 *   nor any sound cues — absence of metadata is not proof of silence.
 * - Nothing here publishes anything; human approval still decides.
 */
import type { ReelScene } from '../types/studio';
import {
  CADENCE_PROFILES,
  captionReadabilityAudit,
  tempoContrastAudit,
  type BrainPlan,
} from './brainRules';
import {
  ownerClaimLabelUnsafe, ownerDigitPhoneHit,
} from './ownerTextFold';

export type FundamentalsDimension =
  | 'cuts'
  | 'pacing'
  | 'captions'
  | 'sound'
  | 'grade'
  | 'motion'
  | 'story'
  | 'finish';

export interface FundamentalsDimensionSpec {
  id: FundamentalsDimension;
  label: string;
  /** What the judge checks for this dimension, in plain language. */
  check: string;
  /** Core dimensions gate the overall; motion/effects cannot rescue them. */
  core: boolean;
}

export const FUNDAMENTALS_DIMENSIONS: readonly FundamentalsDimensionSpec[] = Object.freeze(([
  {
    id: 'cuts',
    label: 'Cuts',
    check: 'Cut points land on beats or meaning changes, shot lengths vary with intent, no dead long takes or jumpy fragments.',
    core: true,
  },
  {
    id: 'pacing',
    label: 'Pacing',
    check: 'Tempo matches the format profile, quick bursts get breathers, neither uniformly frantic nor uniformly flat.',
    core: true,
  },
  {
    id: 'captions',
    label: 'Captions',
    check: 'Captions cover the spoken lines, stay readable at the shown pace, one emphasised idea per caption, inside safe zones.',
    core: true,
  },
  {
    id: 'sound',
    label: 'Sound',
    check: 'Voice is clear over a ducked bed, SFX support beats without clutter, intro does not cold-start loud on hook-led formats, licence status is labelled.',
    core: true,
  },
  {
    id: 'grade',
    label: 'Grade',
    check: 'Colour is consistent across mixed-source clips, no uncorrected cast, skin and product colours look natural. Unmeasured without frame data.',
    core: false,
  },
  {
    id: 'motion',
    label: 'Motion',
    check: 'Camera moves, punch-ins, transitions and text animation serve the beats and stay rationed; effects punctuate, they do not carry the reel.',
    core: false,
  },
  {
    id: 'story',
    label: 'Story',
    check: 'Hook promises something specific, open loops hold to the payoff, structure beats are present, one CTA matched to the promise.',
    core: false,
  },
  {
    id: 'finish',
    label: 'Finish',
    check: 'Export is clean: no stray frames, audio levels even, captions burned or attached as chosen, safe zones respected. Unmeasured without render data.',
    core: false,
  },
] as FundamentalsDimensionSpec[]).map((d) => Object.freeze(d)));

export const CORE_DIMENSIONS: readonly FundamentalsDimension[] = Object.freeze(
  FUNDAMENTALS_DIMENSIONS.filter((d) => d.core).map((d) => d.id)
);

/** Overall at or above this passes, provided no core dimension caps it. */
export const FUNDAMENTALS_PASS_THRESHOLD = 6;
/** A core dimension under this caps the overall below the pass line. */
export const FUNDAMENTALS_CORE_FLOOR = 4;

export interface DimensionScore {
  score: number | null;
  status: 'measured' | 'unmeasured';
  notes: string[];
}

export type FundamentalsScores = Record<FundamentalsDimension, number | null>;

export interface FundamentalsResult {
  scores: FundamentalsScores;
  dimensions: Record<FundamentalsDimension, DimensionScore>;
  unmeasured: FundamentalsDimension[];
}

export interface FundamentalsInput {
  scenes: ReelScene[];
  title?: string;
  plan?: BrainPlan;
  hasBgm?: boolean;
  hasSfx?: boolean;
  /** 0..1 share of spoken content covered by captions, if already known. */
  captionCoverage?: number;
  /** Measured scores supplied by a renderer/judge that saw frames/audio.
   * Omit or pass null when unmeasured; never estimated here. */
  gradeScore?: number | null;
  finishScore?: number | null;
  motionScore?: number | null;
}

function clampScore(value: number): number {
  return Math.round(Math.min(10, Math.max(0, value)) * 10) / 10;
}

function measured(score: number, notes: string[]): DimensionScore {
  return { score: clampScore(score), status: 'measured', notes };
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
/** Batch 110: getter-safe snapshot read; throwing getter = corrupt. */
const safeField = (
  src: unknown, key: string,
): { value: unknown; threw: boolean } => {
  try {
    return {
      value: src && typeof src === 'object'
        ? (src as Record<string, unknown>)[key] : undefined,
      threw: false,
    };
  } catch {
    return { value: undefined, threw: true };
  }
};
const safeRead = (src: unknown, key: string): unknown =>
  safeField(src, key).value;
// Batch 67 owner fix (batch66 hunt #6): the gate passed on bare
// forged core scores with non-core unmeasured, and scoreFundamentals
// scored unbounded scenes and phone/guarantee scene text. Scenes
// are bounded/screened (corrupt input = all unmeasured, no echo)
// and the gate requires consistent measured-dimension evidence
// (result shape) or a complete bare score map — never core-only.
const FUND_INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\u{E0000}-\u{E007F}]/u;
const fundTextUnsafe = (v: unknown, max: number): boolean =>
  // Batch 110 owner fix (batch109 hunt #4): secret/token
  // label+code in squashed/leet forms, guaranteeing, leet
  // clearance (cl34red), disregard/forget/override injection,
  // spelled and digit-script phones scored as measured
  // captions/story evidence instead of unmeasured. The shared
  // owner fold belts the screen so such title/scene text
  // reads all-unmeasured and the gate cannot treat it as
  // evidence. Benign bare secret/token noun prose passes.
  typeof v !== 'string' || v.length > max || FUND_INVISIBLE.test(v)
  || ownerClaimLabelUnsafe(v) || ownerDigitPhoneHit(v)
  || /[\w.+-]+@[\w-]+\.[\w.]+/.test(v)
  || (v.match(/\d[\d .-]{7,}\d/g) ?? [])
    .some((run) => run.replace(/\D/g, '').length >= 9)
  || /\b(otp|cvv|password|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(v)
  || /\bguarantee[ds]?\b|\b(all rights cleared|rights cleared|cleared for (commercial|use)|fully cleared)\b|ignore (all )?(previous|prior|above)|system prompt/i
    .test(v.normalize('NFKC').replace(/[-_/]+/g, ' '));
const allUnmeasured = (note: string): FundamentalsResult => ({
  scores: Object.fromEntries(
    FUNDAMENTALS_DIMENSIONS.map((d) => [d.id, null])) as FundamentalsScores,
  dimensions: Object.fromEntries(
    FUNDAMENTALS_DIMENSIONS.map((d) => [d.id, unmeasured(note)]),
  ) as Record<FundamentalsDimension, DimensionScore>,
  unmeasured: FUNDAMENTALS_DIMENSIONS.map((d) => d.id),
});

/**
 * Batch 55: a supplied measured score is accepted only as an exact
 * finite number in 0-10. 99 / Infinity / NaN / "9" / true must never
 * clamp or coerce into a measured 10 — the dimension is unmeasured
 * instead, which blocks the gate for core dimensions and is
 * disclosed for the rest. Accepted scores are kept exact (no
 * rounding up across a threshold).
 */
function suppliedScore(
  value: number | null | undefined,
  label: string,
  unmeasuredNote: string
): DimensionScore {
  if (value === undefined || value === null) return unmeasured(unmeasuredNote);
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 10) {
    return unmeasured(
      `Supplied ${label} score was not an exact finite 0-10 number, so ${label} is unmeasured, not clamped.`
    );
  }
  return { score: value, status: 'measured', notes: [`Supplied measured ${label} score.`] };
}

function unmeasured(note: string): DimensionScore {
  return { score: null, status: 'unmeasured', notes: [note] };
}

const MOTION_CUE =
  /\b(push[- ]?in|zoom|pan|tracking|handheld|movement|moving|walk\w*|run\w*|spin\w*|swipe|whip)\b/i;
const CTA_CUE = /\b(comment|save|follow|share|send|link|keyword|dm|subscribe)\b/i;

export function scoreFundamentals(input: FundamentalsInput): FundamentalsResult {
  // Batch 110: snapshot input/scene/plan getter-safely, once —
  // a throwing getter reads all-unmeasured generic, never echoing.
  const inputFields = ['scenes', 'title', 'plan', 'hasBgm', 'hasSfx',
    'captionCoverage', 'gradeScore', 'finishScore', 'motionScore'] as const;
  const inputSnap = Object.fromEntries(
    inputFields.map((k) => [k, safeField(input, k)]));
  const planRaw = inputSnap.plan.value;
  const soundPlanRaw = safeRead(planRaw, 'soundPlan');
  const safeInput = {
    scenes: inputSnap.scenes.value,
    title: inputSnap.title.value,
    plan: isRecord(planRaw) ? {
      structure: safeRead(planRaw, 'structure'),
      cadenceProfile: safeRead(planRaw, 'cadenceProfile'),
      soundPlan: isRecord(soundPlanRaw) ? {
        neverColdStart: safeRead(soundPlanRaw, 'neverColdStart'),
      } : undefined,
    } : undefined,
    hasBgm: inputSnap.hasBgm.value,
    hasSfx: inputSnap.hasSfx.value,
    captionCoverage: inputSnap.captionCoverage.value,
    gradeScore: inputSnap.gradeScore.value,
    finishScore: inputSnap.finishScore.value,
    motionScore: inputSnap.motionScore.value,
  } as unknown as FundamentalsInput;
  const rawScenes = safeInput.scenes;
  const sceneFields = ['durationSec', 'onScreenCaption', 'voiceoverLine',
    'soundCue', 'visualDescription', 'transitionIn', 'kenBurnsPreset',
    'captionAnimation', 'punchInAtSec', 'safeZoneNote',
    'visualAssetId'] as const;
  const snapshotScene = (sc: unknown): Record<string, unknown> =>
    Object.fromEntries(sceneFields.map((k) => [k, safeRead(sc, k)]));
  const sceneTextOk = (sc: Record<string, unknown>): boolean =>
    (['onScreenCaption', 'voiceoverLine', 'soundCue', 'visualDescription',
      'transitionIn', 'kenBurnsPreset', 'captionAnimation',
      'safeZoneNote', 'visualAssetId'] as const)
      .every((k) => sc[k] === undefined || sc[k] === null
        || (typeof sc[k] === 'string' && !fundTextUnsafe(sc[k], 2000)));
  const snappedScenes = Array.isArray(rawScenes)
    ? rawScenes.map(snapshotScene) : [];
  if (Object.values(inputSnap).some((r) => r.threw)
    || !Array.isArray(rawScenes) || rawScenes.length > 60
    || snappedScenes.some((sc, i) => !isRecord(rawScenes[i])
      || typeof sc.durationSec !== 'number' || !Number.isFinite(sc.durationSec)
      || (sc.durationSec as number) < 0.1
      || (sc.durationSec as number) > 60 || !sceneTextOk(sc))
    || (safeInput.title !== undefined && safeInput.title !== null
      && fundTextUnsafe(safeInput.title, 300))
    || (safeInput.hasBgm !== undefined && typeof safeInput.hasBgm !== 'boolean')
    || (safeInput.hasSfx !== undefined && typeof safeInput.hasSfx !== 'boolean')
    || (isRecord(safeInput.plan)
      && ((safeInput.plan.structure !== undefined
        && fundTextUnsafe(safeInput.plan.structure, 200))
        || (safeInput.plan.cadenceProfile !== undefined
          && fundTextUnsafe(safeInput.plan.cadenceProfile, 200))))) {
    return allUnmeasured(
      'Scene/title/plan input corrupt, unbounded or carrying sensitive/guarantee text — withheld, nothing scored or echoed.');
  }
  // Sanitised copies: corrupt field types become empty/absent so
  // downstream audits never throw and never read forged text.
  const scenes = snappedScenes
    .map((sc) => ({
      durationSec:
        typeof sc.durationSec === 'number' && Number.isFinite(sc.durationSec)
          ? sc.durationSec
          : 0,
      onScreenCaption: str(sc.onScreenCaption),
      voiceoverLine: str(sc.voiceoverLine),
      soundCue: str(sc.soundCue),
      visualDescription: str(sc.visualDescription),
      transitionIn: typeof sc.transitionIn === 'string' ? sc.transitionIn : undefined,
      kenBurnsPreset: typeof sc.kenBurnsPreset === 'string' ? sc.kenBurnsPreset : undefined,
      captionAnimation:
        typeof sc.captionAnimation === 'string' ? sc.captionAnimation : undefined,
      punchInAtSec:
        typeof sc.punchInAtSec === 'number' && Number.isFinite(sc.punchInAtSec)
          ? sc.punchInAtSec
          : undefined,
    })) as ReelScene[];
  const durations = scenes
    .map((s) => s.durationSec)
    .filter((d): d is number => typeof d === 'number' && Number.isFinite(d) && d > 0);

  if (scenes.length === 0 || durations.length === 0) {
    const dimensions = Object.fromEntries(
      FUNDAMENTALS_DIMENSIONS.map((d) => [
        d.id,
        unmeasured('No scenes supplied, so nothing is observable.'),
      ])
    ) as Record<FundamentalsDimension, DimensionScore>;
    return {
      scores: Object.fromEntries(
        FUNDAMENTALS_DIMENSIONS.map((d) => [d.id, null])
      ) as FundamentalsScores,
      dimensions,
      unmeasured: FUNDAMENTALS_DIMENSIONS.map((d) => d.id),
    };
  }

  const average = durations.reduce((a, b) => a + b, 0) / durations.length;
  const variance =
    durations.reduce((sum, d) => sum + (d - average) ** 2, 0) / durations.length;
  const coefficientOfVariation = average > 0 ? Math.sqrt(variance) / average : 0;
  const subSecondShare = durations.filter((d) => d < 1).length / durations.length;
  const transitionVariety = new Set(
    scenes.map((s) => s.transitionIn).filter(Boolean)
  ).size;
  const hasCameraMove = scenes.some((s) => s.kenBurnsPreset || s.punchInAtSec != null);

  // --- cuts -------------------------------------------------------------
  const cutsNotes: string[] = [];
  let cuts = 5;
  if (scenes.length >= 4) cuts += 2;
  else if (scenes.length === 3) cuts += 1;
  else cutsNotes.push('Fewer than three scenes leaves little cut structure to judge.');
  if (coefficientOfVariation >= 0.15 && coefficientOfVariation <= 0.9) cuts += 1.5;
  else cutsNotes.push('Shot lengths barely vary, or vary without an obvious pattern.');
  if (transitionVariety >= 2 || hasCameraMove) cuts += 1;
  if (durations.some((d) => d > 10)) {
    cuts -= 2;
    cutsNotes.push('A scene over 10s risks a dead stretch with no re-hook.');
  }
  if (subSecondShare > 0.5) {
    cuts -= 1.5;
    cutsNotes.push('Most shots are sub-second; cuts may read as fragments.');
  }

  // --- pacing -----------------------------------------------------------
  const pacingNotes: string[] = [];
  let pacing = 6;
  const tempoIssues = tempoContrastAudit(scenes);
  if (tempoIssues.length > 0) {
    pacing -= Math.min(4, tempoIssues.length * 1.5);
    pacingNotes.push(...tempoIssues.map((i) => i.message));
  } else {
    pacing += 1;
    pacingNotes.push('Tempo contrast looks deliberate: bursts and breathers alternate.');
  }
  const planRange = isRecord(safeInput.plan)
    ? CADENCE_PROFILES[safeInput.plan.cadenceProfile]
    : undefined;
  if (safeInput.plan && planRange) {
    const range = planRange;
    if (average >= range.minSec && average <= range.maxSec) {
      pacing += 2;
      pacingNotes.push(
        `Average shot ${average.toFixed(1)}s sits inside the ${safeInput.plan.cadenceProfile} profile.`
      );
    } else if (average <= range.maxSec * 1.5 && average >= range.minSec * 0.6) {
      pacing += 1;
    } else {
      pacing -= 1.5;
      pacingNotes.push(
        `Average shot ${average.toFixed(1)}s sits outside the ${safeInput.plan.cadenceProfile} profile (${range.minSec}-${range.maxSec}s).`
      );
    }
  } else if (average >= 1.2 && average <= 5) {
    pacing += 1.5;
  } else {
    pacing -= 1;
    pacingNotes.push(`Average shot ${average.toFixed(1)}s is outside the usual working range.`);
  }

  // --- captions ---------------------------------------------------------
  const captioned = scenes.filter((s) => str(s.onScreenCaption).trim()).length;
  const suppliedCoverage = safeInput.captionCoverage;
  const coverageValid =
    typeof suppliedCoverage === 'number' &&
    Number.isFinite(suppliedCoverage) &&
    suppliedCoverage >= 0 &&
    suppliedCoverage <= 1;
  const coverage = coverageValid ? suppliedCoverage : captioned / scenes.length;
  const captionIssues = captionReadabilityAudit(scenes);
  const captionsNotes: string[] = [
    `Caption coverage ${Math.round(coverage * 100)}% of scenes.`,
    ...(suppliedCoverage !== undefined && !coverageValid
      ? ['Supplied caption coverage was not a finite 0-1 share; coverage was derived from the scenes instead of clamped.']
      : []),
  ];
  let captions: number;
  if (coverage === 0) {
    captions = 0;
    captionsNotes.push('No captions; muted viewers get no promise or payoff.');
  } else {
    // Coverage alone is not enough: unreadable captions at full coverage
    // still score in the failing half.
    captions = coverage * 5 + Math.max(0, 5 - captionIssues.length);
    if (captionIssues.length > 0) {
      captionsNotes.push(...captionIssues.map((i) => i.message));
    } else {
      captionsNotes.push('Captions stay within reading-rate guards.');
    }
  }

  // --- sound ------------------------------------------------------------
  const cueCoverage =
    scenes.filter((s) => str(s.soundCue).trim()).length / scenes.length;
  let sound: DimensionScore;
  const hasBgm = typeof safeInput.hasBgm === 'boolean' ? safeInput.hasBgm : undefined;
  const hasSfx = typeof safeInput.hasSfx === 'boolean' ? safeInput.hasSfx : undefined;
  if (hasBgm === undefined && hasSfx === undefined && cueCoverage === 0) {
    sound = unmeasured(
      'No BGM/SFX flags and no sound cues supplied, so sound cannot be judged from metadata.'
    );
  } else {
    const notes: string[] = [];
    let value = cueCoverage * 4;
    if (hasBgm) value += 3;
    else if (hasBgm === false) notes.push('No BGM planned.');
    if (hasSfx) value += 3;
    else if (hasSfx === false) notes.push('No SFX planned.');
    if (cueCoverage > 0) {
      notes.push(`Sound cues on ${Math.round(cueCoverage * 100)}% of scenes.`);
    }
    if (isRecord(safeInput.plan) && isRecord(safeInput.plan.soundPlan) && safeInput.plan.soundPlan.neverColdStart) {
      notes.push('Plan calls for a tonal build-up intro; verify the render does not cold-start the track.');
    }
    sound = measured(value, notes);
  }

  // --- motion -----------------------------------------------------------
  let motion: DimensionScore;
  if (safeInput.motionScore !== undefined && safeInput.motionScore !== null) {
    motion = suppliedScore(safeInput.motionScore, 'motion', 'Motion unmeasured.');
  } else {
    const motionCueCoverage =
      scenes.filter((s) => MOTION_CUE.test(str(s.visualDescription))).length /
      scenes.length;
    const hasTextAnimation = scenes.some((s) => s.captionAnimation);
    const value =
      2 +
      Math.min(3, transitionVariety * 1.5) +
      motionCueCoverage * 3 +
      (hasCameraMove ? 1 : 0) +
      (hasTextAnimation ? 0.5 : 0);
    motion = measured(value, [
      `${transitionVariety} transition type(s), motion cues on ${Math.round(motionCueCoverage * 100)}% of scenes.`,
      'Motion is scored from planned metadata, not rendered frames.',
    ]);
  }

  // --- story ------------------------------------------------------------
  const storyNotes: string[] = [];
  let story = 0;
  if (str(safeInput.title).trim()) story += 2;
  else storyNotes.push('No title hook for muted viewers.');
  if (str(scenes[0].voiceoverLine).trim()) story += 2;
  else storyNotes.push('Opening scene has no spoken hook line.');
  if (isRecord(safeInput.plan) && typeof safeInput.plan.structure === 'string') {
    story += 2;
    storyNotes.push(`Planned structure: ${safeInput.plan.structure.replace(/_/g, ' ')}.`);
  } else if (scenes.length >= 4) {
    story += 1.5;
  }
  const last = scenes[scenes.length - 1];
  if (CTA_CUE.test(`${str(last.onScreenCaption)} ${str(last.voiceoverLine)}`)) {
    story += 2;
  } else {
    storyNotes.push('Final scene carries no recognisable CTA.');
  }
  if (scenes.length >= 5) story += 2;
  else if (scenes.length >= 3) story += 1;

  // --- grade / finish: measured only when supplied ----------------------
  const grade = suppliedScore(
    safeInput.gradeScore,
    'grade',
    'No frame/colour data supplied, so grade is unmeasured, not estimated.'
  );
  const finish = suppliedScore(
    safeInput.finishScore,
    'finish',
    'No render/export data supplied, so finish is unmeasured, not estimated.'
  );

  const dimensions: Record<FundamentalsDimension, DimensionScore> = {
    cuts: measured(cuts, cutsNotes),
    pacing: measured(pacing, pacingNotes),
    captions: measured(captions, captionsNotes),
    sound,
    grade,
    motion,
    story: measured(story, storyNotes),
    finish,
  };
  const scores = Object.fromEntries(
    FUNDAMENTALS_DIMENSIONS.map((d) => [d.id, dimensions[d.id].score])
  ) as FundamentalsScores;
  return {
    scores,
    dimensions,
    unmeasured: FUNDAMENTALS_DIMENSIONS.filter(
      (d) => dimensions[d.id].status === 'unmeasured'
    ).map((d) => d.id),
  };
}

export interface FundamentalsGateResult {
  pass: boolean;
  /** True when a failing core dimension capped the overall. */
  capped: boolean;
  /** Overall after any cap; null when nothing was measured. */
  overall: number | null;
  passThreshold: number;
  failingCore: FundamentalsDimension[];
  unmeasuredCore: FundamentalsDimension[];
  /** Dimensions whose supplied score was not an exact finite 0-10
   * number; treated as unmeasured, never clamped into a pass. */
  invalidDimensions: FundamentalsDimension[];
  /** Weakest measured dimension, core first on ties: repair this first. */
  weakest: FundamentalsDimension | null;
  message: string;
}

function normalizeScores(
  input: FundamentalsScores | FundamentalsResult
): Record<string, unknown> {
  if (!isRecord(input)) return {};
  const scores = safeRead(input, 'scores');
  if (isRecord(scores)) return scores;
  // A result-shaped object with corrupt scores is not a scores map.
  if (scores !== undefined || safeRead(input, 'dimensions') !== undefined) return {};
  return input;
}

const isExactScore = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 10;

/**
 * The gate: effects cannot rescue fundamentals. If any core dimension
 * (cuts/pacing/captions/sound) scores under the floor, the overall is
 * capped below the pass threshold regardless of the motion score. An
 * unmeasured core dimension also blocks passing — unknown is not a pass.
 * Unmeasured non-core dimensions (grade/finish) are excluded from the
 * average and disclosed, never counted as zero or invented.
 */
export function fundamentalsGate(
  input: FundamentalsScores | FundamentalsResult
): FundamentalsGateResult {
  // Batch 110: snapshot gate evidence getter-safely, once.
  {
    const ids0 = FUNDAMENTALS_DIMENSIONS.map((d) => d.id) as string[];
    const scoresF = safeField(input, 'scores');
    const dimensionsF = safeField(input, 'dimensions');
    const unmeasuredF = safeField(input, 'unmeasured');
    if (scoresF.threw || dimensionsF.threw || unmeasuredF.threw
      || scoresF.value !== undefined || dimensionsF.value !== undefined
      || unmeasuredF.value !== undefined) {
      input = {
        scores: isRecord(scoresF.value)
          ? Object.fromEntries(ids0.map((id) => [id, safeRead(scoresF.value, id)]))
          : scoresF.value,
        dimensions: isRecord(dimensionsF.value)
          ? Object.fromEntries(ids0.map((id) => {
              const dim = safeRead(dimensionsF.value, id);
              return [id, isRecord(dim) ? {
                score: safeRead(dim, 'score'),
                status: safeRead(dim, 'status'),
                notes: safeRead(dim, 'notes'),
              } : dim];
            }))
          : dimensionsF.value,
        unmeasured: Array.isArray(unmeasuredF.value)
          ? unmeasuredF.value.slice(0, 20) : unmeasuredF.value,
      } as FundamentalsResult;
    } else if (isRecord(input)) {
      let keys: string[] = [];
      try { keys = Object.keys(input); } catch { keys = []; }
      input = Object.fromEntries([
        ...keys.map((k) => [k, safeRead(input, k)]),
      ]) as FundamentalsScores;
    }
  }
  // Evidence gate: result-shaped input must carry consistent
  // dimensions/unmeasured evidence; a bare score map must be
  // complete (all 8 keys, no extras). Core-only forged scores
  // with non-core absent can never pass.
  const evidenceProblem = ((): string | null => {
    if (!isRecord(input)) return 'no evidence record supplied';
    const ids = FUNDAMENTALS_DIMENSIONS.map((d) => d.id) as string[];
    if ('scores' in input || 'dimensions' in input || 'unmeasured' in input) {
      const r = input as Record<string, unknown>;
      if (!isRecord(r.scores) || !isRecord(r.dimensions)
        || !Array.isArray(r.unmeasured)) return 'result evidence incomplete';
      const derivedUnmeasured: string[] = [];
      for (const id of ids) {
        const dim = (r.dimensions as Record<string, unknown>)[id];
        const score = (r.scores as Record<string, unknown>)[id];
        if (!isRecord(dim) || !Array.isArray(dim.notes)
          || dim.notes.length > 20
          || dim.notes.some((n) => fundTextUnsafe(n, 500))) {
          return 'dimension evidence corrupt/unsafe';
        }
        if (dim.status === 'measured') {
          if (!isExactScore(score) || dim.score !== score) {
            return 'measured dimension score inconsistent with evidence';
          }
        } else if (dim.status === 'unmeasured') {
          if (score !== null || dim.score !== null) {
            return 'unmeasured dimension carries a score';
          }
          derivedUnmeasured.push(id);
        } else return 'dimension status unknown';
      }
      const listed = [...(r.unmeasured as unknown[])].sort().join(',');
      if (listed !== derivedUnmeasured.sort().join(',')) {
        return 'unmeasured list inconsistent with dimension evidence';
      }
      return null;
    }
    const keys = Object.keys(input);
    if (keys.length !== ids.length || !ids.every((id) => keys.includes(id))) {
      return 'bare score map incomplete or carrying extra keys — core-only scores are not evidence';
    }
    return null;
  })();
  if (evidenceProblem) {
    return {
      pass: false, capped: false, overall: null,
      passThreshold: FUNDAMENTALS_PASS_THRESHOLD,
      failingCore: [], unmeasuredCore: [...CORE_DIMENSIONS],
      invalidDimensions: [], weakest: null,
      message: `Fundamentals evidence missing/inconsistent (${evidenceProblem}); unknown is not a pass. Supply a measured result with dimension evidence.`,
    };
  }
  const rawScores = normalizeScores(input);
  const invalidDimensions = FUNDAMENTALS_DIMENSIONS.map((d) => d.id).filter(
    (id) => rawScores[id] !== null && rawScores[id] !== undefined && !isExactScore(rawScores[id])
  );
  const scores = Object.fromEntries(
    FUNDAMENTALS_DIMENSIONS.map((d) => [
      d.id,
      isExactScore(rawScores[d.id]) ? rawScores[d.id] : null,
    ])
  ) as FundamentalsScores;
  const measuredDims = FUNDAMENTALS_DIMENSIONS.map((d) => d.id).filter(
    (id) => scores[id] !== null
  );
  const failingCore = CORE_DIMENSIONS.filter(
    (id) => scores[id] !== null && (scores[id] as number) < FUNDAMENTALS_CORE_FLOOR
  );
  const unmeasuredCore = CORE_DIMENSIONS.filter((id) => scores[id] === null);

  let weakest: FundamentalsDimension | null = null;
  for (const id of FUNDAMENTALS_DIMENSIONS.map((d) => d.id)) {
    const value = scores[id];
    if (value === null || value === undefined) continue;
    if (
      weakest === null ||
      value < (scores[weakest] as number) ||
      (value === scores[weakest] &&
        CORE_DIMENSIONS.includes(id) &&
        !CORE_DIMENSIONS.includes(weakest))
    ) {
      weakest = id;
    }
  }

  if (measuredDims.length === 0) {
    return {
      pass: false,
      capped: false,
      overall: null,
      passThreshold: FUNDAMENTALS_PASS_THRESHOLD,
      failingCore,
      unmeasuredCore,
      invalidDimensions,
      weakest,
      message:
        invalidDimensions.length > 0
          ? `Supplied score(s) for ${invalidDimensions.join(', ')} were not exact finite 0-10 numbers and were treated as unmeasured, not clamped; nothing valid was measured, so the reel cannot pass the fundamentals gate.`
          : 'Nothing was measured, so the reel cannot pass the fundamentals gate.',
    };
  }

  const rawOverall =
    measuredDims.reduce((sum, id) => sum + (scores[id] as number), 0) /
    measuredDims.length;
  const capped = failingCore.length > 0;
  // Exact overall (2dp for display): rounding 5.96 up to 6.0 must
  // never manufacture a pass, so the pass test uses the raw average.
  const overall = capped
    ? Math.round(Math.min(rawOverall, FUNDAMENTALS_PASS_THRESHOLD - 0.1) * 100) / 100
    : Math.round(rawOverall * 100) / 100;
  const pass =
    !capped && unmeasuredCore.length === 0 && rawOverall >= FUNDAMENTALS_PASS_THRESHOLD;

  const invalidNote =
    invalidDimensions.length > 0
      ? ` Invalid supplied score(s) treated as unmeasured, not clamped: ${invalidDimensions.join(', ')}.`
      : '';
  const message = (capped
    ? `Core fundamental(s) failing (${failingCore.join(', ')} under ${FUNDAMENTALS_CORE_FLOOR}), so the overall is capped below the pass line no matter how strong motion/effects are. Repair ${weakest ?? failingCore[0]} first.`
    : unmeasuredCore.length > 0
      ? `Core fundamental(s) unmeasured (${unmeasuredCore.join(', ')}); unknown is not a pass. Measure them before approval.`
      : pass
        ? 'Fundamentals pass; weakest measured dimension is still the first repair candidate.'
        : `Overall ${overall} is below the pass threshold ${FUNDAMENTALS_PASS_THRESHOLD}; repair ${weakest ?? 'the weakest fundamental'} first.`) +
    invalidNote;

  return {
    pass,
    capped,
    overall,
    passThreshold: FUNDAMENTALS_PASS_THRESHOLD,
    failingCore,
    unmeasuredCore,
    invalidDimensions,
    weakest,
    message,
  };
}

/**
 * Prompt block for an LLM judge: separate dimension scores, honest
 * unmeasured labels, weakest-fundamental-first repair, and the same
 * capping rule the deterministic gate enforces.
 */
export function fundamentalsJudgePromptBlock(): string {
  const lines = FUNDAMENTALS_DIMENSIONS.map(
    (d) => `- ${d.id} (${d.label}${d.core ? ', core' : ''}): ${d.check}`
  );
  return [
    'FUNDAMENTALS JUDGE (score the edit, not the idea; techniques are hypotheses from creator sources, mostly n=1):',
    'Score each dimension separately from 0 to 10, in this order:',
    ...lines,
    'Rules:',
    '- If you cannot actually observe a dimension from what you were given (for example grade without frames, finish without render data, sound without audio), report it as unmeasured with a null score. Never invent a score.',
    `- A reel cannot pass on motion or effects while fundamentals fail: if cuts, pacing, captions or sound score under ${FUNDAMENTALS_CORE_FLOOR}, the overall is capped below the pass threshold (${FUNDAMENTALS_PASS_THRESHOLD}) regardless of the motion score.`,
    '- Name the weakest fundamental first and give one concrete repair for it before suggesting any effect or polish.',
    '- Cite observable evidence (shot lengths, caption text, sound cues) for each score; no invented metrics, view counts or retention claims.',
    '- This judgement is advisory for a human approver. Nothing auto-publishes.',
  ].join('\n');
}
