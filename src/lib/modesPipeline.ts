/**
 * Batch 22A — wiring the batch-21 competitor modes into one pipeline:
 * reference-reel recreation, CapCut-style templates, long-form clip
 * finder, semantic stock match, beat-sync cut, posting package and
 * editable timeline export, all landing in ONE approval queue.
 *
 * Dry and deterministic: this module calls no provider, spends no
 * quota and publishes nothing. Where a live analysis would spend
 * quota (reference URL/file -> analysed metadata), the availability
 * check says so plainly and refuses to pretend: no provider, unknown
 * quota, or no connected analysis lane = honest unavailable, with the
 * exact quota plan a live run would reserve BEFORE attempting
 * (server/quotaBudget pattern: reserveAttempt per provider attempt,
 * denial = no call, 429 stops the lane).
 *
 * Approval gate: every entry is `pending_creator_approval` (or
 * `blocked`) with `autoPublish: false`. Approving an entry approves
 * it FOR GENERATION only — the generated draft still waits for its
 * own approval, and nothing posts automatically. Blocked entries
 * (copy audit reject, unfilled template slots, unknown licence
 * blocking readiness) cannot be approved, including after a
 * save/load round-trip: the loader demotes tampered approvals.
 *
 * Licence honesty: reference content is never stored on an entry
 * (the structure summary excludes `auditOnly`), unknown licence is
 * never commercial-allowed, and placeholders stay named.
 */
import {
  auditRecreation,
  extractReferenceStructure,
  planRecreation,
  type BuyerRecreationInput,
  type RecreationAudit,
  type RecreationPlan,
  type ReferenceAnalysisInput,
} from './referenceReel';
import {
  buildAfterEffectsImportScript,
  buildAfterEffectsSpec,
  buildPremiereXml,
  planToTimelineInput,
} from './timelineExport';
import { planBeatSyncCut, trimBeatMapToTimeline, type BeatMap, type BeatSyncPlan } from './beatSyncCut';
import {
  findClips,
  type ClipCandidate,
  type ClipFinderOptions,
  type TranscriptSegment,
} from './clipFinder';
import type {
  StockMatchResult,
  VisualCandidate,
} from './stockSemanticMatch';
import type {
  CatalogueTrackInput,
  SoundMatchOptions,
  SoundMatchRequest,
  TrendSoundMatchResult,
} from './trendSoundMatch';
import { guardedStockMatch, guardedTrendSoundMatch } from './batch30Wiring';
import {
  supplyTrendCatalogue,
  type RecordedMaterialLike,
  type RecordedPlatformSound,
  type TrendCatalogueSupply,
} from './trendCatalogue';
import type { TrendClaimInput } from './trendSoundMatch';
import {
  buildPostingPackage,
  planHookVariants,
  type HookVariant,
  type PostingPackage,
} from './postingPackage';
import {
  auditScriptGate,
  sanitizeScriptAuditRecord,
  type ScriptAuditRecord,
  type ScriptGateInput,
} from './scriptAuditGate';
import {
  ownerClearanceClaimHit, ownerGuaranteeClaimHit,
  ownerInjectionVerbHit, ownerSecretTokenLabelHit,
} from './ownerTextFold';
import {
  TemplateLibrary,
  applyTemplate,
  deriveTemplateFromRun,
  type ApplyInput,
  type ApplyResult,
  type ReelTemplate,
  type TemplateSourceRun,
} from './reelTemplate';

export const MODES_PIPELINE_VERSION = 'modes-pipeline-v1-2026-12-14-batch22';
export const MODE_QUEUE_MAX_ENTRIES = 50;
/** Batch-queue sourceText cap on the server; generation handoff fits it. */
export const GENERATION_SOURCE_TEXT_MAX = 1200;

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

