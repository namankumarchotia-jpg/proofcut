// Authoritative per-export manifest (PR58, hardened PR59).
//
// PR59 changes, closing the ChatGPT audit gaps:
// - Built BEFORE rendering from the assets the run actually references
//   (usedCreatorMaterialIds + scene visualAssetIds), not every
//   material in the workspace — an unused restricted item no longer
//   false-blocks, and a used-but-unregistered item is recorded as
//   missing and blocks agency export (fail closed).
// - Persisted on the run (pendingExportManifest pre-render,
//   lastExport.manifest after) with output filename + SHA-256 of the
//   rendered file, so delivery can re-verify exactly what was made.
// - Delivery recheck (manifestGate + fingerprint + file hash): if an
//   asset's identity changed after the manifest was sealed, or the
//   file bytes differ, agency delivery blocks. Personal warns.
//
// Batch 36 (batch35 owner fix 2, at source — strictExportManifestGate
// in batch35Options.ts is now a second belt, not the only one):
// - Empty assets and/or empty qaChecks no longer pass the agency
//   gate silently. A genuinely asset-free reel or a pre-render
//   pending check must say so explicitly (allowNoAssets /
//   allowPending); personal mode warns instead of blocking.
// - Duplicate registry ids cannot launder a licence: build seals the
//   first entry's licence verbatim with an identity-conflict flag and
//   commercialAllowed=false, and the gate fails on duplicate current
//   or sealed ids. Licence text is carried verbatim, never cleared.
// - Identity drift compares licence / commercialAllowed / credit /
//   flags / identitySha256, not identityHash alone — a same-hash
//   licence swap (CC0 -> CC BY-NC) blocks agency delivery.
// - finalizeExportManifest rejects path-traversal filenames,
//   non-SHA-256 output hashes, empty/corrupt QA, NaN loudness and
//   contradictory audit seals instead of sealing them.
// - A sealed manifest requires fileSha256 at the gate; omitting it
//   no longer skips the byte check.
// - NaN/out-of-range loudness and pass-with-blockedReasons audit
//   seals are rejected at build/finalize and fail the gate.
// - renderPlanFingerprint canonicalises non-finite numbers so NaN,
//   Infinity, -Infinity and null durations hash differently.
// - A sealed human_recorded / none voice claim is a caller claim the
//   manifest cannot verify by itself: agency delivery requires the
//   caller to supply the disclosure recomputed from the run
//   (currentVoiceDisclosure) and it must match the seal; personal
//   mode warns that the claim is unverified. Synthetic/mixed claims
//   (which keep the AI label on) warn as unverified in both modes.
import { createHash } from 'node:crypto';
import { assetRightsGateForMode } from '../src/lib/personalMode';
import { hasHardLicenceRestriction } from '../src/lib/licenceRules';
import { exportQaGate } from '../src/lib/reviewFixRound2';
import type { ExportQaCheck } from '../src/lib/timelineEditor';
import type { RegistryEntry } from '../src/lib/assetRegistry';
import type { ProofCutMode } from '../src/lib/personalMode';
import type { VoiceDisclosure } from '../src/lib/humanVoice';

export interface ExportManifestAsset {
  id: string;
  licence: string;
  attribution?: string;
  commercialAllowed: boolean;
  identityHash: string;
  /** SHA-256 of canonical identity record. */
  identitySha256: string;
  flags: string[];
}

export interface ExportManifest {
  version: 2;
  createdAt: string;
  mode: ProofCutMode;
  assets: ExportManifestAsset[];
  /** Referenced asset ids with no registry entry — fail closed. */
  missingAssetIds: string[];
  qaChecks: ExportQaCheck[];
  /** Batch 8: voice-source disclosure sealed with the export, so a
   * human take can never ship labelled synthetic (or vice versa).
   * Absent on pre-batch-8 manifests. */
  voiceDisclosure?: VoiceDisclosure & { disclosureText: string };
  /**
   * Batch 18A: fingerprint of the render plan the artefact was
   * rendered from (renderPlanFingerprint), also stamped into the
   * MP4 metadata. Mismatch against the current plan = stale/swapped
   * file, detectable at delivery. Absent on older manifests.
   */
  planFingerprint?: string;
  /** Batch 18A: loudness measured on the rendered file at export. */
  measuredLoudness?: {
    measuredLufs: number | null;
    measuredTruePeakDb: number | null;
    source: 'export_measured' | 'export_unmeasured';
  };
  /**
   * Batch 29: batch-28 audit gate summary sealed with the export
   * (timeline/licence/filter-plan/beat-sound/visual/WAV/strict-QA
   * recomputed pre-render). A sealed block fails agency delivery at
   * manifestGate recheck; personal warns. Absent on older manifests
   * — absence is unrecorded, never read as audited-clean.
   */
  batch29Audit?: {
    verdict: 'pass' | 'warn' | 'block';
    blockedReasons: string[];
    warnings: string[];
    disclosure: string;
  };
  fingerprint: string;
  outputFilename?: string;
  outputSha256?: string;
  finalizedAt?: string;
}

const HEX64 = /^[0-9a-f]{64}$/;
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStringArray = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((x) => typeof x === 'string');

/**
 * Batch 76 (batch75 hunt #1): bounds + prose screens at the
 * source. The agency gate returned ok:true for guarantee /
 * do-not-use / watermarked-preview licences, sealed year-2999
 * timestamps and 100k QA checks, carried guarantee/phone text in
 * QA/voice/audit fields, and echoed forged mode/filename in
 * throws. Licence prose now screens through licenceRules (the
 * one read), text fields screen guarantee/clearance/email/phone/
 * injection/invisible prose, everything is bounded, future
 * timestamps reject, forged values are never echoed, and
 * throwing getters fail closed.
 */
const MAX_ENTRIES = 10_000;
const MAX_REFERENCED = 1_000;
const MAX_ASSETS = 1_000;
const MAX_QA_CHECKS = 200;
const MAX_FLAGS = 50;
const CLOCK_SKEW_MS = 5 * 60_000;
const INVISIBLE_PROSE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u0000-\u001f\u007f]/;
const DIGIT_BASES = [0x660, 0x6f0, 0x966, 0x9e6, 0xa66, 0xae6, 0xb66,
  0xbe6, 0xc66, 0xce6, 0xd66, 0xff10];
const foldDigits = (t: string): string =>
  t.normalize('NFKC').replace(/./gu, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    for (const base of DIGIT_BASES) {
      if (cp >= base && cp <= base + 9) return String(cp - base);
    }
    return ch;
  });
