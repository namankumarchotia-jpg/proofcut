import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  assessElicitationV2,
  buildElicitationV2Scaffold,
  isExampleCopy,
  planSeriesPlaylistChain,
  planWhiteLabelExport,
  type ClientBrandAsset,
} from './batch24bOptions';
import type { LicenceLedgerEntry } from './timelineExport';

// Batch 24B — dry fixtures only; no network/quota/publish.

describe('series playlist chaining', () => {
  it('end-card + pinned comment name the buyer-supplied next payoff; manifest in order', () => {
    const plan = planSeriesPlaylistChain({
      seriesTitle: 'Rent diaries',
      seriesComplete: true,
      episodes: [
        { episodeNumber: 2, payoffText: 'the deposit fight I actually won' },
        { episodeNumber: 1, payoffText: 'why my rent jumped' },
        { episodeNumber: 3, payoffText: 'the clause that saved me' },
      ],
    });
    assert.equal(plan.autoPublishEnabled, false);
    assert.equal(plan.approvalReady, true);
    assert.deepEqual(plan.manifest.map((m) => m.episodeNumber), [1, 2, 3]);
    assert.deepEqual(plan.manifest.map((m) => m.playlistPosition), [1, 2, 3]);
    assert.match(plan.manifest[0].endCardText, /episode 2: the deposit fight I actually won/);
    assert.match(plan.manifest[0].pinnedCommentText, /Episode 2 is next: the deposit fight/);
    assert.match(plan.manifest[1].endCardText, /episode 3: the clause that saved me/);
    assert.equal(plan.manifest[2].isFinal, true);
    assert.match(plan.manifest[2].endCardText, /final episode/);
    assert.ok(plan.manualSteps.some((s) => /manually/.test(s)));
  });

  it('missing next payoff = disclosed placeholder, blocked from approval, never invented', () => {
    const plan = planSeriesPlaylistChain({
      episodes: [{ episodeNumber: 1, payoffText: 'the setup' }],
    });
    assert.equal(plan.approvalReady, false);
    assert.equal(plan.manifest[0].placeholder, true);
    assert.equal(plan.manifest[0].blockedFromApproval, true);
    assert.equal(plan.manifest[0].nextPayoffUsed, null);
    assert.match(plan.manifest[0].endCardText, /\[MISSING: add episode 2 payoff/);
    assert.match(plan.blockedReasons.join(' '), /never invents the next payoff/);
  });

  it('placeholder payoff text is not treated as supplied', () => {
    const plan = planSeriesPlaylistChain({
      episodes: [
        { episodeNumber: 1, nextPayoffText: '[your payoff here]' },
        { episodeNumber: 2, isFinal: true },
      ],
    });
    assert.equal(plan.manifest[0].placeholder, true);
    assert.equal(plan.approvalReady, false);
  });

  it('nextPayoffText works when next episode is not listed yet; gaps/duplicates block', () => {
    const ok = planSeriesPlaylistChain({
      episodes: [{ episodeNumber: 4, nextPayoffText: 'the audit result' }],
    });
    assert.equal(ok.approvalReady, true);
    assert.match(ok.manifest[0].endCardText, /episode 5: the audit result/);

    const gapped = planSeriesPlaylistChain({
      episodes: [
        { episodeNumber: 1, nextPayoffText: 'x payoff' },
        { episodeNumber: 3, isFinal: true },
      ],
    });
    assert.equal(gapped.approvalReady, false);
    assert.match(gapped.blockedReasons.join(' '), /gap between 1 and 3/);

    const dup = planSeriesPlaylistChain({
      episodes: [
        { episodeNumber: 1, nextPayoffText: 'x payoff' },
        { episodeNumber: 1, isFinal: true },
      ],
    });
    assert.equal(dup.approvalReady, false);
    assert.match(dup.blockedReasons.join(' '), /appears twice/);
  });
});

describe('agency white-label export plan', () => {
  const ledger: LicenceLedgerEntry[] = [
    {
      sceneIndex: 0, kind: 'video', assetId: 'clip-1', title: 'Client talk',
      source: 'client file', licence: 'client-authorized', commercialAllowed: true,
      rung: null, isPlaceholder: false,
    },
    {
      sceneIndex: 1, kind: 'music', assetId: 'track-1', title: 'Bed',
      source: 'stock', licence: 'royalty-free', commercialAllowed: true,
      rung: 'stock', isPlaceholder: false,
    },
  ];
  const logo: ClientBrandAsset = {
    assetId: 'logo-1',
    fileName: 'acme-logo.png',
    source: 'client_supplied',
    permission: { granted: true, recordedBy: 'agency ops', recordedAt: '2026-12-14' },
  };

  it('client-supplied logo + recorded permission: per-client filename, no ProofCut marks', () => {
    const plan = planWhiteLabelExport({
      clientName: 'Acme Fitness!',
      reelSlug: 'Launch Reel',
      logoAsset: logo,
      endCardText: 'Acme Fitness — start today',
      licenceLedger: ledger,
    });
    assert.equal(plan.autoPublishEnabled, false);
    assert.equal(plan.approvalReady, true);
    assert.equal(plan.exportReady, false); // not human-approved yet
    assert.equal(plan.filename, 'acme-fitness-launch-reel-1080x1920.mp4');
    assert.equal(plan.licenceLedgerFilename, 'acme-fitness-launch-reel-licence-ledger.json');
    assert.deepEqual(plan.proofCutMarks, []);
    assert.ok(!/proofcut/i.test(plan.filename));
    const approved = planWhiteLabelExport({
      clientName: 'Acme Fitness', reelSlug: 'launch', logoAsset: logo,
      licenceLedger: ledger, approved: true,
    });
    assert.equal(approved.exportReady, true);
  });

  it('licence ledger passes through unchanged (same reference, deep-equal)', () => {
    const plan = planWhiteLabelExport({
      clientName: 'Acme', reelSlug: 'r1', logoAsset: logo, licenceLedger: ledger,
    });
    assert.strictEqual(plan.licenceLedger, ledger);
    assert.deepEqual(plan.licenceLedger, ledger);
  });

  it('missing logo, non-client asset, or unrecorded/expired permission blocks', () => {
    const base = { clientName: 'Acme', reelSlug: 'r1', licenceLedger: ledger };
    assert.equal(planWhiteLabelExport(base).approvalReady, false);
    assert.match(planWhiteLabelExport(base).blockedReasons.join(' '), /no client brand asset/);

    const stock = planWhiteLabelExport({
      ...base, logoAsset: { ...logo, source: 'stock' },
    });
    assert.equal(stock.approvalReady, false);
    assert.match(stock.blockedReasons.join(' '), /not client-supplied/);

    const noPerm = planWhiteLabelExport({
      ...base, logoAsset: { ...logo, permission: null },
    });
    assert.match(noPerm.blockedReasons.join(' '), /no recorded permission/);

    const expired = planWhiteLabelExport({
      ...base,
      logoAsset: {
        ...logo,
        permission: { granted: true, recordedBy: 'ops', recordedAt: '2025-01-01', expiresAt: '2025-12-31' },
      },
      now: new Date('2026-12-14T00:00:00Z'),
    });
    assert.match(expired.blockedReasons.join(' '), /expired on 2025-12-31/);
  });

  it('ProofCut mark in branding, empty ledger, unknown/non-commercial licence all block', () => {
    const marked = planWhiteLabelExport({
      clientName: 'Acme', reelSlug: 'r1', logoAsset: logo,
      endCardText: 'Made with ProofCut', licenceLedger: ledger,
    });
    assert.equal(marked.approvalReady, false);
    assert.match(marked.blockedReasons.join(' '), /no ProofCut marks/);

    const empty = planWhiteLabelExport({
      clientName: 'Acme', reelSlug: 'r1', logoAsset: logo, licenceLedger: [],
    });
    assert.match(empty.blockedReasons.join(' '), /Licence ledger is empty/);

    const unknown = planWhiteLabelExport({
      clientName: 'Acme', reelSlug: 'r1', logoAsset: logo,
      licenceLedger: [{ ...ledger[0], licence: 'youtube:unknown', isPlaceholder: true }],
    });
    assert.match(unknown.blockedReasons.join(' '), /not cleared/);

    const nonCommercial = planWhiteLabelExport({
      clientName: 'Acme', reelSlug: 'r1', logoAsset: logo,
      licenceLedger: [{ ...ledger[0], commercialAllowed: false }],
    });
    assert.match(nonCommercial.blockedReasons.join(' '), /does not allow commercial use/);
  });
});

describe('elicitation v2 scaffolding + completeness + guard', () => {
  it('examples are labelled, never inserted, and exist per niche field', () => {
    for (const niche of ['finance', 'fitness', 'food', 'tech', 'education', 'comedy', 'business', 'travel']) {
      const scaffold = buildElicitationV2Scaffold({ niche });
      assert.equal(scaffold.niche, niche);
      assert.ok(scaffold.fields.length >= 2);
      for (const f of scaffold.fields) {
        assert.match(f.example.label, /EXAMPLE ONLY/);
        assert.equal(f.example.insertIntoDetail, false);
        assert.ok(f.example.text.length > 0);
      }
      assert.match(scaffold.instruction, /your real number or none/);
    }
  });

  it('example figure copied verbatim is flagged, withheld, earns no completeness', () => {
    const scaffold = buildElicitationV2Scaffold({ niche: 'finance' });
    const figureField = scaffold.fields.find((f) => f.key === 'figure')!;
    assert.ok(figureField.example.figures.length > 0);
    const copied = `I kept ${figureField.example.figures[0]} rupees aside`;
    assert.equal(isExampleCopy(copied, figureField.example), true);

    const r = assessElicitationV2({
      niche: 'finance',
      answers: { figure: copied, named_cost_or_object: 'kept in my current account and earned interest' },
    });
    const fig = r.components.find((c) => c.key === 'figure')!;
    assert.equal(fig.status, 'example_copy');
    assert.equal(fig.earned, 0);
    assert.ok(!('figure' in r.sendableAnswers));
    assert.deepEqual(r.withheldFields, ['figure']);
    assert.match(r.validationErrors.join(' '), /Your real number or none/);
    assert.equal(r.completenessPercent, 50);
  });

  it('example phrase copied verbatim (no figure) is also flagged', () => {
    const r = assessElicitationV2({
      niche: 'food',
      answers: { named_dish: 'ragi dosa batter', time_cost_or_texture_outcome: 'sat overnight and stayed crisp' },
    });
    assert.equal(r.components.find((c) => c.key === 'named_dish')?.status, 'example_copy');
    assert.ok(!('named_dish' in r.sendableAnswers));
  });

  it('own-words answers complete the meter; weights disclosed and sum to 1', () => {
    const r = assessElicitationV2({
      niche: 'fitness',
      answers: { measurable_before_after: 'from 6 pull-ups to 14 pull-ups', timeframe: 'in 8 weeks' },
    });
    assert.equal(r.completenessPercent, 100);
    const totalWeight = r.components.reduce((s, c) => s + c.weight, 0);
    assert.ok(Math.abs(totalWeight - 1) < 0.01);
    assert.match(r.completenessFormula, /80%/);
    assert.match(r.completenessFormula, /not a quality or truth score/);
    assert.equal(r.sendableAnswers.measurable_before_after, 'from 6 pull-ups to 14 pull-ups');
  });

  it('empty/placeholder answers earn nothing; optional empty is not penalised as missing', () => {
    const r = assessElicitationV2({
      niche: 'fitness',
      answers: { measurable_before_after: '[before] to [after]' },
    });
    assert.equal(r.completenessPercent, 0);
    assert.equal(r.components.find((c) => c.key === 'measurable_before_after')?.status, 'placeholder');
    assert.equal(r.components.find((c) => c.key === 'timeframe')?.status, 'optional_empty');
    assert.deepEqual(r.sendableAnswers, {});

    const partial = assessElicitationV2({
      niche: 'fitness',
      answers: { measurable_before_after: 'from 6 pull-ups to 14 pull-ups' },
    });
    assert.equal(partial.completenessPercent, 80); // required done, optional blank
  });
});

describe('batch26 defect regressions (24B)', () => {
  it('#8 mid-series isFinal blocks and emits no final-episode end-card', () => {
    const plan = planSeriesPlaylistChain({
      episodes: [
        { episodeNumber: 1, isFinal: true },
        { episodeNumber: 2, payoffText: 'the result' },
      ],
    });
    assert.equal(plan.approvalReady, false);
    assert.equal(plan.manifest[0].blockedFromApproval, true);
    assert.equal(plan.manifest[0].isFinal, false);
    assert.doesNotMatch(plan.manifest[0].endCardText, /final episode/);
    assert.match(plan.manifest[0].endCardText, /episode 2: the result/);
    assert.ok(plan.blockedReasons.some((r) => /marked final but episode 2 exists/.test(r)));
  });
  it('#3 garbage/future recordedAt and rollover expiresAt block white-label', () => {
    const ledger: LicenceLedgerEntry[] = [
      { assetId: 'a', title: 't', licence: 'cc-by', commercialAllowed: true } as LicenceLedgerEntry,
    ];
    const mk = (recordedAt: string, expiresAt?: string) => planWhiteLabelExport({
      clientName: 'Acme', reelSlug: 'r', approved: true, now: new Date('2026-12-14T00:00:00Z'),
      logoAsset: {
        assetId: 'l', fileName: 'l.png', source: 'client_supplied',
        permission: { granted: true, recordedBy: 'ops', recordedAt, expiresAt },
      },
      licenceLedger: ledger,
    });
    assert.equal(mk('garbage-date', '2027-01-01').approvalReady, false);
    assert.equal(mk('2027-06-01', '2027-12-01').approvalReady, false);
    assert.match(mk('2027-06-01').blockedReasons.join(' '), /in the future/);
    assert.equal(mk('2026-01-01', '2027-02-31').approvalReady, false);
    assert.equal(mk('2026-01-01', '2027-02-28').approvalReady, true);
  });
});
