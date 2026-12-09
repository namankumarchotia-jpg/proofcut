import { useState } from 'react';

/**
 * Honest demo mode (docs/DEMO_MODE_SPEC.md).
 *
 * Self-contained on purpose: this file makes no network/provider calls and
 * writes nothing — no drafts, no approvals, no publish records. Samples are
 * either a real past output with its real measured numbers (labelled
 * "Recorded sample — not generated live") or a clearly synthetic fixture
 * with no measured numbers claimed. The blocked sample cannot be approved
 * even here; the ready sample's approval is a labelled no-op rehearsal.
 * Auto-publish stays off and human approval stays required throughout.
 */

export const DEMO_SAMPLE_LABEL = 'Recorded sample — not generated live';
export const DEMO_SYNTHETIC_LABEL = 'Synthetic sample — made up for demo, not a real reel';

export interface DemoSample {
  id: 'blocked-index-funds' | 'synthetic-ready';
  label: string;
  title: string;
  hook: string;
  /** Real measured facts only; synthetic sample claims none. */
  facts: string[];
  captions: string[];
  creditLine: string;
  blockedReason: string | null;
}

export const DEMO_SAMPLES: DemoSample[] = [
  {
    id: 'blocked-index-funds',
    label: `${DEMO_SAMPLE_LABEL} · 8 Dec 2026`,
    title: 'Index Funds: The Slow Engine',
    hook: 'Most people treat index funds like a casino rather than a machine.',
    facts: [
      '17.7 seconds · 4 scenes',
      'Cost ₹0.71 when it was generated',
      'Quality score 5.2/10',
      'Caption/timing check failed on Scene 4',
    ],
    captions: ['On-screen captions were separate from the voiceover (as always).'],
    creditLine: 'Credit line would sit in small type at the bottom of the video.',
    blockedReason:
      'Blocked from approval: quality score 5.2/10 and the caption/timing check failed on Scene 4. ProofCut refuses approval until these are fixed — that refusal is the point of this sample.',
  },
  {
    id: 'synthetic-ready',
    label: DEMO_SYNTHETIC_LABEL,
    title: 'Morning routine (synthetic example)',
    hook: 'Three small things before your phone.',
    facts: ['No measured numbers — this fixture was written by hand for the demo.'],
    captions: ['1. Water before scrolling', '2. Daylight for two minutes', '3. One line in a notebook'],
    creditLine: 'Credit: synthetic fixture, no creator footage used.',
    blockedReason: null,
  },
];

export const DEMO_STYLE_CARD = {
  label: DEMO_SAMPLE_LABEL,
  title: 'Learned style example — Vivian Tu pacing',
  detail:
    'About 2.8 seconds per shot, measured by Gemini from 1 video (n=1). One video is a hint, not a rule — ProofCut shows the sample size wherever a learned style is claimed.',
};

function SampleCard({ sample }: { sample: DemoSample }) {
  const [rehearsed, setRehearsed] = useState(false);
  const blocked = sample.blockedReason !== null;
  return (
    <article className="space-y-3 border border-[#D1D5DB] bg-[#FFFFFF] p-4">
      <p className="inline-block border border-[#4F46E5] bg-[#EEF2FF] px-2 py-1 text-xs font-semibold text-[#4F46E5]">
        {sample.label}
      </p>
      {/* 9:16 preview tile — dark only inside the video preview, as everywhere */}
      <div className="mx-auto flex aspect-[9/16] w-full max-w-[220px] flex-col justify-between bg-[#111827] p-3 text-center">
        <p className="text-sm font-semibold leading-snug text-[#FFFFFF]">{sample.hook}</p>
        <div className="space-y-1">
          <p className="text-xs font-medium text-[#FFFFFF]">{sample.captions[0]}</p>
          <p className="text-[10px] text-[#FFFFFF]/80">{sample.creditLine}</p>
        </div>
      </div>
      <h3 className="text-base font-semibold text-[#111827]">{sample.title}</h3>
      <p className="text-xs font-semibold text-[#4B5563]">{sample.label}</p>
      <ul className="list-disc space-y-1 pl-5 text-sm text-[#4B5563]">
        {sample.facts.map((f) => (
          <li key={f}>{f}</li>
        ))}
      </ul>
      <div className="border border-[#E5E7EB] bg-[#F7F7F8] p-3 text-sm text-[#4B5563]">
        <p className="font-semibold text-[#111827]">Export sheet (preview only)</p>
        <p>{sample.label}. Captions: {sample.captions.join(' · ')}</p>
        <p>{sample.creditLine}</p>
        <p>Nothing posts automatically — you approve, then post it yourself.</p>
      </div>
      {blocked ? (
        <>
          <p role="alert" className="border border-[#B91C1C] bg-[#FEF2F2] p-3 text-sm text-[#111827]">
            {sample.blockedReason}
          </p>
          <button
            type="button"
            disabled
            aria-describedby={`${sample.id}-blocked-note`}
            className="min-h-11 border border-[#D1D5DB] bg-[#F1F1F4] px-4 py-2 text-sm font-semibold text-[#6B7280]"
          >
            Approve (blocked — cannot approve this sample)
          </button>
          <p id={`${sample.id}-blocked-note`} className="text-xs text-[#4B5563]">
            {sample.label}. The approval gate refuses this one, in demo and in real use.
          </p>
        </>
      ) : (
        <>
          <button
            type="button"
            onClick={() => setRehearsed(true)}
            className="min-h-11 border border-[#4F46E5] bg-[#4F46E5] px-4 py-2 text-sm font-semibold text-[#FFFFFF] hover:bg-[#4338CA]"
          >
            Rehearse approval (does nothing — demo only)
          </button>
          {rehearsed && (
            <p role="status" className="border border-[#065F46] bg-[#FFFFFF] p-3 text-sm text-[#065F46]">
              Rehearsal only: nothing was approved, saved or posted. {sample.label}. In real use
              you approve every reel yourself and auto-publish stays off.
            </p>
          )}
        </>
      )}
    </article>
  );
}

export function DemoModePanel({ defaultOpen = false }: { defaultOpen?: boolean }) {
  return (
    <details open={defaultOpen} className="border border-[#D1D5DB] bg-[#FFFFFF]">
      <summary className="min-h-11 cursor-pointer px-4 py-3 text-base font-semibold text-[#111827]">
        See a demo first — recorded samples, no keys needed
        <span className="block text-sm font-normal text-[#4B5563]">
          {DEMO_SAMPLE_LABEL}. No AI calls, no quota used, nothing saved to your drafts.
        </span>
      </summary>
      <div className="space-y-4 border-t border-[#E5E7EB] p-4">
        <p className="text-sm text-[#4B5563]">
          Two samples: one real reel that was <strong>blocked</strong> from approval, and one
          synthetic example that is ready. Every sample is labelled wherever it appears.
        </p>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {DEMO_SAMPLES.map((s) => (
            <SampleCard key={s.id} sample={s} />
          ))}
        </div>
        <article className="space-y-1 border border-[#D1D5DB] bg-[#F7F7F8] p-4">
          <p className="text-xs font-semibold text-[#4F46E5]">{DEMO_STYLE_CARD.label}</p>
          <h3 className="text-base font-semibold text-[#111827]">{DEMO_STYLE_CARD.title}</h3>
          <p className="text-sm text-[#4B5563]">{DEMO_STYLE_CARD.detail}</p>
        </article>
      </div>
    </details>
  );
}
