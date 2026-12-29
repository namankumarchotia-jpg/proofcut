/**
 * Batch 25 (piece B) — new buyer-value options (dry, local, zero quota).
 *
 * Problem hunt first (14 Dec 2026): read batch24aAudits, batch24bOptions,
 * batch24cGuards, batch24dOptions and scriptAuditGate, and probed the
 * suspected defects empirically (see docs/batch25-new-options.md). The
 * recurring defect class is fail-open validation: unparseable licence
 * dates pass (24D recycle), NaN inputs pass (24C preset audit),
 * garbage recordedAt passes (24B white-label), unmeasured collapses
 * into a score penalty or a pass (24D silent audit). Every function
 * here therefore validates strictly: invalid/unparseable/NaN input
 * BLOCKS or reads `unmeasured`, never passes; unknown licence expiry
 * is never read as perpetual; nothing is silently truncated.
 *
 * Ideas evaluated (full reasoning in the doc):
 *  BUILT:  1. hook promise ledger across a series
 *          2. licence expiry tracker (BGM + stock/font/brand assets)
 *          3. creator-material shot verification checklist
 *          4. export filename / metadata hygiene audit
 *  REJECTED as rebuilds: caption reading-speed per language (existing
 *  per-content-type CPS in captionGrammar + grapheme CPS in 24C; new
 *  per-language numbers would be invented norms), stale-trend detector
 *  (trendSoundMatch already guards observedAt + 30d freshness).
 *
 * Honesty: no score here is a measured outcome; thresholds are
 * disclosed planning defaults. Licence status is surfaced, never
 * cleared. Nothing publishes/exports; every output ends at the human
 * approval gate.
 */

export const BATCH25_VERSION = 'batch25-2026-12-14';
export const APPROVAL_GATE_NOTE =
  'Human approval required before publish/export. Nothing here auto-posts.';

const norm = (s?: string | null) => (s ?? '').trim().replace(/\s+/g, ' ');
const PLACEHOLDER =
  /\[[^\]]*\]|\{[^}]*\}|_{2,}|\b(x{2,}|tbd|todo|placeholder)\b/i;
const DAY = 86_400_000;

/**
 * Strict ISO date/datetime parse. A bare YYYY-MM-DD must be a real
 * calendar date (2026-02-31 is rejected, not rolled over); anything
 * else must parse as a full datetime. Returns epoch ms or null.
 * (24D's recycle planner used bare Date.parse and let unparseable
 * licence dates pass; this is the fix, applied to new code only.)
 */
export function parseIsoStrict(raw?: string | null): number | null {
  const s = norm(raw);
  if (!s) return null;
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (dateOnly) {
    const [, y, m, d] = dateOnly.map(Number) as unknown as [string, number, number, number];
    const ms = Date.UTC(y, m - 1, d);
    const back = new Date(ms);
    if (back.getUTCFullYear() !== y || back.getUTCMonth() !== m - 1 || back.getUTCDate() !== d)
      return null;
    return ms;
  }
  if (!/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(s)) return null;
  const ms = Date.parse(s);
  return Number.isFinite(ms) ? ms : null;
}

/* ------------------------------------------------------------------ */
/* 1. Hook promise ledger across a series                              */
/* ------------------------------------------------------------------ */

/**
 * 24B chains episode N to N+1's payoff and scriptCraft audits one
 * reel's payoff; nothing tracks a promise made in episode 2 for
 * episode 5, whether it was ever paid, or whether the figure in the
 * promise survived into the payoff. This ledger does — but a promise
 * is only ever marked paid by a human-supplied paidInEpisode +
 * evidence text, never inferred from text similarity.
 */
export interface SeriesPromise {
  id: string;
  /** Episode whose hook/end-card made the promise. */
  madeInEpisode: number;
  /** Buyer-supplied promise text, verbatim. */
  text: string;
  /** Episode by which the buyer promised to pay it. */
  dueEpisode: number;
  /** Human-marked episode where it was paid, if it was. */
  paidInEpisode?: number;
  /** Human-supplied evidence (payoff line / what was shown). */
  paidEvidence?: string;
}

