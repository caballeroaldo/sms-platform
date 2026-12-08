import { canMessage, campaignConsent } from '../services/consent.js';
import { Queue, Worker, type Job } from 'bullmq';
import prisma from '../prisma/client.js';
import config from '../config/index.js';
import { sendSMS } from '../services/sms.js';
import { startCampaign, finishCampaign } from '../services/campaigns.js';
import { publishNotification } from '../services/notifications.js';

type MessageJob = { messageId: string };

export async function failMessage(id: string, reason: string) {
  await prisma.$transaction(async tx => {
    const claimed = await tx.message.updateMany({ where: { id, status: { in: ['PENDING', 'QUEUED'] } }, data: { status: 'FAILED', errorMessage: reason } });
    if (!claimed.count) return;
    const message = await tx.message.findUniqueOrThrow({ where: { id }, include: { client: true } });
    await publishNotification(tx, `message-failed:${id}`, 'failure', `Message to ${message.client.firstName} ${message.client.lastName} failed: ${reason}`, `/messages?client=${encodeURIComponent(message.clientId)}`);
  });
}

export async function processMessage(job: Pick<Job<MessageJob>, 'data' | 'attemptsMade' | 'opts'>) {
  const id = job.data.messageId;
  const message = await prisma.message.findUnique({ where: { id }, include: { client: true, campaign: { include: { template: true } } } });
  if (!message || message.status !== 'PENDING') return;
  if (message.scheduledAt && message.scheduledAt > new Date()) throw new Error('Message is not due yet');
  if ((!canMessage(message.client, message.requiredConsentType) || !canMessage(message.client, campaignConsent(message.campaign?.template?.category))) || message.campaign?.status === 'CANCELLED') {
    await failMessage(id, message.campaign?.status === 'CANCELLED' ? 'Campaign cancelled' : 'SMS or campaign permission missing or revoked');
    if (message.campaignId) await finishCampaign(message.campaignId);
    return;
  }
  const claimed = await prisma.message.updateMany({ where: { id, status: 'PENDING', dispatchStartedAt: null }, data: { status: 'QUEUED', dispatchStartedAt: new Date(), retryCount: job.attemptsMade } });
  if (!claimed.count) return;
  const result = await sendSMS(message.client.phone, message.content, (message.provider || config.smsProvider) as 'twilio' | 'sinch', id);
  if (result.success && result.sid) {
    // A callback may have already applied a later status; never regress it.
    await prisma.message.updateMany({ where: { id, status: 'QUEUED' }, data: { status: 'SENT', twilioSid: result.sid, sentAt: new Date(), errorMessage: null } });
  } else if (result.retryable && job.attemptsMade + 1 < (job.opts.attempts || 3)) {
    await prisma.message.update({ where: { id }, data: { status: 'PENDING', dispatchStartedAt: null, retryCount: job.attemptsMade + 1 } });
    throw new Error(result.error || 'Provider temporarily rejected the request');
  } else {
    await failMessage(id, `${result.error || 'SMS failed'}${result.uncertain ? ' (outcome unknown; check provider before resending)' : ''}`);
  }
  if (message.campaignId) await finishCampaign(message.campaignId);
}

// No Redis connections, workers, timers or sends occur when routes/tests import
// modules. Only the executable entry point calls this factory.
export function startMessageWorkers() {
  const url = new URL(config.redisUrl);
  const connection = { host: url.hostname, port: Number(url.port) || 6379, username: decodeURIComponent(url.username) || undefined, password: decodeURIComponent(url.password) || undefined, db: Number(url.pathname.slice(1)) || 0, ...(url.protocol === 'rediss:' ? { tls: {} } : {}), maxRetriesPerRequest: null };
  const queue = new Queue<MessageJob>('message-queue-v2', { connection });
  const worker = new Worker<MessageJob>('message-queue-v2', processMessage, { connection, concurrency: 5, limiter: { max: 10, duration: 1000 } });
  worker.on('error', error => console.error('SMS worker error:', error.message));
  worker.on('failed', (job, error) => console.error(`SMS job ${job?.id} failed:`, error.message));
  let running = false;
  async function reconcile() {
    if (running) return;
    running = true;
    try {
      const now = new Date();
      const due = await prisma.message.findMany({ where: { status: 'PENDING', OR: [{ scheduledAt: null }, { scheduledAt: { lte: now } }] }, take: 100, orderBy: { createdAt: 'asc' } });
      for (const message of due) {
        const existing = await queue.getJob(message.id);
        if (existing && await existing.getState() === 'failed') await existing.retry();
        else await queue.add('send', { messageId: message.id }, { jobId: message.id, attempts: 3, backoff: { type: 'exponential', delay: 5000 }, removeOnComplete: { age: 86400 }, removeOnFail: false });
      }
      // Never resend a job whose provider outcome may be unknown after a crash.
      const abandoned = await prisma.message.findMany({ where: { status: 'QUEUED', dispatchStartedAt: { lt: new Date(Date.now() - 5 * 60_000) } } });
      for (const message of abandoned) await failMessage(message.id, 'Worker interrupted; delivery outcome unknown. Check provider before resending.');
      const campaigns = await prisma.campaign.findMany({ where: { OR: [{ status: 'RUNNING' }, { status: 'SCHEDULED', armed: true, scheduleTime: { lte: now } }] } });
      for (const campaign of campaigns) {
        if (campaign.status === 'RUNNING') await finishCampaign(campaign.id);
        else {
          try { await startCampaign(campaign.id); }
          catch (error) {
            // Retain an actionable error without a notification every poll.
            await prisma.$transaction(async tx => {
              await publishNotification(tx, `campaign-start:${campaign.id}:${campaign.scheduleTime?.toISOString()}`, 'failure', `${campaign.name}: ${error instanceof Error ? error.message : 'Could not start'}`, '/campaigns');
            });
          }
        }
      }
    } finally { running = false; }
  }
  const tick = () => { void reconcile().catch(error => console.error('SMS reconciliation failed:', error.message)); };
  const timer = setInterval(tick, 10_000);
  tick();
  return async () => { clearInterval(timer); await worker.close(); await queue.close(); };
}
