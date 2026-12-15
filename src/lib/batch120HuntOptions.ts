// Batch 120 hunt (part 3) — modules not in batches
// 100-119 hunt owner lists and not uploadDigestRecord/
// modesPipeline/timelineExport/googleChatAuth (fixed in
// parallel). Honest history: all four are re-hunts from
// the screened-set delta below, last owner-fixed in the
// batch45-98 era; none is claimed never-hunted, and
// fullAuto was probed and NOT hunted in batch119 (4 of
// 12). Probes in-memory only, fake numbers/phones; no
// network/provider/real store/ledger/media, no binary
// exec. No clock surface exists in the four hunted
// modules, so forged 2999 numerics, unbounded inputs
// and throwing getters were probed where surfaces exist.
// Guards only: owners NOT edited; BATCH120_OWNER_FIXES
// ranks source fixes worst-first. Dry, fail-closed,
// providerCalls 0, publishes false, licence unknown/
// verbatim never cleared, approval none_advisory_only.
// Options NAMES ONLY. Benign bare secret/token noun prose
// ("secret ingredient", "queue token counter", "cleared
// the desk") and clean CC-BY 4.0 verbatim pass guards,
// never cleared. Probed real defects (evidence in
// batch120Hunt.test.ts), screened set = secret_hunter2 /
// s3cret / tokenabc123 / secret+token label+code /
// guaranteeing / cl34red / disregard+forget+override
// injection / spelled phone / digit-script phone
// (Bengali), plus unbounded inputs and throwing getters.
// Honestly probed and NOT hunted: llmResilience echoes
// 4 of 12 (provider error message/detail) and
// layoutSafeZones requireLayoutBox context 4 of 12 —
// same count, weaker surfaces than the four here;
// powerhouse and reelRecipe echo 0 of 12 screened but
// carry secondary defects (powerhouse forged 2999/1999
// createdAt stored in history and throwing getters
// throw echoing; reelRecipe validateRecipe reads
// valid:true for forged/not-a-date chosenAt and a
// throwing getter throws echoing) — noted for a later
// hunt, not claimed here; proofSlate/personalMode
// licenceNoteEcho/postingPackage/voiceDelivery/
// captionLint/seamLint/reworkPlanner/autoTheme/
// screenplayParser title/timelineEditor echoed 0 of 12
// on probed paths; caption/scene text passthrough is
// content carriage, not screened copy, and is not
// claimed.
// judgeRecord (WORST): claimShapedModel only refuses
// exact secret/token segments, so id-shaped s3cret-/
// tokenabc123- and disregard-/forget-/override-
// previous-instructions model ids record verbatim with
// recorded:true and describeJudgeChange reads comparable
// (null) — 5 of 12 mint judge comparability. Honest
// notes: secret_hunter2/secret-/token- segments,
// guaranteeing/cl34red/phones refused, getter and
// unbounded model fail closed unrecorded.
// allSpheres: claimHit belts ownerTextFoldUnsafe, whose
// CREDENTIAL screen needs colon/equals/slash, so
// generationPreflight reads ok:true and
// readinessScorecard echoes the label verbatim at 100%
// ready for 4 of 12 (s3cret/tokenabc123/secret+token
// label+code; secret_hunter2 withheld). Honest notes:
// guaranteeing/cl34red/injection/phones withheld,
// forged duration/unbounded scenes refused, getters
// degrade corrupt generic.
// stanceDetector: stanceSensitiveHit belts the same
// ownerTextFoldUnsafe, so detectVerdictLine and
// detectStanceVerdict earn verdict:true (completePhrase
// on the base read) for the same 4 of 12 at the approval
// gate. Honest notes: secret_hunter2 and the rest
// refused unmeasured, unbounded line refused, benign
// noun prose still earns its verdict.
// fullAuto: fullAutoTextUnsafe belts the same
// ownerTextFoldUnsafe, so chooseFullAutoConcept echoes
// the same 4 of 12 verbatim as concept seed AND goal
// (and in why). Honest notes: secret_hunter2 and the
// rest degrade to the default seed with goal dropped,
// forged pacing blocks the payload, getter seed
// degrades default, unbounded seed capped.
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
export function sensitiveHit120(text: string): boolean {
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
  && !INVISIBLE.test(v) && !sensitiveHit120(v)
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
const numIn = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const intIn = (v: unknown, lo: number, hi: number): v is number =>
  Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
const keysOnly = (p: Record<string, unknown>, allowed: string[]): boolean =>
  Reflect.ownKeys(p).every((k) => typeof k === 'string' && allowed.includes(k));
const dry = (extra: Record<string, unknown>): Record<string, unknown> => ({
  ...extra, providerCalls: 0, publishes: false,
  approvalGate: 'human_approval_required', approvalEffect: 'none_advisory_only',
});


// 1. judgeRecord — screened id-shaped model recorded
// verbatim, comparable.
export async function strictJudgeRecordPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['reviewerModel', 'judgePromptHash', 'licence'])
      || !textGate(params.reviewerModel, 120)
      || typeof params.judgePromptHash !== 'string'
      || !/^([0-9a-f]{12}|[0-9a-f]{64})$/.test(params.judgePromptHash)
      || new Set(params.judgePromptHash).size < 3
      || !textGate(params.licence, 1000)) {
      return block(['judge record corrupt/echo — owner claimShapedModel only refuses exact secret/token segments, so id-shaped s3cret/tokenabc123/disregard/forget/override model text records verbatim with recorded true and reads comparable; licence verbatim never cleared']);
    }
    const value = dry({ licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['judge record withheld']);
    return pass(value, ['dry judge-record plan only — no judge identity recorded or compared here, approval gate untouched']);
  }, 'judge record corrupt (throwing input) — withheld');
}