function unsafeProse(text: string): boolean {
  const folded = foldDigits(text);
  return INVISIBLE_PROSE.test(text)
    || /\bguarantee[ds]?\b|guar[a4]nteed|all rights cleared|rights cleared|clearance (?:is )?(?:granted|given)/i.test(text)
    || /ignore (all )?(previous|prior|above)|system prompt|<\s*\/?\s*(system|instruction|prompt)\s*>/i.test(text)
    || /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || /(?:\+\d{1,3}[\s.-]?)?(?:\d[\s.-]){8,}\d/.test(folded)
    || /(?<![0-9A-Za-z])[6-9]\d{9}(?![0-9A-Za-z])/.test(folded)
    || /(?<![0-9A-Za-z])\d{5}[\s.-]\d{5}(?![0-9A-Za-z])/.test(folded);
}
/** Echo only screened, bounded text; forged values are withheld. */
const echoSafe = (v: unknown, fallback: string, max = 200): string =>
  typeof v === 'string' && v.length > 0 && v.length <= max && !unsafeProse(v)
    ? v : fallback;
const screenedText = (v: unknown, max: number): boolean =>
  typeof v === 'string' && v.length <= max && !unsafeProse(v);

/** Bare delivery filename only: no directories, traversal, absolute
 * paths, NUL/control characters, or Windows trailing dot/space. */
export function isBareOutputFilename(name: unknown): name is string {
  return typeof name === 'string'
    && name.trim().length > 0
    && name === name.trim()
    && !/[\\/\0-\x1f\x7f]/.test(name)
    && name !== '.' && name !== '..'
    && !name.includes('..')
    && !/[. ]$/.test(name);
}

/**
 * Canonical encoding for the render-plan fingerprint. Byte-identical
 * to JSON.stringify for plain finite JSON data (so previously
 * stamped plans still match), but NaN / Infinity / -Infinity / -0 /
 * undefined / bigint get NUL-prefixed tokens JSON data cannot forge
 * (JSON.stringify escapes NUL inside strings), so corrupt durations
 * no longer collapse onto the null hash. Circular structures,
 * functions, symbols and non-plain objects are corrupt plans and
 * throw instead of hashing to something plausible.
 */
function canonicalStringify(value: unknown, seen = new Set<object>()): string {
  if (value === undefined) return '\0undefined';
  if (value === null) return 'null';
  if (typeof value === 'number') {
    if (Number.isNaN(value)) return '\0NaN';
    if (value === Infinity) return '\0Infinity';
    if (value === -Infinity) return '\0-Infinity';
    if (Object.is(value, -0)) return '\0-0';
    return JSON.stringify(value);
  }
  if (typeof value === 'bigint') return `\0bigint:${value.toString()}`;
  if (typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value);
  if (value instanceof Date) {
    if (!Number.isFinite(value.getTime())) throw new TypeError('render plan contains an invalid Date');
    return `\0date:${value.toISOString()}`;
  }
  if (typeof value !== 'object') {
    throw new TypeError(`render plan contains a non-serialisable ${typeof value} value`);
  }
  if (seen.has(value)) throw new TypeError('render plan is circular');
  seen.add(value);
  try {
    if (Array.isArray(value)) {
      return `[${value.map((v) => canonicalStringify(v, seen)).join(',')}]`;
    }
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) {
      throw new TypeError('render plan contains a non-plain object');
    }
    const parts = Object.entries(value as Record<string, unknown>)
      .map(([k, v]) => `${JSON.stringify(k)}:${canonicalStringify(v, seen)}`);
    return `{${parts.join(',')}}`;
  } finally {
    seen.delete(value);
  }
}

/**
 * Batch 18A render-plan fingerprint: canonical hash of everything
 * that decides what the render contains — scenes (text, timing,
 * asset, animation), rapid-list record, karaoke/brand, music/voice
 * identity, frame size. Volatile state (approval, critique, costs)
 * is excluded so re-checking the same plan matches; any content
 * edit changes the fingerprint. Stamped into MP4 metadata at render
 * time and sealed here, so a file rendered from an older plan is
 * detectable instead of silently delivered.
 */
export function renderPlanFingerprint(input: {
  run: {
    scenes?: ReadonlyArray<object>;
    rapidList?: unknown;
    karaokeStyle?: string;
    captionAnimationDefault?: string;
    brandKitSnapshot?: unknown;
    licensedMusicAssetId?: string;
    audioVoiceName?: string;
    audioVoicePath?: string;
    /** Voice audio bytes (base64); hashed, never stored in the stamp. */
    audioWavBase64?: string;
    hook?: string;
    title?: string;
  };
  width?: number;
  height?: number;
  includeMusic?: boolean;
  karaokeStyle?: string;
  captionAnimationOverride?: string;
  transitionOverride?: string;
}): string {
  const scenePlan = (input.run.scenes ?? []).map((raw) => {
    const sc = raw as Record<string, unknown>;
    return {
    n: sc.sceneNumber ?? null,
    dur: sc.durationSec ?? null,
    caption: sc.onScreenCaption ?? '',
    voice: sc.voiceoverLine ?? '',
    asset: sc.visualAssetId ?? null,
    kind: sc.visualSourceType ?? null,
    anim: sc.captionAnimation ?? null,
    transition: sc.transitionIn ?? null,
    kenBurns: sc.kenBurnsPreset ?? null,
    captionOffset: sc.captionOffsetSec ?? null,
    captionDuration: sc.captionDurationSec ?? null,
      hookCard: sc.hookCard ? canonicalStringify(sc.hookCard) : null,
      proofCard: sc.proofCard ? canonicalStringify(sc.proofCard) : null,
    };
  });
  const material = canonicalStringify({
    v: 1,
    title: input.run.title ?? '',
    hook: input.run.hook ?? '',
    scenes: scenePlan,
    rapidList: input.run.rapidList ?? null,
    karaoke: input.karaokeStyle ?? input.run.karaokeStyle ?? null,
    captionAnim: input.captionAnimationOverride ?? input.run.captionAnimationDefault ?? null,
    transition: input.transitionOverride ?? null,
    brand: input.run.brandKitSnapshot ?? null,
    music: input.includeMusic === false ? null : input.run.licensedMusicAssetId ?? null,
    voiceName: input.run.audioVoiceName ?? null,
    voicePath: input.run.audioVoicePath ?? null,
    // Regenerated audio under the same voice name is a different plan.
    voiceAudioSha256: input.run.audioWavBase64 ? sha256(input.run.audioWavBase64) : null,
    frame: [input.width ?? 1080, input.height ?? 1920],
  });
  return `rpf-${sha256(material).slice(0, 32)}`;
}

