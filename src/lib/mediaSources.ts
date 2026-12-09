/**
 * Media Source Hub logic (pure, deterministic).
 *
 * Four legal lanes for getting media into ProofCut:
 *  - Stock (Pixabay / Openverse / Pexels): licensed footage, usable.
 *  - YouTube URL: own or Creative Commons videos are recorded as
 *    "import pending" — this environment has no lawful free download
 *    mechanism, so ProofCut never fakes an import; the user supplies
 *    the file (their own export / CC download) via Upload to Reel.
 *    Someone else's non-CC video is style reference only, forever.
 *  - Instagram URL: own content arrives via upload; other creators'
 *    reels are reference links/notes only. No scraping, ever.
 *  - Meme templates: Knowledge Book formats with caption slots, or a
 *    template image the user uploads. Licence labelled, unknown
 *    unless verified.
 *
 * The rights-lane state machine is the guardrail: a reference-only
 * record can never transition to footage, in UI or on the server.
 */
import type {
  MediaAllowedUse,
  MediaSourcePlatform,
  MediaSourceRecord,
  RightsDeclaration,
} from '../types/studio';
import {
  checkCaptionVoiceMismatch,
  spellOutDigitsInVoiceover,
} from './generationQuality';

export type ClassifiedPlatform = 'youtube' | 'instagram' | 'other' | 'invalid';

export interface ClassifiedMediaUrl {
  platform: ClassifiedPlatform;
  /** YouTube video id or Instagram shortcode, when present. */
  mediaId: string | null;
  canonicalUrl: string | null;
  kind: 'watch' | 'shorts' | 'reel' | 'post' | 'tv' | 'other' | null;
}

const YT_ID = /^[A-Za-z0-9_-]{6,20}$/;

export function classifyMediaUrl(raw: string): ClassifiedMediaUrl {
  const invalid: ClassifiedMediaUrl = {
    platform: 'invalid',
    mediaId: null,
    canonicalUrl: null,
    kind: null,
  };
  let url: URL;
  try {
    url = new URL((raw || '').trim());
  } catch {
    return invalid;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return invalid;
  const host = url.hostname.toLowerCase().replace(/^(www\.|m\.)/, '');
  const parts = url.pathname.split('/').filter(Boolean);

  if (host === 'youtu.be') {
    const id = parts[0] ?? '';
    if (!YT_ID.test(id)) return { platform: 'youtube', mediaId: null, canonicalUrl: null, kind: 'other' };
    return {
      platform: 'youtube',
      mediaId: id,
      canonicalUrl: `https://www.youtube.com/watch?v=${id}`,
      kind: 'watch',
    };
  }
  if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (parts[0] === 'watch') {
      const id = url.searchParams.get('v') ?? '';
      if (!YT_ID.test(id)) return { platform: 'youtube', mediaId: null, canonicalUrl: null, kind: 'watch' };
      return { platform: 'youtube', mediaId: id, canonicalUrl: `https://www.youtube.com/watch?v=${id}`, kind: 'watch' };
    }
    if (['shorts', 'embed', 'live', 'v'].includes(parts[0] ?? '')) {
      const id = parts[1] ?? '';
      const kind = parts[0] === 'shorts' ? 'shorts' : 'watch';
      if (!YT_ID.test(id)) return { platform: 'youtube', mediaId: null, canonicalUrl: null, kind };
      return {
        platform: 'youtube',
        mediaId: id,
        canonicalUrl:
          kind === 'shorts'
            ? `https://www.youtube.com/shorts/${id}`
            : `https://www.youtube.com/watch?v=${id}`,
        kind,
      };
    }
    return { platform: 'youtube', mediaId: null, canonicalUrl: null, kind: 'other' };
  }
  if (host === 'instagram.com') {
    const kindMap: Record<string, ClassifiedMediaUrl['kind']> = {
      reel: 'reel',
      reels: 'reel',
      p: 'post',
      tv: 'tv',
    };
    const kind = kindMap[parts[0] ?? ''] ?? null;
    const code = parts[1] ?? '';
    if (!kind || !/^[A-Za-z0-9_-]{5,30}$/.test(code)) {
      return { platform: 'instagram', mediaId: null, canonicalUrl: null, kind: 'other' };
    }
    const segment = kind === 'reel' ? 'reel' : kind === 'post' ? 'p' : 'tv';
    return {
      platform: 'instagram',
      mediaId: code,
      canonicalUrl: `https://www.instagram.com/${segment}/${code}/`,
      kind,
    };
  }
  return { platform: 'other', mediaId: null, canonicalUrl: url.toString(), kind: 'other' };
}

