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
