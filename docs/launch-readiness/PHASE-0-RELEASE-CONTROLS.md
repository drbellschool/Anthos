# Phase 0 release-control verification (R01–R03)

## Scope and current release status

Current deployed production remains READY on `52ccca5f98817a73efdc00706248d3724d00679a`, Vercel `dpl_9LMyuiLGdzLUkwryr9YbkqQnZzxY`. Main is an ancestor with no independent changes. Draft PR [#149](https://github.com/drbellschool/Anthos/pull/149) targets the active production source branch. Do not merge or promote this review without owner review. No existing customer route, content, data, provider credentials or billing was modified.

The latest inspected review SHA `7e866d40e4ed15cd1f1e66f6960d8433de3f2290` passed 880/891 general tests (11 skipped, no failures) and all fidelity workflow jobs, including current tracker desktop/mobile. [General CI](https://github.com/drbellschool/Anthos/actions/runs/52973572078) still failed the original Atlas release gate. [Fidelity CI](https://github.com/drbellschool/Anthos/actions/runs/52973572146) passed; it is not software certification.

### Verified follow-up, exact candidate 5ca70e7090e298d3c4ee70ee1d74c908ccdd4865

- [Application CI](https://github.com/drbellschool/Anthos/actions/runs/53006020975/job/164123805787): 895 tests, 884 pass, 0 fail, 11 registered historical skips, zero unexpected skips.
- [New aggregate release gate](https://github.com/drbellschool/Anthos/actions/runs/53006020975/job/164124027207): correctly failed on mandatory legacy certification, 5.x software certification and unaccepted 2027 release register. No evidence of native Vercel enforcement yet.
- [Fidelity CI](https://github.com/drbellschool/Anthos/actions/runs/53006024919): all jobs passed, including exact [source rollback rehearsal](https://github.com/drbellschool/Anthos/actions/runs/53006024919/job/164123818872), green current/fallback Git tree recovery, synthetic restore, current browser smoke and tracker browser (general job).
- [Review preview](https://threefold-preview-4hjpgf2mc-the-mind-s-eye.vercel.app/admin/) READY, immutable `dpl_G9p6tipEkTVjJPyGJ7j27HtJyzJh`, preview target only. Actual production retains its original custom-domain aliases. Sign-in required to inspect native Vercel release settings. Owner review and actual platform hold outstanding.

These are results for the named tested SHA, not certification of subsequent edits. No R01–R03 criterion has been marked verified.

## R02 — distinct regression and certification evidence

The [legacy skip register](LEGACY-SKIP-REGISTER.json) lists all 11 literal old UI assertions and exact replacement test titles, explains why the assertions cannot apply to the currently served browser UI, and identifies later acceptance work. Originals have not been deleted or converted to passing no-ops. The runtime TAP auditor fails on missing, unregistered or extra skips. The legacy API and admin handlers are still present; the retired HTML is not proof of safe server retirement. Current user privacy, individual completion, real carrier parity and human editorial acceptance remain mandatory.

The existing `atlas-release-gate` is unchanged. The new `production-release-eligibility` job runs even if its dependencies fail, are cancelled or skipped; it rejects missing/non-success general and focused checks, invokes the original legacy and 5.x software verifiers, and requires accepted P0/operational release evidence. Native Vercel promotion checks must also require `fidelity`, `source-recovery`, `phase0-rollback-source`, and `comic-schema-rehearsal` on the exact deployed commit. The general workflow now also runs on production source branch pushes, not just main and PRs.

**Important:** CI alone is not a production traffic lock. GitHub reports no required status checks on `feature/anthos-5-fidelity` and no repository rulesets. The existing production deployment was READY although its general workflow was red. We must configure actual native deployment checks and verify a failing candidate is held; no claims of enforcement yet. The new workflow is a review-branch proposal, not a modification to live project settings. Exact deployed SHA, branch and project ownership must be checked before policy configuration.

### Required promotion policy (owner review before applying)

- Vercel project `threefold-preview`, environment Production only: require `production-release-eligibility` and the named fidelity, source-recovery, phase0-rollback-source and comic-schema-rehearsal checks. No force promotion or bypass.
- Require reviewed GitHub PRs on the actual production source branch and main; do not require merely successful preview deployment as proof of release certification. Apply rules in the account UI if the connection lacks repository administration permission.
- Verify a failed release check holds a staged candidate without production-domain assignment. Use isolated non-customer preview or staged build only after approval; do not test by deliberately breaking live traffic.
- Only then can production enforcement be recorded as verified. If platform capabilities prevent setting checks, stop and record the gap; never report success based solely on repo workflow presence.

### Legacy Atlas versus Phase 0 exit

Existing 5.x mapping remains binding. The Atlas certification script requires real-model/human evidence, and 5.x software certification requires later milestones. The Phase 0 contract remains unchanged unless Adam explicitly approves a new contract version distinguishing green engineering jobs and demonstrated fail-closed production promotion from actual release certification. Such a revision would not weaken any paid-launch or legacy cutover condition. Do not mark R02 complete just because the release lock correctly rejects the candidate.

## R01 — non-destructive recovery / rollback runbook

| Role | Exact Git SHA | Vercel immutable deployment |
|---|---|---|
| Current production | `52ccca5f98817a73efdc00706248d3724d00679a` | `dpl_9LMyuiLGdzLUkwryr9YbkqQnZzxY` |
| Previous READY rollback target | `5cea21983022901574a71f655e22526cb9d77665` | `dpl_7zWV7JkVK8o8uk5ALNXU6Lao8htU` |

Both were reported READY and rollback eligible in Vercel during the read-only inspection. This is not proof of restored production. The separate source recovery job checks candidate ancestry, exact current/fallback Git trees, validates required source files in isolated detached worktrees, and leaves the checkout unchanged. The existing synthetic comic-schema restore job is independent and uses disposable data.

**Before an authorized production change:** verify custom-domain alias and current deployment ID; compare source branch to latest main, review all checks/current SHA, confirm prior deployment remains rollback eligible, verify no incompatible DB migration or queue change, confirm owner authorization and incident responder.

**If an authorized rollout needs rollback:** confirm desired prior immutable production ID and current environment; stop rollout, use Vercel rollback to that exact approved deployment (not preview), inspect production alias reassignment/health, confirm no unexpected messages/charges or schema state change, preserve logs and record new incident. Do not roll back database or backups without separate approval and tested recovery. After rollback, review auto-assignment settings before any subsequent promote. Read-only inventory and isolated Git recovery are completed separately from actual traffic rollback; a safe platform-level rehearsal remains outstanding.

## R03 — preservation and review

The canonical issue #4 remains the source of product scope and its historical body is preserved. The evidence tracker adds Phase 0 findings and reviewed candidates without claiming verification. Existing 5.x legacy mapping and 16 operational gates remain intact. Review the actual proposed dashboard and accept the exact tested implementation before marking any criterion complete.

## Owner-approved R02 contract decision (December 31, 2026)

Adam approved the versioned R02 engineering-foundation versus paid-release acceptance distinction and platform safeguard configuration. The original criterion is retained in ROADMAP.json contractRevisions and historical evidence. Engineering green alone does not verify R02: native required checks must fail closed. Atlas, 5.x software/content certification, P0/operational evidence and owner approval remain mandatory for paid launch. The exact review SHA 583e0acedd7e768c830564fec1d069957deae8cc passed application and fidelity suites (884 passed, 11 classified skips, zero failures) while aggregate release eligibility and Atlas certification remained red. The review is not proof of production enforcement; no gate has been waived.

### One-time internal admin maintenance candidate (not a paid release)

The separate `phase0-admin-maintenance` check rejects any changed path outside the explicit Phase 0 admin, test, CI, or documentation allowlist relative to the pinned deployed source. It also fails on failed or missing application/focused tests. This check alone is not permission to promote; verify all four exact-candidate fidelity/recovery jobs, exact Git and deployment identity, no customer route or API/configuration mutation, READY and authenticated staged production behavior, owner authorization for internal maintenance, and safe rollback inventory. Do not modify or treat the mandatory `production-release-eligibility` check as passed. No standing promotion exception is established.
