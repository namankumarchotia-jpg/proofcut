import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, CircleAlert, CircleX, Search, X } from 'lucide-react';
import { approvalEffectText, draftCardAction, nextQueueIndex, SHORTCUTS } from '../lib/uiV2';
import {
  confidenceSummary,
  filterCommands,
  pacingBlocks,
  type CommandItem,
  type ConfidenceRow,
  type DraftWallItem,
  type EvidenceBadgeModel,
  type TimelineStep,
} from '../lib/figmaUi';

/**
 * Components from the 11 Dec 2026 Figma design
 * (ProofCut — Product Design, frames 01-23), translated into the
 * app's own stack/tokens. Light surfaces, one indigo accent, dark
 * only inside the 9:16 preview, status colour + words together.
 */

const BADGE_STYLES: Record<EvidenceBadgeModel['kind'], string> = {
  measured: 'border-[#C7D2FE] bg-[#EEF2FF] text-[#3730A3]',
  single: 'border-[#D1D5DB] bg-[#F7F7F8] text-[#374151]',
  unknown: 'border-[#F59E0B] bg-[#FFFBEB] text-[#92400E]',
  pending: 'border-[#C7D2FE] bg-[#EEF2FF] text-[#3730A3]',
  tbd: 'border-dashed border-[#D1D5DB] bg-[#FFFFFF] text-[#4B5563]',
};

export function EvidenceBadge({ badge }: { badge: EvidenceBadgeModel }) {
  const [open, setOpen] = useState(false);
  const cls = `inline-flex min-h-6 items-center border px-2 py-0.5 text-[11px] font-semibold ${BADGE_STYLES[badge.kind]}`;
  if (!badge.sourceDetail) return <span className={cls}>{badge.label}</span>;
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        aria-expanded={open}
        title={`Source: ${badge.sourceDetail}`}
        onClick={(e) => { e.stopPropagation(); setOpen((v) => !v); }}
        className={`${cls} cursor-pointer underline decoration-dotted underline-offset-2`}
      >
        {badge.label}
      </button>
      {open && <span className="max-w-64 text-[11px] font-normal leading-snug text-[#4B5563]">{badge.sourceDetail}</span>}
    </span>
  );
}

/** Approval bar: exact effect in words, blockers first (round 2 #4). */
export function ApprovalBar({ blocked, approved, blocker }: { blocked?: boolean; approved?: boolean; blocker?: string }) {
  return (
    <div role="status" className={`border p-3 text-sm ${blocked ? 'border-[#B91C1C] bg-[#FEF2F2]' : 'border-[#C7D2FE] bg-[#EEF2FF]'}`}>
      {blocked && blocker && <p className="font-semibold text-[#B91C1C]">Blocked: {blocker}</p>}
      <p className="text-[#111827]">{approvalEffectText({ blocked, approved })}</p>
    </div>
  );
}

