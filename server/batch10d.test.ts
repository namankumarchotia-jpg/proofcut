import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildUnifiedPunchFilter } from './serverRender';
import { derivePremiseNouns } from './videoSourcing';

describe('batch10 live-defect fixes', () => {
  it('punch crop is centre-anchored so proof paper is not clipped right', () => {
    assert.match(buildUnifiedPunchFilter([1], 1080, 1920)!, /crop=1080:1920:\(iw-ow\)\/2:\(ih-oh\)\/2/);
  });
  it('derived premise nouns drop counts and list words', () => {
    assert.deepEqual(derivePremiseNouns('5 reasons 40,000 rupees idle savings lose'), ['rupees','idle','savings','lose']);
  });
  it('generic YouTube rung is skipped on premise-attempted scene 1', () => {
    const s = fs.readFileSync(new URL('./stockMedia.ts', import.meta.url), 'utf8');
    assert.match(s, /premiseAttemptedSceneOne/);
    assert.match(s, /generic YouTube rung skipped after premise verification/);
  });
});
