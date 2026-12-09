/**
 * Demo sample data pack — data/lib layer for the W3 DemoModePanel UI.
 *
 * Single source the UI should render from (component currently carries
 * its own copy; parity is test-asserted so the two cannot drift until
 * the UI imports this pack). Honesty rules from docs/DEMO_MODE_SPEC.md:
 * recorded samples carry real measured numbers and the recorded label
 * on every surface; the synthetic sample claims no metrics; the blocked
 * sample can never be approved, in demo or otherwise; demo actions
 * write nothing and call no provider.
 */
import type { EditPlan } from '../lib/editPlan';

export const DEMO_SAMPLE_LABEL = 'Recorded sample — not generated live';
export const DEMO_SYNTHETIC_LABEL = 'Synthetic sample — made up for demo, not a real reel';

export interface DemoSamplePack {
  id: 'blocked-index-funds' | 'synthetic-ready';
  label: string;
  title: string;
  hook: string;
  facts: string[];
  captions: string[];
  creditLine: string;
  blockedReason: string | null;
  /** Illustrative edit plan for the sample; synthetic structure, labelled. */
  editPlan: EditPlan;
  approval: 'blocked' | 'rehearsal-only';
}

export const DEMO_SAMPLE_PACK: DemoSamplePack[] = [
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
    approval: 'blocked',
    editPlan: {
      version: 1,
      formatId: 'finance',
      title: 'Index Funds: The Slow Engine (recorded sample plan)',
      scenes: [
        { id: 's1', startSec: 0, durationSec: 4.6, role: 'hook', techniques: [{ techniqueId: 'kinetic-captions', params: {} }] },
        { id: 's2', startSec: 4.6, durationSec: 4.4, techniques: [{ techniqueId: 'hard-cut', params: {} }] },
        { id: 's3', startSec: 9.0, durationSec: 4.5, techniques: [{ techniqueId: 'hard-cut', params: {} }] },
        { id: 's4', startSec: 13.5, durationSec: 4.2, role: 'payoff', techniques: [{ techniqueId: 'hard-cut', params: {} }] },
      ],
      globalTechniques: [
        { techniqueId: 'loudness-normalise', params: {} },
        { techniqueId: 'export-approval-gate', params: {} },
      ],
    },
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
    approval: 'rehearsal-only',
    editPlan: {
      version: 1,
      formatId: 'hook-led',
      title: 'Morning routine (synthetic example plan)',
      scenes: [
        { id: 's1', startSec: 0, durationSec: 2, role: 'hook', techniques: [{ techniqueId: 'kinetic-captions', params: {} }] },
        { id: 's2', startSec: 2, durationSec: 3, techniques: [{ techniqueId: 'hard-cut', params: {} }] },
        { id: 's3', startSec: 5, durationSec: 3, role: 'payoff', techniques: [{ techniqueId: 'hard-cut', params: {} }] },
      ],
      globalTechniques: [
        { techniqueId: 'loudness-normalise', params: {} },
        { techniqueId: 'export-approval-gate', params: {} },
      ],
    },
  },
];

export const DEMO_STYLE_CARD_PACK = {
  label: DEMO_SAMPLE_LABEL,
  title: 'Learned style example — Vivian Tu pacing',
  detail:
    'About 2.8 seconds per shot, measured by Gemini from 1 video (n=1). One video is a hint, not a rule — ProofCut shows the sample size wherever a learned style is claimed.',
  evidence: { kind: 'distilled47' as const, sampleSize: 1, niche: 'personal-finance-investing' },
};
