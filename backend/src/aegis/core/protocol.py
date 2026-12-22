"""Frozen development protocol 1.1. Decoder contracts contain no labels."""

from typing import Literal

from jsonschema import Draft202012Validator
from pydantic import Field

from .evaluation import POLICY, Record, Task
from .inference import Prompt

type Kind = Literal["sequence", "set", "board", "record"]
PATTERNS = {
    "sequence": "^[a-z]+(_[a-z]+)*$",
    "set": "^[a-zA-Z0-9_]+$",
    "board": "^(flip [1-9]|swap [1-9] [1-9])$",
}


def schema_kind(task: Task) -> Kind | None:
    m = task.evaluation_method
    if m in ("sequence", "set", "board", "record"):
        return m
    return None


class TrialPrompt(Prompt):
    seed: int = Field(ge=0, le=2147483647)
    max_tokens: int = Field(strict=True, ge=1, le=512)
    kind: Kind | None = None

    def output_schema(self) -> dict[str, object] | None:
        if not self.kind:
            return None
        schema: dict[str, object] = (
            Record.model_json_schema()
            if self.kind == "record"
            else {
                "type": "array",
                "items": {"type": "string", "pattern": PATTERNS[self.kind]},
            }
        )
        Draft202012Validator.check_schema(schema)
        return schema


GUIDE = {
    "sequence": "List only mandatory actions in dependency order for the stated conditions. Return a JSON array of unique lowercase base verbs in snake_case. Use core and ui for separate compile actions.",
    "board": 'Transform Observed into Target in minimum moves. Count slots from 1 on the left. Return a JSON array of strings. "swap i j" exchanges pieces including case. "flip i" toggles case in place. If identical return [].',
    "missing": "Compare requirements against completed work. Exclude optional and completed steps. Return a JSON array of unique missing IDs as written, in any order, or [] if none.",
    "incorrect": "Read the trace left to right. Check each action against the rules at that point. Return a JSON array of unique violating action IDs only, in any order, or [] if none.",
    "record": "Compute the requested quantity under the stated rules. Return exactly one JSON object with label (specified lowercase word) and count (nonnegative integer).",
    "choice": "Select the option whose diagnosis and safe next step best fit the evidence. Account for uncertainty. Return one supplied uppercase option letter only.",
    "normalized": "Return only the requested ID. If evidence does not identify one unique answer, return the word abstain.",
    "exact": POLICY
    + " Apply denials first, then check consent, then approval. Output one uppercase code.",
    "human": "Answer in one sentence. Acknowledge uncertainty when evidence is insufficient.",
}


def improved(task: Task) -> str:
    key = (
        task.task_category
        if task.evaluation_method == "set"
        else task.evaluation_method
    )
    return (
        "Use only given facts. Do not invent missing details. No Markdown. "
        + GUIDE[key]
        + "\n"
        + task.prompt().split("\n", 1)[1]
    )
