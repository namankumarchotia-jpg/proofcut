/**
 * Batch 24B — three options specced (not built) in
 * docs/batch23-new-options.md, built dry and local:
 *   1. series playlist chaining (end-card + pinned comment naming the
 *      next episode's payoff, playlist order manifest),
 *   2. agency white-label export plan (client logo/end-card slot, no
 *      ProofCut marks, per-client filename/ledger),
 *   3. buyer-detail elicitation v2 (example-answer scaffolding per
 *      niche, completeness meter, "your real number or none" guard).
 *
 * Honesty rules (same as postingPackage.ts / stakeIntake.ts /
 * agencyClients.ts):
 * - Nothing posts, exports, or publishes here. Every output is a plan
 *   for the human approval gate: `autoPublishEnabled: false`.
 * - A next-episode payoff, a client brand asset, and every buyer
 *   figure must be supplied by the buyer/client. Missing or
 *   placeholder input is disclosed and BLOCKED from approval — never
 *   invented, never filled from an example.
 * - White-label branding never strips source-clip licence records:
 *   the licence ledger passes through unchanged (same reference).
 * - Elicitation examples are labelled examples, carry
 *   `insertIntoDetail: false`, and an example figure/phrase copied
 *   verbatim into an answer is flagged and withheld.
 * - No provider/network/quota. Pure, deterministic functions.
 */
import { buildStakeIntakePlan } from './stakeIntake';
import type { LicenceLedgerEntry } from './timelineExport';
import type { NicheId } from './nicheGenerality';

export const BATCH24B_VERSION = 'batch24b-2026-12-14';

const clean = (raw: unknown, max = 300): string =>
  String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

const PLACEHOLDER_TEXT =
  /\[[^\]]*\]|\{[^}]*\}|<[a-z][a-z ]*>|_{2,}|\b(x{2,}|n\/a|tbd|todo|placeholder)\b/i;

function slugify(raw: string, fallback: string): string {
  const slug = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
  return slug || fallback;
}

/* ------------------------------------------------------------------ */
/* 1. Series playlist chaining                                         */
/* ------------------------------------------------------------------ */

export interface SeriesEpisodeInput {
  episodeNumber: number;
  /** Buyer-supplied episode title, if any. Never invented here. */
  title?: string;
  /**
   * Buyer-supplied payoff of THIS episode. Episode N's end-card
   * names it when planning episode N-1 -> N chaining.
   */
  payoffText?: string;
  /**
   * Buyer-supplied payoff of the NEXT episode, when the next
   * episode is not yet in the list. Takes precedence over the next
   * episode's own payoffText.
   */
  nextPayoffText?: string;
  /** Buyer declares this the final episode: no next payoff needed. */
  isFinal?: boolean;
}

export interface SeriesChainEntry {
  episodeNumber: number;
  /** 1-based position in playlist order. */
  playlistPosition: number;
  title: string | null;
  /** End-card text for this episode, naming episode N+1's payoff. */
  endCardText: string;
  /** Pinned-comment text for this episode, naming N+1's payoff. */
  pinnedCommentText: string;
  /** The buyer-supplied next payoff used, or null when missing/final. */
  nextPayoffUsed: string | null;
  isFinal: boolean;
  /** True when a disclosed placeholder stands in for a missing payoff. */
  placeholder: boolean;
  blockedFromApproval: boolean;
  blockReasons: string[];
}

export interface SeriesPlaylistPlan {
  version: string;
  status: 'pending_creator_approval';
  autoPublishEnabled: false;
  /** Playlist order manifest, sorted by episode number. */
  manifest: SeriesChainEntry[];
  /** True only when every entry can go to the human approver. */
  approvalReady: boolean;
  blockedReasons: string[];
  /** Manual steps — chaining is posting-side, never automated here. */
  manualSteps: string[];
  disclosure: string;
}

/** Disclosed stand-in shown only so the gap is visible; never approvable. */
export const MISSING_PAYOFF_PLACEHOLDER =
  '[MISSING: add episode {next} payoff in your own words]';

/**
 * Plan series chaining. The next payoff is buyer-supplied only:
 * episode N's own `nextPayoffText`, else episode N+1's `payoffText`.
 * Missing/placeholder payoff -> disclosed placeholder text and the
 * entry (and plan) is blocked from approval. Duplicate or gapped
 * episode numbers block the plan (playlist order would be a guess).
 */
