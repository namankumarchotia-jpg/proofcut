import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  auditStanceDensity,
  classifyStanceRejection,
  NICHE_STANCE_GRAMMAR,
  repairStanceFloor,
  resolveStanceNiche,
  stanceDensityPromptBlock,
  type StanceNicheId,
} from '../src/lib/stanceRepair';
import { createRepairAllocator, REPAIR_CAPS } from '../src/lib/repairAllocation';
import {
  detectVerdictLine,
  rapidListVariantConfig,
  type RapidListConfig,
} from '../src/lib/rapidListFormat';
import {
  applyVoiceBeatDirection,
  auditVoiceAuthenticityProxy,
  buildVoiceDirection,
  resolveVoiceBeatNiche,
  voiceProviderRenderings,
} from '../src/lib/voiceDirection';
import { buildEdgeTtsArgs } from './voiceChain';

// Batch 15 lane B: stance density/repair effectiveness + TTS beat
// direction. All provider/quota calls mocked — no live/Gemini calls,
// quota spent. Fixtures are test shapes (n=1 live evidence: stance
// 3/5 twice, TTS voice 2 in app — labelled in code, not re-claimed).
const verdictConfig: RapidListConfig = rapidListVariantConfig('verdict_5', {
  verdictBudgetMode: 'tight_words',
});
const quotaOk = () => ({ allowed: true, disclosure: 'fake quota ok' });

const threeOfFive = () => [
  { voiceoverLine: 'stop calling idle cash safe', onScreenCaption: 'idle cash is not safe' },
  { voiceoverLine: 'inflation eats your savings daily', onScreenCaption: 'inflation eats savings' },
  { voiceoverLine: 'savings account interest rates explained', onScreenCaption: 'interest rates basics' },
  { voiceoverLine: 'bank balance and monthly statements', onScreenCaption: 'monthly bank statements' },
  { voiceoverLine: 'follow or keep losing money', onScreenCaption: 'follow, stop losing' },
];

