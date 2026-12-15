/**
 * Batch 35 child B — seam UI approval surface, approval/export gate
 * honouring voice-blocked, multiLlm + yt-dlp pinning.
 * Mock only: injected resolver/connector/fetch, zero network/quota.
 */
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { scriptHashForLines, voiceBlockedGateReason } from '../src/lib/humanVoice';
import { canApproveReel } from '../src/lib/critiqueRules';
import { buildExportManifest, manifestGate } from './exportManifest';
import { resolveVoiceDisclosure } from '../src/lib/humanVoice';
import { callMultiLlmChain, providerHealth } from './multiLlm';
import { createQuotaBudget } from './quotaBudget';
import { ensureYtDlp, type SpawnImpl } from './videoSourcing';
import type { DnsResolver, PinnedConnector } from './dnsPin';

const publicResolver: DnsResolver = async () => [
  { address: '93.184.216.34', family: 4, ttlSec: 120 },
];

type SeenReq = {
  host: string; path: string; method?: string;
  headers: Record<string, string>; body?: string;
};
const connector = (
  handler: (req: SeenReq, call: number) => {
    status: number; headers?: Record<string, string>; body?: string | Uint8Array;
  },
  seen?: SeenReq[],
): PinnedConnector => async (req) => {
  const view: SeenReq = {
    host: req.sniServername, path: req.path, method: req.method,
    headers: { ...req.headers }, body: req.body,
  };
  seen?.push(view);
  const r = handler(view, (seen?.length ?? 1));
  return {
    status: r.status,
    headers: r.headers ?? { 'content-type': 'application/json' },
    body: typeof r.body === 'string' || r.body === undefined
      ? new TextEncoder().encode(r.body ?? '{}')
      : r.body,
    connectedAddress: req.pinnedAddress,
    tlsServernameUsed: req.sniServername,
  };
};

const chatBody = (text: string) => JSON.stringify({
  choices: [{ message: { content: text } }],
  usage: { prompt_tokens: 3, completion_tokens: 5 },
});

