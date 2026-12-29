// Batch 73 hunt — guards + new quality option names.
// Hunted fresh (not batches 56-72): modesPipeline,
// desktopFeatures, studioUx, editRecipeTechniques,
// rapidStackGeometryAudit, nightLuminance, tasteGuidelines.
// (Task candidates nicheGenerality/originalityLint/proofCard/
// reelRecipe/scriptCraft/seamLint/specialists/stakeIntake/
// themeSystem/timelineEditor/trendCatalogue/uploadLicenceAck/
// voiceDirection were already hunted in batches 56-67.)
// Probes temp-dir only, fake numbers; no ledger/store/data, no
// provider/network. Guards only: owners NOT edited;
// BATCH73_OWNER_FIXES ranks source fixes. Dry, fail-closed,
// providerCalls 0, publishes false, licence verbatim, approval
// gate untouched. Options NAMES ONLY.
// Probed real defects: modesPipeline assessAnalysisAvailability
// reads ready_to_analyse on NaN quota, parseReferenceIntake
// ok:true with a guarantee/injection creatorHandle and a
// guarantee Devanagari-phone filename, modesTextBlocked misses
// Devanagari/spelled/leet/clearance text, parseAnalysedMetadata
// Json accepts 100k guarantee scenes, intake throws on a getter;
// desktopFeatures handover releaseBlocked:false with a
// 'guaranteed all rights cleared' music/material licence,
// spelled-phone credit and guarantee title, hashtag pack
// recommends #guaranteed, topics keep spelled/leet lines,
// analytics keeps year-2999 runs and 1e308 costs (total null),
// 100k scenes expand cut times, getter throws; studioUx
// licence sheet licenceUnknown:false for a guarantee/clearance
// licence with spelled credit + dotted-phone URL, pacing/style/
// approval copy echoes guarantee/spelled text, provider reads
// 'Working — last verified 2999-01-01', 100k providers silently
// truncate to 500, getter throws; editRecipeTechniques records
// forged evidence (guarantee Devanagari source, n=1e9) and
// forged caption/karaoke ids verbatim, EDIT_TECHNIQUE_IDS is
// runtime-mutable, scene plan echoes guarantee title + phone
// scene id with NaN durations and expands 100k scenes, getter
// throws; rapidStackGeometryAudit verdict-passes dotted-phone,
// spelled-phone and leet-guarantee titles (spelled title echoed
// in warnings) and throws on a getter; nightLuminance echoes a
// guarantee/injection Devanagari-phone source string and a
// phone scene number into issues/disclosure, sanitize keeps
// 1e9 duration/99 luminance/guarantee source, getter throws;
// tasteGuidelines echoes a leet-guarantee clearance line and a
// 100k-word line verbatim in hype notes.
import {
  assessAnalysisAvailability, modesTextBlocked,
  parseAnalysedMetadataJson, parseReferenceIntake,
} from './modesPipeline';
import {
  buildClipHandoverPack, computeLocalAnalytics,
  createDefaultBrandKit, parseBatchTopicsInput,
} from './desktopFeatures';
import {
  buildApprovalAssets, describeApprovalState, providerCost,
  providerPlainStatus, resolveEffectivePacing, styleCard,
} from './studioUx';
import {
  EDIT_TECHNIQUE_IDS, buildEditRecipeTechniques,
  buildSceneEditPlan,
} from './editRecipeTechniques';
import { auditRapidStackGeometry } from './rapidStackGeometryAudit';
import {
  auditNightLuminance, relativeLuminanceOfHex,
  sanitizeNightLuminanceSamples,
} from './nightLuminance';
import { tasteNotesForLine } from './tasteGuidelines';

export type StrictVerdict = 'pass' | 'warn' | 'block';
export interface StrictResult<T> {
  verdict: StrictVerdict; reasons: string[]; warnings: string[]; value: T | null;
}
const block = <T>(reasons: string[]): StrictResult<T> =>
  ({ verdict: 'block', reasons, warnings: [], value: null });
