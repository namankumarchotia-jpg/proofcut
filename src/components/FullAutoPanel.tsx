import { useMemo, useState } from 'react';
import { Loader2, RefreshCw, Sparkles, Wand2 } from 'lucide-react';
import {
  attachFullAutoIntake,
  stakeNicheForFullAutoLabel,
  type FullAutoConcept,
} from '../lib/fullAuto';
import { assessStakeIntake, buildStakeIntakePlan } from '../lib/stakeIntake';
import { StakeIntakeFields } from './StakeIntakeFields';
import {
  historyEntryFromConcept,
  nextPowerhouseConcept,
  selectPowerhouseConcept,
  type PowerhouseHistoryEntry,
  type PowerhouseLevel,
} from '../lib/powerhouse';
import { ProofSeal, SlateStrip } from './ProofSlate';

const HISTORY_KEY = 'proofcut-powerhouse-history';
function loadLocalHistory(): PowerhouseHistoryEntry[] {
  try { return JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]'); } catch { return []; }
}
function saveLocalHistory(entries: PowerhouseHistoryEntry[]) {
  try { localStorage.setItem(HISTORY_KEY, JSON.stringify(entries.slice(0, 30))); } catch { /* private mode */ }
}

interface FullAutoPanelProps {
  onBuild: (concept: FullAutoConcept) => Promise<void>;
  disabled?: boolean;
  disabledReason?: string;
  /** Diversity memory from the workspace (server-persisted). */
  history?: PowerhouseHistoryEntry[];
}

/**
 * Full Auto: one click and ProofCut decides what to build.
 * Shows the AI-chosen concept and why (evidence labels) before building.
 */
