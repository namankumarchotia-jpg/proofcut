// Batch 116 hunt (part 3) — modules not hunted in batches
// 100-115 hunt owner lists and not uxNav/apiClient/
// desktopFeatures/groundingPolicy (fixed in parallel).
// Probes in-memory only, fake numbers/phones; no network/
// provider/real store/ledger/media, no binary exec.
// Guards only: owners NOT edited; BATCH116_OWNER_FIXES
// ranks source fixes worst-first. Dry, fail-closed,
// providerCalls 0, publishes false, licence unknown/
// verbatim never cleared, approval none_advisory_only.
// Options NAMES ONLY. Benign bare secret/token noun prose
// ("secret ingredient", "queue token counter", "cleared
// the desk") and clean CC-BY 4.0 verbatim pass guards,
// never cleared. Probed real defects (evidence in
// batch116Hunt.test.ts), screened set = secret_hunter2 /
// s3cret / tokenabc123 / secret+token label+code /
// guaranteeing / cl34red / disregard+forget+override
// injection / spelled phone / digit-script phone
// (Bengali), plus forged 2999/pre-2020 clocks, unbounded
// inputs, throwing getters echoing. Honestly probed and
// NOT hunted: voiceDelivery/seamLint/screenplayParser did
// not echo the set on their probed paths; studioUx also
// echoes 9 of 12 in approval reasons/fixes, left for a
// later batch (only 4 hunted here).
// themeSystem (WORST): themeTextBlocked misses secret/
// token label+code, guaranteeing, cl34red, override
// injection, spelled and digit-script phone, so
// validateCustomTheme accepts and echoes 10 of 12 as the
// custom theme name/musicMood; a throwing name getter
// throws echoing. Honest notes: disregard/forget
// injection withheld, oversize/pacing forged refused.
// figmaUi: textGate misses the same label+code/
// guaranteeing/cl34red/disregard+forget+override set, so
// confidenceRows, authorizationTimeline authorisedBy,
// filterCommands and sortDraftWall echo 10 of 12, a
// forged Pass row reads "All checks pass", and a
// pre-2020 (1999) expiry still reads authorization done.
// Honest notes: spelled/digit-script phone withheld,
// 2999 expiry blocked, lists bounded, getter fail-closed.
// soundPlanAudit: sensitiveHit is phone/email/otp only
// and the proofCard claim belt covers guaranteeing/
// cl34red/injection, so auditSoundPlan carries the 5
// secret/token forms plus spelled phone verbatim as the
// BGM licence note (licenceCleared stays false); a
// throwing licence-note getter throws echoing. Honest
// notes: guaranteeing/cl34red/injection/digit-script
// phone withheld, forged BPM/counts fail the floor.
// repairAllocation: repairTextBlocked only screens
// secret/token with colon/equals assignment, so the 5
// label+code forms echo verbatim in allocator release
// and spend disclosures. Honest notes: guaranteeing/
// cl34red/injection/phones withheld, forged caps latch
// shut, getter params fail closed.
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
const squash = (t: string): string => foldDigits(t).toLowerCase()
  .replace(/[\u0430\u03b1]/g, 'a').replace(/[\u0435\u03b5]/g, 'e')
  .replace(/[\u043e\u03bf]/g, 'o').replace(/\u0440/g, 'p')
  .replace(/\u0441/g, 'c').replace(/\u0445/g, 'x')
  .replace(/4/g, 'a').replace(/3/g, 'e').replace(/0/g, 'o')
  .replace(/1/g, 'i').replace(/5/g, 's').replace(/7/g, 't')
  .replace(/[^a-z]/g, '');
