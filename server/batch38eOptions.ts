// Batch 38 worker E — problem hunt guards + new dry quality options.
// Hunted fresh (not in batches 33-37): apiAuth, licenceRules,
// assBuilder, approvalIntegrity, bgmSourcing, store (pure shape
// only — NO fs, NO real ledger/store touched), contentSniff.
// Guards only: owners are NOT edited here; BATCH38_OWNER_FIXES ranks
// the source fixes. Dry, fail-closed, providerCalls 0, publishes
// false, licence verbatim never cleared, approval gate untouched.
// (Named batch38e*: batch38Options.ts is a parallel worker's file.)
import { checkApiToken, isLoopbackHost } from './apiAuth';
import { classifyLicenceNote, commercialAllowedForLicence } from '../src/lib/licenceRules';
import { escapeAssText, formatAssTimestamp } from '../src/lib/assBuilder';
import { auditFingerprintSafety } from '../src/lib/approvalIntegrity';
import { parseOpenverseAudioResults, rankBgmCandidates, type BgmCandidate } from './bgmSourcing';
import { isValidCreatorId } from './store';
import { sniffContent, sniffGateForUpload } from '../src/lib/contentSniff';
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
export const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb]/;
const cleanText = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max && !INVISIBLE.test(v);
const figures = (s: string) =>
  [...s.matchAll(/\d[\d,]*(?:\.\d+)?/g)].map((m) => m[0].replace(/,/g, ''));

