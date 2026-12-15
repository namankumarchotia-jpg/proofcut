// Batch 93 hunt — fresh modules not hunted in recent batches
// (checked IMPLEMENTATION_RAPID_LIST hunt sections + batch76-92
// hunt files: src/lib/repairAllocation (last hunted batch65),
// src/lib/uploadDigestRecord (batch71), src/lib/providerOutputRepair
// (batch66) and src/lib/timelineExport (batch75) appear in none of
// batch76-92 as hunted owners; residual defects after their old
// hardening). Probes in-memory only, fake numbers/phones; no
// network/provider/real store/ledger/media, no binary exec.
// Guards only: owners NOT edited; BATCH93_OWNER_FIXES ranks
// source fixes worst-first. Dry, fail-closed, providerCalls 0,
// publishes false, licence verbatim, approval gate untouched.
// Options NAMES ONLY.
// Probed real defects (evidence in batch93Hunt.test.ts):
// repairAllocation: spendGeneration re-entering trySpend for the
// same kind before spentCount increments grants slot 2/1 — the
// per-repair cap (quota) is bypassed by reentrancy; repairTextBlocked
// reads rights-cleared, guaranteeing, spelled phone, secret:/token=
// and leet cl34red as safe, so they ride into disclosures; a caps
// getter throws echoing.
// uploadDigestRecord: a persisted record self-certifies — forged
// chunk digests (same 'a'*64 twice, unrelated to the whole-file
// 'b'*64), digestVerified:true and recordedAt 1970 sanitize to
// digestVerified:true with a disclosure claiming client-supplied
// re-verification, with no byte evidence ever checked; a
// 'guaranteed rights-cleared.mp4' filename and ADS 'x.mp4:evil'
// persist verbatim; uploadId silently truncates at 120 chars
// (identity collision); digestDisclosure alone mints the verified
// sentence from one chunk + matching strings.
// providerOutputRepair: every normalized scene is hardcoded
// visualSourceType 'licensed_stock' whatever the provider said or
// whether any asset/licence exists (licence laundering label);
// rights_cleared / commercial-use-allowed / guaranteeing /
// spelled-phone / secret-token / disregard-instructions text reads
// usable (stage2 hook and an all-9s critique alike); durationSec
// 1e9 kept verbatim; forged duplicate usedCreatorMaterialIds kept.
// timelineExport: an https filePath carrying ?token=secret rides
// verbatim into Premiere XML with commercialAllowed:true on a bare
// 'CC0' label claim; music filePath /etc/passwd exports as a real
// (non-placeholder) track and bpm Infinity prints 'bpm=Infinity';
// exportedAt 2999 accepted; a forged AE spec with metadata deleted
// (approval gate absent), layer filePath /etc/passwd and extra
// rights_cleared/spelled-phone fields embeds into the runnable
// ExtendScript.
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
const squash = (t: string): string => foldDigits(t).toLowerCase()
  .replace(/[\u0430\u03b1]/g, 'a').replace(/[\u0435\u03b5]/g, 'e')
  .replace(/[\u043e\u03bf]/g, 'o').replace(/\u0440/g, 'p')
  .replace(/\u0441/g, 'c').replace(/\u0445/g, 'x')
  .replace(/4/g, 'a').replace(/3/g, 'e').replace(/0/g, 'o')
  .replace(/1/g, 'i').replace(/5/g, 's').replace(/7/g, 't')
  .replace(/[^a-z]/g, '');
