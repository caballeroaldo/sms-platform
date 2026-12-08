import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';
const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD;
if (!email || !password || password.length < 12) throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (at least 12 characters) to bootstrap an administrator. No demo clients or messages are created.');
const prisma = new PrismaClient();
try {
  const exists = await prisma.user.findUnique({ where: { email } });
  if (exists) throw new Error('This account already exists. Bootstrap does not change existing passwords or roles.');
  await prisma.user.create({ data: { email, passwordHash: await bcrypt.hash(password, 12), role: 'ADMIN' } });
  console.log('Administrator created.');
} finally { await prisma.$disconnect(); }
