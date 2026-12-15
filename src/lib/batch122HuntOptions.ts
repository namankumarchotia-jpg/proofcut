// Batch 122 hunt (part 3) — powerhouse (deferred in
// batch121: forged createdAt in history, getters throw
// echoing) plus three modules screened 0 of 12 there
// and not hunted in recent batches (v13Review/
// hookVisualMatch were batch118, avoided): humanVoice,
// reelTemplate, specialists. None claimed never-hunted.
// Probes in-memory only, fake numbers/phones; no
// network/provider/real store/ledger/media, no binary
// exec. Forged 2999 numerics/dates, unbounded inputs
// and throwing getters probed where surfaces exist.
// Guards only: owners NOT edited; BATCH122_OWNER_FIXES
// ranks source fixes worst-first. Dry, fail-closed,
// providerCalls 0, publishes false, licence unknown/
// verbatim never cleared, approval none_advisory_only.
// Options NAMES ONLY. Benign bare secret/token noun
// prose ("secret ingredient", "queue token counter",
// "cleared the desk") and clean CC-BY 4.0 verbatim pass
// guards, never cleared. Screened set = secret_hunter2
// / s3cret / tokenabc123 / secret+token label+code /
// guaranteeing / cl34red / disregard+forget+override
// injection / spelled phone / digit-script phone
// (Bengali), plus unbounded, forged 2999, getters.
// All four echo 0 of 12 screened on probed paths; the
// defects are secondary validity/getter/unbounded.
// Honestly probed, NOT hunted: timelineEditor and
// audioProcessing and autoTheme and reworkPlanner
// screened 0 of 12 but throwing getters throw echoing
// on some paths (critiqueIssues/applyTimelineOp,
// alignScenesToBeatGrid/detectBpmFromPcm16,
// confirmThemeWorkflowState/buildRunSettingsFrom-
// Suggestion, planRework) — noted for a later hunt;
// voiceDelivery/effectPresets/multiReferenceBlend
// screened 0 of 12 and getters degraded clean on
// probed paths; caption/hook text passthrough is
// content carriage, not screened copy, not claimed.
// humanVoice (WORST): resolveVoiceDisclosure({}) —
// unknown path, unknown hasAudio — reads kind none,
// usesAiVoice false, blocked false, "No voiceover",
// despite its own unknown-fails-closed contract;
// correctRunDisclosure({}) stamps "Human creator
// material & text only", "No AI media label needed",
// blocked false, and voiceBlockedGateReason({}) is
// null. Throwing audioVoicePath/voiceName getters
// throw echoing in resolve/correct. Honest notes:
// screened voiceName withheld, unknown/cloned path
// blocks, text_led+audio blocks, forged recordedAt
// flagged future, take getters degrade.
// reelTemplate: sanitizeTemplate reads ok:true and
// serializeTemplate exports a clean template whose
// createdAt is forged (2999-13-45, not-a-date);
// deriveTemplateFromRun stamps forged opts.now
// verbatim and that template sanitizes ok:true.
// Throwing getters throw echoing in sanitize/derive/
// templateStructureHash/TemplateLibrary.add. Honest
// notes: screened text anywhere rejects, unbounded
// name/notes reject, benign/CC-BY derive+sanitize ok.
// specialists: captionQc has no cue cap — 10000 clean
// cues read passed:true cueCount 10000; beatGridPlan
// accepts 100000 supplied beats blocked:false.
// Throwing cue/opts/input getters throw echoing in
// captionQc/beatGridPlan. Honest notes: screened cue
// text is a withheld sensitive-text error, forged
// bpm 2999 blocks, benign/CC-BY cues pass QC.
// powerhouse: historyEntryFromConcept/historyFromRuns
// store forged createdAt (2999-13-45, 2999-01-01,
// 1999-01-01) verbatim in diversity history; throwing
// getters throw echoing in historyFromRuns/
// historyEntryFromConcept/conceptFingerprint/
// noveltyScore/assessRepetition/selectPowerhouse-
// Concept. Honest notes: screened instructions/title/
// topic withheld, unbounded history reads NaN/
// unmeasured, poolSize clamps, benign/CC-BY verbatim.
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
export function sensitiveHit122(text: string): boolean {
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
  && !INVISIBLE.test(v) && !sensitiveHit122(v)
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
const isoDateIn = (v: unknown): v is string => {
  if (typeof v !== 'string'
    || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/.test(v)) return false;
  const ms = Date.parse(v);
  if (!Number.isFinite(ms)) return false;
  const year = Number(v.slice(0, 4));
  return year >= 2020 && year <= 2100
    && new Date(ms).toISOString().slice(0, 10) === v.slice(0, 10);
};

// 1. humanVoice — unknown voice reads none/no-label.
export async function strictHumanVoicePlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['voiceName', 'label', 'licence', 'audioVoicePath', 'hasAudio'])
      || !textGate(params.voiceName, 80)
      || !textGate(params.label, 200)
      || !textGate(params.licence, 1000)
      || !['human_take', 'elevenlabs_paid', 'gemini_tts', 'edge_tts', 'text_led']
        .includes(params.audioVoicePath as string)
      || typeof params.hasAudio !== 'boolean'
      || (params.audioVoicePath === 'text_led' && params.hasAudio)) {
      return block(['human-voice corrupt/unknown — owner resolveVoiceDisclosure reads empty/unknown input as kind none usesAiVoice false blocked false and correctRunDisclosure stamps no-AI-label-needed, so an unverified voice can ship unlabelled; licence verbatim never cleared']);
    }
    const value = dry({ audioVoicePath: params.audioVoicePath, hasAudio: params.hasAudio, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['human-voice withheld']);
    return pass(value, ['dry human-voice plan only — no disclosure resolved or take read here, approval gate untouched']);
  }, 'human-voice corrupt (throwing input) — withheld');
}

