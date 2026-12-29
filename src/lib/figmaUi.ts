/**
 * Pure logic for the Figma-designed UI layer (11 Dec 2026 design,
 * file XTbrn9QJ4b21TKRSuZ3ngP, frames 01-23).
 *
 * Everything here derives from real workspace data. No invented
 * metrics, scores or prices: evidence is labelled with its sample
 * size, approval confidence is Pass/Check/Blocked rows from real
 * checks, and anything unmeasured stays TBD.
 *
 * Batch 75 owner fix (batch74 hunt #1, worst first): forged inputs
 * fail closed at source — sampleSize must be a bounded integer
 * before anything claims Measured, pacing is finite/bounded,
 * confidence rows/extras are screened and bounded (a forged row
 * becomes a generic Blocked row, never echoed), an empty summary
 * never reads all-pass, a guarantee/sensitive authoriser or an
 * expiry over 366 days out blocks the whole timeline (never
 * echoed, export never unlocks), command/draft lists are bounded
 * and screened, and throwing getters degrade to the safe state.
 * Licence honesty and the human approval gate are untouched.
 *
 * Batch 117 owner fix (batch116 hunt #2): textGate belted with
 * the ownerTextFold/proofCard screen — secret/token label+code
 * incl. squashed/leet forms, guaranteeing, leet clearance
 * (cl34red), disregard/forget/override injection (spelled and
 * digit-script phone already withheld, belted again) — so such
 * label/detail/authorisedBy/title/hint text withholds generic in
 * confidenceRows, authorizationTimeline, filterCommands and
 * sortDraftWall, and a forged Pass row can never read all checks
 * pass. A pre-2020 or already-expired expiresAt blocks the
 * timeline (the 2999/>366-day block is kept), so an expired
 * authorization never reads done. Bare secret/token noun prose
 * stays stateable; list bounds and getter fail-closed kept.
 */
