/** Integration helpers for the guarded disposable test database. Importing
 * app creates no Redis connection, timers, or SMS provider calls. */
import request from 'supertest';
import app from '../src/app.js';

/**
 * POST /api/auth/login as the seeded admin, returning the Authorization
 * header to attach to subsequent requests. Throws (failing the suite) on a
 * non-200 so a broken login surfaces immediately rather than as confusing 401s.
 */
export async function authHeader(): Promise<Record<string, string>> {
  const res = await request(app)
    .post('/api/auth/login')
    .send({ email: 'admin@example.com', password: 'admin123' });

  if (res.status !== 200 || !res.body?.data?.token) {
    throw new Error(
      `Test login failed (HTTP ${res.status}): ${JSON.stringify(res.body)}`,
    );
  }
  return { Authorization: `Bearer ${res.body.data.token}` };
}

export { request, app };


import { beforeAll } from 'vitest';
import bcrypt from 'bcrypt';
import prisma from '../src/prisma/client.js';
beforeAll(async () => {
  if (!process.env.TEST_DATABASE_URL || process.env.DATABASE_URL !== process.env.TEST_DATABASE_URL || !new URL(process.env.DATABASE_URL).pathname.endsWith('_test')) throw new Error('Refusing integration tests outside the dedicated test database');
  await prisma.user.upsert({ where: { email: 'admin@example.com' }, create: { email: 'admin@example.com', passwordHash: await bcrypt.hash('admin123', 4), role: 'ADMIN' }, update: {} });
});
