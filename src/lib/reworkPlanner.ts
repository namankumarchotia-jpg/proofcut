/** Bounded critique-rework planner: deterministic, max 2 attempts, targeted
 * fixes only. Replaces dead-end manual rework with an explicit plan the
 * generation lane can execute; never loops unbounded, never auto-approves.
 *
 * Batch 65 (batch64 hunt #4): attempt must be an integer 0..2 —
 * NaN/negative/fractional attempts previously allowed unbounded
 * rework — and lint text is never echoed into fixes (counted
 * only; the detail lives in the lint report). Null/corrupt input
 * is a manual decision, never a throw. */
export interface ReworkInput { critiqueScore?: number; lintFailures: string[]; pacingFailed: boolean; hookWords?: number; attempt: number; }
export interface ReworkPlan { allowed: boolean; reason: string; fixes: string[]; nextAttempt: number; }
export const MAX_REWORK_ATTEMPTS = 2;

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const intIn = (v: unknown, lo: number, hi: number): v is number =>
  Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
const finiteIn = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;

export function planRework(input: ReworkInput): ReworkPlan {
  // Batch 124 (batch123 hunt #4): throwing attempt/lintFailures/
  // lint-element getters read the corrupt manual-decision plan,
  // never throw echoing the getter's message.
  try { return planReworkInner(input); } catch {
    return {
      allowed: false,
      reason: 'Rework input is corrupt/unmeasured (attempt, lint, pacing or score) — a person must decide: edit manually or reject.',
      fixes: [], nextAttempt: MAX_REWORK_ATTEMPTS,
    };
  }
}
function planReworkInner(input: ReworkInput): ReworkPlan {
  if (!isRec(input) || !intIn(input.attempt, 0, MAX_REWORK_ATTEMPTS)
    || !Array.isArray(input.lintFailures) || input.lintFailures.length > 50
    || input.lintFailures.some((f) => typeof f !== 'string' || f.length > 500)
    || typeof input.pacingFailed !== 'boolean'
    || (input.critiqueScore !== undefined && !finiteIn(input.critiqueScore, 0, 10))
    || (input.hookWords !== undefined && !intIn(input.hookWords, 0, 1000))) {
    return {
      allowed: false,
      reason: 'Rework input is corrupt/unmeasured (attempt, lint, pacing or score) — a person must decide: edit manually or reject.',
      fixes: [], nextAttempt: MAX_REWORK_ATTEMPTS,
    };
  }
  if (input.attempt >= MAX_REWORK_ATTEMPTS) {
    return { allowed: false, reason: `Rework limit reached (${MAX_REWORK_ATTEMPTS} attempts). A person must decide: edit manually or reject.`, fixes: [], nextAttempt: input.attempt };
  }
  const fixes: string[] = [];
  if ((input.hookWords ?? 0) > 9) fixes.push('Shorten hook to 9 words or fewer.');
  input.lintFailures.slice(0, 4).forEach((_, i) => {
    fixes.push(`Fix lint failure ${i + 1} (detail in the lint report — not echoed here).`);
  });
  if (input.pacingFailed) fixes.push('Re-time scenes to the pacing band (computed durations, not generated).');
  if ((input.critiqueScore ?? 10) < 6) fixes.push('Address the lowest critique dimension only; keep passing scenes unchanged.');
  if (!fixes.length) return { allowed: false, reason: 'Nothing targeted to fix; manual decision needed.', fixes: [], nextAttempt: input.attempt };
  return { allowed: true, reason: `Attempt ${input.attempt + 1} of ${MAX_REWORK_ATTEMPTS}: targeted fixes only, then re-lint + re-critique + human approval.`, fixes, nextAttempt: input.attempt + 1 };
}
