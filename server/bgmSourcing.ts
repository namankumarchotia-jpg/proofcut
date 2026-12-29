/**
 * BGM sourcing — real licensed music for reels (batch 3, lane B).
 *
 * Source: Openverse Audio (https://api.openverse.org/v1/audio/), keyless.
 * Live shape verified 2026-12-12 with a real query: results[] carry
 * id, title, creator, creator_url, license (e.g. "by"), license_version,
 * license_url, foreign_landing_url (source page), url (direct file),
 * provider/source, category ("music" or null), genres[], tags[{name}],
 * filetype ("mp3" / Jamendo "mp32"), duration (MILLISECONDS), attribution.
 * The `license=cc0,by,by-sa` query filter was also verified live.
 *
 * Licence honesty (non-negotiable):
 * - Every candidate records licence label + licence_url + creator +
 *   source page + the API's attribution string. Nothing is upgraded.
 * - Agency/commercial mode filters NC, ND, unknown and unrecognised
 *   licences at sourcing time (licenceRules.licenceUsableForMode), both
 *   via the API `license=` filter and again locally on every result —
 *   the API filter is a hint, the local check is the gate.
 * - Personal mode keeps NC/ND candidates (recorded honestly; personal
 *   mode warns + attests at export) but still ranks CC0/CC-BY first.
 * - No AI music is generated here and nothing AI-made is ever labelled
 *   licensed. When nothing usable is found/downloadable this returns an
 *   honest null + reason instead of a placeholder track.
 *
 * Caching follows stockMedia.ts: files land under
 * data/creators/<creatorId>/audio/ and are recorded with mediaUrl
 * /api/creators/<creatorId>/audio/<file>, which resolveMediaPath /
 * localAssetFileExists already resolve. The coordinator persists the
 * returned AssetProvenance into workspace.materials and sets
 * run.licensedMusicAssetId; render then mixes it ducked under voice.
 */
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import type { AssetProvenance } from '../src/types/studio';
import { isSafeRemoteMediaUrl } from '../src/lib/audioProcessing';
import { normalizeLicenceLabel } from '../src/lib/mediaSourcing';
import {
  commercialAllowedForLicence,
  licenceUsableForMode,
  type LicenceUseMode,
} from '../src/lib/licenceRules';
import type { ReelMood } from '../src/lib/reelRecipe';
import { BGM_SOURCING_CAP_MS } from './jobDeadline';
import { fetchSearchApi } from './searchApiFetch';
import { fetchPinnedDownload } from './pinnedDownloadFetch';
import type { DnsResolver, PinnedConnector } from './dnsPin';
import { isScreenedText, safeScreenedText } from './ffmpegAnalysis';
import {
  analyzeBgmFile,
  bgmAudioMoodFit,
  MOOD_TEMPO_BANDS,
  type BgmAudioAnalysis,
} from './bgmAnalysis';

export type { LicenceUseMode };

const DEFAULT_DATA_ROOT = path.resolve(process.cwd(), 'data', 'creators');
/**
 * Batch 84 owner fix (batch83 hunt #1) disclosed bounds: parse scans
 * <=200 rows / returns <=50, rank scans <=200 / returns <=50,
 * duration <=3600s, attribution <=500 chars screened, genres/tags
 * <=12 screened entries, search pageSize integer 1..50 with a
 * screened query never sent to the provider, tempo bpm/confidence/
 * beats finite in range, download creatorId one slug segment
 * confined under dataRoot, and commercialAllowed re-derived from
 * licence label+code agreement (a forged CC0 label over a by-nc-nd
 * code mints nothing). Screened text is withheld, never persisted
 * or echoed; corrupt/getter rows drop instead of throwing echo.
 */
export const BGM_MAX_PARSE_SCAN = 200;
export const BGM_MAX_PARSE_RESULTS = 50;
export const BGM_MAX_RANK_SCAN = 200;
export const BGM_MAX_RANK_RESULTS = 50;
export const BGM_MAX_DURATION_SEC = 3600;
const pick84 = <T extends object>(params: T, keys: string[]): T | null => {
  try {
    if (!params || typeof params !== 'object' || Array.isArray(params)) return null;
    const out: Record<string, unknown> = {};
    for (const k of keys) out[k] = (params as Record<string, unknown>)[k];
    return out as T;
  } catch { return null; }
};
// Screen exactly the bounded text that would persist/be sent.
const clean84 = (v: unknown, max: number): string => {
  if (typeof v !== 'string') return '';
  const bounded = v.slice(0, max);
  return isScreenedText(bounded) ? '' : bounded.replace(/\s+/g, ' ').trim();
};
const err84 = (err: unknown): string => {
  let m = '';
  try { m = err instanceof Error ? err.message : ''; } catch { m = ''; }
  return safeScreenedText(m, 160, 'detail withheld');
};
/** https URL with no credentials and no secret-bearing query. */
function safeProvenanceUrl84(v: unknown): string | undefined {
  if (typeof v !== 'string' || v.length > 2048 || isScreenedText(v)) return undefined;
  try {
    const u = new URL(v);
    if (u.protocol !== 'https:' || u.username || u.password) return undefined;
    for (const k of u.searchParams.keys()) {
      if (/key|token|secret|password|auth|signature|credential/i.test(k)) return undefined;
    }
    return v;
  } catch { return undefined; }
}
const KNOWN_LICENCE_CODES = new Set(
  ['cc0', 'pdm', 'by', 'by-sa', 'by-nc', 'by-nd', 'by-nc-sa', 'by-nc-nd']);
/** Label/code agreement: restrictive code or a label that does not
 * read as the code claims blocks any commercial mint. */
export function bgmLicenceAgreement(licence: unknown, licenceCode: unknown): boolean {
  if (typeof licence !== 'string' || licence.length > 160 || isScreenedText(licence)) return false;
  const code = typeof licenceCode === 'string' ? licenceCode.trim().toLowerCase() : '';
  if (!KNOWN_LICENCE_CODES.has(code)) return false;
  const label = licence.toLowerCase();
  const has = (re: RegExp): boolean => re.test(label);
  switch (code) {
    case 'cc0': return has(/\bcc0\b/) || has(/public domain/);
    case 'pdm': return has(/public domain/);
    case 'by': return has(/\bcc[-\s]?by\b/) && !has(/\b(nc|nd|sa)\b|non[-\s]?commercial|no[-\s]?derivatives/);
    case 'by-sa': return has(/\bby[-\s]?sa\b/) && !has(/\b(nc|nd)\b|non[-\s]?commercial|no[-\s]?derivatives/);
    case 'by-nc': return has(/\bby[-\s]?nc\b/) && !has(/\bnd\b|no[-\s]?derivatives/);
    case 'by-nd': return has(/\bby[-\s]?nd\b/) && !has(/\bnc\b|non[-\s]?commercial/);
    case 'by-nc-sa': return has(/\bby[-\s]?nc[-\s]?sa\b/);
    case 'by-nc-nd': return has(/\bby[-\s]?nc[-\s]?nd\b/);
    default: return false;
  }
}
const commercial84 = (licence: unknown, licenceCode: unknown): boolean =>
  bgmLicenceAgreement(licence, licenceCode)
  && commercialAllowedForLicence(licence as string);
const validCreatorId84 = (v: unknown): v is string =>
  typeof v === 'string' && v.length >= 1 && v.length <= 120
  && /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(v) && !v.includes('..')
  && !isScreenedText(v);
/** BGM files are full tracks; 20 MB caps a ~13 min 192 kbps mp3. */
export const MAX_BGM_DOWNLOAD_BYTES = 20 * 1024 * 1024;
/** Shorter than this cannot loop/trim into a reel bed without an obvious seam. */
export const MIN_BGM_DURATION_SEC = 8;

export interface BgmCandidate {
  /** Openverse id, prefixed `ova-`. */
  id: string;
  title: string;
  /** Direct audio file URL (https, safety-checked). */
  mediaUrl: string;
  /** Human source page (foreign_landing_url). */
  sourcePageUrl: string;
  creatorCredit: string;
  creatorUrl?: string;
  provider: string;
  /** Normalised label, e.g. "CC-BY 3.0", "CC0 1.0 (Public Domain)". */
  licence: string;
  /** Raw Openverse licence code, e.g. "by", "by-nc-sa", "cc0". */
  licenceCode: string;
  licenceUrl?: string;
  /** API attribution string, recorded verbatim when present. */
  attribution?: string;
  durationSec: number | null;
  filetype?: string;
  genres: string[];
  tags: string[];
}

export type FetchFn = (url: string, init?: RequestInit) => Promise<Response>;

// ---------------------------------------------------------------------------
// Deterministic query building (niche + recipe mood -> Openverse query)
// ---------------------------------------------------------------------------

const MOOD_QUERY: Record<ReelMood, string> = {
  calm: 'calm ambient instrumental',
  punchy: 'upbeat energetic instrumental',
  serious: 'cinematic piano instrumental',
  playful: 'playful ukulele instrumental',
};

/** Niche signals -> one extra search word. Order matters; first match wins. */
const NICHE_WORDS: Array<{ pattern: RegExp; word: string }> = [
  { pattern: /financ|money|stock|invest|business|startup|sales|marketing/i, word: 'corporate' },
  { pattern: /tech|ai\b|software|cyber|gaming|gadget/i, word: 'electronic' },
  { pattern: /fitness|gym|workout|sport|run/i, word: 'driving' },
  { pattern: /travel|hotel|city|trip|nature/i, word: 'acoustic' },
  { pattern: /food|cafe|restaurant|recipe|coffee/i, word: 'jazz' },
  { pattern: /beauty|fashion|luxury|premium|jewel/i, word: 'elegant' },
  { pattern: /educat|learn|study|explainer|history|science/i, word: 'piano' },
  { pattern: /comedy|funny|relatable|story|vlog/i, word: 'quirky' },
];

