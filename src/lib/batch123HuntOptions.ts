// Batch 123 hunt (part 3) — the four candidates deferred
// in batch122 (screened 0 of 12 there, getters throw on
// some paths), verified current and not hunted in recent
// batches: timelineEditor, audioProcessing, autoTheme,
// reworkPlanner. None claimed never-hunted. Probes
// in-memory only, fake numbers/phones; no network/
// provider/real store/ledger/media, no binary exec.
// Forged 2999 numerics, unbounded inputs and throwing
// getters probed where surfaces exist. Guards only:
// owners NOT edited; BATCH123_OWNER_FIXES ranks source
// fixes worst-first. Dry, fail-closed, providerCalls 0,
// publishes false, licence unknown/verbatim never
// cleared, approval none_advisory_only. Options NAMES
// ONLY. Benign bare secret/token noun prose ("secret
// ingredient", "queue token counter", "cleared the
// desk") and clean CC-BY 4.0 verbatim pass guards, never
// cleared. Screened set = secret_hunter2 / s3cret /
// tokenabc123 / secret+token label+code / guaranteeing /
// cl34red / disregard+forget+override injection /
// spelled phone / digit-script phone (Bengali), plus
// unbounded, forged 2999, getters. Re-probed screened
// verdict: audioProcessing alignScenesToBeatGrid echoes
// 10 of 12 (only disregard/forget withheld) despite its
// own never-preserved-verbatim contract; the other three
// echo 0 of 12 on probed screened paths (timeline
// caption carriage on trim/move is content carriage,
// not screened copy, not claimed).
// audioProcessing (WORST): alignScenesToBeatGrid keeps
// 10 of 12 screened voiceover/caption lines verbatim
// with beatSynced:true (secret/token label+code,
// guaranteeing, cl34red, override, spelled and Bengali
// digit-script phones); detectBpmFromPcm16 at forged
// sampleRate 2999 reports detected bpm 176, and null
// samples throw in detectBpm/detectBeatTimestamps/
// measurePcm16Loudness; throwing scene/opts getters
// throw echoing in align/normalize. Honest notes:
// sanitizeGeminiVoiceName withholds all 12, bpm 2999
// reads beatSynced:false, scenes cap at 100 disclosed,
// benign/CC-BY lines verbatim beat-synced.
// timelineEditor: exportQa passes every check on forged
// 29999s rendered/scene duration with 2999 scenes, passes
// dimensions for a forged 2999x2999 preset object,
// passes size for fractional 0.5 bytes ("0 KB") and
// loudness with true peak -2999 dBTP. Throwing getters
// throw echoing in totalDurationSec/critiqueIssues/
// applyTimelineOp/exportQa/recipeRail/hookVariants/
// captionWindowSec. Honest notes: screened hook/topic/
// caption_text/critique/recipe/split text withheld
// (0 of 12), unbounded scenes read NaN/capped,
// benign/CC-BY hooks and captions pass.
// autoTheme: confirmThemeWorkflowState stamps
// themeConfirmed:true and canStartGeneration reads true
// when selectedThemeId 'custom' mismatches runSettings
// themeId null; formatAutoThemeDirectiveForPrompt emits
// a directive for voiceMixPct 2999 / themeId null
// settings. Throwing getters throw echoing in suggest/
// build/confirm/canStart/directive/manual. Honest
// notes: screened topic/hookAngle/manual topic withheld
// (0 of 12), forged pacing 2999 builds null, unbounded
// exemplars throw the generic topic error, benign/
// CC-BY topics suggest verbatim.
// reworkPlanner: throwing attempt/lintFailures/lint-
// element getters throw echoing instead of the corrupt
// manual-decision plan. Honest notes: screened lint
// counted never echoed (0 of 12), forged score/hookWords
// 2999 and unbounded lint read corrupt allowed:false,
// benign/CC-BY lint plans allowed with counted fixes.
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
export function sensitiveHit123(text: string): boolean {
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
  && !INVISIBLE.test(v) && !sensitiveHit123(v)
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

// 1. audioProcessing — screened lines kept beat-synced.
export async function strictAudioProcessingPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['label', 'licence', 'bpm', 'sampleRate', 'sceneCount'])
      || !textGate(params.label, 200)
      || !textGate(params.licence, 1000)
      || !intIn(params.bpm, 60, 200)
      || !intIn(params.sampleRate, 8000, 192000)
      || !intIn(params.sceneCount, 1, 100)) {
      return block(['audio-processing corrupt/screened — owner alignScenesToBeatGrid keeps 10 of 12 screened voice/caption lines verbatim beatSynced:true, detectBpmFromPcm16 detects at forged sampleRate 2999, null samples and throwing getters throw echoing; licence verbatim never cleared']);
    }
    const value = dry({ bpm: params.bpm, sampleRate: params.sampleRate, sceneCount: params.sceneCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['audio-processing withheld']);
    return pass(value, ['dry audio-processing plan only — no alignment, BPM or loudness computed here, approval gate untouched']);
  }, 'audio-processing corrupt (throwing input) — withheld');
}