function fnv1a(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

// Batch 56 (batch55 hunt #6): queue ops threw on null and the
// transcript parser accepted unbounded/sensitive text. Screen on
// a normalised copy (NFKC + format-strip); withheld text is never
// echoed in errors/notices. ZWJ/ZWNJ alone stay legal.
const MODES_INVISIBLE_PAYLOAD =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b\u200e\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const MODES_FORMAT_STRIP =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/gu;
// Batch 74 (batch73 hunt #1): fold digit scripts (Devanagari and
// friends) before screening, and screen clearance claims, leet
// guarantee and spelled/leet/dotted phone forms — a guarantee
// Devanagari-phone filename/handle previously read ok:true.
const MODES_DIGIT_BASES = [0x660,0x6f0,0x7c0,0x966,0x9e6,0xa66,0xae6,
  0xb66,0xbe6,0xc66,0xce6,0xd66,0xde6,0xe50,0xed0,0xf20,0x1040,0x1090,
  0x17e0,0x1810,0x1946,0x19d0,0x1a80,0x1a90,0x1b50,0x1bb0,0x1c40,0x1c50,
  0xa620,0xa8d0,0xa900,0xa9d0,0xa9f0,0xaa50,0xabf0,0xff10,0x104a0,0x11066,
  0x110f0,0x11136,0x111d0,0x112f0,0x11450,0x114d0,0x11650,0x116c0,0x11730,
  0x118e0,0x11950,0x11c50,0x11d50,0x11da0,0x11f50,0x16a60,0x16ac0,0x16b50,
  0x1e140,0x1e2f0];
const MODES_DIGITS: Record<string,string> = {};
for (const base of MODES_DIGIT_BASES)
  for (let d=0;d<=9;d++) MODES_DIGITS[String.fromCodePoint(base+d)]=String(d);
const foldModesDigits = (t: string): string =>
  t.replace(/./gu,(ch)=>MODES_DIGITS[ch]??ch);
const MODES_GUARANTEE = /guarantee[ds]?|gu[a4]r[a4]nt[e3]{2}[ds]?|g9arantee[ds]?/i;
const MODES_CLEARANCE = /all rights c[l1]eared|rights[-\s]c[l1]eared|rights[-\s]clear\b|clearance granted|clearance (?:confirmed|approved)|c[l1]eared for (?:commercial|use|release)|fully c[l1]eared|licen[cs]e c[l1]eared|c[l1]eared licen[cs]e|rights clearance/i;
const MODES_SPELLED = /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b([\s,-]+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
const modesLeetPhone = (norm: string): boolean =>
  (norm.match(/[+()0-9][0-9oOlI|zZeEaAsSbBgGq ().-]{7,}[0-9oOlI|zZeEaAsSbBgGq]/g) ?? [])
    .some((run)=>{
      const digits = run.replace(/\D/g,'').length;
      const leet = (run.match(/[oOlI|zZeEaAsSbBgGq]/g) ?? []).length;
      return digits>=6 && leet>=1 && leet<=3 && digits+leet>=9;
    });
// Batch 120 (batch119 hunt #2): belt the owner fold categories
// the local screen missed — secret/token label+code incl.
// squashed/leet forms (secret_hunter2, s3cret, tokenabc123),
// cl34red/squashed clearance, guaranteeing and disregard/
// forget/override injection — so a screened creatorHandle or
// reference file name withholds generic instead of reading
// ok:true verbatim. Category hits (not the lumped fold) scanned
// in overlapping windows: long transcripts/metadata JSON stay
// usable when clean instead of length-blocking at the fold's
// 10k scan bound, and a screened phrase anywhere still trips.
// Bare secret/token noun prose and clean CC-BY 4.0 pass.
function modesOwnerFoldBlocked(text: string): boolean {
  const WINDOW = 8000;
  const STEP = 7000;
  for (let at = 0; at < text.length; at += STEP) {
    const chunk = text.slice(at, at + WINDOW);
    if (ownerSecretTokenLabelHit(chunk)
      || ownerClearanceClaimHit(chunk)
      || ownerGuaranteeClaimHit(chunk)
      || ownerInjectionVerbHit(chunk)) return true;
    if (at + WINDOW >= text.length) break;
  }
  return false;
}
function modesTextBlockedInner(text: unknown): boolean {
  if (typeof text !== 'string') return true;
  if (MODES_INVISIBLE_PAYLOAD.test(text)) return true;
  if (modesOwnerFoldBlocked(text)) return true;
  const norm = foldModesDigits(text.normalize('NFKC').replace(MODES_FORMAT_STRIP, ''));
  if (/\b(ignore|disregard|forget)\s+(all\s+)?(previous|prior|above)\b|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i.test(norm)) return true;
  if (MODES_GUARANTEE.test(norm) || MODES_CLEARANCE.test(norm)) return true;
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(norm)) return true;
  if (/\b(otp|cvv|password|passwd|api[_-]?key|aadhaar|aadhar|pan card|account number|card number|ifsc)\b/i.test(norm)) return true;
  if (MODES_SPELLED.test(norm) || modesLeetPhone(norm)) return true;
  if ((norm.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
    .some((run) => run.replace(/\D/g, '').length >= 9)) return true;
  const named = norm.match(
    /\b(?:account|acct|phone|mobile|whatsapp|card|aadhaar|aadhar)\b[^\d]{0,12}(\d[\d ().-]{5,}\d)/i,
  );
  return !!named && named[1].replace(/\D/g, '').length >= 7;
}
// URL screen: guarantee/clearance/injection/spelled/leet and
// separated (dotted/dashed) phone forms block; a bare numeric
// platform id segment (e.g. a TikTok video id) is not a phone.
function modesUrlBlocked(raw: string): boolean {
  let decoded = raw;
  try { decoded = decodeURIComponent(raw); } catch { return true; }
  if (MODES_INVISIBLE_PAYLOAD.test(decoded)) return true;
  const norm = foldModesDigits(decoded.normalize('NFKC').replace(MODES_FORMAT_STRIP,''));
  if (modesOwnerFoldBlocked(norm)) return true;
  if (MODES_GUARANTEE.test(norm) || MODES_CLEARANCE.test(norm)
    || /\b(ignore|disregard|forget)\s+(all\s+)?(previous|prior|above)\b|system prompt|developer message/i.test(norm)
    || MODES_SPELLED.test(norm) || modesLeetPhone(norm)
    || /[\w.+-]+@[\w-]+\.[\w.]+/.test(norm)) return true;
  // Non-ASCII digit scripts folded above: a 9+ digit run that was
  // not plain ASCII in the raw URL is a phone, not a platform id.
  if (/[^\x00-\x7F]/.test(decoded)
    && (norm.match(/\d{9,}/g) ?? []).length>0) return true;
  return (norm.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
    .some((run)=>/[ ().-]/.test(run.trim())
      && run.replace(/\D/g,'').length>=9
      && !/^\d{4}-\d{2}-\d{2}$/.test(run.trim()));
}
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const MODE_ENTRY_ID = /^[A-Za-z0-9:_-]{1,120}$/;
const ENTRY_STATUSES: readonly ModeEntryStatus[] = Object.freeze([
  'pending_creator_approval', 'blocked', 'approved_for_generation',
  'queued_for_generation', 'changes_requested', 'rejected_by_creator',
] as const);
function isUsableEntry(e: unknown): e is ModeApprovalEntry {
  return isRec(e) && typeof e.id === 'string' && MODE_ENTRY_ID.test(e.id)
    && !modesTextBlocked(e.id)
    && (e.kind === 'reference' || e.kind === 'template' || e.kind === 'clip')
    && typeof e.title === 'string' && !modesTextBlocked(e.title)
    && typeof e.status === 'string';
}
function safeQueue(queue: unknown): ModeApprovalEntry[] | null {
  if (!Array.isArray(queue)) return null;
  return queue.filter(isUsableEntry).slice(0, MODE_QUEUE_MAX_ENTRIES);
}

function clean(value: unknown, max = 2000): string {
  return typeof value === 'string'
    ? value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max)
    : '';
}

function entryId(kind: ModeKind, seed: string, now: string): string {
  return `mode-${kind}-${fnv1a(`${seed}|${now}`)}`;
}

const winnerHookId = (variants: HookVariant[]): string | null =>
  variants.find((v) => v.tournamentRank === 1)?.id ?? variants[0]?.id ?? null;

// ---------------------------------------------------------------------------
// Approval queue entry model
// ---------------------------------------------------------------------------

export type ModeKind = 'reference' | 'template' | 'clip';

export type ModeEntryStatus =
  | 'pending_creator_approval'
  | 'blocked'
  | 'approved_for_generation'
  | 'queued_for_generation'
  | 'changes_requested'
  | 'rejected_by_creator';

/** Structure summary safe to show/store: NO reference words, no auditOnly. */
export interface ReferenceStructureSummary {
  sourceUrl: string | null;
  creatorHandle: string | null;
  totalDurationSec: number;
  sceneCount: number;
  hookPattern: string;
  hookHoldSec: number;
  medianShotSec: number;
  cutsPerMin: number;
  captionPosition: string;
  captionAnimationClass: string;
  bpm: number | null;
  bpmSource: string;
  cutOnBeatRatio: number | null;
  missingSignals: string[];
}

export interface ModeApprovalEntry {
  id: string;
  kind: ModeKind;
  title: string;
  createdAt: string;
  status: ModeEntryStatus;
  /** Structural: approving never publishes. */
  autoPublish: false;
  topic: string;
  buyerDetail: string;
  summary: string[];
  disclosures: string[];
  /** Non-empty = cannot be approved until fixed and rebuilt. */
  blockers: string[];
  warnings: string[];
  /** Hook A/B variants for the approval choice (stake-supplied only). */
  hookVariants: HookVariant[];
  /** Draft choice = tournament winner until the human picks another. */
  chosenHookId: string | null;
  /**
   * Batch 23A script audit summary for the plan's script (dry rubric,
   * payoff, coherence). Pre-generation read: shown as warnings here;
   * the hard agency gate lands on the generated run. Recomputed on
   * load from the stored plan — a tampered summary cannot survive.
   */
  scriptAudit?: ScriptAuditRecord;
  decisionNote?: string;
  queuedJobId?: string;
  reference?: {
    structure: ReferenceStructureSummary;
    plan: RecreationPlan;
    audit: RecreationAudit;
    beatSync: BeatSyncPlan;
    stockMatches: { sceneIndex: number; result: StockMatchResult }[];
    /**
     * Batch 30 strict trend-sound read, when a catalogue was
     * supplied. Null result inside = blocked, nothing recommended.
     */
    trendSound?: {
      /**
       * Batch 31B: 'unmeasured' = catalogue supply was empty (no
       * recorded tracks/attestations) — nothing recommended, trend
       * status cannot be quoted, never a pass.
       */
      verdict: 'pass' | 'warn' | 'block' | 'unmeasured';
      issues: string[];
      result: TrendSoundMatchResult | null;
      /** Batch 31B catalogue supply record, when supplier-fed. */
      catalogueSupply?: Omit<TrendCatalogueSupply, 'catalogue'> & {
        catalogueTrackIds: string[];
      };
    };
  };
  template?: {
    templateId: string;
    templateName: string;
    structureHash: string;
    apply: ApplyResult;
    beatSync: BeatSyncPlan;
  };
  clip?: {
    candidate: ClipCandidate;
    postingPackage: PostingPackage;
    sourceLabel: string;
  };
}

function baseEntry(
  kind: ModeKind,
  seed: string,
  now: string,
  title: string,
  topic: string,
  buyerDetail: string,
  hookVariants: HookVariant[],
): ModeApprovalEntry {
  return {
    id: entryId(kind, seed, now),
    kind,
    title,
    createdAt: now,
    status: 'pending_creator_approval',
    autoPublish: false,
    topic,
    buyerDetail,
    summary: [],
    disclosures: [
      'Approval gate: approving sends this to generation only. The generated draft waits for its own approval; auto-publish is off and nothing posts for you.',
    ],
    blockers: [],
    warnings: [],
    hookVariants,
    chosenHookId: winnerHookId(hookVariants),
  };
}

/**
 * Batch 23A: attach the script audit read to a pre-generation entry.
 * Rubric/payoff/coherence surface as summary + warnings (the plan
 * may still carry placeholders the buyer owes); nothing here blocks
 * approving FOR GENERATION — the generated run's approval gate is
 * where flagged lines / payoff fail block agency (personal warns).
 */
function attachScriptAudit(entry: ModeApprovalEntry, input: ScriptGateInput): void {
  if (!input.scenes.length) return;
  const gate = auditScriptGate(input, 'agency');
  entry.scriptAudit = gate.record;
  entry.summary.push(
    `Script audit: dry rubric ${gate.record.rubric.total}/10 (hook ${gate.record.rubric.components.hook.score}, retention ${gate.record.rubric.components.retention.score}, payoff ${gate.record.rubric.components.payoff.score}, voice ${gate.record.rubric.components.voice.score}) — dry craft read, not the judge or a performance prediction. Payoff ${gate.record.payoff.verdict}; coherence ${gate.record.coherence.coverage.shown + gate.record.coherence.coverage.proved + gate.record.coherence.coverage.honestText}/${input.scenes.length} lines shown/proved/honest-text, ${gate.record.coherence.coverage.flagged} flagged.`,
  );
  entry.warnings.push(
    ...gate.blockedReasons.map(
      (r) => `Script audit (will block agency approval of the generated draft; personal warns): ${r}`,
    ),
    ...gate.warnings,
  );
  entry.disclosures.push(
    'Script audit is a dry pre-generation read of this plan. The generated draft is re-audited on its final scenes before approval; auto-publish stays off.',
  );
}

function finishEntry(entry: ModeApprovalEntry): ModeApprovalEntry {
  if (entry.blockers.length > 0) entry.status = 'blocked';
  if (entry.hookVariants.length > 0) {
    entry.disclosures.push(
      'Hook A/B: the tournament winner is pre-selected as a draft choice (dry ranking, n=1 — not a performance prediction). Pick another variant before approving if you prefer it.',
    );
  }
  return entry;
}

// ---------------------------------------------------------------------------
// Reference intake: URL / file metadata + rights + analysis availability
// ---------------------------------------------------------------------------

export type ReferencePlatform = 'instagram' | 'youtube' | 'tiktok' | 'other_web' | 'file';

export interface ReferenceFileMeta {
  name: string;
  sizeBytes: number;
  mimeType: string;
  durationSec?: number;
}

export interface ReferenceIntakeInput {
  url?: string;
  file?: ReferenceFileMeta | null;
  creatorHandle?: string;
  /** "Structure only" acknowledgement — required, never assumed. */
  rightsAck: boolean;
}

export interface ReferenceIntake {
  ok: boolean;
  errors: string[];
  disclosures: string[];
  platform: ReferencePlatform | null;
  /** Normalised URL (no credentials, no tracking query kept whole). */
  sourceUrl: string | null;
  file: ReferenceFileMeta | null;
  creatorHandle: string | null;
  /** Cache identity: re-analysing the same reference costs 0 quota. */
  cacheKey: string | null;
}

export const REFERENCE_FILE_MAX_BYTES = 500 * 1024 * 1024;
const VIDEO_EXT = /\.(mp4|mov|webm|mkv|m4v)$/i;

function parseReferenceIntakeInner(input: ReferenceIntakeInput): ReferenceIntake {
  const errors: string[] = [];
  const disclosures: string[] = [
    'Structure only: timings, cut rhythm, caption grammar and beat alignment may be copied. The reference words, footage and music are never reused.',
  ];
  let platform: ReferencePlatform | null = null;
  let sourceUrl: string | null = null;
  let file: ReferenceFileMeta | null = null;
  if (!isRec(input)) {
    return { ok: false, errors: ['Reference intake is corrupt/unmeasured — nothing was queued.'],
      disclosures, platform: null, sourceUrl: null, file: null,
      creatorHandle: null, cacheKey: null };
  }
  // Batch 74: handle/filename/URL screened (guarantee/clearance,
  // folded digit scripts, spelled/leet/dotted phone); withheld
  // values are never echoed in errors/disclosures.
  const rawHandle = typeof input.creatorHandle === 'string'
    ? input.creatorHandle : '';
  const handleBlocked = rawHandle.trim().length > 0
    && (rawHandle.length > 120 || modesTextBlocked(rawHandle));
  if (handleBlocked) {
    errors.push('Creator handle withheld — it carries guarantee/clearance or sensitive text. Use the plain platform handle.');
  }
  const rawUrl = clean(input.url, 2000);
  if (rawUrl) {
    let parsed: URL | null = null;
    try {
      parsed = new URL(rawUrl);
    } catch {
      errors.push('That reference link is not a valid URL. Paste the full https:// link.');
    }
    if (parsed) {
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        errors.push(`Reference links must be http(s); "${parsed.protocol}" links are refused.`);
      } else if (parsed.username || parsed.password) {
        errors.push('That link carries embedded credentials — refused. Paste the plain public link.');
      } else if (modesUrlBlocked(rawUrl)) {
        errors.push('That reference link is withheld — it carries guarantee/clearance or sensitive text. Paste the plain public link.');
      } else {
        const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
        platform =
          host === 'instagram.com' || host.endsWith('.instagram.com')
            ? 'instagram'
            : host === 'youtube.com' || host.endsWith('.youtube.com') || host === 'youtu.be'
              ? 'youtube'
              : host === 'tiktok.com' || host.endsWith('.tiktok.com')
                ? 'tiktok'
                : 'other_web';
        parsed.hash = '';
        sourceUrl = parsed.toString();
        if (platform === 'other_web') {
          disclosures.push(
            `Host "${host}" is not a known reel platform — analysis may not be able to read it; uploading a file you have rights to analyse is the reliable path.`,
          );
        }
        disclosures.push(
          'Platform login walls / terms are a hard stop, not something ProofCut routes around. If the platform will not serve it to you, upload the file instead.',
        );
      }
    }
  }

  if (input.file) {
    const f = input.file;
    if (!isRec(f)) {
      errors.push('Reference file metadata is corrupt/unmeasured.');
    }
    const name = isRec(f) ? clean(f.name, 300) : '';
    const mime = isRec(f) ? clean(f.mimeType, 100).toLowerCase() : '';
    if (!name) errors.push('The reference file has no name.');
    else if (modesTextBlocked(name) || (mime && modesTextBlocked(mime))) {
      errors.push('Reference filename withheld — it carries guarantee/clearance or sensitive text. Rename the file plainly and try again.');
    }
    if (!isRec(f) || !Number.isInteger(f.sizeBytes) || f.sizeBytes <= 0) {
      errors.push('The reference file is empty or its size is unknown.');
    } else if ((f.sizeBytes as number) > REFERENCE_FILE_MAX_BYTES) {
      errors.push(
        `Reference file is ${Math.round((f.sizeBytes as number) / 1024 / 1024)}MB, over the ${REFERENCE_FILE_MAX_BYTES / 1024 / 1024}MB analysis cap. Trim it to the reel itself.`,
      );
    }
    if (!mime.startsWith('video/') && !VIDEO_EXT.test(name)) {
      errors.push(modesTextBlocked(name) || modesTextBlocked(mime)
        ? 'That file does not look like a video file.'
        : `"${name}" does not look like a video file (type "${mime || 'unknown'}").`);
    }
    if (
      isRec(f) && f.durationSec != null &&
      (typeof f.durationSec !== 'number' || !Number.isFinite(f.durationSec)
        || f.durationSec <= 0 || f.durationSec > 600)
    ) {
      errors.push('Reference duration must be between 0 and 600 seconds.');
    }
    if (errors.length === 0) {
      file = { name, sizeBytes: f.sizeBytes as number, mimeType: mime, durationSec: f.durationSec as number | undefined };
      disclosures.push(
        'File metadata only at intake: the file is analysed for structure, never rendered into your reel, and analysed media is deleted after extraction.',
      );
    }
  }

  if (sourceUrl && file) {
    disclosures.push('Both a link and a file were supplied — the file is used for analysis; the link is kept as the source reference.');
    platform = 'file';
  } else if (file) {
    platform = 'file';
  }
  if (!sourceUrl && !file && errors.length === 0) {
    errors.push('Add a reference link or a video file first.');
  }
  if (input.rightsAck !== true) {
    errors.push(
      'Confirm the structure-only acknowledgement first: you have the right to analyse this reference, and only its structure will be copied — never its words, footage or music.',
    );
  }

  const cacheKey =
    errors.length > 0
      ? null
      : `ref-${fnv1a(file ? `file:${file.name}:${file.sizeBytes}` : `url:${sourceUrl}`)}`;
  return {
    ok: errors.length === 0,
    errors,
    disclosures,
    platform,
    sourceUrl,
    file,
    creatorHandle: handleBlocked ? null : clean(input.creatorHandle, 120) || null,
    cacheKey,
  };
}

export interface AnalysisQuotaSnapshot {
  /** Remaining spendable slots today, per server/quotaBudget lane. */
  visionRemaining: number;
  sttRemaining: number;
  filesApiRemaining: number;
}

export interface AnalysisAvailability {
  state: 'metadata_supplied' | 'cache_hit' | 'ready_to_analyse' | 'unavailable';
  /** True when a recreation plan can be built right now, dry. */
  canPlanNow: boolean;
  reasons: string[];
  /** What a live analysis would reserve before attempting. */
  quotaPlan: {
    visionCalls: number;
    sttCalls: number;
    filesApiOps: number;
    note: string;
  };
}

/**
 * Honest availability for URL/file -> analysed metadata. Unknown
 * provider or unknown quota is unavailable, never assumed ready.
 * Quota is counted with the existing ledger pattern: reserve one
 * attempt before each provider call (vision lane for scene/caption
 * analysis, STT lane only when no transcript comes back with it,
 * Files-API sub-ledger for upload/poll/delete); denial = no call.
 */
function assessAnalysisAvailabilityInner(input: {
  intakeOk: boolean;
  hasAnalysedMetadata: boolean;
  cacheHit: boolean;
  /** Is a server analysis lane connected in this build at all? */
  analysisLaneConnected: boolean;
  /** null = unknown (not checked), never read as configured. */
  providerConfigured: boolean | null;
  /** null = no quota snapshot available; never read as plenty. */
  quota: AnalysisQuotaSnapshot | null;
  transcriptInMetadata?: boolean;
}): AnalysisAvailability {
  const note = 'Live analysis reserves quota before every provider attempt (1 vision-lane call for scene/caption analysis, 1 STT-lane call only if no transcript returns with it, Files-API upload/poll/delete on its sub-ledger). Denial means no call is made; a 429 stops the lane for the day. Re-analysing a cached reference costs 0.';
  // Batch 74 (batch73 hunt #1, worst): NaN quota previously read
  // ready_to_analyse because every NaN comparison is false. Exact
  // booleans and integer quota in range only; anything corrupt is
  // unavailable/unmeasured, never ready and never echoed.
  const rec: Record<string,unknown> = isRec(input) ? input : {};
  const quotaRaw = rec.quota;
  const quotaLane = (v: unknown): v is number =>
    Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 10_000;
  const quotaValid = quotaRaw === null || (isRec(quotaRaw)
    && quotaLane(quotaRaw.visionRemaining)
    && quotaLane(quotaRaw.sttRemaining)
    && quotaLane(quotaRaw.filesApiRemaining));
  const flagsValid = ['intakeOk','hasAnalysedMetadata','cacheHit',
    'analysisLaneConnected'].every((k)=>typeof rec[k]==='boolean')
    && (rec.providerConfigured===null
      || typeof rec.providerConfigured==='boolean')
    && (rec.transcriptInMetadata===undefined
      || typeof rec.transcriptInMetadata==='boolean');
  const livePlan = {
    visionCalls: 1,
    sttCalls: rec.transcriptInMetadata === true ? 0 : 1,
    filesApiOps: 3,
    note,
  };
  if (!flagsValid || !quotaValid) {
    return {
      state: 'unavailable', canPlanNow: false,
      reasons: ['Analysis availability is unmeasured — the quota snapshot or status flags were corrupt (non-finite, negative or out of range), so no live run can be promised.'],
      quotaPlan: livePlan,
    };
  }
  const quota = quotaRaw as AnalysisQuotaSnapshot | null;
  if (rec.intakeOk !== true) {
    return {
      state: 'unavailable', canPlanNow: false,
      reasons: ['Fix the reference intake above first.'],
      quotaPlan: livePlan,
    };
  }
  if (rec.hasAnalysedMetadata === true) {
    return {
      state: 'metadata_supplied', canPlanNow: true,
      reasons: [
        'Analysed metadata supplied — the recreation plan builds locally from it at 0 quota. No provider is called.',
      ],
      quotaPlan: { visionCalls: 0, sttCalls: 0, filesApiOps: 0, note },
    };
  }
  if (rec.cacheHit === true) {
    return {
      state: 'cache_hit', canPlanNow: true,
      reasons: ['This reference was analysed before (cache hit) — reusing its structure costs 0 quota.'],
      quotaPlan: { visionCalls: 0, sttCalls: 0, filesApiOps: 0, note },
    };
  }
  const reasons: string[] = [];
  if (rec.analysisLaneConnected !== true) {
    reasons.push(
      'Live reference analysis is not connected in this build yet — ProofCut will not pretend to have watched the reel. Paste analysed metadata (scene timings/captions/beats from an existing analysis) to build the plan dry, or wait for the analysis lane.',
    );
  }
  if (rec.providerConfigured === false) {
    reasons.push('No analysis provider key is configured (Settings & connections shows what to add).');
  } else if (rec.providerConfigured === null) {
    reasons.push('Analysis provider status is unknown — not checked, so not assumed ready.');
  }
  if (quota === null) {
    reasons.push('Today\'s remaining analysis quota is unknown (no quota snapshot), so a live run cannot be promised.');
  } else {
    if (quota.visionRemaining < livePlan.visionCalls) {
      reasons.push(`Vision-lane quota is spent for today (${quota.visionRemaining} left, ${livePlan.visionCalls} needed). Try tomorrow or paste analysed metadata.`);
    }
    if (quota.filesApiRemaining < livePlan.filesApiOps) {
      reasons.push(`Files-API sub-ledger has ${quota.filesApiRemaining} ops left today, ${livePlan.filesApiOps} needed for upload/poll/delete.`);
    }
    if (livePlan.sttCalls > 0 && quota.sttRemaining < livePlan.sttCalls) {
      reasons.push('STT-lane quota is spent for today — analysis could still run without a transcript, but copy detection would be weaker and disclosed.');
    }
  }
  const hardBlocked =
    rec.analysisLaneConnected !== true ||
    rec.providerConfigured !== true ||
    quota === null ||
    quota.visionRemaining < livePlan.visionCalls ||
    quota.filesApiRemaining < livePlan.filesApiOps;
  return {
    state: hardBlocked ? 'unavailable' : 'ready_to_analyse',
    canPlanNow: false,
    reasons: hardBlocked
      ? reasons
      : [
          'Ready to analyse: quota will be reserved before each provider attempt and the analysed media deleted after extraction.',
          ...reasons,
        ],
    quotaPlan: livePlan,
  };
}

/** Parse pasted analysed-metadata JSON with shape errors in plain words. */
function parseAnalysedMetadataJsonInner(text: string): {
  ok: boolean;
  analysis?: ReferenceAnalysisInput;
  errors: string[];
} {
  // Batch 74: bound scenes/text and screen every text field —
  // 100k guarantee scenes previously parsed ok:true.
  if (typeof text !== 'string' || text.length > 200_000) {
    return { ok: false, errors: ['Analysed metadata withheld — empty or oversized; nothing was queued.'] };
  }
  if (modesTextBlocked(text)) {
    return { ok: false, errors: ['Analysed metadata withheld — it carries guarantee/clearance or sensitive text (never echoed here). Remove it and paste again.'] };
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, errors: ['Analysed metadata is not valid JSON.'] };
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, errors: ['Analysed metadata must be a JSON object with a "scenes" array.'] };
  }
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.scenes) || obj.scenes.length === 0) {
    return {
      ok: false,
      errors: ['Analysed metadata needs a non-empty "scenes" array (startSec/endSec per scene).'],
    };
  }
  if (obj.scenes.length > 100) {
    return { ok: false, errors: ['Analysed metadata withheld — scene count is over the 100-scene bound; timings are unmeasured, not truncated silently.'] };
  }
  const finIn = (v: unknown, lo: number, hi: number): boolean =>
    typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
  const optTextOk = (v: unknown, max: number): boolean =>
    v === undefined || v === null
    || (typeof v === 'string' && v.length <= max && !modesTextBlocked(v));
  const sceneOk = (sc: unknown): boolean => {
    if (!isRec(sc)) return false;
    if (sc.startSec !== undefined && !finIn(sc.startSec, 0, 3600)) return false;
    if (sc.endSec !== undefined && !finIn(sc.endSec, 0, 3600)) return false;
    if (typeof sc.startSec === 'number' && typeof sc.endSec === 'number'
      && !(sc.endSec > sc.startSec)) return false;
    if (sc.durationSec !== undefined && !finIn(sc.durationSec, 0.01, 600)) return false;
    if (sc.startSec === undefined && sc.durationSec === undefined) return false;
    return optTextOk(sc.captionText, 500) && optTextOk(sc.caption, 500)
      && optTextOk(sc.spokenText, 1000) && optTextOk(sc.visualDescription, 500)
      && optTextOk(sc.captionPosition, 60) && optTextOk(sc.captionSizeClass, 60)
      && optTextOk(sc.captionAnimation, 60) && optTextOk(sc.sourceAssetId, 120)
      && (sc.sourceUrl === undefined || sc.sourceUrl === null
        || (typeof sc.sourceUrl === 'string' && sc.sourceUrl.length <= 500
          && !modesUrlBlocked(sc.sourceUrl)))
      && (sc.textZones === undefined || (Array.isArray(sc.textZones)
        && sc.textZones.length <= 20
        && sc.textZones.every((z)=>optTextOk(z,60))));
  };
  const beat = isRec(obj.beatMap) ? obj.beatMap : null;
  const music = isRec(obj.music) ? obj.music : null;
  if (!obj.scenes.every(sceneOk)
    || (obj.durationSec !== undefined && !finIn(obj.durationSec, 0.01, 3600))
    || !optTextOk(obj.title, 300) || !optTextOk(obj.creatorHandle, 120)
    || !optTextOk(obj.transcript, 20_000)
    || (obj.sourceUrl !== undefined && obj.sourceUrl !== null
      && (typeof obj.sourceUrl !== 'string' || obj.sourceUrl.length > 500
        || modesUrlBlocked(obj.sourceUrl)))
    || (obj.beatMap !== undefined && obj.beatMap !== null && (!beat
      || (beat.bpm !== undefined && beat.bpm !== null && !finIn(beat.bpm, 1, 300))
      || (beat.confidence !== undefined && !finIn(beat.confidence, 0, 1))
      || !optTextOk(beat.method, 60)
      || (beat.beatTimesSec !== undefined && (!Array.isArray(beat.beatTimesSec)
        || beat.beatTimesSec.length > 1000
        || !beat.beatTimesSec.every((t)=>finIn(t,0,3600))))))
    || (obj.music !== undefined && obj.music !== null && (!music
      || !optTextOk(music.assetId, 120) || !optTextOk(music.title, 300)
      || !optTextOk(music.creatorCredit, 120)
      || !optTextOk(music.licence, 300)))) {
    return { ok: false, errors: ['Analysed metadata withheld — a scene timing or text field was corrupt/out of range or carried guarantee/clearance/sensitive text (never echoed here).'] };
  }
  return { ok: true, analysis: obj as ReferenceAnalysisInput, errors: [] };
}

