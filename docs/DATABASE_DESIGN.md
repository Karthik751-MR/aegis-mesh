# Core persistence

## Implemented in Alembic 0001
PostgreSQL 17 stores five domain tables plus Alembic's version marker. The database is infrastructure inside Aegis Core. No user or skill mutation routes exist.

```mermaid
erDiagram
    users ||--o{ user_roles : holds
    roles ||--o{ user_roles : assigns
    users ||--o{ skills : owns
    skills ||--|{ skill_revisions : preserves
    users {
        uuid id PK
        varchar handle UK
        timestamptz created_at
    }
    roles {
        varchar name PK
    }
    user_roles {
        uuid user_id PK,FK
        varchar role PK,FK
        timestamptz created_at
    }
    skills {
        uuid id PK
        uuid owner_id FK
        varchar status
        timestamptz created_at
        timestamptz updated_at
    }
    skill_revisions {
        uuid skill_id PK,FK
        integer revision PK
        varchar name
        varchar description
        varchar environment
        varchar schema_version
        varchar digest
        jsonb body
        timestamptz created_at
    }
```

- User IDs are random UUIDs. Handles are unique lowercase identifiers. Only viewer, operator and administrator role names are seeded. Membership pairs are unique. There are no passwords, default users or implied grants.
- A skill uses its portable UUID globally. Ownership is relational. Drafts accept new revisions. Archived skills reject them. Owner and update time share an index. The latest revision is the greatest revision number, with no duplicate current pointer.
- Every revision contains the complete validated 1.0 document, including declared verification predicates and history. Searchable metadata is checked against JSONB. SHA-256 covers sorted compact JSON using Python ASCII escaping. It identifies content only. No verification result or approval is inferred from imported claims.
- Creation timestamps use PostgreSQL transaction time. The mutable skill starts with the same update time. Writers set updated_at to database clock time when appending a revision or changing lifecycle. Immutable rows need no update timestamp. Connections use UTC and timestamps retain timezone semantics.
- All foreign keys restrict deletion. Preserve referenced revisions. Future removal must revoke access first, review retention and legal holds, then anonymize identifying fields or remove unreferenced data under a reviewed policy. Do not cascade through historical records. Review backups separately.

## Transactions and validation
Use `transaction(engine)` in aegis.core.db.connection. It owns one synchronous SQLAlchemy session, commits on success, rolls back on exceptions and closes even after failure. Repositories flush without committing. The context translates integrity failures to Conflict and driver failures to StoreError. Never expose raw driver exceptions. Keep blocking work in synchronous FastAPI handlers or workers and outside the event loop.

Core's skills repository accepts bytes via save and requires an owner UUID for save, latest, history and owned. A new skill and revision one commit atomically. Later saves lock the owner's skill row with SELECT FOR UPDATE at READ COMMITTED, reread the predecessor, check the history prefix and require the next number. The composite primary key backs up serialization. Two concurrent submissions of the same next revision yield one success. Reload after conflicts. See [skill format](SKILL_FORMAT.md) for import restrictions.