describe('batch35 voice-blocked approval/export gate', () => {
  test('gate reason: unknown/cloned/unrecorded voice blocks; known paths pass', () => {
    expect(voiceBlockedGateReason({ audioVoicePath: 'cloned_voice' as never })).toMatch(/blocked/);
    expect(voiceBlockedGateReason({ audioVoicePath: 'unknown' as never })).toMatch(/unverified/);
    // Audio with no recorded source (legacy) blocks.
    expect(voiceBlockedGateReason({ audioWavBase64: 'AAAA' })).toMatch(/blocked/);
    // Bare takeId does not launder an unknown path.
    expect(voiceBlockedGateReason({
      audioVoicePath: 'cloned_voice' as never,
      guidedTake: { takeId: 'take-1' },
    })).toMatch(/blocked/);
    // Known disclosed paths and evidenced human take pass.
    expect(voiceBlockedGateReason({ audioVoicePath: 'gemini_tts', audioWavBase64: 'AAAA' })).toBeNull();
    expect(voiceBlockedGateReason({ audioVoicePath: 'human_take', audioWavBase64: 'AAAA' })).toBeNull();
    expect(voiceBlockedGateReason({ audioVoicePath: 'text_led' })).toBeNull();
    expect(voiceBlockedGateReason({
      guidedTake: {
        takeId: 'take-1', status: 'current',
        scriptLines: ['rent day paid'],
        scriptHash: scriptHashForLines(['rent day paid']),
        takeSha256: 'a'.repeat(64),
      },
      audioWavBase64: 'AAAA',
    })).toBeNull();
  });

  const passingCritique = {
    verdict: 'PASS' as const, overallScore: 8, hook2SecScore: 8,
    soundOffReadabilityScore: 8, voiceAuthenticityScore: 7,
    originalityVsSlopScore: 7, audioMatchScore: 8, nightComfortScore: 8,
    strangerSummary: 'Strong', pictureReview: 'Strong', soundReview: 'Strong',
    failedReasons: [], suggestedFix: 'None',
    reviewerModel: 'gemini-4-hydrogen', singleProviderNotice: 'Single provider',
  };
  const base = {
    decision: 'made' as const,
    approvalStatus: 'pending_creator_approval' as const,
    // Batch 123: would-pass run declares text_led; absent
    // path + unconfirmed audio now blocks unknown-voice.
    audioVoicePath: 'text_led' as const,
    critique: passingCritique,
    hookScore: { score: 9, hookAppearsInFirst3Sec: true } as never,
    selectedThumbnailId: 'first_frame' as never,
    coherenceLint: { allPassed: true, failedRules: [], checkedAt: new Date().toISOString(), scenes: [{ sceneNumber: 1, passed: true, results: (['L1','L2','L3','L4','L5','L6','T1','C1'] as const).map((rule) => ({ rule, passed: true, status: 'pass' as const, reason: 'checked' })) }] },
  };

  test('canApproveReel refuses a would-pass run with blocked voice', () => {
    expect(canApproveReel(base).allowed).toBe(true);
    const cloned = canApproveReel({ ...base, audioVoicePath: 'cloned_voice' as never });
    expect(cloned.allowed).toBe(false);
    expect(cloned.reason).toMatch(/Voice source is unverified/);
    const unrecorded = canApproveReel({ ...base, audioWavBase64: 'AAAA' });
    expect(unrecorded.allowed).toBe(false);
    expect(unrecorded.reason).toMatch(/blocked/);
    const disclosed = canApproveReel({
      ...base, audioVoicePath: 'gemini_tts' as never, audioWavBase64: 'AAAA',
    });
    expect(disclosed.allowed).toBe(true);
  });

  test('manifestGate blocks sealed blocked voice in personal mode too', () => {
    const disclosure = {
      ...resolveVoiceDisclosure({ audioVoicePath: 'cloned_voice', hasAudio: true }),
      disclosureText: 'BLOCKED',
    };
    expect(disclosure.blocked).toBe(true);
    for (const mode of ['personal', 'agency'] as const) {
      const m = buildExportManifest({
        mode, entries: [], qaChecks: [], voiceDisclosure: disclosure,
      });
      const gate = manifestGate(m, []);
      expect(gate.ok).toBe(false);
      expect(gate.blockedReasons.join(' ')).toMatch(/unverified/);
    }
  });

  test('server gates wired: decision + render + mark-posted refuse VOICE_BLOCKED', () => {
    const server = fs.readFileSync(path.join(import.meta.dirname, '..', 'server.ts'), 'utf8');
    expect(server.match(/code: 'VOICE_BLOCKED'/g)?.length).toBe(3);
    expect(server).toContain('voiceBlockedGateReason');
    const studio = fs.readFileSync(
      path.join(import.meta.dirname, '..', 'src', 'components', 'StudioView.tsx'), 'utf8',
    );
    // Personal override must not offer approval over a blocked voice.
    expect(studio).toContain('voiceBlockedGateReason(selectedRun) === null');
  });
});

describe('batch35 seam UI approval surface wiring', () => {
  test('panel plans, shows disclosures, approves with fingerprint; server re-validates', () => {
    const ui = fs.readFileSync(
      path.join(import.meta.dirname, '..', 'src', 'components', 'TimelineEditorPanel.tsx'), 'utf8',
    );
    expect(ui).toContain('/seam-plan');
    expect(ui).toContain('Plan seam fixes');
    expect(ui).toContain('I approve this seam plan for the next render');
    expect(ui).toContain('expectedFingerprint: seamPlan.fingerprint');
    expect(ui).toContain('seamApply');
    expect(ui).toContain('no B-roll is claimed unless you pick a cover');
    expect(ui).toContain('Cover asset for seam');
    expect(ui).toContain('commercial use not cleared');
    expect(ui).toContain('no seam instructions were spliced');
    const server = fs.readFileSync(path.join(import.meta.dirname, '..', 'server.ts'), 'utf8');
    expect(server).toContain("app.post('/api/creators/:id/reels/:runId/seam-plan'");
    // Preview route never approves; approval rides the render.
    expect(server).toContain('approved: false,\n        hasVoiceTrack,');
    expect(server).toContain('seamApply: parseSeamApplyBody(req.body?.seamApply)');
    expect(server).toContain('body.approved === true');
    expect(server).toContain('coverCandidates');
  });
});

