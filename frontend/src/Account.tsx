import { isFixture, useRuntime } from "./Runtime";
import { readinessQuery, statusQuery } from "./api";
import { useList, ticket } from "./governance";
import { Governance } from "./Governance";
import {
  lazy,
  Suspense,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Eye,
  EyeOff,
  ArrowRight,
  ShieldCheck,
  Activity,
  Layers,
  PanelsTopLeft,
  BookOpen,
  Cpu,
} from "lucide-react";
import { z } from "zod";
import { Button } from "./components/ui/button";
import {
  request,
  RequestError,
  message,
  destination,
  privatePaths,
  type Identity,
  type Profile,
} from "./account";

const Models = lazy(async () => ({
  default: (await import("./Models")).Models,
}));
const Rewind = lazy(() => import("./rewind/Rewind"));
const Playground = lazy(async () => ({
  default: (await import("./recovery/Playground")).Playground,
}));

function Password({
  name,
  label,
  current = false,
}: {
  name: string;
  label: string;
  current?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div>
      <label htmlFor={name}>{label}</label>
      <div className="password-field">
        <input
          id={name}
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={current ? "current-password" : "new-password"}
          required
        />
        <Button
          type="button"
          size="icon"
          variant="ghost"
          aria-label={(visible ? "Hide " : "Show ") + label.toLowerCase()}
          aria-pressed={visible}
          onClick={() => setVisible(!visible)}
        >
          {visible ? <EyeOff /> : <Eye />}
        </Button>
      </div>
    </div>
  );
}

function NewPassword() {
  return (
    <>
      <Password name="password" label="New password" />
      <small>Use 15–256 characters. Spaces and Unicode are welcome.</small>
      <Password name="confirmation" label="Confirm password" />
    </>
  );
}

function Display({ value }: { value?: string }) {
  return (
    <label>
      Display name
      <input
        name="display_name"
        autoComplete="nickname"
        required
        maxLength={80}
        defaultValue={value}
      />
    </label>
  );
}

type Run = (task: () => Promise<void>, redirect?: string) => void;
function Form({
  children,
  submit,
  action,
  busy,
}: {
  children: ReactNode;
  submit: string;
  action: (fields: FormData) => Promise<void>;
  busy: boolean;
}) {
  function handle(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!busy) void action(new FormData(e.currentTarget));
  }
  return (
    <form onSubmit={handle}>
      {children}
      <Button className="primary-action" disabled={busy}>
        {busy ? "Working…" : submit}
        <ArrowRight />
      </Button>
    </form>
  );
}

function credentials(data: FormData) {
  const password = String(data.get("password"));
  if ([...password].length < 15 || [...password].length > 256)
    throw new InputError("Use 15–256 characters for the new password.");
  if (password !== data.get("confirmation"))
    throw new InputError("The passwords do not match.");
  return password;
}
class InputError extends Error {}

function Entry({
  register,
  identity,
}: {
  register: boolean;
  identity: Identity;
}) {
  const location = useLocation(),
    navigate = useNavigate();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const next = destination(location.search);
  async function submit(data: FormData) {
    setBusy(true);
    setError("");
    try {
      const email = String(data.get("email")).trim();
      if (register) {
        await request("/auth/register", "POST", {
          email,
          display_name: data.get("display_name"),
          password: credentials(data),
        });
        navigate("/login?created=1&next=" + encodeURIComponent(next), {
          replace: true,
        });
      } else {
        await request("/auth/login", "POST", {
          email,
          password: data.get("password"),
        });
        await identity.refresh();
        navigate(next, { replace: true });
      }
    } catch (e) {
      setError(e instanceof InputError ? e.message : message(e));
    } finally {
      setBusy(false);
    }
  }
  const params = new URLSearchParams(location.search);
  return (
    <div className="entry">
      <section className="account-panel">
        <div className="account-brand">
          <img src="/mark.svg" alt="" width="29" /> Aegis Mesh
        </div>
        <h1>{register ? "Create account" : "Sign in"}</h1>
        <p>
          {register
            ? "Set up your private workspace."
            : params.has("created")
              ? "Registration received. Sign in to continue."
              : params.has("expired")
                ? "Your session ended. Sign in again."
                : params.has("changed")
                  ? "Password updated. Sign in again."
                  : "Access your skills and account settings."}
        </p>
        {error && <div role="alert">{error}</div>}
        <Form
          action={submit}
          busy={busy}
          submit={register ? "Create account" : "Sign in"}
        >
          {register && <Display />}
          <label>
            Email address
            <input
              name="email"
              type="email"
              autoComplete="username"
              maxLength={254}
              required
            />
          </label>
          {register ? (
            <NewPassword />
          ) : (
            <Password name="password" label="Password" current />
          )}
        </Form>
        <p className="switch">
          {register ? "Already registered? " : "New to Aegis Mesh? "}
          <Link
            to={
              (register ? "/login" : "/register") +
              "?next=" +
              encodeURIComponent(next)
            }
          >
            {register ? "Sign in" : "Create account"}
          </Link>
        </p>
      </section>
    </div>
  );
}

