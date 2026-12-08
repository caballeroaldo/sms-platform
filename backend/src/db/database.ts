/**
 * SMS Platform - Database Abstraction Layer
 * PostgreSQL access shared by the client and conversation routes
 */

import prisma from '../prisma/client.js';

// Client operations
export const clients = {
  findMany: async (params?: { skip?: number; take?: number; search?: string; optedOut?: boolean }) => {

    // Build Prisma where clause for search
    const where: any = {};
    if (params?.search) {
      const s = params.search;
      where.OR = [
        { firstName: { contains: s, mode: 'insensitive' } },
        { lastName: { contains: s, mode: 'insensitive' } },
        { phone: { contains: s } },
        { email: { contains: s, mode: 'insensitive' } },
      ];
    }

    if (params?.optedOut !== undefined) {
      where.optedOut = params.optedOut;
    }

    const [clients, total] = await Promise.all([
      prisma.client.findMany({
        where,
        skip: params?.skip,
        take: params?.take,
        orderBy: { updatedAt: 'desc' },
        include: { _count: { select: { outboundMessages: true, inboundMessages: true } } },
      }),
      prisma.client.count({ where }),
    ]);
    return { clients, total };
  },

  findUnique: async (id: string) => {

    return prisma.client.findUnique({ where: { id } });
  },

  findByPhone: async (phone: string) => {

    return prisma.client.findUnique({ where: { phone } });
  },

  create: async (data: { firstName: string; lastName: string; phone: string; email?: string | null; birthday?: string | null; notes?: string }) => {

    // Browser date inputs submit date-only strings; Prisma needs Date objects.
    return prisma.client.create({
      data: { ...data, birthday: data.birthday ? new Date(data.birthday) : null },
    });
  },

  update: async (id: string, data: { firstName?: string; lastName?: string; phone?: string; email?: string | null; birthday?: string | null; notes?: string }) => {

    return prisma.client.update({
      where: { id },
      data: {
        ...(data.firstName !== undefined && { firstName: data.firstName }),
        ...(data.lastName !== undefined && { lastName: data.lastName }),
        ...(data.phone !== undefined && { phone: data.phone }),
        ...(data.email !== undefined && { email: data.email }),
        ...(data.birthday !== undefined && { birthday: data.birthday ? new Date(data.birthday) : null }),
        ...(data.notes !== undefined && { notes: data.notes }),
      },
    });
  },

  delete: async (id: string) => {

    // Soft delete - for compliance, opt out the client instead of hard delete
    return prisma.client.update({
      where: { id },
      data: {
        optedOut: true,
      },
    });
  },
};

// Message operations
export const messages = {
  findByClient: async (clientId: string) => {

    return prisma.message.findMany({
      where: { clientId },
      orderBy: { createdAt: 'asc' },
    });
  },

  findById: async (id: string) => {

    return prisma.message.findUnique({ where: { id } });
  },

  findByClientInbound: async (clientId: string) => {

    return prisma.inboundMessage.findMany({
      where: { clientId },
      orderBy: { receivedAt: 'asc' },
      select: {
        id: true,
        clientId: true,
        twilioSid: true,
        body: true,
        receivedAt: true,
      },
    });
  },
};

export default { clients, messages };