import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ML_CROSS_NICHE_CAVEAT,
  ML_CROSS_NICHE_EVIDENCE,
  ML_CROSS_NICHE_KNOWLEDGE_BOOK_ENTRIES,
  ML_PER_NICHE_ELIGIBILITY_AUDIT,
} from '../data/mlCrossNicheKnowledgeBook';

// Expected counts computed 15 Dec 2026 from
// ~/workspace/proofcut-ml-library/niche-aggregates.json (89 profiles:
// 61 Short, 28 long-form; per-video occurrence, normalised
// lowercase/whitespace, exact-string unless a family is named).
// [n, distinctCreators, shortForm, longForm]
const EXPECTED: Record<string, [number, number, number, number]> = {
  'kb-ml-cross-hard-cut': [82, 30, 54, 28],
  'kb-ml-cross-zoom-cut': [12, 11, 6, 6],
  'kb-ml-cross-crossfade': [6, 5, 0, 6],
  'kb-ml-cross-hook-structure': [71, 28, 52, 19],
  'kb-ml-cross-closing-beat': [39, 22, 14, 25],
  'kb-ml-cross-zoom-punch-in': [40, 25, 24, 16],
  'kb-ml-cross-slow-zoom': [10, 9, 4, 6],
  'kb-ml-cross-speed-change': [8, 7, 6, 2],
  'kb-ml-cross-pacing-bands': [89, 30, 61, 28],
  'kb-ml-cross-on-beat-fast': [32, 20, 23, 9],
  'kb-ml-cross-caption-theme': [65, 28, 41, 24],
  'kb-ml-cross-caption-pop': [31, 19, 21, 10],
  'kb-ml-cross-hook-immediate-direct': [53, 25, 39, 14],
};

