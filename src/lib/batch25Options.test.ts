import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  auditExportHygiene, auditSeriesPromiseLedger, parseIsoStrict,
  trackLicenceExpiry, verifyCreatorTake,
} from './batch25Options';

// Batch 25 piece B — dry fixtures only; no network/quota/publish.

describe('parseIsoStrict', () => {
  it('accepts real dates, rejects rollovers and garbage', () => {
    assert.ok(parseIsoStrict('2026-12-14') !== null);
    assert.equal(parseIsoStrict('2026-02-31'), null);
    assert.equal(parseIsoStrict('not-a-date'), null);
    assert.equal(parseIsoStrict('14/12/2026'), null);
    assert.equal(parseIsoStrict(''), null);
    assert.ok(parseIsoStrict('2026-12-14T10:00:00Z') !== null);
  });
});

describe('series promise ledger', () => {
  const base = { publishedThroughEpisode: 3 };
  it('credits paid only with human evidence; flags missing figures', () => {
    const r = auditSeriesPromiseLedger({ ...base, promises: [
      { id: 'p1', madeInEpisode: 1, text: 'Next: the 40000 rupee mistake', dueEpisode: 2,
        paidInEpisode: 2, paidEvidence: 'Showed the 40000 rupee statement' },
      { id: 'p2', madeInEpisode: 2, text: 'The 12% result in episode 3', dueEpisode: 3,
        paidInEpisode: 3, paidEvidence: 'Showed the result chart' },
    ] });
    assert.equal(r.entries[0].status, 'paid');
    assert.deepEqual(r.entries[1].missingFigures, ['12%']);
    assert.equal(r.approvalReady, true);
  });
  it('overdue, unverified and invalid promises block', () => {
    const r = auditSeriesPromiseLedger({ ...base, promises: [
      { id: 'late', madeInEpisode: 1, text: 'Part 2 tomorrow', dueEpisode: 2 },
      { id: 'unv', madeInEpisode: 1, text: 'The proof', dueEpisode: 2, paidInEpisode: 2 },
      { id: 'bad', madeInEpisode: 3, text: 'Backwards', dueEpisode: 2 },
      { id: 'late', madeInEpisode: 1, text: 'Dupe id', dueEpisode: 4 },
      { id: 'open', madeInEpisode: 3, text: 'Finale reveal', dueEpisode: 5 },
    ] });
    assert.deepEqual(r.entries.map((e) => e.status),
      ['overdue', 'paid-unverified', 'invalid', 'invalid', 'open']);
    assert.equal(r.approvalReady, false);
  });
  it('paid-late and series-complete open promises are surfaced', () => {
    const r = auditSeriesPromiseLedger({ publishedThroughEpisode: 5, seriesComplete: true, promises: [
      { id: 'a', madeInEpisode: 1, text: 'Soon', dueEpisode: 2, paidInEpisode: 4, paidEvidence: 'did it' },
      { id: 'b', madeInEpisode: 4, text: 'Never paid', dueEpisode: 9 },
    ] });
    assert.equal(r.entries[0].status, 'paid-late');
    assert.equal(r.entries[1].status, 'overdue');
  });
  it('empty ledger never reads as proof', () => {
    assert.equal(auditSeriesPromiseLedger({ promises: [], publishedThroughEpisode: 0 }).approvalReady, false);
  });
});

describe('licence expiry tracker', () => {
  const bgm = { id: 'bgm1', title: 'Track', kind: 'bgm' as const,
    licenceStatus: 'cleared' as const, commercialAllowed: true };
  it('ok, expiring-soon and expired-before-publish', () => {
    const r = trackLicenceExpiry({ asOfISO: '2026-12-14', publishAtISO: '2026-12-20', assets: [
      { ...bgm, id: 'ok', expiresAtISO: '2027-12-31' },
      { ...bgm, id: 'soon', expiresAtISO: '2027-01-10' },
      { ...bgm, id: 'gone', expiresAtISO: '2026-12-18' },
    ] });
    const byId = Object.fromEntries(r.entries.map((e) => [e.id, e.status]));
    assert.deepEqual(byId, { ok: 'ok', soon: 'expiring-soon', gone: 'blocked' });
    assert.deepEqual(r.expiringSoonIds, ['soon']);
    assert.equal(r.approvalReady, false);
  });
  it('unparseable expiry blocks (24D recycle defect), unknown expiry is not perpetual', () => {
    const r = trackLicenceExpiry({ asOfISO: '2026-12-14', assets: [
      { ...bgm, id: 'garbage', expiresAtISO: 'not-a-date' },
      { ...bgm, id: 'rollover', expiresAtISO: '2027-02-31' },
      { ...bgm, id: 'unknown' },
      { ...bgm, id: 'perp', perpetualDeclared: true },
      { ...bgm, id: 'contra', perpetualDeclared: true, expiresAtISO: '2020-01-01' },
    ] });
    const byId = Object.fromEntries(r.entries.map((e) => [e.id, e.status]));
    assert.deepEqual(byId, { garbage: 'blocked', rollover: 'blocked',
      unknown: 'blocked', perp: 'ok', contra: 'blocked' });
  });
  it('invalid asOf / unrecorded commercial use block; sorting is by expiry', () => {
    const r = trackLicenceExpiry({ asOfISO: 'garbage', assets: [
      { ...bgm, id: 'x', expiresAtISO: '2027-01-01', commercialAllowed: undefined },
    ] });
    assert.equal(r.entries[0].status, 'blocked');
    const s = trackLicenceExpiry({ asOfISO: '2026-12-14', assets: [
      { ...bgm, id: 'later', expiresAtISO: '2028-01-01' },
      { ...bgm, id: 'earlier', expiresAtISO: '2027-06-01' },
    ] });
    assert.deepEqual(s.entries.map((e) => e.id), ['earlier', 'later']);
    assert.equal(s.approvalReady, true);
  });
});