export interface RightsLane {
  allowedUse: MediaAllowedUse;
  status: MediaSourceRecord['status'];
  /** True only when this record itself may be used as footage now. */
  canUseAsFootageNow: boolean;
  /** True when a lawful path to footage exists (supply the file). */
  canBecomeFootage: boolean;
  nextStep: string;
  notes: string[];
}

/**
 * The rights-lane state machine. Declaration is required for URL lanes;
 * there is deliberately no transition from reference_only to footage.
 */
export function resolveRightsLane(
  platform: MediaSourcePlatform,
  declaration: RightsDeclaration
): RightsLane {
  if (platform === 'stock') {
    return {
      allowedUse: 'footage',
      status: 'ready',
      canUseAsFootageNow: true,
      canBecomeFootage: true,
      nextStep: 'Save to materials or build an Upload to Reel draft from this clip.',
      notes: ['Licensed stock; licence and attribution are recorded on the asset.'],
    };
  }
  if (platform === 'youtube') {
    if (declaration === 'own' || declaration === 'creative_commons') {
      return {
        allowedUse: 'footage_import_pending',
        status: 'import_pending',
        canUseAsFootageNow: false,
        canBecomeFootage: true,
        nextStep:
          'ProofCut cannot download from YouTube in this environment. Download your own export (or the CC file) and drop it into Upload to Reel — this record keeps the segment and licence note attached.',
        notes: [
          declaration === 'own'
            ? 'Declared as your own video; rights asserted by you, not verified by ProofCut.'
            : 'Declared Creative Commons; keep the CC attribution with the reel.',
          'No download was performed or faked.',
        ],
      };
    }
    return {
      allowedUse: 'reference_only',
      status: 'reference_only',
      canUseAsFootageNow: false,
      canBecomeFootage: false,
      nextStep:
        'Use Learn from Video in Studio to study its editing style. The footage itself is never reused.',
      notes: ['Reference only: another creator\u2019s video, no footage reuse.'],
    };
  }
  if (platform === 'instagram') {
    if (declaration === 'own') {
      return {
        allowedUse: 'upload_required',
        status: 'upload_required',
        canUseAsFootageNow: false,
        canBecomeFootage: true,
        nextStep:
          'ProofCut does not scrape Instagram, even for your own reels. Upload the original file in Upload to Reel.',
        notes: ['Declared as your own reel; rights asserted by you, not verified.'],
      };
    }
    return {
      allowedUse: 'reference_only',
      status: 'reference_only',
      canUseAsFootageNow: false,
      canBecomeFootage: false,
      nextStep: 'Keep it as a style-reference link/note only. Never scraped, never reused as footage.',
      notes: ['Reference only: another creator\u2019s reel.'],
    };
  }
  if (platform === 'excerpt') {
    return {
      allowedUse: 'excerpt_pending_attestation',
      status: 'pending_attestation',
      canUseAsFootageNow: false,
      canBecomeFootage: true,
      nextStep:
        'Upload an excerpt you already have, name the source, add your own transformative commentary, and attest that you have checked the rights/harm yourself. ProofCut never downloads or bundles third-party clips.',
      notes: [
        'Third-party excerpt — rights not verified, user-attested fair use.',
        'Keep excerpts short and clearly transformative (meme, commentary or criticism).',
      ],
    };
  }
  // meme_template
  return {
    allowedUse: 'upload_required',
    status: 'upload_required',
    canUseAsFootageNow: false,
    canBecomeFootage: true,
    nextStep: 'Upload your own template image to turn this format into a reel draft.',
    notes: ['Template format only until you supply an image you have rights to use.'],
  };
}

