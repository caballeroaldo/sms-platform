import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import bcrypt from 'bcrypt';
import type { RequestHandler } from 'express';
const { findUser } = vi.hoisted(() => ({ findUser: vi.fn() }));
vi.mock('../../src/prisma/client.js', () => ({ default: { user: { findUniqueOrThrow: findUser } } }));
vi.mock('../../src/middleware/index.js', async importOriginal => {
  const actual = await importOriginal<typeof import('../../src/middleware/index.js')>();
  const authenticate: RequestHandler = (req, res, next) => {
    const role = req.header('X-Test-Role');
    if (!role) { res.status(401).json({ success: false }); return; }
    req.user = { id: 'test-user', email: 'test@example.test', role: role === 'ADMIN' ? 'ADMIN' : 'USER' }; next();
  };
  return { ...actual, authenticate };
});
vi.mock('../../src/services/accountSecurity.js', async importOriginal => ({
  ...await importOriginal<typeof import('../../src/services/accountSecurity.js')>(),
  authLimit: () => ((_req, _res, next) => next()) as RequestHandler,
}));
import authRoutes from '../../src/routes/auth.js';
const app = express().use(express.json()).use('/auth', authRoutes);
let hash: string;
beforeAll(async () => { hash = await bcrypt.hash('test-current-password', 4); });
beforeEach(() => { findUser.mockReset().mockResolvedValue({ id: 'test-user', passwordHash: hash }); });
const verify = (currentPassword: unknown) => request(app).post('/auth/verify-password').set('X-Test-Role', 'ADMIN').send({ currentPassword });
it('verifies a correct administrator password without creating a new session', async () => {
  const result = await verify('test-current-password');
  expect(result.status).toBe(200); expect(result.body.success).toBe(true); expect(result.headers['set-cookie']).toBeUndefined();
});
it('rejects an incorrect password', async () => {
  const result = await verify('wrong'); expect(result.status).toBe(400); expect(result.body.error).toBe('Current password is incorrect');
});
it.each([undefined, '', 'a'.repeat(73)])('rejects missing or oversized input', async password => {
  expect((await verify(password)).status).toBe(400); expect(findUser).not.toHaveBeenCalled();
});
it('denies staff and unauthenticated requests', async () => {
  expect((await request(app).post('/auth/verify-password').set('X-Test-Role', 'USER').send({ currentPassword: 'test-current-password' })).status).toBe(403);
  expect((await request(app).post('/auth/verify-password').send({ currentPassword: 'test-current-password' })).status).toBe(401);
  expect(findUser).not.toHaveBeenCalled();
});
