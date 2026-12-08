/**
 * SMS Platform - Campaign Routes
 */

import { consentWhere, campaignConsent } from '../services/consent.js';
import { buildAudienceWhere } from '../utils/audience.js';
import { Router, Request, Response } from 'express';
import prisma from '../prisma/client.js';
import { authenticate, authorize } from '../middleware/index.js';
import { CreateCampaignInput, UpdateCampaignInput } from '../types/index.js';
import { AudienceType } from '@prisma/client';
import { startCampaign } from '../services/campaigns.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validateRequest } from '../utils/validateRequest.js';
import { formatResponse } from '../utils/formatResponse.js';
import { schemas } from '../utils/validateRequest.js';

const router = Router();

router.use(authenticate);

router.get('/', asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as Record<string, string | string[] | undefined>;
  const page = Math.max(1, parseInt(String(query.page || '1'), 10));
  const limit = Math.min(50, Math.max(1, parseInt(String(query.limit || '20'), 10)));
  const skip = (page - 1) * limit;

  const where: Record<string, unknown> = {};
  const status = query.status;
  if (status && !Array.isArray(status)) where.status = status;

  const [campaigns, total] = await Promise.all([
    prisma.campaign.findMany({
      where, skip, take: limit, orderBy: { createdAt: 'desc' },
      include: { template: { select: { id: true, name: true, category: true, content: true } } },
    }),
    prisma.campaign.count({ where }),
  ]);

  return formatResponse.success(res, {
    campaigns: await Promise.all(campaigns.map(async campaign => {
      const groups = await prisma.message.groupBy({ by: ['status'], where: { campaignId: campaign.id }, _count: { id: true } });
      return { ...campaign, stats: Object.fromEntries(groups.map(group => [group.status, group._count.id])) };
    })),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) }
  });
}));

router.post(
  '/',
  authenticate,
  validateRequest(schemas.createCampaign),
  asyncHandler(async (req: Request, res: Response) => {
    const input = req.body as CreateCampaignInput;

    // Additional validation that cannot be expressed in the schema (conditional)
    const audience: AudienceType = input.audience ?? 'ALL';
    if (audience === 'MANUAL') {
      const manualIds = input.manualRecipientIds ?? [];
      if (!Array.isArray(manualIds) || manualIds.length === 0) {
        return formatResponse.error(res, 'Manual audience requires at least one recipient', 400);
      }
    }

    const campaign = await prisma.campaign.create({
      data: {
        name: input.name,
        description: input.description,
        templateId: input.templateId,
        scheduleTime: input.scheduleTime,
        recurrence: input.recurrence,
        audience,
        manualRecipientIds: audience === 'MANUAL' ? input.manualRecipientIds! : [],
        status: input.scheduleTime ? 'SCHEDULED' : 'DRAFT',
      },
      include: { template: true },
    });
    await prisma.auditLog.create({ data: { userId: req.user!.id, actor: req.user!.email, action: 'campaign_created', details: { campaignId: campaign.id, audience }, ipAddress: req.ip } });
    return formatResponse.success(res, campaign, 201);
  })
);

router.get('/:id/recipients', asyncHandler(async (req, res) => {
  const campaign = await prisma.campaign.findUnique({ where: { id: req.params.id as string }, include: { template: true } });
  if (!campaign) return formatResponse.notFound(res, 'Campaign not found');
  const count = campaign.audience === 'MANUAL' && !campaign.manualRecipientIds.length ? 0 : await prisma.client.count({ where: { AND: [buildAudienceWhere(campaign.audience, campaign.manualRecipientIds), consentWhere(campaignConsent(campaign.template?.category))] } });
  return formatResponse.success(res, { count });
}));

router.get('/:id', asyncHandler(async (req: Request, res: Response) => {
  const id = (req.params as Record<string, string>).id;
  const campaign = await prisma.campaign.findUnique({
    where: { id },
    include: { template: true, messages: { take: 50, orderBy: { createdAt: 'desc' }, include: { client: { select: { id: true, firstName: true, lastName: true, phone: true } } } } },
  });
  if (!campaign) {
    return formatResponse.notFound(res, 'Campaign not found');
  }
  const stats = await prisma.message.groupBy({ by: ['status'], where: { campaignId: id }, _count: { id: true } });
  const statsMap: Record<string, number> = {};
  for (const s of stats) statsMap[s.status] = s._count.id || 0;
  return formatResponse.success(res, { ...campaign, stats: statsMap });
}));

