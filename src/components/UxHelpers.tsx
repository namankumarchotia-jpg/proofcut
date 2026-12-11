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
                ? 'border-[#B92C14] bg-[#B92C14] text-[#FFFFFF]'
                : done
                  ? 'border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E]'
                  : 'border-[#C6CCE4] bg-[#FFFFFF] text-[#454B66]'
            }`}
          >
            <span
              aria-hidden="true"
              className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[11px] font-bold ${
                active ? 'border-[#171A2E]' : done ? 'border-[#B92C14] text-[#B92C14]' : 'border-[#8B93B8]'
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
    <div className="space-y-3 border border-dashed border-[#8B93B8] bg-[#E7EAF6] p-5">
      <h3 className="text-sm font-semibold text-[#171A2E]">{title}</h3>
      <p className="max-w-2xl text-sm leading-relaxed text-[#454B66]">{detail}</p>
      {example && <p className="text-xs text-[#4E5570]">{example}</p>}
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="inline-flex min-h-11 items-center gap-2 border border-[#B92C14] bg-[#B92C14] px-4 py-2 text-sm font-semibold text-[#FFFFFF] hover:bg-[#8F210E]"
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
      className="border border-[#8B93B8] bg-[#FFFFFF]"
    >
      <summary className="min-h-11 cursor-pointer px-4 py-3 text-sm font-semibold text-[#171A2E]">
        {title}
        <span className="block text-sm font-normal text-[#454B66]">{summary}</span>
      </summary>
      {hasOpened && <div className="border-t border-[#C6CCE4] p-4">{children}</div>}
    </details>
  );
}
