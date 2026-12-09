import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { generateFullReelRun } from './geminiPipeline';

// Regression (9 Dec 2026 local/desktop route): generation hard-failed at
// "Gemini Client Init" when no Gemini key was configured, even though text
// generation runs through the multi-provider chain (Groq/Cloudflare/etc.).
// A Groq-only local setup must reach the chain; a fully keyless setup must
// fail at the chain with per-seat skip reasons, not at Gemini init.
describe('local generation without a Gemini key', () => {
  it('reaches the provider chain instead of failing Gemini Client Init', async () => {
    const keys = [
      'GEMINI_API_KEY', 'GOOGLE_API_KEY', 'USER_GEMINI_API_KEY', 'GOOGLE_API_KEY_2',
      'GEMINI_API_KEY_2', 'MODEL_API_KEY', 'META_MODEL_API_KEY', 'OPENAI_API_KEY',
      'XAI_API_KEY', 'GROK_API_KEY', 'GROQ_API_KEY', 'OPENROUTER_API_KEY',
      'CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID',
    ];
    const saved = new Map(keys.map((k) => [k, process.env[k]]));
    for (const k of keys) delete process.env[k];
    try {
      const workspace = {
        id: 'creator_workspace',
        handle: '@creator',
        displayName: 'Creator',
        baseline: { followers: 0, avgViews: 0, avgLikes: 0, avgComments: 0, avgShares: 0, avgSaves: 0 },
        niche: 'personal finance',
        geminiKeySource: 'platform',
        materials: [],
        reelRuns: [],
        savedReels: [],
        savedReelsEnabled: false,
        costLimits: { maxPerReelUsd: 0.25, maxDailyUsd: 2, maxMonthlyUsd: 5 },
        voiceProfile: {
          tone: 'plain', languageMix: 'English', audience: 'beginners',
          activeHours: 'evening', offLimitsTopics: [], learnedEdits: [],
          dos: [], donts: [], pacing: 'medium', safetyLevel: 'balanced',
          ttsVoiceName: 'Charon', ttsStyleDirection: 'calm',
        },
      } as never;
      await assert.rejects(
        generateFullReelRun({
          workspace,
          topic: 'index funds',
          themeId: 'finance',
          targetPacingSec: 2.8,
          strictPassCheck: false,
          includeVoiceover: false,
        }),
        (err: Error & { stage?: string }) => {
          assert.notEqual(err.stage, 'Gemini Client Init');
          assert.match(err.message, /All configured Multi-LLM providers/);
          assert.match(err.message, /groq\/.*skipped \(no GROQ_API_KEY/);
          return true;
        }
      );
    } finally {
      for (const [k, v] of saved) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
  });
});