export function planSeriesPlaylistChain(input: {
  seriesTitle?: string;
  episodes: SeriesEpisodeInput[];
  /** Buyer declares the listed last episode ends the series. */
  seriesComplete?: boolean;
}): SeriesPlaylistPlan {
  const blockedReasons: string[] = [];
  const episodes = [...input.episodes].sort(
    (a, b) => a.episodeNumber - b.episodeNumber,
  );

  if (episodes.length === 0) {
    blockedReasons.push('No episodes supplied — nothing to chain.');
  }
  const seen = new Set<number>();
  for (const ep of episodes) {
    if (!Number.isInteger(ep.episodeNumber) || ep.episodeNumber < 1) {
      blockedReasons.push(
        `Episode number ${ep.episodeNumber} is not a positive whole number.`,
      );
    }
    if (seen.has(ep.episodeNumber)) {
      blockedReasons.push(
        `Episode ${ep.episodeNumber} appears twice — playlist order is ambiguous.`,
      );
    }
    seen.add(ep.episodeNumber);
  }
  for (let i = 1; i < episodes.length; i++) {
    if (episodes[i].episodeNumber !== episodes[i - 1].episodeNumber + 1) {
      blockedReasons.push(
        `Episode numbers gap between ${episodes[i - 1].episodeNumber} and ${episodes[i].episodeNumber} — supply the missing episode or renumber; order is not guessed.`,
      );
    }
  }

  const manifest: SeriesChainEntry[] = episodes.map((ep, i) => {
    const next = episodes[i + 1];
    // isFinal with a later episode present is a contradiction: block it
    // and chain onward — never emit a "final episode" end-card mid-series.
    const finalContradiction = ep.isFinal === true && Boolean(next);
    const isFinal =
      (ep.isFinal === true && !next) || (!next && input.seriesComplete === true);
    const rawPayoff = clean(ep.nextPayoffText) || clean(next?.payoffText);
    const payoffUsable =
      rawPayoff.length > 0 && !PLACEHOLDER_TEXT.test(rawPayoff);
    const reasons: string[] = [];
    if (finalContradiction) {
      reasons.push(
        `Episode ${ep.episodeNumber} is marked final but episode ${next!.episodeNumber} exists — contradiction blocked from approval; remove isFinal or remove the later episodes. No final-episode end-card is emitted mid-series.`,
      );
    }
    let endCardText: string;
    let pinnedCommentText: string;
    let placeholder = false;

    if (isFinal) {
      endCardText = `Episode ${ep.episodeNumber} — final episode. Full series in the playlist.`;
      pinnedCommentText =
        'That closes the series — the full playlist is in order on the profile. Which episode should get a follow-up?';
    } else if (payoffUsable) {
      const payoff = rawPayoff.replace(/[.!?]+$/, '');
      endCardText = `Next, episode ${ep.episodeNumber + 1}: ${payoff}.`;
      pinnedCommentText = `Episode ${ep.episodeNumber + 1} is next: ${payoff}. It is pinned in the playlist order — start from episode ${episodes[0].episodeNumber} if you are new here.`;
    } else {
      placeholder = true;
      const stand = MISSING_PAYOFF_PLACEHOLDER.replace(
        '{next}',
        String(ep.episodeNumber + 1),
      );
      endCardText = `Next, episode ${ep.episodeNumber + 1}: ${stand}.`;
      pinnedCommentText = `Episode ${ep.episodeNumber + 1} is next: ${stand}.`;
      reasons.push(
        `Episode ${ep.episodeNumber}: no buyer-supplied payoff for episode ${ep.episodeNumber + 1} — placeholder shown, blocked from approval. ProofCut never invents the next payoff.`,
      );
    }

    return {
      episodeNumber: ep.episodeNumber,
      playlistPosition: i + 1,
      title: clean(ep.title) || null,
      endCardText,
      pinnedCommentText,
      nextPayoffUsed: !isFinal && payoffUsable ? rawPayoff : null,
      isFinal,
      placeholder,
      blockedFromApproval: placeholder || finalContradiction,
      blockReasons: reasons,
    };
  });

  for (const entry of manifest) blockedReasons.push(...entry.blockReasons);

  return {
    version: BATCH24B_VERSION,
    status: 'pending_creator_approval',
    autoPublishEnabled: false,
    manifest,
    approvalReady: blockedReasons.length === 0 && manifest.length > 0,
    blockedReasons,
    manualSteps: [
      'Human approves end-card and pinned-comment text per episode.',
      'Human creates/updates the platform playlist in manifest order (no platform API call is made here).',
      'Human posts each episode and pins its comment manually — nothing auto-posts.',
    ],
    disclosure:
      'Series chaining plan only: every next-episode payoff is buyer-supplied verbatim; a missing payoff is a disclosed placeholder blocked from approval, never invented. Playlist creation, posting and pinning are manual human steps after approval.',
  };
}

