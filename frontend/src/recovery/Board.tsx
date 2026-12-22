import { useState, type CSSProperties } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  CircleHelp,
  LockKeyhole,
  LockKeyholeOpen,
  RefreshCcw,
  RotateCw,
  ScanLine,
  Shuffle,
  Trash2,
  TriangleAlert,
  BookmarkPlus,
  ArrowLeftRight,
} from "lucide-react";
import { exchange, type Board as Layout, type Diff } from "./domain";
import type { Lab } from "./useLab";

function Module({ piece }: { piece: Layout["observed"][number] }) {
  return (
    <svg viewBox="0 0 100 102" className="chip" aria-hidden="true">
      {Array.from({ length: 6 }, (_, i) => (
        <path
          key={i}
          d={`M5 ${26 + i * 10}h10m70 0h10`}
          stroke="currentColor"
          strokeWidth="5"
          opacity=".53"
        />
      ))}
      <path
        d="M24 5H78L89 16V89L81 97H20L11 88V18Z"
        fill="var(--board-base)"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <path
        d="M25 10H76L84 18V86L78 92H22L16 85V20Z"
        fill="currentColor"
        opacity=".13"
      />
      <path
        d="M22 32V23L29 16H36M78 70V80L72 86H64"
        stroke="currentColor"
        strokeWidth="1.5"
        fill="none"
        opacity=".5"
      />
      {piece?.id ? (
        <>
          <path
            d="M42 24L50 14L58 24Z"
            fill="currentColor"
            transform={piece.orientation ? "rotate(180 50 51)" : undefined}
          />
          <text
            x="50"
            y="65"
            textAnchor="middle"
            fill="var(--text)"
            fontSize="40"
            fontWeight="700"
          >
            {piece.id}
          </text>
          <g fill="currentColor" opacity=".8">
            {Array.from({ length: 5 }, (_, i) => (
              <rect
                key={i}
                x={35 + i * 7}
                y={piece.orientation ? 20 : 78}
                width="3"
                height={piece.id!.charCodeAt(0) & (1 << i) ? 7 : 3}
              />
            ))}
          </g>
        </>
      ) : (
        <text
          x="50"
          y="62"
          textAnchor="middle"
          fontSize="36"
          fill="currentColor"
        >
          {piece ? "?" : "–"}
        </text>
      )}
    </svg>
  );
}
export function Strip({ slots }: { slots: Layout["observed"] }) {
  return (
    <div className="slot-grid strip" style={grid(slots.length)}>
      {slots.map((p, i) => (
        <span
          key={i}
          role="img"
          aria-label={`Slot ${i + 1} ${p ? (p.id ?? "unknown") : "empty"} ${p?.id ? (p.orientation ? "down" : "up") : ""}`}
        >
          {p ? (p.id ?? "?") : "–"}
          {p?.id && (p.orientation ? <ArrowDown /> : <ArrowUp />)}
        </span>
      ))}
    </div>
  );
}
function grid(n: number) {
  return {
    "--cols": n <= 6 ? n : n === 12 ? 6 : 4,
    "--small": n % 3 === 0 ? 3 : 4,
  } as CSSProperties;
}
function status(
  p: Layout["observed"][number],
  diff?: Diff[],
  correct?: string[],
) {
  if (!p) return ["empty", "Empty"];
  if (!p.id) return ["unknown", "Unknown"];
  if (correct?.includes(p.id)) return ["right", "Correct"];
  if (diff?.some((d) => d.entity === p.id && d.kind === "misplaced"))
    return ["wrong", "Misplaced"];
  if (diff?.some((d) => d.entity === p.id && d.kind === "orientation"))
    return ["turn", "Flip"];
  return ["", diff ? "Review" : "Checking"];
}
export function Board({
  lab,
  s,
  overlay,
  setOverlay,
}: {
  lab: Lab;
  s: Layout;
  overlay: boolean;
  setOverlay: (v: boolean) => void;
}) {
  const [selection, setSelection] = useState<{
    slot: number;
    version: number;
  }>();
  const choice = selection?.version === s.version ? selection.slot : undefined;
  const setChoice = (slot?: number) =>
    setSelection(slot === undefined ? undefined : { slot, version: s.version });
  const initial = lab.report?.initial,
    next = lab.report?.recommendation?.[0];
  const locked = (i: number) => s.locked.includes(i + 1);
  function update(observed: Layout["observed"], text: string) {
    lab.edit({ ...s, observed }, text);
    setChoice(undefined);
  }
  function swap(a: number, b: number) {
    if (
      a === b ||
      locked(a) ||
      locked(b) ||
      (!s.observed[a]?.id && !s.vacancy) ||
      (!s.observed[b]?.id && !s.vacancy) ||
      s.observed[a]?.id === null ||
      s.observed[b]?.id === null
    )
      return;
    update(exchange(s.observed, a, b), `Exchanged slots ${a + 1} and ${b + 1}`);
  }
  function select(i: number) {
    if (choice === i) setChoice(undefined);
    else if (
      choice === undefined ||
      locked(i) ||
      locked(choice) ||
      (!s.observed[i] && !s.vacancy) ||
      (!s.observed[choice] && !s.vacancy) ||
      s.observed[i]?.id === null ||
      s.observed[choice]?.id === null
    )
      setChoice(i);
    else swap(choice, i);
  }
  const piece = choice === undefined ? null : s.observed[choice],
    fixed = choice === undefined || locked(choice);
  const omitted = s.expected.filter(
    (p) => p?.id && !s.observed.some((o) => o?.id === p.id),
  );
  const change = (p: typeof piece, text: string) =>
    update(
      s.observed.map((o, i) => (i === choice ? p : o)),
      text + " · slot " + ((choice ?? 0) + 1),
    );
  function shuffle() {
    let work = s.observed.slice();
    const free = work.flatMap((p, i) => (!locked(i) && p?.id ? [i] : []));
    for (let j = free.length - 1; j > 0; j--)
      work = exchange(work, free[j], free[Math.floor(Math.random() * (j + 1))]);
    update(work, "Randomized unlocked pieces");
  }
  const free = s.observed.flatMap((p, i) => (!locked(i) && p?.id ? [i] : []));
  return (
    <>
      <div className="board-field">
        <div className="bar">
          <h3>Reference target</h3>
          <button
            className="quiet"
            disabled={
              omitted.length > 0 || s.observed.some((p) => p?.id === null)
            }
            onClick={() =>
              lab.edit({ ...s, expected: s.observed }, "Reference saved")
            }
          >
            <BookmarkPlus />
            Save as reference
          </button>
        </div>
        <Strip slots={s.expected} />
        <div className="bar observed">
          <h3>Observed board</h3>
          <button
            className="quiet"
            aria-pressed={overlay}
            onClick={() => setOverlay(!overlay)}
          >
            <ScanLine />
            Guides {overlay ? "on" : "off"}
          </button>
        </div>
        <div className="slot-grid" style={grid(s.observed.length)}>
          {s.observed.map((p, i) => {
            const [tone, name] =
              !p && !s.vacancy
                ? ["missing", "Missing"]
                : status(p, initial?.differences, initial?.correct);
            const highlight =
              overlay &&
              ((next?.type === "SWAP" && [next.a, next.b].includes(i + 1)) ||
                (next?.type === "ROTATE" && next.slot === i + 1));
            return (
              <button
                key={i}
                data-slot={i + 1}
                aria-pressed={choice === i}
                data-locked={locked(i)}
                className={`tile ${tone} ${highlight ? "next" : ""}`}
                draggable={!locked(i) && !!p?.id}
                onDragStart={(e) => {
                  e.dataTransfer.setData(
                    "application/x-aegis-slot",
                    s.version + "-" + i,
                  );
                  e.dataTransfer.effectAllowed = "move";
                }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const [v, a] = e.dataTransfer
                    .getData("application/x-aegis-slot")
                    .split("-")
                    .map(Number);
                  if (
                    v === s.version &&
                    Number.isInteger(a) &&
                    a >= 0 &&
                    a < s.observed.length
                  )
                    swap(a, i);
                }}
                onClick={() => select(i)}
                onKeyDown={(e) => {
                  const parent = e.currentTarget.parentElement!;
                  const cols =
                    getComputedStyle(parent).gridTemplateColumns.split(
                      " ",
                    ).length;
                  const move = (
                    {
                      ArrowRight: 1,
                      ArrowLeft: -1,
                      ArrowUp: -cols,
                      ArrowDown: cols,
                    } as Record<string, number>
                  )[e.key];
                  if (move) {
                    e.preventDefault();
                    parent
                      .querySelector<HTMLButtonElement>(
                        `[data-slot="${i + move + 1}"]`,
                      )
                      ?.focus();
                  }
                  if (e.key === "Escape") setChoice(undefined);
                }}
              >
                <span className="slot-number">
                  <span>
                    <span className="sr-only">Slot</span> {i + 1}
                    <span className="sr-only">{`, ${p ? (p.id ?? "unknown") : "empty"}${p?.id ? (p.orientation ? ", down" : ", up") : ""}${locked(i) ? ", locked" : ""}${tone === "wrong" && overlay ? ", misplaced" : ""}`}</span>
                  </span>
                  {locked(i) ? (
                    <LockKeyhole />
                  ) : highlight ? (
                    next?.type === "ROTATE" ? (
                      <RotateCw />
                    ) : (
                      <ArrowLeftRight />
                    )
                  ) : null}
                </span>
                <Module piece={p} />{" "}
                <span className="state-label">
                  {tone === "right" ? (
                    <Check />
                  ) : tone === "turn" ? (
                    <RotateCw />
                  ) : tone === "wrong" ? (
                    <TriangleAlert />
                  ) : (
                    <CircleHelp />
                  )}
                  {overlay && tone === "wrong"
                    ? "To " +
                      initial?.differences.find(
                        (d) => d.kind === "misplaced" && d.entity === p?.id,
                      )?.expected
                    : name}
                </span>
              </button>
            );
          })}
        </div>
        <p className="hint">
          {choice === undefined
            ? "Drag a piece or select two slots to exchange. Use arrow keys and Enter on the keyboard."
            : `Slot ${choice + 1} selected · ${locked(choice) ? "Unlock to edit." : "Choose another slot or use the controls."}`}
        </p>
      </div>
      <div className="tools row">
        <button onClick={shuffle} disabled={free.length < 2}>
          <Shuffle />
          Shuffle
        </button>
        <button
          disabled={free.length < 2}
          onClick={() => swap(free[0], free[1])}
        >
          <ArrowLeftRight />
          Add swap
        </button>
        <button
          disabled={fixed || !piece?.id}
          onClick={() =>
            piece &&
            change({ ...piece, orientation: 1 - piece.orientation }, "Flipped")
          }
        >
          <RotateCw />
          Flip
        </button>
        <button
          disabled={choice === undefined}
          onClick={() =>
            choice !== undefined &&
            lab.edit(
              {
                ...s,
                locked: locked(choice)
                  ? s.locked.filter((n) => n !== choice + 1)
                  : [...s.locked, choice + 1],
              },
              "Lock changed",
            )
          }
        >
          {choice !== undefined && fixed ? (
            <>
              <LockKeyholeOpen />
              Unlock
            </>
          ) : (
            <>
              <LockKeyhole />
              Lock
            </>
          )}
        </button>
        <button
          disabled={fixed || !piece?.id}
          onClick={() => change(null, "Removed")}
        >
          <Trash2 />
          Remove
        </button>
        <button
          disabled={fixed || !piece?.id}
          onClick={() =>
            change({ id: null, orientation: 0 }, "Observation unknown")
          }
        >
          <CircleHelp />
          Unknown
        </button>
        {!fixed &&
          !piece?.id &&
          omitted.map((o) => (
            <button key={o?.id} onClick={() => change(o, "Supplied " + o?.id)}>
              <RefreshCcw />
              Supply {o?.id}
            </button>
          ))}
      </div>
    </>
  );
}
