# Progress and remaining work

Updated December 8, 2026. Current scope: a shared SMS workspace for a small tax preparation/bookkeeping business. The app runs locally; live SMS and public hosting remain disabled. [README.md](../README.md) is the entry point; [DEVELOPMENT.md](DEVELOPMENT.md) owns technical behavior and [LOCAL_TESTING.md](LOCAL_TESTING.md) owns the manual walkthrough.

## Completed

### Persistence and SMS reliability

- PostgreSQL-only runtime data and one canonical Prisma schema with additive migrations. Retired frontend mock APIs, runtime demo databases, provider fallbacks, duplicate schema/lockfile, and ad hoc connection scripts.
- Stable client/template/campaign forms, validated template categories, CSV import, and explicit schedule timestamps.
- Durable/idempotent send requests, claimed campaign dispatch, delayed sends, recurrence, cancellation, terminal failure reporting, and provider tracking. Provider acceptance is distinct from confirmed delivery.
- Authenticated Twilio/Sinch callbacks, event deduplication, monotonic delivery updates, and correct inbound/outbound inbox counts/order.
- Persistent in-site notifications for replies, failures, campaign summaries, and imports, with independent per-user read state and notification links/popups.

### Consent and account safeguards

- Explicit SMS and purpose-specific grants/revocations, evidence, source, collection time, operator, phone snapshots, and append-only API history. Imports do not grant consent; legacy contacts without verified permission require review.
- Shared queue/schedule/campaign/dispatch checks, separate marketing permission, STOP/START behavior, and phone-change invalidation. Required message purpose survives later template edits.
- Correct Clients labels: **SMS enabled**, **Consent needed**, and **Opted out**.
- HttpOnly, revocable server sessions; origin checks; logout-all; password changes; persistent login throttles; administrator staff creation/disable/enable; and single-use, expiring local recovery links. Existing passwords are unchanged.

### Interface updates

- Dark slate and matching light mode across pages, login, fields, forms, dialogs, and status styling, with a saved browser preference.
- Login-only header cleanup and removal of unnecessary login scrolling.
- Circular account menu and notification bell with unread badge.
- Consistent outline icons and hover labels for record actions; neutral dashboard icon styling; aligned card footers and matching header-button sizing.
- Messages fits the viewport with independent list/thread scrolling and a visible composer. Client selection updates the conversation and URL immediately; switching recipients resets the composer.

## Verification and data preservation

The latest implementation verification passed **131 tests**: 10 backend unit, 86 isolated PostgreSQL/queue integration, and 35 frontend tests. Frontend lint, both production builds, Prisma validation, and local-only startup checks passed. This documentation cleanup does not represent another execution of that entire suite.

Browser checks covered sign-in, corrected statuses, consent/history controls, account security controls, and earlier theme/layout/message-switching changes. Account/consent mutations were tested in a disposable database with test-only provider adapters and isolated Redis; temporary test services were removed. No real SMS was sent. The manual walkthrough remains available for user acceptance testing.

Before the consent/account migration, a private database backup was taken. User/client/outbound/inbound/consent counts remained **2/7/22/6/4**. Existing message content/statuses and passwords were preserved. Historical simulated or inaccurate delivery statuses cannot be reconstructed from application records alone; review provider records before trusting or resending them. See [UPGRADE.md](UPGRADE.md).

## Remaining work

- Mockup-based redesign, mobile layouts (especially Messages), and a broader accessibility review.
- Public HTTPS hosting/callback configuration, Redis deployment, real Twilio/Sinch acceptance tests with controlled recipients, and provider account/sender setup review.
- Deployment/release automation, monitoring, and automated database backup/restore verification.
- Appointment data, automated reminders, birthday/holiday triggers, and their scheduling interfaces. Recording purpose-specific consent does not implement these automations.
- Media messages, broader account/profile preferences, and audit-log/export screens.

## Documentation consolidation

Removed nine superseded files: three root-level implementation/refactoring reports, two old architecture/provider notes, and four duplicate memory explanations. Their useful architecture, data-persistence rationale, and remaining scope now live in the development guide and this record. `memory/MEMORY.md` points to the canonical guides; frontend agent instructions remain intact.

An obsolete provider note contained a credential and was removed. Treat the credential as exposed and rotate it before configuring live access; deleting a tracked file does not remove it from Git history. No provider configuration was changed as part of the documentation cleanup.
