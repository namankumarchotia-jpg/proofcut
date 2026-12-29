// Batch 42 part C — problem hunt guards + new dry quality options.
// Hunted fresh (not in batches 36-41): referenceReel, stockMedia,
// fullAuto, voiceChain, multiLlm, hookGuard, creatorShotList.
// Probes were in-memory/temp-dir only; no real ledger/store/data
// touched (env set/restored in-process, provider transports mocked,
// stock files under mkdtemp). Guards only: owners are NOT edited
// here; BATCH42_OWNER_FIXES ranks the source fixes. Dry,
// fail-closed, providerCalls 0, publishes false, licence verbatim
// never cleared, approval gate untouched (guards only refuse).
import { planRecreation, auditRecreation } from '../src/lib/referenceReel';
import { buildVerifiedSceneRecord } from './stockMedia';
import { chooseFullAutoConcept, fullAutoMakeReelPayload } from '../src/lib/fullAuto';
import { planVoiceTempo, buildEdgeTtsArgs } from './voiceChain';
import { GROQ_FREE_MODELS, OPENROUTER_FREE_MODELS } from './multiLlm';
import { repairHook, buildTopicPromptSection, BANNED_HOOK_OPENERS } from '../src/lib/hookGuard';
import { buildCreatorShotList } from '../src/lib/creatorShotList';
import type { QuotaLane } from './quotaBudget';

export type StrictVerdict = 'pass' | 'warn' | 'block';
export interface StrictResult<T> {
  verdict: StrictVerdict; reasons: string[]; warnings: string[]; value: T | null;
}
const block = <T>(reasons: string[], warnings: string[] = []): StrictResult<T> =>
  ({ verdict: 'block', reasons, warnings, value: null });
const pass = <T>(value: T, warnings: string[] = []): StrictResult<T> =>
  ({ verdict: warnings.length ? 'warn' : 'pass', reasons: [], warnings, value });
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
export const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}]/u;
const cleanText = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max && !INVISIBLE.test(v);
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const PLACEHOLDER = /^(false|true|todo|changeme|change-me|placeholder|xxx+|none|null|undefined|your[-_ ]?(key|token|api[-_ ]?key)|sk-xxx.*)$/i;
const envUsable = (v: unknown): v is string =>
  typeof v === 'string' && v.trim().length >= 8 && !PLACEHOLDER.test(v.trim())
  && !INVISIBLE.test(v);
// Restrictive / unknown-rights prose caps commercial use, always.
const LICENCE_CAP = /\b(non[- ]?commercial|nc\b|do not sell|no resale|resale (?:prohibited|restricted|not allowed)|not authorized|not authorised|licence expired|license expired|expired|model release unknown|release unknown|rights unknown|licence unknown|license unknown|unknown rights|editorial use only|no derivatives|personal use only)\b/i;
export const figuresOf = (s: string): string[] =>
  [...s.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x966))
    .replace(/[୦-୯]/g, (d) => String(d.charCodeAt(0) - 0xb66))
    .replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x9e6))
    .matchAll(/\d[\d,]*(?:\.\d+)?/g)].map((m) => m[0].replace(/,/g, ''));
const NUMBER_WORDS = /\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|lakh|crore|million|percent|half|double|triple)\b/gi;
const DEV_NUMBER_WORDS = /(शून्य|एक|दो|तीन|चार|पाँच|पांच|छह|सात|आठ|नौ|दस|बीस|तीस|चालीस|पचास|सौ|हज़ार|हजार|लाख|करोड़|करोड)/g;
function inventedFigures(text: string, allowedText: string): string[] {
  const allowed = figuresOf(allowedText);
  const allowedWords = new Set([
    ...((allowedText.match(NUMBER_WORDS) ?? []).map((w) => w.toLowerCase())),
    ...(allowedText.match(DEV_NUMBER_WORDS) ?? []),
  ]);
  return [
    ...figuresOf(text).filter((x) => !allowed.includes(x)),
    ...((text.match(NUMBER_WORDS) ?? []).map((w) => w.toLowerCase())
      .filter((w) => !allowedWords.has(w))),
    ...((text.match(DEV_NUMBER_WORDS) ?? []).filter((w) => !allowedWords.has(w))),
  ];
}
function httpsNoCreds(v: unknown): boolean {
  if (!cleanText(v, 2000)) return false;
  try {
    const u = new URL(v.trim());
    return u.protocol === 'https:' && !u.username && !u.password;
  } catch { return false; }
}

