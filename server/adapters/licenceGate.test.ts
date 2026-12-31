import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  LICENCE_REGISTER_COLUMNS,
  checkAssetsAgainstRegister,
  parseLicenceRegister,
  runLicenceGate,
} from './licenceGate';

// Fixture in the exact licence-register.csv format, incl. its EXAMPLE row.
const REGISTER = [
  LICENCE_REGISTER_COLUMNS.join(','),
  '2026-12-31,EXAMPLE,music,Example track,Meta Sound Collection,,Meta Sound Collection terms,,yes,yes,unknown,no,Instagram reel,Delete this example row after first real entry.',
  '2026-12-31,ProofCut,music,Calm Piano Loop,Pixabay,https://pixabay.example/calm-piano,Pixabay Content Licence,https://pixabay.example/licence-proof,yes,yes,no,no,Instagram reel,',
  '2026-12-31,ProofCut,clip,City Timelapse,Pexels,https://pexels.example/city,Pexels Licence,,yes,yes,no,no,YouTube Short,proof link still to add',
].join('\n');

const ENABLED = { PROOFCUT_ADAPTER_LICENCE_GATE: '1' };

describe('licenceGate parsing', () => {
  it('parses the register format and flags a broken header', () => {
    const parsed = parseLicenceRegister(REGISTER);
    assert.deepEqual(parsed.errors, []);
    assert.equal(parsed.rows.length, 3);
    assert.equal(parsed.rows[1].asset_name, 'Calm Piano Loop');
    assert.equal(parsed.rows[1].licence_proof_url, 'https://pixabay.example/licence-proof');

    const broken = parseLicenceRegister('date,asset_name\n2026-12-31,X');
    assert.equal(broken.rows.length, 0);
    assert.ok(broken.errors.some((error) => error.includes('licence_proof_url')));
    assert.deepEqual(parseLicenceRegister('').errors, ['licence register is empty']);
  });
});

describe('licenceGate checks', () => {
  it('allows an asset with a row and proof; human approval still required', () => {
    const { rows } = parseLicenceRegister(REGISTER);
    const gate = checkAssetsAgainstRegister(
      [{ assetName: 'calm piano loop', sourceUrl: 'https://pixabay.example/calm-piano/' }],
      rows,
    );
    assert.equal(gate.decision, 'allow');
    assert.equal(gate.results[0].status, 'ok');
    assert.match(gate.detail, /Human approval still required/);
  });

  it('blocks missing row, missing proof, and source mismatch by name', () => {
    const { rows } = parseLicenceRegister(REGISTER);
    const gate = checkAssetsAgainstRegister(
      [
        { assetName: 'Mystery Meme', sourceUrl: 'https://imgflip.example/meme' },
        { assetName: 'City Timelapse' },
        { assetName: 'Calm Piano Loop', sourceUrl: 'https://other.example/different' },
      ],
      rows,
    );
    assert.equal(gate.decision, 'block');
    assert.deepEqual(gate.results.map((result) => result.status), [
      'missing-row',
      'missing-proof',
      'source-url-mismatch',
    ]);
    assert.match(gate.detail, /do not publish/);
  });

  it('EXAMPLE rows never clear a real asset; warn mode warns instead of blocking', () => {
    const { rows } = parseLicenceRegister(REGISTER);
    const blocked = checkAssetsAgainstRegister([{ assetName: 'Example track' }], rows);
    assert.equal(blocked.decision, 'block');
    assert.equal(blocked.results[0].status, 'missing-row');
    const warned = checkAssetsAgainstRegister([{ assetName: 'Example track' }], rows, 'warn');
    assert.equal(warned.decision, 'warn');
  });

  it('runLicenceGate is flag-gated and blocks on an unreadable register', () => {
    const off = runLicenceGate([{ assetName: 'Calm Piano Loop' }], REGISTER, { env: {} });
    assert.equal(off.decision, 'disabled');
    assert.deepEqual(off.results, []);

    const on = runLicenceGate([{ assetName: 'Calm Piano Loop' }], REGISTER, { env: ENABLED });
    assert.equal(on.decision, 'allow');

    const unreadable = runLicenceGate([{ assetName: 'X' }], 'not,a,register', { env: ENABLED });
    assert.equal(unreadable.decision, 'block');
    assert.match(unreadable.detail, /nothing is cleared/);
  });
});
