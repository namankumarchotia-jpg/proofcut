/**
 * Home composer -> Create wizard topic hand-off (v4).
 *
 * The topic typed on Home is the creator's own words: it must arrive in
 * Create unchanged (only whitespace-normalised), stay editable there, and
 * survive picking/accepting a theme — a theme suggestion's topic must not
 * silently overwrite what the creator typed. Pure logic; the components
 * own the state.
 */

export const MAX_COMPOSER_TOPIC_CHARS = 240;

/** Trim + collapse whitespace + cap length. Never rewrites the words. */
export function normalizeComposerTopic(value: string | null | undefined): string {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_COMPOSER_TOPIC_CHARS);
}

export interface TopicWorkflowShape {
  runSettings: { sourceTopic: string } | null;
}

/**
 * Merge the held Create topic into a workflow that just gained run
 * settings (theme picked / Auto Theme accepted).
 *
 * - Held topic non-empty: it wins over the suggestion's topic.
 * - Held topic empty: the suggestion's topic stands (and the caller
 *   syncs it back into the editable field via effectiveCreateTopic).
 * - No run settings yet: state returned unchanged; the topic stays held
 *   in the wizard field until settings exist.
 */
export function mergeHeldTopicIntoWorkflow<T extends TopicWorkflowShape>(
  state: T,
  heldTopic: string | null | undefined,
): T {
  const topic = normalizeComposerTopic(heldTopic);
  if (!topic || !state.runSettings) return state;
  if (state.runSettings.sourceTopic === topic) return state;
  return {
    ...state,
    runSettings: { ...state.runSettings, sourceTopic: topic },
  };
}

/** The topic the wizard should show/generate with right now. */
export function effectiveCreateTopic(
  heldTopic: string | null | undefined,
  runSettingsTopic: string | null | undefined,
): string {
  return normalizeComposerTopic(heldTopic) || normalizeComposerTopic(runSettingsTopic);
}

export function hasCreateTopic(
  heldTopic: string | null | undefined,
  runSettingsTopic: string | null | undefined,
): boolean {
  return effectiveCreateTopic(heldTopic, runSettingsTopic).length > 0;
}