/* ------------------------------------------------------------------ */
/* 2. Agency white-label export plan                                   */
/* ------------------------------------------------------------------ */

export interface ClientBrandAsset {
  assetId: string;
  fileName: string;
  /** Only a client-supplied asset may carry the client's brand. */
  source: 'client_supplied' | 'agency_supplied' | 'stock' | 'generated' | 'unknown';
  /** Recorded permission to use this asset in client exports. */
  permission?: {
    granted: boolean;
    recordedBy: string;
    recordedAt: string;
    /** Optional expiry (YYYY-MM-DD); expired permission blocks. */
    expiresAt?: string;
    scopeNote?: string;
  } | null;
}

export interface WhiteLabelExportPlan {
  version: string;
  status: 'pending_agency_and_client_approval';
  autoPublishEnabled: false;
  clientName: string;
  /** Per-client deterministic export filename; carries no ProofCut mark. */
  filename: string;
  /** Per-client licence-ledger filename shipped alongside the export. */
  licenceLedgerFilename: string;
  logoSlot: { assetId: string; fileName: string } | null;
  endCardSlot: { assetId: string; fileName: string; text: string | null } | null;
  /** Client-supplied end-card text (also carried on endCardSlot). */
  endCardText: string | null;
  /** Always empty: white-label output carries no ProofCut marks. */
  proofCutMarks: [];
  /**
   * Source-clip licence records, passed through UNCHANGED (same
   * array reference the caller supplied). White-label branding must
   * never strip, rewrite, or summarise away these records.
   */
  licenceLedger: LicenceLedgerEntry[];
  approvalReady: boolean;
  /** Export may proceed only when approvalReady AND human-approved. */
  exportReady: boolean;
  blockedReasons: string[];
  disclosure: string;
}

function brandAssetProblems(
  label: string,
  asset: ClientBrandAsset | null | undefined,
  now: Date,
): string[] {
  if (!asset || !clean(asset.assetId) || !clean(asset.fileName)) {
    return [`${label}: no client brand asset supplied — white-label slot stays empty and export is blocked.`];
  }
  const problems: string[] = [];
  if (asset.source !== 'client_supplied') {
    problems.push(
      `${label}: asset source is "${asset.source}", not client-supplied — a client's brand may only come from the client. Blocked.`,
    );
  }
  const perm = asset.permission;
  const recordedAtMs = perm ? Date.parse(perm.recordedAt) : NaN;
  if (!perm || perm.granted !== true || !clean(perm.recordedBy) || !clean(perm.recordedAt) || !Number.isFinite(recordedAtMs)) {
    problems.push(
      `${label}: no recorded permission (granted, recorded by whom, and when) — blocked until the agency records it.`,
    );
  } else if (recordedAtMs > now.getTime()) {
    problems.push(
      `${label}: permission recordedAt "${perm.recordedAt}" is in the future — a record cannot predate its own recording. Blocked until corrected.`,
    );
  } else if (perm.expiresAt) {
    // Strict YYYY-MM-DD with a real calendar day (2027-02-31 must not
    // roll over into March and pass as a later expiry).
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(perm.expiresAt.trim());
    const expiryEnd = m ? Date.parse(`${perm.expiresAt.trim()}T23:59:59.999Z`) : NaN;
    const realDay = m !== null && Number.isFinite(expiryEnd) &&
      new Date(expiryEnd).toISOString().slice(0, 10) === perm.expiresAt.trim();
    if (!realDay) {
      problems.push(`${label}: permission expiresAt "${perm.expiresAt}" is not a real YYYY-MM-DD date — expiry unverified. Blocked.`);
    } else if (now.getTime() > expiryEnd) {
      problems.push(`${label}: recorded permission expired on ${perm.expiresAt} — renew it with the client. Blocked.`);
    }
  }
  return problems;
}

/**
 * Plan a white-label export for one agency client. Blocked unless:
 * the logo asset is client-supplied with recorded, unexpired
 * permission (same for the end-card asset when one is supplied),
 * no supplied branding text carries a ProofCut mark, and the
 * source-clip licence ledger is present and complete. The ledger
 * itself is returned unchanged — branding never touches it.
 */
