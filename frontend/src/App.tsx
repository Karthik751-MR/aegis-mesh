import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Route, Routes, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowUpRight,
  BookOpen,
  Box,
  ChevronRight,
  Cpu,
  Fingerprint,
  PanelsTopLeft,
  Ghost,
  History,
  LayoutGrid,
  Monitor,
  Moon,
  PanelLeft,
  RefreshCw,
  Settings2,
  ShieldCheck,
  Sun,
  AudioLines,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  InvalidResponse,
  readinessQuery,
  statusQuery,
  type Module,
} from "./api";
import { Button } from "./components/ui/button";
import { Accounts } from "./Account";
import { privatePaths, useIdentity, type Identity } from "./account";
import { Mesh } from "./Mesh";

type Page = {
  id: string;
  name: string;
  icon: LucideIcon;
  summary: string;
  phase: number;
  detail: string;
};
const modules: Page[] = [
  {
    id: "core",
    name: "Aegis Core",
    icon: Cpu,
    summary: "Coordinate models, permissions and recovery plans.",
    phase: 3,
    detail:
      "Core will select local providers and manage shared procedural memory. Explore synthetic recovery in the Recovery Playground.",
  },
  {
    id: "ghost",
    name: "Aegis Ghost",
    icon: Ghost,
    summary: "Guide browser tasks and correct missed steps.",
    phase: 5,
    detail:
      "A consented demonstration will teach a procedure. Ghost will highlight the next control when a layout changes or a step is skipped.",
  },
  {
    id: "rewind",
    name: "Aegis Rewind",
    icon: Box,
    summary: "Detect misplaced objects and guide restoration.",
    phase: 6,
    detail:
      "Compare a marked board with its reference, identify moved pieces and verify each correction from a fresh camera view.",
  },
  {
    id: "echo",
    name: "Aegis Echo",
    icon: AudioLines,
    summary: "Resume interrupted workflows without duplicates.",
    phase: 7,
    detail:
      "Preview a file workflow in an approved local folder. Echo will verify completed operations before resuming from a checkpoint.",
  },
];
const tools: Page[] = [
  {
    id: "recovery",
    name: "Recovery Playground",
    icon: PanelsTopLeft,
    summary: "Test simulated recovery.",
    phase: 3,
    detail: "Compare and verify simulated changes.",
  },
  {
    id: "skills",
    name: "Skill Library",
    icon: BookOpen,
    summary: "Manage your private procedures.",
    phase: 3,
    detail: "Review and manage versioned .aegis procedures before use.",
  },
  {
    id: "history",
    name: "Recovery History",
    icon: History,
    summary: "History is not recorded yet",
    phase: 4,
    detail: "Inspect recovery decisions, checkpoints and verified outcomes.",
  },
  {
    id: "models",
    name: "Model Management",
    icon: Fingerprint,
    summary: "Inspect local inference and approved models",
    phase: 3,
    detail:
      "Review local providers, supported capabilities and hardware requirements.",
  },
  {
    id: "governance",
    name: "Governance",
    icon: ShieldCheck,
    summary: "Review policies and consent",
    phase: 2,
    detail: "Manage roles, resource permissions and recording consent.",
  },
];
const settings = { id: "settings", name: "Settings", icon: Settings2 };
const overview = { id: "", name: "Overview", icon: LayoutGrid };
const groups = [
  { title: "Workspace", items: [overview, ...modules.slice(1)] },
  { title: "Management", items: tools },
];
function Navigation({
  close,
  identity,
}: {
  close?: () => void;
  identity: Identity;
}) {
  const item = ({ id, name, icon: Icon }: typeof settings) => (
    <NavLink key={id} to={"/" + id} onClick={close}>
      <Icon />
      {name}
    </NavLink>
  );
  return (
    <nav aria-label="Main">
      <div className="brand">
        <img src="/mark.svg" width="31" alt="" />
        Aegis Mesh
        {close && (
          <Button
            variant="ghost"
            size="icon"
            className="ml-auto"
            aria-label="Close navigation"
            onClick={close}
          >
            <X />
          </Button>
        )}
      </div>
      {groups.map((g) => (
        <section key={g.title}>
          <h2>{g.title}</h2>
          {g.items.map(item)}
        </section>
      ))}
      <div className="bottom">
        {identity.user ? (
          <>
            {item({ id: "dashboard", name: "Dashboard", icon: LayoutGrid })}
            {item({ id: "account", name: "Profile", icon: Monitor })}
            {item({ id: "security", name: "Security", icon: ShieldCheck })}
            {identity.user.permissions.includes("events.review") &&
              item({ id: "admin", name: "Security review", icon: ShieldCheck })}
          </>
        ) : (
          item({ id: "login", name: "Sign in", icon: ShieldCheck })
        )}
        {item(settings)}
        <div className="local">
          <Monitor />
          Local workspace
        </div>
      </div>
    </nav>
  );
}
function Badge({ row }: { row?: Module }) {
  return (
    <span className={"badge " + row?.status}>
      {row
        ? {
            partial: "Foundation",
            planned: "Planned",
            unavailable: "Unavailable",
          }[row.status]
        : "Status unknown"}
    </span>
  );
}
function Preview({ page, row }: { page: Page; row?: Module }) {
  return (
    <>
      <Link className="back" to="/">
        ← Overview
      </Link>
      <section className="preview">
        <div className={"glyph " + page.id}>
          <page.icon />
        </div>
        <h1>{page.name}</h1>
        {row && <Badge row={row} />}
        <h2>{page.summary}</h2>
        <p>{page.detail}</p>
        <strong>Planned for Phase {page.phase}</strong>
        {!!row?.available.length && (
          <>
            <h2>Available now</h2>
            <ul>
              {row.available.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          </>
        )}
      </section>
    </>
  );
}
export default function App() {
  const [light, setLight] = useState(
    () => localStorage.getItem("theme") === "light",
  );
  const [collapsed, setCollapsed] = useState(false);
  const drawer = useRef<HTMLDialogElement>(null);
  const route = useLocation();
  const main = useRef<HTMLElement>(null);
  const current =
    [overview, ...modules, ...tools, settings].find(
      (p) => "/" + p.id === route.pathname,
    )?.name ??
    (
      {
        "/login": "Sign in",
        "/register": "Create account",
        "/dashboard": "Dashboard",
        "/account": "Profile",
        "/security": "Security",
        "/admin": "Security review",
        "/unauthorized": "Access denied",
      } as Record<string, string>
    )[route.pathname] ??
    "Page not found";
  useEffect(() => {
    document.title = current + " · Aegis Mesh";
    drawer.current?.close();
    main.current?.focus({ preventScroll: true });
  }, [current]);
  useEffect(() => {
    localStorage.setItem("theme", light ? "light" : "dark");
  }, [light]);
  const query = useQuery(statusQuery);
  const readiness = useQuery({ ...readinessQuery, enabled: query.isSuccess });
  const service =
    query.isSuccess && readiness.isSuccess ? readiness.data : null;
  const identity = useIdentity(query.isSuccess, query.isPending);
  const data = query.isError ? undefined : query.data;
  const invalid = query.error instanceof InvalidResponse;
  const status = query.isPending
    ? "Connecting"
    : invalid
      ? "Invalid response"
      : query.isError
        ? "Backend offline"
        : "Backend online";
  const mode = light ? "dark" : "light";
  const toggle = (
    <Button
      variant="ghost"
      size="icon"
      aria-label={"Switch to " + mode + " theme"}
      title={"Switch to " + mode + " theme"}
      onClick={() => setLight(!light)}
    >
      {light ? <Moon /> : <Sun />}
    </Button>
  );
  return (
    <div
      className={
        "shell " + (light ? "light " : "") + (collapsed ? "collapsed" : "")
      }
    >
      <a href="#content" className="skip">
        Skip to content
      </a>
      <aside>
        <Navigation identity={identity} />
      </aside>
      <dialog
        ref={drawer}
        aria-label="Navigation"
        onClick={(e) => {
          if (e.target === drawer.current) drawer.current.close();
        }}
      >
        <Navigation identity={identity} close={() => drawer.current?.close()} />
      </dialog>
      <div className="workspace">
        <header>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Toggle navigation"
            onClick={() =>
              window.matchMedia("(max-width: 800px)").matches
                ? drawer.current?.showModal()
                : setCollapsed(!collapsed)
            }
          >
            <PanelLeft />
          </Button>
          <span className="crumb">
            Workspace <ChevronRight size={14} />
          </span>
          <span className="truncate">{current}</span>
          <span
            role="status"
            className={"connection " + (data ? "online" : "")}
          >
            <i />
            {status}
          </span>
          {toggle}
        </header>
        <main id="content" tabIndex={-1} ref={main} key={route.pathname}>
          {query.isError && (
            <div role="alert">
              {invalid
                ? "Unexpected API response. Check the server version."
                : "Cannot reach the local API. Start make backend. Reconnecting automatically."}
              <Button
                variant="outline"
                onClick={() => query.refetch()}
                disabled={query.isFetching}
              >
                <RefreshCw />
                Retry
              </Button>
            </div>
          )}
          <Routes>
            <Route
              path="/"
              element={
                <>
                  <section className="hero">
                    <Mesh />
                    <div className="intro">
                      <div className="eyebrow">
                        <span />
                        AI control plane
                      </div>
                      <h1>Aegis Mesh</h1>
                      <h2>Understand. Detect. Recover. Verify.</h2>
                      <p>
                        Explore how Aegis Mesh can help recover digital and
                        physical tasks while preserving completed work.
                      </p>
                    </div>
                  </section>
                  <div className="heading">
                    <h2>Modules</h2>
                    <span>Development status</span>
                  </div>
                  <div className="cards">
                    {modules.map(({ id, name, icon: Icon, summary }) => (
                      <Link key={id} to={"/" + id} className="card">
                        <div className="flex items-center gap-3">
                          <div className={"glyph " + id}>
                            <Icon />
                          </div>
                          <h3>{name}</h3>
                          <ArrowUpRight className="arrow ml-auto" size={19} />
                        </div>
                        <p>{summary}</p>
                        {query.isPending ? (
                          <span className="loading">Checking status…</span>
                        ) : (
                          <Badge row={data?.modules.find((m) => m.id === id)} />
                        )}
                      </Link>
                    ))}
                  </div>
                  {data && (
                    <footer>
                      <span>Application v{data.app.version}</span>
                      <span>Phase {data.app.phase} · Foundation</span>
                    </footer>
                  )}
                </>
              }
            />
            {[...privatePaths, "/login", "/register", "/unauthorized"].map(
              (path) => (
                <Route
                  key={path}
                  path={path}
                  element={<Accounts identity={identity} />}
                />
              ),
            )}
            {[...modules, ...tools]
              .filter((page) => !privatePaths.includes("/" + page.id))
              .map((page) => (
                <Route
                  key={page.id}
                  path={"/" + page.id}
                  element={
                    <Preview
                      page={page}
                      row={data?.modules.find((m) => m.id === page.id)}
                    />
                  }
                />
              ))}
            <Route
              path="/settings"
              element={
                <section className="preview">
                  <h1>Settings</h1>
                  <h2>Appearance</h2>
                  <p>Theme preference is saved in this browser.</p>
                  <Button variant="outline" onClick={() => setLight(!light)}>
                    Use {mode} theme
                  </Button>
                  <h2>Local API</h2>
                  <p>{status}</p>
                  <h2>Database</h2>
                  <p aria-live="polite">
                    {!service
                      ? "Database status unknown"
                      : service.ready
                        ? "Connected · Schema current"
                        : service.database === "connected"
                          ? "Connected · Check schema and migrations"
                          : service.database === "unconfigured"
                            ? "Database not configured"
                            : "Database unavailable"}
                  </p>
                  <Button
                    variant="outline"
                    disabled={query.isFetching}
                    onClick={() => {
                      void query.refetch();
                      void readiness.refetch();
                    }}
                  >
                    <RefreshCw />
                    Check connection
                  </Button>
                </section>
              }
            />
            <Route
              path="*"
              element={
                <section className="preview">
                  <h1>Page not found</h1>
                  <Link className="back" to="/">
                    Return to overview
                  </Link>
                </section>
              }
            />
          </Routes>
        </main>
      </div>
    </div>
  );
}
