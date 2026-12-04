# Phase 2 operator notes

Use the approved test project `fwhnqhwssksnuyiwcahq`. In its Auth settings, disable public signup and anonymous sign-ins. The login expects email/password accounts provisioned by an operator. Copy the public URL and publishable key from the project into an ignored `.env.local` using the root example.

For the operator commands only, provide `SITEPROOF_DATABASE_URL` (direct or session pooler, with a verified TLS connection) and `SITEPROOF_SUPABASE_ADMIN_KEY` outside Git. Set `SITEPROOF_DATABASE_CA_FILE` to the CA certificate downloaded from the project’s database settings when the system trust store does not include it. The app never reads these variables. After approval, from the repository root with PostgreSQL 17+ client tools installed:

```sh
node --env-file=.env.local scripts/phase2-database.mjs migrate
node --env-file=.env.local scripts/phase2-database.mjs seed
```

The migration command applies the SQL directly in one transaction. If the project uses the Supabase CLI migration ledger, apply the same migration through the linked CLI instead. The seed refuses projects with public signup enabled, creates marked synthetic Auth accounts only, and preserves existing memberships and roles on reruns. Its generated test password stays in the ignored `.env.phase2-test.local` file.

Run the live suites against the approved project:

```sh
node --env-file=.env.local --env-file=.env.phase2-test.local node_modules/vitest/vitest.mjs run tests/access.live.test.ts
npm run build
node --env-file=.env.local --env-file=.env.phase2-test.local node_modules/@playwright/test/cli.js test tests/auth.live.spec.ts
```

The default CI commands run without project credentials. The live suites explicitly skip when the synthetic test password is absent.

## Phase 3 local workflow verification

Run `sh scripts/test-manual-sql.sh` with local PostgreSQL tools to check policies, concurrency and audit rollback on a disposable instance. For the optional authenticated Chromium test, apply both migrations to a local Supabase stack, create the seven marked synthetic Auth users, then apply `supabase/phase2-demo.sql` there. Set the local public URL and publishable key, the local server-only `SITEPROOF_EVIDENCE_STORAGE_KEY`, and `SITEPROOF_PHASE3_LOCAL_PASSWORD` in the test process. Run `npm run test:e2e -- tests/manual-workflow.spec.ts`. Playwright rebuilds against the validated URL. Local mode refuses a non-loopback Supabase URL.

## Phase 3 hosted workflow verification

After separate approval to migrate the dedicated project, apply only the Phase 3 migration with `node --env-file=.env.local scripts/phase2-database.mjs migrate-phase3`. It uses the same project checks and `verify-full` TLS as the Phase 2 operator command. If the project uses the CLI migration ledger, apply the migration through the linked CLI instead.

With Phase 3 applied and the hosted server-only evidence storage key configured, explicitly opt in to the workflow test:

```sh
SITEPROOF_PHASE3_HOSTED=1 node --env-file=.env.local --env-file=.env.phase2-test.local node_modules/@playwright/test/cli.js test tests/manual-workflow.spec.ts
```

The hosted test requires the exact HTTPS URL for project `fwhnqhwssksnuyiwcahq` and the Phase 2 synthetic account password. It creates synthetic workflow records and evidence. Local runs still require a loopback URL and `SITEPROOF_PHASE3_LOCAL_PASSWORD`.

## Phase 4 online media MVP

Apply the incremental report-media migration to a local Supabase stack for verification. It uses the existing server-only evidence key and a separate private report bucket. Run the existing disposable SQL script and the credential-gated `tests/report-media.spec.ts` alongside the manual workflow test. Local mode still uses a loopback URL and `SITEPROOF_PHASE3_LOCAL_PASSWORD`.

For the dedicated hosted project, apply Phase 4 only after separate migration approval, with the same verified-TLS connection and CA settings as Phase 3. Then run the media test with the server-only evidence key configured:

```sh
node --env-file=.env.local scripts/phase2-database.mjs migrate-phase4
SITEPROOF_PHASE3_HOSTED=1 node --env-file=.env.local --env-file=.env.phase2-test.local node_modules/@playwright/test/cli.js test tests/report-media.spec.ts
```

The hosted opt-in accepts only project `fwhnqhwssksnuyiwcahq`. The test creates synthetic reports and verifies the actual signed photo and audio bytes.