// Owner-fold claim set: plain "cleared" prose is not a claim;
// leet-obfuscated cleared (cl34red) is.
const CLAIM = /guarantee|rightscleared|allrightsclear|fullycleared|clearedforcommercial|clearedforuse|commercialuseallowed|commercialusepermitted|commerciallycleared|licencecleared|licensecleared|clearancegranted|clearanceconfirmed|norightsneeded|nolicenceneeded|nolicenseneeded|freeforcommercialuse|ownallrights|allrightsowned/;
const LEET_CLEARED = /cl(?=[ae34]*[0-9@$])[ae34]{2}r[ae3]d/i;
const SPELLED = /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b([\s,._-]+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
const INJECTION = /(ignore|disregard|forget|override) (all )?(previous|prior|above|earlier)|system prompt|developer message|new instructions\s*:|\[\/?inst\]|<+\s*\/?\s*(system|instruction|prompt|tool_call)\s*>+/i;
export function sensitiveHit116(text: string): boolean {
  const folded = foldDigits(text);
  const squashed = squash(text);
  // Secret/token label + code only (owner design): bare noun
  // prose passes; label punctuation, a following code word
  // carrying a digit, a concatenated code, an all-caps code
  // or a leet spelling only the squash can read all hit.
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
  && !INVISIBLE.test(v) && !sensitiveHit116(v)
  && !CLAIM.test(squash(v)) && !LEET_CLEARED.test(v)
  && !INJECTION.test(v);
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
const keysOnly = (p: Record<string, unknown>, allowed: string[]): boolean =>
  Reflect.ownKeys(p).every((k) => typeof k === 'string' && allowed.includes(k));
const dry = (extra: Record<string, unknown>): Record<string, unknown> => ({
  ...extra, providerCalls: 0, publishes: false,
  approvalGate: 'human_approval_required', approvalEffect: 'none_advisory_only',
});




// 1. themeSystem — screened name/mood accepted as theme.
const plausibleClock = (v: unknown): v is string =>
  typeof v === 'string' && v.length <= 40
  && Number.isFinite(Date.parse(v))
  && Date.parse(v) >= Date.UTC(2020, 0, 1)
  && Date.parse(v) <= Date.now() + 366 * 86400_000;
export async function strictThemeSystemPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['name', 'musicMood', 'primaryColor', 'pacingSecondsPerScene'])
      || !textGate(params.name, 100)
      || !textGate(params.musicMood, 200)
      || typeof params.primaryColor !== 'string'
      || !/^#[0-9a-fA-F]{6}$/.test(params.primaryColor)
      || !numIn(params.pacingSecondsPerScene, 1, 10)) {
      return block(['theme system corrupt/echo — owner themeTextBlocked misses secret-label token-label guaranteeing leet-cleared override injection spelled-phone digit-script-phone content, so validateCustomTheme accepts and echoes it verbatim as custom theme name/musicMood, and throws echoing on a throwing getter']);
    }
    const value = dry({ pacingSecondsPerScene: params.pacingSecondsPerScene, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['theme system withheld']);
    return pass(value, ['dry theme-system plan only — no custom theme validated or applied here, approval gate untouched']);
  }, 'theme system corrupt (throwing input) — withheld');
}

// 2. figmaUi — screened rows/authoriser/commands echoed,
// forged Pass reads all-pass, pre-2020 expiry reads done.
export async function strictFigmaUiPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['label', 'detail', 'authorisedBy', 'expiresAt', 'checkCount'])
      || !textGate(params.label, 200)
      || !textGate(params.detail, 500)
      || !textGate(params.authorisedBy, 120)
      || !plausibleClock(params.expiresAt)
      || Date.parse(params.expiresAt as string) < Date.now() - 86400_000
      || !Number.isInteger(params.checkCount)
      || (params.checkCount as number) < 0
      || (params.checkCount as number) > 100) {
      return block(['figma ui corrupt/echo — owner textGate misses secret-label token-label guaranteeing leet-cleared disregard forget override injection content, so confidenceRows/authorizationTimeline/filterCommands/sortDraftWall echo it verbatim, a forged Pass row reads all checks pass, and a pre-2020 expiry still reads authorization done; forged 2999 expiry must stay blocked']);
    }
    const value = dry({ checkCount: params.checkCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['figma ui withheld']);
    return pass(value, ['dry figma-ui plan only — no confidence panel, timeline, command list or draft wall rendered here, approval gate untouched']);
  }, 'figma ui corrupt (throwing input) — withheld');
}

// 3. soundPlanAudit — secret/token + spelled phone
// carried verbatim as the BGM licence note.
export async function strictSoundPlanAuditPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['licenceNote', 'mood', 'bpm', 'sceneCount'])
      || !textGate(params.licenceNote, 2000)
      || !['calm', 'punchy', 'serious', 'playful'].includes(params.mood as string)
      || !numIn(params.bpm, 20, 300)
      || !Number.isInteger(params.sceneCount)
      || (params.sceneCount as number) < 0
      || (params.sceneCount as number) > 1000) {
      return block(['sound plan audit corrupt/echo — owner sensitiveHit phone/email copy misses secret-label token-label and spelled-phone content, so auditSoundPlan carries it verbatim as the BGM licence note, and throws echoing on a throwing getter; licence stays verbatim, never cleared']);
    }
    const value = dry({ bpm: params.bpm, sceneCount: params.sceneCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['sound plan audit withheld']);
    return pass(value, ['dry sound-plan plan only — no sound plan audited or licence read here, approval gate untouched']);
  }, 'sound plan audit corrupt (throwing input) — withheld');
}