/**
 * Deterministic BGM search query from recipe mood + niche. Same input,
 * same query — no LLM, no randomness — so sourcing is reproducible and
 * the query can be disclosed in generation repairs.
 */
export function buildBgmQuery(input: { mood?: ReelMood | string; niche?: string; topic?: string }): string {
  const snap = pick84(input ?? {}, ['mood', 'niche', 'topic']) ?? {};
  const mood = (snap.mood ?? 'punchy') as ReelMood;
  const base = MOOD_QUERY[mood] ?? MOOD_QUERY.punchy;
  // Batch 84: screened niche/topic text never steers (or rides) a query.
  const haystack = `${clean84(snap.niche, 200)} ${clean84(snap.topic, 200)}`;
  const nicheWord = NICHE_WORDS.find((n) => n.pattern.test(haystack))?.word;
  // Avoid repeating a word already in the mood phrase (e.g. serious+piano).
  return nicheWord && !base.includes(nicheWord) ? `${base} ${nicheWord}` : base;
}

/** Fallback queries, most specific first, deduplicated. */
export function buildBgmQueries(input: { mood?: ReelMood | string; niche?: string; topic?: string }): string[] {
  const snap = pick84(input ?? {}, ['mood', 'niche', 'topic']) ?? {};
  const mood = (snap.mood ?? 'punchy') as ReelMood;
  const queries = [buildBgmQuery(snap), MOOD_QUERY[mood] ?? MOOD_QUERY.punchy, 'instrumental background music'];
  return [...new Set(queries)];
}

// ---------------------------------------------------------------------------
// Openverse Audio search + defensive parsing
// ---------------------------------------------------------------------------

interface OpenverseAudioItem {
  id?: string;
  title?: string;
  creator?: string;
  creator_url?: string;
  license?: string;
  license_version?: string;
  license_url?: string;
  foreign_landing_url?: string;
  url?: string;
  provider?: string;
  source?: string;
  category?: string | null;
  genres?: string[];
  tags?: Array<{ name?: string }>;
  filetype?: string;
  duration?: number | null;
  attribution?: string;
  mature?: boolean;
}

/**
 * Parses an Openverse Audio response body into candidates. Defensive:
 * unknown/missing fields degrade to honest empties, unsafe or non-https
 * file URLs are dropped, mature items and known non-music categories
 * (sound effects etc.) are dropped. Duration arrives in milliseconds.
 */
const BGM_INVISIBLE =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb]/;
const BGM_STRING_FIELDS = [
  'title', 'creator', 'creator_url', 'provider', 'source', 'license',
  'license_version', 'license_url', 'attribution', 'filetype',
  'foreign_landing_url', 'category',
] as const;

export function parseOpenverseAudioResults(data: unknown): BgmCandidate[] {
  let results: unknown;
  try { results = (data as { results?: unknown })?.results; } catch { return []; }
  if (!Array.isArray(results)) return [];
  const items: BgmCandidate[] = [];
  const seenIds = new Set<string>();
  // Batch 84: bounded scan/output — 2000-row payloads no longer
  // return whole; every persisted field is bounded + screened.
  for (const rawEntry of results.slice(0, BGM_MAX_PARSE_SCAN)) {
    if (items.length >= BGM_MAX_PARSE_RESULTS) break;
    try {
      const raw = rawEntry as OpenverseAudioItem;
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
      let corrupt = false;
      for (const field of BGM_STRING_FIELDS) {
        const value = raw[field];
        if (value !== undefined && value !== null
          && (typeof value !== 'string' || BGM_INVISIBLE.test(value))) corrupt = true;
      }
      if (raw.genres !== undefined && raw.genres !== null && !Array.isArray(raw.genres)) corrupt = true;
      if (raw.tags !== undefined && raw.tags !== null && !Array.isArray(raw.tags)) corrupt = true;
      if (raw.duration !== undefined && raw.duration !== null
        && (typeof raw.duration !== 'number' || !Number.isFinite(raw.duration) || raw.duration < 0)) {
        corrupt = true;
      }
      if (typeof raw.url !== 'string' || raw.url.length > 2048
        || BGM_INVISIBLE.test(raw.url) || !isSafeRemoteMediaUrl(raw.url)) continue;
      if (corrupt) continue;
      if (raw.mature) continue;
      if (raw.category && raw.category !== 'music') continue;
      const rawId = typeof raw.id === 'string'
        || (typeof raw.id === 'number' && Number.isFinite(raw.id))
        ? String(raw.id) : '';
      // Plain bounded id only (5k ids dropped); absent id = row index.
      if (rawId && !/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(rawId)) continue;
      const id = `ova-${rawId || items.length}`;
      if (seenIds.has(id)) continue;
      const title = clean84(raw.title, 140);
      if (raw.title && !title) continue; // screened title: spam row, dropped
      const licenceCode = (raw.license ?? '').trim().toLowerCase();
      const licence = KNOWN_LICENCE_CODES.has(licenceCode)
        ? normalizeLicenceLabel(raw.license, raw.license_version)
        : 'licence unknown';
      const durationSec = typeof raw.duration === 'number' && raw.duration > 0
        && raw.duration / 1000 <= BGM_MAX_DURATION_SEC
        ? Math.round(raw.duration / 100) / 10 : null;
      const cleanList = (vals: unknown[]): string[] => [...new Set(
        vals.slice(0, 48).map((v) => clean84(v, 40)).filter(Boolean),
      )].slice(0, 12);
      seenIds.add(id);
      items.push({
        id,
        title: title || 'Openverse Audio (untitled)',
        mediaUrl: raw.url,
        sourcePageUrl: safeProvenanceUrl84(raw.foreign_landing_url) ?? raw.url,
        creatorCredit: clean84(raw.creator, 100) || 'Unknown creator',
        creatorUrl: safeProvenanceUrl84(raw.creator_url),
        provider: clean84(raw.provider || raw.source, 40) || 'openverse',
        licence,
        licenceCode: KNOWN_LICENCE_CODES.has(licenceCode) ? licenceCode : '',
        licenceUrl: safeProvenanceUrl84(raw.license_url),
        attribution: clean84(raw.attribution, 500) || undefined,
        durationSec,
        filetype: clean84(raw.filetype, 16).toLowerCase() || undefined,
        genres: cleanList(raw.genres ?? []),
        tags: cleanList((raw.tags ?? []).map(
          (t) => (t && typeof t === 'object' ? (t as { name?: unknown }).name : ''))),
      });
    } catch { continue; /* getter row dropped, never thrown echo */ }
  }
  return items;
}

/**
 * Searches Openverse Audio. Agency mode asks the API for cc0/by/by-sa
 * only; the local licence gate in rankBgmCandidates still runs on every
 * result. Returns [] on HTTP failure (caller turns that into an honest
 * null + reason); network errors propagate to the caller's try/catch.
 */
export async function searchOpenverseAudio(
  query: string,
  opts?: {
    mode?: LicenceUseMode;
    pageSize?: number;
    /** Injectable fetch (tests). Batch 33: supplied = UNPINNED, disclosed. */
    fetchFn?: FetchFn;
    /** Batch 33: injectable DNS resolver / pinned connector (tests). */
    pinnedResolver?: DnsResolver;
    pinnedConnector?: PinnedConnector;
    /** Batch 33: transport disclosure sink (host only). */
    onDisclosure?: (note: string) => void;
    timeoutMs?: number;
  }
): Promise<BgmCandidate[]> {
  const snapOpts = pick84(opts ?? {}, ['mode', 'pageSize', 'fetchFn',
    'pinnedResolver', 'pinnedConnector', 'onDisclosure', 'timeoutMs']) ?? {};
  opts = snapOpts;
  // Batch 84: a screened (guarantee/phone/secret) query is never
  // sent to the provider; pageSize/timeout are integer-bounded
  // (page_size=NaN / NaN timeout can no longer ride out).
  const cleanQ = (typeof query === 'string' ? clean84(query, 90) : '')
    || 'instrumental background music';
  if (opts.fetchFn !== undefined && typeof opts.fetchFn !== 'function') return [];
  const pageSize = typeof opts.pageSize === 'number' && Number.isFinite(opts.pageSize)
    ? Math.min(50, Math.max(1, Math.floor(opts.pageSize))) : 20;
  const url = new URL('https://api.openverse.org/v1/audio/');
  url.searchParams.set('q', cleanQ);
  url.searchParams.set('page_size', String(pageSize));
  if (opts?.mode !== 'personal') { // exact personal only; typo reads agency
    url.searchParams.set('license', 'cc0,by,by-sa');
  }
  // Batch 33: DNS-pinned search transport by default; an injected
  // fetchFn is disclosed unpinned (fetchReady false).
  const resp = await fetchSearchApi(url.toString(), {
    label: 'Openverse Audio',
    headers: { 'User-Agent': 'creator-studio-local/1.0' },
    timeoutMs: typeof opts.timeoutMs === 'number' && Number.isFinite(opts.timeoutMs)
      ? Math.max(1, Math.min(12_000, opts.timeoutMs)) : 12_000,
    fetchImpl: opts?.fetchFn as typeof fetch | undefined,
    pinnedResolver: opts?.pinnedResolver,
    pinnedConnector: opts?.pinnedConnector,
    onDisclosure: opts?.onDisclosure,
  });
  if (!resp.ok) return [];
  return parseOpenverseAudioResults(resp.json());
}