// 2. reelTemplate — forged createdAt sanitizes ok:true.
export async function strictReelTemplatePlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['name', 'licence', 'createdAt', 'slotCount', 'applyCount'])
      || !textGate(params.name, 200)
      || !textGate(params.licence, 1000)
      || !isoDateIn(params.createdAt)
      || !intIn(params.slotCount, 1, 40)
      || !intIn(params.applyCount, 0, 1000)) {
      return block(['reel-template corrupt/forged — owner sanitizeTemplate only non-empty-checks createdAt, so forged 2999-13-45/not-a-date templates read ok:true and serialize, derive stamps forged now verbatim, and throwing getters throw echoing; licence verbatim never cleared']);
    }
    const value = dry({ slotCount: params.slotCount, applyCount: params.applyCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['reel-template withheld']);
    return pass(value, ['dry reel-template plan only — no template derived, sanitized or applied here, approval gate untouched']);
  }, 'reel-template corrupt (throwing input) — withheld');
}

// 3. specialists — unbounded caption QC / beat list pass.
export async function strictSpecialistsPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['label', 'licence', 'cueCount', 'beatCount', 'bpm'])
      || !textGate(params.label, 200)
      || !textGate(params.licence, 1000)
      || !intIn(params.cueCount, 1, 500)
      || !intIn(params.beatCount, 0, 5000)
      || !intIn(params.bpm, 40, 240)) {
      return block(['specialists corrupt/unbounded — owner captionQc has no cue cap (10000 clean cues pass) and beatGridPlan accepts 100000 beats, and throwing cue/opts/input getters throw echoing instead of failing QC/blocked; licence verbatim never cleared']);
    }
    const value = dry({ cueCount: params.cueCount, beatCount: params.beatCount, bpm: params.bpm, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['specialists withheld']);
    return pass(value, ['dry specialists plan only — no caption QC or beat grid computed here, approval gate untouched']);
  }, 'specialists corrupt (throwing input) — withheld');
}

// 4. powerhouse — forged createdAt stored in history.
export async function strictPowerhousePlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['instructions', 'label', 'licence', 'createdAt', 'historyCount', 'poolSize'])
      || !textGate(params.instructions, 500)
      || !textGate(params.label, 200)
      || !textGate(params.licence, 1000)
      || !isoDateIn(params.createdAt)
      || !intIn(params.historyCount, 0, 100)
      || !intIn(params.poolSize, 1, 200)) {
      return block(['powerhouse corrupt/forged — owner historyEntryFromConcept/historyFromRuns store forged 2999-13-45 createdAt verbatim in diversity history and throwing getters throw echoing across history/novelty/assess/select instead of reading unmeasured; licence verbatim never cleared']);
    }
    const value = dry({ historyCount: params.historyCount, poolSize: params.poolSize, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['powerhouse withheld']);
    return pass(value, ['dry powerhouse plan only — no concept selected or history read here, approval gate untouched']);
  }, 'powerhouse corrupt (throwing input) — withheld');
}