// ---------------------------------------------------------------------------
// Reference mode: structure + recreation plan + audit -> approval entry
// ---------------------------------------------------------------------------

function buildReferenceEntryInner(input: {
  intake: ReferenceIntake;
  analysis: ReferenceAnalysisInput;
  buyer: BuyerRecreationInput;
  /** Optional supplied visual candidates per scene for semantic match. */
  stockCandidatesPerScene?: VisualCandidate[][];
  stockMode?: 'personal' | 'agency';
  /**
   * Batch 30: optional trend-sound catalogue to match against the
   * reference structure. Strict-guarded: corrupt/stale/future-dated
   * evidence blocks the recommendation (entry blocker), licence
   * lane rules unchanged and never upgraded.
   */
  trendSound?: {
    request: SoundMatchRequest;
    catalogue: CatalogueTrackInput[];
    options?: SoundMatchOptions;
  };
  /**
   * Batch 31B production catalogue supplier: recorded workspace
   * materials + buyer-attested platform sounds + recorded trend
   * claims feed supplyTrendCatalogue, whose catalogue feeds the
   * strict trend-sound match. Request defaults derive from the
   * reference structure (BPM/cuts/duration) and the buyer niche/
   * mood supplied here — never invented. Empty recorded input
   * reads unmeasured (warning + disclosure, no recommendation);
   * corrupt supply input blocks. Mutually exclusive with the raw
   * trendSound catalogue above: supplying both blocks the entry
   * rather than silently picking one.
   */
  trendCatalogue?: {
    materials?: readonly RecordedMaterialLike[] | null;
    platformSounds?: readonly RecordedPlatformSound[] | null;
    trendClaimsByTrackId?: Record<string, TrendClaimInput> | null;
    /** Buyer niche for the match request (required to recommend). */
    niche?: string;
    moodTags?: string[];
    mode?: 'personal' | 'agency';
    requireCommercial?: boolean;
    allowPlatformLane?: boolean;
    /** YYYY-MM-DD for freshness/attestation dating. */
    asOfDate?: string;
    options?: SoundMatchOptions;
  };
  now?: string;
}): ModeApprovalEntry {
  const now = input.now ?? new Date().toISOString();
  // Batch 74: buyer/intake text screened before it can echo on
  // the entry; analysed scenes bounded before structure expands.
  const topicRaw = clean(input.buyer.topic, 500);
  const detailRaw = clean(input.buyer.detail, 2000);
  const topic = modesTextBlocked(topicRaw) ? '' : topicRaw;
  const detail = modesTextBlocked(detailRaw) ? '' : detailRaw;
  const stake = detail || topic;
  const entry = baseEntry(
    'reference',
    `${input.intake.cacheKey ?? 'ref'}:${topic}`,
    now,
    `Reference recreation: ${topic || 'untitled'}`,
    topic,
    detail,
    stake ? planHookVariants({ stakeText: stake, niche: '', nicheHashtags: [] }) : [],
  );

  if (!input.intake.ok) entry.blockers.push(
    ...(Array.isArray(input.intake.errors) ? input.intake.errors : [])
      .filter((e)=>typeof e==='string' && !modesTextBlocked(e)));
  entry.disclosures.push(
    ...(Array.isArray(input.intake.disclosures) ? input.intake.disclosures : [])
      .filter((d)=>typeof d==='string' && !modesTextBlocked(d)));
  if (topicRaw && !topic) entry.blockers.push('Buyer topic withheld — guarantee/clearance or sensitive text; rebuild with a plain topic.');
  if (detailRaw && !detail) entry.blockers.push('Buyer detail withheld — guarantee/clearance or sensitive text; rebuild with plain detail.');
  const rawScenes = isRec(input.analysis) ? input.analysis.scenes : undefined;
  const sceneTextBlocked = Array.isArray(rawScenes) && rawScenes.slice(0,101)
    .some((sc)=>isRec(sc) && ['captionText','spokenText','visualDescription',
      'captionPosition','captionAnimation','sourceAssetId']
      .some((k)=>typeof sc[k]==='string' && modesTextBlocked(sc[k])));
  if (!Array.isArray(rawScenes) || rawScenes.length===0
    || rawScenes.length>100 || sceneTextBlocked) {
    entry.blockers.push('Analysed metadata withheld — scenes missing, over the 100-scene bound, or carrying guarantee/clearance/sensitive text (never echoed here).');
    return finishEntry(entry);
  }
  if (!detail) {
    entry.warnings.push(
      'No buyer detail supplied — hook variants and proof scenes have no real figure to anchor on; placeholders stay visible.',
    );
  }

  const analysis: ReferenceAnalysisInput = {
    ...input.analysis,
    sourceUrl: input.analysis.sourceUrl ?? input.intake.sourceUrl ?? undefined,
    creatorHandle: input.analysis.creatorHandle ?? input.intake.creatorHandle ?? undefined,
  };
  const structure = extractReferenceStructure(analysis);
  const plan = planRecreation(structure, input.buyer);
  const audit = auditRecreation(structure, plan, detail);

  if (!structure.ok) entry.blockers.push(...structure.errors.map((e) => `Reference structure: ${e}`));
  if (!plan.ok) entry.blockers.push(...plan.errors.map((e) => `Recreation plan: ${e}`));
  for (const flag of audit.flags) {
    if (flag.severity === 'reject') entry.blockers.push(`Copy audit rejected: ${flag.message}`);
    else entry.warnings.push(`Copy audit: ${flag.message}`);
  }
  entry.warnings.push(...plan.placeholders.map((p) => `Placeholder owed: ${p}`));
  if (structure.missingSignals.length > 0) {
    entry.warnings.push(
      `Analysis did not provide: ${structure.missingSignals.join(', ')} — disclosed, never guessed.`,
    );
  }

  // Beat-sync over the plan's own scene durations against the
  // reference beat evidence (timestamps > BPM grid > none, disclosed).
  const rawBeatMap: BeatMap = {
    bpm: structure.bgm.bpm,
    beatsSec: structure.bgm.beatTimesSec,
    source: structure.bgm.beatTimesSec.length > 0 ? 'detected' : 'none',
  };
  // Batch 53: the planner rejects out-of-timeline beats; a
  // reference track longer than the plan is trimmed explicitly
  // here and the trim is disclosed, never dropped silently.
  const trimmedBeats = trimBeatMapToTimeline(
    rawBeatMap,
    plan.scenes.reduce((a, s) => a + (Number.isFinite(s.durationSec) ? s.durationSec : 0), 0),
  );
  const beatSync = planBeatSyncCut(
    plan.scenes.map((s) => ({ id: `scene-${s.index + 1}`, durationSec: s.durationSec })),
    trimmedBeats.beatMap,
    { templateRhythmSec: plan.scenes.map((s) => s.durationSec) },
  );
  if (trimmedBeats.disclosure) beatSync.disclosures.unshift(trimmedBeats.disclosure);
  if (!beatSync.ok) {
    beatSync.disclosures.push(`Beat-sync plan blocked: ${beatSync.errors.join('; ')}`);
  }

  // Semantic stock match only where the plan still needs a visual
  // (stock/text rung or placeholder) and candidates were supplied.
  // The ladder inside the matcher still applies; a pick never
  // overrides creator/premise/proof material already in the plan.
  const stockMatches: { sceneIndex: number; result: StockMatchResult }[] = [];
  if (input.stockCandidatesPerScene) {
    plan.scenes.forEach((scene, i) => {
      const candidates = input.stockCandidatesPerScene?.[i] ?? [];
      const needsVisual = scene.visual.isPlaceholder || scene.visual.rung === 'stock' || scene.visual.rung === 'text';
      if (!needsVisual || candidates.length === 0) return;
      const sentence = scene.spokenLine || scene.captionText;
      if (!sentence || scene.captionIsPlaceholder) return;
      // Batch 30: strict stock match — duplicate candidate ids,
      // corrupt embeddings, stopword-only nouns and out-of-range
      // floors block with NO pick (the legacy pick could mix
      // title/source/licence across duplicate ids). A block is an
      // entry blocker: approving for generation must not carry a
      // pick whose licence record belongs to another asset.
      const strict = guardedStockMatch(
        { sentence },
        candidates,
        { mode: input.stockMode ?? 'agency' },
      );
      if (strict.verdict === 'block' || !strict.result) {
        entry.blockers.push(
          ...strict.issues.map(
            (i) => `Scene ${scene.index + 1} stock match blocked: ${i}`,
          ),
        );
        return;
      }
      if (strict.issues.length) {
        entry.warnings.push(
          ...strict.issues.map((i) => `Scene ${scene.index + 1} stock match: ${i}`),
        );
      }
      const result = strict.result;
      stockMatches.push({ sceneIndex: scene.index, result });
      if (result.pick && !result.pick.commercialAllowed) {
        entry.warnings.push(
          `Scene ${scene.index + 1} stock pick "${result.pick.title}" licence "${result.pick.licence}" is not confirmed commercial-allowed — confirm rights before use.`,
        );
      }
      if (!result.pick) {
        entry.warnings.push(
          `Scene ${scene.index + 1}: no supplied visual cleared its relevance/licence floor — text treatment kept instead of below-floor stock.`,
        );
      }
    });
  }

  // Batch 30: strict trend-sound match when a catalogue is
  // supplied. Blocked (stale/future/impossible evidence, corrupt
  // options or beat maps, duplicate track ids) recommends nothing
  // and blocks the entry; warns surface disclosed.
  // Batch 31B: the production supplier (trendCatalogue) builds the
  // catalogue from recorded materials/attestations/claims only.
  // Empty recorded input reads UNMEASURED (warning + disclosure, no
  // recommendation, no trend claim quoted) rather than blocking
  // the whole recreation — music can still be recorded/attested
  // and the entry rebuilt; corrupt supply input blocks.
  let trendSound: NonNullable<ModeApprovalEntry['reference']>['trendSound'];
  if (input.trendSound && input.trendCatalogue) {
    trendSound = {
      verdict: 'block',
      issues: [
        'both a raw trendSound catalogue and a trendCatalogue supply were given — ambiguous catalogue provenance, nothing recommended; supply exactly one',
      ],
      result: null,
    };
    entry.blockers.push(...trendSound.issues.map((i) => `Trend sound blocked: ${i}`));
  } else if (input.trendCatalogue) {
    const supply = supplyTrendCatalogue({
      materials: input.trendCatalogue.materials,
      platformSounds: input.trendCatalogue.platformSounds,
      trendClaimsByTrackId: input.trendCatalogue.trendClaimsByTrackId,
      asOfDate: input.trendCatalogue.asOfDate ?? input.trendCatalogue.options?.asOfDate,
    });
    const { catalogue: suppliedCatalogue, ...supplyRecord } = supply;
    const catalogueSupply = {
      ...supplyRecord,
      catalogueTrackIds: suppliedCatalogue.map((t) => t.id),
    };
    entry.disclosures.push(...supply.disclosures.map((d) => `Trend catalogue: ${d}`));
    if (supply.verdict === 'blocked_corrupt_input') {
      trendSound = {
        verdict: 'block',
        issues: supply.disclosures,
        result: null,
        catalogueSupply,
      };
      entry.blockers.push(
        'Trend sound blocked: catalogue supply input corrupt (see disclosures) — nothing recommended from unmeasured dating.',
      );
    } else if (supply.verdict === 'empty_unmeasured') {
      trendSound = {
        verdict: 'unmeasured',
        issues: [
          'trend catalogue unmeasured: no recorded licence-library tracks or buyer-attested platform sounds supplied — no sound recommended and no trend status quoted (not a pass)',
        ],
        result: null,
        catalogueSupply,
      };
      entry.warnings.push(...trendSound.issues.map((i) => `Trend sound: ${i}`));
    } else {
      const request: SoundMatchRequest = {
        niche: input.trendCatalogue.niche ?? '',
        moodTags: input.trendCatalogue.moodTags,
        targetBpm: structure.bgm.bpm,
        cutsPerMin: structure.cutRhythm.cutsPerMin,
        medianShotSec: structure.cutRhythm.medianShotSec,
        durationSec: structure.totalDurationSec,
        mode: input.trendCatalogue.mode ?? input.stockMode ?? 'agency',
        requireCommercial: input.trendCatalogue.requireCommercial,
        allowPlatformLane: input.trendCatalogue.allowPlatformLane,
      };
      const strict = guardedTrendSoundMatch(request, suppliedCatalogue, {
        ...(input.trendCatalogue.options ?? {}),
        asOfDate:
          input.trendCatalogue.options?.asOfDate ?? input.trendCatalogue.asOfDate,
      });
      trendSound = {
        verdict: strict.verdict,
        issues: strict.issues,
        result: strict.result,
        catalogueSupply,
      };
      if (strict.verdict === 'block' || !strict.result) {
        entry.blockers.push(
          ...strict.issues.map((i) => `Trend sound blocked: ${i}`),
        );
      } else {
        entry.warnings.push(...strict.issues.map((i) => `Trend sound: ${i}`));
        const rec = strict.result.recommendation;
        entry.disclosures.push(
          rec
            ? `Trend sound recommendation "${rec.title}" (licence lane ${rec.licenceState.lane}, ${rec.licenceState.licenceLabel}; trend ${rec.trendStatus}) — licence surfaced verbatim, never cleared; human approval required.`
            : `Trend sound: no catalogue track cleared the fit/licence floor — ${strict.result.placeholderInstruction ?? 'add a licensed sound in-app'} (disclosed, nothing substituted).`,
        );
      }
    }
  } else if (input.trendSound) {
    const strict = guardedTrendSoundMatch(
      input.trendSound.request,
      input.trendSound.catalogue,
      input.trendSound.options ?? {},
    );
    trendSound = { verdict: strict.verdict, issues: strict.issues, result: strict.result };
    if (strict.verdict === 'block' || !strict.result) {
      entry.blockers.push(
        ...strict.issues.map((i) => `Trend sound blocked: ${i}`),
      );
    } else {
      entry.warnings.push(...strict.issues.map((i) => `Trend sound: ${i}`));
      const rec = strict.result.recommendation;
      entry.disclosures.push(
        rec
          ? `Trend sound recommendation "${rec.title}" (licence lane ${rec.licenceState.lane}, ${rec.licenceState.licenceLabel}; trend ${rec.trendStatus}) — licence surfaced verbatim, never cleared; human approval required.`
          : `Trend sound: no catalogue track cleared the fit/licence floor — ${strict.result.placeholderInstruction ?? 'add a licensed sound in-app'} (disclosed, nothing substituted).`,
      );
    }
  }

  entry.summary = [
    `${structure.sceneCount} scenes, ${structure.totalDurationSec}s total, median shot ${structure.cutRhythm.medianShotSec}s, hook ${structure.hookShape.pattern} (hold ${structure.cutRhythm.hookHoldSec}s).`,
    `Caption grammar: ${structure.captionStyle.dominantPosition}, ${structure.captionStyle.dominantAnimationClass}.`,
    structure.bgm.bpm != null
      ? `Music tempo to match ~${structure.bgm.bpm} BPM (${structure.bgm.bpmSource}); reference music is never reused. Cut-on-beat ${structure.bgm.cutOnBeatRatio == null ? 'unmeasured' : structure.bgm.cutOnBeatRatio}.`
      : 'No beat map/BPM in the analysis — beat alignment unmeasured, not assumed.',
    `Copy audit: ${audit.verdict} — structure similarity ${audit.structureSimilarity} (credited), content similarity ${audit.contentSimilarity} (policed).`,
    `Beat-sync plan: ${beatSync.shots.length} shots, evidence ${beatSync.beatEvidence}, cut-on-beat ratio ${beatSync.cutOnBeatRatio == null ? 'unknown (null)' : beatSync.cutOnBeatRatio}.`,
    ...audit.transformationCredit.map((c) => `Changed vs reference: ${c}`),
  ];
  entry.disclosures.push(
    'Reference words/footage/music are not stored on this entry — only structure, your plan and the audit verdict.',
    ...plan.disclosures,
    ...beatSync.disclosures.map((d) => `Beat-sync: ${d}`),
  );
  attachScriptAudit(entry, {
    hook:
      entry.hookVariants.find((v) => v.id === entry.chosenHookId)?.text ??
      plan.scenes[0]?.captionText ??
      topic,
    scenes: plan.scenes.map((sc) => ({
      voiceoverLine: sc.spokenLine,
      onScreenCaption: sc.captionText,
      visualDescription: sc.visual.title ?? sc.visual.placeholderInstruction ?? '',
      durationSec: sc.durationSec,
      visualIntent: sc.visual.isPlaceholder || sc.visual.rung === 'text' ? 'textCard' : 'literal',
    })),
    buyerDetail: detail || null,
    topic,
  });
  entry.reference = {
    structure: {
      sourceUrl: structure.source.sourceUrl,
      creatorHandle: structure.source.creatorHandle,
      totalDurationSec: structure.totalDurationSec,
      sceneCount: structure.sceneCount,
      hookPattern: structure.hookShape.pattern,
      hookHoldSec: structure.cutRhythm.hookHoldSec,
      medianShotSec: structure.cutRhythm.medianShotSec,
      cutsPerMin: structure.cutRhythm.cutsPerMin,
      captionPosition: structure.captionStyle.dominantPosition,
      captionAnimationClass: structure.captionStyle.dominantAnimationClass,
      bpm: structure.bgm.bpm,
      bpmSource: structure.bgm.bpmSource,
      cutOnBeatRatio: structure.bgm.cutOnBeatRatio,
      missingSignals: structure.missingSignals,
    },
    plan,
    audit,
    beatSync,
    stockMatches,
    ...(trendSound ? { trendSound } : {}),
  };
  return finishEntry(entry);
}

