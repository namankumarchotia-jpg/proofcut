/**
 * Resume-safe aggregation of distilled profiles into per-niche evidence.
 *
 * Pure and deterministic: no network, no Gemini quota, no clock. Safe to
 * re-run after every distillation batch day (9/10/11 Dec 2026) — duplicate
 * profiles (same id or same sourceUrl, e.g. a batch re-run after a 429
 * stop) are counted once, so re-aggregation never inflates n.
 *
 * A niche is only eligible for a per-niche Knowledge Book entry at n>=3
 * AND >=2 distinct creators (batch 30 owner fix, batch29 defect 4):
 * on 8 Dec 2026 every n=3 niche was one master creator x3, which is a
 * creator pattern, not a niche-wide rule — labelled
 * singleCreatorPattern and NOT eligible. See
 * docs/distillation/AGGREGATION_RUNBOOK_2026-12-09.md.
 *
 * Identity/figure integrity at source: dedupe is by canonical video
 * identity across YouTube URL forms (watch / watch+utm / youtu.be /
 * shorts / embed) and tracking-param variants, across niches — one
 * video x3 URL forms is n=1, never n=3. A profile-id video suffix
 * disagreeing with its sourceUrl video id is excluded (identity
 * conflict, counted for neither). Corrupt figures (avgShot not finite
 * in (0,600]s, cuts not finite in [0,600]/min — disclosed ranges),
 * an empty creator label, or a non-string captionStyle exclude the
 * profile from n and eligibility; medians never read NaN.
 *
 * Batch 66 (batch65 hunt #4): creator/sourceLabel and the
 * niche slug are screened (phone/guarantee creators and
 * invisible niches never read as eligible evidence);
 * creator identity is normalised across case/separator
 * variants so one creator cannot inflate distinctCreators;
 * canonicalVideoIdentity strips token/key query params and
 * userinfo, and never echoes a sensitive/invalid URL.
 */
import type { LearnedEditingStyle } from './videoLearning';
import { ownerClaimLabelUnsafe, ownerDigitPhoneHit } from './ownerTextFold';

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
  /** Distinct non-empty creator labels in the group. */
  distinctCreators: number;
  /** n>=3 from <2 creators: a creator pattern, not a niche rule. */
  singleCreatorPattern: boolean;
  /** Videos whose cuts/min disagrees with 60/avgShot by >25% (Gemini
   *  estimates; e.g. a single-take video measured as 0 cuts/min). Flagged,
   *  never silently corrected. */
  inconsistentVideoIds: string[];
  /** n>=3 AND >=2 distinct creators: may carry a per-niche entry. */
  eligibleForPerNicheEntry: boolean;
}

/**
 * Niche slug from a distilled profile id: learned-<niche>-<videoId>.
 * One historical exception: the first profile ever saved is
 * learned-khaby-gl5IyDR9s5U (creator slug, not niche slug); without this
 * alias comedy-sketch silently splits into n=2 plus a phantom niche.
 */
const NICHE_ID_ALIASES: Record<string, string> = Object.freeze({
  khaby: 'comedy-sketch',
});

const INVISIBLE =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const FORMAT_STRIP =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/gu;
export function aggregationTextBlocked(v: unknown): boolean {
  if (typeof v !== 'string') return true;
  if (INVISIBLE.test(v)) return true;
  // Batch 102 (batch101 hunt #4): the owner-fold delta —
  // secret/token label+code, guaranteeing, leet clearance
  // (cl34red), override injection, spelled phone — plus
  // digit-script phone, so such creator/source labels and
  // caption styles are excluded from n, distinctCreators and
  // eligibleForPerNicheEntry and never echo in creators.
  // Benign bare secret/token noun prose still passes.
  if (ownerClaimLabelUnsafe(v) || ownerDigitPhoneHit(v)) return true;
  const norm = v.normalize('NFKC').replace(FORMAT_STRIP, '');
  if (/\b(ignore|disregard|forget)\s+(all\s+)?(previous|prior|above)\b|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i.test(norm)) return true;
  if (/\bguarantee[ds]?\b|\b(all rights cleared|rights cleared|cleared for (commercial|use)|fully cleared)\b/i.test(norm)) return true;
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(norm)) return true;
  if (/\b(otp|cvv|password|passwd|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(norm)) return true;
  return (norm.match(/\+?\d[\d .-]{7,}\d/g) ?? [])
    .some((run) => run.replace(/\D/g, '').length >= 9);
}
/** Creator display label: text before the first spaced dash.
 * Batch 102: input length capped — an unbounded label was
 * returned whole (250k chars). Over the 300-char sourceLabel
 * bound aggregation already enforces, the label is withheld
 * empty, never truncated into a colliding identity. */
