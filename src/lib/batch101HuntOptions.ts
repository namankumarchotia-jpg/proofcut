// Batch 101 hunt part 3 — fresh modules not hunted recently
// (checked IMPLEMENTATION_RAPID_LIST hunt sections + batch76-100
// hunt owner lists: src/lib/briefCrossCheck last hunted batch63,
// src/lib/captionGrammar batch58, src/lib/coherenceLint batch62,
// src/lib/knowledgeBookAggregation batch65; hookGuard/
// scriptAuditGate/clipFinder/stakeIntake are batch100/parallel
// fixes, untouched). Probes in-memory only, fake numbers/phones;
// no network/provider/real store/ledger/media, no binary exec.
// Guards only: owners NOT edited; BATCH101_OWNER_FIXES ranks
// source fixes worst-first. Dry, fail-closed, providerCalls 0,
// publishes false, licence verbatim, approval gate untouched.
// Options NAMES ONLY.
// Probed real defects (evidence in batch101Hunt.test.ts):
// briefCrossCheck: validateMaterialLicence valid:true with
// commercialAllowed for secret/token/guaranteeing/cl34red/
// disregard/forget/override/spelled/digit-script licence prose;
// buildReelDisclosureManifest exports secret handle/title/key
// label, token model, guaranteeing voice name, cl34red
// disclosure and override track note verbatim (disregard
// platform flag IS withheld, honest note); getters throw echoing.
// captionGrammar: captionTextSensitive false, captionAlignment
// score 1 with tokens, deriveCaptionFromSpeech derives it and
// auditCaptionGate passed:true for the set except digit-script
// phone (caught, honest note); captionAlignment unbounded
// (350k-char result); gate getter throws echoing.
// coherenceLint: matchNouns/rankCandidatesByTagOverlap match
// and return the set verbatim in tags/title/extra fields
// (digit-script tags stripped but extra still rides);
// lintBlocksApproval false for a forged report with secret
// reason + year-2999 checkedAt, plainCoherenceReason echoes it;
// rank getter throws echoing.
// knowledgeBookAggregation: aggregationTextBlocked false and
// aggregateDistilledProfiles eligibleForPerNicheEntry:true with
// creators echoing secret/token/guaranteeing/cl34red/override/
// spelled/digit-script labels (disregard/forget blocked, honest
// note); creatorLabel unbounded; profile getter throws echoing.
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
export function sensitiveHit101(text: string): boolean {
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
  && !INVISIBLE.test(v) && !sensitiveHit101(v)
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
const saneStamp = (v: unknown): v is string => {
  if (typeof v !== 'string'
    || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/.test(v)) return false;
  const ms = Date.parse(v);
  return Number.isFinite(ms) && ms >= Date.UTC(2020, 0, 1)
    && ms <= Date.now() + 24 * 60 * 60 * 1000;
};
// 1. briefCrossCheck — screened licence validates commercial,
// manifest exports it verbatim.
export async function strictBriefCrossCheckPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['source', 'creatorCredit', 'licence', 'commercialAllowed', 'creatorHandle', 'title'])
      || !textGate(params.source, 200)
      || !textGate(params.creatorCredit, 200)
      || !textGate(params.licence, 1000)
      || typeof params.commercialAllowed !== 'boolean'
      || !textGate(params.creatorHandle, 100)
      || !textGate(params.title, 200)) {
      return block(['brief cross-check corrupt/echo — owner validates licence prose carrying secret-label token-label guaranteeing leet-cleared disregard forget override injection spelled-phone or digit-script-phone text as commercial-allowed and exports the same class of text verbatim in the disclosure manifest handle title key label model voice name disclosure and track note, and throws echoing on throwing licence or manifest getters']);
    }
    const value = dry({ commercialAllowed: params.commercialAllowed, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['brief cross-check withheld']);
    return pass(value, ['dry brief-cross-check plan only — no licence validated or manifest built here, approval gate untouched']);
  }, 'brief cross-check corrupt (throwing input) — withheld');
}

// 2. captionGrammar — screened caption aligns 1, derives, and
// the caption gate passes it.
export async function strictCaptionGrammarPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['caption', 'voiceoverLine', 'visualDescription', 'durationSec'])
      || !textGate(params.caption, 200)
      || !textGate(params.voiceoverLine, 500)
      || (params.visualDescription !== null && !textGate(params.visualDescription, 500))
      || !numIn(params.durationSec, 0.5, 30)) {
      return block(['caption grammar corrupt/echo — owner reads a caption carrying secret-label token-label guaranteeing leet-cleared disregard forget override injection or spelled-phone text as not sensitive, aligns it at score one with its tokens, derives it from speech and passes it through the caption gate, aligns unbounded text into a huge token result, and throws echoing on a throwing caption getter']);
    }
    const value = dry({ durationSec: params.durationSec, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['caption grammar withheld']);
    return pass(value, ['dry caption-grammar plan only — no caption derived or gate verdict emitted here, approval gate untouched']);
  }, 'caption grammar corrupt (throwing input) — withheld');
}

