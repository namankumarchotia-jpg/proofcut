/**
 * Distilled learned styles — the 47 Gemini-measured profiles from the
 * 30-niche distillation batches (8 Dec 2026), bundled with the app so Learn
 * from Video can offer them in the picker alongside styles the creator
 * learns themselves (which live in localStorage).
 *
 * Source of truth for the measurements is
 * knowledge-base/youtube/<category>/<videoId>.profile.json in the repo.
 * src/data/distilledProfiles.ts is a generated copy of those files (see its
 * header); this loader validates every entry with isLearnedEditingStyle and
 * drops anything invalid, so a corrupt profile can never reach the picker.
 *
 * 29 of the original 30 are present, plus 18 from the additional-60
 * batches (42 of those 60 remain queued). Andrew Huberman's original
 * health-wellness video is still missing: timeout, HTTP 429, then
 * HTTP 503 on 8 Dec 2026. No profile is invented for him.
 */
import { DISTILLED_PROFILE_DATA } from '../data/distilledProfiles';
import {
  isLearnedEditingStyle,
  listLearnedStyles,
  type LearnedEditingStyle,
} from './videoLearning';

/** All bundled distilled styles that pass validation, in label order. */
export function listDistilledStyles(): LearnedEditingStyle[] {
  return DISTILLED_PROFILE_DATA.filter((entry): entry is LearnedEditingStyle =>
    isLearnedEditingStyle(entry)
  );
}

const DISTILLED_IDS = new Set(listDistilledStyles().map((s) => s.id));

/** True for bundled distilled styles (not deletable from the Studio). */
export function isDistilledStyleId(id: string): boolean {
  return DISTILLED_IDS.has(id);
}

/**
 * Every style the Learn from Video picker should offer: the creator's own
 * localStorage styles first (newest first, as before), then the bundled
 * distilled styles that are not already saved locally. Existing
 * localStorage behaviour is unchanged.
 */
export function listAllLearnedStyles(): LearnedEditingStyle[] {
  const local = listLearnedStyles();
  const localIds = new Set(local.map((s) => s.id));
  return [...local, ...listDistilledStyles().filter((s) => !localIds.has(s.id))];
}
