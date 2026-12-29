/**
 * Distilled learned styles — the 62 Gemini-measured profiles from the
 * 30-niche distillation batches (8-9 Dec 2026), bundled with the app so Learn
 * from Video can offer them in the picker alongside styles the creator
 * learns themselves (which live in localStorage).
 *
 * Source of truth for the measurements is
 * knowledge-base/youtube/<category>/<videoId>.profile.json in the repo.
 * src/data/distilledProfiles.ts is a generated copy of those files (see its
 * header); this loader validates every entry with isLearnedEditingStyle and
 * drops anything invalid, so a corrupt profile can never reach the picker.
 *
 * 29 of the original 30 are present, plus 33 from the additional-60
 * batches (27 of those 60 remain queued for 10-11 Dec 2026). Andrew
 * Huberman's original health-wellness video is still missing: timeout,
 * HTTP 429, then HTTP 503 on 8 Dec 2026; health-wellness is n=1 from a
 * 35s Huberman short analysed 9 Dec 2026. No profile is invented.
 *
 * Batch 50A owner fix (batch49 hunt #2): the validated bundled
 * profiles are deep-frozen once at load and every list call returns
 * deep copies, so mutating a returned sourceLabel/patterns can no
 * longer corrupt the picker or later evaluations in-process.
 * LearnedEditingStyle carries no licence field, so the source
 * licence honesty note is exported as a constant below rather than
 * attached to each style (attaching an untyped field would leak
 * into localStorage saves of a picked style).
 */
import { DISTILLED_PROFILE_DATA } from '../data/distilledProfiles';
import {
  isLearnedEditingStyle,
  listLearnedStyles,
  type LearnedEditingStyle,
} from './videoLearning';

/**
 * Licence honesty for the bundled profiles: they carry measured
 * editing patterns only. The source videos' licence is not carried
 * or cleared here — never reuse source footage on the strength of
 * a distilled profile.
 */
export const DISTILLED_SOURCE_LICENCE_NOTE =
  'Source-video licence is not carried or cleared here — measured editing patterns only; do not reuse source footage.';

const deepCopy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

function deepFreeze<T>(v: T): T {
  if (v !== null && typeof v === 'object') {
    for (const child of Object.values(v as Record<string, unknown>)) deepFreeze(child);
    Object.freeze(v);
  }
  return v;
}

// Canonical bundled set: validated once, copied out of the generated
// data module, deep-frozen. Callers only ever receive deep copies.
const BUNDLED: readonly LearnedEditingStyle[] = deepFreeze(
  deepCopy(
    DISTILLED_PROFILE_DATA.filter((entry): entry is LearnedEditingStyle =>
      isLearnedEditingStyle(entry)
    ),
  ),
);

const DISTILLED_IDS = new Set(BUNDLED.map((s) => s.id));

/** All bundled distilled styles that pass validation, in label order (deep copies). */
export function listDistilledStyles(): LearnedEditingStyle[] {
  return deepCopy(BUNDLED) as LearnedEditingStyle[];
}

/** True for bundled distilled styles (not deletable from the Studio). */
export function isDistilledStyleId(id: string): boolean {
  return typeof id === 'string' && DISTILLED_IDS.has(id);
}

/**
 * Every style the Learn from Video picker should offer: the creator's own
 * localStorage styles first (newest first, as before), then the bundled
 * distilled styles that are not already saved locally. Existing
 * localStorage behaviour is unchanged. All entries are deep copies.
 */
export function listAllLearnedStyles(): LearnedEditingStyle[] {
  const local = deepCopy(listLearnedStyles());
  const localIds = new Set(local.map((s) => s.id));
  return [...local, ...listDistilledStyles().filter((s) => !localIds.has(s.id))];
}
