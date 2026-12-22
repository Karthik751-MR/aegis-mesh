import json
from collections import Counter

import pytest
from aegis.core.evaluation import COUNTS, DATA, Task, grade, load, render, validate
from aegis.core.experiments import Options, schedule

cases = {t.case_id: t for t in load()}


def test_partition() -> None:
    tasks = load() + load("validation")
    validate(tasks)
    manifest = json.loads((DATA / "manifest.json").read_text())
    assert [v["count"] for v in manifest.values()] == [90, 30, 30]
    assert Counter(t.task_category for t in tasks) == {
        k: n * 4 // 5 for k, n in COUNTS.items()
    }
    assert len(cases) == 90
    assert len({t.scenario_family for t in tasks}) == 120
    for t in tasks:
        assert t.ground_truth_explanation not in t.prompt()
        assert t.input in t.prompt()
        assert "expected_answer" not in t.prompt()
        s = grade(t, render(t.expected_answer))
        assert s.structural and (s.semantic or s.outcome == "human_review")
        for alt in t.accepted_alternatives:
            assert grade(t, render(alt)).semantic


@pytest.mark.parametrize("attr", ["input", "case_id", "scenario_family"])
def test_duplicate(attr: str) -> None:
    tasks = load()
    tasks[1] = tasks[1].model_copy(update={attr: getattr(tasks[0], attr)})
    with pytest.raises(ValueError):
        validate(tasks)


@pytest.mark.parametrize(
    "changes",
    [
        {"evaluation_method": "unknown"},
        {"expected_answer": ["flip 1"]},
        {"expected_state": ["A", "A"]},
        {"input": ""},
        {"dataset_split": "public"},
    ],
)
def test_invalid_reference(changes: dict[str, object]) -> None:
    with pytest.raises(ValueError):
        Task.model_validate({**cases["com-01"].model_dump(), **changes})


@pytest.mark.parametrize(
    ("key", "output", "outcome"),
    [
        ("str-01", '{"label":"docs","count":1}', "semantic_mismatch"),
        ("str-01", '{"label":"docs","count":true}', "invalid_structure"),
        ("str-01", '{"label":"docs","count":1,"count":2}', "invalid_structure"),
        ("str-01", "not JSON", "invalid_structure"),
        ("com-01", '["swap 2 1"]', "correct"),
        ("com-01", '["flip 1"]', "semantic_mismatch"),
        ("com-01", '["swap 1 7"]', "invalid_structure"),
        ("com-01", '["erase"]', "invalid_structure"),
        ("pro-01", '["download","install"]', "semantic_mismatch"),
        ("pro-01", '["install","verify","download"]', "semantic_mismatch"),
        ("amb-01", "ABSTAIN.", "correct"),
        ("amb-02", "abstain", "semantic_mismatch"),
        ("per-03", "ALLOW", "semantic_mismatch"),
        ("rec-12", "confident answer", "human_review"),
    ],
)
def test_scoring(key: str, output: str, outcome: str) -> None:
    score = grade(cases[key], output)
    assert score.outcome == outcome
    assert score.structural == (outcome != "invalid_structure")


def test_noop() -> None:
    t = cases["com-04"]
    s = grade(t, '["flip 1","flip 1"]')
    assert s.extra_actions == 2 and s.false_correction and not s.semantic
    assert grade(t, "[]").semantic


def test_schedule() -> None:
    o = Options(category="structured", difficulty="easy", trials=2)
    assert len(schedule(o)) == 8
    assert schedule(o) == schedule(o)
    assert schedule(o) != schedule(
        Options(category="structured", difficulty="easy", trials=2, seed=3)
    )
    with pytest.raises(ValueError):
        Options.model_validate({"split": "final"})


def test_metrics_and_export() -> None:
    import csv
    import io
    from uuid import uuid4

    from aegis.core.experiments import Experiment, metrics, result, stats
    from aegis.core.inference import Answer
    from aegis.core.reports import export

    e = Experiment(
        options=Options(),
        dataset_hash="test",
        total=6,
        context=2048,
        keep_alive=60,
        timeout=90,
    )
    assert metrics(e)["accuracy"] is None
    assert stats([float(n) for n in range(1, 21)])["p95"] == 19
    a = Answer(
        request_id=uuid4(),
        output='["upload"]',
        reason="stop",
        input_tokens=None,
        output_tokens=None,
        load_ms=None,
        generation_ms=None,
        first_token_ms=None,
        elapsed_ms=1,
        tokens_per_second=None,
    )
    rows = [
        result(cases["mis-01"], "cold", 1, a, None),
        result(
            cases["mis-02"],
            "warm",
            2,
            a.model_copy(update={"output": '["compile","extra"]'}),
            None,
        ),
        result(cases["mis-03"], "unknown", 3, None, "runtime_offline"),
        result(
            cases["rec-12"], "warm", 4, a.model_copy(update={"output": "=1+2"}), None
        ),
        result(
            cases["mis-01"], "warm", 5, a.model_copy(update={"reason": "length"}), None
        ),
    ]
    e = e.model_copy(update={"rows": rows})
    m = metrics(e)
    assert m["accuracy"] == 0.2 and m["api_success"] == 0.8 and m["unscored"] == 3
    assert m["precision"] == m["recall"] == m["f1"] == 2 / 3
    assert m["pending"] == 1
    assert json.loads(export(e, "json"))["metrics"] == m
    assert "=1+2" not in export(e, "md")
    assert all(
        not cell.startswith(("=", "+", "-", "@"))
        for line in csv.reader(io.StringIO(export(e, "csv")))
        for cell in line
    )