export type PromiseStatus =
  | 'paid' | 'paid-late' | 'open' | 'overdue'
  | 'paid-unverified' | 'invalid';

export interface PromiseLedgerEntry {
  id: string;
  status: PromiseStatus;
  detail: string;
  /** Figures in the promise absent from the paid evidence. */
  missingFigures: string[];
}

// Structural references ("episode 3", "part 2") are not promised figures.
const figuresOf = (s: string): string[] =>
  [...new Set((s.replace(/\b(episode|ep|part|no\.?)\s*\d+/gi, ' ')
    .match(/\d[\d,]*(?:\.\d+)?%?/g) ?? []).map((f) => f.replace(/,/g, '')))];

export function auditSeriesPromiseLedger(input: {
  promises: SeriesPromise[];
  /** Highest episode number already published (buyer-supplied). */
  publishedThroughEpisode: number;
  /** Buyer declares the series finished: open promises become overdue. */
  seriesComplete?: boolean;
}): {
  entries: PromiseLedgerEntry[];
  counts: Record<PromiseStatus, number>;
  approvalReady: boolean;
  blockedReasons: string[];
  label: string;
  approvalGate: string;
} {
  const blockedReasons: string[] = [];
  const published = input.publishedThroughEpisode;
  if (!Number.isInteger(published) || published < 0)
    blockedReasons.push(`publishedThroughEpisode ${published} is not a non-negative whole number — ledger state unverified.`);
  const seen = new Set<string>();

  const entries = (input.promises ?? []).map((p): PromiseLedgerEntry => {
    const invalid = (detail: string): PromiseLedgerEntry =>
      ({ id: p.id, status: 'invalid', detail, missingFigures: [] });
    if (!norm(p.id)) return invalid('Promise has no id.');
    if (seen.has(p.id)) return invalid(`Duplicate promise id "${p.id}" — ledger entries must be unique.`);
    seen.add(p.id);
    if (!norm(p.text) || PLACEHOLDER.test(p.text))
      return invalid('Promise text is empty or a placeholder — record the promise in the buyer\u2019s own words.');
    for (const [label, n] of [['madeInEpisode', p.madeInEpisode], ['dueEpisode', p.dueEpisode]] as const)
      if (!Number.isInteger(n) || n < 1) return invalid(`${label} ${n} is not a positive whole number.`);
    if (p.dueEpisode < p.madeInEpisode)
      return invalid(`Due in episode ${p.dueEpisode} but made in episode ${p.madeInEpisode} — a promise cannot be due before it is made.`);
    if (p.paidInEpisode !== undefined) {
      if (!Number.isInteger(p.paidInEpisode) || p.paidInEpisode < p.madeInEpisode)
        return invalid(`paidInEpisode ${p.paidInEpisode} precedes the promise (episode ${p.madeInEpisode}) or is not a whole number.`);
      if (!norm(p.paidEvidence))
        return { id: p.id, status: 'paid-unverified', missingFigures: figuresOf(p.text),
          detail: `Marked paid in episode ${p.paidInEpisode} with no evidence text — a human must record what was actually shown/said; not credited as paid.` };
      const missingFigures = figuresOf(p.text).filter(
        (f) => !figuresOf(p.paidEvidence ?? '').includes(f));
      const late = p.paidInEpisode > p.dueEpisode;
      return { id: p.id, status: late ? 'paid-late' : 'paid', missingFigures,
        detail: (late
          ? `Paid in episode ${p.paidInEpisode}, ${p.paidInEpisode - p.dueEpisode} episode(s) after the promised episode ${p.dueEpisode}.`
          : `Paid in episode ${p.paidInEpisode} (due ${p.dueEpisode}) with recorded evidence.`) +
          (missingFigures.length
            ? ` Figure(s) ${missingFigures.join(', ')} from the promise do not appear in the payoff evidence — check the payoff paid the same number that was promised.`
            : '') };
    }
    const overdue = input.seriesComplete === true || p.dueEpisode <= published;
    return overdue
      ? { id: p.id, status: 'overdue', missingFigures: [],
          detail: input.seriesComplete
            ? `Series declared complete but this promise (made ep ${p.madeInEpisode}, due ep ${p.dueEpisode}) was never marked paid — pay it, or close it honestly on camera/in the pinned comment.`
            : `Due in episode ${p.dueEpisode}, already published through episode ${published}, still unpaid — the audience was promised this; schedule the payoff or address the miss.` }
      : { id: p.id, status: 'open', missingFigures: [],
          detail: `Open: made in episode ${p.madeInEpisode}, due in episode ${p.dueEpisode} (published through ${published}).` };
  });

  const counts: Record<PromiseStatus, number> = {
    paid: 0, 'paid-late': 0, open: 0, overdue: 0, 'paid-unverified': 0, invalid: 0,
  };
  for (const e of entries) counts[e.status] += 1;
  for (const e of entries)
    if (e.status === 'overdue' || e.status === 'invalid' || e.status === 'paid-unverified')
      blockedReasons.push(`${e.id}: ${e.detail}`);
  if (entries.length === 0)
    blockedReasons.push('No promises supplied — an empty ledger proves nothing about what the hooks promised.');

  return {
    entries, counts,
    approvalReady: blockedReasons.length === 0,
    blockedReasons,
    label: 'Ledger over buyer-supplied promise/evidence records only. A promise is credited paid solely from a human-marked paidInEpisode plus evidence text — never inferred. Figure comparison is exact digit-token matching (disclosed limit: reformats like 40k vs 40000 will flag for human confirmation).',
    approvalGate: APPROVAL_GATE_NOTE,
  };
}

