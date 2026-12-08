import { Router } from 'express';
import bcrypt from 'bcrypt';
import prisma from '../prisma/client.js';
import config from '../config/index.js';
import { authenticate, authorize } from '../middleware/index.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { authLimit, cookieOptions, createRecovery, issueSession, passwordError, tokenHash } from '../services/accountSecurity.js';

const router = Router();
const safeUser = { id: true, email: true, role: true, createdAt: true, disabledAt: true } as const;
router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (req.method !== 'GET' && req.headers.origin && req.headers.origin !== config.frontendUrl) { res.sendStatus(403); return; }
  next();
});
router.post('/login', authLimit('login', config.loginAttemptLimit, config.loginIpLimit), asyncHandler(async (req, res) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== 'string' || typeof password !== 'string' || email.length > 254 || !email.trim() || !password || Buffer.byteLength(password) > 72) {
    res.status(400).json({ success: false, error: 'Valid email and password are required' }); return;
  }
  const user = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
  // Run a bcrypt check even for missing accounts, to reduce account enumeration by timing.
  const valid = await bcrypt.compare(password, user?.passwordHash || '$2b$12$R9h/cIPz0gi.URNNX3kh2OPST9/PgBkqquzi.Ss7KIUgO2t0jWMUW');
  if (!user || !valid || user.disabledAt) { res.status(401).json({ success: false, error: 'Invalid email or password' }); return; }
  const token = await issueSession(user, res);
  await prisma.auditLog.create({ data: { userId: user.id, actor: user.email, action: 'user_login', ipAddress: req.ip } });
  res.json({ success: true, data: { token, user: { id: user.id, email: user.email, role: user.role } } });
}));
router.post('/logout', authenticate, asyncHandler(async (_req, res) => {
  await prisma.userSession.deleteMany({ where: { id: res.locals.sessionId } });
  res.clearCookie('sms_session', cookieOptions); res.json({ success: true });
}));
router.get('/me', authenticate, asyncHandler(async (req, res) => {
  res.json({ success: true, data: await prisma.user.findUnique({ where: { id: req.user!.id }, select: safeUser }) });
}));
router.post('/verify-password', authenticate, authorize('ADMIN'), authLimit('verify-password', 5), asyncHandler(async (req, res) => {
  const password = req.body?.currentPassword;
  if (typeof password !== 'string' || !password || Buffer.byteLength(password) > 72) {
    res.status(400).json({ success: false, error: 'Your current password is required' }); return;
  }
  const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });
  if (!await bcrypt.compare(password, user.passwordHash)) {
    res.status(400).json({ success: false, error: 'Current password is incorrect' }); return;
  }
  // UI confirmation only. Every management action still checks the password itself.
  res.json({ success: true });
}));
router.post('/logout-all', authenticate, asyncHandler(async (req, res) => {
  await prisma.$transaction([
    prisma.userSession.deleteMany({ where: { userId: req.user!.id } }),
    prisma.auditLog.create({ data: { userId: req.user!.id, actor: req.user!.email, action: 'sessions_revoked', ipAddress: req.ip } }),
  ]);
  res.clearCookie('sms_session', cookieOptions); res.json({ success: true });
}));
router.post('/change-password', authenticate, authLimit('change-password', 5), asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body ?? {};
  const error = passwordError(newPassword);
  if (error || typeof currentPassword !== 'string' || Buffer.byteLength(currentPassword) > 72) { res.status(400).json({ success: false, error: error || 'Current password is required' }); return; }
  const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });
  if (!await bcrypt.compare(currentPassword, user.passwordHash)) { res.status(400).json({ success: false, error: 'Current password is incorrect' }); return; }
  if (await bcrypt.compare(newPassword, user.passwordHash)) { res.status(400).json({ success: false, error: 'Choose a different password' }); return; }
  const passwordHash = await bcrypt.hash(newPassword, 12);
  await prisma.$transaction(async tx => {
    const updated = await tx.user.updateMany({ where: { id: user.id, passwordHash: user.passwordHash, disabledAt: null }, data: { passwordHash } });
    if (!updated.count) throw new Error('Account changed. Sign in again.');
    await tx.userSession.deleteMany({ where: { userId: user.id } });
    await tx.passwordReset.deleteMany({ where: { userId: user.id } });
    await tx.auditLog.create({ data: { userId: user.id, actor: user.email, action: 'password_changed', ipAddress: req.ip } });
  });
  res.clearCookie('sms_session', cookieOptions); res.json({ success: true });
}));

