/**
 * SMS Platform - Client Routes
 * CRUD operations for clients
 */

import { recordConsent, consentFields, consentWhere } from '../services/consent.js';
import { randomUUID } from 'node:crypto';
import { publishNotification } from '../services/notifications.js';
import express, { Router, Request, Response } from 'express';
import { clients as db } from '../db/database.js';
import { authenticate, authorize } from '../middleware/index.js';
import type { CreateClientInput, ApiResponse } from '../types/index.js';
import { normalizeToE164 } from '../utils/index.js';
import { buildAudienceWhere } from '../utils/audience.js';
import { parseCsvReport } from '../utils/csv.js';
import { AudienceType } from '@prisma/client';
import prisma from '../prisma/client.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validateRequest } from '../utils/validateRequest.js';
import { formatResponse } from '../utils/formatResponse.js';
import { schemas } from '../utils/validateRequest.js';

const router = Router();

// ALL client operations require authentication
router.use(authenticate);

// Helper to extract single string from query params (Express 5 compatible)
function getQueryString(req: Request, key: string): string | undefined {
  const val = req.query[key];
  if (!val) return undefined;
  if (Array.isArray(val)) return String(val[0]);
  if (typeof val === 'object') return undefined;
  return val;
}

/**
 * GET /clients
 * List all clients with pagination and filtering
 */
router.get('/', asyncHandler(async (req: Request, res: Response) => {
  const page = Math.max(1, parseInt(getQueryString(req, 'page') || '1', 10));
  const limit = Math.min(100, Math.max(1, parseInt(getQueryString(req, 'limit') || '50', 10)));
  const skip = (page - 1) * limit;
  const search = getQueryString(req, 'search');
  const optedOutParam = getQueryString(req, 'optedOut');

  // Parse optedOut: if param is 'true' show opted-out, if 'false' show opted-in, if undefined show all
  let optedOut: boolean | undefined = undefined;
  if (optedOutParam === 'true') optedOut = true;
  if (optedOutParam === 'false') optedOut = false;

  const result = await db.findMany({ skip, take: limit, search, optedOut });

  return formatResponse.success(res, {
    clients: result.clients,
    pagination: {
      page,
      limit,
      total: result.total,
      pages: Math.ceil(result.total / limit),
    },
  });
}));

/**
 * POST /clients
 * Create a new client
 * Requires authentication
 */
router.post('/',
  authenticate,
  validateRequest(schemas.createClient),
  asyncHandler(async (req: Request, res: Response) => {
    const input = req.body; // Already validated and typed

    let phone: string;
    try {
      phone = normalizeToE164(input.phone);
      if (!phone) throw new Error('Invalid phone number');
    } catch {
      return formatResponse.error(res, 'Invalid phone number format', 400);
    }

    const existing = await db.findByPhone(phone);
    if (existing) {
      return formatResponse.conflict(res, 'A client with this phone number already exists');
    }

    const client = await db.create({
      firstName: input.firstName,
      lastName: input.lastName || '',
      phone,
      email: input.email || null,
      birthday: input.birthday || null,
      notes: input.notes,
    });

    return formatResponse.success(res, client, 201);
  })
);

/**
 * GET /clients/count?audience=ALL|PREV_YEAR_ACTIVE
 * Returns the count of opted-in clients targeted by the given audience.
 * Used by the campaign form to preview audience size before sending.
 * MANUAL is not supported here — the form composes MANUAL counts locally from
 * the picked recipient IDs (which already require a separate client fetch).
 */
router.get('/count', asyncHandler(async (req: Request, res: Response) => {
  const audienceParam = (getQueryString(req, 'audience') ?? 'ALL') as AudienceType;
  if (audienceParam !== 'ALL' && audienceParam !== 'PREV_YEAR_ACTIVE') {
    return formatResponse.error(res, 'audience must be one of: ALL, PREV_YEAR_ACTIVE', 400);
  }
  const consentType = getQueryString(req, 'consentType') || 'SMS';
  if (consentType !== 'SMS' && consentType !== 'MARKETING') return formatResponse.error(res, 'Invalid consent type', 400);
  const where = { AND: [buildAudienceWhere(audienceParam), consentWhere(consentType)] };
  const count = await prisma.client.count({ where });
  return formatResponse.success(res, { count, audience: audienceParam });
}));

/**
 * POST /clients/import
 * Bulk-import clients from a periodic tax-season CSV report (see utils/csv.ts
 * for the expected envelope + column mapping). The same file shape is uploaded
 * repeatedly throughout a season, so the route is idempotent on phone:
 *
 *   - New phone  → create the client (identity + tax fields).
 *   - Known phone → refresh ONLY the tax-season fields (taxFiledDate,
 *                  taxReturnType, taxpayerStatus, inactive, clientLY,
 *                  clientNew). Identity (name/phone/email/birthday/notes) and
 *                  the legal optedOut flag are never overwritten by an import.
 *   - Malformed/identity-missing rows from the parser → reported in `skipped`
 *                  with a reason; they never reach the DB.
 *
 * Body is the raw CSV text (Content-Type: text/csv or text/plain). We use a
 * route-scoped express.text() parser — the global json() body parser next()s
 * past non-JSON payloads and leaves the stream untouched. No multipart/file
 * upload handling (no multer dep); the frontend reads the File via file.text().
 *
 * Mounted BEFORE the /:id routes so "/import" isn't captured by "/:id".
 */
