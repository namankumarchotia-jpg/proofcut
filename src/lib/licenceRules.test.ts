import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  commercialAllowedForLicence,
  hasNoDerivativesTerm,
  hasNonCommercialTerm,
  isLicenceUnknown,
  licenceRestrictions,
  licenceUsableForMode,
  LICENCE_UNKNOWN,
} from './licenceRules';

describe('commercialAllowedForLicence', () => {
  it('accepts hyphenated CC-BY (the pre-PR #39 regex missed this)', () => {
    assert.equal(commercialAllowedForLicence('CC-BY 4.0'), true);
    assert.equal(commercialAllowedForLicence('CC-BY-SA 4.0'), true);
  });

  it('accepts spaced and compact CC BY spellings', () => {
    assert.equal(commercialAllowedForLicence('CC BY 4.0'), true);
    assert.equal(commercialAllowedForLicence('CCBY'), true);
    assert.equal(commercialAllowedForLicence('cc-by 3.0'), true);
  });

  it('accepts CC0, public domain, Pixabay and Pexels labels', () => {
    assert.equal(commercialAllowedForLicence('CC0 1.0 (Public Domain)'), true);
    assert.equal(commercialAllowedForLicence('Public Domain Mark 1.0'), true);
    assert.equal(commercialAllowedForLicence('Pixabay Content License'), true);
    assert.equal(commercialAllowedForLicence('Pexels License'), true);
  });

  it('rejects NC and ND terms in every spelling', () => {
    assert.equal(commercialAllowedForLicence('CC-BY-NC 4.0'), false);
    assert.equal(commercialAllowedForLicence('CC BY NC 4.0'), false);
    assert.equal(commercialAllowedForLicence('CC-BY-ND 4.0'), false);
    assert.equal(commercialAllowedForLicence('CC-BY-NC-SA 4.0'), false);
    assert.equal(commercialAllowedForLicence('CC-BY-NC-ND 4.0'), false);
    assert.equal(commercialAllowedForLicence('Non-Commercial use only'), false);
  });

  it('never treats unknown or empty as commercial-allowed', () => {
    assert.equal(commercialAllowedForLicence(LICENCE_UNKNOWN), false);
    assert.equal(commercialAllowedForLicence('unknown'), false);
    assert.equal(commercialAllowedForLicence(''), false);
    assert.equal(commercialAllowedForLicence(undefined), false);
    assert.equal(commercialAllowedForLicence(null), false);
  });

  it('rejects unrecognised labels rather than guessing', () => {
    assert.equal(commercialAllowedForLicence('All rights reserved'), false);
    assert.equal(commercialAllowedForLicence('Standard YouTube License'), false);
  });
});

describe('isLicenceUnknown', () => {
  it('recognises the unknown spellings', () => {
    assert.equal(isLicenceUnknown('licence unknown'), true);
    assert.equal(isLicenceUnknown(''), true);
    assert.equal(isLicenceUnknown(undefined), true);
    assert.equal(isLicenceUnknown('CC-BY 4.0'), false);
  });
});

describe('NC/ND spellings (sourcing-time filter)', () => {
  it('detects NC in hyphenated, spaced, underscore, compact and phrase forms', () => {
    for (const label of [
      'CC-BY-NC 4.0', 'CC BY NC 4.0', 'by-nc', 'by_nc_sa', 'CCBYNC', 'CC-BY-NC-SA 4.0',
      'CC-BY-NC-ND 4.0', 'Non-Commercial use only', 'noncommercial', 'non commercial',
      'https://creativecommons.org/licenses/by-nc/4.0/',
    ]) {
      assert.equal(hasNonCommercialTerm(label), true, label);
      assert.equal(commercialAllowedForLicence(label), false, label);
    }
  });

  it('detects ND in hyphenated, spaced, underscore, compact and phrase forms', () => {
    for (const label of [
      'CC-BY-ND 4.0', 'CC BY ND 4.0', 'by-nd', 'by_nd', 'CCBYND',
      'No-Derivatives', 'no derivatives', 'noderivatives',
      'https://creativecommons.org/licenses/by-nd/4.0/',
    ]) {
      assert.equal(hasNoDerivativesTerm(label), true, label);
      assert.equal(commercialAllowedForLicence(label), false, label);
    }
  });

  it('does not false-positive on commercial labels or lookalike words', () => {
    for (const label of [
      'CC-BY 4.0', 'CC-BY-SA 4.0', 'CC0 1.0', 'Pixabay Content License (Free Commercial Use)',
      'Pexels License (Free Commercial Use)', 'Public Domain Mark 1.0',
    ]) {
      assert.equal(hasNonCommercialTerm(label), false, label);
      assert.equal(hasNoDerivativesTerm(label), false, label);
      assert.equal(commercialAllowedForLicence(label), true, label);
    }
    assert.equal(hasNonCommercialTerm('Second edition, England'), false);
    assert.equal(hasNoDerivativesTerm('Standard license'), false);
  });

  it('licenceRestrictions reads NC+ND together', () => {
    const r = licenceRestrictions('CC-BY-NC-ND 4.0');
    assert.deepEqual(r, {
      unknown: false, nonCommercial: true, noDerivatives: true, commercialAllowed: false,
    });
    assert.equal(licenceRestrictions('licence unknown').unknown, true);
  });

  it('licenceUsableForMode: agency filters, personal keeps', () => {
    assert.equal(licenceUsableForMode('CC-BY-NC 4.0', 'agency'), false);
    assert.equal(licenceUsableForMode('CC-BY-ND 4.0', 'agency'), false);
    assert.equal(licenceUsableForMode('licence unknown', 'agency'), false);
    assert.equal(licenceUsableForMode('CC-BY 4.0', 'agency'), true);
    assert.equal(licenceUsableForMode('CC-BY-NC 4.0', 'personal'), true);
    assert.equal(licenceUsableForMode('CC-BY-ND 4.0', 'personal'), true);
    assert.equal(licenceUsableForMode('licence unknown', 'personal'), true);
  });
});
