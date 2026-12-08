import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  CREDIT_ATTRIBUTION_NOTE,
  appendCreditToDescription,
  buildCreditLine,
} from './credits';

describe('creator/organisation credits', () => {
  it('builds small-font overlay text and description with source link', () => {
    const credit = buildCreditLine({
      creditName: 'Test Creator',
      sourceUrl: 'https://www.youtube.com/watch?v=abc12345678',
      context: 'agency client clip',
    });
    assert.equal(credit?.overlayText, 'Credit: Test Creator');
    assert.match(credit?.descriptionText ?? '', /Credit: Test Creator/);
    assert.match(credit?.descriptionText ?? '', /Source: https:\/\/www\.youtube\.com/);
    assert.ok((credit?.descriptionText ?? '').includes(CREDIT_ATTRIBUTION_NOTE));
  });

  it('returns null without a credit name', () => {
    assert.equal(buildCreditLine({ creditName: '  ' }), null);
  });

  it('appends credit to description exactly once', () => {
    const credit = buildCreditLine({ creditName: 'Some Org' });
    const once = appendCreditToDescription('My caption.', credit);
    assert.match(once, /^My caption\./);
    assert.match(once, /Credit: Some Org/);
    assert.equal(appendCreditToDescription(once, credit), once);
    assert.equal(appendCreditToDescription('Plain.', null), 'Plain.');
  });

  it('credit note states attribution is not permission', () => {
    assert.match(CREDIT_ATTRIBUTION_NOTE, /attribution, not permission/);
    assert.match(CREDIT_ATTRIBUTION_NOTE, /client authorization/);
  });
});
