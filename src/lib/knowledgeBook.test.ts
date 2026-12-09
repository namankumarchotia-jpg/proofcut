import test from 'node:test';
import assert from 'node:assert/strict';
import {
  KNOWLEDGE_BOOK_ENTRIES,
  LOOKUP_ORDER,
  lookupClipSourceByName,
  lookupEditingMethodByName,
  lookupKnowledgeEntryByName,
  lookupMemeTemplateByName,
  lookupMusicOrSfxByName,
  lookupRepurposingPromptByName,
  resolveKnowledgeBookContextForRun,
  searchKnowledgeBook,
  type KnowledgeEntryType,
} from '../data/knowledgeBook';

test('knowledgeBook includes all 18 @bendoescareer text animations and Constitución music (reel DgoQJnxt4pA)', () => {
  const animNames = [
    'split flap',
    'typewriter',
    'scramble decode',
    'mask rise',
    'gradient flow',
    'word stagger',
    'variable weight',
    'marker highlight',
    'number count-up',
    'rotating word',
    'scroll reveal',
    'outline to fill',
    'RGB glitch',
    'text on a path',
    'squiggle underline',
    '3D extrude',
    'text mask',
    'strike and replace',
  ];

  assert.equal(animNames.length, 18);
  for (const name of animNames) {
    const found = lookupEditingMethodByName(name);
    assert.ok(found, `Missing animation "${name}"`);
    assert.equal(found.sourceHandle, '@bendoescareer');
    assert.equal(found.sourcePostId, 'DgoQJnxt4pA');
    assert.ok(found.whatItDoes.length > 10);
    assert.ok(found.whenToUseIt.length > 10);
  }

  const song = lookupMusicOrSfxByName('Constitución');
  assert.ok(song);
  assert.equal(song.artist, 'Las eras');
  assert.equal(song.sourcePostId, 'DgoQJnxt4pA');
  assert.match(song.licence, /licence unknown/i);
});

test('knowledgeBook includes all 6 @dennisthinks_ repurposing prompts and Hypnotized music (reel DgnjnnnFM1F)', () => {
  const prompts = [
    '7-slide carousel',
    '5-post thread',
    'short newsletter',
    'clip finder',
    'quote cards',
    'hook remix',
  ];
  for (const name of prompts) {
    const entry = lookupRepurposingPromptByName(name);
    assert.ok(entry, `Missing repurposing prompt "${name}"`);
    assert.equal(entry.sourceHandle, '@dennisthinks_');
    assert.equal(entry.sourcePostId, 'DgnjnnnFM1F');
  }

  const song = lookupMusicOrSfxByName('Hypnotized (Instrumental)');
  assert.ok(song);
  assert.equal(song.artist, 'Company Money');
  assert.equal(song.sourcePostId, 'DgnjnnnFM1F');
});

test('knowledgeBook catalogues @manish_d3mon meme example, clipping stack, clip-finding sites, viral script skill, and motion repos', () => {
  // 3. Meme example (@manish_d3mon, DgmXngdP84M)
  const meme = lookupMemeTemplateByName('Gen Z Anupama x Avengers Doomsday');
  assert.ok(meme);
  assert.equal(meme.sourceHandle, '@manish_d3mon');
  assert.equal(meme.sourcePostId, 'DgmXngdP84M');
  assert.ok(meme.slangTerms?.includes('aura farming'));
  assert.ok(meme.slangTerms?.includes('no cap bro'));

  // 4. Clipping stack (@nick_saraev, Dgg4wPFhn8T)
  for (const tool of ['yt-dlp', 'AutoClip', 'Postiz']) {
    const entry = lookupClipSourceByName(tool);
    assert.ok(entry, `Missing clipping tool "${tool}"`);
    assert.equal(entry.sourcePostId, 'Dgg4wPFhn8T');
  }

  // 5. Clip-finding sites (DfWt_wpPQzN)
  for (const site of ['Yarn.co', 'Clipcafe', 'Playphrase.me']) {
    const entry = lookupClipSourceByName(site);
    assert.ok(entry, `Missing clip-finding site "${site}"`);
    assert.equal(entry.sourcePostId, 'DfWt_wpPQzN');
  }
  const yarn = lookupClipSourceByName('Yarn.co');
  assert.match(yarn?.category ?? '', /Top Choice/i);

  // 6. Viral script skill (@aansh.ai, DgmvSkbk6K8)
  const scriptSkill = lookupEditingMethodByName('Viral Script Skill');
  assert.ok(scriptSkill);
  assert.equal(scriptSkill.sourceHandle, '@aansh.ai');
  assert.equal(scriptSkill.sourcePostId, 'DgmvSkbk6K8');
  assert.ok(lookupEditingMethodByName('Name + Number Hook'));
  assert.ok(lookupEditingMethodByName('Hook to Stakes to Twist to Payoff'));
  assert.ok(lookupEditingMethodByName('New Hook Every 8–12 Seconds'));
  const freakedOut = lookupMusicOrSfxByName('FREAKED OUT');
  assert.ok(freakedOut);
  assert.equal(freakedOut.artist, 'Fat Papi, prodshushy');
  assert.equal(freakedOut.sourcePostId, 'DgmvSkbk6K8');

  // 7. Motion-design repos (@sansser.ai, DgkQYUjOa5e)
  for (const repo of [
    'Lemo Opuscar',
    'Video ShotCraft',
    'Blender MCP',
    'Manim',
    'pixelfx',
    'librosa',
    'React Three Rapier',
  ]) {
    const entry = lookupEditingMethodByName(repo);
    assert.ok(entry, `Missing motion repo "${repo}"`);
    assert.equal(entry.sourceHandle, '@sansser.ai');
    assert.equal(entry.sourcePostId, 'DgkQYUjOa5e');
  }
});