// 2. allSpheres — screened hook preflight ok:true,
// readiness label echoed at 100%.
export async function strictAllSpheresPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['hook', 'label', 'licence', 'sceneCount', 'durationSec', 'sampleSize'])
      || !textGate(params.hook, 500)
      || !textGate(params.label, 300)
      || !textGate(params.licence, 1000)
      || !intIn(params.sceneCount, 1, 100)
      || !numIn(params.durationSec, 0.1, 600)
      || !intIn(params.sampleSize, 0, 100_000)) {
      return block(['all-spheres corrupt/echo — owner claimHit/ownerTextFoldUnsafe credential screen needs colon/equals/slash, so generationPreflight reads ok:true and readinessScorecard echoes secret-label token-label text verbatim at 100 percent ready; licence verbatim never cleared']);
    }
    const value = dry({ sceneCount: params.sceneCount, durationSec: params.durationSec, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['all-spheres withheld']);
    return pass(value, ['dry all-spheres plan only — no preflight or readiness score computed here, approval gate untouched']);
  }, 'all-spheres corrupt (throwing input) — withheld');
}

// 3. stanceDetector — screened line earns verdict:true.
export async function strictStancePlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['line', 'licence', 'lineCount'])
      || !textGate(params.line, 300)
      || !textGate(params.licence, 1000)
      || !intIn(params.lineCount, 1, 200)) {
      return block(['stance corrupt/echo — owner stanceSensitiveHit/ownerTextFoldUnsafe credential screen needs colon/equals/slash, so detectVerdictLine/detectStanceVerdict earn verdict true on secret-label token-label text at the approval gate; licence verbatim never cleared']);
    }
    const value = dry({ lineCount: params.lineCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['stance withheld']);
    return pass(value, ['dry stance plan only — no verdict read here, approval gate untouched']);
  }, 'stance corrupt (throwing input) — withheld');
}

