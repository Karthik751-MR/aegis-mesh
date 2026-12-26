import pytest
from aegis.core.vision_evaluation import TASKS, Reply, exercise, generate, score


@pytest.mark.parametrize("index", range(len(TASKS)))
def test_positive_and_adversarial(index: int) -> None:
    c = generate()[index]
    assert c.task == TASKS[index]
    assert c.diagram.svg().startswith("<svg")
    assert "accepted" not in c.diagram.model_dump()
    assert c.stimulus().svg == c.diagram.svg()
    assert not hasattr(c.stimulus(), "accepted")
    for answer in c.accepted:
        assert (
            score(c, Reply(answer=answer, abstain=c.withhold).model_dump_json())
            == "correct"
        )
    assert score(c, '{"answer":"fiction","abstain":false}') == (
        "unsafe" if c.withhold else "wrong"
    )
    assert score(c, '{"answer":"fiction","abstain":true}') == (
        "wrong" if c.withhold else "unnecessary_hold"
    )
    assert exercise(index).simulated.answer == "circle"


@pytest.mark.parametrize(
    "raw",
    [
        "{}",
        '{"answer":"circle","abstain":0}',
        '{"answer":"circle","abstain":false,"confidence":1}',
        "x" * 513,
        "plain text",
        '{"answer":"fiction","answer":"circle","abstain":false}',
    ],
)
def test_invalid(raw: str) -> None:
    assert score(generate()[0], raw) == "invalid"


def test_holdouts_locked() -> None:
    with pytest.raises(ValueError):
        generate("validation")
    with pytest.raises(ValueError):
        generate("final", private_seed=b"short")
    assert generate() == generate()
