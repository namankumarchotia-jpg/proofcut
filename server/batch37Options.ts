// Batch 37 child B — five NEW dry quality options (local only).
// The batch36 BG five (local-proof-originality, hook-figure-ledger,
// one-take-desk-proof, mute-first-storyboard, voice-hook-rehearsal)
// are already built in batch36Options.ts, so these are new shapes
// aimed at the same dry drivers (originality / hook / creator
// material / sound-off / voice). Hard rules for every option:
//   - dry plan only: providerCalls 0, publishes false,
//     approvalEffect 'none_advisory_only', human approval gate on;
//   - stake = creator-supplied buyerDetail ONLY — a generated hook
//     is never accepted as the stake, and any figure named must
//     appear verbatim in that buyerDetail (invented figures block);
//   - corrupt/placeholder/invisible input blocks fail-closed;
//   - licence text is never cleared; no score/price is claimed.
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
const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb]/;
const cleanText = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max && !INVISIBLE.test(v);
const posInt = (v: unknown, max: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && Number.isInteger(v) && v >= 1 && v <= max;
const figures = (s: string) =>
  [...s.matchAll(/\d[\d,]*(?:\.\d+)?/g)].map((m) => m[0].replace(/,/g, ''));
const contentWords = (s: string) =>
  new Set(s.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/)
    .filter((w) => w.length >= 4));

export interface Batch37QualitySpec {
  id: string; driver: string; dryPlan: string[];
  liveQuotaLanes: QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (
  id: string, driver: string, dryPlan: string[],
  liveQuotaLanes: QuotaLane[], licenceNote: string,
): Batch37QualitySpec => ({
  id, driver, dryPlan, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});

export const BATCH37_QUALITY_SPECS: Batch37QualitySpec[] = [
  spec('counterfactual-proof-swap', 'originality',
    ['creator supplies own before/after observation', 'only the supplied change is claimed, figures from buyerDetail only'],
    ['generation', 'critique'], 'creator material only; any stock stays licence-verbatim, never cleared'),
  spec('hook-objection-open', 'hook',
    ['hook opens on a creator-supplied real objection', 'answer withheld to scene 3+, figure from buyerDetail only'],
    ['generation', 'critique'], 'no asset licence implied'),
  spec('hands-only-proof-take', 'creator material',
    ['<=2 takes, <=10s, hands + proof object, no face needed', 'sensitive documents/credentials never on camera'],
    ['stt', 'critique'], 'creator-owned footage'),
  spec('caption-echo-ladder', 'sound-off',
    ['each caption echoes a content word from its spoken line', '<=7 words per caption, figures from buyerDetail only'],
    ['critique'], 'no asset licence implied'),
  spec('pause-before-payoff-voice', 'voice',
    ['creator take pauses 0.4-1.0s before the payoff line', 'payoff figures checked verbatim against buyerDetail'],
    ['stt', 'critique'], 'creator voice only; TTS licence verbatim if used'),
];

/** Stake gate: buyerDetail only. A hook field is rejected outright
 * so generated copy can never masquerade as the creator's stake. */
function stakeGate(input: Record<string, unknown>): StrictResult<string> {
  if (input.hook !== undefined && input.buyerDetail === undefined) {
    return block(['stake must be the creator-supplied buyerDetail — the generated hook is never substituted']);
  }
  const stake = input.buyerDetail;
  if (!cleanText(stake, 500)) {
    return block(['buyerDetail missing/corrupt/invisible — nothing invented to fill it']);
  }
  if (/\[.*\]|placeholder|lorem|todo/i.test(stake)) {
    return block(['buyerDetail is a placeholder — withheld']);
  }
  return pass(stake.trim());
}

function figureGate(stake: string, texts: Array<[string, string]>): string[] {
  const allowed = figures(stake);
  const reasons: string[] = [];
  for (const [label, text] of texts) {
    const bad = figures(text).filter((f) => !allowed.includes(f));
    if (bad.length) {
      reasons.push(`${label} figure(s) ${bad.join(', ')} not in supplied buyerDetail — invented figure withheld`);
    }
  }
  return reasons;
}

/** 1. Originality: before/after swap from the creator's own life. */
export function planCounterfactualProofSwap(input: unknown): StrictResult<{
  spec: Batch37QualitySpec; steps: string[];
}> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input); if (stake.verdict === 'block') return block(stake.reasons);
  if (!cleanText(input.before, 200) || !cleanText(input.after, 200)) {
    return block(['before and after (own observations) are both required — originality is not stock-sourced']);
  }
  if (input.before.trim().toLowerCase() === input.after.trim().toLowerCase()) {
    return block(['before and after are identical — no change to show, swap withheld']);
  }
  const reasons = figureGate(stake.value!, [['before', input.before], ['after', input.after]]);
  if (reasons.length) return block(reasons);
  return pass({ spec: BATCH37_QUALITY_SPECS[0], steps: [
    `Open on the supplied before: ${input.before.trim()}`,
    `Cut to the supplied after: ${input.after.trim()}`,
    `Tie the change to the stake verbatim: ${stake.value}`,
    'Claim only that supplied change; critique checks it, nothing asserts a score.',
  ] });
}

/** 2. Hook: open on a real supplied objection, answer late. */
export function planHookObjectionOpen(input: unknown): StrictResult<{
  spec: Batch37QualitySpec; hookLine: string; answerScene: number;
}> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input); if (stake.verdict === 'block') return block(stake.reasons);
  if (!cleanText(input.objection, 160)) {
    return block(['objection (a real one the creator has heard) is required — never invented']);
  }
  if (!cleanText(input.hookLine, 160)) return block(['hookLine missing/corrupt']);
  const shared = [...contentWords(input.objection)]
    .filter((w) => contentWords(input.hookLine as string).has(w));
  if (!shared.length) {
    return block(['hookLine shares no content word with the supplied objection — it does not open on it']);
  }
  const reasons = figureGate(stake.value!, [['hookLine', input.hookLine], ['objection', input.objection]]);
  if (reasons.length) return block(reasons);
  if (!posInt(input.answerScene, 12) || input.answerScene < 3) {
    return block(['answerScene must be >=3 — answering in scene 1-2 kills the open loop']);
  }
  return pass({
    spec: BATCH37_QUALITY_SPECS[1],
    hookLine: input.hookLine.trim(), answerScene: input.answerScene,
  });
}

const SENSITIVE_ON_CAMERA = /\b(otp|password|pin|aadhaar|pan card|bank statement|card number|cvv|passport)\b/i;