// ---------------------------------------------------------------------------
// Licence + duration ranking (pure)
// ---------------------------------------------------------------------------

/** Lower is better: CC0/public domain, then CC-BY, CC-BY-SA, then the rest. */
export function bgmLicenceRank(candidate: BgmCandidate): number {
  // Batch 39: the licence LABEL is authoritative, never the code —
  // a cc0 code paired with a CC-BY-NC label ranked 0 (best) and
  // laundered a restrictive track to the front. A label that does
  // not permit commercial use ranks last whatever the code claims;
  // preference tiers are read from the label itself.
  // Batch 84: label+code must agree — a CC0 label over a by-nc-nd
  // code (or an unknown code) ranks last, never best.
  if (!candidate || typeof candidate.licence !== 'string'
    || !commercial84(candidate.licence, candidate.licenceCode)) {
    return 4; // NC / ND / unknown / corrupt — personal mode only, ranked last
  }
  const label = candidate.licence.toLowerCase();
  if (/\bcc0\b/.test(label) || /\bpublic domain\b/.test(label)) return 0;
  if (/\bcc[-\s]?by[-\s]?sa\b/.test(label) || /\bby-sa\b/.test(label)) return 2;
  if (/\bcc[-\s]?by\b/.test(label) || /\bccby\b/.test(label)) return 1;
  return 3; // other commercial-allowed label (Pixabay/Pexels/…)
}

/**
 * Batch 4 mood/BPM fit. Batch 3 sourced a licence-clean CC0 "Music box
 * lullaby" for a finance reel because licence rank outranked tone.
 * Licence is now the filter (unchanged) and mood fit is the primary
 * sort among usable tracks; licence preference breaks ties.
 *
 * Fit reads title + genres + tags only (metadata the source supplies —
 * no audio analysis claimed). Tempo: an explicit "NNN bpm" in metadata
 * is scored against the mood's target band; tempo words (driving/slow)
 * are weaker evidence. Negative lexicon penalises sleep/children/
 * lullaby tracks outside calm/children contexts, and horror/metal
 * outside niches that ask for them.
 */
const MOOD_FIT_WORDS: Record<string, { want: string[]; bpm: [number, number] }> = {
  calm: { want: ['calm', 'ambient', 'gentle', 'soft', 'peaceful', 'relaxing', 'piano', 'acoustic', 'meditation'], bpm: MOOD_TEMPO_BANDS.calm },
  punchy: { want: ['upbeat', 'energetic', 'driving', 'motivational', 'corporate', 'electronic', 'pop', 'rock', 'funk', 'confident', 'positive'], bpm: MOOD_TEMPO_BANDS.punchy },
  serious: { want: ['cinematic', 'piano', 'corporate', 'documentary', 'dramatic', 'orchestral', 'strings', 'emotional', 'inspiring'], bpm: MOOD_TEMPO_BANDS.serious },
  playful: { want: ['playful', 'quirky', 'ukulele', 'happy', 'cheerful', 'fun', 'comedy', 'whimsical'], bpm: MOOD_TEMPO_BANDS.playful },
};
const NICHE_FIT_WORDS: Array<{ pattern: RegExp; want: string[] }> = [
  { pattern: /financ|money|stock|invest|business|startup|sales|marketing/i, want: ['corporate', 'business', 'motivational', 'confident', 'technology', 'electronic'] },
  { pattern: /tech|ai\b|software|cyber|gaming|gadget/i, want: ['electronic', 'technology', 'synth', 'future', 'digital'] },
  { pattern: /fitness|gym|workout|sport|run/i, want: ['driving', 'energetic', 'rock', 'electronic', 'powerful'] },
  { pattern: /travel|hotel|city|trip|nature/i, want: ['acoustic', 'folk', 'indie', 'guitar', 'summer'] },
  { pattern: /food|cafe|restaurant|recipe|coffee/i, want: ['jazz', 'bossa', 'acoustic', 'lounge'] },
  { pattern: /beauty|fashion|luxury|premium|jewel/i, want: ['elegant', 'lounge', 'chill', 'fashion'] },
  { pattern: /educat|learn|study|explainer|history|science/i, want: ['piano', 'documentary', 'ambient', 'cinematic'] },
  { pattern: /comedy|funny|relatable|story|vlog/i, want: ['quirky', 'playful', 'comedy', 'ukulele'] },
];
const SLEEP_WORDS = ['lullaby', 'music box', 'musicbox', 'sleep', 'baby', 'babies', 'children', 'kids', 'nursery', 'cradle', 'bedtime'];
const DARK_WORDS = ['horror', 'scary', 'dark ambient', 'metal', 'death', 'funeral', 'war'];

export function bgmMoodFit(
  candidate: BgmCandidate,
  opts: { mood?: ReelMood | string; niche?: string; topic?: string }
): { score: number; reasons: string[] } {
  const snapC: Partial<BgmCandidate> = pick84(candidate ?? {}, ['title', 'genres', 'tags']) ?? {};
  const snapO = pick84(opts ?? {}, ['mood', 'niche', 'topic']) ?? {};
  opts = snapO;
  const safeList = (v: unknown): string[] => {
    try {
      return Array.isArray(v)
        ? v.slice(0, 24).map((x) => clean84(x, 80)).filter(Boolean) : [];
    } catch { return []; }
  };
  const hay = `${clean84(snapC.title, 200)} ${safeList(snapC.genres).join(' ')} ${safeList(snapC.tags).join(' ')}`.toLowerCase().slice(0, 2000);
  const reasons: string[] = [];
  let score = 0;
  const mood = MOOD_FIT_WORDS[String(opts.mood ?? '')];
  const nicheHay = `${clean84(opts.niche, 200)} ${clean84(opts.topic, 200)}`;
  const want = new Set<string>(mood?.want ?? []);
  for (const n of NICHE_FIT_WORDS) if (n.pattern.test(nicheHay)) n.want.forEach((w) => want.add(w));
  for (const w of want) {
    if (hay.includes(w)) { score += 2; reasons.push(`matches "${w}"`); }
  }
  const childContext = /child|kid|baby|parent|family/i.test(nicheHay) || opts.mood === 'calm';
  for (const w of SLEEP_WORDS) {
    if (hay.includes(w) && !childContext) { score -= 6; reasons.push(`sleep/children signal "${w}" outside a calm/children context`); }
  }
  for (const w of DARK_WORDS) {
    if (hay.includes(w) && !/horror|metal|dark|war/i.test(nicheHay)) { score -= 4; reasons.push(`dark signal "${w}"`); }
  }
  // Tempo evidence: explicit BPM in metadata, else tempo words.
  const bpmMatch = hay.match(/\b(\d{2,3})\s?bpm\b/);
  if (bpmMatch && mood) {
    const bpm = Number(bpmMatch[1]);
    if (bpm >= mood.bpm[0] && bpm <= mood.bpm[1]) { score += 3; reasons.push(`${bpm} BPM inside ${opts.mood} band ${mood.bpm[0]}–${mood.bpm[1]}`); }
    else { score -= 3; reasons.push(`${bpm} BPM outside ${opts.mood} band ${mood.bpm[0]}–${mood.bpm[1]}`); }
  } else if (mood) {
    const fast = /\b(fast|driving|upbeat|energetic|uptempo)\b/.test(hay);
    const slow = /\b(slow|downtempo|ballad|ambient|gentle)\b/.test(hay);
    if (fast && mood.bpm[0] >= 90) { score += 1; reasons.push('tempo words read fast'); }
    if (slow && mood.bpm[1] <= 110) { score += 1; reasons.push('tempo words read slow'); }
    if (fast && mood.bpm[1] <= 90) { score -= 2; reasons.push('tempo words read fast for a calm mood'); }
    if (slow && mood.bpm[0] >= 100) { score -= 2; reasons.push('tempo words read slow for a punchy mood'); }
  }
  return { score, reasons };
}

/**
 * Filters candidates for the mode and ranks the survivors: mood fit
 * first (batch 4; zero for all when no mood/niche given, preserving
 * licence order), then licence preference (CC0 > CC-BY > CC-BY-SA),
 * then duration fit, then longer tracks. Licence filtering itself is
 * unchanged — NC/ND/unknown never pass agency mode. Tracks under
 * MIN_BGM_DURATION_SEC, and tracks whose known duration cannot cover
 * even half the reel, are dropped. Unknown duration is kept (ranked
 * below known-good) and verified after download via ffprobe.
 */