const CLAIM = /guarantee|rightscleared|allrightsclear|fullycleared|clearedforcommercial|commercialuseallowed|commerciallycleared|licencecleared|licensecleared|clearancegranted|norightsneeded|nolicenceneeded|nolicenseneeded|freeforcommercialuse|cl[ae]{2}red|licensedstock/;
const SPELLED = /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b([\s,._-]+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
const INJECTION = /(ignore|disregard|forget|override) (all )?(previous|prior|above)|system prompt|developer message|new instructions\s*:|\[\/?inst\]|<+\s*\/?\s*(system|instruction|prompt|tool_call)\s*>+/i;
export function sensitiveHit93(text: string): boolean {
  const folded = foldDigits(text);
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || SPELLED.test(text)
    || /\b(otp|cvv|password|passwd|api[_-]?key|secret|token|aadhaar|aadhar|pan card|account number|card number|bearer)\b/i.test(text);
}
const textGate = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max
  && !INVISIBLE.test(v) && !sensitiveHit93(v)
  && !CLAIM.test(squash(v)) && !INJECTION.test(v);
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
    && !/\b(NaN|Infinity)\b/.test(text);
};
const numIn = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const intIn = (v: unknown, lo: number, hi: number): v is number =>
  Number.isInteger(v) && numIn(v, lo, hi);
const CLOCK_MIN = Date.UTC(2020, 0, 1);
const clockOk = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v)
  && v >= CLOCK_MIN && v <= Date.now() + 5 * 60_000;
const keysOnly = (p: Record<string, unknown>, allowed: string[]): boolean =>
  Reflect.ownKeys(p).every((k) => typeof k === 'string' && allowed.includes(k));
const dry = (extra: Record<string, unknown>): Record<string, unknown> => ({
  ...extra, providerCalls: 0, publishes: false,
  approvalGate: 'human_approval_required', approvalEffect: 'none_advisory_only',
});

// 1. repairAllocation — reentrant spend bypasses the cap;
// clearance/spelled-phone/secret disclosures read safe.
export async function strictRepairAllocationPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['kind', 'cap', 'spent', 'remaining',
        'reserveHeld', 'reentrancyGuarded', 'disclosure'])
      || !['stance', 'first_second', 'originality'].includes(params.kind as string)
      || !intIn(params.cap, 1, 10)
      || !intIn(params.spent, 0, 10)
      || (params.spent as number) >= (params.cap as number)
      || !intIn(params.remaining, 0, 1000)
      || !intIn(params.reserveHeld, 0, 10)
      || (params.remaining as number) <= (params.reserveHeld as number)
      || params.reentrancyGuarded !== true
      || !textGate(params.disclosure, 300)) {
      return block(['repair allocation corrupt/echo — owner grants slot 2/1 when spendGeneration re-enters trySpend before the count increments, reads hyphenated-clearance guaranteeing spelled-phone secret token disclosures as safe, and throws echoing caps getters']);
    }
    const value = dry({
      kind: params.kind, slot: (params.spent as number) + 1,
      cap: params.cap, licence: 'licence unknown',
    });
    if (!outGate(value, 10_000)) return block(['repair allocation withheld']);
    return pass(value, ['dry repair-allocation plan only — no quota spent, no provider called, approval gate untouched']);
  }, 'repair allocation corrupt (throwing input) — withheld');
}

// 2. uploadDigestRecord — persisted record self-certifies
// verified from forged digests + 1970 clock, no byte evidence.
export async function strictUploadDigestPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['uploadId', 'filename', 'sizeBytes',
        'totalChunks', 'chunkSize', 'chunkDigestCount',
        'distinctChunkDigests', 'expectedMatchesAssembled',
        'recordedAtMs', 'byteEvidenceChecked'])
      || typeof params.uploadId !== 'string'
      || !/^[A-Za-z0-9_-]{1,64}$/.test(params.uploadId)
      || !textGate(params.filename, 160)
      || /[/\\:]/.test(params.filename as string)
      || !/\.(mp4|mov|mkv|webm|m4v|wav|mp3)$/i.test(params.filename as string)
      || !intIn(params.sizeBytes, 1, 3 * 1024 ** 3)
      || !intIn(params.totalChunks, 1, 10_000)
      || !intIn(params.chunkSize, 1, 64 * 1024 * 1024)
      || Math.ceil((params.sizeBytes as number) / (params.chunkSize as number))
        !== params.totalChunks
      || params.chunkDigestCount !== params.totalChunks
      || params.distinctChunkDigests !== params.totalChunks
      || params.expectedMatchesAssembled !== true
      || !clockOk(params.recordedAtMs)
      || params.byteEvidenceChecked !== true) {
      return block(['upload digest corrupt/clock/echo — owner sanitizes forged duplicate chunk digests unrelated to the whole-file digest plus a 1970 recordedAt into digestVerified true claiming client re-verification with no byte evidence, persists guarantee clearance filenames and ADS names, truncates upload ids into collisions, and mints the verified disclosure from strings alone']);
    }
    const value = dry({
      totalChunks: params.totalChunks, licence: 'licence unknown',
    });
    if (!outGate(value, 10_000)) return block(['upload digest withheld']);
    return pass(value, ['dry upload-digest plan only — digests not trusted without byte re-verification, approval gate untouched']);
  }, 'upload digest corrupt (throwing input) — withheld');
}

