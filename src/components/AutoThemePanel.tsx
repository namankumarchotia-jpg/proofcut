import { useMemo, useState } from 'react';
import { Check, Sparkles, SlidersHorizontal } from 'lucide-react';
import {
  suggestAutoTheme,
  type AutoThemeEmotion,
  type AutoThemeFormat,
  type AutoThemeGoal,
  type AutoThemePlatform,
  type AutoThemeRuleCitation,
  type AutoThemeSeasonalTiming,
  type AutoThemeSuggestion,
  type AutoThemeTrendStatus,
} from '../lib/autoTheme';
import type { ThemeId } from '../lib/themeSystem';

interface AutoThemePanelProps {
  acceptedThemeId: ThemeId | 'custom' | null;
  autoThemeAccepted: boolean;
  isConfirmed: boolean;
  onAcceptSuggestion: (suggestion: AutoThemeSuggestion) => void;
}

const QUICK_TOPICS: string[] = [
  'personal finance index funds',
  '11pm founder diary building in public',
  'education psychology memory model',
  'high-protein gym hypertrophy',
  '48h sourdough bread recipe',
  'unsolved cold case mystery',
];

function RuleCitationsList({ reasons }: { reasons: AutoThemeRuleCitation[] }) {
  return (
    <ul className="space-y-1 pt-1.5 border-t border-[#A99B84]">
      {reasons.map((r, idx) => (
        <li key={`${r.ruleNumber}-${idx}`} className="text-[11px] leading-relaxed text-[#5C554B]">
          <span className="inline-block font-mono text-[10px] font-semibold text-[#B92C14] border border-[#B92C14]/50 bg-[#FFF3D6] px-1.5 py-0.5 mr-1.5">
            Rule {r.ruleNumber}: {r.ruleName}
          </span>
          {r.reason}
        </li>
      ))}
    </ul>
  );
}

