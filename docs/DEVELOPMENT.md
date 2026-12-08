# Development and operations

This guide describes the current implementation. Start with [README.md](../README.md), use [LOCAL_TESTING.md](LOCAL_TESTING.md) for manual checks, and consult [PROGRESS.md](PROGRESS.md) for unfinished work.

## Architecture and boundaries

Browser → authenticated Express API → PostgreSQL. When live sending is enabled: due-message reconciliation → Redis/BullMQ → worker → selected SMS provider. Signed provider callbacks record inbound replies and delivery updates. All staff share one client/message workspace.

- `frontend/lib/api.ts` calls the backend exclusively. Do not reintroduce runtime mock APIs, object-spread mock overrides, synthetic sends, or an in-memory database. Earlier mock overrides made newly created clients disappear after refresh. Provider stubs belong only in isolated tests.
- `backend/prisma/schema.prisma` and `backend/prisma/migrations/` are the canonical schema/history. Preserve existing records; use additive migrations and [the upgrade procedure](UPGRADE.md).
- Provider secrets, database access, consent enforcement, and dispatch stay on the backend. Public frontend settings are limited to the API URL in `frontend/.env.example`; backend variable names are in `backend/.env.example`.
- `backend/src/app.ts` builds the app without starting workers. `backend/src/index.ts` starts the executable service. Local mode defaults to loopback and starts no dispatch workers.
- Routes use shared validation/response helpers. `RequestError` produces expected HTTP errors; unexpected errors return a generic server error. Forms share `frontend/lib/hooks/useForm.ts` where appropriate.
- Read `frontend/AGENTS.md` before frontend work; its bundled Next.js documentation instruction remains in effect.

## Consent rules

The shield icon on Clients records a permission grant or revocation with purpose, source, collection time, evidence/reference, operator, and phone snapshot. API history is append-only. Current states are `UNKNOWN`, `GRANTED`, and `REVOKED`; the legacy opt-out flag is preserved as an additional block.

| Send type | Required permission |
| --- | --- |
| Ordinary conversation reply | SMS |
| Compose | SMS plus the selected purpose, if different |
| Marketing campaign | SMS and Marketing |
| Other current campaign categories | SMS |

Appointment and birthday permissions can be recorded and selected for Compose; automated appointment/birthday triggers are not implemented. New/imported clients default to unknown permission. Historical sends and absence of an opt-out do not establish a grant. Legacy events without a phone snapshot remain available for review without automatically granting current permission.

Revoking SMS revokes all purposes and fails pending messages. Verified STOP-family keywords use this path; START/UNSTOP restore SMS only. New grants must be collected after a revocation or phone change. Changing a phone resets current permissions and fails pending messages. CSV imports refresh tax-season fields for existing clients without overwriting identity, permissions, or opt-out state.

`backend/src/services/consent.ts` contains the shared checks. Queue creation, scheduled sends, campaign counts, and dispatch enforce permission. Messages retain their required purpose so later template edits cannot remove it. Already submitted messages cannot be recalled.

## Message behavior

- HTTP send handlers save `PENDING` messages; they do not call a provider. A browser idempotency key makes a repeated ordinary send reuse its saved result. Campaign dispatch claims are transactional.
- When enabled, the worker reconciles due rows every 10 seconds, rechecks permissions/cancellation, and records provider acceptance as `SENT`. Authenticated receipts establish `DELIVERED` or `FAILED`.
- Only explicit provider rate-limit rejections retry automatically, with three total attempts. Timeouts and interrupted dispatch can have unknown outcomes; check provider records before resending.
- Confirm **Send** to arm a scheduled campaign. Confirmed recurring campaigns schedule future runs using UTC calendar time, with month-end dates clamped. Campaign completion means dispatch finished, not that every text was delivered.
- Templates support `firstName`, `lastName`, `name`, `phone`, and `email`. Missing values or unsupported placeholders block dispatch. Appointment dates must currently be literal content.
- Inbound/outbound directions remain distinct. Non-text Sinch events do not become empty SMS bubbles. Unknown-number replies create an Unknown sender client for review.
- Notifications persist with per-user read state and poll every 10 seconds. Inbox threads poll every 12 seconds.

## Accounts and local recovery

Sessions use HttpOnly cookies backed by `user_sessions`. API authentication checks the current database account and session. Cookie-authenticated mutations require the configured frontend origin. Logout revokes the current session; logout-all, password changes, and recovery revoke every session for that account. Disabled users cannot sign in, recover, or use existing sessions.