// 1. referenceReel — WORST: honestCommercialAllowed only caps an
// exactly-unknown licence, so "CC BY-NC, do not sell, not
// authorized" footage and "CC0, licence expired" music plan
// ok:true commercialAllowed:true; buyerFigureTokens is ASCII-only
// so Devanagari/Odia/spelled figures in buyer lines are invisible
// and auditRecreation passes them as not invented (spokenLine
// figures never checked at all); garbage rung sorts first
// (indexOf -1) and ships; filePath traversal and credential
// source URLs kept; licence silently truncated at 200 chars can
// cut the restrictive tail; corrupt structure throws.
const RUNGS = ['creator', 'premise', 'proof', 'stock', 'text'];
function licenceSlotCheck(slot: Record<string, unknown>, label: string): string | null {
  if (slot.licence !== undefined && slot.licence !== null) {
    if (typeof slot.licence !== 'string' || INVISIBLE.test(slot.licence)
      || slot.licence.length > 200) {
      return `${label} licence corrupt/invisible/over 200 chars — never truncated into clearance`;
    }
  }
  if (slot.commercialAllowed !== undefined && slot.commercialAllowed !== null
    && typeof slot.commercialAllowed !== 'boolean') {
    return `${label} commercialAllowed is not an exact boolean`;
  }
  if (slot.filePath !== undefined && slot.filePath !== null && slot.filePath !== '') {
    if (!cleanText(slot.filePath, 1024)
      || (slot.filePath as string).split(/[\\/]/).includes('..')) {
      return `${label} filePath traversal/corrupt — footage identity untrusted`;
    }
  }
  if (slot.source !== undefined && slot.source !== null && slot.source !== ''
    && !httpsNoCreds(slot.source)) {
    return `${label} source must be https without embedded credentials`;
  }
  return null;
}
export function strictPlanRecreation(
  structure: unknown, buyer: unknown,
): StrictResult<{ plan: ReturnType<typeof planRecreation> }> {
  if (!isRec(structure) || structure.ok !== true
    || !Number.isInteger(structure.sceneCount)
    || (structure.sceneCount as number) < 1
    || (structure.sceneCount as number) > 200
    || !Array.isArray(structure.scenes)
    || structure.scenes.length !== structure.sceneCount
    || !isRec(structure.bgm) || !Array.isArray(structure.bgm.beatTimesSec)
    || !isRec(structure.captionStyle)) {
    return block(['reference structure corrupt — recreation withheld, never a throw']);
  }
  for (const s of structure.scenes as unknown[]) {
    if (!isRec(s) || !fin(s.durationSec) || s.durationSec <= 0
      || s.durationSec > 600 || !fin(s.startSec) || s.startSec < 0) {
      return block(['a reference scene timing is corrupt — durations unmeasured']);
    }
  }
  if (!isRec(buyer) || !cleanText(buyer.topic, 300)) {
    return block(['buyer topic missing/corrupt/invisible — nothing invented']);
  }
  const detail = buyer.detail === undefined || buyer.detail === null
    ? '' : buyer.detail;
  if (typeof detail !== 'string' || detail.length > 4000
    || INVISIBLE.test(detail)) {
    return block(['buyer detail corrupt/invisible/oversize']);
  }
  for (const f of ['scriptLines', 'captionLines'] as const) {
    const lines = buyer[f];
    if (lines === undefined || lines === null) continue;
    if (!Array.isArray(lines) || lines.length > 200
      || lines.some((l) => typeof l !== 'string' || l.length > 500
        || INVISIBLE.test(l))) {
      return block([`${f} corrupt/invisible — buyer lines untrusted`]);
    }
    for (const line of lines as string[]) {
      const bad = inventedFigures(line, `${detail} ${buyer.topic}`);
      if (bad.length) {
        return block([`${f} figure(s) ${[...new Set(bad)].join(', ')} not in buyerDetail/topic — invented figure withheld (all digit scripts and spelled forms)`]);
      }
    }
  }
  const slots = buyer.footageSlots ?? [];
  if (!Array.isArray(slots) || slots.length > 200) {
    return block(['footageSlots corrupt/oversize']);
  }
  const seenIds = new Set<string>();
  for (const slot of slots as unknown[]) {
    if (!isRec(slot) || !cleanText(slot.id, 200)) {
      return block(['a footage slot id is corrupt — slot identity untrusted']);
    }
    if (seenIds.has((slot.id as string).trim().toLowerCase())) {
      return block([`duplicate footage slot id "${slot.id}" — ambiguous rights, withheld`]);
    }
    seenIds.add((slot.id as string).trim().toLowerCase());
    if (!RUNGS.includes(slot.rung as string)) {
      return block([`footage rung ${String(slot.rung)} unknown — garbage rungs never sort first into a scene`]);
    }
    const err = licenceSlotCheck(slot, 'footage');
    if (err) return block([err]);
  }
  if (buyer.music !== undefined && buyer.music !== null) {
    if (!isRec(buyer.music)) return block(['music record corrupt']);
    const err = licenceSlotCheck(buyer.music, 'music');
    if (err) return block([err]);
    if (buyer.music.bpm !== undefined && buyer.music.bpm !== null
      && (!fin(buyer.music.bpm) || buyer.music.bpm < 20 || buyer.music.bpm > 300)) {
      return block(['music bpm corrupt/implausible — tempo unmeasured']);
    }
  }
  const plan = planRecreation(structure as never, buyer as never);
  if (!plan.ok) return block(plan.errors.length ? plan.errors : ['recreation refused']);
  const warnings: string[] = [];
  for (const scene of plan.scenes) {
    if (scene.visual.commercialAllowed && LICENCE_CAP.test(scene.visual.licence)) {
      scene.visual.commercialAllowed = false;
      warnings.push(`scene ${scene.index + 1} licence "${scene.visual.licence}" carries restrictive prose — commercialAllowed capped false, licence verbatim never cleared`);
    }
  }
  if (plan.music.commercialAllowed && LICENCE_CAP.test(plan.music.licence)) {
    plan.music.commercialAllowed = false;
    warnings.push(`music licence "${plan.music.licence}" carries restrictive prose — commercialAllowed capped false, licence verbatim never cleared`);
  }
  return pass({ plan }, warnings);
}
export function strictAuditRecreation(
  structure: unknown, plan: unknown, buyerDetail: unknown,
): StrictResult<{ audit: ReturnType<typeof auditRecreation> }> {
  if (!isRec(structure) || !isRec(structure.auditOnly)
    || !isRec(plan) || !Array.isArray(plan.scenes)
    || plan.scenes.length === 0 || !isRec(plan.music)
    || typeof buyerDetail !== 'string' || INVISIBLE.test(buyerDetail)) {
    return block(['audit inputs corrupt — an empty/corrupt plan is unmeasured, never pass']);
  }
  for (const s of plan.scenes as unknown[]) {
    if (!isRec(s) || typeof s.captionText !== 'string'
      || typeof s.spokenLine !== 'string' || !isRec(s.visual)
      || typeof s.visual.licence !== 'string') {
      return block(['a plan scene is corrupt — audit unmeasured']);
    }
  }
  const audit = auditRecreation(structure as never, plan as never, buyerDetail);
  const extra: string[] = [];
  const allowed = `${buyerDetail} ${typeof plan.topic === 'string' ? plan.topic : ''}`;
  (plan.scenes as Array<Record<string, unknown>>).forEach((s, i) => {
    for (const f of ['captionText', 'spokenLine'] as const) {
      const bad = inventedFigures(s[f] as string, allowed);
      if (bad.length) {
        extra.push(`scene ${i + 1} ${f} figure(s) ${[...new Set(bad)].join(', ')} not buyer-supplied`);
      }
    }
    const visual = s.visual as Record<string, unknown>;
    if (visual.commercialAllowed === true
      && LICENCE_CAP.test(visual.licence as string)) {
      extra.push(`scene ${i + 1} commercialAllowed on restrictive licence "${visual.licence}"`);
    }
  });
  const music = plan.music as Record<string, unknown>;
  if (music.commercialAllowed === true
    && typeof music.licence === 'string' && LICENCE_CAP.test(music.licence)) {
    extra.push(`music commercialAllowed on restrictive licence "${music.licence}"`);
  }
  if (extra.length) {
    return block([...extra,
      'strict audit rejects what the owner audit passed — licence verbatim, never cleared']);
  }
  if (audit.blocked) return block([audit.note]);
  return pass({ audit },
    audit.verdict === 'warn' ? [audit.note] : []);
}

