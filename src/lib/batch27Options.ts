/**
 * Batch 27 piece D — problem hunt + new options (dry, local, zero quota).
 *
 * Hunted outside parallel-owned modules (costCalculator, licenceRules,
 * assBuilder, contrast, approvalIntegrity, audioHookEvidence,
 * batch25Calendar/CalendarTrialPanel/store). Probed defects (evidence in
 * docs/batch27-new-options.md):
 *  - uploadReel/uploadChecksum: validateUploadMedia ok:true for
 *    "a.mp4.exe" and "x.html" with a video MIME (extension OR mime is
 *    enough, mismatch never checked); planUploadChunks(NaN/Infinity)
 *    yields totalChunks NaN, missingUploadChunks(NaN) reads [] (nothing
 *    missing); emptyChecksumManifest(NaN, n) -> manifestComplete true,
 *    chunkSize 0 throws RangeError.
 *  - providerOutputRepair/hookScore: normalizeCritiqueOutput usable:true
 *    with scores 99 and -5 on a 0-10 scale (coerceCritiqueScore has no
 *    range check, so one corrupt provider reply inflates any average);
 *    computeHookScore scores 5.8-6.9 with NaN/Infinity/-5s scene 1;
 *    truncateHookCaptionOverlay(text, NaN) returns "" (silent hook loss),
 *    maxWords -2 returns one word.
 *  - compositionScore/colourCast/typeScale/layoutSafeZones/captionRules:
 *    negative-size subject box scores 0.718 "spiral"; NaN mean colour
 *    reads too_cyan strength 0.938 and complementaryCorrection then
 *    prescribes a 0.35-opacity overlay for an unmeasured frame;
 *    castConsistencyAudit with a NaN scene returns no issues;
 *    deriveTypeScale(NaN/Infinity) returns NaN sizes with warnings [];
 *    auditLayoutOverlaps with NaN/negative rects returns [] (no overlap);
 *    captionBandContrastRatio(alpha 2) = 21 (perfect), alpha -1 = 1.11.
 *  - proofStats: saves/shares 5000 on reach 100 -> "strong resonance",
 *    500% saves-per-reach in the summary; avgWatchTimeSec -5 and
 *    skipRatePct 250 pass through; negative baseline followers give
 *    currentFollowersEstimate -3. Agency-facing proof numbers must be
 *    plausibility-checked before they are shown to a client.
 *  - screenplayParser: "x.exe" binary and control-char garbage parse as
 *    a 1-scene Fountain script titled "Untitled"; empty input returns
 *    0 scenes with no error/warning field at all. Import mode would
 *    spend generation quota on garbage.
 *
 * Design rule (batches 25/26): invalid/NaN/unparseable input BLOCKS or
 * reads unmeasured, never passes; nothing silently clamps, truncates or
 * substitutes (clamping a 99 to 10 invents a score). Fixes live in this
 * NEW file only; existing modules are not edited.
 *
 * BUILT: 1 strict upload intake + checksum-manifest audit, 2 critique
 * score integrity + scoring-duration audit + strict hook truncation,
 * 3 visual-measurement integrity audit, 4 post-outcome plausibility
 * audit, 5 script-import audit.
 * Honesty: thresholds are disclosed planning defaults, not measured
 * outcomes or platform rules. Licence status is surfaced, never
 * cleared. Nothing publishes/exports; every output ends at the human
 * approval gate. Quota: all five are pure/local — zero provider calls;
 * options 1 and 5 exist specifically to avoid spending quota on
 * corrupt inputs.
 */
import { captionBandContrastRatio } from './captionRules';
import { estimateCast, type CastEstimate, type RgbMean } from './colourCast';
import { scoreComposition, type CompositionScore, type SubjectBox } from './compositionScore';
import { auditLayoutOverlaps, type LayoutOverlap, type LayoutRect } from './layoutSafeZones';
import { CRITIQUE_SCORE_KEYS, type CritiqueScoreKey } from './providerOutputRepair';
import { parseScreenplayFile, type ParsedScreenplay } from './screenplayParser';
import { deriveTypeScale, type TypeScaleResult } from './typeScale';
import { isValidSha256Hex, type ChunkChecksumManifest } from './uploadChecksum';
import {
  planUploadChunks, UPLOAD_IMAGE_EXTS, UPLOAD_REEL_MAX_BYTES, UPLOAD_VIDEO_EXTS,
} from './uploadReel';

