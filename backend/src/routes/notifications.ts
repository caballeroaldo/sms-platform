import { Router } from 'express';
import prisma from '../prisma/client.js';
import { authenticate } from '../middleware/index.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
router.use(authenticate);
router.get('/', asyncHandler(async (req, res) => {
  const cursor = typeof req.query.before === 'string' ? req.query.before : undefined;
  const where = { userId: req.user!.id };
  const [receipts, unreadCount] = await Promise.all([
    prisma.notificationReceipt.findMany({ where, include: { notification: true }, orderBy: [{ notification: { createdAt: 'desc' } }, { notificationId: 'desc' }], take: 31,
      ...(cursor ? { cursor: { notificationId_userId: { notificationId: cursor, userId: req.user!.id } }, skip: 1 } : {}) }),
    prisma.notificationReceipt.count({ where: { ...where, readAt: null } }),
  ]);
  const items = receipts.slice(0, 30).map(({ notification, readAt }) => ({ ...notification, readAt }));
  res.json({ success: true, data: { items, unreadCount, nextCursor: receipts.length > 30 ? items.at(-1)!.id : null } });
}));
router.patch('/read-all', asyncHandler(async (req, res) => {
  await prisma.notificationReceipt.updateMany({ where: { userId: req.user!.id, readAt: null }, data: { readAt: new Date() } });
  res.json({ success: true });
}));
router.patch('/:id/read', asyncHandler(async (req, res) => {
  const result = await prisma.notificationReceipt.updateMany({ where: { userId: req.user!.id, notificationId: String(req.params.id), readAt: null }, data: { readAt: new Date() } });
  res.json({ success: true, data: { updated: result.count } });
}));
export default router;
