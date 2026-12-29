/**
 * Batch 13 lane B: explicit repair-budget allocation.
 *
 * Live evidence: stance verdicts shipped 3/5 twice (B10, B11/B12)
 * against the 80% floor, disclosed but unrepaired, with the repair
 * budget competing against the generation lane cap and the other
 * repairs. Chronology was the only policy: the originality
 * whole-script retry ran first inside the Stage-2 loop, stance
 * repair second, first-second repair last — each checking only
 * "is any generation cap left", so a lower-stakes repair could
 * spend the last slot a gate repair needed.
 *
 * Policy (priority order, with the evidence for it):
 * 1. STANCE first, cap 2 provider calls, reserve protected.
 *    The stance floor is an APPROVAL GATE: verdict_5 / two_tier
 *    stance_ratio is severity 'fail' in the rapid-list lint, which
 *    sets blocked_failed_format and blocks canApproveReel. A reel
 *    below the floor cannot be approved at all, however good the
 *    hook is. (Classic_terse stance is warn-only, so no reserve is
 *    held for it — protection follows the gate, not the name.)
 * 2. FIRST-SECOND second, cap 1 provider call, reserve protected.
 *    The triple-stake audit is the HOOK CEILING (judge hook 3/10
 *    across B9–B12), not an approval gate by itself, and since
 *    batch 13 it has a deterministic no-quota fallback (buyer-
 *    verbatim stake line / enforced hook card), so a denied slot
 *    degrades the opening instead of blocking the reel.
 * 3. ORIGINALITY last, cap 1 provider call, no reserve.
 *    The originality retry rewrites the WHOLE script (script
 *    variance is the confound in every live comparison, and a
 *    rewrite can regress stance/hook), its lint is advisory next
 *    to the stance gate, and buyer detail already has a
 *    deterministic anchoring fallback. It may spend only cap
 *    above the protected stance + first-second reserves.
 *
 * Batch 15 evidence check on caps/reserves: caps stay 2/1/1.
 * Stance 3/5 twice needed ONE more verdict point, and each stance
 * call now returns two candidates per point (primary + alternate,
 * stanceRepair), so cap 2 = up to four validated chances per point
 * without drawing more generation lane. Raising the stance cap to
 * 3 would spend a third slot the evidence does not justify and
 * starve first-second/originality; the failure mode was candidate
 * quality and writing-target density, not call count. Reserve
 * stays the full stance cap because a first attempt earning one
 * point can still need the second, and the allocator is created
 * before the script exists to judge.
 *
 * Mechanics: one allocator per run, created before the Stage-2
 * loop so the originality retry (which runs first chronologically)
 * is already bound by the reserves. Every spend is counted BEFORE
 * the provider call through the injected spendGeneration (the
 * coordinator wires the generation lane cap only — the protected
 * critique reserve is never drawn, same as batch 11/12). Every
 * grant, cap skip and reserve skip is disclosed for
 * generationRepairs; a skipped repair says why and what it was
 * protecting. No gate is weakened: allocation decides who may
 * spend, never what passes.
 *
 * Batch 30 owner fix (batch29 defect 1): corrupt quota state fails
 * CLOSED at source. Caps must be integers 0..10 (disclosed bound),
 * remainingInCap must return a finite integer >= 0, spendGeneration
 * must return strict-boolean allowed + string disclosure, unknown
 * kinds are denied, and any throw/malformed callback result latches
 * the allocator shut (a throwing spend may already have counted —
 * reconcile, never retry blind). Previously NaN cap + NaN remaining
 * granted forever because every comparison against NaN is false.
 *
 * Batch 66 (batch65 hunt #6): REPAIR_PRIORITY/REPAIR_CAPS are
 * deep-frozen (runtime mutation redefined quota policy), and
 * caller text is screened before it can ride into a
 * disclosure — caps keys, release reason, unknown kind,
 * thrown callback errors and spend disclosure are withheld
 * generic, never echoed into generationRepairs.
 *
 * Batch 94 (batch93 hunt #1, worst): trySpend is re-entrancy
 * latched — a spendGeneration/remainingInCap callback that
 * re-enters trySpend (any kind) before the outer count
 * increments is denied, so slot 2/1 can no longer bypass the
 * per-repair cap; release during a spend is ignored. The
 * text screen folds separator/leet/homoglyph spellings and
 * spelled phones + credential assignments (rights-cleared,
 * guaranteeing, secret:/token=, cl34red no longer read safe).
 * Construction captures callbacks/stanceGate once inside a
 * getter-safe read: a throwing params/caps getter latches
 * the allocator shut generic, never throws echoing.
 *
 * Batch 117 owner fix (batch116 hunt #4): repairTextBlocked
 * belted with the ownerTextFold/proofCard screen — secret/token
 * label+code incl. squashed/leet forms without needing a colon
 * or equals sign, guaranteeing, cl34red, disregard/forget/
 * override injection, spelled and digit-script phone — so such
 * release-reason and spend-disclosure text withholds generic
 * instead of echoing verbatim. Bare secret/token noun prose
 * stays stateable; forged-cap latch-shut and getter fail-closed
 * kept.
 */
