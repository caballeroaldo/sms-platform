/**
 * SMS Platform - Message Routes
 * POST /messages/send-now
 * POST /messages/schedule
 * GET /messages
 * GET /messages/conversations  - Aggregate per-client conversation summaries
 * GET /messages/:id
 * GET /messages/client/:clientId  - Get messages for a specific client
 */

import { canMessage } from '../services/consent.js';
import { Router, Request, Response } from 'express';
import { clients as dbClients, messages as dbMessages } from '../db/database.js';
import { authenticate } from '../middleware/index.js';
import { SendBulkMessageInput, ApiResponse, MessageStatus } from '../types/index.js';
import config from '../config/index.js';
import { ConsentType, Prisma } from '@prisma/client';
import { createHash } from 'node:crypto';
import { renderMessage } from '../services/campaigns.js';
import { asyncHandler, RequestError } from '../utils/asyncHandler.js';
import { validateRequest, schemas } from '../utils/validateRequest.js';
import { formatResponse } from '../utils/formatResponse.js';
// Direct prisma client for the conversations aggregate (groupBy + distinct findMany),
// matching the groupBy precedent in routes/campaigns.ts. Read-only here.
import prisma from '../prisma/client.js';

const router = Router();

router.use(authenticate);
router.get('/sending-status', (_req, res) => { res.json({ success: true, data: { enabled: config.smsSendingEnabled, provider: config.smsProvider } }); });

/**
 * POST /messages/send-now
 * Send an SMS immediately to one or more clients
 */
router.post('/send-now', authenticate, validateRequest(schemas.sendBulkMessage), asyncHandler(async (req: Request, res: Response) => {
  if (!config.smsSendingEnabled) return formatResponse.error(res, 'Live SMS sending is disabled while this app runs locally. No messages were sent or queued.', 503);
  const input = req.body as SendBulkMessageInput;
  if (input.campaignId) return formatResponse.error(res, 'Use the campaign send action for campaign messages', 400);
  const purpose = input.consentType || 'SMS';
  if (!Object.values(ConsentType).includes(purpose)) return formatResponse.error(res, 'Invalid message purpose', 400);
  const key = req.header('Idempotency-Key');
  if (!key || !/^[a-zA-Z0-9_-]{16,100}$/.test(key)) return formatResponse.error(res, 'A valid Idempotency-Key header is required', 400);
  const ids = [...new Set(input.clientIds)].sort();
  const hash = createHash('sha256').update(JSON.stringify({ ids, content: input.content, campaignId: input.campaignId || null, purpose })).digest('hex');
  const result = await prisma.$transaction(async tx => {
    const previous = await tx.auditLog.findFirst({ where: { userId: req.user!.id, action: 'message_request', details: { path: ['key'], equals: key } } });
    if (previous) {
      const details = previous.details as { hash: string; result: { queued: number; failed: number; errors: string[] } };
      if (details.hash !== hash) throw new RequestError(409, 'Idempotency key was already used for different message content');
      return details.result;
    }
    const clients = await tx.client.findMany({ where: { id: { in: ids } } });
    const eligible = clients.filter(client => canMessage(client, purpose));
    const errors = ids.filter(id => !eligible.some(client => client.id === id)).map(id => `Client ${id}: missing, opted out, or SMS consent not recorded`);
    if (errors.length) throw new RequestError(400, errors.join('; '));
    // A single serializable transaction makes request replay independent of the
    // provider. No provider calls happen in the HTTP request.
    if (eligible.length) await tx.message.createMany({ data: eligible.map(client => ({ clientId: client.id, content: renderMessage(input.content, client), requiredConsentType: purpose, provider: config.smsProvider, status: 'PENDING', requestKey: `${req.user!.id}:${key}:${client.id}` })) });
    const result = { queued: eligible.length, sent: 0, failed: errors.length, errors };
    await tx.auditLog.create({ data: { userId: req.user!.id, actor: req.user!.email, action: 'message_request', details: { key, hash, result } } });
    return result;
  }, { isolationLevel: 'Serializable' });
  return formatResponse.success(res, result, 202);
}));

/**
 * POST /messages/schedule
 * Schedule a message for future delivery
 */
router.post('/schedule', authenticate, validateRequest(schemas.scheduleMessage), asyncHandler(async (req: Request, res: Response) => {
  if (!config.smsSendingEnabled) return formatResponse.error(res, 'Live SMS sending is disabled while this app runs locally.', 503);
  const { clientId, content, scheduledAt } = req.body;
  const purpose = req.body.consentType || 'SMS';
  if (!Object.values(ConsentType).includes(purpose)) return formatResponse.error(res, 'Invalid message purpose', 400);

  const client = await dbClients.findUnique(clientId);
  if (!client) {
    return formatResponse.notFound(res, 'Client not found');
  }

  if (!canMessage(client, purpose)) {
    return formatResponse.error(res, 'Recorded SMS and purpose-specific permission are required to schedule a message', 400);
  }

  const message = await prisma.message.create({ data: { clientId, content: renderMessage(content, client), status: 'PENDING', requiredConsentType: purpose, scheduledAt: new Date(scheduledAt), provider: config.smsProvider } });

  return formatResponse.success(res, message, 201);
}));

