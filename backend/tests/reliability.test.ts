import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('../src/services/sms.js', () => ({ sendSMS: vi.fn() }));
import { request, app, authHeader } from './setup.js';
import prisma from '../src/prisma/client.js';
import { sendSMS } from '../src/services/sms.js';
import { processMessage, startMessageWorkers } from '../src/workers/messageWorker.js';
import { startCampaign, finishCampaign } from '../src/services/campaigns.js';
import { receiveInbound, receiveStatus } from '../src/services/webhooks.js';
import { createHmac } from 'node:crypto';
import jwt from 'jsonwebtoken';
import twilio from 'twilio';
import config from '../src/config/index.js';

// Only the guarded integration config includes this file. Its database is
// disposable and no real provider adapter or background worker is started.
beforeEach(async () => {
  vi.mocked(sendSMS).mockReset();
  await prisma.notificationReceipt.deleteMany(); await prisma.notification.deleteMany();
  await prisma.inboundMessage.deleteMany(); await prisma.message.deleteMany();
  await prisma.campaign.deleteMany(); await prisma.template.deleteMany();
  await prisma.consent.deleteMany(); await prisma.client.deleteMany(); await prisma.webhookEvent.deleteMany();
  await prisma.auditLog.deleteMany({ where: { action: 'message_request' } });
});
async function person() { return prisma.client.create({ data: { firstName: 'Jane', lastName: 'Doe', phone: '+15558889999', smsConsentStatus: 'GRANTED', marketingConsentStatus: 'GRANTED' } }); }
async function pending(data = {}) { const client = await person(); return prisma.message.create({ data: { clientId: client.id, content: 'Actual message', provider: 'twilio', ...data } }); }
const job = (id: string, attemptsMade = 0) => ({ data: { messageId: id }, attemptsMade, opts: { attempts: 3 } });

