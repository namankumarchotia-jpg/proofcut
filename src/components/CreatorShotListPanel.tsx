import {
  buildCreatorShotList,
  type CreatorShotLane,
  type CreatorShotList,
  type CreatorShotSceneInput,
} from '../lib/creatorShotList';

/**
 * Batch 20B shot-list detail resolution. The shot list for a run
 * may name figures ONLY from that run's persisted buyerDetail
 * (the exact sendableDetail it was generated with). Current
 * intake is a different run's detail waiting to happen — reading
 * it here leaked stale/cross-run figures into an older run's
 * takes. Old records without the field degrade honestly:
 * disclosed, no figures named, no crash, nothing invented.
 */
export interface ShotListBuyerDetailResolution {
  /** Detail figures may be read from; '' = none may be named. */
  detail: string;
  source: 'persisted_run' | 'none_supplied' | 'not_recorded_old_run' | 'unknown';
  disclosure: string | null;
}

export function resolveShotListBuyerDetail(params: {
  /** selectedRun.buyerDetail (persisted at generation). */
  runBuyerDetail?: string | null;
  /** selectedRun.originality?.buyerDetailSupplied, when recorded. */
  buyerDetailSupplied?: boolean | null;
}): ShotListBuyerDetailResolution {
  const persisted =
    typeof params.runBuyerDetail === 'string' ? params.runBuyerDetail.trim().slice(0, 600) : '';
  if (persisted) {
    return { detail: persisted, source: 'persisted_run', disclosure: null };
  }
  if (params.buyerDetailSupplied === false) {
    return {
      detail: '',
      source: 'none_supplied',
      disclosure:
        'No buyer detail was supplied for this run, so no figure is named in these takes.',
    };
  }
  if (params.buyerDetailSupplied === true) {
    return {
      detail: '',
      source: 'not_recorded_old_run',
      disclosure:
        'A buyer detail was supplied for this run but was not recorded on it (older run), ' +
        'so no figure is named here rather than borrowing your current intake. ' +
        'Re-run with your detail to get figure-specific takes.',
    };
  }
  return {
    detail: '',
    source: 'unknown',
    disclosure:
      'This run does not record which buyer detail it used (older run), ' +
      'so no figure is named here rather than borrowing your current intake.',
  };
}

/**
 * Batch 11C creator shot-list panel — plain by house rule: black text
 * on the existing panel surface, simple heading, plain numbered list.
 * No gradients, neon, pills/badges, icons, or template chrome.
 *
 * Mount in StudioView under the existing needs-buyer-input block:
 *   <CreatorShotListPanel scenes={selectedRun.scenes}
 *     runBuyerDetail={selectedRun.buyerDetail}
 *     buyerDetailSupplied={selectedRun.originality?.buyerDetailSupplied} />
 * It renders nothing when every scene already has creator material
 * (pass coveredSceneIndexes) or the buyer chose stock.
 */