export const BATCH27_VERSION = 'batch27-2026-12-14';
export const APPROVAL_GATE_NOTE =
  'Human approval required before publish/export. Nothing here auto-posts.';
export const QUOTA_NOTE =
  'Pure local audit: zero provider calls, zero quota.';

export type Verdict = 'pass' | 'warn' | 'block';

const finite = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v);
const verdictOf = (blocks: string[], warns: string[]): Verdict =>
  blocks.length ? 'block' : warns.length ? 'warn' : 'pass';

/* ------------------------------------------------------------------ */
/* 1. Strict upload intake + checksum-manifest audit                   */
/* ------------------------------------------------------------------ */

const DANGEROUS_FINAL_EXTS = new Set([
  '.exe', '.dll', '.bat', '.cmd', '.sh', '.ps1', '.msi', '.dmg', '.pkg',
  '.html', '.htm', '.js', '.jar', '.scr', '.com', '.vbs', '.wsf',
]);
const VIDEO_MIME_FAMILY = /^video\//;
const IMAGE_MIME_FAMILY = /^image\//;

export interface UploadIntakeAudit {
  verdict: Verdict;
  /** True only when nothing blocks; warn still requires the sniff step. */
  intakeReady: boolean;
  kind: 'video' | 'image' | null;
  chunkPlan: { chunkSize: number; totalChunks: number } | null;
  blocks: string[];
  warns: string[];
  /** Next verification step a human/server must run; never assumed done. */
  requiredVerification: string | null;
  quotaNote: string;
  approvalNote: string;
}

/**
 * Legacy validateUploadMedia accepts extension OR mime, so a renamed
 * executable / HTML file with a spoofed video MIME passes, and a NaN
 * size is reported as "looks empty (0 MB)". This audit requires the
 * extension and MIME families to agree (or the MIME to be explicitly
 * unverified), rejects dangerous/double extensions, and only plans
 * chunks for a finite positive size. It does NOT sniff content — that
 * stays a required server-side step before any transcription/vision
 * quota is spent on the file.
 */
export function auditUploadIntake(input: {
  filename: string;
  mimeType: string;
  sizeBytes: number;
}): UploadIntakeAudit {
  const blocks: string[] = [];
  const warns: string[] = [];
  const name = (input.filename ?? '').trim().toLowerCase();
  const mime = (input.mimeType ?? '').trim().toLowerCase();
  if (!name) blocks.push('filename is empty — cannot verify media type');
  const finalExt = name.includes('.') ? name.slice(name.lastIndexOf('.')) : '';
  const stem = finalExt ? name.slice(0, -finalExt.length) : name;
  const innerExt = stem.includes('.') ? stem.slice(stem.lastIndexOf('.')) : '';
  const extKind: 'video' | 'image' | null = UPLOAD_VIDEO_EXTS.includes(finalExt)
    ? 'video'
    : UPLOAD_IMAGE_EXTS.includes(finalExt)
      ? 'image'
      : null;
  if (DANGEROUS_FINAL_EXTS.has(finalExt)) {
    blocks.push(`final extension "${finalExt}" is executable/markup, not media — renamed-file risk`);
  } else if (name && !extKind) {
    blocks.push(`extension "${finalExt || '(none)'}" is not an accepted video/image extension`);
  }
  if (innerExt && (UPLOAD_VIDEO_EXTS.includes(innerExt) || UPLOAD_IMAGE_EXTS.includes(innerExt))) {
    blocks.push(`double extension "${innerExt}${finalExt}" — media extension is not final`);
  }
  const mimeKind: 'video' | 'image' | null = VIDEO_MIME_FAMILY.test(mime)
    ? 'video'
    : IMAGE_MIME_FAMILY.test(mime)
      ? 'image'
      : null;
  let requiredVerification: string | null =
    'Sniff actual file content server-side (ffprobe/magic bytes) before spending transcription or vision quota; extension+MIME agreement is not proof of content.';
  if (extKind && mimeKind && extKind !== mimeKind) {
    blocks.push(`extension says ${extKind} but MIME "${mime}" says ${mimeKind} — mismatch, do not trust either`);
  } else if (extKind && !mimeKind) {
    warns.push(
      mime
        ? `MIME "${mime}" does not confirm the ${extKind} extension — content is unverified`
        : 'no MIME type supplied — content is unverified',
    );
  } else if (extKind && mimeKind) {
    requiredVerification =
      'Extension and MIME agree; still sniff content server-side before quota spend (both are caller-supplied).';
  }
  let chunkPlan: UploadIntakeAudit['chunkPlan'] = null;
  if (!finite(input.sizeBytes) || input.sizeBytes <= 0) {
    blocks.push(`sizeBytes ${String(input.sizeBytes)} is not a finite positive size — corrupt or empty upload`);
  } else if (input.sizeBytes > UPLOAD_REEL_MAX_BYTES) {
    blocks.push(`size ${input.sizeBytes} bytes exceeds the ${UPLOAD_REEL_MAX_BYTES}-byte upload cap`);
  } else {
    if (!Number.isInteger(input.sizeBytes)) {
      warns.push('sizeBytes is not an integer — byte counts should be whole; verify the source');
    }
    chunkPlan = planUploadChunks(Math.ceil(input.sizeBytes));
    if (!Number.isInteger(chunkPlan.totalChunks) || chunkPlan.totalChunks < 1) {
      blocks.push('chunk plan is corrupt (non-integer chunk count)');
      chunkPlan = null;
    }
  }
  const verdict = verdictOf(blocks, warns);
  return {
    verdict,
    intakeReady: verdict !== 'block',
    kind: extKind,
    chunkPlan,
    blocks,
    warns,
    requiredVerification,
    quotaNote: QUOTA_NOTE,
    approvalNote: APPROVAL_GATE_NOTE,
  };
}