/** 3. Creator material: hands-only proof, no face required. */
export function planHandsOnlyProofTake(input: unknown): StrictResult<{
  spec: Batch37QualitySpec;
  takes: Array<{ take: number; seconds: number; shot: string }>;
}> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input); if (stake.verdict === 'block') return block(stake.reasons);
  if (!cleanText(input.proofObject, 160) || !cleanText(input.action, 120)) {
    return block(['proofObject and action are required — a real thing, really handled, on camera']);
  }
  if (SENSITIVE_ON_CAMERA.test(`${input.proofObject} ${input.action}`)) {
    return block(['sensitive document/credential named — never filmed; pick a safe proof object']);
  }
  const reasons = figureGate(stake.value!, [['proofObject', input.proofObject], ['action', input.action]]);
  if (reasons.length) return block(reasons);
  return pass({ spec: BATCH37_QUALITY_SPECS[2], takes: [
    { take: 1, seconds: 4, shot: `Hands only: ${input.action.trim()} the ${input.proofObject.trim()}, stake verbatim: ${stake.value}` },
    { take: 2, seconds: 6, shot: `Hold the ${input.proofObject.trim()} still filling frame; no face, no stock substitute` },
  ] });
}

/** 4. Sound-off: captions echo their spoken line, short enough muted. */
export function planCaptionEchoLadder(input: unknown): StrictResult<{
  spec: Batch37QualitySpec;
  scenes: Array<{ scene: number; caption: string; echoedWords: string[] }>;
}> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input); if (stake.verdict === 'block') return block(stake.reasons);
  if (!Array.isArray(input.pairs) || input.pairs.length < 3 || input.pairs.length > 12) {
    return block(['pairs must be 3..12 supplied {caption, spoken} lines — the real track, not a sample']);
  }
  const reasons: string[] = [];
  const scenes = input.pairs.map((raw, i) => {
    if (!isRec(raw) || !cleanText(raw.caption, 90) || !cleanText(raw.spoken, 300)) {
      reasons.push(`pair ${i + 1} caption/spoken missing or corrupt`);
      return { scene: i + 1, caption: '', echoedWords: [] as string[] };
    }
    const caption = raw.caption.trim();
    if (caption.split(/\s+/).length > 7) {
      reasons.push(`caption ${i + 1} is over 7 words — unreadable muted at scene pace`);
    }
    const echoed = [...contentWords(caption)]
      .filter((w) => contentWords(raw.spoken as string).has(w));
    if (!echoed.length) {
      reasons.push(`caption ${i + 1} echoes no content word from its spoken line — muted viewer loses the thread`);
    }
    reasons.push(...figureGate(stake.value!, [[`caption ${i + 1}`, caption]]));
    return { scene: i + 1, caption, echoedWords: echoed };
  });
  if (reasons.length) return block(reasons);
  return pass({ spec: BATCH37_QUALITY_SPECS[3], scenes });
}

/** 5. Voice: deliberate pause before the payoff, creator take only. */
export function planPauseBeforePayoffVoice(input: unknown): StrictResult<{
  spec: Batch37QualitySpec; pauseSec: number; steps: string[];
}> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input); if (stake.verdict === 'block') return block(stake.reasons);
  if (input.voiceSource !== 'creator_take') {
    return block([`voiceSource ${String(input.voiceSource)} — only a creator take rehearses here; unknown/cloned voice never ships unlabelled`]);
  }
  if (!cleanText(input.payoffLine, 200)) return block(['payoffLine missing/corrupt']);
  const pause = input.pauseSec;
  if (typeof pause !== 'number' || !Number.isFinite(pause) || pause < 0.4 || pause > 1.0) {
    return block([`pauseSec=${String(pause)} must be 0.4..1.0 — shorter is no beat, longer reads as a stall`]);
  }
  const reasons = figureGate(stake.value!, [['payoffLine', input.payoffLine]]);
  if (reasons.length) return block(reasons);
  return pass({ spec: BATCH37_QUALITY_SPECS[4], pauseSec: pause, steps: [
    `Record the setup, then hold a ${pause}s pause (room tone, no music swell invented).`,
    `Deliver the payoff verbatim: ${input.payoffLine.trim()}`,
    'Transcribe dry (stt lane counted live); figures must match buyerDetail before human approval.',
  ] });
}