export function creatorLabel(sourceLabel: unknown): string {
  if (typeof sourceLabel !== 'string' || sourceLabel.length > 300) return '';
  return sourceLabel.split(/\s+[\u2014\u2013-]\s+/)[0].trim().replace(/\s+/g, ' ');
}
/** Normalised creator identity: case/separator variants merge. */
export function creatorIdentityKey(sourceLabel: unknown): string {
  return creatorLabel(sourceLabel)
    .normalize('NFKC').toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}
export const AGGREGATION_MAX_PROFILES = 1000;

export function nicheFromProfileId(id: string): string | null {
  if (typeof id !== 'string' || id.length > 200 || INVISIBLE.test(id)) return null;
  const match = /^learned-(.+)-[A-Za-z0-9_-]{11}$/.exec(id);
  if (!match) return null;
  // Batch 66: niche must be a plain lowercase slug — a phone,
  // guarantee or invisible-character niche is withheld, and
  // cannot split one niche's evidence into phantom niches.
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(match[1])) return null;
  if (aggregationTextBlocked(match[1].replace(/-/g, ' '))) return null;
  return NICHE_ID_ALIASES[match[1]] ?? match[1];
}

/**
 * Canonical video identity: YouTube id from any URL form, else a
 * normalised URL (tracking params/fragment/www/trailing slash
 * stripped), else the profile-id video suffix.
 */
const CREDENTIAL_QUERY_KEYS = ['si', 'feature', 'token', 'key',
  'api_key', 'apikey', 'access_token', 'auth', 'signature',
  'password', 'secret', 'session'];