Each raw upload is capped at 3 MiB, below [Vercel’s default 4.5 MB function limit](https://vercel.com/docs/functions/limitations) and the [Supabase standard upload recommendation](https://supabase.com/docs/guides/storage/uploads/standard-uploads). Capture supports two JPEG photos and one 30-second, 16 kHz mono PCM WAV using AudioWorklet. WAV gives the server a duration derived from validated sample bytes, independent of browser-reported duration.

Pending work for Phase 4 includes Dexie, PWA installation, a persistent offline queue, background sync, and abandoned-reservation cleanup. This slice retries the unchanged report and remaining uploads in the open form. A reload or leaving the form loses the local draft.

## Phase 5 AI review drafts

After Phase 4, apply the incremental migration locally with the other migrations. For an approved hosted migration use the same verified-TLS operator and dedicated project checks.

```sh
node --env-file=.env.local scripts/phase2-database.mjs migrate-phase5
```

For hosted mock acceptance, wait until the separately approved Phase 5 migration has been applied. Configure the exact approved project URL, its public key and server-only evidence key in `.env.local`. Use the existing synthetic password file.

```sh
SITEPROOF_PHASE3_HOSTED=1 SITEPROOF_AI_PROVIDER=mock node --env-file=.env.local --env-file=.env.phase2-test.local node_modules/@playwright/test/cli.js test tests/report-ai.spec.ts
```

Playwright forces mock providers on its test web server. The hosted guard accepts only `https://fwhnqhwssksnuyiwcahq.supabase.co/`. Local runs still accept only loopback targets and use `SITEPROOF_PHASE3_LOCAL_PASSWORD`.

Production servers must explicitly set `SITEPROOF_AI_PROVIDER=mock` or `SITEPROOF_AI_PROVIDER=live`. Missing or invalid configuration leaves AI unavailable and manual review enabled. Mock transcripts and suggestions are labelled from their stored provider metadata. Local development defaults to mocks.

To list generation-capable models available to the configured Gemini account without sending evidence or generating content, run:

```sh
node --env-file=.env.local scripts/list-gemini-models.mjs
```

Live mode requires server-only `SITEPROOF_AI_PROVIDER=live`, `SARVAM_API_KEY`, `GEMINI_API_KEY` and a text-output `GEMINI_FLASH_MODEL` supporting image input and structured output. Only enable live mode with approved demo evidence. The report form starts processing after finalisation using separate foreground requests. A supervisor can resume or retry processing from the report. Review and manual confirmation stay available throughout. Background queues, advanced offline sync and autonomous actions are deferred.

The paid smoke test synthesises speech with macOS `say` and converts it with `ffmpeg`. It creates its own sample photo and notes. Run only with explicit provider-call approval:

```sh
SITEPROOF_RUN_PAID_AI_SMOKE=1 node --env-file=.env.local node_modules/vitest/vitest.mjs run tests/ai-provider.live.test.ts
```

## Phase 6 dashboard

Apply the incremental migration in a local stack for tests. The approved hosted operator command, to use only after separate approval, is:

```sh
node --env-file=.env.local scripts/phase2-database.mjs migrate-phase6
```

For deterministic browser tests, provision accounts in a disposable loopback stack and load the fixture in that local database after applying the migrations. Supply the disposable database password in `PGPASSWORD` and its port in `SITEPROOF_LOCAL_PGPORT` if it differs from 54322.

```sh
PGHOST=127.0.0.1 PGPORT=${SITEPROOF_LOCAL_PGPORT:-54322} PGUSER=postgres PGDATABASE=postgres \
  psql -X -v ON_ERROR_STOP=1 -1 -f tests/sql/dashboard-fixture.sql
SITEPROOF_PHASE6_FIXTURES=1 SITEPROOF_AI_PROVIDER=mock node --env-file=.env.local node_modules/@playwright/test/cli.js test tests/dashboard.spec.ts
```

The local test environment uses `SITEPROOF_PHASE3_LOCAL_PASSWORD` and the loopback API URL. Keep the fixture out of hosted Supabase. Its selected project has three open issues, two urgent, one overdue, two blocked sites and two first resolutions averaging three hours for 3 December 2026 in Asia/Kolkata.