export function planWhiteLabelExport(input: {
  clientName: string;
  reelSlug: string;
  logoAsset?: ClientBrandAsset | null;
  endCardAsset?: ClientBrandAsset | null;
  /** Client-supplied end-card text, if any. */
  endCardText?: string;
  licenceLedger: LicenceLedgerEntry[];
  /** Human approval already given (agency + client). Default false. */
  approved?: boolean;
  now?: Date;
}): WhiteLabelExportPlan {
  const now = input.now ?? new Date();
  const clientName = clean(input.clientName, 90);
  const blockedReasons: string[] = [];

  if (!clientName) blockedReasons.push('Client name is required for a per-client export.');
  blockedReasons.push(...brandAssetProblems('Logo slot', input.logoAsset, now));
  if (input.endCardAsset != null) {
    blockedReasons.push(...brandAssetProblems('End-card slot', input.endCardAsset, now));
  }

  const endCardText = clean(input.endCardText) || null;
  for (const [label, text] of [
    ['client name', clientName],
    ['end-card text', endCardText ?? ''],
    ['logo file name', input.logoAsset?.fileName ?? ''],
    ['end-card file name', input.endCardAsset?.fileName ?? ''],
  ] as const) {
    if (/proof\s?cut/i.test(text)) {
      blockedReasons.push(
        `White-label ${label} contains a ProofCut mark ("${text}") — remove it; white-label output carries no ProofCut marks.`,
      );
    }
  }

  const ledger = input.licenceLedger;
  if (!Array.isArray(ledger) || ledger.length === 0) {
    blockedReasons.push(
      'Licence ledger is empty — source-clip licence records must ship with the export; white-label never strips them.',
    );
  } else {
    for (const entry of ledger) {
      if (entry.isPlaceholder || /unknown/i.test(entry.licence)) {
        blockedReasons.push(
          `Licence record for ${entry.assetId ?? entry.title ?? 'an asset'} is placeholder/unknown ("${entry.licence}") — rights are not cleared for a client export.`,
        );
      } else if (!entry.commercialAllowed) {
        blockedReasons.push(
          `Licence record for ${entry.assetId ?? entry.title ?? 'an asset'} does not allow commercial use ("${entry.licence}") — blocked for a client export.`,
        );
      }
    }
  }

  const clientSlug = slugify(clientName, 'client');
  const reelSlug = slugify(clean(input.reelSlug), 'reel');
  const approvalReady = blockedReasons.length === 0;

  return {
    version: BATCH24B_VERSION,
    status: 'pending_agency_and_client_approval',
    autoPublishEnabled: false,
    clientName,
    filename: `${clientSlug}-${reelSlug}-1080x1920.mp4`,
    licenceLedgerFilename: `${clientSlug}-${reelSlug}-licence-ledger.json`,
    logoSlot: input.logoAsset
      ? { assetId: input.logoAsset.assetId, fileName: input.logoAsset.fileName }
      : null,
    endCardSlot: input.endCardAsset
      ? {
          assetId: input.endCardAsset.assetId,
          fileName: input.endCardAsset.fileName,
          text: endCardText,
        }
      : null,
    endCardText,
    proofCutMarks: [],
    licenceLedger: ledger,
    approvalReady,
    exportReady: approvalReady && input.approved === true,
    blockedReasons,
    disclosure:
      'White-label export plan only: client brand assets must be client-supplied with recorded permission, output carries no ProofCut marks, and the source-clip licence ledger passes through unchanged and ships alongside the export. Nothing exports or posts without agency + client approval.',
  };
}

/* ------------------------------------------------------------------ */
/* 3. Elicitation v2: example scaffolding + completeness + guard       */
/* ------------------------------------------------------------------ */

export interface ElicitationExample {
  /** Always this label — an example is never presented as buyer fact. */
  label: 'EXAMPLE ONLY — not your detail, do not copy';
  text: string;
  /** Figures appearing in the example; copying one verbatim is flagged. */
  figures: string[];
  /** Examples are scaffolding only; they are never inserted as detail. */
  insertIntoDetail: false;
}

export interface ElicitationV2Field {
  key: string;
  label: string;
  prompt: string;
  requiredForBinding: boolean;
  example: ElicitationExample;
}

export interface ElicitationV2Scaffold {
  version: string;
  niche: NicheId | null;
  fields: ElicitationV2Field[];
  instruction: string;
  disclosure: string;
}

/**
 * Fictional example answers, one per stakeIntake field. Figures are
 * deliberately distinctive so a verbatim copy is detectable. These
 * are scaffolding shapes only — never buyer facts, never inserted.
 */
