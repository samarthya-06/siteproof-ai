# Development workflow

## Tooling and compatibility

Phase 0 observed Node 26.13.0, npm 11.20.0, Git 2.56.0, RTK 1.1.0, Python 3.14.6, pnpm 11.25.0, Bun 1.4.2, GitHub CLI 2.102.0, Docker CLI 29.9.2 and PostgreSQL client 17.11. Supabase and Vercel CLIs were absent from PATH. A Docker CLI on the host is independent of the application architecture.

Use npm and Node 26.x as the Phase 1 candidate baseline. Vercel documents support for Node 26.x, Next.js documents a 20.9 minimum, and published Vitest metadata includes Node 26.x. The official package registry exposed the following release snapshot on 3 December 2026. These are metadata checks taken before implementation. [Vercel runtimes](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions) · [Next.js setup](https://nextjs.org/docs/app/getting-started/installation) · [Vitest setup](https://vitest.dev/guide/)

| Component | Phase 0 evidence |
| --- | --- |
| [Next.js](https://registry.npmjs.org/next/latest) | 16.5.0. Accepts React/React DOM 19 and Playwright ^1.51.1 as peers. |
| [React](https://registry.npmjs.org/react/latest) and [React DOM](https://github.com/facebook/react/blob/v19.3.1/packages/react-dom/package.json) | Both 19.3.1. React DOM requires React ^19.3.1, which fits the Next.js peer range. |
| [TypeScript](https://registry.npmjs.org/typescript/latest) | 7.0.2 registry latest. Validate compatibility with Next.js, ESLint tooling and strict-mode type checking; choose a supported stable pin. |
| [Tailwind CSS](https://registry.npmjs.org/tailwindcss/latest) and [shadcn/ui](https://ui.shadcn.com/docs/installation/next) | Tailwind 4.3.5 and [shadcn CLI 4.23.1](https://github.com/shadcn-ui/ui/releases/tag/shadcn@4.23.1). Verify the matching PostCSS package and generated component dependencies. |
| [next-intl](https://github.com/amannn/next-intl/blob/next-intl@4.16.2/packages/next-intl/package.json) and [Lucide](https://github.com/lucide-icons/lucide/releases/tag/1.87.0) | next-intl 4.16.2 allows Next.js ^16 and React ^19. Lucide 1.87.0 is an upstream release; verify its React package peer before installing. |
| [Supabase JS](https://registry.npmjs.org/@supabase/supabase-js/latest) and [SSR](https://github.com/supabase/ssr/blob/v0.12.7/package.json) | Supabase JS 2.120.0 requires Node ≥22 and fits SSR 0.12.7's ^2.114.0 peer. |
| [Google Gen AI](https://github.com/googleapis/js-genai/releases/tag/v3.7.0), [Zod](https://github.com/colinhacks/zod/releases/tag/v4.6.7), [Dexie](https://github.com/dexie/Dexie.js/releases/tag/v4.4.7) | Upstream releases 3.7.0, 4.6.7 and 4.4.7. Validate runtime support and normal entry points in their implementation phases. |
| [Recharts](https://github.com/recharts/recharts/blob/v3.11.3/package.json) | 3.11.3 allows React and React DOM 19. Match its react-is peer to the selected React major. |
| [Vitest](https://registry.npmjs.org/vitest/latest), [Vite](https://registry.npmjs.org/vite/latest), [Playwright](https://registry.npmjs.org/@playwright/test/latest) | 5.1.2, 8.4.1 and 1.65.2 fit the published Node and Vite/Playwright ranges above. |

Registry DNS failed from the terminal. The table records versions recovered through official release and registry pages. Published peer ranges support the noted combinations. The full resolved dependency tree, TypeScript lint tooling, Tailwind PostCSS pairing and feature smoke checks remain open. Before each package's implementation, cross-check official releases and npm engine/peer metadata, choose stable matching versions, resolve without peer overrides, commit the lockfile only after approval, and verify with `npm ci`, `npm ls`, lint, type check, tests and build. For feature-specific packages, run a small smoke of their normal entry point. Recheck provider models with the authorised accounts as described in the AI pipeline.

Add a placeholder-only `.env.example` when the first configuration is introduced. The public Supabase URL/publishable key can be client configuration. Keep Supabase privileged keys, test credentials and AI tokens server-side. Use private GitHub hosting initially if approved.

## Git and review

1. Inspect status, current branch and full baseline. The first approved Phase 0 commit can establish `main`. For later phases start from the last reviewed baseline on a descriptive branch such as `codex/phase-1-app-shell`.
2. Implement only the approved phase. Run applicable lint, type, test and build checks. Inspect tracked and untracked changes and review correctness, security, maintainability and scope. Fix findings before reporting.
3. Share the phase report and obtain explicit approval before committing or pushing. After approval create the descriptive commit and push reviewed changes to the authorised remote. Share repository URL, branch, commit SHA and PR URL where applicable.
4. Open a GitHub pull request for the phase branch, obtain an independent ChatGPT review and address its findings. Obtain explicit user merge approval before merging and starting the next phase. Never merge automatically. Preserve unrelated work and use no force pushes or destructive resets. Creating a remote or changing its visibility requires approval.

## Phase report

Include status and delivered scope, file purposes, architecture trade-offs, request/data flow, concepts to learn, executed commands and test results, security/code review findings, limitations and risks, five interview Q&As, Git status/diff summary, proposed commit and next phase. Distinguish static review from runtime checks and mocked runs from real provider evidence.
