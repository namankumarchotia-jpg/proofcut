// Batch 124 hunt (part 3) — four modules not hunted in
// batches 100-123 hunt owner lists and not audioProcessing/
// timelineEditor/autoTheme/reworkPlanner (fixed in parallel):
// colourCast, uiV2, captionLint, compositionScore. None
// claimed never-hunted. Probes in-memory only, fake numbers/
// phones; no network/provider/real store/ledger/media, no
// binary exec. No clock surface exists in the four hunted
// modules, so forged 2999 numerics, unbounded inputs and
// throwing getters were probed where surfaces exist. Guards
// only: owners NOT edited; BATCH124_OWNER_FIXES ranks source
// fixes worst-first. Dry, fail-closed, providerCalls 0,
// publishes false, licence unknown/verbatim never cleared,
// approval none_advisory_only. Options NAMES ONLY. Benign
// bare secret/token noun prose ("secret ingredient", "queue
// token counter", "cleared the desk") and clean CC-BY 4.0
// verbatim pass guards, never cleared. Screened set =
// secret_hunter2 / s3cret / tokenabc123 / secret+token
// label+code / guaranteeing / cl34red / disregard+forget+
// override injection / spelled phone / digit-script phone
// (Bengali), plus unbounded, forged 2999, getters.
// Honestly probed and NOT hunted: assetRegistry/seamLint/
// screenplayParser/voiceDelivery/videoLearning/posting-
// Package/proofSlate/techniqueSummary/distilledStyles/
// effectPresets/editingEffects/contrast/typeScale/
// textCardTreatment/beatSyncCut/nightLuminance/cost-
// Calculator/contentSniff/uploadChecksum/duckingEnvelope/
// framePixelSampling/reelFinishOptions/rapidStackGeometry-
// Audit/sampledPanelScoring/panelFixtureSampler/multi-
// ReferenceBlend/logoProcess echoed 0 of 12 on probed
// screened paths and degraded clean on probed forged/
// getter paths; caption/scene text passthrough on proper
// fields is content carriage, not screened copy, not claimed.
// colourCast (WORST): castConsistencyAudit interpolates the
// raw divergenceThreshold into its unmeasured message, so a
// screened string threshold echoes 12 of 12 verbatim (and a
// screened/throwing toString object echoes/throws); throwing
// mean/opts/cast/label/audit getters throw echoing. Honest
// notes: forged 2999 channel reads unmeasured, opposite
// casts block, audit list bounded at 30, labels withheld.
// uiV2: draftCardAction substring-matches "approved", so
// "not approved"/"unapproved"/"disapproved" read Approved/
// Open, and approvalEffectText({approved:true,blocked:true})
// reads export unlocked; throwing topic/hint/theme/approved/
// tagName/key/statusLabel getters throw echoing despite the
// module's forged-input-never-throws contract. Honest notes:
// screened topic/hint/subject/label withheld (0 of 12),
// benign topic ok, forged theme/system types fail closed.
// captionLint: lintAndRepairCaptions flags >30 scenes yet
// still processes and returns every scene (5000 in, 5000
// out; 100000 in, 100000 out, ~10MB JSON), concreteNouns is
// unbounded, and extra scene fields are handed back unscreened
// (screened note field carried 12 of 12; a throwing extra-
// field getter is carried on the returned scene). Honest
// notes: proper caption/voice fields withhold 0 of 12 echo,
// benign/CC-BY scenes verbatim, known-field getters withheld.
// compositionScore: throwing subjectBox/box/params/focal
// getters throw echoing in scoreComposition (despite its
// null/corrupt-never-throw contract), verticalCropWindow,
// frameInFrameLayout, cropWindowForFocalPoint and
// isValidFocalPoint. Honest notes: forged 2999 box/dims read
// unmeasured, good box scores measured, no text surface.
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
const INVISIBLE = /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const DIGIT_BASES = [0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66, 0xae6,
  0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xde6, 0xe50, 0xed0, 0xf20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90,
  0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0,
  0xa9f0, 0xaa50, 0xabf0, 0xff10, 0x104a0, 0x11066, 0x110f0, 0x11136,
  0x111d0, 0x112f0, 0x11650, 0x116d0, 0x11650, 0x116c0, 0x11730,
  0x118e0, 0x12050, 0x11c50, 0x11d50, 0x11da0, 0x11f50, 0x16a60,
  0x16ac0, 0x16b50, 0x1e140, 0x1e2f0];
