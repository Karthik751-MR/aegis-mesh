# Governance in Aegis Core

Core owns the decision and the transaction. Ghost, Rewind and Echo remain planned adapters. A model, document or browser may propose an action. Only authenticated Core services resolve a resource, obtain policy facts and check prerequisites. No provider or device is needed.

## Follow a request

1. Sign in and open Governance → Simulator. Select Camera access, Rename 50 files, Permanent deletion or My own skill. The four results are REQUIRE_CONSENT, REQUIRE_APPROVAL, DENY and ALLOW under version 1.
2. To try a persistent record, open My requests → Browser tab. Confirm the request, then grant session consent explicitly. Under Consents revoke it. The request closes as INVALIDATED. Review the correlated events. Nothing is observed.
3. For independent review, use two synthetic accounts in separate browser contexts. One must already be an eligible operator or administrator. Import the synthetic board in Skill Library, then request a private draft review. The backend assigns the first eligible active reviewer by UUID, excluding the owner. Without one, submission returns 409.
4. Review the ID and revision in Approval inbox. Either party can act first. Approval and explicit owner consent are both required for a single internal receipt. The reviewer sees metadata, never the document. Changing the revision invalidates the request. This receipt grants no publication, sharing or execution rights.
5. Administrators can open Policies → Manage policy, change a limit or disable an eligible action and confirm with their current password. Check Revision history and re-run the simulation.

## Decision contract

The action key identifies a single registered policy. Its prefix determines the module. Each immutable rule declares a name, description, resource type, sensitivity, reversibility, role set, required permission, availability and mandatory conditions. The only editable fields are enabled and a 1–1000 resource ceiling. Version 1 is compiled into Core. Later versions are append-only PostgreSQL rows. The largest version wins after checking the editor's expected version. Keep baseline semantics stable across releases or migrate to a new identifier. Code changes also change the bound rule digest.

Core loads the principal from the Phase 2B session. For a real proposal the owner is the principal and the count is one. Resolve the actual private draft by owner, ID and latest revision, or bind the personal observation request to the account and session. No client role, claim, arbitrary parameter bag, path or risk score enters those facts. Direct skill routes retain owner-filtered SQL and full document validation. A library read covers the caller's library as one collection.

```mermaid
flowchart TD
    A[Authenticated proposal] --> B{Registered action and valid policy?}
    B -->|No| D[DENY]
    B -->|Yes| C{Prohibited, disabled, unauthorized or stale?}
    C -->|Yes| D
    C -->|No| E{Missing requirements?}
    E -->|Consent or both| F[REQUIRE_CONSENT and list all gaps]
    E -->|Only approval| G[REQUIRE_APPROVAL]
    E -->|None| H{Capability available?}
    H -->|No| D
    H -->|Yes| I[ALLOW within exact scope]
```

Unknown or mismatched policies, mandatory denials, disabled actions, missing permissions, foreign or unscoped resources, excessive counts, expiry, changes and failed reauthentication stop evaluation in that order. Denials outrank every permission. Missing human requirements are reported together in stable order. Availability remains a final barrier even with all human decisions. There is no fallback to an older enabled version. No scripts or scoring participate. Storage or audit failure aborts the transaction. A refusal may commit only security and lifecycle information.

## Baseline matrix

| Actions | Required permission and boundary | Result with valid scope |
|---|---|---|
| core.read, core.revise | skills.read or skills.write respectively, owned resources only | Allow read or validated inert draft write |
| core.history | governance.own | Own or participated events and requests |
| core.manage | Administrator with policy.manage and current password | Publish only allowed fields |
| core.review | Assigned operator or administrator with requests.review | Decide once for another owner |
| core.review_draft | skills.write, governance.own, consent.manage and owned draft | Owner once plus independent approval |
| core.external, echo.delete | Immutable prohibition | Deny private external transfer and permanent deletion |
| ghost.observe, ghost.guide | consent.manage and personal tab | Explicit consent |
| ghost.demo, ghost.share | consent.manage for demo, skills.read for sharing | Consent and independent approval |
| rewind.camera, rewind.reference, rewind.analyze | consent.manage and personal device | Fresh consent |
| rewind.store | consent.manage | Consent and independent approval |
| echo.read | governance.own plus verified workspace scope | Unavailable |
| echo.rename, echo.move, echo.report, echo.batch, echo.rollback | governance.own plus scoped preview | Independent approval |

