import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  PROOF_SLATE_TOKENS as T,
  contrastRatio,
  pacingTickCount,
  proofSealLabel,
  slateStripText,
} from './proofSlate';

const root = join(import.meta.dirname, '..', '..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');

describe('Proof Slate tokens: contrast floor', () => {
  it('text pairs meet WCAG AA normal text (>= 4.5:1)', () => {
    const pairs: [string, string][] = [
      [T.ink, T.paper],
      [T.ink, T.surface],
      [T.muted, T.paper],
      [T.coralDeep, T.paper],
      ['#FFFFFF', T.coralDeep],
      [T.evidenceIndigo, T.paper],
      [T.evidenceIndigo, T.evidenceSoft],
      [T.approved, T.paper],
      [T.cautionText, T.paper],
      [T.ink, T.cautionFill],
      [T.paper, T.previewInk],
      [T.coralBright, T.previewInk],
      [T.error, T.paper],
    ];
    for (const [fg, bg] of pairs) {
      assert.ok(contrastRatio(fg, bg) >= 4.5, `${fg} on ${bg} = ${contrastRatio(fg, bg).toFixed(2)}`);
    }
  });

  it('bright coral is decorative-only on paper and border-strong passes non-text', () => {
    assert.ok(contrastRatio(T.coralBright, T.paper) < 4.5);
    assert.ok(contrastRatio(T.borderStrong, T.paper) >= 3);
  });
});

describe('Proof Slate helpers', () => {
  it('pacing ticks clamp and never invent a measurement', () => {
    assert.equal(pacingTickCount(3), 10);
    assert.equal(pacingTickCount(0.5), 24);
    assert.equal(pacingTickCount(60), 3);
    // Batch 50A flip: corrupt pacing is NaN (unmeasured), no neutral 5.
    assert.ok(Number.isNaN(pacingTickCount(0)));
    assert.ok(Number.isNaN(pacingTickCount(Number.NaN)));
  });

  it('seal labels are state-first words, hypothesis never claims measurement', () => {
    assert.equal(proofSealLabel('decision'), 'Needs your decision');
    assert.equal(proofSealLabel('approved', undefined, { humanApprovalAttested: true }), 'Approved'); // batch50A: attestation required
    assert.match(proofSealLabel('hypothesis'), /not measured/);
    assert.equal(proofSealLabel('evidence', 'n=3'), 'Evidence · n=3');
  });

  it('slate strip joins mono fields', () => {
    assert.equal(
      slateStripText([['Gate', 'Approval'], ['n=', '3']]),
      'Gate Approval / n= 3',
    );
  });
});

describe('Proof Slate is wired into the app', () => {
  const css = read('src/index.css');
  const html = read('index.html');
  const uiFiles = [
    'src/App.tsx',
    ...readdirSync(join(root, 'src/components'))
      .filter((f) => f.endsWith('.tsx'))
      .map((f) => `src/components/${f}`),
  ];
  const allUi = uiFiles.map(read).join('\n');

  it('index.css carries the tokens, slate corners, cut-in and reduced motion', () => {
    for (const hex of ['#e7eaf6', '#171a2e', '#b92c14', '#3d2bc2', '#ffc24b', '#14100d']) {
      assert.ok(css.toLowerCase().includes(hex), hex);
    }
    assert.match(css, /--radius-card: 4px/);
    assert.match(css, /--radius-panel: 8px/);
    assert.match(css, /@keyframes proof-cut-in/);
    assert.match(css, /@keyframes proof-seal-land/);
    assert.match(css, /\.cut-corner:focus-visible \{\s*clip-path: none/);
    assert.match(css, /prefers-reduced-motion: reduce/);
    assert.match(css, /Noto Sans Devanagari/);
  });

  it('index.html loads the free type stack on paper', () => {
    assert.match(html, /bg-\[#E7EAF6\] text-\[#171A2E\]/);
    assert.match(html, /Inter\+Tight/);
    assert.match(html, /JetBrains\+Mono:wght@400;600/);
    assert.match(html, /Noto\+Sans\+Devanagari/);
  });

  it('no generic indigo-era chrome tokens survive in UI components', () => {
    assert.doesNotMatch(allUi, /#4F46E5|#4338CA|#EEF2FF|#F7F7F8|#111827|#E5E7EB/i);
  });

  it('signature components exist and are used on shell, Home, Full Auto, approval', () => {
    const slate = read('src/components/ProofSlate.tsx');
    for (const name of ['ProofSlateMark', 'PacingTicks', 'CutDivider', 'ProofSeal', 'EvidenceChip', 'SlateStrip', 'StageFrame']) {
      assert.match(slate, new RegExp(`export function ${name}`));
    }
    assert.match(read('src/App.tsx'), /ProofCutMark/);
    assert.match(read('src/App.tsx'), /Drafts with receipts/);
    assert.match(read('src/components/OverviewView.tsx'), /SlateStrip/);
    assert.match(read('src/components/FullAutoPanel.tsx'), /variant="hypothesis"/);
    assert.match(read('src/components/StudioView.tsx'), /ProofSeal/);
    assert.match(read('src/components/FigmaUi.tsx'), /StageFrame/);
    assert.match(read('src/components/BehindTheScenesPanel.tsx'), /SlateStrip/);
    assert.match(read('src/components/TimelineEditorPanel.tsx'), /PacingTicks/);
  });
});
