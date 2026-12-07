export const VOICE_VOLUME_RATIO = 1.0;
export const MUSIC_DUCKED_GAIN = 0.08; // ~ -21.9 dB under 100% voice (within 20–26 dB / 5–10%)
export const MUSIC_SOLO_GAIN = 0.38;

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with',
  'by', 'from', 'as', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'this',
  'that', 'these', 'those', 'it', 'its', 'into', 'over', 'under', 'through', 'during',
  'scene', 'shot', 'clip', 'frame', 'close', 'closeup', 'close-up', 'wide', 'medium',
  'angle', 'view', 'shows', 'showing', 'looking', 'person', 'someone', 'camera',
  'cinematic', 'vertical', '9:16', 'b-roll', 'broll', 'background', 'visual', 'footage',
]);

/**
 * Extracts clean, focused stock search keywords (2–4 terms) from a scene's
 * visual description and optional reel title.
 */
export function extractVisualSearchKeywords(visualDescription?: string, reelTitle?: string): string {
  const combined = `${visualDescription ?? ''} ${reelTitle ?? ''}`
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ');

  const tokens = combined
    .split(/\s+/)
    .map((t) => t.replace(/^-+|-+$/g, ''))
    .filter((t) => t.length >= 3 && !STOP_WORDS.has(t) && !/^\d+$/.test(t));

  const unique: string[] = [];
  for (const tok of tokens) {
    if (!unique.includes(tok)) {
      unique.push(tok);
      if (unique.length >= 4) break;
    }
  }

  if (unique.length > 0) {
    return unique.join(' ');
  }

  const titleWords = (reelTitle ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w))
    .slice(0, 3);

  return titleWords.length > 0 ? titleWords.join(' ') : 'minimal city night';
}

/**
 * Normalizes any upstream licence metadata without blocking or rejecting unknown licences.
 * Always falls back to "licence unknown" when a licence cannot be determined.
 */
export function normalizeLicenceLabel(
  rawLicence?: string | null,
  licenseVersion?: string | null
): string {
  const cleaned = (rawLicence ?? '').trim();
  if (!cleaned) return 'licence unknown';
  const lower = cleaned.toLowerCase();
  if (lower === 'unknown' || lower === 'n/a' || lower === 'none') {
    return 'licence unknown';
  }
  if (lower === 'cc0') {
    return `CC0 ${licenseVersion?.trim() || '1.0'} (Public Domain)`;
  }
  if (lower === 'by') {
    return `CC-BY ${licenseVersion?.trim() || '4.0'}`;
  }
  if (lower === 'by-sa') {
    return `CC-BY-SA ${licenseVersion?.trim() || '4.0'}`;
  }
  if (lower === 'by-nc') {
    return `CC-BY-NC ${licenseVersion?.trim() || '4.0'}`;
  }
  if (lower === 'by-nd') {
    return `CC-BY-ND ${licenseVersion?.trim() || '4.0'}`;
  }
  if (lower === 'by-nc-sa') {
    return `CC-BY-NC-SA ${licenseVersion?.trim() || '4.0'}`;
  }
  if (lower === 'by-nc-nd') {
    return `CC-BY-NC-ND ${licenseVersion?.trim() || '4.0'}`;
  }
  if (lower === 'pdm') {
    return 'Public Domain Mark 1.0';
  }
  return licenseVersion && !cleaned.includes(licenseVersion)
    ? `${cleaned} ${licenseVersion}`.trim()
    : cleaned;
}

/**
 * Determines whether to auto-fetch a real Openverse music bed and which mood/query fits
 * the workspace Brand Kit, Auto Theme music directive, or topic prompt.
 */
export function inferMusicMoodFromRun(params: {
  focusPrompt?: string;
  workspaceMood?: string;
}): {
  shouldAttachMusic: boolean;
  mood: 'phonk' | 'cinematic' | 'lo-fi' | 'upbeat';
  searchQuery: string;
} {
  const promptLower = (params.focusPrompt ?? '').toLowerCase();

  const explicitlySilent =
    /\b(no music|without music|silence only|voice[\s-]only|music:\s*none|music rules:\s*none|disable music)\b/i.test(
      promptLower
    );
  if (explicitlySilent) {
    return {
      shouldAttachMusic: false,
      mood: 'cinematic',
      searchQuery: '',
    };
  }

  let mood: 'phonk' | 'cinematic' | 'lo-fi' | 'upbeat' = 'cinematic';
  const fallbackMood = (params.workspaceMood ?? 'cinematic').toLowerCase();
  if (
    fallbackMood === 'phonk' ||
    fallbackMood === 'cinematic' ||
    fallbackMood === 'lo-fi' ||
    fallbackMood === 'upbeat'
  ) {
    mood = fallbackMood;
  }

  if (/\b(phonk|aggressive|gym|drift)\b/i.test(promptLower)) {
    mood = 'phonk';
  } else if (/\b(lo-?fi|lofi|calm|chill|late[\s-]night|study|quiet)\b/i.test(promptLower)) {
    mood = 'lo-fi';
  } else if (/\b(upbeat|energetic|fast|pop|happy)\b/i.test(promptLower)) {
    mood = 'upbeat';
  } else if (
    /\b(cinematic|ambient|dramatic|tension|finance|money|documentary|inflation|savers?|saving|investing|economy)\b/i.test(
      promptLower
    )
  ) {
    mood = 'cinematic';
  }

  const queryMap: Record<typeof mood, string> = {
    phonk: 'phonk beat instrumental',
    cinematic: 'cinematic ambient instrumental',
    'lo-fi': 'lofi chill beat',
    upbeat: 'upbeat electronic instrumental',
  };

  return {
    shouldAttachMusic: true,
    mood,
    searchQuery: queryMap[mood],
  };
}

/**
 * Computes the ducked music gain ratio relative to 1.0 voice.
 * With voice present: 0.08 (~ -21.9 dB, within the 20–26 dB / 5–10% rule).
 */
export function computeMusicDuckingGain(hasVoice: boolean): number {
  return hasVoice ? MUSIC_DUCKED_GAIN : MUSIC_SOLO_GAIN;
}

/**
 * Checks if an asset URL or mime type represents a video clip (rather than a static image).
 */
export function isVideoMediaUrl(mediaUrl?: string | null, mimeType?: string | null): boolean {
  if (mimeType && mimeType.toLowerCase().startsWith('video/')) return true;
  if (!mediaUrl) return false;
  if (mediaUrl.startsWith('data:video/')) return true;
  const clean = mediaUrl.split('?')[0].toLowerCase();
  return /\.(mp4|webm|mov|m4v)$/.test(clean);
}

/**
 * Formats a concise human-readable provenance summary always surfacing source and licence.
 */
export function formatAssetSourceAndLicence(asset?: {
  source?: string;
  sourcePageUrl?: string;
  licence?: string;
  creatorCredit?: string;
}): string {
  if (!asset) return 'Source unknown · licence unknown';
  const source = asset.source?.trim() || 'Unknown source';
  const licence = asset.licence?.trim() || 'licence unknown';
  const credit = asset.creatorCredit?.trim();
  return credit ? `${source} · ${credit} · ${licence}` : `${source} · ${licence}`;
}
