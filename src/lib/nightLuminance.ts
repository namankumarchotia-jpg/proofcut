/**
 * Luminance-based night check, dry (batch 22B, 14 Dec 2026).
 *
 * Gap (batch-20 problem hunt #4): night was author-declared —
 * fixture brightVisual flags asserted by hand, designed cards
 * unflagged bright surfaces, no luminance read anywhere. Night 8.0
 * average was the least-measured dimension and lifted every overall.
 *
 * This is the dry measurement that replaces declaration when frame
 * luminance samples exist: per-scene relative luminance (0..1,
 * WCAG-style) mean + p95, duration-weighted glare share, adjacent
 * scene luminance jumps (flash/glare step at cuts), and designed-
 * card surface luminance when the card colour is known.
 *
 * Fail-closed contract: no samples = unmeasured, verdict
 * 'unmeasured', brightShare null. A declared flag is never upgraded
 * to a measurement, and missing scenes are counted, not assumed
 * dark.
 *
 * Batch 30 owner fix (batch29 defect 5): corrupt samples fail closed
 * at source — zero/non-finite durations, duplicate or non-positive-
 * integer scene numbers, invented source strings and out-of-range
 * luminance values are named issues with verdict 'fail' (never a
 * pass behind a null/NaN brightShare, never double-counted glare).
 * Optional expectedSceneNumbers adds a completeness check: missing
 * or extra scenes fail, missing scenes are not assumed dark. Thresholds are disclosed constants, not fitted claims:
 * a scene is glare-bright when its mean luminance exceeds 0.65
 * (bright sky/white card territory at night brightness) or its
 * p95 exceeds 0.92 (near-white regions dominate the frame).
 *
 * Batch 74 owner fix (batch73 hunt #6): raw source/scene/duration/
 * luminance values are never echoed into issues/disclosure (a
 * guarantee/injection phone source and a phone scene number relayed
 * verbatim before); only in-bound scene numbers are named.
 * sanitizeNightLuminanceSamples now bounds field values — a record
 * with a 1e9 duration, 99 luminance or a guarantee source reads
 * absent (unmeasured) instead of surviving to be quoted. Throwing
 * getters fail closed in both entry points.
 */

/** Batch 48A bounds: sample count / scene / duration sanity. */
export const NIGHT_MAX_SAMPLES = 200;
export const NIGHT_MAX_SCENE_NUMBER = 10_000;
export const NIGHT_MAX_DURATION_SEC = 86_400;
export const NIGHT_GLARE_MEAN_LUMINANCE = 0.65;
export const NIGHT_GLARE_P95_LUMINANCE = 0.92;
/** Adjacent-scene mean jump that reads as a glare step at the cut. */
export const NIGHT_LUMINANCE_JUMP = 0.45;

export interface SceneLuminanceSample {
  sceneNumber: number;
  durationSec: number;
  /** Mean relative luminance 0..1 of sampled frames in the scene. */
  meanLuminance?: number | null;
  /** 95th-percentile frame luminance 0..1, when sampled. */
  p95Luminance?: number | null;
  /** Designed-card surface luminance when the card colour is known. */
  cardSurfaceLuminance?: number | null;
  source: 'frame_sample' | 'card_colour' | 'declared_only';
}

export interface NightLuminanceAudit {
  measured: boolean;
  /** Duration-weighted glare-bright share; null = unmeasured. */
  brightShare: number | null;
  glareScenes: number[];
  unmeasuredScenes: number[];
  /** Adjacent measured scenes with a glare-step luminance jump. */
  luminanceJumps: Array<{ fromScene: number; toScene: number; delta: number }>;
  verdict: 'pass' | 'fail' | 'unmeasured';
  issues: string[];
  disclosure: string;
}

const validLum = (v: number | null | undefined): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1;

