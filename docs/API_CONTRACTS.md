# API contracts

Planned same-origin JSON routes under `/api` use the verified Supabase session. Binary upload routes accept one bounded file per request. Validate input with Zod and enforce scope and invariants again in the database. IDs are UUIDs, timestamps are ISO 8601, and list endpoints use bounded cursor pagination. Successful writes return canonical IDs and state. Errors return `{code, requestId, fieldErrors?}` with a localisable code. Use 400 for malformed input, 401 for expired session, 404 for inaccessible resources, 403 for an action denied on a visible resource, 409 for conflicts and 413/415 for media limits. Use 429/503 with a retry hint where applicable.

| Method and path | Request and result |
| --- | --- |
| GET /sites | Active authorised sites with project labels. Worker uses the response to refresh the local site snapshot. |
| POST /reports | `clientReportId, siteId, capturedAt, notes?, media[]`. Each media entry has stable client UUID, kind, size, MIME and SHA-256. Require notes or media. Reserve and return report ID, receipt state and uploaded media IDs. Changed frozen manifest on same key returns 409. |
| PUT /reports/{id}/media/{mediaId} | Binary body for a reserved slot. Verify bytes and return readiness. Same bytes return existing readiness. |
| POST /reports/{id}/finalise | Return `reportId, finalisedAt` once the manifest is ready. Replays return the same receipt subject to current permissions. |
| GET /reports and GET /reports/{id} | Author or authorised staff see finalised records, processing state and permitted evidence metadata. List supports status, site and project filters where applicable. |
| POST /reports/{id}/ai | Author, supervisor or Operations within scope requests one eligible stage. Return status and revision, or running with retry hint. Release failures into the documented state. |
| PATCH /reports/{id}/drafts | Author or supervisor submits revision-checked proposed edits. Return new revision. Limit edits to unconfirmed reports and preserve source transcript and evidence. |
| POST /reports/{id}/confirm | Supervisor submits reviewed manual or AI-derived draft set and expected draft revision, using zero when no draft exists. Return confirmed issue IDs and statuses. |
| GET /issues and GET /issues/{id} | Scoped issue rows, filters, detail, history and permitted evidence metadata. |
| PUT /issues/{id}/attachments/{attachmentId} | Assigned employee uploads validated resolution evidence while In Progress. Return stable evidence ID, scoped to that issue, uploader and current work cycle. Same bytes replay safely. |
| POST /issues/{id}/actions | `action, expectedVersion` and action-specific fields such as assignee, department, due date, evidence IDs, notes or reopen reason. Return new version/status. Refresh after version conflict. |
| GET /media/{id}/access | Authorise the evidence and exact parent before issuing a short-lived signed read URL. Return with `Cache-Control: no-store`. |
| GET /analytics | Management and Operations receive their permitted aggregates and an `asOf` timestamp. Operations receives workload only. Accept date range and project filters. |

## Business lifecycle

Reported means a finalised original report is in the inbox. Confirmed issue rows appear at Reviewed. Confirmation records Reported (at source finalisation, attributed to the author) and Reviewed (at confirmation, attributed to the reviewer) as one atomic creation. Each row represents a separate concern. An unreviewed report stays in the report inbox.

| From | To | Actor and condition |
| --- | --- | --- |
| Reported | Reviewed | Supervisor for the site confirms a nonempty valid draft set. |
| Reviewed | Assigned | Operations selects active department and employee authorised for the site, plus a deadline. |
| Assigned | In Progress | Active assigned employee with current issue access starts work. |
| In Progress | Resolved | Same assignee provides resolution notes and at least one ready photo uploaded for this resolution cycle and scoped to this issue. |
| Resolved | Verified | Authorised supervisor checks evidence. The current cycle's resolver cannot verify their own resolution. |
| Verified | Closed | Authorised supervisor closes after verification. |
| Resolved, Verified or Closed | Reviewed | Authorised supervisor supplies a nonblank reason. Record reopening and return to the assignment queue. |

Operations may update assignment, priority, deadline and blocking flag in Assigned/In Progress with version checks and an audit event. A changed assignee during In Progress returns the issue to Assigned, with one event and an explicit reassignment reason. Every other status jump, unauthorised actor, stale version, unsigned-off draft, and missing required evidence or reason is rejected without an issue or audit change.
