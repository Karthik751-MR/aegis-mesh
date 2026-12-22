# Proposed local HTTP API
Prefix /api/v1. JSON over loopback, same-origin session cookie and CSRF token for mutations after login. IDs are opaque UUIDs. Use UTC RFC 3339 timestamps. Derive actor from session. Reject unknown fields. Require Idempotency-Key on job creation and execution commands. Repeat identical requests with the original result, reject changed bodies under the same key. Require If-Match with the current task ETag on existing-task mutations except stop.

| Method and path | Request → response |
|---|---|
| GET /health | Public minimal liveness → 200 status |
| POST /sessions, DELETE /sessions/current | Local credentials → 201 session and CSRF token, logout → 204 |
| POST /consents, DELETE /consents/{id} | Scope, purpose, expiry → 201 consent ID, revoke → 204 and stop capture |
| POST /grants | Administrator, actor ID, resource, capability, expiry → 201 grant |
| GET /models | Authorized capability and availability list → 200 |
| POST /skills/validate | Skill document → 200 diagnostics without persistence |
| POST /skills | Reviewed document → 201 skill ID, revision and digest |
| POST /tasks | Skill ID, revision, scoped resource IDs, consent ID where needed → 201 task, state and ETag |
| POST /tasks/{id}/observations | Adapter evidence, timestamp and sequence → 201 snapshot revision |
| POST /tasks/{id}/plans | Snapshot revision and weight profile → 202 job ID, dry run only |
| GET /tasks/{id} | 200 state, revision, job status, current plan steps, cost, reasons and pending approvals |
| POST /tasks/{id}/approvals | Plan digest, scope and decision → 201 expiring decision ID |
| POST /tasks/{id}/execute | Plan and approval IDs → 202 job ID after revalidation |
| POST /tasks/{id}/stop | Empty body → 202 cancellation requested, read task for confirmed stop |
| POST /tasks/{id}/resume | Checkpoint ID → 202 reconciliation and new preview |
| POST /tasks/{id}/rollback | Verified operation IDs → 202 inverse preview requiring separate approval |
| GET /tasks/{id}/events?after=0 | 200 ordered redacted events, next cursor and verification evidence IDs |

Lifecycle follows observing → planning → awaiting_review → guiding or executing → verifying → succeeded. Unexpected evidence returns to planning. Pause, stop and failure remain distinct. Only trusted local readers can confirm effects. Browser evidence is restricted to guidance. A job acknowledgement never certifies completion.

Errors contain code, safe message, request_id and optional field pointers. Use 401 for missing session, 403 for denied action, 404 for invisible resource, 409 for conflicting state or key, 412 for stale revision, 413 for excessive size, 422 for invalid semantics and 503 for unavailable required hardware. On stale preview reload evidence and plan again.