## Fedora deployment
Use [startup instructions](../README.md#phase-2a--postgresql-on-fedora). Rootless Podman runs docker.io/library/postgres:17 with the persistent aegis-mesh-pg17-data volume, private SELinux labels and a loopback-only binding. It checks project labels before reusing resources. Never relabel a home directory or system data. If 55432 is occupied, leave that service alone and provision a separate instance. The bootstrap password file is readable by the container UID inside the private 0700 .aegis directory. Protect this directory and its 0600 runtime and migration files. Loss of these files requires controlled credential recovery. Do not regenerate them against an existing volume.

For separate PostgreSQL 17 infrastructure, provision an empty dedicated database with two non-superuser login roles. Grant CONNECT and public schema USAGE to both aegis_owner and aegis_app. Only aegis_owner should have schema CREATE. Remove PUBLIC create privileges and unrelated access. Use independent randomly generated passwords. The migration grants runtime reads, skill and revision inserts and updates to skill status and update time only. Runtime cannot manage identities, alter revisions or perform DDL. Keep the administrator outside the application.

Set AEGIS_ENVIRONMENT to development, test or production. Supply AEGIS_DB__HOST, PORT, NAME, PASSWORD, POOL_SIZE, TIMEOUT and TLS using the full AEGIS_DB__ prefix on each key as in .env.example. Default pool size is four, no overflow, pre-ping enabled, connection and pool wait two seconds, lock timeout three seconds and statement timeout ten seconds. Production and non-loopback hosts require verify-full and a trusted libpq CA. Inject AEGIS_MIGRATION_PASSWORD only into the migration process. Run status and migration commands directly for external databases. Managed up/down are reserved for local development. Restart the API after credential changes. Lifespan shutdown disposes the pool.

## Migrations and recovery
Review make db-history and make db-current. Back up before changes. Run make db-migrate, then make db-check. Upgrade uses a transaction and an advisory lock. The API never updates schema on startup. Add explicit revisions under backend/migrations/versions with named constraints and reviewed grants. Use the connection-injected Alembic configuration in scripts/db.py. Compare the resulting schema against ORM metadata using Alembic check in the isolated suite.

For a local logical backup, use a new private filename outside tracked content and protect it as sensitive data. For example, from the project root with the managed database running:

```sh
umask 077
mkdir -p backups
podman exec aegis-mesh-pg17 pg_dump -U postgres -Fc aegis_dev > "backups/aegis-$(date +%Y%m%d-%H%M%S).dump"
```

Check the dump exit status and list its contents with pg_restore --list. Rehearse recovery on a separate empty instance with matching roles, using pg_restore --exit-on-error --single-transaction against the new database as a restoration operator. Verify ownership, grants, version, row counts and representative digests before switching configuration. Never restore over the original database. Store encrypted offline copies and test restoration before relying on them.

Downgrading 0001 to base drops all five tables. Only the disposable integration test calls Alembic downgrade, after confirming a new empty cluster before upgrade. For databases containing data, roll back via a compatible application release or a verified backup restored separately. Prefer corrective forward migrations.

## Planned extensions
The table below describes the later target design. See the Phase 2B extension below for implemented credentials, sessions, permissions and events. See the 0003 section for implemented policy, consent, approval and audit records. Task observations, workflow definitions, executions, outcomes and checkpoints await the recovery and adapter contracts. Provider records and vector search await measured requirements.

| Entities | Relationships and integrity |
|---|---|
| users, roles, user_roles, sessions | Unique login, salted password hash, unique membership pair, expiring hashed session handle per user |
| grants, consents | User, capability, resource ID, expiry, revoked time and policy revision. A grant cannot replace recording consent |
| resources | Owner, kind, local binding and identity. Keep bindings private and out of exports |
| providers, models | Provider has many local model manifests with capabilities, license, digest and last probe |
| skills, skill_revisions | Owner has many skills. Unique immutable (skill_id, revision), schema version, validated body, digest and review status |
| tasks, snapshots | Task pins one revision and owner. Unique (task_id, sequence), purpose, facts and provenance. Task references initial and latest snapshot in same task, expected and goal predicates |
| plans, plan_steps, approvals | Task has many plans bound to snapshot and policy. Unique step ordinal per plan. Approval binds actor, digest, scope and expiry |
| operations, checkpoints | Unique (task_id, logical_key) across replans. Intent, input fingerprint, expected output, status and inverse metadata. Checkpoint references verified operation and snapshot |
| events, audit, requests | Unique task event sequence. Append-only audit with actor, correlation ID, decision and reason. Unique actor, route and idempotency key with request digest and response reference |

## Planned crash boundary
Lock the task row, check version, insert operation intent and event in one transaction. Release before file I/O. Use an exclusive workspace lease and no-clobber local writes. Reobserve and atomically commit verified outcome, checkpoint and event. Never hold a transaction while waiting for a human.

After a crash, compare source identity and destination fingerprint to intent. Verified destination with expected source state permits reconciliation. Unchanged source with absent destination permits a newly authorized retry. Conflicts or missing evidence pause. Derive logical keys from stable input identity, rule revision and output purpose. Rebuild reports from unique verified row keys. Database rollback alone cannot restore files.

Index owner plus updated time, pending operations by status and task events by sequence. Restrict deletion of referenced revisions. Purge expired sessions and unneeded observations by retention policy. Test migrations from empty and prior versions with backup restore.

## Phase 2B · Alembic 0002
The existing five tables and revision 0001 remain intact. The following extends the Phase 2A diagram.

```mermaid
erDiagram
    users ||--o{ user_roles : has
    roles ||--o{ user_roles : grants
    roles ||--o{ role_permissions : maps
    users ||--o{ login_sessions : opens
    users o|--o{ auth_events : generates
    users ||--o{ skills : owns
    skills ||--|{ skill_revisions : preserves
    users {
        uuid id PK
        varchar handle UK
        varchar email UK
        varchar display_name
        varchar password_hash
        boolean active
    }
    role_permissions {
        varchar role PK,FK
        varchar permission PK
    }
    login_sessions {
        uuid id PK
        uuid user_id FK
        varchar digest UK
        timestamptz created_at
        timestamptz last_activity
        timestamptz idle_until
        timestamptz expires_at
        timestamptz revoked_at
        varchar reason
    }
    auth_events {
        uuid id PK
        uuid user_id FK
        varchar kind
        timestamptz created_at
    }
```

Legacy handles and owner IDs remain unchanged. Legacy users start disabled with nullable credential fields. Active users must have an email, display name and password hash. Canonical addresses are unique. No legacy account is claimed via registration. Review any future enrollment procedure separately.

The runtime may insert users, edit names and password hashes and insert viewer memberships under a PostgreSQL row policy. Only a privileged operator manages higher roles and account status. The role map is read-only to the runtime. Revocation and activity updates have column grants. Authentication events are append-only to runtime. The owner operates retention with make sessions-cleanup. This extends the original 0001 grants.

Login and authenticated requests lock the account row in the same transaction that checks credentials or session state. The database trigger revokes sessions when the account is disabled. Idle and absolute expiry are checked before use regardless of cleanup. Downgrade to 0001 removes credentials, grants, events, session history and the disable trigger. Rehearse only in isolated test databases. Never use it as ordinary account recovery.

## Phase 2C · Alembic 0003

| Relation | Authority and retention |
|---|---|
| policy_revisions | Append-only changes keyed by action and version above the compiled v1. Editor references users |
| governance_requests | UUID for proposal and independent decision. References actor, optional assigned reviewer and original session. Immutable scope digest and versions. Runtime updates state and decision time only |
| consents | At most one choice per request, inheriting actor, scope, purpose and session. Runtime updates state and revocation time only |
| governance_events | UUID, actor and subject references, action, correlation, reason and outcome. Runtime may read and insert only |

All creation and deadline timestamps use timezone-aware values. State, mode, version and independent reviewer checks supplement application transitions. Session cleanup nulls the reference, invalidating an outstanding binding on the next check. Polymorphic resource UUIDs are resolved inside Core. Foreign key restrictions preserve subjects and events. Indexes cover owner history, reviewer queues and correlation lookup. Role permission additions are listed in [governance](GOVERNANCE.md).

Use ordinary forward migration with the separate owner credential. No automatic startup migration. Downgrading 0003 deletes governance history and mappings. Keep this rehearsal strictly on disposable data. The upgrade test preserves a 0002 session and legacy revisions. Database transactions serialize decisions and related events. Deadline enforcement does not depend on cleanup.

## Phase 03A · Alembic 0004
Seven rows in role_permissions implement four AI permissions. No new table or stored prompt, model weight or generated response. Existing governance events correlate initial authorization and inference outcome. A disposable 0003 upgrade retains a pending request, live identity and two legacy skill revisions. Downgrade removes the four permission mappings and is reserved for disposable verification.