export function rankBgmCandidates(
  candidates: BgmCandidate[],
  opts: { mode?: LicenceUseMode; reelDurationSec?: number; mood?: ReelMood | string; niche?: string; topic?: string }
): BgmCandidate[] {
  if (!Array.isArray(candidates)) return [];
  const snapO = pick84(opts ?? {}, ['mode', 'reelDurationSec', 'mood', 'niche', 'topic']) ?? {};
  opts = snapO;
  const mode: LicenceUseMode = opts.mode === 'personal' ? 'personal' : 'agency';
  const reel = typeof opts.reelDurationSec === 'number'
    && Number.isFinite(opts.reelDurationSec) && opts.reelDurationSec > 0
    && opts.reelDurationSec <= 3600
    ? opts.reelDurationSec : 30;
  const seenIds = new Set<string>();
  const usable: BgmCandidate[] = [];
  // Batch 84: bounded scan/output (20000 candidates no longer rank
  // whole); getter/corrupt/screened candidates drop, never throw.
  for (const entry of candidates.slice(0, BGM_MAX_RANK_SCAN)) {
    if (usable.length >= BGM_MAX_RANK_RESULTS) break;
    const c = pick84(entry ?? {}, ['id', 'title', 'mediaUrl', 'sourcePageUrl',
      'creatorCredit', 'creatorUrl', 'provider', 'licence', 'licenceCode',
      'licenceUrl', 'attribution', 'durationSec', 'filetype', 'genres', 'tags']);
    if (!c) continue;
    if (typeof c.id !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,159}$/.test(c.id)
      || seenIds.has(c.id)) continue;
    if (!clean84(c.title, 140) || typeof c.licence !== 'string'
      || c.licence.length > 160 || isScreenedText(c.licence)) continue;
    if (typeof c.mediaUrl !== 'string' || c.mediaUrl.length > 2048
      || !isSafeRemoteMediaUrl(c.mediaUrl)) continue;
    if (!Array.isArray(c.genres) || !Array.isArray(c.tags)
      || c.genres.length > 48 || c.tags.length > 48) continue;
    if (c.durationSec !== null
      && (typeof c.durationSec !== 'number' || !Number.isFinite(c.durationSec)
        || c.durationSec < 0 || c.durationSec > BGM_MAX_DURATION_SEC)) continue;
    // Agency: label usable AND label+code agree commercially.
    // Personal: NC/ND may rank (recorded honestly), screened never.
    if (mode === 'agency' && !commercial84(c.licence, c.licenceCode)) continue;
    if (mode === 'personal' && !licenceUsableForMode(c.licence, mode)) continue;
    if (c.durationSec !== null) {
      if (c.durationSec < MIN_BGM_DURATION_SEC) continue;
      if (c.durationSec < reel / 2 && c.durationSec < 20) continue;
    }
    seenIds.add(c.id);
    usable.push(c);
  }
  const durationFit = (c: BgmCandidate): number => {
    if (c.durationSec === null) return 2;
    if (c.durationSec >= reel) return 0;
    if (c.durationSec >= 20) return 1;
    return 3;
  };
  const fit = new Map(usable.map((c) => [c.id, bgmMoodFit(c, opts).score]));
  return usable.sort(
    (a, b) =>
      (fit.get(b.id) ?? 0) - (fit.get(a.id) ?? 0) ||
      bgmLicenceRank(a) - bgmLicenceRank(b) ||
      bgmDownloadCostRank(a) - bgmDownloadCostRank(b) ||
      durationFit(a) - durationFit(b) ||
      (b.durationSec ?? 0) - (a.durationSec ?? 0)
  );
}

/**
 * Batch 13C: relative download cost by container. Uncompressed WAV /
 * lossless FLAC are many times the bytes of an mp3 of the same track;
 * under the 45s sourcing cap they are the candidates most likely to
 * time out and starve every later candidate (B11 live: a .wav was one
 * of the two downloads that exhausted the cap, reel shipped with no
 * BGM, judge sound 7 -> 6). Ranking only — never a licence/filter
 * change; a wav still wins on better mood fit.
 */
export function bgmDownloadCostRank(candidate: BgmCandidate): number {
  const snap: Partial<BgmCandidate> = pick84(candidate ?? {}, ['filetype', 'mediaUrl']) ?? {};
  const ft = (typeof snap.filetype === 'string' ? snap.filetype.slice(0, 16) : '').toLowerCase();
  const urlPath = (typeof snap.mediaUrl === 'string' ? snap.mediaUrl.slice(0, 2048) : '')
    .split('?')[0].toLowerCase();
  const ext = ft || urlPath.split('.').pop() || '';
  if (['mp3', 'mp32', 'ogg', 'oga', 'm4a'].includes(ext)) return 0;
  if (ext === 'flac') return 2;
  if (ext === 'wav') return 3;
  return 1; // unknown container: between compressed and lossless
}

/**
 * Batch 13C: per-attempt share of the remaining sourcing budget.
 * Before this, one download could take min(30s, remaining) — in the
 * B11 live run the first timed-out download ate ~30s of the 45s cap
 * and the second ate the rest, so no further candidate or fallback
 * query was ever tried and the reel shipped music-less. Now each
 * attempt gets a bounded share that reserves room for the attempts
 * still to come (the +1 also reserves analysis/search time); the
 * last attempt may use everything left. Floor 4s so a slow-but-real
 * host still gets a chance; ceiling 15s so one hang cannot dominate.
 */
export function bgmAttemptTimeoutMs(remainingMs: number, attemptsLeft: number): number {
  const remaining = typeof remainingMs === 'number' && Number.isFinite(remainingMs)
    ? Math.min(600_000, Math.max(1, Math.floor(remainingMs))) : 1;
  if (typeof attemptsLeft !== 'number' || !Number.isFinite(attemptsLeft)) return remaining;
  if (attemptsLeft <= 1) return remaining;
  return Math.min(15_000, Math.max(4_000, Math.floor(remaining / (attemptsLeft + 1))));
}

// ---------------------------------------------------------------------------
// Download + cache (size-capped, safe-URL, verified on disk)
// ---------------------------------------------------------------------------

const AUDIO_EXT_BY_FILETYPE: Record<string, { ext: string; mimeType: string }> = {
  mp3: { ext: '.mp3', mimeType: 'audio/mpeg' },
  mp32: { ext: '.mp3', mimeType: 'audio/mpeg' }, // Jamendo's label for mp3
  ogg: { ext: '.ogg', mimeType: 'audio/ogg' },
  oga: { ext: '.ogg', mimeType: 'audio/ogg' },
  wav: { ext: '.wav', mimeType: 'audio/wav' },
  m4a: { ext: '.m4a', mimeType: 'audio/mp4' },
  flac: { ext: '.flac', mimeType: 'audio/flac' },
};

function inferAudioExtAndMime(
  contentType: string,
  rawUrl: string,
  filetype?: string
): { ext: string; mimeType: string } {
  if (filetype && AUDIO_EXT_BY_FILETYPE[filetype]) return AUDIO_EXT_BY_FILETYPE[filetype];
  const ct = contentType.toLowerCase();
  const cleanPath = rawUrl.split('?')[0].toLowerCase();
  if (ct.includes('ogg') || cleanPath.endsWith('.ogg')) return AUDIO_EXT_BY_FILETYPE.ogg;
  if (ct.includes('wav') || cleanPath.endsWith('.wav')) return AUDIO_EXT_BY_FILETYPE.wav;
  if (ct.includes('flac') || cleanPath.endsWith('.flac')) return AUDIO_EXT_BY_FILETYPE.flac;
  if (ct.includes('mp4') || ct.includes('m4a') || cleanPath.endsWith('.m4a')) return AUDIO_EXT_BY_FILETYPE.m4a;
  return AUDIO_EXT_BY_FILETYPE.mp3;
}

/** Magic-byte sniff for the audio containers we accept. */
export function sniffAudioKind(buf: Buffer): boolean {
  // Batch 39: corrupt input reads not-audio, never throws; an ftyp
  // box is audio only under an audio brand — a video brand
  // (isom/mp42/…) is a video file, not a music track.
  if (!buf || !(buf instanceof Uint8Array) || buf.length < 12) return false;
  const ascii = (start: number, end: number): string =>
    String.fromCharCode(...buf.slice(start, end));
  if (ascii(0, 3) === 'ID3') return true; // mp3 with ID3 tag
  if (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0 && ((buf[1] >> 1) & 0x3) !== 0) return true; // mp3 frame sync
  if (ascii(0, 4) === 'OggS') return true;
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WAVE') return true;
  if (ascii(0, 4) === 'fLaC') return true;
  if (ascii(4, 8) === 'ftyp') {
    return ['M4A ', 'M4B ', 'M4P ', 'F4A ', 'F4B ', 'mp4a'].includes(ascii(8, 12));
  }
  return false;
}

/**
 * ffprobe duration when ffprobe exists; null when it does not (magic
 * bytes already passed) — throws only when ffprobe ran and the file
 * did not decode, mirroring verifyAssetOnDisk in stockMedia.ts.
 */
function probeAudioDurationSec(filePath: string, timeoutMs = 10_000): number | null {
  try {
    const out = execFileSync(
      'ffprobe',
      ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', filePath],
      { timeout: Math.max(500, Math.min(10_000, timeoutMs)), stdio: ['ignore', 'pipe', 'pipe'] }
    ).toString().trim();
    const sec = Number(out);
    return Number.isFinite(sec) && sec > 0 ? Math.round(sec * 10) / 10 : null;
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') return null;
    throw new Error('Downloaded BGM file did not decode under ffprobe.');
  }
}

export interface DownloadedBgm {
  /** Batch 34: download transport disclosure (pinned attested, or injected unpinned). */
  downloadTransport: string;
  asset: AssetProvenance;
  /** Absolute on-disk path of the cached track. */
  filePath: string;
  candidate: BgmCandidate;
}

/**
 * Downloads one candidate into data/creators/<creatorId>/audio/ with a
 * streamed size cap, redirect re-check, content-type rejection and
 * on-disk verification (magic bytes + ffprobe when present). A file
 * that fails verification is deleted and never recorded. Throws with a
 * plain reason; sourceBgmForReel catches and tries the next candidate.
 */