/* =====================================================================
 * Batch 37 part C — problem hunt guards (appended; child B quality
 * options above untouched). Fresh modules probed (not b34 stake/clip/
 * caption/template/posting/timeline/audio, not b35 bgmArranger/
 * costLedger/exportManifest/agencyApprovalToken/creatorReviewGate/
 * distillation/eyesAndEars, not b36 quotaBudget/apiGuard/rateLimit/
 * opsHealth/trendAttestation/memeCard/providerHealth/jobDeadline):
 * deliveryAuth, workspaceIdentity, hookVariants,
 * providerVerification, resourceGuards, transitionPresets,
 * voiceTakeImport (pure helpers only). Probes in-memory/temp only;
 * no real ledger/store/data file read or written. Guards strict +
 * fail-closed; nothing approves/posts/spends/publishes; licence
 * verbatim never cleared; human approval gate stays on.
 * ===================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import { deliveryGate, normalizeDeliveryFilename, type DeliveryWorkspace, type DeliveryVerdict } from './deliveryAuth';
import { parseIdentityConfig, authorizeIdentity, type IdentityConfig, type IdentityVerdict } from './workspaceIdentity';
import { parseProviderHooks, type HookVariantInput } from './hookVariants';
import { isVerificationStale, applyProviderVerifications, type ProviderVerification } from './providerVerification';
import { sweepExpiredTempEntries, checkUploadCapacity, type SweepResult, type UploadCapacityVerdict } from './resourceGuards';
import { guardFlashDensity, inkblotMatchCut, slowShutterSwipe, flashCutMontage, type BuiltPreset, type FlashDensityVerdict } from './transitionPresets';
import {
  parseSilenceDetectOutput, deriveSpeechSegments, alignSegmentsToScenes,
  type SilenceSpan, type SpeechSegment, type VoiceTakeSceneInput, type SegmentSceneAssignment,
} from './voiceTakeImport';
import type { ProviderProbeResult } from '../src/types/studio';

const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const saneClock = (v: unknown): v is number => fin(v) && v > 0 && v < 4_102_444_800_000; // <2100

export const BATCH37_OWNER_FIXES = [
  '1 workspaceIdentity: authorizeIdentity allows POST /api/%63reators/ws1 and /api/review/../creators/ws1 with NO token (raw path prefix match, no decode/dot-segment collapse); an editor reaches /api/creators/ws1/%61pproval-token (owner-only check is a raw substring); parseIdentityConfig silently lets a duplicate token resolve to the LAST user (alice/carol same token -> carol) and a duplicate membership silently overwrite the role. Normalize path+method before matching; reject duplicate users/tokens/memberships at parse.',
  '2 deliveryAuth: deliveryGate(ws,"") and deliveryGate(ws,"../../etc/passwd") return ok:true agencyLinked:false cacheable; an NFD request (cafe+combining acute) misses an NFC-linked agency clip and passes as unlinked personal media (normalizeDeliveryFilename never NFC-normalizes; ADS colon out.mp4:evil and double-encoded out%252emp4 also miss); duplicate linked clips for one filename resolve to the FIRST, so approved-first + revoked-second serves ok; resolveDeliveryFile follows a symlink inside dir to /etc/hostname. Empty/traversal/encoded/ADS names fail closed, NFC-normalize, ambiguous duplicates block, realpath must stay inside dir.',
  '3 hookVariants: parseProviderHooks only checks digit PRESENCE in source, so hook "Save 600" admits provider "Save 99999 rupees guaranteed"; Devanagari digits, spelled figures ("ninety thousand", "fifty percent", "lakh rupees") and negation flips pass with no source figure; non-string hooks coerce ("[object Object]", "12345", "true"), bidi controls pass, maxTitleChars NaN disables the cap, and buildHookVariantPrompt splices topic newlines raw (prompt injection lines). Validate figures by value across digit scripts + spelled numbers, string-only hooks, finite cap, flatten prompt fields.',
  '4 providerVerification: a forged/future verifiedAt (2999) is never stale and applyProviderVerifications restores status Working with httpStatus 999; isVerificationStale(x, NaN)=false; load keeps duplicate provider rows last-wins, configured:"false" (string) loads as true, latency/httpStatus accept any number; recordProviderVerification stores providerId "../../etc" and checkedAt "garbage" verbatim. Future/garbage/duplicates fail closed, slug ids, bounded latency/status, boolean configured.',
  '5 resourceGuards: sweepExpiredTempEntries prefixes:[""] matches EVERYTHING (deleted keep.txt in temp probe), maxAgeMs negative deletes brand-new files; checkUploadCapacity ok:true with maxBytes NaN (1TB upload), freeBytes NaN, headroomBytes NaN (neededBytes NaN) or negative (neededBytes -900); freeDiskBytes(unknown dir)=Infinity reads as unlimited capacity. Non-empty specific prefixes, finite positive age/capacity/headroom, unknown free space is unmeasured not infinite.',
  '6 transitionPresets: guardFlashDensity([NaN x5]) ok:true maxInAnySecond 0 (photosensitivity guard blind to corrupt times); inkblotMatchCut NaN duration/offset/centre emits duration=NaN filter with a "clamped" warning; slowShutterSwipe fps 0 emits Infinity durations and width "1080,evil" splices raw into scale= (filter-graph injection if a caller passes strings); flashCutMontage NaN clip duration emits trim end=NaN, totalDurationSec NaN. Finite/range-validate every numeric and dimension at source.',
  '7 voiceTakeImport (pure helpers): parseSilenceDetectOutput keeps silence_end 99 past a NaN total; deriveSpeechSegments([{20,30}],10) invents speech segment 0-20s beyond the 10s take, NaN spans silently vanish (dropped:0); alignSegmentsToScenes accepts NaN/negative scene durations (target invented as 0.1s, segment still placed) and overlapping segments with no problem flag. Spans must lie inside a finite total, sorted non-overlapping, durations finite positive, corrupt input disclosed not dropped.',
] as const;

/* 1 DELIVERY */
export function strictDeliveryFilename(filename: unknown): StrictResult<string> {
  if (!cleanText(filename, 255)) return block(['filename missing/corrupt/invisible — legacy deliveryGate(ws,"") returns ok:true cacheable']);
  const name = filename.trim();
  if (name !== name.normalize('NFC')) return block(['filename is not NFC-normalized — legacy NFD request misses the NFC-linked agency clip and passes as personal media']);
  if (/[/\\]/.test(name) || name === '.' || name === '..') return block([`filename "${name}" carries a path — legacy gate passes "../../etc/passwd" as unlinked; delivery names are basenames only`]);
  if (name.includes(':')) return block(['filename carries ":" — Windows ADS form (out.mp4:evil) misses the recorded gate name']);
  if (/%[0-9a-f]{2}/i.test(name)) return block(['filename carries percent-encoding — encoded/double-encoded names miss the recorded gate name; decode at the route, pass the plain name here']);
  if (/[. ]$/.test(name)) return block(['filename ends in dot/space — Windows strips these, so the gate name and the served file can differ']);
  if (!/\.[a-z0-9]{2,5}$/i.test(name)) return block(['filename has no plain media extension — unmeasured delivery target blocked']);
  return pass(name);
}
export function strictDeliveryGate(
  ws: DeliveryWorkspace | null | undefined, filename: unknown, now: unknown = new Date(),
): StrictResult<DeliveryVerdict> {
  const name = strictDeliveryFilename(filename);
  if (name.verdict === 'block') return block(name.reasons);
  if (!ws || !isRec(ws)) return block(['workspace unreadable — delivery authorization unmeasured, file not served']);
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) return block(['clock corrupt — authorization expiry unmeasured, blocked']);
  const wanted = normalizeDeliveryFilename(name.value!);
  const linked = (Array.isArray(ws.agencyClipDrafts) ? ws.agencyClipDrafts : []).filter((c: any) => {
    const reel = (Array.isArray(ws.uploadReels) ? ws.uploadReels : []).find((r: any) => r?.id === c?.uploadReelId);
    const refs = [reel?.clip?.mediaUrl, reel?.clip?.outputFilename, reel?.clip?.audioUrl, c?.outputFilename, c?.audioUrl, c?.mediaUrl];
    return refs.some((u) => typeof u === 'string' && normalizeDeliveryFilename(u.normalize('NFC')) === wanted);
  });
  if (linked.length > 1) {
    return block([`${linked.length} agency clips link to ${name.value} — legacy serves on the FIRST match, so an approved first clip masks a revoked second; ambiguous linkage blocks until deduped`]);
  }
  const verdict = deliveryGate(ws, name.value!, now);
  if (!verdict.ok) return block([verdict.error ?? 'delivery gate blocked']);
  return pass(verdict, verdict.agencyLinked ? ['agency-linked: re-checked per delivery, never cached'] : []);
}
export function strictResolveDeliveryFile(dir: unknown, filename: unknown): StrictResult<string> {
  const name = strictDeliveryFilename(filename);
  if (name.verdict === 'block') return block(name.reasons);
  if (!cleanText(dir, 1024)) return block(['delivery dir missing/corrupt']);
  let realDir: string;
  try { realDir = fs.realpathSync(dir); } catch { return block(['delivery dir unreadable — unmeasured, nothing served']); }
  const candidate = path.join(realDir, name.value!);
  let st: fs.Stats;
  try { st = fs.lstatSync(candidate); } catch { return block([`${name.value} not present in delivery dir — honest miss, no variant guessing`]); }
  if (st.isSymbolicLink()) return block(['delivery entry is a symlink — legacy resolve follows it outside dir (probe: link.mp4 -> /etc/hostname); symlinked delivery blocked']);
  if (!st.isFile()) return block(['delivery entry is not a regular file']);
  const real = fs.realpathSync(candidate);
  if (!real.startsWith(realDir + path.sep)) return block(['resolved file escapes the delivery dir — blocked']);
  return pass(real);
}