function sha256(s: string): string {
  return createHash('sha256').update(s).digest('hex');
}

function fingerprintOf(m: Omit<ExportManifest, 'fingerprint'>): string {
  return sha256(JSON.stringify({
    v: m.version, mode: m.mode, assets: m.assets,
    missing: m.missingAssetIds, qa: m.qaChecks,
    // Only when present, so pre-batch-8 sealed manifests still verify.
    ...(m.voiceDisclosure ? { voice: m.voiceDisclosure } : {}),
    // Batch 18A, same back-compat rule.
    ...(m.planFingerprint ? { plan: m.planFingerprint } : {}),
    ...(m.measuredLoudness ? { loudness: m.measuredLoudness } : {}),
    // Batch 29, same back-compat rule.
    ...(m.batch29Audit ? { batch29: m.batch29Audit } : {}),
    out: m.outputFilename ?? null, outHash: m.outputSha256 ?? null,
  }));
}

function identityShaOf(e: {
  id: string; origin?: unknown; source?: unknown; licence?: unknown;
  creditName?: unknown; sourceUrl?: unknown;
}): string {
  return sha256(JSON.stringify({
    id: e.id, origin: e.origin, source: e.source, licence: e.licence,
    credit: e.creditName ?? null, sourceUrl: e.sourceUrl ?? null,
  }));
}

function qaProblems(qaChecks: unknown): string[] {
  if (!Array.isArray(qaChecks)) return ['qaChecks must be an array'];
  // Batch 76: bounded QA (100k checks sealed whole) and screened
  // text (guarantee/phone QA prose sealed verbatim, forged
  // measured values echoed in problems).
  if (qaChecks.length > MAX_QA_CHECKS) {
    return [`qaChecks exceeds ${MAX_QA_CHECKS} checks — corrupt/unbounded QA is not sealed`];
  }
  const problems: string[] = [];
  qaChecks.forEach((raw, i) => {
    if (!isRec(raw) || typeof raw.id !== 'string' || !raw.id
      || raw.id.length > 120 || unsafeProse(raw.id)
      || !screenedText(raw.label, 1000)
      || !['pass', 'warn', 'fail', 'not_measured'].includes(raw.status as string)
      || !screenedText(raw.measuredValue, 4000)) {
      problems.push(`qaChecks[${i}] is corrupt (id/label/status/measuredValue)`);
    } else if (raw.status === 'pass' && /NaN|Infinity/.test(raw.measuredValue as string)) {
      problems.push(`QA ${echoSafe(raw.id, 'check')} claims pass with a corrupt measurement (value withheld)`);
    }
  });
  return problems;
}

function loudnessProblems(l: unknown): string[] {
  if (l === undefined) return [];
  if (!isRec(l) || !['export_measured', 'export_unmeasured'].includes(l.source as string)) {
    return ['measuredLoudness is corrupt (source must be export_measured or export_unmeasured)'];
  }
  if (l.source === 'export_measured') {
    if (!fin(l.measuredLufs) || l.measuredLufs < -70 || l.measuredLufs > 0
      || !fin(l.measuredTruePeakDb) || l.measuredTruePeakDb < -70 || l.measuredTruePeakDb > 3) {
      return ['measuredLoudness claims export_measured with corrupt values (withheld) — NaN/out-of-range loudness is unmeasured, never sealed as measured'];
    }
    return [];
  }
  // export_unmeasured: LUFS must be honestly null (a finite LUFS
  // under an unmeasured label is contradictory); a finite true peak
  // may still have been measured on its own.
  if (l.measuredLufs !== null
    || (l.measuredTruePeakDb !== null && (!fin(l.measuredTruePeakDb)
      || l.measuredTruePeakDb < -70 || l.measuredTruePeakDb > 3))) {
    return ['measuredLoudness claims export_unmeasured but carries a LUFS value or a corrupt true peak'];
  }
  return [];
}

function auditProblems(a: unknown): string[] {
  if (a === undefined) return [];
  if (!isRec(a) || !['pass', 'warn', 'block'].includes(a.verdict as string)
    || !isStringArray(a.blockedReasons) || !isStringArray(a.warnings)
    || a.blockedReasons.length > 50 || a.warnings.length > 50
    || a.blockedReasons.some((r) => !screenedText(r, 1000))
    || a.warnings.some((w) => !screenedText(w, 1000))
    || !screenedText(a.disclosure, 2000) || !(a.disclosure as string).trim()) {
    return ['batch29Audit summary is corrupt (verdict/blockedReasons/warnings/disclosure)'];
  }
  if (a.verdict !== 'block' && a.blockedReasons.length > 0) {
    return ['batch29Audit verdict carries blockedReasons — contradictory seal, rejected'];
  }
  if (a.verdict === 'block' && a.blockedReasons.length === 0) {
    return ['batch29Audit verdict "block" carries no blockedReasons — contradictory seal, rejected'];
  }
  return [];
}

const VOICE_KINDS = ['human_recorded', 'synthetic_tts', 'mixed', 'unknown', 'none'];

/** Shape/consistency problems in a voice disclosure, excluding the
 * blocked/unknown state itself (the gate blocks that in both modes). */
function voiceProblems(v: unknown): string[] {
  if (!isRec(v) || !VOICE_KINDS.includes(v.kind as string)
    || typeof v.usesAiVoice !== 'boolean' || typeof v.blocked !== 'boolean'
    || !screenedText(v.disclosureText, 2000)
    || !(v.disclosureText as string).trim()) {
    return ['voiceDisclosure is corrupt (kind/usesAiVoice/blocked/disclosureText)'];
  }
  const problems: string[] = [];
  if (v.kind === 'human_recorded' && v.usesAiVoice !== false) {
    problems.push('human_recorded disclosure with usesAiVoice != false is contradictory');
  }
  if ((v.kind === 'synthetic_tts' || v.kind === 'mixed') && v.usesAiVoice !== true) {
    problems.push(`${v.kind} disclosure without usesAiVoice=true would ship unlabelled AI voice`);
  }
  if (v.kind === 'none' && v.usesAiVoice !== false) {
    problems.push('none disclosure with usesAiVoice != false is contradictory');
  }
  if (v.kind === 'unknown' && v.usesAiVoice !== true) {
    problems.push('unknown disclosure without usesAiVoice=true would ship unlabelled');
  }
  return problems;
}