describe('Scheduling and durable requests', () => {
  it('persists the schedule and prevents early sends', async () => {
    const client = await person(), scheduledAt = new Date(Date.now() + 3600000).toISOString();
    const response = await request(app).post('/api/messages/schedule').set(await authHeader()).send({ clientId: client.id, content: 'Scheduled', scheduledAt });
    expect(response.status).toBe(201); expect(response.body.data.scheduledAt).toBe(scheduledAt);
    await expect(processMessage(job(response.body.data.id))).rejects.toThrow('not due'); expect(sendSMS).not.toHaveBeenCalled();
  });
  it('rejects missing timestamps and timezone-free timestamps', async () => {
    const client = await person(), auth = await authHeader();
    for (const scheduledAt of [undefined, '2099-01-01T12:00']) expect((await request(app).post('/api/messages/schedule').set(auth).send({ clientId: client.id, content: 'Text', scheduledAt })).status).toBe(400);
  });
  it('deduplicates replayed sends, renders recipient variables and rejects changed content for the same key', async () => {
    const client = await person(), auth = await authHeader();
    const send = (content: string) => request(app).post('/api/messages/send-now').set(auth).set('Idempotency-Key', 'same-request-key-123').send({ clientIds: [client.id, client.id], content });
    expect((await send('Hi {{firstName}}')).status).toBe(202); expect((await send('Hi {{firstName}}')).status).toBe(202);
    expect((await send('Changed')).status).toBeGreaterThanOrEqual(400);
    expect(await prisma.message.count()).toBe(1); expect((await prisma.message.findFirst())?.content).toBe('Hi Jane'); expect(sendSMS).not.toHaveBeenCalled();
  });
});
describe('Worker reliability', () => {
  it('sends a concurrent job once and records SENT rather than DELIVERED', async () => {
    const message = await pending(); vi.mocked(sendSMS).mockResolvedValue({ success: true, sid: 'SMactual', status: 'queued' });
    await Promise.all([processMessage(job(message.id)), processMessage(job(message.id))]);
    expect(sendSMS).toHaveBeenCalledTimes(1); expect(await prisma.message.findUnique({ where: { id: message.id } })).toMatchObject({ status: 'SENT', twilioSid: 'SMactual', deliveredAt: null });
  });
  it('persists terminal retry failure with one notification', async () => {
    const message = await pending(); vi.mocked(sendSMS).mockResolvedValue({ success: false, error: 'Rate limited', retryable: true });
    await expect(processMessage(job(message.id, 0))).rejects.toThrow('Rate limited'); await expect(processMessage(job(message.id, 1))).rejects.toThrow('Rate limited');
    await processMessage(job(message.id, 2)); await processMessage(job(message.id, 2));
    expect((await prisma.message.findUnique({ where: { id: message.id } }))?.status).toBe('FAILED'); expect(await prisma.notification.count()).toBe(1);
  });
  it('does not retry an ambiguous provider result', async () => {
    const message = await pending(); vi.mocked(sendSMS).mockResolvedValue({ success: false, error: 'Timeout', uncertain: true });
    await processMessage(job(message.id)); await processMessage(job(message.id, 1)); expect(sendSMS).toHaveBeenCalledTimes(1);
    expect((await prisma.message.findUnique({ where: { id: message.id } }))?.errorMessage).toContain('outcome unknown');
  });
  it('rechecks opt-out at dispatch', async () => {
    const message = await pending(); await prisma.client.update({ where: { id: message.clientId }, data: { optedOut: true } });
    await processMessage(job(message.id)); expect(sendSMS).not.toHaveBeenCalled(); expect((await prisma.message.findUnique({ where: { id: message.id } }))?.status).toBe('FAILED');
  });
});
describe('Callbacks, types and notifications', () => {
  it('rejects unsigned Twilio callbacks', async () => {
    expect((await request(app).post('/api/webhooks/twilio/inbound').send({ From: '+15558889999', Body: 'Forged' })).status).toBe(403); expect(await prisma.inboundMessage.count()).toBe(0);
  });
  it('deduplicates inbound replies and keeps read state independent between users', async () => {
    const client = await person();
    const other = await prisma.user.upsert({ where: { email: 'other@test.example' }, create: { email: 'other@test.example', passwordHash: 'unused', role: 'USER' }, update: {} });
    await receiveInbound('twilio', 'SMinbound', client.phone, 'Reply'); await receiveInbound('twilio', 'SMinbound', client.phone, 'Reply');
    expect(await prisma.inboundMessage.count()).toBe(1); expect(await prisma.notification.count()).toBe(1);
    const auth = await authHeader(), list = await request(app).get('/api/notifications').set(auth); expect(list.body.data.unreadCount).toBe(1);
    const id = list.body.data.items[0].id; await request(app).patch(`/api/notifications/${id}/read`).set(auth);
    expect((await request(app).get('/api/notifications').set(auth)).body.data.unreadCount).toBe(0);
    expect((await prisma.notificationReceipt.findUnique({ where: { notificationId_userId: { notificationId: id, userId: other.id } } }))?.readAt).toBeNull();
  });
  it('prevents marking another user receipt read', async () => {
    const client = await person(); await receiveInbound('twilio', 'SMnotice', client.phone, 'Reply');
    const admin = await prisma.user.findUniqueOrThrow({ where: { email: 'admin@example.com' } }); await prisma.notificationReceipt.deleteMany({ where: { userId: admin.id } });
    const notification = await prisma.notification.findFirstOrThrow(); await request(app).patch(`/api/notifications/${notification.id}/read`).set(await authHeader());
    expect(await prisma.notificationReceipt.count({ where: { readAt: { not: null } } })).toBe(0);
  });
  it('applies delivery confirmation without late status regression', async () => {
    const message = await pending({ status: 'SENT', twilioSid: 'SMstatus' });
    await receiveStatus('twilio', 'SMstatus', 'DELIVERED'); await receiveStatus('twilio', 'SMstatus', 'SENT');
    expect((await prisma.message.findUnique({ where: { id: message.id } }))?.status).toBe('DELIVERED');
  });
  it('returns correct inbound/outbound types and inbox counts', async () => {
    const message = await pending(); await receiveInbound('twilio', 'SMreply', '+15558889999', 'Reply'); const auth = await authHeader();
    const inbound = await request(app).get('/api/messages?direction=inbound').set(auth);
    expect(inbound.body.data.messages).toHaveLength(1); expect(inbound.body.data.messages[0]).toMatchObject({ content: 'Reply', direction: 'inbound' });
    const outbound = await request(app).get('/api/messages?direction=outbound').set(auth); expect(outbound.body.data.messages).toHaveLength(1); expect(outbound.body.data.messages[0].direction).toBe('outbound');
    const inbox = await request(app).get('/api/messages/conversations').set(auth); expect(inbox.body.data.conversations.find((row: { client: { id: string } }) => row.client.id === message.clientId)).toMatchObject({ inboundCount: 1, outboundCount: 1 });
  });
  it('accepts signed Sinch text and ignores non-text test events', async () => {
    const send = (payload: unknown) => {
      const raw = JSON.stringify(payload), nonce = 'nonce', timestamp = String(Math.floor(Date.now() / 1000));
      const signature = createHmac('sha256', 'test-sinch-secret').update(`${raw}.${nonce}.${timestamp}`).digest('base64');
      return request(app).post('/api/webhooks/sinch').set('Content-Type', 'application/json').set('x-sinch-webhook-signature', signature).set('x-sinch-webhook-signature-timestamp', timestamp).set('x-sinch-webhook-signature-nonce', nonce).set('x-sinch-webhook-signature-algorithm', 'HmacSHA256').send(raw);
    };
    expect((await send({ project_id: 'test-project', app_id: 'test-app', message: { id: 'sinch-in', direction: 'TO_APP', channel_identity: { channel: 'SMS', identity: '15558889999' }, contact_message: { text_message: { text: 'Sinch reply' } } } })).status).toBe(200);
    expect((await send({ project_id: 'test-project', app_id: 'test-app', contact_create_notification: {} })).status).toBe(200); expect(await prisma.inboundMessage.count()).toBe(1);
  });
  it('uses HttpOnly seven-day sessions and disables public registration', async () => {
    const expired = jwt.sign({ userId: 'none' }, config.jwtSecret, { expiresIn: -1 }); expect((await request(app).get('/api/notifications').set('Authorization', `Bearer ${expired}`)).status).toBe(401);
    expect((await request(app).post('/api/auth/register').send({ email: 'new@example.com', password: 'some-password' })).status).toBe(403);
    const response = await request(app).post('/api/auth/login').send({ email: 'admin@example.com', password: 'admin123' }); expect(response.headers['set-cookie'][0]).toContain('HttpOnly');
    const payload = jwt.decode(response.body.data.token) as { exp: number; iat: number }; expect(payload.exp - payload.iat).toBe(7 * 86400);
  });
});
describe('Campaign lifecycle', () => {
  async function campaign() { const client = await person(), template = await prisma.template.create({ data: { name: 'Test template', category: 'NOTIFICATION', content: 'Hi {{firstName}}' } }); return prisma.campaign.create({ data: { name: 'Reliability campaign', templateId: template.id, audience: 'MANUAL', manualRecipientIds: [client.id] } }); }
  it('claims concurrent sends once', async () => {
    const record = await campaign(), results = await Promise.allSettled([startCampaign(record.id), startCampaign(record.id)]);
    expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1); expect(await prisma.message.count()).toBe(1); expect((await prisma.message.findFirst())?.content).toBe('Hi Jane');
  });
  it('cancels pending jobs without sending', async () => {
    const record = await campaign(); await startCampaign(record.id); expect((await request(app).post(`/api/campaigns/${record.id}/cancel`).set(await authHeader())).status).toBe(200);
    const message = await prisma.message.findFirstOrThrow(); await processMessage(job(message.id)); expect(sendSMS).not.toHaveBeenCalled(); expect((await prisma.campaign.findUnique({ where: { id: record.id } }))?.status).toBe('CANCELLED');
  });
  it('emits one dispatch summary and schedules recurrence', async () => {
    const record = await campaign(); await prisma.campaign.update({ where: { id: record.id }, data: { recurrence: 'DAILY' } }); await startCampaign(record.id); await prisma.message.updateMany({ data: { status: 'SENT' } });
    await finishCampaign(record.id); await finishCampaign(record.id); const updated = await prisma.campaign.findUniqueOrThrow({ where: { id: record.id } });
    expect(updated.status).toBe('SCHEDULED'); expect(updated.scheduleTime!.getTime()).toBeGreaterThan(Date.now()); expect(await prisma.notification.count()).toBe(1);
  });
});


