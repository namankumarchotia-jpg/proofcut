import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import {
  effectiveCreateTopic,
  hasCreateTopic,
  mergeHeldTopicIntoWorkflow,
  normalizeComposerTopic,
} from './composerHandoff';

const root = join(import.meta.dirname, '..', '..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');

describe('composer -> Create topic hand-off (pure)', () => {
  test('normalises whitespace only, never rewrites words', () => {
    assert.equal(normalizeComposerTopic('  index   funds\nfor beginners '), 'index funds for beginners');
    assert.equal(normalizeComposerTopic(''), '');
    assert.equal(normalizeComposerTopic(undefined), '');
    assert.equal(normalizeComposerTopic('x'.repeat(300)).length, 240);
  });

  test('held composer topic wins over a theme suggestion topic', () => {
    const workflow = { runSettings: { sourceTopic: 'suggested topic' }, themeConfirmed: false };
    const merged = mergeHeldTopicIntoWorkflow(workflow, 'index funds for beginners');
    assert.equal(merged.runSettings.sourceTopic, 'index funds for beginners');
    // Input not mutated.
    assert.equal(workflow.runSettings.sourceTopic, 'suggested topic');
  });

  test('empty held topic keeps the suggestion topic; no settings yet is a no-op', () => {
    const workflow = { runSettings: { sourceTopic: 'suggested topic' } };
    assert.equal(mergeHeldTopicIntoWorkflow(workflow, '  '), workflow);
    const bare = { runSettings: null };
    assert.equal(mergeHeldTopicIntoWorkflow(bare, 'my topic'), bare);
  });

  test('effective topic prefers the editable held field, falls back to settings', () => {
    assert.equal(effectiveCreateTopic('edited topic', 'old topic'), 'edited topic');
    assert.equal(effectiveCreateTopic('', 'settings topic'), 'settings topic');
    assert.equal(hasCreateTopic('', ''), false);
    assert.equal(hasCreateTopic('topic', ''), true);
  });
});

describe('composer -> Create wiring (source guards)', () => {
  test('Home hands its composer topic to Create instead of dropping it', () => {
    const overview = read('src/components/OverviewView.tsx');
    assert.match(overview, /onOpenCreateWithTopic/);
    assert.match(overview, /Continue in Create/);
  });

  test('App holds the pending topic and passes it into Studio', () => {
    const app = read('src/App.tsx');
    assert.match(app, /pendingCreateTopic/);
    assert.match(app, /initialTopic=\{pendingCreateTopic\}/);
  });

  test('Studio seeds an always-visible editable topic field from initialTopic', () => {
    const studio = read('src/components/StudioView.tsx');
    assert.match(studio, /initialTopic/);
    assert.match(studio, /id="create-topic"/);
    assert.match(studio, /mergeHeldTopicIntoWorkflow/);
  });
});
