# Security model

Use verified Supabase identity for every request. Load the active profile, organisation and current memberships in PostgreSQL. Ignore client-supplied role, creator and owner. Explicitly restrict queries by organisation before applying site or record predicates.

| Capability | Worker | Supervisor | Operations | Admin/Management |
| --- | --- | --- | --- | --- |
| Site and project context | Active assigned sites | Active assigned sites | Own organisation | Own organisation |
| Original reports and evidence | Own at authorised sites | Assigned sites | Own organisation | Aggregate access only |
| Confirm reports | — | Assigned sites | — | — |
| View issues and evidence | Own-report or assigned issues at authorised sites | Assigned sites | Own organisation | Aggregate access only |
| Assign and set deadline | — | — | Own organisation | — |
| Start work and resolve | Own assignments | Own assignments | Own assignments | — |
| Verify, close, reopen | — | Assigned sites, with resolver check for verification | — | — |
| Analytics | — | — | Department workload | Organisation metrics and aggregate project drill-down |
| Account and access admin | — | — | — | Own organisation through audited admin operations |

Workers see issue status/history for their own reports and assignments. An assignee who did not author the report can see issue-linked evidence and confirmed issue details only. They cannot access the original report, audio or unlinked media through assignment alone. Assign Workers or Supervisors with active site membership, or Operations with organisation-wide site access. Resolve with an active profile and current authorisation. Production should separate account administration and analytics into distinct grants and limit delegated roles and scopes. Provision the first admin outside the ordinary UI. Keep admin grants and all account access changes server-side, with an explicit role allowlist and organisation scope. Require reauthorisation and audit for role and scope changes, and preserve at least one active admin.

## RLS and storage

Use RLS plus explicit grants for every table exposed through Supabase, with deny-by-default for anonymous access. Use narrow reads or authorised projections if row access would reveal sensitive fields. Revoke direct client writes for protected workflow tables. Use narrowly granted database functions with explicit `auth.uid()` capability checks, fixed search paths and schema-qualified references if security definer is required. Revoke default public execution. Run provider writes and storage operations through narrow server code. Never put service or provider keys in browser bundles.

| Table | Select / modification policy |
| --- | --- |
| organisations, departments | Own organisation, active profile; audited admin writes. |
| profiles | Self or own-organisation admin. Assignment uses a minimal scoped staff projection. Audited admin changes only. |
| projects, sites | Site/project predicate from matrix; use synthetic seed/admin operations for writes. |
| site_members | Own active membership or own-organisation admin; audited admin writes. |
| reports | Matrix and Finalised; pending state available to owner through sync functions only. Author with current site permission may reserve, upload and finalise. |
| report_media | Authorised evidence projection; deny direct reads of storage keys. Writes via validated report upload flow. |
| report_ai | Redacted status, transcript and drafts via report scope. Provider result writes are server-only; revision-checked edits via authorised functions. |
| issues, issue_events | Issue predicate; use sanitised projections where event fields are sensitive. Issue and event writes only through workflow functions. |
| issue_attachments | Issue evidence scope and ready state; validated uploads via assignee route. |
| external_identifiers, integration_events | Private schema or revoke authenticated grants. Server adapter only, scoped by verified organisation. |
| issue_comments (P1) | Same issue predicate; active authorised contributors can append as themselves. |
| notifications (P1) | Recipient within organisation; acknowledge own items through a narrow operation. |

Keep a private evidence bucket and deny direct authenticated object listing, reads and writes. Use the server to check relational scope and issue read links with short expiry, initially 60 seconds. Signed URLs are bearer credentials until expiry. Prevent caching, redact them from logs and avoid exposing them to analytics. Use no-store on sensitive responses and bypass such responses in the service worker.

## Threats and controls

| Threat | Control |
| --- | --- |
| Broken access control and IDOR | Match org, site, parent and record on every route and RPC. Negative tests cover cross-site, cross-org, expired/revoked access and mismatched media IDs. |
| Malicious uploads | Bound body bytes while reading, verify container/signature, decode with resource/pixel limits and validate duration. Reject SVG and active content. Serve only validated media with safe content types. Strip photo metadata from derivatives sent to AI. |
| Prompt injection and hallucination | Treat content as data, provide no AI tools or credentials, validate schema and evidence, and require authorised review. |
| API and cost abuse | Cap request size, rate-limit expensive actions by account and organisation using the database, bound retries and disable AI when budgets are reached. Reject cross-origin state changes with an Origin check and same-site session cookies. |
| Duplicate submissions and races | Frozen IDs, unique keys, leases and versioned transactions. Test retries after lost responses. |
| Sensitive data disclosure | Minimise payloads, redact logs, limit retention, keep synthetic fixtures and scope all read links. Offline storage is readable by trusted same-origin app code and subject to device access. Reduce XSS exposure with CSP and safe text rendering. |

Use short session lifetimes as supported by the selected Auth setup and recheck active access after refresh. Review pending objects and provider data retention before deployment. A revoked user may still have local copies or an unexpired signed URL.
