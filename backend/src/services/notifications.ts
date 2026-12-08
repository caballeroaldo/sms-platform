import type { Prisma } from '@prisma/client';

export async function publishNotification(tx: Prisma.TransactionClient, eventKey: string, kind: string, title: string, href: string, recipientId?: string) {
  const notification = await tx.notification.upsert({ where: { eventKey }, create: { eventKey, kind, title, href }, update: {} });
  const users = await tx.user.findMany({ select: { id: true }, where: { ...(recipientId ? { id: recipientId } : {}), createdAt: { lte: notification.createdAt } } });
  if (users.length) await tx.notificationReceipt.createMany({ data: users.map(user => ({ userId: user.id, notificationId: notification.id })), skipDuplicates: true });
  return notification;
}