describe('ML cross-niche Knowledge Book entries', () => {
  it('has exactly the 13 computed cross-niche entries, no per-niche entry', () => {
    assert.equal(ML_CROSS_NICHE_KNOWLEDGE_BOOK_ENTRIES.length, 13);
    assert.deepEqual(
      ML_CROSS_NICHE_KNOWLEDGE_BOOK_ENTRIES.map((e) => e.id).sort(),
      Object.keys(EXPECTED).sort()
    );
    for (const e of ML_CROSS_NICHE_KNOWLEDGE_BOOK_ENTRIES) {
      assert.match(e.id, /^kb-ml-cross-/);
      assert.match(e.name, /^ML cross-niche:/);
      assert.equal(e.category, 'ML Cross-Niche Patterns (Gemini-measured)');
      // No single-niche claim: name/category must not name a niche slug.
      for (const audit of ML_PER_NICHE_ELIGIBILITY_AUDIT) {
        assert.ok(!e.name.includes(audit.niche), `${e.id} names ${audit.niche}`);
        assert.ok(!e.category.includes(audit.niche), e.id);
      }
    }
  });

  it('every entry states n>=3 and distinct creators>=2, matching aggregates', () => {
    const evidenceById = new Map(ML_CROSS_NICHE_EVIDENCE.map((e) => [e.entryId, e]));
    assert.equal(ML_CROSS_NICHE_EVIDENCE.length, 13);
    for (const entry of ML_CROSS_NICHE_KNOWLEDGE_BOOK_ENTRIES) {
      const ev = evidenceById.get(entry.id);
      assert.ok(ev, entry.id);
      const [n, creators, shortForm, longForm] = EXPECTED[entry.id];
      assert.equal(ev.n, n, entry.id);
      assert.equal(ev.distinctCreators, creators, entry.id);
      assert.equal(ev.shortForm, shortForm, entry.id);
      assert.equal(ev.longForm, longForm, entry.id);
      assert.ok(ev.n >= 3, entry.id);
      assert.ok(ev.distinctCreators >= 2, entry.id);
      // Evidence is internally consistent with its own source list.
      assert.equal(ev.sources.length, ev.n, entry.id);
      assert.equal(ev.shortForm + ev.longForm, ev.n, entry.id);
      assert.equal(new Set(ev.sources.map((s) => s.videoId)).size, ev.n, entry.id);
      assert.equal(new Set(ev.sources.map((s) => s.creator)).size, ev.distinctCreators, entry.id);
      assert.deepEqual([...ev.creators].sort(), [...new Set(ev.sources.map((s) => s.creator))].sort(), entry.id);
      // n and creators are stated in the entry text itself.
      assert.ok(entry.name.includes(`n=${n}`), entry.id);
      assert.ok(entry.name.includes(`${creators} creators`), entry.id);
      assert.ok(entry.sourceLabel.includes(`n=${n} videos`), entry.id);
      assert.ok(entry.sourceLabel.includes(`${creators} distinct creators`), entry.id);
    }
  });

  it('headline pattern counts are stated in patternRules', () => {
    const byId = new Map(ML_CROSS_NICHE_KNOWLEDGE_BOOK_ENTRIES.map((e) => [e.id, e]));
    const rule0 = (id: string) => byId.get(id)?.patternRules?.[0] ?? '';
    assert.match(rule0('kb-ml-cross-hard-cut'), /82\/89 videos, 30 distinct creators \(Short 54\/61, long-form 28\/28\)/);
    assert.match(rule0('kb-ml-cross-hook-structure'), /71\/89 videos, 28 distinct creators.*exact "hook" 50\/89/);
    assert.match(rule0('kb-ml-cross-closing-beat'), /39\/89 videos, 22 distinct creators \(Short 14\/61, long-form 25\/28\)/);
    assert.match(rule0('kb-ml-cross-zoom-punch-in'), /40\/89 videos, 25 distinct creators.*exact singular 31\/89/);
    assert.match(rule0('kb-ml-cross-pacing-bands'), /Median avg shot: all 3\.94s \(n=89, 30 creators\), Short 3\.8s \(n=61\), long-form 4\.9s \(n=28\)/);
    assert.match(rule0('kb-ml-cross-on-beat-fast'), /On-beat in 31\/89 videos, 20 distinct creators; 15\/16 fast-paced videos on-beat/);
    assert.match(rule0('kb-ml-cross-caption-theme'), /Captions present 65\/89, 28 distinct creators.*white 57, bold 41, sans-serif 35, centred 29/);
    assert.match(rule0('kb-ml-cross-crossfade'), /6\/89 videos, 5 distinct creators \(Short 0\/61, long-form 6\/28\)/);
  });

  it('licence unknown and creator-anchored caveat on every entry', () => {
    for (const e of ML_CROSS_NICHE_KNOWLEDGE_BOOK_ENTRIES) {
      assert.equal(e.licence, 'licence unknown', e.id);
      assert.ok(e.sourceLabel.endsWith('licence unknown'), e.id);
      assert.ok(e.whereItComesFrom.includes(ML_CROSS_NICHE_CAVEAT), e.id);
      assert.ok(e.patternRules?.includes(ML_CROSS_NICHE_CAVEAT), e.id);
      assert.match(ML_CROSS_NICHE_CAVEAT, /one creator x3/);
      assert.match(ML_CROSS_NICHE_CAVEAT, /not a niche law/);
    }
  });

  it('sourceLabel carries every source video id and URL', () => {
    const evidenceById = new Map(ML_CROSS_NICHE_EVIDENCE.map((e) => [e.entryId, e]));
    for (const entry of ML_CROSS_NICHE_KNOWLEDGE_BOOK_ENTRIES) {
      const ev = evidenceById.get(entry.id)!;
      for (const s of ev.sources) {
        assert.ok(entry.sourceLabel.includes(s.videoId), `${entry.id} ${s.videoId}`);
        assert.ok(entry.sourceLabel.includes(s.url), `${entry.id} ${s.url}`);
        assert.match(s.url, /^https:\/\/www\.youtube\.com\/watch\?v=[A-Za-z0-9_-]{11}$/);
      }
      assert.equal(entry.sourcePostId, ev.sources.map((s) => s.videoId).join(', '));
    }
  });

  it('eligibility audit: all 30 niches ineligible, technology-ai-tools n=2', () => {
    assert.equal(ML_PER_NICHE_ELIGIBILITY_AUDIT.length, 30);
    assert.equal(
      ML_PER_NICHE_ELIGIBILITY_AUDIT.reduce((sum, a) => sum + a.n, 0),
      89
    );
    for (const a of ML_PER_NICHE_ELIGIBILITY_AUDIT) {
      assert.equal(a.eligibleForPerNicheEntry, false, a.niche);
      if (a.niche === 'technology-ai-tools') {
        assert.equal(a.n, 2);
        assert.match(a.reason, /n=2 \(<3\)/);
      } else {
        assert.equal(a.n, 3, a.niche);
        assert.match(a.reason, /one creator x3/, a.niche);
        assert.match(a.reason, /distinctCreators=1 <2/, a.niche);
      }
    }
    assert.equal(
      ML_PER_NICHE_ELIGIBILITY_AUDIT.filter((a) => a.n === 3).length,
      29
    );
  });
});
