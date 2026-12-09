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
  it('walks checking -> available -> downloading -> downloaded', () => {
    let s = initialUpdateState('0.1.0');
    assert.equal(s.phase, 'idle');
    assert.equal(s.canRestartToUpdate, false);
    s = reduceUpdate(s, { type: 'checking', at: 1000 });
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
    s = reduceUpdate(s, { type: 'progress', percent: 250 });
    assert.equal(s.percent, 100);
    s = reduceUpdate(s, { type: 'not-available', at: 5000 });
    assert.equal(s.phase, 'idle');
    assert.match(s.message, /up to date/);
    assert.equal(s.lastCheckedAt, 5000);
  });

  it('an error never breaks the app or loses a downloaded update', () => {
    let s = initialUpdateState('0.1.0');
    s = reduceUpdate(s, { type: 'error', message: 'network offline' });
    assert.equal(s.phase, 'error');
    assert.match(s.message, /keeps working/);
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
    assert.equal(shouldCheckForUpdate(s0, 0), true);
    const checked = reduceUpdate(s0, { type: 'not-available', at: 10_000 });
    assert.equal(shouldCheckForUpdate(checked, 10_000 + UPDATE_CHECK_INTERVAL_MS - 1), false);
    assert.equal(shouldCheckForUpdate(checked, 10_000 + UPDATE_CHECK_INTERVAL_MS), true);
    const downloading = reduceUpdate(checked, { type: 'progress', percent: 10 });
    assert.equal(shouldCheckForUpdate(downloading, Number.MAX_SAFE_INTEGER), false);
    // Manual check forces a retry inside the interval / after error,
    // but never interrupts a download.
    assert.equal(shouldCheckForUpdate(checked, 10_001, undefined, true), true);
    const errored = reduceUpdate(checked, { type: 'error', message: 'offline' });
    assert.equal(shouldCheckForUpdate(errored, 10_001, undefined, true), true);
    assert.equal(shouldCheckForUpdate(downloading, 10_001, undefined, true), false);
  });

  it('survives NaN progress from the updater', () => {
    const s = reduceUpdate(initialUpdateState('0.1.0'), { type: 'progress', percent: Number.NaN });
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