describe('batch15b stance density diagnosis', () => {
  it('3/5 audit names the arithmetic: floor 4, target 5, labels named', () => {
    const audit = auditStanceDensity({ config: verdictConfig, scenes: threeOfFive(), niche: 'finance' });
    assert.equal(audit.verdictPoints, 3);
    assert.equal(audit.neededPoints, 4);
    assert.equal(audit.targetPoints, 5);
    assert.equal(audit.deficit, 1);
    assert.equal(audit.floorMet, false);
    assert.equal(audit.ctaVerdict, true);
    assert.match(audit.disclosure, /verdicts 3\/5/);
    assert.match(audit.disclosure, /writing target 5\/5/);
    assert.ok(audit.diagnosis.some((d) => /zero slack/.test(d)));
    assert.ok(audit.diagnosis.some((d) => /point\(s\) 3, 4 read as topic labels/.test(d)));
  });

  it('CTA in the denominator: label CTA forces 4/4 content, named', () => {
    const scenes = threeOfFive();
    scenes[4] = { voiceoverLine: 'follow for daily money tips', onScreenCaption: 'daily money tips' };
    const audit = auditStanceDensity({ config: verdictConfig, scenes });
    assert.equal(audit.verdictPoints, 2);
    assert.equal(audit.ctaVerdict, false);
    assert.ok(audit.diagnosis.some((d) => /counts in the denominator/.test(d)));
    assert.ok(audit.diagnosis.some((d) => /every content point must be a verdict/.test(d)));
  });

  it('density prompt: every niche writes 5/5, floor unchanged as pass mark', () => {
    for (const niche of Object.keys(NICHE_STANCE_GRAMMAR) as StanceNicheId[]) {
      const block = stanceDensityPromptBlock({
        niche, pointCount: 5, spokenWords: { min: 5, max: 6 }, surface: 'spoken',
      });
      assert.match(block, /write 5\/5 verdicts, not the minimum/);
      assert.match(block, /approval floor is 80%/);
      assert.match(block, /TWO stance signals/);
      assert.match(block, /never "follow for more"/);
      assert.ok(block.includes(NICHE_STANCE_GRAMMAR[niche].label), niche);
      assert.ok(block.includes(NICHE_STANCE_GRAMMAR[niche].ctaShape), niche);
    }
    // Unknown niche: generic grammar, never borrows a niche silently.
    const generic = stanceDensityPromptBlock({ niche: 'underwater basket weaving', pointCount: 5 });
    assert.match(generic, /write 5\/5 verdicts/);
    assert.equal(resolveStanceNiche('underwater basket weaving'), undefined);
    assert.equal(resolveStanceNiche('street food reels'), 'food');
    assert.equal(resolveStanceNiche('comedy sketches'), 'comedy');
  });

  it('every niche marker word earns the unchanged detector read in a claim', () => {
    for (const [niche, grammar] of Object.entries(NICHE_STANCE_GRAMMAR)) {
      for (const word of grammar.markerWords) {
        assert.equal(
          detectVerdictLine(`this habit is ${word} for you`).verdict, true,
          `${niche} marker "${word}" must register`
        );
      }
      // And the label trap itself must NOT register (gate not weakened).
      const trap = grammar.labelTrap.replace(/"/g, '').split(' (')[0];
      assert.equal(detectVerdictLine(trap).verdict, false, `${niche} label trap stays a label`);
    }
  });
});

describe('batch15b stance repair effectiveness (mocked)', () => {
  it('3/5 -> 5/5 in ONE call: alternate candidates land when primaries are labels', async () => {
    let calls = 0;
    const out = await repairStanceFloor({
      config: verdictConfig,
      scenes: threeOfFive(),
      niche: 'finance',
      trySpendQuota: quotaOk,
      provider: async (req) => {
        calls += 1;
        assert.equal(req.strategy, 'standard');
        assert.equal(req.neededPoints, 1);
        assert.match(req.prompt, /TWO candidates in different verdict shapes/);
        assert.match(req.prompt, /Finance stance grammar/);
        return [
          {
            index: 3,
            voiceoverLine: 'savings account interest rates explained',
            onScreenCaption: 'interest rates basics',
            alternateVoiceoverLine: 'stop trusting banks with idle cash',
            alternateOnScreenCaption: 'banks profit, you wait',
          },
          {
            index: 4,
            voiceoverLine: 'bank balance and monthly statements',
            onScreenCaption: 'monthly bank statements',
            alternateVoiceoverLine: 'you lose buying power every month',
            alternateOnScreenCaption: 'buying power keeps shrinking',
          },
        ];
      },
    });
    assert.equal(calls, 1);
    assert.equal(out.after.verdictPoints, 5);
    assert.equal(out.floorMet, true);
    assert.ok(out.disclosures.some((d) => /alternate candidate accepted after primary rejected/.test(d)));
    assert.ok(out.disclosures.some((d) => /Stance density: verdicts 3\/5/.test(d)));
  });

  it('invented numbers reject in BOTH candidates; attempt 2 escalates with categories', async () => {
    const strategies: string[] = [];
    const out = await repairStanceFloor({
      config: verdictConfig,
      scenes: threeOfFive(),
      trySpendQuota: quotaOk,
      provider: async (req) => {
        strategies.push(req.strategy);
        if (req.attempt === 2) {
          assert.ok(req.previousRejectionCategories.includes('invented_number'));
          assert.match(req.prompt, /ESCALATED RETRY/);
          assert.match(req.prompt, /invented numbers: use ONLY figures/);
        }
        return [3, 4].map((index) => ({
          index,
          voiceoverLine: 'you save five hundred rupees monthly',
          onScreenCaption: 'save five hundred monthly',
          alternateVoiceoverLine: 'stop wasting nine thousand rupees yearly',
          alternateOnScreenCaption: 'wasting nine thousand yearly',
        }));
      },
    });
    assert.deepEqual(strategies, ['standard', 'escalated_single_shape']);
    assert.equal(out.floorMet, false);
    assert.equal(out.after.verdictPoints, 3);
    // Originals kept, below floor disclosed (approval block reason is
    // covered end-to-end in batch13b; gate itself unchanged).
    assert.equal(out.scenes[2].voiceoverLine, 'savings account interest rates explained');
    assert.ok(out.disclosures.some((d) => /still below floor/.test(d)));
    assert.ok(out.records.every((r) => !r.accepted));
  });

  it('mechanical salvage: filler trim and digit spelling, fully revalidated', async () => {
    const scenes = threeOfFive();
    scenes[2] = {
      voiceoverLine: 'forty thousand rupees in savings account',
      onScreenCaption: '40,000 rupees idle',
    };
    const out = await repairStanceFloor({
      config: verdictConfig,
      scenes,
      buyerDetail: 'I kept 40,000 rupees idle in my savings account.',
      trySpendQuota: quotaOk,
      provider: async () => [
        {
          index: 3,
          voiceoverLine: 'stop trusting banks with 40000',
          onScreenCaption: '40,000 rupees idle',
        },
        {
          index: 4,
          voiceoverLine: 'honestly stop trusting banks with idle cash',
          onScreenCaption: 'banks profit, you wait',
        },
      ],
    });
    assert.equal(out.floorMet, true, out.disclosures.join('\n'));
    assert.equal(out.scenes[2].voiceoverLine, 'stop trusting banks with forty thousand');
    assert.equal(out.scenes[3].voiceoverLine, 'stop trusting banks with idle cash');
    assert.ok(out.disclosures.some((d) => /salvage: digits spelled out/.test(d)));
    assert.ok(out.disclosures.some((d) => /salvage: leading filler dropped/.test(d)));
  });

  it('salvage never rescues an invented figure', async () => {
    const out = await repairStanceFloor({
      config: verdictConfig,
      scenes: threeOfFive(),
      trySpendQuota: quotaOk,
      maxAttempts: 1,
      provider: async () => [
        { index: 3, voiceoverLine: 'stop wasting 9000 rupees every year', onScreenCaption: 'wasting money yearly' },
        { index: 4, voiceoverLine: 'you lose buying power every month', onScreenCaption: 'buying power keeps shrinking' },
      ],
    });
    assert.equal(out.scenes[2].voiceoverLine, 'savings account interest rates explained');
    assert.ok(out.records.some((r) => r.index === 3 && !r.accepted));
  });

  it('transient provider error retries inside the cap; 429 never retries', async () => {
    let calls = 0;
    const out = await repairStanceFloor({
      config: verdictConfig,
      scenes: threeOfFive(),
      trySpendQuota: quotaOk,
      provider: async () => {
        calls += 1;
        if (calls === 1) throw new Error('provider timeout');
        return [
          { index: 3, voiceoverLine: 'stop trusting banks with idle cash', onScreenCaption: 'banks profit, you wait' },
          { index: 4, voiceoverLine: 'you lose buying power every month', onScreenCaption: 'buying power keeps shrinking' },
        ];
      },
    });
    assert.equal(calls, 2);
    assert.equal(out.floorMet, true);
    assert.ok(out.disclosures.some((d) => /retrying within the bounded attempts/.test(d)));

    let calls429 = 0;
    const out429 = await repairStanceFloor({
      config: verdictConfig,
      scenes: threeOfFive(),
      trySpendQuota: quotaOk,
      provider: async () => { calls429 += 1; throw new Error('429 RESOURCE_EXHAUSTED'); },
    });
    assert.equal(calls429, 1, 'quota error must not burn a second call');
    assert.equal(out429.skippedReason, 'provider_error');
    assert.equal(out429.floorMet, false);
  });

  it('primary/buffer priority: content before CTA, needed points first', async () => {
    const scenes = threeOfFive();
    scenes[4] = { voiceoverLine: 'follow for daily money tips', onScreenCaption: 'daily money tips' };
    let seen: { primary: number[]; buffer: number[]; order: number[] } | null = null;
    await repairStanceFloor({
      config: verdictConfig,
      scenes,
      trySpendQuota: quotaOk,
      maxAttempts: 1,
      provider: async (req) => {
        seen = {
          primary: req.primaryIndexes,
          buffer: req.bufferIndexes,
          order: req.pointsToRewrite.map((p) => p.index),
        };
        assert.match(req.prompt, /PRIMARY/);
        return [];
      },
    });
    // 2/5 verdicts, floor needs 4 -> 2 primary; CTA (5) is buffer last.
    assert.deepEqual(seen!.primary, [3, 4]);
    assert.deepEqual(seen!.buffer, [5]);
    assert.deepEqual(seen!.order, [3, 4, 5]);
  });

  it('comedy grammar reaches the repair prompt (not finance shapes)', async () => {
    const scenes = [
      { voiceoverLine: 'stop pretending group chats are normal', onScreenCaption: 'group chats are broken' },
      { voiceoverLine: 'your reply habit is lazy, not cute', onScreenCaption: 'lazy reply habit' },
      { voiceoverLine: 'funny things people do daily', onScreenCaption: 'funny daily things' },
      { voiceoverLine: 'relatable moments at home today', onScreenCaption: 'relatable home moments' },
      { voiceoverLine: 'follow, stop pretending it is normal', onScreenCaption: 'follow, stop pretending' },
    ];
    const out = await repairStanceFloor({
      config: verdictConfig,
      scenes,
      niche: 'comedy',
      trySpendQuota: quotaOk,
      maxAttempts: 1,
      provider: async (req) => {
        assert.equal(req.niche, 'comedy');
        assert.match(req.prompt, /Comedy stance grammar/);
        assert.match(req.prompt, /never a person or group/);
        assert.doesNotMatch(req.prompt, /Finance stance grammar/);
        return [
          { index: 3, voiceoverLine: 'stop calling that habit normal', onScreenCaption: 'that habit is broken' },
          { index: 4, voiceoverLine: 'your weekend plan is lazy theatre', onScreenCaption: 'lazy weekend theatre' },
        ];
      },
    });
    assert.equal(out.floorMet, true, out.disclosures.join('\n'));
  });

  it('allocation caps unchanged (evidence: two candidates per call, not more calls)', () => {
    assert.deepEqual(REPAIR_CAPS, { stance: 2, first_second: 1, originality: 1 });
    let left = 3;
    const allocator = createRepairAllocator({
      stanceGate: true,
      remainingInCap: () => left,
      spendGeneration: () => {
        if (left <= 0) return { allowed: false, disclosure: 'cap spent (fake)' };
        left -= 1;
        return { allowed: true, disclosure: `fake, ${left} left` };
      },
    });
    assert.equal(allocator.trySpend('originality').allowed, false);
    assert.equal(allocator.trySpend('stance').allowed, true);
    assert.equal(allocator.trySpend('stance').allowed, true);
    assert.equal(allocator.trySpend('stance').allowed, false, 'stance cap still 2');
  });

  it('rejection classification maps faults to fix categories', () => {
    assert.deepEqual(
      classifyStanceRejection(['invents figure "9000"', 'spoken line is 9 words, hard maximum is 6']),
      ['invented_number', 'word_budget']
    );
    assert.deepEqual(
      classifyStanceRejection(['spoken line still does not read as a verdict under the stance detector']),
      ['detector_miss']
    );
  });
});

describe('batch15b TTS beat direction', () => {
  it('comedy: punchline pause, deadpan drop, emphasis on the punchline', () => {
    const plan = buildVoiceDirection({
      lines: [
        'Everyone in my house pretends the group chat is normal',
        'We reply to every message within one minute',
        'But nobody has actually read a single message',
        'Follow if your family chat is also broken',
      ],
      niche: 'comedy',
      topic: 'family group chat comedy',
      beatDirection: true,
    });
    const punch = plan.lines.find((l) => l.beat?.kind === 'punchline');
    assert.ok(punch, plan.lines.map((l) => l.beat?.kind).join(','));
    assert.ok(punch!.pauseBeforeSec >= 0.5, `punchline pause ${punch!.pauseBeforeSec}`);
    assert.ok(punch!.emphasis.length >= 1);
    assert.match(plan.beatProfile ?? '', /comedy/);
    assert.match(plan.styleDirection, /Beat direction \(comedy punchline timing\)/);
    assert.ok(plan.lines[0].pauseAfterSec >= 0.4, 'hook pause');
    assert.doesNotMatch(plan.directedText, /\[|\d/);
  });

  it('tutorial: step pauses before step lines, slower step pace', () => {
    const plan = buildVoiceDirection({
      lines: [
        'Your spreadsheet workflow is broken and slow',
        'First, stop copying numbers by hand',
        'Next, let the formula do the boring work',
        'Finally, check the total before you share it',
        'Follow for calmer spreadsheet days',
      ],
      niche: 'education',
      topic: 'spreadsheet tutorial',
      beatDirection: true,
    });
    const steps = plan.lines.filter((l) => l.beat?.kind === 'step_pause');
    assert.ok(steps.length >= 2, plan.lines.map((l) => `${l.role}/${l.beat?.kind}`).join(','));
    assert.ok(steps.every((l) => l.pauseBeforeSec >= 0.45));
    assert.equal(resolveVoiceBeatNiche('cooking recipe'), 'food');
    assert.equal(resolveVoiceBeatNiche('travel itinerary'), 'travel');
  });

  it('rapid list: even cadence, verdict emphasis, hook beat breaks the tick', () => {
    const plan = buildVoiceDirection({
      lines: [
        'Stop calling idle cash safe',
        'Inflation eats your savings daily',
        'Banks profit while you wait quietly',
        'Your balance is a trap, not safety',
        'Follow or keep losing money',
      ],
      plan: { suggestedFormat: 'rapid_list', cadenceProfile: 'rapid' },
      niche: 'finance',
      topic: 'savings account finance',
      beatDirection: true,
      format: 'rapid_list',
    });
    assert.equal(plan.lines[0].beat?.kind, 'hook_pause');
    assert.ok(plan.lines[0].pauseAfterSec >= 0.3);
    const points = plan.lines.slice(1, 4);
    assert.ok(points.every((l) => ['verdict_emphasis', 'list_cadence', 'payoff'].includes(l.beat?.kind ?? '')));
    assert.ok(points.some((l) => l.emphasis.length >= 1), 'verdict emphasis present');
    const gaps = points.map((l) => l.pauseBeforeSec);
    assert.ok(Math.max(...gaps) - Math.min(...gaps) <= 0.2, `list gaps even: ${gaps}`);
  });

  it('beat direction is opt-in: default plan unchanged, no beat fields', () => {
    const plain = buildVoiceDirection({ lines: ['One line here today', 'Another line follows it'] });
    assert.equal(plain.beatProfile, undefined);
    assert.ok(plain.lines.every((l) => l.beat === undefined));
    const beaten = applyVoiceBeatDirection(plain, { niche: 'finance' });
    assert.ok(beaten.beatProfile);
    assert.ok(beaten.lines.every((l) => l.beat));
  });

  it('authenticity proxy: labelled not-a-judge, flat plan scores below beat plan', () => {
    const lines = [
      'Stop calling idle cash safe today',
      'Inflation eats your savings every single day',
      'Banks profit while you wait quietly',
      'Your balance is a trap, not safety',
      'Follow or keep losing money slowly',
    ];
    const beatPlan = buildVoiceDirection({
      lines, niche: 'finance', topic: 'savings finance', beatDirection: true,
    });
    const proxy = auditVoiceAuthenticityProxy(beatPlan);
    assert.match(proxy.label, /not a judge score/);
    assert.match(proxy.disclosure, /synthetic TTS/);
    assert.match(proxy.disclosure, /no cloning/);
    assert.match(proxy.disclosure, /not a claim that TTS sounds human/);
    assert.ok(proxy.paceRangeWpm >= 15, `pace range ${proxy.paceRangeWpm}`);
    assert.ok(proxy.emphasisCoverage >= 0.5);
    assert.ok(proxy.hookPauseSec >= 0.25);
    assert.ok(proxy.beatKinds.length >= 3);

    const flat = buildVoiceDirection({ lines: lines.map(() => 'Same calm line spoken evenly here') });
    const flatProxy = auditVoiceAuthenticityProxy(flat);
    assert.ok(flatProxy.score < proxy.score, `flat ${flatProxy.score} vs beat ${proxy.score}`);
    assert.ok(flatProxy.issues.length > 0);
  });

  it('provider renderings: no SSML, no markup tags, bounded settings', () => {
    const plan = buildVoiceDirection({
      lines: [
        'Stop calling idle cash safe',
        'Inflation eats your savings daily',
        'Follow or keep losing money',
      ],
      niche: 'finance',
      beatDirection: true,
    });
    const r = voiceProviderRenderings(plan);
    for (const provider of [r.gemini, r.elevenLabs, r.edgeTts]) {
      assert.equal(provider.ssml, false);
      assert.doesNotMatch(provider.text, /\[pause|\[pace|<speak|<break/);
      assert.doesNotMatch(provider.text, /\d/);
    }
    assert.match(r.gemini.note, /No SSML/);
    assert.ok(r.elevenLabs.voiceSettings.stability >= 0.35);
    assert.ok(r.elevenLabs.voiceSettings.stability <= 0.6);
    assert.ok(r.edgeTts.ratePercent >= -20 && r.edgeTts.ratePercent <= 25);
  });

  it('voiceChain edge args: rate only when directed, clamped', () => {
    assert.deepEqual(
      buildEdgeTtsArgs({ text: 'hello there', voice: 'en-IN-PrabhatNeural', mediaPath: '/tmp/v.mp3' }),
      ['--voice=en-IN-PrabhatNeural', '--text=hello there', '--write-media=/tmp/v.mp3']
    );
    const fast = buildEdgeTtsArgs({ text: 'hello', voice: 'en-IN-PrabhatNeural', mediaPath: '/tmp/v.mp3', ratePercent: 99 });
    assert.ok(fast.includes('--rate=+40%'));
    const slow = buildEdgeTtsArgs({ text: 'hello', voice: 'en-IN-PrabhatNeural', mediaPath: '/tmp/v.mp3', ratePercent: -12 });
    assert.ok(slow.includes('--rate=-12%'));
  });

  it('pipeline wiring: density block, niche repair, beats + proxy + renderings', () => {
    const pipeline = fs.readFileSync(path.join(process.cwd(), 'server/geminiPipeline.ts'), 'utf8');
    assert.match(pipeline, /stanceDensityPromptBlock\(\{/);
    assert.match(pipeline, /niche: resolveNicheId\(`\$\{workspace\.niche \?\? ''\} \$\{reelTopic\}`\)/);
    assert.match(pipeline, /beatDirection: true/);
    assert.match(pipeline, /auditVoiceAuthenticityProxy\(voiceDirection\)\.disclosure/);
    assert.match(pipeline, /elevenLabsVoiceSettings: voiceRenderings\.elevenLabs\.voiceSettings/);
    assert.match(pipeline, /edgeRatePercent: voiceRenderings\.edgeTts\.ratePercent/);
    // Floor/gate untouched by this lane.
    assert.match(pipeline, /Stance below floor end-to-end/);
  });
});
