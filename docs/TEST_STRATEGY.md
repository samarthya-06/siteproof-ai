# Test strategy

Run deterministic checks on synthetic fixtures in CI. Use real Supabase policies in a dedicated test environment with at least two users per relevant scope, two sites and two organisations. Use the authenticated role for access tests and a seed identity for setup only. Keep a repeatable seed and use a clean namespace or test project per run.

Use the `.test` suffix before the file extension for Vitest unit and integration tests. Use `*.spec.ts` under `tests/` for Playwright.

| Layer | Coverage |
| --- | --- |
| Vitest unit | Allowed/invalid transitions and actor rules, schema and unknown evidence IDs, mismatched source types, multiple independent drafts, manual fallback, language message integrity, retry classification and metric date boundaries. |
| SQL / API integration | RLS and protected function grants per role, unauthorised cross-site/cross-org access, correct parent for signed URLs, late provider results after confirmation and concurrent human edits, expired reservation replay, upload replay after interruption, finalise retry with lost response, concurrent confirmation and actions, rollback of issue/audit writes, private bucket denial, account revocation. Assert rows and events as well as status codes. |
| Playwright | Worker begins at 360px, changes locale to Hindi/Marathi, captures fixture photo/audio with PWA shell and fake permissions, persists offline across reload, reconnects once and retries, reviews drafts and tracks issues. Supervisor confirms, Operations assigns, worker resolves, supervisor verifies/closes/reopens and management sees expected counts. Exercise manual-only and auth-expiry paths. |
| Device smoke | Inexpensive Android Chrome, installability, camera and microphone prompts, playback, emitted codec, 30s cutoff, intermittent connection, quota pressure and offline app restart. Check iOS Safari fallback, keyboard focus, text wrapping and Android screen reader feedback. |
| Opt-in provider evaluation | Synthetic or explicitly authorised recordings and images with approved accounts. Keep separate from mocked CI and report real results only for the fixtures executed. |

For analytics seed a project with zero issues, equal-to-cutoff deadline, null deadline, two blockers on one site, two closed issues and one later reopening. Assert half-open date range membership and that a second resolution does not increment first-resolution count.

## Voice evaluation

Start with 12 clips, three each in Hindi, Marathi, English and code-mixed speech. Include quiet and safe simulated background noise, quantities, millimetres, distinct floor numbers, domain terms and multiple issues. Add Gujarati smoke coverage. Keep clips ≤30 seconds, with reference transcript, annotated issues, source references and expected quantities/units. Include a photo with ambiguous context to test unsupported claims. Keep private recordings outside Git.

- Compute word error rate as substitutions + deletions + insertions divided by reference word count. Specify Unicode normalisation, punctuation handling and segmentation. Report by language and noise, with denominators.
- Match proposals to annotated issues and count missed and extra issues. Measure exact critical fields and quantities/units after deterministic normalisation, including missing values in the denominator.
- Count unsupported factual claims per reviewed output and report sample size. Review provenance manually for ambiguity.
- Record per-stage request count, HTTP failures, p50/p95 latency with sample size, configuration, audio duration and available token counts. Estimate cost using measured usage and the dated rate for that account. Include retries.
- Review evidence before choosing thresholds. Demo acceptance requires manual fallback on every provider error fixture and human confirmation for every confirmed issue. Phase 0 provides an evaluation plan.