export function CreatorShotListPanel(props: {
  scenes: CreatorShotSceneInput[];
  lane?: CreatorShotLane;
  coveredSceneIndexes?: number[];
  /**
   * Batch 20B: the selected run's persisted buyerDetail. When the
   * run props are supplied (either one), they win outright and any
   * current-intake props below are ignored — that is the stale /
   * cross-run leak fix.
   */
  runBuyerDetail?: string | null;
  buyerDetailSupplied?: boolean | null;
  /** @deprecated Current-intake detail; ignored when run props are present. */
  buyerDetail?: string;
  /** @deprecated Batch 19C assessed intake; ignored when run props are present. */
  stakeIntake?: { sendableDetail: string; withheldSegments?: string[] };
  /** Prebuilt list (e.g. from planCreatorLaneAssignments) wins. */
  shotList?: CreatorShotList | null;
  /**
   * Batch 36: batch35 micro-takes (planCreatorMicroTakes via the
   * server quality-plan adapter), passed as plain data — the
   * planner lives server-side and must not enter the browser
   * bundle. Lines are verbatim script; rendering them here does
   * not claim any take was recorded.
   */
  microTakes?: Array<{ sceneIndex: number; line: string; maxSec: number; framing: string }> | null;
}) {
  const hasRunProps =
    props.runBuyerDetail !== undefined || props.buyerDetailSupplied !== undefined;
  const resolution = hasRunProps
    ? resolveShotListBuyerDetail({
        runBuyerDetail: props.runBuyerDetail,
        buyerDetailSupplied: props.buyerDetailSupplied,
      })
    : null;
  const list =
    props.shotList ??
    buildCreatorShotList({
      scenes: props.scenes,
      lane: props.lane,
      coveredSceneIndexes: props.coveredSceneIndexes,
      // Persisted detail was already assessed as sendable at
      // generation; pass it as both so figure parsing reads only
      // it (placeholder stripping in buildCreatorShotList still
      // applies as defence in depth).
      buyerDetail: resolution ? resolution.detail || undefined : props.buyerDetail,
      stakeIntake: resolution
        ? resolution.detail
          ? { sendableDetail: resolution.detail }
          : undefined
        : props.stakeIntake,
    });
  const microTakes = props.microTakes?.length ? props.microTakes : null;
  const microTakeBlock = microTakes ? (
    <div className="space-y-1">
      <p className="text-xs font-mono font-semibold text-[#171A2E]">
        Micro-takes — {microTakes.length} short line{microTakes.length > 1 ? 's' : ''}, verbatim from your script
      </p>
      <ol className="list-decimal pl-5 space-y-1 text-[11px] font-mono text-[#454B66]">
        {microTakes.map((t) => (
          <li key={t.sceneIndex}>
            Scene {t.sceneIndex + 1}, up to {t.maxSec}s — “{t.line}” ({t.framing})
          </li>
        ))}
      </ol>
      <p className="text-[11px] font-mono text-[#4E5570]">
        Until recorded, these stay disclosed text-card/TTS — never labelled human.
      </p>
    </div>
  ) : null;
  if (!list.takes.length) {
    return microTakeBlock ? (
      <div className="border border-[#C6CCE4] bg-[#E7EAF6] p-2.5">{microTakeBlock}</div>
    ) : null;
  }
  return (
    <div className="border border-[#C6CCE4] bg-[#E7EAF6] p-2.5 space-y-2">
      <p className="text-xs font-mono font-semibold text-[#171A2E]">
        Film this on your phone — about {list.totalRecordSec} seconds total
      </p>
      <p className="text-[11px] font-mono text-[#454B66]">{list.note}</p>
      {resolution?.disclosure ? (
        <p className="text-[11px] font-mono text-[#454B66]">{resolution.disclosure}</p>
      ) : null}
      <ol className="list-decimal pl-5 space-y-2 text-[11px] font-mono text-[#454B66]">
        {list.takes.map((take) => (
          <li key={take.takeNumber}>
            <span className="font-semibold text-[#171A2E]">
              Take {take.takeNumber} — {take.kind.replace('_', ' ')}, about {take.recordSec}s,
              scene{take.sceneNumbers.length > 1 ? 's' : ''} {take.sceneNumbers.join(', ')}
            </span>
            <br />
            {take.filmWhat}
            <br />
            Framing: {take.framing}
            <br />
            {take.sayOrShow.join(' ')}
            <br />
            {take.phoneSteps.join(' ')}
            {take.privacyNote ? (
              <>
                <br />
                {take.privacyNote}
              </>
            ) : null}
          </li>
        ))}
      </ol>
      {microTakeBlock}
      <p className="text-[11px] font-mono text-[#4E5570]">{list.uploadInstruction}</p>
      <p className="text-[11px] font-mono text-[#4E5570]">
        Nothing here was invented: figures named above are your own, from your note. Until you
        film these takes, the uncovered scenes stay labelled needs-buyer-input with stock or
        text-card fallback disclosed.
      </p>
    </div>
  );
}