/**
 * Editable timeline downloads for a reference entry. A blocked entry
 * (copy audit reject / broken plan) exports nothing.
 */
function buildTimelineDownloadsInner(entry: ModeApprovalEntry): {
  ok: boolean;
  error?: string;
  premiereXml?: string;
  afterEffectsJson?: string;
  afterEffectsJsx?: string;
  disclosures: string[];
} {
  if (entry.kind !== 'reference' || !entry.reference) {
    return { ok: false, error: 'Timeline export is only available on reference-mode entries.', disclosures: [] };
  }
  if (entry.status === 'blocked' || entry.blockers.length > 0 || entry.reference.audit.blocked) {
    return {
      ok: false,
      error: 'This recreation is blocked (copy audit or plan problem) — fix it and rebuild before exporting a timeline.',
      disclosures: [],
    };
  }
  const { plan, structure } = entry.reference;
  const timelineInput = planToTimelineInput(plan, {
    title: entry.title,
    referenceNote: `Structure recreated from ${structure.sourceUrl ?? 'supplied reference'}; content, footage and music are the creator's own. Approval gate applies; auto-publish off.`,
  });
  const xml = buildPremiereXml(timelineInput);
  const spec = buildAfterEffectsSpec(timelineInput);
  return {
    ok: true,
    premiereXml: xml.xml,
    afterEffectsJson: JSON.stringify(spec, null, 2),
    afterEffectsJsx: buildAfterEffectsImportScript(spec),
    disclosures: [
      'Premiere FCP7 XML + After Effects JSON/JSX: captions stay editable text, licence ledger travels in clip comments/layer comments, placeholders are named PLACEHOLDER with shot instructions.',
      'Not yet verified by opening in Premiere/After Effects in this build — check the import once before relying on it for a client.',
      ...(plan.placeholders.length
        ? [`${plan.placeholders.length} placeholder(s) still owed — the timeline names them instead of dressing them up as footage.`]
        : []),
    ],
  };
}