/** Server- and UI-side guard: may this record be used as footage now? */
export function assertCanUseAsFootage(
  record: Pick<MediaSourceRecord, 'allowedUse' | 'status' | 'platform'>
): { ok: boolean; error?: string } {
  if (record.allowedUse === 'reference_only' || record.status === 'reference_only') {
    return {
      ok: false,
      error:
        'This source is reference-only. Another creator\u2019s footage can never become reel footage in ProofCut — use it for style learning instead.',
    };
  }
  if (record.status === 'import_pending') {
    return {
      ok: false,
      error:
        'Import is pending: ProofCut cannot download this video here. Supply the file via Upload to Reel first.',
    };
  }
  if (record.status === 'pending_attestation' || record.allowedUse === 'excerpt_pending_attestation') {
    return {
      ok: false,
      error:
        'This excerpt is waiting on your attestation and transformative commentary before it can be used.',
    };
  }
  if (record.status === 'upload_required') {
    return {
      ok: false,
      error: 'Upload the original file in Upload to Reel first; a link alone is not footage.',
    };
  }
  if (record.allowedUse !== 'footage' || record.status !== 'ready') {
    return { ok: false, error: 'This source is not ready to use as footage.' };
  }
  return { ok: true };
}

export function validateSegment(
  startSec: unknown,
  endSec: unknown
): { ok: boolean; startSec?: number; endSec?: number; error?: string } {
  const hasStart = startSec !== undefined && startSec !== null && startSec !== '';
  const hasEnd = endSec !== undefined && endSec !== null && endSec !== '';
  if (!hasStart && !hasEnd) return { ok: true };
  const start = Number(startSec);
  const end = Number(endSec);
  if (!hasStart || !hasEnd || !Number.isFinite(start) || !Number.isFinite(end)) {
    return { ok: false, error: 'Segment needs both a start and an end, in seconds.' };
  }
  if (start < 0 || end <= start) {
    return { ok: false, error: 'Segment end must be after its start (seconds, start at or after 0).' };
  }
  if (end - start > 600) {
    return { ok: false, error: 'Segment is longer than 10 minutes; pick a tighter moment.' };
  }
  return { ok: true, startSec: Math.round(start * 100) / 100, endSec: Math.round(end * 100) / 100 };
}

export interface LicenceRecord {
  licence: string;
  licenceVerified: boolean;
  attribution: string;
}

/** Licence text is never upgraded beyond what the source supports. */
export function buildLicenceRecord(input: {
  provider: string;
  creatorCredit?: string;
  licence?: string;
  sourcePageUrl?: string;
  verified?: boolean;
}): LicenceRecord {
  const creator = (input.creatorCredit || '').trim() || 'Unknown creator';
  const licence = (input.licence || '').trim() || 'licence unknown';
  const verified = input.verified === true && licence !== 'licence unknown';
  const attribution =
    `${creator} via ${input.provider}` +
    (input.sourcePageUrl ? ` (${input.sourcePageUrl})` : '') +
    ` — ${licence}${verified ? '' : ' (not verified by ProofCut)'}`;
  return { licence, licenceVerified: verified, attribution };
}

export interface StockResultInput {
  id: string;
  title: string;
  mediaUrl: string;
  sourcePageUrl: string;
  creatorCredit: string;
  provider: string;
  mediaType: 'video' | 'image';
  licence: string;
  tags: string[];
}

export interface StockHubResult extends StockResultInput {
  platform: 'stock';
  allowedUse: 'footage';
  licenceVerified: boolean;
  attribution: string;
}

const VERIFIED_STOCK_PROVIDERS = new Set(['Pixabay Video', 'Pixabay Photo', 'Pexels Video', 'Pexels Photo']);

export function normalizeStockResult(candidate: StockResultInput): StockHubResult {
  const verified = VERIFIED_STOCK_PROVIDERS.has(candidate.provider);
  const record = buildLicenceRecord({
    provider: candidate.provider,
    creatorCredit: candidate.creatorCredit,
    licence: candidate.licence,
    sourcePageUrl: candidate.sourcePageUrl,
    verified,
  });
  return {
    ...candidate,
    title: (candidate.title || 'Stock media').trim().slice(0, 140),
    tags: (candidate.tags ?? []).slice(0, 8),
    platform: 'stock',
    allowedUse: 'footage',
    licence: record.licence,
    licenceVerified: record.licenceVerified,
    attribution: record.attribution,
  };
}

// ── Meme templates ──────────────────────────────────────────────────────────

