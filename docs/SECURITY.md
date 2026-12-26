# Proposed trust boundaries
Assume hostile imports, misleading model outputs, stale browser events, concurrent edits and interrupted writes. Trust the local OS and authenticated operator within explicitly granted scope. A compromised administrator or host is outside the guarantee.

- Bind to loopback, validate Host and Origin, restrict CORS and reject cross-site mutations. Use HttpOnly SameSite sessions, Secure with HTTPS, CSRF protection, login throttling, adaptive password hashing and revocation. Keep secrets outside Git and logs.
- Viewer sees authorized redacted history. Operator can record, propose and approve own scoped work. Administrator grants roles and resources. Deny by default, including administrators without a resource grant. Recheck ownership, consent and policy before each effect.
- Before capture show purpose, duration and tab or board. Display active recording and immediate revoke. Allowlist demo origins and semantic identifiers at source. Exclude all input values, keystrokes, clipboard, URLs, tokens, OTPs, passwords and raw DOM. No frame retention by default.
- Parse skills as bounded data. Disable remote references, code, templates with evaluation, shell and network actions. Treat document text as data. Validate proposals against independent policy and simulate transitions. Never let imports grant capabilities.
- Echo accepts opaque resource bindings under explicitly chosen roots. Reject traversal, device and network paths, alternate streams, symlinks, junctions, reparse points, hard-link ambiguity and case collisions. Use handle-relative checks and exclusive destinations. If race-safe containment cannot be established, allow preview only. Restrict to synthetic local files, cap decompression and parser resources, disable macros and escape spreadsheet formula prefixes.
- Bind approval to actor, plan digest, skill, resources, snapshot, policy and expiry. Stop cancels queued work and prevents the next operation. Reconcile any in-flight effect before reporting stopped. Never overwrite externally changed content during compensation.
- Record IDs, times, permission outcomes, reason codes and verification status. Exclude raw paths, contents, secrets and prompts. Restrict audit writes to append, review retention before capture and test redaction with synthetic canaries. Fail closed if intent logging fails.

## Phase 2A boundaries
Use the [database operations guide](DATABASE_DESIGN.md) for isolated roles and private credentials. An owner-scoped repository requires a trusted caller. It cannot authenticate users or authorize requests. Keep these operations internal. Runtime writes are limited by grants, and new connections reject superuser, role/database creation, RLS bypass and schema creation privileges. Protect the developer OS account, which controls Podman and migration files. Never log credentials, validation payloads, SQL parameters or raw driver exceptions.

## Phase 2B · Implemented controls
The [account security guide](AUTHENTICATION.md) supersedes the earlier unauthenticated shell assumptions. Login, registration, session cookies, password changes, per-request permission checks, redacted events and own-skill access are implemented. Public endpoints reveal only shell metadata, readiness and guest status. Per-resource filters apply even to administrators. Imported skills remain untrusted and inert. The service account is trusted to implement ownership. The membership insert policy is an additional database safeguard. No general tenant isolation guarantee exists for a compromised database credential.

Use only synthetic accounts in tests. Never log bearer values, password hashes, password submissions, email addresses, session headers or SQL bind values. Do not enable Uvicorn access logging, proxy header trust or debug traces for local credential traffic. Admin bootstrap must not promote an existing registration. Keep the operator terminal and backups private.

## Phase 2C · Enforcement
The [implemented matrix](GOVERNANCE.md) supersedes the proposed self-approval model above. Enforce mandatory denials first. Use authenticated owner filters, a distinct assigned reviewer, short-lived personal consent, current-password verification for policy edits and a fresh database check before consumption. Hide other owners' records even from administrators. Only redacted system events have a separate administrator view. Keep tokens and raw resource data out of all governance records. Runtime audit grants prevent updates and deletes. A privileged database operator can change data. Backups, retention, key custody, service compromise and external integrity monitoring require separate operational review.

## Phase 03A · Local inference
Require an active session, mapped role and permission, and enabled policy before provider contact. Client input cannot choose a host or arbitrary model. Use only pinned local weights, literal loopback addresses and HTTPX with trust_env and redirects disabled. Treat the local runtime and store as trusted infrastructure. Pinning inventory metadata cannot protect against a compromised server or a concurrent local replacement. The raw Ollama service is independently reachable by local processes. Never expose it to a network.

Only synthetic content is authorized for verification. The purpose field is a declaration and cannot detect sensitive text. Exclude prompts, generated text and provider errors from logs, events and browser storage. Render answers as plain text. There are no tools, generated commands or model-controlled approvals. Keep audit transactions short. A terminal write failure withholds the response but cannot undo completed compute. Session and policy checks authorize a bounded request at admission. They do not continuously monitor a running generation.

## Recovery previews

Treat every synthetic observation and proposal as untrusted. The closed action union contains no executable payloads, paths or external references. Authenticated POSTs retain Origin and CSRF checks. Duplicate JSON keys and excessive depth are rejected. Simulation uses two nonblocking worker slots per app with cooperative cancellation and cleanup. No SQL lock spans planning. Search has separate time, depth, storage and count budgets. Recheck authorization and fresh evidence in any future adapter. Only the existing redacted entry audit persists through HTTP. Offline research replay records stay private and ignored.

## Rewind local preview

[Preview authorization](CAMERA.md) covers a single short-lived browser attempt. Core rechecks current roles, policies and login. It does not receive media or device identifiers. A compromised browser can bypass client controls. Avoid sensitive surroundings, third-party scripts, browser extensions with page access and screen sharing. Release tracks locally before attempting server cleanup. Never use preview consent as permission to retain observations or perform recovery.

## Marker processing

Use the marker grant only for the current browser attempt. Keep local marker geometry and reference metadata out of audit, logs, storage and transport. Treat printed IDs as untrusted and copyable. A stable ID supplies no proof of authenticity or safety. Calibration and observed differences grant no authority to apply actions. See [limits](MARKER_VISION.md).
