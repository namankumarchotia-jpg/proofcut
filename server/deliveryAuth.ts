// Central asset-delivery authorization (PR58 trust boundaries).
// Every file-delivery route (/media, /videos, /audio) must pass
// through deliveryGate so an agency-linked file is served only while
// agencyClipExportGate passes (both approvals + authorization valid).
// Revocation therefore blocks direct URLs on every route, and
// agency-linked files are never cacheable (no stale-copy bypass).
//
// Claude Fix 1B/1C (11 Dec 2026): filename matching is normalised the
// way Windows/macOS filesystems resolve names — case-insensitively,
// ignoring trailing dots/spaces and any query string — so OUT.MP4,
// out.mp4. and out.mp4?x=1 cannot slip past a gate recorded for
// out.mp4. A missing/unreadable workspace fails CLOSED: if we cannot
// prove a file is unlinked personal media, we do not serve it.
//
// Batch 38 (batch37 owner fix 2): empty/traversal/encoded/ADS names
// fail closed instead of passing as unlinked personal media;
// matching NFC-normalizes so an NFD request (cafe + combining acute)
// hits the NFC-linked agency clip instead of missing it; duplicate
// agency clips (or conflicting manifests) for one filename block as
// ambiguous instead of serving on the first match (approved-first +
// revoked-second); resolveDeliveryFile requires the realpath to stay
// inside the delivery dir, so a symlink planted inside cannot serve
// files outside it.
//
// Batch 77 (batch76 owner fix 1): duplicate ids in the linkage
// arrays (clips/reels/clients/runs) block as ambiguous — a duplicate
// uploadReel id previously masked the agency linkage (find-first)
// and duplicate client ids served past a revoked second record.
// Linkage now considers EVERY reel sharing the clip's uploadReelId.
// Workspace arrays are bounded (5000 each) and getter/corrupt
// inputs fail closed generically, never throw or echo. Clock: a
// future clock (>5min skew) or a clock >366 days past is rejected;
// within that past horizon (kept so pinned fixed-date fixtures stay
// valid) an agency authorization must ALSO pass at real now, so a
// past clock can never revive an expired/revoked authorization —
// the dual check is strictly stronger than a past bound alone for
// expiry, and production passes new Date() regardless.
//
// Voice recompute: deliveryGate previously called manifestUnlockGate
// WITHOUT currentVoiceDisclosure, so a sealed human_recorded/none
// claim always blocked agency delivery as unverified and a sealed
// synthetic claim was never checked against the run at all. The
// disclosure is now recomputed from the run record carrying the
// manifest (correctRunDisclosure) and passed in: sealed-vs-
// recomputed mismatch blocks agency (personal warns via the gate),
// and an unknown/blocked recomputed voice blocks both modes. A run
// with NO voice evidence recomputes unknown-blocked, so even a
// synthetic seal blocks — fail closed, never a warning-only pass.
import fs from 'node:fs';
import path from 'node:path';
import { agencyClipExportGate } from '../src/lib/agencyClients';
import { strictAgencyClipExportGate } from './batch40HuntOptions';
import { manifestUnlockGate, type ExportApprovalProof, type ExportManifest } from './exportManifest';
import { buildAssetRegistry } from '../src/lib/assetRegistry';
import { correctRunDisclosure, type VoiceDisclosure } from '../src/lib/humanVoice';

export interface DeliveryWorkspace {
  agencyClipDrafts?: any[];
  uploadReels?: any[];
  agencyClients?: any[];
  materials?: any[];
  reelRuns?: any[];
}

export interface DeliveryVerdict {
  ok: boolean;
  agencyLinked: boolean;
  error?: string;
  code?: string;
  /** Suggested HTTP status when ok is false (409 gate, 503 unreadable). */
  status?: number;
  cacheControl: string;
}

const INVISIBLE = /[\u0000-\u001f\u007f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb]/;

/**
 * Normalise a delivery filename (or the tail of a stored URL) for
 * comparison: drop query/hash, percent-decode until stable (stored
 * refs may be encoded; request names are validated separately and
 * encoded request names are rejected, never decoded-and-served),
 * take the last path segment, NFC-normalize, strip trailing
 * dots/spaces (Windows), lowercase (Windows/macOS default).
 */