export interface ChecksumManifestAudit {
  verdict: Verdict;
  /** All chunks present with valid digests AND a valid whole-file digest. */
  complete: boolean;
  chunksComplete: boolean;
  missingChunks: number[];
  blocks: string[];
  warns: string[];
}

/**
 * Legacy manifestComplete is true for a NaN-size manifest (zero chunks,
 * nothing missing) and ignores the whole-file digest entirely. Here a
 * corrupt shape blocks, missing chunks are listed, malformed digests
 * block, and "complete" requires the whole-file digest too.
 */
export function auditChecksumManifest(
  manifest: ChunkChecksumManifest,
): ChecksumManifestAudit {
  const blocks: string[] = [];
  const warns: string[] = [];
  const missing: number[] = [];
  if (!manifest || !Number.isInteger(manifest.totalChunks) || manifest.totalChunks < 1) {
    blocks.push(`totalChunks ${String(manifest?.totalChunks)} is not a positive integer — manifest is corrupt, not complete`);
  }
  if (!finite(manifest?.chunkSize) || manifest.chunkSize <= 0) {
    blocks.push(`chunkSize ${String(manifest?.chunkSize)} is not finite and positive`);
  }
  const hashes = Array.isArray(manifest?.chunkSha256) ? manifest.chunkSha256 : [];
  if (blocks.length === 0 && hashes.length !== manifest.totalChunks) {
    blocks.push(`manifest lists ${hashes.length} chunk digests for ${manifest.totalChunks} chunks`);
  }
  if (blocks.length === 0) {
    hashes.forEach((h, i) => {
      if (h === null || h === undefined || h === '') missing.push(i);
      else if (!isValidSha256Hex(h)) blocks.push(`chunk ${i} digest is malformed (not SHA-256 hex)`);
    });
  }
  const wholeOk = typeof manifest?.wholeFileSha256 === 'string'
    && isValidSha256Hex(manifest.wholeFileSha256);
  if (manifest?.wholeFileSha256 && !wholeOk) {
    blocks.push('whole-file digest is malformed (not SHA-256 hex)');
  } else if (!wholeOk) {
    warns.push('no whole-file digest recorded — chunk digests alone cannot prove the assembled file');
  }
  if (missing.length) warns.push(`${missing.length} chunk(s) still missing: ${missing.join(', ')}`);
  const chunksComplete = blocks.length === 0 && missing.length === 0;
  return {
    verdict: verdictOf(blocks, warns),
    complete: chunksComplete && wholeOk,
    chunksComplete,
    missingChunks: missing,
    blocks,
    warns,
  };
}

/* ------------------------------------------------------------------ */
/* 2. Critique score integrity + scoring durations + hook truncation   */
/* ------------------------------------------------------------------ */

/** Disclosed planning default: overall vs component-mean gap that warns. */
export const OVERALL_DIVERGENCE_WARN = 2.0;