export interface MemeTemplateOption {
  id: string;
  name: string;
  category: string;
  whatItDoes: string;
  whenToUseIt: string;
  licence: string;
  licenceVerified: boolean;
  searchKeywords: string;
  topSlotLabel: string;
  bottomSlotLabel: string;
}

interface KnowledgeEntryLike {
  id: string;
  name: string;
  entryType: string;
  category?: string;
  whatItDoes?: string;
  whenToUseIt?: string;
  licence?: string;
  searchKeywords?: string;
}

export function buildMemeTemplateOptions(entries: KnowledgeEntryLike[]): MemeTemplateOption[] {
  return entries
    .filter((e) => e.entryType === 'meme_template')
    .map((e) => {
      const licence = (e.licence || '').trim() || 'licence unknown';
      return {
        id: e.id,
        name: e.name,
        category: e.category || 'Meme format',
        whatItDoes: e.whatItDoes || '',
        whenToUseIt: e.whenToUseIt || '',
        licence,
        // Knowledge Book licence notes are references, not clearance.
        licenceVerified: false,
        searchKeywords: e.searchKeywords || '',
        topSlotLabel: 'Top text (the setup)',
        bottomSlotLabel: 'Bottom text (the punchline)',
      };
    });
}

export interface MemeCaptionResult {
  topCaption: string;
  bottomCaption: string;
  voiceoverLine: string;
  issues: string[];
  lintPassed: boolean;
}

/**
 * Applies top/bottom meme captions through the caption/voice guard:
 * voiceover is a distinct spoken line with digits spelled out, never
 * the on-screen text read aloud.
 */
export function applyMemeCaptions(input: {
  templateName: string;
  topText: string;
  bottomText: string;
}): MemeCaptionResult {
  const topCaption = (input.topText || '').replace(/\s+/g, ' ').trim().slice(0, 90);
  const bottomCaption = (input.bottomText || '').replace(/\s+/g, ' ').trim().slice(0, 90);
  const issues: string[] = [];
  if (!topCaption) issues.push('Top text is empty — a meme needs its setup line.');
  if (!bottomCaption) issues.push('Bottom text is empty — a meme needs its punchline.');
  if (topCaption.split(/\s+/).filter(Boolean).length > 12) {
    issues.push('Top text is over 12 words; meme text must read at a glance.');
  }
  if (bottomCaption.split(/\s+/).filter(Boolean).length > 12) {
    issues.push('Bottom text is over 12 words; meme text must read at a glance.');
  }
  const voiceoverLine = spellOutDigitsInVoiceover(
    `Wait for the second half of this one`
  ).text;
  for (const caption of [topCaption, bottomCaption]) {
    if (!caption) continue;
    for (const issue of checkCaptionVoiceMismatch(caption, voiceoverLine)) {
      issues.push(issue.reason);
    }
  }
  return {
    topCaption,
    bottomCaption,
    voiceoverLine,
    issues,
    lintPassed: issues.length === 0,
  };
}

export const EXCERPT_LICENCE_LABEL =
  'third-party excerpt — rights not verified, user-attested fair use';
/** Guidance only, not a legal threshold: warn beyond this length. */
export const EXCERPT_WARN_SEC = 15;

export interface ExcerptValidation {
  ok: boolean;
  errors: string[];
  warnings: string[];
}

/**
 * Meme/commentary excerpt lane: the user supplies a clip they already
 * have (anime/movie scene, creator meme moment). ProofCut provides no
 * downloader and no clip library. Source + link, purpose, the user's
 * own transformative commentary, and an explicit attestation that the
 * user checked rights/harm themselves are all required before a draft
 * can be built; approval remains a human gate, auto-publish off.
 */
