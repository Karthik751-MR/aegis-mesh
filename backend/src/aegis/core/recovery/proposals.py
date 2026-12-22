"""Translate the local model's inert board language without consulting the planner."""

import json
import re
from typing import Literal

from aegis.core.inference import LARGE, Answer, Failure, ModelName, Prompt
from aegis.core.policy import Closed

from .state import Action, Board, Plan, Rotate, Slots, Swap


class BoardPrompt(Prompt):
    def output_schema(self) -> dict[str, object]:
        return {
            "type": "array",
            "maxItems": 32,
            "items": {
                "type": "string",
                "pattern": r"^(swap [1-9][0-9]? [1-9][0-9]?|flip [1-9][0-9]?)$",
            },
        }


class BoardRequest(Closed):
    state: Board
    model: ModelName = LARGE

    def prompt(self) -> BoardPrompt:
        s = self.state

        def labels(slots: Slots) -> str:
            result = []
            for piece in slots:
                if (
                    not piece
                    or not piece.id
                    or not re.fullmatch("[A-P]", piece.id)
                    or piece.orientation is None
                ):
                    raise Failure("unsupported_board", 422)
                result.append(piece.id.lower() if piece.orientation else piece.id)
            return " ".join(result)

        if (
            s.turns != 2
            or {p.id for p in s.expected if p} != {p.id for p in s.observed if p}
            or s.edges is not None
            or s.evidence != "known"
            or s.confidence != 1
        ):
            raise Failure("unsupported_board", 422)
        return BoardPrompt(
            model=self.model,
            text=f"Restore this board with the fewest actions. Target: {labels(s.expected)}. Current: {labels(s.observed)}. Locked positions: {list(s.locked)}. Positions start at 1. Case indicates orientation. Never change locked positions. Return a JSON array of strings in execution order. Use 'swap i j' to exchange positions with orientations and 'flip i' to toggle case at position i. Return [] if already correct or impossible.",
        )


def parse(output: str, *, limit: int = 128) -> Plan:
    data = json.loads(output)
    actions: list[Action] = []
    if not isinstance(data, list) or len(data) > limit:
        raise ValueError("bounded action array required")
    for move in data:
        if isinstance(move, str) and (
            m := re.fullmatch(r"swap ([1-9][0-9]?) ([1-9][0-9]?)", move)
        ):
            actions.append(Swap(a=int(m[1]), b=int(m[2])))
        elif isinstance(move, str) and (m := re.fullmatch(r"flip ([1-9][0-9]?)", move)):
            actions.append(Rotate(slot=int(m[1]), delta=1))
        else:
            raise ValueError("unsupported proposal")
    return tuple(actions)


class Generated(Closed):
    answer: Answer
    proposal: Plan | None = None
    structure: Literal["valid", "invalid", "incomplete"]


def decode(answer: Answer) -> Generated:
    if answer.reason != "stop":
        return Generated(answer=answer, structure="incomplete")
    try:
        return Generated(
            answer=answer, structure="valid", proposal=parse(answer.output, limit=32)
        )
    except (ValueError, RecursionError):
        return Generated(answer=answer, structure="invalid")
