import { useState } from 'react';
import {
  recordPlatformSound,
  recordTrendClaim,
  removePlatformSound,
  removeTrendClaim,
  type TrendAttestationStore,
} from '../lib/trendAttestationStore';

/**
 * Batch 32 — trend-sound attestation / claim recording surface.
 * Records ONLY what the buyer attests/observed, verbatim: a
 * platform-library sound they found in-app (platform + date + who
 * attests + explicit confirmation) and trend claims with evidence
 * (claim verbatim + source + platform + observed date) against a
 * known recorded track. Nothing is seeded, suggested or worded by
 * ProofCut; licence text is carried verbatim and never cleared
 * here. Records feed the trend catalogue for approval-queue
 * entries only — recording approves/publishes nothing, human
 * approval gate on, auto-publish OFF. Plain design-system styling
 * (borders, flat colour, no gradients, no pills).
 */

const inputCls =
  'min-h-11 w-full border border-[#8B93B8] bg-[#E7EAF6] px-2.5 py-1.5 text-sm text-[#171A2E] focus:border-[#B92C14] focus:outline-none';
const labelCls = 'mb-1 block text-xs font-medium text-[#2B3049]';
const primaryBtn =
  'inline-flex min-h-11 items-center gap-1.5 border border-[#B92C14] bg-[#B92C14] px-4 py-2 text-sm font-semibold text-[#FFFFFF] hover:bg-[#8F210E] disabled:opacity-40';
const secondaryBtn =
  'inline-flex min-h-11 items-center gap-1.5 border border-[#8B93B8] bg-[#DDE2F2] px-3 py-2 text-sm font-medium text-[#171A2E] hover:border-[#B92C14] hover:text-[#B92C14] disabled:opacity-40';
const sectionCls = 'space-y-4 border border-[#C6CCE4] bg-[#FFFFFF] p-5';

export interface TrendAttestationTrackOption {
  id: string;
  title: string;
  /** Licence label verbatim from the record, when one exists. */
  licence?: string | null;
  originLabel: string;
}

interface TrendAttestationPanelProps {
  store: TrendAttestationStore;
  onStoreChange: (next: TrendAttestationStore) => void;
  /** Recorded audio materials a claim may attach to. */
  materialTracks: TrendAttestationTrackOption[];
  loadReport: string[];
}

const today = () => new Date().toISOString().slice(0, 10);
const splitTags = (v: string) => v.split(',').map((t) => t.trim()).filter(Boolean);

