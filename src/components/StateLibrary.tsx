import { ArrowRight } from 'lucide-react';
import { stateCopy, type StateKind } from '../lib/uiV2';

/**
 * State library (Figma frame 30): empty / filtered / error /
 * no-permission / loading are different states with different words.
 * Skeletons match the final card shape; no placeholder numbers.
 */
export function StatePanel({
  kind, subject, detail, actionLabel, onAction,
}: {
  kind: Exclude<StateKind, 'loading'>;
  subject?: string;
  detail?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const copy = stateCopy(kind, subject);
  return (
    <div
      role={kind === 'error' ? 'alert' : 'status'}
      className="space-y-2 border border-dashed border-[#A99B84] bg-[#FFF6E9] p-5"
    >
      <h3 className="text-sm font-semibold text-[#1A1611]">{copy.title}</h3>
      <p className="max-w-2xl text-sm leading-relaxed text-[#5C554B]">{detail ?? copy.detail}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="inline-flex min-h-11 items-center gap-2 border border-[#B92C14] bg-[#B92C14] px-4 py-2 text-sm font-semibold text-[#FFFEFA] hover:bg-[#8F210E]"
        >
          {actionLabel}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

/** Reel-card-shaped skeleton: poster block + two lines + button. */
export function ReelCardSkeleton({ label = 'Loading drafts…' }: { label?: string }) {
  return (
    <div role="status" aria-label={label} className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} aria-hidden="true" className="space-y-2 border border-[#E8DCC8] bg-[#FFFEFA] p-2 motion-safe:animate-pulse">
          <div className="aspect-[9/16] bg-[#E8DCC8]" />
          <div className="h-4 w-3/4 bg-[#E8DCC8]" />
          <div className="h-3 w-1/2 bg-[#E8DCC8]" />
          <div className="h-9 w-full bg-[#FDECE6]" />
        </div>
      ))}
      <span className="sr-only">{label}</span>
    </div>
  );
}
