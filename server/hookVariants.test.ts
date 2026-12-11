import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  buildHookVariantPrompt,
  generateHookVariants,
  parseProviderHooks,
} from './hookVariants';

const input = { hook: 'Your rent is eating your salary, quietly', topic: 'index funds' };

describe('provider hook variants', () => {
  test('keyless: template fallback, labelled, provider never called', async () => {
    let called = false;
    const result = await generateHookVariants(input, {
      isConfigured: () => false,
      callProvider: async () => {
        called = true;
        throw new Error('must not be called keyless');
      },
    });
    assert.equal(called, false);
    assert.equal(result.source, 'template');
    assert.ok(result.variants.length > 0);
    assert.ok(result.variants.every((v) => v.source === 'template'));
    assert.match(result.note, /No AI provider is configured/);
    assert.match(result.note, /no provider was called/);
  });

  test('configured + stubbed provider: provider variants labelled with provider/model', async () => {
    const result = await generateHookVariants(input, {
      isConfigured: () => true,
      callProvider: async (prompt) => {
        assert.match(prompt, /index funds/);
        return {
          text: JSON.stringify({
            hooks: [
              'Rent first, investing later?',
              'Your salary has a leak',
              'Your rent is eating your salary, quietly', // current hook: dropped
              'Save 50% with this one trick', // invented number: dropped
              'Rent first, investing later?', // dupe: dropped
            ],
          }),
          provider: 'groq',
          model: 'openai/gpt-oss-120b',
        };
      },
    });
    assert.equal(result.source, 'provider');
    if (result.source !== 'provider') throw new Error('unreachable');
    assert.equal(result.provider, 'groq/openai/gpt-oss-120b');
    assert.deepEqual(
      result.variants.map((v) => v.text),
      ['Rent first, investing later?', 'Your salary has a leak'],
    );
    assert.ok(result.variants.every((v) => v.source === 'provider'));
  });

  test('provider failure falls back to labelled templates, never fake provider copy', async () => {
    const result = await generateHookVariants(input, {
      isConfigured: () => true,
      callProvider: async () => {
        throw new Error('HTTP 429');
      },
    });
    assert.equal(result.source, 'template');
    assert.ok(result.variants.every((v) => v.source === 'template'));
    assert.match(result.note, /could not be reached/);
    assert.match(result.note, /not provider output/);
  });

  test('unusable provider JSON falls back to labelled templates', async () => {
    const result = await generateHookVariants(input, {
      isConfigured: () => true,
      callProvider: async () => ({ text: 'not json', provider: 'gemini', model: 'm' }),
    });
    assert.equal(result.source, 'template');
    assert.match(result.note, /no usable hooks/);
  });

  test('parse rejects over-long hooks and keeps digits the source already had', () => {
    const long = 'one two three four five six seven eight nine ten eleven twelve thirteen';
    assert.deepEqual(parseProviderHooks(JSON.stringify({ hooks: [long] }), input), []);
    assert.deepEqual(
      parseProviderHooks(JSON.stringify({ hooks: ['3 funds, one habit'] }), {
        hook: '3 funds changed my habit',
      }),
      ['3 funds, one habit'],
    );
  });

  test('prompt forbids invented numbers/claims', () => {
    assert.match(buildHookVariantPrompt(input), /do not add numbers/);
  });
});
