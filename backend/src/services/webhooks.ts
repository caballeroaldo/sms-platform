import { recordConsent } from './consent.js';
import { createHash } from 'node:crypto';
import type { Prisma, MessageStatus } from '@prisma/client';
import prisma from '../prisma/client.js';
import { publishNotification } from './notifications.js';

export const optOutKeywords = new Set(['STOP', 'STOPALL', 'UNSUBSCRIBE', 'CANCEL', 'END', 'QUIT', 'REVOKE', 'OPTOUT']);
export const optInKeywords = new Set(['START', 'UNSTOP']);

export async function receiveInbound(provider: string, externalId: string, from: string, body: string) {
  const phone = `+${from.replace(/\D/g, '')}`;
  if (!/^\+[1-9]\d{7,14}$/.test(phone) || !externalId || typeof body !== 'string') throw new Error('Invalid inbound SMS');
  await prisma.$transaction(async tx => {
    const key = `${provider}:inbound:${externalId}`;
    const event = await tx.webhookEvent.upsert({ where: { eventKey: key }, create: { eventKey: key, eventType: 'inbound_sms', payloadHash: createHash('sha256').update(key).digest('hex') }, update: {} });
    if (event.processed) return;
    const legacy = await tx.inboundMessage.findFirst({ where: { OR: [{ twilioSid: `${provider}:${externalId}` }, { twilioSid: externalId, OR: [{ provider }, { provider: null }] }] } });
    if (legacy) { await tx.webhookEvent.update({ where: { id: event.id }, data: { processed: true } }); return; }
    const client = await tx.client.upsert({ where: { phone }, create: { phone, firstName: 'Unknown', lastName: 'sender' }, update: {} });
    const keyword = body.trim().toUpperCase();
    const optedOut = optOutKeywords.has(keyword) ? true : optInKeywords.has(keyword) ? false : undefined;
    if (optedOut !== undefined) {
      await recordConsent(tx, client.id, { consentType: 'SMS', status: optedOut ? 'REVOKED' : 'GRANTED', source: optedOut ? 'sms_stop' : 'sms_start', evidence: `Verified ${provider} inbound ${externalId}: ${keyword}`, recordedBy: `provider:${provider}`, collectedAt: new Date() });
    }
    await tx.inboundMessage.create({ data: { clientId: client.id, provider, twilioSid: `${provider}:${externalId}`, body } });
    await publishNotification(tx, key, 'reply', `${client.firstName} ${client.lastName}: new message${optedOut === true ? ' (opted out)' : ''}`, `/messages?client=${encodeURIComponent(client.id)}`);
    await tx.webhookEvent.update({ where: { id: event.id }, data: { processed: true } });
  }, { isolationLevel: 'Serializable' });
}

export function shouldApplyStatus(current: MessageStatus, next: MessageStatus) {
  if (current === next || current === 'DELIVERED') return false;
  // A later delivered receipt can resolve an earlier timeout/unknown failure.
  if (current === 'FAILED') return next === 'DELIVERED';
  if (next === 'DELIVERED' || next === 'FAILED') return true;
  return current !== 'SENT' && next === 'SENT';
}

export async function receiveStatus(provider: string, externalId: string, status: MessageStatus, error?: string, internalId?: string) {
  await prisma.$transaction(async tx => {
    const key = `${provider}:status:${externalId}:${status}`;
    const event = await tx.webhookEvent.upsert({ where: { eventKey: key }, create: { eventKey: key, eventType: 'status_callback', payloadHash: createHash('sha256').update(key).digest('hex') }, update: {} });
    if (event.processed) return;
    const message = await tx.message.findFirst({ where: { OR: [ { twilioSid: externalId, OR: [{ provider }, { provider: null }] }, ...(internalId ? [{ id: internalId, provider }] : []) ] } });
    // The callback may beat the save of the provider ID. Return a retryable
    // response instead of acknowledging an event that wasn't applied.
    if (!message) throw new Error('Message not recorded yet');
    if (shouldApplyStatus(message.status, status)) {
      await tx.message.update({ where: { id: message.id }, data: { status, twilioSid: externalId, provider, ...(status === 'DELIVERED' ? { deliveredAt: new Date(), errorMessage: null } : status === 'FAILED' ? { errorMessage: error || 'Provider reported delivery failure' } : {}) } });
      if (status === 'FAILED') await publishNotification(tx, `message-failed:${message.id}`, 'failure', 'Message delivery failed. Open the conversation for details.', `/messages?client=${encodeURIComponent(message.clientId)}`);
    }
    await tx.webhookEvent.update({ where: { id: event.id }, data: { processed: true } });
  }, { isolationLevel: 'Serializable' });
}