/* ------------------------------------------------------------------ */
/* 2. Licence expiry tracker (BGM + stock/font/brand assets)           */
/* ------------------------------------------------------------------ */

/**
 * licenceRules reads licence strings; 24B checks one permission's
 * expiry; 24D checks one reel's expiry (and lets unparseable dates
 * pass). Nothing sweeps a buyer's whole asset catalogue against a
 * planned publish date. Unknown expiry is NOT perpetual: only an
 * explicitly declared perpetual licence reads as no-expiry, and even
 * then this tracker surfaces the record — it never clears rights.
 */
export interface LicensedAsset {
  id: string;
  title: string;
  kind: 'bgm' | 'stock' | 'font' | 'brand' | 'other';
  licenceStatus: 'cleared' | 'unknown' | 'expired' | 'not-cleared';
  /** Expiry date/datetime as recorded by the buyer, if any. */
  expiresAtISO?: string | null;
  /** Buyer records say the licence has no expiry. Default false. */
  perpetualDeclared?: boolean;
  commercialAllowed?: boolean;
  territoryNote?: string;
}

export type LicenceExpiryStatus =
  | 'ok' | 'expiring-soon' | 'blocked';

export interface LicenceExpiryEntry {
  id: string;
  title: string;
  kind: LicensedAsset['kind'];
  status: LicenceExpiryStatus;
  /** Whole days from asOf to expiry; null when no valid expiry date. */
  daysToExpiry: number | null;
  problems: string[];
  action: string;
}

