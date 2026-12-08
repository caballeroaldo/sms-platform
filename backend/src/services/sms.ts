import type { SendSMSResult } from '../types/index.js';
import { sendSinchSMS } from './sinch.js';
import { sendSMS as sendTwilioSMS } from './twilio.js';
import config from '../config/index.js';

export function sendSMS(to: string, body: string, provider = config.smsProvider, messageId?: string): Promise<SendSMSResult> {
  if (!config.smsSendingEnabled) return Promise.resolve({ success: false, error: 'Live SMS sending is disabled' });
  if (provider === 'sinch') return sendSinchSMS(to, body, messageId);
  if (provider === 'twilio') return sendTwilioSMS(to, body, messageId);
  throw new Error('Unsupported SMS provider');
}
