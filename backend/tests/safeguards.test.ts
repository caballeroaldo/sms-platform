import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('../src/services/sms.js', () => ({ sendSMS: vi.fn() }));
import { request, app, authHeader } from './setup.js';
import prisma from '../src/prisma/client.js';
import { sendSMS } from '../src/services/sms.js';
import { processMessage } from '../src/workers/messageWorker.js';
import { receiveInbound } from '../src/services/webhooks.js';
import { tokenHash } from '../src/services/accountSecurity.js';
import config from '../src/config/index.js';
import bcrypt from 'bcrypt';

beforeEach(async () => {
  vi.mocked(sendSMS).mockReset();
  await prisma.notificationReceipt.deleteMany(); await prisma.notification.deleteMany();
  await prisma.message.deleteMany(); await prisma.inboundMessage.deleteMany(); await prisma.campaign.deleteMany(); await prisma.template.deleteMany();
  await prisma.consent.deleteMany(); await prisma.client.deleteMany(); await prisma.webhookEvent.deleteMany();
  await prisma.authThrottle.deleteMany();
  await prisma.auditLog.deleteMany({ where: { action: 'message_request' } });
  await prisma.user.deleteMany({ where: { email: { endsWith: '@safeguards.test' } } });
});
afterEach(async () => { await prisma.authThrottle.deleteMany(); });
const person = () => prisma.client.create({ data: { firstName: 'Consent', lastName: 'Test', phone: '+15559990101' } });
async function record(id: string, consentType = 'SMS', status = 'GRANTED', extras = {}) {
  return request(app).post(`/api/clients/${id}/consents`).set(await authHeader()).send({ consentType, status, source: 'written', evidence: 'Signed record reviewed by operator.', collectedAt: new Date().toISOString(), confirmed: true, ...extras });
}
const job = (id: string) => ({ data: { messageId: id }, attemptsMade: 0, opts: { attempts: 3 } });
async function staff() { return prisma.user.create({ data: { email: 'staff@safeguards.test', passwordHash: await bcrypt.hash('Original-pass-123', 4), role: 'USER' } }); }
async function login(email: string, password = 'Original-pass-123') { return request(app).post('/api/auth/login').send({ email, password }); }
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

describe('Consent enforcement and history', () => {
  it('blocks unrecorded consent at queue, schedule and dispatch time', async () => {
    const client = await person(), auth = await authHeader();
    const send = await request(app).post('/api/messages/send-now').set(auth).set('Idempotency-Key', 'missing-permission-123').send({ clientIds: [client.id], content: 'Test' });
    expect(send.status).toBeGreaterThanOrEqual(400);
    expect((await request(app).post('/api/messages/schedule').set(auth).send({ clientId: client.id, content: 'Test', scheduledAt: new Date(Date.now() + 3600000).toISOString() })).status).toBe(400);
    expect(await prisma.message.count()).toBe(0);
    const message = await prisma.message.create({ data: { clientId: client.id, content: 'Never send' } });
    await processMessage(job(message.id)); expect(sendSMS).not.toHaveBeenCalled();
    expect((await prisma.message.findUnique({ where: { id: message.id } }))?.status).toBe('FAILED');
  });
  it('requires evidence and confirmation and preserves operator history', async () => {
    const client = await person();
    expect((await record(client.id, 'SMS', 'GRANTED', { confirmed: false })).status).toBe(400);
    expect((await record(client.id, 'SMS', 'GRANTED', { evidence: 'short' })).status).toBe(400);
    expect((await record(client.id, 'MARKETING')).status).toBe(409);
    expect((await record(client.id)).status).toBe(201);
    const history = await request(app).get(`/api/clients/${client.id}/consents`).set(await authHeader());
    expect(history.body.data.client.smsConsentStatus).toBe('GRANTED');
    expect(history.body.data.history[0]).toMatchObject({ status: 'GRANTED', source: 'written', phone: client.phone, recordedBy: 'admin@example.com' });
  });
  it('requires separate marketing permission for audience previews, campaign and direct sends', async () => {
    const client = await person(); await record(client.id);
    const template = await prisma.template.create({ data: { name: 'Marketing check', category: 'MARKETING', content: 'Offer' } });
    const campaign = await prisma.campaign.create({ data: { name: 'Campaign', templateId: template.id, audience: 'ALL', manualRecipientIds: [] } });
    const auth = await authHeader();
    const send = () => request(app).post('/api/messages/send-now').set(auth).set('Idempotency-Key', 'purpose-request-123').send({ clientIds: [client.id], content: 'Offer', consentType: 'MARKETING' });
    expect((await send()).status).toBeGreaterThanOrEqual(400);
    expect((await request(app).get(`/api/campaigns/${campaign.id}/recipients`).set(auth)).body.data.count).toBe(0);
    expect((await request(app).post(`/api/campaigns/${campaign.id}/send`).set(auth)).status).toBeGreaterThanOrEqual(400);
    await record(client.id, 'MARKETING'); expect((await send()).status).toBe(202);
    expect((await request(app).get(`/api/campaigns/${campaign.id}/recipients`).set(auth)).body.data.count).toBe(1);
    expect((await request(app).post(`/api/campaigns/${campaign.id}/send`).set(auth)).status).toBe(202);
    expect((await prisma.message.findFirst())?.requiredConsentType).toBe('MARKETING');
  });
  it('revokes all purposes on STOP, cancels pending sends, and START restores only SMS', async () => {
    const client = await person(); await record(client.id); await record(client.id, 'MARKETING');
    const message = await prisma.message.create({ data: { clientId: client.id, content: 'Pending', requiredConsentType: 'MARKETING' } });
    await receiveInbound('twilio', 'stop-1', client.phone, 'STOP');
    expect(await prisma.client.findUnique({ where: { id: client.id } })).toMatchObject({ optedOut: true, smsConsentStatus: 'REVOKED', marketingConsentStatus: 'REVOKED' });
    expect((await prisma.message.findUnique({ where: { id: message.id } }))?.status).toBe('FAILED');
    await receiveInbound('twilio', 'start-1', client.phone, 'START');
    expect(await prisma.client.findUnique({ where: { id: client.id } })).toMatchObject({ optedOut: false, smsConsentStatus: 'GRANTED', marketingConsentStatus: 'REVOKED' });
    expect((await record(client.id, 'MARKETING', 'GRANTED', { collectedAt: '2020-01-01T00:00:00Z' })).status).toBe(409);
  });
  it('does not transfer permission to a changed phone number or accept injected consent fields', async () => {
    const client = await person(); await record(client.id); await record(client.id, 'MARKETING');
    const message = await prisma.message.create({ data: { clientId: client.id, content: 'Old number' } });
    const response = await request(app).put(`/api/clients/${client.id}`).set(await authHeader()).send({ phone: '+15559990102', smsConsentStatus: 'GRANTED' });
    expect(response.status).toBe(200); expect(response.body.data.smsConsentStatus).toBe('UNKNOWN'); expect(response.body.data.marketingConsentStatus).toBe('UNKNOWN');
    expect((await prisma.message.findUnique({ where: { id: message.id } }))?.status).toBe('FAILED');
    expect(await prisma.consent.count({ where: { clientId: client.id, source: 'phone_changed' } })).toBe(4);
  });
});

