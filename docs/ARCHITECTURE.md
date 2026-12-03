# Architecture

One Next.js App Router application on Vercel. Feature modules own reporting, issues, analytics, access and integrations. Keep route handlers thin, business rules in shared server modules, and authorised data changes in PostgreSQL functions. Worker screens use client components for camera input, MediaRecorder, Dexie and sync. Server-render protected office screens where useful.

```mermaid
flowchart LR
  W["Worker PWA"] --> D["Dexie drafts and media"]
  SW["Service worker"] --> W
  W --> N["Next.js routes and server modules"]
  O["Office and management UI"] --> N
  N --> A["Supabase Auth"]
  N --> P["PostgreSQL, RLS and transactions"]
  N --> S["Supabase private Storage"]
  N --> T["Sarvam speech-to-text"]
  N --> G["Gemini structured extraction"]
  N --> I["Read-only integration provider"]
```

1. An authenticated worker loads assigned sites. A public, versioned offline shell opens the local capture interface after first successful setup.
2. Local submission writes report metadata and media to IndexedDB. Authenticated sync reserves a server report, uploads individual files, then finalises the report after persistence checks. Office users see only finalised reports.
3. Once finalised, an authorised active client can request processing in bounded stages. PostgreSQL leases protect concurrent attempts. Sarvam transcribes and Gemini proposes drafts. The original report remains reviewable throughout.
4. A supervisor confirms the draft set or writes a manual set. One transaction creates the confirmed issues and their audit events. Operations assigns them independently. Assignees record corrective work. A supervisor verifies, closes or reopens.
5. PostgreSQL derives dashboard counts from authorised records and events. Recharts visualises those values. A later optional AI brief uses the same deterministic snapshot.

Three independent state machines govern [local/server receipt](OFFLINE_SYNC.md), [AI processing](AI_PIPELINE.md) and [issues](API_CONTRACTS.md). One report can be synced, have failed AI, and still produce closed issues via manual review.

## Technology choices

- TypeScript strict mode, Tailwind CSS, shadcn/ui, Lucide, next-intl and Zod. Use React bundled with the selected Next.js release range. Use native MediaRecorder, file input, manifest and service worker, plus Dexie for the local database.
- Supabase PostgreSQL, Auth, RLS and private Storage. Add Realtime only if an inbox refresh requirement justifies it. Use user-scoped sessions for normal operations and narrow privileged code for validated storage, provider results and account administration.
- Sarvam REST and official Google Gen AI SDK behind typed server-only contracts. Use Vitest, Playwright and GitHub Actions. Use npm and a lockfile. Production runtime and compatibility gate are in [development workflow](DEVELOPMENT_WORKFLOW.md).
- Keep reporting and AI processing separate across HTTP requests. An active client can resume processing after an interrupted request. A workerless deployment trades unattended processing for simpler hosting. Manual review remains available.

## Assumptions and decisions to revisit

The demo has one organisation, one role per employee and explicit memberships for workers and supervisors. Model organisation IDs now and test a second synthetic organisation for isolation. Operations and Admin/Management access is organisation-scoped. Production may need per-department/project delegation, multi-role grants and separation of admin and analytics privileges. Phase 2 selects the hosted/shared test environment and account provisioning approach. Phase 4 verifies recording formats on physical Android and the supported iOS fallback. Phase 5 verifies actual model availability, quota, retention terms and runtime budgets. Production privacy and retention requirements need stakeholder review before real field data is accepted.