export function normalizeDeliveryFilename(name: string): string {
  if (!name || typeof name !== 'string') return '';
  let s = String(name).split(/[?#]/)[0];
  for (let i = 0; i < 4; i++) {
    try {
      const decoded = decodeURIComponent(s);
      if (decoded === s) break;
      s = decoded;
    } catch { break; /* keep raw; validation rejects encoded names */ }
  }
  s = s.split(/[?#]/)[0].split(/[\\/]/).pop() ?? '';
  return s.normalize('NFC').replace(/[. ]+$/, '').toLowerCase().normalize('NFC');
}

/**
 * Why a *requested* delivery filename is unacceptable, or null.
 * Request names must be plain basenames: empty, path/traversal,
 * percent-encoded (the router already decoded once, so a literal
 * %XX is a double-encoding attempt), ADS colon, invisible/control
 * characters and extensionless names all fail closed. Case,
 * trailing-dot/space, query-string and NFD variants are NOT
 * rejected here — they normalize onto the recorded gate name.
 */
export function deliveryFilenameProblem(filename: unknown): string | null {
  if (typeof filename !== 'string' || !filename.trim()) return 'filename is empty';
  if (filename.length > 255) return 'filename is too long';
  if (INVISIBLE.test(filename)) return 'filename carries invisible/control characters';
  const name = filename.split(/[?#]/)[0];
  if (!name.trim()) return 'filename is empty';
  if (/[/\\]/.test(name)) return 'filename carries a path — delivery names are basenames only';
  if (name.includes(':')) return 'filename carries ":" (alternate-data-stream form)';
  if (/%[0-9a-f]{2}/i.test(name)) return 'filename is percent-encoded';
  const normalized = normalizeDeliveryFilename(name);
  if (!normalized || normalized === '.' || normalized === '..') return 'filename is empty';
  if (!/^[^.]+\.[a-z0-9]{1,10}$/.test(normalized)) return 'filename has no plain extension';
  return null;
}

function realpathInside(realDir: string, candidate: string): string | null {
  let real: string;
  try { real = fs.realpathSync(candidate); } catch { return null; }
  if (real !== realDir && !real.startsWith(realDir + path.sep)) return null;
  try { return fs.statSync(real).isFile() ? real : null; } catch { return null; }
}

/**
 * Resolve a requested filename inside dir, tolerating the same
 * case/trailing-dot/NFC variants the gate normalises, so an approved
 * file serves identically on Linux and Windows. Returns the real
 * on-disk path or null. Never escapes dir: symlinks (planted entry
 * or variant-matched entry) must realpath back inside dir, and an
 * ambiguous variant match (OUT.mp4 and out.mp4 both present for a
 * third casing) resolves to nothing rather than guessing.
 */
export function resolveDeliveryFile(dir: string, filename: string): string | null {
  if (typeof dir !== 'string' || !dir || deliveryFilenameProblem(filename)) return null;
  let realDir: string;
  try {
    realDir = fs.realpathSync(dir);
    if (!fs.statSync(realDir).isDirectory()) return null;
  } catch { return null; }
  const plain = filename.split(/[?#]/)[0].normalize('NFC').replace(/[. ]+$/, '');
  const exact = path.join(realDir, plain);
  try {
    const st = fs.lstatSync(exact);
    if (st.isSymbolicLink()) return realpathInside(realDir, exact);
    return st.isFile() ? exact : null;
  } catch { /* fall through to variant matching */ }
  const wanted = normalizeDeliveryFilename(filename);
  if (!wanted) return null;
  let entries: string[];
  try { entries = fs.readdirSync(realDir); } catch { return null; }
  const hits = entries.filter((e) => normalizeDeliveryFilename(e) === wanted);
  if (hits.length !== 1) return null;
  const candidate = path.join(realDir, hits[0]);
  try {
    const st = fs.lstatSync(candidate);
    if (st.isSymbolicLink()) return realpathInside(realDir, candidate);
    return st.isFile() ? candidate : null;
  } catch { return null; }
}

/** Refs of EVERY reel sharing an id (batch77: find-first let a
 *  duplicate uploadReel id mask the agency-linked reel). */
function reelRefsById(ws: DeliveryWorkspace): Map<unknown, unknown[]> {
  const byId = new Map<unknown, unknown[]>();
  for (const reel of Array.isArray(ws.uploadReels) ? ws.uploadReels : []) {
    const refs = byId.get(reel?.id) ?? [];
    refs.push(reel?.clip?.mediaUrl, reel?.clip?.outputFilename, reel?.clip?.audioUrl);
    byId.set(reel?.id, refs);
  }
  return byId;
}

function clipReferencesFilename(
  clip: any, wanted: string, reelRefs: Map<unknown, unknown[]>,
): boolean {
  const refs: unknown[] = [
    ...(reelRefs.get(clip?.uploadReelId) ?? []),
    clip?.outputFilename,
    clip?.audioUrl,
    clip?.mediaUrl,
  ];
  return refs.some((u) => typeof u === 'string' && normalizeDeliveryFilename(u) === wanted);
}

/** Every agency clip whose linked reel(s) reference filename. */
export function findLinkedAgencyClips(ws: DeliveryWorkspace | null | undefined, filename: string): any[] {
  if (!ws || !filename || deliveryFilenameProblem(filename)) return [];
  const wanted = normalizeDeliveryFilename(filename);
  if (!wanted || !Array.isArray(ws.agencyClipDrafts)) return [];
  const reelRefs = reelRefsById(ws);
  return ws.agencyClipDrafts.filter((c: any) => clipReferencesFilename(c, wanted, reelRefs));
}

/** First linked agency clip, if any. NOTE: deliveryGate does not
 *  serve on this alone — duplicates block as ambiguous there. */
export function findLinkedAgencyClip(ws: DeliveryWorkspace | null | undefined, filename: string): any | null {
  return findLinkedAgencyClips(ws, filename)[0] ?? null;
}

/** Every persisted export manifest for this filename (PR59). */
export function findExportManifests(ws: DeliveryWorkspace | null | undefined, filename: string): ExportManifest[] {
  if (deliveryFilenameProblem(filename)) return [];
  const wanted = normalizeDeliveryFilename(filename);
  const out: ExportManifest[] = [];
  for (const run of Array.isArray(ws?.reelRuns) ? ws!.reelRuns! : []) {
    const m = run?.lastExport?.manifest;
    if (m && typeof m.outputFilename === 'string' && normalizeDeliveryFilename(m.outputFilename) === wanted) {
      out.push(m as ExportManifest);
    }
  }
  return out;
}

/** Persisted export manifest for this filename, if any (PR59). */
export function findExportManifest(ws: DeliveryWorkspace | null | undefined, filename: string): ExportManifest | null {
  return findExportManifests(ws, filename)[0] ?? null;
}

const blocked = (status: number, code: string, error: string): DeliveryVerdict =>
  ({ ok: false, agencyLinked: true, status, code, error, cacheControl: 'no-store' });

/** Batch77 bounds: workspace scans stay bounded; clocks stay sane. */
const MAX_WORKSPACE_ROWS = 5000;
const CLOCK_FUTURE_SKEW_MS = 5 * 60_000;
const CLOCK_PAST_HORIZON_MS = 366 * 86_400_000;

/** Duplicate non-empty string ids in a linkage array (batch77). */
function hasDuplicateIds(rows: unknown): boolean {
  if (!Array.isArray(rows)) return false;
  const seen = new Set<string>();
  for (const row of rows) {
    const id = (row as any)?.id;
    if (typeof id !== 'string' || !id) continue;
    if (seen.has(id)) return true;
    seen.add(id);
  }
  return false;
}

const VOICE_KINDS = new Set([
  'human_recorded', 'synthetic_tts', 'mixed', 'unknown', 'none',
]);

/** Unknown-blocked disclosure: the gate blocks this in both modes. */
function unknownBlockedVoice(): VoiceDisclosure {
  return {
    kind: 'unknown',
    usesAiVoice: true,
    blocked: true,
    blockedReason:
      'run voice disclosure could not be recomputed (withheld) — source unverified',
    disclosureBit: 'voiceover of unverified source (BLOCKED — do not ship)',
    label: 'Voice source unverified — BLOCKED, do not ship unlabelled',
  };
}

/**
 * Recompute a run's voice disclosure for the manifest gate.
 * Getter-safe: correctRunDisclosure already snapshots the run, and
 * any throw / corrupt shape here reads unknown-blocked — delivery
 * fails closed generically, never throws, never echoes run values.
 * The result is snapshotted to plain fields so the gate cannot hit
 * a getter on it later.
 */
function recomputeRunVoice(run: unknown): VoiceDisclosure {
  try {
    const v = correctRunDisclosure(
      run as Parameters<typeof correctRunDisclosure>[0],
    )?.voiceDisclosure;
    if (!v || typeof v !== 'object'
      || typeof v.kind !== 'string' || !VOICE_KINDS.has(v.kind)
      || typeof v.usesAiVoice !== 'boolean'
      || typeof v.blocked !== 'boolean') {
      return unknownBlockedVoice();
    }
    return {
      kind: v.kind,
      usesAiVoice: v.usesAiVoice,
      blocked: v.blocked,
      disclosureBit: 'voice disclosure recomputed from the run record',
      label: 'Voice disclosure recomputed from the run record',
    };
  } catch {
    return unknownBlockedVoice();
  }
}

export function deliveryGate(
  ws: DeliveryWorkspace | null | undefined,
  filename: string,
  now: Date = new Date(),
  opts: { fileSha256?: string } = {},
): DeliveryVerdict {
  // Batch77: getter/corrupt inputs fail closed generically —
  // never throw to the route, never echo the offending value.
  try {
    return deliveryGateInner(ws, filename, now, opts);
  } catch {
    return blocked(503, 'WORKSPACE_UNREADABLE',
      'Workspace could not be read, so delivery authorization cannot be verified. File not served.');
  }
}

function deliveryGateInner(
  ws: DeliveryWorkspace | null | undefined,
  filename: string,
  now: Date,
  opts: { fileSha256?: string },
): DeliveryVerdict {
  // Fail closed: no readable workspace = cannot prove the file is
  // unlinked personal media (Claude Fix 1C; previously fail-open).
  if (!ws || typeof ws !== 'object' || Array.isArray(ws)) {
    return blocked(503, 'WORKSPACE_UNREADABLE',
      'Workspace could not be read, so delivery authorization cannot be verified. File not served.');
  }
  const problem = deliveryFilenameProblem(filename);
  if (problem) {
    return blocked(400, 'INVALID_DELIVERY_FILENAME',
      `Delivery filename rejected (${problem}). File not served.`);
  }
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) {
    return blocked(503, 'DELIVERY_CLOCK_INVALID',
      'Delivery authorization clock is invalid, so expiry cannot be verified. File not served.');
  }
  // Batch77 clock bounds: a future clock could validate a
  // future-attested authorization; a far-past clock is forged.
  // Within the past horizon the agency gate is re-checked at real
  // now below, so expiry/revocation can never be revived.
  const realNowMs = Date.now();
  if (now.getTime() > realNowMs + CLOCK_FUTURE_SKEW_MS
    || now.getTime() < realNowMs - CLOCK_PAST_HORIZON_MS) {
    return blocked(503, 'DELIVERY_CLOCK_INVALID',
      'Delivery authorization clock is far from real time, so expiry cannot be verified. File not served.');
  }
  for (const field of ['agencyClipDrafts', 'uploadReels', 'agencyClients', 'materials', 'reelRuns'] as const) {
    if (ws[field] !== undefined && !Array.isArray(ws[field])) {
      return blocked(503, 'WORKSPACE_UNREADABLE',
        `Workspace ${field} is corrupt, so delivery authorization cannot be verified. File not served.`);
    }
    if (Array.isArray(ws[field]) && (ws[field] as unknown[]).length > MAX_WORKSPACE_ROWS) {
      return blocked(503, 'WORKSPACE_UNREADABLE',
        `Workspace ${field} is implausibly large, so delivery authorization cannot be verified. File not served.`);
    }
  }
  // Batch77: duplicate ids in linkage arrays are ambiguous —
  // serving on the first record masked a revoked/expired second.
  for (const field of ['agencyClipDrafts', 'uploadReels', 'agencyClients', 'reelRuns'] as const) {
    if (hasDuplicateIds(ws[field])) {
      return blocked(409, 'AMBIGUOUS_DELIVERY_LINK',
        `Duplicate ids in workspace ${field}; delivery is blocked until the duplicate records are resolved.`);
    }
  }
  // Ambiguous linkage blocks: serving on the first match let an
  // approved first clip mask a revoked second for the same filename.
  const linkedClips = findLinkedAgencyClips(ws, filename);
  if (linkedClips.length > 1) {
    return blocked(409, 'AMBIGUOUS_DELIVERY_LINK',
      `${linkedClips.length} agency clips link to this filename; delivery is blocked until the duplicate linkage is resolved.`);
  }
  const manifests = findExportManifests(ws, filename);
  const manifestKeys = new Set(manifests.map((m: any) => `${m.fingerprint ?? ''}:${m.outputSha256 ?? ''}`));
  if (manifests.length > 1 && manifestKeys.size > 1) {
    return blocked(409, 'AMBIGUOUS_DELIVERY_LINK',
      'Conflicting export manifests link to this filename; delivery is blocked until the duplicate linkage is resolved.');
  }
  // PR59 delivery recheck: a sealed manifest is authoritative at
  // delivery time too — identity drift, tampered manifest, or file
  // bytes that differ from the sealed SHA-256 block agency delivery.
  const manifest = manifests[0] ?? null;
  if (manifest) {
    const entries = buildAssetRegistry((ws.materials ?? []) as any).entries as any;
    // Batch 76: delivery is unlock — a recorded human approval
    // proof is required for an agency manifest (from the run's
    // creator approval, or the linked clip's client approval).
    // A manifest gate pass alone never unlocks delivery.
    const wantedName = normalizeDeliveryFilename(filename);
    const carryingRuns = (Array.isArray(ws.reelRuns) ? ws.reelRuns : []).filter(
      (r: any) => r?.lastExport?.manifest
        && typeof r.lastExport.manifest.outputFilename === 'string'
        && normalizeDeliveryFilename(r.lastExport.manifest.outputFilename) === wantedName,
    );
    const run = carryingRuns[0];
    const linkedForProof = findLinkedAgencyClips(ws, filename)[0] ?? null;
    const approvalProof: ExportApprovalProof | null =
      run?.approvalStatus === 'approved_ready_to_post'
        || run?.approvalStatus === 'posted_manually'
        ? {
          status: run.approvalStatus, approver: 'creator',
          approvedAt: run.approvedAt ?? '',
          fingerprint: run.approvedContentFingerprint ?? '',
        }
        : linkedForProof?.status === 'approved'
          ? {
            status: 'approved', approver: 'client',
            approvedAt: linkedForProof.decidedAt ?? '',
            fingerprint: linkedForProof.approvedContentFingerprint ?? '',
          }
          : null;
    // Voice evidence from OUTSIDE the manifest: recompute the
    // disclosure from the run record(s) carrying this manifest so
    // the gate can verify a sealed human_recorded/none claim and
    // catch a sealed-vs-actual mismatch (e.g. human seal, TTS run)
    // or an unknown/blocked voice. Identical duplicate manifests
    // (allowed above) must agree on voice — conflicting recomputes
    // read unknown-blocked rather than serving on the first run.
    // Orphan manifest (no carrying run found — e.g. the manifest
    // record changed between scans): pass NO recompute, so the
    // gate blocks an agency human/none claim as unverified instead
    // of trusting the seal alone.
    let currentVoiceDisclosure: VoiceDisclosure | undefined;
    if (carryingRuns.length > 0) {
      const recomputed = carryingRuns.map((r: any) => recomputeRunVoice(r));
      const first = recomputed[0];
      currentVoiceDisclosure = recomputed.every((v) =>
        v.kind === first.kind
        && v.usesAiVoice === first.usesAiVoice
        && v.blocked === first.blocked)
        ? first
        : unknownBlockedVoice();
    }
    const verdict = manifestUnlockGate(manifest, entries, {
      fileSha256: opts.fileSha256,
      allowNoAssets: Array.isArray(manifest.assets) && manifest.assets.length === 0,
      approvalProof,
      currentVoiceDisclosure,
    });
    if (!verdict.ok) {
      return { ok: false, agencyLinked: true, status: 409, error: verdict.blockedReasons.join(' '), code: 'MANIFEST_GATE_BLOCKED', cacheControl: 'no-store' };
    }
  }
  const linkedClip = linkedClips[0] ?? null;
  if (!linkedClip) {
    return { ok: true, agencyLinked: !!manifest, cacheControl: manifest ? 'no-store' : 'private, max-age=3600' };
  }
  const clients = (ws.agencyClients ?? []).filter((c: any) => c?.id === linkedClip.clientId);
  if (clients.length > 1) {
    return blocked(409, 'AMBIGUOUS_DELIVERY_LINK',
      'Duplicate agency client records link to this clip; delivery is blocked until the duplicates are resolved.');
  }
  const client = clients[0] ?? null;
  // Batch77 dual clock: authorization must pass at the supplied
  // clock AND at real now, so a past clock cannot revive an
  // expired authorization (and a future clock is rejected above).
  for (const at of [now, new Date(realNowMs)]) {
    const gate = agencyClipExportGate(linkedClip, client, at);
    if (!gate.ok) {
      return { ok: false, agencyLinked: true, status: 409, error: gate.error, code: 'EXPORT_GATE_BLOCKED', cacheControl: 'no-store' };
    }
    // Batch41 defence-in-depth: strict batch40 guard re-checks the
    // authorization (future attestation, placeholder identity, expiry
    // horizon) before any agency file is served.
    const strictGate = strictAgencyClipExportGate(linkedClip, client, at.getTime());
    if (strictGate.verdict === 'block') {
      return { ok: false, agencyLinked: true, status: 409, error: strictGate.reasons[0] ?? 'Export guard blocked.', code: 'EXPORT_GATE_BLOCKED', cacheControl: 'no-store' };
    }
  }
  // Approved agency files: re-check on every delivery, never cached,
  // so a later revocation takes effect immediately.
  return { ok: true, agencyLinked: true, cacheControl: 'no-store' };
}
