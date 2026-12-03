# Database design

Use UUID primary keys, `timestamptz` in UTC, server-assigned `created_at` and `updated_at` on mutable rows, and immutable timestamps on events. Use foreign keys and checked enum values. Use restrictive deletes for audit-linked records and deactivate memberships/accounts. All scoped rows carry `organisation_id` where needed for RLS and composite foreign keys. Parent tables expose matching unique keys so a child cannot reference a parent from a different scope.

```mermaid
erDiagram
  ORGANISATIONS ||--o{ PROFILES : employs
  ORGANISATIONS ||--o{ DEPARTMENTS : configures
  ORGANISATIONS ||--o{ PROJECTS : owns
  PROJECTS ||--o{ SITES : contains
  PROFILES ||--o{ SITE_MEMBERS : joins
  SITES ||--o{ SITE_MEMBERS : authorises
  SITES ||--o{ REPORTS : receives
  REPORTS ||--o{ REPORT_MEDIA : preserves
  REPORTS ||--o| REPORT_AI : processes
  REPORTS ||--o{ ISSUES : yields
  ISSUES ||--o{ ISSUE_ATTACHMENTS : documents
  ISSUES ||--o{ ISSUE_EVENTS : records
  ISSUES ||--o{ ISSUE_COMMENTS : discusses
  PROFILES ||--o{ NOTIFICATIONS : receives
  ORGANISATIONS ||--o{ INTEGRATION_EVENTS : records
```

| Table | Fields and constraints |
| --- | --- |
| organisations | Name, active flag. |
| profiles | `id` references Auth user, organisation, display name, role enum, active flag, optional department FK scoped to organisation. |
| departments | Organisation, unique name per organisation, active flag. |
| projects | Organisation, name, status checked to Active or Archived. |
| sites | Organisation, project FK within organisation, label, active flag. |
| site_members | Unique `(site_id, profile_id)`, both FKs within organisation, active flag. |
| reports | Organisation, site, author FK, client UUID, frozen manifest fingerprint, captured time, original notes, receipt status, finalisation time, nullable confirmation time and confirmer, confirmation request digest. Unique `(organisation_id, author_id, client_report_id)`. Receipt status is Pending, Finalised or Expired. Only Finalised has a finalisation timestamp. Expired retains the idempotency identity and cannot be reopened. |
| report_media | Report FK, client media UUID, kind, digest, size, duration where applicable, validated MIME, unique private object key, receipt status. Unique `(report_id, client_media_id)`; one audio file per report. |
| report_ai | Unique report FK, status, stage, attempt counters, lease token/expiry, generation, transcript/review draft revisions, structured draft JSON, model and provider metadata, sanitised error code. Keep original provider transcript separate from reviewer corrections. |
| issues | Scoped report FK and authorisation site inherited through a composite FK, ordinal unique within report, title, description, reported location, category and priority, provenance and evidence references validated against report media, department, assignee, due date, blocking flag, status, version and work-cycle counter. Reported timestamp equals source report finalisation. |
| issue_attachments | Scoped issue FK, uploader, unique object key or validated reference to report media, kind, validated metadata, readiness, work-cycle counter for resolution uploads and optional resolution event association. Use a check for exactly one evidence source and require matching report/issue scope. |
| issue_events | Issue FK, version unique within issue, actor, event time, from/to status, reason and bounded changed fields. Append only. |
| external_identifiers | Actual FKs to mapped profile, project or site with a check for exactly one and matching organisation/entity kind. Unique `(organisation_id, provider, entity_kind, external_id)` and one mapping per local entity per provider. Order identifiers stay in integration context. |
| integration_events | Organisation, provider, operation, outcome, timestamp and correlation ID. Store sanitised diagnostics only. |
| issue_comments (P1) | Scoped issue FK, author FK, body and timestamps. |
| notifications (P1) | Organisation, recipient FK, issue FK if relevant, event kind, read time. |

Index membership lookup by profile and site, report inbox by organisation/site/finalisation, worker reports by author and time, issues by organisation/site/status and assignee/status, open issues by deadline and department, and first-resolution event lookup by issue and transition time. Index referencing FKs where needed for joins, scope checks and deletes. Validate indexes with representative queries before optimisation.

## Transactions and concurrency

- Reservation fixes the report, author, site and manifest identity. Finalisation locks the report, checks authorisation and verified media rows, and returns the same receipt on replay.
- Object writes and PostgreSQL use separate systems. Media readiness is committed after object validation and persistence. A failed database write after upload is recovered by verifying the same deterministic key and fingerprint on retry. Cleanup holds the same reservation state lock or claim before marking abandoned rows for deletion. Finalised evidence is ineligible for pending-upload cleanup.
- Confirmation locks the finalised report, validates the reviewed draft revision and all evidence references, and writes the confirmation marker, issue rows and initial Reported/Reviewed audit history together. Issue versions correspond to event versions. A same-digest retry returns existing IDs. A different confirmation conflicts.
- Updates lock the issue, check expected version, current permissions and allowed transition, then write the issue and one audit event atomically. Advance the work cycle on reopening or replacing an assignee. Resolution evidence must already be ready and match the issue, assignee and work cycle. Reopening clears assignee, department, due date and blocking flag for reassignment. Prior evidence, status history and the first resolution remain queryable.
- AI claims and results use stage-specific leases. Commit AI results under the report lock, with the same lock order as confirmation. Reject results from a stale lease or generation and results received after confirmation. If the draft revision changed during extraction, retain the human-edited revision and store any valid AI proposal separately for review.