describe('batch35 multiLlm generic fetch pinning', () => {
  const ENV_KEYS = [
    'GEMINI_API_KEY', 'GOOGLE_API_KEY', 'USER_GEMINI_API_KEY', 'GOOGLE_API_KEY_2',
    'GEMINI_API_KEY_2', 'MODEL_API_KEY', 'META_MODEL_API_KEY', 'OPENAI_API_KEY',
    'XAI_API_KEY', 'GROK_API_KEY', 'GROQ_API_KEY', 'OPENROUTER_API_KEY',
    'CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID',
  ] as const;
  const saved = new Map<string, string | undefined>();
  beforeEach(() => {
    providerHealth.reset();
    for (const k of ENV_KEYS) { saved.set(k, process.env[k]); delete process.env[k]; }
  });
  afterEach(() => {
    for (const k of ENV_KEYS) {
      const v = saved.get(k);
      if (v === undefined) delete process.env[k]; else process.env[k] = v;
    }
  });

  test('pinned default: attested, Authorization sent to pinned host, disclosed', async () => {
    process.env.GROQ_API_KEY = 'groq-test-key';
    const seen: SeenReq[] = [];
    const res = await callMultiLlmChain({
      prompt: 'hi', timeoutMs: 2_000,
      pinnedResolver: publicResolver,
      pinnedConnector: connector(() => ({ status: 200, body: chatBody('pinned answer') }), seen),
    });
    expect(res.text).toBe('pinned answer');
    expect(seen[0].host).toBe('api.groq.com');
    expect(seen[0].headers.Authorization).toBe('Bearer groq-test-key');
    expect(res.transportDisclosures.join(' ')).toMatch(/DNS-pinned/);
    expect(res.transportDisclosures.join(' ')).not.toContain('groq-test-key');
    expect(res.attemptedChain.join(' ')).toMatch(/DNS-pinned/);
  });

  test('cross-host 307 redirect strips Authorization, re-pins hop', async () => {
    process.env.GROQ_API_KEY = 'groq-test-key';
    const seen: SeenReq[] = [];
    let hop = 0;
    const res = await callMultiLlmChain({
      prompt: 'hi', timeoutMs: 2_000,
      pinnedResolver: publicResolver,
      pinnedConnector: connector(() => (++hop === 1
        ? { status: 307, headers: { location: 'https://cdn.other.example.net/v1/chat' }, body: '' }
        : { status: 200, body: chatBody('redirected answer') }), seen),
    });
    expect(res.text).toBe('redirected answer');
    expect(seen.length).toBe(2);
    expect(seen[1].host).toBe('cdn.other.example.net');
    expect(seen[1].headers.Authorization).toBeUndefined();
    expect(seen[1].method).toBe('POST');
  });

  test('injected fetch disclosed unpinned; Gemini SDK disclosed out of scope', async () => {
    process.env.GROQ_API_KEY = 'groq-test-key';
    const injected = (async () => new Response(chatBody('injected answer'), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    })) as unknown as typeof fetch;
    const res = await callMultiLlmChain({ prompt: 'hi', timeoutMs: 2_000, fetchImpl: injected });
    expect(res.text).toBe('injected answer');
    expect(res.transportDisclosures.join(' ')).toMatch(/unpinned/);

    delete process.env.GROQ_API_KEY;
    process.env.GEMINI_API_KEY = 'gemini-test-key';
    const gem = await callMultiLlmChain({
      prompt: 'hi', timeoutMs: 2_000,
      // Batch 84: no quotaLane 'none' opt-out; owner-issued
      // in-memory reservation (zero real quota/ledger).
      reserveAttempt: createQuotaBudget({ stateFile: null }).reserveAttempt('generation'),
      geminiClientFactory: () => ({
        models: {
          generateContent: async () => ({
            text: 'gemini answer',
            usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 2 },
          }),
        },
      }),
    });
    expect(gem.text).toBe('gemini answer');
    expect(gem.transportDisclosures.join(' ')).toMatch(/SDK internal transport — not DNS-pinned/);
  });

  test('provider error body echoing a key is redacted before it leaves', async () => {
    process.env.GROQ_API_KEY = 'groq-test-key';
    const err = await callMultiLlmChain({
      prompt: 'hi', timeoutMs: 2_000,
      pinnedResolver: publicResolver,
      pinnedConnector: connector(() => ({
        status: 500,
        body: 'upstream failed for Bearer groq-test-key at https://api.groq.com/x?key=groq-test-key',
      })),
    }).catch((e: unknown) => e as Error);
    expect(err).toBeInstanceOf(Error);
    expect((err as Error).message).not.toContain('groq-test-key');
  });
});