export interface CritiqueScoreAudit {
  verdict: Verdict;
  /** True only when every component is a real in-range 0-10 score. */
  usable: boolean;
  scores: Partial<Record<CritiqueScoreKey, number>>;
  /** Mean of components; null unless usable — never averaged over gaps. */
  componentMean: number | null;
  blocks: string[];
  warns: string[];
  quotaNote: string;
}

function strictScore(v: unknown): { value: number | null; problem?: string } {
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) return { value: null, problem: 'is not finite' };
    if (v < 0 || v > 10) return { value: null, problem: `is ${v}, outside the 0-10 scale (not clamped — clamping would invent a score)` };
    return { value: v };
  }
  if (typeof v === 'string') {
    const m = v.trim().match(/^(\d+(?:\.\d+)?)\s*(?:\/\s*10)?$/);
    if (m) {
      const n = Number(m[1]);
      if (n < 0 || n > 10) return { value: null, problem: `is "${v}", outside the 0-10 scale` };
      return { value: n };
    }
    if (/%/.test(v)) return { value: null, problem: `is "${v}" — a percent is ambiguous on a 0-10 scale, not converted` };
    return { value: null, problem: `is "${v}", not a readable score` };
  }
  return { value: null, problem: 'is missing' };
}

/**
 * One corrupt provider reply (99, -5) currently flows into averages and
 * approval maths as usable. This audit blocks out-of-range/ambiguous
 * scores instead of clamping or converting them.
 */
export function auditCritiqueScores(
  raw: Record<string, unknown> | null | undefined,
  opts: { overallScore?: unknown } = {},
): CritiqueScoreAudit {
  const blocks: string[] = [];
  const warns: string[] = [];
  const scores: Partial<Record<CritiqueScoreKey, number>> = {};
  for (const key of CRITIQUE_SCORE_KEYS) {
    const { value, problem } = strictScore(raw?.[key]);
    if (value === null) blocks.push(`${key} ${problem ?? 'is missing'}`);
    else scores[key] = value;
  }
  const usable = blocks.length === 0;
  const componentMean = usable
    ? CRITIQUE_SCORE_KEYS.reduce((a, k) => a + (scores[k] ?? 0), 0) / CRITIQUE_SCORE_KEYS.length
    : null;
  if (opts.overallScore !== undefined) {
    const overall = strictScore(opts.overallScore);
    if (overall.value === null) {
      blocks.push(`overallScore ${overall.problem ?? 'is missing'}`);
    } else if (componentMean !== null
      && Math.abs(overall.value - componentMean) > OVERALL_DIVERGENCE_WARN) {
      warns.push(
        `overallScore ${overall.value} diverges from component mean ${componentMean.toFixed(2)} by more than ${OVERALL_DIVERGENCE_WARN} (disclosed planning default) — verify before approval`,
      );
    }
  }
  return {
    verdict: verdictOf(blocks, warns),
    usable: usable && blocks.length === 0,
    scores,
    componentMean,
    blocks,
    warns,
    quotaNote: QUOTA_NOTE,
  };
}

/** Durations must be real before hook/retention scores are computed. */
export function auditSceneDurationsForScoring(
  scenes: Array<{ id?: string; durationSec: number }>,
): { verdict: Verdict; totalSec: number | null; blocks: string[] } {
  const blocks: string[] = [];
  if (!Array.isArray(scenes) || scenes.length === 0) {
    blocks.push('no scenes supplied — hook/retention scores would be unmeasured, not zero');
  } else {
    scenes.forEach((s, i) => {
      if (!finite(s?.durationSec) || s.durationSec <= 0) {
        blocks.push(`scene ${s?.id ?? i + 1} durationSec ${String(s?.durationSec)} is not finite and positive — scoring it would invent pacing`);
      }
    });
  }
  return {
    verdict: blocks.length ? 'block' : 'pass',
    totalSec: blocks.length ? null : scenes.reduce((a, s) => a + s.durationSec, 0),
    blocks,
  };
}

/**
 * Legacy truncateHookCaptionOverlay(text, NaN) silently returns "" and
 * maxWords -2 returns one word. This version blocks a corrupt limit
 * and flags truncation instead of hiding it.
 */