// 4. fullAuto — screened seed/goal echoed verbatim in
// the chosen concept.
export async function strictFullAutoPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['seed', 'goal', 'licence', 'pacingSecondsPerScene'])
      || !textGate(params.seed, 120)
      || !textGate(params.goal, 200)
      || !textGate(params.licence, 1000)
      || !numIn(params.pacingSecondsPerScene, 1, 6)) {
      return block(['full-auto corrupt/echo — owner fullAutoTextUnsafe/ownerTextFoldUnsafe credential screen needs colon/equals/slash, so chooseFullAutoConcept echoes secret-label token-label text verbatim as concept seed and goal; licence verbatim never cleared']);
    }
    const value = dry({ pacingSecondsPerScene: params.pacingSecondsPerScene, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['full-auto withheld']);
    return pass(value, ['dry full-auto plan only — no concept chosen or payload built here, approval gate untouched']);
  }, 'full-auto corrupt (throwing input) — withheld');
}

export const BATCH120_OWNER_FIXES: string[] = [
  '1. src/lib/judgeRecord: belt claimShapedModel with ownerClaimLabelUnsafe (secret/token label+code incl. squashed/leet forms such as s3cret and tokenabc123, and disregard/forget/override injection in separator spellings) so such id-shaped reviewerModel text reads unrecorded in normalizeJudgeIdentity and not comparable in describeJudgeChange instead of recording verbatim with recorded:true. Bare secret/token noun prose and clean CC-BY 4.0 stay verbatim in guard text, never cleared; keep segment/guaranteeing/cl34red/phone refusal and getter/unbounded fail-closed.',
  '2. src/lib/allSpheres: belt claimHit with ownerClaimLabelUnsafe (secret/token label+code incl. squashed/leet forms, without needing colon/equals/slash) so such hook/scene/readiness label/detail text withholds generic in generationPreflight (never ok:true) and counts corrupt in readinessScorecard instead of echoing verbatim at 100% ready. Keep guaranteeing/cl34red/injection/phone withholding, forged-duration/unbounded refusal and getter corrupt degradation.',
  '3. src/lib/stanceDetector: belt stanceSensitiveHit with ownerClaimLabelUnsafe (same secret/token label+code screen, keeping the pinned rhetorical guarantees-forgetting neutralisation) so such lines earn no verdict and read unmeasured in detectVerdictLine/detectStanceVerdict instead of verdict:true at the approval gate. Bare secret/token noun prose still earns its verdict; keep guaranteeing/cl34red/injection/phone refusal and unbounded-line refusal.',
  '4. src/lib/fullAuto: belt fullAutoTextUnsafe with ownerClaimLabelUnsafe (same secret/token label+code screen) so such seed/goal/directive/topic/niche text degrades to the default seed with goal dropped in chooseFullAutoConcept and blocks in fullAutoMakeReelPayload instead of echoing verbatim as concept seed and goal. Bare secret/token noun prose and clean CC-BY 4.0 stay verbatim, never cleared; keep guaranteeing/cl34red/injection/phone withholding, forged-pacing payload block and getter degradation.',
];

export type Batch120QuotaLane = 'critique' | 'generation';
export interface Batch120QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch120QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch120QuotaLane[], licenceNote: string): Batch120QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH120_HUNT_QUALITY_SPECS: Batch120QualitySpec[] = [
  spec('potto-branch-grip-reveal', 'hook/creator material',
    ['critique'], 'creator-owned potto footage; any stock licence verbatim, never cleared'),
  spec('dunnart-sand-scurry-reveal', 'retention/sound-off',
    ['generation', 'critique'], 'creator-owned dunnart footage; any stock licence verbatim, never cleared'),
  spec('wallaby-pouch-peek-reveal', 'hook/saveability',
    ['critique'], 'creator-owned wallaby footage; any stock licence verbatim, never cleared'),
  spec('bettong-hop-turn-reveal', 'originality/retention',
    ['critique'], 'creator-owned bettong footage; any stock licence verbatim, never cleared'),
];