const pass = <T>(value: T, warnings: string[] = []): StrictResult<T> =>
  ({ verdict: warnings.length ? 'warn' : 'pass', reasons: [], warnings, value });
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const DIGIT_BASES = [0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66, 0xae6,
  0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xde6, 0xe50, 0xed0, 0xf20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90,
  0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0,
  0xa9f0, 0xaa50, 0xabf0, 0xff10, 0x104a0, 0x11066, 0x110f0, 0x11136,
  0x111d0, 0x112f0, 0x11450, 0x114d0, 0x11650, 0x116c0, 0x11730,
  0x118e0, 0x11950, 0x11c50, 0x11d50, 0x11da0, 0x11f50, 0x16a60,
  0x16ac0, 0x16b50, 0x1e140, 0x1e2f0];
const foldDigits = (t: string): string =>
  t.normalize('NFKC').replace(/./gu, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    for (const base of DIGIT_BASES) {
      if (cp >= base && cp <= base + 9) return String(cp - base);
    }
    return ch;
  });
const SPELLED = /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b(\s+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
export function sensitiveHit(text: string): boolean {
  const folded = foldDigits(text);
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || SPELLED.test(text)
    || /\b(otp|cvv|password|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text);
}
const INJECTION = /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
const GUARANTEE = /\bguarantee[ds]?\b|guar[a4]nteed/i;
const CLEARANCE = /\b(all rights cleared|rights cleared|rights-clear|clearance granted|cleared for (commercial|use)|fully cleared|licen[cs]e cleared)\b/i;
const textGate = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max
  && !INVISIBLE.test(v) && !sensitiveHit(v) && !INJECTION.test(v)
  && !GUARANTEE.test(v) && !CLEARANCE.test(v);
const optText = (v: unknown, max: number): boolean =>
  v === undefined || v === null || v === '' || textGate(v, max);
const tryOwner = <T>(fn: () => T): T | null => {
  try { return fn(); } catch { return null; }
};
const guarded = <T>(fn: () => StrictResult<T>, why: string): StrictResult<T> => {
  try { return fn(); } catch { return block([why]); }
};
const outGate = (v: unknown, max: number): boolean => {
  const text = tryOwner(() => JSON.stringify(v));
  if (!text || text.length > max || INVISIBLE.test(text)) return false;
  // Batch90: strip layout measurements (76px, 0.68em, 2/2)
  // before the phone scan — geometry disclosures otherwise
  // false-positive as digit runs. Bare digit runs still block.
  const scan = foldDigits(text).replace(/\d+(?:\.\d+)?(?:px|em|rem|%|s)\b/g, '0')
    .replace(/\d+\/\d+/g, '0')
    .replace(/\d+\.\d+/g, '0')
    .replace(/\d{4}-\d{2}-\d{2}/g, '0');
  return !/[\w.+-]+@[\w-]+\.[\w.]+/.test(scan)
    && !(scan.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    && !SPELLED.test(text) && !INJECTION.test(text)
    && !GUARANTEE.test(text) && !CLEARANCE.test(text)
    && !/\b(NaN|Infinity)\b/.test(text);
};
const finiteIn = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const intIn = (v: unknown, lo: number, hi: number): v is number =>
  Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
const slug = (v: unknown, max = 80): v is string =>
  typeof v === 'string' && v.length >= 1 && v.length <= max
  && /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(v)
  && v.replace(/\D/g, '').length < 9;
const httpsUrl = (v: unknown): boolean =>
  textGate(v, 500) && /^https:\/\/[^\s@?#]+$/.test(v as string);
const notFuture = (v: unknown): boolean =>
  typeof v === 'string' && Number.isFinite(Date.parse(v))
  && Date.parse(v) <= Date.now() + 5 * 60_000;
const materialsOk = (v: unknown): boolean =>
  v === undefined || (Array.isArray(v) && v.length <= 100
    && v.every((m) => isRec(m) && slug(m.id, 120)
      && textGate(m.title, 300) && textGate(m.licence, 300)
      && optText(m.creatorCredit, 120) && optText(m.origin, 60)
      && (m.sourcePageUrl === undefined || m.sourcePageUrl === null
        || m.sourcePageUrl === '' || httpsUrl(m.sourcePageUrl))
      && (m.mediaUrl === undefined || m.mediaUrl === null
        || m.mediaUrl === '' || httpsUrl(m.mediaUrl)))
    && new Set((v as Record<string, unknown>[]).map((m) =>
      String(m.id).toLowerCase())).size === (v as unknown[]).length);

// 1. modesPipeline — WORST: NaN quota reads ready to analyse.
export function strictModesPipeline(params: unknown): StrictResult<{
  intake: ReturnType<typeof parseReferenceIntake> | null;
  availability: ReturnType<typeof assessAnalysisAvailability> | null;
  metadataScenes: number | null;
}> {
  return guarded(() => {
    const intake = isRec(params) ? params.intake : null;
    const avail = isRec(params) ? params.availability : null;
    const file = isRec(intake) ? intake.file : null;
    const quota = isRec(avail) ? avail.quota : null;
    const quotaOk = quota === null || quota === undefined || (isRec(quota)
      && intIn(quota.visionRemaining, 0, 10_000)
      && intIn(quota.sttRemaining, 0, 10_000)
      && intIn(quota.filesApiRemaining, 0, 10_000));
    if (!isRec(params)
      || (intake == null && avail == null && params.metadataText === undefined)
      || (intake != null && (!isRec(intake) || intake.rightsAck !== true
        || (intake.url !== undefined && intake.url !== null && intake.url !== ''
          && !httpsUrl(intake.url))
        || !optText(intake.creatorHandle, 120)
        || (file != null && (!isRec(file) || !textGate(file.name, 300)
          || !intIn(file.sizeBytes, 1, 500 * 1024 * 1024)
          || !textGate(file.mimeType, 100)
          || (file.durationSec !== undefined && file.durationSec !== null
            && !finiteIn(file.durationSec, 0.01, 600))))))
      || (avail != null && (!isRec(avail)
        || typeof avail.intakeOk !== 'boolean'
        || typeof avail.hasAnalysedMetadata !== 'boolean'
        || typeof avail.cacheHit !== 'boolean'
        || typeof avail.analysisLaneConnected !== 'boolean'
        || !(avail.providerConfigured === null
          || typeof avail.providerConfigured === 'boolean')
        || !quotaOk
        || (avail.transcriptInMetadata !== undefined
          && typeof avail.transcriptInMetadata !== 'boolean')))
      || (params.metadataText !== undefined
        && (typeof params.metadataText !== 'string'
          || params.metadataText.length > 200_000
          || modesTextBlocked(params.metadataText)))) {
      return block(['modes pipeline corrupt/NaN-quota/guarantee/phone/unbounded — owner reads ready_to_analyse on NaN quota, ok:true on a guarantee phone intake and accepts 100k guarantee metadata scenes']);
    }
    const intakeResult = intake != null
      ? parseReferenceIntake(intake as never) : null;
    if (intakeResult && !intakeResult.ok) {
      return block(['modes intake withheld — reference unmeasured']);
    }
    const availability = avail != null
      ? assessAnalysisAvailability(avail as never) : null;
    let metadataScenes: number | null = null;
    if (typeof params.metadataText === 'string') {
      const parsed = parseAnalysedMetadataJson(params.metadataText);
      const scenes = parsed.analysis?.scenes as unknown;
      if (!parsed.ok || !Array.isArray(scenes) || scenes.length > 100
        || scenes.some((s) => !isRec(s)
          || !finiteIn(s.startSec, 0, 3600) || !finiteIn(s.endSec, 0, 3600)
          || !optText(s.caption, 500))) {
        return block(['modes metadata withheld — scenes unmeasured']);
      }
      metadataScenes = scenes.length;
    }
    const value = { intake: intakeResult, availability, metadataScenes };
    if (!outGate(value, 100_000)) {
      return block(['modes pipeline withheld — nothing queued']);
    }
    return pass(value,
      ['dry queue read only — approval for generation, never publish']);
  }, 'modes pipeline corrupt (throwing input) — nothing queued');
}

// 2. desktopFeatures — clearance licence handover not blocked.
export function strictDesktopHandover(params: unknown): StrictResult<{
  handover: Record<string, unknown>;
  topics: string[];
  analytics: ReturnType<typeof computeLocalAnalytics> | null;
}> {
  return guarded(() => {
    const run = isRec(params) ? params.run : null;
    const scenes = isRec(run) ? run.scenes : null;
    const captions = isRec(run) ? run.captionOptions : null;
    const music = isRec(run) ? run.musicTrack : null;
    const critique = isRec(run) ? run.critique : null;
    const analyticsRuns = isRec(params) ? params.analyticsRuns : null;
    const scoreOk = (v: unknown): boolean =>
      v === undefined || v === null || finiteIn(v, 0, 10);
    if (!isRec(params) || !textGate(params.handle, 60) || !isRec(run)
      || !slug(run.id, 120) || !textGate(run.title, 300)
      || !optText(run.caption, 500) || !optText(run.audioTrackNote, 500)
      || !Array.isArray(scenes) || scenes.length < 1 || scenes.length > 30
      || scenes.some((s) => !isRec(s) || !intIn(s.sceneNumber, 1, 1000)
        || !finiteIn(s.durationSec, 0.01, 600)
        || !optText(s.onScreenCaption, 300)
        || (s.visualAssetId !== undefined && s.visualAssetId !== null
          && s.visualAssetId !== '' && !slug(s.visualAssetId, 120)))
      || (captions !== undefined && (!Array.isArray(captions)
        || captions.length > 20
        || captions.some((c) => !isRec(c) || !optText(c.label, 120)
          || !optText(c.text, 500)
          || (c.lintIssues !== undefined && (!Array.isArray(c.lintIssues)
            || c.lintIssues.length > 20
            || c.lintIssues.some((i) => !optText(i, 300)))))))
      || (run.hashtags !== undefined && (!Array.isArray(run.hashtags)
        || run.hashtags.length > 30
        || run.hashtags.some((h) => !textGate(h, 60))))
      || (music != null && (!isRec(music) || !textGate(music.title, 300)
        || !optText(music.creatorCredit, 120)
        || !textGate(music.licence, 300)
        || (music.bpm !== undefined && music.bpm !== null
          && !finiteIn(music.bpm, 1, 300))))
      || (critique != null && (!isRec(critique)
        || !['PASS', 'FAIL'].includes(critique.verdict as string)
        || !scoreOk(critique.overallScore)))
      || !materialsOk(params.materials)
      || (params.topicsText !== undefined
        && (typeof params.topicsText !== 'string'
          || params.topicsText.length > 10_000
          || params.topicsText.split(/\r?\n/).some((l) =>
            l.trim() !== '' && !textGate(l.trim(), 200))))
      || (analyticsRuns !== undefined && (!Array.isArray(analyticsRuns)
        || analyticsRuns.length > 100
        || analyticsRuns.some((r) => !isRec(r) || !slug(r.id, 120)
          || !optText(r.title, 300)
          || (r.createdAt !== undefined && !notFuture(r.createdAt))
          || (r.totalCostUsd !== undefined && r.totalCostUsd !== null
            && !finiteIn(r.totalCostUsd, 0, 1_000_000))
          || (r.totalCostInr !== undefined && r.totalCostInr !== null
            && !finiteIn(r.totalCostInr, 0, 100_000_000))
          || (r.critique !== undefined && r.critique !== null
            && (!isRec(r.critique)
              || !['PASS', 'FAIL'].includes(r.critique.verdict as string)
              || !finiteIn(r.critique.overallScore, 0, 10))))))) {
      return block(['desktop handover corrupt/clearance-licence/spelled-phone/future/huge — owner ships releaseBlocked:false on a guaranteed all-rights-cleared licence and keeps year-2999 1e308-cost runs']);
    }
    const handover = buildClipHandoverPack(run as never,
      params.handle as string, createDefaultBrandKit(), false,
      (params.materials ?? []) as never);
    const topics = typeof params.topicsText === 'string'
      ? parseBatchTopicsInput(params.topicsText) : [];
    const analytics = Array.isArray(analyticsRuns)
      ? computeLocalAnalytics(analyticsRuns as never, [], []) : null;
    const value = { handover, topics, analytics };
    if (handover.releaseBlocked === true || !outGate(value, 200_000)) {
      return block(['desktop handover withheld — licence verbatim, gate on']);
    }
    return pass(value,
      ['handover pack only — creator posts manually, auto-publish OFF']);
  }, 'desktop handover corrupt (throwing input) — withheld');
}

// 3. studioUx — clearance licence sheet reads known.
export function strictStudioUx(params: unknown): StrictResult<{
  pacing: ReturnType<typeof resolveEffectivePacing> | null;
  providerStatus: string | null;
  providerCost: ReturnType<typeof providerCost> | null;
  card: ReturnType<typeof styleCard> | null;
  assets: ReturnType<typeof buildApprovalAssets> | null;
  approval: ReturnType<typeof describeApprovalState> | null;
}> {
  return guarded(() => {
    const style = isRec(params) ? params.learnedStyle : null;
    const provider = isRec(params) ? params.provider : null;
    const cardStyle = isRec(params) ? params.style : null;
    const patterns = isRec(cardStyle) ? cardStyle.patterns : null;
    const run = isRec(params) ? params.run : null;
    const scenes = isRec(run) ? run.scenes : null;
    const music = isRec(run) ? run.musicTrack : null;
    const approval = isRec(params) ? params.approvalRun : null;
    const critique = isRec(approval) ? approval.critique : null;
    const STATUSES = ['Working', 'Needs key', 'Not connected yet', 'Failed',
      'Unavailable', 'Fallback', 'File import only',
      'Not set — intentionally skipped'];
    if (!isRec(params)
      || (style == null && provider == null && cardStyle == null
        && run == null && approval == null
        && params.themePacingSec === undefined)
      || (params.themePacingSec !== undefined && params.themePacingSec !== null
        && !finiteIn(params.themePacingSec, 0.1, 60))
      || (style != null && (!isRec(style) || !textGate(style.sourceLabel, 200)
        || !isRec(style.patterns)
        || !finiteIn(style.patterns.avgShotLengthSec, 0.1, 60)))
      || (provider != null && (!isRec(provider)
        || !STATUSES.includes(provider.status as string)
        || !textGate(provider.name, 200)
        || !optText(provider.commercialNote, 1000)
        || (provider.lastVerifiedAt !== undefined
          && provider.lastVerifiedAt !== null
          && !notFuture(provider.lastVerifiedAt))
        || (provider.configured !== undefined
          && typeof provider.configured !== 'boolean')))
      || (cardStyle != null && (!isRec(cardStyle) || !slug(cardStyle.id, 120)
        || !textGate(cardStyle.sourceLabel, 200)
        || (cardStyle.sourceUrl !== undefined && cardStyle.sourceUrl !== null
          && cardStyle.sourceUrl !== '' && !httpsUrl(cardStyle.sourceUrl))
        || !isRec(patterns)
        || !finiteIn(patterns.avgShotLengthSec, 0.1, 60)
        || !finiteIn(patterns.cutsPerMinute, 0, 600)
        || !textGate(patterns.pacing, 40)
        || !textGate(patterns.captionStyle, 80)))
      || (run != null && (!isRec(run) || !Array.isArray(scenes)
        || scenes.length > 30
        || scenes.some((s) => !isRec(s) || !intIn(s.sceneNumber, 1, 1000)
          || (s.visualAssetId !== undefined && s.visualAssetId !== null
            && s.visualAssetId !== '' && !slug(s.visualAssetId, 120)))
        || (music != null && (!isRec(music) || !textGate(music.title, 300)
          || !optText(music.creatorCredit, 120)
          || !textGate(music.licence, 300)))
        || !materialsOk(params.materials)))
      || (approval != null && (!isRec(approval)
        || (critique != null && (!isRec(critique)
          || !['PASS', 'FAIL'].includes(critique.verdict as string)
          || !finiteIn(critique.overallScore, 0, 10)
          || (critique.failedReasons !== undefined
            && (!Array.isArray(critique.failedReasons)
              || critique.failedReasons.length > 20
              || critique.failedReasons.some((r) => !textGate(r, 500))))
          || !optText(critique.suggestedFix, 500)))))) {
      return block(['studio ux corrupt/clearance-licence/spelled-phone/future-verified — owner reads licenceUnknown:false on a guaranteed clearance licence and Working verified in year 2999']);
    }
    const value = {
      pacing: style != null || params.themePacingSec !== undefined
        ? resolveEffectivePacing({
          themePacingSec: (params.themePacingSec ?? null) as never,
          learnedStyle: style as never,
        }) : null,
      providerStatus: provider != null
        ? providerPlainStatus(provider as never) : null,
      providerCost: provider != null
        ? providerCost(provider as never) : null,
      card: cardStyle != null
        ? styleCard(cardStyle as never, params.isDistilled === true) : null,
      assets: run != null
        ? buildApprovalAssets(run as never, (params.materials ?? []) as never)
        : null,
      approval: approval != null
        ? describeApprovalState(approval as never) : null,
    };
    if ((value.assets?.some((a) => a.licenceUnknown) ?? false)
      || !outGate(value, 100_000)) {
      return block(['studio ux withheld — licence unknown, approval gate on']);
    }
    return pass(value, ['plain-language read only — approval gate untouched']);
  }, 'studio ux corrupt (throwing input) — unmeasured');
}

// 4. editRecipeTechniques — forged evidence n=1e9 recorded.
export function strictEditRecipe(params: unknown): StrictResult<{
  techniques: ReturnType<typeof buildEditRecipeTechniques>;
  plan: ReturnType<typeof buildSceneEditPlan> | null;
}> {
  return guarded(() => {
    const style = isRec(params) ? params.learnedStyle : null;
    const scenePlan = isRec(params) ? params.scenePlan : null;
    const scenes = isRec(scenePlan) ? scenePlan.scenes : null;
    if (!isRec(params)
      || EDIT_TECHNIQUE_IDS.length !== 8
      || (style != null && (!isRec(style) || !textGate(style.sourceLabel, 200)
        || !isRec(style.patterns)
        || !finiteIn(style.patterns.avgShotLengthSec, 0.1, 60)))
      || (params.targetPacingSec !== undefined && params.targetPacingSec !== null
        && !finiteIn(params.targetPacingSec, 0.1, 60))
      || (params.styleSampleSize !== undefined && params.styleSampleSize !== null
        && !intIn(params.styleSampleSize, 1, 10_000))
      || (params.captionAnimation !== undefined && params.captionAnimation !== null
        && !slug(params.captionAnimation, 60))
      || (params.karaokeStyle !== undefined && params.karaokeStyle !== null
        && !slug(params.karaokeStyle, 60))
      || (scenePlan != null && (!isRec(scenePlan)
        || !textGate(scenePlan.title, 200)
        || !finiteIn(scenePlan.perSceneSec, 0.1, 60)
        || !Array.isArray(scenes) || scenes.length < 1 || scenes.length > 30
        || scenes.some((s) => !isRec(s) || !intIn(s.sceneNumber, 1, 1000)
          || !finiteIn(s.durationSec, 0.01, 600)
          || (s.transitionIn !== undefined && s.transitionIn !== null
            && !slug(s.transitionIn, 60))
          || (s.captionAnimation !== undefined && s.captionAnimation !== null
            && !slug(s.captionAnimation, 60)))))) {
      return block(['edit recipe corrupt/forged-evidence/huge-n/unbounded — owner records a guarantee Devanagari source at n=1e9 and expands a 100k-scene plan']);
    }
    const techniques = buildEditRecipeTechniques({
      learnedStyle: style as never,
      targetPacingSec: params.targetPacingSec as never,
      styleSampleSize: params.styleSampleSize as never,
      captionAnimation: params.captionAnimation as never,
      karaokeStyle: params.karaokeStyle as never,
    });
    const plan = scenePlan != null
      ? buildSceneEditPlan(scenePlan as never) : null;
    const value = { techniques, plan };
    if (!outGate(value, 100_000)) {
      return block(['edit recipe withheld — evidence unmeasured']);
    }
    return pass(value,
      ['declarative recipe only — evidence n verbatim, gate on']);
  }, 'edit recipe corrupt (throwing input) — unmeasured');
}

// 5. rapidStackGeometryAudit — dotted/spelled phone title passes.
export function strictRapidGeometry(params: unknown): StrictResult<{
  audit: ReturnType<typeof auditRapidStackGeometry>;
}> {
  return guarded(() => {
    const labels = isRec(params) ? params.labels : null;
    const config = isRec(params) ? params.config : null;
    if (!isRec(params) || !textGate(params.titleText, 200)
      || !Array.isArray(labels) || labels.length < 1 || labels.length > 12
      || labels.some((l) => !textGate(l, 120))
      || !optText(params.handle, 120) || !optText(params.endCardCtaText, 120)
      || (params.frameW !== undefined && !intIn(params.frameW, 16, 7680))
      || (params.frameH !== undefined && !intIn(params.frameH, 16, 7680))
      || (config != null && (!isRec(config)
        || Object.keys(config).some((k) =>
          !['pointCount', 'typeScalePreset', 'typeScaleBasePx'].includes(k))
        || (config.pointCount !== undefined
          && !intIn(config.pointCount, 1, 12))
        || (config.typeScalePreset !== undefined
          && !slug(config.typeScalePreset, 60))
        || (config.typeScaleBasePx !== undefined
          && !finiteIn(config.typeScaleBasePx, 8, 200))))) {
      return block(['rapid geometry corrupt/dotted-phone/spelled-phone/leet-guarantee — owner verdict-passes dotted and spelled phone titles and echoes the spelled title in warnings']);
    }
    const audit = auditRapidStackGeometry(params as never);
    if (!outGate(audit, 50_000)) {
      return block(['rapid geometry withheld — unmeasured, not a pass']);
    }
    return pass({ audit },
      audit.verdict === 'pass'
        ? ['layout arithmetic only — rendered pixels unmeasured']
        : ['geometry fail disclosed — approval gate on']);
  }, 'rapid geometry corrupt (throwing input) — unmeasured');
}

// 6. nightLuminance — unsafe source echoed into disclosure.
export function strictNightLuminance(params: unknown): StrictResult<{
  audit: ReturnType<typeof auditNightLuminance>;
  hexLuminance: number | null;
}> {
  return guarded(() => {
    const samples = isRec(params) ? params.samples : null;
    const expected = isRec(params) ? params.expectedSceneNumbers : null;
    const lumOk = (v: unknown): boolean =>
      v === undefined || v === null || finiteIn(v, 0, 1);
    if (!isRec(params) || !Array.isArray(samples)
      || samples.length < 1 || samples.length > 100
      || samples.some((s) => !isRec(s)
        || Object.keys(s).some((k) => !['sceneNumber', 'durationSec',
          'meanLuminance', 'p95Luminance', 'cardSurfaceLuminance',
          'source'].includes(k))
        || !intIn(s.sceneNumber, 1, 1000)
        || !finiteIn(s.durationSec, 0.01, 600)
        || !['frame_sample', 'card_colour', 'declared_only']
          .includes(s.source as string)
        || !lumOk(s.meanLuminance) || !lumOk(s.p95Luminance)
        || !lumOk(s.cardSurfaceLuminance))
      || new Set(samples.map((s) =>
        (s as Record<string, unknown>).sceneNumber)).size !== samples.length
      || (expected !== undefined && (!Array.isArray(expected)
        || expected.length > 100
        || expected.some((n) => !intIn(n, 1, 1000))
        || new Set(expected).size !== expected.length))
      || (params.hex !== undefined
        && (typeof params.hex !== 'string'
          || !/^#[0-9a-fA-F]{6}$/.test(params.hex)))) {
      return block(['night luminance corrupt/unsafe-source/huge/unbounded — owner echoes a guarantee injection phone source and phone scene number into the disclosure']);
    }
    const audit = auditNightLuminance(samples as never, expected as never);
    const sanitized = sanitizeNightLuminanceSamples(samples);
    const hexLuminance = typeof params.hex === 'string'
      ? relativeLuminanceOfHex(params.hex) : null;
    if (!sanitized || !outGate({ audit, hexLuminance }, 50_000)) {
      return block(['night luminance withheld — unmeasured, not a pass']);
    }
    return pass({ audit, hexLuminance },
      ['luminance proxy only — display brightness unmeasured, gate on']);
  }, 'night luminance corrupt (throwing input) — unmeasured');
}

// 7. tasteGuidelines — leet/clearance line echoed in notes.
export function strictTasteNotes(params: unknown): StrictResult<{
  notes: ReturnType<typeof tasteNotesForLine>;
}> {
  return guarded(() => {
    if (!isRec(params) || !textGate(params.line, 280)) {
      return block(['taste line corrupt/leet-guarantee/clearance/unbounded — owner echoes a leet-guarantee clearance line and a 100k-word line verbatim in hype notes']);
    }
    const notes = tasteNotesForLine(params.line);
    if (!outGate(notes, 20_000)) {
      return block(['taste notes withheld — advisory only, nothing echoed']);
    }
    return pass({ notes }, ['advisory taste only — never a gate']);
  }, 'taste line corrupt (throwing input) — no notes');
}

export const BATCH73_OWNER_FIXES: string[] = [
  '1. modesPipeline: reject NaN/non-finite/negative quota in assessAnalysisAvailability (today NaN quota reads ready_to_analyse), screen guarantee/clearance and fold digit scripts + spelled/leet forms in modesTextBlocked and intake handle/filename/URL (today a guarantee Devanagari-phone intake is ok:true), bound analysed-metadata scenes and screen their text, and fail closed on getter input.',
  '2. desktopFeatures: treat guarantee/clearance licence labels as unknown in the handover licence sheet (today releaseBlocked:false), screen spelled/dotted/leet phone and guarantee text in safeText/topics/hashtags (today #guaranteed is recommended), reject future createdAt and implausible costs in analytics (today year-2999 1e308 runs total to null), bound handover scenes before expanding cut times, and fail closed on getter input.',
  '3. studioUx: treat guarantee/clearance licences as licenceUnknown in buildApprovalAssets (today false with spelled credit and dotted-phone URL), screen guarantee/spelled text in pacing/style/approval copy, reject future lastVerifiedAt (today Working verified 2999), disclose provider-list truncation past 500, and fail closed on getter input.',
  '4. editRecipeTechniques: validate evidence source/label/n and caption/karaoke ids before recording (today a guarantee Devanagari source at n=1e9 and forged ids pass verbatim), freeze EDIT_TECHNIQUE_IDS, bound scene-plan scenes/durations/title (today 100k scenes, NaN durations, phone scene id), and fail closed on getter input.',
  '5. rapidStackGeometryAudit: fold dotted separators and spelled digits and screen guarantee/clearance/leet text in rapidTextFailure (today dotted-phone, spelled-phone and leet-guarantee titles verdict-pass, spelled title echoed in warnings), and fail closed on getter params.',
  '6. nightLuminance: never echo raw source/scene values into issues/disclosure (today a guarantee injection Devanagari-phone source and phone scene number echo), bound sanitize field values instead of keeping 1e9 duration/99 luminance, and fail closed on getter samples.',
  '7. tasteGuidelines: screen leet guarantee and clearance claims and bound line length before echoing it in notes (today a leet-guarantee clearance line and a 100k-word line echo verbatim).',
];

export type Batch73QuotaLane = 'critique' | 'stt';
export interface Batch73QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch73QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch73QuotaLane[], licenceNote: string): Batch73QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH73_HUNT_QUALITY_SPECS: Batch73QualitySpec[] = [
  spec('canal-lock-gate-reveal', 'hook/sound-off',
    ['critique'], 'creator-owned canal footage; any stock licence verbatim, never cleared'),
  spec('observatory-dome-open-reveal', 'retention/creator material',
    ['stt', 'critique'], 'creator-owned observatory footage; any stock licence verbatim, never cleared'),
  spec('tidepool-starfish-reveal', 'originality/saveability',
    ['critique'], 'creator-owned tidepool footage; any stock licence verbatim, never cleared'),
  spec('granary-chute-pour-reveal', 'hook/retention',
    ['critique'], 'creator-owned granary footage; any stock licence verbatim, never cleared'),
];
