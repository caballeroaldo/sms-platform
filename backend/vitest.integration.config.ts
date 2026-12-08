import { defineConfig } from 'vitest/config';
const database = process.env.TEST_DATABASE_URL;
if (!database || !new URL(database).pathname.endsWith('_test')) throw new Error('Set TEST_DATABASE_URL to a dedicated database ending in _test. The development database is never used by tests.');
export default defineConfig({ test: {
  environment: 'node', include: ['tests/*.test.ts'], setupFiles: ['./tests/setup.ts'], fileParallelism: false,
  testTimeout: 20000, hookTimeout: 20000,
  env: { NODE_ENV: 'test', LOGIN_ATTEMPT_LIMIT: '500', LOGIN_IP_LIMIT: '1000', DATABASE_URL: database, JWT_SECRET: 'isolated-test-secret-with-more-than-32-characters', PUBLIC_API_URL: 'https://sms.example.test/api',
    REDIS_URL: process.env.TEST_REDIS_URL || '', SMS_SENDING_ENABLED: 'true', SMS_PROVIDER: 'twilio', TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'test-webhook-token', TWILIO_WEBHOOK_AUTH_TOKEN: 'test-webhook-token',
    SINCH_PROJECT_ID: 'test-project', SINCH_APP_ID: 'test-app', SINCH_WEBHOOK_SECRET: 'test-sinch-secret', ALLOW_REGISTRATION: 'false' },
} });
