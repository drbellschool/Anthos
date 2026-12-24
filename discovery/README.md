# Discovery & Direction — release plan

Status: draft rehearsal only. The public preview uses fictional data in browser memory. Reload clears answers. Do not enter real personal information. No SMS, AI, storage, booking or customer enrollment is enabled.

## Verified integration points (production audit, 2026-12-13)
- Existing deployment: threefold-preview; anthos.love; source branch feature/anthos-5-fidelity.
- Existing Supabase tables: anthos_petals (12), couples, couple_members, couple_discovery_sessions, couple_discovery_answers, couple_discovery_activity_briefs. Discovery rows and canonical couple/member rows were empty during the audit.
- Existing admin studio and comic pipeline are not modified. Do not create another Vercel project.
- Existing per-question discovery model stores independent actual/predicted answers and explicit share flags. Do not use it as an unverified monthly authorization mechanism.

## Benchmark
- [x] Eight authored Money & Stewardship prompts with explicit purpose and reflection.
- [x] Mobile rehearsal, fictional partner, independent-answer comparison and consent gate.
- [x] Shared task proposal merge; conservative budget/time/date intersection; no auto-approval.
- [x] Unit test source for validation, consent, comparison direction and planning boundaries.
- [ ] Human editorial review, accessibility and device QA; CI result must be checked.
- [ ] Content library/version management and admin Discovery Studio.
- [ ] Add month/session identity and immutable survey versions to existing data model through reviewed migration; confirm actual petal slug.
- [ ] Establish verified active couple membership and per-spouse authentication; no plain bearer token alone for sensitive responses. Hash any invite token, enforce expiry/revocation, bind to identity, avoid URLs in logs/referrers; no client service key.
- [ ] Server-side draft save, revision control, submit, consent and revocation. Atomic check of both members' consent to the exact submitted revision before any reveal or downstream handoff. No preview data in production. RLS and service-side authorization tested across couples.
- [ ] Explicit sharing controls per response and planning category, ability to skip without punishment, lifecycle and deletion policy. Do not expose private notes or predictions to Paraclete. Private solo data requires separate permission.
- [ ] Shared task approvals by both members; proposal, duration, deadline, schedule and completion states; no unilateral scheduling.
- [ ] Paraclete integration using only approved inputs; confirm budget, childcare and availability; no booking or spending without separate explicit approval.
- [ ] Sophia synthesis with non-scoring language, no diagnosis, no inferred private facts. Show approved discoveries on existing dashboard.
- [ ] SMS provider and opt-in verification, one link per spouse and deduplicated reminders, STOP/opt-out, no SMS until approved and tested.
- [ ] Author and human-review remaining eleven themes against canonical petals.
- [ ] E2E two-couple isolation, concurrent submissions, revision/withdrawal, link expiry, no shared data without approval, failure recovery, no comic regressions.
- [ ] Isolated Quality Lab pilot before production migration or deployment.

Rehearsal path: /discovery/ on the feature branch preview; this is not a live customer URL. Node tests: node --test tests/discovery-direction.test.mjs.
