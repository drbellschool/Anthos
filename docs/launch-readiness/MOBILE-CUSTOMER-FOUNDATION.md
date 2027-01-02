# Mobile-first Anthos development — January 1, 2027
Owner direction: commit and publish working increments to the actual Anthos product. Customers use cell phones, SMS and sign-in links, not an email authentication flow. The former Phase 1 review PR #150 is superseded; its work and evidence are retained as history, not deployed. The Quality Lab is not a dependency; disposable CI fixtures are only automated engineering tests.

## First production-development increment
- Reuse verified standard registration and existing Telnyx transport. A backend-issued, one-use 10-minute link creates a revocable seven-day device session. The browser never supplies a customer identity; opt-outs and issuance limits are enforced.
- Each spouse must separately confirm the reciprocal verified pair. Existing pilot invitations remain supported. Connection withdrawal revokes the new session-scoped activity handoffs, not old pilot links.
- Today shows actual active Discovery and Paraclete state, with no fabricated completion, migration of existing pilot data, or email-account creation.
- All new database objects are additive with denied direct client access. The new route is enabled only on the existing production project. No automated live SMS delivery until a member actively requests it.
- R04–R07 are in progress; R08–R09 require durable month and real progress denominator. The complete Phase 0–5 roadmap and paid-release eligibility checks remain governing. Owner authorization for live development is not certification for a paid launch. Preserve prior deployment for rollback. Verify the exact commit, database matrix, existing product test suites and published route before reporting a deployment; record evidence under canonical issue #4.
