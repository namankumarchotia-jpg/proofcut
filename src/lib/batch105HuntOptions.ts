// Batch 105 hunt (part 3) — fresh/re-hunted modules not hunted
// in batches 95-104 (checked hunt test imports: agencyClients,
// mediaSourcing, composerHandoff and creativeEngine appear in
// none of batch95-104; trendSoundMatch/stockSemanticMatch/
// creatorShotList/inboxTriage are parallel-worker fixes,
// untouched; no batch105 files existed at hunt start). Probes
// in-memory only, fake numbers/phones; no network/provider/
// real store/ledger/media, no binary exec. Guards only:
// owners NOT edited; BATCH105_OWNER_FIXES ranks source fixes
// worst-first. Dry, fail-closed, providerCalls 0, publishes
// false, licence verbatim, approval gate untouched. Options
// NAMES ONLY.
// Probed real defects (evidence in batch105Hunt.test.ts),
// screened set = secret_hunter2 / s3cret / tokenabc123 /
// secret+token label+code / guaranteeing / cl34red /
// disregard+forget+override injection / spelled phone /
// digit-script phone:
// agencyClients (WORST): all but guaranteeing/cl34red/
// digit-script phone validate ok:true verbatim as client
// name/campaign/authorisedBy/note, read authorization
// active, pass the approved-clip export gate ok:true, and
// ride the authorization snapshot and audit CSV verbatim.
// Getter throws echoing. Honest notes: guaranteeing,
// cl34red and digit-script phone ARE refused, forged
// 2999/Feb-31/past expiry and future attestedAt ARE refused.
// mediaSourcing: secret/token labels, cl34red and
// disregard/forget/override ride normalizeLicenceLabel and
// the source/credit/licence provenance line verbatim, and
// fragments (hunter2/tokenabc123/disregard drains cash)
// survive as stock-search keywords. Honest notes:
// guaranteeing/spelled/digit-script phone licence IS
// withheld licence unknown, a forged CC version IS unknown,
// a throwing licence getter fails closed unknown.
// composerHandoff: secret/token labels, cl34red and
// disregard/forget/override normalize verbatim as the
// topic handed into generation and merge verbatim as
// sourceTopic and run-settings musicMood. Honest notes:
// guaranteeing/spelled/digit-script phone topic IS
// withheld empty, overlong topic truncates at 240, a
// throwing runSettings getter returns state untouched.
// creativeEngine: creativeTextUnsafe false for all but
// digit-script phone; the rest (incl. guaranteeing and
// spelled phone) are scored >0, picked as A/B hooks,
// chunked as captions and echoed in the send-trigger line
// verbatim (send line lower-cases). Getter throws echoing.
// Honest notes: digit-script phone IS unsafe/withheld,
// unbounded candidates cap at 3 picks, overlong caption
// chunks withheld empty.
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
export function sensitiveHit105(text: string): boolean {
  const folded = foldDigits(text);
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || SPELLED.test(text)
    || /\b(otp|cvv|password|passwd|api[_-]?key|secret|token|aadhaar|aadhar|pan card|account number|card number|bearer)\b/i.test(text)
    || /(secret|token|password|apikey)/.test(squash(text));
}
const textGate = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max
  && !INVISIBLE.test(v) && !sensitiveHit105(v)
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
const keysOnly = (p: Record<string, unknown>, allowed: string[]): boolean =>
  Reflect.ownKeys(p).every((k) => typeof k === 'string' && allowed.includes(k));
const dry = (extra: Record<string, unknown>): Record<string, unknown> => ({
  ...extra, providerCalls: 0, publishes: false,
  approvalGate: 'human_approval_required', approvalEffect: 'none_advisory_only',
});



// 1. agencyClients — screened identity/authorisation text
// validates, reads active and passes export verbatim.
// expiresAt must be a sane horizon; attestedAt non-future.
export async function strictAgencyClientsPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    const exp = isRec(params) ? params.expiresAt : undefined;
    const att = isRec(params) ? params.attestedAt : undefined;
    const today = new Date().toISOString().slice(0, 10);
    const horizon = new Date(Date.now() + 5 * 366 * 86_400_000)
      .toISOString().slice(0, 10);
    const expOk = typeof exp === 'string'
      && /^\d{4}-\d{2}-\d{2}$/.test(exp) && exp >= today && exp <= horizon;
    const attOk = att === undefined
      || (typeof att === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(att)
        && att >= '2020-01-01' && att <= today);
    if (!isRec(params)
      || !keysOnly(params, ['clientName', 'campaignName', 'authorisedBy', 'note', 'expiresAt', 'attestedAt', 'platformCount'])
      || !textGate(params.clientName, 90)
      || !textGate(params.campaignName, 90)
      || !textGate(params.authorisedBy, 90)
      || !textGate(params.note, 300)
      || !expOk || !attOk
      || !Number.isInteger(params.platformCount)
      || (params.platformCount as number) < 1
      || (params.platformCount as number) > 2) {
      return block(['agency clients corrupt/echo — owner validates a client whose name campaign authoriser or note carries secret-label token-label disregard forget override injection or spelled-phone text verbatim, reads its authorization active, passes the approved export gate and echoes it in the snapshot and audit CSV, and throws echoing on a throwing name or authorization getter; a forged far-future expiry or future attestation blocks']);
    }
    const value = dry({ platformCount: params.platformCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['agency clients withheld']);
    return pass(value, ['dry agency-client plan only — no client recorded, authorization granted or clip exported here, approval gate untouched']);
  }, 'agency clients corrupt (throwing input) — withheld');
}

