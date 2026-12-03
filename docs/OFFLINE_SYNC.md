# Offline sync

Use a manifest and a versioned service worker on HTTPS. Precache a public offline capture shell, its build assets, fonts and locale messages. Keep Auth, private APIs, signed media URLs and personalised HTML or React server responses network-only. Confirm the shell is ready on first online setup. After that, an offline reload lands on the shell and uses the last local account and site snapshot. Clear old public caches after updating and preserve IndexedDB through schema migrations.

## Local data and states

Use one Dexie database keyed by authenticated user and organisation, with reports, media blobs, cached site labels, queue status, attempt counts and next retry time. Persist editing drafts and atomically freeze the report metadata and media on submission. Generate report and media UUIDs once. Only say “Saved on this phone” after the Dexie transaction succeeds. Quota errors preserve the form and prompt freeing space or reducing media. Browser persistence requests are best effort.

| State | Allowed next state and trigger |
| --- | --- |
| Editing | Saved locally after successful durable submit, or discard with explicit confirmation. |
| Saved locally | Uploading after foreground session/identity checks and upload claim. |
| Uploading | Synced after canonical finalisation receipt; Failed on network, access or validation failure. A stale claim becomes Failed on resume. |
| Failed | Uploading on eligible retry, or discard with explicit confirmation. Permanent validation errors allow copying the draft into a new submission after correction; access-denied drafts remain private and unsent. |
| Synced | Terminal for this client report. Release local media only when the canonical receipt is saved. |

## Replay and recovery

1. A visible client triggers sync on initial resume, online/visibility events or manual Retry. Connectivity hints are advisory. Use a per-user IndexedDB lease to reduce work across tabs; server idempotency remains authoritative if it expires.
2. Verify the refreshed online session still belongs to the draft's account. The server rechecks access at reservation, each upload and finalisation. On session expiry, pause and ask for sign-in to the same account. On revoked site access, pause with a clear message.
3. Reserve with the frozen manifest, upload only missing media slots, then finalise. Interrupted uploads retry by slot rather than by byte range. Provisional limits are two photos and one audio clip per report, 3 MiB per file and 30 seconds of audio. Compress photos before freezing the manifest and preserve the resulting submitted bytes as evidence.
4. Retry network/429/503 failures with jittered exponential backoff and a cap of three automatic retries per foreground run. Honour provider-independent server retry hints and allow manual retry. Block permanent errors until action is taken. Save the server receipt and clean up local blobs in the same Dexie transaction. A lost finalise response is safe to replay.
5. Server receipt moves Pending → Finalised only after verified media persistence and current authorisation. Abandoned pending reservations can be marked expired during scheduled operational cleanup after a retention window chosen in Phase 4. Keep an identity tombstone and return a specific conflict to old retries, with an explicit user action to submit a copy under a new UUID.

Reject finalisation of expired or incomplete reservations, raw state edits by clients and retries under a different account. Non-authorised sync requests cannot advance server state.

## Shared devices and limits

On logout or account switch, clear caches and local state for the prior user. If drafts are pending, offer Cancel, Sync first, or explicitly discard before completing logout. Session expiry locks transmission and preserves drafts for the same account. Offline access after setup relies on device trust and last-known account state. Site revocations become visible when connectivity returns. IndexedDB can be evicted by the browser, app data clearing or OS pressure. Background tab throttling and mobile OS termination can pause retries. P0 promises retry while active and local capture. AI processing requires connectivity.
