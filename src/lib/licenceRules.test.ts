import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyLicenceNote,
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
      proseRestrictions: [], resaleRestricted: false, attributionRequired: false,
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

// Batch 27 regression: batch26 defect 2 — prose restrictions leaked
// past a permissive token (restrictive term must win at source).
import { licenceProseRestrictions } from './licenceRules';

describe('prose restrictions (restrictive wins)', () => {
  it('blocks every probed leak label', () => {
    for (const label of [
      'CC-BY 4.0, no commercial use',
      'CC-BY 4.0 - commercial use prohibited',
      'CC-BY 4.0, personal use only',
      'CC-BY 4.0 editorial use only',
      'Pixabay License - editorial use only',
      'CC BY 4.0, derivatives not allowed',
      'Public Domain, commercial use prohibited',
      'CC0 - do not use commercially',
      'CC-BY 4.0, not for commercial purposes',
      'Pexels License, for personal use only',
      'CC0, no modifications',
      'CC-BY 4.0, do not modify',
      'Pixabay License, cannot be used commercially',
    ]) {
      assert.equal(commercialAllowedForLicence(label), false, label);
      assert.equal(licenceUsableForMode(label, 'agency'), false, label);
      // Personal mode still keeps the candidate (attestation lane);
      // the licence is recorded honestly, not silently upgraded.
      assert.equal(licenceUsableForMode(label, 'personal'), true, label);
    }
  });

  it('reads prose bans through the NC/ND helpers callers already use', () => {
    assert.equal(hasNonCommercialTerm('CC-BY 4.0, no commercial use'), true);
    assert.equal(hasNonCommercialTerm('CC-BY 4.0 editorial use only'), true);
    assert.equal(hasNonCommercialTerm('CC-BY 4.0, personal use only'), true);
    assert.equal(hasNoDerivativesTerm('CC BY 4.0, derivatives not allowed'), true);
    assert.equal(hasNoDerivativesTerm('CC0, no modifications'), true);
  });

  it('does not false-positive on permissive or negated-condition labels', () => {
    for (const label of [
      'CC-BY 4.0',
      'Pixabay Content License (Free Commercial Use)',
      'CC-BY 4.0, commercial use allowed',
      'CC-BY 4.0, licensed for personal and commercial use',
      'CC-BY 4.0, no attribution required',
    ]) {
      assert.equal(commercialAllowedForLicence(label), true, label);
    }
    assert.deepEqual(licenceProseRestrictions('CC-BY 4.0, no attribution required'), []);
  });

  it('attribution and no-resale are recorded conditions, not commercial bans', () => {
    const credit = licenceRestrictions('CC-BY 4.0, attribution required');
    assert.equal(credit.commercialAllowed, true);
    assert.equal(credit.attributionRequired, true);
    assert.deepEqual(credit.proseRestrictions, ['attribution-required']);
    const resale = licenceRestrictions('Pixabay License - no resale');
    assert.equal(resale.commercialAllowed, true);
    assert.equal(resale.resaleRestricted, true);
    assert.deepEqual(resale.proseRestrictions, ['no-resale']);
  });

  it('licenceRestrictions exposes prose alongside NC/ND', () => {
    const r = licenceRestrictions('CC-BY 4.0, editorial use only');
    assert.equal(r.nonCommercial, true);
    assert.equal(r.commercialAllowed, false);
    assert.deepEqual(r.proseRestrictions, ['editorial-use-only']);
  });
});

describe('batch32 classifyLicenceNote (personalMode gate read)', () => {
  it('restrictive/missing notes are never clear', async () => {
    const { classifyLicenceNote } = await import('./licenceRules');
    for (const note of [
      undefined, '', 'CC BY-NC 4.0', 'CC BY-ND 4.0', 'editorial only',
      'all rights reserved', 'licence expired', 'licence revoked',
      'no licence', 'licence unknown', 'Pixabay License - editorial use only',
    ]) {
      const c = classifyLicenceNote(note);
      assert.ok(c.state === 'restrictive' || c.state === 'missing', `${note} -> ${c.state}`);
      assert.ok(c.reasons.length > 0);
    }
  });

  it('clear and condition notes read honestly', async () => {
    const { classifyLicenceNote } = await import('./licenceRules');
    assert.equal(classifyLicenceNote('CC0').state, 'clear');
    assert.equal(classifyLicenceNote('CC BY 4.0').state, 'condition');
    assert.equal(
      classifyLicenceNote(
        'Client-authorized clipping: authorization recorded by the agency; ' +
        'ProofCut did not independently verify the agreement.'
      ).state,
      'clear'
    );
    assert.equal(
      classifyLicenceNote(
        'User-supplied media. Rights were not verified by ProofCut.'
      ).state,
      'restrictive'
    );
    assert.equal(classifyLicenceNote('banana').state, 'unrecognised');
  });
});

describe('batch51 homoglyph/tag/extra-restriction laundering', () => {
  it('homoglyph-split restrictions read restrictive, never commercial', () => {
    for (const label of [
      'CC-BY 4.0, no commerci\u0430l use',
      'CC-BY 4.0, n\u043e commercial use',
      'CC-BY, non-profit use only',
      'CC-BY, educational use only',
      'CC-BY internal use only',
      'CC-BY, research purposes only',
      'CC-BY, only for academic use',
      'CC-BY, do not use in ads',
      'CC-BY, not for advertising',
      'CC-BY, not for marketing use',
    ]) {
      assert.equal(commercialAllowedForLicence(label), false, label);
      assert.equal(licenceUsableForMode(label, 'agency'), false, label);
      assert.equal(classifyLicenceNote(label).state, 'restrictive', label);
    }
    assert.deepEqual(
      licenceProseRestrictions('CC-BY, non-profit use only'),
      ['limited-audience-use-only']
    );
    assert.deepEqual(
      licenceProseRestrictions('CC-BY, do not use in ads'),
      ['no-ads-use']
    );
    assert.equal(hasNonCommercialTerm('CC-BY, educational use only'), true);
  });

  it('tag-char-hidden NC is corrupt/restrictive, not a condition', () => {
    const label = 'CC-BY\u{E006e}\u{E0063} 4.0';
    assert.equal(commercialAllowedForLicence(label), false);
    assert.equal(hasNonCommercialTerm(label), true);
    assert.equal(classifyLicenceNote('CC-BY\u{E006e}\u{E0063}').state, 'restrictive');
    assert.equal(commercialAllowedForLicence('CC-BY 4.0\uFE0F'), false);
  });

  it('audience mentions without restriction scope stay clean', () => {
    for (const label of [
      'CC-BY 4.0',
      'CC-BY, non-profit organisation',
      'CC-BY, only for educational and commercial use',
      'Pixabay Content License (Free Commercial Use)',
    ]) {
      assert.equal(commercialAllowedForLicence(label), true, label);
    }
  });
});