export function AutoThemePanel({
  acceptedThemeId,
  autoThemeAccepted,
  isConfirmed,
  onAcceptSuggestion,
}: AutoThemePanelProps) {
  const [topicOrNiche, setTopicOrNiche] = useState('');
  const [goal, setGoal] = useState<AutoThemeGoal>('balanced');
  const [platform, setPlatform] = useState<AutoThemePlatform>('multi');
  const [format, setFormat] = useState<AutoThemeFormat>('auto');
  const [emotion, setEmotion] = useState<AutoThemeEmotion>('auto');
  const [trendStatus, setTrendStatus] = useState<AutoThemeTrendStatus>('none');
  const [seasonalTiming, setSeasonalTiming] = useState<AutoThemeSeasonalTiming>('none');
  const [showAdvancedSignals, setShowAdvancedSignals] = useState(false);

  const hasTopic = topicOrNiche.trim().length > 0;

  const suggestion = useMemo<AutoThemeSuggestion | null>(() => {
    if (!hasTopic) return null;
    return suggestAutoTheme({
      topicOrNiche,
      goal,
      platform,
      format,
      emotion,
      trendStatus,
      seasonalTiming,
    });
  }, [hasTopic, topicOrNiche, goal, platform, format, emotion, trendStatus, seasonalTiming]);

  const matchesCurrentSelection =
    Boolean(suggestion && autoThemeAccepted && acceptedThemeId === suggestion.themeId);

  return (
    <section
      aria-label="Auto Theme Planner"
      className="border border-[#E8DCC8] bg-[#FFFEFA] p-5 space-y-4 text-xs text-[#1A1611]"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E8DCC8] pb-3">
        <div>
          <h3 className="text-sm font-semibold text-[#1A1611] flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#B92C14]" />
            Auto Theme Planner{' '}
            <span className="font-mono text-[11px] text-[#B92C14]">(15 Decision Rules · Research-Grounded)</span>
          </h3>
          <p className="text-[11px] text-[#5C554B] mt-0.5">
            Enter a topic or niche to derive one of the 11 existing theme packs plus hook style, pacing, caption rules, and music rules—with rule citations for every choice. Accepting never auto-runs without your confirmation.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdvancedSignals((v) => !v)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-[#A99B84] bg-[#FFF6E9] text-[11px] font-mono text-[#5C554B] hover:border-[#B92C14] hover:text-[#1A1611] shrink-0 cursor-pointer"
        >
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#B92C14]" />
          {showAdvancedSignals ? 'Hide Signal Controls' : 'Trend / Emotion / Format Controls'}
        </button>
      </div>

      {/* Topic / Niche Input + Core Goal & Platform */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-6">
          <label htmlFor="auto-theme-topic" className="block text-[11px] font-mono text-[#5C554B] mb-1">
            Topic or Niche
          </label>
          <input
            id="auto-theme-topic"
            type="text"
            value={topicOrNiche}
            onChange={(e) => setTopicOrNiche(e.target.value)}
            placeholder="e.g. personal finance index funds, AI coding workflow, real estate walkthrough..."
            className="w-full px-3 py-2 border border-[#A99B84] bg-[#FFF6E9] text-xs text-[#1A1611] placeholder:text-[#655C50] focus:outline-none focus:border-[#B92C14]"
          />
        </div>

        <div className="md:col-span-3">
          <label htmlFor="auto-theme-goal" className="block text-[11px] font-mono text-[#5C554B] mb-1">
            Primary Goal (Rules 2–3)
          </label>
          <select
            id="auto-theme-goal"
            value={goal}
            onChange={(e) => setGoal(e.target.value as AutoThemeGoal)}
            className="w-full px-2.5 py-2 border border-[#A99B84] bg-[#FFF6E9] text-xs text-[#1A1611] focus:outline-none focus:border-[#B92C14]"
          >
            <option value="balanced">Balanced Discovery</option>
            <option value="reach_shares">Non-Follower Reach (DM Sends)</option>
            <option value="saves">High Saves (Reference Asset)</option>
            <option value="followers">Follower Nurture</option>
          </select>
        </div>

        <div className="md:col-span-3">
          <label htmlFor="auto-theme-platform" className="block text-[11px] font-mono text-[#5C554B] mb-1">
            Target Platform (Rule 6)
          </label>
          <select
            id="auto-theme-platform"
            value={platform}
            onChange={(e) => setPlatform(e.target.value as AutoThemePlatform)}
            className="w-full px-2.5 py-2 border border-[#A99B84] bg-[#FFF6E9] text-xs text-[#1A1611] focus:outline-none focus:border-[#B92C14]"
          >
            <option value="multi">Multi-Platform (Clean Export)</option>
            <option value="instagram_reels">Instagram Reels</option>
            <option value="tiktok">TikTok</option>
            <option value="youtube_shorts">YouTube Shorts</option>
          </select>
        </div>
      </div>

      {/* Quick Niche Examples */}
      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
        <span className="font-mono text-[#655C50] mr-1">Try topic:</span>
        {QUICK_TOPICS.map((sample) => (
          <button
            key={sample}
            type="button"
            onClick={() => setTopicOrNiche(sample)}
            className="px-2 py-1 border border-[#E8DCC8] bg-[#FFF6E9] text-[#5C554B] hover:border-[#B92C14] hover:text-[#1A1611] cursor-pointer"
          >
            {sample}
          </button>
        ))}
      </div>

      {/* Optional Signal Controls (Rules 7, 8, 9, 11) */}
      {showAdvancedSignals && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 border border-[#E8DCC8] bg-[#FFF6E9] p-3">
          <div>
            <label htmlFor="auto-theme-format" className="block text-[11px] font-mono text-[#5C554B] mb-1">
              Visual Format (Rule 11)
            </label>
            <select
              id="auto-theme-format"
              value={format}
              onChange={(e) => setFormat(e.target.value as AutoThemeFormat)}
              className="w-full px-2 py-1.5 border border-[#A99B84] bg-[#FFF6E9] text-xs text-[#1A1611]"
            >
              <option value="auto">Auto-detect from topic</option>
              <option value="talking_head">Talking-Head / Explainer</option>
              <option value="tutorial">Tutorial / Step-by-Step</option>
              <option value="storytime">Storytime / Narrative</option>
              <option value="transformation">Transformation / ASMR / Beauty</option>
              <option value="visual_process">Visual Process / B-Roll</option>
            </select>
          </div>
          <div>
            <label htmlFor="auto-theme-emotion" className="block text-[11px] font-mono text-[#5C554B] mb-1">
              Core Emotion (Rule 7)
            </label>
            <select
              id="auto-theme-emotion"
              value={emotion}
              onChange={(e) => setEmotion(e.target.value as AutoThemeEmotion)}
              className="w-full px-2 py-1.5 border border-[#A99B84] bg-[#FFF6E9] text-xs text-[#1A1611]"
            >
              <option value="auto">Auto-detect</option>
              <option value="high_arousal">High-Arousal (Awe / Amusement / Stakes)</option>
              <option value="low_arousal">Low-Arousal (Sadness / Calm → Reframe)</option>
            </select>
          </div>
          <div>
            <label htmlFor="auto-theme-trend" className="block text-[11px] font-mono text-[#5C554B] mb-1">
              Audio Trend Velocity (Rule 8)
            </label>
            <select
              id="auto-theme-trend"
              value={trendStatus}
              onChange={(e) => setTrendStatus(e.target.value as AutoThemeTrendStatus)}
              className="w-full px-2 py-1.5 border border-[#A99B84] bg-[#FFF6E9] text-xs text-[#1A1611]"
            >
              <option value="none">No trending sound attached</option>
              <option value="rising_early">Rising at 24/72h (&lt;500k videos)</option>
              <option value="saturated_over_500k">Saturated (&gt;500k videos / late)</option>
            </select>
          </div>
          <div>
            <label htmlFor="auto-theme-seasonal" className="block text-[11px] font-mono text-[#5C554B] mb-1">
              Seasonal Timing (Rule 9)
            </label>
            <select
              id="auto-theme-seasonal"
              value={seasonalTiming}
              onChange={(e) => setSeasonalTiming(e.target.value as AutoThemeSeasonalTiming)}
              className="w-full px-2 py-1.5 border border-[#A99B84] bg-[#FFF6E9] text-xs text-[#1A1611]"
            >
              <option value="none">Evergreen topic</option>
              <option value="4_to_6_weeks">4–6 weeks out (70/30 blend)</option>
              <option value="under_1_week_unshot">&lt;1 week away &amp; unshot (Skip)</option>
            </select>
          </div>
        </div>
      )}

      {/* Suggestion Output */}
      {!suggestion ? (
        <div className="border border-dashed border-[#A99B84] bg-[#FFF6E9] p-4 text-center font-mono text-[11px] text-[#655C50]">
          Type a topic or select a sample above to generate an Auto Theme plan derived from the 15 research decision rules.
        </div>
      ) : (
        <div className="space-y-3 border border-[#A99B84] bg-[#FFF6E9] p-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E8DCC8] pb-3">
            <div className="flex items-center gap-2.5">
              <span
                className="w-4 h-4 border border-[#A99B84] shrink-0"
                style={{ backgroundColor: suggestion.themePack.primaryColor }}
              />
              <div>
                <p className="font-semibold text-[#1A1611]">
                  Suggested Pack: <span className="text-[#B92C14]">{suggestion.themePack.name}</span>
                </p>
                <p className="text-[11px] font-mono text-[#655C50]">
                  Rules applied: {suggestion.appliedRules.map((r) => `#${r.ruleNumber}`).join(', ')}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {matchesCurrentSelection && (
                <span className="font-mono text-[11px] text-[#B92C14] border border-[#B92C14] bg-[#FFF3D6] px-2 py-1">
                  {isConfirmed ? '[ACCEPTED & LOCKED]' : '[APPLIED TO PICKER — EDIT OR CONFIRM BELOW]'}
                </span>
              )}
              <button
                type="button"
                onClick={() => onAcceptSuggestion(suggestion)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 font-semibold bg-[#B92C14] text-[#FFFEFA] border border-[#B92C14] hover:bg-[#8F210E] cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                {matchesCurrentSelection ? 'Re-apply Auto Theme' : 'Accept Suggestion'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* (a) Theme Pack */}
            <div className="border border-[#E8DCC8] bg-[#FFFEFA] p-3 space-y-2">
              <div className="flex items-center justify-between font-mono text-[11px]">
                <span className="font-semibold text-[#1A1611]">(a) Theme Pack Selection</span>
                <span className="text-[#B92C14]">{suggestion.themePack.name}</span>
              </div>
              <p className="text-[11px] text-[#2E2820]">
                {suggestion.themePack.tagline} · Framing: {suggestion.themePack.framing}
              </p>
              <RuleCitationsList reasons={suggestion.themeReasons} />
            </div>

            {/* (b) Hook Style */}
            <div className="border border-[#E8DCC8] bg-[#FFFEFA] p-3 space-y-2">
              <div className="flex items-center justify-between font-mono text-[11px]">
                <span className="font-semibold text-[#1A1611]">(b) Hook Style (0–1 s Mute-First)</span>
                <span className="text-[#B92C14]">{suggestion.hookStyle.archetype}</span>
              </div>
              <p className="text-[11px] text-[#1A1611]">
                <strong className="text-[#5C554B]">Hook direction (not the hook):</strong> &quot;{suggestion.hookStyle.suggestedHookLine}&quot;
              </p>
              <p className="text-[11px] text-[#5C554B]">
                <strong className="text-[#5C554B]">Frame 0 &amp; CTA:</strong> {suggestion.hookStyle.firstFrameDirective} {suggestion.hookStyle.ctaDirective}
              </p>
              <RuleCitationsList reasons={suggestion.hookStyle.reasons} />
            </div>

            {/* (c) Pacing */}
            <div className="border border-[#E8DCC8] bg-[#FFFEFA] p-3 space-y-2">
              <div className="flex items-center justify-between font-mono text-[11px]">
                <span className="font-semibold text-[#1A1611]">(c) Pacing &amp; Length Target</span>
                <span className="text-[#B92C14]">
                  {suggestion.pacing.pacingSecondsPerScene}s/scene · {suggestion.pacing.targetLengthLabel}
                </span>
              </div>
              <p className="text-[11px] text-[#2E2820]">{suggestion.pacing.pacingDirective}</p>
              <p className="text-[11px] font-mono text-[#5C554B]">
                Ending: {suggestion.pacing.loopStrategy === 'seamless_loop' ? 'Seamless Loop (end = start)' : 'Clean Payoff End'}
                {suggestion.pacing.microPayoffIntervalSec ? ` · Micro-payoff every ${suggestion.pacing.microPayoffIntervalSec}s` : ''}
                {suggestion.pacing.patternInterruptEverySec ? ` · Visual change ~${suggestion.pacing.patternInterruptEverySec}s` : ''}
              </p>
              <RuleCitationsList reasons={suggestion.pacing.reasons} />
            </div>

            {/* (d) Caption Rules */}
            <div className="border border-[#E8DCC8] bg-[#FFFEFA] p-3 space-y-2">
              <div className="flex items-center justify-between font-mono text-[11px]">
                <span className="font-semibold text-[#1A1611]">(d) Caption Rules</span>
                <span className="text-[#B92C14]">
                  {suggestion.captionRules.karaokeStyle} · {suggestion.captionRules.wordsPerScreen}
                </span>
              </div>
              <p className="text-[11px] text-[#2E2820]">
                Swap {suggestion.captionRules.swapCadenceSec}. {suggestion.captionRules.emphasisRule}
              </p>
              <p className="text-[11px] text-[#5C554B]">{suggestion.captionRules.safeZoneAndMuteRule}</p>
              <RuleCitationsList reasons={suggestion.captionRules.reasons} />
            </div>

            {/* (e) Music Rules */}
            <div className="border border-[#E8DCC8] bg-[#FFFEFA] p-3 space-y-2 md:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
                <span className="font-semibold text-[#1A1611]">(e) Music Rules (Congruence &amp; Ducking)</span>
                <span className="text-[#B92C14]">
                  {suggestion.musicRules.mood} · Voice {suggestion.musicRules.voiceMixPct}% / Music {suggestion.musicRules.musicMixRangePct} ({suggestion.musicRules.duckingDb})
                </span>
              </div>
              <p className="text-[11px] text-[#2E2820]">
                <strong>Strategy:</strong> {suggestion.musicRules.strategyLabel}. {suggestion.musicRules.beatSyncRule} {suggestion.musicRules.trendGateNote}
              </p>
              <RuleCitationsList reasons={suggestion.musicRules.reasons} />
            </div>
          </div>

          {/* Testing, Cross-post & Retention Diagnosis Playbook */}
          <div className="border border-[#E8DCC8] bg-[#FFFEFA] p-3 space-y-1.5">
            <p className="font-mono text-[11px] font-semibold text-[#1A1611]">
              Release &amp; Iteration Rules (Trial Reels / Cross-Post / Retention Diagnosis)
            </p>
            <RuleCitationsList reasons={suggestion.testingAndCrossPostNotes} />
          </div>
        </div>
      )}
    </section>
  );
}
