import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { auditSoundPlan } from './soundPlanAudit';

// Batch 34 source fixes: 0-scene floor PASS and licence honesty.
const clean = {
  hasBgm: true,
  bpm: 120,
  mood: 'punchy',
  hasVoice: false,
  sceneCount: 3,
  soundCueCount: 3,
};

describe('soundPlanAudit batch34', () => {
  it('0 scenes fails the floor instead of passing an empty reel', () => {
    const r = auditSoundPlan({
      hasBgm: true, bpm: null, mood: 'unknown-mood', hasVoice: true,
      duckGain: 0.07, sceneCount: 0, soundCueCount: 0, sfxArcCount: 999,
    });
    assert.equal(r.pass, false);
    assert.match(r.issues.join(' '), /empty reel/);
  });

  it('licence note is carried verbatim and never cleared', () => {
    const r = auditSoundPlan({ ...clean, bgmLicenceNote: 'CC0 via workspace library' });
    assert.equal(r.pass, true, r.note);
    assert.equal(r.licenceNote, 'CC0 via workspace library');
    assert.equal(r.licenceCleared, false);
    assert.match(r.note, /carried verbatim/);
    assert.match(r.note, /does not clear rights/);
  });

  it('absent licence note discloses rights unknown, not cleared', () => {
    const r = auditSoundPlan(clean);
    assert.equal(r.licenceNote, null);
    assert.equal(r.licenceCleared, false);
    assert.match(r.note, /rights unknown, NOT cleared/);
  });

  it('restrictive/unknown licence fails agency use, disclosed for personal', () => {
    const agency = auditSoundPlan({
      ...clean, bgmLicenceNote: 'unknown licence', bgmLicenceUse: 'agency',
    });
    assert.equal(agency.pass, false);
    assert.equal(agency.licenceNote, 'unknown licence');
    assert.match(agency.issues.join(' '), /agency use blocked/);
    const personal = auditSoundPlan({
      ...clean, bgmLicenceNote: 'unknown licence', bgmLicenceUse: 'personal',
    });
    assert.equal(personal.pass, true, personal.note);
    assert.match(personal.note, /rights NOT cleared/);
  });

  it('untracked cue coverage is unmeasured, never faked as 0 scenes', () => {
    const r = auditSoundPlan({ ...clean, soundCueCount: 0, soundCueCoverageMeasured: false });
    assert.equal(r.pass, true, r.note);
    assert.match(r.note, /sound-cue coverage unmeasured/);
  });
});

describe('soundPlanAudit batch45 owner fixes', () => {
  const agency = { ...clean, bgmLicenceUse: 'agency' as const };
  it('restrictive notes fail agency and unspecified use, disclosed personal', () => {
    for (const note of ['CC BY, do not sell', 'licence expired',
      'all rights reserved', 'personal use only', 'CC BY-ND no derivatives']) {
      assert.equal(auditSoundPlan({ ...agency, bgmLicenceNote: note }).pass, false, note);
      assert.equal(auditSoundPlan({ ...clean, bgmLicenceNote: note }).pass, false, note);
      const personal = auditSoundPlan(
        { ...clean, bgmLicenceUse: 'personal', bgmLicenceNote: note });
      assert.equal(personal.pass, true, note);
      assert.equal(personal.licenceNote, note);
      assert.equal(personal.licenceCleared, false);
    }
  });

  it('garbage mood and exact-boolean coverage fail; null degrades', async () => {
    const { auditDuckingPlan, SOUND_PLAN_MOOD_BPM_BANDS } =
      await import('./soundPlanAudit');
    assert.equal(auditSoundPlan({ ...clean, mood: 'banana' }).pass, false);
    assert.equal(auditSoundPlan({ ...clean, mood: 'constructor' }).pass, false);
    assert.equal(auditSoundPlan(
      { ...clean, soundCueCoverageMeasured: 'yes' } as never).pass, false);
    assert.equal(auditSoundPlan(null as never).pass, false);
    assert.equal(auditDuckingPlan(null as never).verdict, 'fail');
    assert.equal(Object.isFrozen(SOUND_PLAN_MOOD_BPM_BANDS), true);
    assert.equal(Object.isFrozen(SOUND_PLAN_MOOD_BPM_BANDS.calm), true);
  });

  it('sensitive licence note is withheld, never echoed or cleared', () => {
    const r = auditSoundPlan(
      { ...agency, bgmLicenceNote: 'CC0 call 9876543210' });
    assert.equal(r.pass, false);
    assert.equal(r.licenceNote, null);
    assert.ok(!r.note.includes('9876543210'));
  });
});