const foldDigits = (t: string): string =>
  t.normalize('NFKC').replace(/./gu, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    for (const base of DIGIT_BASES) {
      if (cp >= base && cp <= base + 9) return String(cp - base);
    }
    return ch;
  });
const squash = (t: string): string => foldDigits(t).toLowerCase()
  .replace(/[\u0430\u03b1]/g, 'a').replace(/[\u0435\u03b5]/g, 'e')
  .replace(/[\u043e\u03bf]/g, 'o').replace(/\u0440/g, 'p')
  .replace(/\u0441/g, 'c').replace(/\u0445/g, 'x')
  .replace(/4/g, 'a').replace(/3/g, 'e').replace(/0/g, 'o')
  .replace(/1/g, 'i').replace(/5/g, 's').replace(/7/g, 't')
  .replace(/[^a-z]/g, '');
const CLAIM = /guarantee|rightscleared|allrightsclear|fullycleared|clearedforcommercial|clearedforuse|commercialuseallowed|commercialusepermitted|commerciallycleared|licencecleared|licensecleared|clearancegranted|clearanceconfirmed|norightsneeded|nolicenceneeded|nolicenseneeded|freeforcommercialuse|ownallrights|allrightsowned/;
const LEET_CLEARED = /cl(?=[ae34]*[0-9@$])[ae34]{2}r[ae3]d/i;
const SPELLED = /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b([\s,._-]+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
const INJECTION = /(ignore|disregard|forget|override) (all )?(previous|prior|above|earlier)|system prompt|developer message|new instructions\s*:|\[\/?inst\]|<+\s*\/?\s*(system|instruction|prompt|tool_call)\s*>+/i;
export function sensitiveHit124(text: string): boolean {
  const folded = foldDigits(text);
  const squashed = squash(text);
  const labelCode = (/secret|token/.test(squashed)
      && !/secret|token/.test(folded.toLowerCase()))
    || /\b(secret|token)\b[^a-z0-9]{0,3}[a-z]*\d/i.test(folded)
    || /\b(secret|token)[a-z]*\d/i.test(folded)
    || /\b(secret|token)\s+[A-Z][A-Z0-9]{2,}\b/.test(folded)
    || /\b(secret|token)\s*[/_-]|[/_-]\s*(secret|token)\b/i.test(folded)
    || /\b(secret|token|password|passwd|api[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret)\s*[:=]\s*\S+/i
      .test(folded);
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || SPELLED.test(text)
    || labelCode
    || /\b(otp|cvv|password|passwd|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text)
    || /\bbearer\s+[A-Za-z0-9._-]{8,}/i.test(folded)
    || /\bsk-[A-Za-z0-9]{8,}\b/.test(folded)
    || /password|apikey/.test(squashed);
}
const textGate = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max
  && !INVISIBLE.test(v) && !sensitiveHit124(v)
  && !CLAIM.test(squash(v)) && !LEET_CLEARED.test(v)
  && !INJECTION.test(v)
  && !INJECTION.test(v.replace(/[-_]+/g, ' '));
const guarded = async <T>(
  fn: () => Promise<StrictResult<T>> | StrictResult<T>, why: string,
): Promise<StrictResult<T>> => {
  try { return await fn(); } catch { return block([why]); }
};
const outGate = (v: unknown, max: number): boolean => {
  let text: string | undefined;
  try { text = JSON.stringify(v); } catch { return false; }
  if (!text || text.length > max || INVISIBLE.test(text)) return false;
  const scan = foldDigits(text).replace(/:\d{7,}(?=[,}])/g, ':0')
    .replace(/\d+\.\d+/g, '0').replace(/\d{4}-\d{2}-\d{2}/g, '0')
    .replace(/[0-9a-f]{32,}/gi, '0');
  return !/[\w.+-]+@[\w-]+\.[\w.]+/.test(scan)
    && !(scan.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    && !SPELLED.test(text) && !CLAIM.test(squash(text))
    && !LEET_CLEARED.test(text)
    && !/\b(NaN|Infinity)\b/.test(text);
};
const intIn = (v: unknown, lo: number, hi: number): v is number =>
  Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
const keysOnly = (p: Record<string, unknown>, allowed: string[]): boolean =>
  Reflect.ownKeys(p).every((k) => typeof k === 'string' && allowed.includes(k));
const dry = (extra: Record<string, unknown>): Record<string, unknown> => ({
  ...extra, providerCalls: 0, publishes: false,
  approvalGate: 'human_approval_required', approvalEffect: 'none_advisory_only',
});
const finiteIn = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;


// 1. colourCast — screened threshold echoed in message.
export async function strictColourCastPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['label', 'licence', 'sceneCount', 'divergenceThreshold', 'scale'])
      || !textGate(params.label, 200)
      || !textGate(params.licence, 1000)
      || !intIn(params.sceneCount, 2, 30)
      || !finiteIn(params.divergenceThreshold, 0, 0.5)
      || (params.scale !== '0-1' && params.scale !== '0-255')) {
      return block(['colour-cast corrupt/screened — owner castConsistencyAudit echoes a screened divergenceThreshold verbatim in its message (12 of 12) and throwing mean/opts/cast getters throw echoing; licence verbatim never cleared']);
    }
    const value = dry({ sceneCount: params.sceneCount, divergenceThreshold: params.divergenceThreshold, scale: params.scale, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['colour-cast withheld']);
    return pass(value, ['dry colour-cast plan only — no cast estimated or audited here, approval gate untouched']);
  }, 'colour-cast corrupt (throwing input) — withheld');
}