function auditNightLuminanceInner(
  samples: readonly SceneLuminanceSample[],
  expectedSceneNumbers?: readonly number[]
): NightLuminanceAudit {
  const list = Array.isArray(samples) ? samples : [];
  const corruptIssues: string[] = [];
  // Batch 48A: bound the sample set at source (strict guard caps at
  // 100; owner cap matches sanitize-on-load). Over-bound is fail,
  // never a partial pass over the first N scenes.
  if (!Array.isArray(samples) || list.length > NIGHT_MAX_SAMPLES) {
    return {
      measured: false,
      brightShare: null,
      glareScenes: [],
      unmeasuredScenes: [],
      luminanceJumps: [],
      verdict: 'fail',
      issues: [
        `night luminance samples are corrupt/over ${NIGHT_MAX_SAMPLES} — night read unmeasured, never a partial pass`,
      ],
      disclosure:
        'night check FAILED closed dry: sample set corrupt or over bound; brightShare unmeasured, no night pass may be quoted',
    };
  }
  const sceneCounts = new Map<number, number>();
  for (const s of list) {
    if (Number.isInteger(s?.sceneNumber) && s.sceneNumber > 0
        && s.sceneNumber <= NIGHT_MAX_SCENE_NUMBER) {
      sceneCounts.set(s.sceneNumber, (sceneCounts.get(s.sceneNumber) ?? 0) + 1);
    }
  }
  const duplicateScenes = [...sceneCounts.entries()].filter(([, n]) => n > 1).map(([n]) => n);
  const SOURCES = ['frame_sample', 'card_colour', 'declared_only'];
  const corruptScenes = new Set<number>();
  for (const s of list) {
    const label = Number.isInteger(s?.sceneNumber) && s.sceneNumber > 0
        && s.sceneNumber <= NIGHT_MAX_SCENE_NUMBER
      ? `scene ${s.sceneNumber}`
      : 'scene (invalid number withheld)';
    let corrupt = false;
    if (!Number.isInteger(s?.sceneNumber) || s.sceneNumber <= 0
        || s.sceneNumber > NIGHT_MAX_SCENE_NUMBER) {
      corruptIssues.push(`${label}: scene number is not a positive integer within bound — sample corrupt, not measured`);
      corrupt = true;
    } else if (duplicateScenes.includes(s.sceneNumber)) {
      corrupt = true; // named once below
    }
    if (typeof s?.durationSec !== 'number' || !Number.isFinite(s.durationSec)
        || s.durationSec <= 0 || s.durationSec > NIGHT_MAX_DURATION_SEC) {
      corruptIssues.push(
        `${label}: durationSec is not finite/positive/within bound — duration-weighted glare share would read null/non-finite behind a passing verdict (value withheld)`
      );
      corrupt = true;
    }
    if (!SOURCES.includes(s?.source)) {
      corruptIssues.push(
        `${label}: source is not frame_sample/card_colour/declared_only — unknown provenance must not count as measured (value withheld)`
      );
      corrupt = true;
    }
    for (const [field, v] of [
      ['meanLuminance', s?.meanLuminance],
      ['p95Luminance', s?.p95Luminance],
      ['cardSurfaceLuminance', s?.cardSurfaceLuminance],
    ] as const) {
      if (v != null && !validLum(v)) {
        corruptIssues.push(`${label}: ${field} is outside 0..1 — corrupt sample, not measured (value withheld)`);
        corrupt = true;
      }
    }
    if (corrupt && Number.isInteger(s?.sceneNumber)) corruptScenes.add(s.sceneNumber);
  }
  for (const n of duplicateScenes) {
    corruptIssues.push(`scene ${n}: duplicate sample — glare duration would double-count this scene; all copies excluded`);
  }
  // Completeness against the reel's expected scenes, when supplied.
  let missingExpected: number[] = [];
  if (expectedSceneNumbers !== undefined) {
    if (
      !Array.isArray(expectedSceneNumbers) ||
      expectedSceneNumbers.length > NIGHT_MAX_SAMPLES ||
      !expectedSceneNumbers.every((n) => Number.isInteger(n) && n > 0 && n <= NIGHT_MAX_SCENE_NUMBER) ||
      new Set(expectedSceneNumbers).size !== expectedSceneNumbers.length
    ) {
      corruptIssues.push('expectedSceneNumbers is not a list of unique positive integers — completeness unmeasured');
    } else {
      const present = new Set(list.map((s) => s?.sceneNumber));
      missingExpected = expectedSceneNumbers.filter((n) => !present.has(n));
      const extra = [...present].filter(
        (n): n is number => Number.isInteger(n) && n > 0
          && n <= NIGHT_MAX_SCENE_NUMBER
          && !expectedSceneNumbers.includes(n as number)
      );
      if (missingExpected.length) {
        corruptIssues.push(
          `scene(s) ${missingExpected.join(', ')} have no luminance sample — night read is incomplete, missing scenes are not assumed dark`
        );
      }
      if (extra.length) {
        corruptIssues.push(`sample(s) for unexpected scene(s) ${extra.join(', ')} — sample set does not match the reel`);
      }
    }
  }
  const isCorrupt = (s: SceneLuminanceSample): boolean =>
    !Number.isInteger(s?.sceneNumber) || s.sceneNumber <= 0
    || s.sceneNumber > NIGHT_MAX_SCENE_NUMBER ||
    duplicateScenes.includes(s.sceneNumber) ||
    typeof s?.durationSec !== 'number' || !Number.isFinite(s.durationSec)
    || s.durationSec <= 0 || s.durationSec > NIGHT_MAX_DURATION_SEC ||
    !SOURCES.includes(s?.source) ||
    [s?.meanLuminance, s?.p95Luminance, s?.cardSurfaceLuminance].some((v) => v != null && !validLum(v));
  const measuredScenes = list.filter(
    (s) =>
      !isCorrupt(s) &&
      s.source !== 'declared_only' &&
      (validLum(s.meanLuminance) || validLum(s.cardSurfaceLuminance))
  );
  const unmeasuredScenes = [
    ...new Set([
      ...list.filter((s) => !measuredScenes.includes(s))
        .map((s) => s.sceneNumber)
        .filter((n) => Number.isInteger(n) && n > 0 && n <= NIGHT_MAX_SCENE_NUMBER),
      ...missingExpected,
    ]),
  ];
  if (measuredScenes.length === 0) {
    const corrupt = corruptIssues.length > 0;
    return {
      measured: false,
      brightShare: null,
      glareScenes: [],
      unmeasuredScenes,
      luminanceJumps: [],
      verdict: corrupt ? 'fail' : 'unmeasured',
      issues: corrupt
        ? corruptIssues
        : [
            'night luminance unmeasured: no frame/card luminance samples (declared bright flags are not a measurement)',
          ],
      disclosure: corrupt
        ? `night check FAILED closed dry: corrupt/incomplete luminance samples (${corruptIssues.join('; ')}); brightShare unmeasured, no night pass may be quoted`
        : 'night check UNMEASURED dry: no luminance samples supplied; author-declared bright share must not be read as measured night comfort',
    };
  }
  const effectiveMean = (s: SceneLuminanceSample): number =>
    Math.max(
      validLum(s.meanLuminance) ? s.meanLuminance : 0,
      validLum(s.cardSurfaceLuminance) ? s.cardSurfaceLuminance : 0
    );
  const glareScenes = measuredScenes
    .filter(
      (s) =>
        effectiveMean(s) > NIGHT_GLARE_MEAN_LUMINANCE ||
        (validLum(s.p95Luminance) && s.p95Luminance > NIGHT_GLARE_P95_LUMINANCE)
    )
    .map((s) => s.sceneNumber);
  const totalDuration = measuredScenes.reduce((sum, s) => sum + s.durationSec, 0);
  const glareDuration = measuredScenes
    .filter((s) => glareScenes.includes(s.sceneNumber))
    .reduce((sum, s) => sum + s.durationSec, 0);
  const brightShare =
    totalDuration > 0 ? Math.round((glareDuration / totalDuration) * 1000) / 1000 : null;

  const ordered = [...measuredScenes].sort((a, b) => a.sceneNumber - b.sceneNumber);
  const luminanceJumps: NightLuminanceAudit['luminanceJumps'] = [];
  for (let i = 1; i < ordered.length; i++) {
    if (ordered[i].sceneNumber !== ordered[i - 1].sceneNumber + 1) continue;
    const delta = Math.round((effectiveMean(ordered[i]) - effectiveMean(ordered[i - 1])) * 1000) / 1000;
    if (Math.abs(delta) > NIGHT_LUMINANCE_JUMP) {
      luminanceJumps.push({
        fromScene: ordered[i - 1].sceneNumber,
        toScene: ordered[i].sceneNumber,
        delta,
      });
    }
  }

  const issues: string[] = [...corruptIssues];
  if (glareScenes.length) {
    issues.push(
      `glare-bright scene(s) ${glareScenes.join(', ')} (mean luminance > ${NIGHT_GLARE_MEAN_LUMINANCE} or p95 > ${NIGHT_GLARE_P95_LUMINANCE}) — harsh at night brightness`
    );
  }
  for (const jump of luminanceJumps) {
    issues.push(
      `luminance jump ${jump.delta > 0 ? '+' : ''}${jump.delta} at cut scene ${jump.fromScene}->${jump.toScene} — glare step in a dark room`
    );
  }
  const partialUnmeasured = unmeasuredScenes.filter((n) => !corruptScenes.has(n) && !missingExpected.includes(n));
  if (partialUnmeasured.length) {
    issues.push(
      `scene(s) ${partialUnmeasured.join(', ')} have no luminance sample — night read is partial, unmeasured scenes are not assumed dark`
    );
  }
  return {
    measured: true,
    brightShare,
    glareScenes,
    unmeasuredScenes,
    luminanceJumps,
    // Partial/corrupt measurement cannot pass: unknown scenes fail closed.
    // A null brightShare can never pass.
    verdict: issues.length || brightShare === null ? 'fail' : 'pass',
    issues,
    disclosure:
      `night luminance measured on ${measuredScenes.length}/${list.length} scene(s): ` +
      `duration-weighted glare share ${brightShare === null ? 'unmeasured' : brightShare}, ` +
      `glare scenes ${glareScenes.join(', ') || 'none'}, jumps ${luminanceJumps.length}` +
      (corruptIssues.length ? `; corrupt/incomplete samples: ${corruptIssues.join('; ')}` : '') +
      '. Dry frame-sample arithmetic; display brightness/ambient light unmeasured.',
  };
}

