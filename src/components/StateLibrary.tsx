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
      className="space-y-2 border border-dashed border-[#D1D5DB] bg-[#F7F7F8] p-5"
    >
      <h3 className="text-sm font-semibold text-[#111827]">{copy.title}</h3>
      <p className="max-w-2xl text-sm leading-relaxed text-[#4B5563]">{detail ?? copy.detail}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="inline-flex min-h-11 items-center gap-2 border border-[#4F46E5] bg-[#4F46E5] px-4 py-2 text-sm font-semibold text-[#FFFFFF] hover:bg-[#4338CA]"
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
        <div key={i} aria-hidden="true" className="space-y-2 border border-[#E5E7EB] bg-[#FFFFFF] p-2 motion-safe:animate-pulse">
          <div className="aspect-[9/16] bg-[#E5E7EB]" />
          <div className="h-4 w-3/4 bg-[#E5E7EB]" />
          <div className="h-3 w-1/2 bg-[#E5E7EB]" />
          <div className="h-9 w-full bg-[#EEF2FF]" />
        </div>
      ))}
      <span className="sr-only">{label}</span>
    </div>
  );
}
