import { Router } from 'express';
import twilio from 'twilio';
import config from '../config/index.js';
import { receiveInbound, receiveStatus } from '../services/webhooks.js';

const router = Router();
router.use((req, res, next) => {
  const signature = req.header('x-twilio-signature');
  const url = `${config.publicApiUrl}/webhooks/twilio${req.url}`;
  if (!signature || !config.publicApiUrl || !config.twilioWebhookAuthToken || !twilio.validateRequest(config.twilioWebhookAuthToken, signature, url, req.body)) {
    res.status(403).send('Invalid signature'); return;
  }
  if (config.twilioAccountSid && req.body.AccountSid !== config.twilioAccountSid) { res.sendStatus(403); return; }
  next();
});
router.post('/inbound', async (req, res) => {
  const { MessageSid, From, Body } = req.body;
  if (typeof MessageSid !== 'string' || typeof From !== 'string' || typeof Body !== 'string') { res.sendStatus(400); return; }
  if (!Body.length) { res.type('text/xml').send('<Response/>'); return; }
  try {
    await receiveInbound('twilio', MessageSid, From, Body);
    res.type('text/xml').send(['HELP', 'INFO'].includes(Body.trim().toUpperCase()) ? '<Response><Message>Contact the business directly for assistance. Reply STOP to opt out.</Message></Response>' : '<Response/>');
  } catch { res.sendStatus(503); }
});
router.post('/status', async (req, res) => {
  const { MessageSid, MessageStatus, ErrorMessage, ErrorCode } = req.body;
  const statuses = { sent: 'SENT', delivered: 'DELIVERED', undelivered: 'FAILED', failed: 'FAILED' } as const;
  if (typeof MessageSid !== 'string' || typeof MessageStatus !== 'string') { res.sendStatus(400); return; }
  if (!(MessageStatus in statuses)) { res.sendStatus(200); return; }
  try {
    await receiveStatus('twilio', MessageSid, statuses[MessageStatus as keyof typeof statuses], ErrorMessage || (ErrorCode ? `Provider error ${ErrorCode}` : undefined), typeof req.query.messageId === 'string' ? req.query.messageId : undefined);
    res.sendStatus(200);
  } catch { res.sendStatus(503); }
});
export default router;
