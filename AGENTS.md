# SiteProof AI repository instructions

- Implement the approved phase in [the plan](docs/IMPLEMENTATION_PLAN.md). Start from the reviewed baseline and read the relevant product and engineering contracts before editing.
- Keep any local `DESIGN.md` unchanged. It is optional and excluded from Git. Apply the field UI rules in [UI and UX guidelines](docs/UI_UX_GUIDELINES.md).
- Keep the modular monolith and TypeScript strict mode. Add dependencies only for a demonstrated requirement and verify official compatibility before install.
- Enforce identity from Supabase Auth, site access in the database, private evidence storage, and atomic issue changes with audit events. Use synthetic demo records and synthetic or explicitly authorised provider inputs.
- Preserve offline drafts across retry and reload. Keep sync, AI processing and issue status independent. Keep manual reporting usable during AI failure.
- Run applicable checks, review the whole diff, and report results, risks and learning points using the [phase report](docs/DEVELOPMENT_WORKFLOW.md). Obtain user approval, then commit and push the phase branch and open a GitHub pull request. Obtain an independent ChatGPT review, address its findings and obtain explicit merge approval before merging or advancing phases. Never merge automatically.
