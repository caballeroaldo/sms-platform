import config, { validateConfiguration } from './config/index.js';
import app from './app.js';
import prisma from './prisma/client.js';
import { startMessageWorkers } from './workers/index.js';

validateConfiguration();
await prisma.$connect();
const stopWorkers = config.smsSendingEnabled ? startMessageWorkers() : async () => {};
if (!config.smsSendingEnabled) console.log('Local mode: live SMS sending is disabled. No provider requests or message workers are started.');
const server = app.listen(config.port, config.serverHost, () => console.log(`SMS API listening on ${config.port} (${config.smsProvider})`));
async function shutdown() {
  server.close();
  await stopWorkers();
  await prisma.$disconnect();
  process.exit(0);
}
process.once('SIGTERM', () => { void shutdown(); });
process.once('SIGINT', () => { void shutdown(); });