// 1. apiAuth — owner: '/api' allowed non-loopback no-token
// (startsWith('/api/') misses bare prefix; caller normalizer
// collapses '/api/'->'/api'). Owner alone allows '//api/x',
// '/API/x', '/api%2fx' (caller mitigates today). Non-string throws.
export function normalizeApiPath(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw || raw.length > 2048 || INVISIBLE.test(raw)) return null;
  let p = raw.split(/[?#]/)[0];
  for (let i = 0; i < 3; i++) {
    try { const d = decodeURIComponent(p); if (d === p) break; p = d; }
    catch { return null; }
  }
  if (INVISIBLE.test(p)) return null;
  const segs: string[] = [];
  for (const seg of p.replace(/\\/g, '/').split('/')) {
    if (seg === '' || seg === '.') continue;
    if (seg === '..') { segs.pop(); continue; }
    segs.push(seg);
  }
  return `/${segs.join('/')}`.toLowerCase();
}
export function strictCheckApiToken(input: unknown): StrictResult<{ allowed: true; normalizedPath: string }> {
  if (!isRec(input)) return block(['api token input is not an object']);
  const path = normalizeApiPath(input.path);
  if (path === null) return block(['request path corrupt/undecodable/invisible — fail closed']);
  if (typeof input.method !== 'string' || !/^[A-Za-z][A-Za-z-]{0,19}$/.test(input.method.trim())) {
    return block(['request method corrupt — fail closed']);
  }
  if (typeof input.bindHost !== 'string' || !input.bindHost.trim() || INVISIBLE.test(input.bindHost)) {
    return block(['bind host missing/corrupt — loopback is never assumed']);
  }
  const method = input.method.trim().toUpperCase();
  const isApi = path === '/api' || path.startsWith('/api/');
  if (!isApi) return pass({ allowed: true, normalizedPath: path });
  if (method === 'GET' && path === '/api/health/live') return pass({ allowed: true, normalizedPath: path });
  const verdict = checkApiToken({
    bindHost: input.bindHost,
    desktopMode: input.desktopMode === true,
    apiToken: typeof input.apiToken === 'string' ? input.apiToken : undefined,
    requireToken: input.requireToken === true,
    allowUnauthenticated: input.allowUnauthenticated === true,
    method,
    path: path === '/api' ? '/api/' : path,
    authorization: typeof input.authorization === 'string' ? input.authorization : undefined,
    headerToken: typeof input.headerToken === 'string' ? input.headerToken : undefined,
  });
  if (!verdict.allowed) return block([`${verdict.code}: ${verdict.reason}`]);
  const warnings = verdict.warning ? [verdict.warning] : [];
  if (!isLoopbackHost(input.bindHost) && input.desktopMode !== true && !warnings.length
      && !(typeof input.apiToken === 'string' && input.apiToken.trim())) {
    warnings.push('non-loopback bind allowed without a configured token — disclosed, never silent');
  }
  return pass({ allowed: true, normalizedPath: path }, warnings);
}

// 2. licenceRules — owner: 'CC-BY, licence expired', 'Not Pixabay -
// all rights reserved', 'fake-pixabay-license', zero-width-split
// 'no\u200bcommercial use' read commercialAllowed=true.
// classifyLicenceNote: 'not authorized' / 'no permission granted' /
// 'not licensed stock' read 'clear'.
const LICENCE_NEGATION =
  /\b(?:not|no|never|without|fake|clone|expired|revoked|denied|unauthori[sz]ed|unlicen[cs]ed)\b|all rights reserved/i;
export function strictLicenceCommercial(label: unknown): StrictResult<{
  licence: string; commercialAllowed: boolean; licenceCleared: false;
}> {
  if (!cleanText(label, 500)) {
    return block(['licence label missing/corrupt/invisible — unknown is never commercial-allowed']);
  }
  const text = label.trim();
  if (LICENCE_NEGATION.test(text)) {
    return pass({ licence: text, commercialAllowed: false, licenceCleared: false },
      ['licence label carries a negation/expiry/all-rights term — restrictive reading wins, verbatim kept']);
  }
  const allowed = commercialAllowedForLicence(text);
  return pass({ licence: text, commercialAllowed: allowed, licenceCleared: false },
    allowed ? [] : ['licence does not permit commercial use on its face — verbatim kept, never cleared']);
}
export function strictClassifyLicenceNote(note: unknown): StrictResult<{
  state: string; reasons: string[]; licenceCleared: false;
}> {
  if (!cleanText(note, 1000)) return block(['licence note missing/corrupt/invisible — unrecorded, never clear']);
  const text = note.trim();
  if (/\bnot\s+(?:authori[sz]ed|licensed|cleared|permitted)\b|\bno\s+permission\b|permission\s+(?:denied|refused|not\s+granted)\b|\bunauthori[sz]ed\b|\bexpired\b|\brevoked\b|all rights reserved/i.test(text)) {
    return pass({ state: 'restrictive', reasons: ['note negates/expires the permission it mentions'], licenceCleared: false });
  }
  const owner = classifyLicenceNote(text);
  return pass({ state: owner.state, reasons: owner.reasons, licenceCleared: false },
    owner.state === 'clear' ? ['clear signal is a label read only — licence itself is never cleared here'] : []);
}

// 3. assBuilder — owner: escapeAssText passes bidi U+202E + control
// U+0007 into ASS dialogue; formatAssTimestamp(1e12) emits
// '277777777:46:40.00' (no ceiling).
export function strictEscapeAssText(text: unknown): StrictResult<{ escaped: string }> {
  if (typeof text !== 'string' || text.length > 2000) return block(['caption text corrupt/oversized']);
  if (INVISIBLE.test(text) || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text)) {
    return block(['caption text carries bidi/invisible/control characters — withheld, not rendered spoofable']);
  }
  return pass({ escaped: escapeAssText(text) });
}
export function strictAssTimestamp(seconds: unknown, maxSec = 3600): StrictResult<{ timestamp: string }> {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0 || seconds > maxSec) {
    return block([`cue time ${String(seconds)}s is corrupt or beyond the ${maxSec}s reel ceiling — no invented timestamp`]);
  }
  return pass({ timestamp: formatAssTimestamp(seconds) });
}