export function TrendAttestationPanel({
  store,
  onStoreChange,
  materialTracks,
  loadReport,
}: TrendAttestationPanelProps) {
  const [notice, setNotice] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);

  // Platform-sound attestation form.
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [platform, setPlatform] = useState('Instagram');
  const [attestedAt, setAttestedAt] = useState(today());
  const [attestedBy, setAttestedBy] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [licence, setLicence] = useState('');
  const [licenceEvidenceUrl, setLicenceEvidenceUrl] = useState('');
  const [bpm, setBpm] = useState('');
  const [moodTags, setMoodTags] = useState('');
  const [nicheTags, setNicheTags] = useState('');

  // Trend-claim form.
  const [claimTrackId, setClaimTrackId] = useState('');
  const [claim, setClaim] = useState('');
  const [claimSource, setClaimSource] = useState('');
  const [claimPlatform, setClaimPlatform] = useState('Instagram');
  const [observedAt, setObservedAt] = useState(today());
  const [metric, setMetric] = useState('');

  const trackOptions: TrendAttestationTrackOption[] = [
    ...materialTracks,
    ...store.platformSounds.map((s) => ({
      id: s.id,
      title: s.title,
      licence: s.licence,
      originLabel: `attested platform sound (${s.platform ?? 'platform unrecorded'}, ${s.attestedAt ?? 'date unrecorded'})`,
    })),
  ];

  function handleRecordSound() {
    const result = recordPlatformSound(
      store,
      {
        title,
        artist: artist || undefined,
        platform,
        attestedAt,
        attestedBy,
        attestationConfirmed: confirmed,
        licence: licence || undefined,
        licenceEvidenceUrl: licenceEvidenceUrl.trim() || undefined,
        bpm: bpm.trim() ? Number(bpm) : null,
        moodTags: splitTags(moodTags),
        nicheTags: splitTags(nicheTags),
      },
      { asOfDate: today() },
    );
    if (!result.ok) {
      setErrors(result.errors);
      setNotice(null);
      return;
    }
    setErrors([]);
    setNotice(result.disclosure);
    onStoreChange(result.store);
    setTitle('');
    setArtist('');
    setLicence('');
    setLicenceEvidenceUrl('');
    setBpm('');
    setConfirmed(false);
  }

  function handleRecordClaim() {
    const result = recordTrendClaim(
      store,
      {
        trackId: claimTrackId || trackOptions[0]?.id,
        claim,
        source: claimSource,
        platform: claimPlatform,
        observedAt,
        metric: metric || undefined,
      },
      { asOfDate: today(), knownTrackIds: trackOptions.map((t) => t.id) },
    );
    if (!result.ok) {
      setErrors(result.errors);
      setNotice(null);
      return;
    }
    setErrors([]);
    setNotice(result.disclosure);
    onStoreChange(result.store);
    setClaim('');
    setClaimSource('');
    setMetric('');
  }

  return (
    <section className={sectionCls} aria-labelledby="trend-attestation-title">
      <h3 id="trend-attestation-title" className="border-b border-[#C6CCE4] pb-2 text-sm font-semibold text-[#171A2E]">
        Trend sounds — record what you found (attestation + evidence)
      </h3>
      <p className="text-sm text-[#454B66]">
        ProofCut does not track charts and will not call a sound “trending” on its own. Record a
        platform-library sound only if you found it in the app yourself, and record a trend claim
        only with its evidence (source, platform, date observed). Licence text is kept exactly as
        you record it and is never cleared here. Records are saved on this device for this
        workspace and only feed the trend catalogue when you build a recreation plan for approval —
        recording approves and publishes nothing.
      </p>
      {loadReport.length > 0 && (
        <ul className="list-disc space-y-1 pl-5 text-xs text-[#991B1B]" role="status">
          {loadReport.map((r, i) => (
            <li key={i}>{r}</li>
          ))}
        </ul>
      )}
      {notice && (
        <p role="status" className="border border-[#8B93B8] bg-[#E7EAF6] p-2.5 text-xs text-[#171A2E]">
          {notice}
        </p>
      )}
      {errors.length > 0 && (
        <ul role="alert" className="list-disc space-y-1 border border-[#991B1B] bg-[#FDECEA] p-2.5 pl-6 text-xs text-[#991B1B]">
          {errors.map((e, i) => (
            <li key={i}>{e}</li>
          ))}
        </ul>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="trend-sound-title" className={labelCls}>Sound title, exactly as shown in the app</label>
          <input id="trend-sound-title" className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div>
          <label htmlFor="trend-sound-artist" className={labelCls}>Artist (optional, as shown)</label>
          <input id="trend-sound-artist" className={inputCls} value={artist} onChange={(e) => setArtist(e.target.value)} />
        </div>
        <div>
          <label htmlFor="trend-sound-platform" className={labelCls}>Platform library</label>
          <input id="trend-sound-platform" className={inputCls} value={platform} onChange={(e) => setPlatform(e.target.value)} />
        </div>
        <div>
          <label htmlFor="trend-sound-date" className={labelCls}>Date you found it in-app</label>
          <input id="trend-sound-date" type="date" className={inputCls} value={attestedAt} onChange={(e) => setAttestedAt(e.target.value)} />
        </div>
        <div>
          <label htmlFor="trend-sound-by" className={labelCls}>Attested by (your name/handle)</label>
          <input id="trend-sound-by" className={inputCls} value={attestedBy} onChange={(e) => setAttestedBy(e.target.value)} />
        </div>
        <div>
          <label htmlFor="trend-sound-licence" className={labelCls}>Licence/usage note, verbatim (optional — blank = unmeasured)</label>
          <input id="trend-sound-licence" className={inputCls} value={licence} onChange={(e) => setLicence(e.target.value)} />
        </div>
        <div>
          <label htmlFor="trend-sound-licence-evidence" className={labelCls}>Licence evidence URL (https — required only if the note claims CC0/cleared/commercial use)</label>
          <input id="trend-sound-licence-evidence" className={inputCls} value={licenceEvidenceUrl} onChange={(e) => setLicenceEvidenceUrl(e.target.value)} />
        </div>
        <div>
          <label htmlFor="trend-sound-bpm" className={labelCls}>BPM if measured (optional — blank = unmeasured, never guessed)</label>
          <input id="trend-sound-bpm" inputMode="numeric" className={inputCls} value={bpm} onChange={(e) => setBpm(e.target.value)} />
        </div>
        <div>
          <label htmlFor="trend-sound-mood" className={labelCls}>Mood tags, comma-separated (optional)</label>
          <input id="trend-sound-mood" className={inputCls} value={moodTags} onChange={(e) => setMoodTags(e.target.value)} />
        </div>
        <div>
          <label htmlFor="trend-sound-niche" className={labelCls}>Niche tags, comma-separated (optional)</label>
          <input id="trend-sound-niche" className={inputCls} value={nicheTags} onChange={(e) => setNicheTags(e.target.value)} />
        </div>
      </div>
      <label className="flex min-h-11 items-start gap-2 text-sm text-[#2B3049]">
        <input type="checkbox" className="mt-1" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
        <span>
          I found this sound in the platform library myself on the date above. I understand
          ProofCut records my attestation verbatim, does not verify the platform licence for me,
          and that using platform sounds stays subject to the platform&apos;s terms and my approval.
        </span>
      </label>
      <button type="button" className={primaryBtn} onClick={handleRecordSound}>
        Record attested platform sound
      </button>

      {store.platformSounds.length > 0 ? (
        <ul className="space-y-2 text-sm text-[#2B3049]">
          {store.platformSounds.map((s) => (
            <li key={s.id} className="border border-[#C6CCE4] p-2.5">
              <span className="font-medium">{s.title}</span>
              {s.artist ? ` — ${s.artist}` : ''} · {s.platform} · attested {s.attestedAt} by {s.attestedBy}
              {s.licence ? ` · licence recorded verbatim: “${s.licence}”` : ' · licence unmeasured'}
              {s.licenceEvidenceUrl ? ` · evidence: ${s.licenceEvidenceUrl} (still never cleared here)` : ''}
              {typeof s.bpm === 'number' ? ` · ${s.bpm} BPM recorded` : ' · BPM unmeasured'}
              <button
                type="button"
                className={`${secondaryBtn} ml-3`}
                onClick={() => onStoreChange(removePlatformSound(store, s.id))}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-[#454B66]">
          No attested platform sounds recorded — the trend catalogue reads that lane as unmeasured,
          and no sound is invented to fill it.
        </p>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="trend-claim-track" className={labelCls}>Recorded track the claim is about</label>
          <select
            id="trend-claim-track"
            className={inputCls}
            value={claimTrackId || trackOptions[0]?.id || ''}
            onChange={(e) => setClaimTrackId(e.target.value)}
          >
            {trackOptions.length === 0 && <option value="">No recorded tracks yet</option>}
            {trackOptions.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title} — {t.originLabel}
                {t.licence ? ` — licence: ${t.licence}` : ' — licence unmeasured'}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="trend-claim-text" className={labelCls}>Claim, exactly as observed</label>
          <input id="trend-claim-text" className={inputCls} value={claim} onChange={(e) => setClaim(e.target.value)} placeholder="e.g. trending audio this week" />
        </div>
        <div>
          <label htmlFor="trend-claim-source" className={labelCls}>Evidence source</label>
          <input id="trend-claim-source" className={inputCls} value={claimSource} onChange={(e) => setClaimSource(e.target.value)} placeholder="e.g. Instagram trending-audio list, seen by me" />
        </div>
        <div>
          <label htmlFor="trend-claim-platform" className={labelCls}>Platform observed on</label>
          <input id="trend-claim-platform" className={inputCls} value={claimPlatform} onChange={(e) => setClaimPlatform(e.target.value)} />
        </div>
        <div>
          <label htmlFor="trend-claim-date" className={labelCls}>Date observed</label>
          <input id="trend-claim-date" type="date" className={inputCls} value={observedAt} onChange={(e) => setObservedAt(e.target.value)} />
        </div>
        <div>
          <label htmlFor="trend-claim-metric" className={labelCls}>Metric as reported (optional, verbatim)</label>
          <input id="trend-claim-metric" className={inputCls} value={metric} onChange={(e) => setMetric(e.target.value)} />
        </div>
      </div>
      <button type="button" className={primaryBtn} onClick={handleRecordClaim} disabled={trackOptions.length === 0}>
        Record evidenced trend claim
      </button>

      {Object.keys(store.trendClaimsByTrackId).length > 0 ? (
        <ul className="space-y-2 text-sm text-[#2B3049]">
          {Object.entries(store.trendClaimsByTrackId).map(([trackId, c]) => (
            <li key={trackId} className="border border-[#C6CCE4] p-2.5">
              <span className="font-medium">“{c.claim}”</span> · track {trackId} · {c.source} · {c.platform} ·
              observed {c.observedAt}
              {c.metric ? ` · metric verbatim: “${c.metric}”` : ''}
              <button
                type="button"
                className={`${secondaryBtn} ml-3`}
                onClick={() => onStoreChange(removeTrendClaim(store, trackId))}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-[#454B66]">
          No trend claims recorded — trend status stays unknown and earns no bonus until evidenced
          claims are recorded here.
        </p>
      )}
    </section>
  );
}