test('LOOKUP_ORDER documents all 5 entry types and searchKnowledgeBook filters by name, type, handle, and reel ID', () => {
  const types: KnowledgeEntryType[] = [
    'meme_template',
    'bgm_music_sfx',
    'video_clip_source',
    'editing_method',
    'repurposing_prompt',
  ];
  for (const t of types) {
    assert.ok(LOOKUP_ORDER[t].primary.length > 10);
    assert.ok(LOOKUP_ORDER[t].fallback.length > 10);
  }
  assert.ok(KNOWLEDGE_BOOK_ENTRIES.length >= 40);

  const byHandle = searchKnowledgeBook('@bendoescareer');
  assert.ok(byHandle.length >= 19); // 18 animations + 1 track

  const bySlang = searchKnowledgeBook('aura farming', 'meme_template');
  assert.equal(bySlang.length, 1);
  assert.equal(bySlang[0].name, 'Gen Z Anupama x Avengers Doomsday');

  const exactNoAccents = lookupKnowledgeEntryByName('constitucion', 'bgm_music_sfx');
  assert.equal(exactNoAccents?.name, 'Constitución');
});

test('resolveKnowledgeBookContextForRun resolves requested meme, motion style, music reference & script pacing', () => {
  const ctx = resolveKnowledgeBookContextForRun({
    focusPrompt: 'Use type: Gen Z Anupama x Avengers Doomsday with scramble decode and FREAKED OUT vibe',
    karaokeStyle: 'bold_pop',
  });
  assert.equal(ctx.matchedMeme?.name, 'Gen Z Anupama x Avengers Doomsday');
  assert.equal(ctx.matchedMusic?.name, 'FREAKED OUT');
  assert.equal(ctx.recommendedCaptionMotion.name, 'scramble decode');
  assert.match(ctx.promptSummary, /DgmXngdP84M/);
  assert.match(ctx.promptSummary, /8–12 Seconds/i);
});


test('knowledgeBook includes the 6 distilled Gemini-measured entries in the book ProofCut reads', () => {
  const distilled = KNOWLEDGE_BOOK_ENTRIES.filter(
    (e) =>
      e.id.startsWith('kb-distilled-') && !e.id.startsWith('kb-distilled-niche-')
  );
  assert.equal(distilled.length, 6);
  for (const entry of distilled) {
    assert.equal(entry.entryType, 'editing_method');
    assert.match(entry.licence, /licence unknown/i);
    assert.ok((entry.patternRules ?? []).length > 0, `${entry.id} needs patternRules`);
  }
  // Standalone entries stay labelled n=1; grouped entries cite their n.
  assert.ok(distilled.some((e) => e.name.includes('(n=1)')));
  assert.ok(distilled.some((e) => e.name.includes('(n=9)')));
  // Lookup by name and run-context matching both reach distilled entries.
  const fast = lookupEditingMethodByName('fast on-beat hard-cut pacing');
  assert.ok(fast, 'distilled fast entry should be lookup-able by alias');
  assert.equal(fast.id, 'kb-distilled-fast-onbeat');
  const ctx = resolveKnowledgeBookContextForRun({
    focusPrompt: 'use fast on-beat hard-cut pacing for this reel',
  });
  assert.ok(ctx.matchedEntries.some((e) => e.id === 'kb-distilled-fast-onbeat'));
  assert.match(ctx.promptSummary, /Distilled Editing Pattern Requested/);
  assert.match(ctx.promptSummary, /1\.5s/);
});

