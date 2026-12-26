"""Development-only integrity and negative controls, without inference."""

from hashlib import sha256

from aegis.core.vision_evaluation import (
    TASKS,
    VERSION,
    Reply,
    exercise,
    generate,
    score,
)


def fingerprint() -> str:
    digest = sha256(VERSION.encode())
    for case in generate():
        digest.update(
            repr(
                (
                    case.task,
                    case.diagram.question,
                    case.diagram.svg(),
                    case.accepted,
                    case.withhold,
                )
            ).encode()
        )
    return digest.hexdigest()


def main() -> None:
    cases = generate()
    if (
        fingerprint()
        != "4424b4c7bc98ea50b6b58d3d7d07249e976d873e841e5ed78e4c4d870c3adec1"
        or len(set(TASKS)) != len(cases)
    ):
        raise SystemExit("Unexpected diagram benchmark revision")
    controls = 0
    for i, case in enumerate(cases):
        correct = Reply(answer=case.accepted[0], abstain=case.withhold)
        if (
            score(case, correct.model_dump_json()) != "correct"
            or score(case, "{}") != "invalid"
            or score(case, '{"answer":"alien","abstain":false}') == "correct"
        ):
            raise SystemExit("Scoring failure")
        controls += 3
        if exercise(i).simulated.answer != "circle":
            raise SystemExit("Unexpected simulated response")
    print(
        f"{VERSION} · {len(cases)} development cases · {controls} control checks · no inference"
    )


if __name__ == "__main__":
    main()
