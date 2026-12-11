import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

/**
 * v4 error/empty/loading + a11y completeness guards (source-level, same
 * pattern as uiA11y/round3A11y): success notices must be announced,
 * placeholders must meet contrast, empty lists must say so, and heavy
 * Studio panels must stay lazy.
 */
const root = join(import.meta.dirname, '..', '..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');
const componentFiles = readdirSync(join(root, 'src/components'))
  .filter((f) => f.endsWith('.tsx'))
  .map((f) => `src/components/${f}`);
const allUi = ['src/App.tsx', ...componentFiles].map(read).join('\n');

describe('v4 states + a11y', () => {
  it('no low-contrast placeholder text remains (#9CA3AF on white is ~2.5:1)', () => {
    assert.doesNotMatch(allUi, /placeholder:text-\[#9CA3AF\]/);
  });

  it('success/info notices on main panels are announced with role=status', () => {
    for (const rel of [
      'src/components/StudioView.tsx',
      'src/components/ProductionQueueView.tsx',
      'src/components/VoiceMaterialInboxView.tsx',
      'src/components/RunsResultsView.tsx',
      'src/components/SetupHealthView.tsx',
      'src/components/BriefMistakesView.tsx',
      'src/components/AgencyClientsView.tsx',
      'src/components/UploadToReelView.tsx',
    ]) {
      assert.match(read(rel), /role="status"/, rel);
      assert.match(read(rel), /role="alert"/, rel);
    }
  });

  it('empty lists say what is missing and what to do next', () => {
    assert.match(read('src/components/VoiceMaterialInboxView.tsx'), /No messages to check yet/);
    assert.match(read('src/components/VoiceMaterialInboxView.tsx'), /No material saved yet/);
    assert.match(read('src/components/RunsResultsView.tsx'), /No reel attempts yet/);
    assert.match(read('src/components/TimelineEditorPanel.tsx'), /This draft has no scenes yet/);
    assert.match(read('src/components/OverviewView.tsx'), /StatePanel kind="empty"/);
  });

  it('long-running actions expose busy state', () => {
    assert.match(read('src/components/OverviewView.tsx'), /aria-busy=\{running\}/);
    assert.match(read('src/components/FullAutoPanel.tsx'), /aria-busy=\{building\}/);
    assert.match(read('src/components/TimelineEditorPanel.tsx'), /aria-busy=\{hookBusy\}/);
  });

  it('heavy Studio panels are lazy; collapsed panels mount on first open', () => {
    const studio = read('src/components/StudioView.tsx');
    for (const panel of [
      'TimelineEditorPanel',
      'ReelCanvasPlayer',
      'AutoThemePanel',
      'FullAutoPanel',
      'KnowledgeBookPanel',
      'EffectPresetPanel',
      'VoiceRecorder',
    ]) {
      assert.match(studio, new RegExp(`const ${panel} = lazy\\(`), panel);
      assert.doesNotMatch(studio, new RegExp(`import \\{ ${panel} \\} from`), panel);
    }
    assert.match(read('src/components/UxHelpers.tsx'), /hasOpened/);
  });

  it('hook variants UI labels provider vs template source', () => {
    const panel = read('src/components/TimelineEditorPanel.tsx');
    assert.match(panel, /Get provider hook options/);
    assert.match(panel, /Provider · /);
    assert.match(panel, /Template · /);
  });
});