// 4. approvalIntegrity — owner: fingerprint+audit blind to
// symbol-keyed / non-enumerable / array-extra props (identical
// fingerprint, audit safe:true); verifyApprovalBinding('') =
// 'unbound_legacy' trust-on-first-use.
export function strictApprovalContentAudit(value: unknown): StrictResult<{
  safe: boolean; hiddenPaths: string[];
}> {
  const hidden: string[] = [];
  const seen = new Set<object>();
  const walk = (v: unknown, path: string, depth: number): void => {
    if (depth > 32) { hidden.push(`${path} (too deep)`); return; }
    if (!v || typeof v !== 'object' || seen.has(v)) return;
    seen.add(v);
    for (const sym of Object.getOwnPropertySymbols(v)) {
      hidden.push(`${path}[${String(sym)}] (symbol-keyed, fingerprint-invisible)`);
    }
    for (const [k, desc] of Object.entries(Object.getOwnPropertyDescriptors(v))) {
      if (Array.isArray(v) && k === 'length') continue;
      if (!desc.enumerable) hidden.push(`${path}.${k} (non-enumerable, fingerprint-invisible)`);
      if (desc.get || desc.set) hidden.push(`${path}.${k} (accessor, value can change between reads)`);
      if (Array.isArray(v) && !/^(0|[1-9]\d*)$/.test(k)) {
        hidden.push(`${path}.${k} (array extra property, fingerprint-invisible)`);
      }
      if ('value' in desc) walk(desc.value, `${path}.${k}`, depth + 1);
    }
    seen.delete(v);
  };
  walk(value, '$', 0);
  const owner = auditFingerprintSafety(value);
  const all = [...hidden, ...owner.corruptPaths];
  if (all.length) return block([`approval content carries fingerprint-invisible/corrupt values: ${all.join('; ')}`]);
  return pass({ safe: owner.safe, hiddenPaths: [] },
    owner.unsafePaths.length ? [`legacy-unsafe paths: ${owner.unsafePaths.join('; ')}`] : []);
}
export function strictStoredFingerprint(stored: unknown): StrictResult<{ fingerprint: string }> {
  if (typeof stored !== 'string' || !/^[0-9a-f]{16}$/.test(stored)) {
    return block(['stored approval fingerprint missing/malformed — never read as legacy trust-on-first-use']);
  }
  return pass({ fingerprint: stored });
}

// 5. bgmSourcing — owner: parse THROWS on non-string title/license
// or non-array genres/tags; Infinity duration kept; bidi titles
// pass. bgmLicenceRank trusts licenceCode over label (cc0 code +
// CC-BY-NC label ranks 0). rank admits NaN duration (agency),
// duplicate ids share mood-fit. sniffAudioKind: any ftyp = audio,
// throws on null (pinned in tests; guard covers parse/rank).
const BGM_STR_FIELDS = ['title', 'creator', 'creator_url', 'provider', 'source',
  'license', 'license_version', 'license_url', 'attribution', 'filetype',
  'foreign_landing_url'] as const;