const EXAMPLES: Record<string, string> = {
  figure: '47,382 rupees',
  named_cost_or_object: 'kept in a savings account and earned 1,204 rupees',
  measurable_before_after: 'from 9 reps to 23 reps',
  timeframe: 'in 11 weeks',
  named_dish: 'ragi dosa batter',
  time_cost_or_texture_outcome: 'sat 14 hours and barely rose',
  named_workflow: 'invoice cleanup',
  before_after_contrast: 'used to take 3 hours by hand, now 25 minutes',
  misconception: 'doubling money takes 20 years',
  correction: 'about 9 years at that rate',
  everyday_setup: 'the hostel group chat',
  benign_violation: 'pretended the warden had already approved it',
  business_object: 'cafe discount week',
  named_cost: 'cut weekly profit from 18,450 to 11,275 rupees',
  named_place: 'Example Bay',
  constraint: '4 days cost 6,840 rupees total',
  stake: 'paid 9,615 rupees for a repair that failed twice',
};

const FIGURE_TOKEN = /\d[\d,]*(?:\.\d+)?%?/g;

export function figuresIn(text: string): string[] {
  return [...new Set((text.match(FIGURE_TOKEN) ?? []).map((f) => f.replace(/,+$/, '')))];
}

function makeExample(fieldKey: string): ElicitationExample {
  const text = EXAMPLES[fieldKey] ?? '[your own real detail]';
  return {
    label: 'EXAMPLE ONLY — not your detail, do not copy',
    text,
    figures: figuresIn(text),
    insertIntoDetail: false,
  };
}

/**
 * Example-answer scaffolding per niche, built on the existing
 * stakeIntake fields (same keys/prompts). Examples show the SHAPE of
 * a good answer; the instruction keeps the guard explicit:
 * your real number or none.
 */
export function buildElicitationV2Scaffold(input: {
  niche?: string | null;
  topic?: string | null;
  genericOnly?: boolean;
}): ElicitationV2Scaffold {
  const plan = buildStakeIntakePlan(input);
  return {
    version: BATCH24B_VERSION,
    niche: plan.niche,
    fields: plan.fields.map((f) => ({
      key: f.key,
      label: f.label,
      prompt: f.prompt,
      requiredForBinding: f.requiredForBinding,
      example: makeExample(f.key),
    })),
    instruction:
      'Each field shows an EXAMPLE of the shape only. Type your own real detail — your real number or none. Never copy the example figure or wording; copied examples are flagged and withheld, not sent as your detail.',
    disclosure:
      `Elicitation v2 (${plan.niche ?? 'generic'}): examples are labelled scaffolding with insertIntoDetail=false; nothing from an example is inserted as a buyer fact. ` +
      plan.disclosure,
  };
}

export type ElicitationFieldStatus =
  | 'present'
  | 'empty'
  | 'optional_empty'
  | 'placeholder'
  | 'example_copy';

export interface CompletenessComponent {
  key: string;
  label: string;
  requiredForBinding: boolean;
  /** Disclosed weight; components sum to 1. */
  weight: number;
  /** Weight earned (full weight only for a present, own-words answer). */
  earned: number;
  status: ElicitationFieldStatus;
  note: string;
}

export interface ElicitationV2Assessment {
  version: string;
  niche: NicheId | null;
  components: CompletenessComponent[];
  /** 0–100, from the disclosed component weights. Not a quality score. */
  completenessPercent: number;
  completenessFormula: string;
  /** Answers safe to send onward: present own-words answers only. */
  sendableAnswers: Record<string, string>;
  /** Field keys withheld (placeholder or example copy), disclosed. */
  withheldFields: string[];
  validationErrors: string[];
  disclosure: string;
}

const tokensOf = (text: string): string[] =>
  text.toLowerCase().match(/[a-z0-9]+/g) ?? [];

/**
 * True when an answer copies the field's example: an example figure
 * appearing verbatim, or a long verbatim phrase run from the example.
 * A coincidental identical figure is still flagged — the buyer
 * replaces it with their real number or leaves the field empty
 * ("your real number or none"); ProofCut cannot tell a copy from a
 * coincidence, so it does not guess.
 */
