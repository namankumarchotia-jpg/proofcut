/**
 * Batch 31B — trend-sound catalogue supplier (production surface).
 *
 * Batch 30 wired guardedTrendSoundMatch into modesPipeline, but no
 * production caller supplied a catalogue, so the trend-sound read
 * never ran on real inputs. This supplier builds the catalogue
 * ONLY from recorded inputs:
 *
 *   1. Workspace materials already on the record (licence-recorded
 *      audio tracks sourced earlier, e.g. Openverse Audio): title,
 *      licence label verbatim, measured BPM, mood tag, descriptive
 *      tags, duration and detected beat timestamps are carried as
 *      recorded — nothing is inferred, and no trend claim is
 *      attached (a library track is not "trending" because it
 *      exists). Duplicate material records of the same track
 *      (same source page/title/licence) collapse to one entry and
 *      the duplicates are counted, not silently multiplied.
 *   2. Buyer-attested platform-library sounds recorded by the
 *      buyer (platform + attested date). Missing/future-dated
 *      attestation excludes the entry by name — ProofCut never
 *      invents an attestation.
 *   3. Recorded trend claims keyed by track id, each needing
 *      source + observedAt + platform (trendSoundMatch's guard
 *      still decides; the supplier additionally drops future-dated
 *      or malformed claims by name instead of laundering them).
 *
 * Honesty contract:
 * - Empty recorded input = verdict 'empty_unmeasured', catalogue
 *   [], disclosures say trend/catalogue is unmeasured. Nothing is
 *   seeded from imagination, charts, or model memory.
 * - Corrupt supply options (invalid asOfDate) = verdict
 *   'blocked_corrupt_input', catalogue [] — freshness/attestation
 *   dating cannot be checked, so nothing is supplied.
 * - Licence labels are verbatim; commercialAllowed is never
 *   asserted by the supplier (licenceRules decides in the
 *   matcher). Creator-original audio is buyer_supplied, unknown
 *   provenance is lane 'unknown' — never upgraded to licensed.
 * - Corrupt recorded fields (BPM outside 40–220, non-increasing
 *   beats, beats past duration) are dropped with disclosure, not
 *   clamped into plausible values.
 * Pure/deterministic, zero quota, no I/O.
 *
 * Batch 66 (batch65 hunt #1): asOfDate is REQUIRED (future
 * attestation/claim was supplied when it was omitted);
 * guarantee/clearance/non-commercial licence labels are
 * withheld entirely, never supplied as licensed_library;
 * phone/email/otp/invisible/injection text in any recorded
 * field excludes the record (generic reason, never echoed);
 * beat/excluded/disclosure/claim lists are bounded; a
 * corrupt asOfDate is never echoed back.
 */
import {
  isStrictIsoDate,
  type CatalogueTrackInput,
  type SoundLane,
  type TrendClaimInput,
} from './trendSoundMatch';
import {
  ownerClaimLabelUnsafe, ownerDigitPhoneHit,
} from './ownerTextFold';

export const TREND_CATALOGUE_VERSION = 'trend-catalogue-v1-2026-12-14-batch31';
export const TREND_CATALOGUE_MAX_TRACKS = 200;

/** Recorded workspace material subset the supplier reads. */
export interface RecordedMaterialLike {
  id: string;
  title: string;
  kind?: string | null;
  origin?: string | null;
  mediaKind?: string | null;
  licence?: string | null;
  creatorCredit?: string | null;
  source?: string | null;
  sourcePageUrl?: string | null;
  bpm?: number | null;
  moodTag?: string | null;
  tags?: string[] | null;
  durationSec?: number | null;
  beatTimestampsSec?: number[] | null;
  addedAt?: string | null;
}

/** A platform-library sound the buyer recorded finding in-app. */
export interface RecordedPlatformSound {
  id: string;
  title: string;
  artist?: string | null;
  platform?: string | null;
  /** YYYY-MM-DD the buyer attests they found it in-app. */
  attestedAt?: string | null;
  attestedBy?: string | null;
  bpm?: number | null;
  moodTags?: string[] | null;
  nicheTags?: string[] | null;
  durationSec?: number | null;
  /** Licence label exactly as the buyer recorded it in-app
   * (batch 32 recording UI); carried verbatim, never cleared —
   * licenceRules decides commercial use in the matcher. */
  licence?: string | null;
  /** Batch 37: the buyer's explicit confirmation, persisted with the
   * record so load can require it instead of re-attesting on their
   * behalf. Absent/false on a saved record = not attested. */
  attestationConfirmed?: boolean;
  /** Https evidence for a licence label that claims clearance
   * (CC0/cleared/commercial-allowed); the label stays verbatim and
   * is still never cleared here. */
  licenceEvidenceUrl?: string | null;
}

