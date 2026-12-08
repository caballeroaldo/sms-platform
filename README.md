# SMS Platform

A shared SMS workspace for a small tax preparation and bookkeeping business: clients, templates, campaigns, conversations, and in-site notifications. Built with Next.js, Express, PostgreSQL, Prisma, Redis/BullMQ, and adapters for Twilio and Sinch Conversation API.

## Run locally

1. In `backend`, run `npm install`. Create `.env` from [.env.example](backend/.env.example) only if it does not already exist. Set `DATABASE_URL` and `JWT_SECRET`; keep `SMS_SENDING_ENABLED=false` and `SERVER_HOST=127.0.0.1`.
2. Run `npm run prisma:generate`. For an empty database, run `npx prisma migrate deploy`. For an existing database, follow [UPGRADE.md](docs/UPGRADE.md); do not reset it or overwrite its environment settings.
3. For a new installation only, set `ADMIN_EMAIL` and `ADMIN_PASSWORD`, then run `npm run db:seed`. It creates an administrator without demo contacts or messages. Existing installations keep their accounts and passwords.
4. Start the backend with `npm run dev`.
5. In `frontend`, run `npm install`. Create `.env.local` from [.env.example](frontend/.env.example) only if needed; set `NEXT_PUBLIC_API_URL=http://localhost:4000/api`.
6. Run `npm run dev` and open [the local app](http://localhost:3000).

**Local only · SMS off** must remain visible after sign-in. Local mode uses real PostgreSQL data but makes no provider calls, starts no dispatch workers, and creates no simulated sends. Redis and provider credentials are unnecessary in this mode. For a production build running locally, use `npm run build` followed by `npm start` in each app; the frontend can use `npm start -- --hostname 127.0.0.1`.

## Current controls

- **Clients:** create, edit, import CSV, review conversations, and manage consent through the shield icon. SMS status is **Consent needed**, **SMS enabled**, or **Opted out**. Imports do not grant permission.
- **Consent:** record SMS and purpose-specific permission with evidence and history. Revoking SMS also revokes other purposes; a phone change requires new permission. “SMS enabled” describes permission, while the local SMS-off switch still blocks sending.
- **Campaigns and templates:** maintain reusable content, audiences, schedules, and recurrence. Saving a schedule does not arm a send; confirmation is required. Dispatch remains disabled locally.
- **Messages:** select a client to switch conversations. The conversation and client list scroll independently, with the composer kept visible. Compose filters recipients by the selected message purpose.
- **Notifications:** the bell shows unread alerts. Read state is saved per user; replies and failures can display popups.
- **Account & security:** open the account circle for password changes, sign-out controls, and administrator staff/recovery controls.
- **Appearance:** use the login sun/moon button or account menu to switch dark/light mode. The choice persists in this browser. Outline action icons have hover labels.

## Documentation

| Guide | Contents |
| --- | --- |
| [Local testing](docs/LOCAL_TESTING.md) | Consent/account walkthrough, expected results, cleanup, and completed manual results |
| [Progress and remaining work](docs/PROGRESS.md) | Completed changes, verification, and deferred features |
| [Development and operations](docs/DEVELOPMENT.md) | Architecture, permission/session rules, recovery, automated checks, and future provider setup |
| [Upgrade instructions](docs/UPGRADE.md) | Existing database migration, data preservation, and legacy queues |

The mockup-based redesign, mobile improvements, and live provider acceptance testing remain pending. No public hosting or live SMS has been enabled.
