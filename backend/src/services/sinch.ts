import type { SendSMSResult } from '../types/index.js';
import config from '../config/index.js';

export async function sendSinchSMS(to: string, body: string, messageId?: string): Promise<SendSMSResult> {
  if (![config.sinchKeyId, config.sinchKeySecret, config.sinchProjectId, config.sinchAppId, config.sinchPhoneNumber].every(Boolean)) {
    return { success: false, error: 'Sinch Conversation credentials/sender are not configured' };
  }
  try {
    const response = await fetch(`https://${config.sinchRegion}.conversation.api.sinch.com/v1/projects/${config.sinchProjectId}/messages:send`, {
      method: 'POST', signal: AbortSignal.timeout(15000),
      headers: { 'Content-Type': 'application/json', Authorization: `Basic ${Buffer.from(`${config.sinchKeyId}:${config.sinchKeySecret}`).toString('base64')}` },
      body: JSON.stringify({
        app_id: config.sinchAppId,
        recipient: { identified_by: { channel_identities: [{ channel: 'SMS', identity: to.replace(/^\+/, '') }] } },
        message: { text_message: { text: body } },
        channel_properties: { SMS_SENDER: config.sinchPhoneNumber },
        message_metadata: messageId,
      }),
    });
    if (!response.ok) return { success: false, error: `Sinch send rejected (HTTP ${response.status})`, retryable: response.status === 429, uncertain: response.status >= 500 };
    const data = await response.json() as { message_id?: string; id?: string };
    const sid = data.message_id || data.id;
    if (!sid) return { success: false, error: 'Sinch response did not include a message ID; check provider before resending', uncertain: true };
    return { success: true, sid, status: 'queued' };
  } catch {
    return { success: false, error: 'Sinch request outcome unknown; check provider before resending', uncertain: true };
  }
}
