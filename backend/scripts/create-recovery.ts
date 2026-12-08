/** Local administrator recovery. Run only on the trusted backend host. */
import prisma from '../src/prisma/client.js';
import { createRecovery } from '../src/services/accountSecurity.js';
try {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email) throw new Error('Usage: npm run account:recover -- admin@example.com');
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || user.disabledAt) throw new Error('Account is missing or disabled');
  const url = await createRecovery(user.id);
  await prisma.auditLog.create({ data: { userId: user.id, actor: 'LOCAL_OPERATOR', action: 'recovery_issued_locally', details: { targetUserId: user.id } } });
  console.log('Private, single-use recovery link (expires in 30 minutes):\n' + url);
} catch (error) { console.error(error instanceof Error ? error.message : 'Could not issue recovery'); process.exitCode = 1; }
finally { await prisma.$disconnect(); }
