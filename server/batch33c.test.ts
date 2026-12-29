import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { resolveUploadLicenceAck, uploadLicenceAckPlan } from '../src/lib/uploadLicenceAck';
import { LICENCE_ACK_PHRASE } from '../src/lib/reviewFixRound2';
import { seamPlan, seamPlanDisclosures, type SeamScene } from '../src/lib/seamLint';
import { _resetMemeCardCacheForTests, sourceMemeCardsForPoints } from './memeCard';
import type { FfprobeRunner } from './ffprobeVerify';
import type { CreatorWorkspace } from '../src/types/studio';
import type { RapidListPoint } from '../src/lib/rapidListFormat';

// Batch 33C: (1) licence-ack prompt path for restrictive upload
// notes, (2) seamPlan production caller disclosure, (3) memeCard
// mode through the stockMedia download/probe gate. Zero quota:
// catalogue/download fetch and ffprobe runner are injected.

describe('batch33c upload licence-ack plan', () => {
  const restrictive = [
    'CC BY-NC 4.0 — non-commercial use only.',
    'Editorial use only; all rights reserved.',
    'Licence expired last year.',
    'Some prose with no recognisable licence signal at all.',
    '',
  ];
  it('agency: restrictive/missing/unrecognised notes prompt and block until exact typed ack', () => {
    for (const note of restrictive) {
      const plan = uploadLicenceAckPlan('agency', note);
      assert.equal(plan.needsAckPrompt, true, note);
      assert.equal(plan.blockedUntilAck, true, note);
      assert.equal(plan.gateWithoutAck.ok, false, note);
      assert.match(plan.disclosure, /Rights are NOT cleared/);
      assert.match(plan.promptText ?? '', new RegExp(LICENCE_ACK_PHRASE));
      // Cancel / wrong text: do not proceed, no ack claimed.
      for (const typed of [null, '', 'yes', 'i accept the licence risk']) {
        const r = resolveUploadLicenceAck(plan, typed);
        assert.equal(r.proceed, false, `${note} / ${typed}`);
        assert.equal(r.attestationRecorded, false);
        assert.equal(r.licenceAck, undefined);
      }
      const ok = resolveUploadLicenceAck(plan, `  ${LICENCE_ACK_PHRASE}  `);
      assert.equal(ok.proceed, true, note);
      assert.equal(ok.licenceAck, LICENCE_ACK_PHRASE);
      assert.equal(ok.attestationRecorded, true);
      assert.match(ok.message, /Rights are not cleared/);
    }
  });

  it('personal: warns, attestation recorded only when typed, cancel still proceeds warn-only', () => {
    const plan = uploadLicenceAckPlan('personal', 'CC BY-NC 4.0 — non-commercial use only.');
    assert.equal(plan.needsAckPrompt, true);
    assert.equal(plan.blockedUntilAck, false);
    assert.equal(plan.warnOnly, true);
    assert.equal(plan.gateWithoutAck.ok, true);
    assert.match(plan.disclosure, /Personal mode — rights not verified/);
    assert.match(plan.disclosure, /Rights are NOT cleared/);
    const cancelled = resolveUploadLicenceAck(plan, null);
    assert.equal(cancelled.proceed, true);
    assert.equal(cancelled.attestationRecorded, false);
    assert.match(cancelled.message, /No attestation was typed/);
    const acked = resolveUploadLicenceAck(plan, LICENCE_ACK_PHRASE);
    assert.equal(acked.proceed, true);
    assert.equal(acked.attestationRecorded, true);
  });

  it('clear/condition notes never prompt; condition still disclosed', () => {
    const clear = uploadLicenceAckPlan('agency', 'CC0 public domain.');
    assert.equal(clear.needsAckPrompt, false);
    assert.equal(clear.promptText, null);
    assert.equal(resolveUploadLicenceAck(clear, null).proceed, true);
    const cond = uploadLicenceAckPlan('agency', 'CC BY 4.0, attribution required.');
    assert.equal(cond.needsAckPrompt, false);
    assert.match(cond.disclosure, /attribution\/credit must ship/);
  });

  it('production wiring pins: view prompts from plan, server records ack+warnings', () => {
    const view = fs.readFileSync(
      new URL('../src/components/UploadToReelView.tsx', import.meta.url), 'utf8');
    assert.match(view, /uploadLicenceAckPlan\(mode, selected\.licenceNote\)/);
    assert.match(view, /resolveUploadLicenceAck\(plan, typed\)/);
    assert.doesNotMatch(view, /not verified\|unknown\/i\.test\(selected\.licenceNote\)/);
    const server = fs.readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
    assert.match(server, /Rights are not cleared by this acknowledgement/);
    assert.match(server, /licenceWarnings, attestationRecorded/);
    assert.match(server, /mode: serverMode\(req, ws\.id\),/);
  });
});

