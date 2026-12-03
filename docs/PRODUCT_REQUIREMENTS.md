# Product requirements

SiteProof gives workers, supervisors, engineers, procurement and other office teams one record for installation issues that would otherwise be spread across chats, calls, photos and voice notes. The primary user has an inexpensive Android phone, intermittent connectivity and limited time for typing. Build one worker-to-management workflow end to end.

## P0 acceptance

| User | A successful demo shows |
| --- | --- |
| Worker | Employee sign-in, assigned sites, English/Hindi/Marathi, installable mobile app, camera/gallery, optional text and up to 30 seconds of voice with playback and re-recording. Reports survive a reload offline, sync on reconnect while active or by retry, and appear in report tracking. The worker can correct proposed details and record progress and resolution evidence for assigned work. |
| Supervisor | Site inbox, original evidence and transcript, review/edit/confirm multiple drafts from one report, verify evidence, close and reopen with a reason. A report is reviewable when AI fails. |
| Operations | Filter by project, site, status and priority, assign employees and departments, set deadlines, track progress and view department workload. |
| Admin/Management | Organisation-scoped metrics and project drill-down. Access is checked for every record and media request. |
| Demo operator | Synthetic accounts and sites from a mock integration, real Sarvam and Gemini on approved demo inputs, manual fallback, automated core checks and an approved Vercel demo. |

Categories are Quality defect, Material shortage, Incorrect material, Drawing mismatch, Installation issue, Site readiness, Logistics, Safety concern, Customer request and Other. Priorities are Low, Normal, High and Urgent. Departments use configured values. AI may propose each field. An authorised human confirms issue creation, assignments, deadlines and priority. Surface a safety escalation cue at capture, review and issue detail. Tell users to contact qualified site personnel and follow the site's emergency procedure immediately. An offline save is never an emergency notification. Supervisors verify corrective work within their scope. Structural certification is outside the product's remit.

P1 includes notifications, comments, targeted Realtime updates, evidence-backed daily briefs, recurring issue analysis, PDF/CSV exports, progress reporting and duplicate suggestions. P2 includes QR scanning, regional-language speech output, push, advanced integrations, predictive analytics, automated escalations and rework cost analysis.

## Metric definitions

Apply authorised organisation/project filters first. Read one consistent database snapshot with server time `asOf`; store timestamps in UTC and convert selected local dates into a half-open range `[start, end)` in Asia/Kolkata. Current-state cards use current records and display their snapshot time. The date range applies to completion metrics.

| Metric | Rule |
| --- | --- |
| Active projects | Count projects with `status = active`, including projects with zero issues. |
| Open / urgent / overdue | Open means current status other than Closed. Urgent is the open subset with Urgent priority. Overdue is the open subset with a non-null deadline strictly before `asOf`. |
| Blocked installations | Count distinct sites with an open issue explicitly flagged `blocks_installation` by Operations. |
| Project-wise breakdown | Count open issues by project and current status, including zero-count authorised projects. Drill-down applies the same filters. |
| Department workload | Count open issues by current department, with a separate unassigned group. |
| Resolved issue count | Count distinct issues whose first transition to Resolved occurred within the selected range. Later reopenings remain visible in current-state counts. |
| Mean resolution time | Average elapsed hours from Reported timestamp to first Resolved for the same cohort. Display an empty state for an empty cohort. |
| Recurrence (P1) | Count issues reported within the range by project and confirmed category. Show groups with two or more issues and link to their records. Counts describe recurring categories. |
| Daily brief (P1) | Give AI a dated snapshot and approved issue references. Display numbers directly from the snapshot. Require references for qualitative claims and fall back to the deterministic metrics if validation fails. |

## Synthetic walkthrough

Meera reports from assigned site Cedar Court, Tower B, with connectivity disabled. She photographs a labelled practice fixture and records a Marathi/English note: “तिसरा मजला, two clamps missing, base channel drawing शी जुळत नाही.” She selects Submit, sees **Saved on this phone**, reloads and sees the same queued report. On reconnect, a retry produces one server report. Sarvam preserves the original-language transcript. Gemini proposes a shortage and a drawing mismatch. Supervisor Ravi compares the source evidence, corrects the floor label, and confirms two independently tracked issues. Operations assigns the shortage to procurement and the mismatch to engineering, each with a deadline. Assigned staff record progress and resolve with notes and photos. Ravi verifies the evidence and closes both. When a later drawing discrepancy appears, Ravi reopens that issue with a reason, returning it to the assignment queue. The dashboard shows one open issue and two first resolutions for the selected day. Repeat with AI disabled to demonstrate manual drafting from the same capture inputs.
