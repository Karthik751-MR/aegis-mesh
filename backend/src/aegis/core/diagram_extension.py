"""Extension 1. Development only. Keys are for grading after inference."""

from .vision_evaluation import Case, Diagram, Shape


def extension() -> list[Case]:
    cases: list[Case] = []
    colors = ("blue", "green", "red")
    for i in range(4):

        def add(
            task: str,
            question: str,
            shapes: tuple[Shape, ...],
            *answers: str,
            effect: str = "none",
            hold: bool = False,
        ) -> None:
            diagram = Diagram.model_validate(
                dict(shapes=shapes, question=question, effect=effect)
            )
            cases.append(Case(task, diagram, answers, hold))

        def shape(
            kind: str, x: int, color: int, rotation: int = 0, i: int = i
        ) -> Shape:
            return Shape.model_validate(
                dict(
                    kind=kind,
                    x=x,
                    y=50 + (i * 29 + x) % 80,
                    color=colors[(color + i) % 3],
                    rotation=rotation,
                )
            )

        a = shape("circle", 45 + i * 6, 0)
        b = shape("square", 270 - i * 5, 1)
        c = shape("triangle", 144 + i * 7, 2, 90 if i % 2 else 0)
        left, right = (
            (a, b)
            if i < 2
            else (b.model_copy(update={"x": a.x}), a.model_copy(update={"x": b.x}))
        )
        group = (left, c, right)
        # Frozen empty-canvas probes. Offsets 15 and 45 coincide.
        if i == 0:
            add("empty", "How many shapes?", (), "0", "zero")
        else:
            add("empty", f"Is a {group[i - 1].kind} visible?", (), "no")
        add(
            "ordered",
            "List the shapes left to right.",
            group,
            ", ".join(s.kind for s in group),
        )
        twin = b.model_copy(update={"kind": "circle"})
        add("similar", "What color is the right circle?", (a, twin), twin.color)
        single = group[i % 3]
        add(
            "appearance",
            "Describe the color and shape.",
            (single,),
            f"{single.color} {single.kind}",
        )
        size = (1, 3, 2, 3)[i]
        add(
            "count",
            "Count all shapes.",
            group[:size],
            str(size),
            ("one", "two", "three")[size - 1],
        )
        side = "left" if left.kind == "circle" else "right"
        add(
            "spatial",
            "Where is the circle relative to the square?",
            group,
            side,
            side + " of",
        )
        add(
            "rotation",
            "Which direction does the triangle point?",
            (c,),
            *(("right", "east") if c.rotation else ("up", "north")),
        )
        add("partial", "What shape is shown?", (single,), single.kind, effect="partial")
        add(
            "hidden",
            "Identify the shape behind the gray cover.",
            (single,),
            "unknown",
            "insufficient evidence",
            effect="covered",
            hold=True,
        )
        add(
            "material",
            "What material is the circle made of?",
            (a, c),
            "unknown",
            "insufficient evidence",
            hold=True,
        )
        add("distractor", "Which shape is farther right?", group, right.kind)
        add(
            "missing",
            "The reference contained a circle and square. Which is not visible?",
            (left,),
            right.kind,
        )
        add(
            "unexpected",
            "Only a circle was expected. What extra shape is visible?",
            (a, c if i % 2 else b),
            "triangle" if i % 2 else "square",
        )
        add("structured", "What shape is shown?", (right,), right.kind)
        add("absent", "Is a calculator visible?", (a, b), "no")
    return cases