const devices = z.array(
  z.object({
    id: z.uuid(),
    current: z.boolean(),
    created_at: z.string(),
    last_activity: z.string(),
  }),
);
const events = z.array(z.object({ kind: z.string(), created_at: z.string() }));
const skills = z.array(
  z.object({ name: z.string(), revision: z.number(), skill_id: z.uuid() }),
);
function date(value: string) {
  return new Date(value).toLocaleString();
}

function Security({
  run,
  busy,
  logout,
  user,
}: {
  run: Run;
  busy: boolean;
  logout: (all: boolean) => void;
  user: Profile;
}) {
  const query = useQuery({
    queryKey: ["private", user.id, "devices"],
    queryFn: async ({ signal }) =>
      devices.parse(await request("/auth/sessions", "GET", undefined, signal)),
    retry: false,
  });
  return (
    <>
      <section className="account-panel">
        <h2>Change password</h2>
        <p>Changing your password signs you out on every device.</p>
        <Form
          busy={busy}
          submit="Change password"
          action={async (data) =>
            run(async () => {
              await request("/users/me/change-password", "POST", {
                current_password: data.get("current"),
                password: credentials(data),
              });
            }, "/login?changed=1")
          }
        >
          <input type="hidden" autoComplete="username" value={user.email} />
          <Password name="current" label="Current password" current />
          <NewPassword />
        </Form>
      </section>
      <section className="account-panel">
        <h2>Active sessions</h2>
        {query.isPending ? (
          <p>Checking sessions…</p>
        ) : query.isError ? (
          <p>{message(query.error)}</p>
        ) : (
          query.data.map((d) => (
            <div className="account-row" key={d.id}>
              <div>
                <strong>{d.current ? "This session" : "Other session"}</strong>
                <small>Signed in {date(d.created_at)}</small>
                <small>Last active {date(d.last_activity)}</small>
              </div>
              {!d.current && (
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await request("/auth/sessions/" + d.id, "DELETE");
                    })
                  }
                >
                  Revoke
                </Button>
              )}
            </div>
          ))
        )}
        <Button variant="outline" disabled={busy} onClick={() => logout(true)}>
          Sign out everywhere
        </Button>
      </section>
      <History user={user} />
    </>
  );
}

function History({ user, admin = false }: { user: Profile; admin?: boolean }) {
  const query = useQuery({
    queryKey: ["private", user.id, "events", admin],
    queryFn: async ({ signal }) =>
      events.parse(
        await request(
          admin ? "/admin/events" : "/auth/events",
          "GET",
          undefined,
          signal,
        ),
      ),
    retry: false,
  });
  return (
    <section className="account-panel">
      <h2>
        {admin ? "Recent authentication events" : "Your security activity"}
      </h2>
      {query.isPending ? (
        <p>Loading activity…</p>
      ) : query.isError ? (
        <p>{message(query.error)}</p>
      ) : (
        query.data.map((e, i) => (
          <div className="account-row" key={i}>
            <span>{e.kind.replaceAll("_", " ")}</span>
            <small>{date(e.created_at)}</small>
          </div>
        ))
      )}
    </section>
  );
}

function Library({
  user,
  run,
  busy,
}: {
  user: Profile;
  run: Run;
  busy: boolean;
}) {
  const query = useQuery({
    queryKey: ["private", user.id, "skills"],
    queryFn: async ({ signal }) =>
      skills.parse(await request("/skills", "GET", undefined, signal)),
    retry: false,
  });
  return (
    <section className="account-panel">
      <h2>Private skills</h2>
      {query.isPending ? (
        <p>Loading skills…</p>
      ) : query.isError ? (
        <p>{message(query.error)}</p>
      ) : query.data.length === 0 ? (
        <p>No saved skills yet.</p>
      ) : (
        query.data.map((s) => (
          <div className="account-row" key={s.skill_id}>
            {s.name}
            <small>Revision {s.revision}</small>
          </div>
        ))
      )}
      {user.permissions.includes("skills.write") && (
        <Form
          submit="Import skill"
          busy={busy}
          action={async (data) =>
            run(async () => {
              const file = data.get("skill");
              if (!(file instanceof File) || file.size > 262144)
                throw new InputError("Choose a .aegis file up to 256 KiB.");
              await request("/skills", "POST", file);
            })
          }
        >
          <label>
            Import a revision-one .aegis file
            <input name="skill" type="file" required accept=".aegis" />
          </label>
        </Form>
      )}
    </section>
  );
}