describe('creator take verification', () => {
  const good = { takeId: 't1', kind: 'on_camera' as const,
    expectedLine: 'rent rose 4000 rupees this year',
    transcript: 'rent rose 4000 rupees this year honestly',
    durationSec: 6, neededSec: 5, widthPx: 1080, heightPx: 1920,
    hasAudio: true, audioPeakDbfs: -6, consentRecorded: true, privacyReviewed: true };
  it('passes a complete take', () => {
    const r = verifyCreatorTake(good);
    assert.equal(r.verdict, 'pass');
    assert.equal(r.readyForEdit, true);
  });
  it('missing consent and landscape/short/silent takes fail', () => {
    assert.equal(verifyCreatorTake({ ...good, consentRecorded: undefined }).verdict, 'fail');
    assert.equal(verifyCreatorTake({ ...good, widthPx: 1920, heightPx: 1080 }).verdict, 'fail');
    assert.equal(verifyCreatorTake({ ...good, durationSec: 2 }).verdict, 'fail');
    assert.equal(verifyCreatorTake({ ...good, hasAudio: false }).verdict, 'fail');
    assert.equal(verifyCreatorTake({ ...good, consentRecorded: false }).readyForEdit, false);
  });
  it('missing metadata is unmeasured, never a pass; NaN too', () => {
    const r = verifyCreatorTake({ takeId: 't2', kind: 'b_roll', consentRecorded: true });
    assert.equal(r.verdict, 'unmeasured');
    assert.equal(verifyCreatorTake({ ...good, durationSec: NaN }).verdict, 'unmeasured');
    assert.equal(verifyCreatorTake({ ...good, privacyReviewed: undefined }).verdict, 'unmeasured');
  });
  it('paraphrase warns, screen-proof needs no voice', () => {
    const r = verifyCreatorTake({ ...good, transcript: 'something else entirely spoken here' });
    assert.equal(r.verdict, 'warn');
    const sp = verifyCreatorTake({ takeId: 't3', kind: 'screen_proof',
      durationSec: 5, neededSec: 5, widthPx: 1080, heightPx: 1920,
      consentRecorded: true, privacyReviewed: true });
    assert.equal(sp.verdict, 'pass');
  });
});

describe('export filename / metadata hygiene', () => {
  it('clean file passes with a deterministic suggestion', () => {
    const r = auditExportHygiene({ files: [{ fileName: 'acme-rent-reel-1080x1920.mp4' }] });
    assert.equal(r.files[0].status, 'ok');
    assert.equal(r.approvalReady, true);
  });
  it('traversal, spoof chars, double extension, reserved and PII names block', () => {
    const r = auditExportHygiene({ files: [
      { fileName: '../secret.mp4' },
      { fileName: 'reel\u202egnp.mp4' },
      { fileName: 'reel.mp4.exe' },
      { fileName: 'CON.mp4' },
      { fileName: 'call-9876543210-reel.mp4' },
      { fileName: '[client]-reel.mp4' },
    ] });
    assert.ok(r.files.every((f) => f.status === 'blocked'));
    assert.equal(r.approvalReady, false);
  });
  it('metadata strip plan: sensitive keys warn, PII/paths/white-label marks block', () => {
    const r = auditExportHygiene({ whiteLabel: true, files: [
      { fileName: 'acme-reel.mp4', metadata: { GPSPosition: 'x', Encoder: 'Lavf' } },
      { fileName: 'acme-reel-2.mp4', metadata: { Comment: 'made in ProofCut at /home/naman/x' } },
      { fileName: 'proofcut-reel.mp4' },
    ] });
    assert.equal(r.files[0].status, 'warn');
    assert.deepEqual(r.files[0].metadataKeysToStrip.sort(), ['Encoder', 'GPSPosition']);
    assert.equal(r.files[1].status, 'blocked');
    assert.equal(r.files[2].status, 'blocked');
    assert.match(r.label, /Nothing is renamed or stripped/);
  });
  it('sanitised-name collisions are caught case-insensitively', () => {
    const r = auditExportHygiene({ files: [
      { fileName: 'My Reel!.mp4' }, { fileName: 'my reel.mp4' },
    ] });
    assert.equal(r.collisions.length, 1);
    assert.equal(r.approvalReady, false);
    assert.equal(r.files[0].suggestedFileName, 'my-reel.mp4');
  });
});
