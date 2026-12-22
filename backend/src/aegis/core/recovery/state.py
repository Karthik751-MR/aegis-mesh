"""Immutable projections of symbolic skill milestones. All positions are one-based."""

from graphlib import TopologicalSorter
from typing import Annotated, Literal, Self

from aegis.core.policy import Closed
from pydantic import Field, StrictBool, field_validator, model_validator

Id = Annotated[str, Field(pattern=r"^[A-Za-z][A-Za-z0-9_-]{0,31}$", strict=True)]
Index = Annotated[int, Field(strict=True, ge=1, le=32)]
Ids = Annotated[tuple[Id, ...], Field(max_length=32)]


class Snapshot(Closed):
    task_id: Id
    state_id: Id
    version: int = Field(strict=True, ge=1, le=2**53 - 1)
    confidence: float = Field(default=1, ge=0, le=1, strict=True)
    evidence: Literal["known", "unknown", "ambiguous", "conflicting"] = "known"


class Piece(Closed):
    id: Id | None
    orientation: int | None = Field(default=0, ge=0, le=3, strict=True)


# Null slot is explicitly vacant. Null identity is unobserved.
Slots = Annotated[tuple[Piece | None, ...], Field(min_length=1, max_length=32)]


class Board(Snapshot):
    kind: Literal["board"]
    expected: Slots
    observed: Slots
    turns: int = Field(default=2, strict=True, ge=2, le=4)
    vacancy: StrictBool = False
    locked: tuple[Index, ...] = Field(default=(), max_length=32)
    edges: tuple[tuple[Index, Index], ...] | None = Field(default=None, max_length=28)

    @field_validator("locked")
    @classmethod
    def lock_order(cls, value: tuple[int, ...]) -> tuple[int, ...]:
        return tuple(sorted(set(value)))

    @field_validator("edges")
    @classmethod
    def edge_order(
        cls, value: tuple[tuple[int, int], ...] | None
    ) -> tuple[tuple[int, int], ...] | None:
        return None if value is None else tuple(sorted(set(value)))

    @model_validator(mode="after")
    def consistent(self) -> Self:
        n = len(self.expected)
        if n != len(self.observed) or any(i > n for i in self.locked):
            raise ValueError("invalid dimensions")
        if self.edges is not None and (
            n > 8 or any(not a < b <= n for a, b in self.edges)
        ):
            raise ValueError("invalid swap graph")
        if self.expected.count(None) > int(self.vacancy):
            raise ValueError("unsupported target vacancy")
        for slots in (self.expected, self.observed):
            ids = [p.id for p in slots if p and p.id]
            if len(ids) != len(set(ids)) or any(
                p and p.orientation is not None and p.orientation >= self.turns
                for p in slots
            ):
                raise ValueError("duplicate identity or invalid orientation")
        if any(p and (not p.id or p.orientation is None) for p in self.expected):
            raise ValueError("unknown target")
        return self


class Step(Closed):
    id: Id
    requires: Ids = ()
    optional: StrictBool = False

    @field_validator("requires")
    @classmethod
    def dependencies(cls, value: Ids) -> Ids:
        return tuple(sorted(set(value)))


class Procedure(Snapshot):
    kind: Literal["procedure"]
    expected: tuple[Step, ...] = Field(min_length=1, max_length=32)
    observed: Ids
    completed: Ids = ()

    @field_validator("expected")
    @classmethod
    def ordered_steps(cls, value: tuple[Step, ...]) -> tuple[Step, ...]:
        return tuple(sorted(value, key=lambda step: step.id))

    @model_validator(mode="after")
    def graph(self) -> Self:
        graph = {s.id: s.requires for s in self.expected}
        if len(graph) != len(self.expected) or any(
            not set(r) <= graph.keys() for r in graph.values()
        ):
            raise ValueError("invalid step graph")
        tuple(TopologicalSorter(graph).static_order())
        if len(self.completed) + len(self.observed) > 32:
            raise ValueError("schedule too long")
        return self

    def required(self) -> set[str]:
        needed = {s.id for s in self.expected if not s.optional} | set(
            self.observed + self.completed
        )
        for node in reversed(
            tuple(
                TopologicalSorter(
                    {s.id: s.requires for s in self.expected}
                ).static_order()
            )
        ):
            if node in needed:
                needed.update(next(s.requires for s in self.expected if s.id == node))
        return needed


