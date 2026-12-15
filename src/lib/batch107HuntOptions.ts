// Batch 107 hunt (part C) — fresh modules not hunted in
// batches 95-106 (checked hunt test imports; creatorVisualLane/
// trendCatalogue/microTakesFeed/tasteGuidelines are parallel-
// worker fixes, untouched; no batch107 files existed at hunt
// start). Probes in-memory only, fake numbers/phones; no
// network/provider/real store/ledger/media, no binary exec.
// Guards only: owners NOT edited; BATCH107_OWNER_FIXES ranks
// source fixes worst-first. Dry, fail-closed, providerCalls
// 0, publishes false, licence unknown/verbatim never cleared,
// approval none_advisory_only. Options NAMES ONLY.
// Probed real defects (evidence in batch107Hunt.test.ts),
// screened set = secret_hunter2 / s3cret / tokenabc123 /
// secret+token label+code / guaranteeing / cl34red /
// disregard+forget+override injection / spelled phone /
// digit-script phone (Bengali):
// stockLicenceRecord (WORST): secret/token labels and
// disregard/forget/override ride verbatim as licence (with
// licenceUnknown false), source, creatorCredit and
// provenanceNote. Honest notes: guaranteeing/cl34red/spelled/
// digit-script ARE rejected to licence unknown, commercial
// stays false, a throwing getter drops the pick, overlong
// licence IS unknown.
// sceneCardPreview: all but disregard/forget ride verbatim
// as creatorPlaceholderText, wrapped text and fits:true
// layout lines; getter throws echoing. Honest notes:
// disregard/forget ARE withheld (layout throws generic),
// overlong placeholder IS withheld.
// lintInputs: all but disregard/forget relay verbatim as
// voiceoverLine/onScreenCaption/concreteNouns into lint
// inputs; getter throws echoing. Honest notes:
// disregard/forget ARE withheld, corrupt scene set IS [].
// knowledgeEvidence: all but digit-script phone still mint
// an agreed suggestion n=3 with no audit blocks. Honest
// notes: digit-script phone IS unmeasured, a throwing
// getter IS unmeasured, hardConstraint stays false.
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
export function sensitiveHit107(text: string): boolean {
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
  && !INVISIBLE.test(v) && !sensitiveHit107(v)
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

// 1. stockLicenceRecord — screened licence/source/credit/note
// recorded verbatim with licenceUnknown false.
export async function strictStockLicenceRecordPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['licenceLabel', 'source', 'creatorCredit', 'provenanceNote', 'sceneNumber'])
      || !textGate(params.licenceLabel, 200)
      || !textGate(params.source, 200)
      || !textGate(params.creatorCredit, 200)
      || !textGate(params.provenanceNote, 300)
      || !Number.isInteger(params.sceneNumber)
      || (params.sceneNumber as number) < 1
      || (params.sceneNumber as number) > 10_000) {
      return block(['stock licence record corrupt/echo — owner records a pick whose licence source credit or provenance note carries secret-label token-label or disregard forget override injection text verbatim with licenceUnknown false; licence stays unknown here, never cleared']);
    }
    const value = dry({ sceneNumber: params.sceneNumber, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['stock licence record withheld']);
    return pass(value, ['dry stock-licence plan only — no pick recorded, licence cleared or commercial use allowed here, approval gate untouched']);
  }, 'stock licence record corrupt (throwing input) — withheld');
}

// 2. sceneCardPreview — screened placeholder text carried
// verbatim into preview/wrap/fits layout; getter throws.
export async function strictSceneCardPreviewPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['placeholderText', 'width', 'height'])
      || !textGate(params.placeholderText, 500)
      || !numIn(params.width, 270, 4320)
      || !numIn(params.height, 480, 7680)) {
      return block(['scene card preview corrupt/echo — owner carries placeholder text with secret-label token-label guaranteeing leet-cleared override injection spelled-phone or digit-script-phone verbatim into the text-card preview, wrap and fits layout, and throws echoing on a throwing onFrameText getter']);
    }
    const value = dry({ width: params.width, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['scene card preview withheld']);
    return pass(value, ['dry scene-card plan only — no placeholder laid out or preview rendered here, approval gate untouched']);
  }, 'scene card preview corrupt (throwing input) — withheld');
}

