"""Keeps the examples in docs/api-contract.md in step with the code."""

import json
from pathlib import Path

from app.errors import STATUS
from app.models.events import EVENT

CONTRACT = (Path(__file__).parents[2] / "docs/api-contract.md").read_text()


def test_event_examples_are_valid():
    lines = [x for x in CONTRACT.splitlines() if x.startswith('{"type"') and '"steps"' in x]
    start = CONTRACT.index(lines[0])
    block = CONTRACT[start : CONTRACT.index("```", start)].splitlines()
    found = [EVENT.validate_python(json.loads(line)) for line in block]
    assert [e.type for e in found] == [
        "plan",
        "tool_call",
        "tool_result",
        "action_proposed",
        "error",
    ]


def test_every_error_code_is_documented():
    assert [code for code in STATUS if f"`{code}`" not in CONTRACT] == []