describe('Account safeguards', () => {
  it('revokes only the current session on logout and all sessions on logout-all', async () => {
    const user = await staff(); const first = await login(user.email), second = await login(user.email);
    const firstAuth = bearer(first.body.data.token), secondAuth = bearer(second.body.data.token);
    expect((await request(app).post('/api/auth/logout').set(firstAuth)).status).toBe(200);
    expect((await request(app).get('/api/auth/me').set(firstAuth)).status).toBe(401);
    expect((await request(app).get('/api/auth/me').set(secondAuth)).status).toBe(200);
    expect((await request(app).post('/api/auth/logout-all').set(secondAuth)).status).toBe(200);
    expect((await request(app).get('/api/auth/me').set(secondAuth)).status).toBe(401);
  });
  it('requires the current password and invalidates sessions after a password change', async () => {
    const user = await staff(), session = await login(user.email), auth = bearer(session.body.data.token);
    const change = (currentPassword: string, newPassword: string) => request(app).post('/api/auth/change-password').set(auth).send({ currentPassword, newPassword });
    expect((await change('wrong', 'Replacement-pass-123')).status).toBe(400);
    expect((await change('Original-pass-123', 'short')).status).toBe(400);
    expect((await change('Original-pass-123', 'Replacement-pass-123')).status).toBe(200);
    expect((await request(app).get('/api/auth/me').set(auth)).status).toBe(401);
    expect((await login(user.email)).status).toBe(401); expect((await login(user.email, 'Replacement-pass-123')).status).toBe(200);
  });
  it('keeps the admin session when creating staff and denies staff administration', async () => {
    const auth = await authHeader();
    const created = await request(app).post('/api/auth/users').set(auth).send({ email: 'created@safeguards.test', password: 'Long-staff-password-123', role: 'ADMIN' });
    expect(created.status).toBe(201); expect(created.body.data.user.role).toBe('USER'); expect(created.headers['set-cookie']).toBeUndefined();
    expect((await request(app).get('/api/auth/me').set(auth)).body.data.role).toBe('ADMIN');
    const session = await login('created@safeguards.test', 'Long-staff-password-123');
    expect((await request(app).get('/api/auth/users').set(bearer(session.body.data.token))).status).toBe(403);
  });
  it('disables staff, revokes sessions, and protects administrator accounts', async () => {
    const user = await staff(), session = await login(user.email), auth = await authHeader();
    expect((await request(app).patch(`/api/auth/users/${user.id}`).set(auth).send({ disabled: true, currentPassword: 'admin123' })).status).toBe(200);
    expect((await request(app).get('/api/auth/me').set(bearer(session.body.data.token))).status).toBe(401); expect((await login(user.email)).status).toBe(401);
    const admin = await prisma.user.findUniqueOrThrow({ where: { email: 'admin@example.com' } });
    expect((await request(app).patch(`/api/auth/users/${admin.id}`).set(auth).send({ disabled: true, currentPassword: 'admin123' })).status).toBe(400);
  });
  it('stores hashed, single-use recovery tokens and revokes sessions', async () => {
    const user = await staff(), session = await login(user.email), auth = await authHeader();
    const response = await request(app).post(`/api/auth/users/${user.id}/recovery`).set(auth).send({ currentPassword: 'admin123' });
    expect(response.status).toBe(200); const token = new URLSearchParams(new URL(response.body.data.url).hash.slice(1)).get('token')!;
    const row = await prisma.passwordReset.findFirstOrThrow({ where: { userId: user.id } }); expect(row.tokenHash).toBe(tokenHash(token)); expect(row.tokenHash).not.toBe(token);
    const reset = () => request(app).post('/api/auth/reset-password').send({ token, newPassword: 'Recovered-pass-123' });
    expect((await reset()).status).toBe(200); expect((await reset()).status).toBe(400);
    expect((await request(app).get('/api/auth/me').set(bearer(session.body.data.token))).status).toBe(401);
    expect((await login(user.email, 'Recovered-pass-123')).status).toBe(200);
  });
  it('rejects expired recovery links and requires admin reauthentication', async () => {
    const user = await staff(), auth = await authHeader();
    expect((await request(app).post(`/api/auth/users/${user.id}/recovery`).set(auth).send({ currentPassword: 'wrong' })).status).toBe(400);
    const token = 'a'.repeat(43); await prisma.passwordReset.create({ data: { userId: user.id, tokenHash: tokenHash(token), expiresAt: new Date(Date.now() - 1000) } });
    expect((await request(app).post('/api/auth/reset-password').send({ token, newPassword: 'Recovered-pass-123' })).status).toBe(400);
  });
  it('enforces persistent account login limits and returns Retry-After', async () => {
    const email = 'limited@safeguards.test', window = Math.floor(Date.now() / 900000);
    await prisma.authThrottle.create({ data: { key: `login:${tokenHash(`account:${email}`)}:${window}`, attempts: config.loginAttemptLimit, expiresAt: new Date((window + 1) * 900000) } });
    const result = await login(email); expect(result.status).toBe(429); expect(Number(result.headers['retry-after'])).toBeGreaterThan(0);
  });
});