export function validateExcerpt(input: {
  sourceName: string;
  sourceUrl: string;
  purpose: string;
  commentary: string;
  attested: boolean;
  durationSec?: number | null;
}): ExcerptValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!(input.sourceName || '').trim()) {
    errors.push('Name the source (show, film, or creator) for attribution.');
  }
  const classified = classifyMediaUrl(input.sourceUrl || '');
  if (classified.platform === 'invalid' || !(input.sourceUrl || '').trim()) {
    errors.push('Add a source link (where the excerpt comes from) for attribution.');
  }
  if (!['meme', 'commentary', 'criticism'].includes(input.purpose)) {
    errors.push('Pick a purpose: meme, commentary, or criticism.');
  }
  const commentary = (input.commentary || '').trim();
  if (commentary.length < 20) {
    errors.push(
      'Add your own transformative commentary/caption (at least a short sentence) — a bare re-upload is not a meme or commentary.'
    );
  }
  if (!input.attested) {
    errors.push(
      'Tick the attestation: you have checked the rights and harmfulness yourself and take responsibility for using this excerpt.'
    );
  }
  if (
    input.durationSec != null &&
    Number.isFinite(input.durationSec) &&
    input.durationSec > EXCERPT_WARN_SEC
  ) {
    warnings.push(
      `Excerpt is ${Math.round(input.durationSec)}s — longer than the ${EXCERPT_WARN_SEC}s guidance. Shorter, clearly transformative excerpts are safer; you verify this yourself.`
    );
  }
  return { ok: errors.length === 0, errors, warnings };
}

// ── Stock candidate origin (licence-laundering guard) ───────────────

/**
 * A stock import's licence is derived from the provider name, so the
 * provider claim must match where the media actually comes from.
 * Without this, any https URL could be labelled "Pixabay Video" and
 * recorded as verified free-commercial-use footage. Pixabay/Pexels
 * media and source pages must be on those providers' own hosts.
 * Openverse aggregates third-party hosts, so its licence stays
 * unverified and commercial use is only asserted for plain CC0/CC-BY
 * labels (never NC/ND variants, never "licence unknown").
 */
const STOCK_PROVIDER_HOSTS: Record<string, { media: string[]; page: string[] }> = {
  'Pixabay Video': { media: ['cdn.pixabay.com'], page: ['pixabay.com'] },
  'Pixabay Photo': { media: ['cdn.pixabay.com'], page: ['pixabay.com'] },
  'Pexels Video': { media: ['videos.pexels.com', 'images.pexels.com'], page: ['pexels.com'] },
  'Pexels Photo': { media: ['images.pexels.com', 'videos.pexels.com'], page: ['pexels.com'] },
};

function hostMatches(hostname: string, allowed: string[]): boolean {
  const host = hostname.toLowerCase().replace(/^www\./, '');
  return allowed.some((a) => host === a || host.endsWith(`.${a}`));
}

export function validateStockCandidateOrigin(input: {
  provider: string;
  mediaUrl: string;
  sourcePageUrl?: string;
  licence?: string;
}): { ok: boolean; error?: string; commercialAllowed: boolean } {
  let media: URL;
  try {
    media = new URL(input.mediaUrl);
  } catch {
    return { ok: false, error: 'That stock result has no usable media URL.', commercialAllowed: false };
  }
  if (media.protocol !== 'https:') {
    return { ok: false, error: 'Stock media must come over https.', commercialAllowed: false };
  }
  const hosts = STOCK_PROVIDER_HOSTS[input.provider];
  if (hosts) {
    if (!hostMatches(media.hostname, hosts.media)) {
      return {
        ok: false,
        error: `This media URL is not hosted by ${input.provider.split(' ')[0]}, so it cannot be recorded under that provider's licence. Pick a result from stock search.`,
        commercialAllowed: false,
      };
    }
    if (input.sourcePageUrl) {
      let page: URL | null = null;
      try {
        page = new URL(input.sourcePageUrl);
      } catch {
        page = null;
      }
      if (!page || !hostMatches(page.hostname, hosts.page)) {
        return {
          ok: false,
          error: `The source page is not on ${input.provider.split(' ')[0]}, so the licence cannot be verified against it. Pick a result from stock search.`,
          commercialAllowed: false,
        };
      }
    }
    return { ok: true, commercialAllowed: true };
  }
  if (input.provider === 'Openverse Image') {
    const licence = (input.licence || '').trim().toLowerCase();
    const commercialAllowed =
      /\bcc0\b/.test(licence) ||
      (/\bcc[-\s]?by\b/.test(licence) && !/\b(nc|nd|non[-\s]?commercial|no[-\s]?derivatives)\b/.test(licence));
    return { ok: true, commercialAllowed };
  }
  return { ok: false, error: 'Pick a result from stock search first.', commercialAllowed: false };
}