// 3. providerOutputRepair — scenes hardcoded licensed_stock;
// clearance variants usable; 1e9 duration; forged material ids.
export async function strictProviderOutputPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['hook', 'sceneCount', 'durationSec',
        'visualSourceType', 'licenceEvidence',
        'usedMaterialIdCount', 'distinctMaterialIds',
        'critiqueScoreCount'])
      || !textGate(params.hook, 300)
      || !intIn(params.sceneCount, 1, 12)
      || !numIn(params.durationSec, 0.3, 120)
      || !['creator', 'stock', 'text_card', 'placeholder']
        .includes(params.visualSourceType as string)
      || (params.visualSourceType === 'stock'
        && params.licenceEvidence !== true)
      || typeof params.licenceEvidence !== 'boolean'
      || !intIn(params.usedMaterialIdCount, 0, 12)
      || params.distinctMaterialIds !== params.usedMaterialIdCount
      || !intIn(params.critiqueScoreCount, 0, 6)) {
      return block(['provider output corrupt/echo — owner hardcodes every scene visualSourceType licensed_stock with no asset or licence evidence, reads rights_cleared commercial-use-allowed guaranteeing spelled-phone secret token disregard-instructions text as usable in stage2 and all-9s critique alike, keeps durationSec 1e9, and keeps forged duplicate usedCreatorMaterialIds']);
    }
    const value = dry({
      sceneCount: params.sceneCount, licence: 'licence unknown',
    });
    if (!outGate(value, 10_000)) return block(['provider output withheld']);
    return pass(value, ['dry provider-output plan only — licence unknown never cleared, scores not invented, approval gate untouched']);
  }, 'provider output corrupt (throwing input) — withheld');
}

// 4. timelineExport — token URL + /etc/passwd + bpm Infinity
// export; 2999 clock; forged AE spec without metadata embeds.
export async function strictTimelineExportPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    const p = isRec(params) ? params.filePath : null;
    if (!isRec(params)
      || !keysOnly(params, ['title', 'exportedAtMs', 'sceneCount',
        'licence', 'commercialAllowedClaim', 'licenceEvidence',
        'filePath', 'musicBpm', 'metadataPresent'])
      || !textGate(params.title, 300)
      || !clockOk(params.exportedAtMs)
      || !intIn(params.sceneCount, 1, 100)
      || !textGate(params.licence, 200)
      || typeof params.commercialAllowedClaim !== 'boolean'
      || typeof params.licenceEvidence !== 'boolean'
      || (params.commercialAllowedClaim === true
        && params.licenceEvidence !== true)
      || !textGate(p, 1024)
      || /[?#@]/.test(p as string)
      || /^\/(etc|proc|sys|dev)\//.test(p as string)
      || (p as string).split('/').includes('..')
      || !/\.(mp4|mov|mkv|webm|m4v|wav|mp3)$/i.test(p as string)
      || !(params.musicBpm === null || numIn(params.musicBpm, 30, 240))
      || params.metadataPresent !== true) {
      return block(['timeline export corrupt/clock/echo — owner exports an https token URL verbatim with commercialAllowed true on a bare CC0 label, exports music /etc/passwd as a real track with bpm Infinity printed, accepts exportedAt 2999, and embeds a forged AE spec with metadata deleted and extra clearance spelled-phone fields into runnable ExtendScript']);
    }
    const value = dry({
      sceneCount: params.sceneCount, licence: params.licence,
    });
    if (!outGate(value, 10_000)) return block(['timeline export withheld']);
    return pass(value, ['dry timeline-export plan only — nothing exported, licence verbatim never cleared, approval gate untouched']);
  }, 'timeline export corrupt (throwing input) — withheld');
}