describe('Additional safeguard boundaries', () => {
  it('keeps local sends disabled even when permission has been recorded', async () => {
    const client = await person(); await record(client.id); const auth = await authHeader();
    const previous = config.smsSendingEnabled; config.smsSendingEnabled = false;
    try {
      const result = await request(app).post('/api/messages/send-now').set(auth).set('Idempotency-Key', 'local-stays-local-123').send({ clientIds: [client.id], content: 'Local check' });
      expect(result.status).toBe(503); expect(await prisma.message.count()).toBe(0); expect(sendSMS).not.toHaveBeenCalled();
    } finally { config.smsSendingEnabled = previous; }
  });
  it('keeps a queued marketing message protected after its template category changes', async () => {
    const client = await person(); await record(client.id);
    const template = await prisma.template.create({ data: { name: 'Changed category', category: 'NOTIFICATION', content: 'Former offer' } });
    const campaign = await prisma.campaign.create({ data: { name: 'Protected purpose', templateId: template.id, status: 'RUNNING', manualRecipientIds: [] } });
    const message = await prisma.message.create({ data: { clientId: client.id, campaignId: campaign.id, content: 'Offer', requiredConsentType: 'MARKETING' } });
    await processMessage(job(message.id)); expect(sendSMS).not.toHaveBeenCalled();
    expect((await prisma.message.findUnique({ where: { id: message.id } }))?.status).toBe('FAILED');
  });
  it('allows a recovery token to be redeemed only once under concurrent requests', async () => {
    const user = await staff(), token = 'b'.repeat(43);
    await prisma.passwordReset.create({ data: { userId: user.id, tokenHash: tokenHash(token), expiresAt: new Date(Date.now() + 60000) } });
    const reset = () => request(app).post('/api/auth/reset-password').send({ token, newPassword: 'Concurrent-pass-123' });
    const results = await Promise.all([reset(), reset()]);
    expect(results.filter(result => result.status === 200)).toHaveLength(1);
    expect(results.filter(result => result.status === 400)).toHaveLength(1);
  });
  it('rejects cookie mutations without the configured origin and oversized new passwords', async () => {
    const user = await staff(), session = await login(user.email);
    const cookie = session.headers['set-cookie'][0].split(';')[0];
    expect((await request(app).post('/api/auth/logout-all').set('Cookie', cookie)).status).toBe(403);
    const result = await request(app).post('/api/auth/change-password').set(bearer(session.body.data.token)).send({ currentPassword: 'Original-pass-123', newPassword: '界'.repeat(25) });
    expect(result.status).toBe(400); expect(result.body.error).toContain('72 UTF-8 bytes');
  });
});