/**
 * Batch 74: a throwing getter/proxy in samples or expectedSceneNumbers
 * fails closed as a failed, unmeasured read — never a throw, never a
 * pass, and no raw value is echoed.
 */
export function auditNightLuminance(
  samples: readonly SceneLuminanceSample[],
  expectedSceneNumbers?: readonly number[]
): NightLuminanceAudit {
  try {
    return auditNightLuminanceInner(samples, expectedSceneNumbers);
  } catch {
    return {
      measured: false,
      brightShare: null,
      glareScenes: [],
      unmeasuredScenes: [],
      luminanceJumps: [],
      verdict: 'fail',
      issues: [
        'night luminance samples are corrupt (throwing getter/proxy) — night read unmeasured, never a pass (values withheld)',
      ],
      disclosure:
        'night check FAILED closed dry: corrupt luminance samples (throwing getter/proxy); brightShare unmeasured, no night pass may be quoted',
    };
  }
}

/** Relative luminance (WCAG) of an sRGB hex colour, for card surfaces. */
export function relativeLuminanceOfHex(hex: string): number | null {
  if (typeof hex !== 'string') return null;
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const channel = (i: number) => {
    const c = parseInt(m[1].slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return Math.round((0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4)) * 1000) / 1000;
}

/**
 * Sanitize-on-load for persisted samples (batch 31B sampler writes
 * them; store.ts calls this). A non-array/oversized/empty record
 * reads absent (unmeasured, disclosed), never backfilled and never
 * a pass. Batch 48A: a non-object entry also reads absent whole
 * (never dropped, which shifted scene identity).
 *
 * Batch 74 (batch73 hunt #6) flips the batch-31 "corrupt values
 * survive to the strict audit" pin: field values are now bounded at
 * sanitize — sceneNumber a positive integer within bound,
 * durationSec finite/positive/within NIGHT_MAX_DURATION_SEC (a 1e9
 * duration rejects the record), luminance null or within 0..1 (99
 * rejects), source one of the three known provenances (a guarantee
 * source rejects). Any violation, or a throwing getter, reads the
 * whole record absent = unmeasured, disclosed by callers; values are
 * never repaired, clamped or partially kept, so no corrupt sample
 * can be quoted as measured.
 */
export function sanitizeNightLuminanceSamples(
  raw: unknown,
): SceneLuminanceSample[] | undefined {
  try {
    if (!Array.isArray(raw) || raw.length === 0 || raw.length > NIGHT_MAX_SAMPLES) {
      return undefined;
    }
    const SOURCES = ['frame_sample', 'card_colour', 'declared_only'];
    const out: SceneLuminanceSample[] = [];
    for (const entry of raw) {
      if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) {
        return undefined;
      }
      const x = entry as Record<string, unknown>;
      // Snapshot each field once; a throwing getter rejects whole.
      const sceneNumber = x.sceneNumber;
      const durationSec = x.durationSec;
      const meanLuminance = x.meanLuminance ?? null;
      const p95Luminance = x.p95Luminance ?? null;
      const cardSurfaceLuminance = x.cardSurfaceLuminance ?? null;
      const source = x.source;
      if (!Number.isInteger(sceneNumber) || (sceneNumber as number) <= 0
        || (sceneNumber as number) > NIGHT_MAX_SCENE_NUMBER
        || typeof durationSec !== 'number' || !Number.isFinite(durationSec)
        || durationSec <= 0 || durationSec > NIGHT_MAX_DURATION_SEC
        || !SOURCES.includes(source as string)
        || [meanLuminance, p95Luminance, cardSurfaceLuminance]
          .some((v) => v !== null && !validLum(v as number))) {
        return undefined;
      }
      out.push({
        sceneNumber: sceneNumber as number,
        durationSec,
        meanLuminance: meanLuminance as number | null,
        p95Luminance: p95Luminance as number | null,
        cardSurfaceLuminance: cardSurfaceLuminance as number | null,
        source: source as SceneLuminanceSample['source'],
      });
    }
    return out;
  } catch {
    return undefined;
  }
}