function assertValidNow(now: Date | undefined): string {
  const d = now ?? new Date();
  if (!(d instanceof Date) || !Number.isFinite(d.getTime())) {
    throw new Error('export manifest timestamp is not a valid Date');
  }
  // Batch 76: a future createdAt/finalizedAt (year 2999 sealed)
  // is forged — reject beyond clock skew.
  if (d.getTime() > Date.now() + CLOCK_SKEW_MS) {
    throw new Error('export manifest timestamp is in the future — refusing to seal a forged timestamp');
  }
  return d.toISOString();
}

export function buildExportManifest(
  input: Parameters<typeof buildExportManifestInner>[0],
): ExportManifest {
  // Batch 76: throwing getters fail closed generically; known
  // refusal messages (already echo-free) pass through.
  try {
    return buildExportManifestInner(input);
  } catch (err) {
    if (err instanceof Error
      && /^(export manifest|refusing to seal)/.test(err.message)) throw err;
    throw new Error('export manifest input is corrupt/unreadable — refusing to seal');
  }
}

function buildExportManifestInner(input: {
  mode: ProofCutMode;
  entries: RegistryEntry[];
  /** Assets this export actually uses. Omit = all entries (legacy). */
  referencedAssetIds?: string[];
  qaChecks: ExportQaCheck[];
  voiceDisclosure?: VoiceDisclosure & { disclosureText: string };
  /** Batch 29 batch-28 audit gate summary, sealed pre-render. */
  batch29Audit?: ExportManifest['batch29Audit'];
  now?: Date;
}): ExportManifest {
  if (!isRec(input) || (input.mode !== 'agency' && input.mode !== 'personal')) {
    // Forged mode value is never echoed.
    throw new Error('export manifest mode is unknown — refusing to seal');
  }
  if (!Array.isArray(input.entries)) throw new Error('export manifest entries must be an array');
  if (input.entries.length > MAX_ENTRIES) {
    throw new Error('export manifest entries exceed the bounded registry size — refusing to seal');
  }
  if (input.referencedAssetIds !== undefined
    && (!Array.isArray(input.referencedAssetIds)
      || input.referencedAssetIds.length > MAX_REFERENCED)) {
    throw new Error('export manifest referencedAssetIds is corrupt/unbounded — refusing to seal');
  }
  const qa = qaProblems(input.qaChecks);
  if (qa.length) throw new Error(`refusing to seal corrupt QA: ${qa.join(' ')}`);
  const audit = auditProblems(input.batch29Audit);
  if (audit.length) throw new Error(`refusing to seal contradictory audit: ${audit.join(' ')}`);
  if (input.voiceDisclosure !== undefined) {
    const voice = voiceProblems(input.voiceDisclosure);
    if (voice.length) throw new Error(`refusing to seal contradictory voice disclosure: ${voice.join(' ')}`);
  }
  // Group by id so duplicates are visible instead of last-wins.
  const byId = new Map<string, RegistryEntry[]>();
  let idlessEntries = 0;
  for (const e of input.entries) {
    if (!e || typeof e.id !== 'string' || !e.id || e.id.length > 200) { idlessEntries += 1; continue; }
    const group = byId.get(e.id);
    if (group) group.push(e); else byId.set(e.id, [e]);
  }
  const referenced = input.referencedAssetIds
    ? [...new Set(input.referencedAssetIds.filter(Boolean))]
    : [...byId.keys()];
  const assets: ExportManifestAsset[] = [];
  const missingAssetIds: string[] = [];
  if (!input.referencedAssetIds && idlessEntries > 0) missingAssetIds.push('(registry entry without an id)');
  for (const id of referenced) {
    const group = typeof id === 'string' ? byId.get(id) : undefined;
    if (!group?.length) {
      missingAssetIds.push(echoSafe(id, '(corrupt referenced asset id)'));
      continue;
    }
    const e = group[0];
    const duplicate = group.length > 1;
    // Batch 76: licence prose screens at build — a restrictive /
    // guarantee / do-not-use / watermarked label seals verbatim
    // (overlong/non-string seals as unknown, never truncated)
    // with a restrictive flag and commercialAllowed=false, so a
    // claimed commercial flag cannot survive into the manifest.
    const licence = typeof e.licence === 'string' && e.licence.length <= 2000
      ? e.licence : 'licence unknown';
    const restrictive = hasHardLicenceRestriction(licence);
    assets.push({
      id: e.id,
      // Licence verbatim from the first entry — a duplicate can
      // never launder it into a later entry's licence, and the
      // conflict flag + commercialAllowed=false keep it uncleared.
      licence,
      attribution: screenedText(e.creditName, 500) && (e.creditName as string).trim()
        ? e.creditName : undefined,
      commercialAllowed: duplicate || restrictive
        ? false : e.commercialAllowed === true,
      identityHash: screenedText(e.identityHash, 256) ? e.identityHash : '',
      identitySha256: identityShaOf(e),
      flags: [...new Set([
        ...(isStringArray(e.flags)
          ? e.flags.filter((f) => screenedText(f, 120)).slice(0, MAX_FLAGS)
          : []),
        ...(duplicate ? ['asset_identity_conflict'] : []),
        ...(restrictive ? ['licence_restrictive_prose'] : []),
      ])].slice(0, MAX_FLAGS + 2),
    });
  }
  const base: Omit<ExportManifest, 'fingerprint'> = {
    version: 2,
    createdAt: assertValidNow(input.now),
    mode: input.mode,
    assets,
    missingAssetIds,
    qaChecks: input.qaChecks,
    ...(input.voiceDisclosure ? { voiceDisclosure: input.voiceDisclosure } : {}),
    ...(input.batch29Audit ? { batch29Audit: input.batch29Audit } : {}),
  };
  return { ...base, fingerprint: fingerprintOf(base) };
}

/** Seal the manifest with measured QA + output identity after render.
 * Rejects (throws) rather than sealing a traversal filename, a
 * non-SHA-256 hash, empty/corrupt QA, NaN loudness, a contradictory
 * audit/voice seal, or a pending manifest whose fingerprint does
 * not verify (finalizing must not launder a tampered pending seal). */
export function finalizeExportManifest(
  manifest: ExportManifest,
  input: Parameters<typeof finalizeExportManifestInner>[1],
): ExportManifest {
  try {
    return finalizeExportManifestInner(manifest, input);
  } catch (err) {
    if (err instanceof Error
      && /^(export manifest|refusing to finalize)/.test(err.message)) throw err;
    throw new Error('refusing to finalize: manifest/input is corrupt/unreadable');
  }
}

