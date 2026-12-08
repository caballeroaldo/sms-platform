import { campaignConsent, consentWhere } from './consent.js';
import { randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import prisma from '../prisma/client.js';
import config from '../config/index.js';
import { buildAudienceWhere } from '../utils/audience.js';
import { publishNotification } from './notifications.js';

export function renderMessage(content: string, client: { firstName: string; lastName: string; phone: string; email: string | null }) {
  const variables: Record<string, string> = { firstName: client.firstName, lastName: client.lastName, name: `${client.firstName} ${client.lastName}`.trim(), phone: client.phone, email: client.email || '' };
  return content.replace(/\{\{\s*(\w+)\s*\}\}/g, (_match, key: string) => {
    if (!Object.hasOwn(variables, key) || !variables[key]) throw new Error(`Missing template value: ${key}. Supply literal appointment/date details in the template before sending.`);
    return variables[key];
  });
}

// UTC calendar recurrence, clamped to the last valid day for month/year steps.
export function nextOccurrence(from: Date, recurrence: string, now = new Date()) {
  if (recurrence === 'NONE') return null;
  let next = new Date(from);
  do {
    if (recurrence === 'DAILY' || recurrence === 'WEEKLY') next.setUTCDate(next.getUTCDate() + (recurrence === 'DAILY' ? 1 : 7));
    else {
      const day = from.getUTCDate();
      next.setUTCDate(1);
      if (recurrence === 'MONTHLY') next.setUTCMonth(next.getUTCMonth() + 1);
      else if (recurrence === 'YEARLY') next.setUTCFullYear(next.getUTCFullYear() + 1);
      else throw new Error('Unsupported recurrence');
      const lastDay = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate();
      next.setUTCDate(Math.min(day, lastDay));
    }
  } while (next <= now);
  return next;
}

export async function startCampaign(id: string) {
  if (!config.smsSendingEnabled) throw new Error('Live SMS sending is disabled while this app runs locally');
  return prisma.$transaction(async tx => {
    const campaign = await tx.campaign.findUnique({ where: { id }, include: { template: true } });
    if (!campaign) throw new Error('Campaign not found');
    if (!['DRAFT', 'SCHEDULED'].includes(campaign.status)) throw new Error('Only draft or scheduled campaigns can be sent');
    if (!campaign.template) throw new Error('Campaign has no template');
    if (campaign.audience === 'MANUAL' && !campaign.manualRecipientIds.length) throw new Error('Manual audience requires recipients');
    const clients = await tx.client.findMany({ where: { AND: [buildAudienceWhere(campaign.audience, campaign.manualRecipientIds), consentWhere(campaignConsent(campaign.template.category))] } });
    if (!clients.length) throw new Error('No eligible recipients');
    const runKey = randomUUID();
    const data = clients.map(client => ({ clientId: client.id, campaignId: id, content: renderMessage(campaign.template!.content, client), provider: config.smsProvider,
      requiredConsentType: campaignConsent(campaign.template!.category), requestKey: `${runKey}:${client.id}`, status: 'PENDING' as const, scheduledAt: campaign.scheduleTime }));
    await tx.campaign.update({ where: { id }, data: { status: 'RUNNING', armed: true, recurrenceAnchor: campaign.recurrenceAnchor || campaign.scheduleTime || new Date() } });
    await tx.message.createMany({ data });
    return { campaignId: id, recipientCount: clients.length, queued: clients.length };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

export async function finishCampaign(id: string) {
  await prisma.$transaction(async tx => {
    const campaign = await tx.campaign.findUnique({ where: { id } });
    if (!campaign || campaign.status !== 'RUNNING') return;
    if (await tx.message.count({ where: { campaignId: id, status: { in: ['PENDING', 'QUEUED'] } } })) return;
    const latest = await tx.message.findFirst({ where: { campaignId: id }, orderBy: { createdAt: 'desc' } });
    if (!latest) return;
    const next = nextOccurrence(campaign.recurrenceAnchor || campaign.scheduleTime || campaign.createdAt, campaign.recurrence || 'NONE');
    const claimed = await tx.campaign.updateMany({ where: { id, status: 'RUNNING' }, data: { status: next ? 'SCHEDULED' : 'COMPLETED', scheduleTime: next || campaign.scheduleTime } });
    if (claimed.count) {
      const failed = await tx.message.count({ where: { campaignId: id, status: 'FAILED' } });
      await publishNotification(tx, `campaign:${id}:${latest.id}`, 'campaign', `${campaign.name}: dispatch finished${failed ? ' with failures — review messages' : ''}`, '/campaigns');
    }
  });
}
