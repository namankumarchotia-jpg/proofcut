import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { buildHookCardPlan, hookCardLayout, hookCardLineRevealSec } from './hookVisualMatch';
import type { ProofCardPlan } from './proofCard';
import {
  creatorPlaceholderPreviewState,
  hookCardPreviewState,
  resolveSceneCardPreview,
  type SceneCardPreviewSceneLike,
} from './sceneCardPreview';

// Batch 12 lane B: hook-card Studio preview parity (+ creator
// placeholder on-frame text). Pure mapping tests only — no provider
// calls, no quota. Server reference: serverRender scene resolution
// (~line 1015) and filter choice (~line 1246):
// proof card > hook card > text card > media.

const HOOK = '5 reasons 40,000 rupees idle';
const hookPlan = buildHookCardPlan(HOOK, 'test reason');
const proofPlan = {
  kind: 'proof_card',
  header: 'FROM YOUR NOTE',
  lines: [{ label: 'idle', display: '40,000', barFrac: null }],
  comparable: false,
  truncatedCount: 0,
} as unknown as ProofCardPlan;
const placeholder = { onFrameText: 'NEEDS YOUR CLIP — scene 1: film yourself. No footage was invented for this scene.' };

describe('batch12b preview precedence mirrors serverRender', () => {
  it('proof card beats hook card, text card and media markers', () => {
    const scene: SceneCardPreviewSceneLike = {
      visualSourceType: 'proof_card',
      fallbackRung: 'proof_card',
      visualIntent: 'textCard',
      proofCard: proofPlan,
      hookCard: hookPlan,
      creatorPlaceholder: placeholder,
    };
    const r = resolveSceneCardPreview(scene);
    assert.equal(r.kind, 'proof_card');
    assert.equal(r.creatorPlaceholderText, undefined);
  });

  it('hook card beats its own text-card markers (the batch 11 preview gap)', () => {
    // applyHookCardToScene stamps text_card markers + the plan; the
    // preview previously drew the generic text card for this shape.
    const scene: SceneCardPreviewSceneLike = {
      visualSourceType: 'text_card',
      fallbackRung: 'text_card',
      visualIntent: 'textCard',
      hookCard: hookPlan,
      creatorPlaceholder: placeholder,
    };
    const r = resolveSceneCardPreview(scene);
    assert.equal(r.kind, 'hook_card');
    assert.equal(r.creatorPlaceholderText, undefined);
  });

  it('hook plan wins even on media markers and over proof markers without a plan', () => {
    assert.equal(
      resolveSceneCardPreview({ visualSourceType: 'licensed_stock', hookCard: hookPlan }).kind,
      'hook_card',
    );
    assert.equal(
      resolveSceneCardPreview({
        visualSourceType: 'proof_card',
        fallbackRung: 'proof_card',
        hookCard: hookPlan,
      }).kind,
      'hook_card',
    );
  });

  it('proof markers without a valid plan fall to text card, placeholder carried', () => {
    const r = resolveSceneCardPreview({
      visualSourceType: 'proof_card',
      fallbackRung: 'proof_card',
      creatorPlaceholder: placeholder,
    });
    assert.equal(r.kind, 'text_card');
    assert.equal(r.creatorPlaceholderText, placeholder.onFrameText);
  });

  it('text card by any marker carries placeholder text; media ignores it', () => {
    for (const scene of [
      { visualSourceType: 'text_card' },
      { fallbackRung: 'text_card' },
      { visualIntent: 'textCard' },
    ] as SceneCardPreviewSceneLike[]) {
      const r = resolveSceneCardPreview({ ...scene, creatorPlaceholder: placeholder });
      assert.equal(r.kind, 'text_card');
      assert.equal(r.creatorPlaceholderText, placeholder.onFrameText);
    }
    const media = resolveSceneCardPreview({
      visualSourceType: 'licensed_stock',
      fallbackRung: 'candidate',
      creatorPlaceholder: placeholder,
    });
    assert.equal(media.kind, 'media');
    assert.equal(media.creatorPlaceholderText, undefined);
  });

  it('bare proof plan without proof markers is media (server quirk, mirrored)', () => {
    assert.equal(
      resolveSceneCardPreview({ visualSourceType: 'licensed_stock', proofCard: proofPlan }).kind,
      'media',
    );
    assert.equal(resolveSceneCardPreview(null).kind, 'media');
    assert.equal(resolveSceneCardPreview(undefined).kind, 'media');
    // Empty-lines hook plan is not a hook card.
    assert.equal(
      resolveSceneCardPreview({
        visualSourceType: 'text_card',
        hookCard: { ...hookPlan, lines: [] },
      }).kind,
      'text_card',
    );
  });
});