export function trackLicenceExpiry(input: {
  assets: LicensedAsset[];
  asOfISO: string;
  /** Planned publish date; defaults to asOf. */
  publishAtISO?: string;
  /** Warn when expiry falls within this many days after publish. */
  horizonDays?: number;
}): {
  entries: LicenceExpiryEntry[];
  blockedIds: string[];
  expiringSoonIds: string[];
  approvalReady: boolean;
  label: string;
  approvalGate: string;
} {
  const asOf = parseIsoStrict(input.asOfISO);
  const publish = input.publishAtISO === undefined ? asOf : parseIsoStrict(input.publishAtISO);
  const horizon = input.horizonDays ?? 30;
  const horizonValid = Number.isFinite(horizon) && horizon >= 0;

  const entries = (input.assets ?? []).map((a): LicenceExpiryEntry => {
    const problems: string[] = [];
    let daysToExpiry: number | null = null;
    let expiringSoon = false;

    if (asOf === null) problems.push(`asOfISO "${input.asOfISO}" is not a valid ISO date — expiry state unverified, blocked rather than assumed.`);
    if (publish === null) problems.push(`publishAtISO "${input.publishAtISO}" is not a valid ISO date — cannot confirm the licence covers publish day.`);
    if (!horizonValid) problems.push(`horizonDays ${horizon} is invalid — warning window unverified.`);
    if (a.licenceStatus !== 'cleared')
      problems.push(`Licence status is "${a.licenceStatus}" — this tracker does not clear rights; re-verify with the licensor.`);
    if (a.commercialAllowed === false)
      problems.push('Record says commercial use is not allowed — blocked for buyer/agency publishing.');
    if (a.commercialAllowed === undefined)
      problems.push('Commercial-use permission not recorded — unknown is not allowed; record it from the licence terms.');

    const hasExpiry = norm(a.expiresAtISO) !== '';
    if (a.perpetualDeclared && hasExpiry)
      problems.push('Record claims both perpetual and an expiry date — contradictory; the expiry date governs until the record is fixed.');
    if (!hasExpiry && !a.perpetualDeclared)
      problems.push('No expiry date recorded and perpetual not declared — unknown expiry is never read as perpetual; record the term from the licence.');
    if (hasExpiry) {
      const expiry = parseIsoStrict(a.expiresAtISO);
      if (expiry === null) {
        problems.push(`Expiry "${a.expiresAtISO}" is unparseable/not a real calendar date — blocked, never assumed valid (the 24D recycle defect).`);
      } else if (asOf !== null && publish !== null) {
        daysToExpiry = Math.floor((expiry - asOf) / DAY);
        if (expiry <= publish)
          problems.push(`Licence expires ${a.expiresAtISO}, on/before the planned publish date — renew or replace the asset before publishing.`);
        else if (horizonValid && expiry - publish <= horizon * DAY)
          expiringSoon = true;
      }
    }

    const status: LicenceExpiryStatus = problems.length ? 'blocked'
      : expiringSoon ? 'expiring-soon' : 'ok';
    return {
      id: a.id, title: a.title, kind: a.kind, status, daysToExpiry, problems,
      action: status === 'blocked'
        ? 'Resolve the licence record / renew / replace this asset; do not publish with it until a human re-verifies rights.'
        : status === 'expiring-soon'
          ? `Licence expires ${a.expiresAtISO}, within ${horizon}d after publish — renew now or plan a replacement so the posted reel does not outlive its rights.`
          : a.perpetualDeclared && !hasExpiry
            ? 'Recorded as perpetual; keep the licence record with the export. This tracker surfaces records, it does not clear rights.'
            : `Licence recorded through ${a.expiresAtISO}; keep the record with the export.`,
    };
  });

  entries.sort((x, y) =>
    (x.daysToExpiry ?? Number.POSITIVE_INFINITY) - (y.daysToExpiry ?? Number.POSITIVE_INFINITY));
  const blockedIds = entries.filter((e) => e.status === 'blocked').map((e) => e.id);
  return {
    entries,
    blockedIds,
    expiringSoonIds: entries.filter((e) => e.status === 'expiring-soon').map((e) => e.id),
    approvalReady: entries.length > 0 && blockedIds.length === 0,
    label: `Expiry sweep over buyer-recorded licence terms as of ${input.asOfISO} for publish ${input.publishAtISO ?? input.asOfISO} (horizon ${horizon}d, planning default). Dates must be strict ISO; unknown expiry blocks. Surfacing records only — never a rights clearance.`,
    approvalGate: APPROVAL_GATE_NOTE,
  };
}