export function strictParseBgmResults(data: unknown): StrictResult<{
  candidates: BgmCandidate[]; dropped: number;
}> {
  if (!isRec(data) || !Array.isArray(data.results)) {
    return block(['BGM catalogue payload corrupt — no candidates invented']);
  }
  const clean: unknown[] = [];
  let dropped = 0;
  for (const raw of data.results) {
    if (!isRec(raw)) { dropped++; continue; }
    let bad = false;
    for (const f of BGM_STR_FIELDS) {
      if (raw[f] !== undefined && raw[f] !== null && typeof raw[f] !== 'string') bad = true;
      if (typeof raw[f] === 'string' && INVISIBLE.test(raw[f] as string)) bad = true;
    }
    if (raw.genres !== undefined && !Array.isArray(raw.genres)) bad = true;
    if (raw.tags !== undefined && !Array.isArray(raw.tags)) bad = true;
    if (raw.duration !== undefined && raw.duration !== null
        && (typeof raw.duration !== 'number' || !Number.isFinite(raw.duration) || raw.duration < 0)) bad = true;
    if (typeof raw.url !== 'string' || INVISIBLE.test(raw.url)) bad = true;
    if (bad) { dropped++; continue; }
    clean.push(raw);
  }
  let candidates: BgmCandidate[];
  try { candidates = parseOpenverseAudioResults({ results: clean }); }
  catch { return block(['BGM catalogue parse failed on cleaned rows — fail closed']); }
  const seenIds = new Set<string>();
  const deduped = candidates.filter((c) => {
    if (seenIds.has(c.id)) { dropped++; return false; }
    seenIds.add(c.id);
    const codeSaysFree = ['cc0', 'by', 'by-sa', 'pdm'].includes(c.licenceCode);
    if (codeSaysFree && !commercialAllowedForLicence(c.licence)) { dropped++; return false; }
    if (c.durationSec !== null && !Number.isFinite(c.durationSec)) { dropped++; return false; }
    return true;
  });
  return pass({ candidates: deduped, dropped },
    dropped ? [`${dropped} corrupt/mismatched BGM row(s) dropped, disclosed`] : []);
}
export function strictRankBgmCandidates(
  candidates: unknown, opts: { mode?: unknown; reelDurationSec?: unknown } = {},
): StrictResult<{ ranked: BgmCandidate[]; dropped: number }> {
  if (!Array.isArray(candidates)) return block(['BGM candidate list corrupt']);
  const mode = opts.mode === undefined ? 'agency' : opts.mode;
  if (mode !== 'agency' && mode !== 'personal') return block(['BGM mode corrupt — agency strictness never assumed away']);
  const reel = opts.reelDurationSec === undefined ? 30 : opts.reelDurationSec;
  if (typeof reel !== 'number' || !Number.isFinite(reel) || reel <= 0 || reel > 3600) {
    return block(['reel duration corrupt — ranking withheld']);
  }
  const seenIds = new Set<string>();
  let dropped = 0;
  const clean = candidates.filter((c): c is BgmCandidate => {
    if (!isRec(c) || typeof c.id !== 'string' || typeof c.licence !== 'string'
        || typeof c.title !== 'string' || INVISIBLE.test(c.title)
        || !Array.isArray(c.genres) || !Array.isArray(c.tags)
        || typeof c.mediaUrl !== 'string') { dropped++; return false; }
    if (c.durationSec !== null && (typeof c.durationSec !== 'number' || !Number.isFinite(c.durationSec))) {
      dropped++; return false;
    }
    if (seenIds.has(c.id)) { dropped++; return false; }
    seenIds.add(c.id);
    const code = typeof c.licenceCode === 'string' ? c.licenceCode : '';
    if (['cc0', 'by', 'pdm'].includes(code) && !commercialAllowedForLicence(c.licence)) {
      dropped++; return false;
    }
    return true;
  });
  return pass(
    { ranked: rankBgmCandidates(clean, { mode, reelDurationSec: reel }), dropped },
    dropped ? [`${dropped} corrupt/duplicate/licence-mismatched candidate(s) dropped`] : [],
  );
}

// 6. store (pure shape, no fs) — owner: normalizeWorkspace THROWS
// on missing voiceProfile / non-array reelRuns; costLimits
// Infinity/1e308 kept (spend cap removed by forged record).
export function strictWorkspaceShape(raw: unknown): StrictResult<{
  id: string; reelRunCount: number;
  costLimits: { maxPerReelUsd: number; maxDailyUsd: number; maxMonthlyUsd: number };
  autoPublishEnabled: false;
}> {
  if (!isRec(raw)) return block(['workspace record is not an object — nothing loaded, nothing invented']);
  if (typeof raw.id !== 'string' || !isValidCreatorId(raw.id)) {
    return block(['workspace id corrupt/traversal-shaped — refused before any path is built']);
  }
  if (!isRec(raw.voiceProfile)) return block(['workspace voiceProfile missing/corrupt — owner normalize would throw; record quarantined disclosed']);
  if (raw.reelRuns !== undefined && !Array.isArray(raw.reelRuns)) {
    return block(['workspace reelRuns is not an array — owner normalize would throw; record quarantined disclosed']);
  }
  if (raw.materials !== undefined && !Array.isArray(raw.materials)) {
    return block(['workspace materials is not an array — record quarantined disclosed']);
  }
  const limits = isRec(raw.costLimits) ? raw.costLimits : {};
  const cap = (v: unknown, fallback: number): number | null =>
    v === undefined ? fallback
      : (typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= 100_000 ? v : null);
  const maxPerReelUsd = cap(limits.maxPerReelUsd, 2);
  const maxDailyUsd = cap(limits.maxDailyUsd, 10);
  const maxMonthlyUsd = cap(limits.maxMonthlyUsd, 100);
  if (maxPerReelUsd === null || maxDailyUsd === null || maxMonthlyUsd === null) {
    return block(['workspace costLimits corrupt/Infinity/absurd — a forged record must not remove the spend cap']);
  }
  const warnings: string[] = [];
  if (raw.autoPublishEnabled === true) warnings.push('stored autoPublishEnabled=true ignored — approval gate stays human');
  return pass({
    id: raw.id,
    reelRunCount: Array.isArray(raw.reelRuns) ? raw.reelRuns.length : 0,
    costLimits: { maxPerReelUsd, maxDailyUsd, maxMonthlyUsd },
    autoPublishEnabled: false,
  }, warnings);
}