// 2. timelineEditor — forged export QA passes.
const PRESET_DIMS: Record<string, [number, number]> = {
  vertical_9_16: [1080, 1920], square_1_1: [1080, 1080],
  landscape_16_9: [1920, 1080],
};
export async function strictTimelineEditorPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    const dims = typeof params === 'object' && params !== null
      ? PRESET_DIMS[(params as Record<string, unknown>).presetId as string]
      : undefined;
    if (!isRec(params)
      || !keysOnly(params, ['label', 'licence', 'presetId', 'measuredWidth', 'measuredHeight', 'sceneCount', 'sceneTotalSec', 'sizeBytes'])
      || !textGate(params.label, 200)
      || !textGate(params.licence, 1000)
      || !dims
      || params.measuredWidth !== dims[0]
      || params.measuredHeight !== dims[1]
      || !intIn(params.sceneCount, 1, 1000)
      || !finiteIn(params.sceneTotalSec, 0.8, 3600)
      || !intIn(params.sizeBytes, 1, 2_000_000_000)) {
      return block(['timeline-editor corrupt/forged — owner exportQa passes forged 29999s/2999-scene duration, a forged 2999x2999 preset, fractional 0.5-byte size and -2999 dBTP true peak, and throwing getters throw echoing across timeline surfaces; licence verbatim never cleared']);
    }
    const value = dry({ presetId: params.presetId, sceneCount: params.sceneCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['timeline-editor withheld']);
    return pass(value, ['dry timeline-editor plan only — no timeline op or export QA computed here, approval gate untouched']);
  }, 'timeline-editor corrupt (throwing input) — withheld');
}

// 3. autoTheme — mismatched theme confirms/can-start.
export async function strictAutoThemePlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['topic', 'licence', 'selectedThemeId', 'settingsThemeId', 'voiceMixPct', 'pacingSecondsPerScene'])
      || !textGate(params.topic, 300)
      || !textGate(params.licence, 1000)
      || !textGate(params.selectedThemeId, 40)
      || params.settingsThemeId !== params.selectedThemeId
      || !finiteIn(params.voiceMixPct, 0, 100)
      || !finiteIn(params.pacingSecondsPerScene, 0.1, 60)) {
      return block(['auto-theme corrupt/mismatched — owner confirmThemeWorkflowState stamps themeConfirmed:true and canStartGeneration reads true when selectedThemeId mismatches runSettings themeId null, the prompt directive accepts voiceMixPct 2999, and throwing getters throw echoing; licence verbatim never cleared']);
    }
    const value = dry({ selectedThemeId: params.selectedThemeId, voiceMixPct: params.voiceMixPct, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['auto-theme withheld']);
    return pass(value, ['dry auto-theme plan only — no theme suggested, confirmed or started here, approval gate untouched']);
  }, 'auto-theme corrupt (throwing input) — withheld');
}

// 4. reworkPlanner — throwing getters throw echoing.
export async function strictReworkPlannerPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['label', 'licence', 'attempt', 'lintCount', 'critiqueScore', 'hookWords'])
      || !textGate(params.label, 200)
      || !textGate(params.licence, 1000)
      || !intIn(params.attempt, 0, 2)
      || !intIn(params.lintCount, 0, 50)
      || !finiteIn(params.critiqueScore, 0, 10)
      || !intIn(params.hookWords, 0, 1000)) {
      return block(['rework-planner corrupt — owner planRework throws echoing on throwing attempt/lintFailures/lint-element getters instead of reading the corrupt manual-decision plan; licence verbatim never cleared']);
    }
    const value = dry({ attempt: params.attempt, lintCount: params.lintCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['rework-planner withheld']);
    return pass(value, ['dry rework-planner plan only — no rework planned or attempted here, approval gate untouched']);
  }, 'rework-planner corrupt (throwing input) — withheld');
}