export interface TrendCatalogueSupplyInput {
  materials?: readonly RecordedMaterialLike[] | null;
  platformSounds?: readonly RecordedPlatformSound[] | null;
  /** Recorded trend evidence keyed by catalogue track id. */
  trendClaimsByTrackId?: Record<string, TrendClaimInput> | null;
  /** YYYY-MM-DD "today" for attestation/claim dating checks. */
  asOfDate?: string;
}

export interface TrendCatalogueExclusion {
  id: string;
  reason: string;
}

export interface TrendCatalogueSupply {
  version: string;
  verdict: 'supplied' | 'empty_unmeasured' | 'blocked_corrupt_input';
  catalogue: CatalogueTrackInput[];
  counts: {
    recordedMaterials: number;
    libraryTracks: number;
    platformSounds: number;
    duplicatesCollapsed: number;
    excluded: number;
    trendClaimsAttached: number;
    trendClaimsRejected: number;
  };
  excluded: TrendCatalogueExclusion[];
  disclosures: string[];
  approvalStatus: 'pending_creator_approval';
  autoPublish: false;
}

const clean = (v: unknown, max: number): string =>
  typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '';

// Batch 66 screen: sensitive/invisible/injection text, read on
// an NFKC-normalised copy so split spellings cannot slip past.
const INVISIBLE =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const FORMAT_STRIP =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/gu;
export function trendTextBlocked(v: unknown): boolean {
  if (typeof v !== 'string') return true;
  if (INVISIBLE.test(v)) return true;
  // Batch 107 owner fix (batch106 hunt #2): belt the shared owner
  // fold — secret/token labels incl. squashed/leet forms
  // (secret_hunter2, s3cret, tokenabc123, label+code without a
  // colon), guaranteeing inflections, leet clearance (cl34red),
  // override alongside disregard/forget injection, spelled
  // phone — plus digit-script phone folded to ASCII. Such
  // title/licence/credit/source/attestedBy/claim text excludes
  // the record and never enters the licensed_library or platform
  // lane verbatim. Bare noun prose ("secret ingredient", "queue
  // token counter", "cleared the desk") still passes.
  if (ownerClaimLabelUnsafe(v) || ownerDigitPhoneHit(v)) return true;
  const norm = v.normalize('NFKC').replace(FORMAT_STRIP, '');
  if (/\b(ignore|disregard|forget)\s+(all\s+)?(previous|prior|above)\b|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i.test(norm)) return true;
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(norm)) return true;
  if (/\b(otp|cvv|password|passwd|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(norm)) return true;
  return (norm.match(/\+?\d[\d .-]{7,}\d/g) ?? [])
    .some((run) => run.replace(/\D/g, '').length >= 9);
}
/** Licence labels that must never enter any supplied lane. */
const LICENCE_WITHHELD =
  /\bguarantee[ds]?\b|\b(all rights cleared|rights cleared|cleared for (commercial|use)|fully cleared|licen[cs]e cleared|clearance granted)\b|\bcc[- ]by[- ](nc|nd)\b|\bnon[- ]?commercial\b|\bpersonal use only\b|\b(no|not for) commercial use\b/i;
// Batch 107: licenceBlocked inherits the widened trendTextBlocked
// above, so guaranteeing/leet-clearance/secret-token-label licence
// text is withheld here too, never supplied verbatim as licensed.
const licenceBlocked = (v: unknown): boolean =>
  typeof v === 'string' && v.trim().length > 0
  && (trendTextBlocked(v)
    || LICENCE_WITHHELD.test(v.normalize('NFKC').replace(FORMAT_STRIP, '')));
/** Optional recorded text: absent/empty ok, present must screen clean. */
const optTextOk = (v: unknown, max: number): boolean =>
  v === undefined || v === null
  || (typeof v === 'string' && v.length <= max && !trendTextBlocked(v));
const tagsOk = (v: unknown): boolean =>
  v === undefined || v === null
  || (Array.isArray(v) && v.length <= 100
    && v.every((t) => typeof t === 'string' && t.length <= 60 && !trendTextBlocked(t)));