import {
  ownerClearanceClaimHit, ownerDigitPhoneHit,
  ownerGuaranteeClaimHit, ownerInjectionClaimHit,
  ownerSecretTokenLabelHit, ownerSpelledPhoneHit,
} from './ownerTextFold';

export type RepairKind = 'stance' | 'first_second' | 'originality';

/** Priority order: index 0 is protected first. See module header. */
export const REPAIR_PRIORITY: readonly RepairKind[] = Object.freeze([
  'stance',
  'first_second',
  'originality',
] as const);

/** Per-run provider-call caps per repair. */
export const REPAIR_CAPS: Readonly<Record<RepairKind, number>> = Object.freeze({
  stance: 2,
  first_second: 1,
  originality: 1,
});

const INVISIBLE =
  /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
// Batch 94: mirror of the ownerTextScreen fold (src cannot import
// server/): NFKC + digit-script fold + homoglyph/leet squash so
// hyphen/underscore/em-dash/spaced/leet claim spellings and
// spelled-out phones cannot ride into a disclosure. Scan bounded.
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
const squashClaims = (t: string): string => foldDigits(t).toLowerCase()
  .replace(/[\u0430\u03b1]/g, 'a').replace(/[\u0435\u03b5]/g, 'e')
  .replace(/[\u043e\u03bf]/g, 'o').replace(/\u0440/g, 'p')
  .replace(/\u0441/g, 'c').replace(/\u0445/g, 'x')
  .replace(/4/g, 'a').replace(/3/g, 'e').replace(/0/g, 'o')
  .replace(/1/g, 'i').replace(/5/g, 's').replace(/7/g, 't')
  .replace(/@/g, 'a').replace(/\$/g, 's')
  .replace(/[^a-z]/g, '');
const CLAIM_SQUASHED =
  /guarantee|rightscleared|allrightsclear|fullycleared|clearedforcommercial|clearedforuse|commercialuseallowed|commercialusepermitted|commerciallycleared|licencecleared|licensecleared|clearancegranted|norightsneeded|nolicenceneeded|nolicenseneeded|freeforcommercialuse/;
