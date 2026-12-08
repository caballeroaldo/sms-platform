import { beforeEach, describe, expect, it, vi } from 'vitest';
const { create } = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock('twilio', () => ({ default: vi.fn(() => ({ messages: { create } })) }));
import config from '../../src/config/index.js';
import { sendSMS as dispatchSMS } from '../../src/services/sms.js';
import { sendSMS } from '../../src/services/twilio.js';
import { sendSinchSMS } from '../../src/services/sinch.js';
import { renderMessage, nextOccurrence } from '../../src/services/campaigns.js';
import { shouldApplyStatus } from '../../src/services/webhooks.js';
import { validSinchSignature } from '../../src/routes/sinchWebhooks.js';
import { createHmac } from 'node:crypto';

beforeEach(() => { vi.restoreAllMocks(); create.mockReset(); Object.assign(config, { twilioAccountSid: 'ACtest', twilioAuthToken: 'secret', twilioPhoneNumber: '+15551234567', twilioMessagingServiceSid: '', publicApiUrl: 'https://sms.example.test/api', sinchKeyId: 'key', sinchKeySecret: 'secret', sinchProjectId: 'project', sinchAppId: 'app', sinchPhoneNumber: '+15551234567' }); });
describe('Provider payloads and failures', () => {
  it('sends authored SMS text without injecting a ContentSid or alternate channel', async () => {
    create.mockResolvedValue({ sid: 'SMreal', status: 'queued' });
    expect((await sendSMS('+15557654321', 'Exact composed text')).sid).toBe('SMreal');
    expect(create).toHaveBeenCalledWith({ to: '+15557654321', from: '+15551234567', body: 'Exact composed text', statusCallback: 'https://sms.example.test/api/webhooks/twilio/status' });
  });
  it('returns failure instead of synthetic success when credentials are missing', async () => {
    config.twilioAuthToken = '';
    expect((await sendSMS('+15557654321', 'hello')).success).toBe(false);
    expect(create).not.toHaveBeenCalled();
  });
  it('does not automatically retry an ambiguous provider failure', async () => {
    create.mockRejectedValue({ status: 500, message: 'server error' });
    expect(await sendSMS('+15557654321', 'hello')).toMatchObject({ success: false, uncertain: true, retryable: false });
  });
  it('uses Sinch text_message and the actual message_id', async () => {
    const fetcher = vi.spyOn(global, 'fetch').mockResolvedValue({ ok: true, json: async () => ({ message_id: 'sinch-real-id' }) } as Response);
    expect(await sendSinchSMS('+15557654321', 'Exact Sinch text', 'local-id')).toMatchObject({ success: true, sid: 'sinch-real-id' });
    const payload = JSON.parse(fetcher.mock.calls[0][1]!.body as string);
    expect(payload.message).toEqual({ text_message: { text: 'Exact Sinch text' } });
    expect(payload.recipient.identified_by.channel_identities).toEqual([{ channel: 'SMS', identity: '15557654321' }]);
    expect(payload.message_metadata).toBe('local-id');
  });
  it('does not invent a provider message ID', async () => {
    vi.spyOn(global, 'fetch').mockResolvedValue({ ok: true, json: async () => ({ conversation_id: 'not-a-message' }) } as Response);
    expect(await sendSinchSMS('+15557654321', 'hello')).toMatchObject({ success: false, uncertain: true });
  });
});
describe('Message correctness', () => {
  it('renders per-client variables and rejects unresolved appointment placeholders', () => {
    const client = { firstName: 'Jane', lastName: 'Doe', phone: '+15551234567', email: null };
    expect(renderMessage('Hi {{firstName}} {{lastName}}', client)).toBe('Hi Jane Doe');
    expect(() => renderMessage('Appointment {{date}}', client)).toThrow('Missing template value: date');
  });
  it('prevents late callbacks from regressing delivery or reviving failures as sent', () => {
    expect(shouldApplyStatus('DELIVERED', 'SENT')).toBe(false);
    expect(shouldApplyStatus('DELIVERED', 'FAILED')).toBe(false);
    expect(shouldApplyStatus('FAILED', 'SENT')).toBe(false);
    expect(shouldApplyStatus('FAILED', 'DELIVERED')).toBe(true);
  });
  it('clamps monthly recurrence and skips missed occurrences', () => {
    expect(nextOccurrence(new Date('2026-01-31T12:00:00Z'), 'MONTHLY', new Date('2026-02-01T00:00:00Z'))?.toISOString()).toBe('2026-02-28T12:00:00.000Z');
    expect(nextOccurrence(new Date('2026-01-01T12:00:00Z'), 'DAILY', new Date('2026-01-04T13:00:00Z'))?.toISOString()).toBe('2026-01-05T12:00:00.000Z');
  });
  it('verifies raw Sinch payloads and rejects tampering, missing signatures and stale timestamps', () => {
    const raw = '{ "text": "hello" }', nonce = 'n', timestamp = '1800000000', now = 1800000000000;
    const signature = createHmac('sha256', 'secret').update(`${raw}.${nonce}.${timestamp}`).digest('base64');
    expect(validSinchSignature(raw, nonce, timestamp, signature, 'secret', now)).toBe(true);
    expect(validSinchSignature('{}', nonce, timestamp, signature, 'secret', now)).toBe(false);
    expect(validSinchSignature(raw, nonce, timestamp, '', 'secret', now)).toBe(false);
    expect(validSinchSignature(raw, nonce, timestamp, signature, 'secret', now + 301000)).toBe(false);
  });
});

it('keeps local mode from invoking either provider', async () => {
  config.smsSendingEnabled = false;
  const result = await dispatchSMS('+15557654321', 'Do not send');
  expect(result).toMatchObject({ success: false, error: 'Live SMS sending is disabled' });
  expect(create).not.toHaveBeenCalled();
});
