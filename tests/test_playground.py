"""The synthetic model language is deliberately smaller than Core's action union."""

from threading import Event
from uuid import uuid4

import pytest
from aegis.core.inference import LARGE, MODEL, Answer, Failure
from aegis.core.recovery.engine import assess
from aegis.core.recovery.proposals import BoardRequest, decode
from aegis.core.recovery.state import Board, Proposal

from scripts.hybrid import pieces, synthetic


def board(target: str, observed: str) -> Board:
    return Board(
        task_id="privatecanary",
        state_id="example",
        version=1,
        kind="board",
        expected=pieces(list(target)),
        observed=pieces(list(observed)),
    )


def answer(output: str, reason: str = "stop") -> Answer:
    return Answer(
        request_id=uuid4(),
        output=output,
        reason=reason,
        input_tokens=None,
        output_tokens=None,
        load_ms=None,
        generation_ms=None,
        first_token_ms=None,
        elapsed_ms=12,
        tokens_per_second=None,
    )


def test_bounded_prompt() -> None:
    ids = "ABCDEFGHIJKLMNOP"
    state = board(ids, ids[::-1]).model_copy(update={"locked": tuple(range(1, 17))})
    p = BoardRequest(state=state).prompt()
    assert p.model == LARGE and len(p.text) <= 512
    assert p.output_schema()["maxItems"] == 32 and "privatecanary" not in p.text
    assert BoardRequest(state=state, model=MODEL).prompt().model == MODEL


@pytest.mark.parametrize("observed", ["AXC", "ABZ", "abx"])
def test_no_unknown_labels(observed: str) -> None:
    with pytest.raises(Failure, match="unsupported_board"):
        BoardRequest(state=board("ABC", observed)).prompt()


@pytest.mark.parametrize(
    "output",
    [
        "{}",
        '["swap 0 1"]',
        '["flip 33"]',
        '["swap 1 2",false]',
        '["flip 1",',
        str(["flip 1"] * 33).replace("'", '"'),
    ],
)
def test_invalid(output: str) -> None:
    result = decode(answer(output))
    assert (
        result.structure == "invalid"
        and result.answer.output == output
        and result.proposal is None
    )


def test_truncated() -> None:
    assert decode(answer("[]", "length")).structure == "incomplete"


@pytest.mark.parametrize(
    ("output", "selected"),
    [
        ('["swap 2 3"]', False),
        ('["flip 2"]', True),
        ("[]", False),
        ('["flip 2","flip 2","flip 2"]', False),
    ],
)
def test_independent_selection(output: str, selected: bool) -> None:
    result = decode(answer(output))
    assert result.proposal is not None
    checked = assess(
        Proposal(state=board("ABC", "AbC"), proposal=result.proposal),
        synthetic(),
        Event(),
    )
    assert checked.original and checked.original.actions == result.proposal
    assert (checked.source == "verified_proposal") == selected
    assert checked.recommendation and len(checked.recommendation) == 1
    assert checked.recommendation[0].type == "ROTATE"
