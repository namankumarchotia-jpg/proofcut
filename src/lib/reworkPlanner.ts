/** Bounded critique-rework planner: deterministic, max 2 attempts, targeted
 * fixes only. Replaces dead-end manual rework with an explicit plan the
 * generation lane can execute; never loops unbounded, never auto-approves. */
export interface ReworkInput { critiqueScore?: number; lintFailures: string[]; pacingFailed: boolean; hookWords?: number; attempt: number; }
export interface ReworkPlan { allowed: boolean; reason: string; fixes: string[]; nextAttempt: number; }
export const MAX_REWORK_ATTEMPTS = 2;
export function planRework(input: ReworkInput): ReworkPlan {
  if (input.attempt >= MAX_REWORK_ATTEMPTS) return { allowed: false, reason: `Rework limit reached (${MAX_REWORK_ATTEMPTS} attempts). A person must decide: edit manually or reject.`, fixes: [], nextAttempt: input.attempt };
  const fixes: string[] = [];
  if ((input.hookWords ?? 0) > 9) fixes.push('Shorten hook to 9 words or fewer.');
  for (const f of input.lintFailures.slice(0, 4)) fixes.push(`Fix lint: ${f}`);
  if (input.pacingFailed) fixes.push('Re-time scenes to the pacing band (computed durations, not generated).');
  if ((input.critiqueScore ?? 10) < 6) fixes.push('Address the lowest critique dimension only; keep passing scenes unchanged.');
  if (!fixes.length) return { allowed: false, reason: 'Nothing targeted to fix; manual decision needed.', fixes: [], nextAttempt: input.attempt };
  return { allowed: true, reason: `Attempt ${input.attempt + 1} of ${MAX_REWORK_ATTEMPTS}: targeted fixes only, then re-lint + re-critique + human approval.`, fixes, nextAttempt: input.attempt + 1 };
}