router.post(
  '/import',
  authenticate,
  express.text({ type: ['text/csv', 'text/plain'], limit: '10mb' }),
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const body = req.body;
    if (!body || typeof body !== 'string' || body.trim() === '') {
      formatResponse.error(res, 'Request body must be a non-empty CSV string', 400);
      return;
    }

    const parsed = parseCsvReport(body);

    let created = 0;
    let existing = 0;
    const errors: { lineNumber: number; reason: string; phone?: string }[] = [];

    for (const row of parsed.rows) {
      try {
        const found = await prisma.client.findUnique({ where: { phone: row.phone } });
        if (found) {
          // Refresh only the tax-season fields. Identity + optedOut are
          // owned by the operator, not by the periodic tax report.
          await prisma.client.update({
            where: { id: found.id },
            data: {
              taxFiledDate: row.taxFiledDate,
              taxReturnType: row.taxReturnType,
              taxpayerStatus: row.taxpayerStatus,
              inactive: row.inactive,
              clientLY: row.clientLY,
              clientNew: row.clientNew,
            },
          });
          existing++;
        } else {
          await prisma.client.create({
            data: {
              firstName: row.firstName,
              lastName: row.lastName,
              phone: row.phone,
              birthday: row.birthday,
              taxFiledDate: row.taxFiledDate,
              taxReturnType: row.taxReturnType,
              taxpayerStatus: row.taxpayerStatus,
              inactive: row.inactive,
              clientLY: row.clientLY,
              clientNew: row.clientNew,
            },
          });
          created++;
        }
      } catch (err) {
        // P2002 = unique-constraint violation. The CSV could carry a
        // duplicate phone within the same file (two rows, same number) — the
        // first creates, the second loses the findUnique race and throws
        // P2002. Treat as "already known" rather than an error.
        if (err && typeof err === 'object' && 'code' in err && (err as { code: string }).code === 'P2002') {
          existing++;
          continue;
        }
        errors.push({
          lineNumber: row.lineNumber,
          reason: err instanceof Error ? err.message : 'Failed to upsert row',
          phone: row.phone,
        });
      }
    }

    // Surface parser-level skips too, so the operator sees every dropped row.
    const skipped = parsed.skipped.map((s) => ({
      lineNumber: s.lineNumber,
      reason: s.reason,
      firstName: s.firstName,
      lastName: s.lastName,
      phone: s.phone,
    }));

    // Pass details as a plain object (NOT JSON.stringify) so Postgres stores
    // a proper jsonb object — else the value is a double-encoded jsonb string
    // and `details->>'created'` returns NULL. (Some older routes stringify;
    // new code passes the object directly, matching the seed.)
    await prisma.auditLog.create({
      data: {
        userId: req.user!.id,
        actor: req.user!.email,
        action: 'clients_imported',
        details: {
          created,
          existing,
          skipped: skipped.length,
          errors: errors.length,
          totalRows: parsed.totalDataRows,
          asOf: parsed.asOf,
        },
        ipAddress: req.ip,
      },
    });

    await prisma.$transaction(tx => publishNotification(tx, `import:${randomUUID()}`, 'import', `Import finished: ${created} created, ${existing} updated, ${skipped.length} skipped, ${errors.length} errors`, '/clients', req.user!.id));

    formatResponse.success(res, {
      created,
      existing,
      skipped,
      errors,
      totalRows: parsed.totalDataRows,
      asOf: parsed.asOf,
    });
    return;
  }),
);

/**
 * GET /clients/:id
 * Get client by ID
 * PUBLIC - No auth required
 */