/* 2 IDENTITY */
export function normalizeIdentityPath(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw || raw.length > 2048 || INVISIBLE.test(raw)) return null;
  let p = raw.split(/[?#]/)[0];
  for (let i = 0; i < 3; i++) {
    try { const d = decodeURIComponent(p); if (d === p) break; p = d; } catch { return null; }
  }
  p = p.replace(/\\/g, '/');
  const segs: string[] = [];
  for (const seg of p.split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') { segs.pop(); continue; }
    segs.push(seg);
  }
  return `/${segs.join('/')}`;
}
export function strictParseIdentityConfig(env: unknown): StrictResult<IdentityConfig> {
  if (!isRec(env)) return block(['identity env is not an object']);
  const tokensRaw = typeof env.PROOFCUT_USER_TOKENS === 'string' ? env.PROOFCUT_USER_TOKENS : '';
  const membersRaw = typeof env.PROOFCUT_WORKSPACE_MEMBERS === 'string' ? env.PROOFCUT_WORKSPACE_MEMBERS : '';
  const reasons: string[] = [];
  const users = new Set<string>(); const tokenValues = new Set<string>();
  for (const part of tokensRaw.split(',').filter((s) => s.trim())) {
    const i = part.indexOf(':');
    if (i <= 0) { reasons.push(`user-token entry "${part.trim()}" malformed — legacy silently skips it`); continue; }
    const user = part.slice(0, i).trim(); const token = part.slice(i + 1).trim();
    if (!user || !token) reasons.push('user-token entry has empty user or token');
    if (users.has(user)) reasons.push(`duplicate user "${user}" — legacy last token silently wins`);
    if (tokenValues.has(token)) reasons.push(`token shared by more than one user (incl. "${user}") — legacy resolveIdentity returns the LAST match, identity confusion`);
    users.add(user); tokenValues.add(token);
  }
  const memberKeys = new Set<string>();
  for (const part of membersRaw.split(';').filter((s) => s.trim())) {
    const [ws, user, role] = part.split(':').map((s) => s?.trim());
    if (!ws || !user || !['viewer', 'editor', 'owner'].includes(role ?? '')) {
      reasons.push(`membership entry "${part.trim()}" malformed — legacy silently skips it`); continue;
    }
    const key = `${ws}:${user}`;
    if (memberKeys.has(key)) reasons.push(`duplicate membership ${key} — legacy last role silently wins (probe: editor overwritten by viewer)`);
    memberKeys.add(key);
    if (users.size && !users.has(user)) reasons.push(`membership for unknown user "${user}" — no token can ever resolve to it`);
  }
  if (reasons.length) return block(reasons);
  return pass(parseIdentityConfig({ PROOFCUT_USER_TOKENS: tokensRaw, PROOFCUT_WORKSPACE_MEMBERS: membersRaw }));
}
export function strictAuthorizeIdentity(input: unknown): StrictResult<IdentityVerdict> {
  if (!isRec(input) || !isRec(input.cfg)) return block(['identity input/config corrupt']);
  const method = typeof input.method === 'string' ? input.method.trim().toUpperCase() : '';
  if (!/^[A-Z]+$/.test(method)) return block([`method ${String(input.method)} corrupt`]);
  const p = normalizeIdentityPath(input.path);
  if (!p) return block(['path corrupt/undecodable — blocked, never waved through']);
  const workspaceId = input.workspaceId === null || input.workspaceId === undefined ? null : input.workspaceId;
  if (workspaceId !== null && !cleanText(workspaceId, 128)) return block(['workspaceId corrupt']);
  const seg = p.split('/').filter(Boolean);
  if (seg[0] === 'api' && seg[1] === 'creators' && seg[2] && workspaceId !== null && seg[2] !== workspaceId) {
    return block([`path workspace "${seg[2]}" does not match authorized workspace "${String(workspaceId)}" — mismatch blocked`]);
  }
  // Authorize the NORMALIZED path only (legacy allowed
  // /api/%63reators/ws1 and /api/review/../creators/ws1 tokenless).
  const verdict = authorizeIdentity({
    cfg: input.cfg as unknown as IdentityConfig,
    presentedToken: typeof input.presentedToken === 'string' ? input.presentedToken : undefined,
    method, path: p, workspaceId: workspaceId as string | null,
  });
  if (!verdict.allowed) return block([verdict.reason]);
  return pass(verdict);
}

/* 3 HOOK VARIANTS */
const DIGIT_SCRIPTS: Record<string, string> = {};
'०१२३४५६७८९٠١٢٣٤٥٦٧٨٩০১২৩৪৫৬৭৮৯'.split('').forEach((ch, i) => { DIGIT_SCRIPTS[ch] = String(i % 10); });
const normalizeDigits = (s: string) => s.replace(/./gu, (ch) => DIGIT_SCRIPTS[ch] ?? ch);
const figuresOf = (s: string) => [...normalizeDigits(s).matchAll(/\d[\d,]*(?:\.\d+)?/g)].map((m) => m[0].replace(/,/g, ''));
const NUMBER_WORDS = /\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|lakh|crore|million|billion|percent|half|double|triple)\b/i;
export function strictParseProviderHooks(rawText: unknown, input: unknown): StrictResult<string[]> {
  if (typeof rawText !== 'string' || !rawText || rawText.length > 20_000) return block(['provider hook payload missing/oversized — unmeasured, template fallback is the honest label']);
  if (!isRec(input) || !cleanText(input.hook, 300)) return block(['source hook missing/corrupt/invisible']);
  for (const f of ['title', 'topic'] as const) {
    if (input[f] !== undefined && !cleanText(input[f], 300)) return block([`${f} corrupt/invisible`]);
  }
  if (input.buyerDetail !== undefined && !cleanText(input.buyerDetail, 600)) {
    return block(['buyerDetail corrupt/invisible — stake ledger unmeasured, no figure admitted']);
  }
  if (input.maxTitleChars !== undefined && !posInt(input.maxTitleChars, 140)) {
    return block([`maxTitleChars=${String(input.maxTitleChars)} must be a positive integer — legacy NaN silently disables the title cap`]);
  }
  let parsed: unknown;
  try { parsed = JSON.parse(rawText.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim()); } catch { return block(['provider hooks are not JSON — unmeasured, no hooks invented']); }
  if (!isRec(parsed) || !Array.isArray(parsed.hooks)) return block(['provider hooks payload has no hooks array']);
  const source = `${input.hook} ${typeof input.title === 'string' ? input.title : ''} ${typeof input.topic === 'string' ? input.topic : ''}`;
  // Batch 38: figures bind to the buyerDetail stake ledger ONLY —
  // a figure in the generated hook/title/topic authorizes nothing.
  const ledger = typeof input.buyerDetail === 'string' ? input.buyerDetail : '';
  const sourceFigs = figuresOf(ledger);
  const sourceNegated = /\b(not|never|no|don'?t|isn'?t)\b/i.test(source);
  const warnings: string[] = []; const clean: string[] = [];
  parsed.hooks.forEach((item, i) => {
    if (typeof item !== 'string') { warnings.push(`hook ${i + 1} is not a string — coercion ("[object Object]"/"12345"/"true") is never admitted`); return; }
    const text = item.replace(/\s+/g, ' ').trim();
    if (!text || text.length > 140 || INVISIBLE.test(text)) { warnings.push(`hook ${i + 1} empty/oversized/invisible — bidi controls never admitted`); return; }
    const figs = figuresOf(text);
    if (figs.some((f) => !sourceFigs.includes(f))) {
      warnings.push(`hook ${i + 1} figure(s) ${figs.join(',')} not in buyerDetail ledger — hook/title/topic figures authorize nothing, incl. Devanagari digits`); return;
    }
    if (NUMBER_WORDS.test(text) && !NUMBER_WORDS.test(ledger) && !sourceFigs.length) {
      warnings.push(`hook ${i + 1} carries a spelled figure ("ninety thousand"/"fifty percent"/"lakh") with no buyerDetail ledger figure — invented claim withheld`); return;
    }
    if (/\b(guaranteed|guarantee|promise[sd]?)\b/i.test(text) && !/\b(guaranteed|guarantee|promise[sd]?)\b/i.test(ledger)) {
      warnings.push(`hook ${i + 1} adds a guarantee the buyerDetail never made`); return;
    }
    const negated = /\b(not|never|no|don'?t|isn'?t)\b/i.test(text);
    if (negated !== sourceNegated) { warnings.push(`hook ${i + 1} flips negation vs source — meaning changed, withheld`); return; }
    clean.push(text);
  });
  if (!clean.length) return block(['no provider hook survived strict validation — honest template fallback, nothing dressed as provider output'], warnings);
  const legacy = parseProviderHooks(JSON.stringify({ hooks: clean }), input as unknown as HookVariantInput);
  if (!legacy.length) return block(['source parser rejects all strict survivors — unmeasured'], warnings);
  return pass(legacy, warnings);
}
export function strictHookPromptFields(input: unknown): StrictResult<{ hook: string; title: string; topic: string }> {
  if (!isRec(input) || !cleanText(input.hook, 300)) return block(['hook missing/corrupt']);
  const flat = (v: unknown): string | null => {
    if (v === undefined) return '';
    if (!cleanText(v, 300)) return null;
    return (v as string).replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
  };
  const hook = flat(input.hook); const title = flat(input.title); const topic = flat(input.topic);
  if (hook === null || title === null || topic === null) return block(['hook/title/topic corrupt/invisible']);
  if (/\b(ignore (all |the )?(rules|instructions)|system prompt|output only)\b/i.test(`${title} ${topic}`)) {
    return block(['title/topic carries instruction-shaped text — legacy splices topic newlines raw into the provider prompt; flatten and rephrase']);
  }
  return pass({ hook, title, topic });
}

