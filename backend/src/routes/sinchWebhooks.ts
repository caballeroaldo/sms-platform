import { Router } from 'express';
import { createHmac, timingSafeEqual } from 'node:crypto';
import config from '../config/index.js';
import { receiveInbound, receiveStatus } from '../services/webhooks.js';

export function validSinchSignature(raw: string, nonce: string, timestamp: string, signature: string, secret: string, now = Date.now()) {
  if (!secret || !nonce || !/^\d+$/.test(timestamp) || Math.abs(now / 1000 - Number(timestamp)) > 300) return false;
  const expected = createHmac('sha256', secret).update(`${raw}.${nonce}.${timestamp}`).digest();
  const actual = Buffer.from(signature, 'base64');
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
const router = Router();
router.post('/', async (req, res) => {
  if (req.header('x-sinch-webhook-signature-algorithm') !== 'HmacSHA256' || !validSinchSignature(req.rawBody || '', req.header('x-sinch-webhook-signature-nonce') || '', req.header('x-sinch-webhook-signature-timestamp') || '', req.header('x-sinch-webhook-signature') || '', config.sinchWebhookSecret)) { res.sendStatus(403); return; }
  const body = req.body;
  if (body.project_id !== config.sinchProjectId || body.app_id !== config.sinchAppId) { res.sendStatus(403); return; }
  try {
    const inbound = body.message;
    if (inbound?.direction === 'TO_APP' && inbound.channel_identity?.channel === 'SMS') {
      const text = inbound.contact_message?.text_message?.text;
      // This app supports text SMS; never turn a non-text test/event payload
      // into an empty incoming SMS bubble.
      if (typeof text === 'string') await receiveInbound('sinch', inbound.id, inbound.channel_identity.identity, text);
    }
    const report = body.message_delivery_report;
    const map = { DELIVERED: 'DELIVERED', READ: 'DELIVERED', FAILED: 'FAILED', DISPATCHED: 'SENT' } as const;
    if (report && report.status in map) await receiveStatus('sinch', report.message_id, map[report.status as keyof typeof map], report.reason?.description, report.metadata || body.message_metadata);
    res.sendStatus(200);
  } catch { res.sendStatus(503); }
});
export default router;