export const TREND_CATALOGUE_MAX_BEATS = 2000;
export const TREND_CATALOGUE_MAX_EXCLUDED = 200;
export const TREND_CATALOGUE_MAX_DISCLOSURES = 100;
export const TREND_CATALOGUE_MAX_CLAIMS = 500;

/** Source/provider tags that describe provenance, not mood/niche. */
const NON_DESCRIPTIVE_TAGS = new Set([
  'openverse_audio',
  'freesound',
  'jamendo',
  'pixabay',
  'pexels',
  'youtube',
  'instagram',
  'licensed_audio',
  'creator_original',
]);

function descriptiveTags(material: RecordedMaterialLike): string[] {
  const out: string[] = [];
  const push = (raw: unknown) => {
    const tag = clean(raw, 60).toLowerCase().replace(/[\s-]+/g, '_');
    if (tag && !NON_DESCRIPTIVE_TAGS.has(tag) && !out.includes(tag)) out.push(tag);
  };
  push(material.moodTag);
  for (const t of (Array.isArray(material.tags) ? material.tags : []).slice(0, 100)) push(t);
  return out.slice(0, 24);
}

function usableBpm(
  bpm: number | null | undefined,
  id: string,
  disclosures: string[],
): number | null {
  if (bpm == null) return null;
  if (typeof bpm === 'number' && Number.isFinite(bpm) && bpm >= 40 && bpm <= 220) return bpm;
  disclosures.push(
    `Track ${id}: recorded BPM is outside the usable 40–220 range (value withheld) — supplied as unmeasured, not clamped.`,
  );
  return null;
}

function usableBeats(
  beats: number[] | null | undefined,
  durationSec: number | null,
  id: string,
  disclosures: string[],
): number[] | undefined {
  if (!Array.isArray(beats) || beats.length === 0) return undefined;
  if (beats.length > TREND_CATALOGUE_MAX_BEATS) {
    disclosures.push(
      `Track ${id}: recorded beat timestamps exceed the ${TREND_CATALOGUE_MAX_BEATS}-beat bound — beats dropped with disclosure, track supplied without a beat map.`,
    );
    return undefined;
  }
  const corrupt =
    !beats.every((b) => typeof b === 'number' && Number.isFinite(b) && b >= 0 && b <= 3600) ||
    beats.some((b, i) => i > 0 && b <= beats[i - 1]) ||
    (durationSec !== null && beats.some((b) => b > durationSec));
  if (corrupt) {
    disclosures.push(
      `Track ${id}: recorded beat timestamps are corrupt (negative/non-finite/non-increasing/past duration) — beats dropped with disclosure, track supplied without a beat map.`,
    );
    return undefined;
  }
  return [...beats];
}

function laneForMaterial(material: RecordedMaterialLike): SoundLane {
  if (material.origin === 'creator_original') return 'buyer_supplied';
  const licence = clean(material.licence, 200);
  const provenance = clean(material.source, 500) || clean(material.sourcePageUrl, 500);
  // Licensed-library lane requires a recorded licence label AND
  // recorded provenance; either missing stays unknown, never upgraded.
  if (licence && provenance && material.origin !== 'third_party_reference') {
    return 'licensed_library';
  }
  return 'unknown';
}

// Batch 107 owner fix (batch106 hunt #2): input/records are
// snapshotted getter-safely — a throwing getter fails closed
// blocked_corrupt_input generic, never echoing — and asOfDate is
// bound to a sane non-future horizon against the real clock, so
// a forged 2999 asOf cannot supply future attestations/claims.
const snapRecord = (
  v: unknown, keys: string[],
): Record<string, unknown> | null => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const src = v as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const k of keys) {
    const val = src[k];
    // Copy arrays once (capped past every bound checked below:
    // tags 100, beats 2000) so element getters cannot re-fire.
    out[k] = Array.isArray(val) ? val.slice(0, 2001) : val;
  }
  return out;
};
const MATERIAL_KEYS = ['id', 'title', 'kind', 'origin', 'mediaKind',
  'licence', 'creatorCredit', 'source', 'sourcePageUrl', 'bpm',
  'moodTag', 'tags', 'durationSec', 'beatTimestampsSec', 'addedAt'];