New/reset passwords require at least 12 characters and at most 72 UTF-8 bytes. Existing passwords are unchanged. Administrators create staff accounts without replacing their own sessions. Disabling/enabling staff or issuing recovery links requires the administrator's current password. Enter it and select **Verify password** to enable the controls; they lock again after each action. The verification endpoint is administrator-only and rate-limited, and each management request still checks the password on the backend. Administrator accounts cannot be disabled through the account screen. Public registration defaults off; the optional register route still requires an administrator.

Recovery is administrator-assisted; there is no email delivery service. The private link expires after 30 minutes and works once. Only its hash is stored; the secret uses a URL fragment rather than a page-request query. Issuing a replacement invalidates earlier links. Account and consent changes are audited without passwords or recovery tokens in audit details.

If the administrator is locked out, run this on the trusted local backend host:

```sh
cd backend
npm run account:recover -- your-admin@example.com
```

The command prints a private recovery link. Give it only to the owner; no password changes until the owner submits the reset form.

PostgreSQL stores login throttles across restarts. Defaults are 10 attempts per normalized account and 100 per client IP per 15-minute window; successful attempts also count. Security-sensitive actions have separate limits. `LOGIN_ATTEMPT_LIMIT` and `LOGIN_IP_LIMIT` configure login limits. Keep `SERVER_HOST=127.0.0.1` and `SMS_SENDING_ENABLED=false` locally.

## Automated checks

From the repository root:

```sh
npm --prefix backend test
npm --prefix backend run build
npm --prefix frontend test -- --runInBand --watch=false
npm --prefix frontend run lint
npm --prefix frontend run build
```

In `backend`, run `npx prisma validate` for schema validation. Builds may need network access for the existing Google Fonts. If a development watcher hits the system file limit, use the local production build/start workflow from the README.

Integration tests require a **disposable** PostgreSQL database whose name ends in `_test`. Create it and apply migrations to that database first. Supply its connection string through `DATABASE_URL` for the migration command, then through `TEST_DATABASE_URL` for the suite. Use a dedicated Redis instance/database for `TEST_REDIS_URL` to include the real-queue check. Never point these variables at the working database or queue.

```sh
cd backend
# Set TEST_DATABASE_URL and TEST_REDIS_URL in this shell to isolated test services.
DATABASE_URL="$TEST_DATABASE_URL" npx prisma migrate deploy
npm run test:integration
```

The test configuration refuses an unguarded database, uses test-only provider adapters, and does not load production provider credentials. Without `TEST_REDIS_URL`, the real-queue check is skipped. Tests modify their fixtures; shut down temporary services and remove the disposable database when finished. Test counts and observed results are recorded in [PROGRESS.md](PROGRESS.md), not inferred from a build alone.

## Future live-provider setup — deferred

Keep sending disabled until live testing is explicitly scheduled. Localhost cannot receive provider callbacks from the public internet.

1. Prepare a public HTTPS backend address and same-site frontend/API arrangement for cookie sessions. Set `PUBLIC_API_URL` to the external API base including `/api`, and `FRONTEND_URL` to the browser origin. Set `SERVER_HOST` appropriately for that deployment.
2. Select one outbound provider with `SMS_PROVIDER=twilio` or `sinch`; both callback routes remain supported. Configure the corresponding variables in `backend/.env.example` and Redis. Use Twilio's sending-account signing token, or Sinch's project/app and webhook HMAC secret.
3. Configure the callbacks below. Review legacy pending/queued messages using [UPGRADE.md](UPGRADE.md). Before real sends, verify recorded recipient permission and review provider account/sender setup.
4. Only when authorized to send real messages, enable `SMS_SENDING_ENABLED=true`, restart, and verify one controlled recipient end to end. Real provider acceptance remains unverified.

| Provider | Callback relative to `PUBLIC_API_URL` |
| --- | --- |
| Twilio inbound | `/webhooks/twilio/inbound` |
| Twilio status | `/webhooks/twilio/status` |
| Sinch inbound and delivery reports | `/webhooks/sinch` |

Ordinary SMS uses composed text, without a provider content-template override. Sinch uses Conversation API key ID/secret credentials; XMS service-plan credentials are different. Legacy environment names remain aliases for existing Conversation API values. Each message records its provider.

Deployment, monitoring, automated backups/restore checks, automated release checks, and broader security/accessibility review remain future work. No production-readiness claim is implied by local checks.