/* 4 PROVIDER VERIFICATION — guard does NO file IO. */
const PROVIDER_SLUG = /^[a-z0-9][a-z0-9._-]*$/i;
export function strictProviderVerifications(rows: unknown, nowMs: unknown): StrictResult<Map<string, ProviderVerification>> {
  if (!saneClock(nowMs)) return block(['clock corrupt — legacy isVerificationStale(x, NaN)=false, so anything reads fresh']);
  if (!Array.isArray(rows)) return block(['saved verifications are not an array — unmeasured, no seat restored as Working']);
  const reasons: string[] = []; const out = new Map<string, ProviderVerification>();
  rows.forEach((raw, i) => {
    if (!isRec(raw)) { reasons.push(`verification row ${i + 1} is not an object`); return; }
    const { providerId, verifiedAt, latencyMs, httpStatus, configured } = raw;
    if (!cleanText(providerId, 64) || !PROVIDER_SLUG.test(providerId)) { reasons.push(`row ${i + 1} providerId corrupt (legacy stores "../../etc")`); return; }
    if (out.has(providerId)) { reasons.push(`duplicate verification for ${providerId} — legacy last row silently wins`); return; }
    const t = typeof verifiedAt === 'string' ? Date.parse(verifiedAt) : NaN;
    if (!Number.isFinite(t)) { reasons.push(`${providerId} verifiedAt garbage — legacy record stores it verbatim`); return; }
    if (t > (nowMs as number)) { reasons.push(`${providerId} verified in the future (${String(verifiedAt)}) — legacy never calls it stale and restores Working`); return; }
    if (latencyMs !== null && latencyMs !== undefined && (!fin(latencyMs) || latencyMs < 0 || latencyMs > 600_000)) {
      reasons.push(`${providerId} latencyMs=${String(latencyMs)} corrupt`); return;
    }
    if (httpStatus !== null && httpStatus !== undefined && (!posInt(httpStatus, 599) || httpStatus < 100)) {
      reasons.push(`${providerId} httpStatus=${String(httpStatus)} corrupt — legacy restores Working with status 999`); return;
    }
    if (typeof configured !== 'boolean') { reasons.push(`${providerId} configured is not boolean — legacy "false" (string) loads as true`); return; }
    out.set(providerId, {
      providerId, verifiedAt: verifiedAt as string,
      latencyMs: (latencyMs as number | null) ?? null,
      httpStatus: (httpStatus as number | null) ?? null, configured,
    });
  });
  if (reasons.length) return block(reasons);
  return pass(out);
}
export function strictApplyProviderVerifications(
  providers: unknown, rows: unknown, nowMs: unknown,
): StrictResult<ProviderProbeResult[]> {
  if (!Array.isArray(providers)) return block(['provider rows are not an array']);
  const verified = strictProviderVerifications(rows, nowMs);
  if (verified.verdict === 'block') return block(verified.reasons);
  const applied = applyProviderVerifications(providers as ProviderProbeResult[], verified.value!, nowMs as number);
  const warnings = applied
    .filter((p) => p.status === 'Working' && p.lastVerifiedAt && isVerificationStale(p.lastVerifiedAt, nowMs as number))
    .map((p) => `${p.id} reads Working on a stale verification — retest before trusting`);
  return pass(applied, warnings);
}