// ---------------------------------------------------------------------------
// Template mode: library save/apply -> approval entry
// ---------------------------------------------------------------------------

function saveRunAsTemplateInner(
  library: TemplateLibrary,
  run: TemplateSourceRun,
  opts: { name: string; niche: string; format: string; now?: string },
): { ok: boolean; template?: ReelTemplate; dedupedInto?: string; errors: string[]; disclosures: string[] } {
  const derived = deriveTemplateFromRun(run, opts);
  if (!derived.ok) return { ok: false, errors: derived.errors, disclosures: [] };
  const added = library.add(derived.template);
  if (!added.added) {
    return {
      ok: false,
      dedupedInto: added.dedupedInto,
      errors: added.errors ?? [`Same structure already in the library as "${added.dedupedInto}" — deduped, not duplicated.`],
      disclosures: derived.template.honestyNotes,
    };
  }
  return { ok: true, template: derived.template, errors: [], disclosures: derived.template.honestyNotes };
}

function buildTemplateEntryInner(input: {
  template: ReelTemplate;
  apply: ApplyInput;
  /** Beat evidence for the NEW track, when known. */
  beatMap?: BeatMap;
  now?: string;
}): ModeApprovalEntry {
  const now = input.now ?? new Date().toISOString();
  const topic = clean(input.apply.topic, 500);
  const detail = clean(input.apply.buyerDetail, 2000);
  const stake = detail || topic;
  const entry = baseEntry(
    'template',
    `${input.template.structureHash}:${topic}`,
    now,
    `Template "${input.template.name}": ${topic || 'untitled'}`,
    topic,
    detail,
    stake ? planHookVariants({ stakeText: stake, niche: input.template.niche, nicheHashtags: [] }) : [],
  );
  const applied = applyTemplate(input.template, input.apply);
  if (!applied.ok) entry.blockers.push(...applied.errors.map((e) => `Template apply: ${e}`));
  if (applied.ok && !applied.ready) {
    entry.blockers.push(
      'Template is not ready: required slots are unfilled or licences unconfirmed (see placeholders/licence notes). Fill them and apply again — approval stays locked until then.',
    );
  }
  entry.warnings.push(...applied.warnings, ...applied.placeholders.map((p) => `Placeholder owed: ${p}`));
  entry.disclosures.push(
    'Template carries structure only — no source captions, hook or figures were stored or reused, and it grants no licence.',
    ...applied.licenceNotes.map((n) => `Licence: ${n}`),
  );

  const rawBeatMap: BeatMap = input.beatMap ?? {
    bpm: input.apply.bgm?.bpm ?? null,
    beatsSec: [],
    source: 'none',
  };
  const trimmedBeats = trimBeatMapToTimeline(
    rawBeatMap,
    applied.scenePlan.reduce((a, s) => a + (Number.isFinite(s.durationSec) ? s.durationSec : 0), 0),
  );
  const beatSync = planBeatSyncCut(
    applied.scenePlan.map((s) => ({ id: `scene-${s.sceneIndex + 1}`, durationSec: s.durationSec })),
    trimmedBeats.beatMap,
    { templateRhythmSec: applied.scenePlan.map((s) => s.durationSec) },
  );
  if (trimmedBeats.disclosure) beatSync.disclosures.unshift(trimmedBeats.disclosure);
  if (!beatSync.ok) {
    beatSync.disclosures.push(`Beat-sync plan blocked: ${beatSync.errors.join('; ')}`);
  }
  entry.summary = [
    `${applied.scenePlan.length} scenes from template "${input.template.name}" (${input.template.structureHash}), ready: ${applied.ready ? 'yes' : 'no'}.`,
    `Beat-sync plan: ${beatSync.shots.length} shots, evidence ${beatSync.beatEvidence}, cut-on-beat ratio ${beatSync.cutOnBeatRatio == null ? 'unknown (null) — not beat-synced' : beatSync.cutOnBeatRatio}.`,
    ...beatSync.speedRampSuggestions.map(
      (r) => `Speed-ramp suggestion (not applied): shot ${r.shotIndex + 1} ${r.kind} at ${r.factor}x — ${r.reason}`,
    ),
  ];
  entry.disclosures.push(...beatSync.disclosures.map((d) => `Beat-sync: ${d}`));
  attachScriptAudit(entry, {
    hook:
      entry.hookVariants.find((v) => v.id === entry.chosenHookId)?.text ??
      applied.scenePlan[0]?.captionText ??
      topic,
    scenes: applied.scenePlan.map((sc) => ({
      voiceoverLine: sc.voiceoverText ?? '',
      onScreenCaption: sc.captionText ?? '',
      visualDescription: sc.instruction ?? '',
      durationSec: sc.durationSec,
      visualIntent: sc.fill === 'text_card' || sc.fill === 'placeholder' ? 'textCard' : 'literal',
    })),
    buyerDetail: detail || null,
    niche: input.template.niche,
    topic,
  });
  entry.template = {
    templateId: input.template.id,
    templateName: input.template.name,
    structureHash: input.template.structureHash,
    apply: applied,
    beatSync,
  };
  return finishEntry(entry);
}