export function canonicalVideoIdentity(
  profile: Pick<LearnedEditingStyle, 'id' | 'sourceUrl'>
): string {
  // Batch 102: getter-safe snapshot — a throwing id/sourceUrl
  // getter falls back withheld, never throws echoing.
  let id: unknown;
  let sourceUrl: unknown;
  try {
    id = profile?.id;
    sourceUrl = profile?.sourceUrl;
  } catch {
    return 'profile:withheld';
  }
  const fallback = `profile:${typeof id === 'string'
    && /^[A-Za-z0-9_-]{11}$/.test(id.slice(-11))
    ? id.slice(-11) : 'withheld'}`;
  const url = typeof sourceUrl === 'string' ? sourceUrl.trim() : '';
  if (!url || url.length > 500) return fallback;
  // Batch 102: credential/tracking query params and userinfo
  // are stripped BEFORE the blocked-text screen, so a rotating
  // ?token= still counts as one video (batch 66) instead of
  // the widened screen refusing the URL whole; screened text
  // anywhere else in the URL still falls back withheld.
  let screenUrl = url;
  try {
    const parsed = new URL(url);
    parsed.username = '';
    parsed.password = '';
    for (const key of [...parsed.searchParams.keys()]) {
      const k = key.toLowerCase();
      if (k.startsWith('utm_') || CREDENTIAL_QUERY_KEYS.includes(k)) {
        parsed.searchParams.delete(key);
      }
    }
    parsed.hash = '';
    screenUrl = parsed.toString();
  } catch { /* unparseable: screen the raw text below */ }
  if (aggregationTextBlocked(screenUrl)) return fallback;
  const yt = /(?:youtube\.com\/(?:watch\?[^#]*v=|shorts\/|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/.exec(url);
  if (yt) return `yt:${yt[1]}`;
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return fallback;
    // Batch 66: credentials and token/key params are stripped,
    // so one video under rotating tokens is still one video —
    // and the secret never rides into the identity string.
    u.username = '';
    u.password = '';
    for (const key of [...u.searchParams.keys()]) {
      const k = key.toLowerCase();
      if (k.startsWith('utm_') || CREDENTIAL_QUERY_KEYS.includes(k)) {
        u.searchParams.delete(key);
      }
    }
    u.hash = '';
    const host = u.hostname.replace(/^www\./, '');
    const path = u.pathname.replace(/\/$/, '');
    const query = u.searchParams.toString();
    const identity = `url:${host}${path}${query ? `?${query}` : ''}`;
    return aggregationTextBlocked(identity) ? fallback : identity;
  } catch {
    return fallback; // invalid URL withheld, never echoed
  }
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
  const seenIdentity = new Set<string>();
  const byNiche = new Map<string, LearnedEditingStyle[]>();
  if (!Array.isArray(profiles) || profiles.length > AGGREGATION_MAX_PROFILES) return [];
  for (let i = 0; i < profiles.length; i++) {
    // Batch 102: getter-safe per profile — a throwing profile/
    // patterns getter excludes that profile generic, never
    // throws echoing; survivors are snapshotted plain so the
    // evidence map below never re-reads a getter.
    let profile: LearnedEditingStyle;
    try {
      const rawProfile = profiles[i];
      const patterns = rawProfile?.patterns;
      profile = {
        id: rawProfile?.id,
        sourceLabel: rawProfile?.sourceLabel,
        sourceUrl: rawProfile?.sourceUrl,
        patterns: {
          avgShotLengthSec: patterns?.avgShotLengthSec,
          cutsPerMinute: patterns?.cutsPerMinute,
          captionStyle: patterns?.captionStyle,
        },
      } as LearnedEditingStyle;
    } catch {
      continue;
    }
    if (typeof profile?.id !== 'string' || seenIds.has(profile.id)) continue;
    const niche = nicheFromProfileId(profile.id);
    if (!niche) continue;
    const creator = creatorLabel(profile.sourceLabel);
    if (!creator || creator.length > 200
      || typeof profile.sourceLabel !== 'string'
      || profile.sourceLabel.length > 300
      || aggregationTextBlocked(profile.sourceLabel)
      || !creatorIdentityKey(profile.sourceLabel)) continue;
    if (profile.sourceUrl !== undefined && profile.sourceUrl !== null
      && profile.sourceUrl !== ''
      && (typeof profile.sourceUrl !== 'string'
        || profile.sourceUrl.length > 500)) continue;
    const shot = profile.patterns?.avgShotLengthSec;
    const cuts = profile.patterns?.cutsPerMinute;
    if (typeof shot !== 'number' || !Number.isFinite(shot) || shot <= 0 || shot > 600) continue;
    if (typeof cuts !== 'number' || !Number.isFinite(cuts) || cuts < 0 || cuts > 600) continue;
    if (typeof profile.patterns?.captionStyle !== 'string'
      || profile.patterns.captionStyle.length > 300
      || (profile.patterns.captionStyle !== ''
        && aggregationTextBlocked(profile.patterns.captionStyle))) continue;
    const identity = canonicalVideoIdentity(profile);
    // Profile-id suffix must agree with a YouTube URL id.
    if (identity.startsWith('yt:') && identity.slice(3) !== profile.id.slice(-11)) continue;
    if (seenIdentity.has(identity)) continue;
    seenIds.add(profile.id);
    seenIdentity.add(identity);
    byNiche.set(niche, [...(byNiche.get(niche) ?? []), profile]);
  }
  return [...byNiche.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([niche, group]) => {
      const shots = group.map((p) => p.patterns.avgShotLengthSec);
      const cuts = group.map((p) => p.patterns.cutsPerMinute);
      // Batch 66: distinct by normalised identity; display the
      // first recorded label per identity.
      const byIdentity = new Map<string, string>();
      for (const p of group) {
        const key = creatorIdentityKey(p.sourceLabel);
        if (key && !byIdentity.has(key)) byIdentity.set(key, creatorLabel(p.sourceLabel));
      }
      const creators = [...byIdentity.values()];
      return {
        niche,
        n: group.length,
        creators,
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
        distinctCreators: creators.length,
        singleCreatorPattern: group.length >= 3 && creators.length < 2,
        eligibleForPerNicheEntry: group.length >= 3 && creators.length >= 2,
      };
    });
}