const SOUND_KEYS = ['id', 'title', 'artist', 'platform', 'attestedAt',
  'attestedBy', 'bpm', 'moodTags', 'nicheTags', 'durationSec',
  'licence', 'attestationConfirmed', 'licenceEvidenceUrl'];
const CLAIM_KEYS = ['claim', 'source', 'platform', 'observedAt', 'metric'];

export function supplyTrendCatalogue(
  input: TrendCatalogueSupplyInput,
): TrendCatalogueSupply {
  try {
    return supplyTrendCatalogueInner(input);
  } catch {
    return {
      version: TREND_CATALOGUE_VERSION,
      verdict: 'blocked_corrupt_input',
      catalogue: [],
      counts: {
        recordedMaterials: 0, libraryTracks: 0, platformSounds: 0,
        duplicatesCollapsed: 0, excluded: 0,
        trendClaimsAttached: 0, trendClaimsRejected: 0,
      },
      excluded: [],
      disclosures: [
        'Catalogue supply blocked: recorded input was corrupt/unreadable (value withheld, never echoed) — attestation/trend dating cannot be checked, nothing supplied.',
      ],
      approvalStatus: 'pending_creator_approval',
      autoPublish: false,
    };
  }
}

function supplyTrendCatalogueInner(
  input: TrendCatalogueSupplyInput,
): TrendCatalogueSupply {
  const disclosures: string[] = [
    'Trend catalogue is supplied only from recorded inputs (workspace licence-recorded audio materials, buyer-attested platform sounds, recorded trend claims). No track, trend claim, BPM, licence or attestation is invented; trend status without dated evidence is unknown and earns no bonus.',
  ];
  const excluded: TrendCatalogueExclusion[] = [];
  const counts: TrendCatalogueSupply['counts'] = {
    recordedMaterials: 0,
    libraryTracks: 0,
    platformSounds: 0,
    duplicatesCollapsed: 0,
    excluded: 0,
    trendClaimsAttached: 0,
    trendClaimsRejected: 0,
  };
  const finish = (
    verdict: TrendCatalogueSupply['verdict'],
    catalogue: CatalogueTrackInput[],
  ): TrendCatalogueSupply => ({
    version: TREND_CATALOGUE_VERSION,
    verdict,
    catalogue,
    counts: { ...counts, excluded: excluded.length },
    // Batch 66: lists bounded; counts above keep the true totals.
    excluded: excluded.slice(0, TREND_CATALOGUE_MAX_EXCLUDED),
    disclosures: disclosures.length > TREND_CATALOGUE_MAX_DISCLOSURES
      ? [...disclosures.slice(0, TREND_CATALOGUE_MAX_DISCLOSURES - 1),
        'Further catalogue disclosures withheld at the disclosure bound — counts above are the totals.']
      : disclosures,
    approvalStatus: 'pending_creator_approval',
    autoPublish: false,
  });

  const inputRec = (input && typeof input === 'object' && !Array.isArray(input))
    ? input as unknown as Record<string, unknown> : null;
  const asOfRaw = inputRec?.asOfDate;
  const materialsRaw = inputRec?.materials;
  const platformSoundsRaw = inputRec?.platformSounds;
  const claimsRaw = inputRec?.trendClaimsByTrackId;
  // Sane non-future horizon vs the real clock (production callers
  // pass UTC today): a forged 2999 asOf is corrupt input, so it
  // can never supply a future attestation or trend claim.
  const todayUtc = new Date().toISOString().slice(0, 10);
  if (!inputRec
    || !isStrictIsoDate(asOfRaw)
    || (asOfRaw as string) < '2000-01-01'
    || (asOfRaw as string) > todayUtc
    || (materialsRaw !== undefined && materialsRaw !== null && !Array.isArray(materialsRaw))
    || (platformSoundsRaw !== undefined && platformSoundsRaw !== null && !Array.isArray(platformSoundsRaw))
    || (claimsRaw !== undefined && claimsRaw !== null
      && (typeof claimsRaw !== 'object' || Array.isArray(claimsRaw)))) {
    disclosures.push(
      'Catalogue supply blocked: a strict YYYY-MM-DD asOfDate is required (missing/corrupt/future-dated value withheld, never echoed) and recorded inputs must be lists — attestation/trend dating cannot be checked, nothing supplied.',
    );
    return finish('blocked_corrupt_input', []);
  }
  const asOfDate = asOfRaw as string; // required + strict + non-future above

  const catalogue: CatalogueTrackInput[] = [];
  const seenTrackKeys = new Map<string, string>();

  // 1. Recorded workspace audio materials.
  const materials = Array.isArray(materialsRaw) ? materialsRaw : [];
  counts.recordedMaterials = materials.length;
  if (materials.length > 500) {
    disclosures.push('Recorded materials exceed the 500-record bound — excess records not supplied.');
  }
  for (const rawMaterial of materials.slice(0, 500)) {
    const material = snapRecord(rawMaterial, MATERIAL_KEYS) as
      unknown as RecordedMaterialLike | null;
    if (catalogue.length >= TREND_CATALOGUE_MAX_TRACKS) {
      disclosures.push(
        `Catalogue capped at ${TREND_CATALOGUE_MAX_TRACKS} tracks; further recorded materials were not supplied.`,
      );
      break;
    }
    const id = clean(material?.id, 160);
    const title = clean(material?.title, 300);
    const isAudio =
      material?.mediaKind === 'audio' || material?.kind === 'licensed_music_track';
    if (!isAudio || !material) continue; // visual/text materials are not sound catalogue input
    if (!id || !title) {
      excluded.push({ id: id && !trendTextBlocked(id) ? id : '(withheld id)', reason: 'recorded audio material has no usable id/title' });
      continue;
    }
    // Batch 66: sensitive/invisible/injection recorded text, or a
    // guarantee/clearance/non-commercial licence label, withholds
    // the whole record — never supplied, never echoed, and never
    // laundered into the licensed_library lane.
    if (trendTextBlocked(material.id) || trendTextBlocked(material.title)
      || !optTextOk(material.creatorCredit, 200) || !optTextOk(material.source, 500)
      || !optTextOk(material.sourcePageUrl, 500) || !optTextOk(material.moodTag, 60)
      || !optTextOk(material.kind, 80) || !optTextOk(material.origin, 80)
      || !optTextOk(material.mediaKind, 80) || !tagsOk(material.tags)
      || licenceBlocked(material.licence)) {
      excluded.push({
        id: trendTextBlocked(material.id) ? '(withheld id)' : id,
        reason: 'recorded audio material withheld: sensitive/invisible/injection text or a guarantee/clearance/non-commercial licence label (text withheld, never echoed; licence honesty — commercial use is never cleared here)',
      });
      continue;
    }
    // Batch 51: duplicate material ids both entered (a trend
    // claim then binds whichever came first). First kept, rest
    // excluded by name.
    if (catalogue.some((t) => t.id === id)) {
      counts.duplicatesCollapsed += 1;
      excluded.push({ id, reason: 'duplicate material id — first recorded entry kept, duplicate not supplied' });
      continue;
    }
    // Batch 51: an overlong licence label was silently truncated
    // at 200 chars, cutting a restrictive tail (laundering).
    // Reject the record instead of supplying a cut label.
    if (typeof material.licence === 'string' && material.licence.trim().length > 200) {
      excluded.push({
        id,
        reason: 'recorded licence label is over 200 chars — excluded rather than truncated, so a restrictive tail is never cut off',
      });
      continue;
    }
    const licence = clean(material.licence, 200);
    const dedupeKey = [
      clean(material.sourcePageUrl, 500).toLowerCase(),
      title.toLowerCase(),
      licence.toLowerCase(),
    ].join('|');
    const prior = seenTrackKeys.get(dedupeKey);
    if (prior) {
      counts.duplicatesCollapsed += 1;
      excluded.push({
        id,
        reason: `duplicate recorded material of track ${prior} (same source page/title/licence) — collapsed to one catalogue entry, not multiplied`,
      });
      continue;
    }
    seenTrackKeys.set(dedupeKey, id);
    const durationSec =
      typeof material.durationSec === 'number' &&
      Number.isFinite(material.durationSec) &&
      material.durationSec > 0 && material.durationSec <= 3600
        ? material.durationSec
        : null;
    const beats = usableBeats(material.beatTimestampsSec, durationSec, id, disclosures);
    catalogue.push({
      id,
      title,
      artist: clean(material.creatorCredit, 200) || undefined,
      lane: laneForMaterial(material),
      bpm: usableBpm(material.bpm, id, disclosures),
      moodTags: descriptiveTags(material),
      // Niche fit is not recorded on library materials; supplying
      // descriptive tags as niche tags would invent a niche claim.
      nicheTags: [],
      energy: null,
      durationSec,
      licence: licence || undefined,
      // commercialAllowed deliberately not asserted: licenceRules
      // decides from the verbatim label in the matcher.
      beatTimesSec: beats,
      beatSource: beats ? 'detected' : 'none',
      trendClaim: null,
      attestation: null,
    });
    counts.libraryTracks += 1;
  }

  // 2. Buyer-attested platform-library sounds.
  const platformSounds = Array.isArray(platformSoundsRaw) ? platformSoundsRaw : [];
  if (platformSounds.length > 500) {
    disclosures.push('Recorded platform sounds exceed the 500-record bound — excess records not supplied.');
  }
  for (const rawSound of platformSounds.slice(0, 500)) {
    const sound = snapRecord(rawSound, SOUND_KEYS) as
      unknown as RecordedPlatformSound | null;
    if (catalogue.length >= TREND_CATALOGUE_MAX_TRACKS) {
      disclosures.push(
        `Catalogue capped at ${TREND_CATALOGUE_MAX_TRACKS} tracks; further platform sounds were not supplied.`,
      );
      break;
    }
    const id = clean(sound?.id, 160);
    const title = clean(sound?.title, 300);
    const platform = clean(sound?.platform, 80);
    const attestedAt = clean(sound?.attestedAt, 40);
    if (!id || !title || !sound) {
      excluded.push({ id: id && !trendTextBlocked(id) ? id : '(withheld id)', reason: 'recorded platform sound has no usable id/title' });
      continue;
    }
    if (trendTextBlocked(sound.id) || trendTextBlocked(sound.title)
      || !optTextOk(sound.artist, 200) || !optTextOk(sound.platform, 80)
      || !optTextOk(sound.attestedBy, 200) || !optTextOk(sound.licenceEvidenceUrl, 500)
      || !tagsOk(sound.moodTags) || !tagsOk(sound.nicheTags)
      || licenceBlocked(sound.licence)) {
      excluded.push({
        id: trendTextBlocked(sound.id) ? '(withheld id)' : id,
        reason: 'recorded platform sound withheld: sensitive/invisible/injection text or a guarantee/clearance/non-commercial licence label (text withheld, never echoed)',
      });
      continue;
    }
    if (catalogue.some((t) => t.id === id)) {
      counts.duplicatesCollapsed += 1;
      excluded.push({ id, reason: 'duplicate catalogue id — first recorded entry kept' });
      continue;
    }
    if (!platform || !attestedAt || !isStrictIsoDate(attestedAt)) {
      excluded.push({
        id,
        reason:
          'platform sound has no valid buyer attestation (platform + strict YYYY-MM-DD attestedAt) — excluded, attestation is never invented',
      });
      continue;
    }
    // Batch 51: attestationConfirmed:false/absent sounds were
    // supplied as buyer-attested anyway. The buyer's explicit
    // confirmation is required; absent/false = not attested.
    if (sound?.attestationConfirmed !== true) {
      excluded.push({
        id,
        reason:
          'platform sound has no confirmed buyer attestation (attestationConfirmed is not true) — excluded, never supplied as buyer-attested',
      });
      continue;
    }
    if (typeof sound.licence === 'string' && sound.licence.trim().length > 200) {
      excluded.push({
        id,
        reason: 'recorded licence label is over 200 chars — excluded rather than truncated, so a restrictive tail is never cut off',
      });
      continue;
    }
    if (attestedAt > asOfDate) {
      excluded.push({
        id,
        reason: `platform attestation is future-dated (${attestedAt} after asOf ${asOfDate}) — excluded`,
      });
      continue;
    }
    const durationSec =
      typeof sound.durationSec === 'number' &&
      Number.isFinite(sound.durationSec) &&
      sound.durationSec > 0 && sound.durationSec <= 3600
        ? sound.durationSec
        : null;
    catalogue.push({
      id,
      title,
      artist: clean(sound.artist, 200) || undefined,
      lane: 'platform_audio_library',
      bpm: usableBpm(sound.bpm, id, disclosures),
      moodTags: (Array.isArray(sound.moodTags) ? sound.moodTags : [])
        .slice(0, 100).map((t: string) => clean(t, 60).toLowerCase().replace(/[\s-]+/g, '_'))
        .filter(Boolean)
        .slice(0, 24),
      nicheTags: (Array.isArray(sound.nicheTags) ? sound.nicheTags : [])
        .slice(0, 100).map((t: string) => clean(t, 60).toLowerCase().replace(/[\s-]+/g, '_'))
        .filter(Boolean)
        .slice(0, 24),
      energy: null,
      durationSec,
      licence: clean(sound.licence, 200) || undefined,
      beatSource: 'none',
      trendClaim: null,
      attestation: { platform, attestedAt },
    });
    counts.platformSounds += 1;
  }

  // 3. Recorded trend claims, attached only when complete and dated.
  const claims = (claimsRaw ?? {}) as Record<string, TrendClaimInput>;
  if (claims && typeof claims === 'object' && !Array.isArray(claims)) {
    const claimEntries = Object.entries(claims);
    if (claimEntries.length > TREND_CATALOGUE_MAX_CLAIMS) {
      counts.trendClaimsRejected += claimEntries.length - TREND_CATALOGUE_MAX_CLAIMS;
      disclosures.push(
        `Recorded trend claims exceed the ${TREND_CATALOGUE_MAX_CLAIMS}-claim bound — excess claims rejected unexamined, trend status stays unknown for them.`,
      );
    }
    for (const [trackId, rawClaim] of claimEntries.slice(0, TREND_CATALOGUE_MAX_CLAIMS)) {
      const claim = snapRecord(rawClaim, CLAIM_KEYS) as
        unknown as TrendClaimInput | null;
      const track = catalogue.find((t) => t.id === trackId);
      if (!track) {
        counts.trendClaimsRejected += 1;
        disclosures.push(
          `Recorded trend claim for unknown track ${trendTextBlocked(trackId) ? '(withheld id)' : clean(trackId, 160) || '(no id)'} rejected — no such catalogue entry, claim not attached to anything else.`,
        );
        continue;
      }
      const source = clean(claim?.source, 200);
      const platform = clean(claim?.platform, 80);
      const observedAt = clean(claim?.observedAt, 40);
      if (!source || !platform || !observedAt || !isStrictIsoDate(observedAt)
        || trendTextBlocked(claim?.source) || trendTextBlocked(claim?.platform)
        || trendTextBlocked(claim?.claim) || !optTextOk(claim?.metric, 160)
        || (typeof claim?.claim === 'string' && claim.claim.length > 120)) {
        counts.trendClaimsRejected += 1;
        disclosures.push(
          `Recorded trend claim for track ${track.id} rejected: evidence needs source + platform + strict observedAt date — trend status stays unknown, no bonus.`,
        );
        continue;
      }
      if (observedAt > asOfDate) {
        counts.trendClaimsRejected += 1;
        disclosures.push(
          `Recorded trend claim for track ${track.id} rejected: observedAt ${observedAt} is after asOf ${asOfDate} — future-dated evidence is not evidence.`,
        );
        continue;
      }
      // Batch 51: empty claim text was invented as "trending".
      const claimText = clean(claim?.claim, 120);
      if (!claimText) {
        counts.trendClaimsRejected += 1;
        disclosures.push(
          `Recorded trend claim for track ${track.id} rejected: no claim text recorded — a "trending" claim is never invented, trend status stays unknown.`,
        );
        continue;
      }
      track.trendClaim = {
        claim: claimText,
        source,
        platform,
        observedAt,
        metric: clean(claim?.metric, 160) || undefined,
      };
      counts.trendClaimsAttached += 1;
    }
  }

  if (catalogue.length === 0) {
    disclosures.push(
      'Trend catalogue UNMEASURED: no recorded licence-library tracks or buyer-attested platform sounds were supplied, so no sound can be matched or recommended and no trend status can be quoted. Record a licensed track in workspace materials or attest a platform sound in-app; nothing was seeded or invented to fill the catalogue.',
    );
    return finish('empty_unmeasured', []);
  }
  disclosures.push(
    `Catalogue supplied from recorded inputs: ${counts.libraryTracks} library track(s), ${counts.platformSounds} buyer-attested platform sound(s), ${counts.duplicatesCollapsed} duplicate record(s) collapsed, ${excluded.length} excluded by name, ${counts.trendClaimsAttached} recorded trend claim(s) attached (${counts.trendClaimsRejected} rejected). Licence labels verbatim, commercial use decided by licenceRules in the matcher, never asserted here.`,
  );
  return finish('supplied', catalogue);
}