// ---------------------------------------------------------------------------
// Clip finder: transcript -> candidate entries with posting packages
// ---------------------------------------------------------------------------

/**
 * Parse a pasted transcript. Timestamped lines win:
 *   0:05-0:12 spoken text   |   [5s] spoken text (ends at next line)
 * Plain text needs a total duration and is split evenly across
 * sentences — labelled estimated, never presented as measured.
 */
function parseTranscriptTextInner(
  text: string,
  opts: { totalDurationSec?: number } = {},
): { ok: boolean; segments: TranscriptSegment[]; notes: string[]; errors: string[] } {
  if (typeof text !== 'string' || !text.trim() || text.length > 100_000
    || modesTextBlocked(text)) {
    return {
      ok: false, segments: [], notes: [],
      errors: ['Transcript withheld — empty, oversized, or carrying sensitive/guarantee/injection text (never echoed here). Remove it and paste again.'],
    };
  }
  if (!isRec(opts)) opts = {};
  if (opts.totalDurationSec !== undefined
    && (typeof opts.totalDurationSec !== 'number'
      || !Number.isFinite(opts.totalDurationSec)
      || opts.totalDurationSec <= 0 || opts.totalDurationSec > 14_400)) {
    return {
      ok: false, segments: [], notes: [],
      errors: ['Total duration is corrupt/out of range — timings are unmeasured, not estimated from a bad total.'],
    };
  }
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) return { ok: false, segments: [], notes: [], errors: ['Paste a transcript first.'] };
  const stamp = (m: string): number => {
    const parts = m.split(':').map(Number);
    return parts.length === 2 ? parts[0] * 60 + parts[1] : parts[0];
  };
  const ranged: TranscriptSegment[] = [];
  const starts: { startSec: number; text: string }[] = [];
  let plain = 0;
  for (const line of lines) {
    const range = line.match(/^\[?(\d+(?::\d{1,2})?(?:\.\d+)?)s?\s*[-–]\s*(\d+(?::\d{1,2})?(?:\.\d+)?)s?\]?\s+(.+)$/);
    const single = line.match(/^\[(\d+(?::\d{1,2})?(?:\.\d+)?)s?\]\s+(.+)$/);
    if (range) ranged.push({ startSec: stamp(range[1]), endSec: stamp(range[2]), text: range[3].trim() });
    else if (single) starts.push({ startSec: stamp(single[1]), text: single[2].trim() });
    else plain++;
  }
  if (ranged.length > 0 && starts.length === 0 && plain === 0) {
    const bad = ranged.find((s) => !Number.isFinite(s.startSec)
      || !Number.isFinite(s.endSec) || s.startSec < 0
      || !(s.endSec > s.startSec) || s.endSec > 14_400);
    if (bad) return { ok: false, segments: [], notes: [], errors: ['A transcript range is corrupt/out of range or ends before it starts — timings unmeasured.'] };
    return { ok: true, segments: ranged, notes: ['Timings taken from the pasted transcript ranges.'], errors: [] };
  }
  if (starts.length > 0 && ranged.length === 0 && plain === 0) {
    const total = opts.totalDurationSec;
    if (starts.some((st, i) => !Number.isFinite(st.startSec)
      || st.startSec < 0 || st.startSec > 14_400
      || (i > 0 && st.startSec <= starts[i - 1].startSec))) {
      return { ok: false, segments: [], notes: [], errors: ['Transcript timestamps are corrupt/out of order — timings unmeasured.'] };
    }
    const segments = starts.map((s, i) => ({
      startSec: s.startSec,
      endSec: starts[i + 1]?.startSec ?? (total && total > s.startSec ? total : s.startSec + 5),
      text: s.text,
    }));
    return {
      ok: true,
      segments,
      notes: [
        total
          ? 'Line ends taken from the next timestamp; the last line ends at the supplied total duration.'
          : 'Line ends taken from the next timestamp; the last line is assumed 5s (no total duration supplied) — estimated.',
      ],
      errors: [],
    };
  }
  if (ranged.length > 0 || starts.length > 0) {
    return {
      ok: false,
      segments: [],
      notes: [],
      errors: ['Transcript mixes timestamped and plain lines — timestamp every line, or paste plain text with a total duration.'],
    };
  }
  const total = opts.totalDurationSec;
  if (!total || !Number.isFinite(total) || total <= 0) {
    return {
      ok: false,
      segments: [],
      notes: [],
      errors: ['Plain transcript has no timings. Add timestamps per line, or give the total duration so timings can be estimated evenly (labelled estimated).'],
    };
  }
  const sentences = text.replace(/\s+/g, ' ').match(/[^.!?]+[.!?]+/g)?.map((s) => s.trim()) ?? [];
  if (sentences.length === 0) {
    return { ok: false, segments: [], notes: [], errors: ['No complete sentences found in the transcript.'] };
  }
  const per = total / sentences.length;
  return {
    ok: true,
    segments: sentences.map((s, i) => ({
      startSec: Math.round(i * per * 100) / 100,
      endSec: Math.round((i + 1) * per * 100) / 100,
      text: s,
    })),
    notes: [`No timestamps supplied: ${sentences.length} sentences spread evenly over ${total}s — timings are estimated, not measured.`],
    errors: [],
  };
}

function buildClipEntriesInner(input: {
  segments: TranscriptSegment[];
  sourceLabel: string;
  /** Creator confirms the long-form source is theirs/licensed. */
  rightsAck: boolean;
  niche: string;
  nicheHashtags: string[];
  options?: ClipFinderOptions;
  now?: string;
}): { ok: boolean; errors: string[]; entries: ModeApprovalEntry[]; notes: string[]; suppressedCount: number } {
  const now = input.now ?? new Date().toISOString();
  if (!input.rightsAck) {
    return {
      ok: false,
      errors: ['Confirm the source is your own or licensed for clipping first — clip candidates carry licence unknown until then.'],
      entries: [],
      notes: [],
      suppressedCount: 0,
    };
  }
  const result = findClips(input.segments, input.options);
  const entries = result.candidates.map((candidate) => {
    const sentences = candidate.transcriptText.match(/[^.!?]+[.!?]+/g)?.map((s) => s.trim()) ?? [];
    const pkg = buildPostingPackage({
      stakeText: candidate.hookLine,
      payoffText: sentences.length > 1 ? sentences[sentences.length - 1] : undefined,
      niche: input.niche,
      nicheHashtags: input.nicheHashtags,
    });
    const entry = baseEntry(
      'clip',
      `${input.sourceLabel}:${candidate.id}:${candidate.startSec}`,
      now,
      `Clip ${candidate.startSec}–${candidate.endSec}s: ${candidate.hookLine.slice(0, 80)}`,
      candidate.hookLine,
      '',
      pkg.hookVariants,
    );
    entry.summary = [
      `${candidate.durationSec}s moment (${candidate.startSec}–${candidate.endSec}s), ranking score ${candidate.totalScore}/100 (disclosed weights, n=1 uncalibrated — not a virality prediction).`,
      `Hook evidence: ${candidate.hook.evidence.join('; ') || 'none of the scored hook markers'}.`,
      `Reframe: ${candidate.reframe.mode === 'face_track_plan' ? 'face-tracked crop keyframes from supplied boxes' : 'centre crop — NOT face-tracked (no face boxes supplied)'}.`,
      `Posting package draft: cover "${pkg.coverVariants.find((c) => c.id === pkg.coverChoiceId)?.text ?? ''}", hashtags ${pkg.hashtags.join(' ') || 'none accepted'}.`,
    ];
    entry.warnings.push(candidate.licenceNote);
    if (pkg.rejectedHashtags.length > 0) {
      entry.warnings.push(
        `Hashtags rejected: ${pkg.rejectedHashtags.map((r) => `${r.tag} (${r.reason})`).join('; ')}`,
      );
    }
    entry.disclosures.push(
      pkg.draftDisclosure,
      'Approving a clip approves it for generation/render preparation only — the reframe/caption render still produces a draft that waits for approval.',
    );
    attachScriptAudit(entry, {
      hook: candidate.hookLine,
      scenes: (sentences.length ? sentences : [candidate.transcriptText]).map((line) => ({
        voiceoverLine: line,
        onScreenCaption: '',
        // The clip frame itself is the visual; no description is
        // invented for it, so coherence reads honest-text only when
        // the caption carries the line — flagged lines disclose that
        // visual evidence arrives at render preparation.
        visualDescription: '',
        visualIntent: 'textCard',
      })),
      niche: input.niche,
      topic: candidate.hookLine,
    });
    entry.disclosures.push(
      'Clip script audit reads the transcript lines as honest text: frame evidence is assessed at render preparation, so a coherence pass here is not visual proof and licence stays as recorded above.',
    );
    entry.clip = { candidate, postingPackage: pkg, sourceLabel: clean(input.sourceLabel, 200) };
    return finishEntry(entry);
  });
  return {
    ok: true,
    errors: [],
    entries,
    notes: result.notes,
    suppressedCount: result.suppressed.length,
  };
}

// ---------------------------------------------------------------------------
// Queue operations (pure; UI persists the result)
// ---------------------------------------------------------------------------

export interface QueueOpResult {
  queue: ModeApprovalEntry[];
  ok: boolean;
  error?: string;
  notice?: string;
}

