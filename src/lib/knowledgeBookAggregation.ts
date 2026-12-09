/**
 * Resume-safe aggregation of distilled profiles into per-niche evidence.
 *
 * Pure and deterministic: no network, no Gemini quota, no clock. Safe to
 * re-run after every distillation batch day (9/10/11 Dec 2026) — duplicate
 * profiles (same id or same sourceUrl, e.g. a batch re-run after a 429
 * stop) are counted once, so re-aggregation never inflates n.
 *
 * A niche is only eligible for a per-niche Knowledge Book entry at n>=3,
 * and even then the entry must say how many distinct creators the n
 * covers: on 8 Dec 2026 every n=3 niche was one master creator x3, which
 * is a creator pattern, not a niche-wide rule. See
 * docs/distillation/AGGREGATION_RUNBOOK_2026-12-09.md.
 */
import type { LearnedEditingStyle } from './videoLearning';

export interface NicheEvidence {
  niche: string;
  /** Distinct measured videos after de-duplication. */
  n: number;
  /** Distinct creators (sourceLabel prefix before ' — '). */
  creators: string[];
  videoIds: string[];
  medianAvgShotSec: number;
  minAvgShotSec: number;
  maxAvgShotSec: number;
  medianCutsPerMinute: number;
  minCutsPerMinute: number;
  maxCutsPerMinute: number;
  captionLessCount: number;
  /** Videos whose cuts/min disagrees with 60/avgShot by >25% (Gemini
   *  estimates; e.g. a single-take video measured as 0 cuts/min). Flagged,
   *  never silently corrected. */
  inconsistentVideoIds: string[];
  /** n>=3: may carry a per-niche entry, labelled with creator count. */
  eligibleForPerNicheEntry: boolean;
}

/**
 * Niche slug from a distilled profile id: learned-<niche>-<videoId>.
 * One historical exception: the first profile ever saved is
 * learned-khaby-gl5IyDR9s5U (creator slug, not niche slug); without this
 * alias comedy-sketch silently splits into n=2 plus a phantom niche.
 */
const NICHE_ID_ALIASES: Record<string, string> = {
  khaby: 'comedy-sketch',
};

export function nicheFromProfileId(id: string): string | null {
  const match = /^learned-(.+)-[A-Za-z0-9_-]{11}$/.exec(id);
  if (!match) return null;
  return NICHE_ID_ALIASES[match[1]] ?? match[1];
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function aggregateDistilledProfiles(
  profiles: LearnedEditingStyle[]
): NicheEvidence[] {
  const seenIds = new Set<string>();
  const seenUrls = new Set<string>();
  const byNiche = new Map<string, LearnedEditingStyle[]>();
  for (const profile of profiles) {
    const url = profile.sourceUrl ?? '';
    if (seenIds.has(profile.id) || (url !== '' && seenUrls.has(url))) continue;
    const niche = nicheFromProfileId(profile.id);
    if (!niche) continue;
    seenIds.add(profile.id);
    if (url !== '') seenUrls.add(url);
    byNiche.set(niche, [...(byNiche.get(niche) ?? []), profile]);
  }
  return [...byNiche.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([niche, group]) => {
      const shots = group.map((p) => p.patterns.avgShotLengthSec);
      const cuts = group.map((p) => p.patterns.cutsPerMinute);
      return {
        niche,
        n: group.length,
        creators: [
          ...new Set(
            group.map((p) => p.sourceLabel.split(' — ')[0] ?? p.sourceLabel)
          ),
        ],
        videoIds: group.map((p) => p.id.slice(-11)),
        medianAvgShotSec: median(shots),
        minAvgShotSec: Math.min(...shots),
        maxAvgShotSec: Math.max(...shots),
        medianCutsPerMinute: median(cuts),
        minCutsPerMinute: Math.min(...cuts),
        maxCutsPerMinute: Math.max(...cuts),
        captionLessCount: group.filter(
          (p) => p.patterns.captionStyle.trim() === ''
        ).length,
        inconsistentVideoIds: group
          .filter((p) => {
            const expected = 60 / p.patterns.avgShotLengthSec;
            return (
              p.patterns.avgShotLengthSec > 0 &&
              Math.abs(expected - p.patterns.cutsPerMinute) / expected > 0.25
            );
          })
          .map((p) => p.id.slice(-11)),
        eligibleForPerNicheEntry: group.length >= 3,
      };
    });
}
