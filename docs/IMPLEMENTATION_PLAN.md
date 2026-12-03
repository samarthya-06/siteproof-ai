# Implementation plan

Each phase is reviewed independently and depends on approval of its predecessor. Estimates and external account availability must be revisited after the first working slice.

| Phase | Dependency and deliverable | Acceptance and checks |
| --- | --- | --- |
| 0. Foundation | Existing workspace. Product, architecture, security, UX, test and delivery documents. | Review all links, role and state consistency, preservation of DESIGN.md and Git status. |
| 1. App shell | Approved Phase 0. Next.js strict TypeScript, pinned npm tooling, Tailwind, shadcn/ui, Lucide, next-intl, localised worker navigation and CI basics. | Page renders at 360px in all three locales; lint, type check, build and Playwright shell smoke pass. Verify resolved peers before committing lockfile. |
| 2. Access and context | Phase 1 and approved Supabase test setup. Auth, migrations, organisation/site scope, synthetic fixtures and mock integration. | Sign-in and scoped site lists work. RLS, protected grants, inactive users and cross-site/org negatives pass in the test database. |
| 3. Manual vertical slice | Phase 2. Online text reporting, manual review and confirmation, assignments, resolution evidence, verification, closure and audit. | End-to-end works with AI disabled. Test invalid transitions, private media, concurrent confirmation and audit rollback. |
| 4. Worker capture and sync | Phase 3. Camera/gallery, bounded voice recording, installable PWA, Dexie queue and idempotent uploads. | Reports survive offline reload and foreground retry without duplicates. Verify interrupted uploads, lost receipts, logout, revocation, quota and physical-device formats. |
| 5. AI drafts | Phase 4 and approved API accounts. Sarvam and Gemini adapters, stage state, validation, provider tests and manual fallback. | Real approved clips/images produce reviewable drafts. Record evaluation results. Mock malformed/unsupported evidence, multiple issues, timeout, security and quota cases in CI. |
| 6. Metrics and demo | Phase 5. Deterministic Recharts dashboard, project drill-down, demo rehearsal and approved Vercel deployment. | Compare seeded metrics to exact expectations. Run full E2E, localisation, mobile and access checks. Demonstrate both offline capture and provider failure. |

P1 and P2 are separately authorised after P0. If time is short, complete the online manual slice first, then carry the same workflow through offline capture and provider-assisted review.

## Deferred Phase 1 review findings

- Phase 3: introduce separate Report and Issue domain types when implementing database-backed workflows.
- Phase 4: add Android mobile emulation, touch interaction and media permission tests.
- Subsequent frontend work: add keyboard navigation and focus-obscuration checks.
- Device verification remains pending for physical Android and screen readers.

## Decision gates

- Phase 1 confirms stable package pins, npm peer resolution, compatible TS tooling and 360px locale rendering.
- Phase 2 selects approved Supabase environment, credential handling and provisioning for synthetic users.
- Phase 4 measures browser output, validates the media limit against deployment request limits and chooses abandoned-upload retention. Use staging/verification for signed direct uploads only if the small-file route is insufficient.
- Phase 5 verifies model entitlements, provider retention terms, budget, timeouts and physical-device recordings.
- Phase 6 requires review of demo access, provider terms and hosting quotas before creating or linking deployment resources.
