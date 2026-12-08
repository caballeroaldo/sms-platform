import { createHash, randomBytes, randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import type { Request, Response, NextFunction } from 'express';
import prisma from '../prisma/client.js';
import config from '../config/index.js';

export const cookieOptions = { httpOnly: true, secure: config.nodeEnv === 'production', sameSite: 'lax' as const, path: '/api' };
export function passwordError(value: unknown): string | null {
  if (typeof value !== 'string' || value.length < 12) return 'Use a password with at least 12 characters';
  if (Buffer.byteLength(value, 'utf8') > 72) return 'Password must be at most 72 UTF-8 bytes';
  return null;
}
export async function issueSession(user: { id: string; email: string; role: string; passwordHash: string }, res: Response) {
  const id = randomUUID();
  const token = jwt.sign({ userId: user.id, sid: id }, config.jwtSecret, { expiresIn: config.jwtExpiresIn });
  const { exp } = jwt.decode(token) as { exp: number };
  const expiresAt = new Date(exp * 1000);
  await prisma.$transaction(async tx => {
    // Lock the account so password changes/disable operations cannot race a login.
    const current = await tx.user.updateMany({ where: { id: user.id, passwordHash: user.passwordHash, disabledAt: null }, data: { updatedAt: new Date() } });
    if (!current.count) throw new Error('Account changed. Sign in again.');
    await tx.userSession.create({ data: { id, userId: user.id, expiresAt } });
  });
  res.cookie('sms_session', token, { ...cookieOptions, expires: expiresAt });
  return token;
}
export function tokenHash(token: string) { return createHash('sha256').update(token).digest('hex'); }
export async function createRecovery(userId: string) {
  const token = randomBytes(32).toString('base64url');
  await prisma.$transaction(async tx => {
    const current = await tx.user.updateMany({ where: { id: userId, disabledAt: null }, data: { updatedAt: new Date() } });
    if (!current.count) throw new Error('Account is missing or disabled');
    await tx.passwordReset.deleteMany({ where: { userId } });
    await tx.passwordReset.create({ data: { userId, tokenHash: tokenHash(token), expiresAt: new Date(Date.now() + 30 * 60_000) } });
  });
  return `${config.frontendUrl}/reset-password#token=${token}`;
}
// Persistent fixed-window limits survive server restarts; identities are stored hashed.
export function authLimit(scope: string, accountLimit = 10, ipLimit = 100) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const now = Date.now(), windowMs = 15 * 60_000, window = Math.floor(now / windowMs);
      const expiresAt = new Date((window + 1) * windowMs);
      const identity = req.user?.id || (typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : req.ip || 'unknown');
      const buckets = [[`account:${identity}`, accountLimit], [`ip:${req.ip || 'unknown'}`, ipLimit]] as const;
      const attempts = await prisma.$transaction(buckets.map(([identity]) => prisma.authThrottle.upsert({
        where: { key: `${scope}:${tokenHash(identity)}:${window}` },
        create: { key: `${scope}:${tokenHash(identity)}:${window}`, expiresAt }, update: { attempts: { increment: 1 } },
      })));
      if (attempts.some((bucket, index) => bucket.attempts > buckets[index]![1])) {
        res.set('Retry-After', String(Math.ceil((expiresAt.getTime() - now) / 1000)));
        res.status(429).json({ success: false, error: 'Too many attempts. Try again in 15 minutes.' }); return;
      }
      await prisma.authThrottle.deleteMany({ where: { expiresAt: { lt: new Date(now) } } });
      next();
    } catch { res.status(503).json({ success: false, error: 'Account security service unavailable' }); }
  };
}