/* ------------------------------------------------------------------ */
/* 3. Creator-material shot verification checklist                     */
/* ------------------------------------------------------------------ */

/**
 * creatorShotList asks for the takes; nothing verifies a received
 * take against the ask. This checks caller-supplied metadata only
 * (no decode, no vision): orientation/resolution, duration vs the
 * seconds the scene needs, audio presence/level for on-camera takes,
 * transcript-vs-expected-line overlap, recorded consent, and a human
 * privacy review flag. Missing metadata is `unmeasured`, never a
 * pass (the 24A discipline); consent missing blocks edit-readiness.
 */
export type TakeVerdict = 'pass' | 'warn' | 'fail' | 'unmeasured';

export interface CreatorTakeInput {
  takeId: string;
  kind: 'on_camera' | 'screen_proof' | 'b_roll';
  /** Script line this take was asked to deliver, if any. */
  expectedLine?: string;
  /** Buyer/tool-supplied transcript of the take, if any. */
  transcript?: string;
  durationSec?: number;
  /** Seconds the scene needs from this take. */
  neededSec?: number;
  widthPx?: number;
  heightPx?: number;
  hasAudio?: boolean;
  /** Peak level dBFS if measured upstream. */
  audioPeakDbfs?: number;
  /** Recorded consent/release to use this take. */
  consentRecorded?: boolean;
  /** Human has reviewed the take for private data on screen/in frame. */
  privacyReviewed?: boolean;
}

export const TAKE_THRESHOLDS = {
  /** Below this short-side resolution a full-frame reel looks soft. */
  minShortSidePx: 720,
  /** Take longer than needed x this = trim burden warning. */
  maxDurationMultiple: 3,
  /** Transcript content-word overlap below this warns (paraphrase is legit). */
  minLineOverlap: 0.5,
  quietPeakDbfs: -40,
  clippingPeakDbfs: -1,
} as const;

const contentWordSet = (s?: string) => new Set(
  norm(s).toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/)
    .filter((w) => w.length > 2));

