// Batch 34 child D — problem hunt + new options (local only, dry).
// Batch 35: every probed defect is fixed at its owner module
// (stakeIntake, clipFinder, captionLint, reelTemplate,
// postingPackage, timelineExport, audioProcessing), so these
// guards are thin wrappers: input-shape / strict-policy checks
// plus translation of the SOURCE verdict into StrictResult. The
// duplicated Unicode/placeholder/licence/duration logic that
// lived here was removed — no double logic to drift.
// Nothing approves/posts/spends; licence text is carried verbatim
// and never cleared by this file.
import { findClips, type ClipFinderResult } from './clipFinder';
import { applyTemplate, sanitizeTemplate, type ApplyResult } from './reelTemplate';
import { assessStakeIntake, type StakeIntakeAssessment } from './stakeIntake';
import { lintCaption } from './captionLint';
import { escapeAssText } from './assBuilder';
import {
  buildAfterEffectsImportScript, buildAfterEffectsSpec, buildPremiereXml,
  type AfterEffectsSpec, type TimelineExportInput, type TimelineExportMeta,
} from './timelineExport';
import { measureWavBase64Loudness, normalizeWavBase64 } from './audioProcessing';
import { buildPostingPackage, isTrendClaimTag, type PostingPackage } from './postingPackage';

export type StrictVerdict = 'pass' | 'warn' | 'block';
export interface StrictResult<T> { verdict: StrictVerdict; reasons: string[]; warnings: string[]; value: T | null }
const block = <T>(reasons: string[], warnings: string[] = []): StrictResult<T> => ({ verdict: 'block', reasons, warnings, value: null });
const pass = <T>(value: T, warnings: string[] = []): StrictResult<T> => ({ verdict: warnings.length ? 'warn' : 'pass', reasons: [], warnings, value });
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufe00-\ufe0f\ufeff\uffa0]/;

/** Ranked owner fixes from the batch34 hunt — fixed at source in batch 35. */
export const BATCH34_OWNER_FIXES = [
  '1 stakeIntake: FIXED batch35 — non-string answers/detail withheld not thrown, Unicode bracket placeholders withheld, Unicode tokens so Hindi topic copy is detected.',
  '2 clipFinder: FIXED batch35 — non-finite/overlapping segments + corrupt options/face boxes/source dims rejected with inputProblems and no candidate; abbreviation periods protected; Hindi hook markers + danda, unread scripts labelled unmeasured.',
  '3 captionLint: FIXED batch35 — invented/negated caption figures flag caption_voiceover_mismatch, Hindi reads via Hindi markers, unread scripts flag unmeasured_caption (not abstract_filler), non-string/NaN/ASS-metachar input flags invalid_caption_input.',
  '4 reelTemplate: FIXED batch35 — sanitize checks sceneIndex/total/share/maxWords/literal figures/cleared licenceNote; apply ready=false on unit mismatch, corrupt footage/BGM, restrictive-or-unknown licence claiming commercial.',
  '5 postingPackage: FIXED batch35 — covers regenerate hooks from the supplied stake (forged hook text ignored), corrupt frame times drop the variant, unattested myth/payoff figures withheld.',
  '6 timelineExport: FIXED batch35 — XML comment sanitised, caption position/animation validated (no prototype anchor), restrictive licences forced commercialAllowed=false verbatim, corrupt durations exclude the scene, licence preserved verbatim to 2000 chars; meta.inputProblems carries the verdict.',
  '7 audioProcessing: FIXED batch35 — normalized only when active-speech RMS lands within 1.5dB of target with no clipped input/output and peak under ceiling; durationSec at 2dp (0.04s no longer rounds to 0).',
] as const;

