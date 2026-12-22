import { useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ShieldCheck,
  FlaskConical,
  History,
  ClipboardCheck,
  Fingerprint,
  Layers,
  Inbox,
} from "lucide-react";
import { request, message, RequestError, type Profile } from "./account";
import {
  audit,
  date,
  policy,
  simulation,
  skill,
  ticket,
  useList,
  type Policy,
  type Ticket,
} from "./governance";

const sections = {
  Overview: ShieldCheck,
  Simulator: FlaskConical,
  "My requests": ClipboardCheck,
  Consents: Fingerprint,
  "Approval inbox": Inbox,
  Policies: Layers,
  Events: History,
};
type Section = keyof typeof sections;
const root = "/governance/";
type Change = {
  path: string;
  body?: object;
  method?: "PATCH";
  title: string;
  detail: string;
};
type Confirm = (change: Change) => void;
type Props = { user: Profile; confirm: Confirm };
function Status({ value }: { value: string }) {
  const tone = [
    "GRANTED",
    "ALLOW",
    "APPROVED",
    "ENABLED",
    "CONSENTED",
  ].includes(value)
    ? "good"
    : [
          "DENY",
          "DENIED",
          "REJECTED",
          "REVOKED",
          "INVALIDATED",
          "DISABLED",
        ].includes(value)
      ? "blocked"
      : "pending";
  return (
    <strong className={"gov-status " + tone}>
      {value.replaceAll("_", " ")}
    </strong>
  );
}
function Result<T>({
  query,
  children,
  empty = "No records yet.",
}: {
  query: {
    isPending: boolean;
    isError: boolean;
    error: unknown;
    data?: T[];
    refetch: () => unknown;
  };
  children: (items: T[]) => ReactNode;
  empty?: string;
}) {
  if (query.isError)
    return (
      <p role="alert">
        {message(query.error)}{" "}
        <button onClick={() => query.refetch()}>Retry</button>
      </p>
    );
  if (query.isPending || !query.data) return <p>Loading…</p>;
  return query.data.length ? children(query.data) : <p>{empty}</p>;
}
function Pages({
  offset,
  setOffset,
  length,
}: {
  offset: number;
  setOffset: (v: number) => void;
  length?: number;
}) {
  return offset || length === 10 ? (
    <div className="gov-actions">
      <button disabled={!offset} onClick={() => setOffset(offset - 10)}>
        Previous
      </button>
      Page {1 + offset / 10}
      <button disabled={length !== 10} onClick={() => setOffset(offset + 10)}>
        Next
      </button>
    </div>
  ) : null;
}
function Home({ user, go }: { user: Profile; go: (v: Section) => void }) {
  const recent = useList(user, root + "requests?limit=3", ticket);
  const rules = useList(user, root + "policies", policy);
  return (
    <div className="gov-stack">
      <div className="account-grid">
        <article className="account-panel gov-intro">
          <div className="account-brand">
            <ShieldCheck /> Aegis Core
          </div>
          <h2>Review before you decide</h2>
          <p>
            Check what an action affects, who can approve it and when access
            ends. Camera, browser and file adapters are unavailable.
          </p>
          <button className="accent" onClick={() => go("Simulator")}>
            Try the simulator →
          </button>
        </article>
        <article className="account-panel">
          <h2>Policy coverage</h2>
          <Result query={rules}>
            {(items) => (
              <>
                {["core", "ghost", "rewind", "echo"].map((m) => (
                  <div className="gov-line" key={m}>
                    <b>Aegis {m}</b>
                    <small>
                      {items.filter((p) => p.rule.module === m).length} rules
                    </small>
                  </div>
                ))}
              </>
            )}
          </Result>
          <button onClick={() => go("Policies")}>Browse policies</button>
        </article>
      </div>
      <article className="account-panel">
        <h2>Recent requests</h2>
        <Result
          query={recent}
          empty="You have no requests. Start with a personal consent request or an owned draft."
        >
          {(rows) =>
            rows.map((t) => (
              <div key={t.id} className="gov-line">
                {t.purpose}
                <Status value={t.state} />
              </div>
            ))
          }
        </Result>
        <button onClick={() => go("My requests")}>Manage my requests</button>
      </article>
    </div>
  );
}