// 2. mediaSourcing — screened licence/source/credit rides the
// provenance line verbatim; fragments survive as keywords.
export async function strictMediaSourcingPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['visualDescription', 'source', 'licenceLabel', 'creatorCredit', 'keywordCount'])
      || !textGate(params.visualDescription, 500)
      || !textGate(params.source, 200)
      || !textGate(params.licenceLabel, 200)
      || !textGate(params.creatorCredit, 200)
      || !Number.isInteger(params.keywordCount)
      || (params.keywordCount as number) < 1
      || (params.keywordCount as number) > 4) {
      return block(['media sourcing corrupt/echo — owner returns secret-label token-label leet-cleared disregard forget or override injection text verbatim as the normalized licence label and in the source credit licence provenance line, and lets its fragments survive as stock-search keywords']);
    }
    const value = dry({ keywordCount: params.keywordCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['media sourcing withheld']);
    return pass(value, ['dry media-sourcing plan only — no visual searched, licence cleared or provenance asserted here, approval gate untouched']);
  }, 'media sourcing corrupt (throwing input) — withheld');
}

// 3. composerHandoff — screened topic handed into generation
// and merged run-settings verbatim.
export async function strictComposerHandoffPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['topic', 'heldTopic', 'musicMood', 'maxTopicChars'])
      || !textGate(params.topic, 240)
      || !textGate(params.heldTopic, 240)
      || !textGate(params.musicMood, 80)
      || !Number.isInteger(params.maxTopicChars)
      || (params.maxTopicChars as number) < 1
      || (params.maxTopicChars as number) > 240) {
      return block(['composer handoff corrupt/echo — owner normalizes a topic carrying secret-label token-label leet-cleared disregard forget or override injection text verbatim into generation and merges it verbatim as source topic and run-settings mood']);
    }
    const value = dry({ maxTopicChars: params.maxTopicChars, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['composer handoff withheld']);
    return pass(value, ['dry composer-handoff plan only — no topic handed off or generation started here, approval gate untouched']);
  }, 'composer handoff corrupt (throwing input) — withheld');
}

// 4. creativeEngine — screened hook scored, picked, chunked
// and echoed in the send line verbatim.
export async function strictCreativeEnginePlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['hook', 'payoff', 'caption', 'candidateCount', 'sceneCount'])
      || !textGate(params.hook, 300)
      || !textGate(params.payoff, 300)
      || !textGate(params.caption, 500)
      || !Number.isInteger(params.candidateCount)
      || (params.candidateCount as number) < 1
      || (params.candidateCount as number) > 50
      || !Number.isInteger(params.sceneCount)
      || (params.sceneCount as number) < 1
      || (params.sceneCount as number) > 30) {
      return block(['creative engine corrupt/echo — owner reads a hook carrying secret-label token-label guaranteeing leet-cleared disregard forget override injection or spelled-phone text as safe, scores and picks it as an A/B hook, chunks it as captions and echoes it in the send-trigger line verbatim, and throws echoing on a throwing candidate getter']);
    }
    const value = dry({ sceneCount: params.sceneCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['creative engine withheld']);
    return pass(value, ['dry creative-engine plan only — no hook scored, picked or sent here, approval gate untouched']);
  }, 'creative engine corrupt (throwing input) — withheld');
}

export const BATCH105_OWNER_FIXES: string[] = [
  '1. src/lib/agencyClients: widen agencyTextUnsafe the owner-fold way (secret/token labels incl. squashed/leet forms such as secret_hunter2, s3cret and tokenabc123, spelled phone, disregard/forget/override alongside ignore injection) so such name/campaign/authorisedBy/note/revokedBy text never validates, never reads authorization active or passes agencyClipExportGate, and is withheld from authorizationSnapshot and audit CSV cells; snapshot input/authorization getter-safely so a throwing getter fails closed generic, never echoing.',
  '2. src/lib/mediaSourcing: widen sensitiveHit/cleanProvenanceField and the keyword strip the same way so such source/credit/licence text withholds as unknown/licence unknown in normalizeLicenceLabel and formatAssetSourceAndLicence, and no fragment of it (hunter2, tokenabc123, injection words) survives extractVisualSearchKeywords.',
  '3. src/lib/composerHandoff: widen isUnsafeTopic the same way (secret/token labels, leet clearance such as cl34red, disregard/forget/override) so such topics withhold empty and never merge as sourceTopic or known run-settings string fields verbatim into generation.',
  '4. src/lib/creativeEngine: widen creativeTextUnsafe the same way (secret/token labels, guaranteeing and other guarantee inflections, leet clearance, disregard/forget/override, spelled phone) so such hooks score 0 withheld, are never A/B-picked, caption-chunked or echoed in sendTriggerLine; snapshot candidates getter-safely so a throwing getter fails closed generic, never echoing.',
];

export type Batch105QuotaLane = 'critique' | 'generation';
export interface Batch105QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch105QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch105QuotaLane[], licenceNote: string): Batch105QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH105_HUNT_QUALITY_SPECS: Batch105QualitySpec[] = [
  spec('gharial-snout-sweep-reveal', 'hook/creator material',
    ['critique'], 'creator-owned gharial footage; any stock licence verbatim, never cleared'),
  spec('proboscis-nose-sway-reveal', 'retention/sound-off',
    ['generation', 'critique'], 'creator-owned proboscis footage; any stock licence verbatim, never cleared'),
  spec('babirusa-tusk-curve-reveal', 'hook/saveability',
    ['critique'], 'creator-owned babirusa footage; any stock licence verbatim, never cleared'),
  spec('anoa-forest-step-reveal', 'originality/retention',
    ['critique'], 'creator-owned anoa footage; any stock licence verbatim, never cleared'),
];