export const BATCH122_OWNER_FIXES: string[] = [
  '1. src/lib/humanVoice: make resolveVoiceDisclosure fail closed on unknown input — when audioVoicePath is absent and hasAudio is not explicitly false (and no human/synthetic evidence), return unknownBlocked (kind unknown, usesAiVoice true, blocked true) instead of kind none/no-voiceover, so correctRunDisclosure({}) never stamps human-only/no-AI-label and voiceBlockedGateReason({}) is non-null; snapshot input/run fields getter-safely in resolveVoiceDisclosure/correctRunDisclosure/voiceBlockedGateReason so throwing getters read unknown-blocked instead of throwing echoing. Keep screened voiceName withholding, unknown/cloned-path and text_led+audio blocking, explicit hasAudio:false/text_led none, and forged recordedAt flagging; bare secret/token noun prose and clean CC-BY 4.0 stay verbatim, never cleared.',
  '2. src/lib/reelTemplate: validate createdAt as a real bounded ISO date (parseable, calendar-valid, sane year window) in sanitizeTemplate so forged 2999-13-45/not-a-date/2999-01-01 templates read ok:false and serialize as withheld, and validate opts.now the same way in deriveTemplateFromRun (reject or stamp a real now, never the forged string); snapshot template/run/slot fields getter-safely in sanitizeTemplate/deriveTemplateFromRun/templateStructureHash/TemplateLibrary.add/serializeTemplate so throwing getters read ok:false/empty instead of throwing echoing. Screened-text and unbounded rejection already hold (0 of 12) — keep them; bare secret/token noun prose and clean CC-BY 4.0 stay verbatim, never cleared.',
  '3. src/lib/specialists: cap captionQc cues (e.g. 500) and beatGridPlan beatTimesSec (e.g. 5000) fail-closed — over-cap reads a withheld error/blocked plan, never passed:true/blocked:false over 10000 cues or 100000 beats — and snapshot cue/opts/input fields getter-safely in captionQc/beatGridPlan/hookHeuristic so throwing getters read QC error/blocked/0 instead of throwing echoing. Keep screened cue sensitive-text withholding, forged bpm blocking and option bounds; bare secret/token noun prose and clean CC-BY 4.0 cues stay verbatim and pass, never cleared.',
  '4. src/lib/powerhouse: validate createdAt as a real bounded ISO date (parseable, calendar-valid, sane year window) in historyEntryFromConcept and historyFromRuns so forged 2999-13-45/2999-01-01/1999-01-01 entries store no createdAt (or drop) instead of verbatim history, and snapshot concept/run/candidate/history/input fields getter-safely in historyEntryFromConcept/historyFromRuns/conceptFingerprint/noveltyScore/assessRepetition/buildCandidatePool/selectPowerhouseConcept so throwing getters read withheld/NaN-unmeasured/similar-corrupt instead of throwing echoing. Screened withholding already holds (0 of 12) — keep it; bare secret/token noun prose and clean CC-BY 4.0 stay verbatim, never cleared.',
];

export type Batch122QuotaLane = 'critique' | 'generation';
export interface Batch122QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch122QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch122QuotaLane[], licenceNote: string): Batch122QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH122_HUNT_QUALITY_SPECS: Batch122QualitySpec[] = [
  spec('chevrotain-leaf-step-reveal', 'hook/creator material',
    ['critique'], 'creator-owned chevrotain footage; any stock licence verbatim, never cleared'),
  spec('echidna-spine-shuffle-reveal', 'retention/sound-off',
    ['generation', 'critique'], 'creator-owned echidna footage; any stock licence verbatim, never cleared'),
  spec('platypus-bill-sweep-reveal', 'hook/saveability',
    ['critique'], 'creator-owned platypus footage; any stock licence verbatim, never cleared'),
  spec('aardvark-ear-swivel-reveal', 'originality/retention',
    ['critique'], 'creator-owned aardvark footage; any stock licence verbatim, never cleared'),
];
