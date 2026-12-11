import { useState, type ReactNode } from 'react';
import { ArrowRight, Check } from 'lucide-react';

/** Visible 1-2-3 progress for a guided flow. Current step is indigo. */
export function StepIndicator({
  steps,
  current,
  label,
}: {
  steps: readonly string[];
  current: number;
  label: string;
}) {
  return (
    <ol aria-label={label} className="flex flex-wrap gap-2">
      {steps.map((step, i) => {
        const n = i + 1;
        const done = n < current;
        const active = n === current;
        return (
          <li
            key={step}
            aria-current={active ? 'step' : undefined}
            className={`inline-flex min-h-11 items-center gap-2 border px-3 py-2 text-xs font-medium ${
              active
                ? 'border-[#4F46E5] bg-[#4F46E5] text-[#FFFFFF]'
                : done
                  ? 'border-[#D1D5DB] bg-[#F1F1F4] text-[#111827]'
                  : 'border-[#E5E7EB] bg-[#FFFFFF] text-[#4B5563]'
            }`}
          >
            <span
              aria-hidden="true"
              className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[11px] font-bold ${
                active ? 'border-[#111827]' : done ? 'border-[#4F46E5] text-[#4F46E5]' : 'border-[#D1D5DB]'
              }`}
            >
              {done ? <Check className="h-3 w-3" /> : n}
            </span>
            {step}
          </li>
        );
      })}
    </ol>
  );
}

/** Empty state that teaches: what this is, one example, one button. */
export function EmptyState({
  title,
  detail,
  example,
  actionLabel,
  onAction,
}: {
  title: string;
  detail: string;
  example?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="space-y-3 border border-dashed border-[#D1D5DB] bg-[#F7F7F8] p-5">
      <h3 className="text-sm font-semibold text-[#111827]">{title}</h3>
      <p className="max-w-2xl text-sm leading-relaxed text-[#4B5563]">{detail}</p>
      {example && <p className="text-xs text-[#6B7280]">{example}</p>}
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="inline-flex min-h-11 items-center gap-2 border border-[#4F46E5] bg-[#4F46E5] px-4 py-2 text-sm font-semibold text-[#FFFFFF] hover:bg-[#4338CA]"
        >
          {actionLabel}
          <ArrowRight className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

/**
 * Secondary panel behind a native expander. The summary line must carry any
 * blocking status (e.g. "check failed — blocks approval") so collapsing a
 * panel never hides a reason a reel cannot be approved.
 */
export function CollapsiblePanel({
  title,
  summary,
  defaultOpen = false,
  children,
}: {
  title: string;
  summary: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  // Children mount only after first open (v4): collapsed panels may hold
  // lazy-loaded heavy components, and <details> alone would still render
  // (and fetch) them on page load. Once opened they stay mounted so
  // in-panel state survives closing/reopening.
  const [hasOpened, setHasOpened] = useState(defaultOpen);
  return (
    <details
      open={defaultOpen}
      onToggle={(e) => {
        if ((e.currentTarget as HTMLDetailsElement).open) setHasOpened(true);
      }}
      className="border border-[#D1D5DB] bg-[#FFFFFF]"
    >
      <summary className="min-h-11 cursor-pointer px-4 py-3 text-sm font-semibold text-[#111827]">
        {title}
        <span className="block text-sm font-normal text-[#4B5563]">{summary}</span>
      </summary>
      {hasOpened && <div className="border-t border-[#E5E7EB] p-4">{children}</div>}
    </details>
  );
}
