# SiteProof AI

SiteProof AI is a mobile-first field operations demo for glass and aluminium railing installation. It connects worker reports, supervisor review, corrective work and aggregate management reporting. It is an independent interview project with synthetic accounts, sites and evidence.

## Run locally

Use Node 26 and npm. For the authenticated workflows, start an isolated Supabase database, apply the migrations in order, and provision the synthetic accounts. Follow the [database operator guide](supabase/README.md) for credentials, seeding and migration commands.

```sh
npm ci --strict-peer-deps
cp .env.example .env.local
npm run dev
```

Fill in the local Supabase URL, publishable key and server-only evidence key. Open [localhost:3000](http://localhost:3000/en-IN/login) and sign in as a provisioned employee. An admin or Operations user can open **Dashboard** from the workspace navigation.

## What works

- Workers submit notes, photos and voice recordings online. Supervisors can review evidence, edit AI or manual drafts and explicitly confirm issues.
- Operations assigns work and deadlines. Assignees resolve issues, and supervisors verify, close or reopen them. Evidence is private and accessed via short-lived signed URLs.
- Management sees project and status aggregates. Operations sees department workload. A single PostgreSQL snapshot supplies the dashboard, which uses Recharts and textual counts. Current metrics use the snapshot time. Completion counts and mean duration use the first resolution and the selected Asia/Kolkata dates.
- The interface supports English, Hindi and Marathi. Mock mode is available for demos and tests. Live AI uses Sarvam for transcription and Gemini for draft suggestions when configured and approved.

Next.js handles authenticated pages and API routes, next-intl handles localisation, and Supabase Auth, Postgres RLS and private Storage enforce access. Narrow SQL functions implement state transitions and aggregates. See the [architecture](docs/ARCHITECTURE.md), [metric definitions](docs/PRODUCT_REQUIREMENTS.md#metric-definitions) and [security model](docs/SECURITY_MODEL.md).

## Tests and screenshots

```sh
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
sh scripts/test-manual-sql.sh
```

Phase 6 local verification passed lint, typecheck, build, SQL regressions, 32 Vitest tests and 16 Chromium tests. Eight hosted access tests, one paid AI smoke test and four hosted browser sign-ins were skipped. Credential-free CI runs the standard browser checks. Workflow, dashboard and live provider checks are gated. The [operator guide](supabase/README.md#phase-6-dashboard) describes the isolated fixture setup. For screenshots, open the admin dashboard with synthetic data and select a populated project. Capture desktop at 1280×960 and mobile at 360×800 after the charts render. Capture the aggregate view only and exclude credentials and signed URLs from shared screenshots.

## Restricted Vercel demo

These steps require deployment approval and an approved existing Vercel project. Prepare a clean checkout with the reviewed Phase 6 commit. Use the repo root, Next.js framework, Node **26.x**, Fluid Compute, and the checked-in `vercel.json`. Git-triggered deployments are disabled. In **Security → Deployment Protection**, enable **Vercel Authentication → All Deployments**, with no public exceptions. Grant access only to approved reviewers. Use provisioned Supabase synthetic accounts, with public and anonymous signup disabled. [Vercel protection](https://vercel.com/changelog/protect-production-deployments-for-free-on-every-plan) · [Node 26 support](https://vercel.com/changelog/node-js-26-lts-is-now-generally-available-on-vercel)

Set these for the **Preview** environment of that project:

| Environment variable | Value |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://fwhnqhwssksnuyiwcahq.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | That project's publishable key |
| `SITEPROOF_EVIDENCE_STORAGE_KEY` | That project's server-only private evidence key |
| `SITEPROOF_AI_PROVIDER` | `mock` for the restricted demo |

Keep operator database and Auth Admin secrets and synthetic passwords outside Vercel. The workflow function has a 40-second runtime limit. AI is limited to three attempts per stage and at most 20 claims per employee and 100 per organisation per Asia/Kolkata day, including retries and mocks. Manual review stays available when a limit is reached. Enable live credentials only after separate approval, with provider quotas and approved synthetic inputs. [Vercel function duration](https://vercel.com/docs/functions/configuring-functions/duration)

After separate approval and the reviewed database migration, link the existing protected project and deploy a preview. Replace the project, team and URL variables with the approved values.

```sh
npx --yes vercel@65.8.0 link --project "$SITEPROOF_VERCEL_PROJECT" --scope "$SITEPROOF_VERCEL_TEAM"
npx --yes vercel@65.8.0 deploy --scope "$SITEPROOF_VERCEL_TEAM"
npx --yes vercel@65.8.0 curl /en-IN/login --deployment "$SITEPROOF_PREVIEW_URL"
```

Verify that the preview requires Vercel authentication, then verify Supabase sign-in and the management dashboard with an approved reviewer. [Vercel CLI deployment](https://vercel.com/docs/projects/deploy-from-cli)

## Known limitations

Offline drafts across reloads, PWA installation, background sync, exports, and AI-generated briefs remain deferred. AI suggestions can fail or need correction. Physical-device and hosted Phase 6 acceptance are separate from the local automated checks.