/* 1. STAKE INTAKE: source withholds placeholder/topic-copy/invalid
segments and reads binding on the sendable detail. Strict policy
here: invisible/bidi characters anywhere block, and any withheld
segment blocks the whole intake (not just the segment). */
export function strictStakeIntake(input: unknown): StrictResult<StakeIntakeAssessment> {
  if (!isRec(input)) return block(['stake intake input is not an object']);
  const reasons: string[] = [];
  for (const f of ['niche', 'topic', 'buyerDetail'] as const) {
    if (typeof input[f] === 'string' && INVISIBLE.test(input[f] as string)) {
      reasons.push(`${f} contains invisible/bidi characters`);
    }
  }
  if (isRec(input.answers)) {
    for (const [k, v] of Object.entries(input.answers)) {
      if (typeof v === 'string' && INVISIBLE.test(v)) reasons.push(`answer "${k}" contains invisible/bidi characters`);
    }
  }
  if (reasons.length) return block(reasons);
  const assessed = assessStakeIntake(input as never);
  if (assessed.withheldSegments.length) {
    return block([
      `withheld segments block strict intake: ${assessed.withheldSegments.join(', ')} — placeholder, topic-copied or invalid detail is never buyer stake`,
      ...assessed.validationErrors,
    ]);
  }
  if (!assessed.bindingReady || assessed.status !== 'ready_bound') {
    return block([
      `stake does not bind (${assessed.status}; missing: ${assessed.missingSlots.join(', ') || 'bindable shape'}) — generation would fall back to a generic hook. Next: ${assessed.nextPrompt || 'supply the missing buyer detail'}`,
      ...assessed.validationErrors,
    ]);
  }
  const warnings: string[] = [];
  if (assessed.ignoredAnswerKeys.length) warnings.push(`ignored other-niche answers: ${assessed.ignoredAnswerKeys.join(', ')}`);
  warnings.push(...assessed.validationErrors);
  return pass(assessed, warnings);
}

/* 2. CLIP FINDER: source rejects corrupt input with inputProblems
and no candidate, scores Hindi hooks, and labels unread scripts
unmeasured. Strict policy: any inputProblem or unmeasured hook
blocks approval of the ranking. */
export function strictClipFinder(input: unknown): StrictResult<ClipFinderResult> {
  if (!isRec(input)) return block(['clip finder input is not an object']);
  const result = findClips(input.segments as never, (isRec(input.options) ? input.options : input.options) as never);
  if (result.inputProblems.length) return block(result.inputProblems);
  const minSec = isRec(input.options) && fin(input.options.minSec) ? input.options.minSec : 30;
  const maxSec = isRec(input.options) && fin(input.options.maxSec) ? input.options.maxSec : 60;
  if (result.candidates.length === 0) {
    return block([`no complete-sentence window fits ${minSec}–${maxSec}s — no clip is invented from fragments`]);
  }
  for (const c of result.candidates) {
    if (c.hook.unmeasured) {
      return block([`candidate ${c.id} hook script is unmeasured by the marker lists — ranking is a floor, not a measurement; score it with a reader of its script`]);
    }
    if (![c.startSec, c.endSec, c.durationSec, c.totalScore, c.hook.score].every(fin)
      || c.totalScore < 0 || c.totalScore > 100) {
      return block([`candidate ${c.id} has corrupt score/window (${c.startSec}–${c.endSec}s, score ${c.totalScore})`]);
    }
    if (c.autoPublishEnabled !== false || !/licence unknown/i.test(c.licenceNote)) {
      return block([`candidate ${c.id} lost its approval/licence-unknown disclosure`]);
    }
  }
  return pass(result, ['ranking is a dry n=1 proxy, not a retention prediction; source rights unverified (licence unknown, carried verbatim)']);
}

/* 3. CAPTION TRUTH: source flags invented/negated figures,
unmeasured scripts and corrupt input. Any flag blocks. */
export function strictCaptionScene(input: unknown): StrictResult<{ caption: string; assEscaped: string }> {
  if (!isRec(input)) return block(['caption scene is not an object']);
  const flag = lintCaption(input as never);
  if (flag) {
    return block([`${flag.code}: ${flag.message} Directive: ${flag.repairDirective}${flag.repairCaption ? ` Repair candidate (from spoken line): "${flag.repairCaption}"` : ''}`]);
  }
  const caption = (input.onScreenCaption as string).trim();
  return pass({ caption, assEscaped: escapeAssText(caption) });
}

/* 4. TEMPLATE APPLY: sanitize rejects blind-spot templates at
source; apply blocks ready on unit mismatch / corrupt material /
licence contradictions. Strict policy: not-ready blocks. */
export function strictTemplateApply(templateRaw: unknown, inputRaw: unknown): StrictResult<ApplyResult> {
  const clean = sanitizeTemplate(templateRaw);
  if (!clean.ok) return block(clean.errors.map((e) => `template: ${e}`));
  if (!isRec(inputRaw)) return block(['apply input is not an object']);
  const result = applyTemplate(clean.template, inputRaw as never);
  if (!result.ok) return block(result.errors);
  if (!result.ready) {
    return block([
      ...result.placeholders,
      ...result.warnings,
      ...result.licenceNotes.filter((n) => /blocks ready|not cleared|contradiction|absent/i.test(n)),
      'applied plan is not ready — placeholders/licence gaps must be filled by the buyer, nothing invented',
    ]);
  }
  return pass(result, [
    ...result.warnings,
    ...result.licenceNotes.filter((n) => /carried verbatim/i.test(n)),
    'applied plan is a draft pending creator approval; autoPublish false',
  ]);
}

