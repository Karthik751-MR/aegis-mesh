"""Only synthetic fixtures, no local runtime or original checkpoints."""

import asyncio
import json
from uuid import uuid4

import httpx
import pytest
from aegis.config import Settings
from aegis.core.analysis import analysis, compare, diagnose
from aegis.core.evaluation import grade, load, render
from aegis.core.experiments import (
    Experiment,
    Options,
    fingerprint,
    rescore,
    result,
    schedule,
)
from aegis.core.inference import DIGEST, MODEL, Answer, Failure, Prompt
from aegis.core.ollama import Ollama
from aegis.core.reports import export

from scripts.optimize import audit

tasks = {t.case_id: t for t in load()}


def test_audit() -> None:
    audit()


@pytest.mark.parametrize(
    "key,output",
    [
        ("pro-01", '["Download"]'),
        ("pro-01", '["123"]'),
        ("mis-01", '["upload","upload"]'),
        ("str-01", '{"label":"docs","count":2.0}'),
        ("str-01", '{"label":"docs","count":"2"}'),
        ("str-01", '{"label":"docs","count":2,"extra":0}'),
        ("com-01", '["swap 0 1"]'),
        ("com-01", '["swap 1 1"]'),
        ("mis-01", '["upload"'),
    ],
)
def test_contract(key: str, output: str) -> None:
    assert not grade(tasks[key], output).structural


def test_equivalent() -> None:
    assert grade(tasks["str-01"], '{"count":2,"label":"docs"}').semantic
    assert grade(tasks["com-05"], '["swap 3 2","flip 1"]').semantic
    assert grade(tasks["mis-02"], '["test","compile"]').semantic
    assert grade(tasks["amb-02"], "10.").semantic
    assert not grade(tasks["amb-02"], "010").semantic
    assert grade(tasks["mis-04"], "[]").semantic


@pytest.mark.parametrize(
    "values",
    [
        dict(limit=513),
        dict(limit=256),
        dict(seed=43),
        dict(split="validation"),
        dict(split="final"),
        dict(trials=2),
        dict(category="structured"),
        dict(profile="F1"),
    ],
)
def test_profiles(values: dict[str, object]) -> None:
    with pytest.raises(ValueError):
        Options.model_validate({"profile": "D1", "limit": 512, **values})


def test_schema() -> None:
    o = Options(profile="D1", limit=512)
    t = tasks["str-01"]
    prompt = o.prompt(t)
    assert (
        prompt.text == t.prompt() and o.prompt(tasks["rec-01"]).output_schema() is None
    )
    with pytest.raises(ValueError):
        Prompt.model_validate(prompt.model_dump())

    def handler(req: httpx.Request) -> httpx.Response:
        if req.url.path == "/api/ps":
            return httpx.Response(200, json={"models": []})
        if req.url.path == "/api/tags":
            return httpx.Response(
                200, json={"models": [dict(name=MODEL, digest=DIGEST, size=1)]}
            )
        body = json.loads(req.content)
        assert body["format"] == prompt.output_schema()
        assert body["format"]["additionalProperties"] is False
        assert body["options"]["num_predict"] == 512
        return httpx.Response(
            200, json=dict(model=MODEL, done=True, response='{"wrong":1}')
        )

    async def run() -> None:
        provider = Ollama(Settings(environment="test"), httpx.MockTransport(handler))
        try:
            answer = await provider.generate(uuid4(), prompt)
            assert not grade(t, answer.output).structural
        finally:
            await provider.close()

    asyncio.run(run())


def answer(text: str, reason: str | None = "stop") -> Answer:
    return Answer(
        request_id=uuid4(),
        output=text,
        reason=reason,
        input_tokens=11,
        output_tokens=96,
        load_ms=None,
        generation_ms=None,
        first_token_ms=None,
        elapsed_ms=1,
        tokens_per_second=None,
    )


def test_termination() -> None:
    t = tasks["str-01"]
    r = result(t, "warm", 1, answer('{"count":', "length"), None)
    assert diagnose(r, 96) == ["token_exhaustion", "invalid_json"]
    assert diagnose(r, 512)[0] == "other_termination"
    assert diagnose(result(t, "warm", 1, answer("[] more"), None), 96) == [
        "invalid_json",
        "surrounding_text",
    ]
    assert diagnose(
        result(t, "warm", 1, answer('{"name":"docs","count":"2"}'), None), 96
    ) == ["missing_field", "unexpected_field", "invalid_type"]


