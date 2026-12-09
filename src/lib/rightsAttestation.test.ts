import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { validateRightsAttestation, commercialAllowedForLicence } from './rightsAttestation';

describe('rights attestation gate', () => {
  test('denies missing/invalid attestation (credit is not permission)', () => {
    assert.equal(validateRightsAttestation(undefined).ok, false);
    assert.equal(validateRightsAttestation({ basis: 'own' }).ok, false);
    assert.equal(validateRightsAttestation({ basis: 'whatever', attestedBy: 'Shiv' }).ok, false);
  });
  test('allows own and client-authorized with authorization id', () => {
    assert.equal(validateRightsAttestation({ basis: 'own', attestedBy: 'Shiv' }).ok, true);
    assert.equal(validateRightsAttestation({ basis: 'client_authorized', attestedBy: 'Shiv' }).ok, false);
    assert.equal(
      validateRightsAttestation({ basis: 'client_authorized', attestedBy: 'Shiv', authorizationId: 'auth-1' }).ok,
      true
    );
  });
  test('creative commons needs commercial licence evidence', () => {
    assert.equal(validateRightsAttestation({ basis: 'creative_commons', attestedBy: 'Shiv', licenceEvidence: 'CC BY-NC 4.0' }).ok, false);
    assert.equal(validateRightsAttestation({ basis: 'creative_commons', attestedBy: 'Shiv', licenceEvidence: 'CC BY 4.0 source page' }).ok, true);
  });
  test('attested excerpt needs a stated basis', () => {
    assert.equal(validateRightsAttestation({ basis: 'attested_excerpt', attestedBy: 'Shiv', excerptBasis: 'short' }).ok, false);
    assert.equal(
      validateRightsAttestation({ basis: 'attested_excerpt', attestedBy: 'Shiv', excerptBasis: 'client supplied excerpt for review' }).ok,
      true
    );
  });
  test('commercialAllowed only for plain CC0/CC-BY and named stock licences', () => {
    assert.equal(commercialAllowedForLicence('CC0 1.0'), true);
    assert.equal(commercialAllowedForLicence('CC BY 4.0'), true);
    assert.equal(commercialAllowedForLicence('CC BY-NC 4.0'), false);
    assert.equal(commercialAllowedForLicence('licence unknown'), false);
    assert.equal(commercialAllowedForLicence('Pixabay Content License (Free Commercial Use)'), true);
    assert.equal(commercialAllowedForLicence(''), false);
  });
});
