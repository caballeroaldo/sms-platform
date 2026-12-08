import twilio from 'twilio';
import config from '../config/index.js';
import type { SendSMSResult } from '../types/index.js';

// Ordinary SMS always uses the supplied body. Provider content templates are
// intentionally not injected from environment variables.
export async function sendSMS(to: string, body: string, messageId?: string): Promise<SendSMSResult> {
  if (!config.twilioAccountSid || !config.twilioAuthToken || !(config.twilioPhoneNumber || config.twilioMessagingServiceSid)) {
    return { success: false, error: 'Twilio SMS credentials/sender are not configured' };
  }
  const client = twilio(config.twilioAccountSid, config.twilioAuthToken, { autoRetry: false, timeout: 15000 });
  try {
    const message = await client.messages.create({
      to, body,
      ...(config.twilioMessagingServiceSid ? { messagingServiceSid: config.twilioMessagingServiceSid } : { from: config.twilioPhoneNumber }),
      statusCallback: `${config.publicApiUrl}/webhooks/twilio/status${messageId ? `?messageId=${encodeURIComponent(messageId)}` : ''}`,
    });
    return { success: true, sid: message.sid, status: message.status };
  } catch (cause) {
    const error = cause as { message?: string; status?: number };
    // A timeout/5xx may follow provider acceptance. Do not blindly resend.
    return { success: false, error: error.message || 'Twilio send failed', retryable: error.status === 429, uncertain: !error.status || error.status >= 500 };
  }
}