describe('batch12b hook-card layout-to-preview mapping', () => {
  it('at render size 1080x1920 the preview state is the shared layout + server drawbox offsets', () => {
    const state = hookCardPreviewState({
      plan: hookPlan, width: 1080, height: 1920, elapsedSec: 5, durationSec: 5,
    });
    const layout = hookCardLayout(1080, 1920, hookPlan);
    assert.deepEqual(state.layout, layout);
    // buildHookCardFilter: offset sheet +6/+8, rule max(2, H*0.0016),
    // hairlines inset W*0.055 with width paper.w - W*0.11.
    assert.equal(state.offsetSheet.x, layout.paper.x + 6);
    assert.equal(state.offsetSheet.y, layout.paper.y + 8);
    assert.equal(state.rule.y, layout.ruleY);
    assert.equal(state.rule.h, Math.max(2, Math.round(1920 * 0.0016)));
    state.hairlines.forEach((hairline, i) => {
      assert.equal(hairline.x, layout.paper.x + Math.round(1080 * 0.055));
      assert.equal(hairline.w, layout.paper.w - Math.round(1080 * 0.11));
      assert.equal(hairline.y, layout.hairlineYs[i]);
      assert.equal(hairline.visible, true);
    });
    // Stake figure verbatim from the hook, top-centre anchored.
    assert.equal(state.figure?.text, '40,000');
    assert.equal(state.figure?.x, 501); // batch 19: paper centre (120..882), not frame centre
    assert.equal(state.figure?.y, layout.figureY);
    assert.equal(state.figure?.fontPx, layout.figureFontPx);
    assert.deepEqual(state.lines.map((l) => l.text), hookPlan.lines);
    state.lines.forEach((line, i) => {
      assert.equal(line.x, 501);
      assert.equal(line.y, layout.lineYs[i]);
      assert.equal(line.fontPx, layout.lineFontPx);
      assert.equal(line.opacity, 1);
    });
  });

  it('at preview size 540x960 geometry halves and paper sits in the card zone', () => {
    const state = hookCardPreviewState({
      plan: hookPlan, width: 540, height: 960, elapsedSec: 5, durationSec: 5,
    });
    const { paper } = state.layout;
    assert.equal(state.offsetSheet.x, paper.x + 3);
    assert.equal(state.offsetSheet.y, paper.y + 4);
    // Batch 19: paper top at cover-band top (240 at half scale),
    // bottom at/above card-zone bottom (440), clear of caption.
    assert.equal(paper.y, 240);
    assert.ok(paper.y + paper.h <= 440, `paper bottom ${paper.y + paper.h}`);
    assert.equal(state.figure?.x, Math.round(paper.x + paper.w / 2));
  });

  it('line reveal follows hookCardLineRevealSec with the 100ms ASS fade', () => {
    const at = (elapsedSec: number) =>
      hookCardPreviewState({ plan: hookPlan, width: 540, height: 960, elapsedSec, durationSec: 4 });
    assert.equal(at(0).figure?.opacity, 0);
    assert.equal(at(0.1).figure?.opacity, 1);
    hookPlan.lines.forEach((_, i) => {
      const reveal = hookCardLineRevealSec(i);
      assert.equal(at(reveal - 0.01).lines[i].opacity, 0, `line ${i} hidden before reveal`);
      assert.equal(at(reveal).lines[i].revealSec, reveal);
      assert.ok(Math.abs(at(reveal + 0.05).lines[i].opacity - 0.5) < 1e-9, `line ${i} mid-fade`);
      assert.ok(Math.abs(at(reveal + 0.1).lines[i].opacity - 1) < 1e-9);
      assert.equal(at(reveal - 0.01).hairlines[i].visible, false);
      assert.equal(at(reveal).hairlines[i].visible, true);
    });
  });

  it('short scene: ASS line reveal clamps to duration-0.2, hairline stagger does not (server split)', () => {
    const state = hookCardPreviewState({
      plan: hookPlan, width: 540, height: 960, elapsedSec: 0.3, durationSec: 0.5,
    });
    const last = hookPlan.lines.length - 1;
    assert.ok(hookCardLineRevealSec(last) > 0.3, 'fixture stagger exceeds clamp');
    assert.equal(state.lines[last].revealSec, 0.3);
    assert.equal(state.lines[last].opacity, 0);
    assert.equal(state.hairlines[last].visible, false);
  });

  it('no stake figure in hook -> no figure line, lines still verbatim', () => {
    const plan = buildHookCardPlan('Stop calling idle cash safe', 'test');
    assert.equal(plan.stakeFigure, null);
    const state = hookCardPreviewState({
      plan, width: 540, height: 960, elapsedSec: 5, durationSec: 5,
    });
    assert.equal(state.figure, null);
    assert.deepEqual(state.lines.map((l) => l.text), plan.lines);
    assert.equal(state.lines.map((l) => l.text).join(' '), plan.hookText);
  });
});