// 3. coherenceLint — screened nouns/tags match and ride ranked
// candidates; forged future report does not block approval.
export async function strictCoherenceLintPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['noun', 'assetTag', 'reason', 'checkedAt', 'sceneCount'])
      || !textGate(params.noun, 80)
      || !textGate(params.assetTag, 200)
      || !textGate(params.reason, 500)
      || !saneStamp(params.checkedAt)
      || !Number.isInteger(params.sceneCount)
      || (params.sceneCount as number) < 1 || (params.sceneCount as number) > 30) {
      return block(['coherence lint corrupt/echo — owner matches and returns candidate tags title and extra fields carrying secret-label token-label guaranteeing leet-cleared disregard forget override injection spelled-phone or digit-script-phone text verbatim, lets a forged report with a screened reason and a far-future checked-at stamp read as not blocking approval while its plain reason echoes the text, and throws echoing on a throwing candidate getter']);
    }
    const value = dry({ sceneCount: params.sceneCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['coherence lint withheld']);
    return pass(value, ['dry coherence-lint plan only — no candidate ranked or approval verdict emitted here, approval gate untouched']);
  }, 'coherence lint corrupt (throwing input) — withheld');
}

// 4. knowledgeBookAggregation — screened creator labels count
// as eligible per-niche evidence and echo as creators.
export async function strictKnowledgeBookPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['creatorLabel', 'niche', 'captionStyle', 'profileCount'])
      || !textGate(params.creatorLabel, 200)
      || !textGate(params.niche, 60)
      || !textGate(params.captionStyle, 200)
      || !Number.isInteger(params.profileCount)
      || (params.profileCount as number) < 1 || (params.profileCount as number) > 1000) {
      return block(['knowledge book corrupt/echo — owner reads creator labels carrying secret-label token-label guaranteeing leet-cleared override injection spelled-phone or digit-script-phone text as unblocked, counts them toward eligible per-niche evidence and echoes them as creators, returns an unbounded creator label whole, and throws echoing on a throwing profile getter']);
    }
    const value = dry({ profileCount: params.profileCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['knowledge book withheld']);
    return pass(value, ['dry knowledge-book plan only — no profiles aggregated here, approval gate untouched']);
  }, 'knowledge book corrupt (throwing input) — withheld');
}

export const BATCH101_OWNER_FIXES: string[] = [
  '1. src/lib/briefCrossCheck: widen sensitiveTextHit/GUARANTEE_CLAIM/INJECTION_CLAIM the owner-fold way (secret/token labels incl. squashed forms, spelled and digit-script phone, guaranteeing and other guarantee inflections, leet/homoglyph clearance such as cl34red, disregard/forget/override injection) in validateMaterialLicence and every manifest screen so such licence prose never validates commercialAllowed and no handle/title/key-label/model/voice-name/disclosure/track-note field exports it verbatim; snapshot asset/run/disclosure getter-safely so a throwing getter fails closed generic, never echoing.',
  '2. src/lib/captionGrammar (+ proofCard hasUnsafeClaimText it reads): widen captionTextSensitive/captionUnsafeText the same way so a secret/guaranteeing/cl34red/disregard/spelled caption or voice line blocks auditCaptionGate, aligns withheld at score 0 with no tokens, and deriveCaptionFromSpeech/select/object-label reads return nothing for it; bound captionAlignment input length before tokenising instead of returning a huge token result; snapshot gate input getter-safely so a throwing getter blocks generic.',
  '3. src/lib/coherenceLint: widen unsafeText the same way at matchNouns/rankCandidatesByTagOverlap/lintSceneCoherence/plainCoherenceReason so screened nouns/tags/title/reason never match, rank or echo, and strip screened text from every returned candidate field, not only tags/title; make lintBlocksApproval reject a far-future or otherwise implausible checkedAt stamp instead of trusting any parseable date; snapshot candidates/report getter-safely so a throwing getter fails closed generic.',
  '4. src/lib/knowledgeBookAggregation: widen aggregationTextBlocked the same way (secret/token labels, spelled and digit-script phone, guaranteeing, leet clearance, override injection) so such creator/source labels and caption styles are excluded from n, distinctCreators and eligibleForPerNicheEntry and never echo in creators; cap creatorLabel/creatorIdentityKey input length; snapshot profiles getter-safely so a throwing getter excludes generic, never echoing.',
];

export type Batch101QuotaLane = 'critique' | 'generation';
export interface Batch101QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch101QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch101QuotaLane[], licenceNote: string): Batch101QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH101_HUNT_QUALITY_SPECS: Batch101QualitySpec[] = [
  spec('margay-tail-balance-reveal', 'hook/creator material',
    ['critique'], 'creator-owned margay footage; any stock licence verbatim, never cleared'),
  spec('tamandua-claw-hook-reveal', 'retention/sound-off',
    ['generation', 'critique'], 'creator-owned tamandua footage; any stock licence verbatim, never cleared'),
  spec('olm-gill-wave-reveal', 'hook/saveability',
    ['critique'], 'creator-owned olm footage; any stock licence verbatim, never cleared'),
  spec('cacomixtle-ringtail-curl-reveal', 'originality/retention',
    ['critique'], 'creator-owned cacomixtle footage; any stock licence verbatim, never cleared'),
];