/* 5. POSTING PACKAGE: source regenerates cover hooks from the
stake, drops corrupt frame variants and withholds unattested
myth/payoff figures. Strict policy: withheld side text and
corrupt frame-time input block the whole package. */
export function strictPostingPackage(input: unknown, opts: { proposedHashtags?: unknown; frameTimesSec?: unknown; attestMythPayoffSupplied?: boolean } = {}): StrictResult<PostingPackage> {
  if (!isRec(input)) return block(['posting input is not an object']);
  const reasons: string[] = []; const warnings: string[] = [];
  for (const f of ['stakeText', 'mythText', 'payoffText', 'niche'] as const) {
    if (input[f] !== undefined && typeof input[f] !== 'string') reasons.push(`${f} must be a string`);
    else if (typeof input[f] === 'string' && INVISIBLE.test(input[f] as string)) {
      reasons.push(`${f} contains invisible/bidi characters`);
    }
  }
  if (!Array.isArray(input.nicheHashtags) || input.nicheHashtags.some((h) => typeof h !== 'string')) {
    reasons.push('nicheHashtags must be an array of strings');
  }
  if (opts.proposedHashtags !== undefined && (!Array.isArray(opts.proposedHashtags) || opts.proposedHashtags.some((h) => typeof h !== 'string'))) {
    reasons.push('proposedHashtags must be an array of strings');
  }
  let frameTimes: number[] | undefined;
  if (opts.frameTimesSec !== undefined) {
    if (!Array.isArray(opts.frameTimesSec) || opts.frameTimesSec.length === 0
      || opts.frameTimesSec.some((v) => !fin(v) || (v as number) < 0 || (v as number) > 600)) {
      reasons.push('frameTimesSec must be finite times in 0..600 — corrupt cover frame times block the package');
    } else frameTimes = opts.frameTimesSec as number[];
  }
  if (reasons.length) return block(reasons, warnings);
  const pkg = buildPostingPackage(input as never, {
    proposedHashtags: opts.proposedHashtags as string[] | undefined,
    frameTimesSec: frameTimes,
    attestMythPayoffSupplied: opts.attestMythPayoffSupplied === true,
  });
  const withheld = pkg.notes.filter((n) => /withheld:/.test(n));
  if (withheld.length) {
    return block(withheld.map((n) => `${n} — attest they are buyer-supplied or remove them`), warnings);
  }
  if (pkg.hookVariants.length === 0 || pkg.coverVariants.length === 0 || !pkg.captionDraft.trim()) {
    return block(['no usable stake — no hook/cover/caption was invented; supply the stake in the creator’s words'], warnings);
  }
  if (pkg.hashtags.some((h) => isTrendClaimTag(h))) return block(['a trend-claim hashtag survived the guard'], warnings);
  if (pkg.autoPublishEnabled !== false || pkg.status !== 'pending_creator_approval') {
    return block(['posting package lost its approval gate'], warnings);
  }
  if (pkg.rejectedHashtags.length) warnings.push(`rejected hashtags: ${pkg.rejectedHashtags.map((r) => r.tag).join(', ')}`);
  warnings.push('draft only — hook ranking is a dry n=1 proxy, not a performance prediction; nothing auto-posts');
  return pass(pkg, warnings);
}

