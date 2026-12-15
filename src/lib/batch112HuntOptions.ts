// Batch 112 hunt (part 3) — fresh modules never hunted
// before (checked batch*Hunt.test.ts imports batches
// 56-111; none of uploadReel/editPlan/runAssetReferences/
// goldenSet touched; no src/lib batch112 files existed at
// hunt start). Probes in-memory only, fake numbers/phones;
// no network/provider/real store/ledger/media, no binary
// exec. Guards only: owners NOT edited;
// BATCH112_OWNER_FIXES ranks source fixes worst-first. Dry,
// fail-closed, providerCalls 0, publishes false, licence
// unknown/verbatim never cleared, approval none_advisory_
// only. Options NAMES ONLY. Benign bare secret/token noun
// prose ("secret ingredient", "queue token counter",
// "cleared the desk") and clean CC-BY 4.0 verbatim pass
// guards, never cleared. Probed real defects (evidence in
// batch112Hunt.test.ts), screened set = secret_hunter2 /
// s3cret / tokenabc123 / secret+token label+code /
// guaranteeing / cl34red / disregard+forget+override
// injection / spelled phone / digit-script phone (Bengali),
// plus forged 2999 clocks, unbounded inputs, throwing
// getters echoing:
// eyesAndEars (WORST): sanitizeEyesAndEarsText echoes all
// but disregard/forget verbatim, so screened observedFact
// text reaches eyesAndEarsSummaryForCritique (the critique
// prompt) verbatim; a forged analyzedAt in 2999 still
// counts as real evidence; 5000 citations mint a ~205k-char
// summary unbounded; a throwing scoreCitations getter
// throws echoing. Honest note: disregard/forget withheld.
// processPanel: redactSecrets/sanitizeProcessText echo the
// whole set verbatim into shaped event narration/stage
// label/provider/model (persisted + poll payload) and log
// lines; throwing narration getter throws echoing. Honest
// notes: forged 2999 stamp degrades to at=0, log bounded
// at 1000 events.
// audioHookEvidence: older unsafeEvidenceText copy misses
// secret/token label+code, guaranteeing, cl34red,
// disregard/forget/override and spelled phone, so
// sanitizeAudioHookEvidence stores them verbatim as
// method/disclosure/loudness source in persisted evidence.
// Honest notes: digit-script phone withheld, 2999
// measuredAt drops the record, getter drops it.
// beatSnappedRecut: scene-id screen is phone-like only, so
// all but the digit-script phone validate ok+applyable as
// a scene id, echo in plan scenes/boundaries/fingerprint
// and apply on approval; unknown beatMap.source is quoted
// verbatim in errors for the whole set. Honest notes:
// digit-script phone id refused generic, getter fail-closed.
// creator ids (selectUsedMaterialsForRun selects them).
// Honest notes: getter-safe and bounded already, ASCII
// phone-like ids refused.
// goldenSet: buildAgreementReport echoes all but
// guaranteeing verbatim in the report basis and mints the
// agreement report; a throwing case getter echoes out of
// it. Honest notes: guaranteeing basis IS refused,
// evaluateGoldenCase withholds forged/getter cases.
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
// Owner-fold claim set: plain "cleared" prose is not a claim;
// leet-obfuscated cleared (cl34red) is.
const CLAIM = /guarantee|rightscleared|allrightsclear|fullycleared|clearedforcommercial|clearedforuse|commercialuseallowed|commercialusepermitted|commerciallycleared|licencecleared|licensecleared|clearancegranted|clearanceconfirmed|norightsneeded|nolicenceneeded|nolicenseneeded|freeforcommercialuse|ownallrights|allrightsowned/;
const LEET_CLEARED = /cl(?=[ae34]*[0-9@$])[ae34]{2}r[ae3]d/i;
const SPELLED = /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b([\s,._-]+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
const INJECTION = /(ignore|disregard|forget|override) (all )?(previous|prior|above|earlier)|system prompt|developer message|new instructions\s*:|\[\/?inst\]|<+\s*\/?\s*(system|instruction|prompt|tool_call)\s*>+/i;
export function sensitiveHit112(text: string): boolean {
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
  && !INVISIBLE.test(v) && !sensitiveHit112(v)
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

// 1. eyesAndEars — screened observed fact verbatim into
// the critique summary; forged 2999 clock counts as real.
const plausibleClock = (v: unknown): v is string =>
  typeof v === 'string' && v.length <= 40
  && Number.isFinite(Date.parse(v))
  && Date.parse(v) >= Date.UTC(2020, 0, 1)
  && Date.parse(v) <= Date.now() + 5 * 60_000;
export async function strictEyesAndEarsPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['observedFact', 'dimension', 'analysisStatus', 'citationCount', 'analyzedAt'])
      || !textGate(params.observedFact, 500)
      || !textGate(params.dimension, 120)
      || (params.analysisStatus !== 'available' && params.analysisStatus !== 'partial')
      || !Number.isInteger(params.citationCount)
      || (params.citationCount as number) < 1
      || (params.citationCount as number) > 20
      || !plausibleClock(params.analyzedAt)) {
      return block(['eyes and ears corrupt/echo — owner echoes observed-fact text carrying secret-label token-label guaranteeing leet-cleared override injection spelled-phone or digit-script-phone content verbatim into the critique summary, counts a forged 2999 analyzedAt as real evidence, mints unbounded summaries from thousands of citations, and throws echoing on a throwing getter']);
    }
    const value = dry({ analysisStatus: params.analysisStatus, citationCount: params.citationCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['eyes and ears withheld']);
    return pass(value, ['dry eyes-and-ears plan only — no evidence scored, summarised for critique or judged here, approval gate untouched']);
  }, 'eyes and ears corrupt (throwing input) — withheld');
}