/* 5 RESOURCE GUARDS — sweep only on validated input (temp in tests). */
export function strictSweepExpiredTempEntries(dir: unknown, opts: unknown): StrictResult<SweepResult> {
  if (!cleanText(dir, 1024)) return block(['sweep dir missing/corrupt']);
  if (!isRec(opts) || !Array.isArray(opts.prefixes) || opts.prefixes.length === 0) {
    return block(['sweep prefixes required — legacy prefixes:[""] matches every file (probe deleted keep.txt)']);
  }
  for (const p of opts.prefixes) {
    if (!cleanText(p, 64) || (p as string).trim().length < 3 || /[/\\]/.test(p as string)) {
      return block([`sweep prefix ${String(p)} must be a specific plain prefix (>=3 chars, no path) — broad prefixes delete non-temp files`]);
    }
  }
  const maxAgeMs = opts.maxAgeMs === undefined ? 24 * 60 * 60_000 : opts.maxAgeMs;
  if (!fin(maxAgeMs) || maxAgeMs < 60_000 || maxAgeMs > 30 * 24 * 60 * 60_000) {
    return block([`maxAgeMs=${String(maxAgeMs)} must be finite 1min..30d — legacy negative age deletes brand-new files, NaN silently keeps everything`]);
  }
  const now = opts.now === undefined ? Date.now() : opts.now;
  if (!saneClock(now)) return block(['sweep clock corrupt — nothing deleted on an unmeasured clock']);
  return pass(sweepExpiredTempEntries(dir, { prefixes: opts.prefixes as string[], maxAgeMs, now }));
}
export function strictCheckUploadCapacity(params: unknown): StrictResult<UploadCapacityVerdict> {
  if (!isRec(params)) return block(['capacity params are not an object']);
  const { sizeBytes, maxBytes, freeBytes, headroomBytes } = params;
  if (!fin(sizeBytes) || sizeBytes <= 0) return block([`sizeBytes=${String(sizeBytes)} corrupt`]);
  if (!fin(maxBytes) || maxBytes <= 0) return block([`maxBytes=${String(maxBytes)} corrupt — legacy NaN cap admits a 1TB upload ok:true`]);
  if (freeBytes === Infinity || freeBytes === undefined) {
    return block(['free disk space unknown — legacy freeDiskBytes(unknown)=Infinity reads as unlimited capacity; unmeasured blocks until measured']);
  }
  if (!fin(freeBytes) || freeBytes < 0) return block([`freeBytes=${String(freeBytes)} corrupt — legacy NaN free space passes ok:true`]);
  if (headroomBytes !== undefined && (!fin(headroomBytes) || headroomBytes < 0)) {
    return block([`headroomBytes=${String(headroomBytes)} corrupt — legacy NaN headroom yields neededBytes NaN ok:true, negative yields neededBytes -900`]);
  }
  const verdict = checkUploadCapacity({ sizeBytes, maxBytes, freeBytes, headroomBytes: headroomBytes as number | undefined });
  if (!verdict.ok) return block([verdict.error ?? 'upload capacity blocked']);
  if (!fin(verdict.neededBytes)) return block(['capacity verdict neededBytes non-finite — blocked']);
  return pass(verdict);
}

/* 6 TRANSITION PRESETS */
const LABEL = /^[A-Za-z0-9_]+$/;
const labelOk = (v: unknown): v is string => typeof v === 'string' && LABEL.test(v.replace(/^\[|\]$/g, ''));
const dimsOk = (w: unknown, h: unknown) => posInt(w, 7680) && posInt(h, 7680);
export function strictFlashDensity(times: unknown): StrictResult<FlashDensityVerdict> {
  if (!Array.isArray(times)) return block(['flash times are not an array — photosensitivity unmeasured, flash preset blocked']);
  const reasons: string[] = [];
  times.forEach((t, i) => {
    if (!fin(t) || t < 0 || t > 3600) reasons.push(`flash time ${i + 1}=${String(t)} corrupt — legacy guardFlashDensity([NaN x5]) returns ok:true`);
  });
  if (reasons.length) return block(reasons);
  const verdict = guardFlashDensity(times as number[]);
  if (!verdict.ok) return block(verdict.violations);
  return pass(verdict);
}
export function strictInkblotMatchCut(params: unknown): StrictResult<BuiltPreset> {
  if (!isRec(params) || !Array.isArray(params.inputLabels) || params.inputLabels.length !== 2 || !params.inputLabels.every(labelOk)) {
    return block(['inkblot needs two plain filter-graph labels']);
  }
  if (!fin(params.offsetSec) || params.offsetSec < 0 || params.offsetSec > 3600) return block([`offsetSec=${String(params.offsetSec)} corrupt — legacy emits offset=NaN`]);
  if (params.durationSec !== undefined && (!fin(params.durationSec) || params.durationSec <= 0)) {
    return block([`durationSec=${String(params.durationSec)} corrupt — legacy emits duration=NaN under a "clamped" warning`]);
  }
  if (params.centre !== undefined) {
    if (!isRec(params.centre) || !fin(params.centre.x) || !fin(params.centre.y)
      || (params.centre.x as number) < 0 || (params.centre.x as number) > 1
      || (params.centre.y as number) < 0 || (params.centre.y as number) > 1) {
      return block(['centre must be finite frame fractions 0..1 — legacy NaN centre splices W*NaN into the expression']);
    }
  }
  let built: BuiltPreset;
  try { built = inkblotMatchCut(params as Parameters<typeof inkblotMatchCut>[0]); }
  catch (e) { return block([e instanceof Error ? e.message : 'inkblot preset refused at source']); }
  if (/NaN|Infinity/.test(built.filterComplex)) return block(['built filter graph carries NaN/Infinity — blocked, never rendered']);
  return pass(built, built.warnings);
}
export function strictSlowShutterSwipe(params: unknown): StrictResult<BuiltPreset> {
  if (!isRec(params) || !Array.isArray(params.inputLabels) || params.inputLabels.length !== 2 || !params.inputLabels.every(labelOk)) {
    return block(['slow-shutter needs two plain filter-graph labels']);
  }
  if (!dimsOk(params.width, params.height)) {
    return block([`width/height ${String(params.width)}x${String(params.height)} must be positive integers — legacy splices width "1080,evil" raw into scale=`]);
  }
  const fps = params.fps === undefined ? 25 : params.fps;
  if (!fin(fps) || fps < 12 || fps > 60) return block([`fps=${String(fps)} corrupt — legacy fps 0 emits Infinity durations`]);
  if (!fin(params.offsetSec) || params.offsetSec < 0 || params.offsetSec > 3600) return block(['offsetSec corrupt']);
  if (params.durationSec !== undefined && (!fin(params.durationSec) || params.durationSec <= 0)) return block(['durationSec corrupt']);
  if (params.blurFrames !== undefined && !posInt(params.blurFrames, 24)) return block(['blurFrames corrupt']);
  let built: BuiltPreset;
  try { built = slowShutterSwipe(params as Parameters<typeof slowShutterSwipe>[0]); }
  catch (e) { return block([e instanceof Error ? e.message : 'slow-shutter preset refused at source']); }
  if (/NaN|Infinity/.test(built.filterComplex)) return block(['built filter graph carries NaN/Infinity — blocked']);
  return pass(built, built.warnings);
}
export function strictFlashCutMontage(params: unknown): StrictResult<ReturnType<typeof flashCutMontage>> {
  if (!isRec(params) || !Array.isArray(params.inputLabels) || params.inputLabels.length < 3 || params.inputLabels.length > 8
    || !params.inputLabels.every(labelOk)) return block(['flash montage needs 3..8 plain labels']);
  if (!dimsOk(params.width, params.height)) return block(['width/height must be positive integers — legacy splices them raw into color=s=']);
  if (!Array.isArray(params.clipDurationsSec) || params.clipDurationsSec.length !== params.inputLabels.length) {
    return block(['clipDurationsSec must match clip count — legacy defaults missing durations silently']);
  }
  const bad = params.clipDurationsSec.findIndex((d) => !fin(d) || (d as number) <= 0);
  if (bad >= 0) return block([`clip ${bad + 1} duration=${String(params.clipDurationsSec[bad])} corrupt — legacy emits trim end=NaN and totalDurationSec NaN`]);
  const fps = params.fps === undefined ? 25 : params.fps;
  if (!fin(fps) || fps < 12 || fps > 60) return block([`fps=${String(fps)} corrupt`]);
  let built: ReturnType<typeof flashCutMontage>;
  try { built = flashCutMontage(params as Parameters<typeof flashCutMontage>[0]); }
  catch (e) { return block([e instanceof Error ? e.message : 'flash montage refused at source']); }
  if (/NaN|Infinity/.test(built.filterComplex) || !fin(built.totalDurationSec)) return block(['built montage carries NaN/Infinity — blocked']);
  const density = strictFlashDensity(built.flashStartTimesSec);
  if (density.verdict === 'block') return block(density.reasons);
  return pass(built, built.warnings);
}

