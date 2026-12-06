import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildChatConsoleConfigUrl,
  formatReelHandoverForChat,
  parseGoogleChatError,
} from './googleChatHelpers.ts';
import type { ReelRun } from '../types/studio.ts';

describe('googleChatHelpers', () => {
  it('detects unconfigured Google Chat app 404 error and returns Console config URL', () => {
    const raw = JSON.stringify({
      error: {
        code: 404,
        message:
          'Google Chat app not found. To create a Chat app, you must turn on the Chat API and configure the app in the Google Cloud console.',
      },
    });
    const parsed = parseGoogleChatError(404, raw, 'gen-lang-client-0076676028');
    assert.equal(parsed.isChatAppNotConfigured, true);
    assert.equal(parsed.isAuthExpired, false);
    assert.equal(
      parsed.consoleConfigUrl,
      buildChatConsoleConfigUrl('gen-lang-client-0076676028')
    );
  });

  it('detects 401 expired token errors', () => {
    const parsed = parseGoogleChatError(
      401,
      JSON.stringify({ error: { message: 'Request had invalid authentication credentials.' } }),
      'gen-lang-client-0076676028'
    );
    assert.equal(parsed.isAuthExpired, true);
    assert.equal(parsed.isChatAppNotConfigured, false);
  });

  it('formats a Reel handover digest without claiming auto-publish', () => {
    const run = {
      id: 'run-1',
      title: '1am hostel ceiling',
      recommendedFormat: 'reel',
      suggestedPostTimeIst: '10:30 PM IST',
      approvalStatus: 'pending_creator_approval',
      audioTrackNote: 'Voice-only AI track (add trending audio in Instagram)',
      aiDisclosure: {
        usesAiVisuals: true,
        usesAiVoice: true,
        voiceCloned: false,
        disclosureText: 'AI-assisted visuals & prebuilt AI voice',
        platformFlags: ['Instagram AI Info label'],
      },
      selectedCaptionId: 'cap-1',
      captionOptions: [
        { id: 'cap-1', style: 'quiet', text: 'everyone sleeps except the ceiling fan #dead_deeds', issues: [] },
      ],
      critique: {
        verdict: 'PASS',
        overallScore: 8.1,
      },
    } as unknown as ReelRun;

    const formatted = formatReelHandoverForChat('@dead_deeds', run);
    assert.match(formatted, /@dead_deeds/);
    assert.match(formatted, /1am hostel ceiling/);
    assert.match(formatted, /PASS \(8\.1\/10\)/);
    assert.match(formatted, /Auto-publish is OFF/);
  });
});