// 7. contentSniff — owner: mode 'Agency' (any non-'agency') becomes
// personal, unknown bytes ALLOWED. Unknown BMFF brand reads mp4,
// passes agency. EBML substring search: both names -> webm.
export function strictSniffGate(input: unknown): StrictResult<{
  allowed: boolean; family: string; disclosure: string;
}> {
  if (!isRec(input)) return block(['sniff gate input corrupt']);
  const mode = input.mode === undefined ? 'agency' : input.mode;
  if (mode !== 'agency' && mode !== 'personal') {
    return block(['sniff mode corrupt — personal-mode leniency is never reached by typo']);
  }
  if (!cleanText(input.filename, 255) || /[/\\]/.test(input.filename)) {
    return block(['upload filename corrupt/traversal-shaped/bidi — intake withheld']);
  }
  const head = input.headBytes;
  if (head !== undefined && head !== null && !(head instanceof Uint8Array)) {
    return block(['head bytes corrupt — content unmeasured, intake withheld']);
  }
  if (head instanceof Uint8Array && head.length >= 12
      && String.fromCharCode(...head.slice(4, 8)) === 'ftyp') {
    const sniff = sniffContent(head);
    if (/unlisted BMFF brand/.test(sniff.detail ?? '')) {
      if (mode === 'agency') {
        return block([`unlisted BMFF brand "${String.fromCharCode(...head.slice(8, 12))}" — family assumed, not measured; agency intake withheld pending ffprobe`]);
      }
      return pass({ allowed: true, family: sniff.family, disclosure: sniff.disclosure },
        ['unlisted BMFF brand assumed MP4-family in personal mode — ffprobe verification owed']);
    }
  }
  if (head instanceof Uint8Array && head.length >= 4
      && head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3) {
    const text = String.fromCharCode(...head.slice(0, Math.min(head.length, 4096)));
    if (text.includes('webm') && text.includes('matroska')) {
      return block(['EBML head names both webm and matroska — DocType ambiguous, family unmeasured']);
    }
  }
  const gate = sniffGateForUpload({ filename: input.filename, headBytes: head ?? null, mode });
  if (!gate.allowed) return block(gate.blocks.length ? gate.blocks : ['sniff gate blocked intake']);
  return pass({ allowed: true, family: gate.sniff.family, disclosure: gate.disclosure }, gate.warns);
}

export const BATCH38_OWNER_FIXES: string[] = [
  '1. licenceRules: negated/expired/all-rights/brand-substring labels must not read commercialAllowed (CC-BY expired, Not Pixabay, fake-pixabay); classifyLicenceNote negated clear-signals (not authorized / no permission granted / not licensed stock) must read restrictive, never clear; reject invisible chars before tokenising (zero-width-split no-commercial).',
  '2. apiAuth: bare /api is an API path (normalizer collapses /api/ to /api before the gate); normalize inside checkApiToken so encoded/case/double-slash forms cannot bypass if a caller forgets; non-string path/method/bindHost fail closed, never throw.',
  '3. contentSniff: mode must be exactly personal|agency (typo currently downgrades agency to personal and allows unknown bytes); unlisted BMFF brand is unmeasured, not assumed mp4 in agency; EBML DocType parsed, not substring-searched over 4KB.',
  '4. bgmSourcing: parse drops corrupt rows, never throws (non-string title/license, non-array genres/tags); Infinity duration dropped; bidi metadata rejected; licenceRank must not trust licenceCode over a restrictive label; rank drops NaN duration + duplicate ids; sniffAudioKind brand check (ftyp video != audio) + null guard.',
  '5. store.normalizeWorkspace: missing voiceProfile / non-array reelRuns/materials degrade disclosed (quarantine), never throw-brick load; costLimits finite + sane-capped (Infinity/1e308 currently remove the spend cap).',
  '6. approvalIntegrity: fingerprint/audit must see symbol-keyed, non-enumerable, accessor and array-extra properties (currently invisible collisions, audit safe:true); empty/malformed stored fingerprint is corrupt, not unbound_legacy trust-on-first-use.',
  '7. assBuilder: escapeAssText strips/blocks bidi + control chars; formatAssTimestamp sane ceiling (1e12 currently emits a 277M-hour cue).',
];