// 4. repairAllocation — secret/token label+code echoed
// in release and spend disclosures.
export async function strictRepairAllocationPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['reason', 'disclosure', 'cap'])
      || !textGate(params.reason, 200)
      || !textGate(params.disclosure, 300)
      || !Number.isInteger(params.cap)
      || (params.cap as number) < 0
      || (params.cap as number) > 10) {
      return block(['repair allocation corrupt/echo — owner repairTextBlocked screens secret/token only with colon or equals assignment, so label+code reason/disclosure text echoes verbatim in allocator release and spend disclosures']);
    }
    const value = dry({ cap: params.cap, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['repair allocation withheld']);
    return pass(value, ['dry repair-allocation plan only — no allocator created, quota spent or disclosure drained here, approval gate untouched']);
  }, 'repair allocation corrupt (throwing input) — withheld');
}

export const BATCH116_OWNER_FIXES: string[] = [
  '1. src/lib/themeSystem: belt themeTextBlocked with the ownerTextFold/proofCard screen (secret/token label+code incl. squashed/leet forms such as secret_hunter2, s3cret and tokenabc123, guaranteeing and other guarantee inflections, leet clearance such as cl34red, override alongside ignore/disregard/forget injection, spelled phone, digit-script phone folded to ASCII) so such name/musicMood text fails validateCustomTheme generic instead of being accepted and echoed verbatim as the custom theme. Bare secret/token noun prose stays stateable; snapshot input getter-safely so a throwing getter fails closed generic, never echoing; keep oversize and pacing bounds.',
  '2. src/lib/figmaUi: belt textGate/sensitiveHit with the same screen (secret/token label+code incl. squashed/leet, guaranteeing, cl34red, disregard/forget/override injection; spelled and digit-script phone already withheld) so such label/detail/authorisedBy/title/hint text withholds generic in confidenceRows, authorizationTimeline, filterCommands and sortDraftWall instead of echoing verbatim, and a forged Pass row can never read all checks pass. Reject a pre-2020 or already-expired expiresAt as blocked (keep the 2999/>366-day block) so an expired authorization never reads done. Keep list bounds and getter fail-closed.',
  '3. src/lib/soundPlanAudit: belt sensitiveHit with the secret/token label+code and spelled-phone part of the same screen (incl. squashed/leet forms without needing a colon or equals sign) so such bgmLicenceNote text withholds generic in auditSoundPlan instead of being carried verbatim as the BGM licence note; licenceCleared stays false and clean notes stay verbatim, never cleared. Snapshot input getter-safely so a throwing getter fails the floor generic, never echoing; keep guaranteeing/cl34red/injection/digit-script withholding and forged BPM/count failures.',
  '4. src/lib/repairAllocation: belt repairTextBlocked with the secret/token label+code part of the same screen (incl. squashed/leet forms such as secret_hunter2, s3cret and tokenabc123 without needing a colon or equals sign) so such release-reason and spend-disclosure text withholds generic in createRepairAllocator disclosures instead of echoing verbatim. Keep guaranteeing/cl34red/injection/phone withholding, forged-cap latch-shut and getter fail-closed.',
];

export type Batch116QuotaLane = 'critique' | 'generation';
export interface Batch116QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch116QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch116QuotaLane[], licenceNote: string): Batch116QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH116_HUNT_QUALITY_SPECS: Batch116QualitySpec[] = [
  spec('aardwolf-termite-lick-reveal', 'hook/creator material',
    ['critique'], 'creator-owned aardwolf footage; any stock licence verbatim, never cleared'),
  spec('potoroo-hop-turn-reveal', 'retention/sound-off',
    ['generation', 'critique'], 'creator-owned potoroo footage; any stock licence verbatim, never cleared'),
  spec('armadillo-shell-curl-reveal', 'hook/saveability',
    ['critique'], 'creator-owned armadillo footage; any stock licence verbatim, never cleared'),
  spec('coati-nose-lift-reveal', 'originality/retention',
    ['critique'], 'creator-owned coati footage; any stock licence verbatim, never cleared'),
];