/* 7 VOICE TAKE (pure helpers) */
function spanProblems(spans: unknown, total: unknown, what: string): string[] {
  const reasons: string[] = [];
  if (!fin(total) || total <= 0 || total > 3600) reasons.push(`totalDurationSec=${String(total)} corrupt — legacy keeps silence_end 99 past a NaN total`);
  if (!Array.isArray(spans)) { reasons.push(`${what} are not an array`); return reasons; }
  let prevEnd = -Infinity;
  spans.forEach((raw, i) => {
    if (!isRec(raw) || !fin(raw.startSec) || !fin(raw.endSec)) {
      reasons.push(`${what} ${i + 1} corrupt — legacy NaN spans silently vanish with dropped:0`); return;
    }
    const { startSec, endSec } = raw as { startSec: number; endSec: number };
    if (startSec < 0 || endSec <= startSec) reasons.push(`${what} ${i + 1} span ${startSec}-${endSec} is empty/reversed`);
    if (fin(total) && endSec > (total as number) + 0.001) {
      reasons.push(`${what} ${i + 1} ends at ${endSec}s past the ${String(total)}s take — legacy deriveSpeechSegments([{20,30}],10) invents 0-20s of speech`);
    }
    if (startSec < prevEnd - 0.001) reasons.push(`${what} ${i + 1} overlaps/out-of-order vs previous — alignment by order is unmeasured`);
    prevEnd = Math.max(prevEnd, endSec);
  });
  return reasons;
}
export function strictParseSilenceDetect(stderr: unknown, totalDurationSec: unknown): StrictResult<SilenceSpan[]> {
  if (typeof stderr !== 'string' || stderr.length > 1_000_000) return block(['silencedetect output missing/oversized — segments unmeasured']);
  if (!fin(totalDurationSec) || totalDurationSec <= 0) return block([`totalDurationSec=${String(totalDurationSec)} corrupt`]);
  let spans: SilenceSpan[];
  try { spans = parseSilenceDetectOutput(stderr, totalDurationSec); }
  catch (e) { return block([e instanceof Error ? e.message : 'silencedetect parse refused at source']); }
  const reasons = spanProblems(spans, totalDurationSec, 'silence span');
  if (reasons.length) return block(reasons);
  return pass(spans);
}
export function strictDeriveSpeechSegments(
  silences: unknown, totalDurationSec: unknown, minSegmentSec: unknown = 0.25,
): StrictResult<{ segments: Array<{ startSec: number; endSec: number }>; dropped: number }> {
  const reasons = spanProblems(silences, totalDurationSec, 'silence span');
  if (!fin(minSegmentSec) || minSegmentSec <= 0 || minSegmentSec > 5) reasons.push(`minSegmentSec=${String(minSegmentSec)} corrupt`);
  if (reasons.length) return block(reasons);
  let out: ReturnType<typeof deriveSpeechSegments>;
  try { out = deriveSpeechSegments(silences as SilenceSpan[], totalDurationSec as number, minSegmentSec as number); }
  catch (e) { return block([e instanceof Error ? e.message : 'speech segment derivation refused at source']); }
  const segReasons = spanProblems(out.segments, totalDurationSec, 'speech segment');
  if (segReasons.length) return block(segReasons);
  return pass(out, out.dropped ? [`${out.dropped} sub-${String(minSegmentSec)}s segment(s) dropped as clicks/breaths — disclosed, not merged`] : []);
}
export function strictAlignSegmentsToScenes(segments: unknown, scenes: unknown): StrictResult<SegmentSceneAssignment> {
  if (!Array.isArray(scenes) || scenes.length === 0 || scenes.length > 24) return block(['scenes must be 1..24 — empty scene list aligns nothing honestly']);
  const reasons: string[] = [];
  scenes.forEach((raw, i) => {
    if (!isRec(raw) || !fin(raw.durationSec) || (raw.durationSec as number) <= 0 || (raw.durationSec as number) > 120) {
      reasons.push(`scene ${i + 1} durationSec=${String(isRec(raw) ? raw.durationSec : raw)} corrupt — legacy invents a 0.1s target for NaN/negative durations`);
    }
  });
  if (!Array.isArray(segments)) reasons.push('segments are not an array');
  else {
    let prevEnd = -Infinity;
    segments.forEach((raw, i) => {
      if (!isRec(raw) || !fin(raw.startSec) || !fin(raw.endSec) || !fin(raw.durationSec)) {
        reasons.push(`segment ${i + 1} corrupt — NaN segment timing aligns by accident`); return;
      }
      const s = raw as unknown as SpeechSegment;
      if (s.startSec < 0 || s.endSec <= s.startSec) reasons.push(`segment ${i + 1} span empty/reversed`);
      if (Math.abs(s.durationSec - (s.endSec - s.startSec)) > 0.01) reasons.push(`segment ${i + 1} durationSec disagrees with its span`);
      if (s.startSec < prevEnd - 0.001) reasons.push(`segment ${i + 1} overlaps previous — order-preserving alignment unmeasured`);
      prevEnd = Math.max(prevEnd, s.endSec);
    });
  }
  if (reasons.length) return block(reasons);
  let out: SegmentSceneAssignment;
  try { out = alignSegmentsToScenes(segments as SpeechSegment[], scenes as VoiceTakeSceneInput[]); }
  catch (e) { return block([e instanceof Error ? e.message : 'segment alignment refused at source']); }
  return pass(out, out.unplacedSegmentIndexes.length
    ? [`${out.unplacedSegmentIndexes.length} segment(s) unplaced (extra speech/false starts) — disclosed, silence in unmatched slots, never invented speech`] : []);
}

