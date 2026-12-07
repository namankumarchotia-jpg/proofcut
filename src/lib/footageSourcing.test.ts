import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { sourceRealVisualsForScenes } from '../../server/stockMedia';
import type { CreatorWorkspace, ReelScene } from '../types/studio';

describe('Footage sourcing (DIAGNOSIS 2-S5, 2-S6, 2-S8)', () => {
  it('searches the concrete nouns and uses a text card when nothing matches', async () => {
    const realFetch = globalThis.fetch;
    const queries: string[] = [];
    globalThis.fetch = (async (input: unknown) => {
      const url = new URL(String(input));
      queries.push(url.searchParams.get('q') ?? '');
      return new Response(JSON.stringify({ results: [], hits: [] }), { status: 200 });
    }) as typeof fetch;
    try {
      const scene = {
        sceneNumber: 1, durationSec: 3, visualSourceType: 'licensed_stock', visualDescription: 'a quiet desk',
        onScreenCaption: 'x', voiceoverLine: 'x', soundCue: '', safeZoneNote: '', concreteNouns: ['zzqx'],
      } as ReelScene;
      const out = await sourceRealVisualsForScenes({
        workspace: { id: 'test-ws', materials: [] } as unknown as CreatorWorkspace,
        scenes: [scene],
        reelTitle: 'Test',
      });
      assert.deepEqual(out.textCardScenes, [1]);
      assert.equal(out.scenes[0].fallbackRung, 'text_card');
      assert.ok(queries.includes('zzqx'));
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});