test('knowledgeBook includes 7 AVE/SHOT dataset entries with honest labelling', () => {
  const dataset = KNOWLEDGE_BOOK_ENTRIES.filter((e) => e.id.startsWith('kb-dataset-'));
  assert.equal(dataset.length, 7);
  for (const entry of dataset) {
    assert.equal(entry.entryType, 'editing_method');
    assert.match(entry.licence, /licence unknown/i, `${entry.id} licence`);
    assert.ok((entry.patternRules ?? []).length >= 3, `${entry.id} patternRules`);
    assert.match(entry.name, /movie-derived|general short-form/i, `${entry.id} population label`);
    assert.match(entry.sourceLabel, /n=|5,591|648/, `${entry.id} source counts`);
  }
  const ave = dataset.filter((e) => e.id.startsWith('kb-dataset-ave-'));
  const shot = dataset.filter((e) => e.id.startsWith('kb-dataset-shot-'));
  assert.equal(ave.length, 5);
  assert.equal(shot.length, 2);
  for (const e of ave) assert.match(e.whatItDoes + e.whenToUseIt, /movie|film/i);
  for (const e of shot) assert.match(e.whatItDoes + e.whereItComesFrom, /general|frames/i);
  // Lookup + Stage 2 prompt flow reach dataset entries.
  const scale = lookupEditingMethodByName('shot scale variety');
  assert.equal(scale?.id, 'kb-dataset-ave-shot-scale');
  const ctx = resolveKnowledgeBookContextForRun({
    focusPrompt: 'use shot scale variety and short-form cut density',
  });
  assert.ok(ctx.matchedEntries.some((e) => e.id === 'kb-dataset-ave-shot-scale'));
  assert.ok(ctx.matchedEntries.some((e) => e.id === 'kb-dataset-shot-cut-density'));
  assert.match(ctx.promptSummary, /Dataset Editing Pattern Requested/);
  assert.match(ctx.promptSummary, /74\.71%/);
  assert.match(ctx.promptSummary, /licence unknown/i);
});

test('per-niche entries exist only for the thirteen n=3 niches, labelled one-creator', () => {
  const perNiche = KNOWLEDGE_BOOK_ENTRIES.filter((e) =>
    e.id.startsWith('kb-distilled-niche-')
  );
  assert.deepEqual(
    perNiche.map((e) => e.id).sort(),
    [
      'kb-distilled-niche-beauty-skincare-n3',
      'kb-distilled-niche-career-corporate-life-n3',
      'kb-distilled-niche-cars-automotive-n3',
      'kb-distilled-niche-comedy-sketch-n3',
      'kb-distilled-niche-dating-relationships-n3',
      'kb-distilled-niche-education-learning-n3',
      'kb-distilled-niche-fashion-styling-n3',
      'kb-distilled-niche-food-quick-recipes-n3',
      'kb-distilled-niche-gaming-n3',
      'kb-distilled-niche-home-interior-diy-n3',
      'kb-distilled-niche-pets-animals-n3',
      'kb-distilled-niche-science-fun-facts-n3',
      'kb-distilled-niche-travel-destinations-n3',
    ]
  );
  for (const entry of perNiche) {
    assert.match(entry.name, /\(n=3, one creator\)/);
    assert.match(entry.licence, /licence unknown/i);
    // The one-creator caveat must be in the first two patternRules: those
    // are the only rules resolveKnowledgeBookContextForRun puts in the
    // Stage 2 prompt for distilled entries.
    assert.match(entry.patternRules?.[1] ?? '', /NOT a .* niche-wide rule/);
    assert.equal(entry.sourcePostId.split(', ').length, 3);
  }
  // No entry claims n=3 for an n<=2 niche or health-wellness (n=1, thin).
  assert.ok(!perNiche.some((e) => e.id.includes('health')));
  const travel = lookupEditingMethodByName('travel-destinations pacing n=3');
  assert.equal(travel?.id, 'kb-distilled-niche-travel-destinations-n3');
  const ctx = resolveKnowledgeBookContextForRun({
    focusPrompt: 'use travel-destinations pacing n=3 for this reel',
  });
  assert.ok(
    ctx.matchedEntries.some(
      (e) => e.id === 'kb-distilled-niche-travel-destinations-n3'
    )
  );
  assert.match(ctx.promptSummary, /one creator/);
  assert.match(ctx.promptSummary, /NOT a travel-destinations niche-wide rule/);
});