export function strictTruncateHookCaption(
  hookText: string,
  maxWords: number,
): { verdict: Verdict; text: string | null; truncated: boolean; blocks: string[] } {
  if (!Number.isInteger(maxWords) || maxWords < 1) {
    return {
      verdict: 'block', text: null, truncated: false,
      blocks: [`maxWords ${String(maxWords)} is not a positive integer — refusing to guess a hook length`],
    };
  }
  const words = (hookText ?? '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return { verdict: 'block', text: null, truncated: false, blocks: ['hook text is empty'] };
  }
  return {
    verdict: 'pass',
    text: words.slice(0, maxWords).join(' '),
    truncated: words.length > maxWords,
    blocks: [],
  };
}

/* ------------------------------------------------------------------ */
/* 3. Visual-measurement integrity audit                               */
/* ------------------------------------------------------------------ */

export interface VisualMeasurementAudit {
  verdict: Verdict;
  composition: CompositionScore | null;
  cast: CastEstimate | null;
  /** Correction may only be suggested from a measured cast. */
  correctionAllowed: boolean;
  typeScale: TypeScaleResult | null;
  overlaps: LayoutOverlap[] | null;
  captionBandContrast: number | null;
  blocks: string[];
  warns: string[];
  quotaNote: string;
}

/**
 * Each supplied measurement is validated before its scorer runs.
 * Corrupt input yields a null score + block finding (unmeasured),
 * never a clamped score, a prescribed colour correction, or a clean
 * overlap report. Sections not supplied stay null without findings.
 */
export function auditVisualMeasurements(input: {
  subjectBox?: SubjectBox;
  canvasAspect?: number;
  meanColour?: RgbMean;
  typeBasePx?: number;
  layoutRects?: LayoutRect[];
  captionBand?: { alpha: number; backgroundSrgb?: number };
}): VisualMeasurementAudit {
  const blocks: string[] = [];
  const warns: string[] = [];
  let composition: CompositionScore | null = null;
  let cast: CastEstimate | null = null;
  let typeScale: TypeScaleResult | null = null;
  let overlaps: LayoutOverlap[] | null = null;
  let captionBandContrast: number | null = null;

  if (input.subjectBox !== undefined) {
    const b = input.subjectBox;
    const aspect = input.canvasAspect ?? 9 / 16;
    if (![b.x, b.y, b.w, b.h].every(finite) || b.w <= 0 || b.h <= 0 || b.w > 1 || b.h > 1) {
      blocks.push(`subject box ${JSON.stringify(b)} is corrupt (non-finite or non-positive size) — composition unmeasured`);
    } else if (!finite(aspect) || aspect <= 0) {
      blocks.push(`canvasAspect ${String(aspect)} is not finite and positive — composition unmeasured`);
    } else {
      if (b.x < 0 || b.y < 0 || b.x + b.w > 1 || b.y + b.h > 1) {
        warns.push('subject box extends outside the frame — clipping is real, score is for the visible placement only');
      }
      composition = scoreComposition({ subjectBox: b, canvasAspect: aspect });
    }
  }
  if (input.meanColour !== undefined) {
    const c = input.meanColour;
    // Batch 46: scale is declared (c.scale), not guessed; an
    // ambiguous undeclared mean reads unmeasured at the source.
    const channels = [c.r, c.g, c.b];
    const max = c.scale === '0-1' ? 1 : 255;
    if (!channels.every(finite) || channels.some((v) => v < 0 || v > max)) {
      blocks.push(`mean colour ${JSON.stringify(c)} is corrupt — cast unmeasured, no correction may be prescribed`);
    } else {
      cast = estimateCast(c);
      if (!cast.measured) {
        blocks.push('mean colour scale is ambiguous/undeclared — cast unmeasured, declare scale "0-1" or "0-255", no correction may be prescribed');
        cast = null;
      }
    }
  }
  if (input.typeBasePx !== undefined) {
    if (!finite(input.typeBasePx) || input.typeBasePx <= 0) {
      blocks.push(`type base ${String(input.typeBasePx)}px is not finite and positive — type scale unmeasured`);
    } else {
      typeScale = deriveTypeScale({ basePx: input.typeBasePx });
      warns.push(...typeScale.warnings);
    }
  }
  if (input.layoutRects !== undefined) {
    const bad = input.layoutRects.filter(
      (r) => ![r.x, r.y, r.w, r.h].every(finite) || r.w <= 0 || r.h <= 0,
    );
    if (bad.length) {
      blocks.push(
        `layout rect(s) ${bad.map((r) => `"${r.label}"`).join(', ')} have corrupt geometry — overlap audit unmeasured, not clean`,
      );
    } else {
      overlaps = auditLayoutOverlaps(input.layoutRects);
      if (overlaps.length) warns.push(`${overlaps.length} layout overlap(s) detected`);
    }
  }
  if (input.captionBand !== undefined) {
    const { alpha, backgroundSrgb = 0.95 } = input.captionBand;
    if (!finite(alpha) || alpha < 0 || alpha > 1
      || !finite(backgroundSrgb) || backgroundSrgb < 0 || backgroundSrgb > 1) {
      blocks.push(
        `caption band alpha ${String(alpha)} / background ${String(backgroundSrgb)} outside 0..1 — contrast unmeasured, not perfect`,
      );
    } else {
      captionBandContrast = captionBandContrastRatio(alpha, backgroundSrgb);
    }
  }
  return {
    verdict: verdictOf(blocks, warns),
    composition,
    cast,
    correctionAllowed: cast !== null && cast.measured,
    typeScale,
    overlaps,
    captionBandContrast,
    blocks,
    warns,
    quotaNote: QUOTA_NOTE,
  };
}