const examples = [
  ["Browser observation", "ghost.observe", "normal"],
  ["Camera access", "rewind.camera", "normal"],
  ["Rename 50 files", "echo.rename", "normal"],
  ["Permanent deletion", "echo.delete", "normal"],
  ["Another owner’s skill", "core.read", "foreign"],
  ["Revoked consent", "ghost.observe", "revoked"],
  ["Expired approval", "echo.batch", "expired"],
  ["Changed after approval", "echo.move", "changed"],
  ["My own skill", "core.read", "normal"],
  ["Draft review", "core.review_draft", "normal"],
  ["Outside workspace", "echo.read", "unscoped"],
  ["External model", "core.external", "normal"],
];
function Simulator({ user }: { user: Profile }) {
  const [index, choose] = useState(1);
  const [count, setCount] = useState("1");
  const [condition, setCondition] = useState("normal");
  const action = examples[index][1];
  const data = { action, count: Number(count), condition };
  const valid =
    Number.isInteger(data.count) && data.count >= 1 && data.count <= 1000;
  const query = useQuery({
    queryKey: ["private", user.id, "governance", "simulation", data],
    enabled: valid,
    retry: false,
    queryFn: async ({ signal }) =>
      simulation.parse(await request(root + "simulate", "POST", data, signal)),
  });
  const result = query.isFetching ? undefined : query.data;
  const next = {
    ALLOW: "Review the proposed scope. This preview grants nothing.",
    DENY: "Stop. The operation cannot proceed.",
    REQUIRE_APPROVAL: "Submit the exact preview for independent review.",
    REQUIRE_CONSENT: "Ask the owner for explicit consent.",
  };
  return (
    <div className="account-grid">
      <article className="account-panel">
        <div className="account-brand">
          <FlaskConical /> Synthetic scenarios
        </div>
        <h2>Governance simulator</h2>
        <p>
          Uses current policies with a fictional viewer. No requests, grants or
          operations are created.
        </p>
        <label>
          Scenario
          <select
            aria-label="Scenario"
            value={index}
            onChange={(e) => {
              const i = Number(e.target.value);
              choose(i);
              setCount(i === 2 ? "50" : "1");
              setCondition(examples[i][2]);
            }}
          >
            {examples.map(([name], i) => (
              <option value={i} key={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Condition
          <select
            value={condition}
            onChange={(e) => setCondition(e.target.value)}
          >
            {[
              "normal",
              "foreign",
              "unscoped",
              "revoked",
              "expired",
              "changed",
              "approved",
              "consented",
            ].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <label>
          Affected resources
          <input
            type="number"
            min="1"
            max="1000"
            value={count}
            onChange={(e) => setCount(e.target.value)}
          />
        </label>
      </article>
      <article className="account-panel gov-intro" aria-live="polite">
        {!valid ? (
          <p>Enter 1–1000 resources.</p>
        ) : query.isError ? (
          <p role="alert">
            {message(query.error)}{" "}
            <button onClick={() => query.refetch()}>Retry</button>
          </p>
        ) : !result ? (
          <p>Evaluating…</p>
        ) : (
          <>
            <div className="gov-line">
              <span className="eyebrow">Aegis {result.policy.rule.module}</span>
              <Status value={result.verdict.decision} />
            </div>
            <h2>{result.policy.rule.name}</h2>
            <p>{result.verdict.explanation}</p>
            <small>
              Policy · {action} v{result.policy.version}
            </small>
            <small>
              Scope · {count} × {result.policy.rule.resource}
            </small>
            <small>Permission · {result.policy.rule.permission}</small>
            <small>Reason · {result.verdict.reason}</small>
            <div className="gov-next">
              <b>Next step</b>
              <p>
                {next[result.verdict.decision]}
                {result.verdict.requirements.length > 1 &&
                  " An independent reviewer must also approve the exact preview."}
              </p>
            </div>
            <small>Synthetic result · Nothing executed</small>
          </>
        )}
      </article>
    </div>
  );
}

function NewRequest({ user, confirm }: Props) {
  const [draft, show] = useState(false);
  return (
    <article className="account-panel">
      <h2>Start a request</h2>
      <p>
        These are real, session-bound records. Opening a request leaves consent
        undecided. No device is activated.
      </p>
      <div className="gov-actions">
        {[
          ["rewind.camera", "Camera"],
          ["ghost.observe", "Browser tab"],
        ].map(([action, label]) => (
          <button
            key={action}
            onClick={() =>
              confirm({
                path: "requests",
                body: { action },
                title: "Request " + label.toLowerCase(),
                detail:
                  "Open a two-minute personal consent request for " +
                  action +
                  ". No capture is possible.",
              })
            }
          >
            {label}
          </button>
        ))}
        <button onClick={() => show(!draft)} aria-expanded={draft}>
          Private draft review
        </button>
      </div>
      {draft && <Draft user={user} confirm={confirm} />}
    </article>
  );
}
function Draft({ user, confirm }: Props) {
  const list = useList(user, "/skills", skill);
  return (
    <Result query={list} empty="Import a draft in Skill Library first.">
      {(rows) =>
        rows.map((s) => (
          <div key={s.skill_id} className="gov-line">
            {s.name} · v{s.revision}
            <button
              onClick={() =>
                confirm({
                  path: "requests",
                  body: { action: "core.review_draft", skill_id: s.skill_id },
                  title: "Request review",
                  detail:
                    "An assigned reviewer will see your account ID and the latest draft revision ID for " +
                    s.name +
                    ". Only a review receipt can be approved. Requires an available independent reviewer.",
                })
              }
            >
              Request review
            </button>
          </div>
        ))
      }
    </Result>
  );
}
function Card({
  t,
  inbox,
  confirm,
}: {
  t: Ticket;
  inbox: boolean;
  confirm: Confirm;
}) {
  const open = ["PENDING", "APPROVED", "CONSENTED"].includes(t.state);
  const scope = t.resource + " " + t.resource_id + " · v" + t.resource_version;
  const action = (
    title: string,
    path: string,
    detail: string,
    body?: object,
  ) => (
    <button
      onClick={() =>
        confirm({
          path,
          title,
          detail: t.purpose + " · " + scope + ". " + detail,
          body,
        })
      }
    >
      {title}
    </button>
  );
  const path = "requests/" + t.id + "/";
  const consent = (mode: string, title: string) =>
    action(
      title,
      "consents",
      "Expires " +
        date(t.expires_at) +
        ". Revoke in Consents. No capture or sharing.",
      { request_id: t.id, decision: "grant", mode },
    );
  return (
    <article className="account-panel">
      <div className="gov-line">
        <span className="eyebrow">
          {t.action} v{t.policy_version}
        </span>
        <Status value={t.state} />
      </div>
      <h2>{t.purpose}</h2>
      <p>{t.verdict.explanation}</p>
      <small>Requester · {t.actor_id}</small>
      <small>Request · {t.id}</small>
      <small>Scope · {scope}</small>
      <small>
        {t.sensitivity} · {t.permission} ·{" "}
        {t.reversible ? "Reversible" : "No undo"} · Expires {date(t.expires_at)}
      </small>
      {t.reviewer_id ? (
        <p>
          Independent review and owner consent are both required to record a
          receipt. The draft stays private. No content is published.
        </p>
      ) : (
        <p>
          Personal {t.resource} access in this session only. No capture is
          available.
        </p>
      )}
      {t.consent && (
        <p>
          Consent · {t.consent} ({t.mode}){" "}
          {t.consent_created_at && date(t.consent_created_at)}{" "}
          {t.revoked_at && " · Revoked " + date(t.revoked_at)}
        </p>
      )}
      {!inbox && open && !t.consent && (
        <p>
          {t.current_session
            ? "Choose explicitly. Revoke at any time in Consents before use."
            : "Return to the original session to give consent."}
        </p>
      )}
      <div className="gov-actions">
        {inbox
          ? t.state === "PENDING" && (
              <>
                {action(
                  "Approve",
                  path + "approve",
                  "Approve this exact receipt once. Owner consent remains mandatory.",
                )}
                {action(
                  "Reject",
                  path + "reject",
                  "Close this request permanently.",
                )}
              </>
            )
          : open && (
              <>
                {!t.consent && t.current_session && (
                  <>
                    {consent("once", "Grant once")}
                    {t.action === "ghost.observe" &&
                      consent("session", "Grant for session")}
                    {action(
                      "Deny",
                      "consents",
                      "Close this request without consent.",
                      { request_id: t.id, decision: "deny" },
                    )}
                  </>
                )}
                {t.consent === "GRANTED" &&
                  action(
                    "Revoke",
                    "consents/" + t.id + "/revoke",
                    "Immediately invalidate this consent and request.",
                  )}
                {action(
                  "Cancel request",
                  path + "cancel",
                  "Close this request and invalidate any remaining consent.",
                )}
              </>
            )}
      </div>
    </article>
  );
}
function Requests({ user, confirm, section }: Props & { section: Section }) {
  const [offset, page] = useState(0);
  const inbox = section === "Approval inbox";
  const query = useList(
    user,
    root +
      (section === "Consents"
        ? "consents?"
        : "requests?view=" + (inbox ? "inbox" : "mine") + "&") +
      "limit=10&offset=" +
      offset,
    ticket,
  );
  return (
    <div className="gov-stack">
      {section === "My requests" && (
        <NewRequest user={user} confirm={confirm} />
      )}
      <h2>{section}</h2>
      {section === "Consents" && (
        <p>Manage prior choices here. Review pending consent in My requests.</p>
      )}
      <Result
        query={query}
        empty={
          inbox ? "No requests assigned to you." : "No records on this page."
        }
      >
        {(rows) =>
          rows.map((t) => (
            <Card key={t.id} t={t} inbox={inbox} confirm={confirm} />
          ))
        }
      </Result>
      <Pages offset={offset} setOffset={page} length={query.data?.length} />
    </div>
  );
}

function Versions({ user, action }: { user: Profile; action: string }) {
  const [offset, page] = useState(0);
  const query = useList(
    user,
    root + "policies/" + action + "?limit=10&offset=" + offset,
    policy,
  );
  return (
    <>
      <Result query={query}>
        {(items) =>
          items.map((p) => (
            <small key={p.version}>
              v{p.version} · {p.enabled ? "Enabled" : "Disabled"} · Limit{" "}
              {p.max_count}
            </small>
          ))
        }
      </Result>
      <Pages offset={offset} setOffset={page} length={query.data?.length} />
    </>
  );
}
function PolicyCard({ user, confirm, p }: Props & { p: Policy }) {
  const [expanded, toggle] = useState(false);
  const r = p.rule;
  return (
    <article className="account-panel">
      <div className="gov-line">
        <span className="eyebrow">
          {r.action} v{p.version}
        </span>
        <Status
          value={r.prohibited ? "DENY" : p.enabled ? "ENABLED" : "DISABLED"}
        />
      </div>
      <h2>{r.name}</h2>
      <p>{r.description}</p>
      <small>
        {r.permission} · {r.roles.join(", ")}
      </small>
      <small>
        {r.resource} · Limit {p.max_count}
        {r.approval && " · Approval"}
        {r.consent && " · Consent"}
        {!r.available && " · Unavailable"}
      </small>
      <button aria-expanded={expanded} onClick={() => toggle(!expanded)}>
        Revision history
      </button>
      {expanded && <Versions user={user} action={r.action} />}
      {r.editable && user.permissions.includes("policy.manage") && (
        <details>
          <summary>Manage policy</summary>
          <form
            key={p.version}
            onSubmit={(e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              const enabled = form.get("status") === "enabled";
              const max_count = Number(form.get("limit"));
              confirm({
                title: "Publish revision",
                method: "PATCH",
                path: "policies/" + r.action,
                body: { expected_version: p.version, enabled, max_count },
                detail:
                  r.action +
                  " will be " +
                  (enabled ? "enabled" : "disabled") +
                  " with a limit of " +
                  max_count +
                  ". Earlier open requests for this policy become invalid.",
              });
            }}
          >
            <label>
              Action status
              <select
                name="status"
                defaultValue={p.enabled ? "enabled" : "disabled"}
              >
                <option value="enabled">Enabled</option>
                <option value="disabled">Disabled</option>
              </select>
            </label>
            <label>
              Resource limit
              <input
                type="number"
                min="1"
                max="1000"
                name="limit"
                required
                defaultValue={p.max_count}
              />
            </label>
            <button>Review changes</button>
          </form>
        </details>
      )}
    </article>
  );
}
function Policies({ user, confirm }: Props) {
  const query = useList(user, root + "policies", policy);
  const [module, filter] = useState("");
  return (
    <div className="gov-stack">
      <div className="gov-line">
        <h2>Policies</h2>
        <select
          aria-label="Filter by module"
          value={module}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">All modules</option>
          {["core", "ghost", "rewind", "echo"].map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </div>
      <Result query={query}>
        {(items) => (
          <div className="account-grid">
            {items
              .filter((p) => !module || module === p.rule.module)
              .map((p) => (
                <PolicyCard
                  key={p.rule.action}
                  p={p}
                  user={user}
                  confirm={confirm}
                />
              ))}
          </div>
        )}
      </Result>
    </div>
  );
}
function Events({ user }: { user: Profile }) {
  const [offset, page] = useState(0);
  const [system, toggle] = useState(false);
  const query = useList(
    user,
    root + "events?limit=10&system=" + system + "&offset=" + offset,
    audit,
  );
  return (
    <article className="account-panel">
      <div className="gov-line">
        <h2>Governance events</h2>
        {user.permissions.includes("events.review") && (
          <button
            onClick={() => {
              toggle(!system);
              page(0);
            }}
          >
            {system ? "Show personal events" : "Show system events"}
          </button>
        )}
      </div>
      <Result query={query}>
        {(items) =>
          items.map((e) => (
            <div key={e.id} className="gov-line">
              <div>
                <b>{e.kind.replaceAll("_", " ")}</b> · {e.action} v
                {e.policy_version}
                <small>
                  {date(e.created_at)} · {e.reason}
                </small>
                <details>
                  <summary>Event details</summary>
                  <small>Actor · {e.actor_id}</small>
                  <small>Correlation · {e.correlation_id}</small>
                </details>
              </div>
              <Status value={e.decision} />
            </div>
          ))
        }
      </Result>
      <Pages offset={offset} setOffset={page} length={query.data?.length} />
    </article>
  );
}
export function Governance({ user }: { user: Profile }) {
  const [section, go] = useState<Section>("Overview");
  const [change, setChange] = useState<Change | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, notify] = useState("");
  const [failure, fail] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const client = useQueryClient();
  function confirm(next: Change) {
    setChange(next);
    fail("");
    notify("");
    dialog.current?.showModal();
  }
  const props = { user, confirm };
  async function submit(form: HTMLFormElement) {
    if (!change || busy) return;
    setBusy(true);
    fail("");
    const password = new FormData(form).get("password");
    form.reset();
    try {
      const payload = change.method
        ? { ...change.body, password }
        : (change.body ?? {});
      const response = await request(
        root + change.path,
        change.method ?? "POST",
        payload,
      );
      (change.method ? policy : ticket).parse(response);
      await client.invalidateQueries({ queryKey: ["private", user.id] });
      dialog.current?.close();
      notify("Saved · " + change.title);
    } catch (error) {
      fail(
        error instanceof RequestError && error.status === 409
          ? "Request unavailable. Check the latest status, reviewer availability or policy version."
          : message(error),
      );
      await client.invalidateQueries({ queryKey: ["private", user.id] });
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="account-view governance">
      <div className="heading">
        <h1>Governance</h1>
        <span>Aegis Core</span>
      </div>
      <div
        className="gov-actions gov-tabs"
        role="group"
        aria-label="Governance sections"
      >
        {(Object.keys(sections) as Section[])
          .filter(
            (s) =>
              s !== "Approval inbox" ||
              user.permissions.includes("requests.review"),
          )
          .map((s) => {
            const Icon = sections[s];
            return (
              <button
                key={s}
                aria-pressed={section === s}
                onClick={() => {
                  go(s);
                  notify("");
                }}
              >
                <Icon size={16} />
                {s}
              </button>
            );
          })}
      </div>
      {notice && <p role="status">{notice}</p>}
      {section === "Overview" ? (
        <Home user={user} go={go} />
      ) : section === "Simulator" ? (
        <Simulator user={user} />
      ) : section === "Policies" ? (
        <Policies {...props} />
      ) : section === "Events" ? (
        <Events user={user} />
      ) : (
        <Requests {...props} key={section} section={section} />
      )}
      <dialog
        ref={dialog}
        className="account-panel"
        aria-labelledby="decision-title"
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
        onClose={() => setChange(null)}
      >
        <h2 id="decision-title">{change?.title}</h2>
        <p>{change?.detail}</p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit(e.currentTarget);
          }}
        >
          {change?.method && (
            <label>
              Current password
              <input
                type="password"
                name="password"
                autoComplete="current-password"
                required
                maxLength={256}
              />
            </label>
          )}
          {failure && <p role="alert">{failure}</p>}
          <div className="gov-actions">
            <button
              disabled={busy}
              type="button"
              onClick={() => dialog.current?.close()}
            >
              Go back
            </button>
            <button disabled={busy} className="accent">
              {busy ? "Saving…" : "Confirm"}
            </button>
          </div>
        </form>
      </dialog>
    </section>
  );
}