export function verifyCreatorTake(take: CreatorTakeInput): {
  takeId: string;
  verdict: TakeVerdict;
  subchecks: { name: string; status: TakeVerdict | 'not_applicable'; detail: string }[];
  issues: string[];
  /** No fail and consent recorded; unmeasured items still listed. */
  readyForEdit: boolean;
  label: string;
  approvalGate: string;
} {
  const T = TAKE_THRESHOLDS;
  const sub: { name: string; status: TakeVerdict | 'not_applicable'; detail: string }[] = [];
  const finite = (v?: number) => typeof v === 'number' && Number.isFinite(v);

  // Consent: the one hard gate.
  sub.push(take.consentRecorded === true
    ? { name: 'consent', status: 'pass', detail: 'Consent/release recorded for this take.' }
    : { name: 'consent', status: 'fail', detail: 'No recorded consent/release — do not edit or publish this take until it is recorded.' });
  sub.push(take.privacyReviewed === true
    ? { name: 'privacy', status: 'pass', detail: 'Human privacy review recorded (no private data in frame/on screen).' }
    : { name: 'privacy', status: 'unmeasured', detail: 'Privacy review not recorded — a human must check the frame/screen for private data; not assumed clean.' });

  // Geometry.
  if (!finite(take.widthPx) || !finite(take.heightPx) || (take.widthPx ?? 0) <= 0 || (take.heightPx ?? 0) <= 0) {
    sub.push({ name: 'geometry', status: 'unmeasured', detail: 'Resolution not supplied/invalid — orientation and sharpness unmeasured.' });
  } else {
    const w = take.widthPx as number; const h = take.heightPx as number;
    if (w > h) sub.push({ name: 'geometry', status: 'fail', detail: `Landscape ${w}x${h} for a 9:16 reel — re-shoot portrait or plan a disclosed crop/reframe; faces/figures at the edges will be cut.` });
    else if (Math.min(w, h) < T.minShortSidePx) sub.push({ name: 'geometry', status: 'warn', detail: `${w}x${h} is below ${T.minShortSidePx}px short side — full-frame use will look soft; use as inset/b-roll or re-shoot.` });
    else sub.push({ name: 'geometry', status: 'pass', detail: `Portrait ${w}x${h}, at/above ${T.minShortSidePx}px short side.` });
  }

  // Duration vs need.
  if (!finite(take.durationSec) || (take.durationSec ?? 0) <= 0) {
    sub.push({ name: 'duration', status: 'unmeasured', detail: 'Take duration not supplied/invalid — coverage of the scene unmeasured.' });
  } else if (!finite(take.neededSec) || (take.neededSec ?? 0) <= 0) {
    sub.push({ name: 'duration', status: 'unmeasured', detail: `Take is ${take.durationSec}s but the scene's needed seconds were not supplied — sufficiency unmeasured.` });
  } else if ((take.durationSec as number) < (take.neededSec as number)) {
    sub.push({ name: 'duration', status: 'fail', detail: `Take ${take.durationSec}s is shorter than the ${take.neededSec}s the scene needs — re-shoot longer or shorten the line.` });
  } else if ((take.durationSec as number) > (take.neededSec as number) * T.maxDurationMultiple) {
    sub.push({ name: 'duration', status: 'warn', detail: `Take ${take.durationSec}s is over ${T.maxDurationMultiple}x the ${take.neededSec}s needed — usable, but expect trim/selection work; mark the best segment.` });
  } else {
    sub.push({ name: 'duration', status: 'pass', detail: `Take ${take.durationSec}s covers the ${take.neededSec}s needed.` });
  }

  // Audio (only on-camera takes must carry voice).
  if (take.kind !== 'on_camera') {
    sub.push({ name: 'audio', status: 'not_applicable', detail: `${take.kind} take: voice audio not required from this take.` });
  } else if (take.hasAudio === false) {
    sub.push({ name: 'audio', status: 'fail', detail: 'On-camera take has no audio track — the spoken line cannot come from this take.' });
  } else if (take.hasAudio !== true) {
    sub.push({ name: 'audio', status: 'unmeasured', detail: 'Audio presence not supplied — unmeasured, not assumed.' });
  } else if (!finite(take.audioPeakDbfs)) {
    sub.push({ name: 'audio', status: 'unmeasured', detail: 'Audio present but peak level not measured — audibility/clipping unmeasured.' });
  } else if ((take.audioPeakDbfs as number) >= T.clippingPeakDbfs) {
    sub.push({ name: 'audio', status: 'warn', detail: `Peak ${take.audioPeakDbfs} dBFS is at/near full scale — check for clipping.` });
  } else if ((take.audioPeakDbfs as number) < T.quietPeakDbfs) {
    sub.push({ name: 'audio', status: 'warn', detail: `Peak ${take.audioPeakDbfs} dBFS is very quiet — voice may sit under the BGM; re-record closer or plan gain + noise check.` });
  } else {
    sub.push({ name: 'audio', status: 'pass', detail: `Audio present, peak ${take.audioPeakDbfs} dBFS.` });
  }

  // Transcript vs expected line (overlap warns, never fails: a
  // paraphrase in the creator's own words is often better).
  if (!norm(take.expectedLine)) {
    sub.push({ name: 'line', status: 'not_applicable', detail: 'No expected line for this take.' });
  } else if (!norm(take.transcript)) {
    sub.push({ name: 'line', status: 'unmeasured', detail: 'No transcript supplied — whether the take says the asked line is unmeasured (no ASR run here).' });
  } else {
    const expected = contentWordSet(take.expectedLine);
    const said = contentWordSet(take.transcript);
    const overlap = expected.size === 0 ? 1
      : [...expected].filter((w) => said.has(w)).length / expected.size;
    sub.push(overlap >= T.minLineOverlap
      ? { name: 'line', status: 'pass', detail: `Transcript covers ${Math.round(overlap * 100)}% of the expected line's content words.` }
      : { name: 'line', status: 'warn', detail: `Transcript covers only ${Math.round(overlap * 100)}% of the expected line's content words — confirm this is the right take / an intentional paraphrase, and that any figure in the line was said exactly.` });
  }

  const verdict: TakeVerdict = sub.some((s) => s.status === 'fail') ? 'fail'
    : sub.some((s) => s.status === 'unmeasured') ? 'unmeasured'
      : sub.some((s) => s.status === 'warn') ? 'warn' : 'pass';
  return {
    takeId: take.takeId,
    verdict,
    subchecks: sub,
    issues: sub.filter((s) => s.status !== 'pass' && s.status !== 'not_applicable').map((s) => s.detail),
    readyForEdit: !sub.some((s) => s.status === 'fail'),
    label: 'Metadata checklist over caller-supplied values only — no decode, no ASR, no vision. Thresholds are disclosed planning defaults. A pass means the paperwork/metadata line up, not that the take is good.',
    approvalGate: APPROVAL_GATE_NOTE,
  };
}