/**
 * GET /messages
 * List messages with pagination and filters
 */
router.get('/', asyncHandler(async (req: Request, res: Response) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
  const direction = req.query.direction;
  if (direction && !['inbound', 'outbound'].includes(String(direction))) return formatResponse.error(res, 'Invalid direction', 400);
  const status = typeof req.query.status === 'string' ? req.query.status : undefined;
  if (status && !Object.values(MessageStatus).includes(status as MessageStatus)) return formatResponse.error(res, 'Invalid status', 400);
  const search = typeof req.query.search === 'string' ? req.query.search : undefined;
  const base: Prisma.MessageWhereInput = {
    ...(typeof req.query.clientId === 'string' ? { clientId: req.query.clientId } : {}),
    ...(search ? { client: { OR: [{ firstName: { contains: search, mode: 'insensitive' } }, { lastName: { contains: search, mode: 'insensitive' } }] } } : {}),
  };
  const outboundWhere = { ...base, ...(status ? { status: status as MessageStatus } : {}), ...(typeof req.query.campaignId === 'string' ? { campaignId: req.query.campaignId } : {}) };
  const inboundWhere: Prisma.InboundMessageWhereInput = { ...(typeof req.query.clientId === 'string' ? { clientId: req.query.clientId } : {}), client: base.client };
  const include = { client: { select: { id: true, firstName: true, lastName: true, phone: true } } };
  const take = page * limit;
  const useOutbound = direction !== 'inbound';
  const useInbound = direction !== 'outbound' && !status && !req.query.campaignId;
  const [outbound, inbound, outCount, inCount] = await Promise.all([
    useOutbound ? prisma.message.findMany({ where: outboundWhere, include, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take }) : [],
    useInbound ? prisma.inboundMessage.findMany({ where: inboundWhere, include, orderBy: [{ receivedAt: 'desc' }, { id: 'desc' }], take }) : [],
    useOutbound ? prisma.message.count({ where: outboundWhere }) : 0,
    useInbound ? prisma.inboundMessage.count({ where: inboundWhere }) : 0,
  ]);
  const messages = [
    ...outbound.map(message => ({ ...message, direction: 'outbound', type: 'outbound' })),
    ...inbound.map(message => ({ ...message, content: message.body, createdAt: message.receivedAt, campaignId: null, status: null, direction: 'inbound', type: 'inbound' })),
  ].sort((a,b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id.localeCompare(a.id)).slice((page - 1) * limit, page * limit);
  const total = outCount + inCount;
  return formatResponse.success(res, { messages, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
}));

/**
 * GET /messages/client/:clientId
 * Get messages for a specific client (for chat/conversation view)
 */
router.get('/client/:clientId', asyncHandler(async (req: Request, res: Response) => {
  const clientId = String(req.params.clientId);

  const outbound = await dbMessages.findByClient(clientId);

  // Also get inbound messages for this client
  const inbound = await dbMessages.findByClientInbound(clientId);

  // Combine and sort by date (inbound uses receivedAt, outbound uses createdAt)
  const outboundWithDate = outbound.map((m: any) => ({
    ...m,
    content: m.content,
    type: 'outbound' as const,
    direction: 'outbound' as const,
    createdAt: m.createdAt
  }));
  const inboundWithDate = inbound.map((m: any) => ({
    ...m,
    // InboundMessage keeps its text in `body`, not `content`; normalize so the
    // frontend's Message.content renders the bubble text (previously `...m`
    // spread `body` alongside an undefined `content` → empty inbound bubbles).
    // Set type so getMessageType routes inbound to the left bubble; carry the
    // Message-shape fields (status/campaignId) the frontend type expects.
    content: m.body,
    type: 'inbound' as const,
    direction: 'inbound' as const,
    status: null,
    campaignId: null,
    createdAt: m.receivedAt
  }));

  const allMessages = [...outboundWithDate, ...inboundWithDate].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );

  return formatResponse.success(res, allMessages);
}));

/**
 * GET /messages/conversations
 * Aggregate a per-client conversation summary: ALL clients, with-message ones
 * first (ordered by most-recent outbound OR inbound message timestamp, desc),
 * zero-message clients after (ordered by createdAt desc) so new chats can be
 * started with anyone. Read-only — no enqueue, no sendSMS — safe in real-Twilio
 * mode.
 *
 * ROUTE ORDER: this route MUST precede `GET /:id` below, which is
 * a single-segment catch-all that would otherwise shadow `/conversations` as
 * `:id = 'conversations'` → 404 "Message not found".
 */
router.get('/conversations', asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as Record<string, string | string[] | undefined>;
  const page = Math.max(1, parseInt(String(query.page || '1'), 10));
  const limit = Math.min(100, Math.max(1, parseInt(String(query.limit || '50'), 10)));
  const search = (query.search as string | undefined)?.trim() || undefined;
  const skip = (page - 1) * limit;

  // Optional client search — mirrors the clients.findMany Prisma `where` in
  // db/database.ts (name/phone/email, insensitive contains).
  const where: any = {};
  if (search) {
    where.OR = [
      { firstName: { contains: search, mode: 'insensitive' } },
      { lastName: { contains: search, mode: 'insensitive' } },
      { phone: { contains: search } },
      { email: { contains: search, mode: 'insensitive' } },
    ];
  }

  // STEP 1: Get the base client list (matching how clients page works)
  const [baseClients, baseTotal] = await Promise.all([
    prisma.client.findMany({
      where,
      orderBy: { updatedAt: 'desc' }, // Match clients page ordering
      select: {
        id: true,
        firstName: true,
        lastName: true,
        phone: true,
        optedOut: true,
        createdAt: true,
      },
    }),
    prisma.client.count({ where }),
  ]);

  if (baseClients.length === 0) {
    // No clients match the filter
    return formatResponse.success(res, {
      conversations: [],
      pagination: { page, limit, total: 0, pages: 1 },
    });
  }

  // STEP 2: Build message lookup maps from BOTH tables (outbound + inbound)
  const [outboundMsgs, inboundMsgs] = await Promise.all([
    prisma.message.findMany({
      where: { clientId: { in: baseClients.map(c => c.id) } },
      select: {
        clientId: true,
        content: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.inboundMessage.findMany({
      where: { clientId: { in: baseClients.map(c => c.id) } },
      select: {
        clientId: true,
        body: true,
        receivedAt: true,
      },
      orderBy: { receivedAt: 'desc' },
    }),
  ]);

  // Build latest message per client (most recent across both tables)
  const latestByClient = new Map<string, { content: string; direction: 'outbound' | 'inbound'; timestamp: string }>();

  // Process outbound messages
  for (const msg of outboundMsgs) {
    const existing = latestByClient.get(msg.clientId);
    if (!existing || msg.createdAt.getTime() > new Date(existing.timestamp).getTime()) {
      latestByClient.set(msg.clientId, {
        content: msg.content,
        direction: 'outbound',
        timestamp: msg.createdAt.toISOString(),
      });
    }
  }

  // Process inbound messages (receivedAt > existing timestamp means more recent)
  for (const msg of inboundMsgs) {
    const existing = latestByClient.get(msg.clientId);
    const outAt = existing ? new Date(existing.timestamp).getTime() : -Infinity;
    const inTime = msg.receivedAt.getTime();
    // Strict `>` matches the summary tie-break (tie → outbound)
    if (inTime > outAt) {
      latestByClient.set(msg.clientId, {
        content: msg.body,
        direction: 'inbound',
        timestamp: msg.receivedAt.toISOString(),
      });
    }
  }

  // STEP 3: Split clients into with-message and zero-message
  const withMsgClients = baseClients.filter(c => latestByClient.has(c.id));
  const withoutMsgClients = baseClients.filter(c => !latestByClient.has(c.id));

  withMsgClients.sort((a, b) => new Date(latestByClient.get(b.id)!.timestamp).getTime() - new Date(latestByClient.get(a.id)!.timestamp).getTime() || b.id.localeCompare(a.id));
  withoutMsgClients.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id.localeCompare(a.id));
  const total = withMsgClients.length + withoutMsgClients.length;
  const pages = Math.max(1, Math.ceil(total / limit));
  const pageClients = [...withMsgClients, ...withoutMsgClients].slice(skip, skip + limit);

  // STEP 5: Build final conversation items
  const conversations = pageClients.map((c) => ({
    client: {
      id: c.id,
      firstName: c.firstName,
      lastName: c.lastName,
      phone: c.phone,
      optedOut: c.optedOut,
    },
    lastMessage: latestByClient.get(c.id) ?? null,
    outboundCount: outboundMsgs.filter(message => message.clientId === c.id).length,
    inboundCount: inboundMsgs.filter(message => message.clientId === c.id).length,
  }));

  return formatResponse.success(res, {
    conversations,
    pagination: { page, limit, total, pages },
  });
}));

/**
 * GET /messages/:id
 * Get a specific message
 */
router.get('/:id', asyncHandler(async (req: Request, res: Response) => {
  const id = req.params['id'] as string;
  const message = await dbMessages.findById(id);

  if (!message) {
    return formatResponse.notFound(res, 'Message not found');
  }

  return formatResponse.success(res, {
    id: message.id,
    clientId: message.clientId,
    campaignId: message.campaignId,
    content: message.content,
    status: message.status,
    twilioSid: message.twilioSid,
    sentAt: message.sentAt,
    deliveredAt: message.deliveredAt,
    errorMessage: message.errorMessage,
    createdAt: message.createdAt,
  });
}));

export default router;