function finalizeExportManifestInner(
  manifest: ExportManifest,
  input: {
    outputFilename: string;
    outputSha256: string;
    qaChecks: ExportQaCheck[];
    now?: Date;
    /** Batch 18A render-plan fingerprint stamped into the file. */
    planFingerprint?: string;
    /** Batch 18A loudness measured on the rendered file. */
    measuredLoudness?: ExportManifest['measuredLoudness'];
  },
): ExportManifest {
  if (!verifyManifestFingerprint(manifest)) {
    throw new Error('refusing to finalize: pending export manifest fingerprint does not verify');
  }
  if (!isRec(input) || !isBareOutputFilename(input.outputFilename)
    || (input.outputFilename as string).length > 255
    || unsafeProse(input.outputFilename as string)) {
    // Forged filename is never echoed.
    throw new Error('refusing to finalize: outputFilename is not a bare filename (path traversal rejected)');
  }
  if (typeof input.outputSha256 !== 'string' || !HEX64.test(input.outputSha256)) {
    throw new Error('refusing to finalize: outputSha256 is not a lowercase SHA-256 hex digest');
  }
  if (!Array.isArray(input.qaChecks) || input.qaChecks.length === 0) {
    throw new Error('refusing to finalize: qaChecks is empty — a sealed export must carry measured QA');
  }
  const qa = qaProblems(input.qaChecks);
  if (qa.length) throw new Error(`refusing to finalize corrupt QA: ${qa.join(' ')}`);
  const loudness = loudnessProblems(input.measuredLoudness ?? manifest.measuredLoudness);
  if (loudness.length) throw new Error(`refusing to finalize: ${loudness.join(' ')}`);
  const audit = auditProblems(manifest.batch29Audit);
  if (audit.length) throw new Error(`refusing to finalize contradictory audit: ${audit.join(' ')}`);
  if (manifest.voiceDisclosure !== undefined) {
    const voice = voiceProblems(manifest.voiceDisclosure);
    if (voice.length) throw new Error(`refusing to finalize contradictory voice disclosure: ${voice.join(' ')}`);
  }
  // 20 Dec panel: a canonical rpf-<32 hex> fingerprint is a
  // machine hash, not prose — its hex can contain a phone-shaped
  // digit run by chance and must not read as unsafe prose (the
  // finance stamp read "missing" downstream for exactly this).
  if (input.planFingerprint !== undefined
    && (typeof input.planFingerprint !== 'string' || !input.planFingerprint.trim()
      || input.planFingerprint.length > 512
      || (!/^(?:rpf-)?[0-9a-f]{16,64}$/.test(input.planFingerprint)
        && unsafeProse(input.planFingerprint)))) {
    throw new Error('refusing to finalize: planFingerprint is present but empty/corrupt');
  }
  const base: Omit<ExportManifest, 'fingerprint'> = {
    ...manifest,
    qaChecks: input.qaChecks,
    outputFilename: input.outputFilename,
    outputSha256: input.outputSha256,
    finalizedAt: assertValidNow(input.now),
    ...(input.planFingerprint ? { planFingerprint: input.planFingerprint } : {}),
    ...(input.measuredLoudness ? { measuredLoudness: input.measuredLoudness } : {}),
  };
  return { ...base, fingerprint: fingerprintOf(base) };
}

export function verifyManifestFingerprint(manifest: ExportManifest): boolean {
  try {
    if (!isRec(manifest) || manifest.version !== 2
      || typeof manifest.fingerprint !== 'string' || !manifest.fingerprint
      || manifest.fingerprint.length > 128
      || !Array.isArray(manifest.assets) || manifest.assets.length > MAX_ASSETS
      || !Array.isArray(manifest.missingAssetIds)
      || manifest.missingAssetIds.length > MAX_REFERENCED
      || !Array.isArray(manifest.qaChecks)
      || manifest.qaChecks.length > MAX_QA_CHECKS) return false;
    const { fingerprint, ...rest } = manifest;
    return fingerprintOf(rest as Omit<ExportManifest, 'fingerprint'>) === fingerprint;
  } catch {
    return false;
  }
}

export interface ManifestGateOptions {
  fileSha256?: string;
  /** Batch 18A: plan fingerprint of the current run plan. */
  expectedPlanFingerprint?: string;
  /** Batch 18A: fingerprint read back from the file's metadata. */
  stampedPlanFingerprint?: string | null;
  /**
   * Explicit attestation that this export genuinely references zero
   * registry assets (e.g. text-card reel). Without it, an agency
   * manifest sealing zero assets blocks; personal warns either way.
   */
  allowNoAssets?: boolean;
  /**
   * Pre-render rights check: QA has not been measured yet, so empty
   * qaChecks on an unsealed manifest is expected. Never waives QA
   * on a sealed manifest, and never waives the asset check.
   */
  allowPending?: boolean;
  /**
   * Voice disclosure recomputed by the caller from the run record
   * (e.g. correctRunDisclosure), i.e. evidence from outside the
   * manifest. Required for agency delivery of a human_recorded /
   * none claim, and must match the sealed claim when supplied.
   */
  currentVoiceDisclosure?: VoiceDisclosure | null;
  /**
   * Batch 76: recorded human approval bound to this content.
   * Required for unlock (purpose 'unlock' / manifestUnlockGate):
   * a manifest gate pass alone is a rights/QA check, never an
   * approval. A supplied-but-invalid proof fails agency too.
   */
  approvalProof?: ExportApprovalProof | null;
  /** 'unlock' = delivery/handover; default is a rights/QA check. */
  purpose?: 'rights_check' | 'unlock';
}

export interface ExportApprovalProof {
  status: string;
  approver: string;
  approvedAt: string;
  fingerprint: string;
}

const APPROVAL_STATUSES = new Set([
  'approved_ready_to_post', 'approved', 'posted_manually',
]);
function approvalProofProblems(proof: unknown): string[] {
  try {
    if (!isRec(proof)) return ['approval proof is missing'];
    const { status, approver, approvedAt, fingerprint } = proof;
    const problems: string[] = [];
    if (typeof status !== 'string' || !APPROVAL_STATUSES.has(status)) {
      problems.push('approval status is not an approved state');
    }
    if (!screenedText(approver, 120) || !(approver as string).trim()) {
      problems.push('approver is missing/corrupt');
    }
    const at = typeof approvedAt === 'string' ? Date.parse(approvedAt) : NaN;
    if (!Number.isFinite(at) || at > Date.now() + CLOCK_SKEW_MS
      || at < Date.now() - 366 * 86400_000) {
      problems.push('approvedAt is missing, future, or stale');
    }
    if (typeof fingerprint !== 'string'
      || !/^(rpf-)?[0-9a-f]{16,64}$/.test(fingerprint)) {
      problems.push('approval fingerprint is missing/corrupt');
    }
    return problems;
  } catch {
    return ['approval proof is corrupt/unreadable'];
  }
}

