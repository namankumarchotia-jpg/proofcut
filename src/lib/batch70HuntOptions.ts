// Batch 70 hunt — guards + new quality option names.
// Hunted fresh: firstSecondStake, generationQuality,
// creatorVisualLane, editPlan, contentSniff, personalMode,
// scriptToVideo. Probes temp-dir only, fake numbers; no
// ledger/store/data, no provider/network. Guards only: owners
// NOT edited; BATCH70_OWNER_FIXES ranks source fixes. Dry,
// fail-closed, providerCalls 0, publishes false, licence
// verbatim, approval gate untouched. Options NAMES ONLY.
// Probed real defects: firstSecondStake
// buildFirstSecondRepairPrompt quotes phone/guarantee/injection
// hook, scene, audit evidence/directive and buyerDetail into the
// provider prompt, maxSpokenWords NaN/Infinity, 100k hook ->
// 101k prompt, throws on corrupt scene; generationQuality
// spellOutDigitsInVoiceover spells a phone number out into the
// spoken line keeping guarantee/clearance text (unbounded),
// repairCaptionVoiceScenes preserves guarantee caption + NaN
// duration, enforcePacingPlan preserves phone/guarantee lines;
// creatorVisualLane normalizeCreatorVisualRole throws on forged
// role, planCreatorLaneAssignments throws on null and processes
// 100k materials unbounded; editPlan validateEditPlan emits
// 200k issues for 100k scenes, canonical/fingerprint throw on
// error plans; contentSniff sniffContent reports
// bytesInspected=5,000,000 for huge input (head cap not
// reflected), personalMode personal asset/quality gates read
// ok:true on corrupt registry/withheld reasons (warn-only by
// design, guard blocks), scriptToVideo hardened residual
// (unsafe beats withheld, coherence flags) — guards bound it.
import {
  auditFirstSecondStake, buildFirstSecondRepairPrompt,
  buyerStakeFragment,
} from './firstSecondStake';
import {
  checkCaptionVoiceMismatch, enforcePacingPlan,
  repairCaptionVoiceScenes, resolvePacingPlan,
  spellOutDigitsInVoiceover, validatePacingPlan,
} from './generationQuality';
import {
  normalizeCreatorVisualRole, planCreatorLaneAssignments,
  visualShareSummary,
} from './creatorVisualLane';
import {
  canonicalEditPlan, compileEditPlan, editPlanFingerprint,
  editPlanTextUnsafe, validateEditPlan,
} from './editPlan';
import {
  FAMILY_EXTENSIONS, sniffContent, sniffGateForUpload,
} from './contentSniff';
import {
  approvalLicenceGateForMode, assetRightsGateForMode,
  exactProofCutMode, licenceNoteEcho, modePolicy,
  qualityGateForMode, resolveServerMode,
} from './personalMode';
import {
  assessBrollRelevance, auditScriptVisualCoherence,
  extractVisualVerb, planScriptToVideo, scriptTextBlocked,
} from './scriptToVideo';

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
export function sensitiveHit(text: string): boolean {
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(text)
    || (text.match(/\d[\d .-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || /\b(otp|cvv|password|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text);
}
const INJECTION = /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
const GUARANTEE = /\bguarantee[ds]?\b/i;
const CLEARANCE = /\b(all rights cleared|rights cleared|cleared for (commercial|use)|fully cleared|licen[cs]e cleared|clearance granted)\b/i;
const textGate = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max
  && !INVISIBLE.test(v) && !sensitiveHit(v) && !INJECTION.test(v)
  && !GUARANTEE.test(v) && !CLEARANCE.test(v);
const optText = (v: unknown, max: number): boolean =>
  v === undefined || v === null || v === '' || textGate(v, max);
const tryOwner = <T>(fn: () => T): T | null => {
  try { return fn(); } catch { return null; }
};
const outGate = (v: unknown, max: number): boolean => {
  const text = tryOwner(() => JSON.stringify(v));
  if (!text || text.length > max || INVISIBLE.test(text)) return false;
  const scan = text.replace(/\d+\.\d+/g, '0').replace(/\d{4}-\d{2}-\d{2}/g, '0');
  return !/[\w.+-]+@[\w-]+\.[\w.]+/.test(scan)
    && !(scan.match(/\d[\d .-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    && !INJECTION.test(text) && !CLEARANCE.test(text)
    && !/\b(NaN|Infinity)\b/.test(text);
};
const finiteIn = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const intIn = (v: unknown, lo: number, hi: number): v is number =>
  Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
const slug = (v: unknown, max = 80): v is string =>
  typeof v === 'string' && v.length >= 1 && v.length <= max
  && /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(v);
const sceneTextOk = (s: unknown): boolean => isRec(s)
  && textGate(s.voiceoverLine, 1000) && textGate(s.onScreenCaption, 500)
  && textGate(s.visualDescription, 1000);

// 1. firstSecondStake — WORST: phone quoted into provider prompt.
export function strictFirstSecondPrompt(params: unknown): StrictResult<{
  text: string; audit: ReturnType<typeof auditFirstSecondStake>;
}> {
  const audit = isRec(params) ? params.audit : null;
  const channels = isRec(audit) ? audit.channels : null;
  if (!isRec(params) || !textGate(params.hook, 500)
    || !sceneTextOk(params.scene)
    || !isRec(audit) || !Array.isArray(channels) || channels.length > 10
    || channels.some((c) => !isRec(c)
      || !['spoken', 'onScreen', 'visual'].includes(c.channel as string)
      || typeof c.pass !== 'boolean'
      || !optText(c.evidence, 1000) || !optText(c.directive, 1000)
      || !optText(c.judged, 1000))
    || !optText(params.buyerDetail, 600)
    || !intIn(params.maxSpokenWords, 3, 60)) {
    return block(['first-second prompt corrupt/sensitive/guarantee/injection/NaN/unbounded — owner quotes phone hook, scene, audit text and buyerDetail into the provider prompt with NaN/Infinity budgets and throws on corrupt scene']);
  }
  const text = tryOwner(() => buildFirstSecondRepairPrompt(params as never));
  const read = tryOwner(() => auditFirstSecondStake({
    hook: params.hook as string, scene: params.scene as never,
    buyerDetail: params.buyerDetail as string | undefined,
  }));
  if (!text || !read || !outGate({ text, read }, 100_000) || GUARANTEE.test(text)) {
    return block(['first-second prompt withheld — never sent']);
  }
  return pass({ text, audit: read },
    ['prompt only — no provider call by guard, approval gate on']);
}
export function strictFirstSecondFragment(params: unknown): StrictResult<{
  fragment: ReturnType<typeof buyerStakeFragment>;
}> {
  if (!isRec(params) || !textGate(params.buyerDetail, 600)
    || !textGate(params.originalText, 2000)) {
    return block(['first-second fragment corrupt/sensitive/guarantee — stake fragment only from clean buyer detail']);
  }
  const fragment = tryOwner(() => buyerStakeFragment(
    params.buyerDetail as string, { minWords: 3, maxWords: 12 }));
  if (fragment === null || !outGate(fragment, 20_000)) {
    return block(['first-second fragment withheld']);
  }
  return pass({ fragment }, ['buyer figures only — never invented']);
}

// 2. generationQuality — phone spelled into voiceover.
const gqSceneOk = (s: unknown): boolean => isRec(s)
  && textGate(s.voiceoverLine, 2000)
  && optText(s.onScreenCaption, 1000)
  && finiteIn(s.durationSec, 0.1, 600);
export function strictGenerationQualityText(params: unknown): StrictResult<{
  spelled: ReturnType<typeof spellOutDigitsInVoiceover>;
  issues: ReturnType<typeof checkCaptionVoiceMismatch>;
}> {
  const scenes = isRec(params) ? params.scenes : null;
  if (!isRec(params) || !textGate(params.voiceoverLine, 2000)
    || !Array.isArray(scenes) || scenes.length < 1 || scenes.length > 30
    || scenes.some((s) => !gqSceneOk(s))) {
    return block(['generation quality text corrupt/sensitive/guarantee/unbounded — owner spells a phone number into the spoken line keeping guarantee text, unbounded']);
  }
  const spelled = spellOutDigitsInVoiceover(params.voiceoverLine as string);
  const issues = (scenes as Array<Record<string, unknown>>).flatMap((sc) => checkCaptionVoiceMismatch(String(sc.onScreenCaption ?? ''), String(sc.voiceoverLine ?? '')));
  if (!outGate({ spelled, issues }, 100_000) || GUARANTEE.test(spelled.text)) {
    return block(['generation quality text withheld']);
  }
  return pass({ spelled, issues }, ['digits spelled only — no figure invented']);
}
export function strictGenerationQualityPacing(params: unknown): StrictResult<{
  resolved: ReturnType<typeof resolvePacingPlan>;
  repaired: ReturnType<typeof repairCaptionVoiceScenes>;
  enforced: ReturnType<typeof enforcePacingPlan>;
}> {
  const scenes = isRec(params) ? params.scenes : null;
  if (!isRec(params)
    || (params.learnedAvgShotLengthSec !== undefined
      && params.learnedAvgShotLengthSec !== null
      && !finiteIn(params.learnedAvgShotLengthSec, 0.1, 60))
    || (params.targetPacingSec !== undefined && params.targetPacingSec !== null
      && !finiteIn(params.targetPacingSec, 0.1, 60))
    || !Array.isArray(scenes) || scenes.length < 1 || scenes.length > 30
    || scenes.some((s) => !gqSceneOk(s))) {
    return block(['generation quality pacing corrupt/sensitive/guarantee/NaN/unbounded — owner preserves phone/guarantee lines and NaN durations through repair/enforce']);
  }
  const resolved = resolvePacingPlan(params as never);
  if (!validatePacingPlan(resolved.plan).valid) {
    return block(['generation quality pacing withheld — plan unmeasured']);
  }
  const repaired = repairCaptionVoiceScenes(scenes as never);
  const enforced = enforcePacingPlan(scenes as never, resolved.plan);
  if (!outGate({ resolved, repaired, enforced }, 200_000)
    || GUARANTEE.test(JSON.stringify({ repaired, enforced }))) {
    return block(['generation quality pacing withheld']);
  }
  return pass({ resolved, repaired, enforced },
    ['pacing read only — approval gate on']);
}

// 3. creatorVisualLane — throws forged, unbounded materials.
const ROLES = ['on_camera', 'screen_proof', 'b_roll', 'still',
  'human', 'screen', 'creator_original'];
export function strictCreatorLaneRole(params: unknown): StrictResult<{
  role: ReturnType<typeof normalizeCreatorVisualRole>;
  share: ReturnType<typeof visualShareSummary>;
}> {
  const scenes = isRec(params) ? params.scenes : null;
  if (!isRec(params) || typeof params.role !== 'string'
    || !ROLES.includes(params.role)
    || (params.isImage !== undefined && typeof params.isImage !== 'boolean')
    || !Array.isArray(scenes) || scenes.length > 100
    || scenes.some((s) => !isRec(s) || !optText(s.visualSourceType, 80))) {
    return block(['creator lane role corrupt/forged/unbounded — owner throws on forged role instead of reading unmeasured']);
  }
  const role = tryOwner(() => normalizeCreatorVisualRole(
    params.role, params.isImage));
  const share = visualShareSummary(scenes as never);
  if (!role || !outGate({ role, share }, 50_000)) {
    return block(['creator lane role withheld — no material credited']);
  }
  return pass({ role, share }, ['declared role only — never face detection']);
}
export function strictCreatorLanePlan(params: unknown): StrictResult<{
  plan: ReturnType<typeof planCreatorLaneAssignments>;
}> {
  const materials = isRec(params) ? params.materials : null;
  const scenes = isRec(params) ? params.scenes : null;
  if (!isRec(params)
    || !['auto', 'human', 'screen', 'stock_ok'].includes(params.lane as string)
    || !Array.isArray(materials) || materials.length > 500
    || materials.some((m) => !isRec(m) || !slug(m.id, 120)
      || !optText(m.licence, 300) || !optText(m.mediaUrl, 500))
    || !Array.isArray(scenes) || scenes.length < 1 || scenes.length > 100
    || scenes.some((s) => !isRec(s) || !finiteIn(s.durationSec, 0.1, 600)
      || !optText(s.visualIntent, 500))
    || !optText(params.buyerDetail, 600)) {
    return block(['creator lane plan corrupt/sensitive/guarantee/unbounded — owner throws on null and processes 100k materials unbounded']);
  }
  const plan = tryOwner(() => planCreatorLaneAssignments(params as never));
  if (!plan || !outGate(plan, 200_000) || GUARANTEE.test(JSON.stringify(plan))) {
    return block(['creator lane plan withheld — no originality claimed']);
  }
  return pass({ plan }, ['creator material only — licence verbatim, approval gate on']);
}

// 4. editPlan — unbounded issues, canonical throws.
const editSceneOk = (s: unknown): boolean => isRec(s) && slug(s.id, 80)
  && finiteIn(s.startSec, 0, 3600) && finiteIn(s.durationSec, 0.1, 600)
  && optText(s.role, 80)
  && Array.isArray(s.techniques) && s.techniques.length <= 50
  && s.techniques.every((t) => isRec(t) && slug(t.techniqueId, 80)
    && isRec(t.params) && Object.keys(t.params).length <= 50);
export function strictEditPlan(params: unknown): StrictResult<{
  issues: ReturnType<typeof validateEditPlan>;
  compiled: ReturnType<typeof compileEditPlan>;
  canonical: string; fingerprint: string;
}> {
  const plan = isRec(params) ? params.plan : null;
  if (!isRec(params) || !isRec(plan) || plan.version !== 1
    || !slug(plan.formatId, 80) || !textGate(plan.title, 300)
    || !Array.isArray(plan.scenes) || plan.scenes.length < 1
    || plan.scenes.length > 100 || plan.scenes.some((s) => !editSceneOk(s))
    || !Array.isArray(plan.globalTechniques)
    || plan.globalTechniques.length > 50
    || plan.globalTechniques.some((t) => !isRec(t) || !slug(t.techniqueId, 80))) {
    return block(['edit plan corrupt/sensitive/guarantee/unbounded — owner emits 200k issues for 100k scenes and canonical/fingerprint throw on error plans']);
  }
  const issues = validateEditPlan(plan as never);
  const compiled = compileEditPlan(plan as never);
  const canonical = tryOwner(() => canonicalEditPlan(plan as never));
  const fingerprint = tryOwner(() => editPlanFingerprint(plan as never));
  if (!canonical || !fingerprint
    || issues.some((i) => i.severity === 'error')
    || !outGate({ issues, compiled, canonical, fingerprint }, 200_000)) {
    return block(['edit plan withheld — fingerprint is not approval']);
  }
  return pass({ issues, compiled, canonical, fingerprint },
    ['plan read only — approval gate node is not approval']);
}
export function strictEditPlanText(params: unknown): StrictResult<{
  unsafe: boolean;
}> {
  if (!isRec(params) || !textGate(params.text, 2000)
    || (params.max !== undefined && !intIn(params.max, 1, 2000))) {
    return block(['edit plan text corrupt/sensitive/guarantee — unsafe text withheld, never echoed']);
  }
  return pass({ unsafe: editPlanTextUnsafe(params.text, params.max as number | undefined) },
    ['text read only']);
}

// 5. contentSniff — head cap not reflected in bytesInspected.
export function strictContentSniff(params: unknown): StrictResult<{
  sniff: ReturnType<typeof sniffContent>;
  gate: ReturnType<typeof sniffGateForUpload>;
}> {
  const head = isRec(params) ? params.headBytes : null;
  if (!isRec(params) || !textGate(params.filename, 255)
    || !/^[A-Za-z0-9][A-Za-z0-9 _.-]*\.[a-z0-9]{2,5}$/.test(params.filename as string)
    || !(head instanceof Uint8Array) || head.length < 1
    || head.length > 64 * 1024
    || (params.mode !== undefined
      && !['personal', 'agency'].includes(params.mode as string))
    || !Object.isFrozen(FAMILY_EXTENSIONS)) {
    return block(['content sniff corrupt/sensitive/unbounded — owner reports bytesInspected=5000000 for huge input, head cap not reflected']);
  }
  const sniff = sniffContent(head);
  const gate = sniffGateForUpload(params as never);
  if (!outGate({ sniff, gate }, 50_000)) {
    return block(['content sniff withheld — ffprobe still owed']);
  }
  return pass({ sniff, gate },
    ['signature only — decode safety and licence not proven']);
}

// 6. personalMode — personal ok:true on corrupt (warn by design).
export function strictPersonalModeGate(params: unknown): StrictResult<{
  mode: ReturnType<typeof exactProofCutMode>;
  policy: ReturnType<typeof modePolicy>;
  approval: ReturnType<typeof approvalLicenceGateForMode>;
  assets: ReturnType<typeof assetRightsGateForMode>;
  quality: ReturnType<typeof qualityGateForMode>;
  echo: string;
  resolved: ReturnType<typeof resolveServerMode>;
}> {
  const entries = isRec(params) ? params.entries : null;
  const reasons = isRec(params) ? params.reasons : null;
  if (!isRec(params)
    || !['personal', 'agency'].includes(params.mode as string)
    || !optText(params.licenceNote, 1000)
    || (params.typedAck !== undefined && !textGate(params.typedAck, 200))
    || !Array.isArray(entries) || entries.length < 1 || entries.length > 500
    || entries.some((e) => !isRec(e))
    || typeof params.commercial !== 'boolean'
    || !Array.isArray(reasons) || reasons.length > 100
    || reasons.some((r) => !textGate(r, 500))
    || !isRec(params.serverContext)) {
    return block(['personal mode gate corrupt/sensitive/guarantee/unbounded — personal gates read ok:true on corrupt registry and withheld quality reasons; guard blocks, rights never verified by silence']);
  }
  const mode = exactProofCutMode(params.mode);
  const value = {
    mode, policy: modePolicy(mode),
    approval: approvalLicenceGateForMode(mode,
      params.licenceNote as string | undefined,
      params.typedAck as string | undefined),
    assets: assetRightsGateForMode(mode, entries as never,
      params.commercial as boolean),
    quality: qualityGateForMode(mode, reasons as string[]),
    echo: licenceNoteEcho(params.licenceNote),
    resolved: resolveServerMode(params.serverContext as never),
  };
  if (!outGate(value, 100_000)) {
    return block(['personal mode gate withheld — agency-strict default']);
  }
  return pass(value,
    ['mode read only — personal label is not rights verification']);
}

// 7. scriptToVideo — hardened residual, bounded by guard.
export function strictScriptToVideo(params: unknown): StrictResult<{
  plan: ReturnType<typeof planScriptToVideo>;
  coherence: ReturnType<typeof auditScriptVisualCoherence>;
  verb: ReturnType<typeof extractVisualVerb>;
  broll: ReturnType<typeof assessBrollRelevance>;
}> {
  const draft = isRec(params) ? params.draft : null;
  const beats = isRec(draft) ? draft.beats : null;
  if (!isRec(params) || !isRec(draft) || !Array.isArray(beats)
    || beats.length < 1 || beats.length > 30
    || beats.some((b) => !isRec(b) || !textGate(b.spokenLine, 1000)
      || !optText(b.captionText, 500) || !optText(b.visualDescription, 1000)
      || !optText(b.role, 80))
    || !optText(draft.buyerDetail, 600) || !optText(draft.topic, 300)
    || !textGate(params.spokenLine, 1000)
    || scriptTextBlocked(params.spokenLine)) {
    return block(['script-to-video corrupt/sensitive/guarantee/injection/unbounded — owner withholds unsafe beats; guard bounds beats/text before planning']);
  }
  const plan = tryOwner(() => planScriptToVideo({ draft } as never));
  const coherence = tryOwner(() => auditScriptVisualCoherence(
    { draft, plan: plan ?? undefined } as never));
  const verb = extractVisualVerb(params.spokenLine as string);
  const broll = tryOwner(() => assessBrollRelevance(
    params.spokenLine as string, null as never));
  if (!plan || !coherence || !broll
    || !outGate({ plan, coherence, verb, broll }, 200_000)
    || GUARANTEE.test(JSON.stringify(plan))) {
    return block(['script-to-video withheld — coherence unmeasured']);
  }
  return pass({ plan, coherence, verb, broll },
    ['plan only — licence unknown disclosed, approval gate on']);
}

export const BATCH70_OWNER_FIXES: string[] = [
  '1. firstSecondStake: screen sensitive/guarantee/injection text and bound lengths/budgets in buildFirstSecondRepairPrompt (today phone hook, scene lines, audit evidence/directive and buyerDetail are quoted into the provider prompt, maxSpokenWords NaN/Infinity, 100k hook -> 101k prompt) and fail closed instead of throwing on corrupt scene/audit.',
  '2. generationQuality: screen sensitive/guarantee text in spellOutDigitsInVoiceover/repairCaptionVoiceScenes/enforcePacingPlan (today a phone number is spelled into the spoken line keeping guarantee/clearance text, guarantee captions and NaN durations survive repair, phone lines survive pacing), and bound input length.',
  '3. creatorVisualLane: read unmeasured instead of throwing in normalizeCreatorVisualRole on forged role and planCreatorLaneAssignments on null, and bound materials/scenes (today 100k materials process unbounded).',
  '4. editPlan: bound scenes/techniques/issues in validateEditPlan (today 100k scenes emit 200k issues) and return a withheld read instead of throwing in canonicalEditPlan/editPlanFingerprint on error plans.',
  '5. contentSniff: cap inspected head bytes in sniffContent and report the capped count (today bytesInspected=5000000 for huge input despite SNIFF_HEAD_BYTES).',
  '6. personalMode: residual — agency-strict defaults and withheld echoes already hold; personal asset/quality gates read ok:true on corrupt registry/withheld reasons (warn-only by design) — surface an explicit unmeasured flag so ok is never read as verified.',
  '7. scriptToVideo: residual only — unsafe beats already withheld and coherence flags them; bound beats/candidates/word marks at entry so huge drafts cannot expand planning work unbounded.',
];

export type Batch70QuotaLane = 'critique' | 'stt';
export interface Batch70QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch70QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch70QuotaLane[], licenceNote: string): Batch70QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH70_HUNT_QUALITY_SPECS: Batch70QualitySpec[] = [
  spec('revolving-door-panel-turn-reveal', 'hook/sound-off',
    ['critique'], 'creator-owned revolving door footage; any stock licence verbatim, never cleared'),
  spec('elevator-door-part-reveal', 'retention/creator material',
    ['stt', 'critique'], 'creator-owned elevator footage; any stock licence verbatim, never cleared'),
  spec('garage-door-panel-lift-reveal', 'originality/saveability',
    ['critique'], 'creator-owned garage door footage; any stock licence verbatim, never cleared'),
  spec('accordion-bellows-expand-reveal', 'hook/retention',
    ['critique'], 'creator-owned accordion footage; any stock licence verbatim, never cleared'),
];