/** ? overlay: every shortcut, its guard, focus returns on close. */
export function ShortcutsOverlay({ open, onClose }: { open: boolean; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (open) closeRef.current?.focus(); }, [open]);
  if (!open) return null;
  return (
    <div role="dialog" aria-modal="true" aria-label="Keyboard shortcuts" className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-4 pt-[10vh]" onClick={onClose}>
      <div className="w-full max-w-lg border border-[#D1D5DB] bg-[#FFFFFF] p-5 shadow-xl" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#111827]">Keyboard shortcuts</h2>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Close keyboard shortcuts" className="min-h-11 min-w-11 text-[#4B5563]"><X className="mx-auto h-4 w-4" /></button>
        </div>
        <p className="text-xs text-[#4B5563]">Shortcuts speed things up; every action also has a visible button. Single keys never fire while you type.</p>
        <ul className="mt-3 divide-y divide-[#E5E7EB]">
          {SHORTCUTS.map((sc) => (
            <li key={sc.keys} className="flex items-center justify-between gap-3 py-2 text-sm">
              <span className="text-[#111827]">{sc.action}<span className="block text-xs text-[#6B7280]">{sc.guard}</span></span>
              <kbd className="shrink-0 border border-[#E5E7EB] bg-[#F7F7F8] px-2 py-0.5 text-xs text-[#374151]">{sc.keys}</kbd>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** Shot blocks sized by planned duration (Figma frame 19). */
export function PacingVisualiser({
  secondsPerShot,
  targetSeconds,
  shotCount,
  evidence,
  styleLabel,
}: {
  secondsPerShot: number;
  targetSeconds?: number;
  shotCount?: number;
  evidence?: EvidenceBadgeModel;
  styleLabel?: string;
}) {
  const pacing = pacingBlocks({ secondsPerShot, targetSeconds, shotCount });
  return (
    <div className="space-y-2" aria-label={`Pacing visualiser: ${pacing.label}`}>
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm font-semibold text-[#111827]">Pacing visualiser</p>
        {evidence && <EvidenceBadge badge={evidence} />}
        <span className="text-xs text-[#4B5563]">
          {styleLabel ? `${styleLabel} · ` : ''}
          {secondsPerShot}s per shot · {pacing.label}
        </span>
      </div>
      <div className="flex gap-1" aria-hidden="true">
        {pacing.blocks.map((block) => (
          <div
            key={block.index}
            style={{ flexGrow: block.share }}
            className="flex h-10 min-w-6 items-center justify-center border border-[#C7D2FE] bg-[#EEF2FF] text-[11px] font-semibold text-[#3730A3]"
          >
            {block.index}
          </div>
        ))}
      </div>
      <p className="text-[11px] text-[#6B7280]">
        Block width = planned shot length. Long-form source pacing is not presented as a reel rule.
      </p>
    </div>
  );
}

/** Reel recipe chips previewed before generation (Figma frame 19). */
export function ReelRecipeChips({ chips }: { chips: readonly string[] }) {
  return (
    <div className="space-y-1.5">
      <p className="text-sm font-semibold text-[#111827]">Reel recipe — before you generate</p>
      <ul className="flex flex-wrap gap-1.5" aria-label="Reel recipe">
        {chips.map((chip) => (
          <li
            key={chip}
            className="border border-[#E5E7EB] bg-[#F7F7F8] px-2.5 py-1 text-xs font-medium text-[#374151]"
          >
            {chip}
          </li>
        ))}
      </ul>
    </div>
  );
}

const CONFIDENCE_ICON = {
  Pass: <Check className="h-4 w-4 text-[#065F46]" aria-hidden="true" />,
  Check: <CircleAlert className="h-4 w-4 text-[#92400E]" aria-hidden="true" />,
  Blocked: <CircleX className="h-4 w-4 text-[#B91C1C]" aria-hidden="true" />,
} as const;

/** Approval confidence: Pass/Check/Blocked rows, not a score (frame 20). */
export function ApprovalConfidencePanel({ rows }: { rows: readonly ConfidenceRow[] }) {
  return (
    <section aria-label="Approval confidence" className="border border-[#E5E7EB] bg-[#FFFFFF] p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-[#111827]">Approval confidence</h3>
        <p className="text-xs text-[#4B5563]">Checks, not a virality score.</p>
      </div>
      <p role="status" className="mt-1 text-sm font-medium text-[#111827]">
        {confidenceSummary(rows)}
      </p>
      <ul className="mt-3 divide-y divide-[#E5E7EB]">
        {rows.map((row) => (
          <li key={`${row.label}-${row.detail}`} className="flex items-start gap-2 py-2">
            {CONFIDENCE_ICON[row.state]}
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-[#111827]">{row.label}</span>
              <span className="block text-xs text-[#4B5563]">{row.detail}</span>
            </span>
            <span className="text-xs font-bold text-[#111827]">{row.state}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Agency authorization timeline (Figma frame 20). */
export function AuthorizationTimeline({ steps }: { steps: readonly TimelineStep[] }) {
  return (
    <section aria-label="Authorization timeline" className="border border-[#E5E7EB] bg-[#FFFFFF] p-4">
      <h3 className="text-sm font-semibold text-[#111827]">Authorization timeline</h3>
      <ol className="mt-3 space-y-0">
        {steps.map((step, i) => (
          <li key={step.label} className="relative flex gap-3 pb-4 last:pb-0">
            {i < steps.length - 1 && (
              <span aria-hidden="true" className="absolute left-[9px] top-5 h-full w-px bg-[#E5E7EB]" />
            )}
            <span
              aria-hidden="true"
              className={`relative z-10 mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] font-bold ${
                step.state === 'done'
                  ? 'border-[#4F46E5] bg-[#4F46E5] text-[#FFFFFF]'
                  : step.state === 'blocked'
                    ? 'border-[#B91C1C] bg-[#FEF2F2] text-[#B91C1C]'
                    : step.state === 'current'
                      ? 'border-[#4F46E5] bg-[#EEF2FF] text-[#3730A3]'
                      : 'border-[#D1D5DB] bg-[#FFFFFF] text-[#6B7280]'
              }`}
            >
              {step.state === 'done' ? <Check className="h-3 w-3" /> : i + 1}
            </span>
            <span>
              <span className="block text-sm font-medium text-[#111827]">
                {step.label}
                <span className="ml-2 text-[11px] font-semibold uppercase tracking-wide text-[#6B7280]">
                  {step.state}
                </span>
              </span>
              <span className="block text-xs text-[#4B5563]">{step.detail}</span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Preview-first reel cards v2 (frame 26): status word, hook,
 * one evidence line, blocker first, one primary action. J/K moves
 * between cards when the wall is focused; Enter opens (native button). */
export function DraftWall({
  items,
  onOpen,
}: {
  items: readonly DraftWallItem[];
  onOpen: (item: DraftWallItem) => void;
}) {
  const wallRef = useRef<HTMLDivElement>(null);
  if (items.length === 0) return null;
  return (
    <section aria-label="Draft wall" className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold text-[#111827]">Draft wall</h2>
        <p className="text-xs text-[#4B5563]">Blockers first. One primary action per draft. <kbd className="border border-[#E5E7EB] bg-[#FFFFFF] px-1">J</kbd>/<kbd className="border border-[#E5E7EB] bg-[#FFFFFF] px-1">K</kbd> moves between cards.</p>
      </div>
      <div
        ref={wallRef}
        className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4"
        onKeyDown={(e) => {
          if (e.key.toLowerCase() !== 'j' && e.key.toLowerCase() !== 'k') return;
          const cards = Array.from(wallRef.current?.querySelectorAll<HTMLElement>('[data-draft-card]') ?? []);
          const current = cards.indexOf(document.activeElement as HTMLElement);
          if (current < 0) return;
          e.preventDefault();
          cards[nextQueueIndex(current, e.key, cards.length)]?.focus();
        }}
      >
        {items.map((item) => {
          const card = draftCardAction({ blocked: item.blocked, statusLabel: item.statusLabel });
          return (
            <article key={item.id} className="space-y-2 border border-[#E5E7EB] bg-[#FFFFFF] p-2">
              <button
                type="button"
                data-draft-card
                onClick={() => onOpen(item)}
                aria-label={`${card.primaryAction}: ${item.hook ?? item.title}. ${card.statusWord}. ${item.statusLabel}`}
                className="block w-full text-left focus:outline-none focus:ring-2 focus:ring-[#4F46E5]"
              >
                <span className="flex aspect-[9/16] flex-col justify-between bg-[#111827] p-3">
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-[#C7D2FE]">{item.kind}</span>
                    <span className={`px-1.5 py-0.5 text-[11px] font-bold ${item.blocked ? 'bg-[#B91C1C] text-[#FFFFFF]' : 'bg-[#EEF2FF] text-[#3730A3]'}`}>{card.statusWord}</span>
                  </span>
                  <span>
                    <span className="line-clamp-2 block text-sm font-semibold leading-snug text-[#FFFFFF]">{item.hook ?? item.title}</span>
                    <span className="mt-1 block text-[11px] text-[#D1D5DB]">{item.statusLabel}</span>
                  </span>
                </span>
              </button>
              {item.blocked && item.blocker && (
                <p className="px-1 text-xs font-medium text-[#B91C1C]">Blocked: {item.blocker}</p>
              )}
              {item.evidenceLine && <p className="px-1 text-xs text-[#4B5563]">{item.evidenceLine}</p>}
              <div className="flex flex-wrap items-center gap-1.5 px-1">
                {item.evidence && <EvidenceBadge badge={item.evidence} />}
              </div>
              <button
                type="button"
                onClick={() => onOpen(item)}
                className="min-h-11 w-full border border-[#4F46E5] bg-[#4F46E5] px-3 py-2 text-sm font-semibold text-[#FFFFFF] hover:bg-[#4338CA]"
              >
                {card.primaryAction}
              </button>
            </article>
          );
        })}
      </div>
    </section>
  );
}

/** Caption safe-zone guide overlay for a 9:16 preview (frame 13). */
export function SafeZoneGuide() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
      <div className="absolute inset-x-[8%] top-[12%] border border-dashed border-[#A5B4FC]/80 px-1 text-[9px] font-semibold text-[#C7D2FE]">
        hook safe
      </div>
      <div className="absolute inset-x-[8%] bottom-[18%] border border-dashed border-[#A5B4FC]/80 px-1 text-[9px] font-semibold text-[#C7D2FE]">
        caption safe
      </div>
      <div className="absolute inset-x-[8%] bottom-[6%] text-[9px] font-semibold text-[#C7D2FE]">
        credit visible
      </div>
    </div>
  );
}

/** Pricing layout only — no invented prices (Figma frame 15). */
export function PricingTbdCard() {
  return (
    <section aria-label="Pricing" className="border border-[#E5E7EB] bg-[#FFFFFF] p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-base font-semibold text-[#111827]">Pricing</h2>
        <EvidenceBadge badge={{ kind: 'tbd', label: 'Pricing TBD by owner' }} />
      </div>
      <p className="mt-1 max-w-2xl text-sm text-[#4B5563]">
        Layout only. No price is set yet, so nothing here can be bought or charged. Free resources
        first; any paid plan is an owner decision.
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {['Creator', 'Agency', 'Agency + clients'].map((tier) => (
          <div key={tier} className="border border-dashed border-[#D1D5DB] bg-[#F7F7F8] p-4">
            <p className="text-sm font-semibold text-[#111827]">{tier}</p>
            <p className="mt-1 text-xs text-[#6B7280]">Price TBD · features confirmed before launch</p>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Skeleton matching final shape while a screen loads (frame 01/22). */
export function ScreenSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="space-y-3 py-2">
      <div className="h-6 w-56 animate-pulse bg-[#E5E7EB]" />
      <div className="h-4 w-80 max-w-full animate-pulse bg-[#E5E7EB]" />
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="h-32 animate-pulse border border-[#E5E7EB] bg-[#FFFFFF]" />
        <div className="h-32 animate-pulse border border-[#E5E7EB] bg-[#FFFFFF]" />
      </div>
      <span className="sr-only">{label}</span>
    </div>
  );
}

/**
 * Command palette (Figma frame 18; cmdk pattern, own implementation).
 * Grouped Create / Go to / This workspace, shortcuts shown, keyboard
 * first, mouse still works. Escape closes and returns focus.
 */
export function CommandPalette({
  open,
  items,
  onClose,
  onRun,
}: {
  open: boolean;
  items: readonly CommandItem[];
  onClose: () => void;
  onRun: (item: CommandItem) => void;
}) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const results = useMemo(() => filterCommands(items, query), [items, query]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActive(0);
      inputRef.current?.focus();
    }
  }, [open ]);

  if (!open) return null;
  const groups = ['Create', 'Go to', 'This workspace'] as const;
  let flatIndex = -1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-4 pt-[12vh]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl border border-[#D1D5DB] bg-[#FFFFFF] shadow-xl"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') onClose();
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActive((a) => Math.min(results.length - 1, a + 1));
          }
          if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((a) => Math.max(0, a - 1));
          }
          if (e.key === 'Enter' && results[active]) {
            e.preventDefault();
            onRun(results[active]);
          }
        }}
      >
        <div className="flex items-center gap-2 border-b border-[#E5E7EB] px-4">
          <Search className="h-4 w-4 shrink-0 text-[#6B7280]" aria-hidden="true" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            placeholder="What do you want to do?"
            aria-label="Search commands"
            className="min-h-12 flex-1 bg-transparent text-base text-[#111827] outline-none placeholder:text-[#6B7280]"
          />
          <kbd className="border border-[#E5E7EB] bg-[#F7F7F8] px-1.5 py-0.5 text-[11px] text-[#4B5563]">esc</kbd>
          <button type="button" onClick={onClose} aria-label="Close command palette" className="text-[#4B5563]">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="max-h-[50vh] overflow-y-auto p-2" role="listbox" aria-label="Commands">
          {results.length === 0 && (
            <p className="px-3 py-4 text-sm text-[#4B5563]">
              No command matches “{query}”. Try “create”, “approval” or “settings”.
            </p>
          )}
          {groups.map((group) => {
            const groupItems = results.filter((r) => r.group === group);
            if (groupItems.length === 0) return null;
            return (
              <div key={group}>
                <p className="px-3 pb-1 pt-2 text-[11px] font-bold uppercase tracking-wide text-[#6B7280]">
                  {group}
                </p>
                {groupItems.map((item) => {
                  flatIndex += 1;
                  const index = flatIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="option"
                      aria-selected={index === active}
                      onMouseEnter={() => setActive(index)}
                      onClick={() => onRun(item)}
                      className={`flex min-h-11 w-full items-center justify-between gap-3 px-3 py-2 text-left ${
                        index === active ? 'bg-[#EEF2FF]' : 'bg-[#FFFFFF]'
                      }`}
                    >
                      <span>
                        <span className="block text-sm font-medium text-[#111827]">{item.label}</span>
                        <span className="block text-xs text-[#4B5563]">{item.hint}</span>
                      </span>
                      {item.shortcut && (
                        <kbd className="shrink-0 border border-[#E5E7EB] bg-[#F7F7F8] px-1.5 py-0.5 text-[11px] text-[#4B5563]">
                          {item.shortcut}
                        </kbd>
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
        <p className="border-t border-[#E5E7EB] px-4 py-2 text-[11px] text-[#6B7280]">
          Palette teaches shortcuts — every result shows its key. Mouse still works.
        </p>
      </div>
    </div>
  );
}