router.get('/:id/consents', asyncHandler(async (req, res) => {
  const clientId = req.params.id as string;
  const client = await prisma.client.findUnique({ where: { id: clientId } });
  if (!client) return formatResponse.notFound(res, 'Client not found');
  const page = Math.max(1, Number(req.query.page) || 1), take = 25;
  const [history, total] = await Promise.all([
    prisma.consent.findMany({ where: { clientId }, orderBy: [{ timestamp: 'desc' }, { id: 'desc' }], skip: (page - 1) * take, take }),
    prisma.consent.count({ where: { clientId } }),
  ]);
  return formatResponse.success(res, { client, history, page, pages: Math.ceil(total / take) });
}));
router.post('/:id/consents', asyncHandler(async (req, res) => {
  const { consentType, status, source, evidence, collectedAt, confirmed } = req.body ?? {};
  if (!Object.hasOwn(consentFields, consentType) || !['GRANTED', 'REVOKED'].includes(status)
    || !['written', 'web_form', 'verbal', 'import_review', 'operator'].includes(source)
    || typeof evidence !== 'string' || evidence.trim().length < 10 || evidence.length > 2000
    || typeof collectedAt !== 'string' || !Number.isFinite(Date.parse(collectedAt)) || Date.parse(collectedAt) > Date.now() + 60000
    || (status === 'GRANTED' && confirmed !== true)) {
    return formatResponse.error(res, 'Choose a permission, source, valid collection date, and evidence of at least 10 characters. Confirm permission before granting it.', 400);
  }
  const clientId = req.params.id as string;
  if (!await prisma.client.findUnique({ where: { id: clientId } })) return formatResponse.notFound(res, 'Client not found');
  try {
    const client = await prisma.$transaction(async tx => {
      const client = await recordConsent(tx, clientId, { consentType, status, source, evidence: evidence.trim(), collectedAt: new Date(collectedAt), recordedBy: req.user!.email });
      await tx.auditLog.create({ data: { userId: req.user!.id, actor: req.user!.email, action: 'consent_recorded', details: { clientId, consentType, status }, ipAddress: req.ip } });
      return client;
    }, { isolationLevel: 'Serializable' });
    return formatResponse.success(res, client, 201);
  } catch (error) { return formatResponse.error(res, error instanceof Error && ['Record SMS permission first', 'New permission must be collected for the current phone number', 'New permission must be collected after the last revocation'].includes(error.message) ? error.message : 'Consent changed or could not be recorded. Refresh and try again.', 409); }
}));

router.get('/:id', asyncHandler(async (req: Request, res: Response) => {
  const id = req.params['id'] as string;

  const client = await db.findUnique(id);

  if (!client) {
    return formatResponse.notFound(res, 'Client not found');
  }

  return formatResponse.success(res, client);
}));

/**
 * PUT /clients/:id
 * Update client - Requires authentication
 */
router.put('/:id', authenticate, asyncHandler(async (req: Request, res: Response) => {
  const id = req.params['id'] as string;
  const input = req.body;

  const existing = await db.findUnique(id);
  if (!existing) {
    return formatResponse.notFound(res, 'Client not found');
  }

  // If phone is being updated, validate and check for duplicates
  if (input.phone && input.phone !== existing.phone) {
    let phone: string;
    try {
      phone = normalizeToE164(input.phone);
      if (!phone) throw new Error('Invalid phone number');
    } catch {
      return formatResponse.error(res, 'Invalid phone number format', 400);
    }
    input.phone = phone;

    const existingPhone = await db.findByPhone(phone);
    if (existingPhone && existingPhone.id !== id) {
      return formatResponse.conflict(res, 'A client with this phone number already exists');
    }
  }

  const updated = await prisma.$transaction(async tx => {
    const current = await tx.client.findUniqueOrThrow({ where: { id } });
    const phoneChanged = input.phone && input.phone !== current.phone;
    const updated = await tx.client.update({ where: { id }, data: {
      firstName: input.firstName, lastName: input.lastName, phone: input.phone,
      email: input.email, birthday: input.birthday === undefined ? undefined : input.birthday ? new Date(input.birthday) : null, notes: input.notes,
      ...(phoneChanged ? { smsConsentStatus: 'UNKNOWN', marketingConsentStatus: 'UNKNOWN', appointmentConsentStatus: 'UNKNOWN', birthdayConsentStatus: 'UNKNOWN' } : {}),
    } });
    if (phoneChanged) {
      for (const consentType of ['SMS', 'MARKETING', 'APPOINTMENT_REMINDER', 'BIRTHDAY_MESSAGE'] as const) {
        await tx.consent.create({ data: { clientId: id, consentType, status: 'UNKNOWN', source: 'phone_changed', phone: updated.phone, evidence: 'Phone number changed; permission must be recorded again for the new number.', recordedBy: req.user!.email } });
      }
      await tx.message.updateMany({ where: { clientId: id, status: 'PENDING' }, data: { status: 'FAILED', errorMessage: 'Phone number changed; record new permission before resending' } });
      await tx.auditLog.create({ data: { userId: req.user!.id, actor: req.user!.email, action: 'client_phone_changed', details: { clientId: id }, ipAddress: req.ip } });
    }
    return updated;
  }, { isolationLevel: 'Serializable' });

  return formatResponse.success(res, updated);
}));

/**
 * DELETE /clients/:id
 * Soft delete (opt-out for compliance) - Requires authentication
 */
router.delete('/:id', authenticate, authorize('ADMIN'), asyncHandler(async (req: Request, res: Response) => {
    const id = req.params['id'] as string;

    const client = await db.findUnique(id);
    if (!client) {
      return formatResponse.notFound(res, 'Client not found');
    }

    if (client.optedOut) {
      return formatResponse.error(res, 'Client is already opted out', 400);
    }

    const deleted = await prisma.$transaction(tx => recordConsent(tx, id, { consentType: 'SMS', status: 'REVOKED', source: 'operator_opt_out', evidence: 'Administrator opted out the client using the Clients page.', recordedBy: req.user!.email, collectedAt: new Date() }), { isolationLevel: 'Serializable' });
    return res.json({ success: true, data: deleted, message: 'Client opted out' });
}));

export default router;