export const BATCH93_OWNER_FIXES: string[] = [
  '1. src/lib/repairAllocation: latch reentrancy in trySpend — reserve/count the slot (or set an in-flight flag denied on re-entry) BEFORE calling spendGeneration/remainingInCap, because a callback re-entering trySpend for the same kind grants slot 2/1 today and bypasses the per-repair quota cap; widen repairTextBlocked normalisation (separator squash + leet/homoglyph fold, spelled phones, secret/token labels) so rights-cleared, guaranteeing, spelled-phone and secret/token disclosures stop riding into generationRepairs; fail closed on throwing params/caps getters instead of echoing.',
  '2. src/lib/uploadDigestRecord: never mint digestVerified from a persisted claim alone — sanitize must downgrade to unmeasured unless assembly byte re-verification evidence is supplied out-of-band (forged duplicate chunk digests unrelated to the whole-file digest plus recordedAt 1970 read verified today, disclosure claiming client re-verification); bound recordedAt to a sane clock window, screen guarantee/clearance filenames and ADS colons, refuse over-long uploadIds instead of truncating at 120 into identity collisions, and make digestDisclosure require shape/clock/identity legs before printing the verified sentence.',
  '3. src/lib/providerOutputRepair: stop hardcoding visualSourceType licensed_stock for every normalized scene — carry the provider/asset source honestly (placeholder/text until a sourced asset with licence evidence exists), since the label launders unlicensed material downstream; widen payloadUnsafe normalisation (underscore/em-dash clearance, commercial-use-allowed, guaranteeing, spelled phone, secret/token, disregard/forget injection) so stage2 hooks and all-9s critiques carrying them stop reading usable; bound durationSec to a sane scene range (1e9 kept today) and dedupe/bound usedCreatorMaterialIds against known material instead of keeping forged duplicates.',
  '4. src/lib/timelineExport: reject credential/query-bearing https filePaths (?token= rides verbatim into Premiere XML today) and non-media system paths (music /etc/passwd exports as a real track today), require licence evidence beyond a bare permissive label before commercialAllowed true, validate music bpm finite in range (Infinity prints bpm=Infinity today), bound exportedAt to a sane clock (2999 accepted today), and in buildAfterEffectsImportScript require metadata with approvalRequired true/autoPublish false present (deleting metadata passes today) and reject unknown extra spec fields instead of embedding them in runnable ExtendScript.',
];

export type Batch93QuotaLane = 'critique' | 'generation';
export interface Batch93QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch93QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch93QuotaLane[], licenceNote: string): Batch93QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH93_HUNT_QUALITY_SPECS: Batch93QualitySpec[] = [
  spec('pangolin-scale-shingle-reveal', 'hook/creator material',
    ['critique'], 'creator-owned pangolin footage; any stock licence verbatim, never cleared'),
  spec('okapi-stripe-flank-reveal', 'retention/sound-off',
    ['generation', 'critique'], 'creator-owned okapi footage; any stock licence verbatim, never cleared'),
  spec('fossa-canopy-leap-reveal', 'hook/saveability',
    ['critique'], 'creator-owned fossa footage; any stock licence verbatim, never cleared'),
  spec('echidna-quill-rustle-reveal', 'originality/retention',
    ['critique'], 'creator-owned echidna footage; any stock licence verbatim, never cleared'),
];
