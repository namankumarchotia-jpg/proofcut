import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  applyProviderVerifications,
  isVerificationStale,
  loadProviderVerifications,
  recordProviderVerification,
} from './providerVerification';
import type { ProviderProbeResult } from '../src/types/studio';

function row(overrides: Partial<ProviderProbeResult> = {}): ProviderProbeResult {
  return {
    id: 'groq', name: 'Groq', category: 'llm', status: 'Not connected yet',
    envVar: 'GROQ_API_KEY', configured: true, maskedKey: 'Present in server env (value hidden)',
    commercialNote: 'Free', detail: 'Key detected.', checkedAt: new Date().toISOString(),
    ...overrides,
  };
}

describe('provider verification memory', () => {
  it('persists seat/timestamp/latency only and restores Working after restart', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-health-'));
    const file = path.join(dir, 'verifications.json');
    try {
      const verifiedAt = new Date(Date.now() - 60_000).toISOString();
      recordProviderVerification(row({ status: 'Working', checkedAt: verifiedAt, latencyMs: 163, httpStatus: 200 }), file);
      const raw = fs.readFileSync(file, 'utf8');
      assert.doesNotMatch(raw, /maskedKey|GROQ_API_KEY|value hidden/);
      // Simulate restart: fresh load from disk.
      const loaded = loadProviderVerifications(file);
      const [merged] = applyProviderVerifications([row()], loaded);
      assert.equal(merged.status, 'Working');
      assert.equal(merged.lastVerifiedAt, verifiedAt);
      assert.equal(merged.verificationStale, false);
      assert.equal(merged.latencyMs, 163);
      assert.match(merged.detail, /Last verified/);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('stale verification is labelled stale, never currently working', () => {
    const old = new Date(Date.now() - 8 * 24 * 60 * 60_000).toISOString();
    assert.equal(isVerificationStale(old), true);
    const verifications = new Map([['groq', {
      providerId: 'groq', verifiedAt: old, latencyMs: 163, httpStatus: 200, configured: true,
    }]]);
    const [merged] = applyProviderVerifications([row({ status: 'Working' })], verifications);
    assert.equal(merged.status, 'Not connected yet');
    assert.equal(merged.verificationStale, true);
    assert.match(merged.detail, /stale, click Test to re-verify/);
  });

  it('failed probes are not recorded; config change drops the memory', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-health-'));
    const file = path.join(dir, 'verifications.json');
    try {
      assert.equal(recordProviderVerification(row({ status: 'Failed' }), file), null);
      assert.equal(loadProviderVerifications(file).size, 0);
      const verifications = new Map([['groq', {
        providerId: 'groq', verifiedAt: new Date().toISOString(), latencyMs: 1, httpStatus: 200, configured: true,
      }]]);
      const [merged] = applyProviderVerifications([row({ configured: false })], verifications);
      assert.equal(merged.status, 'Not connected yet');
      assert.equal(merged.lastVerifiedAt, undefined);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
