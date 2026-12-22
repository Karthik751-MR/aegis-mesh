# Proposed PostgreSQL model
Use UUID primary keys, UTC timestamps, explicit foreign keys and owner-scoped reads. Core owns all writes. Add tables incrementally via Alembic. Store typed searchable fields relationally and bounded, schema-validated fact payloads in JSONB.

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

## Crash boundary
Lock the task row, check version, insert operation intent and event in one transaction. Release before file I/O. Use an exclusive workspace lease and no-clobber local writes. Reobserve and atomically commit verified outcome, checkpoint and event. Never hold a transaction while waiting for a human.

After a crash, compare source identity and destination fingerprint to intent. Verified destination with expected source state permits reconciliation. Unchanged source with absent destination permits a newly authorized retry. Conflicts or missing evidence pause. Derive logical keys from stable input identity, rule revision and output purpose. Rebuild reports from unique verified row keys. Database rollback alone cannot restore files.

Index owner plus updated time, pending operations by status and task events by sequence. Restrict deletion of referenced revisions. Purge expired sessions and unneeded observations by retention policy. Test migrations from empty and prior versions with backup restore.