export function FullAutoPanel({ onBuild, disabled, disabledReason, history: workspaceHistory }: FullAutoPanelProps) {
  const [goal, setGoal] = useState('');
  const [instructions, setInstructions] = useState('');
  const [level, setLevel] = useState<PowerhouseLevel>('fresh');
  const [localHistory, setLocalHistory] = useState<PowerhouseHistoryEntry[]>(loadLocalHistory);
  const history = useMemo(
    () => [...(workspaceHistory ?? []), ...localHistory].slice(0, 30),
    [workspaceHistory, localHistory],
  );
  const [concept, setConcept] = useState<FullAutoConcept>(() =>
    selectPowerhouseConcept({ seed: Math.floor(Date.now() / 1000), history: loadLocalHistory() })
  );
  const [building, setBuilding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Batch 19C: stake intake for the concept Auto picked. Answers
  // are kept per stake niche, so regenerating into another niche
  // never leaks one niche's detail into another concept; the
  // assessed sendableDetail is attached at build time and is
  // exactly what the make-reel payload carries as buyerDetail.
  const [stakeAnswersByNiche, setStakeAnswersByNiche] = useState<
    Record<string, Record<string, string>>
  >({});
  const [stakeExtraByNiche, setStakeExtraByNiche] = useState<
    Record<string, string>
  >({});
  const stakeNiche = stakeNicheForFullAutoLabel(concept.niche);
  const stakePlan = useMemo(
    () =>
      buildStakeIntakePlan({
        niche: stakeNiche ?? undefined,
        genericOnly: stakeNiche === null,
        topic: concept.topic,
      }),
    [stakeNiche, concept.topic],
  );
  const stakeKey = stakePlan.niche ?? 'generic';
  const stakeAnswers = stakeAnswersByNiche[stakeKey] ?? {};
  const stakeExtraDetail = stakeExtraByNiche[stakeKey] ?? '';
  const stakeAssessment = useMemo(
    () =>
      assessStakeIntake({
        niche: stakeNiche ?? undefined,
        genericOnly: stakeNiche === null,
        topic: concept.topic,
        buyerDetail: stakeExtraDetail,
        answers: stakeAnswers,
      }),
    // stakeAnswers is derived from stakeAnswersByNiche + key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [stakeNiche, concept.topic, stakeExtraDetail, stakeAnswersByNiche, stakeKey],
  );

  const modeLabel = useMemo(
    () =>
      concept.mode === 'trendsetter-experiment'
        ? 'Trendsetter experiment'
        : 'Trend-following pick',
    [concept.mode]
  );

  function remember(c: FullAutoConcept) {
    setLocalHistory((prev) => {
      const next = [historyEntryFromConcept(c), ...prev].slice(0, 30);
      saveLocalHistory(next);
      return next;
    });
  }
  function regenerate() {
    setError(null);
    setConcept((prev) => {
      remember(prev);
      return nextPowerhouseConcept(prev, {
        goal: goal.trim() || undefined,
        instructions: instructions.trim() || undefined,
        level, history,
      });
    });
  }
  function applyGoal() {
    setError(null);
    setConcept((prev) =>
      selectPowerhouseConcept({
        seed: `${prev.seed}-${Date.now()}`,
        goal: goal.trim() || undefined,
        instructions: instructions.trim() || undefined,
        level, history,
      })
    );
  }
  function changeLevel(next: PowerhouseLevel) {
    setLevel(next);
    setConcept((prev) => selectPowerhouseConcept({
      seed: `${prev.seed}-${next}`, goal: goal.trim() || undefined,
      instructions: instructions.trim() || undefined, level: next, history,
    }));
  }

  async function build() {
    setBuilding(true);
    setError(null);
    try {
      remember(concept);
      await onBuild(
        attachFullAutoIntake(concept, {
          answers: stakeAnswers,
          buyerDetail: stakeExtraDetail,
        }),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Full Auto build failed.');
    } finally {
      setBuilding(false);
    }
  }

  return (
    <section
      aria-label="Full Auto + Powerhouse — fresh mind, every time"
      className="pc-glass pc-neon-powerhouse space-y-4 p-5 text-sm text-[#171A2E]"
    >
      <SlateStrip fields={[['Mode', 'Full Auto'], ['Freshness', level], ['Gate', 'Your approval']]} />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold text-[#171A2E]">
            <Wand2 className="h-5 w-5 text-[#B92C14]" />
            Full Auto + Powerhouse — fresh mind, every time
          </h2>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[#454B66]">
            Powerhouse remembers your recent videos and deliberately thinks differently —
            new archetype, structure, hook and visuals, no default format allowed to repeat.
            Add instructions only if you want to steer; blank means a free mind.
            You approve the draft; nothing posts automatically.
          </p>
        </div>
        {concept.mode === 'trendsetter-experiment' ? (
          <ProofSeal variant="hypothesis">{modeLabel} — not measured</ProofSeal>
        ) : (
          <ProofSeal variant="evidence">{modeLabel}</ProofSeal>
        )}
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
          className="min-h-11 flex-1 border border-[#8B93B8] bg-[#FFFFFF] px-3 text-sm text-[#171A2E] placeholder:text-[#4E5570] focus:border-[#B92C14] focus:outline-none"
        />
        <button
          type="button"
          onClick={applyGoal}
          className="inline-flex min-h-11 items-center justify-center border border-[#8B93B8] bg-[#FFFFFF] px-4 text-sm font-medium text-[#171A2E] hover:border-[#B92C14] hover:text-[#B92C14]"
        >
          Steer with goal
        </button>
      </div>

      <div>
        <label htmlFor="full-auto-instructions" className="block text-sm font-semibold text-[#171A2E]">
          Instructions <span className="font-normal text-[#454B66]">(optional)</span>
        </label>
        <textarea
          id="full-auto-instructions"
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
          rows={2}
          placeholder="Leave blank for a fresh mind — or steer: “make it a challenge, avoid list format, Hinglish captions”"
          className="mt-1 w-full border border-[#8B93B8] bg-[#FFFFFF] px-3 py-2 text-sm text-[#171A2E] placeholder:text-[#4E5570] focus:border-[#B92C14] focus:outline-none"
        />
        <div className="mt-2 flex flex-wrap items-center gap-2" role="group" aria-label="Powerhouse freshness level">
          <span className="text-sm font-medium text-[#171A2E]">Powerhouse:</span>
          {(['balanced', 'fresh', 'wild'] as PowerhouseLevel[]).map((l) => (
            <button key={l} type="button" onClick={() => changeLevel(l)} aria-pressed={level === l}
              className={`inline-flex min-h-11 items-center border px-3 text-sm font-medium capitalize ${level === l ? 'border-[#B92C14] bg-[#B92C14] text-[#FFFFFF]' : 'border-[#8B93B8] bg-[#FFFFFF] text-[#171A2E] hover:border-[#B92C14]'}`}>
              {l}
            </button>
          ))}
          <span className="text-xs text-[#4E5570]">Wild = maximum distance from your recent videos.</span>
        </div>
      </div>

      <div className="space-y-3 border border-[#C6CCE4] bg-[#E7EAF6] p-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#B92C14]">
            {concept.niche} · {concept.formatName}
          </p>
          <h3 className="mt-1 text-lg font-semibold leading-snug text-[#171A2E]">{concept.topic}</h3>
          <p className="mt-1 text-sm text-[#2B3049]">
            Hook: “{concept.hook}” — {concept.hookDirection}
          </p>
        </div>
        {concept.powerhouse && (
          <div className="border border-[#B92C14] bg-[#FDECE6] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-[#171A2E]">
                {concept.powerhouse.archetypeName} · {concept.powerhouse.structure}
              </p>
              <p className="text-sm font-semibold text-[#B92C14]">
                Diversity {concept.powerhouse.noveltyScore}/100
              </p>
            </div>
            <div className="mt-2 h-2 w-full bg-[#FFFFFF]" role="meter" aria-label={concept.powerhouse.noveltyLabel} aria-valuenow={concept.powerhouse.noveltyScore} aria-valuemin={0} aria-valuemax={100}>
              <div className="h-2 bg-[#B92C14]" style={{ width: `${concept.powerhouse.noveltyScore}%` }} />
            </div>
            <p className="mt-1 text-xs text-[#454B66]">{concept.powerhouse.noveltyLabel}. Scored {concept.powerhouse.candidateCount} candidates.</p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-[#2B3049]">
              {concept.powerhouse.whyFresh.map((w) => <li key={w}>{w}</li>)}
              {concept.powerhouse.differsFrom.map((d) => <li key={d}>{d}</li>)}
            </ul>
            {concept.powerhouse.repetition.verdict !== 'fresh' && (
              <p role="status" className="mt-2 text-sm text-[#7A4D00]">{concept.powerhouse.repetition.advisory}</p>
            )}
          </div>
        )}
        {history.length > 0 && (
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#454B66]">Powerhouse memory — recent videos it is avoiding repeating</p>
            <ul className="mt-1 flex flex-wrap gap-1">
              {history.slice(0, 6).map((h, i) => (
                <li key={`${h.fingerprint}-${i}`} className="border border-[#8B93B8] bg-[#FFFFFF] px-2 py-1 text-xs text-[#2B3049]">
                  {h.archetype} · {h.topic.slice(0, 42)}
                </li>
              ))}
            </ul>
          </div>
        )}

        <dl className="grid grid-cols-1 gap-2 text-sm text-[#2B3049] sm:grid-cols-2">
          <div><dt className="font-semibold text-[#171A2E]">Style</dt><dd>{concept.learnedStyleLabel} · {concept.themeName}</dd></div>
          <div><dt className="font-semibold text-[#171A2E]">Pacing</dt><dd>{concept.pacingSecondsPerScene}s/scene × {concept.sceneCount} scenes ≈ {concept.targetDurationSec}s · {concept.loopStrategy === 'seamless_loop' ? 'seamless loop ending' : 'clean payoff ending'}</dd></div>
          <div><dt className="font-semibold text-[#171A2E]">Captions</dt><dd>{concept.captionDirection}</dd></div>
          <div><dt className="font-semibold text-[#171A2E]">Music</dt><dd>{concept.musicDirection}</dd></div>
          <div className="sm:col-span-2">
            <dt className="font-semibold text-[#171A2E]">Effects</dt>
            <dd>{concept.effects.map((e) => `${e.title} (${e.execution})`).join(' · ')}</dd>
          </div>
        </dl>

        <div className="border border-[#C6CCE4] bg-[#FFFFFF] p-3">
          <p className="flex items-center gap-2 font-semibold text-[#171A2E]">
            <Sparkles className="h-4 w-4 text-[#B92C14]" /> {concept.brainSuggestion.title}
            <span className="text-xs font-medium text-[#B92C14]">({concept.brainSuggestion.execution})</span>
          </p>
          <p className="mt-1 text-sm leading-relaxed text-[#454B66]">{concept.brainSuggestion.rationale}</p>
          <p className="mt-1 text-xs text-[#4E5570]">{concept.brainSuggestion.executionNote}</p>
        </div>

        {concept.trendsetter && (
          <div className="border border-[#B92C14] bg-[#FDECE6] p-3">
            <p className="font-semibold text-[#171A2E]">Trendsetter experiment: {concept.trendsetter.formatName}</p>
            <p className="mt-1 text-sm leading-relaxed text-[#2B3049]">{concept.trendsetter.hypothesis}</p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-[#2B3049]">
              {concept.trendsetter.successCriteria.map((c) => <li key={c}>{c}</li>)}
            </ul>
          </div>
        )}

        <details>
          <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium text-[#171A2E]">
            Why Auto picked this (evidence)
          </summary>
          <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed text-[#454B66]">
            {concept.why.map((w) => <li key={w}>{w}</li>)}
          </ul>
          <ul className="mt-2 space-y-1 text-xs leading-relaxed text-[#4E5570]">
            {concept.evidence.map((e) => (
              <li key={e.source}>
                <span className="font-semibold text-[#2B3049]">{e.source}{e.sampleSize ? ` (n=${e.sampleSize})` : ''}:</span> {e.detail}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-[#4E5570]">
            Internal measured data only — no live trend feed, no “trending now” claim.
          </p>
        </details>
      </div>

      <div className="border border-[#C6CCE4] bg-[#FFFFFF] p-4">
        <p className="text-sm leading-relaxed text-[#454B66]">
          Auto picked the topic; your own detail is still yours to add.
          Skip it and the draft stays non-binding with placeholders owed —
          ProofCut never invents your figure, place, or outcome.
        </p>
        <StakeIntakeFields
          plan={stakePlan}
          assessment={stakeAssessment}
          answers={stakeAnswers}
          onAnswerChange={(key, value) =>
            setStakeAnswersByNiche((prev) => ({
              ...prev,
              [stakeKey]: { ...(prev[stakeKey] ?? {}), [key]: value },
            }))
          }
          extraDetail={stakeExtraDetail}
          onExtraDetailChange={(value) =>
            setStakeExtraByNiche((prev) => ({ ...prev, [stakeKey]: value }))
          }
          idPrefix="full-auto-"
        />
      </div>

      {error && (
        <div role="alert" className="border border-[#991B1B] bg-[#FDECEA] p-3 text-sm text-[#171A2E]">
          <span className="font-semibold text-[#991B1B]">Something went wrong:</span> {error}
        </div>
      )}

      <div className="flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          onClick={() => void build()}
          aria-busy={building}
          disabled={building || disabled}
          className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 border border-[#B92C14] bg-[#B92C14] px-5 text-sm font-semibold text-[#FFFFFF] hover:bg-[#8F210E] disabled:opacity-40"
        >
          {building ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />}
          {building ? 'Auto is building your draft…' : 'Build this draft — full auto'}
        </button>
        <button
          type="button"
          onClick={regenerate}
          disabled={building}
          className="inline-flex min-h-11 items-center justify-center gap-2 border border-[#8B93B8] bg-[#FFFFFF] px-5 text-sm font-medium text-[#171A2E] hover:border-[#B92C14] hover:text-[#B92C14] disabled:opacity-40"
        >
          <RefreshCw className="h-4 w-4" /> Another idea
        </button>
      </div>
      <p className="text-xs text-[#4E5570]">
        {disabled && disabledReason ? `${disabledReason} ` : ''}
        Draft only — it waits for your approval and auto-publish stays off.
      </p>
    </section>
  );
}