// New dry quality options (advisory only, licence honest).
export interface Batch38eQualitySpec {
  id: string; driver: string; dryPlan: string[];
  liveQuotaLanes: QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string, dryPlan: string[],
  liveQuotaLanes: QuotaLane[], licenceNote: string): Batch38eQualitySpec => ({
  id, driver, dryPlan, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH38E_QUALITY_SPECS: Batch38eQualitySpec[] = [
  spec('silent-receipt-zoom', 'sound-off/originality',
    ['scene 1 zooms the creator-supplied proof detail, caption = that detail verbatim', 'no figure appears that is not in buyerDetail'],
    ['critique'], 'creator-supplied proof only; sensitive details cropped by creator, never cleared here'),
  spec('objection-caption-first', 'hook/sound-off',
    ['first caption is the creator-supplied real objection, spoken line answers it', 'answer figure from buyerDetail only'],
    ['generation', 'critique'], 'no asset licence implied'),
  spec('two-hand-demo-loop', 'creator material',
    ['<=2 takes, <=10s, both hands demo the supplied action, last frame matches first for loop', 'no face, no documents on camera'],
    ['stt', 'critique'], 'creator-owned footage'),
  spec('quiet-then-normal-voice', 'voice',
    ['creator take: hook near-whisper, payoff at normal level, same take', 'payoff figures verbatim from buyerDetail'],
    ['stt', 'critique'], 'creator voice only; TTS licence verbatim if ever used'),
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
): StrictResult<{ spec: Batch38eQualitySpec; steps: string[] }> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input);
  if (stake.verdict === 'block' || !stake.value) return block(stake.reasons);
  const v: Record<string, string> = {};
  for (const f of fields) {
    if (!cleanText(input[f], 300)) return block([`${f} missing/corrupt/invisible — supplied material only, nothing invented`]);
    v[f] = (input[f] as string).trim();
  }
  const allowed = figures(stake.value);
  const reasons = fields.flatMap((f) => {
    const bad = figures(v[f]).filter((x) => !allowed.includes(x));
    return bad.length ? [`${f} figure(s) ${bad.join(', ')} not in buyerDetail — invented figure withheld`] : [];
  });
  if (reasons.length) return block(reasons);
  return pass({ spec: BATCH38E_QUALITY_SPECS[idx], steps: build(v, stake.value) });
}
export const planSilentReceiptZoom = (input: unknown) =>
  planQuality(0, input, ['proofDetail'], (v, s) => [
    `Open zoomed on supplied proof detail: ${v.proofDetail}`,
    `Caption repeats it verbatim for sound-off; tie to stake: ${s}`,
    'Critique checks legibility; no score or licence is claimed.',
  ]);
export const planObjectionCaptionFirst = (input: unknown) =>
  planQuality(1, input, ['objection', 'answer'], (v, s) => [
    `First caption, verbatim objection: ${v.objection}`,
    `Spoken answer: ${v.answer}`, `Stake verbatim: ${s}`,
  ]);
export const planTwoHandDemoLoop = (input: unknown) =>
  planQuality(2, input, ['action'], (v, s) => [
    `Two hands demo supplied action (<=2 takes, <=10s): ${v.action}`,
    'Last frame matched to first for a clean loop; no documents/credentials on camera.',
    `Stake verbatim: ${s}`,
  ]);
export const planQuietThenNormalVoice = (input: unknown) =>
  planQuality(3, input, ['payoffLine'], (v, s) => [
    'Hook delivered near-whisper in the creator take, payoff at normal level, same take.',
    `Payoff line: ${v.payoffLine}`, `Stake verbatim: ${s}`,
  ]);