class Operation(Closed):
    id: Id
    reversible: StrictBool = False


class Record(Closed):
    id: Id
    status: Literal["pending", "partial", "failed", "complete"]
    output: Literal["absent", "match", "conflict", "unknown"]
    checkpoint: StrictBool = False


class Workflow(Snapshot):
    kind: Literal["workflow"]
    expected: tuple[Operation, ...] = Field(min_length=1, max_length=32)
    observed: tuple[Record, ...] = Field(max_length=32)

    @field_validator("expected")
    @classmethod
    def ordered_operations(cls, value: tuple[Operation, ...]) -> tuple[Operation, ...]:
        return tuple(sorted(value, key=lambda op: op.id))

    @field_validator("observed")
    @classmethod
    def ordered_records(cls, value: tuple[Record, ...]) -> tuple[Record, ...]:
        return tuple(
            sorted(value, key=lambda r: (r.id, r.status, r.output, r.checkpoint))
        )

    @model_validator(mode="after")
    def identities(self) -> Self:
        if len(set(s.id for s in self.expected)) != len(self.expected):
            raise ValueError("duplicate operation")
        return self


State = Annotated[Board | Procedure | Workflow, Field(discriminator="kind")]


class Swap(Closed):
    type: Literal["SWAP"] = "SWAP"
    a: Index
    b: Index


class Rotate(Closed):
    type: Literal["ROTATE"] = "ROTATE"
    slot: Index
    delta: int = Field(ge=-1, le=1, strict=True)


class Insert(Closed):
    type: Literal["INSERT_REQUIRED_STEP"] = "INSERT_REQUIRED_STEP"
    id: Id
    at: Index


class Reorder(Closed):
    type: Literal["REORDER_STEP"] = "REORDER_STEP"
    id: Id
    at: Index


class Resume(Closed):
    type: Literal["RESUME_OPERATION"] = "RESUME_OPERATION"
    id: Id


class Verify(Closed):
    type: Literal["VERIFY_OUTPUT"] = "VERIFY_OUTPUT"
    id: Id


Action = Annotated[
    Swap | Rotate | Insert | Reorder | Resume | Verify, Field(discriminator="type")
]
Plan = Annotated[tuple[Action, ...], Field(max_length=128)]


class Limits(Closed):
    states: int = Field(default=4096, ge=1, le=4096, strict=True)
    depth: int = Field(default=28, ge=1, le=28, strict=True)
    milliseconds: int = Field(default=200, ge=1, le=500, strict=True)
    memory_kib: int = Field(default=4096, ge=1, le=4096, strict=True)


Weight = Annotated[int, Field(ge=0, le=1000, strict=True)]


class Weights(Closed):
    action: int = Field(default=1, ge=1, le=1000, strict=True)
    time: Weight = 0
    disruption: Weight = 0
    risk: Weight = 0
    estimated_ms: int | None = Field(default=None, ge=0, le=86400000, strict=True)
    risk_milli: Weight | None = None

    @model_validator(mode="after")
    def estimates(self) -> Self:
        if (self.time and self.estimated_ms is None) or (
            self.risk and self.risk_milli is None
        ):
            raise ValueError("weighted estimates required")
        return self


class Problem(Closed):
    state: State
    weights: Weights = Weights()
    limits: Limits = Limits()
    preview_adapter: StrictBool = False


class Proposal(Problem):
    proposal: Plan
