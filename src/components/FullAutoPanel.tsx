import { useMemo, useState } from 'react';
import { Loader2, RefreshCw, Sparkles, Wand2 } from 'lucide-react';
import {
  chooseFullAutoConcept,
  nextFullAutoConcept,
  type FullAutoConcept,
} from '../lib/fullAuto';

interface FullAutoPanelProps {
  /** Build a draft from the chosen concept. Draft only — approval unchanged. */
  onBuild: (concept: FullAutoConcept) => Promise<void>;
  disabled?: boolean;
  disabledReason?: string;
}

/**
 * Full Auto: one click and ProofCut decides what to build.
 * Shows the AI-chosen concept and why (evidence labels) before building.
 */
export function FullAutoPanel({ onBuild, disabled, disabledReason }: FullAutoPanelProps) {
  const [goal, setGoal] = useState('');
  const [concept, setConcept] = useState<FullAutoConcept>(() =>
    chooseFullAutoConcept({ seed: Math.floor(Date.now() / 1000) })
  );
  const [building, setBuilding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const modeLabel = useMemo(
    () =>
      concept.mode === 'trendsetter-experiment'
        ? 'Trendsetter experiment'
        : 'Trend-following pick',
    [concept.mode]
  );

  function regenerate() {
    setError(null);
    setConcept((prev) => nextFullAutoConcept(prev, goal.trim() || undefined));
  }

  function applyGoal() {
    setError(null);
    setConcept((prev) =>
      chooseFullAutoConcept({ seed: `${prev.seed}-goal`, goal: goal.trim() || undefined })
    );
  }

  async function build() {
    setBuilding(true);
    setError(null);
    try {
      await onBuild(concept);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Full Auto build failed.');
    } finally {
      setBuilding(false);
    }
  }

  return (
    <section
      aria-label="Full Auto — let ProofCut decide"
      className="space-y-4 border border-[#4F46E5] bg-[#FFFFFF] p-5 text-sm text-[#111827]"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold text-[#111827]">
            <Wand2 className="h-5 w-5 text-[#4F46E5]" />
            Full Auto — let ProofCut decide
          </h2>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[#4B5563]">
            One click. ProofCut picks the niche, topic, hook, style, pacing, effects,
            captions and music from its measured creator profiles — and sometimes tries a
            new format meant to set a trend. You approve the draft; nothing posts automatically.
          </p>
        </div>
        <span className="inline-flex min-h-11 items-center border border-[#4F46E5] bg-[#EEF2FF] px-3 text-xs font-semibold text-[#4F46E5]">
          {modeLabel}
        </span>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <label htmlFor="full-auto-goal" className="sr-only">
          Optional broad goal for Full Auto
        </label>
        <input
          id="full-auto-goal"
          type="text"
          value={goal}
          onChange={(e) => setGoal(e.target.value)}
          placeholder="Optional broad goal — e.g. grow saves, something funny (or leave blank)"
          className="min-h-11 flex-1 border border-[#D1D5DB] bg-[#FFFFFF] px-3 text-sm text-[#111827] placeholder:text-[#6B7280] focus:border-[#4F46E5] focus:outline-none"
        />
        <button
          type="button"
          onClick={applyGoal}
          className="inline-flex min-h-11 items-center justify-center border border-[#D1D5DB] bg-[#FFFFFF] px-4 text-sm font-medium text-[#111827] hover:border-[#4F46E5] hover:text-[#4F46E5]"
        >
          Steer with goal
        </button>
      </div>

      <div className="space-y-3 border border-[#E5E7EB] bg-[#F7F7F8] p-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#4F46E5]">
            {concept.niche} · {concept.formatName}
          </p>
          <h3 className="mt-1 text-lg font-semibold leading-snug text-[#111827]">{concept.topic}</h3>
          <p className="mt-1 text-sm text-[#374151]">
            Hook: “{concept.hook}” — {concept.hookDirection}
          </p>
        </div>

        <dl className="grid grid-cols-1 gap-2 text-sm text-[#374151] sm:grid-cols-2">
          <div><dt className="font-semibold text-[#111827]">Style</dt><dd>{concept.learnedStyleLabel} · {concept.themeName}</dd></div>
          <div><dt className="font-semibold text-[#111827]">Pacing</dt><dd>{concept.pacingSecondsPerScene}s/scene × {concept.sceneCount} scenes ≈ {concept.targetDurationSec}s · {concept.loopStrategy === 'seamless_loop' ? 'seamless loop ending' : 'clean payoff ending'}</dd></div>
          <div><dt className="font-semibold text-[#111827]">Captions</dt><dd>{concept.captionDirection}</dd></div>
          <div><dt className="font-semibold text-[#111827]">Music</dt><dd>{concept.musicDirection}</dd></div>
          <div className="sm:col-span-2">
            <dt className="font-semibold text-[#111827]">Effects</dt>
            <dd>{concept.effects.map((e) => `${e.title} (${e.execution})`).join(' · ')}</dd>
          </div>
        </dl>

        <div className="border border-[#E5E7EB] bg-[#FFFFFF] p-3">
          <p className="flex items-center gap-2 font-semibold text-[#111827]">
            <Sparkles className="h-4 w-4 text-[#4F46E5]" /> {concept.brainSuggestion.title}
            <span className="text-xs font-medium text-[#4F46E5]">({concept.brainSuggestion.execution})</span>
          </p>
          <p className="mt-1 text-sm leading-relaxed text-[#4B5563]">{concept.brainSuggestion.rationale}</p>
          <p className="mt-1 text-xs text-[#6B7280]">{concept.brainSuggestion.executionNote}</p>
        </div>

        {concept.trendsetter && (
          <div className="border border-[#4F46E5] bg-[#EEF2FF] p-3">
            <p className="font-semibold text-[#111827]">Trendsetter experiment: {concept.trendsetter.formatName}</p>
            <p className="mt-1 text-sm leading-relaxed text-[#374151]">{concept.trendsetter.hypothesis}</p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-[#374151]">
              {concept.trendsetter.successCriteria.map((c) => <li key={c}>{c}</li>)}
            </ul>
          </div>
        )}

        <details>
          <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium text-[#111827]">
            Why Auto picked this (evidence)
          </summary>
          <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed text-[#4B5563]">
            {concept.why.map((w) => <li key={w}>{w}</li>)}
          </ul>
          <ul className="mt-2 space-y-1 text-xs leading-relaxed text-[#6B7280]">
            {concept.evidence.map((e) => (
              <li key={e.source}>
                <span className="font-semibold text-[#374151]">{e.source}{e.sampleSize ? ` (n=${e.sampleSize})` : ''}:</span> {e.detail}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-[#6B7280]">
            Internal measured data only — no live trend feed, no “trending now” claim.
          </p>
        </details>
      </div>

      {error && (
        <div role="alert" className="border border-[#B91C1C] bg-[#FEF2F2] p-3 text-sm text-[#111827]">
          <span className="font-semibold text-[#B91C1C]">Something went wrong:</span> {error}
        </div>
      )}

      <div className="flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          onClick={() => void build()}
          aria-busy={building}
          disabled={building || disabled}
          className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 border border-[#4F46E5] bg-[#4F46E5] px-5 text-sm font-semibold text-[#FFFFFF] hover:bg-[#4338CA] disabled:opacity-40"
        >
          {building ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />}
          {building ? 'Auto is building your draft…' : 'Build this draft — full auto'}
        </button>
        <button
          type="button"
          onClick={regenerate}
          disabled={building}
          className="inline-flex min-h-11 items-center justify-center gap-2 border border-[#D1D5DB] bg-[#FFFFFF] px-5 text-sm font-medium text-[#111827] hover:border-[#4F46E5] hover:text-[#4F46E5] disabled:opacity-40"
        >
          <RefreshCw className="h-4 w-4" /> Another idea
        </button>
      </div>
      <p className="text-xs text-[#6B7280]">
        {disabled && disabledReason ? `${disabledReason} ` : ''}
        Draft only — it waits for your approval and auto-publish stays off.
      </p>
    </section>
  );
}