/* ------------------------------------------------------------------ */
/* 4. Export filename / metadata hygiene audit                         */
/* ------------------------------------------------------------------ */

/**
 * 24B plans a white-label filename; nothing audits the filenames and
 * embedded metadata a buyer/agency actually ships. This flags path
 * traversal, reserved names, bidi/zero-width spoofing characters,
 * double extensions, placeholder/white-label marks, personal data
 * (email/phone/local paths) in names or metadata values, and
 * sensitive metadata keys to strip — as a PLAN. It never claims
 * anything was stripped; the exporter must strip and a human verify.
 */
const SENSITIVE_META_KEY =
  /(gps|geo|location|latitude|longitude|serial|device|owner|author|creator|email|phone|contact|hostname|username|account|software|encoder|comment|description|title)/i;
const EMAIL_RE = /\b[\w.+-]+@[\w-]+\.[\w.]+\b/;
const PHONE_RE = /(?:\+\d{1,3}[\s-]?)?(?:\d[\s-]?){9}\d/;
const LOCAL_PATH_RE = /([a-z]:\\users\\|\/home\/|\/users\/|\\\\)/i;
const SPOOF_CHARS = /[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/;
const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i;

function sanitizeFilename(raw: string): string {
  const base = norm(raw).split(/[\\/]/).pop() ?? '';
  const dot = base.lastIndexOf('.');
  const stem = dot > 0 ? base.slice(0, dot) : base;
  const ext = dot > 0 ? base.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, '') : '';
  const slug = stem.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80).replace(/-+$/g, '');
  return (slug || 'reel') + (ext ? `.${ext}` : '');
}