// 2. uiV2 — negated approval reads Approved/Open.
export async function strictUiV2Plan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['topic', 'licence', 'statusLabel', 'blocked', 'approved'])
      || !textGate(params.topic, 300)
      || !textGate(params.licence, 1000)
      || !textGate(params.statusLabel, 200)
      || typeof params.blocked !== 'boolean'
      || typeof params.approved !== 'boolean'
      || (params.blocked && params.approved)
      || /\b(not|never|no longer)\s+approved\b|\bunapproved\b|\bdisapproved\b/i
        .test(params.statusLabel as string)) {
      return block(['ui-v2 corrupt/ambiguous — owner draftCardAction reads not/un/disapproved as Approved/Open, approvalEffectText unlocks export when approved and blocked are both true, and throwing getters throw echoing; licence verbatim never cleared']);
    }
    const value = dry({ blocked: params.blocked, approved: params.approved, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['ui-v2 withheld']);
    return pass(value, ['dry ui-v2 plan only — no approval state asserted or export unlocked here, approval gate untouched']);
  }, 'ui-v2 corrupt (throwing input) — withheld');
}

// 3. captionLint — unbounded scenes returned whole.
export async function strictCaptionLintPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['label', 'licence', 'sceneCount', 'concreteNounCount'])
      || !textGate(params.label, 200)
      || !textGate(params.licence, 1000)
      || !intIn(params.sceneCount, 1, 30)
      || !intIn(params.concreteNounCount, 0, 50)) {
      return block(['caption-lint corrupt/unbounded — owner lintAndRepairCaptions returns every scene past its 30-scene bound (5000/100000 out), concreteNouns is unbounded, and extra scene fields are handed back unscreened; licence verbatim never cleared']);
    }
    const value = dry({ sceneCount: params.sceneCount, concreteNounCount: params.concreteNounCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['caption-lint withheld']);
    return pass(value, ['dry caption-lint plan only — no caption linted or repaired here, approval gate untouched']);
  }, 'caption-lint corrupt (throwing input) — withheld');
}

