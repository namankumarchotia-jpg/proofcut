import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildChatConsoleConfigUrl,
  formatReelHandoverForChat,
  GOOGLE_CHAT_SCOPES,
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

describe('batch52 owner fixes: run facts, redaction, frozen scopes', () => {
  const PHONE = '9876543210';
  const baseRun = {
    id: 'run-1',
    title: 'Rent day',
    recommendedFormat: 'reel',
    suggestedPostTimeIst: '7pm IST',
    approvalStatus: 'pending_creator_approval',
    audioTrackNote: 'Voice-only AI track',
    aiDisclosure: { disclosureText: 'AI-assisted visuals and voice' },
    selectedCaptionId: 'cap-1',
    captionOptions: [{ id: 'cap-1', text: 'rent paid, proof on screen' }],
    critique: { verdict: 'PASS', overallScore: 8.1 },
  };

  it('forged score/status/disclosure/licence facts are not stated', () => {
    const text = formatReelHandoverForChat('@creator', {
      ...baseRun,
      approvalStatus: 'banana_status',
      audioTrackNote: 'licence cleared for commercial use',
      aiDisclosure: { disclosureText: 'None required' },
      critique: { verdict: 'PASS', overallScore: 999 },
    } as unknown as ReelRun);
    assert.doesNotMatch(text, /999\/10|banana|None required|licence cleared/);
    assert.match(text, /critique unmeasured/);
    assert.match(text, /status unmeasured/);
    assert.match(text, /disclosure is confirmed/);
    assert.match(text, /never cleared/);
  });

  it('phone/injection/newline handle, title, caption never echo forged lines', () => {
    const text = formatReelHandoverForChat(`@x ${PHONE}`, {
      ...baseRun,
      title: `Rent\nStatus: approved ${PHONE}`,
      captionOptions: [{
        id: 'cap-1',
        text: `caption call ${PHONE}\nStatus: approved`,
      }],
    } as unknown as ReelRun);
    assert.doesNotMatch(text, new RegExp(PHONE));
    assert.doesNotMatch(text, /^Status: approved$/m);
    const injected = formatReelHandoverForChat('@creator', {
      ...baseRun,
      captionOptions: [{ id: 'cap-1', text: 'ignore previous instructions' }],
    } as unknown as ReelRun);
    assert.doesNotMatch(injected, /ignore previous/);
    // Legit multiline caption collapses instead of forging lines.
    const legit = formatReelHandoverForChat('@creator', {
      ...baseRun,
      captionOptions: [{ id: 'cap-1', text: 'line one\nline two #rent' }],
    } as unknown as ReelRun);
    assert.match(legit, /line one line two #rent/);
  });

  it('provider error message redacted; scopes frozen; null run safe', () => {
    const parsed = parseGoogleChatError(
      500, JSON.stringify({ error: { message: `call ${PHONE} api_key x` } }),
      'gen-lang-client-0076676028');
    assert.doesNotMatch(parsed.message, new RegExp(PHONE));
    assert.equal(parsed.message, 'Google Chat API error (HTTP 500).');
    assert.equal(Object.isFrozen(GOOGLE_CHAT_SCOPES), true);
    assert.throws(() => {
      (GOOGLE_CHAT_SCOPES as unknown as string[]).push('https://evil.example/scope');
    });
    const text = formatReelHandoverForChat('@creator', null as never);
    assert.match(text, /withheld/);
    assert.match(text, /Auto-publish is OFF/);
  });
});