describe('Real queue with stubbed SMS adapter', () => {
  it.skipIf(!process.env.TEST_REDIS_URL)('dispatches a durable pending row through Redis without real SMS', async () => {
    const message = await pending();
    vi.mocked(sendSMS).mockResolvedValue({ success: true, sid: 'SMqueue', status: 'queued' });
    const stop = startMessageWorkers();
    try {
      await vi.waitFor(async () => { expect((await prisma.message.findUnique({ where: { id: message.id } }))?.status).toBe('SENT'); }, { timeout: 10000 });
      expect(sendSMS).toHaveBeenCalledTimes(1);
    } finally { await stop(); }
  });
});


it('reports real dashboard totals using the frontend response shape', async () => {
  await pending({ status: 'DELIVERED' });
  const response = await request(app).get('/api/dashboard/stats').set(await authHeader());
  expect(response.body.data).toMatchObject({ totalClients: 1, optedInClients: 1, totalMessages: 1, sentMessages: 1, deliveredMessages: 1 });
});
it('protects cookie-authenticated writes against cross-origin requests', async () => {
  const agent = request.agent(app);
  await agent.post('/api/auth/login').send({ email: 'admin@example.com', password: 'admin123' });
  expect((await agent.get('/api/notifications')).status).toBe(200);
  expect((await agent.patch('/api/notifications/read-all')).status).toBe(403);
  expect((await agent.patch('/api/notifications/read-all').set('Origin', config.frontendUrl)).status).toBe(200);
});


