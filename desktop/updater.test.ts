import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  UPDATE_CHECK_INTERVAL_MS,
  UPDATE_FEED,
  initialUpdateState,
  reduceUpdate,
  shouldCheckForUpdate,
  updateDisabledReason,
} from './updater';

describe('desktop auto-update state machine', () => {
  // Batch 87: event clocks must be sane (2020..now+skew) and the
  // transition table is enforced, so tests anchor at real now
  // and walk only legal transitions.
  const NOW = Date.now() - UPDATE_CHECK_INTERVAL_MS - 60_000;
  it('walks checking -> available -> downloading -> downloaded', () => {
    let s = initialUpdateState('0.1.0');
    assert.equal(s.phase, 'idle');
    assert.equal(s.canRestartToUpdate, false);
    s = reduceUpdate(s, { type: 'checking', at: NOW });
    assert.equal(s.phase, 'checking');
    s = reduceUpdate(s, { type: 'available', version: '0.2.0' });
    assert.equal(s.phase, 'available');
    assert.equal(s.availableVersion, '0.2.0');
    s = reduceUpdate(s, { type: 'progress', percent: 42.6 });
    assert.equal(s.phase, 'downloading');
    assert.equal(s.percent, 43);
    s = reduceUpdate(s, { type: 'downloaded', version: '0.2.0' });
    assert.equal(s.phase, 'downloaded');
    assert.equal(s.canRestartToUpdate, true);
    assert.match(s.message, /Restart to update/);
  });

  it('clamps progress and reports up-to-date plainly', () => {
    let s = initialUpdateState('0.1.0');
    s = reduceUpdate(s, { type: 'available', version: '0.2.0' });
    s = reduceUpdate(s, { type: 'progress', percent: 250 });
    assert.equal(s.percent, 100);
    // Batch 87: not-available mid-download is ignored; walk a
    // fresh check for the up-to-date report.
    s = reduceUpdate(initialUpdateState('0.1.0'), { type: 'checking', at: NOW });
    s = reduceUpdate(s, { type: 'not-available', at: NOW + 5000 });
    assert.equal(s.phase, 'idle');
    assert.match(s.message, /up to date/);
    assert.equal(s.lastCheckedAt, NOW + 5000);
  });

  it('an error never breaks the app or loses a downloaded update', () => {
    let s = initialUpdateState('0.1.0');
    s = reduceUpdate(s, { type: 'error', message: 'network offline' });
    assert.equal(s.phase, 'error');
    assert.match(s.message, /keeps working/);
    // Batch 87: downloaded only from downloading with the
    // announced version — walk the legal path to arm restart.
    s = reduceUpdate(s, { type: 'available', version: '0.2.0' });
    s = reduceUpdate(s, { type: 'progress', percent: 90 });
    s = reduceUpdate(s, { type: 'downloaded', version: '0.2.0' });
    const after = reduceUpdate(s, { type: 'error', message: 'late failure' });
    assert.equal(after.phase, 'downloaded');
    assert.equal(after.canRestartToUpdate, true);
  });

  it('dev builds are labelled disabled, packaged builds can update', () => {
    assert.match(updateDisabledReason({ isPackaged: false, platform: 'win32' }) ?? '', /development/);
    assert.equal(updateDisabledReason({ isPackaged: true, platform: 'win32' }), null);
    assert.match(updateDisabledReason({ isPackaged: true, platform: 'darwin' }) ?? '', /signed macOS/);
    assert.match(updateDisabledReason({ isPackaged: true, platform: 'linux' }) ?? '', /AppImage/);
    assert.equal(
      updateDisabledReason({ isPackaged: true, platform: 'linux', isAppImage: true }),
      null,
    );
    const s = reduceUpdate(initialUpdateState('0.1.0'), {
      type: 'disabled',
      reason: 'Updates are off in development builds.',
    });
    assert.equal(s.phase, 'disabled');
    assert.equal(shouldCheckForUpdate(s, Date.now()), false);
  });

  it('checks on launch, then at most every interval, never mid-download', () => {
    const s0 = initialUpdateState('0.1.0');
    assert.equal(shouldCheckForUpdate(s0, NOW), true);
    const checked = reduceUpdate(s0, { type: 'not-available', at: NOW });
    assert.equal(shouldCheckForUpdate(checked, NOW + UPDATE_CHECK_INTERVAL_MS - 1), false);
    assert.equal(shouldCheckForUpdate(checked, NOW + UPDATE_CHECK_INTERVAL_MS), true);
    let downloading = reduceUpdate(checked, { type: 'available', version: '0.2.0' });
    downloading = reduceUpdate(downloading, { type: 'progress', percent: 10 });
    assert.equal(shouldCheckForUpdate(downloading, NOW + UPDATE_CHECK_INTERVAL_MS), false);
    // Manual check forces a retry inside the interval / after error,
    // but never interrupts a download.
    assert.equal(shouldCheckForUpdate(checked, NOW + 1, undefined, true), true);
    const errored = reduceUpdate(checked, { type: 'error', message: 'offline' });
    assert.equal(shouldCheckForUpdate(errored, NOW + 1, undefined, true), true);
    assert.equal(shouldCheckForUpdate(downloading, NOW + 1, undefined, true), false);
  });

  it('survives NaN progress from the updater', () => {
    // Batch 87: progress only counts while downloading.
    let s = reduceUpdate(initialUpdateState('0.1.0'), { type: 'available', version: '0.2.0' });
    s = reduceUpdate(s, { type: 'progress', percent: Number.NaN });
    assert.equal(s.percent, 0);
    assert.doesNotMatch(s.message, /NaN/);
  });

  it('pins the GitHub release feed', () => {
    assert.deepEqual(UPDATE_FEED, {
      provider: 'github',
      owner: 'namankumarchotia-jpg',
      repo: 'proofcut',
    });
  });
});
