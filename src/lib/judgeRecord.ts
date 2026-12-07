/** Scores are only comparable when the same judge model and prompt produced them. */
export interface JudgeIdentity {
  reviewerModel?: string;
  judgePromptHash?: string;
}

export const JUDGE_CHANGED_LABEL = 'judge changed — not comparable';
export const JUDGE_UNKNOWN_LABEL = 'judge not recorded — not comparable';

/** Returns null when the two scores can be compared. */
export function describeJudgeChange(current: JudgeIdentity, previous: JudgeIdentity): string | null {
  if (!current.reviewerModel || !current.judgePromptHash || !previous.reviewerModel || !previous.judgePromptHash) {
    return JUDGE_UNKNOWN_LABEL;
  }
  return current.reviewerModel === previous.reviewerModel && current.judgePromptHash === previous.judgePromptHash
    ? null
    : JUDGE_CHANGED_LABEL;
}