describe('batch33c seamPlan production disclosure', () => {
  const head = (over: Partial<SeamScene> = {}): SeamScene => ({
    durationSec: 3, visualSourceType: 'talking_head',
    voiceoverLine: 'a spoken line', ...over,
  });
  it('unknown type is needs_review, disclosed advisory/not rendered, never hard-cut pass', () => {
    const plans = seamPlan([head({ visualSourceType: 'mystery_rig' }), head()]);
    assert.equal(plans[0].type, 'needs_review');
    const lines = seamPlanDisclosures(plans).join(' ');
    assert.match(lines, /needs_review/);
    assert.match(lines, /advisory, not rendered/);
    assert.match(lines, /does not apply this automatically/);
    assert.match(lines, /0 hard_cut_ok, 1 needing/);
  });
  it('talking-head jump plans jl overlap; summary counts hard cuts', () => {
    const plans = seamPlan([head(), head(), head({ visualSourceType: 'stock' })]);
    assert.equal(plans[0].type, 'jl_overlap_broll');
    assert.ok(plans[0].audioOverlapSec > 0);
    const lines = seamPlanDisclosures(plans).join(' ');
    assert.match(lines, /jl_overlap_broll with recommended audio overlap/);
    assert.match(lines, /1 hard_cut_ok, 1 needing/);
    assert.match(seamPlanDisclosures([])[0], /seams unmeasured/); // batch45: empty discloses unmeasured, never clean
  });
  it('pipeline actually calls seamPlan on normalized scenes', () => {
    const pipe = fs.readFileSync(new URL('./geminiPipeline.ts', import.meta.url), 'utf8');
    assert.match(pipe, /const seamPlans = seamPlan\(normalizedScenes\);/);
    assert.match(pipe, /seamPlanDisclosures\(seamPlans\)/);
    assert.match(pipe, /mode: params\.mode \?\? 'agency'/);
  });
});

describe('batch33c memeCard mode through download/probe gate', () => {
  const enoentRunner: FfprobeRunner = async () => {
    const e = new Error('spawn ffprobe ENOENT') as Error & { code: string };
    e.code = 'ENOENT'; throw e;
  };
  const blockedRunner: FfprobeRunner = async () => ({ stdout: '', exitCode: 1, stderr: 'Invalid data' });

  async function runMeme(mode: 'agency' | 'personal', probeRunner: FfprobeRunner) {
    _resetMemeCardCacheForTests();
    process.env.PROOFCUT_MEME_CACHE_FILE = `/tmp/imgflip-33c-${Date.now()}-${mode}.json`;
    const catalogue = ['Waiting Skeleton', 'Disaster Girl', 'Two Buttons'].map((name, i) => ({
      id: String(3000 + i), name, url: `https://i.imgflip.com/${3000 + i}.jpg`,
      width: 600, height: 600,
    }));
    const catalogueFetch = (async () => ({
      ok: true, json: async () => ({ success: true, data: { memes: catalogue } }),
    })) as unknown as typeof fetch;
    const body = Buffer.alloc(2048, 3);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(body, 0);
    // Batch 89: structural decode check requires PNG IEND tail.
    Buffer.from([0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]).copy(body, body.length - 12);
    const downloadFetch = (async () => new Response(body, {
      status: 200, headers: { 'content-type': 'image/png' },
    })) as unknown as typeof fetch;
    const wsId = `test-ws-33c-meme-${mode}-${Date.now()}`;
    const workspace = { id: wsId, materials: [] } as unknown as CreatorWorkspace;
    const points: RapidListPoint[] = [
      { index: 1, kind: 'point', label: 'You wait too long to invest', spokenLine: 'Waiting too long costs years', visualQuery: 'face camera' },
    ];
    try {
      const out = await sourceMemeCardsForPoints({
        workspace, points, fetchImpl: catalogueFetch,
        downloadFetchImpl: downloadFetch, budgetMs: 10_000, mode, probeRunner,
      });
      return { out, workspace, points };
    } finally {
      _resetMemeCardCacheForTests();
      delete process.env.PROOFCUT_MEME_CACHE_FILE;
      fs.rmSync(path.resolve(process.cwd(), 'data', 'creators', wsId), { recursive: true, force: true });
    }
  }

  it('agency: unmeasured probe blocks the card, nothing recorded', async () => {
    const { out, workspace, points } = await runMeme('agency', enoentRunner);
    assert.equal(out.sourcedCount, 0);
    assert.equal(workspace.materials.length, 0);
    assert.equal(points[0].cardAssetId, undefined);
    assert.match(out.notes.join(' '), /ffprobe gate|unmeasured/i);
  });

  it('personal: unmeasured probe warns disclosed, card kept licence-unknown', async () => {
    const { out, workspace, points } = await runMeme('personal', enoentRunner);
    assert.equal(out.sourcedCount, 1);
    assert.match(out.notes.join(' '), /NOT probe-verified/);
    assert.match(out.notes.join(' '), /agency would block/);
    assert.equal(points[0].cardLicence, 'licence unknown');
    assert.equal(workspace.materials[0].licence, 'licence unknown');
    assert.equal(workspace.materials[0].commercialAllowed, false);
    assert.equal(workspace.materials[0].origin, 'third_party_reference');
  });

  it('personal: blocked/corrupt probe still refuses (warn is unmeasured-only)', async () => {
    const { out, workspace } = await runMeme('personal', blockedRunner);
    assert.equal(out.sourcedCount, 0);
    assert.equal(workspace.materials.length, 0);
    assert.match(out.notes.join(' '), /ffprobe gate/i);
  });
});