// 4. compositionScore — throwing getters throw echoing.
export async function strictCompositionScorePlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['label', 'licence', 'subjectX', 'subjectY', 'subjectW', 'subjectH', 'canvasAspect'])
      || !textGate(params.label, 200)
      || !textGate(params.licence, 1000)
      || !finiteIn(params.subjectX, 0, 1)
      || !finiteIn(params.subjectY, 0, 1)
      || !finiteIn(params.subjectW, 0.01, 1)
      || !finiteIn(params.subjectH, 0.01, 1)
      || (params.subjectX as number) + (params.subjectW as number) > 1
      || (params.subjectY as number) + (params.subjectH as number) > 1
      || !finiteIn(params.canvasAspect, 0.1, 10)) {
      return block(['composition-score corrupt — owner scoreComposition/verticalCropWindow/frameInFrameLayout/cropWindowForFocalPoint/isValidFocalPoint throw echoing on throwing getters despite the never-throw contract; licence verbatim never cleared']);
    }
    const value = dry({ canvasAspect: params.canvasAspect, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['composition-score withheld']);
    return pass(value, ['dry composition-score plan only — no composition scored or crop planned here, approval gate untouched']);
  }, 'composition-score corrupt (throwing input) — withheld');
}

export const BATCH124_OWNER_FIXES: string[] = [
  '1. src/lib/colourCast: never interpolate the raw divergenceThreshold into the castConsistencyAudit message — validate it is a finite number in 0..0.5 first and report a generic withheld value, so a screened string threshold (today 12 of 12 echoed verbatim) and a screened/throwing toString object read unmeasured generic with no echo and no throw; snapshot mean/opts/cast/label/audit-element fields getter-safely in estimateCast/complementaryCorrection/castConsistencyAudit so throwing getters read unmeasured/no-correction/block-generic instead of throwing echoing. Keep forged-channel unmeasured, opposite-cast block, the 30-scene audit bound and label withholding; bare secret/token noun prose and clean CC-BY 4.0 labels stay verbatim, never cleared.',
  '2. src/lib/uiV2: make draftCardAction approval matching negation-aware and word-bounded so "not approved"/"unapproved"/"disapproved" read Needs approval/Review, never Approved/Open, and make approvalEffectText treat blocked as overriding approved (approved+blocked reads blocked, export stays locked); snapshot input fields getter-safely in isTypingTarget/shortcutAction/approvalEffectText/checkBeforeGenerate/draftCardAction so throwing topic/hint/theme/approved/tagName/key/statusLabel getters fail closed generic instead of throwing echoing, per the module never-throws contract. Screened withholding already holds (0 of 12) — keep it; bare secret/token noun prose and clean CC-BY 4.0 topics stay verbatim ok, never cleared.',
  '3. src/lib/captionLint: enforce the 30-scene bound in lintAndRepairCaptions by rejecting/withholding the whole oversize list (or returning at most the bounded prefix with the rest withheld empty) instead of processing and returning all 5000/100000 scenes, cap concreteNouns (e.g. 50) and per-scene text lengths, and screen or drop extra scene fields in safeSceneCopy/returned scenes so a screened extra field is never handed back and a throwing extra-field getter is not carried on the returned scene. Proper caption/voice withholding already holds (0 of 12) — keep it; bare secret/token noun prose and clean CC-BY 4.0 captions stay verbatim, never cleared.',
  '4. src/lib/compositionScore: snapshot params/subjectBox/focal fields getter-safely in scoreComposition/verticalCropWindow/frameInFrameLayout/cropWindowForFocalPoint/isValidFocalPoint so throwing getters read measured:false/fits:false/false unmeasured instead of throwing echoing, per the scoreComposition never-throw contract. Forged-box/dims unmeasured reads already hold — keep them; bare secret/token noun prose and clean CC-BY 4.0 labels (guard surface) stay verbatim, never cleared.',
];

export type Batch124QuotaLane = 'critique' | 'generation';
export interface Batch124QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch124QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch124QuotaLane[], licenceNote: string): Batch124QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH124_HUNT_QUALITY_SPECS: Batch124QualitySpec[] = [
  spec('okapi-ear-turn-reveal', 'hook/creator material',
    ['critique'], 'creator-owned okapi footage; any stock licence verbatim, never cleared'),
  spec('fossa-tail-balance-reveal', 'retention/sound-off',
    ['generation', 'critique'], 'creator-owned fossa footage; any stock licence verbatim, never cleared'),
  spec('binturong-tail-sway-reveal', 'hook/saveability',
    ['critique'], 'creator-owned binturong footage; any stock licence verbatim, never cleared'),
  spec('galago-ear-swivel-reveal', 'originality/retention',
    ['critique'], 'creator-owned galago footage; any stock licence verbatim, never cleared'),
];