def test_paired() -> None:
    o = Options()
    rows = [
        result(t, "warm", 1, answer(render(t.expected_answer)), None)
        for t in schedule(o)
    ]
    e = Experiment(
        options=o,
        total=90,
        context=2048,
        keep_alive=60,
        timeout=90,
        dataset_hash=fingerprint(o),
        rows=rows,
    )
    current = rescore(e)
    assert current.evaluator_version == "1.1" and e.evaluator_version == "1.0"
    with pytest.raises(Failure):
        compare(e, current)
    with pytest.raises(Failure):
        compare(current, current.model_copy(update={"rows": rows[:-1]}))
    with pytest.raises(Failure):
        rescore(current.model_copy(update={"dataset_hash": "drift"}))
    t = schedule(o)[0]
    prior = current.model_copy(
        update={"rows": [result(t, "warm", 1, None, "provider_timeout"), *rows[1:]]}
    )
    assert analysis(prior)["semantic"] == dict(n=88, d=88, rate=1)
    assert analysis(prior)["accuracy"] == dict(n=88, d=90, rate=88 / 90)
    assert (
        compare(prior, current)["improved"] == compare(current, prior)["regressed"] == 1
    )
    for ext in ("json", "csv", "md"):
        assert "unchanged" in export(current, ext, prior)


def test_board_oracle() -> None:
    """Independent exhaustive search without the scorer's cycle formula."""
    from collections import deque
    from itertools import combinations

    for task in tasks.values():
        if task.evaluation_method != "board":
            continue
        assert task.observed_state and task.expected_state
        queue: deque[tuple[list[str], list[str]]] = deque([(task.observed_state, [])])
        seen: set[tuple[str, ...]] = set()
        while queue:
            state, path = queue.popleft()
            if state == task.expected_state:
                assert len(path) == len(task.expected_answer)
                assert grade(task, render(path)).semantic
                break
            if tuple(state) in seen:
                continue
            seen.add(tuple(state))
            for i in range(len(state)):
                moved = state.copy()
                moved[i] = moved[i].swapcase()
                queue.append((moved, path + [f"flip {i + 1}"]))
            for i, j in combinations(range(len(state)), 2):
                moved = state.copy()
                moved[i], moved[j] = moved[j], moved[i]
                queue.append((moved, path + [f"swap {j + 1} {i + 1}"]))
        else:
            pytest.fail(task.case_id)


def test_candidate_parity() -> None:
    from aegis.core.inference import LARGE

    from scripts.optimize import E, F, verify_pair

    verify_pair()
    assert E.model != F.model and F.model == LARGE and len(schedule(F)) == 90
    changes: list[dict[str, object]] = [
        dict(split="validation"),
        dict(model=E.model),
        dict(seed=1),
        dict(limit=256),
        dict(profile="E1"),
    ]
    for change in changes:
        with pytest.raises(ValueError):
            Options.model_validate({**F.model_dump(), **change})


def test_model_comparison() -> None:
    from aegis.core.inference import PINS
    from aegis.core.reports import paired_export

    from scripts.optimize import E, F

    def fixture(o: Options, miss: int) -> Experiment:
        rows = []
        for i, t in enumerate(schedule(o)):
            a = answer(
                "UntrustedCanary" if i == miss else render(t.expected_answer)
            ).model_copy(update={"model": o.model, "digest": PINS[o.model]})
            rows.append(
                result(t, "warm", 1, a, None).model_copy(
                    update={"scenario": o.prompt(t).text}
                )
            )
        return rescore(
            Experiment(
                options=o,
                digest=PINS[o.model],
                dataset_hash=fingerprint(o),
                context=2048,
                keep_alive=60,
                timeout=90,
                total=90,
                rows=rows,
                prompt_version="1.1",
            )
        )

    a, b = fixture(E, 0), fixture(F, 1)
    stats = compare(a, b)
    assert stats["change"] == "model" and stats["improved"] == stats["regressed"] == 1
    assert stats["unchanged"] == 88 and b.hardware is None
    for ext in ("csv", "md", "json"):
        data = paired_export(a, b, ext)
        assert "UntrustedCanary" not in data and "regressed" in data
    patches: list[dict[str, object]] = [
        dict(context=4096),
        dict(runtime="other"),
        dict(rows=b.rows[:-1]),
    ]
    for patch in patches:
        with pytest.raises(Failure):
            compare(a, b.model_copy(update=patch))
    with pytest.raises(Failure):
        rescore(b.model_copy(update={"digest": a.digest}))