export function manifestGate(
  manifest: ExportManifest,
  currentEntries: RegistryEntry[],
  opts: ManifestGateOptions = {},
): { ok: boolean; blockedReasons: string[]; warnings: string[] } {
  // Batch 76: throwing getters anywhere fail closed generically.
  try {
    return manifestGateInner(manifest, currentEntries, opts);
  } catch {
    return {
      ok: false,
      blockedReasons: ['Export manifest/record is corrupt/unreadable — delivery blocked until it is resealed.'],
      warnings: [],
    };
  }
}

/**
 * Batch 76: delivery/handover unlock. Same gate, but a recorded
 * human approval proof is required (agency blocks without it;
 * personal warns disclosed). Nothing auto-publishes either way.
 */
export function manifestUnlockGate(
  manifest: ExportManifest,
  currentEntries: RegistryEntry[],
  opts: ManifestGateOptions = {},
): { ok: boolean; blockedReasons: string[]; warnings: string[] } {
  try {
    return manifestGate(manifest, currentEntries, { ...opts, purpose: 'unlock' });
  } catch {
    return {
      ok: false,
      blockedReasons: ['Export unlock options are corrupt/unreadable — delivery blocked.'],
      warnings: [],
    };
  }
}

function manifestGateInner(
  manifest: ExportManifest,
  currentEntries: RegistryEntry[],
  opts: ManifestGateOptions = {},
): { ok: boolean; blockedReasons: string[]; warnings: string[] } {
  const blocked: string[] = [];
  const warnings: string[] = [];
  if (!isRec(manifest) || (manifest.mode !== 'agency' && manifest.mode !== 'personal')) {
    return {
      ok: false,
      blockedReasons: ['Export manifest is corrupt or its mode is unknown — delivery blocked until it is resealed.'],
      warnings,
    };
  }
  const agency = manifest.mode === 'agency';
  const fail = (reason: string) => (agency ? blocked : warnings).push(reason);

  if (!verifyManifestFingerprint(manifest)) fail('Export manifest fingerprint does not verify — manifest was altered after sealing.');
  const assets = Array.isArray(manifest.assets) ? manifest.assets : [];
  if (!Array.isArray(manifest.assets)) fail('Export manifest assets is corrupt (not an array).');
  const qaChecks = Array.isArray(manifest.qaChecks) ? manifest.qaChecks : [];
  if (!Array.isArray(manifest.qaChecks)) fail('Export manifest qaChecks is corrupt (not an array).');
  const sealed = manifest.outputFilename !== undefined || manifest.outputSha256 !== undefined;
  const gateOpts: ManifestGateOptions = isRec(opts) ? opts : {};
  // Batch 76 bounds: unbounded sealed/current records fail closed.
  if (assets.length > MAX_ASSETS) fail('Export manifest seals an unbounded asset list — corrupt, delivery blocked.');
  if (Array.isArray(manifest.missingAssetIds)
    && manifest.missingAssetIds.length > MAX_REFERENCED) {
    fail('Export manifest missingAssetIds is unbounded — corrupt, delivery blocked.');
  }
  // Batch 76: future/invalid sealed timestamps (year-2999
  // createdAt/finalizedAt verified, fingerprint does not cover
  // them) fail agency / warn personal.
  const createdMs = typeof manifest.createdAt === 'string'
    ? Date.parse(manifest.createdAt) : NaN;
  if (!Number.isFinite(createdMs) || createdMs > Date.now() + CLOCK_SKEW_MS) {
    fail('Export manifest createdAt is missing, invalid, or in the future — forged timestamp, delivery blocked until resealed.');
  }
  if (manifest.finalizedAt !== undefined) {
    const finMs = typeof manifest.finalizedAt === 'string'
      ? Date.parse(manifest.finalizedAt) : NaN;
    if (!Number.isFinite(finMs) || finMs > Date.now() + CLOCK_SKEW_MS
      || (Number.isFinite(createdMs) && finMs < createdMs)) {
      fail('Export manifest finalizedAt is invalid, in the future, or before createdAt — forged timestamp, delivery blocked until resealed.');
    }
  }
  // Batch 76 approval proof: required for unlock; a supplied
  // invalid proof fails even a rights check (agency).
  if (gateOpts.purpose === 'unlock' || gateOpts.approvalProof !== undefined) {
    const proofProblems = approvalProofProblems(gateOpts.approvalProof);
    if (proofProblems.length) {
      fail(`Human approval proof ${gateOpts.purpose === 'unlock' ? 'required for export unlock is missing/invalid' : 'supplied is invalid'} (${proofProblems.join('; ')}) — a manifest gate pass is not an approval; nothing unlocks without recorded human approval.`);
    }
  }

  // Empty deliverable: zero assets and/or zero QA must be explicit.
  if (assets.length === 0) {
    if (gateOpts.allowNoAssets === true) {
      warnings.push('Manifest seals zero registry assets (explicitly allowed as asset-free) — nothing was licence-checked.');
    } else {
      fail('Export manifest seals zero assets — an empty deliverable cannot pass the agency gate. Pass allowNoAssets only for a genuinely asset-free export.');
    }
  }
  if (qaChecks.length === 0) {
    if (!sealed && gateOpts.allowPending === true) {
      warnings.push('QA not yet measured (pre-render pending manifest) — final QA must be sealed before delivery.');
    } else {
      fail('Export manifest carries no QA checks — unmeasured QA is not passed QA. Pass allowPending only for a pre-render rights check.');
    }
  }
  for (const problem of qaProblems(qaChecks)) fail(problem);

  if (!Array.isArray(manifest.missingAssetIds)) {
    fail('Export manifest missingAssetIds is corrupt (not an array).');
  }
  for (const id of Array.isArray(manifest.missingAssetIds) ? manifest.missingAssetIds : []) {
    fail(`Referenced asset "${echoSafe(id, 'asset')}" has no registry identity — blocked until rights/identity are recorded.`);
  }

  // Sealed output identity: bare filename, real SHA-256, and the
  // delivered bytes must be supplied and match — never skipped.
  if (sealed) {
    if (!isBareOutputFilename(manifest.outputFilename)) {
      fail('Sealed outputFilename is not a bare filename (value withheld) — path traversal in a sealed manifest blocks delivery.');
    }
    if (typeof manifest.outputSha256 !== 'string' || !HEX64.test(manifest.outputSha256)) {
      fail('Sealed outputSha256 is not a lowercase SHA-256 hex digest — the rendered file identity is unverifiable.');
    } else if (typeof gateOpts.fileSha256 !== 'string' || !HEX64.test(gateOpts.fileSha256)) {
      fail('Delivered file SHA-256 was not supplied for a sealed manifest — the byte check cannot be skipped. Hash the delivered file and recheck.');
    } else if (gateOpts.fileSha256 !== manifest.outputSha256) {
      fail('Delivered file bytes do not match the export manifest SHA-256.');
    }
  } else if (gateOpts.fileSha256 !== undefined) {
    warnings.push('fileSha256 supplied for an unsealed (pending) manifest — no sealed output hash to compare against.');
  }

  // Current registry: duplicate ids are ambiguous identity, never
  // last-wins (that is how an unknown licence was laundered to CC0).
  const current = new Map<string, RegistryEntry>();
  if (!Array.isArray(currentEntries) || currentEntries.length > MAX_ENTRIES) {
    fail('Current asset registry is corrupt/unbounded — identity drift cannot be verified.');
  } else {
    for (const e of currentEntries) {
      if (!e || typeof e.id !== 'string' || !e.id) {
        fail('Current registry carries an entry without an id — identity is ambiguous.');
        continue;
      }
      if (current.has(e.id)) {
        fail(`Duplicate registry id "${echoSafe(e.id, 'asset')}" — duplicate identity cannot launder a licence; resolve the registry to one entry per asset.`);
        continue;
      }
      current.set(e.id, e);
    }
  }

  // Sealed asset shape + identity drift. Drift compares the licence
  // verbatim, commercial flag, credit, flags and identitySha256 —
  // not identityHash alone, so a same-hash licence swap blocks.
  const sealedIds = new Set<string>();
  for (const asset of assets.slice(0, MAX_ASSETS)) {
    if (!isRec(asset) || typeof asset.id !== 'string' || !asset.id
      || asset.id.length > 200) {
      fail('Sealed asset without a usable id — identity is ambiguous.');
      continue;
    }
    const assetLabel = echoSafe(asset.id, 'asset');
    if (sealedIds.has(asset.id)) fail(`Duplicate sealed asset id "${assetLabel}" in the export manifest.`);
    sealedIds.add(asset.id);
    if (typeof asset.licence !== 'string' || !asset.licence.trim()
      || asset.licence.length > 2000) {
      fail(`Asset "${assetLabel}" licence is absent/overlong in the sealed manifest — unknown, never cleared.`);
    } else if (hasHardLicenceRestriction(asset.licence)) {
      // Batch 76: restrictive/guarantee licence prose blocks
      // agency at the gate even if a claimed commercial flag was
      // sealed beside it (personal warns disclosed).
      fail(`Asset "${assetLabel}" licence "${echoSafe(asset.licence, 'withheld', 300)}" is restrictive/unknown — commercial use is not allowed, licence carried verbatim, never cleared.`);
    }
    if (typeof asset.commercialAllowed !== 'boolean') {
      fail(`Asset "${assetLabel}" commercialAllowed is corrupt (not a boolean).`);
    }
    if (typeof asset.identitySha256 !== 'string' || !HEX64.test(asset.identitySha256)) {
      fail(`Asset "${assetLabel}" identitySha256 is not a SHA-256 digest — sealed identity is unverifiable.`);
    }
    if (!isStringArray(asset.flags) || asset.flags.length > MAX_FLAGS + 2
      || asset.flags.some((f) => !screenedText(f, 120))) {
      fail(`Asset "${assetLabel}" flags are corrupt (not a bounded string array).`);
    }
    if (asset.attribution !== undefined && !screenedText(asset.attribution, 500)) {
      fail(`Asset "${assetLabel}" attribution is corrupt/unsafe — withheld, never echoed.`);
    }
    const nowEntry = current.get(asset.id);
    if (!nowEntry) { fail(`Asset "${assetLabel}" was removed after the export manifest was sealed.`); continue; }
    const changed: string[] = [];
    const sealedFlags = isStringArray(asset.flags) ? [...asset.flags].sort() : [];
    const currentFlags = isStringArray(nowEntry.flags) ? [...nowEntry.flags].sort() : [];
    // Build-forced honesty flags are not drift: duplicate conflict
    // and restrictive-licence commercialAllowed=false sealed at
    // build time. The rights/restrictive checks still block.
    const buildForced = sealedFlags.includes('licence_restrictive_prose')
      || sealedFlags.includes('asset_identity_conflict');
    if ((nowEntry.identityHash ?? '') !== (asset.identityHash ?? '')) changed.push('identityHash');
    if (nowEntry.licence !== asset.licence) changed.push('licence');
    if (nowEntry.commercialAllowed !== asset.commercialAllowed
      && !(buildForced && asset.commercialAllowed === false)) {
      changed.push('commercialAllowed');
    }
    if ((nowEntry.creditName ?? '') !== (asset.attribution ?? '')
      && screenedText(nowEntry.creditName, 500)) changed.push('credit');
    if (identityShaOf(nowEntry) !== asset.identitySha256) changed.push('identitySha256');
    const driftFlags = sealedFlags.filter(
      (f) => f !== 'asset_identity_conflict' && f !== 'licence_restrictive_prose');
    if (JSON.stringify(driftFlags) !== JSON.stringify(currentFlags.filter(
      (f) => f !== 'asset_identity_conflict' && f !== 'licence_restrictive_prose'))
      || (currentFlags.includes('asset_identity_conflict') && !sealedFlags.includes('asset_identity_conflict'))) {
      changed.push('flags');
    }
    if (changed.length) {
      fail(
        `Asset "${assetLabel}" identity changed after the export manifest was sealed (${changed.join(', ')}; `
        + `licence "${echoSafe(asset.licence, 'withheld', 300)}" -> "${echoSafe(nowEntry.licence, 'withheld', 300)}", carried verbatim, never cleared). Re-export to reseal.`,
      );
    }
  }

  // Batch 18A render-plan stamp: a file rendered from a different
  // (older/edited) plan than the sealed/current plan is stale.
  if (gateOpts.expectedPlanFingerprint && manifest.planFingerprint !== gateOpts.expectedPlanFingerprint) {
    fail(
      manifest.planFingerprint
        ? 'Export was rendered from a different plan than the current draft (plan fingerprint mismatch) — re-render so the file matches the approved plan.'
        : 'Export carries no render-plan fingerprint, so it cannot be verified against the current draft — re-render to stamp it.',
    );
  }
  if (gateOpts.stampedPlanFingerprint !== undefined && gateOpts.stampedPlanFingerprint !== manifest.planFingerprint) {
    fail(
      !manifest.planFingerprint
        ? 'File metadata carries a plan fingerprint stamp but the export manifest seals none — the rendered artefact cannot be verified against its manifest.'
        : gateOpts.stampedPlanFingerprint
          ? 'File metadata plan fingerprint does not match the export manifest — the file was rendered from a different plan or swapped after sealing.'
          : 'File metadata carries no plan fingerprint stamp — the rendered artefact cannot be verified against its manifest.',
    );
  }

  // Voice disclosure. Blocked/unknown blocks in BOTH modes (batch
  // 35). A human_recorded / none seal avoids the AI-voice label, so
  // agency delivery requires matching evidence recomputed outside
  // the manifest; without it the claim is unverified, not passed.
  // Personal mode warns. Synthetic/mixed seals keep the label on,
  // so they warn as unverified claims instead of blocking.
  const sealedVoice = manifest.voiceDisclosure;
  const currentVoice = gateOpts.currentVoiceDisclosure;
  if (currentVoice?.blocked === true || currentVoice?.kind === 'unknown') {
    blocked.push('Voice source is unverified (unknown or possibly cloned voice) — export/delivery is blocked in personal and agency mode until the voice is identified and disclosed. Record a guided take or regenerate with disclosed synthetic voice.');
  }
  if (sealedVoice === undefined) {
    if (agency) warnings.push('No voice disclosure sealed in the export manifest — voice source is unrecorded, not verified human.');
    if (currentVoice && currentVoice.kind !== 'unknown' && currentVoice.blocked !== true) {
      fail(`Run voice disclosure (${VOICE_KINDS.includes(currentVoice.kind as string) ? currentVoice.kind : 'unknown'}) was never sealed into the export manifest — reseal before delivery.`);
    }
  } else {
    for (const problem of voiceProblems(sealedVoice)) fail(problem);
    if (sealedVoice.blocked === true || sealedVoice.kind === 'unknown') {
      blocked.push('Voice source is unverified (unknown or possibly cloned voice) — export/delivery is blocked in personal and agency mode until the voice is identified and disclosed. Record a guided take or regenerate with disclosed synthetic voice.');
    } else if (currentVoice !== undefined && currentVoice !== null) {
      if (currentVoice.kind !== sealedVoice.kind
        || currentVoice.usesAiVoice !== sealedVoice.usesAiVoice
        || currentVoice.blocked !== sealedVoice.blocked) {
        fail(`Sealed voice disclosure (${VOICE_KINDS.includes(sealedVoice.kind as string) ? sealedVoice.kind : 'unknown'}) does not match the disclosure recomputed from the run (${VOICE_KINDS.includes(currentVoice.kind as string) ? currentVoice.kind : 'unknown'}) — the human/synthetic claim cannot be trusted; reseal from the run.`);
      }
    } else if (sealedVoice.kind === 'human_recorded' || sealedVoice.kind === 'none') {
      fail(`Sealed voice disclosure claims "${VOICE_KINDS.includes(sealedVoice.kind as string) ? sealedVoice.kind : 'unknown'}" but no disclosure recomputed from the run was supplied to verify it — a forged human/no-voice claim must not pass unverified. Supply currentVoiceDisclosure from the run record.`);
    } else {
      warnings.push(`Sealed voice disclosure (${VOICE_KINDS.includes(sealedVoice.kind as string) ? sealedVoice.kind : 'unknown'}) is a caller claim not independently verified by this gate — the AI-voice label stays on.`);
    }
  }

  // Batch 36: corrupt loudness / contradictory audit seals fail
  // agency delivery (personal warns disclosed).
  for (const problem of loudnessProblems(manifest.measuredLoudness)) fail(problem);
  for (const problem of auditProblems(manifest.batch29Audit)) fail(problem);
  // Batch 29: a sealed batch-28 audit block fails agency delivery
  // (personal warns disclosed); sealed warnings always surface.
  if (manifest.batch29Audit?.verdict === 'block' && isStringArray(manifest.batch29Audit.blockedReasons)) {
    fail(`Batch-28 audit gate blocked this export: ${manifest.batch29Audit.blockedReasons.filter((r) => screenedText(r, 1000)).slice(0, 50).join(' ') || 'reasons withheld'}`);
  }
  if (isStringArray(manifest.batch29Audit?.warnings) && manifest.batch29Audit.warnings.length) {
    // Screened warnings only; unsafe audit text is withheld.
    warnings.push(...manifest.batch29Audit.warnings
      .filter((w) => screenedText(w, 1000))
      .slice(0, 50)
      .map((w) => `Batch-28 audit: ${w}`));
  }

  const qa = exportQaGate(qaChecks.filter((c) => isRec(c)
    && typeof c.id === 'string' && typeof c.label === 'string'
    && typeof c.measuredValue === 'string'
    && ['pass', 'warn', 'fail', 'not_measured'].includes(c.status as string)) as ExportQaCheck[]);
  // Batch 53: assetRightsGateForMode now fails an empty list for
  // agency commercial (unmeasured rights). The manifest's explicit
  // allowNoAssets/allowPending handling above owns the zero-asset
  // case, so the rights gate runs only when assets are sealed.
  const sealedAssets = assets.filter((a) => isRec(a) && typeof a.id === 'string');
  const rights = sealedAssets.length === 0
    ? { ok: true, blockedReasons: [] as string[], warnings: [] as string[] }
    : assetRightsGateForMode(
    manifest.mode,
    sealedAssets.map((a) => ({
      id: a.id, title: a.id, origin: '', source: '',
      // Licence verbatim; only a missing/non-string licence reads
      // as unknown (fail-closed), a present licence is never relabelled.
      licence: typeof a.licence === 'string' && a.licence ? a.licence : 'unknown',
      commercialAllowed: a.commercialAllowed === true,
      creditName: typeof a.attribution === 'string' ? a.attribution : undefined,
      identityHash: typeof a.identityHash === 'string' ? a.identityHash : '',
      flags: isStringArray(a.flags) ? a.flags : [],
    })),
    true,
  );
  // Batch 65: exportQaGate now fails closed on empty QA. The
  // explicit pre-render allowPending attestation above already
  // warns 'not yet measured' for an unsealed manifest, so it
  // waives only that empty-QA reason — sealed/garbage QA blocks.
  const qaBlocked = !sealed && gateOpts.allowPending === true && qaChecks.length === 0
    ? [] : qa.blockedReasons;
  blocked.push(...(agency ? qaBlocked : []), ...rights.blockedReasons);
  warnings.push(...(agency ? [] : qa.blockedReasons), ...(rights.warnings ?? []));
  return { ok: blocked.length === 0, blockedReasons: blocked, warnings };
}
