# Project reference

- [Project README](../README.md): local setup and documentation index.
- [Development and operations](../docs/DEVELOPMENT.md): backend-only persistence, messaging/consent/session rules, recovery, and automated checks.
- [Progress](../docs/PROGRESS.md): completed changes, verification, and remaining work.
- [Local testing](../docs/LOCAL_TESTING.md): consent and account walkthrough.
- [Upgrade](../docs/UPGRADE.md): preserve existing data and review legacy queues.

Runtime data comes from the authenticated backend and PostgreSQL. Do not reintroduce mock API overrides or simulated sends; these previously caused disappearing clients and misleading SMS results. Live sending remains disabled locally. This index replaces the duplicate historical memory notes.