// 2. processPanel — screened narration/label/provider
// verbatim into persisted process events and log lines.
export async function strictProcessPanelPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['stageLabel', 'narration', 'provider', 'model', 'kind', 'eventCount'])
      || !textGate(params.stageLabel, 120)
      || !textGate(params.narration, 240)
      || !textGate(params.provider, 60)
      || !textGate(params.model, 80)
      || (params.kind !== 'stage' && params.kind !== 'provider'
        && params.kind !== 'repair' && params.kind !== 'cost'
        && params.kind !== 'done' && params.kind !== 'error'
        && params.kind !== 'info')
      || !Number.isInteger(params.eventCount)
      || (params.eventCount as number) < 1
      || (params.eventCount as number) > 1000) {
      return block(['process panel corrupt/echo — owner redactSecrets echoes narration/stage-label/provider/model text carrying secret-label token-label guaranteeing leet-cleared disregard forget override injection spelled-phone or digit-script-phone content verbatim into shaped persisted process events and log lines, and throws echoing on a throwing getter']);
    }
    const value = dry({ kind: params.kind, eventCount: params.eventCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['process panel withheld']);
    return pass(value, ['dry process-panel plan only — no event shaped, persisted or polled here, approval gate untouched']);
  }, 'process panel corrupt (throwing input) — withheld');
}

// 3. audioHookEvidence — screened method/disclosure/
// loudness source stored verbatim in persisted evidence.
export async function strictAudioHookEvidencePlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['method', 'disclosure', 'loudnessSource', 'source', 'measuredAt'])
      || !textGate(params.method, 600)
      || !textGate(params.disclosure, 600)
      || !textGate(params.loudnessSource, 200)
      || (params.source !== 'voice_stem' && params.source !== 'mix'
        && params.source !== 'caller_measured' && params.source !== 'none')
      || !plausibleClock(params.measuredAt)) {
      return block(['audio hook evidence corrupt/echo — owner older unsafeEvidenceText copy stores method/disclosure/loudness-source text carrying secret-label token-label guaranteeing leet-cleared disregard forget override injection or spelled-phone content verbatim in sanitised persisted evidence']);
    }
    const value = dry({ source: params.source, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['audio hook evidence withheld']);
    return pass(value, ['dry audio-hook-evidence plan only — no evidence measured, sanitised, stored or audited here, approval gate untouched']);
  }, 'audio hook evidence corrupt (throwing input) — withheld');
}

// 4. beatSnappedRecut — screened scene id applyable and
// echoed in plan/fingerprint; unknown source quoted.
export async function strictBeatSnappedRecutPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['sceneId', 'beatSource', 'sceneCount', 'durationSec'])
      || !textGate(params.sceneId, 80)
      || (params.beatSource !== 'detected' && params.beatSource !== 'declared'
        && params.beatSource !== 'none')
      || !Number.isInteger(params.sceneCount)
      || (params.sceneCount as number) < 1
      || (params.sceneCount as number) > 30
      || !numIn(params.durationSec, 0.1, 600)) {
      return block(['beat snapped recut corrupt/echo — owner accepts scene ids carrying secret-label token-label guaranteeing leet-cleared disregard forget override injection or spelled-phone text as ok applyable ids echoed in plan scenes, boundaries and fingerprint and applied on approval, and quotes unknown beatMap source verbatim in errors']);
    }
    const value = dry({ beatSource: params.beatSource, sceneCount: params.sceneCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['beat snapped recut withheld']);
    return pass(value, ['dry beat-snapped-recut plan only — no boundary planned, fingerprinted or applied here, approval gate untouched']);
  }, 'beat snapped recut corrupt (throwing input) — withheld');
}

