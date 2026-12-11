import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
describe('Home action cards v11 — distinct per action', () => {
  it('topic/upload/agency each have own composition, no uniform Take grid', () => {
    const view = read('src/components/OverviewView.tsx');
    for (const cls of ['pc-action-topic', 'pc-action-upload', 'pc-action-agency', 'pc-action-typed', 'pc-action-filmstrip', 'pc-action-dossier']) {
      assert.match(view + read('src/index.css'), new RegExp(cls));
    }
    assert.doesNotMatch(view, /Take 0\{actionIndex/);
    assert.match(view, /lg:col-span-7/);
    assert.match(view, /lg:mt-10/);
  });
  it('reduced motion stills card lift and caret', () => {
    assert.match(read('src/index.css'), /prefers-reduced-motion: reduce\) \{\s*\.pc-action/);
  });
});
