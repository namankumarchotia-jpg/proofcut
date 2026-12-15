import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { captionIsSharp, lintAndRepairCaptions, lintCaption, sharpestPhrase } from './captionLint';

describe('captionLint (batch 4)', () => {
  it('noun-list filler is flagged and repaired from the spoken line', () => {
    const flag = lintCaption({ sceneNumber: 3, onScreenCaption: 'ice · water', voiceoverLine: 'Your cash melts a little every single month' });
    assert.equal(flag?.code, 'noun_list_filler');
    assert.ok(flag?.repairCaption);
    assert.equal(captionIsSharp(flag!.repairCaption!), true);
  });

  it('abstract label is filler; verdict and number captions pass', () => {
    assert.equal(lintCaption({ sceneNumber: 1, onScreenCaption: 'purchasing power', voiceoverLine: 'Prices rose again this year' })?.code, 'abstract_filler');
    assert.equal(lintCaption({ sceneNumber: 1, onScreenCaption: 'rent ate the raise', voiceoverLine: 'x' }), null);
    assert.equal(lintCaption({ sceneNumber: 1, onScreenCaption: '₹4,000 gone in a year', voiceoverLine: 'x' }), null);
  });

  it('repair never invents: unsharp line stays flagged unresolved', () => {
    const r = lintAndRepairCaptions([
      { sceneNumber: 1, onScreenCaption: 'clock · coins', voiceoverLine: 'Time and money and value' },
      { sceneNumber: 2, onScreenCaption: 'savings lose to inflation', voiceoverLine: 'Idle cash loses buying power yearly' },
    ]);
    assert.equal(r.unresolved.length, 1);
    assert.equal(r.scenes[0].onScreenCaption, 'clock · coins');
    assert.equal(r.scenes[1].onScreenCaption, 'savings lose to inflation');
  });

  it('sharpestPhrase prefers number+unit fragment', () => {
    assert.ok(sharpestPhrase('I kept forty thousand rupees idle for two years')?.includes('forty thousand rupees'));
    assert.equal(sharpestPhrase('value and growth and future'), null);
  });
});

describe('captionLint fragment + contrast (batch 6)', () => {
  it('sharp fragment caption is flagged fragment_caption and repaired complete', () => {
    const flag = lintCaption({ sceneNumber: 2, onScreenCaption: 'cash melts a little every', voiceoverLine: 'Your cash melts a little every single month' });
    assert.equal(flag?.code, 'fragment_caption');
    assert.ok(flag?.repairCaption);
    assert.ok(flag!.repairDirective.includes('complete readable phrase'));
    const r = lintAndRepairCaptions([{ sceneNumber: 2, onScreenCaption: 'cash melts a little every', voiceoverLine: 'Your cash melts a little every single month' }]);
    assert.equal(r.scenes[0].onScreenCaption, 'cash melts a little');
    assert.equal(r.unresolved.length, 0);
  });

  it('sharpestPhrase never returns a fragment across fragment-prone lines', async () => {
    const { isCompleteCaptionPhrase } = await import('./captionRules');
    const lines = [
      'Your cash melts a little every single month',
      'I kept forty thousand rupees idle for two years',
      'Idle accounts earn nothing',
      'Rent ate the raise before it landed',
      'You lose four thousand rupees every year to inflation',
      'Prices rose again this year while savings sat still',
      'Save 500 rupees every single month without fail',
    ];
    for (const line of lines) {
      const phrase = sharpestPhrase(line);
      assert.ok(phrase, line);
      assert.equal(isCompleteCaptionPhrase(phrase!), true, `${line} -> ${phrase}`);
      assert.notEqual(phrase!.toLowerCase(), line.toLowerCase());
    }
    assert.equal(sharpestPhrase('Idle accounts earn nothing'), 'accounts earn nothing');
  });

  it('unrepairable fragment stays original, unresolved, with directive disclosed', () => {
    const r = lintAndRepairCaptions([
      { sceneNumber: 1, onScreenCaption: 'value of the', voiceoverLine: 'Time and money and value' },
    ]);
    assert.equal(r.scenes[0].onScreenCaption, 'value of the');
    assert.equal(r.unresolved.length, 1);
    assert.ok(r.repairs[0].toLowerCase().includes('directive'));
  });

  it('contrast-risk: translucent band flagged with directive, dark band passes', () => {
    const weak = lintCaption({ sceneNumber: 1, onScreenCaption: 'rent ate the raise', voiceoverLine: 'x', backingAlpha: 0.3 });
    assert.equal(weak?.code, 'contrast_risk');
    assert.equal(weak?.repairCaption, null);
    assert.match(weak!.repairDirective, /at least 0\.55/);
    assert.equal(lintCaption({ sceneNumber: 1, onScreenCaption: 'rent ate the raise', voiceoverLine: 'x', backingAlpha: 0.58 }), null);
    // No alpha supplied = render layer owns the band, no flag.
    assert.equal(lintCaption({ sceneNumber: 1, onScreenCaption: 'rent ate the raise', voiceoverLine: 'x' }), null);
    const r = lintAndRepairCaptions([{ sceneNumber: 1, onScreenCaption: 'rent ate the raise', voiceoverLine: 'x', backingAlpha: 0.12 }]);
    assert.equal(r.unresolved.length, 1);
    assert.equal(r.scenes[0].onScreenCaption, 'rent ate the raise');
  });
});

describe('captionLint batch35 (batch34 hunt owner fix)', () => {
  it('invented or negated caption figure/claim mismatches the spoken line', () => {
    assert.equal(lintCaption({ sceneNumber: 1, onScreenCaption: 'lost 99999 rupees', voiceoverLine: 'I lost 100 rupees on rent this month' })?.code, 'caption_voiceover_mismatch');
    assert.equal(lintCaption({ sceneNumber: 1, onScreenCaption: 'rent never ate savings', voiceoverLine: 'rent ate my savings every single month' })?.code, 'caption_voiceover_mismatch');
    // Same figure in Devanagari digits compares by value.
    assert.equal(lintCaption({ sceneNumber: 1, onScreenCaption: '५००० रुपये गए', voiceoverLine: 'मैंने 5000 रुपये खोए हर महीने' }), null);
  });
  it('Hindi caption measured, unread script unmeasured, corrupt input invalid', () => {
    assert.equal(lintCaption({ sceneNumber: 1, onScreenCaption: 'किराया मेरी बचत खा गया', voiceoverLine: 'किराया मेरी बचत खा गया हर महीने' }), null);
    assert.equal(lintCaption({ sceneNumber: 1, onScreenCaption: 'ଭଡ଼ା ମୋ ସଞ୍ଚୟ ଖାଇଗଲା', voiceoverLine: 'ଭଡ଼ା ମୋ ସଞ୍ଚୟ ଖାଇଗଲା ପ୍ରତି ମାସ' })?.code, 'unmeasured_caption');
    assert.equal(lintCaption({ sceneNumber: 1, onScreenCaption: null as never, voiceoverLine: 'x' })?.code, 'invalid_caption_input');
    assert.equal(lintCaption({ sceneNumber: 1, onScreenCaption: 'rent ate savings', voiceoverLine: 'rent ate my savings monthly', backingAlpha: NaN })?.code, 'invalid_caption_input');
  });
});