export async function downloadBgmCandidate(params: {
  creatorId: string;
  candidate: BgmCandidate;
  moodTag?: string;
  dataRoot?: string;
  /** Batch 84: agency mode re-checks licence agreement at download. */
  mode?: LicenceUseMode;
  fetchFn?: FetchFn;
  pinnedResolver?: DnsResolver;
  pinnedConnector?: PinnedConnector;
  onDisclosure?: (note: string) => void;
  maxBytes?: number;
  timeoutMs?: number;
}): Promise<DownloadedBgm> {
  const snap = pick84(params ?? {}, ['creatorId', 'candidate', 'moodTag',
    'dataRoot', 'mode', 'fetchFn', 'pinnedResolver', 'pinnedConnector',
    'onDisclosure', 'maxBytes', 'timeoutMs']);
  if (!snap) throw new Error('BGM download params corrupt — withheld');
  params = snap;
  const candSnap = pick84(params.candidate ?? {}, ['id', 'title', 'mediaUrl',
    'sourcePageUrl', 'creatorCredit', 'creatorUrl', 'provider', 'licence',
    'licenceCode', 'licenceUrl', 'attribution', 'durationSec', 'filetype',
    'genres', 'tags']);
  if (!candSnap) throw new Error('BGM candidate corrupt — withheld');
  // Batch 84: creatorId is one slug segment confined under dataRoot
  // (../../escape wrote outside it); candidate provenance is
  // bounded/screened before any fetch or write, and the commercial
  // mint is re-derived from label+code agreement + mode.
  if (!validCreatorId84(params.creatorId)) {
    throw new Error('BGM creator id corrupt — download withheld');
  }
  const creatorId = params.creatorId;
  const title = clean84(candSnap.title, 140);
  const licence = typeof candSnap.licence === 'string'
    && candSnap.licence.length <= 160 && !isScreenedText(candSnap.licence)
    ? candSnap.licence.trim() : '';
  if (!title || !licence
    || typeof candSnap.mediaUrl !== 'string' || candSnap.mediaUrl.length > 2048
    || !isSafeRemoteMediaUrl(candSnap.mediaUrl)
    || !Array.isArray(candSnap.genres) || !Array.isArray(candSnap.tags)
    || candSnap.genres.length > 48 || candSnap.tags.length > 48
    || (candSnap.durationSec !== null && candSnap.durationSec !== undefined
      && (typeof candSnap.durationSec !== 'number'
        || !Number.isFinite(candSnap.durationSec)
        || candSnap.durationSec < 0
        || candSnap.durationSec > BGM_MAX_DURATION_SEC))) {
    throw new Error('Blocked unsafe BGM candidate/media URL — download withheld');
  }
  if (params.fetchFn !== undefined && typeof params.fetchFn !== 'function') {
    throw new Error('BGM download fetch corrupt — withheld');
  }
  const commercialAllowed = commercial84(licence, candSnap.licenceCode);
  if (params.mode === 'agency' && !commercialAllowed) {
    throw new Error('BGM licence not usable for agency mode — download withheld');
  }
  const candidate: BgmCandidate = {
    ...candSnap,
    title,
    licence,
    licenceCode: typeof candSnap.licenceCode === 'string'
      ? candSnap.licenceCode.trim().toLowerCase().slice(0, 32) : '',
    sourcePageUrl: safeProvenanceUrl84(candSnap.sourcePageUrl) ?? candSnap.mediaUrl,
    creatorCredit: clean84(candSnap.creatorCredit, 100) || 'Unknown creator',
    creatorUrl: safeProvenanceUrl84(candSnap.creatorUrl),
    provider: clean84(candSnap.provider, 40) || 'openverse',
    licenceUrl: safeProvenanceUrl84(candSnap.licenceUrl),
    attribution: clean84(candSnap.attribution, 500) || undefined,
    filetype: clean84(candSnap.filetype, 16).toLowerCase() || undefined,
    genres: candSnap.genres.map((g) => clean84(g, 40)).filter(Boolean).slice(0, 12),
    tags: candSnap.tags.map((t) => clean84(t, 40)).filter(Boolean).slice(0, 12),
  };
  const maxBytes = typeof params.maxBytes === 'number'
    && Number.isFinite(params.maxBytes)
    ? Math.min(MAX_BGM_DOWNLOAD_BYTES, Math.max(4096, Math.floor(params.maxBytes)))
    : MAX_BGM_DOWNLOAD_BYTES;
  const timeoutMs = typeof params.timeoutMs === 'number'
    && Number.isFinite(params.timeoutMs)
    ? Math.max(1, Math.min(30_000, params.timeoutMs)) : 30_000;
  const dataRoot = typeof params.dataRoot === 'string' && params.dataRoot
    && params.dataRoot.length <= 1024 && !params.dataRoot.startsWith('-')
    ? path.resolve(params.dataRoot) : DEFAULT_DATA_ROOT;
  const audioDir = path.resolve(dataRoot, creatorId, 'audio');
  if (!audioDir.startsWith(dataRoot + path.sep)) {
    throw new Error('BGM cache path escapes data root — download withheld');
  }
  const resp = await fetchPinnedDownload(candidate.mediaUrl, {
    label: 'BGM download',
    headers: { 'User-Agent': 'creator-studio-local/1.0' },
    timeoutMs,
    maxBytes,
    fetchImpl: params.fetchFn as typeof fetch | undefined,
    pinnedResolver: params.pinnedResolver,
    pinnedConnector: params.pinnedConnector,
    onDisclosure: params.onDisclosure,
  });
  if (!resp.ok) throw new Error(`BGM download returned HTTP ${resp.status}.`);
  const contentType = (resp.headers['content-type'] || '').toLowerCase().slice(0, 120);
  if (contentType.includes('text/html') || contentType.includes('application/json')) {
    throw new Error('Unexpected Content-Type instead of audio binary.');
  }
  const buf = resp.body;
  if (buf.byteLength < 4096) throw new Error('Downloaded BGM file was empty or truncated.');
  if (!sniffAudioKind(buf)) throw new Error('Downloaded BGM file is not a recognised audio container.');

  const { ext, mimeType } = inferAudioExtAndMime(contentType, candidate.mediaUrl, candidate.filetype);
  const assetId = `mat-bgm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const safeFilename = `${assetId}${ext}`;
  fs.mkdirSync(audioDir, { recursive: true });
  const targetPath = path.join(audioDir, safeFilename);
  fs.writeFileSync(targetPath, buf);

  let probedDuration: number | null;
  try {
    probedDuration = probeAudioDurationSec(targetPath, timeoutMs);
  } catch (err) {
    try { fs.unlinkSync(targetPath); } catch { /* not recorded */ }
    throw err;
  }
  if (probedDuration !== null && probedDuration > BGM_MAX_DURATION_SEC) {
    probedDuration = null;
  }

  const asset: AssetProvenance = {
    id: assetId,
    title: candidate.title,
    kind: 'licensed_music_track',
    origin: 'licensed_audio',
    source:
      `Openverse Audio (${candidate.provider}) — licence ${candidate.licence}` +
      (candidate.licenceUrl ? ` (${candidate.licenceUrl})` : '') +
      `; source page ${candidate.sourcePageUrl}` +
      (candidate.attribution ? `; attribution: ${candidate.attribution}` : '') +
      (commercialAllowed ? '' : '; commercial use not cleared (licence label/code do not agree commercially)'),
    creatorCredit: candidate.creatorCredit,
    licence: candidate.licence,
    commercialAllowed,
    addedAt: new Date().toISOString(),
    mediaUrl: `/api/creators/${creatorId}/audio/${safeFilename}`,
    mimeType,
    mediaKind: 'audio',
    sourcePageUrl: candidate.sourcePageUrl,
    durationSec: probedDuration ?? candidate.durationSec ?? undefined,
    bpm: null,
    moodTag: clean84(params.moodTag, 40) || undefined,
    tags: ['openverse_audio', candidate.provider, ...candidate.genres, ...candidate.tags].slice(0, 16),
    verifiedAt: new Date().toISOString(),
    verifiedBytes: buf.byteLength,
  };
  return { asset, filePath: targetPath, candidate, downloadTransport: resp.disclosure };
}

// ---------------------------------------------------------------------------
// Top-level: source one BGM track for a reel (honest null + reason)
// ---------------------------------------------------------------------------

/**
 * Batch 6 tempo-detectable preference. Batch 5 measured BPM on the ONE
 * downloaded track; the live track had no detectable pulse, so the
 * arranger's drop could not be beat-aligned and sourcing never looked
 * further. When the plan needs a beat-aligned drop, sourcing now
 * analyses a BOUNDED number of ranked candidates (downloads included —
 * tempo cannot be measured from metadata) and picks the first with a
 * measured pulse in the usable range. Licence is recorded for every
 * candidate considered, selected or not. If none has a pulse, the
 * best-ranked acceptable track is kept as an honest fallback and the
 * disclosure says plainly that the drop will not be beat-aligned —
 * never an invented BPM, never a silent downgrade.
 */
export const TEMPO_USABLE_BPM_RANGE: readonly [number, number] = [50, 180];
export const TEMPO_MIN_CONFIDENCE = 0.3;
export const TEMPO_MIN_BEAT_MARKERS = 3;
export const DEFAULT_MAX_TEMPO_CANDIDATES = 5;
export const HARD_MAX_TEMPO_CANDIDATES = 8;

export interface TempoAssessment {
  detectable: boolean;
  bpm: number | null;
  bpmConfidence: number | null;
  reason: string;
}

/** Pure read of a measured analysis: is there a usable pulse to align to? */
export function assessTempoDetectability(
  analysis: BgmAudioAnalysis | null
): TempoAssessment {
  const [lo, hi] = TEMPO_USABLE_BPM_RANGE;
  const snap = analysis ? pick84(analysis, ['bpm', 'bpmConfidence', 'beatTimestampsSec']) : null;
  if (!snap) {
    return { detectable: false, bpm: null, bpmConfidence: null, reason: 'audio analysis unavailable; tempo not verified' };
  }
  // Batch 84: NaN/Infinity/out-of-range bpm or confidence and
  // corrupt beat markers are NOT detectable (NaN read detectable,
  // 999 confidence read "99900%" before); corrupt values are never
  // echoed back in the reason.
  const bpm = typeof snap.bpm === 'number' && Number.isFinite(snap.bpm)
    ? Math.round(snap.bpm * 10) / 10 : null;
  const conf = typeof snap.bpmConfidence === 'number'
    && Number.isFinite(snap.bpmConfidence)
    && snap.bpmConfidence >= 0 && snap.bpmConfidence <= 1
    ? snap.bpmConfidence : null;
  if (bpm === null) {
    return { detectable: false, bpm: null, bpmConfidence: conf, reason: 'no rhythmic pulse detected in the audio' };
  }
  if (bpm < lo || bpm > hi) {
    return {
      detectable: false, bpm: bpm <= 1000 ? bpm : null, bpmConfidence: conf,
      reason: `measured tempo is outside the usable ${lo}–${hi} BPM range for a beat-aligned drop`,
    };
  }
  if (conf === null || conf < TEMPO_MIN_CONFIDENCE) {
    return {
      detectable: false, bpm, bpmConfidence: conf,
      reason: conf === null
        ? 'detector confidence corrupt/unmeasured; tempo not verified'
        : `measured ${bpm} BPM but detector confidence ${Math.round(conf * 100)}% is below the ${Math.round(TEMPO_MIN_CONFIDENCE * 100)}% floor`,
    };
  }
  const rawBeats = Array.isArray(snap.beatTimestampsSec)
    ? snap.beatTimestampsSec.slice(0, 2000) : [];
  const beats = rawBeats.filter(
    (b): b is number => typeof b === 'number' && Number.isFinite(b)
      && b >= 0 && b <= BGM_MAX_DURATION_SEC);
  const monotonic = beats.every((b, i) => i === 0 || b > beats[i - 1]);
  if (beats.length !== rawBeats.length || !monotonic
    || beats.length < TEMPO_MIN_BEAT_MARKERS) {
    return {
      detectable: false, bpm, bpmConfidence: conf,
      reason: `measured ${bpm} BPM but beat markers are corrupt or too few to align a drop`,
    };
  }
  return {
    detectable: true,
    bpm,
    bpmConfidence: conf,
    reason: `measured ${bpm} BPM (confidence ${Math.round(conf * 100)}%, ${beats.length} beat markers) inside usable ${lo}–${hi} BPM range`,
  };
}

export type BgmTempoCandidateOutcome =
  | 'selected-tempo'
  | 'fallback-selected'
  | 'superseded-by-tempo-candidate'
  | 'no-pulse-not-selected'
  | 'mood-mismatch'
  | 'download-failed'
  | 'selected';

export interface BgmTempoCandidateRecord {
  candidateId: string;
  title: string;
  creatorCredit: string;
  provider: string;
  /** Licence recorded for every candidate considered, win or lose. */
  licence: string;
  licenceUrl?: string;
  sourcePageUrl: string;
  attribution?: string;
  /** True when the file was downloaded and audio analysis ran (or failed). */
  analysed: boolean;
  bpm: number | null;
  bpmConfidence: number | null;
  tempoDetectable: boolean;
  outcome: BgmTempoCandidateOutcome;
  reason: string;
}

export interface BgmTempoReport {
  /** Caller asked for a beat-aligned drop. */
  needed: boolean;
  /** Selected track has a measured usable pulse the arranger can snap to. */
  beatAlignedDropPossible: boolean;
  candidatesAnalysed: number;
  /** Bound on candidates analysed when needed (disclosed, hard-capped). */
  maxCandidates: number;
  considered: BgmTempoCandidateRecord[];
  disclosure: string;
}

export type BgmSourcingResult =
  | {
      asset: AssetProvenance;
      filePath: string;
      candidate: BgmCandidate;
      query: string;
      note: string;
      /** Measured audio analysis of the downloaded track (batch 5C); null when analysis failed, disclosed in note. */
      analysis: BgmAudioAnalysis | null;
      /** Batch 6 tempo preference report; licence recorded per candidate considered. */
      tempo: BgmTempoReport;
    }
  | { asset: null; filePath: null; candidate: null; query: string; reason: string; tempo: BgmTempoReport };

interface HeldCandidate {
  downloaded: DownloadedBgm;
  analysis: BgmAudioAnalysis | null;
  analysisNote: string;
  query: string;
  record: BgmTempoCandidateRecord;
}

/**
 * Sources one licensed BGM track for a reel: deterministic query from
 * mood+niche, licence-filtered ranking, download of the best candidate
 * (falling through to the next on download failure, max 3 attempts).
 * Returns an honest null + reason when search finds nothing usable or
 * every download fails — the pipeline then stays voice-only and says so.
 *
 * Batch 6: with needBeatAlignedDrop, up to maxTempoCandidates ranked
 * candidates (default 5, hard cap 8, across all fallback queries) are
 * downloaded + analysed and the first with a measured usable pulse
 * wins, even over a higher-ranked pulseless track. Without it,
 * behaviour is exactly the batch-5 path.
 */
export async function sourceBgmForReel(params: {
  creatorId: string;
  mood?: ReelMood | string;
  niche?: string;
  topic?: string;
  mode?: LicenceUseMode;
  reelDurationSec?: number;
  dataRoot?: string;
  fetchFn?: FetchFn;
  /** Batch 33: injectable DNS resolver / pinned connector for the audio search (tests). */
  pinnedResolver?: DnsResolver;
  pinnedConnector?: PinnedConnector;
  /** Audio analysis of the downloaded track (batch 5C). Default on. */
  analyzeAudio?: boolean;
  /** Injectable analyzer for tests. */
  audioAnalyzer?: (filePath: string) => Promise<BgmAudioAnalysis>;
  /** Plan needs the drop snapped to a measured beat (batch 6). */
  needBeatAlignedDrop?: boolean;
  /** Bound on candidates analysed hunting for a pulse (default 5, cap 8). */
  maxTempoCandidates?: number;
  /**
   * Batch 12D overall cap (searches + downloads + ffprobe + audio
   * analysis combined, one clock). Default BGM_SOURCING_CAP_MS
   * (45s); the pipeline shrinks it against the job deadline. Before
   * this, queries x candidates x 30s downloads x 60s analysis
   * stacked to ~2 minutes and starved every later stage. On
   * exhaustion: held fallback if one exists, else honest null +
   * reason (voice/captions only, disclosed) — never a placeholder.
   */
  budgetMs?: number;
  /** Injectable clock (tests). */
  now?: () => number;
}): Promise<BgmSourcingResult> {
  const snap = pick84(params ?? {}, ['creatorId', 'mood', 'niche', 'topic',
    'mode', 'reelDurationSec', 'dataRoot', 'fetchFn', 'pinnedResolver',
    'pinnedConnector', 'analyzeAudio', 'audioAnalyzer',
    'needBeatAlignedDrop', 'maxTempoCandidates', 'budgetMs', 'now']);
  params = snap ?? ({} as typeof params);
  const mode: LicenceUseMode = params.mode === 'personal' ? 'personal' : 'agency';
  const queries = buildBgmQueries(params);
  const failures: string[] = [];
  const needed = params.needBeatAlignedDrop === true;
  const analysisEnabled = params.analyzeAudio !== false;
  const maxCandidates = needed
    ? Math.min(
        Math.max(1, Math.floor(
          typeof params.maxTempoCandidates === 'number'
            && Number.isFinite(params.maxTempoCandidates)
            ? params.maxTempoCandidates : DEFAULT_MAX_TEMPO_CANDIDATES)),
        HARD_MAX_TEMPO_CANDIDATES
      )
    : 3;
  // Batch 84: Infinity/forged budgets clamp to the cap; a forged
  // clock (2999) far from wall time is ignored, never trusted.
  const budgetMs = typeof params.budgetMs === 'number'
    && Number.isFinite(params.budgetMs)
    ? Math.min(600_000, Math.max(0, params.budgetMs)) : BGM_SOURCING_CAP_MS;
  const wallStart = Date.now();
  let injectedStart: number | null = null;
  try {
    const t = typeof params.now === 'function' ? params.now() : NaN;
    if (typeof t === 'number' && Number.isFinite(t)
      && Math.abs(t - wallStart) <= 10 * 60_000) injectedStart = t;
  } catch { injectedStart = null; }
  const nowFn = (): number => {
    if (injectedStart === null) return Date.now();
    try {
      const t = (params.now as () => number)();
      return typeof t === 'number' && Number.isFinite(t)
        ? Math.min(Math.max(t, injectedStart), injectedStart + budgetMs + 60_000)
        : Date.now();
    } catch { return Date.now(); }
  };
  const deadlineAtMs = nowFn() + budgetMs;
  const remainingMs = () => Math.max(0, deadlineAtMs - nowFn());
  const budgetExhausted = () => remainingMs() < Math.max(1, Math.min(1_000, budgetMs / 10));
  const budgetNote =
    `BGM sourcing overall cap ${Math.round(budgetMs / 1000)}s exhausted ` +
    '(searches/downloads/analysis share one clock); no further candidates tried.';
  const considered: BgmTempoCandidateRecord[] = [];
  // Batch 33: one search-transport disclosure per run, appended to
  // the result note / failure reason (deduped by equality).
  let searchTransportDisclosure = '';
  // Batch 34: same for the download transport (pinned vs injected).
  let downloadTransportDisclosure = '';
  let candidatesAnalysed = 0;
  let attempted = 0;
  let fallback: HeldCandidate | null = null;
  let lastResort: HeldCandidate | null = null;

  const tempoReport = (
    beatAlignedDropPossible: boolean,
    disclosure: string
  ): BgmTempoReport => ({
    needed,
    beatAlignedDropPossible,
    candidatesAnalysed,
    maxCandidates,
    considered,
    disclosure,
  });

  if (!validCreatorId84(params.creatorId)) {
    return {
      asset: null, filePath: null, candidate: null, query: queries[0],
      reason: 'No usable licensed BGM found (creator id corrupt — sourcing withheld). Reel stays voice-only; no AI music substituted.',
      tempo: tempoReport(false, 'creator id corrupt; no BGM attached.'),
    };
  }
  const buildResult = (held: HeldCandidate, tempo: BgmTempoReport): BgmSourcingResult => {
    const { candidate } = held.downloaded;
    const metaFit = bgmMoodFit(candidate, params);
    const audioFitScore = held.analysis ? bgmAudioMoodFit(held.analysis, params).score : null;
    return {
      ...held.downloaded,
      query: held.query,
      analysis: held.analysis,
      tempo,
      note:
        `BGM "${candidate.title}" by ${candidate.creatorCredit} (${candidate.licence}` +
        `${candidate.licenceUrl ? `, ${candidate.licenceUrl}` : ''}) via Openverse/${candidate.provider}; ` +
        `source ${candidate.sourcePageUrl}. Mood fit ${metaFit.score + (audioFitScore ?? 0)} ` +
        `(metadata ${metaFit.score}: ${metaFit.reasons.join('; ') || 'no metadata signal'}; ${held.analysisNote}). ` +
        `Tempo: ${tempo.disclosure}` +
        (searchTransportDisclosure ? ` ${searchTransportDisclosure}` : '') +
        (downloadTransportDisclosure ? ` ${downloadTransportDisclosure}` : ''),
    };
  };

  const discard = (held: HeldCandidate | null, outcome: BgmTempoCandidateOutcome): void => {
    if (!held) return;
    held.record.outcome = outcome;
    try { fs.unlinkSync(held.downloaded.filePath); } catch { /* unrecorded file; best effort */ }
  };

  for (const query of queries) {
    if (needed && analysisEnabled && attempted >= maxCandidates) break;
    if (budgetExhausted()) {
      failures.push(budgetNote);
      break;
    }
    let candidates: BgmCandidate[];
    try {
      candidates = await searchOpenverseAudio(query, {
        mode,
        fetchFn: params.fetchFn,
        pinnedResolver: params.pinnedResolver,
        pinnedConnector: params.pinnedConnector,
        onDisclosure: (note) => { searchTransportDisclosure = safeScreenedText(note, 300, ''); },
        // Batch 13C: a search may not eat the download budget either.
        timeoutMs: Math.min(remainingMs(), 8_000),
      });
    } catch (err) {
      failures.push(`search "${query}" failed: ${err84(err)}`);
      continue;
    }
    const ranked = rankBgmCandidates(candidates, { mode, reelDurationSec: params.reelDurationSec, mood: params.mood, niche: params.niche, topic: params.topic });
    if (ranked.length === 0) {
      failures.push(
        `search "${query}" returned ${candidates.length} track(s), none usable for ${mode} mode` +
          (mode === 'agency' ? ' (NC/ND/unknown filtered)' : ' (duration unsuitable)')
      );
      continue;
    }
    const room = needed && analysisEnabled ? maxCandidates - attempted : 3;
    const attempts = ranked.slice(0, Math.max(0, room));
    for (let attempt = 0; attempt < attempts.length; attempt++) {
      if (budgetExhausted()) {
        failures.push(budgetNote);
        break;
      }
      const candidate = attempts[attempt];
      attempted += 1;
      const record: BgmTempoCandidateRecord = {
        candidateId: candidate.id,
        title: candidate.title,
        creatorCredit: candidate.creatorCredit,
        provider: candidate.provider,
        licence: candidate.licence,
        licenceUrl: candidate.licenceUrl,
        sourcePageUrl: candidate.sourcePageUrl,
        attribution: candidate.attribution,
        analysed: false,
        bpm: null,
        bpmConfidence: null,
        tempoDetectable: false,
        outcome: 'download-failed',
        reason: 'not attempted',
      };
      considered.push(record);
      let downloaded: DownloadedBgm;
      try {
        downloaded = await downloadBgmCandidate({
          creatorId: params.creatorId,
          candidate,
          moodTag: typeof params.mood === 'string' ? params.mood : undefined,
          mode,
          dataRoot: params.dataRoot,
          fetchFn: params.fetchFn,
          pinnedResolver: params.pinnedResolver,
          pinnedConnector: params.pinnedConnector,
          onDisclosure: (note) => { downloadTransportDisclosure = safeScreenedText(note, 300, ''); },
          // Batch 13C: bounded share of the cap (see
          // bgmAttemptTimeoutMs) — one hanging download can no
          // longer starve every later candidate/query.
          timeoutMs: bgmAttemptTimeoutMs(remainingMs(), attempts.length - attempt),
        });
      } catch (err) {
        record.reason = `download failed: ${err84(err)}`;
        failures.push(`download "${safeScreenedText(candidate.title, 80, 'track withheld')}" failed: ${err84(err)}`);
        continue;
      }
      // Batch 5C: measure the actual audio (BPM/beats/energy) instead
      // of trusting metadata alone. Analysis failure is disclosed and
      // the metadata read stands; a strongly mismatched measured
      // tempo/energy sends us to the next candidate while attempts
      // remain (licence gate already passed for every attempt).
      let analysis: BgmAudioAnalysis | null = null;
      let analysisNote = 'audio analysis off; metadata-only read';
      if (analysisEnabled) {
        record.analysed = true;
        candidatesAnalysed += 1;
        try {
          const analysisBudgetMs = Math.min(
            remainingMs(),
            Math.max(4_000, Math.floor(remainingMs() / 2))
          );
          const analyzer =
            params.audioAnalyzer ??
            ((filePath: string) => analyzeBgmFile({ filePath, timeoutMs: analysisBudgetMs }));
          // Batch 12D: analysis shares the overall clock — a hung
          // analyzer/ffmpeg cannot outlive the cap (the underlying
          // ffmpeg is also timeout-capped; an injected analyzer that
          // ignores it is abandoned, disclosed as unavailable).
          analysis = await Promise.race([
            analyzer(downloaded.filePath),
            new Promise<never>((_resolve, reject) => {
              const t = setTimeout(
                () => reject(new Error(`BGM audio analysis exceeded the ${Math.round(budgetMs / 1000)}s sourcing cap`)),
                Math.max(1, analysisBudgetMs)
              );
              t.unref?.();
            }),
          ]);
          // Batch 84: corrupt analysis values never persist on the
          // asset or echo in the note (NaN bpm / 999 confidence).
          const tempoCheck = assessTempoDetectability(analysis);
          const beats = Array.isArray(analysis.beatTimestampsSec)
            ? analysis.beatTimestampsSec.slice(0, 2000).filter(
              (b) => typeof b === 'number' && Number.isFinite(b)
                && b >= 0 && b <= BGM_MAX_DURATION_SEC) : [];
          downloaded.asset.bpm = tempoCheck.bpm;
          downloaded.asset.bpmConfidence = tempoCheck.bpmConfidence ?? undefined;
          downloaded.asset.bpmNote = safeScreenedText(analysis.note, 200, 'tempo note withheld');
          downloaded.asset.beatTimestampsSec = beats;
          analysis = {
            ...analysis,
            bpm: tempoCheck.bpm,
            bpmConfidence: tempoCheck.bpmConfidence ?? 0,
            beatTimestampsSec: beats,
            energy01: typeof analysis.energy01 === 'number'
              && Number.isFinite(analysis.energy01)
              ? Math.min(1, Math.max(0, analysis.energy01)) : 0,
            onsetDensityPerSec: typeof analysis.onsetDensityPerSec === 'number'
              && Number.isFinite(analysis.onsetDensityPerSec)
              ? Math.min(100, Math.max(0, analysis.onsetDensityPerSec)) : 0,
          };
          const audioFit = bgmAudioMoodFit(analysis, params);
          analysisNote =
            `audio analysis: ${tempoCheck.bpm !== null ? `${tempoCheck.bpm} BPM (confidence ${Math.round((tempoCheck.bpmConfidence ?? 0) * 100)}%, ${beats.length} beat markers)` : 'no tempo detected'}; ` +
            `energy ${analysis.energy01.toFixed(2)}, onset density ${analysis.onsetDensityPerSec}/s; audio mood fit ${audioFit.score} (${audioFit.reasons.map((r) => safeScreenedText(r, 120, 'signal withheld')).join('; ')})`;
        } catch (err) {
          analysis = null;
          analysisNote = `audio analysis unavailable (${err84(err)}); metadata-only read`;
        }
      }
      const tempo = assessTempoDetectability(analysisEnabled ? analysis : null);
      record.bpm = tempo.bpm;
      record.bpmConfidence = tempo.bpmConfidence;
      record.tempoDetectable = tempo.detectable;
      record.reason = tempo.reason;
      const audioFitScore = analysis ? bgmAudioMoodFit(analysis, params).score : null;
      const moodMismatch = audioFitScore !== null && audioFitScore <= -2;
      const held: HeldCandidate = { downloaded, analysis, analysisNote, query, record };

      if (needed && analysisEnabled) {
        if (tempo.detectable && !moodMismatch) {
          record.outcome = 'selected-tempo';
          discard(fallback, 'superseded-by-tempo-candidate');
          discard(lastResort, 'superseded-by-tempo-candidate');
          fallback = null;
          lastResort = null;
          return buildResult(
            held,
            tempoReport(
              true,
              `beat-aligned drop requested; analysed ${candidatesAnalysed} of up to ${maxCandidates} candidate(s) ` +
                `and selected "${safeScreenedText(candidate.title, 80, 'track withheld')}" — ${tempo.reason}. ` +
                `Licence recorded for all ${considered.length} candidate(s) considered.`
            )
          );
        }
        if (moodMismatch) {
          failures.push(
            `measured audio of "${safeScreenedText(candidate.title, 80, 'track withheld')}" mismatches the mood (audio fit ${audioFitScore}); trying next candidate`
          );
          if (!lastResort) {
            record.outcome = 'mood-mismatch';
            lastResort = held;
          } else {
            discard(held, 'mood-mismatch');
          }
          continue;
        }
        // Acceptable track, no usable pulse: hold the best-ranked one
        // as fallback and keep hunting within the bound.
        if (!fallback) {
          record.outcome = 'fallback-selected';
          fallback = held;
        } else {
          discard(held, 'no-pulse-not-selected');
        }
        continue;
      }

      // Batch-5 path (no beat requirement, or analysis off): first
      // acceptable candidate wins; measured mismatch tries the next.
      if (moodMismatch && attempt < attempts.length - 1) {
        failures.push(
          `measured audio of "${safeScreenedText(candidate.title, 80, 'track withheld')}" mismatches the mood (audio fit ${audioFitScore}); trying next candidate`
        );
        discard(held, 'mood-mismatch');
        continue;
      }
      record.outcome = 'selected';
      const disclosure = !needed
        ? `beat-aligned drop not requested; ${tempo.reason}.`
        : 'beat-aligned drop requested but audio analysis is off, so tempo was not verified; drop will NOT be beat-aligned.';
      return buildResult(held, tempoReport(needed ? false : tempo.detectable, disclosure));
    }
  }

  if (needed && analysisEnabled && (fallback || lastResort)) {
    const held = fallback ?? lastResort!;
    const other = fallback ? lastResort : null;
    discard(other, 'mood-mismatch');
    held.record.outcome = 'fallback-selected';
    return buildResult(
      held,
      tempoReport(
        false,
        (failures.includes(budgetNote) ? `${budgetNote} ` : '') +
          `beat-aligned drop requested but none of the ${candidatesAnalysed} analysed candidate(s) ` +
          `(bound ${maxCandidates}) had a detectable pulse in the usable ` +
          `${TEMPO_USABLE_BPM_RANGE[0]}–${TEMPO_USABLE_BPM_RANGE[1]} BPM range; ` +
          `selected best-ranked fallback "${safeScreenedText(held.downloaded.candidate.title, 80, 'track withheld')}" (${held.record.reason}) — ` +
          `drop will NOT be beat-aligned. Licence recorded for all ${considered.length} candidate(s) considered.`
      )
    );
  }

  return {
    asset: null,
    filePath: null,
    candidate: null,
    query: queries[0],
        reason: `No usable licensed BGM found (${failures.join('; ') || 'no results'}). Reel stays voice-only; no AI music substituted.${searchTransportDisclosure ? ` ${searchTransportDisclosure}` : ''}`,
    tempo: tempoReport(
      false,
      needed
        ? `beat-aligned drop requested; ${candidatesAnalysed} candidate(s) analysed (bound ${maxCandidates}), none usable — no BGM attached, drop not beat-aligned.`
        : 'beat-aligned drop not requested; no BGM attached.'
    ),
  };
}

/**
 * Batch 13C: reuse fallback. When fresh sourcing fails inside the
 * deadline cap (B11 live: two download timeouts exhausted 45s, reel
 * shipped with NO music although a licence-recorded calm track from
 * the B10 run already sat in workspace materials), the pipeline may
 * reuse an already-sourced licensed track instead of shipping
 * silence. This picker is pure and licence-strict:
 * - only kind 'licensed_music_track' with a licence usable in agency
 *   mode (NC/ND/unknown never reused for a commercial reel);
 * - sleep/children signals (lullaby etc.) excluded outside calm, and
 *   even in calm they rank last (batch 4 lesson);
 * - mood-tag match first, then measured BPM inside the mood band
 *   (half/double-time counts), then most recently added.
 * File existence is the caller's check (it owns the data root); a
 * missing file must never be recorded as attached music.
 */
export function pickReusableLicensedBgm(
  materials: AssetProvenance[],
  opts: { mood?: ReelMood | string }
): AssetProvenance | null {
  const snapO = pick84(opts ?? {}, ['mood']) ?? {};
  const mood = clean84(snapO.mood, 40);
  const band = MOOD_TEMPO_BANDS[mood];
  const bpmInBand = (bpm: unknown): boolean => {
    if (!band || typeof bpm !== 'number' || !Number.isFinite(bpm)
      || bpm < 30 || bpm > 240) return false;
    return [bpm, bpm / 2, bpm * 2].some((v) => v >= band[0] - 10 && v <= band[1] + 10);
  };
  if (!Array.isArray(materials)) return null;
  // Batch 84: provenance is validated, not trusted — a forged CC0
  // guarantee-phone asset dated 2999 with a secret-query URL is
  // never picked. Real minted assets carry commercialAllowed:true,
  // a local /api/creators/<slug>/audio/<file> URL and a past
  // addedAt; anything else is not reusable evidence.
  const wall = Date.now();
  const usable: Array<{ m: AssetProvenance; addedMs: number }> = [];
  for (const entry of materials.slice(0, 200)) {
    const m = pick84(entry ?? {}, ['kind', 'licence', 'commercialAllowed',
      'mediaUrl', 'title', 'tags', 'moodTag', 'bpm', 'addedAt', 'id',
      'creatorCredit', 'source', 'sourcePageUrl']);
    if (!m || m.kind !== 'licensed_music_track') continue;
    if (m.commercialAllowed !== true) continue;
    if (typeof m.licence !== 'string' || m.licence.length > 160
      || isScreenedText(m.licence)
      || !licenceUsableForMode(m.licence, 'agency')
      || !commercialAllowedForLicence(m.licence)) continue;
    if (typeof m.mediaUrl !== 'string' || m.mediaUrl.length > 512
      || !/^\/api\/creators\/[A-Za-z0-9][A-Za-z0-9._-]{0,119}\/audio\/[A-Za-z0-9][A-Za-z0-9._-]{0,159}$/.test(m.mediaUrl)
      || m.mediaUrl.includes('..')) continue;
    if (!clean84(m.title, 140)) continue;
    if (!Array.isArray(m.tags) || m.tags.length > 32
      || m.tags.some((t) => typeof t !== 'string' || isScreenedText(t.slice(0, 80)))) continue;
    const addedMs = typeof m.addedAt === 'string' && m.addedAt.length <= 64
      ? Date.parse(m.addedAt) : NaN;
    if (!Number.isFinite(addedMs) || addedMs < Date.parse('2000-01-01')
      || addedMs > wall + 5 * 60_000) continue;
    usable.push({ m: entry, addedMs });
  }
  if (!usable.length) return null;
  const score = (m: AssetProvenance): number => {
    const snap: Partial<AssetProvenance> = pick84(m, ['moodTag', 'bpm', 'title', 'tags']) ?? {};
    let sc = 0;
    if (mood && snap.moodTag === mood) sc += 4;
    if (bpmInBand(snap.bpm)) sc += 2;
    if (typeof snap.bpm === 'number' && Number.isFinite(snap.bpm)
      && snap.bpm >= 30 && snap.bpm <= 240) sc += 1;
    const hay = `${clean84(snap.title, 140)} ${(Array.isArray(snap.tags) ? snap.tags.slice(0, 32) : []).map((t: string) => clean84(t, 80)).join(' ')}`.toLowerCase();
    if (SLEEP_WORDS.some((w) => hay.includes(w))) sc -= mood === 'calm' ? 3 : 10;
    if (DARK_WORDS.some((w) => hay.includes(w))) sc -= 4;
    return sc;
  };
  const best = [...usable].sort(
    (a, b) => score(b.m) - score(a.m) || b.addedMs - a.addedMs,
  )[0].m;
  // Copy: callers cannot poison the workspace material via the pick.
  const snapBest = pick84(best, Object.keys(best)) ?? best;
  return { ...snapBest, tags: [...(snapBest.tags ?? [])] };
}