/* ------------------------------------------------------------------ */
/* 4. Post-outcome plausibility audit (agency proof honesty)           */
/* ------------------------------------------------------------------ */

export interface PostOutcomeLike {
  views: number | null;
  reach: number | null;
  saves: number | null;
  shares: number | null;
  likes: number | null;
  comments?: number | null;
  followerDelta?: number | null;
  avgWatchTimeSec?: number | null;
  skipRatePct?: number | null;
}

export interface PostOutcomeAudit {
  verdict: Verdict;
  /** Rates only from plausible inputs; null = unmeasured, never 500%. */
  savesPerReachPct: number | null;
  sharesPerReachPct: number | null;
  blocks: string[];
  warns: string[];
  quotaNote: string;
  approvalNote: string;
}

/**
 * Buyer/agency proof numbers are usually hand-copied from Insights.
 * Negative/NaN counts, a skip rate above 100%, or negative watch time
 * are transcription corruption and block. Saves/shares above reach
 * warn as "verify the copy" — that is a plausibility flag, not a
 * platform rule (repeat views exist), so it never blocks alone and
 * the rate is withheld until a human confirms the numbers.
 */
export function auditPostOutcomePlausibility(
  post: PostOutcomeLike,
  opts: { baselineFollowers?: number } = {},
): PostOutcomeAudit {
  const blocks: string[] = [];
  const warns: string[] = [];
  const counts: Array<[string, number | null | undefined]> = [
    ['views', post.views], ['reach', post.reach], ['saves', post.saves],
    ['shares', post.shares], ['likes', post.likes], ['comments', post.comments],
  ];
  for (const [name, v] of counts) {
    if (v === null || v === undefined) continue; // missing stays missing
    if (!finite(v) || v < 0) blocks.push(`${name} ${String(v)} is not a finite non-negative count`);
    else if (!Number.isInteger(v)) warns.push(`${name} ${v} is not a whole count — verify the copy`);
  }
  if (post.followerDelta !== null && post.followerDelta !== undefined
    && !finite(post.followerDelta)) {
    blocks.push(`followerDelta ${String(post.followerDelta)} is not finite`);
  }
  if (post.avgWatchTimeSec !== null && post.avgWatchTimeSec !== undefined
    && (!finite(post.avgWatchTimeSec) || post.avgWatchTimeSec < 0)) {
    blocks.push(`avgWatchTimeSec ${String(post.avgWatchTimeSec)} is not finite and non-negative`);
  }
  if (post.skipRatePct !== null && post.skipRatePct !== undefined
    && (!finite(post.skipRatePct) || post.skipRatePct < 0 || post.skipRatePct > 100)) {
    blocks.push(`skipRatePct ${String(post.skipRatePct)} is outside 0-100% by definition`);
  }
  if (opts.baselineFollowers !== undefined
    && (!finite(opts.baselineFollowers) || opts.baselineFollowers < 0)) {
    blocks.push(`baselineFollowers ${String(opts.baselineFollowers)} is not finite and non-negative — follower estimate would be fiction`);
  }
  const reach = finite(post.reach) && post.reach > 0 ? post.reach
    : finite(post.views) && post.views > 0 ? post.views
      : null;
  const rate = (name: string, v: number | null): number | null => {
    if (reach === null || !finite(v) || v < 0) return null;
    if (v > reach) {
      warns.push(
        `${name} (${v}) exceed reach/views (${reach}) — verify the hand-copied numbers before showing a rate to a client`,
      );
      return null;
    }
    return Math.round((v / reach) * 1000) / 10;
  };
  const savesPerReachPct = blocks.length ? null : rate('saves', post.saves);
  const sharesPerReachPct = blocks.length ? null : rate('shares', post.shares);
  if (reach === null && (post.saves !== null || post.shares !== null)) {
    warns.push('no positive reach/views recorded — per-reach rates are unmeasured, not zero');
  }
  return {
    verdict: verdictOf(blocks, warns),
    savesPerReachPct,
    sharesPerReachPct,
    blocks,
    warns,
    quotaNote: QUOTA_NOTE,
    approvalNote: APPROVAL_GATE_NOTE,
  };
}

