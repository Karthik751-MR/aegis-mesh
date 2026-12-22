# Local account and session guide

## Registration and access
Use the loopback Vite origin http://127.0.0.1:5173. Choose Create account and supply a printable display name of 1–80 characters, email address and matching passphrases. The server trims names and email addresses. email-validator checks syntax without delivery checks. Aegis uses a case-insensitive ASCII mailbox and lowercases the entire address with an ASCII domain, including IDNA conversion. No provider-specific alias folding. The address is unverified. Do not use it to establish ownership of a mailbox or external organization.

Registration accepts only display_name, email and password. A database unique constraint and PostgreSQL conflict handling produce one account even under concurrent registration. Both accepted and duplicate requests return 202 and the same message. A duplicate cannot overwrite credentials. Sign in separately. Incorrect credentials, unknown addresses and disabled users get the same 401. Only the display name can be edited. No recovery links, mailbox verification, OAuth or MFA are implemented.

## Passwords
New passwords accept 15–256 Unicode code points including spaces. No trimming, composition rule or silent truncation. Password managers and paste are supported. Use a fresh passphrase for password changes. The current password is verified before all sessions are revoked. The login verifier uses a dummy Argon2id hash for unknown accounts and upgrades obsolete parameters after successful login.

[OWASP password storage guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) gives a 19 MiB, two-pass, one-lane minimum for Argon2id. We use 64 MiB, three passes and one lane with [argon2-cffi](https://argon2-cffi.readthedocs.io/en/stable/api.html) and library-generated salts. Five sequential hash/verify pairs on the Fedora development laptop averaged 108 ms per operation. Peak process RSS was 87,548 KiB including the interpreter. A two-slot semaphore bounds concurrent password operations in this single worker. Re-measure before deploying elsewhere. See [OWASP authentication guidance](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html).

## Session lifecycle
Each successful login issues a fresh secrets.token_urlsafe(32) bearer value and revokes a prior cookie if present. PostgreSQL stores a SHA-256 digest and a separate non-secret UUID for device management. No bearer is returned in JSON or kept in browser storage. The cookie aegis_session is host-only, HttpOnly, SameSite Strict, restricted to /api/v1 and has Max-Age equal to the absolute lifetime. HTTPS enables Secure. Local development and isolated tests use HTTP loopback. Production settings reject HTTP origins and require verified database TLS. Browsers share cookies across ports on a host. Trust all local services or use a dedicated host and HTTPS.

Core checks active status, revocation and both deadlines on every protected request. The default idle limit is 30 minutes to bound unattended access. The absolute eight-hour limit requires another login after a working day. AEGIS_IDLE_SECONDS and AEGIS_ABSOLUTE_SECONDS configure new sessions. Protected API activity refreshes the idle deadline at most once per minute, capped at absolute expiry. Passive /auth/me polling and the public shell do not extend sessions. This coarse accounting can end an idle session up to a minute early. Security lists active sessions, lets you revoke another session and offers Sign out everywhere. Disabling a user revokes their sessions in the database even if later reactivated.

The UI checks identity at startup, on focus and every 15 seconds while active. Cross-tab messages signal revalidation without conveying identity or secrets. Private queries use the account UUID and are removed on identity loss. A 401 requires sign-in. During connectivity failures the UI withholds private pages and retries. Revocation takes effect on the next server check. Already displayed information may remain visible until a client refresh. See [OWASP session management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) and [cookie attributes](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie).

## Browser and API boundary
For all POST, PATCH and DELETE requests require the configured exact Origin plus X-Aegis-CSRF set to 1. This is the [OWASP custom request header technique](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html) for browser APIs. The value is a marker. A foreign HTML form cannot set it and cross-origin JavaScript requires an approved preflight. Credentialed CORS allows only the configured origin. POST and PATCH use application/json. Requests use bounded Content-Length without chunked transfer. Limits are 8 KiB for account requests and 256 KiB for skill documents. Use the provided proxy and never enable wildcard credentialed CORS. CSRF controls do not protect against script execution in the trusted origin.

Registration, login and password changes share sliding 60-second windows of 10 attempts per canonical address and 60 per direct source, including successful attempts. Exceeding a window returns 429 with Retry-After 60. No permanent lockout. Forwarded addresses are ignored by the supplied Uvicorn launcher. The development proxy shares a source across users. Per-process counters reset on restart. Before scaling, review trusted proxy handling and use a shared limiter.

## Role and permission matrix
Required roles were seeded in 0001. Repeated upgrades safely initialize the permission mappings in 0002. Permissions are the union of current memberships, reloaded on each request. See [OWASP authorization guidance](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html).

| Active account | Self profile, sessions and own events | skills.read and skills.write for own drafts | events.review |
|---|---|---|---|
| No role | Yes | No | No |
| Viewer, registration default | Yes | Yes | No |
| Operator | Yes | Yes | No |
| Administrator | Yes | Yes | Yes, redacted |

No role gives access to another owner's skills. Archive status blocks revisions. The administrator event endpoint requires both administrator membership and events.review. Editing an inert draft grants no execution rights. Phase 2C adds the [governance permissions](GOVERNANCE.md#baseline-matrix).

## Operator procedures
Run make create-admin from a trusted local terminal with the migration role available. Supply a new address and name interactively. Password entry uses getpass twice, rejects fallback echo and accepts no command arguments. Existing identities are never promoted. The administrator and bootstrap event commit together. There are no default credentials. To disable access, an authorized database operator can set users.active to false for the verified UUID in a reviewed transaction. No browser endpoint edits roles or status.

Run make sessions-cleanup periodically under operator control. It deletes revoked and expired sessions and purges events older than 90 days. Events contain only a UUID, optional internal user reference, timestamp and event kind. No raw request or device details. Review retention, backup access and privacy requirements before real use. Keep migration and bootstrap secrets inaccessible to the deployed runtime. Do not expose Vite publicly. Production requires separately reviewed TLS termination, host and origin configuration, secret isolation, monitoring, registration policy, abuse controls and independent security assessment.