All adapter rows are unavailable. Permissions on those rows describe eligibility to propose. Future adapters must additionally resolve dedicated resource grants. No grant exists for another user's skill, the filesystem, recording, sharing or an external model. All roles have governance.own and consent.manage. Operators receive requests.review. Administrators add policy.manage and retain events.review. No role bypasses personal consent. Management, history, review and mandatory prohibitions are locked.

## Approval and consent

```mermaid
stateDiagram-v2
    [*] --> PENDING
    PENDING --> APPROVED: assigned reviewer
    PENDING --> REJECTED: assigned reviewer
    PENDING --> CONSENTED: observation consent only
    PENDING --> CANCELLED
    APPROVED --> CANCELLED
    CONSENTED --> CANCELLED
    APPROVED --> CONSUMED: internal single use
    PENDING --> EXPIRED
    APPROVED --> EXPIRED
    CONSENTED --> EXPIRED
    PENDING --> INVALIDATED
    APPROVED --> INVALIDATED
    CONSENTED --> INVALIDATED
```

A request is also the approval record. A digest binds request, actor, original session, reviewer, action definition, resource ID, version and content digest or personal scope, policy version and expiry. There is no editable request body. Transactions lock the request and re-read current facts. Policy checks hold a shared transaction advisory lock against exclusive revision publication. The draft row is locked against concurrent revision writes. At internal consumption supply the authenticated actor and expected validated proposal. Recheck active account and session deadlines, current permissions including reviewer eligibility, scope, latest revision, policy, consent and decision. Only a matching approved draft receipt can be spent. Retries cannot create another receipt. Expiry and invalidation are materialized on access, without a background job or automatic resubmission.

```mermaid
stateDiagram-v2
    [*] --> Undecided
    Undecided --> DENIED: explicit refusal
    Undecided --> GRANTED: explicit owner choice
    Undecided --> Closed: request closes
    GRANTED --> REVOKED: owner
    GRANTED --> EXPIRED: deadline
    GRANTED --> INVALIDATED: stale or closed request
    GRANTED --> CONSUMED: one draft receipt
```

Consent requires the original owner's live session. Revocation is possible from another authenticated session of the owner. One choice per request prevents reactivation. The observation window lasts at most two minutes from submission. Only Ghost browser observation permits session mode within that window. The draft window lasts at most ten minutes. Session expiry can shorten both. One-time camera or tab consent is recorded but cannot start a device. Only the draft receipt has a consumption path today.

## Audit and integration boundaries

Governance events contain random IDs, actor and owner references, correlation ID, registered action, kind, decision, reason code, policy version and UTC creation time. Module derives from the action. Request events share the request UUID. Direct checks receive separate correlations. The runtime has SELECT and INSERT only on this history and on policy revisions. Authentication events retain their separate redacted schema. Malformed transport and unauthenticated failures need no governance identity. Successful list polling does not generate audit noise. No payloads, names, passwords, tokens, paths or frames belong in events. Runtime append restrictions do not protect against a privileged owner, forged inserts by a compromised service or backup manipulation. No independent integrity witness, archival system or automatic governance retention policy exists.

The simulator is read-only. Its fictional viewer, condition and count feed the same evaluator. Changed and expired scenarios describe synthetic facts. Revoked means there is no valid consent. The response always marks synthetic true and executed false. An ALLOW result is neither a grant nor evidence of completion.

Before enabling Ghost or Rewind, bind an exact tab or camera, purpose and session, add source filtering, require fresh consent at start and check again on each continuation. Stop immediately on loss of consent, identity, policy, connectivity or binding. The tested session-consent helper checks only that prerequisite. Echo must independently verify allowed roots, resource identities and a complete immutable preview, acquire scoped read/write grants and bind every item before approval. Revalidate before each effect. Use a separate journal and independent verification for actual outcomes. Never treat audit or a provider response as evidence of execution.

## Phase 03A · Local model permission matrix
The registry reached 26 actions in Phase 03A. All four additions are subject to the same mandatory protections, editable availability and current session checks.

| Action | Permission | Eligible roles |
|---|---|---|
| core.models | ai.view | Viewer, operator, administrator |
| core.generate | ai.generate | Operator, administrator |
| core.diagnostics | ai.diagnostics | Administrator |
| core.benchmark | ai.benchmark and the core.generate gate | Administrator |

