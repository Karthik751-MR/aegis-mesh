"""Bounded, inert skill imports. No action compilation or resource binding."""

import json
import re
from hashlib import sha256
from pathlib import Path
from typing import Any, Never
from uuid import UUID

from jsonschema import Draft202012Validator, ValidationError

SCHEMA = Path(__file__).resolve().parents[4] / "docs/schemas/skill-1.0.schema.json"
VALIDATOR = Draft202012Validator(json.loads(SCHEMA.read_text()))
type Document = dict[str, Any]
RULES = {
    "rewind_board": (
        {"move", "rotate"},
        {"piece"},
        {"markers"},
        {"observe_board"},
        "human_guidance",
    ),
    "ghost_demo": (
        {"navigate", "highlight"},
        {"control"},
        {"dom"},
        {"observe_tab"},
        "human_guidance",
    ),
    "echo_workspace": (
        {"sort_file", "rename_file", "write_report"},
        {"document", "workbook"},
        {"files", "workbook"},
        {"read_workspace", "write_workspace"},
        "explicit",
    ),
}


def reject(_: str = "") -> Never:
    raise ValueError("Invalid skill document")


def unique(pairs: list[tuple[str, Any]]) -> Document:
    result = dict(pairs)
    if len(result) != len(pairs):
        reject()
    return result


def bounded(item: Any, depth: int = 1) -> None:
    if depth > 16:
        reject()
    if isinstance(item, dict):
        for value in item.values():
            bounded(value, depth + 1)
    elif isinstance(item, list):
        for value in item:
            bounded(value, depth + 1)
    elif isinstance(item, str) and (not item.isprintable() or not item.strip()):
        reject()


def facts(rows: list[Document], objects: set[str]) -> set[tuple[str, str, str]]:
    values = {(row["target"], row["attribute"], row["value"]) for row in rows}
    if any(target not in objects for target, _, _ in values) or len(
        {(t, a) for t, a, _ in values}
    ) != len(rows):
        reject()
    return values


def validate(raw: bytes) -> Document:
    if len(raw) > 262144:
        reject()
    try:
        doc: Document = json.loads(
            raw.decode("utf-8"),
            object_pairs_hook=unique,
            parse_constant=reject,
            parse_float=reject,
        )
        bounded(doc)
        VALIDATOR.validate(doc)
    except (ValueError, RecursionError, ValidationError):
        raise ValueError("Invalid skill document") from None
    if (
        str(UUID(doc["skillId"])) != doc["skillId"]
        or [entry["revision"] for entry in doc["history"]]
        != list(range(1, len(doc["history"]) + 1))
        or doc["revision"] != len(doc["history"])
    ):
        reject()
    kinds, targets, capabilities, permissions, approval = RULES[doc["environment"]]
    objects = {obj["id"] for obj in doc["objects"]}
    if (
        len(objects) != len(doc["objects"])
        or any(obj["kind"] not in targets for obj in doc["objects"])
        or set(doc["permissions"]) != permissions
        or not set(doc["capabilities"]) <= capabilities
    ):
        reject()
    controls = {ui["target"] for ui in doc["ui"]}
    if controls != (objects if doc["environment"] == "ghost_demo" else set()):
        reject()
    facts(doc["preconditions"], objects)
    if not facts(doc["outcomes"], objects) <= facts(doc["verification"], objects):
        reject()
    seen: set[str] = set()
    actions = doc["steps"] + [alt["action"] for alt in doc["alternatives"]]
    for field in [
        doc["name"],
        doc["description"],
        *(a["recovery"] for a in actions),
        *(h["summary"] for h in doc["history"]),
    ]:
        if not re.fullmatch(r"[\w .,!?'-]+", field):
            reject()
    for step in doc["steps"]:
        if step["id"] in seen or not set(step["requires"]) <= seen:
            reject()
        seen.add(step["id"])
    steps = {step["id"]: step for step in doc["steps"]}
    for alt in doc["alternatives"]:
        original = steps.get(alt["insteadOf"])
        action = alt["action"]
        if (
            not original
            or action["id"] in seen
            or action["requires"] != original["requires"]
            or action["effects"] != original["effects"]
        ):
            reject()
        seen.add(action["id"])
    for action in actions:
        if (
            action["kind"] not in kinds
            or action["approval"] != approval
            or action["target"] not in objects
        ):
            reject()
        facts(action["preconditions"], objects)
        if not facts(action["effects"], objects) <= facts(action["verify"], objects):
            reject()
    return doc


def digest(doc: Document) -> str:
    return sha256(
        json.dumps(doc, sort_keys=True, separators=(",", ":")).encode()
    ).hexdigest()