// 2. stockMedia — owner: any data:image URI over 64 chars
// "exists" (garbage base64 included); a 300-byte header-only PNG
// verifies ok decodeChecked:true; buildVerifiedSceneRecord
// stamps verifiedAt on a verification ok:false record and keeps
// credential page URLs / bidi credit / NC licence verbatim with
// no cap; resolveMediaPath basename-launders traversal subpaths
// into the media dir; creatorId "..." is a path segment; GIF
// headers never verify (false negative).
export function strictStockLocalAsset(
  creatorId: unknown, mediaUrl: unknown,
): StrictResult<{ creatorId: string; filename: string; subDir: string }> {
  if (!cleanText(creatorId, 120)
    || !/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(creatorId)) {
    return block(['creatorId is not one safe slug segment — "..."/dot segments never choose a directory']);
  }
  if (!cleanText(mediaUrl, 2000)) {
    return block(['mediaUrl missing/corrupt/invisible']);
  }
  if (mediaUrl.startsWith('data:')) {
    return block(['data URI is not a verified local asset — garbage base64 over 64 chars never "exists"; sniff bytes first']);
  }
  const m = mediaUrl.match(
    new RegExp(`^/api/creators/${creatorId}/(media|videos|images|audio)/([^/\\\\%]+)$`));
  if (!m || m[2] === '.' || m[2] === '..' || m[2].includes('..')) {
    return block(['mediaUrl is not exactly one file under this creator — traversal/encoded/subpath names are never basename-laundered into the media dir']);
  }
  return pass({ creatorId, subDir: m[1], filename: m[2] });
}
const VIDEO_FTYP_BRANDS = new Set(['isom', 'iso2', 'iso5', 'iso6', 'avc1',
  'mp41', 'mp42', 'dash', 'M4V ', 'mp4v', '3gp4', '3gp5', 'qt  ']);
export function strictAssetBytesSniff(
  bytes: unknown, kind: unknown,
): StrictResult<{ kind: string; byteLength: number }> {
  if (kind !== 'video' && kind !== 'image') {
    return block([`asset kind ${String(kind)} unknown — verification withheld`]);
  }
  if (!(bytes instanceof Uint8Array) || bytes.length < 1024) {
    return block(['asset bytes missing/header-only — a magic header alone is never decodeChecked']);
  }
  const ascii = (a: number, b: number) =>
    String.fromCharCode(...bytes.subarray(a, b));
  let sniffed: string | null = null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) sniffed = 'image';
  else if (bytes[0] === 0x89 && ascii(1, 4) === 'PNG'
    && ascii(12, 16) === 'IHDR') sniffed = 'image';
  else if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') sniffed = 'image';
  else if (ascii(0, 6) === 'GIF89a' || ascii(0, 6) === 'GIF87a') sniffed = 'image';
  else if (bytes[0] === 0x1a && bytes[1] === 0x45
    && bytes[2] === 0xdf && bytes[3] === 0xa3) sniffed = 'video';
  else if (ascii(4, 8) === 'ftyp') {
    if (!VIDEO_FTYP_BRANDS.has(ascii(8, 12))) {
      return block([`ftyp brand "${ascii(8, 12)}" is not a video brand — audio/other containers never verify as video`]);
    }
    sniffed = 'video';
  }
  if (sniffed !== kind) {
    return block([`asset bytes sniff as ${sniffed ?? 'unknown'}, not ${kind} — verification withheld`]);
  }
  return pass({ kind, byteLength: bytes.length });
}
export function strictVerifiedSceneRecord(
  input: unknown,
): StrictResult<{ record: ReturnType<typeof buildVerifiedSceneRecord> }> {
  if (!isRec(input) || !Number.isInteger(input.sceneIndex)
    || (input.sceneIndex as number) < 0 || !isRec(input.asset)
    || !isRec(input.verification)) {
    return block(['verified-record input corrupt — no record stamped']);
  }
  const v = input.verification;
  if (v.ok !== true || v.decodeChecked !== true
    || !Number.isInteger(v.bytes) || (v.bytes as number) < 1024
    || (v.kind !== 'video' && v.kind !== 'image')) {
    return block(['verification is not ok+decodeChecked with real bytes — verifiedAt is never stamped on a failed/unmeasured check']);
  }
  const a = input.asset;
  if (!cleanText(a.id, 200) || !cleanText(a.licence, 500)) {
    return block(['asset id/licence missing/corrupt — provenance unmeasured, licence never invented']);
  }
  for (const f of ['creatorCredit', 'title'] as const) {
    if (a[f] !== undefined && a[f] !== null
      && (typeof a[f] !== 'string' || INVISIBLE.test(a[f] as string))) {
      return block([`asset ${f} carries invisible/bidi characters — credit untrusted`]);
    }
  }
  for (const f of ['mediaUrl', 'sourcePageUrl'] as const) {
    if (a[f] !== undefined && a[f] !== null && a[f] !== ''
      && typeof a[f] === 'string' && /^https?:/i.test(a[f] as string)
      && !httpsNoCreds(a[f])) {
      return block([`asset ${f} must be https without embedded credentials`]);
    }
  }
  const record = buildVerifiedSceneRecord(input as never);
  const warnings = LICENCE_CAP.test(a.licence)
    ? [`licence "${a.licence}" is restrictive — record carries it verbatim and is not commercial clearance`]
    : [];
  return pass({ record }, warnings);
}