function addEntriesInner(queue: ModeApprovalEntry[], entries: ModeApprovalEntry[]): QueueOpResult {
  const base = safeQueue(queue);
  if (!base || !Array.isArray(entries)) {
    return {
      queue: [], ok: false,
      error: 'Approval queue withheld — queue/entries missing or corrupt; nothing was added or approved.',
    };
  }
  const usable = entries.filter(isUsableEntry);
  const withheld = entries.length - usable.length;
  const existing = new Set(base.map((e) => e.id));
  const fresh: ModeApprovalEntry[] = [];
  let demoted = 0;
  for (const entry of usable) {
    if (existing.has(entry.id)) continue;
    existing.add(entry.id);
    // Approval gate: a smuggled approved/queued status or an
    // autoPublish flag never enters the queue as-is.
    const blockers = Array.isArray(entry.blockers)
      ? entry.blockers.filter((b) => typeof b === 'string') : [];
    let status = entry.status;
    if (status === 'approved_for_generation' || status === 'queued_for_generation'
      || !ENTRY_STATUSES.includes(status)) {
      status = blockers.length ? 'blocked' : 'pending_creator_approval';
      demoted++;
    } else if (blockers.length && status === 'pending_creator_approval') {
      status = 'blocked';
      demoted++;
    }
    fresh.push({
      ...entry, status, blockers, autoPublish: false,
      hookVariants: Array.isArray(entry.hookVariants) ? entry.hookVariants : [],
      warnings: Array.isArray(entry.warnings) ? entry.warnings : [],
      summary: Array.isArray(entry.summary) ? entry.summary : [],
      disclosures: Array.isArray(entry.disclosures) ? entry.disclosures : [],
    });
  }
  const dupes = usable.length - fresh.length;
  const next = [...fresh, ...base].slice(0, MODE_QUEUE_MAX_ENTRIES);
  const dropped = fresh.length + base.length - next.length;
  return {
    queue: next,
    ok: fresh.length > 0,
    error: fresh.length === 0
      ? withheld
        ? 'Entries withheld — corrupt or sensitive entries never enter the approval queue.'
        : 'Already in the approval queue — not duplicated.'
      : undefined,
    notice: [
      fresh.length ? `${fresh.length} entr${fresh.length === 1 ? 'y' : 'ies'} added to the approval queue.` : '',
      dupes ? `${dupes} duplicate(s) skipped.` : '',
      withheld ? `${withheld} corrupt/sensitive entr${withheld === 1 ? 'y' : 'ies'} withheld (never echoed).` : '',
      demoted ? `${demoted} entr${demoted === 1 ? 'y' : 'ies'} demoted to pending/blocked — approval cannot be smuggled into the queue.` : '',
      dropped > 0 ? `Queue capped at ${MODE_QUEUE_MAX_ENTRIES}: ${dropped} oldest entr${dropped === 1 ? 'y' : 'ies'} dropped.` : '',
    ]
      .filter(Boolean)
      .join(' '),
  };
}

function chooseHookVariantInner(
  queue: ModeApprovalEntry[],
  entryId: string,
  variantId: string,
): QueueOpResult {
  const safe = safeQueue(queue);
  if (!safe || typeof entryId !== 'string' || typeof variantId !== 'string'
    || modesTextBlocked(entryId) || modesTextBlocked(variantId)) {
    return { queue: [], ok: false, error: 'Queue withheld — corrupt queue or choice; nothing changed.' };
  }
  queue = safe;
  const entry = queue.find((e) => e.id === entryId);
  if (!entry) return { queue, ok: false, error: 'That queue entry no longer exists.' };
  if (entry.status !== 'pending_creator_approval' && entry.status !== 'changes_requested') {
    return { queue, ok: false, error: `Hook choice is locked once an entry is ${entry.status.replace(/_/g, ' ')}.` };
  }
  if (!Array.isArray(entry.hookVariants)
    || !entry.hookVariants.some((v) => isRec(v) && v.id === variantId)) {
    return { queue, ok: false, error: 'That hook variant is not one of this entry\'s A/B options.' };
  }
  return {
    queue: queue.map((e) => (e.id === entryId ? { ...e, chosenHookId: variantId } : e)),
    ok: true,
    notice: 'Hook variant chosen. It stays a draft choice until you approve.',
  };
}

function decideEntryInner(
  queue: ModeApprovalEntry[],
  entryId: string,
  decision: 'approve' | 'reject' | 'request_changes',
  note?: string,
): QueueOpResult {
  const safe = safeQueue(queue);
  if (!safe || typeof entryId !== 'string' || modesTextBlocked(entryId)
    || (decision !== 'approve' && decision !== 'reject' && decision !== 'request_changes')) {
    return { queue: [], ok: false, error: 'Queue withheld — corrupt queue or decision; nothing was approved.' };
  }
  queue = safe;
  const entry = queue.find((e) => e.id === entryId);
  if (!entry) return { queue, ok: false, error: 'That queue entry no longer exists.' };
  if (decision === 'approve') {
    if (entry.status === 'blocked' || (Array.isArray(entry.blockers) && entry.blockers.length > 0)) {
      return {
        queue,
        ok: false,
        error: `Cannot approve: ${(Array.isArray(entry.blockers) ? entry.blockers[0] : undefined) ?? 'this entry is blocked.'}`,
      };
    }
    if (entry.status !== 'pending_creator_approval' && entry.status !== 'changes_requested') {
      return { queue, ok: false, error: `Already ${entry.status.replace(/_/g, ' ')} — approval is not repeatable.` };
    }
    if (Array.isArray(entry.hookVariants) && entry.hookVariants.length > 0 && !entry.chosenHookId) {
      return { queue, ok: false, error: 'Pick a hook A/B variant before approving.' };
    }
  } else if (
    entry.status === 'approved_for_generation' ||
    entry.status === 'queued_for_generation' ||
    entry.status === 'rejected_by_creator'
  ) {
    return { queue, ok: false, error: `Already ${entry.status.replace(/_/g, ' ')}.` };
  }
  const status: ModeEntryStatus =
    decision === 'approve'
      ? 'approved_for_generation'
      : decision === 'reject'
        ? 'rejected_by_creator'
        : 'changes_requested';
  return {
    queue: queue.map((e) =>
      e.id === entryId ? { ...e, status, decisionNote: clean(note, 500) || e.decisionNote } : e,
    ),
    ok: true,
    notice:
      decision === 'approve'
        ? 'Approved for generation. Nothing is posted — queue it below, and the generated draft will wait for its own approval.'
        : decision === 'reject'
          ? 'Rejected. It stays in the queue record; nothing was generated or posted.'
          : 'Changes requested. Rebuild the entry with the fix, or re-approve this one.',
  };
}

function markQueuedInner(
  queue: ModeApprovalEntry[],
  entryId: string,
  jobId: string,
): QueueOpResult {
  const safe = safeQueue(queue);
  if (!safe || typeof entryId !== 'string' || typeof jobId !== 'string'
    || !jobId.trim() || modesTextBlocked(entryId) || modesTextBlocked(jobId)) {
    return { queue: [], ok: false, error: 'Queue withheld — corrupt queue or job id; nothing was queued.' };
  }
  queue = safe;
  const entry = queue.find((e) => e.id === entryId);
  if (!entry) return { queue, ok: false, error: 'That queue entry no longer exists.' };
  if (entry.status !== 'approved_for_generation') {
    return { queue, ok: false, error: 'Only an approved entry can be queued for generation.' };
  }
  return {
    queue: queue.map((e) =>
      e.id === entryId ? { ...e, status: 'queued_for_generation' as const, queuedJobId: jobId } : e,
    ),
    ok: true,
    notice: 'Queued for generation under the workspace cost caps and quota ledger. Process it from "Make several at once"; the draft waits for approval.',
  };
}

function countModeDraftsWaitingInner(queue: ModeApprovalEntry[]): number {
  return (safeQueue(queue) ?? []).filter(
    (e) => e.status === 'pending_creator_approval' || e.status === 'changes_requested',
  ).length;
}

// ---------------------------------------------------------------------------
// Generation handoff: approved entry -> batch-queue source text
// ---------------------------------------------------------------------------

/**
 * The generation pipeline is reached through the existing batch
 * queue (quota-counted server-side, cost-capped, resulting run
 * approval-gated). The structure constraints travel in the job's
 * source text as instructions — disclosed as prompt-level guidance,
 * not hard scene enforcement, until the render lane reads them.
 */
function toGenerationRequestInner(entry: ModeApprovalEntry): {
  ok: boolean;
  error?: string;
  topic?: string;
  sourceText?: string;
  disclosures: string[];
} {
  if (!isUsableEntry(entry)) {
    return { ok: false, error: 'Entry withheld — missing/corrupt/sensitive; nothing goes to generation.', disclosures: [] };
  }
  if (entry.status !== 'approved_for_generation') {
    return {
      ok: false,
      error: `Entry is ${entry.status.replace(/_/g, ' ')} — only approved entries go to generation.`,
      disclosures: [],
    };
  }
  if (Array.isArray(entry.blockers) && entry.blockers.length > 0) {
    return { ok: false, error: `Blocked: ${entry.blockers[0]}`, disclosures: [] };
  }
  const hook = (Array.isArray(entry.hookVariants) ? entry.hookVariants : [])
    .find((v) => isRec(v) && v.id === entry.chosenHookId);
  const lines: string[] = [`Topic: ${entry.topic}`];
  if (entry.buyerDetail) lines.push(`My detail (use figures verbatim, invent none): ${entry.buyerDetail.slice(0, 600)}`);
  if (hook) lines.push(`Chosen hook (${hook.shape}): ${hook.text}`);
  if (entry.kind === 'reference' && entry.reference) {
    const { plan, structure } = entry.reference;
    lines.push(
      `Reference structure to follow (structure only, never its words/footage/music): ${structure.sceneCount} scenes, ${structure.totalDurationSec}s, hook ${structure.hookPattern}, captions ${structure.captionPosition}/${structure.captionAnimationClass}${structure.bpm ? `, music ~${structure.bpm} BPM from my own licensed track` : ''}.`,
      `Scene plan: ${plan.scenes.map((s) => `${s.role} ${s.durationSec}s (${s.visual.rung}${s.visual.isPlaceholder ? ', placeholder owed' : ''})`).join('; ')}.`,
    );
    if (plan.placeholders.length) lines.push(`Placeholders still owed by me: ${plan.placeholders.join(' | ')}`);
  }
  if (entry.kind === 'template' && entry.template) {
    const { apply } = entry.template;
    lines.push(
      `Template "${entry.template.templateName}" scene plan: ${apply.scenePlan
        .map((s) => `${s.role} ${s.durationSec}s${s.captionText ? ` caption "${s.captionText}"` : ''}`)
        .join('; ')}.`,
    );
  }
  if (entry.kind === 'clip' && entry.clip) {
    const c = entry.clip.candidate;
    lines.push(
      `Clip moment ${c.startSec}–${c.endSec}s from "${entry.clip.sourceLabel}": "${c.transcriptText.slice(0, 400)}"`,
      `Caption draft: ${entry.clip.postingPackage.captionDraft.replace(/\s+/g, ' ').slice(0, 300)}`,
    );
  }
  lines.push('Approval gate: draft only, auto-publish off. Licence honesty: unknown licence is never commercial-allowed.');
  let sourceText = lines.join('\n');
  const disclosures = [
    'Generation runs through the existing batch queue: quota-counted, cost-capped, and the resulting draft waits for your approval.',
    'Structure constraints travel as generation instructions (prompt-level), not hard render enforcement yet.',
  ];
  if (sourceText.length > GENERATION_SOURCE_TEXT_MAX) {
    sourceText = `${sourceText.slice(0, GENERATION_SOURCE_TEXT_MAX - 40)}\n[trimmed to fit the queue — full plan stays on the approval entry]`;
    disclosures.push('Source text was trimmed to the batch-queue cap; the full plan remains on the approval entry.');
  }
  if (modesTextBlocked(sourceText) || modesTextBlocked(entry.topic)) {
    return {
      ok: false,
      error: 'Generation handoff withheld — entry text carries sensitive/guarantee/injection text (never echoed here).',
      disclosures: [],
    };
  }
  return { ok: true, topic: entry.topic, sourceText, disclosures };
}

// ---------------------------------------------------------------------------
// Persistence (this-device queue; sanitized load, tamper demotion)
// ---------------------------------------------------------------------------

function serializeModeQueueInner(queue: ModeApprovalEntry[]): string {
  return JSON.stringify({
    version: MODES_PIPELINE_VERSION,
    entries: safeQueue(queue) ?? [],
  });
}