export function auditExportHygiene(input: {
  files: { fileName: string; metadata?: Record<string, string> }[];
  /** White-label delivery: ProofCut marks in names/metadata block. */
  whiteLabel?: boolean;
}): {
  files: {
    fileName: string;
    status: 'ok' | 'warn' | 'blocked';
    problems: string[];
    suggestedFileName: string;
    metadataKeysToStrip: string[];
  }[];
  collisions: string[];
  approvalReady: boolean;
  label: string;
  approvalGate: string;
} {
  const files = (input.files ?? []).map((f) => {
    const problems: string[] = [];
    let blocked = false;
    const name = f.fileName ?? '';
    const block = (msg: string) => { problems.push(msg); blocked = true; };
    const warn = (msg: string) => problems.push(msg);

    if (!norm(name)) block('Empty filename.');
    if (/[\\/]/.test(name) || name.includes('..'))
      block('Filename contains a path separator/traversal — ship a bare filename, never a local path.');
    if (SPOOF_CHARS.test(name))
      block('Filename contains bidi/zero-width control characters — spoofing risk; rename plainly.');
    if (RESERVED.test(norm(name)))
      block('Filename uses a reserved Windows device name — it will fail or misbehave on client machines.');
    if (/[. ]$/.test(name)) warn('Filename ends with a dot/space — Windows strips it and links break; rename.');
    if (/^\./.test(norm(name))) warn('Hidden-file style leading dot — many uploaders reject or hide it.');
    const exts = norm(name).toLowerCase().match(/\.[a-z0-9]{2,5}(?=\.)/g);
    if (exts) block(`Double extension (${exts.join(' ')}) — reads as a disguised file type; keep one honest extension.`);
    if (name.length > 120) warn(`Filename is ${name.length} chars — long names break some client/upload systems; shorten.`);
    if (/\s/.test(name)) warn('Spaces in filename — URLs and some pipelines mangle them; hyphens are safer.');
    if (/[^\x20-\x7e]/.test(name)) warn('Non-ASCII characters in filename — fine locally, risky across client systems; the suggestion is ASCII.');
    if (PLACEHOLDER.test(name)) block('Filename still carries a placeholder — name the actual reel/client.');
    if (EMAIL_RE.test(name) || PHONE_RE.test(name))
      block('Filename contains what looks like an email/phone number — personal data must not ship in a filename.');
    if (input.whiteLabel && /proof\s?cut/i.test(name))
      block('White-label filename contains a ProofCut mark — remove it (24B rule).');

    const metadataKeysToStrip: string[] = [];
    for (const [key, value] of Object.entries(f.metadata ?? {})) {
      const v = String(value ?? '');
      if (SENSITIVE_META_KEY.test(key)) metadataKeysToStrip.push(key);
      if (EMAIL_RE.test(v) || PHONE_RE.test(v) || LOCAL_PATH_RE.test(v)) {
        if (!metadataKeysToStrip.includes(key)) metadataKeysToStrip.push(key);
        block(`Metadata "${key}" contains personal data or a local path — strip it before delivery.`);
      }
      if (SPOOF_CHARS.test(v)) {
        if (!metadataKeysToStrip.includes(key)) metadataKeysToStrip.push(key);
        block(`Metadata "${key}" contains bidi/zero-width controls — strip it.`);
      }
      if (input.whiteLabel && /proof\s?cut/i.test(v)) {
        if (!metadataKeysToStrip.includes(key)) metadataKeysToStrip.push(key);
        block(`White-label metadata "${key}" contains a ProofCut mark — strip/replace it.`);
      }
    }
    if (metadataKeysToStrip.length && !blocked)
      warn(`Metadata keys to strip before delivery: ${metadataKeysToStrip.join(', ')} (plan only — verify after export).`);

    return {
      fileName: name,
      status: blocked ? 'blocked' as const : problems.length ? 'warn' as const : 'ok' as const,
      problems,
      suggestedFileName: sanitizeFilename(name),
      metadataKeysToStrip,
    };
  });

  const bySuggestion = new Map<string, string[]>();
  for (const f of files) {
    const key = f.suggestedFileName.toLowerCase();
    bySuggestion.set(key, [...(bySuggestion.get(key) ?? []), f.fileName]);
  }
  const collisions = [...bySuggestion.entries()]
    .filter(([, names]) => names.length > 1)
    .map(([suggested, names]) =>
      `${names.join(' + ')} all sanitise to "${suggested}" — rename so deliveries do not overwrite each other.`);

  return {
    files,
    collisions,
    approvalReady: files.length > 0 && collisions.length === 0 &&
      files.every((f) => f.status !== 'blocked'),
    label: 'Hygiene audit + strip PLAN over supplied filenames/metadata values. Nothing is renamed or stripped here; the exporter applies the plan and a human verifies the shipped file. Personal-data patterns are heuristics — a clean read is not a privacy guarantee.',
    approvalGate: APPROVAL_GATE_NOTE,
  };
}