/* 6. TIMELINE EXPORT QA: source sanitises the XML comment,
validates caption position/animation, forces restrictive
licences commercialAllowed=false verbatim, excludes corrupt
scenes and reports meta.inputProblems. Any problem blocks. */
export interface StrictTimelineValue { xml: string; meta: TimelineExportMeta; ae: AfterEffectsSpec; aeScript: string }
export function strictTimelineExport(input: unknown): StrictResult<StrictTimelineValue> {
  if (!isRec(input)) return block(['timeline export input is not an object']);
  let xml: string; let meta: TimelineExportMeta;
  try {
    ({ xml, meta } = buildPremiereXml(input as unknown as TimelineExportInput));
  } catch {
    // Batch 54 owner fix: empty/corrupt-only exports are rejected.
    return block(['timeline export rejected by owner: no usable scenes — empty sequence is not a deliverable']);
  }
  if (meta.inputProblems.length) return block(meta.inputProblems);
  let ae: AfterEffectsSpec; let aeScript: string;
  try {
    ae = buildAfterEffectsSpec(input as unknown as TimelineExportInput);
    aeScript = buildAfterEffectsImportScript(ae);
  } catch {
    return block(['timeline export rejected by owner: AE spec/script withheld']);
  }
  if (/NaN|Infinity/.test(xml)) return block(['exported XML contains corrupt values']);
  if (meta.approvalRequired !== true || meta.autoPublish !== false) return block(['export lost its approval gate']);
  const warnings: string[] = [];
  if (meta.placeholders.length) warnings.push(`placeholders travel with the export: ${meta.placeholders.join('; ')}`);
  for (const e of meta.licenceLedger) {
    warnings.push(`${e.kind} licence carried verbatim ("${e.licence}") — export does not clear rights`);
  }
  return pass({ xml, meta, ae, aeScript }, warnings);
}

/* 7. LOUDNESS FINISH: source normalized verdict is honest
(target landed, no clipped input/output, peak under ceiling).
Strict policy here: speech-finish target/ceiling bands and a
0.5..600s take. */
export interface StrictLoudnessValue {
  normalizedBase64: string; preRmsDb: number; rmsDb: number; peakDb: number;
  estimatedLufs: number; durationSec: number; targetRmsDb: number; peakCeilingDb: number;
}
export function strictLoudnessFinish(wavBase64: unknown, opts: { targetRmsDb?: unknown; peakCeilingDb?: unknown } = {}): StrictResult<StrictLoudnessValue> {
  const reasons: string[] = []; const warnings: string[] = [];
  if (typeof wavBase64 !== 'string' || wavBase64.length < 80 || !/^[A-Za-z0-9+/]+={0,2}$/.test(wavBase64.trim())) {
    return block(['wavBase64 must be a base64 WAV string']);
  }
  const targetRmsDb = opts.targetRmsDb === undefined ? -19 : opts.targetRmsDb;
  const peakCeilingDb = opts.peakCeilingDb === undefined ? -1.5 : opts.peakCeilingDb;
  if (!fin(targetRmsDb) || targetRmsDb < -23 || targetRmsDb > -14) reasons.push(`targetRmsDb ${String(targetRmsDb)} is outside [-23,-14] for speech finish`);
  if (!fin(peakCeilingDb) || peakCeilingDb < -3 || peakCeilingDb > -1) reasons.push(`peakCeilingDb ${String(peakCeilingDb)} is outside [-3,-1] — no true-peak headroom, no pass`);
  if (reasons.length) return block(reasons, warnings);
  const pre = measureWavBase64Loudness(wavBase64);
  if (!pre.hasAudio && pre.durationSec === 0) {
    return block(['WAV does not parse as PCM16 (or is silence) — loudness unmeasured, not silent-passed'], warnings);
  }
  if (pre.durationSec < 0.5 || pre.durationSec > 600) {
    return block([`take duration ${pre.durationSec}s is outside 0.5..600 — too short/long for a loudness finish`], warnings);
  }
  if (!pre.hasAudio) return block(['take is silence — nothing to normalize; re-record'], warnings);
  if (pre.clippedSamples > 0) {
    return block([`input already has ${pre.clippedSamples} clipped sample(s) — limiting cannot un-clip baked-in distortion; re-record lower`], warnings);
  }
  const { normalizedBase64, report } = normalizeWavBase64(wavBase64, {
    targetRmsDb: targetRmsDb as number, peakCeilingDb: peakCeilingDb as number,
  });
  if (!report.normalized) {
    return block([`normalizer did not land the take (post RMS ${report.rmsDb}dB vs ${targetRmsDb}dB target, peak ${report.peakDb}dB, clipped ${report.clippedSamples}) — gain clamp on a too-quiet/loud take; re-record closer to level`], warnings);
  }
  warnings.push('estimatedLufs is an RMS+3dB estimate, not a BS.1770 measurement');
  return pass({
    normalizedBase64, preRmsDb: report.preRmsDb, rmsDb: report.rmsDb, peakDb: report.peakDb,
    estimatedLufs: report.estimatedLufs, durationSec: report.durationSec,
    targetRmsDb: targetRmsDb as number, peakCeilingDb: peakCeilingDb as number,
  }, warnings);
}