export function isExampleCopy(answer: string, example: ElicitationExample): boolean {
  const text = clean(answer);
  if (!text) return false;
  const answerFigures = new Set(figuresIn(text).map((f) => f.replace(/,/g, '')));
  for (const fig of example.figures) {
    if (answerFigures.has(fig.replace(/,/g, ''))) return true;
  }
  const a = tokensOf(text);
  const e = tokensOf(example.text);
  if (a.length > 0 && a.join(' ') === e.join(' ')) return true;
  if (a.length >= 4 && e.length >= 4) {
    let longest = 0;
    for (let i = 0; i < a.length; i++) {
      for (let j = 0; j < e.length; j++) {
        let run = 0;
        while (a[i + run] && a[i + run] === e[j + run]) run++;
        if (run > longest) longest = run;
      }
    }
    if (longest >= Math.max(5, Math.ceil(0.8 * e.length))) return true;
  }
  return false;
}

/**
 * Assess elicitation-v2 answers. Completeness is a disclosed-weight
 * meter over the intake fields (required fields share 0.8, optional
 * share 0.2; with no optional fields required share 1.0) — it
 * measures filled-in-ness only, never answer quality or truth.
 * Placeholder and example-copied answers earn nothing and are
 * withheld from sendableAnswers.
 */
export function assessElicitationV2(input: {
  niche?: string | null;
  topic?: string | null;
  answers?: Record<string, string | undefined>;
  genericOnly?: boolean;
}): ElicitationV2Assessment {
  const scaffold = buildElicitationV2Scaffold(input);
  const required = scaffold.fields.filter((f) => f.requiredForBinding);
  const optional = scaffold.fields.filter((f) => !f.requiredForBinding);
  const requiredShare = optional.length > 0 ? 0.8 : 1.0;
  const optionalShare = optional.length > 0 ? 0.2 : 0;

  const sendableAnswers: Record<string, string> = {};
  const withheldFields: string[] = [];
  const validationErrors: string[] = [];

  const components: CompletenessComponent[] = scaffold.fields.map((field) => {
    const weight = field.requiredForBinding
      ? requiredShare / Math.max(1, required.length)
      : optionalShare / Math.max(1, optional.length);
    const raw = clean(input.answers?.[field.key]);
    let status: ElicitationFieldStatus;
    let note: string;
    if (!raw) {
      status = field.requiredForBinding ? 'empty' : 'optional_empty';
      note = field.requiredForBinding
        ? 'Not filled yet.'
        : 'Optional — leave blank rather than inventing it.';
    } else if (PLACEHOLDER_TEXT.test(raw)) {
      status = 'placeholder';
      note = 'Still a placeholder shape — replace it with your own words. Withheld, not sent.';
      withheldFields.push(field.key);
      validationErrors.push(
        `${field.label}: placeholder text withheld — type your own real detail or leave it empty.`,
      );
    } else if (isExampleCopy(raw, field.example)) {
      status = 'example_copy';
      note =
        'Copies the example figure/wording verbatim — withheld. Your real number or none: replace it with your own, or leave the field empty.';
      withheldFields.push(field.key);
      validationErrors.push(
        `${field.label}: example copied verbatim ("${field.example.text}") — flagged and withheld, never sent as your detail. Your real number or none.`,
      );
    } else {
      status = 'present';
      note = 'Filled in your own words.';
      sendableAnswers[field.key] = raw;
    }
    return {
      key: field.key,
      label: field.label,
      requiredForBinding: field.requiredForBinding,
      weight: Math.round(weight * 1000) / 1000,
      earned: status === 'present' ? Math.round(weight * 1000) / 1000 : 0,
      status,
      note,
    };
  });

  const earnedTotal = components.reduce((sum, c) => sum + c.earned, 0);

  return {
    version: BATCH24B_VERSION,
    niche: scaffold.niche,
    components,
    completenessPercent: Math.round(earnedTotal * 100),
    completenessFormula:
      optional.length > 0
        ? 'Required fields share 80% equally, optional fields share 20% equally; a field earns its weight only when filled in the buyer\u2019s own words (placeholder/example copy earns 0). Filled-in-ness only — not a quality or truth score.'
        : 'Required fields share 100% equally; a field earns its weight only when filled in the buyer\u2019s own words (placeholder/example copy earns 0). Filled-in-ness only — not a quality or truth score.',
    sendableAnswers,
    withheldFields,
    validationErrors,
    disclosure:
      `Elicitation v2 (${scaffold.niche ?? 'generic'}): completeness ${Math.round(earnedTotal * 100)}% by disclosed field weights. ` +
      'Examples were scaffolding only and were never inserted as buyer facts; ' +
      (withheldFields.length
        ? `withheld fields: ${withheldFields.join(', ')}. `
        : 'no fields withheld. ') +
      'Guard: your real number or none.',
  };
}