// 3. lintInputs — screened voice/caption/noun text relayed
// verbatim into coherence-lint inputs; getter throws.
export async function strictLintInputsPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['voiceoverLine', 'onScreenCaption', 'concreteNoun', 'sceneCount', 'durationSec'])
      || !textGate(params.voiceoverLine, 2000)
      || !textGate(params.onScreenCaption, 500)
      || !textGate(params.concreteNoun, 100)
      || !Number.isInteger(params.sceneCount)
      || (params.sceneCount as number) < 1
      || (params.sceneCount as number) > 100
      || !numIn(params.durationSec, 0.01, 600)) {
      return block(['lint inputs corrupt/echo — owner relays scene voiceover caption or concrete-noun text carrying secret-label token-label guaranteeing leet-cleared override injection spelled-phone or digit-script-phone verbatim into coherence-lint inputs, and throws echoing on a throwing scenes getter']);
    }
    const value = dry({ sceneCount: params.sceneCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['lint inputs withheld']);
    return pass(value, ['dry lint-input plan only — no scene linted or verdict issued here, approval gate untouched']);
  }, 'lint inputs corrupt (throwing input) — withheld');
}

// 4. knowledgeEvidence — screened entry text still mints an
// agreed suggestion sample size.
export async function strictKnowledgeEvidencePlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['name', 'provenance', 'keyword', 'sampleN'])
      || !textGate(params.name, 500)
      || !textGate(params.provenance, 2000)
      || !textGate(params.keyword, 120)
      || !Number.isInteger(params.sampleN)
      || (params.sampleN as number) < 1
      || (params.sampleN as number) > 9) {
      return block(['knowledge evidence corrupt/echo — owner accepts an entry whose name provenance or keyword carries secret-label token-label guaranteeing leet-cleared disregard forget override injection or spelled-phone text and still mints an agreed suggestion sample size with no blocks']);
    }
    const value = dry({ sampleN: params.sampleN, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['knowledge evidence withheld']);
    return pass(value, ['dry knowledge-evidence plan only — no rule promoted, sample verified or constraint granted here, approval gate untouched']);
  }, 'knowledge evidence corrupt (throwing input) — withheld');
}

export const BATCH107_OWNER_FIXES: string[] = [
  '1. src/lib/stockLicenceRecord: widen unsafeLicenceLabel/cleanProvenanceField/safeProvenanceNote (SECRET_LABEL and INJECTION_LABEL) the owner-fold way (secret/token labels incl. squashed/leet forms such as secret_hunter2, s3cret and tokenabc123 without needing a colon or equals sign, disregard/forget/override alongside ignore injection) so such licence/source/creatorCredit/provenanceNote text rejects to licence unknown with source/credit null and a generic note, never recorded verbatim with licenceUnknown:false.',
  '2. src/lib/sceneCardPreview: widen previewTextBlocked the same way (secret/token labels incl. squashed/leet, guaranteeing and other guarantee inflections, leet clearance such as cl34red, override alongside disregard/forget, spelled phone, digit-script phone folded to ASCII) so such placeholder/hook-card text is withheld whole and never carried verbatim into resolveSceneCardPreview, wrapCreatorPlaceholderText or a fits:true creatorPlaceholderPreviewState; snapshot scene/placeholder/params getter-safely so a throwing getter fails closed generic, never echoing.',
  '3. src/lib/lintInputs: widen lintTextBlocked the same way (secret/token labels incl. squashed/leet, guaranteeing, leet clearance, override alongside disregard/forget, spelled phone, digit-script phone) so such voiceoverLine/onScreenCaption/concreteNouns/assetTags/eyes/recipe text is withheld and never relayed verbatim into coherence-lint inputs; snapshot src/scenes getter-safely so a throwing getter fails closed to [] unmeasured generic, never echoing.',
  '4. src/lib/knowledgeEvidence: widen knowledgeTextUnsafe the same way (secret/token labels incl. squashed/leet, guaranteeing, leet clearance, disregard/forget/override alongside ignore, spelled phone) so such name/keyword/provenance text blocks the audit and reads unmeasured, never minting an agreed suggestion n from a screened entry.',
];

export type Batch107QuotaLane = 'critique' | 'generation';
export interface Batch107QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch107QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch107QuotaLane[], licenceNote: string): Batch107QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH107_HUNT_QUALITY_SPECS: Batch107QualitySpec[] = [
  spec('fossa-shoulder-prowl-reveal', 'hook/creator material',
    ['critique'], 'creator-owned fossa footage; any stock licence verbatim, never cleared'),
  spec('bilby-ear-twitch-reveal', 'retention/sound-off',
    ['generation', 'critique'], 'creator-owned bilby footage; any stock licence verbatim, never cleared'),
  spec('bandicoot-nose-sniff-reveal', 'hook/saveability',
    ['critique'], 'creator-owned bandicoot footage; any stock licence verbatim, never cleared'),
  spec('wombat-burrow-turn-reveal', 'originality/retention',
    ['critique'], 'creator-owned wombat footage; any stock licence verbatim, never cleared'),
];