describe('batch12b creator placeholder preview mapping', () => {
  it('wrap, bottom anchor and font size match the server ASS event', () => {
    const text = placeholder.onFrameText;
    const state = creatorPlaceholderPreviewState({ text, width: 1080, height: 1920 });
    // Server uses this same state (batch 19): \an2 at the safe-box
    // centre x=504, card-zone bottom y=880, fitted font.
    assert.deepEqual(state.lines, text.replace(/(.{34,}?)\s+/g, '$1\n').split('\n'));
    assert.ok(state.lines.length > 1);
    assert.equal(state.lines.join(' '), text);
    assert.equal(state.centreX, 504);
    assert.equal(state.bottomY, 880);
    assert.ok(state.fontPx <= Math.round(1080 * 0.032) && state.fontPx >= 10,
      `fitted font ${state.fontPx}`);
    const preview = creatorPlaceholderPreviewState({ text, width: 540, height: 960 });
    assert.equal(preview.bottomY, 440);
    assert.equal(preview.centreX, 252);
    assert.ok(Math.abs(preview.fontPx * 2 - state.fontPx) <= 1, 'preview font halves');
  });
});

describe('batch12b ReelCanvasPlayer wiring', () => {
  const source = fs.readFileSync(
    path.join(process.cwd(), 'src/components/ReelCanvasPlayer.tsx'),
    'utf8',
  );

  it('preview draws hook card + placeholder through the shared pure state', () => {
    assert.match(source, /drawHookCard/);
    assert.match(source, /hookCardPreviewState\(/);
    assert.match(source, /creatorPlaceholderPreviewState\(/);
    assert.match(source, /HOOK_CARD_PAPER_HEX/);
    assert.match(source, /HOOK_CARD_RULE_HEX/);
  });

  it('one precedence resolver drives current, outgoing and preload decisions', () => {
    const uses = source.match(/resolveSceneCardPreview\(/g) ?? [];
    assert.ok(uses.length >= 4, `expected >=4 resolver uses, got ${uses.length}`);
    assert.match(source, /currentCardKind === 'hook_card'/);
    assert.match(source, /prevCardKind === 'hook_card'/);
    // No leftover direct text/proof precedence checks in the player.
    assert.doesNotMatch(source, /isTextCardScene\(/);
    assert.doesNotMatch(source, /isProofCardScene\(/);
  });
});