/* ---- Part C quality options (dry; distinct from child B five) ---- */
export const BATCH37_HUNT_QUALITY_SPECS: Batch37QualitySpec[] = [
  spec('receipt-first-hook', 'hook 2.3 + creator material 0/8',
    ['frame 1 is the creator holding the real receipt/object', 'hook figure copied verbatim from that supplied receipt'],
    ['critique'], 'creator-owned footage/receipt; no stock licence implied'),
  spec('mistake-replay-originality', 'originality 1.5 + creator material 0/8',
    ['creator re-enacts their own past mistake in <=8s', 'script names the supplied cost/consequence, no generic advice'],
    ['stt', 'critique'], 'creator-owned footage'),
  spec('supplied-question-hook', 'hook 2.3',
    ['open on a real supplied audience question verbatim', 'answer withheld to scene 3+, no invented commenter'],
    ['generation', 'critique'], 'question text supplied by creator; commenter identity never fabricated'),
  spec('home-language-hook', 'originality 1.5 + hook 2.3',
    ['creator supplies the hook line in their home language', 'caption carries supplied translation, figure verbatim in both'],
    ['stt', 'critique'], 'creator voice/text only'),
  spec('before-after-desk-proof', 'creator material 0/8 + originality 1.5',
    ['two creator shots, same desk/framing, before vs after', 'difference is the supplied stake, shown not claimed'],
    ['critique'], 'creator-owned footage; any stock stays licence-verbatim, never cleared'),
];
function huntStakeGate(stake: unknown): StrictResult<string> {
  if (!cleanText(stake, 500)) return block(['supplied stake missing/corrupt/invisible — nothing invented to fill it']);
  if (/\[.*\]|placeholder|lorem|todo/i.test(stake)) return block(['stake is a placeholder — withheld']);
  return pass(stake.trim());
}
export function planReceiptFirstHook(input: unknown): StrictResult<{ spec: Batch37QualitySpec; steps: string[] }> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = huntStakeGate(input.stake); if (stake.verdict === 'block') return block(stake.reasons);
  if (!cleanText(input.receiptFigure, 40)) return block(['receiptFigure (verbatim from the supplied receipt/object) required — hook figure is never invented']);
  if (!figuresOf(stake.value!).includes(figuresOf(input.receiptFigure)[0] ?? '')) {
    return block([`receipt figure ${input.receiptFigure} is not in the supplied stake — mismatch withheld until the creator reconciles it`]);
  }
  return pass({ spec: BATCH37_HUNT_QUALITY_SPECS[0], steps: [
    `Frame 1 (0-1s): creator holds the receipt/object to camera, ${input.receiptFigure.trim()} readable.`,
    `Hook line states the stake verbatim: ${stake.value}`,
    'No stock substitute for the receipt shot; human approves before anything ships.',
  ] });
}
export function planMistakeReplay(input: unknown): StrictResult<{ spec: Batch37QualitySpec; takes: Array<{ take: number; seconds: number; shot: string }> }> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = huntStakeGate(input.stake); if (stake.verdict === 'block') return block(stake.reasons);
  if (!cleanText(input.mistake, 200)) return block(["mistake (creator's own, supplied) required — originality cannot be a generic tip"]);
  if (/most people|everyone|nobody/i.test(input.mistake)) return block(["mistake is framed as generic audience behaviour, not the creator's own — rephrase to the supplied personal beat"]);
  return pass({ spec: BATCH37_HUNT_QUALITY_SPECS[1], takes: [
    { take: 1, seconds: 5, shot: `Re-enact the supplied mistake: ${input.mistake.trim()}` },
    { take: 2, seconds: 3, shot: `To camera, stake verbatim: ${stake.value}` },
  ] });
}
export function planSuppliedQuestionHook(input: unknown): StrictResult<{ spec: Batch37QualitySpec; steps: string[] }> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = huntStakeGate(input.stake); if (stake.verdict === 'block') return block(stake.reasons);
  if (!cleanText(input.question, 160) || !input.question.trim().endsWith('?')) {
    return block(['question must be a supplied verbatim question ending in ? — no invented commenter or paraphrase dressed as one']);
  }
  const qFigs = figuresOf(input.question); const stakeFigs = figuresOf(stake.value!);
  if (qFigs.some((f) => !stakeFigs.includes(f))) return block(['question carries a figure absent from the stake — invented-figure hook withheld']);
  if (!posInt(input.answerScene, 12) || (input.answerScene as number) < 3) return block(['answerScene must be >=3 — answering in scene 1-2 kills the open loop']);
  return pass({ spec: BATCH37_HUNT_QUALITY_SPECS[2], steps: [
    `Open on the supplied question verbatim: ${input.question.trim()}`,
    `Withhold the answer to scene ${input.answerScene}; stake verbatim: ${stake.value}`,
    'Human approves; nothing auto-publishes.',
  ] });
}
export function planHomeLanguageHook(input: unknown): StrictResult<{ spec: Batch37QualitySpec; steps: string[] }> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = huntStakeGate(input.stake); if (stake.verdict === 'block') return block(stake.reasons);
  if (!cleanText(input.homeLine, 160) || !cleanText(input.translation, 160)) {
    return block(['homeLine + supplied translation both required — translation is never invented here']);
  }
  if (!/[^\x00-\x7F]/.test(input.homeLine)) return block(['homeLine is plain ASCII — this option is for a supplied home-language line; use the standard hook otherwise']);
  const stakeFigs = figuresOf(stake.value!);
  for (const [f, v] of [['homeLine', input.homeLine], ['translation', input.translation]] as const) {
    const figs = figuresOf(v);
    if (figs.some((x) => !stakeFigs.includes(x))) return block([`${f} figure(s) ${figs.join(',')} not in supplied stake — invented figure withheld`]);
  }
  return pass({ spec: BATCH37_HUNT_QUALITY_SPECS[3], steps: [
    `Creator speaks the supplied home-language hook: ${input.homeLine.trim()}`,
    `Caption shows the supplied translation: ${input.translation.trim()}`,
    'Figure identical in both lines and the stake; human approves the take.',
  ] });
}
export function planBeforeAfterDeskProof(input: unknown): StrictResult<{ spec: Batch37QualitySpec; takes: Array<{ take: number; seconds: number; shot: string }> }> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = huntStakeGate(input.stake); if (stake.verdict === 'block') return block(stake.reasons);
  if (!cleanText(input.before, 160) || !cleanText(input.after, 160)) return block(['before + after (both creator-supplied desk states) required']);
  if (input.before.trim().toLowerCase() === input.after.trim().toLowerCase()) return block(['before and after are identical — no shown difference, no originality claim']);
  return pass({ spec: BATCH37_HUNT_QUALITY_SPECS[4], takes: [
    { take: 1, seconds: 3, shot: `Same desk/framing, before: ${input.before.trim()}` },
    { take: 2, seconds: 3, shot: `Same desk/framing, after: ${input.after.trim()} — stake verbatim: ${stake.value}` },
  ] });
}
