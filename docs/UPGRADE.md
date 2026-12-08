# Upgrade an existing installation

## Apply changes safely

1. Back up PostgreSQL and stop the old backend/worker. Keep `SMS_SENDING_ENABLED=false`; do not overwrite an existing `.env` with an example file.
2. In `backend`, install dependencies and run `npm run prisma:generate` and `npx prisma migrate status`.
3. If the database already has the original tables but no Prisma migration history, compare it with the original baseline **before** marking that baseline applied. Do not execute baseline table-creation SQL over existing tables. Only after a match is verified:

   ```sh
   npx prisma migrate resolve --applied 20261208000000_baseline
   ```

   An installation with migration history does not need this resolve step. For an empty database, use the normal migration deployment directly.
4. Run `npx prisma migrate deploy`. Never use a reset or schema push as a shortcut for upgrading existing data.
5. Review environment settings using `backend/.env.example` and `frontend/.env.example`. Keep the local API on loopback. `JWT_EXPIRES_IN=7d` is explicit; legacy numeric values mean seconds.
6. Build and restart each app. Sign in again: browser localStorage tokens and older tokens without a server session are retired. Existing account passwords are unchanged. Confirm **Local only · SMS off** remains visible.
7. Review Clients through the shield icon and use [LOCAL_TESTING.md](LOCAL_TESTING.md) for acceptance checks. Do not bulk-grant permission based on contact imports or historical sends.

See [README.md](../README.md) for startup commands and [DEVELOPMENT.md](DEVELOPMENT.md) for environment behavior and future live-provider setup.

## Migration history

| Migration | Purpose |
| --- | --- |
| `20261208000000_baseline` | Original PostgreSQL schema |
| `20261208010000_sms_reliability_notifications` | Provider/dispatch tracking, recurrence anchors, notifications, and request/event deduplication |
| `20261208020000_consent_account_safeguards` | Current permission states/evidence, message purpose, server sessions, hashed recovery tokens, authentication throttles, and account disabling |

The consent migration labels historical keyword events without treating them as verified current permission: older events did not snapshot the phone number. Current permissions default to unknown; existing opt-out flags remain intact. Review the supporting record before recording a new grant. Session storage changes require a fresh sign-in, not a password reset.

## Upgrade performed locally

On December 8, 2026, the configured local database matched the original baseline. Private custom-format PostgreSQL backups were created before the reliability and consent/account upgrades. User, client, outbound-message, inbound-message, and consent counts remained unchanged; the consent upgrade preserved counts of **2/7/22/6/4** respectively.

Existing message content/delivery statuses and passwords were not rewritten. The consent migration adds required-purpose metadata to existing messages, including marketing campaigns. Backups contain private records and remain outside the repository. Temporary integration-test services used isolated data and were removed after verification. Live sending remains disabled.

## Legacy sends before any future live use

Review existing `PENDING` and `QUEUED` rows and the previous Redis queue before enabling workers. The current worker uses `message-queue-v2` and does not replay old Redis jobs. A legacy queued row may already have reached a provider; check provider records before resending. Historical simulated or incorrect delivery statuses cannot be reconstructed reliably from application records alone.

Do not enable live sending as part of an upgrade-only check. A future live test needs public HTTPS callbacks, verified credentials/senders, Redis, recorded recipient permission, and a controlled recipient. An already submitted text cannot be recalled.

## Provider references

- [Twilio Message resource](https://www.twilio.com/docs/messaging/api/message-resource)
- [Sinch Conversation callbacks](https://developers.sinch.com/docs/conversation/callbacks)
- [Sinch Conversation getting started](https://developers.sinch.com/docs/conversation/getting-started)