describe('batch35 yt-dlp binary download pinning', () => {
  const binary = Buffer.alloc(1024 * 1024 + 321, 9);
  const binaryHash = crypto.createHash('sha256').update(binary).digest('hex');
  const sumsText = `${binaryHash}  yt-dlp_linux\n`;
  const base = { allowDownload: true, env: {}, platform: 'linux' as const, arch: 'x64' };

  function makeBinDir(): string {
    return path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-ytdlp35-')), 'bin');
  }
  function spawnFor(cached: string): SpawnImpl {
    return async (cmd) => (cmd === cached
      ? { code: 0, stdout: '2026.12.06\n', stderr: '' }
      : { code: -1, stdout: '', stderr: 'not found' });
  }

  test('pinned default: sums redirect re-validated, checksum still gates install', async () => {
    const binDir = makeBinDir();
    const cached = path.join(binDir, 'yt-dlp');
    const seen: SeenReq[] = [];
    const status = await ensureYtDlp({
      ...base, binDir, spawnImpl: spawnFor(cached),
      pinnedResolver: publicResolver,
      pinnedConnector: connector((req): { status: number; headers?: Record<string, string>; body?: string | Uint8Array } => {
        if (req.path.endsWith('/SHA2-256SUMS')) {
          return { status: 302, headers: { location: 'https://release-assets.githubusercontent.com/sums' }, body: '' };
        }
        if (req.host === 'release-assets.githubusercontent.com') {
          return { status: 200, headers: { 'content-type': 'text/plain' }, body: sumsText };
        }
        if (req.path.endsWith('/yt-dlp_linux')) {
          return { status: 200, headers: { 'content-type': 'application/octet-stream' }, body: new Uint8Array(binary) };
        }
        return { status: 404, body: 'nope' };
      }, seen),
    });
    expect(status.available).toBe(true);
    expect(status.note).toMatch(/SHA-256 verified/);
    expect(status.note).toMatch(/DNS-pinned/);
    expect(fs.readFileSync(cached).equals(binary)).toBe(true);
    expect(seen.map((r) => r.host)).toContain('release-assets.githubusercontent.com');
  });

  test('pinned checksum mismatch still refuses; nothing installed', async () => {
    const binDir = makeBinDir();
    const cached = path.join(binDir, 'yt-dlp');
    const status = await ensureYtDlp({
      ...base, binDir, spawnImpl: spawnFor(cached),
      pinnedResolver: publicResolver,
      pinnedConnector: connector((req) => (req.path.endsWith('/SHA2-256SUMS')
        ? { status: 200, headers: { 'content-type': 'text/plain' }, body: sumsText }
        : { status: 200, body: new Uint8Array(Buffer.alloc(1024 * 1024 + 5, 3)) })),
    });
    expect(status.available).toBe(false);
    expect(status.note).toMatch(/SHA-256 checksum mismatch/);
    expect(fs.existsSync(cached)).toBe(false);
  });

  test('injected fetch disclosed unpinned in the status note', async () => {
    const binDir = makeBinDir();
    const cached = path.join(binDir, 'yt-dlp');
    const fetchImpl = (async (url: string) => (String(url).endsWith('/SHA2-256SUMS')
      ? new Response(sumsText, { status: 200 })
      : new Response(new Uint8Array(binary), { status: 200 }))) as unknown as typeof fetch;
    const status = await ensureYtDlp({
      ...base, binDir, spawnImpl: spawnFor(cached), fetchImpl,
    });
    expect(status.available).toBe(true);
    expect(status.note).toMatch(/SHA-256 verified/);
    expect(status.note).toMatch(/unpinned/);
  });
});