// 3. fullAuto — owner: forceMode garbage ships as the concept
// mode; goal text (newlines included) is interpolated verbatim
// into why/directive, so a goal can carry prompt instructions;
// fullAutoMakeReelPayload never re-checks concept.approval — a
// forged concept with autoPublish:true, matching forged intake
// buyerDetail and powerhouse instructions becomes a make-reel
// payload with strictPassCheck:false; null input throws.
export function strictFullAutoConceptInput(
  input: unknown,
): StrictResult<{ concept: ReturnType<typeof chooseFullAutoConcept> }> {
  if (!isRec(input)) return block(['full-auto input corrupt — no concept, never a throw']);
  const seedOk = (typeof input.seed === 'string' && cleanText(input.seed, 120))
    || (fin(input.seed) && Number.isInteger(input.seed));
  if (!seedOk) return block(['seed missing/corrupt — concept identity unmeasured']);
  if (input.goal !== undefined && input.goal !== null
    && (!cleanText(input.goal, 200) || /[\r\n]/.test(input.goal as string))) {
    return block(['goal corrupt/invisible/multi-line — goal text never carries prompt instructions into the directive']);
  }
  if (input.forceMode !== undefined && input.forceMode !== null
    && input.forceMode !== 'trend-following'
    && input.forceMode !== 'trendsetter-experiment') {
    return block([`forceMode ${String(input.forceMode)} unknown — garbage modes never ship as a concept`]);
  }
  if (input.avoidNiche !== undefined && input.avoidNiche !== null
    && !cleanText(input.avoidNiche, 120)) {
    return block(['avoidNiche corrupt']);
  }
  const concept = chooseFullAutoConcept({
    seed: input.seed as string | number,
    ...(typeof input.goal === 'string' ? { goal: input.goal.trim() } : {}),
    ...(input.forceMode ? { forceMode: input.forceMode as never } : {}),
    ...(typeof input.avoidNiche === 'string'
      ? { avoidNiche: input.avoidNiche } : {}),
  });
  return pass({ concept });
}
export function strictFullAutoPayload(
  concept: unknown,
): StrictResult<{ payload: ReturnType<typeof fullAutoMakeReelPayload> }> {
  if (!isRec(concept) || !isRec(concept.approval)
    || concept.approval.draftOnly !== true
    || concept.approval.humanApprovalRequired !== true
    || concept.approval.autoPublish !== false) {
    return block(['concept approval envelope is not draft-only/human-required/autoPublish:false — a forged concept never becomes a make-reel payload']);
  }
  if (concept.mode !== 'trend-following'
    && concept.mode !== 'trendsetter-experiment') {
    return block([`concept mode ${String(concept.mode)} unknown — payload withheld`]);
  }
  if (!cleanText(concept.directive, 8000) || !cleanText(concept.topic, 300)
    || !cleanText(concept.niche, 120)
    || !fin(concept.pacingSecondsPerScene)
    || concept.pacingSecondsPerScene < 1 || concept.pacingSecondsPerScene > 6) {
    return block(['concept directive/topic/niche/pacing corrupt — payload withheld']);
  }
  if (!/human approval required/i.test(concept.directive)
    || !/auto-publish OFF/i.test(concept.directive)) {
    return block(['directive lacks the approval/auto-publish-off lines — payload withheld']);
  }
  if (concept.intake !== undefined && concept.intake !== null) {
    if (!isRec(concept.intake) || concept.intake.bindingReady !== true
      || !cleanText(concept.intake.sendableDetail, 600)
      || concept.intake.conceptNiche !== concept.niche
      || concept.intake.conceptTopic !== concept.topic) {
      return block(['intake is not binding-ready for this exact concept — forged/stale buyerDetail never rides the payload']);
    }
  }
  if (concept.powerhouse !== undefined && concept.powerhouse !== null) {
    return block(['powerhouse instructions on a concept are untrusted prompt text — payload withheld until reviewed']);
  }
  return pass({ payload: fullAutoMakeReelPayload(concept as never) },
    ['payload is draft-only; strictPassCheck:false in the owner payload must not skip approval/lint gates downstream']);
}