/* ------------------------------------------------------------------ */
/* 5. Script-import audit                                              */
/* ------------------------------------------------------------------ */

/** Disclosed planning defaults for import sanity, not format specs. */
export const SCRIPT_IMPORT_LIMITS = {
  maxChars: 2_000_000,
  /** Share of control/replacement chars above which input reads binary. */
  maxControlCharRatio: 0.02,
} as const;

const SCRIPT_EXTS = new Set(['.fountain', '.fdx', '.txt', '.md']);

export interface ScriptImportAudit {
  verdict: Verdict;
  /** Parsed script only when nothing blocks; null = do not generate. */
  script: ParsedScreenplay | null;
  blocks: string[];
  warns: string[];
  quotaNote: string;
  approvalNote: string;
}

/**
 * Legacy parseScreenplayFile turns an .exe/binary blob into a 1-scene
 * "Untitled Fountain Script" and empty input into 0 scenes with no
 * error surface — generation quota then runs on garbage. This audit
 * checks extension, emptiness, size and binary-ness before parsing,
 * and requires at least one scene with real text after.
 */
export function auditScriptImport(input: {
  filename: string;
  rawContent: string;
}): ScriptImportAudit {
  const blocks: string[] = [];
  const warns: string[] = [];
  const name = (input.filename ?? '').trim().toLowerCase();
  const ext = name.includes('.') ? name.slice(name.lastIndexOf('.')) : '';
  const raw = input.rawContent ?? '';
  if (!SCRIPT_EXTS.has(ext)) {
    blocks.push(`extension "${ext || '(none)'}" is not a script format (.fountain/.fdx/.txt/.md) — refusing to parse it as a script`);
  }
  if (raw.trim().length === 0) blocks.push('script content is empty');
  if (raw.length > SCRIPT_IMPORT_LIMITS.maxChars) {
    blocks.push(`script is ${raw.length} chars, above the ${SCRIPT_IMPORT_LIMITS.maxChars}-char import limit (disclosed planning default)`);
  }
  if (raw.length > 0) {
    let control = 0;
    for (const ch of raw) {
      const code = ch.codePointAt(0) ?? 0;
      if ((code < 32 && ch !== '\n' && ch !== '\r' && ch !== '\t') || code === 0xfffd) control++;
    }
    if (control / raw.length > SCRIPT_IMPORT_LIMITS.maxControlCharRatio) {
      blocks.push('content reads as binary (control/replacement characters) — not a text script');
    }
  }
  let script: ParsedScreenplay | null = null;
  if (blocks.length === 0) {
    script = parseScreenplayFile(input.filename, raw);
    if (script.sceneCount < 1) {
      blocks.push('parser found no scenes — nothing to generate from');
      script = null;
    } else {
      if (script.dialogueCount === 0) {
        warns.push('no dialogue lines found — voiceover would be invented from action text; confirm that is intended');
      }
      if (/^Untitled/.test(script.title)) {
        warns.push('script has no title metadata — confirm this is the intended file');
      }
    }
  }
  return {
    verdict: verdictOf(blocks, warns),
    script,
    blocks,
    warns,
    quotaNote: 'Pure local audit: zero provider calls. Blocking here avoids spending generation quota on a corrupt import.',
    approvalNote: APPROVAL_GATE_NOTE,
  };
}