export const BATCH123_OWNER_FIXES: string[] = [
  '1. src/lib/audioProcessing: screen alignScenesToBeatGrid voiceoverLine/onScreenCaption with the full screened set (secret/token label+code incl. secret_hunter2/s3cret/tokenabc123, guaranteeing and cl34red claims, override injection, spelled and digit-script phones) so screened lines read withheld/empty with disclosure, never verbatim beatSynced:true — today 10 of 12 echo; validate sampleRate (integer 8000-192000) and samples (Int16Array) in detectBpmFromPcm16/detectBeatTimestampsFromPcm16/measurePcm16Loudness so forged rate 2999 and null samples read detected:false/[]/unmeasured instead of detected bpm 176 or a throw; snapshot scene/opts fields getter-safely in alignScenesToBeatGrid/normalizeWavBase64 so throwing getters read dropped/unmeasured instead of throwing echoing. Keep sanitizeGeminiVoiceName withholding, bpm-2999 beatSynced:false and the disclosed 100-scene cap; bare secret/token noun prose and clean CC-BY 4.0 lines stay verbatim, never cleared.',
  '2. src/lib/timelineEditor: bound exportQa measurements fail-closed — preset must be a known EXPORT_PRESETS entry (id and exact dims, never a supplied 2999x2999 object), sceneTotalSec/measuredDurationSec within the 3600s timeline cap, sceneCount within MAX_SCENES, sizeBytes a positive integer, measuredLufs/measuredTruePeakDb within physical ranges (e.g. LUFS -70..0, true peak -60..+10) — so forged 29999s/2999 scenes, 0.5-byte size and -2999 dBTP read fail/not_measured, never pass; snapshot input/scene/op/run fields getter-safely in totalDurationSec/sceneStartsSec/captionWindowSec/applyTimelineOp/critiqueIssues/hookVariants/exportQa/recipeRail so throwing getters read NaN/[]/ok:false/fail instead of throwing echoing. Screened-text withholding already holds (0 of 12) — keep it; bare secret/token noun prose and clean CC-BY 4.0 stay verbatim, never cleared.',
  '3. src/lib/autoTheme: require runSettings.themeId to match selectedThemeId (custom matches custom, a pack id matches itself, null never confirms) in confirmThemeWorkflowState and canStartGeneration so a mismatched state reads themeConfirmed:false/canStart:false instead of confirmed/startable, validate the whole run-settings record (incl. voiceMixPct 0-100 and themeId) in formatAutoThemeDirectiveForPrompt so voiceMixPct 2999/themeId null throws the generic topic error, and snapshot input/suggestion/state/settings fields getter-safely in suggestAutoTheme/buildRunSettingsFromSuggestion/applyManualThemeSelection/updateRunSettingsManually/confirmThemeWorkflowState/canStartGeneration/hasReelTopic/formatAutoThemeDirectiveForPrompt so throwing getters read null/initial/false/generic-error instead of throwing echoing. Screened withholding already holds (0 of 12) — keep it; bare secret/token noun prose and clean CC-BY 4.0 topics stay verbatim, never cleared.',
  '4. src/lib/reworkPlanner: snapshot input and lintFailures elements getter-safely in planRework so throwing attempt/lintFailures/lint-element getters read the corrupt manual-decision plan (allowed:false) instead of throwing echoing. Screened lint counting, forged score/hookWords 2999 and unbounded-lint corrupt reads already hold (0 of 12) — keep them; bare secret/token noun prose and clean CC-BY 4.0 lint stay counted verbatim-free and plan allowed, never cleared.',
];

export type Batch123QuotaLane = 'critique' | 'generation';
export interface Batch123QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch123QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch123QuotaLane[], licenceNote: string): Batch123QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH123_HUNT_QUALITY_SPECS: Batch123QualitySpec[] = [
  spec('tuatara-crest-still-reveal', 'hook/creator material',
    ['critique'], 'creator-owned tuatara footage; any stock licence verbatim, never cleared'),
  spec('noolbenger-tail-sweep-reveal', 'retention/sound-off',
    ['generation', 'critique'], 'creator-owned noolbenger footage; any stock licence verbatim, never cleared'),
  spec('woylie-hop-turn-reveal', 'hook/saveability',
    ['critique'], 'creator-owned woylie footage; any stock licence verbatim, never cleared'),
  spec('bettong-bounce-step-reveal', 'originality/retention',
    ['critique'], 'creator-owned bettong footage; any stock licence verbatim, never cleared'),
];
