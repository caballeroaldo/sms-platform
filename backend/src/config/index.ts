import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { StringValue } from 'ms';

if (process.env.NODE_ENV !== 'production' && process.env.NODE_ENV !== 'test') {
  dotenv.config({ path: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../.env'), quiet: true });
}
const env = (key: string, fallback = '') => process.env[key] || fallback;
const duration = env('JWT_EXPIRES_IN', '7d');
export const config = {
  nodeEnv: env('NODE_ENV', 'development'),
  serverHost: env('SERVER_HOST', '127.0.0.1'),
  port: Number(env('PORT', '4000')),
  frontendUrl: env('FRONTEND_URL', 'http://localhost:3000'),
  publicApiUrl: env('PUBLIC_API_URL').replace(/\/$/, ''),
  databaseUrl: env('DATABASE_URL'),
  redisUrl: env('REDIS_URL'),
  loginIpLimit: Math.max(1, Number(env('LOGIN_IP_LIMIT', '100')) || 100),
  loginAttemptLimit: Math.max(1, Number(env('LOGIN_ATTEMPT_LIMIT', '10')) || 10),
  jwtSecret: env('JWT_SECRET', 'dev-secret-do-not-use-in-prod'),
  // Legacy numeric environment values mean seconds, never milliseconds.
  jwtExpiresIn: (/^\d+$/.test(duration) ? `${duration}s` : duration) as StringValue,
  allowRegistration: env('ALLOW_REGISTRATION', 'false') === 'true',
  smsSendingEnabled: env('SMS_SENDING_ENABLED', 'false') === 'true',
  smsProvider: env('SMS_PROVIDER', 'twilio') as 'twilio' | 'sinch',
  twilioAccountSid: env('TWILIO_ACCOUNT_SID'),
  twilioAuthToken: env('TWILIO_AUTH_TOKEN'),
  twilioMessagingServiceSid: env('TWILIO_MESSAGING_SERVICE_SID'),
  twilioPhoneNumber: env('TWILIO_PHONE_NUMBER'),
  twilioWebhookAuthToken: env('TWILIO_WEBHOOK_AUTH_TOKEN', env('TWILIO_AUTH_TOKEN')),
  sinchKeyId: env('SINCH_KEY_ID', env('SINCH_SERVICE_PLAN_ID')),
  sinchKeySecret: env('SINCH_KEY_SECRET', env('SINCH_API_TOKEN')),
  sinchPhoneNumber: env('SINCH_PHONE_NUMBER'),
  sinchProjectId: env('SINCH_PROJECT_ID'),
  sinchRegion: env('SINCH_REGION', 'us').toLowerCase(),
  sinchAppId: env('SINCH_APP_ID'),
  sinchWebhookSecret: env('SINCH_WEBHOOK_SECRET'),
};

export function validateConfiguration() {
  if (!['twilio', 'sinch'].includes(config.smsProvider)) throw new Error('SMS_PROVIDER must be twilio or sinch; simulation belongs in tests only');
  if (!config.databaseUrl) throw new Error('DATABASE_URL is required');
  if (config.smsSendingEnabled && !config.redisUrl) throw new Error('REDIS_URL is required when SMS sending is enabled');
  if (config.nodeEnv === 'production' && (config.jwtSecret.length < 32 || config.jwtSecret === 'dev-secret-do-not-use-in-prod')) throw new Error('Set a strong JWT_SECRET in production');
  if (!config.smsSendingEnabled) return;
  if (!config.publicApiUrl || (config.nodeEnv === 'production' && !config.publicApiUrl.startsWith('https://'))) throw new Error('Set PUBLIC_API_URL to the external API URL, including /api');
  const required = config.smsProvider === 'twilio'
    ? [config.twilioAccountSid, config.twilioAuthToken, config.twilioWebhookAuthToken, config.twilioMessagingServiceSid || config.twilioPhoneNumber]
    : [config.sinchKeyId, config.sinchKeySecret, config.sinchProjectId, config.sinchAppId, config.sinchPhoneNumber, config.sinchWebhookSecret];
  if (required.some(value => !value)) throw new Error(`Missing required ${config.smsProvider} SMS/webhook configuration`);
}
export default config;