function deserializeModeQueueInner(json: string | null): {
  queue: ModeApprovalEntry[];
  report: string[];
} {
  const report: string[] = [];
  if (typeof json !== 'string' || !json) return { queue: [], report };
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { queue: [], report: ['Saved mode queue was not valid JSON — started empty rather than guessing.'] };
  }
  const entriesRaw =
    raw && typeof raw === 'object' && Array.isArray((raw as { entries?: unknown }).entries)
      ? ((raw as { entries: unknown[] }).entries)
      : null;
  if (!entriesRaw) return { queue: [], report: ['Saved mode queue had no entries array — started empty.'] };
  const queue: ModeApprovalEntry[] = [];
  for (const [i, item] of entriesRaw.entries()) {
    const e = item as Partial<ModeApprovalEntry> | null;
    if (
      !e ||
      typeof e !== 'object' ||
      typeof e.id !== 'string' || !MODE_ENTRY_ID.test(e.id) ||
      modesTextBlocked(e.id) ||
      (e.kind !== 'reference' && e.kind !== 'template' && e.kind !== 'clip') ||
      typeof e.title !== 'string' || modesTextBlocked(e.title) ||
      !ENTRY_STATUSES.includes(e.status as ModeEntryStatus)
    ) {
      report.push(`Saved entry ${i + 1} was malformed and dropped.`);
      continue;
    }
    const entry = e as ModeApprovalEntry;
    entry.autoPublish = false;
    entry.blockers = Array.isArray(entry.blockers) ? entry.blockers.filter((b) => typeof b === 'string') : [];
    entry.warnings = Array.isArray(entry.warnings) ? entry.warnings : [];
    entry.summary = Array.isArray(entry.summary) ? entry.summary : [];
    entry.disclosures = Array.isArray(entry.disclosures) ? entry.disclosures : [];
    entry.hookVariants = Array.isArray(entry.hookVariants) ? entry.hookVariants : [];
    if (entry.chosenHookId && !entry.hookVariants.some((v) => v.id === entry.chosenHookId)) {
      entry.chosenHookId = winnerHookId(entry.hookVariants);
      report.push(`Entry "${entry.title}": saved hook choice did not match its variants — reset to the draft winner.`);
    }
    // Tamper guard: an approved/queued entry carrying blockers, or a
    // reference entry whose audit blocked, is demoted — approval
    // cannot be smuggled through storage.
    const auditBlocked = entry.kind === 'reference' && entry.reference?.audit?.blocked === true;
    if (
      (entry.blockers.length > 0 || auditBlocked) &&
      (entry.status === 'approved_for_generation' || entry.status === 'queued_for_generation' || entry.status === 'pending_creator_approval')
    ) {
      entry.status = 'blocked';
      report.push(`Entry "${entry.title}" carried blockers with an approvable status — demoted to blocked on load.`);
    }
    // Batch 23A: script audit summary recomputed from the stored
    // plan on load (tamper-proof recompute); unverifiable records
    // drop with a report line, never read as passed.
    if (entry.scriptAudit !== undefined) {
      const hook =
        entry.hookVariants.find((v) => v.id === entry.chosenHookId)?.text ?? entry.topic;
      const recomputeScenes =
        entry.kind === 'reference' && entry.reference?.plan?.scenes
          ? entry.reference.plan.scenes.map((sc) => ({
              voiceoverLine: sc.spokenLine,
              onScreenCaption: sc.captionText,
              visualDescription:
                sc.visual?.title ?? sc.visual?.placeholderInstruction ?? '',
              durationSec: sc.durationSec,
              visualIntent:
                sc.visual?.isPlaceholder || sc.visual?.rung === 'text'
                  ? 'textCard'
                  : 'literal',
            }))
          : entry.kind === 'template' && entry.template?.apply?.scenePlan
            ? entry.template.apply.scenePlan.map((sc) => ({
                voiceoverLine: sc.voiceoverText ?? '',
                onScreenCaption: sc.captionText ?? '',
                visualDescription: sc.instruction ?? '',
                durationSec: sc.durationSec,
                visualIntent:
                  sc.fill === 'text_card' || sc.fill === 'placeholder'
                    ? 'textCard'
                    : 'literal',
              }))
            : entry.kind === 'clip' && entry.clip?.candidate?.transcriptText
              ? (entry.clip.candidate.transcriptText.match(/[^.!?]+[.!?]+/g)?.map((t) => t.trim()) ??
                 [entry.clip.candidate.transcriptText]).map((line) => ({
                  voiceoverLine: line,
                  onScreenCaption: '',
                  visualDescription: '',
                  visualIntent: 'textCard',
                }))
              : [];
      const sanitized = sanitizeScriptAuditRecord(entry.scriptAudit, {
        hook,
        scenes: recomputeScenes,
        buyerDetail: entry.buyerDetail || null,
      });
      if (sanitized) entry.scriptAudit = sanitized;
      else {
        delete entry.scriptAudit;
        report.push(
          `Entry "${entry.title}": saved script audit could not be verified against its plan — dropped, not read as passed.`,
        );
      }
    }
    // auditOnly must never persist on an entry; strip if smuggled in.
    const ref = entry.reference as unknown as Record<string, unknown> | undefined;
    if (ref && 'auditOnly' in ref) delete ref.auditOnly;
    queue.push(entry);
  }
  return { queue: queue.slice(0, MODE_QUEUE_MAX_ENTRIES), report };
}

// Batch 74: getter/proxy input fails closed, never throws.
// Approval gate untouched: fallbacks are blocked/withheld only.
export function modesTextBlocked(...args: Parameters<typeof modesTextBlockedInner>): ReturnType<typeof modesTextBlockedInner> {
  try { return modesTextBlockedInner(...args); } catch { return true; }
}
export function parseReferenceIntake(...args: Parameters<typeof parseReferenceIntakeInner>): ReturnType<typeof parseReferenceIntakeInner> {
  try { return parseReferenceIntakeInner(...args); } catch { return { ok: false, errors: ['Reference intake is corrupt/unreadable — nothing was queued.'], disclosures: [], platform: null, sourceUrl: null, file: null, creatorHandle: null, cacheKey: null }; }
}
export function assessAnalysisAvailability(...args: Parameters<typeof assessAnalysisAvailabilityInner>): ReturnType<typeof assessAnalysisAvailabilityInner> {
  try { return assessAnalysisAvailabilityInner(...args); } catch { return { state: 'unavailable', canPlanNow: false, reasons: ['Analysis availability is unmeasured — corrupt/unreadable input, so no live run can be promised.'], quotaPlan: { visionCalls: 1, sttCalls: 1, filesApiOps: 3, note: 'Quota is reserved before every provider attempt; denial means no call.' } }; }
}
export function parseAnalysedMetadataJson(...args: Parameters<typeof parseAnalysedMetadataJsonInner>): ReturnType<typeof parseAnalysedMetadataJsonInner> {
  try { return parseAnalysedMetadataJsonInner(...args); } catch { return { ok: false, errors: ['Analysed metadata withheld — corrupt/unreadable input.'] }; }
}
export function buildReferenceEntry(...args: Parameters<typeof buildReferenceEntryInner>): ReturnType<typeof buildReferenceEntryInner> {
  try { return buildReferenceEntryInner(...args); } catch { return ({ id: 'mode-blocked-unmeasured', kind: 'reference', title: 'Entry withheld — corrupt input', createdAt: new Date(0).toISOString(), status: 'blocked', autoPublish: false, topic: '', buyerDetail: '', summary: [], disclosures: ['Approval gate: auto-publish is off; nothing posts for you.'], blockers: ['Entry input was corrupt/unreadable — nothing was approved or queued.'], warnings: [], hookVariants: [], chosenHookId: null } as ModeApprovalEntry); }
}
export function buildTimelineDownloads(...args: Parameters<typeof buildTimelineDownloadsInner>): ReturnType<typeof buildTimelineDownloadsInner> {
  try { return buildTimelineDownloadsInner(...args); } catch { return { ok: false, error: 'Timeline export withheld — corrupt/unreadable entry.', disclosures: [] }; }
}
export function saveRunAsTemplate(...args: Parameters<typeof saveRunAsTemplateInner>): ReturnType<typeof saveRunAsTemplateInner> {
  try { return saveRunAsTemplateInner(...args); } catch { return { ok: false, errors: ['Template withheld — corrupt/unreadable input.'], disclosures: [] }; }
}
export function buildTemplateEntry(...args: Parameters<typeof buildTemplateEntryInner>): ReturnType<typeof buildTemplateEntryInner> {
  try { return buildTemplateEntryInner(...args); } catch { return ({ id: 'mode-blocked-unmeasured', kind: 'template', title: 'Entry withheld — corrupt input', createdAt: new Date(0).toISOString(), status: 'blocked', autoPublish: false, topic: '', buyerDetail: '', summary: [], disclosures: ['Approval gate: auto-publish is off; nothing posts for you.'], blockers: ['Entry input was corrupt/unreadable — nothing was approved or queued.'], warnings: [], hookVariants: [], chosenHookId: null } as ModeApprovalEntry); }
}
export function parseTranscriptText(...args: Parameters<typeof parseTranscriptTextInner>): ReturnType<typeof parseTranscriptTextInner> {
  try { return parseTranscriptTextInner(...args); } catch { return { ok: false, segments: [], notes: [], errors: ['Transcript withheld — corrupt/unreadable input.'] }; }
}
export function buildClipEntries(...args: Parameters<typeof buildClipEntriesInner>): ReturnType<typeof buildClipEntriesInner> {
  try { return buildClipEntriesInner(...args); } catch { return { ok: false, errors: ['Clip entries withheld — corrupt/unreadable input.'], entries: [], notes: [], suppressedCount: 0 }; }
}
export function addEntries(...args: Parameters<typeof addEntriesInner>): ReturnType<typeof addEntriesInner> {
  try { return addEntriesInner(...args); } catch { return { queue: [], ok: false, error: 'Queue withheld — corrupt/unreadable input; nothing was approved or queued.' }; }
}
export function chooseHookVariant(...args: Parameters<typeof chooseHookVariantInner>): ReturnType<typeof chooseHookVariantInner> {
  try { return chooseHookVariantInner(...args); } catch { return { queue: [], ok: false, error: 'Queue withheld — corrupt/unreadable input; nothing was approved or queued.' }; }
}
export function decideEntry(...args: Parameters<typeof decideEntryInner>): ReturnType<typeof decideEntryInner> {
  try { return decideEntryInner(...args); } catch { return { queue: [], ok: false, error: 'Queue withheld — corrupt/unreadable input; nothing was approved or queued.' }; }
}
export function markQueued(...args: Parameters<typeof markQueuedInner>): ReturnType<typeof markQueuedInner> {
  try { return markQueuedInner(...args); } catch { return { queue: [], ok: false, error: 'Queue withheld — corrupt/unreadable input; nothing was approved or queued.' }; }
}
export function countModeDraftsWaiting(...args: Parameters<typeof countModeDraftsWaitingInner>): ReturnType<typeof countModeDraftsWaitingInner> {
  try { return countModeDraftsWaitingInner(...args); } catch { return 0; }
}
export function toGenerationRequest(...args: Parameters<typeof toGenerationRequestInner>): ReturnType<typeof toGenerationRequestInner> {
  try { return toGenerationRequestInner(...args); } catch { return { ok: false, error: 'Generation handoff withheld — corrupt/unreadable entry; nothing goes to generation.', disclosures: [] }; }
}
export function serializeModeQueue(...args: Parameters<typeof serializeModeQueueInner>): ReturnType<typeof serializeModeQueueInner> {
  try { return serializeModeQueueInner(...args); } catch { return JSON.stringify({ version: MODES_PIPELINE_VERSION, entries: [] }); }
}
export function deserializeModeQueue(...args: Parameters<typeof deserializeModeQueueInner>): ReturnType<typeof deserializeModeQueueInner> {
  try { return deserializeModeQueueInner(...args); } catch { return { queue: [], report: ['Saved mode queue was corrupt/unreadable — started empty rather than guessing.'] }; }
}