const SPELLED_PHONE =
  /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b([\s,._/;:-]+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
const INJECTION =
  /(ignore|disregard|forget|override) (all )?(previous|prior|above|earlier)|system prompt|developer message|new instructions\s*:|\[\/?inst\]|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
/** Credential assignment (secret:/token=<value>), not the bare word. */
const CREDENTIAL_ASSIGN =
  /\b(secret|token|password|passwd|api[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret)\s*[:=]\s*\S+/i;
export function repairTextBlocked(v: unknown): boolean {
  if (typeof v !== 'string') return true;
  if (v.length > 10_000 || INVISIBLE.test(v)) return true;
  // Batch 117 belt (defence in depth over the local fold below):
  // secret/token label+code squashed/leet, guaranteeing,
  // cl34red, disregard/forget/override injection, spelled and
  // digit-script phone. Bare secret/token noun prose passes.
  if (ownerSecretTokenLabelHit(v) || ownerSpelledPhoneHit(v)
    || ownerDigitPhoneHit(v) || ownerGuaranteeClaimHit(v)
    || ownerInjectionClaimHit(v) || ownerClearanceClaimHit(v)) return true;
  // Bare "cleared" is not a claim; leet-obfuscated cl34red is.
  if (/\bcl[34][34]red\b/i.test(v)) return true;
  if (CLAIM_SQUASHED.test(squashClaims(v)) || SPELLED_PHONE.test(v)) return true;
  const folded = foldDigits(v);
  const flat = folded.toLowerCase().replace(/[^a-z0-9]+/g, ' ');
  if (INJECTION.test(folded) || INJECTION.test(flat)) return true;
  const scrubbed = folded
    .replace(/\d{4}-\d{2}-\d{2}([ T]\d{2}:\d{2}(:\d{2})?)?/g, ' ');
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(scrubbed)) return true;
  if (CREDENTIAL_ASSIGN.test(scrubbed)
    || /\bbearer\s+[A-Za-z0-9._-]{8,}/i.test(scrubbed)) return true;
  if (/\b(otp|cvv|password|passwd|api[_-]?key|aadhaar|aadhar|pan card|account number|card number|bearer)\b/i.test(scrubbed)) return true;
  return (scrubbed.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
    .some((run) => run.replace(/\D/g, '').length >= 9);
}
const safeCallerText = (v: unknown, max: number, fallback: string): string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max
  && !repairTextBlocked(v) ? v : fallback;

const LABEL: Record<RepairKind, string> = {
  stance: 'stance floor repair',
  first_second: 'first-second stake repair',
  originality: 'originality/buyer-detail script retry',
};

export interface RepairSpendResult {
  allowed: boolean;
  disclosure: string;
}

export const MAX_REPAIR_CAP_PER_KIND = 10;

export interface RepairAllocator {
  /**
   * Ask to spend one generation-lane slot on this repair. Counted
   * before the provider call; denied = do not call the provider.
   */
  trySpend(kind: RepairKind): RepairSpendResult;
  /**
   * The repair no longer needs its reserve this run (passed, ran,
   * or was skipped for a non-quota reason). Released reserve
   * becomes spendable by lower-priority repairs.
   */
  release(kind: RepairKind, reason: string): void;
  spent(kind: RepairKind): number;
  /** Disclosures not yet drained (grants are in spend results too). */
  drainDisclosures(): string[];
  /** One-line allocation summary for generationRepairs. */
  summary(): string;
}

export function createRepairAllocator(params: {
  /** Generation-lane slots left inside the cap (reserve excluded). */
  remainingInCap: () => number;
  /** Count one generation-lane spend; never draws critique reserve. */
  spendGeneration: () => RepairSpendResult;
  /**
   * True when stance is an approval gate this run (rapid-list
   * verdict variant). Warn-only / non-rapid runs hold no stance
   * reserve.
   */
  stanceGate: boolean;
  caps?: Partial<Record<RepairKind, number>>;
}): RepairAllocator {
  // Batch 94: read params exactly once, getter-safe. Callbacks and
  // stanceGate are captured so a later getter/swap cannot change
  // quota policy mid-run; any throw latches shut generic (the
  // error is withheld, never echoed) instead of propagating.
  const configIssues: string[] = [];
  const caps: Record<RepairKind, number> = { ...REPAIR_CAPS };
  let remainingInCap: (() => number) | null = null;
  let spendGeneration: (() => RepairSpendResult) | null = null;
  let stanceGate = false;
  try {
    const rawRemaining: unknown = params?.remainingInCap;
    const rawSpend: unknown = params?.spendGeneration;
    const rawGate: unknown = params?.stanceGate;
    const rawCaps: unknown = params?.caps;
    if (typeof rawRemaining !== 'function') configIssues.push('remainingInCap is not a function');
    else remainingInCap = rawRemaining as () => number;
    if (typeof rawSpend !== 'function') configIssues.push('spendGeneration is not a function');
    else spendGeneration = rawSpend as () => RepairSpendResult;
    if (typeof rawGate !== 'boolean') configIssues.push('stanceGate is not a boolean');
    else stanceGate = rawGate;
    if (rawCaps !== undefined
      && (typeof rawCaps !== 'object' || rawCaps === null
        || Array.isArray(rawCaps))) {
      configIssues.push('caps is not a record (value withheld)');
    }
    const capsRec = rawCaps && typeof rawCaps === 'object' && !Array.isArray(rawCaps)
      ? rawCaps as Record<string, unknown> : {};
    for (const key of Object.keys(capsRec)) {
      if (!(REPAIR_PRIORITY as readonly string[]).includes(key)) {
        configIssues.push('unknown repair kind in caps (name withheld, never echoed)');
      }
    }
    for (const kind of REPAIR_PRIORITY) {
      const cap = capsRec[kind];
      if (cap === undefined) continue;
      if (!Number.isInteger(cap) || (cap as number) < 0
        || (cap as number) > MAX_REPAIR_CAP_PER_KIND) {
        configIssues.push(
          `cap for ${kind} is corrupt (value withheld) — must be an integer 0..${MAX_REPAIR_CAP_PER_KIND} (disclosed planning bound), never clamped`
        );
      } else caps[kind] = cap as number;
    }
  } catch {
    configIssues.length = 0;
    configIssues.push('allocator params unreadable (throwing getter withheld, never echoed)');
    remainingInCap = null;
    spendGeneration = null;
    stanceGate = false;
    Object.assign(caps, REPAIR_CAPS);
  }
  let latched: string | null = configIssues.length
    ? `allocator blocked at construction: ${configIssues.join('; ')}; no repair quota may be spent`
    : null;
  // Reserve held for a kind until released: stance holds its full
  // cap (both attempts — 3/5 live needed the targeted loop, and a
  // first attempt that earns one point still needs the second),
  // first-second holds its single call, originality holds none.
  const reserveCap: Record<RepairKind, number> = {
    stance: stanceGate ? caps.stance : 0,
    first_second: caps.first_second,
    originality: 0,
  };
  const spentCount: Record<RepairKind, number> = {
    stance: 0,
    first_second: 0,
    originality: 0,
  };
  const released = new Set<RepairKind>();
  const skips: string[] = [];
  let disclosures: string[] = [];
  const skipDisclosed = new Set<string>();

  const reserveHeldForHigher = (kind: RepairKind): { total: number; holders: RepairKind[] } => {
    const rank = REPAIR_PRIORITY.indexOf(kind);
    let total = 0;
    const holders: RepairKind[] = [];
    for (const higher of REPAIR_PRIORITY.slice(0, rank)) {
      if (released.has(higher)) continue;
      const held = Math.max(0, Math.min(reserveCap[higher], caps[higher] - spentCount[higher]));
      if (held > 0) {
        total += held;
        holders.push(higher);
      }
    }
    return { total, holders };
  };

  const deny = (kind: RepairKind, reason: string): RepairSpendResult => {
    const label = LABEL[kind] ?? 'unknown repair kind (name withheld)';
    const disclosure = `Repair allocation: ${label} skipped — ${reason}`;
    skips.push(`${label}: ${reason}`);
    // The same skip can be re-asked every Stage-2 loop iteration;
    // disclose it once per kind+reason, return it every time.
    const key = `${kind}:${reason}`;
    if (!skipDisclosed.has(key)) {
      skipDisclosed.add(key);
      if (disclosures.length < 100) disclosures.push(disclosure);
    }
    return { allowed: false, disclosure };
  };

  // Batch 94: one spend in flight at a time. A callback
  // (remainingInCap/spendGeneration) re-entering trySpend for
  // any kind before the outer count increments is denied, so
  // the per-repair cap and reserve accounting cannot be
  // bypassed by re-entrancy (slot 2/1). The inner denial does
  // not latch the allocator: the outer spend proceeds and
  // later sequential spends are unaffected.
  let inFlight = false;
  return {
    trySpend(kind) {
      if (!(REPAIR_PRIORITY as readonly string[]).includes(kind)) {
        return deny(kind, 'unknown repair kind; denied, never counted, provider must not be called.');
      }
      if (inFlight) {
        return deny(kind, 're-entrant spend denied — a repair spend is already in flight and its slot is not yet counted; provider must not be called for this nested ask.');
      }
      inFlight = true;
      try {
        if (latched || !remainingInCap || !spendGeneration) {
          return deny(kind, `${latched ?? 'allocator blocked at construction'}; provider must not be called.`);
        }
        if (spentCount[kind] >= caps[kind]) {
          return deny(
            kind,
            `per-repair cap reached (${spentCount[kind]}/${caps[kind]} provider call(s) this run); no further call spent.`
          );
        }
        let remaining: number;
        try {
          remaining = remainingInCap();
        } catch {
          latched = 'remainingInCap threw (error withheld, never echoed); allocator latched shut, no quota spent on unknown state';
          return deny(kind, `${latched}; provider must not be called.`);
        }
        if (!Number.isInteger(remaining) || remaining < 0) {
          latched = 'remainingInCap returned a corrupt value (withheld) — quota state is corrupt/unmeasured, not a slot count; allocator latched shut';
          return deny(kind, `${latched}; provider must not be called.`);
        }
        const held = reserveHeldForHigher(kind);
        if (remaining <= held.total) {
          return deny(
            kind,
            held.total > 0
              ? `generation lane has ${remaining} slot(s) left in cap and ${held.total} is protected reserve for higher-priority ${held.holders
                  .map((h) => LABEL[h])
                  .join(' + ')} (stance is an approval gate, first-second is the hook ceiling, originality is advisory with a deterministic fallback). Protected reserve not drawn; critique reserve untouched.`
              : `generation lane cap spent (${remaining} slot(s) left in cap); critique reserve preserved, not drawn for repairs.`
          );
        }
        let spendAllowed: boolean;
        let spendDisclosureRaw: unknown;
        try {
          const spend: unknown = spendGeneration();
          // Getter-safe read: a throwing allowed/disclosure
          // getter is a malformed result, never an echo.
          spendAllowed = (spend as RepairSpendResult)?.allowed as boolean;
          spendDisclosureRaw = (spend as RepairSpendResult)?.disclosure;
          if (!spend || (spendAllowed !== true && spendAllowed !== false)
            || typeof spendDisclosureRaw !== 'string') {
            latched = 'spendGeneration returned a malformed result (value withheld); only strict boolean true grants — allocator latched shut, reconcile quota';
            return deny(kind, `${latched}; provider must not be called.`);
          }
        } catch {
          latched = 'spendGeneration threw (error withheld, never echoed); the spend may already have counted — allocator latched shut, reconcile quota before any further repair call';
          return deny(kind, `${latched}; provider must not be called.`);
        }
        const spendDisclosure = safeCallerText(
          spendDisclosureRaw, 300, 'spend disclosure withheld');
        if (!spendAllowed) {
          return deny(kind, `generation lane denied the spend (${spendDisclosure}).`);
        }
        spentCount[kind] += 1;
        return {
          allowed: true,
          disclosure:
            `Repair allocation: ${LABEL[kind]} granted slot ${spentCount[kind]}/${caps[kind]} ` +
            `(priority ${REPAIR_PRIORITY.indexOf(kind) + 1} of ${REPAIR_PRIORITY.length}; ${spendDisclosure}).`,
        };
      } finally {
        inFlight = false;
      }
    },
    release(kind, reason) {
      if (!(REPAIR_PRIORITY as readonly string[]).includes(kind)) return;
      // Batch 94: a release issued from inside a spend callback
      // must not move reserve accounting mid-flight.
      if (inFlight) {
        if (disclosures.length < 100) disclosures.push(
          `Repair allocation: ${LABEL[kind]} reserve release during an in-flight spend ignored; release again after the spend returns.`);
        return;
      }
      if (released.has(kind)) return;
      released.add(kind);
      if (reserveCap[kind] > 0) {
        disclosures.push(
          `Repair allocation: ${LABEL[kind]} reserve released (${safeCallerText(reason, 200, 'reason withheld')}); unused protected slot(s) return to lower-priority repairs.`
        );
      }
    },
    spent(kind) {
      return (REPAIR_PRIORITY as readonly string[]).includes(kind) ? spentCount[kind] : 0;
    },
    drainDisclosures() {
      const out = disclosures;
      disclosures = [];
      return out;
    },
    summary() {
      const parts = REPAIR_PRIORITY.map(
        (k) => `${LABEL[k]} ${spentCount[k]}/${caps[k]}`
      ).join(', ');
      return (
        `Repair allocation summary (priority stance > first-second > originality; ` +
        `stance reserve ${stanceGate ? 'protected (approval gate)' : 'not held (stance warn-only or no rapid list)'}, ` +
        `first-second reserve protected, originality spends only above reserves): ${parts} provider call(s) granted` +
        (skips.length ? `; skips: ${[...new Set(skips)].join(' | ')}` : '; no repair skipped for budget') +
        (latched ? `; latched shut: ${latched}` : '') +
        '. Critique reserve never drawn for repairs.'
      );
    },
  };
}