const titles: Record<string, string> = {
  "/dashboard": "Dashboard",
  "/account": "Your profile",
  "/security": "Account security",
  "/admin": "Security review",
  "/skills": "Skill Library",
};

function Private({ user, identity }: { user: Profile; identity: Identity }) {
  const { pathname } = useLocation(),
    navigate = useNavigate();
  const [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  async function run(task: () => Promise<void>, redirect?: string) {
    if (busy) return;
    setBusy(true);
    setNotice("");
    try {
      await task();
      await identity.refresh();
      if (redirect) navigate(redirect, { replace: true });
    } catch (e) {
      if (e instanceof RequestError && e.status === 401)
        await identity.refresh();
      else setNotice(e instanceof InputError ? e.message : message(e));
    } finally {
      setBusy(false);
    }
  }
  function logout(all: boolean) {
    void run(async () => {
      await request(all ? "/auth/logout-all" : "/auth/logout", "POST", {});
    }, "/login");
  }
  if (
    (pathname === "/admin" && !user.permissions.includes("events.review")) ||
    (pathname === "/skills" && !user.permissions.includes("skills.read"))
  )
    return <Navigate replace to="/unauthorized" />;
  return (
    <section className="account-view">
      <div className="heading">
        <h1>{titles[pathname]}</h1>
        <Button variant="outline" disabled={busy} onClick={() => logout(false)}>
          Sign out
        </Button>
      </div>
      {notice && <div role="alert">{notice}</div>}
      <div className="account-grid">
        {pathname === "/dashboard" && <Dashboard user={user} />}
        {pathname === "/account" && (
          <section className="account-panel">
            <h2>Profile details</h2>
            <p>{user.email} · Unverified</p>
            <p>Roles · {user.roles.join(", ") || "None"}</p>
            <Form
              busy={busy}
              submit="Save profile"
              action={async (data) =>
                run(async () => {
                  await request("/users/me", "PATCH", {
                    display_name: data.get("display_name"),
                  });
                  setNotice("Profile saved.");
                })
              }
            >
              <Display value={user.display_name} />
            </Form>
            <Link className="account-row" to="/security">
              Manage security <ArrowRight />
            </Link>
          </section>
        )}
        {pathname === "/security" && (
          <Security user={user} run={run} busy={busy} logout={logout} />
        )}
        {pathname === "/admin" && <History user={user} admin />}
        {pathname === "/skills" && (
          <Library user={user} run={run} busy={busy} />
        )}
      </div>
    </section>
  );
}

export function Accounts({ identity }: { identity: Identity }) {
  const { pathname, search } = useLocation();
  if (pathname === "/unauthorized")
    return (
      <section className="preview">
        <h1>Access denied</h1>
        <p>Your account does not have permission for this page.</p>
        <Link to="/">Return to overview</Link>
      </section>
    );
  if (identity.error)
    return (
      <section className="preview">
        <h1>Account service unavailable</h1>
        <p>We couldn’t check your session. Reconnecting automatically.</p>
        <Button variant="outline" onClick={() => identity.refresh(false)}>
          Check again
        </Button>
      </section>
    );
  if (identity.pending) return <p>Checking session…</p>;
  if (!privatePaths.includes(pathname))
    return identity.user ? (
      <Navigate replace to={destination(search)} />
    ) : (
      <Entry
        key={pathname}
        register={pathname === "/register"}
        identity={identity}
      />
    );
  if (!identity.user)
    return (
      <Navigate
        replace
        to={
          "/login?next=" +
          encodeURIComponent(pathname) +
          (identity.expired ? "&expired=1" : "")
        }
      />
    );
  if (pathname === "/rewind")
    return (
      <Suspense fallback={<p role="status">Loading Aegis Rewind…</p>}>
        <Rewind key={identity.user.id} user={identity.user} />
      </Suspense>
    );
  if (pathname === "/recovery")
    return (
      <Suspense fallback={<p role="status">Loading Recovery Playground…</p>}>
        <Playground key={identity.user.id} user={identity.user} />
      </Suspense>
    );
  return pathname === "/models" ? (
    <Suspense fallback={<p role="status">Loading Model Management…</p>}>
      <Models key={identity.user.id} user={identity.user} />
    </Suspense>
  ) : pathname === "/governance" ? (
    <Governance key={identity.user.id} user={identity.user} />
  ) : (
    <Private key={identity.user.id} identity={identity} user={identity.user} />
  );
}

function RecentRequests({ user }: { user: Profile }) {
  const recent = useList(user, "/governance/requests?limit=3", ticket);
  return (
    <section className="account-panel">
      <h2>
        <Layers />
        Recent requests
      </h2>
      {recent.isError ? (
        <p>Requests unavailable.</p>
      ) : recent.isPending ? (
        <p>Checking requests…</p>
      ) : recent.data.length ? (
        recent.data.map((t) => (
          <div className="account-row" key={t.id}>
            <span>{t.purpose}</span>
            <strong>{t.state}</strong>
          </div>
        ))
      ) : (
        <p>
          No requests yet. Review your permissions or try a simulated policy
          decision.
        </p>
      )}
      <Link to="/governance">
        Open governance <ArrowRight />
      </Link>
    </section>
  );
}
function Dashboard({ user }: { user: Profile }) {
  const health = useQuery(statusQuery),
    db = useQuery(readinessQuery),
    runtime = useRuntime(user);
  const read = user.permissions.includes("skills.read"),
    ai = user.permissions.includes("ai.view");
  const library = useQuery({
    queryKey: ["private", user.id, "skills"],
    enabled: read,
    retry: false,
    queryFn: async ({ signal }) =>
      skills.parse(await request("/skills", "GET", undefined, signal)),
  });
  const recover =
    user.permissions.includes("governance.own") &&
    user.roles.some((r) => r === "operator" || r === "administrator");
  return (
    <div className="dashboard">
      <section className="account-panel welcome">
        <div>
          <div className="account-brand">
            <ShieldCheck />
            Signed in · {user.roles.join(", ")}
          </div>
          <h2>{user.display_name}</h2>
          <p>{user.email}</p>
          <Link to="/account">Edit profile →</Link>
        </div>
        <div className="shortcuts">
          {recover && (
            <Link to="/recovery">
              <PanelsTopLeft />
              Open Recovery Playground
            </Link>
          )}
          {read && (
            <Link to="/skills">
              <BookOpen />
              Skill Library
            </Link>
          )}
        </div>
      </section>
      <section className="account-panel">
        <h2>
          <Activity />
          Service status
        </h2>
        <dl>
          <div className="account-row">
            <dt>Backend</dt>
            <dd>
              {health.isSuccess
                ? "Online"
                : health.isError
                  ? "Offline"
                  : "Checking…"}
            </dd>
          </div>
          <div className="account-row">
            <dt>Database</dt>
            <dd>
              {db.isPending
                ? "Checking…"
                : db.isError
                  ? "Unknown"
                  : db.data.ready
                    ? "Connected · Schema current"
                    : db.data.database === "connected"
                      ? "Migration required"
                      : db.data.database}
            </dd>
          </div>
          {ai && (
            <div className="account-row">
              <dt>Local AI</dt>
              <dd>
                {runtime.isPending
                  ? "Checking…"
                  : runtime.isError
                    ? "Unavailable"
                    : runtime.data.models.length +
                      " approved models" +
                      (isFixture(runtime.data.version) ||
                      runtime.data.models.some((m) => isFixture(m.digest))
                        ? " · Synthetic fixture"
                        : "")}
              </dd>
            </div>
          )}
        </dl>
        {ai && (
          <Link to="/models">
            <Cpu />
            Model Management
          </Link>
        )}
      </section>
      <section className="account-panel">
        <h2>
          <BookOpen />
          Private skills
        </h2>
        {read ? (
          <>
            {library.isSuccess ? (
              <>
                <p>
                  {library.data.length
                    ? library.data.length + " saved"
                    : "No saved skills yet."}
                </p>
                {library.data.slice(0, 3).map((skill) => (
                  <div className="account-row" key={skill.skill_id}>
                    {skill.name}
                    <span>Rev. {skill.revision}</span>
                  </div>
                ))}
              </>
            ) : (
              <p>
                {library.isError ? "Library unavailable." : "Checking skills…"}
              </p>
            )}
            <Link to="/skills">
              Browse library <ArrowRight />
            </Link>
          </>
        ) : (
          <p>Read access required.</p>
        )}
      </section>
      {user.permissions.includes("governance.own") && (
        <RecentRequests user={user} />
      )}
      <section className="account-panel">
        <h2>
          <ShieldCheck />
          Account security
        </h2>
        <p>Review active sessions, recent sign-ins and password settings.</p>
        <Link to="/security">
          Account security <ArrowRight />
        </Link>
      </section>
    </div>
  );
}