router.put(
  '/:id',
  authenticate,
  validateRequest(schemas.updateCampaign),
  asyncHandler(async (req: Request, res: Response) => {
    const id = (req.params as Record<string, string>).id;
    const input = req.body as UpdateCampaignInput;

    const existing = await prisma.campaign.findUnique({ where: { id } });
    if (!existing) {
      return formatResponse.notFound(res, 'Campaign not found');
    }
    if (!['DRAFT', 'SCHEDULED'].includes(existing.status)) {
      return formatResponse.error(res, 'Cannot update a running or completed campaign', 400);
    }
    // Additional validation that cannot be expressed in the schema (conditional)
    const nextAudience: AudienceType = input.audience ?? existing.audience;
    if (nextAudience === 'MANUAL') {
      const manualIds = input.manualRecipientIds ?? existing.manualRecipientIds;
      if (!Array.isArray(manualIds) || manualIds.length === 0) {
        return formatResponse.error(res, 'Manual audience requires at least one recipient', 400);
      }
    }

    const campaign = await prisma.campaign.update({
      where: { id },
      data: {
        name: input.name ?? existing.name,
        description: input.description ?? existing.description,
        templateId: input.templateId === undefined ? existing.templateId : input.templateId,
        scheduleTime: input.scheduleTime === undefined ? existing.scheduleTime : input.scheduleTime,
        recurrence: input.recurrence ?? existing.recurrence,
        recurrenceAnchor: input.scheduleTime === undefined ? existing.recurrenceAnchor : input.scheduleTime,
        status: input.scheduleTime === null ? 'DRAFT' : (input.scheduleTime ? 'SCHEDULED' : existing.status),
        audience: nextAudience,
        manualRecipientIds: input.manualRecipientIds ?? existing.manualRecipientIds ?? [],
      },
      include: { template: true },
    });
    await prisma.auditLog.create({ data: { userId: req.user!.id, actor: req.user!.email, action: 'campaign_updated', details: JSON.parse(JSON.stringify({ campaignId: id, changes: input })), ipAddress: req.ip } });
    return formatResponse.success(res, campaign);
  })
);

router.delete(
  '/:id',
  authenticate,
  authorize('ADMIN'),
  asyncHandler(async (req: Request, res: Response) => {
    const id = (req.params as Record<string, string>).id;
    const campaign = await prisma.campaign.findUnique({ where: { id } });
    if (!campaign) {
      return formatResponse.notFound(res, 'Campaign not found');
    }
    if (campaign.status === 'RUNNING') {
      return formatResponse.error(res, 'Cancel the campaign first', 400);
    }
    await prisma.message.deleteMany({ where: { campaignId: id } });
    await prisma.campaign.delete({ where: { id } });
    await prisma.auditLog.create({ data: { userId: req.user!.id, actor: req.user!.email, action: 'campaign_deleted', details: { campaignId: id }, ipAddress: req.ip } });
    return formatResponse.success(res, { message: 'Campaign deleted' });
  })
);

router.post('/:id/cancel', asyncHandler(async (req, res) => {
  const id = String(req.params.id);
  await prisma.$transaction(async tx => {
    await tx.campaign.update({ where: { id }, data: { status: 'CANCELLED', armed: false } });
    await tx.message.updateMany({ where: { campaignId: id, status: 'PENDING' }, data: { status: 'FAILED', errorMessage: 'Campaign cancelled before dispatch' } });
  });
  return formatResponse.success(res, { message: 'Campaign cancelled. Already submitted messages cannot be recalled.' });
}));

router.post(
  '/:id/send',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    try {
      return formatResponse.success(res, await startCampaign(String(req.params.id)), 202);
    } catch (error) {
      return formatResponse.error(res, error instanceof Error ? error.message : 'Campaign dispatch failed', 409);
    }
  })
);

export default router;