The backend uses trusted configuration for the two approved local models and checks the selected digest before generation. A benchmark request cannot bypass a disabled generation policy. The local call has no tool authority and creates no further grants. External transfers stay prohibited. The current API request UUID links successful authorization and outcome events. Ordinary status polling creates no successful audit rows. See [local runtime boundaries](AI_RUNTIME.md).

## Phase 03B.1 · Evaluation
The [run API](API_CONTRACTS.md) reuses core.benchmark and core.generate for each advance. Inventory additionally requires core.models and result reads require core.diagnostics. The CLI uses disposable administrator sessions and baseline rules. A denial leaves the cursor unchanged. Synthetic permission questions use an independent fictional policy and cannot approve or execute anything.

## Synthetic recovery policy

Phase 03B.4A adds the 27th rule, core.recovery version 1. Its account scope requires governance.own and operator or administrator membership. Existing policies, grants and storage remain unchanged. The new key uses normal append-only policy overrides. Authentication and entry decisions are audited without state data. The per-candidate decision uses the same policy snapshot with count equal to the number of proposed actions, minimum one. A denied candidate cannot win by cost or semantic correctness.

The preview_adapter flag adds a stricter hypothetical check for rewind.analyze, ghost.guide or echo.batch by domain. No adapter consent or approval is asserted. This may withhold a recommendation and cannot grant adapter rights. The baseline scope only permits synthetic simulation. No real resource is selected and no permission receipt is issued.

The playground also checks core.recovery and core.generate before requesting a local board proposal. The two policy events share a request correlation ID. Every evaluation and simulated step checks current recovery policy again. A structural pass, semantic pass or model suggestion supplies no consent or execution authority.

## 03B.3A · Local preview exception

The dedicated rewind.preview action permits an operator or administrator with governance.own and consent.manage to request a two-minute local preview. The existing rewind.camera consent example cannot activate it. Both policies must remain enabled and unchanged. A new random attempt and owner login bind the request. Only the dedicated start route creates it. Check validates continuing scope without consuming an approval or extending login. Stop revokes active consent. Existing governance lifecycle records describe permission only. See [camera boundaries](CAMERA.md).

## 03B.3B · Marker scope

The restricted rewind.markers rule requires the preview roles and permissions with explicit scoped consent. Bind the current camera gate revision and the enabled preview, rewind.analyze and rewind.reference revisions to the attempt. Validate them again on continuation. An administrator cannot substitute a previous preview ticket. The reference exists only in Rewind memory. The independent approval requirement for persistent rewind.store remains unchanged. No synthetic action calls a protected analysis endpoint.

## Visual readiness · 03B.3C.1
[Visual subscopes](VISUAL_INTELLIGENCE.md) constrain existing rules without adding grants. Checking a development diagram requires current benchmark and generation access. A marker session may display locally entered names. No preview, registration, prior consent or policy simulation authorizes machine-local image transfer. All future visual provider operations remain unavailable.

## Phase 03B.3C.2 · Synthetic visual inference

Core checks the current authenticated administrator, core.generate and core.benchmark before generation and again before releasing the answer. POST requires matching Origin and CSRF. The existing fixed-case benchmark policy applies without persisted rule changes. Revocation or a changed benchmark version invalidates delivery. Inference audit carries only outcome codes and correlation metadata. The model has no tools or authority over names, consent, reference arrangements, geometry or actions. Preview and marker grants have no effect here. See [protocol](VLM.md).

## Phase 03B.3C.2B · Comparative visual evaluation

Core checks the existing benchmark and generation permissions before provider work and before response release for both models. The closed synthetic operation scenario cannot access devices. The separate decision contract can report denied, approval required or observation only. Model output supplies no permission fields. Only server-owned scenario context describes an operation. Even a supported visual fact grants no authority. No policy registry or persisted rule change.

## Phase 03B.3C.3 · Development photos

Object preview and analysis require live Core benchmark and generation checks. Mutations require authenticated Origin and CSRF validation. The server rechecks authorization after model I/O. Existing scope covers only closed development evaluation. No new approval, camera or action capability is granted. The application audit contains operational metadata and excludes pixels, prompts, answers and names. Rewind holds names and review history in browser memory. The server prepares approved public crops for loopback processing. [Evidence boundaries](SEMANTIC_REGISTRATION.md).

A future physical workflow would need separate scoped consent to select a region, preview precisely what will leave the browser, authorize machine-local processing of that one crop, bound temporary retention and clear it on cancel, expiry or completion. The person would still have to confirm or reject the association. Browser preview consent alone cannot authorize transport. This path is disabled.