// 4. voiceChain — owner: ElevenLabs balance okForText:true with
// neededChars NaN, tier " free" (untrimmed) or "banana" plus
// ELEVENLABS_PAID_TIER=true (paidCommercialAllowed on a free/
// garbage tier), negative character_count inflates remaining
// past the limit; planVoiceTempo maxTempo NaN yields tempo/
// expected NaN with an "×NaN" note; buildEdgeTtsArgs passes
// --rate=NaN% and option-shaped voice/text values through.
const PAID_ELEVEN_TIERS = new Set(['creator', 'pro', 'scale', 'business']);
export function strictElevenLabsBalanceVerdict(
  neededChars: unknown, sub: unknown, paidFlag: unknown,
): StrictResult<{ remainingChars: number; tier: string }> {
  if (!Number.isInteger(neededChars) || (neededChars as number) < 1
    || (neededChars as number) > 100_000) {
    return block(['neededChars corrupt — NaN/negative need never reads balance OK']);
  }
  if (paidFlag !== true) {
    return block(['ELEVENLABS_PAID_TIER is not exactly confirmed — commercial voice withheld']);
  }
  if (!isRec(sub) || typeof sub.tier !== 'string') {
    return block(['subscription record corrupt — tier unmeasured, never paid']);
  }
  const tier = sub.tier.trim().toLowerCase();
  if (!PAID_ELEVEN_TIERS.has(tier)) {
    return block([`ElevenLabs tier "${sub.tier}" is not a known paid tier — padded/garbage/free tiers never read paidCommercialAllowed`]);
  }
  if (!Number.isInteger(sub.character_limit)
    || !Number.isInteger(sub.character_count)
    || (sub.character_limit as number) <= 0
    || (sub.character_count as number) < 0
    || (sub.character_count as number) > (sub.character_limit as number)) {
    return block(['character_count/limit corrupt — remaining credit unmeasured, never inflated past the limit']);
  }
  const remaining = (sub.character_limit as number)
    - (sub.character_count as number);
  if (remaining < Math.max(neededChars as number, 50)) {
    return block([`ElevenLabs credits insufficient (${remaining} left) — refused before generation`]);
  }
  return pass({ remainingChars: remaining, tier });
}
export function strictVoiceTempo(
  input: unknown,
): StrictResult<{ plan: ReturnType<typeof planVoiceTempo> }> {
  if (!isRec(input) || !fin(input.durationSec) || input.durationSec <= 0
    || input.durationSec > 3600) {
    return block(['voice duration corrupt — tempo unmeasured, expected duration never NaN']);
  }
  if (input.targetDurationSec !== undefined && input.targetDurationSec !== null
    && (!fin(input.targetDurationSec) || input.targetDurationSec <= 0
      || input.targetDurationSec > 3600)) {
    return block(['target duration corrupt — tempo unmeasured']);
  }
  if (input.maxTempo !== undefined && input.maxTempo !== null
    && (!fin(input.maxTempo) || input.maxTempo < 1 || input.maxTempo > 1.25)) {
    return block(['maxTempo corrupt/out of band — NaN tempo never reaches ffmpeg or the note']);
  }
  const plan = planVoiceTempo(input as never);
  if (!fin(plan.tempo) || !fin(plan.expectedDurationSec)) {
    return block(['tempo plan corrupt — voice left untouched']);
  }
  return pass({ plan });
}
export function strictEdgeTtsArgs(
  input: unknown,
): StrictResult<{ args: string[] }> {
  if (!isRec(input) || !cleanText(input.text, 5000)
    || (input.text as string).trimStart().startsWith('-')) {
    return block(['TTS text missing/corrupt/option-shaped — never an edge-tts flag']);
  }
  if (!cleanText(input.voice, 80)
    || !/^[a-z]{2}-[A-Z]{2}-[A-Za-z]+Neural$/.test(input.voice)) {
    return block(['edge-tts voice is not an allowlisted neural voice name — option-shaped voices refused']);
  }
  if (!cleanText(input.mediaPath, 1024)
    || (input.mediaPath as string).split(/[\\/]/).includes('..')
    || !(input.mediaPath as string).toLowerCase().endsWith('.mp3')) {
    return block(['mediaPath traversal/corrupt/not .mp3 — write target untrusted']);
  }
  if (input.ratePercent !== undefined && input.ratePercent !== null
    && (!Number.isInteger(input.ratePercent)
      || (input.ratePercent as number) < -30
      || (input.ratePercent as number) > 40)) {
    return block(['ratePercent corrupt — --rate=NaN% never reaches the CLI']);
  }
  return pass({ args: buildEdgeTtsArgs(input as never) });
}

// 5. multiLlm — owner: placeholder env ("false"/"TODO") counts
// as a present key for every provider; keySource garbage falls
// through to platform keys (user-env intent silently spends the
// platform pool); OPENROUTER_FREE_MODELS/GROQ_FREE_MODELS are
// mutable — pushing a paid model routes it as a free seat;
// timeout/budget NaN/Infinity unbound the chain; quotaLane
// garbage and corrupt imageParts (mime/huge base64) unvalidated.
const QUOTA_LANES = ['generation', 'vision', 'stt', 'critique', 'tts'];
export function strictMultiLlmParams(
  input: unknown,
): StrictResult<{ quotaLane: string; timeoutMs: number }> {
  if (!isRec(input) || !cleanText(input.prompt, 200_000)) {
    return block(['prompt missing/corrupt/invisible — no provider call, no quota spend']);
  }
  if (input.keySource !== undefined && input.keySource !== null
    && input.keySource !== 'platform' && input.keySource !== 'user_env') {
    return block([`keySource ${String(input.keySource)} unknown — garbage never falls through to platform keys`]);
  }
  for (const f of ['geminiOnly', 'expectJson', 'stopOnQuotaDenial'] as const) {
    if (input[f] !== undefined && input[f] !== null
      && typeof input[f] !== 'boolean') {
      return block([`${f} must be an exact boolean — "false" the string never routes third-party text`]);
    }
  }
  const lane = input.quotaLane === undefined ? 'generation' : input.quotaLane;
  if (lane !== 'none' && !QUOTA_LANES.includes(lane as string)) {
    return block([`quotaLane ${String(lane)} unknown — reservation lane unmeasured, call withheld`]);
  }
  if (lane === 'none') {
    return block(['quotaLane "none" is a test opt-out — never wired in production calls']);
  }
  const timeoutMs = input.timeoutMs === undefined ? 24_000 : input.timeoutMs;
  if (!fin(timeoutMs) || timeoutMs < 1_000 || timeoutMs > 120_000) {
    return block(['timeoutMs corrupt/unbounded — chain deadline unmeasured']);
  }
  if (input.budgetMs !== undefined && input.budgetMs !== null
    && (!fin(input.budgetMs) || input.budgetMs < 1_500
      || input.budgetMs > 600_000)) {
    return block(['budgetMs corrupt/unbounded — NaN budgets never unbound the chain']);
  }
  if (input.imageParts !== undefined && input.imageParts !== null) {
    if (!Array.isArray(input.imageParts) || input.imageParts.length > 8) {
      return block(['imageParts corrupt/oversize — vision quota withheld']);
    }
    for (const img of input.imageParts as unknown[]) {
      if (!isRec(img)
        || !['image/png', 'image/jpeg', 'image/webp'].includes(img.mimeType as string)
        || typeof img.dataBase64 !== 'string'
        || img.dataBase64.length < 100
        || img.dataBase64.length > 8_000_000
        || !/^[A-Za-z0-9+/]+={0,2}$/.test(img.dataBase64)) {
        return block(['an image part mime/base64 is corrupt — never sent to a vision seat']);
      }
    }
  }
  return pass({ quotaLane: lane as string, timeoutMs });
}
const PROVIDER_ENV: Record<string, string[]> = {
  groq: ['GROQ_API_KEY'], openrouter: ['OPENROUTER_API_KEY'],
  openai: ['OPENAI_API_KEY'], meta: ['MODEL_API_KEY', 'META_MODEL_API_KEY'],
  elevenlabs: ['ELEVENLABS_API_KEY'],
  cloudflare: ['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID'],
};
export function strictProviderKeyPresence(
  env: unknown,
): StrictResult<{ present: Record<string, boolean> }> {
  if (!isRec(env)) return block(['env map corrupt — key presence unmeasured']);
  const present: Record<string, boolean> = {};
  const warnings: string[] = [];
  for (const [id, names] of Object.entries(PROVIDER_ENV)) {
    present[id] = names.every((n) => envUsable(env[n]));
    if (!present[id] && names.some((n) => typeof env[n] === 'string'
      && (env[n] as string).trim().length > 0)) {
      warnings.push(`${id}: a set value is placeholder/blank/short — counted absent, never a present key`);
    }
  }
  return pass({ present }, warnings);
}
const EXPECTED_FREE_MODELS: Record<string, string[]> = {
  groq: ['openai/gpt-oss-120b', 'openai/gpt-oss-20b'],
  openrouter: ['openrouter/free', 'google/gemma-4-31b-it:free',
    'nvidia/nemotron-3.5-lightning:free'],
};
export function strictFreeModelLists(): StrictResult<{
  groq: readonly string[]; openrouter: readonly string[];
}> {
  const actual: Record<string, readonly string[]> = {
    groq: GROQ_FREE_MODELS, openrouter: OPENROUTER_FREE_MODELS,
  };
  for (const [id, expected] of Object.entries(EXPECTED_FREE_MODELS)) {
    const list = actual[id];
    if (list.length !== expected.length
      || list.some((m, i) => m !== expected[i])) {
      return block([`${id} free-model list mutated (${list.join(', ')}) — a pushed paid model never routes as a free seat`]);
    }
  }
  return pass({
    groq: Object.freeze([...GROQ_FREE_MODELS]),
    openrouter: Object.freeze([...OPENROUTER_FREE_MODELS]),
  });
}