// Recovery links are issued by an authenticated administrator or the local CLI.
// No email provider is configured and no token is exposed from a public lookup.
router.post('/reset-password', authLimit('reset-password', 10), asyncHandler(async (req, res) => {
  const { token, newPassword } = req.body ?? {};
  const error = passwordError(newPassword);
  if (error || typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) { res.status(400).json({ success: false, error: error || 'Invalid or expired recovery link' }); return; }
  const record = await prisma.passwordReset.findUnique({ where: { tokenHash: tokenHash(token) }, include: { user: true } });
  if (!record || record.usedAt || record.expiresAt <= new Date() || record.user.disabledAt) { res.status(400).json({ success: false, error: 'Invalid or expired recovery link' }); return; }
  const passwordHash = await bcrypt.hash(newPassword, 12);
  const changed = await prisma.$transaction(async tx => {
    // Lock the account first, so two different outstanding reset requests cannot race.
    const user = await tx.user.updateMany({ where: { id: record.userId, disabledAt: null, passwordHash: record.user.passwordHash }, data: { passwordHash } });
    if (!user.count) return false;
    const claimed = await tx.passwordReset.updateMany({ where: { id: record.id, usedAt: null, expiresAt: { gt: new Date() } }, data: { usedAt: new Date() } });
    if (!claimed.count) throw new Error('Recovery link already used');
    await tx.passwordReset.deleteMany({ where: { userId: record.userId, id: { not: record.id } } });
    await tx.userSession.deleteMany({ where: { userId: record.userId } });
    await tx.auditLog.create({ data: { userId: record.userId, actor: record.user.email, action: 'password_recovered', ipAddress: req.ip } });
    return true;
  });
  if (!changed) { res.status(400).json({ success: false, error: 'Invalid or expired recovery link' }); return; }
  res.clearCookie('sms_session', cookieOptions); res.json({ success: true });
}));

router.get('/users', authenticate, authorize('ADMIN'), asyncHandler(async (_req, res) => {
  res.json({ success: true, data: await prisma.user.findMany({ select: safeUser, orderBy: { createdAt: 'asc' } }) });
}));
const createUser = asyncHandler(async (req, res) => {
  const { email, password } = req.body ?? {};
  const error = passwordError(password);
  if (error || typeof email !== 'string' || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { res.status(400).json({ success: false, error: error || 'Valid email is required' }); return; }
  const normalized = email.trim().toLowerCase();
  if (await prisma.user.findUnique({ where: { email: normalized } })) { res.status(409).json({ success: false, error: 'An account with this email already exists' }); return; }
  const passwordHash = await bcrypt.hash(password, 12);
  const user = await prisma.$transaction(async tx => {
    const user = await tx.user.create({ data: { email: normalized, passwordHash, role: 'USER' }, select: safeUser });
    await tx.auditLog.create({ data: { userId: req.user!.id, actor: req.user!.email, action: 'user_created', details: { targetUserId: user.id }, ipAddress: req.ip } });
    return user;
  });
  // Creating a staff account must never replace the administrator's session.
  res.status(201).json({ success: true, data: { user } });
});
router.post('/users', authenticate, authorize('ADMIN'), authLimit('create-user', 10), createUser);
router.post('/register', (req, res, next) => { if (!config.allowRegistration) { res.status(403).json({ success: false, error: 'Account registration is disabled. Contact your administrator.' }); return; } next(); }, authenticate, authorize('ADMIN'), authLimit('create-user', 10), createUser);
router.patch('/users/:id', authenticate, authorize('ADMIN'), authLimit('manage-user', 10), asyncHandler(async (req, res) => {
  const { disabled, currentPassword } = req.body ?? {};
  if (typeof disabled !== 'boolean' || typeof currentPassword !== 'string' || Buffer.byteLength(currentPassword) > 72) { res.status(400).json({ success: false, error: 'Disabled state and your current password are required' }); return; }
  const actor = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });
  if (!await bcrypt.compare(currentPassword, actor.passwordHash)) { res.status(400).json({ success: false, error: 'Current password is incorrect' }); return; }
  const target = await prisma.user.findUnique({ where: { id: req.params.id as string } });
  if (!target) { res.status(404).json({ success: false, error: 'Account not found' }); return; }
  // Admin accounts cannot be disabled here; prevents self/last-admin lockout.
  if (target.role === 'ADMIN') { res.status(400).json({ success: false, error: 'Administrator accounts cannot be disabled here' }); return; }
  const user = await prisma.$transaction(async tx => {
    const user = await tx.user.update({ where: { id: target.id }, data: { disabledAt: disabled ? new Date() : null }, select: safeUser });
    await tx.userSession.deleteMany({ where: { userId: target.id } });
    await tx.passwordReset.deleteMany({ where: { userId: target.id } });
    await tx.auditLog.create({ data: { userId: actor.id, actor: actor.email, action: disabled ? 'user_disabled' : 'user_enabled', details: { targetUserId: target.id }, ipAddress: req.ip } });
    return user;
  });
  res.json({ success: true, data: user });
}));
router.post('/users/:id/recovery', authenticate, authorize('ADMIN'), authLimit('issue-recovery', 5), asyncHandler(async (req, res) => {
  const password = req.body?.currentPassword;
  if (typeof password !== 'string' || Buffer.byteLength(password) > 72) { res.status(400).json({ success: false, error: 'Your current password is required' }); return; }
  const actor = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });
  if (!await bcrypt.compare(password, actor.passwordHash)) { res.status(400).json({ success: false, error: 'Current password is incorrect' }); return; }
  const target = await prisma.user.findUnique({ where: { id: req.params.id as string } });
  if (!target || target.disabledAt) { res.status(400).json({ success: false, error: 'Account is missing or disabled' }); return; }
  const url = await createRecovery(target.id);
  await prisma.auditLog.create({ data: { userId: actor.id, actor: actor.email, action: 'recovery_issued', details: { targetUserId: target.id }, ipAddress: req.ip } });
  res.json({ success: true, data: { url, expiresInMinutes: 30 } });
}));
export default router;
