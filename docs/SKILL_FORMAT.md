# Aegis Skill 1.0
A .aegis file is a UTF-8 JSON object. The [closed schema](schemas/skill-1.0.schema.json) uses [Draft 2020-12](https://json-schema.org/draft/2020-12). The [board example](examples/board.aegis) is synthetic. A skill ID follows the procedure across immutable revisions. Reject unknown versions. Migrations create a reviewed revision and preserve the original.

## Import gates
1. Limit to 256 KiB and depth 16. Reject duplicate keys, invalid UTF-8 and nonfinite numbers before validation. Select a bundled schema by exact version. Disable network resolution.
2. Check structural types, enumerated actions, identifiers and required verification. All structured arguments are symbolic keys. Language uses a restricted language or language-region tag. Human descriptions and recovery text are inert plain text. Reject secrets, instructions containing executable payloads and unsafe exports during screening and review. Schema validation alone cannot detect them.
3. Require unique object and action IDs, resolvable references, strictly increasing history ending at revision, acyclic prerequisites and consistent facts. Steps give demonstrated order. Alternatives replace a named step only when its required effects and downstream dependencies remain valid. Verify final conditions cover all outcomes.
4. Resolve every argument against a reviewed local catalog. Ghost permits highlight and navigate on mapped controls with semantic UI references. Rewind permits move and rotate on pieces. Both require human guidance and observation consent. Echo permits sort_file, rename_file and write_report only with explicit approval and scoped read/write grants. Require matching declared capabilities and permissions. Refuse unsupported effects, inverses or actions even when structurally valid.
5. Preview the compiled graph, bind local resources separately and require review. A verified home slot can satisfy place without repeating the move. A north-facing marker alone cannot verify the slot.

## Reproduce structural validation
From the repository root in a Python environment with jsonschema 4.26.0, run the following in a Python interpreter.

```python
import json
from pathlib import Path
from jsonschema import Draft202012Validator

schema = json.loads(Path("docs/schemas/skill-1.0.schema.json").read_text(encoding="utf-8"))
sample = json.loads(Path("docs/examples/board.aegis").read_text(encoding="utf-8"))
Draft202012Validator.check_schema(schema)
Draft202012Validator(schema).validate(sample)
```

Phase 2A accepts a restricted storage subset. Core enforces bounded strict JSON, closed version 1.0, contiguous history from one, symbolic references, earlier prerequisites, compatible action and approval kinds, consistent fact sets and verification coverage. Alternatives must retain prerequisites and effects. Human text is restricted to letters, digits, underscores, spaces and simple punctuation. Content remains untrusted and inert. Catalog resolution, comprehensive semantic review, sensitive content screening and execution are deferred.