it('rejects live sending in local-only mode without creating synthetic messages', async () => {
  const client = await person(); config.smsSendingEnabled = false;
  try {
    const response = await request(app).post('/api/messages/send-now').set(await authHeader()).set('Idempotency-Key', 'local-only-request-key').send({ clientIds: [client.id], content: 'Local check' });
    expect(response.status).toBe(503); expect(await prisma.message.count()).toBe(0); expect(sendSMS).not.toHaveBeenCalled();
    expect((await request(app).get('/api/messages/sending-status').set(await authHeader())).body.data.enabled).toBe(false);
  } finally { config.smsSendingEnabled = true; }
});

it('validates a signed Twilio callback against the actual HTTPS endpoint and preserves HELP', async () => {
  const body = { AccountSid: config.twilioAccountSid, MessageSid: 'SMsigned-help', From: '+15558889999', Body: 'HELP' };
  const signature = twilio.getExpectedTwilioSignature(config.twilioWebhookAuthToken, `${config.publicApiUrl}/webhooks/twilio/inbound`, body);
  const response = await request(app).post('/api/webhooks/twilio/inbound').set('X-Twilio-Signature', signature).type('form').send(body);
  expect(response.status).toBe(200); expect(response.text).toContain('Reply STOP to opt out'); expect(await prisma.inboundMessage.count()).toBe(1);
});