// 6. hookGuard — owner: banned openers evade with double space /
// hyphen / zero-width / curly apostrophe; tokenisation is
// ASCII-only so an identical Hindi hook is "not similar" while
// assertHookIsFresh calls it empty; repairHook returns an
// invented-figure hook as source 'provider'; title cap NaN
// passes any length; buildTopicPromptSection interpolates
// topic/exemplar newlines verbatim (prompt injection).
function normalizeOpenerText(s: string): string {
  return s.toLowerCase().replace(/[’‘]/g, "'")
    .replace(INVISIBLE, ' ').replace(/[^a-z0-9']+/g, ' ')
    .replace(/\s+/g, ' ').trim();
}
export function strictHookGuard(
  hook: unknown, exemplars: unknown, topic: unknown, buyerDetail?: unknown,
): StrictResult<{ hook: string; source: string }> {
  if (!cleanText(hook, 300) || !cleanText(topic, 300)) {
    return block(['hook/topic missing/corrupt/invisible — freshness unmeasured']);
  }
  if (!Array.isArray(exemplars) || exemplars.length > 50
    || exemplars.some((e) => !cleanText(e, 300))) {
    return block(['exemplars corrupt/oversize — similarity unmeasured, never a throw or an O(n·m) scan']);
  }
  const normalized = normalizeOpenerText(hook);
  for (const opener of BANNED_HOOK_OPENERS) {
    const o = normalizeOpenerText(opener);
    if (normalized === o || normalized.startsWith(`${o} `)) {
      return block([`hook opens with banned opener "${opener}" (spacing/hyphen/invisible/curly variants included)`]);
    }
  }
  const tokens = (s: string) => new Set(
    s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/).filter(Boolean));
  const hookTokens = tokens(hook);
  if (hookTokens.size === 0) return block(['hook has no readable tokens']);
  for (const ex of exemplars as string[]) {
    const exTokens = tokens(ex);
    const shared = [...hookTokens].filter((t) => exTokens.has(t)).length;
    const union = hookTokens.size + exTokens.size - shared;
    if (union > 0 && shared / union >= 0.5) {
      return block(['hook is too similar to an exemplar (Unicode tokens counted — identical Hindi hooks never read fresh)']);
    }
  }
  const allowed = typeof buyerDetail === 'string' ? buyerDetail : '';
  const bad = inventedFigures(hook, `${allowed} ${topic}`);
  if (bad.length) {
    return block([`hook figure(s) ${[...new Set(bad)].join(', ')} not in buyerDetail/topic — invented figure never ships as provider copy`]);
  }
  const ensured = repairHook(hook, exemplars as string[], topic);
  const badOut = inventedFigures(ensured.hook, `${allowed} ${topic}`);
  if (badOut.length) {
    return block(['repaired hook still carries an invented figure — withheld']);
  }
  return pass({ hook: ensured.hook, source: ensured.source },
    ensured.source !== 'provider'
      ? [`hook source is ${ensured.source} — disclosed, review before approving`] : []);
}
export function strictTopicPromptSection(
  topic: unknown, exemplars: unknown,
): StrictResult<{ section: string }> {
  if (!cleanText(topic, 300) || /[\r\n]/.test(topic)) {
    return block(['topic corrupt/multi-line — prompt section withheld, topic text never carries instructions']);
  }
  if (!Array.isArray(exemplars) || exemplars.length > 50
    || exemplars.some((e) => !cleanText(e, 300) || /[\r\n]/.test(e as string))) {
    return block(['an exemplar is corrupt/multi-line — exemplars never inject prompt lines']);
  }
  return pass({ section: buildTopicPromptSection(topic, exemplars as string[]) });
}

// 7. creatorShotList — owner: budgetSec NaN/Infinity yields
// NaN/Infinity totalRecordSec; lane " Stock_OK " is not stock_ok
// so a stock-lane buyer still gets a shot ask; duplicate/NaN
// sceneNumbers ship ("scene NaN" on frame); empty scenes read
// "every scene already has real creator material"; null params
// throw; bidi lines ride into onFrameText.
export function strictCreatorShotList(
  params: unknown,
): StrictResult<{ list: ReturnType<typeof buildCreatorShotList> }> {
  if (!isRec(params) || !Array.isArray(params.scenes)
    || params.scenes.length === 0 || params.scenes.length > 30) {
    return block(['scenes empty/corrupt — an empty list is unmeasured, never "every scene covered"']);
  }
  const lane = params.lane === undefined ? 'auto' : params.lane;
  if (!['auto', 'human', 'screen', 'stock_ok'].includes(lane as string)) {
    return block([`lane ${String(lane)} unknown — casing/padding variants never silently change the ask`]);
  }
  const budgetSec = params.budgetSec === undefined ? 10 : params.budgetSec;
  if (!fin(budgetSec) || budgetSec < 2 || budgetSec > 10) {
    return block(['budgetSec corrupt/outside the <=10s creator ask — total record time unmeasured']);
  }
  const seenNumbers = new Set<number>();
  for (const [i, sc] of (params.scenes as unknown[]).entries()) {
    if (!isRec(sc)) return block([`scene ${i + 1} corrupt — shot list withheld`]);
    const num = sc.sceneNumber === undefined ? i + 1 : sc.sceneNumber;
    if (!Number.isInteger(num) || (num as number) < 1
      || seenNumbers.has(num as number)) {
      return block([`sceneNumber ${String(num)} duplicate/corrupt — "scene NaN" never reaches the frame`]);
    }
    seenNumbers.add(num as number);
    for (const f of ['voiceoverLine', 'onScreenCaption',
      'visualDescription'] as const) {
      if (sc[f] !== undefined && sc[f] !== null
        && (typeof sc[f] !== 'string' || (sc[f] as string).length > 500
          || INVISIBLE.test(sc[f] as string))) {
        return block([`scene ${num} ${f} corrupt/invisible — on-frame text untrusted`]);
      }
    }
    if (sc.concreteNouns !== undefined && sc.concreteNouns !== null
      && (!Array.isArray(sc.concreteNouns)
        || sc.concreteNouns.some((n) => !cleanText(n, 60)))) {
      return block([`scene ${num} concreteNouns corrupt — nouns untrusted`]);
    }
  }
  for (const f of ['coveredSceneIndexes', 'placeholderSceneIndexes'] as const) {
    const idx = params[f];
    if (idx === undefined || idx === null) continue;
    if (!Array.isArray(idx)
      || idx.some((n) => !Number.isInteger(n) || n < 0
        || n >= (params.scenes as unknown[]).length)
      || new Set(idx).size !== idx.length) {
      return block([`${f} corrupt/out of range/duplicate — coverage unmeasured`]);
    }
  }
  const detail = isRec(params.stakeIntake)
    ? params.stakeIntake.sendableDetail : params.buyerDetail;
  if (detail !== undefined && detail !== null
    && (typeof detail !== 'string' || detail.length > 600
      || INVISIBLE.test(detail)
      || /\[.*\]|\{.*\}|placeholder|lorem|todo/i.test(detail))) {
    return block(['buyerDetail/sendableDetail corrupt or placeholder — figures never named from placeholder text']);
  }
  const list = buildCreatorShotList(params as never);
  if (!fin(list.totalRecordSec) || list.totalRecordSec > budgetSec
    || list.takes.length > 3) {
    return block(['built shot list exceeds the creator budget/take cap — withheld']);
  }
  return pass({ list });
}

export const BATCH42_OWNER_FIXES: string[] = [
  '1. referenceReel: restrictive/unknown-rights prose must cap commercialAllowed (today only an exactly-unknown licence caps, so "CC BY-NC, do not sell, not authorized" footage and "CC0, licence expired" music plan ok:true commercialAllowed:true); figure binding must cover Devanagari/Odia/Bengali digits and spelled EN/Devanagari numbers in script AND caption AND spoken lines (buyerFigureTokens is ASCII-only, so invented ९९९९/five-thousand lines audit pass); garbage rung must not sort first (indexOf -1); filePath traversal and credential source URLs refused; licence never truncated at 200 chars into clearance; duplicate slot ids ambiguous; corrupt structure degrades instead of throwing.',
  '2. stockMedia: data:image URIs must sniff as real image bytes (any garbage over 64 chars currently "exists"); header-only files must not verify ok decodeChecked:true (300-byte PNG header passes); buildVerifiedSceneRecord must refuse ok:false/unmeasured verification instead of stamping verifiedAt, and cap/refuse credential page URLs, bidi credit and restrictive licences; resolveMediaPath must not basename-launder traversal subpaths; creatorId "..." rejected; GIF (and other real image brands) verified honestly instead of false-negative.',
  '3. fullAuto: forceMode exact-validated (garbage currently ships as the concept mode); goal text single-line/sanitised before interpolation into why/directive (newlines currently carry prompt instructions verbatim); fullAutoMakeReelPayload must re-check the approval envelope, mode, pacing and intake bindingReady (a forged autoPublish:true concept with forged intake and powerhouse instructions currently becomes a payload with strictPassCheck:false); null input degrades instead of throwing.',
  '4. voiceChain: ElevenLabs tier trimmed and allowlisted to known paid tiers (tier " free" and "banana" with ELEVENLABS_PAID_TIER=true currently read paidCommercialAllowed/okForText, as does neededChars NaN); character_count/limit exact integers with count<=limit (negative count currently inflates remaining past the limit); planVoiceTempo maxTempo/duration finite (NaN currently yields tempo/expected NaN and an "×NaN" note); buildEdgeTtsArgs rate finite and voice/text/mediaPath option-injection-safe (--rate=NaN% currently emitted).',
  '5. multiLlm: placeholder env values ("false"/"TODO") must count absent for every provider (currently present keys); keySource exact-validated (garbage currently falls through to platform keys, spending the wrong pool); freeze GROQ_FREE_MODELS/OPENROUTER_FREE_MODELS (pushing a paid model currently routes it as a free seat); timeoutMs/budgetMs finite-bounded, quotaLane allowlisted ("none" never in production), imageParts mime/base64/size validated before vision quota is spent.',
  '6. hookGuard: banned-opener matching normalised for spacing/hyphen/invisible/curly-apostrophe variants (all currently evade); tokenisation Unicode-aware (an identical Hindi hook currently reads not-similar, while assertHookIsFresh calls it empty); invented figures (all digit scripts + spelled) blocked before repairHook returns source "provider"; title cap finite (NaN currently passes any length); buildTopicPromptSection topic/exemplars single-line (newlines currently inject prompt lines); exemplar count/size bounded against O(n·m) scans.',
  '7. creatorShotList: budgetSec finite within the <=10s ask (NaN/Infinity currently yield NaN/Infinity totalRecordSec); lane exact-validated (" Stock_OK " currently still asks for takes); sceneNumbers unique positive integers (duplicate/NaN currently ship, "scene NaN" on frame); empty scenes unmeasured (currently "every scene already has real creator material"); covered/placeholder indexes validated; bidi/placeholder detail never named on frame; null params degrade instead of throwing.',
];

// New dry quality options (advisory only, licence honest).
export interface Batch42QualitySpec {
  id: string; driver: string; dryPlan: string[];
  liveQuotaLanes: QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string, dryPlan: string[],
  liveQuotaLanes: QuotaLane[], licenceNote: string): Batch42QualitySpec => ({
  id, driver, dryPlan, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH42_HUNT_QUALITY_SPECS: Batch42QualitySpec[] = [
  spec('counter-bell-ring-proof', 'hook/creator material',
    ['creator hand rings the supplied counter bell once, supplied caption lands on the ring', '<=2 takes, <=10s, no other customers/faces declared'],
    ['critique'], 'creator-owned counter/bell footage; any stock licence verbatim, never cleared'),
  spec('key-in-lock-turn-demo', 'sound-off/originality',
    ['hands-only key enters the supplied lock, one turn, door opens to the supplied end state', 'no address/number-plate visible, declared by creator'],
    ['critique'], 'creator-owned lock/door footage; any stock licence verbatim, never cleared'),
  spec('notebook-cross-out-rewrite', 'originality/saveability',
    ['creator crosses out the supplied wrong line in their notebook and writes the supplied corrected line under it', 'figures from buyerDetail only, no other page text sensitive as declared'],
    ['critique'], 'creator-owned notebook; any stock licence verbatim, never cleared'),
  spec('tap-open-close-water-check', 'creator material/hook',
    ['creator opens the supplied tap, supplied caption over the running water, tap closes on the payoff line', '<=2 takes, <=10s, figure from buyerDetail only'],
    ['stt', 'critique'], 'creator-owned tap/room footage; any stock licence verbatim, never cleared'),
];
function stakeGate(input: Record<string, unknown>): StrictResult<string> {
  if (input.hook !== undefined && input.buyerDetail === undefined) {
    return block(['stake must be creator-supplied buyerDetail — generated hook never substituted']);
  }
  if (!cleanText(input.buyerDetail, 500)) return block(['buyerDetail missing/corrupt/invisible — nothing invented']);
  if (/\[.*\]|placeholder|lorem|todo/i.test(input.buyerDetail)) return block(['buyerDetail is a placeholder — withheld']);
  return pass(input.buyerDetail.trim());
}
function planQuality(
  idx: number, input: unknown, fields: string[],
  build: (v: Record<string, string>, stake: string) => string[],
): StrictResult<{ spec: Batch42QualitySpec; steps: string[] }> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input);
  if (stake.verdict === 'block' || !stake.value) return block(stake.reasons);
  const v: Record<string, string> = {};
  for (const f of fields) {
    if (!cleanText(input[f], 300)) return block([`${f} missing/corrupt/invisible — supplied material only, nothing invented`]);
    v[f] = (input[f] as string).trim();
  }
  const reasons = fields.flatMap((f) => {
    const bad = inventedFigures(v[f], stake.value as string);
    return bad.length
      ? [`${f} figure(s) ${[...new Set(bad)].join(', ')} not in buyerDetail — invented figure withheld (all digit scripts and spelled forms)`]
      : [];
  });
  if (reasons.length) return block(reasons);
  return pass({ spec: BATCH42_HUNT_QUALITY_SPECS[idx], steps: build(v, stake.value) });
}
export const planCounterBellRingProof = (input: unknown) =>
  planQuality(0, input, ['captionText'], (v, s) => [
    `Hand rings the counter bell once (<=2 takes, <=10s); caption verbatim on the ring: ${v.captionText}`,
    `Stake verbatim: ${s}; no other customers/faces, as declared by creator.`,
  ]);
export const planKeyInLockTurnDemo = (input: unknown) =>
  planQuality(1, input, ['endStateCaption'], (v, s) => [
    'Hands-only key in, one turn, door opens to the supplied end state.',
    `Caption verbatim: ${v.endStateCaption}`,
    `Stake verbatim: ${s}; no address/number-plate visible, as declared by creator.`,
  ]);
export const planNotebookCrossOutRewrite = (input: unknown) =>
  planQuality(2, input, ['wrongLine', 'correctedLine'], (v, s) => [
    `Wrong line crossed out verbatim: ${v.wrongLine}`,
    `Corrected line written under it verbatim: ${v.correctedLine}`,
    `Stake verbatim: ${s}`,
  ]);
export const planTapOpenCloseWaterCheck = (input: unknown) =>
  planQuality(3, input, ['captionText', 'payoffLine'], (v, s) => [
    `Tap opens, caption verbatim over running water: ${v.captionText}`,
    `Tap closes on supplied payoff line: ${v.payoffLine}`,
    `Stake verbatim: ${s}`,
  ]);