import {
  ownerClearanceClaimHit, ownerDigitPhoneHit,
  ownerGuaranteeClaimHit, ownerInjectionClaimHit,
  ownerSecretTokenLabelHit, ownerSpelledPhoneHit,
} from './ownerTextFold';

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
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
const SPELLED = /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b(\s+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
const sensitiveHit = (text: string): boolean => {
  const folded = foldDigits(text);
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || SPELLED.test(text)
    || /\b(otp|cvv|password|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text);
};
const INJECTION = /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
const GUARANTEE = /\bguarantee[ds]?\b|guar[a4]nteed/i;
const CLEARANCE = /\b(all rights cleared|rights cleared|rights-clear|clearance granted|cleared for (commercial|use)|fully cleared|licen[cs]e cleared)\b/i;
// Batch 117 belt (defence in depth over the local screens):
// secret/token label+code squashed/leet, guaranteeing, cl34red,
// disregard/forget/override injection, spelled/digit-script
// phone. Bare secret/token noun prose passes.
const beltHit = (v: string): boolean =>
  ownerSecretTokenLabelHit(v) || ownerSpelledPhoneHit(v)
  || ownerDigitPhoneHit(v) || ownerGuaranteeClaimHit(v)
  || ownerInjectionClaimHit(v) || ownerClearanceClaimHit(v);
const textGate = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max
  && !INVISIBLE.test(v) && !sensitiveHit(v) && !INJECTION.test(v)
  && !GUARANTEE.test(v) && !CLEARANCE.test(v) && !beltHit(v);
const optText = (v: unknown, max: number): boolean =>
  v === undefined || v === null || v === '' || textGate(v, max);
const slug = (v: unknown, max = 80): v is string =>
  typeof v === 'string' && v.length >= 1 && v.length <= max
  && /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(v)
  && v.replace(/\D/g, '').length < 9
  // Batch 117: a slug id is echoed back in command items, so
  // the belt applies there too (secret_hunter2 is not an id).
  && !beltHit(v);

export type EvidenceKind = 'measured' | 'single' | 'unknown' | 'pending' | 'tbd';

export interface EvidenceBadgeModel {
  kind: EvidenceKind;
  label: string;
  /** Where the claim comes from — shown on click, checking beats trusting. */
  sourceDetail?: string;
}

/** Evidence badge: measured with n, single-source n=1, or unknown. */
export function evidenceBadge(input: {
  sampleSize?: number | null;
  licenceUnknown?: boolean;
  pending?: boolean;
  tbd?: boolean;
}): EvidenceBadgeModel {
  try {
    if (!isRec(input)) return { kind: 'unknown', label: 'Evidence not recorded' };
    if (input.tbd === true) return { kind: 'tbd', label: 'TBD — not measured yet' };
    if (input.pending === true) return { kind: 'pending', label: 'Pending approval' };
    if (input.licenceUnknown === true) return { kind: 'unknown', label: 'Licence unknown', sourceDetail: 'Licence unknown — check before export. Rights were asserted by the uploader, not verified by ProofCut.' };
    const n = input.sampleSize ?? null;
    // Only a bounded integer may claim Measured (n=1e9 / n=2.5 /
    // NaN / negative / non-number all read unrecorded).
    if (typeof n === 'number' && Number.isInteger(n) && n >= 2 && n <= 10_000) {
      return { kind: 'measured', label: `Measured · n=${n}`, sourceDetail: `Pacing measured from ${n} videos in the distilled library. Sample size is shown so you can judge how much to trust it.` };
    }
    if (n === 1) return { kind: 'single', label: 'n=1 — one measured video', sourceDetail: 'Based on 1 measured video, so treat the pacing as a guess.' };
    return { kind: 'unknown', label: 'Evidence not recorded' };
  } catch {
    return { kind: 'unknown', label: 'Evidence not recorded' };
  }
}

export interface PacingBlock {
  index: number;
  seconds: number;
  /** Width share of the whole reel, 0..1. */
  share: number;
}

/**
 * Pacing visualiser blocks: shot blocks sized by planned duration.
 * Example from the design: 9 x 2.8s = 25.2s, labelled n=1.
 * Non-finite/out-of-range pacing clamps to the bounded range —
 * an Infinity label is never rendered.
 */
export function pacingBlocks(input: {
  secondsPerShot: number;
  targetSeconds?: number;
  shotCount?: number;
}): { blocks: PacingBlock[]; totalSeconds: number; label: string } {
  try {
    const rawPer = isRec(input) ? input.secondsPerShot : undefined;
    const per = typeof rawPer === 'number' && Number.isFinite(rawPer)
      ? Math.min(60, Math.max(0.1, rawPer)) : 0.1;
    const rawTarget = isRec(input) ? input.targetSeconds : undefined;
    const target = typeof rawTarget === 'number' && Number.isFinite(rawTarget)
      ? Math.min(600, Math.max(1, rawTarget)) : 25;
    const rawCount = isRec(input) ? input.shotCount : undefined;
    const count =
      typeof rawCount === 'number' && Number.isFinite(rawCount) && rawCount > 0
        ? Math.min(40, Math.max(1, Math.round(rawCount)))
        : Math.max(1, Math.min(40, Math.round(target / per)));
    const total = Math.round(per * count * 10) / 10;
    const blocks = Array.from({ length: count }, (_, i) => ({
      index: i + 1,
      seconds: per,
      share: per / total,
    }));
    return {
      blocks,
      totalSeconds: total,
      label: `${count} shots × ${per}s ≈ ${total}s`,
    };
  } catch {
    return {
      blocks: [{ index: 1, seconds: 0.1, share: 1 }],
      totalSeconds: 0.1,
      label: '1 shots × 0.1s ≈ 0.1s',
    };
  }
}

export type ConfidenceState = 'Pass' | 'Check' | 'Blocked';

export interface ConfidenceRow {
  label: string;
  detail: string;
  state: ConfidenceState;
}

const withheldRow = (): ConfidenceRow => ({
  label: 'Check withheld',
  detail: 'A check could not be verified — your approval is still required',
  state: 'Blocked',
});

/**
 * Approval confidence panel: real check rows mapped to
 * Pass/Check/Blocked. Deliberately not a score. Rows/extras are
 * bounded (50 each) and screened: a forged guarantee/phone/
 * oversized row becomes a generic Blocked row — dropping it
 * could turn a blocked panel all-pass, echoing it leaks it.
 */
export function confidenceRows(
  checks: readonly { label: string; status: 'pass' | 'warn' | 'fail'; detail: string }[],
  extras: readonly ConfidenceRow[] = [],
): ConfidenceRow[] {
  try {
    if (!Array.isArray(checks)) return [withheldRow()];
    const rows: ConfidenceRow[] = checks.slice(0, 50).map((c) => {
      if (!isRec(c) || !textGate(c.label, 200) || !textGate(c.detail, 500)
        || !['pass', 'warn', 'fail'].includes(c.status as string)) {
        return withheldRow();
      }
      return {
        label: c.label,
        detail: c.detail,
        state: c.status === 'pass' ? 'Pass' : c.status === 'warn' ? 'Check' : 'Blocked',
      } as ConfidenceRow;
    });
    if (checks.length > 50) rows.push(withheldRow());
    if (!Array.isArray(extras)) return [...rows, withheldRow()];
    for (const r of extras.slice(0, 50)) {
      if (!isRec(r) || !textGate(r.label, 200) || !textGate(r.detail, 500)
        || !['Pass', 'Check', 'Blocked'].includes(r.state as string)) {
        rows.push(withheldRow());
      } else {
        rows.push({ label: r.label, detail: r.detail, state: r.state as ConfidenceState });
      }
    }
    if (extras.length > 50) rows.push(withheldRow());
    return rows;
  } catch {
    return [withheldRow()];
  }
}

export function confidenceSummary(rows: readonly ConfidenceRow[]): string {
  try {
    if (!Array.isArray(rows) || rows.length === 0) {
      return 'No checks recorded — your approval is still required';
    }
    let blocked = 0;
    let check = 0;
    let valid = 0;
    for (const r of rows.slice(0, 100)) {
      if (!isRec(r) || !textGate(r.label, 200) || !textGate(r.detail, 500)
        || !['Pass', 'Check', 'Blocked'].includes(r.state as string)) {
        blocked += 1;
        continue;
      }
      valid += 1;
      if (r.state === 'Blocked') blocked += 1;
      else if (r.state === 'Check') check += 1;
    }
    if (rows.length > 100) blocked += 1;
    if (blocked > 0) return `${blocked} blocked — fix before approving`;
    if (valid === 0) return 'No checks recorded — your approval is still required';
    if (check > 0) return `${check} to check — nothing blocked`;
    return 'All checks pass — your approval is still required';
  } catch {
    return 'Checks could not be verified — your approval is still required';
  }
}

export type TimelineState = 'done' | 'current' | 'waiting' | 'blocked';

export interface TimelineStep {
  label: string;
  detail: string;
  state: TimelineState;
}

const blockedTimeline = (): TimelineStep[] => [
  {
    label: 'Authorization recorded',
    detail: 'Authorization could not be verified — clipping is blocked',
    state: 'blocked',
  },
  { label: 'Internal review', detail: 'Starts after a clip draft is built', state: 'waiting' },
  { label: 'Client approval', detail: 'After internal review', state: 'waiting' },
  {
    label: 'Export unlock',
    detail: 'Download stays locked until both approvals',
    state: 'waiting',
  },
];

/**
 * Agency authorization timeline: recorded -> internal -> client ->
 * export unlock. Expired/missing authorization blocks clipping.
 * A forged authoriser (guarantee/sensitive/injection/oversized)
 * or an expiry that is unparseable, pre-2020, already expired
 * (batch 117), or over 366 days out blocks the whole timeline
 * and is never echoed — it can never read done/unlocked,
 * whatever clipStatus claims.
 */
export function authorizationTimeline(input: {
  hasAuthorization: boolean;
  authorizationValid: boolean;
  authorisedBy?: string;
  expiresAt?: string;
  clipStatus?: string | null;
}): TimelineStep[] {
  try {
    if (!isRec(input)
      || typeof input.hasAuthorization !== 'boolean'
      || typeof input.authorizationValid !== 'boolean'
      || !optText(input.authorisedBy, 120)
      || (input.clipStatus !== undefined && input.clipStatus !== null
        && !slug(input.clipStatus, 60))) {
      return blockedTimeline();
    }
    const expiry = input.expiresAt;
    const expiryMs = typeof expiry === 'string' ? Date.parse(expiry) : NaN;
    const expiryOk = expiry === undefined || expiry === null || expiry === ''
      || (typeof expiry === 'string' && expiry.length <= 40
        && !INVISIBLE.test(expiry) && !sensitiveHit(expiry)
        && !GUARANTEE.test(expiry) && !CLEARANCE.test(expiry)
        && !beltHit(expiry)
        && Number.isFinite(expiryMs)
        // Batch 117: pre-2020 or already-expired (a date-only
        // expiry gets its day) blocks; 2999/>366d stays blocked.
        && expiryMs >= Date.UTC(2020, 0, 1)
        && expiryMs >= Date.now() - 86400_000
        && expiryMs <= Date.now() + 366 * 86400_000);
    if (!expiryOk) return blockedTimeline();
    const status = input.clipStatus ?? null;
    const authOk = input.hasAuthorization && input.authorizationValid;
    const internalDone = authOk
      && (status === 'pending_client_approval' || status === 'approved');
    const clientDone = authOk && status === 'approved';
    return [
      {
        label: 'Authorization recorded',
        detail: !input.hasAuthorization
          ? 'No permission on file — clipping is blocked'
          : input.authorizationValid
            ? `By ${input.authorisedBy || 'the creator'} · until ${expiry || '—'}`
            : `Expired ${expiry ?? ''} — clipping is blocked`,
        state: !authOk ? 'blocked' : 'done',
      },
      {
        label: 'Internal review',
        detail: internalDone
          ? 'Your team approved this exact version'
          : status === 'pending_internal_approval' && authOk
            ? 'Waiting for your team'
            : 'Starts after a clip draft is built',
        state: internalDone ? 'done'
          : status === 'pending_internal_approval' && authOk ? 'current' : 'waiting',
      },
      {
        label: 'Client approval',
        detail: clientDone
          ? 'The creator client approved'
          : status === 'pending_client_approval' && authOk
            ? 'Waiting — plain next step: send it to the client'
            : 'After internal review',
        state: clientDone ? 'done'
          : status === 'pending_client_approval' && authOk ? 'current' : 'waiting',
      },
      {
        label: 'Export unlock',
        detail: clientDone
          ? 'Download unlocked — you post it yourself'
          : 'Download stays locked until both approvals',
        state: clientDone ? 'done' : 'waiting',
      },
    ];
  } catch {
    return blockedTimeline();
  }
}

export interface CommandItem {
  id: string;
  group: 'Create' | 'Go to' | 'This workspace';
  label: string;
  hint: string;
  shortcut?: string;
}

/**
 * Command palette filter (cmdk pattern, own implementation).
 * Bounded to 200 screened items; forged items are dropped and a
 * forged/oversized query matches nothing.
 */
export function filterCommands(
  items: readonly CommandItem[],
  query: string,
): CommandItem[] {
  try {
    if (!Array.isArray(items) || typeof query !== 'string' || query.length > 200
      || (query.trim() !== '' && !textGate(query, 200))) {
      return [];
    }
    const clean = items.slice(0, 200).filter((i) => isRec(i)
      && slug(i.id, 80)
      && ['Create', 'Go to', 'This workspace'].includes(i.group as string)
      && textGate(i.label, 200) && textGate(i.hint, 300)
      && optText(i.shortcut, 40)) as CommandItem[];
    const q = query.trim().toLowerCase();
    if (!q) return clean;
    return clean.filter(
      (i) =>
        i.label.toLowerCase().includes(q) ||
        i.hint.toLowerCase().includes(q) ||
        i.group.toLowerCase().includes(q),
    );
  } catch {
    return [];
  }
}

export interface DraftWallItem {
  id: string;
  title: string;
  kind: string;
  statusLabel: string;
  blocked: boolean;
  evidence?: EvidenceBadgeModel;
  /** Card v2: hook (2 lines), one evidence line, blocker shown first. */
  hook?: string;
  evidenceLine?: string;
  blocker?: string;
}

const draftTextOk = (item: Record<string, unknown>): boolean =>
  typeof item.blocked === 'boolean'
  && (item.id === undefined || textGate(item.id, 120))
  && (item.title === undefined || textGate(item.title, 300))
  && optText(item.kind, 60) && optText(item.statusLabel, 120)
  && optText(item.hook, 300) && optText(item.evidenceLine, 300)
  && optText(item.blocker, 300)
  && (item.evidence === undefined || item.evidence === null
    || (isRec(item.evidence)
      && ['measured', 'single', 'unknown', 'pending', 'tbd']
        .includes(item.evidence.kind as string)
      && textGate(item.evidence.label, 200)
      && optText(item.evidence.sourceDetail, 500)));

/**
 * Draft wall ordering: exceptions/blockers first, then the rest.
 * Bounded to 200; a forged item is replaced by a generic blocked
 * card (never echoed, never silently dropped past the blockers).
 */
export function sortDraftWall<T extends { blocked: boolean }>(items: readonly T[]): T[] {
  try {
    if (!Array.isArray(items)) return [];
    const clean = items.slice(0, 200).map((item): T => {
      if (!isRec(item) || !draftTextOk(item)) {
        return {
          ...(isRec(item) ? {} : {}),
          id: 'withheld',
          title: 'Draft withheld — could not be verified',
          kind: 'Draft',
          statusLabel: 'Blocked by checks',
          blocked: true,
        } as unknown as T;
      }
      return item as T;
    });
    return clean.sort((a, b) => Number(b.blocked) - Number(a.blocked));
  } catch {
    return [];
  }
}