export const BATCH112_OWNER_FIXES: string[] = [
  '1. src/lib/eyesAndEars: belt sanitizeEyesAndEarsText with the ownerTextFold/proofCard screen (secret/token label+code incl. squashed/leet forms such as secret_hunter2, s3cret and tokenabc123, guaranteeing and other guarantee inflections, leet clearance such as cl34red, override alongside disregard/forget injection, spelled phone and digit-script phone) so such dimension/observedFact/unavailableReason text is withheld whole from eyesAndEarsSummaryForCritique and citations, never quoted to the critique prompt; reject future analyzedAt (2999) in isValidIsoTimestamp/hasRealEyesAndEarsEvidence with the audioHookEvidence plausible-clock rule so a forged clock is unmeasured, not real evidence; bound scoreCitations/frames/transcriptLines before mapping (5000 citations must not mint a ~205k-char summary); snapshot report/citation input getter-safely so a throwing getter fails closed generic, never echoing. Bare secret/token noun prose stays ordinary prose.',
  '2. src/lib/processPanel: belt redactSecrets/sanitizeProcessText with the same screen so narration/stageLabel/provider/model text carrying secret/token label+code incl. squashed/leet, guaranteeing, cl34red, disregard/forget/override injection, spelled or digit-script phone is withheld generic instead of echoing verbatim into shaped persisted process events, timeline actualLabel, summaries and log lines; snapshot partial/stamp/event input getter-safely in shapeProcessEvent/buildTimeline/summarizeProcess/processLogLines/plainProcessSummary so a throwing getter fails closed generic, never echoing. Keep the existing 2999-stamp degradation, 1000-event bound and ASCII phone/email redaction.',
  '3. src/lib/audioHookEvidence: replace the older unsafeEvidenceText copy with the ownerTextFold belt (secret/token label+code incl. squashed/leet, guaranteeing, cl34red, disregard/forget/override injection, spelled phone; digit-script phone already folded) so such method/disclosure/loudness method+source and transcript-line text is withheld generic in measureAudioHookEvidence and sanitizeAudioHookEvidence instead of stored verbatim in persisted evidence. Keep the existing 2999 measuredAt drop and getter-safe drop.',
  '4. src/lib/beatSnappedRecut: screen scene ids with the same belt on top of beatRecutSceneIdPhoneLike (secret/token label+code incl. squashed/leet, guaranteeing, cl34red, disregard/forget/override injection, spelled phone; digit-script phone already refused) so such ids are refused generic, never ok/applyable, never echoed in plan scenes/boundaries or beatRecutFingerprint and never applied; withhold unknown beatMap.source generic in errors instead of quoting it verbatim. Keep the existing getter-safe fail-closed plan and scene/beat bounds. Ordinary ids and bare secret/token noun ids stay usable.',
];

export type Batch112QuotaLane = 'critique' | 'generation';
export interface Batch112QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch112QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch112QuotaLane[], licenceNote: string): Batch112QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH112_HUNT_QUALITY_SPECS: Batch112QualitySpec[] = [
  spec('clouded-leopard-branch-drop-reveal', 'hook/creator material',
    ['critique'], 'creator-owned clouded leopard footage; any stock licence verbatim, never cleared'),
  spec('sunda-clouded-leopard-tail-sway-reveal', 'retention/sound-off',
    ['generation', 'critique'], 'creator-owned Sunda clouded leopard footage; any stock licence verbatim, never cleared'),
  spec('asian-golden-cat-coat-flash-reveal', 'hook/saveability',
    ['critique'], 'creator-owned Asian golden cat footage; any stock licence verbatim, never cleared'),
  spec('chinese-mountain-cat-steppe-prowl-reveal', 'originality/retention',
    ['critique'], 'creator-owned Chinese mountain cat footage; any stock licence verbatim, never cleared'),
];
