import { useEffect, useEffectEvent, useRef, useState } from "react";
import { request } from "../account";
import {
  actionName,
  errorText,
  example,
  examples,
  generated,
  kinds,
  query,
  type AI,
  type Check,
  type Report,
  type State,
} from "./domain";

type Scene = { state: State; scenario: string };
type Entry = { scene: Scene; text: string; version: number };
const initial = {
  scenario: examples[0],
  state: example("board", examples[0], 6),
};
const cap = 60;
export function useLab() {
  const [scene, setScene] = useState(initial),
    { state, scenario } = scene;
  const [past, setPast] = useState<Scene[]>([]),
    [future, setFuture] = useState<Scene[]>([]);
  const [events, setEvents] = useState<Entry[]>([
    { scene: initial, text: "Reference created", version: 1 },
  ]);
  const [base, setReport] = useState<Report>(),
    [ai, setAi] = useState<AI>();
  const report = base && (ai?.report ?? base);
  const [model, setModel] = useState("qwen2.5:7b");
  const [failure, setFailure] = useState(""),
    [aiError, setAiError] = useState("");
  const [busy, setBusy] = useState(""),
    [playing, setPlaying] = useState(false);
  const [notice, setNotice] = useState(""),
    [preview, setPreview] = useState<Check>();
  const [adapter, setAdapter] = useState(false);
  const active = useRef<AbortController | null>(null),
    latest = useRef(1),
    auto = useRef(false);
  const [latency, setLatency] = useState(0);
  function log(text: string, item = scene) {
    setEvents((prev) =>
      [{ scene: item, text, version: item.state.version }, ...prev].slice(
        0,
        cap,
      ),
    );
  }
  function cancel() {
    active.current?.abort();
    active.current = null;
    setBusy("");
    auto.current = false;
    setPlaying(false);
  }
  function enter(item: Scene, text: string, automatic = false) {
    const autoWasActive = auto.current;
    const keep = automatic && autoWasActive;
    const next = {
      ...item,
      state: { ...item.state, version: ++latest.current },
    };
    cancel();
    auto.current = keep;
    setPlaying(keep);
    setReport(undefined);
    setScene(next);
    setFailure("");
    setAi(undefined);
    setAiError("");
    setPreview(undefined);
    const message =
      !automatic &&
      (autoWasActive ||
        report?.recommendation?.length ||
        notice.startsWith("Previous plan")) &&
      !text.startsWith("Reference created")
        ? "Previous plan outdated · Checked the latest state"
        : "";
    setNotice(message);
    log(text + (message ? " · Replanning" : ""), next);
  }
  function edit(
    state: State,
    text: string,
    automatic = false,
    scenario = scene.scenario,
  ) {
    setPast((old) => [scene, ...old].slice(0, cap));
    setFuture([]);
    enter({ state, scenario }, text, automatic);
  }
  function load(
    kind: State["kind"],
    name = kinds[kind][0],
    size = kind === "workflow" ? 10 : 6,
  ) {
    const count = name === examples[8] ? 3 : name === examples[10] ? 8 : size;
    edit(
      example(kind, name, count),
      "Reference created · " + name,
      false,
      name,
    );
  }
  function undo() {
    if (past.length) {
      setPast(past.slice(1));
      setFuture([scene, ...future]);
      enter(past[0], "Previous state");
    }
  }
  function redo() {
    if (future.length) {
      setPast([scene, ...past]);
      setFuture(future.slice(1));
      enter(future[0], "Redo");
    }
  }
  function pause(stop = false) {
    cancel();
    setNotice(
      stop ? "Playback stopped · State retained" : "Paused · Ready to resume",
    );
    if (stop) setPreview(undefined);
    log(stop ? "Playback stopped" : "Paused");
  }
  useEffect(() => {
    const controller = new AbortController(),
      signal = controller.signal;
    const timer = setTimeout(async () => {
      const started = performance.now();
      try {
        const result = await query("plan", state, signal, undefined, adapter);
        if (signal.aborted || state.version !== latest.current) return;
        setReport(result);
        setLatency(performance.now() - started);
        const count = result.initial.differences.length;
        log(
          count
            ? count +
                " discrepancies · " +
                (result.recommendation
                  ? result.recommendation.length + " verified steps"
                  : result.search.replaceAll("_", " "))
            : "Target verified · No action required",
          { state, scenario },
        );
        if (!result.recommendation?.length) {
          if (auto.current)
            setNotice(
              count ? "Playback paused · Review evidence" : "Recovery complete",
            );
          auto.current = false;
          setPlaying(false);
        }
      } catch (e) {
        if (!signal.aborted && state.version === latest.current) {
          setFailure(errorText(e));
          auto.current = false;
          setPlaying(false);
        }
      }
    }, 140);
    return () => {
      clearTimeout(timer);
      controller.abort();
      active.current?.abort();
    };
  }, [state, scenario, adapter]);
  const selected =
    report?.source === "verified_proposal"
      ? report.original
      : report?.source === "deterministic"
        ? report.deterministic
        : null;
  async function perform(
    mode: string,
    work: (signal: AbortSignal) => Promise<void>,
  ) {
    if (active.current || latest.current !== state.version) return;
    const ctrl = new AbortController();
    active.current = ctrl;
    setBusy(mode);
    setFailure("");
    setAiError("");
    try {
      await work(ctrl.signal);
    } catch (e) {
      if (!ctrl.signal.aborted) {
        auto.current = false;
        setPlaying(false);
        if (mode === "AI") {
          setAiError(errorText(e));
          log("AI analysis unavailable");
        } else {
          setFailure(errorText(e));
          setReport(undefined);
          setPreview(undefined);
        }
      }
    } finally {
      if (active.current === ctrl) {
        active.current = null;
        setBusy("");
      }
    }
  }
  function analyze(recorded = false) {
    if (!report || active.current || auto.current) return;
    setPreview(undefined);
    setAi(undefined);
    log(
      recorded
        ? "Historical replay requested"
        : "Local AI requested · " + model,
    );
    return perform("AI", async (signal) => {
      let result: AI;
      if (recorded)
        result = {
          label: "Historical replay · Experiment G · qwen2.5:7b",
          raw: '["swap 2 3"]',
          actions: [{ type: "SWAP", a: 2, b: 3 }],
          structure: "valid",
        };
      else {
        const data = generated.parse(
          await request("/ai/recovery", "POST", { state, model }, signal),
        );
        result = {
          label: "Live · " + data.answer.model,
          raw: data.answer.output,
          actions: data.proposal,
          structure: data.structure,
          ms: data.answer.elapsed_ms,
          reason: data.answer.reason,
        };
      }
      if (signal.aborted) return;
      setAi(result);
      if (result.actions) {
        const evaluation = await query(
          "evaluate",
          state,
          signal,
          result.actions,
          adapter,
        );
        if (signal.aborted) return;
        setAi({ ...result, report: evaluation });
        log(
          evaluation.source === "verified_proposal"
            ? "Proposal verified"
            : "Proposal not selected · " + evaluation.original?.status,
        );
      } else log("Unusable AI response · " + result.structure);
    });
  }
  function previewAI() {
    const actions = ai?.actions;
    if (!actions || auto.current) return;
    return perform("preview", async (signal) => {
      const result = await query("simulate", state, signal, actions, adapter);
      if (!signal.aborted && result.original?.governance.decision === "ALLOW")
        setPreview(result.original);
      else if (!signal.aborted) setNotice("Preview blocked by policy");
    });
  }
  function advance(apply: boolean) {
    const actions = report?.recommendation;
    if (!actions?.length) return;
    return perform(apply ? "applying" : "preview", async (signal) => {
      // Reauthorize and revalidate the whole plan before simulating just its first edge.
      const fresh = await query("evaluate", state, signal, actions, adapter);
      if (signal.aborted) return;
      if (
        fresh.source !== "verified_proposal" ||
        !fresh.recommendation?.length
      ) {
        enter(scene, "Authorization changed");
        return;
      }
      const result = await query(
        "simulate",
        state,
        signal,
        [actions[0]],
        adapter,
      );
      if (signal.aborted) return;
      const step = result.original;
      if (!step || step.applied !== 1 || step.governance.decision !== "ALLOW")
        throw Error("Blocked step");
      if (apply)
        edit(
          step.predicted.kind === "procedure" && state.kind === "procedure"
            ? { ...step.predicted, expected: state.expected }
            : step.predicted,
          "Applied · " + actionName(actions[0]),
          true,
        );
      else setPreview(step);
    });
  }
  const next = useEffectEvent(() => advance(true));
  useEffect(() => {
    if (!playing || busy || !report?.recommendation?.length) return;
    const timer = setTimeout(() => {
      if (auto.current) void next();
    }, 1050);
    return () => clearTimeout(timer);
  }, [playing, busy, report]);
  const canAI =
    state.kind === "board" &&
    !state.edges &&
    state.observed.every((p) => p?.id) &&
    state.expected.every((p) => p?.id);
  return {
    state,
    scenario,
    load,
    edit,
    undo,
    redo,
    canUndo: !!past.length,
    canRedo: !!future.length,
    events,
    restore: (entry: Entry) =>
      edit(
        entry.scene.state,
        "Timeline restored · v" + entry.version,
        false,
        entry.scene.scenario,
      ),
    recalc: () => enter(scene, "Recalculation requested"),
    model,
    changeModel: (value: string) => {
      setModel(value);
      enter(scene, "Model selected · " + value);
    },
    adapter,
    toggleAdapter: () => {
      setAdapter(!adapter);
      enter(scene, "Policy scope changed");
    },
    ai,
    analyze,
    canAI,
    aiError,
    report,
    selected,
    latency,
    busy,
    failure,
    playing,
    pause,
    notice,
    preview,
    previewAI,
    setPreview,
    advance,
    play: () => {
      auto.current = true;
      setPlaying(true);
      setNotice("Playing verified simulation");
      setPreview(undefined);
      log("Playback started");
    },
    cancelAI: () => {
      cancel();
      log("AI analysis cancelled");
      setAiError("Analysis cancelled.");
    },
  };
}
export type Lab = ReturnType<typeof useLab>;
